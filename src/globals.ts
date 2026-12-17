interface Globals {
  api: string
  socket: string
}

// VITE_SERVER_URL (optional, in .env) points a build at another server, e.g. the dev
// site https://telemed.doh12.com:8443. Unset, the LIVE address below is used, which is
// also what the Android app needs.
const serverUrl = import.meta.env.VITE_SERVER_URL?.replace(/\/+$/, '')

export const globals: Globals = {
  // Local dev — uncomment one pair as needed:
  // api: 'http://127.0.0.1:8000',
  // socket: 'http://127.0.0.1:3000',
  api: 'http://10.10.124.140:8000', // LOCAL TEST CED
  socket: 'http://10.10.124.140:3000', // ced local test

  // LIVE — same origin as the frontend; Laravel answers /api/*, socket.io is
  // reverse-proxied at /socket.io/ on the same host.
  // api: serverUrl || 'https://telemed.doh12.com',
  // socket: serverUrl || 'https://telemed.doh12.com',
}
