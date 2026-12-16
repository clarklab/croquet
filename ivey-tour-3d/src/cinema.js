import { Euler, MathUtils, Vector3 } from 'three'

// Stage directions in body space. The IK rig keeps the feet planted and the
// shoulders, elbows and wrists connected through the argument.
function actor(rig, id, shot, reduced) {
  const { pivot, body, waist, face, throat, stance, arms, hammer, update } = rig
  const { elapsed: t, speaker, mouth, action, age } = shot
  const blue = id === 1,
    side = blue ? -1 : 1
  const speaking = speaker === id
  const voice = speaking ? mouth : 0
  const beat = reduced ? 0 : Math.sin(t * (blue ? 7.3 : 4.4))
  const ease = (a, b) => MathUtils.smootherstep(age, a, b)
  const slap = action === 'slap'
  const duel = slap || action === 'windup' || action === 'challenge'
  const recoil =
    action === 'recoil' || action === 'sulk' || action === 'inspect'
  const clash = action === 'clash'
  const guard = action === 'square' || clash
  const handshake = action === 'offer' || action === 'snub'
  const snub = action === 'snub'
  const impact = clash ? ease(0, 0.16) - ease(0.21, 0.42) : 0
  const pain = blue ? (recoil ? 1 : clash || slap ? ease(0.16, 0.49) : 0) : 0
  const jerk =
    slap && blue
      ? ease(0.12, 0.27) - ease(0.28, 0.64)
      : blue && action === 'flinch'
        ? ease(0, 0.13) - ease(0.2, 0.55)
        : 0
  const extension = handshake
    ? snub
      ? blue
        ? 1 - ease(0.45, 1)
        : 1 - ease(0, 0.22)
      : blue
        ? 0.25
        : 1
    : 0
  const breath = Math.sin(t * (blue ? 2.8 : 1.85) + id)
  const forward =
    (speaking ? 0.065 : 0.018) +
    0.018 * breath +
    0.12 * extension +
    0.13 * pain -
    0.16 * jerk
  const yaw = side * (duel ? 1.33 : handshake ? 1.2 : 0.91)
  pivot.visible = true
  hammer.visible = false
  pivot.rotation.y = yaw - body.rotation.y
  pivot.position.copy(body.position).applyQuaternion(pivot.quaternion).negate()
  pivot.position.x -= side * 0.57
  waist.position.set(
    0.018 * breath,
    0.955 + 0.006 * breath - 0.025 * pain,
    0.026 * extension,
  )
  waist.rotation.set(
    forward,
    side * (0.055 + 0.03 * beat),
    side * (0.022 * breath + 0.06 * pain),
    'YXZ',
  )
  stance(0.23 * breath, forward, side * 0.04)
  face.position.set(0, 1.65, 0.148)
  const look =
    side *
    ((duel ? 0.05 : handshake ? 0.13 : 0.38) - 0.28 * pain + 0.042 * beat)
  face.rotation.set(
    (blue ? 0.044 : -0.032) +
      voice * 0.072 +
      0.16 * pain +
      (duel ? 0.25 : 0) -
      jerk * 0.16 +
      0.032 * beat,
    look,
    side * (blue ? 0.085 : -0.045) + 0.035 * breath + 0.15 * pain,
    'YXZ',
  )
  throat.rotation.x = face.rotation.x * 0.37
  face.userData.expression(
    t + id * 1.2,
    side * 4,
    pain * 6,
    blue ? (pain ? -1 : speaking ? -0.49 : -0.23) : speaking ? 0.58 : 0.25,
  )
  face.userData.speak(voice)
  for (const [index, arm] of arms.entries()) {
    const hand = index ? 1 : -1
    let x = hand * 0.285,
      y = 0.899 + breath * 0.012,
      z = 0.135
    let curl = -1.1
    if (duel && hand === -side) {
      // Both palms converge on a common world-space mark, then separate.
      const rise =
        action === 'windup'
          ? ease(Math.max(0, shot.duration - 0.45), shot.duration)
          : slap
            ? 1 - ease(0, 0.14)
            : 0
      const pull = slap ? ease(0.16, 0.48) : 0
      const reach = action === 'challenge' ? ease(0, 0.54) : 1
      const height = blue
        ? 1.145 - 0.18 * jerk + 0.13 * pull
        : 1.32 + 0.19 * rise - 0.109 * (slap ? 1 - pull : 0) - 0.21 * pull
      const target = new Vector3(
        -side * (0.046 + 0.285 * pull + 0.22 * (1 - reach)),
        height,
        0.17,
      )
      target
        .sub(pivot.position)
        .applyQuaternion(pivot.quaternion.clone().invert())
      arm.release(
        target,
        new Euler(1.57, body.rotation.y - yaw + (blue ? Math.PI : 0), 0, 'YXZ'),
        true,
      )
      continue
    }
    if (blue && guard) {
      const fold = action === 'square' && shot.index === 2 ? ease(0, 0.39) : 1
      x = hand * (0.27 - 0.115 * fold - 0.105 * impact)
      y += 0.5 * fold + 0.042 * hand + 0.041 * beat
      z += 0.196 * fold + 0.083 * impact
      curl = 0.36
    } else if (blue && recoil) {
      x = hand * 0.052
      y = 1.3 + hand * 0.034 + beat * 0.008
      z = 0.32
      curl = 0.18
    } else if (handshake && index === 0) {
      x = -0.19 + 0.16 * extension
      y = 1.03 + 0.048 * extension + 0.045 * breath
      z = 0.18 + 0.4 * extension
      curl = 0
      if (snub && !blue) {
        const toss = ease(0.07, 0.39)
        x -= toss * 0.085
        y += 0.61 * toss
        z += 0.035 * toss
      }
    } else if (!duel && speaking && hand === side) {
      const point = action === 'indicate'
      y += point ? 0.48 : 0.24 + 0.075 * beat + 0.08 * voice
      x += hand * (point ? 0.23 : 0.05)
      z += point ? 0.26 : 0.2 + voice * 0.051
      curl = 0.21
    }
    const local = new Vector3(x, y, z)
      .applyQuaternion(body.quaternion)
      .add(body.position)
    const open =
      (handshake && index === 0) ||
      (!duel && !guard && !recoil && speaking && hand === side)
    arm.release(
      local,
      open
        ? new Euler(-0.38, body.rotation.y - 1.37, 0.18, 'YXZ')
        : new Euler(curl, body.rotation.y + hand * 0.17, hand * 0.7, 'YXZ'),
      open,
    )
  }
  update()
}

