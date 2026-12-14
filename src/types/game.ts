export type WeaponId = 'pistol' | 'shotgun' | 'ar' | 'sniper' | 'pipe' | 'knife' | 'katana';

export interface WeaponSpec {
  id: WeaponId;
  slot: number;
  name: string;
  type: string;
  melee: boolean;
  dmg: number;
  rpm: number;
  mag: number;
  reloadTime: number;
  spread: number;
  adsSpread: number;
  range: number;
  pellets: number;
  recoil: number;
  auto: boolean;
  unlocked: boolean;
}

export type EnemyType = 'shambler' | 'sprinter' | 'spitter' | 'boss';

export interface EnemyIntelSpec {
  id: EnemyType;
  title: string;
  hp: number;
  speed: number;
  dmg: number;
  xp: number;
  range: number;
  weakness: string;
  desc: string;
}

export interface RadarBlip {
  x: number;
  z: number;
  kind: 'loot' | 'survivor' | 'enemy' | 'boss';
}

export type CutscenePhase = 'classroom' | 'title' | 'hospital' | null;

export interface AbilityCooldowns {
  q: number;
  qMax: number;
  f: number;
  fMax: number;
  g: number;
  gMax: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  xp: number;
  xpNext: number;
  humanityXp: number;
  level: number;
  kills: number;
  headshots: number;
  rescuedCount: number;
  rescuedTotal: number;
  escortingCount: number;
  medSupplies: number;
  bandages: number;
  cleanWater: number;
  discoveredCount: number;
  discoveredTotal: number;
  hasKeycard: boolean;
  nearbyEnemies: number;
  activeSlot: number;
  weapons: WeaponSpec[];
  magAmmo: Record<string, number>;
  ammoReserve: Record<string, number>;
  reloadingProgress: number; // 0..1, 0 when not reloading
  isReloading: boolean;
  isAiming: boolean;
  isCrouching: boolean;
  isSheltered: boolean;
  isAcidSurge: boolean;
  weatherTimeLeft: number;
  zoneName: string;
  missionStage: number;
  missionTitle: string;
  missionDesc: string;
  interactPrompt: string | null;
  bossActive: boolean;
  bossHp: number;
  bossMaxHp: number;
  playerX: number;
  playerZ: number;
  camYaw: number;
  radarBlips: RadarBlip[];
  crosshairSpread: number;
  combatArmorUnlocked: boolean;
  activePerks: string[];
  abilities: AbilityCooldowns;
  modelStatus: string;
  pointerLocked: boolean;
  cutsceneActive: boolean;
  cutsceneTitleCard: boolean;
  cutscenePhase: CutscenePhase;
}

export interface StoryStageInfo {
  title: string;
  desc: string;
}

export const INITIAL_WEAPONS: WeaponSpec[] = [
  { id: 'pistol',  slot: 1, name: 'G19 Tactical',    type: 'Sidearm',       melee: false, dmg: 28,  rpm: 360, mag: 15, reloadTime: 1.35, spread: 0.015, adsSpread: 0.004, range: 78,  pellets: 1, recoil: 0.024, auto: false, unlocked: false },
  { id: 'shotgun', slot: 2, name: 'M870 Breacher',   type: 'Shotgun',       melee: false, dmg: 19,  rpm: 76,  mag: 6,  reloadTime: 2.05, spread: 0.068, adsSpread: 0.040, range: 38,  pellets: 7, recoil: 0.060, auto: false, unlocked: false },
  { id: 'ar',      slot: 3, name: 'AK-74M Carbine',  type: 'Assault Rifle', melee: false, dmg: 25,  rpm: 620, mag: 30, reloadTime: 1.75, spread: 0.024, adsSpread: 0.007, range: 95,  pellets: 1, recoil: 0.019, auto: true,  unlocked: false },
  { id: 'sniper',  slot: 4, name: 'AWM Marksman',    type: 'Sniper Rifle',  melee: false, dmg: 135, rpm: 48,  mag: 5,  reloadTime: 2.30, spread: 0.042, adsSpread: 0.001, range: 155, pellets: 1, recoil: 0.080, auto: false, unlocked: false },
  { id: 'pipe',    slot: 5, name: 'Steel Pipe',      type: 'Heavy Melee',   melee: true,  dmg: 48,  rpm: 112, mag: 0,  reloadTime: 0,    spread: 0,     adsSpread: 0,     range: 2.8, pellets: 1, recoil: 0.018, auto: false, unlocked: false },
  { id: 'knife',   slot: 6, name: 'Hunter Blade',    type: 'Melee Blade',   melee: true,  dmg: 38,  rpm: 155, mag: 0,  reloadTime: 0,    spread: 0,     adsSpread: 0,     range: 2.5, pellets: 1, recoil: 0.012, auto: false, unlocked: true  },
  { id: 'katana',  slot: 7, name: 'Eclipse Katana',  type: 'Awakened Blade',melee: true,  dmg: 82,  rpm: 105, mag: 0,  reloadTime: 0,    spread: 0,     adsSpread: 0,     range: 3.3, pellets: 1, recoil: 0.022, auto: false, unlocked: false }
];

