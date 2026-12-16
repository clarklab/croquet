import { contactPoint } from './spin.js'

// Coordinates in metres. Angles increase clockwise from the far end of the lawn.
export const R = 0.092,
  POST = 0.032,
  HALF = 0.31,
  PEG = 0.068,
  DRAG = 0.95,
  MAX = 17
export const dt = 1 / 180,
  bounds = [9, 13]
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v))
export const direction = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
export const distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z)
export const move = (p, a, d) => ({
  x: p.x + d * Math.sin(a),
  z: p.z - d * Math.cos(a),
})
export const courses = [
  {
    name: 'Ivey Manor',
    par: 6,
    start: [-2.5, 9],
    path: [
      [-2.5, 4],
      [-1, -2],
      [3, -6],
      [4.8, -9.5],
    ],
  },
  {
    name: 'Amber Grove',
    par: 8,
    start: [-5, 10],
    path: [
      [-3, 6],
      [3, 4],
      [4, -3],
      [-2, -6],
      [-6, -8.5],
    ],
  },
  {
    name: 'Sunset Bay',
    par: 10,
    start: [-5, 9.5],
    path: [
      [-4, 3],
      [-5, -5],
      [1, -8],
      [5, -1],
      [2, 5],
      [5, 9],
    ],
  },
]
export function field(index, precision = false) {
  let c = courses[index],
    start = { x: c.start[0], z: c.start[1] },
    last = start
  let posts = []
  let goals = c.path.map(([x, z], i) => {
    const g = {
      x,
      z,
      half: precision ? 0.162 : HALF,
      peg: i === c.path.length - 1,
    }
    g.angle = direction(last, g)
    if (g.peg) posts.push({ ...g, r: PEG })
    else
      for (const side of [-1, 1])
        posts.push({
          ...move(g, g.angle + Math.PI / 2, side * g.half),
          r: POST,
        })
    last = g
    return g
  })
  return { ...c, start, goals, posts, index, precision }
}
// sx and sz are the surface speeds produced by forward spin (R * omega)
// in lawn coordinates. In pure rolling these match the centre's velocity.
// Solid sphere inertia 2/5 mR² makes sliding friction change spin 2.5 times
// faster than it changes linear speed. Turf erases the initial spin over the skid.
const inertiaRatio = 2.5,
  slipDrag = 5.4,
  speedDrag = 0.13

export function newBall(p) {
  return {
    ...p,
    vx: 0,
    vz: 0,
    sx: 0,
    sz: 0,
    side: 0,
    rotation: [0, 0, 0, 1],
    roll: 0,
    crossing: 0,
    next: 0,
    shots: 0,
    out: false,
  }
}

// Rolling resistance = DRAG + speedDrag * speed. Integrate exactly so short
// putts and the very last fraction of a frame stop at the predicted distance.
function stopTime(speed) {
  return Math.log1p((speed * speedDrag) / DRAG) / speedDrag
}

function launchSpeed(range, spinRatio, lateral) {
  if (range <= 0) return 0
  // Invert the continuous skid + roll curve once at impact, leaving the
  // distance meter and CPU predictions independent of frame rate.
  let lo = 0,
    hi = 12
  for (let i = 0; i < 32; i++) {
    const v = (lo + hi) * 0.5
    const slipTime = (v * (1 - spinRatio)) / ((1 + inertiaRatio) * slipDrag)
    const across = (v * lateral) / (1 + inertiaRatio)
    const skidTime = lateral
      ? Math.hypot(slipTime, across / slipDrag)
      : Math.abs(slipTime)
    const forward = v - slipDrag * slipTime
    const u = lateral ? Math.hypot(forward, across) : forward
    const skid =
      (lateral ? Math.hypot(v + forward, across) : v + forward) * skidTime * 0.5
    const roll = (u - DRAG * stopTime(u)) / speedDrag
    if (skid + roll < range) lo = v
    else hi = v
  }
  return (lo + hi) * 0.5
}