export function stage(players, shot, camera, reduced) {
  players.forEach((pose, i) => actor(pose.rig, i, shot, reduced))
  const { speaker, action, age, index } = shot
  const aspect = camera.aspect,
    side = speaker ? 1 : -1
  const wide =
    index === 0 ||
    (!!action &&
      action !== 'inspect' &&
      action !== 'sulk' &&
      !(action === 'square' && speaker === 0))
  const drift = reduced ? 0 : Math.min(1, age / 3)
  if (action === 'windup' || (action === 'slap' && age < 0.56)) {
    const distance = Math.max(1.47, 0.89 / aspect)
    camera.position.set(-0.06, 1.61, distance + 0.18)
    camera.lookAt(0, 1.33, 0.17)
    camera.fov = 41
  } else if (wide) {
    const height = action ? 1.18 : 1.25
    const range = Math.max(1.72, 1.088 / aspect)
    camera.position.set(
      -0.22 + 0.26 * drift,
      1.43 + 0.075 * drift,
      range * 2.06 - 0.08 * drift,
    )
    camera.lookAt(0, height, 0.1)
    camera.fov = 49
    if (action === 'clash' && !reduced) {
      const kick = Math.max(0, 1 - 6 * Math.abs(age - 0.17))
      camera.rotation.z = 0.024 * kick
      camera.fov -= kick * 4
    }
  } else {
    const d = Math.max(1.25, 0.69 / aspect) - 0.076 * drift
    camera.position.set(
      side * (0.39 - d * 0.55),
      1.55 + drift * 0.055,
      0.17 + d * 0.835,
    )
    camera.lookAt(side * 0.36, 1.544, 0.16)
    camera.fov = 38
  }
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
export function resetCast(players) {
  for (const { rig } of players) {
    rig.hammer.visible = true
    rig.arms.forEach((arm) => arm.hold())
    rig.face.userData.speak(0)
  }
}
