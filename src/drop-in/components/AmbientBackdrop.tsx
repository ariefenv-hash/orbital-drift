"use client";
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Eraser, ImagePlus, Loader2, Palette, RotateCcw } from '../icons';
import {
  argbFromHex,
  contrastRatioHex,
  extractWallpaperSeeds,
  Hct,
  hexFromArgb,
  hexWithAlpha,
  M3ThemeTokens,
  sanitizeDegreesDouble,
} from '../aosp/dynamicColor';
import {
  buildSchemePreviewColors,
  THEME_STYLE_LABELS,
  type ThemeStyleName,
} from '../aosp/monetStyleSpec';
import { AospExpressiveSlider } from './AospExpressiveSlider';
import { AMBIENT_PRESET_ID, COLOR_PRESETS, LabConfigState } from './InteractiveLab';
import { withBasePath } from '../lib/publicPath';

/* ============================================================================
 * AmbientBackdrop —— Monet HCT 动态取色与风格引擎（全站唯一配色栏）
 * 【第 34 轮改判（用户指令：「直接按照压缩包里的那个样式单独单干」）】
 *  - 视觉构造 1:1 采纳上传包 aosp17-md3e-source 的 AmbientBackdrop.tsx
 *    （左栏：壁纸预览 + 内置壁纸三预设 + 上传 + Score 候选色 + 预设种子 +
 *      重置；右栏：ColorScheme.java 主题风格 ThemePicker 预览球 +
 *      Monochrome 单色开关 + Tonal 层级 + WCAG 2.1 AA 对比度审计）。
 *  - 三合一旧态（第 33 轮）拆除：SeedColorPicker.tsx（种子圆点/四风格按钮组）
 *    与 ThemePickerPreviewBall.tsx（独立预览球卡）删除——种子圆点与取色器
 *    作为「吸收参数」并入本卡左栏（工作纪律：强项互补、同页禁止平行配色
 *    预览），预览球视觉即本卡右栏，不再单设组件。
 *  - 内置壁纸三张（上传包 src/assets/images 原文件）：Pixel Botanical /
 *    Mineral Terracotta / Indigo Prism —— 经 withBasePath 从 public/wallpapers
 *    提供，点选即执行 MCU 提取并将 Score #1 应用为全站种子（包版 applyFirst
 *    行为），同时铺为全站背景（本仓既有能力，包版无背景层）。
 *  - 数据线仍为本仓权威源（冲突裁决只认原始源码）：
 *    · buildSchemePreviewColors（src/aosp/monetStyleSpec.ts）= ThemePicker
 *      ColorProvider.kt L246-311 getLight/DarkColorPreview 四色映射（accent1×2
 *      + accent2 withLStar 85/35 + accent3）；风格清单 = ColorProvider.kt
 *      L71-74 styleList 四风格（TONAL_SPOT/SPRITZ/VIBRANT/EXPRESSIVE，第 25
 *      轮 tmp/tp17 磁盘取证）。
 *    · 第 43 轮（配色方案拓展）：上一轮「上游包 STYLE_ORDER 另有
 *      rainbow/fruit_salad 二风格，本仓 buildM3Theme 未接线故不并入」的
 *      限制已消除——本轮把 MCU 全量 10 变体（monochromatic/rainbow/fidelity/
 *      content/fruit_salad/cmf）按 material-color-utilities @ e7dd2e6 的
 *      ColorSpec2021.java L1283-1466 与 SchemeCmf.java L61-90 逐值接进
 *      buildSchemePalettes，预览圆亦由 THEME_STYLE_SPECS 同步拓展；
 *      与 sandtrix-vite 第 11 轮两仓同源。前 4 项 A13 CoreSpec 基线数值
 *      一字未动，后 6 项为 MCU 生成器全量变体（非 ThemePicker 四选项），
 *      Web 端无 Android overlay 权限门禁。「可点且全站主题真切换」成立。
 *    · Monochrome 开关接线 LabConfigState.isMonochrome（第 34 轮新增独立布
 *      尔，undefined 时回落 presetId 自带语义），buildM3Theme options.isMonochrome
 *      已在 resolveTheme 全链路生效。
 * ============================================================================ */

