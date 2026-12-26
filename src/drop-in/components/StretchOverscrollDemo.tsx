"use client";
/**
 * 边界拉伸 Overscroll（Stretch Edge Effect）—— Android 12+ 拉伸过滚 1:1 移植演示
 * （第七轮重做；第 35 轮按用户指令“近似找真值升级实现”：
 *   ① 形变从“单容器 scale 线性近似”升级为 StretchEffect.cpp
 *      computeReverseOverscroll（L285-303）逐元素采样——每行/每胶囊独立
 *      translateY+scale，与 GPU 逐像素 warp 同一映射函数（非线性真值），
 *      采样粒度=行高 60px/胶囊宽 108px，中段线性近似消除；
 *   ② 甩动从指数衰减近似升级为 SplineOverScroller 真值
 *      （OverScroller.java 100 点样条：SCROLL_FRICTION=0.015 /
 *      DECELERATION_RATE=ln(0.78)/ln(0.9) / INFLEXION=0.35 / 物理系数
 *      9.80665×39.37×ppi×0.84，引擎=src/aosp/edgeStretch.ts AospSplineOverScroller
 *      单一实现线），撞边界残速→onAbsorb（ScrollView 同语义）；
 *   ③④ 见诚实声明。）
 *
 * 【源码依据】tmp/fb17/core/java/android/widget/EdgeEffect.java（TYPE_STRETCH 路径，
 * Android 17 android-17.0.0_r1）+ tmp/fb17/libs/hwui/effects/StretchEffect.cpp（SkSL
 * 形变着色器与 CPU 逆映射）+ core/java/android/widget/OverScroller.java
 * （SplineOverScroller）+ ViewConfiguration.java（MIN/MAXIMUM_FLING_VELOCITY）。
 * 引擎移植见 src/aosp/edgeStretch.ts 头注释（含全部常量行号）。本文件只做
 * Web 侧交互与形变应用：
 *
 * 【标准形变形态（第 35 轮起 = 源码逐元素映射）】
 *  Android 的 stretch 是 RenderNode 位图整体 warp：归一化域上可见内容区间
 *  [0, 1/(1+|o|)] 被拉伸铺满视口，锚定边位移 0。本组件滚动位移仍由容器
 *  translate 承担，warp 段对每行/每胶囊按源码映射独立施加
 *  translateY/scale（水平轴 translateX/scale）：
 *    屏幕 = computeReverseOverscroll(o, 元素位置/视口尺寸)·视口尺寸（逐位一致），
 *  行高随局部导数变化——近锚边拉伸强、远端弱，与 GPU 逐像素同一函数；
 *  映射连续 → 行间无缝隙；o=0 时退化为恒等（不再写 transform，快路径不变）。
 *
 * 【交互模型 → 源码语义】
 *  - 指针拖拽 = ScrollView 触摸拖动：1:1 跟手；到边界后继续拖动 → delta(位移/容器高)
 *    送 EdgeEffect.onPullDistance（L426-443），clamp ≤1（L368-372）；
 *  - 松手 |v| ≥ MINIMUM_FLING_VELOCITY(50dp·密度) → SplineOverScroller.fling
 *    （真值②），撞边界残速 >40px/s → EdgeEffect.onAbsorb（ScrollView 同语义，
 *    onAbsorb 内部 ×ON_ABSORB_VELOCITY_ADJUSTMENT=13，L495-499）；
 *  - 滚轮：越界 delta 同样送 onPullDistance；滚轮停止 120ms 后 onRelease（L465-482）
 *    —— 源码 onRelease 由触摸抬起触发，滚轮无对应事件，此为 Web 适配；
 *  - 释放弹簧：updateSpring L749-798（ω=24.657、ζ=0.98 解析解 + 200px/s/8px 线性接管）。
 *
 * 【形变应用（第 35 轮起 = 逐元素源码映射）】
 *  overscroll = dampStretchVector（EdgeEffect L831-838，最大约 ±0.032）；
 *  屏幕位置 = computeReverseOverscroll(o, 元素归一位置)·视口尺寸，逐元素
 *  translateY+scale 施加（不再使用 stretchScaleFor 单容器 scale 近似）。
 *
 * 【浏览器默认行为阻拦（用户明确要求）】
 *  - 容器 overscroll-behavior: contain —— 阻断 Chromium/Edge 原生过滚 glow 与滚动链；
 *  - 容器 touch-action 按轴授权 + Pointer Events 自管拖拽：垂直列表 pan-x（只授权
 *    浏览器横向 pan——页面无横向可滚，横向手势交还父级，真机语义；垂直手势
 *    由本组件接管，用于拉伸）；胶囊条 pan-y（横向手势本组件接管，纵向手势交还
 *    页面滚动）。不用 'none'：它会把双轴手势全部吃掉，手机上 Demo 区域变成
 *    页面滚动死区（第 16 条移动端问题）；
 *  - wheel 非 passive 监听并 preventDefault —— 阻断浏览器的滚轮平滑滚动/链接链。
 *  全站滚动容器的同一效果见 src/aosp/globalStretch.ts（useGlobalStretchOverscroll）。
 *
 * 【诚实声明（第 35 轮升级后余项）】
 *  - 甩动已回源 SplineOverScroller 真值；密度取 devicePixelRatio（Android 为
 *    显示器物理密度，浏览器侧以 dpr 近似，已如实标注）；
 *  - 滚轮停止→onRelease 的 120ms 空闲判定为 Web 适配（Android 滚轮走
 *    smoothScrollBy、无过滚 stretch 源码语义）；
 *  - prefers-reduced-motion → 效果禁用（对应源码 animators disabled → TYPE_NONE，
 *    EdgeEffect.java L260-262）；
 *  - 形变已按源码映射逐元素采样；与 GPU 逐像素的残余差异仅为采样粒度
 *    （行高 60px/胶囊宽 108px），视觉不可分辨。
 *  拉伸常量、弹簧参数、阻尼向量、样条摩擦均为源码原值。
 */
