import * as T from 'three'
import { V, mesh, group, box, rod, texture, rng, batch } from './models.js'
import { HALF, POST, PEG } from './physics.js'

const daylight = [
  {
    sky: 0xc5daff,
    ground: 0xffe4c8,
    sun: 0xffe5bd,
    power: 3.22,
    dir: [-14, 12, -6],
    center: -0.062,
    base: 0.751,
  },
  {
    sky: 0xffecd4,
    ground: 0xffd3ac,
    sun: 0xffc783,
    power: 3.42,
    dir: [-14, 9, -6],
    center: 0.25,
    base: 0.752,
  },
  {
    sky: 0xe6d7ff,
    ground: 0xffb289,
    sun: 0xff9860,
    power: 4.75,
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

function ground(scene, index, turf, mobile) {
  turf.wrapS = turf.wrapT = T.RepeatWrapping
  turf.anisotropy = mobile ? 2 : 8
  turf.repeat.set(88, 88)
  const grass = new T.MeshLambertMaterial({ map: turf, vertexColors: true })
  const g = new T.PlaneGeometry(118, 118, 96, 96)
  const rgb = []
  for (let i = 0; i < g.attributes.position.count; i++) {
    const x = g.attributes.position.getX(i),
      z = -g.attributes.position.getY(i)
    const d = Math.hypot(x, z)
    const valley = Math.min(1, Math.max(0, (d - 13) / 20))
    const tone =
      0.97 +
      0.035 * Math.cos(0.9 * x + 0.6 * z) +
      0.028 * Math.sin(2.5 * z - 0.6 * x)
    rgb.push(tone * 0.91 + valley * 0.25, tone * 0.99, tone * 1.21)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  grass.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 lawn;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlawn=position.xy;',
      )
    shader.fragmentShader =
      `varying vec2 lawn;
    float hash(vec2 p){
      vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      vec2 st=lawn;
      vec2 stripes=smoothstep(vec2(-.065),vec2(.065),sin(1.57*st+.01));
      vec3 crosscut=texture2D(map,vec2(vMapUv.y,-vMapUv.x)*.418).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,crosscut,.22);
      diffuseColor.rgb*=.76+.12*stripes.x+.17*stripes.y;
      diffuseColor.rgb+=vec3(.006,.011,.012);
      float tree=1.-smoothstep(.0,5.5,min(10.1+st.x,13.5+st.y));
      float leaves=noise(st*.84)*.56+noise(st*2.8)*.27+noise(st*11.)*.17;
      float shade=smoothstep(.72,1.01,tree*.76+leaves*.76);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.37,.52,.72),shade);
      vec2 edge=abs(abs(st)-vec2(9.,13.));
      diffuseColor.rgb*=.67+.33*smoothstep(.0,.103,min(edge.x,edge.y));`,
      )
  }
  const plane = mesh(scene, g, grass)
  plane.rotation.x = -Math.PI / 2
  plane.castShadow = false
}

