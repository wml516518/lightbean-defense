# 礁石与船只重建

状态：本地预览，待用户检查游戏内效果；本轮没有发布到线上。

沿用风暴海岸的灰蓝石材、象牙白船舱和橙色救援标识。岩石采用六种独立轮廓，分为四种块状玄武岩与两种海蚀柱，断层、斜切面和苔藓色彩通过模型几何及顶点色表达，表面复用游戏内的岩石法线与粗糙度纹理。替换岸边 140 块礁石和内陆 60 块散石，沿用已有位置、尺寸与批量实例渲染；碎小卵石和平台砌石仍保留原来的地形细节。

海上船第二版重建为旧白漆救援巡逻艇：45 段船体纵向断面、圆弧舭部、抬高船艏、倾斜并收窄的驾驶舱、独立窗框与雨刷、真实比例的细护栏、橡胶护舷、锚链与绞盘、雷达、探照灯、救生筏以及后甲板充气救援艇。船壳、象牙白船舱、橙色救援标识及防滑甲板分别使用本地生成的颜色、法线、粗糙度和金属度纹理；第二套不重叠 UV 存放 Blender 烘焙的接触遮蔽贴图。颜色贴图为 sRGB，法线与 ORM 为线性数据，不再使用运行时通用金属纹理覆盖船只的专用材质。

船只共 28,766 个三角面，GLB 为 3,851,096 字节，包含 14 张内嵌贴图；颜色与遮蔽图最高 1024，其他贴图 512，玻璃 256。该模型不添加碰撞体，沿用原始世界尺寸、位置和水线动画。以海平面附近为动画基准，保留上下浮动并加入轻微横摇。岸边残骸使用弯曲破损船板、外露肋骨、断桅与松散木条。

三个 GLB 均由本项目 Blender 脚本制作，没有使用新外部素材或生成服务。源文件与 GLB 同目录族一一对应；这些模型不增加碰撞、伤害或导航规则。

重建与检查：

```sh
blender -b --factory-startup --python-exit-code 1 --python assets-src/blender/build_coastal_props.py
blender -b --factory-startup --python-exit-code 1 --python assets-src/blender/build_rescue_cutter.py
blender -b --factory-startup --python-exit-code 1 --python assets-src/blender/render_previews.py -- rocks evacuation-vessel shipwreck
npm test
npm run build
```

GLB 合同测试约束模型节点、岩石尺寸、顶点颜色确实导出、UV、曲面船壳、面数与下载体积。浏览器检查脚本为 `output/special-insects/coastal-props-check.js`；检查实例数量、材质、备用模型隐藏与船只浮动，并输出战斗视角及三组近景截图。输出目录不加入 Git。

船只单独重建时只运行 `build_rescue_cutter.py`；前一条全套海岸命令会依次重建岩石、船只和沉船。船体及纹理均为本项目原创，未使用外部模型或新的生成服务。`rescue-cutter-textures/` 保留纹理源输出，`.blend` 和 GLB 都内嵌贴图。当前仍为用户视觉验收版本，不宣称已达到照片级写实效果。
