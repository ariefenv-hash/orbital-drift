# 星墟 · 轨道航志 · ORBITAL DRIFT（AOSP 17 版）

> **基准铁律**：一切参照按 AOSP `android-17.0.0_r1` 的 Kotlin / Java / XML 真源；
> 官方 Web 版（`@material/web`、官网曲线表）已为浏览器做过取舍，**只作旁证**；
> 类原生系统实现可作同源验证，冲突以 AOSP 17 为准。

> **仓库别称（第 14 轮更正）**
> - **「航志」即本仓** `ariefenv-hash/orbital-drift` 的常用简称，线上 https://ariefenv-hash.github.io/orbital-drift/ ；亦可称「星墟 A17」/「AOSP17 版」。（第 19 轮仓库更名：英文仓名 `orbital-drift`；原 `frostwaste-md3e-aosp17` 由 GitHub 重定向）
> - 第 13 轮曾把「航志」判给 `frostwaste-md3e`，**该判断有误**：该旧仓已于 2026-12-06 删除（API 返回 404），不再作为相邻仓存在；本对话与历次扩充一直以「航志」称呼本仓。
> - 「星墟 · 轨道航志 / ORBITAL DRIFT」是**游戏作品名**（D 层设定），「航志包 / 航志宋韵」是仓内功能与字体编排名，均非仓库别称。

来源：用户上传 `frostwaste-md3e-aosp17.zip`（历史初版 67 条目；上一审计包 77 条目；第 12 轮包 92 条目；第 15 轮线上 main 95 文件；**本第 16 轮包 99 条目**）。本仓为**排除模板 + 按原码补齐**后的版本。

> **仓库谱系（第 15 轮删除旧仓后更正）**：历史兄弟仓 `frostwaste-md3e` 已于 2026-12-06 删除（API 返回 404），**本仓 `ariefenv-hash/orbital-drift` 是 frostwaste 系唯一权威源**，不存在「与既有仓相互独立、未覆盖、未合并」的相邻仓关系。第 15 轮曾修正此句，第 16 轮包从旧模板带回，此处再次更正。

## 排除的模板

`.env.example`（AI Studio / GEMINI_API_KEY / APP_URL）、`metadata.json`（小程序元数据）、
`bun.lock`（模板锁）；`package.json` 中 7 个 0-import 依赖、`vite.config.ts` 的
`DISABLE_HMR` 与 `copy-unbundled-src-assets` AI Studio 脚手架块一并清理。
**所有保留依赖的版本号一个未动**（Vite 8.3.0 / TypeScript 7.0.2 / esbuild 0.25.0 等原样）。
> 当前状态：该部分曾在后续导出包复现模板回归，已于第 10 轮重新完成全量清理（详见文末第 10 轮及 `PORTING-NOTES.md` 第 10 轮）。

## 按 AOSP17 补齐的偷工减料

| 项 | 原包 | 补齐后 |
|---|---|---|
| 动效曲线 | 8 处自创 `cubic-bezier(0.2,1.2/1.3,0.4,1)` 过冲 | AOSP `ExpressiveMotionTokens` emphasized decelerate `cubic-bezier(0.05,0.7,0.1,1)`，单调收束 |
| 弹入形态 | `translateY + scale(0.96)` 形状与位移错拍 | 淡入 + 12px 微移，无缩放 |
| 涟漪声明/实现 | 头部仍写「CSS radial-gradient 近似 RippleShader」，且留一套 `spawnRipple` 空壳 fallback（`.m3-ripple` 无样式定义） | 删空壳，全应用唯一走 `ripple.js` 的 WebGL2 真移植；声明改 AOSP17 真源 |
| 取色声明 | 写「分块哈希近似 QuantizerWsmeans+Score」 | 实际 `dynamic-color.js` / `hct.js` 已是真管线，声明改正 |
| 阴影 | 多层叠加复古硬边 | 单层极淡（用户「可一定程度保留」），层级仍以 `surface-container-*` 为主 |
| 渐变 | —— | **未新增任何渐变**；既有画布暗角与 2D 降级粒子保留 |
| base | 无，Pages 子路径会 404 | `base: './'` |

