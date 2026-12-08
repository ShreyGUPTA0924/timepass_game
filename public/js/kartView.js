// Draws a kart from physics state: suspension, tricks, drift sparks, custom flames, rain spray & fuel sparkles.
import * as THREE from 'three';
import { overheated, rise } from './shared/kart.js';
import { FLAME_STYLES } from './shared/karts.js';
import { createFlag } from './flags.js';

const flameMaterial = (color, opacity) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

const DRIFT_SPARK_COLORS = ['#fff', '#38c8ff', '#ff9d1e', '#d64dff'];

export function createKartView(model, flag, color) {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const tilt = new THREE.Group();
  tilt.add(model);
  root.add(tilt);
  const wheels = ['back-left', 'back-right', 'front-left', 'front-right'].map((n) => model.getObjectByName(`wheel-${n}`));
  for (const w of wheels) w.rotation.order = 'YXZ';
  const driver = model.getObjectByName('driver');
  const head = model.getObjectByName('head');
  const steering = model.getObjectByName('steering');

  const style = FLAME_STYLES[model.userData.flame] ?? FLAME_STYLES.fire;
  const flames = model.userData.exhausts.map((at) => {
    const flame = new THREE.Group();
    flame.position.set(...at);
    for (const [r, l, hex, opacity] of [[0.2, 1.7, style.outer, 0.78], [0.11, 1.0, style.inner, 0.95]]) {
      flame.add(new THREE.Mesh(new THREE.ConeGeometry(r, l, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -l / 2), flameMaterial(hex, opacity)));
    }
    tilt.add(flame);
    return flame;
  });

  const banner = createFlag(flag, color);
  banner.root.position.set(...model.userData.flagAt);
  tilt.add(banner.root);

  let slide = 0;
  let spin = 0;
  let wheelspin = 0;
  let lastSpeed = 0;
  let squat = 0;
  let roll = 0;
  let clock = 0;
  let pitch = 0;
  let lean = 0;
  return {
    root,
    setFlag: banner.set,
    update(kart, x, y, z, yaw, dt) {
      clock += dt;
      banner.update(kart, dt);
      root.position.set(x, y + 0.05 + (kart.susp ?? 0) * 0.45, z);
      const ease = 1 - Math.exp(-10 * dt);
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const climb = kart.air ? Math.max(-0.5, Math.min(0.35, kart.vy / Math.max(12, Math.abs(kart.speed)))) : rise(kart.road, fx, fz);
      const across = kart.air ? 0 : rise(kart.road, -fz, fx);
      pitch += (-Math.atan(climb) - pitch) * (1 - Math.exp(-(kart.air ? 4 : 16) * dt));
      lean += (-Math.atan(across) - lean) * (1 - Math.exp(-12 * dt));
      root.rotation.set(pitch, yaw, lean);

      const driftSlip = kart.drifting ? -kart.drifting * 0.28 : 0;
      slide += (-kart.steer * 0.09 * Math.min(1, Math.abs(kart.speed) / 20) + driftSlip - slide) * ease;
      const accel = dt > 0 ? (kart.speed - lastSpeed) / dt : 0;
      lastSpeed = kart.speed;
      const sink = kart.burning ? -0.05 : 0;
      squat += (sink + Math.max(-0.08, Math.min(0.08, -accel * 0.002)) - squat) * ease;
      roll += (kart.yawRate * Math.abs(kart.speed) * -0.0016 - roll) * ease;
      const spinning = kart.fall > 0 ? kart.fall * 3 : kart.spin > 0 ? (kart.spin / kart.spinTotal) ** 2 * Math.PI * 4 : 0;
      const trickFlip = kart.tricking > 0 ? (1 - kart.tricking / 0.52) * Math.PI * 2 : 0;
      tilt.rotation.set(squat - trickFlip, slide + spinning, roll);

      const speed = Math.abs(kart.speed);
      const buzz = kart.burning ? 0.035 : kart.air ? 0 : kart.offroad ? Math.min(1, speed / 10) * 0.08 : Math.min(1, speed / 40) * 0.008;
      tilt.position.y = Math.random() * buzz;
      spin += (kart.speed / model.userData.wheelRadius) * dt;
      if (kart.burning || kart.launch > 0) wheelspin += dt * 70;
      wheels.forEach((w, i) => {
        w.rotation.x = spin + (i < 2 ? wheelspin : 0);
        if (i > 1) w.rotation.y = -kart.steer * 0.45;
      });
      if (driver) {
        steering.rotation.z = kart.steer * 0.9;
        driver.rotation.z = kart.steer * 0.12 + Math.sin(clock * 31) * 0.004;
        head.rotation.set(Math.sin(clock * 27) * 0.012, -kart.steer * 0.4 - slide * 0.5, kart.steer * 0.1);
      }
      const flamesOn = kart.boost > 0 || kart.star > 0;
      for (const f of flames) {
        f.visible = flamesOn;
        if (!flamesOn) continue;
        const size = Math.min(1.2, 0.55 + Math.max(kart.boost, kart.star > 0 ? 0.9 : 0));
        f.scale.set(size, size, size * (0.75 + Math.random() * 0.5));
        if (kart.star > 0) f.children[0].material.color.setHSL((clock * 2.5) % 1, 1, 0.55);
      }
    },
  };
}

