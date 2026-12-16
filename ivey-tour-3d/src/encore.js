// A cel over the lawn, shared by WebGL and light graphics. All motion is
// sampled from match time so pause, skip and slow frames stay in sync.
const canvas = document.getElementById('encore')
const ink = '#090e2c',
  gold = '#ffed32',
  white = '#fffefa'
export const finaleDuration = 2.34
const tau = 2 * Math.PI
const unit = (x) => Math.min(1, Math.max(0, x))
const pop = (t) => 1 - (1 - unit(t)) ** 3
const star = new Path2D(
  'M0 -1 L.16 -.21 .76 0 .16 .21 0 1 -.16 .21 -.76 0 -.16 -.21Z',
)
const burst = new Path2D(
  'M-139 -8L-210 -81 -100 -47 -117 -101 -54 -63 -36 -125 -7 -70 47 -98 39 -66 140 -103 101 -54 221 -68 148 -11 229 -2 155 15 195 67 96 48 133 99 52 60 42 112 14 67 -42 100 -41 67 -149 88 -108 50 -228 51 -145 17 -237 -12Z',
)
const letters = new Path2D(
  // Upper tips and baselines break the grid like a brush headline.
  'M-174 -56 L-139 -51 -128 -19 -117 -53 -88 -51 -112 10 -114 49 -147 55 -143 10Z ' +
    'M-83 -46 L-21 -51 -26 -26 -59 -23 -61 -12 -32 -14 -36 8 -64 10 -66 22 -31 18 -38 43 -97 48Z ' +
    'M-35 44 L-1 -53 40 -57 43 47 18 42 18 29 -2 30 -6 43Z M5 8 L17 7 14 -24Z ' +
    'M53 -45 L83 -49 82 -14 101 -17 105 -52 139 -56 129 50 96 45 100 9 80 12 78 47 48 44Z ' +
    'M147 -53 L186 -64 166 13 141 16Z M140 23 L166 21 161 49 134 53Z',
)
// Round bubble lettering, lightning cuts and compact slab type. Each word
// has its own silhouette even with reduced motion or in monochrome.
const woo = new Path2D(
  'M-178 -35 Q-181 -60 -151 -53 Q-144 -52 -144 -38 L-143 1 L-134 -31 Q-131 -46 -118 -45 Q-105 -45 -104 -31 L-101 2 L-94 -39 Q-91 -62 -70 -54 Q-55 -50 -63 -28 L-81 34 Q-86 54 -103 51 Q-120 51 -120 31 L-122 13 L-128 38 Q-132 54 -148 55 Q-165 56 -168 35Z ' +
    'M-56 -3 Q-54 -56 -6 -56 Q39 -56 38 -4 Q37 50 -11 51 Q-58 52 -56 -3Z M-21 -2 Q-23 24 -10 24 Q2 24 3 -3 Q5 -29 -7 -29 Q-19 -29 -21 -2Z ' +
    'M46 -5 Q48 -51 91 -51 Q140 -52 138 1 Q137 55 91 55 Q45 55 46 -5Z M80 0 Q81 27 92 27 Q104 27 104 1 Q105 -25 92 -25 Q80 -25 80 0Z ' +
    'M148 2 L145 -38 Q143 -61 166 -62 Q194 -62 185 -33 L174 4 Q169 16 158 14 Q149 13 148 2Z M142 38 A18 17 0 1 0 178 38 A18 17 0 1 0 142 38Z',
)
const cloud = new Path2D(
  'M-193 -35 C-233 -99 -144 -113 -115 -86 C-99 -135 -37 -121 -28 -94 C-10 -120 60 -116 65 -84 C100 -132 163 -116 166 -84 C221 -97 238 -45 204 -27 C247 -12 235 54 192 47 C203 86 143 102 118 76 C99 120 54 108 41 95 Q-25 133 -56 86 C-80 123 -143 110 -149 78 C-207 93 -231 46 -205 20 C-244 12 -241 -38 -193 -35Z',
)
const nice = new Path2D(
  'M-176 51 L-174 -49 -140 -53 -119 -7 -120 -54 -89 -57 -92 45 -122 49 -145 7 -146 48Z ' +
    'M-82 46 L-79 -51 -46 -54 -48 45Z ' +
    'M-39 28 L-39 -34 -18 -55 26 -55 42 -38 42 -16 10 -12 9 -27 -6 -26 -6 21 9 21 10 6 42 1 40 30 21 48 -21 49Z ' +
    'M48 48 L51 -51 128 -54 118 -27 83 -27 83 -15 116 -17 109 6 82 8 82 20 122 18 115 45Z ' +
    'M137 -50 L182 -61 158 9 131 11Z M128 24 L158 22 151 48 119 50Z',
)
const flash = new Path2D(
  'M-240 -5 L-143 -25 -210 -56 -96 -60 -123 -103 -21 -66 41 -120 28 -71 189 -98 134 -61 240 -61 185 -24 243 -20 159 18 213 50 111 56 133 86 60 72 5 119 9 82 -171 106 -122 67 -230 73 -164 34 -245 31 -155 -2Z',
)
const boom = new Path2D(
  'M-184 -48 L-130 -51 -114 -39 -114 -11 -123 -2 -111 6 -111 37 -126 51 -183 55Z M-155 -26 V-12 H-142 V-26Z M-155 10 V27 H-140 V10Z ' +
    'M-104 -36 L-89 -54 -53 -56 -37 -42 -37 30 -51 46 -89 47 -104 33Z M-77 -27 V20 H-64 V-27Z ' +
    'M-30 -38 L-15 -52 21 -50 37 -34 37 36 23 51 -16 50 -30 35Z M-3 -24 V23 H10 V-24Z ' +
    'M44 48 L44 -54 78 -52 90 -19 103 -55 135 -54 135 49 107 48 108 2 90 38 72 4 73 49Z ' +
    'M142 -53 L185 -62 171 8 145 10Z M143 22 L172 21 168 49 139 52Z',
)
const blast = new Path2D(
  'M-233 -92 L-109 -64 -166 -114 -72 -69 -60 -116 -17 -64 21 -122 40 -73 118 -118 92 -66 210 -105 159 -52 241 -51 177 -9 242 19 159 35 223 86 95 52 137 104 31 68 -11 124 -46 66 -117 116 -103 65 -222 97 -171 41 -241 33 -183 3 -239 -34 -167 -39Z',
)
const heart = new Path2D('M0 1 C-2 -.4 -.58 -1.55 0 -.63 C.58 -1.55 2 -.4 0 1Z')
const bolt = new Path2D(
  'M0 -1.3 L.78 -1.3 .22 -.18 .8 -.2 -.56 1.32 -.19 .17 -.81 .17Z',
)
const flare = new Path2D(
  'M0 -1.2 L.26 -.4 .94 -.8 .48 0 1 .55 .22 .39 0 1.2 -.28 .36 -1 .55 -.48 0 -.94 -.8 -.26 -.4Z',
)
const posters = {
  'YEAH!': {
    letters,
    burst,
    colors: ['#ffff97', gold, '#ffc400', '#ff7600', '#b01a19'],
    motif: star,
  },
  'WOO!': {
    letters: woo,
    burst: cloud,
    colors: ['#ffe6ff', '#ff9cf8', '#ff5ccd', '#ee156d', '#840663'],
    band: ['#7c25ed', '#ff5bd6', '#fff48c'],
    motif: heart,
  },
  'NICE!': {
    letters: nice,
    burst: flash,
    colors: ['#eaff9d', '#bcff39', '#52ef74', '#00c5b9', '#006c70'],
    band: ['#134aec', '#05def9', '#efff45'],
    motif: bolt,
  },
  'BOOM!': {
    letters: boom,
    burst: blast,
    colors: ['#fff478', '#ffbe09', '#ff8226', '#fa242d', '#9a0737'],
    band: ['#d91038', '#ff8125', '#fff04a'],
    motif: flare,
  },
}

