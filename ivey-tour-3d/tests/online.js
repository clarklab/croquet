import { chromium, devices } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('screens/online', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const url = process.env.URL_TEST || 'http://127.0.0.1:5173/'
const clients = [],
  errors = []
const snap = (p, id) =>
  p.screenshot({ path: 'screens/online/' + id + '.jpg', quality: 95 })
const tap = (p, a) => p.tap('[data-action="' + a + '"]:visible')
const swing = '[data-action=swing]'
const setup = async () => {
  const p = await browser.newPage({
    ...devices['Pixel 7'],
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  clients.push(p)
  p.setDefaultTimeout(19000)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  p.on('websocket', (ws) => {
    if (!ws.url().includes('croquet')) return
    ws.on('framereceived', ({ payload }) => {
      const m = JSON.parse(payload)
      if (m.match)
        console.log(
          'seat',
          m.seat,
          'revision',
          m.match.rev,
          'turn',
          m.match.turn,
          'shots',
          m.match.balls.map((b) => b.shots),
          'winner',
          m.match.winner,
        )
      if (m.type === 'error') console.log(m.message)
    })
  })
  await p.addInitScript(
    (lite) => {
      window.WebSocket = class extends WebSocket {
        constructor(...args) {
          super(...args)
          if (new URL(this.url).pathname === '/api/croquet')
            window.matchSocket = this
        }
      }
      if (lite) {
        const context = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (k, ...a) {
          return k.startsWith('webgl') ? null : context.call(this, k, ...a)
        }
      }
      const frame = requestAnimationFrame
      let now = 0
      window.requestAnimationFrame = (cb) =>
        frame((t) => cb((now = Math.max(t, now + 45))))
    },
    !process.env.GL || clients.length === 2,
  )
  return p
}
const waitTurn = async (seat, shots) => {
  await Promise.all(
    clients.map(async (p, i) => {
      await p.waitForSelector('#stats[data-turn="' + seat + '"]')
      await p.waitForSelector(
        swing + (i === seat ? ':enabled' : ':disabled') + ':visible',
      )
      assert.deepEqual(
        await p
          .locator('[data-shots]')
          .evaluateAll((rows) => rows.map((r) => +r.dataset.shots)),
        shots,
      )
    }),
  )
}
async function shoot(p, short = false) {
  await tap(p, 'aim')
  await p.evaluate(async (short) => {
    const frame = () => new Promise(requestAnimationFrame)
    await frame()
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
    if (!short)
      for (let j = 0; j < 50; j++) {
        await frame()
        if (
          parseFloat(document.querySelector('#fill').style.width) >
          parseFloat(document.querySelector('#sweet').style.left) + 1.5
        )
          break
      }
    dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
  }, short)
  await Promise.all(clients.map((c) => c.waitForSelector('#telemetry:visible')))
}
try {
  const red = await setup(),
    blue = await setup()
  await red.goto(url)
  await tap(red, 'play')
  await tap(red, 'mode3')
  await snap(red, 'menu')
  if (process.env.QUICK) {
    await tap(red, 'quick')
    await red.waitForSelector('#roomCode')
    await blue.goto(url)
    await tap(blue, 'play')
    await tap(blue, 'mode3')
    await tap(blue, 'quick')
  } else {
    await tap(red, 'host')
    await tap(red, 'create')
    const code = await red.locator('#roomCode').textContent()
    await snap(red, 'invite')
    await blue.goto(url + '#join=' + code)
    assert.equal(await blue.locator('#code').inputValue(), code)
    await tap(blue, 'join')
  }
  await waitTurn(0, [0, 0])
  await snap(blue, 'guest')
  await blue.evaluate(() => window.matchSocket.close())
  await red.waitForSelector(swing + ':disabled')
  await waitTurn(0, [0, 0])
  await tap(red, 'taunt')
  await Promise.all(clients.map((p) => p.waitForSelector('#speech:visible')))
  assert.equal(
    await red.locator('#speech').textContent(),
    await blue.locator('#speech').textContent(),
  )
  await red.keyboard.down('Space')
  await red.keyboard.press('ArrowLeft')
  await blue.waitForFunction(
    () => parseFloat(document.querySelector('#fill').style.width) > 10,
  )
  await blue.waitForSelector('#spin:visible')
  await snap(blue, 'watch')
  await red.keyboard.press('Escape')
  await red.keyboard.up('Space')
  await tap(red, 'back')
  await waitTurn(0, [0, 0])
  await shoot(red)
  await waitTurn(1, [1, 0])
  await blue.reload()
  await waitTurn(1, [1, 0])
  await shoot(blue, true)
  await waitTurn(0, [1, 1])
  if (!process.env.SHORT) {
    for (let i = 1; i <= 3; i++) {
      await shoot(red)
      if (i === 3) break
      await waitTurn(1, [i + 1, i])
      await shoot(blue, true)
      await waitTurn(0, [i + 1, i + 1])
    }
    for (const p of clients) await p.waitForSelector('[data-action=rematch]')
    await snap(red, 'win')
    await tap(red, 'rematch')
    await tap(blue, 'rematch')
    await waitTurn(1, [0, 0])
  }
  await tap(red, 'pause')
  await tap(red, 'confirm')
  await tap(red, 'home')
  await blue.waitForSelector('dialog[data-screen=finish]')
  assert.match(await blue.locator('#heading').innerText(), /forfeit/i)
  await tap(blue, 'home')
  assert.deepEqual(errors, [])
  console.log('Online round passed', url)
} catch (e) {
  for (const [i, p] of clients.entries()) {
    await snap(p, 'failure' + i)
    console.log(
      await p
        .locator('body')
        .innerText()
        .then((s) => s.slice(-230)),
    )
  }
  throw e
} finally {
  await browser.close()
}
