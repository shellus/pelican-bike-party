---
name: 鹈鹕骑行派对
description: 晴天低多边形海边模型游乐岛，以小面积暖色控件承载即时骑行操作。
colors:
  ink: "#173c39"
  ink-muted: "#496861"
  surface: "#fff8e9"
  surface-raised: "#fffdf6"
  surface-quiet: "#eeeedd"
  line: "#d4dcc9"
  orange: "#f47745"
  orange-hover: "#ff8756"
  orange-ink: "#492313"
  green: "#367e58"
  sky: "#77cddd"
  overlay: "#173c396e"
  focus: "#176a7a"
  dark-ink: "#f4f0dc"
  dark-ink-muted: "#b9d0c6"
  dark-surface: "#193b40"
  dark-surface-raised: "#21474b"
  dark-surface-quiet: "#2a5154"
  dark-line: "#456469"
  dark-orange: "#f98b59"
  dark-orange-hover: "#ff9d73"
  dark-green: "#a6ddae"
  dark-sky: "#132d34"
  dark-overlay: "#061d28a6"
  dark-focus: "#8ed9db"
  world-grass: "#a5cd78"
  world-grass-dark: "#80b879"
  world-sand: "#f4d7a0"
  world-sea: "#50bbca"
  world-road: "#648090"
  world-cream: "#fff5db"
  world-coral: "#ee815b"
typography:
  display:
    fontFamily: '"ZCOOL KuaiLe", "Microsoft YaHei", sans-serif'
    fontSize: "clamp(50px, 5.7vw, 88px)"
    fontWeight: 400
    lineHeight: 1.14
    letterSpacing: "-.035em"
  headline:
    fontFamily: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif'
    fontSize: "23px"
    fontWeight: 800
    letterSpacing: "-.03em"
  body:
    fontFamily: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif'
    fontSize: "12px"
    lineHeight: 1.7
  field:
    fontFamily: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif'
    fontSize: "13px"
  label:
    fontFamily: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif'
    fontSize: "12px"
    fontWeight: 700
  action:
    fontFamily: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif'
    fontSize: "16px"
    fontWeight: 800
  speed:
    fontFamily: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif'
    fontSize: "32px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-.03em"
rounded:
  segmented-option: "6px"
  compact: "8px"
  field: "9px"
  selection: "12px"
  icon: "13px"
  action: "14px"
  panel: "16px"
  circle: "50%"
spacing:
  tight: "4px"
  compact: "8px"
  control-gap: "11px"
  group-gap: "12px"
  content: "16px"
  section: "24px"
  dialog: "27px"
components:
  button-primary:
    backgroundColor: "{colors.orange}"
    textColor: "{colors.orange-ink}"
    typography: "{typography.action}"
    rounded: "{rounded.action}"
    padding: "15px 22px"
  button-primary-hover:
    backgroundColor: "{colors.orange-hover}"
  button-secondary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.field}"
    padding: "10px 14px"
  button-icon:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.icon}"
    width: "42px"
    height: "42px"
    padding: "0"
  button-icon-selected:
    backgroundColor: "{colors.orange}"
    textColor: "{colors.orange-ink}"
  input-nickname:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.field}"
    rounded: "{rounded.field}"
    padding: "10px 13px"
  segmented:
    backgroundColor: "{colors.surface-quiet}"
    rounded: "{rounded.compact}"
    padding: "3px"
  segmented-option:
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.segmented-option}"
    padding: "7px 8px"
  segmented-option-selected:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
  social-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.action}"
    width: "305px"
  dialog:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "{spacing.dialog}"
    width: "460px"
  touch-boost:
    backgroundColor: "{colors.orange}"
    textColor: "{colors.orange-ink}"
    rounded: "{rounded.circle}"
    width: "70px"
    height: "70px"
---

# Design System: 鹈鹕骑行派对

## Overview

**Creative North Star: "晴天海边模型游乐岛"**

世界由青蓝海水、草绿山丘、沙色岸线与低多边形设施组成，带有可触摸的模型体积。界面延续这组温暖、明快的颜色，用实色小面板和柔和阴影把操作从三维背景中分离。角色、自行车与道路承担主要的视觉信息，控件只在需要的位置出现。

入口标题采用轻松的中文字形，游玩中的文字回到紧凑清晰的无衬线字体。珊瑚橙提示开骑、确认和冲刺；角色选择、聊天与设置延续同一套材料、圆角和状态表达。夜色主题保留这些关系，切换界面明暗并降低世界照明强度。

