// Battle Arena simulation: circular arena physics, obstacle collisions, ramming spears, weapons & KO deathmatch.
import { arenaFloorAt } from './arenas.js';
import { ARENA_KARTS } from './arenaKarts.js';
import { STEP, TUNING } from './kart.js';
import { resolveWeather, weatherWind } from './weather.js';

export const ARENA_TIME = 120; // 2-minute battle
export const ARENA_KO_LIMIT = 8;
export const ARENA_RULES = {
  deathmatch: { name: 'KO Brawl', blurb: 'First to 8 KOs or highest KOs when time expires' },
  crown: { name: 'Crown Hunt', target: 45, blurb: 'Hold the golden crown to score points; hits knock it loose' },
  elimination: { name: 'Last Standing', lives: 2, blurb: '2 lives & a shrinking hazard ring — last rig standing wins' },
};
export const ARENA_WEAPONS = {
  missile: { name: 'Homing Missiles', charges: 2 },
  cannon: { name: 'Cannonball', charges: 1 },
  scatter: { name: 'Triple Rockets', charges: 1 },
  mine: { name: 'Spike Mine', charges: 2 },
  shock: { name: 'Shockwave', charges: 1 },
  armor: { name: 'Armor Shield', charges: 1 },
  overdrive: { name: 'Berserk Ram', charges: 1 },
};

const KART_RADIUS = 1.35;
const CRATE_RESPAWN = 6;
const REPAIR_RESPAWN = 9;
const BARREL_RESPAWN = 14;
const RESPAWN_TIME = 2.4;
const IDLE = { throttle: 0, brake: 0, steer: 0, handbrake: false, trick: false, use: false };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function arenaSurface(arena, x, z, yaw = 0) {
  const y = arenaFloorAt(arena, x, z);
  const e = 0.5;
  const gx = (arenaFloorAt(arena, x + e, z) - arenaFloorAt(arena, x - e, z)) / (2 * e);
  const gz = (arenaFloorAt(arena, x, z + e) - arenaFloorAt(arena, x, z - e)) / (2 * e);
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = -fz;
  const rz = fx;
  return {
    y,
    slope: gx * fx + gz * fz,
    bank: gx * rx + gz * rz,
    tx: fx,
    tz: fz,
    distance: 0,
    lateral: 0,
    index: 0,
  };
}

export function createArenaKart(arena, x, z, yaw) {
  return {
    x, y: arenaFloorAt(arena, x, z), z, yaw, vx: 0, vy: 0, vz: 0,
    air: false, airTime: 0, landed: 0, fall: 0, rescued: false,
    steer: 0, speed: 0, yawRate: 0, longAccel: 0, susp: 0, suspVel: 0,
    boost: 0, burning: false, burnout: 0, launched: 0, launch: 0,
    drifting: 0, driftTime: 0, driftTier: 0, driftBoost: 0,
    tricking: 0, tricked: false, trickBoost: 0,
    draft: 0, drafting: false, frozen: 0, star: 0,
    fuel: 100, refueling: false, padHit: false,
    spin: 0, spinTotal: 1, safe: 1.5, offroad: false, skidding: false, hit: 0,
    road: arenaSurface(arena, x, z, yaw),
  };
}

