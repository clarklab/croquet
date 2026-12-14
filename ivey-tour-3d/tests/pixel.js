import { chromium, devices } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

await mkdir('screens', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const url = process.env.URL_TEST || 'http://127.0.0.1:5173/'
const errors = []
try {
  for (const test of ['loss', 'off', 'white']) {
    const p = await browser.newPage({
      ...devices['Pixel 7'],
      viewport: { width: 412, height: 717 },
      reducedMotion: test === 'white' ? 'reduce' : 'no-preference',
    })
    p.setDefaultTimeout(30000)
    p.on('pageerror', (error) => errors.push(error.message))
    p.on('response', (response) => {
      if (response.status() >= 400) errors.push(response.url())
    })
    p.on('console', (m) => {
      if (
        m.type() === 'error' &&
        !(test === 'off' && m.text().includes('WebGL context'))
      )
        errors.push(m.text().slice(0, 300))
    })
    if (test === 'off')
      await p.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type.startsWith('webgl')
            ? null
            : original.call(this, type, ...args)
        }
      })
    if (test === 'white')
      await p.addInitScript(() => {
        const original = WebGL2RenderingContext.prototype.readPixels
        WebGL2RenderingContext.prototype.readPixels = function (...args) {
          if (
            this.canvas.id === 'world' &&
            !this.canvas.classList.contains('hero') &&
            args[2] === 1 &&
            args[3] === 1
          ) {
            args[6].fill(255)
            return
          }
          return original.apply(this, args)
        }
      })
    const tap = (a) => p.tap('[data-action=' + a + ']:visible')
    // Sample only the scene. Checking DOM controls alone misses a dead GPU.
    async function lawn(name) {
      const png = await p.screenshot({
        path: 'screens/' + name + '.png',
        scale: 'css',
      })
      const raw = await sharp(png)
        .extract({ left: 10, top: 310, width: 390, height: 220 })
        .removeAlpha()
        .raw()
        .toBuffer()
      let green = 0,
        red = 0
      for (let i = 0; i < raw.length; i += 3) {
        if (raw[i + 1] > raw[i] + 8 && raw[i + 1] > raw[i + 2] + 20) green++
        if (raw[i] > raw[i + 1] + 65 && raw[i] > raw[i + 2] + 65) red++
      }
      assert(
        green > 12000 && red > 40,
        name + ' missing lawn or red ball ' + green + ' ' + red,
      )
    }
    await p.goto(url)
    if (test === 'off') {
      await p.waitForFunction(() => {
        const model = document.querySelector('#portrait')
        return (
          model.src.endsWith('/idle.webp') &&
          model.complete &&
          model.naturalWidth > 0
        )
      })
    } else {
      await p.waitForSelector('#portrait[hidden]', { state: 'attached' })
      if (test === 'loss') {
        const face = () =>
          p.screenshot({
            clip: { x: 200, y: 280, width: 130, height: 155 },
            scale: 'css',
          })
        const start = await face()
        await p.waitForTimeout(810)
        assert(!start.equals(await face()), 'Title model should move')
        await p.screenshot({
          path: 'screens/pixel-title.jpg',
          quality: 92,
          scale: 'css',
        })
      }
    }
    await tap('play')
    await tap('start')
    await p.waitForSelector('#target.locked:visible')
    if (test === 'loss') {
      await p.waitForSelector('#world:visible')
      await lawn('pixel-webgl')
      await tap('swing')
      await p.waitForFunction(() =>
        document.querySelector('#stats').innerText.includes('02'),
      )
      await p.evaluate(() =>
        document
          .querySelector('#world')
          .getContext('webgl2')
          .getExtension('WEBGL_lose_context')
          .loseContext(),
      )
    }
    await p.waitForSelector('#lite:visible')
    await p.waitForTimeout(520)
    await lawn('pixel-' + test)
    if (test === 'loss')
      assert.match(await p.locator('#stats').innerText(), /02/)
    await tap('aim')
    await p.waitForSelector('#target.locked:visible')
    await tap('swing')
    await p.waitForFunction(
      (n) => document.querySelector('#stats').innerText.includes(n),
      test === 'loss' ? '03' : '02',
    )
    await tap('pause')
    await tap('confirm')
    await tap('home')
    await p.waitForSelector('#portrait:visible')
    console.log('Passed', test)
    await p.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
