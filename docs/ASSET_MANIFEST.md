# Asset Manifest — APEX AUTO Workshop

Rule followed throughout: **nothing external is required to run**. Every 3D element is procedural or
generated at runtime, and every photograph is an AI-generated placeholder that is labelled as such in
the UI. Replace items below when licensed/real assets are supplied.

## 3D assets

| Asset | Format | Status | Source / Licence | Integration point |
|---|---|---|---|---|
| Hero car | GLB (Draco or Meshopt, ≤ 8 MB, 2K textures) | ⬜ **Placeholder** — procedural PBR geometry (`src/car.js`) | To be supplied (licence must be documented here) | Keep the `userData` contract: `headlightMat`, `beams`, `wheels`, `tailMat` |
| Workshop environment | GLB | ⬜ **Placeholder** — floor, wall, columns, tool chest (`src/workshop.js`) | To be supplied | `buildWorkshop()` returns a `Group`; replace its children, keep `userData.spots` / `fixtures` |
| Hydraulic lift | GLB | ⬜ **Placeholder** — two posts + beam | To be supplied | `userData.liftPosts` |
| Engine components | GLB | ⬜ Not modelled | To be supplied | Services section visuals |
| Tools | GLB | ⬜ **Placeholder** — tool chest box with brass stripe | To be supplied | `src/workshop.js` |
| Fabric / cover mesh | Procedural plane grid | ✅ **Real** — Verlet cloth simulation | Original code (this repo) | `src/cloth.js` — no file needed |
| HDR environment map | `.hdr` / `.exr` | ✅ **Generated at runtime** — `PMREMGenerator` + `RoomEnvironment` | three.js (MIT) | `scene.environment`; swap in an HDR here for more accurate reflections |
| Smoke sprite | PNG | ✅ **Generated at runtime** — 64×64 radial `DataTexture` | Original code | `src/smoke.js` → `smokeTexture()` |
| Smoke simulation | GPU point sprites + custom GLSL | ✅ **Real** — not a fluid solve (see limitations) | Original code | `src/smoke.js` |

## Image assets (AI-generated placeholders)

| File | Size | Used for | Replace with |
|---|---|---|---|
| `public/assets/workshop-hero.jpg` | 1376×768, 145 KB | WebGL-disabled / no-JS poster, introduction panel | Real workshop photograph |
| `public/assets/engine-bay.jpg` | 1408×768, 175 KB | Gallery — engine rebuild | Real job photo |
| `public/assets/brake-detail.jpg` | 1408×768, 155 KB | Gallery + before/after slider (the "before" panel is a CSS-graded copy — **illustrative, not a real pair**) | Two matched photos of one job |
| `public/assets/lift-bay.jpg` | 1408×768, 170 KB | Gallery + equipment section | Real alignment-bay photo |

All four are AI-generated, 16:9-ish, ~150–180 KB, and carry intrinsic dimensions in markup to prevent layout shift.

## How to drop in the real car GLB

1. Optimise first (glTF-Transform): `gltf-transform optimize in.glb car.glb --compress draco --texture-compress webp --texture-size 2048`.
2. Save to `public/assets/car.glb`.
3. In `src/car.js`, load with `GLTFLoader` + `DRACOLoader` (or `MeshoptDecoder`) and expose the same
   `userData` keys so the scroll timeline, headlight activation and cloth collision keep working.
4. Re-tune the cloth ellipsoid (`this.center` / `this.radii`) to the new body volume, or upgrade to a
   BVH/SDF collider for panel-accurate draping.
5. Record the model's author and licence in the table above before shipping.

## Reference repositories studied (techniques only — no code or assets copied)

| Repository | Licence | Used for |
|---|---|---|
| mrdoob/three.js | MIT | Core renderer, PBR/PMREM, shadow rig, Verlet cloth pattern |
| pmndrs/react-three-fiber | MIT | Studied; **not adopted** (project has no React) |
| pmndrs/drei | MIT | Studied; three's own addons used instead |
| pmndrs/react-postprocessing | MIT | Studied; `EffectComposer` + `UnrealBloomPass` used directly |
| greensock/GSAP | Standard no-charge | ScrollTrigger scrubbed timeline |
| darkroomengineering/lenis | MIT | Smooth scroll |
| shInNei/Cloth-Simulation | — | Verlet/constraint relaxation reference |
| Eddiegah/PhysicsLab | — | Solver stability & collision push-out reference |
| soorajstudio/3D-Car-Website · muhammadkaif654/fortuner-3d-website · Azman-Idrisi/bentley | — | Visual & camera-choreography reference only |

Licence note: GSAP is under its Standard "no charge" licence (<https://gsap.com/standard-license>) —
free for commercial use, but confirm it against your own distribution model. Everything else here is MIT
or original code written for this repository.
