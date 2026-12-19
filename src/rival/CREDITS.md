# 场上对手

人物采用 Dan Ulrich 制作的 Body Male - Realistic 基础网格。该资产来自 Blender Studio 与社区的 [Human Base Meshes 1.4.1](https://www.blender.org/download/demo-files/#human-base-meshes)。已核对 [官方压缩包](https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip) 中相应集合的作者和 CC0 许可。

压缩包 SHA-256 为 811f43accbb31a88266d932f8f5563b2d13586fca0ba2693aad1f5fe582b3515。

使用 Blender 5.2.1 读取原始拓扑。仅将面部、手部和手脚四肢的部分网格转换为 forms.js 中的定点坐标与三角形索引。根据运动员身形重新调整比例、朝向和蒙皮权重。角色均为虚构。发型、服装、运动鞋、球拍、举拍、跨步及击球动作在项目中建模和计算。没有使用运动员录像、个人肖像或商业游戏资产。

各配色共享一个骨架结构。主体使用 Three.js SkinnedMesh，非持拍手另用细分网格跟随持球、松手及撑地姿势，无外部资源请求。运动由脚步支撑相位、躯干转向、球拍轨迹曲线和四肢双连杆逆运动学求解。对于极限接球姿势允许短暂调节手臂长度。实际显示的触球画面会受屏幕刷新率和显示时刻影响。
