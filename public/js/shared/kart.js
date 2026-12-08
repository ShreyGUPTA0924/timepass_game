// Realistic-feeling arcade kart physics: weight transfer, progressive tire slip,
// aero drag, suspension travel, drifting mini-turbos, jump tricks, weather & fuel.
import { poseAt, project, surface, within } from './track.js';

export const STEP = 1 / 120;

export const TUNING = {
  maxSpeed: 40, // 120 km/h on the dial
  accel: 25,
  brake: 48,
  reverseSpeed: 11,
  coastDrag: 0.38, // tire rolling resistance
  aeroDrag: 0.00042, // quadratic air drag (~v^2)
  steerRate: 1.75, // radians per second at full lock
  steerResponse: 9.5, // how fast the front wheels follow the stick
  grip: 9.2,
  driftGrip: 4.1, // lower lateral grip during power-slides
  driftDrag: 0.24, // keeps cornering speed high while drifting
  driftCharge: 1.0, // multiplier for mini-turbo build speed
  boostSpeed: 57,
  boostAccel: 75,
  padBoost: 0.9,
  offroadSpeed: 18,
  offroadDrag: 1.9,
  wallBounce: 0.25,
  gravity: 27,
  handbrake: 27, // how hard straight-line handbrake slows a moving kart
  handbrakeGrip: 3, // low, so the back steps out
  donutRate: 3, // turn rate of a burnout at full lock
  hillEffect: 1.1, // how much climbing lowers the top speed, and descending raises it
  fuelBurn: 1.45, // % per second at full throttle (~68s flat-out before needing a refill)
  fuelEnabled: 1,
  limpFactor: 0.52, // speed/accel multiplier when fuel hits 0
  weight: 1,
  crosswind: 0,
  headwind: 0,
};

/** A burnout pays a launch boost between these many seconds; after that the tyres overheat. */
export const BURNOUT = { ready: 0.7, best: 1.5, hot: 2.3 };

/** Drift mini-turbo thresholds (seconds of sliding). */
export const DRIFT = { tier1: 0.65, tier2: 1.35, tier3: 2.2 };

const OUT_OF_CONTROL = { throttle: 0, brake: 0, steer: 0 };
const KART_RADIUS = 1.1;
const EDGE = 0.9; // how far past the road you can be before falling off an open edge
const FALL_TIME = 1.25;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createKart(track, distance = -8, lateral = 0) {
  const p = poseAt(track, distance, lateral);
  return {
    x: p.x, y: p.y, z: p.z, yaw: p.yaw, vx: 0, vy: 0, vz: 0,
    air: false, // off the ground
    airTime: 0,
    landed: 0, // impact speed of a landing this step
    fall: 0, // seconds since falling off the road
    rescued: false, // put back on the road this step
    steer: 0, speed: 0, yawRate: 0,
    longAccel: 0, // longitudinal acceleration (for weight transfer)
    susp: 0, suspVel: 0, // vertical suspension bounce
    boost: 0, // seconds left
    burning: false, // doing a burnout right now
    burnout: 0, // seconds of it so far
    launched: 0, // strength of a burnout launch this step, 0..1
    launch: 0, // seconds left of laying rubber after one
    drifting: 0, // -1 left, 0 none, +1 right
    driftTime: 0,
    driftTier: 0, // 0..3
    driftBoost: 0, // tier released this step (0..3)
    tricking: 0, // animation timer for mid-air flip
    tricked: false,
    trickBoost: 0, // 1 if landed a trick this step
    draft: 0, // slipstream meter 0..1
    drafting: false,
    frozen: 0, // cryo slow remaining
    star: 0, // overdrive star remaining
    fuel: 100, // 0..100 %
    refueling: false,
    padHit: false, // got a new boost from a pad this step
    spin: 0, spinTotal: 1, // seconds left of spinning out
    safe: 0, // seconds during which nothing can hit it
    offroad: false,
    skidding: false, // braking hard or sliding enough to smoke/squeal
    hit: 0, // impact speed of a wall touched this step
    road: locate(track, p.x, p.z, Math.floor((((distance / track.step) % track.count) + track.count) % track.count)),
  };
}

/** Where a point is on the road, with the surface there. */
export function locate(track, x, z, hint) {
  const road = project(track, x, z, hint);
  return Object.assign(road, surface(track, road.distance, road.lateral));
}

