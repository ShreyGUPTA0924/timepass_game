// Heavy armored battle rigs built for vehicular combat with front spears, plows & roof cannons.
export const ARENA_KARTS = {
  juggernaut: {
    name: 'Iron Juggernaut',
    blurb: 'Twin-spear bulldozer plow: massive armor & devastating head-on ram',
    maxHp: 145,
    maxSpeed: 0.94,
    accel: 0.88,
    steerRate: 0.94,
    boost: 1.0,
    weight: 1.9,
    ramDamage: 1.38,
    weaponPower: 1.0,
    pitch: 0.78,
  },
  striker: {
    name: 'Lancer GT',
    blurb: 'High-speed interceptor with extended front jousting lance & fast turns',
    maxSpeed: 1.08,
    maxHp: 100,
    accel: 1.15,
    steerRate: 1.12,
    boost: 1.08,
    weight: 1.05,
    ramDamage: 1.2,
    weaponPower: 0.95,
    pitch: 1.1,
  },
  mortar: {
    name: 'Siege Rig',
    blurb: 'Armored 4x4 war truck with heavy cannon turret & explosive firepower',
    maxHp: 130,
    maxSpeed: 0.98,
    accel: 0.96,
    steerRate: 0.98,
    boost: 0.98,
    weight: 1.6,
    ramDamage: 1.12,
    weaponPower: 1.25,
    pitch: 0.86,
  },
  sawblade: {
    name: 'Ripper Buggy',
    blurb: 'Agile cage buggy with spinning buzzsaw spear & rapid acceleration',
    maxHp: 105,
    maxSpeed: 1.02,
    accel: 1.45,
    steerRate: 1.18,
    boost: 1.1,
    weight: 1.1,
    ramDamage: 1.15,
    weaponPower: 1.05,
    pitch: 1.16,
  },
};

export function arenaStatBars(key) {
  const k = ARENA_KARTS[key];
  const bar = (v, low, high) => Math.max(0.15, Math.min(1, (v - low) / (high - low)));
  return {
    Armor: bar(k.maxHp, 85, 150),
    Speed: bar(k.maxSpeed, 0.88, 1.12),
    Ram: bar(k.ramDamage, 0.95, 1.45),
    Firepower: bar(k.weaponPower, 0.88, 1.3),
    Weight: bar(k.weight, 0.8, 2.0),
  };
}
