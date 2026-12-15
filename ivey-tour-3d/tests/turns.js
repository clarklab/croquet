// Play through a successful opening stroke. Waiting for a name in the
// scoreboard alone can't prove a second ball was struck.
import { chromium, devices } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('screens/turns', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const lite = !!process.env.LITE
try {
  for (const mode of [1, 2]) {
    const p = await browser.newPage({
      ...devices['Pixel 7'],
      viewport: { width: 390, height: 780 },
      deviceScaleFactor: 1,
      reducedMotion: lite ? 'reduce' : 'no-preference',
    })
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.log(e.message)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 220))
    })
    const snap = (name) =>
      p.screenshot({
        path: 'screens/turns/' + (lite ? 'lite' : 'gl') + mode + name + '.jpg',
        quality: 94,
      })
    const tap = (a) => p.tap('[data-action=' + a + ']:visible')
    const waitTurn = async (turn) => {
      await p.waitForSelector('#stats[data-turn="' + turn + '"]')
      await p.waitForSelector('#target:visible')
      await p.waitForSelector(lite ? '#lite:visible' : '#world:visible')
    }
    const shots = () =>
      p
        .locator('#stats [data-shots]')
        .evaluateAll((rows) => rows.map((r) => +r.dataset.shots))
    const shoot = async () => {
      const button = p.locator('[data-action=swing]')
      assert.ok(await button.isEnabled())
      await tap('aim')
      await p.waitForSelector('#target.locked:visible')
      const { x, y } = await button.boundingBox()
      const client = await p.context().newCDPSession(p)
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: x + 24, y: y + 22 }],
      })
      await p.waitForFunction(
        () =>
          parseFloat(document.querySelector('#fill').style.width) >
          parseFloat(document.querySelector('#sweet').style.left) + 1.2,
      )
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
      await client.detach()
      await p.waitForSelector('#console', { state: 'hidden' })
    }
    await p.goto(process.env.URL_TEST || 'http://127.0.0.1:5173/')
    await tap('play')
    await tap('mode' + mode)
    await tap('start')
    if (!lite) await p.tap('#intro')
    else {
      await p.waitForSelector('#target:visible')
      await tap('pause')
      await tap('lite')
    }
    await waitTurn(0)
    await p.waitForTimeout(350)
    await snap('open')
    assert.deepEqual(await shots(), [0, 0])
    await shoot()
    await waitTurn(1)
    assert.match(
      await p.locator('#stats [data-shots]').first().innerText(),
      /1\/3/,
    )
    assert.deepEqual(await shots(), [1, 0])
    assert.equal(
      await p.locator('[data-action=swing]').isDisabled(),
      mode === 1,
    )
    await snap('blue')
    if (mode === 2) await shoot()
    else await p.waitForSelector('#console', { state: 'hidden' })
    assert.deepEqual(await shots(), [1, 1])
    await waitTurn(0)
    assert.ok(await p.locator('[data-action=swing]').isEnabled())
    await snap('return')
    assert.deepEqual(await shots(), [1, 1])
    if (!lite) {
      await tap('pause')
      await tap('replay')
      await p.waitForSelector('#replay:visible')
      await p.waitForTimeout(320)
      await snap('replay')
      await p.tap('#replay')
      await tap('back')
      await waitTurn(0)
      assert.deepEqual(await shots(), [1, 1])
    }
    if (lite && mode === 2) {
      await tap('pause')
      await tap('restart')
      await tap('start')
      await p.waitForSelector('#target:visible')
      await tap('pause')
      await tap('lite')
      await waitTurn(0)
      await tap('swing')
      await waitTurn(1)
      // Aim Blue across the short opening shot by Red to force a roquet.
      await p.mouse.move(355, 380)
      await p.mouse.down()
      await p.mouse.move(130, 380, { steps: 5 })
      await p.mouse.up()
      await p.keyboard.down('Space')
      await p.waitForFunction(
        () => parseFloat(document.querySelector('#fill').style.width) > 32,
      )
      await p.keyboard.up('Space')
      await p.waitForFunction(
        () => document.querySelector('#toast').textContent === 'Ball contact!',
      )
      await waitTurn(0)
      assert.deepEqual(await shots(), [1, 1])
    }
    assert.deepEqual(errors, [])
    console.log(
      mode === 1 ? 'CPU shot automatically' : 'Player 2 shot by touch',
      lite ? 'Canvas' : 'WebGL',
      'and passed back to Red',
    )
    await p.close()
  }
} finally {
  await browser.close()
}
