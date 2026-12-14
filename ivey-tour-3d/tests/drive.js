// Advance the actual game loop in fixed frame intervals so even a slow
// software GPU can capture the whole stroke, including the short downswing.
import { chromium, devices } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const capture = !!process.env.CAPTURE
const lite = !!process.env.LITE
const dir = lite ? 'screens/light-drive' : 'screens/drive'
await mkdir(dir, { recursive: true })
try {
  const p = await browser.newPage({
    ...devices['Pixel 7'],
    viewport: { width: 400, height: 720 },
    deviceScaleFactor: 1.8,
  })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    const schedule = requestAnimationFrame
    let held = false,
      now,
      queue = []
    window.requestAnimationFrame = (cb) =>
      schedule((t) => {
        if (held) queue.push(cb)
        else cb(t)
      })
    window.holdFrames = () => {
      now = performance.now()
      held = true
    }
    window.advanceFrame = async () => {
      await new Promise((resolve) => schedule(resolve))
      now += 1000 / 30
      const callbacks = queue
      queue = []
      for (const callback of callbacks) callback(now)
    }
  })
  await p.goto(process.env.URL_TEST || 'http://127.0.0.1:5173/')
  const tap = (a) => p.tap('[data-action=' + a + ']:visible')
  await tap('play')
  await tap('start')
  await p.waitForSelector('#intro:visible')
  await p.tap('#intro')
  await p.waitForSelector('#target.locked:visible')
  if (lite) {
    await tap('pause')
    await tap('lite')
    await p.waitForSelector('#lite:visible')
    await p.waitForTimeout(490)
  } else await p.waitForSelector('#world:visible')
  const { x, y } = await p.locator('[data-action=swing]').boundingBox()
  await p.mouse.move(x + 60, y + 20)
  await p.evaluate(() => window.holdFrames())
  const counts = []
  for (let frame = 0; frame < 184; frame++) {
    if (frame === 14) await p.mouse.down()
    if (frame === 42) await p.mouse.up()
    await p.evaluate(() => window.advanceFrame())
    const sample = frame >= 88 && frame <= 108 && frame % 2 === 0
    if (!capture && !sample && ![0, 38, 115, 183].includes(frame)) continue
    const jpeg = await p.screenshot({ type: 'jpeg', quality: 92 })
    await writeFile(dir + '/' + String(frame).padStart(3, '0') + '.jpg', jpeg)
    if (sample) {
      // Track the cream band passing across the centre of the red ball.
      const data = await sharp(jpeg)
        .extract({ left: 306, top: 850, width: 88, height: 88 })
        .removeAlpha()
        .raw()
        .toBuffer()
      let bright = 0
      for (let i = 0; i < data.length; i += 3)
        if (data[i] > 174 && data[i + 1] > 150 && data[i + 2] > 90) bright++
      counts.push(bright)
    }
  }
  console.log('Stripe pixels:', counts)
  assert(
    Math.max(...counts) - Math.min(...counts) > 250,
    'Stripe should rotate across the ball',
  )
  assert.match(await p.locator('#stats').innerText(), /1\/3/)
  assert.deepEqual(errors, [])
  console.log(
    'Scored a hoop and verified visible rotation on',
    lite ? 'light graphics' : 'WebGL',
  )
} finally {
  await browser.close()
}
