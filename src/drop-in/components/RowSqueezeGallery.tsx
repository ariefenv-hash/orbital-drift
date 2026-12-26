"use client";
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Heart,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from '../icons';
import { hexToRgbaWave, M3ThemeTokens } from '../aosp/dynamicColor';
import {
  M3_SPRING_EXPRESSIVE_FAST,
  M3_SPRING_STANDARD_FAST,
  SpringState,
  stepSpring,
} from '../aosp/spring';
import { AospRippleSurface } from './AospRippleSurface';
import { LabConfigState } from './InteractiveLab';

interface RowSqueezeGalleryProps {
  isDark: boolean;
  config: LabConfigState;
  theme: M3ThemeTokens;
}

type SpringPresetKey = 'expressive' | 'standard';

export const RowSqueezeGallery: React.FC<RowSqueezeGalleryProps> = ({
  isDark,
  config,
  theme,
}) => {
  const [springPreset, setSpringPreset] = useState<SpringPresetKey>('expressive');
  const [bounceAmplitudeDp, setBounceAmplitudeDp] = useState<number>(8);

  const [groupSelectedIdx, setGroupSelectedIdx] = useState<number>(1);
  const [groupPressedIdx, setGroupPressedIdx] = useState<number | null>(null);
  const [groupPlaying, setGroupPlaying] = useState<boolean>(false);
  const [groupLiked, setGroupLiked] = useState<boolean>(false);
  const [groupIncreases, setGroupIncreases] = useState<number[]>([0, 0, 0, 0]);
  const groupRowRef = useRef<HTMLDivElement>(null);

  const groupSpringsRef = useRef<SpringState[]>(
    [0, 1, 2, 3].map(() => ({ value: 0, velocity: 0, target: 0 }))
  );

  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const springConfig =
    springPreset === 'expressive'
      ? M3_SPRING_EXPRESSIVE_FAST
      : M3_SPRING_STANDARD_FAST;
  const springConfigRef = useRef(springConfig);
  const speedRef = useRef(config.speedMultiplier);

  useEffect(() => {
    springConfigRef.current = springConfig;
    speedRef.current = config.speedMultiplier;
  });

  const runSpringLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt =
        ((now - lastTimeRef.current) / 1000) * Math.max(0.15, speedRef.current);
      lastTimeRef.current = now;
      const cfg = springConfigRef.current;

      let anyActive = false;

      for (let i = 0; i < groupSpringsRef.current.length; i++) {
        if (stepSpring(groupSpringsRef.current[i], dt, cfg)) anyActive = true;
      }

      setGroupIncreases(groupSpringsRef.current.map((s) => s.value));

      if (anyActive) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleGroupPressDown = (index: number) => {
    setGroupPressedIdx(index);
    const rowWidth = groupRowRef.current?.getBoundingClientRect().width ?? 520;
    const baseBtnWidth = (rowWidth - 8 * 3) / 4;
    const rawIncrease = baseBtnWidth * 0.15 * (bounceAmplitudeDp / 8);
    const maxSafeSingleEdge = baseBtnWidth * 0.25;
    const isEdge = index === 0 || index === 3;
    const singleEdgeIncrease = Math.min(rawIncrease * 0.5, maxSafeSingleEdge);
    const targetIncrease = isEdge ? singleEdgeIncrease : singleEdgeIncrease * 2;

    groupSpringsRef.current.forEach((s, i) => {
      s.target = i === index ? targetIncrease : 0;
    });
    runSpringLoop();
  };

  const handleGroupPressRelease = (index: number, commitClick: boolean) => {
    setGroupPressedIdx((cur) => (cur === index ? null : cur));
    groupSpringsRef.current[index].target = 0;
    runSpringLoop();
    if (commitClick) {
      setGroupSelectedIdx(index);
      if (index === 1) setGroupPlaying((p) => !p);
      if (index === 3) setGroupLiked((l) => !l);
    }
  };

  const handleGroupKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleGroupPressDown(index);
      window.setTimeout(() => handleGroupPressRelease(index, true), 120);
    }
  };

  const waveColor = hexToRgbaWave(
    theme.primary,
    Math.max(isDark ? 0.24 : 0.22, config.waveAlpha)
  );
  const filledWave = { r: 1, g: 1, b: 1, a: 0.28 };
  const sparkleColor = { r: 1, g: 1, b: 1, a: config.sparkleAlpha };

  const computeGroupDeltas = (increases: number[]) => {
    const decreases = increases.map(() => 0);
    for (let i = 0; i < increases.length; i++) {
      const inc = increases[i];
      if (Math.abs(inc) < 0.01) continue;
      const hasPrev = i > 0;
      const hasNext = i < increases.length - 1;
      if (!hasPrev && hasNext) {
        decreases[i + 1] += inc;
      } else if (hasPrev && !hasNext) {
        decreases[i - 1] += inc;
      } else if (hasPrev && hasNext) {
        decreases[i - 1] += inc * 0.5;
        decreases[i + 1] += inc * 0.5;
      }
    }
    return increases.map((inc, i) => inc - decreases[i]);
  };

  const groupDeltas = computeGroupDeltas(groupIncreases);

  const groupButtons = [
    { label: '上一首', icon: SkipBack },
    { label: groupPlaying ? '暂停' : '播放', icon: groupPlaying ? Pause : Play },
    { label: '下一首', icon: SkipForward },
    { label: groupLiked ? '已喜欢' : '喜欢', icon: Heart },
  ];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            ButtonGroup 整排联动挤压 (Bounceable 机制 &amp; MaterialButtonGroup)
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            移植自 AOSP <code className="font-mono">Bounceable.kt</code> /{' '}
            <code className="font-mono">BounceableTileViewModel.kt</code> 与 MDC{' '}
            <code className="font-mono">MaterialButtonGroup.java</code>：点击或按住任一按钮，整排总宽保持守恒，当前项横向扩张并将形变实时挤压给左右相邻按钮。QS 磁贴段已按工作纪律 7 收敛到「系统特性移植」区 Android 17 Expressive QS 唯一演示（第 33 轮）。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 min-w-0 w-full lg:w-auto">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 max-w-full">
            <button
              type="button"
              onClick={() => setSpringPreset('expressive')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                springPreset === 'expressive'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Expressive (k=800, ζ=0.6)
            </button>
            <button
              type="button"
              onClick={() => setSpringPreset('standard')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                springPreset === 'standard'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Standard (k=1400, ζ=0.9)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 max-w-full">
            {[8, 14].map((amp) => (
              <button
                key={amp}
                type="button"
                onClick={() => setBounceAmplitudeDp(amp)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap font-mono ${
                  bounceAmplitudeDp === amp
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {amp}dp {amp === 8 ? '(AOSP)' : '(增强)'}
              </button>
            ))}
          </div>
        </div>
      </div>

        <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
          <div>
            <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
              MDC MaterialButtonGroup 按下整排挤压（Bounceable 宽度守恒）
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              对应 <code className="font-mono">m3_button_group_child_size_change.xml</code>（
              <code className="font-mono">widthChange=&quot;15%&quot;</code>）与{' '}
              <code className="font-mono">calculateEffectiveWidthChangeMax()</code>：中间按钮向两侧扩张，首尾按钮仅向内侧半幅扩张，确保邻接按钮受力一致且不被过度挤压。
            </p>
          </div>

          <div className="space-y-2.5 py-2">
            <div ref={groupRowRef} className="flex w-full items-center gap-2">
              {groupButtons.map((btn, i) => {
                const Icon = btn.icon;
                const pressed = groupPressedIdx === i;
                const selected = groupSelectedIdx === i;
                const deltaPx = groupDeltas[i];
                const radiusPx = pressed ? 10 : selected ? 14 : 24;

                return (
                  <div
                    key={btn.label}
                    onPointerDown={() => handleGroupPressDown(i)}
                    onPointerUp={() => handleGroupPressRelease(i, true)}
                    onPointerCancel={() => handleGroupPressRelease(i, false)}
                    onPointerLeave={() => {
                      if (groupPressedIdx === i) handleGroupPressRelease(i, false);
                    }}
                    onKeyDown={(e) => handleGroupKeyDown(e, i)}
                    style={{
                      flex: '0 0 auto',
                      width: `calc((100% - 24px) / 4 + ${deltaPx.toFixed(2)}px)`,
                    }}
                    className="min-w-0 h-12"
                  >
                    <AospRippleSurface
                      role="button"
                      tabIndex={0}
                      ariaLabel={btn.label}
                      ariaPressed={selected}
                      mode={config.mode}
                      color={selected ? filledWave : waveColor}
                      sparkleColor={sparkleColor}
                      sparkleStrength={config.sparkleStrength}
                      distortionStrength={config.distortionStrength}
                      systemUiShape={config.systemUiShape}
                      speedMultiplier={config.speedMultiplier}
                      densityScale={config.densityScale}
                      maskRadius={radiusPx}
                      style={{
                        borderRadius: `${radiusPx}px`,
                        backgroundColor: selected ? theme.primary : undefined,
                        color: selected ? theme.onPrimary : undefined,
                      }}
                      className={`flex h-12 w-full items-center justify-center px-2 text-xs font-medium transition-[background-color,border-radius] duration-150 ease-[cubic-bezier(0.2,0,0,1)] ${
                        selected
                          ? ''
                          : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex h-12 items-center justify-center gap-1.5 whitespace-nowrap overflow-hidden">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            i === 3 && groupLiked ? 'fill-current' : ''
                          }`}
                        />
                        <span className="truncate">{btn.label}</span>
                      </div>
                    </AospRippleSurface>
                  </div>
                );
              })}
            </div>

            <div className="flex w-full gap-2 text-center font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {groupDeltas.map((d, idx) => (
                <div
                  key={idx}
                  style={{
                    flex: '0 0 auto',
                    width: `calc((100% - 24px) / 4 + ${d.toFixed(2)}px)`,
                  }}
                >
                  {d >= 0 ? `+${d.toFixed(1)}` : d.toFixed(1)}px
                </div>
              ))}
            </div>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
            提示：长按中间按钮 vs 首尾按钮，观察双侧与单侧挤压及圆角形变
          </div>
        </div>
    </div>
  );
};
