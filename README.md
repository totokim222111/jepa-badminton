# AeroStrike 2.5 — AI Remix (EN + WebXR VR + Cyber Court)

Modified remix of [yangwei251003/aerostrike-v2](https://github.com/yangwei251003/aerostrike-v2) (MIT License + CC0 1.0 assets), demonstrating modular AI-assisted game extension with live runtime toggles.

- **Live Demo (Cloudflare Pages)**: https://aerostrike-remix.pages.dev
- **YouTube Walkthrough**: https://www.youtube.com/watch?v=alMAY3hdTnI
- **Upstream Source (MIT)**: https://github.com/yangwei251003/aerostrike-v2

## Included Mods (All Toggleable Live in Top `AI REMIX` Toolbar)

1. **Mod #1 — Instant English Localization (`EN UI`)**
   - Non-invasive Chinese ↔ English live DOM/HUD translation layer (`src/remix-toolbar.html`). Zero changes to physics or game rules.
2. **Mod #2 — WebXR / Stereoscopic Dual-Eye VR (`VR Stereo`)**
   - Enables `renderer.xr.enabled = true`, Three.js `VRButton`, 1:1 SI-meter `xrRig`, right WebXR controller hook (`renderer.xr.getController(0)`), `renderer.setAnimationLoop(loop)`, and live side-by-side `THREE.StereoCamera` (64 mm IPD) preview in `src/view.js` and `src/main.js`.
3. **Mod #3 — Midnight Cyber-Court + Hyper Smash Trail (`Cyber Court`)**
   - Live procedural court mat theme toggle in `src/venue.js` (Classic Tournament Teal ↔ Midnight Cyber Indigo with neon cyan/magenta lines) paired with boosted additive shuttle trail in `src/view.js`.

## Quick Start

```bash
npm install
npm test        # Runs all 102 upstream physics, doubles & netcode unit tests
npm run build   # Outputs Cloudflare Pages-ready dist/ and local play.html
```

## License & Attribution

- Upstream game code & original synth tracks: **MIT License** (Copyright © 2026 yangwei251003, see `LICENSE`).
- 3D opponent base mesh: **CC0 1.0** (Blender Studio Human Base Meshes 1.4.1, see `src/rival/CREDITS.md`).
- Real court & racket sound recordings: **CC0 1.0** (see `src/audio/CREDITS.md`).
