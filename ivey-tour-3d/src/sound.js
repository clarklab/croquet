import { cheers } from './celebrations.js'
import { sample } from './acoustics.js'

export const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('ivey-' + key)) ?? fallback
  } catch {
    return fallback
  }
}
export const write = (key, value) => {
  try {
    localStorage.setItem('ivey-' + key, JSON.stringify(value))
  } catch {}
}
export let enabled = read('audio', true)
export let music = read('music', true)

const calls = Object.values(cheers)
const bank = new Map()
const voices = new Set()
const lastContact = {}
const vary = (n) => 1 + (Math.random() * 2 - 1) * n
let ctx,
  active = false,
  rolling,
  timer,
  sleepTimer,
  course = -1

// Keep the score running across menu/lawn transitions. The mix follows
// the loudest foreground cue, including overlapping speech and applause.
let song,
  crowd,
  talking,
  focus = '',
  accentUntil = 0,
  restoreTimer
const loading = new Set()
const theme = 'sunday-doubles'
function mix() {
  if (crowd)
    crowd.gain.setTargetAtTime(
      talking ? 0.29 : 1,
      ctx.currentTime,
      talking ? 0.018 : 0.26,
    )
  if (!song) return
  const level = talking
    ? 0.061
    : ctx.currentTime < accentUntil
      ? 0.08
      : focus === 'pause'
        ? 0.105
        : focus === 'stroke'
          ? 0.135
          : course < 0 || focus === 'finish'
            ? 0.39
            : 0.235
  song.volume.setTargetAtTime(
    level,
    ctx.currentTime,
    level < song.volume.value ? 0.034 : 0.26,
  )
}
export function focusOn(scene) {
  if (scene === focus) return
  focus = scene
  mix()
}
function duck(seconds) {
  accentUntil = ctx.currentTime + seconds
  mix()
  clearTimeout(restoreTimer)
  restoreTimer = setTimeout(mix, seconds * 1000 + 60)
}

async function load(name) {
  if (loading.has(name) || bank.has(name)) return
  loading.add(name)
  try {
    const res = await fetch(import.meta.env.BASE_URL + 'audio/' + name + '.mp3')
    if (!res.ok) return
    bank.set(name, await ctx.decodeAudioData(await res.arrayBuffer()))
    if (name === theme) score()
  } catch {
    // The synthesized effects remain available offline.
  } finally {
    loading.delete(name)
  }
}
function score() {
  if (!active || !music) {
    if (song) fade(song)
    song = null
    return
  }
  if (!bank.has(theme)) return load(theme)
  if (song) return
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.buffer = bank.get(theme)
  source.loop = true
  gain.gain.value = 0
  source.connect(gain).connect(ctx.destination)
  song = { source, volume: gain.gain }
  source.start()
  mix()
}
export function toggleMusic() {
  music = !music
  write('music', music)
  score()
}

function play(name, level, speed = 1, delay = 0, pan = 0, loop = false) {
  if (!bank.has(name)) bank.set(name, sample(ctx, name))
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.buffer = bank.get(name)
  source.playbackRate.value = speed
  source.loop = loop
  gain.gain.value = level
  source.connect(gain)
  if (calls.includes(name) || name === 'gallery') gain.connect(crowd)
  else if (pan && ctx.createStereoPanner) {
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    gain.connect(stereo).connect(ctx.destination)
  } else gain.connect(ctx.destination)
  const voice = { source, volume: gain.gain }
  voices.add(voice)
  source.onended = () => voices.delete(voice)
  source.start(
    ctx.currentTime + delay,
    loop ? Math.random() * source.buffer.duration : 0,
  )
  return voice
}

function fade(voice) {
  voice.volume.setTargetAtTime(0, ctx.currentTime, 0.024)
  voice.source.stop(ctx.currentTime + 0.14)
}

function silence() {
  clearTimeout(timer)
  rolling = null
  for (const voice of voices) {
    if (active) fade(voice)
    else {
      voice.volume.setTargetAtTime(0, ctx.currentTime, 0.004)
      voice.source.stop(ctx.currentTime + 0.025)
    }
  }
  voices.clear()
}

function sync() {
  if (!ctx) return
  const audible = enabled && !document.hidden
  if (audible && ctx.state !== 'running') ctx.resume().catch(() => {})
  if (active === audible) return
  active = audible
  clearTimeout(sleepTimer)
  score()
  if (active) {
    outdoors()
    calls.forEach(load)
  } else {
    silence()
    sleepTimer = setTimeout(() => ctx.suspend().catch(() => {}), 65)
  }
}

// Called from user input only. Unsupported/blocked audio must never prevent play.
export function start() {
  if (!enabled || document.hidden) return
  if (!ctx) {
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return
    try {
      ctx = new Context({ latencyHint: 'interactive' })
      crowd = ctx.createGain()
      crowd.connect(ctx.destination)
    } catch {
      return
    }
    document.addEventListener('visibilitychange', sync)
  }
  sync()
}

export function toggle() {
  enabled = !enabled
  write('audio', enabled)
  if (enabled) {
    start()
    click()
  } else sync()
}

