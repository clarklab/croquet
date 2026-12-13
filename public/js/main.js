// App shell: boot, title scene, menus, career progression, saves, main loop.
import * as THREE from '../vendor/three.module.min.js';
import { PS1Renderer, SHARED } from './ps1.js';
import { UI, segBind, $, $$, esc } from './ui.js';
import { CHARACTERS, VENUES, TIERS, makeCourse } from './data.js';
import { World, applyTime } from './world.js';
import { Character } from './models.js';
import { Game } from './game.js';
import { initAudio, sfx, playMusic, setVolumes, stopAmbience, startAmbience, setRoll } from './audio.js';

const SAVE_KEY = 'tipcl.save.v1';
const TIPS = [
  'TIP: Pull the mallet pad straight down. Wobbly swings wander off line.',
  'TIP: A STOP shot sends their ball miles and leaves yours behind.',
  'TIP: Running a hoop earns you another stroke. Keep the break going!',
  'TIP: Tap the screen while balls are rolling to fast-forward.',
  'TIP: You can only roquet each ball once per hoop. Make it count.',
  'TIP: Approach a hoop from straight in front. Angled shots rattle out.',
  'TIP: Tap CAM for a high view of the lawn.',
  'TIP: Lawns are not perfectly flat. Watch the borrow on long putts.',
];

class App {
  constructor() {
    this.canvas = $('#view');
    this.renderer = new PS1Renderer(this.canvas);
    this.ui = new UI(this);
    this.game = null;
    this.portraits = {};
    this.loadSave();
    this.settings = this.save.settings;
    this.applySettings();
    window.addEventListener('resize', () => this.renderer.resize());
    this.last = performance.now();
    this.clock = 0;
  }

