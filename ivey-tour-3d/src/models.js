import { head, outfit, sleeve } from './tom.js'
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
function courtShoe(parent, side, simple) {
  const shoe = group(parent)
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
  const slices = simple ? 8 : 16
  function panel(color, from, to, section) {
    const points = [],
      indices = []
    for (let j = from; j <= to; j++) {
      const [z, w, h] = lasts[j]
      for (let k = 0; k <= slices; k++) {
        points.push(...section(z, w, h, k / slices))
        if (j === from || k === 0) continue
        const i = points.length / 3 - 1
        indices.push(
          i - slices - 2,
          i - 1,
          i,
          i - slices - 2,
          i,
          i - slices - 1,
        )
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
    if (simple) continue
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
// A closed grip has a broad metacarpal pad, staggered knuckles and an
// opposing thumb. Local -X runs up the arm, +Y points to the thumb.
function grip(hands, side, portrait, skin) {
  const palm = group(
    hands,
    0,
    portrait ? -0.035 + side * 0.043 : -0.043 + side * 0.062,
    0,
  )
  const sign = portrait ? -side : side
  palm.rotation.set(0, -side * (portrait ? 0.825 : 0.58), 0, 'YXZ')
  const verts = [],
    colors = [],
    uv = [],
    indices = [],
    extended = [],
    closed = []
  const base = new T.Color('#dd9675'),
    nail = new T.Color('#edb79c')
  const tone = new T.Color()
  function ring(
    point,
    f,
    t,
    n,
    first,
    light,
    tip = 0,
    reverse = false,
    fist = point,
    open = point,
  ) {
    const i = verts.length / 3
    verts.push(point.x, point.y, point.z)
    closed.push(fist.x, fist.y, fist.z)
    extended.push(open.x, open.y, open.z)
    tone.copy(base).lerp(nail, tip).multiplyScalar(light)
    colors.push(tone.r, tone.g, tone.b)
    uv.push(0.45 * f, 0.74 * t)
    if (!first) {
      const next = (i + 1) % n === 0 ? i + 1 - n : i + 1
      if (reverse) indices.push(i - n, i, next - n, next - n, i, next)
      else indices.push(i - n, next - n, i, next - n, next, i)
    }
  }
  // Coordinates are in millimetres. Match the first ring exactly to the
  // moving wrist. Fullness shifts toward the little finger near the heel.
  const pad = [
    [-73, 0, 0, 28, 23],
    [-67, -1, 0, 30, 24],
    [-58, -2, 0, 34, 26],
    [-50, -2, -1, 37, 28],
    [-42, -1, -4, 39, 29],
    [-35, 0, -10, 40, 28],
    [-28, 0, -21, 41, 20],
    [-19, 0, -28, 41, 15],
    [-8, 1, -32, 40, 13],
    [1, 2, -34, 37, 10],
    [9, 4, -33, 33, 7],
    [12, 3, -31, 28, 0],
  ]
  for (const [row, [x, y, z, ry, rz]] of pad.entries()) {
    for (let i = 0; i < 20; i++) {
      const a = (Math.PI * 2 * i) / 20
      const w = Math.cos(a),
        d = Math.sin(a)
      const t = row / (pad.length - 1)
      const tendon =
        1 +
        0.045 * Math.cos(12 * w + t) * Math.max(0, -d) * Math.sin(t * Math.PI)
      const heel =
        Math.max(0, d) * Math.max(0, w) * Math.exp(-((x + 37) ** 2) / 290)
      const p = V(
        x + 7 * w * t,
        y + ry * w,
        sign * (z + rz * d * tendon + 13 * heel),
      ).multiplyScalar(0.001)
      const clench = T.MathUtils.smoothstep(row, 3, 8)
      const fist = V(
        x - clench * 4,
        y + ry * w,
        sign *
          ((1 - clench) * (z + rz * d * tendon) +
            clench * (-4 + 30 * d * (1 - T.MathUtils.smoothstep(row, 9, 11)))),
      ).multiplyScalar(0.001)
      ring(
        p,
        i / 20,
        t,
        20,
        !row,
        0.974 + 0.056 * tendon - 0.04 * d,
        0,
        sign < 0,
        fist,
      )
    }
  }
  function digit(knots, thumb = false) {
    const path = new T.CatmullRomCurve3(
      knots.map(([x, y, z]) => V(x, y, z * sign).multiplyScalar(0.001)),
    )
    const rate = skin.userData.software ? 1 : 2
    const steps = (knots.length - 1) * rate
    const around = skin.userData.software ? 6 : 10
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        k = Math.floor(j / rate)
      const radius = 0.0005 * (knots[k][3] + knots[Math.ceil(j / rate)][3])
      const center = path.getPoint(t),
        axis = path.getTangent(t)
      const width = V(0, 1, 0).addScaledVector(axis, -axis.y).normalize()
      const depth = V().crossVectors(axis, width)
      const radial = V(center.x, 0, center.z).normalize()
      for (let i = 0; i < around; i++) {
        const a = (i * Math.PI * 2) / around,
          w = Math.cos(a),
          d = Math.sin(a)
        const normal = V().addScaledVector(width, w).addScaledVector(depth, d)
        const outside = normal.dot(radial)
        const nailArea =
          T.MathUtils.smoothstep(outside, 0.6, 0.85) *
          T.MathUtils.smoothstep(t, 0.71, 0.82) *
          (1 - T.MathUtils.smoothstep(t, 0.92, 1))
        const p = center.clone().addScaledVector(normal, radius)
        const crease =
          (1 - 0.39 * w * w) *
          (0.83 + 0.19 * outside) *
          (1 - 0.076 * Math.cos(33 * t) * T.MathUtils.smoothstep(t, 0.22, 0.41))
        // Fold the fingertips back across the heel when the handle is
        // released. The thumb then locks across the first two fingers.
        const fist = p.clone()
        const curl = T.MathUtils.smoothstep(t, 0.11, 0.66)
        fist.x -=
          curl *
          (thumb
            ? 0.017
            : 0.018 + 0.004 * T.MathUtils.smoothstep(t, 0.65, 0.98))
        fist.z -=
          sign *
          curl *
          (thumb ? 0.005 : 0.013 * T.MathUtils.smoothstep(t, 0.47, 0.97))
        if (thumb) fist.y -= curl * 0.012
        // Uncurl from the knuckles with a slight fan. Round the distal
        // ends over the final rings. Keep the ring winding on both hands.
        const fingertip = Math.max(0, (t - 0.84) / 0.16)
        const pad = Math.cos((fingertip * Math.PI) / 2)
        const along = Math.min(1, t / 0.84)
        const reach = along * 0.92 + 0.08 * Math.sin((fingertip * Math.PI) / 2)
        const baseY = knots[0][1] * 0.001
        const openRadius =
          (thumb ? 0.0115 : 0.0102 - Math.abs(baseY) * 0.042) *
          (1 - 0.12 * along) *
          pad
        const open = thumb
          ? V(
              -0.054 + 0.084 * reach - 0.52 * w * openRadius,
              0.011 + 0.05 * reach + 0.86 * w * openRadius,
              sign * (0.004 - 0.018 * reach) + d * openRadius,
            )
          : V(
              -0.018 +
                reach *
                  (0.108 -
                    0.013 * Math.abs(baseY / 0.03) -
                    (baseY < -0.02 ? 0.014 : 0)),
              baseY * (1 + 0.2 * reach) + w * openRadius,
              sign *
                (-0.019 -
                  0.005 * Math.sin(reach * Math.PI) +
                  0.015 * reach ** 3) +
                d * openRadius,
            )
        ring(
          p,
          i / around,
          t,
          around,
          j === 0,
          crease,
          nailArea,
          false,
          fist,
          open,
        )
      }
    }
  }
  const indexStart = verts.length
  let indexEnd
  for (let i = 0; i < 4; i++) {
    const y = [29, 9, -11, -29][i],
      r = [11.8, 12.1, 11.1, 9.25][i]
    const end = [-7, -12, -8, 3][i],
      k = [0, 1, 4, 10][i]
    digit([
      [-19 - k * 0.7, y, -29, r],
      [-1 - k, y + 1, -35, r * 1.13],
      [12 - k * 0.84, y + 2, -33, r * 0.97],
      [24 - k * 0.51, y + 1, -30, r * 1.04],
      [32 - k * 0.32, y - 1, -17, r * 0.95],
      [35 - k * 0.27, y - 3, -3, r * 0.89],
      [33 - k * 0.27, y - 5, 11, r * 0.97],
      [24, y - 6, 22, r * 0.91],
      [14, y - 6, 29, r * 0.8],
      [end + 7, y - 5, 32, r * 0.81],
      [end + 3, y - 5, 32, r * 0.71],
      [end, y - 5, 31, r * 0.38],
      [end - 1, y - 5, 31, 0],
    ])
    if (!i) indexEnd = verts.length
  }
  digit(
    [
      [-56, 1, 7, 16],
      [-42, 12, 15, 22],
      [-31, 23, 25, 20],
      [-19, 32, 32, 16],
      [-5, 35, 39, 13],
      [9, 31, 40, 14],
      [21, 23, 37, 12],
      [29, 14, 32, 11.7],
      [32, 10, 28, 9],
      [33, 8, 26, 6],
      [33, 7, 24, 0],
    ],
    true,
  )
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  mesh(palm, geo, skinMaterial(skin))
  const gripPositions = geo.attributes.position
  const gripNormals = geo.attributes.normal
  const clenchedPositions = new T.Float32BufferAttribute(closed, 3)
  geo.setAttribute('position', clenchedPositions)
  geo.deleteAttribute('normal')
  geo.computeVertexNormals()
  const clenchedNormals = geo.attributes.normal
  const openPositions = new T.Float32BufferAttribute(extended, 3)
  geo.setAttribute('position', openPositions)
  geo.deleteAttribute('normal')
  geo.computeVertexNormals()
  const openNormals = geo.attributes.normal
  const moving = gripPositions.clone()
  const normals = gripNormals.clone()
  let lastFlex, lastPoint
  function clench(raised, open = false, point = 0) {
    const flex = Number(open)
    if (!raised || (point === 0 && (flex === 0 || flex === 1))) {
      geo.setAttribute(
        'position',
        !raised ? gripPositions : flex ? openPositions : clenchedPositions,
      )
      geo.setAttribute(
        'normal',
        !raised ? gripNormals : flex ? openNormals : clenchedNormals,
      )
      return
    }
    if (point !== lastPoint || flex !== lastFlex) {
      for (let i = 0; i < moving.array.length; i++) {
        // First finger follows the palm rings in the hand mesh.
        const f = i >= indexStart && i < indexEnd ? Math.max(point, flex) : flex
        moving.array[i] = T.MathUtils.lerp(
          clenchedPositions.array[i],
          openPositions.array[i],
          f,
        )
        normals.array[i] = T.MathUtils.lerp(
          clenchedNormals.array[i],
          openNormals.array[i],
          f,
        )
      }
      moving.needsUpdate = normals.needsUpdate = true
      lastFlex = flex
      lastPoint = point
    }
    geo.setAttribute('position', moving)
    geo.setAttribute('normal', normals)
  }
  clench(false)
  return { palm, wrist: V(-0.073, 0, 0), clench }
}

function skinMaterial(skin) {
  return new T.MeshPhongMaterial({
    map: skin,
    vertexColors: true,
    specular: 0x251714,
    shininess: 17,
  })
}

// A continuous skin from the hand to inside the cuff. The rings turn
// smoothly through the hinge and keep a rounded elbow at full backswing.
function forearm(parent, skin) {
  const shape = [
    [0, 0.028],
    [0.039, 0.0275],
    [0.12, 0.032],
    [0.25, 0.037],
    [0.4, 0.044],
    [0.54, 0.05],
    [0.72, 0.059],
    [0.82, 0.059],
    [0.91, 0.057],
    [1, 0.056],
    [1.09, 0.057],
    [1.18, 0.059],
    [1.32, 0.065],
  ]
  const geo = new T.BufferGeometry()
  const sides = 20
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
        1.0 +
          0.034 * Math.sin(i * 2.1 + j * 3.1) -
          0.024 * Math.cos(t * 13) -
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
  mesh(parent, geo, skinMaterial(skin))
  const lower = V(),
    upper = V(),
    axis = V(),
    width = V(),
    depth = V(),
    center = V(),
    point = V(),
    tangent = V(),
    local = V(),
    orientation = new T.Quaternion(),
    start = V()
  return (wrist, elbow, shoulder, rotation) => {
    lower.subVectors(elbow, wrist)
    upper.subVectors(shoulder, elbow)
    tangent.set(-1, 0, 0).applyQuaternion(rotation)
    start.copy(tangent).multiplyScalar(lower.length()).sub(lower)
    local.set(0, 1, 0).applyQuaternion(rotation)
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
      // Parallel-transport the wrist section through the elbow. Its oval
      // gradually becomes round and the radius peaks below the joint.
      if (t < 0.34) {
        const w = t / 0.34
        center.addScaledVector(start, t * (1 - w) ** 2)
        axis
          .copy(lower)
          .addScaledVector(start, (1 - w) * (1 - 3 * w))
          .normalize()
      }
      orientation.setFromUnitVectors(tangent, axis)
      width.copy(local).applyQuaternion(orientation)
      depth.crossVectors(axis, width)
      for (const [u, v] of circle) {
        point
          .copy(center)
          .addScaledVector(width, u * r)
          .addScaledVector(
            depth,
            v * r * (1 - (5 / 28) * (1 - T.MathUtils.smoothstep(t, 0, 0.52))),
          )
        pos.setXYZ(n++, point.x, point.y, point.z)
      }
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }
}
function arm(pivot, body, waist, hands, tex, side, portrait, skin) {
  const { palm, wrist, clench } = grip(hands, side, portrait, skin)
  const restPosition = palm.position.clone(),
    restRotation = palm.quaternion.clone()
  function hold() {
    if (palm.parent !== hands) {
      hands.add(palm)
      clench(false)
    }
    palm.position.copy(restPosition)
    palm.quaternion.copy(restRotation)
  }
  function release(center, rotation, open = false, point = 0) {
    if (palm.parent !== pivot) pivot.add(palm)
    clench(true, open, point)
    palm.position.copy(center)
    palm.rotation.copy(rotation)
  }
  const shoulder = V(),
    joint = V(),
    hand = V(),
    axis = V(),
    pole = V()
  const dress = sleeve(pivot, tex.polo, side)
  const bend = forearm(pivot, skin)
  const rotation = new T.Quaternion()
  function update() {
    shoulder
      .set(0.207 * side, 1.401 - 0.947, 0.063)
      .applyQuaternion(waist.quaternion)
      .add(waist.position)
      .applyQuaternion(body.quaternion)
      .add(body.position)
    hand.copy(wrist).applyQuaternion(palm.quaternion).add(palm.position)
    if (palm.parent === hands)
      hand.applyQuaternion(hands.quaternion).add(hands.position)
    if (portrait && side < 0) {
      joint.copy(shoulder)
      joint.x -= 0.103
      joint.y -= 0.296
      joint.z += 0.097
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
    dress(
      shoulder,
      joint,
      rotation.multiplyQuaternions(body.quaternion, waist.quaternion),
    )
    rotation.copy(palm.quaternion)
    if (palm.parent === hands) rotation.premultiply(hands.quaternion)
    bend(hand, joint, shoulder, rotation)
  }
  return { update, hold, release, palm }
}
export function makeThomas(parent, champion, tex, portrait = false) {
  const pivot = group(parent)
  const body = group(pivot, -0.527, 0, 0.29)
  body.rotation.y = 1.24
  const feet = [-1, 1].map((side) => {
    const ankle = group(body, side * 0.2)
    if (!portrait) {
      courtShoe(ankle, side, tex.polo.userData.software)
      batch(ankle)
    }
    return ankle
  })
  const waist = group(body, 0, 0.947, 0)
  const torso = group(waist, 0, -0.947, 0)
  const stance = outfit(body, waist, tex, feet)
  // Horizontal sections describe the throat, tendons and hollow between
  // collarbones. Shade the folds under the jaw and inside the shirt.
  const neck = new T.BufferGeometry()
  const colors = [],
    points = [],
    uv = [],
    index = []
  const rings = [
    [1.38, 0.085, 0.005, 0.198, 0.53],
    [1.408, 0.087, 0.011, 0.197, 0.54],
    [1.431, 0.083, 0.017, 0.202, 0.64],
    [1.46, 0.081, 0.025, 0.2, 0.79],
    [1.484, 0.077, 0.033, 0.192, 0.81],
    [1.508, 0.071, 0.043, 0.19, 0.67],
    [1.53, 0.069, 0.05, 0.191, 0.39],
    [1.554, 0.065, 0.057, 0.19, 0.27],
    [1.575, 0.068, 0.067, 0.194, 0.5],
    [1.612, 0.065, 0.075, 0.197, 0.6],
    [1.65, 0.03, 0.1, 0.172, 0.62],
  ]
  for (const [row, [y, w, back, front, light]] of rings.entries()) {
    for (let i = 0; i <= 36; i++) {
      const f = i / 36,
        a = f * 2 * Math.PI
      const tendon =
        Math.exp(
          -((Math.abs(Math.sin(a)) - 0.55 - (y - 1.5) * 2.9) ** 2) * 46,
        ) * Math.max(0, Math.cos(a))
      const x = Math.sin(a) * w
      points.push(
        x,
        y - 1.473,
        (front + back) * 0.5 +
          (front - back) * 0.5 * Math.cos(a) +
          tendon * 0.006 -
          0.11,
      )
      uv.push(f * 4, (y - 1.38) * 7)
      const c = new T.Color('#dd9876').multiplyScalar(
        light *
          (1 + 0.16 * tendon - 0.08 * Math.cos(5 * a)) *
          (1 -
            0.32 *
              T.MathUtils.smoothstep(y, 1.48, 1.54) *
              Math.max(0, Math.cos(a))),
      )
      colors.push(c.r, c.g, c.b)
      const k = row * 37 + i
      if (row && i) index.push(k - 38, k - 37, k - 1, k - 1, k - 37, k)
    }
  }
  neck.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  neck.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  neck.setIndex(index)
  neck.computeVertexNormals()
  neck.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const skinNoise = texture(256, 128, (ctx, random) => {
    ctx.fillStyle = '#fff6ec'
    ctx.fillRect(0, 0, 256, 128)
    for (let i = 0; i < 28000; i++) {
      ctx.fillStyle = 'rgba(84,32,16,' + random() * 0.065 + ')'
      ctx.fillRect(random() * 256, random() * 128, 1, 1 + random())
    }
  })
  skinNoise.userData.software = tex.polo.userData.software
  const throat = mesh(
    torso,
    neck,
    new T.MeshLambertMaterial({ map: skinNoise, vertexColors: true }),
    0,
    1.473,
    0.11,
  )
  throat.rotation.x = 0
  const face = head(
    torso,
    tex.face,
    parent.userData?.reflections,
    throat,
    tex.rival,
  )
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
  const update = () => arms.forEach((arm) => arm.update())
  if (portrait) {
    // Grip farther up the shaft, propping the barrel over his shoulder.
    body.position.set(0, 0, 0)
    body.rotation.y = 0
    hammer.position.y = 0.218
    hammer.rotation.y = -0.67
    const rest = V(),
      turnWrist = new T.Euler(0, 0.15, -Math.PI / 2)
    hammer.scale.z = 0.89
    return (t) => {
      const breath = Math.sin(t * 1.62)
      const turn = Math.sin(t * 0.78)
      face.userData.expression(t, -5 - 1.5 * turn, 1.5, 0.22 + 0.1 * turn)
      const glance = Math.sin(t * 1.34 + 1.2)
      waist.rotation.set(-0.012 * breath, -0.29 + 0.035 * turn, 0.014 * turn)
      waist.position.y = 0.947 + breath * 0.005
      stance(0, 0, -0.085 + 0.014 * turn)
      face.rotation.set(
        -0.035 + 0.035 * glance,
        0.418 + 0.079 * turn,
        0.021 * glance,
      )
      hands.position.set(0.008 + turn * 0.006, 1.18 + breath * 0.005, 0.398)
      hands.rotation.set(2.45, 0, -0.52 + turn * 0.014)
      arms[1].release(rest.set(0.219, 0.735 + 0.005 * breath, 0.13), turnWrist)
      update()
    }
  }
  const pose = (ball, angle, swing, visible, t, intro = 0, rollingTime = 0) => {
    pivot.visible = visible
    if (!visible) return
    pivot.position.set(ball.x, 0, ball.z)
    pivot.rotation.y = -angle
    const address = 1 - intro,
      breath = Math.sin(t * 1.96)
    // A small pendulum at address dies away as the actual stroke starts.
    const waggle =
      0.023 *
      Math.sin(t * 4.2) *
      Math.exp(-(((swing - 0.14) / 0.074) ** 2)) *
      T.MathUtils.smoothstep(swing, 0, 0.12) *
      (1 - T.MathUtils.smoothstep(rollingTime, 0, 0.25))
    swing += waggle * address
    const back = Math.max(0, swing) / 0.87,
      follow = Math.max(0, -swing) / 0.69
    const watch = T.MathUtils.smoothstep(rollingTime, 0.145, 0.59)
    const finish = T.MathUtils.smoothstep(rollingTime, 0.122, 0.48)
    // Transfer the load onto the trailing leg. The pelvis leads the
    // shoulders on the way through and the head stays on the contact point.
    const weight = address * (0.1 - 0.78 * back + 0.66 * follow + 0.48 * finish)
    const flex = address * (1 + 0.09 * back - 0.19 * follow - 0.73 * finish)
    const twist = address * (0.13 - 0.12 * back + 0.11 * follow + 0.2 * finish)
    waist.position.set(
      0.054 * weight,
      0.947 - 0.025 * flex + 0.002 * breath,
      -0.046 * flex,
    )
    waist.rotation.set(
      0.405 * flex + 0.009 * breath,
      0.384 * address - 0.43 * back * address + 0.315 * follow + 0.26 * finish,
      0.117 * address - 0.091 * back * address + 0.046 * follow,
      'YXZ',
    )
    stance(weight, flex, twist)

    const hinge = (0.641 - 0.07 * Math.abs(swing)) * swing
    hands.rotation.set(-hinge, 0, 0, 'XYZ')
    const lift =
      0.018 * (1 - Math.exp(-hinge * hinge * 108)) +
      (swing < 0 ? 0.18 : 0.082) * swing * swing
    hands.position.set(
      0,
      R + 0.9 + lift,
      R + 0.1995 + 0.9 * (Math.sin(swing) - Math.sin(hinge)),
    )
    arms.forEach((arm) => arm.hold())
    update()

    const tilt = address * (0.57 - 0.57 * watch) + 0.009 * breath
    face.rotation.set(
      tilt - 0.046 * intro,
      -0.23 * intro +
        address * (0.405 + 0.26 * back - 0.23 * follow + 0.31 * watch) +
        0.011 * Math.sin(t * 1.27),
      0.02 * address - 0.038 * back,
    )
    face.userData.expression(
      t,
      -5 * intro + 3 * watch,
      4 * address - 4 * watch,
      0.21 * intro - 0.12 * back,
    )
    face.position.z = 0.145 + 0.083 * Math.sin(tilt)
    face.position.y = 1.649 - 0.083 * (1 - Math.cos(tilt))
    throat.rotation.x = 0.24 * address - 0.195 * watch
  }
  pose.rig = {
    pivot,
    body,
    waist,
    torso,
    face,
    throat,
    stance,
    feet,
    hands,
    hammer,
    arms,
    update,
  }
  return pose
}