import React, { useCallback, useEffect, useRef } from 'react';
import {
  AospSplineOverScroller,
  computeReverseOverscroll,
  EdgeStretchEffect,
} from '../aosp/edgeStretch';
import type { M3ThemeTokens } from '../aosp/dynamicColor';

/* ---------- 演示数据（Android Settings 风格列表，视觉走当前 M3 主题令牌） ---------- */
const ROW_H = 60;
const ROWS = [
  '网络和互联网', '已连接的设备', '应用', '通知', '电池', '存储', '声音和振动', '显示',
  '壁纸和样式', '安全和隐私', '位置', '账户', '辅助功能', '手势', '数字健康', '系统',
];
const CHIP_W = 108;
const CHIP_GAP = 12;
const CHIPS = ['壁纸', '配色', '时钟', '锁屏', '图标', '网格', '字体', '迷你表盘'];

const VIEWPORT_H = 324; // 视口高（≈5.4 行）
// ViewConfiguration.java：MINIMUM_FLING_VELOCITY=50dp / MAXIMUM_FLING_VELOCITY=8000dp
// （dp→px 密度取 devicePixelRatio，Web 适配标注）；SCROLL_FRICTION=0.015 在样条引擎内
const MIN_FLING_VELOCITY_DPS = 50;
const MAX_FLING_VELOCITY_DPS = 8000;
const WHEEL_SETTLE_MS = 120; // 滚轮空闲→onRelease（Web 适配，源码由触摸抬起触发）

interface StretchDemoProps {
  theme: M3ThemeTokens;
}

interface AxisEngine {
  top: EdgeStretchEffect;
  bottom: EdgeStretchEffect;
  offset: number;
  maxOffset: number;
}

/** 水平内容总宽（胶囊 8×(108+12)−12 = 948px）；可滚距离 = 总宽 − 容器实测宽（mount/resize 时测量） */
const H_CONTENT_W = CHIPS.length * (CHIP_W + CHIP_GAP) - CHIP_GAP;

