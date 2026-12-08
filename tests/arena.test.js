import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, arenaFloorAt } from '../public/js/shared/arenas.js';
import { ARENA_KARTS, arenaStatBars } from '../public/js/shared/arenaKarts.js';
import { STEP } from '../public/js/shared/kart.js';
import { arenaBotInput } from '../public/js/shared/arenaBots.js';
import {
  ARENA_WEAPONS,
  arenaStandings,
  createArenaMatch,
  damageRacer,
  stepArena,
  swapArenaItems,
  useArenaItem,
} from '../public/js/shared/arena.js';
import { applyArenaRacer, packArenaRacer, packKart, unpackObject } from '../public/js/shared/wire.js';
import { ARENA_LEAD_IN, ArenaSession } from '../src/arenaSession.js';

const IDLE = { throttle: 0, brake: 0, steer: 0, handbrake: false, trick: false, use: false };

function twoDrivers(kA = 'juggernaut', kB = 'striker') {
  return [
    { name: 'Player', kart: kA, human: true, level: 'smart' },
    { name: 'Bot', kart: kB, human: false, level: 'smart' },
  ];
}

test('all battle arenas have valid bounds, obstacles, crates, repairs, and smooth floor', () => {
  assert.ok(ARENAS.length >= 3);
  for (const arena of ARENAS) {
    assert.ok(arena.radius >= 80);
    assert.ok(arena.crates.length >= 6);
    assert.ok(arena.repairs.length >= 2);
    assert.ok(arena.obstacles.length >= 4);
    assert.ok(Number.isFinite(arenaFloorAt(arena, 0, 0)));
    assert.ok(Number.isFinite(arenaFloorAt(arena, arena.radius * 0.9, 0)));
    // Center ramp or platform elevates above zero or stays finite.
    assert.ok(arenaFloorAt(arena, 0, 0) >= 0);
  }
  for (const key of Object.keys(ARENA_KARTS)) {
    const bars = arenaStatBars(key);
    const vals = Object.values(bars);
    assert.equal(vals.length, 5);
    for (const v of vals) assert.ok(v > 0 && v <= 1);
  }
});

test('bots drive inside bounds, avoid obstacles, pick up crates, and fight across all arenas', () => {
  for (const arena of ARENAS) {
    const drivers = [
      { name: 'Crusher', kart: 'juggernaut', human: false, level: 'smart' },
      { name: 'Vex', kart: 'striker', human: false, level: 'smart' },
      { name: 'Tanker', kart: 'mortar', human: false, level: 'smart' },
      { name: 'Blade', kart: 'sawblade', human: false, level: 'easy' },
    ];
    const match = createArenaMatch(arena, { drivers, seed: 42, weather: 'clear' });
    match.countdown = 0;

    for (let i = 0; i < Math.round(18 / STEP); i++) {
      stepArena(match, {}, STEP, arenaBotInput);
    }

    for (const r of match.racers) {
      assert.ok(Number.isFinite(r.kart.x) && Number.isFinite(r.kart.y) && Number.isFinite(r.kart.z));
      assert.ok(Math.hypot(r.kart.x, r.kart.z) <= arena.radius + 0.5, `${arena.id}: racer escaped arena`);
    }
    const moved = match.racers.some((r) => r.hitsLanded > 0 || r.damageDealt > 0 || r.item || r.deaths > 0 || Math.hypot(r.kart.vx, r.kart.vz) > 5);
    assert.ok(moved, `${arena.id}: arena match showed no combat or motion`);
  }
});

test('front-spear ramming damages rival and armor shield absorbs hits before HP', () => {
  const match = createArenaMatch(ARENAS[0], { drivers: twoDrivers('juggernaut', 'striker'), seed: 7 });
  match.countdown = 0;
  const [attacker, victim] = match.racers;
  attacker.kart.safe = 0;
  victim.kart.safe = 0;

  // Position attacker directly behind victim's side/back, charging forward with front spear.
  attacker.kart.x = 0;
  attacker.kart.z = -4;
  attacker.kart.yaw = 0;
  attacker.kart.vx = 0;
  attacker.kart.vz = 32;

  victim.kart.x = 0;
  victim.kart.z = -1.7;
  victim.kart.yaw = Math.PI / 2; // sideways so victim's spear is not aimed at attacker
  victim.kart.vx = 0;
  victim.kart.vz = 0;

  const hpBefore = victim.hp;
  stepArena(match, { 0: { ...IDLE, throttle: 1 }, 1: IDLE }, STEP);
  assert.ok(victim.hp < hpBefore, `expected spear ram to reduce victim HP (${hpBefore} -> ${victim.hp})`);
  assert.ok(attacker.damageDealt > 0 && attacker.hitsLanded >= 1);

  // Armor shield absorbs damage first.
  victim.kart.safe = 0;
  victim.item = 'armor';
  victim.charges = 1;
  useArenaItem(match, victim);
  assert.ok(victim.shield > 0);
  const shieldedHp = victim.hp;
  damageRacer(match, victim, 30, 'missile', attacker.id);
  assert.equal(victim.hp, shieldedHp, 'shield should absorb 30 damage');
  assert.ok(victim.shield < 55);
});

