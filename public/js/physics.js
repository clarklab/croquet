// Croquet ball physics — 2D on the lawn plane (x, z), y is up.
// Models: sliding → rolling transition (solid sphere), rolling resistance (lawn pace),
// topspin carried through collisions (follow-through / stop / roll shots),
// ball-ball restitution, iron hoop uprights, the centre peg, boundary boards,
// lawn undulation ("borrow") and hoop-running per the laws (enter from the playing side,
// clear the non-playing side).

export const BALL_R = 0.046;      // 92 mm diameter, regulation
export const G = 9.81;
export const DT = 1 / 240;
const MU_SLIDE = 0.32;           // ball skidding on cut grass
const E_BALL = 0.84;             // composite croquet balls
const E_HOOP = 0.42;             // cast-iron hoop upright, firmly set
const E_PEG = 0.55;
const E_WALL = 0.3;

export function slopeAt(course, x, z) {
  const a = course.undulation || 0;
  if (!a) return [0, 0];
  const s = course.seed || 1;
  // Smooth, gentle field: sum of a few long-wavelength sinusoids (gradient of a height field)
  const ax = a * (Math.cos(x * 0.21 + s) * 0.6 + Math.cos((x + z) * 0.13 + s * 2.1) * 0.4);
  const az = a * (Math.sin(z * 0.17 + s * 1.3) * 0.6 + Math.cos((x - z) * 0.11 + s * 0.7) * 0.4);
  return [ax, az];
}

export function buildPosts(course) {
  const posts = [];
  course.hoops.forEach((h, i) => {
    const off = course.halfGap + course.uprightR;
    // hoops are aligned so that they are run along z (north/south); uprights sit on x
    posts.push({ x: h.x - off, z: h.z, r: course.uprightR, kind: 'hoop', hoop: i });
    posts.push({ x: h.x + off, z: h.z, r: course.uprightR, kind: 'hoop', hoop: i });
  });
  posts.push({ x: course.peg.x, z: course.peg.z, r: course.peg.r, kind: 'peg' });
  return posts;
}

export function cloneBalls(balls) {
  return balls.map(b => ({ ...b }));
}

// Create a simulation of one stroke.
// balls: array of ball objects {id, x, z, vx, vz, sx, sz, moving, inPlay, hoopIdx, entered, off, out}
// opts: {striker, mode: 'normal'|'croquet', dead: Set<ballId>}
export function createSim(course, posts, balls, opts) {
  return {
    course, posts, balls, opts,
    t: 0,
    events: [],
    roquet: null,
    frozen: false,
    done: false,
    firstHit: null,
  };
}

export function strike(ball, angle, speed, spin = 0, side = 0) {
  const dx = Math.sin(angle), dz = -Math.cos(angle); // angle 0 = north (-z)
  ball.vx = dx * speed;
  ball.vz = dz * speed;
  ball.sx = dx * speed * spin;
  ball.sz = dz * speed * spin;
  ball.moving = true;
}

export function dirFromAngle(a) { return [Math.sin(a), -Math.cos(a)]; }
export function angleFromDir(dx, dz) { return Math.atan2(dx, -dz); }

function roll(b, dec, k) {
  const vm = Math.hypot(b.vx, b.vz);
  if (vm > 0) {
    const f = Math.max(0, vm - dec - k * vm) / vm;
    b.vx *= f; b.vz *= f;
  }
  const sm = Math.hypot(b.sx, b.sz);
  if (sm > 0) {
    const f = Math.max(0, sm - dec - k * sm) / sm;
    b.sx *= f; b.sz *= f;
  }
}