export function createArenaMatch(arena, { drivers, rule = 'deathmatch', timeLimit = ARENA_TIME, koLimit = ARENA_KO_LIMIT, seed = Date.now(), weather = 'auto', authority = true }) {
  const random = randomFrom(seed);
  const resolvedWeather = resolveWeather(weather, arena.id);
  const arenaRule = ARENA_RULES[rule] ? rule : 'deathmatch';
  const n = drivers.length;
  const spawnR = arena.radius * 0.68;

  const racers = drivers.map((d, i) => {
    const angle = (i / Math.max(1, n)) * Math.PI * 2;
    const x = Math.sin(angle) * spawnR;
    const z = Math.cos(angle) * spawnR;
    const yaw = angle + Math.PI; // face inward toward arena center
    const type = ARENA_KARTS[d.kart] ? d.kart : 'juggernaut';
    return {
      id: i,
      name: d.name,
      human: Boolean(d.human),
      remote: false,
      away: false,
      type,
      custom: d.custom ?? null,
      kart: createArenaKart(arena, x, z, yaw),
      maxHp: ARENA_KARTS[type].maxHp,
      hp: ARENA_KARTS[type].maxHp,
      shield: 0, // armor points
      respawn: 0, // >0 while knocked out waiting to respawn
      lives: arenaRule === 'elimination' ? ARENA_RULES.elimination.lives : Infinity,
      eliminated: false,
      score: 0, // crown hold seconds in Crown Hunt
      dashCd: 0,
      dashActive: 0,
      ringTick: 0,
      kills: 0,
      deaths: 0,
      damageDealt: 0,
      hitsLanded: 0,
      rank: i + 1,
      item: null, charges: 0, spare: null, spareCharges: 0, rolling: 0,
      bot: {
        level: d.level ?? 'smart',
        targetId: null,
        retarget: 0,
        useTimer: 0.6 + random() * 1.2,
        stuck: 0,
      },
    };
  });

  return {
    isArena: true,
    arena,
    rule: arenaRule,
    random,
    racers,
    authority,
    weather: resolvedWeather,
    weatherChoice: weather,
    countdown: 3,
    time: 0,
    timeLeft: timeLimit,
    koLimit,
    ringRadius: arena.radius,
    crown: arenaRule === 'crown' ? { x: 0, y: arenaFloorAt(arena, 0, 0) + 1.4, z: 0, holder: null } : null,
    boxes: arena.crates.map(([x, z]) => ({ x, y: arenaFloorAt(arena, x, z), z, wait: 0 })),
    repairs: arena.repairs.map(([x, z]) => ({ x, y: arenaFloorAt(arena, x, z), z, wait: 0 })),
    barrels: (arena.barrels ?? []).map(([x, z]) => ({ x, y: arenaFloorAt(arena, x, z), z, wait: 0 })),
    objects: [],
    nextId: 1,
    events: [],
    over: false,
  };
}

export function stepArena(match, inputs, dt = STEP, botAi = null) {
  if (match.countdown > 0) {
    const before = Math.ceil(match.countdown);
    match.countdown = Math.max(0, match.countdown - dt);
    const now = Math.ceil(match.countdown);
    if (match.countdown === 0) match.events.push({ type: 'go' });
    else if (now !== before) match.events.push({ type: 'count', number: now });
    return;
  }

  match.time += dt;
  match.timeLeft = Math.max(0, match.timeLeft - dt);
  if (match.rule === 'elimination') {
    match.ringRadius = Math.max(22, match.arena.radius - (match.arena.radius - 22) * clamp(match.time / 90, 0, 1));
  }

  for (const racer of match.racers) {
    racer.dashCd = Math.max(0, racer.dashCd - dt);
    racer.dashActive = Math.max(0, racer.dashActive - dt);
    if (racer.eliminated) continue;
    if (racer.respawn > 0) {
      racer.respawn = Math.max(0, racer.respawn - dt);
      if (racer.respawn === 0 && match.authority) respawnRacer(match, racer);
      continue;
    }
    if (racer.remote) {
      if (match.authority) {
        racer.kart.safe = Math.max(0, racer.kart.safe - dt);
        racer.kart.star = Math.max(0, racer.kart.star - dt);
        racer.kart.spin = Math.max(0, racer.kart.spin - dt);
      }
      continue;
    }
    const driven = racer.human && !racer.away;
    const input = driven ? (inputs[racer.id] ?? IDLE) : (botAi ? botAi(match, racer, dt) : IDLE);
    stepArenaKart(racer, input, match, dt);
    if (match.authority && input.swap) swapArenaItems(match, racer);
    if (match.authority && input.use) useArenaItem(match, racer);
  }

  collideArenaCars(match);
  if (match.authority) {
    stepArenaCrownAndRing(match, dt);
    stepArenaPickups(match, dt);
    stepArenaProjectiles(match, dt);
    rankArena(match);
    if (match.rule === 'crown') {
      const topScore = match.racers.reduce((m, r) => Math.max(m, r.score), 0);
      match.over = match.timeLeft <= 0 || topScore >= ARENA_RULES.crown.target;
    } else if (match.rule === 'elimination') {
      const alive = match.racers.filter((r) => !r.eliminated).length;
      match.over = alive <= 1 || match.timeLeft <= 0;
    } else {
      const topKills = match.racers.reduce((m, r) => Math.max(m, r.kills), 0);
      match.over = match.timeLeft <= 0 || topKills >= match.koLimit;
    }
  }
}

