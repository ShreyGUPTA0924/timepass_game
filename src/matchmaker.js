// Public Quick Match queue: pairs players into open Race or Battle Arena rooms.
import { DurableObject } from 'cloudflare:workers';

const TTL_MS = 10 * 60 * 1000;

export class Matchmaker extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.queues = new Map(); // key ("race" | "arena:deathmatch" ...) -> [{ code, at }]
  }

  async match({ mode = 'race', arenaRule = 'deathmatch', create }) {
    const key = mode === 'arena' ? `arena:${arenaRule}` : 'race';
    const now = Date.now();
    const list = (this.queues.get(key) ?? []).filter((e) => now - e.at < TTL_MS);

    // Check existing queued public rooms for an open lobby seat.
    const valid = [];
    for (const entry of list) {
      try {
        const stub = this.env.ROOMS.get(this.env.ROOMS.idFromName(entry.code));
        const slots = await stub.openSlots();
        if (slots > 0) {
          valid.push(entry);
          this.queues.set(key, valid);
          return entry.code;
        }
      } catch {
        // Room expired or unavailable.
      }
    }

    const code = create;
    if (code) {
      valid.push({ code, at: now });
      this.queues.set(key, valid);
    }
    return code;
  }
}
