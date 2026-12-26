/* game.js —— 主状态机：单一 time 轴派生、Volume I B+ 分节点航程制、无尽门禁、自适应/双锁/圣柱机制与 A16 Autopilot。 */
(function () {
  const FW = (window.FW = window.FW || {});
  const { CFG, RNG, Audio, Data, World, Ent, Effects, UI, Meta } = FW;

  const G = {
    time: 0, started: false, over: false, victory: false, paused: true, modal: 'start',
    mode: 'campaign', stageId: null, stageTargetTime: 0, stageMod: null, stageBossSpawned: false,
    sectorMotif: null, sectorMotifTimer: 0, lastVerseForm: null, bilingualCritCount: 0, elemHeat: 0,
    nodeIndex: 0, curNode: null, nodeTime: 0, nodeKills: 0, nodeReactions: 0, editCount: 0,
    vol2: null,
    nodeTransition: null,
    tutorialStep: 0, tutorialSkipped: false,
    ch3Order: ['frost', 'volt', 'tide'], ch3Progress: 0, ch3CoreUnlocked: false,
    ch4ThermalAcc: 0, ch5TrialActive: false,
    autopilot: { active: false, manualDisabled: false, mode: 'combat', phase: 'IDLE' },
    commBar: null, dialogue: null,
    best: 0, newBest: false, earnedEmblems: 0,
    rng: RNG.make(1),
    player: FW.Ent.makePlayer(), inv: null, frames: [], maxFrames: CFG.MAX_FRAMES,
    enemies: [], bullets: [], ebullets: [], drops: [], mines: [], zones: [],
    worldObjs: [], hazards: [], orbitalSats: [],
    particles: [], floats: [], rings: [], chains: [],
    crystals: 0, kills: 0, bossDown: 0, bossK: 0, bossAlive: 0, reactions: 0,
    nextBossAt: CFG.BOSS_INTERVAL, bossQueue: [], rewardKills: 0, rewardPending: [], nodeRewards: [], lastRewardAt: -999,
    spawnAcc: 0, nearAcc: 0, saveAcc: 0,
    shake: 0, flash: 0,
    shop: [], refreshCount: 0,
    items: [],
    bountiesClaimed: {},
    rewardOptions: [], rewardReason: '', lastConversion: '',
    view: { w: 800, h: 600, cam: { x:0, y:0 } },
    cam: { x:0, y:0 },
    ctx: null, canvas: null, lastTs: 0, dpr: 1,
    lastRuleLog: -9,
  };
  FW.Game = G;

  /* ---------------- 存档 ---------------- */
  function readBest() {
    try { return parseInt(localStorage.getItem(CFG.BEST_KEY) || '0', 10) || 0; } catch (e) { return 0; }
  }
  function writeBest(v) { try { localStorage.setItem(CFG.BEST_KEY, String(v)); } catch (e) {} }
  G.hasSave = function () { try { return !!localStorage.getItem(CFG.SAVE_KEY); } catch (e) { return false; } };
  function clearSave() {
    if (FW.saveWriteLock && FW.saveWriteLock.active) return;
    try { localStorage.removeItem(CFG.SAVE_KEY); } catch (e) {}
  }

  /* 第 17 轮 · 进行中成绩即时落盘。
     杀后台 / 切后台时不会走到 gameOver，旧逻辑下本次分数、最高航志分都不算数。
     这里只做幂等的 max 更新（BEST_KEY 与 Meta.bestScore），不提前发放星徽、
     不累加 totalRuns，避免与 gameOver 的正式结算双计。 */
  function checkpointScore() {
    const sc = CFG.score(G.time || 0, G.kills || 0, G.bossDown || 0);
    if (sc > (G.best || 0)) { G.best = sc; writeBest(sc); }
    if (Meta && Meta.state && sc > (Meta.state.bestScore || 0)) {
      Meta.state.bestScore = sc;
      Meta.save();
    }
    return sc;
  }

  /** 只有「正在进行」的存档才自动续玩；gameOver 会 clearSave，不会留残档。 */
  function hasActiveSave() {
    let s;
    try { s = JSON.parse(localStorage.getItem(CFG.SAVE_KEY) || 'null'); } catch (e) { return false; }
    return !!s && (s.v === 1 || s.v === 2 || s.v === 3) && s.active !== false
      && !!s.inv && !!s.player && typeof s.player === 'object';
  }

  /** 生命周期钩子：hidden / pagehide / beforeunload 都做一次同步落盘。
      移动端杀后台常不给 beforeunload，但 visibilitychange(hidden) 会先到。 */
  function bindLifecycleSave() {
    const flush = () => {
      try { if (G.started && !G.over) G.save(); } catch (e) {}
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
  }

  G.save = function () {
    if (!G.started || G.over) return;
    if (FW.saveWriteLock && FW.saveWriteLock.active) return;
    const score = checkpointScore();
    const p = G.player;
    const snap = {
      v: 3, active: true, savedAt: Date.now(), score: score,
      best: G.best, runStartBest: G.runStartBest || 0,
      time: G.time, rngState: G.rng.state,
      mode: G.mode, stageId: G.stageId, stageTargetTime: G.stageTargetTime,
      stageBossSpawned: G.stageBossSpawned,
      sectorMotif: G.sectorMotif || null,
      sectorMotifTimer: G.sectorMotifTimer || 0,
      lastVerseForm: G.lastVerseForm || null,
      bilingualCritCount: G.bilingualCritCount || 0,
      elemHeat: G.elemHeat || 0,
      nodeIndex: G.nodeIndex || 0, nodeTime: G.nodeTime || 0,
      nodeKills: G.nodeKills || 0, nodeReactions: G.nodeReactions || 0,
      editCount: G.editCount || 0,
      vol2: G.vol2 ? {
        ...G.vol2,
        gatheredIds: Array.isArray(G.vol2.gatheredIds) ? G.vol2.gatheredIds.slice() : [],
        formsUsed: Array.isArray(G.vol2.formsUsed) ? G.vol2.formsUsed.slice() : [],
      } : null,
      tutorialStep: G.tutorialStep || 0, tutorialSkipped: !!G.tutorialSkipped,
      autopilot: G.autopilot ? { ...G.autopilot } : { active: false, manualDisabled: false, mode: 'combat', phase: 'IDLE' },
      maxFrames: G.maxFrames || CFG.MAX_FRAMES,
      kills: G.kills, bossDown: G.bossDown, bossK: G.bossK, reactions: G.reactions,
      nextBossAt: G.nextBossAt, bossQueue: G.bossQueue.slice(), rewardKills: G.rewardKills,
      crystals: G.crystals, refreshCount: G.refreshCount,
      spawnAcc: G.spawnAcc, nearAcc: G.nearAcc,
      bountiesClaimed: { ...G.bountiesClaimed },
      items: (G.items || []).map(it => ({ id: it.def.id, cd: it.cd })),
      player: {
        x:p.x, y:p.y, hp:p.hp, hpMax:p.hpMax, shield:p.shield, speed:p.speed,
        fireInterval:p.fireInterval, bulletDmg:p.bulletDmg, dashCd:p.dashCd,
        chargeBonus:p.chargeBonus || 0, pickupBonus:p.pickupBonus || 0,
        aimX:p.aimX, aimY:p.aimY, statLv:Object.assign({}, p.statLv),
        pct: Object.assign({}, p.pct || {}),
      },
      inv: Data.serialize(G.frames, G.inv),
      shop: G.shop.map(s => ({
        kind:s.kind, kindLabel:s.kindLabel, label:s.label, desc:s.desc, price:s.price,
        color:s.color, delta:s.delta, statKey:s.statKey, itemId:s.itemId,
        badge:s.badge, styleTag:s.styleTag, pctKey:s.pctKey, pctDelta:s.pctDelta,
        pctItems:s.pctItems, contract:s.contract,
        part:s.part, packParts:s.packParts, sold:!!s.sold,
      })),
    };
    try { localStorage.setItem(CFG.SAVE_KEY, JSON.stringify(snap)); } catch (e) {}
  };

  function computeStageMod(mode, stageId) {
    if (mode !== 'campaign' || !stageId) return null;
    const st = CFG.stageDef(stageId);
    if (!st) return null;
    return {
      spawnMul: st.spawnMul || 1,
      bossHpMul: st.bossHpMul || 1,
      reactMul: stageId === 'stage_2' ? 1.25 : 1,
      frostVoltBoost: stageId === 'stage_3',
      enemySpdMul: stageId === 'stage_3' ? 1.10 : 1,
      enemyHpMul: stageId === 'stage_4' ? 1.18 : 1,
      dashCdr: stageId === 'stage_4' ? 0.20 : 0,
      adaptiveMembrane: stageId === 'stage_6',
      bossInterval: stageId === 'stage_5' ? 55 : Math.max(45, Math.round(st.duration * 0.72)),
      isVol2: (st.vol || 1) === 2,
      sectorMotif: st.sectorMotif || null,
      slowHeatMul: st.slowHeatMul || 1,
      calmAggroMul: st.calmAggroMul || 1,
    };
  }

  G.resumeSave = function () {
    let s;
    try { s = JSON.parse(localStorage.getItem(CFG.SAVE_KEY) || 'null'); } catch (e) { s = null; }
    if (!s || (s.v !== 1 && s.v !== 2 && s.v !== 3)) { G.newGame({ mode: 'campaign', stageId: 'stage_1' }); return; }
    resetLists();
    G.rng = RNG.make(1); G.rng.state = s.rngState || 1;
    G.time = s.time || 0;
    G.mode = s.mode || 'endless';
    G.stageId = s.stageId || null;
    G.stageTargetTime = s.stageTargetTime || 0;
    G.stageBossSpawned = !!s.stageBossSpawned;
    G.stageMod = computeStageMod(G.mode, G.stageId);
    const stDef = G.stageId && CFG.stageDef ? CFG.stageDef(G.stageId) : null;
    G.sectorMotif = G.mode === 'endless'
      ? (s.sectorMotif || (CFG.VOL2_MOTIFS && CFG.VOL2_MOTIFS[0]?.id) || null)
      : ((stDef && stDef.sectorMotif) || s.sectorMotif || null);
    G.sectorMotifTimer = s.sectorMotifTimer || 0;
    G.elemHeat = s.elemHeat || 0;
    G.lastVerseForm = s.lastVerseForm || null;
    G.bilingualCritCount = s.bilingualCritCount || 0;
    G.vol2 = s.vol2 ? {
      ...s.vol2,
      gatheredIds: Array.isArray(s.vol2.gatheredIds) ? s.vol2.gatheredIds.slice() : [],
      formsUsed: Array.isArray(s.vol2.formsUsed) ? s.vol2.formsUsed.slice() : [],
    } : null;
    G.nodeIndex = s.nodeIndex || 0;
    G.nodeTime = s.nodeTime || 0;
    G.nodeKills = s.nodeKills || 0;
    G.nodeReactions = s.nodeReactions || 0;
    G.editCount = s.editCount || 0;
    G.tutorialStep = s.tutorialStep || 0;
    G.tutorialSkipped = !!s.tutorialSkipped;
    G.autopilot = s.autopilot ? { ...s.autopilot } : { active: false, manualDisabled: false, mode: 'combat', phase: 'IDLE' };
    G.kills = s.kills || 0; G.bossDown = s.bossDown || 0; G.bossK = s.bossK || 0;
    G.reactions = s.reactions || 0;
    G.nextBossAt = s.nextBossAt || CFG.BOSS_INTERVAL;
    G.bossQueue = (s.bossQueue || []).slice(); G.rewardKills = s.rewardKills || 0;
    G.crystals = s.crystals || 0; G.refreshCount = s.refreshCount || 0;
    G.spawnAcc = s.spawnAcc || 0; G.nearAcc = s.nearAcc || 0;
    G.bountiesClaimed = s.bountiesClaimed || {};
    const d = Data.deserialize(s.inv);
    G.inv = d.inv; G.frames = d.frames;
    G.maxFrames = Math.max(CFG.MAX_FRAMES, s.maxFrames || G.frames.length || CFG.MAX_FRAMES);
    G.player = Ent.makePlayer();
    const savedPlayer = s.player || {};
    Object.assign(G.player, savedPlayer);
    G.player.statLv = Object.assign({ hp:0, speed:0, dmg:0, rate:0, charge:0, pickup:0 }, savedPlayer.statLv || {});
    G.player.pct = Object.assign(Ent.makePlayer().pct, savedPlayer.pct || {});
    G.player.chargeBonus = savedPlayer.chargeBonus || 0;
    G.player.pickupBonus = savedPlayer.pickupBonus || 0;
    G.items = (s.items || []).map(it => {
      const def = CFG.itemDef(it.id);
      return def ? { def, cd: it.cd || 0 } : null;
    }).filter(Boolean);
    if (!G.items.length) seedStarterItems();
    G.shop = (s.shop || []).filter(x => !x.sold);
    if (!G.shop.length) buildShop();
    G.bossAlive = 0; G.rewardPending.length = 0;
    G.lastConversion = ''; G.over = false; G.victory = false; G.newBest = false; G.earnedEmblems = 0;
    G.runStartBest = Math.max(0, s.runStartBest || 0);
    G.started = true; G.modal = null; G.paused = false;
    G.saveAcc = 0;
    G.cam.x = G.player.x; G.cam.y = G.player.y;
    if (G.mode === 'campaign' && G.stageId) {
      G.startNode(G.nodeIndex || 0, true);
    } else {
      G.curNode = null;
    }
    UI.reset(); UI.renderOverlay(G); UI.hud(G, true);
    UI.pushLog('已自动续玩 · 时间 ' + UI.fmt(G.time) + '，航段状态原样恢复', 'ok');
    Audio.unlock();
    G.save();
  };

  function resetLists() {
    for (const k of ['enemies','bullets','ebullets','drops','mines','zones','worldObjs','hazards','orbitalSats','particles','floats','rings','chains'])
      G[k] = [];
    G.shake = 0; G.flash = 0; G.saveAcc = 0;
  }

  function seedStarterItems() {
    G.items = [];
    const cap = Meta ? Meta.itemSlotCap() : 1;
    for (let i = 0; i < cap; i++) {
      const def = CFG.ITEMS[i % CFG.ITEMS.length];
      G.items.push({ def, cd: 0 });
    }
  }

  /* ---------------- B+ 节点启动与切换 ---------------- */
  G.startNode = function (idx, isResume) {
    const st = G.stageId ? CFG.stageDef(G.stageId) : null;
    if (!st || !Array.isArray(st.nodes) || !st.nodes.length) {
      G.curNode = null;
      return;
    }
    const safeIdx = Math.max(0, Math.min(st.nodes.length - 1, idx | 0));
    G.nodeIndex = safeIdx;
    const node = st.nodes[safeIdx];
    G.curNode = node;
    if (!isResume) {
      G.nodeTime = 0;
      G.nodeKills = 0;
      G.nodeReactions = 0;
    }
    G.worldObjs = [];
    G.hazards = [];
    G.enemies = [];
    G.ebullets = [];
    G.bossAlive = 0;
    G.ch3Progress = 0;
    G.ch3CoreUnlocked = false;
    G.ch4ThermalAcc = 1.8;
    G.ch5TrialActive = false;

    const p = G.player;
    if (!isResume && safeIdx > 0) {
      p.hp = Math.min(p.hpMax, p.hp + 12);
      Ent.grantShield(G, 15);
    }

    if (node.comm) {
      G.commBar = { text: node.comm, tone: 'info', timer: 8.5 };
    }

    const bx = p.x, by = p.y;
    switch (node.type) {
      case 'tutorial': {
        if (!isResume) {
          G.tutorialStep = 1;
          G.tutorialSkipped = false;
        }
        break;
      }
      case 'beacon_ch2': {
        G.ch2DepartureReady = false;
        G.worldObjs.push({
          kind: 'beacon_ch2',
          x: bx + 200,
          y: by - 45,
          r: 26,
          label: 'Sputnik-15 中继台',
          elem: 'volt',
          color: '#7FE3F5',
          charge: 0,
          elemsHit: [],
          done: false,
        });
        // 第 2 章 2-2 慢旅三段小景：3 枚非阻塞暗语浮标（停留扫描显影 linger cue）
        const buoys = [
          {
            id: 's2_buoy_1', dx: -175, dy: -115, label: '双极探针残骸',
            latin: 'SPUTNIK-15 // LOG 01',
            text: '这是一座旧联邦时期的 Sputnik-15 双极探针，虽然供电翼板已经停摆，主天线依然维持着低功率扫描。',
          },
          {
            id: 's2_buoy_2', dx: -155, dy: 145, label: '残留广播信标',
            latin: 'FREQ // NOLI SILERE',
            text: '从残留的广播频段里还能听见那条老旧指令：“Noli silere.”，说明这座阵列直到现在也没有彻底停机。',
          },
          {
            id: 's2_buoy_3', dx: 120, dy: 175, label: '校准残碑',
            latin: 'FREQ // SILENTIUM · 02',
            text: '探针内壁刻着半段校准标识「FREQ // SILENTIUM · 02」，只是后半句的字迹早就被空间噪点抹平了。',
          },
        ];
        for (const b of buoys) {
          G.worldObjs.push({
            kind: 'linger_buoy',
            id: b.id,
            x: bx + b.dx,
            y: by + b.dy,
            r: 22,
            label: b.label,
            latin: b.latin,
            text: b.text,
            color: '#7FE3F5',
            scan: 0,
            done: false,
          });
        }
        break;
      }
      case 'pillars_ch3': {
        G.worldObjs.push(
          { kind: 'pillar', x: bx - 240, y: by - 110, r: 28, elem: 'frost', label: '寒霜圣柱', calibrated: false, towerCd: 0 },
          { kind: 'crystal_cluster', x: bx - 325, y: by - 150, r: 16, elem: 'frost', cd: 0 },
          { kind: 'pillar', x: bx + 240, y: by - 110, r: 28, elem: 'volt', label: '紫电圣柱', calibrated: false, towerCd: 0 },
          { kind: 'crystal_cluster', x: bx + 325, y: by - 150, r: 16, elem: 'volt', cd: 0 },
          { kind: 'pillar', x: bx, y: by + 220, r: 28, elem: 'tide', label: '沧汐圣柱', calibrated: false, towerCd: 0 },
          { kind: 'crystal_cluster', x: bx, y: by + 295, r: 16, elem: 'tide', cd: 0 },
          { kind: 'core_pillar', x: bx, y: by - 15, r: 30, label: '冻湖晶核柱', elem: 'frost', color: '#9CE8FF', hp: 100, hpMax: 100, unlocked: false, done: false }
        );
        break;
      }
      case 'towers_ch3': {
        G.worldObjs.push(
          { kind: 'pillar', x: bx - 240, y: by - 110, r: 28, elem: 'frost', label: '寒霜律柱', calibrated: true, towerCd: 0 },
          { kind: 'pillar', x: bx + 240, y: by - 110, r: 28, elem: 'volt', label: '紫电律柱', calibrated: true, towerCd: 0 },
          { kind: 'pillar', x: bx, y: by + 220, r: 28, elem: 'tide', label: '沧汐律柱', calibrated: true, towerCd: 0 }
        );
        break;
      }
      case 'blackbox_ch4': {
        G.worldObjs.push({
          kind: 'wreck_ch4',
          x: bx + 190,
          y: by - 30,
          r: 32,
          label: '「烛龙七号」残骸',
          elem: 'ember',
          color: '#FF9A62',
          hp: 150,
          hpMax: 150,
          done: false,
          dialogueShown: false,
        });
        break;
      }
      case 'trial_ch5': {
        G.ch5TrialActive = true;
        G.worldObjs.push({
          kind: 'trial_shrine_ch5',
          x: bx + 185,
          y: by - 25,
          r: 28,
          label: '遗诏殿试炼石碑',
          elem: 'astral',
          color: '#FFD678',
          done: false,
          dialogueShown: false,
        });
        break;
      }
      case 'duallock_ch6': {
        const primary = (G.frames[0] && G.frames[0].cache && G.frames[0].cache.primaryElement && G.frames[0].cache.primaryElement.id) || 'frost';
        const pool = ['frost', 'ember', 'volt', 'tide', 'astral'].filter(x => x !== primary);
        const reqA = pool[0] || 'ember';
        const reqB = pool[1] || 'tide';
        const nameA = (CFG.element(reqA) && CFG.element(reqA).label) || reqA;
        const nameB = (CFG.element(reqB) && CFG.element(reqB).label) || reqB;
        const priName = (CFG.element(primary) && CFG.element(primary).label) || primary;
        G.worldObjs.push(
          { kind: 'duallock', x: bx - 170, y: by - 35, r: 28, label: `左锁柱·需${nameA}`, reqElem: reqA, elem: reqA, hp: 95, hpMax: 95, done: false },
          { kind: 'duallock', x: bx + 170, y: by - 35, r: 28, label: `右锁柱·需${nameB}`, reqElem: reqB, elem: reqB, hp: 95, hpMax: 95, done: false }
        );
        G.commBar = {
          text: `双锁柱已反锁你常用的「${priName}」，按 E 切入「${nameA} / ${nameB}」或混装太曜即可击破！`,
          tone: 'warn',
          timer: 10,
        };
        break;
      }
      case 'boss': {
        Ent.spawnBoss(G, st.order, {
          name: node.bossName || st.bossTitle,
          hp: Math.round((node.bossHp || 500) * ((G.stageMod && G.stageMod.bossHpMul) || 1)),
          adaptEnabled: G.stageId === 'stage_6',
        });
        break;
      }
      case 'epilogue_ch6': {
        G.epilogueProg = 0;
        G.epilogueLandHold = 0;
        G.worldObjs.push({
          kind: 'landing_reef',
          x: bx + 240,
          y: by - 40,
          r: 42,
          label: '零号出港礁',
          elem: 'astral',
          color: '#FFD678',
          done: false,
        });
        G.autopilot = { active: true, manualDisabled: false, mode: 'epilogue', phase: 'APPROACH' };
        G.commBar = { text: '自动巡航已接管姿态调整，正在向零号出港礁缓慢制动靠近。', tone: 'ok', timer: 12 };
        UI.toast('自动巡航已接管 · 正在靠近零号出港礁', 'ok');
        break;
      }
      case 'explore': {
        const goal = node.exploreGoal || 3;
        const kind = node.exploreKind || 'gather';
        if (!isResume || !G.vol2 || G.vol2.nodeId !== node.id) {
          G.vol2 = {
            nodeId: node.id,
            exploreKind: kind,
            prog: 0,
            goal,
            gatheredIds: [],
            formsUsed: [],
            harmonyCd: 0,
            sealsBroken: 0,
            departureReady: false,
          };
        }
        if (kind === 'gather') {
          const gathered = G.vol2.gatheredIds || [];
          const count = goal;
          const labels = ['一', '二', '三', '四'];
          for (let i = 0; i < count; i++) {
            const ang = -Math.PI * 0.65 + (i / count) * Math.PI * 2;
            const id = 'beacon_' + (i + 1);
            const done = gathered.includes(id);
            G.worldObjs.push({
              kind: 'explore_beacon',
              id,
              x: bx + Math.cos(ang) * 215,
              y: by + Math.sin(ang) * 215,
              r: 24,
              label: (st.sectorMotif === 'bilingual_beacon' ? '双语灯塔·' : '断简浮标·') + (labels[i] || (i + 1)),
              elem: i % 2 === 0 ? 'astral' : 'frost',
              color: i % 2 === 0 ? '#FFE07D' : '#7FE3F5',
              scan: done ? 100 : 0,
              done,
            });
          }
        } else if (kind === 'verse_craft' || kind === 'harmony') {
          G.worldObjs.push({
            kind: 'explore_shrine',
            x: bx + 190,
            y: by - 45,
            r: 26,
            label: kind === 'harmony' ? '慢茶候火碑' : '古韵浑仪柱',
            elem: kind === 'harmony' ? 'tide' : 'astral',
            color: kind === 'harmony' ? '#66DFB8' : '#FFD678',
            done: !!(G.vol2 && G.vol2.departureReady),
          });
        } else if (kind === 'duel_poise') {
          if (G.vol2.departureReady) {
            G.vol2.sealsBroken = goal;
            G.vol2.prog = goal;
          } else {
            const ratio = Math.max(0.28, 1 - (G.vol2.sealsBroken || 0) / Math.max(1, goal));
            const boss = Ent.spawnBoss(G, st.order, {
              name: node.bossName || st.bossTitle,
              hp: Math.round((node.bossHp || 480) * ((G.stageMod && G.stageMod.bossHpMul) || 1)),
              isPoiseDuel: true,
              poiseSeals: goal,
            });
            if (boss && isResume && ratio < 1) {
              boss.hp = Math.round(boss.hpMax * ratio);
              boss.poiseSealsLeft = Math.max(1, goal - (G.vol2.sealsBroken || 0));
            }
          }
        }
        if (G.vol2 && G.vol2.departureReady) {
          G.worldObjs.push({
            kind: 'departure_buoy',
            x: bx + 175,
            y: by - 30,
            r: 32,
            label: '停泊启航浮标',
            elem: 'astral',
            color: '#FFD678',
            done: false,
          });
        }
        if (!isResume && G.stageId === 'stage_7' && safeIdx === 0) {
          G.dialogue = {
            speaker: '舰载中枢 × 航志随笔',
            title: '第二星卷《悬臂之外》启程闲谈',
            lines: [
              '【舰载中枢】：“推进器已经转入怠速，周围的无线电也清静下来，听音室已经切进了外环的慢行频段。”',
              '【主角】：“警告灯熄掉以后，驾驶舱里静得能听见冷却管在背后一声接一声地响。不远处的碎石边斜挂着一座旧信标，外壳上还留着几行没刻完的字迹。”',
              '【舰载中枢】：“你要是想靠过去看看，舵机可以先交给我代管，或者趁现在把界面的色板调得更柔和一些。”',
            ],
            choices: [
              { label: '开启代舵观景', enableAutopilot: true },
              { label: '亲自掌舵漫步', enableAutopilot: false },
            ],
          };
          G.openModal('dialogue');
        }
        break;
      }
      default: break;
    }

    if (node.refractCrystals && node.refractCrystals > 0) {
      const nRC = Math.min(4, node.refractCrystals | 0);
      for (let i = 0; i < nRC; i++) {
        const ang = (i / nRC) * Math.PI * 2 + 0.55;
        G.worldObjs.push({
          kind: 'refract_crystal',
          id: `rc_${node.id}_${i}`,
          x: bx + Math.cos(ang) * 235,
          y: by + Math.sin(ang) * 165,
          r: 18,
          elem: i % 2 === 0 ? 'frost' : 'volt',
          color: i % 2 === 0 ? '#7FE3F5' : '#C9A7FF',
          label: '折射晶簇',
          cd: 0,
          done: false,
        });
      }
    }

    if (Array.isArray(node.rumorBeacons) && node.rumorBeacons.length) {
      const unlocked = (Meta && Meta.state && Meta.state.pioneerClues) || {};
      node.rumorBeacons.forEach((rb, idx) => {
        if (unlocked[rb.id]) return;
        const ang = Math.PI * 0.72 + idx * 1.15;
        G.worldObjs.push({
          kind: 'rumor_beacon',
          id: rb.id,
          x: bx + Math.cos(ang) * 320,
          y: by + Math.sin(ang) * 240,
          r: 22,
          label: rb.label || '偏航传闻浮标',
          clue: rb.clue || '',
          elem: 'astral',
          color: '#FFD678',
          scan: 0,
          done: false,
        });
      });
    }

    if (!isResume) {
      const gateMap = {
        '1-1': 'il_gate_s1_start',
        '1-3': 'il_gate_s1_mid',
        '2-2': 'il_gate_s2_beacon',
        '2-4': 'il_gate_s2_boss',
        '7-1': 'il_river_1',
        '10-1': 'il_river_2',
        '11-1': 'il_river_3',
      };
      const targetIl = gateMap[node.id];
      if (targetIl && UI && UI.pushInterlude) {
        UI.pushInterlude('chapter_gate', { interludeId: targetIl, sub: node.label });
      } else if ((safeIdx === 0 || node.type === 'boss' || node.type === 'duallock_ch6' || node.type === 'epilogue_ch6') && UI && UI.pushInterlude) {
        UI.pushInterlude('chapter_gate', { sub: node.label });
      }
      if (node.id === '7-1' && Array.isArray(CFG.STAR_RIVER_POEMS)) {
        const sr7 = CFG.STAR_RIVER_POEMS.find(x => x.id === 'sr_7');
        if (sr7) UI.pushLog(`《${sr7.title}》：${sr7.verse}`, 'rule');
      } else if (node.id === '10-1' && Array.isArray(CFG.STAR_RIVER_POEMS)) {
        const sr10 = CFG.STAR_RIVER_POEMS.find(x => x.id === 'sr_10');
        if (sr10) UI.pushLog(`《${sr10.title}》：${sr10.verse}`, 'rule');
      }
    }
    UI.pushLog(`进入航段 ${node.label}`, 'ok');
    UI.hud(G, true);
  };

  G.completeNode = function () {
    if (G.over || !G.started || G.mode !== 'campaign') return;
    const st = G.stageId ? CFG.stageDef(G.stageId) : null;
    if (!st || !Array.isArray(st.nodes)) {
      G.gameOver(true);
      return;
    }
    if (G.nodeIndex + 1 < st.nodes.length) {
      const prevLabel = G.curNode ? G.curNode.label : '';
      const nextIdx = G.nodeIndex + 1;
      const nextNode = st.nodes[nextIdx];
      G.crystals += 12;
      G.player.hp = Math.min(G.player.hpMax, G.player.hp + 15);
      Ent.grantShield(G, 15);
      buildShop();
      G.nodeIndex = nextIdx;
      const verseMap = {
        '1-1': '旧港寂无声，残星落荒墟。初试断句锋，一苇启新航。',
        '1-3': '石碑残响渐起，星沉万籁绝。半句悬空待补，余波照幽明。',
        '2-2': '双极信标重连，静滞薄冰裂。孤舟横野渡，紫电破沉钟。',
        '2-4': '沉钟裂响彻星廊，旧语回声散。千顷冻湖在望，长程自此重明。',
      };
      const bridgeMap = {
        '1-1': '前方的碎砾慢慢退到两侧，航道里的干扰信号也逐渐清晰起来。',
        '1-3': '碎岩带边缘那座沉睡的信标在航尾闪了一下，更深处的守望者正在回应这道频段。',
        '2-1': '前阵的脉冲干扰慢慢散开之后，前面那片碎砾阴影里露出了信号源所在的中继台。',
        '2-2': '三股不同频率的波纹在中继台上稳稳合拢，前方的航标也随之亮了起来。',
        '2-4': '沉默阵列散开之后，前方那片液氦星湖的轮廓渐渐出现在航图中央。',
      };
      const prevId = G.curNode ? G.curNode.id : '';
      const transVerse = verseMap[prevId] || st.verse || (Array.isArray(CFG.STAR_RIVER_POEMS) && CFG.STAR_RIVER_POEMS[(nextIdx + st.order) % CFG.STAR_RIVER_POEMS.length]?.verse) || '';
      G.nodeTransition = {
        chapterTitle: st.title,
        prevLabel,
        nextLabel: nextNode.label,
        nextObjective: nextNode.objective,
        bridgeProse: bridgeMap[prevId] || '这一段航程已经稳稳收束，前方新的信标正在等船靠近。',
        bonusCrystals: 12,
        healAmt: 15,
        progress: `${nextIdx}/${st.nodes.length}`,
        verse: transVerse,
      };
      Audio.play('reward');
      G.openModal('node_clear');
      G.save();
    } else {
      G.gameOver(true);
    }
  };

  G.nextNode = function () {
    if (!G.started || G.over) return;
    G.nodeTransition = null;
    G.modal = null;
    G.paused = false;
    G.startNode(G.nodeIndex, false);
    UI.renderOverlay(G);
    UI.hud(G, true);
    G.save();
  };

  G.skipTutorial = function () {
    if (!G.started || G.over) return;
    G.tutorialSkipped = true;
    G.tutorialStep = 6;
    if (G.curNode && G.curNode.type === 'tutorial') {
      UI.toast('已跳过新手教学，继续启航下一航段', 'ok');
      G.completeNode();
    } else {
      UI.hud(G, true);
    }
  };

  G.onTutorialEvent = function (evName) {
    if (!G.started || G.over || G.tutorialSkipped || !G.curNode || G.curNode.type !== 'tutorial') return;
    const order = ['move_dash', 'frame0_fire', 'assemble', 'superconduct', 'use_item'];
    const curTarget = order[G.tutorialStep - 1];
    if (!curTarget) return;
    if (evName === curTarget) {
      G.tutorialStep++;
      Audio.play('pickup');
      if (G.tutorialStep > order.length) {
        UI.toast('五步航行教学圆满完成！', 'ok');
        G.completeNode();
      } else {
        UI.hud(G, true);
      }
    }
  };

  G.onReactionEvent = function (rx, enemy) {
    if (!G.started || G.over) return;
    if (rx && (rx.id === 'superconduct' || rx.id === 'frosttide' || rx.id === 'thermalshock')) {
      G.onTutorialEvent('superconduct');
    }
    if (G.curNode && G.curNode.type === 'pillars_ch3' && G.ch3CoreUnlocked) {
      const core = G.worldObjs.find(o => o.kind === 'core_pillar' && !o.done);
      if (core && enemy && (enemy.x - core.x) ** 2 + (enemy.y - core.y) ** 2 < 240 * 240) {
        Ent.hitWorldObj(G, core, (rx.pair && rx.pair[0]) || 'volt', 60);
      }
    }
    if (G.curNode && G.curNode.type === 'trial_ch5') {
      if ((G.nodeReactions || 0) >= 6) {
        const shrine = G.worldObjs.find(o => o.kind === 'trial_shrine_ch5');
        if (shrine && !shrine.done) {
          shrine.done = true;
          UI.toast('「出港星钥」锻成！典律试炼圆满通过！', 'ok');
          G.completeNode();
        }
      } else {
        G.commBar = { text: `遗诏殿五行试炼：已激发 ${G.nodeReactions} / 6 次跨元素反应`, tone: 'info', timer: 5 };
      }
    }
    if (G.onVol2Harmony && rx) G.onVol2Harmony('react', rx.id);
  };

  G.onWorldObjEvent = function (type, obj, extra) {
    if (!G.started || G.over) return;
    if (type === 'beacon_ch2') {
      G.ch2DepartureReady = true;
      UI.toast('中继台三频校准完成，停泊启航浮标已点亮', 'ok');
      UI.pushLog('Sputnik-15 中继台已完成三元素校频，可随时靠泊浮标启航。', 'ok');
      const hasBuoy = (G.worldObjs || []).some(o => o.kind === 'departure_buoy');
      if (!hasBuoy) {
        G.worldObjs.push({
          kind: 'departure_buoy',
          x: (obj ? obj.x : G.player.x) + 120,
          y: (obj ? obj.y : G.player.y) - 25,
          r: 32,
          label: '停泊启航浮标',
          elem: 'astral',
          color: '#FFD678',
          done: false,
        });
      }
      G.commBar = { text: '中继台已经稳稳接通，不必急着走，想启航时靠向旁边的金色浮标就行。', tone: 'ok', timer: 10 };
      G.save();
    } else if (type === 'linger_buoy_scanned' && obj) {
      UI.pushLog(`${obj.label}：${obj.text}`, 'rule');
      if (FW.Cinematic && FW.Cinematic.publish) {
        FW.Cinematic.publish({
          kind: 'linger',
          latin: obj.latin || 'SILENTIUM',
          verse: obj.text,
          sub: '慢旅停留 · 连点两次可跳过',
          duration: 4200,
        });
      }
    } else if (type === 'pillar_hit') {
      const want = G.ch3Order[G.ch3Progress];
      if (!extra) {
        Ent.floatText(G, obj.x, obj.y - 32, '靠近晶簇或使用对应元素击打', '#8FD3E8');
        return;
      }
      if (obj.elem === want && (extra === want || (G.player.infusedElem === want))) {
        obj.calibrated = true;
        G.ch3Progress++;
        Audio.play('reward');
        UI.toast(`校准圣柱 (${G.ch3Progress}/3)：${obj.label} ✓`, 'ok');
        if (G.ch3Progress >= 3) {
          G.ch3CoreUnlocked = true;
          const core = G.worldObjs.find(o => o.kind === 'core_pillar');
          if (core) core.unlocked = true;
          G.commBar = { text: '三柱已按「霜→雷→汐」校准！请以「超导碎甲」或元素击破中央冻湖晶核柱！', tone: 'ok', timer: 10 };
          UI.toast('三柱齐鸣！立即击破中央晶核柱！', 'ok');
        }
      } else if (obj.elem !== want && !obj.calibrated) {
        // Zero-penalty reset
        G.ch3Progress = 0;
        for (const pObj of G.worldObjs) {
          if (pObj.kind === 'pillar') pObj.calibrated = false;
        }
        const wantName = (CFG.element(want) && CFG.element(want).label) || want;
        UI.toast(`顺序偏移（需先点亮「${wantName}」），圣柱零惩罚重置为「霜→雷→汐」`);
      }
    } else if (type === 'core_pillar_broken') {
      UI.toast('冻湖晶核冰壳碎裂！圣柱群并入我方护航阵列！', 'ok');
      G.completeNode();
    } else if (type === 'wreck_ch4_approach') {
      G.dialogue = {
        speaker: '「烛龙七号」黑匣残响',
        title: '第 17 次轨道大迁徙 · 殿后遗录',
        lines: [
          '“主力舰群已经顺利折跃过门了，为了挡住后面追上来的自律巨像，我们把炉芯烧空焊死了外闸。如果后面还有船飞到这里，就用火或者高能光束融开这层冻壳吧，钥匙的坐标就锁在里面。”',
        ],
        choices: [{ label: '继续融封（余烬 / 太曜破甲倍效）' }],
      };
      G.openModal('dialogue');
    } else if (type === 'wreck_melted') {
      UI.toast('黑匣寒封已融解 · Cineres facti sunt pharus.', 'ok');
      G.completeNode();
    } else if (type === 'trial_shrine_ch5_approach') {
      G.dialogue = {
        speaker: '遗诏殿典律官',
        title: '重铸「出港星钥」核验',
        lines: [
          '“前路核验已经通过，接下来请在殿前完成 6 次不同元素的共鸣激发，检验合格之后，星钥就会自动解锁。”',
        ],
        choices: [{ label: '开始五行共鸣核验（当前 ' + (G.nodeReactions || 0) + '/6 次）' }],
      };
      G.openModal('dialogue');
    } else if (type === 'duallock_broken') {
      const remain = G.worldObjs.filter(o => o.kind === 'duallock' && !o.done).length;
      if (remain === 0) {
        UI.toast('动态双锁柱全数瓦解！外缘星门闸道已清！', 'ok');
        G.completeNode();
      } else {
        UI.toast('左侧锁柱已破，再击破余下锁柱！', 'ok');
      }
    } else if (type === 'landing_reached') {
      // 不再抢跑结算：把结尾推进平稳拉入 BRAKING，等星球铺满并停泊完成再落铭
      G.epilogueProg = Math.max(G.epilogueProg || 0, 0.72);
      if (G.autopilot && G.autopilot.mode === 'epilogue' && G.autopilot.phase === 'APPROACH') {
        G.autopilot.phase = 'BRAKING';
      }
      G.commBar = { text: '姿态已进入最终制动阶段，准备在零号出港礁停泊。', tone: 'ok', timer: 6 };
    } else if (type === 'explore_beacon_scanned') {
      if (G.vol2 && obj && obj.id && !G.vol2.gatheredIds.includes(obj.id)) {
        G.vol2.gatheredIds.push(obj.id);
        G.vol2.prog = Math.min(G.vol2.goal, G.vol2.gatheredIds.length);
        G.player.hp = Math.min(G.player.hpMax, G.player.hp + 6);
        Ent.grantShield(G, 6);
        Ent.floatText(G, obj.x, obj.y - 34, `拾遗校频 ${G.vol2.prog}/${G.vol2.goal}`, '#FFE07D');
        UI.pushLog(`扫描「${obj.label}」完毕 (${G.vol2.prog}/${G.vol2.goal})`, 'ok');
        G.save();
        if (G.vol2.prog >= G.vol2.goal) unlockVol2Departure();
        else UI.hud(G, true);
      }
    } else if (type === 'departure_buoy_reached') {
      UI.toast('驶入停泊浮标 · 启航下一折', 'ok');
      G.completeNode();
    } else if (type === 'rumor_beacon_scanned' && obj) {
      if (Meta && Meta.unlockClue) {
        const added = Meta.unlockClue(obj.id, {
          freq: 'RUMOR // ' + String(obj.id || '').toUpperCase(),
          verse: obj.label,
          note: obj.clue,
        });
        if (added) {
          UI.toast(`拾遗传闻 · ${obj.label}`, 'ok');
          UI.pushLog(`【偏航拾遗】${obj.label}：${obj.clue}`, 'ok');
          Ent.floatText(G, obj.x, obj.y - 34, '传闻已归档！', '#FFD678');
          G.save();
        }
      }
    }
  };

  function unlockVol2Departure() {
    if (!G.vol2 || G.vol2.departureReady) return;
    G.vol2.departureReady = true;
    const p = G.player;
    const hasBuoy = (G.worldObjs || []).some(o => o.kind === 'departure_buoy');
    if (!hasBuoy) {
      G.worldObjs.push({
        kind: 'departure_buoy',
        x: p.x + 175,
        y: p.y - 30,
        r: 32,
        label: '停泊启航浮标',
        elem: 'astral',
        color: '#FFD678',
        done: false,
      });
    }
    Audio.play('reward');
    G.commBar = { text: '本折探索圆满！停泊浮标已亮起——可尽兴听曲赏景，随时驶入浮标或点右上按钮启航。', tone: 'ok', timer: 12 };
    UI.toast('停泊浮标已点亮 · 随时启航', 'ok');
    G.save();
    UI.hud(G, true);
  }

  G.onVol2FormExec = function (formId, cache, switchedForm) {
    if (!G.started || G.over || !G.curNode) return;
    if (G.curNode.formChallenge && G.curNode.formChallenge.formId === formId && Meta && Meta.unlockClue) {
      const fc = G.curNode.formChallenge;
      if (Meta.unlockClue(fc.clueId, {
        freq: 'FORM // ' + String(formId).toUpperCase(),
        verse: fc.title || formId,
        note: fc.note || '',
      })) {
        UI.toast(`体式考据解锁 · ${fc.title || formId}`, 'ok');
        UI.pushLog(`【体式试炼】${fc.title}：${fc.note}`, 'ok');
        Ent.floatText(G, G.player.x, G.player.y - 46, '体式考据已收录！', '#FFE07D');
        G.save();
      }
    }
    if (G.curNode.type !== 'explore' || G.curNode.exploreKind !== 'verse_craft' || !G.vol2 || G.vol2.departureReady) return;
    if (!Array.isArray(G.vol2.formsUsed)) G.vol2.formsUsed = [];
    const before = G.vol2.prog || 0;
    if (!G.vol2.formsUsed.includes(formId)) {
      G.vol2.formsUsed.push(formId);
      G.vol2.prog = Math.min(G.vol2.goal, before + 1);
    } else if (switchedForm || (cache && (cache.readMode === 'mosaic' || cache.readMode === 'bi'))) {
      G.vol2.prog = Math.min(G.vol2.goal, before + 1);
    }
    if (G.vol2.prog > before) {
      Ent.floatText(G, G.player.x, G.player.y - 32, `体式和鸣 ${G.vol2.prog}/${G.vol2.goal}`, '#FFD678');
      if (G.vol2.prog >= G.vol2.goal) unlockVol2Departure();
      else UI.hud(G, true);
    }
  };

  G.onVol2Harmony = function () {
    if (!G.started || G.over || !G.curNode || G.curNode.type !== 'explore' || G.curNode.exploreKind !== 'harmony' || !G.vol2 || G.vol2.departureReady) return;
    if ((G.vol2.harmonyCd || 0) > 0) return;
    G.vol2.harmonyCd = 1.4;
    G.vol2.prog = Math.min(G.vol2.goal, (G.vol2.prog || 0) + 1);
    Ent.floatText(G, G.player.x, G.player.y - 32, `火候谐和 ${G.vol2.prog}/${G.vol2.goal}`, '#66DFB8');
    if (G.vol2.prog >= G.vol2.goal) unlockVol2Departure();
    else UI.hud(G, true);
  };

  G.dismissDialogue = function (choiceIdx) {
    const ch = G.dialogue && Array.isArray(G.dialogue.choices) ? G.dialogue.choices[choiceIdx | 0] : null;
    if (ch && ch.enableAutopilot) {
      G.autopilot = { active: true, manualDisabled: false, mode: 'combat', phase: 'CRUISE' };
      G.commBar = { text: '---- AUTOPILOT ENGAGED ---- 已交由 A16 代舵慢巡，请尽情调色赏景', tone: 'ok', timer: 6 };
      UI.toast('AUTOPILOT 代舵观景已开启', 'ok');
    }
    G.dialogue = null;
    if (G.modal === 'dialogue') G.closeModal();
  };

  G.onBossDefeated = function (e) {
    if (G.mode === 'campaign' && G.curNode) {
      if (G.curNode.type === 'boss') {
        G.completeNode();
      } else if (G.curNode.type === 'explore' && G.curNode.exploreKind === 'duel_poise' && G.vol2) {
        G.vol2.sealsBroken = G.vol2.goal;
        G.vol2.prog = G.vol2.goal;
        unlockVol2Departure();
      }
    }
    void e;
  };

  /* ---------------- Android 16 Autopilot 接管逻辑 ---------------- */
  G.checkAutopilotFromFrames = function () {
    const ready = G.frames.some(f => f.cache && f.cache.autopilotReady);
    if (ready && !G.autopilot.active && !G.autopilot.manualDisabled) {
      G.autopilot = { active: true, manualDisabled: false, mode: 'combat', phase: 'CRUISE' };
      G.commBar = { text: '---- AUTOPILOT ENGAGED ----（触碰方向键或摇杆即刻交还手操）', tone: 'ok', timer: 5 };
      UI.toast('星轨诗律共振 · AUTOPILOT ENGAGED', 'ok');
    }
  };

  G.toggleAutopilot = function () {
    if (!G.started || G.over) return false;
    if (G.curNode && G.curNode.type === 'epilogue_ch6') {
      G.autopilot.active = !G.autopilot.active;
      G.autopilot.manualDisabled = !G.autopilot.active;
      UI.hud(G, true);
      return true;
    }
    const comboReady = G.frames.some(f => f.cache && f.cache.autopilotReady);
    const metaUnlocked = !!(Meta && Meta.state && Meta.state.autopilotUnlocked);
    if (!G.autopilot.active && !comboReady && !metaUnlocked) {
      UI.toast('需装配「星域巡航 + 开普勒/巡航诗律」或通关第一星卷后可随时开启代舵');
      return false;
    }
    if (G.autopilot.active) {
      G.autopilot.active = false;
      G.autopilot.manualDisabled = true;
      G.autopilot.phase = 'IDLE';
      UI.toast('已切回全手操模式', 'ok');
    } else {
      G.autopilot = { active: true, manualDisabled: false, mode: 'combat', phase: 'CRUISE' };
      G.commBar = { text: '---- AUTOPILOT ENGAGED ----（碰键即手动接管）', tone: 'ok', timer: 4 };
      UI.toast('---- AUTOPILOT ENGAGED ----', 'ok');
    }
    UI.hud(G, true);
    return true;
  };

  G.cancelAutopilotFromInput = function () {
    if (G.autopilot && G.autopilot.active) {
      G.autopilot.active = false;
      G.autopilot.manualDisabled = true;
      G.autopilot.phase = 'IDLE';
      G.commBar = { text: '检测到手操指令 —— AUTOPILOT 已立即交还舵权', tone: 'info', timer: 3.2 };
      UI.hud(G, true);
    }
  };

  G.newGame = function (opt) {
    opt = opt || {};
    const wantMode = opt.mode === 'campaign' ? 'campaign' : 'endless';
    if (wantMode === 'endless' && !opt.force && Meta && Meta.isEndlessUnlocked && !Meta.isEndlessUnlocked()) {
      const cleared = Meta.clearedVol1Count ? Meta.clearedVol1Count() : 0;
      UI.toast(`【封环界壁未破 · 无尽漂流暂锁】（进度 ${cleared}/6 章）`);
      G.openModal('campaign');
      return false;
    }

    resetLists();
    G.rng = RNG.make((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0);
    G.mode = wantMode;
    G.stageId = G.mode === 'campaign' ? (opt.stageId || CFG.STAGES[0].id) : null;
    const st = G.stageId ? CFG.stageDef(G.stageId) : null;
    G.stageTargetTime = st ? st.duration : 0;
    G.stageBossSpawned = false;
    G.stageMod = computeStageMod(G.mode, G.stageId);
    if (G.mode === 'campaign' && st && st.sectorMotif) {
      G.sectorMotif = st.sectorMotif;
    } else if (G.mode === 'endless' && CFG.VOL2_MOTIFS && CFG.VOL2_MOTIFS.length) {
      const explicit = opt.sectorMotif && CFG.vol2Motif && CFG.vol2Motif(opt.sectorMotif);
      G.sectorMotif = explicit ? explicit.id : G.rng.pick(CFG.VOL2_MOTIFS).id;
    } else {
      G.sectorMotif = null;
    }
    G.sectorMotifTimer = 0;
    G.elemHeat = 0;
    G.lastVerseForm = null;
    G.bilingualCritCount = 0;
    G.vol2 = null;

    G.runStartBest = G.best || 0;
    G.time = 0; G.kills = 0; G.bossDown = 0; G.bossK = 0; G.bossAlive = 0; G.reactions = 0;
    G.nodeIndex = 0; G.curNode = null; G.nodeTime = 0; G.nodeKills = 0; G.nodeReactions = 0; G.editCount = 0;
    G.nodeTransition = null; G.dialogue = null; G.commBar = null;
    G.tutorialStep = 0; G.tutorialSkipped = false;
    G.autopilot = { active: false, manualDisabled: false, mode: 'combat', phase: 'IDLE' };
    G.nextBossAt = (G.stageMod && G.stageMod.bossInterval) ? G.stageMod.bossInterval : CFG.BOSS_INTERVAL;
    G.bossQueue = []; G.rewardKills = 0; G.rewardPending = []; G.nodeRewards = []; G.lastRewardAt = -999;
    G.crystals = CFG.BALANCE.startCrystals + (Meta ? Meta.crystalBonus() : 0);
    G.refreshCount = 0; G.spawnAcc = 0; G.nearAcc = 0; G.saveAcc = 0;
    G.bountiesClaimed = {};
    G.lastConversion = ''; G.newBest = false; G.over = false; G.victory = false; G.earnedEmblems = 0;

    if (G.mode === 'campaign' && st && st.prebuild) {
      const loaded = Data.buildPreconfiguredLoadout(st.prebuild, st.order);
      G.inv = loaded.inv;
      G.frames = loaded.frames;
      G.maxFrames = Math.max(CFG.MAX_FRAMES, G.frames.length);
    } else {
      G.maxFrames = CFG.MAX_FRAMES;
      G.inv = Data.newInventory(G.rng, 0);
      G.frames = Data.newFrames(G.inv);
    }

    G.player = Ent.makePlayer();
    if (Meta) {
      G.player.hpMax += Meta.hullHpBonus();
      G.player.hp = G.player.hpMax;
      G.player.shield = Meta.hullShieldBonus();
    }
    seedStarterItems();
    G.cam.x = 0; G.cam.y = 0;
    buildShop();
    G.started = true; G.modal = null; G.paused = false;
    UI.reset();
    if (G.mode === 'campaign' && st) {
      G.startNode(0, false);
    }
    G.checkAutopilotFromFrames();
    const activeMotif = G.sectorMotif && CFG.vol2Motif ? CFG.vol2Motif(G.sectorMotif) : null;
    if (activeMotif && !G.commBar) {
      G.commBar = { text: `悬臂母题【${activeMotif.name}】：${activeMotif.desc}`, tone: 'info', timer: 7.5 };
    }
    UI.renderOverlay(G); UI.hud(G, true);
    UI.pushLog(st ? `开启星章「${st.title}」 · 预配 ${G.frames.length} 条航律底座` : `驶入无尽星海${activeMotif ? ' · 母题「' + activeMotif.name + '」' : ''} · 按 E 自由组合多块语法`, 'ok');
    Audio.unlock();
    G.save();
    return true;
  };

  /* ---------------- 随身主动道具 ---------------- */
  G.useItem = function (idx) {
    if (!G.started || G.over || G.modal) return false;
    const it = G.items && G.items[idx];
    if (!it || it.cd > 0) return false;
    const p = G.player, d = it.def;
    it.cd = d.cd;
    Audio.play('rule');
    G.onTutorialEvent('use_item');

    switch (d.id) {
      case 'frost_box': {
        Ent.ring(G, p.x, p.y, { r0:12, r1:240, life:0.55, color:d.color, width:3 });
        for (const e of G.enemies) {
          if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < 240 * 240) {
            e.slow = Math.max(e.slow || 0, 3.2);
            e.stunT = Math.max(e.stunT || 0, 1.4);
            Ent.damageEnemy(G, e, 24, { color: d.color, element: 'frost' });
          }
        }
        break;
      }
      case 'volt_talisman': {
        let hit = 0;
        for (const e of G.enemies) {
          if (e.dead) continue;
          if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < 340 * 340) {
            G.chains.push({ x1:p.x, y1:p.y, x2:e.x, y2:e.y, life:0.35, max:0.35, color: d.color });
            Ent.damageEnemy(G, e, 36, { color: d.color, element: 'volt' });
            if (++hit >= 6) break;
          }
        }
        break;
      }
      case 'clock_calibrator': {
        for (const f of G.frames) {
          if (f.cache && f.cache.ready) Effects.fire(G, f);
        }
        UI.toast('太初校准 · 全部航律框同步齐发！', 'ok');
        break;
      }
      case 'aegis_orb': {
        Ent.grantShield(G, 32);
        p.iframe = Math.max(p.iframe, 1.2);
        Ent.ring(G, p.x, p.y, { r0:10, r1:150, life:0.45, color: d.color, width:3 });
        for (const e of G.enemies) {
          const dx = e.x - p.x, dy = e.y - p.y, dist = Math.hypot(dx, dy) || 1;
          if (dist < 150) { e.knockX += (dx / dist) * 180; e.knockY += (dy / dist) * 180; }
        }
        break;
      }
      case 'ember_flask': {
        Ent.ring(G, p.x, p.y, { r0:10, r1:170, life:0.45, color: d.color, width:2.5 });
        for (const e of G.enemies) {
          if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < 170 * 170) {
            Ent.damageEnemy(G, e, 34, { color: d.color, element: 'ember' });
          }
        }
        for (const dr of G.drops) {
          const dx = p.x - dr.x, dy = p.y - dr.y, dist = Math.hypot(dx, dy) || 1;
          if (dist < 560) { dr.x += (dx / dist) * (dist * 0.88); dr.y += (dy / dist) * (dist * 0.88); }
        }
        break;
      }
      case 'tide_mirror': {
        Ent.ring(G, p.x, p.y, { r0:280, r1:24, life:0.50, color:d.color, width:3 });
        for (const e of G.enemies) {
          const dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy) || 1;
          if (dist < 300) {
            e.x += (dx / dist) * Math.min(dist * 0.45, 70);
            e.y += (dy / dist) * Math.min(dist * 0.45, 70);
            e.slow = Math.max(e.slow || 0, 2.2);
            Ent.damageEnemy(G, e, 18, { color: d.color, element: 'tide' });
          }
        }
        p.hp = Math.min(p.hpMax, p.hp + 18);
        Ent.grantShield(G, 16);
        break;
      }
      case 'astral_prism': {
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          Ent.bullet(G, p.x, p.y, Math.cos(ang), Math.sin(ang),
            CFG.PLAYER.bulletSpeed * 1.35, 32,
            { pierce: 4, r: 5.5, color: d.color, rule: true, element: 'astral', originX: p.x, originY: p.y });
        }
        p.dashCd = 0;
        UI.toast('太曜棱镜齐射 · 跃迁冷却重置！', 'ok');
        break;
      }
      case 'reaction_core': {
        Ent.ring(G, p.x, p.y, { r0:14, r1:340, life:0.55, color:d.color, width:3 });
        let triggered = 0;
        for (const e of G.enemies) {
          if (e.dead) continue;
          if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < 340 * 340) {
            const catalyst = e.elem ? (e.elem === 'astral' ? 'ember' : 'astral') : 'ember';
            e.reactCd = 0;
            Ent.damageEnemy(G, e, 28, { color: d.color, element: catalyst });
            triggered++;
          }
        }
        UI.toast(`五行触媒爆发 · 引动 ${triggered} 个共鸣节点`, 'ok');
        break;
      }
      default: break;
    }
    Effects.emit(G, 'item', { item: d });
    UI.pushLog('启用战术道具「' + d.name + '」', 'rule');
    UI.hud(G, true);
    return true;
  };

  /* ---------------- 本局悬赏检测 ---------------- */
  G.checkBountyReady = function (id) {
    if (id === 'rb_combo') return G.frames.some(f => Data.usedSlots(f) >= 4);
    if (id === 'rb_react6') return (G.reactions || 0) >= 6;
    if (id === 'rb_time60') return G.time >= 60;
    if (id === 'rb_boss1') return G.bossDown >= 1;
    return false;
  };

  G.claimBounty = function (id) {
    if (!G.started || G.bountiesClaimed[id]) return false;
    if (!G.checkBountyReady(id)) return false;
    const b = Meta && Meta.RUN_BOUNTIES.find(x => x.id === id);
    if (!b) return false;
    G.bountiesClaimed[id] = true;
    G.crystals += b.crystals;
    if (Meta) { Meta.state.emblems += b.emblems; Meta.save(); }
    Audio.play('reward');
    UI.toast(`悬赏完成「${b.title}」：+${b.crystals} 星尘 / +${b.emblems} 星徽`, 'ok');
    UI.hud(G, true);
    return true;
  };

  /* ---------------- 模态与暂停 ---------------- */
  G.openModal = function (name) {
    if (G.over && name !== 'over' && name !== 'settings') return;
    if (G.modal === name && name !== 'start') { G.closeModal(); return; }
    G.modal = name; G.paused = true;
    Audio.play('ui'); UI.renderOverlay(G); UI.hud(G, true);
  };
  G.closeModal = function () {
    if (!G.started) G.modal = 'start';
    else if (G.over) G.modal = 'over';
    else G.modal = null;
    G.paused = !G.started || G.over || !!G.modal;
    UI.renderOverlay(G);
    if (G.rewardPending.length && !G.over && !G.modal) {
      if (G.mode !== 'campaign' && (G.time - (G.lastRewardAt ?? -999)) >= 16) {
        const r = G.rewardPending.shift();
        G.offerReward(r);
      }
    }
  };

  /* ---------------- 日志 ---------------- */
  G.addLog = (text, cls) => UI.pushLog(text, cls);
  G.toast = (text, cls) => UI.toast(text, cls);
  G.ruleLog = function (f, seg) {
    if (G.time - G.lastRuleLog < 1.4) return;
    G.lastRuleLog = G.time;
    UI.pushLog('框#' + (f.id+1) + ' → ' + f.cache.effect.label + ' ×' + seg + ' 段释放', 'rule');
  };

  /* ---------------- 商店 ---------------- */
  G.refreshPrice = () => CFG.BALANCE.refreshBase + CFG.BALANCE.refreshStep * G.refreshCount;

  function buildShop() {
    const t = G.time, r = G.refreshCount;
    const items = [];
    const B = CFG.BALANCE;
    const elemList = Object.keys(CFG.ELEMENTS);
    const maxF = G.maxFrames || CFG.MAX_FRAMES;

    const versePart = Data.randomPart(G.rng, t, { kind: 'effect', isVerse: true });
    const idiomOrBranch = G.rng.next() < 0.72
      ? Data.randomPart(G.rng, t, { kind: 'mod', isIdiom: true })
      : Data.randomPart(G.rng, t, { kind: 'branch' });
    const partCards = [versePart, idiomOrBranch];
    while (partCards.length < B.shopPartCount) {
      partCards.push(Data.randomPart(G.rng, t));
    }
    for (const p of partCards) {
      const el = Data.elementOfPart(p);
      items.push({
        kind:'part', part:p, styleTag:'part',
        badge: Data.tierName(p),
        kindLabel: (p.kind === 'effect' && CFG.effect(p.id)?.isVerse ? '诗律' : p.kind === 'mod' && CFG.mod(p.id)?.isIdiom ? '四字成语' : '部件') + ' · ' + Data.kindLabel(p.kind),
        label: Data.tierName(p) + '·' + Data.label(p) + (el ? ' [' + el.name + ']' : ''),
        desc: Data.desc(p) + ' — ' + Data.attrNote(p),
        price: CFG.shopPrice('part', p.tier, t, r), color: el ? el.color : Data.tierColor(p),
      });
    }

    const pctSpec = G.rng.pick(CFG.PCT_UPGRADES);
    items.push({
      kind:'pct_boost', styleTag:'pct',
      pctKey: pctSpec.key, pctDelta: pctSpec.delta, badge: pctSpec.badge,
      kindLabel: `百分比谐振 · ${pctSpec.sub}`,
      label: `${pctSpec.name} (${pctSpec.badge})`,
      desc: pctSpec.desc,
      price: CFG.shopPrice('pctBoost', 1, t, r),
      color: pctSpec.color,
    });

    const dualSpec = G.rng.pick(CFG.PCT_DUAL_PACKS);
    items.push({
      kind:'pct_dual', styleTag:'pct_dual',
      pctItems: dualSpec.items, badge: dualSpec.badge,
      kindLabel: '双维百分比超频',
      label: dualSpec.name,
      desc: dualSpec.desc,
      price: CFG.shopPrice('pctDual', 1, t, r),
      color: dualSpec.color,
    });

    const synElemId = G.rng.pick(elemList);
    const synElem = CFG.element(synElemId);
    const synTier = RNG.clamp(RNG.pickWeighted(CFG.dropWeights(t), G.rng), 1, CFG.MAX_TIER);
    const synMod = Data.randomPart(G.rng, t, { kind: 'mod', element: synElemId, tier: synTier });
    const synEff = Data.randomPart(G.rng, t, { kind: 'effect', element: synElemId, tier: synTier });
    items.push({
      kind:'pack_synergy', packParts:[synMod, synEff], styleTag:'synergy',
      badge: `${synElem.glyph}×2`,
      kindLabel:'元素流派双卡组',
      label: `${synElem.label}共鸣套组 (${Data.label(synMod)}+${Data.label(synEff)})`,
      desc: `一次性收入「${Data.tierName(synMod)}·${Data.label(synMod)}」与「${Data.tierName(synEff)}·${Data.label(synEff)}」，立即成型的单元素反应核心。`,
      price: Math.round(CFG.shopPrice('part', synTier, t, r) * 1.65),
      color: synElem.color,
    });

    items.push({
      kind:'forge_upgrade', styleTag:'arch', badge:'+1 阶',
      kindLabel:'律令锻造', label:'在框部件升阶 +1',
      desc:'立即使一条已装备的航律部件品质跃升 +1 阶（最高遗物）；若全满则转化为 ' + B.spill.forge + ' 星尘。',
      price: CFG.shopPrice('stat', 2, t, r), color:'#FFD678',
    });

    const curCap = G.frames[0] ? (G.frames[0].slotCap || B.slotCapBase) : B.slotCapBase;
    items.push({ kind:'slotCap', delta:1, styleTag:'arch', badge:'+1 槽',
      kindLabel:'语法槽扩容', label:'单框块上限 +1',
      desc:'为全部航律框永久增加 +1 规则块槽位（当前 ' + curCap + ' 槽，无硬性上限），可自由叠放更多成语、逻辑分支与副效果。',
      price: CFG.shopPrice('slotCap', 1, t, r), color:'#7FE3F5' });

    if (G.rng.next() < 0.58 || G.frames.length >= maxF) {
      items.push({
        kind:'frame_cap', delta:1, styleTag:'arch', badge:'+1 并行',
        kindLabel:'并轨架构扩容', label:'同时运行规则上限 +1',
        desc:`将同时运转的航律框上限自 ${maxF} 拓至 ${maxF + 1}，并立即激活 1 条新并行规则框（理论无硬上限）！`,
        price: CFG.shopPrice('frameCap', 1, t, r), color:'#C1A5F2',
      });
    } else {
      items.push({ kind:'frame', styleTag:'arch', badge:'+1 框',
        kindLabel:'航律框', label:'新增一条规则',
        desc:`多一个同时运转的框（当前 ${G.frames.length}/${maxF}）；已满自动转化为遗物部件。`,
        price: CFG.shopPrice('frame', B.shopFrameTier, t, r), color:'#c1a5f2' });
    }

    items.push({
      kind:'relic_crate', styleTag:'mystery', badge:'随机组合',
      kindLabel:'先驱秘匣', label:'未封缄的星墟盲盒',
      desc:'立即开启并开出随机高阶诗律/成语、百分比增幅及额外星尘补给的惊喜组合。',
      price: CFG.shopPrice('crate', 1, t, r), color:'#FFD678',
    });

    items.push({ kind:'heal', styleTag:'supply', badge:`+${B.shopHeal}`,
      kindLabel:'补给', label:'回响药剂',
      desc:'恢复 ' + B.shopHeal + ' 生命并附加 ' + B.shopShield + ' 护盾；已满则转星尘。',
      price: CFG.shopPrice('heal', 0, t, r), color:'#8ce0a8' });

    const keys = ['hp','speed','dmg','rate','charge','pickup'];
    const key = G.rng.pick(keys);
    items.push({ kind:'stat', statKey:key, styleTag:'supply', badge:'铭刻',
      kindLabel:'属性铭刻', label: statLabel(key),
      desc:'永久提升角色本局基础属性（最多 ' + B.statMaxLv + ' 级，满级转星尘）。',
      price: CFG.shopPrice('stat', B.shopStatTier, t, r), color:'#f0b47a' });

    const itemDef = G.rng.pick(CFG.ITEMS);
    items.push({ kind:'item', itemId:itemDef.id, styleTag:'tactic', badge:`${itemDef.cd}s`,
      kindLabel:'战术道具', label:itemDef.name,
      desc:itemDef.desc, price: CFG.shopPrice('item', 0, t, r), color:itemDef.color });
    G.shop = items;
  }

  G.refreshShop = function (free) {
    if (!G.started || G.over) {
      if (!free) UI.toast('行商仅在航程进行中开放');
      return;
    }
    if (!free) {
      const c = G.refreshPrice();
      if (G.crystals < c) { UI.toast('星尘不足，无法刷新'); return; }
      G.crystals -= c; G.refreshCount++;
      Audio.play('ui');
    }
    buildShop();
    UI.pushLog('商店刷新 · 第 ' + G.refreshCount + ' 次', 'shop');
  };

  function statLabel(k) {
    const B = CFG.BALANCE;
    return ({
      hp:'生命上限 +' + B.statHp,
      speed:'移动速度 +' + B.statSpeed,
      dmg:'光子束伤害 +' + B.statDmg,
      rate:'射击间隔 -' + B.statRate + 's',
      charge:'规则充能速率 +' + Math.round(B.statCharge * 100) + '%',
      pickup:'星尘拾取范围 +' + B.statPickup + 'px',
    })[k] || k;
  }

  G.buy = function (i) {
    if (!G.started || G.over) { UI.toast('行商仅在航程进行中开放'); return; }
    const it = G.shop[i];
    if (!it || it.sold) return;
    if (G.crystals < it.price) { UI.toast('星尘不足'); return; }
    G.crystals -= it.price;
    it.sold = true;
    grant({
      kind: it.kind, delta: it.delta, part: it.part, packParts: it.packParts,
      statKey: it.statKey, itemId: it.itemId,
      pctKey: it.pctKey, pctDelta: it.pctDelta, pctItems: it.pctItems,
      contract: it.contract, badge: it.badge,
      label: it.label, kindLabel: it.kindLabel, fromShop: it.kind === 'heal',
    }, '购买 ' + it.label);
    G.shop = G.shop.filter(x => !x.sold);
    if (!G.shop.length) buildShop();
    Audio.play('reward');
  };

  /* ---------------- 奖励（三选一卡池） ---------------- */
  function rewardPool(reason) {
    const isBoss = reason === 'boss';
    const archPool = isBoss
      ? ['slotCap_and_frame', 'frame_cap', 'slotCap_pack', 'forge_upgrade']
      : ['frame_cap', 'slotCap_and_frame', 'slotCap', 'frame', 'forge_upgrade'];
    const k1 = G.rng.pick(archPool);
    const pctPool = ['pct_boost', 'pct_boost', 'pct_dual', 'pct_dual', 'overclock_contract'];
    const k2 = G.rng.pick(pctPool);
    const varietyPool = [
      'verse_card', 'idiom_card', 'pack_synergy',
      'pct_boost', 'pct_dual', 'relic_crate',
      'item', 'heal', 'crystal',
    ];
    let k3 = G.rng.pick(varietyPool);
    if (k3 === k2 && varietyPool.length > 1) {
      k3 = varietyPool[(varietyPool.indexOf(k3) + 1) % varietyPool.length];
    }
    return [makeReward(k1), makeReward(k2), makeReward(k3)];
  }

  function makeReward(kind) {
    const t = G.time;
    const B = CFG.BALANCE;
    const maxF = G.maxFrames || CFG.MAX_FRAMES;
    const curCap = G.frames[0] ? (G.frames[0].slotCap || B.slotCapBase) : B.slotCapBase;

    switch (kind) {
      case 'frame_cap': {
        return {
          kind:'frame_cap', delta:1, styleTag:'arch', badge:`${maxF}→${maxF + 1} 并行`,
          kindLabel:'并轨架构 · 规则并发扩容',
          label:`同时运行规则上限 +1 ＆ 激活新框`,
          color:'#C1A5F2',
          desc:`永久提升可同时运转的航律框上限（${maxF} → ${maxF + 1}，无硬上限），并立即增设一条并行规则框加入协同运转！`,
        };
      }
      case 'slotCap_and_frame': {
        return {
          kind:'slotCap_and_frame', delta:1, styleTag:'arch', badge:'+1槽 & +1并行',
          kindLabel:'双轨构型 · 槽位＆并行',
          label:`全框 +1 槽 ＆ 并行上限 +1`,
          color:'#7FE3F5',
          desc:`所有航律框块容量 +1（${curCap} → ${curCap + 1} 槽），同时并行规则框上限 +1（${maxF} → ${maxF + 1}）并自动开启新框！`,
        };
      }
      case 'slotCap':
      case 'slotCap2': {
        const delta = kind === 'slotCap2' ? 2 : 1;
        return { kind:'slotCap', delta, styleTag:'arch', badge:`+${delta} 槽`,
          kindLabel:'语法扩展', label:'全部航律框槽位 +' + delta, color:'#7FE3F5',
          desc:'拓展单框可同时装配的规则块容量（当前 ' + curCap + ' → ' + (curCap + delta) + ' 槽，理论无上限）！' };
      }
      case 'slotCap_pack': {
        const bonusPart = Data.randomPart(G.rng, t, { kind: G.rng.next() < 0.6 ? 'mod' : 'branch', minTier: 2 });
        return { kind:'slotCap_pack', delta:2, part:bonusPart, styleTag:'arch', badge:'+2 槽 + 词条',
          kindLabel:'星核秘典 · 扩容包',
          label:'全槽 +2 ＆ ' + Data.tierName(bonusPart) + '·' + Data.label(bonusPart), color:'#7FE3F5',
          desc:'全部航律框容量 +2 槽（无上限），同时获赠「' + Data.label(bonusPart) + '」：' + Data.desc(bonusPart) };
      }
      case 'pct_boost': {
        const spec = G.rng.pick(CFG.PCT_UPGRADES);
        return {
          kind:'pct_boost', pctKey: spec.key, pctDelta: spec.delta, styleTag:'pct',
          badge: spec.badge,
          kindLabel: `百分比谐振 · ${spec.sub}`,
          label: spec.name,
          color: spec.color,
          desc: spec.desc,
        };
      }
      case 'pct_dual': {
        const dual = G.rng.pick(CFG.PCT_DUAL_PACKS);
        return {
          kind:'pct_dual', pctItems: dual.items, styleTag:'pct_dual',
          badge: dual.badge,
          kindLabel: '双维百分比超频卡',
          label: dual.name,
          color: dual.color,
          desc: dual.desc,
        };
      }
      case 'overclock_contract': {
        return {
          kind:'overclock_contract', styleTag:'overclock', badge:'+36% / +12%',
          kindLabel: '超频契约 · 激进增益',
          label: '星核逆熵超频',
          color: '#FF9A62',
          desc: '全规则效度暴涨 +36% 且全域暴击率 +12%，代价是本舰当前耐久轻微折损 12 点（最低保留 25 生命）。',
        };
      }
      case 'relic_crate': {
        return {
          kind:'relic_crate', styleTag:'mystery', badge:'随机大礼',
          kindLabel: '先驱秘匣盲盒',
          label: '启封遗落诗律补给匣',
          color: '#FFD678',
          desc: '立即开出 1 枚精良以上诗律/成语词条 + 1 项随机百分比增幅（+12%~+18%）+ 14 枚星尘晶！',
        };
      }
      case 'pack_synergy': {
        const elemId = G.rng.pick(Object.keys(CFG.ELEMENTS));
        const elem = CFG.element(elemId);
        const tier = RNG.clamp(RNG.pickWeighted(CFG.dropWeights(t), G.rng), 1, CFG.MAX_TIER);
        const modP = Data.randomPart(G.rng, t, { kind: 'mod', element: elemId, tier });
        const effP = Data.randomPart(G.rng, t, { kind: 'effect', element: elemId, tier });
        return {
          kind:'pack_synergy', packParts:[modP, effP], styleTag:'synergy', badge:`${elem.glyph}×2`,
          kindLabel:'元素共鸣双卡',
          label: `${elem.label}双子：${Data.label(modP)} + ${Data.label(effP)}`,
          color: elem.color,
          desc: `一次收入「${Data.tierName(modP)}·${Data.label(modP)}」与「${Data.tierName(effP)}·${Data.label(effP)}」，加速跨元素反应循环。`,
        };
      }
      case 'forge_upgrade':
        return { kind:'forge_upgrade', styleTag:'arch', badge:'+1 阶',
          kindLabel:'律令锻造', label:'在框部件锻造升阶 +1', color:'#FFD678',
          desc:'精选当前已装配的一枚低于遗物阶的语法部件直接升阶 +1，显著强化整条规则共鸣系数！' };
      case 'verse_card': {
        const vp = Data.randomPart(G.rng, t, { kind:'effect', isVerse:true, minTier: 1 });
        const el = Data.elementOfPart(vp);
        return { kind:'part', part:vp, styleTag:'verse', badge:(CFG.effect(vp.id)?.meter || '诗律'),
          kindLabel:'多格律诗律',
          label: Data.tierName(vp) + '·' + Data.label(vp),
          color: el ? el.color : Data.tierColor(vp),
          desc: Data.desc(vp) + ' — ' + Data.attrNote(vp) };
      }
      case 'idiom_card': {
        const ip = G.rng.next() < 0.7
          ? Data.randomPart(G.rng, t, { kind:'mod', isIdiom:true, minTier: 1 })
          : Data.randomPart(G.rng, t, { kind:'branch', minTier: 1 });
        const el = Data.elementOfPart(ip);
        return { kind:'part', part:ip, styleTag:'verse', badge: ip.kind === 'branch' ? '逻辑门' : '成语算子',
          kindLabel: ip.kind === 'branch' ? '逻辑分支门' : '四字成语算子',
          label: Data.tierName(ip) + '·' + Data.label(ip),
          color: el ? el.color : Data.tierColor(ip),
          desc: Data.desc(ip) + ' — ' + Data.attrNote(ip) };
      }
      case 'item': {
        const itemDef = G.rng.pick(CFG.ITEMS);
        return { kind:'item', itemId:itemDef.id, styleTag:'tactic', badge:`${itemDef.cd}s`,
          kindLabel:'战术道具', label:itemDef.name,
          color:itemDef.color, desc:itemDef.desc };
      }
      case 'frame':
        return { kind, styleTag:'arch', badge:`#${G.frames.length + 1}`,
          kindLabel:'新航律框', label:'第 ' + (G.frames.length+1) + ' 条规则', color:'#c1a5f2',
          desc: G.frames.length < maxF
            ? '新增一个与其他框同时运转的规则框（当前 ' + G.frames.length + '/' + maxF + '）'
            : '框位已满 → 自动转化为一件「遗物」品质诗律或效果部件' };
      case 'part': {
        const p = Data.randomPart(G.rng, t, { tier: RNG.pickWeighted(CFG.dropWeights(t), G.rng) });
        return { kind, styleTag:'part', badge:Data.tierName(p), kindLabel: Data.kindLabel(p.kind), part:p, label: Data.tierName(p) + '·' + Data.label(p),
          color: Data.tierColor(p), desc: Data.desc(p) + ' — ' + Data.attrNote(p) };
      }
      case 'heal':
        return { kind, styleTag:'supply', badge:`+${B.rewardHeal}`, kindLabel:'补给', label:'回响修复 +' + B.rewardHeal, color:'#8ce0a8',
          desc:'恢复 ' + B.rewardHeal + ' 生命与 ' + B.rewardShield + ' 护盾；已满自动转星尘' };
      case 'stat': {
        const key = G.rng.pick(['hp','speed','dmg','rate','charge','pickup']);
        return { kind, styleTag:'supply', badge:'铭刻', kindLabel:'属性铭刻', statKey:key, label:statLabel(key), color:'#f0b47a',
          desc:'提升角色本局基础战斗属性（支持充能效率与拾取范围）' };
      }
      default:
        return { kind:'crystal', styleTag:'supply', badge:`+${B.rewardCrystal}`, kindLabel:'星尘', label:'+' + B.rewardCrystal + ' 星尘晶',
          color:'#f0b47a', desc:'可直接用于补给站购买成语、五言诗、百分比谐振与扩容' };
    }
  }

  G.queueNodeReward = function (reason) {
    if (G.over) return;
    if (!Array.isArray(G.nodeRewards)) G.nodeRewards = [];
    const options = rewardPool(reason);
    const label = reason === 'boss' ? '星核伏诛' : '累计击败 ' + CFG.REWARD_KILL_STEP + ' 名敌人';
    G.nodeRewards.push({ reason, label, options });
    UI.toast('遗物匣已暂存（' + G.nodeRewards.length + '），航段结算时一并开启', 'ok');
    UI.pushLog('遗物匣暂存 · ' + label + '（共 ' + G.nodeRewards.length + '）', 'ok');
  };

  G.pickNodeReward = function (batchIdx, optIdx) {
    if (!Array.isArray(G.nodeRewards) || !G.nodeRewards[batchIdx]) return;
    const batch = G.nodeRewards[batchIdx];
    const o = batch.options && batch.options[optIdx];
    if (!o) return;
    grant(o, '遗物匣');
    G.nodeRewards.splice(batchIdx, 1);
    G.save();
  };

  G.offerReward = function (reason) {
    if (G.over) return;
    if (G.mode === 'campaign' && reason === 'kills') {
      G.queueNodeReward(reason);
      return;
    }
    if (G.modal) { G.rewardPending.push(reason); return; }
    if (reason === 'kills' && (G.time - (G.lastRewardAt ?? -999)) < 16) {
      G.rewardPending.push(reason);
      return;
    }
    G.lastRewardAt = G.time;
    G.rewardReason = reason === 'boss' ? '星核伏诛' : '累计击败 ' + CFG.REWARD_KILL_STEP + ' 名敌人';
    G.rewardOptions = rewardPool(reason);
    G.openModal('reward');
  };

  G.pickReward = function (i) {
    const o = G.rewardOptions[i];
    if (!o) return;
    grant(o, '遗物匣');
    G.modal = null; G.paused = G.over;
    UI.renderOverlay(G); UI.hud(G, true);
    if (G.rewardPending.length && !G.over && (G.time - (G.lastRewardAt ?? -999)) >= 16) {
      G.offerReward(G.rewardPending.shift());
    }
  };

  function applyPctDelta(P, key, delta) {
    if (!P.pct) P.pct = {};
    P.pct[key] = (P.pct[key] || 0) + delta;
    if (key === 'critDmg') {
      P.pct.critRate = (P.pct.critRate || 0) + 0.04;
    }
    if (key === 'shieldEff') {
      Ent.grantShield(G, 10);
    }
  }

  function grant(o, why) {
    const P = G.player, B = CFG.BALANCE;
    switch (o.kind) {
      case 'frame_cap': {
        const delta = o.delta || 1;
        G.maxFrames = (G.maxFrames || CFG.MAX_FRAMES) + delta;
        const f = Data.addFrame(G.frames, G.inv, G.maxFrames);
        if (f) {
          UI.toast(`并发上限 → ${G.maxFrames} 框 · 已开启 框#${f.id + 1}`, 'ok');
          UI.pushLog(`${why}：同时运转规则上限拓至 ${G.maxFrames}，并新增框 #${f.id + 1}`, 'ok');
        } else {
          UI.toast(`并发上限提升至 ${G.maxFrames} 框`, 'ok');
        }
        Audio.play('reward');
        break;
      }
      case 'slotCap_and_frame': {
        Data.addSlotCap(G.frames, G.inv, o.delta || 1);
        G.maxFrames = (G.maxFrames || CFG.MAX_FRAMES) + 1;
        const f = Data.addFrame(G.frames, G.inv, G.maxFrames);
        const newCap = G.frames[0] ? G.frames[0].slotCap : B.slotCapBase;
        UI.toast(`双轨扩容 · ${newCap} 槽位 ＆ ${G.maxFrames} 并行框！`, 'ok');
        UI.pushLog(`${why}：全框 ${newCap} 槽位且并发上限→${G.maxFrames}${f ? '，激活框#' + (f.id + 1) : ''}`, 'ok');
        Audio.play('reward');
        break;
      }
      case 'pct_boost': {
        const key = o.pctKey || 'rulePower';
        const delta = o.pctDelta || 0.16;
        applyPctDelta(P, key, delta);
        const totalPct = Math.round((P.pct[key] || 0) * 100);
        UI.toast(`谐振生效 · ${o.label} (累计 ${key === 'dashCdr' ? '-' : '+'}${totalPct}%)`, 'ok');
        UI.pushLog(`${why}：${o.label} ${o.badge || ''}（累计 ${totalPct}%）`, 'ok');
        Audio.play('reward');
        break;
      }
      case 'pct_dual': {
        const list = o.pctItems || [];
        for (const item of list) applyPctDelta(P, item.key, item.delta);
        UI.toast(`双维超频生效 · ${o.label}`, 'ok');
        UI.pushLog(`${why}：获得双维百分比增幅「${o.label}」`, 'ok');
        Audio.play('reward');
        break;
      }
      case 'overclock_contract': {
        applyPctDelta(P, 'rulePower', 0.36);
        applyPctDelta(P, 'critRate', 0.12);
        if (P.hp > 25) P.hp = Math.max(25, P.hp - 12);
        UI.toast('超频契约缔结 · 规则效度 +36% & 暴率 +12%', 'ok');
        UI.pushLog(`${why}：缔结星核逆熵超频，规则伤害+36% ＆ 暴击+12%`, 'rule');
        Audio.play('reward');
        break;
      }
      case 'relic_crate': {
        const bp = G.rng.next() < 0.5
          ? Data.randomPart(G.rng, G.time, { kind:'effect', isVerse:true, minTier: 2 })
          : Data.randomPart(G.rng, G.time, { kind:'mod', isIdiom:true, minTier: 2 });
        const spec = G.rng.pick(CFG.PCT_UPGRADES);
        applyPctDelta(P, spec.key, Math.round(spec.delta * 75) / 100);
        G.crystals += 14;
        const added = Data.addPart(G.inv, bp);
        if (!added) G.crystals += B.spill.part;
        UI.toast(`秘匣开启：${Data.label(bp)} + ${spec.name} + 14 星尘`, 'ok');
        UI.pushLog(`${why}：盲盒开出「${Data.tierName(bp)}·${Data.label(bp)}」、${spec.name}与 14 星尘`, 'part');
        Audio.play('reward');
        break;
      }
      case 'slotCap': {
        const delta = o.delta || 1;
        Data.addSlotCap(G.frames, G.inv, delta);
        const newCap = G.frames[0] ? G.frames[0].slotCap : B.slotCapBase;
        UI.toast('语法扩容 · 全部航律框 +' + delta + ' 槽 (当前 ' + newCap + ' 槽)', 'ok');
        UI.pushLog(why + '：航律框容量已拓至 ' + newCap + ' 槽（无上限）', 'ok');
        Audio.play('reward');
        break;
      }
      case 'slotCap_pack': {
        const delta = o.delta || 2;
        Data.addSlotCap(G.frames, G.inv, delta);
        const newCap = G.frames[0] ? G.frames[0].slotCap : B.slotCapBase;
        const bp = o.part || Data.randomPart(G.rng, G.time, { kind: 'mod', isIdiom: true, minTier: 2 });
        const added = Data.addPart(G.inv, bp);
        if (!added) G.crystals += B.spill.part;
        UI.toast('扩容 +' + delta + ' 槽 ＆ 获赠 ' + Data.label(bp), 'ok');
        UI.pushLog(why + '：容拓至 ' + newCap + ' 槽，并获赠「' + Data.label(bp) + '」', 'ok');
        Audio.play('reward');
        break;
      }
      case 'pack_synergy': {
        const parts = o.packParts || [];
        let addedCnt = 0, spillCnt = 0;
        for (const p of parts) {
          if (Data.addPart(G.inv, p)) addedCnt++;
          else spillCnt++;
        }
        if (spillCnt > 0) {
          G.crystals += Math.round((B.spill.pack / 2) * spillCnt);
        }
        UI.toast(`收入元素双子套件（入库 ${addedCnt} 件）`, 'ok');
        UI.pushLog(why + '：获得元素协同组合 ' + parts.map(Data.label).join(' + '), 'part');
        Audio.play('reward');
        break;
      }
      case 'forge_upgrade': {
        const candidates = [];
        for (const f of G.frames) {
          const uids = [f.c, f.branch, ...(f.mods || []), f.e, f.altE, f.n].filter(Boolean);
          for (const u of uids) {
            const p = Data.byUid(G.inv, u);
            if (p && p.tier < CFG.MAX_TIER) candidates.push(p);
          }
        }
        if (candidates.length) {
          candidates.sort((a, b) => a.tier - b.tier);
          const pick = G.rng.pick(candidates.slice(0, Math.max(1, Math.ceil(candidates.length / 2))));
          pick.tier = Math.min(CFG.MAX_TIER, pick.tier + 1);
          Data.recalcAll(G.frames, G.inv);
          UI.toast(`锻造升阶 · 「${Data.label(pick)}」跃升至 ${Data.tierName(pick)}！`, 'ok');
          UI.pushLog(why + `：${Data.label(pick)} 升阶为 ${Data.tierName(pick)}`, 'ok');
        } else {
          G.crystals += B.spill.forge;
          G.lastConversion = '在框部件均达遗物阶 → 转化为 +' + B.spill.forge + ' 星尘晶';
          UI.toast(G.lastConversion, 'swap');
        }
        Audio.play('reward');
        break;
      }
      case 'item': {
        const def = CFG.itemDef(o.itemId) || CFG.ITEMS[0];
        const cap = Meta ? Meta.itemSlotCap() : 1;
        if (G.items.length < cap) {
          G.items.push({ def, cd: 0 });
        } else {
          G.items[G.items.length - 1] = { def, cd: 0 };
        }
        UI.toast('装备战术道具 · ' + def.name, 'ok');
        UI.pushLog(why + '：获得道具「' + def.name + '」', 'ok');
        Audio.play('reward');
        break;
      }
      case 'frame': {
        const f = Data.addFrame(G.frames, G.inv, G.maxFrames);
        if (f) {
          UI.toast('框 #' + (f.id+1) + ' 已加入，规则同时运转', 'ok');
          UI.pushLog(why + '：新增框 #' + (f.id+1), 'ok');
        } else {
          const p = Data.makePart('effect', G.rng.pick(CFG.EFFECTS).id, CFG.MAX_TIER);
          if (Data.addPart(G.inv, p)) {
            G.lastConversion = '并发框已满 → 转化为「遗物·' + Data.label(p) + '」效果部件';
          } else {
            G.crystals += B.spill.frame;
            G.lastConversion = '并发框与库均满 → 转化为 +' + B.spill.frame + ' 星尘晶';
          }
          UI.toast('并发框已满 → 已转化遗物部件', 'swap');
          UI.pushLog(G.lastConversion, 'swap');
        }
        Audio.play('reward');
        break;
      }
      case 'part': {
        const p = o.part || Data.randomPart(G.rng, G.time);
        if (Data.addPart(G.inv, p)) {
          UI.toast('获得 · ' + Data.tierName(p) + '·' + Data.label(p), 'ok');
          UI.pushLog(why + '：获得 ' + Data.tierName(p) + '·' + Data.label(p), 'part');
        } else {
          G.crystals += B.spill.part;
          G.lastConversion = '部件库已满 → 转化为 +' + B.spill.part + ' 星尘晶';
          UI.toast(G.lastConversion, 'swap');
        }
        Audio.play('reward');
        break;
      }
      case 'heal': {
        const before = P.hp + P.shield;
        P.hp = Math.min(P.hpMax, P.hp + (o.fromShop ? B.shopHeal : B.rewardHeal));
        Ent.grantShield(G, o.fromShop ? B.shopShield : B.rewardShield);
        if (P.hp + P.shield === before) {
          G.crystals += B.spill.heal;
          G.lastConversion = '生命护盾均满 → 转化为 +' + B.spill.heal + ' 星尘晶';
          UI.toast(G.lastConversion, 'swap');
        } else {
          UI.toast('生命与护盾已恢复', 'ok');
        }
        break;
      }
      case 'stat': {
        const k = o.statKey || G.rng.pick(['hp','speed','dmg','rate','charge','pickup']);
        if ((P.statLv[k] || 0) >= B.statMaxLv) {
          G.crystals += B.spill.stat;
          G.lastConversion = statLabel(k) + ' 已满级 → 转化为 +' + B.spill.stat + ' 星尘晶';
          UI.toast(G.lastConversion, 'swap');
        } else {
          P.statLv[k] = (P.statLv[k] || 0) + 1;
          if (k === 'hp') { P.hpMax += B.statHp; P.hp += B.statHp; }
          if (k === 'speed') P.speed += B.statSpeed;
          if (k === 'dmg') P.bulletDmg += B.statDmg;
          if (k === 'rate') P.fireInterval = Math.max(B.statRateMin, P.fireInterval - B.statRate);
          if (k === 'charge') P.chargeBonus = (P.chargeBonus || 0) + B.statCharge;
          if (k === 'pickup') P.pickupBonus = (P.pickupBonus || 0) + B.statPickup;
          UI.toast('铭刻生效 · ' + statLabel(k), 'ok');
        }
        break;
      }
      default: {
        const v = o.kind === 'crystal' ? B.rewardCrystal : B.spill.part;
        G.crystals += v;
        UI.toast('+' + v + ' 星尘晶', 'ok');
      }
    }
  }

  /* ---------------- 结束 / 直接结算与计分 ---------------- */
  G.gameOver = function (victory) {
    if (G.over) return;
    G.over = true; G.victory = !!victory; G.paused = true;
    G.nodeTransition = null;
    G.dialogue = null;
    if (Meta) {
      for (const b of Meta.RUN_BOUNTIES) {
        if (!G.bountiesClaimed[b.id] && G.checkBountyReady(b.id)) {
          G.bountiesClaimed[b.id] = true;
          Meta.state.emblems += b.emblems;
        }
      }
      const res = Meta.recordRunEnd(G, !!victory);
      G.earnedEmblems = res.earnedEmblems || 0;
    }
    const sc = CFG.score(G.time, G.kills, G.bossDown);
    G.newBest = sc > (G.runStartBest || 0);
    if (G.newBest) { G.best = sc; writeBest(sc); }
    clearSave();
    Audio.play(victory ? 'reward' : 'over');
    G.modal = 'over';
    UI.renderOverlay(G); UI.hud(G, true);
    UI.pushLog((victory ? '星章制霸' : '航段结算') + ' · 总分 ' + sc, 'boss');
  };

  /* ---------------- 尺寸与主循环 ---------------- */
  G.resize = function () {
    const c = G.canvas; if (!c) return;
    G.dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    c.width = Math.round(w * G.dpr); c.height = Math.round(h * G.dpr);
    c.style.width = w + 'px'; c.style.height = h + 'px';
    G.view.w = w; G.view.h = h; G.view.cam = G.cam;
  };

  function render() {
    const ctx = G.ctx; if (!ctx) return;
    const { w, h } = G.view;
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    if (G.shake > 0) ctx.translate((Math.random()-0.5)*G.shake, (Math.random()-0.5)*G.shake);
    World.drawGround(ctx, G.cam, w, h, G);
    if (G.started) Ent.draw(ctx, G);
    ctx.restore();
    const vg = ctx.createRadialGradient(w/2, h/2, Math.min(w,h)*0.34, w/2, h/2, Math.max(w,h)*0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, (FW.Theme && FW.Theme.canvas && FW.Theme.canvas.vignette) || 'rgba(2,7,12,0.62)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    if (G.modal && G.started && G.modal !== 'over' && G.modal !== 'start') {
      const sc = FW.Theme && FW.Theme.tokens;
      ctx.fillStyle = sc ? FW.HCT.hexWithAlpha(sc.surfaceContainerLowest, 0.72) : 'rgba(6,13,20,0.55)';
      ctx.fillRect(0, 0, w, h);
    }
  }

  function stepNodeLogic(dt) {
    if (G.commBar && G.commBar.timer > 0) {
      G.commBar.timer = Math.max(0, G.commBar.timer - dt);
      if (G.commBar.timer <= 0) G.commBar = null;
    }
    if (G.mode !== 'campaign' || !G.curNode) return;
    const n = G.curNode;
    G.nodeTime += dt;

    if (n.type === 'tutorial') {
      // 必须真正完成教学或手动跳过，零操作不得自动通关
      if (G.tutorialSkipped || G.tutorialStep > 5) {
        G.completeNode();
      }
    } else if (n.type === 'beacon_ch2') {
      // 明确状态管理：三元素校频完成后点亮停泊浮标，不卡死、不强推
      const relay = (G.worldObjs || []).find(o => o.kind === 'beacon_ch2');
      if (relay && relay.done && !G.ch2DepartureReady) {
        G.onWorldObjEvent('beacon_ch2', relay);
      }
    } else if (n.type === 'skirmish' || n.type === 'towers_ch3' || n.type === 'adaptive_ch6') {
      if (G.nodeKills >= (n.targetKills || 12)) {
        G.completeNode();
      }
    } else if (n.type === 'thermal_ch4') {
      G.ch4ThermalAcc += dt;
      if (G.ch4ThermalAcc >= 4.4) {
        G.ch4ThermalAcc = 0;
        G.hazards.push({
          sweepX: G.player.x - 360,
          vx: 360,
          halfW: 52,
          warnTime: 1.05,
          sweepTime: 2.15,
          timer: 0,
          active: false,
          dmg: 18,
          done: false,
        });
      }
      if (G.nodeKills >= (n.targetKills || 16)) {
        G.completeNode();
      }
    } else if (n.type === 'epilogue_ch6') {
      // 收束唯一结算出口：APPROACH (0..0.45) -> BRAKING (0.45..0.92) -> LANDED (hold 1.2s) -> gameOver(true)
      const dur = Math.max(10, n.duration || 12);
      G.epilogueProg = Math.min(1, (G.epilogueProg || 0) + dt / dur);
      if (G.autopilot && G.autopilot.mode === 'epilogue') {
        if (G.epilogueProg < 0.45) G.autopilot.phase = 'APPROACH';
        else if (G.epilogueProg < 0.92) G.autopilot.phase = 'BRAKING';
        else G.autopilot.phase = 'LANDED';
      }
      if (G.epilogueProg >= 1 && !G.over) {
        G.epilogueLandHold = (G.epilogueLandHold || 0) + dt;
        if (G.epilogueLandHold >= 1.2) {
          UI.toast('已在零号出港礁稳稳停泊。', 'ok');
          G.gameOver(true);
        }
      }
    } else if (n.type === 'explore') {
      if (G.vol2) {
        if (G.vol2.harmonyCd > 0) G.vol2.harmonyCd = Math.max(0, G.vol2.harmonyCd - dt);
        if (G.vol2.prog >= G.vol2.goal && !G.vol2.departureReady) {
          unlockVol2Departure();
        }
      }
    }
  }

  function loop(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - G.lastTs) / 1000 || 0));
    G.lastTs = ts;
    if (G.started && !G.over && !G.modal) {
      G.paused = false;
      G.time += dt;
      for (const it of G.items) { if (it.cd > 0) it.cd = Math.max(0, it.cd - dt); }
      Ent.update(G, dt);
      Effects.tick(G, dt);
      stepNodeLogic(dt);
      if (G.mode === 'endless' && CFG.VOL2_MOTIFS && CFG.VOL2_MOTIFS.length) {
        G.sectorMotifTimer = (G.sectorMotifTimer || 0) + dt;
        if (G.sectorMotifTimer >= 75) {
          G.sectorMotifTimer = 0;
          const curIdx = CFG.VOL2_MOTIFS.findIndex(m => m.id === G.sectorMotif);
          const nxt = CFG.VOL2_MOTIFS[(curIdx + 1) % CFG.VOL2_MOTIFS.length];
          G.sectorMotif = nxt.id;
          G.commBar = { text: `星区母题轮转【${nxt.name}】：${nxt.desc}`, tone: 'info', timer: 7.5 };
          UI.toast(`星区母题切换 · ${nxt.name}`, 'ok');
          UI.pushLog(`悬臂母题轮转至「${nxt.name} (${nxt.tag})」`, 'rule');
        }
      }

      G.saveAcc += dt;
      if (G.saveAcc >= 2) { G.saveAcc = 0; G.save(); }
      const k = 0.14;
      G.cam.x += (G.player.x - G.cam.x) * k;
      G.cam.y += (G.player.y - G.cam.y) * k;
    } else G.paused = true;
    render();
    UI.hud(G);
    requestAnimationFrame(loop);
  }

  G.init = function () {
    G.canvas = document.getElementById('game');
    G.ctx = G.canvas.getContext('2d');
    G.best = readBest();
    G.resize();
    UI.init(G);
    UI.renderOverlay(G);
    UI.hud(G, true);
    bindLifecycleSave();
    requestAnimationFrame(ts => { G.lastTs = ts; requestAnimationFrame(loop); });
    /* 第 17 轮：只要游戏还在进行、存档有效，下次打开直接进入，不要求手点续玩。
       损坏档自动降级到启航页，绝不让自动续玩把首屏带崩。 */
    if (hasActiveSave()) {
      try { G.resumeSave(); }
      catch (e) {
        clearSave();
        G.started = false; G.over = false; G.paused = true; G.modal = 'start';
        UI.renderOverlay(G); UI.hud(G, true);
        UI.pushLog('自动续玩失败 · 已回到启航页（旧档已清理）', 'warn');
      }
    }
  };

  void Effects; void World; void RNG;
})();
