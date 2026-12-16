// Exercise real touch capture, including motion beyond the Swing button.
import { chromium, devices } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const lite = !!process.env.LITE
const dir = 'screens/spin/'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    ...devices['Pixel 7'],
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  if (lite)
    await page.addInitScript(() => {
      const context = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (name, ...rest) {
        return name.startsWith('webgl')
          ? null
          : context.call(this, name, ...rest)
      }
    })
  const cdp = await page.context().newCDPSession(page)
  const tap = (a) => page.tap('[data-action=' + a + ']:visible')
  const snap = (name) =>
    page.screenshot({
      path: dir + (lite ? 'lite' : 'gl') + name + '.jpg',
      quality: 96,
    })
  const visible = (id) => page.waitForSelector('#' + id + ':visible')
  const dial = page.locator('#spin')
  const label = page.locator('#spinLabel')
  const swing = page.locator('[data-action=swing]')
  let x, y
  const touch = (type, dx = 0, dy = 0) =>
    cdp.send('Input.dispatchTouchEvent', {
      type: 'touch' + type,
      touchPoints: ['End', 'Cancel'].includes(type)
        ? []
        : [{ x: x + dx, y: y + dy }],
    })
  const start = async () => {
    const rect = await swing.boundingBox()
    x = Math.round(rect.x + rect.width * 0.5)
    y = Math.round(rect.y + rect.height * 0.42)
    await touch('Start')
    await visible('spin')
    const ball = await dial.locator('svg').boundingBox()
    assert.ok(ball.width >= 88 && Math.abs(ball.width - ball.height) < 1)
    assert.match(await label.textContent(), /Drag for spin/i)
  }
  const steer = async (dx, dy, expected) => {
    await touch('Move', dx, dy)
    await page.waitForFunction(
      (text) => document.querySelector('#spinLabel').textContent === text,
      expected,
      { timeout: 2000 },
    )
  }
  await page.goto(process.env.URL_TEST || 'http://127.0.0.1:5173/')
  await tap('play')
  await tap('mode2')
  await tap('start')
  await visible('target')
  await visible(lite ? 'lite' : 'world')
  assert.equal(await page.locator('#strokes').count(), 0)
  assert.ok(await dial.isHidden())
  await snap('aim')
  await start()
  await snap('center')
  await steer(0, -60, 'Top 100%')
  await steer(-50, 0, 'Left 100%')
  await steer(0, 44, 'Back 100%')
  await snap('back')
  await steer(0, 0, 'Drag for spin')
  await steer(42, -42, 'Top Right 100%')
  await snap('mix')
  await touch('Cancel')
  await dial.waitFor({ state: 'hidden' })
  await page.waitForFunction(
    () => parseFloat(document.querySelector('#fill').style.width) === 0,
  )
  await tap('opponent')
  await start()
  await steer(55, 0, 'Right 100%')
  await page.waitForFunction(
    () => parseFloat(document.querySelector('#fill').style.width) > 55,
  )
  await snap('right')
  await touch('End')
  await dial.waitFor({ state: 'hidden' })
  await visible('telemetry')
  await page.waitForSelector('#stats[data-turn="1"]')
  await visible('target')
  await start()
  assert.ok(await dial.evaluate((d) => d.classList.contains('blue')))
  await steer(-31, -31, 'Top Left 100%')
  await snap('blue')
  await touch('Cancel')
  await dial.waitFor({ state: 'hidden' })
  for (const [width, height] of [
    [320, 568],
    [780, 360],
  ]) {
    await page.setViewportSize({ width, height })
    await page.keyboard.down('Space')
    await visible('spin')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowRight')
    assert.equal(await label.textContent(), 'Back Right 35%')
    await snap(String(width))
    const rect = await dial.boundingBox()
    assert.ok(
      rect.x >= 0 &&
        rect.y >= 0 &&
        rect.x + rect.width <= width &&
        rect.y + rect.height <= height,
    )
    await page.keyboard.press('Escape')
    await page.keyboard.up('Space')
    await dial.waitFor({ state: 'hidden' })
    await tap('back')
  }
  assert.deepEqual(errors, [])
  console.log(
    lite ? 'Canvas' : 'WebGL',
    'spin touch, recenter, cancel, shot, handoff, keyboard and layout passed',
  )
} finally {
  await browser.close()
}
