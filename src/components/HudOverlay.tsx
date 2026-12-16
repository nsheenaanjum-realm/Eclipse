import React, { useEffect, useRef, useState } from 'react';
import type { HudSnapshot, WeaponId } from '../types/game';
import { RenPortrait } from './RenPortrait';

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  dialogue: { speaker: string; text: string } | null;
  toast: string | null;
  hitMarker: { active: boolean; crit: boolean };
  damageFlash: number;
  floatingDamages: { id: number; x: number; y: number; dmg: number; crit: boolean }[];
  onSelectSlot: (idx: number) => void;
  onInteract: () => void;
  onSpecialAbility: () => void;
  onHeal: () => void;
  onReload: () => void;
  onJumpOrDodge: () => void;
  onTouchMove: (x: number, y: number) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchShoot: (firing: boolean) => void;
  onTouchAimToggle: () => void;
  onToggleMute: () => void;
  onOpenIntel: () => void;
  onSkipCutscene: () => void;
}



const IntelAiPortraitSvg: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
    <defs>
      <linearGradient id="holoBg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#124a6e" />
        <stop offset="100%" stopColor="#07192c" />
      </linearGradient>
      <linearGradient id="holoHair" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#8ef6ff" />
        <stop offset="100%" stopColor="#2ca6d4" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" fill="url(#holoBg)" />
    <path d="M16 25 C15 10 49 10 48 25 L51 56 L13 56 Z" fill="#2185b0" opacity="0.85" />
    <path d="M13 64 L19 47 L32 43 L45 47 L51 64 Z" fill="#46cbe8" opacity="0.65" />
    <path d="M24 46 L32 54 L40 46" fill="none" stroke="#b8fbff" strokeWidth="1.4" />
    <rect x="28" y="36" width="8" height="10" fill="#bcefff" opacity="0.85" />
    <path d="M22 23 C22 14 42 14 42 23 L41 33 L35 39 C33 41 31 41 29 39 L23 33 Z" fill="#d9fbff" />
    <ellipse cx="27" cy="28" rx="2" ry="1.8" fill="#0d4e73" />
    <ellipse cx="37" cy="28" rx="2" ry="1.8" fill="#0d4e73" />
    <circle cx="27.4" cy="27.4" r="0.8" fill="#ffffff" />
    <circle cx="37.4" cy="27.4" r="0.8" fill="#ffffff" />
    <path d="M30 35 Q32 36.2 34 35" fill="none" stroke="#4ba5c4" strokeWidth="1" />
    <path
      d="M18 27 C19 12 45 12 46 27 L42 21 L39 27 L35 19 L32 27 L28 19 L25 27 L22 21 Z"
      fill="url(#holoHair)"
    />
    <line x1="0" y1="20" x2="64" y2="20" stroke="#9cf8ff" strokeOpacity="0.2" strokeWidth="1" />
    <line x1="0" y1="36" x2="64" y2="36" stroke="#9cf8ff" strokeOpacity="0.2" strokeWidth="1" />
    <line x1="0" y1="50" x2="64" y2="50" stroke="#9cf8ff" strokeOpacity="0.2" strokeWidth="1" />
  </svg>
);

