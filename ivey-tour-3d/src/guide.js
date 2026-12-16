import { contactPoint } from './spin.js'
import {
  R,
  MAX,
  distance,
  powerFor,
  step,
  strike,
  canEnter,
} from './physics.js'

export const colours = ['#ff3847', '#2784ff']
const gold = '#ffe335'

// Find a direct line to a stationary ball before choosing a useful preview
// weight. The simulation below still resolves any intervening posts.
export function contactRange(b, other, aim) {
  if (!other || other.out) return null
  const x = other.x - b.x,
    z = other.z - b.z
  const along = x * Math.sin(aim) - z * Math.cos(aim)
  const across = x * Math.cos(aim) + z * Math.sin(aim)
  if (along <= 0 || Math.abs(across) >= 2 * R) return null
  const range = along - Math.sqrt((2 * R) ** 2 - across ** 2)
  return Math.max(0, range)
}

// Sample by distance, not time, so the final dots never pile up as a ball
// slows. Each preview runs on private copies using the live collision solver.
export function predict(field, balls, turn, aim, stroke, power, locked) {
  const start = balls[turn]
  const guide = {
    dots: [],
    rings: [],
    contact: null,
    exits: [],
    blocked: false,
  }
  if (!canEnter(start, aim)) return guide
  const sim = balls.map((b) => ({ ...b, rotation: null }))
  const active = sim[turn]
  strike(active, aim, power, stroke)
  const last = sim.map(({ x, z }) => ({ x, z }))
  let vx, vz
  const events = (type, b) => {
    if (type === 'out') guide.exits.push(sim.indexOf(b))
    if (type === 'post' && !guide.contact && b.next === start.next)
      guide.blocked = true
    if (type !== 'roquet' || guide.contact) return
    guide.contact = { x: active.x, z: active.z }
    // Use the incoming heading and line of centres at impact, since
    // sidespin may have bent a nominal full hit into a cut.
    const rival = sim[1 - turn]
    const dx = rival.x - active.x,
      dz = rival.z - active.z
    guide.impactCut = Math.round(
      (Math.atan2(Math.abs(vx * dz - vz * dx), vx * dx + vz * dz) * 180) /
        Math.PI,
    )
    last[turn] = guide.contact
  }
  for (let tick = 0; tick < 1300; tick++) {
    vx = active.vx
    vz = active.vz
    const moving = step(field, sim, events)
    for (let i = 0; i < sim.length; i++) {
      const b = sim[i]
      if (i !== turn && !guide.contact) continue
      const d = distance(start, b)
      const split = !!guide.contact
      const spacing = split ? 0.106 + 0.021 * d : 0.125 + 0.026 * d
      if (distance(last[i], b) < spacing || d < 0.14) continue
      const dot = {
        x: b.x,
        z: b.z,
        r: (split ? 0.036 : 0.026) + d * 0.004,
        color: split ? colours[i] : locked ? '#fff560' : '#fffef5',
        split,
      }
      guide.dots.push(dot)
      last[i] = dot
    }
    if (!moving) break
  }
  guide.aligned = contactPoint(stroke).x
    ? active.next > start.next
    : locked && !guide.blocked
  if (guide.aligned !== locked)
    for (const dot of guide.dots)
      if (!dot.split) dot.color = guide.aligned ? '#fff560' : '#fffef5'
  for (const [i, b] of sim.entries()) {
    if (i !== turn && !guide.contact) continue
    guide.rings.push({
      x: b.x,
      z: b.z,
      color: b.out ? '#ff8b2b' : guide.contact ? colours[i] : gold,
      index: i,
    })
  }
  return guide
}

export function updateGuide(s, field, balls) {
  if (s.phase !== 'aim' && s.phase !== 'charge' && s.phase !== 'hit') {
    s.guide = null
    return
  }
  const { turn, aim, stroke } = s
  const b = balls[turn],
    other = balls[1 - turn]
  const charging = s.phase !== 'aim'
  const { x, y } = contactPoint(stroke)
  const key = [aim, x, y, charging ? s.power : 'aim'].join('/')
  if (s.guide?.key === key) return
  const range = contactRange(b, other, aim)
  const reference =
    range === null
      ? Math.max(2, distance(b, field.goals[b.next]) + 0.43)
      : range + 5.5
  const power = charging ? s.power : powerFor(reference)
  const guide = predict(field, balls, turn, aim, stroke, power, s.locked)
  guide.key = key
  // Keep the camera's geometric cut steady even at zero power. The
  // contact label can report the simulated angle as soon as a hit exists.
  guide.target = range !== null
  if (guide.target) {
    const offset =
      (other.x - b.x) * Math.cos(aim) + (other.z - b.z) * Math.sin(aim)
    guide.cut = Math.round(
      (Math.asin(Math.min(1, Math.abs(offset) / (2 * R))) * 180) / Math.PI,
    )
  }
  guide.tooFar = range > MAX
  guide.valid = canEnter(b, aim)
  // Keep the timing band fixed while charging, even before contact is reached.
  if (range !== null) {
    s.lo = powerFor(Math.min(range + 4, MAX - 0.9))
    s.hi = powerFor(range + 7)
  } else {
    s.lo = s.goalLo
    s.hi = s.goalHi
  }
  if (!charging && !guide.contact && !guide.exits.length) guide.rings = []
  s.guide = guide
}
