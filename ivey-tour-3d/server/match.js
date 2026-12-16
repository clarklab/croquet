import {
  courses,
  field,
  newBall,
  replaceBall,
  strike,
  step,
} from '../src/physics.js'

export function round(course, precision, first = 0) {
  if (
    !Number.isInteger(course) ||
    !courses[course] ||
    typeof precision !== 'boolean'
  )
    throw new Error('Invalid lawn')
  const { start } = field(course, precision)
  return {
    course,
    precision,
    first,
    turn: first,
    winner: null,
    balls: [newBall(start), newBall({ x: start.x + 0.52, z: start.z + 0.35 })],
  }
}

// Never accept a ball position, score or claimed result from a browser.
export function input(m) {
  const { aim, power, x, y } = m
  if (
    ![aim, power, x, y].every(Number.isFinite) ||
    Math.abs(aim) > 1000 ||
    power < 0 ||
    power > 1 ||
    Math.hypot(x, y) > 1.000001
  )
    return null
  return { aim, power, x, y, charging: m.charging === true }
}
export function play(game, seat, message) {
  const shot = input(message)
  if (
    !shot ||
    shot.power < 0.11 ||
    game.winner !== null ||
    game.turn !== seat ||
    game.rev !== message.rev
  )
    return null
  const balls = structuredClone(game.balls)
  const lawn = field(game.course, game.precision)
  if (!strike(balls[seat], shot.aim, shot.power, shot)) return null
  let winner = null
  const event = (type, ball) => {
    if (type === 'peg' && winner === null) winner = balls.indexOf(ball)
  }
  for (let i = 0; i < 1800; i++) {
    if (!step(lawn, balls, event)) {
      const turn = winner === null ? 1 - seat : seat
      if (winner === null) replaceBall(balls[turn], balls[seat])
      return { ...game, rev: game.rev + 1, balls, turn, winner }
    }
  }
  return null
}
