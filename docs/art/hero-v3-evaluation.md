# 《虫潮》主角 V3：露脸版

本地候选稿。头部形体以已确认的概念图 `output/hero-v3/reference-head.png` 为输入，由 Hunyuan3D 2.1 生成；Blender 读取减面后的 `head-uv.glb`，将 `reference-head-white.png` 重投影到头部 UV。身体沿用 V2 的生成资产；发布前仍须复核 V2 记录中的生成和分发条款。

按头部几何重新校准眼、鼻、嘴的贴图高度，消除贴图与模型五官错位造成的重影。下巴仅做局部后收，保持正面宽度、嘴唇几何和角色比例。纯侧面后脑仍有原始网格接缝，暂未重拓扑。步态仍使用形变，不是骨骼绑定。

`public/models/hero.glb` 共 58,354 三角面，5,162,924 字节，头部底色为 2K。可编辑场景为 `assets-src/blender/hero-v3.blend`。`output/hero-v3/chin-before-profile.png` 与 `output/hero-v3/chin-after-profile.png` 使用相同的正交镜头。

```sh
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_hero_v3.py
npm run build
npm test
```
