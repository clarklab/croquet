import { R, HALF, move, distance, clamp, MAX, wrap } from './physics.js'

function image(name) {
  const img = new Image()
  img.src = import.meta.env.BASE_URL + name + '.webp'
  return img
}

// The same simulation can continue without a WebGL context. Project the
// lawn into a regular 2D canvas and use swing frames baked from Tom's rig.
export function lawnView(canvas, field, balls, champion) {
  const c = canvas.getContext('2d', { alpha: false })
  const player = image(champion ? 'gold' : 'swing')
  const skyline = image(['manor', 'amber', 'bay'][field.index])
  const turf = image('turf')
  let w,
    h,
    yaw,
    pop = -10,
    spot
  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h) return
    const ratio = Math.min(1.6, devicePixelRatio, Math.sqrt(760000 / (w * h)))
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
    c.setTransform(ratio, 0, 0, ratio, 0, 0)
    c.lineCap = c.lineJoin = 'round'
  }
  function line(points, color, width) {
    c.beginPath()
    for (const p of points) c.lineTo(p.x, p.y)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  function oval(p, rx, ry, color) {
    c.beginPath()
    c.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  function draw(s, elapsed) {
    if (!w || !h) resize()
    const ball = balls[s.turn]
    const goal = field.goals[ball.next] || field.goals.at(-1)
    const roll = s.phase === 'roll'
    const follow = roll ? clamp(s.rollingTime * 1.5, 0, 1) : 0
    yaw =
      yaw === undefined
        ? s.aim
        : yaw + wrap(s.aim - yaw) * (1 - Math.exp(-elapsed * 9))
    const horizon = h * (0.27 - 0.13 * follow)
    const focus = w * (w < h ? 0.56 : 0.4)
    const lens = Math.min(h * 0.94, w * 1.98)
    const eye = (((w < h && h < 670 ? 0.65 : 0.7) * h - horizon) * 3.68) / lens
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    function project(p, y = 0) {
      const x = p.x - ball.x,
        z = p.z - ball.z
      const d = 3.68 + x * sin - z * cos
      const k = lens / Math.max(0.15, d)
      return {
        x: focus + k * (x * cos + z * sin),
        y: horizon + k * (eye - y),
        d,
        k,
      }
    }
    c.fillStyle = ['#55a8ed', '#fab768', '#8882c2'][field.index]
    c.fillRect(0, 0, w, h)
    if (skyline.naturalWidth) {
      const size = Math.max(horizon * 4.3, w * 1.35)
      const x = focus - size * (0.5 + wrap(yaw) / 2.1)
      for (let i = -2; i <= 2; i++) {
        c.save()
        c.translate(
          x + size * (i + (i % 2 ? 1 : 0)),
          horizon - (size * [0.751, 0.752, 0.716][field.index]) / 3,
        )
        if (i % 2) c.scale(-1, 1)
        c.drawImage(skyline, 0, 0, size + 1, size / 3)
        c.restore()
      }
    }
    const grass = c.createLinearGradient(0, horizon, 0, h)
    grass.addColorStop(0, ['#51772e', '#968139', '#707234'][field.index])
    grass.addColorStop(1, '#80a23b')
    c.fillStyle = grass
    c.fillRect(0, horizon, w, h)
    if (turf.naturalWidth) {
      c.globalAlpha = 0.42
      c.drawImage(turf, 0, horizon, w, h - horizon)
      c.globalAlpha = 1
    }
    // Intersect each stripe or rail with the camera's near plane.
    function segment(a, b, col, width, fill = false) {
      let p = project(a),
        q = project(b)
      if (p.d < 0.25 && q.d < 0.25) return
      if (p.d < 0.25 || q.d < 0.25) {
        const t = (0.25 - p.d) / (q.d - p.d)
        const cut = project({
          x: a.x + (b.x - a.x) * t,
          z: a.z + (b.z - a.z) * t,
        })
        if (p.d < 0.25) p = cut
        else q = cut
      }
      const dx = q.x - p.x,
        dy = q.y - p.y,
        n = Math.hypot(dx, dy) || 1
      c.beginPath()
      for (const [v, side] of [
        [p, 1],
        [q, 1],
        [q, -1],
        [p, -1],
      ]) {
        const offset = (side * width * v.k) / 2
        c.lineTo(v.x - (offset * dy) / n, v.y + (offset * dx) / n)
      }
      c.fillStyle = col
      c.fill()
      if (!fill) line([p, q], '#fff6dc', 1.5)
    }
    for (let j = -16; j <= 16; j += 4) {
      segment({ x: j, z: -19 }, { x: j, z: 19 }, '#16390520', 1.3, true)
      segment({ z: j, x: -19 }, { z: j, x: 19 }, '#16390520', 1.3, true)
    }
    for (const i of [-1, 1]) {
      segment({ x: 9 * i, z: -13 }, { x: 9 * i, z: 13 }, '#f3e9cb', 0.09)
      segment({ z: 13 * i, x: -9 }, { z: 13 * i, x: 9 }, '#f3e9cb', 0.09)
    }
    if (!roll) {
      const charge = s.phase === 'charge' || s.phase === 'hit'
      const range = charge
        ? MAX * s.power ** 2
        : Math.max(2, distance(ball, goal) + 0.43)
      for (let i = 0.21; i < range; i += 0.135 + 0.029 * i) {
        const a = move(ball, s.aim, i)
        if (Math.abs(a.x) > 9 || Math.abs(a.z) > 13) break
        const p = project(a, 0.021)
        const r = p.k * (0.024 + i * 0.004)
        oval(p, r, r * 0.46, s.locked ? '#fff45a' : '#fff')
      }
      if (charge) {
        const end = project(move(ball, s.aim, range))
        oval(end, end.k * 0.145, end.k * 0.06, '#ffd53566')
        c.strokeStyle = '#ffdc36'
        c.lineWidth = 2
        c.stroke()
      }
    }
    const items = [...field.goals, ...balls]
      .map((obj) => ({ obj, p: project(obj) }))
      .sort((a, b) => b.p.d - a.p.d)
    for (const { obj, p } of items) {
      if (p.d < 0.6) continue
      const i = field.goals.indexOf(obj)
      if (i >= 0) {
        const width = Math.max(2, 0.064 * p.k)
        c.globalAlpha = p.d < 3.5 && obj !== goal ? 0.2 : 1
        if (obj.peg) {
          for (let j = 0; j < 6; j++)
            line(
              [project(obj, j / 6), project(obj, (j + 1) / 6)],
              ['#fff', '#e42122', '#fff', '#f8bd15', '#fff', '#244abb'][j],
              2 * width,
            )
          oval(project(obj, 1), width * 1.4, width * 1.4, '#ffc441')
        } else {
          const [a, b] = [-HALF, HALF].map((x) =>
            move(obj, obj.angle + Math.PI / 2, x),
          )
          const left = project(a, 0.67),
            right = project(b, 0.67)
          const rail = [project(a), left, right, project(b)]
          line(rail, '#34452085', width + 2)
          line(rail, '#fff9ea', width)
          line(
            [left, right],
            i < ball.next ? '#20ce89' : obj === goal ? '#ed1d26' : '#184bd2',
            width,
          )
        }
        c.globalAlpha = 1
      } else {
        const b = project(obj, R),
          r = b.k * R
        oval(p, r * 1.28, r * 0.47, '#112505aa')
        const g = c.createRadialGradient(
          b.x - 0.3 * r,
          b.y - 0.45 * r,
          0,
          b.x,
          b.y,
          r,
        )
        g.addColorStop(0, '#fff')
        g.addColorStop(0.32, obj === balls[0] ? '#ff3427' : '#428aff')
        g.addColorStop(1, obj === balls[0] ? '#820024' : '#05145f')
        oval(b, r, r, g)
        line(
          [
            { x: b.x - r * 0.8, y: b.y + r * 0.51 },
            { x: b.x + r * 0.8, y: b.y - r * 0.51 },
          ],
          '#ffdc87',
          r * 0.12,
        )
      }
    }
    const origin = roll ? s.origin : ball
    if (player.naturalWidth && distance(ball, origin) < 1.2) {
      const p = project(origin)
      const k = p.k * 1.01
      const frame = clamp(Math.round(s.swing / 0.09) + 5, 0, 15)
      oval(
        { x: p.x - 0.51 * k, y: p.y + 0.14 * k },
        0.38 * k,
        0.09 * k,
        '#0b220951',
      )
      c.drawImage(
        player,
        (frame % 4) * 256,
        Math.floor(frame / 4) * 512,
        256,
        512,
        p.x - k,
        p.y - k * 1.94,
        k * 1.28,
        k * 2.56,
      )
    }
    const age = s.time - pop
    if (age < 1)
      for (let i = 0; i < 34; i++) {
        const p = project(
          move(spot, i * 7.1, age),
          age * (3 + (i % 9) * 0.2) - 5 * age * age,
        )
        oval(p, 2, 3, ['#ffce12', '#fff', '#ff4949'][i % 3])
      }
    const t = project(goal, goal.peg ? 1.16 : 0.83)
    return { x: (t.x * 2) / w - 1, y: 1 - (t.y * 2) / h }
  }
  return {
    resize,
    draw,
    burst(p, t) {
      spot = { ...p }
      pop = t
    },
    dispose() {
      canvas.width = canvas.height = 1
    },
  }
}