其余 AOSP17 真源资产**原样保留、一字未改**：`aospTokens.ts`（ShapeTokens / Expressive & Standard
MotionTokens / Switch / Slider / ConnectedButtonGroup / FloatingToolbar / WavyProgress / EasterEgg
Colors + SpringSimulation.kt 求解器）、12 个 AOSP 组件、`ripple.js`（450/375/7000ms、2.3、2.1、
MAX_RIPPLES、premultipliedAlpha、dispose 不丢上下文）、`hct.js`、`landroid*` 四代矢量、
`visibleEnemyColor` 可见性兜底、`on-*` 去色相黑字、存档 FNV-1a + 写入锁、Monet 四级降级、
航志宋韵字体本地化、Capacitor 插件与 APK 配置。

完整对照见 `PORTING-NOTES.md`。

## 运行 / 部署

```bash
npm install --legacy-peer-deps   # 仅绕开 vite8 与显式 esbuild ^0.25 的 peer 校验，不降级任何版本
npm run dev
npm run build                    # dist/，base './' 适配 Pages 子路径
```

push `main` 由 `.github/workflows/deploy-pages.yml` 构建并把 `dist/` 推到 `gh-pages`。

## 白屏根因修复（实测抓到）

CI 产物在手机 390 / 桌面 1280 无头 Chromium 下 `#root` 为空、canvas 0、按钮 0，
控制台 `Cannot read properties of null (reading 'contrast')`。

链路：`useAospTheme()` 在组件初始化期调 `readThemeSnapshot()` →
`T.contrastText()` → `T.canvas.contrast`；而 `T.canvas` 只在 `T.build()` 里赋值，
`FW.boot()` 又在 React `useEffect` 之后才执行 → 首帧必崩。

修复：`theme.js` 的 `contrastText()` 对 `T.canvas` 做空值防御并返回占位对比度，
`aospTokens.ts` 的 `readThemeSnapshot()` 再包一层安全取值。修复后两档视口正常渲染。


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
`node --check` 全部 .js 通过（现行验收脚本见 `npm run check` / `PORTING-NOTES.md` 第 10 轮）。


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

## 第 5 ~ 11 轮摘要（完整逐项对照见 `PORTING-NOTES.md`）

> **轮次编号说明**：本仓第 1~11 轮仅指本项目整合线，`src/theme/{fonts,hct,motion,ripple}.js` 注释中的第 25/29/30/32/37/39 轮源于 `md3e-try` 上游源码，两者互不隶属。

