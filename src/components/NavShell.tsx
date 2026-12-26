import React, { useEffect, useState } from 'react';
import {
  Anchor,
  ArrowRight,
  BookOpen,
  Compass,
  Dices,
  Edit3,
  Flag,
  KeyRound,
  Layers,
  Lock,
  Music2,
  Palette,
  Play,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  A17PatchEmblem,
  AospButton,
  AospCard,
  AospStretchList,
  AospTabs,
} from '../aosp';
import { HubModals } from './HubModals';
import { RuleAssembler } from './RuleAssembler';

export interface NavShellProps {
  snapshot: any;
}

const NAV_ICON_MAP: Record<string, React.ReactNode> = {
  hub: <Anchor size={18} />,
  campaign: <Compass size={18} />,
  assemble: <Layers size={18} />,
  shop: <ShoppingBag size={18} />,
  codex: <BookOpen size={18} />,
  meta: <Sparkles size={18} />,
  theme: <Palette size={18} />,
};

export const NavShell: React.FC<NavShellProps> = ({ snapshot }) => {
  const {
    modal,
    tab,
    navSubTab,
    started,
    over,
    hasSave,
    muted,
    endlessUnlocked,
    clearedVol1,
    shipName,
    shipMotto,
    dynamicTitle,
    nodeTransition,
    game,
    meta,
  } = snapshot;

  const FW = (window as any).FW || {};
  const CFG = FW.CFG;
  const UI = FW.UI;
  const Fonts = FW.Fonts;
  const Audio = FW.Audio;

  const [editingShip, setEditingShip] = useState(false);
  const [draftName, setDraftName] = useState(shipName || '一苇号');
  const [draftMotto, setDraftMotto] = useState(shipMotto || '一苇渡星海');
  const [showBootDesc, setShowBootDesc] = useState(false);
  const [activePresetId, setActivePresetId] = useState<string>(() =>
    Fonts?.currentPreset ? Fonts.currentPreset() : 'hub'
  );
  const [activeSuiteId, setActiveSuiteId] = useState<string>(() =>
    Fonts?.currentSuite ? Fonts.currentSuite() : 'standard'
  );

  useEffect(() => {
    if (shipName) setDraftName(shipName);
    if (shipMotto) setDraftMotto(shipMotto);
  }, [shipName, shipMotto]);

  useEffect(() => {
    if (Fonts?.currentPreset) setActivePresetId(Fonts.currentPreset());
    if (Fonts?.currentSuite) setActiveSuiteId(Fonts.currentSuite());
  }, [modal, tab]);

  if (!CFG || !UI) return null;

  const aliases: Record<string, string> = CFG.NAV_ALIASES || {
    quickstart: 'hub',
    start: 'hub',
    quests: 'meta',
    puzzle: 'codex',
  };
  const inActiveRun = Boolean(started && !over);
  const allNavItems: any[] = CFG.NAV_MODEL || [];
  const navItems: any[] = allNavItems.filter((n) => n.id !== 'shop' || inActiveRun);
  const rawId = modal === 'start' ? tab || 'hub' : modal;
  const resolvedId = aliases[rawId] || (allNavItems.some((n) => n.id === rawId) ? rawId : tab || 'hub');
  const activeNav = resolvedId === 'shop' && !inActiveRun ? 'hub' : resolvedId;
  const currentMeta = navItems.find((n) => n.id === activeNav) || navItems[0];

  const codexSub = navSubTab?.codex || (modal === 'puzzle' ? 'puzzle' : 'lore');
  const metaSub = navSubTab?.meta || (modal === 'quests' ? 'quests' : 'talents');

  const clearedStages = clearedVol1 ?? Object.keys(meta?.stagesCleared || {}).length;
  const solvedPuzzles = Object.keys(meta?.puzzlesSolved || {}).length;
  const poemLines: string[] = Array.isArray(CFG.HERO_POEM)
    ? CFG.HERO_POEM
    : ['孤舟横星墟，断句作锋镝。', '五行相生灭，长夜自此明。'];
  const bootLog = CFG.BOOT_LOG || { banner: 'Ex fragmentis, lex. —— 自断简而成律。', subtitle: '', body: '' };
  const lockCopy = CFG.ENDLESS_LOCK_COPY || {
    quote: '“Intra claustra, nulla infinitas. —— 尚在藩篱之内，何谈无尽星海。”',
    hint: '',
  };
  const needsNaming = !shipName || editingShip;

  const pickRandomShipName = (bankIdx?: number) => {
    const banks: any[] = CFG.SHIP_NAME_BANKS || [];
    if (!banks.length) return;
    const bank =
      bankIdx != null
        ? banks[bankIdx % banks.length]
        : banks[Math.floor(Math.random() * banks.length)];
    const names: string[] = bank?.names || ['一苇号'];
    setDraftName(names[Math.floor(Math.random() * names.length)]);
  };

  const confirmShipIdentity = () => {
    const res = UI.setShipIdentity?.(draftName, draftMotto);
    if (res && res.ok) setEditingShip(false);
  };

  const fontPresets = Object.values(CFG.FONT_AXIS_PRESETS || {}) as any[];
  const fontSuites = Object.values(CFG.FONT_SUITES || {}) as any[];
  const fontRoles = Object.values(CFG.FONT_ROLES || {}) as any[];
  const bgmTracks = Object.values(CFG.BGM_TRACKS || {}) as any[];
  const bgmStatus = Audio?.bgmStatus ? Audio.bgmStatus() : null;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col min-[600px]:flex-row overflow-hidden font-body-role"
      style={{
        backgroundColor: 'var(--md-sys-color-surface)',
        color: 'var(--md-sys-color-on-surface)',
      }}
    >
      {/* Unified Navigation Bar (<600dp bottom fixed bar, >=600dp left vertical rail) */}
      <nav
        aria-label="星墟主导航"
        className="order-3 min-[600px]:order-1 shrink-0 flex flex-row min-[600px]:flex-col items-center justify-around min-[600px]:justify-start min-[840px]:items-stretch gap-1 min-[600px]:gap-1.5 px-1.5 py-1 min-[600px]:py-3 min-[600px]:w-[82px] min-[840px]:w-[200px] min-[840px]:px-2 pb-safe-nav z-20 fv-scope-hub"
        style={{
          backgroundColor: 'var(--md-sys-color-surface-container-low)',
          borderTop: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 45%, transparent)',
          borderRight: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 45%, transparent)',
          paddingLeft: 'max(6px, env(safe-area-inset-left, 0px))',
        }}
      >
        <button
          type="button"
          onClick={() => UI.navigate('hub')}
          className="hidden min-[600px]:flex flex-col items-center justify-center mb-2 cursor-pointer min-h-[48px]"
          title={CFG.NAME}
        >
          <A17PatchEmblem size={38} animate={false} />
          <span className="hidden min-[840px]:inline font-display text-[12px] font-bold mt-1">星墟 A17</span>
        </button>

        {navItems.map((item) => {
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => UI.navigate(item.id)}
              className="aosp-ripple flex flex-col items-center justify-center gap-0.5 min-w-[48px] min-h-[48px] flex-1 min-[600px]:flex-none min-[600px]:w-[68px] min-[600px]:min-h-[52px] min-[840px]:w-full min-[840px]:flex-row min-[840px]:justify-start min-[840px]:gap-3 min-[840px]:px-3 min-[840px]:py-2.5 cursor-pointer transition-all"
              style={{
                borderRadius: 'calc(14px * var(--m3e-shape-scale, 1))',
                backgroundColor: isActive
                  ? 'var(--md-sys-color-secondary-container, var(--md-sys-color-primary-container))'
                  : 'transparent',
                color: isActive
                  ? 'var(--md-sys-color-on-secondary-container, var(--md-sys-color-on-primary-container))'
                  : 'var(--md-sys-color-on-surface-variant)',
              }}
              aria-current={isActive ? 'page' : undefined}
              title={item.fullLabel}
            >
              <span className="flex items-center justify-center">{NAV_ICON_MAP[item.id] || <Compass size={18} />}</span>
              <span className="text-[11px] font-semibold leading-none mt-0.5 min-[840px]:hidden">{item.short || item.label}</span>
              <span className="hidden min-[840px]:inline text-[13px] font-semibold leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Content Shell */}
      <div className="order-1 min-[600px]:order-2 flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Top Bar */}
        <header
          className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 min-[840px]:px-6 py-2.5"
          style={{
            backgroundColor: 'var(--md-sys-color-surface-container-low)',
            borderBottom: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 45%, transparent)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="min-[600px]:hidden shrink-0">
              <A17PatchEmblem size={32} animate={false} />
            </div>
            <div className="min-w-0">
              <div className="font-display text-[15px] sm:text-[17px] font-bold truncate">
                {currentMeta?.fullLabel || CFG.NAME}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                <span className="font-insignia font-semibold" style={{ color: 'var(--md-sys-color-primary)' }}>
                  「{shipName || '无名孤舟'}」
                </span>
                <span className="font-archive">{dynamicTitle}</span>
                <span className="font-insignia tabular-nums">
                  Vol.I {clearedStages}/6 · Vol.II {snapshot.clearedVol2 ?? 0}/6 · 星徽 {meta?.emblems ?? 0}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {started && !over && nodeTransition && (
              <AospButton
                variant="filled"
                size="sm"
                icon={<ArrowRight size={14} />}
                onClick={() => UI.nextNode?.()}
              >
                启航下一航段
              </AospButton>
            )}
            {started && !over && (
              <AospButton
                variant="outlined"
                size="sm"
                icon={<Flag size={14} />}
                onClick={() => UI.quickSettle()}
              >
                直接结算
              </AospButton>
            )}
            {started && !over && !nodeTransition && (
              <AospButton
                variant="filled"
                size="sm"
                icon={<ArrowRight size={14} />}
                onClick={() => UI.closeModal()}
              >
                回到星域
              </AospButton>
            )}
            <AospButton
              variant="tonal"
              size="sm"
              icon={<SlidersHorizontal size={14} />}
              onClick={() => UI.openSettings()}
            >
              设置
            </AospButton>
            <AospButton
              variant="icon"
              size="sm"
              aria-label={muted ? '开启音效' : '静音'}
              icon={muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              onClick={() => UI.toggleMute()}
            />
          </div>
        </header>

        {/* Scrollable Single Business DOM Tree */}
        <main className="flex-1 min-h-0 overflow-y-auto aosp-scroll p-3 min-[840px]:p-6">
          <div className="max-w-[1260px] min-[1200px]:max-w-[1680px] mx-auto flex flex-col gap-3 min-[840px]:gap-6">
            {/* 1. HUB (锚礁) */}
            {activeNav === 'hub' && (
              <div className="split-scene-grid">
                {/* Left Column: Emblem, Poem, Naming Ritual, Primary Launch */}
                <div className="flex flex-col gap-3">
                  <AospCard variant="tonal" className="p-4 flex flex-col gap-2">
                    <div className="font-insignia text-[11px] tracking-[0.16em]" style={{ color: 'var(--md-sys-color-primary)' }}>
                      {bootLog.banner}
                    </div>
                    <div className="text-[11px] flex flex-wrap items-center gap-2" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                      <span>{bootLog.subtitle}</span>
                      <button
                        type="button"
                        onClick={() => setShowBootDesc((v) => !v)}
                        className="underline cursor-pointer"
                        style={{ color: 'var(--md-sys-color-primary)' }}
                      >
                        {showBootDesc ? '收起引文' : '展开启航日志'}
                      </button>
                    </div>
                    {showBootDesc && (
                      <div
                        className="w-full text-left p-2.5 text-[11px] font-archive leading-relaxed"
                        style={{
                          borderRadius: '10px',
                          backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                          color: 'var(--md-sys-color-on-surface-variant)',
                        }}
                      >
                        {bootLog.body}
                      </div>
                    )}

                    {/* Hero Five-Character Poem */}
                    <div
                      className="w-full px-3.5 py-2.5 mt-1"
                      style={{
                        borderRadius: 'calc(14px * var(--m3e-shape-scale, 1))',
                        backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                        border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent)',
                      }}
                    >
                      {poemLines.map((line, i) => (
                        <div
                          key={i}
                          className="font-display text-[19px] sm:text-[22px] font-bold tracking-[0.14em] leading-snug"
                          style={{ color: i === 0 ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-on-surface)' }}
                        >
                          {line}
                        </div>
                      ))}
                    </div>
                  </AospCard>

                  {/* Ship Identity Naming */}
                  {needsNaming ? (
                    <AospCard variant="filled" className="p-3.5 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[13px] font-semibold" style={{ color: 'var(--md-sys-color-primary)' }}>
                            执律烙印 · 领航舰命名仪式
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            刻入本地航志与星门认证协议
                          </div>
                        </div>
                        {shipName && (
                          <AospButton variant="text" size="xs" onClick={() => setEditingShip(false)}>
                            取消
                          </AospButton>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={draftName}
                          maxLength={18}
                          onChange={(e) => setDraftName(e.target.value)}
                          placeholder="输入舰名（如：一苇号）"
                          className="flex-1 min-w-[140px] px-3 py-2 text-[13px] font-semibold focus:outline-none"
                          style={{
                            borderRadius: 'calc(10px * var(--m3e-shape-scale, 1))',
                            backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                            border: '1px solid color-mix(in srgb, var(--md-sys-color-primary) 45%, transparent)',
                            color: 'var(--md-sys-color-on-surface)',
                          }}
                        />
                        <AospButton variant="outlined" size="sm" icon={<Dices size={14} />} onClick={() => pickRandomShipName()}>
                          随机
                        </AospButton>
                        <AospButton variant="filled" size="sm" onClick={confirmShipIdentity}>
                          镌刻
                        </AospButton>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {(CFG.SHIP_NAME_BANKS || []).map((bank: any, bi: number) => (
                          <button
                            key={bank.id}
                            type="button"
                            onClick={() => pickRandomShipName(bi)}
                            className="px-2 py-0.5 cursor-pointer"
                            style={{
                              borderRadius: '8px',
                              backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                              color: 'var(--md-sys-color-on-surface)',
                            }}
                          >
                            {bank.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {(CFG.SHIP_MOTTOS || []).map((mt: string) => {
                          const active = draftMotto === mt;
                          return (
                            <button
                              key={mt}
                              type="button"
                              onClick={() => setDraftMotto(mt)}
                              className="px-2 py-0.5 cursor-pointer font-archive"
                              style={{
                                borderRadius: '8px',
                                backgroundColor: active ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-surface-container-highest)',
                                color: active ? 'var(--m3e-on-filled, var(--md-sys-color-on-primary))' : 'var(--md-sys-color-on-surface)',
                              }}
                            >
                              {mt}
                            </button>
                          );
                        })}
                      </div>
                    </AospCard>
                  ) : (
                    <AospCard variant="filled" className="p-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-insignia font-semibold" style={{ color: 'var(--md-sys-color-primary)' }}>
                          「{shipName}」
                        </span>
                        <span className="font-archive" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                          {shipMotto}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingShip(true)}
                        className="inline-flex items-center gap-1 text-[11px] cursor-pointer"
                        style={{ color: 'var(--md-sys-color-primary)' }}
                      >
                        <Edit3 size={12} />
                        更名
                      </button>
                    </AospCard>
                  )}

                  {/* Primary Launch Actions */}
                  <AospCard variant="filled" className="p-3.5 flex flex-col gap-2.5">
                    <AospButton
                      variant={endlessUnlocked ? 'tonal' : 'filled'}
                      size="lg"
                      icon={<Compass size={17} />}
                      className="w-full"
                      onClick={() => UI.navigate('campaign')}
                    >
                      第一星卷 · 闯关星章 ({clearedStages}/6)
                    </AospButton>
                    <AospButton
                      variant={endlessUnlocked ? 'filled' : 'outlined'}
                      size="lg"
                      icon={endlessUnlocked ? <Play size={17} /> : <Lock size={16} />}
                      className="w-full"
                      onClick={() => {
                        if (endlessUnlocked) UI.start({ mode: 'endless' });
                        else {
                          UI.toast(`【封环界壁未破 · 无尽漂流暂锁】（进度：${clearedStages} / 6 章）`);
                          UI.navigate('campaign');
                        }
                      }}
                    >
                      {endlessUnlocked ? '开始无尽漂流' : `无尽漂流 (暂锁 ${clearedStages}/6)`}
                    </AospButton>
                    {hasSave && !started && (
                      <AospButton variant="tonal" size="md" className="w-full" onClick={() => UI.continueGame()}>
                        继续上一局航程
                      </AospButton>
                    )}
                    {!endlessUnlocked && (
                      <div
                        className="p-2.5 text-[11px] font-stele leading-relaxed"
                        style={{
                          borderRadius: '10px',
                          backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                          color: 'var(--md-sys-color-on-surface-variant)',
                        }}
                      >
                        <span className="font-semibold" style={{ color: 'var(--md-sys-color-tertiary)' }}>
                          【封环界壁未破】
                        </span>{' '}
                        {lockCopy.quote}
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px] font-insignia tabular-nums pt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                      <span>最高航志分 {game?.best || 0}</span>
                      <span>秘钥 {solvedPuzzles}/4</span>
                      <span>星徽 {meta?.emblems ?? 0}</span>
                    </div>
                  </AospCard>
                </div>

                {/* Right Column: Quickstart Manual & Live Build Simulator */}
                <div className="min-w-0 pane-detail">
                  <HubModals snapshot={snapshot} section="quickstart" embedded />
                </div>
              </div>
            )}

            {/* 2. CAMPAIGN (星路) */}
            {activeNav === 'campaign' && (
              <HubModals snapshot={snapshot} section="campaign" embedded />
            )}

            {/* 3. ASSEMBLE (织律) */}
            {activeNav === 'assemble' && (
              <RuleAssembler snapshot={snapshot} embeddedTab="assemble" />
            )}

            {/* 4. SHOP (行商 · 仅航程进行中开放) */}
            {activeNav === 'shop' && inActiveRun && (
              <RuleAssembler snapshot={snapshot} embeddedTab="shop" />
            )}

            {/* 5. CODEX (断简: 含秘钥解密第 5 子页) */}
            {activeNav === 'codex' && (
              <div className="flex flex-col gap-3">
                <AospTabs
                  value={codexSub}
                  onChange={(v) => UI.setSubTab('codex', v)}
                  items={[
                    { id: 'lore', label: '星墟编年', icon: <BookOpen size={14} /> },
                    { id: 'elements', label: '五行相态' },
                    { id: 'grammar', label: '体式律令' },
                    { id: 'world', label: `星域群族 (${CFG.ENEMIES?.length || 12})` },
                    { id: 'puzzle', label: `秘钥解密 (${solvedPuzzles}/4)`, icon: <KeyRound size={14} /> },
                  ]}
                />
                <HubModals snapshot={snapshot} section="codex" embedded embeddedSubTab={codexSub} />
              </div>
            )}

            {/* 6. META (烙印: 长期养成 + 悬赏长契) */}
            {activeNav === 'meta' && (
              <div className="flex flex-col gap-3">
                <AospTabs
                  value={metaSub}
                  onChange={(v) => UI.setSubTab('meta', v)}
                  items={[
                    { id: 'talents', label: '星徽枢核天赋', badge: `${meta?.emblems ?? 0}`, icon: <Sparkles size={14} /> },
                    { id: 'quests', label: '悬赏与长契' },
                  ]}
                />
                <HubModals snapshot={snapshot} section="meta" embedded embeddedSubTab={metaSub} />
              </div>
            )}

            {/* 7. THEME & FONT MATRIX (星象) */}
            {activeNav === 'theme' && (
              <div className="split-scene-grid">
                <div className="flex flex-col gap-3">
                  <AospCard variant="tonal" className="p-4 flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                      <Type size={16} style={{ color: 'var(--md-sys-color-primary)' }} />
                      <div className="text-[14px] font-semibold">五类字体角色与六组动态轴预设</div>
                    </div>
                    <div className="text-[11px] font-archive leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                      本地已内置 Google Sans Flex 可变字体（含 wght/wdth/ROND 轴）与 Google Sans Code；五类中文角色（屏显臻宋 / 霞鹜文楷 / 昭源环方 / 思源宋体 VF / 京华老宋体）按需加载在线字体包，离线逐款回退系统宋楷栈。
                    </div>

                    {fontSuites.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <div className="text-[12px] font-medium" style={{ color: 'var(--md-sys-color-primary)' }}>
                          六域联动字体套组（默认各域同时分化，独立持久化于 frostwaste.fontSuite.v1）
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {fontSuites.map((su: any) => {
                            const active = activeSuiteId === su.id;
                            const sc = su.scopes || {};
                            return (
                              <button
                                key={su.id}
                                type="button"
                                onClick={() => {
                                  Fonts?.applySuite?.(su.id);
                                  setActiveSuiteId(su.id);
                                  UI.toast(`已切换六域字体套组：${su.label}`, 'ok');
                                }}
                                className="p-2.5 text-left cursor-pointer transition-all flex flex-col gap-1"
                                style={{
                                  borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
                                  backgroundColor: active
                                    ? 'var(--md-sys-color-primary-container)'
                                    : 'var(--md-sys-color-surface-container-highest)',
                                  border: active
                                    ? '1.5px solid var(--md-sys-color-primary)'
                                    : '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 45%, transparent)',
                                }}
                              >
                                <div className="text-[12px] font-semibold">{su.label}</div>
                                <div className="text-[10px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                                  {su.note}
                                </div>
                                <div className="flex items-center justify-between gap-1 pt-1 text-[10px] border-t" style={{ borderColor: 'color-mix(in srgb, var(--md-sys-color-outline-variant) 35%, transparent)' }}>
                                  <span style={{ fontVariationSettings: `"wght" ${sc.combat?.wght ?? 620}, "wdth" ${sc.combat?.wdth ?? 96}` }}>HUD</span>
                                  <span className="font-display" style={{ fontVariationSettings: `"wght" ${sc.verse?.wght ?? 580}, "wdth" ${sc.verse?.wdth ?? 98}` }}>诗律</span>
                                  <span className="font-archive" style={{ fontVariationSettings: `"wght" ${sc.codex?.wght ?? 440}` }}>典籍</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {fontPresets.map((fp) => {
                        const active = activePresetId === fp.id;
                        return (
                          <button
                            key={fp.id}
                            type="button"
                            onClick={() => {
                              Fonts?.applyPreset?.(fp.id);
                              setActivePresetId(fp.id);
                              UI.toast(`已切换字体气韵预设：${fp.label}`, 'ok');
                            }}
                            className={`p-2.5 text-left cursor-pointer transition-all ${fp.cls}`}
                            style={{
                              borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
                              backgroundColor: active
                                ? 'var(--md-sys-color-primary-container)'
                                : 'var(--md-sys-color-surface-container-highest)',
                              border: active
                                ? '1.5px solid var(--md-sys-color-primary)'
                                : '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 45%, transparent)',
                            }}
                          >
                            <div className="text-[12px] font-semibold">{fp.label}</div>
                            <div className="font-insignia text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                              w{fp.wght} · wd{fp.wdth} · r{fp.rond}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-col gap-1.5 pt-1">
                      {fontRoles.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                          style={{
                            borderRadius: '8px',
                            backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                          }}
                        >
                          <span className={r.cls}>{r.label}</span>
                          <span className="font-insignia text-[10px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            .{r.cls}
                          </span>
                        </div>
                      ))}
                    </div>
                  </AospCard>

                  <AospCard variant="filled" className="p-4 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-[14px] font-semibold">
                        <Music2 size={16} style={{ color: 'var(--md-sys-color-primary)' }} />
                        <span>{bgmTracks.length} 轨场景背景音轨状态</span>
                      </div>
                      <span className="font-insignia text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                        {bgmStatus?.activeId || 'bgm_hub'} ({bgmStatus?.state === 'playing'
                          ? '巡航奏鸣中'
                          : bgmStatus?.state === 'paused'
                            ? '后台挂起'
                            : bgmStatus?.state === 'loading'
                              ? '载入音轨'
                              : bgmStatus?.state === 'fallback'
                                ? '静默回退'
                                : '交互后自动奏鸣'})
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {bgmTracks.map((tr) => (
                        <div
                          key={tr.id}
                          className="p-2 text-[11px]"
                          style={{
                            borderRadius: '8px',
                            backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                          }}
                        >
                          <div className="font-semibold">{tr.name}</div>
                          <div className="font-insignia text-[10px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            {tr.tempo} BPM · {tr.note}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="text-[11px] font-stele" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                      已内置 {bgmTracks.length} 轨 Ogg Vorbis 场景配乐（FluidSynth + MIT FluidR3Mono 音源渲染），按航行/织律/锚礁/碑铭/卷二慢旅与中式·西洋独立声景自动无缝切换；解码异常时自动静默回退，不影响实时合成 SFX。
                    </div>
                  </AospCard>
                </div>

                <div className="min-w-0">
                  <RuleAssembler snapshot={snapshot} embeddedTab="theme" />
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
