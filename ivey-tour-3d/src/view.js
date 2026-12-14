import * as T from 'three'
import { V, mesh, group, blob, makeThomas, texture } from './models.js'
import { buildScene, softShadow } from './scenery.js'
import { R, move, distance, wrap, clamp, MAX } from './physics.js'

const colors = ['#eb101e', '#1958ec']
function ballMesh(scene, i) {
  const tex = texture(384, 256, (c, r) => {
    c.scale(4, 4)
    c.fillStyle = colors[i]
    c.fillRect(0, 0, 96, 64)
    for (let i = 0; i < 4800; i++) {
      c.fillStyle = r() < 0.5 ? '#ffffff0a' : '#00000015'
      c.fillRect(Math.floor(r() * 96), Math.floor(r() * 64), 1, 1)
    }
    c.fillStyle = '#ffeaa8'
    c.fillRect(0, 29, 96, 2)
    c.fillRect(0, 33, 96, 2)
  })
  const m = mesh(
    scene,
    new T.SphereGeometry(R, 48, 32),
    new T.MeshPhongMaterial({
      map: tex,
      specular: 0xdddddd,
      shininess: 70,
      flatShading: false,
      envMap: scene.userData.reflections,
      reflectivity: 0.24,
      combine: T.AddOperation,
    }),
  )
  m.rotation.z = 0.64
  return m
}
const mobile =
  matchMedia('(pointer: coarse)').matches ||
  /Android/i.test(navigator.userAgent)

export function renderer(canvas) {
  const render = new T.WebGLRenderer({
    canvas,
    antialias: !mobile,
    alpha: true,
    powerPreference: 'default',
  })
  render.shadowMap.type = T.PCFShadowMap
  return render
}

