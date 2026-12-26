/**
 * Android 12+ 边界拉伸 Overscroll（Stretch Edge Effect）—— Android 17 (android-17.0.0_r1)
 * framework / hwui 双侧源码 1:1 移植（本仓库 AOSP 涟漪移植项目，遵守三铁律）。
 *
 * 【源码依据】（本地磁盘可核查）
 *  A. Java 侧：tmp/fb17/core/java/android/widget/EdgeEffect.java（839 行）
 *   - 常量：NATURAL_FREQUENCY=24.657（L125）、DAMPING_RATIO=0.98（L130）、
 *     LINEAR_VELOCITY_TAKE_OVER=200（L106）、LINEAR_DISTANCE_TAKE_OVER=8.0（L120）、
 *     LINEAR_STRETCH_INTENSITY=0.016（L144）、EXP_STRETCH_INTENSITY=0.016（L146）、
 *     SCROLL_DIST_AFFECTED_BY_EXP_STRETCH=0.33（L148）、
 *     ON_ABSORB_VELOCITY_ADJUSTMENT=13（L136）、VELOCITY_THRESHOLD=0.01（L98）、
 *     VALUE_THRESHOLD=0.001（L112）、PULL 距离 clamp ≤1（L368-372）
 *   - onPullDistance/onPull：mPullDistance += deltaDistance（delta 以"视图高度归一"计），
 *     stretch 分支 mPullDistance = min(1, ·)，mDistance = max(0, mPullDistance)，mVelocity=0
 *   - dampStretchVector（L831-838）：sign·(0.016·|v| + 0.016·(1 − e^(−|v|·e/0.33)))
 *   - draw() stretch 分支（L606-661）：drag 点 = (w·disp, h·mDistance)，
 *     vecY = dampStretchVector(clamp(y/height, −1, 1)) → RenderNode.stretch(vecX, vecY, w, h)
 *     （垂直拉拽时 drag 起点与 drag 点 x 相同 → vecX ≡ 0）
 *   - updateSpring（L749-798）：解析欠阻尼弹簧（位移/速度均以像素计）：
 *     d(t) = e^(−ζωt)·(d0·cos(ωd t) + ((ζω·d0 + v0)/ωd)·sin(ωd t))，
 *     ωd = ω·√(1−ζ²)；近平衡（|v|≤200px/s 且 |d|≤8px 且 v 与 d 反号）改线性插值速达；
 *     d>1·h 截断；isAtEquilibrium：d<0 或（|v|<0.01px/s 且 d<0.001px）
 *   - onAbsorb（L495-499）：stretch 分支 mVelocity = velocity × 13
 *  B. Native 侧（形变曲线）：tmp/fb17/libs/hwui/effects/StretchEffect.cpp
 *   - SkSL shader（L29-185）：屏幕坐标 → 内容纹理坐标的映射
 *     computeOverscrollStart(inPos, o, S=W, invS=1/W, D=W/(1+|o|), strength=0.7)：
 *       offsetPos = S − inPos; variation = mix(1, offsetPos·invS, 0.7);
 *       out = D − offsetPos/(1 + o·variation)      （o>0，锚定起点边）
 *     o<0 时 computeOverscrollEnd 镜像（锚定终点边）；uInterpolationStrength = 0.7（L188）
 *   - CPU 逆映射（L248-303，供 StretchMask 与本移植逐元素变形使用）：
 *       distanceStretched = 1/(1+|o|)
 *       o>0: input ≥ D → input − (D−1)；否则 reverseMapStart(o, input)
 *       o<0: input ≤ 1−D → input + (1−D)；否则 reverseMapEnd(o, input)
 *       reverseMapStart/End 为 shader 映射的代数逆（源码注释："maps the input texture
 *        position to the stretch position"）
 *
 * 【标准形变形态（第 35 轮真值升级；第 38 轮同步本头注释，消除与展示卡的矛盾）】
 *  Android 12+ 拉伸是 RenderNode 位图的整体 warp：归一化域可见内容区间
 *  [0, 1/(1+|o|)] 被非线性拉伸铺满视口，锚定边位移为 0、远端被推出视口外，
 *  行高随局部导数变化（近锚边拉伸强、远端弱），映射连续 → 行间无缝隙。
 *  本项目自第 35 轮起**不再使用单容器 `scale(1+|o|)` 线性近似**：
 *  展示卡对每行 / 每胶囊按 StretchEffect.cpp computeReverseOverscroll（L285-303）
 *  源码原式独立采样，屏幕 = f(o, 元素归一位置)·视口尺寸，逐元素
 *  translateY+scale 施加，与 GPU 逐像素 warp 同一映射函数（两端与中段均为源码真值）。
 *  stretchScaleFor / 单容器 scale 仅作为历史对照导出保留，不是展示路径。
 *
 * 【诚实声明】
 *  - 残余差异为采样粒度（行高 60px / 胶囊宽 108px）与 GPU 逐像素 warp 之别，
 *    视觉不可分辨；这是 Web 无 RenderNode 位图带来的真平台边界，不是「线性近似」。
 *  - onPullDistance 源码含 Math.max(0f, deltaDistance + mDistance)（L430）：每个真实
 *    EdgeEffect 实例只服务一条边（ScrollView 底边实例画在 180° 旋转画布上，delta 在
 *    局部坐标恒为正）。本移植按同一语义：每条边一个实例、距离恒正、锚定方向由实例
 *    的 anchor 决定。
 *  - 浏览器默认滚动行为阻拦：容器 overscroll-behavior: contain（Chromium/Edge 链式
 *    滚动与原生 glow 阻断）+ 自管 pointer 拖拽（touch-action: none）。
 */

