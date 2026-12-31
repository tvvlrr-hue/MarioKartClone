# SHELLSHOCK GP

**A polished 3D arcade combat kart racer & soccar arena built with TypeScript, Three.js, Web Audio synthesis, and Cloudflare Workers + Durable Objects online multiplayer.**

## Play Instantly

- **Play Live Online (Cloudflare Edge):** [https://shellshock-gp.project-json.workers.dev](https://shellshock-gp.project-json.workers.dev)
- **GitHub Release Download (`v2.1.0`):** Download the single-file `ShellshockGP.html` from [Releases](https://github.com/tvvlrr-hue/MarioKartClone/releases/latest) or [`release/ShellshockGP.html`](release/ShellshockGP.html) — open it directly in any modern browser (Chrome, Edge, Firefox, Safari) with full online multiplayer and streaming studio audio built in!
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
- **11 Twisted Metal / MW2-Style Combat Powerups:**
  - *Nitro Overdrive*, *Triple Nitro*, *Dumb-Fire Rocket*, *Homing Missile*, *Proximity Mine*, *Orbital Strike Missile*, **Predator Missile**, *Juggernaut Overdrive*, *EMP Storm*, *Oil Slick Blind*, and long-throw *Frag Grenade*.
  - **Controllable Predator Missile:** Switch to an overhead thermal drone camera with red diamond target lock boxes and `SPACE`/`W` afterburner dive while your car automatically drives itself on autopilot!
- **Arcade Kart Physics & Forward-Oriented Track Signage:**
  - Rocket Start, Hop & 3-Tier Drift Mini-Turbos (Blue → Orange → Purple), Ramp Trick Boosts, Gliding, Slipstreaming, Coins (+top speed), Off-road traction, Weight bumps, Void drone rescue, forward-scrolling boost pads & glider ramps, left/right turn chevron boards, and packed cheering grandstands.
- **⚽ TURBO STRIKE (Rocket League-Style Soccar Arena):**
  - Play **1v1 Duel**, **2v2 Doubles**, **3v3 Chaos**, or **Free Play Training** with your custom Garage ride!
  - Full stadium with mowed striped turf, translucent hex-glass dome & ceiling, recessed Blue/Orange goals, floodlight towers, boost orbs/pads, Jump/Double-Jump/Dodge-Flips, Rocket Boost & Aerial Flight, Ball Cam (`C` / `Tab`), Golden Goal Overtime, and smart AI.
- **Online Multiplayer (Cloudflare Workers + Durable Objects):**
  - Powered by **Cloudflare Edge WebSockets** (`worker/index.js` — `RoomDirectoryDO` + `RaceRoomDO` with SQLite storage & WebSocket Hibernation) at `https://shellshock-gp.project-json.workers.dev`.
  - **Server-Authoritative Standings (`v2.1.0`):** `RaceRoomDO` assigns monotonic server finish times, tracks host-reported AI finishes, persists racer progress to SQLite across hibernation (`racer_progress`), runs a 12-second grace alarm for remaining racers, and broadcasts **one canonical `race_results` table** so every player always sees identical ranks & times!
  - Works seamlessly across NATs/firewalls AND from the downloaded single-file `ShellshockGP.html`!
  - Includes **Public Room Browser**, 4-character room codes, 1-click **Invite Links (`?join=CODE`)**, shared host-synced AI racers, Predator Blast & item replication, and **automatic host migration**.
- **Leaderboards & Ghosts:**
  - Local leaderboards per track & CC class (`50cc / 100cc / 150cc / 200cc`), seeded Staff Ghosts, and Time Trial Ghost playback/recording.
- **AAA Visual Overhaul (`v2.1.0`):**
  - Selective HDR **UnrealBloomPass** (`src/rendering/PostFX.ts`), bespoke lighting across all 8 tracks, and **2048×2048 player-following dynamic shadows**.
  - Sculpted 3D wheel arches, diffusers, flared quad chrome exhausts, glowing LED DRL/tail-light bars, cockpit dashboards, full inverted-fork **Superbike Moto-X**, and 360° expressive chibi world leaders.
  - **1024×1024 PBR biome road textures**, **1024×512 PMREM reflections**, 512×512 terrain grounding, celestial skies & drifting 3D clouds, truss gantries, painted starting grids, cheering grandstands with waving flags, and silky additive radial particles.
- **Open-Source Studio Music & SFX (`v2.1.0`):**
  - Real kart racing music (**16 MP3 tracks**, including Final Lap fast variants) & **21 SFX clips** from **SuperTuxKart** (`public/audio/CREDITS.md`), streamed with CORS from Cloudflare Edge (keeping standalone `ShellshockGP.html` under 1 MB!).
  - Real looping engine (`playbackRate` pitch-mapped to speed/boost) & smooth drift tire skid audio, with automatic synth fallback if offline.

- **Dev & Diagnostic Tools:** `F1` Dev Sandbox (with instant **Predator** launch button) · `F8` Bug-Snap + 5s Flight Recorder · `F9` / `` ` `` Live Diagnostic Log Console.

---

## Controls

| Action | Keyboard | Alternate | Gamepad |
| :--- | :--- | :--- | :--- |
| Accelerate | `W` | `↑` | `A` / `RT` |
| Brake / Reverse | `S` | `↓` | `B` / `LT` |
| Steer Left / Right | `A` / `D` | `←` / `→` | Left Stick / D-Pad |
| Hop / Drift / Trick (or Predator Dive) | `Space` | `Shift` | `RB` |
| Use Item | `E` | `X` / `K` / `Enter` | `LB` / `X` / `Y` |
| Look Back (Reverse Throw) | `C` | `B` | `Back` / `Select` |
| Pause | `Esc` | `P` | `Start` |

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
