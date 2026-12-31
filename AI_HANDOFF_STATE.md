# AI HANDOFF & LIVE PROJECT STATE — SHELLSHOCK GP

> **AI INSTRUCTION:** Read this file and `Game_starter_pack_1.0.5` anchor protocols before modifying code. Update this file before ending your turn.

---

## 1. PROJECT IDENTITY & STACK
* **Game:** **SHELLSHOCK GP** — 3D Arcade Kart Racing & **TURBO STRIKE** Soccar Arena
* **Mode:** Improve Existing Game (In-Place Upgrade — preserving all existing features)
* **Primary Stack:** TypeScript 5.7 + Three.js r172 + Vite 6 + Cloudflare Workers + SQLite Durable Objects (`RoomDirectoryDO` + `RaceRoomDO`)
* **Live Hosted URL:** `https://shellshock-gp.project-json.workers.dev` (Workers Static Assets + Edge WebSockets + Public Room Browser)
* **Rendering Pipeline (`v2.1.0`):** Selective HDR `UnrealBloomPass` (`src/rendering/PostFX.ts`), bespoke lighting across all 8 tracks, 2048×2048 player-following shadows, sculpted 3D wheel arches/diffusers/exhausts/LED bars/cockpits/Superbike, 360° chibi world leaders, 1024×1024 PBR biome roads, 512×512 terrain textures, 1024×512 PMREM env maps, skies/clouds/truss gantries/waving banners, and additive radial glow particles.
* **Audio Pipeline (`v2.1.0`):** 16 real studio-produced open-source music tracks (including Final Lap `_fast` variants) + 21 SFX clips from **SuperTuxKart** (`public/audio/music/*.mp3`, `public/audio/sfx/*.mp3`, `public/audio/CREDITS.md`), streamed with CORS via Cloudflare Edge `/audio/*` (`publicDir: false` keeps standalone `release/ShellshockGP.html` ~933 KB!). Real looping `engine.mp3` & `skid.mp3` with automatic Web Audio synth fallback if offline.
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
  * **11 working items:** Nitro Overdrive, Triple Nitro, Dumb-Fire Rocket, Homing Missile, Proximity Mine, Orbital Strike Missile, **Predator Missile**, Juggernaut Overdrive, EMP Storm, Oil Slick Blind, Frag Grenade.
  * Controllable overhead **Predator Missile**: player's car switches to autopilot while steering guides the missile from an aerial green thermal drone camera with red diamond target lock boxes, altitude readout, and `SPACE`/`W` afterburner dive (`?triggerPredator=1` & `F1` Dev Sandbox button).
* **Preserved Starter Pack & Mode Systems:**
  * **TURBO STRIKE** Rocket League-style Soccar Arena (`1v1`, `2v2`, `3v3`, `Free Play`)
  * **Cloudflare Workers + Durable Objects Online Multiplayer (`worker/index.js`, `wrangler.jsonc`, `src/net/MultiplayerManager.ts`):** Replaced `peerjs` with hibernatable SQLite DO WebSockets (`RoomDirectoryDO` + `RaceRoomDO`), Public Room Browser (`GET /api/rooms`), `?join=CODE` invite links, shared host-synced AI racers (`states` batch), Predator Blast & finish replication, and automatic host migration (10/10 live E2E tests passed).
  * Local leaderboards, Staff Ghosts & Time Trial ghost replays (`src/storage/LeaderboardStore.ts`)
  * Fixed `60Hz` physics, suspension spring-damper, drift slip angle, input buffering, haptics, hybrid BT/Utility AI
  * `F1` Dev Sandbox (with `🛰 Predator` button), `F8` Bug-Snap + 5s Flight Recorder, `F9` / `` ` `` Log Drawer, `?autostart=1` playtest flags

---

## 3. ACTIVE FILE MAP
* `index.html` — Inline dark splash, pre-boot logger, 3s watchdog
* `src/main.ts` — Safe boot entry point
* `src/debug/Logger.ts` — Pre-boot + runtime structured logger
* `src/debug/BugSnap.ts` — `F8` Bug-Snap + 5s flight recorder + `window.__SHELLSHOCK_TELEMETRY__`
* `src/ui/LogDrawer.ts` — `F9` / `` ` `` live diagnostic log console
* `src/ui/DebugSandbox.ts` — `F1` interactive race debug sandbox (includes Predator trigger)
* `src/ui/AppController.ts` — Screen router, Cup tracking, URL autostart parser (`triggerPredator`), race & arena lifecycle
* `src/ui/MenusUI.ts`, `src/ui/GarageUI.ts`, `src/ui/HUD.ts`, `src/ui/ArenaHUD.ts`, `src/ui/TrackPreview.ts`
* `src/game/TrackSpline.ts`, `src/game/KartPhysics.ts`, `src/game/InputManager.ts`, `src/game/AIController.ts`, `src/game/ItemSystem.ts`, `src/game/RaceEngine.ts`, `src/game/ArenaEngine.ts`
* `src/rendering/WebGLUtils.ts`, `src/rendering/MaterialLibrary.ts`, `src/rendering/KartBuilder.ts`, `src/rendering/TrackBuilder.ts`, `src/rendering/ArenaBuilder.ts`, `src/rendering/ParticleSystem.ts`, `src/rendering/ShowroomScene.ts`
* `src/audio/AudioEngine.ts`, `src/net/MultiplayerManager.ts`, `src/storage/SettingsStore.ts`, `src/storage/LeaderboardStore.ts`
* `src/data/roster.ts`, `src/data/tracks.ts`, `src/data/items.ts`

---

## 4. VERIFICATION STATUS
* **Build Status:** **PASS** (`npm.cmd run build` & `npm.cmd run build:standalone` — 0 TS errors, ~933 KB classic IIFE `release/ShellshockGP.html`, 45 assets on Cloudflare).
* **Authoritative Online Standings (`v2.1.0`):** `RaceRoomDO` assigns monotonic server finish times, rejects spoofed AI/human finishes, persists `racer_progress` in SQLite across WebSocket hibernation, runs a 12s grace alarm, and emits byte-for-byte identical canonical `race_results` to all players.
* **Live Playtest Status:** **PASS** across headless Chrome visual playtests (`0` JS errors across every view):
  * `Main Menu` — unobstructed sculpted Apex GT Supercar + chibi Julius Caesar, bright clearcoat lighting, Roman hair & laurel wreath, `Turbo Strike` button.
  * All 8 tracks (`Sunburst Circuit`, `Moo Meadow Farm`, `Abyssal Reef`, `Alpine Frost Peak`, `Phantom Manor`, `Neon Skyline`, `Magma Citadel`, `Starlight Rainbow`) — unique PBR surfaces, themed landmarks, tiered cheering grandstands, clear sightlines.
  * `Predator Missile` live drone cam (`?triggerPredator=1`) — unobstructed thermal HUD, altitude readout, `AUTOPILOT ACTIVE`, red diamond rival lock boxes.
  * `Turbo Strike 2v2` (`?autostart=1&mode=ARENA&teamSize=2&bot=1&skipCountdown=1`) — sculpted cars inside the striped turf hex-glass arena with AI boost flames & scoreboard.

---

## 5. KNOWN ISSUES / NOTES
* GitHub Pages (`https://tvvlrr-hue.github.io/MarioKartClone/`) returns 404 until **Settings → Pages → Source: GitHub Actions** is enabled in the GitHub repository UI.
