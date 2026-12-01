# Externally generated assets land here

Drop licensed/optimised files here and wire them up per `docs/ASSET_MANIFEST.md`:

- `car.glb`      — hero vehicle (Draco or Meshopt compressed, <= 8 MB, 2K textures)
- `workshop.glb` — environment set (walls, cabinets, tools)
- `lift.glb`     — hydraulic lift
- `engine.glb`   — engine components for the services section
- `*.hdr`        — environment maps (optional; a PMREM RoomEnvironment is generated at runtime today)
- `smoke_*.png`  — smoke sprites (optional; a DataTexture sprite is generated today)

Nothing in this folder is required for the site to run — the current build is fully procedural.
