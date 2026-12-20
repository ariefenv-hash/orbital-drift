import { useEffect, useState } from 'react';

/**
 * Exact constants ported from AOSP 17 & AndroidX Compose Material 3 Expressive:
 * - androidx.compose.material3.tokens.ShapeTokens
 * - androidx.compose.material3.tokens.ExpressiveMotionTokens
 * - androidx.compose.material3.tokens.StandardMotionTokens
 * - androidx.compose.material3.tokens.SwitchTokens
 * - androidx.compose.material3.tokens.SliderTokens
 * - androidx.compose.material3.tokens.ConnectedButtonGroupSmallTokens
 * - androidx.compose.material3.tokens.FloatingToolbarTokens
 * - androidx.compose.material3.tokens.LoadingIndicatorTokens
 * - packages/EasterEgg/.../landroid/Colors.kt & Universe.kt
 */

export const AOSP_SHAPE_TOKENS = {
  CornerNone: 0,
  CornerExtraSmall: 4,
  CornerSmall: 8,
  CornerMedium: 12,
  CornerLarge: 16,
  CornerLargeIncreased: 20,
  CornerExtraLarge: 28,
  CornerExtraLargeIncreased: 32,
  CornerExtraExtraLarge: 48,
  CornerFull: 9999,
} as const;

export interface SpringSpec {
  stiffness: number;
  dampingRatio: number;
}

export const AOSP_EXPRESSIVE_MOTION = {
  SpringDefaultEffects: { stiffness: 1600, dampingRatio: 1.0 } as SpringSpec,
  SpringDefaultSpatial: { stiffness: 380, dampingRatio: 0.8 } as SpringSpec,
  SpringFastEffects: { stiffness: 3800, dampingRatio: 1.0 } as SpringSpec,
  SpringFastSpatial: { stiffness: 800, dampingRatio: 0.6 } as SpringSpec,
  SpringSlowEffects: { stiffness: 800, dampingRatio: 1.0 } as SpringSpec,
  SpringSlowSpatial: { stiffness: 200, dampingRatio: 0.8 } as SpringSpec,
} as const;

export const AOSP_STANDARD_MOTION = {
  SpringDefaultEffects: { stiffness: 1600, dampingRatio: 1.0 } as SpringSpec,
  SpringDefaultSpatial: { stiffness: 700, dampingRatio: 0.9 } as SpringSpec,
  SpringFastEffects: { stiffness: 3800, dampingRatio: 1.0 } as SpringSpec,
  SpringFastSpatial: { stiffness: 1400, dampingRatio: 0.9 } as SpringSpec,
  SpringSlowEffects: { stiffness: 800, dampingRatio: 1.0 } as SpringSpec,
  SpringSlowSpatial: { stiffness: 300, dampingRatio: 0.9 } as SpringSpec,
} as const;

export const AOSP_SWITCH_TOKENS = {
  TrackWidth: 52,
  TrackHeight: 32,
  TrackOutlineWidth: 2,
  UnselectedHandleSize: 16,
  SelectedHandleSize: 24,
  PressedHandleSize: 28,
  StateLayerSize: 40,
  IconSize: 16,
} as const;

export const AOSP_SLIDER_TOKENS = {
  HandleHeight: 44,
  HandleWidth: 4,
  PressedHandleWidth: 2,
  ActiveTrackHeight: 16,
  InactiveTrackHeight: 16,
  ActiveHandleLeadingSpace: 6,
  StopIndicatorSize: 4,
  InnerCornerRadius: 2,
} as const;

export const AOSP_CONNECTED_BUTTON_GROUP_TOKENS = {
  ContainerHeight: 40,
  BetweenSpace: 2,
  InnerCornerSize: 8,
  PressedInnerCornerSize: 4,
  SelectedInnerCornerPercent: 50,
} as const;

export const AOSP_FLOATING_TOOLBAR_TOKENS = {
  HorizontalContainerHeight: 64,
  ContainerBetweenSpace: 8,
  ContainerLeadingSpace: 8,
  ContainerTrailingSpace: 8,
} as const;

/**
 * LoadingIndicatorTokens.kt (VERSION 41.1.19) + LoadingIndicator.kt 私有常量。
 * 颜色：Primary / OnPrimaryContainer / PrimaryContainer；容器形状 CornerFull。
 */
export const AOSP_LOADING_INDICATOR_TOKENS = {
  ActiveSize: 38,
  ContainerWidth: 48,
  ContainerHeight: 48,
  /** LoadingIndicator.kt L707 */
  MorphIntervalMs: 650,
  /** LoadingIndicator.kt L706 —— 360° / 4666ms 匀速全局旋转 */
  GlobalRotationDurationMs: 4666,
  /** L408 spring(dampingRatio = 0.6f, stiffness = 200f, visibilityThreshold = 0.1f) */
  MorphSpringStiffness: 200,
  MorphSpringDampingRatio: 0.6,
  QuarterRotationDeg: 90,
  FullRotationDeg: 360,
  /** L579 ActiveIndicatorScale = IndicatorSize / min(ContainerW, ContainerH) */
  ActiveIndicatorScale: 38 / 48,
  /** 7 形状含 Pill（MDC LoadingIndicatorDrawingDelegate.java L134-143 逐值一致） */
  IndeterminateShapeCount: 7,
} as const;

export const AOSP_WAVY_PROGRESS_TOKENS = {
  WaveHeight: 10,
  StrokeWidth: 4,
  Wavelength: 40,
  Gap: 4,
  StopSize: 4,
} as const;

