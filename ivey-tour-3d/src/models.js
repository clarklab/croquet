import { head, shirt, sleeve, trousers } from './tom.js'
import * as T from 'three'
import { R } from './physics.js'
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
      g.deleteAttribute('uv')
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
  green = '#084838',
  gold = '#ffbd38'
// Turned ash. Long fine fibres run parallel to the handle and the barrel.
function ash() {
  const map = texture(512, 512, (c, r) => {
    c.fillStyle = '#a35327'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 1400; i++) {
      const x = r() * 542 - 15,
        y = r() * 512
      const k = 0.024 + 0.12 * r()
      c.strokeStyle =
        r() < 0.54 ? 'rgba(255,203,120,' + k + ')' : 'rgba(49,9,4,' + k + ')'
      c.lineWidth = 0.3 + r() ** 4 * 4
      c.beginPath()
      c.moveTo(x, y - 380)
      c.bezierCurveTo(x + 14, y - 200, x - 18, y + 160, x + 8, y + 398)
      c.stroke()
    }
    // A small inlaid sight line along the top of the barrel.
    c.fillStyle = '#ffe9ba'
    c.fillRect(253, 0, 6, 512)
  })
  return new T.MeshPhongMaterial({ map, shininess: 38, specular: 0x705345 })
}

function mallet(parent, champion) {
  const wood = ash()
  const g = group(parent)
  const brass = '#eabe73',
    leather = '#281815'
  rod(g, wood, V(0, -0.86, 0), V(0, -0.16, 0), 0.02, 0.016, 24)
  rod(g, leather, V(0, -0.175, 0), V(0, 0.068, 0), 0.021, 0.022)
  for (let i = 0; i < 16; i++) {
    const y = -0.17 + i * 0.015
    rod(g, '#473029', V(0, y, 0), V(0, y + 0.002, 0), 0.0216 + i * 0.000065)
  }
  for (const y of [-0.176, 0.062])
    rod(g, brass, V(0, y, 0), V(0, y + 0.006, 0), 0.023)
  rod(g, leather, V(0, 0.067, 0), V(0, 0.076, 0), 0.025, 0.023)
  rod(g, brass, V(0, -0.83, 0), V(0, -0.801, 0), 0.03, 0.021)
  rod(g, leather, V(0, -0.808, 0), V(0, -0.805, 0), 0.023)
  const barrel = mesh(
    g,
    new T.CylinderGeometry(0.079, 0.079, 0.392, 48),
    champion ? gold : wood,
    0,
    -0.9,
    0,
  )
  barrel.rotation.x = Math.PI / 2
  for (const side of [-1, 1]) {
    const ring = (color, z, l, r, r2 = r) =>
      rod(g, color, V(0, -0.9, side * z), V(0, -0.9, side * (z + l)), r, r2, 40)
    ring(brass, 0.101, 0.005, 0.08)
    ring(champion ? green : '#a6121a', 0.106, 0.044, 0.08)
    ring(brass, 0.15, 0.005, 0.08)
    ring(brass, 0.16, 0.002, 0.0795)
    ring(leather, 0.18, 0.005, 0.0795)
    ring(brass, 0.185, 0.012, 0.08, 0.078)
    ring(leather, 0.197, 0.002, 0.078, 0.075)
  }
  batch(g)
  const endGrain = texture(256, 256, (c, r) => {
    const finish = c.createRadialGradient(126, 110, 16, 128, 128, 140)
    finish.addColorStop(0, '#d49359')
    finish.addColorStop(1, '#85411f')
    c.fillStyle = finish
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 122; i++) {
      c.beginPath()
      c.strokeStyle = 'rgba(84,28,4,' + (0.05 + r() * 0.26) + ')'
      c.ellipse(156, 94, 1 + i * 1.66, 1 + i * 1.6, 0.09, 0, Math.PI * 2)
      c.stroke()
    }
    for (const radius of [104, 111]) {
      c.strokeStyle = '#542310'
      c.lineWidth = radius === 104 ? 3 : 1.5
      c.beginPath()
      c.arc(128, 128, radius, 0, 2 * Math.PI)
      c.stroke()
    }
    c.fillStyle = '#612713'
    c.font = 'italic bold 94px Georgia, serif'
    c.textAlign = 'center'
    c.fillText('TI', 126, 159)
  })
  const finish = new T.MeshPhongMaterial({ map: endGrain, shininess: 28 })
  for (const sign of [-1, 1]) {
    const end = mesh(
      g,
      new T.CircleGeometry(0.075, 44),
      finish,
      0,
      -0.9,
      sign * 0.1995,
    )
    end.rotation.y = sign === 1 ? 0 : Math.PI
  }
  return g
}