const WeaponIconSvg: React.FC<{ id: WeaponId }> = ({ id }) => {
  switch (id) {
    case 'ar':
      return (
        <svg viewBox="0 0 64 24" className="w-11 h-5" fill="currentColor" aria-hidden="true">
          <path d="M4 10 L14 10 L17 7 L34 7 L36 9 L58 9 L58 11 L43 11 L43 13 L35 13 L34 19 L30 19 L30 13 L23 13 L21 19 L17 19 L18 13 L12 13 L8 18 L4 18 Z" />
        </svg>
      );
    case 'sniper':
      return (
        <svg viewBox="0 0 64 24" className="w-11 h-5" fill="currentColor" aria-hidden="true">
          <rect x="22" y="4" width="16" height="2.6" rx="1" />
          <rect x="27" y="6.6" width="2" height="2.4" />
          <rect x="33" y="6.6" width="2" height="2.4" />
          <path d="M4 10 L20 10 L22 9 L62 9 L62 11 L38 11 L36 14 L25 14 L22 19 L18 19 L19 14 L10 14 L6 18 L4 18 Z" />
        </svg>
      );
    case 'shotgun':
      return (
        <svg viewBox="0 0 64 24" className="w-11 h-5" fill="currentColor" aria-hidden="true">
          <path d="M6 12 L16 12 L20 9 L58 9 L58 11 L44 11 L44 13 L24 13 L18 18 L8 18 Z" />
        </svg>
      );
    case 'pistol':
      return (
        <svg viewBox="0 0 40 24" className="w-7 h-5" fill="currentColor" aria-hidden="true">
          <path d="M8 7 L32 7 L32 12 L21 12 L18 21 L11 21 L13 12 L8 12 Z" />
        </svg>
      );
    case 'pipe':
      return (
        <svg viewBox="0 0 64 24" className="w-11 h-5" fill="currentColor" aria-hidden="true">
          <rect x="6" y="10" width="14" height="4" rx="1" />
          <rect x="20" y="10.6" width="32" height="2.8" />
          <rect x="52" y="9" width="5" height="6" rx="1" />
        </svg>
      );
    case 'katana':
      return (
        <svg viewBox="0 0 64 24" className="w-11 h-5" fill="currentColor" aria-hidden="true">
          <path d="M6 14 L18 14 L18 8 L20 8 L20 16 L18 16 L18 15 L6 15 Z" />
          <path d="M20 11 Q42 10.5 60 8.5 L57 11.5 Q40 12.8 20 13 Z" />
        </svg>
      );
    case 'knife':
    default:
      return (
        <svg viewBox="0 0 48 24" className="w-8 h-5" fill="currentColor" aria-hidden="true">
          <path d="M8 11 L20 11 L20 8 L22 8 L22 16 L20 16 L20 14 L8 14 Z" />
          <path d="M22 10 L40 10 L35 14 L22 14 Z" />
        </svg>
      );
  }
};

