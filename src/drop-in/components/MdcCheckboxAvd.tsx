"use client";
import React, { useEffect, useRef, useState } from 'react';

/* ============================================================================
 * MdcCheckboxAvd —— MDC-Android 1.14.0 Checkbox 三态 AVD 规范实现
 * 【第 33 轮（工作纪律 7：每组件一条权威实现线）】本文件为全站唯一 checkbox
 * 动画实现；此前并存的 CheckboxDrawDemo（stroke-dashoffset 描边，已删除）、
 * 上游包 clipPath rect 裁剪（x 序揭示，与源不符）、M3CoreComponentsGallery
 * 内嵌 CSS 类实现（本组件取代）三套实现收敛于此。
 *
 * 真值来源（GitHub contents API，tag 1.14.0，第 33 轮逐文件取证，证据落
 * WORKLOG 第 33 轮；第 29 轮首证，本轮复核补齐按钮层 AVD 与 0.72 伪值清除）：
 *  · 图标 ASLD：lib/java/com/google/android/material/checkbox/res/drawable/
 *      mtrl_checkbox_button_icon.xml（animated-selector，6 条 transition）及
 *      mtrl_checkbox_button_icon_{unchecked_checked, checked_unchecked,
 *      unchecked_indeterminate, indeterminate_unchecked, indeterminate_checked,
 *      checked_indeterminate}.xml；
 *  · 盒子 ASLD：同目录 mtrl_checkbox_button.xml + mtrl_checkbox_button_
 *      {checked_unchecked, unchecked_checked}.xml（本轮补齐取证）；
 *  · 静态矢量：mtrl_ic_check_mark.xml / mtrl_ic_indeterminate.xml /
 *      mtrl_ic_checkbox_{checked,unchecked}.xml；
 *  · pathData：checkbox/res/values/strings.xml（mtrl_checkbox_button_icon_path_
 *      checked / _indeterminate / mtrl_checkbox_button_path_{checked,unchecked}）；
 *  · 运动令牌：motion/res/values/tokens.xml（short1=50 / short3=150 /
 *      medium3=350ms）+ emphasized-decelerate cubic-bezier(0.1,0.7,0.1,1) /
 *      emphasized-accelerate cubic-bezier(0.3,0,0.8,0.2) / linear。
 *
 * 六条迁移真值表（objectAnimator 逐条对应）：
 *  1. unchecked→checked     图标 group scale 0.6→1.0（350ms·decel）+
 *                           trimPathEnd 0→1（350ms·decel）+ fillAlpha 0→1
 *                           （50ms·linear）；盒子同 scale 350ms·decel +
 *                           fillAlpha 0→1（50ms·linear）。
 *  2. checked→unchecked     图标/盒子 scale 1.0→0.6（150ms·accel）+
 *                           fillAlpha 1→0（50ms·linear），无 trim。
 *  3. unchecked→indeterminate 同 1（图标 d=减号，无 trim）。
 *  4. indeterminate→unchecked 同 2（图标 d=减号）。
 *  5. indeterminate→checked 仅 pathData 形变（350ms·accelerate）。
 *  6. checked→indeterminate 仅 pathData 形变（350ms·accelerate，双向同参）。
 *
 * 关键语义修正（两版旧移植渲染问题的根因）：
 *  · trimPathEnd = AOSP frameworks/base libs/hwui/VectorDrawable.cpp applyTrim()：
 *    SkPathMeasure.getSegment(0, t·len) 截出【路径序】部分轮廓，fill 隐式闭合
 *    → 勾从凹点 (14,18.2) 起笔楔形生长；上游包 clipPath rect 的 x 序揭示与
 *    CheckboxDrawDemo 的 stroke-dashoffset 中线描边均与该语义不符，弃用。
 *  · 消失方向不裁剪：checked→unchecked 只缩放+fillAlpha 淡出（50ms）。
 *  · AnimatedStateListDrawable 切换语义：过渡期间只显示 transition AVD 的
 *    drawable（checked→unchecked 期间不显示未选中描边，过渡结束才换静态项
 *    ——因此源码中没有描边交叉淡化；上游包 outlineAlpha=0.72 为自造值，
 *    静态未选中描边按 mtrl_ic_checkbox_unchecked 全 alpha 渲染）。
 *  · 半选态按钮底 = 实心方（mtrl_checkbox_button.xml indeterminate 项
 *    drawable = mtrl_ic_checkbox_checked），仅图标变减号。 */

export type MdcCheckboxState = 'unchecked' | 'checked' | 'indeterminate';

/* pathData 真值（checkbox/res/values/strings.xml @1.14.0，逐字符照录） */
export const MDC_CHECK_ICON_PATH = 'M14,18.2 11.4,15.6 10,17 14,21 22,13 20.6,11.6z';
export const MDC_INDETERMINATE_ICON_PATH = 'M13.4,15 11,15 11,17 13.4,17 21,17 21,15z';
export const MDC_BOX_FILLED_PATH =
  'M23,7H9C7.9,7,7,7.9,7,9v14c0,1.1,0.9,2,2,2h14c1.1,0,2-0.9,2-2V9C25,7.9,24.1,7,23,7z';
