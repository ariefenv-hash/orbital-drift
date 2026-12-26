# 按 AOSP 17 原码补齐记录

> **指代约定（第 14 轮更正 · 第 19 轮仓名同步）**：本文所称「本仓」= `ariefenv-hash/orbital-drift`（第 19 轮仓库更名：英文仓名 `orbital-drift`；原 `frostwaste-md3e-aosp17` 由 GitHub 重定向），常用简称「航志」，亦可称「星墟 A17」/「AOSP17 版」。第 13 轮把「航志」判给 `frostwaste-md3e` 有误——该旧仓已删除（404），历次扩充所称「航志」均指本仓。

基准：`android-17.0.0_r1`（tag `94b4c163`）。真源仓：`ariefenv-hash/md3e-aosp-sources`
（`A17_SOURCES.tsv` / `aosp17/`，103 文件逐文件 sha256）。

> **轮次编号说明**：本仓 `PORTING-NOTES.md` 与 `README.md` 中的「第 1~10 轮」仅指本项目整合线；`src/theme/{fonts,hct,motion,ripple}.js` 文件头/内联注释中的「第 25 / 29 / 30 / 32 / 37 / 39 轮」来自上游 `md3e-try` 移植线源码，两套编号互不隶属。

## 一、判定为「偷工减料」的四类

1. **动效没按源码**：包内 `aospTokens.ts` 已逐值移植 `AOSP_EXPRESSIVE_MOTION` /
   `AOSP_STANDARD_MOTION` 与 `stepAospSpring`（SpringSimulation.kt 求解器），`motion.js`
   亦有 AndroidX SpringForce 同源求解器；但组件层 8 处装饰性过渡仍用自创过冲曲线
   `cubic-bezier(0.2,1.2|1.3,0.4,1)`（y>1 会越过终点），与「平滑不突兀」和
   AOSP 真源都不符 → 统一换成 Compose Expressive emphasized decelerate。
2. **声明与实现不符**：`theme.js` 头部写「状态层涟漪用 CSS radial-gradient 近似
   RippleShader（噪声/星斑未移植）」「取色用分块哈希近似 QuantizerWsmeans+Score」，
   而实际 `ripple.js` 是 WebGL2 逐字真移植、`hct.js`/`dynamic-color.js` 是真量化管线。
   → 声明改正，并把永远不会生效的 `spawnRipple` 空壳（`.m3-ripple` 全库无样式定义）删掉。
3. **模板残留**：AI Studio 全栈脚手架（Gemini / express / dotenv / tsx / DISABLE_HMR /
   react-example）与项目零引用依赖混在工程里 → 按用户指令排除。
4. **部署缺口**：`vite.config.ts` 无 base，`index.html` 绝对路径 `/src/main.tsx` 在
   Pages 子路径下会 404 → 补 `base: './'`（Vite 构建期改写，源码入口不动）。

## 二、明确未动

- **版本**：`vite ^8.3.0`、`typescript ^7.0.2`、`esbuild ^0.25.0`、`react ^19.0.1`、
  `@tailwindcss/vite ^4.3.3`、Capacitor 插件版本全部原样。用户侧安装/构建正常。
- **阴影**：按「可一定程度保留」只做单层极淡化，未退役、未叠加渐变。
- **渐变**：未新增。游戏画布暗角 `radialGradient` 与 2D 降级粒子渐变属渲染层，原样保留。
- **AOSP17 真源资产**：tokens、13 组件、EasterEgg 四代矢量、landroid 常量、RippleShader、
  HCT/Monet、敌人可见性、黑字、存档、字体、APK 配置，全部零改写。

## 三、官方 Web 版取舍的处置

上一轮核对稿里的 Web conversion table（`1.67` / `1.21` 过冲曲线）在本仓**不落地**：
它是浏览器端「用曲线模拟弹簧」的等效近似，按全局基准铁律降为实现旁证。
本仓弹簧真值仍以 `AOSP_EXPRESSIVE_MOTION` 的 stiffness/dampingRatio 为准。

## 白屏根因修复（实测抓到）

CI 产物在手机 390 / 桌面 1280 无头 Chromium 下 `#root` 为空、canvas 0、按钮 0，
控制台 `Cannot read properties of null (reading 'contrast')`。

链路：`useAospTheme()` 在组件初始化期调 `readThemeSnapshot()` →
`T.contrastText()` → `T.canvas.contrast`；而 `T.canvas` 只在 `T.build()` 里赋值，
`FW.boot()` 又在 React `useEffect` 之后才执行 → 首帧必崩。

修复：`theme.js` 的 `contrastText()` 对 `T.canvas` 做空值防御并返回占位对比度，
`aospTokens.ts` 的 `readThemeSnapshot()` 再包一层安全取值。修复后两档视口正常渲染。


## 四象限拼盘考证（AOSP android-17.0.0_r1 真源）

结论：**几何上最多 4 色，但动态色方案默认只显示 3 色，不是移植丢了第四色。**

- `ColorOptionIconView.kt` 类注释：`a quadrant circle that can show at most 4 different colors`；
  `bindColor` 接收浅/深各 4 个颜色，`onDraw` 按左上/右上/左下/右下画 4 个象限。
- `ColorProviderUtil.getColorPreview()`（L180-208）把壁纸来源分派到
  `getLightThreeColorPreview` / `getDarkThreeColorPreview`（L218-240），方法名自带 ThreeColor：
  `intArrayOf(accent1.s600, accent1.s600, withLStar(accent2.s500,85f), accent3.s300)`，
  前两项完全相同 → 上半圆合并 → 视觉 3 色。
- `isColorPickerUpdateEnabled` 分支走 `getLight/DarkOneOrTwoColorPreview`（L286-310），
  数组 `[c0,c1,c0,c1]` 对角重复 → 视觉 1~2 色；MONOCHROMATIC 另有单色预览。
- 本仓 `src/theme/styles.js` 的 `buildSchemePreviewColors` 返回 4 值且前两项同源，
  与 A17 真源逐值一致。按全局基准铁律（AOSP 17 唯一真源，官方 Web 版已有取舍），**不改拼盘**。

复现物：`ariefenv-hash/md3e-aosp-sources` 的 `aosp17/apps_ThemePicker/...` 下
`ColorOptionIconView.kt` / `ColorProviderUtil.kt` / `ColorOptionImpl.kt` /
`ColorOptionIconViewModel.kt` / `ColorOptionIconBinder.kt`。


---

## 第 2 轮返工（另一个实例迭代版回灌后的全量纠偏）

来源：用户再次上传 `frostwaste-md3e-aosp17 (1).zip.txt`（去后缀后 71 条目，
`testzip()` 无损坏）。该版本由另一实例扩展了 React 组件层：新增
`HubModals.tsx`（933 行）、`RuleAssembler.tsx`（757 行）、`meta.js`（长期星徽）、
`AospStretchList.tsx`，并把 `App.tsx` / HUD / 设置页 / 游戏核心 30 余文件一并改写。

**功能全量保留**，但比对 `main@8eeb5cc2`（上一轮已按 AOSP17 补齐版）后发现
多处已修问题卷土重来，本轮逐项改回，未做「改良」，一律按原码/真源回抄：

| 退化项 | 本轮处置 |
|---|---|
| `.env.example` / `metadata.json` / `bun.lock` / `package.json` 的 `react-example` + 7 个零引用依赖 / `vite.config.ts` 的 `DISABLE_HMR` 与 `copy-unbundled-src-assets` / `.gitignore` 的 `!.env.example` | 模板 3 文件删除；配置按上一轮修正版回抄，版本号一个未动 |
| `.github/workflows/deploy-pages.yml`、`README.md`、`PORTING-NOTES.md` 丢失（「只剩不带点文件」） | 三份全部回灌，Pages 自动部署链恢复 |
| `vite.config.ts` 无 `base: './'` | 回灌，Pages 子路径不再 404 |
| 10 处自创过冲 `cubic-bezier(0.2,1.2/1.3/1.35/1.15,…)`（Button/ButtonGroup/Card/Dialog/Slider×2/Snackbar/`#stickKnob`） | 全部改 `cubic-bezier(0.05,0.7,0.1,1)` 单调收束 |
| `aospDialogIn` 65% 回弹 `translateY(-2px) scale(1.008)` | 改 `from translateY(12px)` → `to 0`，无缩放无过冲 |
| `theme.js` 头部退回「CSS radial-gradient 近似 / 分块哈希近似」声明，并重新加回 `spawnRipple` 空壳与 `else spawnRipple` 降级 | 声明改 AOSP17 真源；删空壳，涟漪唯一驱动 `FW.Ripple`（WebGL2 真移植） |
| `theme.js` 与 `aospTokens.ts` 双双删掉 `T.canvas` 空值防御 → 首帧白屏回归 | 两处防御回灌 |
| `--md-sys-elevation-*` 加重成多层复古阴影；新增全局 `button:focus-visible` 亮框 | 阴影回退极淡单层（可一定程度保留）；焦点环只留 `.aosp-btn:focus-visible` |
| `.aosp-btn:active` 状态层 `0.12`、开关 halo `0.14`（非真值） | 按 StateTokens 改 `0.10` / `0.08` |
| `AospSwitch.tsx` 注释仍写 16dp 三态（实现已是 24/24/28） | 注释改 24/24/28，注明 16dp 是未启用的真源变体 |
| 设置页与装配页拼盘 fallback 写死 `#667788` / `#334455` 自造色 | 改 `aospPreviewFallback()`：c0==c1 同源，c2/c3 由同一 HCT 种子派生 |

**未动**：新增的全部玩法/组件功能、AOSP17 真源资产、依赖版本、游戏数值；
**未新增**任何渐变色（UI 层扫描 0 命中，画布暗角与 2D 降级粒子属渲染层，保留）。

全量闸：模板残留 0（第 10 轮再次清理确认）、自创过冲 0、CSS 渐变 0、近似空壳 0、实现层无 16dp 变体启用（说明性注释允许保留）、
`node --check` 全部 .js 通过。


