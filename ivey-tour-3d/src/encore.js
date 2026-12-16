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
function paint(label, blue, final) {
  const art = document.createElement('canvas')
  art.width = 1040
  art.height = 560
  const c = art.getContext('2d')
  c.setTransform(2, 0, 0, 2, 520, 280)
  c.lineJoin = 'round'
  const accent = blue ? '#0061fa' : '#f6213c'
  const face = c.createLinearGradient(0, -49, 0, 54)
  for (const [at, col] of [
    [0, white],
    [0.22, '#ffff97'],
    [0.49, gold],
    [0.5, '#ffc400'],
    [1, '#ff7600'],
  ])
    face.addColorStop(at, col)
  path(c, burst, accent, ink, 12)
  path(c, burst, null, white, 5)
  c.save()
  c.scale(0.83, 0.86)
  path(c, burst, blue ? '#23dffd' : '#ff8400')
  c.scale(0.87, 0.84)
  path(c, burst, gold)
  c.restore()
  c.save()
  c.transform(0.95, 0, -0.165, 1, -4, -5)
  c.translate(-4, 10)
  path(c, letters, ink, ink, 23)
  c.translate(4, -10)
  path(c, letters, ink, white, 17)
  path(c, letters, ink, ink, 11)
  c.translate(0, 4)
  path(c, letters, '#b01a19')
  c.translate(0, -4)
  path(c, letters, face)
  c.clip(letters, 'evenodd')
  c.fillStyle = '#cf2b155e'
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
  c.fillStyle = white
  c.fillText(label, 0, -1, w * 2 - 36)
  c.restore()
  for (const [x, y, r] of [
    [-158, -60, 25],
    [171, 35, 19],
    [-102, 46, 12],
    [86, -54, 15],
  ]) {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    path(c, star, white, ink, 0.18)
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

function particles(c, w, h, t, final, accent) {
  const colors = [gold, '#07f5eb', white, accent, '#ffa408', '#ff4393']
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
      path(c, star, i % 12 ? gold : white, ink, 0.095)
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
  const { final, blue, label, start } = effect
  const t = time - start
  const end = reduced ? 1.1 : final ? finaleDuration : 1.49
  if (t >= end) return clearEncore()
  ctx ??= canvas.getContext('2d')
  if (!ctx) return
  if (effect !== title?.effect) {
    title = { effect, art: paint(label.toUpperCase(), blue, final) }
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
  const size = Math.min(w / 445, h / 650, 1.67) * (final ? 1.08 : 0.96)
  const accent = blue ? '#168bff' : '#ff2342'
  if (!reduced) {
    rays(c, w, h, t, accent)
    if (t < 0.48) {
      c.lineWidth = 18 * (1 - t / 0.48) * size
      c.strokeStyle = white
      c.beginPath()
      c.arc(0, 0, pop(t / 0.65) * Math.max(w, h) * 0.65, 0, tau)
      c.stroke()
    }
    c.globalAlpha = unit((end - t) * 3.3)
    particles(c, w, h, t, final, accent)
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
  c.scale(scale, scale)
  c.drawImage(title.art, -260, -140, 520, 280)
}
