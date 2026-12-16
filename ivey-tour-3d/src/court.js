import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, mesh, group, box, rod, batch } from './models.js'
import { HALF, POST, PEG } from './physics.js'
import { roundel } from './markings.js'

// A lathe profile describes the shoulders, the feet and the rings pressed
// into each casting. Per-ring colour puts occlusion into very narrow grooves
// that would shimmer at mobile shadow-map resolution.
function turn(profile, segments = 20) {
  const points = profile.map(([r, y]) => new T.Vector2(r, y))
  const part = new T.LatheGeometry(points, segments)
  const colors = new T.Float32BufferAttribute(
    part.attributes.position.count * 3,
    3,
  )
  const paint = profile.map(([, , hex = 0xffffff]) => new T.Color(hex))
  for (let i = 0; i < colors.count; i++) {
    const c = paint[i % paint.length]
    colors.setXYZ(i, c.r, c.g, c.b)
  }
  return part.setAttribute('color', colors)
}

function join(parent, parts, material) {
  const geometry = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return mesh(parent, geometry, material)
}

const gold = 0xf5ba57,
  bright = 0xffe69a,
  bronze = 0x925016,
  blue = 0x19344b,
  ivory = 0xfffef7

// Recessed porcelain medallion. Paint the reflected sky onto the glaze so
// the number stays legible even when viewed into a low sun.
function medallion(parent, number, height, radius) {
  const image = roundel(number)
  const c = image.getContext('2d')
  const light = c.createLinearGradient(50, 0, 100, 192)
  light.addColorStop(0, '#779bdc6a')
  light.addColorStop(0.4, '#77affa18')
  light.addColorStop(0.48, '#67101004')
  light.addColorStop(1, '#09081a46')
  c.fillStyle = light
  c.fillRect(0, 0, 192, 192)
  const badge = new T.CanvasTexture(image)
  badge.colorSpace = T.SRGBColorSpace
  const face = join(
    parent,
    [-1, 1].map((sign) =>
      new T.CircleGeometry(radius, 48)
        .rotateY(sign < 0 ? Math.PI : 0)
        .translate(0, height, sign * 0.049),
    ),
    new T.MeshBasicMaterial({ map: badge }),
  )
  face.castShadow = false
}

// The player can come close enough to look up and through the arch.
// Build the two uprights and all of the trim as one vertex-coloured mesh.
function wicket(g, id, half, metal) {
  const height = 0.67,
    bend = Math.min(half * 0.31, POST * 1.62),
    shoulder = half - bend,
    radius = Math.min(0.075, half * 0.26)
  const parts = []
  for (const sign of [-1, 1]) {
    const x = sign * half
    parts.push(
      turn([
        [POST + 0.01, 0.0, 0x0c1b20],
        [POST + 0.009, 0.021, blue],
        [POST + 0.009, 0.026, 0x456072],
        [POST + 0.009, 0.027, bronze],
        [POST + 0.01, 0.031, bright],
        [POST + 0.009, 0.036, gold],
        [POST + 0.003, 0.039, bronze],
        [POST + 0.001, 0.041, 0x975c29],
        [POST, 0.042, 0xb8b698],
        [POST, 0.072, 0xe1dfcc],
        [POST, 0.14, ivory],
        [POST, height - bend, ivory],
      ]).translate(x, 0, 0),
    )

    const elbow = new T.TorusGeometry(bend, POST, 20, 9, Math.PI / 2)
    const white = new Float32Array(elbow.attributes.position.count * 3).fill(1)
    elbow.setAttribute('color', new T.BufferAttribute(white, 3))
    if (sign < 0) elbow.rotateZ(Math.PI / 2)
    parts.push(elbow.translate(sign * shoulder, height - bend, 0))

    const position = (dx) => shoulder - dx
    parts.push(
      turn([
        [POST, position(0.039), bronze],
        [POST + 0.006, position(0.037), gold],
        [POST + 0.008, position(0.033), bright],
        [POST + 0.008, position(0.026), gold],
        [POST + 0.008, position(0.024), bronze],
        [POST + 0.007, position(0.021), bronze],
        [POST + 0.007, position(0.02), bright],
        [POST + 0.007, position(0.017), gold],
        [POST + 0.002, position(0.014), 0xc5b896],
        [POST, position(0.011), ivory],
        [POST, shoulder, ivory],
      ])
        .rotateZ((-sign * Math.PI) / 2)
        .translate(0, height, 0),
    )
  }
  const bezel = [
    [radius + 0.009, 0.04, bronze],
    [radius + 0.009, 0.045, gold],
    [radius + 0.008, 0.049, bright],
    [radius + 0.006, 0.051, gold],
    [radius + 0.003, 0.051, bright],
    [radius - 0.001, 0.048, bronze],
  ]
  parts.push(
    turn(
      [
        ...bezel
          .slice()
          .reverse()
          .map(([r, z, color]) => [r, -z, color]),
        ...bezel,
      ],
      48,
    )
      .rotateX(Math.PI / 2)
      .translate(0, height, 0),
  )
  join(g, parts, metal)
  medallion(g, id + 1, height, radius)
  const length = shoulder - 0.033
  const ring = [
    [POST + 0.005, radius * 0.86, 0xaf9590],
    [
      POST + 0.005,
      Math.max(radius * 0.86, Math.min(radius * 1.32, length * 0.88)),
    ],
    [POST + 0.005, length, 0xe4cebd],
  ]
  const crown = turn(
    [
      ...ring
        .slice()
        .reverse()
        .map(([r, x, color]) => [r, -x, color]),
      ...ring,
    ],
    28,
  ).rotateZ(Math.PI / 2)
  return mesh(
    g,
    crown,
    new T.MeshPhongMaterial({
      vertexColors: true,
      color: 0xd20b24,
      shininess: 85,
      specular: 0xcdafa2,
    }),
    0,
    height,
    0,
  )
}