function stepArenaKart(racer, input, match, dt) {
  const { arena, weather } = match;
  const k = racer.kart;
  const spec = ARENA_KARTS[racer.type] ?? ARENA_KARTS.juggernaut;

  k.hit = 0;
  k.padHit = false;
  k.landed = 0;
  k.driftBoost = 0;
  k.safe = Math.max(0, k.safe - dt);
  k.star = Math.max(0, k.star - dt);
  k.boost = Math.max(0, k.boost - dt);
  k.spin = Math.max(0, k.spin - dt);
  k.suspVel += (-180 * k.susp - 18 * k.suspVel) * dt;
  k.susp = clamp(k.susp + k.suspVel * dt, -0.35, 0.35);

  if (k.spin > 0) {
    input = IDLE;
    k.vx *= Math.exp(-2.5 * dt);
    k.vz *= Math.exp(-2.5 * dt);
  }

  const wGrip = weather?.grip ?? 1;
  const wTop = weather?.topSpeed ?? 1;
  const wAcc = weather?.accel ?? 1;
  const wBrk = weather?.brake ?? 1;
  const steerRate = TUNING.steerRate * spec.steerRate * 1.1;
  k.steer += (input.steer - k.steer) * Math.min(1, TUNING.steerResponse * dt);

  let fx = Math.sin(k.yaw);
  let fz = Math.cos(k.yaw);
  let forward = k.vx * fx + k.vz * fz;

  // Spear Lunge / Dodge Dash (F or C in Arena mode).
  if (input.trick && racer.dashCd <= 0 && !k.air && k.spin <= 0) {
    racer.dashCd = 3.0;
    racer.dashActive = 0.45;
    k.boost = Math.max(k.boost, 0.45);
    k.vx += fx * 22;
    k.vz += fz * 22;
    forward = k.vx * fx + k.vz * fz;
    match.events.push({ type: 'dash', racer: racer.id, x: k.x, y: k.y, z: k.z });
  }

  // Drift mini-turbo in the arena for sharp jousting turns.
  const wantDrift = !k.air && k.spin <= 0 && input.handbrake;
  if (wantDrift && (k.drifting !== 0 || (forward > 10 && Math.abs(input.steer) > 0.2))) {
    if (k.drifting === 0) k.drifting = Math.sign(input.steer);
    k.driftTime += dt * (weather?.driftCharge ?? 1);
    k.driftTier = k.driftTime >= 1.8 ? 3 : k.driftTime >= 1.1 ? 2 : k.driftTime >= 0.55 ? 1 : 0;
  } else {
    if (k.drifting !== 0 && !k.air && k.driftTier > 0) {
      k.boost = Math.max(k.boost, [0, 0.55, 0.9, 1.35][k.driftTier]);
      k.driftBoost = k.driftTier;
      match.events.push({ type: 'driftBoost', racer: racer.id, tier: k.driftTier, x: k.x, y: k.y, z: k.z });
    }
    k.drifting = 0;
    k.driftTime = 0;
    k.driftTier = 0;
  }

  const sliding = !k.drifting && input.handbrake && !k.air && Math.abs(forward) > 0.5;
  const bite = clamp(forward / 6, -1, 1);
  if (k.drifting) {
    k.yawRate = -(k.drifting * 0.72 + k.steer * 0.55) * steerRate * 1.2 * bite;
  } else {
    k.yawRate = -k.steer * steerRate * bite * (k.air ? 0.5 : sliding ? 1.35 : 1);
  }
  k.yaw += k.yawRate * dt;
  fx = Math.sin(k.yaw);
  fz = Math.cos(k.yaw);

  const speedBefore = Math.hypot(k.vx, k.vz);
  forward = k.vx * fx + k.vz * fz;
  let side = -k.vx * fz + k.vz * fx;
  const latGrip = (sliding ? 3.2 : k.drifting ? 4.2 : 9.5) * wGrip;
  side *= Math.exp(-latGrip * dt);
  const speedAfter = Math.hypot(forward, side);
  if (speedAfter > 0.01) {
    const kept = (speedAfter + (speedBefore - speedAfter) * 0.93) / speedAfter;
    forward *= kept;
    side *= kept;
  }

  const boosting = k.boost > 0 || k.star > 0;
  const top = (k.star > 0 ? 58 : boosting ? 54 * spec.boost : 39 * spec.maxSpeed) * wTop;
  const accel = 28 * spec.accel * wAcc;

  if (!k.air) {
    if (boosting) {
      if (forward < top) forward = Math.min(top, forward + 78 * dt);
    } else if (sliding) {
      forward -= Math.sign(forward) * Math.min(Math.abs(forward), 28 * dt);
    } else if (k.drifting) {
      if (input.throttle > 0 && forward < top * 0.95) forward = Math.min(top * 0.95, forward + accel * 0.8 * dt);
      forward *= Math.exp(-0.22 * dt);
    } else if (input.brake > 0) {
      if (forward > 0.5) forward = Math.max(0, forward - 52 * wBrk * input.brake * dt);
      else forward = Math.max(-15, forward - accel * 0.8 * input.brake * dt);
    } else if (input.throttle > 0 && Math.hypot(forward, side) < top) {
      forward = Math.min(top, forward + accel * input.throttle * dt);
    } else if (input.throttle === 0) {
      forward *= Math.exp(-0.55 * dt);
    }
  }

  const total = Math.hypot(forward, side);
  if (total > top) {
    const eased = (top + (total - top) * Math.exp(-1.2 * dt)) / total;
    forward *= eased;
    side *= eased;
  }

  const wind = weatherWind(weather, match.time, { tx: fx, tz: fz }, spec.weight);
  if (wind.crosswind && !k.air) side += wind.crosswind * dt;

  k.skidding = !k.air && (k.drifting !== 0 || sliding || (!boosting && forward > 8 && input.brake > 0.5));
  k.vx = forward * fx - side * fz;
  k.vz = forward * fz + side * fx;
  k.x += k.vx * dt;
  k.z += k.vz * dt;

  // Circular arena boundary wall bounce.
  const r = Math.hypot(k.x, k.z);
  const limit = arena.radius - KART_RADIUS;
  if (r > limit) {
    const nx = k.x / r;
    const nz = k.z / r;
    k.x = nx * limit;
    k.z = nz * limit;
    const out = k.vx * nx + k.vz * nz;
    if (out > 0) {
      k.vx -= nx * out * 1.35;
      k.vz -= nz * out * 1.35;
      k.hit = out;
    }
  }

  // Solid pillar & crate obstacle collisions.
  for (const ob of arena.obstacles) {
    const dx = k.x - ob.x;
    const dz = k.z - ob.z;
    const d = Math.hypot(dx, dz);
    const minD = ob.r + KART_RADIUS;
    if (d < minD && d > 1e-5 && k.y < ob.h) {
      const nx = dx / d;
      const nz = dz / d;
      k.x = ob.x + nx * minD;
      k.z = ob.z + nz * minD;
      const into = -(k.vx * nx + k.vz * nz);
      if (into > 0) {
        k.vx += nx * into * 1.3;
        k.vz += nz * into * 1.3;
        k.hit = Math.max(k.hit, into);
      }
    }
  }

  // Follow bowl & central jump dome height.
  const surf = arenaSurface(arena, k.x, k.z, k.yaw);
  k.road = surf;
  const groundRate = (arenaFloorAt(arena, k.x + k.vx * 0.02, k.z + k.vz * 0.02) - surf.y) / 0.02;
  if (!k.air && groundRate < k.vy - TUNING.gravity * dt * 1.15) k.air = true;
  if (!k.air) {
    k.y = surf.y;
    k.vy = groundRate;
  } else {
    k.vy -= TUNING.gravity * dt;
    k.y += k.vy * dt;
    if (k.y <= surf.y) {
      k.landed = groundRate - k.vy;
      k.suspVel -= clamp(k.landed * 0.25, 0, 3.8);
      k.y = surf.y;
      k.vy = groundRate;
      k.air = false;
    }
  }

  // Arena boost pads.
  for (const pad of arena.pads) {
    if (!k.air && Math.hypot(k.x - pad.x, k.z - pad.z) < 3.4) {
      if (k.boost < 0.7) k.padHit = true;
      k.boost = Math.max(k.boost, 0.95);
    }
  }
  k.speed = k.vx * fx + k.vz * fz;
}

