# 《虫潮》近景打磨：守望者与灯塔

## 角色

以下是上一版占位角色的记录；当前本地角色候选见 [主角 V2 评估](hero-v2-evaluation.md)。运行本页的 `--only hero` 命令会覆盖 V2。

- 保留青色雨衣、琥珀色信号灯和鱼叉发射器的识别色。增加织物和皮革表面、双片护目镜、腰包、护膝、绑带、铜扣和背灯护栏。
- 将腿部旋转烘进模型，保留髋关节枢轴；将武器网格移到握持位置。运行时步态和后坐力以各自的绑定姿态为基准，后坐只响应实际发射，不改变射击规则。
- `public/models/hero.glb`：6,836 三角面，416,208 B。Blender 源文件：`assets-src/blender/hero.blend`。

## 灯塔与守塔人小屋

- 保留已使用的 Hunyuan 灯塔几何、UV、底色及粗糙度/金属度贴图。跨平滑区重算法线，给塔墙添加浅浮雕法线，灯室用单独的玻璃发光贴图。把挡住门洞的路灯移至便道旁。
- 小屋使用可见折边的铜皮斜屋顶、带窗格和窗台的暖色窗户、木门板和铁件。
- `public/models/lighthouse.glb`：10,000 三角面，1,688,920 B。`public/models/keeper-cottage.glb`：8,560 三角面，603,892 B。
- 不额外细分塔体。贴近入口仍能看见源网格的边缘破碎，材质和法线不替代几何重建。

## 重建与检查

```sh
blender --background --python assets-src/blender/build_assets.py -- --only hero
blender --background --python assets-src/blender/build_assets.py -- --only keeper-cottage
python assets-src/blender/refinish_lighthouse.py output/tripo-free/lighthouse-game-jpeg.glb public/models/lighthouse.glb
npm run build
npm test
```

灯塔脚本需要 NumPy 和 Pillow，只接受原始贴图版作为输入。截图及浏览器检查脚本在 `output/hero-lighthouse/`，固定镜头用于前后对照；实战检查覆盖角色移动、复位、自动射击后坐和 844×390 横屏。
