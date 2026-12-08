// Builds 3D circular battle arenas: bowled floor, outer colosseum wall, pillars, crates, ramps & weather.
import * as THREE from 'three';
import { arenaFloorAt } from './shared/arenas.js';

const lambert = (opts) => new THREE.MeshLambertMaterial(opts);
const basic = (opts) => new THREE.MeshBasicMaterial(opts);

export function buildArenaWorld(arena, weather = null) {
  const world = new THREE.Group();
  world.userData.animate = [];
  world.userData.lightning = 0;
  world.userData.update = (dt, camera) => world.userData.animate.forEach((f) => f(dt, camera));

  const t = arena.theme;
  // Bowl + central ramp radial floor mesh.
  const rings = 36;
  const segs = 72;
  const positions = [];
  const colors = [];
  const cFloor = new THREE.Color(t.floor);
  const cAccent = new THREE.Color(t.accent);
  const cCenter = cFloor.clone().lerp(cAccent, 0.22);

  for (let r = 0; r < rings; r++) {
    const r0 = (r / rings) * arena.radius;
    const r1 = ((r + 1) / rings) * arena.radius;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      const pts = [
        [Math.sin(a0) * r0, Math.cos(a0) * r0],
        [Math.sin(a0) * r1, Math.cos(a0) * r1],
        [Math.sin(a1) * r0, Math.cos(a1) * r0],
        [Math.sin(a1) * r1, Math.cos(a1) * r1],
      ];
      const v = pts.map(([x, z]) => [x, arenaFloorAt(arena, x, z), z]);
      positions.push(...v[0], ...v[1], ...v[2], ...v[2], ...v[1], ...v[3]);
      const col = r < 6 ? cCenter : (r + s) % 2 === 0 ? cFloor : cFloor.clone().multiplyScalar(0.92);
      for (let k = 0; k < 6; k++) colors.push(col.r, col.g, col.b);
    }
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  fg.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  fg.computeVertexNormals();
  const floorMesh = new THREE.Mesh(fg, lambert({ vertexColors: true, side: THREE.DoubleSide }));
  floorMesh.receiveShadow = true;
  world.add(floorMesh);

  // Outer perimeter arena wall + glowing top ring.
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(arena.radius + 0.6, arena.radius + 0.6, 12, 64, 1, true),
    lambert({ color: t.wall, side: THREE.DoubleSide }),
  );
  wall.position.y = 5.5;
  world.add(wall);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(arena.radius, 0.55, 10, 72).rotateX(Math.PI / 2),
    basic({ color: t.accent }),
  );
  rim.position.y = 4.2;
  world.add(rim);

  // Surrounding lava moat for Magma Forge.
  if (t.lava) {
    const lava = new THREE.Mesh(
      new THREE.RingGeometry(arena.radius + 0.5, 420, 48).rotateX(-Math.PI / 2),
      basic({ color: '#ff521b' }),
    );
    lava.position.y = -2;
    world.add(lava);
  }

  // Pillars and armored crates inside the arena.
  for (const ob of arena.obstacles) {
    if (ob.kind === 'pillar') {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(ob.r * 0.92, ob.r, ob.h, 16),
        lambert({ color: t.pillar }),
      );
      mesh.position.set(ob.x, ob.h / 2 - 0.2, ob.z);
      mesh.castShadow = mesh.receiveShadow = true;
      world.add(mesh);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(ob.r * 0.98, 0.28, 8, 24).rotateX(Math.PI / 2),
        basic({ color: t.accent }),
      );
      band.position.set(ob.x, 3.2, ob.z);
      world.add(band);
    } else {
      const size = ob.r * 1.45;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(size, ob.h, size),
        lambert({ color: t.crate }),
      );
      mesh.position.set(ob.x, ob.h / 2 - 0.2, ob.z);
      mesh.castShadow = mesh.receiveShadow = true;
      world.add(mesh);
    }
  }

  // Boost pads.
  for (const pad of arena.pads) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 5.2).rotateX(-Math.PI / 2),
      basic({ color: '#ff9d1e', side: THREE.DoubleSide }),
    );
    m.position.set(pad.x, arenaFloorAt(arena, pad.x, pad.z) + 0.1, pad.z);
    m.rotation.y = pad.yaw;
    world.add(m);
  }

  // Sky dome.
  const { horizon, zenith, sun, sunColor, stars = 0 } = t.sky;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        horizon: { value: new THREE.Color(horizon) }, zenith: { value: new THREE.Color(zenith) },
        sun: { value: new THREE.Vector3(...sun).normalize() }, sunColor: { value: new THREE.Color(sunColor) }, stars: { value: stars },
      },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 horizon, zenith, sun, sunColor; uniform float stars;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.99,78.23,37.72))) * 43758.5453); }
        void main(){
          vec3 n = normalize(d);
          float h = clamp(n.y, 0., 1.);
          vec3 c = mix(horizon, zenith, pow(h, .55));
          float s = max(dot(n, sun), 0.);
          c += sunColor * (pow(s, 600.) * 1.5 + pow(s, 14.) * .22);
          if (stars > 0.) {
            vec3 cell = floor(n * 190.);
            float r = hash(cell);
            c += stars * step(.9965, r) * smoothstep(.02, .3, n.y) * (.4 + .6 * hash(cell + 3.));
          }
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.name = 'sky';
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  world.add(dome);

  if (weather?.rain > 0) addArenaRain(world, Math.round(650 * weather.rain), weather.storm);
  if (weather?.snow > 0) addArenaSnow(world, Math.round(500 * weather.snow));
  return world;
}

