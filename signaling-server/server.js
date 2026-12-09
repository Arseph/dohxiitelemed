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
  cors: {
    // origin: 'https://telemed.doh12.com', // LIVE frontend origin
    origin: '*', // local testing only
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

io.on('connection', socket => {
  console.log('Client connected:', socket.id)

  // A logged-in tab listens on its private room (from GET /api/notifications)
  socket.on('watch-notifications', channel => {
    if (typeof channel === 'string' && /^[a-f0-9]{64}$/.test(channel))
      socket.join(`notify:${channel}`)
  })

  let currentRoom = null // ✅ track room per socket

  socket.on('join', roomId => {
    // socket.join(roomId) // ❌ didn't save roomId for disconnect
    currentRoom = roomId // ✅ save it
    socket.join(roomId)
    console.log(`${socket.id} joined room: ${roomId}`)
  })

  socket.on('offer', ({ roomId, offer }) => {
    socket.to(roomId).emit('offer', offer)
  })

  socket.on('answer', ({ roomId, answer }) => {
    socket.to(roomId).emit('answer', answer)
  })

  socket.on('ice-candidate', ({ roomId, candidate }) => {
    socket.to(roomId).emit('ice-candidate', candidate)
  })

  // ---- Teleconsultation form collaboration ----
  // Relayed to the rest of the room only. The sender is the one that talks to the
  // API; these events just tell the other side when to look again.

  // Someone entered or left edit mode on a form. { form, by, editing }
  socket.on('form-editing', ({ roomId, form, by, editing }) => {
    socket.to(roomId).emit('form-editing', { form, by, editing, id: socket.id })
  })

  // Someone saved a form — the other side refetches it. { form, by }
  socket.on('form-saved', ({ roomId, form, by }) => {
    socket.to(roomId).emit('form-saved', { form, by })
  })

  // The host says whether they are recording, so the other side can show a notice.
  socket.on('recording-state', ({ roomId, recording }) => {
    socket.to(roomId).emit('recording-state', { recording: !!recording })
  })

  // Someone clicked End — end it on the other side too, instead of leaving them
  // looking at a frozen video until they notice.
  socket.on('end-call', ({ roomId }) => {
    socket.to(roomId).emit('call-ended')
  })

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id)

    // Drop the "is editing" banner this socket was responsible for, otherwise it
    // sticks on the other screen for the rest of the consultation.
    if (currentRoom)
      socket.to(currentRoom).emit('form-editing', { editing: false, id: socket.id })

    // socket.to(roomId).emit("user-disconnected", socket.id) // ❌ roomId not in scope here
    if (currentRoom)
      socket.to(currentRoom).emit('user-disconnected', socket.id) // ✅ now in scope
  })
})

// LIVE: bound to loopback only — the web server reverse-proxies /socket.io/
// (and its WebSocket upgrade) to this port. Do not expose 3000 publicly.
// httpServer.listen(PORT, '127.0.0.1', () => {
//   console.log(`Socket.IO server running on port ${PORT}`)
// })

httpServer.listen(PORT, '0.0.0.0', () => { // local testing - reachable from phone too
  console.log(`Socket.IO server running on port ${PORT}`)
})
