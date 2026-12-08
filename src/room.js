// One game room: supports both Race Mode and Battle Arena Mode.
import { DurableObject } from 'cloudflare:workers';
import { DEFAULT_CUSTOM, KARTS, sanitizeCustom } from '../public/js/shared/karts.js';
import { ARENA_RULES } from '../public/js/shared/arena.js';
import { ARENA_KARTS } from '../public/js/shared/arenaKarts.js';
import { ARENAS } from '../public/js/shared/arenas.js';
import { TRACKS } from '../public/js/shared/tracks.js';
import { WEATHER_CHOICES } from '../public/js/shared/weather.js';
import { BOT_CHOICES, MAX_PLAYERS, PROTOCOL, SEND_MS } from '../public/js/shared/wire.js';
import { RaceSession } from './session.js';
import { ArenaSession } from './arenaSession.js';

const IDLE_MS = 6 * 60 * 60 * 1000;
const NAME_MAX = 14;
const MAX_SOCKETS = 14;
const HOLD_SEAT_MS = 2 * 60_000;
const MAX_MESSAGE = 1200;
const MAX_PER_SECOND = 60;
const EMOTES = new Set(['GG!', 'Rematch!', 'Close one!', 'Watch out!', 'Nice hit!']);
const BLOCKED_WORDS = /\b(fuck|shit|bitch|cunt|nigger|faggot|retard|slut|whore|dick)\b/gi;