- **第 5 轮（玩法与拖拽装配扩充）**：合入 `crit` / `move` / `item` 触发器、`if_boss`（若遇强敌则贯破）/ `if_moving`（若高速巡航则连射）/ `if_chain_alt`（双律并行真门）3 逻辑分支、6 枚成语算子（`idiom_bounce` / `idiom_thunder` / `idiom_mirror` / `idiom_phoenix` / `idiom_orbit` / `idiom_edge`）、4 首五言律令（`verse_nova_star` / `verse_frost_blade` / `verse_volt_cage` / `verse_ember_halo`）、3 件主动道具（`reaction_core` / `astral_prism` / `tide_mirror`）与 5 类商店/掉落 case，以及 `RuleAssembler` 跨设备拖拽强化。
- **第 6 轮（Android 彩蛋真源矢量化）**：引入 `patchDrawables.ts` + `PatchVector.tsx`、`platlogoPaths.ts`（95 条 A17 PlatLogo 路径）、`landroidCanvas.ts` DOMMatrix 真源归一化与 10 条 `Assets.kt` 行星纹理。
- **第 7 轮（A16/A17 原生三层补齐与主驾舱装点）**：`patchDrawables.ts` 扩至 12 层，重绘 `A16PatchEmblem` 与 `A17PatchEmblem`，加入 17 颗 `starfield` 舷窗旋转圈与双色推进焰/支架/面罩高光等飞船细节。
- **第 8 轮（AOSP 17 官方 `android-17.0.0_r1` 真源复核与设置页 A17 去重）**：通过 BFSU/TUNA/USTC 镜像确认 12 层 patch XML、95 条 platlogo、10 条纹理均与官方 `r1` 逐值一致；设置页仅保留 1 处 A17 圆形舷窗主视觉。
- **第 9 轮（第一星卷《初航断句 · 封环之内》剧情与卡池扩充）**：实装 6 章 25 航段（`1-1` ~ `6-5`）与 `VOL. II` 预留、预配置底座、无尽漂流 6 章解锁门禁与老档自动豁免、执律烙印舰名系统、10 组五行跨元素共鸣反应、共 20 首多格律诗律（五言 12 / 七言 3 / 词牌 3 / 楚辞 1 / 天文双语 1）、17 枚成语算子（含 `idiom_feint` / `idiom_channel` / `idiom_improv`）及 Android 16 Autopilot 巡航着陆机制。
- **第 10 轮（审计整改、模板再清与验收脚本固化）**：回灌 `.github/workflows/deploy-pages.yml`，再次清理 `.env.example` / `metadata.json` / `bun.lock` 与 `package.json` / `vite.config.ts` / `.gitignore` 模板残留（所有保留依赖版本不动），修正 `PORTING-NOTES.md` 第 5 轮错漏条目并对齐全量闸口径，新增零外部依赖静态校验脚本 `scripts/verify-integrity.mjs`（`npm run check`）。**未推送任何线上仓库**。
- **第 11 轮（Phase 0→3 诗律体式、第二星卷母题与五行相态纵深 · 全属 D 层二创设定）**：`verify-integrity.mjs` 调整为下界门禁（严守 **5 系元素 / 10 组反应 / 6 章 Vol I**）；新增 **15 类 `CFG.VERSE_FORMS`** 与 12 首旗舰诗律（共 **32 首 `isVerse` 律令 / 40 项 `EFFECTS`**）并赋能 `readMode` 计算钩子；实体化 `VOL. II` **6 项动态扇区母题**、`6 套 QUICK_PRESETS`、断简索引档案与动态第二船号 `dynamicTitle`；落地 **凝/流/炽热力学相态、`+`/`-` 同素【湮灭】、5 种残留微域与 1.1s 惰性安全阀** 及 3 枚纵深成语算子（成语总计 **20 枚** / `CFG.MODS` 25 项）。**未推送任何线上仓库**。
- **第 12 轮（统一架构升级：图标与字体矩阵 · 7 项自适应导航 · 双流程图闭环 · 幕间/碑铭/BGM 通道）**：
- **第 14 轮（字体真落地 + 普通 Android 应用格局重排版 + 指代纠错）**：本地化 Google Sans Flex 可变字体（latin 子集 / wght·wdth·ROND 五轴，OFL-1.1），接入昭源环方(545) / 临海隶书(229) / 京华老宋体(309) 三款中文并逐款落 `--font-*` 角色；导航按 M3 断点分化为底栏 / 82px rail / 200px expanded rail，内容按 840/1200/1600 四档调整边距、间距、固定窗格与最大宽度；去掉内容区大图标 + 大标题 hero 与 470px 高度锁；更正第 13 轮把「航志」误判给已删旧仓的指代约定。详见 `docs/LAYOUT-RESPONSIVE.md`。
- **第 15 轮（折角 Toast 可切换 + 碑铭字体修复）**：设置→外观新增「折角信号条 Toast」开关，1:1 复刻老版 12px 斜切 + 轨道刻度 + 信标点（刻度用 SVG mask 绕开禁渐变门禁），状态随主题持久化；结算大标题的糊字根因是临海隶书(229)只有 Regular/400 单字重、被 `font-bold` 合成粗体，改用思源宋体 Variable(285，7 档真字重) 并加 `font-synthesis: none`，同时让 `.fv-settle` 字重呼吸动画首次在中文生效。详见 `docs/TOAST-FOLD-AND-STELE.md`。
- **第 16 轮（四轨场景 BGM 离线渲染落地）**：从 Debian Bookworm 官方仓库下载预编译 `fluidsynth 2.3.1-2` 与 MIT 协议 `FluidR3Mono_GM.sf3` 音源，将 4 首原创作曲渲染并通过 `ffmpeg libvorbis` 输出至 `public/audio/bgm_{hub,assemble,combat,settle}.ogg`（双轮回截取实现混响无缝循环）；同步更新 `docs/BGM-SOURCES.md` 与界面音轨状态文案。**原包标注「未推送任何线上仓库」，本轮已完成推送状态更正**；下方第 12 轮 P3 的「`待素材`」占位亦由本轮 4 轨实装结清（历史正文保留原貌）。
  - **P0 图标与字体矩阵**：落地 `public/icons/` 全套 7 枚独立图形文件（`icon.svg`、`favicon.svg`、`icon-512.png`、`icon-192.png`、`maskable-512.png`、`apple-touch-icon.png`、`favicon.ico`）与 `public/manifest.webmanifest`，`index.html` 移除 inline SVG data URI；新增 `FONT_ROLES` × 5 / `FONT_AXIS_PRESETS` × 6 与 `@property --fv-wght/--fv-wdth/--fv-rond`（诚实声明：仅 `Google Sans Code` 本地常驻，中文宋楷字体仍在线按需加载/离线回退系统栈）。
  - **P1 统一 7 项导航（`NavShell.tsx`）**：整合 `<600dp` 底部栏 / `>=600dp` 侧轨 / `>=840dp` 双栏分屏（`minmax(280px, 38%) 1fr`），覆盖 `锚礁 hub` / `星路 campaign` / `织律 assemble` / `行商 shop` / `断简 codex`（含秘钥解密第 5 子页）/ `烙印 meta`（含悬赏长契）/ `星象 theme`（单一业务 DOM 树，兼容旧别名）。
  - **P2 双流程图闭环**：纯 React + `<svg>` 实现 `CombatFlowCanvas.tsx`（与 `game.frames` 双向同步 + `[经典槽位 | 因果织机图]` 切换）与 `CampaignFlowMap.tsx`（Vol I 25 航段 + `clearedStages >= 6` 门禁 + Vol II 母题），由 `scripts/verify-flow-graph.mjs` 执行拓扑闭合校验。
  - **P3 幕间短刻、碑铭与 BGM 通道**：新增非阻塞 `InterludeOverlay.tsx`（5 组 18s 冷却短刻）、结算 4 类 `SETTLEMENT_STELES` 碑铭与 `audio.js` 独立 `bgmGain` 音轨层（`.ogg` 文件当前标注 **`待素材`**，缺失时静默降级）；新增 `docs/设定汇总.md`、`docs/项目简介.md`、`docs/BGM-SOURCES.md`。`src/aosp/` 23 文件零改动；**未推送任何线上仓库**。