export interface WallpaperPreset {
  id: string;
  label: string;
  src: string;
}

/** 上传包 src/assets/images 内置壁纸三张（原文件名可考据） */
export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'botanical',
    label: 'Pixel Botanical',
    src: '/wallpapers/wallpaper_pixel_botanical_1795891822621.jpg',
  },
  {
    id: 'mineral',
    label: 'Mineral Terracotta',
    src: '/wallpapers/wallpaper_mineral_terracotta_1795891822585.jpg',
  },
  {
    id: 'indigo',
    label: 'Indigo Prism',
    src: '/wallpapers/wallpaper_indigo_prism_1795891822833.jpg',
  },
].map((p) => ({ ...p, src: withBasePath(p.src) }));

interface SeedCandidate {
  label: string;
  hex: string;
  desc: string;
}

interface AmbientBackdropProps {
  config: LabConfigState;
  onConfigChange: React.Dispatch<React.SetStateAction<LabConfigState>>;
  theme: M3ThemeTokens;
}

const LS_KEY = 'aosp-ripple-port/ambient';

/** 第 43 轮：4 项 ThemePicker styleList + 6 项 MCU 全量变体（见头注） */
const STYLE_ORDER: ThemeStyleName[] = [
  'tonal_spot', 'spritz', 'vibrant', 'expressive',
  'monochromatic', 'rainbow', 'fidelity', 'content', 'fruit_salad', 'cmf',
];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function compressImage(src: string): Promise<string> {
  const img = await loadImage(src);
  const maxW = 1280;
  const scale = Math.min(1, maxW / img.width);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.85);
}

/**
 * MCU QuantizerWsmeans (CIELAB) + Score.score() 提取至多 4 个壁纸种子候选，
 * 外加 HCT 色相衍生（±180° 互补 / +120° 三分）。
 */
async function extractCandidatesFromSrc(src: string): Promise<SeedCandidate[]> {
  const img = await loadImage(src);
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = Math.max(1, Math.round((64 * img.height) / img.width));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const { data } = ctx.getImageData(0, 0, c.width, c.height);

  const seeds = extractWallpaperSeeds(data, 4);
  const candidates: SeedCandidate[] = seeds.map((hex, i) => ({
    label: i === 0 ? 'Score #1' : `Score #${i + 1}`,
    hex,
    desc: 'MCU QuantizerWsmeans + Score.java 评分排序提取的壁纸种子色',
  }));

  if (seeds.length > 0) {
    const baseHct = Hct.fromInt(argbFromHex(seeds[0]));
    const chroma = Math.max(36, baseHct.chroma);
    const comp = Hct.from(sanitizeDegreesDouble(baseHct.hue + 180), chroma, 50);
    const triadic = Hct.from(sanitizeDegreesDouble(baseHct.hue + 120), chroma, 50);
    candidates.push(
      {
        label: 'HCT +180°',
        hex: hexFromArgb(comp.toInt()),
        desc: '基于 CAM16 HCT 色相旋转 +180° 推导的均衡高对比种子色',
      },
      {
        label: 'HCT +120°',
        hex: hexFromArgb(triadic.toInt()),
        desc: '基于 CAM16 HCT 色相旋转 +120° 推导的三分色方案',
      },
    );
  }

  return candidates.slice(0, 6);
}

