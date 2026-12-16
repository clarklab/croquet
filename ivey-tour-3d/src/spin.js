// +x is the player's right. +y is the top of the ball.
// CPU shots use the same extremes as the human control.
export const center = { x: 0, y: 0 }
const presets = {
  drive: center,
  stop: { x: 0, y: -1 },
  follow: { x: 0, y: 1 },
}
export const contactPoint = (stroke = center) =>
  typeof stroke === 'string' ? presets[stroke] : stroke

export function limitSpin(x, y) {
  const length = Math.max(1, Math.hypot(x, y))
  return { x: x / length, y: y / length }
}

// The thumb can start anywhere on Swing. Shorten travel near a screen
// edge so full backspin remains reachable above the phone's home bar.
export function thumbSpin(origin, x, y) {
  const dx = x - origin.x,
    dy = origin.y - y
  const distance = Math.hypot(dx, dy)
  const dead = 5
  if (distance <= dead) return center
  const reach = Math.max(
    14,
    Math.min(
      44,
      dx > 0 ? ((origin.right - 5) * distance) / dx : Infinity,
      dy < 0 ? ((origin.bottom - 7) * distance) / -dy : Infinity,
    ),
  )
  const amount = Math.min(1, (distance - dead) / (reach - dead))
  // Make the four straight shots easy without snapping diagonals to presets.
  const u = Math.sign(dx) * Math.max(0, Math.abs(dx) - 0.105 * distance)
  const v = Math.sign(dy) * Math.max(0, Math.abs(dy) - 0.105 * distance)
  const scale = amount / Math.hypot(u, v)
  return { x: u * scale, y: v * scale }
}

export function spinLabel({ x, y }) {
  const amount = Math.round(100 * Math.hypot(x, y))
  if (!amount) return 'Drag for spin'
  const vertical = y > 0 ? 'Top' : y < 0 ? 'Back' : ''
  const horizontal = x > 0 ? 'Right' : x < 0 ? 'Left' : ''
  return [vertical, horizontal, amount + '%'].filter(Boolean).join(' ')
}
