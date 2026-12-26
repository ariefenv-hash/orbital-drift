/* effects.js —— 升级版多块规则与诗律共鸣引擎：
   - 完整实现 8 基础 + 20 多格律诗文效果（含七言/词牌/楚辞/开普勒双卫星）
   - 完整支持 声东击西(altMulBonus) / 水到渠成(reactAccel) / 随机应变(improvScale)
   - 与 A16 Autopilot 巡航诗律触发联动 */
(function () {
  const FW = (window.FW = window.FW || {});
  const { CFG, Audio, Data } = FW;
  function CV() { return (FW.Theme && FW.Theme.canvas) || {}; }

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

  function fire(game, f) {
    const c = f.cache;
    if (!c || !c.ready) return;
    f.fires++;
    f.lock.total = c.segments;
    f.lock.segLeft = Math.min(44, f.lock.segLeft + c.segments);
    f.lock.timer = 0;
    f.lock.pulse = 1;
    Audio.play('rule');
    const Ent = FW.Ent;
    const elemColor = c.primaryElement ? c.primaryElement.color : (CV().ringRule || '#C1A5F2');
    if (c.readMode !== 'silent') {
      Ent.ring(game, game.player.x, game.player.y,
        { r0:8, r1:52, life:0.32, color: elemColor, width:2, soft:true });
    }
    game.ruleLog(f, c.segments);
    if (f.id === 0 && game.onTutorialEvent) game.onTutorialEvent('frame0_fire');
    if (c.autopilotReady && game.checkAutopilotFromFrames) game.checkAutopilotFromFrames();
  }

  function emit(game, event, payload) {
    for (const f of game.frames) {
      const c = f.cache;
      if (!c || !c.ready) continue;
      if (event === 'react' && c.modifiers && c.modifiers.reactAccel > 0) {
        if (c.cond.kind === 'clock') {
          f.clock += c.modifiers.reactAccel;
        } else {
          f.tally += 1;
          let g0 = 0;
          while (f.tally >= c.threshold && g0++ < 4) {
            f.tally -= c.threshold;
            fire(game, f);
          }
        }
      }
      if (c.cond.kind !== 'event' || c.cond.event !== event) continue;
      f.tally++;
      let guard = 0;
      while (f.tally >= c.threshold && guard++ < 8) {
        f.tally -= c.threshold;
        fire(game, f);
      }
    }
    void payload;
  }

  function countNearEnemies(game, radius) {
    const p = game.player;
    const r2 = radius * radius;
    let cnt = 0;
    for (const e of game.enemies) {
      if (e.dead) continue;
      const dx = e.x - p.x, dy = e.y - p.y;
      if (dx * dx + dy * dy < r2) cnt++;
    }
    return cnt;
  }

  function tick(game, dt) {
    const p = game.player;
    const nearCount = countNearEnemies(game, CFG.NEAR_RADIUS);
    game.nearAcc += dt;
    while (game.nearAcc >= CFG.NEAR_TICK) {
      game.nearAcc -= CFG.NEAR_TICK;
      if (nearCount > 0) emit(game, 'near', { nearCount });
    }
    const moveSpdNow = Math.hypot(p.vx || 0, p.vy || 0);
    if ((game.autopilot && game.autopilot.active) || (moveSpdNow <= p.speed * 1.15 && p.dashT <= 0)) {
      game.wanderAcc = (game.wanderAcc || 0) + dt;
      while (game.wanderAcc >= 0.90) {
        game.wanderAcc -= 0.90;
        emit(game, 'wander', {});
      }
    }
    if (game.zones && game.zones.length > 0) {
      game.lingerAcc = (game.lingerAcc || 0) + dt;
      while (game.lingerAcc >= 0.85) {
        game.lingerAcc -= 0.85;
        emit(game, 'lingering', {});
      }
    }

    const stageMult = (game.stageMod && game.stageMod.chargeMul) ? game.stageMod.chargeMul : 1;
    const playerChargeMult = 1 + ((p && p.chargeBonus) || 0) + ((p && p.pct && p.pct.chargeRate) || 0);
    const phase = resolvePhase(game);
    const phaseChargeMul = phase && phase.thresholdMul ? 1 / phase.thresholdMul : 1;

    for (const f of game.frames) {
      const c = f.cache;
      if (!c || !c.ready) continue;
      if (c.cond.kind === 'clock') {
        const craneBonus = c.modifiers && c.modifiers.nearSpeedup
          ? Math.min(0.60, nearCount * c.modifiers.nearSpeedup)
          : 0;
        const elemBonus = (game.stageMod && game.stageMod.frostVoltBoost && (c.elements.includes('frost') || c.elements.includes('volt')))
          ? 0.15 : 0;
        f.clock += dt * (1 + craneBonus + elemBonus) * stageMult * playerChargeMult * phaseChargeMul;
        let guard = 0;
        while (f.clock >= c.threshold && guard++ < 8) {
          f.clock -= c.threshold;
          fire(game, f);
        }
      }
      const L = f.lock;
      if (L.segLeft > 0) {
        L.timer += dt;
        let guard = 0;
        while (L.timer >= CFG.FRAME_SEG_DELAY && L.segLeft > 0 && guard++ < 12) {
          L.timer -= CFG.FRAME_SEG_DELAY;
          L.segLeft--;
          exec(game, f, L.total - L.segLeft, L.total);
        }
      }
    }
    void p;
  }

  function execEffect(game, f, effectDef, rawPower, modState, elementId, elemList, segIdx) {
    const Ent = FW.Ent;
    const p = game.player;
    const E = effectDef;
    const elemColor = (elementId && CFG.element(elementId)?.color) || CV().bulletRule || '#F0B47A';

    const target = Ent.nearestEnemy(game, p.x, p.y);
    let ax = p.aimX, ay = p.aimY;
    if (target) {
      const d = Math.hypot(target.x - p.x, target.y - p.y) || 1;
      ax = (target.x - p.x) / d; ay = (target.y - p.y) / d;
    }

    const radMul = 1 + (modState.radiusBonus || 0);
    const spdMul = 1 + (modState.speedBonus || 0);
    const zoneLifeMul = (game.sectorMotif === 'echo_sector' ? 1.35 : 1) * (1 + (modState.zoneLifeBonus || 0));
    const dmgOpt = {
      color: elemColor,
      element: elementId || E.element || null,
      shieldLeech: modState.shieldLeech || 0,
      bilingualCrit: !!(modState.bilingualCrit || E.readMode === 'mosaic' || E.readMode === 'log'),
      polarity: modState.polarity || '+',
      phaseBoost: !!modState.phaseBoost,
      inertBreaker: !!modState.inertBreaker,
      zoneLifeBonus: modState.zoneLifeBonus || 0,
      elemList,
    };

    function fireBullet(bx, by, bdx, bdy, bspd, bdmg, bopt) {
      Ent.bullet(game, bx, by, bdx, bdy, bspd, bdmg, {
        polarity: dmgOpt.polarity,
        phaseBoost: dmgOpt.phaseBoost,
        inertBreaker: dmgOpt.inertBreaker,
        ...bopt,
      });
    }

    switch (E.id) {
      case 'volley':
      case 'verse_snow_river': {
        const shots = (E.shots || 5) + (modState.extraShots || 0);
        for (let i = 0; i < shots; i++) {
          const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * (E.spread || 0.14);
          fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
            CFG.PLAYER.bulletSpeed * (E.speedMul || 1.05) * spdMul, rawPower * (E.per || 0.44),
            {
              pierce: (E.pierce || 1) + (modState.pierceBonus || 0),
              r: E.id === 'verse_snow_river' ? 4.8 : 4, color: elemColor, rule: true,
              element: dmgOpt.element,
              rangeDamageBonus: modState.rangeDamageBonus || 0,
              shieldLeech: dmgOpt.shieldLeech,
              originX: p.x, originY: p.y,
            });
        }
        break;
      }
      case 'nova': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        Ent.ring(game, p.x, p.y, { r0:12, r1:R, life:0.42, color: elemColor, width:3 });
        for (const e of game.enemies) {
          const dx = e.x - p.x, dy = e.y - p.y;
          if (dx*dx + dy*dy < R*R) Ent.damageEnemy(game, e, rawPower, dmgOpt);
        }
        Ent.shake(game, 2);
        break;
      }
      case 'chain':
      case 'verse_volt': {
        let cur = target, from = { x:p.x, y:p.y };
        const hit = new Set();
        const jumps = (E.jumps || 3) + (modState.extraShots ? 1 : 0);
        for (let i = 0; i < jumps && cur; i++) {
          hit.add(cur);
          game.chains.push({ x1:from.x, y1:from.y, x2:cur.x, y2:cur.y, life:0.28, max:0.28, color: elemColor });
          const jDmg = rawPower * Math.max(0.45, 1 - i * (E.falloff || 0.12));
          Ent.damageEnemy(game, cur, jDmg, dmgOpt);
          if (E.id === 'verse_volt') {
            Ent.ring(game, cur.x, cur.y, { r0:4, r1:46 * radMul, life:0.28, color: elemColor, width:2 });
          }
          from = { x:cur.x, y:cur.y };
          let nxt = null, bd = (E.jumpRange * radMul) ** 2;
          for (const e of game.enemies) {
            if (e.dead || hit.has(e)) continue;
            const dx = e.x - from.x, dy = e.y - from.y, d2 = dx*dx + dy*dy;
            if (d2 < bd) { bd = d2; nxt = e; }
          }
          cur = nxt;
        }
        break;
      }
      case 'heal': {
        const before = p.hp;
        p.hp = Math.min(p.hpMax, p.hp + rawPower);
        if (p.hp === before) {
          Ent.grantShield(game, rawPower * (E.shieldRatio || 0.5));
        }
        Ent.floatText(game, p.x, p.y - 26, '+' + Math.round(rawPower), CV().heal || '#8CE0A8');
        break;
      }
      case 'shield': {
        const added = Ent.grantShield(game, rawPower);
        if (added <= 0.5) p.hp = Math.min(p.hpMax, p.hp + rawPower * (E.healRatio || 0.4));
        break;
      }
      case 'pull': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        Ent.ring(game, p.x, p.y, { r0:R, r1:20, life:0.5, color: elemColor, width:2 });
        for (const e of game.enemies) {
          const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
          if (d < R) {
            e.x += dx / d * rawPower * E.pullPer; e.y += dy / d * rawPower * E.pullPer;
            e.slow = Math.max(e.slow || 0, E.slow);
            Ent.applyElement(game, e, dmgOpt.element, rawPower * 0.35, dmgOpt);
          }
        }
        break;
      }
      case 'mine': {
        game.mines.push({
          x:p.x, y:p.y, fuse:E.fuse, fuseMax:E.fuse,
          r:Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul),
          dmg:rawPower * E.dmgMul,
          element: dmgOpt.element, color: elemColor,
        });
        break;
      }
      case 'haste': {
        p.hasteAmt = Math.min(E.cap, Math.max(p.hasteAmt, rawPower));
        p.hasteT = E.tBase + rawPower * E.tPer;
        break;
      }
      case 'verse_frost': {
        const strikes = (E.strikes || 3) + (modState.extraShots ? 1 : 0);
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        for (let i = 0; i < strikes; i++) {
          const cand = game.enemies.length
            ? game.enemies[Math.floor(game.rng.next() * game.enemies.length)]
            : null;
          const cx = cand ? cand.x + (game.rng.next() - 0.5) * 40 : p.x + Math.cos(i * 2.1) * 90;
          const cy = cand ? cand.y + (game.rng.next() - 0.5) * 40 : p.y + Math.sin(i * 2.1) * 90;
          Ent.ring(game, cx, cy, { r0:6, r1:R, life:0.42, color: elemColor, width:2.5 });
          for (const e of game.enemies) {
            const dx = e.x - cx, dy = e.y - cy;
            if (dx*dx + dy*dy < R*R) {
              e.slow = Math.max(e.slow || 0, 2.4);
              Ent.damageEnemy(game, e, rawPower * 0.92, dmgOpt);
            }
          }
        }
        break;
      }
      case 'verse_tide':
      case 'verse_tide_vast': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        Ent.ring(game, p.x, p.y, { r0:14, r1:R, life:0.46, color: elemColor, width:3 });
        for (const e of game.enemies) {
          const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
          if (d < R) {
            e.knockX += (dx / d) * (E.id === 'verse_tide_vast' ? 185 : 145);
            e.knockY += (dy / d) * (E.id === 'verse_tide_vast' ? 185 : 145);
            Ent.damageEnemy(game, e, rawPower * 0.88, dmgOpt);
          }
        }
        Ent.grantShield(game, E.shieldGain || 5);
        if (E.id === 'verse_tide_vast') {
          p.hasteAmt = Math.min(0.9, Math.max(p.hasteAmt || 0, 0.28));
          p.hasteT = Math.max(p.hasteT || 0, 1.8);
        }
        break;
      }
      case 'verse_ember': {
        const cnt = (E.meteors || 4) + (modState.extraShots ? 1 : 0);
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        for (let i = 0; i < cnt; i++) {
          const a = Math.atan2(ay, ax) + (i / cnt) * Math.PI * 2;
          const dist = 75 + game.rng.next() * 70;
          const zx = p.x + Math.cos(a) * dist, zy = p.y + Math.sin(a) * dist;
          Ent.ring(game, zx, zy, { r0:4, r1:R, life:0.35, color: elemColor, width:2 });
          if (game.zones && game.zones.length < 26) {
            const zLife = 2.8 * zoneLifeMul;
            game.zones.push({ x:zx, y:zy, r:R, life:zLife, max:zLife, tick:0, dmg:rawPower * 0.42, element:dmgOpt.element, color:elemColor });
          }
          for (const e of game.enemies) {
            const dx = e.x - zx, dy = e.y - zy;
            if (dx*dx + dy*dy < R*R) Ent.damageEnemy(game, e, rawPower * 0.72, dmgOpt);
          }
        }
        break;
      }
      case 'verse_astral': {
        const shots = 1 + (modState.extraShots ? 2 : 0);
        for (let i = 0; i < shots; i++) {
          const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * 0.14;
          fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
            CFG.PLAYER.bulletSpeed * E.speedMul * spdMul, rawPower * E.dmgMul,
            {
              pierce: (E.pierce || 4) + (modState.pierceBonus || 0),
              r: 6.5, color: elemColor, rule: true,
              element: dmgOpt.element,
              rangeDamageBonus: (modState.rangeDamageBonus || 0) + 0.15,
              shieldLeech: dmgOpt.shieldLeech,
              originX: p.x, originY: p.y,
            });
        }
        break;
      }
      case 'verse_moon': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        Ent.ring(game, p.x, p.y, { r0:10, r1:R, life:0.45, color: elemColor, width:2.5 });
        for (const e of game.enemies) {
          const dx = e.x - p.x, dy = e.y - p.y;
          if (dx*dx + dy*dy < R*R) Ent.damageEnemy(game, e, rawPower * 0.85, dmgOpt);
        }
        p.hp = Math.min(p.hpMax, p.hp + (E.healGain || 6));
        Ent.grantShield(game, E.shieldGain || 4);
        break;
      }
      case 'verse_nova_star': {
        const bolts = (E.shots || 6) + (modState.extraShots || 0);
        const cands = game.enemies.filter(e => !e.dead).slice(0, bolts);
        for (let i = 0; i < bolts; i++) {
          const tgt = cands[i % Math.max(1, cands.length)];
          const ang = tgt
            ? Math.atan2(tgt.y - p.y, tgt.x - p.x) + (i >= cands.length ? (i - cands.length) * 0.15 : 0)
            : Math.atan2(ay, ax) + (i / bolts) * Math.PI * 2;
          fireBullet(p.x, p.y, Math.cos(ang), Math.sin(ang),
            CFG.PLAYER.bulletSpeed * (E.speedMul || 1.25) * spdMul, rawPower * (E.per || 0.55),
            {
              pierce: (E.pierce || 2) + (modState.pierceBonus || 0),
              r: 4.5, color: elemColor, rule: true,
              element: dmgOpt.element,
              rangeDamageBonus: modState.rangeDamageBonus || 0,
              shieldLeech: dmgOpt.shieldLeech,
              originX: p.x, originY: p.y,
            });
        }
        break;
      }
      case 'verse_frost_blade': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        const aimAng = Math.atan2(ay, ax);
        Ent.ring(game, p.x + Math.cos(aimAng) * R * 0.25, p.y + Math.sin(aimAng) * R * 0.25,
          { r0:18, r1:R, life:0.38, color: elemColor, width:3.5 });
        for (const e of game.enemies) {
          if (e.dead) continue;
          const dx = e.x - p.x, dy = e.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < R) {
            const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - aimAng), Math.cos(Math.atan2(dy, dx) - aimAng)));
            if (angDiff <= Math.PI * 0.62 || dist < 44) {
              e.slow = Math.max(e.slow || 0, 3.0);
              Ent.damageEnemy(game, e, rawPower * 1.05, dmgOpt);
            }
          }
        }
        break;
      }
      case 'verse_volt_cage': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        const tx = target ? target.x : p.x + ax * 110;
        const ty = target ? target.y : p.y + ay * 110;
        Ent.ring(game, tx, ty, { r0:10, r1:R, life:0.42, color: elemColor, width:2.5 });
        if (game.zones && game.zones.length < 28) {
          const zLife = 3.2 * zoneLifeMul;
          game.zones.push({ x:tx, y:ty, r:R, life:zLife, max:zLife, tick:0, dmg:rawPower * 0.45, element:dmgOpt.element || 'volt', color:elemColor });
        }
        for (const e of game.enemies) {
          if (!e.dead && (e.x - tx) ** 2 + (e.y - ty) ** 2 < R * R) {
            Ent.damageEnemy(game, e, rawPower * 0.72, dmgOpt);
          }
        }
        break;
      }
      case 'verse_ember_halo': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        Ent.ring(game, p.x, p.y, { r0:10, r1:R, life:0.42, color: elemColor, width:3 });
        p.hasteAmt = Math.min(0.9, Math.max(p.hasteAmt || 0, 0.25));
        p.hasteT = Math.max(p.hasteT || 0, 1.5);
        for (const e of game.enemies) {
          const dx = e.x - p.x, dy = e.y - p.y, dist = Math.hypot(dx, dy) || 1;
          if (dist < R) {
            e.knockX += (dx / dist) * 115;
            e.knockY += (dy / dist) * 115;
            Ent.damageEnemy(game, e, rawPower * 0.92, dmgOpt);
          }
        }
        break;
      }

      /* ★ 新增多格律诗文效果 */
      case 'verse_night_sail': {
        const shots = (E.shots || 4) + (modState.extraShots || 0);
        for (let i = 0; i < shots; i++) {
          const ang = Math.atan2(ay, ax) + (i / shots) * Math.PI * 2;
          fireBullet(p.x, p.y, Math.cos(ang), Math.sin(ang),
            CFG.PLAYER.bulletSpeed * (E.speedMul || 1.22) * spdMul, rawPower * (E.per || 0.65),
            {
              pierce: (E.pierce || 2) + (modState.pierceBonus || 0),
              r: 5, color: elemColor, rule: true,
              element: dmgOpt.element,
              rangeDamageBonus: (modState.rangeDamageBonus || 0) + 0.12,
              shieldLeech: dmgOpt.shieldLeech,
              originX: p.x, originY: p.y,
            });
        }
        Ent.grantShield(game, E.shieldGain || 4);
        p.hasteAmt = Math.min(0.9, Math.max(p.hasteAmt || 0, 0.16));
        p.hasteT = Math.max(p.hasteT || 0, 1.2);
        break;
      }
      case 'verse_lone_sail': {
        const hasMark = !!(target && (target.elem || target.fragileT > 0));
        const dmgBonus = hasMark ? 1.40 : 1.0;
        const shots = 1 + (modState.extraShots ? 1 : 0);
        for (let i = 0; i < shots; i++) {
          const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * 0.10;
          fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
            CFG.PLAYER.bulletSpeed * (E.speedMul || 1.38) * spdMul, rawPower * (E.dmgMul || 1.22) * dmgBonus,
            {
              pierce: (E.pierce || 3) + (modState.pierceBonus || 0),
              r: 6, color: elemColor, rule: true,
              element: dmgOpt.element,
              forceCrit: hasMark,
              shieldLeech: dmgOpt.shieldLeech,
              originX: p.x, originY: p.y,
            });
        }
        break;
      }
      case 'verse_frost_sword': {
        const shots = 1 + (modState.extraShots ? 1 : 0);
        for (let i = 0; i < shots; i++) {
          const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * 0.16;
          fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
            CFG.PLAYER.bulletSpeed * (E.speedMul || 1.36) * spdMul, rawPower * (E.dmgMul || 1.42),
            {
              pierce: (E.pierce || 6) + (modState.pierceBonus || 0),
              r: 10.5, color: elemColor, rule: true,
              element: dmgOpt.element,
              armorBreak: true,
              shieldLeech: dmgOpt.shieldLeech,
              originX: p.x, originY: p.y,
            });
        }
        break;
      }
      case 'verse_thunder_wake': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        Ent.ring(game, p.x, p.y, { r0:12, r1:R, life:0.46, color: elemColor, width:3.2 });
        let popped = 0;
        for (const e of game.enemies) {
          if (e.dead) continue;
          const dx = e.x - p.x, dy = e.y - p.y;
          if (dx*dx + dy*dy < R*R) {
            const markedBonus = e.elem ? 1.45 : 0.85;
            if (e.elem) popped++;
            Ent.damageEnemy(game, e, rawPower * markedBonus, dmgOpt);
          }
        }
        for (const fr of game.frames) {
          if (fr.cache && fr.cache.ready && fr.cache.cond.kind === 'clock') fr.clock += 0.25;
        }
        if (popped > 0) Ent.floatText(game, p.x, p.y - 32, '百川醒 ×' + popped, elemColor);
        break;
      }
      case 'verse_refract_guard': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        Ent.ring(game, p.x, p.y, { r0:16, r1:R, life:0.44, color: elemColor, width:3 });
        let clearedBullets = 0;
        if (game.ebullets && game.ebullets.length) {
          for (const b of game.ebullets) {
            if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < R * R && clearedBullets < 12) {
              b.life = 0;
              clearedBullets++;
            }
          }
          if (clearedBullets > 0) Ent.floatText(game, p.x, p.y - 26, '折光消弹 ' + clearedBullets, elemColor);
        }
        for (const e of game.enemies) {
          if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
            Ent.damageEnemy(game, e, rawPower * 0.88, dmgOpt);
          }
        }
        Ent.grantShield(game, E.shieldGain || 7);
        break;
      }
      case 'verse_mirror_lake': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        const tx = target ? target.x : p.x + ax * 105;
        const ty = target ? target.y : p.y + ay * 105;
        Ent.ring(game, tx, ty, { r0:14, r1:R, life:0.46, color: elemColor, width:2.5 });
        if (game.zones && game.zones.length < 28) {
          const zLife = 3.4 * zoneLifeMul;
          game.zones.push({
            x:tx, y:ty, r:R, life:zLife, max:zLife, tick:0,
            dmg:rawPower * 0.40, element:dmgOpt.element || 'tide', color:elemColor,
            pullStrength: 68,
          });
        }
        break;
      }
      case 'verse_flame_march': {
        const aimAng = Math.atan2(ay, ax);
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul) * 0.72;
        for (let i = 0; i < 4; i++) {
          const dist = 56 + i * 52;
          const zx = p.x + Math.cos(aimAng) * dist;
          const zy = p.y + Math.sin(aimAng) * dist;
          Ent.ring(game, zx, zy, { r0:6, r1:R, life:0.36, color: elemColor, width:2.5 });
          if (game.zones && game.zones.length < 28) {
            const zLife = 2.6 * zoneLifeMul;
            game.zones.push({ x:zx, y:zy, r:R, life:zLife, max:zLife, tick:0, dmg:rawPower * 0.44, element:dmgOpt.element || 'ember', color:elemColor });
          }
          for (const e of game.enemies) {
            if (!e.dead && (e.x - zx) ** 2 + (e.y - zy) ** 2 < R * R) {
              Ent.damageEnemy(game, e, rawPower * 0.76, dmgOpt);
            }
          }
        }
        break;
      }
      case 'verse_kepler_string': {
        const count = (E.satellites || 2) + (modState.extraShots ? 1 : 0);
        game.orbitalSats = [];
        for (let i = 0; i < count; i++) {
          game.orbitalSats.push({
            ang: (i / count) * Math.PI * 2,
            rOrbit: (E.rOrbit || 66) * radMul,
            life: E.duration || 5.5,
            max: E.duration || 5.5,
            dmg: rawPower * 0.78,
            element: dmgOpt.element || 'astral',
            color: elemColor,
            hitCd: new Map(),
          });
        }
        Ent.ring(game, p.x, p.y, { r0:12, r1:72 * radMul, life:0.35, color: elemColor, width:2 });
        break;
      }

      /* ★ D 层二创设定 · 12 类新体式专属效果 */
      case 'verse_yuefu_song': {
        const isEven = (segIdx || 1) % 2 === 0;
        const shots = (isEven ? 5 : 3) + (modState.extraShots || 0);
        const spread = isEven ? 0.17 : 0.11;
        for (let i = 0; i < shots; i++) {
          const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * spread;
          fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
            CFG.PLAYER.bulletSpeed * (E.speedMul || 1.26) * spdMul, rawPower * (isEven ? 0.48 : 0.62),
            {
              pierce: (E.pierce || 2) + (modState.pierceBonus || 0),
              r: 4.5, color: elemColor, rule: true,
              element: dmgOpt.element,
              shieldLeech: dmgOpt.shieldLeech,
              originX: p.x, originY: p.y,
            });
        }
        if (isEven) {
          p.hasteAmt = Math.min(0.9, Math.max(p.hasteAmt || 0, 0.16));
          p.hasteT = Math.max(p.hasteT || 0, 1.1);
        }
        break;
      }
      case 'verse_sao_lament': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        const aimAng = Math.atan2(ay, ax);
        Ent.ring(game, p.x + Math.cos(aimAng) * 28, p.y + Math.sin(aimAng) * 28, { r0:12, r1:R, life:0.38, color: elemColor, width:2.8 });
        for (const e of game.enemies) {
          if (e.dead) continue;
          const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
          if (d < R) {
            e.knockX += (dx / d) * 110;
            e.knockY += (dy / d) * 110;
            Ent.damageEnemy(game, e, rawPower * 0.96, dmgOpt);
          }
        }
        break;
      }
      case 'verse_xiaoling_twin': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        const upperStanza = (segIdx || 1) % 2 === 1;
        const stanzaElem = upperStanza ? (dmgOpt.element || 'frost') : 'ember';
        const stCol = CFG.element(stanzaElem)?.color || elemColor;
        Ent.ring(game, p.x, p.y, { r0:10, r1:R, life:0.38, color: stCol, width:2.4 });
        for (const e of game.enemies) {
          if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
            if (upperStanza) e.slow = Math.max(e.slow || 0, 2.4);
            Ent.damageEnemy(game, e, rawPower * (upperStanza ? 0.90 : 0.85), { ...dmgOpt, element: stanzaElem, color: stCol });
          }
        }
        if (!upperStanza) Ent.grantShield(game, E.shieldGain || 5);
        break;
      }
      case 'verse_taoshu_suite': {
        const beat = ((segIdx || 1) - 1) % 3;
        if (beat === 0) {
          const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
          Ent.ring(game, p.x, p.y, { r0:10, r1:R, life:0.32, color: elemColor, width:2 });
          for (const e of game.enemies) {
            if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
              e.slow = Math.max(e.slow || 0, 1.8);
              Ent.damageEnemy(game, e, rawPower * 0.72, dmgOpt);
            }
          }
        } else if (beat === 1) {
          fireBullet(p.x, p.y, ax, ay, CFG.PLAYER.bulletSpeed * 1.38 * spdMul, rawPower * 1.05, {
            pierce: (E.pierce || 3) + 2 + (modState.pierceBonus || 0),
            r: 6, color: elemColor, rule: true, element: dmgOpt.element,
            shieldLeech: dmgOpt.shieldLeech, originX: p.x, originY: p.y,
          });
        } else {
          const R = Math.min(E.rCap * radMul * 1.15, (E.rBase + rawPower * E.rPer) * radMul * 1.15);
          Ent.ring(game, p.x, p.y, { r0:14, r1:R, life:0.42, color: '#FFD678', width:3.2 });
          for (const e of game.enemies) {
            if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
              Ent.damageEnemy(game, e, rawPower * 1.48, { ...dmgOpt, forceCrit: true, armorBreak: true });
            }
          }
        }
        break;
      }
      case 'verse_fu_catalog': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        Ent.ring(game, p.x, p.y, { r0:12, r1:R, life:0.46, color: elemColor, width:3 });
        for (const e of game.enemies) {
          const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
          if (!e.dead && d < R) {
            e.knockX += (dx / d) * 120;
            e.knockY += (dy / d) * 120;
            Ent.damageEnemy(game, e, rawPower * 0.94, dmgOpt);
          }
        }
        Ent.grantShield(game, E.shieldGain || 4);
        break;
      }
      case 'verse_huiwen_orb': {
        const spdNow = Math.hypot(p.vx || 0, p.vy || 0);
        const forwardRead = spdNow > p.speed * 0.45 || p.dashT > 0;
        if (forwardRead) {
          const shots = (E.shots || 5) + (modState.extraShots || 0);
          for (let i = 0; i < shots; i++) {
            const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * 0.14;
            fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
              CFG.PLAYER.bulletSpeed * (E.speedMul || 1.25) * spdMul, rawPower * 0.56,
              {
                pierce: (E.pierce || 2) + (modState.pierceBonus || 0),
                r: 5, color: elemColor, rule: true, element: dmgOpt.element,
                shieldLeech: dmgOpt.shieldLeech, originX: p.x, originY: p.y,
              });
          }
        } else {
          const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
          Ent.ring(game, p.x, p.y, { r0:R, r1:20, life:0.42, color: elemColor, width:2.5 });
          let cleared = 0;
          if (game.ebullets && game.ebullets.length) {
            for (const b of game.ebullets) {
              if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < R * R && cleared < 8) { b.life = 0; cleared++; }
            }
          }
          for (const e of game.enemies) {
            if (e.dead) continue;
            const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
            if (d < R) {
              e.x += (dx / d) * Math.min(d * 0.35, 32);
              e.y += (dy / d) * Math.min(d * 0.35, 32);
              Ent.damageEnemy(game, e, rawPower * 0.85, dmgOpt);
            }
          }
          Ent.grantShield(game, E.shieldGain || 6);
        }
        break;
      }
      case 'verse_dingzhen_link': {
        let cur = target, from = { x:p.x, y:p.y };
        const hit = new Set();
        const jumps = (E.jumps || 4) + (modState.extraShots ? 1 : 0);
        for (let i = 0; i < jumps && cur; i++) {
          hit.add(cur);
          game.chains.push({ x1:from.x, y1:from.y, x2:cur.x, y2:cur.y, life:0.26, max:0.26, color: elemColor });
          Ent.damageEnemy(game, cur, rawPower * Math.max(0.50, 1 - i * 0.12), dmgOpt);
          from = { x:cur.x, y:cur.y };
          let nxt = null, bd = ((E.jumpRange || 275) * radMul) ** 2;
          for (const e of game.enemies) {
            if (e.dead || hit.has(e)) continue;
            const d2 = (e.x - from.x) ** 2 + (e.y - from.y) ** 2;
            if (d2 < bd) { bd = d2; nxt = e; }
          }
          cur = nxt;
        }
        break;
      }
      case 'verse_jiju_anthology': {
        const shots = (E.shots || 3) + (modState.extraShots || 0);
        for (let i = 0; i < shots; i++) {
          const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * 0.18;
          fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
            CFG.PLAYER.bulletSpeed * (E.speedMul || 1.30) * spdMul, rawPower * (E.per || 0.62),
            {
              pierce: (E.pierce || 3) + (modState.pierceBonus || 0),
              r: 5.5, color: elemColor, rule: true, element: dmgOpt.element,
              shieldLeech: dmgOpt.shieldLeech, originX: p.x, originY: p.y,
            });
        }
        break;
      }
      case 'verse_cangtou_seal': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        const head = (f && f.cache && f.cache.formInfo && f.cache.formInfo.shipHead) || '舟';
        Ent.ring(game, p.x, p.y, { r0:10, r1:R, life:0.40, color: elemColor, width:2.6 });
        if (!FW.reduced && (segIdx || 1) === 1) {
          Ent.floatText(game, p.x, p.y - 28, head + '·印', elemColor);
        }
        for (const e of game.enemies) {
          if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
            Ent.damageEnemy(game, e, rawPower * 0.96, dmgOpt);
          }
        }
        break;
      }
      case 'verse_gatha_silence': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        Ent.grantShield(game, (E.shieldGain || 8) + rawPower * 0.20);
        p.hp = Math.min(p.hpMax, p.hp + (E.healGain || 4));
        p.dashCd = Math.max(0, p.dashCd - 0.25);
        for (const fr of game.frames) {
          if (fr !== f && fr.cache && fr.cache.ready && fr.cache.cond.kind === 'clock') {
            fr.clock += 0.18;
          }
        }
        for (const e of game.enemies) {
          if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
            e.slow = Math.max(e.slow || 0, 2.2);
            Ent.damageEnemy(game, e, rawPower * 0.65, dmgOpt);
          }
        }
        break;
      }
      case 'verse_polyglot_beacon': {
        const shots = (E.shots || 2) + (modState.extraShots || 0);
        for (let i = 0; i < shots; i++) {
          const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * 0.10;
          fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
            CFG.PLAYER.bulletSpeed * (E.speedMul || 1.40) * spdMul, rawPower * (E.per || 0.78),
            {
              pierce: (E.pierce || 4) + (modState.pierceBonus || 0),
              r: 6, color: elemColor, rule: true, element: dmgOpt.element,
              forceCrit: i === shots - 1, armorBreak: true,
              shieldLeech: dmgOpt.shieldLeech, originX: p.x, originY: p.y,
            });
        }
        break;
      }
      case 'verse_log_telemetry': {
        let best = target;
        let bestScore = -1;
        for (const e of game.enemies) {
          if (e.dead) continue;
          const sc = (e.boss ? 10000 : 0) + e.hpMax - Math.hypot(e.x - p.x, e.y - p.y) * 0.2;
          if (sc > bestScore) { bestScore = sc; best = e; }
        }
        if (best) {
          game.chains.push({ x1:p.x, y1:p.y, x2:best.x, y2:best.y, life:0.28, max:0.28, color: elemColor });
          Ent.ring(game, best.x, best.y, { r0:6, r1:48 * radMul, life:0.28, color: elemColor, width:2 });
          Ent.damageEnemy(game, best, rawPower * 1.25, { ...dmgOpt, armorBreak: true });
        }
        break;
      }
      case 'verse_chuhuan_yao': {
        const isEven = (segIdx || 1) % 2 === 0;
        const shots = (E.shots || 4) + (modState.extraShots || 0);
        const spread = isEven ? 0.16 : 0.11;
        for (let i = 0; i < shots; i++) {
          const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * spread;
          fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
            CFG.PLAYER.bulletSpeed * (E.speedMul || 1.25) * spdMul, rawPower * (E.per || 0.56),
            {
              pierce: (E.pierce || 2) + (modState.pierceBonus || 0),
              r: 5, color: elemColor, rule: true, element: dmgOpt.element,
              shieldLeech: dmgOpt.shieldLeech, originX: p.x, originY: p.y,
            });
        }
        if (isEven) {
          p.hasteAmt = Math.min(0.9, Math.max(p.hasteAmt || 0, 0.16));
          p.hasteT = Math.max(p.hasteT || 0, 1.2);
        }
        break;
      }
      case 'verse_taixu_shejiang': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        const aimAng = Math.atan2(ay, ax);
        const cx = p.x + Math.cos(aimAng) * 32, cy = p.y + Math.sin(aimAng) * 32;
        Ent.ring(game, cx, cy, { r0:12, r1:R, life:0.42, color: elemColor, width:2.8 });
        for (const e of game.enemies) {
          if (e.dead) continue;
          const dx = e.x - cx, dy = e.y - cy, d = Math.hypot(dx, dy) || 1;
          if (d < R) {
            e.knockX += (dx / d) * 95;
            e.knockY += (dy / d) * 95;
            Ent.damageEnemy(game, e, rawPower * 0.94, dmgOpt);
          }
        }
        Ent.grantShield(game, E.shieldGain || 5);
        if (game.zones && game.zones.length < 28) {
          const zLife = 2.8 * zoneLifeMul;
          game.zones.push({ x:cx, y:cy, r:Math.min(72, R * 0.48), life:zLife, max:zLife, tick:0, dmg:rawPower * 0.30, element:dmgOpt.element || 'tide', color:elemColor, pullStrength: 42 });
        }
        break;
      }
      case 'verse_xinghu_man': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        const upper = (segIdx || 1) % 2 === 1;
        const stElem = upper ? (dmgOpt.element || 'frost') : 'ember';
        const stCol = CFG.element(stElem)?.color || elemColor;
        Ent.ring(game, p.x, p.y, { r0:10, r1:R, life:0.40, color: stCol, width:2.2 });
        for (const e of game.enemies) {
          if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
            if (upper) e.slow = Math.max(e.slow || 0, 2.5);
            Ent.damageEnemy(game, e, rawPower * (upper ? 0.88 : 0.86), { ...dmgOpt, element: stElem, color: stCol });
          }
        }
        if (!upper) {
          Ent.grantShield(game, E.shieldGain || 6);
          game.elemHeat = Math.min(100, (game.elemHeat || 0) + 5);
        }
        break;
      }
      case 'verse_sandie_tiaoxing': {
        const beat = ((segIdx || 1) - 1) % 3;
        if (beat === 0) {
          const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
          Ent.ring(game, p.x, p.y, { r0:10, r1:R, life:0.34, color: elemColor, width:2 });
          for (const e of game.enemies) {
            if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
              e.slow = Math.max(e.slow || 0, 2.0);
              Ent.damageEnemy(game, e, rawPower * 0.74, dmgOpt);
            }
          }
        } else if (beat === 1) {
          fireBullet(p.x, p.y, ax, ay, CFG.PLAYER.bulletSpeed * (E.speedMul || 1.30) * spdMul, rawPower * 1.04, {
            pierce: (E.pierce || 3) + 2 + (modState.pierceBonus || 0),
            r: 5.5, color: elemColor, rule: true, element: dmgOpt.element,
            shieldLeech: dmgOpt.shieldLeech, originX: p.x, originY: p.y,
          });
        } else {
          const R = Math.min(E.rCap * radMul * 1.12, (E.rBase + rawPower * E.rPer) * radMul * 1.12);
          Ent.ring(game, p.x, p.y, { r0:12, r1:R, life:0.42, color: '#FFD678', width:2.8 });
          for (const e of game.enemies) {
            if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
              Ent.damageEnemy(game, e, rawPower * 1.40, { ...dmgOpt, forceCrit: true, armorBreak: true });
            }
          }
        }
        break;
      }
      case 'verse_wuqi_heliu': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        Ent.ring(game, p.x, p.y, { r0:14, r1:R, life:0.48, color: elemColor, width:2.8 });
        for (const e of game.enemies) {
          const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
          if (!e.dead && d < R) {
            e.knockX += (dx / d) * 105;
            e.knockY += (dy / d) * 105;
            Ent.damageEnemy(game, e, rawPower * 0.92, dmgOpt);
          }
        }
        Ent.grantShield(game, E.shieldGain || 5);
        if (game.zones && game.zones.length < 28) {
          const zLife = 3.0 * zoneLifeMul;
          game.zones.push({ x:p.x + ax * 70, y:p.y + ay * 70, r:Math.min(76, R * 0.44), life:zLife, max:zLife, tick:0, dmg:rawPower * 0.34, element:dmgOpt.element || 'tide', color:elemColor, pullStrength: 46 });
        }
        break;
      }
      case 'verse_jingshui_fuguang': {
        const spdNow = Math.hypot(p.vx || 0, p.vy || 0);
        const forwardRead = spdNow > p.speed * 0.45 || p.dashT > 0;
        if (forwardRead) {
          const shots = (E.shots || 4) + (modState.extraShots || 0);
          for (let i = 0; i < shots; i++) {
            const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * 0.15;
            fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
              CFG.PLAYER.bulletSpeed * (E.speedMul || 1.22) * spdMul, rawPower * 0.58,
              {
                pierce: (E.pierce || 2) + (modState.pierceBonus || 0),
                r: 5, color: elemColor, rule: true, element: dmgOpt.element,
                shieldLeech: dmgOpt.shieldLeech, originX: p.x, originY: p.y,
              });
          }
        } else {
          const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
          Ent.ring(game, p.x, p.y, { r0:R, r1:20, life:0.44, color: elemColor, width:2.5 });
          let cleared = 0;
          if (game.ebullets && game.ebullets.length) {
            for (const b of game.ebullets) {
              if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < R * R && cleared < 8) { b.life = 0; cleared++; }
            }
          }
          for (const e of game.enemies) {
            if (e.dead) continue;
            const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
            if (d < R) {
              e.x += (dx / d) * Math.min(d * 0.35, 32);
              e.y += (dy / d) * Math.min(d * 0.35, 32);
              e.slow = Math.max(e.slow || 0, 2.2);
              Ent.damageEnemy(game, e, rawPower * 0.85, dmgOpt);
            }
          }
          Ent.grantShield(game, E.shieldGain || 6);
        }
        break;
      }
      case 'verse_lianhuan_duxing': {
        let cur = target, from = { x:p.x, y:p.y };
        const hit = new Set();
        const jumps = (E.jumps || 4) + (modState.extraShots ? 1 : 0);
        for (let i = 0; i < jumps && cur; i++) {
          hit.add(cur);
          game.chains.push({ x1:from.x, y1:from.y, x2:cur.x, y2:cur.y, life:0.28, max:0.28, color: elemColor });
          Ent.damageEnemy(game, cur, rawPower * Math.max(0.55, 1 - i * (E.falloff || 0.10)), dmgOpt);
          from = { x:cur.x, y:cur.y };
          let nxt = null, bd = ((E.jumpRange || 285) * radMul) ** 2;
          for (const e of game.enemies) {
            if (e.dead || hit.has(e)) continue;
            const d2 = (e.x - from.x) ** 2 + (e.y - from.y) ** 2;
            if (d2 < bd) { bd = d2; nxt = e; }
          }
          cur = nxt;
        }
        break;
      }
      case 'verse_jiushi_xinzhu': {
        const shots = (E.shots || 3) + (modState.extraShots || 0);
        for (let i = 0; i < shots; i++) {
          const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * 0.17;
          fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
            CFG.PLAYER.bulletSpeed * (E.speedMul || 1.32) * spdMul, rawPower * (E.per || 0.65),
            {
              pierce: (E.pierce || 3) + (modState.pierceBonus || 0),
              r: 5.5, color: elemColor, rule: true, element: dmgOpt.element,
              shieldLeech: dmgOpt.shieldLeech, originX: p.x, originY: p.y,
            });
        }
        break;
      }
      case 'verse_laoyin_yin': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        const head = (f && f.cache && f.cache.formInfo && f.cache.formInfo.shipHead) || '舟';
        Ent.ring(game, p.x, p.y, { r0:10, r1:R, life:0.42, color: elemColor, width:2.5 });
        if (!FW.reduced && (segIdx || 1) === 1) {
          Ent.floatText(game, p.x, p.y - 28, head + '·印', elemColor);
        }
        for (const e of game.enemies) {
          if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
            Ent.damageEnemy(game, e, rawPower * 0.94, dmgOpt);
          }
        }
        if (game.zones && game.zones.length < 28) {
          const zLife = 2.6 * zoneLifeMul;
          game.zones.push({ x:p.x, y:p.y, r:Math.min(68, R * 0.45), life:zLife, max:zLife, tick:0, dmg:rawPower * 0.30, element:dmgOpt.element || 'ember', color:elemColor });
        }
        break;
      }
      case 'verse_zhishui_ming': {
        const R = Math.min(E.rCap * radMul, (E.rBase + rawPower * E.rPer) * radMul);
        Ent.grantShield(game, (E.shieldGain || 9) + rawPower * 0.22);
        p.hp = Math.min(p.hpMax, p.hp + (E.healGain || 4));
        p.dashCd = Math.max(0, p.dashCd - 0.25);
        game.elemHeat = Math.min(100, (game.elemHeat || 0) + 4);
        for (const fr of game.frames) {
          if (fr !== f && fr.cache && fr.cache.ready && fr.cache.cond.kind === 'clock') {
            fr.clock += 0.18;
          }
        }
        for (const e of game.enemies) {
          if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
            e.slow = Math.max(e.slow || 0, 2.4);
            Ent.damageEnemy(game, e, rawPower * 0.62, dmgOpt);
          }
        }
        break;
      }
      case 'verse_ad_astra_lente': {
        const shots = (E.shots || 3) + (modState.extraShots || 0);
        for (let i = 0; i < shots; i++) {
          const a = Math.atan2(ay, ax) + (i - (shots - 1) / 2) * 0.11;
          fireBullet(p.x, p.y, Math.cos(a), Math.sin(a),
            CFG.PLAYER.bulletSpeed * (E.speedMul || 1.36) * spdMul, rawPower * (E.per || 0.72),
            {
              pierce: (E.pierce || 4) + (modState.pierceBonus || 0),
              r: 5.8, color: elemColor, rule: true, element: dmgOpt.element,
              forceCrit: i === shots - 1, armorBreak: true,
              shieldLeech: dmgOpt.shieldLeech, originX: p.x, originY: p.y,
            });
        }
        break;
      }
      case 'verse_outarm_log': {
        let best = target;
        let bestScore = -1;
        for (const e of game.enemies) {
          if (e.dead) continue;
          const sc = (e.boss ? 10000 : 0) + e.hpMax - Math.hypot(e.x - p.x, e.y - p.y) * 0.2;
          if (sc > bestScore) { bestScore = sc; best = e; }
        }
        if (best) {
          game.chains.push({ x1:p.x, y1:p.y, x2:best.x, y2:best.y, life:0.28, max:0.28, color: elemColor });
          Ent.ring(game, best.x, best.y, { r0:6, r1:46 * radMul, life:0.28, color: elemColor, width:2 });
          Ent.damageEnemy(game, best, rawPower * 1.22, { ...dmgOpt, armorBreak: true });
        }
        break;
      }
      default: break;
    }
    void f;
  }

  /**
   * 单框双元素自反应：data.js 的 attrSummary 早已宣称「每次连续命中将直接激荡反应」，
   * 此前只有段间元素轮换、没有把第二种元素补到同一目标上，导致 10 种反应、5 类余波、
   * 惰性与湮灭在对局里几乎不触发。此处只补落地，不新增任何设定或文案。
   */
  function applySelfReaction(game, f, P, elems, pol) {
    if (!elems || elems.length < 2) return;
    const Ent = FW.Ent;
    const p = game.player;
    const t = Ent.nearestEnemy(game, p.x, p.y);
    if (!t || t.dead || (t.reactCd || 0) > 0) return;
    const other = t.elem && t.elem !== elems[0] ? elems[0] : elems[1];
    if (!other || (t.elem && t.elem === other)) return;
    Ent.applyElement(game, t, other, Math.max(8, P * 0.30), {
      color: CFG.element(other)?.color, polarity: pol,
      inertBreaker: !!(f.cache && f.cache.modifiers && f.cache.modifiers.inertBreaker),
    });
  }

  function exec(game, f, segIdx, totalSegs) {
    const Ent = FW.Ent;
    const c = f.cache, p = game.player;
    const M = c.modifiers || {};
    const phase = resolvePhase(game);
    let P = c.power * (1 + ((p && p.pct && p.pct.rulePower) || 0)) * (phase ? phase.powerMul : 1) * (M.phaseBoost ? 1.10 : 1);

    Audio.play('seg');
    const elemColor = c.primaryElement ? c.primaryElement.color : (c.qe >= 1.9 ? (CV().bulletRule || '#F0B47A') : (CV().ring || '#8FD3E8'));
    if (c.readMode !== 'silent') {
      Ent.ring(game, p.x, p.y, { r0:4, r1:26 + segIdx * 2, life:0.22, color: elemColor, width:1.5, soft:true });
      Ent.fx(game, p.x, p.y, { vx:(Math.random()-0.5)*120, vy:(Math.random()-0.5)*120,
        life:0.3, r:2.4, color: elemColor });
    } else {
      Ent.ring(game, p.x, p.y, { r0:6, r1:36, life:0.25, color: elemColor, width:1, soft:true });
    }

    if (M.healOnSeg && M.healOnSeg > 0) {
      p.hp = Math.min(p.hpMax, p.hp + M.healOnSeg);
    }
    if (M.rampPerSeg && segIdx > 1) {
      P *= 1 + (segIdx - 1) * M.rampPerSeg;
    }
    if (M.lowHpBoost && p.hp / Math.max(1, p.hpMax) <= 0.55) {
      P *= 1 + M.lowHpBoost;
    }
    const isLast = segIdx >= (totalSegs || c.segments);
    const modLocal = { ...M };
    const motifId = game.sectorMotif;
    const curFormId = (c.formDef && c.formDef.id) || (c.effect && c.effect.form) || null;
    if (motifId) {
      if (motifId === 'anti_meter') {
        if ((segIdx || 1) === 1) {
          if (curFormId && game.lastVerseForm) {
            f._antiMeterFactor = game.lastVerseForm === curFormId ? 0.82 : 1.22;
          } else {
            f._antiMeterFactor = 1;
          }
        }
        P *= f._antiMeterFactor || 1;
      } else if (motifId === 'fragmented_verse') {
        const fragParts = (c.mods ? c.mods.length : 0) + (c.branch ? 1 : 0) + (c.altEffect ? 1 : 0);
        const fragBonus = Math.min(0.30, fragParts * 0.06 + Math.min(0.10, (game.kills || 0) * 0.001));
        P *= 1 + fragBonus;
      } else if (motifId === 'mirror_volume') {
        if (curFormId === 'huiwen' || curFormId === 'cipai') P *= 1.30;
      } else if (motifId === 'echo_sector') {
        if (isLast && (f.fires % 2 === 0) && game.frames && game.frames.length > 1) {
          const nxtF = game.frames[(f.id + 1) % game.frames.length];
          if (nxtF && nxtF.cache && nxtF.cache.ready && nxtF.cache.cond.kind === 'clock') nxtF.clock += 0.18;
        }
      } else if (motifId === 'silent_zone') {
        const isQuietOrNonProj = c.readMode === 'silent' || c.readMode === 'log' ||
          (!c.effect.ratio && !c.effect.shots);
        P *= isQuietOrNonProj ? 1.35 : 0.88;
      } else if (motifId === 'bilingual_beacon') {
        if (c.readMode === 'mosaic' || c.readMode === 'log') {
          P *= 1.12;
          modLocal.bilingualCrit = true;
        }
      }
    }
    if ((segIdx || 1) === 1 && curFormId) {
      const switchedForm = !!(game.lastVerseForm && game.lastVerseForm !== curFormId);
      game.lastVerseForm = curFormId;
      if (FW.Meta && FW.Meta.state) {
        FW.Meta.state.formsDiscovered = FW.Meta.state.formsDiscovered || {};
        FW.Meta.state.formsDiscovered[curFormId] = true;
      }
      if (game.onVol2FormExec) game.onVol2FormExec(curFormId, c, switchedForm);
    }
    if (c.readMode === 'silent' && isLast && game.onVol2Harmony) {
      game.onVol2Harmony('gatha', curFormId);
    }
    if (isLast && M.finisherMul && M.finisherMul > 1) {
      P *= M.finisherMul;
      modLocal.pierceBonus = (modLocal.pierceBonus || 0) + 2;
      if (c.readMode !== 'silent') {
        Ent.ring(game, p.x, p.y, { r0:10, r1:65, life:0.26, color:'#FFD678', width:2 });
      }
      emit(game, 'crit', { source: 'finisher', frame: f });
    }

    const elems = c.elements && c.elements.length ? c.elements : [];
    const activeElem = elems.length ? elems[(segIdx - 1) % elems.length] : null;

    const br = c.branch;
    let runPrimary = true;
    let triggerAlt = false;
    let altScale = 0.78 + (M.altMulBonus || 0);

    if (br) {
      switch (br.id) {
        case 'if_lowhp':
          if (p.hp / Math.max(1, p.hpMax) < 0.55) P *= 1.55;
          else Ent.grantShield(game, 6);
          break;
        case 'if_crowd': {
          const nearCnt = countNearEnemies(game, CFG.NEAR_RADIUS);
          if (nearCnt >= 3) {
            modLocal.radiusBonus = (modLocal.radiusBonus || 0) + 0.45;
            triggerAlt = true;
          } else {
            P *= 1.30;
          }
          break;
        }
        case 'if_elem': {
          const t = Ent.nearestEnemy(game, p.x, p.y);
          if (t && t.elem) P *= 1.45;
          else P *= 1.05;
          break;
        }
        case 'if_alt':
          if (isLast) {
            P *= 1.9;
            modLocal.pierceBonus = (modLocal.pierceBonus || 0) + 2;
            triggerAlt = true;
          }
          break;
        case 'if_else_guard':
          if (p.shield > 0.5) {
            P *= 1.35;
          } else {
            if (c.altEffect) {
              runPrimary = false;
              triggerAlt = true;
            } else {
              Ent.grantShield(game, 14);
            }
          }
          break;
        case 'if_boss': {
          const t = Ent.nearestEnemy(game, p.x, p.y);
          if (t && (t.boss || t.hpMax >= 80)) {
            P *= 1.65;
            modLocal.pierceBonus = (modLocal.pierceBonus || 0) + 3;
          } else {
            modLocal.radiusBonus = (modLocal.radiusBonus || 0) + 0.35;
          }
          break;
        }
        case 'if_moving': {
          const spdNow = Math.hypot(p.vx || 0, p.vy || 0);
          if (spdNow > p.speed * 0.45 || p.dashT > 0) {
            P *= 1.35;
            modLocal.speedBonus = (modLocal.speedBonus || 0) + 0.40;
          } else {
            Ent.grantShield(game, 5);
            if (c.altEffect) triggerAlt = true;
          }
          break;
        }
        case 'if_chain_alt':
          if (c.altEffect) {
            P *= 0.85;
            altScale = 0.85 + (M.altMulBonus || 0);
            triggerAlt = true;
          } else {
            P *= 1.25;
          }
          break;
        case 'if_still_nurture': {
          const spdNow = Math.hypot(p.vx || 0, p.vy || 0);
          if (spdNow <= p.speed * 0.45 && p.dashT <= 0) {
            Ent.grantShield(game, 6);
            game.elemHeat = Math.min(100, (game.elemHeat || 0) + 5);
            P *= 0.90;
          } else {
            P *= 1.30;
            modLocal.rangeDamageBonus = (modLocal.rangeDamageBonus || 0) + 0.25;
          }
          break;
        }
        default: break;
      }
    } else if (isLast && c.altEffect) {
      triggerAlt = true;
    }

    if (M.altMulBonus > 0 && c.altEffect && isLast && Math.random() < 0.55) {
      triggerAlt = true;
    }

    const primaryPol = M.polMode === 'alt' ? ((segIdx % 2 === 0) ? '-' : '+') : '+';
    if (runPrimary) {
      execEffect(game, f, c.effect, P, { ...modLocal, polarity: primaryPol }, activeElem, elems, segIdx);
    }
    if (triggerAlt && c.altEffect) {
      const altElem = (c.altEffect.element) || elems[1] || activeElem;
      const altPol = primaryPol === '+' ? '-' : '+';
      execEffect(game, f, c.altEffect, P * altScale, { ...modLocal, polarity: altPol }, altElem, elems, segIdx);
    }

    // Poetic ReadMode secondary hooks (D 层二创设定)
    if (c.formInfo && c.formInfo.saoEcho && isLast) {
      const R = 110 * (1 + (modLocal.radiusBonus || 0));
      Ent.ring(game, p.x, p.y, { r0:14, r1:R, life:0.34, color: elemColor, width:2.2 });
      for (const e of game.enemies) {
        if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < R * R) {
          Ent.damageEnemy(game, e, P * 0.48, {
            color: elemColor,
            element: activeElem,
            polarity: primaryPol,
            phaseBoost: !!modLocal.phaseBoost,
            inertBreaker: !!modLocal.inertBreaker,
          });
        }
      }
    }
    if (c.readMode === 'chain' && isLast && game.frames && game.frames.length > 1) {
      const nxt = game.frames[(f.id + 1) % game.frames.length];
      if (nxt && nxt.cache && nxt.cache.ready) {
        if (nxt.cache.cond.kind === 'clock') nxt.clock += 0.35;
        else nxt.tally += 1;
      }
    }
    if (isLast && runPrimary) applySelfReaction(game, f, P, elems, primaryPol);

    if (c.readMode === 'embed' && isLast && c.formInfo && c.formInfo.borrowedVerses && c.formInfo.borrowedVerses.length) {
      const bId = c.formInfo.borrowedVerses[(f.fires || 0) % c.formInfo.borrowedVerses.length];
      const bDef = CFG.effect(bId);
      if (bDef) {
        execEffect(game, f, bDef, P * 0.52, { ...modLocal, polarity: primaryPol === '+' ? '-' : '+' }, bDef.element || activeElem, elems, segIdx);
      }
    }
    if (c.readMode === 'log' && isLast) {
      if (!game._lastLogPulse || game.time - game._lastLogPulse >= 3.5) {
        game._lastLogPulse = game.time;
        const shipLabel = (FW.Meta && FW.Meta.state && FW.Meta.state.shipName) || '孤舟';
        game.commBar = {
          text: `[LOG ${Math.floor(game.time)}s · ${shipLabel}] (${Math.round(p.x)},${Math.round(p.y)}) 敌 ${game.enemies.length}`,
          tone: 'info',
          timer: 3.4,
        };
      }
    }

    void Data;
  }

  FW.Effects = { emit, tick, fire, exec };
})();
