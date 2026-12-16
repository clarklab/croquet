import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  field,
  newBall,
  strike,
  step,
  direction,
  powerFor,
  distance,
  R,
} from '../src/physics.js'
import { predict, updateGuide, colours } from '../src/guide.js'

const f = field(0)
const start = () => [newBall(f.start), newBall({ x: -1.98, z: 9.35 })]

test('both coloured trails predict the actual finish after cuts, stops and exits', () => {
  for (const turn of [0, 1])
    for (const stroke of ['stop', 'drive', 'follow'])
      for (const angle of [-0.16, 0, 0.16])
        for (const power of [0.57, 1]) {
          const balls = start()
          const aim = direction(balls[turn], balls[1 - turn]) + angle
          const before = structuredClone(balls)
          const guide = predict(f, balls, turn, aim, stroke, power, false)
          assert.deepEqual(balls, before)
          assert.ok(guide.contact)
          assert.ok(
            Math.abs(distance(guide.contact, balls[1 - turn]) - 2 * R) < 1e-6,
          )
          assert.equal(guide.rings.length, 2)
          if (angle)
            for (const color of colours)
              assert.ok(guide.dots.some((d) => d.color === color))
          strike(balls[turn], aim, power, stroke)
          const exits = []
          while (
            step(f, balls, (k, b) => {
              if (k === 'out') exits.push(balls.indexOf(b))
            })
          );
          assert.deepEqual(guide.exits, exits)
          for (const ring of guide.rings)
            assert.equal(distance(ring, balls[ring.index]), 0)
        }
})

test('a post, a miss, a parked ball or too little power cannot create a false split', () => {
  const balls = start()
  const aim = direction(...balls)
  const post = {
    x: (balls[0].x + balls[1].x) / 2,
    z: (balls[0].z + balls[1].z) / 2,
    r: 0.032,
  }
  const block = predict({ ...f, posts: [post] }, balls, 0, aim, 'drive', 0.5)
  assert.ok(block.blocked && !block.contact)
  assert.equal(predict(f, balls, 0, aim + 0.4, 'stop', 0.5).contact, null)
  assert.equal(predict(f, balls, 0, aim, 'stop', powerFor(0.2)).contact, null)
  balls[1].out = true
  assert.equal(predict(f, balls, 0, aim, 'stop', 1).contact, null)
})

test('preview is cached until inputs change, tracks charge, and disappears on impact', () => {
  const balls = start()
  const s = { turn: 0, aim: direction(...balls), stroke: 'stop', phase: 'aim' }
  updateGuide(s, f, balls)
  const { guide, lo, hi } = s
  assert.ok(guide.contact)
  updateGuide(s, f, balls)
  assert.equal(s.guide, guide)
  s.phase = 'charge'
  s.power = 0.1
  updateGuide(s, f, balls)
  assert.equal(s.guide.contact, null)
  assert.equal(s.lo, lo)
  assert.equal(s.hi, hi)
  s.power = 1
  updateGuide(s, f, balls)
  assert.deepEqual(s.guide.exits, [1])
  s.phase = 'roll'
  updateGuide(s, f, balls)
  assert.equal(s.guide, null)
})
