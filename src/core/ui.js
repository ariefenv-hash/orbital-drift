/* ui.js —— 响应式 UI 状态桥：含执律烙印舰名、无尽门禁、B+ 航段目标、通信条、教学条与 Autopilot 控制 */
(function () {
  const FW = (window.FW = window.FW || {});
  const { CFG, Data, Audio, Meta } = FW;

  let sel = { frame: 0, slot: 'c', modIndex: undefined };
  let tab = 'assemble';
  const navSubTab = {
    assemble: 'slots',
    campaign: 'cards',
    codex: 'lore',
    meta: 'talents',
    theme: 'color',
  };
  let lastHud = 0;
  let toastSeq = 1;
  const logs = [];
  const toasts = [];
  const listeners = new Set();

  let interludeCur = null;
  let interludeTimer = null;
  let lastGlobalInterludeAt = -1e9;
  const lastInterludeAt = {};

  const NAV_IDS = new Set(['hub', 'campaign', 'assemble', 'shop', 'codex', 'meta', 'theme']);
  const inActiveRun = (g) => !!(g && g.started && !g.over);
  function normalizeNavId(raw) {
    if (!raw) return 'hub';
    const aliases = (CFG && CFG.NAV_ALIASES) || { quickstart: 'hub', start: 'hub', quests: 'meta', puzzle: 'codex' };
    const mapped = aliases[raw] || raw;
    return NAV_IDS.has(mapped) ? mapped : 'hub';
  }
  function applyNavFontPreset(navId) {
    const item = CFG && Array.isArray(CFG.NAV_MODEL) && CFG.NAV_MODEL.find(n => n.id === navId);
    if (FW.Fonts && FW.Fonts.applyPreset && item && item.preset) {
      FW.Fonts.applyPreset(item.preset);
    }
  }
  function syncBgmScene() {
    if (!Audio || !Audio.syncScene) return;
    const g = FW.Game || {};
    Audio.syncScene({
      started: !!g.started,
      over: !!g.over,
      modal: g.modal || null,
      tab,
      mode: g.mode || null,
      stageId: g.stageId || null,
      sectorMotif: g.sectorMotif || null,
    });
  }

  let hudSnap = {
    time: 0,
    timeFmt: '00:00',
    mode: 'campaign',
    stageTitle: '',
    stageTargetTime: 0,
    nodeIndex: 0,
    nodeCount: 0,
    nodeLabel: '',
    nodeObjective: '',
    nodeProg: 0,
    shipName: '',
    shipMotto: '',
    dynamicTitle: '',
    sectorMotif: null,
    elemHeat: 0,
    elemPhase: CFG.ELEM_PHASES ? CFG.ELEM_PHASES.condensed : null,
    infusedElem: null,
    autopilot: { active: false, available: false, phase: 'IDLE', mode: 'combat' },
    commBar: null,
    tutorial: { active: false, step: 0, skipped: false },
    kills: 0,
    bossDown: 0,
    reactions: 0,
    score: 0,
    best: 0,
    crystals: 0,
    emblems: 0,
    biome: '外缘星门·青锚带',
    pos: '0, 0',
    hp: 100,
    hpMax: 100,
    shield: 0,
    shieldMax: CFG.PLAYER.shieldMax,
    dashCd: 0,
    dashCdMax: CFG.PLAYER.dashCd,
    maxFrames: CFG.MAX_FRAMES,
    pct: {},
    nextBossFmt: '01:15',
    nextBossProg: 0,
    bossPending: 0,
    lastConversion: '',
    items: [],
    frames: [],
  };

  let uiVersion = 0;
  function notify() {
    uiVersion++;
    for (const fn of listeners) {
      try { fn(getSnapshot()); } catch (e) {}
    }
  }

  function fmt(t) {
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function toast(text, cls) {
    const id = toastSeq++;
    toasts.push({ id, message: String(text), cls: cls || '' });
    if (toasts.length > 3) toasts.shift();
    notify();
    setTimeout(() => {
      const idx = toasts.findIndex(t => t.id === id);
      if (idx >= 0) {
        toasts.splice(idx, 1);
        notify();
      }
    }, 2800);
  }

  function pushLog(text, cls) {
    logs.unshift({ id: toastSeq++, text: String(text), cls: cls || '' });
    if (logs.length > 10) logs.pop();
    notify();
  }

  function computeNodeProg(game, st) {
    const n = game.curNode;
    if (!n || !st) return 0;
    if (n.type === 'tutorial') {
      return Math.min(1, Math.max(0, ((game.tutorialStep || 1) - 1) / 5));
    }
    if (n.type === 'beacon_ch2') {
      const b = (game.worldObjs || []).find(o => o.kind === 'beacon_ch2');
      return b ? Math.min(1, (b.charge || 0) / 100) : 0;
    }
    if (n.type === 'pillars_ch3') {
      return Math.min(1, ((game.ch3Progress || 0) + (game.ch3CoreUnlocked ? 1 : 0)) / 4);
    }
    if (n.type === 'trial_ch5') {
      return Math.min(1, (game.nodeReactions || 0) / 6);
    }
    if (n.type === 'duallock_ch6') {
      const locks = (game.worldObjs || []).filter(o => o.kind === 'duallock');
      if (!locks.length) return 0;
      return locks.filter(o => o.done).length / locks.length;
    }
    if (n.type === 'boss') {
      const boss = (game.enemies || []).find(e => e.boss && !e.dead);
      if (!boss) return 0;
      return Math.max(0, Math.min(1, 1 - boss.hp / Math.max(1, boss.hpMax)));
    }
    if (n.type === 'epilogue_ch6') {
      return Math.min(1, (game.nodeTime || 0) / 8);
    }
    if (n.type === 'explore') {
      const v = game.vol2;
      return v ? Math.min(1, (v.prog || 0) / Math.max(1, v.goal || n.exploreGoal || 3)) : 0;
    }
    if (n.targetKills) {
      return Math.min(1, (game.nodeKills || 0) / n.targetKills);
    }
    return Math.min(1, (game.nodeTime || 0) / Math.max(1, n.duration || 20));
  }

  function hud(game, force) {
    if (!game) return;
    const now = performance.now();
    if (!force && now - lastHud < 100) return;
    lastHud = now;

    const p = game.player;
    const pct = p.pct || {};
    const shieldMax = Math.round(CFG.PLAYER.shieldMax * (1 + (pct.shieldEff || 0) * 0.68));
    const dashBonusMul = (game.stageMod && game.stageMod.dashCdr) ? (1 - game.stageMod.dashCdr) : 1;
    const dashCdMax = CFG.PLAYER.dashCd * dashBonusMul * Math.max(0.35, 1 - (pct.dashCdr || 0));
    const bossInt = (game.stageMod && game.stageMod.bossInterval) || CFG.BOSS_INTERVAL;
    const next = Math.max(0, game.nextBossAt - game.time);
    const st = game.stageId ? CFG.stageDef(game.stageId) : null;
    const curNode = game.curNode || null;
    const apCombo = (game.frames || []).some(f => f.cache && f.cache.autopilotReady);
    const apMeta = !!(Meta && Meta.state && Meta.state.autopilotUnlocked);

    let biomeIdx = 0;
    if (st && typeof st.biomeIndex === 'number') {
      biomeIdx = st.biomeIndex;
    } else if (FW.World && FW.World.biomeAt && CFG.BIOMES) {
      const idx = CFG.BIOMES.indexOf(FW.World.biomeAt(p.x, p.y));
      if (idx >= 0) biomeIdx = idx;
    }

    hudSnap = {
      time: game.time,
      timeFmt: fmt(game.time),
      mode: game.mode || 'endless',
      stageTitle: st ? st.title : '',
      stageTargetTime: game.stageTargetTime || 0,
      nodeIndex: game.nodeIndex || 0,
      nodeCount: st && st.nodes ? st.nodes.length : 0,
      nodeLabel: curNode ? curNode.label : '',
      nodeObjective: curNode ? curNode.objective : '',
      nodeProg: computeNodeProg(game, st),
      departureReady: !!(game.vol2 && game.vol2.departureReady) || !!game.ch2DepartureReady,
      vol2ExploreText: (curNode && curNode.type === 'explore' && game.vol2) ? (game.vol2.prog + '/' + game.vol2.goal) : '',
      shipName: (Meta && Meta.state && Meta.state.shipName) || '无名孤舟',
      shipMotto: (Meta && Meta.state && Meta.state.shipMotto) || '',
      dynamicTitle: (Meta && Meta.state && (Meta.state.dynamicTitle || (Meta.computeDynamicTitle && Meta.computeDynamicTitle()))) || '初航见习官',
      sectorMotif: game.sectorMotif && CFG.vol2Motif ? CFG.vol2Motif(game.sectorMotif) : null,
      elemHeat: Math.round(game.elemHeat || 0),
      elemPhase: CFG.resolveElemPhase ? CFG.resolveElemPhase(game.elemHeat || 0, biomeIdx) : null,
      infusedElem: p.infusedShots > 0 ? p.infusedElem : null,
      infusedShots: p.infusedShots || 0,
      autopilot: {
        active: !!(game.autopilot && game.autopilot.active),
        available: apCombo || apMeta || (curNode && curNode.type === 'epilogue_ch6'),
        phase: (game.autopilot && game.autopilot.phase) || 'IDLE',
        mode: (game.autopilot && game.autopilot.mode) || 'combat',
      },
      isEpilogue: !!(curNode && curNode.type === 'epilogue_ch6'),
      epiloguePhase: (curNode && curNode.type === 'epilogue_ch6' && game.autopilot && game.autopilot.phase) || '',
      pendingRewardCount: Array.isArray(game.nodeRewards) ? game.nodeRewards.length : 0,
      commBar: game.commBar ? { ...game.commBar } : null,
      tutorial: {
        active: !!(curNode && curNode.type === 'tutorial' && !game.tutorialSkipped),
        step: game.tutorialStep || 0,
        skipped: !!game.tutorialSkipped,
      },
      kills: game.kills,
      bossDown: game.bossDown,
      reactions: game.reactions || 0,
      score: CFG.score(game.time, game.kills, game.bossDown),
      best: game.best,
      crystals: game.crystals,
      emblems: Meta ? Meta.state.emblems : 0,
      biome: FW.World && FW.World.biomeAt ? FW.World.biomeAt(p.x, p.y).name : '星域',
      pos: Math.round(p.x) + ', ' + Math.round(p.y),
      hp: Math.ceil(p.hp),
      hpMax: p.hpMax,
      shield: Math.ceil(p.shield),
      shieldMax,
      dashCd: p.dashCd,
      dashCdMax,
      maxFrames: game.maxFrames || CFG.MAX_FRAMES,
      pct: { ...pct },
      nextBossFmt: game.bossQueue.length ? '待登场 ' + game.bossQueue.length + ' 位' : fmt(next),
      nextBossProg: 1 - Math.min(1, next / bossInt),
      bossPending: game.bossQueue.length,
      lastConversion: game.lastConversion || '',
      items: (game.items || []).map((it, idx) => ({
        idx,
        id: it.def.id,
        name: it.def.name,
        desc: it.def.desc,
        color: it.def.color,
        cd: it.cd,
        cdMax: it.def.cd,
      })),
      frames: game.frames.map(f => {
        const c = f.cache;
        const ready = !!(c && c.ready);
        const prog = ready
          ? (c.cond.kind === 'clock'
              ? Math.min(1, f.clock / c.threshold)
              : Math.min(1, f.tally / c.threshold))
          : 0;
        return {
          id: f.id,
          ready,
          compact: ready ? (c.cond.label + ' → ' + c.effect.label + ' ×' + c.segments) : '空框',
          thresholdText: ready ? ('阈值 ' + c.threshold + (c.cond.kind === 'clock' ? '秒' : '次')) : '',
          segments: ready ? c.segments : 0,
          fires: f.fires,
          segLeft: f.lock ? f.lock.segLeft : 0,
          pulse: f.lock ? f.lock.pulse : 0,
          prog,
          elements: ready ? c.elements : [],
          autopilotReady: !!(c && c.autopilotReady),
          used: c ? c.used : 0,
          cap: c ? c.cap : f.slotCap,
        };
      }),
    };

    const cv = document.getElementById('minimap');
    if (cv && FW.World && FW.World.drawMinimap) {
      const ctx = cv.getContext('2d');
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = cv.clientWidth, h = cv.clientHeight;
      if (w > 0 && h > 0) {
        if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
          cv.width = Math.round(w * dpr);
          cv.height = Math.round(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        FW.World.drawMinimap(ctx, 0, 0, w, h, game);
      }
    }

    notify();
  }

  function renderOverlay(game) {
    const g = game || FW.Game;
    const m = g && g.modal;
    document.body.classList.toggle('modal-open', !!m);
    if (m === 'start') {
      tab = 'hub';
      applyNavFontPreset('hub');
    } else if (m === 'over') {
      if (FW.Fonts && FW.Fonts.applyPreset) FW.Fonts.applyPreset('settle');
    } else if (!m && g && g.started) {
      if (FW.Fonts && FW.Fonts.applyPreset) FW.Fonts.applyPreset('combat');
    } else if (m && NAV_IDS.has(m)) {
      tab = m;
      applyNavFontPreset(m);
    }
    syncBgmScene();
    notify();
  }

  function getSnapshot() {
    const g = FW.Game || {};
    return {
      version: uiVersion,
      modal: g.modal || null,
      started: !!g.started,
      over: !!g.over,
      victory: !!g.victory,
      paused: !!g.paused,
      hasSave: g.hasSave ? g.hasSave() : false,
      newBest: !!g.newBest,
      muted: !!(Audio && Audio.muted),
      endlessUnlocked: Meta && Meta.isEndlessUnlocked ? Meta.isEndlessUnlocked() : false,
      clearedVol1: Meta && Meta.clearedVol1Count ? Meta.clearedVol1Count() : 0,
      clearedVol2: Meta && Meta.clearedVol2Count ? Meta.clearedVol2Count() : 0,
      shipName: (Meta && Meta.state && Meta.state.shipName) || '',
      shipMotto: (Meta && Meta.state && Meta.state.shipMotto) || '一苇渡星海',
      dynamicTitle: (Meta && Meta.state && (Meta.state.dynamicTitle || (Meta.computeDynamicTitle && Meta.computeDynamicTitle()))) || '初航见习官',
      dialogue: g.dialogue || null,
      nodeTransition: g.nodeTransition || null,
      interlude: interludeCur,
      hud: hudSnap,
      logs: logs.slice(),
      toasts: toasts.slice(),
      sel: { ...sel },
      tab,
      navSubTab: { ...navSubTab },
      inGame: inActiveRun(g),
      nodeRewards: Array.isArray(g.nodeRewards) ? g.nodeRewards.slice() : [],
      meta: Meta ? { ...Meta.state } : null,
      game: g,
    };
  }

  const DIRECTED_INTERLUDE_GAP = 3500;
  const GLOBAL_INTERLUDE_GAP = 3500;
  const GENERAL_INTERLUDE_GAP = 18000;

  function pushInterlude(groupKey, extra) {
    const pool = CFG && CFG.INTERLUDES && CFG.INTERLUDES[groupKey];
    if (!Array.isArray(pool) || !pool.length) return;
    const reqId = extra && extra.interludeId;
    const cdKey = reqId || groupKey;
    const now = performance.now();
    const minGap = reqId ? DIRECTED_INTERLUDE_GAP : GENERAL_INTERLUDE_GAP;
    if (now - lastGlobalInterludeAt < GLOBAL_INTERLUDE_GAP) return;
    if (now - (lastInterludeAt[cdKey] ?? -1e9) < minGap) return;
    lastInterludeAt[cdKey] = now;
    lastGlobalInterludeAt = now;
    const pick = (reqId && pool.find(x => x.id === reqId)) || pool[Math.floor(Math.random() * pool.length)];
    interludeCur = {
      ...pick,
      groupKey,
      sub: (extra && extra.sub) || '',
      stamp: now,
    };
    const showMs = Array.isArray(pick.beats) && pick.beats.length >= 2 ? 3200 : 4500;
    if (interludeTimer) clearTimeout(interludeTimer);
    interludeTimer = setTimeout(() => {
      interludeCur = null;
      interludeTimer = null;
      notify();
    }, showMs);
    notify();
  }

  function dismissInterlude() {
    if (interludeTimer) { clearTimeout(interludeTimer); interludeTimer = null; }
    if (interludeCur) {
      interludeCur = null;
      notify();
    }
  }

  function init() { notify(); }

  FW.UI = {
    init, hud, toast, pushLog, renderOverlay, fmt, getSnapshot,
    pushInterlude, dismissInterlude, skipInterlude: dismissInterlude,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    get selected() { return sel; },
    get tab() { return tab; },
    setShipIdentity(name, motto) {
      if (!Meta || !Meta.setShipIdentity) return { ok: false };
      const res = Meta.setShipIdentity(name, motto);
      if (res.ok) {
        toast(`「${res.shipName}」执律烙印已镌刻 · “Hic incipit iter sine portu. —— 无港之航，自此而始。”`, 'ok');
        if (FW.Game) hud(FW.Game, true);
        notify();
      } else {
        toast(res.reason || '请输入舰名');
      }
      return res;
    },
    setSubTab(section, sub) {
      const norm = normalizeNavId(section);
      navSubTab[norm] = sub;
      if (Audio) Audio.play('ui');
      notify();
    },
    navigate(target, sub) {
      const game = FW.Game;
      if (!game) return;
      if (Audio) Audio.unlock();
      if (target === 'puzzle') navSubTab.codex = 'puzzle';
      else if (target === 'quests') navSubTab.meta = 'quests';
      let norm = normalizeNavId(target);
      if (norm === 'shop' && !inActiveRun(game)) {
        toast('行商仅在航程进行中开放');
        norm = 'hub';
      }
      if (sub) navSubTab[norm] = sub;
      tab = norm;
      applyNavFontPreset(norm);
      if (!game.over) {
        game.modal = (norm === 'hub' && !game.started) ? 'start' : norm;
        game.paused = true;
      }
      if (Audio) Audio.play('ui');
      renderOverlay(game);
    },
    setTab(t) {
      if (t === 'puzzle') navSubTab.codex = 'puzzle';
      else if (t === 'quests') navSubTab.meta = 'quests';
      const game = FW.Game;
      let norm = normalizeNavId(t);
      if (norm === 'shop' && !inActiveRun(game)) {
        toast('行商仅在航程进行中开放');
        norm = inActiveRun(game) ? 'assemble' : 'hub';
      }
      tab = norm;
      applyNavFontPreset(norm);
      if (game && game.modal && NAV_IDS.has(normalizeNavId(game.modal)) && game.modal !== 'over' && game.modal !== 'reward' && game.modal !== 'dialogue' && game.modal !== 'node_clear' && game.modal !== 'settings') {
        game.modal = (norm === 'hub' && !game.started) ? 'start' : norm;
      }
      if (Audio) Audio.play('ui');
      syncBgmScene();
      notify();
    },
    setSlot(frameId, slotKey, modIndex) {
      sel = { frame: frameId, slot: slotKey, modIndex };
      tab = 'assemble';
      applyNavFontPreset('assemble');
      if (Audio) Audio.play('ui');
      notify();
    },
    equipPart(uid) {
      const game = FW.Game;
      if (!game) return;
      const f = game.frames[sel.frame];
      if (!f) return;
      const r = Data.assign(game.frames, f, sel.slot, uid, game.inv, sel.modIndex);
      if (r.ok) {
        if (r.swapped) {
          toast('已与 框#' + (r.withFrame.id + 1) + ' 交换部件', 'swap');
          pushLog('框#' + (f.id + 1) + ' ⇄ 框#' + (r.withFrame.id + 1) + ' 互换；规则已重算', 'swap');
        } else {
          toast('已装入 框#' + (f.id + 1), 'ok');
        }
      } else {
        toast(r.reason || '无法编排');
      }
      hud(game, true);
      notify();
    },
    dragAssign(uid, frameId, slotKey, modIndex) {
      const game = FW.Game;
      if (!game) return;
      const f = game.frames[frameId];
      if (!f) return;
      const r = Data.assign(game.frames, f, slotKey, uid, game.inv, modIndex);
      if (r.ok) {
        sel = { frame: frameId, slot: slotKey, modIndex };
        toast(r.swapped ? '已拖拽互换部件' : '已拖拽装入 框#' + (f.id + 1), r.swapped ? 'swap' : 'ok');
      } else {
        toast(r.reason || '槽位类型不匹配');
      }
      hud(game, true);
      notify();
    },
    unequipSlot(frameId, slotKey, modIndex) {
      const game = FW.Game;
      if (!game) return;
      const f = game.frames[frameId];
      if (!f) return;
      if (Data.unequipSlot(game.frames, f, slotKey, game.inv, modIndex)) {
        toast('已卸回空闲库存', 'ok');
        sel = { frame: frameId, slot: slotKey, modIndex: undefined };
      }
      hud(game, true);
      notify();
    },
    unequipAllOptional(frameId) {
      const game = FW.Game;
      if (!game) return;
      const f = game.frames[frameId];
      if (!f) return;
      const n = Data.unequipAllOptional(game.frames, f, game.inv);
      if (n > 0) {
        toast('已将 框#' + (f.id + 1) + ' 的 ' + n + ' 枚选装词条卸回库存', 'ok');
        sel = { frame: frameId, slot: 'mod', modIndex: undefined };
      }
      hud(game, true);
      notify();
    },
    buyItem(index) {
      const game = FW.Game;
      if (!game) return;
      game.buy(index);
      hud(game, true);
      notify();
    },
    refreshShop() {
      const game = FW.Game;
      if (!game) return;
      game.refreshShop();
      hud(game, true);
      notify();
    },
    pickReward(index) {
      const game = FW.Game;
      if (!game) return;
      game.pickReward(index);
      notify();
    },
    pickNodeReward(batchIdx, optIdx) {
      const game = FW.Game;
      if (!game || !game.pickNodeReward) return;
      game.pickNodeReward(batchIdx, optIdx);
      hud(game, true);
      notify();
    },
    useItem(idx) {
      const game = FW.Game;
      if (!game) return;
      game.useItem(idx);
      notify();
    },
    nextNode() {
      const game = FW.Game;
      if (!game || !game.nextNode) return;
      if (Audio) Audio.play('ui');
      game.nextNode();
      notify();
    },
    departVol2Node() {
      const game = FW.Game;
      if (!game || !game.completeNode) return;
      if (Audio) Audio.play('ui');
      game.completeNode();
      notify();
    },
    skipTutorial() {
      const game = FW.Game;
      if (!game || !game.skipTutorial) return;
      if (Audio) Audio.play('ui');
      game.skipTutorial();
      notify();
    },
    dismissDialogue(choiceIdx) {
      const game = FW.Game;
      if (!game || !game.dismissDialogue) return;
      if (Audio) Audio.play('ui');
      game.dismissDialogue(choiceIdx);
      notify();
    },
    toggleAutopilot() {
      const game = FW.Game;
      if (!game || !game.toggleAutopilot) return;
      if (Audio) Audio.play('ui');
      game.toggleAutopilot();
      notify();
    },
    quickSettle() {
      const game = FW.Game;
      if (!game || !game.started || game.over) return;
      if (Audio) Audio.unlock();
      game.gameOver(false);
      notify();
    },
    returnToStart() {
      const game = FW.Game;
      if (!game) return;
      game.started = false;
      game.over = false;
      game.paused = true;
      game.modal = 'start';
      tab = 'hub';
      renderOverlay(game);
      notify();
    },
    openModal(name) {
      const game = FW.Game;
      if (!game) return;
      if (Audio) Audio.unlock();
      if (name === 'over' || name === 'reward' || name === 'dialogue' || name === 'node_clear' || name === 'settings') {
        game.openModal(name);
        return;
      }
      if (name === 'puzzle') navSubTab.codex = 'puzzle';
      else if (name === 'quests') navSubTab.meta = 'quests';
      let norm = normalizeNavId(name);
      if (norm === 'shop' && !inActiveRun(game)) {
        toast('行商仅在航程进行中开放');
        norm = 'hub';
      }
      tab = norm;
      applyNavFontPreset(norm);
      const modalName = (norm === 'hub' && !game.started) ? 'start' : norm;
      game.modal = modalName;
      game.paused = true;
      if (Audio) Audio.play('ui');
      renderOverlay(game);
      hud(game, true);
    },
    openAssemble(tabName) {
      const game = FW.Game;
      if (!game || game.over) return;
      let norm = tabName ? normalizeNavId(tabName) : 'assemble';
      if (norm === 'shop' && !inActiveRun(game)) {
        toast('行商仅在航程进行中开放');
        norm = 'assemble';
      }
      tab = norm;
      applyNavFontPreset(norm);
      if (Audio) Audio.unlock();
      if (game.modal === null || game.modal === norm || game.modal === 'assemble') {
        game.openModal(norm);
      } else {
        game.modal = norm;
        game.paused = true;
        renderOverlay(game);
      }
    },
    openSettings() {
      const game = FW.Game;
      if (!game) return;
      if (Audio) Audio.unlock();
      game.openModal('settings');
    },
    closeModal() {
      const game = FW.Game;
      if (!game) return;
      if (Audio) Audio.play('ui');
      game.closeModal();
      notify();
    },
    start(opt) {
      const game = FW.Game;
      if (!game) return;
      if (Audio) { Audio.unlock(); Audio.play('ui'); }
      game.newGame(opt);
      notify();
    },
    continueGame() {
      const game = FW.Game;
      if (!game) return;
      if (Audio) { Audio.unlock(); Audio.play('ui'); }
      game.resumeSave();
      notify();
    },
    upgradeTalent(id) {
      if (!Meta) return;
      const r = Meta.upgradeTalent(id);
      if (r.ok) toast('长期天赋强化成功 (Lv.' + r.lv + ')', 'ok');
      else toast(r.reason || '无法强化');
      if (FW.Game) hud(FW.Game, true);
      notify();
    },
    claimQuest(id) {
      if (!Meta) return;
      const r = Meta.claimQuest(id);
      if (r.ok) toast('已领取长契奖励 +' + r.reward + ' 星徽', 'ok');
      else toast(r.reason || '尚不可领取');
      if (FW.Game) hud(FW.Game, true);
      notify();
    },
    claimBounty(id) {
      const game = FW.Game;
      if (!game || !game.claimBounty) return;
      game.claimBounty(id);
      notify();
    },
    solvePuzzle(id, reward) {
      if (!Meta) return;
      const r = Meta.solvePuzzle(id, reward);
      if (r.firstTime) toast('解密成功！永久获得 +' + r.reward + ' 星徽与典籍解锁', 'ok');
      else toast('验证通过（已完成过该秘钥）', 'ok');
      notify();
    },
    toggleMute() {
      if (!Audio) return;
      Audio.unlock();
      const nextMuted = !Audio.muted;
      Audio.setMuted(nextMuted);
      if (FW.Theme && FW.Theme.state) {
        FW.Theme.set({ muted: nextMuted });
      }
      Audio.play('ui');
      notify();
    },
    doDash() {
      const game = FW.Game;
      if (!game) return;
      if (Audio) Audio.unlock();
      if (FW.Ent) FW.Ent.doDash(game);
      hud(game, true);
    },
    reset() {
      sel = { frame: 0, slot: 'c', modIndex: undefined };
      tab = 'assemble';
      logs.length = 0;
      dismissInterlude();
      notify();
    },
  };
})();
