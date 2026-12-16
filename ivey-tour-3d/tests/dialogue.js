import sharp from 'sharp'
import { chromium, devices } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('screens/booth', { recursive: true })
const lite = !!process.env.LITE
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({
    ...devices['Pixel 7'],
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 1,
  })
  p.setDefaultTimeout(24000)
  const errors = []
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 425))
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  const paths = []
  p.on('request', (r) => {
    if (r.url().includes('/scenes/')) errors.push('Loaded a still ' + r.url())
    if (r.url().includes('/voices/')) paths.push(r.url().split('/').pop())
  })
  await p.addInitScript((lite) => {
    if (lite) {
      const ctx = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (key, ...args) {
        return key.startsWith('webgl') ? null : ctx.call(this, key, ...args)
      }
    }
    // Count actual playback of decoded MP3 buffers, independent of cues.
    const decoded = new WeakSet()
    const decode = AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData = async function (bytes) {
      const b = await decode.call(this, bytes)
      if (b.numberOfChannels === 1) decoded.add(b)
      return b
    }
    window.recordings = []
    const play = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (decoded.has(this.buffer))
        window.recordings.push([
          this.context.state,
          this.buffer.duration,
          args[1],
        ])
      return play.apply(this, args)
    }
  }, lite)
  const tap = (a) => p.tap('[data-action=' + a + ']:visible')
  const visible = (s) => p.waitForSelector(s + ':visible')
  const snap = (name) =>
    p.screenshot({
      path: 'screens/booth/' + (lite ? 'low' : 'gl') + name + '.jpg',
      quality: 95,
    })
  // Compare the actors inside one spoken line, away from the subtitle
  // and HUD. A new caption or a cut to another still must not count.
  async function motion(label) {
    const caption = await p.locator('#speech').textContent()
    const pixels = async () =>
      sharp(
        await p.screenshot({
          clip: { x: 62, y: 223, width: 266, height: 302 },
        }),
      )
        .greyscale()
        .raw()
        .toBuffer()
    const first = await pixels()
    await p.waitForTimeout(365)
    const next = await pixels()
    assert.equal(await p.locator('#speech').textContent(), caption)
    let changed = 0
    for (let i = 0; i < first.length; i++)
      if (Math.abs(first[i] - next[i]) > 25) changed++
    assert.ok(changed > first.length * 0.045, label + ' appeared frozen')
  }
  const phrase = (text) =>
    p.waitForFunction((text) => {
      const box = document.querySelector('#speech')
      return !box.hidden && box.textContent.includes(text)
    }, text)
  const shots = () =>
    p
      .locator('[data-shots]')
      .evaluateAll((rows) => rows.map((r) => +r.dataset.shots))
  const played = () => p.evaluate(() => window.recordings)
  await p.goto(process.env.URL_TEST || 'http://127.0.0.1:5173/')
  await tap('play')
  await tap('mode1')
  await tap('start')
  await visible('#intro.film')
  await phrase('private lesson')
  await p.waitForTimeout(290)
  await snap('start')
  await phrase('Excellent')
  await motion('Thomas in the introduction')
  await snap('tom')
  await phrase('professional')
  await snap('preston')
  await p.tap('#intro')
  await visible('#target')
  assert.deepEqual(await shots(), [0, 0])
  assert.ok((await played()).length >= 3)
  await snap('aim')
  await tap('taunt')
  await visible('#intro.film')
  await visible('#speech')
  await motion('taunt')
  await snap('taunt')
  await p.waitForSelector('#speech[data-speaker="1"]:visible')
  await motion('reply')
  await snap('reply')
  await visible('#target')
  assert.deepEqual(await shots(), [0, 0])
  assert.ok(await p.locator('#taunt').isHidden())
  await tap('pause')
  await tap('booth')
  await snap('booth')
  await tap('film-scuffle')
  await phrase('on purpose')
  await p.waitForTimeout(350)
  await p.evaluate(() => window.dispatchEvent(new Event('blur')))
  await visible('dialog')
  const n = (await played()).length
  await p.waitForTimeout(500)
  assert.equal((await played()).length, n)
  await tap('back')
  await phrase('on purpose')
  const offset = (await played()).at(-1)[2]
  assert.ok(offset > 0, 'scene audio did not resume at the saved offset')
  await phrase('Put ’em up')
  await p.waitForTimeout(460)
  await snap('square')
  await phrase('Time out')
  await snap('clash')
  await phrase('good one')
  await snap('sulk')
  await visible('#target')
  await visible(lite ? '#lite' : '#world')
  assert.deepEqual(await shots(), [0, 0])
  await tap('pause')
  await tap('booth')
  await tap('voices')
  await tap('voices')
  const before = (await played()).length
  await tap('film-redWins')
  await phrase('Shake on it')
  assert.equal((await played()).length, before)
  await p.keyboard.press('Escape')
  await visible('#target')
  await tap('opponent')
  await p.keyboard.down('Space')
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowDown')
  await p.waitForFunction(
    () => parseFloat(document.querySelector('#fill').style.width) > 48,
  )
  await p.keyboard.up('Space')
  await phrase('on purpose')
  await p.tap('#intro')
  await visible('#stats[data-turn="1"]')
  await visible('#target')
  assert.deepEqual(await shots(), [1, 0])
  await visible('#stats[data-turn="0"]')
  await visible('#target')
  assert.deepEqual(await shots(), [1, 1])
  assert.ok((await played()).every((s) => s[0] === 'running'))
  assert.deepEqual(errors, [])
  console.log(
    lite ? 'Canvas' : 'WebGL',
    'intro, spoken taunts, theatre, scene pause/resume, captions, automatic scuffle and CPU handoff passed',
    paths.length,
    'downloads,',
    (await played()).length,
    'clips played',
  )
} finally {
  await browser.close()
}
