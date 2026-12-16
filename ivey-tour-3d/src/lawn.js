import { spectatorVisible } from './match.js'
import { R, HALF, POST, move, distance, clamp, wrap } from './physics.js'
import { cameraRig, visibility } from './camera.js'
import { roundel, crownColor } from './markings.js'
import { grassLayer, enamelBall } from './software.js'

function image(name) {
  const img = new Image()
  img.src = import.meta.env.BASE_URL + name + '.webp'
  return img
}

// Use the same live articulated cast even without a WebGL context. Retain
// the original baked swing only as a last resort if the 3D assets fail.
export function lawnView(canvas, field, balls, champion) {
  const c = canvas.getContext('2d', { alpha: false })
  let actors,
    disposed = false,
    waiting
  const jerseys = []
  function sprites(error) {
    if (error) console.warn(error)
    actors = null
    if (jerseys.length || disposed) return
    jerseys.push(image(champion ? 'gold' : 'swing'))
    if (balls.length === 2) {
      waiting = image('waiting')
      jerseys.push(image('blue'))
    }
  }
  const ready = import('./cast.js')
    .then(({ cast }) => cast(balls.length === 2, champion))
    .then((group) => {
      if (!disposed) actors = group
    })
    .catch(sprites)
  const skyline = image(['manor', 'amber', 'bay'][field.index])
  const grass = grassLayer(image('turf'), field.index)
  const rig = cameraRig()
  const badges = field.goals.map((_, i) => roundel(i + 1))
  const spheres = balls.map((_, i) => enamelBall(i))
  let w,
    h,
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
  // Emergency backdrop only if even the software actor assets are unavailable.
  let panels, previous
  function theatre(shot) {
    if (!panels) {
      panels = {}
      for (const key of [
        'wide',
        'tom',
        'preston',
        'square',
        'clash',
        'sulk',
        'offer',
        'snub',
        'indicate',
        'flinch',
        'challenge',
        'windup',
        'slap',
      ])
        panels[key] = image('scenes/' + key)
    }
    const key =
      shot.action === 'inspect'
        ? 'tom'
        : shot.action === 'recoil'
          ? 'sulk'
          : shot.action ||
            (!shot.index ? 'wide' : shot.speaker ? 'preston' : 'tom')
    if (panels[key]?.naturalWidth) previous = panels[key]
    const pic = previous
    c.fillStyle = '#051125'
    c.fillRect(0, 0, w, h)
    if (!pic) return
    const scale = Math.min(w / pic.width, h / pic.height)
    const wide = key !== 'tom' && key !== 'preston'
    const k = wide
      ? scale
      : Math.min(1.36 * scale, Math.max(w / pic.width, h / pic.height))
    c.drawImage(
      pic,
      (w - pic.width * k) / 2,
      (h - pic.height * k) / 2,
      pic.width * k,
      pic.height * k,
    )
  }
  function draw(s, elapsed) {
    try {
      return paint(s, elapsed)
    } catch (error) {
      if (!actors) throw error
      sprites(error)
      return paint(s, elapsed)
    }
  }
  function paint(s, elapsed) {
    if (!w || !h) resize()
    // A context can disappear mid-stroke. Keep the players visible
    // while the software rig loads its textures in the background.
    if (!actors && !jerseys.length) sprites()
    if (s.movie && !actors) {
      theatre(s.movie)
      return { x: 0, y: 0 }
    }
    const player = jerseys[s.turn]
    const ball = balls[s.turn]
    const goal = field.goals[ball.next] || field.goals.at(-1)
    const roll = s.phase === 'roll' || s.phase === 'end'
    const gameCamera = s.movie ? null : rig(s, balls, w / h, h, elapsed)
    const eye = actors ? actors.pose(s, balls, w, h, gameCamera) : gameCamera
    const lens = h / (2 * Math.tan((eye.fov * Math.PI) / 360))
    const horizon = h * 0.5 - lens * Math.tan(eye.pitch)
    const sin = Math.sin(eye.heading),
      cos = Math.cos(eye.heading)
    const cp = Math.cos(eye.pitch),
      sp = Math.sin(eye.pitch)
    function project(p, y = 0) {
      const x = p.x - eye.x,
        z = p.z - eye.z
      const ahead = x * sin - z * cos
      const d = ahead * cp + (eye.y - y) * sp
      const k = lens / Math.max(0.1, d)
      return {
        x: w / 2 + k * (x * cos + z * sin),
        y: h / 2 + k * ((eye.y - y) * cp - ahead * sp),
        d,
        k,
      }
    }
    c.fillStyle = ['#55a8ed', '#fab768', '#8882c2'][field.index]
    c.fillRect(0, 0, w, h)
    if (skyline.naturalWidth) {
      const size = Math.max(lens * 1.94, w * 1.14)
      const x =
        w / 2 -
        size *
          (0.5 + wrap(eye.heading - [-0.062, 0.25, -0.115][field.index]) / 1.94)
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
    grass(c, w, h, horizon, lens, eye)
    if (actors && (s.movie || s.reaction)) {
      if (s.movie)
        for (const side of [-1, 1]) {
          const p = project({ x: side * 0.57, z: 0 })
          oval(p, 0.35 * p.k, 0.052 * p.k, '#12220c69')
        }
      actors.draw(c, w, h)
      return { x: 0, y: 0 }
    }
    // Trim lines to the near plane.
    function segment(a, b, col, width) {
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
      line([p, q], '#fff6dc', 1.5)
    }
    for (const i of [-1, 1]) {
      segment({ x: 9 * i, z: -13 }, { x: 9 * i, z: 13 }, '#f3e9cb', 0.09)
      segment({ z: 13 * i, x: -9 }, { z: 13 * i, x: 9 }, '#f3e9cb', 0.09)
    }
    if (s.guide) {
      for (const dot of s.guide.dots) {
        const p = project(dot, 0.022)
        if (p.d < 0.25) continue
        const r = p.k * dot.r
        if (dot.split) oval(p, r * 1.24, r * 0.68, '#fffef5')
        oval(p, r, r * 0.55, dot.color)
      }
      for (const ring of s.guide.rings) {
        const p = project(ring, 0.014)
        if (p.d < 0.25) continue
        oval(p, p.k * 0.14, p.k * 0.067, ring.color + '33')
        c.strokeStyle = ring.color
        c.lineWidth = Math.max(2, p.k * 0.036)
        c.stroke()
      }
    }
    const origin = roll ? s.origin : ball
    const objects = [...field.goals, ...balls.filter((_, i) => i !== s.parked)]
    if (
      (actors || waiting?.naturalWidth) &&
      s.waiting &&
      spectatorVisible(s.waiting, origin, s.aim, balls)
    )
      objects.push(s.waiting)
    const items = objects
      .map((obj) => ({ obj, p: project(obj) }))
      .sort((a, b) => b.p.d - a.p.d)
    for (const { obj, p } of items) {
      if (p.d < 0.28) continue
      if (obj === s.waiting) {
        const head = project(obj, 1.94)
        const height = ((p.y - head.y) * 2.08) / 1.94
        oval(p, 0.31 * p.k, 0.08 * p.k, '#06210762')
        if (actors) continue
        c.drawImage(
          waiting,
          (1 - s.turn) * 256,
          0,
          256,
          512,
          p.x - height * 0.25,
          head.y,
          height * 0.5,
          height,
        )
        continue
      }
      const i = field.goals.indexOf(obj)
      if (i >= 0) {
        c.globalAlpha = visibility(obj, eye, ball)
        const width = Math.max(1.6, POST * 2 * p.k)
        if (obj.peg) {
          oval(p, width * 2.4, width * 0.64, '#051b11a6')
          for (let j = 0; j < 10; j++)
            line(
              [project(obj, j / 10), project(obj, (j + 1) / 10)],
              [
                '#fff7de',
                '#c52022',
                '#fff7de',
                '#f5b515',
                '#fff7de',
                '#143990',
                '#fff7de',
                '#c52022',
                '#fff7de',
                '#e7ad62',
              ][j],
              2 * width,
            )
          oval(project(obj, 1), width * 1.43, width * 1.43, '#edb65a')
        } else {
          const post = (x) => move(obj, obj.angle + Math.PI / 2, x)
          const half = obj.half ?? HALF,
            bend = Math.min(half * 0.31, POST * 1.62)
          const edges = [-1, 1].map((sign) => post(sign * half))
          for (const side of edges) {
            const base = project(side)
            oval(base, 1.45 * width, 0.4 * width, '#051b1175')
            line(
              [base, project(move(side, 2, 0.54))],
              '#0a21173d',
              width * 0.79,
            )
          }
          c.lineCap = 'butt'
          const rails = [project(edges[0])]
          for (const sign of [-1, 1]) {
            for (let j = 0; j <= 12; j++) {
              const angle = ((sign === -1 ? j : 12 - j) * Math.PI) / 24
              rails.push(
                project(
                  post(sign * (half - bend + bend * Math.cos(angle))),
                  0.65 - bend + bend * Math.sin(angle),
                ),
              )
            }
          }
          rails.push(project(edges[1]))
          line(rails, '#746e53', width + 0.68)
          line(rails, '#dbd3ba', width)
          line(
            rails.map((p) => ({
              x: p.x - width * 0.19,
              y: p.y - width * 0.23,
            })),
            '#fff9ee',
            width * 0.51,
          )
          const top = (x) => project(post((x * half) / HALF), 0.65)
          const crown = c.createLinearGradient(
            0,
            top(0).y - width * 0.55,
            0,
            top(0).y + width * 0.55,
          )
          crown.addColorStop(0, '#fff3cd')
          crown.addColorStop(0.21, crownColor(i, ball.next))
          crown.addColorStop(0.52, crownColor(i, ball.next))
          crown.addColorStop(1, '#341024')
          line([top(-0.16), top(0.16)], crown, width * 1.12)
          c.lineCap = 'butt'
          for (const sign of [-1, 1]) {
            line(
              [top(sign * 0.149), top(sign * 0.178)],
              '#bb731d',
              width * 1.15,
            )
            line(
              [top(sign * 0.157), top(sign * 0.168)],
              '#ffe3a2',
              width * 1.15,
            )
            const side = post(sign * half)
            const base = project(side)
            const size = base.k * POST * 2
            const tube = c.createLinearGradient(
              base.x - size / 2,
              0,
              base.x + size / 2,
              0,
            )
            tube.addColorStop(0, '#cfbea5')
            tube.addColorStop(0.33, '#fff9f0')
            tube.addColorStop(0.58, '#f1eada')
            tube.addColorStop(1, '#999385')
            line([project(side, -0.002), project(side, 0.53)], tube, size)
            line(
              [project(side, -0.02), project(side, 0.066)],
              '#172034',
              size * 1.34,
            )
            line(
              [project(side, 0.045), project(side, 0.07)],
              '#ad6a1c',
              size * 1.34,
            )
            line(
              [project(side, 0.057), project(side, 0.068)],
              '#ffe39e',
              size * 1.34,
            )
            line(
              [project(side, 0.087), project(side, 0.098)],
              '#332333',
              size * 1.05,
            )
          }
          c.lineCap = 'round'
          const mid = top(0),
            radius = mid.k * Math.min(0.075, half * 0.26)
          c.save()
          c.translate(mid.x, mid.y)
          c.scale(
            Math.max(0.26, Math.abs(Math.cos(obj.angle - eye.heading))),
            1,
          )
          c.beginPath()
          c.arc(0, 0, radius, 0, Math.PI * 2)
          c.clip()
          c.drawImage(badges[i], -radius, -radius, 2 * radius, 2 * radius)
          c.restore()
        }
        c.globalAlpha = 1
      } else {
        const b = project(obj, R),
          r = b.k * R
        oval(
          { x: p.x + r * 0.43, y: p.y + r * 0.09 },
          r * 1.34,
          r * 0.43,
          '#081e1942',
        )
        const shade = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.8)
        shade.addColorStop(0, '#0b1605e6')
        shade.addColorStop(0.5, '#132709aa')
        shade.addColorStop(1, '#12240400')
        c.save()
        c.translate(p.x, p.y)
        c.scale(1, 0.54)
        c.translate(-p.x, -p.y)
        oval(p, r * 1.8, r * 1.8, shade)
        c.restore()
        spheres[balls.indexOf(obj)](c, obj, b, r, eye)
      }
    }
    if (
      (actors || player?.naturalWidth) &&
      distance(ball, origin) < 2.45 &&
      project(origin).d > 0.45
    ) {
      const p = project(origin)
      const k = p.k * 1.09
      c.globalAlpha = clamp((2.45 - distance(ball, origin)) * 1.7, 0, 1)
      const frame = clamp(
        Math.round(s.swing / (s.swing < 0 ? 0.138 : 0.09)) + 5,
        0,
        15,
      )
      oval(
        { x: p.x - 0.51 * k, y: p.y + 0.14 * k },
        0.38 * k,
        0.09 * k,
        '#0b220951',
      )
      const head = project(
        move(origin, s.aim, -R - 0.1995 - 0.9 * Math.sin(s.swing)),
      )
      if (head.d > 0.4)
        oval(
          { x: head.x - 0.03 * k, y: head.y - 0.034 * k },
          k * 0.11,
          k * 0.059,
          'rgba(10,23,14,' + 0.42 * Math.exp(-(s.swing ** 2) * 8) + ')',
        )
      if (!actors)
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
    c.globalAlpha = 1
    if (actors) actors.draw(c, w, h)
    const age = s.time - pop
    if (age < 1)
      for (let i = 0; i < 34; i++) {
        const p = project(
          move(spot, i * 7.1, age),
          age * (3 + (i % 9) * 0.2) - 5 * age * age,
        )
        oval(p, 2, 3, ['#ffce12', '#fff', '#ff4949'][i % 3])
      }
    const t = project(goal, goal.peg ? 1.24 : 0.87)
    return { x: (t.x * 2) / w - 1, y: 1 - (t.y * 2) / h }
  }
  return {
    ready,
    get liveCast() {
      return !!actors
    },
    resize,
    draw,
    burst(p, t) {
      spot = { ...p }
      pop = t
    },
    dispose() {
      disposed = true
      actors = null
      canvas.width = canvas.height = 1
    },
  }
}
