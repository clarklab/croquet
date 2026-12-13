import { webkit } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('screens', { recursive: true })
const browser = await webkit.launch()
try {
  const p = await browser.newPage({
    viewport: { width: 393, height: 852 },
    isMobile: true,
    hasTouch: true,
  })
  p.setDefaultTimeout(12000)
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await p.goto(process.env.URL_TEST || 'http://127.0.0.1:5173/')
  const tap = (a) =>
    p
      .locator('[data-action="' + a + '"]:visible')
      .first()
      .tap()
  await p.waitForTimeout(520)
  await p.screenshot({ path: 'screens/webkit.jpg' })
  await tap('play')
  await tap('course2')
  await tap('start')
  await p.waitForSelector('#target.locked:visible')
  await p.screenshot({ path: 'screens/iosgame.jpg' })
  await tap('swing')
  await p.waitForFunction(() => document.querySelector('#console').hidden)
  await p.waitForFunction(() =>
    document.querySelector('#stats').innerText.includes('02'),
  )
  await tap('pause')
  await tap('restart')
  await tap('start')
  await p.waitForSelector('#target.locked:visible')
  await tap('pause')
  await tap('confirm')
  await tap('home')
  assert.deepEqual(errors, [])
  console.log('WebKit start, tap swing, restart and return passed')
} finally {
  await browser.close()
}