function collideArenaCars(match) {
  const { racers } = match;
  for (let i = 0; i < racers.length; i++) {
    const ra = racers[i];
    if (ra.respawn > 0) continue;
    for (let j = i + 1; j < racers.length; j++) {
      const rb = racers[j];
      if (rb.respawn > 0) continue;
      const a = ra.kart;
      const b = rb.kart;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      const minD = KART_RADIUS * 2;
      if (d >= minD || d < 1e-6 || Math.abs(a.y - b.y) > 2.4) continue;

      const nx = dx / d;
      const nz = dz / d;
      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;

      // Ramming spear damage!
      if (match.authority && closing > 4.5) {
        const aFront = Math.sin(a.yaw) * nx + Math.cos(a.yaw) * nz; // +1 if A spear hits B
        const bFront = -(Math.sin(b.yaw) * nx + Math.cos(b.yaw) * nz); // +1 if B spear hits A
        const specA = ARENA_KARTS[ra.type];
        const specB = ARENA_KARTS[rb.type];
        const base = Math.min(48, closing * 0.85);
        if (aFront > 0.35 || a.star > 0 || ra.dashActive > 0) {
          const dmgB = base * specA.ramDamage * (a.star > 0 ? 2.4 : 1 + aFront * 0.7) * (ra.dashActive > 0 ? 1.45 : 1);
          damageRacer(match, rb, dmgB, 'ram', ra.id);
        }
        if (bFront > 0.35 || b.star > 0 || rb.dashActive > 0) {
          const dmgA = base * specB.ramDamage * (b.star > 0 ? 2.4 : 1 + bFront * 0.7) * (rb.dashActive > 0 ? 1.45 : 1);
          damageRacer(match, ra, dmgA, 'ram', rb.id);
        }
      }

      const fixedA = ra.remote;
      const fixedB = rb.remote;
      if (fixedA && fixedB) {
        if (closing > 4 && match.authority) {
          match.events.push({ type: 'bump', a: ra.id, b: rb.id, strength: closing, nx, nz, x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2 });
        }
        continue;
      }

      const wa = ARENA_KARTS[ra.type].weight;
      const wb = ARENA_KARTS[rb.type].weight;
      const shareA = (2 * wb) / (wa + wb);
      const moveA = fixedA ? 0 : shareA;
      const moveB = fixedB ? 0 : 2 - shareA;
      const overlap = (minD - d) / 2;
      a.x -= nx * overlap * moveA;
      a.z -= nz * overlap * moveA;
      b.x += nx * overlap * moveB;
      b.z += nz * overlap * moveB;
      if (closing <= 0) continue;
      const push = closing * 0.82;
      a.vx -= nx * push * moveA;
      a.vz -= nz * push * moveA;
      b.vx += nx * push * moveB;
      b.vz += nz * push * moveB;
      if (closing > 4) {
        match.events.push({ type: 'bump', a: ra.id, b: rb.id, strength: closing, nx, nz, x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2 });
      }
    }
  }
}