// A boundary ball waits outside play until its next stroke. If another
// ball has stopped on the replacement spot, slide along the same line to
// the nearest free point in contact, including near a corner.
const xEdge = bounds[0] - R,
  zEdge = bounds[1] - R
export function replaceBall(b, other) {
  if (!b.out || !other || other.out || distance(b, other) >= 2 * R) return
  const side = Math.abs(b.x) >= xEdge - 1e-8
  const axis = side ? 'z' : 'x'
  const edge = side ? zEdge : xEdge
  const offset = side ? b.x - other.x : b.z - other.z
  const gap = Math.sqrt((2 * R) ** 2 - offset ** 2)
  const shift = b[axis] < other[axis] ? -gap : gap
  b[axis] =
    other[axis] + (Math.abs(other[axis] + shift) <= edge ? shift : -shift)
}
export function canEnter(b, aim) {
  return (
    !b.out ||
    ((Math.abs(b.x) < xEdge - 1e-8 || b.x * Math.sin(aim) < -1e-8) &&
      (Math.abs(b.z) < zEdge - 1e-8 || b.z * Math.cos(aim) > 1e-8))
  )
}

export function strike(b, aim, power, stroke = 'drive') {
  if (!canEnter(b, aim)) return false
  b.out = false
  const { x, y } = contactPoint(stroke)
  const ratio = 0.16 + y * (y < 0 ? 0.54 : 1.02)
  // Tilt the roll axis slightly to let turf grip pull the ball across
  // during the skid. Store axial spin separately for throw on impact.
  const lateral = x * 0.205
  const speed = launchSpeed(MAX * clamp(power, 0, 1) ** 2, ratio, lateral)
  b.vx = Math.sin(aim) * speed
  b.vz = -Math.cos(aim) * speed
  b.sx = b.vx * ratio - b.vz * lateral
  b.sz = b.vz * ratio + b.vx * lateral
  b.side = x * speed * 0.68
  b.shots++
  return true
}
export function powerFor(d) {
  return Math.sqrt(clamp(d / MAX, 0, 1))
}

// Free motion over one short interval. Keep the integrated surface travel
// separate from translation so the stripe spins up as the turf takes hold.
function motion(b, time) {
  const duration = time
  let { vx, vz, sx, sz } = b
  let dx = 0,
    dz = 0,
    rx = 0,
    rz = 0
  const slipX = vx - sx,
    slipZ = vz - sz
  if (slipX || slipZ) {
    const slip = Math.hypot(slipX, slipZ)
    const t = Math.min(time, slip / ((1 + inertiaRatio) * slipDrag))
    const change = (slipDrag * t) / slip
    const jx = slipX * change,
      jz = slipZ * change
    dx = (vx - jx * 0.5) * t
    dz = (vz - jz * 0.5) * t
    rx = (sx + inertiaRatio * jx * 0.5) * t
    rz = (sz + inertiaRatio * jz * 0.5) * t
    vx -= jx
    vz -= jz
    sx += inertiaRatio * jx
    sz += inertiaRatio * jz
    time -= t
  }
  if (time > 0) {
    const v = Math.hypot(vx, vz)
    if (v) {
      const drop = -(v + DRAG / speedDrag) * Math.expm1(-speedDrag * time)
      const loss = Math.min(drop, v)
      const t = drop >= v ? stopTime(v) : time
      const scale = (loss - DRAG * t) / (speedDrag * v)
      dx += vx * scale
      dz += vz * scale
      rx += vx * scale
      rz += vz * scale
      if (loss === v) {
        vx = vz = 0
      } else {
        vx *= 1 - loss / v
        vz *= 1 - loss / v
      }
    }
    sx = vx
    sz = vz
  }
  const side = b.side ? b.side * Math.exp(-2.45 * duration) : 0
  return {
    dx,
    dz,
    rx,
    rz,
    vx,
    vz,
    sx,
    sz,
    side,
    ry: side ? (b.side - side) / 2.45 : 0,
  }
}