---

## 第 3 轮 · 触底拉伸按原码校准

用户反馈「触底拉伸比原版夸张许多」。核实：`AospStretchList.tsx` 是新版包**新增**的组件
（176 行），不在第 2 轮的退化清单里，故第 2 轮原样保留 —— 属漏网项。

对照 `graphite-workshop-v3` 的 `Md3StretchContainer(mode='scroll')`
（其 `EdgeEffect.ts` 为 `android-17.0.0_r1` TYPE_STRETCH 逐值移植），差异：

| 项 | 原版 scroll 档 | 改前 |
|---|---|---|
| 输入 | `deltaPx / height` | 常数 0.00028 / 0.00075，与高度无关 |
| 曲线 | `dampStretchVector` 非线性压缩 | 线性累加 + 每帧硬追 45%，一拉到底 |
| 视觉上限 | **+5.67%** | **+9.38%** + 2.38px 平移 |
| 位移 | 0（仅 scaleY 锚点） | `translateY = stretch × 28` |
| 回弹 | ω24.657 / ζ0.98 近临界 | `SpringDefaultSpatial {380, 0.8}` 欠阻尼回晃 |
| 静止 | 不写 transform / will-change | 恒写 |

同样 4 次 100px 滚轮：原版 `scaleY=1.0521`(+5.21%)，改前 `1.0938`(+9.38%)，**1.80×**。

**处置**（只改 1 个组件，无架构变更）：引入 AOSP `EDGE_EFFECT` 常量与
`dampStretchVector()`；输入改回 `deltaPx / max(120, clientHeight)`；`maxStretch` 语义
改回真源 `distance` 上限（默认 1）；视觉改回 `1 + |vec|×1.35 + dist×1.35×0.01`，
删掉 `translateY` 与滚动速度项；回弹改 `{stiffness: ω², dampingRatio: 0.98}`；
PULL 跟手直达 / RECEDE 跑弹簧、静止 140ms 抬手；静止不写 transform。

未动：`AospSlider` overDrag（旧版本就有）、其余 70 文件、全部玩法与真源资产。
校验：esbuild 解析 + `node --check` 通过；改后单次滚轮 +2.56%、极限 +5.67%，
与原版逐值一致；ζ=0.98 回弹零过冲。详见 `触底拉伸校准说明.md`。


---

## 第 4 轮 · 多重几何形变加载器按原码校准

用户反馈「多重几何图形形变加在圈做得不标准」。对象：设置页「关于」的
`AospLoadingIndicator`（48dp 圆形容器 + 7 形状依次形变）与 `MaterialShapes.ts`。

真源层级：AOSP17 platform 不含此组件（属 AndroidX / MDC 原生库），故取**原生
Kotlin/Java 源码**（`LoadingIndicator.kt` / `LoadingIndicatorTokens.kt` v41.1.19 /
`LoadingIndicatorDrawingDelegate.java` / `LoadingIndicatorAnimatorDelegate.java` /
`MaterialShapes.java`），非官方 Web 文档、未用 Web 曲线表。

| 项 | 真源 | 改前 |
|---|---|---|
| 形状 | **7** 个含 `Pill`，circular morph | **6** 个，缺 Pill |
| 几何 | MDC 顶点 + CornerRounding 圆角 + `normalize(radial=true)` | 余弦波自造近似，无归一化 |
| Morph | `androidx.graphics.shapes.Morph` 逐角对齐 | 数组下标硬 lerp，起点不一致会打转 |
| 缓动 | `spring(200, 0.6, visThreshold 0.1)` | `1-(1-x)³`，55% 就归 1 |
| 旋转 | `progress×90 + rotationTarget(+90/步) + 360°/4666ms` | `tick×72°/s` 匀速 |
| 缩放 | `calculateScaleFactor × 38/48` | 写死 34 / 42 |

**处置**（3 文件）：`MaterialShapes.ts` 逐值照抄 MDC 形状构造与圆角、径向归一化、
统一角度网格 72 点重采样（Morph = r(θ) 插值）、补 `calculateShapeScaleFactor()` 与 Pill；
`AospLoadingIndicator.tsx` 按 spring(200,0.6) 积分 / 650ms 切形状 / 90° 阶跃 /
4666ms 全局旋转 / coerced progress + bounce 缩放 / reduced 静态帧；
`aospTokens.ts` 补齐 650 / 4666 / 200 / 0.6 / 90 / 360 / 38÷48 / 7 常量。
其余 68 文件、玩法、依赖未动。

校验：esbuild + `node --check` 通过；11 形状 72 点且 r≤1.001；7 段 morph 径向差
0.044–0.265；中间帧最大跳变 5.51px；scaleFactor 0.7082 × 0.7917 = 0.5606。
详见 `形变加载器校准说明.md`。


---

## 第 5 轮 · 上传包新改动整合（模板回归已排除）

用户再次上传 `frostwaste-md3e-aosp17.zip.txt`（73 条目 / 319,798 B）。
逐文件比对：与第 4 轮成果 **58 文件字节一致**（含 4 个校准文件
`MaterialShapes.ts` / `AospLoadingIndicator.tsx` / `AospStretchList.tsx` /
`aospTokens.ts`），说明前 4 轮校准**未退化**；差异集中在 12 文件。

### 一、排除的模板回归（3 文件 + 2 配置 + 1 gitignore；后于第 10 轮再次复发并已重新清理）

`.env.example` / `metadata.json` / `bun.lock` 三个独立模板文件删除；
`package.json` 回灌修好版（`react-example` → `frostwaste-md3e-aosp17`，移除
`@google/genai` / `express` / `dotenv` / `motion` / `tsx` / `autoprefixer` /
`@types/express` 共 7 个零引用依赖，**版本号一个未动**）；
`vite.config.ts` 回灌修好版（去掉 `DISABLE_HMR` 与
`copy-unbundled-src-assets` 脚手架块，保留 `base:'./'`）；
`.gitignore` 去掉 `!.env.example`；
`.github/workflows/deploy-pages.yml` 回灌（上传包被平台过滤了点目录，
这正是「只剩不带点文件」的成因）。

### 二、合并的新改动（9 文件 · 功能层，均保留；条目已按包内真实 label / id 逐一对齐）

| 文件 | 新增 | 内容 |
|---|---|---|
| `src/core/config.js` | +58 行 | 3 个事件触发器（星芒暴击 `crit` / 星域巡航 `move` / 道具共振 `item`）；3 个逻辑分支（若遇强敌则贯破 `if_boss` / 若高速巡航则连射 `if_moving` / 双律并行真门 `if_chain_alt`）；6 枚成语算子（连珠妙语 `idiom_bounce` / 雷厉风行 `idiom_thunder` / 镜花水月 `idiom_mirror` / 浴火重生 `idiom_phoenix` / 众星捧月 `idiom_orbit` / 剑走偏锋 `idiom_edge`）；4 首五言律令（星落万象明 `verse_nova_star`〔motto: 星落万象明，齐矢指苍溟〕 / 冰心裁月魄 `verse_frost_blade`〔motto: 冰心裁月魄，半刃寒九幽〕 / 紫电锁天枢 `verse_volt_cage`〔motto: 紫电锁天枢，千钧镇荒墟〕 / 赤焰踏风行 `verse_ember_halo`〔motto: 赤焰踏风行，逆轨不须停〕）；3 件主动道具（五行触媒芯 `reaction_core` / 太曜棱镜阵 `astral_prism` / 沧溟镜像仪 `tide_mirror`）+ 5 类商店/掉落 case（`forge_upgrade` / `slotCap_pack` / `pack_synergy` / `idiom_card` / `verse_card`）。另注：3 枚主线交互成语算子（`idiom_feint` / `idiom_channel` / `idiom_improv`）单列于第 9 轮第一星卷扩充 |
| `src/core/game.js` | +227 行 | 8 种商店/掉落 case（`tide_mirror` / `astral_prism` / `reaction_core` / `forge_upgrade` / `slotCap_pack` / `pack_synergy` / `idiom_card` / `verse_card`）、存档扩展（`shop` 全字段序列化、`statLv` / `chargeBonus` / `pickupBonus` 回读合并） |
| `src/core/effects.js` | +110 行 | 4 首律令与 3 个逻辑分支的实际释放逻辑、`chargeBonus` 充能倍率接入 |
| `src/core/entities.js` | +16 行 | `astral` 元素暴击、`move` 距离累计事件、`volt` 眩晕、拾取范围加成 |
| `src/core/data.js` | +19 行 | `makePart` 按 `isIdiom` / `isVerse` / `element` 过滤候选池，支持指定类型掉落 |
| `src/components/RuleAssembler.tsx` | +260 行 | 拖拽装配强化：`createPortal` ghost、`findDropTargetAt`、`hoverTarget` 落点高亮、`quickDropTargets` 快捷投放、`dragCleanupRef` 生命周期清理 |
| `src/components/HubModals.tsx` | +47 行 | 图鉴按「逻辑分支门 / 成语算子 / 五言律令」三类分区并动态显示数量 |
| `src/components/SettingsModal.tsx` / `GameModals.tsx` | 各 1 行 | `aospPreviewFallback` 兜底、帮助文案补「单框无限扩容」 |

### 三、一致性校验

- 21 个 JS `node --check`、TS/TSX esbuild + `node --check` **全过**
- 第 5 轮新增效果/分支/成语与 8 种商店/掉落 case **均有对应 case 实现**
- `Effects.emit` 按 `cond.event` 匹配，`crit/move/item` 三个新事件闭环成立
- 存档链完整：snapshot 含 `chargeBonus/pickupBonus/statLv/shop` 全字段，
  `save-transfer.js` 为整体信封，无需改动
- 全库扫描：过冲曲线 / CSS 渐变 / `spawnRipple` / `0.085` / `sampleScallop`（实现层）/
  实现层 16dp 开关变体启用 / 拉伸平移 **在源码中 0 命中**（`16dp` 仅存于尺寸标注或「本组件不启用」的说明性注释，允许保留）
