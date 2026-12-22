const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const express = require('express')
const socketIo = require('socket.io')
const cors = require('cors')

// Settings from signaling-server/.env (not committed), e.g.
//   REALTIME_SECRET=<the same value as the backend's REALTIME_SECRET>
//   PORT=3000
try {
  fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach(line => {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m && process.env[m[1]] === undefined)
      process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  })
}
catch {}

const REALTIME_SECRET = process.env.REALTIME_SECRET || ''
const PORT = Number(process.env.PORT) || 3000

const app = express()

app.use(cors())

const httpServer = http.createServer(app)

const io = socketIo(httpServer, {
  maxHttpBufferSize: 256 * 1024, // call setup messages are a few KB
  cors: {
    origin: 'https://telemed.doh12.com', // LIVE frontend origin
    // origin: '*', // local testing only
    methods: ['GET', 'POST'],
  },
})

// ---- Live notification signals ----
// The backend calls this after saving a notification; the user's open tabs then
// fetch their notifications from the API. Only a "check now" signal goes through
// here, never the notification itself. LIVE: only /socket.io/ is reverse-proxied,
// so this route is reachable from the backend on the same host only.
const sameSecret = given => {
  const a = Buffer.from(String(given || ''))
  const b = Buffer.from(REALTIME_SECRET)

  return REALTIME_SECRET !== '' && a.length === b.length && crypto.timingSafeEqual(a, b)
}

app.post('/internal/notify', express.json({ limit: '1kb' }), (req, res) => {
  if (!sameSecret(req.get('X-Realtime-Secret')))
    return res.sendStatus(403)
  const room = req.body?.room
  if (typeof room !== 'string' || !/^[a-f0-9]{64}$/.test(room))
    return res.sendStatus(422)
  io.to(`notify:${room}`).emit('notifications')
  res.sendStatus(204)
})

// ---- Video call rooms ----
// The API gives each participant of a teleconsult a signed pass to its room
// (GET /api/teleconsultation/{id}/call-access, CallAccessService.php). Checking the
// signature here is what keeps strangers out of a call: the consult number alone is
// easy to guess. Returns the room name, or null.
const callRoom = token => {
  const [payload, signature] = String(token || '').split('.')
  if (!REALTIME_SECRET || !payload || !signature)
    return null

  const expected = Buffer.from(crypto.createHmac('sha256', REALTIME_SECRET).update(`call:${payload}`).digest('hex'))
  const given = Buffer.from(signature)
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected))
    return null

  const [consultId, , expires] = Buffer.from(payload, 'base64url').toString().split('.')

  return /^\d+$/.test(consultId) && Number(expires) > Date.now() / 1000 ? `call:${consultId}` : null
}

io.on('connection', socket => {
  console.log('Client connected:', socket.id)

  // Every handler gets an object, and a bad message is logged instead of stopping the
  // server (which would drop everyone's calls)
  const on = (event, handler) => socket.on(event, (payload, ...rest) => {
    try {
      handler(payload !== null && typeof payload === 'object' ? payload : {}, ...rest)
    }
    catch (error) {
      console.error(`${event} failed:`, error.message)
    }
  })

  // A logged-in tab listens on its private room (from GET /api/notifications)
  socket.on('watch-notifications', channel => {
    if (typeof channel === 'string' && /^[a-f0-9]{64}$/.test(channel))
      socket.join(`notify:${channel}`)
  })

  // The one call this socket was let into. Messages go there and nowhere else,
  // whatever room the client names.
  let currentRoom = null
  const relay = (event, ...args) => {
    if (currentRoom)
      socket.to(currentRoom).emit(event, ...args)
  }

  // { token } -> reply({ ok })
  on('join', ({ token }, reply) => {
    const room = callRoom(token)
    if (room && room !== currentRoom) {
      if (currentRoom)
        socket.leave(currentRoom)
      currentRoom = room
      socket.join(room)
    }
    console.log(`${socket.id} ${room ? `joined ${room}` : 'was refused: no valid call pass'}`)
    if (typeof reply === 'function')
      reply({ ok: !!room })
  })

  on('offer', ({ offer }) => relay('offer', offer))
  on('answer', ({ answer }) => relay('answer', answer))
  on('ice-candidate', ({ candidate }) => relay('ice-candidate', candidate))

  // ---- Teleconsultation form collaboration ----
  // Relayed to the rest of the room only. The sender is the one that talks to the
  // API; these events just tell the other side when to look again.

  // Someone entered or left edit mode on a form. { form, by, editing }
  on('form-editing', ({ form, by, editing }) => relay('form-editing', { form, by, editing, id: socket.id }))

  // Someone saved a form — the other side refetches it. { form, by }
  on('form-saved', ({ form, by }) => relay('form-saved', { form, by }))

  // The host says whether they are recording, so the other side can show a notice.
  on('recording-state', ({ recording }) => relay('recording-state', { recording: !!recording }))

  // Someone clicked End — end it on the other side too, instead of leaving them
  // looking at a frozen video until they notice.
  on('end-call', () => relay('call-ended'))

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id)

    // Drop the "is editing" banner this socket was responsible for, otherwise it
    // sticks on the other screen for the rest of the consultation.
    relay('form-editing', { editing: false, id: socket.id })
    relay('user-disconnected', socket.id)
  })
})

// LIVE: bound to loopback only — the web server reverse-proxies /socket.io/
// (and its WebSocket upgrade) to this port. Do not expose 3000 publicly.
httpServer.listen(PORT, '127.0.0.1', () => {
  console.log(`Socket.IO server running on port ${PORT}`)
})

// httpServer.listen(PORT, '0.0.0.0', () => { // local testing - reachable from phone too
//   console.log(`Socket.IO server running on port ${PORT}`)
// })
