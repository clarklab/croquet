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

// A single source per sound, including the applause. Finite samples release
// themselves. Only air and a moving ball ever need to loop.
function play(name, level, speed = 1, delay = 0, pan = 0, loop = false) {
  if (!bank.has(name)) bank.set(name, sample(ctx, name))
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.buffer = bank.get(name)
  source.playbackRate.value = speed
  source.loop = loop
  gain.gain.value = level
  source.connect(gain)
  if (pan && ctx.createStereoPanner) {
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
  if (active) outdoors()
  else {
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

// Shared D major motif, with a quiet pickup at the menu, a rising triad
// for a hoop and a full resolution when the striped peg is hit.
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

export function effect(type, value = 0) {
  if (!active) return
  if (type === 'swing') {
    play('swing', 0.014 + 0.059 * value, 0.185 / (0.18 + 0.042 * value))
  } else if (type === 'strike') {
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
  let turn = 0
  function accent() {
    const pan = Math.random() * 1.36 - 0.68
    if (course < 0) {
      const chords = [
        [-12, -5, 4, 14],
        [-7, 0, 4, 11],
        [-15, -8, 0, 7],
        [-5, 2, 7, 11],
      ]
      phrase(chords[turn % 4], 0.049, 0.063, 0.09)
      if (turn) phrase(turn % 2 ? [9, 7] : [7, 11], 0.037, 0.32, 1.15)
    } else {
      const speed = [1, 0.82, 0.62][course] * vary(0.13)
      play('birds', 0.012 * vary(0.25), speed, 0.46, pan)
      if (Math.random() < 0.38) play('birds', 0.006, speed * 1.14, 1.62, -pan)
    }
    turn++
    timer = setTimeout(accent, course < 0 ? 3420 : 7800 * vary(0.34))
  }
  accent()
}

export function ambience(on, index = 0) {
  course = on ? index : -1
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
  source.onended = () => voices.delete(voice)
  voices.add(voice)
  source.start(0, offset)
  return () => {
    if (voices.delete(voice)) {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.006)
      source.stop(ctx.currentTime + 0.03)
    }
  }
}
