# 《虫潮》主角 V2：海角巡守员

状态：历史候选稿。当前本地版本见 [主角 V3 评估](hero-v3-evaluation.md)。本页重建命令会覆盖 V3。

## 资产来源

- 角色概念：图像生成，`output/hero-v2/reference-hero-v2.png`。方向是写实比例、风暴青雨衣、旧铜装备与暖色肩灯；概念图不代表游戏内模型效果。
- 身体：`tencent/Hunyuan3D-2.1` 公共 Space 生成形体（30 步，八叉树 256，种子 4217）。Blender 减面到约 70,000 面并整理 UV，使用 `Upsampler/hunyuan3d-paint` 社区 Space（种子 4217）生成底色和粗糙度/金属度贴图。评估输入为 `output/hero-v2/hero-textured-70k.glb`。
- Blender 整理：进一步减面，制作风镜、护罩、肩灯护架与腕部发射器，添加两组步态形变。可编辑源为 `assets-src/blender/hero-v2.blend`。
- 发布前复核 [Hunyuan3D 2.1 社区许可](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/main/LICENSE)，包括地域限制和分发要求。两个公共 Space 只用于离线生成，游戏运行不调用它们。

## 技术检查

- `public/models/hero.glb`：52,304 三角面，4,381,348 字节，2K 底色及材质贴图。角色高度约 2.4 场景单位，运行时缩放仍为 0.58。
- `HeroBody` 提供 `HeroStrideA` 和 `HeroStrideB`；`Weapon` 从自身静止位产生后坐。保留底色及粗糙度原图，使用小幅程序法线作表面补充。
- 生成的人脸和发丝仍不够精细，护罩是候选造型，不是对脸部几何的修复。当前步态是形变过渡，不是正式骨骼动画。露面版需要单独修整头模，并制作蒙皮、步态和持械动作。

## 重建与预览

```sh
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_hero_v2.py
npm run build
npm test
```

`output/hero-v2/check.js` 检查 2K 贴图加载、移动步态、停步过渡、自动射击后坐、击倒两只工虫和横屏渲染。`game-hero-front.png`、`game-hero-back.png` 使用游戏渲染器的近景镜头；`game-landscape.png` 使用正常战斗镜头。