export function damageRacer(match, target, rawDmg, cause, attackerId) {
  if (target.eliminated || target.respawn > 0 || target.kart.safe > 0) return false;
  if (target.kart.star > 0 && cause !== 'ram' && cause !== 'ring') return false;
  let dmg = Math.round(rawDmg);
  if (dmg <= 0) return false;

  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed;
    dmg -= absorbed;
    match.events.push({ type: 'blocked', racer: target.id, x: target.kart.x, y: target.kart.y, z: target.kart.z });
    if (dmg <= 0) return false;
  }

  target.hp = Math.max(0, target.hp - dmg);
  if (cause !== 'ring') target.kart.safe = Math.max(target.kart.safe, 0.32);
  if (attackerId !== undefined && attackerId !== target.id && match.racers[attackerId]) {
    match.racers[attackerId].damageDealt += dmg;
    match.racers[attackerId].hitsLanded++;
  }
  match.events.push({ type: 'arenaHit', racer: target.id, by: attackerId, dmg, cause, x: target.kart.x, y: target.kart.y, z: target.kart.z });

  if (match.crown && match.crown.holder === target.id && (dmg >= 12 || target.hp <= 0)) {
    const a = match.random() * Math.PI * 2;
    match.crown.holder = null;
    match.crown.x = clamp(target.kart.x + Math.sin(a) * 6, -match.arena.radius + 8, match.arena.radius - 8);
    match.crown.z = clamp(target.kart.z + Math.cos(a) * 6, -match.arena.radius + 8, match.arena.radius - 8);
    match.crown.y = arenaFloorAt(match.arena, match.crown.x, match.crown.z) + 1.4;
    match.events.push({ type: 'crownDrop', racer: target.id, x: match.crown.x, y: match.crown.y, z: match.crown.z });
  }

  if (target.hp <= 0) {
    target.deaths++;
    target.item = target.spare = null;
    target.rolling = 0;
    target.shield = 0;
    if (match.rule === 'elimination') {
      target.lives = Math.max(0, target.lives - 1);
      if (target.lives <= 0) {
        target.eliminated = true;
        target.respawn = 9999;
      } else {
        target.respawn = RESPAWN_TIME;
      }
    } else {
      target.respawn = RESPAWN_TIME;
    }
    if (attackerId !== undefined && attackerId !== target.id && match.racers[attackerId]) {
      match.racers[attackerId].kills++;
    }
    match.events.push({ type: 'ko', racer: target.id, by: attackerId, cause, eliminated: target.eliminated, x: target.kart.x, y: target.kart.y, z: target.kart.z });
  }
  return true;
}

