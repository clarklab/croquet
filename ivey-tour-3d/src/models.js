import { head, shirt, sleeve, trousers } from './tom.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const V = (...args) => new T.Vector3(...args)
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
const materials = new Map()
export function material(color) {
  if (color.isMaterial) return color
  if (!materials.has(color))
    materials.set(
      color,
      new T.MeshLambertMaterial({ color, flatShading: false }),
    )
  return materials.get(color)
}
export function mesh(parent, geo, color, x = 0, y = 0, z = 0) {
  let m = new T.Mesh(geo, material(color))
  parent.add(m)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  return m
}
const cube = new T.BoxGeometry(),
  poly = new T.SphereGeometry(1, 16, 12)
export function box(g, c, x, y, z, w, h, d) {
  let m = mesh(g, cube, c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
export function blob(g, c, x, y, z, w, h = w, d = w) {
  const m = mesh(g, poly, c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
export function rod(g, c, a, b, r, s = r, n = 16) {
  const v = b.clone().sub(a)
  const m = mesh(g, new T.CylinderGeometry(s, r, v.length(), n), c)
  m.position.copy(a).lerp(b, 0.5)
  m.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize())
  return m
}
export function rng(seed) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
export function texture(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), rng(23587))
  const tex = new T.CanvasTexture(c)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.colorSpace = T.SRGBColorSpace
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  return tex
}
export function grain(c, amount = 0.16, wood = false) {
  const map = texture(256, 256, (ctx, r) => {
    ctx.scale(4, 4)
    ctx.fillStyle = c
    ctx.fillRect(0, 0, 64, 64)
    for (let i = 0; i < 3500; i++) {
      ctx.fillStyle = r() < 0.5 ? 'black' : 'white'
      ctx.globalAlpha = r() * amount
      ctx.fillRect(
        Math.floor(r() * 64),
        Math.floor(r() * 64),
        1,
        wood ? Math.ceil(r() * 23) : 1,
      )
    }
  })
  return new T.MeshPhongMaterial({
    map,
    shininess: wood ? 47 : 4,
    specular: wood ? 0x886644 : 0x090909,
  })
}
// Bake static meshes into shared vertex-coloured draw calls.
export function batch(root) {
  const groups = new Map()
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  root.traverse((m) => {
    if (!m.isMesh) return
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
    g.applyMatrix4(inverse.clone().multiply(m.matrixWorld))
    let mat = m.material
    if (!mat.map) {
      const colors = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < colors.length; i += 3) mat.color.toArray(colors, i)
      g.setAttribute('color', new T.BufferAttribute(colors, 3))
      mat = 'colors'
    }
    if (!groups.has(mat)) groups.set(mat, [])
    groups.get(mat).push(g)
  })
  root.clear()
  for (const [key, list] of groups) {
    const m =
      key === 'colors'
        ? new T.MeshLambertMaterial({ vertexColors: true, flatShading: false })
        : key
    mesh(root, mergeGeometries(list), m)
    list.forEach((g) => g.dispose())
  }
}
const cream = '#fff5db',
  skin = '#e9a381',
  dark = '#261924',
  gold = '#ffbd38',
  green = '#084838'

