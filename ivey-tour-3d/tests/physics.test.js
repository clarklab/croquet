import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  field,
  newBall,
  strike,
  replaceBall,
  canEnter,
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
  bounds,
  dt,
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
test('a ball touching the boundary stops at its exit point until played inward', () => {
  const a = newBall({ x: 8, z: 0 })
  strike(a, Math.PI / 2, powerFor(8))
  assert.deepEqual(run(empty, [a]), ['out'])
  close(a.x, bounds[0] - R)
  close(a.z, 0)
  assert.ok(a.out)
  assert.equal(strike(a, Math.PI / 2, 1), false)
  assert.equal(canEnter(a, 0), false)
  assert.equal(a.shots, 1)
  assert.ok(strike(a, -Math.PI / 2, powerFor(1)))
  assert.deepEqual(run(empty, [a]), [])
  assert.equal(a.out, false)
  close(a.x, bounds[0] - R - 1)
  assert.equal(a.shots, 2)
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
for (const precision of [false, true])
  for (const index of [0, 1, 2]) {
    const f = field(index, precision)
    const label = f.name + (precision ? ' Precision' : ' Club')
    test(label + ' can be completed under par with the power guide', () => {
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
    test(label + ' CPU completes from blue start', () => {
      const a = newBall(f.start),
        b = newBall({ x: a.x + 0.52, z: a.z + 0.35 })
      const random = Math.random
      let seed = 19
      Math.random = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296
      try {
        while (b.shots < 28 && b.next < f.goals.length) {
          let { aim, power, stroke } = computer(f, [a, b])
          strike(b, aim, power, stroke)
          run(f, [a, b])
        }
        assert.equal(b.next, f.goals.length)
      } finally {
        Math.random = random
      }
    })
  }

function close(a, b, tolerance = 1e-8) {
  assert.ok(Math.abs(a - b) <= tolerance, a + ' does not match ' + b)
}

test('a drive grips the lawn after a short skid and rotates through its final step', () => {
  const b = newBall({ x: 0, z: 0 })
  strike(b, 0, powerFor(5))
  const balls = [b]
  const speed = -b.vz
  step(empty, balls)
  assert.ok(-b.vz < speed)
  assert.ok(b.roll > 0 && b.roll * R < -b.z)
  let steps = 1
  while (b.vz !== b.sz) {
    step(empty, balls)
    assert.ok(++steps < 0.3 / dt)
  }
  const start = b.z,
    angle = b.roll
  let prev
  do {
    prev = b.roll
    steps++
  } while (step(empty, balls))
  assert.ok(steps * dt > 2.5 && steps * dt < 3.5)
  close(b.z, -5)
  close((b.roll - angle) * R, start - b.z)
  assert.ok(b.roll > prev)
  close(b.rotation[0], -Math.sin(b.roll / 2))
  close(b.rotation[3], Math.cos(b.roll / 2))
  assert.equal(b.vz, 0)
  assert.equal(b.sz, 0)
  const stopped = structuredClone(b)
  assert.equal(step(empty, balls), false)
  assert.deepEqual(b, stopped)
})

test('a second shot rotates the existing stripe around the new world axis', () => {
  const b = newBall({ x: 0, z: 0 })
  strike(b, 0, powerFor(2))
  run(empty, [b])
  const q = b.rotation
  const angle = b.roll
  strike(b, Math.PI / 2, powerFor(3))
  run(empty, [b])
  const h = (b.roll - angle) / 2
  close(b.rotation[0], Math.cos(h) * q[0])
  close(b.rotation[1], -Math.sin(h) * q[0])
  close(b.rotation[2], -Math.sin(h) * q[3])
  close(b.rotation[3], Math.cos(h) * q[3])
  close(Math.hypot(...b.rotation), 1)
})

test('fast grazing impacts register even with both step endpoints outside the post', () => {
  const post = { x: 0, z: -0.02, r: POST }
  const a = newBall({ x: R + POST - 0.00035, z: 0 })
  strike(a, 0, 1)
  const events = []
  assert.ok(distance(a, post) > R + POST)
  step({ posts: [post], goals: [] }, [a], (k) => events.push(k))
  assert.ok(distance(a, post) > R + POST)
  assert.deepEqual(events, ['post'])
  assert.ok(a.vx > 0 && a.vz < 0)
})

test('a glancing roquet separates the balls, transfers roll and dissipates energy', () => {
  const a = newBall({ x: 0, z: 1 }),
    b = newBall({ x: 0.12, z: 0 })
  const balls = [a, b]
  const energy = () =>
    balls.reduce(
      (e, ball) =>
        e + ball.vx ** 2 + ball.vz ** 2 + 0.4 * (ball.sx ** 2 + ball.sz ** 2),
      0,
    )
  strike(a, 0, powerFor(5))
  let before = energy(),
    contacts = 0,
    steps = 0
  while (
    step(empty, balls, (kind) => {
      if (kind === 'roquet') contacts++
    })
  ) {
    assert.ok(++steps < 1300)
    const after = energy()
    assert.ok(after <= before + 1e-10)
    assert.ok(distance(a, b) >= 2 * R - 1e-7)
    before = after
  }
  assert.equal(contacts, 1)
  assert.ok(a.x < 0 && b.x > 0.12)
  assert.ok(b.roll > 0)
  close(Math.hypot(...a.rotation), 1)
  close(Math.hypot(...b.rotation), 1)
})

test('a ball can stop on the boundary despite residual spin', () => {
  const b = newBall({ x: bounds[0] - R, z: 0 })
  b.vx = -0.001
  b.sx = 0.5
  run(empty, [b])
  assert.ok(b.x <= bounds[0] - R)
  assert.equal(b.vx, 0)
  assert.equal(b.sx, 0)
})

test('a corner counts as one exit and requires both edges to be cleared', () => {
  const a = newBall({ x: bounds[0] - R - 0.01, z: bounds[1] - R - 0.01 })
  strike(a, Math.PI * 0.75, 1)
  const events = []
  step(empty, [a], (kind) => events.push(kind))
  assert.deepEqual(events, ['out'])
  close(a.x, bounds[0] - R)
  close(a.z, bounds[1] - R)
  assert.equal(canEnter(a, Math.PI / 4), false)
  assert.equal(canEnter(a, -Math.PI / 4), true)
  assert.ok(!a.vx && !a.vz && !a.sx && !a.sz)
  run(empty, [a])
})

test('the trailing edge must clear the hoop, including across two shots', () => {
  const f = field(0),
    g = f.goals[0]
  for (const sign of [-1, 1]) {
    const b = newBall({ x: g.x, z: g.z + sign })
    strike(b, sign > 0 ? 0 : Math.PI, powerFor(1 + R * 0.4))
    assert.deepEqual(run(f, [b]), [])
    assert.equal(b.next, 0)
    const plan = suggestion(b, g)
    assert(linedUp(b, g, direction(b, plan)))
    const reverse = structuredClone(b)
    strike(reverse, direction(b, plan) + Math.PI, powerFor(0.5))
    assert.deepEqual(run(f, [reverse]), [])
    strike(b, direction(b, plan), powerFor(0.5))
    assert.deepEqual(run(f, [b]), ['hoop'])
    assert.equal(b.next, 1)
  }
})

test('precision posts, clearance and scoring agree on every lawn', () => {
  for (let i = 0; i < 3; i++) {
    const f = field(i, true)
    for (const [n, g] of f.goals.slice(0, -1).entries()) {
      assert.ok(Math.abs(distance(g, f.posts[2 * n]) - g.half) < 1e-8)
      assert.ok(Math.abs(g.half - POST - R - 0.038) < 1e-8)
    }
    const ball = newBall(f.start),
      goal = f.goals[0],
      aim = direction(ball, goal)
    assert.ok(linedUp(ball, goal, aim))
    strike(ball, aim, powerFor(distance(ball, goal) + 0.35))
    assert.deepEqual(run(f, [ball]), ['hoop'])
  }
})
test('an off-centre club shot clips a precision hoop', () => {
  for (const precision of [false, true]) {
    const f = field(0, precision),
      b = newBall(f.start)
    b.x += 0.07
    assert.equal(linedUp(b, f.goals[0], 0), !precision)
    strike(b, 0, powerFor(6))
    assert.equal(run(f, [b])[0], precision ? 'post' : 'hoop')
  }
})

test('a parked ball is outside play, and comes back beside an occupied spot', () => {
  const a = newBall({ x: bounds[0] - R, z: 0 }),
    b = newBall({ x: a.x - 1, z: 0 })
  a.out = true
  strike(b, Math.PI / 2, powerFor(0.97))
  assert.deepEqual(run(empty, [a, b]), [])
  close(a.x, bounds[0] - R)
  close(b.x, a.x - 0.03)
  replaceBall(a, b)
  close(a.x, bounds[0] - R)
  close(distance(a, b), 2 * R)
  assert.ok(a.out && !b.out)
})

test('the CPU can play back in from every corner', () => {
  const f = field(0)
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const b = newBall({ x: x * (bounds[0] - R), z: z * (bounds[1] - R) })
      b.out = true
      const balls = [newBall(f.start), b]
      const { aim, power, stroke } = computer(f, balls)
      assert.ok(strike(b, aim, power, stroke))
      run(f, balls)
      assert.ok(!b.out)
    }
})

test('stroke spin controls a close clearance and fades on a long approach', () => {
  const carry = (gap, stroke) => {
    const a = newBall({ x: 0, z: 6 }),
      b = newBall({ x: 0, z: 6 - gap })
    strike(a, 0, powerFor(6), stroke)
    assert.deepEqual(run(empty, [a, b]), ['roquet'])
    return 6 - gap + 2 * R - a.z
  }
  const stop = carry(0.63, 'stop'),
    normal = carry(0.63, 'drive'),
    follow = carry(0.63, 'follow')
  assert.ok(Math.abs(stop) < 0.025 && normal > 0.06 && follow > normal + 0.08)
  close(carry(4, 'stop'), carry(4, 'follow'), 1e-6)
  for (const stroke of ['stop', 'drive', 'follow'])
    for (const range of [0.2, 1, 6, MAX]) {
      const b = newBall({ x: 0, z: 9 })
      strike(b, 0, powerFor(range), stroke)
      run(empty, [b])
      close(b.z, 9 - range)
    }
})

test('CPU uses a stop clearance to take position when its hoop is side-on', (t) => {
  t.mock.method(Math, 'random', () => 0.5)
  const f = field(0)
  const red = newBall({ x: -2.5, z: 4.75 })
  const blue = newBall({ x: -1.4, z: 4 })
  const balls = [red, blue]
  const { aim, power, stroke } = computer(f, balls)
  assert.equal(stroke, 'stop')
  strike(blue, aim, power, stroke)
  assert.deepEqual(run(f, balls), ['roquet'])
  assert.ok(distance(red, f.goals[0]) > 5)
  assert.ok(distance(blue, f.goals[0]) < 1)
})
