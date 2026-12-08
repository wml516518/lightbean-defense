# 虫群美术统一 · 本地评估

状态：工蜂与疾行虫已接入本地《虫潮》3D，等待用户视觉验收。未提交或部署。

## 美术方向

沿用已确认的重甲甲虫作为同族母体，在 Blender 中改变几何比例、甲壳尖刺、颜色和步态。工蜂使用苔绿短圆甲壳、较低尖刺与浅绿复眼；疾行虫使用锈橙长甲壳、收窄腹部、浅铜色纵纹和琥珀复眼。重甲虫继续使用紫黑厚甲。

两只新模型是同一母体的衍生资产，没有额外调用 Tripo 或其他付费生成 API。几何源自之前用 Hunyuan3D 2.1 生成的样板；Blender 负责变形、UV、表面烘焙及步态。

## 制作与复现

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
  --python-exit-code 1 --python assets-src/blender/build_insect_family.py \
  -- output/tripo-free/armor-beetle-game.glb output/insect-family
```

- 重新展开 UV：源样板的甲壳 UV 大部分集中在同一点，导致之前的纹理无法实际覆盖甲壳。新模型使用 Smart UV 展开。
- 依据身体坐标、法线和确定性噪声生成表面颜色，并用 Cycles 的发光烘焙生成 512×512 颜色贴图。额外导出法线和粗糙度/金属度贴图，随 GLB 打包。
- 每只模型保持 10,671 个三角面，GLB 约 2.31 MB。工蜂运行时比例为 0.62，疾行虫为 0.58，碰撞半径与战斗数值沿用现有规则。
- 保留 `BugBody`、六个 `LegL/R` 节点和四个形变目标。六足根据实际位移分成两组交替抬起，停下后回落；疾行虫步长更短，因此同距离下步频更快。
- 原文件备份在 `output/insect-family/worker-previous.glb` 和 `swift-previous.glb`。

## 验证

- 完整自动测试共 86 项；覆盖资产面数、文件大小、贴图、UV 非退化、形变目标、不同虫类步频，以及 30/60/120 fps 下的步态一致性。
- 生产构建成功。本地预览提供的模型文件与 `public/models/` 一致。
- Playwright 验证三种模型的贴图加载与交替抬腿、键盘移动，以及击杀新工蜂和疾行虫；无页面异常及控制台警告。检查了 1280×720 和 844×390 画面。
- `output/insect-family/family-walk-cycle.gif` 为实际 WebGL 渲染的动作展示：预览阶段固定模型展示位置，由真实位移驱动步态，并临时添加类别标签。`family-game-wide.png` 使用正常战斗镜头。

## 局限与来源

这是对同一个甲虫母体的变形和材质统一，三种虫子的基本结构仍相近。表面细节来自本地程序烘焙，尚未达到原概念图中的写实雕刻及高精度 PBR 质感。全岛镜头下，主要依靠颜色、轮廓和移动节奏辨认。

母体涉及 Tencent Hunyuan 3D Community License，公开发行前仍需核对相应许可和声明要求，详见 `free-3d-lighthouse-evaluation.md`。
