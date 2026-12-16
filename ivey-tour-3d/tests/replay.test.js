import { test } from 'node:test'
import assert from 'node:assert/strict'
import { field, newBall, step, powerFor, strike } from '../src/physics.js'
import {
  makeReplay,
  recordStroke,
  downswing,
  followThrough,
  impactTime,
} from '../src/replay.js'

test('identical contact and follow through in real-time and replay', () => {
  for (const p of [0.11, 0.41, 0.79, 1]) {
    assert.ok(Math.abs(downswing(p, impactTime(p))) < 1e-7)
    assert.equal(Math.abs(followThrough(p, 0)), 0)
    assert.ok(Math.abs(followThrough(p, 1.01) - 0.14) < 1e-10)
  }
})

test('replays run independently, including the second ball, spin and hoop points', () => {
  for (const opponent of [true, false]) {
    const arena = field(0, true)
    const balls = [newBall(arena.start)]
    if (opponent) balls.push(newBall({ ...arena.start, z: 6.5 }))
    const shot = { aim: 0, turn: 0, power: powerFor(8) }
    strike(balls[0], shot.aim, shot.power)
    const saved = recordStroke(shot, balls)
    while (step(arena, balls));
    const final = structuredClone(balls)
    assert.equal(balls.at(-1).next, 1)
    for (const fps of [16, 30, 90]) {
      const tick = makeReplay(arena, saved)
      let f,
        count = 0
      for (let n = 0; n < fps * 10; n++) {
        f = tick(1 / fps)
        if (f.strike) count++
        if (f.done) break
      }
      assert.equal(count, 1)
      assert.equal(f.done, true)
      assert.deepEqual(f.replayBalls, final)
      assert.deepEqual(balls, final)
      assert.equal(saved.balls[0].z, arena.start.z)
    }
  }
})

test('replay preserves the stroke finish and parks a cleared ball on the same line', () => {
  const arena = field(0)
  const peak = []
  for (const stroke of ['stop', 'drive', 'follow']) {
    const balls = [newBall({ x: 6, z: 0 }), newBall({ x: 6.5, z: 0 })]
    const shot = { turn: 0, aim: Math.PI / 2, power: 0.92, stroke }
    strike(balls[0], shot.aim, shot.power, stroke)
    const record = recordStroke(shot, balls)
    while (step(arena, balls));
    assert.ok(balls[1].out)
    const tick = makeReplay(arena, record)
    let sample,
      extent = 0
    for (let i = 0; i < 600; i++) {
      sample = tick(1 / 60)
      if (sample.phase === 'roll') {
        assert.equal(
          sample.swing,
          followThrough(shot.power, sample.rollingTime, stroke),
        )
        extent = Math.max(extent, -sample.swing)
      }
      if (sample.done) break
    }
    assert.deepEqual(sample.replayBalls, balls)
    peak.push(extent)
  }
  assert.ok(peak[0] < peak[1] && peak[1] < peak[2])
})