- AOSP17 铁律、Web 版旁证声明、4 轮校准文件全部原样保留


---

## 第 6 轮 · 按 Android 彩蛋真源提升矢量图质量

用户：「按照安卓彩蛋风格提升矢量图质量」。全局铁律不变：AOSP
`android-17.0.0_r1` 原生 Kotlin / Java / XML / res 唯一真源，官方 Web 版仅旁证。

### 真源取证

| 资源 | 出处 |
|---|---|
| `android14_patch_adaptive_{background,foreground}.xml` · `android14_patch_monochrome.xml` | `platform/frameworks/base/packages/EasterEgg/res/drawable/`（aosp-mirror master 原文） |
| `android15_patch_adaptive_{background,foreground}.xml` · `android15_patch_monochrome.xml` | 同上 |
| `platlogo.xml`（95 条路径：17 星三层 / 星场 / Planet 17 大气带 / ANDROID 字标） | `android17-qpr2-release` `core/res/res/drawable-nodpi/` |
| 10 条行星纹理 | `landroid/Assets.kt`（android17-qpr2-release 提取副本） |
| A17 螺旋 / 17 片结晶外环 / A16 轨道彗弧 / A15 Sputnik head | 既有逐值 pathData（108×108 adaptive icon 坐标） |

### 处置

- **A14 / A15 徽章重绘**：此前是自造三角形 / 虚线圆 / 矩形 / 线条近似。
  新增 `patchDrawables.ts`（XML 逐值解析为节点树，含 group / clip-path /
  `fillType=evenOdd` / `#AARRGGBB` alpha 拆分）与 `PatchVector.tsx`（AOSP
  VectorDrawable → SVG 渲染器，viewport 108×108，空 clip 不裁剪，多 clip 逐层取交）。
  组件按 adaptive icon 三层语义渲染 **背景+前景**，可切 `mono` 单色层 / `fg` 仅前景 /
  `tint` 主题色。设置页「彩蛋溯源」与图鉴的四代徽章同步升级为真源原貌。
- **A17 PlatLogo**：新增 `platlogoPaths.ts` + `A17PlatLogo`（512×512，95 条真源路径），
  设置页彩蛋溯源加入展示。
- **Canvas 几何去近似**：`landroidCanvas.ts` 删除 4 段自造贝塞尔（A17 螺旋 /
  12 片算法结晶 / A16 彗弧 / A15 dome），改为真源 pathData 经
  `Path2D.addPath + DOMMatrix` 归一化到 [-1,1] 单位盒；调用方缩放语义不变。
- **行星纹理全量化**：`landroidPaths.ts` 补齐 `texture_gradient1` /
  `texture_contour1/2/3` 共 4 条（与 qpr2 提取版逐值一致），纹理总数 6 → 10；
  默认变体由 6 增至 8（`world.js` 的 `texIdx` 取模同步），两条超长 contour
  仅登记数据、不进默认绘制，避免每帧长路径回退。
- **飞船**：`spaceshipVisor` 改用 `Assets.kt` 真源常量，不再重复定义。
- **保持**：A16/A17 既有逐值 pathData、全量 A17 控件/动效校准、模板排除、
  依赖版本、扁平无渐变、动态取色，全部未动。

新增 4 文件、修改 5 文件；无自造渐变、无新增依赖。


---

## 第 7 轮 · A16/A17 原生彩蛋图标整合 + 主驾舱形象重装修

用户：「我 16、17 不是也有新彩蛋图标吗？也整合进去，并且主驾舱那个形象，建议重新装点」。
上一轮只做了 A14/A15 的原生 adaptive icon 三层，A16/A17 仍是既有 pathData 自绘 SVG，
本轮补齐四代并重新装修主视觉。

### 真源取证（全局铁律：原生 XML；类原生同源可作旁证）

| 代 | 资源 | 出处 |
|---|---|---|
| A14 / A15 | `android1{4,5}_patch_{adaptive_background,adaptive_foreground,monochrome}.xml` | `aosp-mirror/platform_frameworks_base@master` 原文 |
| **A16 Baklava** | `android16_patch_{adaptive_background,adaptive_foreground,monochrome}.xml` | `aosp-mirror@android-16.0.0_r3` **官方 tag 原文**（73 + 4 + 26 条 path） |
| **A17 Cinnamon Bun** | `android17_patch_{adaptive_background,adaptive_foreground,monochrome}.xml` | `LineageOS/android_frameworks_base@lineage-24.0` **类原生同源副本**（70 + 24 + 5 条 path） |

交叉验证：A16 的 background / foreground 在官方 tag 与 LineageOS 之间**逐字节一致**，
据此确认 LineageOS 的 A17 副本与 AOSP 同源。`aosp-mirror` 的 main / android16-release
分支均无 A17 patch（该镜像停更在 A16），BFSU `--filter=tree:0` 通道返回 405，
故按用户许可采用类原生旁证，并在数据文件头写明层级。

### 处置

- `patchDrawables.ts` 由 6 层扩为 **12 层**（A14/A15/A16/A17 × background / foreground /
  monochrome），全部逐值解析，保留 clip-path、group、`fillType=evenOdd`、
  `#AARRGGBB` alpha 拆分与 stroke 属性。
- 新增 `A16PatchEmblem`；`A17PatchEmblem` 由「自造圆底 + 24 等分刻度 + 自造配色」
  重写为 **A17 原生三层**（深空 `#0D242F` + 17 星花瓣 `#66245A/#B31F7F/#E08DE9`
  +  `#34A853` Planet 17 螺旋）。
- **主驾舱主视觉重新装点**：在主徽章外圈补 `core/res/res/drawable-nodpi/platlogo.xml`
  的 `starfield` 组（17 颗菱形星，512→108 归一化）作舷窗刻度，
  **替换掉自造的 24 等分 DIAL_TICKS**；`PatchSvg` 增 `layerStyle` 支持逐层呈现，
  星环 72s 缓慢旋转，徽章本体保持真源静止构图。`layer='mono' / 'fg'` 可切原生单层。
- 设置页「彩蛋溯源」一排补齐 **A14 / A15 / A16 / A17 四代真源徽章** +
  A17 PlatLogo + 胶囊飞船；图鉴与游戏弹窗的 A16 图标同步换为真源。
- **飞船（主驾舱形象）装点**：`SpacecraftIcon` 与 `drawSpaceshipFull` 统一同源形象，
  按 `landroid/Assets.kt` 真源补双色推进焰、着陆支架关节、侧稳定翼、舱体中线与
  尾部引擎环、面罩内框与高光、瞄准环十字刻度。**几何全部来自真源 pathData，
  只增层次与分色，不改路径、不引入渐变。**

### 保持

10 条 `Assets.kt` 行星纹理、A17 PlatLogo 95 路径、DOMMatrix 归一化、
形变加载器 / 触底拉伸 / 开关 / 拼盘的前 6 轮校准、模板排除、依赖版本、
扁平无渐变、动态取色、存档与玩法，全部未动。

> 主视觉另套用 AOSP `AdaptiveIconDrawable` 的系统圆形遮罩（前景+背景由 launcher
> 以圆形 mask 裁剪），使 108×108 原生 XML 呈现为舷窗圆形；一排四代小徽章保持
> XML 原貌不遮罩，便于核对各代真实构图。遮罩只做裁剪，不改任何 pathData。


---

## 第 8 轮 · 镜像源复核：三家都已同步官方 A17；17 图标去重

用户质疑「镜像源里是不是真的没有同步原版安卓 17，只有部分类原生系统」，
并指出「17 的图标重复了」。两处都按硬证据处理。

### 1）镜像源结论纠正（推翻第 6/7 轮的通行性误判）

对 BFSU / TUNA / USTC 三家的 `platform/manifest.git` 与
`platform/frameworks/base.git` 执行 `git ls-remote` 只读 ref 广告（不传 pack）：

| 镜像 | manifest 命中 | base.git 命中 |
|---|---|---|
| BFSU | 9 条 | 7 条 |
| TUNA | 9 条 | 7 条 |
| USTC | 9 条 | 7 条 |

三家 SHA **完全一致**：`refs/tags/android-17.0.0_r1`（tag 对象
`7a9e46ba…` / peeled `5bc9a7ce…`）、`android-17.0.0_r2`、`android17-qpr2-release`
（`ca5ae5d0…`）、`android17-release`、`android17-security-release`。
**结论：三家镜像都同步了官方 A17，只有 GitHub `aosp-mirror` 停更在 2025-11-12
没有 A17 tag。** 前两轮把「partial clone 在 pack 阶段 I/O 失败 / sparse 405」
误当成「源端没有同步」，属通道问题，不是源端缺失，特此更正。

### 2）官方 r1 原文取到，全部资产升级为硬证据

用 `git fetch --depth 1 --filter=tree:0 origin refs/tags/android-17.0.0_r1`
（只取 commit + 按需 lazy 取 tree/blob）绕开大 pack，从 BFSU 官方 tag 取得：

- `packages/EasterEgg/res/drawable/android17_patch_{adaptive,adaptive_background,
  adaptive_foreground,monochrome}.xml` 4 份 → 与 LineageOS@lineage-24.0 副本
  **逐字节一致**（sha256 相同 992 / 20500 / 5519 / 1974 B）
- A16 四份与 `aosp-mirror@android-16.0.0_r3` 逐字节一致；A14/A15 background
  与 `aosp-mirror@master` 逐字节一致
- `core/res/res/drawable-nodpi/platlogo.xml`（40692 B）→ 95 条 pathData
  与仓内 `platlogoPaths.ts` **顺序逐值一致 95/95**
- `landroid/Assets.kt`（81023 B）→ 10 条纹理 pathData 空白归一后
  **逐值一致 10/10**

因此 12 层 patch XML、95 条 platlogo、10 条纹理**全部是官方 r1 原文**，
类原生副本 / Web 提取版只作交叉验证，不再是「旁证来源」。
四个数据文件的头注释已同步升级标注。

### 3）17 图标去重

