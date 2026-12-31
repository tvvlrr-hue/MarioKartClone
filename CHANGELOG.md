# Changelog — SHELLSHOCK GP

## v3.1.0 — GameStarterPack v2.5 Systems Upgrade (2026-12-30)
- **Crash-Safe Checksummed Saves & Profile Backup (`src/storage/SafeStorage.ts`, `SettingsStore.ts`, `LeaderboardStore.ts`):** `GMSV` save envelope with FNV-1a integrity verification, automatic `${key}__bak` rollback recovery on corruption, seamless legacy save migration, and one-click JSON **Export / Import Backup** in Settings.
- **Career Progression & Cup Trophies (`src/storage/CareerStore.ts`, `MenusUI.ts`):** Persistent XP, 6 rank tiers (`ROOKIE` → `LEGEND`), cumulative coins, race wins, Grand Prix cup trophies (`GOLD` / `SILVER` / `BRONZE`), and Turbo Strike soccer goals/wins shown in the Main Menu pill and Records header.
- **Accessibility, Comfort & Precision Input (`InputManager.ts`, `MenusUI.ts`, `ArenaEngine.ts`, `main.css`):**
  - Smooth **radial stick deadzone** (`applyRadialDeadzone`, adjustable `5%–28%`), **Auto-Accelerate**, **Reduce Flashes (≤3/s)** ON by default (clamps lightning strobe opacity in `HUD.ts`), **High-Contrast HUD**, **HUD Scale (`90%–135%`)**, and **Daltonization Colorblind Modes** (`Deuteranopia / Protanopia / Tritanopia`).
  - **Turbo Strike Soccer** gains `100ms` **coyote time**, `130ms` **jump buffer**, device-adaptive HUD hints, and nudged kickoff-lane boost pads (`[0, ±34]`).
- **Surface Wetness Grip, Tire Spray & Tiered Hit-Stop (`KartPhysics.ts`, `RaceEngine.ts`):** Wetness/snow friction scaling from `CONTRACTS.json -> surface_mu`, wet-road/snow rooster-tail spray particles, and tiered hit-stop (`22ms` prop smash, `65ms` standard hit, `85ms` heavy blast).
- **Web Audio Master Limiter & 32-Voice Cap (`src/audio/AudioEngine.ts`):** Dynamics compressor limiter (`-6 dB`, `20:1`) + `0.68` trim stage, hard `32`-voice SFX cap with priority preservation, and perceptual squared slider gain curves.
- **Live Multiplayer RTT Ping & Link Health (`MultiplayerManager.ts`, `HUD.ts`, `ArenaHUD.ts`):** 2-second `PING`/`PONG` RTT measurement with smoothed ping badge (`● 24ms` / `⚠ DEGRADED` / `✖ LINK LOST`) in both Race and Soccer HUDs.
- **Canonical Dev Tools & Deterministic QA Gate (`RaceEngine.ts`, `tools/`, `scripts/qa_verify.mjs`):** Added `F4` (teleport to freecam crosshair), `F6` (cycle spline/checkpoint & racer bounds gizmos), `F7` (cycle Lit / Wireframe / World Normals render views), `WebGLUtils` shader-error hook, `window.__GSP_TELEMETRY__`, extracted `gsp_git.py` / `verify_gate.py` / `image_checks.py` / `CONTRACTS.json`, and `npm.cmd run qa:gate`.

## v3.0.0 — Photoreal Overhaul, Translucent Rainbow Road, Online Soccer & Tabbed Menu (2026-12-30)
- **Translucent Crystal Rainbow Road:** Replaced opaque neon blowout with jewel-toned translucent crystal glass (`MeshPhysicalMaterial`, `opacity: 0.54`, `depthWrite: false`, no opaque underside slab) so stars, nebula, and ringed planets shine straight through the track.
- **100% Map-Wide Wind & Physics Asset Overhaul:**
  - Global GPU wind vertex shader (`applyWindShader()` in `MaterialLibrary.ts`) animating GPU-instanced oak/pine/snow-pine/dead trees, swaying golden wheat & trackside grass, waving kelp, cyber neon banners, and stadium flags.
  - High-res PBR textures: **embossed 24k gold medallion coins** (`getGoldCoinTextures()`), **2×2 twill carbon fiber** (`getCarbonWeaveTextures()`), **furrowed bark** (`getBarkTextures()`), **organic leaf clusters** (`getFoliageLeafTextures()`), **`1024×1024` mowed championship turf**, and **`1024×512` 32-panel stitched leather soccer ball**.
  - **24 biome-themed knockable trackside physics props** per map (cones, barrels, buoys, pumpkins, prism crystals) that launch, bounce, and tumble on kart collision.
  - Refined automotive clearcoat paint, **wind-reactive driver scarf/cape ribbons** (`setWindSpeed()`), and **dynamic longitudinal weight transfer** (`KartPhysics.ts`).
- **Soccer Mode (`TURBO STRIKE`) Fixes & Online Multiplayer:**
  - **Hermetic 45° beveled corner & goal-pocket containment** (`clampCarInsideArena()`) — impossible to clip out of arena corners or goal frames.
  - **6 swappable stadium themes** (`Cyber Neon Dome`, `Golden Sunset Bowl`, `Alpine Frost Peak`, `Volcano Colosseum`, `Orbital Star Arena`, `Abyssal Reef Dome`) with `B` live cycling, GPU-instanced cheering spectators, wind pennant flags, and **Magnus aerodynamic ball curve**.
  - **Online Soccer** in Cloudflare Workers + Durable Objects (`game_mode` & `arena_theme` idempotent SQLite migrations, `arena_state` / `arena_car` / `arena_finish` relays, 20Hz host sync + guest shot impulses).