function mallet(parent, champion) {
  const wood = grain('#ad5924', 0.134, true)
  const g = group(parent)
  rod(g, wood, V(0, -0.9, 0), V(0, 0.088, 0), 0.021, 0.018, 10)
  rod(g, dark, V(0, -0.18, 0), V(0, 0.09, 0), 0.023, 0.023)
  const a = V(0, -0.9, -0.196),
    b = V(0, -0.9, 0.196)
  rod(g, champion ? '#ffb91d' : wood, a, b, 0.079, 0.079, 48)
  for (const i of [-1, 1]) {
    const end = (c, z, l, r) =>
      rod(g, c, V(0, -0.9, i * z), V(0, -0.9, i * (z + l)), r, r, 48)
    if (champion) {
      end('#ffd447', 0.011, 0.047, 0.081)
      end('#fff9ba', 0.059, 0.01, 0.081)
    }
    end(champion ? '#115439' : '#c7221b', 0.104, 0.056, 0.081)
    end(gold, 0.097, 0.01, 0.082)
    end(gold, 0.16, 0.01, 0.082)
    end('#ffc475', 0.196, 0.003, 0.073)
  }
  box(g, cream, 0, -0.821, 0, 0.008, 0.003, 0.36)
  batch(g)
  const endGrain = texture(256, 256, (c, r) => {
    c.fillStyle = '#cf8a47'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 115; i++) {
      c.beginPath()
      c.strokeStyle = 'rgba(93,36,0,' + (0.06 + r() * 0.27) + ')'
      c.ellipse(125, 120, 1 + i * 1.5, 1 + i * 1.47, 0.09, 0, Math.PI * 2)
      c.stroke()
    }
  })
  for (const sign of [-1, 1]) {
    const end = mesh(
      g,
      new T.CircleGeometry(0.073, 44),
      new T.MeshPhongMaterial({ map: endGrain, shininess: 29 }),
      0,
      -0.9,
      sign * 0.1995,
    )
    end.rotation.y = sign === 1 ? 0 : Math.PI
  }
  return g
}
export function makeThomas(parent, champion, tex, portrait = false) {
  const pivot = group(parent)
  const body = group(pivot, -0.527, 0, 0.29)
  body.rotation.y = 1.026
  const fixed = group(body)
  for (const i of [-1, 1]) {
    const shoe = group(fixed, 0.2 * i, 0, 0)
    shoe.rotation.y = i * 0.22

    const sole = '#533424'
    blob(shoe, sole, 0, 0.026, 0.057, 0.082, 0.03, 0.168)
    blob(shoe, cream, 0, 0.073, 0.048, 0.082, 0.071, 0.167)
    blob(shoe, cream, 0, 0.056, 0.145, 0.079, 0.042, 0.086)
    for (const x of [-0.071, 0.071]) {
      box(shoe, green, x, 0.059, 0.04, 0.013, 0.026, 0.11).rotation.x = 0.31
      box(shoe, gold, x, 0.044, 0.04, 0.013, 0.006, 0.12).rotation.x = 0.31
    }
    for (let j = 0; j < 4; j++)
      box(
        shoe,
        '#bd956e',
        0,
        0.119 - j * 0.007,
        0.077 + j * 0.016,
        0.073,
        0.006,
        0.005,
      )
  }
  trousers(body, tex.trousers)
  const waist = group(body, 0, 0.947, 0)
  const torso = group(waist, 0, -0.947, 0)
  const neck = new T.CylinderGeometry(0.066, 0.095, 0.211, 48, 28)
  const colors = []
  for (let j = 0; j < neck.attributes.position.count; j++) {
    const y = neck.attributes.position.getY(j),
      x = neck.attributes.position.getX(j)
    const c = new T.Color('#dc906e').multiplyScalar(
      0.56 +
        0.36 * Math.cos((y + 0.034) * 42) +
        0.14 * Math.sin(x * 73) +
        0.05 * Math.sin(116 * x - 28 * y),
    )
    colors.push(c.r, c.g, c.b)
  }
  neck.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  batch(fixed)
  const skinNoise = texture(256, 128, (ctx, random) => {
    ctx.fillStyle = '#fff6ec'
    ctx.fillRect(0, 0, 256, 128)
    for (let i = 0; i < 28000; i++) {
      ctx.fillStyle = 'rgba(84,32,16,' + random() * 0.065 + ')'
      ctx.fillRect(random() * 256, random() * 128, 1, 1 + random())
    }
  })
  const throat = mesh(
    torso,
    neck,
    new T.MeshLambertMaterial({ map: skinNoise, vertexColors: true }),
    0,
    1.51,
    0.132,
  )
  throat.rotation.x = 0.18
  shirt(torso, tex.polo)
  const face = head(torso, tex.face, parent.userData?.reflections)
  face.rotation.y = -0.105
  const hands = group(pivot, 0, 0.992, 0.32)
  const hammer = mallet(hands, champion)
  hammer.children.forEach((m) => {
    if (m.material.map) {
      m.material.envMap = parent.userData.reflections
      m.material.combine = T.AddOperation
      m.material.reflectivity = 0.105
    }
  })
  const arms = [-1, 1].map((i) => {
    const shoulder = V()
    const upper = sleeve(pivot, tex.polo)
    const elbow = blob(pivot, skin, 0, 0, 0, 0.057)
    const lower = group(pivot)
    const arm = new T.LatheGeometry(
      [
        [-0.52, 0.035],
        [-0.462, 0.039],
        [-0.376, 0.036],
        [-0.14, 0.046],
        [0.08, 0.056],
        [0.24, 0.061],
        [0.32, 0.062],
        [0.49, 0.053],
      ].map(([y, x]) => new T.Vector2(x, y)),
      32,
    )
    const colors = []
    for (let j = 0; j < arm.attributes.position.count; j++) {
      const y = arm.attributes.position.getY(j),
        x = arm.attributes.position.getX(j)
      const c = new T.Color('#e49c78').multiplyScalar(
        0.88 + 0.12 * Math.cos((y + 0.05) * 7) + 0.07 * Math.sin(x * 129),
      )
      colors.push(c.r, c.g, c.b)
    }
    arm.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    mesh(
      lower,
      arm,
      new T.MeshPhongMaterial({
        vertexColors: true,
        specular: 0x1e1210,
        shininess: 14,
      }),
    )
    const hand = blob(
      hands,
      skin,
      -0.006,
      -0.06 + i * 0.052,
      0,
      0.051,
      0.052,
      0.046,
    )
    for (let n = 0; n < 4; n++)
      blob(
        hands,
        '#eaa26e',
        0.021,
        hand.position.y + 0.033 - 0.021 * n,
        0.014,
        0.032,
        0.014,
        0.036,
      )
    blob(
      hands,
      '#f3b07e',
      -0.008,
      hand.position.y + 0.012,
      0.04,
      0.036,
      0.019,
      0.017,
    ).rotation.z = -0.72
    function fit(m, from, to) {
      const d = to.clone().sub(from)
      m.position.copy(from).lerp(to, 0.5)
      m.scale.y = d.length()
      m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize())
    }
    return () => {
      shoulder
        .set(i * 0.21, 1.376 - 0.947, 0.077)
        .applyQuaternion(waist.quaternion)
        .add(waist.position)
        .applyQuaternion(body.quaternion)
        .add(body.position)
      const grip = hand.position
        .clone()
        .applyQuaternion(hands.quaternion)
        .add(hands.position)
      const joint = elbow.position.copy(shoulder).lerp(grip, 0.51)
      joint.x += portrait ? i * 0.091 : -0.086
      joint.y -= 0.095
      joint.z -= portrait ? 0.105 : i * 0.054
      fit(upper, joint, shoulder)

      fit(lower, grip, joint)
    }
  })
  if (portrait) {
    // Rest the mallet across the shoulder, with the grip in both hands.
    body.position.set(0, 0, 0)
    body.rotation.y = 0
    hammer.rotation.y = -0.53
    hammer.scale.z = 0.89
    return (t) => {
      const breath = Math.sin(t * 1.62)
      const turn = Math.sin(t * 0.78)
      const glance = Math.sin(t * 1.34 + 1.2)
      waist.rotation.set(-0.012 * breath, -0.29 + 0.035 * turn, 0.014 * turn)
      waist.position.y = 0.947 + breath * 0.005
      face.rotation.set(
        -0.035 + 0.035 * glance,
        0.418 + 0.079 * turn,
        0.021 * glance,
      )
      hands.position.set(-0.11 + turn * 0.009, 0.955 + breath * 0.005, 0.48)
      hands.rotation.set(2.42, 0, -0.267 + turn * 0.017)
      arms.forEach((update) => update())
    }
  }
  return (ball, angle, swing, visible, t, intro = 0) => {
    pivot.visible = visible
    if (!visible) return
    pivot.position.set(ball.x, 0, ball.z)
    pivot.rotation.y = -angle
    hands.rotation.x = -swing
    const address = 1 - intro
    waist.rotation.order = 'YXZ'
    waist.rotation.x =
      address * (0.153 + 0.024 * Math.sin(t * 2.44) + swing * 0.072)
    waist.rotation.y = address * (0.123 - 0.27 * swing)
    waist.rotation.z = address * (-0.04 - 0.18 * swing)
    arms.forEach((update) => update())
    face.rotation.y =
      -0.105 +
      0.041 * Math.sin(t * 1.27) +
      address * (0.312 + 0.43 * swing + Math.max(-swing, 0) * 1.91)
    face.rotation.x =
      0.416 -
      0.506 * intro +
      Math.sin(t * 2) * 0.018 +
      Math.max(swing, 0) * 0.09 -
      Math.max(-swing, 0) * 0.65
    // Pivot around the base of the skull while sighting the ball.
    const tilt = face.rotation.x + 0.09
    face.position.z = 0.145 + 0.137 * Math.sin(tilt)
    face.position.y = 1.658 - 0.1 * (1 - Math.cos(tilt))
    throat.position.z = 0.132 - 0.022 * address
    throat.rotation.x = 0.18 + 0.14 * address
  }
}
