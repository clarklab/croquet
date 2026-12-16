// Play both results against a repeatable CPU using the real input handlers.
// Run at a smaller resolution so full games can play on a software canvas.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  for (const red of [true, false]) {
    const p = await browser.newPage({
      viewport: { width: 380, height: 720 },
      deviceScaleFactor: 0.55,
      hasTouch: true,
      isMobile: true,
    })
    const errors = []
    p.on('pageerror', (e) => {
      console.log(e)
      errors.push(e)
    })
    await p.addInitScript((red) => {
      localStorage.setItem('ivey-audio', 'false')
      const context = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (key, ...args) {
        return key.startsWith('webgl') ? null : context.call(this, key, ...args)
      }
      const schedule = window.requestAnimationFrame
      let stamp = 0
      window.requestAnimationFrame = (cb) =>
        schedule(() => {
          stamp = Math.max(stamp + 66, performance.now())
          cb(stamp)
        })
      Math.random = () => (red ? 0.998 : 0.5)
    }, red)
    await p.goto(process.env.URL_TEST || 'http://127.0.0.1:5173/')
    for (const a of ['play', 'mode1', 'start'])
      await p.tap('[data-action=' + a + ']:visible')
    await p.waitForSelector('#intro.film')
    const result = await p.evaluate(async (red) => {
      const byId = (id) => document.getElementById(id)
      const films = []
      let charged = false,
        aimed = false,
        fired = false
      for (let i = 0; i < 3400; i++) {
        await new Promise(requestAnimationFrame)
        if (!byId('intro').hidden) {
          films.push(byId('slate').querySelector('strong').textContent)
          byId('intro').click()
        }
        if (byId('popup').open)
          return { films, heading: byId('heading').textContent }
        if (byId('stats').dataset.turn !== '0') {
          fired = false
          continue
        }
        if (fired || byId('target').hidden) continue
        if (!aimed) {
          byId('aim').click()
          aimed = true
          continue
        }
        if (!charged) {
          dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
          charged = true
          continue
        }
        if (
          !red ||
          parseFloat(byId('fill').style.width) >
            parseFloat(byId('sweet').style.left) + 1
        ) {
          dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
          charged = false
          aimed = false
          fired = true
        }
      }
      return { films, heading: 'unfinished' }
    }, red)
    console.log(result)
    assert.equal(result.heading, red ? 'You win!' : 'Preston wins!')
    assert.equal(
      result.films.at(-1),
      red ? 'The handshake' : 'The victory speech',
    )
    assert.equal(result.films[0], 'The welcome committee')
    assert.deepEqual(errors, [])
    await p.close()
  }
} finally {
  await browser.close()
}