/** Put the kart back on the centre line, stopped, preserving spin/safe/fuel. */
export function resetKart(kart, track) {
  const { spin, spinTotal, safe, fuel, star } = kart;
  Object.assign(kart, createKart(track, kart.road.distance), { spin, spinTotal, safe, fuel, star });
}

export const overheated = (kart) => kart.burnout > BURNOUT.hot;

/**
 * Charge a burnout, or pay it out when the handbrake is let go with the throttle still down.
 */
export function stepBurnout(kart, input, standing, dt) {
  kart.launched = 0;
  kart.burning = Boolean(input.handbrake && input.throttle > 0 && standing && kart.fuel > 0);
  if (kart.burning) {
    kart.burnout += dt;
    return;
  }
  if (kart.burnout >= BURNOUT.ready && !overheated(kart) && !input.handbrake && input.throttle > 0 && kart.fuel > 0) {
    kart.launched = 0.5 + 0.5 * Math.min(1, (kart.burnout - BURNOUT.ready) / (BURNOUT.best - BURNOUT.ready));
    kart.boost = Math.max(kart.boost, 0.75 * kart.launched);
    kart.launch = 0.7;
  }
  kart.burnout = 0;
}

/** input: { throttle 0..1, brake 0..1, steer -1 (left)..1 (right), handbrake boolean, trick boolean } */
export function stepKart(kart, input, track, tuning = TUNING, dt = STEP) {
  const t = tuning;
  kart.hit = 0;
  kart.padHit = false;
  kart.rescued = false;
  kart.landed = 0;
  kart.driftBoost = 0;
  kart.trickBoost = 0;
  kart.refueling = false;
  kart.safe = Math.max(0, kart.safe - dt);
  kart.launch = Math.max(0, kart.launch - dt);
  kart.frozen = Math.max(0, kart.frozen - dt);
  kart.star = Math.max(0, kart.star - dt);
  kart.tricking = Math.max(0, kart.tricking - dt);

  // Suspension spring-damper recovery.
  kart.suspVel += (-180 * kart.susp - 18 * kart.suspVel) * dt;
  kart.susp = clamp(kart.susp + kart.suspVel * dt, -0.35, 0.35);

  if (kart.fall > 0) {
    kart.drifting = 0;
    kart.driftTime = 0;
    kart.driftTier = 0;
    fallDown(kart, track, t, dt);
    return;
  }
  if (kart.spin > 0) {
    kart.spin = Math.max(0, kart.spin - dt);
    kart.drifting = 0;
    kart.driftTime = 0;
    kart.driftTier = 0;
    input = OUT_OF_CONTROL;
    const slow = Math.exp(-2.2 * dt);
    kart.vx *= slow;
    kart.vz *= slow;
  }

  // Mid-air jump trick!
  if (kart.air) {
    kart.airTime += dt;
    if (!kart.tricked && (input.trick || (input.handbrake && kart.airTime > 0.1 && !kart.drifting)) && kart.y - kart.road.y > 0.45) {
      kart.tricked = true;
      kart.tricking = 0.52;
    }
  } else {
    kart.airTime = 0;
  }

  // Speed-sensitive steering response; frozen karts turn sluggishly.
  const steerFactor = kart.frozen > 0 ? 0.6 : 1;
  kart.steer += (input.steer * steerFactor - kart.steer) * Math.min(1, t.steerResponse * dt);

  let fx = Math.sin(kart.yaw);
  let fz = Math.cos(kart.yaw);
  let forward = kart.vx * fx + kart.vz * fz;

  const standing = !kart.air && kart.boost <= 0 && Math.hypot(kart.vx, kart.vz) < 3.5;
  stepBurnout(kart, input, standing, dt);
  if (kart.burning) {
    if (t.fuelEnabled) kart.fuel = Math.max(0, kart.fuel - t.fuelBurn * 1.5 * dt);
    spinWheels(kart, t, dt);
    settle(kart, track, t, dt);
    return;
  }

  // Drifting vs straight-line handbrake.
  const wantDrift = !kart.air && kart.spin <= 0 && input.handbrake && kart.fuel > 0;
  if (wantDrift && (kart.drifting !== 0 || (forward > 12 && Math.abs(input.steer) > 0.2))) {
    if (kart.drifting === 0) kart.drifting = Math.sign(input.steer);
    kart.driftTime += dt * (t.driftCharge ?? 1) * (0.75 + 0.5 * Math.abs(input.steer));
    kart.driftTier = kart.driftTime >= DRIFT.tier3 ? 3 : kart.driftTime >= DRIFT.tier2 ? 2 : kart.driftTime >= DRIFT.tier1 ? 1 : 0;
  } else {
    if (kart.drifting !== 0 && !kart.air && kart.driftTier > 0 && kart.fuel > 0) {
      const dur = [0, 0.55, 0.95, 1.45][kart.driftTier];
      kart.boost = Math.max(kart.boost, dur);
      kart.driftBoost = kart.driftTier;
    }
    kart.drifting = 0;
    kart.driftTime = 0;
    kart.driftTier = 0;
  }

  const sliding = !kart.drifting && input.handbrake && !kart.air && kart.boost <= 0 && Math.abs(forward) > 0.5;

  // Turning: speed-sensitive bite + drift arc modulation + weight transfer under braking.
  const bite = clamp(forward / 7, -1, 1);
  const weightFront = clamp(1 - kart.longAccel * 0.008, 0.85, 1.18);
  const highSpeedEase = 1 - 0.14 * clamp((Math.abs(forward) - 25) / 30, 0, 1);
  if (kart.drifting) {
    // Locked drift direction + counter/tighten control with steering stick.
    const driftSteer = kart.drifting * 0.72 + kart.steer * 0.55;
    kart.yawRate = -driftSteer * t.steerRate * 1.18 * bite;
  } else {
    kart.yawRate = -kart.steer * t.steerRate * bite * weightFront * highSpeedEase * (kart.air ? 0.5 : sliding ? 1.3 : 1);
  }
  kart.yaw += kart.yawRate * dt;
  fx = Math.sin(kart.yaw);
  fz = Math.cos(kart.yaw);

  // Tyres: progressive lateral grip with banking assist + weather traction.
  const speedBefore = Math.hypot(kart.vx, kart.vz);
  forward = kart.vx * fx + kart.vz * fz;
  let side = -kart.vx * fz + kart.vz * fx;
  const latGrip = (sliding ? t.handbrakeGrip : kart.drifting ? t.driftGrip : t.grip)
    * (kart.frozen > 0 ? 0.55 : 1)
    * (kart.offroad ? 0.75 : 1);
  // Banked turns naturally hold the kart against centrifugal slide.
  if (!kart.air && kart.road.bank) side -= t.gravity * kart.road.bank * 0.42 * dt;
  side *= Math.exp(-latGrip * dt);
  const speedAfter = Math.hypot(forward, side);
  if (speedAfter > 0.01) {
    const transfer = kart.drifting ? 0.96 : 0.92;
    const kept = (speedAfter + (speedBefore - speedAfter) * transfer) / speedAfter;
    forward *= kept;
    side *= kept;
  }

  // Fuel consumption & empty-tank limp mode (disabled on endless Test Straight).
  const useFuel = t.fuelEnabled && !track.straight;
  if (useFuel) {
    const rate = kart.star > 0 ? 0
      : kart.boost > 0 ? t.fuelBurn * 1.55
      : input.throttle > 0 ? t.fuelBurn * (0.35 + 0.65 * input.throttle)
      : t.fuelBurn * 0.1;
    kart.fuel = Math.max(0, kart.fuel - rate * dt);
    if (kart.fuel <= 0) kart.boost = 0;
  }
  const empty = useFuel && kart.fuel <= 0 && kart.star <= 0;
  const limp = empty ? t.limpFactor : 1;

  // Engine, brakes, aerodynamic drag, wind & hills.
  kart.boost = Math.max(0, kart.boost - dt);
  const boosting = (kart.boost > 0 || kart.star > 0) && !empty;
  const hill = kart.air ? 0 : rise(kart.road, fx, fz);
  const freezeCap = kart.frozen > 0 && kart.star <= 0 ? 0.68 : 1;
  const offroad = kart.offroad && kart.star <= 0;
  const baseTop = kart.star > 0 ? t.boostSpeed * 1.04 : boosting ? t.boostSpeed : offroad ? t.offroadSpeed : t.maxSpeed * limp * freezeCap;
  const top = baseTop * (1 - clamp(hill * t.hillEffect, -0.25, 0.25));

  const forwardBefore = forward;
  if (Math.abs(forward) > 1 || input.throttle > 0 || input.brake > 0) forward -= t.gravity * 0.3 * hill * dt;
  // Aerodynamic drag (~v^2) reduced while slipstreaming behind another kart.
  const aeroFactor = kart.drafting ? 0.68 : 1;
  forward -= Math.sign(forward) * forward * forward * t.aeroDrag * aeroFactor * dt;
  if (t.headwind) forward -= t.headwind * dt;
  if (t.crosswind && !kart.air) side += t.crosswind * dt;

  if (kart.air) {
    // No drive in the air.
  } else if (boosting) {
    const boostPull = kart.star > 0 ? t.boostAccel * 1.1 : t.boostAccel;
    if (forward < top) forward = Math.min(top, forward + boostPull * dt);
  } else if (sliding) {
    forward -= Math.sign(forward) * Math.min(Math.abs(forward), t.handbrake * dt);
  } else if (kart.drifting) {
    // Drifting keeps momentum with gentle corner scrubbing.
    const driftTop = top * 0.94;
    if (input.throttle > 0 && forward < driftTop) {
      forward = Math.min(driftTop, forward + t.accel * limp * 0.72 * dt);
    }
    forward *= Math.exp(-t.driftDrag * dt);
  } else if (input.handbrake) {
    forward *= Math.exp(-10 * dt);
  } else if (input.brake > 0) {
    if (forward > 0.5) forward = Math.max(0, forward - t.brake * input.brake * dt);
    else forward = Math.max(-t.reverseSpeed, forward - t.accel * 0.7 * input.brake * dt);
  } else if (input.throttle > 0 && Math.hypot(forward, side) < top) {
    const pull = t.accel * limp * freezeCap * input.throttle * (1.15 - 0.85 * Math.max(0, forward / top) ** 2);
    forward = Math.min(top, forward + pull * dt);
  } else if (input.throttle === 0) {
    forward *= Math.exp(-t.coastDrag * dt);
  }

  const total = Math.hypot(forward, side);
  if (total > top) {
    const eased = (top + (total - top) * Math.exp(-(offroad ? t.offroadDrag : 1.1) * dt)) / total;
    forward *= eased;
    side *= eased;
  }

  kart.longAccel = dt > 0 ? (forward - forwardBefore) / dt : 0;
  kart.skidding = !kart.air && (kart.launch > 0 || kart.drifting !== 0 || (!boosting && forward > 8 && (input.brake > 0.5 || sliding)));
  kart.vx = forward * fx - side * fz;
  kart.vz = forward * fz + side * fx;
  kart.x += kart.vx * dt;
  kart.z += kart.vz * dt;
  settle(kart, track, t, dt);
}

