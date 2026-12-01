# Implementation Report — APEX AUTO cinematic 3D repair workshop

Branch: `arena/919c3e64-client-5` (branched from `db556346` of `main`) — **not merged**.

---

## Stage 1 — Repository audit

| Check | Finding |
|---|---|
| Git history | One commit: `db55634 Initial commit` |
| Contents | `README.md` only ("client-5 / My client source code") — 33 bytes |
| Framework | None. No `package.json`, no framework, no bundler |
| Booking system / database / API | **None present** — nothing to preserve or migrate |
| Admin dashboard | **None present** |
| Cloudflare config | **None present** (no `wrangler.toml`, `_headers`, `_redirects`, `functions/`) |
| Build / deploy commands | None defined |
| TypeScript | Not configured → no type-check step exists |
| Tests | None → test harness created as part of this work |

Consequence: because the repo was empty, "preserve existing functionality" meant **not inventing a
fake backend**. The booking flow is implemented as a fully validated client-side flow with local
persistence and a phone/WhatsApp handoff, and the single function that would call a server
(`persistBooking`) is isolated and documented so a real API can be dropped in without touching the UI.

Technology decision: the project has **no React**, so React Three Fiber / drei / react-postprocessing
were deliberately **not** introduced (per the brief). Vanilla Three.js + its official addons give the
same rendering features at a fraction of the bundle size and with no framework runtime.

Techniques taken from the reference repositories (code written from scratch, no assets copied):

| Repository | Licence | What was taken |
|---|---|---|
| mrdoob/three.js | MIT | Renderer, PBR materials, PMREM IBL, shadow rig, the Verlet-cloth pattern (grid + constraints + pin release) |
| greensock/GSAP | Standard no-charge | Single scrubbed ScrollTrigger timeline as the only animation clock (no fighting loops) |
| darkroomengineering/lenis | MIT | Smooth scroll piped into `ScrollTrigger.update` via the GSAP ticker |
| shInNei/Cloth-Simulation, Eddiegah/PhysicsLab | — | Verlet integration, constraint relaxation iterations, collision push-out, solver-stability tuning |
| pmndrs/r3f, drei, react-postprocessing | MIT | Studied for API patterns only; three's own `EffectComposer`/`UnrealBloomPass` used instead |
| soorajstudio/3D-Car-Website, muhammadkaif654/fortuner-3d-website, Azman-Idrisi/bentley | — | Visual/interaction reference: low-angle reveal, orbit-to-wide finish, dark studio palette, spotlight drama |

---

## Stages 2–7 — What was built

### Stage 2 — Base scene (`src/scene.js`, `src/workshop.js`, `src/car.js`)
- `WebGLRenderer` with ACES Filmic tone mapping, PCF soft shadows (desktop) / basic shadows (mobile).
- `PMREMGenerator.fromScene(new RoomEnvironment(renderer))` → real image-based lighting with **zero downloads**.
- Glossy metallic floor, painted bay lines, back wall, columns, tool chest with brass accent, lift posts + beam.
- 3-lamp overhead spot rig: shadow-casting, penumbra, animated intensity with a subtle per-lamp flicker,
  visible housings and emissive lenses so the fixtures read as real objects.
- Cool blue rim light + warm fill + ambient, `FogExp2` for depth.
- Procedural sports car: clearcoat metallic paint, transmissive glass greenhouse, tyres + machined rims,
  spoiler, emissive headlamps with two real `SpotLight` beams, full-width taillight bar.

### Stage 3 — Cloth + smoke (`src/cloth.js`, `src/smoke.js`)
- **Cloth**: 25×17 Verlet grid (14×10 on mobile) draped over the body as an ellipsoid, structural
  constraints with cached rest lengths, gravity, time-varying wind, velocity damping, 3 relaxation
  iterations (2 on mobile), back-edge pinning that releases progressively with scroll, ellipsoid
  push-out + floor clamp, per-step `computeVertexNormals()` for correct shading.
- **Smoke**: one `THREE.Points` draw call, per-particle seed attribute (phase, speed, size, life offset),
  vertex-shader turbulence + drift + life-cycle fade, procedurally generated `DataTexture` sprite,
  `depthWrite:false` and capped opacity to limit transparent overdraw. Budget adjustable at runtime
  through `setCount()` using `setDrawRange` — no buffer rebuilds.

### Stage 4 — Scroll choreography (`src/main.js`, `src/cameraPath.js`)
- One GSAP timeline, `scrub: 0.6`, driving a shared state object: `spotBoost → reveal → headlights/smoke → camT`.
  Beats match the requested 0–20 / 20–45 / 45–60 / 60–80 / 80–100 % breakdown.
- Camera path is a **pure function** of scroll progress with 4 keyframes (low-angle silhouette → front
  three-quarter → side profile → wide workshop), Catmull-smoothed with `smoothstep`, interpolated FOV,
  plus clamped pointer parallax and drag-to-orbit yaw with an eased release.