const SIMPLE_KEYBINDS = [
  { key: 'WASD / Arrows', label: 'Move' },
  { key: 'Mouse', label: 'Look' },
  { key: 'L-Click', label: 'Attack / Shoot' },
  { key: 'R-Click', label: 'Aim' },
  { key: 'E', label: 'Interact' },
  { key: 'Space', label: 'Jump' },
  { key: 'Shift', label: 'Run' }
];

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return isCoarse || (window.innerWidth < 900 && navigator.maxTouchPoints > 0);
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  muted,
  dialogue,
  toast,
  hitMarker,
  damageFlash,
  floatingDamages,
  onSelectSlot,
  onInteract,
  onSpecialAbility,
  onHeal,
  onReload,
  onJumpOrDodge,
  onTouchMove,
  onTouchLook,
  onTouchShoot,
  onTouchAimToggle,
  onToggleMute,
  onOpenIntel,
  onSkipCutscene
}) => {
  const radarRef = useRef<HTMLCanvasElement | null>(null);
  const [touchMode, setTouchMode] = useState<boolean>(() => detectTouchDevice());
  const [joyOffset, setJoyOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);

  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = radarRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 136;
    const R = W / 2;
    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.beginPath();
    ctx.arc(R, R, R - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(7, 13, 24, 0.92)';
    ctx.fillRect(0, 0, W, W);

    ctx.strokeStyle = 'rgba(56, 232, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(R, 4);
    ctx.lineTo(R, W - 4);
    ctx.moveTo(4, R);
    ctx.lineTo(W - 4, R);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(R, R, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(R, R, 50, 0, Math.PI * 2);
    ctx.stroke();

    const scale = 1.42;
    const c = Math.cos(hud.camYaw);
    const s = Math.sin(hud.camYaw);
    const toRadar = (wx: number, wz: number): [number, number] => {
      const dx = wx - hud.playerX;
      const dz = wz - hud.playerZ;
      const rx = dx * c - dz * s;
      const ry = dx * s + dz * c;
      return [R + rx * scale, R + ry * scale];
    };

    const [sx, sy] = toRadar(-36, -37);
    ctx.fillStyle = 'rgba(56, 242, 154, 0.28)';
    ctx.beginPath();
    ctx.arc(sx, sy, 10, 0, Math.PI * 2);
    ctx.fill();

    for (const blip of hud.radarBlips) {
      const [bx, by] = toRadar(blip.x, blip.z);
      if (blip.kind === 'loot') {
        ctx.fillStyle = '#38e8ff';
        ctx.fillRect(bx - 2, by - 2, 4, 4);
      } else if (blip.kind === 'survivor') {
        ctx.fillStyle = '#38f29a';
        ctx.beginPath();
        ctx.arc(bx, by, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = blip.kind === 'boss' ? '#ffb84d' : '#ff3b5c';
        ctx.beginPath();
        ctx.arc(bx, by, blip.kind === 'boss' ? 5 : 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(R, R - 6);
    ctx.lineTo(R - 4, R + 4);
    ctx.lineTo(R + 4, R + 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [hud.camYaw, hud.playerX, hud.playerZ, hud.radarBlips]);

  // 1. Transition Title Card ("ECLIPSE: THE AWAKENING") between Classroom & Hospital Awakening
  if (hud.cutsceneTitleCard) {
    return (
      <div className="fixed inset-0 z-30 bg-black flex flex-col items-center justify-center p-6 text-center">
        <div className="text-xs font-semibold tracking-[0.28em] uppercase text-cyan-400/80 mb-3">
          Kurokawa General Hospital · Ward 302
        </div>
        <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-[0.14em] text-white">
          ECLIPSE: THE AWAKENING
        </h1>
        <div className="w-48 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent mt-5" />
      </div>
    );
  }

  // 2. Cutscene Overlay (Classroom Opening + Hospital Awakening)
  if (hud.cutsceneActive) {
    const isRenSpeaking = dialogue?.speaker === 'REN';
    const isIntelSpeaking = dialogue?.speaker === 'INTEL SYSTEM';
    return (
      <div className="fixed inset-0 z-20 pointer-events-none">
        <div className="absolute top-0 inset-x-0 h-12 bg-black/85" />
        <div className="absolute bottom-0 inset-x-0 h-14 bg-black/85" />

        {dialogue && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 w-[92%] max-w-xl flex items-stretch gap-3 rounded-lg bg-[#071626]/94 border border-cyan-400/55 p-3 shadow-2xl">
            {(isIntelSpeaking || isRenSpeaking) && (
              <div className="w-16 h-16 shrink-0 rounded border border-cyan-300/60 overflow-hidden shadow-[0_0_16px_rgba(56,232,255,0.35)]">
                {isRenSpeaking ? (
                  <RenPortrait />
                ) : (
                  <IntelAiPortraitSvg />
                )}
              </div>
            )}
            <div className="flex flex-col justify-center min-w-0">
              <div className="font-display text-xs font-bold tracking-wider text-cyan-300">
                {dialogue.speaker}
              </div>
              <div className="text-sm sm:text-base text-slate-100 mt-1 leading-snug">
                {dialogue.text}
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onSkipCutscene}
          className="pointer-events-auto absolute bottom-3 right-5 rounded border border-white/25 bg-[#0c1422]/90 hover:bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
        >
          Skip Intro (Space)
        </button>
      </div>
    );
  }

  const spread = hud.crosshairSpread;
  const unlockedWeapons = hud.weapons
    .map((wp, index) => ({ wp, index }))
    .filter(item => item.wp.unlocked);
  const activeWeapon = hud.weapons[hud.activeSlot];
  const activeMag = activeWeapon ? (activeWeapon.melee ? Infinity : hud.magAmmo[activeWeapon.id]) : 0;
  const activeReserve = activeWeapon ? (activeWeapon.melee ? Infinity : hud.ammoReserve[activeWeapon.id]) : 0;
  const activeWeaponStatus = !activeWeapon
    ? ''
    : activeWeapon.melee
      ? 'MELEE'
      : hud.isReloading
        ? 'RELOADING'
        : activeMag <= 0 && activeReserve <= 0
          ? 'EMPTY'
          : activeMag <= 0
            ? 'RELOAD'
            : activeWeapon.auto
              ? 'AUTO'
              : 'SEMI';
  const canReload =
    Boolean(activeWeapon && !activeWeapon.melee && !hud.isReloading) &&
    hud.magAmmo[activeWeapon.id] < activeWeapon.mag &&
    hud.ammoReserve[activeWeapon.id] > 0;
  const canHeal = (hud.medSupplies > 0 || hud.bandages > 0) && hud.hp < hud.maxHp;
  const burstReady = hud.abilities.q <= 0;

  // Virtual Joystick handlers
  const maxJoyRadius = 42;
  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    };
    setJoyActive(true);
    updateJoystick(e.clientX, e.clientY);
  };

  const updateJoystick = (cx: number, cy: number) => {
    let dx = cx - joyOrigin.current.x;
    let dy = cy - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxJoyRadius) {
      dx = (dx / dist) * maxJoyRadius;
      dy = (dy / dist) * maxJoyRadius;
    }
    setJoyOffset({ x: dx, y: dy });
    onTouchMove(dx / maxJoyRadius, -dy / maxJoyRadius);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setJoyActive(false);
    setJoyOffset({ x: 0, y: 0 });
    onTouchMove(0, 0);
  };

  // Right-side camera drag handlers
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    onTouchLook(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current === e.pointerId) {
      lookPointerId.current = null;
    }
  };

  return (
    <div className="fixed inset-0 pointer-events-none z-10 select-none">
      {/* Right-Screen Touch Camera Drag Surface (when Touch Controls enabled) */}
      {touchMode && (
        <div
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookUp}
          onPointerCancel={handleLookUp}
          className="pointer-events-auto touch-none fixed top-0 right-0 bottom-0 left-[40%] z-0"
          aria-label="Drag to rotate camera"
        />
      )}

      {/* Damage Vignette */}
      <div
        className="fixed inset-0 pointer-events-none transition-opacity duration-150 z-10"
        style={{
          opacity: damageFlash,
          background: 'radial-gradient(circle, transparent 52%, rgba(255, 35, 65, 0.58) 100%)'
        }}
      />

      {/* Floating 3D->2D Damage Numbers */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-10">
        {floatingDamages.map(fd => (
          <div
            key={fd.id}
            className="damage-float"
            style={{
              left: `${fd.x}px`,
              top: `${fd.y}px`,
              color: fd.crit ? '#ff3b5c' : '#ffffff'
            }}
          >
            {fd.crit ? `${fd.dmg}!` : fd.dmg}
          </div>
        ))}
      </div>

      {/* Top Left: Ren Status + Main Mission */}
      <div className="absolute top-3 left-3 w-60 md:w-76 space-y-2 z-20">
        <div className="rounded-lg bg-[#080f1c]/90 border border-cyan-400/28 p-2 md:p-2.5 shadow-xl">
          <div className="flex items-center gap-2">
            <div className="w-11 h-11 md:w-13 md:h-13 shrink-0 rounded-md border border-cyan-400/50 overflow-hidden bg-[#0a1322]">
              <RenPortrait />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between">
                <span className="font-display text-sm md:text-base font-bold text-white leading-none">
                  Ren
                </span>
                <span className="font-display text-xs font-bold text-cyan-300 font-mono-num">
                  Lv. {hud.level}
                </span>
              </div>

              <div className="mt-1.5 flex items-center gap-1.5 text-[10px] md:text-[11px] font-mono-num">
                <span className="w-4 md:w-5 font-bold text-slate-300">HP</span>
                <div className="relative flex-1 h-3 bg-white/12 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all duration-100"
                    style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 100)}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-[9px] md:text-[10px] font-bold text-white drop-shadow">
                    {Math.ceil(hud.hp)}/{hud.maxHp}
                  </span>
                </div>
              </div>

              <div className="mt-1 flex items-center gap-1.5 text-[10px] md:text-[11px] font-mono-num">
                <span className="w-4 md:w-5 font-bold text-slate-300">ST</span>
                <div className="relative flex-1 h-2 bg-white/12 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-sky-300 transition-all duration-100"
                    style={{ width: `${Math.max(0, (hud.stamina / hud.maxStamina) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-1.5 pt-1 border-t border-white/10 flex items-center justify-between text-[10px] text-slate-300 font-mono-num">
            <span>Med <strong className="text-emerald-300">{hud.medSupplies}</strong></span>
            <span>Band <strong className="text-slate-100">{hud.bandages}</strong></span>
            <span>Water <strong className="text-sky-300">{hud.cleanWater}</strong></span>
            <span className="text-emerald-300">Rescued {hud.rescuedCount}/{hud.rescuedTotal}</span>
          </div>
          {hud.missionStage === 0 && (
            <div className="mt-1 flex items-center justify-between text-[10px] font-mono-num text-slate-400">
              <span>Keycard</span>
              <span className={hud.hasKeycard ? 'text-emerald-300 font-semibold' : 'text-amber-300'}>
                {hud.hasKeycard ? 'Acquired' : 'At Reception'}
              </span>
            </div>
          )}
        </div>

        {/* Mission Card */}
        <div className="rounded-lg bg-[#080f1c]/88 border border-amber-400/25 px-2.5 py-2 shadow-xl">
          <div className="flex items-center justify-between text-[11px] font-display font-bold text-amber-300 tracking-wide">
            <span className="truncate">{hud.missionTitle}</span>
            <span className="text-[10px] font-mono-num text-slate-400 font-normal shrink-0 ml-1">
              {hud.missionStage + 1}/5
            </span>
          </div>
          <div className="hidden md:block text-[11px] text-slate-300 leading-snug mt-1">
            {hud.missionDesc}
          </div>
          {hud.escortingCount > 0 && (
            <div className="mt-1 rounded bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 font-mono-num">
              Escorting {hud.escortingCount} Survivor{hud.escortingCount > 1 ? 's' : ''} → Aegis Shelter (SW)
            </div>
          )}
          <div className="mt-1 flex items-center justify-between text-[10px] font-mono-num">
            <span className={hud.isAcidSurge ? 'text-emerald-400 font-semibold' : 'text-cyan-300'}>
              {hud.isAcidSurge
                ? hud.isSheltered
                  ? 'Acid Surge · Sheltered'
                  : 'Acid Surge · Seek Cover'
                : 'Light Rain'}
            </span>
            <span className="text-slate-400">{hud.weatherTimeLeft}s</span>
          </div>
        </div>
      </div>

      {/* Top Center: Intel Dialogue + Boss Bar + Toast */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 w-[88%] max-w-md flex flex-col items-center gap-2 z-20">
        {dialogue && (
          <div className="w-full flex items-stretch gap-3 rounded-lg bg-[#071626]/92 border border-cyan-400/50 p-2.5 shadow-2xl">
            <div className="w-12 h-12 md:w-14 md:h-14 shrink-0 rounded border border-cyan-300/60 overflow-hidden shadow-[0_0_14px_rgba(56,232,255,0.3)]">
              <IntelAiPortraitSvg />
            </div>
            <div className="flex flex-col justify-center min-w-0">
              <div className="font-display text-xs font-bold tracking-wider text-cyan-300">
                {dialogue.speaker}
              </div>
              <div className="text-xs sm:text-sm text-slate-100 mt-0.5 leading-snug">
                {dialogue.text}
              </div>
            </div>
          </div>
        )}

        {hud.bossActive && (
          <div className="w-full rounded-lg bg-[#080e1a]/92 border border-rose-500/45 px-4 py-2 text-center shadow-xl">
            <div className="font-display text-xs font-bold tracking-widest text-rose-400 mb-1">
              Subject Zero — Eclipse Behemoth
            </div>
            <div className="w-full h-2.5 bg-white/10 rounded overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all duration-150"
                style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {toast && (
          <div className="rounded-md bg-[#0a1424]/95 border border-cyan-400/45 px-4 py-1.5 text-xs font-semibold text-white shadow-lg whitespace-nowrap">
            {toast}
          </div>
        )}
      </div>

      {/* Top Right: Radar, Zone, Audio, Intel & Touch Mode Toggle */}
      <div className="absolute top-3 right-3 flex flex-col items-end gap-1.5 z-20">
        <div className="relative w-[96px] h-[96px] md:w-[144px] md:h-[144px] rounded-full bg-[#080f1c]/88 border border-cyan-400/35 flex items-center justify-center shadow-xl">
          <span className="absolute top-0.5 left-1/2 -translate-x-1/2 text-[9px] font-bold text-slate-300">N</span>
          <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 text-[9px] font-bold text-slate-400">S</span>
          <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[9px] font-bold text-slate-400">W</span>
          <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[9px] font-bold text-slate-400">E</span>
          <canvas
            ref={radarRef}
            width={136}
            height={136}
            className="w-[82px] h-[82px] md:w-[126px] md:h-[126px] rounded-full border border-cyan-400/25"
          />
        </div>

        <div className="rounded bg-[#080f1c]/88 border border-white/10 px-2.5 py-0.5 text-[10px] md:text-[11px] font-semibold text-cyan-300 max-w-[164px] truncate text-right">
          {hud.zoneName}
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={onToggleMute}
            className="min-h-[34px] rounded bg-[#0a1322]/90 hover:bg-white/10 border border-white/20 px-2.5 py-1 text-[11px] font-medium text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            {muted ? 'Muted' : 'Sound'}
          </button>
          <button
            type="button"
            onClick={() => setTouchMode(v => !v)}
            className={`min-h-[34px] rounded border px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
              touchMode
                ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-200'
                : 'bg-[#0a1322]/90 border-white/20 text-slate-300 hover:bg-white/10'
            }`}
          >
            {touchMode ? 'Touch: On' : 'Touch: Off'}
          </button>
          <button
            type="button"
            onClick={onOpenIntel}
            className="min-h-[34px] rounded bg-[#0a1322]/90 hover:bg-cyan-500/20 border border-cyan-400/35 px-2.5 py-1 text-[11px] font-semibold text-slate-100 cursor-pointer whitespace-nowrap shrink-0"
          >
            Intel
          </button>
        </div>
      </div>

      {/* Right Edge (Desktop): Minimal 7-Control Strip */}
      {!touchMode && (
        <div className="hidden lg:flex flex-col items-end gap-1.5 absolute top-64 right-4 text-[11px] text-slate-200 z-20">
          {SIMPLE_KEYBINDS.map(item => (
            <div key={item.label} className="flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center min-w-[26px] h-5 px-1.5 rounded bg-[#09111e]/88 border border-white/25 font-mono-num text-[10px] font-semibold text-white shadow">
                {item.key}
              </span>
              <span className="w-22 text-left text-slate-300 drop-shadow">{item.label}</span>
            </div>
          ))}
        </div>
      )}

      {/* Center Dynamic Crosshair */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 pointer-events-none z-20">
        <div
          className="absolute w-0.5 h-2 bg-white/90 left-[17px] top-[3px] shadow"
          style={{ transform: `translateY(${-spread}px)` }}
        />
        <div
          className="absolute w-0.5 h-2 bg-white/90 left-[17px] bottom-[3px] shadow"
          style={{ transform: `translateY(${spread}px)` }}
        />
        <div
          className="absolute h-0.5 w-2 bg-white/90 top-[17px] left-[3px] shadow"
          style={{ transform: `translateX(${-spread}px)` }}
        />
        <div
          className="absolute h-0.5 w-2 bg-white/90 top-[17px] right-[3px] shadow"
          style={{ transform: `translateX(${spread}px)` }}
        />
        <div className="absolute w-1 h-1 rounded-full bg-cyan-400 left-[16px] top-[16px]" />
      </div>

      {/* Hit Marker */}
      {hitMarker.active && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-45 w-4 h-4 pointer-events-none z-20">
          <div className={`absolute left-[7px] top-0 w-0.5 h-4 ${hitMarker.crit ? 'bg-rose-500' : 'bg-white'}`} />
          <div className={`absolute top-[7px] left-0 h-0.5 w-4 ${hitMarker.crit ? 'bg-rose-500' : 'bg-white'}`} />
        </div>
      )}

      {/* Reload Bar */}
      {hud.isReloading && (
        <div className="absolute top-[62%] left-1/2 -translate-x-1/2 w-40 rounded-md bg-[#08101d]/90 border border-amber-400/40 px-3 py-1.5 text-center z-20">
          <div className="text-[11px] font-semibold text-amber-300 mb-1">Reloading...</div>
          <div className="w-full h-1.5 bg-white/15 rounded overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-75"
              style={{ width: `${Math.min(100, hud.reloadingProgress * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Large Prominent Contextual [E] / INTERACT Button */}
      {hud.interactPrompt && (
        <button
          type="button"
          onClick={onInteract}
          className="pointer-events-auto absolute top-[55%] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 min-h-[48px] max-w-[92vw] rounded-lg bg-[#081728]/95 hover:bg-cyan-500/25 border-2 border-cyan-400 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-[0_0_24px_rgba(56,232,255,0.3)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-cyan-400 text-slate-950 font-display text-[11px] font-extrabold tracking-wider shrink-0">
            E · INTERACT
          </span>
          <span className="truncate">{hud.interactPrompt}</span>
        </button>
      )}

      {/* Pointer Lock Helper (Desktop only) */}
      {!hud.pointerLocked && !touchMode && (
        <div className="hidden md:block absolute bottom-32 left-1/2 -translate-x-1/2 rounded-md bg-[#0a1322]/92 border border-amber-400/40 px-4 py-1.5 text-xs text-amber-200 whitespace-nowrap shadow-lg z-20">
          Click anywhere on the 3D view to lock mouse aim
        </div>
      )}

      {/* Bottom Center: Special Ability + Heal + Reload + Clickable Weapon Selector */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 z-20 ${
          touchMode ? 'bottom-[152px] md:bottom-3 max-w-[92vw] md:max-w-[calc(100vw-360px)]' : 'bottom-3 max-w-[92vw]'
        }`}
      >
        {!touchMode && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSpecialAbility}
              disabled={!burstReady}
              className={`pointer-events-auto min-h-[40px] flex items-center gap-2 rounded-md border px-3.5 py-1.5 text-xs font-mono-num transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                burstReady
                  ? 'border-cyan-400/70 bg-[#08192b]/95 text-cyan-200 hover:bg-cyan-500/25'
                  : 'border-white/15 bg-[#070d18]/85 text-slate-400 cursor-not-allowed'
              }`}
            >
              <span className="font-display font-bold text-white">Cyan Burst (Q)</span>
              <span className={burstReady ? 'text-cyan-300 font-semibold' : 'text-amber-300'}>
                {burstReady ? 'Ready' : `${Math.ceil(hud.abilities.q)}s`}
              </span>
            </button>

            <button
              type="button"
              onClick={onHeal}
              disabled={!canHeal}
              className={`pointer-events-auto min-h-[40px] flex items-center gap-1.5 rounded-md border px-3.5 py-1.5 text-xs font-mono-num transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                canHeal
                  ? 'border-emerald-400/70 bg-[#081f1a]/95 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-white/15 bg-[#070d18]/85 text-slate-500 cursor-not-allowed'
              }`}
            >
              <span className="font-display font-bold text-white">First Aid</span>
              <span className="text-emerald-300">x{hud.medSupplies + hud.bandages}</span>
            </button>

            {canReload && (
              <button
                type="button"
                onClick={onReload}
                className="pointer-events-auto min-h-[40px] flex items-center gap-1.5 rounded-md border border-amber-400/65 bg-[#1a1508]/95 hover:bg-amber-500/25 px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                Reload (R)
              </button>
            )}
          </div>
        )}

        {/* Active Weapon Status Readout */}
        {activeWeapon && (
          <div className="flex items-center gap-2.5 rounded-md bg-[#08101e]/92 border border-white/20 px-3 py-1 text-[11px] font-mono-num shadow-lg">
            <span className="font-display font-bold text-white tracking-wide">
              {activeWeapon.name}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider ${
                activeWeaponStatus === 'EMPTY' || activeWeaponStatus === 'RELOAD'
                  ? 'bg-rose-500/25 text-rose-300 border border-rose-400/40'
                  : activeWeaponStatus === 'RELOADING'
                    ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40'
                    : 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/35'
              }`}
            >
              {activeWeaponStatus}
            </span>
            <span className="font-bold text-amber-300">
              {activeWeapon.melee ? '∞' : `${activeMag} / ${activeReserve}`}
            </span>
          </div>
        )}

        {/* Clickable Weapon Selector */}
        <div className="flex items-end gap-1.5 overflow-x-auto max-w-full pb-0.5">
          {unlockedWeapons.map(({ wp, index }) => {
            const isActive = index === hud.activeSlot;
            const magNum = wp.melee ? 1 : hud.magAmmo[wp.id];
            const resNum = wp.melee ? 1 : hud.ammoReserve[wp.id];
            const mag = wp.melee ? '∞' : magNum;
            const reserve = wp.melee ? 'Melee' : resNum;
            const isOutOfMag = !wp.melee && magNum <= 0;
            const isOutTotal = !wp.melee && magNum <= 0 && resNum <= 0;
            return (
              <button
                key={wp.id}
                type="button"
                onClick={() => onSelectSlot(index)}
                className={`relative pointer-events-auto min-h-[48px] min-w-[76px] flex flex-col items-center justify-center rounded-md border px-2.5 py-1.5 transition-all cursor-pointer shrink-0 ${
                  isActive
                    ? isOutOfMag
                      ? 'border-rose-400 bg-[#1a0d14]/95 text-white shadow-[0_0_16px_rgba(244,63,94,0.28)]'
                      : 'border-amber-400 bg-[#0d1829]/95 text-white shadow-[0_0_16px_rgba(251,191,36,0.28)]'
                    : isOutTotal
                      ? 'border-rose-500/35 bg-[#120b12]/88 text-slate-400 hover:border-rose-400/60'
                      : 'border-white/25 bg-[#080f1c]/90 text-slate-300 hover:border-cyan-400/60'
                }`}
              >
                <span className="absolute top-0.5 left-1 text-[9px] font-mono-num text-slate-400">
                  {index + 1}
                </span>
                <div className={isActive ? 'text-white' : 'text-slate-300'}>
                  <WeaponIconSvg id={wp.id} />
                </div>
                <div className="mt-0.5 text-[10px] font-semibold text-slate-200 whitespace-nowrap">
                  {wp.name.split(' ')[0]}
                </div>
                <div className="mt-0.5 flex items-baseline gap-1 font-mono-num text-[10px] leading-none">
                  <span
                    className={
                      isOutOfMag
                        ? 'font-bold text-rose-400'
                        : isActive
                          ? 'font-bold text-amber-300'
                          : 'font-semibold'
                    }
                  >
                    {mag}
                  </span>
                  <span className="text-slate-400">/ {reserve}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile-Friendly Touch Controls: Left Virtual Joystick + Right Action Cluster */}
      {touchMode && (
        <>
          {/* Left Virtual Movement Joystick */}
          <div
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            className="pointer-events-auto touch-none fixed bottom-4 left-4 z-30 w-28 h-28 md:w-32 md:h-32 rounded-full bg-[#08111f]/75 border-2 border-cyan-400/45 flex items-center justify-center shadow-2xl"
            aria-label="Movement joystick"
          >
            <div className="w-20 h-20 rounded-full border border-white/15 pointer-events-none" />
            <div
              className={`absolute w-12 h-12 rounded-full border-2 shadow-lg pointer-events-none transition-transform duration-75 ${
                joyActive
                  ? 'bg-cyan-400/45 border-cyan-300'
                  : 'bg-slate-200/20 border-white/45'
              }`}
              style={{
                transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)`
              }}
            />
            <span className="absolute -top-5 text-[10px] font-display font-semibold tracking-wider text-cyan-300/80 pointer-events-none">
              {Math.hypot(joyOffset.x, joyOffset.y) > maxJoyRadius * 0.85 ? 'SPRINT' : 'MOVE'}
            </span>
          </div>

          {/* Right Action Cluster (Shoot, Aim, Jump/Dodge, Burst, Heal) */}
          <div className="fixed bottom-5 right-5 z-30 flex flex-col items-end gap-2.5 pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              {canHeal && (
                <button
                  type="button"
                  onClick={onHeal}
                  className="min-w-[50px] min-h-[50px] rounded-full bg-[#09241d]/90 border-2 border-emerald-400/75 px-3 text-[11px] font-display font-bold text-emerald-200 shadow-lg cursor-pointer whitespace-nowrap"
                >
                  HEAL
                </button>
              )}
              <button
                type="button"
                onClick={onSpecialAbility}
                disabled={!burstReady}
                className={`w-14 h-14 rounded-full border-2 text-[11px] font-display font-bold shadow-lg cursor-pointer flex flex-col items-center justify-center ${
                  burstReady
                    ? 'bg-[#082136]/92 border-cyan-400 text-cyan-200'
                    : 'bg-[#08101c]/80 border-white/20 text-slate-400'
                }`}
              >
                <span>BURST</span>
                {!burstReady && <span className="text-[9px] font-mono-num">{Math.ceil(hud.abilities.q)}s</span>}
              </button>
              <button
                type="button"
                onClick={onTouchAimToggle}
                className={`w-14 h-14 rounded-full border-2 text-[11px] font-display font-bold shadow-lg cursor-pointer ${
                  hud.isAiming
                    ? 'bg-cyan-400 text-slate-950 border-white'
                    : 'bg-[#0a1322]/90 text-slate-200 border-white/35'
                }`}
              >
                AIM
              </button>
            </div>

            <div className="flex items-end gap-3 pointer-events-auto">
              <button
                type="button"
                onClick={onJumpOrDodge}
                className="w-15 h-15 rounded-full bg-[#0a1322]/90 border-2 border-white/40 active:bg-white/20 text-[11px] font-display font-bold text-white shadow-lg cursor-pointer flex items-center justify-center"
              >
                JUMP
              </button>

              <button
                type="button"
                onPointerDown={e => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onTouchShoot(true);
                }}
                onPointerUp={e => {
                  e.stopPropagation();
                  onTouchShoot(false);
                }}
                onPointerCancel={() => onTouchShoot(false)}
                className="touch-none w-20 h-20 rounded-full bg-rose-600/90 active:bg-rose-500 border-2 border-rose-300 text-sm font-display font-extrabold tracking-wider text-white shadow-[0_0_24px_rgba(244,63,94,0.45)] cursor-pointer flex items-center justify-center"
              >
                {activeWeapon?.melee ? 'ATTACK' : 'SHOOT'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
