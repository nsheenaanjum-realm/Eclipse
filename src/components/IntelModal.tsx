import React, { useState } from 'react';
import { ENEMY_INTEL, STORY_STAGES, type HudSnapshot } from '../types/game';
import { RenPortrait } from './RenPortrait';

interface IntelModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onLoadModelFile: (file: File) => Promise<string>;
  onLoadCdnVrm: () => Promise<string>;
  onSpawnCdnSoldier: () => Promise<string>;
  onResetRenRig: () => string;
}

export const IntelModal: React.FC<IntelModalProps> = ({
  hud,
  onClose,
  onLoadModelFile,
  onLoadCdnVrm,
  onSpawnCdnSoldier,
  onResetRenRig
}) => {
  const [tab, setTab] = useState<'missions' | 'enemies' | 'models'>('missions');
  const [statusMsg, setStatusMsg] = useState<string>(hud.modelStatus);
  const [loading, setLoading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setStatusMsg(`Loading ${file.name}...`);
    const res = await onLoadModelFile(file);
    setStatusMsg(res);
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#050912]/90 p-5">
      <div className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-xl bg-[#0c1322] border border-cyan-400/30 p-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3.5">
            <div className="w-13 h-13 shrink-0 rounded-lg border border-cyan-400/50 overflow-hidden">
              <RenPortrait />
            </div>
            <div>
              <div className="text-xs font-medium text-cyan-400">
                Intel System Hologram · {hud.zoneName}
              </div>
              <h2 className="font-display text-2xl font-bold text-white mt-0.5">
                Ren Amamiya — Field Dossier
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
          >
            Resume Combat (Tab)
          </button>
        </div>

        <div className="flex items-center gap-2 mt-4 mb-5">
          <button
            type="button"
            onClick={() => setTab('missions')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'missions'
                ? 'bg-cyan-400/20 text-white border border-cyan-400/60'
                : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
            }`}
          >
            Missions, Status &amp; Inventory
          </button>
          <button
            type="button"
            onClick={() => setTab('enemies')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'enemies'
                ? 'bg-cyan-400/20 text-white border border-cyan-400/60'
                : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
            }`}
          >
            Threat Database
          </button>
          <button
            type="button"
            onClick={() => setTab('models')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'models'
                ? 'bg-cyan-400/20 text-white border border-cyan-400/60'
                : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
            }`}
          >
            Rigged VRM / GLB Loader
          </button>
        </div>

        {tab === 'missions' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg bg-white/[0.03] border border-white/10 p-4">
              <h3 className="font-display text-sm font-bold text-cyan-300 mb-2">
                Active Campaign Directives
              </h3>
              <div className="space-y-2.5 text-sm">
                {STORY_STAGES.map((st, idx) => {
                  const done = idx < hud.missionStage;
                  const active = idx === hud.missionStage;
                  return (
                    <div
                      key={st.title}
                      className={`pb-2 border-b border-white/5 last:border-0 ${
                        active ? 'text-white' : done ? 'text-emerald-400/80' : 'text-slate-500'
                      }`}
                    >
                      <div className="font-semibold">
                        0{idx + 1}. {st.title} {done ? '(Completed)' : active ? '(Active)' : ''}
                      </div>
                      <div className="text-xs mt-0.5 opacity-85">{st.desc}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-lg bg-white/[0.03] border border-white/10 p-4 space-y-3">
                <h3 className="font-display text-sm font-bold text-cyan-300">
                  RPG Progression — Level {hud.level}
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono-num text-slate-300">
                  <div>Health: <span className="text-white font-semibold">{Math.ceil(hud.hp)} / {hud.maxHp}</span></div>
                  <div>Stamina: <span className="text-white font-semibold">{Math.ceil(hud.stamina)} / {hud.maxStamina}</span></div>
                  <div>Humanity XP: <span className="text-emerald-300 font-semibold">{hud.humanityXp}</span></div>
                  <div>Zones Found: <span className="text-cyan-300 font-semibold">{hud.discoveredCount} / {hud.discoveredTotal}</span></div>
                  <div>Escorting: <span className="text-amber-300 font-semibold">{hud.escortingCount}</span></div>
                  <div>Rescued: <span className="text-emerald-300 font-semibold">{hud.rescuedCount} / {hud.rescuedTotal}</span></div>
                </div>
                <div className="pt-2 border-t border-white/10">
                  <div className="text-xs font-semibold text-slate-200 mb-1.5">
                    Awakening Ability &amp; Survival Perks
                  </div>
                  <ul className="space-y-1 text-xs text-cyan-200">
                    <li>• Cyan Burst (HUD Button) — Scans nearby threats &amp; unleashes a cyan shockwave</li>
                    <li>• Smart Dodge (Space) — Evade incoming strikes with generous invulnerability</li>
                    {hud.activePerks.map(perk => (
                      <li key={perk} className="text-emerald-300">• {perk}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-lg bg-white/[0.03] border border-white/10 p-4 space-y-2">
                <h3 className="font-display text-sm font-bold text-cyan-300">
                  Survival Supplies &amp; Arsenal
                </h3>
                <div className="grid grid-cols-2 gap-1.5 text-xs font-mono-num text-slate-300 pb-2 border-b border-white/10">
                  <span>Medkits: <strong className="text-emerald-300">{hud.medSupplies}</strong></span>
                  <span>Bandages: <strong className="text-white">{hud.bandages}</strong></span>
                  <span>Clean Water: <strong className="text-sky-300">{hud.cleanWater}</strong></span>
                  <span>Keycard: <strong className={hud.hasKeycard ? 'text-emerald-300' : 'text-amber-300'}>{hud.hasKeycard ? 'Acquired' : 'Not Found'}</strong></span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs font-mono-num">
                  {hud.weapons.map(w => (
                    <div
                      key={w.id}
                      className={`px-2 py-1 rounded border ${
                        w.unlocked
                          ? 'border-white/15 bg-white/[0.04] text-slate-200'
                          : 'border-white/5 bg-white/[0.01] text-slate-500'
                      }`}
                    >
                      {w.name} {w.unlocked && !w.melee ? `(${hud.magAmmo[w.id]}/${hud.ammoReserve[w.id]})` : w.unlocked ? '(Ready)' : '(Locked)'}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'enemies' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.values(ENEMY_INTEL).map(enemy => (
              <div key={enemy.id} className="rounded-lg bg-white/[0.03] border border-white/10 p-4">
                <div className="font-display text-sm font-bold text-white">{enemy.title}</div>
                <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
                  Health {enemy.hp} · Reward {enemy.xp} XP · Speed {enemy.speed} m/s
                </div>
                <p className="text-xs text-slate-300 mt-2 leading-relaxed">{enemy.desc}</p>
                <div className="text-xs text-cyan-300 mt-2">
                  Tactical Note: {enemy.weakness}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'models' && (
          <div className="rounded-lg bg-white/[0.03] border border-white/10 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 items-start">
              <div className="w-full sm:w-64 shrink-0 rounded-lg border border-white/15 overflow-hidden bg-[#1a1d24]">
                <RenPortrait view="sheet" className="w-full h-auto" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Ren Character Design &amp; Custom .VRM / .GLB Loader
                </h3>
                <p className="text-sm text-slate-300 mt-1 leading-relaxed">
                  Ren's 3D rigged SkinnedMesh model is sculpted from your three-view character reference—featuring his messy black hair, sharp blue eyes, black mock-neck tee with glowing cyan crystal pendant, open black Hunter hoodie jacket with chest and back Star-Compass emblems, rolled sleeves, fingerless gloves, utility belt with hanging straps, cargo pockets, and dual-buckled lace-up combat boots. You can also load an external humanoid VRM or GLB rig below.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <label className="rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 px-4 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap">
                Upload .VRM / .GLB File
                <input
                  type="file"
                  accept=".vrm,.glb,.gltf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  setLoading(true);
                  setStatusMsg('Loading Seed-san.vrm...');
                  const res = await onLoadCdnVrm();
                  setStatusMsg(res);
                  setLoading(false);
                }}
                className="rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 px-4 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                Load Sample Seed-san.vrm
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  setLoading(true);
                  setStatusMsg('Spawning Soldier.glb scout...');
                  const res = await onSpawnCdnSoldier();
                  setStatusMsg(res);
                  setLoading(false);
                }}
                className="rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 px-4 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                Spawn Soldier.glb Scout
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => setStatusMsg(onResetRenRig())}
                className="rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 px-4 py-2 text-xs font-semibold text-cyan-200 cursor-pointer whitespace-nowrap"
              >
                Restore Default Anime Ren
              </button>
            </div>

            <div className="text-xs font-mono-num text-cyan-300 pt-2 border-t border-white/10">
              Active Rig: {statusMsg}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
