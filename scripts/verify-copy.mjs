#!/usr/bin/env node
/* scripts/verify-copy.mjs —— 第 22 轮文案去 AI 味静态质检闸门（零外部依赖） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function loadCfg() {
  const ctx = {
    window: {},
    localStorage: { getItem: () => null, setItem: () => {} },
    console,
    Math,
    Date,
    Number,
    String,
    Array,
    Object,
    Infinity,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'src/core/config.js'), 'utf8'), ctx, { filename: 'config.js' });
  return ctx.window.FW.CFG;
}

const CFG = loadCfg();

// 1. 古诗账黑名单：INTERLUDES / SETTLEMENT_STELES 的 verse 禁止出现机制词
const POEM_BANNED = ['框', '诸框', '护盾', '阈值', '倍率', '律锋', '充能', '血量', '适应膜', '词条'];
for (const [group, list] of Object.entries(CFG.INTERLUDES || {})) {
  for (const item of list) {
    for (const w of POEM_BANNED) {
      assert.ok(!(item.verse || '').includes(w), `INTERLUDES.${group}.${item.id} 诗句含机制黑名单词「${w}」: ${item.verse}`);
    }
  }
}
for (const [id, st] of Object.entries(CFG.SETTLEMENT_STELES || {})) {
  for (const w of POEM_BANNED) {
    assert.ok(!(st.verse || '').includes(w), `SETTLEMENT_STELES.${id} 诗句含机制黑名单词「${w}」: ${st.verse}`);
  }
}

// 2. 元信息账黑名单：局内剧情 / 线索 / 预设不得泄出开发/彩蛋元词
const META_BANNED = ['B+ 旗舰', 'Android 16', '六轨配乐', '三折游记', 'bgm_vol2'];
const configSrc = fs.readFileSync(path.join(root, 'src/core/config.js'), 'utf8');
for (const w of META_BANNED) {
  // 允许注释与对象 key（如 bgm_vol2_astrolabe:）本身，只查字符串字面量
  const hits = [];
  for (const m of configSrc.matchAll(/(['"])((?:\\.|(?!\1).)*)\1/g)) {
    const val = m[2];
    if (val.includes(w) && !(w === 'bgm_vol2' && /^bgm_vol2_/.test(val)) && !(w === 'bgm_vol2' && val.startsWith('audio/bgm_vol2_'))) {
      hits.push(val);
    }
  }
  assert.equal(hits.length, 0, `config.js 字符串含元信息泄露词「${w}」: ${hits.join(' | ')}`);
}

// 3. 广告吹嘘词黑名单：CONDS / BRANCHES / MODS / EFFECTS / QUICK_PRESETS
const AD_BANNED = ['神技', '永动机', '绝配', '极致', '完美', '终极', '零遮挡'];
const checkAttrObj = (label, arr) => {
  for (const it of arr || []) {
    const txt = [it.title, it.tag, it.desc, it.attr, it.playstyle].filter(Boolean).join(' ');
    for (const w of AD_BANNED) {
      assert.ok(!txt.includes(w), `${label}.${it.id || it.label} 含广告吹嘘词「${w}」: ${txt}`);
    }
  }
};
checkAttrObj('CONDS', CFG.CONDS);
checkAttrObj('BRANCHES', CFG.BRANCHES);
checkAttrObj('MODS', CFG.MODS);
checkAttrObj('EFFECTS', CFG.EFFECTS);
checkAttrObj('QUICK_PRESETS', CFG.QUICK_PRESETS);

// 4. 过渡承接散文与 objective 去复读检查
const gameSrc = fs.readFileSync(path.join(root, 'src/core/game.js'), 'utf8');
assert.ok(gameSrc.includes('bridgeProse:'), 'game.js 缺少 nodeTransition.bridgeProse 承接散文');
assert.ok(!gameSrc.includes("进入航段 ${node.label}：${node.objective}"), 'game.js 仍存在 pushLog 原样复读 objective');
assert.ok(gameSrc.includes("kind: 'linger'"), 'game.js 缺少 Ch2 2-2 linger cue 发布');

// 5. node_clear 默认折叠目标检查
const modalSrc = fs.readFileSync(path.join(root, 'src/components/GameModals.tsx'), 'utf8');
assert.ok(modalSrc.includes('nodeTransition.bridgeProse'), 'GameModals.tsx 未展示 bridgeProse');
assert.ok(modalSrc.includes('<details') && modalSrc.includes('航段目标'), 'GameModals.tsx 未将航段目标设为默认折叠');

// 6. 2-2 与 6-5 核心文案检查
const s2 = CFG.stageDef('stage_2');
const n22 = s2.nodes.find((n) => n.id === '2-2');
assert.ok(n22 && n22.spawnMul <= 0.3, '2-2 spawnMul 应 <= 0.3 以保障慢旅喘息节奏');
assert.ok(s2.nodes.find((n) => n.id === '2-1').comm.includes('Noli silere.'), '2-1 comm 应保留既有拉丁短语 Noli silere.');

console.log('[verify-copy] OK: 古诗黑名单=0 · 元词泄露=0 · 广告词=0 · bridgeProse/折叠目标/linger 就绪');