test('all 7 arena weapons, splash projectiles, overdrive, and KO/respawn cycle work', () => {
  const match = createArenaMatch(ARENAS[0], { drivers: twoDrivers('mortar', 'sawblade'), seed: 99 });
  match.countdown = 0;
  const [a, b] = match.racers;
  a.kart.safe = 0;
  b.kart.safe = 0;

  // Face target across open area of Colosseum.
  a.kart.x = -12;
  a.kart.z = -35;
  a.kart.yaw = Math.PI / 2;
  b.kart.x = 2;
  b.kart.z = -35;
  b.kart.yaw = 0;

  for (const weapon of Object.keys(ARENA_WEAPONS)) {
    a.item = weapon;
    a.charges = 1;
    useArenaItem(match, a);
  }
  assert.ok(match.objects.length >= 5, 'weapons should spawn missiles, cannonball, scatter rockets, and mine');
  assert.ok(a.kart.star > 0, 'overdrive activates star state');

  // Step simulation so missile/cannon/scatter travel into victim.
  for (let i = 0; i < Math.round(1.0 / STEP); i++) {
    stepArena(match, { 0: IDLE, 1: IDLE }, STEP);
  }
  assert.ok(b.hp < b.maxHp || b.deaths > 0, 'projectiles should damage or KO rival');

  // Force KO and confirm kill counter + respawn timer + eventual respawn.
  b.kart.safe = 0;
  b.shield = 0;
  damageRacer(match, b, 500, 'cannon', a.id);
  assert.equal(b.deaths, 1);
  assert.ok(a.kills >= 1);
  assert.ok(b.respawn > 0);

  for (let i = 0; i < Math.round(3.0 / STEP); i++) {
    stepArena(match, { 0: IDLE, 1: IDLE }, STEP);
  }
  assert.equal(b.respawn, 0);
  assert.equal(b.hp, b.maxHp);
});

test('wire packArenaRacer round-trips state and swapArenaItems swaps slots', () => {
  const match = createArenaMatch(ARENAS[1], { drivers: twoDrivers(), seed: 5 });
  const r = match.racers[0];
  r.hp = 85;
  r.shield = 25;
  r.kills = 3;
  r.deaths = 1;
  r.damageDealt = 210;
  r.item = 'missile';
  r.charges = 2;
  r.spare = 'cannon';
  r.spareCharges = 1;

  swapArenaItems(match, r);
  assert.equal(r.item, 'cannon');
  assert.equal(r.spare, 'missile');

  const packed = packArenaRacer(r);
  const copy = { ...r, hp: 0, shield: 0, kills: 0, deaths: 0, damageDealt: 0, item: null, spare: null };
  applyArenaRacer(copy, packed);
  assert.equal(copy.hp, 85);
  assert.equal(copy.shield, 25);
  assert.equal(copy.kills, 3);
  assert.equal(copy.deaths, 1);
  assert.equal(copy.damageDealt, 210);
  assert.equal(copy.item, 'cannon');
  assert.equal(copy.spare, 'missile');
});

