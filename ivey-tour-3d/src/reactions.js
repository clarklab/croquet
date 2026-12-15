import { Vector3, Euler, MathUtils } from 'three'

// Pose in body coordinates so the feet stay planted on any shot bearing.
// The leading hand holds the mallet while the trailing arm moves freely.
export function reaction(rig, state, camera) {
  const { pivot, body, waist, face, throat, stance, hands, arms, update } = rig
  const { kind, age: t } = state.reaction
  const victory = kind === 'win'
  const miss = kind === 'post'
  const pump = kind === 'pump' || victory
  const ramp = (a, b) => MathUtils.smootherstep(t, a, b)
  const ease = (a, b, c, d) => ramp(a, b) - ramp(c, d)
  const load = ease(0, 0.21, 0.21, 0.43)
  const lift = ease(0.12, 0.49, 0.53, 0.78)
  const pull = ease(0.46, 0.71, 0.73, 1.24)
  const salute = victory ? ease(0.84, 1.38, 1.81, 2.48) : 0
  const nod = ease(0.3, 0.54, 0.54, 0.87)
  const settle = ramp(0.1, 0.86)
  const dip = miss ? ramp(0.09, 0.68) : pump ? pull + 0.42 * load : 0.45 * nod
  const flex = 0.13 + 0.32 * dip - 0.09 * salute
  const weight = 0.55 - 0.48 * load + 0.21 * lift - 0.57 * settle
  const turn =
    0.48 -
    0.21 * settle +
    (pump ? 0.12 * lift - 0.21 * pull : 0) -
    0.23 * salute
  const breath = Math.sin(4 * t)
  waist.position.set(
    0.05 * weight,
    0.95 - 0.05 * flex + 0.005 * breath,
    -0.038 * flex,
  )
  waist.rotation.set(
    0.23 * flex - 0.055 * salute,
    turn,
    -0.051 * weight + 0.064 * pull + 0.077 * salute,
    'YXZ',
  )
  stance(weight, flex, turn * 0.44)
  const gaze = miss
    ? 0.58 + 0.095 * Math.sin(t * 12) * settle
    : 0.66 - 0.46 * settle - 0.4 * salute
  const pitch = miss
    ? 0.05 + 0.31 * dip
    : 0.048 - 0.14 * lift + 0.21 * nod - 0.12 * salute
  face.rotation.set(pitch, gaze, 0.06 * nod - 0.067 * salute, 'YXZ')
  face.position.z = 0.145 + 0.083 * Math.sin(pitch)
  face.position.y = 1.649 - 0.083 * (1 - Math.cos(pitch))
  throat.rotation.x = 0.42 * pitch
  face.userData.expression(
    state.time,
    -4 + 5 * settle,
    miss ? 5 : -2 * salute,
    (miss ? -1 : victory ? 1 : pump ? 0.82 : 0.57) * ramp(0.06, 0.53),
  )
  const local = (x, y, z) =>
    new Vector3(x, y, z).applyQuaternion(body.quaternion).add(body.position)
  // The head of the mallet pendulums a little behind the leading hand.
  hands.position.copy(
    local(
      0.35 + 0.055 * settle,
      1.028 + 0.025 * lift + 0.16 * salute,
      0.34 - 0.12 * settle,
    ),
  )
  hands.rotation.set(
    -0.18 + 0.07 * pull,
    body.rotation.y + 0.18,
    -0.13 + 0.05 * breath + 0.14 * salute,
    'YXZ',
  )
  const x = -0.212 - 0.06 * lift - 0.081 * pull - 0.115 * salute
  const y =
    1.025 +
    (pump ? 0.53 * lift + 0.2 * pull + 0.937 * salute : 0.14 * nod) -
    0.089 * settle -
    0.05 * load
  const z = 0.35 + 0.065 * lift - 0.14 * pull - 0.125 * settle - 0.04 * salute
  arms[0].release(
    local(x, y, z),
    new Euler(
      -0.18,
      body.rotation.y + 0.25,
      0.45 + 1.1 * (lift + salute) + 0.46 * pull,
      'YXZ',
    ),
  )
  update()

  // Orbit at standing height with a longer lens. Keep the raised arm in shot.
  const aspect = camera.aspect
  const theta = (victory ? 2.035 : 2.005) - 0.245 * t - state.aim
  const center = local(-0.038 - 0.01 * salute, 1.38 + 0.08 * salute, 0.1)
    .applyQuaternion(pivot.quaternion)
    .add(pivot.position)
  const distance =
    Math.max(0.91, 0.66 / aspect) * (victory ? 2.18 + 0.19 * salute : 2.08) -
    0.12 * settle
  camera.position
    .copy(center)
    .add(
      new Vector3(
        Math.sin(theta) * distance,
        -0.04 - 0.1 * salute,
        Math.cos(theta) * distance,
      ),
    )
  camera.lookAt(center)
  camera.fov = 36
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
