import { HALF, clamp, wrap } from './physics.js'

function smooth(t) {
  t = clamp(t, 0, 1)
  return t * t * (3 - 2 * t)
}

// Distances are metres. Both renderers use the same lens and camera path.
// Hold back on contact, then settle just above the line of travel.
export function cameraRig() {
  let yaw,
    x,
    z,
    slide = 0,
    chase = 0,
    lift = 0,
    widen = 0,
    pan = 0
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  return (state, balls, aspect, height, elapsed) => {
    const { aim, turn, phase, rollingTime } = state
    const b = balls[turn]
    const vertical = aspect < 0.88
    const short = height < 675 && vertical
    const rolling = phase === 'roll' || phase === 'end'
    const other = balls[1 - turn]
    const contact = rolling && state.roquet && other
    const speed = Math.hypot(b.vx, b.vz)
    const arc = rolling
      ? smooth((rollingTime - 0.23) / 0.81) * smooth(state.power * 5.8)
      : 0
    const leaving =
      rolling && state.stopped
        ? smooth((state.time - state.stopped - 0.15) / 0.84)
        : 0
    const target = arc * (1 - leaving) * (reduce ? 0.55 : 1)
    chase += (target - chase) * (1 - Math.exp(-elapsed * (rolling ? 17 : 7)))
    pan +=
      ((contact && speed < 0.32 ? 1 : 0) - pan) * (1 - Math.exp(-elapsed * 4))
    const lead = other ? pan : 0
    const tx = b.x + ((other?.x ?? b.x) - b.x) * lead
    const tz = b.z + ((other?.z ?? b.z) - b.z) * lead
    const lag = 1 - Math.exp(-elapsed * (rolling ? 3.5 + 13.5 * chase : 7))
    yaw ??= aim
    x ??= tx
    z ??= tz
    yaw += wrap(aim - yaw) * (1 - Math.exp(-elapsed * 10))
    x += (tx - x) * lag
    z += (tz - z) * lag
    // Bound lag after a change of turn or a fast clearance.
    const gap = Math.hypot(x - tx, z - tz)
    if (gap > 1.25) {
      x = tx + ((x - tx) * 1.25) / gap
      z = tz + ((z - tz) * 1.25) / gap
    }
    slide +=
      ((rolling ? 0 : state.power) - slide) * (1 - Math.exp(-elapsed * 6))
    // Lift the sightline so the paths behind both balls are readable.
    const targetDistance = other ? Math.hypot(other.x - b.x, other.z - b.z) : 0
    const high = rolling
      ? 0
      : state.guide?.target
        ? clamp(1.18 - targetDistance * 0.14, 0.17, 1)
        : b.out
          ? 0.23
          : 0
    lift += (high - lift) * (1 - Math.exp(-elapsed * 7))
    const mix = (a, b) => a + (b - a) * chase
    const duel = vertical && balls.length === 2
    const pull =
      mix(
        duel ? 3.64 : vertical ? 3.34 : 3.07,
        1.16 + Math.min(speed, 5) * 0.042,
      ) +
      slide * 0.27 -
      lift * 1.26
    const shift = -0.26 * lift + mix(duel ? 0.54 : vertical ? 0.72 : 1.18, 0.16)
    const y =
      lift * 3.28 +
      mix(vertical ? 1.77 : 1.41, 0.54 + Math.min(speed, 5) * 0.023)
    // On phones, allow more width for the two branches of a cut. Use
    // the angle alone to keep the lens steady as the power bar cycles.
    const spread =
      duel && state.guide?.target ? 6 + 14 * smooth(state.guide.cut / 32) : 0
    widen += (spread - widen) * (1 - Math.exp(-elapsed * 8))
    const fov = widen + mix(duel ? 61 : vertical ? 58 : 51, 47)
    const offset = mix(
      duel ? 0.136 : vertical ? 0.232 : 0.228,
      Math.atan2(shift, pull) - 0.016,
    )
    const pitch =
      lift * (short ? 0.574 : vertical ? 0.675 : 0.76) +
      mix(vertical ? (short ? 0.325 : 0.23) : 0.166, 0.185)
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    return {
      x: x - sin * pull + cos * shift,
      z: z + cos * pull + sin * shift,
      y,
      yaw,
      heading: yaw - offset,
      pitch,
      fov,
      chase,
      pull,
    }
  }
}

// Only fade wickets actually crossing the camera's sightline.
export function visibility(goal, camera, ball) {
  const dx = camera.x - ball.x,
    dz = camera.z - ball.z
  const gx = goal.x - ball.x,
    gz = goal.z - ball.z
  const t = (gx * dx + gz * dz) / (dx * dx + dz * dz)
  const side = Math.abs(gx * dz - gz * dx) / Math.hypot(dx, dz)
  const near =
    1 - smooth((side - (goal.peg ? 0.1 : (goal.half ?? HALF) + 0.01)) / 0.22)
  const between = smooth((t - 0.03) * 8) * (1 - smooth((t - 0.88) * 8))
  // Keep the open arch around the rolling ball as the lens passes through.
  // A peg or an oblique upright can occlude the ball even at lawn height.
  if (!goal.peg && camera.chase > 0.35) {
    const face = Math.abs(Math.cos(camera.heading - goal.angle))
    const clear = 1 - smooth((side + 0.12 - face * (goal.half ?? HALF)) / 0.095)
    return (
      1 -
      0.96 * between * near * (1 - clear * smooth((camera.chase - 0.35) / 0.45))
    )
  }
  return 1 - 0.95 * between * near
}