export function softShadow(parent, width, depth, opacity = 0.5) {
  const shape = texture(64, 64, (c) => {
    const gradient = c.createRadialGradient(32, 32, 1, 32, 32, 32)
    gradient.addColorStop(0, '#0c170aff')
    gradient.addColorStop(0.47, '#0f1809a0')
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

// Sunlit grass tips near the camera. The patch travels in whole tile steps,
// and each strand vanishes into the turf before it wraps to the next tile.
function blades(scene, index, mobile) {
  const g = new T.BufferGeometry(),
    r = rng(600),
    pos = [],
    tints = []
  for (let i = 0; i < (mobile ? 7000 : 17000); i++) {
    const x = 14 * r() - 7,
      z = 14 * r() - 7,
      h = 0.007 + r() * 0.016
    const d = (r() - 0.5) * 0.015,
      b = 0.002 + r() * 0.003
    pos.push(x - b, 0, z - b, x + b, 0, z + b, x + d, h, z + 0.008)
    const c = 0.75 + r() * 0.43
    tints.push(
      0.14,
      0.23,
      0.045,
      0.14,
      0.2,
      0.025,
      0.39 * c,
      0.57 * c,
      0.084 * c,
    )
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  const mat = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    color: index === 2 ? 0xffd28d : 0xf5ffe6,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec2 root;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    vec2 delta=mod(root-cameraPosition.xz+7.,14.)-7.;
    transformed.xz=cameraPosition.xz+delta+position.xz-root;
    transformed.y*=1.-smoothstep(3.7,6.8,length(delta));`,
      )
  }
  const tips = mesh(scene, g, mat)
  tips.frustumCulled = false
  tips.castShadow = false
  const anchor = new Float32Array((pos.length / 3) * 2)
  for (let i = 0; i < pos.length; i += 3) {
    const start = i - (i % 9)
    anchor[(i / 3) * 2] = pos[start]
    anchor[(i / 3) * 2 + 1] = pos[start + 2]
  }
  g.setAttribute('root', new T.BufferAttribute(anchor, 2))
  const n = new Float32Array(pos.length)
  for (let i = 1; i < n.length; i += 3) n[i] = 1
  g.setAttribute('normal', new T.BufferAttribute(n, 3))
}
function flags(scene) {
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
      let geo = new T.PlaneGeometry(1.37, 0.76, 21, 5)
      geo.translate(0.692, 0, 0)
      const flag = mesh(
        scene,
        geo,
        new T.MeshPhongMaterial({
          map: pennant,
          side: T.DoubleSide,
          emissive: 0x540006,
          shininess: 14,
        }),
        x,
        3.37,
        z,
      )
      flag.rotation.y = 0.23
      animated.push([geo, geo.attributes.position.array.slice(), x + z])
    }
  batch(poles)
  return (time) => {
    for (const [geo, source, offset] of animated) {
      const a = geo.attributes.position
      for (let i = 0; i < a.count; i++) {
        const x = source[i * 3],
          y = source[i * 3 + 1],
          w = x * 6.3 - time * 4.8 + offset
        a.setXYZ(
          i,
          x * 0.94,
          y + x * (0.053 * Math.sin(w) - 0.11),
          x * (0.12 * Math.sin(w + y * 0.84) + 0.063 * Math.sin(2.5 * w)),
        )
      }
      a.needsUpdate = true
      geo.computeVertexNormals()
    }
  }
}
function court(scene, goals) {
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
    color: 0xfffdf8,
    specular: 0x888888,
    emissive: 0x363839,
    shininess: 64,
  })
  const brass = new T.MeshPhongMaterial({
    color: 0xffba37,
    specular: 0xffda79,
    shininess: 50,
  })
  return goals.map(({ x, z, angle, peg }) => {
    const g = group(scene, x, 0, z)
    g.rotation.y = -angle
    if (peg) {
      rod(g, enamel, V(), V(0, 0.95, 0), PEG, PEG, 28)
      for (let i = 0; i < 4; i++) {
        rod(
          g,
          [0xde1313, 0xffb81c, 0x1542bc, 0xe01c22][i],
          V(0, 0.26 + i * 0.178, 0),
          V(0, 0.35 + i * 0.178, 0),
          PEG + 0.002,
          PEG + 0.002,
          28,
        )
      }
      rod(g, brass, V(0, 0.9, 0), V(0, 0.943, 0), PEG + 0.003, PEG + 0.003, 24)
      return mesh(g, new T.SphereGeometry(0.09, 28, 18), brass, 0, 1, 0)
    }
    const pipe = new T.CurvePath()
    pipe.add(new T.LineCurve3(V(-HALF, 0, 0), V(-HALF, 0.603, 0)))
    pipe.add(
      new T.QuadraticBezierCurve3(
        V(-HALF, 0.603, 0),
        V(-HALF, 0.67, 0),
        V(-HALF + 0.067, 0.67, 0),
      ),
    )
    pipe.add(
      new T.LineCurve3(V(-HALF + 0.067, 0.67, 0), V(HALF - 0.067, 0.67, 0)),
    )
    pipe.add(
      new T.QuadraticBezierCurve3(
        V(HALF - 0.067, 0.67, 0),
        V(HALF, 0.67, 0),
        V(HALF, 0.603, 0),
      ),
    )
    pipe.add(new T.LineCurve3(V(HALF, 0.603, 0), V(HALF, 0, 0)))
    mesh(g, new T.TubeGeometry(pipe, 120, POST, 12, false), enamel)
    for (const sign of [-1, 1]) {
      const a = moveShadow(sign)
      softShadow(scene, 0.25, 0.25, 0.62).position.set(a.x, 0.002, a.z)
      rod(
        g,
        brass,
        V(sign * 0.222, 0.67, 0),
        V(sign * 0.23, 0.67, 0),
        POST + 0.003,
        POST + 0.003,
        18,
      )
    }
    function moveShadow(s) {
      return V(s * HALF, 0, 0)
        .applyQuaternion(g.quaternion)
        .add(g.position)
    }
    return rod(
      g,
      new T.MeshPhongMaterial({ color: 0xe32728 }),
      V(-0.213, 0.67, 0),
      V(0.213, 0.67, 0),
      POST + 0.003,
      POST + 0.003,
      24,
    )
  })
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
  sun.shadow.radius = 1.28
  const bounce = new T.DirectionalLight(0xffede5, i === 2 ? 0.85 : 1.24)
  bounce.position.set(-6, 5, 9)
  scene.add(
    new T.HemisphereLight(p.sky, p.ground, i === 2 ? 1.32 : 1.36),
    sun,
    bounce,
  )
  const blur = horizon(scene, i, art.panorama, art.gardens)
  ground(scene, i, art.turf, mobile)
  blades(scene, i, mobile)
  return { tops: court(scene, field.goals), wind: flags(scene), blur }
}
