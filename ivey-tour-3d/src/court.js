import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, mesh, group, box, rod, batch } from './models.js'
import { HALF, POST, PEG } from './physics.js'
import { roundel } from './markings.js'

// Keep each finish to a single draw even with loose collars and trim.
function join(parent, parts, material) {
  const geometry = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return mesh(parent, geometry, material)
}

export function court(scene, goals, softShadow) {
  const boundary = group(scene)
  for (const i of [-1, 1]) {
    box(boundary, 0xfff9e5, 9.05 * i, 0.072, 0, 0.1, 0.144, 26.12)
    box(boundary, 0xfff9e5, 0, 0.072, 13.05 * i, 18, 0.144, 0.1)
    for (const j of [-1, 1]) {
      const x = 9.04 * i,
        z = 13.04 * j
      rod(boundary, 0xefe8cf, V(x, 0, z), V(x, 0.27, z), 0.084, 0.08, 16)
      rod(boundary, 0xb7984c, V(x, 0.235, z), V(x, 0.282, z), 0.085, 0.085, 16)
    }
  }
  batch(boundary)
  const enamel = new T.MeshPhongMaterial({
    color: 0xfffdf3,
    specular: 0xb0b0a9,
    emissive: 0x393637,
    shininess: 60,
  })
  const brass = new T.MeshPhongMaterial({
    color: 0xe6a641,
    specular: 0xffd795,
    shininess: 27,
  })
  const dark = new T.MeshPhongMaterial({ color: 0x273047, shininess: 45 })
  const tube = (x, y, z, h, r, top = r) =>
    new T.CylinderGeometry(top, r, h, 24).translate(x, y, z)
  return goals.map(({ x, z, angle, peg }, id) => {
    const g = group(scene, x, 0, z)
    g.rotation.y = -angle
    const foot = (side) => {
      const size = peg ? 0.45 : 0.26
      softShadow(g, size, size, 0.9).position.set(side * HALF, 0.003, 0)
    }
    if (peg) {
      foot(0)
      rod(g, enamel, V(), V(0, 1, 0), PEG, PEG, 32)
      for (const [i, col] of [
        0xb61727, 0xffb519, 0x113d88, 0xb61727,
      ].entries()) {
        const y = 0.18 + 0.2 * i
        mesh(g, tube(0, y, 0, 0.108, PEG + 0.001), col)
      }
      join(
        g,
        [
          tube(0, 0.038, 0, 0.076, 0.079),
          tube(0, 0.94, 0, 0.046, 0.074),
          new T.SphereGeometry(0.055, 24, 16).translate(0, 1.1, 0),
        ],
        brass,
      )
      return mesh(g, new T.SphereGeometry(0.094, 28, 20), enamel, 0, 1, 0)
    }
    const height = 0.65,
      bend = 0.114
    const metal = [],
      trim = [],
      sockets = []
    for (const sign of [-1, 1]) {
      foot(sign)
      const x = sign * HALF
      const curve = new T.CurvePath()
      curve.add(new T.LineCurve3(V(x, 0, 0), V(x, height - bend, 0)))
      curve.add(
        new T.QuadraticBezierCurve3(
          V(x, height - bend, 0),
          V(x, height, 0),
          V(x - sign * bend, height, 0),
        ),
      )
      curve.add(
        new T.LineCurve3(
          V(x - sign * bend, height, 0),
          V(sign * 0.16, height, 0),
        ),
      )
      metal.push(new T.TubeGeometry(curve, 66, POST, 20, false))
      sockets.push(
        tube(x, 0.032, 0, 0.064, 0.044, 0.04),
        tube(x, 0.098, 0, 0.008, POST + 0.001),
      )
      trim.push(
        tube(x, 0.064, 0, 0.017, 0.044),
        tube(x, 0.084, 0, 0.007, 0.037),
      )
      for (const pos of [0.164, 0.187]) {
        trim.push(
          new T.CylinderGeometry(
            POST + 0.006,
            POST + 0.006,
            pos < 0.17 ? 0.018 : 0.006,
            24,
          )
            .rotateZ(Math.PI / 2)
            .translate(sign * pos, height, 0),
        )
      }
    }
    join(g, metal, enamel)
    join(g, sockets, dark)
    trim.push(
      new T.CylinderGeometry(0.079, 0.079, 0.091, 48)
        .rotateX(Math.PI / 2)
        .translate(0, height, 0),
    )
    join(g, trim, brass)
    const badge = new T.CanvasTexture(roundel(id + 1))
    badge.colorSpace = T.SRGBColorSpace
    join(
      g,
      [-1, 1].map((sign) =>
        new T.CircleGeometry(0.0715, 48)
          .rotateY(sign < 0 ? Math.PI : 0)
          .translate(0, height, sign * 0.046),
      ),
      new T.MeshBasicMaterial({ map: badge }),
    )
    return rod(
      g,
      new T.MeshPhongMaterial({
        color: 0xd20b24,
        shininess: 48,
        specular: 0xc9aca1,
      }),
      V(-0.163, height, 0),
      V(0.163, height, 0),
      POST + 0.0035,
      POST + 0.0035,
      28,
    )
  })
}