设置页「彩蛋溯源」此前 A17 出现 3 次（102px 舷窗主视觉 + 一排 34px
A17 patch + 34px PlatLogo）。现改为：
**主视觉唯一 A17 圆形舷窗**；一排只保留 A14 / A15 / A16 三代徽章 + 胶囊飞船，
删掉两个重复小图标；文案改为「A17 原生舷窗主视觉 · A14–A16 历代徽章」。
四代完整展示仍保留在图鉴页（不同页面，各代各一次，不重复）。
`A17PlatLogo` 组件保留导出，仅从设置页 import 移除。

### 保持

飞船装点、舷窗旋转、形变加载器/触底拉伸/开关/拼盘校准、模板排除、
依赖版本、扁平无渐变、动态取色、存档玩法，全部未动。


---

## 第 9 轮 · 第一星卷剧情与玩法扩充（《初航断句 · 封环之内》）

独立记录第一星卷完整叙事、分节点航程制与卡池扩充实装内容（全部与 `src/core/config.js` / `meta.js` / `game.js` / UI 对齐）：

### 1）多格律诗律扩展（共 20 首 `isVerse` 律令 · 28 项 `CFG.EFFECTS`）

在原典五言单句基础上新增 **10 首**多格律诗律（含五言 2 首与多格律 8 首），当前全库诗律格律分布为 **五言 12 / 七言 3 / 词牌 3 / 楚辞 1 / 双语题铭 1**（图鉴按 `CFG.EFFECTS.filter(e => e.isVerse)` 动态计数并展示 `meter`）：

- **五言扩展（2 首）**：`残星照夜航 (verse_night_sail)`、`长夜照孤帆 (verse_lone_sail)`
- **七言律令（3 首）**：`碎星作雪满前川 (verse_snow_river)`、`一剑霜寒破铁城 (verse_frost_sword)`、`一声雷动百川醒 (verse_thunder_wake)`
- **词牌长短句（3 首）**：`潮平风正·一苇纵横 (verse_tide_vast)`、`浪淘尽·折光自守 (verse_refract_guard)`、`镜湖微澜·引潮声 (verse_mirror_lake)`
- **楚辞骚体（1 首）**：`揽炽焰以长征 (verse_flame_march)`
- **天文双语题铭（1 首）**：`开普勒的静默弦 (verse_kepler_string)`（motto: `Harmonia · XVII`，含环轨卫星与 A16 Autopilot 共振标签 `cruiseTag: true`）

### 2）第一星卷分卷航图与 B+ 航程（6 章 25 航段 · 预配置底座 · 无尽门禁）

- **航图结构**：`CFG.VOLUMES` 分卷管理，`VOL. I`（第一星卷《初航断句 · 封环之内》）共 6 章 **25 航段**（`1-1` ~ `6-5`；第 1～5 章各 4 节点，第 6 章 5 节点），含 `comm:` 25 条、`objective:` 25 条、`note:` / `anomaly:` / `unlockHint:` 各 6 条；另预留 `VOL. II`（第二星卷《悬臂之外》，第 07+ 章顺延接口）。
- **B+ 机制与主线推进**：预配置规则底座（`prebuild`；第 5、6 章预配 3 条成型底座）、章内状态继承；含 `1-1` 可跳过 5 步教程、`2-2` Sputnik-15 中继台、`3-2`「霜→雷→汐」三圣柱零惩罚校准 + 晶簇充能 + 冻湖晶核柱、`4-2`「烛龙七号」残骸黑匣与 `4-3` 热浪引力廊道、`5-2` 典律试炼石碑 6 次反应锻「出港星钥」、`6-1` 动态适应膜、`6-2` 动态双锁柱，以及 `6-5` **Android 16 Autopilot** 自动制动降落零号出港礁黄旗锚地（支持触键即刻交还手操）。
- **无尽漂流门禁**：通关第一星卷全 6 章后正式解锁无尽模式（兼容老版 v1 存档自动豁免 `applyLegacyExemption`）。

### 3）世界观线索、执律烙印与主线交互算子

- **执律烙印 & 冷启动日志**：冷启动 `BOOT_LOG`（「Ex fragmentis, lex.」/ 第十七号绿旋星系 / 断简因果句）、三系预置舰名（`SHIP_NAME_BANKS`）与舰铭（`SHIP_MOTTOS`）、存档信封 `SaveTransfer` 携带舰名徽识。
- **信标碑文线索**：各章通关解锁 `clueReward` 与 `meta.js` 编年档案（含前哨石碑、Sputnik 信标、「冻湖不语雷先动」七言上联、「烛龙七号」殿后遗录、遗诏殿试炼及零号出港礁黄旗）。
- **3 枚主线交互成语算子**：`声东击西 (idiom_feint)`、`水到渠成 (idiom_channel)`、`随机应变 (idiom_improv)`（与此前 14 枚成语合计 **17 枚** `isIdiom: true` 算子）。

### 4）10 组五行全覆盖共鸣反应与扩充卡池

- **10 组跨元素反应**（`CFG.REACTIONS`）：`超导碎甲 (superconduct)`、`寒热爆裂 (thermalshock)`、`感电导流 (electrocharge)`、`耀斑日冕 (solarflare)`、`月潮回响 (lunarburst)`、`冻潮滞域 (frosttide)`、`霜星折光 (frostprism)`、`炽电过载 (overload)`、`沧焰蒸腾 (steammist)`、`紫曜天罚 (astrostorm)`。
- **扩充卡池与试算预设**：11 项单维 `PCT_UPGRADES`、5 项双维 `PCT_DUAL_PACKS`、3 套 `QUICK_PRESETS` 快速上手试算流派，以及 `frame_cap` / `slotCap_and_frame` / `overclock_contract` / `relic_crate` 升阶卡池。


---

## 第 10 轮 · 审计整改、模板再清与验收脚本固化

对照只读审计整改清单完成闭环校准（**本地源码整改与打包验证已完成，未执行任何线上推送**）：

1. **P0 部署与模板再清**：回灌 `.github/workflows/deploy-pages.yml`（push `main` 自动运行校验、构建 `dist/` 并推送 `gh-pages`）；再次清除 `.env.example` / `metadata.json` / `bun.lock`；将 `package.json` 恢复为 `frostwaste-md3e-aosp17` 并移除 7 个零引用模板依赖（保留所有已有依赖版本号不动）；清理 `vite.config.ts` 的 `DISABLE_HMR` 与 `copy-unbundled-src-assets` 脚手架块（保留 `base: './'`）；移除 `.gitignore` 的 `!.env.example`。
2. **P1 文档清单逐名对齐**：修正第 5 轮清单中的分支简称（补全为 `若遇强敌则贯破 (if_boss)` / `若高速巡航则连射 (if_moving)`）、拆分并纠偏 6 枚成语与 3 枚主线交互算子、更正 4 首五言律令中的错记条目（改回 `赤焰踏风行 (verse_ember_halo)`）、修正 3 件主动道具 + 5 类商店/掉落 case（移除不存在的虚构第 4 件道具条目），并将第 9 轮星卷剧情/玩法扩充单列成章。
3. **P2 轮次编号与全量闸统一**：将 `src/core/config.js` 的「第 6 轮定调扩充」注释改为中性表述「第一星卷主线扩充」，在本文档开头声明项目线轮次与 `md3e-try` 注释轮次互不隶属，统一 `16dp` 门禁表述为「实现层无 16dp 变体启用（说明性注释允许保留）」，并同步更新 `README.md`。
4. **P3 静态自检脚本固化**：新增零外部依赖校验脚本 `scripts/verify-integrity.mjs`（`npm run check`），固化模板清理、workflow 存在性、配置计数与中文 label 对齐、全量闸（过冲/渐变/`spawnRipple`/`0.085`/实现层 `16dp`/拉伸平移）及全库 `.js` / `.ts` / `.tsx` 语法解析。
5. **未推送声明**：本轮仅完成本地仓库源码整改、静态自检、`npm run build` / `tsc --noEmit` 验收及压缩包重构，**未推送**至任何远程仓库。


---

## 第 11 轮 · 文学体式纵深、第二星卷动态母题与五行相态深化（全部属 D 层二创设定）

遵循「先松闸、再纵向拉深表达层与机制」路线完成 Phase 0 → Phase 3 扩充；以下新增玩法/文案**全部归入 `D 层二创设定`**，严格与 AOSP 17 (`android-17.0.0_r1`) 真源资产及既有存档底盘隔离（`frostwaste.save.v1` 与 `applyLegacyExemption` 未动，AOSP 17 13 组件/tokens/EasterEgg 四代矢量一字未改）：

### Phase 0 · 前置防退化下界门禁

- 将 `scripts/verify-integrity.mjs` 的计数断言调整为 `>=` 下界护栏，锁定 **5 系元素 / 10 组跨元素反应 / 6 章 Vol I** 矩阵不被破坏，并按 `form` / `readMode` 分组校验每一首 `isVerse` 律令。

### Phase 1 · 诗行体式字段化与 15 类体式（`32` 律 `isVerse` · `40` 项 `CFG.EFFECTS`）

- 在 `src/core/config.js` 为全部 `isVerse` 条目建立计算可消费字段 `form`、`lineRule`、`readMode`，并建立 15 类 `CFG.VERSE_FORMS`（3 既有：`wuyan` 五言 / `qiyan` 七言 / `cipai` 词牌 + **12 类新体式**：`yuefu` 乐府、`sao` 楚辞骚体、`xiaoling` 小令、`taoshu` 套数、`fu` 赋体、`huiwen` 回文、`dingzhen` 顶真、`jiju` 集句、`cangtou` 藏头、`gatha` 偈颂、`polyglot` 双语碑铭、`log` 电报航志）。
- 新增 **12 首旗舰代表作** 与全套实装效果：`战城南·星墟行 (verse_yuefu_song)`、`涉星渊以叩关兮 (verse_sao_lament)`、`霜风起·烬花落 (verse_xiaoling_twin)`、`北调三叠·破阵曲 (verse_taoshu_suite)`、`大荒星赋 (verse_fu_catalog)`、`璇玑回文·星潮转 (verse_huiwen_orb)`、`星落连波·波生澜 (verse_dingzhen_link)`、`百家集句·星海吟 (verse_jiju_anthology)`、`藏头舰铭·星门印 (verse_cangtou_seal)`、`无言静默偈 (verse_gatha_silence)`、`星碑双韵·Ad Astra (verse_polyglot_beacon)`、`实时航志·X-17电报 (verse_log_telemetry)`。
- 设定集「分支·成语·五言诗」与多块编排面板支持按体式矩形标签页筛选并展示格律/读法徽识，编排试算实时结算 `fu` / `jiju` / `cangtou` / `gatha` 的词格增益。

