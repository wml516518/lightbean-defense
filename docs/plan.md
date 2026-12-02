# 光豆防线 Implementation Plan

**Goal:** 可直接运行和静态部署的 3D 小岛塔防网页。
**Architecture:** rules.js 负责纯战斗规则，models.js 负责模型工厂，world.js 负责场景、天气与镜头，game.js 负责模拟和特效，main.js 负责 DOM 与输入。
**Tech Stack:** Three.js、Vite、Node 内建 test、Playwright 浏览器验证。
**Spec:** design.md

## Global Constraints

- 原虫潮项目保持独立；所有新增内容在 lightbean-defense。
- 不创建提交、不推送、不部署远端。
- 默认 45°全景，允许缩放旋转、天气切换。
- 所有模型程序生成，无需等待外部美术。

## Execution

1. 规则验证：先写余额/重复位置/升级/波次/范围伤害测试，运行确认缺少实现失败；实现 rules.js，再运行确认通过。
2. 视觉场景：models.js 生成圆润植物、甲虫和岛屿物件；world.js 配置透视、阴影、海面、轨道相机、天气和拾取。
3. 可玩循环：game.js 按路径推进敌人，寻找目标、发射弹丸、结算伤害与奖励、管理六波胜负，渲染轨迹与爆炸。
4. 操作界面：main.js 绑定建造卡、选中面板、开始/暂停/倍速/天气/音效/观察/全景；style.css 实现桌面与手机布局。
5. 验证交付：运行规则测试和构建；实际浏览器检查初始画面、天气、缩放、建造、升级、战斗、暂停、重开、手机视口和控制台，截图存入 artifacts，写运行与静态部署说明。
