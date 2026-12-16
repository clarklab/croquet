import { connect, invite, remembered } from './online.js'
import './style.css'
import { center, limitSpin, thumbSpin, spinLabel } from './spin.js'
import { nextCall, cheers } from './celebrations.js'
import { encore, clearEncore, finaleDuration } from './encore.js'
import { updateGuide } from './guide.js'
import { waitingSpot } from './match.js'
import {
  impactTime,
  downswing,
  followThrough,
  recordStroke,
  makeReplay,
} from './replay.js'
import { showTitle, showRound } from './display.js'
import { $, icon, small, btn, map, pad } from './ui.js'
import * as audio from './sound.js'
import * as booth from './booth.js'
import { scenes } from './script.js'
import {
  courses,
  field,
  newBall,
  replaceBall,
  canEnter,
  computer,
  step,
  strike,
  suggestion,
  linedUp,
  inHoop,
  distance,
  direction,
  clamp,
  wrap,
  dt,
  powerFor,
  MAX,
} from './physics.js'

const popup = $('popup'),
  home = $('home'),
  game = $('game')
const books = ['records-v1', 'precision-v1'].map((key) => ({
    key,
    scores: audio.read(key, {}),
  })),
  modes = ['Solo', 'Vs CPU', '2 Players', 'Online']
let precision = audio.read('precision', false) === true,
  best = books[+precision].scores,
  course = 0,
  mode = 0,
  view,
  state,
  arena,
  balls,
  screen,
  request,
  last,
  carry,
  hold,
  drag,
  swingPointer,
  loading = false
$('links').innerHTML =
  btn('Play game', 'play', 'play', true) +
  btn('How to play', 'help', 'help') +
  btn('Records', 'records', 'trophy')
$('utility').innerHTML =
  small('Sound', 'audio', 'sound') +
  (document.fullscreenEnabled ? small('Fullscreen', 'expand') : '')
$('options').innerHTML =
  small('Course map', 'map') + small('Pause game', 'pause')
$('controls').innerHTML =
  small('Aim left', 'left') +
  small('Aim right', 'right') +
  small('Center aim', 'aim') +
  btn('Hold to swing', 'swing', null, true)
