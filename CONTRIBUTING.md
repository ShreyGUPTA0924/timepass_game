# Contributing to KartHero + Battle Arena

Thank you for contributing! Here is how the codebase is structured and how to run tests before opening a pull request.

## Local Development

```bash
npm install
npm test      # Runs deterministic simulation, physics, arena & session tests
npm run dev   # Launches Cloudflare Workers + Durable Objects locally
```

## Architecture

- `public/js/shared/`: Isomorphic deterministic simulation shared by browser prediction and server authority:
  - `kart.js`, `track.js`, `tracks.js`, `race.js`, `items.js`, `bots.js`, `weather.js`
  - `arena.js`, `arenas.js`, `arenaKarts.js`, `arenaBots.js`
  - `wire.js` (compact snapshot packing for WebSockets)
- `public/js/`: Three.js 3D renderer, models (`kartModel.js`, `arenaModel.js`), HUD (`hud.js`), Web Audio synth (`sound.js`), Time Trial ghosts (`ghost.js`), Career (`career.js`), and client entry (`main.js`).
- `src/`: Cloudflare Worker entry (`worker.js`), Durable Object game room (`room.js`), Race/Arena server sessions (`session.js`, `arenaSession.js`), and Quick Match queue (`matchmaker.js`).
- `tests/`: Automated Node test runner suite (`driving.test.js`, `race.test.js`, `arena.test.js`, `online.test.js`).

## Guidelines
1. Keep shared simulation code deterministic and free of browser-only globals (`window`, `document`).
2. Update `PROTOCOL` in `public/js/shared/wire.js` whenever snapshot formats change incompatibly.
3. Verify `npm test` passes with zero failures before pushing.