- Lenis smooth scroll feeding `ScrollTrigger.update`; hero UI fades out on the hand-off.
- Rendering is cancelled when the hero leaves the viewport and when the tab is hidden.

### Stage 5 — Website (`index.html`, `src/style.css`)
Nav + mobile menu, hero with headline/sub/CTAs/stats/scroll hint/progress bar, workshop introduction,
five service cards, before/after compare slider (drag + keyboard + ARIA slider role), gallery,
equipment & technology, customer reviews, booking form, contact & directions (embedded map), footer.
Dark charcoal palette with brass accent, Archivo/Inter type scale, fluid `clamp()` sizing, responsive grids.

### Stage 6 — Business functionality (`src/booking.js`)
Pure `validateBooking()` (name, phone format incl. international, vehicle, service allow-list, date
format / not-in-past / closed-on-Sunday), per-field error classes + `aria-invalid`, focus to first
invalid field, `localStorage` persistence with reference ID, `aria-live` status region, WhatsApp
handoff link, service cards pre-select the matching service, date input min set to today.

### Stage 7 — Optimisation, fallbacks, tests
- 3D code-split behind a dynamic `import()`, started on `requestIdleCallback` → HTML/CSS/text paint first.
- Adaptive quality: rolling 60-frame average; if slow, step DPR down (2 → 1.5 → 1), reduce bloom,
  disable secondary shadow casters, drop solver iterations, shrink the particle budget.
- WebGL-unavailable, JS-disabled (`<noscript>`) and init-exception paths all land on a static poster
  fallback; a loader guard prevents a stuck spinner.
- `prefers-reduced-motion` fully honoured (see README).
- 40 headless tests; full GPU-resource and listener disposal.

---

## Files

```
index.html                 Page structure, all business sections, loader/fallback/noscript states
src/main.js                Entry: Lenis, GSAP timeline, lazy 3D bootstrap, nav, compare slider, cleanup
src/scene.js               Renderer, IBL, camera application, light animation, adaptive quality, dispose
src/workshop.js            Environment build (renderer-independent → unit-testable)
src/car.js                 Procedural PBR sports car + headlight beams
src/cloth.js               Verlet cloth simulation
src/smoke.js               GPU particle smoke + custom shaders
src/cameraPath.js          Pure cinematic camera path function
src/booking.js             Booking validation, persistence, handoff
src/style.css              Design system, layout, responsive rules, reduced-motion
tests/booking.test.mjs     8 tests — validation rules, service allow-list, closed days
tests/cloth.test.mjs       10 tests — stability, pins, collisions, tear tolerance, reveal, mobile profile
tests/scene.test.mjs       14 tests — car graph/materials/proportions, lighting rig, camera path
tests/scene-contract.test.mjs  8 tests — DOM/JS contract, sections, smoke buffers & shaders
docs/ASSET_MANIFEST.md     Asset list, formats, status, licences, GLB integration steps
docs/IMPLEMENTATION_REPORT.md  This file
public/_headers            Cloudflare caching + security headers (Workers-compatible)
public/assets/*.jpg        AI-generated placeholder photography (labelled as such in the UI)
vite.config.js             Dev/preview host config (0.0.0.0, allowedHosts for proxied previews)
wrangler.toml              Cloudflare Pages / Workers static-assets deploy config
```

## Dependencies added

| Package | Version | Licence | Why |
|---|---|---|---|
| three | 0.160.1 | MIT | Renderer, PBR, PMREM, post-processing addons |
| gsap | 3.15.1 | Standard no-charge (gsap.com/standard-license) | ScrollTrigger choreography |
| lenis | 1.3.30 | MIT | Smooth scroll |
| vite | 5.4.21 (dev) | MIT | Build/dev server, code splitting |
| jsdom | 31.0.1 (dev) | MIT | DOM integration tests that execute the real entry point |

No React, no R3F, no drei — intentionally, because the project is not a React app.

---

## Test results

```
npm test                                            → 63/63 passing
  tests/booking.test.mjs        8/8    validation rules, service allow-list, past dates, closed Sundays
  tests/cloth.test.mjs         10/10   solver stability, immovable pins, car/floor collision, tear limit, reveal
  tests/scene.test.mjs         14/14   car graph + PBR + proportions, lighting rig, camera path continuity
  tests/scene-contract.test.mjs 8/8    DOM↔JS contract, required sections, smoke buffers/shaders
  tests/ui.test.mjs            15/15   jsdom boot of index.html + real src/main.js (desktop, no WebGL)
  tests/ui-reduced-motion…      8/8    jsdom boot with prefers-reduced-motion + mobile viewport

npm run build  → ✓ 29 modules, no errors, no warnings
dist/index.html            13.55 kB │ gzip:   4.54 kB
dist/assets/index.css      11.37 kB │ gzip:   3.26 kB
dist/assets/index.js      147.02 kB │ gzip:  55.29 kB   ← UI, booking, GSAP, Lenis (first paint)
dist/assets/scene.js      496.59 kB │ gzip: 126.62 kB   ← lazy: Three.js + 3D hero

npm run preview → HTTP 200 for /, every JS/CSS chunk, all four images and _headers;
                  200 with a foreign proxied Host header (preview-host compatible)
```

