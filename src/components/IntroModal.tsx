import React from 'react';
import { RenPortrait } from './RenPortrait';

interface IntroModalProps {
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export const IntroModal: React.FC<IntroModalProps> = ({ muted, onStart, onToggleMute }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/92 p-5">
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-xl bg-[#070d18] border border-cyan-400/30 p-5 sm:p-7 shadow-2xl">
        <div className="flex flex-col md:flex-row items-center md:items-stretch gap-6">
          <div className="w-36 sm:w-40 md:w-44 shrink-0 self-center rounded-lg border border-cyan-400/45 overflow-hidden shadow-[0_0_24px_rgba(56,232,255,0.18)] bg-[#0f1726]">
            <RenPortrait view="full" className="w-full" />
          </div>

          <div className="flex-1 flex flex-col justify-between min-w-0">
            <div>
              <div className="text-xs font-semibold tracking-[0.2em] uppercase text-cyan-400">
                Kurokawa High · Ward 302 · 3D Survival RPG
              </div>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-white mt-1 tracking-wider">
                ECLIPSE: THE AWAKENING
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed mt-3">
                During an ordinary afternoon at Kurokawa High, a violet anomaly tears across the sky.{' '}
                <span className="text-white font-semibold">Ren Amamiya</span> awakens inside abandoned Kurokawa Hospital with glowing cyan eyes and a personal holographic Intel System.
                Explore the quiet, rain-soaked ruins, scavenge medicine, bandages, and clean water, rescue and escort trapped civilians to shelter, and confront{' '}
                <span className="text-rose-300 font-semibold">Subject Zero</span>.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-5">
              <div className="rounded-lg bg-white/[0.03] border border-white/10 p-4">
                <h2 className="font-display text-sm font-bold text-cyan-300 mb-2 tracking-wide">
                  Simple Controls
                </h2>
                <div className="grid grid-cols-1 gap-y-1 text-xs text-slate-300">
                  <span><strong className="text-white">A / D · WASD · Arrows</strong> — Move</span>
                  <span><strong className="text-white">Mouse</strong> — Rotate Camera</span>
                  <span><strong className="text-white">Left Click</strong> — Attack / Shoot</span>
                  <span><strong className="text-white">Right Click</strong> — Aim Weapon</span>
                  <span><strong className="text-white">E / Button</strong> — Open, Loot, Heal, Rescue</span>
                  <span><strong className="text-white">Space</strong> — Jump</span>
                  <span><strong className="text-white">Shift</strong> — Run</span>
                  <span><strong className="text-white">HUD Icons</strong> — Switch Weapons &amp; Burst</span>
                </div>
                <p className="text-[11px] text-cyan-300/90 mt-2">
                  Touchscreens supported with virtual joystick and action buttons.
                </p>
              </div>

              <div className="rounded-lg bg-white/[0.03] border border-white/10 p-4">
                <h2 className="font-display text-sm font-bold text-cyan-300 mb-2 tracking-wide">
                  Survival, Supplies &amp; Civilian Rescue
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Collect Medical Kits, Sterile Bandages, and Clean Drinking Water across hospital wards, ambulances, and Kurokawa Pharmacy Mart.
                  Approach civilians and press <strong className="text-white">E</strong> to treat wounds or escort them safely to the Aegis UV Shelter.
                </p>
                <p className="text-xs text-slate-400 mt-2">
                  Weapons and ammo pick up automatically as you walk over them, and magazines reload automatically when empty.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStart}
                className="rounded-lg bg-cyan-400 hover:bg-cyan-300 px-7 py-3 text-sm font-bold tracking-wide text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
              >
                Begin Awakening
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 px-5 py-3 text-sm font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                Audio: {muted ? 'Off' : 'On'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