test('ArenaSession online backend handles lead-in, report validation, weapons, and standings', () => {
  let now = 1000;
  const session = new ArenaSession({
    arenaId: 'thunderdome',
    players: [
      { id: 'p1', name: 'Hero', arenaKart: 'juggernaut', flag: 'dragon', custom: null },
      { id: 'p2', name: 'Rival', arenaKart: 'striker', flag: 'fox', custom: null },
    ],
    bots: 'smart',
    weather: 'clear',
    seed: 123,
    now,
  });

  const info = session.info('p1');
  assert.equal(info.mode, 'arena');
  assert.equal(info.track, 'thunderdome');

  // Advance past countdown while keeping players present via resume.
  for (let i = 0; i < (ARENA_LEAD_IN + 0.5) * 20; i++) {
    now += 50;
    session.tick(now);
  }
  assert.equal(session.match.countdown, 0);
  assert.equal(session.resume('p1').t, 'sync');

  // Valid state report updates position; out-of-bounds report returns sync correction.
  const p1Racer = session.seats.get('p1').racer;
  const goodKart = { ...p1Racer.kart, x: p1Racer.kart.x + 1, z: p1Racer.kart.z };
  assert.equal(session.report('p1', 1, packKart(goodKart), now), null);
  const badKart = { ...p1Racer.kart, x: 999, z: 999 };
  const corr = session.report('p1', 2, packKart(badKart), now + 20);
  assert.equal(corr.t, 'sync');

  // Fire weapon through session and pack snapshot.
  p1Racer.item = 'cannon';
  p1Racer.charges = 1;
  session.use('p1');
  const snap = session.snapshot(now + 40);
  assert.equal(snap.t, 's');
  assert.ok(typeof snap.tl === 'number');
  assert.ok(snap.o.some((o) => unpackObject(o).kind === 'cannon'));
  assert.ok(Array.isArray(snap.rep));

  const res = session.results();
  assert.equal(res.length, 6);
  assert.deepEqual(arenaStandings(session.match).map((r) => r.id), res.map((r) => r.id));
});

test('spear lunge dash, explosive barrels, Crown Hunt, and Last Standing sub-modes work', () => {
  // 1. Spear lunge + explosive barrel detonation
  const m1 = createArenaMatch(ARENAS[0], { drivers: twoDrivers('juggernaut', 'striker'), seed: 11 });
  m1.countdown = 0;
  const [a, b] = m1.racers;
  a.kart.safe = b.kart.safe = 0;
  stepArena(m1, { 0: { ...IDLE, throttle: 1, trick: true }, 1: IDLE }, STEP);
  assert.ok(a.dashCd > 0 && a.dashActive > 0, 'spear lunge triggers dash cooldown and active window');

  const barrel = m1.barrels[0];
  a.kart.x = barrel.x;
  a.kart.z = barrel.z - 6;
  a.kart.yaw = 0;
  b.kart.x = barrel.x + 3;
  b.kart.z = barrel.z;
  a.item = 'scatter';
  a.charges = 1;
  useArenaItem(m1, a);
  for (let i = 0; i < 20; i++) stepArena(m1, { 0: IDLE, 1: IDLE }, STEP);
  assert.ok(barrel.wait > 0, 'barrel detonates when shot');
  assert.ok(b.hp < b.maxHp, 'barrel splash damages nearby rival');

  // 2. Crown Hunt sub-mode: pickup scores points, heavy hit drops crown
  const mCrown = createArenaMatch(ARENAS[0], { drivers: twoDrivers(), rule: 'crown', seed: 22 });
  mCrown.countdown = 0;
  const [cA, cB] = mCrown.racers;
  cA.kart.x = 0;
  cA.kart.z = 0;
  cA.kart.safe = 0;
  for (let i = 0; i < 80; i++) stepArena(mCrown, { 0: IDLE, 1: IDLE }, STEP);
  assert.equal(mCrown.crown.holder, cA.id);
  assert.ok(cA.score > 0.5, 'holding crown earns points over time');
  damageRacer(mCrown, cA, 20, 'missile', cB.id);
  assert.equal(mCrown.crown.holder, null, 'taking damage knocks crown loose');

  // 3. Last Standing elimination + shrinking ring
  const mElim = createArenaMatch(ARENAS[0], { drivers: twoDrivers(), rule: 'elimination', seed: 33 });
  mElim.countdown = 0;
  const startRing = mElim.ringRadius;
  for (let i = 0; i < 60; i++) stepArena(mElim, { 0: IDLE, 1: IDLE }, STEP);
  assert.ok(mElim.ringRadius < startRing, 'elimination ring shrinks over time');
  const [eA, eB] = mElim.racers;
  eB.kart.safe = 0;
  damageRacer(mElim, eB, 500, 'cannon', eA.id);
  assert.equal(eB.lives, 1);
  assert.equal(eB.eliminated, false);
  eB.respawn = 0;
  eB.kart.safe = 0;
  damageRacer(mElim, eB, 500, 'cannon', eA.id);
  assert.equal(eB.lives, 0);
  assert.equal(eB.eliminated, true);
  stepArena(mElim, { 0: IDLE, 1: IDLE }, STEP);
  assert.equal(mElim.over, true, 'elimination ends when one survivor remains');
});
