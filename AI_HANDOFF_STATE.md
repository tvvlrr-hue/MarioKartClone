# AI HANDOFF & LIVE PROJECT STATE — SHELLSHOCK GP

> **AI INSTRUCTION:** Read this file and `Game_starter_pack_1.0.5` anchor protocols before modifying code. Update this file before ending your turn.

---

## 1. PROJECT IDENTITY & STACK
* **Game:** **SHELLSHOCK GP** — 3D Arcade Kart Racing & **TURBO STRIKE** Soccar Arena
* **Mode:** Improve Existing Game (In-Place Upgrade — preserving all existing features)
* **Primary Stack:** TypeScript 5.7 + Three.js r172 + Vite 6 + Cloudflare Workers + SQLite Durable Objects (`RoomDirectoryDO` + `RaceRoomDO`)
* **Live Hosted URL:** `https://shellshock-gp.project-json.workers.dev` (Workers Static Assets + Edge WebSockets + Public Room Browser)
* **Rendering Pipeline (`v3.0.0`):** Translucent crystal **Rainbow Road** (`MeshPhysicalMaterial`, `opacity: 0.54`, `depthWrite: false`, zero opaque slab), global **GPU wind vertex shader** (`applyWindShader()` in `MaterialLibrary.ts`) animating GPU-instanced trees/grass/wheat/kelp/banners/flags, embossed 24k gold medallion coins, 2×2 twill carbon fiber, furrowed bark & organic leaf textures, `1024×1024` mowed championship soccer turf, `1024×512` 32-panel stitched leather soccer ball, selective HDR `UnrealBloomPass` + Stage 8 `DisplayOpticsShader` (`src/rendering/PostFX.ts`), `⚡ Ultra FPS` single-pass mode, direct dual-viewport `SPLIT` mode (shared shadow map), **Persistent Tire Skid-Marks** (`src/rendering/SkidMarkSystem.ts`), **Dynamic Biome Weather** (`src/rendering/WeatherSystem.ts`), and 2048×2048 player-following shadows.
* **Physics & Arena Upgrades (`v3.0.0`):** 24 biome-themed knockable trackside physics props per map (`physicsProps`), dynamic longitudinal weight transfer & cornering roll (`KartPhysics.ts`), wind-reactive driver scarf/cape ribbons (`setWindSpeed()`), hermetic 45° beveled corner & goal-pocket containment (`clampCarInsideArena()`), **6 swappable stadium themes** (`B` live cycling), GPU-instanced cheering spectators, and **Magnus aerodynamic ball curve**.
* **UI & Online Soccer (`v3.0.0`):** Redesigned 3-tab command menu (`Offline (Bots)` w/ inline Soccer stadium cycler | `Online` w/ Username bar + `Join Lobby` / `Host Lobby` sub-tabs | `Settings`), **Online Soccer** in Cloudflare Workers + Durable Objects (`game_mode` & `arena_theme` idempotent SQLite migrations, `arena_state` / `arena_car` / `arena_finish` relays, 20Hz host sync + guest ball impulses).
* **Architecture Rulebook, Dev Tools & Event Bus (`v3.1.0`):** `AGENTS.md` + typed `EventBus` (`src/game/EventBus.ts`) + **GameStarterPack v2.5** tooling (`tools/gsp_git.py`, `tools/verify_gate.py`, `tools/image_checks.py`, `tools/CONTRACTS.json`, `scripts/qa_verify.mjs` via `npm.cmd run qa:gate`) + canonical `F1–F10` dev tooling (`F1` Sandbox with `🌦 Weather`, `F2` `ProfilerOverlay`, `F3` Freecam, `F4` Teleport to Crosshair, `F6` Gizmos, `F7` Render Views, `F8` Bug-Snap + `window.__GSP_TELEMETRY__`, `F9` Clean Photo Mode, `F10` Single-Step Sim, `` ` `` Log Drawer).
* **v3.1.0 Systems:** `SafeStorage.ts` (`GMSV` FNV-1a checksums + `__bak` recovery + JSON Export/Import), `CareerStore.ts` (XP, 6 ranks, coins, GP trophies, Soccer stats), `AudioEngine.ts` master limiter (`-6 dB`, `20:1`, `0.68` trim) + `32`-voice cap + squared slider curve, `InputManager.ts` radial stick deadzone + auto-accelerate + Soccer `100ms` coyote / `130ms` jump buffer, `KartPhysics.ts` wetness/snow `surface_mu` grip + tire spray + tiered hit-stop, accessibility settings (`Reduce Flashes ≤3/s`, `High-Contrast HUD`, `HUD Scale`, `Colorblind Mode`), and live 2s `PING`/`PONG` RTT link-health badge in Race & Soccer HUDs.
* **Audio Pipeline (`v2.3.0`):** 16 real studio-produced open-source music tracks (including Final Lap `_fast` variants) + 21 SFX clips from **SuperTuxKart** (`public/audio/music/*.mp3`, `public/audio/sfx/*.mp3`, `public/audio/CREDITS.md`), streamed with CORS via Cloudflare Edge `/audio/*` (`publicDir: false` keeps standalone `release/ShellshockGP.html` ~980 KB!), **sidechain music ducking** on explosions/lightning/goal horns/hits, and real looping `engine.mp3` & `skid.mp3` with automatic Web Audio synth fallback if offline.
* **Canonical Web Build:** `npm.cmd run build` → `dist/` (GitHub Pages deploy target)
* **Canonical Standalone Build:** `npm.cmd run build:standalone` → `release/ShellshockGP.html` (Single-file classic IIFE HTML, zero `type="module"` / `crossorigin`, connects cross-origin to Cloudflare Edge multiplayer)
* **Cloudflare Deploy:** `npm.cmd run deploy:cf` (`npx wrangler deploy`, configured via `wrangler.jsonc` & `worker/index.js`)
* **Windows Launcher:** `PLAY.bat` (logs launches to `shellshock-launch.log`)
* **Optional Leaderboard Server:** `npm.cmd run server` → `server/server.mjs`

---

## 2. STARTER PACK 1.0.5 & OVERHAUL SUMMARY
* **Roster Overhaul (`src/data/roster.ts`, `src/rendering/KartBuilder.ts`):**
  * **10 chibi historical world leaders × 3 skins (30 looks):** Julius Caesar, Cleopatra, Napoleon, Abe Lincoln, Queen Victoria, Oda Nobunaga, Genghis Khan, G. Washington, Joan of Arc, Marie Antoinette — sculpted with hair/headwear, glossy eyes, rosy cheeks, capes/collars, and gloved hands.
  * **10 real-style sculpted vehicles:** Apex GT Supercar, V8 Muscle Charger, Formula GP Racer, Rally Turbo WRC, leaning 2-wheel **Superbike Moto-X**, Cyber Interceptor, Baja Trophy Truck, Classic 60s Roadster, Twisted War-Rig, and Le Mans Hyper-Jet (`ExtrudeGeometry` side silhouettes, metallic clearcoat paint, 3D dual racing stripes, multi-spoke rims, red brake calipers).
  * **10 wheels** & **10 gliders** with live 3D Garage preview.
* **Track Overhaul (`src/data/tracks.ts`, `src/rendering/TrackBuilder.ts`, `src/rendering/MaterialLibrary.ts`):**
  * **8 circuits across 2 Grand Prix Cups (`CUPS`):**
    * `World Tour Cup`: Sunburst Circuit, Moo Meadow Farm, Abyssal Reef, Alpine Frost Peak
    * `Chaos Legends Cup`: Phantom Manor, Neon Skyline, Magma Citadel, Starlight Rainbow
  * Fixed forward-pointing boost pad chevrons, glider ramps, and left/right turn chevron boards (plus `buildRibbon()` `+up` winding).
  * Added animated biome scenery (spinning windmills, rising bubbles, floating wisps), obsidian lava castle battlements + braziers, gothic haunted mansion, coral reefs, snow chalets, and packed cheering grandstands with roof columns.
* **Combat Powerups & Predator Missile (`src/data/items.ts`, `src/game/ItemSystem.ts`, `src/game/RaceEngine.ts`, `src/ui/HUD.ts`):**
  * **14 working items (`v2.2.0`):** Nitro Overdrive, Triple Nitro, Dumb-Fire Rocket, Homing Missile, Proximity Mine, Orbital Strike Missile, **Predator Missile**, Juggernaut Overdrive (Starman 8s, +25%), EMP Storm, Oil Slick Blind, Frag Grenade, **Bullet Bill** (7s spline autopilot at 1.8× speed + rocket mesh + rival knockback), **Triple Rockets** (orbiting 3-item shield), and **Triple Mines** (orbiting 3-item shield).
  * **Rear-Guard Shield Block & Dropped Coins:** Hold Item button (`E`) to trail shieldable items behind your kart and block incoming shells/missiles; release to fire/drop. Taking hits pops up to 3 physical bouncing coins onto the track (collecting grants micro-acceleration burst).
  * Controllable overhead **Predator Missile**: player's car switches to autopilot while steering guides the missile from an aerial green thermal drone camera with red diamond target lock boxes, altitude readout, and `SPACE`/`W` afterburner dive (`?triggerPredator=1` & `F1` Dev Sandbox button).
* **Arcade Polish & 2P Split-Screen (`v2.2.0`):**
  * **2-Player Local Split-Screen (`SPLIT`):** Horizontal top/bottom viewports, neon gradient center divider, dual P1 (`WASD`/`Space`/`E`/`C`/Gamepad 0) & P2 (`Arrows`/`RShift`/`Enter`/`.`/Gamepad 1) inputs and HUDs.
  * **Anti-Gravity Zones & Spin Boost:** Tilted cyan hover-wheels + bumping rivals in Anti-Gravity triggers `SPIN BOOST!`.
  * **Glider Pitch Control:** Brake floats higher/slower, throttle dives faster.
  * **Game Feel & HUD:** 720° airborne hit spin-out, 80ms Hit-Stop freeze frame, off-road particle kick-up, **Rescue Quad-Drone** mesh during respawn, dynamic FOV `60→82°`, **Live Rear-View Mirror** (`M` toggle), and rank-change HUD pulse animation.
* **Preserved Starter Pack & Mode Systems:**
  * **TURBO STRIKE** Rocket League-style Soccar Arena (`1v1`, `2v2`, `3v3`, `Free Play`)
  * **Cloudflare Workers + Durable Objects Online Multiplayer (`worker/index.js`, `wrangler.jsonc`, `src/net/MultiplayerManager.ts`):** Hibernatable SQLite DO WebSockets (`RoomDirectoryDO` + `RaceRoomDO`), Public Room Browser (`GET /api/rooms`), `?join=CODE` invite links, shared host-synced AI racers (`states` batch), Predator Blast & finish replication, and automatic host migration.
  * **Custom Racer & Server Naming (`v2.2.0`):** Inline Racer Name editing (Main Menu, Online Pre-Lobby, Active Lobby), custom Server Name, Server Description, Max Players (`2–8`), and live host/guest sync persisted via idempotent SQLite `ALTER TABLE` migrations (`room_name`, `description`).
  * Local leaderboards, Staff Ghosts & Time Trial ghost replays (`src/storage/LeaderboardStore.ts`)
  * Fixed `60Hz` physics, suspension spring-damper, drift slip angle, input buffering, haptics, hybrid BT/Utility AI
  * `F1` Dev Sandbox (with `🛰 Predator` button), `F8` Bug-Snap + 5s Flight Recorder, `F9` / `` ` `` Log Drawer, `?autostart=1` playtest flags

---

## 3. ACTIVE FILE MAP
* `index.html` — Inline dark splash, pre-boot logger, 3s watchdog
* `src/main.ts` — Safe boot entry point
* `src/debug/Logger.ts` — Pre-boot + runtime structured logger
* `src/debug/BugSnap.ts` — `F8` Bug-Snap + 5s flight recorder + `window.__SHELLSHOCK_TELEMETRY__`
* `src/ui/LogDrawer.ts` — `` ` `` live diagnostic log console
* `src/ui/ProfilerOverlay.ts` — `F2` live FPS/frame-time sparkline & WebGL budget overlay
* `src/ui/DebugSandbox.ts` — `F1` interactive race debug sandbox (includes Predator & Weather triggers)
* `src/ui/AppController.ts` — Screen router, Cup tracking, URL autostart parser (`triggerPredator`), race & arena lifecycle
* `src/ui/MenusUI.ts`, `src/ui/GarageUI.ts`, `src/ui/HUD.ts`, `src/ui/ArenaHUD.ts`, `src/ui/TrackPreview.ts`
* `AGENTS.md` — Architecture rulebook (EventBus, single-source stats, coordinate basis, DO invariants, canonical commands)
* `src/game/EventBus.ts` — Typed decoupled cross-system event bus
* `src/game/TrackSpline.ts`, `src/game/KartPhysics.ts`, `src/game/InputManager.ts`, `src/game/AIController.ts`, `src/game/ItemSystem.ts`, `src/game/RaceEngine.ts`, `src/game/ArenaEngine.ts`
* `src/rendering/WebGLUtils.ts`, `src/rendering/MaterialLibrary.ts`, `src/rendering/KartBuilder.ts`, `src/rendering/TrackBuilder.ts`, `src/rendering/ArenaBuilder.ts`, `src/rendering/ParticleSystem.ts`, `src/rendering/SkidMarkSystem.ts`, `src/rendering/WeatherSystem.ts`, `src/rendering/PostFX.ts`, `src/rendering/ShowroomScene.ts`
* `src/audio/AudioEngine.ts`, `src/net/MultiplayerManager.ts`, `src/storage/SettingsStore.ts`, `src/storage/LeaderboardStore.ts`
* `src/data/roster.ts`, `src/data/tracks.ts`, `src/data/items.ts`

---

## 4. VERIFICATION STATUS
* **Build Status:** **PASS** (`npm.cmd run build` & `npm.cmd run build:standalone` — 0 TS errors, ~964 KB classic IIFE `release/ShellshockGP.html`, 45 assets on Cloudflare).
* **Authoritative Online Standings, Custom Server Naming & Online Soccer (`v3.0.0`):** `RaceRoomDO` assigns monotonic server finish times, rejects spoofed AI/human finishes, persists `racer_progress` in SQLite across WebSocket hibernation, runs a 12s grace alarm, emits identical canonical `race_results`, and supports `SOCCER` rooms (`arena_state`/`arena_car`/`arena_finish` relays, `game_mode` & `arena_theme` SQLite migrations).
* **Live Playtest Status:** **PASS** across headless Chrome visual playtests (`0` JS/WebGL/CORS errors across every view):
  * `Main Menu` — inline Racer Name input pill, `2P Split` button, sculpted Apex GT Supercar + chibi Julius Caesar.
  * `Online Pre-Lobby` (live Cloudflare & standalone `file://`) — Racer Name bar, Server Name, Server Description, Track/CC/Max Players (2–8), Join by Code, Public Servers browser.
  * `2P Split-Screen` (`?autostart=1&mode=SPLIT&track=sunburst&cc=150&bot=1&skipCountdown=1`) — dual top/bottom cameras with shared shadow map, neon divider, `SPIN BOOST!`, bouncing dropped coins, clean P1 & P2 HUDs.
  * `Neon Skyline Anti-Gravity` (`?autostart=1&track=neon&cc=150&bot=1&skipCountdown=1`) — tilted cyan hover-wheels, HDR bloom, slipstream, HUD.

---

## 5. KNOWN ISSUES / NOTES
* GitHub Pages (`https://tvvlrr-hue.github.io/MarioKartClone/`) returns 404 until **Settings → Pages → Source: GitHub Actions** is enabled in the GitHub repository UI.
