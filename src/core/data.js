/* data.js —— 多槽位可组合规则语法引擎：
   - 唯一部件实例管理（inv.parts 为真源，绝不复制实例）
   - 支持触发条件(cond) + 逻辑分支(branch) + 多重成语/元素算子(mods[]) + 主效果/五言诗(effect) + 副效果(altE) + 循环次数(count)
   - 支持主线中后期「预配置规则底座 (prebuild)」与「随机应变 / A16 自动巡航彩蛋」判定 */
(function () {
  const FW = (window.FW = window.FW || {});
  const { CFG, RNG, Audio } = FW;
  let seq = 1;

  function uid() { return 'p' + (seq++) + '_' + Math.floor(Math.random() * 1e6).toString(36); }

  function makePart(kind, id, tier, n) {
    return {
      uid: uid(), kind, id,
      tier: RNG.clamp(tier | 0, 0, CFG.MAX_TIER),
      n: kind === 'count' ? (n || 1) : undefined,
    };
  }

  function randomPart(rng, t, opt) {
    opt = opt || {};
    const kinds = ['cond','branch','mod','effect','count'];
    const kind = opt.kind || kinds[RNG.pickWeighted([0.20, 0.15, 0.29, 0.24, 0.12], rng)];
    let tier = RNG.pickWeighted(CFG.dropWeights(t), rng);
    if (opt.minTier) tier = Math.max(tier, opt.minTier);
    if (opt.tier !== undefined) tier = opt.tier;
    tier = RNG.clamp(tier, 0, CFG.MAX_TIER);
    if (kind === 'cond')   return makePart('cond',   rng.pick(CFG.CONDS).id, tier);
    if (kind === 'branch') return makePart('branch', rng.pick(CFG.BRANCHES).id, tier);
    if (kind === 'mod') {
      let pool = CFG.MODS;
      if (opt.isIdiom !== undefined) pool = pool.filter(m => !!m.isIdiom === !!opt.isIdiom);
      if (opt.element) pool = pool.filter(m => m.element === opt.element);
      if (!pool.length) pool = CFG.MODS;
      return makePart('mod', rng.pick(pool).id, tier);
    }
    if (kind === 'effect') {
      let pool = CFG.EFFECTS;
      if (opt.isVerse !== undefined) pool = pool.filter(e => !!e.isVerse === !!opt.isVerse);
      if (opt.element) pool = pool.filter(e => e.element === opt.element);
      if (!pool.length) pool = CFG.EFFECTS;
      /* 无显式约束时偏向带体式的诗律令：让 sao/mosaic/bi/chain 等读法真正进入对局 */
      if (opt.isVerse === undefined && !opt.element && rng.next() < 0.70) {
        const formed = pool.filter(e => e.isVerse && e.form);
        if (formed.length) pool = formed;
      }
      return makePart('effect', rng.pick(pool).id, tier);
    }
    return makePart('count', 'count', tier, rng.pick(CFG.COUNT_BASES));
  }

  function defOf(p) {
    if (!p) return null;
    if (p.kind === 'cond')   return CFG.cond(p.id);
    if (p.kind === 'branch') return CFG.branch(p.id);
    if (p.kind === 'mod')    return CFG.mod(p.id);
    if (p.kind === 'effect') return CFG.effect(p.id);
    return null;
  }

  function tierName(p) { return CFG.tier(p.tier).name; }
  function tierColor(p) { return CFG.tier(p.tier).color; }

  function elementOfPart(p) {
    const d = defOf(p);
    return d && d.element ? CFG.element(d.element) : null;
  }

  function formOfPart(p) {
    const d = defOf(p);
    return d && d.form && CFG.verseForm ? CFG.verseForm(d.form) : null;
  }

  function kindLabel(kind) {
    return ({
      cond:'触发条件', branch:'逻辑分支', mod:'成语/元素算子', effect:'效果/诗律令', count:'循环连段',
    })[kind] || kind;
  }

  function label(p) {
    if (!p) return '—';
    if (p.kind === 'count') return p.n + ' 连段';
    const d = defOf(p);
    return d ? d.label : p.id;
  }

  function desc(p) {
    if (!p) return '';
    if (p.kind === 'count') return '基数 ' + p.n + ' 段；品质、条件与一气呵成会进一步放大实际段数。';
    const d = defOf(p);
    return d ? d.desc : '';
  }

  function attrNote(p) {
    if (!p) return '';
    if (p.kind === 'count') return '决定每次触发连续释放的基础段数，段数越多总伤害与元素触发机会越多。';
    const d = defOf(p);
    return (d && d.attr) || (d && d.desc) || '';
  }

  function costOf(p) {
    const k = p.kind === 'count' ? CFG.QUALITY.countCostMul : (p.kind === 'mod' || p.kind === 'branch' ? 0.92 : 1);
    return Math.round(CFG.partCost(p.tier, 0, 0) * k);
  }

  function defaultSlotCap() {
    const bonus = (FW.Meta && FW.Meta.slotCapBonus) ? FW.Meta.slotCapBonus() : 0;
    return CFG.BALANCE.slotCapBase + bonus;
  }

  function makeFrame(id, slotCap) {
    return {
      id,
      c: null,
      branch: null,
      mods: [],
      e: null,
      altE: null,
      n: null,
      slotCap: slotCap || defaultSlotCap(),
      clock: 0, tally: 0,
      lock: { segLeft: 0, timer: 0, total: 0, pulse: 0 },
      cache: null,
      fires: 0,
    };
  }

  function usedSlots(f) {
    if (!f) return 0;
    return (f.c ? 1 : 0) + (f.branch ? 1 : 0) + (f.mods ? f.mods.length : 0) + (f.e ? 1 : 0) + (f.altE ? 1 : 0) + (f.n ? 1 : 0);
  }

  function byUid(inv, u) {
    if (!u || !inv || !inv.map) return null;
    return inv.map.get(u) || null;
  }

  function indexInv(inv) {
    inv.map = new Map();
    for (const p of inv.parts) inv.map.set(p.uid, p);
    return inv;
  }

  function derive(frame, inv) {
    const c = byUid(inv, frame.c);
    const e = byUid(inv, frame.e);
    const n = byUid(inv, frame.n);
    const branchPart = byUid(inv, frame.branch);
    const altPart = byUid(inv, frame.altE);
    const modParts = (frame.mods || []).map(u => byUid(inv, u)).filter(Boolean);

    if (!c || !e || !n) {
      frame.cache = {
        ready:false, threshold:0, segments:0, power:0, amp:1, cost:0,
        cond:null, effect:null, branch:null, altEffect:null, mods:[], elements:[], primaryElement:null,
        autopilotReady: false,
        used: usedSlots(frame), cap: frame.slotCap || defaultSlotCap(),
        text:'（待补全核心槽位：条件 / 效果 / 次数）',
        attrSummary: '至少装配「触发条件」「主效果」「循环次数」各 1 块，即可运转；多余槽位可塞入分支判断与成语元素。',
      };
      return frame.cache;
    }

    const A = CFG.QUALITY;
    const qc = CFG.tier(c.tier).q, qe = CFG.tier(e.tier).q;
    const dc = qc - 1, de = qe - 1;
    let modAmpBonus = 0;
    let modPowerMul = 1;
    let thrMul = 1;
    let segBonus = 0;
    let speedBonus = 0;
    let radiusBonus = 0;
    let pierceBonus = 0;
    let extraShots = 0;
    let lowHpBoost = 0;
    let finisherMul = 1;
    let shieldLeech = 0;
    let healOnSeg = 0;
    let nearSpeedup = 0;
    let rampPerSeg = 0;
    let rangeDamageBonus = 0;
    let altMulBonus = 0;
    let reactAccel = 0;
    let improvScale = 0;
    let hasOrbitMod = false;
    let polMode = '';
    let phaseBoost = false;
    let inertBreaker = false;
    let zoneLifeBonus = 0;
    let reviewOld = false;
    const elems = [];
    const modDefs = [];

    const ed = CFG.effect(e.id);
    if (ed.element) elems.push(ed.element);

    const altDef = altPart ? CFG.effect(altPart.id) : null;
    if (altDef && altDef.element && !elems.includes(altDef.element)) {
      // keep alt element available for synergy awareness
    }

    for (const mp of modParts) {
      const md = CFG.mod(mp.id);
      if (!md) continue;
      const mq = CFG.tier(mp.tier).q;
      modDefs.push({ part: mp, def: md, q: mq });
      modAmpBonus += 0.08 * mq;
      if (md.powerMul) modPowerMul *= 1 + (md.powerMul - 1) * (0.85 + 0.15 * mq);
      if (md.thrMul) thrMul *= md.thrMul;
      if (md.segBonus) segBonus += md.segBonus;
      if (md.speedBonus) speedBonus += md.speedBonus;
      if (md.radiusBonus) radiusBonus += md.radiusBonus;
      if (md.pierceBonus) pierceBonus += md.pierceBonus;
      if (md.extraShots) extraShots += md.extraShots;
      if (md.lowHpBoost) lowHpBoost = Math.max(lowHpBoost, md.lowHpBoost * (0.85 + 0.15 * mq));
      if (md.finisherMul) finisherMul = Math.max(finisherMul, md.finisherMul);
      if (md.shieldLeech) shieldLeech += md.shieldLeech;
      if (md.healOnSeg) healOnSeg += md.healOnSeg;
      if (md.nearSpeedup) nearSpeedup += md.nearSpeedup;
      if (md.rampPerSeg) rampPerSeg += md.rampPerSeg;
      if (md.rangeDamageBonus) rangeDamageBonus += md.rangeDamageBonus;
      if (md.altMulBonus) altMulBonus += md.altMulBonus;
      if (md.reactAccel) reactAccel += md.reactAccel;
      if (md.improvScale) improvScale += md.improvScale;
      if (md.orbitTag) hasOrbitMod = true;
      if (md.polMode) polMode = md.polMode;
      if (md.phaseBoost) phaseBoost = true;
      if (md.inertBreaker) inertBreaker = true;
      if (md.zoneLifeBonus) zoneLifeBonus += md.zoneLifeBonus;
      if (md.reviewOld) reviewOld = true;
      if (md.element && !elems.includes(md.element)) elems.push(md.element);
    }

    const branchDef = branchPart ? CFG.branch(branchPart.id) : null;
    if (branchDef) modAmpBonus += 0.06 * CFG.tier(branchPart.tier).q;

    const formDef = (ed.form && CFG.verseForm) ? CFG.verseForm(ed.form) : null;
    const readMode = ed.readMode || (formDef && formDef.readMode) || 'normal';
    const lineRule = ed.lineRule || ed.meter || '';
    const formInfo = {
      saoEcho: readMode === 'sao' || lineRule.indexOf('兮') >= 0,
      silentGatha: readMode === 'silent',
      stanza: ed.stanza || (readMode === 'stanza2' ? 2 : 1),
      fuWeight: 0,
      borrowedVerses: [],
      shipHead: '',
      dynamicVerseText: '',
    };

    if (formInfo.saoEcho) {
      modPowerMul *= 1.08;
    }
    if (readMode === 'fu') {
      const slotWeight = modParts.length + (branchPart ? 1 : 0) + (altPart ? 1 : 0);
      formInfo.fuWeight = slotWeight;
      modPowerMul *= 1 + Math.min(0.85, slotWeight * 0.14);
      radiusBonus += slotWeight * 0.08;
    }
    if (readMode === 'silent') {
      thrMul *= 0.85;
    }
    if (readMode === 'embed' && inv && Array.isArray(inv.parts)) {
      const seenIds = new Set();
      for (const ip of inv.parts) {
        if (ip.kind !== 'effect' || ip.id === ed.id || seenIds.has(ip.id)) continue;
        const vd = CFG.effect(ip.id);
        if (vd && vd.isVerse) {
          seenIds.add(ip.id);
          formInfo.borrowedVerses.push(vd.id);
        }
      }
      modPowerMul *= 1 + Math.min(4, formInfo.borrowedVerses.length) * 0.10;
    }
    if (readMode === 'cangtou') {
      const shipName = (FW.Meta && FW.Meta.state && FW.Meta.state.shipName) || '无名孤舟';
      formInfo.shipHead = shipName.slice(0, 1);
      modPowerMul *= 1 + Math.min(0.24, shipName.length * 0.04);
      formInfo.dynamicVerseText = formInfo.shipHead + '印 · 「' + shipName + '」' + (ed.motto ? ' — ' + ed.motto : '');
    }
    if (readMode === 'mosaic') {
      modPowerMul *= 1.12;
    }

    /* 语法耦合度：条件/主效果/逻辑门/元素算子须彼此呼应，乱点堆料不再等效于成句。
       只影响效度倍率，不新增或改动任何部件、文案与解锁条件。 */
    const A2 = CFG.QUALITY;
    const condDef = CFG.cond(c.id);
    const clockFriendly = !!(ed.ratio || ed.healRatio || ed.healGain || ed.shield ||
      (readMode && readMode !== 'normal'));
    const eventFriendly = !!(ed.shots || ed.id === 'chain' || ed.ratio || ed.pierce);
    const condEffectCoupled = condDef.kind === 'clock' ? clockFriendly : eventFriendly;
    /* 算子须直接呼应触发条件（nearSpeedup↔near、reactAccel↔react、ramp↔多段…） */
    const modCondCoupled = modDefs.some(m => {
      const d = m.def;
      return (d.nearSpeedup && condDef.event === 'near')
        || (d.reactAccel && condDef.event === 'react')
        || (d.rampPerSeg && (n.n || 1) >= 3)
        || (d.phaseBoost && elems.length >= 2)
        || (d.inertBreaker && elems.length >= 2)
        || (d.healOnSeg && (condDef.event === 'hurt' || condDef.event === 'hit'));
    });
    /* 逻辑门的判定条件须在当前装配下确实可满足 */
    const branchReachable = !!branchDef && (() => {
      switch (branchDef.id) {
        case 'if_crowd': return condDef.event === 'near' || !!ed.ratio;
        case 'if_elem': return elems.length >= 2;
        case 'if_alt': case 'if_chain_alt': return !!altDef;
        case 'if_else_guard': return !!altDef || !!ed.shield;
        case 'if_boss': return condDef.event === 'boss' || !!ed.armorBreak;
        case 'if_moving': return condDef.event === 'dash' || condDef.cruiseTag;
        case 'if_lowhp': return condDef.event === 'hurt';
        case 'if_still_nurture': return condDef.kind === 'clock';
        default: return true;
      }
    })();
    const reactionPair = elems.length >= 2 && !!CFG.reactionBetween(elems[0], elems[1]);
    const syntaxScore = (condEffectCoupled ? 1 : 0) + (modCondCoupled ? 1 : 0)
      + (branchReachable ? 1 : 0) + (reactionPair ? 1 : 0);
    let syntaxMul = 1;
    if (syntaxScore >= 3) syntaxMul += (A2.synergyBonus || 0.42);
    else if (syntaxScore <= 1) syntaxMul -= (A2.mismatchPenalty || 0.30);
    modPowerMul *= syntaxMul;

    if (improvScale > 0) {
      const edits = Math.min(7, (FW.Game && FW.Game.editCount) || 0);
      const distinctElems = elems.length + (altDef && altDef.element && !elems.includes(altDef.element) ? 1 : 0);
      modPowerMul *= 1 + Math.min(0.65, distinctElems * improvScale + edits * 0.04);
    }
    if (reviewOld) {
      const formsCnt = FW.Meta && FW.Meta.state && FW.Meta.state.formsDiscovered
        ? Object.keys(FW.Meta.state.formsDiscovered).length
        : 0;
      modPowerMul *= 1 + Math.min(0.36, formsCnt * 0.03);
    }

    const amp = 1 + A.ampLinear * dc + A.ampLinear * de + A.ampCross * dc * de
      + Math.min(0.30, modAmpBonus);
    const cd = CFG.cond(c.id);

    const rawThr = (cd.base * thrMul) / (qc * Math.pow(amp, A.thrExp));
    const threshold = cd.kind === 'clock'
      ? Math.max(0.25, Math.round(rawThr * 10) / 10)
      : Math.max(1, Math.ceil(rawThr));

    const segments = Math.max(1, Math.round(
      n.n * (1 + A.segLinear * dc + A.segLinear * de) * Math.pow(amp, A.segExp)) + segBonus);

    const rawPower = ed.base * qe * amp * Math.min(2.0, modPowerMul);
    const power = ed.ratio ? Math.min(ed.cap, rawPower) : rawPower;
    const cost = costOf(e);

    // Check Android 16 "巡航·星轨·远航" Autopilot poetic motif combo
    const hasCruiseCond = !!(cd.cruiseTag || cd.id === 'move');
    const hasCruiseEff = !!(ed.cruiseTag || (altDef && altDef.cruiseTag));
    const hasOrbitOrKepler = hasOrbitMod || ed.id === 'verse_kepler_string' || (altDef && altDef.id === 'verse_kepler_string');
    const autopilotScore = (hasCruiseCond ? 1 : 0) + (hasCruiseEff ? 1 : 0) + (hasOrbitOrKepler ? 1 : 0);
    const autopilotReady = autopilotScore >= 2;

    const primaryElement = elems.length ? CFG.element(elems[elems.length - 1]) : null;
    const elemText = elems.map(id => CFG.element(id)?.name).filter(Boolean).join('+');
    const modText = modDefs.map(m => m.def.label).join(' · ');

    const partsSummary = [
      '当「' + label(c) + '」',
      branchDef ? '〔' + branchDef.short + '〕' : '',
      modText ? '叠加【' + modText + '】' : '',
      '触发「' + label(e) + '」' + segments + '段',
      altDef ? '（副/分支：' + altDef.label + '）' : '',
    ].filter(Boolean).join(' ');

    const attrLines = [];
    attrLines.push('共鸣系数 ×' + amp.toFixed(2) + (elemText ? ' · 附着元素：' + elemText : ' · 无元素（可加元素或成语算子）'));
    attrLines.push(syntaxScore >= 3
      ? '语法协同 ×' + syntaxMul.toFixed(2) + '：条件·主效果·逻辑门·元素彼此呼应'
      : syntaxScore <= 1
        ? '语法错配 ×' + syntaxMul.toFixed(2) + '：部件未成句，效度折损'
        : '语法半合 ×' + syntaxMul.toFixed(2) + '：再补逻辑门或双元素可增益');
    if (formDef) attrLines.push('体式【' + formDef.label + ' / ' + lineRule + '】：' + formDef.desc);
    if (readMode === 'fu') attrLines.push('赋体铺陈：当前 ' + formInfo.fuWeight + ' 枚扩展块 → 强度 +' + Math.min(85, formInfo.fuWeight * 14) + '%');
    if (readMode === 'embed' && formInfo.borrowedVerses.length) {
      attrLines.push('集句借韵：已收录 ' + formInfo.borrowedVerses.length + ' 律他诗，同频借发「' + (CFG.effect(formInfo.borrowedVerses[0])?.label || '') + '」');
    }
    if (formInfo.dynamicVerseText) attrLines.push('藏头铭印：' + formInfo.dynamicVerseText);
    if (branchDef) attrLines.push('逻辑门：' + branchDef.desc);
    if (altDef) attrLines.push('副效果槽：' + altDef.label + '（触发末段或分支切换时释放）');
    if (elems.length >= 2) attrLines.push('单框双元素自反应：每次连续命中将直接激荡「' + elems.slice(0,2).map(x=>CFG.element(x)?.name).join('×') + '」反应！');
    if (autopilotReady) attrLines.push('★ 已唤醒「巡航·星轨」诗律共鸣：出航时自动接通 A16 AUTOPILOT（手操即时接管）');

    frame.cache = {
      ready: true, threshold, segments, power, amp, cost,
      qc, qe, cond: cd, effect: ed, nBase: n.n,
      formDef, readMode, lineRule, formInfo,
      dynamicVerseText: formInfo.dynamicVerseText,
      branch: branchDef, branchPart,
      altEffect: altDef, altPart,
      mods: modDefs,
      elements: elems,
      primaryElement,
      autopilotReady,
      modifiers: {
        speedBonus, radiusBonus, pierceBonus, extraShots, lowHpBoost,
        finisherMul, shieldLeech, healOnSeg, nearSpeedup, rampPerSeg, rangeDamageBonus,
        altMulBonus, reactAccel, improvScale,
        polMode, phaseBoost, inertBreaker, zoneLifeBonus, reviewOld,
      },
      used: usedSlots(frame),
      cap: frame.slotCap || defaultSlotCap(),
      text: partsSummary,
      attrSummary: attrLines.join(' ｜ '),
    };
    return frame.cache;
  }

  function recalc(frame, inv) { derive(frame, inv); return frame; }
  function recalcAll(frames, inv) { for (const f of frames) recalc(f, inv); }

  function findOwner(frames, u) {
    for (const f of frames) {
      if (f.c === u) return { frame: f, slot: 'c' };
      if (f.branch === u) return { frame: f, slot: 'branch' };
      if (f.e === u) return { frame: f, slot: 'e' };
      if (f.altE === u) return { frame: f, slot: 'altE' };
      if (f.n === u) return { frame: f, slot: 'n' };
      if (f.mods && f.mods.length) {
        const idx = f.mods.indexOf(u);
        if (idx >= 0) return { frame: f, slot: 'mod', modIndex: idx };
      }
    }
    return null;
  }

  function ownerText(frames, u) {
    const o = findOwner(frames, u);
    return o ? '框#' + (o.frame.id + 1) : '库存';
  }

  function ownerDetail(frames, u) {
    const o = findOwner(frames, u);
    if (!o) return '空闲可用';
    const slotNames = {
      c: '条件',
      branch: '分支',
      mod: '算子#' + ((o.modIndex || 0) + 1),
      e: '主效',
      altE: '副效',
      n: '连段',
    };
    return '框#' + (o.frame.id + 1) + ' · ' + (slotNames[o.slot] || o.slot);
  }

  function organizeParts(parts, frames, curFrame, curSlot, curModIndex) {
    const totals = new Map();
    for (const p of parts) {
      const k = p.kind + ':' + p.id + ':' + (p.n || 0);
      totals.set(k, (totals.get(k) || 0) + 1);
    }
    const seen = new Map();
    const list = parts.map((p) => {
      const k = p.kind + ':' + p.id + ':' + (p.n || 0);
      const copyIndex = (seen.get(k) || 0) + 1;
      seen.set(k, copyIndex);
      const copyTotal = totals.get(k) || 1;

      const owner = findOwner(frames, p.uid);
      const isThisSlot = Boolean(
        curFrame &&
        owner &&
        owner.frame.id === curFrame.id &&
        owner.slot === curSlot &&
        (curSlot !== 'mod' || (curModIndex !== undefined && owner.modIndex === curModIndex))
      );
      const isThisFrame = Boolean(curFrame && owner && owner.frame.id === curFrame.id);
      const status = isThisSlot ? 'thisSlot' : isThisFrame ? 'thisFrame' : !owner ? 'free' : 'otherFrame';
      const rank = status === 'thisSlot' ? 0 : status === 'thisFrame' ? 1 : status === 'free' ? 2 : 3;

      return {
        part: p,
        owner,
        status,
        rank,
        locationText: ownerDetail(frames, p.uid),
        copyIndex,
        copyTotal,
      };
    });

    list.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (b.part.tier !== a.part.tier) return b.part.tier - a.part.tier;
      const ka = a.part.id + ':' + (a.part.n || 0);
      const kb = b.part.id + ':' + (b.part.n || 0);
      if (ka !== kb) return ka.localeCompare(kb);
      return a.copyIndex - b.copyIndex;
    });
    return list;
  }

  function slotWantsKind(slot) {
    return ({
      c: 'cond',
      branch: 'branch',
      mod: 'mod',
      e: 'effect',
      altE: 'effect',
      n: 'count',
    })[slot] || 'cond';
  }

  function readSlotUid(frame, slot, modIndex) {
    if (!frame) return null;
    if (slot === 'mod') return frame.mods && modIndex != null ? (frame.mods[modIndex] || null) : null;
    return frame[slot] || null;
  }

  function writeSlotUid(frame, slot, u, modIndex) {
    if (!frame) return;
    if (slot === 'mod') {
      frame.mods = frame.mods || [];
      if (modIndex != null && modIndex >= 0 && modIndex < frame.mods.length) {
        if (u) frame.mods[modIndex] = u;
        else frame.mods.splice(modIndex, 1);
      } else if (u) {
        frame.mods.push(u);
      }
      return;
    }
    frame[slot] = u;
  }

  function markEdited() {
    if (FW.Game && FW.Game.started) {
      FW.Game.editCount = (FW.Game.editCount || 0) + 1;
      if (FW.Game.onTutorialEvent) FW.Game.onTutorialEvent('assemble');
      if (FW.Game.checkAutopilotFromFrames) FW.Game.checkAutopilotFromFrames();
    }
  }

  function assign(frames, frame, slot, u, inv, modIndex) {
    const p = byUid(inv, u);
    if (!p) return { ok:false, reason:'部件不存在' };
    const want = slotWantsKind(slot);
    if (p.kind !== want) return { ok:false, reason:'槽位需要「' + kindLabel(want) + '」' };

    const owner = findOwner(frames, u);
    const oldUid = readSlotUid(frame, slot, modIndex);

    if (owner && owner.frame.id === frame.id) {
      if (owner.slot === slot && (slot !== 'mod' || owner.modIndex === modIndex)) {
        return { ok:false, reason:'已装配于该槽位' };
      }
    }

    const isAddingNewBlock = !oldUid && (!owner || owner.frame.id !== frame.id);
    const cap = frame.slotCap || defaultSlotCap();
    if (isAddingNewBlock && usedSlots(frame) >= cap) {
      return { ok:false, reason:'本框语法槽已满 (' + usedSlots(frame) + '/' + cap + ')，请先卸载算子或购买扩容' };
    }

    if (owner) {
      if (owner.slot === 'mod' && !oldUid) {
        owner.frame.mods.splice(owner.modIndex, 1);
      } else {
        writeSlotUid(owner.frame, owner.slot, oldUid, owner.modIndex);
      }
    }
    writeSlotUid(frame, slot, u, modIndex);

    markEdited();
    recalcAll(frames, inv);
    if (owner) Audio.play('swap'); else Audio.play('ui');
    return {
      ok:true,
      swapped:!!owner,
      withFrame: owner ? owner.frame : null,
      withSlot: owner ? owner.slot : null,
      oldUid,
    };
  }

  function unequipSlot(frames, frame, slot, inv, modIndex) {
    if (!frame) return false;
    if (slot === 'c' || slot === 'e' || slot === 'n') return false;
    if (slot === 'mod') {
      if (!frame.mods || modIndex == null || modIndex < 0 || modIndex >= frame.mods.length) return false;
      frame.mods.splice(modIndex, 1);
    } else if (frame[slot]) {
      frame[slot] = null;
    } else return false;
    markEdited();
    recalcAll(frames, inv);
    Audio.play('ui');
    return true;
  }

  function unequipAllOptional(frames, frame, inv) {
    if (!frame) return 0;
    const count = (frame.branch ? 1 : 0) + (frame.altE ? 1 : 0) + (frame.mods ? frame.mods.length : 0);
    if (!count) return 0;
    frame.branch = null;
    frame.altE = null;
    frame.mods = [];
    markEdited();
    recalcAll(frames, inv);
    Audio.play('ui');
    return count;
  }

  function addSlotCap(frames, inv, delta, frameId) {
    let upgraded = 0;
    for (const f of frames) {
      if (frameId != null && f.id !== frameId) continue;
      f.slotCap = (f.slotCap || defaultSlotCap()) + (delta || 1);
      recalc(f, inv);
      upgraded++;
    }
    return upgraded;
  }

  function addPart(inv, p) {
    if (inv.parts.length >= CFG.INV_LIMIT) return false;
    inv.parts.push(p); inv.map.set(p.uid, p); return true;
  }

  function newInventory(rng, t) {
    const inv = { parts: [], map: new Map() };
    const fixed = [
      makePart('cond',   'timer', 1),
      makePart('effect', 'verse_frost', 1),
      makePart('count',  'count', 1, 2),
      makePart('mod',    'idiom_flash', 1),
      makePart('cond',   'hit', 1),
      makePart('effect', 'chain', 1),
      makePart('count',  'count', 1, 1),
      makePart('mod',    'mod_volt', 1),
      makePart('branch', 'if_crowd', 1),
      makePart('branch', 'if_lowhp', 1),
      makePart('mod',    'idiom_stars', 1),
      makePart('mod',    'mod_ember', 1),
      makePart('mod',    'mod_tide', 1),
      makePart('effect', 'volley', 1),
      makePart('effect', 'nova', 1),
      makePart('effect', 'heal', 0),
      makePart('effect', 'shield', 1),
      makePart('effect', 'verse_tide', 1),
      makePart('cond',   'kill', 0),
      makePart('cond',   'near', 2),
      makePart('cond',   'react', 1),
      makePart('count',  'count', 2, 3),
      makePart('count',  'count', 0, 1),
    ];
    for (const p of fixed) addPart(inv, p);
    void rng; void t;
    return inv;
  }

  function newFrames(inv) {
    const frames = [];
    const cap = defaultSlotCap();
    const startCount = CFG.START_FRAMES + ((FW.Meta && FW.Meta.startFrameBonus) ? FW.Meta.startFrameBonus() : 0);
    for (let i = 0; i < Math.min(CFG.MAX_FRAMES, startCount); i++) frames.push(makeFrame(i, cap));
    frames[0].c = inv.parts[0].uid;
    frames[0].e = inv.parts[1].uid;
    frames[0].n = inv.parts[2].uid;
    frames[0].mods = [inv.parts[3].uid];

    if (frames[1]) {
      frames[1].c = inv.parts[4].uid;
      frames[1].e = inv.parts[5].uid;
      frames[1].n = inv.parts[6].uid;
      frames[1].mods = [inv.parts[7].uid];
    }
    if (frames[2]) {
      frames[2].c = inv.parts[19].uid;
      frames[2].e = inv.parts[14].uid;
      frames[2].n = inv.parts[21].uid;
    }
    recalcAll(frames, inv);
    return frames;
  }

  /* ★ 主线预配置规则底座构建器（Ch 01～06 开航自动按当前剧情进度预配成型框，并留出余量与备用零件供随手调整） */
  function buildPreconfiguredLoadout(prebuildSpec, stageOrder) {
    if (!prebuildSpec || !Array.isArray(prebuildSpec.frames) || !prebuildSpec.frames.length) {
      const inv = newInventory(null, 0);
      return { inv, frames: newFrames(inv) };
    }
    const inv = { parts: [], map: new Map() };
    const cap = defaultSlotCap();
    const baseTier = stageOrder >= 11 ? 3 : stageOrder >= 5 ? 2 : 1;
    const preFrames = prebuildSpec.frames;
    const desiredCount = Math.max(
      preFrames.length,
      CFG.START_FRAMES + ((FW.Meta && FW.Meta.startFrameBonus) ? FW.Meta.startFrameBonus() : 0)
    );
    const frames = [];
    for (let i = 0; i < Math.min(CFG.MAX_FRAMES, desiredCount); i++) {
      frames.push(makeFrame(i, cap));
    }

    for (let i = 0; i < preFrames.length && i < frames.length; i++) {
      const spec = preFrames[i];
      const f = frames[i];
      const cp = makePart('cond', spec.c || 'timer', baseTier);
      const ep = makePart('effect', spec.e || 'volley', baseTier);
      const np = makePart('count', 'count', baseTier, spec.n || 2);
      addPart(inv, cp); addPart(inv, ep); addPart(inv, np);
      f.c = cp.uid; f.e = ep.uid; f.n = np.uid;

      if (spec.branch) {
        const bp = makePart('branch', spec.branch, baseTier);
        addPart(inv, bp);
        f.branch = bp.uid;
      }
      if (spec.altE) {
        const ap = makePart('effect', spec.altE, baseTier);
        addPart(inv, ap);
        f.altE = ap.uid;
      }
      f.mods = [];
      for (const mid of (spec.mods || [])) {
        const mp = makePart('mod', mid, baseTier);
        addPart(inv, mp);
        f.mods.push(mp.uid);
      }
    }

    // Add curated extras for mid-run tuning & puzzle/counter adjustments
    for (const ex of (prebuildSpec.extras || [])) {
      const p = makePart(ex.kind, ex.id || 'count', ex.tier != null ? ex.tier : baseTier, ex.n);
      addPart(inv, p);
    }

    // Standard backup toolkit parts
    const stdExtras = [
      makePart('cond', 'near', baseTier),
      makePart('cond', 'react', baseTier),
      makePart('cond', 'dash', baseTier),
      makePart('effect', 'shield', baseTier),
      makePart('effect', 'heal', Math.max(0, baseTier - 1)),
      makePart('count', 'count', baseTier, 3),
    ];
    for (const p of stdExtras) addPart(inv, p);

    // Populate any leftover extra frame unlocked by permanent meta talent
    for (let i = preFrames.length; i < frames.length; i++) {
      const f = frames[i];
      const fc = inv.parts.find(p => p.kind === 'cond' && !findOwner(frames, p.uid));
      const fe = inv.parts.find(p => p.kind === 'effect' && !findOwner(frames, p.uid));
      const fn = inv.parts.find(p => p.kind === 'count' && !findOwner(frames, p.uid));
      if (fc && fe && fn) {
        f.c = fc.uid; f.e = fe.uid; f.n = fn.uid;
      }
    }

    recalcAll(frames, inv);
    return { inv, frames };
  }

  function addFrame(frames, inv, maxFramesLimit) {
    const limit = maxFramesLimit || (FW.Game && FW.Game.maxFrames) || CFG.MAX_FRAMES;
    if (frames.length >= limit) return null;
    const f = makeFrame(frames.length, defaultSlotCap());
    const free = k => inv.parts.find(p => p.kind === k && !findOwner(frames, p.uid));
    const pick = k => free(k) || (() => { const p = randomPart(FW.Game.rng, FW.Game.time, { kind:k }); addPart(inv, p); return p; })();
    f.c = pick('cond').uid; f.e = pick('effect').uid; f.n = pick('count').uid;
    frames.push(f); recalc(f, inv);
    return f;
  }

  function serialize(frames, inv) {
    return {
      parts: inv.parts.map(p => ({ uid:p.uid, kind:p.kind, id:p.id, tier:p.tier, n:p.n })),
      frames: frames.map(f => ({
        id:f.id, c:f.c, branch:f.branch || null, mods:(f.mods || []).slice(),
        e:f.e, altE:f.altE || null, n:f.n, slotCap: f.slotCap || defaultSlotCap(),
        clock:f.clock, tally:f.tally, fires:f.fires,
      })),
    };
  }

  function deserialize(s) {
    const inv = { parts: [], map: new Map() };
    for (const p of (s.parts || [])) {
      const q = { uid:p.uid, kind:p.kind, id:p.id, tier:p.tier, n:p.n };
      inv.parts.push(q); inv.map.set(q.uid, q);
    }
    const frames = (s.frames || []).map(o => {
      const f = makeFrame(o.id, o.slotCap || defaultSlotCap());
      f.c = o.c; f.branch = o.branch || null;
      f.mods = Array.isArray(o.mods) ? o.mods.slice() : [];
      f.e = o.e; f.altE = o.altE || null; f.n = o.n;
      f.clock = o.clock || 0; f.tally = o.tally || 0; f.fires = o.fires || 0;
      return f;
    });
    recalcAll(frames, inv);
    return { inv, frames };
  }

  FW.Data = {
    uid, makePart, randomPart, defOf, tierName, tierColor, elementOfPart, formOfPart,
    kindLabel, label, desc, attrNote, costOf, defaultSlotCap, usedSlots,
    makeFrame, byUid, indexInv, derive, recalc, recalcAll,
    findOwner, ownerText, ownerDetail, organizeParts, slotWantsKind,
    assign, unequipSlot, unequipAllOptional, addSlotCap, addPart,
    newInventory, newFrames, buildPreconfiguredLoadout, addFrame, serialize, deserialize,
  };
})();
