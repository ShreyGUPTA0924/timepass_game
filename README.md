<div align="center">

<img src=".github/assets/hero-banner.svg" alt="KartHero × Battle Arena Animated Banner" width="100%"/>

<br/>

<a href="https://karthero.shreygupta0924.workers.dev" target="_blank">
  <img src=".github/assets/play-button.svg" alt="PLAY KARTHERO LIVE NOW" width="460"/>
</a>

<br/><br/>

[![Play Live](https://img.shields.io/badge/LIVE_AT-karthero.shreygupta0924.workers.dev-ff4a1f?style=for-the-badge&logo=cloudflare&logoColor=white)](https://karthero.shreygupta0924.workers.dev)
[![CI](https://github.com/ShreyGUPTA0924/timepass_game/actions/workflows/ci.yml/badge.svg)](https://github.com/ShreyGUPTA0924/timepass_game/actions/workflows/ci.yml)
[![Tests](https://img.shields.io/badge/Tests-77_Passing-22c55e?style=for-the-badge&logo=node.js&logoColor=white)](#-testing--verification)
[![Three.js](https://img.shields.io/badge/3D_Engine-Three.js_0.186-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-ffc83d?style=for-the-badge)](LICENSE)

**Zero-install 3D browser kart racing & vehicular spear combat powered by Three.js and Cloudflare Workers + Durable Objects.**  
Switch modes anytime from the top bar — race solo against **Time Trial Ghosts**, dominate a **4-Race Cup**, jump into **⚡ Quick Match**, or brawl friends with spears, homing missiles & cannons.

[**🚀 Play Live Multiplayer**](https://karthero.shreygupta0924.workers.dev) · [📖 Controls](#-controls) · [🏗️ Architecture](#️-architecture) · [🛠️ Local Setup](#️-quickstart--deploy)

</div>

---

## 🎮 Dual-Mode Showcase

<div align="center">
<img src=".github/assets/modes-showcase.svg" alt="Race Mode and Battle Arena Showcase" width="100%"/>
</div>

---

## ✨ What's Inside

<table>
<tr>
<td width="50%" valign="top">

### 🏎️ Race Mode
- **8 Tracks + Test Straight:** *Meadow Loop, Frostpeak Pass, Skyline Ribbon, Redrock Canyon, Neon City, Emerald Ruins, Caldera Ridge, Sunset Harbor*
- **7 Customizable Karts:** *Comet, Zipper, Javelin, Rhino, Viper GT, Baja Buggy, Apex GP*
- **Realistic Arcade Physics:** Weight transfer, `~v²` aero drag, banking assist, progressive lateral slip, suspension spring-damper, 3-tier drift mini-turbos, mid-air 360° tricks & slipstream drafting
- **Time Trial + Holographic Ghost:** Records `0.12s` telemetry frames to `localStorage` and races your cyan Ghost kart with live split deltas
- **Fuel & Dynamic Weather:** Fuel burn + pit refills (`FUEL` pads & canisters), plus *Clear, Rain, Storm (lightning/thunder), Blizzard,* and *Crosswind*
- **12 Power-Ups + 4-Race Cup:** Nitro, Triple Nitro, Homing Rocket, Land Mine, Oil Slick, Shield, Shock Pulse, Overdrive Star, Cryo Bolt, Ricochet Disc, Fake Pod, EMP Magnet

</td>
<td width="50%" valign="top">

### ⚔️ Battle Arena Mode
- **3 Circular Battlegrounds:** *Scrapyard Colosseum, Neon Thunderdome, Magma Forge* (bowled rims, center jump domes, lava moat, pillars & crate bunkers)
- **3 Arena Rules:**
  - **KO Brawl:** First to `8 KOs` or highest score in `2:00`
  - **Crown Hunt:** Hold the Golden Crown (`+1 pt/sec`); damage knocks it loose
  - **Last Standing:** `2` lives + shrinking hazard ring (`90s` collapse)
- **4 Heavy Armored Battle Rigs:** *Iron Juggernaut, Lancer GT, Siege Rig, Ripper Buggy* with front spears, plows, buzzsaws & cannon turrets
- **Tactical Combat:** Spear ramming (`F`/`C` **Spear Lunge Dash**), destructible **Explosive Barrels**, green **Repair Crosses (`+45 HP`)**, **Target Lock-On Reticle**, overhead HP/shield bars & **Killcam**
- **7 Arena Weapons:** *Homing Missiles, Cannonball, Triple Rockets, Spike Mine, Shockwave, Armor Shield, Berserk Ram*

</td>
</tr>
</table>

### 🏆 Ecosystem & Polish
- **⚡ Quick Match + 4-Letter Private Rooms:** `Matchmaker` Durable Object pairs solo players into active public lobbies automatically; host controls mode, arena rule, weather, fuel & bots.
- **Career Stats & Achievements:** Tracks lifetime races, wins, cups, time trials, KOs, ram KOs, and unlocks `7` milestone trophies.
- **Audio, HUD & Mobile PWA:** Spatial Web Audio procedural synth music & SFX, red hit-flash vignette, high-speed radial speed lines, full Gamepad + Touch controls, and `manifest.json` fullscreen PWA support.

---

## 🏗️ Architecture

Isomorphic simulation shared between client prediction (`public/js/`) and authoritative Cloudflare Durable Objects (`src/`):

```mermaid
flowchart LR
    Client["Browser Client\n(Three.js + Web Audio + Prediction)"] -->|HTTPS GET / POST| Worker["Cloudflare Worker\nsrc/worker.js"]
    Worker -->|Static Assets| Assets["/public (HTML/CSS/JS)"]
    Worker -->|"POST /api/quickmatch"| MM["Matchmaker DO\nsrc/matchmaker.js"]
    MM -->|Assigns Open Room| Room["RaceRoom DO\nsrc/room.js"]
    Client <-->|"WebSocket /ws/:code\n(20Hz Snapshots)"| Room
    Room -->|Mode = Race| RS["RaceSession\nsrc/session.js"]
    Room -->|Mode = Arena| AS["ArenaSession\nsrc/arenaSession.js"]
    RS --> Shared["Shared Sim Engine\npublic/js/shared/*"]
    AS --> Shared
    Client --> Shared
```

---

## 🎯 Controls

| Action | Keyboard | Touch / Gamepad |
| :--- | :--- | :--- |
| **Drive / Brake** | `W`/`S` or `↑`/`↓` | Auto-accel toggle + Brake / Triggers |
| **Steer** | `A`/`D` or `←`/`→` | Left/Right Pad / Left Stick |
| **Drift / Burnout** | `Shift` or `X` | `DRIFT` Button / Shoulder Bumper |
| **Air Trick (Race) / Spear Lunge (Arena)** | `F` or `C` | Tap `DRIFT` mid-air / `Y` Button |
| **Fire / Use Weapon or Item** | `Space` | Big Action Button / `A` Button |
| **Swap Held & Spare Slots** | `E` or `Tab` | Spare Icon / `X` Button |
| **Horn / Look Back / Reset / Pause** | `H` · `Q` · `R` · `Esc` | HUD Buttons (`⏸️` / `🔊` / `↺`) |

---

## 🛠️ Quickstart & Deploy

### Run Locally
```bash
git clone https://github.com/ShreyGUPTA0924/timepass_game.git
cd timepass_game
npm install
npm test      # Runs 77 physics, track, weather, fuel, arena & online tests
npm run dev   # Starts Cloudflare Workers + Durable Objects locally
```

### Live Production Deployment
- **Production URL:** **https://karthero.shreygupta0924.workers.dev** (Cloudflare Workers + Durable Objects `RaceRoom` & `Matchmaker`)

```bash
npx wrangler login   # Sign in to Cloudflare for manual CLI deploys
npm run deploy       # Publishes Worker + Durable Objects
```

> [!TIP]
> Connected via Cloudflare Workers Git Integration on `main` — every push to `main` deploys automatically to **https://karthero.shreygupta0924.workers.dev**!

---

## 🧪 Testing & Verification

Run the deterministic simulation & server test suite (`node --test tests/*.test.js`):
- `tests/driving.test.js` — All 8 tracks, geometry clearance, kart physics, drift mini-turbos, weather & fuel consumption
- `tests/race.test.js` — Easy/Smart bots, 12 power-ups, slipstream drafting & fuel canisters
- `tests/arena.test.js` — Circular arenas, obstacle collisions, spear ramming, Spear Lunge dash, explosive barrels, all 7 weapons, **KO Brawl / Crown Hunt / Last Standing** rules, wire packing & `ArenaSession`
- `tests/online.test.js` — Protocol packing, `RaceSession` lead-in, anti-cheat bounds & reconnects

---

<div align="center">
Built with ❤️ · See <a href="CONTRIBUTING.md">CONTRIBUTING.md</a> to contribute · Licensed under <a href="LICENSE">MIT</a>
</div>