export function nameTag(name, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const c = canvas.getContext('2d');
  c.font = '700 40px "Trebuchet MS", sans-serif';
  const w = Math.min(250, c.measureText(name).width + 48);
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(128 - w / 2, 6, w, 52, 26);
  c.fill();
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(name, 128, 34, 214);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
  sprite.scale.set(2.8, 0.7, 1);
  sprite.position.y = 2.7;
  return sprite;
}

export const createTrail = () => ({ carry: 0, lastSkid: null });

const SPARKS = 460;
const PUFFS = 560;
const SKIDS = 700;

export function createParticles(scene, camera) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);
  const euler = new THREE.Euler();
  let dust = '#b99b62';
  let raining = false;
  const color = new THREE.Color();

  function pool(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < count; i++) {
      mesh.setColorAt(i, color.set('#fff'));
      mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
    }
    scene.add(mesh);
    const items = Array.from({ length: count }, () => ({ age: 1, life: 0 }));
    let next = 0;
    return {
      mesh, items,
      emit(item, hex) {
        items[next] = { age: 0, ...item };
        mesh.setColorAt(next, color.set(hex));
        mesh.instanceColor.needsUpdate = true;
        return (next = (next + 1) % count) === 0 ? count - 1 : next - 1;
      },
    };
  }

  const sparks = pool(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    SPARKS,
  );
  const puffs = pool(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: softDot(), transparent: true, opacity: 0.45, depthWrite: false }),
    PUFFS,
  );
  const skids = pool(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#14161b', transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    SKIDS,
  );

  const jitter = (n) => (Math.random() - 0.5) * n;
  const spark = (x, y, z, vx, vy, vz, size, life, hex) => sparks.emit({ x, y, z, vx, vy, vz, size, life, gravity: 12, floor: y - 0.4 }, hex);
  const puff = (x, y, z, vx, vz, size, life, hex) => puffs.emit({ x, y: y + 0.3, z, vx, vy: 0.9 + Math.random(), vz, size, life }, hex);

  function skidMarks(kart, wheels, trail) {
    const { lastSkid } = trail;
    const on = !kart.air && (kart.skidding || kart.spin > 0) && !kart.offroad && (kart.burning || Math.abs(kart.speed) > 5);
    if (!on || !lastSkid) {
      trail.lastSkid = on ? wheels : null;
      return;
    }
    const moved = Math.hypot(wheels[0].x - lastSkid[0].x, wheels[0].z - lastSkid[0].z);
    if (moved < 0.9) return;
    wheels.forEach((w, k) => {
      const a = lastSkid[k];
      const len = Math.hypot(w.x - a.x, w.z - a.z);
      if (len > 6) return;
      const i = skids.emit({ life: 0 }, '#fff');
      q.setFromEuler(euler.set(-Math.atan2(w.y - a.y, len), Math.atan2(w.x - a.x, w.z - a.z), 0, 'YXZ'));
      skids.mesh.setMatrixAt(i, m.compose(pos.set((w.x + a.x) / 2, (w.y + a.y) / 2 + 0.06, (w.z + a.z) / 2), q, scale.set(0.3, 1, len + 0.06)));
    });
    skids.mesh.instanceMatrix.needsUpdate = true;
    trail.lastSkid = wheels;
  }

  return {
    setDust(colorHex) {
      dust = colorHex;
    },
    setRain(active) {
      raining = Boolean(active);
    },
    emitFor(kart, x, y, z, yaw, dt, trail) {
      const wheels = [-0.75, 0.75].map((side) => ({
        y: y - rise(kart.road, Math.sin(yaw), Math.cos(yaw)) * 0.85 + rise(kart.road, Math.cos(yaw), -Math.sin(yaw)) * side,
        x: x + Math.cos(yaw) * side - Math.sin(yaw) * 0.85,
        z: z - Math.sin(yaw) * side - Math.cos(yaw) * 0.85,
      }));
      skidMarks(kart, wheels, trail);
      const speed = Math.abs(kart.speed);
      trail.carry += dt * 60;
      for (; trail.carry >= 1; trail.carry--) {
        for (const w of wheels) {
          if (kart.burning || kart.launch > 0) {
            const shade = kart.offroad ? dust : overheated(kart) ? '#5c5a58' : '#f4f4f0';
            const side = w === wheels[0] ? -1 : 1;
            const out = side * (2.5 + Math.random() * 3);
            const back = 0.4 + Math.random() * 1.6;
            if (Math.random() < (kart.burning ? 0.6 : 0.25)) {
              puff(w.x + Math.cos(yaw) * side * 0.35, w.y, w.z - Math.sin(yaw) * side * 0.35,
                Math.cos(yaw) * out - Math.sin(yaw) * back, -Math.sin(yaw) * out - Math.cos(yaw) * back,
                0.8 + Math.random() * 0.8, 0.6 + Math.random() * 0.35, shade);
            }
            if (overheated(kart) && Math.random() < 0.35) spark(w.x, w.y + 0.2, w.z, jitter(5), 2 + Math.random() * 3, jitter(5), 0.07, 0.35, '#ff8a2a');
          } else if (kart.drifting && kart.driftTier > 0) {
            const sparkHex = DRIFT_SPARK_COLORS[kart.driftTier] ?? '#38c8ff';
            if (Math.random() < 0.55) spark(w.x, w.y + 0.12, w.z, jitter(6), 1.5 + Math.random() * 3, jitter(6), 0.085, 0.26, sparkHex);
            if (Math.random() < 0.25) puff(w.x, w.y, w.z, jitter(2), jitter(2), 0.7, 0.45, '#eaeae5');
          } else if ((kart.skidding || kart.spin > 0) && Math.random() < 0.4) {
            puff(w.x, w.y, w.z, jitter(2), jitter(2), 0.8, 0.5, '#e9e9e4');
          }
          if (kart.offroad && speed > 4) {
            if (Math.random() < 0.6) puff(w.x, w.y, w.z, jitter(3), jitter(3), 1 + Math.random() * 0.7, 0.6, dust);
            if (Math.random() < 0.4) spark(w.x, w.y + 0.15, w.z, jitter(4), 2 + Math.random() * 3, jitter(4), 0.06, 0.4, dust);
          } else if (raining && !kart.air && speed > 10 && Math.random() < 0.35) {
            spark(w.x, w.y + 0.1, w.z, jitter(4), 1.5 + Math.random() * 2.5, jitter(4), 0.055, 0.28, '#bce4ff');
          }
          if (kart.refueling && Math.random() < 0.4) {
            spark(w.x, w.y + 0.5, w.z, jitter(3), 3 + Math.random() * 3, jitter(3), 0.075, 0.35, '#3dff8f');
          }
        }
      }
    },
    burst(x, y, z, hex, count) {
      for (let i = 0; i < count; i++) spark(x, y + 0.6, z, jitter(18), 1 + Math.random() * 7, jitter(18), 0.1, 0.45, hex);
    },
    smoke(x, y, z, hex = '#f1f1ee') {
      puff(x, y, z, jitter(1), jitter(1), 0.8, 0.6, hex);
    },
    update(dt) {
      sparks.items.forEach((p, i) => {
        if (p.age >= p.life) return;
        p.age += dt;
        p.vy -= p.gravity * dt;
        p.x += p.vx * dt;
        p.y = Math.max(p.floor, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const s = p.size * Math.max(0, 1 - p.age / p.life);
        const v = Math.hypot(p.vx, p.vy, p.vz);
        q.setFromUnitVectors(Z, dir.set(p.vx, p.vy, p.vz).divideScalar(v || 1));
        sparks.mesh.setMatrixAt(i, m.compose(pos.set(p.x, p.y, p.z), q, scale.set(s, s, s * (1 + v * 0.35))));
      });
      sparks.mesh.instanceMatrix.needsUpdate = true;
      puffs.items.forEach((p, i) => {
        if (p.age >= p.life) return;
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const t = Math.min(1, p.age / p.life);
        const s = p.size * (0.5 + t * 1.2) * (t < 0.7 ? 1 : (1 - t) / 0.3);
        puffs.mesh.setMatrixAt(i, m.compose(pos.set(p.x, p.y, p.z), camera.quaternion, scale.set(s, s, s)));
      });
      puffs.mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function softDot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

const STREAKS = 70;

export function createWind(scene) {
  const material = new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, STREAKS);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const place = (s) => {
    const angle = Math.random() * Math.PI;
    const radius = 5.5 + Math.random() * 9;
    s.side = Math.cos(angle) * radius;
    s.y = 0.6 + Math.sin(angle) * radius * 0.75;
    return s;
  };
  const streaks = Array.from({ length: STREAKS }, () => place({ along: Math.random() * 60 - 8 }));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  return {
    update(kart, x, y, z, yaw, dt) {
      const boost = kart.boost > 0 || kart.star > 0 ? 1 : kart.drafting ? 0.7 : 0;
      const want = Math.max(0, Math.min(1, (kart.speed - 30) / 16)) * 0.1 + boost * 0.3;
      material.opacity += (want - material.opacity) * (1 - Math.exp(-6 * dt));
      mesh.visible = material.opacity > 0.01;
      if (!mesh.visible) return;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
      const length = 1.5 + kart.speed * 0.07;
      streaks.forEach((s, i) => {
        s.along -= kart.speed * 1.25 * dt;
        if (s.along < -9) place(s).along = 45 + Math.random() * 15;
        pos.set(x + fx * s.along - fz * s.side, y + s.y, z + fz * s.along + fx * s.side);
        mesh.setMatrixAt(i, m.compose(pos, q, scale.set(0.022, 0.022, length)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
