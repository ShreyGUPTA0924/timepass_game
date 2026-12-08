// Entry point. Static files in /public are served by Cloudflare before this runs.
// This handles: POST /api/rooms (create a room) and GET /ws/:code (join a room).
export { RaceRoom } from './room.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_PATTERN = /^\/ws\/([A-Z0-9]{4})$/i;
const roomLimiter = new Map();

function allowCreate(ip) {
  const now = Date.now();
  const entry = roomLimiter.get(ip);
  if (!entry || now - entry.at > 60_000) {
    if (roomLimiter.size > 500) roomLimiter.clear();
    roomLimiter.set(ip, { at: now, count: 1 });
    return true;
  }
  return ++entry.count <= 20;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
      if (!allowCreate(ip)) {
        return Response.json({ error: 'Too many rooms created. Wait a moment.' }, { status: 429 });
      }
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = randomCode();
        if (await roomStub(env, code).create(code)) return Response.json({ code });
      }
      return Response.json({ error: 'Could not create a room. Try again.' }, { status: 503 });
    }

    const match = url.pathname.match(CODE_PATTERN);
    if (match) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected a WebSocket', { status: 426 });
      }
      return roomStub(env, match[1].toUpperCase()).fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
};

function roomStub(env, code) {
  return env.ROOMS.get(env.ROOMS.idFromName(code));
}

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}
