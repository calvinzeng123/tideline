# 海岛场景 PBR 材质包

七套地表扫描均提供 1024² 和 2048² 两档。每档包含 Base Color、OpenGL Normal 与 Roughness 三个独立通道。清单中的文件名与游戏使用的路径一致，完整组合可见同目录的 manifest.json。

| 环境 | 地表 | 原始扫描及作者 |
| --- | --- | --- |
| 雾松海岬 | 草地、岩石混合地面 | [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock)，Rob Tuytel |
| 雾松海岬 | 海蚀岩块 | [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry)，Dimitrios Savva、Rico Cilliers |
| 三岛共用 | 土径与防火隔离带碎石 | [Coast Land Rocks 01](https://polyhaven.com/a/coast_land_rocks_01)，Rob Tuytel、Rico Cilliers |
| 玄武断崖 | 砾石混合地面 | [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02)，Amal Kumar |
| 玄武断崖 | 暗色岩面与六角岩柱 | [Dark Rock 02](https://polyhaven.com/a/dark_rock_02)，Amal Kumar |
| 金沙环湾 | 滨海沙地 | [Coast Sand 04](https://polyhaven.com/a/coast_sand_04)，Rob Tuytel、Dario Barresi |
| 金沙环湾 | 裂隙砂岩 | [Sandstone Cracks](https://polyhaven.com/a/sandstone_cracks)，Rob Tuytel |

三种天空使用 CC0 的实拍 HDRI。雾松海岬的云层由 Kloofendal Overcast PureSky 与 Approaching Storm 混合，玄武断崖使用前者的冷灰色调映射，金沙环湾使用 Qwantani Dusk 1 PureSky。交付的天空为调色后的 LDR WebP 全景。原始 HDRI 可从各自页面获取。[Kloofendal Overcast PureSky](https://polyhaven.com/a/kloofendal_overcast_puresky) · [Approaching Storm](https://polyhaven.com/a/approaching_storm) · [Qwantani Dusk 1 PureSky](https://polyhaven.com/a/qwantani_dusk_1_puresky)

底色贴图采用 sRGB，法线与粗糙度使用线性数据。法线 Y 轴为正。Three.js 中地表使用重复采样，源图压缩为 WebP。岛屿高程、路网、六角岩柱和瞭望哨由代码生成。

所有摄影素材均采用 CC0 1.0，可免费用于游戏、商业项目、修改与分发。附带的楼面、屋面、树叶与木板标有各自的来源。[Poly Haven 资产授权](https://polyhaven.com/license) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
