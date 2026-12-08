// Time Trial Ghost recorder and holographic 3D ghost kart playback.
import * as THREE from 'three';

const GHOST_STORE = 'karthero-ghosts-v1';
const SAMPLE_EVERY = 0.12;

export function loadGhost(trackId) {
  try {
    const all = JSON.parse(localStorage.getItem(GHOST_STORE) ?? '{}');
    const entry = all[trackId];
    return entry && Array.isArray(entry.frames) && entry.frames.length > 2 ? entry : null;
  } catch {
    return null;
  }
}

export function saveGhost(trackId, time, frames) {
  try {
    const all = JSON.parse(localStorage.getItem(GHOST_STORE) ?? '{}');
    if (all[trackId] && all[trackId].time <= time) return false;
    all[trackId] = { time: Math.round(time * 100) / 100, frames };
    localStorage.setItem(GHOST_STORE, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

export function createGhostRecorder() {
  const frames = [];
  let nextAt = 0;
  return {
    record(time, kart) {
      if (time < nextAt) return;
      nextAt = time + SAMPLE_EVERY;
      frames.push([
        Math.round(time * 100) / 100,
        Math.round(kart.x * 100) / 100,
        Math.round(kart.y * 100) / 100,
        Math.round(kart.z * 100) / 100,
        Math.round(kart.yaw * 1000) / 1000,
      ]);
    },
    frames,
  };
}

export function createGhostPlayer(scene, trackId) {
  const data = loadGhost(trackId);
  if (!data) return null;

  const group = new THREE.Group();
  const bodyMat = new THREE.MeshBasicMaterial({
    color: '#4de8ff',
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.55,
    wireframe: true,
  });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.46, 2.0), bodyMat);
  hull.position.y = 0.45;
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), bodyMat);
  canopy.position.set(0, 0.88, -0.1);
  const cage = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.5, 2.06), rimMat);
  cage.position.y = 0.45;
  group.add(hull, canopy, cage);
  group.visible = false;
  scene.add(group);

  const { frames, time: bestTime } = data;
  let idx = 0;

  return {
    bestTime,
    update(t) {
      if (t <= 0 || frames.length < 2) {
        group.visible = false;
        return;
      }
      group.visible = true;
      while (idx + 1 < frames.length - 1 && frames[idx + 1][0] < t) idx++;
      while (idx > 0 && frames[idx][0] > t) idx--;
      const a = frames[idx];
      const b = frames[Math.min(frames.length - 1, idx + 1)];
      const span = Math.max(1e-4, b[0] - a[0]);
      const alpha = Math.max(0, Math.min(1, (t - a[0]) / span));
      group.position.set(
        a[1] + (b[1] - a[1]) * alpha,
        a[2] + (b[2] - a[2]) * alpha,
        a[3] + (b[3] - a[3]) * alpha,
      );
      const dy = Math.atan2(Math.sin(b[4] - a[4]), Math.cos(b[4] - a[4]));
      group.rotation.y = a[4] + dy * alpha;
    },
    dispose() {
      scene.remove(group);
      hull.geometry.dispose();
      canopy.geometry.dispose();
      cage.geometry.dispose();
      bodyMat.dispose();
      rimMat.dispose();
    },
  };
}