export const MDC_BOX_OUTLINE_PATH =
  MDC_BOX_FILLED_PATH + ' M23,23H9V9h14V23z';

/* 顶点表（M+5L+z 六顶点，结构一致 → pathData 形变可行；strings.xml 真值） */
const CHECK_VERTS: [number, number][] = [
  [14, 18.2], [11.4, 15.6], [10, 17], [14, 21], [22, 13], [20.6, 11.6],
];
const DASH_VERTS: [number, number][] = [
  [13.4, 15], [11, 15], [11, 17], [13.4, 17], [21, 17], [21, 15],
];

/* motion/res/values/tokens.xml 时长真值 */
const DUR_MEDIUM3 = 350; // m3_sys_motion_duration_medium3
const DUR_SHORT3 = 150; // m3_sys_motion_duration_short3
const DUR_SHORT1 = 50; // m3_sys_motion_duration_short1
/* emphasized 缓动控制点（motion/res/values/dimens.xml，第 29 轮取证） */
const EASE_DECEL: [number, number, number, number] = [0.1, 0.7, 0.1, 1];
const EASE_ACCEL: [number, number, number, number] = [0.3, 0, 0.8, 0.2];

/** cubic-bezier 求值：二分解 x(u)=x 得 u，返回 y。 */
function cubicBezierY(c: [number, number, number, number], x: number): number {
  const [x1, y1, x2, y2] = c;
  const cx = (t: number) => 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
  const cy = (t: number) => 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (cx(mid) < x) lo = mid; else hi = mid;
  }
  return cy((lo + hi) / 2);
}

/** trimPathEnd 楔形：路径序部分轮廓（hwui applyTrim 语义，fill 隐式闭合）。 */
function trimWedge(pts: [number, number][], t: number): string {
  const segs: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push(d);
    total += d;
  }
  const L = Math.max(0, Math.min(1, t)) * total;
  const fmt = (n: number) => Math.round(n * 1000) / 1000;
  let d = `M${fmt(pts[0][0])},${fmt(pts[0][1])}`;
  let acc = 0, i = 0;
  while (i < pts.length && acc + segs[i] <= L) {
    acc += segs[i];
    i++;
    d += ` L${fmt(pts[i % pts.length][0])},${fmt(pts[i % pts.length][1])}`;
  }
  if (i < pts.length && L > acc) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const r = (L - acc) / segs[i];
    d += ` L${fmt(a[0] + (b[0] - a[0]) * r)},${fmt(a[1] + (b[1] - a[1]) * r)}`;
  }
  return d + ' Z';
}

/** 六顶点 pathData 形变（源 objectAnimator valueType="pathType" 等价）。 */
function morphPath(from: [number, number][], to: [number, number][], t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const fmt = (n: number) => Math.round(n * 1000) / 1000;
  const pts = from.map((p, i) => {
    const q = to[i];
    return `${fmt(p[0] + (q[0] - p[0]) * k)},${fmt(p[1] + (q[1] - p[1]) * k)}`;
  });
  return `M${pts[0]} L${pts.slice(1).join(' L')} Z`;
}

/* 渲染帧：与源 AVD 的 drawable/target 结构一一对应 */
interface CheckboxFrame {
  outlineVisible: boolean; // 未选中描边（mtrl_ic_checkbox_unchecked，仅静态未选中显示）
  boxVisible: boolean; // 实心盒（mtrl_ic_checkbox_checked）
  boxScale: number;
  boxAlpha: number;
  iconVisible: boolean; // mtrl_ic_check_mark / mtrl_ic_indeterminate
  iconScale: number;
  iconAlpha: number;
  iconPath: string;
  trim: number | null; // 非 null 时 iconPath 由 trimWedge 生成（仅迁移 1）
}

function staticFrame(state: MdcCheckboxState): CheckboxFrame {
  if (state === 'unchecked') {
    return {
      outlineVisible: true, boxVisible: false, boxScale: 0.6, boxAlpha: 0,
      iconVisible: false, iconScale: 0.6, iconAlpha: 0,
      iconPath: MDC_CHECK_ICON_PATH, trim: null,
    };
  }
  return {
    outlineVisible: false, boxVisible: true, boxScale: 1, boxAlpha: 1,
    iconVisible: true, iconScale: 1, iconAlpha: 1,
    iconPath: state === 'indeterminate' ? MDC_INDETERMINATE_ICON_PATH : MDC_CHECK_ICON_PATH,
    trim: null,
  };
}

export interface MdcCheckboxAvdProps {
  state: MdcCheckboxState;
  size?: number;
  /** 实心盒 fill（MDC tint 选择器 checked 态 = colorPrimary） */
  boxColor: string;
  /** 勾/减号 fill（tint 选择器 = onPrimary） */
  iconColor: string;
  /** 未选中描边 fill（tint 选择器 unchecked 态 = onSurfaceVariant；error 态 = error） */
  outlineColor: string;
  ariaLabel?: string;
}