// Premultiply a world-space rotation about (rz,ry,-rx) by the previous
// attitude. The renderer can sample at any cadence without losing turns.
function spin(b, rx, ry, rz) {
  if (!b.rotation || !(rx || ry || rz)) return
  const d = Math.hypot(rx, ry, rz)
  const half = d / (2 * R)
  b.roll += 2 * half
  const sin = Math.sin(half) / d
  const i = rz * sin,
    j = ry * sin,
    k = -rx * sin,
    w = Math.cos(half)
  const [x, y, z, a] = b.rotation
  b.rotation = [
    w * x + i * a + j * z - k * y,
    w * y + k * x + j * a - i * z,
    w * z + k * a + i * y - j * x,
    w * a - i * x - j * y - k * z,
  ]
}

// A ball at rest in the opening should continue through the wicket.
export function inHoop(b, g) {
  if (g.peg) return false
  const x = b.x - g.x,
    z = b.z - g.z,
    s = Math.sin(g.angle),
    c = Math.cos(g.angle)
  return (
    Math.abs(x * s - z * c) < R &&
    Math.abs(x * c + z * s) <= (g.half ?? HALF) - R - POST + 1e-6
  )
}
function exitAngle(b, g) {
  const sign = b.crossing || Math.sign(Math.cos(direction(b, g) - g.angle))
  return g.angle + (sign < 0 ? Math.PI : 0)
}
export function linedUp(b, g, a) {
  if (inHoop(b, g)) return Math.cos(a - exitAngle(b, g)) > 0.94
  const da = wrap(a - direction(b, g)),
    d = distance(b, g)
  if (Math.cos(da) < 0) return false
  const width = g.peg
    ? R + PEG
    : (g.half ?? HALF) * Math.abs(Math.cos(g.angle - a)) - R - POST
  return Math.abs(d * Math.sin(da)) < width
}
// At a narrow angle, set up a second shot on the nearer open face.
export function suggestion(b, g) {
  if (inHoop(b, g)) return move(b, exitAngle(b, g), 0.84)
  if (g.peg || linedUp(b, g, direction(b, g))) return g
  let a = g.angle
  if (Math.cos(direction(b, g) - a) > 0) a += Math.PI
  return move(g, a, 1.65)
}
// Earliest inward intersection of a segment with a circle. Sweeping the
// relative path also handles fast, grazing roquets between simulation ticks.
function circleTime(x, z, dx, dz, r) {
  if (Math.abs(x) > r + Math.abs(dx) || Math.abs(z) > r + Math.abs(dz))
    return Infinity
  const approach = -x * dx - z * dz
  if (approach <= 0) return Infinity
  const gap = x * x + z * z - r * r
  if (gap <= 0) return 0
  const discriminant = approach * approach - (dx * dx + dz * dz) * gap
  if (discriminant <= 0) return Infinity
  return gap / (approach + Math.sqrt(discriminant))
}

function firstImpact(posts, balls, paths) {
  let end = 1,
    hit
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i],
      { dx, dz } = paths[i]
    if (!(dx || dz)) continue
    for (const p of posts) {
      const f = circleTime(b.x - p.x, b.z - p.z, dx, dz, R + p.r)
      if (f <= end) {
        end = f
        hit = { a: b, post: p, end }
      }
    }
    if (Math.abs(b.x + dx) >= bounds[0] - R && b.x * dx > 0) {
      const f = (bounds[0] - R - Math.abs(b.x)) / Math.abs(dx)
      if (f <= end) {
        end = Math.max(0, f)
        hit = { a: b, nx: -Math.sign(dx), nz: 0, end }
      }
    }
    if (Math.abs(b.z + dz) >= bounds[1] - R && b.z * dz > 0) {
      const f = (bounds[1] - R - Math.abs(b.z)) / Math.abs(dz)
      if (f <= end) {
        end = Math.max(0, f)
        hit = { a: b, nx: 0, nz: -Math.sign(dz), end }
      }
    }
  }
  if (balls.length === 2 && !balls[0].out && !balls[1].out) {
    const [a, b] = balls,
      [u, v] = paths
    const f = circleTime(a.x - b.x, a.z - b.z, u.dx - v.dx, u.dz - v.dz, 2 * R)
    if (f <= end) hit = { a, b, end: f }
  }
  return hit
}

