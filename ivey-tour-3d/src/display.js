import { $ } from './ui.js'
import { lawnView } from './lawn.js'

const world = $('world')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let render,
  title,
  round,
  pendingTitle,
  animation,
  failed = false

function showPortrait() {
  const portrait = $('portrait')
  portrait.hidden = false
  if (failed && !motion.matches && !portrait.src.endsWith('/idle.webp')) {
    portrait.src = import.meta.env.BASE_URL + 'idle.webp'
  }
}

// One GL context for the menu and match. Keep a separate 2D canvas because a
// lost WebGL canvas can't be switched to a different context type.
function useLite() {
  failed = true
  world.hidden = true
  hideTitle()
  if (round) round.fallback()
  else showPortrait()
}
world.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  useLite()
})
async function graphics() {
  const views = await import('./view.js')
  render ??= views.renderer(world)
  render.debug.onShaderError = () => {
    throw new Error('Shader compilation failed')
  }
  return views
}

// Check actual framebuffer samples on startup. The HTML controls continue
// working even when a driver silently returns a blank WebGL image.
function checkFrame() {
  const gl = render.getContext()
  if (gl.isContextLost()) throw new Error('WebGL context lost')
  const rgba = new Uint8Array(4)
  for (const y of [0.35, 0.65]) {
    gl.readPixels(
      Math.floor(world.width / 2),
      Math.floor(world.height * y),
      1,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      rgba,
    )
    if (
      rgba[3] &&
      Math.max(...rgba.slice(0, 3)) - Math.min(...rgba.slice(0, 3)) > 4
    )
      return
  }
  throw new Error('Blank WebGL frame')
}

export function showTitle(champion) {
  $('club').hidden = false
  world.classList.add('hero')
  world.hidden = true
  showPortrait()
  if (failed) return
  const token = { last: -Infinity }
  pendingTitle = token
  function tick(now) {
    if (!title) return
    if (!motion.matches) animation = requestAnimationFrame(tick)
    if (
      now - token.last < 33 ||
      (token.last > 0 && (document.hidden || $('popup').open))
    )
      return
    token.last = now
    try {
      title.draw(motion.matches ? 0 : now / 1000)
      if (!$('portrait').hidden) {
        checkFrame()
        $('portrait').hidden = true
      }
    } catch (error) {
      console.warn(error)
      useLite()
    }
  }
  graphics()
    .then(async (views) => {
      if (pendingTitle !== token || failed) return
      const model = await views.titleView(render, champion)
      if (pendingTitle !== token || failed) return model.dispose()
      title = model
      world.hidden = false
      title.resize()
      tick(performance.now())
    })
    .catch((error) => {
      if (pendingTitle !== token) return
      console.warn(error)
      useLite()
    })
}

function hideTitle() {
  pendingTitle = null
  cancelAnimationFrame(animation)
  title?.dispose()
  title = null
}

export async function showRound(field, balls, champion) {
  hideTitle()
  let view,
    checkedTurn,
    lite = false
  if (!failed) {
    try {
      const views = await graphics()
      if (!failed) view = await views.matchView(render, field, balls, champion)
    } catch (error) {
      console.warn(error)
      useLite()
    }
  }
  $('club').hidden = true
  world.classList.remove('hero')
  world.hidden = failed
  round = {
    get lite() {
      return lite
    },
    get liveCast() {
      return !lite || view.liveCast
    },
    fallback() {
      if (lite) return
      view?.dispose()
      $('lite').hidden = false
      view = lawnView($('lite'), field, balls, champion)
      lite = true
      world.hidden = true
    },
    draw(state, elapsed) {
      if (!lite) {
        try {
          const target = view.draw(state, elapsed)
          // Check once per stroke and on resume, avoiding readback during motion.
          const turn = balls.reduce((count, ball) => count + ball.shots, 0)
          if (
            checkedTurn !== turn &&
            state.introTime >= 2.12 &&
            state.phase === 'aim'
          ) {
            checkFrame()
            checkedTurn = turn
          }
          return target
        } catch (error) {
          console.warn(error)
          useLite()
        }
      }
      return view.draw(state, elapsed)
    },
    burst(ball, time) {
      view.burst(ball, time)
    },
    resize() {
      checkedTurn = undefined
      view.resize()
    },
    dispose() {
      view.dispose()
      round = null
      $('lite').hidden = true
      world.hidden = true
    },
  }
  if (failed) {
    round.fallback()
    await view.ready
  }
  return round
}

function resize() {
  if (document.hidden) return
  round?.resize()
  if (title) {
    try {
      title.resize()
      title.draw(motion.matches ? 0 : performance.now() / 1000)
    } catch (error) {
      console.warn(error)
      useLite()
    }
  }
}
window.addEventListener('resize', resize)
document.addEventListener('visibilitychange', resize)
