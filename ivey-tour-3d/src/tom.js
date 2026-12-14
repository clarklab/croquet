import * as T from 'three'
import { group, rod, mesh, V } from './models.js'

// Both projections use pixel coordinates from the master art. Shared vertices
// let the painted features wrap from the face to the temples without a gap.
function painted(parent, tex, w, h, light, detail = 1) {
  const positions = [],
    uv = [],
    indices = []
  // Interpolate geometry and atlas coordinates together so the silhouette
  // rounds out while the eyes, seams and shirt emblem stay registered.
  function refine(line) {
    const out = []
    for (let k = 0; k < line.length - 1; k++) {
      const a = line[Math.max(k - 1, 0)].flat(),
        b = line[k].flat(),
        c = line[k + 1].flat(),
        d = line[Math.min(k + 2, line.length - 1)].flat()
      const m = b.map((v, i) => (9 * (v + c[i]) - a[i] - d[i]) / 16)
      out.push(line[k], [m.slice(0, 3), m[3], m[4]])
    }
    out.push(line.at(-1))
    return out
  }
  const transpose = (arr) => arr[0].map((_, i) => arr.map((row) => row[i]))
  function grid(rows, reverse = false) {
    // Subdivide the face twice and the larger garment panels once. A grid
    // shares its vertices, while UV seams retain independent samples.
    for (let n = 0; n < detail; n++)
      rows = transpose(transpose(rows.map(refine)).map(refine))
    const first = positions.length / 3
    const stride = rows[0].length
    rows.forEach((row, j) =>
      row.forEach(([v, u, t], i) => {
        positions.push(...v)
        uv.push(u / w, 1 - t / h)
        if (!i || !j) return
        const c = first + j * stride + i,
          b = c - stride,
          d = c - 1,
          a = b - 1
        if (reverse) indices.push(a, b, d, d, b, c)
        else indices.push(a, d, b, d, c, b)
      }),
    )
  }
  function bake() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()

    // Stitch normals across split UVs on the temples, chin and shirt.
    const normals = geo.attributes.normal,
      smoothed = new Map(),
      idx = []
    for (let i = 0; i < normals.count; i++) {
      const key = positions
        .slice(3 * i, 3 * i + 3)
        .map((n) => Math.round(n * 100000))
        .join()
      const sum = smoothed.get(key) || V()
      smoothed.set(key, sum.add(V().fromBufferAttribute(normals, i)))
      idx.push(sum)
    }
    idx.forEach((v, i) => {
      v.normalize()
      normals.setXYZ(i, v.x, v.y, v.z)
    })
    const mat = new T.MeshPhongMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: light * 0.42,
      flatShading: false,
      specular: light > 0.5 ? 0x16100d : 0x0d0b09,
      shininess: 21,
      side: T.DoubleSide,
      color: new T.Color().setScalar(1 - light * 0.52),
    })
    const m = mesh(parent, geo, mat)
    m.receiveShadow = false
    return m
  }
  return { grid, bake }
}

