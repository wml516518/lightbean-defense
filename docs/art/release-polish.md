# 海角模型补齐与发布验证

本页记录海角近景美术更新。素材来源见 `public/models/ART-NOTES.txt`；随版本附带的 Hunyuan3D 2.1 社区许可第 5.c 条列有生成输出的地域限制。

本轮沿用已确认的海岛和露脸主角，补齐虫王、飞翼虫、掘地虫、疾冲虫、晶甲虫、幼虫和育巢虫。来源是现有 worker/swift/armor 模型，不额外调用生成 API。每种虫保留 `BugBody`、六个足部标记和四组步态形变，并加入独立物种细节。基础三种虫保留 1K 表面，新特殊虫使用 512 底色/法线与 256 材质图；每种小于 2 MiB、15,000 三角面。

虫王使用红铜甲壳和冠状背甲；育巢虫有扩大的腹部和卵囊；晶甲虫保留依照原战斗规则出现的护罩；飞翼虫有双翅节点和翅脉。各类碰撞和战斗数值不变。

| 新模型 | 三角面 | GLB 大小 |
| --- | ---: | ---: |
| 飞翼虫 | 12,135 | 1.54 MiB |
| 掘地虫 | 11,119 | 1.35 MiB |
| 疾冲虫 | 11,007 | 1.41 MiB |
| 晶甲虫 | 10,821 | 1.35 MiB |
| 幼虫 | 11,215 | 1.46 MiB |
| 育巢虫 | 12,303 | 1.48 MiB |
| 虫王 | 11,167 | 1.36 MiB |

中继站的实心灯罩改为开放灯笼框架，增加接收器仪表、螺钉和线缆；码头增加甲板钉头与下垂护绳。两者继续使用已有石材与木材细节系统。主角保留最近已确认的五官对齐和下巴后收版本。

重建命令：

```sh
blender -b --factory-startup --python-exit-code 1 --python assets-src/blender/build_special_insects.py
blender -b --factory-startup --python-exit-code 1 --python assets-src/blender/build_assets.py -- --only relay-station
blender -b --factory-startup --python-exit-code 1 --python assets-src/blender/build_assets.py -- --only dock-terrace
blender -b --factory-startup --python-exit-code 1 --python assets-src/blender/build_hero_v3.py
npm test
npm run build
```

运行时 GLB 带构建版本参数，避免发布后仍复用旧模型缓存。静态发行保留大厅、光豆防线、经典虫潮、清明与 MBTI 路径。发布工作流仍由 main 分支触发 GitHub Pages，构建前运行全套测试。

敌虫实例共享模型几何、独立保留可变材质。命中会短暂点亮甲壳；移除敌虫只释放该实例的材质，不释放仍供同类使用的缓存几何。

限制：特殊虫是同一甲虫家族的衍生形体；主角后脑的生成网格接缝仍可在极近的纯侧面看到。浏览器的模拟横屏检查不替代真实手机上的性能评估。资产来源与许可原文随站点放在 `public/models/`。

本地浏览器检查脚本及截图位于 `output/special-insects/`。检查范围：十种虫类的贴图与步态、飞翼和晶甲护罩、剧情三次修复至结算与重开、无尽模式升级与纪录保存，以及触屏横竖屏和摇杆输入。
