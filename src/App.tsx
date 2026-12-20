import React, { useEffect, useState } from 'react';
import { AospSnackbarStack } from './aosp';
import { HudOverlay } from './components/HudOverlay';
import { GameModals } from './components/GameModals';
import { SettingsModal } from './components/SettingsModal';
import { InterludeOverlay } from './components/InterludeOverlay';
import { CinematicLayer } from './components/CinematicLayer';

function readUiSnapshot() {
  const FW = (window as any).FW;
  if (FW && FW.UI && FW.UI.getSnapshot) {
    return FW.UI.getSnapshot();
  }
  return {
    version: 0,
    modal: 'start',
    started: false,
    over: false,
    victory: false,
    paused: true,
    hasSave: false,
    newBest: false,
    muted: false,
    endlessUnlocked: false,
    clearedVol1: 0,
    shipName: '',
    shipMotto: '一苇渡星海',
    dialogue: null,
    nodeTransition: null,
    interlude: null,
    navSubTab: { assemble: 'slots', campaign: 'cards', codex: 'lore', meta: 'talents', theme: 'color' },
    hud: {
      time: 0,
      timeFmt: '00:00',
      mode: 'campaign',
      stageTitle: '',
      stageTargetTime: 0,
      nodeIndex: 0,
      nodeCount: 0,
      nodeLabel: '',
      nodeObjective: '',
      nodeProg: 0,
      shipName: '',
      shipMotto: '',
      infusedElem: null,
      infusedShots: 0,
      autopilot: { active: false, available: false, phase: 'IDLE', mode: 'combat' },
      commBar: null,
      tutorial: { active: false, step: 0, skipped: false },
      kills: 0,
      bossDown: 0,
      reactions: 0,
      score: 0,
      best: 0,
      crystals: 0,
      emblems: 0,
      biome: '外缘星门·青锚带',
      pos: '0, 0',
      hp: 100,
      hpMax: 100,
      shield: 0,
      shieldMax: 85,
      dashCd: 0,
      dashCdMax: 2.4,
      maxFrames: 6,
      pct: {},
      nextBossFmt: '01:15',
      nextBossProg: 0,
      bossPending: 0,
      lastConversion: '',
      items: [],
      frames: [],
    },
    logs: [],
    toasts: [],
    sel: { frame: 0, slot: 'c', modIndex: undefined },
    tab: 'assemble',
    meta: null,
    game: (FW && FW.Game) || {},
  };
}

export default function App() {
  const [snapshot, setSnapshot] = useState(readUiSnapshot);

  useEffect(() => {
    const FW = (window as any).FW;
    let unsub: (() => void) | undefined;
    if (FW && FW.UI && FW.UI.subscribe) {
      unsub = FW.UI.subscribe((next: any) => setSnapshot(next));
    }
    if (FW && FW.boot) {
      FW.boot();
      setSnapshot(readUiSnapshot());
    }
    return () => {
      if (unsub) unsub();
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div id="wallpaperLayer" aria-hidden="true" />
      <canvas id="game" className="fixed inset-0 z-10 block w-full h-full" />

      <HudOverlay snapshot={snapshot} />
      <InterludeOverlay snapshot={snapshot} />
      <CinematicLayer snapshot={snapshot} />
      <GameModals snapshot={snapshot} />
      <SettingsModal
        open={snapshot.modal === 'settings'}
        onClose={() => (window as any).FW?.UI?.closeModal()}
      />
      <AospSnackbarStack items={snapshot.toasts || []} />
    </div>
  );
}