---

## 第 17 轮 · 实验田收敛 / 彩蛋加载圈移除 / 进行中自动存档

用户反馈三点：把实验田组件贯彻到本仓；历代彩蛋徽章下方多出一个加载圈；无尽模式拿高分后被误删浏览器后台，重开时「本次不算数」。

### 1. 贯彻实验田（消除双实现）

- 整目录复制 `md3e-try/drop-in` 第 43 轮自包含包 **44 文件**到 `src/drop-in/`，与 sandtrix-vite / 墨影玄刃同一真源（`dynamicColor.ts` sha256 `656c9557…`）。
- 新增 `src/aosp/tokens/dropinBridge.ts`：把本仓 `--md-sys-color-*` 角色摊成实验田组件的 `M3ThemeTokens`，并生成同一套 framework 涟漪参数。本仓 `theme/dynamic-color.js` + `hct.js` 仍负责 AOSP17 真源取色，**不重新实现色彩算法**。
- 三个有同源等价实现的组件改为**转发壳**，导出名与 props 不变，调用点零改动：
  `AospSwitch` → `AospExpressiveSwitch`、`AospSlider` → `AospExpressiveSlider`、`AospLoadingIndicator` → `M3LoadingIndicator`。
  其余 10 个 AOSP 组件（Button / ButtonGroup / Card / Dialog / Tabs / Snackbar / WavyProgress / FloatingToolbar / ColorOptionTile / StretchList）在实验田包内无等价实现，按 AOSP17 真源原样保留。
