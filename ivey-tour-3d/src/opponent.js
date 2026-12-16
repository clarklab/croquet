import { performancePose, gesture } from './performance.js'
import * as T from 'three'
import { mesh, group, blob, batch, makeThomas } from './models.js'

// The second kit uses the same skeleton and fabric maps so swing timing
// and the size of the mallet stay identical on both sides.
export function makeBlue(scene, textures) {
  const pose = makeThomas(scene, false, { ...textures, rival: true })
  const { pivot, face } = pose.rig
  pivot.traverse((m) => {
    if (!m.isMesh) return
    const mat = m.material
    const tint =
      mat.map === textures.polo
        ? 0x367cff
        : mat.map === textures.trousers
          ? 0x40578b
          : null
    if (tint) {
      const dye = new T.Color(tint)
      mat.color.multiply(dye)
      mat.emissive.multiply(dye)
    }
  })
  // Curved bill, crown, piping, and a fabric-covered button.
  const cap = group(face, 0, 0.066, -0.003)
  const navy = 0x113b95,
    blue = 0x195ece
  const crown = mesh(
    cap,
    new T.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, 1.62),
    blue,
  )
  crown.scale.set(0.133, 0.117, 0.158)
  const band = mesh(cap, new T.CylinderGeometry(1, 1, 0.019, 28, 1, true), navy)
  band.scale.set(0.134, 1, 0.159)
  blob(cap, blue, 0, 0.118, 0, 0.012, 0.007, 0.012)
  const bill = blob(cap, navy, 0, -0.002, 0.149, 0.129, 0.009, 0.096)
  bill.rotation.x = 0.095
  const edge = blob(cap, 0xffebc3, 0, 0.001, 0.15, 0.13, 0.006, 0.097)
  edge.rotation.x = 0.095
  blob(cap, blue, 0, 0.005, 0.149, 0.13, 0.008, 0.097).rotation.x = 0.095
  cap.rotation.x = 0.042
  batch(cap)
  return pose
}

// Stand clear of the line with both hands resting on the handle.
// Position is fixed for the stroke, with a small gaze shift as the ball rolls.
export function watch(
  { pivot, body, waist, stance, face, throat, hands, arms, update },
  spot,
  origin,
  ball,
  time,
  line,
  id,
  reduced,
) {
  pivot.visible = !!spot
  if (!spot) return
  const heading = Math.atan2(origin.x - spot.x, origin.z - spot.z)
  pivot.rotation.y = heading - body.rotation.y
  pivot.position
    .copy(body.position)
    .applyQuaternion(pivot.quaternion)
    .multiplyScalar(-1)
  pivot.position.x += spot.x
  pivot.position.z += spot.z
  const breath = Math.sin(time * 1.68)
  waist.position.set(0.018, 0.947 + breath * 0.003, 0)
  waist.rotation.set(0.038, 0.025, -0.02, 'YXZ')
  stance(0.28, 0.03, 0.01)
  const angle = Math.atan2(ball.x - spot.x, ball.z - spot.z) - heading
  const look = Math.atan2(Math.sin(angle), Math.cos(angle))
  face.rotation.set(
    0.2 + 0.018 * breath,
    T.MathUtils.clamp(look, -0.85, 0.85),
    0.024,
    'YXZ',
  )
  face.position.set(0, 1.647, 0.162)
  throat.rotation.x = 0.04
  face.userData.expression(time + 0.7, 1, 3)
  hands.position
    .set(0.025, 0.998, 0.337)
    .applyQuaternion(body.quaternion)
    .add(body.position)
  hands.rotation.set(0, body.rotation.y - Math.PI / 2, 0, 'YXZ')
  arms.forEach((arm) => arm.hold())
  if (line && !reduced) {
    const p = performancePose(line, id, false)
    const e = p.active ? p.weight : p.weight * 0.6
    waist.rotation.y += p.twist
    waist.rotation.x += p.lean
    waist.position.x += p.shift
    face.rotation.set(
      0.19 - 0.21 * e + p.pitch,
      p.headTurn - p.twist,
      p.tilt,
      'YXZ',
    )
    face.userData.expression(time + 0.7, 1, 3 - 3 * e, p.mood, p.beat)
    if (p.active && e > 0.001) {
      // Interpolate from the live grip so the other hand can keep the
      // mallet grounded throughout a heckle.
      const arm = arms[id ? 0 : 1]
      const start = arm.palm.position
        .clone()
        .applyQuaternion(hands.quaternion)
        .add(hands.position)
      const rotation = arm.palm.quaternion.clone().premultiply(hands.quaternion)
      gesture(arm, body, id ? -1 : 1, p, line)
      const mix = T.MathUtils.smoothstep(e, 0, 0.65)
      arm.palm.position.lerp(start, 1 - mix)
      arm.palm.quaternion.slerp(rotation, 1 - mix)
    }
  }
  update()
}
