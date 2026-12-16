import { test } from 'node:test'
import assert from 'node:assert/strict'
import { center, thumbSpin, limitSpin } from '../src/spin.js'
import { newBall, powerFor, strike, step, distance } from '../src/physics.js'
import { updateGuide } from '../src/guide.js'
import { recordStroke, makeReplay } from '../src/replay.js'

const arena = { goals: [{ x: 0, z: -5, angle: 0 }], posts: [] }
const start = () => newBall({ x: 0, z: 0 })
const pair = () => [start(), newBall({ x: 0, z: -0.63 })]
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
function shoot(stroke, balls = [start()]) {
  strike(balls[0], 0, powerFor(6), stroke)
  for (let i = 0; i < 1300; i++) if (!step(arena, balls)) return balls
  assert.fail('shot did not settle')
}

test('thumb movement is relative, centered, continuous and bounded near the edge', () => {
  const origin = { x: 260, y: 600, right: 60, bottom: 26 }
  const point = (dx, dy) => thumbSpin(origin, origin.x + dx, origin.y + dy)
  assert.equal(point(3, -3), center)
  assert.equal(point(0, -44).y, 1)
  assert.equal(point(0, 20).y, -1)
  assert.equal(point(3, 45).x, 0)
  close(point(24.5, 0).x, 0.5)
  close(point(-44, 0).x, -1)
  const mixed = point(70, -70)
  close(mixed.x, mixed.y)
  close(Math.hypot(mixed.x, mixed.y), 1)
  assert.deepEqual(limitSpin(1, 1), mixed)
})

test('center and vertical extremes retain the original strokes, with intermediate leaves', () => {
  for (const [y, name] of [
    [-1, 'stop'],
    [0, 'drive'],
    [1, 'follow'],
  ])
    assert.deepEqual(shoot({ x: 0, y }, pair()), shoot(name, pair()))
  const travel = [-1, -0.5, 0, 0.5, 1].map(
    (y) => -shoot({ x: 0, y }, pair())[0].z,
  )
  assert.ok(travel.every((v, i) => !i || v > travel[i - 1]))
})

test('sidespin bends in the selected direction and throws a close ball oppositely', () => {
  const [half] = shoot({ x: 0.5, y: 0 })
  const [right] = shoot({ x: 1, y: 0 })
  const [left] = shoot({ x: -1, y: 0 })
  assert.ok(half.x > 0 && half.x < right.x)
  close(left.x, -right.x)
  close(left.z, right.z)
  assert.ok(Math.abs(distance(right, start()) - 6) < 0.002)
  close(Math.hypot(...right.rotation), 1)
  assert.equal(right.side, 0)
  const [red, blue] = shoot({ x: 1, y: 0 }, pair())
  assert.ok(red.x > 0.15 && blue.x < -0.25)
  const [mirrorRed, mirrorBlue] = shoot({ x: -1, y: 0 }, pair())
  close(red.x, -mirrorRed.x)
  close(blue.x, -mirrorBlue.x)
})

test('changing only the contact dot refreshes the cut, both rings and replay', () => {
  const balls = pair()
  const s = {
    turn: 0,
    aim: 0,
    power: powerFor(6),
    phase: 'charge',
    stroke: center,
  }
  updateGuide(s, arena, balls)
  assert.equal(s.guide.impactCut, 0)
  const direct = s.guide
  s.power = 0
  updateGuide(s, arena, balls)
  assert.equal(s.guide.contact, null)
  assert.equal(s.guide.cut, 0)
  s.power = powerFor(6)
  s.stroke = { x: 0.8, y: -0.6 }
  updateGuide(s, arena, balls)
  assert.notEqual(s.guide, direct)
  assert.ok(s.guide.impactCut > 0)
  assert.equal(s.guide.rings.length, 2)
  strike(balls[0], 0, s.power, s.stroke)
  const replay = makeReplay(arena, recordStroke(s, balls))
  while (step(arena, balls));
  for (const ring of s.guide.rings) close(distance(ring, balls[ring.index]), 0)
  let frame
  for (let i = 0; i < 700 && !frame?.done; i++) frame = replay(1 / 60)
  assert.ok(frame.done)
  assert.deepEqual(frame.replayBalls, balls)
})
