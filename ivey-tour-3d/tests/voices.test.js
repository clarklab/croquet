import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { quips, scenes, takeId } from '../src/script.js'

test('each scene and every remark has a matching local recording', () => {
  const files = new Set(
    readdirSync(new URL('../public/voices/', import.meta.url)),
  )
  const groups = {
    ...quips,
    ...Object.fromEntries(
      Object.entries(scenes).map(([key, [, lines]]) => [key, lines]),
    ),
  }
  for (const [key, lines] of Object.entries(groups)) {
    for (const [i, [speaker, direction, caption]] of lines.entries()) {
      assert.ok(speaker === 0 || speaker === 1)
      assert.ok(direction && caption && !caption.includes('['))
      const name = takeId(key, i) + '.mp3'
      assert.ok(files.delete(name), name)
      const data = readFileSync(
        new URL('../public/voices/' + name, import.meta.url),
      )
      assert.ok(
        data.length > 4000 && data.subarray(0, 3).toString() === 'ID3',
        name,
      )
    }
  }
  assert.equal(files.size, 0)
})

test('theatre has both speakers, a light graphics panel for every cue and both winners', () => {
  const panels = new Set(
    readdirSync(new URL('../public/scenes/', import.meta.url)),
  )
  assert.ok(scenes.redWins && scenes.blueWins)
  for (const [title, lines] of Object.values(scenes)) {
    assert.ok(title)
    assert.equal(new Set(lines.map((line) => line[0])).size, 2)
    for (const [, , , action] of lines) {
      if (action && !['inspect', 'recoil'].includes(action))
        assert.ok(panels.has(action + '.webp'), action)
    }
  }
  for (const panel of ['tom', 'preston', 'wide'])
    assert.ok(panels.has(panel + '.webp'))
})
