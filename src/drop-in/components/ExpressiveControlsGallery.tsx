"use client";
import React, { useState } from 'react';
import { hexToRgbaWave, M3ThemeTokens } from '../aosp/dynamicColor';
import { AospExpressiveSlider } from './AospExpressiveSlider';
import { AospRippleSurface } from './AospRippleSurface';
import { AospExpressiveSwitch } from './AospExpressiveSwitch';
import { LabConfigState } from './InteractiveLab';
import { MdcCheckboxAvd, type MdcCheckboxState } from './MdcCheckboxAvd';

/* ============================================================================
 * ExpressiveControlsGallery —— 第 33 轮（工作纪律 7「每组件一条权威实现线」）
 *
 * 本文件收编自用户上传最新包 aosp17-md3e-source 的 ExpressiveControlsGallery
 * 「MDC-Android 1.14.0 Checkbox AVD · Switch · Slider」卡片（用户裁决：包版卡
 * 为 checkbox 唯一演示），并按原始源码重写动画（冲突裁决只认原始源码）：
 *  · 勾/盒/减号几何与六条迁移动画 → MdcCheckboxAvd.tsx（全站唯一 checkbox
 *    动画实现线，真值 = MDC-Android 1.14.0 checkbox 模块 AVD XML 逐文件）。
 *    卡片旧实现的 clipPath rect 裁剪（x 序揭示，源语义为路径序楔形）与
 *    未选中描边 0.72 自造透明度已弃用。
 *  · 同轮删除本文件旧有的 canvas 版 LoadingIndicator / Wavy Progress 两卡
 *    （与 #additions 的 WavyLinearProgressDemo / WavyCircularProgressDemo /
 *    LoadingIndicatorDemo 专用 demo 双轨——工作纪律 10：弱实现不并入）。
 *  · 包内卡片右栏 MaterialButtonGroup / MaterialSplitButton 不并入：
 *    #additions 已有 SplitButtonDemo / MaterialButtonGroupDemo 专属实现
 *    （MDC 1.14.0 逐令牌版），并入即第三次平行 demo。
 * ============================================================================ */

interface ExpressiveControlsGalleryProps {
  isDark: boolean;
  config: LabConfigState;
  theme: M3ThemeTokens;
}

type TriCheckState = MdcCheckboxState;

export const ExpressiveControlsGallery: React.FC<ExpressiveControlsGalleryProps> = ({
  isDark,
  config,
  theme,
}) => {
  const [checkState, setCheckState] = useState<TriCheckState>('checked');
  const [switchVal, setSwitchVal] = useState(true);
  const [sliderVal, setSliderVal] = useState(64);

  const cycleCheck = () => {
    setCheckState((s) =>
      s === 'unchecked' ? 'checked' : s === 'checked' ? 'indeterminate' : 'unchecked'
    );
  };

  const waveColor = hexToRgbaWave(
    theme.primary,
    Math.max(isDark ? 0.24 : 0.22, config.waveAlpha)
  );
  const sparkleColor = { r: 1, g: 1, b: 1, a: config.sparkleAlpha };

  return (
    <div
      className="flex flex-col justify-between gap-5 rounded-3xl p-6 lg:col-span-2"
      style={{
        backgroundColor: theme.surfaceContainerLow,
        border: `1px solid ${theme.outlineVariant}`,
      }}
    >
      {/* MDC-Android 1.14.0 Checkbox AVD · Switch · Slider
          （checkbox 动画实现线 = MdcCheckboxAvd，六迁移真值表见该文件头注） */}
      <div className="space-y-5">
        <div>
          <h3 className="text-base font-semibold" style={{ color: theme.onSurface }}>
            MDC-Android 1.14.0 Checkbox AVD · Switch · Slider
          </h3>
          <p className="mt-0.5 font-mono text-[11px]" style={{ color: theme.onSurfaceVariant }}>
            mtrl_checkbox_button_icon_* · mtrl_checkbox_button_* · mtrl_switch_thumb.xml · SliderTokens
          </p>
        </div>

        <div
          className="space-y-3 rounded-2xl p-4"
          style={{
            backgroundColor: theme.surfaceContainerLowest,
            border: `1px solid ${theme.outlineVariant}`,
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AospRippleSurface
                mode={config.mode}
                color={waveColor}
                sparkleColor={sparkleColor}
                hasMask
                maskRadius={22}
                centered
                onClick={cycleCheck}
                style={{ backgroundColor: theme.surfaceContainer }}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
              >
                <MdcCheckboxAvd
                  state={checkState}
                  size={32}
                  boxColor={theme.primary}
                  iconColor={theme.onPrimary}
                  outlineColor={theme.onSurfaceVariant}
                  ariaLabel="MDC Checkbox 3-state AVD"
                />
              </AospRippleSurface>
              <div>
                <div className="text-sm font-semibold" style={{ color: theme.onSurface }}>
                  三态 Checkbox AVD
                </div>
                <div className="font-mono text-[11px]" style={{ color: theme.onSurfaceVariant }}>
                  state: {checkState} · medium3 350ms / short3 150ms / short1 50ms
                </div>
              </div>
            </div>

            <AospExpressiveSwitch
              checked={switchVal}
              onChange={setSwitchVal}
              ariaLabel="Demo expressive switch"
              mode={config.mode}
              waveColor={waveColor}
              sparkleColor={sparkleColor}
              sparkleStrength={config.sparkleStrength}
              distortionStrength={config.distortionStrength}
              systemUiShape={config.systemUiShape}
              speedMultiplier={config.speedMultiplier}
              densityScale={config.densityScale}
              accentHex={switchVal ? theme.onPrimary : theme.primary}
              onPrimaryHex={theme.primary}
            />
          </div>

          {/* 三态直达触发：checked ↔ indeterminate ↔ unchecked 全部可测
              （对应 animated-selector 六条 transition） */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(
              [
                { id: 'unchecked', label: '未选 unchecked' },
                { id: 'checked', label: '已选 checked' },
                { id: 'indeterminate', label: '半选 indeterminate' },
              ] as const
            ).map((s) => {
              const active = checkState === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setCheckState(s.id)}
                  style={{
                    backgroundColor: active ? theme.primaryContainer : theme.surfaceContainer,
                    color: active ? theme.onPrimaryContainer : theme.onSurfaceVariant,
                    borderColor: active ? theme.primary : theme.outlineVariant,
                  }}
                  className="rounded-full border px-3 py-1 text-[11px] font-medium transition-colors whitespace-nowrap"
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        <AospExpressiveSlider
          label="M3 Expressive Slider (手柄按压 4dp→2dp)"
          value={sliderVal}
          min={0}
          max={100}
          step={1}
          formatValue={(v) => `${v}%`}
          onChange={setSliderVal}
          mode={config.mode}
          waveColor={waveColor}
          sparkleColor={sparkleColor}
          sparkleStrength={config.sparkleStrength}
          distortionStrength={config.distortionStrength}
          systemUiShape={config.systemUiShape}
          speedMultiplier={config.speedMultiplier}
          densityScale={config.densityScale}
          accentHex={theme.primary}
          theme={theme}
        />
      </div>
    </div>
  );
};
