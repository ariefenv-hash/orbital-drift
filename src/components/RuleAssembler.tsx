import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Layers,
  ShoppingBag,
  Palette,
  RefreshCw,
  GripVertical,
  Plus,
  X,
  Info,
  SlidersHorizontal,
  Search,
  Eraser,
  ArrowDownToLine,
  GitBranch,
} from 'lucide-react';
import {
  AospButton,
  AospButtonGroup,
  AospCard,
  AospColorOptionTile,
  AospSlider,
  AospStretchList,
  AospSwitch,
  AospTabs,
  useAospTheme,
} from '../aosp';
import { CombatFlowCanvas } from './CombatFlowCanvas';

/* AOSP17 ColorProviderUtil.getLight/DarkThreeColorPreview：c0==c1（前两项同源），
   c2/c3 由同一 HCT 种子派生。fallback 也必须走真源，不得写死自造色值。 */
function aospPreviewFallback(seed: any, FW: any): [string, string, string, string] {
  const s = seed || '#00838F';
  const H = FW && FW.HCT;
  if (!H) return [s, s, s, s];
  try {
    const h = H.Hct.fromInt(H.argbFromHex(s));
    const c2 = H.hexFromArgb(H.solveHctToInt(h.hue, Math.min(h.chroma, 36), 85));
    const c3 = H.hexFromArgb(H.solveHctToInt((h.hue + 60) % 360, 24, 70));
    return [s, s, c2, c3];
  } catch (e) {
    return [s, s, s, s];
  }
}

export interface RuleAssemblerProps {
  snapshot: any;
  embeddedTab?: 'assemble' | 'shop' | 'theme';
}

type DropHoverTarget = {
  frameId: number;
  slot: string;
  modIndex?: number;
};

/* 内嵌于 NavShell <main> 时交由外层统一滚动，避免 max-h 二级滚动 */
const AssemblerScrollArea: React.FC<{
  embedded: boolean;
  modalCls: string;
  children: React.ReactNode;
}> = ({ embedded, modalCls, children }) =>
  embedded ? (
    <div className="pr-0.5">{children}</div>
  ) : (
    <AospStretchList className={modalCls}>{children}</AospStretchList>
  );