- 闸门：`scripts/dropin-baseline.json` 记录 44 文件 sha256，`npm run check` 第 5 段逐文件比对，任何本地漂移即红；`npm run check:dropin` 跑包内零依赖自检。质量闸门（禁用过冲 / 渐变 / 近似空壳）限定为**本仓自有实现层**，外部同源包按自身闸门 + 哈希基线管理。

### 2. 彩蛋溯源区去掉加载圈

`SettingsModal.tsx` 的「Android 14–17 宇宙彩蛋」卡里删掉 `<AospLoadingIndicator size={40} />`，文案不再宣称「变形加载器」；A17 舷窗主视觉与 A14–A16 历代徽章、胶囊飞船照旧。

### 3. 进行中自动存档与自动续玩

- `G.save()` 现在写 `active / savedAt / score / best / runStartBest`，并调用 `checkpointScore()`：把当前分数**幂等**写进 `frostwaste.best.v1` 与 `Meta.state.bestScore`。不提前发放星徽、不累加 `totalRuns`，避免与 `gameOver()` 正式结算双计；`G.newBest` 改以 `runStartBest` 判定，新纪录提示不失真。
- 落盘周期 5s → **2s**；补 `visibilitychange(hidden)` / `pagehide` / `beforeunload` 三个同步 flush 钩子（移动端杀后台常不给 beforeunload，hidden 先到）。
- `G.init()` 检测有效进行中存档即**自动 `resumeSave()` 直接进入对局**，不再要求手点「继续上一局航程」；损坏档 try/catch 兜底回启航页并清档。主动新开一局路径保留。
- 验证：Playwright `scripts/verify-r17.cjs` **20 断言全绿**，含「未结算即写入最高分」「hidden/pagehide 强制落盘」「关闭页面后新会话直接进入无尽对局且航时延续」「最高分仍被记录」「仍可主动新开一局」。回归：主题引擎 14 项、两档视口、战斗 60fps 均全绿。

**如实留口**：收敛后 JS bundle 908KB → 993KB（gzip 294KB → 322KB）、CSS 31.5KB → 55.6KB，是引入实验田三个组件与 Tailwind 扫描包内类名的代价；上一轮评估的拆包建议优先级相应更高。`AospSwitch` 的 `id`、`AospSlider` 的 `showValueBubble` / `disabled`、`AospLoadingIndicator` 的 `className` 在转发壳里做了等价映射或忽略，现有调用点未使用这些可选位。

---

## 第 18 轮 · 远端涟漪叠加修复同步 + 第二星卷《悬臂之外》六章与双轨配乐落地

