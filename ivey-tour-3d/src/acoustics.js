// Short, reusable acoustic samples. 24 kHz leaves room for the hard attack
// of the ball while keeping the entire sound bank small on phones.
const rate = 24000
const tau = 2 * Math.PI
const noise = () => Math.random() * 2 - 1
const frames = (time) => Math.round(rate * time)

// Add one decaying mode of a struck object. The two-pole recurrence avoids
// evaluating a sine and an exponential at every sample.
function ring(data, hz, decay, level, delay = 0) {
  const w = (tau * hz) / rate
  const r = Math.exp(-1 / (decay * rate))
  const c = 2 * r * Math.cos(w)
  let x = Math.sin(w) * level,
    y = 0
  const start = frames(delay)
  const end = Math.min(data.length, start + frames(decay * 7))
  for (let i = start; i < end; i++) {
    data[i] += x
    const next = c * x - r * r * y
    y = x
    x = next
  }
}

// Centre frequency, amplitude decay time in seconds and relative strength.
// The mallet has a short, bright wooden crack with a softer lower resonance.
// A bank transfers most of the energy to the low modes of the timber.
const contacts = {
  strike: [
    [832, 0.0019, 1],
    [345, 0.0036, 0.48],
    [1105, 0.0024, 0.24],
    [5850, 0.0037, 0.168],
    [161, 0.009, 0.087],
    [685, 0.009, 0.137],
  ],
  bank: [
    [641, 0.003, 0.64],
    [428, 0.007, 0.71],
    [182, 0.012, 0.45],
    [99, 0.022, 0.13],
    [1137, 0.004, 0.21],
  ],
  roquet: [
    [1335, 0.0028, 0.76],
    [985, 0.0027, 0.65],
    [2472, 0.0014, 0.31],
    [5165, 0.0018, 0.19],
    [421, 0.003, 0.29],
  ],
  post: [
    [812, 0.003, 0.85],
    [377, 0.006, 0.67],
    [1954, 0.003, 0.42],
    [1460, 0.064, 0.14],
    [1501, 0.097, 0.13],
    [3537, 0.039, 0.062],
    [592, 0.16, 0.046],
  ],
  click: [
    [953, 0.0026, 0.6],
    [628, 0.0047, 0.65],
    [2117, 0.0017, 0.16],
    [407, 0.003, 0.42],
    [3195, 0.001, 0.12],
  ],
}

function contact(data, modes) {
  for (const [hz, decay, level] of modes)
    ring(data, hz, decay, level, Math.random() * 0.00022)
  for (let i = 0; i < frames(0.009); i++)
    data[i] += noise() * 0.17 * Math.exp(-i / 43)
  // Scattered reflections off turf, the mallet face and distant rails.
  for (let i = 0; i < 46; i++) {
    const t = Math.random() ** 2 * 0.112 + 0.0018
    const gain = noise() * 0.1 * Math.exp(-t * 28)
    const start = frames(t)
    for (let k = 0; k < frames(0.008); k++) data[start + k] += data[k] * gain
  }
}

// Plucked strings centred on D4. The soundboard catches the initial attack.
// Higher partials decay earlier than the slightly detuned pair of low strings.
function keys(data, side) {
  const partials = [
    0.72, 0.66, 0.31, 0.11, 0.21, 0.28, 0.13, 0.06, 0.12, 0.062, 0.05, 0.038,
    0.021, 0.015, 0.018,
  ]
  for (const [i, volume] of partials.entries()) {
    const hz = 293.66 * (i + 1) * (1 + 0.000066 * i * i)
    const decay = 0.51 / (1 + i * i * 0.036)
    const delay = (0.00088 * i) % 0.0023
    ring(data, hz, decay, volume, delay)
    ring(
      data,
      hz * (1.003 + side * 0.0009),
      decay,
      volume * 0.57,
      0.003 + delay,
    )
    ring(data, hz, decay * 1.15, volume * 0.19, 0.053 + side * 0.012 + delay)
  }
  ring(data, 201, 0.016, 0.38)
  ring(data, 433, 0.023, 0.23)
  for (let i = 0; i < frames(0.005); i++) {
    data[i] *= Math.min(1, i / frames(0.002))
    data[i] += 0.119 * noise() * Math.exp(-i / 43)
  }
}

// Each spectator has their own rhythm, hand size, position and reaction
// time. Mix the responses down to one stereo voice, including early echoes.
function applause(left, right) {
  const clap = new Float32Array(frames(0.13))
  for (let person = 0; person < 7; person++) {
    const pitch = 1460 + 420 * noise()
    const pace = 0.28 + noise() * 0.066
    const volume = [1, 0.74, 0.55, 0.35, 0.24, 0.24, 0.16][person]
    const pan = noise() * 0.46
    for (let t = Math.random() * 0.32; t < 1.8; t += pace + 0.062 * noise()) {
      const start = frames(t)
      const gain = volume * Math.min(1, (1.8 - t) * 1.55) * (1 + 0.22 * noise())
      const hz = pitch * (1 + 0.128 * noise())
      clap.fill(0)
      ring(clap, hz, 0.002, 1)
      ring(clap, hz * 1.17, 0.005, 0.29, 0.001)
      ring(clap, hz * 0.55, 0.003, 0.33, 0.0003)
      ring(clap, hz * 1.87, 0.001, 0.39)
      for (let i = 0; i < 18; i++)
        ring(
          clap,
          hz * (1 + 0.16 * noise()),
          0.0024,
          0.19 * noise(),
          Math.random() * 0.029,
        )
      let smooth = 0
      for (let k = 0; k < clap.length; k++) {
        smooth += (noise() - smooth) * 0.56
        const v = gain * (clap[k] + smooth * 0.57 * Math.exp(-k / 316))
        left[start + k] += v * (1 - pan)
        right[start + k] += v * (1 + pan)
      }
    }
  }
}

