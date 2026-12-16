import * as T from 'three'
import { group, mesh, V } from './models.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Both projections use pixel coordinates from the master art. Shared vertices
// let the painted features wrap from the face to the temples without a gap.
function painted(parent, tex, w, h, light, detail = 1) {
  const positions = [],
    uv = [],
    profile = [],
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
      out.push(line[k], [m.slice(0, 3), ...m.slice(3)])
    }
    out.push(line.at(-1))
    return out
  }
  const transpose = (arr) => arr[0].map((_, i) => arr.map((row) => row[i]))
  function grid(rows, reverse = false, subdivisions = detail) {
    // Subdivide the face twice and the larger garment panels once. A grid
    // shares its vertices, while UV seams retain independent samples.
    if (tex.userData.software) subdivisions = Math.max(0, subdivisions - 1)
    for (let n = 0; n < subdivisions; n++)
      rows = transpose(transpose(rows.map(refine)).map(refine))
    const first = positions.length / 3
    const stride = rows[0].length
    rows.forEach((row, j) =>
      row.forEach(([v, u, t, side, weight], i) => {
        if (side !== undefined) profile.push(side / w, weight)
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
    if (profile.length)
      geo.setAttribute('profile', new T.Float32BufferAttribute(profile, 2))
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

// Project the same skin scan from the front and the profile, feathering
// the transition across the cheekbones, temples and hairline. Reuse this
// sample for both illumination terms. Coordinates below are atlas pixels.
function complexion(skin, face, scale, rival) {
  const { material, geometry } = skin
  const { position } = geometry.attributes
  const { smoothstep, clamp } = T.MathUtils
  // Sculpt the cheeks, lips and jaw together. Use the undeformed scan as
  // the reference for both poses so the corners of the moustache follow.
  const smile = [],
    regret = [],
    speech = [],
    round = [],
    brows = []
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) / scale,
      x = Math.abs(u)
    const y = 408 - position.getY(i) / scale
    const z = 1360 - position.getZ(i) / scale
    const s = Math.sign(u),
      front = scale * (1 - smoothstep(z, 1160, 1320))
    const zone = (cx, cy, w, h) =>
      front * Math.exp(-(((x - cx) / w) ** 2 + ((y - cy) / h) ** 2))
    const corner = zone(108, 617, 87, 71) * smoothstep(x, 0, 101)
    const cheek = zone(163, 482, 96, 94)
    const lip = zone(0, 617, 90, 36)
    const jaw = zone(0, 705, 170, 115) * smoothstep(y, 607, 652)
    const brow = zone(112, 290, 116, 59)
    const inner = zone(60, 294, 57, 56)
    const lowerLid = zone(118, 418, 65, 25)
    const grin = corner * (1 + 0.056 * s)
    smile.push(
      s * (21 * grin + 4 * cheek),
      24 * grin + 19 * cheek + 4 * lowerLid - 9 * jaw + 12 * brow + 1.5 * lip,
      13 * cheek - 13 * grin - 6 * lip - 3 * jaw,
    )
    regret.push(
      -s * (9 * corner + 4 * inner),
      -14 * corner + 18 * inner - 8 * brow - 4 * cheek + 6 * jaw,
      10 * lip + 6 * corner - 4 * cheek,
    )
    const drop = zone(0, 701, 192, 154) * smoothstep(y, 596, 641)
    speech.push(-s * 3 * lip, -41 * drop + 5 * lip, -11 * drop + 5 * lip)
    round.push(-s * 17 * corner, -4 * corner, 15 * lip + 4 * corner)
    brows.push(0, (6 + 2 * s) * brow, 1.8 * brow)
  }
  geometry.morphTargetsRelative = true
  geometry.morphAttributes.position = [smile, regret, brows, speech, round].map(
    (delta) => new T.Float32BufferAttribute(delta, 3),
  )
  // Carry the light over the cheekbones as they lift. Store the change
  // from the rest normals, preserving the welded seam in the original.
  const surface = new T.BufferGeometry()
  surface.setIndex(geometry.index)
  surface.setAttribute('position', position)
  surface.computeVertexNormals()
  const rest = surface.attributes.normal.array.slice()
  geometry.morphAttributes.normal = geometry.morphAttributes.position.map(
    (delta) => {
      const posed = position.clone()
      for (let i = 0; i < rest.length; i++) posed.array[i] += delta.array[i]
      surface.setAttribute('position', posed)
      surface.computeVertexNormals()
      const change = surface.attributes.normal.clone()
      for (let i = 0; i < rest.length; i++) change.array[i] -= rest[i]
      return change
    },
  )
  skin.updateMorphTargets()
  if (!rival && !material.map.userData.software) hairStrands(skin, face, scale)
  const mouth = { value: 0 },
    purse = { value: 0 }
  face.userData.speak = (weight = 0, rounded = 0) => {
    purse.value = rounded
    skin.morphTargetInfluences[4] = rounded
    mouth.value = weight
    skin.morphTargetInfluences[3] = weight
  }
  const eyes = new T.Vector4()
  skin.userData.features = { eyes, mouth, purse, rival }
  face.userData.expression = (time, look, down, mood = 0, emphasis = 0) => {
    const pulse = (t) =>
      1 - smoothstep(Math.abs(t), 0.016, t < 0 ? 0.092 : 0.146)
    const beat = time % 9.63
    const glance = smoothstep(beat, 2.07, 2.16) - smoothstep(beat, 2.76, 2.86)
    const joy = clamp(mood, 0, 1)
    const disappointment = clamp(-mood, 0, 1)
    const weights = skin.morphTargetInfluences
    weights[0] = joy
    weights[1] = disappointment
    weights[2] =
      0.29 * Math.sin(time * 1.67) + 0.65 * glance - 0.1 * down + 1.7 * emphasis
    eyes.set(
      pulse(beat - 0.82) + pulse(beat - 4.3) + pulse(beat - 7.87),
      look + 3.7 * glance,
      down + disappointment * 3,
      joy,
    )
  }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.voiceOpen = mouth
    shader.uniforms.roundLip = purse
    shader.uniforms.rival = { value: rival ? 1 : 0 }
    shader.uniforms.eyes = { value: eyes }
    shader.vertexShader =
      `attribute vec2 profile;
      varying vec2 vProfile;
      varying vec3 atlas;
      varying vec3 restNormal;
    ` +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vProfile = profile;
      atlas = position/.00043;
      restNormal = normal;
    `,
      )
    shader.fragmentShader =
      `varying vec2 vProfile;
      varying vec3 atlas;
      varying vec3 restNormal;
      uniform vec4 eyes;
      uniform float voiceOpen;
      uniform float roundLip;
      uniform float rival;
    ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 pixel = vec2(vMapUv.x, 1.0 - vMapUv.y) * vec2(1774.,887.);
      float x = abs(pixel.x - 465.5);
      float y = pixel.y;
      float dx = x - 112.;
      vec2 st = vMapUv;
      float glint = 0.;
      if (abs(dx) < 60. && y > 332. && y < 431. && vProfile.y < .5) {
        // Close the upper lid first, with a shorter opposing lower lid arc.
        float lid = 375. + 0.005 * dx * dx;
        float open = max(0., 402. - 0.0025*dx*dx - lid);
        float squint = eyes.w * (1.-eyes.x);
        float edge = lid + open * (eyes.x * .85 + .09 * squint);
        float bottom = lid + open * (1. - .15 * eyes.x - .16 * squint);
        float eyelid = smoothstep(lid-42.,edge,y) - smoothstep(edge,bottom+.005,y);
        eyelid -= .15 * (smoothstep(edge,bottom+.005,y) - smoothstep(bottom,430.,y));
        float iris = (1.-smoothstep(14.,42.,abs(dx))) *
          (1.-smoothstep(10.,16.,abs(y-388.))) * (1.-eyes.x);
        st += vec2(-iris*eyes.y, eyelid * (edge-lid) + iris*eyes.z) / vec2(1774.,887.);
        vec2 pupil = vec2(sign(pixel.x-465.5)*dx - eyes.y, y-388.-eyes.z);
        glint = (1.-smoothstep(.8,3.7,length(pupil+vec2(5.,6.)))) *
          smoothstep(edge,edge+3.,y) * (1.-smoothstep(bottom-3.,bottom,y)) * (1.-eyes.x);
      }
      // Register the second head atlas to the shared eyes and jaw rig.
      float jawMask=smoothstep(490.,620.,y)*(1.-smoothstep(650.,830.,y));
      st+=rival*vec2(-10.,4.+17.*jawMask)/vec2(1774.,887.);
      float aperture = 18.*voiceOpen*(1.-smoothstep(20.,90.-35.*roundLip,x))*(1.-vProfile.y);
      float line = y-618.+rival*2.;
      st.y+=aperture*clamp(line*.4,-1.,1.)*(1.-smoothstep(12.,54.,abs(line)))/887.;
      vec4 skin = mix(texture2D(map, st),
        texture2D(map, vec2(vProfile.x - .012*rival, st.y)), clamp(vProfile.y,0.,1.));
      // Project the crown from above, where both side views go tangential.
      float crown = smoothstep(253.,354.,atlas.y) * (1.-smoothstep(103.,167.,atlas.z));
      crown = max(crown, smoothstep(310.,345.,atlas.y));
      vec2 top = vec2(1437.+.49*atlas.x-.14*atlas.z,99.-.21*atlas.z+.03*atlas.x);
      skin = mix(skin, texture2D(map,vec2(top.x/1774.,1.-top.y/887.)),crown);
      // Continue the hair grain across surfaces where the side projection
      // stretches into a stripe, particularly under the chin and at the nape.
      float beard = smoothstep(602.,704.,y) * smoothstep(.21,.83,-restNormal.y);
      vec2 chin = vec2(461.+atlas.x*.71,759.+(atlas.z-163.)*.42);
      vec3 whiskers = texture2D(map,vec2(chin.x/1774.,1.-chin.y/887.)).rgb;
      skin.rgb = mix(skin.rgb,whiskers*.29,beard*(1.-rival));
      float nape = smoothstep(1615.,1693.,1360.-atlas.z) *
        smoothstep(51.,145.,y)*(1.-smoothstep(608.,663.,y));
      vec2 rear = vec2(1592.+.22*atlas.x,57.+.81*y);
      vec3 grain = texture2D(map,vec2(rear.x/1774.,1.-rear.y/887.)).rgb;
      skin.rgb = mix(skin.rgb,grain*(1.-.43*smoothstep(365.,580.,y)),nape);
      skin.rgb += glint * vec3(.82,.89,1.);
      // Cast a soft contact shadow under the acetate rims.
      float shade = (1.-smoothstep(0.,13.,abs(y-359.+.0007*dx*dx))) +
        (1.-smoothstep(0.,10.,abs(y-458.+.00055*dx*dx)));
      skin.rgb *= 1.-.23*(1.-rival)*shade*smoothstep(0.,28.,x)*(1.-smoothstep(200.,231.,x))*(1.-vProfile.y);
      if(aperture>.15){
        float edge=1.-smoothstep(aperture-.65,aperture+1.6,abs(line));
        float tooth=(1.-smoothstep(-aperture*.46,-aperture*.30,line))*smoothstep(3.,11.,aperture)*(1.-.87*roundLip);
        vec3 cavity=mix(vec3(.051,.009,.009),vec3(.58,.46,.37),tooth);
        skin.rgb=mix(skin.rgb,cavity,edge);
      }
      diffuseColor *= skin;
    `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          'totalEmissiveRadiance *= skin.rgb;',
        )
  }
}

// A few tapered strands soften the silhouette of the cropped hair and
// beard. Each root inherits its triangle's motion when the jaw moves.
function hairStrands(skin, face, scale) {
  const { attributes, index, morphAttributes } = skin.geometry
  const points = [],
    colors = [],
    triangles = []
  const poses = morphAttributes.position.map(() => [])
  let seed = 147
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const dark = [0x291914, 0x39231c, 0x583c30, 0x674b3b, 0x876859]
  const grey = [0x291b16, 0x4c392e, 0x70574b, 0x89786c, 0xafa194]
  const strand = new T.Color()
  const a = V(),
    b = V(),
    c = V(),
    root = V(),
    normal = V(),
    bend = V(),
    end = V(),
    width = V()
  const delta = V()
  for (let k = 0; k < index.count; k += 3) {
    const i = index.getX(k)
    const y = 408 - attributes.position.getY(i) / scale
    const z = attributes.position.getZ(i) / scale
    const x = attributes.position.getX(i) / scale
    const beard = y > 707 && z > -10
    const crown = y < 95 || (y < 153 && z < 0)
    const temple = y < 374 && Math.abs(x) > 248 && z < 26
    if (!(beard || crown || temple) || random() > 0.24) continue
    const j = index.getX(k + 1),
      h = index.getX(k + 2)
    const t = random(),
      u = random() * (1 - t)
    const sample = (v, attr) =>
      v
        .copy(a.fromBufferAttribute(attr, i))
        .multiplyScalar(1 - t - u)
        .addScaledVector(b.fromBufferAttribute(attr, j), t)
        .addScaledVector(c.fromBufferAttribute(attr, h), u)
    sample(root, attributes.position)
    sample(normal, attributes.normal).normalize()
    const length = (beard ? 11 : crown ? 23 : 12) * (random() + 0.55)
    if (crown) end.set(0.65 + random(), -0.3, -0.6 - random())
    else end.set(random() - 0.5, -1, random() * 0.5 - 0.5)
    // Comb parallel to the scalp, lifting slightly along the middle.
    end
      .addScaledVector(normal, -end.dot(normal))
      .normalize()
      .multiplyScalar(length * scale)
    width
      .crossVectors(end, normal)
      .normalize()
      .multiplyScalar((0.57 + random() * 0.88) * scale)
    bend
      .copy(root)
      .addScaledVector(end, 0.45)
      .addScaledVector(normal, (2 + random() * 5) * scale)
    end.add(root).addScaledVector(normal, (random() * 5 - 2) * scale)
    root.addScaledVector(normal, -1.5 * scale)
    const first = points.length / 3
    strand.set((crown ? dark : grey)[Math.floor(random() * 5)])
    if (beard)
      strand.multiplyScalar(
        0.34 + 0.66 * T.MathUtils.smoothstep(normal.y, -0.95, -0.15),
      )
    for (const p of [root, bend, end]) {
      for (const sign of p === end ? [0] : [-1, 1]) {
        points.push(...a.copy(p).addScaledVector(width, sign).toArray())
        colors.push(strand.r, strand.g, strand.b)
      }
      width.multiplyScalar(0.73)
    }
    triangles.push(
      first,
      first + 1,
      first + 2,
      first + 1,
      first + 3,
      first + 2,
      first + 2,
      first + 3,
      first + 4,
    )
    morphAttributes.position.forEach((target, n) => {
      sample(delta, target)
      for (let m = 0; m < 5; m++) poses[n].push(delta.x, delta.y, delta.z)
    })
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(triangles)
  geo.morphTargetsRelative = true
  geo.morphAttributes.position = poses.map(
    (delta) => new T.Float32BufferAttribute(delta, 3),
  )
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  })
  material.forceSinglePass = true
  const strands = new T.Mesh(geo, material)
  strands.morphTargetInfluences = skin.morphTargetInfluences
  const detail = new T.LOD()
  detail.addLevel(strands, 0)
  detail.addLevel(new T.Group(), 2.3, 0.1)
  face.add(detail)
}

// Shape the two acetate rims, bridge and curved temples in a single mesh.
// The lenses are subtly convex, with the same highlight in the title view.
function glasses(g, pt, scale, probe) {
  const pieces = [],
    points = [],
    normals = []
  const pipe = (line, radius, n, loop = false) => {
    const curve = new T.CatmullRomCurve3(line, loop)
    pieces.push(new T.TubeGeometry(curve, n, radius * scale, 8, loop))
  }
  for (const s of [-1, 1]) {
    const lens = ([x, y]) =>
      V(...pt(s * x, y, 1050 + 0.00139 * x * x - 0.052 * (y - 375)))
    const outline = [
      [21, 351],
      [26, 337],
      [53, 331],
      [114, 329],
      [190, 332],
      [222, 337],
      [229, 346],
      [226, 378],
      [218, 422],
      [210, 433],
      [183, 437],
      [100, 438],
      [54, 435],
      [41, 429],
      [32, 404],
    ].map(lens)
    const path = new T.CatmullRomCurve3(outline, true)
    pipe(outline, 5.3, 56, true)
    const brow = outline.slice(0, 7)
    pipe(brow, 7.6, 21)
    const arm = [
      [227, 345, 1119],
      [242, 348, 1132],
      [258, 364, 1186],
      [274, 397, 1324],
      [273, 414, 1433],
      [268, 449, 1496],
      [259, 489, 1503],
    ].map(([x, y, z]) => V(...pt(s * x, y, z)))
    pipe(arm, 7.8, 21)
    const middle = lens([125, 385])
    middle.z += 0.002
    const rim = path.getPoints(48)
    for (let j = 0; j < 48; j++) {
      for (const p of [middle, rim[j], rim[j + 1]]) {
        points.push(...p.toArray())
        normals.push(
          ...V(
            (p.x - middle.x) * 3.4 + s * 0.32,
            (p.y - middle.y) * 3.4 + 0.05,
            1,
          )
            .normalize()
            .toArray(),
        )
      }
    }
  }
  pipe(
    [
      [-28, 350, 1051],
      [-15, 346, 1048],
      [0, 345, 1047],
      [15, 346, 1048],
      [28, 350, 1051],
    ].map((a) => V(...pt(...a))),
    8,
    12,
  )
  mesh(
    g,
    mergeGeometries(pieces),
    new T.MeshPhongMaterial({
      color: 0x201713,
      specular: 0x989089,
      shininess: 66,
    }),
  )
  const glass = new T.BufferGeometry()
  glass.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  glass.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  // Keep the front of each lens facing the wearer’s gaze.
  const index = []
  for (let i = 0; i < points.length / 3; i += 3) {
    if (i < points.length / 6) index.push(i, i + 1, i + 2)
    else index.push(i, i + 2, i + 1)
  }
  glass.setIndex(index)
  const m = mesh(
    g,
    glass,
    new T.MeshPhongMaterial({
      color: 0x465369,
      specular: 0xcddbea,
      shininess: 57,
      envMap: probe || null,
      combine: T.AddOperation,
      reflectivity: 0.72,
      transparent: true,
      opacity: 0.078,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  // Reflections rise at grazing angles, leaving the eyes clear head-on.
  m.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float angle = clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
      diffuseColor.a += .36*pow(1.-angle,3.);
      #include <opaque_fragment>
    `,
    )
  }
  m.castShadow = m.receiveShadow = false
}

