/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { EndModal } from './components/EndModal';
import { HudOverlay } from './components/HudOverlay';
import { IntelModal } from './components/IntelModal';
import { IntroModal } from './components/IntroModal';
import { GameEngine } from './three/GameEngine';
import type { HudSnapshot } from './types/game';

interface FloatingDmg {
  id: number;
  x: number;
  y: number;
  dmg: number;
  crit: boolean;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [runKey, setRunKey] = useState(0);
  const [started, setStarted] = useState(false);
  const [intelOpen, setIntelOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [dialogue, setDialogue] = useState<{ speaker: string; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hitMarker, setHitMarker] = useState<{ active: boolean; crit: boolean }>({ active: false, crit: false });
  const [damageFlash, setDamageFlash] = useState(0);
  const [floatingDamages, setFloatingDamages] = useState<FloatingDmg[]>([]);
  const [gameEnd, setGameEnd] = useState<{
    victory: boolean;
    summary: { level: number; kills: number; headshots: number; rescued: number; humanityXp?: number };
  } | null>(null);

  const dialogueTimerRef = useRef<number | undefined>(undefined);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const hitTimerRef = useRef<number | undefined>(undefined);
  const flashTimerRef = useRef<number | undefined>(undefined);
  const floatIdRef = useRef(0);

  const toggleIntel = useCallback(() => {
    setIntelOpen(prev => {
      const next = !prev;
      engineRef.current?.setPaused(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(mount, {
      onHudUpdate: snapshot => setHud(snapshot),
      onDialogue: (speaker, text, durationSec = 5.5) => {
        setDialogue({ speaker, text });
        window.clearTimeout(dialogueTimerRef.current);
        dialogueTimerRef.current = window.setTimeout(() => setDialogue(null), durationSec * 1000);
      },
      onToast: msg => {
        setToast(msg);
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
      },
      onFloatingDamage: (x, y, dmg, crit) => {
        const id = ++floatIdRef.current;
        setFloatingDamages(prev => [...prev.slice(-14), { id, x, y, dmg, crit }]);
        window.setTimeout(() => {
          setFloatingDamages(prev => prev.filter(item => item.id !== id));
        }, 720);
      },
      onHitMarker: crit => {
        setHitMarker({ active: true, crit });
        window.clearTimeout(hitTimerRef.current);
        hitTimerRef.current = window.setTimeout(() => setHitMarker({ active: false, crit: false }), 110);
      },
      onDamageFlash: opacity => {
        setDamageFlash(opacity);
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = window.setTimeout(() => setDamageFlash(0), 180);
      },
      onToggleIntel: () => toggleIntel(),
      onGameEnd: (victory, summary) => {
        setIntelOpen(false);
        setGameEnd({ victory, summary });
      },
      onContextLost: lost => setContextLost(lost)
    });

    engineRef.current = engine;

    return () => {
      window.clearTimeout(dialogueTimerRef.current);
      window.clearTimeout(toastTimerRef.current);
      window.clearTimeout(hitTimerRef.current);
      window.clearTimeout(flashTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [runKey, toggleIntel]);

  const handleStart = () => {
    setStarted(true);
    engineRef.current?.startGame();
  };

  const handleToggleMute = () => {
    if (!engineRef.current) return;
    setMuted(engineRef.current.toggleMute());
  };

  const handleRestart = () => {
    setGameEnd(null);
    setIntelOpen(false);
    setStarted(false);
    setDialogue(null);
    setToast(null);
    setFloatingDamages([]);
    setRunKey(k => k + 1);
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#060a12]">
      {/* Isolated Three.js Canvas Mount */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a12]/95 p-6 text-center">
          <div className="max-w-md rounded-xl bg-[#0c1322] border border-amber-400/35 p-6">
            <h2 className="font-display text-xl font-bold text-white">Graphics Context Interrupted</h2>
            <p className="text-sm text-slate-300 mt-2">
              The 3D viewport was paused by the browser graphics driver. Restoring scene...
            </p>
          </div>
        </div>
      )}

      {!started && (
        <IntroModal muted={muted} onStart={handleStart} onToggleMute={handleToggleMute} />
      )}

      {started && hud && !gameEnd && (
        <HudOverlay
          hud={hud}
          muted={muted}
          dialogue={dialogue}
          toast={toast}
          hitMarker={hitMarker}
          damageFlash={damageFlash}
          floatingDamages={floatingDamages}
          onSelectSlot={idx => engineRef.current?.equipWeapon(idx)}
          onInteract={() => engineRef.current?.triggerInteract()}
          onSpecialAbility={() => engineRef.current?.triggerSpecialAbility()}
          onHeal={() => engineRef.current?.useMedkitSelf()}
          onReload={() => engineRef.current?.triggerManualReload()}
          onJumpOrDodge={() => engineRef.current?.triggerJumpOrDodge()}
          onTouchMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
          onTouchLook={(dx, dy) => engineRef.current?.addCameraDelta(dx, dy)}
          onTouchShoot={firing => engineRef.current?.setTouchFiring(firing)}
          onTouchAimToggle={() => engineRef.current?.toggleTouchAim()}
          onToggleMute={handleToggleMute}
          onOpenIntel={() => toggleIntel()}
          onSkipCutscene={() => engineRef.current?.skipCutscene()}
        />
      )}

      {started && intelOpen && hud && !gameEnd && (
        <IntelModal
          hud={hud}
          onClose={() => toggleIntel()}
          onLoadModelFile={async file => {
            if (!engineRef.current) return 'Engine not ready';
            const url = URL.createObjectURL(file);
            return engineRef.current.loadExternalRenModel(url, file.name);
          }}
          onLoadCdnVrm={async () => {
            if (!engineRef.current) return 'Engine not ready';
            return engineRef.current.loadExternalRenModel(
              'https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@master/samples/Seed-san/vrm/Seed-san.vrm',
              'Seed-san.vrm'
            );
          }}
          onSpawnCdnSoldier={async () => {
            if (!engineRef.current) return 'Engine not ready';
            return engineRef.current.spawnCdnSoldierTest();
          }}
          onResetRenRig={() => engineRef.current?.resetDefaultRenRig() || 'Engine not ready'}
        />
      )}

      {gameEnd && (
        <EndModal
          victory={gameEnd.victory}
          summary={gameEnd.summary}
          onRestart={handleRestart}
        />
      )}
    </div>
  );
}
