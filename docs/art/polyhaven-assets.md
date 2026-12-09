# 海岸写实资产来源

## 调研结论

Cocos Creator 官方没有一套可直接商用的 CC0 3D 模型库。Cocos Store 的免费
资源授权和格式并不统一，不适合在未逐项核对授权的情况下批量接入 H5 包。
因此本项目采用引擎无关的 glTF：在 Poly Haven 下载 CC0 扫描模型，经 Blender
减面和压缩贴图后，由 Cocos Creator 3.8 直接导入为 Prefab。这比依赖 Cocos
专用资产包更稳定，也方便以后迁移到其他引擎。

Poly Haven 授权说明：<https://polyhaven.com/license>

## 已接入资产

| 用途 | 文件 | 原始资产 | 作者 | 原始多边形 | 导出三角面 | 贴图 | 文件大小 |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| 主海岸树 | `cocos/bugtide/assets/resources/models/island_tree_dense/island_tree_dense.glb` | [Island Tree 01](https://polyhaven.com/a/island_tree_01) | Rico Cilliers, Rob Tuytel | 3,729,692 | 约 34,000 | 512 px | 4.9 MB |
| 风折海岸树 | `cocos/bugtide/assets/resources/models/island_tree_alt/island_tree_alt.glb` | [Island Tree 03](https://polyhaven.com/a/island_tree_03) | Rico Cilliers, Rob Tuytel | 4,760,490 | 约 24,000 | 512 px | 3.5 MB |
| 岛内苔岩 | `cocos/bugtide/assets/resources/models/rock_moss_set/rock_moss_set.glb` | [Rock Moss Set 02](https://polyhaven.com/a/rock_moss_set_02) | Kless Gyzen | 57,647 | 约 48,000 | 512 px | 1.6 MB |
| 远景海蚀柱 | `cocos/bugtide/assets/resources/models/boulder_coast/boulder_coast.glb` | [Boulder 01](https://polyhaven.com/a/boulder_01) | Rico Cilliers | 123,976 | 26,611 | 512 px | 3.0 MB |
| 海滩漂流木 | `cocos/bugtide/assets/resources/models/driftwood_log/driftwood_log.glb` | [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02) | Jenelle van Heerden, Rico Cilliers | 155,864 | 13,999 | 512 px | 749 KB |
| 林下蕨类 | `cocos/bugtide/assets/resources/models/coastal_fern/coastal_fern.glb` | [Fern 02](https://polyhaven.com/a/fern_02) | Rico Cilliers, Rob Tuytel | 6,232 | 4,997 | 512 px | 275 KB |

以上资产均为 CC0，可商用且不要求署名。项目仍在文档中保留来源和作者，便于
后续替换、质量追溯和发布审计。

## 地表扫描材质

草地、砂石和土路改成 Poly Haven 的 1K 扫描贴图，并同时保留法线贴图。它们
比原先 256–512 px 的程序材质在近景和斜视角下更清晰，配合 8× 各向异性过滤
减少地面拉伸。主角单独使用 2K 底色贴图，虫群保持 1K，避免移动端首包继续
膨胀。

| 用途 | 文件前缀 | 原始材质 | 作者 |
| --- | --- | --- | --- |
| 岛内草地与碎石 | `terrain-ground-*` | [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) | Amal Kumar |
| 沙滩 | `terrain-sand-*` | [Coast Sand 02](https://polyhaven.com/a/coast_sand_02) | Rob Tuytel |
| 中继站土路 | `terrain-path-*` | [Grass Path 2](https://polyhaven.com/a/grass_path_2) | Rob Tuytel |

## 本地处理

源 glTF 的数量级不适合手机 H5。统一使用项目脚本减面、限制贴图尺寸、禁用
金属度并把粗糙度固定为 0.88：

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b \
  --python cocos/bugtide/tools/prepare-polyhaven-asset.py -- \
  input.gltf output.glb 24000 512

uv run --with pillow python cocos/bugtide/tools/compress-glb-textures.py \
  output.glb output-opt.glb 512
```

第二步把不透明贴图压成 JPEG quality 90，只有真实存在透明像素时才保留 PNG。
法线贴图保持 512 px，并使用同一高质量 JPEG 设置，以控制手机下载体积；近景
岩石和枯木的凹凸轮廓仍能清楚辨认。

## 运行时加载

资产统一放在 `cocos/bugtide/assets/resources/models/`。`Bootstrap.ts` 使用
延迟加载，首屏只等待角色、虫子和灯塔，其余场景资产在开始界面出现后并行
加载。模型缺失时保留程序化草地、岩石和木桩，不会阻断游戏启动。
