# SHELLSHOCK GP

**A polished 3D arcade combat kart racer & soccar arena built with TypeScript, Three.js, Web Audio synthesis, and Cloudflare Workers + Durable Objects online multiplayer.**

## Play Instantly

- **Play Live Online (Cloudflare Edge):** [https://shellshock-gp.project-json.workers.dev](https://shellshock-gp.project-json.workers.dev)
- **GitHub Release Download (`v3.0.0`):** Download the single-file `ShellshockGP.html` from [Releases](https://github.com/tvvlrr-hue/MarioKartClone/releases/latest) or [`release/ShellshockGP.html`](release/ShellshockGP.html) — open it directly in any modern browser (Chrome, Edge, Firefox, Safari) with full online Race & Soccer multiplayer and streaming studio audio built in!
- **Windows Quick Launch:** Double-click [`PLAY.bat`](PLAY.bat).

---

## Features

- **10 Chibi Historical World Leaders × 3 Unique Skins Each (30 Looks!):**
  - *Julius Caesar*, *Cleopatra*, *Napoleon*, *Abe Lincoln*, *Queen Victoria*, *Oda Nobunaga*, *Genghis Khan*, *G. Washington*, *Joan of Arc*, *Marie Antoinette*
  - Stylized Mario-like chibi proportions with iconic headwear, hair/beards, capes, rosy cheeks, glossy eyes, and **3 selectable skins** per leader.
- **10 Real-Style Sculpted Vehicles & Superbike:**
  - *Apex GT Supercar*, *V8 Muscle Charger*, *Formula GP Racer*, *Rally Turbo WRC*, *Superbike Moto-X* (leaning 2-wheel sportbike!), *Cyber Interceptor*, *Baja Trophy Truck*, *Classic 60s Roadster*, *Twisted War-Rig*, *Le Mans Hyper-Jet*.
- **10 Unique Wheels & 10 Unique Gliders:**
  - Mix and match Slick Pro, Standard GP, Street Low-Pro, Baja Off-Road, Neon Aero Discs, Imperial Gold, Alpine Grip, Combat Spikes, Retro Whitewalls, and more — plus live **Preview Glider** mode in the 3D Garage!
- **8 Handcrafted 3D Tracks Across 2 Grand Prix Cups:**
  - **World Tour Cup 🌍:** *Sunburst Circuit* (Easy), *Moo Meadow Farm* (Easy — red barns & spinning windmills), *Abyssal Reef* (Medium — sunken coral, temple columns, ocean caustics & bubbles), *Alpine Frost Peak* (Medium — snow-capped peaks & ski chalets)
  - **Chaos Legends Cup 🔥:** *Phantom Manor* (Hard — gothic haunted mansion, moonlit cobblestones, jack-o'-lanterns & wisps), *Neon Skyline* (Medium — midnight cyber expressway & lit skyscrapers), *Magma Citadel* (Hard — obsidian castle battlements, fire braziers & scrolling lava), *Starlight Rainbow* (Expert — glowing cosmic highway & ringed planet)
- **14 Twisted Metal / MW2-Style Combat Powerups (`v2.2.0`):**
  - *Nitro Overdrive*, *Triple Nitro*, *Dumb-Fire Rocket*, *Homing Missile*, *Proximity Mine*, *Orbital Strike Missile*, **Predator Missile**, *Juggernaut Overdrive* (Starman 8s, +25%), *EMP Storm*, *Oil Slick Blind*, long-throw *Frag Grenade*, **Bullet Bill** (7s spline autopilot at 1.8× speed + rocket mesh + rival knockback), **Triple Rockets** (3 orbiting shields), and **Triple Mines** (3 orbiting shields).
  - **Rear-Guard Shield Block:** Hold the Item button (`E`) to trail shieldable items behind your rear bumper and block incoming rockets/missiles; release to fire or drop.
  - **Physical Dropped Coins:** Getting hit knocks up to 3 physical coins bouncing onto the track; picking them up grants a micro-acceleration burst.
  - **Controllable Predator Missile:** Switch to an overhead thermal drone camera with red diamond target lock boxes and `SPACE`/`W` afterburner dive while your car automatically drives itself on autopilot!
- **Arcade Kart Physics, Anti-Gravity & Game Feel (`v2.2.0`):**
  - Rocket Start, Hop & 3-Tier Drift Mini-Turbos (Blue → Orange → Purple), Ramp Trick Boosts, **Glider Pitch Control** (brake floats higher, throttle dives faster), Slipstreaming, Coins (+top speed), **Anti-Gravity zones** (tilted cyan hover-wheels + **Spin Boost** rival bump), **720° airborne hit spin-out**, **80ms Hit-Stop freeze frame**, off-road particle kick-up, **Rescue Quad-Drone**, dynamic FOV (`60→82°`), **Live Rear-View Mirror** (`M`), rank-change HUD pulse, forward-scrolling boost pads & glider ramps, left/right turn chevron boards, and packed cheering grandstands.
- **🎮 2-Player Local Split-Screen (`v2.2.0`):**
  - Race couch co-op on a single screen with horizontal top/bottom viewports, a neon divider bar, dual P1 & P2 HUD readouts, independent keyboard splits, and dual Gamepad (`Pad 0` / `Pad 1`) support!
- **⚽ TURBO STRIKE (Rocket League-Style Soccar Arena):**
  - Play **1v1 Duel**, **2v2 Doubles**, **3v3 Chaos**, or **Free Play Training** with your custom Garage ride!
  - Full stadium with mowed striped turf, translucent hex-glass dome & ceiling, recessed Blue/Orange goals, floodlight towers, boost orbs/pads, Jump/Double-Jump/Dodge-Flips, Rocket Boost & Aerial Flight, Ball Cam (`C` / `Tab`), Golden Goal Overtime, and smart AI.
- **Online Multiplayer (Cloudflare Workers + Durable Objects):**
  - Powered by **Cloudflare Edge WebSockets** (`worker/index.js` — `RoomDirectoryDO` + `RaceRoomDO` with SQLite storage & WebSocket Hibernation) at `https://shellshock-gp.project-json.workers.dev`.
  - **Custom Racer & Server Naming (`v2.2.0`):** Edit your **Racer Name** inline from the Main Menu, Online Pre-Lobby, or Active Lobby; set custom **Server Name**, **Server Description**, and **Max Players (`2–8`)** with live host/guest sync persisted in SQLite (`RoomDirectoryDO` + `RaceRoomDO` with idempotent `ALTER TABLE` migrations).
  - **Server-Authoritative Standings:** `RaceRoomDO` assigns monotonic server finish times, tracks host-reported AI finishes, persists racer progress to SQLite across hibernation (`racer_progress`), runs a 12-second grace alarm for remaining racers, and broadcasts **one canonical `race_results` table** so every player always sees identical ranks & times!
  - Works seamlessly across NATs/firewalls AND from the downloaded single-file `ShellshockGP.html`!
  - Includes **Public Room Browser**, 4-character room codes, 1-click **Invite Links (`?join=CODE`)**, shared host-synced AI racers, Predator Blast & item replication, and **automatic host migration**.
- **Leaderboards & Ghosts:**
  - Local leaderboards per track & CC class (`50cc / 100cc / 150cc / 200cc`), seeded Staff Ghosts, and Time Trial Ghost playback/recording.
- **AAA Visual Overhaul & GameStarterPack v2.0 Systems (`v2.3.0`):**
  - Selective HDR **UnrealBloomPass** + **Stage 8 Display Optics** (`DisplayOpticsShader` radial chromatic aberration & speed/boost vignette, `src/rendering/PostFX.ts`), bespoke lighting across all 8 tracks, and **2048×2048 player-following dynamic shadows**.
  - **Persistent Tire Skid-Marks** (`src/rendering/SkidMarkSystem.ts`) — color-coded pooled ring-buffer ribbons for drifts, off-road dirt/snow, boosts, and cyan anti-gravity trails.
  - **Dynamic Biome Weather & Wetness** (`src/rendering/WeatherSystem.ts`) — rain, storm (with seeded lightning flashes), snow, rising volcanic embers, petals, underwater bubbles, stardust, wet-road roughness sheen, and `?weather=` URL flag.
  - **Pre-Race Grid Sweep Camera & Smart Micro-Prompts** — dramatic countdown orbit sweep into chase view + contextual first-race tips (`Weather Effects` & `Racing Hints` toggles in Settings).
  - Sculpted 3D wheel arches, diffusers, flared quad chrome exhausts, glowing LED DRL/tail-light bars, cockpit dashboards, full inverted-fork **Superbike Moto-X**, and 360° expressive chibi world leaders.
  - **1024×1024 PBR biome road textures**, **1024×512 PMREM reflections**, 512×512 terrain grounding, celestial skies & drifting 3D clouds, truss gantries, painted starting grids, cheering grandstands with waving flags, and silky additive radial particles.
- **Open-Source Studio Music & Sidechain Audio (`v2.3.0`):**
  - Real kart racing music (**16 MP3 tracks**, including Final Lap fast variants) & **21 SFX clips** from **SuperTuxKart** (`public/audio/CREDITS.md`), streamed with CORS from Cloudflare Edge (keeping standalone `ShellshockGP.html` under 1 MB!).
  - **Sidechain music ducking** during explosions, lightning, goal horns, and hits; real looping engine (`playbackRate` pitch-mapped to speed/boost) & smooth drift tire skid audio, with automatic synth fallback if offline.
- **Architecture & Event Bus (`v2.3.0`):** Strict decoupling via typed `EventBus` (`src/game/EventBus.ts`) and architecture rulebook (`AGENTS.md`).

- **Dev & Diagnostic Tools (`F1–F10`):** `F1` Dev Sandbox (with **Predator** & **Weather** buttons) · `F2` Live Performance Profiler (sparkline, P50/P95/P99, calls/tris) · `F3` Detached Freecam (`WASD`/`Q`/`E`/`IJKL`) · `F8` Bug-Snap + 5s Flight Recorder · `F9` Clean Photo Mode (`Enter` saves PNG) · `F10` Sim Pause / Single-Tick Step (`.` steps) · `` ` `` Live Diagnostic Log Console.

---

## Controls

| Action | Single-Player / P1 | P2 (`2P Split`) | Gamepad (`Pad 0` / `Pad 1`) |
| :--- | :--- | :--- | :--- |
| Accelerate | `W` (or `↑` in 1P) | `↑` | `A` / `RT` |
| Brake / Reverse / Glider Float | `S` (or `↓` in 1P) | `↓` | `B` / `LT` |
| Steer Left / Right | `A` / `D` (or `←` / `→` in 1P) | `←` / `→` | Left Stick / D-Pad |
| Hop / Drift / Trick (or Predator Dive) | `Space` (`Shift` in 1P) | `Right Shift` / `Numpad 0` | `RB` |
| Use Item (Tap) / Rear-Guard Shield (Hold) | `E` (`Q` in Split; `X`/`K`/`Enter` in 1P) | `Enter` / `/` / `Right Ctrl` | `LB` / `X` / `Y` |
| Look Back (Reverse Throw) | `C` (`B` in 1P) | `.` | `Back` / `Select` |
| Toggle Rear-View Mirror | `M` | — | — |
| Pause | `Esc` / `P` | — | `Start` |

---

## Development

```bash
npm install
npm run dev              # Start local Vite dev server
npm run build            # Type-check & build web app into dist/
npm run build:standalone # Build single-file release/ShellshockGP.html
npm run deploy:cf        # Deploy Worker + Durable Objects + dist/ to Cloudflare
npm run server           # Optional zero-dependency global leaderboard server
```

Built for [tvvlrr-hue/MarioKartClone](https://github.com/tvvlrr-hue/MarioKartClone).