export const ENEMY_INTEL: Record<EnemyType, EnemyIntelSpec> = {
  sprinter: {
    id: 'sprinter',
    title: 'Fast Infected',
    hp: 74,
    speed: 5.4,
    dmg: 14,
    xp: 55,
    range: 1.85,
    weakness: 'Low stagger threshold; use Cyan Burst or Shotgun blasts to halt their rush.',
    desc: 'Hyper-metabolic infected that sprint down dark corridors and leap at close range.'
  },
  shambler: {
    id: 'shambler',
    title: 'Mutated Infected',
    hp: 115,
    speed: 2.6,
    dmg: 18,
    xp: 48,
    range: 1.95,
    weakness: 'Headshots deal 1.8x critical damage; watch for their heavy wind-up smash.',
    desc: 'Heavy hospital & street hosts reinforced with dense crystalline bone growths.'
  },
  spitter: {
    id: 'spitter',
    title: 'Acid Mutant',
    hp: 108,
    speed: 3.0,
    dmg: 19,
    xp: 75,
    range: 18.5,
    weakness: 'Use vehicles and walls to block corrosive bile bolts, or dodge (Space) sideways.',
    desc: 'Acid-rain mutated host lined with glowing bio-pustules that launch pressurized acid.'
  },
  boss: {
    id: 'boss',
    title: 'Subject Zero — Eclipse Behemoth',
    hp: 1250,
    speed: 3.8,
    dmg: 30,
    xp: 480,
    range: 2.9,
    weakness: 'Aim for its horned head core and dodge (Space) before its cyan shockwave lunge.',
    desc: 'Colossal horned apex mutant radiating unstable cyan-violet Eclipse energy.'
  }
};

export const STORY_STAGES: StoryStageInfo[] = [
  {
    title: 'Mission 1: Escape the Hospital',
    desc: 'Search Ward 302 for supplies & a weapon, grab the Reception Keycard & Pistol, and unlock the Hospital Exit.'
  },
  {
    title: 'Mission 2: Find Medical Supplies & Clean Water',
    desc: 'Explore the abandoned streets and Kurokawa Pharmacy Mart (West) to gather medicine, bandages, and clean water.'
  },
  {
    title: 'Mission 3: Rescue & Treat Civilians',
    desc: 'Locate trapped and injured civilians across the city, interact to give aid, and help at least 3 survivors.'
  },
  {
    title: 'Mission 4: Protect Survivors & Defeat Subject Zero',
    desc: 'Escort survivors away from danger and confront Subject Zero in Quarantine Plaza when the threat awakens.'
  },
  {
    title: 'Mission 5: Escort to Aegis Shelter',
    desc: 'Guide remaining survivors into the green UV Safe Shelter (South-West) and activate the Extraction Beacon.'
  }
];