import { STRETCH_FRAGMENT_SHADER_GLSL, VERTEX_SHADER_GLSL } from './shaders';

/* ---------- 源码常量（EdgeEffect.java L98-136 + StretchEffect.cpp L188） ---------- */
export const EDGE_STRETCH = {
  /** The natural frequency of the stretch spring (EdgeEffect.java L125) */
  NATURAL_FREQUENCY: 24.657,
  /** The damping ratio of the stretch spring (L130) */
  DAMPING_RATIO: 0.98,
  LINEAR_VELOCITY_TAKE_OVER: 200, // px/s（L101）
  LINEAR_DISTANCE_TAKE_OVER: 8.0, // px（L120）
  LINEAR_STRETCH_INTENSITY: 0.016,
  EXP_STRETCH_INTENSITY: 0.016,
  SCROLL_DIST_AFFECTED_BY_EXP_STRETCH: 0.33,
  ON_ABSORB_VELOCITY_ADJUSTMENT: 13,
  VELOCITY_THRESHOLD: 0.01, // px/s
  VALUE_THRESHOLD: 0.001, // px
  /** StretchEffect.cpp L188 INTERPOLATION_STRENGTH_VALUE */
  INTERPOLATION_STRENGTH: 0.7,
} as const;

const E = Math.E;

/** EdgeEffect.java L831-838 dampStretchVector：输入 clamp 后的归一化过滚，输出形变强度向量 */
export function dampStretchVector(normalizedVec: number): number {
  const sign = normalizedVec > 0 ? 1 : -1;
  const overscroll = Math.abs(normalizedVec);
  const linearIntensity = EDGE_STRETCH.LINEAR_STRETCH_INTENSITY * overscroll;
  const scalar = E / EDGE_STRETCH.SCROLL_DIST_AFFECTED_BY_EXP_STRETCH;
  const expIntensity =
    EDGE_STRETCH.EXP_STRETCH_INTENSITY * (1 - Math.exp(-overscroll * scalar));
  return sign * (linearIntensity + expIntensity);
}

