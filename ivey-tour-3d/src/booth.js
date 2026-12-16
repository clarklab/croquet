import { scenes, quips, takeId } from './script.js'
import * as audio from './sound.js'
import { $ } from './ui.js'

const subtitle = $('speech'),
  name = subtitle.querySelector('strong'),
  words = subtitle.querySelector('span')
const cache = new Map(),
  bags = new Map()
const settings = [
  'Voices + captions',
  'Voices only',
  'Captions only',
  'Dialogue off',
]
let setting = audio.read('dialogue', 0)
if (!settings[setting]) setting = 0
export const label = () => settings[setting]
export const enabled = () => setting !== 3
export let auto = audio.read('rival-scenes', true)
export function toggleScenes() {
  auto = !auto
  audio.write('rival-scenes', auto)
}
export function cycle() {
  setting = (setting + 1) % settings.length
  audio.write('dialogue', setting)
}
const speak = () => setting < 2 && audio.enabled
const cacheSize = 20
function load(id) {
  if (!speak()) return Promise.resolve(null)
  if (cache.has(id)) return cache.get(id)
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 4000)
  const clip = fetch(import.meta.env.BASE_URL + 'voices/' + id + '.mp3', {
    signal: abort.signal,
  })
    .then((response) => {
      if (!response.ok) throw Error('Missing recording')
      return response.arrayBuffer()
    })
    .then((bytes) => audio.decodeSpeech(bytes))
    .catch(() => null)
    .then((buffer) => {
      clearTimeout(timer)
      if (!buffer) cache.delete(id)
      return buffer
    })
  cache.set(id, clip)
  if (cache.size > cacheSize) cache.delete(cache.keys().next().value)
  return clip
}

// Shuffle without replacement. Only choose a speaker who is on this lawn.
function pick(group, who) {
  const key = group + String(who)
  let bag = bags.get(key)
  const lines = quips[group]
  if (!bag?.length) {
    bag = lines
      .map((_, i) => i)
      .filter((i) => who === undefined || lines[i][0] === who)
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[bag[i], bag[j]] = [bag[j], bag[i]]
    }
    bags.set(key, bag)
  }
  const i = bag.pop()
  if (i === undefined) return null
  return { line: lines[i], id: takeId(group, i) }
}

let sequence = null
export const busy = () => !!sequence
export function stop() {
  sequence?.silence?.()
  sequence = null
  subtitle.hidden = true
}
function begin(takes, film = false) {
  stop()
  const seq = (sequence = {
    takes,
    film,
    index: 0,
    age: 0,
    elapsed: 0,
    paused: false,
    started: false,
  })
  for (const take of takes) {
    load(take.id).then((buffer) => {
      take.buffer = buffer
      take.ready = true
    })
  }
  cue(seq)
  return seq
}
export function say(group, who) {
  if (!enabled() || sequence?.film) return
  const take = pick(group, who)
  if (take) begin([take])
}
export function onlineTaunt(who, rev) {
  if (!enabled() || sequence?.film) return
  const lines = quips.taunt
  const choices = lines.map((_, i) => i).filter((i) => lines[i][0] === who)
  const i = choices[Math.floor(rev / 2) % choices.length]
  begin([{ line: lines[i], id: takeId('taunt', i) }])
}
export function taunt(who) {
  if (!enabled() || sequence?.film) return
  const a = pick('taunt', who)
  const exchange = begin([a, who ? pick('taunt', 0) : pick('retort')], true)
  exchange.taunt = true
  return exchange
}
export function warm(key) {
  scenes[key][1].forEach((_, i) => load(takeId(key, i)))
}
export function movie(key) {
  return begin(
    scenes[key][1].map((line, i) => ({ line, id: takeId(key, i) })),
    true,
  )
}
function cue(seq) {
  seq.silence?.()
  seq.silence = null
  const take = seq.takes[seq.index]
  const [speaker, delivery, text, action] = take.line
  Object.assign(seq, {
    speaker,
    delivery,
    text,
    action,
    take,
    age: 0,
    mouth: 0,
    rounded: 0,
    accent: 0,
    progress: 0,
    duration: Math.max(1.3, text.length / 16),
    contact: false,
    started: false,
    waiting: 0,
    last: performance.now(),
  })
  subtitle.hidden = true
}
function show(seq) {
  const captions = setting !== 1 || !seq.silence
  subtitle.hidden = !captions || !enabled()
  name.textContent = seq.speaker ? 'Preston' : 'Thomas'
  words.textContent = seq.text
  subtitle.dataset.speaker = seq.speaker
  subtitle.classList.toggle('film', seq.film)
}
function play(seq) {
  const { buffer } = seq.take
  seq.silence = speak()
    ? audio.dialogueSource(buffer, seq.age, seq.speaker)
    : null
  seq.last = performance.now()
  show(seq)
}
export function pause() {
  if (!sequence || sequence.paused) return
  sequence.paused = true
  sequence.silence?.()
  sequence.silence = null
  subtitle.hidden = true
}
export function resume() {
  if (!sequence || !sequence.paused) return
  sequence.paused = false
  if (!enabled()) {
    stop()
    return
  }
  if (sequence.started) play(sequence)
  else sequence.last = performance.now()
}

