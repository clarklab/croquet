import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('screens', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  p.setDefaultTimeout(25000)
  let errors = []
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text())
      errors.push(m.text())
    }
  })
  await p.goto(process.env.URL_TEST || 'http://127.0.0.1:5173/')
  const tap = (a) =>
    p
      .locator('[data-action="' + a + '"]:visible')
      .first()
      .tap()
  const snap = (name) =>
    p.screenshot({ path: 'screens/' + name + '.jpg', quality: 94 })
  const client = await p.context().newCDPSession(p)
  async function touch(type, x, y) {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touch' + type,
      touchPoints: x ? [{ x, y }] : [],
    })
  }
  await tap('help')
  await tap('back')
  await tap('audio')
  await tap('audio')
  await tap('play')
  await tap('start')
  await p.waitForSelector('#target.locked:visible')
  await tap('map')
  await snap('map')
  await tap('back')
  await tap('pause')
  await tap('help')
  await tap('back')
  await tap('back')
  await touch('Start', 160, 400)
  await touch('Move', 235, 400)
  await touch('End')
  await p.waitForSelector('#target:not(.locked)')
  const aim = async () => {
    await tap('aim')
    await p.waitForSelector('#target.locked:visible')
  }
  const shoot = async () => {
    const { x, y } = await p.locator('[data-action=swing]').boundingBox()
    await touch('Start', x + 25, y + 25)
    await p.waitForFunction(() => {
      let meter = document.querySelector('#fill'),
        zone = document.querySelector('#sweet')
      return parseFloat(meter.style.width) >= parseFloat(zone.style.left)
    })
    await touch('End')
    console.log(
      'Shot',
      await p.locator('#target').textContent(),
      await p.locator('#tip').textContent(),
    )
    await p.waitForSelector('#console', { state: 'hidden' })
  }
  for (let i = 0; i < 9; i++) {
    await aim()
    await shoot()
    if (!i) {
      await p.waitForTimeout(500)
      await snap('rolling')
    }
    await p.waitForSelector('#target:visible,[data-action=next]')
    if (await p.locator('[data-action=next]').count()) break
    if (!i) await snap('second')
  }
  await p.waitForSelector('[data-action=next]')
  await snap('finish')
  const scorecard = await p.locator('#popup').innerText()
  await tap('replay')
  await p.waitForSelector('#replay:visible')
  await p.keyboard.press('Escape')
  await p.waitForSelector('[data-action=next]:visible')
  assert.equal(await p.locator('#popup').innerText(), scorecard)
  await tap('home')
  await tap('records')
  assert.match(await p.locator('dialog').textContent(), /strokes/)
  await tap('back')
  for (let mode of [1, 2]) {
    await tap('play')
    await tap('mode' + mode)
    await tap('course' + mode)
    await tap('start')
    await p.waitForSelector('#target:visible')
    await tap('swing')
    await p.waitForSelector('#stats[data-turn="1"]')
    await p.waitForSelector('#target:visible')
    assert.match(
      await p.locator('#stats [aria-current=true]').innerText(),
      mode === 1 ? /CPU/ : /BLUE/,
    )
    await snap('versus' + mode)
    if (mode === 1)
      await p.waitForFunction(() => document.querySelector('#console').hidden)
    await tap('pause')
    await tap('confirm')
    await tap('home')
    console.log('Verified mode', mode)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