export const RuleAssembler: React.FC<RuleAssemblerProps> = ({ snapshot, embeddedTab }) => {
  const { sel, tab, navSubTab, game, started, over } = snapshot;
  const inActiveRun = Boolean(started && !over);
  const rawTab = embeddedTab || tab || 'assemble';
  const activeTab = rawTab === 'shop' && !inActiveRun && !embeddedTab ? 'assemble' : rawTab;
  const assembleMode: 'slots' | 'flow' = navSubTab?.assemble === 'flow' ? 'flow' : 'slots';
  const theme = useAospTheme();
  const FW = (window as any).FW || {};
  const CFG = FW.CFG;
  const Data = FW.Data;
  const UI = FW.UI;
  const Theme = FW.Theme;
  const Monet = FW.Monet;

  const [onlyFree, setOnlyFree] = useState(false);
  const [elemFilter, setElemFilter] = useState<'all' | 'frost' | 'ember' | 'volt' | 'tide' | 'astral' | 'none'>('all');
  const [query, setQuery] = useState('');

  const [dragState, setDragState] = useState<{
    uid: string;
    label: string;
    kind: string;
    color: string;
    x: number;
    y: number;
  } | null>(null);
  const [hoverTarget, setHoverTarget] = useState<DropHoverTarget | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const frames = game?.frames || [];
  const inv = game?.inv || { parts: [], map: new Map() };
  const curFrame = frames[sel?.frame] || frames[0];

  const wantKind = Data ? Data.slotWantsKind(sel?.slot || 'c') : 'cond';
  const kindParts = inv.parts.filter((p: any) => p.kind === wantKind);
  const organizedAll = useMemo(
    () => (Data ? Data.organizeParts(kindParts, frames, curFrame, sel?.slot || 'c', sel?.modIndex) : []),
    [kindParts, frames, curFrame, sel?.slot, sel?.modIndex, Data]
  );
  const freeCount = organizedAll.filter((it: any) => it.status === 'free').length;

  const filteredItems = useMemo(() => {
    if (!Data) return [];
    const q = query.trim().toLowerCase();
    const useElem = wantKind === 'mod' || wantKind === 'effect';
    return organizedAll.filter((it: any) => {
      if (onlyFree && it.status !== 'free') return false;
      const el = Data.elementOfPart(it.part);
      if (useElem) {
        if (elemFilter === 'none' && el) return false;
        if (elemFilter !== 'all' && elemFilter !== 'none' && (!el || el.id !== elemFilter)) return false;
      }
      if (q) {
        const vf = Data.formOfPart ? Data.formOfPart(it.part) : null;
        const pd = Data.defOf ? Data.defOf(it.part) : null;
        const hay = `${Data.label(it.part)} ${Data.desc(it.part)} ${Data.attrNote(it.part)} ${el ? el.label + el.name : ''} ${vf ? vf.label + vf.full : ''} ${pd?.lineRule || ''} ${pd?.motto || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [organizedAll, onlyFree, elemFilter, query, wantKind, Data]);

  if (!CFG || !Data || !UI || !game) return null;

  const seedEntries = Theme ? Object.entries(Theme.PRESETS) : [];
  const stylesList = Monet ? Object.keys(Monet.THEME_STYLE_SPECS) : [];

  const slotActionLabel =
    sel.slot === 'mod'
      ? sel.modIndex !== undefined
        ? `替换第 ${sel.modIndex + 1} 枚算子`
        : '连击加装算子（自动追加，不覆盖前项）'
      : sel.slot === 'branch'
        ? '装配/替换逻辑分支'
        : sel.slot === 'altE'
          ? '装配/替换副效果'
          : `装配/替换「${Data.kindLabel(wantKind)}」`;

  const findDropTargetAt = (x: number, y: number, partKind: string): DropHoverTarget | null => {
    const els = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [];
    for (const node of els) {
      const targetEl = (node as HTMLElement)?.closest?.('[data-drop-frame]') as HTMLElement | null;
      if (!targetEl) continue;
      const fid = Number(targetEl.dataset.dropFrame);
      const sk = targetEl.dataset.dropSlot || 'c';
      if (Data.slotWantsKind(sk) !== partKind) continue;
      const midx =
        targetEl.dataset.dropMod !== undefined && targetEl.dataset.dropMod !== ''
          ? Number(targetEl.dataset.dropMod)
          : undefined;
      return { frameId: fid, slot: sk, modIndex: midx };
    }
    return null;
  };

  const startDrag = (e: React.PointerEvent<HTMLElement>, p: any) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    dragCleanupRef.current?.();

    const gripEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      gripEl.setPointerCapture(pointerId);
    } catch (_) {}

    const label = Data.label(p);
    const partColor = Data.elementOfPart(p)?.color || Data.tierColor(p);
    const startX = e.clientX;
    const startY = e.clientY;
    let active = e.pointerType === 'touch';

    const activate = (cx: number, cy: number) => {
      active = true;
      document.body.classList.add('dragging-part');
      document.body.style.userSelect = 'none';
      document.body.style.touchAction = 'none';
      setDragState({ uid: p.uid, label, kind: p.kind, color: partColor, x: cx, y: cy });
      setHoverTarget(findDropTargetAt(cx, cy, p.kind));
    };

    if (active) {
      activate(startX, startY);
    }

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (ev.cancelable) ev.preventDefault();
      if (!active && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 4) {
        activate(ev.clientX, ev.clientY);
        return;
      }
      if (active) {
        setDragState({ uid: p.uid, label, kind: p.kind, color: partColor, x: ev.clientX, y: ev.clientY });
        setHoverTarget(findDropTargetAt(ev.clientX, ev.clientY, p.kind));
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      gripEl.removeEventListener('lostpointercapture', onCancel);
      try {
        if (gripEl.hasPointerCapture?.(pointerId)) gripEl.releasePointerCapture(pointerId);
      } catch (_) {}
      document.body.classList.remove('dragging-part');
      document.body.style.userSelect = '';
      document.body.style.touchAction = '';
      setHoverTarget(null);
      setDragState(null);
      dragCleanupRef.current = null;
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const drop = active ? findDropTargetAt(ev.clientX, ev.clientY, p.kind) : null;
      cleanup();
      if (drop) {
        UI.dragAssign(p.uid, drop.frameId, drop.slot, drop.modIndex);
      }
    };

    const onCancel = (ev: Event) => {
      if ('pointerId' in ev && (ev as PointerEvent).pointerId !== pointerId) return;
      cleanup();
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    gripEl.addEventListener('lostpointercapture', onCancel);
  };

  const quickDropTargets = dragState
    ? frames.flatMap((f: any) => {
        if (dragState.kind === 'cond') return [{ frameId: f.id, slot: 'c', label: `框#${f.id + 1} 条件` }];
        if (dragState.kind === 'branch') return [{ frameId: f.id, slot: 'branch', label: `框#${f.id + 1} 分支` }];
        if (dragState.kind === 'mod') return [{ frameId: f.id, slot: 'mod', label: `框#${f.id + 1} 加装算子` }];
        if (dragState.kind === 'effect') {
          return [
            { frameId: f.id, slot: 'e', label: `框#${f.id + 1} 主效` },
            { frameId: f.id, slot: 'altE', label: `框#${f.id + 1} 副效` },
          ];
        }
        return [{ frameId: f.id, slot: 'n', label: `框#${f.id + 1} 连段` }];
      })
    : [];

  return (
    <div className={activeTab === 'assemble' ? 'fv-scope-verse' : undefined}>
      {!embeddedTab && (
        <div className="mb-4">
          <AospTabs
            value={activeTab}
            onChange={(v) => UI.setTab(v)}
            items={[
              { id: 'assemble', label: '多块语法编排', icon: <Layers size={14} /> },
              ...(inActiveRun
                ? [
                    {
                      id: 'shop',
                      label: '星尘补给站',
                      badge: `${game.crystals || 0}`,
                      icon: <ShoppingBag size={14} />,
                    },
                  ]
                : []),
              { id: 'theme', label: '主题快调', icon: <Palette size={14} /> },
            ]}
          />
        </div>
      )}

      {activeTab === 'assemble' && curFrame && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <AospTabs
              value={assembleMode}
              onChange={(v) => UI.setSubTab?.('assemble', v)}
              items={[
                { id: 'slots', label: '经典槽位', icon: <Layers size={14} /> },
                { id: 'flow', label: '因果织机图', icon: <GitBranch size={14} /> },
              ]}
            />
            <span className="font-insignia text-[11px] tabular-nums" style={{ color: 'var(--md-sys-color-primary)' }}>
              并行运转 {frames.length} / {game.maxFrames || CFG.MAX_FRAMES} 框
            </span>
          </div>

          {assembleMode === 'flow' ? (
            <CombatFlowCanvas
              snapshot={snapshot}
              onSwitchToSlots={() => UI.setSubTab?.('assemble', 'slots')}
            />
          ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Programmable Multi-Slot Rule Frames */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]"
              style={{
                borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
                backgroundColor: 'var(--md-sys-color-surface-container-high)',
              }}
            >
              <span className="font-semibold tabular-nums" style={{ color: 'var(--md-sys-color-primary)' }}>
                并行运转航律：{frames.length} / {game.maxFrames || CFG.MAX_FRAMES} 框
              </span>
              <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                单框初始 8 槽 · 补给与三选一可扩槽＆扩并轨上限
              </span>
            </div>

            {frames.map((f: any) => {
              const c = f.cache;
              const isActiveFrame = sel.frame === f.id;
              const pc = Data.byUid(inv, f.c);
              const pb = Data.byUid(inv, f.branch);
              const pe = Data.byUid(inv, f.e);
              const pa = Data.byUid(inv, f.altE);
              const modUids: string[] = f.mods || [];
              const used = c ? c.used : Data.usedSlots(f);
              const cap = c ? c.cap : f.slotCap;
              const canAddMore = used < cap;
              const optionalCount = (f.branch ? 1 : 0) + (f.altE ? 1 : 0) + modUids.length;

              const renderSlotChip = (
                slotKey: string,
                text: string,
                subColor?: string,
                subLabel?: string,
                modIdx?: number,
                removable?: boolean
              ) => {
                const isSel =
                  isActiveFrame &&
                  sel.slot === slotKey &&
                  (slotKey !== 'mod' || sel.modIndex === modIdx);
                const isHoverDrop =
                  Boolean(dragState) &&
                  hoverTarget?.frameId === f.id &&
                  hoverTarget?.slot === slotKey &&
                  (slotKey !== 'mod' || hoverTarget?.modIndex === modIdx);
                const isCompat = Boolean(dragState) && Data.slotWantsKind(slotKey) === dragState?.kind;
                return (
                  <span
                    key={`${slotKey}-${modIdx ?? 'main'}`}
                    data-drop-frame={f.id}
                    data-drop-slot={slotKey}
                    data-drop-mod={modIdx !== undefined ? String(modIdx) : ''}
                    className="inline-flex items-center gap-1"
                  >
                    <button
                      type="button"
                      onClick={() => UI.setSlot(f.id, slotKey, modIdx)}
                      className="aosp-ripple inline-flex items-center gap-1 px-2.5 py-1 text-[12px] sm:text-[13px] font-medium cursor-pointer transition-all whitespace-nowrap"
                      style={{
                        borderRadius: 'calc(10px * var(--m3e-shape-scale, 1))',
                        transform: isHoverDrop ? 'scale(1.06)' : undefined,
                        backgroundColor: isHoverDrop
                          ? 'var(--md-sys-color-tertiary)'
                          : isSel
                            ? 'var(--md-sys-color-primary)'
                            : 'var(--md-sys-color-surface-container-highest)',
                        color: isHoverDrop
                          ? 'var(--md-sys-color-on-tertiary, var(--m3e-on-filled, #fff))'
                          : isSel
                            ? 'var(--m3e-on-filled, var(--md-sys-color-on-primary))'
                            : 'var(--md-sys-color-on-surface)',
                        border: isHoverDrop
                          ? '2px solid var(--md-sys-color-tertiary)'
                          : isCompat
                            ? '1.5px dashed var(--md-sys-color-primary)'
                            : isSel
                              ? '1.5px solid var(--md-sys-color-primary)'
                              : '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent)',
                      }}
                    >
                      <span>{text}</span>
                      {subLabel && !isSel && !isHoverDrop && (
                        <span className="text-[10px]" style={{ color: subColor }}>
                          ·{subLabel}
                        </span>
                      )}
                    </button>
                    {removable && (
                      <button
                        type="button"
                        aria-label="卸下算子"
                        onClick={() => UI.unequipSlot(f.id, slotKey, modIdx)}
                        className="w-5 h-5 rounded-full inline-flex items-center justify-center cursor-pointer hover:opacity-80"
                        style={{
                          backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                          color: 'var(--md-sys-color-on-surface-variant)',
                        }}
                      >
                        <X size={11} />
                      </button>
                    )}
                  </span>
                );
              };

              return (
                <AospCard
                  key={f.id}
                  variant={isActiveFrame ? 'tonal' : 'filled'}
                  selected={isActiveFrame}
                  className="p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold tabular-nums" style={{ color: 'var(--md-sys-color-primary)' }}>
                        航律框 #{f.id + 1} · {used}/{cap} 槽
                      </span>
                      <span className="text-[10px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                        (初始8 · 升级可无限扩容)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {c?.autopilotReady && (
                        <span className="font-mono-code text-[10px] font-semibold whitespace-nowrap" style={{ color: 'var(--md-sys-color-tertiary)' }}>
                          AUTO巡航共振
                        </span>
                      )}
                      <span className="font-mono-code text-[11px] tabular-nums" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                        {c?.primaryElement ? `「${c.primaryElement.name}」 · ` : ''}
                        ×{(c?.amp || 1).toFixed(2)}
                      </span>
                      {optionalCount > 0 && (
                        <button
                          type="button"
                          onClick={() => UI.unequipAllOptional?.(f.id)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] cursor-pointer hover:opacity-80"
                          style={{ color: 'var(--md-sys-color-tertiary)' }}
                          title="清空本框逻辑分支、算子与副效果，退回空闲库存"
                        >
                          <Eraser size={11} />
                          清空选装
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Interactive multi-block syntax sentence */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[12px] sm:text-[13px] leading-relaxed">
                    <span>当</span>
                    {renderSlotChip('c', Data.label(pc), pc ? Data.tierColor(pc) : undefined, pc ? Data.tierName(pc) : undefined)}
                    {pb
                      ? renderSlotChip('branch', Data.label(pb), Data.tierColor(pb), '分支', undefined, true)
                      : canAddMore && (
                          <button
                            type="button"
                            data-drop-frame={f.id}
                            data-drop-slot="branch"
                            onClick={() => UI.setSlot(f.id, 'branch')}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer whitespace-nowrap transition-transform"
                            style={{
                              borderRadius: 'calc(8px * var(--m3e-shape-scale, 1))',
                              transform:
                                hoverTarget?.frameId === f.id && hoverTarget?.slot === 'branch'
                                  ? 'scale(1.06)'
                                  : undefined,
                              backgroundColor:
                                hoverTarget?.frameId === f.id && hoverTarget?.slot === 'branch'
                                  ? 'var(--md-sys-color-tertiary-container)'
                                  : undefined,
                              border:
                                dragState?.kind === 'branch'
                                  ? '1.5px dashed var(--md-sys-color-primary)'
                                  : '1px dashed var(--md-sys-color-outline)',
                              color:
                                dragState?.kind === 'branch'
                                  ? 'var(--md-sys-color-primary)'
                                  : 'var(--md-sys-color-on-surface-variant)',
                            }}
                          >
                            <Plus size={11} />
                            逻辑分支
                          </button>
                        )}

                    {modUids.map((mu, idx) => {
                      const mp = Data.byUid(inv, mu);
                      const el = mp ? Data.elementOfPart(mp) : null;
                      return renderSlotChip(
                        'mod',
                        Data.label(mp),
                        el ? el.color : Data.tierColor(mp),
                        el ? el.name : Data.tierName(mp),
                        idx,
                        true
                      );
                    })}

                    {canAddMore && (
                      <button
                        type="button"
                        data-drop-frame={f.id}
                        data-drop-slot="mod"
                        onClick={() => UI.setSlot(f.id, 'mod', undefined)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer whitespace-nowrap transition-transform"
                        style={{
                          borderRadius: 'calc(8px * var(--m3e-shape-scale, 1))',
                          transform:
                            hoverTarget?.frameId === f.id && hoverTarget?.slot === 'mod' && hoverTarget?.modIndex === undefined
                              ? 'scale(1.06)'
                              : undefined,
                          backgroundColor:
                            hoverTarget?.frameId === f.id && hoverTarget?.slot === 'mod' && hoverTarget?.modIndex === undefined
                              ? 'var(--md-sys-color-tertiary-container)'
                              : undefined,
                          border: '1px dashed var(--md-sys-color-primary)',
                          color: 'var(--md-sys-color-primary)',
                        }}
                      >
                        <Plus size={11} />
                        成语/元素
                      </button>
                    )}

                    <span>→</span>
                    {renderSlotChip('e', Data.label(pe), pe ? Data.tierColor(pe) : undefined, pe ? Data.tierName(pe) : undefined)}

                    {pa
                      ? renderSlotChip('altE', Data.label(pa), Data.tierColor(pa), '副效', undefined, true)
                      : canAddMore && (
                          <button
                            type="button"
                            data-drop-frame={f.id}
                            data-drop-slot="altE"
                            onClick={() => UI.setSlot(f.id, 'altE')}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer whitespace-nowrap transition-transform"
                            style={{
                              borderRadius: 'calc(8px * var(--m3e-shape-scale, 1))',
                              transform:
                                hoverTarget?.frameId === f.id && hoverTarget?.slot === 'altE'
                                  ? 'scale(1.06)'
                                  : undefined,
                              backgroundColor:
                                hoverTarget?.frameId === f.id && hoverTarget?.slot === 'altE'
                                  ? 'var(--md-sys-color-tertiary-container)'
                                  : undefined,
                              border:
                                dragState?.kind === 'effect'
                                  ? '1.5px dashed var(--md-sys-color-primary)'
                                  : '1px dashed var(--md-sys-color-outline)',
                              color:
                                dragState?.kind === 'effect'
                                  ? 'var(--md-sys-color-primary)'
                                  : 'var(--md-sys-color-on-surface-variant)',
                            }}
                          >
                            <Plus size={11} />
                            副效果
                          </button>
                        )}

                    {renderSlotChip('n', c && c.ready ? `${c.segments} 段` : '—')}
                  </div>

                  {/* Plain-language attribute breakdown */}
                  {c && (
                    <div
                      className="mt-2.5 pt-2 text-[11px] leading-relaxed"
                      style={{
                        color: 'var(--md-sys-color-on-surface-variant)',
                        borderTop:
                          '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 35%, transparent)',
                      }}
                    >
                      {c.ready && (
                        <div className="font-mono-code tabular-nums flex flex-wrap gap-x-3 gap-y-0.5 mb-1">
                          <span>
                            阈值{' '}
                            <b style={{ color: 'var(--md-sys-color-on-surface)' }}>
                              {c.threshold}
                              {c.cond.kind === 'clock' ? '秒' : '次'}
                            </b>
                          </span>
                          <span>
                            单段强度{' '}
                            <b style={{ color: 'var(--md-sys-color-on-surface)' }}>
                              {c.effect.ratio ? `${(c.power * 100).toFixed(0)}%` : c.power.toFixed(1)}
                            </b>
                          </span>
                          <span>已释放 {f.fires} 轮</span>
                          {c.formDef && (
                            <span style={{ color: 'var(--md-sys-color-primary)' }}>
                              {c.formDef.label}{c.lineRule ? ` · ${c.lineRule}` : ''}
                            </span>
                          )}
                        </div>
                      )}
                      <div>{c.attrSummary}</div>
                    </div>
                  )}
                </AospCard>
              );
            })}
          </div>

          {/* Right: Humanized Organized Part Picker */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <AospCard variant="outlined" className="p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div>
                  <div className="text-[14px] font-semibold">
                    框 #{curFrame.id + 1} · {slotActionLabel}
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                    按状态分组（本框 → 空闲可用 → 他框占用）· 重复词条带副本号 #1/#2
                  </div>
                </div>
                <span className="font-mono-code text-[11px] tabular-nums" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  空闲 {freeCount} / 同类 {organizedAll.length} · 总库 {inv.parts.length}/{CFG.INV_LIMIT}
                </span>
              </div>

              <div className="mb-2.5 overflow-x-auto aosp-scroll">
                <AospButtonGroup
                  size="sm"
                  value={sel.slot === 'altE' ? 'altE' : sel.slot}
                  onChange={(v) => UI.setSlot(curFrame.id, v, undefined)}
                  options={[
                    { value: 'c', label: '条件' },
                    { value: 'branch', label: '分支' },
                    { value: 'mod', label: '成语/元素' },
                    { value: 'e', label: '主效果' },
                    { value: 'altE', label: '副效果' },
                    { value: 'n', label: '次数' },
                  ]}
                />
              </div>

              {/* Search & Filter Toolbar */}
              <div className="flex flex-wrap items-center gap-2 mb-2.5">
                <div
                  className="flex-1 min-w-[150px] flex items-center gap-1.5 px-2.5 py-1.5"
                  style={{
                    borderRadius: 'calc(10px * var(--m3e-shape-scale, 1))',
                    backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                    border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent)',
                  }}
                >
                  <Search size={13} style={{ color: 'var(--md-sys-color-on-surface-variant)' }} />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜索词条名称 / 效果…"
                    className="w-full bg-transparent text-[12px] focus:outline-none"
                    style={{ color: 'var(--md-sys-color-on-surface)' }}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="cursor-pointer opacity-70 hover:opacity-100"
                      aria-label="清除搜索"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                <AospButton
                  variant={onlyFree ? 'filled' : 'outlined'}
                  size="xs"
                  onClick={() => setOnlyFree((v) => !v)}
                >
                  {onlyFree ? `仅看空闲 (${freeCount})` : `只看空闲 (${freeCount})`}
                </AospButton>
              </div>

              {(wantKind === 'mod' || wantKind === 'effect') && (
                <div className="mb-2.5 overflow-x-auto aosp-scroll">
                  <AospButtonGroup
                    size="sm"
                    value={elemFilter}
                    onChange={(v) => setElemFilter(v as any)}
                    options={[
                      { value: 'all', label: '全元素' },
                      { value: 'frost', label: '寒霜' },
                      { value: 'ember', label: '炽焰' },
                      { value: 'volt', label: '紫电' },
                      { value: 'tide', label: '沧溟' },
                      { value: 'astral', label: '太曜' },
                      { value: 'none', label: '纯律令' },
                    ]}
                  />
                </div>
              )}

              <AssemblerScrollArea embedded={!!embeddedTab} modalCls="max-h-[340px] pr-0.5">
                <div className="grid grid-cols-1 gap-2">
                  {filteredItems.length === 0 && (
                    <div className="p-4 text-center text-[12px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                      {onlyFree
                        ? '当前筛选下没有空闲词条，可关闭「仅看空闲」与其他框互换，或在补给站购入。'
                        : '当前筛选暂无匹配部件。'}
                    </div>
                  )}
                  {filteredItems.map((item: any) => {
                    const p = item.part;
                    const el = Data.elementOfPart(p);
                    const vf = Data.formOfPart ? Data.formOfPart(p) : null;
                    const pd = Data.defOf ? Data.defOf(p) : null;
                    const isHere = item.status === 'thisSlot';
                    const isSameFrameOther = item.status === 'thisFrame';
                    const isOtherFrame = item.status === 'otherFrame';
                    const isFree = item.status === 'free';

                    const actionHint = isHere
                      ? '当前槽位已装'
                      : isSameFrameOther
                        ? '本框已装（点击互换/调整）'
                        : isOtherFrame
                          ? `点击与 ${item.locationText} 互换`
                          : sel.slot === 'mod' && sel.modIndex === undefined
                            ? '空闲可用 · 点击即加装'
                            : '空闲可用 · 点击即装入';

                    return (
                      <div
                        key={p.uid}
                        onClick={() => !isHere && UI.equipPart(p.uid)}
                        className="aosp-ripple relative flex items-stretch justify-between gap-2 p-2.5 cursor-pointer transition-colors"
                        style={{
                          borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
                          opacity: isOtherFrame ? 0.78 : 1,
                          backgroundColor: isHere
                            ? 'var(--md-sys-color-primary-container)'
                            : isFree
                              ? 'var(--md-sys-color-surface-container-highest)'
                              : 'var(--md-sys-color-surface-container)',
                          border: isHere
                            ? '1.5px solid var(--md-sys-color-primary)'
                            : isFree
                              ? '1px solid color-mix(in srgb, var(--md-sys-color-primary) 35%, transparent)'
                              : '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent)',
                        }}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold truncate" style={{ color: Data.tierColor(p) }}>
                              {Data.label(p)}
                              {item.copyTotal > 1 && (
                                <span
                                  className="ml-1.5 font-mono-code text-[11px] font-normal tabular-nums"
                                  style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                                >
                                  #{item.copyIndex}/{item.copyTotal}
                                </span>
                              )}
                              {vf && (
                                <span
                                  className="ml-1.5 text-[10px] font-mono-code font-medium"
                                  style={{ color: 'var(--md-sys-color-primary)' }}
                                >
                                  [{vf.label}{pd?.lineRule ? `·${pd.lineRule}` : ''}]
                                </span>
                              )}
                              {el && (
                                <span className="ml-1.5 text-[11px] font-medium" style={{ color: el.color }}>
                                  · {el.label}
                                </span>
                              )}
                            </span>
                            <span
                              className="font-mono-code text-[11px] shrink-0 font-medium tabular-nums"
                              style={{
                                color: isHere
                                  ? 'var(--md-sys-color-primary)'
                                  : isFree
                                    ? 'var(--md-sys-color-tertiary)'
                                    : 'var(--md-sys-color-on-surface-variant)',
                              }}
                            >
                              {Data.tierName(p)} · {item.locationText}
                            </span>
                          </div>
                          <div className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--md-sys-color-on-surface)' }}>
                            {Data.desc(p)}
                          </div>
                          <div
                            className="flex items-start gap-1 text-[11px] mt-1 leading-snug"
                            style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                          >
                            <Info size={12} className="shrink-0 mt-0.5" style={{ color: 'var(--md-sys-color-primary)' }} />
                            <span>{Data.attrNote(p)}</span>
                          </div>
                          <div
                            className="text-[10px] mt-1 font-medium"
                            style={{
                              color: isHere
                                ? 'var(--md-sys-color-primary)'
                                : isFree
                                  ? 'var(--md-sys-color-tertiary)'
                                  : 'var(--md-sys-color-on-surface-variant)',
                            }}
                          >
                            {actionHint}
                          </div>
                        </div>

                        <button
                          type="button"
                          title="按住拖拽至任意槽位或底部快捷投放坞"
                          aria-label={`拖拽 ${Data.label(p)}`}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => startDrag(e, p)}
                          className="w-11 min-h-11 flex items-center justify-center shrink-0 cursor-grab active:cursor-grabbing opacity-80 hover:opacity-100 select-none"
                          style={{
                            touchAction: 'none',
                            borderRadius: 'calc(10px * var(--m3e-shape-scale, 1))',
                            backgroundColor: 'var(--md-sys-color-surface-container-low)',
                            color: 'var(--md-sys-color-on-surface-variant)',
                          }}
                        >
                          <GripVertical size={18} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </AssemblerScrollArea>
            </AospCard>
          </div>
        </div>
          )}
        </div>
      )}

      {activeTab === 'shop' && !inActiveRun && (
        <AospCard variant="tonal" className="p-5 flex flex-col items-start gap-3">
          <div className="text-[15px] font-semibold">星尘行商仅在航程进行中开放</div>
          <div className="text-[12px] leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
            启航进入星章或无尽航程后，即可在航程中呼出行商消耗星尘购入词条、扩容与补给。
          </div>
          <AospButton variant="filled" size="sm" onClick={() => UI.navigate('campaign')}>
            前往星路启航
          </AospButton>
        </AospCard>
      )}

      {activeTab === 'shop' && inActiveRun && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <span>
                持有星尘{' '}
                <b className="font-mono-code tabular-nums" style={{ color: 'var(--md-sys-color-tertiary)' }}>
                  {game.crystals || 0}
                </b>
              </span>
              <span style={{ color: 'var(--md-sys-color-outline)' }}>·</span>
              <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                已刷新 {game.refreshCount || 0} 次 (×{(1 + CFG.BALANCE.refreshRate * (game.refreshCount || 0)).toFixed(2)})
              </span>
              <span style={{ color: 'var(--md-sys-color-outline)' }}>·</span>
              <span className="font-mono-code tabular-nums" style={{ color: 'var(--md-sys-color-primary)' }}>
                并行框 {frames.length}/{game.maxFrames || CFG.MAX_FRAMES}
              </span>
            </div>
            <AospButton variant="tonal" size="sm" icon={<RefreshCw size={14} />} onClick={() => UI.refreshShop()}>
              刷新 ({game.refreshPrice ? game.refreshPrice() : 8} 星尘)
            </AospButton>
          </div>

          {(() => {
            const pct = game.player?.pct || {};
            const activeStats = (CFG.PCT_UPGRADES || [])
              .map((spec: any) => {
                const v = Math.round((pct[spec.key] || 0) * 100);
                return v > 0 ? `${spec.sub} ${spec.key === 'dashCdr' ? '-' : '+'}${v}%` : null;
              })
              .filter(Boolean);
            if (!activeStats.length) return null;
            return (
              <div
                className="px-3 py-2 text-[11px] font-mono-code tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1"
                style={{
                  borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
                  backgroundColor: 'var(--md-sys-color-surface-container-high)',
                  color: 'var(--md-sys-color-primary)',
                }}
              >
                <span className="font-semibold">当前百分比谐振：</span>
                {activeStats.map((txt: string, i: number) => (
                  <span key={i} style={{ color: 'var(--md-sys-color-on-surface)' }}>
                    {txt}
                  </span>
                ))}
              </div>
            );
          })()}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {(game.shop || []).map((it: any, idx: number) => {
              const afford = (game.crystals || 0) >= it.price;
              const isHighlight = it.styleTag === 'pct' || it.styleTag === 'pct_dual' || it.styleTag === 'arch' || it.styleTag === 'mystery' || it.styleTag === 'synergy';
              return (
                <AospCard
                  key={idx}
                  variant={isHighlight ? 'tonal' : 'filled'}
                  className="p-3.5 flex flex-col justify-between gap-3"
                  style={{
                    border: (it.styleTag === 'pct' || it.styleTag === 'pct_dual')
                      ? `1px solid color-mix(in srgb, ${it.color || 'var(--md-sys-color-primary)'} 52%, transparent)`
                      : undefined,
                  }}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[11px] font-mono-code" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                        {it.kindLabel}
                      </div>
                      {it.badge && (
                        <span
                          className="font-mono-code text-[12px] font-bold tabular-nums shrink-0"
                          style={{ color: it.color || 'var(--md-sys-color-primary)' }}
                        >
                          {it.badge}
                        </span>
                      )}
                    </div>
                    <div className="text-[15px] font-semibold mt-0.5" style={{ color: it.color }}>
                      {it.label}
                    </div>
                    <div className="text-[12px] mt-1 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                      {it.desc}
                    </div>
                  </div>
                  <AospButton
                    variant={afford ? 'filled' : 'outlined'}
                    size="sm"
                    disabled={!afford}
                    onClick={() => UI.buyItem(idx)}
                    className="w-full"
                  >
                    {it.price} 星尘购买
                  </AospButton>
                </AospCard>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'theme' && Theme && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <AospCard variant="filled" className="p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="text-[14px] font-semibold">Material You 种子与四象限预览</div>
              <span className="font-mono-code text-[12px]" style={{ color: 'var(--md-sys-color-primary)' }}>
                {theme.seedHex}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {seedEntries.map(([key, meta]: [string, any]) => {
                const hex = meta.hex || (key === 'custom' && theme.customHex) || theme.seedHex;
                const pv = Theme.preview(hex, theme.style, theme.dark);
                const cols: [string, string, string, string] = pv
                  ? pv.active
                  : aospPreviewFallback(theme.seedHex, FW);
                return (
                  <AospColorOptionTile
                    key={key}
                    colors={cols}
                    label={meta.label}
                    selected={theme.seed === key}
                    size={44}
                    onClick={() => Theme.set({ seed: key }, true)}
                  />
                );
              })}
            </div>
            <div>
              <div className="text-[12px] mb-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                HCT 色相旋转 ({Math.round(theme.hueShift)}°)
              </div>
              <AospSlider
                value={Math.round(theme.hueShift)}
                min={0}
                max={359}
                step={1}
                formatValue={(v) => `${v}°`}
                onChange={(v) => Theme.setHueShift(v)}
              />
            </div>
          </AospCard>

          <AospCard variant="filled" className="p-4 flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-3">
              <div className="text-[14px] font-semibold">配色算法与系统开关</div>
              <AospButtonGroup
                size="sm"
                value={theme.style}
                onChange={(v) => Theme.set({ style: v }, true)}
                options={stylesList.map((k) => ({
                  value: k,
                  label: Theme.STYLE_SHORT[k] || k,
                }))}
              />
              <div className="flex items-center justify-between py-1">
                <span className="text-[13px]">深色表面 (Tone 6 / 98)</span>
                <AospSwitch checked={theme.dark} onChange={(v) => Theme.set({ dark: v, followSystem: false }, true)} />
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-[13px]">Monochrome 单色主题</span>
                <AospSwitch checked={theme.monochrome} onChange={(v) => Theme.set({ monochrome: v }, true)} />
              </div>
            </div>
            <AospButton variant="tonal" size="sm" icon={<SlidersHorizontal size={15} />} onClick={() => UI.openSettings()}>
              打开壁纸取色 / 动效缩放 / 存档导入导出
            </AospButton>
          </AospCard>
        </div>
      )}

      {/* Portal Drag Ghost + Touch Quick Drop Dock directly on document.body (avoids transform containing-block offset) */}
      {dragState &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed left-1/2 bottom-3 -translate-x-1/2 z-[9998] w-[min(94vw,680px)] px-3 py-2.5 shadow-2xl"
              style={{
                borderRadius: 'calc(18px * var(--m3e-shape-scale, 1))',
                backgroundColor: 'var(--md-sys-color-surface-container-high)',
                border: '1.5px solid var(--md-sys-color-primary)',
                backdropFilter: 'blur(12px)',
              }}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-medium mb-2" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                <ArrowDownToLine size={13} style={{ color: 'var(--md-sys-color-primary)' }} />
                <span>拖放至下方任意兼容航律槽（松手即装入）：</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickDropTargets.map((qt: any) => {
                  const isHov = hoverTarget?.frameId === qt.frameId && hoverTarget?.slot === qt.slot;
                  return (
                    <div
                      key={`${qt.frameId}-${qt.slot}`}
                      data-drop-frame={qt.frameId}
                      data-drop-slot={qt.slot}
                      className="min-h-11 px-3 py-2 flex items-center justify-center text-[12px] font-semibold whitespace-nowrap transition-transform"
                      style={{
                        borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
                        transform: isHov ? 'scale(1.06)' : undefined,
                        backgroundColor: isHov
                          ? 'var(--md-sys-color-primary)'
                          : 'var(--md-sys-color-surface-container-highest)',
                        color: isHov
                          ? 'var(--m3e-on-filled, var(--md-sys-color-on-primary))'
                          : 'var(--md-sys-color-on-surface)',
                        border: isHov
                          ? '1.5px solid var(--md-sys-color-primary)'
                          : '1px dashed var(--md-sys-color-outline)',
                      }}
                    >
                      {qt.label}
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              className="fixed z-[9999] pointer-events-none px-3.5 py-2 text-[13px] font-semibold shadow-2xl whitespace-nowrap"
              style={{
                left: dragState.x,
                top: dragState.y,
                transform: 'translate(-50%, -130%)',
                borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
                backgroundColor: 'var(--md-sys-color-primary)',
                color: 'var(--m3e-on-filled, var(--md-sys-color-on-primary))',
                border: `1.5px solid ${dragState.color}`,
              }}
            >
              {dragState.label}
            </div>
          </>,
          document.body
        )}
    </div>
  );
};
