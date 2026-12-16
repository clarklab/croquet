import { stage, resetCast } from './cinema.js'
import { makeBlue, watch } from './opponent.js'
import { spectatorVisible } from './match.js'
import { replayRig } from './replay.js'
import { addressLine } from './performance.js'
import { reaction } from './reactions.js'
import * as T from 'three'
import { V, mesh, group, blob, makeThomas, texture } from './models.js'
import { buildScene, softShadow } from './scenery.js'
import { R, move, distance } from './physics.js'
import { cameraRig, visibility } from './camera.js'
import { crownColor, tilt, paintBall } from './markings.js'

function ballMesh(scene, i) {
  const tex = texture(512, 256, (c, r) => paintBall(c, r, i))
  // Moulded cross-hatching catches light as the ball turns.
  const grip = texture(512, 256, (c) => {
    c.fillStyle = '#bbb'
    c.fillRect(0, 0, 512, 256)
    c.strokeStyle = '#333'
    c.lineWidth = 1.2
    c.beginPath()
    for (let x = -256; x < 768; x += 8) {
      c.moveTo(x, 0)
      c.lineTo(x + 256, 256)
      c.moveTo(x, 0)
      c.lineTo(x - 256, 256)
    }
    c.stroke()
  })
  grip.colorSpace = T.NoColorSpace
  const m = mesh(
    scene,
    new T.SphereGeometry(R, 48, 32),
    new T.MeshPhongMaterial({
      map: tex,
      bumpMap: grip,
      bumpScale: 0.06,
      specular: 0xc4afa2,
      shininess: 91,
      envMap: scene.userData.reflections,
      reflectivity: 0.14,
      combine: T.AddOperation,
    }),
  )
  m.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 upDir=transformDirectionByInverseViewMatrix(normal,viewMatrix);
      float occlusion=smoothstep(-1.,.02,upDir.y);
      outgoingLight*=mix(vec3(.105,.135,.08),vec3(1.),occlusion);
      #include <opaque_fragment>`,
    )
  }
  m.userData.start = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), tilt)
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