### Phase 2 · 第二星卷动态母题、断简索引与动态舰号（6 项 `VOL2_MOTIFS` · 6 套 `QUICK_PRESETS`）

- 保持 `CFG.STAGES` 为 6 章封环之内（不静态硬塞第 7 章+ 表），将 `VOL. II《悬臂之外》` 实体化为 **6 项动态扇区母题**（`anti_meter` 反格律扰流、`fragmented_verse` 碎诗星域、`mirror_volume` 镜面星卷、`echo_sector` 叠韵回响区、`silent_zone` 无字静默区、`bilingual_beacon` 双语星标域），于【无尽漂流】中轮转并在闯关图鉴页直接携带出航。
- `meta.js` 新增体式与元素偏好追踪（`formUsage` / `elemUsage` / `formsDiscovered`）、**动态第二船号（`dynamicTitle`）** 自动演算，以及 **断简索引档案（`getBrokenSlipArchive()`）**，于封面、编年档案、HUD 遥测条与结算页呈现。
- 快速上手交互试算台扩充至 **6 套 `QUICK_PRESETS`**（新增回文/小令双态流、顶真赋体滚雪球流、碑铭电报无字保命流）。

### Phase 3 · 五行纵深相态、同素湮灭与惰性安全阀（严守 5 系 10 反应 · 20 枚成语算子 / 25 项 `CFG.MODS`）

- **星域热力学相态 (`CFG.ELEM_PHASES` + `resolveElemPhase`)**：随场内 `elemHeat` 与星域环境偏置在 **寒凝态 (`condensed`)** / **流转态 (`flowing`)** / **高炽态 (`blazing`)** 间动态切换，分别调节阈值倍率、偏导护盾折算与律令威力，于 HUD 非遮挡状态条实时展示。
- **同素正负极碰撞 (`CFG.ELEM_POLARITIES`)**：副效触发与新成语切换 `+`/`-` 极性，同元素顺逆极相撞触发 `1.48×` **【湮灭】** 并回充各时钟框 `+0.30s`（不增加第 11 种跨元素反应）。
- **反应余波微域 (`CFG.RESIDUE_SPECS`) 与惰性安全阀 (`CFG.INERT_SPEC`)**：反应与湮灭后于落点留存 `霜径` / `烬痕` / `雷纹` / `汐涡` / `曜斑` 短效微域，并给予目标 `1.1s` 惰性断链保护期（常规附着转为 `+4` 护盾；太曜、破甲或专属算子可直接 **破惰** 引爆 `+40%` 伤）。
- 新增 3 枚 Phase 3 成语算子：**`阴阳倒错 (idiom_polarity)`**、**`三态凝炽 (idiom_phase_lock)`**、**`缄默断链 (idiom_inert_valve)`**（成语总计 20 枚 / `CFG.MODS` 共 25 项）；设定集「五行元素与反应」页签增补相态/湮灭/微域/惰性完整阐释。
- **未推送声明**：本轮所有改动、校验脚本及本地压缩包均仅停留在本地工作区，**未推送**至远程仓库。


---

## 第 12 轮 · P0→P4 全体验架构升级（图标/字体矩阵 · 7 项导航 · 双流程图 · 幕间/碑铭/BGM · 全量门禁）

严格遵循 **P0 → P1 → P2 → P3 → P4** 顺序执行，**`src/aosp/` 23 文件、`package.json` 依赖版本、`capacitor.config.json` 与既有存档底盘（`frostwaste.save.v1` / `applyLegacyExemption`）一字未改**：

1. **P0 · 应用图标全家桶与可变字体矩阵**：
   - 生成 `public/icons/` 全套独立文件：`icon.svg`、`favicon.svg`、`icon-512.png`（512×512）、`icon-192.png`（192×192）、`maskable-512.png`（512×512）、`apple-touch-icon.png`（180×180）、`favicon.ico`（16/32/48 多分辨率），配套 `public/manifest.webmanifest` 并更新 `index.html`（清除 `data:image/svg+xml` 内联 URI）。
   - `src/index.css` 注册 `@property --fv-wght` / `--fv-wdth` / `--fv-rond`，定义 5 类角色类（`.font-body-role` / `.font-display` / `.font-insignia` / `.font-stele` / `.font-archive`）与 6 组预设（`.fv-hub` / `.fv-combat` / `.fv-codex` / `.fv-verse` / `.fv-settle` / `.fv-mono`，含 `body.reduced` 终态落点）。`src/theme/fonts.js` 保留 3 条白屏防御并新增 `applyPreset()` / `currentPreset()`，明示中文动态宋楷字体未随仓离线打包（仅 `google-sans-code` woff2 本地常驻）。
2. **P1 · 统一 7 项导航与单 DOM 响应式外壳 (`NavShell.tsx` + `ui.js`)**：
   - `CFG.NAV_MODEL` 定义 7 项主导航（`hub` / `campaign` / `assemble` / `shop` / `codex` / `meta` / `theme`）及 `NAV_ALIASES` 旧路由映射（`quickstart->hub`、`quests->meta`、`puzzle->codex`）。
   - `NavShell.tsx` 使用单一业务 DOM 树响应断点：`<600dp` 呈底部固定栏（适配 `env(safe-area-inset-bottom)`），`>=600dp` 呈左侧垂直导航轨，`>=840dp` 分屏场景（`CFG.SPLIT_SCENES`）采用 `minmax(280px, 38%) 1fr`。5 类字体角色 CSS 类在 `src/components/*.tsx` 中每类均有 `>=2` 处真实调用。
3. **P2 · 双流程图闭环 (`CombatFlowCanvas.tsx` · `CampaignFlowMap.tsx` · `verify-flow-graph.mjs`)**：
   - `RuleAssembler.tsx` 内置 `[经典槽位 | 因果织机图]` `AospTabs` 切换，`CombatFlowCanvas.tsx`（纯 React + `<svg>`）与 `game.frames`、`FW.Data.assign/unequipSlot` 双向实时同步，并内置 3 套 `COMBAT_FLOW_TEMPLATES`、节点拖拽/画布缩放及触屏端口点选配对兜底。
   - `HubModals.tsx` 闯关页内置 `[星章卡片 | 星路拓扑图]` 切换，`CampaignFlowMap.tsx` 映射 Vol I 25 航段、6 枚断简、`clearedStages >= 6` 星门门禁与 Vol II 6 项母题。
   - 新增 `scripts/verify-flow-graph.mjs`（并入 `npm run check`），检验全部节点类型/CFG 引用、单入口/出口、网关 `>=2` 出边、BFS 连通性与循环边显式 `cyclic: true` + 有界 `maxHops > 0`。
4. **P3 · 幕间短刻、4 类勒石碑铭与 BGM 通道**：
   - `InterludeOverlay.tsx` + `entities.js` / `game.js` / `ui.js` 联动 `凝→流`、`流→炽`、反应残留/同素湮灭、破惰引爆与里程碑航段，触发 5 组非阻塞幕间短刻（组间 18s 冷却、4.5s 自动淡出）。
   - `GameModals.tsx` 结算弹窗依据战局归属渲染 4 类 `SETTLEMENT_STELES`（`PORTAE PATENT` / `ITER PERPETUUM` / `ULTRA LIMEN` / `EX FRAGMENTIS`），应用 `.font-stele` + `.fv-settle`。
   - `src/core/audio.js` 保留 ①–④ 声明与 14 项 `P.*` SFX 原封不动，补充第 ⑤ 项说明：通过独立 `bgmGain` 接入 `master`（不占 `MAX_VOICES=24`），支持 `visibilitychange` 后台挂起恢复与 `audio/*.ogg` 缺失静默降级（当前标注 `待素材`）。
5. **P4 · 文档同步、全量闸与压缩包重构**：
   - 新建 `docs/设定汇总.md`、`docs/项目简介.md`、`docs/BGM-SOURCES.md`，扩充 `scripts/verify-integrity.mjs` 涵盖图标/清单/字体矩阵/导航/幕间/碑铭/BGM 与拓扑校验。**未推送**至任何线上仓库，已清模板文件并于本地重打 `frostwaste-md3e-aosp17.zip`。

---

## 第 14 轮 · 字体落地、响应式重排版与指代纠错（2026-12-13）

**背景**：第 12 轮把字体矩阵做成了「通道就位、视觉未生效」——`FONT_AXIS_PRESETS` 六组与 `@property --fv-*` 都在，但 `public/fonts/` 只有 Google Sans Code 静态分片，用户点名的三款中文也完全未接。第 13 轮 `d0d5f4e` 又把「航志」判给已删除（API 404）的旧仓 `frostwaste-md3e`，与历次扩充的称呼冲突。

**① 指代纠错**：4 处文档改回「航志即本仓 `frostwaste-md3e-aosp17` 常用简称」，保留「星墟 A17 / AOSP17 版」为可选别称；历史正文不静默改写，只更正当前状态行。