/** Wheels spinning, kart held: it only turns, around its front axle. */
function spinWheels(kart, t, dt) {
  const hold = Math.exp(-9 * dt);
  kart.vx *= hold;
  kart.vz *= hold;
  kart.x += kart.vx * dt;
  kart.z += kart.vz * dt;
  const reach = 0.95;
  const noseX = kart.x + Math.sin(kart.yaw) * reach;
  const noseZ = kart.z + Math.cos(kart.yaw) * reach;
  kart.yawRate = -kart.steer * t.donutRate;
  kart.yaw += kart.yawRate * dt;
  kart.x = noseX - Math.sin(kart.yaw) * reach;
  kart.z = noseZ - Math.cos(kart.yaw) * reach;
  kart.skidding = true;
}

/** After moving: find the road, the walls, the ground, boost pads and fuel pads. */
function settle(kart, track, t, dt) {
  if (track.straight) {
    if (kart.z >= track.length) {
      kart.z -= track.length;
      kart.road.index = 0;
    } else if (kart.z < 0) {
      kart.z += track.length;
      kart.road.index = track.count - 1;
    }
  }
  kart.road = locate(track, kart.x, kart.z, kart.road.index);
  const open = within(track, track.open, kart.road.distance);
  if (open && Math.abs(kart.road.lateral) > track.roadHalf + EDGE) {
    kart.fall = dt;
    kart.boost = 0;
    kart.air = true;
    return;
  }
  if (!open) collideWithWalls(kart, track, t);
  followGround(kart, t, dt);
  kart.offroad = !kart.air && Math.abs(kart.road.lateral) > track.roadHalf + 0.6;

  for (const pad of track.pads) {
    const dx = kart.x - pad.x;
    const dz = kart.z - pad.z;
    const along = Math.abs(dx * pad.tx + dz * pad.tz);
    const across = Math.abs(-dx * pad.tz + dz * pad.tx);
    if (!kart.air && Math.abs(kart.y - pad.y) < 2 && along < pad.halfLength && across < pad.halfWidth + 0.6 && kart.spin <= 0) {
      if (kart.boost < t.padBoost * 0.8) kart.padHit = true;
      kart.boost = Math.max(kart.boost, t.padBoost);
    }
  }

  for (const pad of track.fuelPads ?? []) {
    const dx = kart.x - pad.x;
    const dz = kart.z - pad.z;
    const along = Math.abs(dx * pad.tx + dz * pad.tz);
    const across = Math.abs(-dx * pad.tz + dz * pad.tx);
    if (!kart.air && Math.abs(kart.y - pad.y) < 2.2 && along < pad.halfLength && across < pad.halfWidth + 0.6) {
      kart.fuel = Math.min(100, kart.fuel + 60 * dt);
      kart.refueling = true;
    }
  }

  kart.speed = kart.vx * Math.sin(kart.yaw) + kart.vz * Math.cos(kart.yaw);
}