这是从已实现代码提取的执行设计；没有经用户批准的位图效果稿。产品约束见 [PRODUCT.md](PRODUCT.md)，入口及游戏画面的具体构图见 [surface brief](.impeccable/surfaces/src-app-jsx.md)。规范以 [styles.css](src/styles.css)、[UI 组件](src/ui/)、[geometry.js](src/game/geometry.js) 为主要依据；YAML 数值记录实际实现，机器扩展见 [.impeccable/design.json](.impeccable/design.json)。扩展中的色阶仅用于色板预览，不是新增运行时颜色。

**Key Characteristics:**

- 有面、有体积的低多边形世界，配合哑光材质与柔和投影。
- 深绿文字、奶油色表面、珊瑚橙动作色，夜色主题沿用相同语义。
- 图标与短文字组成紧凑控件，主要行动使用更明确的尺寸与字重。
- 临时面板按需展开，桌面与触屏为世界画面保留连续空间。

**The 世界连续 Rule.** 进入游戏、打开临时面板和切换主题时，保留同一座可游玩的三维世界；界面层承载控制与反馈。

## Colors

颜色分为界面语义色与三维材质色。前者由 CSS 变量按主题切换，后者是受光照影响的材质输入，不能用屏幕采样值反写材质 token。

### Primary

- **珊瑚橙**（`orange`、`orange-hover`）：开骑、确认、冲刺和工具按钮的选中背景；配深棕 `orange-ink`，悬停提高明度。
- **夜色珊瑚橙**（`dark-orange`、`dark-orange-hover`）：深色界面上的对应动作色；动作文字仍沿用 `orange-ink`。

### Secondary

- **叶绿**（`green`、`dark-green`）：在线标记、角色选中边框、聊天作者、能量与结果强调。
- **海蓝焦点**（`focus`、`dark-focus`）：键盘焦点外框，与橙色选中状态分开表达。

### Tertiary

- **天空底色**（`sky`、`dark-sky`）：页面与世界容器的背景。
- **岛屿材质**（`world-*`）：草地及阴面、沙岸、海水、蓝灰道路、奶油色设施与珊瑚色点缀，对应 `geometry.js` 中同名调色板条目；它们不随界面主题直接替换。

### Neutral

- **深绿墨色**（`ink`）与**灰绿文字**（`ink-muted`）：主文本和次要说明。夜色对应暖白文字与浅灰绿文字。
- **奶油表面**（`surface`）、**明亮表面**（`surface-raised`）、**静表面**（`surface-quiet`）：分别承载一般控件、弹窗及选中分段、输入槽与辅助区域。夜色对应三档青绿深浅表面。
- **草灰边线**（`line`、`dark-line`）：输入边框、设置行分隔、结果分隔。
- **绿调遮罩**（`overlay`、`dark-overlay`）：模态面板后的半透明覆盖层；保留背景世界的可辨认轮廓。

**The 主题语义 Rule.** UI 引用语义变量；深色主题只替换变量值，不能在新控件里另外写一套硬编码浅色。角色配色和世界材质属于各自的调色板。

**The 状态双重表达 Rule.** 选中状态同时保留 `aria-pressed` 或 `aria-checked` 与视觉变化；角色和自行车配色额外显示勾选标记，不能只靠颜色区分。

## Typography

**Display Font:** ZCOOL KuaiLe，回退到 Microsoft YaHei 与 sans-serif，仅用于入口大标题。

**Body Font:** Microsoft YaHei、PingFang SC、Noto Sans CJK SC、system-ui、sans-serif；用于品牌名、控件、说明、聊天与数字。没有独立等宽字体；快捷键沿用正文家族。

**Character:** 标题字形活泼，正文直接清楚。字号是按控件用途形成的离散层级，没有统一倍率；不将紧凑 HUD 的小字推广到段落阅读。

### Hierarchy

| YAML 角色 | 实际用途 | 响应与补充 |
| --- | --- | --- |
| `display` | 入口大标题 | 窄屏（≤760px）使用 `clamp(43px, 8.7vw, 65px)`，行高 1.13；横屏矮窗口另有紧凑规则。 |
| `headline` | 模态面板标题 | 窄屏降至 21px；正文说明保持独立段落。 |
| `body` | 面板与连接说明 | 聊天正文采用相同字号、1.55 行高；帮助段落使用 1.8 行高。 |
| `field` | 昵称输入 | 不与说明小字混用。 |
| `label` | 字段名与主要短标签 | 补充字数限制使用较轻、较小的次级文本。 |
| `action` | 通用主按钮 | 开骑扩展为桌面 21px、窄屏 19px；弹窗提交为 14px。 |
| `speed` | 即时速度 | 使用等宽数字特性 `tabular-nums`；窄屏为 23px。 |