function rebound({ a, b, post, nx, nz }, goals, events) {
  if (!post && !b) {
    const speed = Math.hypot(a.vx, a.vz)
    a.x = nx ? -nx * xEdge : clamp(a.x, -xEdge, xEdge)
    a.z = nz ? -nz * zEdge : clamp(a.z, -zEdge, zEdge)
    a.vx = a.vz = a.sx = a.sz = a.side = 0
    a.out = true
    events('out', a, speed)
    return
  }
  // Normal points from the post or the other ball toward a.
  const other = post || b
  const d = distance(a, other)
  nx = (a.x - other.x) / d
  nz = (a.z - other.z) / d
  const shift = (R + (post ? post.r : R) - d + 1e-7) / (b ? 2 : 1)
  a.x += nx * shift
  a.z += nz * shift
  if (b) {
    b.x -= nx * shift
    b.z -= nz * shift
  }
  const speed = ((b?.vx ?? 0) - a.vx) * nx + ((b?.vz ?? 0) - a.vz) * nz
  const bounce = b ? 0.94 : 0.72
  const impulse = ((1 + bounce) * Math.max(speed, 0)) / (b ? 2 : 1)
  // Ground contact couples some of the incoming roll into the rebound.
  // Keep the rest as slip. A glancing contact preserves tangential motion.
  const incoming = ((b?.sx ?? 0) - a.sx) * nx + ((b?.sz ?? 0) - a.sz) * nz
  // At near-rest, slip can try to push a touching ball back into a post
  // even as its centre moves away. Dissipate that spin at zero-time contact.
  const transfer =
    impulse > 0
      ? Math.min(impulse * 0.67, Math.max(0, incoming) * (b ? 0.5 : 1.08))
      : Math.max(0, incoming) / (b ? 2 : 1)
  a.vx += impulse * nx
  a.vz += impulse * nz
  a.sx += transfer * nx
  a.sz += transfer * nz
  // Friction at the contact patch pushes the striker along the tangent
  // (nz, -nx) and the other ball oppositely. Bound it by the normal hit.
  const english = (a.side || 0) + (b?.side || 0)
  if (english && impulse) {
    const tangent = clamp(
      english / ((b ? 2 : 1) * (1 + inertiaRatio)),
      -0.105 * impulse,
      0.105 * impulse,
    )
    a.vx += tangent * nz
    a.vz -= tangent * nx
    a.side -= tangent * inertiaRatio
    if (b) {
      b.vx -= tangent * nz
      b.vz += tangent * nx
      b.side -= tangent * inertiaRatio
    }
  }
  if (b) {
    b.vx -= impulse * nx
    b.vz -= impulse * nz
    b.sx -= transfer * nx
    b.sz -= transfer * nz
    if (impulse) events('roquet', a, impulse)
    return
  }
  if (!impulse) return
  if (post?.peg && goals[a.next]?.peg) {
    a.next++
    events('peg', a, speed)
  } else events('post', a, speed)
}

