# 🏎️ KartHero (Enhanced Edition) + ⚔️ Battle Arena

An online multiplayer 3D kart racing **and vehicular combat** game built with Three.js and Cloudflare Workers + Durable Objects. Switch anytime between **Race Mode** and **Battle Arena Mode** from the top bar—playable solo, in a 4-Race Grand Prix Cup, or online with friends via 4-letter room codes.

## Run it

```bash
npm install
npm test        # Physics, track, weather, fuel, item, battle arena & online tests
npm run dev     # Starts Cloudflare Workers + Durable Objects locally
```

## Controls
- **Drive:** `WASD` or `Arrow Keys` (auto-accelerate toggleable on touch)
- **Drift / Burnout:** `Shift` or `X` (hold while turning at speed to charge Blue → Orange → Ultra mini-turbos; hold while stationary for a burnout launch)
- **Air Trick:** `F` or `C` (or tap `Shift`/`X` in mid-air for a 360° flip and landing boost)
- **Fire Weapon / Use Item / Swap:** `Space` to fire/use, `E` or `Tab` to swap held & spare slots
- **Horn / Look Back / Reset / Pause:** `H` horn · `Q` look back · `R` reset · `M` mute · `Esc` pause & settings · `T` live physics tuning (solo)

## Race Mode Features
- **8 Tracks (+ Test Straight):** Meadow Loop, Frostpeak Pass, Skyline Ribbon, Redrock Canyon, Neon City, **Emerald Ruins**, **Caldera Ridge**, and **Sunset Harbor**.
- **7 Vehicles + Full Customization:** Comet, Zipper, Javelin, Rhino, **Viper GT**, **Baja Buggy**, and **Apex GP**—customize body paint, trim, helmet, wheel styles (including Neon Rims), exhaust flame colors, race numbers, and waving flags.
- **Realistic Arcade Physics:** Weight transfer under braking/acceleration, aerodynamic drag (`~v²`), progressive lateral tire slip, banking assist, suspension travel, slipstream drafting, drift mini-turbos, and mid-air jump tricks.
- **Fuel & Pit Strategy:** Fuel burns based on throttle, boosts, and burnouts; empty tanks trigger limp mode until refilled at green **FUEL** road pads or trackside fuel canisters (toggleable in menu/lobby).
- **Dynamic Weather System:** Choose *Track Default*, *Clear*, *Rain*, *Storm* (lightning + thunder + heavy rain + gusts), *Blizzard* (icy grip + snow), or *Crosswind* (pushes lighter karts sideways).
- **12 Power-Ups:** Nitro, Triple Nitro, Homing Rocket, Land Mine, Oil Slick, Shield, Shock Pulse, **Overdrive Star**, **Cryo Bolt**, **Ricochet Disc**, **Fake Pod**, and **EMP Magnet**.
- **Modes & Online Polish:** Solo (Easy / Hard / Free Drive), **4-Race Grand Prix Cup**, Online Rooms with map voting, weather/fuel host controls, lobby ready status, quick-chat emotes, spectator mode, and procedural Web Audio synth music.

## ⚔️ Battle Arena Mode
Switch with the top **🏎️ Race ⇄ ⚔️ Arena** toggle (also synced in multiplayer lobbies):
- **3 Circular Battlegrounds:** **Scrapyard Colosseum** (jump dome, concrete pillars & scrap crates), **Neon Thunderdome** (high-speed cyber bowl & glowing pylons), and **Magma Forge** (obsidian pillars, lava moat & explosive brawls).
- **4 Heavy Armored Combat Rigs:** **Iron Juggernaut** (Twin Spear & Bulldozer Plow), **Lancer GT** (Jousting Lance), **Siege Rig** (Heavy Cannon Turret), and **Ripper Buggy** (Spinning Buzzsaw Spear)—each with combat stats (`Armor`, `Speed`, `Ram`, `Firepower`, `Weight`) and full visual customization.
- **Spear Ramming & 7 Combat Weapons:** Ram rivals head-on with armored spears for heavy impact damage, grab glowing green **Repair Cross** crates (`+45 HP`), and fire **Homing Missiles**, **Cannonballs**, **Triple Rockets**, **Spike Mines**, **Shockwaves**, **Armor Shields**, and **Berserk Ram** overdrive.
- **KO Deathmatch Rules:** First to **8 KOs** or most KOs/damage in **2:00** wins, with 2.4s arena respawns, circular arena radar, HP/armor gauge, AI combat bots, and full online multiplayer support.