function addArenaRain(world, count, storm) {
  const size = 46;
  const drops = Array.from({ length: count }, () => ({ x: (Math.random() - 0.5) * size, y: (Math.random() - 0.5) * size, z: (Math.random() - 0.5) * size }));
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 1.3, 0.03), basic({ color: '#cfeaff', transparent: true, opacity: 0.55, depthWrite: false }), count);
  mesh.frustumCulled = false;
  world.add(mesh);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0, 0.18));
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);
  const wrap = (v, c) => c + ((((v - c) % size) + size * 1.5) % size) - size / 2;
  let flashIn = 4;
  world.userData.animate.push((dt, camera) => {
    const c = camera.position;
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      d.x = wrap(d.x - dt * 4, c.x);
      d.y = wrap(d.y - dt * 32, c.y);
      d.z = wrap(d.z - dt * 2, c.z);
      mesh.setMatrixAt(i, m.compose(pos.set(d.x, d.y, d.z), q, scale));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (storm) {
      flashIn -= dt;
      if (flashIn <= 0) {
        world.userData.lightning = 1;
        flashIn = 5 + Math.random() * 8;
      } else world.userData.lightning = Math.max(0, world.userData.lightning - dt * 3.5);
    }
  });
}

function addArenaSnow(world, count) {
  const size = 46;
  const pos = new Float32Array(count * 3).map(() => (Math.random() - 0.5) * size);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const snow = new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff', size: 0.18, transparent: true, opacity: 0.85, depthWrite: false }));
  snow.frustumCulled = false;
  world.add(snow);
  const wrap = (v, c) => c + ((((v - c) % size) + size * 1.5) % size) - size / 2;
  world.userData.animate.push((dt, camera) => {
    const c = camera.position;
    for (let i = 0; i < count; i++) {
      pos[i * 3] = wrap(pos[i * 3] + dt * 1.5, c.x);
      pos[i * 3 + 1] = wrap(pos[i * 3 + 1] - dt * 2.8, c.y);
      pos[i * 3 + 2] = wrap(pos[i * 3 + 2] + dt * 0.8, c.z);
    }
    g.attributes.position.needsUpdate = true;
  });
}

export function drawArenaThumb(canvas, arena) {
  const size = 92;
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = canvas.height = size * ratio;
  const c = canvas.getContext('2d');
  c.scale(ratio, ratio);
  c.fillStyle = arena.theme.floor;
  c.beginPath();
  c.arc(size / 2, size / 2, 34, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = arena.theme.accent;
  c.stroke();
  const k = 34 / arena.radius;
  c.fillStyle = '#fff';
  for (const ob of arena.obstacles) {
    c.beginPath();
    c.arc(size / 2 + ob.x * k, size / 2 + ob.z * k, Math.max(2.5, ob.r * k), 0, Math.PI * 2);
    c.fill();
  }
}