**The 标题限域 Rule.** 展示字体只服务于入口标题；面板、聊天、状态和按钮继续使用正文家族。修改标题文字后由构建前脚本重新选择本地字体子集，不复制整套字体声明。

字体来源与子集生成见 [title-font.css](src/title-font.css)、[prepare-font.mjs](scripts/prepare-font.mjs)；字体许可文件保留在 [OFL.txt](public/assets/fonts/OFL.txt)。

## Layout

应用占满视口，优先使用动态视口高度（`100dvh`）。三维画布位于底层，HUD 围绕视口边缘定位；聊天、设置、选角是当前页面中的临时状态。界面层默认不拦截指针，实际控件再恢复交互，避免透明区域挡住世界操作。

间距以 YAML 中的常用值为记录，不假定所有尺寸都落在统一栅格上。控件内部间距紧凑，段落与字段组之间留出更大的间隔；模态面板的宽度有上限，并通过视口减去边距限制宽高、在内容内部滚动。

| 条件 | 已实现的布局变化 |
| --- | --- |
| ≥1500px | 入口文字区增加留白，说明文字略放大。 |
| ≤1000px | 收紧页头边距与挑战条，为两侧工具留空间。 |
| ≤760px | 入口改为上方标题、下方主行动；游戏聊天和仪表上移，给摇杆与动作键留出底部空间。弹窗内边距为 23px。 |
| 粗指针，或 ≤760px | 显示触屏操作；粗指针宽屏也会抬高聊天和仪表，隐藏桌面按键提示。 |
| 高度 ≤560px 且宽度 ≥600px | 横屏紧凑布局：减少入口信息、隐藏速度仪表，聊天打开后重新定位以避开摇杆。 |
| ≤370px | 进一步收紧工具栏、头像和模态面板；弹窗内边距为 19px。 |

**The 操作避让 Rule.** 触屏布局必须同时为方向、跳跃和冲刺保留操作空间；聊天、提示与仪表的位置随触屏和横屏条件调整，不能只缩小桌面画面。

安全区使用 `env(safe-area-inset-*)` 与现有最小边距取较大值。完整媒体条件和扩展说明记录在 sidecar；它们不是新建路由或额外页面的依据。

## Elevation & Depth

世界深度来自几何、灯光与实体投影，UI 深度来自实色表面、少量透明遮罩及柔影。通用网格材质为哑光（roughness 0.85、metalness 0），使用平面着色（flatShading）；材质函数允许具体设施传入覆盖值。世界主题还会调整照明，精确渲染参数以 [World.js](src/game/World.js) 为准。

### Shadow Vocabulary

- **轻悬浮**（`--small-shadow`）：图标按钮、HUD、仪表与提示；将小控件从运动背景中分离。
- **临时面板**（`--shadow`）：展开聊天、表情面板、连接提示与模态面板；面积大于工具按钮，阴影更宽。
- **主行动暖影**：通用主按钮使用橙棕色柔影；弹窗提交按钮取消此阴影。

阴影的浅色、深色精确值保存在 sidecar 的 `extensions.shadows`。入口文字背后采用渐变遮挡以保证阅读，桌面偏横向、窄屏偏纵向；它是画面与文字之间的过渡，不能据此把所有面板改成半透明材质。

**The 实体与界面分层 Rule.** 用三维材料表达岛屿体积，用实色表面和柔影表达可点击控件；模态遮罩承担背景退后，不让界面装饰盖住道路与角色识别。

进入游戏时 HUD 以短暂淡入和清晰化出现（0.5s），按钮背景变化约 0.15–0.16s，能量条变化为 0.12s 线性。减少动态设置及系统偏好会压缩 CSS 动画和过渡，世界也会减少镜头平滑和部分动态效果；相关值与入口见 sidecar。

## Shapes

形状以柔和圆角矩形为主：紧凑分段和输入槽使用小圆角，输入框、图标按钮、主按钮和面板按面积逐级展开。角色选项是四列圆角小格，自行车配色、摇杆与触屏动作键使用圆形。只有在线状态等短标记使用胶囊轮廓；不把所有文字标签做成按钮。

一般控件不增加外边框；输入、快捷键、开关与状态分隔使用细边线。角色选中使用双像素叶绿边框与勾选，自行车配色使用外轮廓与勾选。焦点外框独立于这些选中装饰。

**The 形状对应操作 Rule.** 矩形控件承载文本选择与面板操作，圆形控件承载方向、颜色和触屏动作；沿用相同用途的形状，不根据单个图标临时换一套轮廓。

## Components

