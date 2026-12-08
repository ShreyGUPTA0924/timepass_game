// A whole race with no rendering: countdown, karts, bumps, drafting, items, fuel, weather, laps and finishing.
import { STEP, TUNING, createKart, stepBurnout, stepKart } from './kart.js';
import { createLaps, stepLaps } from './laps.js';
import { createBot, botInput } from './bots.js';
import { KARTS, applyKart } from './karts.js';
import { createBoxes, createFuelCans, hitRacer, stepItems, swapItems, useItem } from './items.js';
import { resolveWeather, weatherWind } from './weather.js';

export const COUNTDOWN = 3;
const KART_SIZE = 2.1;
const IDLE = { throttle: 0, brake: 0, steer: 0, handbrake: false, trick: false, use: false };

function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * drivers: [{ name, kart, human }] or [{ name, kart, level: 'easy' | 'smart' }], in grid order.
 */
export function createRace(track, { drivers, laps = 3, seed = Date.now(), items = true, fuel = true, weather = 'auto', authority = true }) {
  const random = randomFrom(seed);
  const resolvedWeather = resolveWeather(weather, track.id);
  const racers = drivers.map((d, i) => ({
    id: i,
    name: d.name,
    human: Boolean(d.human),
    remote: false,
    away: false,
    type: d.kart ?? 'comet',
    custom: d.custom ?? null,
    kart: createKart(track, -7 - i * 4.5, drivers.length > 1 ? (i % 2 ? 2.8 : -2.8) : 0),
    tuning: Object.create(TUNING),
    laps: createLaps(),
    bot: createBot(d.level ?? 'smart', i, random),
    rank: i + 1,
    progress: 0,
    item: null, charges: 0, spare: null, spareCharges: 0, rolling: 0, shield: 0,
    itemsUsed: 0, hitsLanded: 0, hitsTaken: 0,
    finished: false, time: null,
  }));
  return {
    track, random, racers, authority,
    weather: resolvedWeather,
    weatherChoice: weather,
    fuelEnabled: Boolean(fuel),
    totalLaps: laps,
    countdown: COUNTDOWN,
    time: 0,
    boxes: items ? createBoxes(track) : [],
    fuelCans: fuel && items ? createFuelCans(track) : [],
    objects: [],
    nextId: 1,
    events: [],
    over: false,
  };
}

/** inputs: racer id -> input for humans. Bots, and humans who have finished, drive themselves. */
export function stepRace(race, inputs, dt = STEP) {
  if (race.countdown > 0) {
    const before = Math.ceil(race.countdown);
    race.countdown = Math.max(0, race.countdown - dt);
    for (const racer of race.racers) {
      if (racer.remote) continue;
      const input = racer.human ? (inputs[racer.id] ?? IDLE) : { throttle: 1, handbrake: race.countdown < racer.bot.burnoutAt };
      const grid = racer.kart;
      stepBurnout(grid, { ...input, throttle: input.handbrake ? input.throttle : 0 }, true, dt);
      grid.steer += ((input.steer ?? 0) - grid.steer) * Math.min(1, TUNING.steerResponse * dt);
      grid.skidding = grid.burning;
    }
    const now = Math.ceil(race.countdown);
    if (race.countdown === 0) race.events.push({ type: 'go' });
    else if (now !== before) race.events.push({ type: 'count', number: now });
    return;
  }
  race.time += dt;

  stepDrafting(race, dt);

  for (const racer of race.racers) {
    if (racer.remote) {
      if (race.authority) {
        racer.kart.spin = Math.max(0, racer.kart.spin - dt);
        racer.kart.safe = Math.max(0, racer.kart.safe - dt);
        racer.kart.frozen = Math.max(0, racer.kart.frozen - dt);
        racer.kart.star = Math.max(0, racer.kart.star - dt);
      }
      continue;
    }
    const driven = racer.human && !racer.finished && !racer.away;
    const input = driven ? (inputs[racer.id] ?? IDLE) : botInput(race, racer, dt);
    if (driven) {
      applyKart(racer.tuning, racer.type, 1, race.weather);
    }
    racer.tuning.fuelEnabled = race.fuelEnabled ? 1 : 0;
    const wind = weatherWind(race.weather, race.time, racer.kart.road, KARTS[racer.type].weight);
    racer.tuning.crosswind = wind.crosswind;
    racer.tuning.headwind = wind.headwind;

    const prevFuel = racer.kart.fuel;
    stepKart(racer.kart, input, race.track, racer.tuning, dt);

    if (racer.kart.padHit) race.events.push({ type: 'pad', racer: racer.id });
    if (racer.kart.driftBoost) race.events.push({ type: 'driftBoost', racer: racer.id, tier: racer.kart.driftBoost, x: racer.kart.x, y: racer.kart.y, z: racer.kart.z });
    if (racer.kart.trickBoost) race.events.push({ type: 'trick', racer: racer.id, x: racer.kart.x, y: racer.kart.y, z: racer.kart.z });
    if (racer.kart.launched) race.events.push({ type: 'launch', racer: racer.id, strength: racer.kart.launched, x: racer.kart.x, y: racer.kart.y, z: racer.kart.z });
    if (racer.kart.rescued) race.events.push({ type: 'rescue', racer: racer.id });
    if (racer.kart.landed > 5) race.events.push({ type: 'land', racer: racer.id, strength: racer.kart.landed, x: racer.kart.x, y: racer.kart.y, z: racer.kart.z });
    if (racer.kart.fall > 0 && racer.kart.fall <= dt) race.events.push({ type: 'fall', racer: racer.id });
    if (prevFuel > 15 && racer.kart.fuel <= 15) race.events.push({ type: 'lowFuel', racer: racer.id });
    if (race.authority && input.swap && !racer.finished) swapItems(race, racer);
    if (race.authority && input.use && !racer.finished) useItem(race, racer);
  }
  bumpKarts(race);
  if (race.authority) stepItems(race, dt);

  for (const racer of race.racers) {
    if (racer.remote && !race.authority) continue;
    const { laps, kart } = racer;
    const event = stepLaps(laps, kart.road.distance, race.track.length, dt);
    racer.progress = progressOf(racer, race.track.length);
    if (!event) continue;
    race.events.push({ type: event, racer: racer.id });
    if (race.authority && !racer.finished && laps.lap > race.totalLaps) {
      racer.finished = true;
      racer.time = race.time;
      racer.item = racer.spare = null;
      racer.rolling = 0;
      race.events.push({ type: 'finish', racer: racer.id });
    }
  }
  if (!race.authority) return;
  rank(race);
  race.over = race.racers.every((r) => r.finished);
}