let ctx, title
function path(c, shape, color, stroke, width) {
  if (stroke) {
    c.lineWidth = width
    c.strokeStyle = stroke
    c.stroke(shape)
  }
  if (color) {
    c.fillStyle = color
    c.fill(shape, 'evenodd')
  }
}

// Paint the print dots, extrusion and bevels just once per score.
function paint(label, blue, final, poster) {
  const { letters, burst, colors, band, motif } = poster
  const art = document.createElement('canvas')
  art.width = 1040
  art.height = 560
  const c = art.getContext('2d')
  c.setTransform(2, 0, 0, 2, 520, 280)
  c.lineJoin = 'round'
  const accent = blue ? '#0061fa' : '#f6213c'
  const [outer, middle, inner] = band ?? [
    accent,
    blue ? '#23dffd' : '#ff8400',
    gold,
  ]
  const face = c.createLinearGradient(0, -49, 0, 54)
  for (const [at, col] of [
    [0, white],
    [0.22, colors[0]],
    [0.49, colors[1]],
    [0.5, colors[2]],
    [1, colors[3]],
  ])
    face.addColorStop(at, col)
  path(c, burst, outer, ink, 12)
  path(c, burst, null, white, 5)
  c.save()
  c.scale(0.83, 0.86)
  path(c, burst, middle)
  c.scale(0.87, 0.84)
  path(c, burst, inner)
  c.restore()
  c.save()
  c.transform(0.95, 0, -0.165, 1, -4, -5)
  c.translate(-4, 10)
  path(c, letters, ink, ink, 23)
  c.translate(4, -10)
  path(c, letters, ink, white, 17)
  path(c, letters, ink, ink, 11)
  c.translate(0, 4)
  path(c, letters, colors[4])
  c.translate(0, -4)
  path(c, letters, face)
  c.clip(letters, 'evenodd')
  c.fillStyle = colors[4] + '58'
  for (let y = 11; y < 58; y += 5)
    for (let x = -180 + (y % 2) * 3; x < 184; x += 6) {
      c.beginPath()
      c.arc(x, y, y * 0.034, 0, tau)
      c.fill()
    }
  c.translate(0, 3)
  path(c, letters, null, '#fffef09e', 3)
  c.restore()
  c.save()
  c.translate(0, 64)
  c.rotate(0.036)
  c.font = "italic 800 23px 'Barlow Condensed', sans-serif"
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  const w = Math.min(148, c.measureText(label).width / 2 + 27)
  const tag = new Path2D(
    'M-' + w + ' -18 H' + (w + 8) + ' L' + (w - 4) + ' 17 H-' + (w + 10) + 'Z',
  )
  path(c, tag, ink, ink, 9)
  path(c, tag, null, final ? gold : white, 3)
  for (const side of [-1, 1]) {
    c.fillStyle = accent
    c.beginPath()
    c.arc(side * (w - 9), 0, 5.6, 0, tau)
    c.fill()
  }
  c.fillStyle = white
  c.fillText(label, 0, -1, w * 2 - 36)
  c.restore()
  for (const [x, y, r] of [
    [-170, -60, 21],
    [183, 35, 18],
    [-102, 46, 12],
    [86, -54, 15],
  ]) {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    const emblem = y === -60 || y === 35
    path(
      c,
      emblem ? motif : star,
      emblem && motif !== star ? colors[1] : white,
      ink,
      0.18,
    )
    c.restore()
  }
  return art
}