function outfit(duel = false) {
  return Promise.all([
    picture('face', 1536),
    picture('polo', 768),
    picture('trousers', 512),
    duel ? picture('preston', 1536) : null,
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
      if (m.material.bumpMap) resources.add(m.material.bumpMap)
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
  const [[face, polo, trousers, preston], turf, gardens, panorama] =
    await Promise.all([
      outfit(balls.length === 2),
      picture('turf', 768),
      picture('gardens', 1024),
      picture(['manor', 'amber', 'bay'][field.index], 1920),
    ])
  render.shadowMap.enabled = true
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(53, 1, 0.035, 120)
  const { wind, tops, blur, portraitLight } = buildScene(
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
  const kit = { face, polo, trousers }
  const players3D = [makeThomas(scene, champion, kit)]
  if (balls.length === 2)
    players3D.push(makeBlue(scene, { ...kit, face: preston }))
  const sideline =
    balls.length === 2 ? softShadow(scene, 0.78, 0.58, 0.82) : null
  for (const pose of players3D)
    pose.rig.pivot.traverse((m) => {
      if (m.isMesh && !m.material.transparent) m.receiveShadow = true
    })
  const models = balls.map((_, i) => ballMesh(scene, i))
  // Shared instancing keeps two coloured trails and their white rims to
  // one draw call. Position rings on the grass underneath the ball centres.
  const dots = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 6),
    new T.MeshBasicMaterial(),
    640,
  )
  dots.frustumCulled = false
  scene.add(dots)
  const matrix = new T.Matrix4(),
    tint = new T.Color()
  const rings = balls.map(() => {
    const ring = mesh(
      scene,
      new T.RingGeometry(0.118, 0.158, 36),
      new T.MeshBasicMaterial({ side: T.DoubleSide }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.castShadow = false
    return ring
  })
  let lastGuide
  function trails(guide) {
    if (guide === lastGuide && guide) return
    lastGuide = guide
    dots.visible = !!guide
    rings.forEach((ring, i) => {
      const end = guide?.rings[i]
      ring.visible = !!end
      if (end) {
        ring.material.color.set(end.color)
        ring.position.set(end.x, 0.014, end.z)
      }
    })
    if (!guide) return
    let count = 0
    function add(p, r, y, color) {
      if (count >= dots.instanceMatrix.count) return
      dots.setMatrixAt(
        count,
        matrix.makeScale(r, 0.009, r).setPosition(p.x, y, p.z),
      )
      dots.setColorAt(count++, tint.set(color))
    }
    for (const p of guide.dots) {
      if (p.split) add(p, p.r * 1.24, 0.015, '#fffef5')
      add(p, p.r, 0.025, p.color)
    }
    dots.count = count
    dots.instanceMatrix.needsUpdate = true
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true
  }
  const shades = balls.map(() => softShadow(scene, 0.37, 0.37, 0.94))
  const contacts = balls.map(() => softShadow(scene, 0.19, 0.19, 0.99))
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
      mats.push({
        mat: m.material,
        alpha: m.material.opacity,
        depth: m.material.depthWrite,
      })
    })
    return mats
  })
  const rig = cameraRig()
  let aspect,
    goalPos,
    filmed = false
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
    camera.updateProjectionMatrix()
  }
  function draw(state, elapsed) {
    const players = state.replayBalls || balls
    const { aim, phase, turn, time, swing } = state
    if (previous && time - previous > 0.036) slow += 1
    else slow = Math.max(0, slow - 2)
    const returnedFromReplay = previous > time || scene.userData.wasReplay
    scene.userData.wasReplay = !!state.replayBalls
    previous = time
    if (slow >= 32 && resolution > 0.76) {
      resolution *= 0.86
      slow = 0
      resize()
    }
    if (!aspect) resize()
    if (state.movie) {
      filmed = true
      stage(players3D, state.movie, camera, state.reduced)
      blur.value = 2.3
      portraitLight({ x: 0, z: 0 }, 0)
      feet.visible = malletShadow.visible = fragments.visible = false
      trails(null)
      for (const m of [...models, ...contacts, ...shades]) m.visible = false
      for (const top of tops) top.parent.visible = false
      sideline.visible = false
      wind(state.movie.elapsed, players)
      render.shadowMap.needsUpdate = true
      render.render(scene, camera)
      return { x: 0, y: 0 }
    }
    if (filmed) {
      resetCast(players3D)
      for (const top of tops) top.parent.visible = true
      filmed = false
    }
    const b = players[turn],
      goal = field.goals[b.next] || field.goals.at(-1)
    const rolling = phase === 'roll' || phase === 'end'
    const shot = state.replayBalls
      ? replayRig(state, players, aspect)
      : rig(state, players, aspect, innerHeight, elapsed)
    const { yaw } = shot
    const vertical = aspect < 0.88
    camera.position.set(shot.x, shot.y, shot.z)
    camera.rotation.set(-shot.pitch, -shot.heading, 0, 'YXZ')
    camera.fov = shot.fov
    camera.updateProjectionMatrix()
    const intro = 1 - T.MathUtils.smoothstep(state.introTime, 0.92, 2.12)
    blur.value = intro * 2.45 + shot.chase * 1.15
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
    wind(time, players)
    tops.forEach((m, i) => {
      const g = field.goals[i]
      if (!g.peg) m.material.color.set(crownColor(i, b.next))
      const opacity = visibility(g, shot, b)
      for (const { mat, alpha, depth } of fadeTops[i]) {
        mat.opacity = alpha * opacity
        mat.depthWrite = depth && opacity > 0.9
      }
    })
    for (const [i, m] of models.entries()) {
      const a = players[i]
      m.visible = shades[i].visible = contacts[i].visible = i !== state.parked
      m.quaternion.fromArray(a.rotation).multiply(m.userData.start)
      m.position.set(a.x, R, a.z)
      shades[i].position.set(a.x, 0.004, a.z)
      contacts[i].position.set(a.x, 0.002, a.z)
    }
    const pose = rolling ? state.origin : b
    const thomas = players3D[turn]
    if (sideline) {
      const waiting = state.waiting
      sideline.visible =
        !state.reaction && spectatorVisible(waiting, pose, aim, players)
      if (sideline.visible) sideline.position.set(waiting.x, 0.004, waiting.z)
      watch(
        players3D[1 - turn].rig,
        sideline.visible ? waiting : null,
        pose,
        b,
        time,
        state.speech,
        1 - turn,
        state.reduced,
      )
    }
    thomas(
      pose,
      aim,
      swing,
      !!state.reaction || !rolling || distance(pose, b) < shot.pull + 0.35,
      time,
      intro,
      rolling ? state.rollingTime : 0,
    )
    addressLine(thomas.rig, state)
    feet.visible = malletShadow.visible =
      !!state.reaction || !rolling || distance(pose, b) < shot.pull + 0.35
    feet.position
      .set(-0.527, 0, 0.29)
      .applyAxisAngle(V(0, 1, 0), -aim)
      .add(V(pose.x, 0, pose.z))
    feet.rotation.y = 1.24 - aim
    const low = move(pose, aim, -R - 0.1995 - 0.9 * Math.sin(swing))
    malletShadow.position.set(low.x, 0.004, low.z)
    malletShadow.rotation.order = 'YXZ'
    malletShadow.rotation.y = -aim
    malletShadow.material.opacity = 0.68 * Math.exp(-swing * swing * 10)
    if (state.reaction) {
      reaction(thomas.rig, state, camera)
      malletShadow.visible = false
      blur.value = 3.1
    }
    players3D.forEach((actor, id) =>
      actor.rig.face.userData.speak(
        state.speech?.speaker === id ? state.speech.mouth : 0,
        state.speech?.speaker === id ? state.speech.rounded : 0,
      ),
    )
    portraitLight(
      state.reaction || intro > 0.55 ? pose : null,
      state.reaction ? 1.91 - aim : 0.56 - aim,
    )
    const age = time - pop
    fragments.visible = !state.replayBalls && age >= 0 && age < 1.18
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
    trails(state.guide)
    // With the player stationary the depth pass can be reused across frames.
    render.shadowMap.autoUpdate = false
    render.shadowMap.needsUpdate =
      returnedFromReplay ||
      phase !== 'aim' ||
      intro > 0 ||
      state.phaseTime < 0.7 ||
      Math.abs(aim - yaw) > 0.00001 ||
      time - (scene.userData.lastShadow || 0) > 0.115
    if (render.shadowMap.needsUpdate) scene.userData.lastShadow = time
    render.render(scene, camera)
    goalPos = V(goal.x, goal.peg ? 1.24 : 0.87, goal.z).project(camera)
    return goalPos
  }
  function dispose() {
    disposeScene(render, scene)
    gardens.dispose()
    panorama.dispose()
  }
  return { draw, burst, resize, dispose }
}
