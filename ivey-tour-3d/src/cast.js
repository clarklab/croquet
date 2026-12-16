// The lawn renderer must still work after losing a GL context. Rasterize
// just the two articulated players into a transparent, depth-tested layer.
// Geometry, joint transforms, face morphs and cameras come from the 3D game.
import {
  Scene,
  PerspectiveCamera,
  Matrix4,
  Frustum,
  Vector3,
  Matrix3,
  TextureLoader,
} from 'three'
import { makeThomas } from './models.js'
import { makeBlue, watch } from './opponent.js'
import { reaction } from './reactions.js'
import { addressLine } from './performance.js'
import { resetCast, stage } from './cinema.js'
import { spectatorVisible } from './match.js'
import { distance } from './physics.js'

const maps = new WeakMap()
function pixels(map) {
  if (!map) return null
  if (!maps.has(map)) {
    const img = map.image
    const scratch = document.createElement('canvas')
    const ratio = Math.min(1, 1024 / img.width, 896 / img.height)
    const width = (scratch.width = Math.round(img.width * ratio))
    const height = (scratch.height = Math.round(img.height * ratio))
    const c = scratch.getContext('2d')
    c.imageSmoothingQuality = 'high'
    c.drawImage(img, 0, 0, width, height)
    maps.set(map, {
      width,
      height,
      rgb: c.getImageData(0, 0, width, height).data,
    })
    scratch.width = scratch.height = 1
  }
  return maps.get(map)
}

// Sample the painted face in its original atlas coordinates. Interpolate
// the side projection on the cheeks and move the lips and lids over the
// deformed jaw. Body textures only need a single lookup.
function shade(dst, ptr, tex, u, v, r, g, b, features, profile, blend) {
  if (!tex) {
    dst[ptr] = 255 * r
    dst[ptr + 1] = 255 * g
    dst[ptr + 2] = 255 * b
    dst[ptr + 3] = 255
    return
  }
  const { rgb, width, height } = tex
  if (features) {
    const { rival, eyes, mouth, purse } = features
    const x = Math.abs(1774 * u - 465.5),
      y = v * 887
    if (rival) {
      u -= 10 / 1774
      profile -= 0.012
      v -= (4 + 17 * Math.max(0, 1 - Math.abs(y - 632) / 155)) / 887
    }
    if (blend < 0.5) {
      const dx = x - 112
      if (Math.abs(dx) < 55 && y > 342 && y < 420) {
        const lid = 375 + 0.005 * dx * dx
        const edge = lid + Math.max(0, 402 - 0.0025 * dx * dx - lid) * eyes.x
        if (y < edge) v -= ((edge - lid) * (y - 342)) / (edge - 342) / 887
        else if (Math.abs(dx) < 34 && Math.abs(y - 388) < 14) {
          u -= eyes.y / 1774
          v -= eyes.z / 887
        }
      }
      const line = y - 618 + (rival ? 2 : 0)
      if (Math.abs(line) < 52 && x < 90) {
        const aperture =
          18 *
          mouth.value *
          Math.max(0, Math.min(1, (90 - 35 * purse.value - x) / 64))
        if (Math.abs(line) < aperture && aperture > 0.45) {
          const tooth =
            line < -0.41 * aperture
              ? Math.min(1, aperture / 12) * (1 - purse.value)
              : 0
          dst[ptr] = 52 + 148 * tooth
          dst[ptr + 1] = 19 + 158 * tooth
          dst[ptr + 2] = 22 + 139 * tooth
          dst[ptr + 3] = 255
          return
        }
        v -= (Math.sign(line) * aperture * (1 - Math.abs(line) / 52)) / 887
      }
    }
  }
  const row = Math.min(height - 1, Math.max(0, (v * height) | 0)) * width
  const a = 4 * (row + Math.max(0, Math.min(width - 1, (u * width) | 0)))
  if (blend > 0.001) {
    const k =
      4 * (row + Math.max(0, Math.min(width - 1, (profile * width) | 0)))
    dst[ptr] = (rgb[a] + blend * (rgb[k] - rgb[a])) * r
    dst[ptr + 1] = (rgb[a + 1] + blend * (rgb[k + 1] - rgb[a + 1])) * g
    dst[ptr + 2] = (rgb[a + 2] + blend * (rgb[k + 2] - rgb[a + 2])) * b
  } else {
    dst[ptr] = rgb[a] * r
    dst[ptr + 1] = rgb[a + 1] * g
    dst[ptr + 2] = rgb[a + 2] * b
  }
  dst[ptr + 3] = 255
}