// Follow wall time during low frame rates. A slow or missing clip falls
// back to readable captions, and can never start over a subsequent line.
export function tick() {
  const seq = sequence
  if (!seq || seq.paused) return null
  if (!enabled()) {
    stop()
    return null
  }
  const now = performance.now()
  const take = seq.take
  if (!seq.started) {
    // GPU shader compilation can block the first frame on a phone. Allow
    // network callbacks to run before counting that time as a fetch delay.
    seq.waiting += Math.min(100, now - seq.last)
    seq.last = now
    if (!take.ready && seq.waiting < (seq.film ? 1450 : 680)) return seq
    seq.started = true
    if (!take.ready) seq.take = { ...take, buffer: null }
    play(seq)
    seq.duration = Math.max(
      seq.silence ? take.buffer.duration : Math.max(1.3, seq.text.length / 16),
      seq.action === 'clash' || seq.action === 'snub' ? 1.65 : 0,
    )
  }
  const delta = Math.max(0, (now - seq.last) / 1000)
  seq.last = now
  seq.age += delta
  seq.elapsed += delta
  seq.progress = Math.min(1, seq.age / seq.duration)
  const buffer = seq.take.buffer
  // Jaw motion follows the syllable envelope. Compare a low-pass copy
  // with the full signal for pursed vowels versus brighter consonants.
  let open = 0,
    rounded = 0
  if (buffer && seq.age < buffer.duration) {
    const pcm = buffer.getChannelData(0)
    const at = Math.floor(buffer.sampleRate * seq.age)
    const end = Math.min(pcm.length, at + Math.round(buffer.sampleRate * 0.033))
    const alpha = 1 - Math.exp((-2 * Math.PI * 690) / buffer.sampleRate)
    let sum = 0,
      low = 0,
      bass = 0
    for (let i = at; i < end; i++) {
      low += (pcm[i] - low) * alpha
      sum += pcm[i] ** 2
      bass += low * low
    }
    open = Math.min(
      1,
      Math.max(0, Math.sqrt(sum / Math.max(1, end - at)) - 0.008) ** 0.8 * 4.35,
    )
    rounded =
      open * Math.min(1, Math.max(0, (bass / (sum + 0.00001) - 0.37) * 2.2))
  } else if (!buffer && seq.progress < 0.96) {
    open = 0.41 + 0.28 * Math.sin(seq.age * 28) + 0.13 * Math.cos(seq.age * 17)
    rounded = open * (0.5 + 0.5 * Math.cos(seq.age * 13))
  }
  seq.mouth += (open - seq.mouth) * (1 - Math.exp(-delta * 38))
  seq.rounded += (rounded - seq.rounded) * (1 - Math.exp(-delta * 19))
  seq.accent += (open - seq.accent) * (1 - Math.exp(-delta * 9))
  if (seq.age >= seq.duration + (seq.film ? 0.32 : 0.19)) {
    if (++seq.index === seq.takes.length) {
      stop()
      return null
    }
    cue(seq)
    seq.progress = 0
  }
  return seq
}