function finishPeg(g, metal) {
  const profile = [
    [PEG + 0.01, 0, 0x1b3031],
    [PEG + 0.01, 0.056, blue],
    [PEG + 0.01, 0.058, bronze],
    [PEG + 0.009, 0.071, gold],
    [PEG, 0.074, bright],
    [PEG, 0.075, 0xd8cfaf],
  ]
  for (const [i, col] of [0xb61727, 0xffc627, 0x113d88, 0xb61727].entries()) {
    const y = 0.18 + 0.2 * i
    profile.push(
      [PEG, y - 0.055, ivory],
      [PEG, y - 0.054, col],
      [PEG, y + 0.054, col],
      [PEG, y + 0.055, ivory],
    )
  }
  profile.push(
    [PEG, 0.912, ivory],
    [PEG + 0.006, 0.918, bronze],
    [PEG + 0.006, 0.93, bright],
    [PEG + 0.005, 0.944, gold],
    [PEG, 0.946, bronze],
    [PEG, 0.97, blue],
    [PEG + 0.006, 0.984, gold],
    [PEG + 0.006, 1.01, bright],
    [0, 1.01, gold],
  )
  return join(
    g,
    [
      turn(profile, 32),
      turn(
        Array.from({ length: 17 }, (_, i) => {
          const a = (Math.PI * i) / 16
          return [
            0.084 * Math.sin(a),
            1.044 - 0.084 * Math.cos(a),
            i < 5 ? bronze : gold,
          ]
        }),
        28,
      ),
    ],
    metal,
  )
}

export function court(scene, goals, softShadow) {
  const boundary = group(scene)
  for (const i of [-1, 1]) {
    box(boundary, 0xfff9e5, 9.04 * i, 0.002, 0, 0.08, 0.004, 26.16)
    box(boundary, 0xfff9e5, 0, 0.002, 13.04 * i, 18, 0.004, 0.08)
    for (const j of [-1, 1]) {
      const x = 9.04 * i,
        z = 13.04 * j
      rod(boundary, 0xefe8cf, V(x, 0, z), V(x, 0.27, z), 0.084, 0.08, 16)
      rod(boundary, 0xb7984c, V(x, 0.235, z), V(x, 0.282, z), 0.085, 0.085, 16)
    }
  }
  batch(boundary)

  const metal = new T.MeshPhongMaterial({
    vertexColors: true,
    specular: 0xa8a19a,
    emissive: 0x151419,
    shininess: 68,
  })
  return goals.map(({ x, z, angle, peg, half = HALF }, id) => {
    const g = group(scene, x, 0, z)
    g.rotation.y = -angle
    const size = peg ? 0.45 : 0.26
    for (const side of peg ? [0] : [-1, 1])
      softShadow(g, size, size, 0.9).position.set(side * half, 0.003, 0)
    return peg ? finishPeg(g, metal) : wicket(g, id, half, metal)
  })
}
