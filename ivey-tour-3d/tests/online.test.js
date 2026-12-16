import { test } from 'node:test'
import assert from 'node:assert/strict'
import { league } from '../server/league.js'
import { round, play } from '../server/match.js'
import { powerFor } from '../src/physics.js'

const shot = { type: 'shot', aim: 0, power: powerFor(6), x: 0, y: 0, rev: 0 }
test('only the active seat can strike once per revision with a bounded contact point', () => {
  const current = { ...round(0, false), rev: 0 }
  const before = structuredClone(current)
  assert.equal(play(current, 1, shot), null)
  for (const changes of [
    { x: 1, y: 1 },
    { power: 2 },
    { power: 0 },
    { aim: NaN },
    { x: '0' },
    { rev: 2 },
  ]) {
    assert.equal(play(current, 0, { ...shot, ...changes }), null)
  }
  const next = play(current, 0, { ...shot, turn: 1, winner: 1, balls: [] })
  assert.equal(next.winner, null)
  assert.equal(next.balls[0].next, 1)
  assert.equal(next.turn, 1)
  assert.equal(play(next, 1, shot), null)
  assert.deepEqual(current, before)
})
const flush = () => new Promise((resolve) => setImmediate(resolve))
function storage() {
  const data = new Map()
  return {
    async setJSON(code, room, opts) {
      if (data.get(code)?.etag !== opts.onlyIfMatch) return { modified: false }
      const etag = crypto.randomUUID()
      data.set(code, { etag, data: structuredClone(room) })
      return { modified: true, etag }
    },
    async getWithMetadata(code) {
      return data.get(code)
    },
    async delete(code) {
      data.delete(code)
    },
  }
}
class Peer extends EventTarget {
  readyState = 1
  bufferedAmount = 0
  packets = []
  send(raw) {
    this.packets.push(JSON.parse(raw))
  }
  emit(data) {
    this.dispatchEvent(
      new MessageEvent('message', { data: JSON.stringify(data) }),
    )
  }
  close() {
    this.readyState = 3
    this.dispatchEvent(new Event('close'))
  }
  last(type) {
    return this.packets.findLast((p) => p.type === type)
  }
}
async function join(accept, action, key, code) {
  const peer = new Peer()
  accept(peer)
  peer.emit({
    type: 'enter',
    action,
    secret: key.repeat(48),
    course: 0,
    precision: false,
    code,
  })
  await flush()
  return peer
}
test('two queued rivals share a single game, separate from private and full rooms', async () => {
  const accept = league(storage())
  const host = await join(accept, 'host', 'a')
  const [red, blue] = await Promise.all([
    join(accept, 'quick', 'b'),
    join(accept, 'quick', 'c'),
  ])
  const { match } = red.last('state')
  assert.notEqual(match.code, host.last('state').match.code)
  assert.equal(match.code, blue.last('state').match.code)
  assert.equal(blue.last('state').seat, 1)
  assert.equal(host.last('state').paired, false)
  assert.ok(!JSON.stringify(red.packets).includes('keys'))
  const third = await join(accept, 'join', 'd', match.code)
  assert.match(third.last('error').message, /two players/)
  for (const p of [red, blue]) p.emit({ type: 'ready', value: true, rev: 0 })
  await flush()
  blue.emit({ ...shot, type: 'preview' })
  assert.ok(!red.last('preview'))
  red.emit({ ...shot, type: 'preview' })
  assert.equal(blue.last('preview').power, shot.power)
  red.emit(shot)
  red.emit(shot)
  await flush()
  assert.equal(blue.last('state').match.rev, 1)
  assert.deepEqual(blue.last('state').match, red.last('state').match)
})
test('restart restores both seats and the settled lawn, and blocks stale and out-of-turn input', async () => {
  const store = storage()
  let accept = league(store)
  const a = await join(accept, 'host', 'a')
  const code = a.last('state').match.code
  const b = await join(accept, 'join', 'b', code)
  for (const peer of [a, b]) peer.emit({ type: 'ready', rev: 0, value: true })
  await flush()
  a.emit(shot)
  await flush()
  const life = b.last('state').match
  a.close()
  b.close()
  accept = league(store)
  const impostor = await join(accept, 'resume', 'c', code)
  assert.ok(impostor.last('error'))
  const blue = await join(accept, 'resume', 'b', code)
  assert.deepEqual(blue.last('state').match, life)
  blue.emit({ type: 'ready', rev: 1, value: true })
  blue.emit({ ...shot, rev: 1 })
  await flush()
  assert.equal(blue.last('state').match.rev, 1)
  const red = await join(accept, 'resume', 'a', code)
  red.emit({ type: 'ready', rev: 1, value: true })
  await flush()
  blue.emit({ ...shot, rev: 1 })
  await flush()
  assert.equal(red.last('state').match.rev, 2)
  assert.deepEqual(blue.last('state').match, red.last('state').match)
})
