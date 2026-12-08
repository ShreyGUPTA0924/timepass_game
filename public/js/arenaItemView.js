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
    barrelParts: [
      [new THREE.CylinderGeometry(0.95, 0.95, 1.9, 14), std('#d92b24', 0.35, 0.2, { emissive: '#5a0c0a', emissiveIntensity: 0.5 })],
      [new THREE.CylinderGeometry(0.99, 0.99, 0.36, 14), std('#ffc83d', 0.3, 0.2, { emissive: '#8f5f00', emissiveIntensity: 0.45 })],
    ],
    hpBgGeo: new THREE.PlaneGeometry(2.1, 0.26),
    hpFillGeo: new THREE.PlaneGeometry(1.98, 0.16),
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
  const barrels = shared.barrelParts.map(([g, m]) => {
    const mesh = new THREE.InstancedMesh(g, m, Math.max(1, (match.barrels ?? []).length));
    mesh.frustumCulled = false;
    mesh.visible = (match.barrels ?? []).length > 0;
    scene.add(mesh);
    return mesh;
  });

  // Golden Crown for Crown Hunt.
  let crownMesh = null;
  if (match.crown) {
    crownMesh = new THREE.Group();
    const gold = std('#ffd43b', 0.18, 0.9, { emissive: '#b87b00', emissiveIntensity: 0.65 });
    crownMesh.add(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.65, 0.6, 8), gold));
    crownMesh.add(new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 8, 24).rotateX(Math.PI / 2).translate(0, 0.3, 0), gold));
    scene.add(crownMesh);
  }

  // Shrinking hazard ring for Last Standing elimination mode.
  let hazardRing = null;
  if (match.rule === 'elimination') {
    const r = match.arena.radius;
    hazardRing = new THREE.Group();
    const wallMat = new THREE.MeshBasicMaterial({ color: '#ff3b1f', transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false });
    hazardRing.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 14, 64, 1, true).translate(0, 7, 0), wallMat));
    hazardRing.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.45, 8, 64).rotateX(Math.PI / 2).translate(0, 1.5, 0), glow('#ff6a2b', 0.9)));
    scene.add(hazardRing);
  }

  // Target lock-on bracket ring.
  const lockRing = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.55, 24).rotateX(-Math.PI / 2),
    glow('#ff2f2f', 0.85, { side: THREE.DoubleSide }),
  );
  lockRing.visible = false;
  scene.add(lockRing);

  const hpBgMat = new THREE.MeshBasicMaterial({ color: '#0d1118', transparent: true, opacity: 0.78, depthWrite: false });
  const hpBars = new Map();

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
    update(dt, roots, particles, { camera = null, lockTargetId = null, meId = null } = {}) {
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

      (match.barrels ?? []).forEach((b, i) => {
        const s = b.wait > 0 ? 0 : 1;
        q.identity();
        m.compose(pos.set(b.x, b.y + 0.95, b.z), q, scale.setScalar(s));
        for (const mesh of barrels) mesh.setMatrixAt(i, m);
      });
      for (const mesh of barrels) mesh.instanceMatrix.needsUpdate = true;

      if (crownMesh && match.crown) {
        crownMesh.position.set(match.crown.x, match.crown.y + Math.sin(clock * 4) * 0.25, match.crown.z);
        crownMesh.rotation.y = clock * 2.4;
      }

      if (hazardRing) {
        const ratio = Math.max(0.1, (match.ringRadius ?? match.arena.radius) / match.arena.radius);
        hazardRing.scale.set(ratio, 1, ratio);
      }

      const lockTarget = lockTargetId !== null ? match.racers[lockTargetId] : null;
      if (lockTarget && lockTarget.respawn <= 0 && !lockTarget.eliminated) {
        lockRing.visible = true;
        lockRing.position.set(lockTarget.kart.x, lockTarget.kart.y + 0.25, lockTarget.kart.z);
        lockRing.rotation.y = clock * 3;
        lockRing.scale.setScalar(1 + Math.sin(clock * 10) * 0.08);
      } else {
        lockRing.visible = false;
      }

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

        // Overhead rival HP & shield bar.
        if (r.id !== meId) {
          let bar = hpBars.get(r.id);
          if (!bar) {
            const g = new THREE.Group();
            const bg = new THREE.Mesh(shared.hpBgGeo, hpBgMat);
            const fill = new THREE.Mesh(shared.hpFillGeo, new THREE.MeshBasicMaterial({ color: '#3dff8f', depthWrite: false }));
            fill.position.z = 0.01;
            g.add(bg, fill);
            g.position.y = 3.25;
            scene.add(g);
            bar = { group: g, fill };
            hpBars.set(r.id, bar);
          }
          bar.group.visible = r.respawn <= 0 && !r.eliminated;
          if (bar.group.visible) {
            const wp = roots[r.id].position;
            bar.group.position.set(wp.x, wp.y + 3.35, wp.z);
            if (camera) bar.group.quaternion.copy(camera.quaternion);
            const pct = Math.max(0.02, Math.min(1, r.hp / r.maxHp));
            bar.fill.scale.x = pct;
            bar.fill.position.x = -(1 - pct) * 0.99;
            bar.fill.material.color.set(r.shield > 0 ? '#38b6ff' : pct > 0.5 ? '#3dff8f' : pct > 0.25 ? '#ffc83d' : '#ff3b1f');
          }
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
      for (const mesh of [...crates, ...repairs, ...barrels, ...live.values(), ...effects.map((e) => e.mesh)]) scene.remove(mesh);
      for (const mesh of [...shields.values(), ...stars.values()]) mesh.removeFromParent();
      for (const b of hpBars.values()) {
        scene.remove(b.group);
        b.fill.material.dispose();
      }
      if (crownMesh) scene.remove(crownMesh);
      if (hazardRing) scene.remove(hazardRing);
      scene.remove(lockRing);
      for (const mesh of [...crates, ...repairs, ...barrels]) mesh.dispose();
      hpBgMat.dispose();
      hpBars.clear();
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