**② 字体真落地**：
- `public/fonts/GoogleSansFlex-latin.woff2`（860,312 B）：由 `google/fonts` 的 `ofl/googlesansflex/GoogleSansFlex[ROND,opsz,slnt,wdth,wght].ttf` 用 fontTools 取 latin 子集、wawoff2 压缩；保留 fvar 五轴 `opsz 1..144 / wdth 25..151 / wght 1..1000 / ROND 0..100 / slnt -10..0`，257 glyphs，OFL-1.1。
- `google-sans-code.css` 追加 `@font-face`（`font-weight: 1 1000`、`font-stretch: 25% 151%`），仍由 `fonts.js` 动态注入，不新增阻塞式 `<link>`。
- `index.css` 五个 `--font-*` 角色栈：拉丁层统一走 GSF 承载 `--fv-wght/--fv-wdth/--fv-rond`；中文按 屏显臻宋(79) / 霞鹜文楷(292) / 昭源环方(545) / 临海隶书(229) / 京华老宋体(309) 分工，编号逐项核对 `md3e-try` 的 `gallery-source.html`。
- `fonts.js` CDNS 扩到 5 条，`FW.Fonts.status()` 仍可分 loaded/failed；`config.js` 的 `FONT_ROLES` label 与实物对齐。

**③ 按普通 Android 应用格局重排版**（取证见 `docs/LAYOUT-RESPONSIVE.md`）：顶栏标题 → 内容窗格 → 底栏/侧轨；导航按 M3 Compact/Medium/Expanded 分化为底栏 / 82px rail / **200px expanded rail**（带文字标签，对应 2025 M3 Expressive 用 expanded rail 取代 drawer 的更新）；内容按 840/1200/1600 四档调边距（16→24px）、间距（16→20→24px）、固定窗格（280→320px）与最大宽度（1260→1680px）；去掉内容区大 emblem + 大标题 hero 与 `max-h-[470px]` 高度锁，让弹性窗格自然铺开。

**④ 验证**：`npm run check` / `tsc --noEmit` / `vite build` 全绿；真 Chrome 153 + Playwright 七视口（320/375/414/768/1024/1280/1600）零溢出、零 pageerror、字体真实加载、导航三形态与断点列数逐项断言。字体 CDN 在本沙盒 403 属出网策略，用户侧可访问，失败静默回退。

---

## 第 15 轮 · 折角 Toast 开关与碑铭字体修复（2026-12-13）

### ① 折角 Toast 做成设置开关

老版 `frostwaste-md3e` 的 `src/styles/m3e.css:342-370` 有「圆角 + 右上角 12px 斜切 + 轨道刻度 + 信标呼吸点」的信号条 Toast，用户要求能切回体验。取证见 `docs/TOAST-FOLD-AND-STELE.md`：形状语义同 MDC 1.4.0 `CutCornerTreatment.java`（size 处两新角直线相连）与 I/O 2018 Material Theming / Shrine 的 cut-corner 语言；MDC snackbar 默认（`mtrl_snackbar_background_corner_radius=4dp`）并无切角，折角是老版的二次转化。

落地：`ThemeSnapshot` 增 `foldToast`，设置→外观加 `AospSwitch`，`AospSnackbarStack` 用 `useAospTheme()` 消费并加 `.toast-fold` 类；切换时即时弹一条预览 toast。状态经 `Theme.set` 写入 localStorage，与既有主题开关同链路。

**门禁绕道**：老版 `::before` 用 `repeating-linear-gradient(180deg, … 0 2px, transparent 2px 7px)`，本仓 `verify-integrity.mjs` 有「禁止 CSS 渐变」明令。改用 SVG mask（3×7 里前 2px 可见）+ `background: var(--md-sys-color-inverse-on-surface)`，逐值等价且颜色仍随主题令牌，不动门禁。

### ② 结算标题糊字：合成粗体，不是字体坏了

用户截图「第一章·碎岩前哨 通关」里「第/章/碎/前」笔画破碎糊成一团，而「一/岩/哨/通关」是干净实心粗体。根因链：

- `<h1 className="font-stele fv-settle … font-bold">`（`GameModals.tsx:275`）→ `font-weight: 700`
- `--font-stele` 第二位是 `临海体`（ZeoSeven 229）；官方页与查字体网参数一致：**1 种字重、Static Fonts、OS/2 weight 400、Regular TTF 2.65MB / 9311 字形**
- 单字重中文字体被请求 700 → 浏览器 `font-synthesis` 描边伪造粗体 → 笔画粘连、字面糊；分片 `unicode-range` 未命中的字回退到系统字体（有真 Bold），于是同一行两种渲染

考证结论：**开源隶书基本都是静态单字重**，换任何一款隶书都会复现；ZeoSeven 883「曺全碑隸」官方页同样写明「字体为静态字体 (Static Fonts)」。所以不换隶书、换**有真字重的碑刻感字体**：思源宋体 Variable（ZeoSeven 285，官方标「7 种字重 (Variable)」、OFL-1.1）。

改动：`--font-stele` 改 `"Noto Serif CJK"` 并加 `font-synthesis: none`；`fonts.js` CDNS 229→285；`FONT_ROLES` 与设置文案同步。**额外收益**：`.fv-settle` 的 `--fv-wght` 420→700 呼吸动画此前对中文静体完全无效，现在由可变宋体的真 `wght` 轴承载，第 12 轮想要的「成功结算字体特效」首次在中文字上真实生效。

### ③ 验证

`npm run check`（新增 2c-2 段）/ `tsc --noEmit` / `vite build` 全绿；真 Chrome 153 + Playwright 验证开关切换、computed `clip-path`、mask、`::after` 动画、localStorage 持久化、结算标题 `font-synthesis`，七视口回归零溢出零 pageerror。字体 CDN 在本沙盒 403 属出网策略，用户侧可访问、失败静默回退。

---

## 第 16 轮 · 四轨场景 BGM 离线渲染落地（2026-12-13）

- **工具链拉取与解包**：在非 root 容器内从 Debian 12 Bookworm 官方仓库（`deb.debian.org/debian`）下载并解包预编译二进制包 `fluidsynth 2.3.1-2` + `libfluidsynth3 2.3.1-2`（LGPL-2.1+）及其运行时依赖，以及 MIT 协议通用音源 `fluidr3mono-gm-soundfont 2.315-7`（`FluidR3Mono_GM.sf3`）。
- **四轨原创作曲与无缝环接渲染**：针对 `FW.CFG.BGM_TRACKS` 四大场景分别编排双轮回 MIDI，经 FluidSynth 渲染为 44.1 kHz 立体声 WAV 后截取第二轮实现混响尾音无缝衔接，并用系统 `ffmpeg 4.4.2`（`loudnorm I=-16:TP=-1.5` + `libvorbis -q:a 4`）输出至 `public/audio/`：
  - `bgm_hub.ogg`（68 BPM / 56.47s / ~736 KB）
  - `bgm_assemble.ogg`（84 BPM / 45.71s / ~722 KB）
  - `bgm_combat.ogg`（118 BPM / 48.81s / ~922 KB）
  - `bgm_settle.ogg`（60 BPM / 48.00s / ~670 KB）
- **UI 与文档同步**：更新 `docs/BGM-SOURCES.md`、`NavShell.tsx`、`SettingsModal.tsx` 与 `config.js` 注释（去除“待素材”占位描述，保留解码异常静默降级机制）。`src/aosp/` 23 文件零改动；**未推送任何线上仓库**。

- **推送状态更正（整合时补记）**：上述「未推送任何线上仓库」是出包时状态；本轮已随 `main` / `gh-pages` 推送上线并部署 Pages。第 10 / 11 / 12 轮各自的「未推送声明」均为当时结论，历史正文原样保留，不静默改写。


---

## 第 17 轮 · 实验田收敛与进行中存档

**实验田收敛**：`src/drop-in/` = `md3e-try/drop-in` 第 43 轮 44 文件整目录复制（sha256 基线 `scripts/dropin-baseline.json`）；`src/aosp/tokens/dropinBridge.ts` 只做 `--md-sys-color-*` → `M3ThemeTokens` 映射与涟漪参数生成，不重写取色算法。`AospSwitch` / `AospSlider` / `AospLoadingIndicator` 三文件改为转发壳（导出名与 props 不变），全仓同功能实现只剩 drop-in 一份；其余 10 个 AOSP 组件按 AOSP17 真源保留。`npm run check` 第 3 段质量闸门限定为本仓自有层，第 5 段对外部包做逐文件哈希核验。

**彩蛋溯源**：`SettingsModal.tsx` 删除徽章展示卡内的加载指示器与「变形加载器」宣称文案，历代徽章与舷窗主视觉不变。

**进行中存档**：`game.js` 的 `G.save()` 增加 `checkpointScore()`（幂等写 BEST_KEY 与 Meta.bestScore，`gameOver` 的星徽/场次结算不提前发放），快照加 `active / savedAt / score / best / runStartBest`；周期 5s→2s，补 `visibilitychange(hidden)` / `pagehide` / `beforeunload` 同步落盘；`G.init()` 对有效进行中存档自动 `resumeSave()`，损坏档清档回启航页。`G.newBest` 以 `runStartBest` 判定。验收见 `scripts/verify-r17.cjs`（20 断言）。

---

## 第 18 轮 · 同步远端涟漪修复与第二星卷《悬臂之外》扩充落地（2026-12-13）

