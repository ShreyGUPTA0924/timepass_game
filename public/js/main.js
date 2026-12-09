// Sets up the 3D scene, Race & Battle Arena modes, customization, weather, cup mode, pause/settings, and game loop.
import * as THREE from 'three';
import { buildTrack, poseAt, safeSpeed } from './shared/track.js';
import { TEST_TRACK, TRACKS } from './shared/tracks.js';
import { ARENAS } from './shared/arenas.js';
import { ARENA_KARTS, arenaStatBars } from './shared/arenaKarts.js';
import { ARENA_KO_LIMIT, ARENA_RULES, ARENA_TIME, createArenaMatch, pickTarget, stepArena } from './shared/arena.js';
import { arenaBotInput } from './shared/arenaBots.js';
import { STEP, TUNING, overheated, resetKart, rise } from './shared/kart.js';
import { DEFAULT_CUSTOM, FLAME_STYLES, KARTS, PAINT_PALETTE, WHEEL_STYLES, sanitizeCustom, statBars } from './shared/karts.js';
import { PULSE_RADIUS } from './shared/items.js';
import { WEATHERS, WEATHER_CHOICES, resolveWeather } from './shared/weather.js';
import { createRace, standings, stepRace } from './shared/race.js';
import { createInput, isTouch } from './input.js';
import { THEMES } from './themes.js';
import { buildWorld, disposeWorld } from './world.js';
import { buildArenaWorld, drawArenaThumb } from './arenaWorld.js';
import { buildKartModel } from './kartModel.js';
import { buildArenaKartModel } from './arenaModel.js';
import { createKartView, createParticles, createTrail, createWind, nameTag } from './kartView.js';
import { createItemView } from './itemView.js';
import { createArenaItemView } from './arenaItemView.js';
import { MASCOTS, currentFlag, drawFlag, firstCharacters, isFlag } from './flags.js';
import { createHud, drawThumb, formatTime } from './hud.js';
import { createSound } from './sound.js';
import { createTuning } from './tuning.js';
import { createRoom, joinRoom, quickMatch } from './online.js';
import { createGhostPlayer, createGhostRecorder, saveGhost } from './ghost.js';
import { ACHIEVEMENTS, loadCareer, recordMatchOutcome } from './career.js';

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = (ms) => {
  if (isTouch && !calm) navigator.vibrate?.(ms);
};

const RIVALS = [
  { name: 'Pip', type: 'zipper', paint: '#1f8a5b', trim: '#f4f1e8', suit: '#22303c', number: '3', flag: 'turtle' },
  { name: 'Juno', type: 'viper', paint: '#8a4fd8', trim: '#58e6ff', suit: '#f4f1e8', number: '8', flag: 'cat' },
  { name: 'Brick', type: 'rhino', paint: '#f08a1d', trim: '#22303c', suit: '#7a3b12', number: '21', flag: 'polarbear' },
  { name: 'Wren', type: 'javelin', paint: '#1f7fd1', trim: '#ffc83d', suit: '#f4f1e8', number: '5', flag: 'dolphin' },
  { name: 'Dash', type: 'apex', paint: '#f25fa5', trim: '#f4f1e8', suit: '#3a2a6b', number: '12', flag: 'ghost' },
];
const ARENA_RIVALS = [
  { name: 'Crusher', type: 'juggernaut', paint: '#c8452a', trim: '#ffc83d', suit: '#22303c', number: '9', flag: 'dragon' },
  { name: 'Vex', type: 'striker', paint: '#22e6ff', trim: '#16324a', suit: '#16324a', number: '4', flag: 'fox' },
  { name: 'Tanker', type: 'mortar', paint: '#1f8a5b', trim: '#f4f1e8', suit: '#22303c', number: '15', flag: 'polarbear' },
  { name: 'Blade', type: 'sawblade', paint: '#8a4fd8', trim: '#ff7ab8', suit: '#f4f1e8', number: '88', flag: 'ghost' },
  { name: 'Spike', type: 'juggernaut', paint: '#f08a1d', trim: '#22303c', suit: '#5a2412', number: '33', flag: 'robot' },
];
const PLAYER = {
  comet: { paint: '#e8352e', trim: '#ffc83d', suit: '#2456c9', number: '7' },
  zipper: { paint: '#9ad11f', trim: '#2b2f3a', suit: '#2b2f3a', number: '7' },
  javelin: { paint: '#f4f1e8', trim: '#e8352e', suit: '#16324a', number: '7' },
  rhino: { paint: '#c9972b', trim: '#22303c', suit: '#4a5a2a', number: '7' },
  viper: { paint: '#22e6ff', trim: '#16324a', suit: '#16324a', number: '7' },
  baja: { paint: '#ff7a1f', trim: '#f4f1e8', suit: '#3a2a16', number: '7' },
  apex: { paint: '#e8352e', trim: '#ffffff', suit: '#16324a', number: '7' },
  juggernaut: { paint: '#b83227', trim: '#ffc83d', suit: '#22303c', number: '7' },
  striker: { paint: '#1f7fd1', trim: '#58e6ff', suit: '#16324a', number: '7' },
  mortar: { paint: '#3f6e3a', trim: '#ffc83d', suit: '#22303c', number: '7' },
  sawblade: { paint: '#f25fa5', trim: '#f4f1e8', suit: '#2b2f3a', number: '7' },
};
const SEATS = [
  { paint: '#e8352e', trim: '#ffc83d', suit: '#2456c9', number: '1' },
  { paint: '#2f9bff', trim: '#f4f1e8', suit: '#16324a', number: '2' },
  { paint: '#3fb950', trim: '#22303c', suit: '#22303c', number: '3' },
  { paint: '#f2a61f', trim: '#5a2412', suit: '#5a2412', number: '4' },
  { paint: '#9b59e0', trim: '#58e6ff', suit: '#f4f1e8', number: '5' },
  { paint: '#f25fa5', trim: '#f4f1e8', suit: '#3a2a6b', number: '6' },
];
const STORE = 'karthero-choice';
const SETTINGS_STORE = 'karthero-settings';
const BOOST = { nitro: 1.5, triple: 1.15 };
const CUP_POINTS = [15, 12, 10, 8, 6, 4];

start().catch((err) => {
  console.error(err);
  const webglErr = /webgl|context/i.test(String(err?.message ?? err));
  $('startText').textContent = webglErr
    ? 'The game could not start. It needs WebGL; try reloading or another browser.'
    : `Startup error: ${err?.message ?? err}`;
});

