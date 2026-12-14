let ctx, master, notes, timer, rolling, rollFilter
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
export function start() {
  if (!enabled || !window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0.54
    master.connect(ctx.destination)
    notes = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = notes.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
}
function tone(freq, duration, volume, delay = 0, end = freq, wave = 'sine') {
  if (!ctx || !enabled) return
  const t = ctx.currentTime + delay
  const osc = ctx.createOscillator(),
    env = ctx.createGain()
  osc.type = wave
  osc.frequency.setValueAtTime(freq, t)
  osc.frequency.exponentialRampToValueAtTime(end, t + duration)
  env.gain.setValueAtTime(0.0001, t)
  env.gain.exponentialRampToValueAtTime(volume, t + 0.004)
  env.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  osc.connect(env).connect(master)
  osc.start(t)
  osc.stop(t + duration)
}
function noise(length, frequency, level) {
  if (!ctx || !enabled) return
  const t = ctx.currentTime,
    n = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    env = ctx.createGain()
  filter.type = 'bandpass'
  filter.frequency.value = frequency
  n.buffer = notes
  n.loop = true
  n.connect(filter).connect(env).connect(master)
  env.gain.setValueAtTime(level, t)
  env.gain.exponentialRampToValueAtTime(0.001, t + length)
  n.start(t)
  n.stop(t + length)
}
export function toggle() {
  roll(0)
  enabled = !enabled
  write('audio', enabled)
  start()
  if (master) master.gain.value = enabled ? 0.54 : 0
  click()
}
export function click() {
  tone(510, 0.09, 0.2, 0, 745, 'triangle')
  tone(1010, 0.12, 0.14, 0.045)
}
export function effect(type, v) {
  if (type === 'hoop' || type === 'peg') {
    const seq =
      type === 'peg' ? [392, 494, 587, 784, 988, 1175, 1568] : [520, 659, 784]
    seq.forEach((n, i) => {
      tone(n, 0.42, 0.22, i * 0.09, n, 'triangle')
      tone(n / 2, 0.43, 0.12, i * 0.09)
    })
    noise(1.5, 1200, 0.11)
  } else if (type === 'strike') {
    const strength = 0.3 + v * 0.7
    noise(0.047, 2650, 0.62 * strength)
    tone(221, 0.165, 0.7 * strength, 0, 180)
    tone(483, 0.126, 0.52 * strength, 0, 451)
    tone(1220, 0.072, 0.37 * strength, 0, 1190)
    tone(1840, 0.055, 0.16 * strength)
  } else if (ctx && enabled && v > 0.12) {
    if (ctx.currentTime - (lastContact[type] ?? -1) < 0.04) return
    lastContact[type] = ctx.currentTime
    const strength = Math.min(1, Math.sqrt(v / 4))
    if (type === 'roquet') {
      noise(0.044, 2850, 0.48 * strength)
      tone(1320, 0.083, 0.56 * strength)
      tone(824, 0.094, 0.42 * strength)
    } else if (type === 'bank') {
      noise(0.087, 780, 0.53 * strength)
      tone(190, 0.14, 0.67 * strength, 0, 149)
    } else {
      tone(1770, 0.51, 0.23 * strength)
      tone(704, 0.28, 0.33 * strength)
      noise(0.048, 2010, 0.32 * strength)
    }
  }
}
const lastContact = {}
// A continuous filtered contact sound tracks actual speed after banks and
// impacts. Fade it as the ball settles, or immediately on pause.
export function roll(speed) {
  if (!ctx || !enabled || (!speed && !rolling)) return
  if (!rolling) {
    const source = ctx.createBufferSource()
    source.buffer = notes
    source.loop = true
    rollFilter = ctx.createBiquadFilter()
    rollFilter.type = 'bandpass'
    rollFilter.Q.value = 0.61
    rolling = ctx.createGain()
    rolling.gain.value = 0
    source.connect(rollFilter).connect(rolling).connect(master)
    source.start()
  }
  rollFilter.frequency.setTargetAtTime(125 + speed * 98, ctx.currentTime, 0.04)
  rolling.gain.setTargetAtTime(
    Math.min(0.105, speed * 0.029),
    ctx.currentTime,
    0.042,
  )
}
export function ambience(on) {
  clearInterval(timer)
  if (on)
    timer = setInterval(() => {
      if (document.hidden || Math.random() < 0.33) return
      const f = 1870 + Math.random() * 530
      tone(f, 0.16, 0.031, 0, f * 1.36)
      tone(f * 1.24, 0.23, 0.025, 0.18, f * 0.83)
    }, 4200)
}
