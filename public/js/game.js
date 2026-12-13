// Match controller: aiming, swinging, ball simulation playback, cameras, AI turns, presentation.
import * as THREE from '../vendor/three.module.min.js';
import { World } from './world.js';
import { Match, SPIN } from './match.js';
import { makeCourse, COMMENTARY, pick, BALL_COLORS } from './data.js';
import { Character, makeBall, makeShadow } from './models.js';
import { stepSim, runSim, DT, BALL_R, dirFromAngle, cloneBalls } from './physics.js';
import { planShot, speedFor } from './ai.js';
import { Particles, DotTrail } from './fx.js';
import { ps1Mat } from './ps1.js';
import { sfx, startAmbience, playMusic, setRoll } from './audio.js';

const VMAX = 10;
const PEXP = 1.55;
const BALL_FROM_ROOT = 0.474;

export class Game {
  constructor(app, cfg) {
    this.app = app;
    this.ui = app.ui;
    this.cfg = cfg;
    this.settings = app.settings;
    this.course = makeCourse(cfg.venue, cfg.format);
    this.world = new World(cfg.venue, this.course);
    this.scene = this.world.scene;
    this.match = new Match({ course: this.course, venue: cfg.venue, sides: cfg.sides, format: cfg.format, practice: cfg.mode === 'practice' });
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.05, 420);
    this.camPos = new THREE.Vector3(0, 10, 20);
    this.camLook = new THREE.Vector3();
    this.camMode = 'aim';
    this.particles = new Particles(this.scene);
    this.trail = new DotTrail(this.scene, '#ffffff');
    this.trail2 = new DotTrail(this.scene, '#ffd040');
    this.t = 0;
    this.speedMul = 1;
    this.state = 'intro';
    this.stateT = 0;
    this.aim = { angle: 0, power: 0, split: 0, type: 'drive', dev: 0 };
    this.guideDirty = true;

