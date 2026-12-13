// Opponent AI: Monte-Carlo shot search over the real physics, then executed with human-like error.
import { BALL_R, runSim, speedForDistance, cloneBalls } from './physics.js';

const speedCache = new WeakMap();
function speedFor(course, dist) {
  let tab = speedCache.get(course);
  if (!tab) {
    tab = [];
    for (let i = 0; i <= 200; i++) tab.push(speedForDistance(course, i * 0.25));
    speedCache.set(course, tab);
  }
  const f = Math.max(0, Math.min(199.999, dist / 0.25));
  const i = Math.floor(f), t = f - i;
  return tab[i] * (1 - t) + tab[i + 1] * t;
}
export { speedFor };

function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function posValue(match, ball) {
  if (!ball.inPlay) return 0;
  const t = match.target(ball);
  const dx = ball.x - t.x, dz = ball.z - t.z;
  const dist = Math.hypot(dx, dz);
  if (t.type === 'peg') return 55 * Math.exp(-dist / 3) + 15 * Math.exp(-dist / 9);
  if (ball.entered) return 70;
  const d = dz * t.dir; // <0 = playing side
  if (d < 0) {
    const cosA = -d / Math.max(dist, 1e-3);
    const gap = match.course.halfGap - BALL_R;
    // the closer you are, the wider the angle you can run from
    const maxAng = Math.atan2(gap, Math.max(0.05, dist * 0.25)) + 0.08;
    const ang = Math.acos(Math.min(1, cosA));
    const q = Math.max(0, 1 - ang / (maxAng * 2.2));
    return 55 * q * q * Math.exp(-dist / 3.5) + 18 * Math.exp(-dist / 9) + 6 * cosA;
  }
  return 10 * Math.exp(-dist / 6);
}

function evalOutcome(match, sim, side, start) {
  const me = sim.balls[side];
  const oppId = 1 - side;
  const opp = sim.balls[oppId];
  let v = 0;
  const N = match.nHoops;
  for (const e of sim.events) {
    if (e.type === 'pegout') v += e.ball === side ? 1e5 : -1e5;
  }
  const myHoops = me.hoopIdx - start[side].hoopIdx;
  v += myHoops * 140;
  if (opp) v -= (opp.hoopIdx - start[oppId].hoopIdx) * 140;
  const croquet = match.stroke.type === 'croquet';
  const meOff = sim.events.some(e => e.type === 'off' && e.ball === side);
  const anyOff = sim.events.some(e => e.type === 'off');
  if (!croquet && sim.roquet != null) {
    // roquet: ball in hand + croquet stroke + continuation. Value the croquet chance by how
    // close the roqueted ball is to my hoop (it'll be a pivot), and opp's hoop progress.
    v += 85 + 0.25 * posValue(match, { ...opp, hoopIdx: me.hoopIdx, entered: false, inPlay: true, x: opp.x, z: opp.z });
    return v;
  }
  let continues;
  if (croquet) continues = !anyOff;
  else continues = !meOff && myHoops > 0;
  const mv = posValue(match, me.off ? clampYard(match, me) : me);
  if (continues) {
    v += mv;
    if (croquet && opp) v -= 0.35 * posValue(match, opp);
    if (croquet && opp && me.hoopIdx < N) {
      // a nearby dead ball isn't useful, but keeping it near my NEXT hoop helps future breaks
    }
  } else {
    v += 0.55 * mv - 25;
    if (opp && opp.inPlay) {
      v -= 0.8 * posValue(match, opp);
      const dd = Math.hypot(opp.x - me.x, opp.z - me.z);
      v -= 45 * Math.exp(-dd / 3); // leaving a juicy roquet
    }
  }
  if (meOff) v -= 15;
  return v;
}

function clampYard(match, b) {
  const { W, L, yard } = match.course;
  return { ...b, x: Math.max(-W / 2 + yard, Math.min(W / 2 - yard, b.x)), z: Math.max(-L / 2 + yard, Math.min(L / 2 - yard, b.z)) };
}

function angTo(b, x, z) { return Math.atan2(x - b.x, -(z - b.z)); }