/** StretchEffect.cpp L248-254 reverseMapStart（起点边代数逆映射，归一化 0-1 域） */
export function reverseMapStart(overscroll: number, input: number): number {
  const numerator = -input * overscroll * overscroll - 2 * input * overscroll - input;
  const denominator =
    1 + 0.3 * overscroll + 0.7 * input * overscroll * overscroll + 0.7 * input * overscroll;
  return -(numerator / denominator);
}

/** StretchEffect.cpp L264-272 reverseMapEnd（终点边代数逆映射） */
export function reverseMapEnd(overscroll: number, input: number): number {
  const numerator =
    0.3 * overscroll * overscroll -
    0.3 * input * overscroll * overscroll +
    1.3 * input * overscroll -
    overscroll -
    input;
  const denominator =
    0.7 * input * overscroll * overscroll -
    0.7 * input * overscroll -
    0.7 * overscroll * overscroll +
    overscroll -
    1;
  return numerator / denominator;
}

/**
 * StretchEffect.cpp L285-303 computeReverseOverscroll：内容位置（0-1）→ 拉伸后屏幕位置（0-1）。
 * overscroll ∈ [−1,1]（dampStretchVector 输出）：>0 锚定起点边（顶/左），<0 锚定终点边（底/右）。
 */
export function computeReverseOverscroll(overscroll: number, normalizedInput: number): number {
  let distanceStretched = 1 / (1 + Math.abs(overscroll));
  const distanceDiff = distanceStretched - 1;
  if (overscroll > 0) {
    if (normalizedInput >= distanceStretched) {
      return normalizedInput - distanceDiff;
    }
    return reverseMapStart(overscroll, normalizedInput);
  }
  if (overscroll < 0) {
    distanceStretched = 1 - distanceStretched;
    if (normalizedInput <= distanceStretched) {
      return normalizedInput + distanceDiff;
    }
    return reverseMapEnd(overscroll, normalizedInput);
  }
  return normalizedInput;
}

export type StretchAnchor = 'start' | 'end'; // start = 顶/左边，end = 底/右边

/**
 * 单边 EdgeEffect（TYPE_STRETCH）实例。语义对齐 EdgeEffect.java：
 * 每条边一个实例，pullDistance 恒正（源码 Math.max(0, ·)），distance 以"容器高度归一"存储。
 */
export class EdgeStretchEffect {
  private mPullDistance = 0; // L367 累积（stretch 分支 min(1, ·)）
  private mDistance = 0; // L372 = max(0, mPullDistance)
  private mVelocity = 0; // px/s（updateSpring 域）
  private mState: 'idle' | 'pull' | 'recede' = 'idle';
  private mLastTime = 0;
  /** 锚定方向：start 实例的 mDistance 视觉映射为 o>0，end 实例映射为 o<0（draw 翻转画布语义） */
  readonly anchor: StretchAnchor;
  /** 容器尺寸（px）——updateSpring 的位移/速度以像素计（L778-788） */
  size = 1;

  constructor(anchor: StretchAnchor) {
    this.anchor = anchor;
  }

  /** EdgeEffect.onPullDistance L426-443：返回被应用的 delta（delta = deltaDistance/size 归一） */
  onPullDistance(deltaPx: number, now: number): number {
    if (deltaPx <= 0) return 0; // 每条边只接受"指向边界外"的正向拉拽（源码 max(0,·) 语义）
    const deltaDistance = deltaPx / this.size;
    const finalDistance = Math.max(0, deltaDistance + this.mDistance); // L430
    const delta = finalDistance - this.mDistance; // L431
    if (delta === 0 && this.mDistance === 0) return 0; // L432-434
    this.onPull(delta, now); // L441：传入已归一的 delta
    return delta;
  }