- **同步远端视觉修复（`e4657e9`）**：合入 `src/theme/ripple.js` 与 `src/theme/theme.js` 的 AOSP 多指涟漪叠加与按 `pointerId` 选择性释出修复（`MAX_RIPPLES = 10`、`MAX_SURFACES = 16`、`ONE, ONE_MINUS_SRC_ALPHA` 多会话叠加）。
- **第二星卷《悬臂之外》实装（第 07～12 章 · 18 折探索航段 · 全部属 D 层二创设定）**：
  - 按 `VOL2_MOTIFS` 六母题建章：`第 07 章 拾遗港 (fragmented_verse)` → `第 08 章 观星台 (bilingual_beacon)` → `第 09 章 回声谷 (echo_sector)` → `第 10 章 止水渊 (silent_zone)` → `第 11 章 璇玑海 (mirror_volume)` → `第 12 章 自由原 (anti_meter)`，每章三折推进（`gather` 拾遗校准 / `verse_craft` 体式共鸣 / `harmony` 火候调谐 / `duel_poise` 雅弈破印）。
  - 新增「无倒计时四象限探索 + Stay-at-Will 停泊门」、`autopilot` 信标巡航扫读、12 首新体式旗舰律令（44 律 `isVerse` / 52 项 `EFFECTS`）、2 触发器（`wander` / `lingering`）、1 分支（`if_still_nurture`）、2 成语（`idiom_slow_stream` / `idiom_review_old`）、2 慢旅敌影（`拾光体` / `镜澜卫`，全库 12 族），并将 `G.vol2` / `lastVerseForm` / `bilingualCritCount` 纳入 `v:3` 自动存档与续玩链；`applyLegacyExemption` 仍严格限定于卷一 6 章。
- **卷二双轨配乐离线渲染**：新增无依赖脚本 `scripts/render-vol2-bgm.py`，以 Debian Bookworm 预编译 `fluidsynth 2.3.1-2` + MIT `FluidR3Mono_GM.sf3` 离线渲染 `public/audio/bgm_vol2_astrolabe.ogg`（72 BPM · ~582 KB）与 `public/audio/bgm_vol2_quies.ogg`（64 BPM · ~556 KB），单轨严格 `<= 600 KB`；同步更新 `scripts/verify-integrity.mjs` 分卷下界门禁（严守 `src/drop-in/` 44 文件零改动）。**当前仅完成本地工作区构建与验证，未推送远程仓库。**

---

## 第 20 轮 · 星河求索诗集、前两章过场、十套配色同步、六域字体套组、场景机关分叉与纯中/西洋双轨配乐

- **T1 前两章过场节奏优化**：新增第 01/02 章 4 段定向过场（`il_gate_s1_start` / `il_gate_s1_mid` / `il_gate_s2_beacon` / `il_gate_s2_boss`），`InterludeOverlay.tsx` 支持两拍渐进呈现（`body.reduced` 瞬时完整呈现）、点击/`Esc` 跳过与中文 `aria-label="跳过本段过场动画"`；`node_clear` 过渡卡同步接入诗句 `nodeTransition.verse` 与 `fv-scope-settle`。
- **T3「星河求索」10 首纯审美诗集**：在 `FW.CFG.STAR_RIVER_POEMS` 补齐 10 首对齐既有 `VERSE_FORMS` 的无战斗绑定诗篇，新增 3 座结算碑铭（`wenjin` / `guanhua` / `xinghai_mirror`）、3 段平静探索过场（`il_river_1..3`）、卷七编年（`lore_7`）与 `STAR_RIVER_TITLES` 动态称号。
- **T5 配色引擎 4 → 10 套 MCU 变体**：从只读真源 `src/drop-in/aosp/{monetStyleSpec,dynamicColor}.ts` 将 `McuTemperatureCache` / `McuDislikeAnalyzer` 与 6 套拓展变体（`monochromatic` / `rainbow` / `fruit_salad` / `fidelity` / `content` / `cmf`）同步到 `src/theme/{hct,styles,theme}.js`；`SettingsModal.tsx` 改为自适应多列网格展示全部 10 套方案，**`src/drop-in/` 零改动**。
- **T6 六域联动字体分化**：保持 `frostwaste.fonts.v1` 严格为 `'on'`/`'off'` 在线字体开关语义；新增独立键 `frostwaste.fontSuite.v1` 持久化 `FONT_SUITES`（`standard` / `stele_heavy` / `journal_soft`），在 `src/index.css` 落地 6 个并行作用域类 `.fv-scope-{hub,combat,codex,verse,settle,mono}` 并覆盖主导航、HUD 数值/日志、织律编排、典籍与结算弹窗，默认首屏即可见多域字重/字宽对比。
- **T2 玩法深化**：新增可击中散波并连锁校准柱的 `refract_crystal`（折射晶簇）、偏航拾遗 `rumor_beacon`（传闻浮标）与 `formChallenge` 体式考据挑战（经 `Meta.unlockClue()` 写入 `pioneerClues`），并在 `CAMPAIGN_FLOW_GRAPHS.vol1_main` 将 `s4_n2` 升级为 `gateway` 分叉节点（通往 `s4_n3` 高风险冲关 / `s4_rest` 低压修整，汇合于 `s4_n4`）。
- **T4 纯中式 / 纯西洋独立双轨配乐**：新增独立脚本 `scripts/render-r20-bgm.py`，以 Debian Bookworm `fluidsynth` + MIT `FluidR3Mono_GM.sf3` 离线渲染 `public/audio/bgm_sinic_guqin.ogg`（60 BPM 纯 E 羽五声 · 513.5 KB · 37.0% 静默留白）与 `public/audio/bgm_western_observatory.ogg`（68 BPM 3/4 F Lydian · 513.6 KB），`BGM_TRACKS` 扩至 8 轨并接入 `audio.js syncScene()`（第 10 / 12 章与对应无尽母题）。**全部内容仅在本地构建验证，未推送远程仓库。**