const swingButton = document.querySelector('[data-action=swing]')
for (let i = 0; i < 12; i++) {
  const leaf = document.createElement('i')
  leaf.style.cssText =
    '--x:' +
    Math.random() * 85 +
    '%;--d:-' +
    Math.random() * 15 +
    's;--t:' +
    (9 + Math.random() * 9) +
    's'
  $('leaves').append(leaf)
}
function soundIcon() {
  $('audio').innerHTML = icon(audio.enabled ? 'sound' : 'mute')
  $('audio').ariaLabel = $('audio').title = audio.enabled
    ? 'Mute sound'
    : 'Enable sound'
}
soundIcon()
showTitle(unlocked())
function modal(id, title, html, closable = true) {
  audio.roll(0)
  booth.pause()
  audio.focusOn(id === 'finish' ? 'finish' : state ? 'pause' : '')
  if (state && online()) room.prepared(false)
  popup.dataset.screen = screen = id
  hold = drag = null
  popup.innerHTML =
    '<header><h2 id="heading">' +
    title +
    '</h2>' +
    (closable
      ? '<button class="close" data-action="back" aria-label="Close">' +
        icon('close') +
        '</button>'
      : '') +
    '</header><div class="content">' +
    html +
    '</div>'
  popup.setAttribute('aria-labelledby', 'heading')
  if (!popup.open) popup.showModal()
  popup.scrollTop = 0
  popup.querySelector('.primary')?.focus({ preventScroll: true })
}
function close() {
  screen = ''
  popup.close()
  audio.focusOn('')
  booth.resume()
  last = performance.now()
}
function back() {
  if (screen === 'finish' || loading) return
  if (['host', 'lobby'].includes(screen)) {
    stopOnline()
    menus()
    return
  }
  if (screen === 'online') stopOnline()
  if (['help', 'confirm', 'restart', 'booth'].includes(screen) && state) pause()
  else close()
}
popup.addEventListener('cancel', (e) => {
  e.preventDefault()
  back()
})
popup.addEventListener('click', (e) => {
  const r = popup.getBoundingClientRect()
  if (
    e.target === popup &&
    (e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom)
  )
    back()
})
function courseList(records) {
  return (
    '<div class="list">' +
    courses
      .map(
        (c, i) =>
          '<button class="row" data-action="course' +
          i +
          '" aria-pressed="' +
          (!records && course === i) +
          '"><span><b>' +
          c.name +
          '</b><small>' +
          (records
            ? best[i]
              ? best[i] + ' strokes · Par ' + c.par
              : 'No solo score yet'
            : c.path.length - 1 + ' hoops · Par ' + c.par) +
          '</small></span>' +
          (records
            ? best[i] && best[i] <= c.par
              ? icon('trophy')
              : icon('right')
            : i === course
              ? icon('check')
              : '') +
          '</button>',
      )
      .join('') +
    '</div>'
  )
}
function unlocked() {
  return books.some(({ scores }) => courses.every((c, i) => scores[i] <= c.par))
}
function cups() {
  return courses.filter((c, i) => best[i] <= c.par).length
}
function progress() {
  return (
    '<div class="cup"><div>' +
    icon('trophy') +
    'League Cup · ' +
    cups() +
    '/3</div>' +
    (cups() === 3
      ? 'Champion! Golden mallet unlocked.'
      : 'Finish at par or better on every lawn to unlock the golden mallet.') +
    '</div>'
  )
}
function rules() {
  return `<div class="rules" role="group" aria-label="Hoop width">
  <button aria-pressed="${!precision}" data-action="club"><i></i>Club <small>Wide hoops</small></button>
  <button aria-pressed="${precision}" data-action="precision"><i></i>Precision <small>Narrow hoops</small></button></div>`
}
function menus(records = false, hosting = false) {
  const tabs =
    '<div class="modes">' +
    modes
      .map(
        (m, i) =>
          '<button class="mode" aria-pressed="' +
          (mode === i) +
          '" data-action="mode' +
          i +
          '">' +
          m +
          '</button>',
      )
      .join('') +
    '</div>'
  if (!records && mode === 3) {
    if (!hosting) return onlineMenu(tabs)
    return modal(
      'host',
      'Host a match',
      courseList(false) + rules() + btn('Create room', 'create', 'play', true),
    )
  }
  modal(
    records ? 'records' : 'play',
    records ? 'Solo records' : 'Set up round',
    records
      ? rules() + progress() + courseList(true) + btn('Back', 'back')
      : tabs +
          '<p>' +
          [
            'Make par on all three lawns to win the League Cup.',
            'You play Red. Preston plays Blue. Tap a scene to skip.',
            'Pass the device after each shot. Red goes first.',
          ][mode] +
          '</p>' +
          courseList(false) +
          rules() +
          btn('Start round', 'start', 'play', true),
  )
}
function help() {
  modal(
    'help',
    'How to play',
    '<p><strong>01 &nbsp; Run the hoops</strong><br>Roll the entire ball through each marked hoop in order, from either side. Hit the striped peg to finish. Club has wide hoops. Precision has narrow hoops and separate records.</p>' +
      '<p><strong>02 &nbsp; Line up</strong><br>Drag across the lawn or use the arrows. Yellow dots line up with the hoop. If the hoop is side-on, move around it first. The crosshair resets your aim.</p>' +
      '<p><strong>03 &nbsp; Swing</strong><br>Hold Swing or the space bar. Slide slightly while holding to add spin, or hold still for a straight drive. Release in the green zone for enough power to reach the target. The ring predicts your finish. Orange means out. After a shot, open Pause to see a slow-motion replay in 3D.</p>' +
      '<p><strong>04 &nbsp; Head to head</strong><br>Red starts. Alternate one shot each, even after clearing a hoop or hitting the other ball. The first to clear every hoop and hit the peg wins.</p>' +
      '<p><strong>05 &nbsp; Play a clearance</strong><br>Tap Aim red or Aim blue, then use the arrows to cut across the other ball. Red and blue dots show where each ball will go. Hold Swing to see the paths change with power. Tap the crosshair to aim for the hoop again.</p>' +
      '<p><strong>06 &nbsp; Control the leave</strong><br>While holding Swing, drag up for topspin or down for backspin. On close hits, topspin carries your ball forward and backspin keeps it near contact. Drag sideways to bend the path and change the rebound. Mix both with a diagonal drag. Return to the center to clear spin. On a keyboard, hold Space and tap the arrow keys to move the dot.</p>' +
      '<p><strong>07 &nbsp; Out of bounds</strong><br>A ball touching the white boundary sits out until its next turn. Play back in from where it went out. There is no extra stroke.</p>' +
      '<p><strong>08 &nbsp; Rivalry</strong><br>In Vs CPU, tap Taunt before a shot to wind up Preston. Tap any scene to skip. Open Pause → Dialogue &amp; scenes to adjust voices and captions or watch any scene in a head-to-head match.</p>' +
      '<p><strong>09 &nbsp; Online</strong><br>Quick match pairs you on Ivey Manor. Host a room to pick a lawn and share its code. Both players watch each shot. You have two minutes to reconnect in the same tab. Leaving a live round forfeits it.</p>' +
      btn('Got it', 'back', 'check', true),
  )
}
function replayButton() {
  return !view.lite &&
    !state.movie &&
    state.record &&
    (state.phase !== 'roll' || state.reaction)
    ? btn('Replay last shot', 'replay', 'replay')
    : ''
}
let replayFrameId, previousScreen
function endReplay() {
  if (screen !== 'replay') return
  cancelAnimationFrame(replayFrameId)
  screen = previousScreen
  audio.focusOn(screen === 'finish' ? 'finish' : 'pause')
  $('replay').hidden = true
  $('hud').hidden = false
  audio.roll(0)
  view.draw(state, 0)
  if (view.lite) popup.querySelector('[data-action=replay]')?.remove()
  popup.showModal()
}
function replay() {
  if (!state.record || view.lite) return
  previousScreen = screen
  screen = 'replay'
  popup.close()
  audio.focusOn('stroke')
  $('hud').hidden = true
  $('replay').hidden = false
  $('replay').focus()
  const advance = makeReplay(arena, state.record)
  let now = performance.now()
  function tick(t) {
    const sample = advance(clamp((t - now) / 1000, 0, 0.068))
    now = t
    if (sample.strike) audio.effect('strike', sample.power)
    if (view.lite) return endReplay()
    view.draw(sample, 0)
    if (sample.done || view.lite) return endReplay()
    replayFrameId = requestAnimationFrame(tick)
  }
  replayFrameId = requestAnimationFrame(tick)
}
$('replay').addEventListener('click', endReplay)
function pause() {
  if (!state || screen === 'finish') return
  cancelInput()
  modal(
    'pause',
    'Paused',
    '<p>' +
      arena.name +
      ' · ' +
      modes[mode] +
      (precision ? ' · Precision' : ' · Club') +
      '</p>' +
      btn('Resume', 'back', 'play', true) +
      replayButton() +
      btn(
        audio.enabled ? 'Sound on' : 'Sound off',
        'audio',
        audio.enabled ? 'sound' : 'mute',
      ) +
      btn(audio.music ? 'Music on' : 'Music off', 'music', 'music') +
      btn('Dialogue &amp; scenes', 'booth', 'sound') +
      btn('How to play', 'help', 'help') +
      (view.lite ? '' : btn('Use light graphics', 'lite')) +
      (online() ? '' : btn('Restart round', 'restart')) +
      btn('Main menu', 'confirm'),
  )
}
function boothMenu() {
  modal(
    'booth',
    'Dialogue &amp; scenes',
    btn(booth.label(), 'voices', 'sound') +
      btn(booth.auto ? 'Auto scenes on' : 'Auto scenes off', 'movies') +
      (!booth.enabled()
        ? '<p>Enable voices or captions above to watch scenes.</p>'
        : mode
          ? '<p><strong>Rivalry theatre</strong><br>Watch a scene without changing the score.</p><div class="reels">' +
            Object.entries(scenes)
              .map(
                ([key, [title]], i) =>
                  '<button data-action="film-' +
                  key +
                  '"><b>' +
                  pad(i + 1) +
                  '</b>' +
                  title +
                  '</button>',
              )
              .join('') +
            '</div>'
          : '<p>Start a Vs CPU round to watch Thomas and Preston go head to head.</p>') +
      btn('Back', 'back', null, true),
  )
}
function showMap() {
  cancelInput()
  modal(
    'map',
    arena.name,
    '<canvas width="400" height="560" style="width:min(100%,36vh);margin:auto;border-radius:6px"></canvas><p class="center">Follow the dotted route to the peg.</p>' +
      btn('Back to lawn', 'back', 'play', true),
  )
  map(popup.querySelector('canvas'), arena, balls, state.turn)
}
function menu() {
  if (room) stopOnline()
  cancelInput()
  booth.stop()
  resetSlate()
  close()
  cancelAnimationFrame(request)
  view?.dispose()
  view = state = null
  game.hidden = true
  home.hidden = false
  audio.ambience(false)
  showTitle(unlocked())
}
function finish(winner) {
  clearEncore()
  if (automatic() && !state.finale) {
    state.finale = true
    showScene(winner ? 'blueWins' : 'redWins', () => finish(winner))
    return
  }
  booth.stop()
  state.phase = 'end'
  const n = balls[winner].shots
  const prior = cups()
  const record = !mode && (!best[course] || n < best[course])
  if (record) {
    best[course] = n
    audio.write(books[+precision].key, best)
  }
  const won = prior < 3 && cups() === 3
  const label = won
    ? 'League champion!'
    : mode
      ? winLabel(winner)
      : n < arena.par
        ? 'Under par!'
        : n === arena.par
          ? 'On par!'
          : 'Round complete'
  modal(
    'finish',
    label,
    '<div class="medal">' +
      icon('trophy') +
      '</div><p class="center">' +
      arena.name +
      (record ? ' · New personal best!' : '') +
      '</p><div class="result">' +
      (mode
        ? balls
            .map(
              (a, i) =>
                '<div><b>' + a.shots + '</b>' + player(i) + ' strokes</div>',
            )
            .join('')
        : '<div><b>' +
          n +
          '</b>Strokes</div><div><b>' +
          arena.par +
          '</b>Par</div><div><b>' +
          best[course] +
          '</b>Best</div>') +
      '</div>' +
      (!mode ? progress() : '') +
      (online()
        ? btn('Rematch', 'rematch', 'play', true)
        : btn('Next course', 'next', 'play', true)) +
      replayButton() +
      (online() ? '' : btn('Play again', 'start')) +
      btn('Main menu', 'home'),
    false,
  )
  if (online()) showRematch()
}
const introduced = new Set()
const automatic = () =>
  mode === 1 && booth.auto && booth.enabled() && !reduced.matches
