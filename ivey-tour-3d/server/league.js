import { randomInt, createHash } from 'node:crypto'
import { input, play, round } from './match.js'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const newCode = () =>
  Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
const send = (s, msg) => {
  if (s?.readyState === 1) s.send(JSON.stringify(msg))
}
const all = (r, msg) => r.sockets.forEach((s) => send(s, msg))
const joined = (r) => r.data.keys.length === 2
const live = (r) =>
  joined(r) &&
  r.ready.every(Boolean) &&
  r.sockets.every((s) => s?.readyState === 1)
const version = (r, m) => m.rev === r.data.rev
const refuse = (s, message) => {
  send(s, { type: 'error', message })
  s.close(4000, 'Match unavailable')
}
const minutes = (n) => n * 60_000

// One instance owns the live connections. Only durable transitions touch
// Blobs. Each room has a separate write queue and optimistic storage lock.
export function league(store) {
  const rooms = new Map(),
    locks = new Map()
  function queue(code, fn) {
    const task = (locks.get(code) ?? Promise.resolve()).then(fn)
    const safe = task.catch(() => {})
    locks.set(code, safe)
    safe.then(() => {
      if (locks.get(code) === safe) locks.delete(code)
    })
    return task
  }
  function cache(data, etag) {
    const r = {
      data,
      etag,
      sockets: [null, null],
      ready: [false, false],
      again: [false, false],
      away: [0, 0],
      last: Date.now(),
    }
    rooms.set(data.code, r)
    return r
  }
  async function save(r, data) {
    const result = await store.setJSON(
      data.code,
      { ...data, updated: Date.now() },
      r.etag ? { onlyIfMatch: r.etag } : { onlyIfNew: true },
    )
    if (!result.modified) {
      rooms.delete(data.code)
      for (const s of r.sockets) s?.close(1012, 'Refresh')
      throw new Error('Room version changed')
    }
    r.etag = result.etag
    r.data = data
    r.last = Date.now()
  }
  function status(r) {
    all(r, {
      type: 'status',
      rev: r.data.rev,
      online: r.sockets.map(Boolean),
      ready: r.ready,
      again: r.again,
    })
  }
  function sync(r, shot) {
    const { keys, updated, ...match } = r.data
    r.sockets.forEach((s, seat) =>
      send(s, { type: 'state', seat, paired: joined(r), match, shot }),
    )
    status(r)
  }
  function disconnect(r, seat, s) {
    if (r.sockets[seat] !== s) return
    r.sockets[seat] = null
    r.ready[seat] = false
    r.away[seat] = Date.now()
    if (!r.closed) r.last = Date.now()
    status(r)
  }
  async function leave(r, seat) {
    const d = r.data
    if (joined(r) && d.winner === null) {
      await save(r, { ...d, rev: d.rev + 1, winner: 1 - seat, forfeit: true })
      sync(r)
    }
    r.sockets[seat]?.close(1000, 'Left')
    if (!joined(r) || d.winner !== null) {
      for (const s of r.sockets)
        if (s && s !== r.sockets[seat]) send(s, { type: 'left' })
    }
    r.closed = true
    if (!joined(r) || d.winner !== null) {
      await store.delete(d.code)
      rooms.delete(d.code)
    }
  }
  // Keep closed games briefly so a disconnected winner can reclaim the result.
  const clock = setInterval(() => {
    const now = Date.now()
    for (const [code, r] of rooms) {
      if (locks.has(code)) continue
      const idle = now - r.last
      const vacant = r.sockets.every((s) => !s)
      if ((vacant && idle > minutes(3)) || idle > minutes(12)) {
        rooms.delete(code)
        for (const s of r.sockets)
          if (s) {
            if (r.data.winner !== null) send(s, { type: 'left' })
            else refuse(s, 'This room expired. Start another round.')
          }
        store.delete(code).catch(() => {})
      } else if (joined(r) && !r.closed && r.data.winner === null && !vacant) {
        const missing = r.away.findIndex((t) => t && now - t > minutes(2))
        if (missing >= 0) queue(code, () => leave(r, missing)).catch(() => {})
      }
    }
  }, 10000)
  clock.unref?.()
  async function connect(s, m, key, code, create) {
    if (s.readyState !== 1) return
    let r = rooms.get(code)
    if (create) {
      if (r || rooms.size >= 150)
        return refuse(s, 'No free rooms. Try again shortly.')
      const data = {
        code,
        quick: m.action === 'quick',
        keys: [key],
        rev: 0,
        ...round(m.course, m.precision),
      }
      r = cache(data)
      try {
        await save(r, data)
      } catch (e) {
        rooms.delete(code)
        throw e
      }
    } else if (!r) {
      const found = await store.getWithMetadata(code, { type: 'json' })
      if (found?.data?.updated > Date.now() - minutes(12)) {
        r = cache(found.data, found.etag)
        r.away.fill(Date.now())
      }
    }
    if (!r)
      return refuse(s, 'Room not found. Check the code or host a new round.')
    let seat = r.data.keys.indexOf(key)
    if (seat < 0) {
      if (m.action === 'resume') return refuse(s, 'This seat has expired.')
      if (joined(r) || r.closed)
        return refuse(s, 'That match already has two players.')
      if (!r.sockets[0])
        return refuse(s, 'The host is offline. Try again in a moment.')
      seat = 1
      await save(r, { ...r.data, keys: [...r.data.keys, key] })
    }
    const old = r.sockets[seat]
    r.sockets[seat] = s
    r.ready[seat] = false
    r.away[seat] = 0
    s.room = r
    s.seat = seat
    if (old) refuse(old, 'This seat was reopened in another window.')
    if (s.readyState !== 1) disconnect(r, seat, s)
    sync(r)
  }
  async function command(s, m) {
    const r = s.room,
      seat = s.seat
    if (!r) {
      if (
        s.opening ||
        m.type !== 'enter' ||
        !['host', 'quick', 'join', 'resume'].includes(m.action) ||
        typeof m.secret !== 'string' ||
        !/^[a-f0-9]{48}$/.test(m.secret)
      )
        return refuse(s, 'Invalid room request.')
      s.opening = true
      const key = createHash('sha256').update(m.secret).digest('hex')
      const create = m.action === 'host' || m.action === 'quick'
      if (
        !create &&
        (typeof m.code !== 'string' || !/^[A-Z2-9]{6}$/.test(m.code))
      )
        return refuse(s, 'Enter the six-character room code.')
      clearTimeout(s.timer)
      const enter = () => {
        if (m.action === 'quick') {
          m.course = 0
          m.precision = false
        }
        const open =
          m.action === 'quick' &&
          [...rooms.values()].find(
            (r) =>
              r.data.quick &&
              !joined(r) &&
              r.sockets[0] &&
              !r.closed &&
              r.data.keys[0] !== key,
          )
        const code = open ? open.data.code : create ? newCode() : m.code
        return queue(code, () => connect(s, m, key, code, create && !open))
      }
      return m.action === 'quick' ? queue('quick', enter) : enter()
    }
    if (r.sockets[seat] !== s) return
    if (m.type === 'preview') {
      if (
        !live(r) ||
        !version(r, m) ||
        r.data.turn !== seat ||
        r.data.winner !== null
      )
        return
      const shot = input(m)
      if (shot && r.sockets[1 - seat].bufferedAmount < 64000)
        send(r.sockets[1 - seat], { type: 'preview', rev: m.rev, ...shot })
      return
    }
    return queue(r.data.code, async () => {
      if (r.sockets[seat] !== s || rooms.get(r.data.code) !== r) return
      const d = r.data
      if (m.type === 'leave') return leave(r, seat)
      if (!version(r, m)) return
      if (m.type === 'ready') {
        r.ready[seat] = m.value === true
        status(r)
      } else if (m.type === 'shot') {
        const next = live(r) && play(d, seat, m)
        if (!next) return send(s, { type: 'retry' })
        await save(r, next)
        r.ready.fill(false)
        r.taunted = false
        sync(r, input(m))
      } else if (m.type === 'rematch' && d.winner !== null && !r.closed) {
        r.again[seat] = true
        if (r.again.every(Boolean)) {
          await save(r, {
            ...d,
            rev: d.rev + 1,
            ...round(d.course, d.precision, 1 - d.first),
          })
          r.again.fill(false)
          r.ready.fill(false)
          r.taunted = false
          sync(r)
        } else status(r)
      } else if (
        m.type === 'taunt' &&
        live(r) &&
        d.winner === null &&
        d.turn === seat &&
        !r.taunted
      ) {
        r.taunted = true
        all(r, { type: 'taunt', seat, rev: d.rev })
      }
    })
  }
  return (s) => {
    s.timer = setTimeout(() => s.close(4000, 'No room selected'), 12000)
    let count = 0,
      since = Date.now()
    s.addEventListener('message', ({ data }) => {
      if (typeof data !== 'string' || data.length > 1024) return s.close(1009)
      if (Date.now() - since > 1000) {
        since = Date.now()
        count = 0
      }
      if (++count > 48) return s.close(1008)
      let m
      try {
        m = JSON.parse(data)
      } catch {
        return s.close(1007)
      }
      if (!m || typeof m !== 'object') return s.close(1007)
      if (m.type === 'ping') return send(s, { type: 'pong' })
      command(s, m).catch((err) => {
        console.error('Match update failed', err.name, err.status)
        if (s.room) s.close(1012, 'Recovering room')
        else refuse(s, 'Could not open the room. Please retry.')
      })
    })
    s.addEventListener('close', () => {
      clearTimeout(s.timer)
      if (s.room) disconnect(s.room, s.seat, s)
    })
  }
}
