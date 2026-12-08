// Battle Arena layouts: circular bowl arenas with tactical obstacles, jump ramps, boost pads & crates.
export const ARENAS = [
  {
    id: 'colosseum',
    name: 'Scrapyard Colosseum',
    blurb: 'Steel-walled battle dome with concrete pillars, central jump ramp & scrap crates',
    radius: 92,
    centerRamp: { radius: 14, height: 3.4 },
    obstacles: [
      { kind: 'pillar', x: 34, z: 0, r: 4.5, h: 12 },
      { kind: 'pillar', x: -34, z: 0, r: 4.5, h: 12 },
      { kind: 'pillar', x: 0, z: 34, r: 4.5, h: 12 },
      { kind: 'pillar', x: 0, z: -34, r: 4.5, h: 12 },
      { kind: 'crate', x: 42, z: 42, r: 5.2, h: 5 },
      { kind: 'crate', x: -42, z: 42, r: 5.2, h: 5 },
      { kind: 'crate', x: 42, z: -42, r: 5.2, h: 5 },
      { kind: 'crate', x: -42, z: -42, r: 5.2, h: 5 },
    ],
    pads: [
      { x: 0, z: 22, yaw: 0 },
      { x: 0, z: -22, yaw: Math.PI },
      { x: 22, z: 0, yaw: -Math.PI / 2 },
      { x: -22, z: 0, yaw: Math.PI / 2 },
    ],
    crates: [
      [0, 0], [22, 22], [-22, 22], [22, -22], [-22, -22],
      [60, 0], [-60, 0], [0, 60], [0, -60],
    ],
    repairs: [
      [48, 0], [-48, 0], [0, 48], [0, -48],
    ],
    barrels: [
      [18, 18], [-18, 18], [18, -18], [-18, -18], [52, -26], [-52, 26],
    ],
    theme: {
      sky: { horizon: '#f3d0a8', zenith: '#446e99', sun: [0.4, 0.45, -0.5], sunColor: '#ffe2b0' },
      fog: ['#c8b39a', 95, 360],
      floor: '#5d5f66',
      wall: '#3c434d',
      accent: '#ff8a1f',
      pillar: '#8c8376',
      crate: '#9c4c2e',
      menu: '#d9793f',
    },
  },
  {
    id: 'thunderdome',
    name: 'Neon Thunderdome',
    blurb: 'Cyber-night circular arena with glowing pylons & high-speed boosts',
    radius: 96,
    centerRamp: { radius: 15, height: 3.6 },
    obstacles: [
      { kind: 'pillar', x: 28, z: 28, r: 4.2, h: 14 },
      { kind: 'pillar', x: -28, z: 28, r: 4.2, h: 14 },
      { kind: 'pillar', x: 28, z: -28, r: 4.2, h: 14 },
      { kind: 'pillar', x: -28, z: -28, r: 4.2, h: 14 },
      { kind: 'pillar', x: 56, z: 0, r: 4.6, h: 12 },
      { kind: 'pillar', x: -56, z: 0, r: 4.6, h: 12 },
    ],
    pads: [
      { x: 0, z: 54, yaw: Math.PI },
      { x: 0, z: -54, yaw: 0 },
      { x: 38, z: 0, yaw: Math.PI / 2 },
      { x: -38, z: 0, yaw: -Math.PI / 2 },
    ],
    crates: [
      [0, 0], [0, 32], [0, -32], [28, 0], [-28, 0],
      [46, 46], [-46, 46], [46, -46], [-46, -46],
    ],
    repairs: [
      [0, 70], [0, -70], [70, 0], [-70, 0],
    ],
    barrels: [
      [16, 40], [-16, -40], [40, -16], [-40, 16], [62, 32], [-62, -32],
    ],
    theme: {
      sky: { horizon: '#4c2270', zenith: '#0b0822', sun: [0.3, 0.5, 0.7], sunColor: '#8f7bff', stars: 0.9 },
      fog: ['#2b1a46', 90, 340],
      floor: '#2b2842',
      wall: '#19142e',
      accent: '#22e6ff',
      pillar: '#4c3f7a',
      crate: '#ff2f92',
      menu: '#7a3fd8',
      neon: true,
    },
  },
  {
    id: 'pit',
    name: 'Magma Forge',
    blurb: 'Volcanic stone ring with obsidian pillars, lava rim & explosive brawls',
    radius: 88,
    centerRamp: { radius: 13, height: 3.2 },
    obstacles: [
      { kind: 'pillar', x: 30, z: 18, r: 4.8, h: 13 },
      { kind: 'pillar', x: -30, z: 18, r: 4.8, h: 13 },
      { kind: 'pillar', x: 30, z: -18, r: 4.8, h: 13 },
      { kind: 'pillar', x: -30, z: -18, r: 4.8, h: 13 },
      { kind: 'crate', x: 0, z: 48, r: 5.0, h: 6 },
      { kind: 'crate', x: 0, z: -48, r: 5.0, h: 6 },
    ],
    pads: [
      { x: 20, z: 0, yaw: Math.PI / 2 },
      { x: -20, z: 0, yaw: -Math.PI / 2 },
      { x: 0, z: 26, yaw: 0 },
      { x: 0, z: -26, yaw: Math.PI },
    ],
    crates: [
      [0, 0], [45, 0], [-45, 0], [24, 42], [-24, 42], [24, -42], [-24, -42],
    ],
    repairs: [
      [58, 28], [-58, 28], [58, -28], [-58, -28],
    ],
    barrels: [
      [20, 22], [-20, -22], [20, -22], [-20, 22], [44, 0], [-44, 0],
    ],
    theme: {
      sky: { horizon: '#ff6f3c', zenith: '#261022', sun: [0.3, 0.3, -0.6], sunColor: '#ffb35c', stars: 0.4 },
      fog: ['#61221e', 85, 330],
      floor: '#41373a',
      wall: '#281f22',
      accent: '#ff521b',
      pillar: '#2d2225',
      crate: '#ff6a10',
      menu: '#ff521b',
      lava: true,
    },
  },
];

/** Height & slope of the circular arena floor (bowl rim + central jump mound). */
export function arenaFloorAt(arena, x, z) {
  const r = Math.hypot(x, z);
  let y = 0;
  // Gentle sloped outer bowl near the wall.
  if (r > arena.radius - 18) {
    const t = Math.min(1, (r - (arena.radius - 18)) / 18);
    y += t * t * 3.8;
  }
  // Raised cosine jump dome in the center.
  const cr = arena.centerRamp;
  if (cr && r < cr.radius) {
    y += (cr.height / 2) * (1 + Math.cos((r / cr.radius) * Math.PI));
  }
  return y;
}
