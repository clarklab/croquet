import { MathUtils, Vector3, Euler } from 'three'

// A gesture has preparation, a stressed beat, a hold and a recovery.
// Play it from the line clock, including the silent reaction after a sentence.
const styles = {
  challenge: [
    'angry',
    'annoyed',
    'indignant',
    'frustrated',
    'exasperated',
    'panicked',
    'yelps',
  ],
  appeal: [
    'whining',
    'suspicious',
    'whiny',
    'confused',
    'curious',
    'incredulous',
    'skeptical',
    'surprised',
  ],
  boast: ['smug', 'confident', 'cocky', 'boastful', 'defensive', 'nervous'],
  cheer: ['delighted', 'excited', 'triumphant'],
  dismiss: ['dryly', 'deadpan', 'matter-of-fact', 'amused', 'pleasantly'],
}
const styleFor = new Map(
  Object.entries(styles).flatMap(([key, values]) =>
    values.map((value) => [value, key]),
  ),
)

export function performancePose(shot, id, reduced) {
  const {
    age,
    duration = 1.9,
    delivery,
    action,
    index,
    elapsed,
    speaker,
  } = shot
  const active = id === speaker,
    side = id ? -1 : 1
  const style = styleFor.get(delivery)
  const point = action === 'indicate' || (style === 'challenge' && !action)
  const shrug = style === 'appeal',
    proud = style === 'boast',
    happy = style === 'cheer'
  const dry = style === 'dismiss'
  const size = reduced ? 0.22 : 1
  const pace = id ? 1.13 : 0.92
  const d = Math.max(0.45, duration)
  const u = age / d
  const ease = (a, b, t = age) => MathUtils.smootherstep(t, a, b)
  const strike = (t, center, width) => Math.exp(-(((t - center) / width) ** 2))
  const lift =
    ease(0, Math.min(0.48, d * 0.43) / pace) * (1 - ease(d * 0.72, d + 0.26))
  const stress = strike(u, 0.28, 0.116) + 0.75 * strike(u, 0.7, 0.096)
  const accent = active ? (shot.accent ?? shot.mouth) : 0
  const emphasis = size * (0.64 * stress + 0.46 * accent)
  const wait = active ? 0 : size * ease(0.14, 0.55) * (1 - ease(0.68, 1.12, u))
  const weight = active ? size * lift : wait * 0.62
  const beat = active ? emphasis : wait * strike(u, 0.74, 0.16)
  const tense = point || shrug
  const nod =
    (tense ? -0.12 : 0.12) * beat + (proud ? -0.14 : dry ? 0.058 : 0) * weight
  const glance =
    side *
    ((active && dry ? -0.24 : 0) * stress * size +
      (active && shrug ? 0.18 : wait * 0.115) * Math.sin(11 * age) * weight)
  const shake = delivery === 'inhales deeply' ? 0.055 * lift : 0
  // Step forward and settle. Each ankle stays at its world mark until
  // toe-off, then the pelvis transfers the load onto the leading foot.
  const walk = reduced ? 1 : Math.max(0, elapsed - (id ? 0.03 : 0.21))
  const transfer = ease(0, 0.82, walk)
  const stride = 0.19 * (transfer - 1)
  const steps = [0, 1].map((i) => {
    const lead = i === id
    const phase = MathUtils.clamp((walk - (lead ? 0 : 0.365)) / 0.4, 0, 1)
    return [
      0.19 * (ease(0, 1, phase) - transfer),
      0.056 * Math.sin(Math.PI * phase),
    ]
  })
  return {
    active,
    side,
    point,
    shrug,
    proud,
    happy,
    dry,
    weight,
    beat,
    steps,
    stride,
    pitch: nod + (0.091 * wait - 0.116 * wait * strike(u, 0.52, 0.14)),
    headTurn: glance,
    tilt: side * ((shrug ? 0.17 : dry ? -0.115 : 0.05) * weight - 0.12 * wait),
    lean:
      (active
        ? tense
          ? 0.156
          : proud
            ? -0.071
            : dry
              ? 0.088
              : 0.074
        : -0.068) *
        weight +
      0.06 * beat,
    twist:
      side *
      ((active && (point || dry) ? 0.185 : -0.115) * weight + 0.068 * beat),
    lift:
      shake +
      (happy ? 0.067 : shrug ? 0.046 : proud ? 0.026 : 0) * weight -
      0.018 * beat,
    shift:
      side *
      (0.058 * weight - 0.043 * wait + 0.032 * size * Math.sin(3.2 * elapsed)),
    mood: active
      ? tense
        ? -0.88
        : happy
          ? 0.98
          : proud
            ? 0.74
            : dry
              ? 0.53
              : 0.22
      : id
        ? -0.36
        : 0.31,
  }
}

