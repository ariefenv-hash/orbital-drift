import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Compass,
  KeyRound,
  Lock,
  Play,
  Rocket,
  Sparkles,
  Star,
  Trophy,
  GitBranch,
} from 'lucide-react';
import {
  A14RocketEmblem,
  A15SputnikEmblem,
  A16PatchEmblem,
  A17PatchEmblem,
  AospButton,
  AospButtonGroup,
  AospCard,
  AospDialog,
  AospSlider,
  AospStretchList,
  AospTabs,
  PlanetRingIcon,
  SpacecraftIcon,
} from '../aosp';
import { CampaignFlowMap } from './CampaignFlowMap';

export type HubSection = 'quickstart' | 'campaign' | 'meta' | 'codex' | 'quests' | 'puzzle';

export interface HubModalsProps {
  snapshot: any;
  section: HubSection;
  embedded?: boolean;
  embeddedSubTab?: string;
}

/* NavShell 内嵌页由外层 <main> 统一滚动；弹窗态保留 AOSP EdgeEffect 内滚。
   内嵌时若沿用弹窗的 max-h 限高，会形成二级滚动：内容在 430px 处被截断，
   下半屏留白，右侧出现短滚动条，即「显示不全」。模块级定义避免子树重挂载。 */
const HubScrollArea: React.FC<{
  embedded: boolean;
  modalCls: string;
  embeddedCls?: string;
  children: React.ReactNode;
}> = ({ embedded, modalCls, embeddedCls = 'pr-0.5', children }) =>
  embedded ? (
    <div className={embeddedCls}>{children}</div>
  ) : (
    <AospStretchList className={modalCls}>{children}</AospStretchList>
  );

