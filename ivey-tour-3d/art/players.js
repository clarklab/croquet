// Render the loading portrait and low-power swing frames from the playable rig.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import sharp from 'sharp'
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('**/render.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'render.html')
  const [portrait, idle, ...swings] = await page.evaluate(async () => {
    const { renderer, titleView } = await import('/src/view.js')
    const { makeBlue, watch } = await import('/src/opponent.js')
    const { makeThomas } = await import('/src/models.js')
    const T = await import('/node_modules/three/build/three.module.js')
    const canvas = document.createElement('canvas')
    const render = renderer(canvas)
    const title = await titleView(render, false)
    render.setSize(880, 1100, false)
    title.draw(0)
    const pictures = [canvas.toDataURL()]
    // A short seamless loop for browsers without a working GL context.
    render.setSize(480, 600, false)
    const idle = []
    for (let i = 0; i < 44; i++) {
      title.draw(1.25 * Math.sin((i * Math.PI) / 22))
      idle.push(canvas.toDataURL())
    }
    pictures.push(idle)
    title.dispose()
    const [face, polo, trousers, preston] = await Promise.all(
      ['face', 'polo', 'trousers', 'preston'].map(async (name) => {
        const tex = await new T.TextureLoader().loadAsync('/' + name + '.webp')
        tex.colorSpace = T.SRGBColorSpace
        return tex
      }),
    )
    render.setSize(256, 512, false)
    const camera = new T.OrthographicCamera(-1, 0.28, 1.94, -0.62, 0.1, 12)
    camera.position.set(1.16, 2.59, 5)
    camera.lookAt(0, 0, 0)
    const sideline = document.createElement('canvas')
    sideline.width = 512
    sideline.height = 512
    for (const team of ['swing', 'gold', 'blue']) {
      const scene = new T.Scene()
      const sun = new T.DirectionalLight(0xffe5bd, 3.2)
      sun.position.set(-14, 12, -6)
      const fill = new T.DirectionalLight(0xffede5, 1.4)
      fill.position.set(-6, 5, 9)
      scene.add(sun, fill, new T.HemisphereLight(0xc5daff, 0xffe4c8, 1.5))
      const kit = { face, polo, trousers }
      const pose =
        team === 'blue'
          ? makeBlue(scene, { ...kit, face: preston })
          : makeThomas(scene, team === 'gold', kit)
      const sheet = document.createElement('canvas')
      sheet.width = 1024
      sheet.height = 2048
      const ctx = sheet.getContext('2d')
      for (let i = 0; i < 16; i++) {
        pose(
          { x: 0, z: 0 },
          0,
          (i - 5) * (i < 5 ? 0.138 : 0.09),
          true,
          0,
          0,
          i < 5 ? (0.235 * (5 - i)) / 5 : 0,
        )
        render.render(scene, camera)
        ctx.drawImage(canvas, (i % 4) * 256, Math.floor(i / 4) * 512)
      }
      pictures.push(sheet.toDataURL())
      if (team !== 'gold') {
        const camera = new T.OrthographicCamera(
          -0.52,
          0.52,
          1.94,
          -0.14,
          0.1,
          12,
        )
        camera.position.set(0, 0, 5)
        camera.lookAt(0, 0, 0)
        const spot = { x: 0, z: 0 },
          from = { x: -1, z: 4 }
        watch(pose.rig, spot, from, from, 0)
        render.render(scene, camera)
        sideline
          .getContext('2d')
          .drawImage(canvas, team === 'blue' ? 256 : 0, 0)
      }
    }
    pictures.push(sideline.toDataURL())
    return pictures
  })
  const frames = []
  for (const frame of idle) {
    frames.push(
      await sharp(Buffer.from(frame.split(',')[1], 'base64'))
        .ensureAlpha()
        .raw()
        .toBuffer(),
    )
  }
  await sharp(Buffer.concat(frames), {
    raw: {
      width: 480,
      height: 600 * frames.length,
      channels: 4,
      pageHeight: 600,
    },
  })
    .webp({ quality: 78, effort: 3, loop: 0, delay: 85 })
    .toFile('public/idle.webp')
  for (const [name, data] of [
    ['portrait', portrait],
    ['swing', swings[0]],
    ['gold', swings[1]],
    ['blue', swings[2]],
    ['waiting', swings[3]],
  ]) {
    await sharp(Buffer.from(data.split(',')[1], 'base64'))
      .webp({ quality: 89 })
      .toFile('public/' + name + '.webp')
  }
} finally {
  await browser.close()
  await server.close()
}
