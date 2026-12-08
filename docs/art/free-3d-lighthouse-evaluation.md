# Free 3D Lighthouse Evaluation

Status: local evaluation only. The generated lighthouse is not deployed.

## Question

Can a zero-cost image-to-3D workflow produce a believable `bugtide-3d` landmark,
or should the project pay for Tripo generation?

## Pipeline

1. Concept reference: isolated lighthouse art generated for this evaluation.
2. Shape: `tencent/Hunyuan3D-2.1` public Hugging Face Space, 30 steps, octree
   resolution 256, seed 42. The raw mesh has 298,064 triangles.
3. Texture preparation: Blender decimation to 80,000 triangles, automatic UV
   unwrap, 9 m height.
4. Texture: `Upsampler/hunyuan3d-paint` community Hugging Face Space, seed 42.
5. Game preparation: Blender decimation to 10,000 triangles, 1K color and data
   textures, JPEG 88 export.

## Files

- `output/tripo-free/reference-lighthouse-clean.png`
- `output/tripo-free/lighthouse-shape-raw.glb`
- `output/tripo-free/lighthouse-shape-80k-uv.glb`
- `output/tripo-free/lighthouse-textured-80k.glb`
- `output/tripo-free/lighthouse-game-jpeg.glb`
- `public/models/lighthouse.glb`
- `output/tripo-free/lighthouse-closeup-comparison.png`
- `output/tripo-free/bugtide-tripo-lighthouse-1280x720-v2.png`

The previous Blender-authored lighthouse is retained at
`output/tripo-free/lighthouse-old-blender.glb`.

## Result

- Runtime node: `Lighthouse`
- Triangles: 10,000
- Height: about 9.03 m
- GLB size: 1.3 MB
- Full tests: 80/80 pass
- Production build: pass

At the normal landscape camera, the new tower reads as weathered masonry instead
of a clean low-poly prop. Texture stretching and some railing artifacts remain,
so this proves the direction but is not an automatic replacement for every asset.

## Rights and production caveat

The underlying shape and texture models use the Tencent Hunyuan 3D community
license. Its terms exclude the EU, UK and South Korea, require a separate license
above one million monthly active users, and include notice requirements. The
output ownership and distribution terms must be reviewed again before a public
release. The community texture Space is suitable for this one-off evaluation,
not as a production dependency.
