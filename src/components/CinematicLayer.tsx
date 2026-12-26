import React, { useEffect, useRef, useState } from 'react';
import { useAospTheme } from '../aosp/tokens/aospTokens';

export interface CinematicCue {
  kind: 'gate' | 'phase' | 'residue' | 'shatter' | 'node' | 'settle' | 'linger';
  latin?: string;
  title?: string;
  verse?: string;
  sub?: string;
  duration: number;
}

const BASE_MS: Record<CinematicCue['kind'], number> = {
  gate: 2200, phase: 1500, residue: 1100, shatter: 1000, node: 1350, settle: 1600, linger: 4200,
};

const ACCENT: Record<CinematicCue['kind'], string> = {
  gate: 'var(--md-sys-color-primary)',
  phase: 'var(--md-sys-color-tertiary)',
  residue: 'var(--md-sys-color-secondary)',
  shatter: 'var(--md-sys-color-error, var(--md-sys-color-tertiary))',
  node: 'var(--md-sys-color-primary)',
  settle: 'var(--md-sys-color-tertiary)',
  linger: 'var(--md-sys-color-primary)',
};

/** 只把已经发生的情节状态变成一段过程；文案全部取自既有 CFG / snapshot。 */
export function deriveCues(snapshot: any, prev: any): CinematicCue[] {
  const FW = (window as any).FW || {};
  const CFG = FW.CFG;
  const out: CinematicCue[] = [];
  const hud = snapshot.hud || {};
  const pHud = prev?.hud || {};
  const inter = snapshot.interlude;

  // 章节出航：星卷标题牌（文案来自 STAGES 定义）
  if (hud.stageTitle && hud.stageTitle !== pHud.stageTitle && CFG?.STAGES) {
    const st = CFG.STAGES.find((x: any) => x.title === hud.stageTitle);
    if (st) out.push({
      kind: 'gate', latin: st.latin, title: st.title, verse: st.verse,
      duration: BASE_MS.gate,
    });
  }

  // 幕间短刻：相变 / 余波 / 碎阀 / 航章前奏，与既有 tone 同拍
  if (inter && inter.stamp !== prev?.interlude?.stamp) {
    const tone = inter.tone;
    const map: Record<string, CinematicCue['kind']> = {
      flowing: 'phase', blazing: 'phase', residue: 'residue', shatter: 'shatter', gate: 'gate',
    };
    const k = map[tone] || 'phase';
    if (k !== 'gate' || !out.some(c => c.kind === 'gate')) {
      out.push({
        kind: k, latin: inter.latin, title: inter.title, verse: inter.verse, sub: inter.sub,
        duration: BASE_MS[k],
      });
    }
  }

  // 航段交接：prevLabel → nextLabel，只做呈现，不改推进逻辑
  const nt = snapshot.nodeTransition;
  if (nt && nt !== prev?.nodeTransition) {
    out.push({
      kind: 'node', latin: 'TRANSITUS', title: nt.nextLabel,
      sub: `${nt.prevLabel} → ${nt.nextLabel} · ${nt.progress}`,
      duration: BASE_MS.node,
    });
  }

  // 结算勒石：碑铭分层刻入的背景光
  if (snapshot.modal === 'over' && prev?.modal !== 'over') {
    out.push({ kind: 'settle', latin: 'STELA FINIS', duration: BASE_MS.settle });
  }
  return out;
}

export const CinematicLayer: React.FC<{ snapshot: any }> = ({ snapshot }) => {
  const theme = useAospTheme();
  const [cue, setCue] = useState<(CinematicCue & { stamp: number }) | null>(null);
  const prev = useRef<any>(null);
  const timer = useRef<number | null>(null);
  const enabled = theme.cinematic && !document.body.classList.contains('reduced');

  useEffect(() => {
    const C = (window as any).FW?.Cinematic;
    if (!C) return;
    return C.subscribe((c: any) => setCue(c));
  }, []);

  useEffect(() => {
    const C = (window as any).FW?.Cinematic;
    if (!C || !enabled) { prev.current = snapshot; return; }
    const cues = deriveCues(snapshot, prev.current);
    prev.current = snapshot;
    if (cues.length) C.publish(cues[0]);
  }, [snapshot, enabled]);

  useEffect(() => {
    const C = (window as any).FW?.Cinematic;
    if (!cue || !C) return;
    const ms = cue.duration * (theme.motionScale || 1);
    if (timer.current) clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { C.finish(); timer.current = null; }, ms);
    return () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  }, [cue, theme.motionScale]);

  useEffect(() => {
    if (!enabled && cue) (window as any).FW?.Cinematic?.finish();
  }, [enabled]);

  const accent = cue ? ACCENT[cue.kind] : 'var(--md-sys-color-primary)';

  return (
    <div className="cine-layer" data-cine-active={cue ? 'true' : 'false'}
      data-cine-kind={cue?.kind || ''} data-cine-enabled={enabled ? 'true' : 'false'}
      style={{ ['--cine-accent' as any]: accent, ['--cine-dur' as any]: `${(cue?.duration || 1) * (theme.motionScale || 1)}ms` }}>
      {cue && cue.kind === 'linger' ? (
        <div className="cine-linger" key={cue.stamp} data-cine-anim="true" role="status" aria-live="polite">
          {cue.latin && <div className="cine-latin" data-cine-anim="true" data-cine-step="1">{cue.latin}</div>}
          {cue.verse && <div className="text-[13px] leading-relaxed mt-1" style={{ color: 'var(--md-sys-color-on-surface)' }} data-cine-anim="true" data-cine-step="2">{cue.verse}</div>}
          {cue.sub && <div className="cine-sub" data-cine-anim="true" data-cine-step="3">{cue.sub}</div>}
        </div>
      ) : cue && (
        <div className="cine-stage" key={cue.stamp} data-cine-anim="true">
          <div className="cine-halo" data-cine-anim="true" />
          <div className="cine-ring" data-cine-anim="true" />
          <div className="cine-plate" data-cine-anim="true">
            {cue.latin && <div className="cine-latin" data-cine-anim="true" data-cine-step="1">{cue.latin}</div>}
            {cue.title && <div className="cine-title" data-cine-anim="true" data-cine-step="2">{cue.title}</div>}
            {cue.verse && <div className="cine-verse" data-cine-anim="true" data-cine-step="3">「{cue.verse}」</div>}
            {cue.sub && <div className="cine-sub" data-cine-anim="true" data-cine-step="4">{cue.sub}</div>}
          </div>
        </div>
      )}
    </div>
  );
};
