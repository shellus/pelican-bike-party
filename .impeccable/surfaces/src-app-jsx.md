---
version: 1
slug: "src-app-jsx"
primary_target: "src/App.jsx"
related_targets: ["src/styles.css","src/game/World.js"]
---

# 小岛入口与游戏场景

Mode: Experience。范围为浏览器入口、实时骑行 HUD 和临时游戏面板。

用户确认：点击即玩，快速小游戏，紧凑开放世界，最多十人；无成长与赛季。三维游乐岛为任务授权范围内的执行设计，不是用户提供的现成视觉稿。

## Direction contract

THESIS: 一座可以立刻骑进去的海边模型游乐岛；世界本身占据首屏，进入与游玩沿用同一场景。

OWN-WORLD: 青蓝海水、柔和草绿、沙色岸线、深绿文字和珊瑚橙动作按钮。原生三维网格形成有体积的建筑、自行车与动物角色，界面使用小面积实色控件。

STORY: 打开页面先看见小岛与在线人数，点击开骑，镜头跟随本机角色。进入后主导信息变成身边的朋友、道路和互动设施。

FIRST VIEWPORT: 桌面全屏海岛置于画面偏右，左侧名称、两行标题、开始骑行与可选角色；游玩时只保留四周 HUD。触屏以全高画面、下方摇杆和动作键保证可操作。

FORM: 海边模型游乐岛，执行方向采用模型游乐场的空间关系；用户明确的紧凑十人开放世界与无成长约束优先于最初竞速设想。无批准的位图效果稿，代码直接构建。

流程证据边界：此前记录的方向种子 `faa9cdc3` 缺少可核验的原始输出，独立 QUALITY BAR 卡也未保存，不据此宣称已核验方向抽取或用户批准记录。可复核依据是用户明确的点击即玩、最多十人、紧凑开放世界与无成长赛季约束，以及本文件的代码直建决定。视觉审查依据为上述契约、实际源码及桌面入口/游玩与移动入口/游玩/选角五张有效截图；不外推到未提供的质量卡标准。

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## 完成依据

桌面与触屏实际进入、两个真实会话互相可见、无页面异常、昵称聊天与设置可用、十人容量验证；视觉验收覆盖入口、游玩和角色面板。现有头像保留原项目来源，不编造素材许可。