// Fixed seeds keep the effects independent of CPU aim and dialogue choices.
const pieces = Array.from({ length: 178 }, (_, i) => {
  const r = (n) => (((Math.sin(i * 91.29 + n * 317.77) * 11713.01) % 1) + 1) % 1
  const a = r(1) * tau
  return {
    dx: Math.cos(a),
    dy: Math.sin(a),
    speed: 0.46 + r(2) * 1.12,
    delay: r(3) * 0.17,
    spin: r(4) * 12 - 6,
    size: 3 + r(5) * 5,
  }
})

function rays(c, w, h, t, accent) {
  const strength = unit(1 - t / 0.85)
  if (!strength) return
  c.save()
  c.globalAlpha = strength * 0.74
  c.scale(w, h)
  for (let i = 0; i < 96; i++) {
    const { dx, dy, speed } = pieces[i]
    const d = (0.19 + speed * 0.21) * (0.55 + pop(t * 2) * 0.58)
    const k = (i % 6 === 0 ? 0.022 : 0.004) * speed
    c.beginPath()
    c.moveTo(dx * d, dy * d)
    c.lineTo(dx - dy * k, dy + dx * k)
    c.lineTo(dx + dy * k, dy - dx * k)
    c.fillStyle = i % 6 === 0 ? accent : i % 5 === 0 ? gold : white
    c.fill()
  }
  c.restore()
}

