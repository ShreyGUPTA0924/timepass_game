// Arena AI bots: hunt targets with front spears, avoid obstacles/walls, grab repair & weapon crates.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function arenaBotInput(match, racer, dt) {
  const { arena, random } = match;
  const { kart, bot } = racer;
  const smart = bot.level === 'smart';

  bot.retarget -= dt;
  if (bot.retarget <= 0) {
    bot.retarget = 1.2 + random() * 1.5;
    // Hunt nearest or weakest alive opponent.
    let best = null;
    let bestScore = Infinity;
    for (const other of match.racers) {
      if (other === racer || other.respawn > 0) continue;
      const d = Math.hypot(other.kart.x - kart.x, other.kart.z - kart.z);
      const score = d + other.hp * 0.4;
      if (score < bestScore) {
        bestScore = score;
        best = other.id;
      }
    }
    bot.targetId = best;
  }

  let goalX = 0;
  let goalZ = 0;
  const lowHp = racer.hp < racer.maxHp * 0.45;

  if (lowHp) {
    // Seek nearest active repair pickup.
    let bestD = Infinity;
    for (const rep of match.repairs) {
      if (rep.wait > 0.5) continue;
      const d = Math.hypot(rep.x - kart.x, rep.z - kart.z);
      if (d < bestD) {
        bestD = d;
        goalX = rep.x;
        goalZ = rep.z;
      }
    }
  } else if (match.crown && match.crown.holder === null) {
    goalX = match.crown.x;
    goalZ = match.crown.z;
  } else if (match.crown && match.crown.holder === racer.id) {
    // Orbit away from nearest hunter while holding the crown.
    const t = bot.targetId !== null ? match.racers[bot.targetId]?.kart : null;
    if (t) {
      goalX = kart.x - (t.x - kart.x);
      goalZ = kart.z - (t.z - kart.z);
    }
  } else if (!racer.item && !racer.rolling) {
    let bestD = Infinity;
    for (const box of match.boxes) {
      if (box.wait > 0.5) continue;
      const d = Math.hypot(box.x - kart.x, box.z - kart.z);
      if (d < bestD) {
        bestD = d;
        goalX = box.x;
        goalZ = box.z;
      }
    }
  } else if (bot.targetId !== null && match.racers[bot.targetId]?.respawn <= 0 && !match.racers[bot.targetId]?.eliminated) {
    const t = match.racers[bot.targetId].kart;
    goalX = t.x + t.vx * 0.35;
    goalZ = t.z + t.vz * 0.35;
  }

  // Obstacle & wall/ring repulsion vector.
  let avoidX = 0;
  let avoidZ = 0;
  const r = Math.hypot(kart.x, kart.z);
  const safeRing = Math.min(arena.radius, match.ringRadius ?? arena.radius) - 12;
  if (r > safeRing) {
    avoidX -= (kart.x / r) * 42;
    avoidZ -= (kart.z / r) * 42;
  }
  for (const ob of arena.obstacles) {
    const dx = kart.x - ob.x;
    const dz = kart.z - ob.z;
    const d = Math.hypot(dx, dz);
    const safe = ob.r + 9;
    if (d < safe && d > 0.1) {
      const push = ((safe - d) / safe) * 32;
      avoidX += (dx / d) * push;
      avoidZ += (dz / d) * push;
    }
  }

  const dx = goalX - kart.x + avoidX;
  const dz = goalZ - kart.z + avoidZ;
  const wantYaw = Math.atan2(dx, dz);
  const err = -Math.atan2(Math.sin(wantYaw - kart.yaw), Math.cos(wantYaw - kart.yaw));
  const steer = clamp(err * 1.9, -1, 1);

  // Reverse briefly if wedged against a pillar/wall.
  bot.stuck = Math.abs(kart.speed) < 3 ? bot.stuck + dt : 0;
  const reversing = bot.stuck > 1.2 && bot.stuck < 2.0;

  let use = false;
  bot.useTimer -= dt;
  if (racer.item && bot.useTimer <= 0) {
    const target = bot.targetId !== null ? match.racers[bot.targetId] : null;
    if (racer.item === 'armor' && racer.hp < racer.maxHp * 0.8) use = true;
    else if (racer.item === 'overdrive' || racer.item === 'mine') use = true;
    else if (racer.item === 'shock') {
      use = match.racers.some((o) => o !== racer && o.respawn <= 0 && Math.hypot(o.kart.x - kart.x, o.kart.z - kart.z) < 15);
    } else if (target && target.respawn <= 0) {
      const tx = target.kart.x - kart.x;
      const tz = target.kart.z - kart.z;
      const dist = Math.hypot(tx, tz);
      const aim = (tx * Math.sin(kart.yaw) + tz * Math.cos(kart.yaw)) / Math.max(1, dist);
      if (aim > (smart ? 0.85 : 0.65) && dist < 70) use = true;
    }
    if (use) bot.useTimer = 0.9 + random() * (smart ? 1.2 : 2.5);
  }

  let trick = false;
  if (smart && racer.dashCd <= 0 && !kart.air && bot.targetId !== null) {
    const target = match.racers[bot.targetId];
    if (target && !target.eliminated && target.respawn <= 0) {
      const tx = target.kart.x - kart.x;
      const tz = target.kart.z - kart.z;
      const dist = Math.hypot(tx, tz);
      const aim = (tx * Math.sin(kart.yaw) + tz * Math.cos(kart.yaw)) / Math.max(1, dist);
      if (dist > 6 && dist < 24 && aim > 0.92 && kart.speed > 12) trick = true;
    }
  }

  return {
    throttle: reversing ? 0 : 1,
    brake: reversing ? 1 : 0,
    steer: reversing ? -steer : steer,
    handbrake: !reversing && Math.abs(err) > 1.15 && kart.speed > 16,
    trick,
    use,
  };
}
