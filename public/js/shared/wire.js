// Compact messages sent many times a second, shared by browser and server for both Race and Arena modes.
import { ITEMS } from './items.js';
import { ARENA_WEAPONS } from './arena.js';

export const PROTOCOL = 4;
export const MAX_PLAYERS = 6;
export const BOT_CHOICES = ['none', 'easy', 'smart'];
export const SEND_MS = 50;

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const ITEM_KEYS = Object.keys(ITEMS);
const ARENA_ITEM_KEYS = Object.keys(ARENA_WEAPONS);
const KINDS = ['rocket', 'mine', 'oil', 'freeze', 'disc', 'fake', 'missile', 'cannon', 'scatter'];
const FLAGS = ['air', 'offroad', 'skidding', 'boost', 'burning', 'fall', 'launch', 'hot', 'star', 'frozen', 'drifting', 'tricking', 'drafting', 'refueling'];
const KART_LENGTH = 11;

export function packKart(k) {
  const on = [
    k.air, k.offroad, k.skidding, k.boost > 0, k.burning, k.fall > 0, k.launch > 0, k.burnout > 2.3,
    k.star > 0, k.frozen > 0, k.drifting !== 0, k.tricking > 0, k.drafting, k.refueling,
  ];
  const flags = on.reduce((sum, v, i) => sum + (v ? 1 << i : 0), 0);
  const yaw = Math.atan2(Math.sin(k.yaw), Math.cos(k.yaw));
  return [
    r2(k.x), r2(k.y), r2(k.z), r3(yaw), r2(k.vx), r2(k.vy), r2(k.vz), r2(k.steer),
    Math.round(Math.max(0, Math.min(100, k.fuel ?? 100))),
    k.driftTier ?? 0,
    flags,
  ];
}

export function unpackKart(a) {
  if (!Array.isArray(a) || a.length !== KART_LENGTH) return null;
  if (!a.every((v) => typeof v === 'number' && Math.abs(v) < 5000)) return null;
  const [x, y, z, yaw, vx, vy, vz, steer, fuel, driftTier, bits] = a;
  if (!Number.isInteger(bits) || bits < 0 || bits >= 1 << FLAGS.length) return null;
  const on = Object.fromEntries(FLAGS.map((f, i) => [f, Boolean(bits & (1 << i))]));
  return {
    x, y, z, yaw, vx, vy, vz,
    steer: Math.max(-1, Math.min(1, steer)),
    fuel: Math.max(0, Math.min(100, fuel)),
    driftTier: Math.max(0, Math.min(3, Math.round(driftTier))),
    on,
  };
}

export function packObject(o) {
  return [o.id, KINDS.indexOf(o.kind), o.owner, o.target ?? -1, r2(o.x), r2(o.y), r2(o.z), r3(o.yaw), r3(o.slope ?? 0), r3(o.bank ?? 0), r2(o.distance ?? 0), r2(o.lateral ?? 0), r2(o.age ?? 0)];
}

export function unpackObject([id, kind, owner, target, x, y, z, yaw, slope, bank, distance, lateral, age]) {
  return { id, kind: KINDS[kind], owner, target: target < 0 ? null : target, x, y, z, yaw, slope, bank, distance, lateral, age };
}

export function packRacer(r) {
  return [r.rank, r.laps.lap, ITEM_KEYS.indexOf(r.item), r.charges, r2(r.rolling), r2(r.shield), r.finished ? r2(r.time) : 0, r.hitsLanded, ITEM_KEYS.indexOf(r.spare), r.spareCharges];
}

export function applyRacer(r, [rank, lap, item, charges, rolling, shield, time, hits, spare = -1, spareCharges = 0]) {
  r.rank = rank;
  r.serverLap = lap;
  r.item = ITEM_KEYS[item] ?? null;
  r.charges = charges;
  r.spare = ITEM_KEYS[spare] ?? null;
  r.spareCharges = spareCharges;
  r.rolling = rolling;
  r.shield = shield;
  r.hitsLanded = hits;
  if (time > 0) {
    r.finished = true;
    r.time = time;
  }
}

export function packArenaRacer(r) {
  const lives = r.eliminated ? 0 : Number.isFinite(r.lives) ? r.lives : -1;
  return [
    r.rank, Math.round(r.hp), Math.round(r.shield), r2(r.respawn > 999 ? 999 : r.respawn),
    r.kills, r.deaths, r.damageDealt, ARENA_ITEM_KEYS.indexOf(r.item), r.charges, r2(r.rolling),
    ARENA_ITEM_KEYS.indexOf(r.spare), r.spareCharges, r2(r.score ?? 0), lives,
  ];
}

export function applyArenaRacer(r, [rank, hp, shield, respawn, kills, deaths, damageDealt, item, charges, rolling, spare = -1, spareCharges = 0, score = 0, lives = -1]) {
  r.rank = rank;
  r.hp = hp;
  r.shield = shield;
  r.respawn = respawn;
  r.kills = kills;
  r.deaths = deaths;
  r.damageDealt = damageDealt;
  r.item = ARENA_ITEM_KEYS[item] ?? null;
  r.charges = charges;
  r.rolling = rolling;
  r.spare = ARENA_ITEM_KEYS[spare] ?? null;
  r.spareCharges = spareCharges;
  r.score = score;
  r.lives = lives < 0 ? Infinity : lives;
  r.eliminated = lives === 0;
}

export const packBoxes = (boxes) => boxes.flatMap((b, i) => (b.wait > 0 ? [[i, r2(b.wait)]] : []));

export function applyBoxes(boxes, list) {
  for (const b of boxes) b.wait = 0;
  for (const [i, wait] of list) if (boxes[i]) boxes[i].wait = wait;
}
