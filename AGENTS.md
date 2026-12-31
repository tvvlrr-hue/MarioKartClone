# AGENTS.md — Shellshock GP Architecture Rulebook

> Read this alongside `AI_HANDOFF_STATE.md` before making changes.

## 1. Core Architectural Rules
- **Event Bus Decoupling:** Cross-system side effects (audio cues, HUD pulses, telemetry, combat banners) flow through `src/game/EventBus.ts` (`OnItemUsed`, `OnLapCompleted`, `OnKartHit`, `OnRankChanged`, `OnSpinBoost`, `OnBulletBill`, `OnShieldBlock`).
- **Single Source of Truth for Stats:** Never hardcode kart physics values inside UI or AI scripts. Every racer (player, split-screen P2, AI, online) reads its `stats` from `computeComboStats(loadout)` in `src/data/roster.ts`.
- **Deterministic Fixed-Timestep Physics:** `RaceEngine` steps `stepRacerPhysics()` at a fixed `60Hz` (`FIXED_DT = 1/60`, max 4 substeps) so drift charges, jump arcs, and boosts stay consistent across displays.
- **UI & Security Hygiene:** Always escape user-supplied strings (`playerName`, `roomName`, `description`, `hostName`) before injecting into HTML (`escHtml()` in `src/ui/MenusUI.ts`).

## 2. Coordinate System & Rendering Invariants
- **Local Kart Basis:** `+Z` = forward, `+Y` = up, `+X` = left (`-X` = right). `makeBasis(left, up, forward)` has determinant `+1`.
- **Track Ribbon Winding:** `buildRibbon()` in `src/rendering/TrackBuilder.ts` MUST use `indices.push(a, b, c, b, d, c)` so road normals point `+up`.
- **Boost Pad & Glider Ramp Chevrons:** `PlaneGeometry` rotated `-Math.PI / 2` around `X` maps canvas bottom (`V = 0`, `y = 256`) to `+Z` (forward). Draw chevrons pointing **down** on canvas and scroll `offset.y = (time * speed) % 1`.
- **ExtrudeGeometry Paint:** Use clean metallic clearcoat paint (`color: primary`, no UV-stretched stripe textures). Account for `+bevel` when placing 3D longitudinal hood/deck stripes.
- **PostFX & Split-Screen:** `PostFXPipeline` (including Stage 8 `DisplayOpticsShader` chromatic aberration + vignette) runs for single-player race views on `medium`/`high` graphics quality; `SPLIT` mode renders directly via dual `setViewport`/`setScissor` passes for crisp top/bottom framing (reusing the single-pass 2048×2048 shadow map).
- **Canonical Hotkeys (`F1–F10`):** `F1` Dev Sandbox · `F2` Live Profiler · `F3` Detached Freecam · `F4` Teleport to Freecam Crosshair · `F6` Debug Gizmos (Spline/Checkpoints/Bounds) · `F7` Render Views (Lit/Wireframe/Normals) · `F8` Bug-Snap + 5s Flight Recorder · `F9` Clean Photo Mode (`Enter` saves PNG) · `F10` Sim Pause / Single-Tick Step (`.` steps) · `` ` `` Diagnostic Log Drawer.

## 3. Cloudflare Workers + Durable Objects Multiplayer Rules
- **`RoomDirectoryDO`** (`worker/index.js`): Public room list (`GET /api/rooms`) with SQLite storage (`room_name`, `description`, `max_players`), idempotent `ALTER TABLE` migrations, and 90s TTL pruning.
- **`RaceRoomDO`** (`worker/index.js`): One hibernatable SQLite DO per normalized room code (`GET /ws/room/:code`).
  - Persist live racer progress in SQLite (`racer_progress`) so DNF standings survive DO hibernation.
  - Serialize `_syncDirectory()` calls on `this._dirSyncChain` so simultaneous disconnects never resurrect dead rooms.
  - Authoritative standings: monotonic server finish timestamps, spoof rejection, host-reported AI finishes, 12s grace `alarm()`, and canonical `race_results` broadcast to all sockets.

## 4. Canonical Commands (Windows PowerShell 5.1)
Always use `npm.cmd` / `npx.cmd` (PowerShell blocks `.ps1` shims) and `;` instead of `&&`:
```powershell
node --check worker/index.js
npm.cmd run build              # Type-check + web bundle (dist/)
npm.cmd run build:standalone   # Single-file release/ShellshockGP.html (publicDir: false)
npx.cmd wrangler deploy        # Deploy Worker + Durable Objects + dist/ (including /audio/*)
npm.cmd run qa:gate            # Headless Chrome + tools/image_checks.py + tools/verify_gate.py
python tools/gsp_git.py checkpoint <name>  # Safe side-checkpoint (never git reset --hard)
```
