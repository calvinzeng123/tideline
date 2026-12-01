# 海岛作业队员

角色来自 Grab3D 的 [Construction Worker](https://grab3d.com/models/characters/construction-worker/)，发布方以 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 提供模型、蒙皮和自带的走跑动画。其制作流程使用生成式基础网格与 Blender 整理。

游戏内使用自适应减面后的蒙皮模型，共 15,000 个三角面，保留 24 个骨骼、独立行走和跑步片段，底色缩至 1024²，法线和金属度／粗糙度缩至 512²。WebGL 客户端混合走跑周期，生成待机呼吸姿态，并按照物理状态驱动跳跃和倒地过渡。每名队员独立控制动作，几何数据与纹理在多人间共享。

[原始带骨骼的 GLB](https://grab3d.com/dl/construction-worker-rigged/construction-worker-rigged.glb)

# 商店人物

商店里的英雄体型人物来自 Quaternius 的 [Universal Base Characters](https://quaternius.itch.io/universal-base-characters)（免费 Standard 版），动作来自同一作者的 [Universal Animation Library](https://quaternius.itch.io/universal-animation-library)（Standard 版），两者均以 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。

游戏内保留男女两种体型、6 种发型和深浅两种肤色，贴图转为 WebP 并缩至 1024²（发型 512²），网格用 meshopt 压缩。动作只保留 14 段：待机、走、慢跑、冲刺、起跳、滞空、落地、倒地、游泳（前进与原地）、受击、跳舞、翻滚、推。