---

## 第 22 轮 · 远端同步（`orbital-drift`）+ 全 8 轨 CC0 实录重编排 + 体验深化、判定修复与文案去 AI 味

- **远端仓库更名与同步**：已核对并合并远端 `ariefenv-hash/orbital-drift`（原 `frostwaste-md3e-aosp17`，`main @ cbd23c4`）的 4 个增量提交（涟漪 10 会话叠加、`FW.Cinematic` + `CinematicLayer.tsx` + 280ms BGM 交叉淡出、R21 平衡参数）。
- **全 8 轨 CC0 1.0 真实乐器采样重新编排**：新增 `scripts/cc0_sampler.c` 与 `scripts/render-cc0-bgm.py`，采用 `XSXB-Band-Samples`（古筝/洞箫）、`VSCO-2-CE`（竖琴/立式钢琴/长笛/单簧管/弦乐/圆号）与 `VCSL`（钟琴/手钟/木鱼）三套 CC0 1.0 实录库重新渲染 `public/audio/bgm_*.ogg`（共 **3.79 MB**，单轨 ≤ 560 KB，实测 `I=-15.99~-16.16 LUFS`、`TP=-1.33~-3.38 dBTP`），详见 `docs/BGM-SOURCES.md`。
- **判定与缺陷修复**：收紧 `stepNodeLogic` 空挂计时过关漏洞；抬升 1–6 章与卷二 Boss 血量并实装 **70% / 35% 血量分段机制**（协同 `bossHitCapRatio`/`bossHitCapAbs`）；修复 `2-2` 卡死、负半径 `ctx.arc` `pageerror` 与驻留期 `REWARD_KILL_STEP` 弹窗刷屏。
- **第 2 章慢旅三段小景与第 6 章结尾星球推进**：`2-2` 新增 3 枚暗语浮标（非阻塞 `linger` cue）、3 种不同元素零惩罚校频与 `stayGate` 停泊确认（`spawnMul: 0.25`）；`6-5` 将 `landing_reef` 放大至 `≥1.5×` 视口纹理星球 + 10 圈引力场 + 2 道制动环 + 黄旗，同时收束 `landing_reached` 与 `nodeTime >= 11` 双结算抢跑出口。
- **文案去 AI 味与质检闸**：按十条红线清理 `config.js / game.js` 中的元信息穿帮、机制古诗混写、广告吹嘘词、感叹号轰炸与语域割裂；取消 `pushLog` 复读 `objective`，`node_clear` 改为散文承接句 `bridgeProse` + 默认折叠「航段目标」；新增 `scripts/verify-copy.mjs` 静态质检闸。**严守 `src/drop-in/` 44 文件 sha256 零漂移，未执行 `git push`。**