  /** EdgeEffect.onPull L342-393（stretch 分支逐行） */
  onPull(deltaDistance: number, now: number): void {
    if (this.mState !== 'pull') {
      // L353-361：从动画中"接住"当前 stretch 值
      this.mPullDistance = this.mDistance;
    }
    this.mState = 'pull';
    this.mLastTime = now;
    this.mPullDistance += deltaDistance;
    this.mPullDistance = Math.min(1, this.mPullDistance); // L368-371
    this.mDistance = Math.max(0, this.mPullDistance); // L372
    this.mVelocity = 0; // L373
    if (this.mDistance === 0) this.mState = 'idle'; // L391-393
  }

  /** EdgeEffect.onRelease L465-482（stretch 分支：进入 recede，交给 updateSpring） */
  onRelease(now: number): void {
    if (this.mState !== 'pull') return;
    this.mState = 'recede';
    this.mLastTime = now;
    if (this.mDistance === 0 && this.mVelocity === 0) this.mState = 'idle';
  }

  /** EdgeEffect.onAbsorb L495-499（stretch 分支）：velocity 为 px/s，×13 后作为弹簧初速 */
  onAbsorb(velocityPxPerSec: number, now: number): void {
    this.mState = 'recede';
    this.mVelocity = velocityPxPerSec * EDGE_STRETCH.ON_ABSORB_VELOCITY_ADJUSTMENT;
    this.mLastTime = now;
  }

  /** 当前形变向量（EdgeEffect.draw L644-650：vecY = damp(clamp(mDistance, −1, 1))） */
  get stretchVec(): number {
    if (this.mDistance === 0) return 0;
    const clamped = Math.max(-1, Math.min(1, this.mDistance));
    const vec = dampStretchVector(clamped);
    return this.anchor === 'start' ? vec : -vec;
  }

  get distance(): number {
    return this.mDistance;
  }

  get active(): boolean {
    return this.mState !== 'idle' || this.mDistance !== 0;
  }

  /**
   * EdgeEffect.updateSpring L749-798 逐行移植（recede 态逐帧推进）。
   * 返回是否仍在动画中（draw L670-676 的 STATE_RECEDE 结束判定）。
   */
  tick(now: number): boolean {
    if (this.mState !== 'recede') return this.active;
    const deltaT = (now - this.mLastTime) / 1000;
    if (deltaT < 0.001) return true; // L752-754：至少 1ms
    this.mLastTime = now;

    const h = this.size;
    const dPx = this.mDistance * h; // 位移转像素（L778）

    // L757-774：线性接管（接近平衡、速度与位移反向）
    if (
      Math.abs(this.mVelocity) <= EDGE_STRETCH.LINEAR_VELOCITY_TAKE_OVER &&
      Math.abs(dPx) < EDGE_STRETCH.LINEAR_DISTANCE_TAKE_OVER &&
      sgn(this.mVelocity) === -sgn(dPx)
    ) {
      this.mVelocity = sgn(this.mVelocity) * EDGE_STRETCH.LINEAR_VELOCITY_TAKE_OVER;
      const targetPx = dPx + this.mVelocity * deltaT;
      if (sgn(targetPx) !== sgn(dPx)) {
        this.mDistance = 0;
        this.mVelocity = 0;
        this.mState = 'idle';
        return false;
      }
      this.mDistance = targetPx / h;
      return true;
    }

    // L775-793：解析欠阻尼弹簧
    const zeta = EDGE_STRETCH.DAMPING_RATIO;
    const omega = EDGE_STRETCH.NATURAL_FREQUENCY;
    const omegaD = omega * Math.sqrt(1 - zeta * zeta);
    const cosCoeff = dPx;
    const sinCoeff = (1 / omegaD) * (zeta * omega * dPx + this.mVelocity);
    const decay = Math.exp(-zeta * omega * deltaT);
    const distancePx =
      decay * (cosCoeff * Math.cos(omegaD * deltaT) + sinCoeff * Math.sin(omegaD * deltaT));
    const velocity =
      distancePx * (-omega * zeta) +
      decay *
        (-omegaD * cosCoeff * Math.sin(omegaD * deltaT) +
          omegaD * sinCoeff * Math.cos(omegaD * deltaT));
    this.mDistance = distancePx / h;
    this.mVelocity = velocity;
    if (this.mDistance > 1) { // L790-793
      this.mDistance = 1;
      this.mVelocity = 0;
    }
    if (this.isAtEquilibrium()) { // L794-797
      this.mDistance = 0;
      this.mVelocity = 0;
      this.mState = 'idle';
      return false;
    }
    return true;
  }