// A suede court shoe with a flat outsole, raised quarter, stitched toe,
// inset green trim, tongue and crossed laces following the instep.
function courtShoe(parent, side) {
  const shoe = group(parent, 0.2 * side, 0, 0)
  shoe.rotation.y = 0.22 * side
  // Cross sections from the heel through the widest part to the toe.
  const lasts = [
    [-0.104, 0.001, 0.084],
    [-0.1, 0.033, 0.105],
    [-0.084, 0.053, 0.126],
    [-0.046, 0.063, 0.138],
    [0, 0.064, 0.141],
    [0.042, 0.064, 0.134],
    [0.068, 0.067, 0.12],
    [0.095, 0.072, 0.105],
    [0.12, 0.075, 0.084],
    [0.145, 0.074, 0.076],
    [0.17, 0.067, 0.071],
    [0.19, 0.055, 0.066],
    [0.206, 0.039, 0.058],
    [0.214, 0.021, 0.05],
    [0.217, 0.001, 0.04],
  ]
  function panel(color, from, to, section) {
    const points = [],
      indices = []
    for (let j = from; j <= to; j++) {
      const [z, w, h] = lasts[j]
      for (let k = 0; k <= 16; k++) {
        points.push(...section(z, w, h, k / 16))
        if (j === from || k === 0) continue
        const i = points.length / 3 - 1
        indices.push(i - 18, i - 1, i, i - 18, i, i - 17)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    mesh(shoe, g, color)
  }
  for (const [color, base, top, extra] of [
    ['#463326', 0, 0.015, 0.002],
    ['#cda678', 0.015, 0.021, 0.004],
    ['#eee1c7', 0.021, 0.036, 0.003],
  ]) {
    panel(color, 0, lasts.length - 1, (z, w, h, t) => [
      (w + extra) * Math.sin((t - 0.5) * Math.PI * 2),
      base +
        (top - base) *
          Math.max(0, Math.min(1, 0.5 - 2 * Math.cos(2 * Math.PI * t))),
      z,
    ])
  }
  const surface = (z, w, h, t) => {
    const a = Math.PI * (t - 0.5)
    return [w * Math.sin(a), 0.029 + (h - 0.029) * Math.cos(a) ** 0.7, z]
  }
  panel('#f6edda', 0, 9, surface)
  panel('#e6d8bb', 9, lasts.length - 1, surface)
  for (const sign of [-1, 1]) {
    panel(green, 1, 7, (z, w, h, t) => {
      const y =
        0.04 + (0.032 * (0.095 - z)) / 0.2 + 0.012 * (sign > 0 ? 1 - t : t)
      return [
        sign *
          (w + 0.001) *
          Math.sqrt(1 - ((y - 0.029) / (h - 0.029)) ** (2 / 0.7)),
        y,
        z,
      ]
    })
    for (let j = 5; j <= 8; j++) {
      const [z, w, h] = lasts[j]
      const [z1, w1, h1] = lasts[j + 1]
      const point = (x, w, h, side) => V(...surface(x, w, h, 0.5 + 0.11 * side))
      const a = point(z, w, h, sign)
      rod(
        shoe,
        '#a87b45',
        a.clone().add(V(0, -0.002, 0)),
        a.clone().add(V(0, 0.002, 0)),
        0.006,
        0.006,
        10,
      )
      const b = point(z1, w1, h1, -sign)
      const m = V(0, (h + h1) / 2 + 0.004, (z + z1) / 2)
      rod(shoe, cream, a, m, 0.003, 0.003, 7)
      rod(shoe, cream, m, b, 0.003, 0.003, 7)
    }
  }
}
// Both hands close around the same shaft. Thumb pads sit across the
// index fingers and the wrists follow the grip instead of its centre.
function grip(hands, side, portrait) {
  const palm = group(hands, 0, -0.037 + side * 0.046, 0)
  const flip = portrait ? -side : side
  if (portrait) palm.rotation.y = -side * 0.83
  const skin = '#d79370'
  const heel = blob(palm, skin, -0.036, 0, -0.008 * flip, 0.032, 0.044, 0.038)
  heel.rotation.y = flip * 0.34
  blob(palm, '#d48c6a', -0.012, -0.002, -0.033 * flip, 0.035, 0.04, 0.018)
  for (let i = 0; i < 4; i++) {
    const y = 0.03 - i * 0.02,
      r = 0.0117 - 0.00065 * i
    const path = new T.CatmullRomCurve3([
      V(-0.031, y, -0.026 * flip),
      V(0.005, y, -0.035 * flip),
      V(0.03, y, -0.016 * flip),
      V(0.032, y - 0.001, 0.009 * flip),
      V(0.012, y - 0.004, 0.031 * flip),
      V(-0.009 + 0.004 * i, y - 0.005, 0.028 * flip),
    ])
    mesh(
      palm,
      new T.TubeGeometry(path, 10, r, 7, false),
      i % 2 ? '#df9774' : '#e7a27d',
    )
    const end = path.getPoint(1)
    blob(palm, skin, end.x, end.y, end.z, r)
  }
  mesh(
    palm,
    new T.TubeGeometry(
      new T.CatmullRomCurve3([
        V(-0.043, 0.015, 0.005 * flip),
        V(-0.017, 0.036, 0.024 * flip),
        V(0.015, 0.031, 0.031 * flip),
        V(0.034, 0.009, 0.019 * flip),
      ]),
      9,
      0.0135,
      8,
      false,
    ),
    '#e29b76',
  )
  blob(palm, '#e8ab88', 0.033, 0.009, 0.019 * flip, 0.013, 0.014, 0.013)
  const wrist = V(-0.049, 0, -0.008 * flip)
    .applyQuaternion(palm.quaternion)
    .add(palm.position)
  batch(palm)
  return wrist
}

// A continuous skin from the hand to inside the cuff. The rings turn
// smoothly through the hinge and keep a rounded elbow at full backswing.
function forearm(parent, skin) {
  const shape = [
    [-0.046, 0.022],
    [0, 0.031],
    [0.11, 0.034],
    [0.26, 0.038],
    [0.54, 0.052],
    [0.72, 0.059],
    [0.82, 0.059],
    [0.91, 0.057],
    [1, 0.056],
    [1.09, 0.057],
    [1.18, 0.059],
    [1.32, 0.065],
  ]
  const geo = new T.BufferGeometry()
  const sides = 18
  const pos = new T.BufferAttribute(
    new Float32Array(shape.length * sides * 3),
    3,
  ).setUsage(T.DynamicDrawUsage)
  const indices = [],
    colors = [],
    uv = []
  const circle = Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2
    return [Math.cos(a), Math.sin(a)]
  })
  shape.forEach(([t], j) => {
    for (let i = 0; i < sides; i++) {
      const k = j * sides + i,
        next = j * sides + ((i + 1) % sides)
      if (j > 0) indices.push(k - sides, next - sides, k, next - sides, next, k)
      const c = new T.Color('#dd9675').multiplyScalar(
        0.99 +
          0.034 * Math.sin(i * 2.1 + j * 3.1) -
          0.06 * Math.cos(t * 13) -
          0.31 * T.MathUtils.smoothstep(t, 1, 1.21),
      )
      colors.push(c.r, c.g, c.b)
      uv.push(i / sides, t)
    }
  })
  geo.setAttribute('position', pos)
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.setAttribute(
    'normal',
    new T.BufferAttribute(new Float32Array(pos.array.length), 3).setUsage(
      T.DynamicDrawUsage,
    ),
  )
  geo.boundingSphere = new T.Sphere(V(0, 1, 0.29), 1)
  mesh(
    parent,
    geo,
    new T.MeshPhongMaterial({
      map: skin,
      vertexColors: true,
      specular: 0x251714,
      shininess: 17,
    }),
  )
  const lower = V(),
    upper = V(),
    axis = V(),
    width = V(),
    depth = V(),
    center = V(),
    point = V()
  return (wrist, elbow, shoulder) => {
    lower.subVectors(elbow, wrist)
    upper.subVectors(shoulder, elbow)
    width.crossVectors(lower, upper).normalize()
    let n = 0
    for (const [t, r] of shape) {
      center.copy(elbow)
      // Round the corner with a quadratic bend and use its tangent for
      // the ring axis, keeping the lower arm clear of the sleeve.
      const blend = T.MathUtils.clamp((t - 0.8) / 0.4, 0, 1)
      if (blend <= 0) center.addScaledVector(lower, t - 1)
      else if (blend >= 1) center.addScaledVector(upper, t - 1)
      else
        center
          .addScaledVector(lower, -0.2 * (1 - blend) ** 2)
          .addScaledVector(upper, 0.2 * blend ** 2)
      axis.lerpVectors(lower, upper, blend).normalize()
      depth.crossVectors(axis, width)
      for (const [u, v] of circle) {
        point
          .copy(center)
          .addScaledVector(width, u * r)
          .addScaledVector(depth, v * r)
        pos.setXYZ(n++, point.x, point.y, point.z)
      }
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }
}
function arm(pivot, body, waist, hands, tex, side, portrait, skin) {
  const wrist = grip(hands, side, portrait)
  const shoulder = V(),
    joint = V(),
    hand = V(),
    axis = V(),
    pole = V()
  const upper = group(pivot)
  sleeve(upper, tex.polo)
  const bend = forearm(pivot, skin)
  const up = V(0, 1, 0),
    direction = V()
  function fit(m, from, to) {
    direction.subVectors(to, from)
    m.position.copy(from).lerp(to, 0.5)
    m.scale.y = direction.length()
    m.quaternion.setFromUnitVectors(up, direction.normalize())
  }
  return () => {
    shoulder
      .set(0.204 * side, 1.395 - 0.947, 0.077)
      .applyQuaternion(waist.quaternion)
      .add(waist.position)
      .applyQuaternion(body.quaternion)
      .add(body.position)
    hand.copy(wrist).applyQuaternion(hands.quaternion).add(hands.position)
    if (portrait) {
      joint.copy(shoulder).lerp(hand, 0.49)
      joint.x += 0.115 * side
      joint.y -= 0.109
      joint.z -= 0.128
    } else {
      // Elbow hinge lies on the intersection of shoulder and wrist spheres.
      // The bend plane follows the torso and keeps the elbows either side.
      axis.subVectors(hand, shoulder)
      const length = axis.length()
      axis.normalize()
      pole
        .set(side * 0.64, -1, -0.31)
        .applyQuaternion(waist.quaternion)
        .applyQuaternion(body.quaternion)
      pole.addScaledVector(axis, -pole.dot(axis)).normalize()
      const reach = Math.max(0.602, length + 0.006),
        a = 0.52 * reach,
        b = reach - a
      const along = (a * a - b * b + length * length) / (2 * length)
      joint
        .copy(shoulder)
        .addScaledVector(axis, along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)))
    }
    fit(upper, joint, shoulder)
    bend(hand, joint, shoulder)
  }
}
export function makeThomas(parent, champion, tex, portrait = false) {
  const pivot = group(parent)
  const body = group(pivot, -0.527, 0, 0.29)
  body.rotation.y = 1.026
  if (!portrait) {
    const fixed = group(body)
    for (const i of [-1, 1]) courtShoe(fixed, i)
    batch(fixed)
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
  const hands = group(pivot)
  const hammer = mallet(hands, champion)
  hammer.children.forEach((m) => {
    if (m.material.map) {
      m.material.envMap = parent.userData.reflections
      m.material.combine = T.AddOperation
      m.material.reflectivity = 0.105
    }
  })
  const arms = [-1, 1].map((side) =>
    arm(pivot, body, waist, hands, tex, side, portrait, skinNoise),
  )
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
    const address = 1 - intro,
      breath = Math.sin(t * 1.96)
    const follow = Math.max(-swing, 0),
      takeaway = Math.max(0, swing)
    // The grip travels with the shoulders while the wrists hinge. At
    // impact the middle of the striking face meets the back of the ball.
    const hinge = 0.69 * swing
    hands.rotation.x = -hinge
    const lift =
      0.019 * (1 - Math.exp(-hinge * hinge * 110)) + 0.047 * swing * swing
    hands.position.set(
      0,
      R + 0.9 + lift,
      R + 0.1995 + 0.9 * (Math.sin(swing) - Math.sin(hinge)),
    )

    waist.rotation.order = 'YXZ'
    waist.rotation.x = address * (0.237 + 0.008 * breath - 0.055 * follow)
    waist.rotation.y = address * (0.248 - 0.34 * swing)
    waist.rotation.z = address * (-0.046 - 0.126 * swing)
    waist.position.y = 0.947 + address * (0.003 * breath - 0.008 * takeaway)
    arms.forEach((update) => update())

    // Keep the eyes down through impact, then look along the shot.
    face.rotation.y =
      -0.105 +
      0.016 * Math.sin(t * 1.27) +
      address * (0.361 + 0.28 * swing + follow * 1.58)
    face.rotation.x =
      -0.09 +
      address * (0.608 + 0.044 * takeaway - 0.69 * follow) +
      0.011 * breath
    const tilt = face.rotation.x + 0.09
    face.position.z = 0.145 + 0.102 * Math.sin(tilt)
    face.position.y = 1.658 - 0.115 * (1 - Math.cos(tilt))
    throat.position.z = 0.132 - 0.018 * address
    throat.rotation.x = 0.18 + 0.16 * address
  }
}
