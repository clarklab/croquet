// Shared artwork for the enamel rounds on both faces of a wicket.
export function roundel(number) {
  const image = document.createElement('canvas')
  image.width = image.height = 192
  const c = image.getContext('2d')
  c.fillStyle = '#112444'
  c.fillRect(0, 0, 192, 192)
  c.strokeStyle = '#ffde86'
  c.lineWidth = 6
  c.beginPath()
  c.arc(96, 96, 86, 0, 2 * Math.PI)
  c.stroke()
  c.fillStyle = '#fff9de'
  c.font = 'bold 132px Georgia, serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(number, 96, 106)
  return image
}

export const crownColor = (i, next) =>
  i < next ? '#14755b' : i === next ? '#dc1927' : '#214c91'
export const ballColor = ['#d20d1b', '#1240cf']
export const tilt = 0.47

export function paintBall(c, r, i) {
  c.fillStyle = ballColor[i]
  c.fillRect(0, 0, 512, 256)
  // Offset the two pinstripes so even a partial revolution is legible.
  for (const [y, h, col] of [
    [111, 4, '#ffc148'],
    [120, 14, '#fff9db'],
    [139, 3, '#ffb041'],
  ]) {
    c.fillStyle = col
    c.fillRect(0, y, 512, h)
  }
  for (const x of [58, 314]) {
    c.fillStyle = '#ffbf44'
    c.beginPath()
    c.arc(x, 127, 27, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#fff9e5'
    c.beginPath()
    c.arc(x, 127, 24, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#0a1e34'
    c.font = 'italic bold 41px Georgia'
    c.textAlign = 'center'
    c.fillText(i + 1, x, 141)
  }
  for (let j = 0; j < 13000; j++) {
    c.fillStyle = r() < 0.5 ? '#ffffff10' : '#00000018'
    c.fillRect(Math.floor(r() * 512), Math.floor(r() * 256), 1, 1)
  }
}