  /** EdgeEffect.isAtEquilibrium L820-829：d<0 或（|v|<0.01px/s 且 d<0.001px） */
  private isAtEquilibrium(): boolean {
    const displacement = this.mDistance * this.size;
    return displacement < 0 || (Math.abs(this.mVelocity) < EDGE_STRETCH.VELOCITY_THRESHOLD && displacement < EDGE_STRETCH.VALUE_THRESHOLD);
  }
}

/**
 * 标准整块形变比例：o 为 dampStretchVector 输出（|o|≤0.032）。
 * 返回 CSS scale 值（锚定边 origin）：可见内容区间 [0, 1/(1+|o|)] 经 scale(1+|o|)
 * 恰好铺满视口，与源码精确映射在可见区间两端逐位一致（见头注释“标准形变形态”）。
 */
export function stretchScaleFor(stretchVec: number): number {
  return 1 + Math.abs(stretchVec);
}

/** Java Math.signum 语义 */
function sgn(v: number): number {
  if (v > 0) return 1;
  if (v < 0) return -1;
  return 0;
}

/* ---------------------------------------------------------------------------
 * 【第 32 轮补录】以下两段自上游 aosp17-md3e-source 包 edgeStretch.ts 原样并入：
 *   1. SplineOverScroller（OverScroller.java L587-965，101 采样三次样条摩擦表 + 物理减速）→ AospSplineOverScroller；
 *   2. WebGL2StretchRenderer（StretchEffect.cpp SkRuntimeEffect 的 WebGL2 渲染器，
 *      顶点着色器复用本目录 shaders.ts VERTEX_SHADER_GLSL）。为 RomAndAospPortSuite
 *      「AOSP 17 Stretch Overscroll」卡片所需。
 * --------------------------------------------------------------------------- */
/* ============================================================================
 * Android 17 OverScroller.SplineOverScroller (OverScroller.java L587-965)
 * Exact 101-sample cubic spline friction table + physical deceleration physics
 * ============================================================================ */
const SPLINE_INFLEXION = 0.35;
const SPLINE_START_TENSION = 0.5;
const SPLINE_END_TENSION = 1.0;
const SPLINE_P1 = SPLINE_START_TENSION * SPLINE_INFLEXION; // 0.175
const SPLINE_P2 = 1.0 - SPLINE_END_TENSION * (1.0 - SPLINE_INFLEXION); // 0.35
const SPLINE_NB_SAMPLES = 100;
const SPLINE_DECELERATION_RATE = Math.log(0.78) / Math.log(0.9);
const SCROLL_FRICTION = 0.015; // ViewConfiguration.getScrollFriction()

const SPLINE_POSITION = new Float64Array(SPLINE_NB_SAMPLES + 1);
const SPLINE_TIME = new Float64Array(SPLINE_NB_SAMPLES + 1);

