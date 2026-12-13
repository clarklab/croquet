let ctx, master, notes, timer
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
  } else if (type === 'strike' || type === 'roquet' || type === 'bank') {
    const a = type === 'strike' ? 1 : 0.65
    noise(0.078, 1920, 0.54 * a)
    tone(680, 0.096, 0.67 * a, 0, 390)
    tone(265, 0.166, 0.68 * a, 0, 120)
    tone(1250, 0.059, 0.32 * a)
    if (type === 'strike') noise(0.4 + v * 1.75, 330, 0.125)
  } else if (v > 0.12) {
    tone(1770, 0.42, 0.18, 0, 1610)
    tone(672, 0.23, 0.23)
    noise(0.066, 1660, 0.18)
  }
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
