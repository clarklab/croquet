import { contactPoint } from './spin.js'
import { dt, step, clamp, distance, move } from './physics.js'

export const impactTime = (power) => 0.18 + power * 0.042
export function downswing(power, t) {
  const phase = clamp(t / impactTime(power), 0, 1)
  return (0.14 + power * 0.73) * Math.cos((phase * Math.PI) / 2)
}

export function followThrough(power, t, stroke = 'drive') {
  // Finish short on a stop shot. A rolling stroke keeps the hands moving
  // forward for longer. Stay within the captured arc of the light rig.
  const { y } = contactPoint(stroke)
  const peak = 0.235 + y * (y < 0 ? 0.12 : 0.05)
  const extent = (0.57 + y * (y < 0 ? 0.33 : 0.12)) * power
  const recovery = clamp((t - peak) / (0.995 - peak), 0, 1)
  return t < peak
    ? -extent * Math.sin((t * Math.PI) / (2 * peak))
    : -extent + (0.14 + extent) * recovery * recovery * (3 - 2 * recovery)
}

// Save the velocities at contact. Each viewing simulates a private copy at
// the same fixed frequency as the game, including spin and secondary hits.
const copyBalls = (balls) =>
  balls.map((b) => ({ ...b, rotation: [...b.rotation] }))
export function recordStroke({ aim, power, turn, stroke, parked }, balls) {
  return { aim, power, turn, stroke, parked, balls: copyBalls(balls) }
}
export function makeReplay(arena, record) {
  const { aim, power, turn } = record
  const balls = copyBalls(record.balls)
  const b = balls[turn]
  const frame = {
    aim,
    power,
    turn,
    replayBalls: balls,
    parked: record.parked,
    origin: { ...b },
    introTime: 3,
    phaseTime: 0,
  }
  const length = impactTime(power)
  let tick = 0,
    stopped = null,
    age = 0,
    contact = false
  return (delta) => {
    age += delta
    // Run the final backswing and strike slowly, then return to real time.
    const t = age < 1.8 ? (age - 1.12) * 0.42 : 0.68 * 0.42 + age - 1.8
    frame.phase = t < 0 ? 'hit' : 'roll'
    frame.phaseTime = age
    frame.time = age + 10
    frame.rollingTime = Math.max(0, t)
    frame.swing =
      t >= 0
        ? followThrough(power, t, record.stroke)
        : t >= -length
          ? downswing(power, t + length)
          : 0.14 +
            power *
              0.73 *
              (0.5 -
                0.5 *
                  Math.cos(Math.PI * clamp(age / (1.12 - length / 0.42), 0, 1)))
    frame.strike = !contact && t >= 0
    if (frame.strike) contact = true
    while (!stopped && (tick + 1) * dt <= t) {
      tick++
      if (!step(arena, balls)) stopped = age
    }
    frame.done = stopped !== null && age - stopped > 0.65
    return frame
  }
}

// Start broadside for the hands, shoulders and contact point, then cut to
// a grass-height tracking shot alongside the path of the ball.
export function replayRig(state, balls, aspect) {
  const { aim, origin, turn, rollingTime: t } = state
  const b = balls[turn]
  const run = t > 0.24 || distance(origin, b) > 0.56
  const side = run ? 1.91 : 1.45 + 0.19 * state.phaseTime
  const center = run
    ? move(b, aim, 0.12)
    : move(
        move(origin, aim, Math.min(0.64, distance(origin, b)) * 0.72 - 0.22),
        aim - Math.PI / 2,
        0.28,
      )
  const radius = run ? 1.32 : Math.max(2.9, 1.81 / aspect)
  const heading = aim - side
  const pos = move(center, heading + Math.PI, radius)
  return {
    ...pos,
    y: run ? 0.298 : 1.1,
    heading,
    yaw: aim,
    fov: run ? 40 : 44,
    pitch: Math.atan2(run ? 0.105 : 0.22, radius),
    pull: run ? 0.34 : 6,
    chase: run ? 1 : 0,
  }
}