function resetSlate() {
  $('intro').classList.remove('film')
  $('intro').setAttribute('aria-label', 'Skip player introduction')
  $('slate').hidden = true
  $('playerName').hidden = false
  $('intro').hidden = true
}
function showScene(key, done) {
  cancelInput()
  audio.roll(0)
  state.introTime = 3
  state.movie = key === 'taunt' ? booth.taunt(state.turn) : booth.movie(key)
  state.curtain = 2
  state.reduced = reduced.matches
  state.afterMovie = done
  state.speech = null
  $('hud').hidden = true
  $('intro').classList.add('film')
  $('intro').setAttribute('aria-label', 'Skip scene')
  $('playerName').hidden = true
  $('slate').querySelector('strong').textContent =
    key === 'taunt' ? 'Trading shots' : scenes[key][0]
  $('slate').hidden = false
  $('intro').hidden = false
}
function leaveScene() {
  booth.stop()
  const done = state.afterMovie
  state.movie = state.afterMovie = null
  resetSlate()
  $('hud').hidden = false
  last = performance.now()
  done?.()
}
function playScene(key) {
  if (!mode || !scenes[key]) return
  const done = state.afterMovie
  close()
  showScene(key, done)
}
function skipIntro() {
  if (!state) return
  if (state.movie) return leaveScene()
  state.introTime = 3
  $('hud').hidden = false
  $('intro').hidden = true
}
$('intro').addEventListener('click', skipIntro)
async function start() {
  if (loading) return
  loading = true
  booth.stop()
  resetSlate()
  const opening = ['manor', 'grove', 'bay'][course]
  if (automatic()) booth.warm(opening)
  cancelAnimationFrame(request)
  modal('loading', courses[course].name, '<p>Preparing the lawn…</p>', false)
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  )
  try {
    view?.dispose()
    view = null
    arena = field(course, precision)
    balls = [newBall(arena.start)]
    if (mode)
      balls.push(
        newBall({
          ...arena.start,
          x: arena.start.x + 0.52,
          z: arena.start.z + 0.35,
        }),
      )
    const intro =
      !online() &&
      !introduced.has(course) &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    state = {
      time: 0,
      turn: 0,
      introTime: intro ? 0 : 3,
      reduced: reduced.matches,
    }
    view = await showRound(arena, balls, unlocked())
    introduced.add(course)
    if (view.lite || !intro) skipIntro()
    else {
      $('hud').hidden = true
      $('intro').hidden = false
    }
    $('venue').textContent = arena.name + ' · Par ' + arena.par
    home.hidden = true
    game.hidden = false
    if (online()) restoreTurn()
    else resetShot(true)
    carry = 0
    audio.ambience(true, course)
    if (state.phase === 'end') return
    close()
    if (automatic()) showScene(opening)
    else if (!mode) booth.say('opening')
    request = requestAnimationFrame(frame)
  } catch (e) {
    console.error(e)
    if (room) stopOnline()
    state = null
    home.hidden = false
    game.hidden = true
    showTitle(unlocked())
    modal(
      'error',
      'Couldn’t start',
      '<p>Check your connection and try again.</p>' +
        btn('Retry', 'start', null, true),
    )
  } finally {
    loading = false
  }
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('button[data-action]')
  if (!button || loading) return
  const a = button.dataset.action
  if (['left', 'right', 'swing'].includes(a)) {
    if (e.detail === 0 && ready() && a !== 'swing')
      state.aim += (a === 'left' ? -1 : 1) * aimStep()
    return
  }
  audio.start()
  if (a !== 'audio') audio.click()
  if (a.startsWith('course')) {
    course = +a.at(-1)
    if (screen === 'records') mode = 0
    menus()
    return
  }
  if (a.startsWith('mode')) {
    if (mode === 3 && a !== 'mode3') stopOnline()
    mode = +a.at(-1)
    menus()
    return
  }
  if (a.startsWith('film-')) return playScene(a.slice(5))
  switch (a) {
    case 'quick':
      enterRoom({ action: 'quick', course: 0, precision: false })
      break
    case 'host':
      menus(false, true)
      break
    case 'create':
      enterRoom({ action: 'host', course, precision })
      break
    case 'join': {
      const code = $('code').value.trim().toUpperCase()
      if (!/^[A-Z2-9]{6}$/.test(code)) {
        $('roomError').textContent = 'Enter all six characters.'
        break
      }
      enterRoom({ action: 'join', code })
      break
    }
    case 'share':
    case 'copy': {
      const url = invite(room.match.code)
      if (a === 'share')
        navigator.share({ title: 'Pro Croquet League', url }).catch(() => {})
      else if (navigator.clipboard)
        navigator.clipboard
          .writeText(url)
          .then(
            () => (button.querySelector('span').textContent = 'Link copied'),
          )
          .catch(() => {
            if ($('netState')) $('netState').textContent = url
          })
      else $('netState').textContent = url
      break
    }
    case 'rematch':
      room?.send('rematch')
      break
    case 'booth':
      boothMenu()
      break
    case 'voices':
      booth.cycle()
      boothMenu()
      break
    case 'movies':
      booth.toggleScenes()
      boothMenu()
      break
    case 'taunt':
      if (ready() && mode && booth.enabled() && !state.taunted) {
        state.taunted = true
        if (online()) room.send('taunt')
        else showScene('taunt')
      }
      break
    case 'precision':
    case 'club':
      precision = a === 'precision'
      best = books[+precision].scores
      if (screen !== 'host') audio.write('precision', precision)
      menus(screen === 'records', screen === 'host')
      break
    case 'play':
      menus()
      break
    case 'records':
      menus(true)
      break
    case 'help':
      help()
      break
    case 'back':
      back()
      break
    case 'map':
      showMap()
      break
    case 'music':
      audio.toggleMusic()
      pause()
      break
    case 'audio':
      audio.toggle()
      soundIcon()
      if (screen === 'pause') pause()
      break
    case 'expand':
      ;(document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => {})
      break
    case 'replay':
      replay()
      break
    case 'pause':
      pause()
      break
    case 'lite':
      view.fallback()
      close()
      break
    case 'home':
      menu()
      break
    case 'next':
      course = (course + 1) % courses.length
      start()
      break
    case 'start':
      start()
      break
    case 'confirm':
    case 'restart':
      modal(
        a,
        a === 'confirm' ? 'Leave round?' : 'Restart round?',
        (online()
          ? '<p>Your opponent will win by forfeit.</p>'
          : '<p>Your progress in this round will be lost.</p>') +
          btn('Keep playing', 'resume', 'play', true) +
          btn(
            a === 'confirm' ? 'Leave round' : 'Restart',
            a === 'confirm' ? 'home' : 'start',
          ),
      )
      break
    case 'resume':
      close()
      break
    case 'opponent':
      if (ready() && mode && !balls[1 - state.turn].out)
        state.aim = direction(active(), balls[1 - state.turn])
      break
    case 'aim':
      if (ready()) state.aim = direction(active(), state.plan)
      break
  }
})
const active = () => balls[state.turn],
  goal = () => arena.goals[active().next]