export function gesture(arm, body, hand, p, shot) {
  const { side, point, shrug, proud, happy, active, weight, beat, dry } = p
  const lead = hand === side
  const pulse = Math.sin(shot.age * (side > 0 ? 5.5 : 8.6))
  // Neutral hangs from the shoulder, fingers angled downwards. Local +X
  // follows the fingers. Rotate through the wrist as the forearm comes up.
  const gesture = active
    ? lead || shrug || happy
      ? weight
      : weight * 0.32
    : weight
  const accent = lead ? beat : beat * 0.55
  let x = 0.286,
    y = 0.791,
    z = 0.145,
    pitch = -1.22,
    yaw = -1.39,
    roll = 0,
    open = 0.28
  if (!active) {
    if (lead) {
      x -= gesture * 0.07
      y += gesture * 0.46 + 0.036 * accent
      z += gesture * 0.26
      pitch += gesture * 1.38
      open += 0.24 * gesture
    } else {
      y += 0.15 * gesture
      z -= 0.11 * gesture
      x -= 0.056 * gesture
    }
  } else if (!lead && !shrug && !happy) {
    x -= gesture * 0.15
    y += gesture * 0.36
    z -= gesture * 0.32
  } else if (point && lead) {
    x += weight * (shot.action === 'indicate' ? 0.19 : -0.09)
    y += weight * 0.55 + 0.085 * accent
    z += weight * 0.37 + 0.066 * accent
    pitch += 1.39 * weight
    yaw += hand * (shot.action === 'indicate' ? 0.34 : -0.21) * weight
    open *= 1 - weight
  } else if (proud && lead) {
    x -= gesture * 0.182
    y += gesture * 0.496 + 0.034 * accent
    z += gesture * 0.178 + accent * 0.042
    pitch += gesture * 1.61
    yaw -= hand * gesture * (1.22 - 0.37 * accent)
    roll += hand * gesture * 0.18
    open += 0.65 * gesture
  } else if (happy) {
    x += gesture * 0.132
    y += gesture * (lead ? 1.053 : 0.935) + accent * 0.078
    z += gesture * 0.15
    pitch += gesture * 2.35
    open *= 1 - gesture
  } else {
    const spread = shrug ? 0.11 : dry ? -0.074 : 0.025
    x += gesture * (spread + 0.068 * pulse) + 0.034 * accent
    y += gesture * ((shrug ? 0.545 : 0.474) + 0.062 * pulse) + 0.086 * accent
    z += gesture * (0.261 + 0.038 * pulse) + 0.058 * accent
    pitch += gesture * (1.53 + 0.32 * pulse) + 0.21 * accent
    yaw += hand * gesture * (shrug ? 0.43 : -0.45)
    roll += hand * gesture * ((dry ? 1.31 : 1.15) + 0.42 * pulse)
    open += 0.69 * gesture
  }
  const center = new Vector3(hand * x, y + p.lift, z)
    .applyQuaternion(body.quaternion)
    .add(body.position)
  arm.release(
    center,
    new Euler(roll, body.rotation.y + yaw, pitch, 'YZX'),
    open,
    active && lead && point ? weight : 0,
  )
}

// Keep the mallet anchored during ordinary remarks. Turn back to the ball
// as soon as the backswing begins, well before contact.
export function addressLine(rig, s) {
  const line = s.speech
  if (
    !line ||
    s.reduced ||
    s.reaction ||
    s.introTime < 2.12 ||
    (s.phase !== 'aim' && s.phase !== 'charge')
  )
    return
  const p = performancePose(line, s.turn, false)
  const amount =
    MathUtils.smoothstep(line.age, 0, 0.29) *
    (1 - MathUtils.smoothstep(line.progress, 0.69, 1)) *
    (s.phase === 'charge' ? 1 - MathUtils.smoothstep(s.phaseTime, 0, 0.2) : 1)
  const { waist, face, throat, update } = rig
  waist.rotation.x -= amount * (0.175 - p.lean * 0.36)
  waist.rotation.y += amount * (0.077 + p.twist * 0.34)
  face.rotation.x += amount * (-0.61 + p.pitch)
  face.rotation.y += amount * ((s.waiting ? 0.59 : 0.18) + p.headTurn)
  face.rotation.z += amount * p.tilt
  throat.rotation.x -= amount * 0.22
  face.userData.expression(
    s.time,
    amount * 5,
    3 - 5 * amount,
    p.mood * amount,
    p.beat,
  )
  update()
}