const leather = new T.MeshPhongMaterial({
  color: 0x1b1112,
  shininess: 78,
  specular: 0x908b89,
})
export function head(parent, tex, probe) {
  const g = group(parent, 0, 1.658, 0.145)
  const scale = 0.00043
  g.scale.set(0.947, 0.86, 0.88)
  const pt = (x, y, side) => [
    x * scale,
    (408 - y) * scale,
    (1360 - side) * scale,
  ]
  const sheet = painted(g, tex, 1774, 887, 0.69, 2)
  // Height, face half-width, rear contour, then profile depths from
  // midline out along the bridge, eye sockets, cheekbones and temples.
  const rows = [
    [13, 25, 1370, 1310, 1310, 1313, 1316, 1320, 1324, 1329],
    [48, 142, 1480, 1236, 1239, 1242, 1247, 1253, 1262, 1292],
    [95, 177, 1592, 1195, 1197, 1200, 1204, 1216, 1238, 1270],
    [132, 218, 1643, 1198, 1199, 1202, 1207, 1218, 1236, 1271],
    [188, 255, 1682, 1147, 1149, 1153, 1161, 1179, 1224, 1284],
    [275, 281, 1695, 1098, 1100, 1101, 1109, 1138, 1204, 1280],
    [313, 285, 1720, 1075, 1078, 1087, 1095, 1123, 1183, 1270],
    [353, 281, 1715, 1081, 1094, 1110, 1116, 1136, 1197, 1276],
    [390, 274, 1708, 1070, 1101, 1121, 1128, 1148, 1206, 1290],
    [431, 262, 1702, 1042, 1084, 1104, 1110, 1130, 1182, 1293],
    [472, 257, 1690, 1016, 1046, 1092, 1096, 1115, 1172, 1296],
    [506, 253, 1679, 992, 1004, 1062, 1092, 1121, 1175, 1300],
    [536, 247, 1663, 1009, 1029, 1069, 1088, 1117, 1189, 1301],
    [557, 243, 1650, 1041, 1050, 1068, 1088, 1113, 1187, 1302],
    [599, 238, 1630, 1037, 1042, 1052, 1076, 1121, 1197, 1302],
    [618, 236, 1617, 1048, 1051, 1063, 1084, 1123, 1198, 1300],
    [640, 234, 1596, 1040, 1044, 1062, 1082, 1115, 1192, 1302],
    [681, 225, 1573, 1048, 1051, 1061, 1084, 1126, 1197, 1300],
    [729, 224, 1400, 1023, 1028, 1041, 1067, 1123, 1189, 1284],
    [770, 202, 1330, 1011, 1016, 1029, 1051, 1105, 1178, 1256],
    [810, 164, 1254, 1026, 1030, 1036, 1055, 1096, 1147, 1201],
    [840, 118, 1180, 1055, 1058, 1065, 1073, 1088, 1111, 1139],
    [853, 59, 1134, 1092, 1095, 1097, 1101, 1106, 1110, 1116],
  ]
  const widths = [0, 0.137, 0.26, 0.435, 0.63, 0.816, 0.93]
  for (const s of [-1, 1]) {
    const front = [],
      side = []
    for (const [y, half, back, ...depth] of rows) {
      const center = y < 188 ? 453 : y <= 275 ? 461 : y < 600 ? 473 : 467
      const yTex = Math.max(21, Math.min(845, y))
      const sample =
        y === 853
          ? 36
          : y === 840
            ? 73
            : y === 810
              ? 123
              : y === 770
                ? 167
                : y === 729
                  ? 203
                  : half
      const edge = s < 0 ? sample + 8 : sample - 9
      front.push(
        widths.map((f, i) => [
          pt(s * half * f, y, depth[i]),
          center + s * edge * f,
          yTex,
        ]),
      )
      const q = depth.at(-1)
      const column = (fraction, w) => [
        pt(s * half * w, y, q + (back - q) * fraction),
        Math.min(
          back - 6,
          q +
            (back - q) * fraction * 0.943 +
            (1 - fraction) *
              (y >= 132 && y <= 353
                ? 92
                : y === 95
                  ? 52
                  : y === 390
                    ? 57
                    : y >= 431 && y < 710
                      ? 16
                      : 0),
        ),
        yTex,
      ]
      side.push([
        column(0, 0.93),
        column(0.21, 1),
        column(0.44, 0.969),
        column(0.68, 0.85),
        column(0.88, 0.57),
        column(0.972, 0.3),
        column(1, 0),
      ])
    }
    sheet.grid(front, s < 0)
    sheet.grid(side, s < 0)
    // Close the ear around the temple, keeping the folds on the outer face.
    sheet.grid(
      Array.from({ length: 8 }, (_, j) => {
        const lat = (j / 7 - 0.5) * Math.PI,
          r = Math.cos(lat)
        return Array.from({ length: 13 }, (_, k) => {
          const a = (k * Math.PI) / 6
          const x = 246 + 53 * r * Math.sin(a),
            y = 510 + 102 * Math.sin(lat)
          const z = 1435 + 75 * r * Math.cos(a) - 18 * Math.sin(lat)
          return [
            pt(s * x, y, z),
            1446 + (z - 1435) * 0.84,
            510 + (y - 510) * 0.86,
          ]
        })
      }),
      s < 0,
    )
    const lens = ([x, y, z]) =>
      V(
        ...pt(
          s * x * (x < 250 ? 0.94 : 1),
          y - 4,
          z + 9 + Math.max(x - 108, 0) * 0.18,
        ),
      )
    const frame = (a, b, r = 6.4) =>
      rod(g, leather, lens(a), lens(b), r * scale, r * scale, 7)
    // Slightly tapered frames, fitted around the eyes with a raised bridge.
    const outline = [
      [19, 337, 1045],
      [104, 327, 1056],
      [237, 337, 1092],
      [224, 431, 1096],
      [176, 440, 1087],
      [46, 438, 1053],
      [33, 424, 1050],
      [19, 337, 1045],
    ]
    if (probe) {
      const pts = outline.slice(0, -1).map(lens)
      const coords = []
      const center = pts
        .reduce((a, p) => a.add(p), V())
        .divideScalar(pts.length)
      center.z += 0.003
      for (let j = 0; j < pts.length; j++)
        coords.push(
          ...center.toArray(),
          ...pts[j].toArray(),
          ...pts[(j + 1) % pts.length].toArray(),
        )
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
      geo.computeVertexNormals()
      const m = mesh(
        g,
        geo,
        new T.MeshBasicMaterial({
          color: 0x10172b,
          envMap: probe,
          combine: T.AddOperation,
          reflectivity: 0.86,
          transparent: true,
          opacity: 0.135,
          depthWrite: false,
          side: T.DoubleSide,
        }),
      )
      m.castShadow = false
    }
    outline.slice(1).forEach((b, i) => frame(outline[i], b, i < 2 ? 7.4 : 5.7))
    frame([0, 349, 1043], [26, 349, 1046], 8)
    frame([233, 342, 1092], [273, 404, 1326], 8.7)
    frame([273, 404, 1326], [273, 425, 1449], 8)
  }
  // Close the crown and underside with rings sampled from hair and beard.
  for (const [i, y, front, back] of [
    [0, 15, 1310, 1370],
    [rows.length - 1, 850, 1092, 1134],
  ]) {
    const half = rows[i][1]
    sheet.grid(
      [0, 1].map((k) =>
        Array.from({ length: 15 }, (_, j) => {
          const angle = (j * Math.PI) / 7
          return [
            pt(
              k * half * Math.sin(angle),
              y,
              (front + back) / 2 + ((back - front) * k * Math.cos(angle)) / 2,
            ),
            445 + Math.sin(angle) * 34,
            y + (i ? -31 : 37),
          ]
        }),
      ),
    )
  }
  sheet.bake()
  g.rotation.order = 'YXZ'
  return g
}