export function stepSim(sim, dt = DT) {
  const { course, posts, balls, opts } = sim;
  sim.t += dt;
  const N = course.seq.length;
  const halfW = course.W / 2, halfL = course.L / 2;
  const wallX = halfW + course.margin, wallZ = halfL + course.margin;
  let anyMoving = false;

  for (const b of balls) {
    if (!b.inPlay || !b.moving) continue;
    // --- contact friction: slide toward rolling (v = s) ---
    const ux = b.vx - b.sx, uz = b.vz - b.sz;
    const um = Math.hypot(ux, uz);
    if (um > 1e-5) {
      const fs = MU_SLIDE * G * dt;
      if (um <= fs * 3.5) {
        const rx = (5 * b.vx + 2 * b.sx) / 7, rz = (5 * b.vz + 2 * b.sz) / 7;
        b.vx = b.sx = rx; b.vz = b.sz = rz;
      } else {
        const k = fs / um;
        b.vx -= ux * k; b.vz -= uz * k;
        b.sx += ux * k * 2.5; b.sz += uz * k * 2.5;
      }
    }
    // --- rolling resistance (lawn pace) ---
    roll(b, course.rollDecel * dt, course.rollDrag * dt);
    // --- lawn undulation ---
    const [ax, az] = slopeAt(course, b.x, b.z);
    b.vx += ax * dt; b.vz += az * dt; b.sx += ax * dt; b.sz += az * dt;

    const vm = Math.hypot(b.vx, b.vz), sm = Math.hypot(b.sx, b.sz);
    if (vm < 0.014 && sm < 0.02) {
      b.vx = b.vz = b.sx = b.sz = 0; b.moving = false;
      continue;
    }
    const px = b.x, pz = b.z;
    b.x += b.vx * dt; b.z += b.vz * dt;
    b.rollDist = (b.rollDist || 0) + vm * dt;
    anyMoving = true;

    // --- hoop running (laws: must enter from playing side, completes when clear of the back) ---
    if (!b.off && b.hoopIdx < N && !(sim.frozen && b.id === opts.striker)) {
      const s = course.seq[b.hoopIdx];
      const h = course.hoops[s.hoop];
      const d0 = (pz - h.z) * s.dir, d1 = (b.z - h.z) * s.dir; // dir +1 = run toward +z (south)
      const l = Math.abs(b.x - h.x);
      if (!b.entered && d0 < 0 && d1 >= 0 && l < course.halfGap) b.entered = true;
      if (b.entered && d1 < -BALL_R) b.entered = false;
      if (b.entered && d1 >= BALL_R) {
        b.entered = false;
        b.hoopIdx++;
        sim.events.push({ type: 'hoop', ball: b.id, idx: b.hoopIdx - 1, t: sim.t, speed: vm });
      }
    }
    // --- boundary ---
    if (!b.off && (Math.abs(b.x) > halfW || Math.abs(b.z) > halfL)) {
      b.off = true;
      sim.events.push({ type: 'off', ball: b.id, t: sim.t, x: b.x, z: b.z });
    }
  }

  // --- ball / ball ---
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (!a.inPlay) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const c = balls[j];
      if (!c.inPlay || (!a.moving && !c.moving)) continue;
      const dx = c.x - a.x, dz = c.z - a.z;
      const d2 = dx * dx + dz * dz, R2 = 4 * BALL_R * BALL_R;
      if (d2 >= R2) continue;
      const d = Math.sqrt(d2) || 1e-6;
      const nx = dx / d, nz = dz / d;
      const pen = 2 * BALL_R - d;
      a.x -= nx * pen / 2; a.z -= nz * pen / 2;
      c.x += nx * pen / 2; c.z += nz * pen / 2;
      const rel = (c.vx - a.vx) * nx + (c.vz - a.vz) * nz;
      if (rel < 0) {
        const jimp = -(1 + E_BALL) * rel / 2;
        a.vx -= jimp * nx; a.vz -= jimp * nz;
        c.vx += jimp * nx; c.vz += jimp * nz;
        a.moving = c.moving = true;
        anyMoving = true;
        sim.events.push({ type: 'ball', a: a.id, b: c.id, t: sim.t, speed: -rel });
        const st = opts.striker;
        if ((a.id === st || c.id === st)) {
          const other = a.id === st ? c : a;
          if (!sim.firstHit) sim.firstHit = other.id;
          if (opts.mode === 'normal' && !sim.roquet && !sim.frozen && !opts.dead.has(other.id) && !balls.find(x => x.id === st).off) {
            sim.roquet = other.id;
            sim.frozen = true;
            sim.events.push({ type: 'roquet', ball: st, target: other.id, t: sim.t });
          }
        }
      }
    }
  }

  // --- ball / hoop uprights & peg ---
  for (const b of balls) {
    if (!b.inPlay || !b.moving) continue;
    for (const p of posts) {
      const dx = b.x - p.x, dz = b.z - p.z;
      const rr = BALL_R + p.r;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 1e-6;
      const nx = dx / d, nz = dz / d;
      b.x = p.x + nx * rr; b.z = p.z + nz * rr;
      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) {
        const e = p.kind === 'peg' ? E_PEG : E_HOOP;
        b.vx -= (1 + e) * vn * nx; b.vz -= (1 + e) * vn * nz;
        // iron scrubs spin off the ball
        const sn = b.sx * nx + b.sz * nz;
        if (sn < 0) { b.sx -= 1.3 * sn * nx; b.sz -= 1.3 * sn * nz; }
        b.sx *= 0.75; b.sz *= 0.75;
        sim.events.push({ type: p.kind === 'peg' ? 'peg' : 'iron', ball: b.id, hoop: p.hoop, t: sim.t, speed: -vn });
        if (p.kind === 'peg' && b.hoopIdx >= course.seq.length && !b.off && !(sim.frozen && b.id === opts.striker)) {
          sim.events.push({ type: 'pegout', ball: b.id, t: sim.t });
          b.pegged = true;
        }
      }
    }
    // boundary boards
    if (Math.abs(b.x) > wallX - BALL_R) {
      const sgn = Math.sign(b.x);
      b.x = sgn * (wallX - BALL_R);
      if (b.vx * sgn > 0) { b.vx = -b.vx * E_WALL; b.sx *= -0.2; sim.events.push({ type: 'wall', ball: b.id, t: sim.t, speed: Math.abs(b.vx) / E_WALL }); }
    }
    if (Math.abs(b.z) > wallZ - BALL_R) {
      const sgn = Math.sign(b.z);
      b.z = sgn * (wallZ - BALL_R);
      if (b.vz * sgn > 0) { b.vz = -b.vz * E_WALL; b.sz *= -0.2; sim.events.push({ type: 'wall', ball: b.id, t: sim.t, speed: Math.abs(b.vz) / E_WALL }); }
    }
  }

  if (!anyMoving && !balls.some(b => b.inPlay && b.moving)) sim.done = true;
  if (sim.t > 40) { // safety
    for (const b of balls) { b.moving = false; b.vx = b.vz = b.sx = b.sz = 0; }
    sim.done = true;
  }
  return sim.done;
}

export function runSim(sim, maxT = 40) {
  while (!sim.done && sim.t < maxT) stepSim(sim);
  sim.done = true;
  return sim;
}

// Speed needed (on a flat lawn) for a ball struck with no spin to roll a given distance.
export function speedForDistance(course, dist) {
  // numeric inversion using a fast 1D sim
  let lo = 0, hi = 14;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (distanceForSpeed(course, mid) < dist) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export function distanceForSpeed(course, v0, spin = 0) {
  let v = v0, s = v0 * spin, x = 0;
  const dt = 1 / 120;
  for (let i = 0; i < 6000; i++) {
    const u = v - s;
    const fs = MU_SLIDE * G * dt;
    if (Math.abs(u) > 1e-5) {
      if (Math.abs(u) <= fs * 3.5) { v = s = (5 * v + 2 * s) / 7; }
      else { const k = Math.sign(u) * fs; v -= k; s += k * 2.5; }
    }
    v = Math.max(0, v - course.rollDecel * dt - course.rollDrag * dt * v);
    s = Math.max(0, s - course.rollDecel * dt - course.rollDrag * dt * s);
    x += v * dt;
    if (v < 0.014 && s < 0.02) break;
  }
  return x;
}
