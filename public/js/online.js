// The browser's side of an online room: joining, the lobby, spectators, and swapping race reports.
import { connectToRoom } from './net.js';
import { createClock, createTrackedKart } from './smoothing.js';
import { PROTOCOL, SEND_MS, applyBoxes, applyRacer, packKart, unpackKart, unpackObject } from './shared/wire.js';
import { locate } from './shared/kart.js';
import { poseAt } from './shared/track.js';

const ROCKET_SPEED = 78;
const FREEZE_SPEED = 86;

export async function createRoom() {
  const response = await fetch('/api/rooms', { method: 'POST' });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'Could not create a room. Try again.');
  }
  return (await response.json()).code;
}

const seatKey = (code) => `karthero-seat-${code}`;
const remembered = (code) => {
  try {
    return sessionStorage.getItem(seatKey(code));
  } catch {
    return null;
  }
};
const remember = (code, token) => {
  try {
    if (token) sessionStorage.setItem(seatKey(code), token);
    else sessionStorage.removeItem(seatKey(code));
  } catch {
    // Ignore storage error.
  }
};

export function joinRoom(code, choices, hooks) {
  let you = null;
  let race = null;
  let mine = null;
  let karts = [];
  let serverClock = createClock();
  let goAt = null;
  let sendIn = 0;
  let lastSnapshot = 0;
  let reopenedAt = 0;
  let done = false;
  let finished = false;

  const conn = connectToRoom(code, {
    onStatus: (s) => !done && hooks.onStatus(s),
    onOpen: () => conn.send({ t: 'join', v: PROTOCOL, token: remembered(code), ...choices() }),
    onMessage(msg) {
      switch (msg.t) {
        case 'welcome':
          you = msg.you;
          remember(code, msg.token);
          break;
        case 'lobby':
          hooks.onLobby({ ...msg, you });
          break;
        case 'emote':
          hooks.onEmote?.(msg);
          break;
        case 'race':
          serverClock = createClock();
          goAt = null;
          lastSnapshot = 0;
          finished = false;
          hooks.onRace(msg);
          break;
        case 's':
          onSnapshot(msg);
          break;
        case 'sync':
          if (race && mine) onSync(msg);
          break;
        case 'results':
          finished = true;
          hooks.onResults(msg.rows);
          break;
        case 'fatal':
          done = true;
          remember(code, null);
          conn.close();
          hooks.onFatal(msg.text);
          break;
      }
    },
  });

  function onSnapshot(s) {
    const now = performance.now();
    serverClock.heard(s.n, now);
    lastSnapshot = now;
    goAt = s.c > 0 ? s.n + s.c * 1000 : goAt ?? s.n;
    if (!race) return;
    s.k.forEach(([from, time, ...packed], i) => {
      if (race.racers[i] !== mine) karts[i].add(from, time, packed, now);
    });
    s.r.forEach((r, i) => applyRacer(race.racers[i], r));
    race.objects = s.o.map(unpackObject);
    applyBoxes(race.boxes, s.b);
    if (s.f && race.fuelCans) applyBoxes(race.fuelCans, s.f);
    if (s.e) hooks.onEvents(s.e);
  }

  function onSync(msg) {
    const k = unpackKart(msg.k);
    if (!k) return;
    const { on, ...state } = k;
    Object.assign(mine.kart, state, {
      air: false, fall: 0, spin: 0, boost: 0, burnout: 0, burning: false,
      drifting: 0, driftTime: 0, driftTier: 0, star: on.star ? 1 : 0, frozen: on.frozen ? 1 : 0,
    });
    mine.kart.road = locate(race.track, k.x, k.z, -1);
    mine.kart.y = mine.kart.road.y;
    mine.kart.speed = k.vx * Math.sin(k.yaw) + k.vz * Math.cos(k.yaw);
    Object.assign(mine.laps, { lap: msg.lap, sector: msg.sector });
    race.countdown = 0;
    race.time = msg.time;
    hooks.onSync();
  }

  return {
    code,
    get you() {
      return you;
    },
    send: (msg) => conn.send(msg),
    attach(nextRace, nextMine) {
      race = nextRace;
      mine = nextMine;
      karts = race.racers.map(() => createTrackedKart());
      sendIn = 0;
    },
    detach() {
      race = mine = null;
    },
    countdown() {
      const now = serverClock.now(performance.now());
      return goAt === null || now === null ? null : Math.max(0, (goAt - now) / 1000);
    },
    silentFor: () => (lastSnapshot ? performance.now() - lastSnapshot : 0),
    frame(dt) {
      if (!race) return;
      const now = performance.now();
      if (!finished && lastSnapshot && now - Math.max(lastSnapshot, reopenedAt) > 4000) {
        reopenedAt = now;
        conn.reopen();
      }
      race.racers.forEach((r, i) => {
        if (r !== mine) karts[i].apply(r.kart, race.track, now, dt);
      });
      for (const o of race.objects) {
        o.age += dt;
        if (o.kind === 'rocket' || o.kind === 'freeze') {
          const speed = o.kind === 'freeze' ? FREEZE_SPEED : ROCKET_SPEED;
          o.distance = (o.distance + speed * dt) % race.track.length;
          const p = poseAt(race.track, o.distance, o.lateral ?? 0);
          Object.assign(o, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, slope: p.slope });
        } else if (o.kind === 'disc') {
          o.x += Math.sin(o.yaw) * 72 * dt;
          o.z += Math.cos(o.yaw) * 72 * dt;
        }
      }
      sendIn -= dt * 1000;
      if (mine && sendIn <= 0) {
        sendIn = Math.max(0, sendIn + SEND_MS);
        conn.send({ t: 'k', c: Math.round(now * 10) / 10, k: packKart(mine.kart) });
      }
    },
    leave() {
      done = true;
      remember(code, null);
      conn.send({ t: 'leave' });
      conn.close();
    },
  };
}