function respawnRacer(match, racer) {
  const angle = match.random() * Math.PI * 2;
  const dist = match.arena.radius * 0.62;
  const x = Math.sin(angle) * dist;
  const z = Math.cos(angle) * dist;
  const yaw = angle + Math.PI;
  racer.hp = racer.maxHp;
  racer.shield = 0;
  Object.assign(racer.kart, createArenaKart(match.arena, x, z, yaw), { safe: 2.5 });
  match.events.push({ type: 'respawn', racer: racer.id, x, y: racer.kart.y, z });
}

export function swapArenaItems(match, racer) {
  if (!racer.spare || racer.respawn > 0) return;
  [racer.item, racer.spare] = [racer.spare, racer.item];
  [racer.charges, racer.spareCharges] = [racer.spareCharges, racer.charges];
  match.events.push({ type: 'swap', racer: racer.id, item: racer.item });
}

export function useArenaItem(match, racer) {
  if (!racer.item || racer.respawn > 0) return;
  const k = racer.kart;
  const spec = ARENA_KARTS[racer.type];
  const power = spec.weaponPower ?? 1;
  const item = racer.item;
  match.events.push({ type: 'use', item, racer: racer.id, x: k.x, y: k.y, z: k.z });

  if (item === 'armor') {
    racer.shield = Math.min(80, racer.shield + 55);
  } else if (item === 'overdrive') {
    k.star = 6.0;
    k.boost = Math.max(k.boost, 1.5);
  } else if (item === 'shock') {
    match.events.push({ type: 'pulse', racer: racer.id, x: k.x, y: k.y, z: k.z });
    for (const other of match.racers) {
      if (other === racer || other.respawn > 0) continue;
      const dx = other.kart.x - k.x;
      const dz = other.kart.z - k.z;
      const d = Math.hypot(dx, dz);
      if (d < 17 && d > 1e-4) {
        damageRacer(match, other, 32 * power, 'shock', racer.id);
        other.kart.vx += (dx / d) * 28;
        other.kart.vz += (dz / d) * 28;
      }
    }
    for (const o of match.objects) if (Math.hypot(o.x - k.x, o.z - k.z) < 17) o.dead = true;
  } else if (item === 'missile') {
    const target = pickTarget(match, racer);
    spawnProjectile(match, racer, 'missile', k.yaw, 72, 36 * power, target?.id ?? null);
  } else if (item === 'cannon') {
    spawnProjectile(match, racer, 'cannon', k.yaw, 80, 48 * power, null);
  } else if (item === 'scatter') {
    for (const off of [-0.2, 0, 0.2]) {
      spawnProjectile(match, racer, 'scatter', k.yaw + off, 76, 24 * power, null);
    }
  } else if (item === 'mine') {
    const bx = k.x - Math.sin(k.yaw) * 3.4;
    const bz = k.z - Math.cos(k.yaw) * 3.4;
    match.objects.push({
      id: match.nextId++, kind: 'mine', owner: racer.id, target: null,
      x: bx, y: arenaFloorAt(match.arena, bx, bz), z: bz, yaw: k.yaw, age: 0, dmg: 44 * power,
    });
  }

  if (--racer.charges <= 0) {
    racer.item = racer.spare;
    racer.charges = racer.spareCharges;
    racer.spare = null;
    racer.spareCharges = 0;
  }
}

export function pickTarget(match, racer) {
  const k = racer.kart;
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  let best = null;
  let bestScore = Infinity;
  for (const other of match.racers) {
    if (other === racer || other.respawn > 0 || other.eliminated) continue;
    const dx = other.kart.x - k.x;
    const dz = other.kart.z - k.z;
    const d = Math.hypot(dx, dz);
    const dot = (dx * fx + dz * fz) / Math.max(1, d);
    const score = d * (dot > 0.35 ? 0.55 : 1.4);
    if (score < bestScore) {
      bestScore = score;
      best = other;
    }
  }
  return best;
}

function spawnProjectile(match, racer, kind, yaw, speed, dmg, target) {
  const k = racer.kart;
  const sx = k.x + Math.sin(yaw) * 2.6;
  const sz = k.z + Math.cos(yaw) * 2.6;
  match.objects.push({
    id: match.nextId++, kind, owner: racer.id, target,
    x: sx, y: k.y + 0.85, z: sz, yaw,
    vx: Math.sin(yaw) * speed, vy: kind === 'cannon' ? 3.5 : 0, vz: Math.cos(yaw) * speed,
    speed, dmg, age: 0,
  });
}

