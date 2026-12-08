// Engine, tyre and impact recordings, procedural SFX, horn, weather thunder, and dynamic arcade synth music.
const STORE = 'karthero-muted';
const VOL_STORE = 'karthero-audio';
const GEARS = [0, 0.22, 0.42, 0.64, 1.02];

const MELODIES = [
  [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 349.23],
  [220.0, 261.63, 329.63, 440.0, 392.0, 329.63, 293.66, 246.94],
  [196.0, 246.94, 293.66, 392.0, 349.23, 293.66, 261.63, 220.0],
];

export function createSound() {
  let ctx = null;
  let out = null;
  let sfxBus = null;
  let engineBus = null;
  let musicBus = null;
  let muted = false;
  let vols = { master: 0.85, sfx: 0.9, engine: 0.75, music: 0.45 };
  try {
    muted = localStorage.getItem(STORE) === '1';
    const saved = JSON.parse(localStorage.getItem(VOL_STORE) ?? '{}');
    for (const k of Object.keys(vols)) if (Number.isFinite(saved[k])) vols[k] = Math.max(0, Math.min(1, saved[k]));
  } catch {
    // Ignore storage error.
  }
  const buffers = {};
  const loops = {};
  let gear = 0;
  let rpm = 0;
  let musicOn = false;
  let musicTempo = 1;
  let musicStep = 0;
  let musicAcc = 0;

  const ramp = (param, value, time = 0.06) => param.setTargetAtTime(value, ctx.currentTime, time);

  function applyVolumes() {
    if (!ctx) return;
    ramp(out.gain, muted ? 0 : vols.master, 0.03);
    ramp(sfxBus.gain, vols.sfx, 0.03);
    ramp(engineBus.gain, vols.engine, 0.03);
    ramp(musicBus.gain, vols.music, 0.03);
  }

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
      return;
    }
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return;
    ctx = new Context();
    out = ctx.createGain();
    sfxBus = ctx.createGain();
    engineBus = ctx.createGain();
    musicBus = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 8;
    sfxBus.connect(out);
    engineBus.connect(out);
    musicBus.connect(out);
    out.connect(limiter).connect(ctx.destination);
    applyVolumes();
    api.output = limiter;

    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    buffers.noise = noise;
    loops.wind = loop(noise, 'bandpass', 500, engineBus);
    loops.dirt = loop(noise, 'lowpass', 260, engineBus);
    loops.boost = loop(noise, 'bandpass', 900, engineBus);

    load('engine').then((b) => b && (loops.engine = loop(b, 'lowpass', 2600, engineBus)));
    load('skid').then((b) => b && (loops.skid = loop(b, 'highpass', 300, engineBus)));
    load('impact');
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
  }

  async function load(name) {
    try {
      const response = await fetch(`audio/${name}.wav`);
      if (!response.ok) throw new Error(response.status);
      return (buffers[name] = await ctx.decodeAudioData(await response.arrayBuffer()));
    } catch (err) {
      console.warn(`Sound ${name} is missing:`, err);
      return null;
    }
  }

  function loop(buffer, type, frequency, dest) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(dest);
    source.start();
    return { source, filter, gain };
  }

  function whoosh(from, to, length, volume) {
    if (!buffers.noise) return;
    const t = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = buffers.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume * loudness, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(filter).connect(g).connect(sfxBus);
    source.start(t);
    source.stop(t + length);
  }

  let loudness = 1;
  function tone(freq, at, length, volume, type = 'triangle', slideTo = freq, bus = sfxBus) {
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume * loudness), t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + length + 0.02);
  }

  const effects = {
    boost: (level) => tone(160, 0, 0.45, 0.3, 'sawtooth', 420 + level * 160),
    driftBoost: (tier) => [220, 330, 440 + tier * 110].forEach((f, i) => tone(f, i * 0.04, 0.22, 0.22, 'sawtooth', f * 1.4)),
    trick: () => [520, 780, 1040].forEach((f, i) => tone(f, i * 0.045, 0.16, 0.2, 'triangle')),
    draft: () => whoosh(600, 3200, 0.38, 0.35),
    fuel: () => [440, 660, 880].forEach((f, i) => tone(f, i * 0.055, 0.18, 0.22, 'sine')),
    lowFuel: () => [320, 240].forEach((f, i) => tone(f, i * 0.12, 0.12, 0.24, 'square')),
    pad: () => tone(240, 0, 0.35, 0.28, 'sawtooth', 900),
    beep: () => tone(440, 0, 0.22, 0.3, 'square'),
    warn: () => tone(1250, 0, 0.09, 0.16, 'square'),
    horn: (pitch = 1) => {
      tone(340 * pitch, 0, 0.18, 0.28, 'sawtooth');
      tone(428 * pitch, 0, 0.18, 0.22, 'sawtooth');
    },
    pickup: () => [880, 1175].forEach((f, i) => tone(f, i * 0.06, 0.14, 0.2)),
    swap: () => [1175, 880].forEach((f, i) => tone(f, i * 0.05, 0.1, 0.16)),
    gotItem: () => [1175, 1568].forEach((f, i) => tone(f, i * 0.07, 0.2, 0.22)),
    launch: () => whoosh(400, 4200, 0.6, 0.7),
    drop: () => tone(300, 0, 0.18, 0.3, 'triangle', 120),
    shield: () => tone(330, 0, 0.5, 0.25, 'sine', 990),
    star: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.06, 0.25, 0.24, 'triangle')),
    freeze: () => [1560, 1180, 820].forEach((f, i) => tone(f, i * 0.05, 0.22, 0.24, 'sine', 420)),
    magnet: () => tone(180, 0, 0.42, 0.26, 'sawtooth', 760),
    block: () => [1320, 990, 660].forEach((f, i) => tone(f, i * 0.05, 0.2, 0.22, 'sine')),
    pulse: () => {
      tone(900, 0, 0.6, 0.3, 'sawtooth', 70);
      whoosh(3000, 120, 0.6, 0.4);
    },
    explode: () => {
      whoosh(2400, 60, 0.9, 1);
      tone(120, 0, 0.5, 0.5, 'sine', 30);
    },
    cannon: () => {
      whoosh(1200, 70, 0.45, 0.7);
      tone(140, 0, 0.35, 0.45, 'sawtooth', 40);
    },
    ram: () => {
      whoosh(1800, 120, 0.25, 0.6);
      tone(220, 0, 0.2, 0.35, 'square', 85);
    },
    ko: () => {
      whoosh(2800, 50, 1.0, 1);
      [523, 659, 784].forEach((f, i) => tone(f, i * 0.06, 0.22, 0.22, 'triangle'));
    },
    repair: () => [523, 784, 1046].forEach((f, i) => tone(f, i * 0.055, 0.16, 0.22, 'sine')),
    dash: () => {
      whoosh(400, 3200, 0.28, 0.85);
      tone(210, 0, 0.22, 0.24, 'sawtooth', 480);
    },
    crown: () => [587, 740, 880, 1175].forEach((f, i) => tone(f, i * 0.06, 0.22, 0.24, 'triangle')),
    achieve: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.07, 0.26, 0.22, 'triangle')),
    thunder: () => {
      whoosh(480, 45, 1.4, 0.85);
      tone(65, 0.1, 1.2, 0.45, 'triangle', 32);
    },
    fall: () => tone(620, 0, 0.9, 0.22, 'sine', 90),
    rescue: () => [520, 780].forEach((f, i) => tone(f, i * 0.08, 0.2, 0.2)),
    hot: () => whoosh(5200, 900, 0.5, 0.35),
    splat: () => whoosh(900, 90, 0.35, 0.6),
    spin: () => tone(700, 0, 0.8, 0.14, 'sawtooth', 160),
    go: () => tone(880, 0, 0.55, 0.32, 'square'),
    lap: () => [660, 880].forEach((f, i) => tone(f, i * 0.11, 0.25, 0.26)),
    best: () => [660, 880, 1100, 1320].forEach((f, i) => tone(f, i * 0.1, 0.32, 0.26)),
    hit(strength) {
      if (!buffers.impact) return;
      const source = ctx.createBufferSource();
      source.buffer = buffers.impact;
      source.playbackRate.value = 0.85 + Math.random() * 0.3;
      const gain = ctx.createGain();
      gain.gain.value = Math.min(1, 0.2 + strength * 0.8) * loudness;
      source.connect(gain).connect(sfxBus);
      source.start();
    },
  };

  function tickMusic(dt) {
    if (!ctx || !musicOn || muted || vols.music <= 0.01) return;
    const stepLen = 0.16 / musicTempo;
    musicAcc += dt;
    while (musicAcc >= stepLen) {
      musicAcc -= stepLen;
      const bar = Math.floor(musicStep / 8) % MELODIES.length;
      const note = MELODIES[bar][musicStep % 8];
      if (musicStep % 2 === 0) {
        // Driving arcade bassline.
        tone(note * 0.5, 0, stepLen * 0.85, 0.16, 'sawtooth', note * 0.5, musicBus);
      }
      if (musicStep % 2 === 1 || musicStep % 4 === 0) {
        tone(note, 0, stepLen * 0.7, 0.11, 'triangle', note, musicBus);
      }
      musicStep = (musicStep + 1) % 64;
    }
  }

  const api = {
    unlock,
    get muted() {
      return muted;
    },
    get volumes() {
      return { ...vols };
    },
    setVolume(key, value) {
      if (!Object.hasOwn(vols, key)) return;
      vols[key] = Math.max(0, Math.min(1, value));
      applyVolumes();
      try {
        localStorage.setItem(VOL_STORE, JSON.stringify(vols));
      } catch {
        // Ignore storage error.
      }
    },
    setMusic(active, tempo = 1) {
      musicOn = Boolean(active);
      musicTempo = tempo;
    },
    get context() {
      return ctx;
    },
    toggleMute() {
      muted = !muted;
      applyVolumes();
      try {
        localStorage.setItem(STORE, muted ? '1' : '0');
      } catch {
        // Ignore storage error.
      }
      return muted;
    },
    play(name, arg, volume = 1) {
      if (!ctx || volume <= 0 || !effects[name]) return;
      loudness = volume;
      effects[name](arg);
      loudness = 1;
    },
    quiet() {
      musicOn = false;
      if (ctx) for (const l of Object.values(loops)) ramp(l.gain.gain, 0, 0.05);
    },
    update(kart, input, topSpeed, dt, pitch = 1, windy = true) {
      if (!ctx) return;
      tickMusic(dt);
      const speed = Math.abs(kart.speed);
      const f = Math.min(1.45, speed / topSpeed);
      if (gear < 3 && f > GEARS[gear + 1]) gear++;
      else if (gear > 0 && f < GEARS[gear] - 0.05) gear--;
      const through = (f - GEARS[gear]) / (GEARS[gear + 1] - GEARS[gear]);
      const revving = speed < 1 && input.throttle > 0 ? 0.5 : 0;
      const sputter = kart.fuel <= 0 ? (Math.sin(performance.now() * 0.04) > 0 ? -0.18 : 0.05) : 0;
      const target = kart.burning ? 1.22 + Math.random() * 0.06 : 0.34 + gear * 0.1 + Math.max(0, Math.min(1.5, through)) * (0.42 + gear * 0.02) + revving + sputter;
      rpm += (target - rpm) * (1 - Math.exp(-9 * dt));
      if (loops.engine) {
        ramp(loops.engine.source.playbackRate, Math.max(0.35, (0.55 + rpm * 1.15) * pitch), 0.03);
        ramp(loops.engine.filter.frequency, 1100 + rpm * 2600 + input.throttle * 900);
        ramp(loops.engine.gain.gain, (kart.fuel <= 0 ? 0.12 : 0.2) + input.throttle * 0.16 + rpm * 0.1);
      }
      if (loops.skid) {
        const squeal = kart.offroad ? 0 : kart.burning ? 0.85 : kart.skidding || kart.spin > 0 ? 0.6 : 0;
        ramp(loops.skid.gain.gain, squeal, 0.04);
        ramp(loops.skid.source.playbackRate, 0.85 + f * 0.25, 0.1);
      }
      ramp(loops.wind.gain.gain, windy ? Math.min(0.2, f * f * 0.11) : 0, 0.15);
      ramp(loops.wind.filter.frequency, 350 + f * 900, 0.15);
      ramp(loops.dirt.gain.gain, kart.offroad ? Math.min(0.55, speed * 0.04) : 0, 0.05);
      ramp(loops.boost.gain.gain, kart.boost > 0 || kart.star > 0 ? 0.3 : 0, kart.boost > 0 ? 0.03 : 0.2);
      ramp(loops.boost.filter.frequency, 700 + f * 900, 0.1);
    },
  };
  return api;
}