export const MdcCheckboxAvd: React.FC<MdcCheckboxAvdProps> = ({
  state, size = 32, boxColor, iconColor, outlineColor, ariaLabel,
}) => {
  const [frame, setFrame] = useState<CheckboxFrame>(() => staticFrame(state));
  const prevRef = useRef<MdcCheckboxState>(state);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    const prev = prevRef.current;
    if (prev === state) return;
    prevRef.current = state;

    // 所有 setState 均置于 rAF 帧内（react-hooks/set-state-in-effect 合规），
    // 动画语义不变：帧驱动状态机，首帧打 animating 标记。
    let marked = false;
    let raf = 0;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      raf = requestAnimationFrame(() => {
        setFrame(staticFrame(state));
        setAnimating(false);
      });
      return () => cancelAnimationFrame(raf);
    }

    const t0 = performance.now();
    const fromVerts = prev === 'indeterminate' ? DASH_VERTS : CHECK_VERTS;
    const toVerts = state === 'indeterminate' ? DASH_VERTS : CHECK_VERTS;
    const fromPath = prev === 'indeterminate' ? MDC_INDETERMINATE_ICON_PATH : MDC_CHECK_ICON_PATH;

    const tick = (now: number) => {
      if (!marked) {
        marked = true;
        setAnimating(true);
      }
      const elapsed = now - t0;

      if (prev === 'unchecked' && state !== 'unchecked') {
        /* 迁移 1 / 3：图标+盒子 scale 0.6→1（350ms·decel）+ fillAlpha 0→1（50ms·linear）
           迁移 1 另含 trimPathEnd 0→1（350ms·decel，路径序楔形） */
        const p = Math.min(1, elapsed / DUR_MEDIUM3);
        const e = cubicBezierY(EASE_DECEL, p);
        const a = Math.min(1, elapsed / DUR_SHORT1);
        setFrame({
          outlineVisible: false, boxVisible: true,
          boxScale: 0.6 + 0.4 * e, boxAlpha: a,
          iconVisible: true, iconScale: 0.6 + 0.4 * e, iconAlpha: a,
          iconPath: state === 'checked' ? trimWedge(CHECK_VERTS, e) : MDC_INDETERMINATE_ICON_PATH,
          trim: state === 'checked' ? e : null,
        });
        if (p < 1) { raf = requestAnimationFrame(tick); return; }
      } else if (state === 'unchecked') {
        /* 迁移 2 / 4：scale 1→0.6（150ms·accel）+ fillAlpha 1→0（50ms·linear），无 trim；
           期间不显示未选中描边（ASLD 只显示 transition AVD 的 drawable） */
        const p = Math.min(1, elapsed / DUR_SHORT3);
        const e = cubicBezierY(EASE_ACCEL, p);
        const a = Math.min(1, elapsed / DUR_SHORT1);
        setFrame({
          outlineVisible: false, boxVisible: true,
          boxScale: 1 - 0.4 * e, boxAlpha: 1 - a,
          iconVisible: true, iconScale: 1 - 0.4 * e, iconAlpha: 1 - a,
          iconPath: fromPath, trim: null,
        });
        if (p < 1) { raf = requestAnimationFrame(tick); return; }
      } else {
        /* 迁移 5 / 6：仅 pathData 形变（350ms·accelerate）；盒子静态实心 */
        const p = Math.min(1, elapsed / DUR_MEDIUM3);
        const e = cubicBezierY(EASE_ACCEL, p);
        setFrame({
          outlineVisible: false, boxVisible: true, boxScale: 1, boxAlpha: 1,
          iconVisible: true, iconScale: 1, iconAlpha: 1,
          iconPath: morphPath(fromVerts, toVerts, e), trim: null,
        });
        if (p < 1) { raf = requestAnimationFrame(tick); return; }
      }
      setFrame(staticFrame(state));
      setAnimating(false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state]);

  const iconD = frame.trim !== null ? trimWedge(CHECK_VERTS, frame.trim) : frame.iconPath;
  const at = (s: number) => `translate(16 16) scale(${s.toFixed(4)}) translate(-16 -16)`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      data-mdc-checkbox-state={state}
      data-mdc-checkbox-animating={animating || undefined}
    >
      {/* 未选中描边（源 = mtrl_ic_checkbox_unchecked；静态未选中全 alpha） */}
      {frame.outlineVisible && (
        <path d={MDC_BOX_OUTLINE_PATH} fillRule="evenodd" fill={outlineColor} />
      )}
      {/* 实心盒（源 = mtrl_ic_checkbox_checked；scale/fillAlpha 见迁移真值表） */}
      {frame.boxVisible && (
        <g transform={at(frame.boxScale)} opacity={frame.boxAlpha}>
          <path d={MDC_BOX_FILLED_PATH} fill={boxColor} />
        </g>
      )}
      {/* 勾 / 减号图标（源 = mtrl_ic_check_mark / mtrl_ic_indeterminate，pivot 16,16） */}
      {frame.iconVisible && (
        <g transform={at(frame.iconScale)} opacity={frame.iconAlpha}>
          <path d={iconD} fill={iconColor} />
        </g>
      )}
    </svg>
  );
};
