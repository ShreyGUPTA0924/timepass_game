// Heavy armored battle rigs with front spears, plows, buzzsaws & roof cannons.
import * as THREE from 'three';
import { WHEEL_STYLES } from './shared/karts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildArenaKartModel({ type = 'juggernaut', paint = '#e8352e', trim = '#ffc83d', suit = '#2456c9', helmet = '', number = '7', wheels = 'offroad', flame = 'fire' } = {}) {
  const std = (color, roughness = 0.5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mat = {
    paint: std(paint, 0.3, 0.2),
    trim: std(trim, 0.3, 0.2),
    helmet: std(helmet || paint, 0.25, 0.2),
    white: std('#f7f5ee', 0.35),
    black: std('#1a1c22', 0.65),
    rubber: std('#202228', 0.9),
    metal: std('#cdd4dc', 0.22, 0.92),
    steel: std('#7c8590', 0.35, 0.85),
    suit: std(suit, 0.8),
    visor: std('#101a2c', 0.08, 0.6),
    glow: new THREE.MeshStandardMaterial({ color: trim, emissive: trim, emissiveIntensity: 0.9, roughness: 0.3 }),
  };

  const kart = new THREE.Group();
  const add = (parent, geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
  };
  const box = (w, h, d, r = 0.05) => new THREE.RoundedBoxGeometry(w, h, d, 2, r);
  const cyl = (r, h, n = 14) => new THREE.CylinderGeometry(r, r, h, n);
  const cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);
  const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(8, pts.length * 3), r, 7, false);

  const spec = RIGS[type]({ kart, add, box, cyl, cone, tube, mat });

  const steering = new THREE.Group();
  steering.name = 'steering';
  steering.position.set(...spec.steering);
  steering.rotation.x = -0.9;
  add(steering, new THREE.TorusGeometry(0.16, 0.03, 8, 20), mat.black);
  kart.add(steering);

  const driver = new THREE.Group();
  driver.name = 'driver';
  driver.position.set(...spec.driver);
  add(driver, new THREE.CapsuleGeometry(0.22, 0.26, 5, 12), mat.suit, 0, 0.32, 0);
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.8, 0.02);
  add(head, new THREE.SphereGeometry(0.27, 18, 14), mat.helmet);
  add(head, box(0.26, 0.1, 0.12, 0.03), mat.visor, 0, 0.02, 0.21);
  driver.add(head);
  kart.add(driver);

  const wStyle = WHEEL_STYLES[wheels] ?? WHEEL_STYLES.offroad;
  for (const [name, x, z, r, w] of [['back-left', 1, 0, 2], ['back-right', -1, 0, 2], ['front-left', 1, 1, 0], ['front-right', -1, 1, 0]].map(([n, side, front]) => {
    const [px, pz, pr, pw] = front ? spec.front : spec.back;
    return [n, side * px, pz, pr, pw];
  })) {
    const wheel = new THREE.Group();
    wheel.name = `wheel-${name}`;
    wheel.position.set(x, r, z);
    add(wheel, cyl(r, w, 18), mat.rubber, 0, 0, 0, 0, 0, Math.PI / 2);
    add(wheel, cyl(r * 0.55, w + 0.04, 14), wStyle.rim === 'glow' ? mat.glow : mat.metal, 0, 0, 0, 0, 0, Math.PI / 2);
    // Spiked wheel hub!
    add(wheel, cone(r * 0.24, 0.34, 8), mat.steel, Math.sign(x) * (w / 2 + 0.14), 0, 0, 0, 0, -Math.sign(x) * Math.PI / 2);
    kart.add(wheel);
  }

  bake(kart);
  kart.scale.setScalar(spec.scale);
  const model = new THREE.Group();
  model.add(kart);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
  });
  model.userData = {
    exhausts: spec.exhausts.map((p) => p.map((v) => v * spec.scale)),
    wheelRadius: spec.back[2] * spec.scale,
    flagAt: spec.flag.map((v) => v * spec.scale),
    flame,
  };
  return model;
}