function turf(data, swing) {
  let body = 0,
    edge = 0,
    deep = 0,
    variation = 0,
    grain = 0
  for (let i = 0; i < data.length; i++) {
    const n = noise()
    edge += (n - edge) * 0.49
    body += (edge - body) * 0.057
    deep += (body - deep) * 0.019
    variation += (noise() - variation) * 0.004
    if (Math.random() < 0.004) grain = Math.random() ** 3
    grain *= 0.991
    const t = i / rate
    if (swing) {
      const u = (t - 0.185) / 0.046
      data[i] = (body - deep + 0.055 * edge) * Math.exp(-u * u)
    } else {
      const pulse = 0.88 + 0.12 * Math.sin(tau * 5.2 * t) + variation * 2.7
      data[i] =
        ((body - deep) * 0.54 + deep * 0.42 + edge * (0.018 + 0.062 * grain)) *
        pulse
    }
  }
}

// Filtered air and rustling foliage. The stereo sides follow different
// gusts. Crossfade the end into the beginning so there is no audible seam.
function breeze(data, side) {
  let mid = 0,
    low = 0,
    rumble = 0,
    leaves = 0,
    gust = 0
  for (let i = 0; i < data.length; i++) {
    const n = noise()
    mid += (n - mid) * 0.18
    low += (mid - low) * 0.052
    rumble += (low - rumble) * 0.019
    leaves += (n - leaves) * 0.39
    gust += (noise() - gust) * 0.00027
    const sway =
      0.77 + 0.24 * Math.sin((tau * (1.6 + side * 0.3) * i) / data.length)
    data[i] =
      ((low - rumble) * 0.48 + rumble + mid * 0.092 + (leaves - mid) * 0.018) *
      (sway + gust * 22)
  }
}

function birds(data) {
  let phase = 0
  for (const [start, duration, from, to, trill] of [
    [0, 0.124, 2580, 1850, 0],
    [0.144, 0.085, 2250, 3200, 0],
    [0.32, 0.22, 2120, 2480, 360],
    [0.63, 0.137, 3050, 2030, 100],
  ]) {
    for (let i = 0; i < frames(duration); i++) {
      const t = i / rate,
        u = t / duration
      const hz = from + (to - from) * u * u + trill * Math.sin(t * 167)
      phase += (tau * hz) / rate
      data[frames(start) + i] =
        Math.sin(Math.PI * u) ** 2 *
        (Math.sin(phase) + 0.12 * Math.sin(phase * 2))
    }
  }
}

// A short swish collapsing into a pitched drum and a spray of bright sparks.
// The transient lands with the impact frame of the title graphic.
function slam(data, side) {
  let air = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate - 0.1
    air += (noise() - air) * 0.51
    data[i] = air * 0.55 * Math.exp(-Math.abs(t) * 16)
    if (t < 0) continue
    data[i] +=
      Math.sin(tau * (68 * t + 2.15 * (1 - Math.exp(-t * 49)))) *
      Math.exp(-t * 10)
  }
  for (let i = 0; i < 9; i++) {
    ring(
      data,
      [1175, 1480, 1760, 2349][i % 4],
      0.061,
      0.091,
      0.135 + 0.024 * i + 0.009 * side * noise(),
    )
  }
}
const recipes = {
  slam: [0.73, slam, true],
  keys: [2.5, keys, true],
  gallery: [2, applause, true],
  roll: [2.3, (x) => turf(x, false), false, true],
  swing: [0.31, (x) => turf(x, true)],
  breeze: [5.8, breeze, true, true],
  birds: [0.83, birds],
}

export function sample(ctx, name) {
  const [duration, render, stereo, loop] = recipes[name] ?? [
    name === 'post' ? 0.85 : 0.15,
    (data) => contact(data, contacts[name]),
  ]
  const length = frames(duration),
    overlap = loop ? frames(0.17) : 0
  const buffer = ctx.createBuffer(stereo ? 2 : 1, length, rate)
  if (render === applause)
    applause(buffer.getChannelData(0), buffer.getChannelData(1))
  let peak = 0
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const target = buffer.getChannelData(c)
    const data = loop ? new Float32Array(length + overlap) : target
    if (render !== applause) render(data, c ? 1 : -1)
    if (loop) {
      target.set(data.subarray(overlap))
      for (let i = 0; i < overlap; i++) {
        const u = i / overlap
        target[length - overlap + i] = data[length + i] * (1 - u) + data[i] * u
      }
    }
    for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(target[i]))
  }
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const target = buffer.getChannelData(c)
    for (let i = 0; i < length; i++) target[i] /= peak
    if (!loop)
      for (let i = 0; i < frames(0.03); i++)
        target[length - 1 - i] *= i / frames(0.03)
  }
  return buffer
}
