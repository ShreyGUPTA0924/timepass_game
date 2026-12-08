// Authoritative server session for Battle Arena matches.
import { STEP } from '../public/js/shared/kart.js';
import { ARENAS } from '../public/js/shared/arenas.js';
import { arenaBotInput } from '../public/js/shared/arenaBots.js';
import { ARENA_KO_LIMIT, ARENA_TIME, arenaStandings, arenaSurface, createArenaKart, createArenaMatch, stepArena, swapArenaItems, useArenaItem } from '../public/js/shared/arena.js';
import { MAX_PLAYERS, packArenaRacer, packBoxes, packKart, packObject, unpackKart } from '../public/js/shared/wire.js';

export const ARENA_LEAD_IN = 5;
const AWAY_MS = 3500;
const SHARED_EVENTS = new Set([
  'use', 'swap', 'pulse', 'explode', 'blocked', 'arenaHit', 'ko', 'respawn',
  'repair', 'bump', 'box', 'item', 'driftBoost', 'dash', 'crown', 'crownDrop',
]);

const ARENA_BOTS = [
  { name: 'Crusher', kart: 'juggernaut', flag: 'dragon' },
  { name: 'Vex', kart: 'striker', flag: 'fox' },
  { name: 'Tanker', kart: 'mortar', flag: 'polarbear' },
  { name: 'Blade', kart: 'sawblade', flag: 'ghost' },
  { name: 'Spike', kart: 'juggernaut', flag: 'robot' },
];

export class ArenaSession {
  constructor({ arenaId, arenaRule = 'deathmatch', players, bots, weather = 'auto', seed, now }) {
    this.arena = ARENAS.find((a) => a.id === arenaId) ?? ARENAS[0];
    this.weatherChoice = weather;
    const level = bots === 'none' ? null : bots;
    const fill = level ? ARENA_BOTS.slice(0, Math.max(0, MAX_PLAYERS - players.length)) : [];
    this.drivers = [
      ...fill.map((b) => ({ ...b, level, human: false, player: null, custom: null })),
      ...players.map((p) => ({ name: p.name, kart: p.arenaKart ?? 'juggernaut', flag: p.flag, custom: p.custom ?? null, human: true, player: p.id })),
    ];
    this.match = createArenaMatch(this.arena, { drivers: this.drivers, rule: arenaRule, timeLimit: ARENA_TIME, koLimit: ARENA_KO_LIMIT, seed, weather });
    this.match.countdown = ARENA_LEAD_IN;
    this.seats = new Map();
    this.match.racers.forEach((racer, i) => {
      const { player } = this.drivers[i];
      if (player === null) return;
      racer.remote = true;
      this.seats.set(player, { racer, at: now, clock: 0, gone: false });
    });
    this.startedAt = now;
    this.last = now;
    this.debt = 0;
    this.events = [];
    this.emptySince = null;
    this.over = false;
  }

  info(playerId) {
    return {
      mode: 'arena',
      arenaRule: this.match.rule,
      track: this.arena.id,
      weather: this.weatherChoice,
      timeLimit: ARENA_TIME,
      koLimit: ARENA_KO_LIMIT,
      drivers: this.drivers.map(({ player, level, ...d }) => d),
      you: this.seats.get(playerId)?.racer.id ?? null,
      countdown: this.match.countdown,
    };
  }

