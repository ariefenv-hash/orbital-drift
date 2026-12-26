import { PREDICTIVE_BACK_AOSP17 } from './romSystemModules';

/**
 * Exact damped harmonic oscillator solver matching AndroidX DynamicAnimation / SpringForce:
 *   F = -k * (x - target) - c * v
 *   c = 2 * dampingRatio * sqrt(stiffness)
 * Used in (真实源码位置，2026-11 联网逐值复核，第 29 轮):
 *   - androidx compose material3 StandardMotionTokens.kt L28-29
 *       SpringFastSpatialDamping = 0.9f / SpringFastSpatialStiffness = 1400.0f
 *       （= MDC-Android MaterialButton Motion_Material3_Spring_Standard_Fast_Spatial 同源 token）
 *   - androidx compose material3 ExpressiveMotionTokens.kt L28-29
 *       SpringFastSpatialDamping = 0.6f / SpringFastSpatialStiffness = 800.0f
 *   - MDC-Android LoadingIndicatorAnimatorDelegate.java L41-42
 *       SPRING_STIFFNESS = 200f / SPRING_DAMPING_RATIO = 0.6f
 */

export interface SpringConfig {
  stiffness: number;
  dampingRatio: number;
}

/** ExpressiveMotionTokens.kt L28-29：SpringFastSpatial（Expressive 方案 fast spatial） */
export const M3_SPRING_EXPRESSIVE_FAST: SpringConfig = {
  stiffness: 800,
  dampingRatio: 0.6,
};

/** StandardMotionTokens.kt L28-29：SpringFastSpatial（Standard 方案 fast spatial） */
export const M3_SPRING_STANDARD_FAST: SpringConfig = {
  stiffness: 1400,
  dampingRatio: 0.9,
};

export interface SpringState {
  value: number;
  velocity: number;
  target: number;
}

export function stepSpring(
  state: SpringState,
  dtSeconds: number,
  config: SpringConfig,
  threshold = 0.02
): boolean {
  const dt = Math.min(dtSeconds, 0.032);
  const subSteps = 2;
  const h = dt / subSteps;
  const k = config.stiffness;
  const c = 2 * config.dampingRatio * Math.sqrt(k);

  for (let i = 0; i < subSteps; i++) {
    const displacement = state.value - state.target;
    const accel = -k * displacement - c * state.velocity;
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

/**
 * 第 32 轮补录：Predictive Back 预提交（Phase 1）弹簧。
 * Android 17 CrossActivityBackAnimation.kt：
 *   SpringForce.STIFFNESS_MEDIUM（1500f）+ SpringForce.DAMPING_RATIO_LOW_BOUNCY（0.75f）
 * 与 androidx.compose.animation.core.Spring 预设表（见 springPresets.ts 取证注）
 * StiffnessMedium = 1500 / DampingRatioLowBouncy = 0.75 同源。
 */
/**
 * 第 40 轮全量核查修正：预提交弹簧此前硬编码 dampingRatio=0.75
 * （SpringForce.DAMPING_RATIO_LOW_BOUNCY），但那是 **post-commit fling**
 * 的阻尼（已在 PREDICTIVE_BACK_AOSP17.POST_COMMIT_FLING_DAMPING 消费）。
 * A17 预提交用 STIFFNESS_MEDIUM(1500) + DAMPING_RATIO_NO_BOUNCY(1.0)，
 * 即 romSystemModules 的 BACK_ANIM_STIFFNESS / BACK_ANIM_DAMPING。
 * 此处改为单一真源派生，两常量同时被消费，消掉"定义了没用"与取值冲突。
 */
export const BACK_ANIMATION_SPRING: SpringConfig = {
  stiffness: PREDICTIVE_BACK_AOSP17.BACK_ANIM_STIFFNESS,
  dampingRatio: PREDICTIVE_BACK_AOSP17.BACK_ANIM_DAMPING,
};