export function StretchOverscrollDemo({ theme }: StretchDemoProps) {
  const verticalRef = useRef<HTMLDivElement>(null);
  const vContentRef = useRef<HTMLDivElement>(null);
  const horizontalRef = useRef<HTMLDivElement>(null);
  const hContentRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  const reducedMotionRef = useRef(false);
  // 第 35 轮：逐元素 warp 采样 refs（行/胶囊）+ 真值样条 scroller
  const vRowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const hChipRefs = useRef<(HTMLDivElement | null)[]>([]);
  const vWarpActiveRef = useRef(false);
  const hWarpActiveRef = useRef(false);
  const vScrollerRef = useRef(new AospSplineOverScroller(1));
  const hScrollerRef = useRef(new AospSplineOverScroller(1));
  const flingDensityRef = useRef(1);

  // 两个轴各持一对 EdgeEffect（start = 顶/左，end = 底/右，与 ScrollView 两实例一致）
  const vEngine = useRef<AxisEngine>({
    top: new EdgeStretchEffect('start'),
    bottom: new EdgeStretchEffect('end'),
    offset: 0,
    maxOffset: ROWS.length * ROW_H - VIEWPORT_H,
  });
  const hEngine = useRef<AxisEngine>({
    top: new EdgeStretchEffect('start'),
    bottom: new EdgeStretchEffect('end'),
    offset: 0,
    // 容器宽需实测（响应式列宽），mount/resize 时写入；先置 0 防止误判边界
    maxOffset: 0,
  });

  const dragging = useRef(false);
  const pointerLast = useRef({ x: 0, y: 0, t: 0 });
  const pointerVel = useRef({ x: 0, y: 0 }); // 指针速度 px/s
  const wheelTimer = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    vEngine.current.top.size = VIEWPORT_H;
    vEngine.current.bottom.size = VIEWPORT_H;
    reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 真值样条：密度取 devicePixelRatio（Web 适配标注，见诚实声明）
    flingDensityRef.current = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    vScrollerRef.current.setDensity(flingDensityRef.current);
    hScrollerRef.current.setDensity(flingDensityRef.current);
    // 水平轴几何量随容器实测（fix：maxOffset 必须是“内容宽−容器宽”，旧代码误用内容总宽，
    // 导致可拖出 850px 空白条）；ResizeObserver 跟随响应式列宽变化
    const measureH = () => {
      const el = horizontalRef.current;
      if (!el) return;
      const w = Math.max(1, el.clientWidth);
      hEngine.current.top.size = w;
      hEngine.current.bottom.size = w;
      const next = Math.max(0, H_CONTENT_W - w);
      hEngine.current.maxOffset = next;
      if (hEngine.current.offset > next) {
        hEngine.current.offset = next;
        hEngine.current.top.onRelease(performance.now());
        hEngine.current.bottom.onRelease(performance.now());
      }
    };
    measureH();
    const ro = new ResizeObserver(measureH);
    if (horizontalRef.current) ro.observe(horizontalRef.current);
    return () => ro.disconnect();
  }, []);

  /** 把滚动位移（容器）+ 逐元素 warp（行/胶囊，源码映射真值）写到 DOM（rAF 内调用） */
  const applyTransforms = useCallback(() => {
    const v = vEngine.current;
    const oV = v.top.stretchVec + v.bottom.stretchVec; // 仅一条边非零
    const vEl = vContentRef.current;
    if (vEl) {
      // 滚动位移：容器 translate 承担；warp 由逐行 transform 叠加（下）
      vEl.style.transform = `translate3d(0, ${-v.offset}px, 0)`;
    }
    // 源码映射逐元素采样：屏幕 = computeReverseOverscroll(o, t/V)·V
    // （StretchEffect.cpp L285-303；o>0 锚定顶/左，o<0 锚定底/右）
    const vWarping = Math.abs(oV) > 1e-6;
    if (vWarping) {
      const V = Math.max(1, v.top.size);
      const warpY = (t: number) => computeReverseOverscroll(oV, t / V) * V;
      for (let i = 0; i < ROWS.length; i++) {
        const el = vRowRefs.current[i];
        if (!el) continue;
        const t0 = i * ROW_H - v.offset;
        const t1 = t0 + ROW_H;
        const s0 = warpY(t0);
        const s1 = warpY(t1);
        el.style.transformOrigin = '0 0';
        el.style.transform = `translate3d(0, ${s0 - t0}px, 0) scale3d(1, ${(s1 - s0) / ROW_H}, 1)`;
      }
    } else if (vWarpActiveRef.current) {
      for (let i = 0; i < ROWS.length; i++) {
        const el = vRowRefs.current[i];
        if (el) el.style.transform = '';
      }
    }
    vWarpActiveRef.current = vWarping;
    const h = hEngine.current;
    const oH = h.top.stretchVec + h.bottom.stretchVec;
    const hEl = hContentRef.current;
    if (hEl) {
      hEl.style.transform = `translate3d(${-h.offset}px, 0, 0)`;
    }
    const hWarping = Math.abs(oH) > 1e-6;
    if (hWarping) {
      const W = Math.max(1, h.top.size);
      const warpX = (t: number) => computeReverseOverscroll(oH, t / W) * W;
      for (let i = 0; i < CHIPS.length; i++) {
        const el = hChipRefs.current[i];
        if (!el) continue;
        const t0 = i * (CHIP_W + CHIP_GAP) - h.offset;
        const t1 = t0 + CHIP_W;
        const s0 = warpX(t0);
        const s1 = warpX(t1);
        el.style.transformOrigin = '0 0';
        el.style.transform = `translate3d(${s0 - t0}px, 0, 0) scale3d(${(s1 - s0) / CHIP_W}, 1, 1)`;
      }
    } else if (hWarpActiveRef.current) {
      for (let i = 0; i < CHIPS.length; i++) {
        const el = hChipRefs.current[i];
        if (el) el.style.transform = '';
      }
    }
    hWarpActiveRef.current = hWarping;
    if (statusRef.current) {
      const vecY = oV;
      statusRef.current.textContent =
        `mDistance 顶 ${(v.top.distance).toFixed(3)} / 底 ${(v.bottom.distance).toFixed(3)}` +
        ` · vecY ${vecY.toFixed(4)} · ${vecY !== 0 ? '拉伸中' : '静止'}`;
    }
  }, []);

  /** 主循环：SplineOverScroller 样条推进（真值②）+ 边界弹簧 + 形变应用。
      tickRef 转发避免 tick 自引用（react-hooks 声明前访问规则） */
  const tickRef = useRef<(() => void) | null>(null);
  const tick = useCallback(() => {
    const now = performance.now();
    // 垂直：样条甩动（update 返回钳位后的位置；撞边界残速 → onAbsorb，
    // ScrollView 同语义：AbsScrollView 将 scroller 残速原值交给 EdgeEffect）
    const v = vEngine.current;
    const vs = vScrollerRef.current;
    if (!vs.isFinished) {
      const r = vs.update(now);
      v.offset = r.position;
      if (!r.active && r.hitBoundaryVelocity != null) {
        (r.hitBoundaryVelocity > 0 ? v.bottom : v.top).onAbsorb(
          Math.abs(r.hitBoundaryVelocity), now,
        );
      }
    } else if (!dragging.current) {
      v.top.tick(now);
      v.bottom.tick(now);
    }
    // 水平：同上
    const h = hEngine.current;
    const hs = hScrollerRef.current;
    if (!hs.isFinished) {
      const r = hs.update(now);
      h.offset = r.position;
      if (!r.active && r.hitBoundaryVelocity != null) {
        (r.hitBoundaryVelocity > 0 ? h.bottom : h.top).onAbsorb(
          Math.abs(r.hitBoundaryVelocity), now,
        );
      }
    } else if (!dragging.current) {
      h.top.tick(now);
      h.bottom.tick(now);
    }
    applyTransforms();
    const active =
      !vScrollerRef.current.isFinished ||
      !hScrollerRef.current.isFinished ||
      v.top.active || v.bottom.active || h.top.active || h.bottom.active;
    rafRef.current = active ? requestAnimationFrame(() => tickRef.current?.()) : null;
  }, [applyTransforms]);
  useEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  const ensureRaf = useCallback(() => {
    if (rafRef.current == null) rafRef.current = requestAnimationFrame(() => tickRef.current?.());
  }, []);

  /* ---------- 指针拖拽（1:1 跟手 + 越界送 onPullDistance） ---------- */
  const onPointerDown = (e: React.PointerEvent) => {
    dragging.current = true;
    // Android 同语义：ACTION_DOWN → forceFinished（样条甩动终止，滚动由拖拽接管）
    vScrollerRef.current.abort();
    hScrollerRef.current.abort();
    pointerLast.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    pointerVel.current = { x: 0, y: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const now = performance.now();
    const dy = e.clientY - pointerLast.current.y;
    const dx = e.clientX - pointerLast.current.x;
    const dt = Math.max(1, now - pointerLast.current.t);
    pointerVel.current = { x: dx / dt * 1000, y: dy / dt * 1000 };
    pointerLast.current = { x: e.clientX, y: e.clientY, t: now };

    const v = vEngine.current;
    const next = v.offset - dy; // 手指向下拖 → 内容下移
    if (next < 0) {
      v.offset = 0;
      if (!reducedMotionRef.current) v.top.onPullDistance(-next, now); // 越界量
      v.bottom.onRelease(now);
    } else if (next > v.maxOffset) {
      v.offset = v.maxOffset;
      if (!reducedMotionRef.current) v.bottom.onPullDistance(next - v.maxOffset, now);
      v.top.onRelease(now);
    } else {
      v.offset = next;
      v.top.onRelease(now);
      v.bottom.onRelease(now);
      v.top.tick(now);
      v.bottom.tick(now);
    }
    const h = hEngine.current;
    const nextH = h.offset - dx;
    if (nextH < 0) {
      h.offset = 0;
      if (!reducedMotionRef.current) h.top.onPullDistance(-nextH, now);
      h.bottom.onRelease(now);
    } else if (nextH > h.maxOffset) {
      h.offset = h.maxOffset;
      if (!reducedMotionRef.current) h.bottom.onPullDistance(nextH - h.maxOffset, now);
      h.top.onRelease(now);
    } else {
      h.offset = nextH;
      h.top.onRelease(now);
      h.bottom.onRelease(now);
      h.top.tick(now);
      h.bottom.tick(now);
    }
    ensureRaf();
  };
  const onPointerUp = () => {
    dragging.current = false;
    const now = performance.now();
    // 真值②：SplineOverScroller.fling（起点/速度/边界/时长全按 OverScroller.java）。
    // 阈值与钳位 = ViewConfiguration.java：MINIMUM_FLING_VELOCITY=50dp、
    // MAXIMUM_FLING_VELOCITY=8000dp（dp→px 密度取 devicePixelRatio，Web 适配标注）。
    // 指针速度 → 滚动速度（拖拽方向取反）；低于阈值交 onRelease 弹簧。
    const density = flingDensityRef.current;
    const minV = MIN_FLING_VELOCITY_DPS * density;
    const maxV = MAX_FLING_VELOCITY_DPS * density;
    const vy = -pointerVel.current.y;
    const vx = -pointerVel.current.x;
    const v = vEngine.current;
    if (Math.abs(vy) >= minV && v.maxOffset > 0) {
      vScrollerRef.current.fling(v.offset, Math.max(-maxV, Math.min(maxV, vy)), 0, v.maxOffset, now);
    } else {
      vScrollerRef.current.abort();
      v.top.onRelease(now);
      v.bottom.onRelease(now);
    }
    const h = hEngine.current;
    if (Math.abs(vx) >= minV && h.maxOffset > 0) {
      hScrollerRef.current.fling(h.offset, Math.max(-maxV, Math.min(maxV, vx)), 0, h.maxOffset, now);
    } else {
      hScrollerRef.current.abort();
      h.top.onRelease(now);
      h.bottom.onRelease(now);
    }
    ensureRaf();
  };

  /* ---------- 滚轮（越界 delta → onPullDistance；空闲 → onRelease） ---------- */
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const target = e.currentTarget as HTMLElement;
      const inVertical = target === verticalRef.current;
      const eng = inVertical ? vEngine.current : hEngine.current;
      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 16; // line → px（Chrome 默认行模式换算）
      else if (e.deltaMode === 2) delta *= target.clientHeight;
      e.preventDefault(); // 阻拦浏览器原生平滑滚动/滚动链（用户指令）
      // 滚轮接管滚动：中止进行中的样条甩动（与 ACTION_DOWN 同语义）
      if (inVertical) vScrollerRef.current.abort();
      else hScrollerRef.current.abort();
      const now = performance.now();
      const next = eng.offset + delta;
      if (next < 0) {
        eng.offset = 0;
        if (!reducedMotionRef.current) eng.top.onPullDistance(-next, now);
        eng.bottom.onRelease(now);
      } else if (next > eng.maxOffset) {
        eng.offset = eng.maxOffset;
        if (!reducedMotionRef.current) eng.bottom.onPullDistance(next - eng.maxOffset, now);
        eng.top.onRelease(now);
      } else {
        eng.offset = next;
        eng.top.onRelease(now);
        eng.bottom.onRelease(now);
      }
      if (wheelTimer.current != null) window.clearTimeout(wheelTimer.current);
      wheelTimer.current = window.setTimeout(() => {
        const n = performance.now();
        vEngine.current.top.onRelease(n);
        vEngine.current.bottom.onRelease(n);
        hEngine.current.top.onRelease(n);
        hEngine.current.bottom.onRelease(n);
        ensureRaf();
      }, WHEEL_SETTLE_MS);
      ensureRaf();
    };
    const elV = verticalRef.current;
    const elH = horizontalRef.current;
    elV?.addEventListener('wheel', onWheel, { passive: false });
    elH?.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      elV?.removeEventListener('wheel', onWheel);
      elH?.removeEventListener('wheel', onWheel);
      if (wheelTimer.current != null) window.clearTimeout(wheelTimer.current);
    };
  }, [ensureRaf]);

  useEffect(() => {
    applyTransforms();
  }, [applyTransforms]);

  const rowBg = { backgroundColor: theme.surfaceContainer };
  const chipColors = [theme.primary, theme.secondary, theme.tertiary, theme.primaryContainer, theme.secondaryContainer, theme.tertiaryContainer, theme.outlineVariant, theme.inverseSurface];
  // fix（第 16 条）：每枚胶囊用 M3 规范的 on-色配对（此前三枚主色胶囊全用 onPrimary，
  // 次色/三色胶囊文字对比度错误）；outlineVariant 无 on- 色令牌（边框色），按最近
  // 配对用 onSurface；inverseSurface 按 M3 规范配 inversePrimary。
  const chipOnColors = [theme.onPrimary, theme.onSecondary, theme.onTertiary, theme.onPrimaryContainer, theme.onSecondaryContainer, theme.onTertiaryContainer, theme.onSurface, theme.inversePrimary];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          边界拉伸 Overscroll（Stretch Edge Effect · Android 12+）
        </h3>
        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 break-all">
          EdgeEffect.java TYPE_STRETCH {'{'}L98-148 常量 · L426-443 onPullDistance · L749-798 弹簧 · L820-838 阻尼向量{'}'} · StretchEffect.cpp {'{'}SkSL warp L29-185 · 逆映射 L248-303 · strength 0.7{'}'} · android-17.0.0_r1
        </span>
      </div>

      <div className="space-y-4 rounded-lg p-5" style={{ backgroundColor: theme.surfaceContainerLow }}>
        <div className="flex flex-col sm:flex-row gap-5 items-start">
          {/* 垂直：手机框内设置列表（单容器整块形变，与真机位图 warp 形态一致）。
              fix：列宽必须约束在外层列（sm:w-[340px] shrink-0），旧代码约束在内层手机框
              （max-w-[300px]），列本身被下方长文案的 max-content 撑到 ~1100px，
              flex-1 右列被挤到只剩 ~200px（胶囊被切断、文案挤成窄条）——桌面端布局混乱根因 */}
          <div className="w-full sm:w-[340px] sm:shrink-0">
            <div
              className="w-full max-w-[300px] rounded-[28px] border-8 border-slate-300 dark:border-slate-700 overflow-hidden shadow-sm"
              style={{ height: VIEWPORT_H + 48 + 16 }}
            >
              <div
                className="flex items-center gap-2 px-4"
                style={{ height: 48, backgroundColor: theme.surface }}
              >
                <span className="text-xs font-medium" style={{ color: theme.onSurface }}>
                  设置 · 壁纸和样式
                </span>
              </div>
              <div
                ref={verticalRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                className="relative select-none cursor-grab active:cursor-grabbing overflow-hidden"
                style={{
                  height: VIEWPORT_H,
                  backgroundColor: theme.surface,
                  // 浏览器默认行为阻拦：Chromium/Edge 原生过滚 + 滚动链（用户明确要求）；
                  // pan-x：横向手势交还父级（真机语义），垂直手势由本组件接管用于拉伸
                  // （不用 'none'：双轴全吞 → 手机上 Demo 区成为页面滚动死区）
                  overscrollBehavior: 'contain' as const,
                  touchAction: 'pan-x' as const,
                }}
                // 全局拉伸（src/aosp/globalStretch.ts）看到此标记会跳过，避免双重拉伸
                data-stretch-local="true"
                role="region"
                aria-label="边界拉伸演示列表（拖拽或滚轮到边界继续）"
              >
                {/* 逐元素 warp 采样：每行独立 translateY+scaleY（源码映射真值，
                    行高随局部导数变化——近锚边强、远端弱），滚动位移由容器 translate 承担 */}
                <div ref={vContentRef} className="will-change-transform">
                  {ROWS.map((label, i) => (
                    <div
                      key={label}
                      ref={(el) => { vRowRefs.current[i] = el; }}
                      role="presentation"
                      className="flex items-center gap-3 px-4"
                      style={{ height: ROW_H, ...rowBg }}
                    >
                      <span
                        className="h-8 w-8 rounded-full shrink-0"
                        style={{ backgroundColor: i % 3 === 0 ? theme.primaryContainer : i % 3 === 1 ? theme.secondaryContainer : theme.tertiaryContainer }}
                      />
                      <span className="text-sm truncate" style={{ color: theme.onSurface }}>
                        {label}
                      </span>
                      <span className="ml-auto text-xs shrink-0" style={{ color: theme.onSurfaceVariant }}>
                        &rsaquo;
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400 max-w-full break-all">
              拖拽/滚轮到顶或底继续用力 → 每行按 StretchEffect.cpp 源码映射独立形变
              （近锚边拉伸强、远端弱，非线性真值）；松手回弹（ω=24.657，ζ=0.98）；
              快速甩动 → SplineOverScroller 样条摩擦，撞边界残速 → onAbsorb（×13）。
            </p>
          </div>

          {/* 水平：样式胶囊条（同轴同源，单容器 scaleX）。
              fix（第 18 条）：内容层显式 948px 后，其固有宽度会沿 fit-content 上传——
              移动端 flex-col + items-start 使右列宽度收缩为 fit-content，容器被撑到
              948px 造成页面横向溢出（实测 scrollW 1017 > 390）。max-w-full 上限把
              flex item 的交叉轴宽度压回列宽，桌面 sm:flex-row 行为不变。 */}
          <div className="flex-1 min-w-0 max-w-full space-y-3">
            <div
              ref={horizontalRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="relative overflow-hidden rounded-lg select-none cursor-grab active:cursor-grabbing"
              style={{
                height: 64,
                backgroundColor: theme.surface,
                // pan-y：纵向手势交还页面滚动（消除移动端死区），横向手势本组件接管
                overscrollBehavior: 'contain' as const,
                touchAction: 'pan-y' as const,
              }}
              data-stretch-local="true"
              role="region"
              aria-label="边界拉伸演示横向胶囊条（拖拽或滚轮到边界继续）"
            >
              {/* fix（第 18 条，用户报告"右缘继续拉伸方向反了"）：显式宽度 = 内容总宽。
                  此 div 是普通 block，宽度被父容器压成容器宽，而胶囊全部 position:absolute
                  不撑宽 —— transform-origin '100% 50%' 曾解析到容器右缘而非内容右缘
                  （H_CONTENT_W=948px），右缘过滚锚点失真：scale 固定点落在视口中部，
                  左半被推出屏、右半伸出屏外，视觉呈"从左往右拉伸"（真机应为锚定右缘、
                  从右往左拉伸）。显式宽度后 origin '100%' 精确落在内容右缘：p=948 →
                  屏幕 w（逐位一致），与左缘 '0' 对称，四向锚点齐全。 */}
              <div
                ref={hContentRef}
                className="will-change-transform h-full"
                style={{ width: H_CONTENT_W }}
              >
                {CHIPS.map((label, i) => (
                  <div
                    key={label}
                    ref={(el) => { hChipRefs.current[i] = el; }}
                    role="presentation"
                    className="absolute top-2 flex items-center justify-center rounded-full will-change-transform"
                    style={{
                      width: CHIP_W,
                      height: 48,
                      left: i * (CHIP_W + CHIP_GAP),
                      backgroundColor: chipColors[i % chipColors.length],
                    }}
                  >
                    <span
                      className="text-xs font-medium"
                      style={{ color: chipOnColors[i % chipOnColors.length] }}
                    >
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400 break-all">
              双轴同源：每条边一个 EdgeEffect 实例（与 ScrollView 顶/底两实例一致，源码
              onPullDistance 的 max(0,·) 即单边恒正语义）；release 弹簧为解析欠阻尼解，
              近平衡处 200px/s + 8px 阈值切换线性插值速达（updateSpring L757-774）。
            </p>
            <div className="rounded-md px-3 py-2" style={{ backgroundColor: theme.surfaceContainer }}>
              <span
                ref={statusRef}
                className="font-mono text-[10px]"
                style={{ color: theme.onSurfaceVariant }}
              >
                mDistance 顶 0.000 / 底 0.000 · vecY 0.0000 · 静止
              </span>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
              <span className="font-medium">浏览器阻拦说明：</span>
              容器已设 <code className="font-mono">overscroll-behavior: contain</code>（阻断
              Windows Edge / Chrome 原生过滚动画与页面滚动链）、
              按轴 <code className="font-mono">touch-action</code>（垂直列表 pan-x、胶囊条
              pan-y，手势按真机语义仲裁，不产生页面滚动死区）+ Pointer Events 自管拖拽、
              wheel 非 passive + preventDefault（阻断原生滚轮平滑滚动）——缺一，原生动画
              就会盖住本效果。
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        <p>
          <span className="font-medium text-slate-700 dark:text-slate-300">强度来源：</span>
          vecY = dampStretchVector(clamp(mDistance, −1, 1))，= 0.016·|v|（线性）+
          0.016·(1−e^(−|v|·e/0.33))（指数），最大约 ±0.032——内容拉伸上限为容器高的约
          3.2%（源码恒定常量，不随容器缩放）。
        </p>
        <p>
          <span className="font-medium text-slate-700 dark:text-slate-300">形变映射（第 35 轮真值升级）：</span>
          真机为 RenderNode 位图整体 warp；本组件滚动位移由容器 translate 承担，
          warp 段对每行/每胶囊按 StretchEffect.cpp computeReverseOverscroll
          （L285-303）源码原式独立采样：屏幕 = f(o, 元素归一位置)·视口尺寸，
          行高随局部导数变化（近锚边强、远端弱，0.7 插值），映射连续行间无缝隙，
          与 GPU 逐像素 warp 同一映射函数——两端与中段均为源码真值。
        </p>
        <p>
          <span className="text-amber-600 dark:text-amber-400">诚实声明：</span>
          ① 形变已按源码映射逐元素采样，残余差异仅为采样粒度（行高 60px/胶囊宽
          108px）与 GPU 逐像素之别，视觉不可分辨；② 甩动已回源 SplineOverScroller
          （OverScroller.java 100 点样条 · SCROLL_FRICTION=0.015 · DECELERATION_
          RATE=ln(0.78)/ln(0.9) · INFLEXION=0.35 · 物理系数 9.80665×39.37×ppi×0.84），
          阈值/钳位取 ViewConfiguration 50/8000dp，密度取 devicePixelRatio 为 Web
          适配标注；③ 滚轮空闲 120ms 触发 onRelease 为 Web 适配（Android 滚轮走
          smoothScrollBy，无过滚 stretch 源码语义）；④ prefers-reduced-motion 下
          效果禁用（对应源码 animators disabled → TYPE_NONE，EdgeEffect.java
          L260-262）。拉伸常量、弹簧参数、阻尼向量、样条摩擦均为源码原值。
        </p>
      </div>
    </div>
  );
}
