import { chromium } from 'playwright'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const p = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  hasTouch: true,
  reducedMotion: 'reduce',
})
p.on('console', (m) => console.log(m.text()))
p.on('pageerror', (m) => console.log(m))
await p.goto(process.env.URL_TEST || 'http://127.0.0.1:5173')
const sizes = [
  [1366, 768],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [320, 568],
  [1536, 960],
]
async function snap(type, indexes) {
  for (const i of indexes) {
    const [width, height] = sizes[i]
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(380)
    await p.screenshot({ path: 'screens/' + type + i + '.jpg', quality: 92 })
  }
}
const course = +process.argv[2] || 0
if (!course) await snap('home', [0, 3, 4, 5, 6, 2, 1])
await p.locator('[data-action=play]').tap()
await p.locator('[data-action=course' + course + ']').tap()
if (!course) await snap('play', [1])
await p.locator('[data-action=start]').tap()
await p.waitForSelector('#target.locked:visible')
await snap('game' + course, [1, 0, 2, 5])
await browser.close()
