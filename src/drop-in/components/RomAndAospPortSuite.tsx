/**
 * RomAndAospPortSuite · Android 17 AOSP 与类原生 ROM 系统级移植核查套件
 * ============================================================
 * 【第 32 轮移植（2026-11-29）】自用户提供的上游包 aosp17-md3e-source
 * （AOSP M3 Expressive · Android 17 & Near-Stock ROM Port Lab，
 * Apache-2.0）src/components/RomAndAospPortSuite.tsx 原样并入本仓库；
 * 五张卡片（Predictive Back / UDFPS+Auth+Charging Ripple / QS Bounceable +
 * LineageOS Caffeine+NetworkTraffic + GrapheneOS PIN Scramble / WebGL2 GPU
 * Stretch Overscroll / androidx SwipeRefresh×CircularProgressDrawable）的
 * 全部常量与算式逐字保留，源文件依据见各卡片内标注。
 * 【本仓库适配点（仅两处，均为通道差异、不涉实现）】
 *  1. 图标：lucide-react → 本仓库官方 Material Symbols Rounded fill1 内联
 *     渲染器（第 27 轮全站去 npm 化铁律）；lucide Zap→官方 bolt、lucide
 *     Activity→官方 monitor_heart（Material Symbols 全通道查无 activity
 *     字形，HTTP 404 ×4 实测，见 materialSymbols.ts 第 32 轮补录注）。
 *  2. effectiveRasterDpr：本仓库自第 26 轮起统一收敛在 aosp/RippleEngine
 *     导出（全站口径单一来源），随 RippleEngine 导入；FAST_OUT_SLOW_IN 仍取
 *     自 aosp/interpolators。
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bluetooth,
  Coffee,
  Fingerprint,
  Flashlight,
  Lock,
  Shuffle,
  Wifi,
  Bolt,
  MonitorHeart,
} from '../icons';
import { hexToRgb01, hexToRgbaWave, M3ThemeTokens } from '../aosp/dynamicColor';
import {
  AOSP_AUTH_RIPPLE_DURATION,
  AOSP_RIPPLE_VIEW_DURATION,
  effectiveRasterDpr,
  getSharedRippleRenderer,
  RippleSession,
} from '../aosp/RippleEngine';
import { FAST_OUT_SLOW_IN } from '../aosp/interpolators';
import {
  AospSplineOverScroller,
  EDGE_STRETCH,
  EdgeStretchEffect,
  WebGL2StretchRenderer,
} from '../aosp/edgeStretch';
import {
  computePredictiveBackFrame,
  computePredictiveBackPostCommitFrame,
  formatCaffeineLabel,
  formatLineageNetworkTraffic,
  LINEAGE_CAFFEINE_DURATIONS_SEC,
  NetworkTrafficUnits,
  PREDICTIVE_BACK_AOSP17,
  PredictiveBackFrame,
  QS_TILE_AOSP17,
  scramblePinDigits,
} from '../aosp/romSystemModules';
import { stepSpring, SpringState, BACK_ANIMATION_SPRING } from '../aosp/spring';
import { AospExpressiveSlider } from './AospExpressiveSlider';

export interface RomAndAospPortSuiteProps {
  theme: M3ThemeTokens;
  isDark: boolean;
}

/* ============================================================================
 * 1. Android 17 Predictive Back Interactive Window (DefaultCrossActivityBackAnimation.kt)
 * ============================================================================ */
type BackPhase = 'idle' | 'dragging' | 'canceling' | 'post_commit' | 'committed';

const PredictiveBackCard: React.FC<{ theme: M3ThemeTokens; isDark: boolean }> = ({
  theme,
  isDark,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [swipeEdge, setSwipeEdge] = useState<'left' | 'right'>('left');
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<BackPhase>('idle');
  const [postCommitFrame, setPostCommitFrame] = useState<PredictiveBackFrame | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    width: number;
    lastProgress: number;
    lastTime: number;
    velocity: number;
    edge: 'left' | 'right';
  } | null>(null);
  const springRef = useRef<SpringState>({ value: 0, velocity: 0, target: 0 });
  const rafRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  const stopAnim = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  const resetToForeground = useCallback(() => {
    stopAnim();
    setPostCommitFrame(null);
    setPhase('idle');
    springRef.current = { value: 0, velocity: 0, target: 0 };
    setProgress(0);
  }, [stopAnim]);

  /**
   * Cancel transition: BackProgressAnimator springs rawProgress -> 0 (stiffness=1500, damping=1.0).
   */
  const animateCancelToZero = useCallback(() => {
    stopAnim();
    setPostCommitFrame(null);
    setPhase('canceling');
    springRef.current.target = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const running = stepSpring(springRef.current, dt, BACK_ANIMATION_SPRING, 0.001);
      const nextP = Math.max(0, Math.min(1, springRef.current.value));
      setProgress(nextP);
      if (running) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setProgress(0);
        setPhase('idle');
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [stopAnim]);

  /**
   * Phase 2 Post-Commit animation (DefaultCrossActivityBackAnimation.kt L104-138):
   * Captures current closing/entering pose and animates closing window outward/fade
   * (alpha = max(1 - 5*t, 0)) while entering expands 0.95 -> 1.0 over 450ms EMPHASIZED.
   */
  const runPostCommitExit = useCallback(
    (startProgress: number, releaseVelocity = 1.4) => {
      stopAnim();
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const width = containerRef.current?.clientWidth || 380;
      const startPose = computePredictiveBackFrame(startProgress, swipeEdge, width, isDark);

      if (reduced) {
        setPostCommitFrame(
          computePredictiveBackPostCommitFrame(startPose, 1, swipeEdge, width, 1)
        );
        setPhase('committed');
        resetTimerRef.current = window.setTimeout(resetToForeground, 1100);
        return;
      }

      setPhase('post_commit');
      setPostCommitFrame(startPose);

      const startVelScaled = Math.min(
        1000,
        Math.max(
          200,
          Math.abs(releaseVelocity) *
            PREDICTIVE_BACK_AOSP17.SPRING_SCALE_FACTOR *
            (1 - PREDICTIVE_BACK_AOSP17.MAX_SCALE) *
            2
        )
      );
      const flingSpring: SpringState = {
        value: PREDICTIVE_BACK_AOSP17.SPRING_SCALE_FACTOR,
        velocity: -startVelScaled,
        target: PREDICTIVE_BACK_AOSP17.SPRING_SCALE_FACTOR,
      };
      const flingConfig = {
        stiffness: PREDICTIVE_BACK_AOSP17.POST_COMMIT_FLING_STIFFNESS,
        dampingRatio: PREDICTIVE_BACK_AOSP17.POST_COMMIT_FLING_DAMPING,
      };

      const startTime = performance.now();
      let lastTime = startTime;
      let lastFlingScale = 1;

      const tick = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        stepSpring(flingSpring, dt, flingConfig, 0.05);
        lastFlingScale = Math.min(
          flingSpring.value / PREDICTIVE_BACK_AOSP17.SPRING_SCALE_FACTOR,
          1
        );

        const linear = Math.min(
          1,
          (now - startTime) / PREDICTIVE_BACK_AOSP17.POST_COMMIT_DURATION_MS
        );
        const frame = computePredictiveBackPostCommitFrame(
          startPose,
          linear,
          swipeEdge,
          width,
          lastFlingScale
        );
        setPostCommitFrame(frame);

        if (linear < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          setPhase('committed');
          resetTimerRef.current = window.setTimeout(resetToForeground, 1100);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [isDark, resetToForeground, stopAnim, swipeEdge]
  );

  useEffect(() => () => stopAnim(), [stopAnim]);

  const width = containerRef.current?.clientWidth || 380;
  const preFrame = computePredictiveBackFrame(progress, swipeEdge, width, isDark);
  const frame = postCommitFrame ?? preFrame;
  const thresholdMet = progress > 0.42;

  return (
    <div
      className="flex flex-col justify-between gap-4 rounded-3xl p-6"
      style={{
        backgroundColor: theme.surfaceContainerLow,
        border: `1px solid ${theme.outlineVariant}`,
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold" style={{ color: theme.onSurface }}>
            AOSP 17 预测性返回 (Predictive Back)
          </h3>
          <p className="mt-0.5 font-mono text-[11px]" style={{ color: theme.onSurfaceVariant }}>
            DefaultCrossActivityBackAnimation.kt · PRE_COMMIT(0.85) → POST_COMMIT(450ms EMPHASIZED)
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* r37 左右合一：删除「左侧滑/右侧滑」预选按钮组——原版系统左右边缘均监听
              同一手势（起手边动态决定镜像），交互入口收敛到画布本身 */}
          <button
            type="button"
            onClick={() =>
              runPostCommitExit(Math.max(progress, 0.55), 1.8)
            }
            style={{
              backgroundColor: theme.primaryContainer,
              color: theme.onPrimaryContainer,
            }}
            className="rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-transform active:scale-95"
          >
            触发退出动画
          </button>
        </div>
      </div>

      {/* Simulated Window Container */}
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          stopAnim();
          setPostCommitFrame(null);
          setPhase('dragging');
          // r37 左右合一：原版系统左右边缘均监听同一手势（SystemUI EdgeBackGestureHandler
          // 左右两侧注入同一回调）——起手边动态决定镜像方向，不再用按钮组预选
          const rect = e.currentTarget.getBoundingClientRect();
          const edge: 'left' | 'right' =
            e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
          setSwipeEdge(edge);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          dragRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            width: e.currentTarget.clientWidth,
            lastProgress: 0,
            lastTime: performance.now(),
            velocity: 0,
            edge,
          };
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d || d.pointerId !== e.pointerId) return;
          const now = performance.now();
          // delta 按 down 时快照的 edge 计算（state 异步，闭包取值同步安全）
          const delta = d.edge === 'left' ? e.clientX - d.startX : d.startX - e.clientX;
          const p = Math.max(0, Math.min(1, delta / Math.max(120, d.width * 0.65)));
          const dt = Math.max(0.008, (now - d.lastTime) / 1000);
          d.velocity = (p - d.lastProgress) / dt;
          d.lastProgress = p;
          d.lastTime = now;
          springRef.current.value = p;
          setProgress(p);
        }}
        onPointerUp={(e) => {
          const d = dragRef.current;
          if (!d || d.pointerId !== e.pointerId) return;
          dragRef.current = null;
          if (springRef.current.value > 0.42) {
            runPostCommitExit(springRef.current.value, d.velocity);
          } else {
            animateCancelToZero();
          }
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          animateCancelToZero();
        }}
        style={{
          backgroundColor: theme.surfaceContainerHighest,
          border: `1px solid ${theme.outlineVariant}`,
          touchAction: 'none',
        }}
        className="relative h-64 cursor-grab overflow-hidden rounded-2xl select-none active:cursor-grabbing"
      >
        {/* Entering Activity (Previous Activity beneath) */}
        <div
          className="absolute inset-0 flex flex-col justify-between p-5"
          style={{
            backgroundColor: theme.secondaryContainer,
            color: theme.onSecondaryContainer,
            transform: `translate3d(${frame.enteringTranslateX.toFixed(2)}px, 0, 0) scale(${frame.enteringScale.toFixed(4)})`,
            borderRadius: 20,
          }}
        >
          <div className="flex items-center justify-between text-xs font-mono opacity-85">
            <span>MODE_OPENING · Launcher / Previous Task</span>
            {phase === 'committed' && (
              <span
                className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: theme.primary,
                  color: theme.onPrimary,
                }}
              >
                已返回上一级 (450ms)
              </span>
            )}
          </div>
          <div className="space-y-1">
            <div className="font-display text-lg font-bold">上一级系统设置页</div>
            <div className="font-mono text-xs opacity-80 tabular-nums">
              scale {frame.enteringScale.toFixed(3)} · tx {frame.enteringTranslateX.toFixed(1)}dp
            </div>
          </div>
          <div
            className="h-2 w-24 rounded-full opacity-40"
            style={{ backgroundColor: theme.onSecondaryContainer }}
          />
        </div>

        {/* Scrim layer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-black"
          style={{ opacity: frame.scrimAlpha }}
        />

        {/* Closing Activity (Top Activity being swiped back — stays mounted through Phase 2 fade + slide) */}
        {phase !== 'committed' && (
          <div
            className="absolute inset-0 flex flex-col justify-between p-5 shadow-md"
            style={{
              backgroundColor: theme.surfaceContainerLowest,
              color: theme.onSurface,
              opacity: frame.closingAlpha,
              transform: `translate3d(${frame.closingTranslateX.toFixed(2)}px, 0, 0) scale(${frame.closingScale.toFixed(4)})`,
              borderRadius: frame.closingCornerRadius,
              border: `1px solid ${theme.outlineVariant}`,
            }}
          >
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-2 text-xs font-semibold">
                <ArrowLeft className="h-4 w-4" style={{ color: theme.primary }} />
                <span>
                  {phase === 'post_commit'
                    ? 'POST_COMMIT · 450ms EMPHASIZED 退出中'
                    : 'MODE_CLOSING · 当前 Activity'}
                </span>
              </div>
              <span className="font-mono text-[11px] tabular-nums" style={{ color: theme.primary }}>
                scale {frame.closingScale.toFixed(3)}
              </span>
            </div>

            <div className="space-y-2 text-center">
              <div className="font-display text-base font-bold">
                在此画布左或右边缘起手向内拖拽体验预测性返回
              </div>
              <div className="flex items-center justify-center">
                <span
                  className="rounded-full px-3 py-1 text-[11px] font-medium transition-colors"
                  style={{
                    backgroundColor: thresholdMet
                      ? theme.primaryContainer
                      : theme.surfaceContainerHigh,
                    color: thresholdMet ? theme.onPrimaryContainer : theme.onSurfaceVariant,
                  }}
                >
                  {phase === 'post_commit'
                    ? '触发 onGestureCommitted：外移淡出 + 下层放大归位'
                    : thresholdMet
                      ? '已超过 42% 阈值 · 松手执行 450ms 退出动画'
                      : '拉过 42% 松手触发退出，否则由 BackProgressAnimator 回弹'}
                </span>
              </div>
            </div>

            <div
              className="flex items-center justify-between font-mono text-[11px] tabular-nums"
              style={{ color: theme.onSurfaceVariant }}
            >
              <span>radius: {frame.closingCornerRadius.toFixed(1)}dp</span>
              <span>alpha: {frame.closingAlpha.toFixed(2)}</span>
              <span>scrim: {frame.scrimAlpha.toFixed(2)}</span>
            </div>
          </div>
        )}
      </div>

      <AospExpressiveSlider
        label="手动调节预测性返回进度 (BackEvent.progress)"
        accentHex={theme.primary}
        value={progress}
        min={0}
        max={1}
        step={0.01}
        formatValue={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => {
          stopAnim();
          setPostCommitFrame(null);
          setPhase(v > 0 ? 'dragging' : 'idle');
          springRef.current.value = v;
          setProgress(v);
        }}
        theme={theme}
      />
    </div>
  );
};

