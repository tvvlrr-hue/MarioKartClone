# SHELLSHOCK GP

**A polished 3D arcade combat kart racer & soccar arena built with TypeScript, Three.js, Web Audio synthesis, and zero-config WebRTC online multiplayer.**

## Play Instantly

- **Play Online (GitHub Pages):** Enable Pages in repository settings (Settings → Pages → Source: GitHub Actions) to play directly at `https://tvvlrr-hue.github.io/MarioKartClone/`
- **1-Click Download (Single File!):** Download [`release/ShellshockGP.html`](release/ShellshockGP.html) and open it directly in any modern browser (Chrome, Edge, Firefox, Safari) — no install required!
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
- **Online Multiplayer, Leaderboards & Ghosts:**
  - Zero-setup **PeerJS WebRTC** room codes for up to 8 friends.
  - Local leaderboards per track & CC class (`50cc / 100cc / 150cc / 200cc`), seeded Staff Ghosts, and Time Trial Ghost playback/recording.
- **Procedural PBR Materials & Real-Time Reflections:**
  - Metallic clearcoat car paint (`MeshPhysicalMaterial`) with crisp 3D racing stripes, `PMREMGenerator` environment reflections, multi-spoke rims + red brake calipers, tire treads, fabric micro-bump suits, and biome-specific road bump/roughness maps.
- **Dev & Diagnostic Tools:** `F1` Dev Sandbox (with instant **Predator** launch button) · `F8` Bug-Snap + 5s Flight Recorder · `F9` / `` ` `` Live Diagnostic Log Console.
- **Synthesized Music & SFX:** Zero-asset Web Audio engine with unique music for the Main Menu, all 8 tracks (with **Final Lap speed-up!**), Hyper Star theme, **Turbo Strike stadium anthem**, Victory fanfare, engine synth, and combat SFX.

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
npm run server           # Optional zero-dependency global leaderboard server
```

Built for [tvvlrr-hue/MarioKartClone](https://github.com/tvvlrr-hue/MarioKartClone).
