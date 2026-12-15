import { chromium, devices } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  await mkdir('screens/reactions', { recursive: true })
  const p = await browser.newPage({
    ...devices['Pixel 7'],
    viewport: { width: 400, height: 760 },
    deviceScaleFactor: 1,
  })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 240))
  })
  const tap = (a) => p.tap('[data-action=' + a + ']:visible')
  const snap = async (id) =>
    p.screenshot({ path: 'screens/reactions/' + id + '.jpg', quality: 96 })
  await p.goto(process.env.URL_TEST || 'http://127.0.0.1:5173/')
  await tap('play')
  await tap('precision')
  await snap('menu')
  await tap('start')
  await p.tap('#intro')
  await p.waitForSelector('#target.locked:visible')
  await snap('setup')
  await p.keyboard.down('Space')
  await p.waitForFunction(
    () => parseFloat(document.querySelector('#fill').style.width) > 56,
  )
  await p.keyboard.up('Space')
  await p.waitForSelector('#reaction:visible')
  assert.equal(
    await p.evaluate(() => document.elementFromPoint(148, 435).id),
    'reaction',
  )
  await p.touchscreen.tap(148, 435)
  await p.waitForSelector('#target:visible')
  const score = await p.locator('#stats').innerText()
  assert.match(score, /1\/3/)
  assert.match(score, /02/)
  await tap('pause')
  await tap('replay')
  await p.waitForSelector('#replay:visible')
  await p.waitForTimeout(490)
  await snap('swing')
  await p.waitForTimeout(560)
  await snap('impact')
  await p.waitForTimeout(1550)
  await snap('roll')
  await p.waitForSelector('[data-action=replay]:visible')
  await tap('replay')
  await p.tap('#replay')
  await tap('back')
  await p.waitForSelector('#world:visible')
  assert.equal(await p.locator('#stats').innerText(), score)
  assert.deepEqual(errors, [])
  console.log(
    'Passed precision play, celebration, replay, skip, WebGL and score preservation.',
  )
} finally {
  await browser.close()
}