  tick(now) {
    this.debt += Math.min(0.25, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    while (this.debt >= STEP) {
      this.debt -= STEP;
      stepArena(this.match, {}, STEP, arenaBotInput);
    }
    for (const e of this.match.events.splice(0)) if (SHARED_EVENTS.has(e.type)) this.events.push(e);

    const active = this.match.countdown === 0;
    let present = 0;
    for (const seat of this.seats.values()) {
      const { racer } = seat;
      if (active && racer.remote && (seat.gone || now - seat.at > AWAY_MS)) {
        racer.away = true;
        racer.remote = false;
      }
      if (!racer.away) present++;
    }
    this.emptySince = present ? null : (this.emptySince ?? now);
    this.over = this.match.over || (this.emptySince !== null && now - this.emptySince > 20_000);
  }

  leave(playerId) {
    const seat = this.seats.get(playerId);
    if (seat) seat.gone = true;
  }

  report(playerId, clock, packed, now) {
    const seat = this.seats.get(playerId);
    const kart = unpackKart(packed);
    if (!seat || !kart || typeof clock !== 'number' || !Number.isFinite(clock)) return null;
    const { racer } = seat;
    seat.at = now;
    seat.gone = false;
    if (racer.away) {
      racer.away = false;
      racer.remote = true;
      return this.correction(seat);
    }
    const k = racer.kart;
    const on = kart.on;
    Object.assign(k, {
      steer: kart.steer,
      driftTier: kart.driftTier,
      skidding: on.skidding,
      boost: on.boost ? 0.2 : 0,
      drifting: on.drifting ? (kart.steer >= 0 ? 1 : -1) : 0,
    });
    seat.clock = clock;
    if (this.match.countdown > 0 || racer.respawn > 0) return null;

    if (Math.hypot(kart.x, kart.z) > this.arena.radius + 3 || Math.hypot(kart.x - k.x, kart.z - k.z) > 40) {
      return this.correction(seat);
    }
    const surf = arenaSurface(this.arena, kart.x, kart.z, kart.yaw);
    Object.assign(k, {
      x: kart.x,
      y: Math.max(surf.y - 0.5, Math.min(surf.y + 10, kart.y)),
      z: kart.z,
      yaw: kart.yaw,
      vx: kart.vx,
      vy: kart.vy,
      vz: kart.vz,
      air: on.air,
      road: surf,
      speed: kart.vx * Math.sin(kart.yaw) + kart.vz * Math.cos(kart.yaw),
    });
    return null;
  }

  correction({ racer }) {
    return { t: 'sync', k: packKart(racer.kart), time: this.match.time, timeLeft: this.match.timeLeft };
  }

  resume(playerId) {
    const seat = this.seats.get(playerId);
    if (!seat || this.match.countdown > 0) return null;
    seat.at = this.last;
    seat.gone = false;
    seat.racer.away = false;
    seat.racer.remote = true;
    return this.correction(seat);
  }

  use(playerId) {
    const racer = this.seats.get(playerId)?.racer;
    if (!racer || racer.away || racer.respawn > 0 || this.match.countdown > 0) return;
    useArenaItem(this.match, racer);
  }

  swap(playerId) {
    const racer = this.seats.get(playerId)?.racer;
    if (!racer || racer.away || racer.respawn > 0) return;
    swapArenaItems(this.match, racer);
  }

  dash(playerId) {
    const racer = this.seats.get(playerId)?.racer;
    if (!racer || racer.away || racer.eliminated || racer.respawn > 0 || this.match.countdown > 0) return;
    if (racer.dashCd > 0) return;
    racer.dashCd = 3.0;
    racer.dashActive = 0.45;
    this.events.push({ type: 'dash', racer: racer.id, x: racer.kart.x, y: racer.kart.y, z: racer.kart.z });
  }

  snapshot(now) {
    const { match } = this;
    const clocks = new Map([...this.seats.values()].map((s) => [s.racer.id, s]));
    for (const e of match.events.splice(0)) if (SHARED_EVENTS.has(e.type)) this.events.push(e);
    const message = {
      t: 's',
      n: now,
      c: Math.round(match.countdown * 1000) / 1000,
      tl: Math.round(match.timeLeft * 10) / 10,
      ring: Math.round((match.ringRadius ?? this.arena.radius) * 10) / 10,
      cr: match.crown ? [Math.round(match.crown.x * 10) / 10, Math.round(match.crown.y * 10) / 10, Math.round(match.crown.z * 10) / 10, match.crown.holder ?? -1] : null,
      k: match.racers.map((r) => {
        const seat = clocks.get(r.id);
        const own = seat && r.remote && seat.clock > 0;
        return [own ? 1 : 0, own ? seat.clock : now, ...packKart(r.kart)];
      }),
      r: match.racers.map(packArenaRacer),
      o: match.objects.map(packObject),
      b: packBoxes(match.boxes),
      rep: packBoxes(match.repairs ?? []),
      bar: packBoxes(match.barrels ?? []),
    };
    if (this.events.length) message.e = this.events.splice(0);
    return message;
  }

  results() {
    return arenaStandings(this.match).map((r) => ({
      id: r.id, rank: r.rank, kills: r.kills, deaths: r.deaths, damage: r.damageDealt, hits: r.hitsLanded,
      score: Math.round(r.score ?? 0), eliminated: Boolean(r.eliminated),
    }));
  }
}