function advance(b, path, t, goals, events) {
  const x = b.x,
    z = b.z
  b.x += path.dx * t
  b.z += path.dz * t
  spin(b, path.rx * t, path.ry * t, path.rz * t)
  if (b.side) b.side += (path.side - b.side) * t
  if (t === 1) {
    b.vx = path.vx
    b.vz = path.vz
    b.sx = path.sx
    b.sz = path.sz
  } else {
    for (const key of ['vx', 'vz', 'sx', 'sz'])
      b[key] += (path[key] - b[key]) * t
  }
  if (!(b.vx || b.vz || b.sx || b.sz)) b.side = 0
  const g = goals[b.next]
  if (!g || g.peg || (b.x === x && b.z === z)) return
  const s = Math.sin(g.angle),
    c = Math.cos(g.angle)
  const prev = (x - g.x) * s - (z - g.z) * c,
    now = (b.x - g.x) * s - (b.z - g.z) * c
  // Passing the centre line starts a run. The point only counts when
  // the trailing edge clears the hoop, even if that takes another shot.
  if (b.crossing) {
    if (now * b.crossing < 0) b.crossing = 0
  } else if ((prev <= 0 && now > 0) || (prev >= 0 && now < 0)) {
    const f = prev / (prev - now)
    const cross = (x - g.x + (b.x - x) * f) * c + (z - g.z + (b.z - z) * f) * s
    if (Math.abs(cross) <= (g.half ?? HALF) - R - POST + 1e-6)
      b.crossing = Math.sign(now)
  }
  if (b.crossing * now >= R) {
    b.next++
    b.crossing = 0
    events('hoop', b, Math.hypot(b.vx, b.vz))
  }
}

export function step(field, balls, events = () => {}) {
  let remaining = dt
  // Continue the unused fraction of the step after an impact, including
  // a post rebound into another ball. Bound iterations for tightly pinned balls.
  for (let i = 0; i < 6 && remaining > 0; i++) {
    const paths = balls.map((b) => motion(b, remaining))
    const hit = firstImpact(field.posts, balls, paths)
    const t = hit ? hit.end : 1
    for (let j = 0; j < balls.length; j++)
      advance(balls[j], paths[j], t, field.goals, events)
    if (!hit) break
    rebound(hit, field.goals, events)
    remaining *= 1 - t
  }
  return balls.some((b) => b.vx || b.vz || b.sx || b.sz)
}

export function computer(field, balls) {
  const b = balls[1],
    g = field.goals[b.next]
  const target = suggestion(b, g)
  const angle = direction(b, target),
    d = distance(b, target)
  // Simulate a fan of shots to find a route around blockers and bad angles.
  let best = -Infinity,
    result
  const other = balls[0],
    rivalGoal = field.goals[other.next]
  const gap = distance(b, other)
  const threat =
    !other.out && rivalGoal && gap < 5 && distance(other, rivalGoal) < 3.5
  for (let i = 0; i < (threat ? 39 : 33); i++) {
    const offset = i ? Math.ceil(i / 2) ** 1.7 * 0.011 * (i % 2 ? 1 : -1) : 0
    // Contest a close approach with full and cut clearances. The CPU must
    // still account for its own leave and avoid helping Red run a hoop.
    const clear = i >= 33
    const aim = clear
      ? direction(b, other) + Math.asin(R / gap) * [0, -1, 1][i % 3]
      : angle + offset
    const stroke = clear ? (i < 36 ? 'stop' : 'follow') : 'drive'
    const power = clear
      ? powerFor(gap + 6)
      : powerFor(d + (target === g ? 0.75 : 0) + (i % 3) * 0.35)
    const test = balls.map((ball) => ({ ...ball, rotation: null }))
    const t = test[1]
    if (!strike(t, aim, power, stroke)) continue
    for (let j = 0; j < 1300 && step(field, test); j++);
    const next = field.goals[t.next]
    const clearance = threat
      ? 0.85 *
        Math.min(6, distance(test[0], rivalGoal) - distance(other, rivalGoal))
      : 0
    const score =
      clearance +
      (t.next - b.next) * 30 -
      (t.out ? 5 : 0) -
      (next ? distance(t, next) + (suggestion(t, next) === next ? 0 : 3) : 0) -
      (test[0].next - balls[0].next) * 50
    if (score > best) {
      best = score
      result = { aim, power, stroke }
    }
  }
  // In Precision a five-metre approach has only 38 mm to spare on each side.
  const spread = field.precision && !g.peg ? Math.min(0.084, 0.106 / d) : 0.084
  const varied = result.aim + (Math.random() - 0.5) * spread
  if (canEnter(b, varied)) result.aim = varied
  result.power = clamp(result.power + (Math.random() - 0.5) * 0.09, 0.08, 1)
  return result
}