/** Slipstreaming: trailing closely behind a faster/equal kart builds draft & pays a boost. */
function stepDrafting(race, dt) {
  const L = race.track.length;
  for (const racer of race.racers) {
    const k = racer.kart;
    if (racer.remote || k.air || k.speed < 20 || k.fall > 0 || k.spin > 0) {
      k.drafting = false;
      k.draft = Math.max(0, k.draft - dt * 2);
      continue;
    }
    const inSlip = race.racers.some((other) => {
      if (other === racer || other.kart.fall > 0) return false;
      const gap = (other.kart.road.distance - k.road.distance + L) % L;
      return gap > 3.5 && gap < 22 && Math.abs(other.kart.road.lateral - k.road.lateral) < 2.2 && Math.abs(other.kart.y - k.y) < 2.5;
    });
    k.drafting = inSlip;
    if (inSlip) {
      k.draft += dt * 1.15;
      if (k.draft >= 1) {
        k.draft = 0;
        k.boost = Math.max(k.boost, 0.7);
        race.events.push({ type: 'draft', racer: racer.id, x: k.x, y: k.y, z: k.z });
      }
    } else {
      k.draft = Math.max(0, k.draft - dt * 1.4);
    }
  }
}

/** Total metres raced. Going backwards over the line counts as going back. */
function progressOf({ laps, kart }, length) {
  const sector = Math.floor((kart.road.distance / length) * 12);
  const behindTheLine = sector - laps.sector > 6 ? length : 0;
  return laps.lap * length + kart.road.distance - behindTheLine;
}

function rank(race) {
  const order = [...race.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.time - b.time;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.progress - a.progress;
  });
  order.forEach((r, i) => (r.rank = i + 1));
}

export const standings = (race) => [...race.racers].sort((a, b) => a.rank - b.rank);

function bumpKarts(race) {
  const { racers } = race;
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i].kart;
      const b = racers[j].kart;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d >= KART_SIZE || d < 1e-6 || Math.abs(a.y - b.y) > 2 || a.fall > 0 || b.fall > 0) continue;

      // Overdrive Star rams rivals on contact (on authoritative host/server).
      if (race.authority) {
        if (a.star > 0 && b.star <= 0) hitRacer(race, racers[j], 1.1, 'star', racers[i].id);
        if (b.star > 0 && a.star <= 0) hitRacer(race, racers[i], 1.1, 'star', racers[j].id);
      }

      const fixedA = racers[i].remote;
      const fixedB = racers[j].remote;
      const nx = dx / d;
      const nz = dz / d;
      const wa = KARTS[racers[i].type].weight;
      const wb = KARTS[racers[j].type].weight;
      const shareA = (2 * wb) / (wa + wb);
      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;

      // When both are remote (on the server), emit bump telemetry & impulses without overriding remote positions.
      if (fixedA && fixedB) {
        if (closing > 3 && race.authority) {
          race.events.push({ type: 'bump', a: racers[i].id, b: racers[j].id, strength: closing, nx, nz, x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2 });
        }
        continue;
      }

      const moveA = fixedA ? 0 : shareA;
      const moveB = fixedB ? 0 : 2 - shareA;
      const overlap = (KART_SIZE - d) / 2;
      a.x -= nx * overlap * moveA;
      a.z -= nz * overlap * moveA;
      b.x += nx * overlap * moveB;
      b.z += nz * overlap * moveB;
      if (closing <= 0) continue;
      const push = closing * 0.7;
      a.vx -= nx * push * moveA;
      a.vz -= nz * push * moveA;
      b.vx += nx * push * moveB;
      b.vz += nz * push * moveB;
      if (closing > 3) race.events.push({ type: 'bump', a: racers[i].id, b: racers[j].id, strength: closing, nx, nz, x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2 });
    }
  }
}