export function shirt(parent, tex) {
  const sheet = painted(parent, tex, 1312, 1199, 0.51)
  // Front panel drapes over the shoulders, chest, waist and the belt.
  const bands = [
    [1.499, 0.085, 0.086, 0.117, 85, 140],
    [1.461, 0.165, 0.114, 0.088, 155, 213],
    [1.422, 0.239, 0.134, 0.081, 235, 343],
    [1.38, 0.268, 0.157, 0.077, 314, 414],
    [1.3, 0.241, 0.168, 0.064, 476, 378],
    [1.2, 0.216, 0.159, 0.047, 674, 355],
    [1.129, 0.202, 0.143, 0.026, 829, 354],
    [1.052, 0.211, 0.156, 0.009, 984, 365],
    [1.018, 0.206, 0.147, 0.002, 1072, 365],
    [1.0, 0.188, 0.134, -0.006, 1121, 338],
    [0.943, 0.188, 0.133, -0.012, 1180, 338],
  ]
  for (const s of [-1, 1]) {
    const front = [],
      back = []
    for (const [y, w, d, z, v, width] of bands) {
      const section = (a) => [
        s * w * Math.sin(a),
        y -
          0.024 *
            Math.max(0, 1 - Math.abs(a) * 2.7) *
            Math.max(0, (y - 1.414) / 0.09),
        z + d * Math.cos(a),
      ]
      const p = [0, 0.17, 0.37, 0.6, 0.82, 1.07, 1.31, Math.PI / 2]
      front.push(p.map((a) => [section(a), 657 + s * width * Math.sin(a), v]))
      back.push(
        p.map((a) => [
          section(Math.PI - a),
          v < 150 ? 647 + Math.sin(a) * 110 : 328 + 260 * Math.sin(a),
          v < 150 ? 46 : v < 430 ? 570 - (430 - v) * 0.48 : v,
        ]),
      )
    }
    sheet.grid(front, s < 0)
    sheet.grid(back, s > 0)
  }
  sheet.bake()
}
export function sleeve(parent, tex) {
  const sheet = painted(parent, tex, 1312, 1199, 0.4)
  const rings = [
    [0.568, 0.021, 352],
    [0.499, 0.064, 373],
    [0.32, 0.089, 415],
    [0.04, 0.089, 490],
    [-0.17, 0.084, 568],
    [-0.245, 0.077, 658],
    [-0.26, 0.076, 673],
    [-0.34, 0.075, 746],
    [-0.347, 0.072, 751],
    [-0.341, 0.053, 666],
  ]
  sheet.grid(
    rings.map(([y, r, v]) =>
      Array.from({ length: 15 }, (_, i) => {
        const t = (i / 14) * Math.PI * 2,
          x = Math.sin(t)
        return [
          [x * r, y, Math.cos(t) * r],
          162 + x * (v < 420 ? 40 : 73),
          v + x * 9,
        ]
      }),
    ),
  )
  return sheet.bake()
}

