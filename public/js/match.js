// Rules of the game: single-ball-a-side Association-style croquet.
// - One stroke per turn, plus continuation strokes:
//   * running your hoop in order earns one extra stroke
//   * hitting (roqueting) a live ball earns a croquet stroke, then one continuation stroke
//   * each ball may be roqueted once per hoop per turn (it becomes "dead" until you run a hoop)
// - Ball off the lawn is replaced on the yard-line. Striker off in a normal stroke, or any ball
//   off in a croquet stroke, ends the turn.
// - Once all hoops are run your ball is a rover: hit the peg to win.
import { BALL_R, buildPosts, createSim, strike, cloneBalls, dirFromAngle } from './physics.js';

export const SPIN = { stop: 0.55, drive: 1.15, roll: 2.1 };

export class Match {
  constructor({ course, venue, sides, format = 'short', practice = false }) {
    this.course = course;
    this.venue = venue;
    this.posts = buildPosts(course);
    this.sides = sides;           // [{charId, name, color, isAI, skill}]
    this.format = format;
    this.practice = practice;
    this.balls = sides.map((s, i) => ({
      id: i, owner: i, color: s.color,
      x: 0, z: 0, vx: 0, vz: 0, sx: 0, sz: 0,
      inPlay: false, moving: false, hoopIdx: 0, entered: false, off: false, pegged: false,
    }));
    this.turnSide = 0;
    this.turnCount = [0, 0];
    this.totalTurns = 0;
    this.stroke = { type: 'normal', croqueted: null, n: 0 };
    this.dead = new Set();
    this.winner = null;
    this.hoopsThisTurn = 0;
    this.stats = sides.map(() => ({ roquets: 0, longestHoop: 0, longestRoquet: 0, bestBreak: 0, strokes: 0, hoops: 0 }));
    this.startTurn();
  }

  get striker() { return this.balls[this.turnSide]; }
  get nHoops() { return this.course.seq.length; }
  points(side) { const b = this.balls[side]; return b.hoopIdx + (b.pegged ? 1 : 0); }
  target(ball) {
    if (ball.hoopIdx >= this.nHoops) return { type: 'peg', x: this.course.peg.x, z: this.course.peg.z };
    const s = this.course.seq[ball.hoopIdx];
    const h = this.course.hoops[s.hoop];
    return { type: 'hoop', x: h.x, z: h.z, dir: s.dir, name: s.name, hoop: s.hoop };
  }

  startTurn() {
    this.dead.clear();
    this.stroke = { type: 'normal', croqueted: null, n: 0 };
    this.hoopsThisTurn = 0;
    this.turnCount[this.turnSide]++;
    this.totalTurns++;
    const b = this.striker;
    if (!b.inPlay) this.placeAtStart(b);
  }

  placeAtStart(b) {
    const st = this.course.start;
    let x = st.x, z = st.z;
    for (let k = 0; k < 8; k++) {
      const clash = this.balls.some(o => o !== b && o.inPlay && Math.hypot(o.x - x, o.z - z) < BALL_R * 3);
      if (!clash) break;
      x += 0.6;
    }
    Object.assign(b, { x, z, inPlay: true, moving: false, vx: 0, vz: 0, sx: 0, sz: 0, off: false });
  }

  // Default aim: toward the striker's objective
  defaultAim() {
    const b = this.striker;
    if (this.stroke.type === 'croquet') {
      const c = this.balls[this.stroke.croqueted];
      const t = this.target(b);
      return Math.atan2(t.x - c.x, -(t.z - c.z));
    }
    const t = this.target(b);
    let tx = t.x, tz = t.z;
    if (t.type === 'hoop') {
      // if in front of hoop, aim through it; otherwise aim at an approach spot
      const d = (b.z - t.z) * t.dir;
      if (d > -0.05) { tz = t.z - t.dir * 0.9; }
    }
    return Math.atan2(tx - b.x, -(tz - b.z));
  }

  // Position striker in contact with croqueted ball for a croquet stroke, given the line-of-centres angle.
  placeForCroquet(angle, balls = this.balls) {
    const s = balls[this.turnSide], c = balls[this.stroke.croqueted];
    const [dx, dz] = dirFromAngle(angle);
    s.x = c.x - dx * (2 * BALL_R + 0.0004);
    s.z = c.z - dz * (2 * BALL_R + 0.0004);
    s.vx = s.vz = s.sx = s.sz = 0; s.moving = false;
  }

  // Build a simulation for a shot. shot: {angle, power(0..1), speed, type:'stop'|'drive'|'roll', split}
  makeSim(shot, balls = cloneBalls(this.balls)) {
    const st = this.turnSide;
    const croquet = this.stroke.type === 'croquet';
    if (croquet) this.placeForCroquet(shot.angle, balls);
    for (const b of balls) { b.off = false; b.rollDist = 0; }
    const sb = balls[st];
    const swing = croquet ? shot.angle + (shot.split || 0) * 0.5 : shot.angle;
    const spin = croquet ? SPIN[shot.type || 'drive'] : (shot.spin || 0);
    strike(sb, swing, shot.speed, spin);
    return createSim(this.course, this.posts, balls, {
      striker: st, mode: croquet ? 'croquet' : 'normal', dead: new Set(this.dead),
    });
  }