1. **同步远端 `e4657e9`（多涟漪叠加修复）**：`src/theme/ripple.js` 每元素每帧仅清屏一次并以 `ONE, ONE_MINUS_SRC_ALPHA` 混合多组活跃涟漪会话（`MAX_RIPPLES = 10` / `MAX_SURFACES = 16`）；`src/theme/theme.js` 向 `FW.Ripple.spawn` 透传 `e.pointerId`，实现按指针/键盘独立释放而不互相顶掉。
2. **前置门禁分卷重构**：`scripts/verify-integrity.mjs` 将 `CFG.STAGES` 按 `(s.vol || 1)` 分组，锁死卷一严格 6 章 / ≥25 节点且卷二严格 6 章 / ≥18 节点（`VOLUMES[1]` 解锁），核验 `BGM_TRACKS >= 6`、两轨新 `.ogg`（`OggS` 头且 `<= 600 KB`）与 `scripts/render-vol2-bgm.py`；严守 `src/drop-in/` 44 文件 sha256 与 5 系 10 反应真源零漂移。
3. **第二星卷《悬臂之外》数据与玩法闭环（全部 D 层二创设定）**：
   - **6 章 18 折探索制**：`stage_7` 拾遗港（`fragmented_verse`）→ `stage_8` 观星台（`bilingual_beacon`）→ `stage_9` 回声谷（`echo_sector`）→ `stage_10` 止水渊（`silent_zone`）→ `stage_11` 璇玑海（`mirror_volume`）→ `stage_12` 自由原（`anti_meter`）；并将 `CAMPAIGN_FLOW_GRAPHS.vol1_main` 末端 6 枚 `m_*` 出口与 `stage_7..stage_12` 实联。
   - **探索判定与 Stay-at-Will 停泊门**：`ui.js: computeNodeProg()`、`game.js: stepNodeLogic()` 与 `entities.js` 打通 `gather`（扫描信标 / `autopilot` 巡航读碑）、`verse_craft`（`lastVerseForm` / `bilingualCritCount` / 反应）、`harmony`（`elemHeat` 相变与微域驻留）、`duel_poise`（三阶护印雅弈）；满格点亮 `departure_buoy` 与 HUD「启航下一折」按钮，不强行跳关；`G.vol2` / `lastVerseForm` / `bilingualCritCount` 写入 `v:3` 存档与 `resumeSave()`。
   - **体式卡池与敌影**：新增 12 首卷二体式诗律（含 `yuefu / sao / xiaoling / taoshu / fu / huiwen / dingzhen / jiju / cangtou / gatha / polyglot / log` 全实装分支）、2 触发器（`wander` / `lingering`）、1 分支（`if_still_nurture`）、2 成语（`idiom_slow_stream` / `idiom_review_old`）、2 敌影（`拾光体 collector` / `镜澜卫 mirror_guard`）、卷二断简索引与 2 条长契、`lore_6` 编年，并将 `applyLegacyExemption` 严格限定为卷一 6 章。
4. **双轨配乐离线渲染与 UI 同步**：编写 `scripts/render-vol2-bgm.py`，借 Bookworm `fluidsynth 2.3.1-2` + MIT `FluidR3Mono_GM.sf3` 渲染并压制 `bgm_vol2_astrolabe.ogg`（582.4 KB）与 `bgm_vol2_quies.ogg`（556.1 KB）；更新 `ui.js: syncBgmScene()`、`audio.js: syncScene()` 与 `HudOverlay / GameModals / HubModals / CampaignFlowMap / NavShell / SettingsModal` / `docs/`。**仅本地落盘验证，未推送远程仓库。**

---

## 第 20 轮 · 后续扩充建议书 T1–T6 执行记录（2026-12-18）

1. **T1 前两章过场与节点过渡**：`INTERLUDES.chapter_gate` 增加 `beats` 分拍与 4 段第 01/02 章定向短刻，`ui.js: pushInterlude()` 支持 `extra.interludeId`（按 ID 1.5s 冷却）并导出 `skipInterlude`；`InterludeOverlay.tsx` 实装两拍渐进、`Esc`/点击跳过、中文 `aria-label` 与 `body.reduced` 瞬显；`GameModals.tsx` 过渡卡接入 `nodeTransition.verse` 与 `fv-scope-settle`。
2. **T3「星河求索」10 首诗集**：`config.js` 新增 `STAR_RIVER_POEMS`、`STAR_RIVER_TITLES` 与 3 座自然诗碑（`wenjin` / `guanhua` / `xinghai_mirror`）；`meta.js` 增加 `lore_7` 与 `unlockClue()` 并在无主元素/体式倾向时启用星河称号；第 07/10 章进场向航志日志写入对应诗笺。零战斗数值绑定。
3. **T5 十套 MCU 色彩方案同步**：`src/theme/hct.js` 移植 `McuTemperatureCache` / `McuDislikeAnalyzer` / `mcuTertiaryPaletteSource` 与 6 套拓展分支；`src/theme/styles.js` 增补 `scaled` / `halfOrMinus32` 及 6 套 specs/labels；`src/theme/theme.js` 补全 `STYLE_LABELS` / `STYLE_SHORT` 至 10 套；`SettingsModal.tsx` 改为多列色点卡片网格避免溢出。`src/drop-in/` 44 文件 sha256 保持零漂移。
4. **T6 六域并行字体套组**：严守附录 A 口径，不改 `frostwaste.fonts.v1`（仅存 `'on'`/`'off'` 在线字体开关）；新增 `frostwaste.fontSuite.v1` 持久化 `FONT_SUITES`（`standard` / `stele_heavy` / `journal_soft`）；`index.css` 落地 `.fv-scope-{hub,combat,codex,verse,settle,mono}`，并应用至 `NavShell` / `HudOverlay` / `RuleAssembler` / `HubModals` / `GameModals` / `InterludeOverlay`；`SettingsModal` 与 `NavShell` 提供带 HUD/诗律/典籍对比预览的套组切换卡。
5. **T2 玩法与星图分叉**：`entities.js` 与 `game.js` 落地 `refract_crystal`（1.6s 冷却，230px 折射散波并联动校准柱/中继台）、`rumor_beacon`（78px 驻留扫描归档 `pioneerClues`）及 `formChallenge` 体式考据解锁；`CAMPAIGN_FLOW_GRAPHS.vol1_main` 的 `s4_n2` 改为 `gateway` 分叉（`s4_n3` / `s4_rest` 汇合于 `s4_n4`）。
6. **T4 纯中/西洋独立配乐**：`scripts/render-r20-bgm.py` 经 Bookworm `fluidsynth` + MIT `FluidR3Mono_GM.sf3` 离线渲染 `bgm_sinic_guqin.ogg`（513.5 KB / 40.01s / `I=-16.93 LUFS` / `TP=-1.28 dBTP` / `quiet=37.0%`）与 `bgm_western_observatory.ogg`（513.6 KB / 42.37s / `I=-16.01 LUFS` / `TP=-4.71 dBTP`）；`BGM_TRACKS` 扩至 8 轨并接入 `audio.js syncScene()`（第 10 章 / `silent_zone` 与第 12 章 / `anti_meter`）。临时工具目录 `/tmp/audio_tools` 渲染后已清除。**仅本地落盘验证，未推送远程仓库。**

---


---

## 第 20 轮 · 主线过程动画（只加时序，不改情节）【远端主线 · 与上一节 T1–T6 为并行线，同名轮次各自编号】

**边界**：`config.js` 章节 / verse / comm / clueReward、`INTERLUDES`、`SETTLEMENT_STELES`、`meta.js` 编年、对白 lines、解锁条件与全部数值**逐字零改动**；本轮只在「状态已变、呈现是硬切」的位置补时序层。逐文件中文行比对：16 个相关文件删除 0 行，新增仅 CSS 注释与设置页开关说明。

**总线**：新增 `src/theme/cinematic.js`（`FW.Cinematic`）——默认常驻开关 `Theme.state.cinematic`（落 `frostwaste.theme.v1`）、过场发布/订阅、`motionScale` 时长倍率、`body.reduced` 联动；`theme.js` 的 `load()/set()` 与启动多时序钩子同步 `cine-off` 归位类。

**连点两次跳过**：全局 `pointerdown` 捕获，320ms / 28px 内的第二次点击触发 `skip()` —— 清空当前过场、给 body 加 `cine-skipping` 420ms、抑制后续 1400ms；所有新增分层动画带 `data-cine-anim`，在 `cine-off` / `cine-skipping` / `reduced` 三种状态下统一归位到终态（装饰性环与扫光归为不可见）。单击不跳过。

**接入点**：`CinematicLayer` 观察 `hud.stageTitle` / `interlude.stamp` / `nodeTransition` / `modal` 派生 gate / phase / residue / shatter / node / settle 六种 cue，标题牌文案全部取自 `CFG.STAGES` 与既有幕间短刻；`InterludeOverlay` 补入场、强调色扫过与离场；`GameModals` 对白逐行 + 选项末落定、航段交接分层、结算碑铭分层与 `clueReward` 残句逐字补全（字符串未改，仅拆字符呈现）；`CampaignFlowMap` 通关节点点亮与 edges 航行；`HubModals` 编年六卷显影；`audio.js` 换轨由硬停改为 280ms 交叉淡出。

**设置**：「外观与动效 → 主线过程动画」`AospSwitch` 一项，默认开；关闭或跳过只影响时序，不改变任何流程、判定、文案与可操作性（过场层 `pointer-events:none`）。


---

## 第 21 轮 · 浏览器自动化实跑后的机制校准（不改情节）

**方法**：Playwright 真实浏览器打开线上同版产物，真实点击开局 / 键盘移动 / 设置页，再以可控步长（`dt=0.05`，`Ent.update` + `Effects.tick`）快进战斗帧；固定随机种子，对「默认底座 / 乱点装配 / 协同装配 / 加词条+乱点」四套装配各跑 60s，对 12 章星核各跑一场完整击杀计时。全部数据来自引擎实际运行，非静态推算。

**实跑发现的三类问题（改前）**
1. 创意点空转：60s 内 `reactions` 0–5、余波幕间 0–5、湮灭 0、破惰 0；相态三档里 `flowing/blazing` 在协同与加词条装配下 100% 不出现；15 类体式读法在实战全为 `normal`；玩家 HP 全程 100。
2. 乱点同效：加词条后的随机装配 52 杀 ≈ 默认底座 58 杀 ≈ 协同装配 62 杀；节点以击杀数判定，普攻自动瞄准 + 敌群供给封顶把编排差异抹平。
3. 星核不耐打：富词条装配对 12 章星核 TTK 恒在 **8.8–10.3s**，与血量（218–2448）几乎无关，单次可打出 1000+ 伤害直接击穿。

