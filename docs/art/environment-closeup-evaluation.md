# Coastal environment close-up pass

This pass keeps terrain heights, collision, landmarks, camera framing, and gameplay rules unchanged. It improves the materials and silhouettes the player sees around the central relay and dock.

## Runtime surface system

`castle/bugtide-3d/src/surface-maps.js` synthesizes four deterministic, tileable PBR surface sets at load time:

- stone: 512², cracked and pitted coastal masonry
- ground: 512², mossy soil, grit, and embedded pebbles
- wood: 256², weathered grain and splits
- dirt: 256², compacted trail gravel

Each set packages an sRGB base-color map, a linear tangent-space normal map derived from the same height field, and a linear roughness map. Texture synthesis is seeded and covered by `surface-maps.test.js`; no downloaded textures or external services are involved.

The existing rock, dock, cottage, and relay-station GLBs keep their geometry and pivot contracts. Their nondestructive material clones receive stone or timber detail; shared textures avoid uploading separate copies for the three relay stations. The lighthouse asset already has its own texture set and is left alone.

## Silhouette work

- Terrace walls use a beveled instanced block geometry with a thinner, darker coping course. No collision shape depends on the old box silhouette.
- Path ribbons now carry UVs and dirt relief instead of a flat color.
- Grass is seven merged tapered blades per clump instead of a single cone.
- Shrubs are five merged low-poly lobes instead of one flattened sphere.
- Coastal boulders use one subdivision level more detail while retaining flat-shaded facets and the same instanced draw.

## Verification

- 94 automated tests pass across the lobby and castle workspaces.
- Production build passes; the existing chunk-size advisory is unrelated to these procedural textures.
- Desktop Chromium, 1280 × 720: wall, dock, coastline, and ground captures complete with no console errors or warnings.
- Desktop Chromium, 844 × 390: landscape framing still contains the full battle area.
- Playwright confirms keyboard movement, animated insect gait, shooting, and two kills with the new environment loaded.

Same-camera before/after evidence: `output/environment-closeup/environment-comparison.jpg`.