The two jsdom suites execute the **real entry point** (`src/main.js`, loaded through a Node CSS-stub
hook), so they prove behaviour rather than markup: with WebGL absent the canvas is hidden, the static
poster fallback and booking link appear, and the loader is dismissed; the GSAP timeline really
registers scrubbed ScrollTriggers on `#heroSpacer`; an invalid booking is flagged per field with
`aria-invalid` and never persisted; a valid one returns a `BK-…` reference, writes to `localStorage`,
offers the WhatsApp handoff and resets the form; Sundays are refused; the compare slider responds to
arrow keys, reports `aria-valuenow` and clamps at 0/100; the mobile menu toggles and closes on
navigation; every anchor resolves; all images carry alt text and intrinsic dimensions.
Under `prefers-reduced-motion` Lenis is not instantiated (no `lenis` classes on `<html>`), anchors fall
back to native `scrollIntoView`, the scroll-locked timeline still exists, and booking still completes.

### Verified by automated test
- Build, bundle split, asset serving, proxied-host serving.
- Cloth: numeric stability over 180+ steps, pins immovable, no tunneling through car or floor,
  tear tolerance < 35 %, and `reveal=1` measurably drops the cloth onto the floor.
- Camera: never below the floor, never inside the body, continuous (< 0.2 units/frame), all 3 segments visited.
- Car: 4 wheels, 2 headlight beams, clearcoat paint, transmissive glass, ~5.3 m × ~2.0 m footprint, on the floor.
- Workshop: 3 shadow-casting spots (1024² desktop / 512² mobile), glossy receiving floor, ambient + 2 rim lights.
- Smoke: single draw call, 4-component seed attribute, draw-range budgeting, `depthWrite:false`, uniforms wired.
- Booking, WebGL fallback, reduced-motion and mobile paths (jsdom, real entry point).

### Not verifiable in this sandbox — please eyeball in the live preview
No browser or GPU exists here, so **actual rendered frames could not be captured**. Confirm in the
preview: visual look of the car silhouette, bloom level, smoke density, cloth drape over the body,
scroll feel, and Android touch behaviour. All of these are parameterised in one place
(`src/scene.js` state defaults, `src/cloth.js`, `src/smoke.js`) for quick tuning.

---

## Remaining limitations (honest list)

1. **The car and workshop are procedural placeholders**, not scanned/licensed assets. They are PBR-lit
   and proportionally correct (~5.3 m × 2.0 m) but will not match a real marque. Drop a GLB into
   `public/assets/car.glb` and follow `docs/ASSET_MANIFEST.md`; keep the `userData` contract
   (`headlightMat`, `beams`, `wheels`) so the scroll timeline still works.
2. **Cloth collision is an ellipsoid**, not per-triangle against the car mesh. Correct-looking drape and
   slide-off, but the fabric will not conform to panel gaps or the spoiler. A signed-distance or
   BVH collider is the upgrade path once a real GLB exists.
3. **Smoke is a particle system, not a fluid solve.** It drifts, turbulences and fades believably at a
   fraction of the cost; a true Navier–Stokes sim would not hold 60 fps on mid-range Android.
4. **No HDR file** is loaded — IBL comes from a generated `RoomEnvironment`. If you supply a studio HDR,
   swap it into `scene.environment` for more accurate reflections.
5. **Photography is AI-generated** and labelled as illustrative in the UI; the before/after panel is a
   graded copy of one image, not two photos of a real job.
6. **Booking is client-side only** (validation + `localStorage` + WhatsApp handoff). No server exists in
   this repo; `persistBooking()` is the single integration point for a real API, and no admin dashboard
   exists to read the queue yet.
7. **The embedded Google map** depends on the client's network; the frame has a fixed min-height so a
   blocked embed cannot shift layout.
8. Three.js is pinned to 0.160.x for addon compatibility; upgrading needs a re-check of the
   post-processing addons (`three/addons/*` paths).

## Cloudflare deployment

```bash
npm run build
npx wrangler deploy                 # Workers static assets (what Workers Builds runs)
```
Build command `npm run build`, deploy command `npx wrangler deploy`, output `dist`, Node pinned to 22
by `.nvmrc`. `_headers` caches hashed assets immutably and adds nosniff/referrer/permissions-policy.
SPA fallback is `not_found_handling = "single-page-application"` in `wrangler.toml` — a `_redirects`
rewrite is **not** used because Workers reject `/* → /index.html 200` as an infinite loop.
