# AI HANDOFF & LIVE PROJECT STATE — SHELLSHOCK GP

> **AI INSTRUCTION:** Read this file and `Game_starter_pack_1.0.5` anchor protocols before modifying code. Update this file before ending your turn.

---

## 1. PROJECT IDENTITY & STACK
* **Game:** **SHELLSHOCK GP** — 3D Arcade Kart Racing
* **Mode:** Improve Existing Game (In-Place Upgrade — preserving all existing features)
* **Primary Stack:** TypeScript 5.7 + Three.js r172 + Vite 6 + PeerJS WebRTC
* **Audio Pipeline:** Zero-asset Web Audio API synthesizer (Menu + 4 Track themes + Final Lap speed-up + Star + Victory + engine + SFX)
* **Canonical Web Build:** `npm.cmd run build` → `dist/` (GitHub Pages deploy target)
* **Canonical Standalone Build:** `npm.cmd run build:standalone` → `release/ShellshockGP.html` (Single-file classic IIFE HTML, zero `type="module"` / `crossorigin`)
* **Windows Launcher:** `PLAY.bat` (logs launches to `shellshock-launch.log`)
* **Optional Leaderboard Server:** `npm.cmd run server` → `server/server.mjs`

---

## 2. STARTER PACK 1.0.5 TRIAGE (`SKIP` vs `UPGRADE IN-PLACE` vs `ADAPT & INJECT`)
* **`[SKIP]`** (Already working & preserved intact):
  * 10 unique drivers × 3 skins each (`src/data/roster.ts`)
  * 10 unique karts, 10 wheels, 10 gliders with 3D Garage + Glider Preview (`src/ui/GarageUI.ts`)
  * 4 tracks with verified right-handed splines (`0` bad frames) (`src/data/tracks.ts`, `src/game/TrackSpline.ts`)
  * 10 working powerups with position-weighted rolls (`src/data/items.ts`, `src/game/ItemSystem.ts`)
  * Zero-config PeerJS room-code online multiplayer (`src/net/MultiplayerManager.ts`)
  * Pre-boot dark splash, 3s watchdog, safe WebGL fallback, & `F9` / `` ` `` Log Drawer (`index.html`, `src/debug/Logger.ts`, `src/ui/LogDrawer.ts`, `src/rendering/WebGLUtils.ts`)
  * Local leaderboards, Staff Ghost seeds, and Time Trial ghost recording/playback (`src/storage/LeaderboardStore.ts`)
* **`[UPGRADE IN-PLACE]`**:
  * `src/game/KartPhysics.ts` → fixed `60Hz` deterministic step, Hooke spring-damper suspension, drift visual slip angle, coyote time, stuck timer, distance tracking, landing impact callbacks.
  * `src/game/RaceEngine.ts` → fixed-timestep accumulator (`1/60s`, max 4 substeps), active slipstreaming/drafting, multi-layer damped dynamic camera rig (accel lag, brake pitch, drift look-ahead, surface vibration, trauma shake), autopilot bot mode, `skipCountdown`, sandbox helpers, live telemetry export.
  * `src/game/AIController.ts` → hybrid Behavior-Tree outer guardrails (`StuckRecovery`, `CriticalHazardAvoidance`) + inner Utility AI scorer (`ApexLine`, `BoostPadSeek`, `ItemBoxSeek`, `SlipstreamDraft`) + smart defensive/offensive item use.
  * `src/game/InputManager.ts` → `140ms` drift/hop input buffer, `120ms` item buffer, gamepad dual-rumble haptics.
  * `src/rendering/KartBuilder.ts` → contact shadow disc under every kart + live visual trailing held item (`banana`, `green_shell`, `red_shell`).
  * `src/rendering/TrackBuilder.ts` → sharp-turn directional chevron boards, start/finish grandstands, themed overhead arches, deterministic seeded anti-repetition prop variation.
  * `src/storage/SettingsStore.ts` & `src/ui/MenusUI.ts` → `cameraShakeScale` (`0.0–1.5`) and `haptics` settings.
  * `src/ui/AppController.ts` → URL direct-boot playtest flags (`?autostart=1&track=...&cc=...&mode=...&bot=...&skipCountdown=...`).
* **`[ADAPT & INJECT]`**:
  * `src/debug/BugSnap.ts` → **`F8`** 1-Click Bug-Snap + 300-frame (5s) rolling Flight Recorder + `P50/P95/P99` telemetry + `window.__SHELLSHOCK_TELEMETRY__`.
  * `src/ui/DebugSandbox.ts` → **`F1`** Developer Debug Sandbox (give any of 10 items, boost, toggle autopilot bot, warp to glider ramp, final lap, instant finish, switch track/CC, live telemetry).

---

## 3. ACTIVE FILE MAP
* `index.html` — Inline dark splash, pre-boot logger, 3s watchdog
* `src/main.ts` — Safe boot entry point
* `src/debug/Logger.ts` — Pre-boot + runtime structured logger
* `src/debug/BugSnap.ts` — `F8` Bug-Snap + 5s flight recorder + `window.__SHELLSHOCK_TELEMETRY__`
* `src/ui/LogDrawer.ts` — `F9` / `` ` `` live diagnostic log console
* `src/ui/DebugSandbox.ts` — `F1` interactive race debug sandbox
* `src/ui/AppController.ts` — Screen router, CLI/URL autostart parser, race lifecycle
* `src/ui/MenusUI.ts`, `src/ui/GarageUI.ts`, `src/ui/HUD.ts`, `src/ui/TrackPreview.ts`
* `src/game/TrackSpline.ts`, `src/game/KartPhysics.ts`, `src/game/InputManager.ts`, `src/game/AIController.ts`, `src/game/ItemSystem.ts`, `src/game/RaceEngine.ts`
* `src/rendering/WebGLUtils.ts`, `src/rendering/KartBuilder.ts`, `src/rendering/TrackBuilder.ts`, `src/rendering/ParticleSystem.ts`, `src/rendering/ShowroomScene.ts`
* `src/audio/AudioEngine.ts`, `src/net/MultiplayerManager.ts`, `src/storage/SettingsStore.ts`, `src/storage/LeaderboardStore.ts`
* `src/data/roster.ts`, `src/data/tracks.ts`, `src/data/items.ts`

---

## 4. VERIFICATION STATUS
* **Git Safety Tag:** `checkpoint-last-green` updated after verified Iteration 2 PASS.
* **Build Status:** **PASS** (`npm.cmd run build` & `npm.cmd run build:standalone` — 0 TS errors, 812 KB classic IIFE `release/ShellshockGP.html`).
* **Live Playtest Status:** **PASS** across all 4 live tracks + Main Menu + WebGL-disabled fallback in headless Chrome (`0` console errors on all 4 tracks):
  * Fixed critical inverted `buildRibbon()` winding order (`a,c,b,b,c,d` → `a,b,c,b,d,c`) caught visually on Iteration 1.
  * Enabled `emissiveMap: roadTex` on **Starlight Rainbow** so full holographic rainbow stripes glow against deep space.
  * Brightened **Sunburst Circuit** daylight lighting, sky, and fog clarity.
  * Moved `Logs` chip to `left: 138px` during racing (`body.is-racing`) to eliminate overlap with `LAP 1/3` HUD pill.
  * Prevented turn chevron boards from spawning on the start/finish grandstand straightaway.

---

## 5. KNOWN ISSUES / NOTES
* GitHub Pages (`https://tvvlrr-hue.github.io/MarioKartClone/`) returns 404 until **Settings → Pages → Source: GitHub Actions** is enabled in the GitHub repository UI.
