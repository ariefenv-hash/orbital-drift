/* meta.js —— 长期发展体系、执律烙印舰名、无尽门禁与老档豁免、分卷章节线索、随身道具与解密引擎 */
(function () {
  const FW = (window.FW = window.FW || {});
  const { CFG, Audio } = FW;

  const TALENTS = [
    { id:'startFrame', name:'初航并行框架', max:1, costs:[26],
      desc:'开局直接携带 +1 条可运转航律框（由 2 框增至 3 框）。',
      effectText:(lv)=> lv > 0 ? '当前：开局 3 个航律框' : '下级：开局直接拥有 3 个航律框' },
    { id:'slotCap', name:'语法槽扩容矩阵', max:3, costs:[16, 28, 42],
      desc:'永久提升所有航律框的初始块容量 (+1/级)，局内升级可继续无限叠加扩容，理论无上限。',
      effectText:(lv)=> `当前：初始单框 ${CFG.BALANCE.slotCapBase + lv} 槽（局内升级无上限）` },
    { id:'hullLv', name:'纳米甲板加固', max:5, costs:[10, 16, 24, 34, 46],
      desc:'每级永久增加开局耐久上限 +16，并自带 +6 初始偏导护盾。',
      effectText:(lv)=> `当前：+${lv * 16} 耐久上限，开局 +${lv * 6} 护盾` },
    { id:'crystalLv', name:'磁能星尘储备', max:4, costs:[10, 16, 24, 34],
      desc:'每级开局多带 +10 星尘晶，并提高掉落磁吸拾取半径 +14%。',
      effectText:(lv)=> `当前：开局 +${lv * 10} 星尘，拾取半径 +${lv * 14}%` },
    { id:'reactLv', name:'五行反应催化剂', max:4, costs:[14, 22, 34, 48],
      desc:'每级永久提升全部元素共鸣反应伤害 +12%。',
      effectText:(lv)=> `当前：元素反应倍率 ×${(1 + lv * 0.12).toFixed(2)}` },
    { id:'startItem', name:'随身战术匣拓展', max:2, costs:[14, 28],
      desc:'扩大战术道具携行上限（1→2→3 格），且每级开局额外赠送 1 件主动道具。',
      effectText:(lv)=> `当前：道具栏 ${1 + lv} 格，开局自带 ${1 + lv} 件道具` },
  ];

  const LONG_QUESTS = [
    { id:'lq_kills_50',  title:'清扫外环航道', desc:'累计击坠 50 名深空敌影', target:50,  stat:'totalKills', reward:16 },
    { id:'lq_kills_250', title:'星域清道夫',   desc:'累计击坠 250 名深空敌影', target:250, stat:'totalKills', reward:28 },
    { id:'lq_react_12',  title:'元素初鸣',     desc:'累计触发 12 次跨元素反应', target:12,  stat:'totalReactions', reward:20 },
    { id:'lq_react_60',  title:'五行共振大师', desc:'累计触发 60 次跨元素反应', target:60,  stat:'totalReactions', reward:36 },
    { id:'lq_boss_2',    title:'星核讨伐者',   desc:'累计击败 2 位星核首领',   target:2,   stat:'totalBosses', reward:24 },
    { id:'lq_stage_1',   title:'突破碎岩前哨', desc:'在闯关模式通关第 1 星章', target:1,   stat:'stagesCount', reward:22 },
    { id:'lq_stage_6',   title:'撞破静默封环', desc:'通关第一星卷全六章并解锁无尽漂流', target:6, stat:'stagesCount', reward:50 },
    { id:'lq_puzzle_2',  title:'秘钥破译者',   desc:'在解密密室破解 2 座机关', target:2,   stat:'puzzlesCount', reward:26 },
    { id:'lq_vol2_stage_1', title:'初涉悬臂之外', desc:'在第二星卷完成第 07 章《拾遗港》慢旅', target:1, stat:'vol2StagesCount', reward:24 },
    { id:'lq_vol2_stage_6', title:'漫游自由长原', desc:'赏游通关第二星卷全六章（第 07–12 章）', target:6, stat:'vol2StagesCount', reward:56 },
  ];

  const RUN_BOUNTIES = [
    { id:'rb_combo',  title:'四块语法编排', desc:'使任意 1 个航律框同时装入至少 4 枚部件（含成语/分支/副效果）', crystals:28, emblems:5 },
    { id:'rb_react6', title:'六重元素震荡', desc:'单局累计触发 6 次跨元素反应', crystals:34, emblems:6 },
    { id:'rb_time60', title:'一分钟巡航',   desc:'单局生存时长达到 60 秒', crystals:30, emblems:5 },
    { id:'rb_boss1',  title:'初斩星核',     desc:'单局击败至少 1 位星核首领', crystals:42, emblems:8 },
  ];

  const LORE_CHRONICLES = [
    { id:'lore_1', title:'卷一 · 航志纪年与「活体律令」', unlockBy:'默认解锁',
      body:'旧联邦崩解于第十七次轨道大迁徙之后，残留的自动星坞丧失了固定火控协议，却唯独对「因果句式」保有最高优先级响应。流亡领航员于是抛弃死板的火炮图纸，转而采撷零落的时空条件、四字古语与多格律残诗，于真空中临阵织就随战局呼吸演化的作战律令。' },
    { id:'lore_2', title:'卷二 · 五行相态与十重塌缩共鸣', unlockBy:'默认解锁',
      body:'深空真空中游弋着五种高能相态微粒：「寒霜」「余烬」「紫电」「沧汐」「太曜」。十对相异组合各自对应一条独立共鸣式——超导碎甲、寒热爆裂、感电导流、耀斑日冕、月潮回响、冻潮滞域、霜星折光、炽电过载、沧焰蒸腾与紫曜天罚，让自由配装成为真正的战法交响。' },
    { id:'lore_3', title:'卷三 · Cinnamon Bun 星象仪与黄旗零号礁', unlockBy:'默认解锁',
      body:'航图经纬以一枚永旋的 Cinnamon Bun 螺旋星核（Android 17）为原点；Sputnik（A15）作双极信标；Autopilot（A16）在撞破星门后接管姿态调整，引领飞船降落于零号出港礁并竖起黄色着陆旗。' },
    { id:'lore_4', title:'卷四 · 遗诏殿的四重诗碑与第 17 次大迁徙', unlockBy:'破解任意解密或通关第 1 星章解锁',
      body:'先驱主力舰队并未消亡——百年前殿后护航舰「烛龙七号」焚尽自己并焊死星门，将「星沉万籁绝，断句照幽明 / 冻湖不语雷先动，千顷寒波应律鸣 / 裂渊焚旧轨兮，岂无舟以继长明？ / 五行相生灭，长夜自此明」化作四重波频密钥，等待后世领航员重聚破关。' },
    { id:'lore_5', title:'卷五 · 零号出港礁与第二星卷前瞻', unlockBy:'通关第一星卷全六章解锁',
      body:'Portae patent. —— 当「零号守门核」轰然碎裂，星门之外再无旧联邦的既定航标。孤舟于零号礁插下黄旗，随即启程驶向第二星卷《悬臂之外》。' },
    { id:'lore_6', title:'卷六 · 《悬臂之外》三折慢旅纪', unlockBy:'开启第二星卷慢旅后逐步显影',
      body:'Ultra limen, novae stellae. —— 自拾遗港至自由原，孤舟不再受计时封环压迫。沿残卷星海拾贝、于双语观星台校频、闻重韵回廊合唱、品止水渊静默、对弈璇玑水镜，终在逆格律长原上挥毫成诗。' },
    { id:'lore_7', title:'卷七 · 《星河求索》十首诗笺', unlockBy:'默认解锁',
      body:'【七言·星汉秋怀】秋风吹彻玉衡凉，万里银沙作野塘。莫道孤蓬无定所，满天星斗即家乡。／【骚体·涉天问】仰寥廓之无垠兮，何众星之粲然？乘一苇而浮清虚兮，不知岁月之迁延。虽旧轨之已湮兮，犹余微明于天地间。吾将上下而驰骋兮，岂独恋夫故园！／【乐府·行舟歌】去时春草青，归路白露凝。星河不记年，行者自长行。前星方明，后星方生；揽之不盈手，照我意澄明。／【双语日志·航志拾微】今日无战事。舷窗外有微尘自成星环，如古人画卷里的一笔飞白。停引擎观之良久。—— Ad astra lente.' },
  ];

  function defaultState() {
    return {
      v: 2,
      shipName: '',
      shipMotto: '一苇渡星海',
      bootSeen: false,
      endlessExempt: false,
      autopilotUnlocked: false,
      emblems: 18,
      totalRuns: 0,
      totalKills: 0,
      totalReactions: 0,
      totalBosses: 0,
      bestScore: 0,
      talents: { startFrame:0, slotCap:0, hullLv:0, crystalLv:0, reactLv:0, startItem:0 },
      stagesCleared: {},
      questsClaimed: {},
      puzzlesSolved: {},
      pioneerClues: {},
      formUsage: {},
      elemUsage: {},
      formsDiscovered: {},
      dynamicTitle: '',
    };
  }

  let state = defaultState();

  function applyLegacyExemption(parsed) {
    // 兼容老存档/导入的旧版满进度或已出航多局的老存档：按第一星卷 6 章口径判定，不因第二星卷误触旧豁免
    const vol1Ids = (CFG.STAGES || []).filter(s => (s.vol || 1) === 1).map(s => s.id);
    const ids = vol1Ids.length ? vol1Ids : ['stage_1', 'stage_2', 'stage_3', 'stage_4', 'stage_5', 'stage_6'];
    const clearedVol1Len = ids.filter(id => Boolean(parsed.stagesCleared && parsed.stagesCleared[id])).length;
    const isLegacyV1 = (!parsed.v || parsed.v < 2);
    if (isLegacyV1 && ((parsed.totalRuns || 0) > 0 || (parsed.bestScore || 0) > 0 || clearedVol1Len >= 5)) {
      state.endlessExempt = true;
      state.bootSeen = true;
      if (!state.shipName) state.shipName = '孤舟·承志';
    }
    if (clearedVol1Len >= 6) {
      state.autopilotUnlocked = true;
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(CFG.META_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          state = Object.assign(defaultState(), parsed);
          state.talents = Object.assign(defaultState().talents, parsed.talents || {});
          state.stagesCleared = parsed.stagesCleared || {};
          state.questsClaimed = parsed.questsClaimed || {};
          state.puzzlesSolved = parsed.puzzlesSolved || {};
          state.pioneerClues = parsed.pioneerClues || {};
          state.formUsage = parsed.formUsage || {};
          state.elemUsage = parsed.elemUsage || {};
          state.formsDiscovered = parsed.formsDiscovered || {};
          state.v = 2;
          applyLegacyExemption(parsed);
          state.dynamicTitle = computeDynamicTitle(state);
        }
      }
    } catch (e) {}
    return state;
  }

  function save() {
    if (FW.saveWriteLock && FW.saveWriteLock.active) return;
    try { localStorage.setItem(CFG.META_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function getTalentLv(id) { return (state.talents && state.talents[id]) || 0; }

  function upgradeTalent(id) {
    const def = TALENTS.find(t => t.id === id);
    if (!def) return { ok:false, reason:'未知天赋' };
    const lv = getTalentLv(id);
    if (lv >= def.max) return { ok:false, reason:'已达最高等级' };
    const cost = def.costs[lv];
    if (state.emblems < cost) return { ok:false, reason:'星徽不足' };
    state.emblems -= cost;
    state.talents[id] = lv + 1;
    save();
    if (Audio) Audio.play('reward');
    return { ok:true, lv: lv + 1 };
  }

  function statValue(key) {
    if (key === 'stagesCount') return clearedVol1Count();
    if (key === 'vol2StagesCount') return clearedVol2Count();
    if (key === 'puzzlesCount') return Object.keys(state.puzzlesSolved || {}).length;
    return Number(state[key] || 0);
  }

  function claimQuest(id) {
    const q = LONG_QUESTS.find(x => x.id === id);
    if (!q) return { ok:false };
    if (state.questsClaimed[id]) return { ok:false, reason:'已领取' };
    if (statValue(q.stat) < q.target) return { ok:false, reason:'尚未达成目标' };
    state.questsClaimed[id] = true;
    state.emblems += q.reward;
    save();
    if (Audio) Audio.play('reward');
    return { ok:true, reward: q.reward };
  }

  function solvePuzzle(id, reward) {
    const firstTime = !state.puzzlesSolved[id];
    state.puzzlesSolved[id] = true;
    if (firstTime) {
      state.emblems += (reward || 16);
      save();
      if (Audio) Audio.play('reward');
    }
    return { firstTime, reward: firstTime ? (reward || 16) : 0 };
  }

  function setShipIdentity(name, motto) {
    const cleanName = String(name || '').trim().slice(0, 18);
    if (!cleanName) return { ok:false, reason:'请输入或随机选用舰名' };
    const cleanMotto = String(motto || state.shipMotto || '一苇渡星海').trim().slice(0, 26);
    state.shipName = cleanName;
    state.shipMotto = cleanMotto;
    state.bootSeen = true;
    save();
    if (Audio) Audio.play('reward');
    return { ok:true, shipName: cleanName, shipMotto: cleanMotto };
  }

  function isEndlessUnlocked() {
    const vol1Stages = (CFG.STAGES || []).filter(s => (s.vol || 1) === 1);
    const clearedVol1 = vol1Stages.filter(s => Boolean(state.stagesCleared && state.stagesCleared[s.id])).length;
    return clearedVol1 >= 6 || !!state.endlessExempt;
  }

  function clearedVol1Count() {
    const vol1Stages = (CFG.STAGES || []).filter(s => (s.vol || 1) === 1);
    return vol1Stages.filter(s => Boolean(state.stagesCleared && state.stagesCleared[s.id])).length;
  }

  function clearedVol2Count() {
    const vol2Stages = (CFG.STAGES || []).filter(s => s.vol === 2);
    return vol2Stages.filter(s => Boolean(state.stagesCleared && state.stagesCleared[s.id])).length;
  }

  function pickTopKey(mapObj) {
    if (!mapObj) return null;
    let bestK = null, bestV = 0;
    for (const [k, v] of Object.entries(mapObj)) {
      if ((v || 0) > bestV) { bestV = v; bestK = k; }
    }
    return bestK;
  }

  function computeDynamicTitle(s) {
    const src = s || state;
    const elemMap = { frost:'凝霜', ember:'焚焰', volt:'御雷', tide:'引汐', astral:'破曜' };
    const formMap = {
      wuyan:'五言断剑', qiyan:'七言破城', cipai:'词牌行者', yuefu:'乐府歌客',
      sao:'风骚远征', xiaoling:'小令吟游', taoshu:'套曲主舵', fu:'大赋海手',
      huiwen:'璇玑客', dingzhen:'顶真执律', jiju:'集句星史', cangtou:'藏头孤舟',
      gatha:'静默校时官', polyglot:'双碑渡星', log:'航志巡查',
    };
    const topElem = pickTopKey(src.elemUsage);
    const topForm = pickTopKey(src.formUsage);
    const srTitles = Array.isArray(CFG.STAR_RIVER_TITLES) ? CFG.STAR_RIVER_TITLES : [];
    const vol2Count = clearedVol2Count();
    const clueCount = Object.keys(src.pioneerClues || {}).length;
    if (!topElem && !topForm) {
      if (srTitles.length && (clueCount >= 2 || vol2Count >= 1)) {
        return srTitles[(clueCount + vol2Count) % srTitles.length];
      }
      return (src.totalRuns || 0) >= 1 ? '星海孤舟' : '初航见习官';
    }
    const prefix = topElem && elemMap[topElem] ? elemMap[topElem] : '执律';
    const suffix = topForm && formMap[topForm] ? formMap[topForm] : '航志客';
    return prefix + '·' + suffix;
  }

  function unlockClue(clueId, payload) {
    if (!clueId || !payload) return false;
    state.pioneerClues = state.pioneerClues || {};
    const firstTime = !state.pioneerClues[clueId];
    if (firstTime) {
      state.pioneerClues[clueId] = payload;
      state.dynamicTitle = computeDynamicTitle(state);
      save();
    }
    return firstTime;
  }

  function getBrokenSlipArchive() {
    const stageFormHints = {
      stage_1:  { form:'wuyan', badge:'五言初试' },
      stage_2:  { form:'wuyan', badge:'五言补全' },
      stage_3:  { form:'qiyan', badge:'七言双句' },
      stage_4:  { form:'sao', badge:'楚辞问天' },
      stage_5:  { form:'wuyan', badge:'五行总纲' },
      stage_6:  { form:'polyglot', badge:'双语星门' },
      stage_7:  { form:'jiju', badge:'集句拾遗' },
      stage_8:  { form:'polyglot', badge:'跨语星标' },
      stage_9:  { form:'dingzhen', badge:'顶真回声' },
      stage_10: { form:'gatha', badge:'止水偈铭' },
      stage_11: { form:'huiwen', badge:'璇玑回文' },
      stage_12: { form:'yuefu', badge:'乐府自由' },
    };
    return (CFG.STAGES || []).map((st) => {
      const clue = (state.pioneerClues && state.pioneerClues[st.id]) || null;
      const cleared = Boolean(state.stagesCleared && state.stagesCleared[st.id]);
      const collected = Boolean(clue || cleared);
      const hint = stageFormHints[st.id] || { form:'wuyan', badge:'残简' };
      const formDef = CFG.verseForm ? CFG.verseForm(hint.form) : null;
      const fullVerse = st.clueReward ? st.clueReward.verse : st.verse;
      const redacted = collected
        ? (clue ? clue.verse : fullVerse)
        : '＿＿＿＿＿＿ · 尚未收束（出航「' + st.title + '」可译出）';
      return {
        stageId: st.id,
        order: st.order,
        chapterTitle: st.title,
        latin: st.latin,
        verse: st.verse,
        form: hint.form,
        formLabel: (formDef && formDef.label) || hint.badge,
        clueFreq: st.clueReward ? st.clueReward.freq : ('FREQ // ' + String(st.order).padStart(2, '0')),
        clueNote: collected && st.clueReward ? st.clueReward.note : '星波静滞干扰中，需亲赴该星章收束信标波频。',
        displayVerse: redacted,
        collected,
      };
    });
  }

  function recordRunEnd(game, victory) {
    if (!game) return { earnedEmblems: 0 };
    const sc = CFG.score(game.time || 0, game.kills || 0, game.bossDown || 0);
    state.totalRuns += 1;
    state.totalKills += (game.kills || 0);
    state.totalReactions += (game.reactions || 0);
    state.totalBosses += (game.bossDown || 0);
    state.bestScore = Math.max(state.bestScore || 0, sc);

    state.formUsage = state.formUsage || {};
    state.elemUsage = state.elemUsage || {};
    state.formsDiscovered = state.formsDiscovered || {};
    if (Array.isArray(game.frames)) {
      for (const f of game.frames) {
        const c = f && f.cache;
        if (!c || !c.ready) continue;
        const w = Math.max(1, f.fires || 1);
        if (c.formDef && c.formDef.id) {
          state.formUsage[c.formDef.id] = (state.formUsage[c.formDef.id] || 0) + w;
          state.formsDiscovered[c.formDef.id] = true;
        }
        if (Array.isArray(c.elements)) {
          for (const elId of c.elements) {
            state.elemUsage[elId] = (state.elemUsage[elId] || 0) + w;
          }
        }
      }
    }
    state.dynamicTitle = computeDynamicTitle(state);

    let earned = Math.max(2, Math.floor((game.time || 0) / 18) + (game.bossDown || 0) * 5 + Math.floor((game.reactions || 0) / 4));
    if (game.mode === 'campaign' && game.stageId && victory) {
      const st = CFG.stageDef(game.stageId);
      const prev = state.stagesCleared[game.stageId];
      const stars = (game.player && game.player.hp >= game.player.hpMax * 0.65 ? 3 : (game.player && game.player.hp >= game.player.hpMax * 0.30 ? 2 : 1));
      if (!prev && st) earned += st.rewardEmblems;
      else if (st) earned += Math.round(st.rewardEmblems * 0.35);
      state.stagesCleared[game.stageId] = {
        stars: Math.max(prev ? prev.stars : 0, stars),
        bestTime: Math.round(game.time || 0),
        bestScore: Math.max(prev ? prev.bestScore : 0, sc),
      };
      if (st && st.clueReward) {
        state.pioneerClues = state.pioneerClues || {};
        state.pioneerClues[st.id] = st.clueReward;
      }
      if (clearedVol1Count() >= 6) {
        state.autopilotUnlocked = true;
      }
    }
    state.emblems += earned;
    save();
    return { earnedEmblems: earned };
  }

  load();

  FW.Meta = {
    TALENTS,
    LONG_QUESTS,
    RUN_BOUNTIES,
    LORE_CHRONICLES,
    get state() { return state; },
    load,
    save,
    getTalentLv,
    upgradeTalent,
    statValue,
    claimQuest,
    solvePuzzle,
    setShipIdentity,
    isEndlessUnlocked,
    clearedVol1Count,
    clearedVol2Count,
    computeDynamicTitle,
    unlockClue,
    getBrokenSlipArchive,
    recordRunEnd,
    startFrameBonus: () => getTalentLv('startFrame'),
    slotCapBonus:    () => getTalentLv('slotCap'),
    hullHpBonus:     () => getTalentLv('hullLv') * 16,
    hullShieldBonus: () => getTalentLv('hullLv') * 6,
    crystalBonus:    () => getTalentLv('crystalLv') * 10,
    pickupBonusMul:  () => 1 + getTalentLv('crystalLv') * 0.14,
    reactionBonusMul:() => 1 + getTalentLv('reactLv') * 0.12,
    itemSlotCap:     () => 1 + getTalentLv('startItem'),
    setStateRaw(next) {
      if (next && typeof next === 'object') {
        state = Object.assign(defaultState(), next);
        applyLegacyExemption(next);
        state.v = 2;
        save();
      }
    },
  };
})();