  replaceOffBall(b, balls = this.balls) {
    const { W, L, yard } = this.course;
    b.x = Math.max(-W / 2 + yard, Math.min(W / 2 - yard, b.x));
    b.z = Math.max(-L / 2 + yard, Math.min(L / 2 - yard, b.z));
    for (let k = 0; k < 10; k++) {
      const o = balls.find(o => o !== b && o.inPlay && Math.hypot(o.x - b.x, o.z - b.z) < 2 * BALL_R + 0.005);
      if (!o) break;
      // slide along yard line
      if (Math.abs(Math.abs(b.x) - (W / 2 - yard)) < 0.01) b.z += 2.2 * BALL_R; else b.x += 2.2 * BALL_R;
    }
    b.off = false;
  }

  // Apply a finished simulation to the match state and work out what happens next.
  resolve(sim, startPositions) {
    const st = this.turnSide;
    const res = { msgs: [], turnEnds: false, next: 'normal', scored: [], roquet: null, off: [], pegout: null, peel: [], rattle: false };
    const croquet = this.stroke.type === 'croquet';
    const sb0 = startPositions[st];
    // copy ball states back
    sim.balls.forEach((b, i) => Object.assign(this.balls[i], b, { moving: false, vx: 0, vz: 0, sx: 0, sz: 0 }));
    this.stats[st].strokes++;

    let hoopRun = false;
    for (const ev of sim.events) {
      if (ev.type === 'hoop') {
        const owner = this.balls[ev.ball].owner;
        this.stats[owner].hoops++;
        if (ev.ball === st) {
          hoopRun = true;
          const h = this.course.hoops[this.course.seq[ev.idx].hoop];
          const dist = Math.hypot(h.x - sb0.x, h.z - sb0.z);
          this.stats[st].longestHoop = Math.max(this.stats[st].longestHoop, dist);
          res.scored.push({ idx: ev.idx, dist });
          this.hoopsThisTurn++;
          this.stats[st].bestBreak = Math.max(this.stats[st].bestBreak, this.hoopsThisTurn);
          this.dead.clear();
        } else {
          res.peel.push({ ball: ev.ball, idx: ev.idx });
        }
      } else if (ev.type === 'roquet') {
        const tgt = startPositions[ev.target];
        const dist = Math.hypot(tgt.x - sb0.x, tgt.z - sb0.z) - 2 * BALL_R;
        res.roquet = { target: ev.target, dist };
        this.stats[st].roquets++;
        this.stats[st].longestRoquet = Math.max(this.stats[st].longestRoquet, dist);
      } else if (ev.type === 'pegout') {
        res.pegout = ev.ball;
      } else if (ev.type === 'off') {
        res.off.push(ev.ball);
      }
    }
    // rattle detection: striker clipped its own target hoop's iron without scoring
    if (!hoopRun && !res.roquet) {
      const t = this.target(sb0);
      if (t.type === 'hoop' && sim.events.some(e => e.type === 'iron' && e.ball === st && e.hoop === t.hoop)) res.rattle = true;
    }

    // Peg out ends the game
    if (res.pegout != null) {
      const b = this.balls[res.pegout];
      b.pegged = true; b.inPlay = false;
      this.winner = b.owner;
      res.turnEnds = true;
      return res;
    }

    // Off-lawn balls go to the yard-line
    const strikerOff = res.off.includes(st);
    for (const id of res.off) this.replaceOffBall(this.balls[id]);

    if (this.practice) {
      // practice: always continue, no opponent
      this.stroke = { type: 'normal', croqueted: null, n: this.stroke.n + 1 };
      if (this.balls[st].hoopIdx >= this.nHoops && res.pegout == null) { /* rover */ }
      return res;
    }

    if (croquet) {
      if (res.off.length) { res.turnEnds = true; }
      else { res.next = 'normal'; }
    } else if (res.roquet) {
      // roquet before going off is fine; ball is taken in hand
      this.dead.add(res.roquet.target);
      res.next = 'croquet';
    } else if (strikerOff) {
      res.turnEnds = true;
    } else if (hoopRun) {
      res.next = 'normal';
    } else {
      res.turnEnds = true;
    }

    if (res.turnEnds) {
      this.turnSide = 1 - this.turnSide;
      this.startTurn();
    } else if (res.next === 'croquet') {
      this.stroke = { type: 'croquet', croqueted: res.roquet.target, n: this.stroke.n + 1 };
    } else {
      this.stroke = { type: 'normal', croqueted: null, n: this.stroke.n + 1 };
    }
    return res;
  }

  snapshot() { return cloneBalls(this.balls); }
}