async function picture(key, limit) {
  const tex = await new T.TextureLoader().loadAsync(
    import.meta.env.BASE_URL + key + '.webp',
  )
  const image = tex.image
  if (mobile && image.width > limit) {
    const canvas = document.createElement('canvas')
    canvas.width = limit
    canvas.height = Math.round((image.height * limit) / image.width)
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
    tex.image = canvas
  }
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function outfit() {
  return Promise.all([
    picture('face', 1536),
    picture('polo', 768),
    picture('trousers', 512),
  ])
}

function disposeScene(render, scene) {
  const resources = new Set()
  scene.traverse((m) => {
    if (m.isLight) m.shadow?.dispose()
    if (m.geometry) resources.add(m.geometry)
    if (m.material) {
      resources.add(m.material)
      if (m.material.map) resources.add(m.material.map)
    }
    if (m.isInstancedMesh) m.dispose()
  })
  for (const item of resources) item.dispose()
  scene.userData.reflections?.dispose()
  render.renderLists.dispose()
}

export async function titleView(render, champion) {
  const [face, polo, trousers] = await outfit()
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(34, 0.8, 0.1, 6)
  camera.position.set(-0.245, 1.47, 1.72)
  camera.lookAt(-0.103, 1.365, 0)
  const key = new T.DirectionalLight(0xffe2bb, 2.15)
  key.position.set(-4, 5, 5)
  const rim = new T.DirectionalLight(0xffedbb, 3.6)
  rim.position.set(4, 4, -4)
  scene.add(new T.HemisphereLight(0xd5eaff, 0xffd9c1, 1.85), key, rim)
  const pose = makeThomas(scene, champion, { face, polo, trousers }, true)
  return {
    draw(t) {
      render.shadowMap.enabled = false
      pose(t)
      render.render(scene, camera)
    },
    resize() {
      const h = Math.min(
        mobile ? 1200 : 1600,
        Math.round(render.domElement.clientHeight * devicePixelRatio),
      )
      render.setSize(Math.round(h * 0.8), h, false)
    },
    dispose() {
      disposeScene(render, scene)
    },
  }
}

export async function matchView(render, field, balls, champion) {
  const [[face, polo, trousers], turf, gardens, panorama] = await Promise.all([
    outfit(),
    picture('turf', 768),
    picture('gardens', 1024),
    picture(['manor', 'amber', 'bay'][field.index], 1920),
  ])
  render.shadowMap.enabled = true
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(53, 1, 0.035, 120)
  const { wind, tops, blur } = buildScene(
    scene,
    field,
    {
      turf,
      gardens,
      panorama,
    },
    mobile,
  )
  // Reuse the panorama as a low-cost reflection probe for glass and varnish.
  const cube = panorama.image,
    faces = []
  for (let i = 0; i < 6; i++) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = i === 2 ? '#b7dfff' : '#405621'
    ctx.fillRect(0, 0, 256, 256)
    if (i !== 2 && i !== 3)
      ctx.drawImage(
        cube,
        ([1390, 0, 0, 0, 790, 580][i] * cube.width) / 2172,
        0,
        (740 * cube.width) / 2172,
        (560 * cube.height) / 724,
        0,
        0,
        256,
        139,
      )
    faces.push(canvas)
  }
  const probe = new T.CubeTexture(faces)
  probe.colorSpace = T.SRGBColorSpace
  probe.needsUpdate = true
  scene.userData.reflections = probe
  const thomas = makeThomas(scene, champion, {
    face,
    polo,
    trousers,
  })
  const models = balls.map((_, i) => ballMesh(scene, i))
  const dots = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshBasicMaterial({ color: 0xfffde3 }),
    90,
  )
  scene.add(dots)
  const marker = mesh(
    scene,
    new T.RingGeometry(0.125, 0.158, 28),
    new T.MeshBasicMaterial({ color: '#ffda29', side: T.DoubleSide }),
  )
  marker.rotation.x = -Math.PI / 2
  marker.castShadow = false
  const shades = balls.map(() => softShadow(scene, 0.37, 0.37, 0.94))
  const feet = group(scene)
  for (const side of [-1, 1]) {
    const spot = softShadow(feet, 0.32, 0.62, 0.86)
    spot.position.set(0.2 * side, 0.003, 0.05)
    spot.rotation.order = 'YXZ'
    spot.rotation.y = side * 0.22
  }
  const malletShadow = softShadow(scene, 0.29, 0.645, 0.73)
  const fadeTops = tops.map((top) => {
    const mats = []
    top.parent.children.forEach((m) => {
      m.material = m.material.clone()
      m.material.transparent = true
      mats.push(m.material)
    })
    return mats
  })
  let aspect,
    camYaw,
    camPos,
    camPitch,
    goalPos,
    first = true
  const fragments = group(scene)
  for (let i = 0; i < 68; i++) {
    const m = blob(
      fragments,
      ['#ffdb33', '#f03c25', '#fffcef', '#3bbaff'][i % 4],
      0,
      0,
      0,
      0.042,
      0.022,
      0.014,
    )
    m.castShadow = false
  }
  let pop = -10
  function burst(b, time) {
    pop = time
    fragments.position.set(b.x, 0.32, b.z)
  }
  // Back off resolution when repeated slow frames indicate a GPU bottleneck.
  let resolution = 1,
    slow = 0,
    previous = 0
  function resize() {
    const { clientWidth: w, clientHeight: h } = render.domElement
    if (!w || !h) return
    aspect = w / h
    const height = Math.min(
      Math.round((mobile ? 1280 : 1570) * resolution),
      Math.round(resolution * Math.sqrt((mobile ? 850000 : 1790000) / aspect)),
      Math.round(h * resolution * Math.max(1.1, devicePixelRatio)),
    )
    render.setSize(Math.round(height * aspect), height, false)
    camera.aspect = aspect
    camera.fov = aspect < 0.72 ? 60 : 53
    camera.updateProjectionMatrix()
  }
  function draw(state, elapsed) {
    const { aim, phase, power, turn, time, swing, rollingTime, locked } = state
    if (previous && time - previous > 0.036) slow += 1
    else slow = Math.max(0, slow - 2)
    previous = time
    if (slow >= 32 && resolution > 0.76) {
      resolution *= 0.86
      slow = 0
      resize()
    }
    if (!aspect) resize()
    const b = balls[turn],
      goal = field.goals[b.next] || field.goals.at(-1)
    const rolling = phase === 'roll',
      ease = 1 - Math.exp(-elapsed * 7)
    const yaw = first ? aim : camYaw + wrap(aim - camYaw) * ease
    camYaw = yaw
    const follow = rolling ? clamp(rollingTime * 1.6, 0, 1) : 0
    const vertical = aspect < 0.88
    const compact = innerHeight <= 670 && vertical
    const pull = vertical ? 3.5 : 2.92
    const shift = vertical ? 0.46 : 1.11
    const dest = move(
      move(b, yaw, -pull - 0.48 * follow),
      yaw + Math.PI / 2,
      shift * (1 - follow),
    )
    const height = (vertical ? 1.88 : 1.34) + 1.4 * follow
    const pitch = (vertical ? (compact ? 0.33 : 0.248) : 0.155) + 0.31 * follow
    if (first) {
      camPos = V(dest.x, height, dest.z)
      camPitch = pitch
    }
    camPitch += (pitch - camPitch) * ease
    camPos.lerp(
      V(dest.x, height, dest.z),
      rolling ? 1 - Math.exp(-elapsed * 11) : ease,
    )

    camera.position.copy(camPos)
    camera.rotation.order = 'YXZ'
    camera.rotation.set(
      -camPitch,
      -yaw + (vertical ? 0.117 : 0.2) * (1 - follow),
      0,
    )
    const intro = 1 - T.MathUtils.smoothstep(state.introTime, 0.92, 2.12)
    blur.value = intro * 2.45
    if (intro > 0) {
      const pos = V(-0.402, 1.664, 0.365)
        .applyAxisAngle(V(0, 1, 0), -yaw)
        .add(V(b.x, 0, b.z))
      const radius = vertical ? Math.max(0.88, 0.395 / aspect) : 0.76
      const side = 0.405 + state.introTime * 0.115 - yaw
      const shot = pos
        .clone()
        .add(V(Math.sin(side) * radius, -0.145, Math.cos(side) * radius))
      const q = new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().lookAt(shot, pos.add(V(0, -0.105, 0)), V(0, 1, 0)),
      )
      camera.position.lerp(shot, intro)
      camera.quaternion.slerp(q, intro)
    }
    camera.updateMatrixWorld()
    first = false
    wind(time)
    tops.forEach((m, i) => {
      m.material.color.set(
        i < b.next ? '#27c784' : i === b.next ? '#ff2222' : '#1c4ac2',
      )
      const g = field.goals[i]
      const behind = (b.x - g.x) * Math.sin(yaw) - (b.z - g.z) * Math.cos(yaw)
      const obscures =
        behind > 0.06 && behind < pull && distance(b, g) < pull && i !== b.next
      for (const mat of fadeTops[i])
        mat.opacity = obscures && !rolling ? 0.17 : 1
    })
    for (const [i, m] of models.entries()) {
      const a = balls[i]
      if (a.vx || a.vz)
        m.rotateOnWorldAxis(
          V(a.vz, 0, -a.vx).normalize(),
          (elapsed * Math.hypot(a.vx, a.vz)) / R,
        )
      m.position.set(a.x, R, a.z)
      shades[i].position.set(a.x, 0.006, a.z)
    }
    const pose = rolling ? state.origin : b
    thomas(pose, aim, swing, !rolling || distance(pose, b) < 2.18, time, intro)
    feet.visible = malletShadow.visible = !rolling || distance(pose, b) < 2.18
    feet.position
      .set(-0.527, 0, 0.29)
      .applyAxisAngle(V(0, 1, 0), -aim)
      .add(V(pose.x, 0, pose.z))
    feet.rotation.y = 1.026 - aim
    const low = move(pose, aim, -0.32 - 0.9 * Math.sin(swing))
    malletShadow.position.set(low.x, 0.004, low.z)
    malletShadow.rotation.order = 'YXZ'
    malletShadow.rotation.y = -aim
    malletShadow.material.opacity = 0.68 * Math.exp(-swing * swing * 10)
    const age = time - pop
    fragments.visible = age < 1.18
    if (fragments.visible)
      fragments.children.forEach((m, i) => {
        const v = age * (0.54 + (i % 8) * 0.19)
        m.position.set(
          Math.sin(i * 11) * v,
          age * (2.3 + (i % 12) * 0.31) - 5 * age * age,
          Math.cos(i * 11) * v,
        )
        m.rotation.set(age * 8, i + age * 13, age * 5)
        m.visible = m.position.y > -0.29
      })
    const charge = phase === 'charge' || phase === 'hit'
    const length = charge
      ? MAX * power * power
      : Math.max(2, distance(b, goal) + 0.43)
    dots.visible = !rolling
    dots.material.color.set(locked ? '#fff560' : '#fffef5')
    marker.visible = charge
    if (!rolling) {
      let count = 0
      for (let d = 0.21; d < length && count < 90; d += 0.135 + 0.029 * d) {
        const p = move(b, aim, d)
        if (Math.abs(p.x) > 9 || Math.abs(p.z) > 13) break
        const r = 0.024 + d * 0.004
        dots.setMatrixAt(
          count++,
          new T.Matrix4().makeScale(r, 0.012, r).setPosition(p.x, 0.021, p.z),
        )
      }
      dots.count = count
      dots.instanceMatrix.needsUpdate = true
      dots.frustumCulled = false
      const end = move(b, aim, length)
      marker.position.set(end.x, 0.018, end.z)
    }
    // With the player stationary the depth pass can be reused across frames.
    render.shadowMap.autoUpdate = false
    render.shadowMap.needsUpdate =
      phase !== 'aim' ||
      intro > 0 ||
      state.phaseTime < 0.7 ||
      Math.abs(aim - yaw) > 0.00001 ||
      time - (scene.userData.lastShadow || 0) > 0.115
    if (render.shadowMap.needsUpdate) scene.userData.lastShadow = time
    render.render(scene, camera)
    goalPos = V(goal.x, goal.peg ? 1.16 : 0.83, goal.z).project(camera)
    return goalPos
  }
  function dispose() {
    disposeScene(render, scene)
    gardens.dispose()
    panorama.dispose()
  }
  return { draw, burst, resize, dispose }
}
