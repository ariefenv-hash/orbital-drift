/* entities.js —— 角色、敌人、星核、B+互动机关、自适应膜、开普勒卫星、A16自动巡航控制与全程序化绘制。 */
(function () {
  const FW = (window.FW = window.FW || {});
  const { CFG, RNG, Audio, Effects, Data } = FW;
  const { clamp } = RNG;

  const TAU = Math.PI * 2;

  function makePlayer() {
    const P = CFG.PLAYER;
    return {
      x: 0, y: 0, vx: 0, vy: 0,
      hp: P.hp, hpMax: P.hpMax, shield: 0, radius: P.radius,
      speed: P.speed, fireInterval: P.fireInterval, bulletDmg: P.bulletDmg, bulletSpeed: P.bulletSpeed,
      dashT: 0, dashCd: 0, iframe: 0, dashX: 1, dashY: 0,
      hasteT: 0, hasteAmt: 0, fireAcc: 0, aimX: 1, aimY: 0,
      infusedElem: null, infusedShots: 0,
      statLv: { hp:0, speed:0, dmg:0, rate:0, charge:0, pickup:0 },
      chargeBonus: 0, pickupBonus: 0, moveDistAcc: 0,
      pct: {
        rulePower: 0, reactDmg: 0, critRate: 0, critDmg: 0,
        chargeRate: 0, fireRate: 0, bulletDmg: 0, shieldEff: 0,
        dashCdr: 0, crystalGain: 0, moveSpeed: 0,
      },
      trail: [],
    };
  }

  function fx(game, x, y, o) {
    if (FW.reduced && Math.random() > 0.12) return;
    if (game.particles.length > 420) return;
    game.particles.push({
      x, y, vx: o.vx || 0, vy: o.vy || 0,
      life: o.life || 0.45, max: o.life || 0.45,
      r: o.r || 2.5, color: o.color || '#a8e6ff', grav: o.grav || 0,
    });
  }
  function ring(game, x, y, o) {
    if (FW.reduced && o.soft) return;
    game.rings.push({ x, y, r0:o.r0 || 6, r1:o.r1 || 80, life:o.life || 0.4,
      max:o.life || 0.4, color:o.color || '#8fd3e8', width:o.width || 2, soft:!!o.soft });
  }
  function floatText(game, x, y, text, color) {
    if (game.floats.length > 60) return;
    game.floats.push({ x, y, text, color: color || '#dcefff', life:0.7, max:0.7 });
  }
  function shake(game, v) { if (!FW.reduced) game.shake = Math.max(game.shake, v); }
  function flash(game, v) { if (!FW.reduced) game.flash = Math.max(game.flash, v); }

  function nearestEnemy(game, x, y, maxR) {
    let best = null, bd = (maxR || Infinity) ** 2;
    for (const e of game.enemies) {
      if (e.dead) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  function visibleEnemyColor(hex) {
    const H = FW.HCT, ground = CV().groundBase || '#090F10';
    if (!H || !H.contrastRatioHex || !hex) return hex;
    try {
      if (H.contrastRatioHex(ground, hex) >= 4.5) return hex;
      const h = H.Hct.fromInt(H.argbFromHex(hex));
      const goDark = h.tone >= 50;
      for (let k = 1; k <= 12; k++) {
        const tone = goDark ? Math.max(3, h.tone - 7 * k) : Math.min(98, h.tone + 7 * k);
        const cand = H.hexFromArgb(H.solveHctToInt(h.hue, Math.min(h.chroma, 36), tone));
        if (H.contrastRatioHex(ground, cand) >= 4.5) return cand;
      }
      return H.hexFromArgb(H.solveHctToInt(h.hue, 0, goDark ? 6 : 96));
    } catch (err) { return hex; }
  }

  function spawnEnemy(game, def, x, y, opt) {
    opt = opt || {};
    const s = CFG.scale(game.time);
    const boss = !!opt.boss;
    const calmMul = (!boss && game.stageMod && game.stageMod.calmAggroMul) ? game.stageMod.calmAggroMul : 1;
    const hp = boss ? opt.hp : Math.round(def.hp * s.hp);
    const e = {
      def, boss, name: boss ? opt.name : def.name,
      x, y, vx:0, vy:0, r: boss ? 34 : def.r,
      hp, hpMax: hp,
      speed: (boss ? CFG.BOSS_SPEED : def.speed) * (boss ? (opt.isPoiseDuel ? 0.68 : Math.min(CFG.BALANCE.bossSpdCap, s.spd)) : s.spd * calmMul),
      dmg: (boss ? CFG.BOSS_DMG : def.dmg) * s.dmg * (boss ? (opt.isPoiseDuel ? 0.72 : 1) : calmMul),
      shard: boss ? CFG.BALANCE.bossShard : def.shard,
      color: boss ? (CV().boss || '#F0B47A')
        : visibleEnemyColor((CV().enemy && CV().enemy[Math.max(0, CFG.ENEMIES.indexOf(def)) % CV().enemy.length]) || def.color),
      shape: boss ? 'crown' : def.shape,
      family: boss ? 'core' : (def.family || 'drift'),
      glyph: boss ? 'crown' : (def.glyph || def.shape),
      motion: boss ? 'pulse' : (def.motion || 'spin'),
      label: boss ? '星核' : (def.label || def.name),
      slowBehavior: def.slowBehavior || null,
      isPoiseDuel: !!opt.isPoiseDuel,
      poiseSealsMax: opt.poiseSeals || 3,
      poiseSealsLeft: opt.poiseSeals || 3,
      born: game.time, phase: game.rng.next() * TAU,
      ranged: !!def.ranged, range: def.range || 0,
      shootCd: game.rng.range(CFG.BALANCE.archerInitCdMin, CFG.BALANCE.archerInitCdMax),
      waveAcc: 0, slow: 0, knockX:0, knockY:0, hitFlash:0, dead:false, bossK: opt.bossK || 0,
      adaptEnabled: !!(opt.adaptEnabled || (game.stageMod && game.stageMod.adaptiveMembrane)),
      adaptElem: null, lastHitElem: null, adaptStreak: 0,
    };
    game.enemies.push(e);
    return e;
  }

  function spawnRingPos(game) {
    const a = game.rng.next() * TAU;
    const B = CFG.BALANCE;
    const rx = game.view.w / 2 + B.spawnEdgeMin + game.rng.next() * B.spawnEdgeVar;
    const ry = game.view.h / 2 + B.spawnEdgeMin + game.rng.next() * B.spawnEdgeVar;
    return { x: game.player.x + Math.cos(a) * rx, y: game.player.y + Math.sin(a) * ry };
  }

  function spawnBoss(game, k, overrideOpt) {
    overrideOpt = overrideOpt || {};
    const p = spawnRingPos(game);
    const bossName = overrideOpt.name || CFG.bossName(k);
    const bossHp = overrideOpt.hp || CFG.bossHp(k, game.time);
    const e = spawnEnemy(game, CFG.ENEMIES[0], p.x, p.y, {
      boss:true, hp: bossHp, name: bossName, bossK:k,
      adaptEnabled: overrideOpt.adaptEnabled,
      isPoiseDuel: overrideOpt.isPoiseDuel,
      poiseSeals: overrideOpt.poiseSeals,
    });
    game.bossAlive++;
    ring(game, p.x, p.y, { r0:10, r1:220, life:0.9, color:'#f0b47a', width:3 });
    flash(game, 0.32); shake(game, overrideOpt.isPoiseDuel ? 4 : 8);
    Audio.play('boss');
    Effects.emit(game, 'boss', { boss:e, k });
    game.addLog((overrideOpt.isPoiseDuel ? '雅弈守望「' : '星核「') + e.name + '」现身', 'boss');
    game.toast((overrideOpt.isPoiseDuel ? '雅弈对弈 · ' : '星核登场 · ') + e.name);
    return e;
  }

  function resolvePhase(game) {
    if (!CFG.resolveElemPhase) return null;
    let biomeIdx = 0;
    const st = game.stageId && CFG.stageDef ? CFG.stageDef(game.stageId) : null;
    if (st && typeof st.biomeIndex === 'number') {
      biomeIdx = st.biomeIndex;
    } else if (FW.World && FW.World.biomeAt && game.player) {
      const b = FW.World.biomeAt(game.player.x, game.player.y);
      const idx = CFG.BIOMES ? CFG.BIOMES.indexOf(b) : -1;
      if (idx >= 0) biomeIdx = idx;
    }
    return CFG.resolveElemPhase(game.elemHeat || 0, biomeIdx);
  }

  function spawnResidue(game, x, y, elementId, baseDmg, opt) {
    const spec = CFG.RESIDUE_SPECS && CFG.RESIDUE_SPECS[elementId];
    if (!spec || !game.zones || game.zones.length >= 28) return;
    const zLife = spec.life * (game.sectorMotif === 'echo_sector' ? 1.35 : 1) * (1 + ((opt && opt.zoneLifeBonus) || 0));
    game.zones.push({
      x, y,
      r: spec.r,
      life: zLife,
      max: zLife,
      tick: 0,
      dmg: Math.max(4, baseDmg * spec.dmgRatio),
      element: elementId,
      color: spec.color,
      slow: spec.slow || 0,
      stun: spec.stun || 0,
      pullStrength: spec.pull || 0,
      isResidue: true,
      noElem: true,
    });
    if (FW.UI && FW.UI.pushInterlude) FW.UI.pushInterlude('residue_echo');
  }

  function grantShield(game, amt) {
    const p = game.player;
    const motifMul = game.sectorMotif === 'mirror_volume' ? 1.30 : 1;
    const phase = resolvePhase(game);
    const phaseShieldMul = phase && phase.shieldMul ? phase.shieldMul : 1;
    const hasPhaseBoost = (game.frames || []).some(f => f.cache && f.cache.ready && f.cache.modifiers && f.cache.modifiers.phaseBoost);
    const effMul = (1 + ((p.pct && p.pct.shieldEff) || 0)) * motifMul * phaseShieldMul * (hasPhaseBoost ? 1.06 : 1);
    const maxCap = Math.round(CFG.PLAYER.shieldMax * (1 + ((p.pct && p.pct.shieldEff) || 0) * 0.68));
    const before = p.shield;
    p.shield = Math.min(maxCap, p.shield + amt * effMul);
    const added = p.shield - before;
    if (added > 0.3) Effects.emit(game, 'shield', { delta: added });
    return added;
  }

  function applyElement(game, e, elementId, baseDmg, opt) {
    if (!e || e.dead || !elementId) return;
    opt = opt || {};
    const elem = CFG.element(elementId);
    if (!elem) return;

    const prevPhase = resolvePhase(game);
    const heatMul = (game.stageMod && game.stageMod.slowHeatMul) ? game.stageMod.slowHeatMul : 1;
    game.elemHeat = Math.min(100, (game.elemHeat || 0) + (opt.phaseBoost ? 13 : 9) * heatMul);
    const nextPhase = resolvePhase(game);
    if (prevPhase && nextPhase && prevPhase.id !== nextPhase.id) {
      if (FW.UI && FW.UI.pushInterlude) {
        if (nextPhase.id === 'flowing') FW.UI.pushInterlude('phase_flow');
        else if (nextPhase.id === 'blazing') FW.UI.pushInterlude('phase_blaze');
      }
      if (game.onVol2Harmony) game.onVol2Harmony('phase', nextPhase.id);
    }

    if (elementId === 'frost') {
      e.slow = Math.max(e.slow || 0, 2.2);
    } else if (elementId === 'ember') {
      e.burnT = 2.4;
      e.burnAcc = 0;
      e.burnDps = Math.max(e.burnDps || 0, Math.max(3, baseDmg * 0.42));
    } else if (elementId === 'volt') {
      e.stunT = Math.max(e.stunT || 0, 0.25);
    } else if (elementId === 'tide') {
      const dx = game.player.x - e.x, dy = game.player.y - e.y, d = Math.hypot(dx, dy) || 1;
      if (d > 50 && d < 260) { e.x += (dx / d) * 10; e.y += (dy / d) * 10; }
      grantShield(game, 1.4);
    }

    const IS = CFG.INERT_SPEC || { inertDuration: 1.1, shieldBonus: 4, shatterRatio: 0.40 };
    const pol = opt.polarity || '+';
    if ((e.inertT || 0) > 0) {
      if (elementId === 'astral' || opt.armorBreak || opt.inertBreaker) {
        e.inertT = 0;
        floatText(game, e.x, e.y - e.r - 22, '破惰!', '#FFD678');
        if (FW.UI && FW.UI.pushInterlude) FW.UI.pushInterlude('inert_shatter');
        damageEnemy(game, e, Math.max(8, baseDmg) * (IS.shatterRatio || 0.40), {
          color: '#FFD678',
          armorBreak: true,
        });
      } else {
        grantShield(game, IS.shieldBonus || 4);
      }
      return;
    }

    const AP = CFG.ELEM_POLARITIES;
    if (AP && e.elem && e.elem === elementId && e.elemPol && e.elemPol !== pol && (e.reactCd || 0) <= 0) {
      const pctReactBonus = 1 + ((game.player.pct && game.player.pct.reactDmg) || 0) * 0.5;
      const anDmg = Math.max(10, baseDmg) * (AP.annihilationMult || 1.48) * pctReactBonus;
      e.elem = null;
      e.elemPol = null;
      e.elemT = 0;
      e.reactCd = 0.24;
      e.inertT = opt.inertBreaker ? 0 : (IS.inertDuration || 1.1);
      for (const f of game.frames || []) {
        if (f.cache && f.cache.ready && f.cache.cond.kind === 'clock') {
          f.clock += AP.annihilationRefund || 0.30;
        }
      }
      ring(game, e.x, e.y, { r0: 6, r1: 86, life: 0.36, color: AP.annihilationColor || '#FFE8B8', width: 2.6 });
      floatText(game, e.x, e.y - e.r - 18, (AP.annihilationName || '湮灭') + '!', AP.annihilationColor || '#FFE8B8');
      spawnResidue(game, e.x, e.y, elementId, Math.max(8, baseDmg), opt);
      Effects.emit(game, 'react', { reaction: { id: 'annihilation', name: AP.annihilationName || '湮灭' }, enemy: e });
      damageEnemy(game, e, anDmg, { color: AP.annihilationColor || '#FFE8B8', armorBreak: true });
      return;
    }

    if (e.elem && e.elem !== elementId && (e.reactCd || 0) <= 0) {
      const rx = CFG.reactionBetween(e.elem, elementId);
      e.elem = null;
      e.elemPol = null;
      e.elemT = 0;
      e.reactCd = 0.24;
      e.inertT = opt.inertBreaker ? 0 : (IS.inertDuration || 1.1) * 0.65;
      if (e.adaptElem) {
        e.adaptElem = null;
        e.adaptStreak = 0;
        floatText(game, e.x, e.y - e.r - 30, '破除适应膜!', '#FFD678');
      }
      spawnResidue(game, e.x, e.y, elementId, Math.max(8, baseDmg), opt);
      if (rx) {
        game.reactions = (game.reactions || 0) + 1;
        game.nodeReactions = (game.nodeReactions || 0) + 1;
        const metaBonus = (FW.Meta && FW.Meta.reactionBonusMul) ? FW.Meta.reactionBonusMul() : 1;
        const stageBonus = (game.stageMod && game.stageMod.reactMul) ? game.stageMod.reactMul : 1;
        const pctReactBonus = 1 + ((game.player.pct && game.player.pct.reactDmg) || 0);
        const rxDmg = Math.max(8, baseDmg) * rx.mult * metaBonus * stageBonus * pctReactBonus;

        ring(game, e.x, e.y, { r0:6, r1:92, life:0.38, color:rx.color, width:2.5 });
        floatText(game, e.x, e.y - e.r - 16, rx.name + '!', rx.color);
        Effects.emit(game, 'react', { reaction: rx, enemy: e });
        if (game.onReactionEvent) game.onReactionEvent(rx, e);

        switch (rx.id) {
          case 'superconduct': {
            e.fragileT = 4.0;
            for (const o of game.enemies) {
              if (!o.dead && (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < 96 * 96) {
                o.fragileT = 4.0;
                damageEnemy(game, o, rxDmg * 0.65, { color: rx.color });
              }
            }
            break;
          }
          case 'thermalshock': {
            for (const o of game.enemies) {
              if (!o.dead && (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < 110 * 110) {
                damageEnemy(game, o, rxDmg * 0.85, { color: rx.color });
              }
            }
            break;
          }
          case 'electrocharge': {
            let jumps = 0;
            for (const o of game.enemies) {
              if (o !== e && !o.dead && (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < 165 * 165) {
                game.chains.push({ x1:e.x, y1:e.y, x2:o.x, y2:o.y, life:0.25, max:0.25, color: rx.color });
                damageEnemy(game, o, rxDmg * 0.62, { color: rx.color });
                if (++jumps >= 3) break;
              }
            }
            grantShield(game, 5);
            break;
          }
          case 'solarflare': {
            e.knockX += (e.x - game.player.x) * 0.6;
            e.knockY += (e.y - game.player.y) * 0.6;
            damageEnemy(game, e, rxDmg, { color: rx.color });
            break;
          }
          case 'lunarburst': {
            for (const f of game.frames) {
              if (f.cache && f.cache.ready && f.cache.cond.kind === 'clock') f.clock += 0.4;
            }
            game.player.hp = Math.min(game.player.hpMax, game.player.hp + 5);
            damageEnemy(game, e, rxDmg * 0.72, { color: rx.color });
            break;
          }
          case 'frosttide': {
            for (const o of game.enemies) {
              if (o.dead) continue;
              const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy) || 1;
              if (d < 120) {
                o.x += (dx / d) * Math.min(d * 0.45, 36);
                o.y += (dy / d) * Math.min(d * 0.45, 36);
                o.slow = Math.max(o.slow || 0, 2.8);
                o.stunT = Math.max(o.stunT || 0, 0.8);
                damageEnemy(game, o, rxDmg * 0.68, { color: rx.color });
              }
            }
            grantShield(game, 4);
            break;
          }
          case 'frostprism': {
            damageEnemy(game, e, rxDmg * 1.15, { color: rx.color, forceCrit: true, armorBreak: true });
            ring(game, e.x, e.y, { r0:12, r1:115, life:0.34, color: rx.color, width:2 });
            break;
          }
          case 'overload': {
            shake(game, 3.5);
            for (const o of game.enemies) {
              if (o.dead) continue;
              const dx = o.x - e.x, dy = o.y - e.y, d = Math.hypot(dx, dy) || 1;
              if (d < 125) {
                o.stunT = Math.max(o.stunT || 0, 0.65);
                o.knockX += (dx / d) * 130;
                o.knockY += (dy / d) * 130;
                damageEnemy(game, o, rxDmg * 0.82, { color: rx.color });
              }
            }
            break;
          }
          case 'steammist': {
            if (game.zones && game.zones.length < 28) {
              const zLife = 3.0 * (game.sectorMotif === 'echo_sector' ? 1.35 : 1);
              game.zones.push({ x:e.x, y:e.y, r:88, life:zLife, max:zLife, tick:0, dmg:rxDmg * 0.32, element:'ember', color: rx.color });
            }
            game.player.hp = Math.min(game.player.hpMax, game.player.hp + 4);
            grantShield(game, 4);
            damageEnemy(game, e, rxDmg * 0.65, { color: rx.color });
            break;
          }
          case 'astrostorm': {
            game.chains.push({ x1:e.x, y1:e.y - 160, x2:e.x, y2:e.y, life:0.32, max:0.32, color: rx.color });
            game.player.dashCd = Math.max(0, game.player.dashCd - 0.45);
            for (const f of game.frames) {
              if (f.cache && f.cache.ready && f.cache.cond.kind === 'clock') f.clock += 0.30;
            }
            damageEnemy(game, e, rxDmg * 0.96, { color: rx.color, armorBreak: true });
            break;
          }
          default:
            damageEnemy(game, e, rxDmg * 0.75, { color: rx.color });
        }
      }
      return;
    }

    e.elem = elementId;
    e.elemPol = pol;
    e.elemT = 6.5;
  }

  function bullet(game, x, y, dx, dy, speed, dmg, opt) {
    opt = opt || {};
    game.bullets.push({
      x, y, vx: dx * speed, vy: dy * speed, dmg,
      r: opt.r || 4, pierce: opt.pierce || 0, life: opt.life || 1.5,
      color: opt.color || '#a8e6ff', rule: !!opt.rule, hits: new Set(),
      element: opt.element || null,
      polarity: opt.polarity || '+',
      phaseBoost: !!opt.phaseBoost,
      inertBreaker: !!opt.inertBreaker,
      rangeDamageBonus: opt.rangeDamageBonus || 0,
      shieldLeech: opt.shieldLeech || 0,
      forceCrit: !!opt.forceCrit,
      armorBreak: !!opt.armorBreak,
      originX: opt.originX || x,
      originY: opt.originY || y,
    });
  }

  function damageEnemy(game, e, dmg, opt) {
    if (e.dead) return;
    opt = opt || {};
    let finalDmg = dmg;
    if (e.fragileT > 0) finalDmg *= 1.30;
    if (opt.armorBreak && (e.boss || e.shape === 'oct' || e.shape === 'hex' || e.adaptElem)) {
      finalDmg *= 1.45;
    }
    // Dynamic Adaptive Membrane (Ch6)
    if (e.adaptEnabled && opt.element) {
      if (e.adaptElem && e.adaptElem === opt.element && opt.element !== 'astral' && !opt.armorBreak) {
        finalDmg *= 0.28;
        if (!FW.reduced && Math.random() < 0.35) floatText(game, e.x, e.y - e.r - 18, '适应减伤', '#8B98A5');
      } else if (e.adaptElem && e.adaptElem !== opt.element) {
        e.adaptElem = null;
        e.adaptStreak = 0;
        finalDmg *= 1.25;
        floatText(game, e.x, e.y - e.r - 18, '打破适应!', '#FFD678');
      } else {
        if (e.lastHitElem === opt.element) {
          e.adaptStreak = (e.adaptStreak || 0) + 1;
          if (e.adaptStreak >= 3) e.adaptElem = opt.element;
        } else {
          e.lastHitElem = opt.element;
          e.adaptStreak = 1;
        }
      }
    }

    const pct = game.player && game.player.pct ? game.player.pct : {};
    const critChance = (pct.critRate || 0) + (opt.element === 'astral' ? 0.22 : 0) + (opt.bilingualCrit ? 0.14 : 0);
    if (opt.forceCrit || (critChance > 0 && game.rng.next() < critChance)) {
      const biBonus = (game.sectorMotif === 'bilingual_beacon' && (opt.element === 'astral' || opt.bilingualCrit)) ? 0.25 : 0;
      finalDmg *= 1.55 + (pct.critDmg || 0) + biBonus;
      Effects.emit(game, 'crit', { enemy: e });
      if (game.sectorMotif === 'bilingual_beacon') {
        game.bilingualCritCount = (game.bilingualCritCount || 0) + 1;
        if (game.bilingualCritCount % 5 === 0) game.crystals = (game.crystals || 0) + 1;
      }
    }
    /* 星核单次受击上限：高词条爆发不得一发击穿，必须经历多次有效命中 */
    if (e.boss && CFG.BALANCE.bossHitCapRatio > 0) {
      const cap = Math.max(24, Math.min(
        e.hpMax * CFG.BALANCE.bossHitCapRatio,
        CFG.BALANCE.bossHitCapAbs || 55
      ));
      if (finalDmg > cap) finalDmg = cap;
    }
    e.hp -= finalDmg;
    e.hitFlash = 0.20;
    /* 战役星核 70% / 35% 血量分段机制：换招震波、护印提示与召唤伴飞 */
    if (e.boss && !e.isPoiseDuel && e.hp > 0) {
      const frac = e.hp / Math.max(1, e.hpMax);
      const curPhase = e.bossPhase || 1;
      if (curPhase < 2 && frac <= 0.70) {
        e.bossPhase = 2;
        e.waveAcc = 3.6;
        ring(game, e.x, e.y, { r0: 14, r1: 190, life: 0.55, color: '#FFD678', width: 3.2 });
        floatText(game, e.x, e.y - e.r - 34, '二相 · 护印转换', '#FFD678');
        shake(game, 5);
        const addDef = CFG.ENEMIES.find(x => x.id === 'wisp') || CFG.ENEMIES[0];
        if (addDef && game.enemies.length < CFG.BALANCE.enemyCap - 2) {
          for (let k = 0; k < 2; k++) {
            const ang = Math.atan2(game.player.y - e.y, game.player.x - e.x) + (k === 0 ? -0.9 : 0.9);
            spawnEnemy(game, addDef, e.x + Math.cos(ang) * 70, e.y + Math.sin(ang) * 70);
          }
        }
        if (FW.UI && FW.UI.pushLog) FW.UI.pushLog(`「${e.name}」进入二相，释放护印震波并唤来随航机`, 'boss');
      } else if (curPhase < 3 && frac <= 0.35) {
        e.bossPhase = 3;
        e.waveAcc = 4.0;
        e.speed = (e.speed || 50) * 1.18;
        ring(game, e.x, e.y, { r0: 18, r1: 240, life: 0.62, color: '#FF9A62', width: 3.6 });
        floatText(game, e.x, e.y - e.r - 34, '终相 · 炉芯过载', '#FF9A62');
        shake(game, 7);
        const addDef = CFG.ENEMIES.find(x => x.id === 'comet') || CFG.ENEMIES[0];
        if (addDef && game.enemies.length < CFG.BALANCE.enemyCap - 3) {
          for (let k = 0; k < 3; k++) {
            const ang = (k / 3) * TAU;
            spawnEnemy(game, addDef, e.x + Math.cos(ang) * 84, e.y + Math.sin(ang) * 84);
          }
        }
        if (FW.UI && FW.UI.pushLog) FW.UI.pushLog(`「${e.name}」进入终相，脉冲频率明显加快`, 'boss');
      }
    }
    if (e.def && e.def.id === 'collector' && !FW.reduced && Math.random() < 0.45) {
      fx(game, e.x, e.y, { vx:(Math.random()-0.5)*70, vy:(Math.random()-0.5)*70, life:0.55, r:2.8, color:'#FFE07D' });
    }
    if (e.def && e.def.id === 'wraith' && game.sectorMotif === 'echo_sector' && (e.echoCd || 0) <= 0) {
      e.echoCd = 2.4;
      ring(game, e.x, e.y, { r0:8, r1:44, life:0.45, color:'#C9A7FF', width:1.6, soft:true });
    }
    if (e.isPoiseDuel && e.poiseSealsLeft > 0) {
      const targetSeal = Math.max(0, Math.ceil(Math.max(0, e.hp) / Math.max(1, e.hpMax) * e.poiseSealsMax));
      if (targetSeal < e.poiseSealsLeft) {
        e.poiseSealsLeft = targetSeal;
        const broken = e.poiseSealsMax - e.poiseSealsLeft;
        ring(game, e.x, e.y, { r0:12, r1:96, life:0.45, color:'#FFD678', width:2.6 });
        floatText(game, e.x, e.y - e.r - 28, '破印 ' + broken + '/' + e.poiseSealsMax, '#FFD678');
        if (game.vol2 && game.vol2.exploreKind === 'duel_poise') {
          game.vol2.sealsBroken = broken;
          game.vol2.prog = Math.min(game.vol2.goal, broken);
        }
      }
    }
    if (opt.shieldLeech > 0) grantShield(game, Math.min(8, finalDmg * opt.shieldLeech));
    fx(game, e.x, e.y, { vx:(Math.random()-0.5)*90, vy:(Math.random()-0.5)*90,
      life:0.3, r:2.2, color: opt.color || '#cdefff' });
    if (!FW.reduced) floatText(game, e.x, e.y - e.r - 4, String(Math.round(finalDmg)), opt.color || '#dcefff');
    if (opt.element && e.hp > 0) applyElement(game, e, opt.element, finalDmg, opt);
    if (e.hp <= 0) killEnemy(game, e);
  }

  function killEnemy(game, e) {
    if (e.dead) return;
    e.dead = true;
    game.kills++;
    game.nodeKills = (game.nodeKills || 0) + 1;
    Audio.play('kill');
    ring(game, e.x, e.y, { r0:4, r1:e.boss ? 180 : 46, life:e.boss ? 0.7 : 0.35,
      color:e.boss ? '#f0b47a' : (e.color || '#8fd3e8'), width:e.boss ? 3 : 1.5 });
    shake(game, e.boss ? (e.isPoiseDuel ? 4 : 9) : 1.6);
    const B = CFG.BALANCE;
    game.drops.push({ x:e.x, y:e.y, kind:'crystal', value:e.shard, life:B.dropLife, t:0 });
    const partRate = B.dropPartBase + Math.min(B.dropPartBonusCap, game.time / B.dropPartBonusTime);
    if (e.boss || game.rng.next() < partRate) {
      const part = Data.randomPart(game.rng, game.time, {
        tier: e.boss ? clamp(CFG.MAX_TIER - 1 + (game.rng.next() < 0.5 ? 1 : 0), 0, CFG.MAX_TIER) : undefined,
        minTier: e.boss ? 2 : 0,
      });
      game.drops.push({ x:e.x + 16, y:e.y - 10, kind:'part', part, life:B.dropLife, t:0 });
    }
    if (game.rng.next() < B.dropHealRate)
      game.drops.push({ x:e.x - 14, y:e.y + 10, kind:'heal', value:B.dropHealValue, life:B.dropLife, t:0 });
    Effects.emit(game, 'kill', { enemy:e });
    if (e.boss) {
      game.bossDown++;
      game.bossAlive = Math.max(0, game.bossAlive - 1);
      game.crystals += CFG.BALANCE.bossCrystal;
      game.addLog((e.isPoiseDuel ? '完成雅弈「' : '击败星核「') + e.name + '」 +' + CFG.SCORE.boss + ' 分 / +' + CFG.BALANCE.bossCrystal + ' 星尘', 'boss');
      if (!e.isPoiseDuel) game.toast('星核伏诛 · 遗物匣开启');
      if (game.onBossDefeated) game.onBossDefeated(e);
      if (!e.isPoiseDuel && (game.mode === 'endless' || (game.curNode && game.curNode.type !== 'boss'))) {
        game.offerReward('boss');
      }
    }
    game.rewardKills++;
    if (game.rewardKills >= CFG.REWARD_KILL_STEP) {
      game.rewardKills = 0;
      if (!game.curNode || (game.curNode.type !== 'epilogue_ch6' && game.curNode.type !== 'tutorial' && game.curNode.type !== 'beacon_ch2' && !game.curNode.stayGate)) {
        game.offerReward('kills');
      }
    }
  }

  function hurtPlayer(game, dmg) {
    const p = game.player;
    if (p.iframe > 0 || game.over) return false;
    let d = dmg;
    if (p.shield > 0) {
      const a = Math.min(p.shield, d);
      p.shield -= a; d -= a;
      Effects.emit(game, 'shield', { delta: -a });
      ring(game, p.x, p.y, { r0:p.radius, r1:p.radius + 22, life:0.25, color:'#7fd4e8' });
    }
    if (d > 0) {
      p.hp -= d;
      Effects.emit(game, 'hurt', { dmg:d });
      Audio.play('hurt');
      flash(game, 0.22); shake(game, 5);
      floatText(game, p.x, p.y - 22, '-' + Math.round(d), '#f08a8a');
      if (p.hp <= 0) { p.hp = 0; game.gameOver(); }
    }
    return true;
  }

  function doDash(game) {
    const p = game.player;
    if (p.dashCd > 0 || game.over) return false;
    let mx = FW.Input.moveX, my = FW.Input.moveY;
    if (Math.abs(mx) + Math.abs(my) < 0.1) { mx = p.aimX; my = p.aimY; }
    const m = Math.hypot(mx, my) || 1;
    p.dashX = mx / m; p.dashY = my / m;
    p.dashT = CFG.PLAYER.dashTime;
    p.iframe = CFG.PLAYER.dashIFrames;
    const dashBonusMul = (game.stageMod && game.stageMod.dashCdr) ? (1 - game.stageMod.dashCdr) : 1;
    p.dashCd = CFG.PLAYER.dashCd * dashBonusMul * Math.max(0.35, 1 - ((p.pct && p.pct.dashCdr) || 0));
    Audio.play('dash');
    if (game.onTutorialEvent) game.onTutorialEvent('move_dash');
    for (let i = 0; i < 10; i++) fx(game, p.x, p.y, {
      vx:-p.dashX * 140 + (Math.random()-0.5)*60, vy:-p.dashY * 140 + (Math.random()-0.5)*60,
      life:0.35, r:3, color:'#a8e6ff' });
    return true;
  }

  /* ★ Android 16 Autopilot 导航矢量求解 */
  function computeAutopilotVector(game) {
    const p = game.player;
    const ap = game.autopilot;
    if (!ap || !ap.active) return null;

    // 6-5 Epilogue Braking Landing onto Zero Harbor Reef yellow flag
    if (ap.mode === 'epilogue') {
      const reef = (game.worldObjs || []).find(o => o.kind === 'landing_reef');
      if (!reef) return { mx: 0, my: 0 };
      const tx = reef.x, ty = reef.y - 24;
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      if (d < 8) {
        ap.phase = 'LANDED';
        return { mx: 0, my: 0 };
      }
      if (d < 120) ap.phase = 'BRAKING';
      else ap.phase = 'APPROACH';
      const spdScale = Math.min(1, d / 90);
      return { mx: (dx / d) * spdScale, my: (dy / d) * spdScale };
    }

    // Combat Autopilot: evade nearest enemy/bullet, gently orbit world objectives or pick up drops
    let ax = 0, ay = 0;
    for (const b of game.ebullets) {
      const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
      if (d < 140) { ax += (dx / d) * (1.8 * (140 - d) / 140); ay += (dy / d) * (1.8 * (140 - d) / 140); }
    }
    for (const e of game.enemies) {
      if (e.dead) continue;
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      if (d < 125) { ax += (dx / d) * (1.35 * (125 - d) / 125); ay += (dy / d) * (1.35 * (125 - d) / 125); }
    }
    // Gentle orbital cruise tangentially around nearest objective or origin (never force-enter departure_buoy)
    const obj = (game.worldObjs || []).find(o => !o.done && (o.kind === 'explore_beacon' || o.kind === 'pillar' || o.kind === 'crystal_cluster' || o.kind === 'beacon_ch2' || o.kind === 'duallock' || o.kind === 'explore_shrine'));
    if (obj) {
      const dx = obj.x - p.x, dy = obj.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (obj.kind === 'explore_beacon') {
        if (d > 48) { ax += (dx / d) * 0.78; ay += (dy / d) * 0.78; }
        else { ax += (-dy / d) * 0.28; ay += (dx / d) * 0.28; }
      } else if (d > 140) { ax += (dx / d) * 0.75; ay += (dy / d) * 0.75; }
      else { ax += (-dy / d) * 0.55; ay += (dx / d) * 0.55; }
    } else if (game.drops && game.drops.length) {
      const dr = game.drops[0];
      const dx = dr.x - p.x, dy = dr.y - p.y, d = Math.hypot(dx, dy) || 1;
      ax += (dx / d) * 0.65; ay += (dy / d) * 0.65;
    } else {
      const t = game.time * 0.75;
      ax += Math.cos(t) * 0.5; ay += Math.sin(t) * 0.5;
    }
    const m = Math.hypot(ax, ay);
    if (m < 0.05) return { mx: Math.cos(game.time) * 0.4, my: Math.sin(game.time) * 0.4 };
    return { mx: ax / Math.max(1, m), my: ay / Math.max(1, m) };
  }

  /* ★ 世界交互物件交互判定（Ch2中继 / Ch3五行柱+晶簇 / Ch4黑匣 / Ch6双锁柱 / Ch6着陆礁） */
  function hitWorldObj(game, o, elemId, dmg) {
    if (!o || o.done) return false;
    const p = game.player;
    if (o.kind === 'beacon_ch2') {
      o.elemsHit = Array.isArray(o.elemsHit) ? o.elemsHit : [];
      if (!elemId) {
        floatText(game, o.x, o.y - 34, '需要带元素招式轻触中继台', '#7FE3F5');
        return true;
      }
      if (!o.elemsHit.includes(elemId)) {
        o.elemsHit.push(elemId);
        o.charge = Math.min(100, Math.round((o.elemsHit.length / 3) * 100));
        const el = CFG.element(elemId);
        const col = el ? el.color : '#7FE3F5';
        ring(game, o.x, o.y, { r0: 12, r1: 110, life: 0.48, color: col, width: 2.6 });
        floatText(game, o.x, o.y - 36, `校频 ${o.elemsHit.length}/3 · ${el ? el.label : elemId}`, col);
        Audio.play('pickup');
        if (o.elemsHit.length >= 3 && !o.done) {
          o.done = true;
          o.charge = 100;
          Audio.play('reward');
          ring(game, o.x, o.y, { r0: 16, r1: 180, life: 0.65, color: '#FFD678', width: 3.0 });
          if (game.onWorldObjEvent) game.onWorldObjEvent('beacon_ch2', o);
        }
      } else {
        ring(game, o.x, o.y, { r0: 10, r1: 58, life: 0.28, color: '#7FE3F5', width: 1.8, soft: true });
        floatText(game, o.x, o.y - 32, '换一种元素轻触即可', '#8FD3E8');
      }
      return true;
    }
    if (o.kind === 'crystal_cluster') {
      p.infusedElem = o.elem;
      p.infusedShots = 6;
      const el = CFG.element(o.elem);
      floatText(game, p.x, p.y - 26, '共鸣充能：' + (el ? el.label : o.elem), el ? el.color : '#8FD3E8');
      ring(game, o.x, o.y, { r0:8, r1:52, life:0.28, color: el ? el.color : '#8FD3E8', width:2 });
      Audio.play('pickup');
      return true;
    }
    if (o.kind === 'refract_crystal') {
      if (o.cd && o.cd > 0) return false;
      o.cd = 1.6;
      const refElem = elemId || o.elem || 'frost';
      const el = CFG.element(refElem);
      const col = el ? el.color : (o.color || '#7FE3F5');
      ring(game, o.x, o.y, { r0:10, r1:230, life:0.46, color:col, width:2.8 });
      let hitCount = 0;
      for (const e of game.enemies) {
        if (!e.dead && (e.x - o.x) ** 2 + (e.y - o.y) ** 2 < 230 * 230) {
          damageEnemy(game, e, Math.max(14, dmg * 0.85), { element:refElem, color:col });
          game.chains.push({ x1:o.x, y1:o.y, x2:e.x, y2:e.y, life:0.24, max:0.24, color:col });
          hitCount++;
        }
      }
      for (const wo of (game.worldObjs || [])) {
        if (wo === o || wo.done) continue;
        if ((wo.x - o.x) ** 2 + (wo.y - o.y) ** 2 < 230 * 230) {
          if ((wo.kind === 'pillar' && !wo.calibrated) || wo.kind === 'beacon_ch2') {
            hitWorldObj(game, wo, refElem, Math.max(10, dmg * 0.7));
          }
        }
      }
      floatText(game, o.x, o.y - 28, hitCount > 0 ? `折射波 ×${hitCount}` : '晶簇折射', col);
      Audio.play('rule');
      return true;
    }
    if (o.kind === 'pillar') {
      // Phase B or Ch3 Tower defense: already calibrated pillar acts as strikeable orbital wave pylon
      if (o.calibrated && o.towerCd <= 0) {
        o.towerCd = 3.2;
        const el = CFG.element(o.elem);
        ring(game, o.x, o.y, { r0:12, r1:300, life:0.52, color: el ? el.color : '#8FD3E8', width:3 });
        if (o.elem === 'frost') {
          for (const e of game.enemies) {
            if (!e.dead && (e.x - o.x) ** 2 + (e.y - o.y) ** 2 < 320 * 320) {
              e.slow = Math.max(e.slow || 0, 3.0);
              damageEnemy(game, e, 24, { element:'frost', color:'#7FE3F5' });
            }
          }
          floatText(game, o.x, o.y - 30, '寒霜广域凝滞！', '#7FE3F5');
        } else if (o.elem === 'volt') {
          let hits = 0;
          for (const e of game.enemies) {
            if (!e.dead && (e.x - o.x) ** 2 + (e.y - o.y) ** 2 < 360 * 360) {
              game.chains.push({ x1:o.x, y1:o.y, x2:e.x, y2:e.y, life:0.30, max:0.30, color:'#C9A7FF' });
              damageEnemy(game, e, 30, { element:'volt', color:'#C9A7FF' });
              if (++hits >= 5) break;
            }
          }
          floatText(game, o.x, o.y - 30, '紫电脉冲链！', '#C9A7FF');
        } else if (o.elem === 'tide') {
          p.hp = Math.min(p.hpMax, p.hp + 8);
          grantShield(game, 14);
          floatText(game, p.x, p.y - 26, '沧汐律柱：+8HP +14盾', '#66DFB8');
        }
        Audio.play('rule');
        return true;
      }
      if (!o.calibrated && game.onWorldObjEvent) {
        game.onWorldObjEvent('pillar_hit', o, elemId);
        return true;
      }
    }
    if (o.kind === 'core_pillar' && !o.done) {
      if (!o.unlocked) {
        floatText(game, o.x, o.y - 28, '请先依「霜→雷→汐」点亮三柱', '#8B98A5');
        return true;
      }
      const mult = (elemId === 'volt' || elemId === 'frost' || elemId === 'ember' || elemId === 'astral') ? 1.5 : 1.0;
      o.hp = Math.max(0, (o.hp || 100) - Math.max(12, dmg * mult));
      ring(game, o.x, o.y, { r0:8, r1:64, life:0.25, color:'#9CE8FF', width:2 });
      if (o.hp <= 0) {
        o.done = true;
        Audio.play('reward');
        if (game.onWorldObjEvent) game.onWorldObjEvent('core_pillar_broken', o);
      }
      return true;
    }
    if (o.kind === 'wreck_ch4' && !o.done) {
      const mul = (elemId === 'ember' || elemId === 'astral') ? 1.85 : 0.75;
      o.hp = Math.max(0, (o.hp || 140) - Math.max(10, dmg * mul));
      ring(game, o.x, o.y, { r0:10, r1:62, life:0.25, color: elemId === 'ember' ? '#FF9A62' : '#FFD678', width:2 });
      if (o.hp <= 0) {
        o.done = true;
        Audio.play('reward');
        if (game.onWorldObjEvent) game.onWorldObjEvent('wreck_melted', o);
      }
      return true;
    }
    if (o.kind === 'duallock' && !o.done) {
      const elDef = CFG.element(o.reqElem);
      if (elemId === o.reqElem || elemId === 'astral' || (game.editCount || 0) >= 2 && elemId) {
        o.hp = Math.max(0, (o.hp || 90) - Math.max(18, dmg * 1.4));
        ring(game, o.x, o.y, { r0:8, r1:68, life:0.25, color: elDef ? elDef.color : '#FFD678', width:2.2 });
        if (o.hp <= 0) {
          o.done = true;
          Audio.play('reward');
          if (game.onWorldObjEvent) game.onWorldObjEvent('duallock_broken', o);
        }
      } else {
        floatText(game, o.x, o.y - 30, '抗拒死定式！需「' + (elDef ? elDef.label : o.reqElem) + '」(按E调整)', '#FF9A62');
      }
      return true;
    }
    return false;
  }

  function updateWorldObjsAndHazards(game, dt) {
    const p = game.player;
    // Orbital Satellites (开普勒的静默弦)
    if (game.orbitalSats && game.orbitalSats.length) {
      for (const sat of game.orbitalSats) {
        sat.life -= dt;
        sat.ang += dt * 3.8;
        sat.sx = p.x + Math.cos(sat.ang) * sat.rOrbit;
        sat.sy = p.y + Math.sin(sat.ang) * sat.rOrbit;
        for (const e of game.enemies) {
          if (e.dead) continue;
          const prev = sat.hitCd.get(e) || 0;
          if (prev > game.time) continue;
          if ((e.x - sat.sx) ** 2 + (e.y - sat.sy) ** 2 < (e.r + 12) ** 2) {
            sat.hitCd.set(e, game.time + 0.38);
            damageEnemy(game, e, sat.dmg, { color: sat.color, element: sat.element });
          }
        }
      }
      game.orbitalSats = game.orbitalSats.filter(s => s.life > 0);
    }

    // World Objects
    if (game.worldObjs && game.worldObjs.length) {
      for (const o of game.worldObjs) {
        o.pulse = (o.pulse || 0) + dt;
        if (o.towerCd > 0) o.towerCd = Math.max(0, o.towerCd - dt);
        if (o.cd > 0) o.cd = Math.max(0, o.cd - dt);
        if (o.done) continue;
        const d = Math.hypot(p.x - o.x, p.y - o.y);
        if (o.kind === 'crystal_cluster' && d < 68 && (!o.cd || o.cd <= 0)) {
          o.cd = 2.6;
          hitWorldObj(game, o, o.elem, 10);
        } else if (o.kind === 'linger_buoy' && d < 96) {
          o.scan = Math.min(100, (o.scan || 0) + dt * 62);
          if (o.scan >= 100 && !o.done) {
            o.done = true;
            Audio.play('pickup');
            ring(game, o.x, o.y, { r0: 10, r1: 92, life: 0.52, color: o.color || '#7FE3F5', width: 2.2 });
            if (game.onWorldObjEvent) game.onWorldObjEvent('linger_buoy_scanned', o);
          }
        } else if ((o.kind === 'wreck_ch4' || o.kind === 'trial_shrine_ch5') && d < 120 && !o.dialogueShown) {
          o.dialogueShown = true;
          if (game.onWorldObjEvent) game.onWorldObjEvent(o.kind + '_approach', o);
        } else if (o.kind === 'landing_reef' && d < 68 && !o.done) {
          o.done = true;
          Audio.play('pickup');
          if (game.onWorldObjEvent) game.onWorldObjEvent('landing_reached', o);
        } else if (o.kind === 'explore_beacon' && d < 84) {
          o.scan = Math.min(100, (o.scan || 0) + dt * 62);
          if (o.scan >= 100 && !o.done) {
            o.done = true;
            Audio.play('reward');
            ring(game, o.x, o.y, { r0:10, r1:82, life:0.48, color:o.color || '#FFE07D', width:2.5 });
            if (game.onWorldObjEvent) game.onWorldObjEvent('explore_beacon_scanned', o);
          }
        } else if (o.kind === 'rumor_beacon' && d < 78) {
          o.scan = Math.min(100, (o.scan || 0) + dt * 75);
          if (o.scan >= 100 && !o.done) {
            o.done = true;
            Audio.play('reward');
            ring(game, o.x, o.y, { r0:8, r1:78, life:0.44, color:'#FFD678', width:2.2 });
            if (game.onWorldObjEvent) game.onWorldObjEvent('rumor_beacon_scanned', o);
          }
        } else if (o.kind === 'departure_buoy' && d < 54 && !o.done) {
          o.done = true;
          Audio.play('reward');
          if (game.onWorldObjEvent) game.onWorldObjEvent('departure_buoy_reached', o);
        }
      }
    }

    // Ch4 Thermal Wave Lanes
    if (game.hazards && game.hazards.length) {
      for (const h of game.hazards) {
        h.timer += dt;
        if (!h.active && h.timer >= h.warnTime) {
          h.active = true;
          h.timer = 0;
          shake(game, 3);
        } else if (h.active) {
          h.sweepX += h.vx * dt;
          if (Math.abs(p.x - h.sweepX) < h.halfW && p.iframe <= 0) {
            hurtPlayer(game, h.dmg);
          }
          if (h.timer >= h.sweepTime) h.done = true;
        }
      }
      game.hazards = game.hazards.filter(h => !h.done);
    }
  }

  function update(game, dt) {
    const p = game.player, P = CFG.PLAYER;
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.iframe = Math.max(0, p.iframe - dt);
    p.hasteT = Math.max(0, p.hasteT - dt);
    if (p.hasteT <= 0) p.hasteAmt = 0;
    const haste = 1 + p.hasteAmt;
    const moveMul = 1 + ((p.pct && p.pct.moveSpeed) || 0);

    if (p.dashT > 0) {
      p.dashT -= dt;
      p.vx = p.dashX * P.dashSpeed; p.vy = p.dashY * P.dashSpeed;
      if (p.dashT <= 0) Effects.emit(game, 'dash', {});
    } else {
      let mx = FW.Input.moveX, my = FW.Input.moveY;
      const apVec = Math.hypot(mx, my) < 0.05 ? computeAutopilotVector(game) : null;
      if (apVec) { mx = apVec.mx; my = apVec.my; }
      const m = Math.hypot(mx, my);
      if (m > 1) { mx /= m; my /= m; }
      p.vx = mx * p.speed * haste * moveMul; p.vy = my * p.speed * haste * moveMul;
    }

    const prevX = p.x, prevY = p.y;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const movedStep = Math.hypot(p.x - prevX, p.y - prevY);
    p.moveDistAcc = (p.moveDistAcc || 0) + movedStep;
    if (movedStep > 1.5 && game.onTutorialEvent) game.onTutorialEvent('move_dash');
    while (p.moveDistAcc >= 55) {
      p.moveDistAcc -= 55;
      Effects.emit(game, 'move', {});
    }
    if (!FW.reduced && (Math.abs(p.vx) + Math.abs(p.vy)) > 40) {
      p.trail.push({ x:p.x, y:p.y, life:0.24, max:0.24 });
      if (p.trail.length > 14) p.trail.shift();
    }
    for (const t of p.trail) t.life -= dt;
    p.trail = p.trail.filter(t => t.life > 0);

    /* ---- 自动瞄准（支持瞄准最近敌人或可交互世界机关） ---- */
    const targetEnemy = nearestEnemy(game, p.x, p.y);
    let targetObj = null;
    if (!targetEnemy && game.worldObjs && game.worldObjs.length) {
      targetObj = game.worldObjs.find(o => !o.done && (o.kind === 'pillar' || o.kind === 'core_pillar' || o.kind === 'beacon_ch2' || o.kind === 'wreck_ch4' || o.kind === 'duallock'));
    }
    const shootTarget = targetEnemy || targetObj;
    if (shootTarget) {
      const dx = shootTarget.x - p.x, dy = shootTarget.y - p.y, d = Math.hypot(dx, dy) || 1;
      p.aimX = dx / d; p.aimY = dy / d;
      p.fireAcc += dt * haste * (1 + ((p.pct && p.pct.fireRate) || 0));
      if (p.fireAcc >= p.fireInterval) {
        p.fireAcc = 0;
        const dmgShot = p.bulletDmg * (1 + ((p.pct && p.pct.bulletDmg) || 0));
        let shotElem = null;
        if (p.infusedShots > 0 && p.infusedElem) {
          shotElem = p.infusedElem;
          p.infusedShots--;
          if (p.infusedShots <= 0) p.infusedElem = null;
        }
        const shotCol = shotElem ? (CFG.element(shotElem)?.color || '#bfe9ff') : '#bfe9ff';
        bullet(game, p.x + p.aimX * 14, p.y + p.aimY * 14, p.aimX, p.aimY,
               p.bulletSpeed, dmgShot, { pierce:0, color: shotCol, element: shotElem });
        Audio.play('shot');
      }
    } else p.fireAcc = Math.min(p.fireAcc, p.fireInterval);

    updateWorldObjsAndHazards(game, dt);

    /* ---- 敌人生成（B+ 节点专属编组或无尽时间轴） ---- */
    const stMod = game.stageMod || {};
    const curNode = game.curNode;
    const isPeaceful = curNode && curNode.type === 'epilogue_ch6';
    const s = CFG.scale(game.time);

    if (!isPeaceful) {
      const nodeSpawnMul = (curNode && curNode.type === 'boss') ? 0.42
        : (curNode && curNode.type === 'pillars_ch3') ? 0.50
        : (curNode && curNode.type === 'beacon_ch2') ? 0.25
        : 1.0;
      game.spawnAcc += dt * s.rate * (stMod.spawnMul || 1) * nodeSpawnMul;
      let list = CFG.unlocked(game.time);
      if (curNode && Array.isArray(curNode.enemies) && curNode.enemies.length) {
        const filtered = curNode.enemies.map(id => CFG.ENEMIES.find(x => x.id === id)).filter(Boolean);
        if (filtered.length) list = filtered;
      }
      const weights = list.map(e => e.weight || 1);
      while (game.spawnAcc >= 1) {
        game.spawnAcc -= 1;
        if (game.enemies.length > CFG.BALANCE.enemyCap) break;
        const pos = spawnRingPos(game);
        const def = list[RNG.pickWeighted(weights, game.rng)] || list[0];
        const spawned = spawnEnemy(game, def, pos.x, pos.y, {
          adaptEnabled: !!(curNode && curNode.type === 'adaptive_ch6') || !!(stMod.adaptiveMembrane),
        });
        if (stMod.enemyHpMul) { spawned.hp *= stMod.enemyHpMul; spawned.hpMax = spawned.hp; }
        if (stMod.enemySpdMul) spawned.speed *= stMod.enemySpdMul;
      }
    }

    /* ---- 无尽模式下按时间生成星核（闯关由各章 Boss 节点统筹生成） ---- */
    if (game.mode !== 'campaign') {
      const bossInt = CFG.BOSS_INTERVAL;
      while (game.time >= game.nextBossAt) {
        game.bossK++;
        game.bossQueue.push(game.bossK);
        game.nextBossAt += bossInt;
      }
      if (game.bossAlive === 0 && game.bossQueue.length) {
        const bk = game.bossQueue.shift();
        spawnBoss(game, bk);
      }
    }

    const coolMul = (stMod.slowHeatMul || 1);
    game.elemHeat = Math.max(0, (game.elemHeat || 0) - dt * 2.6 * coolMul);

    /* ---- 敌人 AI ---- */
    for (const e of game.enemies) {
      if (e.dead) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.slow = Math.max(0, e.slow - dt);
      e.stunT = Math.max(0, (e.stunT || 0) - dt);
      e.fragileT = Math.max(0, (e.fragileT || 0) - dt);
      e.reactCd = Math.max(0, (e.reactCd || 0) - dt);
      e.inertT = Math.max(0, (e.inertT || 0) - dt);
      e.echoCd = Math.max(0, (e.echoCd || 0) - dt);
      if (e.elemT > 0) { e.elemT -= dt; if (e.elemT <= 0) { e.elem = null; e.elemPol = null; } }
      if (e.burnT > 0) {
        e.burnT -= dt;
        e.burnAcc = (e.burnAcc || 0) + dt;
        if (e.burnAcc >= 0.5) {
          e.burnAcc -= 0.5;
          damageEnemy(game, e, e.burnDps * 0.5, { color:'#FF9A62' });
          if (e.dead) continue;
        }
      }
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      const nx = dx / d, ny = dy / d;
      const sp = e.stunT > 0 ? 0 : e.speed * (e.slow > 0 ? 0.58 : 1);
      let wx = nx, wy = ny;
      if (e.slowBehavior === 'wander') {
        const wantD = 175;
        const rad = d > wantD + 25 ? 0.55 : d < wantD - 25 ? -0.45 : 0;
        wx = nx * rad - ny * 0.72;
        wy = ny * rad + nx * 0.72;
      } else if (e.slowBehavior === 'mirror') {
        const wantD = 155;
        const rad = d > wantD + 20 ? 0.60 : d < wantD - 20 ? -0.50 : 0;
        wx = nx * rad + ny * 0.68;
        wy = ny * rad - nx * 0.68;
      } else if (e.ranged) {
        const D = e.def;
        const want = e.range * D.keepRatio;
        wx = d > want ? nx : -nx * 0.6;
        wy = d > want ? ny : -ny * 0.6;
        e.shootCd -= dt;
        if (e.shootCd <= 0 && d < e.range * D.rangeMul) {
          e.shootCd = D.shootCd;
          const bSpd = D.bulletSpeed * (game.sectorMotif === 'mirror_volume' ? 1.15 : 1);
          game.ebullets.push({ x:e.x, y:e.y, vx:nx*bSpd, vy:ny*bSpd,
            dmg:e.dmg*D.bulletDmgMul, r:5, life:D.bulletLife });
        }
      }
      if (e.boss) {
        e.waveAcc += dt;
        const waveInterval = e.bossPhase === 3 ? 3.2 : (e.bossPhase === 2 ? 3.8 : 4.5);
        if (e.waveAcc > waveInterval) {
          e.waveAcc = 0;
          ring(game, e.x, e.y, { r0:20, r1:210, life:0.55, color: e.bossPhase === 3 ? '#FF9A62' : '#f0b47a', width:3 });
          if (d < 210) hurtPlayer(game, e.dmg * 0.8);
        }
      }
      e.vx = wx * sp + e.knockX; e.vy = wy * sp + e.knockY;
      e.knockX *= 0.86; e.knockY *= 0.86;
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (d < e.r + p.radius) {
        if (hurtPlayer(game, e.dmg)) {
          e.x -= nx * 12; e.y -= ny * 12;
          p.x += nx * 8; p.y += ny * 8;
        }
      }
    }

    const es = game.enemies;
    for (let i = 0; i < es.length; i++) {
      const a = es[i]; if (a.dead) continue;
      for (let j = i + 1; j < Math.min(es.length, i + 12); j++) {
        const b = es[j]; if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const rr = a.r + b.r + 4;
        const d2 = dx*dx + dy*dy;
        if (d2 > 0.01 && d2 < rr*rr) {
          const d = Math.sqrt(d2), f = (rr - d) / rr * 26 * dt;
          a.x -= dx/d*f; a.y -= dy/d*f; b.x += dx/d*f; b.y += dy/d*f;
        }
      }
    }
    game.enemies = game.enemies.filter(e => !e.dead);

    /* ---- 我方弹体（同时检测敌人 & B+ 可打击世界机关） ---- */
    for (const b of game.bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (game.worldObjs && game.worldObjs.length) {
        for (const wo of game.worldObjs) {
          if (wo.done || b.hits.has(wo)) continue;
          const wr = wo.r || 24;
          if ((wo.x - b.x) ** 2 + (wo.y - b.y) ** 2 < (wr + b.r) ** 2) {
            if (hitWorldObj(game, wo, b.element, b.dmg)) {
              b.hits.add(wo);
              if (b.pierce-- <= 0) { b.life = 0; break; }
            }
          }
        }
        if (b.life <= 0) continue;
      }
      for (const e of game.enemies) {
        if (e.dead || b.hits.has(e)) continue;
        const dx = e.x - b.x, dy = e.y - b.y;
        if (dx*dx + dy*dy < (e.r + b.r) ** 2) {
          b.hits.add(e);
          let hitDmg = b.dmg;
          if (b.rangeDamageBonus > 0) {
            const distFromOrig = Math.min(340, Math.hypot(b.x - (b.originX || p.x), b.y - (b.originY || p.y)));
            hitDmg *= 1 + (distFromOrig / 340) * b.rangeDamageBonus;
          }
          damageEnemy(game, e, hitDmg, {
            color: b.color || (b.rule ? '#f0b47a' : '#cdefff'),
            element: b.element,
            polarity: b.polarity,
            phaseBoost: b.phaseBoost,
            inertBreaker: b.inertBreaker,
            shieldLeech: b.shieldLeech || 0,
            forceCrit: b.forceCrit,
            armorBreak: b.armorBreak,
          });
          Effects.emit(game, 'hit', { enemy:e, dmg:hitDmg, rule:b.rule });
          Audio.play('hit');
          if (b.pierce-- <= 0) { b.life = 0; break; }
        }
      }
    }
    game.bullets = game.bullets.filter(b => b.life > 0);

    for (const b of game.ebullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      const dx = p.x - b.x, dy = p.y - b.y;
      if (dx*dx + dy*dy < (p.radius + b.r) ** 2) { hurtPlayer(game, b.dmg); b.life = 0; }
    }
    game.ebullets = game.ebullets.filter(b => b.life > 0);

    if (game.zones && game.zones.length) {
      for (const z of game.zones) {
        z.life -= dt;
        z.tick += dt;
        if (z.pullStrength > 0) {
          for (const e of game.enemies) {
            if (e.dead) continue;
            const dx = z.x - e.x, dy = z.y - e.y, d = Math.hypot(dx, dy) || 1;
            if (d < z.r && d > 12) { e.x += (dx / d) * z.pullStrength * dt; e.y += (dy / d) * z.pullStrength * dt; }
          }
        }
        if (z.tick >= 0.45) {
          z.tick -= 0.45;
          for (const e of game.enemies) {
            if (!e.dead && (e.x - z.x) ** 2 + (e.y - z.y) ** 2 < z.r * z.r) {
              if (z.element === 'volt' || z.stun) e.stunT = Math.max(e.stunT || 0, z.stun || 0.28);
              if (z.slow) e.slow = Math.max(e.slow || 0, z.slow);
              damageEnemy(game, e, z.dmg, {
                color: z.color || '#FF9A62',
                element: z.noElem ? null : (z.element || 'ember'),
              });
            }
          }
        }
      }
      game.zones = game.zones.filter(z => z.life > 0);
    }

    for (const m of game.mines) {
      m.fuse -= dt;
      if (m.fuse <= 0) {
        m.done = true;
        ring(game, m.x, m.y, { r0:8, r1:m.r, life:0.4, color: m.color || '#f0b47a', width:3 });
        for (const e of game.enemies) {
          const dx = e.x - m.x, dy = e.y - m.y;
          if (dx*dx + dy*dy < m.r * m.r) damageEnemy(game, e, m.dmg, { color: m.color || '#f0b47a', element: m.element || 'ember' });
        }
        shake(game, 3);
      }
    }
    game.mines = game.mines.filter(m => !m.done);

    const metaPickMul = (FW.Meta && FW.Meta.pickupBonusMul) ? FW.Meta.pickupBonusMul() : 1;
    const pctCry = (p.pct && p.pct.crystalGain) || 0;
    const pickupR = (CFG.PLAYER.pickupR + (p.pickupBonus || 0)) * (1 + pctCry * 0.55) * metaPickMul;
    for (const d of game.drops) {
      d.t += dt; d.life -= dt;
      const dx = p.x - d.x, dy = p.y - d.y, dist = Math.hypot(dx, dy) || 1;
      if (dist < pickupR * 2.4) {
        const pull = 150 * dt / Math.max(0.4, dist / 60);
        d.x += dx / dist * pull * 3; d.y += dy / dist * pull * 3;
      }
      if (dist < pickupR) {
        d.life = 0;
        if (d.kind === 'crystal') { game.crystals += Math.max(1, Math.round(d.value * (1 + pctCry))); Audio.play('pickup'); }
        else if (d.kind === 'heal') {
          const before = p.hp;
          p.hp = Math.min(p.hpMax, p.hp + d.value);
          if (p.hp === before) { game.crystals += CFG.BALANCE.healFullCrystal; }
          Audio.play('pickup');
        } else if (d.kind === 'part') {
          if (Data.addPart(game.inv, d.part)) {
            game.addLog('拾得 ' + Data.tierName(d.part) + '·' + Data.label(d.part), 'part');
          } else {
            game.crystals += CFG.BALANCE.partFullCrystal;
            game.addLog('部件库已满 → 转化 +' + CFG.BALANCE.partFullCrystal + ' 星尘', 'part');
          }
          Audio.play('reward');
        }
      }
    }
    game.drops = game.drops.filter(d => d.life > 0);

    for (const q of game.particles) { q.life -= dt; q.x += q.vx*dt; q.y += q.vy*dt; q.vx *= 0.94; q.vy *= 0.94; q.vy += q.grav*dt; }
    game.particles = game.particles.filter(q => q.life > 0);
    for (const r of game.rings) r.life -= dt;
    game.rings = game.rings.filter(r => r.life > 0);
    for (const c of game.chains) c.life -= dt;
    game.chains = game.chains.filter(c => c.life > 0);
    for (const f of game.floats) { f.life -= dt; f.y -= 26 * dt; }
    game.floats = game.floats.filter(f => f.life > 0);
    game.shake = Math.max(0, game.shake - dt * 22);
    game.flash = Math.max(0, game.flash - dt * 1.8);
    for (const f of game.frames) f.lock.pulse = Math.max(0, f.lock.pulse - dt * 3);
  }

  /* ---------------- 绘制 ---------------- */
  function poly(ctx, x, y, r, sides, rot) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rot + i / sides * TAU;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function CV() { return (FW.Theme && FW.Theme.canvas) || {}; }
  function A(hex, a) {
    if (!FW.HCT) return hex;
    const n = FW.HCT.argbFromHex(hex || '#FFFFFF');
    return 'rgba(' + FW.HCT.redFromArgb(n) + ',' + FW.HCT.greenFromArgb(n) + ','
      + FW.HCT.blueFromArgb(n) + ',' + a + ')';
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x+r, y); ctx.lineTo(x+w-r, y); ctx.quadraticCurveTo(x+w, y, x+w, y+r);
    ctx.lineTo(x+w, y+h-r); ctx.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
    ctx.lineTo(x+r, y+h); ctx.quadraticCurveTo(x, y+h, x, y+h-r);
    ctx.lineTo(x, y+r); ctx.quadraticCurveTo(x, y, x+r, y); ctx.closePath();
  }

  function enemyGlyph(ctx, shape, r, rot, cv, base, flash) {
    const ink = flash ? '#FFFFFF' : (cv.enemyRim || cv.playerEdge || '#DCEFFF');
    const V = FW.AospVectors;
    ctx.strokeStyle = A(ink, 0.68); ctx.fillStyle = A(ink, 0.78); ctx.lineWidth = Math.max(1, r * 0.09);
    switch (shape) {
      case 'diamond': {
        if (V && V.a17Spiral) {
          ctx.save(); ctx.scale(r * 0.62, r * 0.62);
          ctx.lineWidth = 0.16; ctx.lineCap = 'round';
          ctx.stroke(V.a17Spiral);
          ctx.restore();
        } else {
          poly(ctx, 0, 0, r * 0.42, 4, Math.PI / 4); ctx.stroke();
        }
        break;
      }
      case 'hex': {
        poly(ctx, 0, 0, r * 0.56, 6, 0); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.46, -r * 0.15); ctx.lineTo(-r * 0.08, 0); ctx.lineTo(-r * 0.24, r * 0.40);
        ctx.moveTo(r * 0.46, -r * 0.10); ctx.lineTo(r * 0.12, r * 0.06);
        ctx.stroke();
        ctx.fillRect(-r * 0.10, -r * 0.10, r * 0.20, r * 0.20);
        break;
      }
      case 'tri': {
        if (V && V.a16OrbitArc) {
          ctx.save(); ctx.scale(r * 0.72, r * 0.72);
          ctx.fill(V.a16OrbitArc);
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(-r * 0.16, -r * 0.04, r * 0.10, 0, TAU);
        ctx.arc(r * 0.16, -r * 0.04, r * 0.10, 0, TAU);
        ctx.fill();
        break;
      }
      case 'square': {
        if (V && V.a15Dome) {
          ctx.save(); ctx.scale(r * 0.85, r * 0.85);
          ctx.stroke(V.a15Dome);
          ctx.restore();
        } else {
          ctx.strokeRect(-r * 0.50, -r * 0.50, r, r);
        }
        ctx.beginPath();
        ctx.moveTo(-r * 0.20, -r * 0.36); ctx.lineTo(-r * 0.44, -r * 0.68);
        ctx.moveTo(r * 0.20, -r * 0.36); ctx.lineTo(r * 0.44, -r * 0.68);
        ctx.stroke();
        break;
      }
      case 'oct': {
        poly(ctx, 0, 0, r * 0.66, 8, Math.PI / 8); ctx.stroke();
        poly(ctx, 0, 0, r * 0.34, 8, 0); ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76, r * 0.09, 0, TAU);
          ctx.fill();
        }
        break;
      }
      case 'crown': {
        if (V && V.drawClippedPlanetTexture) {
          V.drawClippedPlanetTexture(ctx, 0, 0, r * 0.72, 0, A(base, 0.85), A(ink, 0.35), 0);
        } else {
          ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, TAU); ctx.stroke();
        }
        if (V && V.a17Spiral) {
          ctx.save(); ctx.scale(r * 0.56, r * 0.56);
          ctx.strokeStyle = ink; ctx.lineWidth = 0.17; ctx.lineCap = 'round';
          ctx.stroke(V.a17Spiral);
          ctx.restore();
        }
        break;
      }
      case 'mote': {
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * TAU;
          ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.12, 0, TAU); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, TAU); ctx.stroke();
        break;
      }
      case 'comet': {
        if (V && V.a16OrbitArc) {
          ctx.save(); ctx.scale(r * 0.92, r * 0.92);
          ctx.fill(V.a16OrbitArc);
          ctx.restore();
        }
        ctx.beginPath(); ctx.arc(r * 0.22, -r * 0.10, r * 0.20, 0, TAU); ctx.fill();
        break;
      }
      case 'relay': {
        if (V && V.drawSputnikBeacon) {
          V.drawSputnikBeacon(ctx, r * 0.78, ink, ink, 0);
        } else {
          poly(ctx, 0, 0, r * 0.56, 6, Math.PI / 6); ctx.stroke();
        }
        break;
      }
      case 'lancer': {
        if (V && V.spaceship) {
          ctx.save(); ctx.scale(r * 0.075, r * 0.075);
          ctx.strokeStyle = ink; ctx.lineWidth = 2.0;
          ctx.stroke(V.spaceship);
          if (V.spaceshipVisor) { ctx.fillStyle = ink; ctx.fill(V.spaceshipVisor); }
          ctx.restore();
        } else {
          ctx.beginPath(); ctx.moveTo(r * 0.74, 0); ctx.lineTo(-r * 0.18, -r * 0.52);
          ctx.lineTo(-r * 0.04, 0); ctx.lineTo(-r * 0.18, r * 0.52); ctx.closePath(); ctx.stroke();
        }
        break;
      }
      case 'wraith': {
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(0, 0, r * (0.34 + i * 0.20), -Math.PI * 0.72 + i * 0.22, Math.PI * 0.28 + i * 0.22);
          ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(0, 0, r * 0.14, 0, TAU); ctx.fill();
        break;
      }
      case 'collector': {
        poly(ctx, 0, 0, r * 0.52, 4, Math.PI / 4); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r * 0.20, 0, TAU); ctx.fill();
        break;
      }
      case 'mirror': {
        ctx.strokeRect(-r * 0.42, -r * 0.42, r * 0.84, r * 0.84);
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, 0); ctx.lineTo(r * 0.55, 0);
        ctx.moveTo(0, -r * 0.55); ctx.lineTo(0, r * 0.55);
        ctx.stroke();
        break;
      }
      default: break;
    }
    void rot; void base;
  }

  const shapeCache = new Map();
  let shapeThemeKey = '';

  function polyInto(pth, x, y, r, sides, rot) {
    for (let i = 0; i < sides; i++) {
      const a = rot + i / sides * TAU;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) pth.moveTo(px, py); else pth.lineTo(px, py);
    }
    pth.closePath();
  }

  function shapeFor(e) {
    const cv = CV(), H = FW.Theme;
    const rim = cv.enemyRim || '#F5F8F8';
    const themeKey = H ? [H.state.style, H.state.dark, H.seedHex].join('/') : 'none';
    if (themeKey !== shapeThemeKey) { shapeCache.clear(); shapeThemeKey = themeKey; }
    const key = [e.glyph, e.color, Math.round(e.r), rim, e.boss ? 1 : 0].join('|');
    const hit = shapeCache.get(key);
    if (hit) return hit;

    const r = e.r;
    const main = new Path2D();
    let tip = null;
    if (e.glyph === 'square') {
      main.rect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56);
    } else if (e.glyph === 'crown') {
      main.arc(0, 0, r * 0.88, 0, TAU);
      tip = new Path2D();
      for (let i = 0; i < 10; i++) {
        const a0 = i / 10 * TAU;
        const a1 = (i + 0.68) / 10 * TAU;
        const am = (a0 + a1) * 0.5;
        const rIn = r * 0.96, rOut = r * 1.32;
        tip.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
        tip.lineTo(Math.cos(a0) * rOut, Math.sin(a0) * rOut);
        tip.lineTo(Math.cos(am) * (rOut + r * 0.14), Math.sin(am) * (rOut + r * 0.14));
        tip.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
        tip.lineTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
        tip.closePath();
      }
    } else {
      const sides = {
        hex: 6, tri: 3, oct: 8, diamond: 4, mote: 6, comet: 5,
        relay: 6, lancer: 3, wraith: 8, collector: 6, mirror: 4,
      }[e.glyph] || 4;
      polyInto(main, 0, 0, r, sides, 0);
    }

    const s = {
      main, tip, rim,
      glowFill: A(e.color, e.boss ? 0.18 : 0.13),
      stroke: A(rim, e.boss ? 0.98 : 0.90),
      rimDash: A(rim, 0.50),
      lineWidth: e.boss ? 2.4 : 1.6,
    };
    shapeCache.set(key, s);
    if (shapeCache.size > 64) shapeCache.delete(shapeCache.keys().next().value);
    return s;
  }

  function drawEnemy(ctx, e, t) {
    const cv = CV(), r = e.r, flash = e.hitFlash > 0;
    const shape = shapeFor(e);
    const rim = shape.rim;

    ctx.translate(e.x, e.y);

    let ang = 0;
    if (e.motion === 'spin' || e.motion === 'orbit') ang = t * 0.55 + e.phase;
    else if (e.motion === 'bank') ang = Math.sin(t * 4 + e.phase) * 0.18;
    else if (e.motion === 'trail' || e.glyph === 'lancer') {
      const sp = Math.hypot(e.vx || 0, e.vy || 0);
      if (sp > 6) ang = Math.atan2(e.vy, e.vx);
    }
    const pulse = e.motion === 'pulse' ? 1 + Math.sin(t * 3 + e.phase) * 0.05 : 1;
    const flick = e.motion === 'flicker' ? 0.80 + 0.20 * Math.sin(t * 7 + e.phase) : 1;
    ctx.rotate(ang); ctx.scale(pulse, pulse);
    ctx.globalAlpha = flick;

    ctx.fillStyle = shape.glowFill;
    ctx.beginPath(); ctx.arc(0, 0, r * (e.boss ? 2.05 : 1.75), 0, TAU); ctx.fill();
    ctx.fillStyle = A(cv.surfaceContainerLowest || '#090F10', 0.42);
    ctx.beginPath(); ctx.ellipse(0, r * 0.82, r * 0.86, r * 0.24, 0, 0, TAU); ctx.fill();

    if (shape.tip) {
      ctx.fillStyle = A(cv.bossGlow || e.color, 0.48);
      ctx.fill(shape.tip);
      ctx.strokeStyle = shape.stroke; ctx.lineWidth = 1.4;
      ctx.stroke(shape.tip);
    }
    ctx.fillStyle = e.color;
    ctx.fill(shape.main);
    ctx.strokeStyle = shape.stroke; ctx.lineWidth = shape.lineWidth;
    ctx.stroke(shape.main);
    enemyGlyph(ctx, e.glyph, r, 0, cv, e.color, false);

    ctx.strokeStyle = shape.rimDash; ctx.lineWidth = 1;
    ctx.setLineDash([r * 0.20, r * 0.26]);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.30, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);

    ctx.globalAlpha = 1;
    ctx.scale(1 / pulse, 1 / pulse); ctx.rotate(-ang);

    if (e.adaptElem) {
      const adEl = CFG.element(e.adaptElem);
      ctx.strokeStyle = adEl ? adEl.color : '#8B98A5';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.arc(0, 0, r * 1.50, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }

    if ((e.inertT || 0) > 0) {
      ctx.strokeStyle = A('#8B98A5', 0.72);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(0, 0, r * 1.42, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }

    if (e.elem) {
      const elDef = CFG.element(e.elem);
      if (elDef) {
        ctx.strokeStyle = A(elDef.color, 0.82);
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.62, 0, TAU * Math.min(1, (e.elemT || 1) / 6.5)); ctx.stroke();
      }
    }

    if (flash) {
      ctx.strokeStyle = A('#FFFFFF', 0.85); ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.22, 0, TAU); ctx.stroke();
    }
    ctx.translate(-e.x, -e.y);
    drawHpBar(ctx, e);
  }

  function drawHpBar(ctx, e) {
    if (!e.boss && e.hp >= e.hpMax) return;
    const cv = CV();
    const w = e.boss ? 96 : Math.max(26, e.r * 2.5);
    const h = e.boss ? 6 : 4;
    const y = e.y - e.r - (e.boss ? 24 : 11);
    const x = e.x - w / 2;
    ctx.fillStyle = A(cv.surfaceContainerLowest || '#0D0C11', 0.88);
    roundRectPath(ctx, x - 1, y - 1, w + 2, h + 2, (h + 2) / 2); ctx.fill();
    const frac = Math.max(0, e.hp / e.hpMax);
    if (frac > 0) {
      ctx.fillStyle = e.boss ? (cv.boss || '#F0B47A') : (cv.hp || '#F2B8B5');
      roundRectPath(ctx, x, y, Math.max(h, w * frac), h, h / 2); ctx.fill();
    }
    if (e.boss) {
      const bossLabel = e.isPoiseDuel
        ? `${e.name} · 印 ${e.poiseSealsMax - e.poiseSealsLeft}/${e.poiseSealsMax}`
        : e.name;
      ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
      const tw = ctx.measureText(bossLabel).width + 14;
      ctx.fillStyle = A(cv.surfaceContainerHigh || '#2A2931', 0.92);
      roundRectPath(ctx, e.x - tw / 2, y - 19, tw, 15, 7); ctx.fill();
      ctx.fillStyle = cv.onSurface || '#E5E1E9';
      ctx.fillText(bossLabel, e.x, y - 8);
    }
  }

  function drawWorldObjsAndHazards(ctx, game, ox, oy) {
    const V = FW.AospVectors;
    // Ch4 Thermal Wave Lanes
    if (game.hazards && game.hazards.length) {
      for (const h of game.hazards) {
        const sx = h.sweepX + ox;
        if (!h.active) {
          ctx.fillStyle = A('#FF9A62', 0.14);
          ctx.fillRect(sx - h.halfW, 0, h.halfW * 2, game.view.h);
          ctx.strokeStyle = A('#FF9A62', 0.65);
          ctx.setLineDash([8, 6]);
          ctx.strokeRect(sx - h.halfW, 0, h.halfW * 2, game.view.h);
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = A('#FF7A45', 0.42);
          ctx.fillRect(sx - h.halfW, 0, h.halfW * 2, game.view.h);
        }
      }
    }

    if (!game.worldObjs || !game.worldObjs.length) return;
    for (const o of game.worldObjs) {
      const x = o.x + ox, y = o.y + oy;
      const el = o.elem ? CFG.element(o.elem) : null;
      const col = el ? el.color : (o.color || '#FFD678');

      if (o.kind === 'landing_reef') {
        // 第 6-5 章结尾飞向星球推进：从星图小点平滑放大至 ≥1.5× 视口，叠 10 圈引力场 + 双制动环 + 黄色标旗
        const prog = Math.max(0, Math.min(1, game.epilogueProg || 0));
        const eased = 1 - Math.pow(1 - prog, 2.2);
        const maxR = Math.max(game.view.w, game.view.h) * 1.55;
        const planetR = 42 + (maxR - 42) * eased;
        const cx = x + (game.view.w * 0.5 - x) * Math.min(1, eased * 1.15);
        const cy = y + (game.view.h * 0.55 + planetR * 0.72 - y) * Math.min(1, eased * 1.15);

        // 10 圈引力场（间距按 min(view.w, view.h) 比例缩放，仅绘制屏内可见圈 + 一圈余量）
        const minSide = Math.min(game.view.w, game.view.h);
        const ringStep = Math.max(18, minSide * (0.052 + (1 - eased) * 0.032));
        const vw = game.view.w, vh = game.view.h;
        const nearX = Math.max(0, Math.min(vw, cx));
        const nearY = Math.max(0, Math.min(vh, cy));
        const minDist = Math.hypot(cx - nearX, cy - nearY);
        const maxDist = Math.max(
          Math.hypot(cx, cy),
          Math.hypot(cx - vw, cy),
          Math.hypot(cx, cy - vh),
          Math.hypot(cx - vw, cy - vh)
        );
        ctx.save();
        for (let g = 1; g <= 10; g++) {
          const gr = planetR + g * ringStep;
          if (gr < minDist - ringStep || gr > maxDist + ringStep) continue;
          ctx.strokeStyle = A('#7CECE0', 0.22 * (1 - g / 12));
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(cx, cy, gr, 0, TAU); ctx.stroke();
        }
        // 2 道制动 / 着陆环（参照 A17 drawAutopilot）
        ctx.strokeStyle = A('#FFD678', 0.55);
        ctx.setLineDash([8, 6]);
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(cx, cy, planetR + 48, 0, TAU); ctx.stroke();
        ctx.strokeStyle = A('#8CE0A8', 0.65);
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(cx, cy, planetR + 18, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        if (V && V.drawClippedPlanetTexture) {
          V.drawClippedPlanetTexture(ctx, cx, cy, planetR, 0, '#1C3B4B', '#7CECE0', eased * 0.25);
          if (V.drawLandingFlag) V.drawLandingFlag(ctx, cx, cy, planetR, -Math.PI * 0.5, '#FFD678');
        } else {
          ctx.fillStyle = '#1C3B4B';
          ctx.beginPath(); ctx.arc(cx, cy, planetR, 0, TAU); ctx.fill();
        }
        if (prog < 0.75) {
          ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center';
          ctx.fillStyle = '#FFD678';
          ctx.fillText('零号出港礁 · 制动降落', cx, Math.max(48, cy - planetR - 20));
        }
        continue;
      }

      if (o.kind === 'linger_buoy') {
        const prog = Math.min(1, (o.scan || 0) / 100);
        ctx.save(); ctx.translate(x, y);
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = o.done ? A('#8CE0A8', 0.75) : A('#7FE3F5', 0.80);
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        poly(ctx, 0, 0, 12, 6, o.pulse * 0.35);
        ctx.fillStyle = A(o.done ? '#8CE0A8' : '#7FE3F5', 0.28); ctx.fill(); ctx.stroke();
        if (!o.done && prog > 0.01) {
          ctx.strokeStyle = '#FFD678'; ctx.lineWidth = 2.8;
          ctx.beginPath(); ctx.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + TAU * prog); ctx.stroke();
        }
        ctx.restore();
        ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = o.done ? '#8CE0A8' : '#7FE3F5';
        ctx.fillText(o.done ? `${o.label} ✓` : `${o.label}${prog > 0 ? ' ' + Math.round(o.scan) + '%' : ' (靠近读取)'}`, x, y - 34);
        continue;
      }

      if (o.kind === 'crystal_cluster') {
        ctx.save(); ctx.translate(x, y); ctx.rotate(o.pulse * 0.9);
        ctx.fillStyle = A(col, 0.28); ctx.strokeStyle = col; ctx.lineWidth = 1.6;
        poly(ctx, 0, 0, 14, 4, 0); ctx.fill(); ctx.stroke();
        ctx.restore();
        ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = col;
        ctx.fillText((el ? el.name : '') + '晶簇(碰触充能)', x, y + 24);
        continue;
      }

      if (o.kind === 'refract_crystal') {
        const ready = !(o.cd && o.cd > 0);
        ctx.save(); ctx.translate(x, y);
        ctx.fillStyle = A(col, ready ? 0.26 : 0.10);
        ctx.strokeStyle = ready ? col : A(col, 0.45);
        ctx.lineWidth = ready ? 2.0 : 1.2;
        ctx.rotate(o.pulse * 0.65);
        poly(ctx, 0, 0, 16, 4, Math.PI / 4); ctx.fill(); ctx.stroke();
        if (ready) {
          ctx.beginPath(); ctx.arc(0, 0, 22 + Math.sin(o.pulse * 3.5) * 2.5, 0, TAU);
          ctx.strokeStyle = A(col, 0.36); ctx.lineWidth = 1.2; ctx.stroke();
        }
        ctx.restore();
        ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = ready ? col : A(col, 0.6);
        ctx.fillText(ready ? '折射晶簇(击中散波)' : '折射晶簇(充能中)', x, y + 28);
        continue;
      }

      if (o.kind === 'rumor_beacon') {
        const prog = Math.min(1, (o.scan || 0) / 100);
        ctx.save(); ctx.translate(x, y);
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = o.done ? A('#8CE0A8', 0.7) : A('#FFD678', 0.78);
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0, 0, 20, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        poly(ctx, 0, 0, 11, 4, o.pulse * 0.5);
        ctx.fillStyle = A(o.done ? '#8CE0A8' : '#FFD678', 0.34); ctx.fill();
        if (!o.done && prog > 0.01) {
          ctx.strokeStyle = '#FFD678'; ctx.lineWidth = 2.8;
          ctx.beginPath(); ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + TAU * prog); ctx.stroke();
        }
        ctx.restore();
        ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = o.done ? '#8CE0A8' : '#FFD678';
        ctx.fillText(o.done ? `${o.label} ✓` : `${o.label}${prog > 0 ? ' ' + Math.round(o.scan) + '%' : ' (偏航拾遗)'}`, x, y - 28);
        continue;
      }

      if (o.kind === 'explore_beacon') {
        const prog = Math.min(1, (o.scan || 0) / 100);
        ctx.save(); ctx.translate(x, y);
        ctx.fillStyle = A(col, o.done ? 0.14 : 0.24);
        ctx.strokeStyle = o.done ? '#8CE0A8' : col;
        ctx.lineWidth = 2.0;
        poly(ctx, 0, 0, o.r || 24, 8, o.pulse * 0.25); ctx.fill(); ctx.stroke();
        if (!o.done && prog > 0.01) {
          ctx.strokeStyle = '#FFD678'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(0, 0, (o.r || 24) + 10, -Math.PI / 2, -Math.PI / 2 + TAU * prog); ctx.stroke();
        }
        ctx.restore();
        ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = o.done ? '#8CE0A8' : col;
        ctx.fillText(o.done ? `${o.label} ✓` : `${o.label} (${Math.round(o.scan || 0)}%)`, x, y - (o.r || 24) - 14);
        continue;
      }

      if (o.kind === 'departure_buoy') {
        ctx.save(); ctx.translate(x, y);
        const rPulse = (o.r || 32) + 8 + Math.sin(o.pulse * 3) * 4;
        ctx.fillStyle = A('#FFD678', 0.22);
        ctx.strokeStyle = '#FFD678';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, o.r || 32, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.arc(0, 0, rPulse, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#FFD678';
        ctx.fillText('停泊启航浮标 · 靠泊前往下一折', x, y - (o.r || 32) - 14);
        continue;
      }

      ctx.save(); ctx.translate(x, y);
      const r = o.r || 24;
      ctx.fillStyle = A(col, o.done ? 0.12 : (o.calibrated ? 0.34 : 0.22));
      ctx.strokeStyle = o.done ? A('#8CE0A8', 0.85) : col;
      ctx.lineWidth = 2.2;
      poly(ctx, 0, 0, r, 6, 0); ctx.fill(); ctx.stroke();
      if (o.calibrated && !o.done) {
        ctx.beginPath(); ctx.arc(0, 0, r + 9 + Math.sin(o.pulse * 4) * 3, 0, TAU); ctx.stroke();
      }
      ctx.restore();

      ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = o.done ? '#8CE0A8' : col;
      const capText = o.kind === 'pillar'
        ? (o.calibrated ? `${o.label} · 脉冲塔${o.towerCd > 0 ? '冷却' : '就绪(击触发)'}` : `${o.label} [${el ? el.name : ''}]`)
        : o.kind === 'beacon_ch2'
          ? `${o.label} · 校频 ${(o.elemsHit ? o.elemsHit.length : 0)}/3`
          : (o.hpMax ? `${o.label} (${Math.ceil(o.hp || 0)}/${o.hpMax})` : o.label);
      ctx.fillText(o.done ? `${o.label} ✓` : capText, x, y - (o.r || 24) - 10);
    }
  }

  function draw(ctx, game) {
    const { w, h, cam } = game.view;
    const ox = w / 2 - cam.x, oy = h / 2 - cam.y;
    const p = game.player;
    const V = FW.AospVectors;

    drawWorldObjsAndHazards(ctx, game, ox, oy);

    for (const r of game.rings) {
      const k = Math.max(0, Math.min(1, 1 - Math.max(0, r.life) / Math.max(0.001, r.max)));
      const rad = Math.max(0, r.r0 + (r.r1 - r.r0) * k);
      if (rad <= 0.1) continue;
      ctx.globalAlpha = Math.max(0, (1 - k) * (r.soft ? 0.5 : 0.9));
      ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(0.4, r.width * (1 - k * 0.5));
      ctx.beginPath(); ctx.arc(r.x + ox, r.y + oy, rad, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const c of game.chains) {
      ctx.globalAlpha = Math.min(1, c.life / c.max * 1.6);
      ctx.strokeStyle = c.color || CV().bullet || '#BFE9FF'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(c.x1 + ox, c.y1 + oy); ctx.lineTo(c.x2 + ox, c.y2 + oy); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    if (game.zones && game.zones.length) {
      for (const z of game.zones) {
        const k = Math.max(0.2, z.life / z.max);
        ctx.fillStyle = A(z.color || '#FF9A62', 0.14 * k);
        ctx.beginPath(); ctx.arc(z.x + ox, z.y + oy, z.r, 0, TAU); ctx.fill();
        ctx.strokeStyle = A(z.color || '#FF9A62', 0.45 * k); ctx.lineWidth = 1.5;
        if (z.isResidue) ctx.setLineDash([4, 4]);
        ctx.stroke();
        if (z.isResidue) ctx.setLineDash([]);
      }
    }

    for (const m of game.mines) {
      const k = 1 - m.fuse / m.fuseMax;
      ctx.strokeStyle = A(m.color || CV().bulletRule || '#F0B47A', 0.35 + 0.5 * k); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(m.x + ox, m.y + oy, 6 + k * 5, 0, TAU); ctx.stroke();
    }

    for (const d of game.drops) {
      const bob = Math.sin(d.t * 4) * 3;
      ctx.save(); ctx.translate(d.x + ox, d.y + oy + bob);
      const c = CV();
      const col = d.kind === 'part' ? (c.part || '#C1A5F2') : d.kind === 'heal' ? (c.heal || '#8CE0A8') : (c.crystal || '#F0B47A');
      ctx.fillStyle = col; ctx.globalAlpha = Math.min(1, d.life / 3);
      ctx.rotate(d.t * 1.5);
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(5, 0); ctx.lineTo(0, 6); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
      if (d.kind === 'part') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.restore();
    }

    if (p.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < p.trail.length; i++) {
        const a0 = p.trail[i - 1], a1 = p.trail[i];
        const frac = a1.life / a1.max;
        ctx.globalAlpha = frac * 0.42;
        ctx.strokeStyle = CV().playerGlow || '#8FD3E8';
        ctx.lineWidth = Math.max(1.2, frac * 5.2);
        ctx.beginPath();
        ctx.moveTo(a0.x + ox, a0.y + oy);
        ctx.lineTo(a1.x + ox, a1.y + oy);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    ctx.save(); ctx.translate(ox, oy);
    for (const e of game.enemies) drawEnemy(ctx, e, game.time);
    ctx.restore();

    for (const b of game.ebullets) {
      ctx.fillStyle = CV().danger || '#D2707A';
      ctx.beginPath(); ctx.arc(b.x + ox, b.y + oy, b.r, 0, TAU); ctx.fill();
    }
    for (const b of game.bullets) {
      ctx.strokeStyle = b.color || (b.rule ? (CV().bulletRule || '#F0B47A') : (CV().bullet || '#BFE9FF'));
      ctx.lineWidth = b.r;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x + ox, b.y + oy);
      ctx.lineTo(b.x + ox - b.vx * 0.024, b.y + oy - b.vy * 0.024);
      ctx.stroke();
    }

    /* 开普勒的静默弦：绕轨双卫星 */
    if (game.orbitalSats && game.orbitalSats.length) {
      for (const sat of game.orbitalSats) {
        if (sat.sx == null) continue;
        ctx.fillStyle = sat.color || '#FFD678';
        ctx.beginPath(); ctx.arc(sat.sx + ox, sat.sy + oy, 6, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.2; ctx.stroke();
      }
    }

    const cv = CV();
    const blink = p.iframe > 0 && Math.floor(game.time * 18) % 2 === 0;
    const shipScale = (p.radius / 8.5);
    const moving = Math.hypot(p.vx, p.vy) > 28;
    const legsOut = p.dashT > 0 || game.time < 2.4 || (game.autopilot && game.autopilot.active && game.autopilot.phase === 'BRAKING');

    ctx.save(); ctx.translate(p.x + ox, p.y + oy);
    if (!FW.reduced) {
      ctx.fillStyle = A(cv.playerGlow || '#E0E0FF', 0.16);
      ctx.beginPath(); ctx.arc(0, 0, p.radius * 2.2, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = blink ? 0.45 : 1;
    ctx.rotate(Math.atan2(p.aimY, p.aimX));

    if (V && V.drawSpaceshipFull) {
      const thrustScale =
        p.dashT > 0 ? 1.5 : moving ? 0.92 + 0.32 * Math.sin(game.time * 36) : 0.36 + 0.12 * Math.sin(game.time * 12);
      V.drawSpaceshipFull(ctx, shipScale, {
        hullColor: cv.player || '#34A853',
        edgeColor: A(cv.playerEdge || '#FFFFFF', 0.92),
        visorColor: A(cv.playerGlow || '#DCEFFF', 0.88),
        legColor: A(cv.onPrimary || '#FFFFFF', 0.88),
        thrustColor: p.dashT > 0 ? (cv.tertiary || '#61DD82') : (cv.playerGlow || '#FFE082'),
        reticleColor: A(cv.playerGlow || '#8FD3E8', 0.52),
        thrustScale,
        legsOut,
        showReticle: !FW.reduced,
      });
    } else {
      ctx.scale(shipScale, shipScale);
      ctx.fillStyle = cv.player || '#34A853';
      ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-8, -7); ctx.lineTo(-4, 0); ctx.lineTo(-8, 7); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    if (p.shield > 0) {
      const k = Math.min(1, p.shield / CFG.PLAYER.shieldMax);
      const sr = p.radius + 9;
      ctx.strokeStyle = A(cv.shield || '#4F46E5', 0.35 + 0.40 * k); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(p.x + ox, p.y + oy, sr, 0, TAU); ctx.stroke();
    }
    if (game.autopilot && game.autopilot.active) {
      ctx.strokeStyle = A('#FFD678', 0.65); ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.arc(p.x + ox, p.y + oy, p.radius + 20, game.time * 1.4, game.time * 1.4 + Math.PI * 1.4); ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const q of game.particles) {
      const frac = Math.max(0, Math.min(1, Math.max(0, q.life) / Math.max(0.001, q.max)));
      const pr = Math.max(0, q.r * frac);
      if (pr <= 0.05) continue;
      ctx.globalAlpha = frac;
      ctx.fillStyle = q.color;
      ctx.beginPath(); ctx.arc(q.x + ox, q.y + oy, pr, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of game.floats) {
      ctx.globalAlpha = Math.max(0, f.life / f.max);
      ctx.fillStyle = f.color; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x + ox, f.y + oy);
    }
    ctx.globalAlpha = 1;
    if (game.flash > 0) {
      ctx.fillStyle = A(CV().danger || '#DC7878', game.flash * 0.32);
      ctx.fillRect(0, 0, w, h);
    }
  }

  FW.Ent = {
    makePlayer, spawnEnemy, spawnBoss, spawnRingPos, nearestEnemy, bullet,
    damageEnemy, killEnemy, hurtPlayer, doDash, update, draw,
    grantShield, applyElement, hitWorldObj,
    fx, ring, floatText, shake, flash,
  };
})();