function normalCandidates(match) {
  const side = match.turnSide;
  const b = match.balls[side];
  const c = match.course;
  const t = match.target(b);
  const out = [];
  const add = (angle, dist, extra) => {
    for (const e of extra) out.push({ angle, speed: speedFor(c, Math.max(0.1, dist + e)) });
  };
  if (t.type === 'hoop') {
    const d = (b.z - t.z) * t.dir;
    const dist = Math.hypot(t.x - b.x, t.z - b.z);
    if (d < 0 || b.entered) {
      // run the hoop
      for (const lat of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const a = angTo(b, t.x + lat * (c.halfGap - BALL_R), t.z);
        add(a, dist, [0.25, 0.7, 1.3, 2.2, 3.5]);
      }
    }
    // approach spots in front of the hoop
    for (const back of [0.45, 0.9, 1.6]) {
      for (const lat of [-0.4, 0, 0.4]) {
        const px = t.x + lat * back * 0.6, pz = t.z - t.dir * back;
        const a = angTo(b, px, pz);
        const dd = Math.hypot(px - b.x, pz - b.z);
        add(a, dd, [-0.3, 0, 0.3]);
      }
    }
    if (d >= 0 && !b.entered) {
      // behind the hoop: go around
      for (const sx of [-1, 1]) {
        const px = t.x + sx * 0.7, pz = t.z - t.dir * 0.9;
        const a = angTo(b, px, pz);
        add(a, Math.hypot(px - b.x, pz - b.z), [-0.4, 0, 0.4]);
      }
    }
  } else {
    const dist = Math.hypot(t.x - b.x, t.z - b.z);
    for (const lat of [-0.01, 0, 0.01]) add(angTo(b, t.x + lat, t.z), dist, [0.3, 0.8, 1.6]);
    add(angTo(b, t.x, t.z), dist, [-0.8, -0.3]);
  }
  // roquet the opponent
  for (const o of match.balls) {
    if (o === b || !o.inPlay || match.dead.has(o.id)) continue;
    const dist = Math.hypot(o.x - b.x, o.z - b.z);
    for (const off of [-0.5, 0, 0.5]) {
      const a = angTo(b, o.x, o.z) + off * BALL_R / Math.max(dist, 0.3);
      add(a, dist, [0.4, 1.0, 2.0]);
    }
  }
  // a few random looks
  for (let i = 0; i < 6; i++) {
    out.push({ angle: Math.random() * Math.PI * 2, speed: speedFor(c, 1 + Math.random() * 8) });
  }
  return out;
}

function croquetCandidates(match) {
  const side = match.turnSide;
  const b = match.balls[side];
  const cb = match.balls[match.stroke.croqueted];
  const c = match.course;
  const t = match.target(b);
  const out = [];
  const appr = t.type === 'hoop' ? { x: t.x, z: t.z - t.dir * 0.8 } : { x: t.x, z: t.z };
  const base = angTo(cb, appr.x, appr.z);
  const dist = Math.hypot(appr.x - cb.x, appr.z - cb.z);
  for (const da of [-0.5, -0.25, -0.1, 0, 0.1, 0.25, 0.5]) {
    for (const type of ['stop', 'drive', 'roll']) {
      for (const split of [-0.5, 0, 0.5]) {
        for (const f of [0.35, 0.6, 0.9, 1.25]) {
          out.push({ angle: base + da, type, split, speed: speedFor(c, Math.max(0.5, dist * f + 1.0)) * 0.85 });
        }
      }
    }
  }
  // send their ball far away, keep mine handy
  const far = angTo(cb, -cb.x * 2, -cb.z * 2);
  for (const type of ['stop', 'drive']) for (const f of [6, 10, 14]) out.push({ angle: far, type, split: 0, speed: speedFor(c, f) * 0.8 });
  return out;
}

// Generator: yields periodically so the game can keep rendering while the AI "thinks".
export function* planShot(match, skill) {
  const side = match.turnSide;
  const croquet = match.stroke.type === 'croquet';
  const cands = croquet ? croquetCandidates(match) : normalCandidates(match);
  const start = match.snapshot();
  let i = 0;
  const scored = [];
  for (const cand of cands) {
    const sim = match.makeSim(cand);
    runSim(sim, 25);
    cand.v = evalOutcome(match, sim, side, start);
    scored.push(cand);
    if (++i % 6 === 0) yield;
  }
  scored.sort((a, b) => b.v - a.v);
  const angErr = 0.003 + (1 - skill) * 0.03;
  const powErr = 0.015 + (1 - skill) * 0.1;
  // Robustness: the good players check their best ideas survive a wobbly swing.
  let best = scored[0];
  if (skill > 0.35) {
    const top = scored.slice(0, Math.round(3 + skill * 5));
    let bestEV = -Infinity;
    for (const cand of top) {
      let ev = 0;
      const n = 4;
      for (let k = 0; k < n; k++) {
        const noisy = { ...cand, angle: cand.angle + gauss() * angErr, speed: cand.speed * (1 + gauss() * powErr) };
        const sim = match.makeSim(noisy);
        runSim(sim, 25);
        ev += evalOutcome(match, sim, side, start);
        if (k % 2) yield;
      }
      ev = ev / n * 0.7 + cand.v * 0.3;
      if (ev > bestEV) { bestEV = ev; best = cand; }
    }
  } else {
    // weaker players sometimes settle for a lesser plan
    const k = Math.min(scored.length - 1, Math.floor(Math.random() * Math.random() * 4 * (1 - skill)));
    best = scored[k];
  }
  // Execute with human-like error
  const shot = {
    angle: best.angle + gauss() * angErr,
    speed: best.speed * (1 + gauss() * powErr),
    type: best.type, split: best.split,
  };
  return shot;
}