async function start() {
  const maps = [...TRACKS, TEST_TRACK];
  const tracks = Object.fromEntries(maps.map((def) => [def.id, buildTrack(def)]));
  const arenas = Object.fromEntries(ARENAS.map((def) => [def.id, def]));

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true });
  } catch (err) {
    throw new Error(`WebGL failed: ${err?.message ?? err}`);
  }
  let sharpness = Math.min(devicePixelRatio, isTouch ? 1.5 : 2);
  renderer.setPixelRatio(sharpness);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#fff', 100, 500);
  const hemi = new THREE.HemisphereLight('#fff', '#888', 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff', 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(isTouch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 170 });
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  let track;
  let arena = ARENAS[0];
  let loadedKind = '';
  let loadedId = '';
  let theme;
  let world;
  let sky;
  let reflections;
  let activeWeather = resolveWeather('auto', 'meadow');
  let baseSunIntensity = 2.5;
  let baseHemiIntensity = 1.5;
  let lastLightning = 0;
  const lightFrom = new THREE.Vector3();

  function refreshReflections(skyObj, groundColor) {
    const skyScene = new THREE.Scene();
    const dome = skyObj.clone();
    dome.position.set(0, 0, 0);
    skyScene.add(dome);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(800, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: groundColor }));
    ground.position.y = -30;
    skyScene.add(ground);
    const pmrem = new THREE.PMREMGenerator(renderer);
    reflections?.dispose();
    reflections = pmrem.fromScene(skyScene, 0, 1, 1000);
    scene.environment = reflections.texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();
    ground.geometry.dispose();
    ground.material.dispose();
  }

  function loadTrack(id, weatherChoice = weatherPick) {
    const resolved = resolveWeather(weatherChoice, id);
    if (loadedKind === 'race' && loadedId === id && activeWeather.id === resolved.id) return;
    if (world) {
      scene.remove(world);
      disposeWorld(world);
    }
    loadedKind = 'race';
    loadedId = id;
    track = tracks[id];
    theme = THEMES[id];
    activeWeather = resolved;
    world = buildWorld(track, theme, { light: isTouch, weather: resolved });
    scene.add(world);
    sky = world.getObjectByName('sky');

    scene.fog.color.set(resolved.storm ? '#4a5568' : resolved.snow > 1 ? '#d8e4f0' : theme.fog[0]);
    scene.fog.near = theme.fog[1] * (resolved.fogScale ?? 1);
    scene.fog.far = theme.fog[2] * (resolved.fogScale ?? 1);
    baseHemiIntensity = theme.hemi[2] * (resolved.storm ? 0.65 : resolved.rain > 0 ? 0.85 : 1);
    baseSunIntensity = theme.light[1] * (resolved.storm ? 0.55 : resolved.rain > 0 ? 0.72 : 1);
    hemi.color.set(theme.hemi[0]);
    hemi.groundColor.set(theme.hemi[1]);
    hemi.intensity = baseHemiIntensity;
    sun.color.set(theme.light[0]);
    sun.intensity = baseSunIntensity;
    lightFrom.set(...theme.lightFrom);
    particles.setDust(theme.dust);
    particles.setRain(resolved.rain > 0);
    refreshReflections(sky, theme.ground ?? theme.hemi[1]);
  }

  function loadArena(id, weatherChoice = weatherPick) {
    const resolved = resolveWeather(weatherChoice, id);
    if (loadedKind === 'arena' && loadedId === id && activeWeather.id === resolved.id) return;
    if (world) {
      scene.remove(world);
      disposeWorld(world);
    }
    loadedKind = 'arena';
    loadedId = id;
    arena = arenas[id] ?? ARENAS[0];
    theme = { dust: '#8a857a', quiet: false };
    activeWeather = resolved;
    world = buildArenaWorld(arena, resolved);
    scene.add(world);
    sky = world.getObjectByName('sky');
    const t = arena.theme;
    scene.fog.color.set(resolved.storm ? '#394252' : t.fog[0]);
    scene.fog.near = t.fog[1] * (resolved.fogScale ?? 1);
    scene.fog.far = t.fog[2] * (resolved.fogScale ?? 1);
    baseHemiIntensity = t.neon ? 2.1 : 1.65;
    baseSunIntensity = t.neon ? 1.8 : 2.4;
    hemi.color.set('#e8f1ff');
    hemi.groundColor.set(t.floor);
    hemi.intensity = baseHemiIntensity;
    sun.color.set(t.sky.sunColor);
    sun.intensity = baseSunIntensity;
    lightFrom.set(42, 62, -35);
    particles.setDust('#7d7870');
    particles.setRain(resolved.rain > 0);
    refreshReflections(sky, t.floor);
  }

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1200);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const particles = createParticles(scene, camera);
  const wind = createWind(scene);
  const sound = createSound();
  const hud = createHud();
  const tuning = createTuning($('tuning'));

  const myViews = {};
  const myArenaViews = {};
  const rivalViews = RIVALS.map((r) => {
    const view = createKartView(buildKartModel(r), r.flag, r.paint);
    view.root.add(nameTag(r.name, r.paint));
    return view;
  });
  const arenaRivalViews = ARENA_RIVALS.map((r) => {
    const view = createKartView(buildArenaKartModel(r), r.flag, r.paint);
    view.root.add(nameTag(r.name, r.paint));
    return view;
  });

  let race;
  let me;
  let cars = [];
  let items;
  let colors = [];
  let gameMode = 'race'; // 'race' | 'arena'
  let arenaId = ARENAS[0].id;
  let arenaRule = 'deathmatch';
  let kartType = 'comet';
  let arenaKartType = 'juggernaut';
  let custom = { ...DEFAULT_CUSTOM };
  let flag = 'fox';
  let mode = 'smart';
  let weatherPick = 'auto';
  let fuelOn = true;
  let driving = false;
  let paused = false;
  let spectating = false;
  let room = null;
  let lobby = null;
  let onlineRace = false;
  let useLock = 0;
  let dashLock = 0;
  let boostGuess = 0;
  let lastCount = 9;
  let name = '';
  let seatViews = {};
  let wrongWayFor = 0;
  let warnIn = 0;
  let resultsIn = 0;
  let cupState = null;
  let ghostRecorder = null;
  let ghostPlayer = null;
  let killerFocus = null;
  let ramKillsInMatch = 0;

  const settings = { camDist: 6.1, shadows: true, autoAccel: true };
  try {
    Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_STORE) ?? '{}'));
  } catch {
    // Ignore.
  }
  const chase = { yaw: 0, fov: 62, shake: 0, distance: settings.camDist, time: 0, y: 0, slope: 0, orbit: 0.6, finishOrbit: 0 };

  function myKartPalette(type) {
    const base = PLAYER[type] ?? PLAYER.comet;
    return {
      type,
      paint: custom.paint || base.paint,
      trim: custom.trim || base.trim,
      suit: base.suit,
      helmet: custom.helmet || custom.paint || base.paint,
      wheels: custom.wheels || 'classic',
      flame: custom.flame || 'fire',
      number: custom.number || base.number,
    };
  }

  function rebuildMyView() {
    if (gameMode === 'arena') {
      if (myArenaViews[arenaKartType]) {
        scene.remove(myArenaViews[arenaKartType].root);
        delete myArenaViews[arenaKartType];
      }
      const spec = myKartPalette(arenaKartType);
      myArenaViews[arenaKartType] = createKartView(buildArenaKartModel(spec), flag, spec.paint);
      return myArenaViews[arenaKartType];
    }
    if (myViews[kartType]) {
      scene.remove(myViews[kartType].root);
      delete myViews[kartType];
    }
    const spec = myKartPalette(kartType);
    myViews[kartType] = createKartView(buildKartModel(spec), flag, spec.paint);
    return myViews[kartType];
  }

  function clearSeatViews() {
    for (const v of Object.values(seatViews)) scene.remove(v.view.root);
    seatViews = {};
  }

  function stage(nextRace, nextMe, views, paints) {
    items?.dispose();
    ghostPlayer?.dispose();
    ghostPlayer = null;
    ghostRecorder = null;
    killerFocus = null;
    ramKillsInMatch = 0;
    for (const car of cars) scene.remove(car.view.root);
    race = nextRace;
    me = nextMe;
    colors = paints;
    cars = race.racers.map((racer, i) => {
      scene.add(views[i].root);
      views[i].root.visible = true;
      return { racer, view: views[i], trail: createTrail(), prev: pose(racer.kart) };
    });
    items = race.isArena ? createArenaItemView(scene, race) : createItemView(scene, race);
    if (!race.isArena && mode === 'timetrial' && !onlineRace && !track?.straight) {
      ghostRecorder = createGhostRecorder();
      ghostPlayer = createGhostPlayer(scene, track.id);
    }
    chase.yaw = me.kart.yaw;
    chase.y = me.kart.y;
    chase.slope = 0;
    chase.finishOrbit = 0;
    wrongWayFor = warnIn = resultsIn = 0;
    lastCount = 9;
    finalShown = false;
    paused = false;
    $('pause').hidden = true;
    hud.start(race);
    debt = 0;
    window.karthero = { race, me, kart: me.kart, laps: me.laps, track, arena, poseAt, safeSpeed, renderer, sound, room, cars };
  }

  function newRace() {
    onlineRace = false;
    spectating = false;
    if (gameMode === 'arena') {
      const botLevel = mode === 'easy' ? 'easy' : 'smart';
      const next = createArenaMatch(arena, {
        drivers: [...ARENA_RIVALS.map((r) => ({ name: r.name, kart: r.type, level: botLevel })), { name: 'You', kart: arenaKartType, human: true }],
        rule: arenaRule,
        weather: weatherPick,
      });
      myArenaViews[arenaKartType] ??= rebuildMyView();
      myArenaViews[arenaKartType].setFlag(flag);
      const spec = myKartPalette(arenaKartType);
      stage(next, next.racers.at(-1), [...arenaRivalViews, myArenaViews[arenaKartType]], [...ARENA_RIVALS.map((d) => d.paint), spec.paint]);
      return;
    }

    const free = mode === 'free' || Boolean(track.straight) || room !== null;
    const soloTrial = mode === 'timetrial' && !free;
    const rivals = free || soloTrial ? [] : RIVALS;
    const botLevel = mode === 'easy' ? 'easy' : 'smart';
    const next = createRace(track, {
      drivers: [...rivals.map((r) => ({ name: r.name, kart: r.type, level: botLevel })), { name: 'You', kart: kartType, human: true }],
      laps: free ? Infinity : 3,
      items: !free && !soloTrial,
      fuel: fuelOn && !free,
      weather: weatherPick,
    });
    myViews[kartType] ??= rebuildMyView();
    myViews[kartType].setFlag(flag);
    const spec = myKartPalette(kartType);
    stage(next, next.racers.at(-1), [...(free ? [] : rivalViews), myViews[kartType]], [...rivals.map((d) => d.paint), spec.paint]);
  }

  function seatView(place, driver, isMe, isArena = false) {
    const seat = SEATS[place % SEATS.length];
    const c = driver.custom ?? {};
    const paint = c.paint || seat.paint;
    const trim = c.trim || seat.trim;
    const key = `${isArena ? 'A' : 'R'}:${place}:${driver.kart}:${paint}:${trim}:${c.wheels ?? 'classic'}:${c.flame ?? 'fire'}:${c.number ?? seat.number}:${c.helmet ?? ''}`;
    seatViews[key] ??= {
      view: createKartView((isArena ? buildArenaKartModel : buildKartModel)({
        type: driver.kart,
        paint,
        trim,
        suit: seat.suit,
        helmet: c.helmet || paint,
        wheels: c.wheels || (isArena ? 'offroad' : 'classic'),
        flame: c.flame || 'fire',
        number: c.number || seat.number,
      }), 'fox', paint),
      tag: null,
      paint,
    };
    const kept = seatViews[key];
    const flown = currentFlag(driver.flag);
    kept.view.setFlag(isFlag(flown) ? flown : 'fox');
    if (kept.tag) {
      kept.view.root.remove(kept.tag);
      kept.tag.material.map.dispose();
      kept.tag.material.dispose();
      kept.tag = null;
    }
    if (!isMe) kept.view.root.add((kept.tag = nameTag(driver.name, paint)));
    return kept.view;
  }

  function startOnline(info) {
    building++;
    const isArena = info.mode === 'arena';
    if (isArena) loadArena(info.track, info.weather ?? 'auto');
    else loadTrack(info.track, info.weather ?? 'auto');
    tuning.suspend();
    onlineRace = true;
    spectating = info.you === null;

    const next = isArena
      ? createArenaMatch(arena, {
          drivers: info.drivers,
          rule: info.arenaRule ?? 'deathmatch',
          timeLimit: info.timeLimit ?? ARENA_TIME,
          koLimit: info.koLimit ?? ARENA_KO_LIMIT,
          weather: info.weather ?? 'auto',
          authority: false,
        })
      : createRace(track, {
          drivers: info.drivers,
          laps: info.laps,
          weather: info.weather ?? 'auto',
          fuel: info.fuel ?? true,
          authority: false,
        });
    next.countdown = info.countdown;
    for (const r of next.racers) r.remote = r.id !== info.you;
    const views = info.drivers.map((d, i) => seatView(i, d, i === info.you, isArena));
    const paints = info.drivers.map((d, i) => d.custom?.paint || SEATS[i % SEATS.length].paint);
    const focusRacer = spectating ? next.racers[0] : next.racers[info.you];
    stage(next, focusRacer, views, paints);
    room.attach(next, spectating ? null : me);
    $('results').hidden = true;
    showDriving();
    hud.say(spectating ? 'Spectating live match' : isArena ? 'Battle Ready!' : 'Get ready!', 2.4);
  }

  const pose = ({ x, y, z, yaw }) => ({ x, y, z, yaw });
  const myCar = () => cars[me.id];
  function useOnline() {
    if (spectating) return;
    const now = performance.now();
    if (!me.item || me.finished || me.respawn > 0 || me.kart.spin > 0 || me.kart.fall > 0 || race.countdown > 0 || now < useLock) return;
    useLock = now + 280;
    room?.send({ t: 'u' });
    if (BOOST[me.item]) {
      me.kart.boost = Math.max(me.kart.boost, BOOST[me.item]);
      boostGuess = now;
    }
  }

  function swapOnline() {
    if (!spectating && me.spare && !me.finished && !(me.respawn > 0)) room?.send({ t: 'w' });
  }

  let finalShown = false;
  let offline = false;
  function reset() {
    if (spectating || race.isArena || me.finished || race.countdown > 0 || me.kart.fall > 0) return;
    resetKart(me.kart, track);
    Object.assign(myCar().prev, pose(me.kart));
    chase.yaw = me.kart.yaw;
    myCar().trail.lastSkid = null;
  }

  function togglePause() {
    if (!driving) return;
    paused = !paused;
    $('pause').hidden = !paused;
    $('pauseRestart').hidden = onlineRace;
    if (paused) sound.setMusic(false);
    else if (race.countdown === 0) sound.setMusic(true, !race.isArena && me.laps?.lap === race.totalLaps ? 1.12 : 1);
  }

  const input = createInput((code) => {
    if (code === 'Escape' && driving) {
      togglePause();
      return;
    }
    if (!driving || paused) return;
    if (code === 'KeyR') reset();
    if (code === 'KeyT' && !onlineRace && !race.isArena) tuning.toggle();
    if (code === 'KeyM') toggleMute();
    if (code === 'KeyH') sound.play('horn', (race.isArena ? ARENA_KARTS[me.type] : KARTS[me.type])?.pitch ?? 1);
    if (spectating && (code === 'ArrowRight' || code === 'KeyD')) {
      me = race.racers[(me.id + 1) % race.racers.length];
      hud.say(`Watching ${me.name}`, 1.2);
    }
  });

  const showMute = () => ($('mute').textContent = sound.muted ? '🔇' : '🔊');
  function toggleMute() {
    sound.toggleMute();
    showMute();
  }
  showMute();

  function step(controls) {
    for (const car of cars) Object.assign(car.prev, pose(car.racer.kart));
    const bestBefore = me.laps?.best ?? null;
    const coolBefore = !overheated(me.kart);
    if (race.isArena) {
      if (onlineRace && !spectating && controls.trick && !me.eliminated && me.respawn <= 0 && me.dashCd <= 0 && !me.kart.air && race.countdown === 0 && performance.now() > dashLock) {
        dashLock = performance.now() + 250;
        room?.send({ t: 'dash' });
        me.dashCd = 3.0;
        me.dashActive = 0.45;
        me.kart.boost = Math.max(me.kart.boost, 0.45);
        me.kart.vx += Math.sin(me.kart.yaw) * 22;
        me.kart.vz += Math.cos(me.kart.yaw) * 22;
      }
      stepArena(race, spectating ? {} : { [me.id]: controls }, STEP, arenaBotInput);
      if (race.over && !onlineRace && !finalShown) {
        sound.setMusic(false);
        showFinishResults();
      }
    } else {
      stepRace(race, spectating ? {} : { [me.id]: controls }, STEP);
      if (ghostRecorder && race.countdown === 0 && !me.finished) ghostRecorder.record(race.time, me.kart);
      if (track.straight) {
        const jump = me.kart.z - myCar().prev.z;
        if (Math.abs(jump) > track.length / 2) myCar().prev.z += Math.sign(jump) * track.length;
      }
    }
    if (coolBefore && overheated(me.kart)) sound.play('hot');
    if (me.kart.hit > 5) {
      chase.shake = Math.max(chase.shake, Math.min(1, me.kart.hit / 18));
      particles.burst(me.kart.x, me.kart.y, me.kart.z, '#ffe9a0', 14);
      sound.play('hit', me.kart.hit / 22);
      buzz(40);
    }
    for (const e of race.events.splice(0)) onEvent(e, bestBefore);
  }

  function onEvent(e, bestBefore) {
    const mine = e.racer === me.id && !spectating;
    const near = e.x === undefined ? 1 : Math.max(0, 1 - Math.hypot(e.x - me.kart.x, e.z - me.kart.z) / 75);
    const racer = race.racers[e.racer];
    switch (e.type) {
      case 'count':
        if (e.number > 3 || e.number >= lastCount) break;
        lastCount = e.number;
        hud.say(e.number, 0.95);
        sound.play('beep');
        break;
      case 'go':
        hud.say(race.isArena ? 'FIGHT!' : 'GO!', 1.2);
        sound.play('go');
        sound.setMusic(true, race.isArena ? 1.08 : 1);
        break;
      case 'pad':
        if (mine) {
          sound.play('pad');
          buzz(25);
        }
        break;
      case 'driftBoost':
        if (near) particles.burst(e.x, e.y, e.z, ['#fff', '#38c8ff', '#ff9d1e', '#d64dff'][e.tier], 20);
        if (mine) {
          sound.play('driftBoost', e.tier);
          hud.say(['', 'Mini-Turbo!', 'Super Turbo!', 'ULTRA TURBO!'][e.tier], 0.9);
          buzz(30 + e.tier * 15);
        }
        break;
      case 'trick':
        if (near) particles.burst(e.x, e.y, e.z, '#ffe94d', 16);
        if (mine) {
          sound.play('trick');
          hud.say('Air Trick!', 0.9);
          buzz(30);
        }
        break;
      case 'draft':
        if (mine) {
          sound.play('draft');
          hud.say('Slipstream!', 0.9);
        }
        break;
      case 'fuel':
        if (near) particles.burst(e.x, e.y, e.z, '#3dff8f', 16);
        if (mine) {
          sound.play('fuel');
          hud.say('Refueled!', 1.0);
        }
        break;
      case 'repair':
        if (near) particles.burst(e.x, e.y, e.z, '#3dff8f', 18);
        if (mine) {
          sound.play('repair');
          hud.say('+45 HP Repaired!', 1.1);
        }
        break;
      case 'lowFuel':
        if (mine) {
          sound.play('lowFuel');
          hud.say('LOW FUEL!', 1.4);
          buzz([40, 40, 40]);
        }
        break;
      case 'box':
        if (near) particles.burst(e.x, e.y, e.z, '#7fe3ff', 18);
        if (mine) sound.play('pickup');
        break;
      case 'item':
        if (mine) sound.play('gotItem');
        break;
      case 'swap':
        if (mine) sound.play('swap');
        break;
      case 'use':
        if (e.item === 'nitro' || e.item === 'triple') {
          if (onlineRace && mine && performance.now() - boostGuess > 1500) me.kart.boost = Math.max(me.kart.boost, BOOST[e.item]);
          if (onlineRace && mine) boostGuess = 0;
          if (near) particles.burst(e.x, e.y, e.z, '#ffb300', 18);
          sound.play('boost', 2, near);
        } else if (e.item === 'cannon') sound.play('cannon', null, near);
        else if (e.item === 'star' || e.item === 'overdrive') sound.play('star', null, near);
        else if (e.item === 'rocket' || e.item === 'disc' || e.item === 'freeze' || e.item === 'missile' || e.item === 'scatter') sound.play('launch', null, near);
        else if (e.item === 'shield' || e.item === 'armor') sound.play('shield', null, near);
        else if (e.item === 'magnet') sound.play('magnet', null, near);
        else if (e.item !== 'pulse' && e.item !== 'shock') sound.play('drop', null, near);
        break;
      case 'pulse':
        items.pulse(e.x, e.y, e.z, race.isArena ? 17 : PULSE_RADIUS);
        sound.play('pulse', null, near);
        break;
      case 'explode':
        items.explode(e.x, e.y, e.z, true);
        particles.burst(e.x, e.y, e.z, '#ff9d1e', 36);
        sound.play('explode', null, near);
        if (near > 0.7) chase.shake = Math.max(chase.shake, near * 0.7);
        break;
      case 'splat':
        particles.burst(e.x, e.y, e.z, '#7b4dff', 14);
        sound.play('splat', null, near);
        break;
      case 'blocked':
        particles.burst(e.x, e.y, e.z, '#8fd0ff', 26);
        sound.play('block', null, near);
        if (mine) hud.say('Blocked!');
        break;
      case 'arenaHit':
        if (near) particles.burst(e.x, e.y, e.z, '#ff8a1f', 20);
        if (e.cause === 'ram') sound.play('ram', null, near);
        if (mine) {
          chase.shake = Math.max(chase.shake, 0.7);
          hud.hitFlash();
          buzz(60);
        } else if (e.by === me.id) {
          hud.say(`${e.cause === 'ram' ? 'Speared' : 'Hit'} ${racer.name}! -${e.dmg}`, 1.0);
        }
        break;
      case 'dash':
        if (near) particles.burst(e.x, e.y + 0.5, e.z, '#ff9d1e', 18);
        sound.play('dash', null, near);
        break;
      case 'crown':
        if (near) particles.burst(e.x, e.y, e.z, '#ffd43b', 24);
        sound.play('crown', null, near);
        hud.feed(`👑 ${racer.name} grabbed the Crown!`);
        if (mine) hud.say('CROWN SECURED!', 1.4);
        break;
      case 'crownDrop':
        if (near) particles.burst(e.x, e.y, e.z, '#ffd43b', 16);
        hud.feed('👑 Crown dropped!');
        break;
      case 'ko':
        items.explode(e.x, e.y, e.z, true);
        particles.burst(e.x, e.y, e.z, '#ff4a1f', 48);
        sound.play('ko', null, near);
        if (mine) {
          chase.shake = 1.2;
          hud.hitFlash();
          hud.say(e.eliminated ? 'ELIMINATED!' : (e.by !== undefined && e.by !== me.id ? `KO'd by ${race.racers[e.by]?.name ?? '?'}!` : 'KNOCKED OUT!'), 2.1);
          if (e.by !== undefined && e.by !== me.id) killerFocus = { id: e.by, until: performance.now() + 2300 };
          buzz(150);
        } else if (e.by === me.id) {
          if (e.cause === 'ram') ramKillsInMatch++;
          hud.say(`🔥 KO! ${racer.name}`, 1.6);
          hud.feed(`💀 You KO'd ${racer.name}!`);
          buzz(70);
        } else if (e.by !== undefined) {
          hud.feed(`💀 ${race.racers[e.by]?.name ?? '?'} KO'd ${racer.name}`);
        }
        break;
      case 'respawn':
        if (near) particles.burst(e.x, e.y, e.z, '#58e6ff', 22);
        if (cars[racer.id]) Object.assign(cars[racer.id].prev, pose(racer.kart));
        if (mine) {
          chase.yaw = racer.kart.yaw;
          chase.y = racer.kart.y;
          hud.say('Back in Action!', 1.0);
        }
        break;
      case 'freeze':
        particles.burst(e.x, e.y, e.z, '#8ae6ff', 24);
        sound.play('freeze', null, near);
        if (onlineRace) racer.kart.frozen = e.seconds;
        if (mine) {
          hud.say('Frozen!');
          buzz(60);
        } else if (e.by === me.id) {
          hud.say(`You froze ${racer.name}!`);
          hud.feed(`❄️ ${me.name} froze ${racer.name}`);
        }
        break;
      case 'magnet':
        particles.burst(e.x, e.y, e.z, '#ff6a4d', 18);
        if (mine) hud.say('EMP Drained!');
        else if (e.by === me.id) hud.feed(`🧲 ${me.name} zapped ${racer.name}`);
        break;
      case 'hit':
        particles.burst(e.x, e.y, e.z, '#ffe9a0', 22);
        sound.play('spin', null, near);
        if (onlineRace) {
          racer.kart.spin = racer.kart.spinTotal = e.seconds;
          if (mine) Object.assign(me.kart, { boost: 0, burning: false, burnout: 0, drifting: 0, driftTier: 0 });
        }
        if (mine) {
          chase.shake = 1;
          buzz(120);
          hud.say({ rocket: 'Rocketed!', mine: 'Boom!', oil: 'Slipped!', pulse: 'Zapped!', disc: 'Sliced!', fake: 'Tricked!', star: 'Smashed!' }[e.cause] ?? 'Hit!');
        } else if (e.by === me.id) {
          hud.say(`You hit ${racer.name}!`);
          hud.feed(`💥 ${me.name} hit ${racer.name}`);
        } else if (e.by !== undefined) {
          hud.feed(`💥 ${race.racers[e.by]?.name ?? '?'} hit ${racer.name}`);
        }
        break;
      case 'bump':
        if (near) particles.burst(e.x, e.y, e.z, '#ffe9a0', 6);
        if (e.a === me.id || e.b === me.id) {
          sound.play('hit', e.strength / 30);
          chase.shake = Math.max(chase.shake, Math.min(0.5, e.strength / 30));
          if (onlineRace && e.nx !== undefined) {
            const sign = e.a === me.id ? -1 : 1;
            const impulse = Math.min(8, e.strength * 0.45);
            me.kart.vx += e.nx * impulse * sign;
            me.kart.vz += e.nz * impulse * sign;
          }
        }
        break;
      case 'launch':
        if (near) particles.burst(e.x, e.y, e.z, '#ffd98a', 16);
        sound.play('boost', 2, near);
        if (mine) {
          chase.shake = Math.max(chase.shake, 0.35);
          hud.say(e.strength > 0.95 ? 'Perfect launch!' : 'Launch!', 1.1);
        }
        break;
      case 'land':
        if (near) particles.burst(e.x, e.y - 0.4, e.z, theme.dust, Math.min(16, 4 + e.strength));
        if (mine) {
          chase.shake = Math.max(chase.shake, Math.min(0.6, e.strength / 22));
          sound.play('hit', e.strength / 34);
        }
        break;
      case 'fall':
        if (mine) {
          hud.say('Whoa!');
          sound.play('fall');
        }
        break;
      case 'rescue':
        Object.assign(cars[racer.id].prev, pose(racer.kart));
        cars[racer.id].trail.lastSkid = null;
        if (mine) {
          chase.yaw = racer.kart.yaw;
          chase.y = racer.kart.y;
          sound.play('rescue');
        }
        break;
      case 'lap':
        if (mine && !me.finished) {
          const record = bestBefore === null || me.laps.last < bestBefore;
          const final = me.laps.lap === race.totalLaps;
          if (final) sound.setMusic(true, 1.13);
          hud.say(final ? 'Final lap!' : `${formatTime(me.laps.last)}${record && bestBefore !== null ? ' · Best lap!' : ''}`, 2.2);
          sound.play(record ? 'best' : 'lap');
        }
        break;
      case 'finish':
        if (mine) {
          hud.say('Finish!', 2.4);
          sound.play('best');
          sound.setMusic(false);
          for (let i = 0; i < 4; i++) {
            particles.burst(me.kart.x + (i - 1.5) * 2, me.kart.y + 1.5, me.kart.z, ['#ffc83d', '#22e6ff', '#ff5fb0', '#3dff8f'][i], 20);
          }
          resultsIn = 2.4;
        }
        break;
    }
  }

  const look = new THREE.Vector3();
  function draw(alpha, dt, lookBack) {
    for (const { racer, view, trail, prev } of cars) {
      view.root.visible = !race.isArena || (racer.respawn <= 0 && !racer.eliminated);
      if (!view.root.visible) continue;
      const { kart } = racer;
      const x = prev.x + (kart.x - prev.x) * alpha;
      const y = prev.y + (kart.y - prev.y) * alpha;
      const z = prev.z + (kart.z - prev.z) * alpha;
      const yaw = prev.yaw + (kart.yaw - prev.yaw) * alpha;
      view.update(kart, x, y, z, yaw, dt);
      const visible = racer === me || Math.hypot(x - me.kart.x, z - me.kart.z) < 110;
      if (driving && (race.countdown === 0 || kart.burning) && visible) particles.emitFor(kart, x, y, z, yaw, dt, trail);
    }
    ghostPlayer?.update(race.countdown === 0 ? race.time : 0);
    const lockTargetId = race.isArena && !me.eliminated && me.respawn <= 0 && me.item === 'missile' ? (pickTarget(race, me)?.id ?? null) : null;
    items.update(dt, cars.map((c) => c.view.root), particles, { camera, lockTargetId, meId: me.id });
    particles.update(dt);

    if (world?.userData.lightning > 0) {
      const flash = world.userData.lightning;
      sun.intensity = baseSunIntensity + flash * 5;
      hemi.intensity = baseHemiIntensity + flash * 2.5;
      if (flash > 0.9 && lastLightning <= 0.9 && driving) sound.play('thunder');
      lastLightning = flash;
    } else {
      sun.intensity = baseSunIntensity;
      hemi.intensity = baseHemiIntensity;
      lastLightning = 0;
    }

    const { kart } = me;
    const { x, y, z } = myCar().view.root.position;
    const yaw = myCar().view.root.rotation.y;
    if (!calm) wind.update(theme.quiet ? { speed: 0, boost: 0 } : kart, x, chase.y, z, chase.yaw, dt);
    const turn = Math.atan2(Math.sin(yaw - chase.yaw), Math.cos(yaw - chase.yaw));
    chase.yaw += turn * (1 - Math.exp(-5.5 * dt));
    chase.y += (y - chase.y) * (1 - Math.exp(-16 * dt));
    const slopeNow = kart.air ? 0 : rise(kart.road, Math.sin(chase.yaw), Math.cos(chase.yaw));
    chase.slope += (slopeNow - chase.slope) * (1 - Math.exp(-4 * dt));
    const way = lookBack ? -1 : 1;
    const slope = chase.slope * way;
    const fx = Math.sin(chase.yaw) * way;
    const fz = Math.cos(chase.yaw) * way;
    chase.shake *= Math.exp(-7 * dt);
    chase.time += dt;
    const fast = Math.max(0, Math.min(1.5, kart.speed / TUNING.maxSpeed));
    const boosting = kart.boost > 0 || kart.star > 0;
    const baseDist = settings.camDist + (race.isArena ? 0.6 : 0);
    chase.distance += ((boosting ? baseDist + 1.0 : baseDist - 0.2 + fast * 0.3) - chase.distance) * (1 - Math.exp(-4 * dt));
    const shake = calm ? 0 : chase.shake * 0.5;
    const rumble = calm ? 0 : Math.max(0, fast - 0.6) * 0.035 + (boosting ? 0.035 : 0) + (kart.burning ? 0.03 : 0) + (kart.offroad ? fast * 0.12 : 0);
    const bobX = Math.sin(chase.time * 53) * rumble + (Math.random() - 0.5) * shake;
    const bobY = Math.sin(chase.time * 67) * rumble + (Math.random() - 0.5) * shake;

    if (!driving) {
      chase.orbit += calm ? 0 : dt * 0.35;
      const a = yaw + Math.PI * 0.15 + Math.sin(chase.orbit) * 0.75;
      const far = camera.aspect < 1 ? 9.5 : 7.5;
      camera.position.set(x + Math.sin(a) * far, y + 2.4, z + Math.cos(a) * far);
      camera.lookAt(look.set(x, y - (camera.aspect < 1 ? 1.6 : 1), z));
    } else if (race.isArena && me.respawn > 0 && killerFocus && performance.now() < killerFocus.until && cars[killerFocus.id]) {
      const kPos = cars[killerFocus.id].view.root.position;
      camera.position.set(kPos.x + 7.5, kPos.y + 4.5, kPos.z + 7.5);
      camera.lookAt(look.set(kPos.x, kPos.y + 0.9, kPos.z));
    } else if (me.finished && !spectating) {
      chase.finishOrbit += dt * 0.9;
      const a = yaw + chase.finishOrbit;
      camera.position.set(x + Math.sin(a) * 6.8, y + 2.6, z + Math.cos(a) * 6.8);
      camera.lookAt(look.set(x, y + 0.8, z));
    } else if (kart.fall > 0) {
      camera.lookAt(look.set(x, y, z));
    } else {
      camera.position.set(x - fx * chase.distance - fz * bobX, chase.y + 2.75 - slope * chase.distance * 0.8 + bobY, z - fz * chase.distance + fx * bobX);
      camera.lookAt(look.set(x + fx * 6, chase.y + 1.25 + slope * 6, z + fz * 6));
    }
    if (!calm && driving && !me.finished) camera.rotateZ(kart.yawRate * fast * -0.018 * way);
    const base = camera.aspect < 1 ? 78 : 62;
    const want = !driving ? 50 : base + (calm ? 0 : fast * 14 + (boosting ? 12 : 0));
    chase.fov += (want - chase.fov) * (1 - Math.exp(-5 * dt));
    camera.fov = chase.fov;
    camera.updateProjectionMatrix();

    world.userData.update(dt, camera);
    sky.position.set(x, y, z);
    sun.target.position.set(x, y, z);
    sun.position.copy(sun.target.position).add(lightFrom);
    const rocket = hud.update(race, me, wrongWayFor > 1 && !spectating && !race.isArena, colors, {
      ghostTime: ghostPlayer?.bestTime ?? null,
    });
    warnIn -= dt;
    if (rocket !== null && driving && !me.finished && warnIn <= 0) {
      sound.play('warn');
      warnIn = Math.max(0.12, Math.min(0.7, rocket / 130));
    }
    renderer.render(scene, camera);
  }

  let frames = 0;
  let frameTime = 0;
  function adaptSharpness(dt) {
    if (!driving || paused || dt >= 0.1) return;
    frames++;
    frameTime += dt;
    if (frameTime < 2) return;
    if (frames / frameTime < 52 && sharpness > 0.7) {
      sharpness = Math.max(0.7, sharpness * 0.87);
      renderer.setPixelRatio(sharpness);
    }
    frames = frameTime = 0;
  }

  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => sound.unlock());

  let last = performance.now();
  let debt = 0;
  const frame = (now) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    adaptSharpness(dt);
    const controls = input.read();
    if (driving && !paused) {
      debt += dt;
      let use = input.takeUse();
      let swap = input.takeSwap();
      if (onlineRace) {
        if (use) useOnline();
        if (swap) swapOnline();
        use = swap = false;
        const left = room?.countdown() ?? null;
        if (race.countdown > 0 && left !== null) {
          race.countdown = left > 0 ? left + Math.floor(debt / STEP) * STEP : STEP;
        }
      }
      while (debt >= STEP) {
        step({ ...controls, use, swap });
        use = swap = false;
        debt -= STEP;
      }
      if (use) input.holdUse();
      if (swap) input.holdSwap();
      const { kart } = me;
      const backwards = !race.isArena && kart.spin <= 0 && kart.vx * kart.road.tx + kart.vz * kart.road.tz < -3;
      wrongWayFor = backwards ? wrongWayFor + dt : 0;
      const waiting = race.countdown > 0;
      const pitch = (race.isArena ? ARENA_KARTS[me.type] : KARTS[me.type])?.pitch ?? 1;
      sound.update(waiting ? { ...kart, speed: 0 } : kart, controls, TUNING.maxSpeed, dt, pitch, !theme.quiet);
      if (me.finished && !spectating && !finalShown) {
        resultsIn -= dt;
        if (resultsIn <= 0) showFinishResults();
      }
      if (onlineRace && room) {
        room.frame(dt);
        for (const car of cars) if (car.racer.remote) Object.assign(car.prev, pose(car.racer.kart));
        $('netStatus').hidden = !offline && room.silentFor() < 1500 || finalShown;
      }
    }
    draw(debt / STEP, dt, controls.back && driving && !paused);
  };

  function recordCareerAndBadges({ cupWon = false } = {}) {
    if (spectating) return '';
    const isTrial = !race.isArena && mode === 'timetrial' && !onlineRace;
    let badgeText = '';
    if (isTrial && me.finished && ghostRecorder && saveGhost(track.id, me.time, ghostRecorder.frames)) {
      badgeText = '👻 New Ghost Record!';
    }
    const { newlyUnlocked } = recordMatchOutcome({
      isArena: Boolean(race.isArena),
      won: me.rank === 1,
      cupWon,
      timeTrial: isTrial && Boolean(me.finished),
      arenaRule: race.rule ?? 'deathmatch',
      kills: me.kills ?? 0,
      ramKills: ramKillsInMatch,
      damage: me.damageDealt ?? 0,
    });
    if (newlyUnlocked.length) {
      sound.play('achieve');
      const names = newlyUnlocked.map((a) => `${a.icon} ${a.name}`).join(', ');
      badgeText = [badgeText, `Unlocked: ${names}`].filter(Boolean).join(' · ');
    }
    return badgeText;
  }

  function showFinishResults() {
    finalShown = true;
    if (race.isArena) {
      const extraBest = recordCareerAndBadges();
      $('again').textContent = onlineRace ? 'Back to lobby' : 'Battle again';
      hud.results(race, me, { online: onlineRace, extraBest });
      return;
    }
    if (cupState) {
      const order = standings(race);
      order.forEach((r, idx) => {
        const entry = cupState.scores.get(r.name);
        if (entry) {
          entry.points += CUP_POINTS[idx] ?? 2;
          entry.hits += r.hitsLanded;
        }
      });
      const sorted = [...cupState.scores.values()]
        .sort((a, b) => b.points - a.points)
        .map((s, idx) => ({ ...s, rank: idx + 1 }));
      const isLast = cupState.index + 1 >= cupState.tracks.length;
      const extraBest = isLast ? recordCareerAndBadges({ cupWon: sorted[0]?.isMe }) : '';
      $('resultCol4').textContent = 'Points';
      $('again').textContent = isLast ? 'New Cup' : `Next Race (${cupState.index + 2}/${cupState.tracks.length})`;
      hud.results(race, me, { cupStandings: sorted, cupProgress: isLast ? null : `${cupState.index + 1}/${cupState.tracks.length}`, extraBest });
    } else {
      const extraBest = recordCareerAndBadges();
      $('resultCol4').textContent = 'Time';
      $('again').textContent = onlineRace ? 'Back to lobby' : 'Race again';
      hud.results(race, me, { online: onlineRace, extraBest });
    }
  }

  // ------------------------------------------------------------ menu & customization
  const pressed = (attr, value) => {
    for (const b of document.querySelectorAll(`[data-${attr}]`)) b.setAttribute('aria-pressed', b.dataset[attr] === String(value));
  };
  const remember = () => {
    if (room && !onlineRace) {
      room.send({
        t: 'me',
        kart: kartType,
        arenaKart: arenaKartType,
        flag,
        custom,
        map: document.querySelector('[data-track][aria-pressed=true]')?.dataset.track,
        arena: document.querySelector('[data-arena][aria-pressed=true]')?.dataset.arena,
      });
    }
    try {
      localStorage.setItem(STORE, JSON.stringify({
        gameMode, track: track?.id ?? TRACKS[0].id, arena: arenaId, arenaRule,
        kart: kartType, arenaKart: arenaKartType, mode, flag, name, weather: weatherPick, fuel: fuelOn, custom,
      }));
    } catch {
      // Ignore.
    }
  };

  function applyGameModeUI() {
    const isArena = gameMode === 'arena';
    document.body.classList.toggle('arena', isArena);
    pressed('gamemode', gameMode);
    $('tracks').hidden = isArena;
    $('arenas').hidden = !isArena;
    $('karts').hidden = isArena;
    $('arenaKarts').hidden = !isArena;
    $('fuelGroup').hidden = isArena;
    $('arenaRuleGroup').hidden = !isArena;
    for (const b of document.querySelectorAll('[data-mode="cup"], [data-mode="timetrial"], [data-mode="free"]')) {
      b.hidden = isArena;
    }
    $('mapTitle').textContent = isArena ? 'Battle Arena' : 'Map';
    $('vehTitle').textContent = isArena ? 'Battle Rig' : 'Kart';
    $('go').textContent = isArena ? 'Battle!' : 'Drive';
    if ($('startRoom')) $('startRoom').textContent = isArena ? 'Start Battle' : 'Start race';
    if (isArena && !['easy', 'smart'].includes(mode)) {
      mode = 'smart';
      pressed('mode', mode);
    }
    if (isArena) {
      loadArena(arenaId, weatherPick);
      $('kartBlurb').textContent = ARENA_KARTS[arenaKartType].blurb;
      $('startText').textContent = `${arena.name}: ${ARENA_RULES[arenaRule]?.blurb ?? arena.blurb}`;
    } else {
      loadTrack(track?.id ?? TRACKS[0].id, weatherPick);
      $('kartBlurb').textContent = KARTS[kartType].blurb;
      $('startText').textContent = `${track.name}: ${track.blurb}`;
    }
    newRace();
  }

  for (const b of document.querySelectorAll('[data-gamemode]')) {
    b.onclick = () => {
      const next = b.dataset.gamemode;
      if (room && !onlineRace) {
        if (lobby?.host === lobby?.you) room.send({ t: 'mode', mode: next });
        return;
      }
      gameMode = next;
      applyGameModeUI();
      remember();
    };
  }

  function chooseKart(type) {
    kartType = type;
    pressed('kart', type);
    $('kartBlurb').textContent = KARTS[type].blurb;
    newRace();
    remember();
  }
  function chooseArenaKart(type) {
    arenaKartType = type;
    pressed('arenakart', type);
    $('kartBlurb').textContent = ARENA_KARTS[type].blurb;
    newRace();
    remember();
  }
  function chooseFlag(next) {
    flag = next;
    pressed('flag', next);
    $('flagText').classList.toggle('on', next.startsWith('custom:'));
    myViews[kartType]?.setFlag(next);
    myArenaViews[arenaKartType]?.setFlag(next);
    remember();
  }

  for (const [key, mascot] of Object.entries(MASCOTS)) {
    const button = document.createElement('button');
    button.className = 'flag';
    button.dataset.flag = key;
    button.title = mascot.name;
    button.setAttribute('aria-label', `${mascot.name} flag`);
    const canvas = document.createElement('canvas');
    drawFlag(canvas, key);
    button.append(canvas);
    button.onclick = () => chooseFlag(key);
    $('flags').insertBefore(button, $('flagText'));
  }
  $('flagText').oninput = (e) => {
    if (e.isComposing) return;
    const text = firstCharacters($('flagText').value);
    if (text) chooseFlag(`custom:${text}`);
  };
  $('flagText').onchange = () => {
    const text = firstCharacters($('flagText').value);
    $('flagText').value = text;
    if (text) chooseFlag(`custom:${text}`);
    else if (flag.startsWith('custom:')) chooseFlag('fox');
  };

  let building = 0;
  function chooseTrack(id) {
    pressed('track', id);
    $('startText').textContent = 'Building the map…';
    const mine = ++building;
    setTimeout(() => {
      if (mine !== building || driving) return;
      if (gameMode === 'race') {
        loadTrack(id, weatherPick);
        newRace();
        const def = tracks[id];
        $('startText').textContent = `${def.name}: ${def.blurb}`;
      }
      remember();
    }, 40);
  }
  function chooseArena(id) {
    arenaId = id;
    pressed('arena', id);
    if (gameMode === 'arena') {
      loadArena(id, weatherPick);
      newRace();
      $('startText').textContent = `${arena.name}: ${arena.blurb}`;
    }
    remember();
  }

  for (const def of maps) {
    const card = document.createElement('button');
    card.className = 'card';
    card.dataset.track = def.id;
    const canvas = document.createElement('canvas');
    const title = document.createElement('span');
    title.textContent = def.name;
    const votes = document.createElement('span');
    votes.className = 'votes';
    card.append(canvas, title, votes);
    card.onclick = () => chooseTrack(def.id);
    $('tracks').append(card);
    drawThumb(canvas, tracks[def.id], THEMES[def.id].menu);
  }
  for (const def of ARENAS) {
    const card = document.createElement('button');
    card.className = 'card';
    card.dataset.arena = def.id;
    const canvas = document.createElement('canvas');
    const title = document.createElement('span');
    title.textContent = def.name;
    const votes = document.createElement('span');
    votes.className = 'votes';
    card.append(canvas, title, votes);
    card.onclick = () => chooseArena(def.id);
    $('arenas').append(card);
    drawArenaThumb(canvas, def);
  }

  function buildVehicleCards(dict, statFn, container, attr, onClick) {
    for (const [key, def] of Object.entries(dict)) {
      const card = document.createElement('button');
      card.className = 'card';
      card.dataset[attr] = key;
      const title = document.createElement('span');
      title.textContent = def.name;
      const bars = document.createElement('dl');
      for (const [stat, value] of Object.entries(statFn(key))) {
        const label = document.createElement('dt');
        label.textContent = stat;
        const bar = document.createElement('dd');
        bar.style.setProperty('--v', value);
        bar.setAttribute('aria-label', `${Math.round(value * 100)}%`);
        bars.append(label, bar);
      }
      card.append(title, bars);
      card.onclick = () => onClick(key);
      container.append(card);
    }
  }
  buildVehicleCards(KARTS, statBars, $('karts'), 'kart', chooseKart);
  buildVehicleCards(ARENA_KARTS, arenaStatBars, $('arenaKarts'), 'arenakart', chooseArenaKart);

  for (const key of WEATHER_CHOICES) {
    const w = WEATHERS[key];
    const b = document.createElement('button');
    b.className = 'alt smallBtn';
    b.dataset.weather = key;
    b.title = w.blurb;
    b.textContent = `${w.icon} ${w.name}`;
    b.onclick = () => {
      if (room && !onlineRace) {
        if (lobby?.host === lobby?.you) room.send({ t: 'weather', weather: key });
        return;
      }
      weatherPick = key;
      pressed('weather', key);
      if (gameMode === 'arena') loadArena(arenaId, weatherPick);
      else loadTrack(track.id, weatherPick);
      newRace();
      remember();
    };
    $('weathers').append(b);
  }

  $('fuelToggle').onclick = () => {
    if (room && !onlineRace) {
      if (lobby?.host === lobby?.you) room.send({ t: 'fuel', fuel: !fuelOn });
      return;
    }
    fuelOn = !fuelOn;
    $('fuelToggle').textContent = fuelOn ? '⛽ On' : '⛽ Off';
    $('fuelToggle').setAttribute('aria-pressed', fuelOn);
    newRace();
    remember();
  };

  for (const [k, def] of Object.entries(ARENA_RULES)) {
    const b = document.createElement('button');
    b.className = 'alt smallBtn';
    b.dataset.arenarule = k;
    b.title = def.blurb;
    b.textContent = def.name;
    b.onclick = () => {
      if (room && !onlineRace) {
        if (lobby?.host === lobby?.you) room.send({ t: 'arenaRule', rule: k });
        return;
      }
      arenaRule = k;
      pressed('arenarule', k);
      if (gameMode === 'arena') $('startText').textContent = `${arena.name}: ${def.blurb}`;
      newRace();
      remember();
    };
    $('arenaRules').append(b);
  }

  function setupSwatches(containerId, field) {
    const box = $(containerId);
    const none = document.createElement('button');
    none.className = 'swatch';
    none.style.background = 'linear-gradient(135deg,#fff,#999)';
    none.title = 'Default';
    none.onclick = () => {
      custom[field] = '';
      refreshCustomUI();
    };
    box.append(none);
    for (const hex of PAINT_PALETTE) {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.style.background = hex;
      b.dataset.hex = hex;
      b.onclick = () => {
        custom[field] = hex;
        refreshCustomUI();
      };
      box.append(b);
    }
  }
  setupSwatches('paintSwatches', 'paint');
  setupSwatches('trimSwatches', 'trim');
  setupSwatches('helmetSwatches', 'helmet');

  for (const [k, def] of Object.entries(WHEEL_STYLES)) {
    const b = document.createElement('button');
    b.className = 'alt smallBtn';
    b.dataset.wheel = k;
    b.textContent = def.name;
    b.onclick = () => {
      custom.wheels = k;
      refreshCustomUI();
    };
    $('wheelChoices').append(b);
  }
  for (const [k, def] of Object.entries(FLAME_STYLES)) {
    const b = document.createElement('button');
    b.className = 'alt smallBtn';
    b.dataset.flame = k;
    b.textContent = def.name;
    b.onclick = () => {
      custom.flame = k;
      refreshCustomUI();
    };
    $('flameChoices').append(b);
  }
  $('customNumber').oninput = () => {
    custom.number = $('customNumber').value.replace(/[^0-9A-Za-z]/g, '').slice(0, 2).toUpperCase() || '7';
    refreshCustomUI();
  };
  function refreshCustomUI() {
    for (const row of ['paintSwatches', 'trimSwatches', 'helmetSwatches']) {
      const field = row.replace('Swatches', '');
      for (const b of $(row).children) b.setAttribute('aria-pressed', (b.dataset.hex ?? '') === custom[field]);
    }
    pressed('wheel', custom.wheels);
    pressed('flame', custom.flame);
    $('customNumber').value = custom.number;
    rebuildMyView();
    newRace();
    remember();
  }
  $('openCustom').onclick = () => {
    refreshCustomUI();
    $('customPanel').hidden = false;
  };
  $('customReset').onclick = () => {
    custom = { ...DEFAULT_CUSTOM };
    refreshCustomUI();
  };
  $('customDone').onclick = () => ($('customPanel').hidden = true);

  for (const b of document.querySelectorAll('[data-mode]')) {
    b.onclick = () => {
      mode = b.dataset.mode;
      pressed('mode', mode);
      newRace();
      remember();
    };
  }

  function syncSettingsUI() {
    const v = sound.volumes;
    $('volMaster').value = v.master;
    $('volMusic').value = v.music;
    $('volSfx').value = v.sfx;
    $('volEngine').value = v.engine;
    $('camDist').value = settings.camDist;
    $('optShadows').checked = settings.shadows;
    $('optAutoAccel').checked = settings.autoAccel;
    renderer.shadowMap.enabled = settings.shadows;
    input.setTouchAutoAccel(settings.autoAccel);
  }
  for (const [id, key] of [['volMaster', 'master'], ['volMusic', 'music'], ['volSfx', 'sfx'], ['volEngine', 'engine']]) {
    $(id).oninput = (e) => sound.setVolume(key, +e.target.value);
  }
  const saveSettings = () => {
    try {
      localStorage.setItem(SETTINGS_STORE, JSON.stringify(settings));
    } catch {
      // Ignore.
    }
  };
  $('camDist').oninput = (e) => {
    settings.camDist = +e.target.value;
    saveSettings();
  };
  $('optShadows').onchange = (e) => {
    settings.shadows = e.target.checked;
    renderer.shadowMap.enabled = settings.shadows;
    saveSettings();
  };
  $('optAutoAccel').onchange = (e) => {
    settings.autoAccel = e.target.checked;
    input.setTouchAutoAccel(settings.autoAccel);
    saveSettings();
  };
  $('openSettings').onclick = () => {
    syncSettingsUI();
    $('pauseRestart').hidden = true;
    $('pauseQuit').hidden = true;
    $('pause').hidden = false;
  };
  $('pauseResume').onclick = () => {
    $('pause').hidden = true;
    $('pauseRestart').hidden = false;
    $('pauseQuit').hidden = false;
    if (driving) {
      paused = false;
      if (race.countdown === 0) sound.setMusic(true, !race.isArena && me.laps?.lap === race.totalLaps ? 1.12 : 1);
    }
  };
  $('pauseBtn').onclick = togglePause;
  $('pauseRestart').onclick = () => {
    $('pause').hidden = true;
    paused = false;
    go(cupState !== null);
  };
  $('pauseQuit').onclick = () => {
    $('pause').hidden = true;
    paused = false;
    if (onlineRace) leaveRoom();
    else openMenu();
  };
  $('openCredits').onclick = () => ($('creditsPanel').hidden = false);
  $('creditsClose').onclick = () => ($('creditsPanel').hidden = true);
  function renderCareer() {
    const c = loadCareer();
    const stats = [
      ['Races', c.races],
      ['Race Wins', c.wins],
      ['Cups Won', c.cupsWon],
      ['Time Trials', c.timeTrials],
      ['Arena Matches', c.arenaMatches],
      ['Arena Wins', c.arenaWins],
      ['Total KOs', c.kos],
      ['Ram KOs', c.ramKos],
    ];
    $('careerStats').replaceChildren(...stats.map(([label, val]) => {
      const box = document.createElement('div');
      box.innerHTML = `<b>${val}</b><span>${label}</span>`;
      return box;
    }));
    $('careerAchs').replaceChildren(...ACHIEVEMENTS.map((a) => {
      const unlocked = c.unlocked.includes(a.id);
      const card = document.createElement('div');
      card.className = `achCard${unlocked ? ' unlocked' : ''}`;
      card.innerHTML = `<i>${a.icon}</i><div><b>${a.name}${unlocked ? ' ✅' : ''}</b><small>${a.desc}</small></div>`;
      return card;
    }));
  }
  $('openCareer').onclick = () => {
    renderCareer();
    $('careerPanel').hidden = false;
  };
  $('careerClose').onclick = () => ($('careerPanel').hidden = true);

  function openMenu() {
    driving = false;
    paused = false;
    cupState = null;
    tuning.resume();
    sound.quiet();
    room?.detach();
    applyGameModeUI();
    for (const id of ['hud', 'mute', 'pauseBtn', 'touch', 'results', 'tuning', 'netStatus', 'pause']) $(id).hidden = true;
    $('start').hidden = false;
  }

  function showDriving() {
    document.activeElement?.blur();
    for (const id of ['start', 'join', 'customPanel', 'creditsPanel']) $(id).hidden = true;
    $('hud').hidden = false;
    $('mute').hidden = false;
    $('pauseBtn').hidden = false;
    $('touch').hidden = !isTouch;
    document.body.classList.toggle('touch', isTouch);
    $('menu').textContent = onlineRace ? 'Leave room' : 'Menu';
    input.takeUse();
    input.takeSwap();
    driving = true;
  }

  function go(keepCup = false) {
    building++;
    if (gameMode === 'arena') {
      cupState = null;
      loadArena(arenaId, weatherPick);
      newRace();
      showDriving();
      sound.unlock();
      hud.say('3', 0.95);
      sound.play('beep');
      return;
    }
    if (!keepCup && mode === 'cup') {
      const picked = document.querySelector('[data-track][aria-pressed=true]').dataset.track;
      const pool = TRACKS.map((t) => t.id).filter((id) => id !== picked);
      const cupTracks = [picked, ...pool.slice(0, 3)];
      const scores = new Map();
      for (const d of [...RIVALS, { name: 'You', type: kartType, isMe: true }]) {
        scores.set(d.name, { name: d.name, type: d.type, points: 0, hits: 0, isMe: Boolean(d.isMe) });
      }
      cupState = { tracks: cupTracks, index: 0, scores };
    } else if (!keepCup) {
      cupState = null;
    }
    const targetTrack = cupState ? cupState.tracks[cupState.index] : document.querySelector('[data-track][aria-pressed=true]').dataset.track;
    pressed('track', targetTrack);
    loadTrack(targetTrack, weatherPick);
    newRace();
    showDriving();
    sound.unlock();
    if (cupState) hud.say(`Cup ${cupState.index + 1}/4: ${track.name}`, 2.2);
    else hud.say('3', 0.95);
    sound.play('beep');
  }

  const inviteLink = (code) => `${location.origin}${location.pathname}?room=${code}`;
  function showRoomRows() {
    const online = room !== null;
    document.body.classList.toggle('online', online);
    for (const el of document.querySelectorAll('.solo')) el.hidden = online;
    for (const el of document.querySelectorAll('.inRoom')) el.hidden = !online;
  }
  function openJoin(code = '', message = '') {
    $('joinCode').value = code;
    $('joinName').value = name;
    $('joinError').textContent = message;
    $('join').hidden = false;
    (name ? $('joinCode') : $('joinName')).focus({ preventScroll: true });
  }
  async function enter(code) {
    name = $('joinName').value.trim().slice(0, 14) || name || 'Player';
    $('joinError').textContent = '';
    for (const id of ['joinCreate', 'joinGo']) $(id).disabled = true;
    try {
      if (code === null) code = await createRoom();
      connect(code.toUpperCase());
    } catch (err) {
      $('joinError').textContent = err.message === 'Failed to fetch' ? 'No connection. Try again.' : err.message;
    } finally {
      for (const id of ['joinCreate', 'joinGo']) $(id).disabled = false;
    }
  }
  function connect(code) {
    if (track?.id === TEST_TRACK.id) chooseTrack(TRACKS[0].id);
    const vote = () => document.querySelector('[data-track][aria-pressed=true]')?.dataset.track;
    const arenaVote = () => document.querySelector('[data-arena][aria-pressed=true]')?.dataset.arena;
    let voted = false;
    let isReady = false;
    const mine = joinRoom(code, () => ({ name, kart: kartType, arenaKart: arenaKartType, flag, custom, map: vote(), arena: arenaVote() }), {
      onStatus(status) {
        offline = status !== 'open';
        $('lobbyNote').textContent = offline ? 'Connecting…' : '';
      },
      onLobby(next) {
        lobby = next;
        if (!location.search.includes(code)) history.replaceState(null, '', `?room=${code}`);
        $('join').hidden = true;
        showRoomRows();
        renderLobby();
        if (onlineRace && !next.racing && !finalShown) openMenu();
        if (!voted) remember();
        voted = true;
      },
      onEmote(msg) {
        if (onlineRace) hud.feed(`💬 ${msg.name}: ${msg.text}`);
        else $('lobbyNote').textContent = `${msg.name}: "${msg.text}"`;
      },
      onRace: startOnline,
      onEvents(events) {
        if (onlineRace) for (const e of events) onEvent(e, me.laps?.best ?? null);
      },
      onSync() {
        Object.assign(myCar().prev, pose(me.kart));
        chase.yaw = me.kart.yaw;
        chase.y = me.kart.y;
      },
      onResults(rows) {
        if (!onlineRace) return;
        for (const row of rows) {
          const r = race.racers[row.id];
          if (race.isArena) {
            Object.assign(r, { rank: row.rank, kills: row.kills, deaths: row.deaths, damageDealt: row.damage, hitsLanded: row.hits });
          } else {
            Object.assign(r, { rank: row.rank, hitsLanded: row.hits, finished: row.time !== null, time: row.time });
          }
        }
        finalShown = true;
        sound.setMusic(false);
        const extraBest = recordCareerAndBadges();
        $('resultCol4').textContent = race.isArena ? (race.rule === 'crown' ? 'Crown Pts' : 'KOs / D') : 'Time';
        $('again').textContent = 'Back to lobby';
        hud.results(race, me, { online: true, over: true, extraBest });
      },
      onFatal(text) {
        dropRoom();
        openJoin('', text);
      },
    });
    $('readyBtn').onclick = () => {
      isReady = !isReady;
      $('readyBtn').setAttribute('aria-pressed', isReady);
      mine.send({ t: 'ready', ready: isReady });
    };
    room = mine;
    offline = true;
    showRoomRows();
    $('lobbyNote').textContent = 'Connecting…';
    if (window.karthero) window.karthero.room = room;
  }
  function dropRoom() {
    room = null;
    lobby = null;
    offline = false;
    onlineRace = false;
    clearSeatViews();
    history.replaceState(null, '', location.pathname);
    showRoomRows();
    for (const el of document.querySelectorAll('.votes')) el.textContent = '';
    openMenu();
  }
  function leaveRoom() {
    room?.leave();
    dropRoom();
  }
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  function renderLobby() {
    $('lobbyCode').textContent = lobby.code;
    const host = lobby.host === lobby.you;
    const roomMode = lobby.mode ?? 'race';
    if (lobby.arenaRule && ARENA_RULES[lobby.arenaRule]) arenaRule = lobby.arenaRule;
    if (roomMode !== gameMode) {
      gameMode = roomMode;
      applyGameModeUI();
    }
    const isArena = roomMode === 'arena';
    $('players').replaceChildren(...lobby.players.map((p) => {
      const row = el('li', p.connected ? '' : 'gone');
      const left = el('div', 'pName');
      const flagCanvas = document.createElement('canvas');
      drawFlag(flagCanvas, currentFlag(p.flag));
      left.append(flagCanvas, el('b', '', `${p.name}${p.id === lobby.you ? ' (you)' : ''}${p.ready ? ' ✅' : ''}`));
      const veh = isArena ? (ARENA_KARTS[p.arenaKart]?.name ?? p.arenaKart) : (KARTS[p.kart]?.name ?? p.kart);
      const mapName = isArena ? (arenas[p.arena]?.name ?? '') : (tracks[p.map]?.name ?? '');
      row.append(
        left,
        el('span', '', `${p.id === lobby.host ? '👑 ' : ''}${veh} · ${mapName}${p.connected ? '' : ' · offline'}`),
      );
      return row;
    }));
    for (const card of document.querySelectorAll('[data-track]')) {
      const votes = lobby.players.filter((p) => p.connected && p.map === card.dataset.track).length;
      card.querySelector('.votes').textContent = !isArena && votes ? `${votes} ${votes === 1 ? 'vote' : 'votes'}` : '';
    }
    for (const card of document.querySelectorAll('[data-arena]')) {
      const votes = lobby.players.filter((p) => p.connected && p.arena === card.dataset.arena).length;
      card.querySelector('.votes').textContent = isArena && votes ? `${votes} ${votes === 1 ? 'vote' : 'votes'}` : '';
    }
    pressed('bots', lobby.bots);
    pressed('weather', lobby.weather ?? 'auto');
    pressed('arenarule', arenaRule);
    fuelOn = lobby.fuel ?? true;
    $('fuelToggle').textContent = fuelOn ? '⛽ On' : '⛽ Off';
    $('fuelToggle').setAttribute('aria-pressed', fuelOn);
    for (const b of document.querySelectorAll('[data-bots], [data-weather], [data-gamemode], [data-arenarule], #fuelToggle')) b.disabled = !host;
    $('startRoom').hidden = !host;
    $('startRoom').disabled = lobby.racing;
    const hostName = lobby.players.find((p) => p.id === lobby.host)?.name ?? 'the host';
    $('lobbyNote').textContent = lobby.racing ? 'Match in progress. Joining will spectate!'
      : host ? `Pick ${isArena ? 'an arena' : 'a map'} to vote. Most votes wins.` : `Pick ${isArena ? 'an arena' : 'a map'} to vote. ${hostName} starts.`;
  }

  for (const btn of document.querySelectorAll('.emoteBtn')) {
    btn.onclick = () => room?.send({ t: 'emote', text: btn.dataset.emote });
  }
  $('friends').onclick = () => openJoin();
  $('quickMatch').onclick = async () => {
    $('quickMatch').disabled = true;
    $('startText').textContent = 'Finding an open online match…';
    try {
      name = name || 'Player';
      const code = await quickMatch({ mode: gameMode, arenaRule });
      connect(code);
    } catch (err) {
      $('startText').textContent = err.message;
    } finally {
      $('quickMatch').disabled = false;
    }
  };
  $('copyResults').onclick = async () => {
    const title = $('resultTitle').textContent;
    const best = $('resultBest').textContent;
    const text = `🏎️ KartHero: ${title}${best ? ` — ${best}` : ''}\nPlay: https://karthero.shreygupta0924.workers.dev`;
    try {
      await navigator.clipboard.writeText(text);
      $('copyResults').textContent = 'Copied!';
      setTimeout(() => ($('copyResults').textContent = '📋 Copy Stats'), 1600);
    } catch {
      prompt('Share your result:', text);
    }
  };
  $('joinCancel').onclick = () => ($('join').hidden = true);
  $('joinCreate').onclick = () => enter(null);
  $('joinForm').onsubmit = (e) => {
    e.preventDefault();
    const code = $('joinCode').value.trim().toUpperCase();
    if (/^[A-Z0-9]{4}$/.test(code)) enter(code);
    else $('joinError').textContent = 'Type the 4-letter room code, or create a room.';
  };
  $('startRoom').onclick = () => room?.send({ t: 'start' });
  $('leaveRoom').onclick = leaveRoom;
  for (const b of document.querySelectorAll('[data-bots]')) b.onclick = () => room?.send({ t: 'bots', level: b.dataset.bots });
  $('copyLink').onclick = async () => {
    const link = inviteLink(lobby.code);
    try {
      if (navigator.share && isTouch) await navigator.share({ title: 'KartHero', text: `Join room ${lobby.code}`, url: link });
      else await navigator.clipboard.writeText(link);
      $('copyLink').textContent = 'Copied!';
      setTimeout(() => ($('copyLink').textContent = 'Copy invite link'), 1600);
    } catch {
      prompt('Copy this link:', link);
    }
  };

  $('go').onclick = () => go(false);
  $('again').onclick = () => {
    if (onlineRace) {
      openMenu();
      return;
    }
    if (cupState) {
      if (cupState.index + 1 < cupState.tracks.length) {
        cupState.index++;
        go(true);
      } else {
        go(false);
      }
      return;
    }
    go(false);
  };
  $('menu').onclick = () => (onlineRace ? leaveRoom() : openMenu());
  $('reset').onclick = reset;
  $('mute').onclick = () => {
    toggleMute();
    $('mute').blur();
  };

  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORE)) ?? {};
  } catch {
    // Ignore.
  }
  if (saved.gameMode === 'arena' || saved.gameMode === 'race') gameMode = saved.gameMode;
  if (['easy', 'smart', 'cup', 'timetrial', 'free'].includes(saved.mode)) mode = saved.mode;
  if (Object.hasOwn(KARTS, saved.kart ?? '')) kartType = saved.kart;
  if (Object.hasOwn(ARENA_KARTS, saved.arenaKart ?? '')) arenaKartType = saved.arenaKart;
  if (arenas[saved.arena]) arenaId = saved.arena;
  if (ARENA_RULES[saved.arenaRule]) arenaRule = saved.arenaRule;
  if (WEATHER_CHOICES.includes(saved.weather)) weatherPick = saved.weather;
  if (typeof saved.fuel === 'boolean') fuelOn = saved.fuel;
  if (saved.custom) custom = sanitizeCustom(saved.custom);
  const first = Object.hasOwn(tracks, saved.track ?? '') ? saved.track : TRACKS[0].id;
  saved.flag = currentFlag(saved.flag);
  if (isFlag(saved.flag)) flag = saved.flag;
  if (typeof saved.name === 'string') name = saved.name.slice(0, 14);
  if (flag.startsWith('custom:')) $('flagText').value = flag.slice(7);

  syncSettingsUI();
  pressed('mode', mode);
  pressed('track', first);
  pressed('arena', arenaId);
  pressed('arenarule', arenaRule);
  pressed('kart', kartType);
  pressed('arenakart', arenaKartType);
  pressed('weather', weatherPick);
  $('fuelToggle').textContent = fuelOn ? '⛽ On' : '⛽ Off';
  $('fuelToggle').setAttribute('aria-pressed', fuelOn);
  track = tracks[first];
  chooseFlag(flag);
  applyGameModeUI();
  $('choices').hidden = false;
  document.querySelector(isTouch ? '.touchHelp' : '.help').hidden = false;
  $('go').focus({ preventScroll: true });
  renderer.setAnimationLoop(frame);

  const invited = (new URLSearchParams(location.search).get('room') ?? '').toUpperCase();
  if (/^[A-Z0-9]{4}$/.test(invited)) {
    let seat = null;
    try {
      seat = sessionStorage.getItem(`karthero-seat-${invited}`);
    } catch {
      // Ignore.
    }
    if (seat) connect(invited);
    else openJoin(invited);
  }
}
