// DOM screens & in-match HUD.
import { BALL_COLORS } from './data.js';
import { sfx } from './audio.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

export class UI {
  constructor(app) {
    this.app = app;
    this.current = null;
    this.hud = new HUD(app);
  }
  show(id) {
    for (const s of $$('.screen')) {
      if (s.id === id) s.classList.add('active');
      else if (!s.classList.contains('modal') || s.id !== id) s.classList.remove('active');
    }
    this.current = id;
  }
  modal(id, on = true) { $('#' + id).classList.toggle('active', on); }
}

function segBind(el, value, onChange) {
  const btns = Array.from(el.querySelectorAll('button'));
  const set = (v) => btns.forEach(b => b.classList.toggle('sel', b.dataset.v === String(v)));
  set(value);
  btns.forEach(b => b.addEventListener('click', () => { set(b.dataset.v); sfx.tick(); onChange(b.dataset.v); }));
  return set;
}
export { segBind, $, $$ };

class HUD {
  constructor(app) {
    this.app = app;
    this.game = null;
    this.bindInput();
  }

  get g() { return this.game; }

  bindInput() {
    // --- aim drag on the lawn ---
    const touch = $('#touch');
    let drag = null;
    touch.addEventListener('pointerdown', e => {
      drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId, t: performance.now() };
      touch.setPointerCapture(e.pointerId);
    });
    touch.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id || !this.g) return;
      const dx = e.clientX - drag.x;
      drag.moved += Math.abs(dx) + Math.abs(e.clientY - drag.y);
      drag.x = e.clientX; drag.y = e.clientY;
      // slow drags are finer
      const sens = 0.0042 * Math.min(1, 0.35 + Math.abs(dx) / 14);
      this.g.rotateAim(dx * sens);
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.moved < 8 && this.g) this.g.tapScreen();
      drag = null;
    };
    touch.addEventListener('pointerup', end);
    touch.addEventListener('pointercancel', end);

    // --- swing pad ---
    const pad = $('#pad'), knob = $('#padKnob'), fill = $('#padFill'), pct = $('#padPct');
    let pull = null;
    const geom = () => { const r = pad.getBoundingClientRect(); return { r, max: r.height - 86 }; };
    const updateVis = (p, dev, kx) => {
      const { max } = geom();
      knob.style.top = (10 + p * max) + 'px';
      knob.style.marginLeft = (-32 + kx) + 'px';
      fill.style.height = (p * 100) + '%';
      pct.textContent = p > 0.01 ? Math.round(p * 100) + '%' : '';
      pad.classList.toggle('crooked', Math.abs(dev) > 0.14);
    };
    this.padVis = updateVis;
    pad.addEventListener('pointerdown', e => {
      if (!this.g || this.g.state !== 'aim') return;
      e.preventDefault();
      pull = { x0: e.clientX, y0: e.clientY, id: e.pointerId, p: 0, dev: 0, path: [] };
      pad.setPointerCapture(e.pointerId);
      pad.classList.add('pulling');
    });
    pad.addEventListener('pointermove', e => {
      if (!pull || e.pointerId !== pull.id || !this.g) return;
      const { max } = geom();
      const dy = e.clientY - pull.y0;
      const p = Math.max(0, Math.min(1, dy / max));
      const dx = e.clientX - pull.x0;
      // deviation relative to the length of the pull — a straight pull-back is a straight swing
      const dev = dy > 12 ? dx / Math.max(60, dy) : 0;
      pull.p = p; pull.dev = dev;
      updateVis(p, dev, Math.max(-30, Math.min(30, dx)));
      this.g.setPull(p, dev);
      if (Math.round(p * 20) !== pull.lastTick) { pull.lastTick = Math.round(p * 20); if (p > 0) sfx.tick(); }
    });
    const release = e => {
      if (!pull || e.pointerId !== pull.id) return;
      pad.classList.remove('pulling');
      const { p, dev } = pull;
      pull = null;
      updateVis(0, 0, 0);
      if (this.g) {
        if (p < 0.03) this.g.cancelPull();
        else this.g.release(p, dev);
      }
    };
    pad.addEventListener('pointerup', release);
    pad.addEventListener('pointercancel', e => { if (pull) { pull = null; pad.classList.remove('pulling'); updateVis(0, 0, 0); this.g && this.g.cancelPull(); } });

    // --- nudge buttons (hold to repeat) ---
    const hold = (el, fn) => {
      let timer = null, n = 0;
      const go = () => { fn(n); n++; timer = setTimeout(go, n < 3 ? 220 : 50); };
      el.addEventListener('pointerdown', e => { e.preventDefault(); n = 0; go(); });
      const stop = () => { clearTimeout(timer); timer = null; };
      el.addEventListener('pointerup', stop); el.addEventListener('pointerleave', stop); el.addEventListener('pointercancel', stop);
    };
    hold($('#nudgeL'), n => this.g && this.g.rotateAim(-0.0025 * (n > 12 ? 3 : 1)));
    hold($('#nudgeR'), n => this.g && this.g.rotateAim(0.0025 * (n > 12 ? 3 : 1)));
    $('#camBtn').addEventListener('click', () => this.g && this.g.toggleCam());
    this.shotSet = segBind($('#shotSeg'), 'drive', v => this.g && this.g.setShotType(v));
    const split = d => { if (!this.g) return; this.g.setSplit(Math.round((this.g.aim.split + d) * 4) / 4); this.splitLabel(); sfx.tick(); };
    $('#splitL').addEventListener('click', () => split(-0.25));
    $('#splitR').addEventListener('click', () => split(0.25));
    $('#pauseBtn').addEventListener('click', () => this.app.pause());

    // --- keyboard ---
    const keys = {};
    let charge = null;
    window.addEventListener('keydown', e => {
      if (!this.g || this.app.ui.current !== 'hud') return;
      keys[e.key] = true;
      if (e.key === ' ' && !charge && this.g.state === 'aim') { charge = { t: performance.now() }; e.preventDefault(); }
      if (e.key === 'c' || e.key === 'C') this.g.toggleCam();
      if (e.key === 'Escape' || e.key === 'p') this.app.pause();
      if (e.key === '1') { this.g.setShotType('stop'); this.shotSet('stop'); }
      if (e.key === '2') { this.g.setShotType('drive'); this.shotSet('drive'); }
      if (e.key === '3') { this.g.setShotType('roll'); this.shotSet('roll'); }
      if (e.key === 'Enter') this.g.tapScreen();
    });
    window.addEventListener('keyup', e => {
      keys[e.key] = false;
      if (e.key === ' ' && charge && this.g) {
        const p = this.chargeP || 0;
        charge = null; this.chargeP = 0;
        updateVis(0, 0, 0);
        if (p > 0.03) this.g.release(p, 0); else this.g.cancelPull();
      }
    });
    const loop = () => {
      requestAnimationFrame(loop);
      if (!this.g || this.app.ui.current !== 'hud') return;
      const fine = keys.Shift ? 0.25 : 1;
      if (keys.ArrowLeft || keys.a) this.g.rotateAim(-0.006 * fine);
      if (keys.ArrowRight || keys.d) this.g.rotateAim(0.006 * fine);
      if (charge && this.g.state === 'aim') {
        const t = (performance.now() - charge.t) / 1600;
        const p = Math.min(1, t);
        this.chargeP = p;
        updateVis(p, 0, 0);
        this.g.setPull(p, 0);
      }
    };
    loop();
  }

  setup(game) {
    this.game = game;
    const sides = game.cfg.sides;
    for (let i = 0; i < 2; i++) {
      const el = $('#sc' + i);
      const s = sides[i];
      if (!s) { el.style.visibility = 'hidden'; continue; }
      el.style.visibility = '';
      el.innerHTML = `<img src="${this.app.portrait(s.char.id)}" alt=""><div><div class="nm">${i === 1 ? '' : `<i class="ball" style="background:${BALL_COLORS[s.color].hex}"></i>`}<span>${esc(s.name)}</span>${i === 1 ? `<i class="ball" style="background:${BALL_COLORS[s.color].hex}"></i>` : ''}</div><div class="pips"></div></div>`;
    }
    $('#popups').innerHTML = '';
    this.clearBanner();
    this.aimControls(false);
    this.rolling(false);
    this.padVis(0, 0, 0);
  }

  score(game) {
    const m = game.match;
    const N = m.nHoops;
    game.cfg.sides.forEach((s, i) => {
      const el = $('#sc' + i);
      el.classList.toggle('on', m.turnSide === i && m.winner == null);
      const b = m.balls[i];
      let h = '';
      for (let k = 0; k < N; k++) h += `<i class="${k < b.hoopIdx ? 'on' : k === b.hoopIdx && m.turnSide === i ? 'next' : ''}"></i>`;
      h += `<i class="peg ${b.pegged ? 'on' : b.hoopIdx >= N && m.turnSide === i ? 'next' : ''}"></i>`;
      el.querySelector('.pips').innerHTML = h;
    });
    // practice: show strokes
    if (m.practice) {
      $('#hudObj').textContent = `STROKES: ${m.stats[0].strokes}  ·  ${this.objective(game)}`;
    } else $('#hudObj').textContent = this.objective(game);
  }

  objective(game) {
    const m = game.match;
    if (m.winner != null) return '';
    const b = m.striker;
    if (m.stroke.type === 'croquet') return 'CROQUET · AIM THEIR BALL';
    const t = m.target(b);
    if (t.type === 'peg') return 'HIT THE PEG TO WIN';
    return `NEXT: HOOP ${t.name}`;
  }

  turn(game, newTurn) {
    const human = !game.isAI;
    const croquet = game.match.stroke.type === 'croquet';
    this.aimControls(human, croquet);
    if (croquet) { this.shotSet(game.aim.type); this.splitLabel(); }
    this.score(game);
    if (newTurn && game.cfg.mode === 'versus') {
      this.banner(`${game.sideCfg.name.toUpperCase()}'S TURN`, 'Pass the device');
      clearTimeout(this._bt); this._bt = setTimeout(() => this.clearBanner(), 1500);
    } else if (newTurn && game.isAI) {
      this.banner(`${game.sideCfg.name.toUpperCase()}`, 'is lining up a shot…');
      clearTimeout(this._bt); this._bt = setTimeout(() => this.clearBanner(), 1200);
    }
    if (human && !this.app.save.seenHint) {
      this.banner('DRAG TO AIM', 'Pull the mallet pad down to swing');
      clearTimeout(this._bt); this._bt = setTimeout(() => this.clearBanner(), 2600);
      this.app.save.seenHint = true; this.app.persist();
    }
  }

  splitLabel() {
    const s = this.g ? this.g.aim.split : 0;
    $('#splitVal').textContent = s === 0 ? 'SPLIT 0°' : `SPLIT ${s > 0 ? 'R' : 'L'}${Math.round(Math.abs(s) * 30)}°`;
  }
  flashShotType(t) { this.shotSet(t); }

  showIntro(game) {
    const el = $('#hudIntro');
    const c = game.cfg;
    const sub = c.mode === 'practice' ? 'HOOP DRILL' : `${c.sides[0].name.toUpperCase()}  vs  ${c.sides[1].name.toUpperCase()}`;
    const boss = c.sides.some(s => s.char.id === 'thomas' && s.isAI);
    const bossLine = boss ? `<div class="im boss">${c.venue.id === 'ivey' ? 'THE COMMISSIONER HAS NEVER LOST ON HIS OWN LAWN' : 'THE COMMISSIONER HAS ENTERED THE LAWN'}</div>` : '';
    el.innerHTML = `<div class="iv">${esc(c.venue.name.toUpperCase())}</div><div class="im">${esc(sub)} · ${({ mini: 3, short: 6, full: 12 })[c.format]} HOOPS</div>${bossLine}<div class="is">TAP TO SKIP</div>`;
    el.classList.add('on');
    this.aimControls(false);
    $('#hudObj').textContent = '';
  }
  hideIntro() { $('#hudIntro').classList.remove('on'); }

  popup(text, kind = 'good', sub = '') {
    const el = document.createElement('div');
    el.className = 'pop ' + kind;
    el.innerHTML = `<b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
    const host = $('#popups');
    while (host.children.length > 1) host.firstChild.remove();
    host.appendChild(el);
    setTimeout(() => el.remove(), 1700);
  }
  banner(title, sub = '') {
    const el = $('#banner');
    el.innerHTML = `<div class="bb"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }
  clearBanner() { $('#banner').classList.remove('on'); }

  aimControls(on, croquet = false) {
    $('#aimCtl').classList.toggle('off', !on);
    $('#croqCtl').classList.toggle('on', on && croquet);
    if (!on) this.padVis && this.padVis(0, 0, 0);
  }
  rolling(on) { if (!on) $('#ffBadge').classList.remove('on'); this._rolling = on; }
  distance(m, p, tag = '') {
    $('#distVal').textContent = m == null ? (p ? `${Math.round(p * 100)}%` : '—') : `${m.toFixed(1)} m`;
    $('#distTag').textContent = tag;
  }
  swingFeedback(dev) {
    const el = $('#swingFb');
    el.textContent = dev < 0.05 ? 'PURE STRIKE!' : dev < 0.14 ? 'GOOD SWING' : dev < 0.3 ? 'BIT CROOKED…' : 'SHANKED IT!';
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }
  ff(on) { $('#ffBadge').classList.toggle('on', on); }
}

export function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