function layer() {
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d')
  let width, height, frame, depth
  const p = new Vector3(),
    normal = new Vector3(),
    frustum = new Frustum(),
    mv = new Matrix4(),
    basis = new Matrix3()
  const stride = 10
  let verts = new Float32Array(0)
  function drawMesh(mesh, lens) {
    const { geometry, material, userData } = mesh
    if (material.transparent) return
    const { position, uv, profile, color } = geometry.attributes
    const map = pixels(material.map)
    const count = position.count
    if (verts.length < count * stride) verts = new Float32Array(count * stride)
    const a = verts
    const red = material.color.r ** 0.45,
      green = material.color.g ** 0.45,
      blue = material.color.b ** 0.45
    const face = userData.features
    const ambient = face ? 0.85 : map ? 0.756 : 0.72
    for (let i = 0, j = 0; i < count; i++, j += stride) {
      mesh.getVertexPosition(i, p).applyMatrix4(mv)
      const z = p.z < -0.04 ? -1 / p.z : 0
      a[j] = width / 2 + p.x * lens * z
      a[j + 1] = height / 2 - p.y * lens * z
      a[j + 2] = z
      normal
        .fromBufferAttribute(geometry.attributes.normal, i)
        .applyMatrix3(basis)
        .normalize()
      const diffuse = Math.max(
        0,
        0.66 * normal.y + 0.62 * normal.z - 0.41 * normal.x,
      )
      const light = ambient + 0.39 * diffuse + 0.08 * normal.y
      a[j + 3] = uv ? uv.getX(i) * z : 0
      a[j + 4] = uv ? (1 - uv.getY(i)) * z : 0
      a[j + 5] = red * light * (color ? Math.sqrt(color.getX(i)) : 1)
      a[j + 6] = green * light * (color ? Math.sqrt(color.getY(i)) : 1)
      a[j + 7] = blue * light * (color ? Math.sqrt(color.getZ(i)) : 1)
      a[j + 8] = profile ? profile.getX(i) * z : 0
      a[j + 9] = profile ? profile.getY(i) : 0
    }
    const idx = geometry.index?.array
    const size = idx?.length ?? count
    const data = frame.data
    for (let i = 0; i < size; i += 3) {
      const v0 = (idx ? idx[i] : i) * stride
      const v1 = (idx ? idx[i + 1] : i + 1) * stride
      const v2 = (idx ? idx[i + 2] : i + 2) * stride
      if (!a[v0 + 2] || !a[v1 + 2] || !a[v2 + 2]) continue
      const x0 = a[v0],
        y0 = a[v0 + 1],
        x1 = a[v1],
        y1 = a[v1 + 1],
        x2 = a[v2],
        y2 = a[v2 + 1]
      const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2))),
        right = Math.min(width - 1, Math.floor(Math.max(x0, x1, x2)))
      const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2))),
        bottom = Math.min(height - 1, Math.floor(Math.max(y0, y1, y2)))
      if (left > right || top > bottom) continue
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
      if (Math.abs(area) < 0.002) continue
      const du = (y2 - y0) / area,
        dv = (y0 - y1) / area
      for (let y = top; y <= bottom; y++) {
        let u = (left - x0) * du - ((y - y0) * (x2 - x0)) / area
        let v = (left - x0) * dv + ((y - y0) * (x1 - x0)) / area
        let k = y * width + left
        for (let x = left; x <= right; x++, u += du, v += dv, k++) {
          const w = 1 - u - v
          if (u < 0 || v < 0 || w < 0) continue
          const z = a[v0 + 2] * w + a[v1 + 2] * u + a[v2 + 2] * v
          if (z <= depth[k]) continue
          depth[k] = z
          shade(
            data,
            4 * k,
            map,
            (a[v0 + 3] * w + a[v1 + 3] * u + a[v2 + 3] * v) / z,
            (a[v0 + 4] * w + a[v1 + 4] * u + a[v2 + 4] * v) / z,
            a[v0 + 5] * w + a[v1 + 5] * u + a[v2 + 5] * v,
            a[v0 + 6] * w + a[v1 + 6] * u + a[v2 + 6] * v,
            a[v0 + 7] * w + a[v1 + 7] * u + a[v2 + 7] * v,
            face,
            (a[v0 + 8] * w + a[v1 + 8] * u + a[v2 + 8] * v) / z,
            a[v0 + 9] * w + a[v1 + 9] * u + a[v2 + 9] * v,
          )
        }
      }
    }
  }
  return (ctx, scene, camera, w, h, film) => {
    const scale = Math.min(1.25, Math.sqrt((film ? 365000 : 250000) / (w * h)))
    if (width !== Math.round(w * scale) || height !== Math.round(h * scale)) {
      width = canvas.width = Math.round(w * scale)
      height = canvas.height = Math.round(h * scale)
      frame = c.createImageData(width, height)
      depth = new Float32Array(width * height)
    }
    depth.fill(0)
    frame.data.fill(0)
    const lens = height / (2 * Math.tan((camera.fov * Math.PI) / 360))
    scene.updateMatrixWorld(true)
    frustum.setFromProjectionMatrix(
      mv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    scene.traverseVisible((m) => {
      if (!m.isMesh || m.material.transparent) return
      if (!m.isSkinnedMesh && !frustum.intersectsObject(m)) return
      mv.multiplyMatrices(camera.matrixWorldInverse, m.matrixWorld)
      basis.getNormalMatrix(mv)
      drawMesh(m, lens)
    })
    c.putImageData(frame, 0, 0)
    ctx.drawImage(canvas, 0, 0, w, h)
  }
}

