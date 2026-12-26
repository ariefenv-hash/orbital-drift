/* audio.js —— 零音频文件合成 SFX + 第 12 轮可选背景音轨（BGM）通道：
   近似声明：① 噪声用一段伪随机 Float32Array 近似白噪声，非真随机也不是粉噪；
   ② 音量包络用指数/线性斜坡近似真实乐器 ADSR；
   ③ 扫频用 linearRampToValueAtTime 近似连续多普勒；
   ④ 同时发声数做硬上限，近似人耳掩蔽，不做真实混音总线；
   ⑤ 可选 BGM 通道通过独立 bgmGain 接入 master，不占 MAX_VOICES 配额，切页退隐自动挂起，缺失外部 audio/*.ogg 素材时静默降级不阻塞实时合成 SFX。 */
(function () {
  const FW = (window.FW = window.FW || {});
  let ctx = null, noiseBuf = null, master = null, muted = false, voices = 0;
  let volume = 1;   // M3E 设置：主音量 0..1（单一真源）
  const MAX_VOICES = 24;

  // P3 BGM Layer state (independent from MAX_VOICES)
  let bgmGain = null;
  let bgmSource = null;
  let bgmSourceGain = null;
  let activeTrackId = null;
  let pendingTrackId = 'bgm_hub';
  let bgmState = 'idle'; // 'idle' | 'loading' | 'playing' | 'fallback' | 'paused'
  let visListenerBound = false;
  const bgmCache = new Map(); // id -> AudioBuffer | null (null = missing/unreadable)

  function stopBgmSource(fade) {
    if (!bgmSource) return;
    const src = bgmSource;
    const g = bgmSourceGain;
    bgmSource = null;
    bgmSourceGain = null;
    const kill = () => {
      try { src.onended = null; src.stop(); } catch (e) {}
      try { src.disconnect(); } catch (e) {}
      try { if (g) g.disconnect(); } catch (e) {}
    };
    if (fade && ctx && g) {
      const t = ctx.currentTime;
      try {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
        g.gain.linearRampToValueAtTime(0.0001, t + 0.28);
      } catch (e) {}
      setTimeout(kill, 320);
    } else kill();
  }

  function startBgmBuffer(buf, trackId) {
    if (!ctx || !bgmGain || !buf) return;
    stopBgmSource(true);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const now = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(1, now + 0.65);
    bgmGain.gain.cancelScheduledValues(now);
    bgmGain.gain.setValueAtTime(0.55, now);
    src.connect(g);
    g.connect(bgmGain);
    src.start(now);
    bgmSource = src;
    bgmSourceGain = g;
    activeTrackId = trackId;
    bgmState = (typeof document !== 'undefined' && document.hidden) ? 'paused' : 'playing';
  }

  function loadAndPlayBgm(trackId) {
    pendingTrackId = trackId || pendingTrackId || 'bgm_hub';
    const tracks = (FW.CFG && FW.CFG.BGM_TRACKS) || {};
    const def = tracks[pendingTrackId];
    if (!def) return;
    if (!ctx || !bgmGain) return;
    if (activeTrackId === def.id && (bgmState === 'playing' || bgmState === 'paused')) return;

    if (bgmCache.has(def.id)) {
      const cached = bgmCache.get(def.id);
      if (cached) {
        startBgmBuffer(cached, def.id);
      } else {
        stopBgmSource();
        activeTrackId = def.id;
        bgmState = 'fallback';
      }
      return;
    }

    if (typeof fetch !== 'function') {
      bgmCache.set(def.id, null);
      activeTrackId = def.id;
      bgmState = 'fallback';
      return;
    }

    bgmState = 'loading';
    const targetId = def.id;
    fetch(def.url)
      .then((res) => {
        if (!res || !res.ok) throw new Error('missing_bgm');
        const ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
        if (ct.includes('text/html')) throw new Error('html_fallback');
        return res.arrayBuffer();
      })
      .then((ab) => {
        if (!ctx) throw new Error('no_ctx');
        return ctx.decodeAudioData(ab);
      })
      .then((decoded) => {
        bgmCache.set(targetId, decoded);
        if (pendingTrackId === targetId) {
          startBgmBuffer(decoded, targetId);
        }
      })
      .catch(() => {
        bgmCache.set(targetId, null);
        if (pendingTrackId === targetId) {
          stopBgmSource();
          activeTrackId = targetId;
          bgmState = 'fallback';
        }
      });
  }

  function bindVisibilityPause() {
    if (visListenerBound || typeof document === 'undefined') return;
    visListenerBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) {
        if (ctx.state === 'running') ctx.suspend().catch(() => {});
        if (bgmState === 'playing') bgmState = 'paused';
      } else {
        if (ctx.state === 'suspended' && !muted) ctx.resume().catch(() => {});
        if (bgmState === 'paused') bgmState = bgmSource ? 'playing' : 'idle';
      }
    });
  }

  function unlock() {
    bindVisibilityPause();
    if (ctx) {
      if (ctx.state === 'suspended' && !(typeof document !== 'undefined' && document.hidden)) {
        ctx.resume().catch(() => {});
      }
      if (pendingTrackId && (!activeTrackId || activeTrackId !== pendingTrackId)) {
        loadAndPlayBgm(pendingTrackId);
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.32 * volume;
      master.connect(ctx.destination);
      bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.55;
      bgmGain.connect(master);
      // 1 秒伪随机缓冲，循环复用当作噪声源
      const len = Math.floor(ctx.sampleRate);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (pendingTrackId) loadAndPlayBgm(pendingTrackId);
    } catch (e) { ctx = null; }
  }

  function ready() { return ctx && !muted && voices < MAX_VOICES; }
  function track(node, stopAt) {
    voices++;
    node.onended = () => { voices = Math.max(0, voices - 1); };
    try { node.stop(stopAt); } catch (e) { voices = Math.max(0, voices - 1); }
  }

  function tone(o) {
    if (!ready()) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const dur = o.dur || 0.12;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
    let tail = g;
    if (o.filter) {
      const f = ctx.createBiquadFilter();
      f.type = o.filter; f.frequency.value = o.filterFreq || 900; f.Q.value = o.q || 1;
      g.connect(f); tail = f;
    }
    tail.connect(master);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain || 0.2), t0 + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    osc.start(t0); track(osc, t0 + dur + 0.02);
  }

  function noise(o) {
    if (!ready() || !noiseBuf) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const dur = o.dur || 0.1;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.filter || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 1200, t0);
    if (o.to) f.frequency.linearRampToValueAtTime(o.to, t0 + dur);
    f.Q.value = o.q || 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain || 0.16), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0); track(src, t0 + dur + 0.02);
  }

  const P = {
    shot()   { tone({ type:'triangle', freq:760, to:330, dur:0.09, gain:0.10 });
               noise({ freq:2600, to:900, dur:0.05, gain:0.05 }); },
    hit()    { noise({ freq:1700, to:600, dur:0.07, gain:0.09, q:1.6 }); },
    rule()   { tone({ type:'sine', freq:420, to:880, dur:0.16, gain:0.15 });
               if (!FW.reduced) tone({ type:'square', freq:210, to:440, dur:0.13, gain:0.035, delay:0.02 }); },
    seg()    { tone({ type:'sine', freq:660 + (FW.Audio._seg = (FW.Audio._seg || 0) + 1) % 5 * 55,
                      to:980, dur:0.07, gain:0.07 }); },
    hurt()   { tone({ type:'sawtooth', freq:190, to:62, dur:0.26, gain:0.20, filter:'lowpass', filterFreq:700 }); },
    kill()   { noise({ freq:900, to:180, dur:0.18, gain:0.13, q:0.8 });
               tone({ type:'sine', freq:150, to:60, dur:0.2, gain:0.10 }); },
    dash()   { noise({ freq:300, to:2600, dur:0.20, gain:0.12, q:0.7 }); },
    boss()   { tone({ type:'sine', freq:58, to:44, dur:1.5, gain:0.24 });
               tone({ type:'triangle', freq:116, to:88, dur:1.3, gain:0.09 });
               noise({ freq:180, to:70, dur:1.2, gain:0.09, q:0.5 }); },
    pickup() { tone({ type:'sine', freq:880, dur:0.10, gain:0.09 });
               tone({ type:'sine', freq:1320, dur:0.14, gain:0.07, delay:0.07 }); },
    reward() { tone({ type:'sine', freq:520, dur:0.16, gain:0.12 });
               tone({ type:'sine', freq:780, dur:0.18, gain:0.10, delay:0.10 });
               tone({ type:'sine', freq:1040,dur:0.22, gain:0.08, delay:0.20 }); },
    ui()     { tone({ type:'square', freq:520, to:640, dur:0.045, gain:0.05 }); },
    swap()   { tone({ type:'triangle', freq:400, to:700, dur:0.10, gain:0.10 });
               tone({ type:'triangle', freq:700, to:400, dur:0.10, gain:0.08, delay:0.09 }); },
    over()   { tone({ type:'sine', freq:330, to:82, dur:1.1, gain:0.20 });
               noise({ freq:600, to:120, dur:0.9, gain:0.08 }); },
  };

  function setBgmTrack(trackId) {
    pendingTrackId = trackId || 'bgm_hub';
    if (ctx) loadAndPlayBgm(pendingTrackId);
  }

  function syncScene(state) {
    state = state || {};
    let nextId = 'bgm_hub';
    if (state.over || state.modal === 'over') {
      nextId = 'bgm_settle';
    } else if (state.modal === 'assemble' || state.modal === 'shop' || (state.modal === 'start' && (state.tab === 'assemble' || state.tab === 'shop'))) {
      nextId = 'bgm_assemble';
    } else if (state.started && !state.modal) {
      if (state.stageId === 'stage_10' || state.sectorMotif === 'silent_zone') {
        nextId = 'bgm_sinic_guqin';
      } else if (state.stageId === 'stage_12' || state.sectorMotif === 'anti_meter') {
        nextId = 'bgm_western_observatory';
      } else if (state.stageId === 'stage_7' || state.stageId === 'stage_8' || state.stageId === 'stage_11') {
        nextId = 'bgm_vol2_astrolabe';
      } else if (state.stageId === 'stage_9') {
        nextId = 'bgm_vol2_quies';
      } else {
        nextId = 'bgm_combat';
      }
    }
    setBgmTrack(nextId);
  }

  function bgmStatus() {
    return {
      activeId: activeTrackId || pendingTrackId,
      state: bgmState,
      fallback: bgmState === 'fallback' || bgmState === 'idle',
      cachedCount: bgmCache.size,
    };
  }

  FW.Audio = {
    unlock,
    play(name, opts) { if (!ctx) return; const f = P[name]; if (f) { try { f(opts); } catch (e) {} } },
    setVolume(v) { volume = Math.max(0, Math.min(1, Number(v) || 0)); if (!muted && master) master.gain.value = 0.32 * volume; },
    get volume() { return volume; },
    setMuted(v) { muted = !!v; if (master) master.gain.value = muted ? 0 : 0.32 * volume; },
    get muted() { return muted; },
    get available() { return !!ctx; },
    setBgmTrack,
    syncScene,
    bgmStatus,
  };
})();
