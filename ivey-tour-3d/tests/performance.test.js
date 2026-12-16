import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { performancePose, gesture } from '../src/performance.js'
import { scenes, quips } from '../src/script.js'

function act(line, id, age, elapsed = age, reduced = false) {
  const [speaker, delivery, , action] = line
  const shot = {
    age,
    elapsed,
    speaker,
    delivery,
    action,
    duration: 2,
    accent: 0.47,
  }
  const pose = performancePose(shot, id, reduced)
  const hands = []
  const sink = {
    release(position, rotation, open, point) {
      hands.push({ position, rotation, open, point })
    },
  }
  for (const side of [-1, 1]) gesture(sink, new Group(), side, pose, shot)
  return { pose, hands }
}

test('every taunt moves the speaker and the listener independently of the camera', () => {
  for (const line of [...quips.taunt, ...quips.retort]) {
    for (const id of [0, 1]) {
      const rest = act(line, id, 0, 3)
      const peak = act(line, id, 0.61, 3.61)
      const travel = peak.hands.map(({ position }, i) =>
        position.distanceTo(rest.hands[i].position),
      )
      assert.ok(Math.max(...travel) > (line[0] === id ? 0.38 : 0.18), line[2])
      assert.ok(
        Math.abs(peak.pose.tilt) + Math.abs(peak.pose.pitch) > 0.02,
        line[2],
      )
      assert.equal(peak.pose.active, id === line[0])
    }
  }
})

test('each foot has a planted interval and lifts only during its own step', () => {
  for (const id of [0, 1]) {
    const line = scenes.manor[1][0]
    const foot = (t) => {
      const { stride, steps } = act(line, id, t).pose
      return steps.map(([forward, height]) => [stride + forward, height])
    }
    const t = id ? 0.03 : 0.21
    assert.ok(foot(t + 0.2)[id][1] > 0.05)
    assert.ok(foot(t + 0.56)[1 - id][1] > 0.05)
    assert.ok(Math.abs(foot(t + 0.24)[1 - id][0] - foot(t)[1 - id][0]) < 1e-7)
    assert.ok(Math.abs(foot(t + 0.61)[id][0]) < 1e-7)
    assert.ok(
      act(line, id, 0.24, 0.24, true).pose.steps.every(
        ([z, h]) => Math.abs(z) + Math.abs(h) < 1e-6,
      ),
    )
  }
})

test('gesture direction selects a pointing index, an open hand or a fist', () => {
  const hand = (line) => act(line, line[0], 0.6).hands[1 - line[0]]
  assert.equal(hand(scenes.manor[1].at(-1)).point, 1)
  assert.ok(hand(scenes.manor[1][1]).open > 0.9)
  assert.equal(hand(scenes.blueWins[1][0]).open, 0)
})
