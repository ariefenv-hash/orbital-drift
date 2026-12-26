# 星墟 · 轨道航志 —— 场景背景音轨清单（BGM Sources）

> **第 22 轮全量 CC0 实录重编排声明**：本仓 `public/audio/` 全部 **8 轨**可无缝循环 Ogg Vorbis（`.ogg`）背景音乐已统一由 **GitHub 上公开、无版权争议的 CC0 1.0 Public Domain 真实乐器多采样录音**重新编排并离线渲染（彻底替代此前 FluidSynth SF3 合成音色，消除高音区合成器露馅感）。全部渲染工具均为仓内自包含脚本：`scripts/cc0_sampler.c`（4 点 Hermite 重采样 + 立体声 Freeverb 厅堂混响 + 双轮回无缝循环 + 软限幅）与 `scripts/render-cc0-bgm.py`（并发下载 + 8 首全新编曲 + `ffmpeg` 双遍线性 `loudnorm=I=-16:TP=-2.2` → `libvorbis`）。**全部单轨 ≤ 560 KB，总体积 3.79 MB**，零商业版权素材、零外部运行时依赖、SF3 / 临时采样缓存不随仓入库。

---

## 音轨注册表（唯一真源：`src/core/config.js` → `FW.CFG.BGM_TRACKS`）

| 轨道 ID | 曲名 | 绑定场景 | 文件路径 | CC0 实录乐器编配 | 时长 / 体积 | 状态 |
|---|---|---|---|---|---|---|
| `bgm_hub` | 航港静候 · Ad Portum | 锚礁 / 星路 / 断简 / 烙印 / 星象 | `public/audio/bgm_hub.ogg` | 竖琴 / 立式钢琴 / 大提琴 / 圆号（68 BPM） | 43.64s · 526.2 KB | **已实装（CC0 实录）** |
| `bgm_assemble` | 织律幽思 · Textura Legis | 织律 / 星尘行商 | `public/audio/bgm_assemble.ogg` | 拨弦大提琴 / 断奏小提琴 / 单簧管 / 钟琴（84 BPM） | 46.83s · 559.4 KB | **已实装（CC0 实录）** |
| `bgm_combat` | 星墟巡航 · Cursus Stellatus | 实时星域航行战斗 | `public/audio/bgm_combat.ogg` | 弦乐群 / 圆号 / 长笛 / 竖琴高能合奏（118 BPM） | 50.53s · 417.7 KB | **已实装（CC0 实录）** |
| `bgm_settle` | 刻碑归港 · Stela Finis | 战局结算碑铭页 | `public/audio/bgm_settle.ogg` | 立式钢琴 / 大提琴 / 洞箫 / 钟琴（60 BPM） | 49.66s · 435.4 KB | **已实装（CC0 实录）** |
| `bgm_vol2_astrolabe` | 璇玑拾遗 · Astrolabium | 第二星卷第 07 / 08 / 11 章及对应母题无尽 | `public/audio/bgm_vol2_astrolabe.ogg` | 古筝 / 竖琴 / 长笛 / 钟琴镜像卡农（72 BPM） | 50.53s · 431.3 KB | **已实装（CC0 实录）** |
| `bgm_vol2_quies` | 止水重韵 · Quies et Echo | 第二星卷第 09 章 | `public/audio/bgm_vol2_quies.ogg` | 立式钢琴 / 手钟 / 洞箫留白回声（64 BPM） | 51.43s · 499.5 KB | **已实装（CC0 实录）** |
| `bgm_sinic_guqin` | 松风止水 · Guzheng & Xiao | 第二星卷第 10 章及 `silent_zone` 无尽母题 | `public/audio/bgm_sinic_guqin.ogg` | 纯中式 E 羽五声：古筝 / 洞箫 / 木鱼（60 BPM） | 48.89s · 514.6 KB | **已实装（CC0 实录）** |
| `bgm_western_observatory` | 子夜天文台 · Nocturne | 第二星卷第 12 章及 `anti_meter` 无尽母题 | `public/audio/bgm_western_observatory.ogg` | 纯西洋 F Lydian 三拍子：竖琴 / 钢琴 / 圆号 / 单簧管（68 BPM） | 42.35s · 493.9 KB | **已实装（CC0 实录）** |

---

## CC0 1.0 真实采样库来源与许可证溯源

1. **XSXB-Band-Samples** — `https://github.com/sparklecatta-lang/XSXB-Band-Samples`
   - 协议：**CC0 1.0 Universal（Public Domain Dedication）**（已核对仓内 `LICENSE`）
   - 使用乐器：`guzheng`（古筝，15 个音区）、`xiao`（洞箫，19 个音区）
   - 音高核验：标准 MIDI 音高（`oct_offset = 0`）
2. **VSCO 2 Community Edition (VSCO-2-CE)** — `https://github.com/sgossner/VSCO-2-CE`
   - 协议：**CC0 1.0 Universal（Public Domain Dedication）**
   - 使用乐器：`harp`（竖琴，23）、`piano` Upright Nr1（立式钢琴，13）、`flute`（长笛，10）、`clarinet`（单簧管，11）、`cello`（大提琴，13）、`cello_pizz`（拨弦大提琴，13）、`violin`（小提琴，11）、`violin_spic`（断奏小提琴，11）、`horn`（圆号，8）
   - 音高核验：经自相关测频，`harp` / `piano` 为标准 MIDI（`oct_offset = 0`），管弦乐器组按 Yamaha C3=60 标定（`oct_offset = 1`）
3. **Versilian Community Sample Library (VCSL)** — `https://github.com/sgossner/VCSL`
   - 协议：**CC0 1.0 Universal（Public Domain Dedication）**
   - 使用乐器：`glock`（钟琴，6）、`chimes` / `vibe` Hand Chimes（手钟，19）、`woodblock`（木鱼，2）
   - 音高核验：`Hand Chimes` 实测偏高 1 个八度，已在渲染清单中按 `oct_offset = 1`（`+12` 半音）修正。

---

## 离线渲染与编码规范

- **采样器与编排脚本**：`scripts/cc0_sampler.c`（`gcc -O2 -lm` 编译）+ `scripts/render-cc0-bgm.py`
- **编码与响度均衡**：`ffmpeg 4.4.2`（`libvorbis -q:a 3.5`，44100 Hz 立体声，双遍线性 `loudnorm=I=-16:TP=-2.2`）
- **实测响度与真峰值**：全 8 轨 `I = -15.99 ~ -16.16 LUFS`，`TP = -1.33 ~ -3.38 dBTP`，无缝循环无削波。
- **运行期交叉淡入淡出**（`src/core/audio.js`）：每轨独立增益节点，`0.28s` 线性淡出 / `0.65s` 线性淡入，与 24 声道合成 SFX 隔离；解码异常时静默降级至 `fallback`。