// Each leg transitions from a half waist at the fly to a closed section
// below the seat. Keep the crease, knee and cuff aligned with the cloth.
export function trousers(parent, tex) {
  const sheet = painted(parent, tex, 1024, 1536, 0.285)
  const levels = [
    [0.963, 0, 0.186, -0.012, 0.128, 59, 510, 730],
    [0.914, 0, 0.2, -0.013, 0.139, 135, 510, 753],
    [0.865, 0, 0.21, -0.01, 0.141, 212, 510, 767],
    [0.813, 0, 0.216, -0.008, 0.136, 285, 508, 768],
    [0.778, 0.006, 0.219, 0.003, 0.124, 338, 516, 769],
    [0.7, 0.027, 0.224, 0.017, 0.117, 441, 535, 762],
    [0.608, 0.06, 0.237, 0.035, 0.106, 586, 557, 744],
    [0.557, 0.074, 0.244, 0.051, 0.094, 671, 568, 735],
    [0.523, 0.087, 0.249, 0.046, 0.089, 735, 582, 735],
    [0.505, 0.091, 0.254, 0.04, 0.092, 766, 585, 737],
    [0.491, 0.095, 0.251, 0.04, 0.09, 792, 586, 743],
    [0.47, 0.093, 0.258, 0.035, 0.091, 830, 581, 747],
    [0.451, 0.094, 0.259, 0.026, 0.096, 861, 578, 749],
    [0.365, 0.1, 0.265, 0.01, 0.088, 957, 582, 744],
    [0.254, 0.107, 0.271, -0.003, 0.082, 1113, 588, 740],
    [0.213, 0.113, 0.276, 0.002, 0.079, 1162, 593, 735],
    [0.182, 0.116, 0.27, 0.013, 0.089, 1207, 590, 733],
    [0.156, 0.121, 0.276, 0.014, 0.081, 1252, 596, 735],
    [0.135, 0.126, 0.271, 0.004, 0.078, 1285, 601, 729],
    [0.091, 0.128, 0.27, 0.011, 0.084, 1304, 604, 729],
  ]
  for (const sign of [-1, 1]) {
    for (const front of [-1, 1]) {
      sheet.grid(
        levels.map(([y, left, right, z, depth, v, u0, u1]) => {
          const hip = T.MathUtils.smoothstep(y, 0.765, 0.843)
          return Array.from({ length: 13 }, (_, i) => {
            const t = i / 12
            const a = t * Math.PI - Math.PI / 2
            const f = T.MathUtils.lerp(
              0.5 + 0.5 * Math.sin(a),
              Math.sin((t * Math.PI) / 2),
              hip,
            )
            const x = left + (right - left) * f
            const d = T.MathUtils.lerp(
              Math.cos(a),
              Math.cos((t * Math.PI) / 2),
              hip,
            )
            const fold =
              0.005 *
              Math.sin(15 * t + 105 * y) *
              Math.exp(-65 * (y - 0.5) ** 2)
            return [
              [x * sign, y, z + front * (depth + fold) * d],
              512 + sign * (u0 + (u1 - u0) * f - 512),
              v,
            ]
          })
        }),
        sign !== front,
      )
    }
  }
  sheet.bake()
}
