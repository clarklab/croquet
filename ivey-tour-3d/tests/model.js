import { chromium } from 'playwright'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 700, height: 760 } })
  page.on('pageerror', (e) => console.error(e))
  await page.goto('http://127.0.0.1:5173/')
  await page.evaluate(async () => {
    const { makeThomas } = await import('/src/models.js')
    const T = await import('/node_modules/three/build/three.module.js')
    const scene = new T.Scene()
    scene.background = new T.Color('#28609a')
    const renderer = new T.WebGLRenderer({ antialias: true })
    document.body.replaceChildren(renderer.domElement)
    renderer.setSize(700, 760)
    const camera = new T.PerspectiveCamera(32, 700 / 760, 0.01, 20)
    scene.add(new T.HemisphereLight('#fffcf8', '#fffefa', 1.75))
    const sun = new T.DirectionalLight('#fff4dc', 2.2)
    sun.position.set(-9, 15, 7)
    scene.add(sun)
    let tex = {}
    for (let name of ['face', 'polo', 'trousers']) {
      const t = await new T.TextureLoader().loadAsync('/' + name + '.webp')
      t.colorSpace = T.SRGBColorSpace
      tex[name] = t
    }
    const pose = makeThomas(scene, false, tex)
    pose({ x: 0, z: 0 }, 0, 0.01, true, 0)
    window.setView = (angle) => {
      camera.position.set(
        -0.39 + Math.sin(angle) * 1.3,
        1.63,
        0.36 + Math.cos(angle) * 1.3,
      )
      camera.lookAt(-0.39, 1.49, 0.36)
      renderer.render(scene, camera)
    }
  })
  for (let i = 0; i < 3; i++) {
    await page.evaluate((a) => window.setView(a), [0.44, 0.935, -0.43][i])
    await page.screenshot({ path: 'screens/model' + i + '.jpg', quality: 95 })
  }
} finally {
  await browser.close()
}
