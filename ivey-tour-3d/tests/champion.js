import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('screens', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  })
  await page.addInitScript(() =>
    localStorage.setItem('ivey-records-v1', '{"0":5,"1":6,"2":9}'),
  )
  await page.goto(process.env.URL_TEST || 'http://127.0.0.1:5173')
  await page.locator('[data-action=records]').click()
  assert.match(await page.locator('.cup').innerText(), /Golden mallet unlocked/)
  await page.locator('[data-action=course1]').click()
  await page.locator('[data-action=start]').click()
  await page.waitForSelector('#target.locked:visible')
  await page.screenshot({ path: 'screens/champion.jpg', quality: 96 })
} finally {
  await browser.close()
}