export class RaceRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = null;
    this.session = null;
    this.timer = null;
    this.traffic = new WeakMap();
    ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get('room')) ?? null;
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async create(code, { mode = 'race', arenaRule = 'deathmatch' } = {}) {
    if (this.room) return false;
    this.room = {
      code, hostId: null, players: [], mode: mode === 'arena' ? 'arena' : 'race',
      arenaRule: ARENA_RULES[arenaRule] ? arenaRule : 'deathmatch',
      bots: 'smart', weather: 'auto', fuel: true, lastActivity: Date.now(),
    };
    await this.save();
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
    return true;
  }

  openSlots() {
    if (!this.room || this.session) return 0;
    const connected = this.room.players.filter((p) => p.connected).length;
    return Math.max(0, MAX_PLAYERS - connected);
  }

  async fetch() {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null });
    if (!this.room) this.fail(server, 'NO_ROOM', "That room doesn't exist, or it has expired.");
    else if (this.ctx.getWebSockets().length > MAX_SOCKETS) this.fail(server, 'FULL', 'That room is full.');
    return new Response(null, { status: 101, webSocket: client });
  }

  async alarm() {
    if (!this.room) return;
    const idle = Date.now() - this.room.lastActivity;
    if (idle < IDLE_MS || this.session) {
      await this.ctx.storage.setAlarm(Date.now() + Math.max(60_000, IDLE_MS - idle));
      return;
    }
    for (const ws of this.ctx.getWebSockets()) this.fail(ws, 'NO_ROOM', 'This room expired.');
    await this.ctx.storage.deleteAll();
    this.room = null;
  }

  async webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > MAX_MESSAGE || !this.room || this.tooFast(ws)) return;
    let msg;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    const playerId = ws.deserializeAttachment()?.playerId ?? null;
    if (msg.t === 'join') return this.onJoin(ws, msg);
    if (!playerId) return;
    switch (msg.t) {
      case 'k': return this.onKart(ws, playerId, msg);
      case 'u': return this.session?.use(playerId);
      case 'w': return this.session?.swap(playerId);
      case 'dash': return this.session?.dash?.(playerId);
      case 'me': return this.onMe(playerId, msg);
      case 'ready': return this.onReady(playerId, msg);
      case 'emote': return this.onEmote(playerId, msg);
      case 'mode': return this.onMode(playerId, msg);
      case 'arenaRule': return this.onArenaRule(playerId, msg);
      case 'bots': return this.onBots(playerId, msg);
      case 'weather': return this.onWeather(playerId, msg);
      case 'fuel': return this.onFuel(playerId, msg);
      case 'start': return this.onStart(ws, playerId);
      case 'leave': return this.onLeave(ws, playerId);
    }
  }

  async webSocketClose(ws) {
    try {
      ws.close();
    } catch {
      // Already closed.
    }
    return this.onGone(ws);
  }

  async webSocketError(ws) {
    return this.onGone(ws);
  }

  tooFast(ws) {
    const second = Math.floor(Date.now() / 1000);
    const seen = this.traffic.get(ws);
    if (seen?.second === second) return ++seen.count > MAX_PER_SECOND;
    this.traffic.set(ws, { second, count: 1 });
    return false;
  }

  async onJoin(ws, msg) {
    const r = this.room;
    if (msg.v !== PROTOCOL) return this.fail(ws, 'VERSION', 'A new version of the game is out. Please refresh the page.');
    let player = typeof msg.token === 'string' ? r.players.find((p) => p.token === msg.token) : null;
    if (player) {
      for (const other of this.socketsOf(player.id)) if (other !== ws) this.fail(other, 'REPLACED', 'You joined from another tab.');
    } else {
      if (r.players.length >= MAX_PLAYERS) {
        const spare = r.players.find((p) => !p.connected && !this.session?.seats.has(p.id));
        if (!spare) return this.fail(ws, 'FULL', 'That room is full.');
        r.players = r.players.filter((p) => p !== spare);
      }
      player = {
        id: crypto.randomUUID().slice(0, 8),
        token: crypto.randomUUID(),
        kart: 'comet',
        arenaKart: 'juggernaut',
        flag: 'fox',
        map: TRACKS[0].id,
        arena: ARENAS[0].id,
        custom: { ...DEFAULT_CUSTOM },
        ready: false,
      };
      player.name = this.freeName(cleanName(msg.name) || 'Player');
      r.players.push(player);
    }
    player.connected = true;
    player.goneAt = null;
    player.link = crypto.randomUUID();
    this.choose(player, msg);
    ws.serializeAttachment({ playerId: player.id, link: player.link });
    this.pickHost();
    this.send(ws, { t: 'welcome', you: player.id, token: player.token });
    await this.changed();
    if (this.session) {
      this.sendRace(ws, player.id);
      const resume = this.session.resume(player.id);
      if (resume) this.send(ws, resume);
    }
  }

  onKart(ws, playerId, msg) {
    const correction = this.session?.report(playerId, msg.c, msg.k, Date.now());
    if (correction) this.send(ws, correction);
  }

  async onMe(playerId, msg) {
    const player = this.player(playerId);
    if (!player) return;
    this.choose(player, msg);
    await this.changed();
  }

  async onReady(playerId, msg) {
    const player = this.player(playerId);
    if (!player) return;
    player.ready = Boolean(msg.ready);
    await this.changed();
  }

  onEmote(playerId, msg) {
    const player = this.player(playerId);
    if (!player || !EMOTES.has(msg.text)) return;
    const payload = { t: 'emote', id: player.id, name: player.name, text: msg.text };
    for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment()?.playerId) this.send(ws, payload);
  }

  async onMode(playerId, msg) {
    if (playerId !== this.room.hostId || this.session) return;
    if (msg.mode !== 'race' && msg.mode !== 'arena') return;
    this.room.mode = msg.mode;
    await this.changed();
  }

  async onArenaRule(playerId, msg) {
    if (playerId !== this.room.hostId || this.session) return;
    if (!ARENA_RULES[msg.rule]) return;
    this.room.arenaRule = msg.rule;
    await this.changed();
  }

  async onBots(playerId, msg) {
    if (playerId !== this.room.hostId || !BOT_CHOICES.includes(msg.level)) return;
    this.room.bots = msg.level;
    await this.changed();
  }

  async onWeather(playerId, msg) {
    if (playerId !== this.room.hostId || !WEATHER_CHOICES.includes(msg.weather)) return;
    this.room.weather = msg.weather;
    await this.changed();
  }

  async onFuel(playerId, msg) {
    if (playerId !== this.room.hostId) return;
    this.room.fuel = Boolean(msg.fuel);
    await this.changed();
  }

  async onStart(ws, playerId) {
    const r = this.room;
    if (playerId !== r.hostId || this.session) return;
    const now = Date.now();
    r.players = r.players.filter((p) => p.connected || now - (p.goneAt ?? 0) < HOLD_SEAT_MS);
    for (const p of r.players) p.ready = false;
    const grid = [...r.players];
    for (let i = grid.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [grid[i], grid[j]] = [grid[j], grid[i]];
    }
    const seed = Math.floor(Math.random() * 2 ** 31);
    if (r.mode === 'arena') {
      this.session = new ArenaSession({
        arenaId: this.votedArena(),
        arenaRule: r.arenaRule ?? 'deathmatch',
        players: grid,
        bots: r.bots,
        weather: r.weather ?? 'auto',
        seed,
        now,
      });
    } else {
      this.session = new RaceSession({
        trackId: this.votedMap(),
        players: grid,
        bots: r.bots,
        weather: r.weather ?? 'auto',
        fuel: r.fuel ?? true,
        seed,
        now,
      });
    }
    for (const p of r.players) if (!p.connected) this.session.leave(p.id);
    this.timer = setInterval(() => this.tick(), SEND_MS);
    await this.changed();
    for (const socket of this.ctx.getWebSockets()) {
      const id = socket.deserializeAttachment()?.playerId;
      if (id) this.sendRace(socket, id);
    }
  }

  async onLeave(ws, playerId) {
    ws.serializeAttachment({ playerId: null });
    this.session?.leave(playerId);
    this.room.players = this.room.players.filter((p) => p.id !== playerId);
    this.pickHost();
    await this.changed();
    ws.close(1000, 'bye');
  }

  async onGone(ws) {
    const { playerId, link } = ws.deserializeAttachment() ?? {};
    if (!playerId || !this.room) return;
    const player = this.player(playerId);
    if (!player || player.link !== link) return;
    player.connected = false;
    player.goneAt = Date.now();
    this.session?.leave(playerId);
    this.pickHost();
    await this.changed();
  }

  tick() {
    const { session } = this;
    if (!session) return;
    const now = Date.now();
    session.tick(now);
    const text = JSON.stringify(session.snapshot(now));
    for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment()?.playerId) this.sendText(ws, text);
    if (session.over) this.endRace();
  }

  endRace() {
    clearInterval(this.timer);
    const rows = this.session.results();
    this.session = null;
    this.timer = null;
    for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment()?.playerId) this.send(ws, { t: 'results', rows });
    this.ctx.waitUntil(this.changed());
  }

  sendRace(ws, playerId) {
    this.send(ws, { t: 'race', ...this.session.info(playerId) });
  }

  player(id) {
    return this.room.players.find((p) => p.id === id);
  }

  choose(player, { kart, arenaKart, flag, map, arena, custom }) {
    if (Object.hasOwn(KARTS, String(kart))) player.kart = kart;
    if (Object.hasOwn(ARENA_KARTS, String(arenaKart))) player.arenaKart = arenaKart;
    if (typeof flag === 'string' && /^([a-z]{2,12}|custom:.{1,24})$/su.test(flag)) {
      player.flag = flag.startsWith('custom:') ? `custom:${flag.slice(7).replace(BLOCKED_WORDS, '***')}` : flag;
    }
    if (TRACKS.some((t) => t.id === map)) player.map = map;
    if (ARENAS.some((a) => a.id === arena)) player.arena = arena;
    if (custom && typeof custom === 'object') player.custom = sanitizeCustom(custom);
  }

  freeName(name) {
    const taken = new Set(this.room.players.map((p) => p.name.toLowerCase()));
    let free = name;
    for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${name.slice(0, NAME_MAX - 2)} ${n}`;
    return free;
  }

  votedMap() {
    const votes = {};
    for (const p of this.room.players) if (p.connected) votes[p.map] = (votes[p.map] ?? 0) + 1;
    const most = Math.max(...Object.values(votes));
    const tied = Object.keys(votes).filter((m) => votes[m] === most);
    const host = this.player(this.room.hostId)?.map;
    return tied.includes(host) ? host : tied[0];
  }

  votedArena() {
    const votes = {};
    for (const p of this.room.players) if (p.connected) votes[p.arena] = (votes[p.arena] ?? 0) + 1;
    const most = Math.max(...Object.values(votes));
    const tied = Object.keys(votes).filter((m) => votes[m] === most);
    const host = this.player(this.room.hostId)?.arena;
    return tied.includes(host) ? host : tied[0];
  }

  pickHost() {
    const r = this.room;
    if (this.player(r.hostId)?.connected) return;
    r.hostId = (r.players.find((p) => p.connected) ?? r.players[0])?.id ?? null;
  }

  async changed() {
    this.room.lastActivity = Date.now();
    const message = {
      t: 'lobby',
      code: this.room.code,
      host: this.room.hostId,
      mode: this.room.mode ?? 'race',
      arenaRule: this.room.arenaRule ?? 'deathmatch',
      bots: this.room.bots,
      weather: this.room.weather ?? 'auto',
      fuel: this.room.fuel ?? true,
      racing: Boolean(this.session),
      players: this.room.players.map(({ id, name, kart, arenaKart, flag, map, arena, ready, connected }) => ({
        id, name, kart, arenaKart: arenaKart ?? 'juggernaut', flag, map, arena: arena ?? ARENAS[0].id, ready: Boolean(ready), connected,
      })),
    };
    for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment()?.playerId) this.send(ws, message);
    await this.save();
  }

  save() {
    return this.ctx.storage.put('room', this.room);
  }

  socketsOf(playerId) {
    return this.ctx.getWebSockets().filter((ws) => ws.deserializeAttachment()?.playerId === playerId);
  }

  send(ws, message) {
    this.sendText(ws, JSON.stringify(message));
  }

  sendText(ws, text) {
    try {
      ws.send(text);
    } catch {
      // Closing; webSocketClose will deal with it.
    }
  }

  fail(ws, code, text) {
    ws.serializeAttachment({ playerId: null });
    this.send(ws, { t: 'fatal', code, text });
    try {
      ws.close(4000, code);
    } catch {
      // Already closed.
    }
  }
}

function cleanName(name) {
  return String(name ?? '')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '')
    .replace(BLOCKED_WORDS, 'Racer')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
}