/** Rise per metre of the road surface in the direction (fx, fz). */
export function rise(road, fx, fz) {
  return road.slope * (fx * road.tx + fz * road.tz) + road.bank * (-fx * road.tz + fz * road.tx);
}

/** Stick to the road, unless it drops away faster than the kart would fall. */
function followGround(kart, t, dt) {
  const ground = kart.road.y;
  const groundRate = rise(kart.road, kart.vx, kart.vz);
  if (!kart.air && groundRate < kart.vy - t.gravity * dt * 1.15) {
    kart.air = true;
  }
  if (!kart.air) {
    kart.y = ground;
    kart.vy = groundRate;
    return;
  }
  kart.vy -= t.gravity * dt;
  kart.y += kart.vy * dt;
  if (kart.y <= ground) {
    kart.landed = groundRate - kart.vy;
    kart.suspVel -= clamp(kart.landed * 0.25, 0, 3.8);
    kart.y = ground;
    kart.vy = groundRate;
    kart.air = false;
    if (kart.tricked) {
      kart.tricked = false;
      kart.boost = Math.max(kart.boost, 0.65);
      kart.trickBoost = 1;
    }
  }
}

function fallDown(kart, track, t, dt) {
  kart.fall += dt;
  kart.vy -= t.gravity * dt;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.z += kart.vz * dt;
  kart.vx *= Math.exp(-0.8 * dt);
  kart.vz *= Math.exp(-0.8 * dt);
  if (kart.fall < FALL_TIME) return;
  const keptFuel = Math.max(20, kart.fuel);
  Object.assign(kart, createKart(track, kart.road.distance), { safe: 2.5, rescued: true, fuel: keptFuel });
}