/* ============================================================================
 * 2. Pixel SystemUIGoogle UDFPS Dwell + Auth/Charging Ripple (DwellRippleShader.kt + RippleShader.kt)
 * ============================================================================ */
const PixelBiometricAndChargingCard: React.FC<{ theme: M3ThemeTokens }> = ({ theme }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const dwellRef = useRef<{ active: boolean; startMs: number; x: number; y: number } | null>(null);
  const sessionsRef = useRef<RippleSession[]>([]);
  const nextIdRef = useRef(1);
  const [statusLabel, setStatusLabel] = useState('按住指纹触发 DwellRippleShader.kt · 松手触发 AuthRippleController');

  const runLoop = useCallback(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) {
      rafRef.current = null;
      return;
    }
    const nowMs = performance.now();
    const renderer = getSharedRippleRenderer();
    if (!renderer.isSupported()) {
      rafRef.current = null;
      return;
    }

    const rect = stage.getBoundingClientRect();
    const dpr = effectiveRasterDpr(2.5);
    const wPx = Math.max(1, Math.round(rect.width * dpr));
    const hPx = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== wPx || canvas.height !== hPx) {
      canvas.width = wPx;
      canvas.height = hPx;
    }
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) {
      rafRef.current = null;
      return;
    }
    ctx2d.clearRect(0, 0, wPx, hPx);

    const dwell = dwellRef.current;
    if (dwell && dwell.active) {
      const elapsed = nowMs - dwell.startMs;
      const progress = Math.min(1, elapsed / 1400);
      renderer.renderDwell({
        widthPx: wPx,
        heightPx: hPx,
        originX: dwell.x * dpr,
        originY: dwell.y * dpr,
        maxRadius: 96 * dpr,
        progress,
        elapsedMs: elapsed,
        distortionStrength: 1.0,
        color: hexToRgbaWave(theme.primary, 0.72),
      });
      ctx2d.drawImage(renderer.canvas, 0, 0, wPx, hPx);
    }

    sessionsRef.current = sessionsRef.current.filter((s) => !s.finished);
    if (sessionsRef.current.length > 0) {
      // 本仓库 renderSessions 口径 = (CSS px, CSS px, dpr, nowMs)（第 26 轮收敛），
      // 上游 render(sessions, wPx, hPx, nowMs) 为设备像素口径——换算后等价调用
      renderer.renderSessions(
        sessionsRef.current,
        wPx / dpr,
        hPx / dpr,
        dpr,
        nowMs
      );
      ctx2d.drawImage(renderer.canvas, 0, 0, wPx, hPx);
    }

    if ((dwell && dwell.active) || sessionsRef.current.length > 0) {
      rafRef.current = requestAnimationFrame(runLoop);
    } else {
      rafRef.current = null;
    }
  }, [theme.primary]);

  const ensureLoop = useCallback(() => {
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(runLoop);
    }
  }, [runLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const triggerSystemUiRipple = (x: number, y: number, durationMs: number, label: string) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const dpr = effectiveRasterDpr(2.5);
    const session = new RippleSession(
      nextIdRef.current++,
      {
        mode: 'systemui',
        touchX: x,
        touchY: y,
        originX: x,
        originY: y,
        width: rect.width,
        height: rect.height,
        dpr,
        color: hexToRgbaWave(theme.primary, 0.45),
        sparkleColor: hexToRgbaWave(theme.onPrimaryContainer, 0.55),
        sparkleStrength: 0.3,
        distortionStrength: 1.0,
        systemUiShape: 'circle',
        hasMask: true,
        maskRadius: 16,
        densityScale: 2.1,
        speedMultiplier: 1.0,
        durationMs,
      },
      performance.now()
    );
    sessionsRef.current.push(session);
    setStatusLabel(label);
    ensureLoop();
  };

  return (
    <div
      className="flex flex-col justify-between gap-4 rounded-3xl p-6"
      style={{
        backgroundColor: theme.surfaceContainerLow,
        border: `1px solid ${theme.outlineVariant}`,
      }}
    >
      <div>
        <h3 className="text-base font-semibold" style={{ color: theme.onSurface }}>
          Pixel SystemUIGoogle 屏下指纹驻留与充电涟漪
        </h3>
        <p className="mt-0.5 font-mono text-[11px]" style={{ color: theme.onSurfaceVariant }}>
          DwellRippleShader.kt (phase1=3t+0.367) · AuthRippleController (800ms) · WiredChargingRippleController (1750ms)
        </p>
      </div>

      <div
        ref={stageRef}
        style={{
          backgroundColor: theme.surfaceContainerLowest,
          border: `1px solid ${theme.outlineVariant}`,
        }}
        className="relative flex h-64 flex-col items-center justify-between overflow-hidden rounded-2xl p-5 select-none"
      >
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        <div className="relative z-10 text-xs text-center font-medium" style={{ color: theme.onSurfaceVariant }}>
          {statusLabel}
        </div>

        {/* UDFPS Sensor Ring */}
        <button
          type="button"
          onPointerDown={(e) => {
            const stage = stageRef.current;
            const btn = e.currentTarget.getBoundingClientRect();
            if (!stage) return;
            const sr = stage.getBoundingClientRect();
            const cx = btn.left - sr.left + btn.width / 2;
            const cy = btn.top - sr.top + btn.height / 2;
            dwellRef.current = { active: true, startMs: performance.now(), x: cx, y: cy };
            setStatusLabel('DwellRippleShader.kt 驻留扭曲波形扩张中…');
            ensureLoop();
          }}
          onPointerUp={(e) => {
            if (!dwellRef.current) return;
            const { x, y } = dwellRef.current;
            dwellRef.current = null;
            triggerSystemUiRipple(
              x,
              y,
              AOSP_AUTH_RIPPLE_DURATION,
              'AuthRippleController: 800ms 解锁全屏脉冲'
            );
            void e;
          }}
          onPointerLeave={() => {
            dwellRef.current = null;
          }}
          style={{
            backgroundColor: theme.primaryContainer,
            color: theme.onPrimaryContainer,
            border: `2px solid ${theme.primary}`,
            touchAction: 'none',
          }}
          className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full shadow-xs transition-transform active:scale-95"
          aria-label="Hold UDFPS fingerprint sensor"
        >
          <Fingerprint className="h-7 w-7" />
        </button>

        <button
          type="button"
          onClick={() => {
            const rect = stageRef.current?.getBoundingClientRect();
            if (!rect) return;
            triggerSystemUiRipple(
              rect.width * 0.5,
              rect.height - 16,
              AOSP_RIPPLE_VIEW_DURATION,
              'WiredChargingRippleController: 1750ms max(w,h)×2 充电脉冲'
            );
          }}
          style={{
            backgroundColor: theme.secondaryContainer,
            color: theme.onSecondaryContainer,
          }}
          className="relative z-10 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          <Bolt className="h-3.5 w-3.5" />
          模拟有线快充插入 (1750ms)
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2.5 text-center font-mono text-xs tabular-nums">
        <div className="rounded-xl p-2.5" style={{ backgroundColor: theme.surfaceContainerLowest }}>
          <div className="text-[10px]" style={{ color: theme.onSurfaceVariant }}>Dwell Freq 1 / 2</div>
          <div className="font-semibold" style={{ color: theme.onSurface }}>0.012 / 0.018</div>
        </div>
        <div className="rounded-xl p-2.5" style={{ backgroundColor: theme.surfaceContainerLowest }}>
          <div className="text-[10px]" style={{ color: theme.onSurfaceVariant }}>AuthUnlock</div>
          <div className="font-semibold" style={{ color: theme.onSurface }}>800 ms</div>
        </div>
        <div className="rounded-xl p-2.5" style={{ backgroundColor: theme.surfaceContainerLowest }}>
          <div className="text-[10px]" style={{ color: theme.onSurfaceVariant }}>WiredCharging</div>
          <div className="font-semibold" style={{ color: theme.onSurface }}>1750 ms</div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. Android 17 InfiniteGrid QS Bounceable + LineageOS 24.0 Caffeine & NetworkTraffic + GrapheneOS PIN
 * ============================================================================ */
const ExpressiveQsAndRomExtensionsCard: React.FC<{ theme: M3ThemeTokens }> = ({ theme }) => {
  const [tiles, setTiles] = useState([
    { id: 'wifi', label: 'WLAN', sub: 'Android17_5G', active: true, icon: 'wifi' },
    { id: 'bt', label: '蓝牙', sub: 'Pixel Buds', active: true, icon: 'bt' },
    { id: 'torch', label: '手电筒', sub: '关闭', active: false, icon: 'torch' },
  ]);
  const [bouncedIdx, setBouncedIdx] = useState<number | null>(null);
  // A17 BounceableTileViewModel.kt L79 BounceSize = 8.dp；InfiniteGrid 典型
  // tile 宽 200dp → 8/200 = 4%，邻居受挤压取反向等值。定义在组件顶层，
  // 标准 tiles 与 Caffeine tile 两个渲染分支共用同一真源换算。
  const bounceScaleX = QS_TILE_AOSP17.BOUNCE_SIZE_DP / 200;

  // LineageOS 24.0 CaffeineTile.java state
  const [caffeineStep, setCaffeineStep] = useState<number>(-1); // -1 = off, 0..3 = DURATIONS index
  const [caffeineRemaining, setCaffeineRemaining] = useState<number>(0);

  // LineageOS 24.0 NetworkTraffic.java state
  const [trafficKbps, setTrafficKbps] = useState<number>(12400);
  const [trafficUnit, setTrafficUnit] = useState<NetworkTrafficUnits>('autobytes');

  // GrapheneOS 17 KeyguardPinBasedInputViewController.java state
  const [scrambleEnabled, setScrambleEnabled] = useState(true);
  // 首帧用确定性恒序（scramblePinDigits(false) = [1..0]），挂载后再打乱——
  // 上游为纯 CSR 应用（Vite）无水合环节；本仓库 Next.js SSG 下随机初值
  // 会使 SSR HTML 与客户端首帧不一致（React #418），如实标注此适配
  const [pinDigits, setPinDigits] = useState<number[]>(() => scramblePinDigits(false));
  const [enteredPin, setEnteredPin] = useState<string>('');

  useEffect(() => {
    setPinDigits(scramblePinDigits(scrambleEnabled));
      }, []);

  useEffect(() => {
    if (caffeineStep < 0) return;
    const dur = LINEAGE_CAFFEINE_DURATIONS_SEC[caffeineStep];
    if (dur < 0) return;
    const timer = window.setInterval(() => {
      setCaffeineRemaining((prev) => {
        if (prev <= 1) {
          setCaffeineStep(-1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [caffeineStep]);

  const triggerBounce = (idx: number) => {
    setBouncedIdx(idx);
    window.setTimeout(() => setBouncedIdx(null), QS_TILE_AOSP17.BOUNCE_DURATION_MS);
  };

  const toggleStandardTile = (idx: number) => {
    triggerBounce(idx);
    setTiles((prev) =>
      prev.map((t, i) =>
        i === idx
          ? {
              ...t,
              active: !t.active,
              sub: t.id === 'torch' ? (!t.active ? '已开启' : '关闭') : t.sub,
            }
          : t
      )
    );
  };

  const cycleCaffeine = () => {
    triggerBounce(3);
    const nextStep = (caffeineStep + 1) > LINEAGE_CAFFEINE_DURATIONS_SEC.length - 1 ? -1 : caffeineStep + 1;
    setCaffeineStep(nextStep);
    if (nextStep >= 0) {
      setCaffeineRemaining(LINEAGE_CAFFEINE_DURATIONS_SEC[nextStep]);
    } else {
      setCaffeineRemaining(0);
    }
  };

  const netFmt = formatLineageNetworkTraffic(trafficKbps, trafficUnit);

  return (
    <div
      className="flex flex-col justify-between gap-5 rounded-3xl p-6"
      style={{
        backgroundColor: theme.surfaceContainerLow,
        border: `1px solid ${theme.outlineVariant}`,
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold" style={{ color: theme.onSurface }}>
            Android 17 Expressive QS &amp; 类原生 ROM 系统扩展
          </h3>
          <p className="mt-0.5 font-mono text-[11px]" style={{ color: theme.onSurfaceVariant }}>
            shade_dimens.xml (24dp↔50dp) · BounceableTileViewModel.kt · LineageOS 24.0 · GrapheneOS 17
          </p>
        </div>
        {/* LineageOS NetworkTraffic live status bar readout */}
        <div
          className="inline-flex items-center gap-2 rounded-full px-3 py-1 font-mono text-xs tabular-nums"
          style={{
            backgroundColor: theme.surfaceContainerHigh,
            color: theme.onSurface,
          }}
        >
          <MonitorHeart className="h-3.5 w-3.5" style={{ color: theme.primary }} />
          <span>
            {netFmt.hiddenByThreshold ? 'AutoHide (<阈值)' : `${netFmt.value} ${netFmt.unit}`}
          </span>
        </div>
      </div>

      {/* QS 2x2 Expressive Grid with BounceableTileViewModel neighbor coupling */}
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((tile, idx) => {
          const isBouncing = bouncedIdx === idx;
          const isNeighborSqueezed =
            bouncedIdx !== null &&
            bouncedIdx !== idx &&
            Math.floor(bouncedIdx / 2) === Math.floor(idx / 2);
          const scaleX = isBouncing ? 1 + bounceScaleX : isNeighborSqueezed ? 1 - bounceScaleX : 1;
          const cornerRadius = tile.active
            ? QS_TILE_AOSP17.ACTIVE_TILE_CORNER_RADIUS_DP
            : QS_TILE_AOSP17.INACTIVE_TILE_CORNER_RADIUS_DP;

          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => toggleStandardTile(idx)}
              style={{
                height: QS_TILE_AOSP17.TILE_HEIGHT_DP,
                borderRadius: cornerRadius,
                backgroundColor: tile.active ? theme.primary : theme.surfaceContainerHighest,
                color: tile.active ? theme.onPrimary : theme.onSurface,
                transform: `scaleX(${scaleX})`,
                transition: `border-radius 280ms cubic-bezier(0.2,0,0,1), transform ${QS_TILE_AOSP17.BOUNCE_DURATION_MS}ms cubic-bezier(0.05,0,0,1), background-color 200ms ease`,
              }}
              className="flex items-center gap-3 px-4 text-left"
            >
              {/* A17 BounceableTileViewModel.kt L80-86：两段 keyframes
                  0→167ms BounceStartEasing(.05,0,0,1) 到 1.1、167→334ms
                  BounceEndEasing(1,0,.95,1) 回 1；Web 用两段 transition 复现。
                  ICON_BOUNCE_SCALE=1.1（既有）、TEXT_BOUNCE_SCALE=1.06 同步补齐。 */}
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center"
                style={{
                  borderRadius: tile.active
                    ? QS_TILE_AOSP17.ACTIVE_ICON_CORNER_RADIUS_DP
                    : QS_TILE_AOSP17.INACTIVE_ICON_CORNER_RADIUS_DP,
                  backgroundColor: tile.active
                    ? 'rgba(255,255,255,0.18)'
                    : theme.surfaceContainerLow,
                  transform: isBouncing ? `scale(${QS_TILE_AOSP17.ICON_BOUNCE_SCALE})` : 'scale(1)',
                  transition: `transform ${QS_TILE_AOSP17.BOUNCE_DURATION_MS / 2}ms cubic-bezier(0.05,0,0,1)`,
                }}
              >
                {tile.icon === 'wifi' && <Wifi className="h-5 w-5" />}
                {tile.icon === 'bt' && <Bluetooth className="h-5 w-5" />}
                {tile.icon === 'torch' && <Flashlight className="h-5 w-5" />}
              </span>
              <span
                className="min-w-0 origin-left"
                style={{
                  transform: isBouncing ? `scale(${QS_TILE_AOSP17.TEXT_BOUNCE_SCALE})` : 'scale(1)',
                  transition: `transform ${QS_TILE_AOSP17.BOUNCE_DURATION_MS / 2}ms cubic-bezier(0.05,0,0,1)`,
                }}
              >
                <span className="block text-sm font-semibold truncate">{tile.label}</span>
                <span className="block text-xs opacity-80 truncate">{tile.sub}</span>
              </span>
            </button>
          );
        })}

        {/* LineageOS 24.0 CaffeineTile.java */}
        {(() => {
          const active = caffeineStep >= 0;
          const isBouncing = bouncedIdx === 3;
          const isNeighborSqueezed = bouncedIdx === 2;
          return (
            <button
              type="button"
              onClick={cycleCaffeine}
              style={{
                height: QS_TILE_AOSP17.TILE_HEIGHT_DP,
                borderRadius: active
                  ? QS_TILE_AOSP17.ACTIVE_TILE_CORNER_RADIUS_DP
                  : QS_TILE_AOSP17.INACTIVE_TILE_CORNER_RADIUS_DP,
                backgroundColor: active ? theme.tertiaryContainer : theme.surfaceContainerHighest,
                color: active ? theme.onTertiaryContainer : theme.onSurface,
                transform: `scaleX(${isBouncing ? 1 + bounceScaleX : isNeighborSqueezed ? 1 - bounceScaleX : 1})`,
                transition: `border-radius 280ms cubic-bezier(0.2,0,0,1), transform ${QS_TILE_AOSP17.BOUNCE_DURATION_MS}ms cubic-bezier(0.05,0,0,1)`,
              }}
              className="flex items-center gap-3 px-4 text-left"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center"
                style={{
                  borderRadius: active
                    ? QS_TILE_AOSP17.ACTIVE_ICON_CORNER_RADIUS_DP
                    : QS_TILE_AOSP17.INACTIVE_ICON_CORNER_RADIUS_DP,
                  backgroundColor: active ? theme.tertiary : theme.surfaceContainerLow,
                  color: active ? theme.onTertiary : theme.onSurface,
                  transform: isBouncing ? `scale(${QS_TILE_AOSP17.ICON_BOUNCE_SCALE})` : 'scale(1)',
                  transition: `transform ${QS_TILE_AOSP17.BOUNCE_DURATION_MS / 2}ms cubic-bezier(0.05,0,0,1)`,
                }}
              >
                <Coffee className="h-5 w-5" />
              </span>
              <span
                className="min-w-0 origin-left"
                style={{
                  transform: isBouncing ? `scale(${QS_TILE_AOSP17.TEXT_BOUNCE_SCALE})` : 'scale(1)',
                  transition: `transform ${QS_TILE_AOSP17.BOUNCE_DURATION_MS / 2}ms cubic-bezier(0.05,0,0,1)`,
                }}
              >
                <span className="block text-sm font-semibold truncate">Caffeine (Lineage)</span>
                <span className="block font-mono text-xs opacity-85 tabular-nums truncate">
                  {active ? formatCaffeineLabel(caffeineRemaining) : '点击循环 5m/10m/30m/∞'}
                </span>
              </span>
            </button>
          );
        })()}
      </div>

      {/* LineageOS NetworkTraffic Rate Simulator + GrapheneOS 17 PIN Scrambling */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div
          className="space-y-3 rounded-2xl p-4"
          style={{
            backgroundColor: theme.surfaceContainerLowest,
            border: `1px solid ${theme.outlineVariant}`,
          }}
        >
          <div className="text-xs font-semibold" style={{ color: theme.onSurface }}>
            LineageOS NetworkTraffic.java 网速格式化
          </div>
          <AospExpressiveSlider
            label="模拟吞吐速率 (kbps)"
            accentHex={theme.primary}
            value={trafficKbps}
            min={0}
            max={40000}
            step={40}
            formatValue={(v) => `${v} kbps`}
            onChange={setTrafficKbps}
            theme={theme}
          />
          <div className="flex flex-wrap gap-1.5">
            {(['autobytes', 'kilobytes', 'megabytes', 'megabits'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setTrafficUnit(u)}
                style={{
                  backgroundColor: trafficUnit === u ? theme.primaryContainer : theme.surfaceContainer,
                  color: trafficUnit === u ? theme.onPrimaryContainer : theme.onSurfaceVariant,
                }}
                className="rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap"
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        <div
          className="space-y-3 rounded-2xl p-4"
          style={{
            backgroundColor: theme.surfaceContainerLowest,
            border: `1px solid ${theme.outlineVariant}`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: theme.onSurface }}>
              <Lock className="h-3.5 w-3.5" style={{ color: theme.primary }} />
              GrapheneOS 17 PIN 乱序
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !scrambleEnabled;
                setScrambleEnabled(next);
                setPinDigits(scramblePinDigits(next));
              }}
              style={{
                backgroundColor: scrambleEnabled ? theme.primaryContainer : theme.surfaceContainer,
                color: scrambleEnabled ? theme.onPrimaryContainer : theme.onSurfaceVariant,
              }}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap"
            >
              <Shuffle className="h-3 w-3" />
              {scrambleEnabled ? '已乱序' : '标准序'}
            </button>
          </div>

          <div
            className="flex h-7 items-center justify-between rounded-lg px-3 font-mono text-xs"
            style={{ backgroundColor: theme.surfaceContainer, color: theme.onSurface }}
          >
            <span>{enteredPin ? '•'.repeat(enteredPin.length) : 'ExtSettings PIN'}</span>
            {enteredPin && (
              <button
                type="button"
                onClick={() => setEnteredPin('')}
                className="text-[11px] hover:underline"
                style={{ color: theme.primary }}
              >
                清除
              </button>
            )}
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {pinDigits.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setEnteredPin((p) => (p.length < 8 ? p + String(d) : p));
                  if (scrambleEnabled) {
                    setPinDigits(scramblePinDigits(true));
                  }
                }}
                style={{
                  backgroundColor: theme.surfaceContainerHigh,
                  color: theme.onSurface,
                }}
                className="h-9 rounded-full font-mono text-xs font-semibold transition-transform active:scale-90"
              >
                {d}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. AOSP 17 Stretch Overscroll: WebGL2 GPU StretchEffect.cpp + SplineOverScroller
 * ============================================================================ */
function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

const STRETCH_ROWS = [
  { title: 'StretchEffect.cpp L44', detail: 'computeOverscrollStart() GPU 逐像素形变 (uInterpolationStrength = 0.7)' },
  { title: 'OverScroller.java L587', detail: 'SplineOverScroller 101点样条摩擦表 (INFLEXION = 0.35)' },
  { title: 'EdgeEffect.java L125', detail: `NATURAL_FREQUENCY = ${EDGE_STRETCH.NATURAL_FREQUENCY} · DAMPING_RATIO = ${EDGE_STRETCH.DAMPING_RATIO}` },
  { title: 'EdgeEffect.java L831', detail: 'dampStretchVector() 线性+指数阻尼映射' },
  { title: 'EdgeEffect.java L620', detail: 'onAbsorb() 边界撞击残余速度注入欠阻尼弹簧' },
  { title: 'ViewConfiguration.java', detail: 'SCROLL_FRICTION = 0.015 · mPhysicalCoeff = g*39.37*ppi*0.84' },
  { title: 'DisplayList RenderNode', detail: 'WebGL2 CLAMP_TO_EDGE 纹理采样（无行缝拆裂）' },
  { title: 'ValueAnimator', detail: 'prefers-reduced-motion 自动切换 TYPE_NONE 禁用特效' },
];

const EdgeStretchCard: React.FC<{ theme: M3ThemeTokens }> = ({ theme }) => {
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const backingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRendererRef = useRef<WebGL2StretchRenderer | null>(null);
  const startEdgeRef = useRef(new EdgeStretchEffect('start'));
  const endEdgeRef = useRef(new EdgeStretchEffect('end'));
  const scrollerRef = useRef(new AospSplineOverScroller(2.625));
  const scrollYRef = useRef(0);
  const maxScrollRef = useRef(180);
  const rafRef = useRef<number | null>(null);
  const wheelIdleRef = useRef<number | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    lastY: number;
    samples: { y: number; t: number }[];
  } | null>(null);

  const [readout, setReadout] = useState({
    distance: 0,
    vec: 0,
    scrollY: 0,
    velocity: 0,
    gpuReady: true,
  });

  const paintListToBacking = useCallback(
    (widthCss: number, heightCss: number, dpr: number) => {
      if (!backingCanvasRef.current) {
        backingCanvasRef.current = document.createElement('canvas');
      }
      const c = backingCanvasRef.current;
      const wPx = Math.max(1, Math.round(widthCss * dpr));
      const hPx = Math.max(1, Math.round(heightCss * dpr));
      if (c.width !== wPx || c.height !== hPx) {
        c.width = wPx;
        c.height = hPx;
      }
      const ctx = c.getContext('2d');
      if (!ctx) return c;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = theme.surfaceContainerLowest;
      ctx.fillRect(0, 0, widthCss, heightCss);

      const pad = 12;
      const rowH = 44;
      const gap = 8;
      const totalH = pad * 2 + STRETCH_ROWS.length * rowH + (STRETCH_ROWS.length - 1) * gap;
      maxScrollRef.current = Math.max(0, totalH - heightCss);
      const sy = Math.max(0, Math.min(maxScrollRef.current, scrollYRef.current));
      scrollYRef.current = sy;

      for (let i = 0; i < STRETCH_ROWS.length; i++) {
        const y = pad + i * (rowH + gap) - sy;
        if (y + rowH < -4 || y > heightCss + 4) continue;
        const row = STRETCH_ROWS[i];
        ctx.fillStyle = theme.surfaceContainer;
        drawRoundedRectPath(ctx, pad, y, widthCss - pad * 2, rowH, 12);
        ctx.fill();

        ctx.fillStyle = theme.primary;
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText(row.title, pad + 14, y + 18);

        ctx.fillStyle = theme.onSurfaceVariant;
        ctx.font = '400 11px "DM Sans", sans-serif';
        ctx.fillText(row.detail, pad + 14, y + 34, widthCss - pad * 2 - 28);
      }
      ctx.restore();
      return c;
    },
    [theme]
  );

  const renderFrame = useCallback(() => {
    const display = displayCanvasRef.current;
    if (!display) return;
    const widthCss = display.clientWidth || 480;
    const heightCss = display.clientHeight || 256;
    const dpr = effectiveRasterDpr(2.0);
    const wPx = Math.max(1, Math.round(widthCss * dpr));
    const hPx = Math.max(1, Math.round(heightCss * dpr));
    if (display.width !== wPx || display.height !== hPx) {
      display.width = wPx;
      display.height = hPx;
    }

    const startE = startEdgeRef.current;
    const endE = endEdgeRef.current;
    startE.size = heightCss;
    endE.size = heightCss;

    const backing = paintListToBacking(widthCss, heightCss, dpr);
    const active = startE.distance > 0 ? startE : endE;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stretchVec = reduced ? 0 : active.stretchVec;

    if (!glRendererRef.current) {
      glRendererRef.current = new WebGL2StretchRenderer();
    }
    const glr = glRendererRef.current;
    const dCtx = display.getContext('2d');
    if (dCtx) {
      dCtx.clearRect(0, 0, wPx, hPx);
      if (glr.isReady()) {
        glr.render(backing, 0, stretchVec);
        dCtx.drawImage(glr.canvas, 0, 0, wPx, hPx);
      } else {
        dCtx.drawImage(backing, 0, 0, wPx, hPx);
      }
    }

    setReadout({
      distance: active.distance,
      vec: stretchVec,
      scrollY: scrollYRef.current,
      velocity: scrollerRef.current.isFinished ? 0 : scrollerRef.current.currVelocity,
      gpuReady: glr.isReady(),
    });
  }, [paintListToBacking]);

  const tickMotion = useCallback(() => {
    const now = performance.now();
    const scroller = scrollerRef.current;
    let scrollerActive = false;

    if (!scroller.isFinished) {
      const res = scroller.update(now);
      scrollYRef.current = Math.max(0, Math.min(maxScrollRef.current, res.position));
      scrollerActive = res.active;
      if (res.hitBoundaryVelocity !== null) {
        if (res.hitBoundaryVelocity < 0) {
          // Flinging upward toward scrollY = 0 -> top/start stretch
          // （第 36 轮：移除外部 ×0.45 私改系数——EdgeEffect.java L498 stretch 分支
          //   mVelocity = velocity × ON_ABSORB_VELOCITY_ADJUSTMENT(13)，onAbsorb
          //   内部已放大，外部再缩即双重缩放，源码调用方直传残速）
          startEdgeRef.current.onAbsorb(Math.abs(res.hitBoundaryVelocity), now);
        } else {
          // Flinging downward toward maxScroll -> bottom/end stretch
          endEdgeRef.current.onAbsorb(Math.abs(res.hitBoundaryVelocity), now);
        }
      }
    }

    const s1 = startEdgeRef.current.tick(now);
    const s2 = endEdgeRef.current.tick(now);
    renderFrame();

    if (scrollerActive || s1 || s2) {
      rafRef.current = requestAnimationFrame(tickMotion);
    } else {
      rafRef.current = null;
    }
  }, [renderFrame]);

  const ensureLoop = useCallback(() => {
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(tickMotion);
    }
  }, [tickMotion]);

  useEffect(() => {
    renderFrame();
    const obs = new ResizeObserver(() => renderFrame());
    if (displayCanvasRef.current) obs.observe(displayCanvasRef.current);
    return () => {
      obs.disconnect();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (wheelIdleRef.current !== null) window.clearTimeout(wheelIdleRef.current);
      glRendererRef.current?.dispose();
      // dispose 后必须置空引用：renderFrame 身份随 theme 变化 → 本 effect 重跑，
      // 若复用已销毁渲染器（GL 对象已删但 JS 字段仍在 → isReady() 误报 true），
      // render() 全部 GL 调用静默失败 → 暗色切换后画布整块空白（第 32 轮渲染审计实修）
      glRendererRef.current = null;
    };
  }, [renderFrame]);

  return (
    <div
      className="flex flex-col justify-between gap-4 rounded-3xl p-6"
      style={{
        backgroundColor: theme.surfaceContainerLow,
        border: `1px solid ${theme.outlineVariant}`,
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold" style={{ color: theme.onSurface }}>
            GPU StretchEffect.cpp × SplineOverScroller
          </h3>
          <p className="mt-0.5 font-mono text-[11px]" style={{ color: theme.onSurfaceVariant }}>
            WebGL2 逐像素非线性 warp (0.7) · OverScroller 101点样条甩动 · ω=24.657
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums" style={{ color: theme.primary }}>
          dist {readout.distance.toFixed(3)} · vec {readout.vec.toFixed(4)}
        </span>
      </div>

      <canvas
        ref={displayCanvasRef}
        onPointerDown={(e) => {
          scrollerRef.current.abort();
          if (rafRef.current !== null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
          }
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          dragRef.current = {
            pointerId: e.pointerId,
            lastY: e.clientY,
            samples: [{ y: e.clientY, t: performance.now() }],
          };
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d || d.pointerId !== e.pointerId) return;
          const now = performance.now();
          const dy = e.clientY - d.lastY;
          d.lastY = e.clientY;
          d.samples.push({ y: e.clientY, t: now });
          if (d.samples.length > 6) d.samples.shift();

          const maxS = maxScrollRef.current;
          // Dragging down (dy > 0) scrolls content up (scrollY decreases)
          let remaining = -dy;
          if (remaining < 0 && scrollYRef.current > 0) {
            const consumed = Math.max(remaining, -scrollYRef.current);
            scrollYRef.current += consumed;
            remaining -= consumed;
          } else if (remaining > 0 && scrollYRef.current < maxS) {
            const consumed = Math.min(remaining, maxS - scrollYRef.current);
            scrollYRef.current += consumed;
            remaining -= consumed;
          }

          if (remaining < 0) {
            startEdgeRef.current.onPullDistance(-remaining, now);
          } else if (remaining > 0) {
            endEdgeRef.current.onPullDistance(remaining, now);
          }
          renderFrame();
        }}
        onPointerUp={(e) => {
          const d = dragRef.current;
          if (!d || d.pointerId !== e.pointerId) return;
          dragRef.current = null;
          const now = performance.now();

          if (startEdgeRef.current.distance > 0 || endEdgeRef.current.distance > 0) {
            startEdgeRef.current.onRelease(now);
            endEdgeRef.current.onRelease(now);
            ensureLoop();
            return;
          }

          // Compute fling velocity from last pointer samples -> OverScroller.SplineOverScroller
          const recent = d.samples.filter((s) => now - s.t <= 90);
          if (recent.length >= 2) {
            const first = recent[0];
            const last = recent[recent.length - 1];
            const dtSec = Math.max(0.012, (last.t - first.t) / 1000);
            const fingerVelY = (last.y - first.y) / dtSec;
            const scrollVel = -fingerVelY;
            if (Math.abs(scrollVel) > 120) {
              scrollerRef.current.setDensity(effectiveRasterDpr(3));
              scrollerRef.current.fling(
                scrollYRef.current,
                scrollVel,
                0,
                maxScrollRef.current,
                now
              );
              ensureLoop();
            }
          }
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          const now = performance.now();
          startEdgeRef.current.onRelease(now);
          endEdgeRef.current.onRelease(now);
          ensureLoop();
        }}
        onWheel={(e) => {
          e.preventDefault();
          scrollerRef.current.abort();
          const now = performance.now();
          const maxS = maxScrollRef.current;
          let remaining = e.deltaY;
          if (remaining < 0 && scrollYRef.current > 0) {
            const c = Math.max(remaining, -scrollYRef.current);
            scrollYRef.current += c;
            remaining -= c;
          } else if (remaining > 0 && scrollYRef.current < maxS) {
            const c = Math.min(remaining, maxS - scrollYRef.current);
            scrollYRef.current += c;
            remaining -= c;
          }
          if (remaining < 0) startEdgeRef.current.onPullDistance(-remaining * 0.65, now);
          else if (remaining > 0) endEdgeRef.current.onPullDistance(remaining * 0.65, now);
          renderFrame();
          if (wheelIdleRef.current !== null) window.clearTimeout(wheelIdleRef.current);
          wheelIdleRef.current = window.setTimeout(() => {
            const t = performance.now();
            startEdgeRef.current.onRelease(t);
            endEdgeRef.current.onRelease(t);
            ensureLoop();
          }, 120);
        }}
        style={{
          backgroundColor: theme.surfaceContainerLowest,
          border: `1px solid ${theme.outlineVariant}`,
          overscrollBehavior: 'contain',
          touchAction: 'none',
        }}
        className="h-64 w-full cursor-ns-resize rounded-2xl select-none"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: theme.onSurfaceVariant }}>
        <span className="font-mono tabular-nums">
          scroll {Math.round(readout.scrollY)}px · vel {Math.round(readout.velocity)}px/s · {readout.gpuReady ? 'WebGL2 GPU' : '2D Fallback'}
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const now = performance.now();
              scrollYRef.current = maxScrollRef.current * 0.6;
              scrollerRef.current.fling(scrollYRef.current, -3200, 0, maxScrollRef.current, now);
              ensureLoop();
            }}
            style={{ color: theme.primary }}
            className="font-medium hover:underline whitespace-nowrap"
          >
            样条甩动撞顶
          </button>
          <button
            type="button"
            onClick={() => {
              const now = performance.now();
              startEdgeRef.current.onAbsorb(260, now);
              ensureLoop();
            }}
            style={{ color: theme.primary }}
            className="font-medium hover:underline whitespace-nowrap"
          >
            onAbsorb(260)
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. androidx SwipeRefreshLayout × CircularProgressDrawable True Port
 *    Verified directly against androidx-main SwipeRefreshLayout.java & CircularProgressDrawable.java
 * ============================================================================ */
const SWIPE_REFRESH_CONST = {
  CIRCLE_DIAMETER: 40,
  CIRCLE_DIAMETER_LARGE: 56,
  DEFAULT_CIRCLE_TARGET: 64,
  DRAG_RATE: 0.5,
  MAX_ALPHA: 255,
  STARTING_PROGRESS_ALPHA: 76, // (int)(0.3f * 255)
  ALPHA_ANIMATION_DURATION: 300, // SwipeRefreshLayout.java L107
  MAX_PROGRESS_ANGLE: 0.8,
  MIN_PROGRESS_ARC: 0.01,
  RING_ROTATION: 0.21, // 1f - (0.8f - 0.01f)
  ANIMATION_DURATION: 1332,
  GROUP_FULL_ROTATION: 216, // 1080f / 5f
  SHRINK_OFFSET: 0.5,
  COLOR_CHANGE_OFFSET: 0.75,
  ANIMATE_TO_TRIGGER_DURATION: 200,
  ANIMATE_TO_START_DURATION: 200,
  SCALE_DOWN_DURATION: 150,
  DECELERATE_FACTOR: 2,
} as const;

function decelerate2(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, SWIPE_REFRESH_CONST.DECELERATE_FACTOR);
}

/* evaluateColorChange 真值（CircularProgressDrawable.java L476-491）：ArgbEvaluator
   线性 RGB 通道插值；Web 端等价实现。 */
function mixCssColors(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb01(a);
  const [r2, g2, b2] = hexToRgb01(b);
  const k = Math.max(0, Math.min(1, t));
  const ch = (x: number, y: number) => Math.round((x + (y - x) * k) * 255);
  return `rgb(${ch(r1, r2)},${ch(g1, g2)},${ch(b1, b2)})`;
}

const SwipeRefreshCard: React.FC<{ theme: M3ThemeTokens; isDark: boolean }> = ({
  theme,
  isDark,
}) => {
  const [large, setLarge] = useState(false);
  const [useMonetColors, setUseMonetColors] = useState(true);
  const [phase, setPhase] = useState<'idle' | 'drag' | 'to_trigger' | 'spinner' | 'finishing' | 'to_start'>('idle');
  const [pullOverscrollPx, setPullOverscrollPx] = useState(0);
  const [items, setItems] = useState([
    'Android 17 SwipeRefreshLayout.java · moveSpinner() 弹弓曲线',
    'CircularProgressDrawable.java · 1332ms 扫描 + 216° 组旋转',
    'drawTriangle() · 切向箭头随 startAngle + sweepAngle 旋转',
  ]);

  const spinnerCanvasRef = useRef<HTMLCanvasElement>(null);
  const dragStartYRef = useRef(0);
  const dragOverscrollRef = useRef(0);
  const targetYRef = useRef(0);
  const ringStateRef = useRef({
    startTrim: 0,
    endTrim: 0,
    rotation: 0,
    groupRotation: 0,
    arrowScale: 0,
    showArrow: true,
    alpha: 0,
    scale: 1,
    colorIndex: 0,
    startingStartTrim: 0,
    startingEndTrim: 0,
    startingRotation: 0,
    rotationCount: 0,
    colorBlend: 0,
    alphaFrom: 0,
    alphaTo: 0,
    alphaAt: 0,
    offsetY: -40,
  });
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const boxSize = large
    ? SWIPE_REFRESH_CONST.CIRCLE_DIAMETER_LARGE
    : SWIPE_REFRESH_CONST.CIRCLE_DIAMETER;

  const paletteColors = useMonetColors
    ? [theme.primary, theme.tertiary, theme.secondary]
    : [isDark ? '#FFFFFF' : '#000000'];

  const drawSpinner = useCallback(() => {
    const canvas = spinnerCanvasRef.current;
    if (!canvas) return;
    const dpr = effectiveRasterDpr(2.5);
    const px = Math.round(boxSize * dpr);
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const st = ringStateRef.current;
    ctx.clearRect(0, 0, px, px);
    ctx.save();
    ctx.scale(dpr, dpr);

    // Geometry directly in dp inside 40dp / 56dp CircleImageView (CircularProgressDrawable.java L80-91)
    const centerRadius = large ? 11 : 7.5;
    const strokeWidth = large ? 3 : 2.5;
    const arrowWidth = large ? 12 : 10;
    const arrowHeight = large ? 6 : 5;
    // 真源 CircularProgressDrawable.draw() L694：arcRadius =
    // mRingCenterRadius + mStrokeWidth/2f。drawArc 的 arcBounds 与
    // drawTriangle L732 的 centerRadius 同源，故在此统一定义一次。
    const arcRadius = centerRadius + strokeWidth * 0.5;
    const cx = boxSize * 0.5;
    const cy = boxSize * 0.5;

    // startAlphaAnimation（SwipeRefreshLayout.java，ALPHA_ANIMATION_DURATION=300ms，
    // Animation 默认 AccelerateDecelerate 插值 = easeInOutSine）：低于触发线
    // alpha 收敛 STARTING_PROGRESS_ALPHA(0.3)，过线收敛 MAX_ALPHA(1.0)。
    const alphaP = Math.min(
      1,
      Math.max(0, (performance.now() - st.alphaAt) / SWIPE_REFRESH_CONST.ALPHA_ANIMATION_DURATION)
    );
    const alphaEase = 0.5 - Math.cos(Math.PI * alphaP) / 2;
    st.alpha = st.alphaFrom + (st.alphaTo - st.alphaFrom) * alphaEase;
    ctx.globalAlpha = Math.max(0, Math.min(1, st.alpha));
    ctx.translate(cx, cy);
    ctx.rotate((st.groupRotation * Math.PI) / 180);

    // updateRingColor（L498-507）+ evaluateColorChange（L476-491，ArgbEvaluator
    // 线性 RGB 混色）：每圈最后 25%（COLOR_CHANGE_OFFSET=0.75 起）从当前色
    // 渐变到下一色；此前实现为整圈切换色板瞬时跳变（渲染缺陷，本轮回源修复）。
    const colorIdx = st.colorIndex % paletteColors.length;
    const activeColor =
      st.colorBlend > 0
        ? mixCssColors(
            paletteColors[colorIdx],
            paletteColors[(colorIdx + 1) % paletteColors.length],
            st.colorBlend
          )
        : paletteColors[colorIdx];
    const startAngleDeg = (st.startTrim + st.rotation) * 360;
    const endAngleDeg = (st.endTrim + st.rotation) * 360;
    const sweepDeg = endAngleDeg - startAngleDeg;

    if (Math.abs(sweepDeg) > 0.2) {
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = strokeWidth;
      ctx.lineCap = 'square';
      // 【第 40 轮对齐】ctx.arc 半径统一取上面定义的 arcRadius（真源
      // L700-703）；原误用 centerRadius 会让箭头浮在弧外侧 strokeWidth/2。
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        arcRadius,
        (startAngleDeg * Math.PI) / 180,
        (endAngleDeg * Math.PI) / 180
      );
      ctx.stroke();
    }

    // CircularProgressDrawable.java L730-752 exact tangential drawTriangle()
    if (st.showArrow && st.arrowScale > 0.02 && sweepDeg > 1) {
      const aw = arrowWidth * st.arrowScale;
      const ah = arrowHeight * st.arrowScale;
      const inset = aw * 0.5;
      ctx.save();
      ctx.rotate((endAngleDeg * Math.PI) / 180);
      // drawTriangle L732：translate 的 centerRadius = min(bounds)/2
      // = arcRadius = mRingCenterRadius + strokeWidth/2（draw() L694）
      // 真源 drawTriangle L732-743：centerRadius = min(bounds)/2 = arcRadius；
      // offset = (arcRadius + cx - inset, cy + strokeWidth/2)。与上记 arcRadius 同源。
      ctx.translate(arcRadius - inset, strokeWidth * 0.5);
      ctx.fillStyle = activeColor;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(aw, 0);
      ctx.lineTo(aw * 0.5, ah);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }, [boxSize, large, paletteColors]);

  // Apply SwipeRefreshLayout.java L1156 moveSpinner() slingshot curve
  const applyDragSpinner = useCallback(
    (overscrollTop: number) => {
      const target = SWIPE_REFRESH_CONST.DEFAULT_CIRCLE_TARGET;
      const originalDragPercent = overscrollTop / target;
      const dragPercent = Math.min(1, Math.abs(originalDragPercent));
      const adjustedPercent = Math.max(dragPercent - 0.4, 0) * (5 / 3);
      const extraOS = Math.abs(overscrollTop) - target;
      const slingshotDist = target;
      const tensionSlingshotPercent = Math.max(
        0,
        Math.min(extraOS, slingshotDist * 2) / slingshotDist
      );
      const tensionPercent =
        (tensionSlingshotPercent / 4 - Math.pow(tensionSlingshotPercent / 4, 2)) * 2;
      const extraMove = slingshotDist * tensionPercent * 2;
      const originalOffsetTop = -boxSize;
      const targetY = originalOffsetTop + (slingshotDist * dragPercent + extraMove);
      targetYRef.current = targetY;

      const strokeStart = adjustedPercent * 0.8;
      const rotation = (-0.25 + 0.4 * adjustedPercent + tensionPercent * 2) * 0.5;

      ringStateRef.current = {
        ...ringStateRef.current,
        startTrim: 0,
        endTrim: Math.min(SWIPE_REFRESH_CONST.MAX_PROGRESS_ANGLE, strokeStart),
        rotation,
        groupRotation: 0,
        arrowScale: Math.min(1, adjustedPercent),
        showArrow: true,
        alphaFrom: ringStateRef.current.alpha,
        // moveSpinner（L1193-1200）：低于触发线动画收敛 STARTING_PROGRESS_ALPHA，
        // 过线收敛 MAX_ALPHA——原线性 dragPercent ramp 查无源码依据（本轮清除）。
        alphaTo:
          overscrollTop <= 0
            ? 0
            : overscrollTop < target
              ? SWIPE_REFRESH_CONST.STARTING_PROGRESS_ALPHA / 255
              : 1,
        alphaAt: performance.now(),
        scale: 1,
        offsetY: targetY,
      };
      setPullOverscrollPx(overscrollTop);
      // r37：移除 drawSpinner() 直调——单帧绘制时 alphaAt 刚置 now，alphaP≈0 画透明帧；
      // drag 期 alpha/绘制由 phase==='drag' 的 rAF 循环逐帧驱动（见 effect）。
    },
    [boxSize, drawSpinner]
  );

  const pillRef = useRef<HTMLDivElement>(null);
  const updatePillDom = useCallback(() => {
    if (!pillRef.current) return;
    const st = ringStateRef.current;
    pillRef.current.style.transform = `translate3d(-50%, ${st.offsetY.toFixed(2)}px, 0) scale(${st.scale.toFixed(4)})`;
    pillRef.current.style.opacity = st.offsetY <= -boxSize + 1 ? '0' : '1';
  }, [boxSize]);

  useEffect(() => {
    if (phase === 'idle') {
      ringStateRef.current.offsetY = -boxSize;
      ringStateRef.current.scale = 1;
      ringStateRef.current.alpha = 0;
      updatePillDom();
      drawSpinner();
      return;
    }
    if (phase === 'drag') {
      // r37 破案（实测探针）：alpha 渐变由 drawSpinner 内部按 alphaAt 时间求值，
      // 但 drag 期若无逐帧驱动，move 事件只画单帧 → alphaP≈0 → globalAlpha=0
      // 全透明（弧/箭头不可见的直接根因）。源码侧 alpha 由 AlphaAnimation 逐帧
      // 驱动（SwipeRefreshLayout.java L107 ALPHA_ANIMATION_DURATION=300、L578-585
      // startAlphaAnimation）——drag 期 rAF 循环逐帧重绘等价回源。
      let alive = true;
      const tick = () => {
        if (!alive) return;
        updatePillDom();
        drawSpinner();
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
      return () => {
        alive = false;
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      };
    }

    let alive = true;
    const startTs = performance.now();
    const startOffset = ringStateRef.current.offsetY;

    if (phase === 'to_start') {
      const tick = (now: number) => {
        if (!alive) return;
        const p = Math.min(1, (now - startTs) / SWIPE_REFRESH_CONST.ANIMATE_TO_START_DURATION);
        const eased = decelerate2(p);
        ringStateRef.current.offsetY = startOffset + (-boxSize - startOffset) * eased;
        ringStateRef.current.alpha = Math.max(0, 1 - p);
        updatePillDom();
        drawSpinner();
        if (p < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          setPullOverscrollPx(0);
          setPhase('idle');
        }
      };
      rafRef.current = requestAnimationFrame(tick);
      return () => {
        alive = false;
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      };
    }

    if (phase === 'to_trigger') {
      // 真值时序（r37 重推，两路并行）：
      // 位移路：SwipeRefreshLayout.java L109 ANIMATE_TO_TRIGGER_DURATION=200ms，
      //   终点 = mOriginalOffsetTop + DEFAULT_CIRCLE_TARGET（L447 起点=-mCircleDiameter）
      //   → -boxSize + 64（旧实现 64−boxSize×0.5 差 20px，实测实证）。
      // 弧路：CPD.start()（L450-453）——拖拽弧非闭合 → mFinishing=true，
      //   duration=ANIMATION_DURATION/2=666ms（L109 ANIMATION_DURATION=1332），
      //   applyFinishTranslation（L513-527）：startTrim 向 startingEndTrim−MIN 收拢、
      //   endTrim 不动、rotation→floor(startingRotation/MAX_PROGRESS_ARC)+1、
      //   updateRingColor 换色插值——箭头全程保持显示，骑在弧端（showArrow 不缩）。
      // repeat 回调（L603-610）：666ms 快照 storeOriginals+goToNextColor+showArrow=false
      //   → 转正常轮（1332ms）。
      const targetEnd = -boxSize + SWIPE_REFRESH_CONST.DEFAULT_CIRCLE_TARGET;
      const FINISH_DURATION =
        SWIPE_REFRESH_CONST.ANIMATION_DURATION / 2; // 1332/2 = 666（CPD L452）
      const st0 = ringStateRef.current;
      const finishFrom = {
        startTrim: st0.startTrim,
        endTrim: st0.endTrim,
        rotation: st0.rotation,
        arrowScale: st0.arrowScale,
      };
      const targetRotation =
        Math.floor(finishFrom.rotation / SWIPE_REFRESH_CONST.MAX_PROGRESS_ANGLE) + 1;
      const MIN_ARC = SWIPE_REFRESH_CONST.MIN_PROGRESS_ARC;
      let snapshotted = false;
      const tick = (now: number) => {
        if (!alive) return;
        const elapsed = now - startTs;
        // 位移路（200ms）
        const pPos = Math.min(1, elapsed / SWIPE_REFRESH_CONST.ANIMATE_TO_TRIGGER_DURATION);
        ringStateRef.current.offsetY =
          startOffset + (targetEnd - startOffset) * decelerate2(pPos);
        // 弧路（666ms mFinishing）
        const pFin = Math.min(1, elapsed / FINISH_DURATION);
        if (pFin < 1) {
          const st = ringStateRef.current;
          st.startTrim =
            finishFrom.startTrim +
            (finishFrom.endTrim - MIN_ARC - finishFrom.startTrim) * pFin;
          st.endTrim = finishFrom.endTrim;
          st.rotation =
            finishFrom.rotation +
            (targetRotation - finishFrom.rotation) * pFin;
          st.arrowScale = finishFrom.arrowScale; // 箭头保持，骑弧端
        } else if (!snapshotted) {
          // onAnimationRepeat（CPD L603-610）：快照转正常轮
          snapshotted = true;
          const st = ringStateRef.current;
          st.showArrow = false;
          st.startingStartTrim = st.startTrim;
          st.startingEndTrim = st.endTrim;
          st.startingRotation = st.rotation;
          st.colorIndex = (st.colorIndex + 1) % paletteColors.length;
          st.rotationCount = 0;
        }
        ringStateRef.current.alpha = 1;
        updatePillDom();
        drawSpinner();
        if (pPos < 1 || !snapshotted) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          setPhase('spinner');
        }
      };
      rafRef.current = requestAnimationFrame(tick);
      return () => {
        alive = false;
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      };
    }

    if (phase === 'spinner') {
      let prevCycle = 0;
      const tick = (now: number) => {
        if (!alive) return;
        const totalElapsed = now - startTs;
        const cycle = Math.floor(totalElapsed / SWIPE_REFRESH_CONST.ANIMATION_DURATION);
        const t = (totalElapsed % SWIPE_REFRESH_CONST.ANIMATION_DURATION) / SWIPE_REFRESH_CONST.ANIMATION_DURATION;

        if (cycle > prevCycle) {
          prevCycle = cycle;
          const st = ringStateRef.current;
          st.rotationCount = (st.rotationCount + 1) % 5;
          st.colorIndex = (st.colorIndex + 1) % paletteColors.length;
          st.startingRotation = st.rotation;
          // storeOriginals（L935-939）：startingStartTrim = 当前 startTrim
          // （原误存 endTrim，弧形锚点逐圈前跳 MIN——本轮回源修复）
          st.startingStartTrim = st.startTrim;
          st.startingEndTrim = st.endTrim;
        }

        const st = ringStateRef.current;
        let startTrim: number;
        let endTrim: number;
        if (t < SWIPE_REFRESH_CONST.SHRINK_OFFSET) {
          const scaledTime = t / SWIPE_REFRESH_CONST.SHRINK_OFFSET;
          startTrim = st.startingStartTrim;
          endTrim =
            startTrim +
            (SWIPE_REFRESH_CONST.MAX_PROGRESS_ANGLE - SWIPE_REFRESH_CONST.MIN_PROGRESS_ARC) *
              FAST_OUT_SLOW_IN(scaledTime) +
            SWIPE_REFRESH_CONST.MIN_PROGRESS_ARC;
        } else {
          const scaledTime =
            (t - SWIPE_REFRESH_CONST.SHRINK_OFFSET) / (1 - SWIPE_REFRESH_CONST.SHRINK_OFFSET);
          endTrim =
            st.startingStartTrim +
            (SWIPE_REFRESH_CONST.MAX_PROGRESS_ANGLE - SWIPE_REFRESH_CONST.MIN_PROGRESS_ARC);
          startTrim =
            endTrim -
            ((SWIPE_REFRESH_CONST.MAX_PROGRESS_ANGLE - SWIPE_REFRESH_CONST.MIN_PROGRESS_ARC) *
              (1 - FAST_OUT_SLOW_IN(scaledTime)) +
              SWIPE_REFRESH_CONST.MIN_PROGRESS_ARC);
        }

        st.startTrim = startTrim;
        st.endTrim = endTrim;
        st.rotation = st.startingRotation + SWIPE_REFRESH_CONST.RING_ROTATION * t;
        st.groupRotation = SWIPE_REFRESH_CONST.GROUP_FULL_ROTATION * (t + st.rotationCount);
        st.colorBlend =
          t > SWIPE_REFRESH_CONST.COLOR_CHANGE_OFFSET
            ? (t - SWIPE_REFRESH_CONST.COLOR_CHANGE_OFFSET) /
              (1 - SWIPE_REFRESH_CONST.COLOR_CHANGE_OFFSET)
            : 0;
        st.alpha = 1;
        updatePillDom();
        drawSpinner();
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);

      timerRef.current = window.setTimeout(() => {
        setItems((prev) => [
          `刷新完成 · ${new Date().toLocaleTimeString('zh-CN')} (SwipeRefreshLayout onRefresh)`,
          ...prev.slice(0, 2),
        ]);
        setPhase('finishing');
      }, 1800);

      return () => {
        alive = false;
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      };
    }

    if (phase === 'finishing') {
      const tick = (now: number) => {
        if (!alive) return;
        const p = Math.min(1, (now - startTs) / SWIPE_REFRESH_CONST.SCALE_DOWN_DURATION);
        ringStateRef.current.scale = 1 - p;
        ringStateRef.current.alpha = 1 - p;
        updatePillDom();
        drawSpinner();
        if (p < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          setPullOverscrollPx(0);
          setPhase('idle');
        }
      };
      rafRef.current = requestAnimationFrame(tick);
      return () => {
        alive = false;
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      };
    }
  }, [boxSize, drawSpinner, paletteColors.length, phase, updatePillDom]);

  return (
    <div
      className="flex flex-col justify-between gap-4 rounded-3xl p-6 lg:col-span-2"
      style={{
        backgroundColor: theme.surfaceContainerLow,
        border: `1px solid ${theme.outlineVariant}`,
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold" style={{ color: theme.onSurface }}>
            androidx SwipeRefreshLayout × CircularProgressDrawable 真值移植
          </h3>
          <p className="mt-0.5 font-mono text-[11px]" style={{ color: theme.onSurfaceVariant }}>
            CircleImageView ({boxSize}dp) · DRAG_RATE=0.5 · target=64dp · 1332ms/216° · CENTER_RADIUS={large ? 11 : 7.5}dp
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLarge((v) => !v)}
            style={{
              backgroundColor: large ? theme.primaryContainer : theme.surfaceContainerHigh,
              color: large ? theme.onPrimaryContainer : theme.onSurfaceVariant,
              borderColor: large ? theme.primary : theme.outlineVariant,
            }}
            className="rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap"
          >
            {large ? 'LARGE 56dp (r=11)' : 'DEFAULT 40dp (r=7.5)'}
          </button>
          <button
            type="button"
            onClick={() => setUseMonetColors((v) => !v)}
            style={{
              backgroundColor: useMonetColors ? theme.secondaryContainer : theme.surfaceContainerHigh,
              color: useMonetColors ? theme.onSecondaryContainer : theme.onSurfaceVariant,
              borderColor: useMonetColors ? theme.secondary : theme.outlineVariant,
            }}
            className="rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap"
          >
            {useMonetColors ? 'Monet 多色轮换' : '默认 Color.BLACK'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (phase !== 'idle') return;
              ringStateRef.current.offsetY = SWIPE_REFRESH_CONST.DEFAULT_CIRCLE_TARGET * 0.65;
              ringStateRef.current.scale = 1;
              ringStateRef.current.alpha = 1;
              ringStateRef.current.showArrow = false;
              setPhase('spinner');
            }}
            style={{
              backgroundColor: theme.primary,
              color: theme.onPrimary,
            }}
            className="rounded-full px-3.5 py-1 text-xs font-medium whitespace-nowrap"
          >
            触发刷新
          </button>
        </div>
      </div>

      <div
        onPointerDown={(e) => {
          if (phase !== 'idle') return;
          dragStartYRef.current = e.clientY;
          dragOverscrollRef.current = 0;
          setPhase('drag');
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
        onPointerMove={(e) => {
          if (phase !== 'drag') return;
          const dy = e.clientY - dragStartYRef.current;
          const overscrollTop = Math.max(0, dy * SWIPE_REFRESH_CONST.DRAG_RATE);
          dragOverscrollRef.current = overscrollTop;
          applyDragSpinner(overscrollTop);
          updatePillDom();
        }}
        onPointerUp={() => {
          if (phase !== 'drag') return;
          if (dragOverscrollRef.current >= SWIPE_REFRESH_CONST.DEFAULT_CIRCLE_TARGET) {
            setPhase('to_trigger');
          } else {
            setPhase('to_start');
          }
        }}
        onPointerCancel={() => {
          if (phase === 'drag') setPhase('to_start');
        }}
        style={{
          backgroundColor: theme.surfaceContainerLowest,
          border: `1px solid ${theme.outlineVariant}`,
          touchAction: 'none',
        }}
        className="relative h-64 cursor-grab overflow-hidden rounded-2xl p-4 select-none active:cursor-grabbing"
      >
        {/* CircleImageView elevated container (SwipeRefreshLayout.java) */}
        <div
          ref={pillRef}
          style={{
            width: boxSize,
            height: boxSize,
            backgroundColor: isDark ? theme.surfaceContainerHigh : '#FAFAFA',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.16)',
            left: '50%',
            top: 0,
            opacity: 0,
            transform: `translate3d(-50%, -${boxSize}px, 0)`,
          }}
          className="pointer-events-none absolute z-10 flex items-center justify-center rounded-full"
        >
          <canvas ref={spinnerCanvasRef} style={{ width: boxSize, height: boxSize }} />
        </div>

        <div className="space-y-2.5 pt-2">
          <div className="flex items-center justify-between text-xs" style={{ color: theme.onSurfaceVariant }}>
            <span>在区域内向下拖拽越过 64dp 触发线（当前拉距 {pullOverscrollPx.toFixed(1)}dp）</span>
            <span className="font-mono font-semibold" style={{ color: theme.primary }}>
              {phase}
            </span>
          </div>
          {items.map((txt) => (
            <div
              key={txt}
              className="rounded-xl px-4 py-3 text-xs"
              style={{
                backgroundColor: theme.surfaceContainer,
                color: theme.onSurface,
              }}
            >
              {txt}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const RomAndAospPortSuite: React.FC<RomAndAospPortSuiteProps> = ({ theme, isDark }) => {
  return (
    <section id="rom-suite" className="scroll-mt-24 space-y-6">
      <div>
        <h2
          className="font-display text-2xl font-bold tracking-tight"
          style={{ color: theme.onSurface }}
        >
          Android 17 AOSP 与类原生 ROM 系统级移植核查套件
        </h2>
        <p className="mt-1 text-sm" style={{ color: theme.onSurfaceVariant }}>
          全部基于 <code className="font-mono text-xs">android-17.0.0_r1</code>、Pixel SystemUI、
          LineageOS <code className="font-mono text-xs">lineage-24.0</code>、GrapheneOS{' '}
          <code className="font-mono text-xs">17</code> 与{' '}
          <code className="font-mono text-xs">androidx.swiperefreshlayout</code> 真实系统源码直译移植。
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <PredictiveBackCard theme={theme} isDark={isDark} />
        <PixelBiometricAndChargingCard theme={theme} />
        <ExpressiveQsAndRomExtensionsCard theme={theme} />
        <EdgeStretchCard theme={theme} />
        <SwipeRefreshCard theme={theme} isDark={isDark} />
      </div>
    </section>
  );
};
