import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'
import { V, mesh, group, box, rod, texture, rng, batch } from './models.js'
import { court } from './court.js'

const daylight = [
  {
    sky: 0xc5e0ff,
    ground: 0xffe5bd,
    sun: 0xffe5bd,
    power: 3.75,
    dir: [-13, 14, -8],
    center: -0.062,
    base: 0.751,
  },
  {
    sky: 0xffecd4,
    ground: 0xffd3ac,
    sun: 0xffc783,
    power: 3.9,
    dir: [-14, 9, -6],
    center: 0.25,
    base: 0.752,
  },
  {
    sky: 0xe6d7ff,
    ground: 0xffb289,
    sun: 0xff9860,
    power: 5.18,
    dir: [-8, 5, -15],
    center: -0.115,
    base: 0.716,
  },
]

// The distant tree line is a continuous cylindrical projection. Blend the
// return views into the first and last trees of the landmark panorama.
function horizon(scene, index, front, garden) {
  const p = daylight[index]
  const geo = new T.CylinderGeometry(57, 57, 78, 160, 1, true)
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: {
      blur: { value: 0 },
      front: { value: front },
      garden: { value: garden },
      center: { value: p.center },
      base: { value: p.base },
      gardenBase: { value: [0.86, 0.828, 0.851][index] },
      row: { value: index },
      high: { value: new T.Color(index === 2 ? 0x515593 : 0x2682d5) },
    },
    vertexShader: `varying vec3 world;void main(){world=position;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 world;uniform sampler2D front,garden;
    uniform float center,base,gardenBase,row,blur;uniform vec3 high;
    void main(){
      float a=atan(world.x,-world.z)-center;
      float az=atan(sin(a),cos(a));
      float h=world.y/57.;
      float u=az/1.94+.5;
      float v=1.-base+h*1.53;
      v-=.18*smoothstep(.68,1.16,v);
      vec3 mainColor=texture2D(front,vec2(clamp(u,.002,.998),min(.997,v)),blur).rgb;
      float edge=smoothstep(.820,.958,abs(az));
      float theta=mod(az+6.283185,6.283185);
      float travel=(theta-.789)*3./(6.283185-1.578);
      float gu=.025+.95*(1.-abs(mod(travel,2.)-1.));
      float gv=1.-gardenBase+h*1.76;
      gv-=.18*smoothstep(.68,1.16,gv);
      vec3 sides=texture2D(garden,vec2(gu,(2.-row+clamp(gv,.01,.991))/3.),blur).rgb;
      mainColor=mix(mainColor,high,smoothstep(.82,.997,v));
      sides=mix(sides,high,smoothstep(.78,.988,gv));
      vec3 sky=mix(mainColor,sides,edge);
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`,
  })
  const backdrop = mesh(scene, geo, mat)
  backdrop.castShadow = backdrop.receiveShadow = false
  // Keep the sky above the cylinder covered during the low-angle introduction.
  scene.background = mat.uniforms.high.value
  return mat.uniforms.blur
}

