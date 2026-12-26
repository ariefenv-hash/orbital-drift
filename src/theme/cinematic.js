/* 主线过程动画总线：只承载时序与跳过，不新增/修改任何情节文案与状态判定。
   开关默认常驻；连点两次可跳过播放中的过程；跟随 motionScale 与 body.reduced。 */
(function () {
  const FW = (window.FW = window.FW || {});

  let current = null;
  let suppressUntil = 0;
  let skipTimer = null;
  let drainTimer = null;
  let seq = 0;
  let lastTap = 0;
  let lastX = 0;
  let lastY = 0;
  const queue = [];
  const subs = new Set();
  const skipSubs = new Set();

  const DOUBLE_TAP_MS = 320;
  const DOUBLE_TAP_SLOP = 28;
  const SKIP_HOLD_MS = 420;
  const SUPPRESS_MS = 1400;
  const MAX_QUEUE = 8;

  const PRIORITY = {
    gate: 4,
    settle: 4,
    phase: 3,
    shatter: 3,
    linger: 2,
    node: 2,
    residue: 1,
  };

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
      queue.length = 0;
      if (drainTimer) { clearTimeout(drainTimer); drainTimer = null; }
      notify();
      syncBody();
    }
  }
  function syncBody() {
    const b = body();
    b.classList.toggle('cine-off', !isEnabled() || !!FW.reduced);
  }

  function sortQueue() {
    queue.sort((a, b) => (b._prio - a._prio) || (a._seq - b._seq));
    if (queue.length > MAX_QUEUE) queue.length = MAX_QUEUE;
  }

  function scheduleDrain() {
    if (drainTimer || !queue.length) return;
    const wait = Math.max(0, suppressUntil - performance.now()) + 16;
    drainTimer = setTimeout(() => {
      drainTimer = null;
      drainNext();
    }, wait);
  }

  function drainNext() {
    if (!isEnabled() || FW.reduced) { queue.length = 0; return; }
    if (performance.now() < suppressUntil) { scheduleDrain(); return; }
    if (current || !queue.length) return;
    current = queue.shift();
    current.stamp = performance.now();
    notify();
  }

  /** 发布一段过程动画，由呈现层消费。带优先级队列；抑制期内入队等待而非丢弃。 */
  function publish(cue) {
    if (!isEnabled() || FW.reduced) return false;
    if (!cue) { finish(); return true; }
    const now = performance.now();
    const item = {
      ...cue,
      stamp: now,
      _prio: PRIORITY[cue.kind] || 1,
      _seq: ++seq,
    };
    if (now < suppressUntil) {
      queue.push(item);
      sortQueue();
      scheduleDrain();
      return true;
    }
    if (!current) {
      current = item;
      notify();
      return true;
    }
    // 严格更高优先级才抢占（原 current 若重要则放回队列）；同级或低级排队，不顶掉当前
    if (item._prio > (current._prio || 1)) {
      if ((current._prio || 1) >= 2) {
        queue.push({ ...current });
        sortQueue();
      }
      current = item;
      notify();
      return true;
    }
    queue.push(item);
    sortQueue();
    return true;
  }
  function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
  function onSkip(fn) { skipSubs.add(fn); return () => skipSubs.delete(fn); }

  /** 跳过：收束当前过场，并让所有分层动画立即归到终态；抑制期结束后继续排空队列。 */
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
    if (queue.length) scheduleDrain();
    for (const fn of skipSubs) { try { fn(); } catch (e) {} }
    return true;
  }
  function isSkipping() { return body().classList.contains('cine-skipping'); }
  function finish() {
    if (current) {
      current = null;
      notify();
    }
    if (queue.length) drainNext();
  }
  function clearQueue() {
    queue.length = 0;
    if (drainTimer) { clearTimeout(drainTimer); drainTimer = null; }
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
    skip, finish, isSkipping, current: () => current,
    queueLength: () => queue.length, clearQueue, syncBody,
    DOUBLE_TAP_MS, DOUBLE_TAP_SLOP, SUPPRESS_MS,
  };
})();
