import { chromium, devices } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('screens/skills', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const lite = !!process.env.LITE
try {
  const p = await browser.newPage({
    ...devices['Pixel 7'],
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  const errors = []
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  const tap = (action) => p.tap('[data-action=' + action + ']:visible')
  const snap = async (name) => {
    await p.waitForTimeout(650)
    await p.screenshot({
      path: 'screens/skills/' + (lite ? 'lite' : 'gl') + name + '.jpg',
      quality: 96,
    })
  }
  const turn = async (i) => {
    await p.waitForSelector('#stats[data-turn="' + i + '"]')
    await p.waitForSelector('#target:visible')
    await p.waitForSelector(lite ? '#lite:visible' : '#world:visible')
  }
  await p.goto(process.env.URL_TEST || 'http://127.0.0.1:5173/')
  await tap('play')
  await tap('mode2')
  await tap('start')
  if (lite) {
    await p.waitForSelector('#target:visible')
    await tap('pause')
    await tap('lite')
  }
  await turn(0)
  await snap('open')
  await tap('opponent')
  await p.waitForFunction(() =>
    document.querySelector('#target').textContent.includes('Blue'),
  )
  await snap('full')
  for (let i = 0; i < 12; i++) await p.keyboard.press('ArrowLeft')
  await p.waitForFunction(() =>
    document.querySelector('#target').textContent.includes('22° cut'),
  )
  await snap('cut')
  await p.keyboard.down('Space')
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowUp')
  assert.equal(await p.locator('#spinLabel').textContent(), 'Top 100%')
  await snap('follow')
  await p.keyboard.press('Escape')
  await p.keyboard.up('Space')
  await tap('back')
  await tap('aim')
  await p.waitForFunction(() =>
    document.querySelector('#target').textContent.includes('Hoop'),
  )
  await tap('opponent')
  await p.keyboard.down('Space')
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowDown')
  assert.equal(await p.locator('#spinLabel').textContent(), 'Back 100%')
  await snap('stop')
  await p.waitForFunction(() =>
    document.querySelector('#tip').textContent.includes('Blue out'),
  )
  await p.keyboard.up('Space')
  await p.waitForFunction(() =>
    document.querySelector('#toast').textContent.includes('Out of bounds'),
  )
  await snap('out')
  await turn(1)
  assert.ok(await p.locator('#spin').isHidden())
  await snap('line')
  assert.match(await p.locator('#tip').innerText(), /No penalty/i)
  await tap('swing')
  await turn(0)
  assert.deepEqual(
    await p
      .locator('[data-shots]')
      .evaluateAll((rows) => rows.map((r) => +r.dataset.shots)),
    [1, 1],
  )
  assert.equal(await p.locator('#opponent').isEnabled(), true)
  assert.deepEqual(errors, [])
  console.log(
    'Split preview, clearance, out and re-entry passed',
    lite ? 'Canvas' : 'WebGL',
  )
} finally {
  await browser.close()
}