function particles(c, w, h, t, final, accent, poster) {
  const colors = poster.band
    ? [...poster.band, white, accent, poster.colors[2]]
    : [gold, '#07f5eb', white, accent, '#ffa408', '#ff4393']
  const unitSize = Math.min(w, h, 630)
  for (let i = 0; i < (final ? pieces.length : 80); i++) {
    const { dx, dy, speed, delay, spin, size } = pieces[i]
    const volley = final && i > 88
    const age = t - delay - (volley ? 0.38 : 0)
    if (age <= 0) continue
    const side = i % 2 ? 1 : -1
    const distance = (1 - Math.exp(-age * 2.25)) * speed
    const x = volley
      ? side * w * (0.54 - distance * (0.28 + dx * 0.23))
      : dx * distance * w * 0.62
    const y = volley
      ? h * (0.6 - distance * (1.03 + dy * 0.34) + age * age * 0.36)
      : h * ((dy * 0.57 - 0.23) * distance + age * age * 0.39)
    if (Math.abs(x) > w * 0.56 || Math.abs(y) > h * 0.76) continue
    const r = (size * unitSize) / 375
    c.save()
    c.translate(x, y)
    c.rotate(age * spin + i)
    if (i % 6 === 0) {
      const s = r * (1.72 + Math.sin(age * 12 + i))
      c.scale(s, s)
      path(
        c,
        i % 12 ? poster.motif : star,
        i % 12 ? poster.colors[1] : white,
        ink,
        0.095,
      )
    } else {
      c.scale(r * (0.16 + 0.84 * Math.abs(Math.cos(i + age * 9))), r)
      c.fillStyle = colors[i % colors.length]
      if (i % 4 === 0) {
        c.beginPath()
        c.moveTo(0, -1.8)
        c.lineTo(0.84, 1.1)
        c.lineTo(-0.84, 0.58)
        c.fill()
      } else {
        c.fillRect(-0.58, -1.22, 1.16, 2.44)
        c.fillStyle = '#ffffff70'
        c.fillRect(-0.58, -1.22, 1.16, 0.51)
      }
    }
    c.restore()
  }
}

export function clearEncore() {
  if (canvas.hidden) return
  canvas.hidden = true
  title = null
}
export function encore(effect, time, reaction, reduced) {
  if (!effect) return clearEncore()
  const { final, blue, label, start, call } = effect
  const poster = posters[call]
  const t = time - start
  const end = reduced ? 1.1 : final ? finaleDuration : 1.49
  if (t >= end) return clearEncore()
  ctx ??= canvas.getContext('2d')
  if (!ctx) return
  if (effect !== title?.effect) {
    title = { effect, art: paint(label.toUpperCase(), blue, final, poster) }
    canvas.dataset.call = call
    canvas.dataset.score = final ? 'peg' : 'hoop'
    canvas.hidden = false
  }
  const w = innerWidth,
    h = innerHeight
  const dpr = Math.min(2, devicePixelRatio, Math.sqrt(1800000 / (w * h)))
  if (
    canvas.width !== Math.round(w * dpr) ||
    canvas.height !== Math.round(h * dpr)
  ) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const c = ctx
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  const wide = w > h
  const center = h * (wide ? 0.417 : 0.346)
  c.translate(w / 2, center)
  const size = Math.min(w / 535, h / 650, 1.67) * (final ? 1 : 0.94)
  const accent = blue ? '#168bff' : '#ff2342'
  if (!reduced) {
    rays(c, w, h, t, poster.band?.[1] ?? accent)
    if (t < 0.48) {
      c.lineWidth = 18 * (1 - t / 0.48) * size
      c.strokeStyle = white
      c.beginPath()
      c.arc(0, 0, pop(t / 0.65) * Math.max(w, h) * 0.65, 0, tau)
      c.stroke()
    }
    c.globalAlpha = unit((end - t) * 3.3)
    particles(c, w, h, t, final, accent, poster)
  }
  // During the cut to a player close-up, keep the confetti in flight
  // and move just the lettering below the player's face.
  if (reaction) c.translate(wide ? w * 0.23 : 0, h * 0.625 - center)
  const age = reduced ? 0.41 : t
  const out = unit((age - (final ? 1.35 : 0.91)) / 0.24)
  if (out === 1) return
  const bounce =
    pop(age / 0.13) + 0.13 * Math.exp(-(((age - 0.14) / 0.066) ** 2))
  const scale =
    size * (reduced ? 0.74 : reaction ? 0.66 : 1) * bounce * (1 - out ** 3)
  c.globalAlpha = 1 - out ** 2
  c.rotate(
    -0.105 +
      (reduced ? 0 : 0.18 * (1 - pop(t / 0.21)) + 0.011 * Math.sin(t * 10)),
  )
  if (!reduced) {
    if (call === 'NICE!')
      c.translate(size * 360 * (out ** 3 - (1 - pop(t / 0.22))), 0)
    if (call === 'WOO!') {
      const spring = Math.sin(t * 19) * Math.exp(-t * 3.2)
      c.translate(0, -spring * 42 * size)
      c.scale(1 - spring * 0.18, 1 + spring * 0.21)
    }
    if (call === 'BOOM!') {
      const impact = Math.exp(-Math.abs(t - 0.15) * 9)
      c.translate(
        Math.sin(t * 96) * impact * 9 * size,
        Math.cos(t * 72) * impact * 8 * size,
      )
    }
  }
  c.scale(scale, scale)
  c.drawImage(title.art, -260, -140, 520, 280)
}
