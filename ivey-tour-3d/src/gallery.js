import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mesh, rng } from './models.js'

// Start the single small gallery sheet alongside the player portrait so a
// slow image download cannot hold up a round.
const sheet = new Image()
sheet.src = import.meta.env.BASE_URL + 'gallery.webp'

// UV bounds in the original 1536 × 1024 artwork. Leave clear margins between
// rows so the smaller mip levels keep clean silhouettes.
const spectators = [
  [44, 4, 533, 406],
  [595, 4, 958, 406],
  [1025, 4, 1488, 406],
]
const roses = [8, 416, 1528, 684]
const shrubs = [8, 710, 1528, 1004]

function assemble(parts) {
  const geometry = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return geometry
}

// Keep the gallery and two rows of staggered planting in one draw. Each
// panel faces the court, with no camera-dependent rotation.
export function gallery(scene, index, softShadow) {
  const random = rng(281 + index)
  const parts = [],
    shadows = []
  function panel(bounds, x, z, width, height, angle, flip, plants = false) {
    const [left, top, right, bottom] = bounds
    const geo = new T.PlaneGeometry(width, height, 1, 3)
    const uv = geo.attributes.uv
    const colors = new T.Float32BufferAttribute(uv.count * 3, 3)
    const tint = plants
      ? [0x263a2d, 0x90a08e, 0xd8e0cd, 0xffffff]
      : [0x8c9485, 0xbbbdb1, 0xd2d3c9, 0xf5efe5]
    for (let i = 0; i < uv.count; i++) {
      const u = flip ? 1 - uv.getX(i) : uv.getX(i)
      const v = uv.getY(i)
      const col = new T.Color(tint[Math.round(3 * v)])
      colors.setXYZ(i, col.r, col.g, col.b)
      uv.setXY(
        i,
        (left + u * (right - left)) / 1536,
        1 - (bottom + v * (top - bottom)) / 1024,
      )
    }
    geo.setAttribute('color', colors)
    geo.rotateY(angle).translate(x, height * 0.5 - (plants ? 0.022 : 0.005), z)
    parts.push(geo)
    const shade = new T.PlaneGeometry(
      width * (plants ? 1.6 : 1.35),
      plants ? 1.94 : 1.14,
    )
    shade
      .rotateX(-Math.PI / 2)
      .rotateY(angle)
      .translate(x, 0.008, z)
    shadows.push(shade)
  }
  for (const side of [-1, 1]) {
    for (const end of [true, false]) {
      const angle = end ? (side < 0 ? 0 : Math.PI) : (-side * Math.PI) / 2
      const reach = end ? 18.45 : 14.45
      const limit = end ? 17.6 : 21.65
      const local = (along, d) => (end ? [along, d * side] : [d * side, along])
      for (let row = 0; row < 2; row++) {
        let p = -limit
        while (p < limit) {
          const width = (row ? 9.65 : 6.1) + random() * 1.85
          const h =
            (row ? 1.86 : 1.09) *
            (0.84 + random() * 0.29) *
            (index === 2 ? 0.64 : 1)
          const middle = p + width * 0.5
          const d = reach + row * 2.4 + random() * 0.24
          const bounds = (index === 0) !== Boolean(row) ? roses : shrubs
          panel(
            bounds,
            ...local(middle, d),
            width,
            h,
            angle + (random() - 0.5) * 0.11,
            random() < 0.5,
            true,
          )
          p += width * 0.85
        }
      }
      const groups = end
        ? [
            [-5.45, 0],
            [1.46, 1],
            [9.47, 2],
          ]
        : [
            [-9.5, 1],
            [1.85, 2],
          ]
      for (const [slot, id] of groups) {
        const along = slot * side * -1
        const bounds = spectators[(id + index + (side > 0 ? 1 : 0)) % 3]
        const h = 1.78 + random() * 0.085
        const width = (h * (bounds[2] - bounds[0])) / (bounds[3] - bounds[1])
        const mirrored = end ? slot > 0 : slot < 0
        panel(
          bounds,
          ...local(along, reach - 1.26 + random() * 0.34),
          width,
          h,
          angle + (mirrored ? -0.19 : 0.19),
          mirrored,
        )
      }
    }
  }
  const map = new T.Texture(sheet)
  map.colorSpace = T.SRGBColorSpace
  const foliage = mesh(
    scene,
    assemble(parts),
    new T.MeshBasicMaterial({
      map,
      alphaTest: 0.47,
      vertexColors: true,
      color: [0xffffff, 0xffe6c3, 0xecafb4][index],
    }),
  )
  foliage.castShadow = foliage.receiveShadow = false
  const shadow = softShadow(scene, 1, 1, 0.71)
  shadow.geometry.dispose()
  shadow.rotation.x = 0
  shadow.geometry = assemble(shadows)
  foliage.visible = shadow.visible = false
  function ready() {
    map.needsUpdate = true
    foliage.visible = shadow.visible = true
  }
  if (sheet.naturalWidth) ready()
  else if (!sheet.complete)
    sheet.addEventListener('load', ready, { once: true })
}
