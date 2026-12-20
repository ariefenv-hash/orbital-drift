/* 主线过程动画总线：只承载时序与跳过，不新增/修改任何情节文案与状态判定。
   开关默认常驻；连点两次可跳过播放中的过程；跟随 motionScale 与 body.reduced。 */
(function () {
  const FW = (window.FW = window.FW || {});

  let current = null;
  let suppressUntil = 0;
  let skipTimer = null;
  let lastTap = 0;
  let lastX = 0;
  let lastY = 0;
  const subs = new Set();
  const skipSubs = new Set();

  const DOUBLE_TAP_MS = 320;
  const DOUBLE_TAP_SLOP = 28;
  const SKIP_HOLD_MS = 420;
  const SUPPRESS_MS = 1400;

  function notify() { for (const fn of subs) { try { fn(current); } catch (e) {} } }
  function body() { return document.body || document.documentElement; }

  function isEnabled() {
    const T = FW.Theme;
    const s = (T && T.state) || {};
    return s.cinematic !== false;
  }
  function setEnabled(v) {
    if (FW.Theme && FW.Theme.set) FW.Theme.set({ cinematic: !!v });
    if (!v) {
      current = null;
      notify();
      syncBody();
    }
  }
  function syncBody() {
    const b = body();
    b.classList.toggle('cine-off', !isEnabled() || !!FW.reduced);
  }

  /** 发布一段过程动画，由呈现层消费。被抑制期内直接丢弃。 */
  function publish(cue) {
    if (!isEnabled() || FW.reduced) return false;
    if (performance.now() < suppressUntil) return false;
    current = cue ? { ...cue, stamp: performance.now() } : null;
    notify();
    return true;
  }
  function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
  function onSkip(fn) { skipSubs.add(fn); return () => skipSubs.delete(fn); }

  /** 跳过：收束当前过场，并让所有分层动画立即归到终态。 */
  function skip() {
    if (!current && !isSkipping()) return false;
    current = null;
    suppressUntil = performance.now() + SUPPRESS_MS;
    const b = body();
    b.classList.add('cine-skipping');
    if (skipTimer) clearTimeout(skipTimer);
    skipTimer = setTimeout(() => {
      b.classList.remove('cine-skipping');
      skipTimer = null;
    }, SKIP_HOLD_MS);
    notify();
    for (const fn of skipSubs) { try { fn(); } catch (e) {} }
    return true;
  }
  function isSkipping() { return body().classList.contains('cine-skipping'); }
  function finish() {
    if (current) { current = null; notify(); }
  }

  /* 全局连点两次：只在过程播放中生效，不抢夺任何按钮/输入的手势 */
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', e => {
      if (!current || !isEnabled()) return;
      const now = performance.now();
      const near = Math.abs(e.clientX - lastX) <= DOUBLE_TAP_SLOP && Math.abs(e.clientY - lastY) <= DOUBLE_TAP_SLOP;
      if (now - lastTap <= DOUBLE_TAP_MS && near) {
        skip();
        lastTap = 0;
      } else {
        lastTap = now;
        lastX = e.clientX;
        lastY = e.clientY;
      }
    }, { passive: true, capture: true });

    /* 主题/减弱动态变化后同步归位类 */
    window.addEventListener('fw:theme', syncBody);
    window.addEventListener('fw:reduced', syncBody);
    /* theme.js 在本模块之后才注册 FW.Theme，启动期需要多个时序点补同步 */
    queueMicrotask(syncBody);
    setTimeout(syncBody, 0);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncBody);
    window.addEventListener('load', syncBody);
  }

  FW.Cinematic = {
    isEnabled, setEnabled, publish, subscribe, onSkip,
    skip, finish, isSkipping, current: () => current, syncBody,
    DOUBLE_TAP_MS, DOUBLE_TAP_SLOP,
  };
})();