  // ---------- persistence ----------
  loadSave() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { }
    this.save = Object.assign({ career: {}, settings: {}, drill: {}, seenHint: false, champion: false }, s || {});
    this.save.settings = Object.assign({ name: 'Rookie', assist: 'full', sfx: 0.9, music: 0.55, res: 'med', jitter: 1, dither: 1, scan: 1 }, this.save.settings);
  }
  persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { } }
  applySettings() {
    const s = this.settings;
    this.renderer.setQuality(s.res);
    SHARED.uSnap.value = +s.jitter;
    SHARED.uDither.value = +s.dither;
    document.body.classList.toggle('no-scan', !+s.scan);
    setVolumes(s.sfx, s.music);
  }

  // ---------- boot ----------
  async boot() {
    const fill = $('#bootFill'), txt = $('#bootTxt');
    const step = (p, t) => { fill.style.width = (p * 100) + '%'; txt.textContent = t; return new Promise(r => setTimeout(r, 30)); };
    this.ui.show('boot');
    await step(0.1, 'MOWING THE LAWN…');
    try { await document.fonts.load('20px "Russo One"'); await document.fonts.load('20px VT323'); } catch (e) { }
    await step(0.35, 'POLISHING THE HOOPS…');
    this.renderPortraits();
    await step(0.7, 'BREWING THE TEA…');
    this.buildTitleScene();
    await step(1, 'READY');
    this.bindMenus();
    const og = new URLSearchParams(location.search).get('og');
    if (og !== null) { this.ogMode(og); return; }
    this.toTitle();
    requestAnimationFrame(t => this.frame(t));
  }

  renderPortraits() {
    const r = this.renderer.renderer;
    const size = 64;
    const rt = new THREE.WebGLRenderTarget(size, size, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
    const scene = new THREE.Scene();
    applyTime('noon');
    SHARED.uLightDir.value.set(0.45, 0.55, 0.75).normalize();
    SHARED.uFillDir.value.set(-0.6, 0.2, 0.6).normalize();
    SHARED.uFillColor.value.set('#8090b0').multiplyScalar(0.5);
    SHARED.uSky.value.set('#a0b0c0').multiplyScalar(0.55);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
    const oldRes = SHARED.uRes.value.clone();
    SHARED.uRes.value.set(size, size);
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const buf = new Uint8Array(size * size * 4);
    const bgs = { player: '#2456c9', thomas: '#7a1a14' };
    for (const id in CHARACTERS) {
      const ch = new Character(CHARACTERS[id], '#2456c9');
      ch.setPose('stand'); ch.pose = { ...ch.target };
      ch.update(0);
      ch.head.rotation.y = 0.35;
      scene.clear();
      scene.background = new THREE.Color(bgs[id] || '#2a5a3a');
      scene.add(ch.root);
      ch.root.rotation.y = Math.PI;
      ch.root.updateMatrixWorld(true);
      const hp = new THREE.Vector3(); ch.head.getWorldPosition(hp);
      cam.position.set(hp.x + 0.12, hp.y + 0.12, hp.z + 0.78);
      cam.lookAt(hp.x, hp.y + 0.1, hp.z);
      r.setRenderTarget(rt);
      r.render(scene, cam);
      r.readRenderTargetPixels(rt, 0, 0, size, size, buf);
      const img = ctx.createImageData(size, size);
      for (let y = 0; y < size; y++) img.data.set(buf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      ctx.putImageData(img, 0, 0);
      // frame + stripes
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let y = 0; y < size; y += 3) ctx.fillRect(0, y, size, 1);
      this.portraits[id] = canvas.toDataURL();
      if (id === 'thomas') { const keep = document.createElement('canvas'); keep.width = keep.height = size; keep.getContext('2d').drawImage(canvas, 0, 0); World.commissioner = keep; }
    }
    r.setRenderTarget(null);
    SHARED.uRes.value.copy(oldRes);
    rt.dispose();
  }
  portrait(id) { return this.portraits[id] || ''; }

  buildTitleScene() {
    const venue = VENUES.ivey;
    const course = makeCourse(venue, 'short');
    this.titleWorld = new World(venue, course);
    const th = new Character(CHARACTERS.thomas, '#c62a22');
    th.root.position.set(-1.6, 0, course.L / 2 - 3.2);
    th.root.rotation.y = Math.PI + 0.35;
    th.setPose('stand');
    this.titleWorld.add(th.root);
    this.titleThomas = th;
    // a few balls posed on the lawn
    const balls = [];
    this.titleCam = new THREE.PerspectiveCamera(50, 1, 0.05, 420);
    this.titleCourse = course;
  }

  toTitle() {
    this.ui.show('title');
    this.titleMode = 'title';
    applyTime(this.titleWorld.venue.time);
  }

  ogMode(kind) {
    // Rendering mode used to capture the og:image / icons
    document.body.classList.add('og');
    this.ui.show(kind === 'icon' ? '' : 'title');
    $('#pressStart').style.display = 'none';
    $('.title-foot').style.display = 'none';
    this.titleMode = 'title';
    applyTime('sunset');
    this.ogT = 0;
    const loop = (t) => { this.clock = 7.5; this.renderTitle(0); window.__ogReady = true; requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ---------- menus ----------
  bindMenus() {
    const unlockAudio = () => { initAudio(); setVolumes(this.settings.sfx, this.settings.music); };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('touchend', unlockAudio, { passive: true });
    window.addEventListener('click', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    $('#title').addEventListener('click', () => { unlockAudio(); sfx.ui(); playMusic('menu'); this.toMenu(); });
    $$('[data-go]').forEach(b => b.addEventListener('click', () => { sfx.ui(); this.go(b.dataset.go); }));
    $$('[data-back]').forEach(b => b.addEventListener('click', () => { sfx.back(); this.toMenu(); }));

    // options
    $('#optName').value = this.settings.name;
    $('#optName').addEventListener('input', e => { this.settings.name = e.target.value.trim().slice(0, 14) || 'Rookie'; this.persist(); });
    segBind($('#optAssist'), this.settings.assist, v => { this.settings.assist = v; this.persist(); this.pauseAssistSet && this.pauseAssistSet(v); });
    this.pauseAssistSet = segBind($('#pAssist'), this.settings.assist, v => { this.settings.assist = v; this.persist(); if (this.game) this.game.guideDirty = true; });
    segBind($('#optRes'), this.settings.res, v => { this.settings.res = v; this.persist(); this.applySettings(); });
    segBind($('#optJitter'), this.settings.jitter, v => { this.settings.jitter = +v; this.persist(); this.applySettings(); });
    segBind($('#optDither'), this.settings.dither, v => { this.settings.dither = +v; this.persist(); this.applySettings(); });
    segBind($('#optScan'), this.settings.scan, v => { this.settings.scan = +v; this.persist(); this.applySettings(); });
    $('#optSfx').value = this.settings.sfx; $('#optMusic').value = this.settings.music;
    $('#optSfx').addEventListener('input', e => { this.settings.sfx = +e.target.value; setVolumes(this.settings.sfx, this.settings.music); this.persist(); });
    $('#optSfx').addEventListener('change', () => sfx.mallet(0.6));
    $('#optMusic').addEventListener('input', e => { this.settings.music = +e.target.value; setVolumes(this.settings.sfx, this.settings.music); this.persist(); });
    $('#optReset').addEventListener('click', () => {
      if (confirm('Reset all League progress?')) { this.save.career = {}; this.save.champion = false; this.save.drill = {}; this.persist(); sfx.back(); }
    });

    // pause
    $('#resumeBtn').addEventListener('click', () => this.resume());
    $('#restartBtn').addEventListener('click', () => { this.ui.modal('pause', false); this.paused = false; this.startGame(this.game.cfg); });
    $('#quitBtn').addEventListener('click', () => { this.ui.modal('pause', false); this.paused = false; this.endGame(); this.toMenu(); });
    $('#howBtn2').addEventListener('click', () => { this.ui.modal('pause', false); this.returnToPause = true; this.ui.show('howto'); });

    // setup screens
    this.setupState = { p1: 'player', p2: 'pip', venue: 'vicarage', format: 'short' };
    this.formatSet = segBind($('#formatSeg'), 'short', v => this.setupState.format = v);
    $('#setupGo').addEventListener('click', () => { sfx.ui(); this.launchSetup(); });
    $('#practiceGo').addEventListener('click', () => { sfx.ui(); this.launchPractice(); });

    // result
    $('#resRetry').addEventListener('click', () => { sfx.ui(); this.ui.modal('result', false); this.startGame(this.lastCfg); });
    $('#resNext').addEventListener('click', () => { sfx.ui(); this.ui.modal('result', false); this.afterResult(); });
    $('#champOk').addEventListener('click', () => { sfx.ui(); this.ui.modal('champion', false); this.endGame(); this.go('career'); });

    document.addEventListener('visibilitychange', () => { if (document.hidden && this.game && this.ui.current === 'hud') this.pause(); });
  }

  go(where) {
    if (where === 'howto' && this.returnToPause) { /* handled by back */ }
    switch (where) {
      case 'career': this.renderCareer(); this.ui.show('career'); break;
      case 'quick': this.openSetup('quick'); break;
      case 'versus': this.openSetup('versus'); break;
      case 'practice': this.openPractice(); break;
      case 'howto': this.ui.show('howto'); break;
      case 'options': this.ui.show('options'); break;
    }
  }

  toMenu() {
    if (this.returnToPause && this.game) { this.returnToPause = false; this.ui.show('hud'); this.pause(); return; }
    this.ui.show('menu');
    this.titleMode = 'menu';
    applyTime(this.titleWorld.venue.time);
    playMusic('menu');
  }

  // ---------- career ----------
  eventKey(t, i) { return `${TIERS[t].id}-${i}`; }
  eventState(t, i) { return this.save.career[this.eventKey(t, i)] || { won: false, stars: [false, false, false] }; }
  tierComplete(t) { return TIERS[t].events.every((e, i) => this.eventState(t, i).won); }
  unlocked(t, i) {
    if (i > 0) return this.eventState(t, i - 1).won;
    return t === 0 || this.tierComplete(t - 1);
  }
  renderCareer() {
    let total = 0, max = 0;
    const html = TIERS.map((tier, t) => {
      const evs = tier.events.map((ev, i) => {
        const st = this.eventState(t, i);
        st.stars.forEach(s => { total += s ? 1 : 0; max++; });
        const opp = CHARACTERS[ev.opp], ven = VENUES[ev.venue];
        const lock = !this.unlocked(t, i);
        const stars = st.stars.map(s => s ? '★' : '<i>★</i>').join('');
        return `<button class="event ${lock ? 'locked' : ''} ${ev.final ? 'final' : ''}" data-t="${t}" data-i="${i}" ${lock ? 'disabled' : ''}>
          <img class="por" src="${this.portrait(opp.id)}" alt="">
          <div><div class="ev-name">${esc(ven.name)}</div><div class="ev-sub">vs ${esc(opp.name)}${ev.final ? ' · GRAND FINAL' : ''}</div>
          <div class="ev-goals">★ Win · ★ ${esc(ev.goal.text)} · ★ ${esc(ev.goal2.text)}</div></div>
          <div class="ev-stars">${lock ? '<span class="lock">🔒</span>' : stars}</div></button>`;
      }).join('');
      return `<div class="tier"><div class="tier-head"><b>${esc(tier.name)}</b><small>${esc(tier.blurb)}</small></div>${evs}</div>`;
    }).join('');
    $('#careerList').innerHTML = html;
    $('#starsTotal').textContent = `★ ${total}/${max}`;
    $$('#careerList .event').forEach(b => b.addEventListener('click', () => {
      if (b.disabled) return;
      sfx.ui();
      const t = +b.dataset.t, i = +b.dataset.i;
      const ev = TIERS[t].events[i];
      const cfg = {
        mode: 'career', event: { t, i, ...ev },
        venue: VENUES[ev.venue], format: 'short',
        sides: [this.sideFor('player', 'blue', false), this.sideFor(ev.opp, 'red', true)],
      };
      this.vsThen(cfg);
    }));
  }

  sideFor(charId, color, ai) {
    const ch = CHARACTERS[charId];
    const name = charId === 'player' ? this.settings.name : ch.name;
    return { char: ch, color, isAI: ai, skill: ch.skill || 0.5, name };
  }

  // ---------- exhibition / versus ----------
  openSetup(kind) {
    this.setupKind = kind;
    $('#setupTitle').textContent = kind === 'versus' ? '2 PLAYER' : 'EXHIBITION';
    $('#p1Label').textContent = kind === 'versus' ? 'PLAYER 1 · BLUE' : 'YOU PLAY AS';
    $('#p2Label').textContent = kind === 'versus' ? 'PLAYER 2 · RED' : 'OPPONENT';
    const s = this.setupState;
    if (kind === 'quick' && s.p2 === 'player') s.p2 = 'pip';
    const ids = Object.keys(CHARACTERS);
    const chip = (id, sel) => `<button class="chip ${sel ? 'sel' : ''}" data-id="${id}"><img src="${this.portrait(id)}" alt=""><span>${esc(id === 'player' ? this.settings.name : CHARACTERS[id].short)}</span></button>`;
    $('#p1Row').innerHTML = ids.map(id => chip(id, id === s.p1)).join('');
    const opp = kind === 'versus' ? ids : ids.filter(id => id !== 'player');
    $('#p2Row').innerHTML = opp.map(id => chip(id, id === s.p2)).join('');
    const vids = Object.keys(VENUES);
    const tod = { morning: 'MORNING', noon: 'MIDDAY', afternoon: 'AFTERNOON', overcast: 'OVERCAST', golden: 'GOLDEN HOUR', sunset: 'SUNSET', night: 'FLOODLIT' };
    $('#venueRow').innerHTML = vids.map(id => { const v = VENUES[id]; return `<button class="vchip ${id === s.venue ? 'sel' : ''}" data-id="${id}"><b>${esc(v.name)}</b><small>${v.W}×${v.L} m · hoop ${Math.round(v.gap * 100)} cm</small><span class="tod">${tod[v.time]}</span></button>`; }).join('');
    const bindRow = (row, key) => $$(row + ' button').forEach(b => b.addEventListener('click', () => {
      sfx.tick(); s[key] = b.dataset.id;
      $$(row + ' button').forEach(x => x.classList.toggle('sel', x === b));
    }));
    bindRow('#p1Row', 'p1'); bindRow('#p2Row', 'p2'); bindRow('#venueRow', 'venue');
    this.formatSet(s.format);
    this.ui.show('setup');
  }
  launchSetup() {
    const s = this.setupState;
    const vs = this.setupKind === 'versus';
    let p1 = s.p1, p2 = s.p2;
    const cfg = {
      mode: vs ? 'versus' : 'quick',
      venue: VENUES[s.venue], format: s.format,
      sides: [this.sideFor(p1, 'blue', false), this.sideFor(p2, 'red', !vs)],
    };
    if (vs && p1 === p2) cfg.sides[1].name += ' II';
    if (vs) { cfg.sides[0].name = cfg.sides[0].name; }
    this.vsThen(cfg);
  }

  openPractice() {
    const s = this.setupState;
    const vids = Object.keys(VENUES);
    $('#pVenueRow').innerHTML = vids.map(id => { const v = VENUES[id]; const best = this.save.drill[id]; return `<button class="vchip ${id === s.venue ? 'sel' : ''}" data-id="${id}"><b>${esc(v.name)}</b><small>${best ? 'BEST: ' + best + ' strokes' : 'No record yet'}</small></button>`; }).join('');
    $$('#pVenueRow button').forEach(b => b.addEventListener('click', () => { sfx.tick(); s.venue = b.dataset.id; $$('#pVenueRow button').forEach(x => x.classList.toggle('sel', x === b)); }));
    this.ui.show('practice');
  }
  launchPractice() {
    const cfg = { mode: 'practice', venue: VENUES[this.setupState.venue], format: 'short', sides: [this.sideFor('player', 'blue', false)] };
    this.startGame(cfg);
  }

  vsThen(cfg) {
    const [a, b] = cfg.sides;
    const side = (s) => `<img src="${this.portrait(s.char.id)}" alt=""><div><div class="vs-name">${esc(s.name)}</div><div class="vs-title">${esc(s.char.title || '')}</div>${s.char.bio && s.isAI ? `<div class="vs-bio">${esc(s.char.bio)}</div>` : ''}</div>`;
    $('#vsLeft').innerHTML = side(a);
    $('#vsRight').innerHTML = side(b);
    $('#vsVenue').textContent = cfg.venue.name.toUpperCase();
    $('#vsTip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
    this.ui.show('vs');
    sfx.fanfare();
    clearTimeout(this.vsTimer);
    const go = () => { clearTimeout(this.vsTimer); $('#vs').onclick = null; this.startGame(cfg); };
    this.vsTimer = setTimeout(go, 3200);
    $('#vs').onclick = go;
  }

  // ---------- game lifecycle ----------
  startGame(cfg) {
    this.endGame();
    this.lastCfg = cfg;
    initAudio();
    this.game = new Game(this, cfg);
    this.ui.show('hud');
    this.paused = false;
  }
  endGame() {
    if (this.game) { this.game.dispose(); this.game = null; }
    stopAmbience();
  }
  pause() {
    if (!this.game || this.paused) return;
    this.paused = true;
    setRoll(0);
    this.pauseAssistSet(this.settings.assist);
    this.ui.modal('pause', true);
  }
  resume() { this.paused = false; this.ui.modal('pause', false); sfx.ui(); }

  onMatchEnd(res) {
    const cfg = res.cfg;
    this.lastResult = res;
    const won = res.winner === 0;
    const me = res.stats[0];
    const title = $('#resTitle');
    const goals = $('#resGoals');
    goals.innerHTML = '';
    $('#resQuote').textContent = '';
    $('#resRetry').style.display = '';
    if (cfg.mode === 'practice') {
      title.textContent = 'DRILL COMPLETE';
      title.classList.remove('lose');
      const vid = cfg.venue.id;
      const best = this.save.drill[vid];
      const newBest = !best || me.strokes < best;
      if (newBest) { this.save.drill[vid] = me.strokes; this.persist(); }
      $('#resSub').textContent = cfg.venue.name;
      $('#resScore').innerHTML = `<span>${me.strokes} STROKES</span>`;
      goals.innerHTML = `<div class="${newBest ? 'ok new' : ''}"><span>${newBest ? 'NEW PERSONAL BEST!' : 'Personal best: ' + best}</span><span class="st">★</span></div>`;
    } else {
      const versus = cfg.mode === 'versus';
      title.textContent = versus ? `${cfg.sides[res.winner].name.toUpperCase()} WINS` : won ? 'VICTORY!' : 'DEFEAT';
      title.classList.toggle('lose', !versus && !won);
      $('#resSub').textContent = `${cfg.venue.name} · ${res.turns[0] + res.turns[1]} turns`;
      $('#resScore').innerHTML = `<img src="${this.portrait(cfg.sides[0].char.id)}" alt=""><span>${res.points[0]} – ${res.points[1]}</span><img src="${this.portrait(cfg.sides[1].char.id)}" alt="">`;
      if (cfg.mode === 'career') {
        const ev = cfg.event;
        const key = this.eventKey(ev.t, ev.i);
        const prev = this.eventState(ev.t, ev.i);
        const check = (g) => {
          switch (g.type) {
            case 'margin': return won && res.margin >= g.n;
            case 'roquets': return me.roquets >= g.n;
            case 'longhoop': return me.longestHoop >= g.n;
            case 'longroquet': return me.longestRoquet >= g.n;
            case 'break': return me.bestBreak >= g.n;
            case 'turns': return won && res.turns[0] < g.n;
          }
          return false;
        };
        const now = [won, check(ev.goal), check(ev.goal2)];
        const stars = prev.stars.map((s, i) => s || now[i]);
        const rows = [['Win the match', now[0], !prev.stars[0] && now[0]], [ev.goal.text, now[1], !prev.stars[1] && now[1]], [ev.goal2.text, now[2], !prev.stars[2] && now[2]]];
        goals.innerHTML = rows.map(([t, ok, nw]) => `<div class="${ok || stars[rows.findIndex(r => r[0] === t)] ? 'ok' : ''} ${nw ? 'new' : ''}"><span>${esc(t)}</span><span class="st">★</span></div>`).join('');
        const firstWin = won && !prev.won;
        this.save.career[key] = { won: prev.won || won, stars };
        this.persist();
        this.pendingChampion = ev.final && won && !this.save.champion;
        if (ev.final) {
          $('#resQuote').textContent = won
            ? '"Hm. Well played. Nobody beats me on my own lawn… apparently." — Thomas Ivey'
            : '"My lawn. My hoops. My peg. Better luck next season." — Thomas Ivey';
        } else if (firstWin) {
          const next = TIERS[ev.t].events[ev.i + 1];
          $('#resQuote').textContent = next ? `Unlocked: ${VENUES[next.venue].name}` : (TIERS[ev.t + 1] ? `${TIERS[ev.t + 1].name} unlocked!` : '');
        }
      }
    }
    const s0 = res.stats[0], s1 = res.stats[1];
    const n = (v) => typeof v === 'number' ? (Number.isInteger(v) ? v : v.toFixed(1)) : v;
    const rowsS = [['', cfg.sides[0].name.slice(0, 9), cfg.sides[1] ? cfg.sides[1].name.slice(0, 9) : ''], ['Strokes', s0.strokes, s1 && s1.strokes], ['Roquets', s0.roquets, s1 && s1.roquets], ['Best break', s0.bestBreak, s1 && s1.bestBreak], ['Longest hoop', n(s0.longestHoop) + ' m', s1 ? n(s1.longestHoop) + ' m' : ''], ['Longest roquet', n(s0.longestRoquet) + ' m', s1 ? n(s1.longestRoquet) + ' m' : '']];
    $('#resStats').innerHTML = rowsS.map((r, i) => r.map(c => `<span class="${i === 0 ? 'h' : ''}">${esc(c ?? '')}</span>`).join('')).join('');
    $('#resNext').querySelector('b').textContent = cfg.mode === 'career' ? 'CONTINUE' : 'MENU';
    this.ui.modal('result', true);
  }

  afterResult() {
    const cfg = this.lastCfg;
    if (this.pendingChampion) {
      this.pendingChampion = false;
      this.save.champion = true; this.persist();
      $('#champTxt').innerHTML = `You have beaten Thomas Ivey on his own lawn.<br><br>The Commissioner hands over the Golden Mallet with the faintest of nods. Your name, <b>${esc(this.settings.name)}</b>, will be engraved on the clubhouse honours board, directly beneath his seventeen previous titles.`;
      this.ui.modal('champion', true);
      return;
    }
    this.endGame();
    if (cfg.mode === 'career') this.go('career');
    else if (cfg.mode === 'practice') this.openPractice();
    else this.toMenu();
  }

  // ---------- loop ----------
  frame(t) {
    requestAnimationFrame(tt => this.frame(tt));
    let dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.clock += dt;
    if (this.game) {
      if (!this.paused) {
        this.game.update(dt);
        this.ui.hud.ff(this.game.speedMul > 1 && ['roll', 'think', 'aiAim', 'aiSwing'].includes(this.game.state));
      }
      this.game.render();
    } else {
      this.renderTitle(dt);
    }
  }

  renderTitle(dt) {
    const w = this.titleWorld;
    w.update(dt, this.clock);
    this.titleThomas.update(dt);
    const c = this.titleCourse;
    const cam = this.titleCam;
    const portrait = this.renderer.aspect < 1;
    cam.fov = portrait ? 66 : 50;
    const th = this.titleThomas.root.position;
    if (this.titleMode === 'title') {
      // slow push past Thomas toward the manor
      const a = Math.sin(this.clock * 0.15) * 0.25;
      const d = portrait ? 3.6 : 3.0;
      cam.position.set(th.x + 0.7 + a, 1.05, th.z + d);
      cam.lookAt(th.x + (portrait ? 0.15 : 1.9) + a * 0.5, portrait ? 1.75 : 1.45, th.z - 4);
    } else {
      const a = this.clock * 0.05;
      const R = Math.max(c.W, c.L) * 0.75;
      cam.position.set(Math.sin(a) * R, 5 + Math.sin(this.clock * 0.2), Math.cos(a) * R);
      cam.lookAt(0, 0.5, 0);
    }
    cam.updateProjectionMatrix();
    this.renderer.render(w.scene, cam);
  }
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => { }));
}

const app = new App();
window.__data = { VENUES, CHARACTERS, TIERS };
window.__app = app;
app.boot().catch(e => {
  console.error(e);
  $('#bootTxt').textContent = 'ERROR: ' + (e.message || e) + ' — WebGL required.';
});
