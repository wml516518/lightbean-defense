# 光屿游戏厅 · Ailoong Arcade

一个慢慢长大的单机游戏合集。当前驻岛作品是一座可自由观察的 3D 暮光小岛塔防：甲虫从紫色石环出发，沿火光照亮的湿石小径涌向海角城堡；种下光豆射手、烈焰花蕾和霜蓝铃兰，守住六波虫潮。

- 游戏大厅：<https://game.ailoong.net.cn/>
- 直接进入光豆防线：<https://game.ailoong.net.cn/game.html>

## 运行

```bash
npm install
npm run dev
```

打开终端显示的本地地址，默认大厅是 `http://localhost:5174/`，游戏是 `http://localhost:5174/game.html`。

```bash
npm test
npm run build
npm run preview
```

`npm run build` 会同时构建大厅和游戏两个入口，并生成 `dist/`。`vite.config.js` 使用相对资源路径，静态托管时不需要服务器 rewrite。

## 操作

- 点击植物卡，再点击岛上圆形石碑种植。
- 点击已有植物查看属性、升级或靠近观察。
- 拖动环绕，滚轮/双指缩放，右键平移；`F` 回到全景。
- 右侧叶片按钮依次观察枝叶、岩石、城堡、蘑菇和火焰；全景按钮返回小岛全貌。
- `1` `2` `3` 选择植物，空格开始或暂停。
- 顶部切换晴空、绵雨、风暴。天气只改变氛围，不改变战斗数值。

## 当前范围

- 一张弯曲路径的小岛地图，12 个布防位。
- 三种植物、三级强化、范围伤害与减速。
- 六波虫群，最后一波有巨型甲虫。
- 可缩放和环绕的透视镜头，程序化植物、虫子和岛屿场景。
- 暮色场景：暖橙火源与冷蓝月光、海角城堡与暖色窗光、湿润石板、萤火和薄雾。
- 紧凑的植物角色：基础比例为原来的 72%，曲面叶片、贴合叶面的分叉叶脉、茎节、内凹炮口和表皮微凹凸；升级保留基础比例，弹丸从随头部旋转与后坐的真实炮口发出。
- 自然蘑菇：三种菌盖颜色、起伏边缘、浅色斑纹、弯曲菌柄、菌环与向下延伸的立体菌褶；近景使用完整几何，远处自动切换简化的菌盖和菌柄，模型共享材质并限制每朵的可见网格数。
- 开放火盆：金属盆沿、炭木、三片交叉噪声火焰和循环火星，火舌与火星随天气风力偏移，低画质也保留火焰轮廓。
- 海角城堡：双圆塔、垛口、分层屋顶、旗帜、砖缝、拱形城门、门环和嵌入窗框；石径终点连接城门，周边树木让出建筑位置。
- 可近看的环境：树根、三级分枝、叶片贴图和风动画；岩石自然轮廓、裂缝法线、朝上表面的苔藓与雨后湿润反光。树和岩石均按镜头距离切换几何精度。
- 弹丸发光核心与拖尾、命中粒子、范围爆炸火球和冲击环。
- 三种动态天气、雨线、海浪、闪电和风声以外的合成音效。
- 桌面与手机布局；支持触控、键盘和后台自动暂停。

## 手机兼容与故障排查

游戏使用的 Three.js 版本需要 **WebGL 2**，只有 WebGL 1 的浏览器不能运行此版本。手机触控设备默认使用低负载渲染：降低像素密度和阴影分辨率，关闭 HDR 环境贴图与多级泛光后处理，保留三维场景、光源、弹道和战斗玩法。桌面默认保留完整效果；高画质上下文创建失败时会自动尝试低负载参数。缺少浮点渲染目标扩展时也使用低负载渲染。

- 手动低画质：<https://game.ailoong.net.cn/game.html?quality=low>
- 手动尝试完整效果：<https://game.ailoong.net.cn/game.html?quality=high>
- 微信或 QQ 内打开失败时，先通过右上角菜单在 Safari 或系统浏览器打开。仍失败时更新系统及浏览器，并关闭其他占用图形资源的页面后重试。
- 错误页提供低画质重试、返回大厅及可截图的诊断信息。`WEBGL2_UNAVAILABLE` 表示本次检测只有 WebGL 1 可用；`GRAPHICS_UNAVAILABLE` 表示无法创建任何 WebGL 上下文；`INIT_FAILED` 表示其他启动或渲染异常；`CONTEXT_LOST` 表示浏览器回收了图形上下文。诊断信息仅显示在本地页面，不会自动上传。

浏览器回归验证（本机需安装 Python Playwright 和 Chromium，先启动 `npm run dev`）：

```bash
python3 tests/browser-compatibility.py
LIGHTBEAN_BROWSER=webkit python3 tests/browser-compatibility.py
```

覆盖手机启动战斗、高画质创建失败后的重试、仅 WebGL 1、图形功能被禁用、其他启动异常、缺少浮点渲染扩展以及图形上下文丢失。模拟结果不能替代具体 iPhone / 微信版本的真机验证。

## 美术说明

角色、植物、城堡和环境几何使用 Three.js 程序化生成。植物和蘑菇位于 `src/botany.js`，城堡和火盆位于 `src/landmarks.js`，静态细节按材质合并，避免每条叶脉、每块拱石单独提交绘制。树木与岩石的近景细节位于 `src/nature.js`：同一棵树的三级精度来自同一份分枝骨架，远处保留树形并减少枝叶面数；岩石共享种子生成的几何和材质，使用三向投影减少纹理接缝。风动画与树叶阴影使用相同的变形，雨天逐步降低岩石、树皮粗糙度并加深表面颜色。

建模方法参考了 [Threejs Awesome Graphics Agent Skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills) 中的 procedural vegetation、procedural VFX 和 procedural architecture 指南：采用生长结构、材质分组和明确的特效层次。本项目没有安装第三方 skill 或执行其脚本；没有检索到专门制作豌豆射手的 skill。角色和建筑由本项目代码生成，火焰使用 WebGL 着色器，无需 Blender 或外部模型服务。

树皮和岩石使用 Poly Haven 的 CC0 材质，叶片纹理来自 EZ-Tree 1.1.0（MIT），来源与许可保存在 `public/ASSET-LICENSES.txt` 并随站点发布。七张 1K WebP 贴图共约 1.36 MiB，叶片使用无损编码；全部随网站托管，游戏运行不请求外部素材站点。此次采用项目内的树木生成器，没有引入 EZ-Tree 的完整运行时或升级 Three.js。近景树的三角形预算和可复现种子由 `tests/nature.test.js` 验证。

大厅入口为 `index.html` 和 `src/lobby.css`，不会加载 Three.js；游戏入口为 `game.html`。新增游戏时保留这个边界，大厅只负责导航和展示，不把所有游戏的运行时塞进首页。

## 静态部署

推送到 `main` 分支后，GitHub Actions 会自动运行测试、构建并发布到 GitHub Pages。项目使用相对路径，因此项目页和自定义域名根目录都可以直接运行。

自定义域名为 `game.ailoong.net.cn`，DNS CNAME 指向 `wml516518.github.io`，由 GitHub Pages 管理 HTTPS 证书。

也可以将 `dist/` 目录部署到 Vercel、Netlify 或任意静态托管服务。
