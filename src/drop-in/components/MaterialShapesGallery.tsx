"use client";
/**
 * Material 3 Expressive 35 官方几何底板 + Morph 形变演示
 * —— Web 忠实转译（MDC-Android 1.14.0 MaterialShapes.java + androidx.graphics.shapes）
 *
 * 全部几何逐值取自真实源码（本轮 r36 以官方 tag zip 全量原文二次逐位核对）：
 *  - 35 个公开形状常量：MaterialShapes.java L58-126（CIRCLE…HEART，全部经
 *      normalize(shape, radial=true) L636-638 → 目标域 (0,0)-(1,1) 内接圆，
 *      本库 normalizeToRect 以 (-1,-1)-(1,1) 等比域呈现，源码 L594-617 同式）；
 *  - 形状构造：L128-497（getCircle…getHeart 逐顶点逐圆角值），customPolygon
 *      镜像重复算法 repeatAroundCenter L499-539（含镜像接缝跳过与反向角公式
 *      spanPerRepeat − x + 2·x₀）逐行对齐；
 *  - 底座：androidx.graphics.shapes RoundedPolygon/Cubic.circularArc/Morph
 *      （本库 src/aosp/materialShapes.ts，第 29 轮移植、本轮 35 预设全量收编）；
 *  - Morph：androidx.graphics.shapes Morph.kt match 算法（featureMapper 贪心配对
 *      + cutAndShift + minb 逐段切分），Morph(start,end).asCubics(progress)。
 *
 * 【诚实声明（非源码值的 Web 适配）】
 *  - 自动播放循环 1200ms/轮、线性进度为本演示的 UI 便利设定——源码 Morph 只定义
 *      几何插值本身，无内置时长；加载指示器的 650ms/弹簧时序在 LoadingIndicatorDemo
 *      的独立实现线（M3LoadingIndicator）中，本卡不复用以免混淆两条动画线；
 *  - prefers-reduced-motion 时自动播放整体禁用（对齐源码 animators disabled）。
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from '../icons';
import { AospExpressiveSlider } from './AospExpressiveSlider';
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import {
  MATERIAL_SHAPES_35,
  cubicsToSvgPath,
  Morph,
  type MaterialShapeEntry,
} from '../aosp/materialShapes';

const CATEGORIES: Array<MaterialShapeEntry['category'] | '全部'> = [
  '全部',
  '基础几何',
  '徽章饼干',
  '星芒花瓣',
  '像素趣味',
];

/** 单个形状的 SVG 呈现（归一化域 [-1,1]，留 6% 边距防圆角裁切） */
function ShapeGlyph({ entry, size, color }: { entry: MaterialShapeEntry; size: number; color: string }) {
  const d = useMemo(() => cubicsToSvgPath(entry.polygon.cubics, 1, 0, 0), [entry]);
  return (
    <svg width={size} height={size} viewBox="-1.06 -1.06 2.12 2.12" aria-hidden="true">
      <path d={d} fill={color} />
    </svg>
  );
}