function stepArenaCrownAndRing(match, dt) {
  if (match.crown) {
    const c = match.crown;
    if (c.holder !== null) {
      const r = match.racers[c.holder];
      if (!r || r.respawn > 0 || r.eliminated) c.holder = null;
      else {
        r.score += dt;
        c.x = r.kart.x;
        c.y = r.kart.y + 2.3;
        c.z = r.kart.z;
      }
    }
    if (c.holder === null) {
      const taker = match.racers.find((r) => !r.eliminated && r.respawn <= 0 && Math.hypot(r.kart.x - c.x, r.kart.z - c.z) < 3.4);
      if (taker) {
        c.holder = taker.id;
        match.events.push({ type: 'crown', racer: taker.id, x: c.x, y: c.y, z: c.z });
      }
    }
  }
  if (match.rule === 'elimination') {
    for (const r of match.racers) {
      if (r.eliminated || r.respawn > 0) continue;
      if (Math.hypot(r.kart.x, r.kart.z) > match.ringRadius) {
        r.ringTick += dt;
        if (r.ringTick >= 0.5) {
          r.ringTick = 0;
          damageRacer(match, r, 7, 'ring');
        }
      } else {
        r.ringTick = 0;
      }
    }
  }
}

function explodeBarrel(match, b, attackerId) {
  b.wait = BARREL_RESPAWN;
  match.events.push({ type: 'explode', kind: 'barrel', x: b.x, y: b.y + 1, z: b.z });
  for (const near of match.racers) {
    if (near.eliminated || near.respawn > 0) continue;
    const dx = near.kart.x - b.x;
    const dz = near.kart.z - b.z;
    const d = Math.hypot(dx, dz);
    if (d < 9.5) {
      const falloff = 1 - (d / 9.5) * 0.4;
      damageRacer(match, near, 44 * falloff, 'barrel', attackerId);
      if (d > 0.1) {
        near.kart.vx += (dx / d) * 24 * falloff;
        near.kart.vz += (dz / d) * 24 * falloff;
      }
    }
  }
}

const WEAPON_KEYS = Object.keys(ARENA_WEAPONS);

function stepArenaPickups(match, dt) {
  for (const r of match.racers) {
    if (r.rolling > 0) {
      r.rolling -= dt;
      if (r.rolling <= 0) {
        r.rolling = 0;
        const pick = WEAPON_KEYS[Math.floor(match.random() * WEAPON_KEYS.length)];
        if (!r.item) {
          r.item = pick;
          r.charges = ARENA_WEAPONS[pick].charges;
        } else {
          r.spare = pick;
          r.spareCharges = ARENA_WEAPONS[pick].charges;
        }
        match.events.push({ type: 'item', racer: r.id, item: pick });
      }
    }
  }

  for (const box of match.boxes) {
    box.wait = Math.max(0, box.wait - dt);
    if (box.wait > 0) continue;
    const taker = match.racers.find((r) => r.respawn <= 0 && Math.hypot(r.kart.x - box.x, r.kart.z - box.z) < 2.6);
    if (!taker) continue;
    box.wait = CRATE_RESPAWN;
    match.events.push({ type: 'box', racer: taker.id, x: box.x, y: box.y, z: box.z });
    if (!taker.rolling && (!taker.item || !taker.spare)) taker.rolling = 0.7;
  }

  for (const rep of match.repairs) {
    rep.wait = Math.max(0, rep.wait - dt);
    if (rep.wait > 0) continue;
    const taker = match.racers.find((r) => !r.eliminated && r.respawn <= 0 && r.hp < r.maxHp && Math.hypot(r.kart.x - rep.x, r.kart.z - rep.z) < 2.6);
    if (!taker) continue;
    rep.wait = REPAIR_RESPAWN;
    taker.hp = Math.min(taker.maxHp, taker.hp + 45);
    taker.kart.boost = Math.max(taker.kart.boost, 0.5);
    match.events.push({ type: 'repair', racer: taker.id, x: rep.x, y: rep.y, z: rep.z });
  }

  for (const b of match.barrels ?? []) {
    b.wait = Math.max(0, b.wait - dt);
    if (b.wait > 0) continue;
    const hitter = match.racers.find((r) => !r.eliminated && r.respawn <= 0 && Math.hypot(r.kart.x - b.x, r.kart.z - b.z) < 2.4 && (Math.hypot(r.kart.vx, r.kart.vz) > 18 || r.dashActive > 0 || r.kart.star > 0));
    if (hitter) explodeBarrel(match, b, hitter.id);
  }
}