const cpu = () => mode === 1 && state.turn === 1
const ready = () =>
  state &&
  !state.movie &&
  !screen &&
  !cpu() &&
  playable() &&
  state.phase === 'aim'
const player = (i) =>
  i === 1 ? (mode === 1 ? 'CPU' : 'Blue') : mode === 1 ? 'You' : 'Red'
const winLabel = (i) =>
  online()
    ? room.match.forfeit
      ? 'Win by forfeit'
      : i === room.seat
        ? 'You win!'
        : player(i) + ' wins!'
    : mode === 1
      ? i
        ? 'Preston wins!'
        : 'You win!'
      : player(i) + ' wins!'
function finishLabel(ball, scorer) {
  if (mode) return winLabel(scorer)
  const difference = arena.par - ball.shots
  if (difference === 0) return 'On par!'
  return difference > 0 ? difference + ' under par!' : ball.shots + ' strokes'
}
function resetShot(first = false) {
  state.encore = null
  clearEncore()
  replaceBall(active(), balls[1 - state.turn])
  const b = active(),
    g = goal(),
    plan = suggestion(b, g)
  const offset = !b.shots ? 0 : b.shots % 2 ? -0.094 : 0.085
  Object.assign(state, {
    phase: 'aim',
    phaseTime: 0,
    aim: direction(b, plan) + (b.out ? 0 : offset),
    guide: null,
    stroke: center,
    wentOut: false,
    taunted: false,
    helped: false,
    exitBall: null,
    heckled: false,
    parked: balls[1 - state.turn]?.out ? 1 - state.turn : null,
    plan,
    power: 0,
    swing: 0.14,
    rollingTime: 0,
    travel: 0,
    passed: false,
    roquet: false,
    post: false,
    reaction: null,
    stopped: 0,
    winner: null,
    toast: '',
    until: 0,
    bot: null,
    wait: first ? 0 : 0.46,
  })
  if (mode) {
    // Leave room for the opening angle and the centered aim.
    state.waiting = waitingSpot(
      b,
      state.aim - offset / 2,
      arena,
      innerWidth / innerHeight,
    )
    if (!first)
      tell(
        cpu()
          ? 'CPU turn'
          : mode === 1
            ? 'Your turn'
            : player(state.turn) + ' to play',
        1.38,
      )
  }
  const range = distance(b, plan)
  state.goalLo = state.lo = powerFor(range + (plan === g ? 0.16 : -0.29))
  state.goalHi = state.hi = powerFor(range + (plan === g ? 1.57 : 0.42))
  if (cpu()) {
    state.bot = computer(arena, balls)
    state.stroke = state.bot.stroke
  }
  const other = balls[1 - state.turn]
  $('opponent').hidden = !other
  if (other) {
    $('opponent').textContent = other.out
      ? 'Ball out'
      : state.turn
        ? 'Aim red'
        : 'Aim blue'
    $('opponent').classList.toggle('red', !!state.turn)
  }
  updateStats()
}
function updateStats() {
  const b = active()
  const stats = $('stats')
  stats.classList.toggle('match', !!mode)
  if (mode) {
    const total = arena.goals.length - 1
    stats.dataset.turn = state.turn
    stats.innerHTML =
      '<small>' +
      arena.name +
      (precision ? ' · Precision' : '') +
      '</small>' +
      balls
        .map((ball, i) => {
          const up = i === state.turn
          const name = online()
            ? player(i) + (i === room.seat ? ' · You' : '')
            : mode === 1
              ? player(i)
              : player(i) + ' · P' + (i + 1)
          const progress =
            ball.out && !up
              ? 'Out'
              : ball.next > total
                ? 'Won'
                : ball.next === total
                  ? 'Peg'
                  : ball.next + '/' + total + ' hoops'
          return `<div aria-current="${up}" data-shots="${ball.shots}"><i></i><b>${name}</b><em>${progress}</em><span>${pad(ball.shots)} <small>${ball.shots === 1 ? 'shot' : 'shots'}</small></span></div>`
        })
        .join('')
    return
  }
  delete stats.dataset.turn
  stats.innerHTML =
    '<small>' +
    arena.name +
    (precision ? ' · PRECISION' : '') +
    ' &nbsp; / &nbsp; PAR ' +
    arena.par +
    '</small><i style="background:#ea101d"></i>' +
    'Stroke ' +
    pad(b.shots + (state.phase === 'roll' ? 0 : 1)) +
    ' &nbsp; <em>' +
    Math.min(b.next, arena.goals.length - 1) +
    '/' +
    (arena.goals.length - 1) +
    ' hoops</em>'
}
function tell(msg, duration = 1.2) {
  state.toast = msg
  state.until = state.time + duration
}
function hitEvent(type, b, v) {
  if (state.winner !== null) return
  if (type === 'out') {
    audio.effect('out')
    state.wentOut = true
    state.exitBall = balls.indexOf(b)
    tell(
      (mode ? (balls.indexOf(b) ? 'Blue' : 'Red') + ' · ' : '') +
        'Out of bounds',
      1.65,
    )
    updateStats()
    return
  }
  const scored = type === 'peg' || type === 'hoop'
  const call = scored ? nextCall() : null
  audio.effect(type, v, cheers[call])
  if (scored) {
    const scorer = balls.indexOf(b)
    const final = type === 'peg'
    const name = mode === 1 && scorer ? 'Preston' : player(scorer)
    const result = final
      ? finishLabel(b, scorer)
      : (mode ? name + ' · ' : '') + 'Hoop ' + b.next + ' cleared!'
    state.encore = {
      call,
      start: state.time,
      label: result,
      final,
      blue: scorer === 1,
    }
    tell(result, final ? 2 : 1.2)
    if (final) {
      if (!reduced.matches) view.burst(b, state.time)
      state.winner = scorer
      state.winTime = state.time
      if (!automatic())
        state.winLine = mode ? (scorer ? 'blueWin' : 'redWin') : 'soloWin'
    } else if (b === active()) state.passed = true
    else state.helped = true
    updateStats()
  }
  if (type === 'roquet' && !state.roquet) {
    state.roquet = true
    tell('Ball contact!')
  }
  if (type === 'post' && v > 0.32 && !state.passed) {
    state.post = true
    tell('Off the post!', 0.88)
  }
}
function remark() {
  const s = state
  if (s.winner !== null) return
  if (s.helped) {
    if (Math.random() < 0.5) return booth.say('helped', 1 - s.turn)
    return booth.say(s.turn ? 'helpRed' : 'helpBlue')
  }
  if (s.wentOut) {
    if (s.roquet && s.turn === 0 && s.exitBall === 1)
      return booth.say('clearance')
    return booth.say(s.exitBall ? 'blueOut' : 'redOut')
  }
  if (s.passed) {
    if (s.turn) return booth.say('blueHoop')
    return booth.say(mode && Math.random() < 0.4 ? 'envy' : 'redHoop')
  }
  if (s.roquet) return booth.say(s.turn ? 'blueHit' : 'redHit')
  if (s.post) return booth.say(s.turn ? 'bluePost' : 'redPost')
  if (!s.turn && s.travel < 0.72) return booth.say('redShort')
  if (distance(active(), goal()) < 1.5 && !s.turn) return booth.say('approach')
  if (s.turn && Math.random() < 0.72) booth.say('blueMiss')
}
function incident(s) {
  if (!automatic() || s.incident || s.winner !== null) return null
  if (s.roquet) return s.turn ? 'slaps' : 'scuffle'
  if (s.wentOut && !s.turn) return 'dispute'
  return null
}
function nextTurn() {
  if (online()) {
    restoreTurn()
    return
  }
  const key = incident(state)
  if (key) {
    state.incident = true
    showScene(key, passTurn)
    return
  }
  passTurn()
}
function passTurn() {
  // Every completed non-winning stroke passes play, including a hoop or roquet.
  if (mode) state.turn = 1 - state.turn
  resetShot()
}
function updateSpin(stroke) {
  state.stroke = stroke
  const x = 72 + stroke.x * 42,
    y = 72 - stroke.y * 42
  $('spinDot').setAttribute('transform', 'translate(' + x + ' ' + y + ')')
  $('spinLine').setAttribute('d', 'M72 72L' + x + ' ' + y)
  $('spinLabel').textContent = spinLabel(stroke)
}
function charge(event) {
  if (!ready() || !canEnter(active(), state.aim)) return
  audio.start()
  hold = drag = null
  swingPointer = event
    ? {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        right: innerWidth - event.clientX,
        bottom: innerHeight - event.clientY,
      }
    : null
  $('spin').hidden = false
  $('spin').classList.toggle('blue', state.turn === 1)
  updateSpin(center)
  state.phase = 'charge'
  state.phaseTime = 0
}
function release() {
  if (state?.phase !== 'charge' || cpu() || !playable()) return
  swingPointer = null
  $('spin').hidden = true
  state.power = Math.max(0.11, state.power)
  if (online()) {
    submitted = room.send('shot', {
      aim: state.aim,
      power: state.power,
      ...state.stroke,
    })
    if (!submitted) cancelInput()
    return
  }
  state.phase = 'hit'
  state.phaseTime = 0
}
function cancelInput() {
  hold = drag = swingPointer = null
  $('spin').hidden = true
  if (state?.phase === 'charge' && !cpu()) {
    state.phase = 'aim'
    state.stroke = center
    state.swing = 0.14
    state.power = 0
  }
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function cutaway(kind) {
  const s = state
  if (!view.liveCast || reduced.matches || !kind) return
  s.reaction = {
    kind,
    age: 0,
    duration: kind === 'win' ? 2.32 : kind === 'pump' ? 1.24 : 1.0,
  }
  const caption = $('reaction')
  caption.querySelector('strong').textContent =
    kind === 'win'
      ? mode
        ? winLabel(s.winner)
        : 'Peg hit!'
      : s.passed
        ? 'Hoop ' + active().next + ' cleared!'
        : s.roquet
          ? 'Ball contact!'
          : 'Off the post!'
  caption.querySelector('small').textContent =
    s.travel.toFixed(1) + ' m  ·  Tap to skip'
  audio.roll(0)
}
function exitReaction() {
  if (!state?.reaction || screen) return
  $('reaction').hidden = true
  if (state.winner !== null) finish(state.winner)
  else nextTurn()
}
$('reaction').addEventListener('click', exitReaction)
function animate(delta) {
  const s = state,
    b = active()
  s.time += delta
  s.phaseTime += delta
  if (s.reaction) {
    s.reaction.age += delta
    const waitForLine =
      s.winner !== null &&
      !automatic() &&
      booth.busy() &&
      s.time - s.winTime < 4.5
    if (
      !view.liveCast ||
      (s.reaction.age >= s.reaction.duration && !waitForLine)
    )
      exitReaction()
    return
  }
  if (s.phase === 'aim') {
    if (
      mode === 1 &&
      !cpu() &&
      s.phaseTime > 13 &&
      !s.heckled &&
      !s.taunted &&
      !booth.busy()
    ) {
      s.heckled = true
      booth.say('taunt', 1)
    }
    if (cpu()) {
      s.aim += wrap(s.bot.aim - s.aim) * (1 - Math.exp(-delta * 6))
      if (s.phaseTime > 1.65) {
        s.aim = s.bot.aim
        s.phase = 'charge'
        s.phaseTime = 0
      }
    } else if (hold && s.time - hold.start > 0.21) {
      s.aim += hold.dir * delta * clamp((s.time - hold.start) * 0.7, 0.27, 1.5)
    }
  } else if (s.phase === 'charge') {
    if (watching() || submitted) return
    // Widen the time available for a controlled release near the target.
    const extra = cpu() ? 0 : 0.19
    const period = 1.48 + extra
    const t = period - Math.abs(period - (s.phaseTime % (period * 2)))
    const start = 1.48 * s.lo,
      end = 1.48 * s.hi + extra
    const before = s.power
    s.power =
      t <= start
        ? t / 1.48
        : t >= end
          ? (t - extra) / 1.48
          : s.lo + ((s.hi - s.lo) * (t - start)) / (end - start)
    if (
      !cpu() &&
      s.power >= s.lo &&
      s.power <= s.hi &&
      (before < s.lo || before > s.hi)
    )
      audio.effect('zone')
    s.swing = 0.14 + s.power * 0.73
    if (cpu() && (s.power >= s.bot.power || s.phaseTime >= 1.48)) {
      s.power = s.bot.power
      s.phase = 'hit'
      s.phaseTime = 0
    }
  } else if (s.phase === 'hit') {
    if (s.phaseTime === delta) audio.effect('swing', s.power)
    // Accelerate through the bottom of the arc, with contact at swing zero.
    s.swing = downswing(s.power, s.phaseTime)
    if (s.phaseTime >= impactTime(s.power)) {
      strike(b, s.aim, s.power, s.stroke)
      if (!view.lite) s.record = recordStroke(s, balls)
      s.origin = { ...b }
      s.phase = 'roll'
      s.phaseTime = 0
      audio.effect('strike', s.power)
      updateStats()
    }
  } else if (s.phase === 'roll') {
    s.rollingTime += delta
    s.swing = followThrough(s.power, s.phaseTime, s.stroke)
    carry += delta
    while (carry >= dt) {
      carry -= dt
      const x = b.x,
        z = b.z
      const moving = step(arena, balls, hitEvent)
      s.travel += Math.hypot(x - b.x, z - b.z)
      if (!moving) {
        if (!s.stopped) {
          s.stopped = s.time
          if (!incident(s)) remark()
        }
        if (s.winner === null && !s.wentOut && s.time - s.stopped > 0.21) {
          cutaway(
            s.passed
              ? b.next % 2
                ? 'pump'
                : 'nod'
              : s.roquet
                ? 'nod'
                : s.post
                  ? 'post'
                  : null,
          )
          if (s.reaction) break
        }
        if (
          s.time - s.stopped > 0.94 &&
          s.time > s.until &&
          s.winner === null
        ) {
          s.stopped = 0
          nextTurn()
        }
        break
      }
    }
    carry %= dt
    audio.roll(Math.max(...balls.map((a) => Math.hypot(a.vx, a.vz))))
    // Leave the first beat to the crowd before the winner speaks.
    if (s.winLine && s.time - s.winTime >= 0.49) {
      booth.say(s.winLine)
      s.winLine = null
    }
    if (s.winner !== null && s.time - s.winTime > 0.96) {
      if (s.winner === s.turn) cutaway('win')
      if (
        !s.reaction &&
        s.time - s.winTime > (reduced.matches ? 1.45 : finaleDuration) &&
        (!booth.busy() || automatic() || s.time - s.winTime > 4.5)
      )
        finish(s.winner)
    }
  }
}
function shotTip(s, b, g) {
  const { guide, phase, power, plan } = s
  const swinging = phase === 'charge' || phase === 'hit'
  const status = online() && netTip()
  if (status) return status
  if (cpu()) return swinging ? 'CPU swinging…' : 'CPU lining up…'
  if (!guide.valid) return 'Aim back onto the lawn'
  if (swinging) {
    const { exits } = guide
    const meter =
      Math.round(100 * power) +
      '%  ·  ' +
      (power * power * MAX).toFixed(1) +
      ' m'
    if (!exits.length) return meter
    if (!mode) return 'Out of bounds · ' + meter
    const name = exits.length === 2 ? 'Both' : exits[0] ? 'Blue' : 'Red'
    return name + ' out · ' + meter
  }
  if (guide.tooFar) return 'Long shot · Move closer first'
  if (guide.blocked) return 'Post in the way · Adjust aim'
  if (guide.contact) return 'Use arrows to adjust the cut'
  if (b.out) return 'Play from the line · No penalty'
  if (inHoop(b, g)) return 'Roll fully through the hoop'
  if (plan !== g) return 'Side angle · Set up a better shot'
  if (distance(b, plan) > MAX) return 'Long shot · Move closer first'
  return s.locked
    ? 'On line! Release in the green zone'
    : 'Drag left or right to aim'
}

function frame(now) {
  if (!state || state.phase === 'end') return
  request = requestAnimationFrame(frame)
  if (screen || document.hidden) return
  if (online()) {
    const planning = state.phase === 'aim' || state.phase === 'charge'
    room.prepared(planning && !state.movie)
    if (planning && !submitted && playable()) room.preview(state)
  }
  const elapsed = clamp((now - last) / 1000, 0, 0.068)
  last = now
  // Present the first pose before starting the recording. In particular,
  // shader compilation on a cold GPU can outlast an entire opening line.
  if (state.movie && state.curtain > 0) {
    view.draw(state, elapsed)
    state.curtain--
    return
  }
  state.speech = booth.tick()
  if (state.movie) {
    if (!state.speech) leaveScene()
    else {
      if (
        ['clash', 'slap'].includes(state.movie.action) &&
        state.movie.age > 0.14 &&
        !state.movie.contact
      ) {
        state.movie.contact = true
        audio.effect('roquet', 1.3)
      }
      view.draw(state, elapsed)
    }
    return
  }
  if (view.lite && state.introTime < 2.12) skipIntro()
  if (state.introTime < 2.12) {
    state.introTime += elapsed
    $('playerName').style.opacity = clamp((1.68 - state.introTime) * 3, 0, 1)
    if (state.introTime >= 2.12) skipIntro()
  }
  animate(elapsed)
  if (state.movie || state.phase === 'end') return
  const b = active(),
    g = goal(),
    s = state
  s.locked = !!g && linedUp(b, g, s.aim)
  updateGuide(s, arena, balls)
  const p = view.draw(s, elapsed)
  const label = $('target'),
    roll = s.phase === 'roll' || s.phase === 'end',
    charging = s.phase === 'charge'
  audio.focusOn(charging || s.phase === 'hit' || roll ? 'stroke' : '')
  const guide = s.guide
  const other = balls[1 - s.turn]
  $('tactics').hidden = !mode || !ready()
  $('taunt').hidden = !mode || !ready() || !booth.enabled() || s.taunted
  $('speech').classList.toggle('rolling', roll)
  $('speech').classList.toggle('reacting', !!s.reaction)
  $('tactics').classList.toggle('duel', !!mode)
  $('opponent').disabled = !!other?.out || s.phase !== 'aim'
  label.hidden = !g || roll || (s.phaseTime < s.wait && s.phase === 'aim')
  if (g && !roll) {
    const d = distance(b, guide.target ? other : g)
    label.classList.toggle('cut', guide.target)
    if (guide.target) {
      label.style.removeProperty('left')
      label.style.removeProperty('top')
    } else {
      label.style.left =
        clamp(((p.x + 1) * innerWidth) / 2, 78, innerWidth - 78) + 'px'
      label.style.top =
        clamp(
          ((1 - p.y) * innerHeight) / 2,
          innerHeight < 520 && innerWidth > innerHeight
            ? 91
            : mode
              ? innerWidth < 375
                ? 174
                : 193
              : 157,
          innerHeight * 0.62,
        ) + 'px'
    }
    label.classList.toggle(
      'locked',
      guide.target ? !!guide.contact : guide.aligned,
    )
    label.textContent =
      (guide.target
        ? s.turn
          ? 'Red'
          : 'Blue'
        : g.peg
          ? 'Peg'
          : 'Hoop ' + (b.next + 1)) +
      ' · ' +
      d.toFixed(1) +
      ' m' +
      (guide.target
        ? guide.tooFar
          ? ' · Out of reach'
          : !guide.contact
            ? ' · No hit'
            : guide.impactCut
              ? ' · ' + guide.impactCut + '° cut'
              : ' · Full hit'
        : '')
    const { lo, hi } = s
    $('sweet').style.left = lo * 100 + '%'
    $('sweet').style.width = (hi - lo) * 100 + '%'
    $('fill').style.width = $('mark').style.left = s.power * 100 + '%'
    $('tip').textContent = shotTip(s, b, g)
  }
  encore(s.encore, s.time, s.reaction, reduced.matches)
  $('toast').classList.toggle('scored', s.toast === s.encore?.label)
  $('reaction').hidden = !s.reaction || s.phase === 'end'
  $('toast').textContent =
    !s.reaction &&
    s.until > s.time &&
    (!guide ||
      (!guide.target &&
        s.phase === 'aim' &&
        (cpu() ||
          innerWidth > innerHeight ||
          ((1 - p.y) * innerHeight) / 2 > 245)))
      ? s.toast
      : ''
  $('tip').classList.toggle('charging', charging || s.phase === 'hit')
  $('console').hidden = roll
  if (roll) {
    $('travel').textContent = s.travel.toFixed(1) + ' m'
    $('speed').textContent = Math.hypot(b.vx, b.vz).toFixed(1) + ' m/s'
  }
  $('telemetry').hidden = !roll || !!s.reaction
  swingButton.querySelector('span').textContent =
    online() && !playable()
      ? watching()
        ? player(state.turn) + ' turn'
        : submitted
          ? 'Sending…'
          : 'Waiting…'
      : cpu()
        ? 'CPU turn'
        : charging
          ? 'Release to hit'
          : mode === 2
            ? player(s.turn) + ' · Hold to swing'
            : 'Hold to swing'
  swingButton.classList.toggle('pressed', charging)
  swingButton.classList.toggle('local', mode === 2)
  for (const el of $('controls').children)
    el.disabled =
      cpu() || !playable() || roll || (el === swingButton && !guide?.valid)
}
function aimStep() {
  const base = precision ? 0.003 : 0.009
  // Limit each nudge to roughly a centimetre at the other ball.
  return state.guide?.target
    ? Math.min(base, 0.012 / distance(active(), balls[1 - state.turn]))
    : base
}
function arrow(dir) {
  if (!ready()) return
  hold = { dir, start: state.time }
  state.aim += dir * aimStep()
}
$('surface').addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || !ready()) return
  drag = { x: e.clientX, aim: state.aim }
  e.target.setPointerCapture(e.pointerId)
})
$('surface').addEventListener('pointermove', (e) => {
  if (!drag || !ready() || !e.isPrimary) return
  state.aim =
    drag.aim +
    ((e.clientX - drag.x) * (precision ? 0.69 : 1.13)) /
      Math.min(670, innerWidth)
})
$('controls').addEventListener('pointerdown', (e) => {
  if (!ready() || !e.isPrimary) return
  const el = e.target.closest('button')
  if (!el) return
  el.setPointerCapture(e.pointerId)
  if (el === swingButton) charge(e)
  else if (el.id === 'left' || el.id === 'right')
    arrow(el.id === 'left' ? -1 : 1)
})
function steer(e) {
  if (swingPointer?.id === e.pointerId)
    updateSpin(thumbSpin(swingPointer, e.clientX, e.clientY))
}
swingButton.addEventListener('pointermove', steer)
swingButton.addEventListener('lostpointercapture', (e) => {
  if (swingPointer?.id === e.pointerId) cancelInput()
})
window.addEventListener('pointerup', (e) => {
  if (e.isPrimary) hold = drag = null
  if (swingPointer?.id === e.pointerId) {
    steer(e)
    release()
  }
})
window.addEventListener('pointercancel', (e) => {
  if (
    swingPointer
      ? swingPointer.id === e.pointerId
      : e.isPrimary && state?.phase === 'aim'
  )
    cancelInput()
})
window.addEventListener('keydown', (e) => {
  if (screen === 'replay' && e.code === 'Escape') endReplay()
  if (screen || !state) return
  if (state.movie) {
    if (['Space', 'Enter', 'Escape'].includes(e.code)) {
      e.preventDefault()
      if (!e.repeat) leaveScene()
    }
    return
  }
  if (state.introTime < 2.12) skipIntro()
  const arrowKey = e.code.startsWith('Arrow')
  if (arrowKey || e.code === 'Space' || e.code === 'Escape') e.preventDefault()
  if (
    arrowKey &&
    !swingPointer &&
    state.phase === 'charge' &&
    !cpu() &&
    playable()
  ) {
    const { x, y } = state.stroke
    const dx = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0
    const dy = e.code === 'ArrowUp' ? 1 : e.code === 'ArrowDown' ? -1 : 0
    updateSpin(limitSpin(x + dx * 0.25, y + dy * 0.25))
    return
  }
  if (e.repeat) return
  if (state.reaction && (e.code === 'Space' || e.code === 'Enter')) {
    exitReaction()
    return
  }
  if (e.code === 'Space') charge()
  if (ready() && e.code === 'KeyT' && mode && booth.enabled())
    $('taunt').click()
  if (ready() && e.code === 'KeyB' && mode) $('opponent').click()
  if (ready() && e.code === 'KeyC') $('aim').click()
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight')
    arrow(e.code === 'ArrowLeft' ? -1 : 1)
  if (e.code === 'Escape') pause()
  if (e.code === 'KeyM') showMap()
})
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' && !swingPointer) release()
  if (e.code.startsWith('Arrow')) hold = null
})
window.addEventListener('blur', () => {
  if (!screen && state && !online()) pause()
  else if (online() && !submitted) cancelInput()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) endReplay()
  if (document.hidden && state && !screen) {
    if (online()) {
      if (!submitted) cancelInput()
      room.prepared(false)
    } else pause()
  }
})