// Bake changes in grass density and light filtering through the trees once.
// R holds shade, G holds broad changes in colour and B holds finer variation.
// Keeping these separate from the repeating grass tile avoids a visible grid.
function lawnLight(index) {
  const size = 384
  const random = rng(4971 + index)
  const pattern = new Float32Array(size * size)
  function octave(count, gain) {
    const stride = count + 1
    const values = new Float32Array(stride * stride)
    for (let j = 0; j < values.length; j++) values[j] = random() - 0.5
    for (let y = 0; y < size; y++) {
      const v = (y * count) / size
      const iy = Math.floor(v)
      const dy = v - iy
      const fy = dy * dy * (3 - 2 * dy)
      for (let x = 0; x < size; x++) {
        const u = (x * count) / size
        const ix = Math.floor(u)
        const dx = u - ix
        const fx = dx * dx * (3 - 2 * dx)
        const a = iy * stride + ix
        const b = a + stride
        const lo = values[a] * (1 - fx) + values[a + 1] * fx
        const hi = values[b] * (1 - fx) + values[b + 1] * fx
        pattern[y * size + x] += gain * (lo * (1 - fy) + hi * fy)
      }
    }
  }
  const pixels = new Uint8ClampedArray(size * size * 4)
  octave(12, 0.78)
  octave(27, 0.45)
  for (let i = 0; i < pattern.length; i++) {
    pixels[i * 4 + 1] = 255 * (0.5 + pattern[i])
  }
  pattern.fill(0)
  octave(54, 0.69)
  octave(142, 0.49)
  octave(308, 0.47)
  for (let i = 0; i < pattern.length; i++) {
    const x = ((i % size) / size - 0.5) * 36
    const z = (Math.floor(i / size) / size - 0.5) * 36
    const moist = pixels[i * 4 + 1] / 255 - 0.5
    const grain = pattern[i]
    // Interrupt the tree shadows with gaps between clusters of leaves.
    const edge = Math.max(
      -x - 6.9 + Math.cos(z * 0.62) * 2.45,
      z - 12.7 - Math.sin(x * 0.55) * 2.25,
      -z - 13.9 + Math.sin(x * 0.65) * 2.35,
      x - 10.7 + Math.cos(z * 0.46) * 2,
    )
    const shade = 0.48 + Math.min(1.3, edge * 0.37) + moist * 1.6 + grain * 1.72
    pixels[i * 4] = 255 * shade
    pixels[i * 4 + 2] = 255 * (0.5 + grain)

    // The most recent pass of the mower leaves a stronger sheen. Bake both
    // directions into the alpha channel so the same mip levels filter the
    // light and the cut as the camera drops to turf level.
    const wobble = 0.052 * moist + 0.026 * grain
    const along = x * 0.902 + z * 0.432
    const across = z * 0.902 - x * 0.432
    const pass = (v) => Math.max(-1, Math.min(1, 6.2 * Math.sin(v)))
    const stripe = pass((along + wobble) * 2.01)
    const cross = pass((across + wobble) * 2.01)
    pixels[i * 4 + 3] = 127.5 + 78 * stripe + 46 * cross
  }
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), size, size)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

function ground(scene, index, turf, mobile) {
  turf.wrapS = turf.wrapT = T.RepeatWrapping
  turf.anisotropy = mobile ? 2 : 8
  turf.repeat.set(108, 108)
  const grass = new T.MeshLambertMaterial({ map: turf })
  const light = lawnLight(index)
  grass.addEventListener('dispose', () => light.dispose())
  grass.onBeforeCompile = (shader) => {
    shader.uniforms.lawnLight = { value: light }
    shader.vertexShader =
      'varying vec2 lawn;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlawn=vec2(position.x,-position.y);',
      )
    shader.fragmentShader =
      'varying vec2 lawn;uniform sampler2D lawnLight;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
      vec4 lightMapSample = texture2D(lawnLight, lawn/36.0+0.5);
      vec2 border = abs(lawn) - vec2(9.05,13.05);
      float edge = max(border.x, border.y);
      float fringe = smoothstep(-0.05,0.9,edge);
      float range = length(vViewPosition);

      // Bent grass catches the light differently looking along each pass.
      // Widen the transitions in the distance so the cut never shimmers.
      vec2 bladeUV = mat2(.36,.48,-.48,.36) * vMapUv;
      vec3 coarse = texture2D(map, bladeUV).rgb;
      vec3 albedo = mix(diffuseColor.rgb, coarse, .29+.22*fringe);
      float moist = lightMapSample.g-.5;
      float grain = lightMapSample.b-.5;
      float field = 1.-smoothstep(-.75,-.59,edge);
      float nap = lightMapSample.a-.5;
      float stripes = nap*field*mix(.68,1.,smoothstep(.52,1.45,cameraPosition.y));
      albedo *= vec3(.55,.815,1.82) + vec3(.30,.045,-.29)*moist;
      albedo += vec3(.012,.013,.024);
      albedo = mix(albedo, vec3(.089,.187,.050),.10*(1.-smoothstep(1.,2.8,range)));
      albedo *= 1. + moist*.24+grain*.23+stripes*vec3(.57,.40,.25);
      albedo *= mix(vec3(1.),vec3(.81,.78,.78),fringe);
      albedo *= mix(vec3(1.),vec3(.26,.438,.75),lightMapSample.r);
      albedo *= .67+.33*smoothstep(0.,.18,abs(edge));
      albedo *= 1.-.68*smoothstep(3.85,5.56,edge+.54*grain);
      diffuseColor.rgb=albedo;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        outgoingLight = mix(outgoingLight, vec3(.56,.62,.51),.147*smoothstep(6.,48.,range));
        #include <opaque_fragment>`,
        )
  }
  const plane = mesh(scene, new T.PlaneGeometry(118, 118, 8, 8), grass)
  plane.rotation.x = -Math.PI / 2
  plane.castShadow = false
  return light
}

