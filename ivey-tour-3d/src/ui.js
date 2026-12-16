export const $ = (id) => document.getElementById(id)
const paths = {
  replay:
    'M4 3V7A10 10 0 1 1 2 15H5A7 7 0 1 0 7 9H11V12H1V3ZM10 9.5L16 13 10 16.5Z',
  play: 'M5 2L22 12 5 22Z',
  help: 'M1 4Q7 2 11 5V22Q7 19 1 21ZM13 5Q18 2 23 4V21Q18 19 13 22Z',
  trophy:
    'M5 2H19V4H23V8Q23 14 16 14L13.5 16V19H18V22H6V19H10.5V16L8 14Q1 14 1 8V4H5ZM5 6H3V8Q3 11 6.4 12ZM19 6L17.6 12Q21 11 21 8V6Z',
  music: 'M8 5L21 2V17A4 3 0 1 1 19 14.4V7L10 9V19A4 3 0 1 1 8 16.4Z',
  sound:
    'M2 9H6L12 4V20L6 15H2ZM15 8Q19 12 15 16L13.7 14.3Q16 12 13.7 9.7ZM18 4Q26 12 18 20L16.6 18.3Q23 12 16.6 5.7Z',
  mute: 'M2 9H6L12 4V20L6 15H2ZM15 8L18.5 11 21.5 8 23 9.6 20 12.5 23 15.5 21.5 17 18.5 14 15 17 13.5 15.5 17 12.5 13.5 9.5Z',
  expand:
    'M2 2H10V5H5V10H2ZM14 2H22V10H19V5H14ZM2 14H5V19H10V22H2ZM19 14H22V22H14V19H19Z',
  close: 'M4 6L6 4 12 10 18 4 20 6 14 12 20 18 18 20 12 14 6 20 4 18 10 12Z',
  check: 'M2 12L5 9 10 14 20 4 23 7 10 20Z',
  pause: 'M5 4H10V20H5ZM14 4H19V20H14Z',
  map: 'M1 5L8 2 16 5 23 2V19L16 22 8 19 1 22ZM9 5V17L15 19V7Z',
  left: 'M16 3L7 12 16 21 19 18 13 12 19 6Z',
  right: 'M8 3L17 12 8 21 5 18 11 12 5 6Z',
  aim: 'M11 1H13V3A9 9 0 0 1 21 11H23V13H21A9 9 0 0 1 13 21V23H11V21A9 9 0 0 1 3 13H1V11H3A9 9 0 0 1 11 3ZM12 5A7 7 0 1 0 12 19A7 7 0 1 0 12 5ZM12 9A3 3 0 1 0 12 15A3 3 0 1 0 12 9Z',
}
export const icon = (name) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path fill-rule="evenodd" d="' +
  paths[name] +
  '"/></svg>'
export function btn(label, action, image, primary = false) {
  return (
    '<button class="btn ' +
    (primary ? 'primary' : '') +
    '" data-action="' +
    action +
    '">' +
    (image ? icon(image) : '') +
    '<span>' +
    label +
    '</span></button>'
  )
}
export function small(label, action, image = action) {
  return (
    '<button class="icon" aria-label="' +
    label +
    '" title="' +
    label +
    '" id="' +
    action +
    '" data-action="' +
    action +
    '">' +
    icon(image) +
    '</button>'
  )
}
export const pad = (n) => String(n).padStart(2, '0')
export function map(canvas, f, balls = [], turn = 0) {
  const c = canvas.getContext('2d')
  const s = canvas.width / 20
  c.scale(s, canvas.height / 28)
  c.translate(10, 14)
  c.fillStyle = ['#447d39', '#847031', '#465a60'][f.index]
  c.fillRect(-10, -14, 20, 28)
  c.strokeStyle = '#fffc'
  c.lineWidth = 0.17
  c.strokeRect(-9, -13, 18, 26)
  const dot = (p, r, col) => {
    c.fillStyle = col
    c.beginPath()
    c.arc(p.x, p.z, r, 0, Math.PI * 2)
    c.fill()
    c.stroke()
  }
  const b = balls[turn] || f.start
  c.setLineDash([0.4, 0.43])
  c.beginPath()
  c.moveTo(b.x, b.z)
  for (const g of f.goals.slice(b.next || 0)) c.lineTo(g.x, g.z)
  c.stroke()
  c.setLineDash([])
  for (const [i, g] of f.goals.entries()) {
    const active = i === (b.next || 0)
    c.save()
    c.translate(g.x, g.z)
    c.rotate(g.angle)
    c.fillStyle = active ? '#ffdb32' : i < b.next ? '#6ff08a' : 'white'
    c.fillRect(-1, -0.32, 2, 0.64)
    c.restore()
    if (g.peg) dot(g, 0.52, '#ffb612')
    if (balls.length) {
      c.font = 'bold 1.3px sans-serif'
      c.fillStyle = '#fff'
      c.fillText(g.peg ? 'P' : i + 1, g.x + 1.2, g.z + 0.4)
    }
  }
  if (!balls.length) dot(b, 0.83, '#ff152c')
  balls.forEach((a, i) =>
    dot(a, i === turn ? 0.57 : 0.43, i ? '#205aff' : '#fa1320'),
  )
}
