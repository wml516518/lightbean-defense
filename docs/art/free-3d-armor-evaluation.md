# Free 3D Armor Beetle Evaluation

Status: local comparison only. The candidate is not approved for public release.

- Reference: generated `output/tripo-free/reference-armor-beetle-v2.png`.
- Geometry: [Hunyuan3D 2.1](https://huggingface.co/spaces/tencent/Hunyuan3D-2.1) public Space generated the 293,420-triangle source mesh from the reference.
- Surface: community [Hunyuan3D Paint](https://huggingface.co/spaces/Upsampler/hunyuan3d-paint) timed out and exhausted the anonymous GPU quota. The source mesh already had usable UVs, so Blender generated a seamless 512 px shell material: a purple/copper salt-weathered albedo, normal map, and packed roughness/metalness map. The four emissive eyes remain separate geometry.
- Motion: four shape keys (`StrideForward`, `StrideBack`, `LiftTripodA`, `LiftTripodB`) lift alternating tripods and sweep the legs forward/back. The runtime drives them from actual enemy travel, not an idle timer, so a stationary beetle settles back onto all six feet.
- Game file: `public/models/armor.glb`. The previous model is backed up at `output/tripo-free/armor-old-blender.glb`.

## Technical Fit

- 10,671 triangles, about 1.6 MB including the three packed 512 px maps. Blender bounds are about 2.057 m wide × 1.857 m deep × 1.000 m high, centered horizontally with the lowest point at ground level. The existing runtime multiplier is 0.72; collision rules are unchanged.
- `BugBody` carries the `armor shell` material with base-color, normal, and metallic-roughness textures. `LegL1`–`LegL3` and `LegR1`–`LegR3` preserve the runtime node names, while the fused mesh deforms through glTF morph targets.
- `npm test` passed all 82 tests and `npm run build` succeeded. A 1280×720 WebGL run loaded the textured model, confirmed both alternating tripods, and reported no page exceptions.

## Visual Review

`output/tripo-free/armor-game-previous-detail.png` and `output/tripo-free/armor-game-candidate-detail.png` compare the old and new surfaces. `output/tripo-free/armor-gait-close-comparison.png` shows the two alternating tripods in the actual gameplay renderer. The layered shell, mottled salt weathering, and articulated stride read at close range. At the full-island camera the enemy remains small, so the silhouette and motion matter more than the texture grain; judge this sample against a live encounter before applying the pipeline to the rest of the cast.

## Rights

The geometry comes from a Tencent Hunyuan model under the Hunyuan 3D Community License. Check the applicable distribution, territory, and notice terms before publishing; see `docs/art/free-3d-lighthouse-evaluation.md` for the shared license caveat. No paid Tripo credits were used.