export function MaterialShapesGallery({ theme }: { theme: M3ThemeTokens }) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('全部');
  const [fromId, setFromId] = useState('SOFT_BURST');
  const [toId, setToId] = useState('COOKIE_9');
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const rafRef = useRef<number | null>(null);

  const byId = useMemo(() => new Map(MATERIAL_SHAPES_35.map((s) => [s.id, s])), []);
  const fromEntry = byId.get(fromId) ?? MATERIAL_SHAPES_35[0];
  const toEntry = byId.get(toId) ?? MATERIAL_SHAPES_35[1];

  const visible = useMemo(
    () => (category === '全部' ? MATERIAL_SHAPES_35 : MATERIAL_SHAPES_35.filter((s) => s.category === category)),
    [category]
  );

  /** Morph 构造含 featureMapper 配对与度量，按形状对缓存 */
  const morph = useMemo(
    () => new Morph(fromEntry.polygon, toEntry.polygon),
    [fromEntry, toEntry]
  );
  const morphPath = useMemo(
    () => cubicsToSvgPath(morph.asCubics(progress), 1, 0, 0),
    [morph, progress]
  );

  // 自动播放：1200ms/轮线性循环（UI 便利设定，见头注诚实声明）
  useEffect(() => {
    if (!playing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPlaying(false);
      return;
    }
    let last = performance.now();
    const dur = 1200;
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      setProgress((p) => {
        const next = p + dt / dur;
        return next >= 1 ? 0 : next;
      });
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [playing]);

  const selectStyle: React.CSSProperties = {
    backgroundColor: theme.surfaceContainerHigh,
    color: theme.onSurface,
    borderColor: theme.outlineVariant,
  };

  return (
    <section id="material-shapes" className="scroll-mt-24 space-y-4">
      <div className="max-w-3xl space-y-2">
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          35 官方几何底板 · MaterialShapes（MDC-Android 1.14.0）
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          MDC-Android <code className="font-mono text-xs">MaterialShapes.java</code>（1.14.0 tag）公开
          常量全量 35 种（CIRCLE…HEART），逐顶点逐圆角值经
          <code className="mx-1 font-mono text-xs">normalize(shape, radial=true)</code>
          归一；Morph 形变取 androidx.graphics.shapes <code className="font-mono text-xs">Morph.kt</code>{' '}
          的 feature 配对插值。点击任一形状可设为形变终点。
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className="rounded-full px-3 py-1.5 text-xs font-medium transition-opacity"
              style={
                c === category
                  ? { backgroundColor: theme.primary, color: theme.onPrimary }
                  : { backgroundColor: theme.surfaceContainerHigh, color: theme.onSurfaceVariant ?? theme.onSurface }
              }
            >
              {c}
            </button>
          ))}
          <span className="ml-auto font-mono text-[10px] text-slate-400">
            MaterialShapes.java L58-497 · 35/35
          </span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-9 gap-x-2 gap-y-4 px-4 py-5">
          {visible.map((entry) => {
            const isMorphEnd = entry.id === toId;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setToId(entry.id)}
                title={`${entry.constantName} — 设为形变终点`}
                className="group flex flex-col items-center gap-1.5 rounded-lg p-1.5 transition-colors focus:outline-none focus-visible:ring-2"
                style={{ outlineColor: theme.primary }}
              >
                <span
                  className="block rounded-lg transition-transform group-hover:scale-110"
                  style={{
                    backgroundColor: isMorphEnd ? theme.primaryContainer : 'transparent',
                    padding: 2,
                  }}
                >
                  <ShapeGlyph entry={entry} size={44} color={theme.primary} />
                </span>
                <span className="text-[10px] leading-tight text-center text-slate-600 dark:text-slate-400 break-all">
                  {entry.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Morph 形变演示卡（Morph.kt match 逐段配对插值） */}
      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="text-sm font-semibold text-slate-900 dark:text-white">Morph 形变演示</div>
          <span className="font-mono text-[10px] text-slate-400">
            Morph.kt L215-296 match · featureMapper 贪心配对
          </span>
        </div>
        <div className="grid gap-6 px-4 py-5 md:grid-cols-[auto_1fr] items-center">
          <div className="flex items-center justify-center gap-4">
            <div className="flex flex-col items-center gap-1">
              <ShapeGlyph entry={fromEntry} size={64} color={theme.outline} />
              <span className="font-mono text-[10px] text-slate-500">{fromEntry.constantName}</span>
            </div>
            <div className="w-16 h-16 sm:w-24 sm:h-24 flex items-center justify-center rounded-xl" style={{ backgroundColor: theme.surfaceContainerLowest }}>
              <svg width="88" height="88" viewBox="-1.06 -1.06 2.12 2.12" aria-hidden="true" className="max-w-full max-h-full">
                <path d={morphPath} fill={theme.primary} />
              </svg>
            </div>
            <div className="flex flex-col items-center gap-1">
              <ShapeGlyph entry={toEntry} size={64} color={theme.primary} />
              <span className="font-mono text-[10px] text-slate-500">{toEntry.constantName}</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <label className="text-xs text-slate-600 dark:text-slate-400">
                起点
                <select
                  value={fromId}
                  onChange={(e) => setFromId(e.target.value)}
                  className="ml-1.5 rounded-md border px-2 py-1 font-mono text-xs"
                  style={selectStyle}
                >
                  {MATERIAL_SHAPES_35.map((s) => (
                    <option key={s.id} value={s.id}>{s.constantName}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-slate-600 dark:text-slate-400">
                终点
                <select
                  value={toId}
                  onChange={(e) => setToId(e.target.value)}
                  className="ml-1.5 rounded-md border px-2 py-1 font-mono text-xs"
                  style={selectStyle}
                >
                  {MATERIAL_SHAPES_35.map((s) => (
                    <option key={s.id} value={s.id}>{s.constantName}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium"
                style={{ backgroundColor: playing ? theme.primary : theme.primaryContainer, color: playing ? theme.onPrimary : theme.onPrimaryContainer }}
              >
                {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {playing ? '暂停' : '自动播放'}
              </button>
            </div>
            <div className="flex items-center gap-3">
              {/* r37：原生 <input type="range"> 圆点滑条退役——WORKLOG 第三轮硬性指令
                  「即使是设置滑块，也仍然使用带手柄的样式，绝对不能使用默认圆点」，
                  换全站权威实现线 AospExpressiveSlider（竖条手柄） */}
              <AospExpressiveSlider
                label="Morph 进度"
                accentHex={theme.primary}
                value={progress}
                min={0}
                max={1}
                step={0.001}
                compact
                formatValue={(v) => v.toFixed(3)}
                onChange={(v) => {
                  setPlaying(false);
                  setProgress(v);
                }}
                theme={theme}
              />
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              几何配对插值：{fromEntry.constantName} → {toEntry.constantName}（{fromEntry.polygon.cubics.length} 段 →
              {' '}{toEntry.polygon.cubics.length} 段，配对后逐段贝塞尔插值）。自动播放 1200ms/轮为演示设定，
              非源码值；源码唯一内置时序在加载指示器实现线（650ms/形 + 弹簧 200/0.6）。
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
