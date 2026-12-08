# 守望海角 · Cocos Creator 3D

《守望海角 · 虫潮》的 Cocos Creator 3D H5 垂直切片。三波防守、自动瞄准、三选一强化、虫王首领与胜负结算都在这条独立版本里。

## 本地运行

```bash
python3 -m http.server 8100 -d build/web-mobile
```

打开 `http://127.0.0.1:8100/`。手机优先横屏。

## 构建

使用 Cocos Creator 3.8.8：

```bash
'/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator' \
  --project "$PWD/cocos/bugtide" \
  --build 'platform=web-mobile;debug=false'
```

命令成功结束时退出码为 `36`，产物在 `cocos/bugtide/build/web-mobile/`。

## 发布

把 `build/web-mobile/` 同步到仓库的 `public/bugtide-cocos/`；Vite 会把它原样带进 `dist`，线上路径为 `/bugtide-cocos/`。GitHub Actions 不安装 Cocos，因此必须提交预构建产物。

```bash
rsync -a --delete cocos/bugtide/build/web-mobile/ public/bugtide-cocos/
```

## 结构

- `assets/scripts/Bootstrap.ts`：场景、战斗、波次、强化与镜头。
- `assets/resources/models/`：主角、敌虫与海岛地标模型。
- `assets/resources/textures/`：地形、树皮、树叶与海水细节。
- `build-templates/web-mobile/`：HUD 页面、样式与交互脚本。
- `tools/convert-for-cocos.py`：模型贴图转换辅助脚本。

玩法术语见 [GLOSSARY.md](./GLOSSARY.md)。