/**
 * AOSP 17 Tonal Elevation Overlay & State Layer Opacity Tokens
 * (androidx.compose.material3.tokens.ElevationTokens & StateTokens)
 */
export const AOSP_ELEVATION_TONAL_OPACITY = {
  Level0: 0,
  Level1: 0.05,
  Level2: 0.08,
  Level3: 0.11,
  Level4: 0.12,
  Level5: 0.14,
} as const;

export const AOSP_STATE_LAYER_ALPHA = {
  Hover: 0.08,
  Focus: 0.10,
  Pressed: 0.10,
  Dragged: 0.16,
} as const;

export const AOSP_EXPRESSIVE_CARD_SHAPE = {
  RestingRadius: AOSP_SHAPE_TOKENS.CornerLarge,
  SelectedRadius: AOSP_SHAPE_TOKENS.CornerExtraLarge,
  PressedRadius: AOSP_SHAPE_TOKENS.CornerMedium,
} as const;

export const AOSP_EASTER_EGG_COLORS = {
  Eigengrau: '#16161D',
  Eigengrau2: '#292936',
  Eigengrau3: '#3C3C4F',
  Eigengrau4: '#A7A7CA',
  Console: '#B7B7FF',
  AndroidGreen: '#34A853',
  AndroidMint: '#61DD82',
  AndroidBlue: '#4285F4',
  AndroidChartreuse: '#C6FF00',
  CinnamonMagenta: '#B31F7F',
  CinnamonPink: '#F78DE9',
} as const;

export interface SpringState {
  value: number;
  velocity: number;
  target: number;
}

/**
 * Exact SpringSimulation.kt solver (F = -k * x - c * v, c = 2 * zeta * sqrt(k))
 */
export function stepAospSpring(
  state: SpringState,
  dtSec: number,
  spec: SpringSpec,
  threshold = 0.01
): boolean {
  const k = spec.stiffness;
  const wn = Math.sqrt(k);
  const c = 2 * spec.dampingRatio * wn;
  const substeps = Math.max(1, Math.ceil(dtSec / 0.004));
  const h = dtSec / substeps;
  for (let i = 0; i < substeps; i++) {
    const disp = state.value - state.target;
    const accel = -k * disp - c * state.velocity;
    state.velocity += accel * h;
    state.value += state.velocity * h;
  }
  const settled =
    Math.abs(state.value - state.target) < threshold &&
    Math.abs(state.velocity) < threshold * 5;
  if (settled) {
    state.value = state.target;
    state.velocity = 0;
  }
  return !settled;
}

export interface ThemeSnapshot {
  seed: string;
  seedHex: string;
  style: string;
  dark: boolean;
  followSystem: boolean;
  monochrome: boolean;
  hueShift: number;
  customHex: string | null;
  contrast: number;
  fontScale: number;
  shapeScale: number;
  motionScale: number;
  ripple: boolean;
  stretch: boolean;
  wallpaper: string | null;
  wallpaperBlur: number;
  wallpaperDim: number;
  vibrate: boolean;
  uiSound: boolean;
  audioVolume: number;
  muted: boolean;
  onlineFonts: boolean;
  foldToast: boolean;
  cinematic: boolean;
  reducedOverride: boolean;
  tokens: Record<string, any> | null;
  contrastText: string;
}

function readThemeSnapshot(): ThemeSnapshot {
  const FW = (window as any).FW || {};
  const T = FW.Theme;
  const s = (T && T.state) || {};
  return {
    seed: s.seed || 'teal',
    seedHex: (T && T.seedHex) || '#00838F',
    style: s.style || 'tonal_spot',
    dark: s.dark !== false,
    followSystem: !!s.followSystem,
    monochrome: !!s.monochrome,
    hueShift: Number(s.hueShift || 0),
    customHex: s.customHex || null,
    contrast: Number(s.contrast || 0),
    fontScale: Number(s.fontScale ?? 1),
    shapeScale: Number(s.shapeScale ?? 1),
    motionScale: Number(s.motionScale ?? 1),
    ripple: s.ripple !== false,
    stretch: s.stretch !== false,
    wallpaper: s.wallpaper || null,
    wallpaperBlur: Number(s.wallpaperBlur ?? 18),
    wallpaperDim: Number(s.wallpaperDim ?? 0.72),
    vibrate: s.vibrate !== false,
    uiSound: s.uiSound !== false,
    audioVolume: Number(s.audioVolume ?? 0.8),
    muted: !!s.muted,
    onlineFonts: s.onlineFonts !== false,
    foldToast: !!s.foldToast,
    cinematic: s.cinematic !== false,
    reducedOverride: !!s.reducedOverride,
    tokens: (T && T.tokens) || null,
    contrastText: (() => {
      try { return T && T.contrastText ? T.contrastText() : 'Primary 4.5+:1'; }
      catch { return 'Primary 4.5+:1'; }
    })(),
  };
}

export function useAospTheme(): ThemeSnapshot {
  const [snap, setSnap] = useState<ThemeSnapshot>(readThemeSnapshot);
  useEffect(() => {
    setSnap(readThemeSnapshot());
    const FW = (window as any).FW;
    if (FW && FW.Theme && FW.Theme.onChange) {
      return FW.Theme.onChange(() => {
        setSnap(readThemeSnapshot());
      });
    }
    return undefined;
  }, []);
  return snap;
}