export const AmbientBackdrop: React.FC<AmbientBackdropProps> = ({
  config,
  onConfigChange,
  theme,
}) => {
  const [activeWallpaper, setActiveWallpaper] = useState<string>(WALLPAPER_PRESETS[0].src);
  const [candidates, setCandidates] = useState<SeedCandidate[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [backdropSrc, setBackdropSrc] = useState<string | null>(null);
  const [blur, setBlur] = useState(18);
  const [darken, setDarken] = useState(0.45);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // fixed 背景层宿主：位于全站拉伸形变层之外（App.tsx #stretch-portal-host）。
  // Android 语义：拉伸作用于滚动视图，壁纸不参与拉伸；同时避免 transform 破坏
  // position:fixed（含 transformed 祖先时 fixed 会改挂到该祖先）。
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setPortalHost(document.getElementById('stretch-portal-host'));
  }, []);

  // 恢复 localStorage：上传壁纸压缩图 + 模糊/压暗（内置壁纸不持久化，
  // 刷新后回默认纯色背景；saved.src 存在即重铺背景并重放候选）
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        src?: string;
        blur?: number;
        darken?: number;
      };
      if (saved.src) {
        setBackdropSrc(saved.src);
        setActiveWallpaper(saved.src);
        extractCandidatesFromSrc(saved.src)
          .then((found) => {
            if (found.length > 0) {
              setCandidates(found);
              onConfigChange((prev) => ({
                ...prev,
                wallpaperSeeds: found.map(({ label, hex, desc }) => ({ name: label, hex, desc })),
              }));
            }
          })
          .catch(() => {
            /* ignore */
          });
      }
      if (typeof saved.blur === 'number') setBlur(saved.blur);
      if (typeof saved.darken === 'number') setDarken(saved.darken);
    } catch {
      /* ignore corrupted storage */
    }
  }, []);

  const persist = useCallback(
    (src: string | null, nextBlur: number, nextDarken: number) => {
      try {
        const payload: Record<string, unknown> = { blur: nextBlur, darken: nextDarken };
        if (src && src.length < 4_000_000) payload.src = src;
        else if (src) payload.src = undefined;
        localStorage.setItem(LS_KEY, JSON.stringify(payload));
      } catch {
        /* storage full */
      }
    },
    [],
  );

  const runExtraction = useCallback(
    async (src: string, applyFirst: boolean) => {
      setExtracting(true);
      try {
        const list = await extractCandidatesFromSrc(src);
        setCandidates(list);
        // 铁律 4 挂接点：种子候选发布到全局 config（wallpaperSeeds 结构为
        // {name,hex,desc}，name = 展示 label），禁止另建平行输入
        onConfigChange((prev) => ({
          ...prev,
          wallpaperSeeds: list.map(({ label, hex, desc }) => ({ name: label, hex, desc })),
        }));
        if (applyFirst && list.length > 0) {
          // 包版行为：点选壁纸即把 Score #1 应用为全站种子
          onConfigChange((prev) => ({
            ...prev,
            presetId: AMBIENT_PRESET_ID,
            customAccentHex: list[0].hex,
            customAccentLabel: list[0].label,
          }));
        }
      } catch {
        setCandidates([]);
      } finally {
        setExtracting(false);
      }
    },
    [],
  );

  // 首次挂载：对默认壁纸只提取候选（applyFirst=false），不自动改种子
  useEffect(() => {
    void runExtraction(activeWallpaper, false);
  }, []);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      const compressed = await compressImage(reader.result);
      setActiveWallpaper(compressed);
      setBackdropSrc(compressed);
      persist(compressed, blur, darken);
      void runExtraction(compressed, true);
    };
    reader.readAsDataURL(file);
  };

  const handlePresetClick = (wp: WallpaperPreset) => {
    setActiveWallpaper(wp.src);
    setBackdropSrc(wp.src);
    persist(null, blur, darken);
    void runExtraction(wp.src, true);
  };

  const clearBackdrop = () => {
    setBackdropSrc(null);
    setActiveWallpaper(WALLPAPER_PRESETS[0].src);
    void runExtraction(WALLPAPER_PRESETS[0].src, false);
    try {
      localStorage.removeItem(LS_KEY);
    } catch {
      /* ignore */
    }
  };

  const resetTheme = () => {
    // 工程默认种子（COLOR_PRESETS[0] Material Indigo）+ tonal_spot + 单色关
    onConfigChange((prev) => ({
      ...prev,
      presetId: COLOR_PRESETS[0].id,
      customAccentHex: undefined,
      customAccentLabel: undefined,
      themeVariant: 'tonal_spot',
      isMonochrome: false,
    }));
  };

  const selectedHex =
    config.presetId === AMBIENT_PRESET_ID ? config.customAccentHex ?? null : null;

  const primaryContrast = contrastRatioHex(theme.primary, theme.onPrimary);
  const containerContrast = contrastRatioHex(theme.primaryContainer, theme.onPrimaryContainer);
  const surfaceContrast = contrastRatioHex(theme.surface, theme.onSurface);

  return (
    <>
      {/* 全站壁纸背景（本仓既有能力）：上传包样式无背景层，选中壁纸时
          同步铺底；未选中时保持纯 surface 底色 */}
      {backdropSrc && portalHost
        ? createPortal(
            <>
              <div
                aria-hidden="true"
                className="fixed -z-10 overflow-hidden"
                style={{ inset: '-80px' }}
              >
                <div
                  className="absolute inset-0"
                  style={{
                    backgroundImage: `url(${backdropSrc})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    filter: `blur(${blur}px)`,
                    transform: 'translateZ(0)',
                  }}
                />
              </div>
              <div
                aria-hidden="true"
                className="fixed -z-10 inset-0"
                style={{ backgroundColor: `rgba(2, 6, 23, ${darken})` }}
              />
            </>,
            portalHost,
          )
        : !backdropSrc && (
            <div
              aria-hidden="true"
              className="fixed -z-10 inset-0 transition-colors duration-300"
              style={{ backgroundColor: theme.surface }}
            />
          )}

      <section id="ambient" className="scroll-mt-24 space-y-6">
        {/* 标题区（包版 1:1） */}
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <h2
              className="font-display text-2xl font-bold tracking-tight"
              style={{ color: theme.onSurface }}
            >
              动态配色 · Monet HCT 取色与风格引擎
            </h2>
            <p className="mt-1 text-sm" style={{ color: theme.onSurfaceVariant }}>
              移植 <code className="font-mono text-xs">QuantizerWsmeans.java</code> +{' '}
              <code className="font-mono text-xs">Score.java</code> 取种与 Android 17{' '}
              <code className="font-mono text-xs">ColorScheme.java</code> 主题风格，
              选定种子即时驱动全站 Material You 表面层级。
            </p>
          </div>
          <div
            className="flex items-center gap-3 text-xs font-mono"
            style={{ color: theme.onSurfaceVariant }}
          >
            <span>H:{Math.round(theme.hct.hue)}°</span>
            <span aria-hidden="true">·</span>
            <span>C:{Math.round(theme.hct.chroma)}</span>
            <span aria-hidden="true">·</span>
            <span>T:{Math.round(theme.hct.tone)}</span>
          </div>
        </div>

        {/* 大卡（包版 12 栅格：左 5 壁纸/候选，右 7 风格/层级/审计） */}
        <div
          className="grid gap-6 rounded-3xl p-6 lg:grid-cols-12 transition-colors duration-300"
          style={{
            backgroundColor: theme.surfaceContainerLow,
            border: `1px solid ${theme.outlineVariant}`,
          }}
        >
          {/* ===== 左栏：Wallpaper Picker & QuantizerWsmeans Extractor ===== */}
          <div className="space-y-4 lg:col-span-5">
            <div
              className="relative aspect-video overflow-hidden rounded-2xl"
              style={{ backgroundColor: theme.surfaceContainerHighest }}
            >
              <img
                src={activeWallpaper}
                alt="Material You Wallpaper Source"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              <div className="absolute inset-x-4 bottom-3 flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-white">
                  {extracting ? '正在执行 CIELAB Wsmeans 聚类…' : '已提取壁纸种子色'}
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    backgroundColor: theme.primaryContainer,
                    color: theme.onPrimaryContainer,
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-opacity hover:opacity-90"
                >
                  {extracting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  上传壁纸
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUpload}
                  className="hidden"
                />
              </div>
            </div>

            {/* 内置壁纸三预设（上传包 assets 原图，点击即取种 + 铺全站背景） */}
            <div className="grid grid-cols-3 gap-2.5">
              {WALLPAPER_PRESETS.map((wp) => {
                const selected = activeWallpaper === wp.src;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => handlePresetClick(wp)}
                    className="group relative overflow-hidden rounded-xl text-left transition-transform active:scale-[0.98]"
                    style={{
                      outline: selected ? `2px solid ${theme.primary}` : `1px solid ${theme.outlineVariant}`,
                      outlineOffset: selected ? 2 : 0,
                    }}
                  >
                    <img
                      src={wp.src}
                      alt={wp.label}
                      referrerPolicy="no-referrer"
                      className="aspect-video w-full object-cover"
                    />
                    <div
                      className="truncate px-2 py-1 text-[11px] font-medium"
                      style={{ backgroundColor: theme.surfaceContainer, color: theme.onSurface }}
                    >
                      {wp.label}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Extracted Seed Candidates & Manual Seed Presets（包版 1:1） */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium" style={{ color: theme.onSurfaceVariant }}>
                  壁纸 Score 提取候选色与预设种子
                </span>
                <div className="flex items-center gap-3">
                  {backdropSrc && (
                    <button
                      type="button"
                      onClick={clearBackdrop}
                      style={{ color: theme.onSurfaceVariant }}
                      className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium hover:underline"
                      title="清除全站壁纸背景（不影响当前种子）"
                    >
                      <Eraser className="h-3 w-3" />
                      清除背景
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetTheme}
                    style={{ color: theme.primary }}
                    className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    重置默认
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {candidates.map((c) => {
                  const active =
                    selectedHex?.toUpperCase() === c.hex.toUpperCase();
                  return (
                    <button
                      key={`${c.label}-${c.hex}`}
                      type="button"
                      onClick={() =>
                        onConfigChange((prev) => ({
                          ...prev,
                          presetId: AMBIENT_PRESET_ID,
                          customAccentHex: c.hex,
                          customAccentLabel: c.label,
                        }))
                      }
                      title={c.desc}
                      style={{
                        backgroundColor: active ? theme.primaryContainer : theme.surfaceContainerLowest,
                        color: active ? theme.onPrimaryContainer : theme.onSurface,
                        borderColor: active ? theme.primary : theme.outlineVariant,
                      }}
                      className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors"
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span>{c.label}</span>
                    </button>
                  );
                })}

                {/* AMBIENT 环境种子圆点（自 SeedColorPicker 吸收保留） */}
                {config.customAccentHex && !candidates.some(
                  (c) => c.hex.toUpperCase() === config.customAccentHex?.toUpperCase(),
                ) && (
                  <button
                    type="button"
                    aria-label={config.customAccentLabel ?? 'Ambient Theme'}
                    title={`${config.customAccentLabel ?? '自定义种子色'} (${config.customAccentHex})`}
                    onClick={() =>
                      onConfigChange((prev) => ({ ...prev, presetId: AMBIENT_PRESET_ID }))
                    }
                    className="flex h-7 w-7 items-center justify-center rounded-full border transition-transform hover:scale-105"
                    style={{
                      backgroundColor: config.customAccentHex,
                      borderColor:
                        selectedHex ? theme.primary : theme.outlineVariant,
                    }}
                  />
                )}

                {/* 预设种子圆点（工程 COLOR_PRESETS 权威线，样式照包版） */}
                {COLOR_PRESETS.map((p) => {
                  const active = config.presetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        onConfigChange((prev) => ({ ...prev, presetId: p.id }))
                      }
                      title={`${p.label} (${p.hex})${p.isMonochrome ? ' · 单色' : ''}`}
                      className="relative flex h-7 w-7 items-center justify-center rounded-full border transition-transform hover:scale-105"
                      style={{
                        backgroundColor: active ? theme.primary : 'transparent',
                        borderColor: active ? theme.primary : theme.outlineVariant,
                      }}
                    >
                      <span className="h-5 w-5 rounded-full" style={{ backgroundColor: p.hex }} />
                    </button>
                  );
                })}

                {/* 自定义任意种子取色器（自 SeedColorPicker 吸收保留） */}
                <label
                  title="自定义任意种子色（实时通过 Monet HCT 映射为全套 M3 色彩角色）"
                  className="relative inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-mono transition-colors hover:opacity-90"
                  style={{ borderColor: theme.outlineVariant, color: theme.onSurface }}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-black/10 dark:border-white/20"
                    style={{ backgroundColor: theme.seedHex }}
                  />
                  <span>取色</span>
                  <input
                    type="color"
                    aria-label="自定义种子色"
                    value={theme.seedHex}
                    onChange={(e) => {
                      const hex = e.target.value.toUpperCase();
                      onConfigChange((prev) => ({
                        ...prev,
                        presetId: AMBIENT_PRESET_ID,
                        customAccentHex: hex,
                        customAccentLabel: `Seed ${hex}`,
                      }));
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {/* 全站背景观感控制（本仓吸收项：包版无背景层） */}
            {backdropSrc && (
              <div className="space-y-2 rounded-2xl px-4 py-3" style={{ backgroundColor: theme.surfaceContainerLowest }}>
                <div className="text-xs font-medium" style={{ color: theme.onSurfaceVariant }}>
                  全站壁纸背景（Android 语义：壁纸不参与边界拉伸形变）
                </div>
                <div className="grid grid-cols-1 gap-x-8 gap-y-2.5 md:grid-cols-2">
                  <AospExpressiveSlider
                    label="模糊程度 (backdrop blur)"
                    value={blur}
                    min={0}
                    max={60}
                    step={1}
                    size="xs"
                    compact
                    unit="px"
                    accentHex={theme.primary}
                    theme={theme}
                    onChange={setBlur}
                  />
                  <AospExpressiveSlider
                    label="压暗程度 (overlay)"
                    value={Math.round(darken * 100)}
                    min={0}
                    max={85}
                    step={1}
                    size="xs"
                    compact
                    unit="%"
                    accentHex={theme.primary}
                    theme={theme}
                    onChange={(v) => {
                      const next = v / 100;
                      setDarken(next);
                      persist(backdropSrc, blur, next);
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* ===== 右栏：ColorScheme.java 风格球 + 单色开关 + Tonal 层级 + WCAG 审计 ===== */}
          <div className="flex flex-col justify-between gap-5 lg:col-span-7">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Palette className="h-4 w-4" style={{ color: theme.primary }} />
                  <span className="text-sm font-semibold" style={{ color: theme.onSurface }}>
                    ColorScheme.java 主题风格与 ThemePicker 预览球
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onConfigChange((prev) => ({ ...prev, isMonochrome: !theme.isMonochrome }))
                  }
                  style={{
                    backgroundColor: theme.isMonochrome ? theme.primary : theme.surfaceContainerHigh,
                    color: theme.isMonochrome ? theme.onPrimary : theme.onSurface,
                  }}
                  className="whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors"
                >
                  {theme.isMonochrome ? 'Monochrome 单色已启用' : '启用 Monochrome 单色'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {STYLE_ORDER.map((styleName) => {
                  const preview = buildSchemePreviewColors(theme.seedHex, styleName, theme.isDark);
                  const selected = config.themeVariant === styleName;
                  return (
                    <button
                      key={styleName}
                      type="button"
                      onClick={() => onConfigChange((prev) => ({ ...prev, themeVariant: styleName }))}
                      style={{
                        backgroundColor: selected
                          ? theme.primaryContainer
                          : theme.surfaceContainerLowest,
                        borderColor: selected ? theme.primary : theme.outlineVariant,
                        color: selected ? theme.onPrimaryContainer : theme.onSurface,
                      }}
                      className="flex items-center gap-3 rounded-2xl border p-3 text-left transition-all hover:opacity-95"
                    >
                      {/* 【第 40 轮四色回源】A17 ColorOptionIconView.kt L30 注释
                          "quadrant circle that can show at most 4 different colors"、
                          L124-142 onDraw 明确四个 drawRect 象限：
                          color0 左上 / color1 右上 / color2 左下 / color3 右下。
                          原实现只画 3 块、把 colors[0] 铺满上半圆，colors[1] 从未
                          被消费——派生方案里 color1 与 color0 不同时会直接丢失一色。
                          ColorProvider.kt 默认 color0==color1，视觉上仍合并为上半圆，
                          但组件层必须保留四色独立。外圈是 L145-160 独立
                          strokeColor 描边，不算第五色。 */}
                      <span className="relative h-10 w-10 shrink-0">
                        <svg viewBox="0 0 40 40" aria-hidden="true" className="block h-10 w-10">
                          <defs>
                            <clipPath id={`swatch-clip-${styleName}`}>
                              <circle cx="20" cy="20" r="19.5" />
                            </clipPath>
                          </defs>
                          <g clipPath={`url(#swatch-clip-${styleName})`}>
                            <path d="M 0 0 H 20 V 20 H 0 Z" fill={preview.colors[0]} />
                            <path d="M 20 0 H 40 V 20 H 20 Z" fill={preview.colors[1]} />
                            <path d="M 0 20 H 20 V 40 H 0 Z" fill={preview.colors[2]} />
                            <path d="M 20 20 H 40 V 40 H 20 Z" fill={preview.colors[3]} />
                          </g>
                          <circle
                            cx="20"
                            cy="20"
                            r="19.25"
                            fill="none"
                            stroke={theme.outlineVariant}
                            strokeWidth="1.25"
                          />
                        </svg>
                        {selected && (
                          <span
                            className="absolute inset-0 m-auto flex h-4 w-4 items-center justify-center rounded-full"
                            style={{ backgroundColor: theme.surface, color: theme.primary }}
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold">
                          {THEME_STYLE_LABELS[styleName]}
                        </span>
                        <span className="block truncate font-mono text-[11px] opacity-80">
                          {styleName}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tonal Surface Hierarchy & WCAG AA Contrast Audit（包版 1:1） */}
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: 'Primary', bg: theme.primary, fg: theme.onPrimary },
                  { label: 'Primary Container', bg: theme.primaryContainer, fg: theme.onPrimaryContainer },
                  { label: 'Secondary Container', bg: theme.secondaryContainer, fg: theme.onSecondaryContainer },
                  { label: 'Tertiary Container', bg: theme.tertiaryContainer, fg: theme.onTertiaryContainer },
                ].map((role) => (
                  <div
                    key={role.label}
                    className="flex flex-col justify-between gap-2 rounded-2xl p-3"
                    style={{ backgroundColor: role.bg, color: role.fg }}
                  >
                    <span className="text-[11px] font-medium opacity-90">{role.label}</span>
                    <span className="font-mono text-xs font-semibold">{role.bg}</span>
                  </div>
                ))}
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs"
                style={{
                  backgroundColor: theme.surfaceContainerLowest,
                  border: `1px solid ${theme.outlineVariant}`,
                  color: theme.onSurfaceVariant,
                }}
              >
                <span>WCAG 2.1 AA 自动校准 (Contrast.java foregroundTone)</span>
                <div
                  className="flex flex-wrap items-center gap-4 font-mono tabular-nums"
                  style={{ color: theme.onSurface }}
                >
                  <span>Primary {primaryContrast.toFixed(2)}:1</span>
                  <span>Container {containerContrast.toFixed(2)}:1</span>
                  <span>Surface {surfaceContrast.toFixed(2)}:1</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
