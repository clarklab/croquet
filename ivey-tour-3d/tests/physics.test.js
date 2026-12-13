import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  field,
  newBall,
  strike,
  step,
  computer,
  direction,
  powerFor,
  distance,
  suggestion,
  linedUp,
  MAX,
  HALF,
  R,
  POST,
} from '../src/physics.js'
const empty = { posts: [], goals: [] }
function run(f, balls) {
  const events = []
  let n = 0
  while (step(f, balls, (kind) => events.push(kind)))
    assert.ok(++n < 1300, 'did not come to rest')
  for (const b of balls) assert.ok(Number.isFinite(b.x + b.z))
  return events
}
test('the rolling prediction matches actual stops at different speeds', () => {
  for (let d of [0.02, 1, 3, 8, MAX]) {
    const b = newBall({ x: 0, z: 9 })
    strike(b, 0, powerFor(d))
    run(empty, [b])
    assert.ok(Math.abs(b.z - (9 - d)) < 0.00001)
  }
})
test('head-on contact transfers most of the velocity', () => {
  const a = newBall({ x: 0, z: 3 }),
    b = newBall({ x: 0, z: 1 })
  strike(a, 0, powerFor(6))
  assert.deepEqual(run(empty, [a, b]), ['roquet'])
  assert.ok(a.z > 1 && b.z < -2)
})
test('rail rebounds lose energy', () => {
  const a = newBall({ x: 8, z: 0 })
  strike(a, Math.PI / 2, powerFor(8))
  assert.deepEqual(run(empty, [a]), ['bank'])
  assert.ok(a.x < 8 && a.x > 6)
})
test('posts reject an off-center strike, the opening scores in either direction', () => {
  const f = field(0)
  for (const offset of [HALF, 0, HALF - R - POST - 0.001]) {
    for (const side of [-1, 1]) {
      const a = newBall({ x: f.start.x + offset, z: 4 + side * 2 })
      strike(a, side === 1 ? 0 : Math.PI, powerFor(3))
      const events = run(f, [a])
      assert.equal(events[0], offset === HALF ? 'post' : 'hoop')
      assert.equal(a.next, offset === HALF ? 0 : 1)
    }
  }
})
test('the peg is only live after all hoops', () => {
  const f = field(0),
    peg = f.goals.at(-1)
  const a = newBall({ x: peg.x, z: peg.z + 2 })
  strike(a, 0, powerFor(4))
  assert.deepEqual(run(f, [a]), ['post'])
  assert.equal(a.next, 0)
})
for (const index of [0, 1, 2]) {
  const f = field(index)
  test(f.name + ' can be completed under par with the power guide', () => {
    const b = newBall(f.start)
    while (b.shots < f.par && b.next < f.goals.length) {
      const g = f.goals[b.next],
        t = suggestion(b, g),
        aim = direction(b, t)
      if (g === t) assert.ok(linedUp(b, g, aim))
      strike(b, aim, powerFor(distance(b, t) + (t === g ? 0.81 : 0)))
      run(f, [b])
    }
    assert.equal(b.next, f.goals.length)
    assert.ok(b.shots < f.par)
  })
  test(f.name + ' CPU completes from blue start', () => {
    const a = newBall(f.start),
      b = newBall({ x: a.x + 0.52, z: a.z + 0.35 })
    const random = Math.random
    let seed = 19
    Math.random = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296
    try {
      while (b.shots < 28 && b.next < f.goals.length) {
        let { aim, power } = computer(f, [a, b])
        strike(b, aim, power)
        run(f, [a, b])
      }
      assert.equal(b.next, f.goals.length)
    } finally {
      Math.random = random
    }
  })
}
