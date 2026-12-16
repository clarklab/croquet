// Play through the peg with touch controls, observing actual Web Audio starts.
import { chromium, devices } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const lite = !!process.env.LITE
const reduced = !!process.env.REDUCE
const dir = 'screens/encore/'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    ...devices['Pixel 7'],
    viewport: { width: 400, height: 780 },
    deviceScaleFactor: 1,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  })
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await page.addInitScript((lite) => {
    if (lite) {
      const context = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (name, ...rest) {
        return name.startsWith('webgl')
          ? null
          : context.call(this, name, ...rest)
      }
    }
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (dest, ...args) {
      if (this instanceof AudioBufferSourceNode && dest instanceof GainNode)
        this.volume = dest.gain
      return connect.call(this, dest, ...args)
    }
    const play = AudioBufferSourceNode.prototype.start
    window.tracks = []
    window.ducked = false
    setInterval(() => {
      const gain = window.tracks.at(-1)?.volume.value
      if (
        gain > 0.04 &&
        gain < 0.072 &&
        !document.querySelector('#speech')?.hidden
      )
        window.ducked = true
    }, 25)
    window.cheers = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop && this.buffer.duration > 60) window.tracks.push(this)
      if (
        this.buffer.numberOfChannels === 2 &&
        Math.abs(this.buffer.duration - 2.45) < 0.02
      )
        window.cheers.push(this.buffer)
      return play.apply(this, args)
    }
    // Keep the frame stable for each snapshot while the Web Audio clock runs.
    const schedule = requestAnimationFrame
    let stamp = 0,
      frozen = false
    window.requestAnimationFrame = (cb) =>
      schedule((t) => {
        if (!frozen) stamp = Math.max(t, stamp + 45)
        cb(stamp)
      })
    window.freeze = (value) => {
      frozen = value
    }
  }, lite)
  const tap = (a) => page.tap('[data-action=' + a + ']:visible')
  const visible = (id) => page.waitForSelector('#' + id + ':visible')
  const snap = (id) =>
    page.screenshot({
      path: dir + (reduced ? 'still' : lite ? 'light' : 'full') + id + '.jpg',
      quality: 96,
    })
  await page.goto(process.env.URL_TEST || 'http://127.0.0.1:5173/')
  await tap('play')
  await page.waitForFunction(() => window.tracks[0]?.volume.value > 0.15)
  await tap('start')
  await visible(lite ? 'lite' : 'world')
  if (!lite && !reduced && (await page.locator('#intro').isVisible()))
    await page.tap('#intro')
  await visible('target')

  await tap('pause')
  await snap('pause')
  await tap('music')
  await page.waitForFunction(() => window.tracks[0].volume.value < 0.01)
  assert.equal(
    await page.evaluate(() => localStorage.getItem('ivey-music')),
    'false',
  )
  await tap('music')
  await page.waitForFunction(() => window.tracks[1]?.volume.value > 0.05)
  await tap('audio')
  await page.waitForFunction(
    () => window.tracks[1].context.state === 'suspended',
  )
  await tap('audio')
  await page.waitForFunction(() => window.tracks[2]?.volume.value > 0.05)
  await tap('back')
  const seen = []
  const calls = []
  for (let n = 0; n < 9; n++) {
    await tap('aim')
    const type = await page.evaluate(async () => {
      const byId = (id) => document.getElementById(id)
      const next = () => new Promise(requestAnimationFrame)
      await next()
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
      for (let i = 0; i < 42; i++) {
        await next()
        if (
          parseFloat(byId('fill').style.width) >
          parseFloat(byId('sweet').style.left) + 1
        )
          break
      }
      dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
      for (let i = 0; i < 185; i++) {
        await next()
        const c = byId('encore')
        if (!c.hidden) {
          for (let j = 0; j < 7; j++) await next()
          window.freeze(true)
          return c.dataset.score
        }
        if (i > 18 && !byId('target').hidden) return 'miss'
      }
      throw Error('no shot outcome')
    })
    if (type === 'miss') continue
    const hasInk = await page.locator('#encore').evaluate((c) => {
      const center = c
        .getContext('2d')
        .getImageData(c.width / 2, c.height * 0.346, 1, 1)
      return center.data[3] === 255
    })
    assert.ok(hasInk, 'the celebration should be visible')
    calls.push(await page.locator('#encore').getAttribute('data-call'))
    await snap(type + n)
    seen.push(type)
    await page.evaluate(() => window.freeze(false))
    if (type === 'peg') {
      await page.waitForSelector('dialog[open][data-screen=finish]')
      break
    }
    await visible('target')
    assert.ok(await page.locator('#encore').isHidden())
  }
  assert.deepEqual(seen, ['hoop', 'hoop', 'hoop', 'peg'])
  assert.ok(await page.locator('#encore').isHidden())
  assert.deepEqual([...calls].sort(), ['BOOM!', 'NICE!', 'WOO!', 'YEAH!'])
  assert.equal(await page.evaluate(() => window.cheers.length), 4)
  assert.equal(await page.evaluate(() => new Set(window.cheers).size), 4)
  assert.ok(
    await page.evaluate(() => window.ducked),
    'voice should duck the soundtrack',
  )
  assert.deepEqual(errors, [])
  console.log(
    lite ? 'Canvas' : 'WebGL',
    reduced ? 'reduced' : 'animated',
    calls,
    'music, voice ducking, toggle, cheers and scorecard passed',
  )
} finally {
  await browser.close()
}