(() => {
  let xMin = 0.0;
  let yMin = 0.0;
  for (let i = 0; i < SPLINE_NB_SAMPLES; i++) {
    const alpha = i / SPLINE_NB_SAMPLES;

    let xMax = 1.0;
    let x = 0;
    let coef = 0;
    while (true) {
      x = xMin + (xMax - xMin) / 2.0;
      coef = 3.0 * x * (1.0 - x);
      const tx = coef * ((1.0 - x) * SPLINE_P1 + x * SPLINE_P2) + x * x * x;
      if (Math.abs(tx - alpha) < 1e-5) break;
      if (tx > alpha) xMax = x;
      else xMin = x;
    }
    SPLINE_POSITION[i] = coef * ((1.0 - x) * SPLINE_START_TENSION + x) + x * x * x;

    let yMax = 1.0;
    let y = 0;
    while (true) {
      y = yMin + (yMax - yMin) / 2.0;
      coef = 3.0 * y * (1.0 - y);
      const dy = coef * ((1.0 - y) * SPLINE_START_TENSION + y) + y * y * y;
      if (Math.abs(dy - alpha) < 1e-5) break;
      if (dy > alpha) yMax = y;
      else yMin = y;
    }
    SPLINE_TIME[i] = coef * ((1.0 - y) * SPLINE_P1 + y * SPLINE_P2) + y * y * y;
  }
  SPLINE_POSITION[SPLINE_NB_SAMPLES] = 1.0;
  SPLINE_TIME[SPLINE_NB_SAMPLES] = 1.0;
})();

export class AospSplineOverScroller {
  private mStart = 0;
  private mCurrentPosition = 0;
  private mFinal = 0;
  private mVelocity = 0;
  private mCurrVelocity = 0;
  private mStartTime = 0;
  private mDuration = 0;
  private mSplineDuration = 0;
  private mSplineDistance = 0;
  private mFinished = true;
  private mPhysicalCoeff: number;
  private mDensity = 1.0;
  private mFlingFriction = SCROLL_FRICTION;

  constructor(density = 1.0) {
    this.mDensity = density;
    const ppi = density * 160.0;
    this.mPhysicalCoeff = 9.80665 * 39.37 * ppi * 0.84;
  }

  public setDensity(density: number) {
    this.mDensity = density;
    const ppi = density * 160.0;
    this.mPhysicalCoeff = 9.80665 * 39.37 * ppi * 0.84;
  }

  private getSplineDeceleration(velocity: number): number {
    return Math.log(
      (SPLINE_INFLEXION * Math.abs(velocity)) / (this.mFlingFriction * this.mPhysicalCoeff)
    );
  }

  public getSplineFlingDistance(velocity: number): number {
    const l = this.getSplineDeceleration(velocity);
    const decelMinusOne = SPLINE_DECELERATION_RATE - 1.0;
    return (
      this.mFlingFriction *
      this.mPhysicalCoeff *
      Math.exp((SPLINE_DECELERATION_RATE / decelMinusOne) * l)
    );
  }

  public getSplineFlingDuration(velocity: number): number {
    const l = this.getSplineDeceleration(velocity);
    const decelMinusOne = SPLINE_DECELERATION_RATE - 1.0;
    return Math.round(1000.0 * Math.exp(l / decelMinusOne));
  }

  private adjustDuration(start: number, oldFinal: number, newFinal: number) {
    const oldDistance = oldFinal - start;
    if (oldDistance === 0) return;
    const newDistance = newFinal - start;
    const x = Math.min(1, Math.max(0, Math.abs(newDistance / oldDistance)));
    const index = Math.floor(SPLINE_NB_SAMPLES * x);
    if (index < SPLINE_NB_SAMPLES) {
      const xInf = index / SPLINE_NB_SAMPLES;
      const xSup = (index + 1) / SPLINE_NB_SAMPLES;
      const tInf = SPLINE_TIME[index];
      const tSup = SPLINE_TIME[index + 1];
      const timeCoef = tInf + ((x - xInf) / (xSup - xInf)) * (tSup - tInf);
      this.mDuration *= timeCoef;
    }
  }

