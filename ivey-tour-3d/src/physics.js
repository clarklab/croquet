// Coordinates in metres. Angles increase clockwise from the far end of the lawn.
export const R = 0.092,
  POST = 0.032,
  HALF = 0.31,
  PEG = 0.068,
  DRAG = 1.48,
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
export function field(index) {
  let c = courses[index],
    start = { x: c.start[0], z: c.start[1] },
    last = start
  let posts = []
  let goals = c.path.map(([x, z], i) => {
    const g = { x, z, peg: i === c.path.length - 1 }
    g.angle = direction(last, g)
    if (g.peg) posts.push({ ...g, r: PEG })
    else
      for (const side of [-1, 1])
        posts.push({ ...move(g, g.angle + Math.PI / 2, side * HALF), r: POST })
    last = g
    return g
  })
  return { ...c, start, goals, posts, index }
}
export function newBall(p) {
  return { ...p, vx: 0, vz: 0, next: 0, shots: 0 }
}
export function strike(b, aim, power) {
  const speed = Math.sqrt(2 * DRAG * MAX) * power
  b.vx = Math.sin(aim) * speed
  b.vz = -Math.cos(aim) * speed
  b.shots++
}
export function powerFor(d) {
  return Math.min(1, Math.sqrt(d / MAX))
}
export function linedUp(b, g, a) {
  const da = wrap(a - direction(b, g)),
    d = distance(b, g)
  if (Math.cos(da) < 0) return false
  const width = g.peg
    ? R + PEG
    : HALF * Math.abs(Math.cos(g.angle - a)) - R - POST
  return Math.abs(d * Math.sin(da)) < width
}
// At a narrow angle, set up a second shot on the nearer open face.
export function suggestion(b, g) {
  if (g.peg || linedUp(b, g, direction(b, g))) return g
  let a = g.angle
  if (Math.cos(direction(b, g) - a) > 0) a += Math.PI
  return move(g, a, 1.65)
}
export function step(field, balls, events = () => {}) {
  let moving = false
  const { goals, posts } = field
  for (const b of balls) {
    let v = Math.hypot(b.vx, b.vz)
    if (!v) continue
    const dx = b.vx / v,
      dz = b.vz / v
    const run = Math.max(0, v - DRAG * dt)
    const travel = (v * v - run * run) / (2 * DRAG)
    const x = b.x,
      z = b.z
    b.x += dx * travel
    b.z += dz * travel
    b.vx = dx * run
    b.vz = dz * run
    for (const [i, k] of ['x', 'z'].entries()) {
      const sign = Math.sign(b[k])
      if (Math.abs(b[k]) > bounds[i] - R) {
        b[k] = sign * (bounds[i] - R)
        b['v' + k] *= -0.52
        events('bank', b, v)
      }
    }
    for (const p of posts) {
      const d = distance(b, p)
      if (d >= p.r + R) continue
      const nx = (b.x - p.x) / d,
        nz = (b.z - p.z) / d
      const vn = b.vx * nx + b.vz * nz
      b.x = p.x + nx * (R + p.r + 0.00001)
      b.z = p.z + nz * (R + p.r + 0.00001)
      if (vn < 0) {
        b.vx -= 1.61 * vn * nx
        b.vz -= 1.61 * vn * nz
        if (p.peg && goals[b.next]?.peg) {
          b.next++
          events('peg', b, v)
        } else events('post', b, -vn)
      }
    }
    const g = goals[b.next]
    if (g && !g.peg) {
      const s = Math.sin(g.angle),
        c = Math.cos(g.angle)
      const prev = (x - g.x) * s - (z - g.z) * c,
        now = (b.x - g.x) * s - (b.z - g.z) * c
      if (prev < 0 !== now < 0) {
        const t = prev / (prev - now)
        const cross =
          (x - g.x + (b.x - x) * t) * c + (z - g.z + (b.z - z) * t) * s
        if (Math.abs(cross) <= HALF - R - POST + 0.001) {
          b.next++
          events('hoop', b, v)
        }
      }
    }
    if (run) moving = true
  }
  if (balls.length === 2) {
    const [a, b] = balls,
      d = distance(a, b)
    if (d < 2 * R) {
      const nx = (b.x - a.x) / d,
        nz = (b.z - a.z) / d
      const imp = ((a.vx - b.vx) * nx + (a.vz - b.vz) * nz) * 0.935
      const pen = (2 * R - d + 0.00001) / 2
      a.x -= nx * pen
      a.z -= nz * pen
      b.x += nx * pen
      b.z += nz * pen
      if (imp > 0) {
        a.vx -= imp * nx
        a.vz -= imp * nz
        b.vx += imp * nx
        b.vz += imp * nz
        events('roquet', a, imp)
        moving = true
      }
    }
  }
  return moving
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
  for (let i = 0; i < 33; i++) {
    const offset = i ? Math.ceil(i / 2) ** 1.7 * 0.011 * (i % 2 ? 1 : -1) : 0
    const aim = angle + offset
    const power = powerFor(d + (target === g ? 0.75 : 0) + (i % 3) * 0.35)
    const test = balls.map((ball) => ({ ...ball }))
    const t = test[1]
    strike(t, aim, power)
    for (let j = 0; j < 1000 && step(field, test); j++);
    const next = field.goals[t.next]
    const score =
      (t.next - b.next) * 30 -
      (next ? distance(t, next) + (suggestion(t, next) === next ? 0 : 3) : 0) -
      (test[0].next - balls[0].next) * 50
    if (score > best) {
      best = score
      result = { aim, power }
    }
  }
  result.aim += (Math.random() - 0.5) * 0.084
  result.power = clamp(result.power + (Math.random() - 0.5) * 0.09, 0.08, 1)
  return result
}
