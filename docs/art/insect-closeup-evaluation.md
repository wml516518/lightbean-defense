# Insect close-up material pass

Worker, swift, and armor keep the previous mesh silhouettes, world scales, six leg markers, and four gait morphs. Blender 4.5 unwraps the existing meshes again and reserves a separate region of each atlas for the existing eye lenses. This replaces the collapsed shell UVs in the original armor asset.

## Source and bake

The Hunyuan mesh and previous Blender edits remain the source; the new finish is authored locally. Curvature masks and object-space texture fields place lighter chips on raised areas, salt deposits across exposed surfaces, and grooves and pits in the chitin. Short-range ray-traced occlusion is baked separately from base color and packed into the roughness atlas. Normal relief comes from the procedural surface, not from reconstructed geometry or a high-poly projection. Eye facets share the atlas but use a smoother clearcoat and lower emission.

Regenerate from the previous **animated** models backed up in `output/insect-closeup/before/`. Review candidates before copying them to `public/models/`:

```sh
Blender -b --factory-startup --python-exit-code 1 \
  --python assets-src/blender/refinish_insects.py \
  -- output/insect-closeup/before output/insect-closeup/after
```

## Local verification

- Every model remains at 10,671 triangles with three 1K textures and a GLB below 3 MiB. The three loads total 8.40 MB versus 6.31 MB before; GPU texture memory increases even though geometry counts do not.
- All 89 automated tests pass, including material packaging, UV coverage, geometry and existing movement tests. Production build passes.
- Playwright confirmed all four texture usages on the real Three.js models, plus gait, keyboard movement, two kills, and an 844 × 390 landscape render in desktop Chromium. This is not a benchmark on a physical phone.
- Same-camera game captures are in `output/insect-closeup/`. Close-ups are staged for inspection, not a change to the gameplay camera. Terrain, lighting, and hero are unchanged.
