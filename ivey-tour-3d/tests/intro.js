import { chromium } from 'playwright'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  for (const [width, height] of [
    [393, 852],
    [1280, 720],
  ]) {
    const p = await browser.newPage({ viewport: { width, height } })
    p.on('pageerror', console.error)
    await p.goto(process.env.URL_TEST || 'http://127.0.0.1:5173')
    await p.locator('[data-action=play]').click()
    await p.locator('[data-action=start]').click()
    await p.waitForSelector('#intro:visible')
    await p.waitForTimeout(340)
    await p.screenshot({ path: 'screens/intro' + width + '.jpg', quality: 96 })
    await p.locator('#intro').click()
    await p.waitForSelector('#target.locked:visible')
    await p.screenshot({ path: 'screens/lawn' + width + '.jpg', quality: 96 })
    await p.close()
  }
} finally {
  await browser.close()
}