export async function cast(duel, champion) {
  const loader = new TextureLoader()
  const load = (name) =>
    loader.loadAsync(import.meta.env.BASE_URL + name + '.webp')
  const [face, polo, trousers, rival] = await Promise.all([
    load('face'),
    load('polo'),
    load('trousers'),
    duel ? load('preston') : null,
  ])
  for (const map of [face, polo, trousers, rival])
    if (map) map.userData.software = true
  const scene = new Scene(),
    camera = new PerspectiveCamera()
  const actors = [makeThomas(scene, champion, { face, polo, trousers })]
  if (duel) actors.push(makeBlue(scene, { face: rival, polo, trousers }))
  const paint = layer()
  let filmed = false
  function lens() {
    const gaze = camera.getWorldDirection(new Vector3())
    return {
      ...camera.position,
      fov: camera.fov,
      pitch: -Math.asin(gaze.y),
      heading: Math.atan2(gaze.x, -gaze.z),
    }
  }
  function pose(s, balls, w, h, eye) {
    camera.aspect = w / h
    if (s.movie) {
      stage(actors, s.movie, camera, s.reduced)
      filmed = true
      return lens()
    }
    if (filmed) resetCast(actors)
    filmed = false
    const { aim, time, turn } = s
    const b = balls[turn],
      origin = s.phase === 'roll' ? s.origin : b
    camera.position.set(eye.x, eye.y, eye.z)
    camera.rotation.set(-eye.pitch, -eye.heading, 0, 'YXZ')
    camera.fov = eye.fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    actors[turn](
      origin,
      aim,
      s.swing,
      !!s.reaction || distance(b, origin) < 2.45,
      time,
      0,
      s.rollingTime,
    )
    if (duel)
      watch(
        actors[1 - turn].rig,
        !s.reaction && spectatorVisible(s.waiting, origin, aim, balls)
          ? s.waiting
          : null,
        origin,
        b,
        time,
        s.speech,
        1 - turn,
        s.reduced,
      )
    if (s.reaction) {
      reaction(actors[turn].rig, s, camera)
      eye = lens()
    } else addressLine(actors[turn].rig, s)
    for (const [i, actor] of actors.entries()) {
      const line = s.speech?.speaker === i ? s.speech : null
      actor.rig.face.userData.speak(line?.mouth, line?.rounded)
    }
    return eye
  }
  return { pose, draw: (ctx, w, h) => paint(ctx, scene, camera, w, h, filmed) }
}
