# Bug Tide Blender Asset Pipeline

This page records the initial sample. For the production assets, current budgets
and selective rebuild commands, see [release polish](release-polish.md). Do not
run the full sample generator over the polished runtime exports.

The first Blender-authored sample replaces the hero, three bug archetypes, lighthouse,
keeper cottage, dock, relay station and scattered island boulders. Terrain and path
geometry remain procedural so gameplay height, spawning and navigation stay stable.

## Source and export

- Editable scenes: `assets-src/blender/*.blend`
- Generator: `assets-src/blender/build_assets.py`
- Runtime exports: `public/models/*.glb`
- Preview renderer: `assets-src/blender/render_previews.py`
- Model contact sheet: `output/blender/asset-sheet.png`

Rebuild everything with Blender 4.5:

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background \
  --python assets-src/blender/build_assets.py
```

The generator uses meters, Z-up in Blender, a ground origin at `z=0`, and model
fronts pointing toward Blender `-Y`. The glTF exporter converts this to Three.js
Y-up with model fronts toward `+Z`.

## Runtime contracts

- `hero.glb`: `HeroBody`, `LegL`, `LegR`, `Weapon`
- `worker.glb` / `swift.glb` / `armor.glb`: `BugBody`, `LegL1..3`, `LegR1..3`
- `lighthouse.glb`: single `Lighthouse` mesh, lantern center near local Y `7.0`
- `relay-station.glb`: single `RelayStation` mesh, no gameplay collider
- `keeper-cottage.glb`, `dock-terrace.glb`: static scene props
- `rocks.glb`: `RockBasaltA..D`, instanced/cloned by the island renderer

Every game instance falls back to its original procedural model if a GLB fails to
load. GLBs currently carry authored PBR materials and no external textures.

## Budgets

- Hero: under 5k triangles
- Bug archetypes: under 2k triangles each
- Landmark props: under 10k triangles each
- Runtime sample downloads: under 3 MB total
- Browser target: 60 fps at 1280x720 on the development machine

The asset tests in `castle/bugtide-3d/tests/assets.test.js` enforce the node contract
and the per-asset triangle ceiling.