export function softShadow(parent, width, depth, opacity = 0.5) {
  const shape = texture(64, 64, (c) => {
    const gradient = c.createRadialGradient(32, 32, 1, 32, 32, 32)
    gradient.addColorStop(0, '#07130fff')
    gradient.addColorStop(0.3, '#08160ddb')
    gradient.addColorStop(0.58, '#0b170e72')
    gradient.addColorStop(1, '#17120000')
    c.fillStyle = gradient
    c.fillRect(0, 0, 64, 64)
  })
  const m = mesh(
    parent,
    new T.PlaneGeometry(width, depth),
    new T.MeshBasicMaterial({
      map: shape,
      transparent: true,
      opacity,
      depthWrite: false,
    }),
  )
  m.rotation.x = -Math.PI / 2
  m.position.y = 0.003
  m.castShadow = false
  return m
}

// The patch is centred just ahead of the tracking camera. The roots remain
// fixed in lawn coordinates, even when the camera turns. Both height and
// width fade out before a leaf is recycled behind the player.
function blades(scene, mobile, light) {
  const contacts = new T.Vector4(99, 99, 99, 99)
  const g = new T.BufferGeometry()
  const random = rng(600)
  const pairs = mobile ? 6600 : 11200
  const vertices = pairs * 6
  const pos = new T.Float32BufferAttribute(vertices * 3, 3)
  const roots = new T.Float32BufferAttribute(vertices * 2, 2)
  const tints = new T.Float32BufferAttribute(vertices * 3, 3)
  const normals = new T.Float32BufferAttribute(vertices * 3, 3)
  let j = 0
  for (let i = 0; i < pairs; i++) {
    const x = random() * 1.72,
      z = random() * 1.72
    const angle = random() * Math.PI * 2
    for (const sign of [-1, 1]) {
      const h = 0.006 + random() * 0.01
      const a = angle + sign * (0.26 + random() * 0.51)
      const dx = Math.sin(a),
        dz = Math.cos(a)
      const width = 0.00162 + random() * 0.0021
      const d = h * (0.2 + random() * 0.54)
      const tone = 0.6 + random() * 0.75
      pos.setXYZ(j, -dz * width, 0, dx * width)
      pos.setXYZ(j + 1, dz * width, 0, -dx * width)
      pos.setXYZ(j + 2, dx * d, h, dz * d)
      tints.setXYZ(j, 0.023, 0.054, 0.009)
      tints.setXYZ(j + 1, 0.045, 0.081, 0.019)
      tints.setXYZ(j + 2, 0.18 * tone, 0.367 * tone, 0.066 * tone)
      for (let k = 0; k < 3; k++) {
        roots.setXY(j, x, z)
        normals.setY(j, 1)
        j++
      }
    }
  }
  g.setAttribute('position', pos)
  g.setAttribute('root', roots)
  g.setAttribute('color', tints)
  g.setAttribute('normal', normals)
  const mat = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.lawnLight = { value: light }
    shader.uniforms.contacts = { value: contacts }
    shader.vertexShader =
      'attribute vec2 root;uniform sampler2D lawnLight;uniform vec4 contacts;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec2 forward=-vec2(viewMatrix[0].z,viewMatrix[2].z);
        vec2 center=cameraPosition.xz+forward*1.24;
        vec2 delta=mod(root-center+.86,1.72)-.86;
        vec2 base=center+delta;
        float fade=(1.-smoothstep(.55,.85,length(delta))) * (1.-smoothstep(.86,1.5,cameraPosition.y));
        float nearest=min(distance(base,contacts.xy),distance(base,contacts.zw));
        // The centre of the ball presses the turf flat. Leaves near its
        // perimeter need the same dark contact shadow as the ground.
        transformed*=fade*smoothstep(.013,.060,nearest);
        transformed.xz+=base;
        vColor.rgb*=mix(.14,1.,smoothstep(.053,.16,nearest));
        vColor.rgb*=mix(vec3(1.),vec3(.26,.438,.75),texture2D(lawnLight,base/36.+.5).r);`,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal*=faceDirection;',
    )
  }
  const tips = mesh(scene, g, mat)
  tips.frustumCulled = false
  tips.castShadow = false
  tips.onBeforeRender = (_renderer, _scene, camera) => {
    g.setDrawRange(0, camera.position.y >= 1.5 ? 0 : Infinity)
  }
  return (balls) => {
    if (balls)
      contacts.set(balls[0].x, balls[0].z, balls[1]?.x ?? 99, balls[1]?.z ?? 99)
  }
}

// Two staggered borders give the distant panorama a moving foreground.
// One small cutout texture supplies both rings of foliage.
function borders(scene, index) {
  const flowers = [
    ['#ed4064', '#ff9ab0', '#f5f3d4', '#bf183e'],
    ['#dd4d21', '#ffc045', '#f7e0b4', '#aa301b'],
    ['#855585', '#c896b9', '#ecd4c6', '#d9b986'],
  ][index]
  const foliage = texture(1536, 144, (c, r) => {
    const greens =
      index === 2
        ? ['#354532', '#5d6736', '#7f7749', '#b19b58']
        : ['#213c21', '#3e5a28', '#587529', '#91a13d']
    const dot = (x, y, r, col) => {
      c.fillStyle = col
      c.beginPath()
      c.arc(x, y, r, 0, 2 * Math.PI)
      c.fill()
    }
    for (let row = 0; row < 3; row++) {
      for (let x = -20; x < 1590; x += 26 + r() * 26) {
        const y = 100 + 14 * row + Math.sin(x * 0.035) * 13 - r() * 23
        const radius = 22 + 22 * r()
        const flower = flowers[Math.floor(r() * flowers.length)]
        dot(x, y, radius, '#1b3116')
        for (let n = 0; n < 175; n++) {
          const a = r() * 6.28
          const d = Math.sqrt(r()) * radius
          const px = x + d * Math.cos(a),
            py = y + d * Math.sin(a)
          const light = Math.min(
            3,
            Math.max(
              0,
              Math.floor(((y - py) / radius) * 2.4 + 0.4 + r() * 1.3),
            ),
          )
          dot(px, py, 1 + 2.75 * r(), greens[light])
          if (row === 2 && r() < 0.24 && light > 0) {
            dot(px, py, 2.6, flower)
            dot(px - 1, py - 1, 1.25, flowers[2])
          }
        }
      }
    }
    const shade = c.createLinearGradient(0, 82, 0, 144)
    shade.addColorStop(0, '#06170c00')
    shade.addColorStop(1, '#06170ceb')
    c.globalCompositeOperation = 'source-atop'
    c.fillStyle = shade
    c.fillRect(0, 0, 1536, 144)
  })
  foliage.wrapT = T.ClampToEdgeWrapping
  const strips = []
  for (const side of [-1, 1]) {
    for (let layer = 0; layer < 2; layer++) {
      const h = (layer ? 2.14 : 1.14) * (index === 2 ? 0.69 : 1)
      const reach = 14.4 + layer * 2.8
      for (const across of [false, true]) {
        const strip = new T.PlaneGeometry(2 * reach + (across ? 1 : 9), h)
        for (let v = 0; v < 4; v++)
          strip.attributes.uv.setX(
            v,
            strip.attributes.uv.getX(v) * 1.7 + layer * 0.35,
          )
        strip.rotateY(across ? (side < 0 ? 0 : Math.PI) : (-side * Math.PI) / 2)
        strip.translate(
          across ? 0 : side * reach,
          h * 0.5 - 0.015,
          across ? side * (reach + 4) : 0,
        )
        strips.push(strip)
      }
    }
  }
  const m = mesh(
    scene,
    mergeGeometries(strips),
    new T.MeshBasicMaterial({
      map: foliage,
      alphaTest: 0.5,
      color: [0xffffff, 0xffddbb, 0xe5acad][index],
    }),
  )
  m.castShadow = m.receiveShadow = false
  strips.forEach((g) => g.dispose())
}

// Model the seats in the same batch as the poles, keeping one draw call.
function seating(poles, index) {
  const slat = index === 0 ? 0x99653c : 0x9d5831
  const iron = 0x142b27
  function bench(x, z, angle, canopy) {
    const g = group(poles, x, 0, z)
    g.rotation.y = angle
    for (const i of [-1, 1]) {
      box(g, iron, i * 0.79, 0.39, 0, 0.055, 0.085, 0.6)
      box(g, iron, i * 0.79, 0.32, 0.235, 0.052, 0.63, 0.053)
      box(g, iron, i * 0.79, 0.5, -0.24, 0.053, 1, 0.055).rotation.x = -0.14
      box(g, slat, i * 0.79, 0.643, 0, 0.093, 0.045, 0.61)
    }
    for (let i = 0; i < 4; i++) {
      box(g, slat, 0, 0.46, -0.17 + i * 0.12, 1.88, 0.05, 0.102)
      box(
        g,
        slat,
        0,
        0.63 + 0.104 * i,
        -0.213 - 0.013 * i,
        1.88,
        0.085,
        0.045,
      ).rotation.x = -0.14
    }
    if (!canopy) return
    const shade = group(g, 0.32, 0, -0.57)
    rod(shade, slat, V(), V(0, 2.84, 0), 0.034, 0.024, 10)
    rod(shade, iron, V(), V(0, 0.15, 0), 0.35, 0.24, 12)
    const tint = [0x174d43, 0x832631, 0x335479][index]
    for (let i = 0; i < 12; i++) {
      const cloth = new T.CylinderGeometry(
        0.036,
        1.89,
        0.58,
        3,
        1,
        true,
        (i * Math.PI) / 6,
        Math.PI / 6,
      )
      mesh(shade, cloth, i % 2 ? tint : 0xfff4d9, 0, 2.49, 0)
      const trim = new T.CylinderGeometry(
        1.89,
        1.89,
        0.13,
        3,
        1,
        true,
        (i * Math.PI) / 6,
        Math.PI / 6,
      )
      trim.attributes.position.setY(5, -0.117)
      trim.attributes.position.setY(6, -0.117)
      mesh(shade, trim, i % 2 ? tint : 0xe1c99f, 0, 2.135, 0)
    }
  }
  for (const s of [-1, 1]) {
    bench(-7.6 * s, -16.5 * s, s === 1 ? 0.13 : 3.27, true)
    bench(6 * s, -16.5 * s, s === 1 ? -0.14 : 3, false)
    bench(12.7 * s, 6 * s, (-s * Math.PI) / 2, true)
    bench(12.7 * s, -6 * s, (-s * Math.PI) / 2, false)
  }
}

function flags(scene, index) {
  const poles = group(scene),
    animated = []
  const pennant = texture(384, 224, (ctx) => {
    ctx.fillStyle = '#bf1426'
    ctx.fillRect(0, 0, 384, 224)
    ctx.fillStyle = '#ffdd90'
    ctx.fillRect(0, 8, 384, 5)
    ctx.fillRect(0, 210, 384, 5)
    ctx.fillStyle = '#fff7d6'
    ctx.textAlign = 'center'
    ctx.font = 'italic bold 97px Georgia'
    ctx.fillText('TI', 192, 145)
  })
  for (const x of [-10.7, 10.7])
    for (const z of [-14.2, 14.2]) {
      rod(poles, 0xfff6e2, V(x, 0, z), V(x, 3.83, z), 0.038, 0.021, 16)
      rod(poles, 0x35322c, V(x, 0, z), V(x, 0.17, z), 0.089, 0.06, 16)
      mesh(poles, new T.SphereGeometry(0.067, 12, 10), 0xe2b358, x, 3.86, z)
      animated.push({ x, z })
    }
  seating(poles, index)
  batch(poles)
  const cloth = new T.PlaneGeometry(1.37, 0.76, 17, 4)
  cloth.translate(0.692, 0, 0)
  const g = mergeGeometries(animated.map(() => cloth))
  const a = g.attributes.position
  const uv = g.attributes.uv
  const count = cloth.attributes.position.count
  // Print the initials on the side that faces the court.
  for (const [id, pole] of animated.entries()) {
    if (pole.z > 0)
      for (let i = id * count; i < (id + 1) * count; i++)
        uv.setX(i, 1 - uv.getX(i))
  }
  a.setUsage(T.DynamicDrawUsage)
  const flag = mesh(
    scene,
    g,
    new T.MeshPhongMaterial({
      map: pennant,
      side: T.DoubleSide,
      emissive: 0x540006,
      shininess: 14,
    }),
  )
  flag.frustumCulled = false
  return (time) => {
    const source = cloth.attributes.position
    for (const [id, pole] of animated.entries()) {
      for (let i = 0; i < source.count; i++) {
        const x = source.getX(i)
        const y = source.getY(i)
        const w = x * 6.3 - time * 4.8 + pole.x + pole.z
        a.setXYZ(
          id * source.count + i,
          pole.x + x * 0.94,
          3.37 + y + x * (0.053 * Math.sin(w) - 0.11),
          pole.z +
            x *
              (-0.21 +
                0.12 * Math.sin(w + y * 0.84) +
                0.063 * Math.sin(2.5 * w)),
        )
      }
    }
    a.needsUpdate = true
    g.computeVertexNormals()
  }
}
export function buildScene(scene, field, art, mobile) {
  const i = field.index,
    p = daylight[i]
  const sun = new T.DirectionalLight(p.sun, p.power)
  sun.position.set(...p.dir)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(mobile ? 1024 : 1536)
  Object.assign(sun.shadow.camera, {
    left: -16.5,
    right: 16.5,
    top: 16.5,
    bottom: -16.5,
    near: 0.12,
    far: 50,
  })
  sun.shadow.normalBias = 0.007
  sun.shadow.bias = -0.0001
  sun.shadow.radius = 0.91
  const bounce = new T.DirectionalLight(0xfff1e3, i === 2 ? 0.61 : 0.86)
  bounce.position.set(-6, 5, 9)
  scene.add(
    new T.HemisphereLight(p.sky, p.ground, i === 2 ? 1.39 : 1.51),
    sun,
    bounce,
  )
  const blur = horizon(scene, i, art.panorama, art.gardens)
  const light = ground(scene, i, art.turf, mobile)
  const contact = blades(scene, mobile, light)
  borders(scene, i)
  const wave = flags(scene, i)
  return {
    tops: court(scene, field.goals, softShadow),
    wind(time, balls) {
      wave(time)
      contact(balls)
    },
    blur,
  }
}