- **Redesigned 3-Tab Command Menu & `⚡ Ultra FPS` Mode:**
  - Top tabs: **`🤖 Offline (Bots)`** (with inline Soccer Stadium cycler) · **`🌐 Online`** (top Username bar + **`Join Lobby`** / **`Host Lobby`** sub-tabs showing all live Race & Soccer lobbies) · **`⚙ Settings`** (including new **`⚡ Ultra FPS`** single-pass mode).

## v2.3.0 — GameStarterPack v2.0 AAA Upgrade (2026-12-30)
- **Persistent Tire Skid-Marks (`src/rendering/SkidMarkSystem.ts`):** Zero-allocation pooled ring-buffer ribbon renderer (`700` quads) stamping color-coded marks for road drifts, off-road dirt/snow, boosts, and cyan anti-gravity trails (works across both `PostFXPipeline` and `SPLIT` mode).
- **Dynamic Biome Weather & Wetness (`src/rendering/WeatherSystem.ts`):** Camera-wrapped 3D weather volumes (`petals`, `underwater`, `snow`, `storm` with seeded lightning pulses, `rain`, `embers`, `stardust`, `clear`) with dynamic wet-road roughness sheen, `?weather=` URL flag, and live `🌦 Weather` toggle in `F1` Sandbox.
- **Stage 8 Display Optics Post-FX (`src/rendering/PostFX.ts`):** `DisplayOpticsShader` pass adding velocity/boost/trauma-coupled radial chromatic aberration and smooth edge vignette after `OutputPass`.
- **Canonical `F2–F10` Dev Tools (`src/ui/ProfilerOverlay.ts`, `src/ui/LogDrawer.ts`, `src/game/RaceEngine.ts`):**
  - `F2`: Live Performance Profiler overlay (120-frame sparkline, `16.7ms` line, P50/P95/P99, draw calls, tris, geo/tex, weather, mode).
  - `F3`: Detached Freecam (`WASD`/Arrows, `Q`/`E` elevation, `J`/`L`/`I`/`K` look).
  - `F9`: Clean Photo Mode (hides HUD/chips, freezes sim, `Enter` saves clean PNG).
  - `F10`: Sim Pause / Single-Tick Step (`Period` or `Shift+F10` steps 1 fixed `60Hz` tick).
  - Log Drawer remains on `` ` `` (Backquote) and the clickable `📋 Logs` chip so `F9` is conflict-free.
- **Pre-Race Grid Sweep Camera & Smart Micro-Prompts:** Smooth front-right orbit sweep into chase view during countdown + one-time context-sensitive racing hints (`Rocket Start`, `Drift Boost`, `Rear Shield`, `Glider Pitch`, `Anti-Gravity Spin Boost`) with Settings toggles (`Weather Effects`, `Racing Hints`).
- **Audio Sidechain Music Ducking (`src/audio/AudioEngine.ts`):** Smoothly ducks Web Audio + `<audio>` music during explosions, lightning, goal horns, and hits.

## v2.2.0 — Racer/Server Naming, 2P Split-Screen & Arcade Polish (2026-12-30)
- Inline **Racer Name** editing (Main Menu, Online Pre-Lobby, Active Lobby), custom **Server Name**, **Server Description**, and **Max Players (`2–8`)** synced across `RoomDirectoryDO` + `RaceRoomDO` with idempotent SQLite `ALTER TABLE` migrations.
- **2-Player Local Split-Screen (`SPLIT`)** with single-pass shadow map reuse, neon center divider, and dual P1/P2 inputs & HUDs.
- Added **Bullet Bill**, **Triple Rockets**, **Triple Mines** (orbiting shields), **Rear-Guard Shield Block**, physical dropped coins, **Anti-Gravity** hover-wheels & `SPIN BOOST!`, glider pitch control, 720° airborne hit spin-out, 80ms Hit-Stop, Rescue Quad-Drone, live **Rear-View Mirror (`M`)**, rank-change HUD pulse, `AGENTS.md`, and `EventBus`.

## v2.1.0 — Swarm Visual, Audio & Standings Overhaul (2026-12-30)
- Server-authoritative standings in `RaceRoomDO` (`racer_progress` SQLite table, 12s grace alarm, spoof rejection, serialized `_syncDirectory`, canonical `race_results`).
- Selective HDR `UnrealBloomPass` PostFX, 2048×2048 player-following shadows, 1024px PBR biome roads, sculpted vehicles/Superbike, 360° chibi world leaders, and 16 SuperTuxKart MP3 music tracks + 21 SFX clips streamed with CORS via Cloudflare `/audio/*`.

## v2.0.0 — Cloudflare Workers + Durable Objects Multiplayer (2026-12-30)
- Replaced `peerjs` with hibernatable SQLite Durable Objects (`RoomDirectoryDO` + `RaceRoomDO`), Public Room Browser (`GET /api/rooms`), `?join=CODE` invite links, host-synced AI racers, and automatic host migration.