export function click() {
  if (!active) return
  play('click', 0.245, vary(0.044))
  play('click', 0.08, 1.38 * vary(0.05), 0.027)
}

// Match the D major motif of the score.
function phrase(notes, level, spacing, delay = 0) {
  notes.forEach((pitch, i) =>
    play(
      'keys',
      level * vary(0.09),
      2 ** (pitch / 12),
      delay + i * spacing,
      i % 2 ? 0.18 : -0.18,
    ),
  )
}

export function effect(type, value = 0, cheer) {
  if (!active) return
  if (type === 'hoop' || type === 'peg') {
    const finish = type === 'peg'
    duck(finish ? 2.3 : 1.33)
    play('slam', finish ? 0.49 : 0.32, finish ? 0.94 : 1.16)
    const available = bank.has(cheer)
      ? cheer
      : calls.find((name) => bank.has(name))
    if (available)
      play(
        available,
        finish ? 0.43 : 0.24,
        (finish ? 0.98 : 1.06) * vary(0.046),
        0.074,
      )
  }
  if (type === 'zone') {
    play('click', 0.135, 1.55)
    play('keys', 0.048, 2, 0.01)
  } else if (type === 'out') {
    play('bank', 0.22, 0.86)
    phrase([2, -5], 0.106, 0.119)
  } else if (type === 'swing') {
    play('swing', 0.014 + 0.059 * value, 0.185 / (0.18 + 0.042 * value))
  } else if (type === 'strike') {
    play('bank', 0.185 * value, 0.8, 0.008)
    play('strike', 0.33 + value * 0.55, (0.91 + value * 0.14) * vary(0.034))
  } else if (type === 'hoop') {
    phrase([0, 7, 16], 0.088, 0.078, 0.046)
    play('gallery', 0.164, 1.04 * vary(0.06), 0.251)
  } else if (type === 'peg') {
    play('bank', 0.45, 1.24)
    phrase([-5, 2, 7, 11, 14], 0.101, 0.091, 0.105)
    phrase([-12, 0, 4, 7, 12], 0.098, 0.023, 0.75)
    play('gallery', 0.246, vary(0.072), 0.286)
  } else if (value > 0.12 && ['post', 'roquet', 'bank'].includes(type)) {
    if (ctx.currentTime - (lastContact[type] ?? -1) < 0.045) return
    lastContact[type] = ctx.currentTime
    const strength = Math.min(1, Math.sqrt(value / 4))
    play(type, (type === 'bank' ? 0.34 : 0.52) * strength, vary(0.058))
  }
}

export function roll(speed) {
  if (!active) return
  if (speed <= 0) {
    if (rolling) fade(rolling)
    rolling = null
    return
  }
  const pace = Math.min(1, speed / 5.9)
  rolling ??= play('roll', 0, 0.4 + pace, 0, 0, true)
  rolling.source.playbackRate.setTargetAtTime(
    0.4 + pace,
    ctx.currentTime,
    0.046,
  )
  rolling.volume.setTargetAtTime(0.067 * pace ** 0.86, ctx.currentTime, 0.034)
}

function outdoors() {
  const pace = [0.78, 0.9, 0.66, 1.19][course + 1]
  const air = play('breeze', 0, pace, 0, 0, true)
  air.volume.setTargetAtTime(0.029, ctx.currentTime, 0.41)
  if (course < 0) return
  function accent() {
    const pan = Math.random() * 1.36 - 0.68
    const speed = [1, 0.82, 0.62][course] * vary(0.13)
    play('birds', 0.012 * vary(0.25), speed, 0.46, pan)
    if (Math.random() < 0.38) play('birds', 0.006, speed * 1.14, 1.62, -pan)
    timer = setTimeout(accent, 7800 * vary(0.34))
  }
  accent()
}

export function ambience(on, index = 0) {
  course = on ? index : -1
  accentUntil = 0
  focus = ''
  mix()
  if (!active) return
  silence()
  outdoors()
}

// Use the same gesture-unlocked context as the mallet and crowd. Decoded
// voice clips are short and mono. Never create another context per line.
export async function decodeSpeech(bytes) {
  if (!ctx) return null
  return ctx.decodeAudioData(bytes)
}
export function dialogueSource(buffer, offset, blue) {
  if (
    !buffer ||
    !active ||
    ctx.state !== 'running' ||
    offset >= buffer.duration
  )
    return
  const source = ctx.createBufferSource(),
    gain = ctx.createGain()
  source.buffer = buffer
  gain.gain.value = 0.91
  source.connect(gain)
  if (ctx.createStereoPanner) {
    const position = ctx.createStereoPanner()
    position.pan.value = blue ? 0.11 : -0.11
    gain.connect(position).connect(ctx.destination)
  } else gain.connect(ctx.destination)
  const voice = { source, volume: gain.gain }
  talking = voice
  mix()
  source.onended = () => {
    voices.delete(voice)
    if (talking === voice) {
      talking = null
      mix()
    }
  }
  voices.add(voice)
  source.start(0, offset)
  return () => {
    if (voices.delete(voice)) {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.006)
      source.stop(ctx.currentTime + 0.03)
    }
  }
}
