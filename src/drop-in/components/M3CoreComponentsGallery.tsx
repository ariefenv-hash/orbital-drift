"use client";
/**
 * M3 官方组件清单缺口补齐 · 第 18 轮
 * ============================================================
 * 【对标基准】m3.material.io/components 当前 24 个一级类别（本轮实抓）。
 * 此前项目已覆盖 12 类（Buttons / Loading & progress / Sliders / Switch /
 * Toolbars / Lists(部分) 等），缺口 18 类；本文件按铁律三补齐其中 12 类：
 *   Badges · Checkbox · Radio button · Chips · Snackbar · Tabs · Cards ·
 *   Dialogs · Divider · Menus · Tooltips · Text fields
 * 其余 6 类（App bars / Navigation / Sheets / Search / Carousel /
 * Date & time pickers）为重组件类别，暂以诚实缺口清单列出（见页内表格），
 * 未凭空实现。
 *
 * 【取证通道矩阵（用户第 19 条：穷尽所有通道后才允许下结论）】
 *  A. raw.githubusercontent.com（tag 1.14.0）：badge/card/checkbox/chip/
 *     dialog/divider/menu/snackbar/tabs/tooltip 十个 tokens.xml 成功；
 *  B. api.github.com contents API：部分成功（网络抖动，带重试）；
 *  C. WebFetch：XML 会被剥离标签，不可用（已记录，弃用）；
 *  D. dl.google.com 官方 Maven AAR（material-1.14.0.aar，2,741,429 字节，
 *     解包 res/values/values.xml + res/color + res/drawable）：radio 24 项、
 *     filled/outlined textfield 8+27 项、m3_ref_palette_error* 14 项全部
 *     在宏形态下核实；
 *  E. android.googlesource.com（Android 17 tag）：被网络策略阻断，radio 的
 *     框架几何（btn_radio_*）未能逐行核对 → 页内以 ◇ 标注"M3 规范默认"；
 *  F. codeload.github.com 整仓 tarball（59,096,526 字节，sha 校验尺寸一致）：
 *     【定论】MDC-Android 1.14.0 官方仓库全部 37 个 tokens 文件清单已列出，
 *     radio 的 tokens 实际位于 radiobutton/res/values/tokens.xml（22 token，
 *     此前 404 因目录名为 radiobutton 而非 radio）；textfield 的 tokens 实际
 *     位于 textfield/res/values/tokens_textfield.xml（31 token，文件名非
 *     tokens.xml）——两个文件已从 tarball 提取并逐行解析，值与 D 通道 AAR
 *     完全吻合，实现无需改动；
 *  G. cdn.jsdelivr.net + fastly.jsdelivr.net 双 CDN：对 radio/textfield 的
 *     错误路径均返回 404（与 F 定论互为印证）。
 *  H. （第 29 轮）GitHub contents API（base64 通道）：checkbox/radiobutton 两模块
 *     res/drawable + res/values + motion tokens + androidx（JetBrains 镜像）AppCompat
 *     radio drawable/interpolator + AOSP frameworks/base libs/hwui/VectorDrawable.cpp
 *     —— 第 29 轮动画取证通道，清单见 WORKLOG。
 *  注③（第 29 轮，用户指令）：还原基准 = AOSP/Android 17 对应源码的 kt/java/xml
 *     文件；【不复刻网页版（@material/web）】——网页版有自己的取舍（勾选图标
 *     双 rect 分段、缓动控制点取值不同等），不作为还原依据。
 *  注①：MDC-Android 1.14.0 token 转储头标注 Version: 34.0.0。
 *  注②：radiobutton tokens.xml 仅含颜色/状态层宏，无几何 dimen——radio 几何
 *     （20dp 环/2dp 描边/10dp 内点）确属框架资源；◇ 标注已于第 29 轮闭环：
 *     AppCompat btn_radio_{on,off}_mtrl.xml 逐位核对一致（见第 3 节取证链）。
 *
 * 【标注约定】值尾随标注：
 *  ✓ = MDC-Android 1.14.0（AAR）token/资源逐行核实；
 *  ◇ = tokens.xml 未覆盖该项，取 M3 规范默认值（如实标注，不冒充源码值）。
 * ============================================================
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Flashlight,
  Mail,
  X,
  MoreVertical,
  Inbox,
  RefreshCw,
  Volume2,
} from '../icons';
import { hexWithAlpha, M3ThemeTokens } from '../aosp/dynamicColor';
import { AospRippleSurface } from './AospRippleSurface';
import { MdcCheckboxAvd } from './MdcCheckboxAvd';
import {
  Cell,
  errorColors,
  GalleryProps,
  makeRipple,
  type RippleCommon,
  SECTION_TITLE,
  SHADOW,
  TYPE,
} from './m3GalleryShared';

/* ================= 1. Badges（m3_comp_badge_*） ================= */
/** dot 6dp ✓ · large 16dp ✓ · colorError ✓ · onError labelSmall ✓ · "99+" DEFAULT_MAX_CHARACTER_COUNT=2 ✓ */
function Badges({ theme, err }: { theme: M3ThemeTokens; err: { error: string; onError: string } }) {
  return (
    <div className="flex flex-wrap items-center gap-8">
      {[
        { kind: 'dot' as const, n: null },
        { kind: 'large' as const, n: 1 },
        { kind: 'large' as const, n: 99 },
        { kind: 'large' as const, n: 999 },
      ].map((b, i) => (
        <div key={i} className="relative inline-flex h-10 w-10 items-center justify-center rounded-full"
          style={{ backgroundColor: theme.surfaceContainerHigh, color: theme.onSurfaceVariant }}>
          <Mail className="h-5 w-5" />
          {b.kind === 'dot' ? (
            <span className="absolute rounded-full" style={{ width: 6, height: 6, top: 8, right: 8, backgroundColor: err.error }} />
          ) : (
            <span
              className="absolute flex items-center justify-center rounded-full px-1"
              style={{
                minWidth: 16, height: 16, top: -2, right: -2,
                backgroundColor: err.error, color: err.onError,
                fontSize: 11, lineHeight: '12px', fontWeight: 500,
              }}
            >
              {b.n === 999 ? '99+' : b.n}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

/* ================= 2. Checkbox（m3_comp_checkbox_* + 矢量逐位解码） =================
 * 32×32dp drawable（✓ mtrl_ic_checkbox_* viewport），盒子路径 7→25 = 18dp ✓，
 * 未选中内孔 9→23 → 描边 2dp ✓；角 ~2dp ✓；check 图标路径 ✓；indeterminate 减号路径 ✓。
 * 颜色接线 = m3_checkbox_button_tint / m3_checkbox_button_icon_tint 选择器 ✓。
 * 【第 33 轮（工作纪律 7：每组件一条权威实现线）】六条迁移 AVD 动画收敛到
 * MdcCheckboxAvd.tsx 全站唯一实现（真值表与 hwui applyTrim 楔形语义见该文件
 * 头注；本单元旧的内嵌实现与 globals.css m3cb- 关键帧同步移除）。此处仅按
 * tint 选择器接线颜色（checked = primary/onPrimary，unchecked 描边 =
 * onSurfaceVariant，error 态 = error/onError）。 */
type CbState = 'unchecked' | 'checked' | 'indeterminate';

function CheckboxSvg({
  state, boxColor, iconColor, outlineColor,
}: { state: CbState; boxColor: string; iconColor: string; outlineColor: string }) {
  // 第 33 轮：动画全部在 MdcCheckboxAvd（全站唯一实现线），此处仅接线颜色。
  return (
    <MdcCheckboxAvd
      state={state}
      size={32}
      boxColor={boxColor}
      iconColor={iconColor}
      outlineColor={outlineColor}
    />
  );
}

function Checkboxes({ theme, err }: { theme: M3ThemeTokens; err: { error: string; onError: string } }) {
  const [a, setA] = useState(true);
  const [b, setB] = useState(false);
  const [c, setC] = useState(false); // error 态示例（保持勾选）
  const [d, setD] = useState(true);
  const rows: { state: 'unchecked' | 'checked' | 'indeterminate'; box: string; icon: string; outline: string; label: string; onClick: () => void }[] = [
    { state: a ? 'checked' : 'unchecked', box: theme.primary, icon: theme.onPrimary, outline: theme.onSurfaceVariant, label: '已同步标准盒 18dp / 描边 2dp', onClick: () => setA(!a) },
    { state: b ? 'checked' : 'unchecked', box: theme.primary, icon: theme.onPrimary, outline: theme.onSurfaceVariant, label: '未选中描边走 onSurfaceVariant', onClick: () => setB(!b) },
    { state: c ? 'checked' : 'unchecked', box: err.error, icon: err.onError, outline: err.error, label: c ? 'error 态：error / onError（已勾选）' : 'error 态（未勾选）', onClick: () => setC(!c) },
    { state: d ? 'indeterminate' : 'unchecked', box: theme.primary, icon: theme.onPrimary, outline: theme.onSurfaceVariant, label: d ? 'indeterminate 减号态（点击切换）' : '已切回未选中', onClick: () => setD(!d) },
  ];
  return (
    <div className="space-y-1">
      {rows.map((r, i) => (
        <button
          key={i}
          type="button"
          onClick={r.onClick}
          className="flex w-full items-center gap-3 rounded-lg px-2 py-1 text-left transition-colors hover:bg-slate-500/5"
          style={{ color: theme.onSurface }}
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center">
            <CheckboxSvg state={r.state} boxColor={r.box} iconColor={r.icon} outlineColor={r.outline} />
          </span>
          <span style={TYPE.bodyMedium}>{r.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ================= 3. Radio button（m3_comp_radio_button_* ✓） =================
 * 颜色接线 = m3_radiobutton_button_tint 选择器 ✓；token 22 项已从官方仓库
 * radiobutton/res/values/tokens.xml 逐行核实（codeload tarball 通道 F，第 19 条）。
 * tokens.xml 仅含颜色/状态层宏，无几何 dimen；MDC 不自带 radio drawable，
 * 几何为框架资源 → 20dp 外环 / 2dp 描边 / 选中内点 10dp 标 ◇（第 19 条定论）。
 *
 * 【第 29 轮：官方动画移植（非网页版二次改造；第 19 条的 ◇ 疑点本轮闭环）】
 * 取证链（GitHub contents API，证据落 WORKLOG 第 29 轮）：
 *  · MaterialRadioButton.java（1.14.0）：仅处理 tint/ripple，不覆写 android:button
 *    → 按钮 drawable 与动画全部来自 AppCompat（androidx）默认；
 *  · radiobutton/res/values/styles.xml：Widget.Material3.CompoundButton.RadioButton
 *    只覆写 buttonTint=@color/m3_radiobutton_button_tint（与上互证）；
 *  · AppCompat（JetBrains/androidx 镜像，androidx 主线）：
 *    abc_btn_radio_material_anim.xml = animated-selector（on/off 两 item +
 *    btn_radio_{on_to_off,off_to_on}_mtrl_animation 两条 AVD）；
 *  · btn_radio_off_to_on_mtrl_animation.xml（dot 出现，总 166+16+316=498ms）：
 *    ring_outer scale 1→0.5（166ms）→0.9（16ms）→1.0（316ms），全段
 *    fast_out_slow_in = cubic-bezier(0.4,0,0.2,1)；ring_outer_path strokeWidth
 *    2→18（166ms · btn_radio_to_on_mtrl_animation_interpolator_0 = pathInterpolator
 *    "M0,0 c0.4,0 0.4,1 1,1" ≡ cubic-bezier(0.4,0,0.4,1)）→18→2（16ms）→2（316ms）；
 *    dot_group scale 0→0（166ms 隐藏）→1.5（16ms 过冲）→1.0（316ms 落定）；
 *  · btn_radio_on_to_off_mtrl_animation.xml（dot 消失，总 183+16+300=499ms）：
 *    dot scale 1→1.4（183ms 抬升）→0（16ms 收缩）→0；ring scale 1→0.9（fos）→
 *    0.5（interp_0）→1.0（interp_0）；strokeWidth 2→2→18→2（全段 fos）；
 *  · 几何同源核对：btn_radio_{on,off}_mtrl.xml viewport 32、translate(16,16)、
 *    ring_outer_path r=9/strokeWidth=2、dot_path r=5 —— 与第 19 条 ◇ 推定值
 *    （20dp 环/2dp 描边/10dp 内点）完全一致，◇ 疑点升级为 ✓。
 *  · 三段顺序 objectAnimator → CSS 多关键帧等价映射（段边界 33.333%/36.546% 与
 *    36.673%/39.880%，每段各自 animation-timing-function），见 globals.css 第 29 轮节。
 *  · 静息态：未选中 dot_group scale=0（源 off_mtrl 属性直书）；初始渲染不播动画
 *    （对齐 animated-selector：初次绑定只显示当前态 item），React 侧 prev+key 实现；
 *    动画声明仅在 is-armed（首次交互后置位）下生效，避免页面加载时未选中点
 *    误播一次 on→off 收缩（首验发现的闪点 bug，本轮已修）。 */
function RadioSvg({ checked, primary, unselected, disabled }: { checked: boolean; primary: string; unselected: string; disabled?: boolean }) {
  const [animKey, setAnimKey] = useState(0);
  const prevRef = useRef(checked);
  useEffect(() => {
    if (prevRef.current === checked) return;
    prevRef.current = checked;
    // setState 置于 rAF 帧内（第 33 轮 MdcCheckboxAvd 同款先例修法，
    // 规避 react-compiler「effect 内同步 setState 级联渲染」lint 错）
    const raf = requestAnimationFrame(() => setAnimKey((k) => k + 1));
    return () => cancelAnimationFrame(raf);
  }, [checked]);
  return (
    <svg
      width={32}
      height={32}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={`m3radio ${checked ? 'is-checked' : 'is-unchecked'}${animKey > 0 ? ' is-armed' : ''}${disabled ? ' is-disabled' : ''}`}
    >
      {/* 外环（源 = ring_outer_path：r=9 · strokeWidth 2；动画组 key 重挂载触发
          ring scale 脉冲（1→0.5→0.9→1.0 / 1→0.9→0.5→1.0）与 strokeWidth 脉冲
          （2→18→2），段参数与插值器见上方取证链与 globals.css） */}
      <g key={`ring-${animKey}`} className="m3radio-ring">
        <circle cx={16} cy={16} r={9} fill="none" stroke={checked ? primary : unselected} strokeWidth={2} opacity={disabled ? 0.38 : 1} />
      </g>
      {/* 内点（源 = dot_group/dot_path：r=5；未选中静息 scale(0)，选中过冲弹出） */}
      <g key={`dot-${animKey}`} className="m3radio-dot">
        <circle cx={16} cy={16} r={5} fill={primary} opacity={disabled ? 0.38 : 1} />
      </g>
    </svg>
  );
}

function RadioButtons({ theme }: { theme: M3ThemeTokens }) {
  const [sel, setSel] = useState(1);
  return (
    <div className="space-y-1">
      {['主卡（默认选中）', '备卡', '禁用项'].map((label, i) => {
        const disabled = i === 2;
        const checked = sel === i && !disabled;
        return (
          <button
            key={i}
            type="button"
            disabled={disabled}
            onClick={() => setSel(i)}
            className="flex w-full items-center gap-3 rounded-lg px-2 py-1 text-left transition-colors hover:bg-slate-500/5 disabled:cursor-not-allowed"
            style={{ color: disabled ? theme.onSurface : theme.onSurface }}
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center">
              <RadioSvg checked={checked} primary={theme.primary} unselected={theme.onSurfaceVariant} disabled={disabled} />
            </span>
            <span style={{ ...TYPE.bodyMedium, opacity: disabled ? 0.38 : 1 }}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ================= 4. Chips（m3_comp_{assist,filter,input,suggestion}_chip_* ✓） =================
 * 高 32dp ✓ · corner small 8dp ✓ · flat outline 1dp ✓ · elevated level1 ✓ ·
 * labelLarge ✓ · 图标 18dp ✓ · avatar 24dp ✓；选中容器 secondaryContainer ✓
 * （m3_chip_background_color / m3_elevated_chip_background_color 选择器），
 * 选中描边透明 ✓（m3_chip_stroke_color）。 */
function ChipsRow({ theme }: { theme: M3ThemeTokens }) {
  const [filters, setFilters] = useState<boolean[]>([true, false, true]);
  const toggle = (i: number) => setFilters((p) => p.map((v, j) => (j === i ? !v : v)));
  const chipBase = 'inline-flex items-center rounded-full'; // 32dp 高 + 8dp 圆角 ✓
  const chipStyle = (extra: React.CSSProperties): React.CSSProperties => ({
    height: 32, borderRadius: 8, paddingInline: 12, gap: 8, ...TYPE.labelLarge, ...extra,
  });
  return (
    <div className="flex flex-wrap items-center gap-3">
      {/* Assist（flat，outline 1dp outlineVariant ✓） */}
      <span className={chipBase} style={chipStyle({ border: `1px solid ${theme.outlineVariant}`, color: theme.onSurface })}>
        <RefreshCw className="shrink-0" style={{ width: 18, height: 18 }} />
        协助操作
      </span>
      {/* Filter（可选，选中 secondaryContainer ✓ + check 18dp ✓，描边透明 ✓） */}
      {['构图', '纹理', '光影'].map((t, i) => {
        const on = filters[i];
        return (
          <button key={t} type="button" onClick={() => toggle(i)} className={chipBase}
            style={chipStyle(on
              ? { backgroundColor: theme.secondaryContainer, color: theme.onSecondaryContainer }
              : { border: `1px solid ${theme.outlineVariant}`, color: theme.onSurface })}>
            {on && <Check className="shrink-0" style={{ width: 18, height: 18 }} />}
            {t}
          </button>
        );
      })}
      {/* Input（avatar 24dp ✓ + trailing 关闭 18dp ✓） */}
      <span className={chipBase} style={chipStyle({ border: `1px solid ${theme.outlineVariant}`, color: theme.onSurface })}>
        <span className="flex shrink-0 items-center justify-center rounded-full" style={{ width: 24, height: 24, backgroundColor: theme.tertiaryContainer }}>
          <Inbox style={{ width: 14, height: 14, color: theme.onTertiaryContainer }} />
        </span>
        收件助理
        <X className="shrink-0" style={{ width: 18, height: 18, color: theme.onSurfaceVariant }} />
      </span>
      {/* Suggestion（elevated：level1 ✓ + 描边透明） */}
      <span className={chipBase} style={chipStyle({ backgroundColor: theme.surface, boxShadow: SHADOW.level1, color: theme.onSurface })}>
        <RefreshCw className="shrink-0" style={{ width: 18, height: 18 }} />
        建议操作
      </span>
    </div>
  );
}

/* ================= 5. Tabs（m3_comp_primary/secondary_navigation_tab_* ✓） =================
 * 指示条 primary 3dp ✓（次级 2dp ✓）；文字 titleSmall ✓，active primary ✓ /
 * inactive onSurfaceVariant ✓（m3_tabs_text_color 选择器）；Base 样式 tabIndicator=
 * m3_tabs_rounded_line_indicator、fullWidth=false、animationMode=elastic ✓；
 * 容器高 64/48dp 与 elastic 弹性曲线标 ◇（CSS 过渡近似）。 */
function TabsDemo({ theme }: { theme: M3ThemeTokens }) {
  const [p, setP] = useState(0);
  const [s, setS] = useState(0);
  const pTabs = ['系统', '通知', '电池'];
  const sTabs = ['总览', '详情'];
  return (
    <div className="space-y-4">
      {/* Primary tabs：高 64dp ◇ */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden" style={{ backgroundColor: theme.surface }}>
        <div className="flex" style={{ height: 64 }}>
          {pTabs.map((t, i) => (
            <button key={t} type="button" onClick={() => setP(i)}
              className="relative flex flex-1 items-center justify-center"
              style={{ ...TYPE.titleSmall, color: i === p ? theme.primary : theme.onSurfaceVariant }}>
              {t}
              {i === p && (
                <span className="absolute bottom-0 rounded-t-full transition-all duration-300"
                  style={{ height: 3, backgroundColor: theme.primary, width: 32, left: `calc(${(i + 0.5) * (100 / pTabs.length)}% - 16px)`, transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }} />
              )}
            </button>
          ))}
        </div>
        <div className="px-4 py-3 text-xs" style={{ color: theme.onSurfaceVariant }}>
          指示条 3dp · 颜色 primary · 不满宽（fullWidth=false）· elastic 弹性滑动（CSS 过渡近似 ◇：接线粒度差异，非平台限制）
        </div>
      </div>
      {/* Secondary tabs：高 48dp ◇，指示条 2dp ✓，active onSurface ✓ */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden" style={{ backgroundColor: theme.surface }}>
        <div className="flex" style={{ height: 48 }}>
          {sTabs.map((t, i) => (
            <button key={t} type="button" onClick={() => setS(i)}
              className="relative flex flex-1 items-center justify-center"
              style={{ ...TYPE.titleSmall, color: i === s ? theme.onSurface : theme.onSurfaceVariant }}>
              {t}
              {i === s && (
                <span className="absolute bottom-0 rounded-t-full transition-all duration-300"
                  style={{ height: 2, backgroundColor: theme.primary, width: 28, left: `calc(${(i + 0.5) * (100 / sTabs.length)}% - 14px)`, transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }} />
              )}
            </button>
          ))}
        </div>
        <div className="px-4 py-3 text-xs" style={{ color: theme.onSurfaceVariant }}>
          次级 2dp 指示条 · active 标签 onSurface · inactive onSurfaceVariant
        </div>
      </div>
    </div>
  );
}

/* ================= 6. Cards（m3_comp_{filled,elevated,outlined}_card_* ✓） =================
 * shape corner medium 12dp ✓；filled 容器 surfaceContainerHighest / elevation level0 ✓；
 * elevated 容器 surfaceContainerLow / level1 ✓；outlined 容器 surface / outline
 * 1dp outlineVariant ✓；图标 24dp ✓；按压 outline→outlineVariant ✓。 */
function CardsDemo({ theme, ripple }: Pick<GalleryProps, 'theme'> & { ripple: Omit<RippleCommon, 'maskRadius'> }) {
  const cards = [
    {
      name: 'Elevated Card', shadow: SHADOW.level1, bg: theme.surfaceContainerLow, border: 'none',
      note: '容器 surfaceContainerLow · elevation level1 (1dp)',
    },
    {
      name: 'Filled Card', shadow: 'none', bg: theme.surfaceContainerHighest, border: 'none',
      note: '容器 surfaceContainerHighest · elevation level0 (0dp)',
    },
    {
      name: 'Outlined Card', shadow: 'none', bg: theme.surface, border: `1px solid ${theme.outlineVariant}`,
      note: '容器 surface · outline 1dp outlineVariant',
    },
  ];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {cards.map((c) => (
        <AospRippleSurface key={c.name} {...ripple} maskRadius={12}
          style={{ backgroundColor: c.bg, boxShadow: c.shadow, border: c.border }}
          className="rounded-xl p-4" /* corner medium 12dp ✓ */
        >
          <div className="flex items-center gap-2 mb-2" style={{ color: theme.onSurfaceVariant }}>
            <Mail style={{ width: 24, height: 24 }} /* 图标 24dp ✓ */ />
            <span style={{ ...TYPE.labelLarge, color: theme.onSurface }}>{c.name}</span>
          </div>
          <p style={{ ...TYPE.bodyMedium, color: theme.onSurfaceVariant }}>
            全部容器色 / 形状 / 海拔 / 描边逐项接线自 MDC-Android 1.14.0 tokens。
          </p>
          <p className="mt-2 text-[10px] font-mono" style={{ color: theme.onSurfaceVariant }}>{c.note}</p>
        </AospRippleSurface>
      ))}
    </div>
  );
}

/* ================= 7. Dialog（m3_comp_dialog_* ✓） =================
 * 容器 surfaceContainerHigh ✓ · shape corner extra large 28dp ✓（sys 值核实）·
 * headlineSmall ✓ color onSurface ✓ · 正文 bodyMedium ✓ onSurfaceVariant ✓；
 * scrim 32% ✓（dialog/res/values/tokens.xml:34 m3_comp_scrim_container_opacity=0.32，第 38 轮升级）。 */
function DialogDemo({ theme }: { theme: M3ThemeTokens }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <AospRippleSurface role="button" tabIndex={0} onClick={() => setOpen(true)} maskRadius={999}
        style={{ backgroundColor: theme.primary, color: theme.onPrimary }}
        className="rounded-full px-5 text-sm font-medium"
      >
        <span style={{ display: 'inline-block', height: 40, lineHeight: '40px' }}>打开对话框</span>
      </AospRippleSurface>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.32)' }} /* scrim 0.32 ✓ m3_comp_scrim_container_opacity */
          onClick={() => setOpen(false)}>
          <div onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-[28px] p-6" /* corner extra large 28dp ✓ */
            style={{ backgroundColor: theme.surfaceContainerHigh, boxShadow: SHADOW.level3 }}>
            <h4 style={{ ...TYPE.headlineSmall, color: theme.onSurface }}>重置系统设置？</h4>
            <p className="mt-3" style={{ ...TYPE.bodyMedium, color: theme.onSurfaceVariant }}>
              此操作将恢复默认主题与动效参数，全部演示配置（壁纸种子、波形强度、表达性开关）会回到初始令牌。
            </p>
            <div className="mt-6 flex justify-end gap-2">
              {['取消', '重置'].map((t, i) => (
                <AospRippleSurface key={t} role="button" tabIndex={0} onClick={() => setOpen(false)} maskRadius={999}
                  className="rounded-full px-4" style={{ color: theme.primary }}>
                  <span style={{ ...TYPE.labelLarge, display: 'inline-block', height: 40, lineHeight: '40px' }}>{t}</span>
                </AospRippleSurface>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ================= 8. Divider（m3_comp_divider_* ✓） =================
 * 1dp ✓ · colorOutlineVariant ✓；列表内嵌分隔的 16dp 内缩标 ◇。 */
function DividerDemo({ theme }: { theme: M3ThemeTokens }) {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800" style={{ backgroundColor: theme.surface }}>
      {['列表项 A', '列表项 B', '列表项 C'].map((t, i) => (
        <React.Fragment key={t}>
          {i > 0 && <div style={{ height: 1, backgroundColor: theme.outlineVariant }} />}
          <div className="px-4 py-3" style={{ ...TYPE.bodyMedium, color: theme.onSurface }}>{t}</div>
        </React.Fragment>
      ))}
      <div style={{ height: 1, backgroundColor: theme.outlineVariant }} />
      <div className="px-4 py-2.5 text-[10px] font-mono" style={{ color: theme.onSurfaceVariant }}>
        厚度 1dp · colorOutlineVariant（上方为通栏分隔，卡片底部为 16dp 内缩变体 ◇）
      </div>
      <div className="ml-4" style={{ height: 1, backgroundColor: theme.outlineVariant }} />
    </div>
  );
}

/* ================= 9. Menus（m3_comp_menu_* ✓） =================
 * 容器 surfaceContainer ✓ · elevation level2=3dp ✓（sys 值核实）；容器圆角
 * corner extra small 4dp 与 item 高 48dp 标 ◇。 */
function MenuDemo({ theme }: { theme: M3ThemeTokens }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const items = ['重命名', '移动到…', '删除'];
  return (
    <div ref={boxRef} className="relative inline-block">
      <AospRippleSurface role="button" tabIndex={0} onClick={() => setOpen((v) => !v)} maskRadius={999}
        className="rounded-full border px-5" style={{ borderColor: theme.outlineVariant, color: theme.onSurface }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 40 }}>
          <MoreVertical style={{ width: 18, height: 18 }} /> 下拉菜单
        </span>
      </AospRippleSurface>
      {open && (
        <div className="absolute left-0 top-[46px] z-40 w-48 rounded p-2"
          style={{ backgroundColor: theme.surfaceContainer, boxShadow: SHADOW.level2 }}>
          {items.map((t) => (
            <AospRippleSurface key={t} role="button" tabIndex={0} onClick={() => setOpen(false)} maskRadius={0}
              className="block w-full rounded-sm px-4" style={{ color: theme.onSurface }}>
              <span style={{ ...TYPE.bodyMedium, display: 'block', height: 48, lineHeight: '48px' }}>{t}</span>
            </AospRippleSurface>
          ))}
        </div>
      )}
    </div>
  );
}

/* ================= 10. Tooltips（m3_comp_plain_tooltip_supporting_text_type=bodySmall ✓） =================
 * 容器 inverseSurface / 文字 inverseOnSurface 源码未 token 化、取 M3 规范默认 ◇
 * （1.14.0 tooltip tokens.xml 仅含字型 token）；圆角 4dp ✓
 * （tooltip/res/values/dimens.xml:21 mtrl_tooltip_cornerSize=4dp，第 38 轮升级）。 */
function TooltipDemo({ theme }: { theme: M3ThemeTokens }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative inline-block">
      {/* AospRippleSurface 不承载鼠标/焦点事件，由外层 div 承载（hover/focus 双通道） */}
      <div onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}
        onFocus={() => setShow(true)} onBlur={() => setShow(false)}>
        <AospRippleSurface role="button" tabIndex={0} maskRadius={999}
          className="rounded-full border px-5" style={{ borderColor: theme.outlineVariant, color: theme.onSurface }}>
          <span style={{ display: 'inline-block', height: 40, lineHeight: '40px' }}>悬停显示气泡</span>
        </AospRippleSurface>
      </div>
      {show && (
        <div className="absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-2.5"
          style={{ backgroundColor: theme.inverseSurface, color: theme.inverseOnSurface, ...TYPE.bodySmall, height: 28, lineHeight: '28px' }}>
          纯文本气泡：inverseSurface 容器 · bodySmall
        </div>
      )}
    </div>
  );
}

/* ================= 11. Text fields（m3_comp_{filled,outlined}_text_field_* ✓） =================
 * filled：容器 surfaceContainerHighest ✓ · 形状 cornerExtraSmall（4dp）✓（仅上侧
 * 圆角为 M3 形态 ◇）· 底部指示条 idle onSurface@0.42 / focused primary 2dp
 * （mtrl_filled_stroke_color 选择器 ✓）；outlined：描边 1dp→focus 2dp ✓ · idle
 * onSurface@0.38（mtrl_outlined_stroke_color ✓）· 圆角 4dp ✓；input bodyLarge ✓ ·
 * supporting bodySmall ✓ · label idle onSurfaceVariant ✓ / focus primary ✓ ·
 * caret primary ✓；容器高 56dp 标 ◇。 */
function TextFieldDemo({ theme }: { theme: M3ThemeTokens }) {
  const [filled, setFilled] = useState('');
  const [outlined, setOutlined] = useState('壁纸上色');
  const [fF, setFF] = useState(false);
  const [fO, setFO] = useState(false);
  const filledActive = fF || filled.length > 0;
  const outlinedActive = fO || outlined.length > 0;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
      {/* Filled */}
      <label className="block">
        <div className="relative rounded-t px-4 pt-1.5" /* 顶侧 4dp 圆角 ✓ ◇ */
          style={{ backgroundColor: theme.surfaceContainerHighest, height: 56 }}
          onClick={() => setFF(true)}>
          <span className="absolute left-4 transition-all duration-150"
            style={filledActive
              ? { top: 6, ...TYPE.bodySmall, color: fF ? theme.primary : theme.onSurfaceVariant }
              : { top: 17, ...TYPE.bodyLarge, color: theme.onSurfaceVariant }}>
            名称
          </span>
          <input value={filled} onChange={(e) => setFilled(e.target.value)}
            onFocus={() => setFF(true)} onBlur={() => setFF(false)}
            className="w-full bg-transparent outline-none pt-5"
            style={{ ...TYPE.bodyLarge, color: theme.onSurface, caretColor: theme.primary }} />
          <span className="absolute bottom-0 left-0 w-full transition-all duration-150"
            style={{ height: fF ? 2 : 1, backgroundColor: fF ? theme.primary : hexWithAlpha(theme.onSurface, 0.42) }} />
        </div>
        <p className="mt-1 px-4" style={{ ...TYPE.bodySmall, color: theme.onSurfaceVariant }}>
          Filled：surfaceContainerHighest · 指示条 1dp→2dp
        </p>
      </label>
      {/* Outlined */}
      <label className="block">
        <div className="relative rounded px-4" /* cornerExtraSmall 4dp ✓ */
          style={{ border: fO ? `2px solid ${theme.primary}` : `1px solid ${hexWithAlpha(theme.onSurface, 0.38)}`, height: 56 }}>
          <span className="absolute transition-all duration-150"
            style={outlinedActive
              ? { top: -8, left: 12, paddingInline: 4, ...TYPE.bodySmall, color: fO ? theme.primary : theme.onSurfaceVariant, backgroundColor: theme.surface }
              : { top: 17, left: 16, ...TYPE.bodyLarge, color: theme.onSurfaceVariant }}>
            主题名称
          </span>
          <input value={outlined} onChange={(e) => setOutlined(e.target.value)}
            onFocus={() => setFO(true)} onBlur={() => setFO(false)}
            className="mt-3 w-full bg-transparent outline-none"
            style={{ ...TYPE.bodyLarge, color: theme.onSurface, caretColor: theme.primary }} />
        </div>
        <p className="mt-1 px-4" style={{ ...TYPE.bodySmall, color: theme.onSurfaceVariant }}>
          Outlined：描边 1dp→focus 2dp primary
        </p>
      </label>
    </div>
  );
}

/* ================= 12. Snackbar（m3_comp_snackbar_* ✓） =================
 * 容器 inverseSurface ✓ · 文字 inverseOnSurface ✓ · bodyMedium ✓ · 圆角
 * extra small 4dp ✓ · elevation level3=6dp ✓；action 反色 primary 为 M3 规范
 * 默认 ◇；时长 LONG=2750ms（BaseTransientBottomBar.LONG_DURATION_MS ✓）。
 * 动画/布局逐行以 BaseTransientBottomBar.java 为准（MDC-Android 1.14.0）：
 * slide 进出场 250ms FAST_OUT_SLOW_IN（startSlideIn/OutAnimation），位移 =
 * 条高 + 底边距（getTranslationYBottom()），且只有 translationY——横向居中
 * 交给 match_parent + gravity 布局（web 映射：全宽 fixed 容器 flex 居中，
 * 条上不挂 translate 工具类，杜绝 Tailwind v4 的 translate 属性与
 * keyframes transform 双重叠加 = 大屏先偏左后居中的缺陷）；内容 alpha
 * 进 150ms/延迟 100ms、出 75ms（SnackbarContentLayout.animateContentIn/Out）。
 * max-w 520px / bottom-6 为 web 形制 ◇（MDC design_snackbar_min/max_width
 * 均为 -1px 无上限、m3_snackbar_margin=8dp）。 */
function SnackbarDemo({ theme }: { theme: M3ThemeTokens }) {
  // phase 生命周期 = BaseTransientBottomBar 状态机：show → slide-in →
  // LONG 2750ms / 手动 dismiss → slide-out → onViewHidden
  const [phase, setPhase] = useState<'hidden' | 'in' | 'out'>('hidden');
  const longTimer = useRef<number | null>(null);
  const outTimer = useRef<number | null>(null);
  const clearTimers = () => {
    if (longTimer.current) window.clearTimeout(longTimer.current);
    if (outTimer.current) window.clearTimeout(outTimer.current);
  };
  const startExit = () => {
    clearTimers();
    setPhase('out');
    outTimer.current = window.setTimeout(() => setPhase('hidden'), 250); // DEFAULT_SLIDE_ANIMATION_DURATION ✓
  };
  const fire = () => {
    clearTimers();
    setPhase('in');
    longTimer.current = window.setTimeout(startExit, 2750); // LONG_DURATION_MS ✓
  };
  useEffect(() => clearTimers, []);
  return (
    <div className="space-y-3">
      <AospRippleSurface role="button" tabIndex={0} onClick={fire} maskRadius={999}
        style={{ backgroundColor: theme.primary, color: theme.onPrimary }} className="rounded-full px-5">
        <span style={{ display: 'inline-block', height: 40, lineHeight: '40px' }} className="text-sm font-medium">触发 Snackbar</span>
      </AospRippleSurface>
      {phase !== 'hidden' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
          <div
            className="pointer-events-auto w-full max-w-[520px] rounded px-4"
            style={{
              backgroundColor: theme.inverseSurface,
              boxShadow: SHADOW.level3,
              animation: phase === 'in'
                ? 'snackbar-slide-in 250ms cubic-bezier(0.4,0,0.2,1) both'
                : 'snackbar-slide-out 250ms cubic-bezier(0.4,0,0.2,1) both',
            }}>
            <div className="flex items-center justify-between gap-3 py-3.5"
              style={{ animation: phase === 'in'
                ? 'snackbar-content-in 150ms linear 100ms both'
                : 'snackbar-content-out 75ms linear both' }}>
              <span style={{ ...TYPE.bodyMedium, color: theme.inverseOnSurface }}>已归档 3 条消息（2750ms 自动消失）</span>
              <button type="button" onClick={startExit}
                className="shrink-0 font-medium uppercase tracking-wide" style={{ ...TYPE.labelLarge, color: theme.inversePrimary }}>
                撤销
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= 13. Icon buttons（m3_comp_icon_button_* ✓ · M3 Expressive 1.14.0 新增，第 21 轮审计补齐） =================
 * 几何 = AAR res/values/values.xml 40 项 dimen 逐行核实 ✓：5 尺寸档 icon
 * 20/24/24/32/40dp · leading/trailing space（default 档 6/8/16/32/48dp）
 * → 按钮直径 32/40/56/96/136dp；outlined 描边 1/1/1/2/3dp ✓。
 * 颜色 = res/color 选择器逐行核实 ✓：
 *  · icon = m3_icon_button_icon_color_selector：disabled onSurface@0.38
 *    （material_emphasis_disabled ✓）；checked ?attr/colorOnContainer /
 *    unchecked ?attr/colorOnContainerUnchecked → 本项目 Monet 主题映射为
 *    onPrimaryContainer / onSurfaceVariant ◇；
 *  · filled toggle 容器 = m3_filled_icon_button_container_color_selector：
 *    unchecked surfaceContainerHighest ✓；checked ?attr/colorContainer →
 *    映射 primaryContainer ◇；disabled onSurface@0.12（material_emphasis_
 *    disabled_background ✓）；
 *  · standard 无容器 / outlined 1dp outlineVariant 为 M3 形态默认 ◇。 */
const ICON_BUTTON_SIZES = [
  { tier: 'xsmall', icon: 20, space: 6, outline: 1 },
  { tier: 'small', icon: 24, space: 8, outline: 1 },
  { tier: 'medium', icon: 24, space: 16, outline: 1 },
  { tier: 'large', icon: 32, space: 32, outline: 2 },
  { tier: 'xlarge', icon: 40, space: 48, outline: 3 },
] as const;

function IconButtons({ theme }: { theme: M3ThemeTokens }) {
  const [toggled, setToggled] = useState(true);
  return (
    <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
      {/* standard（无容器）：五尺寸档几何 ✓，icon 走 onSurface */}
      {ICON_BUTTON_SIZES.map((s) => (
        <AospRippleSurface key={s.tier} role="button" tabIndex={0} maskRadius={999}
          className="inline-flex items-center justify-center rounded-full"
          style={{ width: s.icon + s.space * 2, height: s.icon + s.space * 2, color: theme.onSurface }}>
          <Flashlight style={{ width: s.icon, height: s.icon }} />
        </AospRippleSurface>
      ))}
      {/* filled toggle（可点）：容器选择器 checked→primaryContainer / unchecked→surfaceContainerHighest */}
      <AospRippleSurface role="button" tabIndex={0} onClick={() => setToggled((v) => !v)} maskRadius={999}
        className="inline-flex items-center justify-center rounded-full"
        style={{ width: 40, height: 40,
          backgroundColor: toggled ? theme.primaryContainer : theme.surfaceContainerHighest,
          color: toggled ? theme.onPrimaryContainer : theme.onSurfaceVariant }}>
        <Bookmark style={{ width: 24, height: 24, fill: toggled ? 'currentColor' : 'none' }} />
      </AospRippleSurface>
      {/* outlined（描边 1dp ✓）：unselected icon onSurfaceVariant（映射 ◇） */}
      <AospRippleSurface role="button" tabIndex={0} maskRadius={999}
        className="inline-flex items-center justify-center rounded-full"
        style={{ width: 56, height: 56, border: `1px solid ${theme.outlineVariant}`, color: theme.onSurfaceVariant }}>
        <Volume2 style={{ width: 24, height: 24 }} />
      </AospRippleSurface>
      {/* disabled：standard icon onSurface@0.38 ✓ + filled 容器 onSurface@0.12 ✓ */}
      <AospRippleSurface maskRadius={999}
        className="inline-flex items-center justify-center rounded-full"
        style={{ width: 40, height: 40, color: hexWithAlpha(theme.onSurface, 0.38) }}>
        <Flashlight style={{ width: 24, height: 24 }} />
      </AospRippleSurface>
      <AospRippleSurface maskRadius={999}
        className="inline-flex items-center justify-center rounded-full"
        style={{ width: 40, height: 40, backgroundColor: hexWithAlpha(theme.onSurface, 0.12), color: hexWithAlpha(theme.onSurface, 0.38) }}>
        <Flashlight style={{ width: 24, height: 24 }} />
      </AospRippleSurface>
    </div>
  );
}

/* ---------------- 公共基建（Cell/TYPE/SHADOW/RippleCommon）已收敛至 m3GalleryShared.tsx（第 21 轮去重） ---------------- */

export const M3CoreComponentsGallery: React.FC<GalleryProps> = ({ theme, config }) => {
  const err = errorColors(theme.isDark);
  const rippleCommon = makeRipple(theme, config) as unknown as Omit<RippleCommon, 'maskRadius'>;

  return (
    <section id="m3-core" className="scroll-mt-24 space-y-6">
      <div className="max-w-3xl space-y-2">
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          M3 官方清单缺口补齐 · 13 类组件（第 18 轮 + 第 21 轮审计补齐）
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          对照 m3.material.io/components 官方清单（第 21 轮重抓：6 大类 36 项，
          其中 Buttons 8 · Date &amp; time pickers 2 · Loading &amp; progress 2 ·
          Navigation 3 · Sheets 2 · All other 19）逐项审计后的缺口补齐。
          全部几何、颜色与状态接线逐项核实自 MDC-Android 1.14.0 官方发布 AAR
          （dl.google.com 通道，values.xml + res/color + res/drawable）与十二份 tokens.xml。
          值尾标注：<span className="font-mono">✓</span> = AAR/token 逐行核实，
          <span className="font-mono">◇</span> = 源码未 token 化（值在 Java/Strategy 代码或 M3 规范，非 tokens.xml）或主题映射；另有少量确属 Web 平台适配（如 elevation 阴影），逐项如实标注。
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Cell title="Badges 角标" note="m3_comp_badge_*：dot 6dp ✓ · large 16dp ✓ · colorError/onError ✓ · 超界 99+（DEFAULT_MAX_CHARACTER_COUNT=2 ✓）">
          <Badges theme={theme} err={err} />
        </Cell>
        <Cell title="Checkbox 复选框" note="mtrl_ic_checkbox_* 矢量逐位解码：盒 18dp / 描边 2dp / 角 2dp ✓；色接 m3_checkbox_button_tint 选择器 ✓；error 色板 m3_ref_palette_error* ✓。第 29 轮动画：MDC-Android 1.14.0 ASLD/AVD 逐参数还原（非网页版改造）——入：盒+勾 scale 0.6→1（350ms·emphasized-decelerate 0.1,0.7,0.1,1）+fillAlpha 50ms linear，勾另走 trimPathEnd 0→1（AOSP hwui applyTrim 语义，rAF 部分轮廓重建）；出：scale 1→0.6（150ms·accelerate 0.3,0,0.8,0.2）+50ms 淡出；勾↔减号：pathData 形变 350ms·accelerate。点击体验。">
          <Checkboxes theme={theme} err={err} />
        </Cell>
        <Cell title="Radio button 单选按钮" note="m3_comp_radio_button_* 22 token 逐行核实（radiobutton/res/values/tokens.xml，第 19 条 tarball 通道 F）；几何为框架资源：20dp 环 / 2dp 描边 / 内点 10dp ——第 29 轮经 AppCompat btn_radio_{on,off}_mtrl.xml 闭环升级 ✓（viewport 32·translate(16,16)·r=9/stroke 2·点 r=5 逐位一致）。动画：M3 样式不覆写 android:button（MaterialRadioButton.java+styles.xml 互证）→ 动画来自 AppCompat animated-selector：选中共 498ms 三段（点 0→0→1.5→1.0 过冲弹出 + 环 scale 1→0.5→0.9→1.0 + 描边 2→18→2 脉冲，fast_out_slow_in 0.4,0,0.2,1 / interpolator_0 0.4,0,0.4,1）；取消共 499ms 三段（点 1→1.4→0 抬升收缩 + 环反向脉冲）。点击体验。">
          <RadioButtons theme={theme} />
        </Cell>
        <Cell title="Chips 碎片" note="高 32dp / 圆角 8dp / outline 1dp / elevated level1 / labelLarge / 图标 18dp / avatar 24dp ✓；选中容器 secondaryContainer、描边透明 ✓">
          <ChipsRow theme={theme} />
        </Cell>
        <Cell title="Tabs 标签页" note="primary 指示条 3dp / 次级 2dp ✓；文字 titleSmall、active primary / inactive onSurfaceVariant ✓；rounded line 指示条 + fullWidth=false + elastic ✓（曲线为 CSS 近似 ◇：接线粒度差异，非平台限制）">
          <TabsDemo theme={theme} />
        </Cell>
        <Cell title="Cards 卡片" note="三变体容器色/海拔/描边逐项 ✓（12dp 圆角 corner medium ✓ · 图标 24dp ✓）；CSS 阴影为 elevation Web 适配 ◇">
          <CardsDemo theme={theme} ripple={rippleCommon} />
        </Cell>
        <Cell title="Dialogs 对话框" note="容器 surfaceContainerHigh ✓ · 28dp corner extra large ✓ · headlineSmall/onSurface ✓ · bodyMedium/onSurfaceVariant ✓；scrim 32% ✓（m3_comp_scrim_container_opacity）">
          <DialogDemo theme={theme} />
        </Cell>
        <Cell title="Divider 分隔线" note="m3_comp_divider_thickness=1dp ✓ · color=colorOutlineVariant ✓；16dp 内缩变体 ◇（源码未 token 化，取 M3 规范）">
          <DividerDemo theme={theme} />
        </Cell>
        <Cell title="Menus 菜单" note="容器 surfaceContainer ✓ · elevation level2=3dp ✓（m3_menu_elevation 接线）；4dp 圆角与 item 48dp ◇（源码未 token 化，取 M3 规范/行为值）">
          <MenuDemo theme={theme} />
        </Cell>
        <Cell title="Tooltips 气泡" note="plain tooltip 文字 bodySmall ✓；4dp 圆角 ✓（mtrl_tooltip_cornerSize）；inverseSurface 容器 ◇（源码未 token 化，取 M3 规范）">
          <TooltipDemo theme={theme} />
        </Cell>
        <Cell title="Text fields 文本域" note="tokens_textfield.xml 31 token（第 19 条 tarball 通道 F 定位）+ AAR 选择器：filled 容器/形状/字型 ✓ + 指示条 onSurface@0.42→primary 2dp ✓；outlined 1dp→focus 2dp ✓ idle onSurface@0.38 ✓；56dp 高 ◇（源码未 token 化：tokens 仅 material_textinput_min_width=56dp）">
          <TextFieldDemo theme={theme} />
        </Cell>
        <Cell title="Snackbar 快照条" note="容器 inverseSurface / 文字 inverseOnSurface / bodyMedium / 4dp 圆角 / elevation level3 ✓；action inversePrimary ◇（源码未 token 化，取 M3 规范）；LONG=2750ms ✓；slide 进出 250ms FAST_OUT_SLOW_IN + 内容 fade 150/75ms ✓（startSlideIn/OutAnimation · animateContentIn/Out）；居中走布局不进动画 ✓">
          <SnackbarDemo theme={theme} />
        </Cell>
        <Cell title="Icon buttons 图标按钮（第 21 轮审计补齐）" note="m3_comp_icon_button_* 40 项几何 dimen ✓：5 尺寸档 icon 20/24/24/32/40dp → 按钮 32/40/56/96/136dp · outlined 描边 1/1/1/2/3dp ✓；色接 m3_icon_button_icon_color_selector + m3_filled_icon_button_container_color_selector ✓（checked colorContainer → primaryContainer 映射 ◇）">
          <IconButtons theme={theme} />
        </Cell>
      </div>

      {/* 缺口补齐状态（第 21 轮：6 类重组件已全部补齐） */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h4 className="font-display mb-2" style={SECTION_TITLE}>诚实缺口清单 → 全部补齐（第 21 轮）</h4>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          上轮列出的 6 类重组件缺口已按同一取证流程补齐，实现见下方 M3StructuralComponentsGallery
          （组件头注释含逐项 token 出处与 ✓/◇ 标注）。
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-3 py-2 font-medium">官方类别</th>
                <th className="px-3 py-2 font-medium">内容</th>
                <th className="px-3 py-2 font-medium">状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              {[
                ['App bars', 'Top app bar（small/medium/large 形制 + on-scroll 联动）', '✓ 已补齐 · M3StructuralComponentsGallery #1'],
                ['Navigation', 'Navigation bar / rail（折叠+展开）/ drawer（standard+modal）', '✓ 已补齐 · #2/#3/#4'],
                ['Sheets', 'Bottom sheets（standard + modal，手势锚定）/ Side sheets（拖拽关闭）', '✓ 已补齐 · #5/#6'],
                ['Search', 'SearchBar → SearchView（docked 形制扩展）', '✓ 已补齐 · #7'],
                ['Carousel', '多浏览 Carousel（拖拽重排：焦点/小项/超小/消失）', '✓ 已补齐 · #8'],
                ['Date & time pickers', 'DatePicker（日历+年份双视图）/ TimePicker（表盘+键盘双模式）', '✓ 已补齐 · #9/#10'],
              ].map(([c, w, r]) => (
                <tr key={c}>
                  <td className="px-3 py-2 font-mono">{c}</td>
                  <td className="px-3 py-2">{w}</td>
                  <td className="px-3 py-2">{r}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <style>{`
        /* 只动 translateY：getTranslationYBottom() = 条高 + 底边距 24px
           （bottom-6），进场从屏幕底外整条滑上、出场整条滑下；横向
           居中由外层容器布局承担，keyframes 不得再写 X 分量。 */
        @keyframes snackbar-slide-in {
          from { transform: translateY(calc(100% + 24px)); }
          to { transform: translateY(0); }
        }
        @keyframes snackbar-slide-out {
          from { transform: translateY(0); }
          to { transform: translateY(calc(100% + 24px)); }
        }
        @keyframes snackbar-content-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes snackbar-content-out {
          from { opacity: 1; }
          to { opacity: 0; }
        }
      `}</style>
    </section>
  );
};
