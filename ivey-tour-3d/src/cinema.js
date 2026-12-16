import { Euler, MathUtils, Vector3 } from 'three'

import { performancePose, gesture } from './performance.js'

// Stage directions in body space. The IK rig keeps the feet planted and the
// shoulders, elbows and wrists connected through the argument.
function actor(rig, id, shot, reduced) {
  const { pivot, body, waist, face, throat, stance, arms, hammer, update } = rig
  const { elapsed: t, speaker, mouth, action, age } = shot
  const blue = id === 1,
    side = blue ? -1 : 1
  const speaking = speaker === id
  const voice = speaking ? mouth : 0
  const p = performancePose(shot, id, reduced)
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
  const conversational = !duel && !guard && !recoil && !handshake
  const accent = conversational ? 1 : 0.32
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
  const breath = reduced ? 0 : Math.sin(t * (blue ? 2.8 : 1.85) + id)
  const forward =
    (speaking ? 0.065 : 0.018) +
    0.018 * breath +
    0.12 * extension +
    0.13 * pain -
    0.16 * jerk +
    p.lean * accent
  const yaw = side * (duel ? 1.33 : handshake ? 1.2 : 0.91)
  pivot.visible = true
  hammer.visible = false
  pivot.rotation.y = yaw - body.rotation.y
  pivot.position.copy(body.position).applyQuaternion(pivot.quaternion).negate()
  pivot.position.x += Math.sin(yaw) * p.stride - side * 0.57
  pivot.position.z += Math.cos(yaw) * p.stride
  waist.position.set(
    0.018 * breath + p.shift * accent,
    0.946 + 0.006 * breath - 0.025 * pain + p.lift * accent * 0.4,
    0.026 * extension,
  )
  waist.rotation.set(
    forward,
    side * (0.055 + 0.03 * beat) + p.twist * accent,
    side * (0.022 * breath + 0.06 * pain),
    'YXZ',
  )
  stance(
    0.23 * breath + p.shift * 8,
    forward,
    side * 0.04 + p.twist * 0.3,
    p.steps,
  )
  face.position.set(0, 1.65, 0.148)
  const look =
    side *
    ((duel ? 0.05 : handshake ? 0.13 : 0.38) - 0.28 * pain + 0.042 * beat)
  face.rotation.set(
    (blue ? 0.044 : -0.032) +
      voice * 0.037 +
      p.pitch * accent +
      0.16 * pain +
      (duel ? 0.25 : 0) -
      jerk * 0.16 +
      0.032 * beat,
    look + (p.headTurn - p.twist * 0.65) * accent,
    side * (blue ? 0.055 : -0.045) +
      0.035 * breath +
      0.15 * pain +
      p.tilt * accent,
    'YXZ',
  )
  throat.rotation.x = face.rotation.x * 0.37
  face.userData.expression(
    t + id * 1.2,
    side * 4,
    pain * 6,
    pain ? -1 : p.mood,
    p.beat,
  )
  face.userData.speak(voice, speaking ? shot.rounded : 0)
  for (const [index, arm] of arms.entries()) {
    const hand = index ? 1 : -1
    if (
      conversational ||
      (!blue && (guard || recoil)) ||
      (handshake && index !== 0)
    ) {
      gesture(arm, body, hand, p, shot)
      continue
    }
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
    }
    const local = new Vector3(x, y, z)
      .applyQuaternion(body.quaternion)
      .add(body.position)
    const open = handshake && index === 0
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
    (index === 0 && !shot.taunt) ||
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
    const height = 1.09
    const range = Math.max(1.45, 1.14 / aspect)
    camera.position.set(
      -0.22 + 0.26 * drift,
      1.43 + 0.075 * drift,
      range * 2.06 - 0.16 * drift,
    )
    camera.lookAt(0, height, 0.1)
    camera.fov = 49
    if (action === 'clash' && !reduced) {
      const kick = Math.max(0, 1 - 6 * Math.abs(age - 0.17))
      camera.rotation.z = 0.024 * kick
      camera.fov -= kick * 4
    }
  } else {
    // Reverse angles keep eye lines consistent. Frame the hands for the
    // setup, then cut closer to the face for a dry punchline.
    const medium =
      shot.taunt ||
      index === 1 ||
      ['whining', 'boastful', 'surprised', 'delighted', 'excited'].includes(
        shot.delivery,
      )
    const d =
      Math.max(medium ? 1.55 : 1.24, (medium ? 0.99 : 0.706) / aspect) -
      0.14 * drift
    const angle = 0.71 - 0.135 * drift
    camera.position.set(
      side * (0.36 - d * Math.sin(angle)),
      1.48 + drift * 0.105,
      0.17 + d * Math.cos(angle),
    )
    // Follow the head through a lean without losing the look space in
    // front of the speaker or allowing the cap to leave a phone frame.
    const head = players[speaker].rig.face.getWorldPosition(new Vector3())
    camera.lookAt(
      0.35 * side * 0.36 + 0.65 * head.x - side * 0.102,
      medium ? 1.457 : 1.548,
      0.155,
    )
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