    // balls
    this.ballViews = this.match.balls.map(b => {
      const col = BALL_COLORS[b.color].hex;
      const mesh = makeBall(col);
      const sh = makeShadow(0.13);
      this.scene.add(mesh); this.scene.add(sh);
      mesh.visible = sh.visible = false;
      return { mesh, sh, last: new THREE.Vector3() };
    });
    // striker ring marker
    const ringG = new THREE.RingGeometry(0.075, 0.095, 12); ringG.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(ringG, ps1Mat({ unlit: true, color: '#ffffff', fog: false }));
    this.ring.renderOrder = 3;
    this.scene.add(this.ring);
    // target beacon
    const bg = new THREE.OctahedronGeometry(0.11, 0);
    this.beacon = new THREE.Mesh(bg, ps1Mat({ unlit: true, color: '#ffffff' }));
    this.scene.add(this.beacon);
    const chev = new THREE.BufferGeometry();
    chev.setAttribute('position', new THREE.Float32BufferAttribute([-0.12, 0, 0, 0.12, 0, 0, 0, 0, -0.16, -0.12, 0, 0.12, 0.12, 0, 0.12, 0, 0, -0.04], 3));
    chev.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(18).fill(0).map((v, i) => i % 3 === 1 ? 1 : 0), 3));
    this.chevron = new THREE.Mesh(chev, ps1Mat({ unlit: true, color: '#ffffff', side: THREE.DoubleSide, fog: false }));
    this.chevron.renderOrder = 3;
    this.scene.add(this.chevron);

    // characters
    this.chars = cfg.sides.map((s, i) => {
      const c = new Character(s.char, BALL_COLORS[s.color].hex);
      this.scene.add(c.root);
      return c;
    });
    this.ui.hud.setup(this);
    this.refreshScore();
    startAmbience(cfg.venue.time === 'night');
    playMusic('match');
    this.introT = 0;
    this.placeChars(true);
    this.syncBalls(this.match.balls);
    this.ui.hud.showIntro(this);
  }

  dispose() {
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }

  // Pull → flat-lawn roll distance (curved for finesse on short putts) → strike speed
  get dmax() { return Math.min(38, Math.hypot(this.course.W, this.course.L) * 1.15); }
  powerToSpeed(p) { p = Math.max(0, Math.min(1, p)); return Math.min(VMAX, speedFor(this.course, 0.08 + this.dmax * Math.pow(p, PEXP))); }
  speedToPower(sp) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (this.powerToSpeed(mid) < sp) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }

  get side() { return this.match.turnSide; }
  get sideCfg() { return this.cfg.sides[this.side]; }
  get isAI() { return !!this.sideCfg.isAI; }

  refreshScore() {
    const m = this.match;
    const names = this.cfg.sides.map(s => s.name);
    const scores = this.cfg.sides.map((s, i) => m.points(i));
    this.world.updateScoreboard(names, scores, m.nHoops + 1, m.turnSide);
    this.ui.hud.score(this);
  }

  // ---------------- turn flow ----------------
  skipIntro() { if (this.state === 'intro') { this.ui.hud.hideIntro(); this.beginStroke(); } }

  beginStroke() {
    const m = this.match;
    if (m.winner != null) return this.finish();
    this.state = this.isAI ? 'think' : 'aim';
    this.stateT = 0;
    this.speedMul = 1;
    this.aim.power = 0; this.aim.dev = 0; this.aim.split = 0;
    if (m.stroke.type === 'croquet') this.aim.type = this.aim.type || 'drive';
    this.aim.angle = m.defaultAim();
    if (m.stroke.type === 'croquet') m.placeForCroquet(this.aim.angle);
    this.syncBalls(m.balls);
    this.placeChars(false);
    this.camMode = this.isAI ? 'side' : (this.camMode === 'high' ? 'high' : 'aim');
    this.snapCamera = true;
    this.guideDirty = true;
    this.refreshScore();
    const newTurn = m.stroke.n === 0;
    this.ui.hud.turn(this, newTurn);
    if (this.isAI) {
      this.planner = planShot(m, this.sideCfg.skill);
      this.plan = null;
      this.trail.clear(); this.trail2.clear();
    }
  }

  placeChars(initial) {
    const m = this.match;
    const st = m.turnSide;
    const sb = m.balls[st];
    this.chars.forEach((c, i) => {
      if (m.practice && i > 0) return;
      if (i === st && !initial) {
        this.positionStriker();
        c.setPose('address');
        c.root.visible = true;
      } else {
        // stand just off the lawn, level with the striker, watching
        const { W } = this.course;
        const ref = initial ? { x: this.course.start.x, z: this.course.start.z } : sb;
        const sx = i === 0 ? -1 : 1;
        const x = sx * (W / 2 + 0.7), z = Math.max(-this.course.L / 2, Math.min(this.course.L / 2, ref.z + (initial ? i * 1.2 : 0.8)));
        c.root.position.set(x, 0, z);
        c.root.rotation.y = -Math.atan2(ref.x - x, -(ref.z - z));
        c.setPose('watch');
        c.phiOverride = null;
      }
    });
  }

  positionStriker() {
    const m = this.match;
    const c = this.chars[m.turnSide];
    const b = m.balls[m.turnSide];
    const swing = this.swingAngle();
    const [dx, dz] = dirFromAngle(swing);
    c.root.position.set(b.x - dx * BALL_FROM_ROOT, 0, b.z - dz * BALL_FROM_ROOT);
    c.root.rotation.y = -swing;
  }

  swingAngle() {
    return this.match.stroke.type === 'croquet' ? this.aim.angle + this.aim.split * 0.5 : this.aim.angle;
  }

  currentShot(power = this.aim.power) {
    const shot = { angle: this.aim.angle + this.aim.dev, speed: this.powerToSpeed(power), type: this.aim.type, split: this.aim.split };
    return shot;
  }

  // ---------------- input (called by HUD) ----------------
  rotateAim(d) {
    if (this.state !== 'aim') return;
    this.aim.angle += d;
    if (this.match.stroke.type === 'croquet') { this.match.placeForCroquet(this.aim.angle); this.syncBalls(this.match.balls); }
    this.positionStriker();
    this.guideDirty = true;
  }
  setPull(p, dev) {
    if (this.state !== 'aim') return;
    this.aim.power = p;
    this.pullDev = dev;
    this.chars[this.side].phiOverride = 0.12 + p * 1.25;
    this.guideDirty = true;
  }
  cancelPull() {
    this.aim.power = 0;
    this.chars[this.side].phiOverride = null;
    this.guideDirty = true;
  }
  release(p, dev) {
    if (this.state !== 'aim' || p < 0.02) { this.cancelPull(); return; }
    // a crooked swing pushes the ball off line (the real skill of croquet)
    const assist = this.settings.assist === 'full' ? 0.5 : this.settings.assist === 'guide' ? 0.8 : 1;
    this.aim.dev = Math.max(-0.07, Math.min(0.07, dev * 0.1 * assist));
    this.aim.power = p;
    this.startSwing(p);
    this.ui.hud.swingFeedback(Math.abs(dev));
  }
  setShotType(t) { this.aim.type = t; this.guideDirty = true; sfx.tick(); }
  setSplit(s) {
    this.aim.split = Math.max(-1, Math.min(1, s)); this.positionStriker(); this.guideDirty = true;
  }
  toggleCam() {
    if (this.state !== 'aim') return;
    this.camMode = this.camMode === 'aim' ? 'high' : 'aim';
    sfx.tick();
  }
  tapScreen() {
    if (this.state === 'intro') this.skipIntro();
    else if (this.state === 'roll' || this.state === 'think' || this.state === 'aiSwing') this.speedMul = this.speedMul > 1 ? 1 : 3.5;
  }

  startSwing(p) {
    const c = this.chars[this.side];
    this.state = 'swing';
    this.stateT = 0;
    this.swingFrom = c.phiOverride !== null ? c.phiOverride : 0.12 + p * 1.25;
    this.swingPower = p;
    this.trail.clear(); this.trail2.clear();
    this.ui.hud.aimControls(false);
    sfx.whoosh(p);
  }

  launch(shot) {
    const m = this.match;
    this.startPos = m.snapshot();
    this.sim = m.makeSim(shot);
    this.evIdx = 0;
    this.state = 'roll';
    this.stateT = 0;
    this.rollAcc = 0;
    const sb = m.balls[m.turnSide];
    const pw = Math.min(1, shot.speed / 7);
    sfx.mallet(pw);
    const [dx, dz] = dirFromAngle(shot.angle);
    this.particles.burst(sb.x - dx * 0.05, 0.03, sb.z - dz * 0.05, 10 + Math.round(pw * 10), { colors: ['#6aa040', '#4a8030', '#8ac050'], speed: 0.8 + pw, up: 1.2, size: 0.03, life: 0.7 });
    this.camVel = new THREE.Vector2(dx, dz);
    if (this.camMode !== 'high') this.camMode = 'follow';
    this.ui.hud.rolling(true);
    // Physics is deterministic: look ahead for a hoop run or peg-out and stage a slow-mo hoop cam
    const pre = runSim(m.makeSim(shot), 40);
    const ev = pre.events.find(e => e.type === 'pegout') || pre.events.find(e => e.type === 'hoop');
    this.moment = null;
    if (ev && ev.t > 0.5) {
      const tgt = ev.type === 'pegout' ? { x: this.course.peg.x, z: this.course.peg.z, dir: 1 } : (() => { const q = this.course.seq[ev.idx]; const h = this.course.hoops[q.hoop]; return { x: h.x, z: h.z, dir: q.dir }; })();
      const side = (pre.balls[ev.ball].x - tgt.x) >= 0 ? 1 : -1;
      this.moment = { t: ev.t, tgt, side: -side || 1, ball: ev.ball };
    }
  }

  // ---------------- per-frame ----------------
  update(dt) {
    this.t += dt;
    this.stateT += dt;
    this.world.update(dt, this.t);
    for (const c of this.chars) c.update(dt);
    const m = this.match;

    switch (this.state) {
      case 'intro': {
        this.introT += dt;
        const R = Math.max(this.course.W, this.course.L) * 0.85;
        const a = 0.9 + this.introT * 0.22;
        this.camPos.set(Math.sin(a) * R, 6 + Math.sin(this.introT * 0.5) * 1.5, Math.cos(a) * R);
        this.camLook.set(0, 0.5, 0);
        this.applyCamera(1);
        if (this.introT > 5.5) this.skipIntro();
        break;
      }
      case 'think': {
        const budget = performance.now() + 7;
        while (!this.plan && performance.now() < budget) {
          const r = this.planner.next();
          if (r.done) { this.plan = r.value; break; }
        }
        if (this.plan && this.stateT > 1.1 / this.speedMul) {
          this.state = 'aiAim'; this.stateT = 0;
          this.aiFrom = this.aim.angle;
          // shortest rotation
          let d = this.plan.angle - this.aim.angle;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          this.aiTo = this.aim.angle + d;
          this.aim.type = this.plan.type || 'drive';
          this.aim.split = this.plan.split || 0;
          this.camMode = 'aim'; this.snapCamera = true;
          if (m.stroke.type === 'croquet') { this.ui.hud.flashShotType(this.aim.type); this.ui.hud.popup(`${this.aim.type.toUpperCase()} SHOT`, 'roquet'); }
        }
        this.updateCamera(dt);
        break;
      }
      case 'aiAim': {
        const k = Math.min(1, this.stateT * this.speedMul / 0.7);
        const e = k * k * (3 - 2 * k);
        this.aim.angle = this.aiFrom + (this.aiTo - this.aiFrom) * e;
        if (m.stroke.type === 'croquet') { m.placeForCroquet(this.aim.angle); this.syncBalls(m.balls); }
        this.positionStriker();
        if (k >= 1) {
          this.aim.angle = this.plan.angle;
          if (m.stroke.type === 'croquet') { m.placeForCroquet(this.aim.angle); this.syncBalls(m.balls); }
          this.aim.dev = 0;
          this.state = 'aiSwing'; this.stateT = 0;
          this.aiPower = this.speedToPower(this.plan.speed);
        }
        this.updateCamera(dt);
        break;
      }
      case 'aiSwing': {
        const k = Math.min(1, this.stateT * this.speedMul / 0.8);
        const p = this.aiPower * Math.sin(k * Math.PI / 2);
        this.chars[this.side].phiOverride = 0.12 + p * 1.25;
        if (k >= 1 && this.stateT * this.speedMul > 1.0) {
          // AI shots carry their speed exactly
          this.aim.power = this.aiPower;
          this.startSwing(this.aiPower);
          this.aiSpeedExact = this.plan.speed;
        }
        this.updateCamera(dt);
        break;
      }
      case 'aim': {
        if (this.guideDirty) { this.updateGuide(); this.guideDirty = false; }
        this.updateCamera(dt);
        break;
      }
      case 'swing': {
        const c = this.chars[this.side];
        const dur = 0.11 + (1 - this.swingPower) * 0.12;
        const k = this.stateT / dur;
        if (k < 1) {
          c.phiOverride = this.swingFrom * (1 - k * k);
        } else {
          this.launchShot();
          c.phiOverride = null;
          c.pose.phi = -0.5 - this.swingPower * 0.5; // follow through
          c.setPose('address');
        }
        this.updateCamera(dt);
        break;
      }
      case 'roll': {
        let slow = 1;
        const mo = this.moment;
        if (mo && this.camMode !== 'high') {
          const tt = this.sim.t;
          if (tt > mo.t - 0.6 && tt < mo.t + 0.55) {
            if (this.camMode !== 'hoop') { this.camMode = 'hoop'; this.snapCamera = true; }
            slow = this.speedMul > 1 ? 1 : 0.4;
          } else if (this.camMode === 'hoop' && tt >= mo.t + 0.55) { this.camMode = 'follow'; }
        }
        this.rollAcc += dt * this.speedMul * slow;
        let steps = 0;
        while (this.rollAcc >= DT && !this.sim.done && steps < 2000) {
          stepSim(this.sim);
          this.rollAcc -= DT; steps++;
          this.processEvents();
        }
        this.syncBalls(this.sim.balls);
        let vmax = 0;
        for (const b of this.sim.balls) if (b.inPlay && b.moving) vmax = Math.max(vmax, Math.hypot(b.vx, b.vz));
        setRoll(vmax * Math.min(1.5, slow * this.speedMul));
        this.updateCamera(dt);
        if (this.sim.done) { setRoll(0); this.finishStroke(); }
        break;
      }
      case 'result': {
        this.updateCamera(dt);
        if (this.stateT > this.resultDelay / this.speedMul) {
          this.ui.hud.clearBanner();
          this.beginStroke();
        }
        break;
      }
      case 'over': {
        const w = this.chars[this.match.winner] || this.chars[0];
        const a = this.t * 0.35;
        const p = w.root.position;
        this.camPos.set(p.x + Math.sin(a) * 3.2, 1.6, p.z + Math.cos(a) * 3.2);
        this.camLook.set(p.x, 1.1, p.z);
        this.applyCamera(1 - Math.exp(-dt * 3));
        if (this.stateT > 3.8 && !this.endShown) { this.endShown = true; this.app.onMatchEnd(this.result()); }
        break;
      }
    }
    // see-through striker while lining up from behind
    const aimCam = this.camMode === 'aim' && ['aim', 'aiAim', 'aiSwing', 'swing'].includes(this.state);
    this.chars.forEach((c, i) => {
      const near = c.root.position.distanceTo(this.camera.position) < 3.2;
      c.setOpacity((aimCam && i === m.turnSide) || (near && this.state === 'roll') ? 0.45 : 1);
    });
    this.updateMarkers(dt);
    this.particles.update(dt, this.camera);
  }

  launchShot() {
    if (this.aiSpeedExact) {
      const sp = this.aiSpeedExact; this.aiSpeedExact = null;
      this.launch({ angle: this.plan.angle, speed: sp, type: this.plan.type, split: this.plan.split });
    } else this.launch(this.currentShot(this.swingPower));
  }

  processEvents() {
    const evs = this.sim.events;
    const m = this.match;
    while (this.evIdx < evs.length) {
      const e = evs[this.evIdx++];
      const b = this.sim.balls[e.ball];
      switch (e.type) {
        case 'ball': sfx.clack(e.speed); {
          const a = this.sim.balls[e.a], c = this.sim.balls[e.b];
          this.particles.burst((a.x + c.x) / 2, BALL_R, (a.z + c.z) / 2, 5, { colors: ['#ffffff', '#ffe080'], speed: 0.6, up: 0.8, size: 0.02, life: 0.3, gravity: 2 });
        } break;
        case 'iron': sfx.iron(e.speed);
          this.particles.burst(b.x, BALL_R * 1.5, b.z, 4, { colors: ['#ffffff', '#ffd080'], speed: 0.8, up: 0.8, size: 0.018, life: 0.25, gravity: 2 });
          break;
        case 'peg': sfx.peg(e.speed); break;
        case 'wall': sfx.thud(); break;
        case 'hoop': {
          sfx.hoopRun();
          const h = this.course.hoops[this.course.seq[e.idx].hoop];
          const cols = [BALL_COLORS[m.balls[e.ball].color].hex, '#ffffff', '#ffd040'];
          this.particles.burst(h.x, 0.35, h.z, 40, { colors: cols, speed: 1.6, up: 3.2, size: 0.05, life: 1.6, gravity: 4, drag: 1.2 });
          const strikerScored = e.ball === m.turnSide;
          const dist = Math.hypot(h.x - this.startPos[e.ball].x, h.z - this.startPos[e.ball].z);
          const word = !strikerScored ? 'PEELED!' : dist > 4 ? pick(COMMENTARY.longhoop) : pick(COMMENTARY.hoop);
          this.ui.hud.popup(word, 'good', `HOOP ${this.course.seq[e.idx].name}`);
          this.world.cheer(dist > 4 ? 1 : 0.8);
          sfx.applause(dist > 4 ? 1 : 0.7, 2.4);
          if (strikerScored) this.chars[m.turnSide].setPose('celebrate');
          setTimeout(() => this.refreshScore(), 50);
          break;
        }
        case 'roquet': {
          sfx.roquet();
          const tgt = this.startPos[e.target], s0 = this.startPos[e.ball];
          const dist = Math.hypot(tgt.x - s0.x, tgt.z - s0.z);
          this.ui.hud.popup(dist > 6 ? pick(COMMENTARY.longroquet) : pick(COMMENTARY.roquet), 'roquet', dist > 1 ? `${dist.toFixed(1)} m` : '');
          this.world.cheer(0.6);
          sfx.applause(0.5, 1.5);
          break;
        }
        case 'off':
          if (e.ball === m.turnSide || this.sim.opts.mode === 'croquet') this.ui.hud.popup(pick(COMMENTARY.off), 'bad');
          break;
        case 'pegout':
          sfx.fanfare();
          this.ui.hud.popup(pick(COMMENTARY.pegout), 'good');
          this.world.cheer(1.2);
          sfx.applause(1.2, 4);
          break;
      }
    }
  }

  finishStroke() {
    const m = this.match;
    const side = m.turnSide;
    const wasCroquet = m.stroke.type === 'croquet';
    this.ui.hud.rolling(false);
    const res = m.resolve(this.sim, this.startPos);
    this.sim = null;
    this.syncBalls(m.balls);
    this.refreshScore();
    this.state = 'result';
    this.stateT = 0;
    this.resultDelay = 1.3;
    const name = this.cfg.sides[side].name;
    if (m.winner != null) {
      this.finish();
      return;
    }
    if (m.practice) {
      this.resultDelay = res.scored.length ? 1.2 : 0.7;
      return;
    }
    if (res.turnEnds) {
      let sub = `${this.cfg.sides[m.turnSide].name} to play`;
      if (res.rattle) { this.ui.hud.popup(pick(COMMENTARY.rattle), 'bad'); sfx.gasp(); }
      else if (!res.scored.length && !res.roquet && !wasCroquet) { /* plain miss */ }
      this.ui.hud.banner('TURN OVER', sub);
      this.chars[side].setPose(res.rattle ? 'dismay' : 'stand');
      if (res.rattle) sfx.groan();
      this.resultDelay = 1.6;
    } else if (res.next === 'croquet') {
      this.ui.hud.banner('TAKE CROQUET', 'Place your ball against theirs');
      this.aim.type = 'drive';
      this.resultDelay = 1.2;
    } else {
      this.ui.hud.banner(wasCroquet ? 'CONTINUATION' : 'BONUS STROKE', `${name} plays again`);
      this.resultDelay = 1.1;
    }
  }

  finish() {
    this.state = 'over';
    this.stateT = 0;
    const w = this.match.winner;
    this.chars.forEach((c, i) => c.setPose(i === w ? 'celebrate' : 'dismay'));
    if (this.cfg.mode !== 'practice') {
      const wc = this.chars[w];
      // winner stands up for the camera
      const b = this.match.balls[w];
      wc.root.position.set(b.x + 0.6, 0, b.z + 0.6);
    }
    this.trail.clear(); this.trail2.clear();
    this.ui.hud.aimControls(false);
    playMusic('victory');
  }

  result() {
    const m = this.match;
    const w = m.winner;
    return {
      winner: w,
      points: [m.points(0), m.points(1)],
      margin: m.points(w) - m.points(1 - w),
      stats: m.stats,
      turns: m.turnCount,
      strokes: m.stats[0].strokes,
      cfg: this.cfg,
    };
  }

  // ---------------- visuals ----------------
  syncBalls(balls) {
    balls.forEach((b, i) => {
      const v = this.ballViews[i];
      const vis = b.inPlay && !b.pegged;
      v.mesh.visible = v.sh.visible = vis;
      if (!vis) return;
      const dx = b.x - v.mesh.position.x, dz = b.z - v.mesh.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-5 && d < 1) {
        const axis = new THREE.Vector3(-dz, 0, dx).normalize();
        // rolling: rotate about axis perpendicular to motion
        const q = new THREE.Quaternion().setFromAxisAngle(axis.negate(), d / BALL_R);
        v.mesh.quaternion.premultiply(q);
      }
      v.mesh.position.set(b.x, BALL_R, b.z);
      v.sh.position.set(b.x + 0.012, 0.004, b.z + 0.012);
    });
  }

  updateMarkers(dt) {
    const m = this.match;
    const sb = m.balls[m.turnSide];
    const show = (this.state === 'aim' || this.state === 'think' || this.state === 'aiAim' || this.state === 'aiSwing') && sb.inPlay;
    this.ring.visible = show;
    if (show) {
      const s = 1 + Math.sin(this.t * 6) * 0.15;
      this.ring.position.set(sb.x, 0.008, sb.z);
      this.ring.scale.set(s, 1, s);
      this.ring.material.uniforms.uColor.value.set(BALL_COLORS[sb.color].hex).lerp(new THREE.Color(1, 1, 1), 0.5);
    }
    const t = m.target(sb);
    const vis = this.state !== 'over' && this.state !== 'intro' && sb.inPlay && this.camMode !== 'hoop';
    this.beacon.visible = this.chevron.visible = vis;
    if (vis) {
      const col = BALL_COLORS[sb.color].hex;
      this.beacon.material.uniforms.uColor.value.set(col).lerp(new THREE.Color(1, 1, 1), 0.25);
      this.chevron.material.uniforms.uColor.value.set(col).lerp(new THREE.Color(1, 1, 1), 0.5);
      this.beacon.position.set(t.x, (t.type === 'peg' ? 0.75 : 0.62) + Math.sin(this.t * 3) * 0.05, t.z);
      this.beacon.rotation.y += dt * 2.5;
      // keep the beacon readable from far away
      const dist = this.camera.position.distanceTo(this.beacon.position);
      const sc = Math.max(1, dist / 7);
      this.beacon.scale.setScalar(sc);
      if (t.type === 'hoop') {
        this.chevron.visible = true;
        const z = t.z - t.dir * (0.35 + (Math.sin(this.t * 4) * 0.5 + 0.5) * 0.12);
        this.chevron.position.set(t.x, 0.01, z);
        this.chevron.rotation.y = t.dir > 0 ? Math.PI : 0;
        this.chevron.scale.setScalar(Math.max(1, sc * 0.6));
      } else this.chevron.visible = false;
    }
  }

  updateGuide() {
    const m = this.match;
    const mode = this.settings.assist;
    const p = this.aim.power;
    const shot = this.currentShot(Math.max(p, 0.0001));
    const st = m.turnSide;
    const croquet = m.stroke.type === 'croquet';
    const sbCol = BALL_COLORS[m.balls[st].color].hex;
    if (p < 0.005) {
      // idle: show direction line only
      const b = m.balls[croquet ? m.stroke.croqueted : st];
      const [dx, dz] = dirFromAngle(this.aim.angle);
      const pts = [];
      for (let i = 1; i <= 14; i++) pts.push([b.x + dx * i * 0.18, b.z + dz * i * 0.18, 1 - i / 16]);
      this.trail.set(pts, { color: '#ffffff' });
      this.trail2.clear();
      this.ui.hud.distance(null);
      return;
    }
    if (mode === 'pro') {
      const b = m.balls[st];
      const [dx, dz] = dirFromAngle(shot.angle);
      const pts = [];
      for (let i = 1; i <= 10; i++) pts.push([b.x + dx * i * 0.15, b.z + dz * i * 0.15, 1 - i / 12]);
      this.trail.set(pts);
      this.trail2.clear();
      this.ui.hud.distance(null, p);
      return;
    }
    const sim = m.makeSim(shot);
    const paths = sim.balls.map(() => []);
    let n = 0;
    const firstContact = mode === 'guide';
    let stopAt = Infinity;
    while (!sim.done && n < 9000) {
      stepSim(sim);
      n++;
      if (n % 6 === 0) sim.balls.forEach((b, i) => { if (b.moving) paths[i].push([b.x, b.z]); });
      if (firstContact && sim.events.some(e => e.type === 'ball' || e.type === 'iron' || e.type === 'peg') && stopAt === Infinity) stopAt = n;
      if (n > stopAt + 1) break;
    }
    const thin = (arr, every) => arr.filter((_, i) => i % every === 0).map((q, i, a) => [q[0], q[1], 1 - 0.5 * i / Math.max(1, a.length)]);
    const sp = thin(paths[st], 2);
    this.trail.set(sp, { color: '#ffffff' });
    const other = croquet ? m.stroke.croqueted : paths.findIndex((pp, i) => i !== st && pp.length > 2);
    if (other != null && other >= 0 && paths[other].length && mode === 'full') {
      this.trail2.set(thin(paths[other], 2), { color: BALL_COLORS[m.balls[other].color].hex === '#1b1b1e' ? '#888888' : BALL_COLORS[m.balls[other].color].hex });
    } else if (croquet && paths[m.stroke.croqueted].length) {
      this.trail2.set(thin(paths[m.stroke.croqueted], 2).slice(0, 18), { color: '#ffd040' });
    } else this.trail2.clear();
    // predicted roll distance of the striker
    const s0 = m.balls[st], s1 = sim.balls[st];
    const scored = sim.events.some(e => e.type === 'hoop' && e.ball === st);
    const roq = sim.roquet != null;
    this.ui.hud.distance(Math.hypot(s1.x - s0.x, s1.z - s0.z), p, mode === 'full' ? (scored ? 'HOOP' : roq ? 'ROQUET' : '') : '');
  }

  updateCamera(dt) {
    const m = this.match;
    const st = m.turnSide;
    const sb = m.balls[st];
    const portrait = this.app.renderer.aspect < 1;
    this.camera.fov = portrait ? 64 : 50;
    const swing = this.swingAngle();
    const [dx, dz] = dirFromAngle(swing);
    const rx = -dz, rz = dx;
    let k = 1 - Math.exp(-dt * 5);
    if (this.camMode === 'aim' || (this.state === 'swing' && this.camMode !== 'high')) {
      const off = portrait ? 0.45 : 0.75;
      const back = portrait ? 3.0 : 3.4, up = portrait ? 2.5 : 2.05, ahead = portrait ? 1.6 : 3.2;
      this.camPos.set(sb.x - dx * back + rx * off, up, sb.z - dz * back + rz * off);
      this.camLook.set(sb.x + dx * ahead, 0.0, sb.z + dz * ahead);
      k = 1 - Math.exp(-dt * 10);
    } else if (this.camMode === 'high') {
      this.camPos.set(sb.x - dx * 5.5, 13, sb.z - dz * 5.5);
      this.camLook.set(sb.x + dx * 5, 0, sb.z + dz * 5);
      k = 1 - Math.exp(-dt * 6);
    } else if (this.camMode === 'side') {
      // looking at the AI player while they consider the shot
      const c = this.chars[st].root.position;
      this.camPos.set(c.x + rx * 2.8 + dx * 1.2, 1.4, c.z + rz * 2.8 + dz * 1.2);
      this.camLook.set(c.x + dx * 0.4, 0.9, c.z + dz * 0.4);
      k = 1 - Math.exp(-dt * 4);
    } else if (this.camMode === 'hoop' && this.moment) {
      const { tgt, side } = this.moment;
      const b = this.sim ? this.sim.balls[this.moment.ball] : sb;
      this.camPos.set(tgt.x + side * 1.35, 0.32, tgt.z + tgt.dir * 1.05);
      this.camLook.set(tgt.x + (b.x - tgt.x) * 0.25, 0.1, tgt.z + (b.z - tgt.z) * 0.25);
      k = 1 - Math.exp(-dt * 6);
    } else if (this.camMode === 'follow' && this.sim) {
      // follow the centroid of moving balls
      let fx = 0, fz = 0, w = 0, vx = 0, vz = 0, spread = 0;
      for (const b of this.sim.balls) {
        if (!b.inPlay) continue;
        const s = Math.hypot(b.vx, b.vz);
        if (s < 0.02 && b.id !== st) continue;
        const ww = b.id === st ? 0.6 + s : s;
        fx += b.x * ww; fz += b.z * ww; vx += b.vx * ww; vz += b.vz * ww; w += ww;
      }
      if (w > 0) { fx /= w; fz /= w; }
      else { fx = this.sim.balls[st].x; fz = this.sim.balls[st].z; }
      for (const b of this.sim.balls) if (b.inPlay && b.moving) spread = Math.max(spread, Math.hypot(b.x - fx, b.z - fz));
      const vm = Math.hypot(vx, vz);
      if (vm > 0.05) { this.camVel.x += (vx / vm - this.camVel.x) * Math.min(1, dt * 2); this.camVel.y += (vz / vm - this.camVel.y) * Math.min(1, dt * 2); }
      const cl = Math.hypot(this.camVel.x, this.camVel.y) || 1;
      const ux = this.camVel.x / cl, uz = this.camVel.y / cl;
      const back = 3.2 + spread * 0.6, up = 1.6 + spread * 0.5;
      this.camPos.set(fx - ux * back + uz * 0.6, up, fz - uz * back - ux * 0.6);
      this.camLook.set(fx + ux * 1.2, 0.1, fz + uz * 1.2);
      k = 1 - Math.exp(-dt * 3.5);
    } else if (this.state === 'result') {
      k = 1 - Math.exp(-dt * 2);
    }
    if (this.snapCamera) { k = 1; this.snapCamera = false; }
    this.applyCamera(k);
  }

  applyCamera(k) {
    if (!this._cp) { this._cp = this.camPos.clone(); this._cl = this.camLook.clone(); }
    this._cp.lerp(this.camPos, k);
    this._cl.lerp(this.camLook, k);
    this.camera.position.copy(this._cp);
    this.camera.lookAt(this._cl);
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.app.renderer.render(this.scene, this.camera);
  }
}