const EnemyGlyphSvg: React.FC<{ shape: string; color: string; size?: number }> = ({
  shape,
  color,
  size = 28,
}) => {
  return (
    <svg width={size} height={size} viewBox="-16 -16 32 32" aria-hidden="true">
      {shape === 'diamond' && (
        <polygon points="0,-11 10,0 0,11 -10,0" fill={color} fillOpacity={0.22} stroke={color} strokeWidth="2" />
      )}
      {shape === 'mote' && (
        <>
          <circle cx="-4" cy="-3" r="4" fill={color} fillOpacity={0.35} stroke={color} strokeWidth="1.6" />
          <circle cx="5" cy="4" r="3.2" fill={color} fillOpacity={0.35} stroke={color} strokeWidth="1.6" />
        </>
      )}
      {shape === 'hex' && (
        <polygon
          points="0,-12 10.4,-6 10.4,6 0,12 -10.4,6 -10.4,-6"
          fill={color}
          fillOpacity={0.22}
          stroke={color}
          strokeWidth="2"
        />
      )}
      {shape === 'comet' && (
        <>
          <circle cx="3" cy="-2" r="6" fill={color} fillOpacity={0.26} stroke={color} strokeWidth="2" />
          <path d="M-1,-1 L-11,9 M1,3 L-8,11" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {shape === 'tri' && (
        <polygon points="11,0 -8,-8 -4,0 -8,8" fill={color} fillOpacity={0.24} stroke={color} strokeWidth="2" />
      )}
      {shape === 'relay' && (
        <>
          <rect x="-7" y="-7" width="14" height="14" rx="2" fill={color} fillOpacity={0.2} stroke={color} strokeWidth="1.8" />
          <line x1="-12" y1="0" x2="12" y2="0" stroke={color} strokeWidth="1.6" />
          <line x1="0" y1="-12" x2="0" y2="12" stroke={color} strokeWidth="1.6" />
        </>
      )}
      {shape === 'square' && (
        <rect x="-8" y="-8" width="16" height="16" rx="3" fill={color} fillOpacity={0.22} stroke={color} strokeWidth="2" />
      )}
      {shape === 'lancer' && (
        <polygon points="12,0 -9,-6 -5,0 -9,6" fill={color} fillOpacity={0.3} stroke={color} strokeWidth="2" />
      )}
      {shape === 'oct' && (
        <polygon
          points="-5,-11 5,-11 11,-5 11,5 5,11 -5,11 -11,5 -11,-5"
          fill={color}
          fillOpacity={0.24}
          stroke={color}
          strokeWidth="2"
        />
      )}
      {shape === 'wraith' && (
        <>
          <circle cx="0" cy="0" r="8" fill={color} fillOpacity={0.18} stroke={color} strokeWidth="1.8" strokeDasharray="3 2" />
          <circle cx="0" cy="0" r="3" fill={color} />
        </>
      )}
      {shape === 'collector' && (
        <>
          <polygon points="0,-11 11,0 0,11 -11,0" fill={color} fillOpacity={0.14} stroke={color} strokeWidth="1.6" />
          <circle cx="0" cy="0" r="4.2" fill={color} fillOpacity={0.45} stroke={color} strokeWidth="1.5" />
        </>
      )}
      {shape === 'mirror' && (
        <>
          <polygon points="-10,-7 0,-11 10,-7 10,7 0,11 -10,7" fill={color} fillOpacity={0.16} stroke={color} strokeWidth="1.7" />
          <line x1="-10" y1="0" x2="10" y2="0" stroke={color} strokeWidth="1.5" />
          <circle cx="0" cy="-4.5" r="2" fill={color} />
          <circle cx="0" cy="4.5" r="2" fill={color} />
        </>
      )}
    </svg>
  );
};

export const HubModals: React.FC<HubModalsProps> = ({ snapshot, section, embedded = false, embeddedSubTab }) => {
  const { game, started, navSubTab } = snapshot;
  const FW = (window as any).FW || {};
  const CFG = FW.CFG;
  const Meta = FW.Meta;
  const UI = FW.UI;

  const [localCodexTab, setLocalCodexTab] = useState<'lore' | 'elements' | 'grammar' | 'world' | 'puzzle'>('lore');
  const [verseFormFilter, setVerseFormFilter] = useState<string>('all');
  const [quickIdx, setQuickIdx] = useState<number>(0);

  const codexTab: 'lore' | 'elements' | 'grammar' | 'world' | 'puzzle' =
    section === 'puzzle'
      ? 'puzzle'
      : embedded
        ? ((embeddedSubTab || navSubTab?.codex || 'lore') as any)
        : localCodexTab;
  const setCodexTab = (v: 'lore' | 'elements' | 'grammar' | 'world' | 'puzzle') => {
    if (embedded && UI?.setSubTab) UI.setSubTab('codex', v);
    else setLocalCodexTab(v);
  };
  const campaignView: 'cards' | 'map' = navSubTab?.campaign === 'map' ? 'map' : 'cards';
  const metaView: 'talents' | 'quests' =
    section === 'quests'
      ? 'quests'
      : ((embeddedSubTab || navSubTab?.meta || 'talents') as any);

  // Puzzle 1: Verse Assembly
  const [p1Cond, setP1Cond] = useState<string>('boss');
  const [p1Verse, setP1Verse] = useState<string>('verse_frost');
  const [p1Idiom, setP1Idiom] = useState<string>('idiom_flow');
  const [p1Msg, setP1Msg] = useState<string>('');

  // Puzzle 2: Element Synthesizer
  const [p2Sel, setP2Sel] = useState<string[]>(['frost']);
  const [p2Msg, setP2Msg] = useState<string>('');

  // Puzzle 3: Logic Branch Truth Table
  const [p3Branch, setP3Branch] = useState<string>('if_lowhp');
  const [p3Msg, setP3Msg] = useState<string>('');

  // Puzzle 4: A17 HCT Hue Lock
  const [p4Hue, setP4Hue] = useState<number>(45);
  const [p4Msg, setP4Msg] = useState<string>('');

  const p2Preview = useMemo(() => {
    if (CFG && p2Sel.length === 2) {
      return CFG.reactionBetween(p2Sel[0], p2Sel[1]);
    }
    return null;
  }, [p2Sel, CFG]);

  if (!CFG || !Meta || !UI) return null;

  const metaState = snapshot.meta || Meta.state;
  const solvedMap: Record<string, boolean> = metaState?.puzzlesSolved || {};
  const clearedMap: Record<string, any> = metaState?.stagesCleared || {};
  const hasSecretLore =
    Object.keys(solvedMap).length > 0 || Object.keys(clearedMap).length > 0;

  const toggleP2Elem = (id: string) => {
    setP2Msg('');
    setP2Sel((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const checkPuzzle1 = () => {
    // Target: against armored ranged turrets & long-line clusters -> boss/hit + verse_astral (长风破万里) + idiom_willow (百步穿杨)
    if (p1Verse === 'verse_astral' && p1Idiom === 'idiom_willow') {
      UI.solvePuzzle('p1_verse', 16);
      setP1Msg('密钥校准通过！「长风破万里 + 百步穿杨」可穿透 +6 目标直击后排哨艇。');
    } else {
      setP1Msg('共鸣尚差一步：提示——寻找直线穿透达 4 层的太曜五言诗，配合「穿透+2 / 远程增伤」成语。');
    }
  };

  const checkPuzzle2 = () => {
    if (p2Sel.length === 2 && p2Preview?.id === 'superconduct') {
      UI.solvePuzzle('p2_elements', 16);
      setP2Msg('合成成功！「寒霜 × 紫电 = 超导碎甲」，受击目标 4 秒内易伤 +30%。');
    } else {
      setP2Msg('反应矩阵未对齐：目标是需要「大幅削弱护甲并附带受击增伤 +30%」的反应组合。');
    }
  };

  const checkPuzzle3 = () => {
    // Scenario: HP=38%, Shield=0, Enemies Nearby=4. We want automatic survival fallback if unshielded AND attack boost if shielded later.
    if (p3Branch === 'if_else_guard') {
      UI.solvePuzzle('p3_branch', 16);
      setP3Msg('真值表闭合！「若满盾强攻否则护主」可在无盾危急时优先回护盾，有盾时放大主输出。');
    } else {
      setP3Msg('分支路径偏移：场景要求同时处理「无盾保命回盾」与「有盾强攻」的真正 IF-ELSE 分叉。');
    }
  };

  const checkPuzzle4 = () => {
    // Target angle: 180° (opposite polarity of 0° Cinnamon Bun origin), tolerance +-8°
    if (Math.abs(p4Hue - 180) <= 8) {
      UI.solvePuzzle('p4_hct', 18);
      setP4Msg('A17 星象仪锁相完成！HCT 对冲相位（180° ± 8°）已与旋涡原点共振。');
    } else {
      setP4Msg(`当前偏移 ${p4Hue}°，尚未对齐正相反极相位（提示：绕环半周）。`);
    }
  };

  const titleMap: Record<HubSection, string> = {
    quickstart: '快速上手 · 领航员简明手册',
    campaign: '闯关星章 · 航道作战图',
    meta: '长期养成 · 星徽枢核',
    codex: '星墟设定集 · 万象图鉴',
    quests: '悬赏与长契任务',
    puzzle: '先驱者秘钥解密室',
  };

  const quickPresets: any[] = CFG.QUICK_PRESETS || [];
  const activePreset = quickPresets[quickIdx] || quickPresets[0];

  const innerContent = (
    <div className="font-body-role">
      {!embedded && (
        <div className="mb-4">
          <AospTabs
            value={section}
            onChange={(v) => UI.openModal(v)}
            items={[
              { id: 'quickstart', label: '快速上手', icon: <Rocket size={14} /> },
              { id: 'campaign', label: '闯关星章', icon: <Compass size={14} /> },
              { id: 'meta', label: '长期养成', badge: `${metaState?.emblems ?? 0}`, icon: <Sparkles size={14} /> },
              { id: 'codex', label: '设定集', icon: <BookOpen size={14} /> },
              { id: 'quests', label: '任务悬赏', icon: <ClipboardCheck size={14} /> },
              {
                id: 'puzzle',
                label: '秘钥解密',
                badge: `${Object.keys(solvedMap).length}/4`,
                icon: <KeyRound size={14} />,
              },
            ]}
          />
        </div>
      )}

      {/* SECTION 0: QUICK START GUIDE & BUILD SIMULATOR */}
      {section === 'quickstart' && (
        <AospStretchList className="pr-0.5">
          <div className="flex flex-col gap-3.5">
            {/* Three-step orbital flight overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <AospCard variant="filled" className="p-3.5">
                <div className="font-mono-code text-[11px] font-semibold" style={{ color: 'var(--md-sys-color-primary)' }}>
                  STEP 01 · 双端机动与主动道具
                </div>
                <div className="text-[14px] font-semibold mt-1">飞船自动索敌，专注走位与节奏</div>
                <div className="text-[12px] mt-1.5 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  键鼠用 <b style={{ color: 'var(--md-sys-color-on-surface)' }}>WASD/方向键</b> 机动、<b style={{ color: 'var(--md-sys-color-on-surface)' }}>空格</b> 跃迁无敌；触屏用左下虚拟摇杆。数字键 <b style={{ color: 'var(--md-sys-color-on-surface)' }}>1/2/3</b> 触发战术道具，随时点右上角 <b style={{ color: 'var(--md-sys-color-on-surface)' }}>直接结算</b> 收束战局。
                </div>
              </AospCard>

              <AospCard variant="filled" className="p-3.5">
                <div className="font-mono-code text-[11px] font-semibold" style={{ color: 'var(--md-sys-color-primary)' }}>
                  STEP 02 · 多块航律自由拼句
                </div>
                <div className="text-[14px] font-semibold mt-1">像写指令一样编织诗律武器</div>
                <div className="text-[12px] mt-1.5 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  按 <b style={{ color: 'var(--md-sys-color-on-surface)' }}>E</b> 暂停世界：单条航律框由「条件 → 逻辑分支 → 多枚成语/元素 → 主/副五言诗 → 段数」构成。单框初始 8 槽且局内可扩槽，还可抽卡提升<b style={{ color: 'var(--md-sys-color-on-surface)' }}>同时运行规则框上限</b>！
                </div>
              </AospCard>

              <AospCard variant="filled" className="p-3.5">
                <div className="font-mono-code text-[11px] font-semibold" style={{ color: 'var(--md-sys-color-tertiary)' }}>
                  STEP 03 · 异色反应与百分比滚雪球
                </div>
                <div className="text-[14px] font-semibold mt-1">双元素塌缩 + 多维百分比叠乘</div>
                <div className="text-[12px] mt-1.5 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  令不同规则框分别附着「霜·烬·雷·汐·曜」，敌人身上双色交会必触发超导/爆裂等反应；遗物三选一提供大量<b style={{ color: 'var(--md-sys-color-on-surface)' }}>百分比谐振卡与超频卡</b>，几何级放大战力。
                </div>
              </AospCard>
            </div>

            {/* Interactive Preset Syntax Simulator */}
            {activePreset && (
              <AospCard variant="tonal" className="p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[14px] font-semibold">实时语法流派试算台（点选预设查看组法）</div>
                    <div className="text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                      新手可直接照此句式在「多块语法编排」内点选或拖拽复现
                    </div>
                  </div>
                  <div className="overflow-x-auto aosp-scroll">
                    <AospButtonGroup
                      size="sm"
                      value={String(quickIdx)}
                      onChange={(v) => setQuickIdx(Number(v))}
                      options={quickPresets.map((p, idx) => ({
                        value: String(idx),
                        label: p.title.split('（')[0],
                      }))}
                    />
                  </div>
                </div>

                <div
                  className="p-3 flex flex-col gap-2"
                  style={{
                    borderRadius: 'calc(14px * var(--m3e-shape-scale, 1))',
                    backgroundColor: 'var(--md-sys-color-surface-container-high)',
                    border: `1px solid color-mix(in srgb, ${activePreset.color} 45%, transparent)`,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold" style={{ color: activePreset.color }}>
                      {activePreset.title}
                    </span>
                    <span className="font-mono-code text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                      {activePreset.tag} · {activePreset.reaction}
                    </span>
                  </div>

                  {/* Visual Syntax Tokens */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[12px] sm:text-[13px]">
                    <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>当</span>
                    <span className="px-2.5 py-1 font-medium" style={{ borderRadius: '8px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                      {activePreset.cond}
                    </span>
                    <span className="px-2.5 py-1 font-medium" style={{ borderRadius: '8px', backgroundColor: 'var(--md-sys-color-surface-container-highest)', color: 'var(--md-sys-color-primary)' }}>
                      〔{activePreset.branch}〕
                    </span>
                    {(activePreset.mods || []).map((m: string, i: number) => (
                      <span key={i} className="px-2.5 py-1 font-medium" style={{ borderRadius: '8px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                        + {m}
                      </span>
                    ))}
                    <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>→</span>
                    <span className="px-2.5 py-1 font-display font-bold" style={{ borderRadius: '8px', backgroundColor: 'var(--md-sys-color-primary-container)', color: 'var(--md-sys-color-on-primary-container)' }}>
                      {activePreset.effect}
                    </span>
                    <span className="px-2 py-1 text-[11px]" style={{ borderRadius: '8px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                      副效：{activePreset.altEffect}
                    </span>
                    <span className="px-2 py-1 font-mono-code text-[11px]" style={{ borderRadius: '8px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                      {activePreset.segments}
                    </span>
                  </div>

                  <div className="text-[12px] leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                    战术机理：{activePreset.playstyle}
                  </div>
                </div>
              </AospCard>
            )}

            {/* Five Element Reactions Quick Matrix */}
            <AospCard variant="filled" className="p-3.5">
              <div className="text-[13px] font-semibold mb-2">五行相克共鸣速查（任意双色交会必触发）</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                {CFG.REACTIONS.map((rx: any) => (
                  <div
                    key={rx.id}
                    className="p-2.5"
                    style={{
                      borderRadius: '10px',
                      backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                    }}
                  >
                    <div className="flex items-center justify-between text-[12px] font-semibold">
                      <span style={{ color: rx.color }}>{rx.name}</span>
                      <span className="font-mono-code text-[10px]">×{rx.mult}</span>
                    </div>
                    <div className="font-mono-code text-[10px] mt-0.5" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                      {CFG.element(rx.pair[0])?.name} + {CFG.element(rx.pair[1])?.name}
                    </div>
                  </div>
                ))}
              </div>
            </AospCard>

            {/* Quick Launch CTAs */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {started ? (
                <AospButton variant="filled" size="md" onClick={() => UI.openAssemble('assemble')}>
                  进入多块语法编排
                </AospButton>
              ) : (
                <>
                  <AospButton variant="tonal" size="md" icon={<Compass size={15} />} onClick={() => UI.openModal('campaign')}>
                    选择闯关星章 ({snapshot.clearedVol1 ?? 0}/6)
                  </AospButton>
                  <AospButton
                    variant="filled"
                    size="md"
                    icon={snapshot.endlessUnlocked ? <Play size={15} /> : <Lock size={14} />}
                    onClick={() => {
                      if (snapshot.endlessUnlocked) UI.start({ mode: 'endless' });
                      else {
                        UI.toast(`【封环界壁未破 · 无尽漂流暂锁】（进度：${snapshot.clearedVol1 ?? 0} / 6 章）`);
                        UI.openModal('campaign');
                      }
                    }}
                  >
                    {snapshot.endlessUnlocked ? '立即开启无尽漂流' : '先通六章开启无尽'}
                  </AospButton>
                </>
              )}
            </div>
          </div>
        </AospStretchList>
      )}

      {/* SECTION 1: CAMPAIGN STAGES (VOLUME STRUCTURE) */}
      {section === 'campaign' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
            <AospTabs
              value={campaignView}
              onChange={(v) => UI.setSubTab?.('campaign', v)}
              items={[
                { id: 'cards', label: '星章卡片', icon: <Compass size={14} /> },
                { id: 'map', label: '星路拓扑图', icon: <GitBranch size={14} /> },
              ]}
            />
            <span className="font-insignia font-semibold tabular-nums" style={{ color: snapshot.endlessUnlocked ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-tertiary)' }}>
              {snapshot.endlessUnlocked
                ? '无尽漂流已解锁 ✓'
                : `无尽门禁：${snapshot.clearedVol1 ?? 0} / 6 章`}
            </span>
          </div>

          {campaignView === 'map' ? (
            <CampaignFlowMap snapshot={snapshot} />
          ) : (
          <HubScrollArea embedded={!!embedded} modalCls="max-h-[460px] pr-0.5">
            <div className="flex flex-col gap-4">
              {(CFG.VOLUMES || []).map((vol: any) => {
                if (vol.comingSoon) {
                  const motifs: any[] = CFG.VOL2_MOTIFS || [];
                  return (
                    <div key={vol.id} className="flex flex-col gap-2.5">
                      <AospCard
                        variant="outlined"
                        className="p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-mono-code text-[11px]" style={{ color: 'var(--md-sys-color-tertiary)' }}>
                            {vol.code} · 动态悬臂机制母题先导（D 层二创设定 · 无静态 Ch 07+ 表）
                          </div>
                          <div className="text-[15px] font-semibold mt-0.5">{vol.title}</div>
                          <div className="text-[12px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            {vol.latin} — {vol.desc}
                          </div>
                        </div>
                        <span className="font-mono-code text-[11px] px-2.5 py-1" style={{ borderRadius: '8px', backgroundColor: 'var(--md-sys-color-surface-container-highest)', color: 'var(--md-sys-color-on-surface-variant)' }}>
                          {motifs.length} 项动态母题
                        </span>
                      </AospCard>

                      {motifs.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {motifs.map((m: any) => (
                            <AospCard
                              key={m.id}
                              variant="filled"
                              className="p-3.5 flex flex-col justify-between gap-2.5"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[14px] font-semibold" style={{ color: m.color }}>
                                    {m.name}
                                  </span>
                                  <span
                                    className="px-2 py-0.5 text-[10px] font-mono-code whitespace-nowrap"
                                    style={{
                                      borderRadius: '6px',
                                      backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                                      color: 'var(--md-sys-color-on-surface-variant)',
                                    }}
                                  >
                                    {m.tag}
                                  </span>
                                </div>
                                <div className="font-mono-code text-[10px] mt-0.5" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                                  {m.latin}
                                </div>
                                <div className="text-[11px] mt-1.5 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                                  {m.desc}
                                </div>
                              </div>
                              {snapshot.endlessUnlocked ? (
                                <AospButton
                                  variant="tonal"
                                  size="xs"
                                  icon={<Play size={12} />}
                                  onClick={() => UI.start({ mode: 'endless', sectorMotif: m.id })}
                                >
                                  以此母题出航无尽
                                </AospButton>
                              ) : (
                                <div className="text-[10px] font-mono-code" style={{ color: 'var(--md-sys-color-outline)' }}>
                                  通六章破环后可直接携此母题出航
                                </div>
                              )}
                            </AospCard>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }

                const volStages = (vol.stageIds || []).map((sid: string) => CFG.stageDef(sid)).filter(Boolean);
                return (
                  <div key={vol.id} className="flex flex-col gap-2.5">
                    <AospCard variant="tonal" className="p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono-code text-[11px] mr-2" style={{ color: 'var(--md-sys-color-primary)' }}>
                            {vol.code}
                          </span>
                          <span className="text-[15px] font-semibold">{vol.title}</span>
                        </div>
                        <span className="font-mono-code text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                          {vol.latin}
                        </span>
                      </div>
                      <div className="text-[12px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                        {vol.desc}
                      </div>
                    </AospCard>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {volStages.map((st: any) => {
                        const cleared = clearedMap[st.id];
                        const prevStage = CFG.STAGES.find((x: any) => x.order === st.order - 1);
                        const unlocked =
                          st.order === 1 ||
                          (st.id === 'stage_7' && Boolean(snapshot.endlessUnlocked || clearedMap['stage_6'])) ||
                          (prevStage && Boolean(clearedMap[prevStage.id]));
                        const biome = CFG.BIOMES[st.biomeIndex] || CFG.BIOMES[0];
                        const clue = metaState?.pioneerClues?.[st.id];
                        const nodeCount = (st.nodes || []).length;
                        const preFrameCount = (st.prebuild?.frames || []).length;
                        const motifTag = st.sectorMotif && CFG.vol2Motif ? CFG.vol2Motif(st.sectorMotif) : null;

                        return (
                          <AospCard
                            key={st.id}
                            variant={cleared ? 'tonal' : 'filled'}
                            className="p-4 flex flex-col justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono-code text-[11px]" style={{ color: 'var(--md-sys-color-primary)' }}>
                                  STAGE {String(st.order).padStart(2, '0')} · {biome.name} · {nodeCount} {st.vol === 2 ? '折' : '航段'}
                                  {motifTag ? ` · ${motifTag.name}` : ''}
                                </span>
                                <span className="inline-flex items-center gap-0.5">
                                  {[1, 2, 3].map((idx) => (
                                    <Star
                                      key={idx}
                                      size={13}
                                      fill={cleared && cleared.stars >= idx ? 'var(--md-sys-color-tertiary)' : 'transparent'}
                                      style={{
                                        color:
                                          cleared && cleared.stars >= idx
                                            ? 'var(--md-sys-color-tertiary)'
                                            : 'var(--md-sys-color-outline)',
                                      }}
                                    />
                                  ))}
                                </span>
                              </div>

                              <div className="text-[16px] font-semibold mt-1">{st.title}</div>
                              <div className="text-[12px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                                {st.subtitle}
                              </div>

                              <div
                                className="mt-2.5 pt-2 text-[11px] flex flex-col gap-1"
                                style={{
                                  borderTop:
                                    '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 35%, transparent)',
                                }}
                              >
                                <div className="font-display text-[13px]" style={{ color: 'var(--md-sys-color-primary)' }}>
                                  「{st.verse}」
                                </div>
                                <div style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                                  预配底座：{preFrameCount} 条航律框 · {st.anomaly}
                                </div>
                                {clue && (
                                  <div className="mt-1 px-2 py-1 text-[11px]" style={{ borderRadius: '8px', backgroundColor: 'var(--md-sys-color-surface-container-highest)', color: 'var(--md-sys-color-on-surface)' }}>
                                    已破译信标：{clue.verse}
                                  </div>
                                )}
                                <div className="font-mono-code tabular-nums" style={{ color: 'var(--md-sys-color-tertiary)' }}>
                                  首通奖励 +{st.rewardEmblems} 星徽
                                  {cleared ? ` · 最佳 ${cleared.bestScore} 分` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1">
                              {unlocked ? (
                                <AospButton
                                  variant={cleared ? 'tonal' : 'filled'}
                                  size="sm"
                                  icon={<Play size={14} />}
                                  className="w-full"
                                  onClick={() => UI.start({ mode: 'campaign', stageId: st.id })}
                                >
                                  {cleared ? '再次挑战星章' : '出航挑战此章'}
                                </AospButton>
                              ) : (
                                <div
                                  className="w-full py-2 px-3 text-center text-[12px] inline-flex items-center justify-center gap-1.5"
                                  style={{
                                    borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
                                    backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                                    color: 'var(--md-sys-color-on-surface-variant)',
                                  }}
                                >
                                  <Lock size={13} />
                                  需先通关前一星章解锁
                                </div>
                              )}
                            </div>
                          </AospCard>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </HubScrollArea>
          )}
        </div>
      )}

      {/* SECTION 2: META-PROGRESSION TALENTS (AND NESTED QUESTS WHEN EMBEDDED) */}
      {(section === 'meta' && metaView === 'talents') && (
        <div className="flex flex-col gap-3">
          <AospCard variant="tonal" className="p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Trophy size={18} style={{ color: 'var(--md-sys-color-tertiary)' }} />
              <div>
                <div className="text-[14px] font-semibold">
                  枢核星徽储备：
                  <span className="font-mono-code ml-1" style={{ color: 'var(--md-sys-color-tertiary)' }}>
                    {metaState?.emblems ?? 0}
                  </span>
                </div>
                <div className="text-[11px] font-mono-code" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  累计击坠 {metaState?.totalKills ?? 0} · 元素反应 {metaState?.totalReactions ?? 0} · 击败星核{' '}
                  {metaState?.totalBosses ?? 0} · 最高分 {metaState?.bestScore ?? 0}
                </div>
              </div>
            </div>
            <div className="text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
              所有强化永久生效于无尽与闯关模式
            </div>
          </AospCard>

          <HubScrollArea embedded={!!embedded} modalCls="max-h-[420px] pr-0.5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {Meta.TALENTS.map((t: any) => {
                const lv = metaState?.talents?.[t.id] || 0;
                const maxed = lv >= t.max;
                const cost = maxed ? 0 : t.costs[lv];
                const canBuy = !maxed && (metaState?.emblems ?? 0) >= cost;

                return (
                  <AospCard key={t.id} variant="filled" className="p-3.5 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-semibold">{t.name}</span>
                        <span className="font-mono-code text-[12px]" style={{ color: 'var(--md-sys-color-primary)' }}>
                          Lv.{lv} / {t.max}
                        </span>
                      </div>
                      <div className="text-[12px] mt-1 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                        {t.desc}
                      </div>
                      <div className="text-[11px] mt-2 font-mono-code" style={{ color: 'var(--md-sys-color-tertiary)' }}>
                        {t.effectText(lv)}
                      </div>
                    </div>

                    <AospButton
                      variant={maxed ? 'outlined' : canBuy ? 'filled' : 'tonal'}
                      size="sm"
                      disabled={maxed || !canBuy}
                      onClick={() => UI.upgradeTalent(t.id)}
                      className="w-full"
                    >
                      {maxed ? '已臻圆满' : `消耗 ${cost} 星徽强化`}
                    </AospButton>
                  </AospCard>
                );
              })}
            </div>
          </HubScrollArea>
        </div>
      )}

      {/* SECTION 3: CODEX & WORLDBUILDING */}
      {(section === 'codex' || section === 'puzzle') && codexTab !== 'puzzle' && (
        <div className="flex flex-col gap-3 fv-scope-codex">
          {!embedded && (
            <div className="overflow-x-auto aosp-scroll">
              <AospButtonGroup
                size="sm"
                value={codexTab}
                onChange={(v) => setCodexTab(v as any)}
                options={[
                  { value: 'lore', label: '星墟编年' },
                  { value: 'elements', label: '五行元素与反应' },
                  { value: 'grammar', label: '分支·成语·五言诗' },
                  { value: 'world', label: `星域风貌与群族图鉴 (${CFG.ENEMIES.length})` },
                  { value: 'puzzle', label: '秘钥解密' },
                ]}
              />
            </div>
          )}

          <HubScrollArea embedded={!!embedded} modalCls="max-h-[430px] pr-0.5">
            {codexTab === 'lore' && (
              <div className="flex flex-col gap-3">
                <AospCard variant="tonal" className="p-3.5">
                  <div className="text-[13px] font-semibold mb-2">历代宇宙彩蛋航迹徽章（Android 14 → 17 实装矢量）</div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[11px]">
                    <div className="p-2 flex flex-col items-center gap-1" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                      <A14RocketEmblem size={44} />
                      <span className="font-semibold">A14 三角任务徽</span>
                      <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>太空首航</span>
                    </div>
                    <div className="p-2 flex flex-col items-center gap-1" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                      <A15SputnikEmblem size={44} />
                      <span className="font-semibold">A15 Sputnik</span>
                      <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>双极信标</span>
                    </div>
                    <div className="p-2 flex flex-col items-center gap-1" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                      <A16PatchEmblem size={44} />
                      <span className="font-semibold">A16 彗弧日蚀</span>
                      <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>自动巡航</span>
                    </div>
                    <div className="p-2 flex flex-col items-center gap-1" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                      <A17PatchEmblem size={44} animate={false} />
                      <span className="font-semibold">A17 旋涡星核</span>
                      <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>结晶罗盘</span>
                    </div>
                    <div className="p-2 flex flex-col items-center gap-1 col-span-2 sm:col-span-1" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-highest)', color: 'var(--md-sys-color-primary)' }}>
                      <SpacecraftIcon size={44} />
                      <span className="font-semibold" style={{ color: 'var(--md-sys-color-on-surface)' }}>主驾飞船</span>
                      <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>胶囊推进艇</span>
                    </div>
                  </div>
                </AospCard>
                {Meta.LORE_CHRONICLES.map((ch: any, idx: number) => {
                  const locked = (idx === 3 && !hasSecretLore) || (idx === 4 && (snapshot.clearedVol1 ?? 0) < 6 && !snapshot.endlessUnlocked);
                  return (
                    <AospCard key={ch.id} variant={idx === 0 ? 'tonal' : 'filled'} className="p-4"
                      data-cine-anim="true" data-cine-lore={ch.id} data-cine-locked={locked ? 'true' : 'false'}
                      style={{ ['--cine-lore' as any]: String(idx) }}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[15px] font-semibold">{ch.title}</div>
                        <span className="font-mono-code text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                          {ch.unlockBy}
                        </span>
                      </div>
                      <div
                        className="text-[13px] mt-2 leading-relaxed"
                        style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                      >
                        {locked
                          ? idx === 4
                            ? '【星门档案加密中】通关第一星卷全六章撞破静默封环后自动解封。'
                            : '【档案加密中】在「秘钥解密」任意破解 1 座先驱机关，或通关第 1 星章后自动译出。'
                          : ch.body}
                      </div>
                    </AospCard>
                  );
                })}
                {(() => {
                  const archive: any[] = Meta.getBrokenSlipArchive ? Meta.getBrokenSlipArchive() : [];
                  const collectedCount = archive.filter((a) => a.collected).length;
                  const discoveredForms = Object.keys(metaState?.formsDiscovered || {}).length;
                  const totalForms = Object.keys(CFG.VERSE_FORMS || {}).length;
                  const noteCounts: Record<string, number> = {};
                  for (const a of archive) {
                    if (a.clueNote) noteCounts[a.clueNote] = (noteCounts[a.clueNote] || 0) + 1;
                  }
                  const sharedEntry = Object.entries(noteCounts).sort((a, b) => b[1] - a[1])[0];
                  const sharedClueNote = sharedEntry && sharedEntry[1] >= 2 ? sharedEntry[0] : '';
                  return archive.length > 0 ? (
                    <AospCard variant="filled" className="p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div>
                          <div className="text-[14px] font-semibold">
                            断简索引档案 · 现役称号「{snapshot.dynamicTitle || Meta.computeDynamicTitle?.() || '初航见习官'}」
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            随第一星卷破关收束先驱残句，依据常用元素与诗律体式自动演算第二船号（D 层二创设定）
                          </div>
                          {sharedClueNote && (
                            <div className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                              {sharedClueNote}
                            </div>
                          )}
                        </div>
                        <div className="font-mono-code text-[11px] tabular-nums" style={{ color: 'var(--md-sys-color-primary)' }}>
                          断简 {collectedCount}/{archive.length} · 体式已演 {discoveredForms}/{totalForms}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {archive.map((entry) => (
                          <div
                            key={entry.stageId}
                            className="p-2.5"
                            style={{
                              borderRadius: '10px',
                              backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                              border: entry.collected
                                ? '1px solid color-mix(in srgb, var(--md-sys-color-primary) 45%, transparent)'
                                : '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 40%, transparent)',
                            }}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-mono-code">
                              <span className="min-w-0 break-words" style={{ color: entry.collected ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-on-surface-variant)' }}>
                                {entry.clueFreq} · {entry.chapterTitle}
                              </span>
                              <span
                                className="px-1.5 py-0.5 text-[10px] shrink-0 whitespace-nowrap"
                                style={{
                                  borderRadius: '6px',
                                  backgroundColor: 'var(--md-sys-color-surface-container)',
                                  color: 'var(--md-sys-color-tertiary)',
                                }}
                              >
                                {entry.formLabel}
                              </span>
                            </div>
                            <div
                              className="font-display text-[13px] font-semibold mt-1"
                              style={{ color: entry.collected ? 'var(--md-sys-color-on-surface)' : 'var(--md-sys-color-on-surface-variant)' }}
                            >
                              {entry.displayVerse}
                            </div>
                            {entry.clueNote && entry.clueNote !== sharedClueNote && (
                              <div className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                                {entry.clueNote}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </AospCard>
                  ) : null;
                })()}
              </div>
            )}

            {codexTab === 'elements' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {Object.values(CFG.ELEMENTS).map((el: any) => (
                    <AospCard key={el.id} variant="filled" className="p-3.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[18px] font-bold" style={{ color: el.color }}>
                          {el.glyph}
                        </span>
                        <span className="text-[14px] font-semibold" style={{ color: el.color }}>
                          {el.label}（{el.name}）
                        </span>
                      </div>
                      {el.motto && (
                        <div className="font-display text-[12px] mt-1" style={{ color: el.color }}>
                          「{el.motto}」
                        </div>
                      )}
                      <div className="text-[12px] mt-1 leading-relaxed">{el.summary}</div>
                      <div className="text-[11px] mt-1.5" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                        协同建议：{el.synergy}
                      </div>
                    </AospCard>
                  ))}
                </div>

                <AospCard variant="tonal" className="p-3.5">
                  <div className="text-[14px] font-semibold mb-2">十组跨元素共鸣反应（五行全配对覆盖 · 异色相遇必爆发）</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {CFG.REACTIONS.map((rx: any) => (
                      <div
                        key={rx.id}
                        className="p-2.5"
                        style={{
                          borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
                          backgroundColor: 'var(--md-sys-color-surface-container-high)',
                        }}
                      >
                        <div className="flex items-center justify-between text-[13px] font-semibold">
                          <span style={{ color: rx.color }}>{rx.name}</span>
                          <span className="font-mono-code text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            {CFG.element(rx.pair[0])?.name} + {CFG.element(rx.pair[1])?.name} · ×{rx.mult}
                          </span>
                        </div>
                        <div className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                          {rx.desc}
                        </div>
                      </div>
                    ))}
                  </div>
                </AospCard>

                {CFG.ELEM_PHASES && (
                  <AospCard variant="filled" className="p-3.5 flex flex-col gap-3">
                    <div>
                      <div className="text-[14px] font-semibold">
                        五行纵深相态、同素湮灭与惰性阀（D 层二创设定 · 严守五系十反应不破矩阵）
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                        不增设第 6 系或第 11 反应，仅沿热力学相态、同素正负极与残余微域纵向深化
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {Object.values(CFG.ELEM_PHASES).map((ph: any) => (
                        <div
                          key={ph.id}
                          className="p-2.5"
                          style={{
                            borderRadius: '10px',
                            backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                            border: `1px solid color-mix(in srgb, ${ph.color} 45%, transparent)`,
                          }}
                        >
                          <div className="flex items-center justify-between text-[12px] font-semibold">
                            <span style={{ color: ph.color }}>
                              {ph.name} · {ph.label}
                            </span>
                            <span className="font-mono-code text-[10px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                              效力 ×{ph.powerMul}
                            </span>
                          </div>
                          <div className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            {ph.desc}
                          </div>
                        </div>
                      ))}
                    </div>

                    {CFG.ELEM_POLARITIES && CFG.INERT_SPEC && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div
                          className="p-2.5"
                          style={{
                            borderRadius: '10px',
                            backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                          }}
                        >
                          <div className="flex items-center justify-between text-[12px] font-semibold">
                            <span style={{ color: CFG.ELEM_POLARITIES.annihilationColor }}>
                              同素正负极：{CFG.ELEM_POLARITIES.pos} / {CFG.ELEM_POLARITIES.neg} → {CFG.ELEM_POLARITIES.annihilationName}
                            </span>
                            <span className="font-mono-code text-[10px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                              ×{CFG.ELEM_POLARITIES.annihilationMult} · +{CFG.ELEM_POLARITIES.annihilationRefund}s
                            </span>
                          </div>
                          <div className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            {CFG.ELEM_POLARITIES.desc}
                          </div>
                        </div>
                        <div
                          className="p-2.5"
                          style={{
                            borderRadius: '10px',
                            backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                          }}
                        >
                          <div className="flex items-center justify-between text-[12px] font-semibold">
                            <span style={{ color: 'var(--md-sys-color-tertiary)' }}>
                              惰性断链安全阀 & 破惰引爆
                            </span>
                            <span className="font-mono-code text-[10px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                              {CFG.INERT_SPEC.inertDuration}s / +{Math.round((CFG.INERT_SPEC.shatterRatio || 0.4) * 100)}%
                            </span>
                          </div>
                          <div className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            {CFG.INERT_SPEC.desc}
                          </div>
                        </div>
                      </div>
                    )}

                    {CFG.RESIDUE_SPECS && (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {Object.values(CFG.RESIDUE_SPECS).map((rs: any) => (
                          <div
                            key={rs.id}
                            className="p-2"
                            style={{
                              borderRadius: '8px',
                              backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                            }}
                          >
                            <div className="text-[11px] font-semibold" style={{ color: rs.color }}>
                              {rs.name} ({rs.life}s)
                            </div>
                            <div className="text-[10px] mt-0.5 leading-snug" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                              {rs.desc}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </AospCard>
                )}
              </div>
            )}

            {codexTab === 'grammar' && (
              <div className="flex flex-col gap-3">
                <AospCard variant="tonal" className="p-3.5">
                  <div className="text-[14px] font-semibold mb-2">
                    逻辑分支门（IF-ELSE 动态路径 · {CFG.BRANCHES.length} 种）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {CFG.BRANCHES.map((b: any) => (
                      <div key={b.id} className="p-2.5" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-high)' }}>
                        <div className="text-[13px] font-semibold" style={{ color: 'var(--md-sys-color-primary)' }}>
                          {b.label}
                        </div>
                        <div className="text-[11px] mt-1">{b.desc}</div>
                        <div className="text-[11px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                          战术注解：{b.attr}
                        </div>
                      </div>
                    ))}
                  </div>
                </AospCard>

                <AospCard variant="filled" className="p-3.5">
                  <div className="text-[14px] font-semibold mb-2">
                    四字成语规则算子（{CFG.MODS.filter((m: any) => m.isIdiom).length} 枚 · 同框可叠放）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {CFG.MODS.filter((m: any) => m.isIdiom).map((m: any) => {
                      const el = m.element ? CFG.element(m.element) : null;
                      return (
                        <div key={m.id} className="p-2.5" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                          <div className="flex items-center justify-between">
                            <span className="text-[13px] font-semibold">{m.label}</span>
                            {el && <span className="text-[11px]" style={{ color: el.color }}>{el.label}</span>}
                          </div>
                          <div className="text-[11px] mt-1">{m.desc}</div>
                          <div className="text-[11px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            {m.attr}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </AospCard>

                <AospCard variant="filled" className="p-3.5">
                  {(() => {
                    const allVerses: any[] = CFG.EFFECTS.filter((e: any) => e.isVerse);
                    const formMap: Record<string, any> = CFG.VERSE_FORMS || {};
                    const formKeys = Object.keys(formMap);
                    const counts: Record<string, number> = {};
                    for (const v of allVerses) {
                      const k = v.form || 'wuyan';
                      counts[k] = (counts[k] || 0) + 1;
                    }
                    const shownVerses =
                      verseFormFilter === 'all'
                        ? allVerses
                        : allVerses.filter((v) => (v.form || 'wuyan') === verseFormFilter);
                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div className="text-[14px] font-semibold">
                            多体式诗律与双语铭文（{allVerses.length} 律 · {formKeys.length} 类体式 · D 层二创设定）
                          </div>
                          <span className="font-mono-code text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            显示 {shownVerses.length} / {allVerses.length}
                          </span>
                        </div>

                        {formKeys.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mb-3">
                            <button
                              type="button"
                              onClick={() => setVerseFormFilter('all')}
                              className="px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors"
                              style={{
                                borderRadius: '8px',
                                backgroundColor:
                                  verseFormFilter === 'all'
                                    ? 'var(--md-sys-color-primary)'
                                    : 'var(--md-sys-color-surface-container-highest)',
                                color:
                                  verseFormFilter === 'all'
                                    ? 'var(--m3e-on-filled, var(--md-sys-color-on-primary))'
                                    : 'var(--md-sys-color-on-surface)',
                                border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent)',
                              }}
                            >
                              全部 ({allVerses.length})
                            </button>
                            {formKeys.map((fk) => {
                              const fd = formMap[fk];
                              const active = verseFormFilter === fk;
                              const cnt = counts[fk] || 0;
                              if (cnt === 0) return null;
                              return (
                                <button
                                  key={fk}
                                  type="button"
                                  onClick={() => setVerseFormFilter(fk)}
                                  className="px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors"
                                  style={{
                                    borderRadius: '8px',
                                    backgroundColor: active
                                      ? 'var(--md-sys-color-primary)'
                                      : 'var(--md-sys-color-surface-container-highest)',
                                    color: active
                                      ? 'var(--m3e-on-filled, var(--md-sys-color-on-primary))'
                                      : 'var(--md-sys-color-on-surface)',
                                    border: active
                                      ? '1px solid var(--md-sys-color-primary)'
                                      : '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent)',
                                  }}
                                >
                                  {fd.label} ({cnt})
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {verseFormFilter !== 'all' && formMap[verseFormFilter] && (
                          <div
                            className="p-2.5 mb-2.5 text-[11px] leading-relaxed"
                            style={{
                              borderRadius: '8px',
                              backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                              color: 'var(--md-sys-color-on-surface-variant)',
                            }}
                          >
                            <span className="font-semibold" style={{ color: 'var(--md-sys-color-primary)' }}>
                              {formMap[verseFormFilter].full}（{formMap[verseFormFilter].lineSpec}）：
                            </span>
                            {formMap[verseFormFilter].desc}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {shownVerses.map((ef: any) => {
                            const el = CFG.element(ef.element);
                            const fdef = ef.form && CFG.verseForm ? CFG.verseForm(ef.form) : null;
                            return (
                              <div key={ef.id} className="p-2.5" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-display text-[14px] font-bold" style={{ color: el?.color }}>
                                    {ef.label}
                                  </span>
                                  <span className="text-[11px] font-mono-code tabular-nums whitespace-nowrap" style={{ color: el?.color || fdef?.accent }}>
                                    {fdef ? fdef.label : (ef.meter || '诗律')}
                                    {el ? ` · ${el.label}` : ''}
                                    {` · ${ef.base}`}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-mono-code">
                                  {ef.lineRule && (
                                    <span
                                      className="px-1.5 py-0.5"
                                      style={{
                                        borderRadius: '6px',
                                        backgroundColor: 'var(--md-sys-color-surface-container)',
                                        color: 'var(--md-sys-color-on-surface-variant)',
                                      }}
                                    >
                                      格律：{ef.lineRule}
                                    </span>
                                  )}
                                  {ef.readMode && ef.readMode !== 'normal' && (
                                    <span
                                      className="px-1.5 py-0.5"
                                      style={{
                                        borderRadius: '6px',
                                        backgroundColor: 'var(--md-sys-color-surface-container)',
                                        color: 'var(--md-sys-color-primary)',
                                      }}
                                    >
                                      读法：{ef.readMode}
                                    </span>
                                  )}
                                </div>
                                {ef.motto && (
                                  <div className="text-[11px] mt-1 font-display" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                                    「{ef.motto}」
                                  </div>
                                )}
                                <div className="text-[11px] mt-1">{ef.desc}</div>
                                <div className="text-[11px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                                  {ef.attr}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </AospCard>

                <AospCard variant="tonal" className="p-3.5">
                  <div className="text-[14px] font-semibold mb-2">
                    条件触发器与主动道具（{CFG.CONDS.length} 种触发 · {CFG.ITEMS.length} 件随身道具）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
                    {CFG.CONDS.map((cd: any) => (
                      <div key={cd.id} className="p-2.5" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-high)' }}>
                        <div className="flex items-center justify-between text-[13px] font-semibold">
                          <span style={{ color: 'var(--md-sys-color-primary)' }}>{cd.label}</span>
                          <span className="font-mono-code text-[10px] tabular-nums" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            基准 {cd.base}{cd.unit}
                          </span>
                        </div>
                        <div className="text-[11px] mt-1">{cd.desc}</div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                          {cd.attr}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {CFG.ITEMS.map((it: any) => (
                      <div key={it.id} className="p-2.5" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                        <div className="flex items-center justify-between text-[13px] font-semibold">
                          <span style={{ color: it.color }}>{it.name}</span>
                          <span className="font-mono-code text-[10px] tabular-nums" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            冷却 {it.cd}s
                          </span>
                        </div>
                        <div className="text-[11px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                          {it.desc}
                        </div>
                      </div>
                    ))}
                  </div>
                </AospCard>
              </div>
            )}

            {codexTab === 'world' && (
              <div className="flex flex-col gap-3">
                <AospCard variant="tonal" className="p-3.5">
                  <div className="text-[14px] font-semibold mb-2">六大无尽星域风貌</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {CFG.BIOMES.map((b: any) => (
                      <div key={b.name} className="flex items-start gap-2.5 p-2.5" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-high)' }}>
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: b.ground, color: b.deco, border: `1px solid ${b.grid}` }}
                        >
                          <PlanetRingIcon size={20} />
                        </div>
                        <div>
                          <div className="text-[13px] font-semibold">{b.name}</div>
                          <div className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            {b.lore}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </AospCard>

                <AospCard variant="filled" className="p-3.5">
                  <div className="text-[14px] font-semibold mb-2">
                    深空群族敌影矢量图鉴（{CFG.ENEMIES.length} 族 · A17 Easter Egg 几何体）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {CFG.ENEMIES.map((en: any) => (
                      <div key={en.id} className="flex items-center gap-3 p-2.5" style={{ borderRadius: '10px', backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                        <EnemyGlyphSvg shape={en.shape} color={en.color} size={32} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 text-[13px] font-semibold">
                            <span style={{ color: en.color }}>{en.name}</span>
                            <span className="font-mono-code text-[10px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                              HP {en.hp} · SPD {en.speed} · {en.unlock}s现
                            </span>
                          </div>
                          <div className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            {en.desc}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </AospCard>
              </div>
            )}
          </HubScrollArea>
        </div>
      )}

      {/* SECTION 4: QUESTS & BOUNTIES */}
      {(section === 'quests' || (section === 'meta' && metaView === 'quests')) && (
        <HubScrollArea embedded={!!embedded} modalCls="max-h-[450px] pr-0.5">
          <div className="flex flex-col gap-4">
            <div>
              <div className="text-[14px] font-semibold mb-2">
                本局实时悬赏 {started ? '（进行中 · 达成后点击领取双倍收益）' : '（进入任意战局后激活）'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Meta.RUN_BOUNTIES.map((b: any) => {
                  const claimed = Boolean(started && game?.bountiesClaimed?.[b.id]);
                  const ready = Boolean(started && !claimed && game?.checkBountyReady?.(b.id));
                  return (
                    <AospCard key={b.id} variant={ready ? 'tonal' : 'filled'} className="p-3.5 flex flex-col justify-between gap-2.5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[14px] font-semibold">{b.title}</span>
                          <span className="font-mono-code text-[11px]" style={{ color: 'var(--md-sys-color-tertiary)' }}>
                            +{b.crystals} 星尘 · +{b.emblems} 星徽
                          </span>
                        </div>
                        <div className="text-[12px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                          {b.desc}
                        </div>
                      </div>
                      <AospButton
                        variant={ready ? 'filled' : 'outlined'}
                        size="sm"
                        disabled={!ready}
                        onClick={() => UI.claimBounty(b.id)}
                      >
                        {claimed ? '本局已领取' : ready ? '立即领取赏金' : started ? '航行中待达成' : '待出航激活'}
                      </AospButton>
                    </AospCard>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[14px] font-semibold mb-2">星图长契（跨局累计里程碑）</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Meta.LONG_QUESTS.map((q: any) => {
                  const cur = Meta.statValue(q.stat);
                  const claimed = Boolean(metaState?.questsClaimed?.[q.id]);
                  const ready = !claimed && cur >= q.target;
                  const pct = Math.min(100, (cur / Math.max(1, q.target)) * 100);
                  return (
                    <AospCard key={q.id} variant={ready ? 'tonal' : 'filled'} className="p-3.5 flex flex-col justify-between gap-2.5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[14px] font-semibold">{q.title}</span>
                          <span className="font-mono-code text-[11px]" style={{ color: 'var(--md-sys-color-tertiary)' }}>
                            +{q.reward} 星徽
                          </span>
                        </div>
                        <div className="text-[12px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                          {q.desc}
                        </div>
                        <div className="mt-2">
                          <div className="flex justify-between text-[11px] font-mono-code mb-1">
                            <span>进度</span>
                            <span>{Math.min(cur, q.target)} / {q.target}</span>
                          </div>
                          <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--md-sys-color-surface-container-highest)' }}>
                            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: 'var(--md-sys-color-primary)' }} />
                          </div>
                        </div>
                      </div>
                      <AospButton
                        variant={ready ? 'filled' : 'outlined'}
                        size="sm"
                        disabled={!ready}
                        onClick={() => UI.claimQuest(q.id)}
                      >
                        {claimed ? '已兑现长契' : ready ? '领取星徽奖励' : '继续积攒航志'}
                      </AospButton>
                    </AospCard>
                  );
                })}
              </div>
            </div>
          </div>
        </HubScrollArea>
      )}

      {/* SECTION 5: INTERACTIVE PUZZLES */}
      {(section === 'puzzle' || (section === 'codex' && codexTab === 'puzzle')) && (
        <HubScrollArea embedded={!!embedded} modalCls="max-h-[455px] pr-0.5 fv-scope-codex" embeddedCls="fv-scope-codex pr-0.5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Puzzle 1 */}
            <AospCard variant={solvedMap.p1_verse ? 'tonal' : 'filled'} className="p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold">谜题一 · 五言诗碑校序</span>
                  <span className="font-mono-code text-[11px]" style={{ color: solvedMap.p1_verse ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-tertiary)' }}>
                    {solvedMap.p1_verse ? '已破译' : '+16 星徽'}
                  </span>
                </div>
                <p className="text-[12px] mt-1.5 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  情境：前方「远程哨艇」列阵在 260px 外齐射红弹。请组装一句【最高直线穿透且远距增伤】的五言律令与成语：
                </p>

                <div className="mt-2.5 flex flex-col gap-2 text-[11px]">
                  <div>
                    <div className="mb-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>触发条件</div>
                    <AospButtonGroup
                      size="sm"
                      value={p1Cond}
                      onChange={(v) => { setP1Cond(v); setP1Msg(''); }}
                      options={[
                        { value: 'boss', label: '星核现身' },
                        { value: 'hit', label: '光束命中' },
                      ]}
                    />
                  </div>
                  <div>
                    <div className="mb-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>五言律令</div>
                    <AospButtonGroup
                      size="sm"
                      value={p1Verse}
                      onChange={(v) => { setP1Verse(v); setP1Msg(''); }}
                      options={[
                        { value: 'verse_frost', label: '寒星落九天' },
                        { value: 'verse_astral', label: '长风破万里' },
                        { value: 'verse_tide', label: '孤舟横野渡' },
                      ]}
                    />
                  </div>
                  <div>
                    <div className="mb-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>四字成语加成</div>
                    <AospButtonGroup
                      size="sm"
                      value={p1Idiom}
                      onChange={(v) => { setP1Idiom(v); setP1Msg(''); }}
                      options={[
                        { value: 'idiom_flow', label: '一气呵成' },
                        { value: 'idiom_willow', label: '百步穿杨' },
                        { value: 'idiom_crane', label: '风声鹤唳' },
                      ]}
                    />
                  </div>
                </div>
                {p1Msg && <div className="text-[11px] mt-2" style={{ color: 'var(--md-sys-color-primary)' }}>{p1Msg}</div>}
              </div>

              <AospButton variant="filled" size="sm" onClick={checkPuzzle1}>
                验证律令句式
              </AospButton>
            </AospCard>

            {/* Puzzle 2 */}
            <AospCard variant={solvedMap.p2_elements ? 'tonal' : 'filled'} className="p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold">谜题二 · 五行共鸣合成炉</span>
                  <span className="font-mono-code text-[11px]" style={{ color: solvedMap.p2_elements ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-tertiary)' }}>
                    {solvedMap.p2_elements ? '已破译' : '+16 星徽'}
                  </span>
                </div>
                <p className="text-[12px] mt-1.5 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  情境：巨构体护甲极厚，需激发能【击碎护甲并造成 +30% 易伤】的跨元素共鸣。点击点亮 2 种元素：
                </p>

                <div className="flex flex-wrap gap-1.5 mt-3">
                  {Object.values(CFG.ELEMENTS).map((el: any) => {
                    const active = p2Sel.includes(el.id);
                    return (
                      <AospButton
                        key={el.id}
                        variant={active ? 'filled' : 'outlined'}
                        size="sm"
                        onClick={() => toggleP2Elem(el.id)}
                      >
                        {el.glyph} {el.label}
                      </AospButton>
                    );
                  })}
                </div>

                <div
                  className="mt-3 p-2.5 text-[11px]"
                  style={{
                    borderRadius: '10px',
                    backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                  }}
                >
                  {p2Preview ? (
                    <>
                      <div className="font-semibold" style={{ color: p2Preview.color }}>
                        当前反应：{p2Preview.name} (×{p2Preview.mult})
                      </div>
                      <div className="mt-0.5" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                        {p2Preview.desc}
                      </div>
                    </>
                  ) : (
                    <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                      请点选 2 枚相异元素预览共鸣产物
                    </span>
                  )}
                </div>
                {p2Msg && <div className="text-[11px] mt-2" style={{ color: 'var(--md-sys-color-primary)' }}>{p2Msg}</div>}
              </div>

              <AospButton variant="filled" size="sm" onClick={checkPuzzle2}>
                提交元素合成
              </AospButton>
            </AospCard>

            {/* Puzzle 3 */}
            <AospCard variant={solvedMap.p3_branch ? 'tonal' : 'filled'} className="p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold">谜题三 · 逻辑分支真值门</span>
                  <span className="font-mono-code text-[11px]" style={{ color: solvedMap.p3_branch ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-tertiary)' }}>
                    {solvedMap.p3_branch ? '已破译' : '+16 星徽'}
                  </span>
                </div>
                <p className="text-[12px] mt-1.5 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  探针读数：<code className="font-mono-code">护盾 = 0 · 舰体待战</code>。选出“无盾时自动切至副效果/护盾保命，有盾时再强化主输出”的 IF-ELSE 分支块：
                </p>

                <div className="flex flex-col gap-1.5 mt-2.5">
                  {[
                    { id: 'if_lowhp', label: '若血量<半则狂飙（仅监测生命）' },
                    { id: 'if_crowd', label: '若近敌≥3则群爆（仅监测敌数）' },
                    { id: 'if_else_guard', label: '若满盾强攻否则护主（有盾强攻 / 无盾转护副效）' },
                  ].map((opt) => (
                    <AospButton
                      key={opt.id}
                      variant={p3Branch === opt.id ? 'tonal' : 'outlined'}
                      size="sm"
                      selected={p3Branch === opt.id}
                      onClick={() => { setP3Branch(opt.id); setP3Msg(''); }}
                    >
                      {opt.label}
                    </AospButton>
                  ))}
                </div>
                {p3Msg && <div className="text-[11px] mt-2" style={{ color: 'var(--md-sys-color-primary)' }}>{p3Msg}</div>}
              </div>

              <AospButton variant="filled" size="sm" onClick={checkPuzzle3}>
                校验分支逻辑
              </AospButton>
            </AospCard>

            {/* Puzzle 4 */}
            <AospCard variant={solvedMap.p4_hct ? 'tonal' : 'filled'} className="p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold">谜题四 · A17 星象仪 HCT 相位锁</span>
                  <span className="font-mono-code text-[11px]" style={{ color: solvedMap.p4_hct ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-tertiary)' }}>
                    {solvedMap.p4_hct ? '已破译' : '+18 星徽'}
                  </span>
                </div>
                <p className="text-[12px] mt-1.5 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  先驱坐标碑刻着：「旋涡原点在 0°，欲抵消空间畸变，须将 HCT 色环拨至正相反的互补极相（允许 ±8° 误差）」。
                </p>

                <div className="flex items-center gap-4 mt-3">
                  <div
                    className="shrink-0 transition-transform duration-200"
                    style={{ transform: `rotate(${p4Hue}deg)` }}
                  >
                    <A17PatchEmblem size={64} animate={false} />
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between text-[12px] font-mono-code mb-1">
                      <span>当前相位角</span>
                      <span>{p4Hue}°</span>
                    </div>
                    <AospSlider
                      value={p4Hue}
                      min={0}
                      max={359}
                      step={1}
                      formatValue={(v) => `${v}°`}
                      onChange={(v) => { setP4Hue(v); setP4Msg(''); }}
                    />
                  </div>
                </div>
                {p4Msg && <div className="text-[11px] mt-2" style={{ color: 'var(--md-sys-color-primary)' }}>{p4Msg}</div>}
              </div>

              <AospButton variant="filled" size="sm" onClick={checkPuzzle4}>
                锁定 HCT 相位
              </AospButton>
            </AospCard>
          </div>
        </HubScrollArea>
      )}
    </div>
  );

  if (embedded) return innerContent;

  return (
    <AospDialog
      open
      maxWidth={980}
      onClose={() => UI.closeModal()}
      showCloseButton={true}
      icon={<A16PatchEmblem size={22} />}
      title={titleMap[section]}
      subtitle={`持有星徽 ${metaState?.emblems ?? 0} · 累计出航 ${metaState?.totalRuns ?? 0} 次`}
      headerActions={
        <AospButton variant="tonal" size="sm" onClick={() => UI.closeModal()}>
          {started ? '返回星域' : '返回主枢'}
        </AospButton>
      }
    >
      {innerContent}
    </AospDialog>
  );
};
