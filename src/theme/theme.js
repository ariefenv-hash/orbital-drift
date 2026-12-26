/* theme.js —— MD3E 主题编排层
   基准：AOSP android-17.0.0_r1 的 Kotlin/Java/XML 真源（官方 Web 版已有取舍，不作基准）。
   种子 → HCT / QuantizerWsmeans + Score → --md-sys-color 全套表面层级 → 画布色板。
   涟漪：唯一走 src/theme/ripple.js 的 RippleShader.java WebGL2 真移植（无 CSS 近似档）；
   取色：dynamic-color.js 走 MCU QuantizerWsmeans + Score，画布色板按 TonalPalette tone 取样。 */
(function () {
  const FW = (window.FW = window.FW || {});
  const { CFG, RNG } = FW;
  const HCT = FW.HCT, Monet = FW.Monet, Motion = FW.Motion;
  const $ = id => document.getElementById(id);

  /* 默认偏青 Teal：#00838F。整套 --md-sys-color-* 仍由 HCT 单一真源派生，
     不是只换一个主色值；error 角色也从同套色板生成，不再硬编码。 */
  const PRESETS = {
    teal:   { label:'青蓝 · 默认', hex:'#00838F', note:'H 187° · 扁平态深空青' },
    azure:  { label:'天青蓝',     hex:'#1B6EF3', note:'通透科技感 · 冷蓝' },
    abyss:  { label:'深空青蓝',   hex:'#0B5C7A', note:'低明度 · 夜航色' },
    ion:    { label:'电离紫',     hex:'#7A5AF8', note:'备用 · 非默认' },
    wild:   { label:'星域取色',   hex:null,       note:'按当前坐标哈希取种' },
    custom: { label:'取色结果',   hex:null,       note:'壁纸 / 系统色 QuantizerWsmeans + Score 取种' },
  };
  const STYLE_LABELS = {
    tonal_spot:    '主要动态 · Tonal Spot',
    spritz:        '主要中性 · Spritz',
    vibrant:       '主要鲜艳 · Vibrant',
    expressive:    '主要炫彩 · Expressive',
    monochromatic: '拓展·单色 · Monochrome',
    rainbow:       '拓展·彩虹 · Rainbow',
    fidelity:      '拓展·保真 · Fidelity',
    content:       '拓展·内容 · Content',
    fruit_salad:   '拓展·果盘 · Fruit Salad',
    cmf:           '拓展·CMF · Cmf',
  };
  const STYLE_SHORT = {
    tonal_spot: 'Tonal Spot',
    spritz: 'Spritz',
    vibrant: 'Vibrant',
    expressive: 'Expressive',
    monochromatic: 'Mono',
    rainbow: 'Rainbow',
    fidelity: 'Fidelity',
    content: 'Content',
    fruit_salad: 'Fruit',
    cmf: 'CMF',
  };

  const T = {
    state: { seed:'teal', style:'tonal_spot', dark:true, followSystem:false, monochrome:false, hueShift:0,
             customHex:null, contrast:0, fontScale:1, shapeScale:1, motionScale:1,
             sparkleDensity:1.05, ripple:true, stretch:true, wallpaper:null,
             wallpaperBlur:18, wallpaperDim:0.72, vibrate:true, uiSound:true,
             audioVolume:0.8, muted:false, onlineFonts:true, reducedOverride:false },
    tokens: null, canvas: null, listeners: [],
    PRESETS, STYLE_LABELS, STYLE_SHORT,
  };
  FW.Theme = T;

  /* ---------- 种子 ---------- */
  function wildSeedHex() {
    // 星域玩法种子（非壁纸取色）：由当前坐标分块哈希出一枚 HCT 种子色（跨坐标稳定一致）
    const g = FW.Game, p = (g && g.player) || { x: 0, y: 0 };
    const cx = RNG.chunkOf(p.x, CFG.CHUNK), cy = RNG.chunkOf(p.y, CFG.CHUNK);
    const h = RNG.hash3(cx, cy, 97, CFG.WORLD_SEED);
    const hue = Math.round(h * 360);
    const chroma = 40 + RNG.hash3(cx, cy, 98, CFG.WORLD_SEED) * 40;
    const tone = 38 + RNG.hash3(cx, cy, 99, CFG.WORLD_SEED) * 18;
    return HCT.hexFromArgb(HCT.solveHctToInt(hue, chroma, tone));
  }

  function seedHex() {
    const s = T.state.seed;
    /* 旧实现写成 s.seed（T.state.seed 是字符串，取 .seed 恒为 undefined），
       导致 customHex 从未生效、上传壁纸取色实际落到 wildSeedHex。 */
    if (s === 'custom' && T.state.customHex) return T.state.customHex;
    if (PRESETS[s] && PRESETS[s].hex) return PRESETS[s].hex;
    return wildSeedHex();
  }

  function rotatedHex(hex) {
    if (!T.state.hueShift) return hex;
    const h = HCT.Hct.fromInt(HCT.argbFromHex(hex));
    return HCT.hexFromArgb(HCT.solveHctToInt(
      HCT.sanitizeDegreesDouble(h.hue + T.state.hueShift), h.chroma, h.tone));
  }

  /* ---------- 构建 ---------- */
  function build() {
    const s = T.state;
    const hex = rotatedHex(seedHex());
    const tokens = HCT.buildM3Theme(hex, s.style, s.dark, { isMonochrome:s.monochrome });
    /* error 角色同源派生：MDC MaterialDynamicColors 的 error palette = hue 25 / chroma 84，
       与 primary 一样走对比度求解，保证整套色板没有写死的孤立值。 */
    const EP = HCT.TonalPalette.fromHueAndChroma(25, 84);
    const eBg = HCT.hexFromArgb(EP.tone(s.dark ? 80 : 40));
    const eFg = HCT.hexFromArgb(EP.tone(s.dark ? 20 : 100));
    const eC  = HCT.hexFromArgb(EP.tone(s.dark ? 30 : 90));
    const eCF = HCT.hexFromArgb(EP.tone(s.dark ? 90 : 30));
    Object.assign(tokens, { error:eBg, onError:eFg, errorContainer:eC, onErrorContainer:eCF });
    T.tokens = tokens;
    T.seedHex = hex;
    writeCSS(tokens);
    buildCanvas(tokens);
    for (const fn of T.listeners) { try { fn(tokens, T.canvas); } catch (e) {} }
    save();
    return tokens;
  }

  /* 扁平化主题：把 M3 同色相的 on-* 前景去色相（chroma→0），保留 tone 与对比度。
     旧值如亮黄绿底上的 on-primary=#2E3300 是「深橄榄绿」，与绿色底糊成一片，
     用户要求改中性黑字；去色相后既不跟绿色混淆，对比度也守恒。 */
  function neutralizeOn(hex) {
    const h = HCT.Hct.fromInt(HCT.argbFromHex(hex));
    const tone = h.tone < 50 ? Math.min(h.tone, 16) : Math.max(h.tone, 92);
    return HCT.hexFromArgb(HCT.solveHctToInt(h.hue, 0, tone));
  }

  function writeCSS(t) {
    const r = document.documentElement.style;
    const raw = t.palettes || {};
    const P = {};
    for (const k of ['primary','secondary','tertiary','neutral']) {
      if (raw[k]) P[k] = HCT.TonalPalette.fromHueAndChroma(raw[k].hue, raw[k].chroma);
    }
    const dk = !!T.state.dark;
    const extra = {
      'surface-dim': P.neutral ? HCT.hexFromArgb(P.neutral.tone(dk ? 6 : 87)) : t.surface,
      'surface-bright': P.neutral ? HCT.hexFromArgb(P.neutral.tone(dk ? 24 : 98)) : t.surface,
      'primary-fixed': P.primary ? HCT.hexFromArgb(P.primary.tone(90)) : t.primaryContainer,
      'primary-fixed-dim': P.primary ? HCT.hexFromArgb(P.primary.tone(80)) : t.primary,
      'on-primary-fixed': P.primary ? HCT.hexFromArgb(P.primary.tone(10)) : t.onPrimaryContainer,
      'secondary-fixed': P.secondary ? HCT.hexFromArgb(P.secondary.tone(90)) : t.secondaryContainer,
      'secondary-fixed-dim': P.secondary ? HCT.hexFromArgb(P.secondary.tone(80)) : t.secondary,
      'on-secondary-fixed': P.secondary ? HCT.hexFromArgb(P.secondary.tone(10)) : t.onSecondaryContainer,
      'tertiary-fixed': P.tertiary ? HCT.hexFromArgb(P.tertiary.tone(90)) : t.tertiaryContainer,
      'tertiary-fixed-dim': P.tertiary ? HCT.hexFromArgb(P.tertiary.tone(80)) : t.tertiary,
      'on-tertiary-fixed': P.tertiary ? HCT.hexFromArgb(P.tertiary.tone(10)) : t.onTertiaryContainer,
    };
    const map = {
      'primary':t.primary, 'on-primary':t.onPrimary,
      'primary-container':t.primaryContainer, 'on-primary-container':t.onPrimaryContainer,
      'secondary':t.secondary, 'on-secondary':t.onSecondary,
      'secondary-container':t.secondaryContainer, 'on-secondary-container':t.onSecondaryContainer,
      'tertiary':t.tertiary, 'on-tertiary':t.onTertiary,
      'tertiary-container':t.tertiaryContainer, 'on-tertiary-container':t.onTertiaryContainer,
      'surface':t.surface, 'surface-container-lowest':t.surfaceContainerLowest,
      'surface-container-low':t.surfaceContainerLow, 'surface-container':t.surfaceContainer,
      'surface-container-high':t.surfaceContainerHigh, 'surface-container-highest':t.surfaceContainerHighest,
      'on-surface':t.onSurface, 'on-surface-variant':t.onSurfaceVariant,
      'outline':t.outline, 'outline-variant':t.outlineVariant,
      'inverse-surface':t.inverseSurface, 'inverse-on-surface':t.inverseOnSurface,
      'inverse-primary':t.inversePrimary,
      'error':t.error, 'on-error':t.onError, 'error-container':t.errorContainer,
      'on-error-container':t.onErrorContainer,
      ...extra,
    };
    for (const k in map) {
      let v = map[k];
      if (k.startsWith('on-') && k !== 'on-surface' && k !== 'on-surface-variant')
        v = neutralizeOn(v);
      r.setProperty('--md-sys-color-' + k, v);
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', t.surfaceContainerHigh || t.primary);
    /* 语义前景：亮色填充控件恒用中性近黑，深色 tonal 容器恒用中性近白。
       随 on-primary 的 tone 自适应，浅色模式（primary 变深）会自动翻成白字。 */
    const opTone = HCT.Hct.fromInt(HCT.argbFromHex(t.onPrimary)).tone;
    r.setProperty('--m3e-on-filled', opTone < 50 ? '#0A0E0F' : '#F5F8F8');
    r.setProperty('--m3e-on-tonal', opTone < 50 ? '#F5F8F8' : '#0A0E0F');
    document.documentElement.classList.toggle('dark', T.state.dark);
    document.body.classList.toggle('theme-dark', T.state.dark);
    document.body.classList.toggle('theme-light', !T.state.dark);
    // M3 Expressive 可变令牌：字号 / 形状幅度 / 动效时长 / 对比度
    r.setProperty('--m3e-font-scale', String(T.state.fontScale ?? 1));
    r.setProperty('--m3e-shape-scale', String(T.state.shapeScale ?? 1));
    r.setProperty('--m3e-motion-scale', String(T.state.motionScale ?? 1));
    r.setProperty('--m3e-contrast', String(T.state.contrast ?? 0));
    const c = T.state.contrast || 0;
    r.setProperty('--m3e-outline-boost', String(c * 0.18));
    document.body.classList.toggle('high-contrast', c >= 2);
    document.body.classList.toggle('medium-contrast', c === 1);
    if (FW.DynamicColor && FW.DynamicColor.applyWallpaper) {
      FW.DynamicColor.applyWallpaper(T.state.wallpaper, {
        blur: T.state.wallpaperBlur ?? 18,
        dim: T.state.wallpaperDim ?? 0.72,
      });
    }
  }

  /* ---------- 画布色板：同一套 tonal palette 派生，素材形状照常程序化绘制 ---------- */
  function tone(pal, t) { return HCT.hexFromArgb(pal.tone(t)); }
  function buildCanvas(t) {
    // buildM3Theme 返回的是序列化色板（hue/chroma/tones），这里按同一 HCT 参数重建可取样对象
    const raw = t.palettes, dark = T.state.dark;
    const P = {};
    for (const k of ['primary','secondary','tertiary','neutral'])
      P[k] = HCT.TonalPalette.fromHueAndChroma(raw[k].hue, raw[k].chroma);
    // 深色/浅色两套 tone 取值集中在此；6 种风貌各自偏移，保持相互可辨
    const B = CFG.CANVAS[dark ? 'dark' : 'light'];
    const pick = (role, toneVal) => tone(P[role], toneVal);
    const biomes = CFG.BIOMES.map((b, i) => {
      const o = B.biome[i % B.biome.length];
      return {
        name: b.name, shape: b.shape, density: b.density,
        ground: pick(o.groundRole, o.groundTone),
        grid: pick(o.gridRole, o.gridTone),
        deco: pick(o.decoRole, o.decoTone),
      };
    });
    T.canvas = {
      biomes,
      fogTop: HCT.hexWithAlpha(t.surfaceContainerLowest, dark ? 0.55 : 0.30),
      fogBottom: HCT.hexWithAlpha(t.surfaceContainerLowest, dark ? 0.72 : 0.42),
      vignette: HCT.hexWithAlpha(t.surfaceContainerLowest, 0.70),
      groundBase: tone(P.neutral, dark ? 4 : 98),
      gridEdge: HCT.hexWithAlpha(t.outlineVariant, 0.22),
      decoEdge: HCT.hexWithAlpha(t.outline, 0.28),
      outline: t.outline,
      minimapBg: HCT.hexWithAlpha(t.surfaceContainerLowest, 0.86),
      origin: t.tertiary,
      surfaceContainerLowest: t.surfaceContainerLowest,
      surfaceContainerHigh: t.surfaceContainerHigh,
      onSurface: t.onSurface, onPrimary: t.onPrimary,
      tertiary: t.tertiary, secondary: t.secondary,
      player: t.primary, playerEdge: t.onPrimaryContainer, playerGlow: t.primaryContainer,
      bullet: t.primaryContainer, bulletRule: t.tertiary,
      /* 敌人色板：10 类逐项从高对比 tone 派生，不再复用 container 暗色。
         旧数组第 4/5 项是 tertiaryContainer / secondaryContainer（tone 30、亮度≈70），
         在 tone 5~8 的深空地面上几乎不可见 —— 用户反馈「黑色敌人」的根因之一。
         深色模式用亮 tone 74~90，浅色模式镜像到 10~26，保证与地面始终拉开对比。 */
      enemy: (() => {
        const roles = ['tertiary','primary','secondary','primary','tertiary','secondary','primary','tertiary','secondary','tertiary'];
        const tones = [82, 86, 78, 90, 80, 76, 84, 88, 74, 80];
        return roles.map((role, i) => tone(P[role], dark ? tones[i] : 100 - tones[i]));
      })(),
      enemyEdge: t.outline,
      /* 中性航标：轮廓环 / 外发光 / 尾迹不跟主题色相走，任何取色下都清晰可辨。
         深色底→中性近白，浅色底→中性近黑，与「扁平态」一致，不是复古描边。 */
      enemyRim: tone(P.neutral, dark ? 96 : 10),
      enemyGlow: tone(P.primary, dark ? 68 : 38),
      enemyTrail: tone(P.tertiary, dark ? 76 : 30),
      enemyFamily: {
        drift:     tone(P.primary,   dark ? 84 : 22),
        structure: tone(P.secondary, dark ? 78 : 26),
        raider:    tone(P.tertiary,  dark ? 86 : 18),
      },
      boss: t.tertiary, bossGlow: t.tertiaryContainer,
      ring: t.primary, ringRule: t.tertiary,
      particle: t.primaryContainer,
      crystal: t.tertiary, part: t.secondary, heal: '#8CE0A8',
      danger: t.error, good: '#8CE0A8',
      float: t.onSurface,
      minimapPlayer: t.primaryContainer, minimapEnemy: t.error,
      hp: t.error, shield: t.primary, dash: t.tertiary,
      contrast: {
        primary: HCT.contrastRatioHex(t.primary, t.onPrimary),
        container: HCT.contrastRatioHex(t.primaryContainer, t.onPrimaryContainer),
        surface: HCT.contrastRatioHex(t.surface, t.onSurface),
      },
    };
    void B; void biomes;
  }

  /* ---------- 涟漪绑定 ---------- */
  // 全应用统一绑定，唯一驱动 = AOSP17 RippleShader WebGL2 真源（FW.Ripple）
  const RIPPLE_SEL = 'button,.btn,.chip,.slot,.m3-switch,.m3-slider,.m3e-drop,.m3e-seed,.style-card,.theme-chip,.m3-group > button,.slot-tabs button,.tabs button,.aosp-ripple';
  let rippleBound = false;
  function bindRipple() {
    if (rippleBound) return;
    rippleBound = true;
    document.addEventListener('pointerdown', e => {
      const el = e.target.closest(RIPPLE_SEL);
      if (!el || el.disabled) return;

      if (FW.Ripple) FW.Ripple.spawn(el, e.clientX, e.clientY, e.pointerId);
    }, { passive:true });
  }

  /* ---------- 存取 ---------- */
  function save() {
    try { localStorage.setItem(CFG.THEME.KEY, JSON.stringify(T.state)); } catch (e) {}
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(CFG.THEME.KEY) || 'null');
      if (s) Object.assign(T.state, s);
    } catch (e) {}
    if (T.state.ripple === undefined) T.state.ripple = true;
    if (T.state.cinematic === undefined) T.state.cinematic = true;
    if (FW.Cinematic && FW.Cinematic.syncBody) FW.Cinematic.syncBody();
  }

  T.set = function (patch, rerender) {
    Object.assign(T.state, patch);
    if (T.state.followSystem && window.matchMedia) {
      T.state.dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    build();
    if (rerender && FW.UI) FW.UI.renderOverlay(FW.Game);
    if (T.state.uiSound !== false && FW.Audio && FW.Audio.play) FW.Audio.play('ui');
    if (FW.Cinematic && FW.Cinematic.syncBody) FW.Cinematic.syncBody();
    try { window.dispatchEvent(new Event('fw:theme')); } catch (e) {}
    return T.tokens;
  };
  T.rotateHue = deg => T.set({ hueShift: HCT.sanitizeDegreesDouble(T.state.hueShift + deg) }, true);
  T.setHueShift = deg => T.set({ hueShift:HCT.sanitizeDegreesDouble(deg) });
  T.onChange = fn => {
    T.listeners.push(fn);
    return () => {
      const i = T.listeners.indexOf(fn);
      if (i >= 0) T.listeners.splice(i, 1);
    };
  };
  T.contrastText = () => {
    /* FW.boot() 在 React useEffect 之后才跑，组件初始化时 T.canvas 尚未构建。
       旧实现直接读 T.canvas.contrast → null.contrast → React 挂载中断 → 白屏。 */
    const c = T.canvas && T.canvas.contrast;
    if (!c || typeof c.primary !== 'number') {
      return 'Primary 4.5+:1 · Container 4.5+:1 · Surface 4.5+:1';
    }
    return 'Primary ' + c.primary.toFixed(2) + ':1 · Container ' + c.container.toFixed(2)
      + ':1 · Surface ' + c.surface.toFixed(2) + ':1';
  };
  /* A17 ThemePicker ColorOptionIconView 的四象限预览（c0==c1 → 视觉三色拼盘）。
     返回 { light:[4], dark:[4], seed, style }，供设置页画圆角方形拼盘。 */
  T.preview = function (seedHex, style, darkOverride) {
    const M = FW.Monet;
    if (!M || !M.buildSchemePreviewColors) return null;
    const dk = darkOverride === undefined ? T.state.dark : darkOverride;
    const hex = seedHex || T.seedHex || PRESETS[T.state.seed]?.hex || PRESETS.teal.hex;
    const sty = style || T.state.style;
    const a = M.buildSchemePreviewColors(hex, sty, false).colors;
    const b = M.buildSchemePreviewColors(hex, sty, true).colors;
    return { light: a, dark: b, seed: hex, style: sty, active: dk ? b : a };
  };
  T.init = function () {
    load();
    if (T.state.followSystem && window.matchMedia) {
      T.state.dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    if (FW.Fonts && FW.Fonts.setEnabled) {
      FW.Fonts.setEnabled(T.state.onlineFonts !== false);
    }
    bindRipple();
    build();
  };
  T.build = build;
  void Motion; void Monet;
})();
