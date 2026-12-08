// Draws Arena supply crates, repair boxes, missiles, cannonballs, scatter rockets, mines, shields & explosions.
import * as THREE from 'three';

const std = (color, roughness = 0.4, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const glow = (color, opacity, extra = {}) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, ...extra });

let shared = null;

export function createArenaItemView(scene, match) {
  shared ??= {
    crateParts: [
      [new THREE.BoxGeometry(1.6, 1.6, 1.6), std('#ff8a1f', 0.3, 0.2, { emissive: '#9a3a00', emissiveIntensity: 0.65 })],
      [new THREE.BoxGeometry(1.72, 0.28, 1.72), std('#ffc83d', 0.3, 0.6)],
    ],
    repairParts: [
      [new THREE.RoundedBoxGeometry(1.4, 1.4, 1.4, 2, 0.12), std('#1fb86b', 0.3, 0.1, { emissive: '#0a5e32', emissiveIntensity: 0.7 })],
      [new THREE.BoxGeometry(0.95, 0.28, 1.5), std('#ffffff', 0.2, 0, { emissive: '#ffffff', emissiveIntensity: 0.6 })],
      [new THREE.BoxGeometry(0.28, 0.95, 1.5), std('#ffffff', 0.2, 0, { emissive: '#ffffff', emissiveIntensity: 0.6 })],
    ],
    builders: {
      missile: buildMissile('#e8352e'),
      scatter: buildMissile('#ffc83d'),
      cannon: buildCannonball(),
      mine: buildMine(),
    },
    sphere: new THREE.SphereGeometry(1, 24, 16),
    ring: new THREE.TorusGeometry(1, 0.06, 8, 56).rotateX(Math.PI / 2),
  };

  const crates = shared.crateParts.map(([g, m]) => {
    const mesh = new THREE.InstancedMesh(g, m, Math.max(1, match.boxes.length));
    mesh.frustumCulled = false;
    mesh.visible = match.boxes.length > 0;
    scene.add(mesh);
    return mesh;
  });
  const repairs = shared.repairParts.map(([g, m]) => {
    const mesh = new THREE.InstancedMesh(g, m, Math.max(1, (match.repairs ?? []).length));
    mesh.frustumCulled = false;
    mesh.visible = (match.repairs ?? []).length > 0;
    scene.add(mesh);
    return mesh;
  });

  const live = new Map();
  const effects = [];
  const shields = new Map();
  const stars = new Map();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  let clock = 0;

  function effect(geometry, color, x, y, z, life, update) {
    const mesh = new THREE.Mesh(geometry, glow(color, 0.85));
    mesh.position.set(x, y, z);
    scene.add(mesh);
    effects.push({ mesh, age: 0, life, update });
  }

  return {
    explode(x, y, z, big = true) {
      effect(shared.sphere, '#ff7a1f', x, y + 0.8, z, 0.48, (mesh, t) => {
        mesh.scale.setScalar(0.8 + (big ? 5.5 : 3) * Math.sqrt(t));
        mesh.material.opacity = 0.85 * (1 - t);
      });
      effect(shared.ring, '#fff0c0', x, y + 0.4, z, 0.5, (mesh, t) => {
        mesh.scale.setScalar(1 + (big ? 8.5 : 4.2) * t);
        mesh.material.opacity = 0.85 * (1 - t);
      });
    },
    pulse(x, y, z, radius) {
      effect(shared.ring, '#22e6ff', x, y + 0.7, z, 0.55, (mesh, t) => {
        mesh.scale.set(0.5 + radius * t, 10 * (1 - t) + 1, 0.5 + radius * t);
        mesh.material.opacity = 0.9 * (1 - t);
      });
    },
    update(dt, roots, particles) {
      clock += dt;
      match.boxes.forEach((b, i) => {
        const s = b.wait > 0 ? 0 : 1;
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, clock * 1.5 + i);
        m.compose(pos.set(b.x, b.y + 1.2 + Math.sin(clock * 2.5 + i) * 0.16, b.z), q, scale.setScalar(s));
        for (const mesh of crates) mesh.setMatrixAt(i, m);
      });
      for (const mesh of crates) mesh.instanceMatrix.needsUpdate = true;

      (match.repairs ?? []).forEach((r, i) => {
        const s = r.wait > 0 ? 0 : 1;
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -clock * 1.6 + i);
        m.compose(pos.set(r.x, r.y + 1.2 + Math.sin(clock * 2.3 + i) * 0.15, r.z), q, scale.setScalar(s));
        for (const mesh of repairs) mesh.setMatrixAt(i, m);
      });
      for (const mesh of repairs) mesh.instanceMatrix.needsUpdate = true;

      const seen = new Set();
      for (const o of match.objects) {
        seen.add(o.id);
        let mesh = live.get(o.id);
        if (!mesh) {
          mesh = (shared.builders[o.kind] ?? shared.builders.missile).clone();
          scene.add(mesh);
          live.set(o.id, mesh);
        }
        mesh.position.set(o.x, o.y, o.z);
        mesh.rotation.set(0, o.yaw, 0, 'YXZ');
        if (o.kind === 'missile' || o.kind === 'scatter') {
          if (Math.random() < dt * 70) particles.smoke(o.x - Math.sin(o.yaw) * 1.1, o.y, o.z - Math.cos(o.yaw) * 1.1);
        } else if (o.kind === 'cannon') {
          if (Math.random() < dt * 55) particles.smoke(o.x, o.y, o.z, '#555');
        }
      }
      for (const [id, mesh] of live) {
        if (seen.has(id)) continue;
        scene.remove(mesh);
        live.delete(id);
      }

      for (const r of match.racers) {
        let shield = shields.get(r.id);
        if (r.shield > 0 && !shield) {
          shield = new THREE.Mesh(shared.sphere, glow('#38b6ff', 0.2));
          shield.position.y = 0.85;
          roots[r.id].add(shield);
          shields.set(r.id, shield);
        }
        if (shield) {
          shield.visible = r.shield > 0 && r.respawn <= 0;
          shield.scale.setScalar(2.2 + Math.sin(clock * 6) * 0.06);
        }

        let star = stars.get(r.id);
        if (r.kart.star > 0 && !star) {
          star = new THREE.Mesh(shared.sphere, glow('#ff4a1f', 0.28));
          star.position.y = 0.9;
          roots[r.id].add(star);
          stars.set(r.id, star);
        }
        if (star) {
          star.visible = r.kart.star > 0 && r.respawn <= 0;
          star.material.color.set(Math.sin(clock * 16) > 0 ? '#ff3a1f' : '#ffc83d');
          star.scale.setScalar(2.35 + Math.sin(clock * 12) * 0.14);
        }
      }

      for (let i = effects.length - 1; i >= 0; i--) {
        const e = effects[i];
        e.age += dt;
        if (e.age >= e.life) {
          scene.remove(e.mesh);
          e.mesh.material.dispose();
          effects.splice(i, 1);
        } else e.update(e.mesh, e.age / e.life);
      }
    },
    dispose() {
      for (const mesh of [...crates, ...repairs, ...live.values(), ...effects.map((e) => e.mesh)]) scene.remove(mesh);
      for (const mesh of [...shields.values(), ...stars.values()]) mesh.removeFromParent();
      for (const mesh of [...crates, ...repairs]) mesh.dispose();
      shields.clear();
      stars.clear();
      live.clear();
      effects.length = 0;
    },
  };
}

function buildMissile(tipColor) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.3, 14).rotateX(Math.PI / 2), std('#f4f1e8', 0.3)));
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 14).rotateX(Math.PI / 2).translate(0, 0, 0.95), std(tipColor, 0.3)));
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.2, 10).rotateX(-Math.PI / 2).translate(0, 0, -1.2), glow('#ff8a2a', 0.9)));
  return g;
}

function buildCannonball() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 12), std('#252830', 0.35, 0.85)));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.82, 12, 10), glow('#ff6a10', 0.35)));
  return g;
}

function buildMine() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 0.34, 18).translate(0, 0.17, 0), std('#3a3f47', 0.35, 0.6)));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8).translate(0, 0.55, 0), new THREE.MeshBasicMaterial({ color: '#ff2a1f' })));
  return g;
}
