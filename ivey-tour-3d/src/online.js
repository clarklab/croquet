// The shared URL contains only a room code. A seat is recovered using a
// per-tab secret, sent over the socket and never embedded in the URL.
const key = 'ivey-live-v1'
export function remembered() {
  try {
    return JSON.parse(sessionStorage.getItem(key))
  } catch {
    return null
  }
}
function remember(data) {
  try {
    if (data) sessionStorage.setItem(key, JSON.stringify(data))
    else sessionStorage.removeItem(key)
  } catch {}
}
export function invite(code) {
  const url = new URL(location.pathname, location.origin)
  url.hash = 'join=' + code
  return url.href
}
export function connect(options, receive) {
  const secret =
    options.secret ||
    Array.from(crypto.getRandomValues(new Uint8Array(24)), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('')
  let socket,
    retry,
    beat,
    last,
    closed = false,
    attempt = 0,
    code = options.code,
    accepted = false
  let lastPreview = '',
    sentAt = 0,
    ack
  const send = (m) => {
    if (socket?.readyState !== 1) return false
    socket.send(JSON.stringify(m))
    return true
  }
  const api = {
    seat: null,
    match: null,
    paired: false,
    connected: false,
    ready: [false, false],
    online: [false, false],
    again: [false, false],
    get live() {
      return (
        this.connected &&
        this.paired &&
        this.online.every(Boolean) &&
        this.ready.every(Boolean)
      )
    },
    send(type, data = {}) {
      return this.connected && send({ type, rev: this.match.rev, ...data })
    },
    prepared(value) {
      if (!this.connected || !this.paired || this.match.winner !== null) return
      if (ack !== value && this.send('ready', { value })) ack = value
    },
    preview(s) {
      if (performance.now() - sentAt < 75 || socket.bufferedAmount > 8192)
        return
      const data = {
        aim: s.aim,
        power: s.power,
        x: s.stroke.x,
        y: s.stroke.y,
        charging: s.phase === 'charge',
      }
      const id = JSON.stringify(data)
      if (id === lastPreview) return
      if (this.send('preview', data)) {
        lastPreview = id
        sentAt = performance.now()
      }
    },
    stop(leave = true) {
      closed = true
      clearInterval(beat)
      clearTimeout(retry)
      if (leave) send({ type: 'leave' })
      socket?.close()
      remember(null)
    },
  }
  function open() {
    if (closed) return
    const url = new URL('/api/croquet', location.origin)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = (socket = new WebSocket(url))
    last = Date.now()
    const lost = () => {
      if (ws !== socket || closed) return
      clearInterval(beat)
      socket = null
      ws.close()
      api.connected = false
      ack = undefined
      api.ready = [false, false]
      if (!accepted && attempt >= 2)
        return receive({
          type: 'error',
          message:
            'Cannot reach online play. Check your connection and try again.',
        })
      receive({ type: 'offline' })
      retry = setTimeout(open, Math.min(5000, 500 * 2 ** attempt++))
    }
    beat = setInterval(() => {
      if (Date.now() - last > 24000) lost()
      else send({ type: 'ping' })
    }, 8000)
    ws.onclose = lost
    ws.onopen = () =>
      socket === ws &&
      !closed &&
      send({
        type: 'enter',
        ...options,
        action: accepted ? 'resume' : options.action,
        code,
        secret,
      })
    ws.onmessage = (e) => {
      if (socket !== ws || closed) return
      last = Date.now()
      const m = JSON.parse(e.data)
      if (m.type === 'pong') return
      if (m.type === 'state') {
        accepted = api.connected = true
        attempt = 0
        api.seat = m.seat
        api.paired = m.paired
        api.match = m.match
        api.ready = [false, false]
        ack = undefined
        lastPreview = ''
        code = m.match.code
        remember({ action: 'resume', code, secret })
      } else if (m.type === 'status') {
        if (m.rev !== api.match?.rev) return
        api.online = m.online
        api.ready = m.ready
        api.again = m.again
        if (!api.live) lastPreview = ''
      }
      receive(m)
    }
  }
  open()
  return api
}