function stepArenaProjectiles(match, dt) {
  const { arena } = match;
  for (const o of match.objects) {
    o.age += dt;
    if (o.kind === 'mine') {
      if (o.age > 35) {
        o.dead = true;
        continue;
      }
      for (const r of match.racers) {
        if (r.respawn > 0 || (r.id === o.owner && o.age < 1.2)) continue;
        if (Math.hypot(r.kart.x - o.x, r.kart.z - o.z) < 2.7) {
          for (const near of match.racers) {
            if (near.respawn <= 0 && Math.hypot(near.kart.x - o.x, near.kart.z - o.z) < 6) {
              damageRacer(match, near, o.dmg, 'mine', o.owner);
            }
          }
          o.dead = true;
          break;
        }
      }
      continue;
    }

    // Homing missile guidance.
    if (o.kind === 'missile' && o.target !== null) {
      const t = match.racers[o.target];
      if (t && t.respawn <= 0) {
        const want = Math.atan2(t.kart.x - o.x, t.kart.z - o.z);
        const diff = Math.atan2(Math.sin(want - o.yaw), Math.cos(want - o.yaw));
        o.yaw += clamp(diff, -3.4 * dt, 3.4 * dt);
        o.vx = Math.sin(o.yaw) * o.speed;
        o.vz = Math.cos(o.yaw) * o.speed;
      }
    }

    o.x += o.vx * dt;
    o.z += o.vz * dt;
    if (o.kind === 'cannon') {
      o.vy -= 14 * dt;
      o.y += o.vy * dt;
      const floor = arenaFloorAt(arena, o.x, o.z);
      if (o.y <= floor + 0.3) {
        explodeProjectile(match, o, 7.5);
        continue;
      }
    } else {
      o.y = arenaFloorAt(arena, o.x, o.z) + 0.85;
    }

    // Wall, barrel or obstacle hit.
    const hitBarrel = (match.barrels ?? []).find((b) => b.wait <= 0 && Math.hypot(o.x - b.x, o.z - b.z) < 2.2);
    if (hitBarrel) {
      explodeBarrel(match, hitBarrel, o.owner);
      o.dead = true;
      continue;
    }
    if (Math.hypot(o.x, o.z) >= arena.radius - 0.8 || arena.obstacles.some((ob) => Math.hypot(o.x - ob.x, o.z - ob.z) < ob.r + 0.6 && o.y < ob.h)) {
      if (o.kind === 'cannon') explodeProjectile(match, o, 7.5);
      else o.dead = true;
      continue;
    }

    // Racer hit.
    for (const r of match.racers) {
      if (r.respawn > 0 || (r.id === o.owner && o.age < 0.35)) continue;
      if (Math.hypot(r.kart.x - o.x, r.kart.z - o.z) < 2.6 && Math.abs(r.kart.y - o.y) < 3) {
        if (o.kind === 'cannon') explodeProjectile(match, o, 7.5);
        else {
          damageRacer(match, r, o.dmg, o.kind, o.owner);
          r.kart.vx += Math.sin(o.yaw) * 14;
          r.kart.vz += Math.cos(o.yaw) * 14;
          o.dead = true;
        }
        break;
      }
    }
    if (o.age > 4.5) o.dead = true;
  }

  for (const o of match.objects) {
    if (o.dead) match.events.push({ type: 'explode', kind: o.kind, x: o.x, y: o.y, z: o.z });
  }
  match.objects = match.objects.filter((o) => !o.dead);
}

function explodeProjectile(match, o, radius) {
  for (const near of match.racers) {
    if (near.respawn > 0) continue;
    const dx = near.kart.x - o.x;
    const dz = near.kart.z - o.z;
    const d = Math.hypot(dx, dz);
    if (d < radius) {
      const falloff = 1 - (d / radius) * 0.45;
      damageRacer(match, near, o.dmg * falloff, o.kind, o.owner);
      if (d > 0.1) {
        near.kart.vx += (dx / d) * 20 * falloff;
        near.kart.vz += (dz / d) * 20 * falloff;
      }
    }
  }
  o.dead = true;
}

function rankArena(match) {
  const order = [...match.racers].sort((a, b) => {
    if (match.rule === 'crown' && Math.abs(b.score - a.score) > 0.05) return b.score - a.score;
    if (match.rule === 'elimination') {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (b.lives !== a.lives) return b.lives - a.lives;
    }
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (a.deaths !== b.deaths) return a.deaths - b.deaths;
    return b.damageDealt - a.damageDealt;
  });
  order.forEach((r, i) => (r.rank = i + 1));
}

export const arenaStandings = (match) => [...match.racers].sort((a, b) => a.rank - b.rank);