  public fling(start: number, velocity: number, min: number, max: number, nowMs: number) {
    // 第 36 轮：甩动起速按 ViewConfiguration 钳制（MINIMUM_FLING_VELOCITY=50dp、
    // MAXIMUM_FLING_VELOCITY=8000dp × density），调用方残速直传 onAbsorb
    const clamped = Math.sign(velocity) * Math.min(Math.max(Math.abs(velocity), 50 * this.mDensity), 8000 * this.mDensity);
    velocity = clamped;
    this.mFinished = false;
    this.mVelocity = velocity;
    this.mCurrVelocity = velocity;
    this.mDuration = 0;
    this.mSplineDuration = 0;
    this.mStartTime = nowMs;
    this.mStart = start;
    this.mCurrentPosition = start;

    let totalDistance = 0;
    if (Math.abs(velocity) > 10) {
      const dur = this.getSplineFlingDuration(velocity);
      this.mDuration = dur;
      this.mSplineDuration = dur;
      totalDistance = this.getSplineFlingDistance(velocity);
    } else {
      this.mFinished = true;
      return;
    }

    this.mSplineDistance = Math.round(totalDistance * sgn(velocity));
    this.mFinal = start + this.mSplineDistance;

    if (this.mFinal < min) {
      this.adjustDuration(this.mStart, this.mFinal, min);
      this.mFinal = min;
    }
    if (this.mFinal > max) {
      this.adjustDuration(this.mStart, this.mFinal, max);
      this.mFinal = max;
    }
  }

  public abort() {
    this.mFinished = true;
    this.mCurrVelocity = 0;
  }

  public get isFinished(): boolean {
    return this.mFinished;
  }

  public get currVelocity(): number {
    return this.mCurrVelocity;
  }

  public get currentPosition(): number {
    return this.mCurrentPosition;
  }

  /**
   * Advances SplineOverScroller by current time.
   * Returns { active, position, hitBoundaryVelocity }.
   */
  public update(nowMs: number): {
    active: boolean;
    position: number;
    hitBoundaryVelocity: number | null;
  } {
    if (this.mFinished) {
      return { active: false, position: this.mCurrentPosition, hitBoundaryVelocity: null };
    }
    const currentTime = nowMs - this.mStartTime;
    if (currentTime <= 0) {
      return { active: this.mDuration > 0, position: this.mCurrentPosition, hitBoundaryVelocity: null };
    }
    if (currentTime >= this.mDuration) {
      this.mCurrentPosition = this.mFinal;
      const residual = this.mDuration < this.mSplineDuration ? this.mCurrVelocity : 0;
      this.mFinished = true;
      return {
        active: false,
        position: this.mCurrentPosition,
        // 第 36 轮：移除 Web 侧自创的 40px/s 门槛——源码（ScrollView/View.onOverscrolled）
        // 对撞界残速一律直传 EdgeEffect.onAbsorb，无最小值过滤
        hitBoundaryVelocity: residual,
      };
    }

    const t = currentTime / Math.max(1, this.mSplineDuration);
    const index = Math.min(SPLINE_NB_SAMPLES - 1, Math.floor(SPLINE_NB_SAMPLES * t));
    const tInf = index / SPLINE_NB_SAMPLES;
    const tSup = (index + 1) / SPLINE_NB_SAMPLES;
    const dInf = SPLINE_POSITION[index];
    const dSup = SPLINE_POSITION[index + 1];
    const velocityCoef = (dSup - dInf) / (tSup - tInf);
    const distanceCoef = dInf + (t - tInf) * velocityCoef;

    const distance = distanceCoef * this.mSplineDistance;
    this.mCurrVelocity =
      this.mSplineDuration > 0
        ? (velocityCoef * this.mSplineDistance) / (this.mSplineDuration / 1000.0)
        : 0;
    this.mCurrentPosition = this.mStart + distance;
    return { active: true, position: this.mCurrentPosition, hitBoundaryVelocity: null };
  }
}

/* ============================================================================
 * WebGL2 GPU StretchEffect.cpp Renderer (Per-pixel non-linear SkSL texture warp)
 * ============================================================================ */
function compileGlShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export class WebGL2StretchRenderer {
  public readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private texture: WebGLTexture | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  constructor() {
    this.canvas = document.createElement('canvas');
    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
    });
    if (!gl) return;
    this.gl = gl;

    const vs = compileGlShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_GLSL);
    const fs = compileGlShader(gl, gl.FRAGMENT_SHADER, STRETCH_FRAGMENT_SHADER_GLSL);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return;
    }
    this.program = prog;

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!vao || !vbo) return;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const loc = gl.getAttribLocation(prog, 'a_position');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.vao = vao;
    this.vbo = vbo;

    const tex = gl.createTexture();
    if (!tex) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.texture = tex;

    const names = [
      'uContentTexture',
      'uStretchAffectedDistX',
      'uStretchAffectedDistY',
      'uInverseDistanceStretchedX',
      'uInverseDistanceStretchedY',
      'uDistanceStretchedX',
      'uDistanceStretchedY',
      'uDistDiffX',
      'uDistDiffY',
      'uScrollX',
      'uScrollY',
      'uOverscrollX',
      'uOverscrollY',
      'viewportWidth',
      'viewportHeight',
      'uInterpolationStrength',
    ];
    for (const n of names) {
      this.uniforms[n] = gl.getUniformLocation(prog, n);
    }
  }

  public isReady(): boolean {
    return Boolean(this.gl && this.program && this.vao && this.texture);
  }

  public render(
    sourceCanvas: HTMLCanvasElement,
    overscrollX: number,
    overscrollY: number
  ) {
    const gl = this.gl;
    if (!gl || !this.program || !this.vao || !this.texture) return;

    const w = Math.max(1, sourceCanvas.width);
    const h = Math.max(1, sourceCanvas.height);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    gl.uniform1i(this.uniforms.uContentTexture, 0);

    // Exact StretchEffect::getShader uniform computation (StretchEffect.cpp L160-195)
    const distStretchedX = w / (1 + Math.abs(overscrollX));
    const distStretchedY = h / (1 + Math.abs(overscrollY));
    const invX = 1.0 / w;
    const invY = 1.0 / h;
    const diffX = distStretchedX - w;
    const diffY = distStretchedY - h;

    gl.uniform1f(this.uniforms.uInterpolationStrength, EDGE_STRETCH.INTERPOLATION_STRENGTH);
    gl.uniform1f(this.uniforms.uStretchAffectedDistX, w);
    gl.uniform1f(this.uniforms.uStretchAffectedDistY, h);
    gl.uniform1f(this.uniforms.uDistanceStretchedX, distStretchedX);
    gl.uniform1f(this.uniforms.uDistanceStretchedY, distStretchedY);
    gl.uniform1f(this.uniforms.uInverseDistanceStretchedX, invX);
    gl.uniform1f(this.uniforms.uInverseDistanceStretchedY, invY);
    gl.uniform1f(this.uniforms.uDistDiffX, diffX);
    gl.uniform1f(this.uniforms.uDistDiffY, diffY);
    gl.uniform1f(this.uniforms.uOverscrollX, overscrollX);
    gl.uniform1f(this.uniforms.uOverscrollY, overscrollY);
    gl.uniform1f(this.uniforms.uScrollX, 0);
    gl.uniform1f(this.uniforms.uScrollY, 0);
    gl.uniform1f(this.uniforms.viewportWidth, w);
    gl.uniform1f(this.uniforms.viewportHeight, h);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  public dispose() {
    const gl = this.gl;
    if (!gl) return;
    if (this.program) gl.deleteProgram(this.program);
    if (this.texture) gl.deleteTexture(this.texture);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.vao) gl.deleteVertexArray(this.vao);
    // 第 32 轮渲染审计：dispose 后置空 GL 字段，令 isReady()（gl/program/vao/
    // texture 判真）如实降级——复用已销毁实例时走 2D 回退路径，不再静默空白
    this.program = null;
    this.texture = null;
    this.vbo = null;
    this.vao = null;
    this.gl = null;
  }
}