// Project the underside of the jaw onto the neck in head space. The
// contact darkens as the chin drops and travels with the head on a turn.
function jawShadow(throat, face) {
  const jawSpace = new T.Matrix4()
  throat.onBeforeRender = () => {
    jawSpace.copy(face.matrixWorld).invert().multiply(throat.matrixWorld)
  }
  throat.material.onBeforeCompile = (shader) => {
    shader.uniforms.jawSpace = { value: jawSpace }
    shader.vertexShader =
      `
      uniform mat4 jawSpace;
      varying vec3 jaw;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      jaw = (jawSpace * vec4(position,1.)).xyz / .00043;
    `,
      )
    shader.fragmentShader =
      'varying vec3 jaw;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float edge = 755. + .57*jaw.z - .0011*jaw.z*jaw.z - .0015*jaw.x*jaw.x;
        float gap = 408. - jaw.y - edge;
        float shade = 1. - smoothstep(-15.,104.,gap);
        diffuseColor.rgb *= mix(vec3(1.),vec3(.30,.26,.24),shade);
      `,
      )
  }
}

export function head(parent, tex, probe, throat, rival = false) {
  const g = group(parent, 0, 1.658, 0.145)
  const scale = 0.00043
  g.scale.set(rival ? 0.814 : 0.846, rival ? 0.799 : 0.767, 0.787)
  const pt = (x, y, side) => [
    x * scale,
    (408 - y) * scale,
    (1360 - side) * scale,
  ]
  const sheet = painted(g, tex, 1774, 887, 0.69, 2)
  // Height, face half-width, rear contour, then profile depths from
  // midline out along the bridge, eye sockets, cheekbones and temples.
  const rows = [
    [12, 0, 1353, 1353, 1353, 1353, 1353, 1353, 1353, 1353],
    [24, 85, 1452, 1265, 1267, 1271, 1279, 1286, 1299, 1319],
    [48, 140, 1525, 1224, 1227, 1232, 1243, 1253, 1272, 1302],
    [95, 193, 1591, 1185, 1187, 1190, 1194, 1206, 1238, 1281],
    [132, 225, 1633, 1178, 1179, 1182, 1189, 1208, 1236, 1271],
    [188, 257, 1672, 1147, 1149, 1153, 1161, 1179, 1224, 1284],
    [275, 281, 1695, 1098, 1100, 1101, 1109, 1138, 1204, 1280],
    [313, 284, 1706, 1075, 1078, 1087, 1095, 1123, 1183, 1270],
    [353, 281, 1710, 1081, 1094, 1110, 1116, 1136, 1197, 1276],
    [390, 274, 1708, 1070, 1101, 1121, 1128, 1148, 1206, 1290],
    [431, 262, 1702, 1042, 1084, 1104, 1110, 1130, 1182, 1293],
    [472, 257, 1690, 1016, 1046, 1092, 1096, 1115, 1172, 1296],
    [506, 253, 1679, 992, 1004, 1062, 1092, 1121, 1175, 1300],
    [536, 247, 1663, 1009, 1029, 1069, 1088, 1117, 1189, 1301],
    [557, 243, 1650, 1041, 1050, 1068, 1088, 1113, 1187, 1302],
    [599, 238, 1630, 1037, 1042, 1052, 1076, 1121, 1197, 1302],
    [618, 236, 1617, 1048, 1051, 1063, 1084, 1123, 1198, 1300],
    [640, 234, 1583, 1040, 1044, 1062, 1082, 1115, 1189, 1287],
    [681, 229, 1512, 1048, 1051, 1061, 1084, 1121, 1179, 1252],
    [729, 215, 1421, 1023, 1028, 1041, 1067, 1110, 1155, 1206],
    [770, 193, 1330, 1011, 1016, 1029, 1051, 1081, 1124, 1163],
    [810, 161, 1254, 1026, 1030, 1036, 1055, 1076, 1107, 1138],
    [840, 107, 1188, 1055, 1058, 1065, 1073, 1085, 1101, 1119],
    [853, 59, 1159, 1092, 1095, 1097, 1101, 1106, 1110, 1116],
    [859, 0, 1128, 1128, 1128, 1128, 1128, 1128, 1128, 1128],
  ]
  const widths = [0, 0.137, 0.26, 0.435, 0.63, 0.816, 0.93]
  for (const s of [-1, 1]) {
    const surface = []
    for (const [y, half, back, ...depth] of rows) {
      const center =
        y < 95 ? 431 : y < 188 ? 447 : y <= 275 ? 459 : y < 600 ? 467 : 460
      const v = Math.max(23, Math.min(839, y))
      const edge =
        y === 24
          ? 71
          : y === 48
            ? 103
            : y === 95
              ? 156
              : y === 132
                ? 183
                : y === 188
                  ? 228
                  : y === 840
                    ? 68
                    : y === 853
                      ? 35
                      : y > 700
                        ? half * 0.843
                        : half * 0.933
      const q = depth.at(-1)
      const shift =
        y < 95
          ? 0
          : y === 95
            ? 31
            : y <= 353
              ? 70
              : y <= 390
                ? 49
                : y <= 431
                  ? 23
                  : y < 710
                    ? 9
                    : 0
      const pair = (w, z, weight) => [
        pt(s * half * w, y, z),
        center + s * edge * w,
        v,
        z +
          shift * T.MathUtils.clamp((back - z) / (back - q || 1), 0, 1.1) -
          12 * T.MathUtils.smoothstep(z, q, back),
        weight,
      ]
      const row = widths.map((f, i) =>
        pair(f, depth[i], T.MathUtils.smoothstep(f, 0.69, 0.989)),
      )
      for (const [fraction, w] of [
        [0.21, 1],
        [0.44, 0.969],
        [0.68, 0.85],
        [0.88, 0.57],
        [0.972, 0.3],
        [1, 0],
      ]) {
        row.push(pair(w, q + (back - q) * fraction, 1))
      }
      surface.push(row)
    }
    sheet.grid(surface, s < 0)
    // Angle the outer rim away from the skull. The lobe tapers toward
    // the jaw and the central concha sits in a shallow recess.
    sheet.grid(
      Array.from({ length: 10 }, (_, j) => {
        const lat = (j / 9 - 0.5) * Math.PI,
          r = Math.cos(lat)
        return Array.from({ length: 17 }, (_, k) => {
          const a = (k * Math.PI) / 8
          const y = 508 + 100 * Math.sin(lat)
          const z = 1442 + 78 * r * Math.cos(a) - 16 * Math.sin(lat)
          const fold = Math.max(0, r * Math.sin(a))
          const x =
            244 + 58 * r * Math.sin(a) + 22 * r * Math.cos(a) - 23 * fold ** 7
          const u = 1448 + (z - 1442) * 0.9
          return [pt(s * x, y, z), u, y, u, 1]
        })
      }),
      s < 0,
      1,
    )
  }
  complexion(sheet.bake(), g, scale, rival)
  if (!rival) glasses(g, pt, scale, probe)
  if (throat) jawShadow(throat, g)
  g.rotation.order = 'YXZ'
  return g
}

function shirt(parent, tex) {
  const sheet = painted(parent, tex, 1312, 1199, 0.45)
  // Centreline height, width, depth, centre, atlas row and width. Leave the
  // placket open and turn its edge inwards toward the base of the neck.
  const bands = [
    [1.498, 0.095, 0.09, 0.102, 85, 140, 131],
    [1.464, 0.154, 0.118, 0.088, 155, 213, 103],
    [1.441, 0.209, 0.126, 0.081, 199, 302, 68],
    [1.422, 0.234, 0.132, 0.081, 235, 343, 28],
    [1.404, 0.249, 0.141, 0.074, 276, 389, 0],
    [1.38, 0.255, 0.148, 0.069, 314, 406, 0],
    [1.3, 0.228, 0.16, 0.056, 476, 378, 0],
    [1.2, 0.209, 0.151, 0.043, 674, 355, 0],
    [1.129, 0.202, 0.143, 0.026, 829, 354, 0],
    [1.052, 0.211, 0.156, 0.009, 984, 365, 0],
    [1.018, 0.206, 0.147, 0.002, 1072, 365, 0],
    [1, 0.194, 0.14, -0.006, 1121, 338, 0],
    [0.939, 0.194, 0.14, -0.012, 1180, 338, 0],
  ]
  for (const s of [-1, 1]) {
    const front = [],
      back = [],
      fold = []
    for (const [y, w, d, z, v, width, opening] of bands) {
      const section = (a) => [
        s * w * Math.sin(a),
        y - (v < 316 ? 0.015 * Math.sin(a) ** 2 : 0),
        z +
          d * Math.cos(a) +
          0.005 *
            Math.sin(a * 6.4 + y * 12) *
            Math.sin(a) ** 2 *
            T.MathUtils.smoothstep(y, 0.994, 1.09),
      ]
      const angles = [
        0,
        0.088,
        0.17,
        0.29,
        0.4,
        0.6,
        0.82,
        1.07,
        1.31,
        1.47,
        Math.PI / 2,
      ]
      const first = Math.asin(opening / width)
      const row = angles.map((angle) => {
        const a = T.MathUtils.lerp(first, Math.PI / 2, (angle * 2) / Math.PI)
        return [section(a), 657 + s * width * Math.sin(a), v]
      })
      front.push(row)
      if (v <= 276) {
        const [[x, h, q], u] = row[0]
        fold.push([
          row[0],
          [[x * 0.98, h - 0.002, q - 0.003], u + s * 4, v + 2],
          [[x * 0.67, h - 0.008, q - 0.044], u + s * 9, v + 5],
        ])
      }
      back.push(
        angles.map((a) => [
          section(Math.PI - a),
          v < 550
            ? 341 + 232 * Math.sin(a)
            : v < 1100
              ? 657 + s * width * Math.sin(a)
              : 330 + 201 * Math.sin(a),
          v < 550 ? 478 + v * 0.34 : v,
        ]),
      )
    }
    sheet.grid(front, s < 0)
    sheet.grid(fold, s > 0)
    sheet.grid(back, s > 0)
    // A turned collar stands proud of the shoulder, with a dark inner edge.
    sheet.grid(
      [
        [1.459, 0.075, 0.103, 0.065, 55],
        [1.5, 0.081, 0.103, 0.094, 33],
        [1.501, 0.094, 0.103, 0.097, 35],
        [1.492, 0.11, 0.098, 0.108, 34],
        [1.47, 0.134, 0.09, 0.131, 65],
        [1.456, 0.15, 0.088, 0.144, 89],
      ].map(([y, w, z, d, v]) =>
        Array.from({ length: 12 }, (_, i) => {
          const a = (i * Math.PI * 0.676) / 11
          return [
            [
              s * w * Math.sin(a),
              y -
                0.014 * Math.sin(a) ** 2 -
                0.022 * T.MathUtils.smoothstep(i, 8, 11),
              z - d * Math.cos(a),
            ],
            657 + (s * 103 * i) / 11,
            v,
          ]
        }),
      ),
      s > 0,
    )
  }
  return sheet.bake()
}

// Turn the cloth from the shoulder seam into the upper arm. The first
// rings stay with the collarbone and the last ones follow the elbow.
export function sleeve(parent, tex, side) {
  // Distance toward the elbow, outward, down, radius, atlas row, rotation.
  const rings = [
    [0, -0.067, 0.034, 0.073, 345, 0],
    [0.01, -0.048, 0.033, 0.078, 371, 0.05],
    [0.026, -0.029, 0.028, 0.082, 393, 0.135],
    [0.059, -0.014, 0.024, 0.085, 409, 0.27],
    [0.107, -0.003, 0.018, 0.087, 426, 0.46],
    [0.165, 0.004, 0.012, 0.089, 444, 0.67],
    [0.234, 0.005, 0.007, 0.09, 464, 0.84],
    [0.304, 0.003, 0.003, 0.089, 484, 0.96],
    [0.39, 0, 0, 0.088, 510, 1],
    [0.495, 0, 0, 0.085, 542, 1],
    [0.602, 0, 0, 0.083, 571, 1],
    [0.681, 0, 0, 0.079, 611, 1],
    [0.71, 0, 0, 0.077, 641, 1],
    [0.719, 0, 0, 0.076, 657, 1],
    [0.728, 0, 0, 0.078, 667, 1],
    [0.81, 0, 0, 0.075, 746, 1],
    [0.822, 0, 0, 0.072, 750, 1],
    [0.812, 0, 0, 0.05, 682, 1],
  ]
  const n = 28
  const circle = Array.from({ length: n }, (_, i) => [
    Math.cos((i * 2 * Math.PI) / n),
    Math.sin((i * 2 * Math.PI) / n),
  ])
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(
    new Float32Array(rings.length * n * 3),
    3,
  ).setUsage(T.DynamicDrawUsage)
  const uv = [],
    indices = [],
    colors = []
  for (const [j, [t, , , , v]] of rings.entries()) {
    for (const [i, [u, d]] of circle.entries()) {
      const k = j * n + i,
        next = j * n + ((i + 1) % n)
      if (j) indices.push(k - n, next - n, k, next - n, next, k)
      const trim = T.MathUtils.smoothstep(v, 510, 655)
      uv.push(
        (137 + u * 62 + d * 44 + 4 * Math.sin(3 * d)) / 1312,
        1 - (v - (29 * u + 28 * d) * (1 - trim) + 8 * u * trim) / 1199,
      )
      const shade =
        1 -
        0.14 * Math.exp(-((t - 0.06) ** 2) / 0.0022) -
        0.115 * (1 - T.MathUtils.smoothstep(u, -0.99, 0.1)) * (1 - t) -
        (v === 682 ? 0.45 : 0)
      colors.push(shade, shade, shade)
    }
  }
  geo.setAttribute('position', pos)
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute(
    'normal',
    new T.BufferAttribute(new Float32Array(pos.array.length), 3).setUsage(
      T.DynamicDrawUsage,
    ),
  )
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.boundingSphere = new T.Sphere(V(-0.32, 1.28, 0.28), 1)
  const fabric = new T.MeshPhongMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xffffff,
    emissiveIntensity: 0.189,
    color: new T.Color().setScalar(0.766),
    vertexColors: true,
    specular: 0x0d0b09,
    shininess: 21,
    side: T.DoubleSide,
  })
  mesh(parent, geo, fabric).receiveShadow = false
  const outward = V(),
    up = V(),
    delta = V(),
    axis = V(),
    width = V(),
    depth = V(),
    point = V(),
    center = V()
  const rotation = new T.Quaternion(),
    turn = new T.Quaternion()
  return (shoulder, elbow, torso) => {
    outward.set(side, 0, 0).applyQuaternion(torso)
    up.set(0, 1, 0).applyQuaternion(torso)
    delta.subVectors(elbow, shoulder)
    turn.setFromUnitVectors(outward, axis.copy(delta).normalize())
    let k = 0
    for (const [t, out, drop, r, , weight] of rings) {
      center
        .copy(shoulder)
        .addScaledVector(delta, t)
        .addScaledVector(outward, out)
        .addScaledVector(up, -drop)
      rotation.identity().slerp(turn, weight)
      width.copy(up).applyQuaternion(rotation)
      axis.copy(outward).applyQuaternion(rotation)
      depth.crossVectors(axis, width)
      for (const [u, d] of circle) {
        point
          .copy(center)
          .addScaledVector(width, u * r * (0.94 + 0.06 * weight))
          .addScaledVector(depth, d * r * (1.04 - 0.04 * weight))
        pos.setXYZ(k++, point.x, point.y, point.z)
      }
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }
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
              512 +
                sign *
                  (u0 +
                    (u1 - u0) * f -
                    512 +
                    (sign < 0 ? 24 : 4) *
                      (1 - f) *
                      T.MathUtils.smoothstep(v, 260, 580) -
                    4 * f),
              v,
            ]
          })
        }),
        sign !== front,
      )
    }
  }
  return sheet.bake()
}

// Seamless cloth from the fixed shoes through the knees and hips up to
// the turning shoulders. Shadow and colour passes use the same skeleton.
export function outfit(body, waist, tex, feet) {
  const knees = [-1, 1].map((s) => group(body, s * 0.166, 0.506, 0.045))
  const hips = group(body, 0, 0.947, 0)
  const jacket = shirt(body, tex.polo),
    pants = trousers(body, tex.trousers)
  body.updateWorldMatrix(true, true)
  const bones = new T.Skeleton([...feet, ...knees, hips, waist])
  for (const panel of [jacket, pants]) {
    const { geometry, material } = panel
    const positions = geometry.attributes.position
    const index = [],
      weight = []
    for (let i = 0; i < positions.count; i++) {
      const y = positions.getY(i)
      const knee = T.MathUtils.smoothstep(y, 0.122, 0.491)
      const hip = T.MathUtils.smoothstep(y, 0.496, 0.868)
      const spine = T.MathUtils.smoothstep(y, 0.985, 1.27)
      const leg = positions.getX(i) < 0 ? 0 : 1
      index.push(leg, leg + 2, 4, 5)
      weight.push(1 - knee, knee - hip, hip - spine, spine)
    }
    geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(index, 4))
    geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weight, 4))
    const clothing = new T.SkinnedMesh(geometry, material)
    clothing.bind(bones, body.matrixWorld)
    clothing.castShadow = true
    clothing.frustumCulled = false
    body.remove(panel)
    body.add(clothing)
  }
  jacket.geometry.addEventListener('dispose', () => bones.dispose())
  return (weight, flex, twist, step) => {
    hips.position.copy(waist.position)
    hips.rotation.set(0.07 * flex, twist, -0.035 * weight, 'YXZ')
    for (let i = 0; i < 2; i++) {
      const side = 2 * i - 1
      const foot = feet[i]
      const [stride, lift] = step?.[i] ?? [0, 0]
      foot.position.set(side * 0.2, lift, stride)
      foot.rotation.x = -lift * 1.9
      const load = flex + 0.28 * side * weight + lift * 8
      knees[i].position.set(
        side * (0.166 + 0.011 * flex) + 0.021 * weight,
        0.506 - 0.01 * load + lift * 0.72,
        0.045 + 0.029 * load + stride * 0.58 + waist.position.z * 0.42,
      )
      knees[i].rotation.set(0.06 * load, twist * 0.4, -0.042 * weight)
    }
  }
}
