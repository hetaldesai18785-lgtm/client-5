# APEX AUTO — Real-Time Cinematic 3D Automotive Repair Website

A car **mechanic / repair workshop** site with a genuine real-time WebGL hero: a procedurally built
sports car under an overhead spot rig, a **real Verlet cloth simulation** that is pulled off the body
as you scroll, **GPU particle smoke**, and a **scroll-scrubbed cinematic camera path**.

Built with vanilla **Three.js + GSAP ScrollTrigger + Lenis** — no React, no framework, no backend required.

## Quick start

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # production build → dist/
npm run preview   # serve the production build
npm test          # 63 headless tests — physics, scene graph, camera path, booking,
                  # plus jsdom boots of the real entry point (desktop and reduced-motion/mobile)
```

## What is in the hero

| Effect | Implementation | Real or placeholder? |
|---|---|---|
| Sports car | Procedural PBR geometry (clearcoat paint, transmissive glass, emissive lamps) | Placeholder model — swap for a licensed GLB |
| Workshop | Primitives: glossy floor, bay lines, wall, columns, tool chest, lift posts | Placeholder set |
| Reflections / IBL | `PMREMGenerator` + `RoomEnvironment`, generated at runtime | Real (no HDR download) |
| Cloth reveal | Verlet integration, structural constraints, wind, gravity, pin release, ellipsoid + floor collision | **Real physics** (`src/cloth.js`) |
| Smoke | GPU point sprites, custom vertex/fragment shaders, per-particle life & turbulence, `depthWrite:false` | **Real simulation** (`src/smoke.js`) |
| Camera | 4-keyframe path scrubbed by ScrollTrigger + pointer parallax + drag-to-orbit | Real (`src/cameraPath.js`) |
| Post | Subtle `UnrealBloomPass` (desktop only) | Real |

### Scroll choreography (one GSAP timeline, `scrub: 0.6`)

| Progress | Beat |
|---|---|
| 0–20 % | Dark workshop, car silhouette, overhead spots ramp up |
| 20–45 % | Wind builds, pins release row by row, cloth falls away from the body |
| 45–60 % | Headlight emissives + beams fire, smoke density rises |
| 60–80 % | Camera orbits the front, side profile, then pulls out to the wide workshop view |
| 80–100 % | Hero UI fades, content sections take over |

## Testing

`npm test` runs six suites with no browser required:

| Suite | Covers |
|---|---|
| `tests/booking.test.mjs` | Validation rules, service allow-list, past dates, closed Sundays |
| `tests/cloth.test.mjs` | Solver stability, immovable pins, car/floor collision, tear tolerance, reveal |
| `tests/scene.test.mjs` | Car scene graph + PBR + proportions, lighting rig, camera-path continuity |
| `tests/scene-contract.test.mjs` | DOM ↔ JS contract, required sections, smoke buffers and shaders |
| `tests/ui.test.mjs` | jsdom boot of `index.html` + the real `src/main.js`: WebGL fallback, booking end-to-end, slider, nav |
| `tests/ui-reduced-motion.test.mjs` | Same boot with `prefers-reduced-motion` + mobile viewport |

No browser or GPU exists in this sandbox, so **rendered frames have not been captured** — please eyeball
the live preview for look-and-feel (bloom level, smoke density, cloth drape, Android touch).

## Performance & accessibility

- 3D chunk is **lazy-loaded** via dynamic `import()` — first paint, booking and contact never wait on Three.js.
- **Adaptive pixel ratio**: frame times are sampled; slow devices step down DPR, drop extra shadow casters,
  cut solver iterations and shrink the particle budget.
- Mobile profile: 1024→512 shadow maps, no bloom, no MSAA, ~100 smoke particles, coarser cloth grid.
- `prefers-reduced-motion`: no Lenis, no idle drift, no cloth stepping (the cover cross-fades instead), no bloom.
- No WebGL / JS disabled → static poster fallback; **booking and contact work either way**.
- Rendering stops when the hero scrolls off screen and when the tab is hidden.
- Full `dispose()` of geometries, materials, textures, render targets and listeners.
- All images ship with intrinsic `width`/`height` or `aspect-ratio` → no layout shift.

## Sections

Workshop introduction · Engine repair · Brake repair · Suspension repair · Vehicle diagnostics ·
General maintenance · Before/after compare slider · Equipment & technology · Customer reviews ·
Appointment booking · Contact · Location & directions map.

## Booking

Validated client-side (`src/booking.js` — pure `validateBooking()`, unit tested), persisted to
`localStorage`, and handed off by phone / WhatsApp deep link. This repository shipped **empty**
(one initial commit containing only a README), so there was no existing API, database or admin
dashboard to integrate; connect a backend by replacing the body of `persistBooking()` with a `fetch()`.

## Assets

Everything 3D is procedural today — no external GLB/HDR is required. Drop licensed assets into
`public/assets/` and follow [`docs/ASSET_MANIFEST.md`](docs/ASSET_MANIFEST.md).
Photographs in the content sections are AI-generated placeholders and are labelled as such in the UI.

## Deploy (Cloudflare)

```bash
npm run build
npx wrangler pages deploy dist
```

Or connect the repo in the Cloudflare Pages dashboard with **Build command** `npm run build` and
**Build output directory** `dist` (Node 22 is pinned by `.nvmrc`).

`wrangler.toml` declares `pages_build_output_dir = "./dist"`, which is what marks this as a **Pages**
project. Do not add an `[assets]` block — that switches wrangler into Workers mode and the URL will
serve the default Worker `Hello World!` page instead of the site. Full walkthrough, including how to
verify a deployment really contains the build: [`docs/DEPLOY.md`](docs/DEPLOY.md).

`public/_headers` (immutable caching for hashed assets, nosniff, referrer/permissions policy) and
`public/_redirects` (SPA fallback) are copied into `dist/` by Vite and picked up automatically.

Full details, file list and known limitations: [`docs/IMPLEMENTATION_REPORT.md`](docs/IMPLEMENTATION_REPORT.md).
