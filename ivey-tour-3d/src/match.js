import { bounds, distance, move } from './physics.js'

// Choose the sideline only at the start of a turn. Rotating the camera must
// not drag the waiting player around the lawn with the aiming guide.
export function waitingSpot(ball, aim, arena, aspect) {
  for (const side of [1, -1]) {
    for (const ahead of [3.4, 2.6, 4.3, 1.8]) {
      const spot = move(
        move(ball, aim, ahead),
        aim + (side * Math.PI) / 2,
        aspect >= 0.88 ? 1.7 + ahead * 0.15 : 0.59 + ahead * 0.134,
      )
      if (
        Math.abs(spot.x) > bounds[0] - 0.56 ||
        Math.abs(spot.z) > bounds[1] - 0.56
      )
        continue
      if (arena.goals.some((g) => distance(g, spot) < 0.9)) continue
      return spot
    }
  }
  return null
}

export function spectatorVisible(spot, origin, aim, balls) {
  if (!spot || balls.some((b) => distance(spot, b) < 0.8)) return false
  const side =
    (spot.x - origin.x) * Math.cos(aim) + (spot.z - origin.z) * Math.sin(aim)
  return Math.abs(side) > 0.74
}
