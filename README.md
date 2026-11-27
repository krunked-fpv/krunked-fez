# krunked FEZ

A standalone 2.5D perspective-rotation pixel-art diorama puzzle-platformer built by **Krunked Foundry** in TypeScript, WebGL2 / Three.js, and Web Audio.

## Highlights

- **True 2.5D Perspective-Rotation Engine (60 Hz Deterministic):** Rotate 3D trixel islands across 4 orthographic viewpoints (`Front`, `Right`, `Back`, `Left`) with 0.45s spline transitions, orthographic depth-snapping bridges, behind-wall protagonist silhouette cutouts, and 75° first-person fisheye peek.
- **24 Interconnected Rooms Across 6 Biomes:** Village Island, Nature & Coastal Hub, Industrial Hub, Sewer & Lava Hub, Graveyard & Ancient Forest, and Ancient Zu & Memory Core — featuring **32 Golden Cubes**, **32 Anti-Cubes**, **4 Artifacts**, **3 Heart Cubes**, **4 Owls**, **5 Warp Gates**, **3D Rotating World Map**, and **32-Cube & 64-Cube Cosmic Endings**.
- **Living Pixel-Art Diorama Rendering (`30 | 60 | 120` FPS):** Nearest-neighbor crisp 16×16×16 trixel atlases, sunlit/shadow 4-face lighting, 5-phase Dawn/Day/Dusk/Night sky & lantern glow, drifting cloud shadows, animated waterfalls/caustics, ColorSwap visual modes (`VirtualBoy`, `Gameboy`, `CMYK`), and an adaptive multi-stem Web Audio polysynth.
- **Universal Controls:** Full Keyboard, Xbox/PlayStation/Switch/Tesla in-car Chromium Gamepad support (with automatic axis resting baseline calibration & haptics), and translucent glass Touch Controls that stay hidden on desktop and auto-appear strictly on touch input.
- **Clean-Room Dual-Mode Asset Architecture:** Plays out-of-the-box with 100% original procedural Krunked pixel art & synth audio, plus optional local/browser Custom Pack loading for owners of the retail Steam release.

## Quick Start

```bash
npm install
npm run play
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` / `npm run play` | Launch local Vite dev server (`http://127.0.0.1:5173`) |
| `npm run typecheck` | Strict TypeScript type checking |
| `npm run test` | Run Vitest unit test suite |
| `npm run verify:assets` | Gate A: Asset integrity, oracle parity, Taste Notes & IP firewall check |
| `npm run verify:sim` | Gate B: 20,000+ tick headless 24-room campaign soak & replay determinism check |
| `npm run verify` | Run all automated verification gates (`verify:assets` + `test` + `verify:sim`) |
| `npm run build` | Production static bundle into `dist/` |
| `npm run extract` | Optional local read-only extractor for legally owned Steam retail packs into gitignored `.fez-assets/` |
| `npm run oracle` | Optional local read-only retail constant oracle dump into gitignored `.fez-assets/oracle.json` |

## Default Controls

- **Move / Climb:** `WASD` or `Arrow Keys` / Left Stick / D-Pad
- **Rotate World:** `Q` / `E` or `LB`/`RB` / `LT`/`RT`
- **Jump / Swim / Jetpack:** `Space` / `Z` / `A` (Xbox)
- **Interact / Lift / Throw / Open:** `F` / `Enter` / `X` (Xbox)
- **3D World Map:** `Tab` / `M` / `Back`
- **First-Person Peek (NG+ / Debug):** `V` / `Alt` / `RS`
- **Pause / Options:** `Esc` / `Start`
- **Dev Playtest Drawer:** `F9`