const RIGS = {
  /** Twin-spear bulldozer plow & heavy steel armor skirts. */
  juggernaut({ kart, add, box, cyl, cone, tube, mat }) {
    add(kart, box(1.3, 0.36, 2.4, 0.08), mat.paint, 0, 0.48, 0);
    add(kart, box(1.48, 0.28, 1.8, 0.06), mat.steel, 0, 0.42, 0.1);
    // Angled heavy front battering plow.
    add(kart, box(1.75, 0.56, 0.22, 0.04), mat.steel, 0, 0.44, 1.48, -0.25);
    for (const s of [-1, 1]) {
      // Twin massive forward steel spears!
      add(kart, cone(0.16, 1.25, 10), mat.metal, s * 0.52, 0.46, 2.02, Math.PI / 2);
      add(kart, cyl(0.08, 0.9, 10), mat.metal, s * 0.45, 1.15, -0.95);
      add(kart, tube([V(s * 0.52, 0.65, 0.55), V(s * 0.48, 1.55, -0.1), V(s * 0.5, 0.68, -0.95)], 0.06), mat.steel);
    }
    add(kart, cone(0.14, 0.9, 10), mat.trim, 0, 0.5, 1.92, Math.PI / 2);
    return {
      scale: 1.14, flag: [0.55, 0.66, -1.05], steering: [0, 0.92, 0.32], driver: [0, 0.6, -0.18],
      back: [0.85, -0.78, 0.46, 0.46], front: [0.85, 0.85, 0.42, 0.4],
      exhausts: [[0.45, 1.62, -0.98], [-0.45, 1.62, -0.98]],
    };
  },

  /** Fast jousting interceptor with a long central lance spear & missile pods. */
  striker({ kart, add, box, cyl, cone, mat }) {
    add(kart, box(0.95, 0.26, 2.35, 0.08), mat.paint, 0, 0.38, 0);
    add(kart, box(1.25, 0.22, 1.1, 0.06), mat.trim, 0, 0.44, -0.1);
    // Long central chrome jousting spear!
    add(kart, cyl(0.08, 1.0, 10), mat.steel, 0, 0.4, 1.55, Math.PI / 2);
    add(kart, cone(0.19, 1.15, 12), mat.metal, 0, 0.4, 2.55, Math.PI / 2);
    for (const s of [-1, 1]) {
      // Side spikes & twin shoulder missile pods.
      add(kart, cone(0.11, 0.75, 8), mat.metal, s * 0.56, 0.36, 1.45, Math.PI / 2);
      add(kart, box(0.28, 0.28, 0.65, 0.05), mat.steel, s * 0.58, 0.72, -0.45);
      add(kart, cyl(0.09, 0.5, 10), mat.trim, s * 0.58, 0.72, -0.1, Math.PI / 2);
      add(kart, cyl(0.07, 0.6, 10), mat.metal, s * 0.28, 0.5, -1.35, Math.PI / 2);
    }
    return {
      scale: 1.12, flag: [0.42, 0.5, -1.1], steering: [0, 0.76, 0.34], driver: [0, 0.46, -0.14],
      back: [0.76, -0.82, 0.38, 0.42], front: [0.74, 0.88, 0.33, 0.34],
      exhausts: [[0.28, 0.5, -1.65], [-0.28, 0.5, -1.65]],
    };
  },

  /** Heavy 4x4 siege truck with armored cab & roof cannon turret. */
  mortar({ kart, add, box, cyl, cone, mat }) {
    add(kart, box(1.28, 0.42, 2.25, 0.08), mat.paint, 0, 0.54, 0);
    add(kart, box(1.18, 0.55, 1.05, 0.08), mat.steel, 0, 0.98, 0.15);
    // Overhead heavy cannon turret!
    add(kart, cyl(0.38, 0.32, 14), mat.trim, 0, 1.38, -0.2);
    add(kart, cyl(0.14, 1.35, 14), mat.black, 0, 1.48, 0.45, Math.PI / 2 - 0.12);
    add(kart, box(1.45, 0.24, 0.2, 0.04), mat.steel, 0, 0.44, 1.26);
    for (const s of [-1, 1]) {
      add(kart, cone(0.13, 0.7, 10), mat.metal, s * 0.48, 0.46, 1.65, Math.PI / 2);
      add(kart, cyl(0.08, 0.8, 10), mat.metal, s * 0.46, 1.2, -0.95);
    }
    return {
      scale: 1.12, flag: [0.54, 0.7, -1.0], steering: [0, 0.94, 0.38], driver: [0, 0.68, 0.05],
      back: [0.84, -0.76, 0.45, 0.44], front: [0.84, 0.82, 0.42, 0.38],
      exhausts: [[0.46, 1.6, -0.95], [-0.46, 1.6, -0.95]],
    };
  },

  /** Agile Mad-Max roll-cage buggy with front spinning buzzsaw & harpoon spikes. */
  sawblade({ kart, add, box, cyl, cone, tube, mat }) {
    add(kart, box(0.92, 0.22, 2.05, 0.06), mat.paint, 0, 0.38, 0);
    // Front spinning-style buzzsaw disc + twin harpoon spears!
    add(kart, cyl(0.68, 0.08, 16), mat.metal, 0, 0.42, 1.48);
    add(kart, cyl(0.22, 0.12, 12), mat.trim, 0, 0.42, 1.48);
    for (const s of [-1, 1]) {
      add(kart, cone(0.12, 0.95, 8), mat.metal, s * 0.46, 0.46, 1.68, Math.PI / 2);
      add(kart, tube([V(s * 0.36, 0.48, 0.85), V(s * 0.44, 1.38, 0.22), V(s * 0.42, 1.42, -0.55), V(s * 0.4, 0.62, -1.0)], 0.05), mat.trim);
      add(kart, cyl(0.07, 0.65, 10), mat.metal, s * 0.32, 0.82, -1.15, -0.4);
    }
    return {
      scale: 1.14, flag: [0.44, 0.62, -0.98], steering: [0, 0.82, 0.3], driver: [0, 0.48, -0.18],
      back: [0.78, -0.74, 0.42, 0.38], front: [0.76, 0.8, 0.36, 0.32],
      exhausts: [[0.32, 1.12, -1.32], [-0.32, 1.12, -1.32]],
    };
  },
};

function bake(group) {
  const finishes = new Map();
  for (const child of [...group.children]) {
    if (child.isGroup) {
      bake(child);
      continue;
    }
    const { material } = child;
    if (material.map) continue;
    const finish = material.emissiveIntensity > 0 ? 'glow' : material.roughness > 0.55 ? 'matte' : material.metalness > 0.5 ? 'metal' : 'gloss';
    if (!finishes.has(finish)) finishes.set(finish, []);
    const list = finishes.get(finish);
    child.updateMatrix();
    const g = (child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone()).applyMatrix4(child.matrix);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) material.color.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.deleteAttribute('uv');
    list.push(g);
    group.remove(child);
  }
  for (const [finish, list] of finishes) group.add(new THREE.Mesh(THREE.mergeGeometries(list), FINISHES[finish]));
}

const FINISHES = {
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }),
  gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.15, side: THREE.DoubleSide }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.88, side: THREE.DoubleSide }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
};
