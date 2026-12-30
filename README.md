# SHELLSHOCK GP

**A polished 3D arcade kart racer built with TypeScript, Three.js, Web Audio synthesis, and zero-config WebRTC online multiplayer.**

## Play Instantly

- **Play Online (GitHub Pages):** Enable Pages in repository settings (Settings → Pages → Source: GitHub Actions) to play directly at `https://tvvlrr-hue.github.io/MarioKartClone/`
- **1-Click Download (Single File!):** Download [`release/ShellshockGP.html`](release/ShellshockGP.html) and open it directly in any modern browser (Chrome, Edge, Firefox, Safari) — no install required!
- **Windows Quick Launch:** Double-click [`PLAY.bat`](PLAY.bat).

---

## Features

- **10 Unique Drivers × 3 Unique Skins Each (30 Looks!):**
  - *Blaze*, *Pip*, *Crag*, *Vex*, *Lumi*, *Bramble*, *Zara*, *Gears*, *Shade*, *Tide*
  - Each driver has a distinct 3D silhouette (ears, horns, visor, halo, crown, dorsal fin, hood, goggles) and **3 selectable skins**.
- **10 Unique Karts:** Standard GP, Mach Wedge, Bumble Buggy, Iron Bruiser, Cyber Viper, Dune Hopper, Royal Carriage, Turbo Bike, Cloud Cruiser, Apex Prototype.
- **10 Unique Wheels:** Standard Slicks, Roller Minis, Monster Treads, Cyber Discs, Gold Alloys, Cushion Softs, Slick Pro, Crimson Spikes, Retro Whitewalls, Woodland Spokes.
- **10 Unique Gliders:** Super Wing, Para-Canopy, Cloud Kite, Jet Delta, Butterfly Bloom, Royal Parasol, Bat Shroud, Paper Dart, Solar Sail, Holo-Prism — with live **Preview Glider** mode in the 3D Garage!
- **4 Handcrafted 3D Grand Prix Tracks:**
  - *Sunburst Circuit* (Easy) — emerald valley, curbs, trees, glider canyon jump
  - *Neon Skyline* (Medium) — midnight cyber overpass, glowing rails, dual jumps
  - *Magma Caldera* (Hard) — volcanic fortress above lava with open cliff bridges
  - *Starlight Rainbow* (Expert) — cosmic undulating highway with banked turns & starfield
- **10 Working Powerups:** Turbo Mushroom, Triple Mushrooms, Green Shell, Homing Red Shell, Banana Peel, Blue Spiny Crown Shell, Hyper Star (with invincibility music!), Thunderbolt, Bloop Ink, and Blast Bob-omb.
- **Arcade Kart Physics:** Rocket Start, Hop & 3-Tier Drift Mini-Turbos (Blue → Orange → Purple), Ramp Trick Boosts, Gliding, Coins (+top speed), Off-road traction, Weight bumps, Void drone rescue.
- **Online Multiplayer:** Zero-setup **PeerJS WebRTC** rooms — click **Host Room** to generate a 4-character code and share it with up to 7 friends!
- **Leaderboards & Ghost Replays:** Best times per map & CC class (`50cc / 100cc / 150cc / 200cc`), seeded Staff Ghost records, and Time Trial Ghost playback/recording.
- **Synthesized Music & SFX:** Zero-asset Web Audio engine with unique music for the Main Menu, all 4 tracks (with **Final Lap speed-up!**), Hyper Star theme, Victory fanfare, continuous engine synth, and arcade SFX.
- **Settings & Full Controls:** Volume sliders, Mute toggle, Graphics Quality, Shadows, Particles, Dynamic Camera, Minimap/Speedometer toggles, customizable keybinds, and automatic **Gamepad** support.

---

## Controls

| Action | Keyboard | Alternate | Gamepad |
| :--- | :--- | :--- | :--- |
| Accelerate | `W` | `↑` | `A` / `RT` |
| Brake / Reverse | `S` | `↓` | `B` / `LT` |
| Steer Left / Right | `A` / `D` | `←` / `→` | Left Stick / D-Pad |
| Hop / Drift / Trick | `Space` | `Shift` | `RB` |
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
