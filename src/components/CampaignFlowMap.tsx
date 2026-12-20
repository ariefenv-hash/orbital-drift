import React, { useMemo, useState } from 'react';
import { Compass, Lock, Play, Sparkles, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { AospButton, AospCard } from '../aosp';

export interface CampaignFlowMapProps {
  snapshot: any;
}

export const CampaignFlowMap: React.FC<CampaignFlowMapProps> = ({ snapshot }) => {
  const FW = (window as any).FW || {};
  const CFG = FW.CFG;
  const Meta = FW.Meta;
  const UI = FW.UI;

  const [zoom, setZoom] = useState(1);
  const [selectedId, setSelectedId] = useState<string>('s1_n1');

  const metaState = snapshot.meta || Meta?.state || {};
  const clearedMap: Record<string, any> = metaState?.stagesCleared || {};
  const clearedCount = snapshot.clearedVol1 ?? Object.keys(clearedMap).length;
  const endlessUnlocked = Boolean(snapshot.endlessUnlocked);

  const graph = CFG?.CAMPAIGN_FLOW_GRAPHS?.vol1_main;
  const kindsMap: Record<string, any> = CFG?.CAMPAIGN_FLOW_KINDS || {};

  const nodeMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const n of graph?.nodes || []) map.set(n.id, n);
    return map;
  }, [graph]);

  if (!CFG || !graph || !UI) return null;

  const activeNode = nodeMap.get(selectedId) || graph.nodes[0];
  const stageDef = activeNode?.stageId ? CFG.stageDef(activeNode.stageId) : null;
  const stageNodeDef =
    stageDef && activeNode?.nodeId
      ? (stageDef.nodes || []).find((x: any) => x.id === activeNode.nodeId)
      : null;
  const motifDef = activeNode?.motifId && CFG.vol2Motif ? CFG.vol2Motif(activeNode.motifId) : null;

  const W = 128;
  const H = 36;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-display text-[15px] font-bold">{graph.title}</div>
          <div className="text-[11px] font-body-role" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
            {graph.desc}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <AospButton
            variant="icon"
            size="xs"
            aria-label="缩小星图"
            icon={<ZoomOut size={14} />}
            onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.1).toFixed(2)))}
          />
          <span className="font-insignia text-[11px] tabular-nums">{Math.round(zoom * 100)}%</span>
          <AospButton
            variant="icon"
            size="xs"
            aria-label="放大星图"
            icon={<ZoomIn size={14} />}
            onClick={() => setZoom((z) => Math.min(1.3, +(z + 0.1).toFixed(2)))}
          />
          <AospButton
            variant="icon"
            size="xs"
            aria-label="重置缩放"
            icon={<RotateCcw size={13} />}
            onClick={() => setZoom(1)}
          />
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-2 text-[10px] font-insignia">
        {Object.values(kindsMap).map((k: any) => (
          <span
            key={k.id}
            className="inline-flex items-center gap-1 px-2 py-0.5"
            style={{
              borderRadius: '8px',
              backgroundColor: 'var(--md-sys-color-surface-container-highest)',
              color: k.color,
            }}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: k.color }} />
            {k.label}
          </span>
        ))}
      </div>

      <AospCard
        variant="filled"
        className="p-2 overflow-hidden"
        style={{
          border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent)',
        }}
      >
        <div
          className="w-full overflow-auto aosp-scroll"
          style={{
            borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
            backgroundColor: 'var(--md-sys-color-surface-container-lowest)',
          }}
        >
          <svg
            viewBox="0 0 1320 710"
            className="w-full min-w-[780px] h-[340px] sm:h-[390px] select-none"
          >
            <g transform={`scale(${zoom})`}>
              {/* Vol I Chapter Row Labels */}
              {CFG.STAGES.filter((st: any) => (st.vol || 1) === 1).map((st: any, idx: number) => (
                <text
                  key={st.id}
                  x="16"
                  y={102 + idx * 110}
                  fontSize="11"
                  fontWeight="700"
                  fill={clearedMap[st.id] ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-on-surface-variant)'}
                >
                  C0{st.order}
                </text>
              ))}

              {/* Edges */}
              {(graph.edges || []).map((ed: any) => {
                const a = nodeMap.get(ed.from);
                const b = nodeMap.get(ed.to);
                if (!a || !b) return null;
                const x1 = a.x + W;
                const y1 = a.y + H / 2;
                const x2 = b.x;
                const y2 = b.y + H / 2;
                const mx = (x1 + x2) / 2;
                const isCrossRow = Math.abs(a.y - b.y) > 40;
                const d = isCrossRow
                  ? `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
                  : `M ${x1} ${y1} L ${x2} ${y2}`;
                return (
                  <g key={ed.id} data-cine-anim="true" data-cine-edge={ed.id}>
                    <path
                      d={d}
                      fill="none"
                      stroke={ed.from === 'gate_vol1_seal' ? 'var(--md-sys-color-tertiary)' : 'var(--md-sys-color-outline)'}
                      strokeOpacity={ed.from === 'gate_vol1_seal' ? 0.85 : 0.45}
                      strokeWidth="1.6"
                      strokeDasharray={isCrossRow ? '4 4' : undefined}
                    />
                    {ed.label && (
                      <text
                        x={mx}
                        y={(y1 + y2) / 2 - 5}
                        textAnchor="middle"
                        fontSize="9.5"
                        fill="var(--md-sys-color-tertiary)"
                      >
                        {ed.label}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Nodes */}
              {(graph.nodes || []).map((nd: any) => {
                const k = kindsMap[nd.kind] || { color: '#7FE3F5' };
                const isSelected = activeNode?.id === nd.id;
                const isCleared = nd.stageId ? Boolean(clearedMap[nd.stageId]) : false;
                const gateOpen = nd.kind === 'gateway' ? endlessUnlocked : true;
                return (
                  <g
                    key={nd.id}
                    transform={`translate(${nd.x}, ${nd.y})`}
                    onClick={() => setSelectedId(nd.id)}
                    className="cursor-pointer"
                    data-cine-anim="true" data-cine-node={nd.id} data-cine-cleared={isCleared ? 'true' : 'false'}
                  >
                    <rect
                      width={W}
                      height={H}
                      rx="9"
                      fill={
                        isSelected
                          ? 'var(--md-sys-color-secondary-container)'
                          : isCleared
                            ? 'var(--md-sys-color-surface-container-highest)'
                            : 'var(--md-sys-color-surface-container-high)'
                      }
                      stroke={isSelected ? 'var(--md-sys-color-primary)' : k.color}
                      strokeWidth={isSelected ? 2.2 : 1.2}
                      strokeDasharray={nd.motifId && !endlessUnlocked ? '3 3' : undefined}
                    />
                    <circle cx="11" cy={H / 2} r="3.5" fill={gateOpen ? k.color : 'var(--md-sys-color-outline)'} />
                    <text
                      x="20"
                      y={H / 2 + 4}
                      fontSize="10.5"
                      fontWeight={isSelected ? '700' : '500'}
                      fill="var(--md-sys-color-on-surface)"
                    >
                      {nd.label.length > 10 ? nd.label.slice(0, 10) + '…' : nd.label}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      </AospCard>

      {/* Node Inspector */}
      {activeNode && (
        <AospCard variant="tonal" className="p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-[220px]">
            <div className="flex items-center gap-2">
              <Compass size={15} style={{ color: kindsMap[activeNode.kind]?.color || 'var(--md-sys-color-primary)' }} />
              <span className="font-display text-[15px] font-bold">{activeNode.label}</span>
              <span className="font-insignia text-[11px]" style={{ color: 'var(--md-sys-color-tertiary)' }}>
                {kindsMap[activeNode.kind]?.label}
              </span>
            </div>

            {stageNodeDef && (
              <div className="text-[12px] mt-1 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                <b>{stageDef.title}</b> · {stageNodeDef.objective}
                {stageNodeDef.comm ? ` —— “${stageNodeDef.comm}”` : ''}
              </div>
            )}

            {activeNode.kind === 'slip' && stageDef?.clueReward && (
              <div className="text-[12px] mt-1 font-archive" style={{ color: 'var(--md-sys-color-on-surface)' }}>
                {stageDef.clueReward.freq}：{stageDef.clueReward.verse}（{stageDef.clueReward.note}）
              </div>
            )}

            {activeNode.kind === 'gateway' && (
              <div className="text-[12px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                星门无尽门禁条件：<code className="font-mono-code">clearedStages &gt;= 6</code>（当前进度 {clearedCount}/6 章）
              </div>
            )}

            {motifDef && (
              <div className="text-[12px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                <span className="font-semibold" style={{ color: motifDef.color }}>{motifDef.name}</span>（{motifDef.latin}）：{motifDef.desc}
              </div>
            )}

            {!stageNodeDef && activeNode.kind !== 'slip' && activeNode.kind !== 'gateway' && !motifDef && (
              <div className="text-[12px] mt-1" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                通关第一星卷全六章后，零号出港礁黄旗升起，随即解锁第二星卷《悬臂之外》六重机制母题。
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {stageDef && (
              <AospButton
                variant={stageDef.vol === 2 && !endlessUnlocked ? 'outlined' : 'filled'}
                size="sm"
                icon={stageDef.vol === 2 && !endlessUnlocked ? <Lock size={14} /> : <Play size={14} />}
                onClick={() => {
                  if (stageDef.vol === 2 && !endlessUnlocked) {
                    UI.toast(`需先通第一星卷六章（${clearedCount}/6）方能开启第二星卷`);
                    return;
                  }
                  UI.start({ mode: 'campaign', stageId: stageDef.id });
                }}
              >
                {stageDef.vol === 2 && !endlessUnlocked ? `暂锁 (${clearedCount}/6)` : `出航 ${stageDef.title.split('·')[0]}`}
              </AospButton>
            )}
            {motifDef && (
              <AospButton
                variant={endlessUnlocked ? 'filled' : 'outlined'}
                size="sm"
                icon={endlessUnlocked ? <Sparkles size={14} /> : <Lock size={14} />}
                onClick={() => {
                  if (endlessUnlocked) UI.start({ mode: 'endless', sectorMotif: motifDef.id });
                  else UI.toast(`需先通第一星卷六章（${clearedCount}/6）方能携母题启航`);
                }}
              >
                {endlessUnlocked ? '以此母题出航' : `暂锁 (${clearedCount}/6)`}
              </AospButton>
            )}
          </div>
        </AospCard>
      )}
    </div>
  );
};