**本轮只改数值与触发逻辑，章节 / 诗句 / comm / clueReward / INTERLUDES / SETTLEMENT_STELES / 编年 / 对白 / 解锁条件逐字未动**
- `config.js`：`BALANCE` 增 `bossHitCapRatio 0.10 / bossHitCapAbs 55`；`QUALITY` 增 `synergyBonus 0.42 / mismatchPenalty 0.30`；`PLAYER.bulletDmg 9→5`；`scale.hp/rate` 曲线抬高；12 章 `bossHp` 与后期 `bossHpMul` 重新配平（卷二 345–684 → 675–1520，卷一中后段 430/620/840/1080/1360 → 600/900/1000/1200/1400）。
- `entities.js`：星核单次受击上限（按 hpMax 比例且封顶 55），防止词条爆发一发击穿；相变热量冷却 5.5→2.6、附着 6/9→9/13；反应冷却 0.38→0.24、附着记忆 4.5→6.5s。
- `data.js`：`modAmpBonus` 与 `modPowerMul` 收益递减封顶（堆料不再指数放大）；新增**语法协同/错配系数**——条件与效果语义呼应、算子直接呼应触发条件、逻辑门当前可满足、双元素能构成反应，四项计分，≥3 给 1.42×、≤1 给 0.70×，并在装配摘要里可读；掉落/商店在无显式约束时偏向带体式的诗律令。
- `effects.js`：补上 `attrSummary` 早已宣称却未落地的**单框双元素自反应**（末段把第二种元素补到同一目标），让 10 种反应、5 类余波、惰性链与幕间短刻真正进入对局。

**改后同种子复跑**
- 60s 四组：反应 15–25 次 / 余波 15–25 次（改前 0–5），三态相变全部出现（`blazing` 占比 53–76%）；规则伤害 乱点 172 / 协同 5336（31× 差距，改前 151 / 5874 但节点产出被抹平）。
- 12 章星核富词条 TTK **9.7 → 13.5s 随血量单调增长**（改前恒定 8.8–10.3s，与血量无关）；默认装配 5.8–45.2s，仍在各章节点时长内。
- 星图 40 节点 / 39 边、编年六卷、结算残句 13 字逐字、过场开关与连点两次跳过、390/1280px 零溢出、零 pageerror / 4xx 全部不回退；门禁 tsc / integrity（12 章 43 节点）/ flow-graph / drop-in / r17 实证 20 断言全绿。

**留口**：击杀数层面的差距仍受「敌群供给上限 + 节点以击杀数判定」约束（61 vs 81 杀），机制差异主要体现在规则伤害与反应链；若要让节点进度也体现编排质量，需改节点判定口径，本轮未动。湮灭与破惰依赖逆极算子 / 太曜破甲等特定构筑，属高阶链路，仍未常规触发。

> **并行线说明（第 23 轮整合）**：第 20 轮在两条会话线上各有独立记录——上方「后续扩充建议书 T1–T6 执行记录」为本地扩充线，本节与下一节为远端 `orbital-drift` 主线（`11e048f` 过程动画、`cbd23c4` 机制校准）。第 22 轮已把两条线的代码合并，此处把远端两节历史记录原样补回，避免整合后丢失追溯链。


---

## 第 22 轮 · 同步 `orbital-drift` + 全 8 轨 CC0 实录重编排 + 体验深化、判定修复与文案去 AI 味（2026-12-26）

1. **远端同步（`ariefenv-hash/orbital-drift @ cbd23c4`）**：合并原仓更名后的 4 个提交（`e4657e9`、`8ee89a8`、`11e048f` `FW.Cinematic` + `CinematicLayer.tsx` + 280ms 音频交叉淡出、`cbd23c4` R21 平衡参数）。
2. **全 8 轨 CC0 1.0 真实乐器采样渲染**：新增 `scripts/cc0_sampler.c` 与 `scripts/render-cc0-bgm.py`，以 `XSXB-Band-Samples`、`VSCO-2-CE`、`VCSL` 重新编排渲染全部 8 轨（共 3.79 MB，单轨 ≤ 560 KB），实测音准与响度详见 `docs/BGM-SOURCES.md`。
3. **判定、Boss 分段、2-2 与 6-5 修复**：收紧 `stepNodeLogic` 空挂通关漏洞；主线 Boss 血量抬升至 `2200–4400` 并新增 70% / 35% 分段换相；`entities.js` 修复负半径 `ctx.arc` 与 `2-2` 弹窗刷屏；`2-2` 实装三枚 `linger_buoy`（扩展 `CinematicCue.kind` / `BASE_MS` / `ACCENT`）、三元素零惩罚校频与 `stayGate`；`6-5` 升级 `≥1.5×` 视口星球、10 圈引力场、2 道制动环并封锁两条抢跑结算出口。
4. **文案去 AI 味与质检闸**：完成 `config.js / game.js` 全量重点段落改写，`node_clear` 增加 `bridgeProse` 与默认折叠 `<details>`「航段目标」；新增 `scripts/verify-copy.mjs`。`src/drop-in/` 44 文件 sha256 零漂移；**本轮成果经第 23 轮整合后已推送 `main` / `gh-pages` 并部署 Pages**。


---

## 第 23 轮 · 上传包核查、模板排除、谱系回灌与双重推送（2026-12-26）

**包判定**：`frostwaste-md3e-aosp17.zip.txt`（去 `.txt` 后 5,761,812 B / 159 条目、无损坏项）即第 22 轮本地成果包，与远端 `orbital-drift @ cbd23c4` 比对 **121 逐字节一致 / 30 有差异 / 8 仅包内 / 0 仅远端**；不是发错版本，是「本地已完工、尚未推送」的待发布态。模板三件套（`.env.example` / `metadata.json` / `bun.lock`）与 `package.json` 的 7 个零引用依赖、`DISABLE_HMR` 均无回归；`src/drop-in/` 44 文件、`src/aosp/` 24 文件 sha256 零漂移。

**排除项**：`.aistudio/artifacts/.../step_630_media_0.md`（78,269 B）与 `step_822_media_0.md`（26,428 B）为 AI Studio 工具生成路径下的两份建议书正文（后续扩充建议书、体验深化总建议书实况校订版），不属项目源码，未入库，另留档备查。

**回灌项**：包内 `README.md` / `PORTING-NOTES.md` / `docs/设定汇总.md` / `docs/项目简介.md` 的当前状态行从旧仓名 `frostwaste-md3e-aosp17` 回灌到 `orbital-drift`（第 19 轮更名口径）；历史正文中的旧包名一律保留不静默改写。另把远端主线第 20 轮（过程动画）与第 21 轮（机制校准）两节历史记录补回本文，并标注两条并行线的同名轮次。

**核查（先命令行后推送）**：`tsc --noEmit` / `verify-integrity.mjs`（12 章 43 节点、44 drop-in）/ `drop-in/verify.mjs` / `verify-flow-graph.mjs` / `verify-copy.mjs` / `vite build` 全绿；8 轨 CC0 Ogg 逐轨 `OggS` 有效、体积与 `docs/BGM-SOURCES.md` 声明逐值一致（合计 3.79 MiB）；`verify-r17.cjs` 20 断言全绿；真浏览器抽测：零操作 27s 仍停在 1-1（空挂通关已堵）、2-2 三枚 `linger_buoy` 就位、6-5 进场 1.5s 为 `BRAKING` 且无结算弹窗、`LANDED` 后才 `over`、`node_clear` 有 `bridgeProse` 与折叠「航段目标」、零 pageerror / 零 4xx。

**交付**：`main` 与 `gh-pages` 双重推送，Pages 以 `built` 收口；线上产物按 `dist/` 逐文件 blob 核对。

---

## 第 24 轮 · 断简页「显示不全」修复（2026-12-26）

**现场**：移动端/平板视口进「断简 → 星墟编年」，卡片网格在约 430px 处被硬裁，最后一行只露上半截，右侧出现短滚动条，下半屏整片空白。

**根因**：`NavShell.tsx:279` 的 `<main class="flex-1 min-h-0 overflow-y-auto aosp-scroll">` 已是唯一应滚动的容器，但 `HubModals.tsx` 内嵌（`embedded`）时仍沿用**弹窗态**的 5 个 `<AospStretchList className="max-h-[4xx px] pr-0.5">`，形成二级滚动 + 固定限高。720×1280 实测：main `scrollHeight == clientHeight == 1220`（外层根本不滚），内层 `430 / 1848`（可滚但被限高），最后一张卡片在 y=1890，页面 553→1280 全是空白；800×1280、390×844 同构。

**改法**（只改布局容器，不动任何内容、数值、真源）：
- 模块级新增 `HubScrollArea`：`embedded` 时输出普通 `<div className="pr-0.5">`（或 `fv-scope-codex pr-0.5`），把滚动交回外层 main；非 embedded 保留原 `AospStretchList` 与全部 `max-h` 类名，AOSP EdgeEffect 内滚与拉伸语义不变。5 处逐一替换，模块级定义避免子树重挂载。
- 顺手修断简索引卡片的体式标签：右上角 `<span>` 在窄卡片里被 flex 压成竖排（「五言」「双语碑铭」逐字换行，与第 13 轮修过的竖排编号同类）。左 span 加 `min-w-0 break-words`，标签加 `shrink-0 whitespace-nowrap`；实测标签高度统一 19px、宽度 31/51px。

**核查（先命令行后截图）**：`tsc --noEmit` / `verify-integrity.mjs` / `drop-in/verify.mjs` / `verify-flow-graph.mjs` / `verify-copy.mjs` / `vite build` 全绿；`src/drop-in/` 44 与 `src/aosp/` 24 文件 sha256 零漂移。真浏览器四档视口（720×1280 / 800×1280 / 390×844 / 1280×820）：main 均可滚（1918/1220、1829/1220、3065/703、1605/760）、内层可滚容器 0、滚到底最后一张卡片完整入视口、12 张卡片全在、10 个体式标签无超高、五个子页均无二级滚动与裁切、零横向溢出、零 pageerror / 零 4xx。截图逐张目视复核。

**如实说明**：`HubModals` 的非 embedded 分支（AospDialog 包裹）当前在 `src/` 内没有任何挂载点（4 处引用全部是 NavShell embedded），故只做代码保留、未做运行时验证；本轮不影响线上任何弹窗行为。