function collideWithWalls(kart, track, t) {
  const { lateral, tx, tz, index } = kart.road;
  const limit = track.wallHalf - KART_RADIUS;
  if (Math.abs(lateral) <= limit) return;
  const sign = Math.sign(lateral);
  const nx = -tz * sign;
  const nz = tx * sign;
  const over = Math.abs(lateral) - limit;
  kart.x -= nx * over;
  kart.z -= nz * over;
  const out = kart.vx * nx + kart.vz * nz;
  if (out > 0) {
    const speed = Math.hypot(kart.vx, kart.vz);
    const scrub = 1 - 0.35 * (out / speed);
    kart.vx = (kart.vx - nx * out * (1 + t.wallBounce)) * scrub;
    kart.vz = (kart.vz - nz * out * (1 + t.wallBounce)) * scrub;
    kart.hit = out;
    const along = Math.sin(kart.yaw) * tx + Math.cos(kart.yaw) * tz >= 0 ? 1 : -1;
    const wallYaw = Math.atan2(tx * along, tz * along);
    const diff = Math.atan2(Math.sin(wallYaw - kart.yaw), Math.cos(wallYaw - kart.yaw));
    kart.yaw += diff * Math.min(0.25, 0.02 + out * 0.012);
  }
  kart.road = locate(track, kart.x, kart.z, index);
}
