// Render light-mode dialogue panels straight from the WebGL scene.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  await mkdir('public/scenes', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 640, height: 850 } })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 1100))
  })
  await page.route('**/render.html', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><canvas style="width:640px;height:850px"></canvas>',
    }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'render.html')
  await page.evaluate(async () => {
    const { renderer, matchView } = await import('/src/view.js')
    const { field, newBall } = await import('/src/physics.js')
    const f = field(0)
    const canvas = document.querySelector('canvas')
    const render = renderer(canvas)
    render.debug.onShaderError = (_gl, _prog, _v, frag) => {
      throw Error(_gl.getShaderInfoLog(frag))
    }
    const view = await matchView(
      render,
      f,
      [newBall(f.start), newBall({ x: 0, z: 0 })],
      false,
    )
    window.shot = (speaker, index, action, age, mouth) => {
      view.draw(
        {
          movie: {
            speaker,
            index,
            action,
            age,
            mouth,
            duration: 1.13,
            elapsed: age + 2,
          },
          time: age,
        },
        0.016,
      )
      return canvas.toDataURL()
    }
  })
  for (const [id, speaker, index, action, age = 0.75, mouth = 0.32] of [
    ['challenge', 0, 2, 'challenge'],
    ['windup', 1, 3, 'windup'],
    ['slap', 1, 4, 'slap', 0.14],
    ['wide', 1, 0],
    ['tom', 0, 1],
    ['preston', 1, 2],
    ['indicate', 0, 5, 'indicate'],
    ['flinch', 1, 3, 'flinch', 0.15],
    ['square', 1, 2, 'square'],
    ['clash', 1, 4, 'clash', 0.16, 0.8],
    ['sulk', 1, 6, 'sulk'],
    ['offer', 0, 2, 'offer'],
    ['snub', 1, 3, 'snub', 0.43],
  ]) {
    const data = await page.evaluate(
      (args) => window.shot(...args),
      [speaker, index, action, age, mouth],
    )
    await sharp(Buffer.from(data.split(',')[1], 'base64'))
      .webp({ quality: 85 })
      .toFile('public/scenes/' + id + '.webp')
    console.log(id)
  }
} finally {
  await browser.close()
  await server.close()
}
