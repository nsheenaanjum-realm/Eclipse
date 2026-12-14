import React from 'react';

interface EndModalProps {
  victory: boolean;
  summary: { level: number; kills: number; headshots: number; rescued: number; humanityXp?: number };
  onRestart: () => void;
}

export const EndModal: React.FC<EndModalProps> = ({ victory, summary, onRestart }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#050912]/90 p-5">
      <div className="w-full max-w-lg rounded-xl bg-[#0c1322] border border-cyan-400/30 p-7 text-center shadow-2xl">
        <div className={`text-xs font-semibold tracking-wider ${victory ? 'text-emerald-400' : 'text-rose-400'}`}>
          {victory ? 'Extraction Complete' : 'Signal Lost'}
        </div>
        <h2 className="font-display text-3xl font-bold text-white mt-1">
          {victory ? 'ECLIPSE: THE AWAKENING — Cleared' : 'Ren Has Fallen'}
        </h2>
        <p className="text-sm text-slate-300 mt-3 leading-relaxed">
          {victory
            ? 'Ren escaped Kurokawa Hospital, rescued survivors across the city, defeated Subject Zero, and activated the Aegis extraction beacon.'
            : 'Ren succumbed to the quarantine outbreak. Regroup and attempt the hospital escape again.'}
        </p>

        <div className="rounded-lg bg-white/[0.04] border border-white/10 p-4 my-5 grid grid-cols-2 gap-3 text-left text-xs font-mono-num">
          <div className="text-slate-400">
            Level Reached <div className="text-base font-bold text-white mt-0.5">Lv.{summary.level}</div>
          </div>
          <div className="text-slate-400">
            Survivors Rescued <div className="text-base font-bold text-emerald-400 mt-0.5">{summary.rescued} / 11</div>
          </div>
          <div className="text-slate-400">
            Humanity XP <div className="text-base font-bold text-cyan-300 mt-0.5">{summary.humanityXp ?? 0}</div>
          </div>
          <div className="text-slate-400">
            Infected Defeated <div className="text-base font-bold text-white mt-0.5">{summary.kills} ({summary.headshots} HS)</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onRestart}
          className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-6 py-3 text-sm font-bold text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
        >
          Play Again
        </button>
      </div>
    </div>
  );
};