let room,
  submitted = false,
  departed = false
const online = () => mode === 3 && !!room
const watching = () => online() && room.seat !== state.turn
const playable = () => !online() || (room.live && !watching() && !submitted)
const codeFromLink = () =>
  /^#join=([A-Z2-9]{6})$/i.exec(location.hash)?.[1].toUpperCase()
function stopOnline() {
  room?.stop()
  room = null
  submitted = departed = false
  if (codeFromLink())
    history.replaceState(null, '', location.pathname + location.search)
  precision = audio.read('precision', false) === true
  best = books[+precision].scores
}
function onlineMenu(tabs) {
  modal(
    'online',
    'Play online',
    tabs +
      '<p class="center">Play a friend or find a rival at Ivey Manor.</p>' +
      btn('Quick match', 'quick', 'play', true) +
      '<div class="netHost">' +
      btn('Host a private match', 'host') +
      '</div>' +
      '<div class="netJoin"><label for="code">Have a room code?</label><input id="code" autocapitalize="characters" maxlength="6" autocomplete="off" placeholder="ABC123" spellcheck="false"><button class="btn" data-action="join">Join</button></div><p class="netMessage" id="roomError" role="status"></p>',
  )
  const input = $('code')
  input.value = codeFromLink() || ''
  input.addEventListener(
    'input',
    () => (input.value = input.value.toUpperCase().replace(/[^A-Z2-9]/g, '')),
  )
  input.onkeydown = (e) => {
    if (e.key === 'Enter') popup.querySelector('[data-action=join]').click()
  }
  if (input.value) popup.querySelector('[data-action=join]').focus()
}
function enterRoom(options) {
  modal(
    'lobby',
    'Online match',
    '<p class="center" id="netState">Connecting to the lawn…</p>' +
      btn('Cancel', 'back'),
    true,
  )
  room = connect(options, networkEvent)
}
function lobby() {
  const { code, quick, course, precision } = room.match
  modal(
    'lobby',
    quick ? 'Finding a rival' : 'Your private room',
    '<p class="center">' +
      courses[course].name +
      ' · ' +
      (precision ? 'Precision' : 'Club') +
      '</p>' +
      '<div class="roomCode"><small>Room code</small><b id="roomCode">' +
      code +
      '</b></div>' +
      '<p class="center" id="netState">' +
      (quick
        ? 'Looking for another player…'
        : 'Share the link or code. You play Red.') +
      '</p>' +
      btn('Copy invite link', 'copy', 'play', true) +
      (navigator.share ? btn('Share invite', 'share') : '') +
      btn('Cancel', 'back'),
  )
}
function showRematch() {
  const button = popup.querySelector('[data-action=rematch]')
  if (!button || !room) return
  const me = room.again[room.seat]
  button.disabled = departed || room.match.forfeit || me || !room.connected
  button.querySelector('span').textContent =
    departed || room.match.forfeit
      ? 'Opponent left'
      : !room.connected
        ? 'Reconnecting…'
        : me
          ? 'Waiting for rival…'
          : room.again[1 - room.seat]
            ? 'Accept rematch'
            : 'Rematch'
}
function restoreTurn() {
  const m = room.match
  for (let i = 0; i < 2; i++)
    Object.assign(balls[i], structuredClone(m.balls[i]))
  state.turn = m.turn
  state.rev = m.rev
  submitted = false
  if (m.winner !== null) {
    state.winner = m.winner
    state.reaction = null
    updateStats()
    finish(m.winner)
  } else resetShot(true)
}
function networkEvent(m) {
  if (!room) return
  if (m.type === 'error') {
    room.stop(false)
    room = null
    if (state) menu()
    mode = 3
    menus()
    $('roomError').textContent = m.message
    return
  }
  if (m.type === 'left') {
    departed = true
    room.stop(false)
    showRematch()
    return
  }
  if (m.type === 'status' || m.type === 'offline') {
    if (!room.live && state?.phase === 'charge' && !submitted) cancelInput()
    if (m.type === 'offline' && $('netState'))
      $('netState').textContent = 'Reconnecting…'
    showRematch()
    return
  }
  if (m.type === 'state') {
    const match = m.match
    if (!m.paired) return lobby()
    if (codeFromLink())
      history.replaceState(null, '', location.pathname + location.search)
    if (match.forfeit) {
      departed = true
      room.stop(false)
    }
    if (!state) {
      mode = 3
      course = match.course
      precision = match.precision
      best = books[+precision].scores
      start()
      return
    }
    if (loading) return
    if (m.shot && match.rev === state.rev + 1) {
      submitted = false
      $('spin').hidden = true
      state.rev = match.rev
      Object.assign(state, {
        phase: 'hit',
        phaseTime: 0,
        aim: m.shot.aim,
        power: m.shot.power,
        stroke: { x: m.shot.x, y: m.shot.y },
      })
    } else if (match.rev !== state.rev) {
      cancelInput()
      endReplay()
      if (screen) close()
      if (state.phase === 'end' && match.winner === null) {
        state.record = null
        state.winner = null
        restoreTurn()
        last = performance.now()
        request = requestAnimationFrame(frame)
      } else restoreTurn()
    } else if (submitted) {
      submitted = false
      cancelInput()
    }
    return
  }
  if (!state) return
  if (m.type === 'retry') {
    submitted = false
    cancelInput()
    tell('Try that shot again')
    return
  }
  if (m.rev !== state.rev) return
  if (m.type === 'taunt') booth.onlineTaunt(m.seat, m.rev)
  if (
    m.type === 'preview' &&
    watching() &&
    ['aim', 'charge'].includes(state.phase)
  ) {
    state.aim = m.aim
    state.power = m.power
    state.phase = m.charging ? 'charge' : 'aim'
    state.swing = 0.14 + 0.73 * m.power
    $('spin').hidden = !m.charging
    $('spin').classList.toggle('blue', state.turn === 1)
    updateSpin({ x: m.x, y: m.y })
  }
}
function netTip() {
  if (submitted) return 'Sending shot…'
  if (!room.connected) return 'Reconnecting…'
  if (!room.online[1 - room.seat])
    return 'Rival disconnected · Waiting to resume'
  if (!room.live) return 'Waiting for rival…'
  if (watching())
    return (
      player(state.turn) +
      (state.phase === 'charge' ? ' is swinging…' : ' is aiming…')
    )
  return ''
}
if (codeFromLink()) {
  mode = 3
  menus()
} else if (remembered()) {
  mode = 3
  enterRoom(remembered())
}
