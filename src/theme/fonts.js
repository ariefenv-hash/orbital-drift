/* fonts.js —— 航志宋韵字体编排与可变轴矩阵层（第 14 轮字体落地）
   ------------------------------------------------------------------
   来源：资源仓 md3e-try 第 39 轮「在线字体馆 42 项」；ZeoSeven 编号已逐项核对 gallery-source.html：

     拉丁可变轴   → Google Sans Flex  (google/fonts ofl/googlesansflex，OFL-1.1，latin 子集本地化)
     诗碑标题     → 屏显臻宋   Clear Han Serif        (ZeoSeven 79)
     正文叙事     → 霞鹜文楷   LXGW WenKai            (ZeoSeven 292)
     舰徽序号     → 昭源环方   Chiron GoRound TC VF   (ZeoSeven 545)
     碑铭勒石     → 思源宋体   Noto Serif CJK VF      (ZeoSeven 285，7 档真字重)
     断简手记     → 京华老宋体 KingHwaOldSong         (ZeoSeven 309)
     数字 / 坐标  → Google Sans Code                  (Google Fonts，latin/latin-ext 已本地化)

   五类中文角色与 index.css 的 --font-* / .font-* 一一对应；font-variation-settings 的
   wght/wdth/ROND 由本地 Google Sans Flex 与思源宋体 VF 真实承载，其余中文静体无该轴时
   浏览器忽略、不报错。碑铭角色刻意选用可变宋体，避免单字重静体被 font-bold 合成粗体糊字。
   中文 CDN 依赖网络，失败时走 CSS 兜底栈；本地可变字体离线可用，绝不阻塞挂载。

   【白屏纪律】三条硬约束（严禁改动）：
     ① 全部字体 CSS 由 JS 动态注入，动态 link 不阻塞 module 挂载；
     ② Google Sans Code 的 latin / latin-ext 分片随包入库，APK 完全离线可用；
     ③ 中文 CDN 失败 / 超时 / 无网络一律静默回退到 CSS 里的系统宋楷兜底栈，
        不报错、不顶掉游戏、不写全屏提示。
*/
(function () {
  const FW = (window.FW = window.FW || {});
  const KEY = 'frostwaste.fonts.v1';
  const SUITE_KEY = 'frostwaste.fontSuite.v1';

  const CDNS = [
    { name: '屏显臻宋', href: 'https://fontsapi.zeoseven.com/79/main/result.css' },
    { name: '霞鹜文楷', href: 'https://fontsapi.zeoseven.com/292/main/result.css' },
    { name: '昭源环方', href: 'https://fontsapi.zeoseven.com/545/main/result.css' },
    { name: '思源宋体 VF', href: 'https://fontsapi.zeoseven.com/285/main/result.css' },
    { name: '京华老宋体', href: 'https://fontsapi.zeoseven.com/309/main/result.css' },
  ];

  let enabled = true;
  try { if (localStorage.getItem(KEY) === 'off') enabled = false; } catch (err) {}
  let initialSuite = 'standard';
  try {
    const savedSuite = localStorage.getItem(SUITE_KEY);
    if (savedSuite) initialSuite = savedSuite;
  } catch (err) {}

  const status = { local: 'pending', remote: 'off', loaded: [], failed: [], preset: 'hub', suite: 'standard' };
  const cdnLinks = [];

  function inject(href, tag, onDone) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    /* 不设 crossOrigin：字体 CSS 是普通样式表，不需要 CORS 凭据；
       设了 anonymous 反而要求 CDN 返回 ACAO，用户侧能访问也会被拒。 */
    link.href = href;
    if (tag) { link.dataset.fontCdn = '1'; cdnLinks.push(link); }
    let settled = false;
    const done = ok => {
      if (settled) return;
      settled = true; clearTimeout(timer); onDone(ok);
    };
    /* 超时只表示「不再等待」，link 留着让浏览器继续，不算失败也不抛错 */
    const timer = setTimeout(() => done(false), 6000);
    link.onload = () => done(true);
    link.onerror = () => done(false);
    document.head.appendChild(link);
  }

  function loadLocal() {
    /* public/fonts/ 由 Vite 原样复制到 dist/fonts/；base './' 下用 baseURI 解析，
       Pages 子路径与 Capacitor WebView 本地根都成立。 */
    const href = new URL('fonts/google-sans-code.css', document.baseURI).href;
    inject(href, false, ok => {
      status.local = ok ? 'ready' : 'fallback';
      (ok ? status.loaded : status.failed).push('Google Sans Code');
      if (ok) status.loaded.push('Google Sans Flex');
      document.documentElement.dataset.fontLocal = status.local;
    });
  }

  function loadRemote() {
    if (!enabled) {
      status.remote = 'disabled';
      document.documentElement.dataset.fontRemote = 'disabled';
      return;
    }
    status.remote = 'loading';
    let left = CDNS.length, cdnOk = 0;
    for (const f of CDNS) {
      inject(f.href, true, ok => {
        if (ok) cdnOk++;
        (ok ? status.loaded : status.failed).push(f.name);
        if (--left === 0) {
          status.remote = cdnOk === CDNS.length ? 'ready' : cdnOk ? 'partial' : 'fallback';
          document.documentElement.dataset.fontRemote = status.remote;
        }
      });
    }
  }

  function applyPreset(presetId) {
    const presets = FW.CFG && FW.CFG.FONT_AXIS_PRESETS;
    const spec = (presets && presets[presetId]) || (presets && presets.hub) || { wght: 520, wdth: 102, rond: 60 };
    const root = document.documentElement;
    status.preset = (presets && presets[presetId]) ? presetId : 'hub';
    root.style.setProperty('--fv-wght', String(spec.wght));
    root.style.setProperty('--fv-wdth', String(spec.wdth));
    root.style.setProperty('--fv-rond', String(spec.rond));
    root.dataset.fontPreset = status.preset;
    return spec;
  }

  function applySuite(suiteId) {
    const suites = FW.CFG && FW.CFG.FONT_SUITES;
    const validId = (suites && suites[suiteId]) ? suiteId : 'standard';
    const suite = (suites && suites[validId]) || null;
    const root = document.documentElement;
    status.suite = validId;
    if (suite && suite.scopes) {
      for (const scope of ['hub', 'combat', 'codex', 'verse', 'settle', 'mono']) {
        const s = suite.scopes[scope];
        if (!s) continue;
        root.style.setProperty(`--fv-${scope}-wght`, String(s.wght));
        root.style.setProperty(`--fv-${scope}-wdth`, String(s.wdth));
        root.style.setProperty(`--fv-${scope}-rond`, String(s.rond));
      }
    }
    root.dataset.fontSuite = validId;
    try { localStorage.setItem(SUITE_KEY, validId); } catch (err) {}
    return suite;
  }

  FW.Fonts = {
    get enabled() { return enabled; },
    status: () => ({ ...status, loaded: [...status.loaded], failed: [...status.failed] }),
    applyPreset,
    currentPreset: () => status.preset,
    applySuite,
    currentSuite: () => status.suite,
    setEnabled(v) {
      enabled = !!v;
      try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch (err) {}
      if (!enabled) {
        for (const l of cdnLinks) if (l.parentNode) l.parentNode.removeChild(l);
        cdnLinks.length = 0;
        status.remote = 'disabled';
        document.documentElement.dataset.fontRemote = 'disabled';
      } else if (status.remote === 'disabled') {
        loadRemote();
      }
    },
  };

  loadLocal();
  loadRemote();
  applyPreset('hub');
  applySuite(initialSuite);
})();

