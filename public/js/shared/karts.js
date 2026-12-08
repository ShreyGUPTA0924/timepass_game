// The karts to choose from and customization palettes.
// Numbers multiply the values in TUNING (kart.js).
import { TUNING } from './kart.js';

export const KARTS = {
  comet: {
    name: 'Comet',
    blurb: 'Balanced all-rounder with crisp steering and steady pace',
    maxSpeed: 1, accel: 1, steerRate: 1, boost: 1, offroadSpeed: 1, weight: 1, spinTime: 1,
    driftCharge: 1, fuelBurn: 1, aero: 1, pitch: 1,
  },
  zipper: {
    name: 'Zipper',
    blurb: 'Lowest top speed, but leaps off the line, darts through corners and boosts hardest',
    maxSpeed: 0.91, accel: 1.9, steerRate: 1.16, boost: 1.075, offroadSpeed: 1, weight: 0.7, spinTime: 1,
    driftCharge: 1.15, fuelBurn: 0.88, aero: 1.04, pitch: 1.18,
  },
  javelin: {
    name: 'Javelin',
    blurb: 'Searing straight-line velocity with sleek aero, slower off the mark',
    maxSpeed: 1.08, accel: 0.56, steerRate: 0.92, boost: 0.955, offroadSpeed: 0.9, weight: 1, spinTime: 1,
    driftCharge: 0.95, fuelBurn: 1.08, aero: 0.88, pitch: 1.06,
  },
  rhino: {
    name: 'Rhino',
    blurb: 'Heavyweight bruiser: shoves rivals, shrugs off hits and loves the rough',
    maxSpeed: 1.03, accel: 0.78, steerRate: 0.94, boost: 0.965, offroadSpeed: 1.55, weight: 1.8, spinTime: 0.65,
    driftCharge: 0.9, fuelBurn: 1.16, aero: 1.12, pitch: 0.8,
  },
  viper: {
    name: 'Viper GT',
    blurb: 'Drift coupe: charges mini-turbos fast and holds speed through wide slides',
    maxSpeed: 1.01, accel: 1.12, steerRate: 1.08, boost: 1.01, offroadSpeed: 0.94, weight: 0.92, spinTime: 0.9,
    driftCharge: 1.32, fuelBurn: 1.02, aero: 0.94, pitch: 1.1,
  },
  baja: {
    name: 'Baja Buggy',
    blurb: 'All-terrain rally racer: masters mud, snow and jumps while sipping fuel',
    maxSpeed: 0.99, accel: 1.28, steerRate: 1.04, boost: 1.015, offroadSpeed: 1.65, weight: 1.35, spinTime: 0.8,
    driftCharge: 1.06, fuelBurn: 0.82, aero: 1.05, pitch: 0.92,
  },
  apex: {
    name: 'Apex GP',
    blurb: 'Open-wheel track weapon: highest peak speed and sharp bite, light & thirsty',
    maxSpeed: 1.085, accel: 0.72, steerRate: 1.12, boost: 0.945, offroadSpeed: 0.82, weight: 0.76, spinTime: 1.1,
    driftCharge: 1.1, fuelBurn: 1.15, aero: 0.84, pitch: 1.22,
  },
};

export const WHEEL_STYLES = {
  classic: { name: 'Classic', rim: 'trim' },
  sport: { name: 'Alloy Multi', rim: 'metal' },
  offroad: { name: 'Knobbly', rim: 'dark', knobbly: true },
  neon: { name: 'Neon Rim', rim: 'glow' },
};

export const FLAME_STYLES = {
  fire: { name: 'Blaze Orange', outer: '#ff6a10', inner: '#ffe9a0' },
  plasma: { name: 'Plasma Cyan', outer: '#1fb8ff', inner: '#e0faff' },
  toxic: { name: 'Nitro Lime', outer: '#3dff70', inner: '#ecffd6' },
  violet: { name: 'Hyper Violet', outer: '#b44dff', inner: '#f8dcff' },
};

export const PAINT_PALETTE = [
  '#e8352e', '#ff7a1f', '#ffc83d', '#3fb950', '#1f8a5b', '#22e6ff',
  '#2456c9', '#8a4fd8', '#f25fa5', '#f4f1e8', '#2b2f3a', '#16324a',
];

export const DEFAULT_CUSTOM = {
  paint: '',
  trim: '',
  helmet: '',
  wheels: 'classic',
  flame: 'fire',
  number: '7',
};

const HEX = /^#[0-9a-f]{6}$/i;
export function sanitizeCustom(raw = {}) {
  const num = String(raw.number ?? '7').replace(/[^0-9A-Z]/gi, '').slice(0, 2).toUpperCase() || '7';
  return {
    paint: HEX.test(raw.paint ?? '') ? raw.paint.toLowerCase() : '',
    trim: HEX.test(raw.trim ?? '') ? raw.trim.toLowerCase() : '',
    helmet: HEX.test(raw.helmet ?? '') ? raw.helmet.toLowerCase() : '',
    wheels: Object.hasOwn(WHEEL_STYLES, raw.wheels) ? raw.wheels : 'classic',
    flame: Object.hasOwn(FLAME_STYLES, raw.flame) ? raw.flame : 'fire',
    number: num,
  };
}

/** 0..1 bars for the menu. */
export function statBars(key) {
  const k = KARTS[key];
  const bar = (v, low, high) => Math.max(0.12, Math.min(1, (v - low) / (high - low)));
  return {
    Speed: bar(k.maxSpeed, 0.88, 1.12),
    Acceleration: bar(k.accel, 0.3, 2),
    Handling: bar(k.steerRate, 0.85, 1.18),
    Boost: bar(k.boost, 0.9, 1.12),
    Drift: bar(k.driftCharge ?? 1, 0.85, 1.35),
    Weight: bar(k.weight, 0.4, 1.9),
  };
}

/** Write a kart's numbers into `tuning`, following any live changes to TUNING and weather. */
export function applyKart(tuning, key, pace = 1, weather = null) {
  const k = KARTS[key] ?? KARTS.comet;
  const wTop = weather?.topSpeed ?? 1;
  const wAcc = weather?.accel ?? 1;
  const wBrk = weather?.brake ?? 1;
  const wGrip = weather?.grip ?? 1;
  const wOff = weather?.offroad ?? 1;
  const wDrift = weather?.driftCharge ?? 1;
  tuning.maxSpeed = TUNING.maxSpeed * k.maxSpeed * pace * wTop;
  tuning.boostSpeed = TUNING.boostSpeed * k.boost * (0.5 + 0.5 * wTop);
  tuning.accel = TUNING.accel * k.accel * wAcc;
  tuning.brake = TUNING.brake * wBrk;
  tuning.steerRate = TUNING.steerRate * k.steerRate;
  tuning.offroadSpeed = TUNING.offroadSpeed * k.offroadSpeed * wOff;
  tuning.grip = TUNING.grip * wGrip;
  tuning.driftGrip = TUNING.driftGrip * (0.7 + 0.3 * wGrip);
  tuning.handbrakeGrip = TUNING.handbrakeGrip * wGrip;
  tuning.driftCharge = (k.driftCharge ?? 1) * wDrift;
  tuning.fuelBurn = TUNING.fuelBurn * (k.fuelBurn ?? 1);
  tuning.aeroDrag = TUNING.aeroDrag * (k.aero ?? 1);
  tuning.weight = k.weight;
}