sidecar 提供七个可独立呈现的 HTML/CSS 片段：主按钮、次按钮、图标按钮、昵称输入、分段选择、聊天面板和触屏冲刺。它们展示已实现的状态与尺寸，不依赖 React 运行时，也不添加不存在的模板卡片。

### Buttons

主按钮以橙色背景、深棕字色和粗字重突出动作；开骑是其更大尺寸变体，弹窗确认使用满宽、较小字号且不带阴影。次按钮使用墨色背景与表面色文字，用于重试等操作；挑战条内部的墨色小按钮更紧凑。HUD 按钮以浅表面加图标、短标签或按键提示呈现。

主按钮悬停切换 `orange-hover`，次按钮悬停透明度为 0.85；按钮按下位移 1px。禁用按钮透明度为 0.52 且显示不可用指针。主按钮的背景过渡为 0.15s。

### Icon Buttons

基础图标按钮采用方形圆角表面，图标来自 Lucide，常规图标为 19px、描边 2。悬停提高表面亮度，按下或展开状态用橙色强调；按钮提供与动作一致的 `aria-label` 和 `title`。弹窗关闭按钮及 HUD 内部有更紧凑变体。

当前尺寸描述的是已实现几何，不是通用可访问性下限：触屏工具栏存在 33–36px 按钮，弹窗关闭按钮为 31px。其命中面积是后续核查项，不应作为新交互控件的最小目标尺寸沿用。

### Inputs / Fields

昵称输入是单行圆角字段，带细边线与浅表面，最小高度 43px；上方标签同时显示字数限制。占位内容使用次级文字色，输入和光标使用主文字色。昵称限制 12 个字，聊天限制 80 个字。聊天输入与发送按钮共享静表面输入槽，未连接时显示具体原因并禁用发送。

**The 可见焦点 Rule.** 按钮、链接、输入和可聚焦元素使用主题焦点色的 3px 外框，常规偏移 4px；聊天输入的焦点偏移为 0。保留键盘可见反馈，不能只保留鼠标悬停反馈。

### Segmented Controls & Social Tabs

设置中的晴日/夜色、流畅/精致使用静表面分段容器，选中项变为明亮表面与主文字色；用 `aria-pressed` 同步状态。聊天/骑手使用文字页签，选中项加粗并显示橙色底线。两者都是页面内状态，不生成独立 URL。

### Chat Panel

聊天是可收起的浮动面板：展开后包含页签、固定可滚动消息区和发送栏；收起后保留入口与最近一条消息。作者和正文分行，其他玩家作者名用叶绿，本机作者名用次级文字色。长消息允许换行；真实空状态显示邀请式提示，不插入示例玩家或消息。新增消息通过 `role="log"` 和礼貌播报属性通知辅助技术。

### Dialogs & Selections

选角、设置和帮助共用 Radix Dialog 结构，包含遮罩、标题、说明、关闭按钮与滚动内容。角色选择为四列网格；头像为原型已有素材，八位骑手与全部颜色直接可选。设置开关同时提供 `role="switch"`、`aria-checked` 和滑块位置变化。

头像来源与外部分发许可尚未完全核实；视觉沿用不等于授权完成，不能根据本设计文档宣称素材可对外分发。

### Touch Controls

方向盘由外圈与可移动内柄组成；右侧动作键以圆形排列。冲刺键最大并使用橙色，跳跃使用普通表面，车铃更小。冲刺按下时缩放至 0.96 并切换悬停橙色；触屏区域禁用浏览器默认手势，松开、取消指针或丢失捕获时结束持续动作。

## Do's and Don'ts

### Do:

- **Do** 使用现有语义色变量，并同时核对晴日与夜色中的文字、表面、选中和焦点关系。
- **Do** 保留低多边形材质、哑光表面和实体投影，让世界设施与道路可辨认。
- **Do** 使用共用图标按钮与模态面板结构，保留中文动作名、可见焦点和真实禁用状态。
- **Do** 同时检查桌面、触屏与矮横屏，确保聊天和提示避开方向及动作操作区。
- **Do** 将角色、设置和聊天作为按需展开的临时面板，让点击开骑保持直接。

### Don't:

- **Don't** 添加等级、货币、成长、赛季或账号门槛，也不将角色选项做成待解锁状态。
- **Don't** 用虚构在线数字、示例玩家或示例聊天冒充真实会话内容。
- **Don't** 把世界材质色当作未经光照影响的屏幕色，或为界面主题另造地图配色来源。
- **Don't** 将入口展示字体扩展到聊天、表单和持续变化的状态文本。
- **Don't** 把现有紧凑按钮的尺寸声明为可访问性保证，或移除焦点及选中状态的非颜色线索。
- **Don't** 把沿用头像写成已经核实外部分发许可的素材。
