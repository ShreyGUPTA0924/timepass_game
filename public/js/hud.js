// HUD for both Race Mode and Battle Arena Mode: position, laps/KOs, HP/fuel, weapons, minimap/radar & results.
import { KARTS } from './shared/karts.js';
import { ARENA_KARTS } from './shared/arenaKarts.js';
import { ARENA_WEAPONS, arenaStandings } from './shared/arena.js';
import { BURNOUT, overheated } from './shared/kart.js';
import { ITEMS, rocketWarning } from './shared/items.js';
import { standings } from './shared/race.js';

const $ = (id) => document.getElementById(id);
const set = (id, text) => {
  const el = $(id);
  if (el && el.textContent !== String(text)) el.textContent = text;
};
export const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

export function formatTime(seconds) {
  const s = Math.max(0, seconds);
  const cs = Math.floor(s * 100 + 1e-6);
  const m = Math.floor(cs / 6000);
  return `${m}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}

const svg = (body) => `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
const bolt = (x) => `<path transform="translate(${x} 0)" d="M36 4 14 36h14l-6 24 26-34H33z" fill="#ffc83d" stroke="#7a4b00" stroke-width="3" stroke-linejoin="round"/>`;
export const ICONS = {
  nitro: svg(bolt(1)),
  triple: svg(`<g transform="translate(-13 8) scale(.75)">${bolt(0)}</g><g transform="translate(5 4) scale(.85)">${bolt(0)}</g><g transform="translate(26 8) scale(.75)">${bolt(0)}</g>`),
  rocket: svg('<g transform="rotate(45 32 32)"><path d="M32 2c9 9 11 20 11 30v14H21V32C21 22 23 11 32 2z" fill="#f7f5ee" stroke="#16324a" stroke-width="3"/><path d="M32 2c6 6 8.6 12 9.8 18H22.2C23.4 14 26 8 32 2z" fill="#e8352e"/><path d="M21 34 10 48l11-2zM43 34l11 14-11-2z" fill="#e8352e"/><path d="M25 48h14l-7 14z" fill="#ff9d1e"/></g>'),
  missile: svg('<g transform="rotate(45 32 32)"><path d="M32 2c9 9 11 20 11 30v14H21V32C21 22 23 11 32 2z" fill="#f7f5ee" stroke="#16324a" stroke-width="3"/><path d="M32 2c6 6 8.6 12 9.8 18H22.2C23.4 14 26 8 32 2z" fill="#e8352e"/><path d="M25 48h14l-7 14z" fill="#ff9d1e"/></g>'),
  scatter: svg('<g transform="translate(-10 6) scale(.72) rotate(35 32 32)"><path d="M32 4c8 8 10 18 10 28v14H22V32c0-10 2-20 10-28z" fill="#ffc83d" stroke="#7a4b00" stroke-width="3"/></g><g transform="translate(14 4) scale(.72) rotate(52 32 32)"><path d="M32 4c8 8 10 18 10 28v14H22V32c0-10 2-20 10-28z" fill="#ff6a10" stroke="#7a2a00" stroke-width="3"/></g>'),
  cannon: svg('<circle cx="32" cy="36" r="18" fill="#252830" stroke="#cdd4dc" stroke-width="4"/><path d="M42 20 52 10" stroke="#ffc83d" stroke-width="5" stroke-linecap="round"/><circle cx="53" cy="9" r="5" fill="#ff521b"/>'),
  mine: svg('<path d="M32 10v8M14 18l6 6M50 18l-6 6" stroke="#c9d0d8" stroke-width="5" stroke-linecap="round"/><path d="M14 42a18 18 0 0 1 36 0z" fill="#4a515b"/><rect x="6" y="40" width="52" height="13" rx="6" fill="#ffc83d"/><circle cx="32" cy="32" r="5" fill="#ff2a1f"/>'),
  oil: svg('<path d="M32 6c9 13 16 21 16 31a16 16 0 0 1-32 0C16 27 23 19 32 6z" fill="#1b1628" stroke="#b48cff" stroke-width="3"/><path d="M24 38a8 8 0 0 0 7 9" stroke="#2fd0c0" stroke-width="4" fill="none" stroke-linecap="round"/>'),
  shield: svg('<path d="M32 5 54 13v17c0 14-9 24-22 29C19 54 10 44 10 30V13z" fill="#2f9bff" stroke="#e7f5ff" stroke-width="4"/><path d="M32 12v40c-9-4-15-12-15-22V18z" fill="#8fd0ff"/>'),
  armor: svg('<path d="M32 5 54 13v17c0 14-9 24-22 29C19 54 10 44 10 30V13z" fill="#2fb8ff" stroke="#ffffff" stroke-width="4"/><path d="M24 28h16M32 20v16" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'),
  pulse: svg('<g fill="none" stroke-width="5"><circle cx="32" cy="32" r="7" fill="#fff" stroke="#58e6ff"/><circle cx="32" cy="32" r="17" stroke="#58e6ff"/><circle cx="32" cy="32" r="27" stroke="#b48cff"/></g>'),
  shock: svg('<g fill="none" stroke-width="5"><circle cx="32" cy="32" r="8" fill="#ffc83d" stroke="#ff521b"/><circle cx="32" cy="32" r="19" stroke="#22e6ff"/><circle cx="32" cy="32" r="28" stroke="#ffc83d"/></g>'),
  star: svg('<path d="M32 5l8.3 17.5 19.2 2.5-14 13.4 3.5 19.1L32 48.2 15 57.5l3.5-19.1-14-13.4 19.2-2.5z" fill="#ffe94d" stroke="#b96b00" stroke-width="3" stroke-linejoin="round"/>'),
  overdrive: svg('<path d="M32 6l18 20-8 4 10 24-20-12-20 12 10-24-8-4z" fill="#ff4a1f" stroke="#ffc83d" stroke-width="3" stroke-linejoin="round"/>'),
  freeze: svg('<g stroke="#aef0ff" stroke-width="4" stroke-linecap="round"><path d="M32 6v52M10 19l44 26M54 19L10 45"/><circle cx="32" cy="32" r="8" fill="#2fb8ff" stroke="#fff"/></g>'),
  disc: svg('<circle cx="32" cy="32" r="24" fill="#1fb8ff" stroke="#ffc83d" stroke-width="6"/><circle cx="32" cy="32" r="9" fill="#fff"/>'),
  fake: svg('<polygon points="32,6 54,19 54,45 32,58 10,45 10,19" fill="#ff4a3d" stroke="#ffc83d" stroke-width="3"/><text x="32" y="40" text-anchor="middle" fill="#fff" font-size="26" font-weight="900">!</text>'),
  magnet: svg('<path d="M18 14v18a14 14 0 0 0 28 0V14" fill="none" stroke="#e8352e" stroke-width="10" stroke-linecap="round"/><path d="M18 14v8M46 14v8" stroke="#e3e7ed" stroke-width="10"/>'),
};

export function createHud() {
  let notice = { text: '', until: 0 };
  const raceNames = Object.keys(ITEMS);
  const arenaNames = Object.keys(ARENA_WEAPONS);
  let icon = '';
  let spareIcon = '';
  let map = null;
  let feedItems = [];
  let flashUntil = 0;

  function showItem(key) {
    if (key === icon) return;
    icon = key;
    $('item').innerHTML = ICONS[key] ?? '';
    $('itemTouch').innerHTML = ICONS[key] ?? '';
  }

  function showSpare(key) {
    if (key === spareIcon) return;
    spareIcon = key;
    $('spare').innerHTML = ICONS[key] ?? '';
    $('spareTouch').innerHTML = ICONS[key] ?? '';
  }

  function renderFeed() {
    const now = performance.now();
    feedItems = feedItems.filter((f) => now < f.until);
    const el = $('feed');
    if (!el) return;
    el.replaceChildren(...feedItems.map((f) => {
      const div = document.createElement('div');
      div.textContent = f.text;
      return div;
    }));
  }

  return {
    say(text, seconds = 1.6) {
      notice = { text, until: performance.now() + seconds * 1000 };
    },
    feed(text, seconds = 3.2) {
      feedItems.push({ text, until: performance.now() + seconds * 1000 });
      if (feedItems.length > 3) feedItems.shift();
      renderFeed();
    },
    hitFlash() {
      flashUntil = performance.now() + 340;
      $('hitFlash')?.classList.add('on');
    },
    start(race) {
      map = race.isArena ? createArenaRadar(race.arena) : createMinimap(race.track);
      const alone = race.racers.length === 1;
      $('place').hidden = alone;
      $('itemBox').hidden = $('itemTouch').hidden = $('spareTouch').hidden = race.boxes.length === 0;
      $('fuelGauge').hidden = Boolean(race.isArena) || !race.fuelEnabled || race.track?.straight;
      $('hpGauge').hidden = !race.isArena;
      $('results').hidden = true;
      $('hitFlash')?.classList.remove('on');
      notice.until = 0;
      feedItems = [];
      renderFeed();
    },
    update(race, me, wrongWay, colors, { ghostTime = null } = {}) {
      const { kart } = me;
      const now = performance.now();
      if (now > flashUntil) $('hitFlash')?.classList.remove('on');
      $('speedLines')?.classList.toggle('on', Boolean(kart.boost > 0 || kart.star > 0));

      if (race.isArena) {
        if (race.rule === 'crown') {
          set('lapLabel', 'Crown');
          set('lap', `${Math.round(me.score ?? 0)} / 45`);
          set('sub1', `KOs ${me.kills}`);
          set('sub2', race.crown?.holder === me.id ? 'YOU HOLD IT!' : 'Grab Crown!');
        } else if (race.rule === 'elimination') {
          const alive = race.racers.filter((r) => !r.eliminated).length;
          set('lapLabel', 'Lives');
          set('lap', me.eliminated ? 'OUT' : `${me.lives}`);
          set('sub1', `Alive ${alive}/${race.racers.length}`);
          set('sub2', `Ring ${Math.round(race.ringRadius ?? race.arena.radius)}m`);
        } else {
          set('lapLabel', 'KOs');
          set('lap', `${me.kills} / ${race.koLimit}`);
          set('sub1', `Deaths ${me.deaths}`);
          set('sub2', `Dmg ${Math.round(me.damageDealt)}`);
        }
        set('time', formatTime(race.timeLeft));
        const hpPct = Math.max(0, Math.min(100, (me.hp / me.maxHp) * 100));
        $('hpBar').style.width = `${hpPct}%`;
        $('hpGauge').className = hpPct <= 25 ? 'low' : me.shield > 0 ? 'shielded' : '';
        set('hpText', `${Math.round(me.hp)}/${me.maxHp}${me.shield > 0 ? ` +${Math.round(me.shield)}` : ''}`);
      } else {
        const { laps } = me;
        const total = race.totalLaps;
        set('lapLabel', 'Lap');
        set('lap', total === Infinity ? laps.lap || '–' : `${Math.min(total, Math.max(1, laps.lap))}/${total}`);
        set('time', formatTime(total === Infinity ? laps.lapTime : (me.time ?? race.time)));
        if (ghostTime !== null) {
          const diff = (me.time ?? race.time) - ghostTime;
          set('sub1', `Ghost ${formatTime(ghostTime)}`);
          set('sub2', `Split ${diff >= 0 ? '+' : '-'}${Math.abs(diff).toFixed(2)}s`);
        } else {
          set('sub1', `Last ${laps.last === null ? '–' : formatTime(laps.last)}`);
          set('sub2', `Best ${laps.best === null ? '–' : formatTime(laps.best)}`);
        }
      }

      set('rank', me.rank);
      set('rankSuffix', ordinal(me.rank).replace(/\d+/, ''));
      set('rankOf', `/ ${race.racers.length}`);
      set('speed', Math.round(Math.abs(kart.speed) * 3));

      if (!$('fuelGauge').hidden) {
        const fuel = Math.round(kart.fuel ?? 100);
        $('fuelBar').style.width = `${fuel}%`;
        $('fuelGauge').className = kart.refueling ? 'refuel' : fuel <= 15 ? 'low' : fuel <= 35 ? 'warn' : '';
        set('fuelText', kart.refueling ? `REFUEL ${fuel}%` : fuel <= 0 ? 'EMPTY!' : `${fuel}%`);
      }

      const charging = kart.burnout > 0;
      const drifting = !charging && kart.drifting !== 0;
      const dashReady = race.isArena && me.dashCd <= 0 && me.respawn <= 0 && !me.eliminated;
      const dashCharging = race.isArena && me.dashCd > 0;
      $('burnout').hidden = !charging && !drifting && !dashCharging;
      if (charging) {
        const ready = kart.burnout >= BURNOUT.ready;
        $('burnoutBar').style.width = `${Math.min(1, kart.burnout / BURNOUT.hot) * 100}%`;
        $('burnout').className = overheated(kart) ? 'hot' : ready ? 'ready' : '';
        set('burnoutText', overheated(kart) ? 'Too hot!' : ready ? 'Release to launch!' : 'Burnout');
      } else if (drifting) {
        const pct = Math.min(1, (kart.driftTime ?? 0) / 2.2) * 100;
        $('burnoutBar').style.width = `${pct}%`;
        $('burnout').className = `drift${kart.driftTier ?? 0}`;
        set('burnoutText', ['Drifting', 'Mini-Turbo!', 'Super Turbo!', 'ULTRA TURBO!'][kart.driftTier ?? 0]);
      } else if (dashCharging) {
        const pct = Math.max(0, 1 - me.dashCd / 3.0) * 100;
        $('burnoutBar').style.width = `${pct}%`;
        $('burnout').className = me.dashActive > 0 ? 'ready' : 'drift1';
        set('burnoutText', me.dashActive > 0 ? 'SPEAR LUNGE!' : `Lunge ${me.dashCd.toFixed(1)}s`);
      } else if (dashReady) {
        // Keep hidden when ready to preserve clean screen.
      }

      const pool = race.isArena ? arenaNames : raceNames;
      const dict = race.isArena ? ARENA_WEAPONS : ITEMS;
      const rolled = me.rolling > 0 ? pool[Math.floor(performance.now() / 80) % pool.length] : null;
      showItem(rolled && !me.item ? rolled : (me.item ?? ''));
      showSpare(rolled && me.item ? rolled : (me.spare ?? ''));
      $('spareBox').classList.toggle('ready', Boolean(me.spare));
      $('spareTouch').classList.toggle('ready', Boolean(me.spare));
      $('itemBox').classList.toggle('ready', Boolean(me.item));
      $('itemTouch').classList.toggle('ready', Boolean(me.item));
      set('itemName', me.item ? (dict[me.item]?.name ?? me.item) + (me.charges > 1 ? ` ×${me.charges}` : '') : '');

      const rocket = race.isArena ? null : rocketWarning(race, me);
      $('warning').hidden = rocket === null || me.finished;
      if (rocket !== null) {
        const threat = race.objects.find((o) => o.kind === 'rocket' && o.target === me.id);
        const dir = threat ? (threat.lateral - kart.road.lateral < -1.5 ? '◀ ' : threat.lateral - kart.road.lateral > 1.5 ? ' ▶' : ' ▲') : '';
        set('warningText', `${Math.round(rocket)} m${dir}`);
      }

      const statusMsg = race.isArena && me.eliminated
        ? 'ELIMINATED — Spectating'
        : race.isArena && me.respawn > 0
          ? `Respawning in ${me.respawn.toFixed(1)}s…`
          : wrongWay ? 'Wrong way!' : kart.frozen > 0 ? 'FROZEN!' : now < notice.until ? notice.text : '';
      set('notice', statusMsg);
      renderFeed();
      map?.draw(race, me, colors);
      return rocket;
    },
    results(race, me, { online = false, over = !online, cupStandings = null, cupProgress = null, extraBest = '' } = {}) {
      if (race.isArena) {
        const order = arenaStandings(race);
        const rows = order.map((r) => {
          const row = document.createElement('tr');
          if (r === me) row.className = 'me';
          const col4 = race.rule === 'crown' ? `${Math.round(r.score ?? 0)} pts (${r.kills} KO)`
            : race.rule === 'elimination' ? (r.eliminated ? `Out (${r.kills} KO)` : `${r.lives}♥ (${r.kills} KO)`)
            : `${r.kills} KOs / ${r.deaths} D`;
          for (const value of [ordinal(r.rank), r.name, ARENA_KARTS[r.type]?.name ?? r.type, col4, `${Math.round(r.damageDealt)} dmg`]) {
            const cell = document.createElement('td');
            cell.textContent = value;
            row.append(cell);
          }
          return row;
        });
        $('resultRows').replaceChildren(...rows);
        set('resultCol4', race.rule === 'crown' ? 'Crown Pts' : race.rule === 'elimination' ? 'Status' : 'KOs / D');
        set('resultCol5', 'Damage');
        set('resultTitle', me.rank === 1 ? '🏆 Arena Champion!' : `Arena Finished ${ordinal(me.rank)}`);
        set('resultBest', `Your KOs: ${me.kills} · Damage Dealt: ${Math.round(me.damageDealt)}${extraBest ? ` · ${extraBest}` : ''}`);
        $('results').hidden = false;
        return;
      }

      set('resultCol5', 'Hits');
      const order = cupStandings ?? standings(race);
      const rows = order.map((r) => {
        const row = document.createElement('tr');
        if (r === me || r.isMe) row.className = 'me';
        const vals = cupStandings
          ? [ordinal(r.rank), r.name, KARTS[r.type].name, `${r.points} pts`, r.hits]
          : [ordinal(r.rank), r.name, KARTS[r.type].name, r.finished ? formatTime(r.time) : online && over ? 'Not finished' : 'Racing…', r.hitsLanded];
        for (const value of vals) {
          const cell = document.createElement('td');
          cell.textContent = value;
          row.append(cell);
        }
        return row;
      });
      $('resultRows').replaceChildren(...rows);
      if (cupStandings) {
        set('resultTitle', cupProgress ? `Cup Race ${cupProgress}` : (order[0].isMe ? '🏆 Cup Champion!' : `Cup Finished ${ordinal(order.find((r) => r.isMe)?.rank ?? 1)}`));
      } else {
        set('resultTitle', !me.finished ? 'Race over' : me.rank === 1 ? 'You won!' : `You finished ${ordinal(me.rank)}`);
      }
      const bestLine = me.laps.best === null ? '' : `Your best lap: ${formatTime(me.laps.best)}`;
      set('resultBest', [bestLine, extraBest].filter(Boolean).join(' · '));
      $('results').hidden = false;
    },
  };
}

export function drawThumb(canvas, track, color) {
  const size = 92;
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = canvas.height = size * ratio;
  const c = canvas.getContext('2d');
  c.scale(ratio, ratio);
  const xs = track.samples.map((s) => s.x);
  const zs = track.samples.map((s) => s.z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const k = (size - 22) / Math.max(x1 - x0, z1 - z0);
  const path = new Path2D();
  track.samples.forEach((s, i) => path[i ? 'lineTo' : 'moveTo'](size / 2 - (s.x - (x0 + x1) / 2) * k, size / 2 - (s.z - (z0 + z1) / 2) * k));
  path.closePath();
  c.lineJoin = 'round';
  for (const [width, style] of [[9, 'rgba(0,0,0,.35)'], [5.5, color]]) {
    c.lineWidth = width;
    c.strokeStyle = style;
    c.stroke(path);
  }
}

function createMinimap(track) {
  const canvas = $('map');
  const size = 170;
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = canvas.height = size * ratio;
  const c = canvas.getContext('2d');
  const xs = track.samples.map((s) => s.x);
  const zs = track.samples.map((s) => s.z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const k = (size - 24) / Math.max(x1 - x0, z1 - z0);
  const at = (x, z) => [size / 2 - (x - (x0 + x1) / 2) * k, size / 2 - (z - (z0 + z1) / 2) * k];

  const base = document.createElement('canvas');
  base.width = base.height = size * ratio;
  const b = base.getContext('2d');
  b.scale(ratio, ratio);
  b.lineJoin = 'round';
  const path = new Path2D();
  track.samples.forEach((s, i) => path[i ? 'lineTo' : 'moveTo'](...at(s.x, s.z)));
  path.closePath();
  for (const [width, color] of [[11, 'rgba(22,50,74,.75)'], [6, '#fff']]) {
    b.lineWidth = width;
    b.strokeStyle = color;
    b.stroke(path);
  }
  const s = track.samples[0];
  b.strokeStyle = '#e8352e';
  b.lineWidth = 3;
  b.beginPath();
  b.moveTo(...at(s.x - s.tz * 14, s.z + s.tx * 14));
  b.lineTo(...at(s.x + s.tz * 14, s.z - s.tx * 14));
  b.stroke();

  const dot = (x, z, r, color, edge) => {
    c.beginPath();
    c.arc(...at(x, z), r, 0, 7);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = edge;
    c.stroke();
  };
  return {
    draw(race, me, colors) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.drawImage(base, 0, 0);
      c.scale(ratio, ratio);
      for (const p of track.fuelPads ?? []) dot(p.x, p.z, 3, '#22c55e', '#fff');
      for (const o of race.objects) if (o.kind === 'rocket' || o.kind === 'freeze') dot(o.x, o.z, 2.5, o.kind === 'freeze' ? '#58e6ff' : '#ff2a1f', '#fff');
      for (const r of race.racers) if (r !== me) dot(r.kart.x, r.kart.z, 4.5, colors[r.id], '#16324a');
      dot(me.kart.x, me.kart.z, 6.5, colors[me.id], '#fff');
    },
  };
}

function createArenaRadar(arena) {
  const canvas = $('map');
  const size = 170;
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = canvas.height = size * ratio;
  const c = canvas.getContext('2d');
  const k = (size - 20) / (arena.radius * 2);
  const at = (x, z) => [size / 2 - x * k, size / 2 - z * k];

  const base = document.createElement('canvas');
  base.width = base.height = size * ratio;
  const b = base.getContext('2d');
  b.scale(ratio, ratio);
  b.fillStyle = 'rgba(22,50,74,.75)';
  b.beginPath();
  b.arc(size / 2, size / 2, arena.radius * k, 0, Math.PI * 2);
  b.fill();
  b.lineWidth = 3;
  b.strokeStyle = arena.theme.accent;
  b.stroke();
  b.fillStyle = 'rgba(255,255,255,.45)';
  for (const ob of arena.obstacles) {
    b.beginPath();
    b.arc(...at(ob.x, ob.z), Math.max(2, ob.r * k), 0, Math.PI * 2);
    b.fill();
  }

  const dot = (x, z, r, color, edge) => {
    c.beginPath();
    c.arc(...at(x, z), r, 0, 7);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 1.8;
    c.strokeStyle = edge;
    c.stroke();
  };
  return {
    draw(match, me, colors) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.drawImage(base, 0, 0);
      c.scale(ratio, ratio);
      if (match.rule === 'elimination' && match.ringRadius < arena.radius) {
        c.beginPath();
        c.arc(size / 2, size / 2, match.ringRadius * k, 0, Math.PI * 2);
        c.lineWidth = 2.5;
        c.strokeStyle = '#ff3b1f';
        c.stroke();
      }
      for (const b of match.barrels ?? []) if (b.wait <= 0) dot(b.x, b.z, 2.2, '#ff3b1f', '#ffc83d');
      for (const rep of match.repairs ?? []) if (rep.wait <= 0) dot(rep.x, rep.z, 2.8, '#22c55e', '#fff');
      if (match.crown && match.crown.holder === null) dot(match.crown.x, match.crown.z, 4, '#ffd43b', '#fff');
      for (const o of match.objects) if (o.kind !== 'mine') dot(o.x, o.z, 2.5, '#ff4a1f', '#fff');
      for (const r of match.racers) if (r !== me && !r.eliminated && r.respawn <= 0) dot(r.kart.x, r.kart.z, 4.5, colors[r.id], match.crown?.holder === r.id ? '#ffd43b' : '#16324a');
      if (!me.eliminated && me.respawn <= 0) dot(me.kart.x, me.kart.z, 6.5, colors[me.id], match.crown?.holder === me.id ? '#ffd43b' : '#fff');
    },
  };
}
