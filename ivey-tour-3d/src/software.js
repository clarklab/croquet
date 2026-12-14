import { R } from './physics.js'
import { paintBall, tilt } from './markings.js'

// The light renderer works without WebGL. Use a small surface with a fixed
// pixel budget, and cache the last projection during aim and idle frames.
function surface(width, height = width) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d', { willReadFrequently: true })
}

export function grassLayer(img, index) {
  const tile = surface(512)
  const detail = new Uint8Array(512 * 512).fill(122)
  const light = new Uint8Array(512 * 512)
  const row = new Float32Array(512)
  let cache, out, pixels
  function sample() {
    tile.drawImage(img, 0, 0, 512, 512)
    const rgb = tile.getImageData(0, 0, 512, 512).data
    for (let i = 0; i < detail.length; i++) detail[i] = rgb[4 * i + 1]
    cache = null
  }
  if (img.naturalWidth) sample()
  else img.onload = sample
  for (let i = 0; i < 512; i++)
    row[i] =
      Math.sin(i * 0.37) + 0.65 * Math.sin(i * 0.65) + 0.28 * Math.sin(i * 1.17)
  for (let i = 0; i < light.length; i++) {
    const x = ((i % 512) - 256) / 16,
      z = ((i >> 9) - 256) / 16
    const mottling = row[i & 511] + row[i >> 9] + row[(i + (i >> 9)) & 511]
    const band = Math.tanh(4 * Math.sin((x - z * 0.19) * 2.36))
    const edge = Math.max(
      -x - 7 + Math.cos(z),
      x - 10.1,
      Math.abs(z) - 12.1 + Math.sin(x),
    )
    const shadow = Math.max(0, Math.min(1, 0.27 * (edge + mottling * 0.76)))
    light[i] = 135 + 2 * mottling + 5 * band - 40 * shadow
  }
  // Ground points on each scan line are equally spaced in world units.
  // Project one ray per row, then walk along it in the camera's right axis.
  return (ctx, w, h, horizon, lens, eye) => {
    const scale = Math.min(1.2, Math.sqrt(255000 / (w * h)))
    const width = Math.round(w * scale),
      height = Math.round((h - horizon) * scale)
    const key = [eye.x, eye.z, eye.y, eye.heading, lens, w, h]
      .map((v) => v.toFixed(4))
      .join()
    if (!out || out.canvas.width !== width || out.canvas.height !== height) {
      out = surface(width, height)
      pixels = out.createImageData(width, height)
      cache = null
    }
    if (cache !== key) {
      cache = key
      const data = pixels.data
      const sin = Math.sin(eye.heading),
        cos = Math.cos(eye.heading)
      const cp = Math.cos(eye.pitch)
      const red = [-49, -21, -27][index],
        blue = [-77, -85, -63][index]
      let ptr = 0
      for (let j = 0; j < height; j++) {
        const step = eye.y / ((j + 0.5) * cp)
        const depth = (step * lens * scale) / cp - eye.y * Math.tan(eye.pitch)
        let x = eye.x + sin * depth - width * 0.5 * step * cos
        let z = eye.z - cos * depth - width * 0.5 * step * sin
        const fade = Math.min(1, 4 / depth)
        const strength = fade * 0.48
        for (let i = 0; i < width; i++) {
          const grain =
            detail[
              ((Math.floor(z * 258) & 511) << 9) + (Math.floor(x * 258) & 511)
            ]
          const shade =
            light[
              ((Math.floor(z * 16 + 256) & 511) << 9) +
                (Math.floor(x * 16 + 256) & 511)
            ]
          const tone =
            (grain - 124) * strength +
            131 +
            (shade - 132) * Math.min(1, 9 / depth)
          data[ptr++] = tone + red
          data[ptr++] = tone
          data[ptr++] = tone + blue + 18 * (1 - fade)
          data[ptr++] = 255
          x += step * cos
          z += step * sin
        }
      }
      out.putImageData(pixels, 0, 0)
    }
    ctx.drawImage(out.canvas, 0, horizon, w, h - horizon)
  }
}

// Rotate the viewing basis into the ball's local coordinates. The pigment
// turns with the ball while its reflection stays fixed in the sunlight.
function inverse([x, y, z, w], vx, vy, vz) {
  const a = 2 * (z * vy - y * vz),
    b = 2 * (x * vz - z * vx),
    c = 2 * (y * vx - x * vy)
  const u = vx + w * a - y * c + z * b,
    v = vy + w * b - z * a + x * c
  return [
    u * Math.cos(tilt) + v * Math.sin(tilt),
    v * Math.cos(tilt) - u * Math.sin(tilt),
    vz + w * c - x * b + y * a,
  ]
}
export function enamelBall(index) {
  const tex = surface(512, 256)
  paintBall(tex, () => 0.5, index)
  const map = tex.getImageData(0, 0, 512, 256).data
  const n = 128,
    globe = surface(n),
    pixels = globe.createImageData(n, n)
  return (ctx, ball, p, r, eye) => {
    const data = pixels.data
    const az = Math.atan2(ball.x - eye.x, eye.z - ball.z)
    const angle = Math.atan2(
      eye.y - R,
      Math.hypot(ball.x - eye.x, eye.z - ball.z),
    )
    const s = Math.sin(az),
      c = Math.cos(az),
      u = Math.sin(angle),
      v = Math.cos(angle)
    const right = inverse(ball.rotation, c, 0, s)
    const up = inverse(ball.rotation, u * s, v, -u * c)
    const back = inverse(ball.rotation, -s * v, u, c * v)
    let ptr = 0
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = (2 * i + 1) / n - 1,
          b = 1 - (2 * j + 1) / n,
          d = 1 - a * a - b * b
        if (d < 0) {
          ptr += 4
          continue
        }
        const z = Math.sqrt(d)
        const y = right[1] * a + up[1] * b + back[1] * z
        let src = 0
        if (Math.abs(y) < 0.36) {
          const x = right[0] * a + up[0] * b + back[0] * z
          const f = right[2] * a + up[2] * b + back[2] * z
          const lon = Math.atan2(f, -x)
          src =
            4 *
            ((Math.floor((Math.acos(y) * 256) / Math.PI) << 9) +
              (Math.floor((lon * 256) / Math.PI) & 511))
        }
        const sky = b * v + z * u
        const light =
          (0.81 + 0.26 * sky - 0.13 * a) * Math.min(1, 1.04 + sky * 0.93)
        const glint = Math.max(0, 1 - ((a + 0.39) ** 2 + (b - 0.49) ** 2) * 12)
        const reflection =
          glint ** 4 * 230 +
          Math.max(0, sky) * 36 +
          (1 - z) ** 3 * 34 * Math.max(0, sky + 0.4)
        data[ptr++] = map[src] * light + reflection
        data[ptr++] = map[src + 1] * light + reflection
        data[ptr++] = map[src + 2] * light + reflection
        data[ptr++] = Math.min(255, 255 * d * n * 0.5)
      }
    globe.putImageData(pixels, 0, 0)
    ctx.drawImage(globe.canvas, p.x - r, p.y - r, r * 2, r * 2)
  }
}
