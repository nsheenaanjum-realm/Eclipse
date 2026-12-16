import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { VRMLoaderPlugin, type VRM } from '@pixiv/three-vrm';

import { SoundEngine } from '../audio/SoundEngine';
import {
  ENEMY_INTEL,
  INITIAL_WEAPONS,
  STORY_STAGES,
  type CutscenePhase,
  type EnemyType,
  type HudSnapshot,
  type RadarBlip,
  type WeaponId,
  type WeaponSpec
} from '../types/game';
import {
  buildAnimeRig,
  CharacterAnimator,
  SHARED_HUMANOID_CLIPS,
  type HumanoidRig,
  type RigBuildOptions
} from './humanoidRig';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { createWeaponMesh, type WeaponMeshObject } from './weapons';
import { buildCityWorld, type WorldGeometryData } from './worldBuilder';

export interface GameEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onDialogue: (speaker: string, text: string, durationSec?: number) => void;
  onToast: (message: string) => void;
  onFloatingDamage: (screenX: number, screenY: number, dmg: number, isCrit: boolean) => void;
  onHitMarker: (isCrit: boolean) => void;
  onDamageFlash: (opacity: number) => void;
  onToggleIntel: () => void;
  onGameEnd: (
    victory: boolean,
    summary: { level: number; kills: number; headshots: number; rescued: number; humanityXp?: number }
  ) => void;
  onContextLost: (lost: boolean) => void;
}

type SurvivorAidNeed = 'medicine' | 'bandage' | 'water' | 'escort' | 'talk';

interface LootItem {
  group: THREE.Group;
  type: 'weapon' | 'ammo' | 'medkit' | 'bandage' | 'water' | 'katana' | 'keycard';
  data: {
    weaponId?: WeaponId;
    ammo?: number;
    heal?: number;
    medCount?: number;
    bandageCount?: number;
    waterCount?: number;
    label: string;
  };
  collected: boolean;
  label: string;
}

interface SurvivorEntity {
  name: string;
  role: string;
  injured: boolean;
  aidNeed: SurvivorAidNeed;
  pleaLine: string;
  renReply: string;
  rig: HumanoidRig;
  anim: CharacterAnimator;
  pos: THREE.Vector3;
  rescued: boolean;
  following: boolean;
  escortedToShelter: boolean;
  triggersAmbush?: boolean;
  beacon: THREE.Mesh;
  medRing: THREE.Group;
  healTimer: number;
  label: string;
}

interface EnemyEntity {
  type: EnemyType;
  spec: (typeof ENEMY_INTEL)[EnemyType];
  rig: HumanoidRig;
  anim: CharacterAnimator;
  pos: THREE.Vector3;
  hp: number;
  maxHp: number;
  alive: boolean;
  alerted: boolean;
  attackCd: number;
  windupTimer: number;
  staggerCd: number;
  scanGlowTimer: number;
  deadTimer: number;
  bodyHitbox: THREE.Mesh;
  headHitbox: THREE.Mesh;
  barGroup: THREE.Group;
  barFill: THREE.Mesh;
}

interface CyanWaveVfx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface ProjectileEntity {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  dmg: number;
}

interface TracerEntity {
  line: THREE.Line;
  life: number;
}

interface ParticleEntity {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camBack = new THREE.Vector3();
const _pivot = new THREE.Vector3();
const _centerOrigin = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _muzzleWorld = new THREE.Vector3();
const _aimTarget = new THREE.Vector3();
const _camOrigin = new THREE.Vector3();
const _camRayDir = new THREE.Vector3();
const _baseDir = new THREE.Vector3();
const _perpU = new THREE.Vector3();
const _perpV = new THREE.Vector3();
const _headWorld = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _ndc = new THREE.Vector2(0, 0);
const _projVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private cb: GameEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private worldData: WorldGeometryData;
  private envMap: THREE.Texture | null = null;
  private pmremGenerator: THREE.PMREMGenerator;
  private sfx = new SoundEngine();
  private clock = new THREE.Clock();
  private raycaster = new THREE.Raycaster();
  private gltfLoader = new GLTFLoader();

  private frameId = 0;
  private disposed = false;
  private started = false;
  private paused = false;
  private gameOver = false;
  private pointerLocked = false;

  // Awakening Cutscene state
  private cutsceneActive = false;
  private cutscenePhase: CutscenePhase = null;
  private cutsceneTime = 0;
  private cutsceneStep = 0;
  private auraPoints!: THREE.Points;
  private auraPositions!: Float32Array;
  private holoInterfaceGroup!: THREE.Group;
  private cyanWaves: CyanWaveVfx[] = [];

  // Rain, Lightning & Ambient Echoes
  private rainCount = 1100;
  private rainGeo!: THREE.BufferGeometry;
  private rainMat!: THREE.LineBasicMaterial;
  private weather = { isAcidSurge: false, timer: 18, acidTick: 0 };
  private lightningTimer = 6.5;
  private ambientRumbleTimer = 15.0;
  private muzzleFlashTimer = 0;

  // Entities
  private lootItems: LootItem[] = [];
  private survivors: SurvivorEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private tracers: TracerEntity[] = [];
  private particles: ParticleEntity[] = [];
  private extraMixers: THREE.AnimationMixer[] = [];

  // Weapons & Player
  private weapons: WeaponSpec[] = INITIAL_WEAPONS.map(w => ({ ...w }));
  private renRig!: HumanoidRig;
  private renAnim!: CharacterAnimator;
  private customVrm: VRM | null = null;
  private modelStatus = 'Sculpted Anime SkinnedMesh (17 Bones + AnimationMixer)';

  private player = {
    pos: new THREE.Vector3(-4.2, 0, 42.0),
    vel: new THREE.Vector3(),
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    xp: 0,
    xpNext: 100,
    humanityXp: 0,
    level: 1,
    kills: 0,
    headshots: 0,
    rescuedCount: 0,
    medSupplies: 1,
    bandages: 1,
    cleanWater: 1,
    discoveredZones: new Set<string>(['Kurokawa Hospital']),
    hasKeycard: false,
    crouching: false,
    grounded: true,
    dodging: 0,
    dodgeDir: new THREE.Vector3(),
    reloading: 0,
    reloadTotal: 1,
    shootTimer: 0,
    meleeTimer: 0,
    landingTimer: 0,
    combatStanceTimer: 0,
    hitTimer: 0,
    stepTimer: 0,
    activeSlot: 5, // Hunter Blade
    abilities: { q: 0, qMax: 8, f: 0, fMax: 10, g: 0, gMax: 16 },
    ammoReserve: { pistol: 36, shotgun: 12, ar: 0, sniper: 0 } as Record<string, number>,
    magAmmo: { pistol: 15, shotgun: 6, ar: 30, sniper: 5 } as Record<string, number>,
    weaponMesh: null as WeaponMeshObject | null
  };

  // Yaw = 0 -> Camera behind Ren (+Z) looking straight North (-Z) down the ward & city street!
  private camState = {
    yaw: 0,
    pitch: 0.16,
    dist: 3.85,
    targetDist: 3.85,
    clippedDist: 3.85,
    recoilPitch: 0,
    recoilYaw: 0
  };

  private story = {
    stage: 0,
    bossSpawned: false,
    bossDefeated: false
  };

  private intelFlags = {
    enemyWarned: false,
    medWarned: false,
    acidWarned: false,
    survivorWarned: false,
    lowAmmoWarned: false
  };

  private keys: Record<string, boolean> = {};
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private touchFiring = false;
  private touchAiming = false;
  private touchMove = { x: 0, y: 0 };
  private armCarryBlend = 0;
  private hudEmitAccum = 0;

  constructor(container: HTMLElement, callbacks: GameEngineCallbacks) {
    this.container = container;
    this.cb = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance'
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1424);
    this.scene.fog = new THREE.FogExp2(0x0c1628, 0.0125);

    this.camera = new THREE.PerspectiveCamera(
      60,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      240
    );

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envMap = this.pmremGenerator.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envMap;
    roomEnv.dispose();

    const hemiLight = new THREE.HemisphereLight(0x88b4e6, 0x1b2230, 0.9);
    this.scene.add(hemiLight);

    const moonLight = new THREE.DirectionalLight(0xffeedd, 1.45);
    moonLight.position.set(35, 58, 28);
    moonLight.castShadow = !this.isSoftwareGl;
    moonLight.shadow.mapSize.set(2048, 2048);
    moonLight.shadow.camera.near = 5;
    moonLight.shadow.camera.far = 160;
    const d = 62;
    moonLight.shadow.camera.left = -d;
    moonLight.shadow.camera.right = d;
    moonLight.shadow.camera.top = d;
    moonLight.shadow.camera.bottom = -d;
    moonLight.shadow.bias = -0.0005;
    moonLight.shadow.normalBias = 0.02;
    this.scene.add(moonLight);

    const rimLight = new THREE.DirectionalLight(0x4ea8ff, 0.65);
    rimLight.position.set(-40, 28, -36);
    this.scene.add(rimLight);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.worldData = buildCityWorld(this.scene, this.textures, !this.isSoftwareGl);

    this.gltfLoader.register(parser => new VRMLoaderPlugin(parser));

    this.initRain();
    this.initAwakeningAura();

    // Build Ren in Ward 302 beside his hospital bed facing North (-Z)
    this.renRig = buildAnimeRig({
      isRen: true,
      hairStyle: 'ren',
      combatOutfit: false,
      contactShadowMap: this.textures.contactShadowMap,
      renJacketMap: this.textures.renJacketMap,
      renJacketBump: this.textures.renJacketBump,
      renPantsCargoMap: this.textures.renPantsCargoMap,
      renLeatherBump: this.textures.renLeatherBump,
      renBootLaceMap: this.textures.renBootLaceMap,
      renBootLaceBump: this.textures.renBootLaceBump
    });
    this.renRig.root.position.copy(this.player.pos);
    this.renRig.root.rotation.y = Math.PI;
    this.scene.add(this.renRig.root);
    this.renAnim = new CharacterAnimator(this.renRig);
    this.equipWeapon(5);

    this.populateLootAndSurvivors();
    this.spawnInitialEnemies();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHudSnapshot();
    this.startLoop();
  }

  private initRain(): void {
    this.rainGeo = new THREE.BufferGeometry();
    const rainPos = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 46;
      const ry = Math.random() * 24;
      const rz = (Math.random() - 0.5) * 46;
      rainPos[i * 6 + 0] = rx;
      rainPos[i * 6 + 1] = ry;
      rainPos[i * 6 + 2] = rz;
      rainPos[i * 6 + 3] = rx - 0.08;
      rainPos[i * 6 + 4] = ry - 0.85;
      rainPos[i * 6 + 5] = rz;
    }
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainMat = new THREE.LineBasicMaterial({ color: 0x76b8ff, transparent: true, opacity: 0.44 });
    const rainMesh = new THREE.LineSegments(this.rainGeo, this.rainMat);
    rainMesh.frustumCulled = false;
    this.scene.add(rainMesh);
  }

  private initAwakeningAura(): void {
    const count = 90;
    this.auraPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.4 + Math.random() * 1.4;
      this.auraPositions[i * 3 + 0] = Math.cos(ang) * rad;
      this.auraPositions[i * 3 + 1] = Math.random() * 2.2;
      this.auraPositions[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.auraPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x38e8ff,
      size: 0.09,
      transparent: true,
      opacity: 0.88,
      depthWrite: false
    });
    this.auraPoints = new THREE.Points(geo, mat);
    this.auraPoints.visible = false;
    this.scene.add(this.auraPoints);

    // 3D Floating Intel System Hologram Interface beside Ren's bed
    this.holoInterfaceGroup = new THREE.Group();
    const ringOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.012, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.85 })
    );
    const ringInner = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.009, 8, 30),
      new THREE.MeshBasicMaterial({ color: 0x8ef6ff, transparent: true, opacity: 0.65 })
    );
    const holoPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.34),
      new THREE.MeshBasicMaterial({ color: 0x1688b8, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
    );
    holoPanel.position.set(0.48, 0.06, 0);
    this.holoInterfaceGroup.add(ringOuter, ringInner, holoPanel);
    this.holoInterfaceGroup.visible = false;
    this.scene.add(this.holoInterfaceGroup);
  }

  private spawnLoot(
    type: LootItem['type'],
    pos: THREE.Vector3,
    data: LootItem['data']
  ): void {
    const g = new THREE.Group();
    g.position.copy(pos);
    const colorMap: Record<LootItem['type'], number> = {
      weapon: 0x38e8ff,
      ammo: 0xffb84d,
      medkit: 0x38f29a,
      bandage: 0xf8fafc,
      water: 0x38bdf8,
      katana: 0xd06bff,
      keycard: 0xffe066
    };
    const col = colorMap[type];
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.28, 0.34),
      new THREE.MeshStandardMaterial({
        color: 0x1c2736,
        emissive: col,
        emissiveIntensity: 0.28,
        roughness: 0.38,
        metalness: 0.35
      })
    );
    crate.position.y = 0.22;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 22),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.03;
    g.add(crate, ring);
    this.scene.add(g);
    this.lootItems.push({ group: g, type, data, collected: false, label: data.label });
  }

  private spawnSurvivor(
    name: string,
    role: string,
    pos: THREE.Vector3,
    hairColor: number,
    shirtColor: number,
    jacketColor: number,
    opts: {
      injured?: boolean;
      isMedic?: boolean;
      hairStyle?: RigBuildOptions['hairStyle'];
      roleArchetype?: RigBuildOptions['roleArchetype'];
      rotY?: number;
      aidNeed: SurvivorAidNeed;
      pleaLine: string;
      renReply: string;
      triggersAmbush?: boolean;
    }
  ): void {
    const injured = opts.injured ?? true;
    const isMedic = opts.isMedic ?? false;
    const rig = buildAnimeRig({
      hairColor,
      shirtColor,
      jacketColor,
      hairStyle: opts.hairStyle ?? (isMedic ? 'doctor' : 'survivor'),
      roleArchetype: opts.roleArchetype ?? (isMedic ? 'doctor' : 'civilian'),
      isMedic,
      contactShadowMap: this.textures.contactShadowMap
    });
    rig.root.position.copy(pos);
    if (opts.rotY !== undefined) rig.root.rotation.y = opts.rotY;
    this.scene.add(rig.root);
    const anim = new CharacterAnimator(rig);
    anim.play(injured ? 'crouch' : 'idle');
    const beacon = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.56, 22),
      new THREE.MeshBasicMaterial({
        color: opts.aidNeed === 'talk' ? 0x38e8ff : 0x38f29a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78
      })
    );
    beacon.rotation.x = -Math.PI * 0.5;
    beacon.position.y = 0.035;
    rig.root.add(beacon);

    // Circular Cyan Medical Hologram Ring
    const medRing = new THREE.Group();
    medRing.position.set(0, 1.05, 0);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.016, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x4ef2d2, transparent: true, opacity: 0.9 })
    );
    medRing.add(halo);
    for (let n = 0; n < 4; n++) {
      const node = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.055, 0),
        new THREE.MeshBasicMaterial({ color: 0x8efaff })
      );
      const a = (n / 4) * Math.PI * 2;
      node.position.set(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0);
      medRing.add(node);
    }
    medRing.visible = false;
    rig.root.add(medRing);

    const actionText =
      opts.aidNeed === 'talk'
        ? 'Speak with'
        : opts.aidNeed === 'water'
          ? 'Give Clean Water'
          : opts.aidNeed === 'bandage'
            ? 'Apply Bandages'
            : opts.aidNeed === 'medicine'
              ? 'Give Medicine'
              : 'Escort to Shelter';

    this.survivors.push({
      name,
      role,
      injured,
      aidNeed: opts.aidNeed,
      pleaLine: opts.pleaLine,
      renReply: opts.renReply,
      rig,
      anim,
      pos: rig.root.position,
      rescued: false,
      following: false,
      escortedToShelter: false,
      triggersAmbush: opts.triggersAmbush,
      beacon,
      medRing,
      healTimer: 0,
      label: `${actionText} — ${name}`
    });
  }

  private populateLootAndSurvivors(): void {
    // Ward 302 Patient Room Gear (Steel Pipe + Medicine Cabinet + Clean Water)
    this.spawnLoot('weapon', new THREE.Vector3(-4.8, 0, 39.2), {
      weaponId: 'pipe',
      ammo: 0,
      label: 'Take Steel Pipe'
    });
    this.spawnLoot('medkit', new THREE.Vector3(-13.2, 0, 48.2), {
      heal: 35,
      medCount: 2,
      label: 'Search Medicine Cabinet (+2 Medkits)'
    });
    this.spawnLoot('water', new THREE.Vector3(-9.0, 0, 46.5), {
      waterCount: 2,
      label: 'Collect Clean Water (+2)'
    });

    // Hospital Reception Keycard + G19 Security Case + Trauma Kit + Bandages
    this.spawnLoot('keycard', new THREE.Vector3(8.6, 0, 30.6), {
      label: 'Collect Hospital Keycard'
    });
    this.spawnLoot('weapon', new THREE.Vector3(7.0, 0, 27.6), {
      weaponId: 'pistol',
      ammo: 45,
      label: 'Take G19 Tactical Pistol'
    });
    this.spawnLoot('medkit', new THREE.Vector3(-10.8, 0, 31.2), {
      heal: 40,
      medCount: 1,
      label: 'Emergency Trauma Kit (+1 Medkit)'
    });
    this.spawnLoot('bandage', new THREE.Vector3(-7.2, 0, 29.5), {
      bandageCount: 2,
      label: 'Take Sterile Bandages (+2)'
    });

    // Outside Hospital Abandoned Street Supplies
    this.spawnLoot('weapon', new THREE.Vector3(-1.5, 0, 17.5), {
      weaponId: 'ar',
      ammo: 90,
      label: 'Take AK-74M Carbine'
    });
    this.spawnLoot('bandage', new THREE.Vector3(-10.5, 0, 13.0), {
      bandageCount: 2,
      label: 'Search Ambulance Kit (+2 Bandages)'
    });
    this.spawnLoot('water', new THREE.Vector3(11.5, 0, 14.5), {
      waterCount: 2,
      label: 'Collect Bottled Water (+2)'
    });

    // Pharmacy Mart Supplies
    this.spawnLoot('weapon', new THREE.Vector3(-34, 0, 12.5), {
      weaponId: 'shotgun',
      ammo: 24,
      label: 'Take M870 Breacher Shotgun'
    });
    this.spawnLoot('ammo', new THREE.Vector3(-28, 0, 2.5), {
      ammo: 60,
      label: 'Scavenge Ammo Crate'
    });
    this.spawnLoot('medkit', new THREE.Vector3(-39, 0, 4.5), {
      heal: 50,
      medCount: 2,
      label: 'Pharmacy Medicine (+2 Medkits)'
    });
    this.spawnLoot('water', new THREE.Vector3(-26.5, 0, 12.5), {
      waterCount: 2,
      label: 'Pharmacy Clean Water (+2)'
    });
    this.spawnLoot('bandage', new THREE.Vector3(-33, 0, 1.0), {
      bandageCount: 3,
      label: 'Pharmacy Bandages (+3)'
    });

    // Police Outpost & Rooftop Supplies
    this.spawnLoot('weapon', new THREE.Vector3(28, 4.9, 2), {
      weaponId: 'sniper',
      ammo: 20,
      label: 'Take AWM Marksman Sniper'
    });
    this.spawnLoot('katana', new THREE.Vector3(38, 0, 3), {
      weaponId: 'katana',
      ammo: 0,
      label: 'Take Eclipse Katana'
    });
    this.spawnLoot('medkit', new THREE.Vector3(36, 4.9, 11), {
      heal: 60,
      medCount: 1,
      label: 'Rooftop Trauma Kit (+1 Medkit)'
    });
    this.spawnLoot('water', new THREE.Vector3(31, 0, 12), {
      waterCount: 2,
      label: 'Outpost Water Reserves (+2)'
    });

    // Quarantine Plaza Supplies
    this.spawnLoot('ammo', new THREE.Vector3(2, 0, -17), {
      ammo: 75,
      label: 'Quarantine Ammo Drop'
    });
    this.spawnLoot('medkit', new THREE.Vector3(-8, 0, -24), {
      heal: 55,
      medCount: 1,
      label: 'Field Syringe (+1 Medkit)'
    });

    // Kurokawa Hospital Characters (Elderly Patient, Nurse, Doctor & Child)
    this.spawnSurvivor('Grandpa Takeshi', 'Elderly Ward Patient', new THREE.Vector3(-7.6, 0, 39.2), 0xd8dee9, 0x8b6f56, 0x5c6d63, {
      injured: false,
      roleArchetype: 'elderly',
      hairStyle: 'elderly',
      rotY: 0.45,
      aidNeed: 'water',
      pleaLine: 'My throat feels dry as dust since the sirens started... could you spare clean water, young man?',
      renReply: 'Here, take a bottle of clean water, sir. Stay behind the ward beds until the corridor is secure.'
    });
    this.spawnSurvivor('Nurse Elena', 'Ward 302 Triage Nurse', new THREE.Vector3(-3.0, 0, 32.8), 0x7c3e26, 0x1b8a99, 0x2299a8, {
      injured: false,
      isMedic: true,
      roleArchetype: 'nurse',
      hairStyle: 'nurse',
      rotY: -0.25,
      aidNeed: 'bandage',
      pleaLine: 'Ren, you are awake! Two patients in the west hall took cuts when the windows cracked—spare any bandages?',
      renReply: 'Take these sterile bandages, Nurse Elena. I will clear the lobby and find the exit keycard.'
    });
    this.spawnSurvivor('Dr. Sato', 'Emergency Physician', new THREE.Vector3(6.6, 0, 30.8), 0x1e2430, 0xdbe6f2, 0xeef3f8, {
      injured: false,
      isMedic: true,
      roleArchetype: 'doctor',
      hairStyle: 'doctor',
      rotY: -1.1,
      aidNeed: 'talk',
      pleaLine: 'Security locked the south glass doors when the blackout hit. Check behind the reception desk for the keycard.',
      renReply: 'Got it, Doctor. Keep everyone behind the counter until I get these doors unlocked.'
    });
    this.spawnSurvivor('Hana', 'Hospitalized Child', new THREE.Vector3(5.3, 0, 31.6), 0x2a1d1a, 0xf472b6, 0xf9a8d4, {
      injured: false,
      roleArchetype: 'child',
      hairStyle: 'child',
      rotY: -0.9,
      aidNeed: 'talk',
      pleaLine: 'Are the scary things outside gone yet? Dr. Sato said someone brave would help us...',
      renReply: 'Stay close to Dr. Sato, Hana. I promise I will make sure everyone gets help.'
    });

    // 7 City Civilians Needing Medical Treatment, Bandages, Water, Protection & Escort
    this.spawnSurvivor('Aoi', 'Dehydrated Student', new THREE.Vector3(-5.2, 0, 12.5), 0x161922, 0x3b4963, 0x222c3c, {
      injured: true,
      roleArchetype: 'civilian',
      hairStyle: 'survivor',
      aidNeed: 'water',
      pleaLine: 'Please... my throat is burning from the ash. Do you have any clean drinking water?',
      renReply: 'Here, drink this slowly. Stay tucked behind the barricade until the air clears.'
    });
    this.spawnSurvivor('Yuto', 'Injured Paramedic', new THREE.Vector3(-10.5, 0, 10.5), 0x1a1c22, 0x1b8a99, 0x2299a8, {
      injured: true,
      isMedic: true,
      roleArchetype: 'nurse',
      hairStyle: 'nurse',
      aidNeed: 'bandage',
      pleaLine: 'I caught shattered glass when the ambulance flipped... I need bandages to stop the bleeding.',
      renReply: 'Hold still—I have sterile bandages. Let me wrap that wound right now.'
    });
    this.spawnSurvivor('Dr. Haruka', 'Kurokawa Surgeon', new THREE.Vector3(-38.5, 0, 12), 0x161a24, 0xe8f6ff, 0xf2f6fc, {
      injured: false,
      isMedic: true,
      roleArchetype: 'doctor',
      hairStyle: 'doctor',
      aidNeed: 'escort',
      pleaLine: 'Thank goodness someone made it! Escort me to the Aegis UV Shelter—I can treat the wounded there.',
      renReply: 'Stay close behind me, Doctor. I will get you safely to the Aegis Shelter.'
    });
    this.spawnSurvivor('Kenji', 'Elderly Shopkeeper', new THREE.Vector3(-29.5, 0, 7.2), 0xd2d8e0, 0x6b5b4d, 0x454a54, {
      injured: true,
      roleArchetype: 'elderly',
      hairStyle: 'elderly',
      aidNeed: 'water',
      pleaLine: 'I locked myself inside the pharmacy, but my clean water ran out hours ago...',
      renReply: 'Take these bottles, sir. Stay under the pharmacy roof until the rain settles.'
    });
    this.spawnSurvivor('Sora', 'Trapped Civilian', new THREE.Vector3(-14.5, 0, -14), 0x3b2620, 0xdbe5f2, 0x3a485e, {
      injured: true,
      roleArchetype: 'civilian',
      hairStyle: 'survivor',
      aidNeed: 'bandage',
      triggersAmbush: true,
      pleaLine: 'Something followed me down this street! Help me wrap this injury before they close in!',
      renReply: 'I have bandages—stay down behind me! I will protect you from whatever comes.'
    });
    this.spawnSurvivor('Kaito', 'Defense Volunteer', new THREE.Vector3(26, 0, 13), 0x1b2029, 0x384354, 0x263547, {
      injured: true,
      roleArchetype: 'civilian',
      hairStyle: 'survivor',
      aidNeed: 'medicine',
      pleaLine: 'The outpost took a beating... I need real medicine or this fever will finish me.',
      renReply: 'Take this medical kit. Catch your breath—I have cleared the entrance.'
    });
    this.spawnSurvivor('Mina', 'Signal Operator', new THREE.Vector3(26, 4.9, 13), 0x7a3444, 0xfff0f4, 0x312b40, {
      injured: false,
      roleArchetype: 'civilian',
      hairStyle: 'survivor',
      aidNeed: 'escort',
      pleaLine: 'I kept the rooftop distress beacon alive, but I cannot cross the streets alone. Escort me to safety?',
      renReply: 'Follow my lead down the stairs. We are heading straight to the Aegis UV Shelter.'
    });
  }

  private spawnEnemy(type: EnemyType, pos: THREE.Vector3): EnemyEntity {
    const spec = ENEMY_INTEL[type];
    const isBoss = type === 'boss';
    const rig = buildAnimeRig({
      scale: isBoss ? 1.54 : type === 'sprinter' ? 0.96 : 1.04,
      skinColor: isBoss ? 0x3c4b5c : type === 'spitter' ? 0x628c6b : type === 'sprinter' ? 0x6b6068 : 0x828c92,
      hairColor: isBoss ? 0x0b0e12 : 0x262930,
      eyeColor: isBoss ? 0x38e8ff : type === 'spitter' ? 0x4ef294 : 0xff3b4e,
      jacketColor: isBoss ? 0x141b2a : type === 'shambler' ? 0xcad6e3 : 0x2c303a,
      pantsColor: 0x20242c,
      isInfected: true,
      enemyVariant: type,
      bald: true,
      contactShadowMap: this.textures.contactShadowMap
    });
    rig.root.position.copy(pos);
    this.scene.add(rig.root);

    const bodyHitbox = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.35, 0.78, 4, 8),
      new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
    );
    bodyHitbox.position.y = 0.78;
    rig.root.add(bodyHitbox);

    const headHitbox = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
    );
    if (rig.headBone) {
      headHitbox.position.set(0, 0.11, 0);
      rig.headBone.add(headHitbox);
    } else {
      headHitbox.position.set(0, 1.72, 0);
      rig.root.add(headHitbox);
    }

    const barFrame = new THREE.Mesh(
      new THREE.PlaneGeometry(1.10, 0.135),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    const barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 0.105),
      new THREE.MeshBasicMaterial({ color: 0x050912, side: THREE.DoubleSide })
    );
    barBg.position.z = 0.002;
    const barFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 0.072),
      new THREE.MeshBasicMaterial({
        color: type === 'spitter' ? 0x38f29a : type === 'sprinter' ? 0xf97316 : 0xff3b5c,
        side: THREE.DoubleSide
      })
    );
    barFill.position.z = 0.006;
    const barGroup = new THREE.Group();
    barGroup.position.set(0, isBoss ? 2.15 : 2.02, 0);
    barGroup.add(barFrame, barBg, barFill);
    barGroup.visible = !isBoss;
    rig.root.add(barGroup);

    const enemy: EnemyEntity = {
      type,
      spec,
      rig,
      anim: new CharacterAnimator(rig),
      pos: rig.root.position,
      hp: spec.hp,
      maxHp: spec.hp,
      alive: true,
      alerted: false,
      attackCd: 0,
      windupTimer: 0,
      staggerCd: 0,
      scanGlowTimer: 0,
      deadTimer: 0,
      bodyHitbox,
      headHitbox,
      barGroup,
      barFill
    };
    bodyHitbox.userData = { enemy, isHead: false };
    headHitbox.userData = { enemy, isHead: true };
    this.enemies.push(enemy);
    return enemy;
  }

  private spawnInitialEnemies(): void {
    // Only 2 infected inside Kurokawa Hospital for tense escape pacing
    this.spawnEnemy('shambler', new THREE.Vector3(0.0, 0, 34.5));
    this.spawnEnemy('sprinter', new THREE.Vector3(-5.5, 0, 28.0));

    // Mostly empty, atmospheric abandoned city with small 2-enemy encounter pockets
    // Pocket 1: Pharmacy Approach
    this.spawnEnemy('shambler', new THREE.Vector3(-18.5, 0, 8.5));
    this.spawnEnemy('sprinter', new THREE.Vector3(-20.5, 0, 3.8));

    // Pocket 2: Police Outpost Perimeter
    this.spawnEnemy('shambler', new THREE.Vector3(24.5, 0, 5.2));
    this.spawnEnemy('sprinter', new THREE.Vector3(29.5, 0, 10.5));

    // Pocket 3: Mutated Spitter guards (Rooftop & Plaza outer edge)
    this.spawnEnemy('spitter', new THREE.Vector3(35.5, 4.9, 7.5));
    this.spawnEnemy('spitter', new THREE.Vector3(6.5, 0, -24.5));
  }

  // =========================================================================
  // 2-ACT CINEMATIC: CLASSROOM OPENING -> ECLIPSE HOSPITAL AWAKENING
  // =========================================================================
  public startGame(): void {
    this.sfx.init();
    this.started = true;
    this.paused = false;

    this.cutsceneActive = true;
    this.cutscenePhase = 'classroom';
    this.cutsceneTime = 0;
    this.cutsceneStep = 0;

    // Act 1: Kurokawa High Classroom seat (0, 0, 91.5)
    this.player.pos.set(0, 0, 91.55);
    this.renRig.root.position.copy(this.player.pos);
    this.renRig.root.rotation.y = Math.PI;
    this.renRig.setEyeGlow(0);
    this.renRig.setEyesClosed(0);
    this.renAnim.play('classroom', 0.05, false);
    if (this.player.weaponMesh) this.player.weaponMesh.visible = false;

    this.auraPoints.visible = false;
    this.holoInterfaceGroup.visible = false;

    this.cb.onDialogue('KUROKAWA HIGH · CLASS 2-B', 'Before the sky tore open, everything seemed normal...', 2.4);
    this.emitHudSnapshot();
  }

  public skipCutscene(): void {
    if (!this.cutsceneActive) return;
    this.finishCutscene();
  }

  private finishCutscene(): void {
    this.cutsceneActive = false;
    this.cutscenePhase = null;
    this.auraPoints.visible = false;
    this.holoInterfaceGroup.visible = false;
    this.renRig.setEyesClosed(0);
    this.renRig.setEyeGlow(0.75);

    // Place Ren inside Ward 302 beside his hospital bed facing East toward the doorway & steel pipe
    this.player.pos.set(-3.2, 0, 41.2);
    this.renRig.root.position.copy(this.player.pos);
    this.renRig.root.rotation.y = Math.PI;
    this.camState.yaw = 0;
    this.camState.pitch = 0.16;
    this.camState.dist = 3.85;
    this.camState.targetDist = 3.85;
    this.camState.clippedDist = 3.85;
    this.camera.position.set(this.player.pos.x + 0.42, 1.82, this.player.pos.z + 3.85);
    this.camera.lookAt(this.player.pos.x + 0.25, 1.25, this.player.pos.z - 14);
    this.camera.updateMatrixWorld();

    if (this.player.weaponMesh) this.player.weaponMesh.visible = true;
    this.renAnim.play('idle', 0.2);

    this.cb.onDialogue(
      'INTEL SYSTEM',
      'Your location is Kurokawa Hospital. Your first mission is to escape the hospital.',
      5.5
    );
    this.requestPointerLock();
    this.emitHudSnapshot();
  }

  private updateCutscene(dt: number): void {
    this.cutsceneTime += dt;
    this.renAnim.update(dt);
    const t = this.cutsceneTime;

    // Act 1 (0 .. 4.0s): Classroom Opening with purple storm flash outside
    if (t < 4.0) {
      this.cutscenePhase = 'classroom';
      this.worldData.classroomFlashLight.intensity = t > 2.2 ? 6.5 + Math.sin(t * 16) * 2.5 : 1.0;
      const k = THREE.MathUtils.clamp(t / 4.0, 0, 1);
      this.camera.position.set(THREE.MathUtils.lerp(-2.6, -1.35, k), 1.48, THREE.MathUtils.lerp(90.2, 90.7, k));
      this.camera.lookAt(0, 1.18, 91.55);

      if (this.cutsceneStep === 0 && t >= 2.2) {
        this.cutsceneStep = 1;
        this.sfx.explosion();
        this.cb.onDialogue('REN', 'What is that light outside the window—?!', 1.8);
      }
      return;
    }

    // Act 2 Transition (4.0 .. 5.5s): Black Title Card "ECLIPSE: AFTER THE FALL"
    if (t < 5.5) {
      if (this.cutscenePhase !== 'title') {
        this.cutscenePhase = 'title';
        this.sfx.alarm();
        // Move Ren onto Ward 302 Hospital Bed with eyes closed
        this.player.pos.set(-4.75, 0.0, 42.0);
        this.renRig.root.position.copy(this.player.pos);
        this.renRig.root.rotation.y = Math.PI * 0.5;
        this.renRig.setEyesClosed(1);
        this.renRig.setEyeGlow(0);
        this.renAnim.play('awaken', 0.05, true);
      }
      return;
    }

    // Act 3 (5.5 .. 17.5s): Dark Hospital Room Awakening + Glowing Cyan Eyes + Particles + Holo UI
    this.cutscenePhase = 'hospital';
    this.auraPoints.visible = true;
    this.auraPoints.position.copy(this.player.pos);
    for (let i = 0; i < this.auraPositions.length / 3; i++) {
      this.auraPositions[i * 3 + 1] += 0.95 * dt;
      if (this.auraPositions[i * 3 + 1] > 2.3) this.auraPositions[i * 3 + 1] = 0.05;
    }
    this.auraPoints.geometry.attributes.position.needsUpdate = true;

    // Ren slowly opens his eyes & they glow cyan (t = 5.8 .. 7.2s)
    const eyeOpen = THREE.MathUtils.clamp((t - 5.8) / 1.4, 0, 1);
    this.renRig.setEyesClosed(1 - eyeOpen);
    this.renRig.setEyeGlow(eyeOpen * 3.4);

    // Floating 3D Holographic Interface beside Ren
    if (t >= 6.8) {
      this.holoInterfaceGroup.visible = true;
      this.holoInterfaceGroup.position.set(
        this.player.pos.x + 1.15,
        1.48 + Math.sin(t * 2.4) * 0.05,
        this.player.pos.z + 0.55
      );
      this.holoInterfaceGroup.lookAt(this.camera.position);
      this.holoInterfaceGroup.children[0].rotation.z += 0.8 * dt;
      this.holoInterfaceGroup.children[1].rotation.z -= 1.2 * dt;
    }

    if (this.cutsceneStep === 1 && t >= 6.2) {
      this.cutsceneStep = 2;
      this.sfx.chime();
      this.cb.onDialogue('INTEL SYSTEM', 'Awakening confirmed. Welcome, Ren.', 2.2);
    } else if (this.cutsceneStep === 2 && t >= 8.4) {
      this.cutsceneStep = 3;
      this.cb.onDialogue(
        'INTEL SYSTEM',
        'I am the Intel System. I will guide you through this collapsing world, identify threats, assist you in combat, and help you survive.',
        3.1
      );
    } else if (this.cutsceneStep === 3 && t >= 11.6) {
      this.cutsceneStep = 4;
      this.cb.onDialogue('REN', 'What...? Where am I? What happened?', 2.1);
    } else if (this.cutsceneStep === 4 && t >= 13.8) {
      this.cutsceneStep = 5;
      this.sfx.chime();
      this.cb.onDialogue(
        'INTEL SYSTEM',
        'Your location is Kurokawa Hospital. Multiple threats detected nearby. Your first mission is to escape the hospital.',
        3.6
      );
    }

    // Camera Push toward Ren's Face -> Step Off Bed -> Over-Shoulder Ward Framing
    if (t < 10.2) {
      const k = THREE.MathUtils.clamp((t - 5.5) / 4.7, 0, 1);
      const camX = THREE.MathUtils.lerp(-2.5, -3.55, k);
      const camY = THREE.MathUtils.lerp(1.52, 1.38, k);
      const camZ = THREE.MathUtils.lerp(43.1, 42.55, k);
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(this.player.pos.x + 0.08, 1.26, this.player.pos.z);
    } else if (t < 17.5) {
      const k = THREE.MathUtils.clamp((t - 10.2) / 7.3, 0, 1);
      const smooth = k * k * (3 - 2 * k);
      this.player.pos.x = THREE.MathUtils.lerp(-4.75, -3.2, smooth);
      this.player.pos.y = 0;
      this.player.pos.z = THREE.MathUtils.lerp(42.0, 41.2, smooth);
      this.renRig.root.position.copy(this.player.pos);
      this.renRig.root.rotation.y = THREE.MathUtils.lerp(Math.PI * 0.5, Math.PI, smooth);
      if (t > 12.0) this.renAnim.play('walk', 0.2);

      const targetCamX = this.player.pos.x + 0.42;
      const targetCamY = 1.82;
      const targetCamZ = this.player.pos.z + 3.85;
      this.camera.position.lerp(_v1.set(targetCamX, targetCamY, targetCamZ), Math.min(1, 3.0 * dt));
      this.camera.lookAt(this.player.pos.x + 0.25, 1.25, this.player.pos.z - 14);
    } else {
      this.finishCutscene();
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.touchFiring = false;
      this.keys = {};
    } else if (this.started && !this.gameOver && !this.cutsceneActive) {
      this.requestPointerLock();
    }
  }

  public requestPointerLock(): void {
    if (this.disposed || this.paused || this.gameOver || this.cutsceneActive) return;
    try {
      const maybePromise = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch {
      // Ignore pointer lock rejection
    }
  }

  public toggleMute(): boolean {
    this.sfx.muted = !this.sfx.muted;
    return this.sfx.muted;
  }

  public equipWeapon(slotIndex: number): void {
    const w = this.weapons[slotIndex];
    if (!w || !w.unlocked) return;
    if (this.player.reloading > 0) this.player.reloading = 0;
    this.muzzleFlashTimer = 0;
    this.player.shootTimer = Math.min(this.player.shootTimer, 0.12);
    this.player.activeSlot = slotIndex;
    if (this.player.weaponMesh?.userData.muzzleFlash) {
      this.player.weaponMesh.userData.muzzleFlash.visible = false;
    }
    if (this.player.weaponMesh && this.player.weaponMesh.parent) {
      this.player.weaponMesh.parent.remove(this.player.weaponMesh);
    }
    this.player.weaponMesh = createWeaponMesh(w.id);
    if (w.id === 'ar' || w.id === 'shotgun' || w.id === 'sniper') {
      this.player.weaponMesh.position.set(0, 0.008, 0.032);
    }
    if (this.cutsceneActive) this.player.weaponMesh.visible = false;
    if (this.renRig.weaponSocket) {
      this.renRig.weaponSocket.add(this.player.weaponMesh);
    }
    this.emitHudSnapshot();
  }

  public async loadExternalRenModel(url: string, label: string): Promise<string> {
    try {
      const gltf = await this.gltfLoader.loadAsync(url);
      const oldPos = this.renRig.root.position.clone();
      const oldRot = this.renRig.root.rotation.y;
      this.scene.remove(this.renRig.root);

      const vrm = gltf.userData.vrm as VRM | undefined;
      if (vrm) {
        vrm.scene.rotation.y = Math.PI;
        const wrapper = new THREE.Group();
        wrapper.add(vrm.scene);
        wrapper.position.copy(oldPos);
        wrapper.rotation.y = oldRot;
        this.scene.add(wrapper);

        const rh = vrm.humanoid.getNormalizedBoneNode('rightHand');
        const socket = new THREE.Group();
        if (rh) rh.add(socket);

        this.customVrm = vrm;
        this.renRig = {
          root: wrapper,
          weaponSocket: socket,
          setCombatArmor: () => {},
          setExpression: () => {},
          setEyeGlow: () => {},
          setEyesClosed: () => {}
        };

        const vrmMap: Record<string, Parameters<typeof vrm.humanoid.getNormalizedBoneNode>[0]> = {
          Hips: 'hips',
          Spine: 'spine',
          Chest: 'chest',
          Head: 'head',
          LeftUpperArm: 'leftUpperArm',
          LeftLowerArm: 'leftLowerArm',
          RightUpperArm: 'rightUpperArm',
          RightLowerArm: 'rightLowerArm',
          LeftUpperLeg: 'leftUpperLeg',
          LeftLowerLeg: 'leftLowerLeg',
          RightUpperLeg: 'rightUpperLeg',
          RightLowerLeg: 'rightLowerLeg'
        };
        const retargeted: Record<string, THREE.AnimationClip> = {};
        for (const [clipName, clip] of Object.entries(SHARED_HUMANOID_CLIPS)) {
          const newTracks: THREE.KeyframeTrack[] = [];
          for (const tr of clip.tracks) {
            const [bName, prop] = tr.name.split('.');
            const boneKey = vrmMap[bName];
            const vrmBone = boneKey ? vrm.humanoid.getNormalizedBoneNode(boneKey) : null;
            if (vrmBone && prop === 'quaternion') {
              newTracks.push(new THREE.QuaternionKeyframeTrack(`${vrmBone.name}.quaternion`, tr.times, tr.values));
            }
          }
          retargeted[clipName] = new THREE.AnimationClip(clipName, clip.duration, newTracks);
        }
        this.renAnim = new CharacterAnimator(this.renRig, retargeted);
        this.modelStatus = `VRM Loaded (${label})`;
      } else {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const h = box.max.y - box.min.y || 1.75;
        model.scale.setScalar(1.75 / h);
        model.traverse(o => {
          if ((o as THREE.Mesh).isMesh) {
            o.castShadow = !this.isSoftwareGl;
            o.receiveShadow = true;
          }
        });
        const wrapper = new THREE.Group();
        wrapper.add(model);
        wrapper.position.copy(oldPos);
        wrapper.rotation.y = oldRot;
        this.scene.add(wrapper);

        this.customVrm = null;
        this.renRig = {
          root: wrapper,
          weaponSocket: wrapper,
          setCombatArmor: () => {},
          setExpression: () => {},
          setEyeGlow: () => {},
          setEyesClosed: () => {}
        };
        const clipMap: Record<string, THREE.AnimationClip> = {};
        for (const c of gltf.animations) {
          const n = c.name.toLowerCase();
          if (n.includes('idle')) clipMap.idle = c;
          if (n.includes('walk')) clipMap.walk = c;
          if (n.includes('run')) {
            clipMap.run = c;
            clipMap.sprint = c;
          }
        }
        this.renAnim = new CharacterAnimator(this.renRig, Object.keys(clipMap).length ? clipMap : null);
        this.modelStatus = `GLB Loaded (${label}, ${gltf.animations.length} clips)`;
      }
      this.equipWeapon(this.player.activeSlot);
      this.emitHudSnapshot();
      return this.modelStatus;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Load failed';
      this.modelStatus = `Load error: ${msg}`;
      this.emitHudSnapshot();
      return this.modelStatus;
    }
  }

  public async spawnCdnSoldierTest(): Promise<string> {
    try {
      const gltf = await this.gltfLoader.loadAsync(
        'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/models/gltf/Soldier.glb'
      );
      const clone = SkeletonUtils.clone(gltf.scene);
      clone.position.copy(this.player.pos).add(new THREE.Vector3(2, 0, -2));
      clone.traverse(o => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = !this.isSoftwareGl;
      });
      this.scene.add(clone);
      const mixer = new THREE.AnimationMixer(clone);
      const runClip = gltf.animations.find(a => a.name.toLowerCase().includes('run')) || gltf.animations[0];
      if (runClip) mixer.clipAction(runClip).play();
      this.extraMixers.push(mixer);
      this.modelStatus = 'Spawned Soldier.glb scout beside Ren';
      this.emitHudSnapshot();
      return this.modelStatus;
    } catch (err) {
      return `CDN error: ${err instanceof Error ? err.message : 'Failed'}`;
    }
  }

  public resetDefaultRenRig(): string {
    const oldPos = this.renRig.root.position.clone();
    const oldRot = this.renRig.root.rotation.y;
    this.scene.remove(this.renRig.root);
    this.customVrm = null;
    this.renRig = buildAnimeRig({
      isRen: true,
      hairStyle: 'ren',
      combatOutfit: this.player.level >= 3,
      contactShadowMap: this.textures.contactShadowMap,
      renJacketMap: this.textures.renJacketMap,
      renJacketBump: this.textures.renJacketBump,
      renPantsCargoMap: this.textures.renPantsCargoMap,
      renLeatherBump: this.textures.renLeatherBump,
      renBootLaceMap: this.textures.renBootLaceMap,
      renBootLaceBump: this.textures.renBootLaceBump
    });
    this.renRig.root.position.copy(oldPos);
    this.renRig.root.rotation.y = oldRot;
    this.scene.add(this.renRig.root);
    this.renAnim = new CharacterAnimator(this.renRig);
    this.equipWeapon(this.player.activeSlot);
    this.modelStatus = 'Sculpted Anime SkinnedMesh (17 Bones + AnimationMixer)';
    this.emitHudSnapshot();
    return this.modelStatus;
  }

  // =========================================================================
  // SIMPLIFIED INPUT HANDLERS + TOUCH CONTROLS
  // =========================================================================
  private isAimingActive(): boolean {
    return this.mouseDownRight || this.touchAiming;
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMove.x = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMove.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public addCameraDelta(dx: number, dy: number): void {
    if (!this.started || this.paused || this.gameOver || this.cutsceneActive) return;
    const sens = this.isAimingActive() ? 0.0032 : 0.0046;
    this.camState.yaw -= dx * sens;
    this.camState.pitch = THREE.MathUtils.clamp(this.camState.pitch + dy * sens, -0.42, 0.85);
  }

  public setTouchFiring(firing: boolean): void {
    this.touchFiring = firing;
    if (firing && this.started && !this.paused && !this.gameOver && !this.cutsceneActive) {
      this.attemptAttack();
    }
  }

  public toggleTouchAim(): boolean {
    this.touchAiming = !this.touchAiming;
    this.emitHudSnapshot();
    return this.touchAiming;
  }

  public triggerInteract(): void {
    if (!this.started || this.paused || this.gameOver || this.cutsceneActive) return;
    this.tryInteract();
  }

  public triggerManualReload(): void {
    if (!this.started || this.paused || this.gameOver || this.cutsceneActive) return;
    this.startReload();
  }

  public triggerJumpOrDodge(): void {
    if (!this.started || this.paused || this.gameOver || this.cutsceneActive) return;
    if (!this.player.grounded || this.player.dodging > 0) return;

    this.player.vel.y = 7.8;
    this.player.grounded = false;
    this.player.stamina = Math.max(0, this.player.stamina - 6);
    this.renAnim.play('jump', 0.08, true);
  }

  public triggerSpecialAbility(): void {
    this.triggerCyanBurst();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Tab') {
      e.preventDefault();
      if (this.started && !this.gameOver && !this.cutsceneActive) this.cb.onToggleIntel();
      return;
    }
    if (this.cutsceneActive && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      this.finishCutscene();
      return;
    }
    this.keys[e.code] = true;
    if (!this.started || this.paused || this.gameOver || this.cutsceneActive) return;

    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (e.code === 'Space' && !e.repeat) {
      this.triggerJumpOrDodge();
    }
    if (e.code === 'KeyE' && !e.repeat) this.tryInteract();
    if (e.code === 'KeyR' && !e.repeat) this.startReload();
    if (e.code === 'KeyQ' && !e.repeat) this.triggerCyanBurst();
    if (e.code.startsWith('Digit') && !e.repeat) {
      const idx = Number(e.code.slice(5)) - 1;
      if (idx >= 0 && idx < this.weapons.length) this.equipWeapon(idx);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onWindowBlur = () => {
    this.keys = {};
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.touchFiring = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    const isLocked = this.pointerLocked || document.pointerLockElement === this.renderer.domElement;
    if (!isLocked || this.paused || this.gameOver || this.cutsceneActive) return;
    const sens = this.isAimingActive() ? 0.0014 : 0.0022;
    this.camState.yaw -= e.movementX * sens;
    this.camState.pitch = THREE.MathUtils.clamp(this.camState.pitch + e.movementY * sens, -0.42, 0.85);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.started || this.paused || this.gameOver || this.cutsceneActive) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, input, select, textarea, a')) {
      return;
    }
    if (!this.pointerLocked && target === this.renderer.domElement) {
      this.requestPointerLock();
    }
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.attemptAttack();
    } else if (e.button === 2) {
      this.mouseDownRight = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseDownLeft = false;
    if (e.button === 2) this.mouseDownRight = false;
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.started && !this.paused) e.preventDefault();
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.started || this.paused || this.cutsceneActive) return;
    this.camState.targetDist = THREE.MathUtils.clamp(this.camState.targetDist + e.deltaY * 0.0022, 2.3, 6.5);
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHudSnapshot();
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onWebGLContextLost = (e: Event) => {
    e.preventDefault();
    this.cb.onContextLost(true);
  };

  private onWebGLContextRestored = () => {
    this.cb.onContextLost(false);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onWebGLContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onWebGLContextRestored);
  }

  // =========================================================================
  // COMBAT, COLLISION, PROGRESSION & INTERACTION
  // =========================================================================
  private resolveWorldCollisions(pos: THREE.Vector3, radius: number, height: number): number {
    let groundY = 0;
    for (const f of this.worldData.floorSurfaces) {
      if (pos.x >= f.minX && pos.x <= f.maxX && pos.z >= f.minZ && pos.z <= f.maxZ) {
        if (pos.y >= f.y - 0.65) groundY = Math.max(groundY, f.y);
      }
    }
    for (const s of this.worldData.stairRamps) {
      if (pos.x >= s.minX && pos.x <= s.maxX && pos.z >= s.minZ && pos.z <= s.maxZ) {
        const t = THREE.MathUtils.clamp((pos.z - s.maxZ) / (s.minZ - s.maxZ), 0, 1);
        const sy = THREE.MathUtils.lerp(s.y0, s.y1, t);
        if (pos.y >= sy - 0.85) groundY = Math.max(groundY, sy);
      }
    }
    for (const c of this.worldData.colliders) {
      if (pos.y + 0.35 >= c.maxY || pos.y + height <= c.minY) continue;
      const cx = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq) || 0.0001;
        const overlap = radius - dist;
        pos.x += (dx / dist) * overlap;
        pos.z += (dz / dist) * overlap;
      }
    }
    return groundY;
  }

  private isUnderRoof(pos: THREE.Vector3): boolean {
    for (const r of this.worldData.roofZones) {
      if (pos.x >= r.minX && pos.x <= r.maxX && pos.z >= r.minZ && pos.z <= r.maxZ && pos.y < r.y - 0.5) {
        return true;
      }
    }
    return false;
  }

  private gainXP(amount: number): void {
    this.player.xp += amount;
    while (this.player.xp >= this.player.xpNext) {
      this.player.xp -= this.player.xpNext;
      this.player.level++;
      this.player.xpNext = Math.floor(this.player.xpNext * 1.45);
      this.player.maxHp += 20;
      this.player.hp = this.player.maxHp;
      this.player.maxStamina += 15;
      this.player.stamina = this.player.maxStamina;
      this.sfx.chime();
      if (this.player.level === 3) {
        this.renRig.setCombatArmor(true);
        this.cb.onToast('Level 3 Reached — Hunter Resilience Unlocked');
      } else if (this.player.level === 2) {
        this.cb.onToast('Level 2 Reached — Adrenaline Surge Unlocked');
      } else if (this.player.level === 4) {
        this.cb.onToast('Level 4 Reached — Marksman Precision Unlocked');
      } else {
        this.cb.onToast(`Level ${this.player.level} — Max Health & Combat Power Increased`);
      }
    }
  }

  private getActivePerks(): string[] {
    const perks: string[] = [];
    if (this.player.level >= 2) perks.push('Adrenaline Surge (+30% Stamina Recovery)');
    if (this.player.level >= 3) perks.push('Hunter Resilience (-18% Incoming Damage)');
    if (this.player.level >= 4) perks.push('Marksman Focus (+20% Critical Headshot Multiplier)');
    if (this.player.level >= 5) perks.push('Kurokawa Overdrive (+25% Reload & Fire Cadence)');
    return perks;
  }

  private spawnHitParticles(point: THREE.Vector3, color: number): void {
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 6, 6),
        new THREE.MeshBasicMaterial({ color })
      );
      m.position.copy(point);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3.5, (Math.random() - 0.5) * 4),
        life: 0.38
      });
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.07 });
  }

  private damageEnemy(enemy: EnemyEntity, dmg: number, hitPoint: THREE.Vector3, isHead: boolean): void {
    if (!enemy.alive) return;
    const lvlBonus = 1 + (this.player.level - 1) * 0.1;
    const critMult = isHead ? (this.player.level >= 4 ? 2.0 : 1.8) : 1.0;
    const finalDmg = Math.round(dmg * lvlBonus * critMult);
    enemy.hp = Math.max(0, enemy.hp - finalDmg);
    enemy.alerted = true;
    enemy.staggerCd = enemy.type === 'boss' ? 0.12 : 0.28;
    enemy.windupTimer = 0;
    enemy.scanGlowTimer = Math.max(enemy.scanGlowTimer, 0.20);
    enemy.rig.setScanGlow?.(1.9);
    enemy.anim.play('hit', 0.05, true);

    const hpRatio = enemy.hp / enemy.maxHp;
    enemy.barFill.scale.x = Math.max(0.001, hpRatio);
    enemy.barFill.position.x = -0.50 * (1 - hpRatio);

    // Physical Knockback away from Ren
    _v1.copy(enemy.pos).sub(this.player.pos);
    _v1.y = 0;
    if (_v1.lengthSq() > 0.001) {
      _v1.normalize();
      const kbDist = enemy.type === 'boss' ? 0.22 : 0.58;
      enemy.pos.addScaledVector(_v1, kbDist);
      enemy.pos.y = this.resolveWorldCollisions(enemy.pos, enemy.type === 'boss' ? 0.55 : 0.34, 1.75);
    }
    enemy.rig.root.updateMatrixWorld(true);

    _projVec.copy(hitPoint).project(this.camera);
    if (_projVec.z <= 1) {
      const sx = (_projVec.x * 0.5 + 0.5) * (this.container.clientWidth || window.innerWidth);
      const sy = (-_projVec.y * 0.5 + 0.5) * (this.container.clientHeight || window.innerHeight);
      this.cb.onFloatingDamage(sx, sy, finalDmg, isHead);
    }

    this.spawnHitParticles(hitPoint, isHead ? 0xff3b5c : 0xc22038);
    this.cb.onHitMarker(isHead);
    this.sfx.hit(isHead);

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.alive = false;
      enemy.staggerCd = 0;
      enemy.windupTimer = 0;
      enemy.attackCd = 0;
      enemy.scanGlowTimer = 0;
      enemy.barGroup.visible = false;
      enemy.bodyHitbox.visible = false;
      enemy.headHitbox.visible = false;
      enemy.rig.setScanGlow?.(0);
      enemy.anim.play('death', 0.12, true);
      this.player.kills++;
      if (isHead) this.player.headshots++;
      this.gainXP(enemy.spec.xp);
      if (Math.random() < 0.48 && enemy.type !== 'boss') {
        this.spawnLoot('ammo', enemy.pos.clone(), { ammo: 18, label: 'Loot Dropped Ammo' });
      }
      if (enemy.type === 'boss') {
        this.story.bossDefeated = true;
        this.advanceStory(4);
        this.cb.onDialogue(
          'INTEL SYSTEM',
          'Subject Zero eliminated. Escort remaining survivors and activate the Aegis UV Extraction Beacon in the south-west.',
          7
        );
      }
    }
    this.emitHudSnapshot();
  }

  private collectLiveTargets(): THREE.Object3D[] {
    const targets: THREE.Object3D[] = [...this.worldData.shootables];
    for (const e of this.enemies) {
      if (e.alive) targets.push(e.headHitbox, e.bodyHitbox);
    }
    return targets;
  }

  private isShotBlockedByWorld(point: THREE.Vector3): THREE.Vector3 | null {
    _v3.set(this.player.pos.x, this.player.pos.y + 1.44, this.player.pos.z);
    const dist = _v3.distanceTo(point);
    if (dist <= 2.2) return null;
    _v2.copy(point).sub(_v3).divideScalar(dist);
    this.raycaster.set(_v3, _v2);
    this.raycaster.far = dist - 0.35;
    const blocks = this.raycaster.intersectObjects(this.worldData.shootables, false);
    this.raycaster.far = Infinity;
    if (blocks.length === 0) return null;

    const mDist = _muzzleWorld.distanceTo(point);
    if (mDist > 0.3) {
      _v2.copy(point).sub(_muzzleWorld).divideScalar(mDist);
      this.raycaster.set(_muzzleWorld, _v2);
      this.raycaster.far = mDist - 0.35;
      const mBlocks = this.raycaster.intersectObjects(this.worldData.shootables, false);
      this.raycaster.far = Infinity;
      if (mBlocks.length === 0) return null;
    }
    return blocks[0].point.clone();
  }

  private findAimAssistEnemy(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    minWorldDist: number,
    outTarget: THREE.Vector3
  ): EnemyEntity | null {
    let bestEnemy: EnemyEntity | null = null;
    let bestDot = 0.974; // ~13 degree soft aim-assist cone for comfortable gunplay
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.headHitbox.getWorldPosition(_headWorld);
      const chestY = e.type === 'boss' ? 1.55 : 1.15;
      const candidates: [number, number, number][] = [
        [e.pos.x, e.pos.y + chestY, e.pos.z],
        [_headWorld.x, _headWorld.y, _headWorld.z]
      ];
      for (const [cx, cy, cz] of candidates) {
        _v2.set(cx, cy, cz);
        const dist = _v2.distanceTo(origin);
        if (dist > 32 || dist < 0.6) continue;
        _v3.copy(_v2).sub(origin).divideScalar(dist);
        const dot = _v3.dot(dir);
        if (dot > bestDot) {
          this.raycaster.set(origin, _v3);
          this.raycaster.far = dist - 0.35;
          const wallBlocks = this.raycaster.intersectObjects(this.worldData.shootables, false);
          this.raycaster.far = Infinity;
          const blocked = wallBlocks.some(h => h.distance >= minWorldDist);
          if (!blocked) {
            bestDot = dot;
            bestEnemy = e;
            outTarget.copy(_v2);
          }
        }
      }
    }
    return bestEnemy;
  }

  private attemptAttack(): void {
    const w = this.weapons[this.player.activeSlot];
    if (!w || this.player.reloading > 0 || this.player.shootTimer > 0 || this.player.dodging > 0) return;
    const cadenceMult = this.player.level >= 5 ? 0.8 : 1.0;

    if (w.melee) {
      this.player.shootTimer = (60 / w.rpm) * cadenceMult;
      this.player.meleeTimer = 0.38;
      this.player.combatStanceTimer = 3.6;
      this.renAnim.play('melee', 0.05, true);
      this.renRig.setExpression('fierce');
      this.sfx.melee();
      _fwd.set(Math.sin(this.renRig.root.rotation.y), 0, Math.cos(this.renRig.root.rotation.y));

      // Melee target assist: face & step lightly toward closest nearby hostile (strictly enemies, never NPCs)
      let closestTarget: EnemyEntity | null = null;
      let closestDist = w.range + 1.2;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const d = e.pos.distanceTo(this.player.pos);
        if (d <= closestDist) {
          closestDist = d;
          closestTarget = e;
        }
      }
      if (closestTarget) {
        _v1.copy(closestTarget.pos).sub(this.player.pos);
        _v1.y = 0;
        if (_v1.lengthSq() > 0.01) {
          this.renRig.root.rotation.y = Math.atan2(_v1.x, _v1.z);
          _v1.normalize();
          _fwd.copy(_v1);
          if (closestDist > 1.45 && closestDist <= w.range + 1.0) {
            this.player.pos.addScaledVector(_v1, Math.min(0.45, closestDist - 1.3));
            this.resolveWorldCollisions(this.player.pos, 0.36, 1.75);
          }
        }
      }

      for (const e of this.enemies) {
        if (!e.alive) continue;
        _v1.copy(e.pos).sub(this.player.pos);
        const dist = _v1.length();
        if (dist <= w.range + 0.95) {
          _v1.y = 0;
          _v1.normalize();
          if (_v1.dot(_fwd) > -0.25 || dist < 2.1) {
            this.damageEnemy(e, w.dmg, _v2.copy(e.pos).add(new THREE.Vector3(0, 1.3, 0)), false);
          }
        }
      }
      return;
    }

    if (this.player.magAmmo[w.id] <= 0) {
      if (this.player.ammoReserve[w.id] > 0) {
        this.startReload();
      } else {
        const fallbackIdx = this.weapons.findIndex(wp => wp.unlocked && (wp.melee || this.player.magAmmo[wp.id] > 0 || this.player.ammoReserve[wp.id] > 0));
        if (fallbackIdx >= 0 && fallbackIdx !== this.player.activeSlot) {
          this.equipWeapon(fallbackIdx);
          this.cb.onToast(`Out of ammo — Switched to ${this.weapons[fallbackIdx].name}`);
        }
      }
      return;
    }

    this.player.magAmmo[w.id]--;
    this.player.shootTimer = (60 / w.rpm) * cadenceMult;
    this.player.combatStanceTimer = 3.6;
    this.sfx.gunshot(w.id);

    this.camera.updateMatrixWorld(true);
    for (const e of this.enemies) {
      if (e.alive) e.rig.root.updateMatrixWorld(true);
    }

    this.raycaster.setFromCamera(_ndc, this.camera);
    _camOrigin.copy(this.raycaster.ray.origin);
    _camRayDir.copy(this.raycaster.ray.direction).normalize();
    const minValidCamDist = Math.max(0.25, _camOrigin.distanceTo(this.player.pos) - 0.85);

    const initialTargets = this.collectLiveTargets();
    const camHits = this.raycaster.intersectObjects(initialTargets, false);
    const primaryHit = camHits.find(h =>
      h.object.userData.enemy ? h.distance >= 0.15 : h.distance >= minValidCamDist
    );
    const directEnemyHit = Boolean(primaryHit && primaryHit.object.userData.enemy);

    let assistEnemy: EnemyEntity | null = null;
    if (primaryHit && directEnemyHit) {
      _aimTarget.copy(primaryHit.point);
    } else {
      assistEnemy = this.findAimAssistEnemy(_camOrigin, _camRayDir, minValidCamDist, _aimTarget);
      if (!assistEnemy) {
        if (primaryHit) {
          _aimTarget.copy(primaryHit.point);
        } else {
          _aimTarget.copy(_camOrigin).addScaledVector(_camRayDir, w.range + minValidCamDist);
        }
      }
    }

    const aimDx = _aimTarget.x - this.player.pos.x;
    const aimDz = _aimTarget.z - this.player.pos.z;
    if (aimDx * aimDx + aimDz * aimDz > 0.01) {
      this.renRig.root.rotation.y = Math.atan2(aimDx, aimDz);
    }

    this.renAnim.play('shoot', 0.04, true);
    this.renAnim.update(0);
    this.renRig.root.updateMatrixWorld(true);

    if (this.player.weaponMesh?.userData.muzzleFlash) {
      const mf = this.player.weaponMesh.userData.muzzleFlash;
      mf.visible = true;
      mf.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.muzzleFlashTimer = 0.055;
      mf.getWorldPosition(_muzzleWorld);
    } else {
      _muzzleWorld.copy(this.player.pos).add(_v1.set(0, 1.4, 0));
    }

    const baseSpread =
      (this.isAimingActive() ? w.adsSpread : w.spread) *
      (this.player.level >= 4 ? 0.82 : 1.0);

    _baseDir.copy(_aimTarget).sub(_camOrigin).normalize();
    if (Math.abs(_baseDir.y) > 0.98) {
      _perpU.set(1, 0, 0);
    } else {
      _perpU.crossVectors(_baseDir, _worldUp).normalize();
    }
    _perpV.crossVectors(_perpU, _baseDir).normalize();

    for (let p = 0; p < w.pellets; p++) {
      const effectiveSpread = p === 0 && (directEnemyHit || Boolean(assistEnemy)) ? 0 : baseSpread;
      _v1.copy(_baseDir);
      if (effectiveSpread > 0) {
        const angle = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * effectiveSpread;
        _v1.addScaledVector(_perpU, Math.cos(angle) * rad);
        _v1.addScaledVector(_perpV, Math.sin(angle) * rad);
        _v1.normalize();
      }

      const liveTargets = this.collectLiveTargets();
      this.raycaster.set(_camOrigin, _v1);
      this.raycaster.far = w.range + minValidCamDist;
      const pelletHits = this.raycaster.intersectObjects(liveTargets, false);
      this.raycaster.far = Infinity;

      const hit = pelletHits.find(h =>
        h.object.userData.enemy ? h.distance >= 0.15 : h.distance >= minValidCamDist
      );

      if (hit) {
        if (hit.object.userData.enemy) {
          const blockedPoint = this.isShotBlockedByWorld(hit.point);
          if (blockedPoint) {
            this.spawnTracer(_muzzleWorld, blockedPoint);
            this.spawnHitParticles(blockedPoint, 0xffd275);
          } else {
            this.spawnTracer(_muzzleWorld, hit.point);
            this.damageEnemy(
              hit.object.userData.enemy as EnemyEntity,
              w.dmg,
              hit.point,
              Boolean(hit.object.userData.isHead)
            );
          }
        } else {
          this.spawnTracer(_muzzleWorld, hit.point);
          this.spawnHitParticles(hit.point, 0xffd275);
        }
      } else {
        _v2.copy(_camOrigin).addScaledVector(_v1, w.range + minValidCamDist);
        this.spawnTracer(_muzzleWorld, _v2);
      }
    }

    this.camState.recoilPitch += w.recoil * (this.isAimingActive() ? 0.72 : 1.0);
    this.camState.recoilYaw += (Math.random() - 0.5) * w.recoil * 0.5;

    // Auto-reload seamlessly when magazine reaches 0 and reserve ammo is available
    if (this.player.magAmmo[w.id] <= 0 && this.player.ammoReserve[w.id] > 0) {
      this.startReload();
    }
    this.emitHudSnapshot();
  }

  private startReload(): void {
    const w = this.weapons[this.player.activeSlot];
    if (!w || w.melee || this.player.reloading > 0) return;
    if (this.player.magAmmo[w.id] >= w.mag || this.player.ammoReserve[w.id] <= 0) return;
    const speedMult = 1 - Math.min(0.38, (this.player.level - 1) * 0.06);
    this.player.reloading = w.reloadTime * speedMult;
    this.player.reloadTotal = this.player.reloading;
    this.renAnim.play('reload', 0.1, true);
    this.sfx.reload();
    this.emitHudSnapshot();
  }

  private startDodge(): void {
    this.player.stamina = Math.max(0, this.player.stamina - 16);
    this.player.dodging = 0.65; // Forgiving dodge i-frame duration
    this.renAnim.play('dodge', 0.08, true);
    _fwd.set(-Math.sin(this.camState.yaw), 0, -Math.cos(this.camState.yaw));
    _right.set(Math.cos(this.camState.yaw), 0, -Math.sin(this.camState.yaw));
    _move.set(0, 0, 0);
    if (this.keys['KeyW'] || this.keys['ArrowUp']) _move.add(_fwd);
    if (this.keys['KeyS'] || this.keys['ArrowDown']) _move.sub(_fwd);
    if (this.keys['KeyD'] || this.keys['ArrowRight']) _move.add(_right);
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) _move.sub(_right);
    if (Math.abs(this.touchMove.x) > 0.1 || Math.abs(this.touchMove.y) > 0.1) {
      _move.addScaledVector(_right, this.touchMove.x);
      _move.addScaledVector(_fwd, this.touchMove.y);
    }
    if (_move.lengthSq() === 0) _move.copy(_fwd);
    this.player.dodgeDir.copy(_move.normalize());
  }

  public spawnCyanWave(pos: THREE.Vector3, maxScale: number, maxLife = 0.55): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 1.0, 32),
      new THREE.MeshBasicMaterial({ color: 0x38e8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.set(pos.x, pos.y + 0.16, pos.z);
    this.scene.add(ring);
    this.cyanWaves.push({ mesh: ring, life: maxLife, maxLife, maxScale });
  }

  public triggerCyanBurst(): void {
    if (this.player.abilities.q > 0 || this.cutsceneActive || this.paused) return;
    this.player.abilities.q = this.player.abilities.qMax;
    this.renAnim.play('ability', 0.08, true);
    this.renRig.setEyeGlow(3.8);
    this.sfx.abilityBurst();
    this.spawnCyanWave(this.player.pos, 11.5, 0.62);
    this.spawnCyanWave(this.player.pos, 7.2, 0.45);
    for (let i = 0; i < 12; i++) {
      this.spawnHitParticles(_v2.copy(this.player.pos).add(new THREE.Vector3(0, 1.1, 0)), 0x38e8ff);
    }

    let revealed = 0;
    const dmg = 92 + this.player.level * 15;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dist = e.pos.distanceTo(this.player.pos);
      if (dist <= 26) {
        e.scanGlowTimer = 5.0;
        e.rig.setScanGlow?.(0.95);
        revealed++;
      }
      if (dist <= 10.0) {
        this.damageEnemy(e, dmg, _v2.copy(e.pos).add(new THREE.Vector3(0, 1.25, 0)), false);
      }
    }
    this.cb.onToast(revealed > 0 ? `Cyan Burst · ${revealed} Hostiles Revealed` : 'Cyan Burst Unleashed');
    this.emitHudSnapshot();
  }

  public triggerCyanPulse(): void {
    this.triggerCyanBurst();
  }

  public triggerShadowStrike(): void {
    this.triggerCyanBurst();
  }

  public triggerEnergyBurst(): void {
    this.triggerCyanBurst();
  }

  public useMedkitSelf(): void {
    if (this.player.hp >= this.player.maxHp) return;
    if (this.player.medSupplies > 0) {
      this.player.medSupplies--;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 50);
      this.renAnim.play('heal', 0.1, true);
      this.sfx.heal();
      this.cb.onToast('First Aid Kit Applied (+50 HP)');
      this.emitHudSnapshot();
      return;
    }
    if (this.player.bandages > 0) {
      this.player.bandages--;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
      this.renAnim.play('heal', 0.1, true);
      this.sfx.heal();
      this.cb.onToast('Sterile Bandage Applied (+25 HP)');
      this.emitHudSnapshot();
    }
  }

  private findNearestInteractable(): { kind: string; obj: unknown; label: string } | null {
    let best: { kind: string; obj: unknown; label: string } | null = null;
    let bestD = 3.2;

    for (const d of this.worldData.doors) {
      if (d.open) continue;
      const dist = this.player.pos.distanceTo(d.pos);
      if (dist < bestD) {
        bestD = dist;
        best = {
          kind: 'door',
          obj: d,
          label: this.player.hasKeycard
            ? 'Unlock Hospital Exit Doors'
            : 'Locked — Collect Security Keycard at Reception'
        };
      }
    }
    for (const l of this.lootItems) {
      if (l.collected) continue;
      const dist = this.player.pos.distanceTo(l.group.position);
      if (dist < bestD) {
        bestD = dist;
        best = { kind: 'loot', obj: l, label: l.label };
      }
    }
    for (const s of this.survivors) {
      if (s.rescued || s.following) continue;
      const dist = this.player.pos.distanceTo(s.pos);
      if (dist < bestD) {
        bestD = dist;
        best = { kind: 'survivor', obj: s, label: s.label };
      }
    }
    if (this.story.stage >= 3 && this.player.pos.distanceTo(_v1.set(-42, 0, -38)) < 3.6) {
      best = {
        kind: 'extract',
        obj: null,
        label: this.story.bossDefeated
          ? 'Activate Extraction Beacon'
          : 'Extraction Locked — Defeat Subject Zero First'
      };
    }
    return best;
  }

  private checkStoryProgressionAfterAid(): void {
    if (this.story.stage === 0) return;
    const supplyReady = this.player.medSupplies + this.player.bandages + this.player.cleanWater >= 4;
    if (this.story.stage === 1 && (supplyReady || this.player.rescuedCount >= 1)) {
      this.advanceStory(2);
    }
    if (this.story.stage <= 2 && this.player.rescuedCount >= 3) {
      this.advanceStory(3);
      this.spawnBoss();
    }
  }

  private collectLootItem(l: LootItem): void {
    if (l.collected) return;
    l.collected = true;
    this.scene.remove(l.group);
    this.sfx.chime();
    if (l.type === 'keycard') {
      this.player.hasKeycard = true;
      this.gainXP(60);
      this.cb.onToast('Hospital Security Keycard Acquired');
      this.cb.onDialogue('INTEL SYSTEM', 'Keycard authenticated. Proceed to the red EXIT double doors.', 4.5);
    } else if (l.type === 'weapon' || l.type === 'katana') {
      const idx = this.weapons.findIndex(w => w.id === l.data.weaponId);
      if (idx >= 0) {
        const picked = this.weapons[idx];
        const wasUnlocked = picked.unlocked;
        picked.unlocked = true;
        if (l.data.ammo) this.player.ammoReserve[picked.id] += l.data.ammo;

        const tierOrder: Record<WeaponId, number> = {
          knife: 0,
          pipe: 1,
          pistol: 2,
          shotgun: 3,
          ar: 4,
          sniper: 5,
          katana: 6
        };
        const current = this.weapons[this.player.activeSlot];
        const currentOutOfAmmo =
          current && !current.melee && this.player.magAmmo[current.id] <= 0 && this.player.ammoReserve[current.id] <= 0;
        const shouldAutoEquip =
          !wasUnlocked && (tierOrder[picked.id] > tierOrder[current.id] || currentOutOfAmmo);

        if (shouldAutoEquip) {
          this.equipWeapon(idx);
          this.cb.onToast(`Equipped ${picked.name}`);
        } else {
          this.cb.onToast(`Acquired ${picked.name}`);
        }
      }
    } else if (l.type === 'ammo') {
      const base = l.data.ammo || 20;
      this.player.ammoReserve.pistol += Math.round(base * 0.6);
      this.player.ammoReserve.shotgun += Math.round(base * 0.45);
      this.player.ammoReserve.ar += Math.round(base * 0.75);
      this.player.ammoReserve.sniper += Math.round(base * 0.25);
      this.intelFlags.lowAmmoWarned = false;
      this.cb.onToast('Ammunition Resupplied');
    } else if (l.type === 'medkit') {
      const heal = l.data.heal || 35;
      this.player.medSupplies += l.data.medCount || 1;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
      this.checkStoryProgressionAfterAid();
      this.cb.onToast(`Medical Supplies Collected (+${l.data.medCount || 1} Medkit)`);
    } else if (l.type === 'bandage') {
      const count = l.data.bandageCount || 2;
      this.player.bandages += count;
      this.checkStoryProgressionAfterAid();
      this.cb.onToast(`Bandages Collected (+${count})`);
    } else if (l.type === 'water') {
      const count = l.data.waterCount || 2;
      this.player.cleanWater += count;
      this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 25);
      this.checkStoryProgressionAfterAid();
      this.cb.onToast(`Clean Water Collected (+${count})`);
    }
    this.emitHudSnapshot();
  }

  private tryInteract(): void {
    const target = this.findNearestInteractable();
    if (!target) return;

    if (target.kind === 'door') {
      if (!this.player.hasKeycard) {
        this.sfx.alarm();
        this.cb.onToast('Keycard Required — Check Reception Desk');
        this.cb.onDialogue(
          'INTEL SYSTEM',
          'Access denied. Locate the Hospital Security Keycard on the Reception Desk to unlock the exit doors.',
          4.5
        );
        return;
      }
      const d = target.obj as WorldGeometryData['doors'][number];
      d.open = true;
      d.mesh.position.x += 4.2;
      d.collider.minY = 999;
      d.collider.maxY = 999;
      this.sfx.reload();
      if (this.story.stage === 0) {
        const hasSupplies = this.player.medSupplies + this.player.bandages + this.player.cleanWater >= 4;
        this.advanceStory(hasSupplies ? 2 : 1);
        this.checkStoryProgressionAfterAid();
        this.cb.onDialogue(
          'INTEL SYSTEM',
          'Hospital cleared. Streets are eerie and abandoned—search for clean water, bandages, and survivors needing rescue or escort.',
          6.5
        );
      }
    } else if (target.kind === 'loot') {
      this.collectLootItem(target.obj as LootItem);
    } else if (target.kind === 'survivor') {
      const s = target.obj as SurvivorEntity;

      if (s.aidNeed === 'talk') {
        s.rescued = true;
        s.beacon.visible = false;
        s.anim.play('idle', 0.2);
        s.rig.setExpression('relieved');
        this.player.rescuedCount++;
        this.player.humanityXp += 60;
        this.gainXP(50);
        this.sfx.chime();
        this.cb.onToast(`Spoke with ${s.name} · +60 Humanity XP`);
        this.cb.onDialogue(s.name.toUpperCase(), s.pleaLine, 3.2);
        window.setTimeout(() => {
          if (!this.disposed && !this.gameOver) {
            this.cb.onDialogue('REN', s.renReply, 3.8);
          }
        }, 2800);
        this.checkStoryProgressionAfterAid();
        this.emitHudSnapshot();
        return;
      }

      if (s.aidNeed === 'water') {
        if (this.player.cleanWater <= 0) {
          this.sfx.alarm();
          this.cb.onToast(`Clean Water Needed for ${s.name}`);
          this.cb.onDialogue('INTEL SYSTEM', `${s.name} needs clean drinking water. Search Ward 302, street crates, or Pharmacy Mart.`, 4.5);
          return;
        }
        this.player.cleanWater--;
      } else if (s.aidNeed === 'bandage') {
        if (this.player.bandages <= 0) {
          this.sfx.alarm();
          this.cb.onToast(`Bandages Needed for ${s.name}`);
          this.cb.onDialogue('INTEL SYSTEM', `${s.name} is bleeding and needs sterile bandages. Check Hospital Reception, ambulances, or Pharmacy Mart.`, 4.5);
          return;
        }
        this.player.bandages--;
      } else if (s.aidNeed === 'medicine') {
        if (this.player.medSupplies <= 0) {
          this.sfx.alarm();
          this.cb.onToast(`Medical Kit Needed for ${s.name}`);
          this.cb.onDialogue('INTEL SYSTEM', `${s.name} needs a full Medical Kit. Search Pharmacy Mart or the Rooftop Trauma Kit.`, 4.5);
          return;
        }
        this.player.medSupplies--;
      }

      if (s.aidNeed === 'escort') {
        s.following = true;
        s.beacon.visible = false;
        s.anim.play('idle', 0.2);
        s.rig.setExpression('relieved');
        this.sfx.chime();
        this.cb.onToast(`Escorting ${s.name} — Lead to Aegis Safe Shelter (SW)`);
        this.cb.onDialogue(s.name.toUpperCase(), s.pleaLine, 3.4);
        window.setTimeout(() => {
          if (!this.disposed && s.following) {
            this.cb.onDialogue('REN', s.renReply, 4.0);
          }
        }, 3200);
        this.emitHudSnapshot();
        return;
      }

      s.rescued = true;
      s.beacon.visible = false;
      s.medRing.visible = true;
      s.healTimer = 2.8;
      s.anim.play('idle', 0.2);
      s.rig.setExpression('relieved');
      this.renAnim.play('heal', 0.1, true);
      this.player.rescuedCount++;
      this.player.humanityXp += 180;
      this.gainXP(135);
      this.sfx.heal();
      this.cb.onToast(`Saved ${s.name} · +180 Humanity XP`);
      this.cb.onDialogue(s.name.toUpperCase(), s.pleaLine, 2.8);
      window.setTimeout(() => {
        if (!this.disposed && !this.gameOver) {
          this.cb.onDialogue('REN', s.renReply, 3.8);
        }
      }, 2600);

      if (s.triggersAmbush) {
        s.triggersAmbush = false;
        const a1 = this.spawnEnemy('sprinter', new THREE.Vector3(-9.5, 0, -22));
        const a2 = this.spawnEnemy('spitter', new THREE.Vector3(-16.5, 0, -23.5));
        a1.alerted = true;
        a2.alerted = true;
        this.cb.onToast('Alert: Mutated Infected Approaching Sora');
      }

      this.checkStoryProgressionAfterAid();
    } else if (target.kind === 'extract') {
      if (!this.story.bossDefeated) {
        this.cb.onToast('Eliminate Subject Zero in Quarantine Plaza first');
        return;
      }
      this.finishGame(true);
    }
    this.emitHudSnapshot();
  }

  private spawnBoss(): void {
    if (this.story.bossSpawned) return;
    this.story.bossSpawned = true;
    this.spawnEnemy('boss', new THREE.Vector3(0, 0, -38));
    this.sfx.bossRoar();
    this.cb.onToast('WARNING: Subject Zero Detected in Quarantine Plaza');
    this.cb.onDialogue(
      'INTEL SYSTEM',
      'Bio-signature spike in Quarantine Plaza! Subject Zero has breached containment.',
      6
    );
  }

  private advanceStory(newStage: number): void {
    if (newStage <= this.story.stage) return;
    this.story.stage = newStage;
  }

  private finishGame(victory: boolean): void {
    if (this.gameOver) return;
    this.gameOver = true;
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.touchFiring = false;
    this.keys = {};
    this.sfx.setRainVolume(0);
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    try {
      const prevBest = Number(localStorage.getItem('kurokawa_best_level') || '0');
      if (this.player.level > prevBest) {
        localStorage.setItem('kurokawa_best_level', String(this.player.level));
      }
      const totalWins = Number(localStorage.getItem('kurokawa_extractions') || '0');
      if (victory) localStorage.setItem('kurokawa_extractions', String(totalWins + 1));
    } catch {
      // Ignore storage errors
    }
    this.cb.onGameEnd(victory, {
      level: this.player.level,
      kills: this.player.kills,
      headshots: this.player.headshots,
      rescued: this.player.rescuedCount,
      humanityXp: this.player.humanityXp
    });
  }

  // =========================================================================
  // GAME LOOP
  // =========================================================================
  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      this.stepFrame();
      this.renderer.render(this.scene, this.camera);
      if (this.isSoftwareGl) {
        this.frameId = window.setTimeout(() => {
          if (!this.disposed) this.frameId = requestAnimationFrame(tick);
        }, 32);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private stepFrame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const tNow = this.clock.elapsedTime;

    // Ambient World Motion (Emergency Beacon, Flicker Lights, Fire Flicker, Eclipse Vortex, Helicopter, Lightning)
    this.worldData.hospRedLight.intensity = 5.5 + Math.sin(tNow * 10) * 2.2;
    this.worldData.hospFlickerLight.intensity = Math.sin(tNow * 27) > 0.72 ? 0.9 : 4.6;
    this.worldData.fireLight.intensity = 6.5 + Math.sin(tNow * 15) * 1.4 + Math.random() * 0.9;
    this.worldData.vortexGroup.rotation.z += 0.22 * dt;
    this.worldData.helicopterRotor.rotation.y += 18 * dt;
    this.worldData.helicopter.position.x = Math.cos(tNow * 0.14) * 34;
    this.worldData.helicopter.position.z = -58 + Math.sin(tNow * 0.14) * 18;
    this.worldData.helicopter.rotation.y = -tNow * 0.14;

    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 7 + Math.random() * 10;
      this.worldData.lightningLight.intensity = 4.5;
    } else {
      this.worldData.lightningLight.intensity = THREE.MathUtils.damp(this.worldData.lightningLight.intensity, 0, 12, dt);
    }

    if (!this.started) {
      this.renAnim.update(dt);
      // Pre-start shot framing Ren in Ward 302 looking down the ward toward the red exit doors
      this.camera.position.set(this.player.pos.x + 1.8, 1.65, this.player.pos.z + 2.8);
      this.camera.lookAt(this.player.pos.x + 0.5, 1.2, this.player.pos.z - 8);
      return;
    }

    if (this.paused || this.gameOver) {
      this.renAnim.update(dt);
      return;
    }

    if (this.cutsceneActive) {
      this.updateCutscene(dt);
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.05) {
        this.hudEmitAccum = 0;
        this.emitHudSnapshot();
      }
      return;
    }

    // 1. Weather / Acid Rain Surge
    this.weather.timer -= dt;
    if (this.weather.timer <= 0) {
      this.weather.isAcidSurge = !this.weather.isAcidSurge;
      this.weather.timer = this.weather.isAcidSurge ? 16 : 22;
      if (this.weather.isAcidSurge) {
        this.rainMat.color.setHex(0x4ef294);
        this.rainMat.opacity = 0.72;
        this.cb.onToast('Acid Rain Surge — Seek Roof Cover or Safe Shelter');
      } else {
        this.rainMat.color.setHex(0x76b8ff);
        this.rainMat.opacity = 0.42;
      }
    }
    this.sfx.setRainVolume(this.weather.isAcidSurge ? 0.16 : 0.05);

    const sheltered = this.isUnderRoof(this.player.pos);
    if (this.weather.isAcidSurge && !sheltered) {
      if (!this.intelFlags.acidWarned) {
        this.intelFlags.acidWarned = true;
        this.cb.onDialogue(
          'INTEL SYSTEM',
          'Warning. Acid rain exposure detected. Take cover inside a building or the Aegis Safe Shelter.',
          4.5
        );
      }
      this.weather.acidTick += dt;
      if (this.weather.acidTick >= 0.75) {
        this.weather.acidTick = 0;
        this.player.hp -= 3.5;
        this.cb.onDamageFlash(0.5);
      }
    } else if (!this.weather.isAcidSurge) {
      this.intelFlags.acidWarned = false;
    }
    if (this.player.pos.x < -24 && this.player.pos.z < -26) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 9 * dt);
      this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 18 * dt);
    }

    const rArr = (this.rainGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
    for (let i = 0; i < this.rainCount; i++) {
      rArr[i * 6 + 1] -= 22 * dt;
      rArr[i * 6 + 4] -= 22 * dt;
      const curX = rArr[i * 6 + 0];
      const curY = rArr[i * 6 + 1];
      const curZ = rArr[i * 6 + 2];
      // Prevent rain from falling through indoor roofs (hospital / pharmacy / shelter)
      const hitRoof = this.isUnderRoof(_v1.set(curX, curY, curZ));
      if (curY < 0 || hitRoof) {
        let rx = this.player.pos.x + (Math.random() - 0.5) * 44;
        let rz = this.player.pos.z + (Math.random() - 0.5) * 44;
        // Shift indoor drops outward into street so hospital exterior rain stays visible
        if (rx > -16.5 && rx < 16.5 && rz > 23.5 && rz < 52.5) {
          rx += rx < 0 ? -18 : 18;
        }
        const ry = 18 + Math.random() * 8;
        rArr[i * 6 + 0] = rx;
        rArr[i * 6 + 1] = ry;
        rArr[i * 6 + 2] = rz;
        rArr[i * 6 + 3] = rx - 0.08;
        rArr[i * 6 + 4] = ry - 0.85;
        rArr[i * 6 + 5] = rz;
      }
    }
    this.rainGeo.attributes.position.needsUpdate = true;

    // 2. Player Timers, Ability Cooldowns & Reload
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      if (this.muzzleFlashTimer <= 0 && this.player.weaponMesh?.userData.muzzleFlash) {
        this.player.weaponMesh.userData.muzzleFlash.visible = false;
      }
    }
    if (this.player.shootTimer > 0) this.player.shootTimer -= dt;
    if (this.player.meleeTimer > 0) this.player.meleeTimer -= dt;
    if (this.player.landingTimer > 0) this.player.landingTimer -= dt;
    if (this.player.combatStanceTimer > 0) this.player.combatStanceTimer -= dt;
    if (this.player.hitTimer > 0) this.player.hitTimer -= dt;
    if (this.player.abilities.q > 0) this.player.abilities.q = Math.max(0, this.player.abilities.q - dt);
    if (this.player.abilities.f > 0) this.player.abilities.f = Math.max(0, this.player.abilities.f - dt);
    if (this.player.abilities.g > 0) this.player.abilities.g = Math.max(0, this.player.abilities.g - dt);
    if (this.player.reloading > 0) {
      this.player.reloading -= dt;
      if (this.player.reloading <= 0) {
        this.player.reloading = 0;
        const w = this.weapons[this.player.activeSlot];
        const need = w.mag - this.player.magAmmo[w.id];
        const take = Math.min(need, this.player.ammoReserve[w.id]);
        this.player.magAmmo[w.id] += take;
        this.player.ammoReserve[w.id] -= take;
        this.emitHudSnapshot();
      }
    }
    if ((this.mouseDownLeft || this.touchFiring) && this.weapons[this.player.activeSlot].auto) {
      this.attemptAttack();
    }

    // 3. Player Movement & Physics
    _fwd.set(-Math.sin(this.camState.yaw), 0, -Math.cos(this.camState.yaw));
    _right.set(Math.cos(this.camState.yaw), 0, -Math.sin(this.camState.yaw));
    _move.set(0, 0, 0);
    if (this.keys['KeyW'] || this.keys['ArrowUp']) _move.add(_fwd);
    if (this.keys['KeyS'] || this.keys['ArrowDown']) _move.sub(_fwd);
    if (this.keys['KeyD'] || this.keys['ArrowRight']) _move.add(_right);
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) _move.sub(_right);
    if (Math.abs(this.touchMove.x) > 0.08 || Math.abs(this.touchMove.y) > 0.08) {
      _move.addScaledVector(_right, this.touchMove.x);
      _move.addScaledVector(_fwd, this.touchMove.y);
    }
    const isMoving = _move.lengthSq() > 0.001;
    if (isMoving) _move.normalize();

    const touchSprint = Math.hypot(this.touchMove.x, this.touchMove.y) > 0.85;
    const aiming = this.isAimingActive();
    const sprinting =
      (Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']) || touchSprint) &&
      isMoving &&
      !aiming &&
      this.player.stamina > 0.5 &&
      this.player.dodging <= 0;

    const regenRate = this.player.level >= 2 ? 18.5 : 14;
    if (sprinting) this.player.stamina = Math.max(0, this.player.stamina - 10 * dt);
    else this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + regenRate * dt);

    let moveSpeed = 5.0;
    if (aiming) moveSpeed = 3.4;
    else if (sprinting) moveSpeed = 7.9;

    if (this.player.dodging > 0) {
      this.player.dodging -= dt;
      this.player.pos.addScaledVector(this.player.dodgeDir, 10.4 * dt);
    } else {
      this.player.pos.addScaledVector(_move, moveSpeed * dt);
    }

    const wasGrounded = this.player.grounded;
    const fallVelY = this.player.vel.y;
    this.player.vel.y -= 20.5 * dt;
    this.player.pos.y += this.player.vel.y * dt;

    const groundY = this.resolveWorldCollisions(
      this.player.pos,
      0.36,
      1.75
    );
    if (this.player.pos.y <= groundY) {
      this.player.pos.y = groundY;
      this.player.vel.y = 0;
      this.player.grounded = true;
      if (!wasGrounded && fallVelY < -2.4) {
        this.player.landingTimer = 0.26;
        this.sfx.footstep(true);
        if (this.player.dodging <= 0 && this.player.meleeTimer <= 0 && this.player.hitTimer <= 0) {
          this.renAnim.play('land', 0.06, true);
        }
      }
    } else {
      this.player.grounded = false;
    }

    if (isMoving && this.player.grounded && this.player.dodging <= 0) {
      this.player.stepTimer -= dt;
      if (this.player.stepTimer <= 0) {
        this.sfx.footstep(sprinting);
        this.player.stepTimer = sprinting ? 0.30 : 0.42;
      }
    }

    // Character Facing & Expression
    let targetYaw = this.camState.yaw + Math.PI;
    if (!aiming && isMoving && this.player.meleeTimer <= 0 && this.player.shootTimer <= 0) {
      targetYaw = Math.atan2(_move.x, _move.z);
    }
    let diffYaw = targetYaw - this.renRig.root.rotation.y;
    while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
    while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
    this.renRig.root.rotation.y += diffYaw * Math.min(1, 14 * dt);

    if (this.player.hitTimer > 0) this.renRig.setExpression('hurt');
    else if (aiming || this.player.meleeTimer > 0) this.renRig.setExpression('aim');
    else this.renRig.setExpression('neutral');

    const activeWeapon = this.weapons[this.player.activeSlot];
    const isRangedWeapon = Boolean(activeWeapon && !activeWeapon.melee);
    const isAimOrShoot = aiming || this.player.shootTimer > 0;
    if (isAimOrShoot) this.player.combatStanceTimer = 3.2;
    const enemyClose = this.enemies.some(e => e.alive && e.pos.distanceTo(this.player.pos) < 9.0);

    if (
      this.player.dodging <= 0 &&
      this.player.meleeTimer <= 0 &&
      this.player.reloading <= 0 &&
      this.player.hitTimer <= 0
    ) {
      if (!this.player.grounded) this.renAnim.play('jump', 0.1);
      else if (this.player.landingTimer > 0 && !isMoving) this.renAnim.play('land', 0.08);
      else if (aiming && isRangedWeapon) this.renAnim.play('aim', 0.12);
      else if (aiming && !isRangedWeapon) this.renAnim.play('combatStance', 0.12);
      else if (sprinting) this.renAnim.play('sprint', 0.12);
      else if (isMoving) this.renAnim.play(aiming ? 'walk' : 'run', 0.14);
      else if (this.player.combatStanceTimer > 0 || enemyClose) this.renAnim.play('combatStance', 0.18);
      else this.renAnim.play('idle', 0.18);
    }
    this.renAnim.update(dt);

    // Tactical Weapon-Ready Arm Pose Stabilization (prevents guns swinging/clipping during run/idle)
    const allowCarryStabilize =
      isRangedWeapon &&
      !isAimOrShoot &&
      this.player.dodging <= 0 &&
      this.player.meleeTimer <= 0 &&
      this.player.reloading <= 0 &&
      this.player.hitTimer <= 0;
    this.armCarryBlend = THREE.MathUtils.damp(this.armCarryBlend, allowCarryStabilize ? 1 : 0, 12, dt);

    if (this.armCarryBlend > 0.02 && this.renRig.rightUpperArmBone && this.renRig.rightLowerArmBone && this.renRig.rightHandBone) {
      const k = this.armCarryBlend;
      const twoHanded = activeWeapon.id !== 'pistol';
      this.renRig.rightUpperArmBone.rotation.x = THREE.MathUtils.lerp(this.renRig.rightUpperArmBone.rotation.x, -0.68, k);
      this.renRig.rightUpperArmBone.rotation.y = THREE.MathUtils.lerp(this.renRig.rightUpperArmBone.rotation.y, 0.24, k);
      this.renRig.rightUpperArmBone.rotation.z = THREE.MathUtils.lerp(this.renRig.rightUpperArmBone.rotation.z, -0.14, k);
      this.renRig.rightLowerArmBone.rotation.x = THREE.MathUtils.lerp(this.renRig.rightLowerArmBone.rotation.x, -0.92, k);
      this.renRig.rightLowerArmBone.rotation.y = THREE.MathUtils.lerp(this.renRig.rightLowerArmBone.rotation.y, 0.14, k);
      this.renRig.rightHandBone.rotation.x = THREE.MathUtils.lerp(this.renRig.rightHandBone.rotation.x, 0.16, k);
      this.renRig.rightHandBone.rotation.y = THREE.MathUtils.lerp(this.renRig.rightHandBone.rotation.y, twoHanded ? 0.34 : 0.12, k);
      this.renRig.rightHandBone.rotation.z = THREE.MathUtils.lerp(this.renRig.rightHandBone.rotation.z, twoHanded ? 0.28 : 0.08, k);

      if (twoHanded && this.renRig.leftUpperArmBone && this.renRig.leftLowerArmBone) {
        this.renRig.leftUpperArmBone.rotation.x = THREE.MathUtils.lerp(this.renRig.leftUpperArmBone.rotation.x, -0.80, k);
        this.renRig.leftUpperArmBone.rotation.y = THREE.MathUtils.lerp(this.renRig.leftUpperArmBone.rotation.y, -0.52, k);
        this.renRig.leftUpperArmBone.rotation.z = THREE.MathUtils.lerp(this.renRig.leftUpperArmBone.rotation.z, 0.18, k);
        this.renRig.leftLowerArmBone.rotation.x = THREE.MathUtils.lerp(this.renRig.leftLowerArmBone.rotation.x, -1.04, k);
      }
    }

    if (isAimOrShoot && isRangedWeapon && this.renRig.chestBone) {
      this.renRig.chestBone.rotation.x += this.camState.pitch * 0.50;
      if (this.renRig.rightHandBone) {
        this.renRig.rightHandBone.rotation.x = THREE.MathUtils.lerp(this.renRig.rightHandBone.rotation.x, 0.12, 0.65);
      }
    }
    if (this.customVrm) this.customVrm.update(dt);

    if (
      !this.story.bossSpawned &&
      this.player.pos.z < -24 &&
      Math.abs(this.player.pos.x) < 15 &&
      (this.story.stage >= 2 || this.player.rescuedCount >= 2)
    ) {
      this.advanceStory(3);
      this.spawnBoss();
    }

    // 4. Third-Person Over-Shoulder Camera (Full Body Visible Head-to-Boots + Wall Anti-Clip)
    this.camState.recoilPitch = THREE.MathUtils.damp(this.camState.recoilPitch, 0, 12, dt);
    this.camState.recoilYaw = THREE.MathUtils.damp(this.camState.recoilYaw, 0, 12, dt);
    const effYaw = this.camState.yaw + this.camState.recoilYaw;
    const effPitch = THREE.MathUtils.clamp(this.camState.pitch - this.camState.recoilPitch, -0.42, 0.85);

    const desiredDist = aiming ? 2.15 : this.camState.targetDist;
    this.camState.dist = THREE.MathUtils.damp(this.camState.dist, desiredDist, 14, dt);
    const targetFov = aiming ? (this.weapons[this.player.activeSlot].id === 'sniper' ? 32 : 46) : 60;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
    this.camera.updateProjectionMatrix();

    const bodyCenterH = 1.18;
    const shoulderR = aiming ? 0.50 : 0.42;
    _camRight.set(Math.cos(effYaw), 0, -Math.sin(effYaw));
    _pivot.set(this.player.pos.x, this.player.pos.y + bodyCenterH, this.player.pos.z).addScaledVector(_camRight, shoulderR);

    _camBack.set(
      Math.sin(effYaw) * Math.cos(effPitch),
      Math.sin(effPitch),
      Math.cos(effYaw) * Math.cos(effPitch)
    );

    // Raycast from player's center spine (safe interior point) toward desired camera position
    _centerOrigin.set(this.player.pos.x, this.player.pos.y + 1.32, this.player.pos.z);
    _desiredCamPos.copy(_pivot).addScaledVector(_camBack, this.camState.dist);
    _v1.copy(_desiredCamPos).sub(_centerOrigin);
    const totalRayDist = _v1.length();
    _v1.normalize();

    this.raycaster.set(_centerOrigin, _v1);
    this.raycaster.far = totalRayDist;
    const camBlocks = this.raycaster.intersectObjects(this.worldData.shootables, false);
    this.raycaster.far = Infinity;

    if (camBlocks.length > 0) {
      const safeDist = Math.max(0.75, camBlocks[0].distance - 0.25);
      this.camState.clippedDist = Math.min(this.camState.clippedDist, safeDist);
    } else {
      this.camState.clippedDist = THREE.MathUtils.damp(this.camState.clippedDist, totalRayDist, 10, dt);
    }
    this.camera.position.copy(_centerOrigin).addScaledVector(_v1, this.camState.clippedDist);
    this.camera.position.y = Math.max(this.player.pos.y + 0.42, this.camera.position.y);

    _lookTarget.copy(_pivot).addScaledVector(_camBack, -22);
    this.camera.lookAt(_lookTarget);
    this.camera.updateMatrixWorld();

    if (this.player.pos.z < 24) {
      this.ambientRumbleTimer -= dt;
      if (this.ambientRumbleTimer <= 0) {
        this.ambientRumbleTimer = 18 + Math.random() * 10;
        this.sfx.distantRumble();
      }
    }

    // 5. Enemies & AI (Localized Encounters, Calm Abandoned Streets)
    const armorReduction = this.player.level >= 3 ? 0.82 : 1.0;
    for (const e of this.enemies) {
      e.anim.update(dt);
      if (!e.alive) {
        e.deadTimer += dt;
        if (e.deadTimer > 8) e.rig.root.visible = false;
        continue;
      }
      if (e.attackCd > 0) e.attackCd -= dt;
      if (e.scanGlowTimer > 0) {
        e.scanGlowTimer -= dt;
        if (e.scanGlowTimer <= 0) e.rig.setScanGlow?.(0);
      }

      e.barGroup.lookAt(this.camera.position);
      const hpRatio = e.hp / e.maxHp;
      e.barFill.scale.x = Math.max(0.001, hpRatio);
      e.barFill.position.x = -0.50 * (1 - hpRatio);

      if (e.staggerCd > 0) {
        e.staggerCd -= dt;
        continue;
      }

      _v1.copy(this.player.pos).sub(e.pos);
      const flatDist = Math.hypot(_v1.x, _v1.z);
      const detectRange = e.alerted ? 28 : e.type === 'boss' ? 40 : 11.5;

      if (flatDist < detectRange && Math.abs(_v1.y) < 6.0) {
        e.alerted = true;
        e.rig.root.rotation.y = Math.atan2(_v1.x, _v1.z);

        // Fair Attack Wind-up Telegraph before strike lands
        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            if (e.type === 'spitter') {
              const acid = new THREE.Mesh(
                new THREE.SphereGeometry(0.14, 8, 8),
                new THREE.MeshBasicMaterial({ color: 0x4ef294 })
              );
              acid.position.copy(e.pos).add(_v3.set(0, 1.45, 0));
              this.scene.add(acid);
              const vel = this.player.pos
                .clone()
                .add(new THREE.Vector3(0, 1.1, 0))
                .sub(acid.position)
                .normalize()
                .multiplyScalar(16);
              this.projectiles.push({ mesh: acid, vel, life: 2.2, dmg: e.spec.dmg });
            } else if (flatDist <= e.spec.range + 0.9 && this.player.dodging <= 0) {
              this.player.hp -= e.spec.dmg * armorReduction;
              this.player.hitTimer = 0.25;
              this.cb.onDamageFlash(0.82);
              this.sfx.playTone(130, 50, 0.15, 'sawtooth', 0.18);
              if (e.type === 'boss') this.spawnCyanWave(e.pos, 4.2, 0.38);
            }
          }
          continue;
        }

        if (flatDist > e.spec.range) {
          _v2.set(_v1.x, 0, _v1.z).normalize().multiplyScalar(e.spec.speed * dt);
          e.pos.add(_v2);
          e.pos.y = this.resolveWorldCollisions(e.pos, e.type === 'boss' ? 0.55 : 0.34, 1.75);
          e.anim.play(e.type === 'sprinter' || e.type === 'boss' ? 'run' : 'walk', 0.15);
        } else if (e.attackCd <= 0) {
          e.attackCd = e.type === 'spitter' ? 2.1 : e.type === 'boss' ? 1.55 : 1.45;
          e.windupTimer = e.type === 'boss' ? 0.38 : 0.28;
          e.anim.play('melee', 0.08, true);
        }
      } else {
        e.anim.play('idle', 0.25);
      }
    }

    // 6. Projectiles, Tracers, Particles, Loot & Survivors
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.mesh.position.addScaledVector(pr.vel, dt);
      _v1.copy(this.player.pos).add(_v2.set(0, 1.0, 0));
      if (pr.mesh.position.distanceTo(_v1) < 0.7 && this.player.dodging <= 0) {
        this.player.hp -= pr.dmg * armorReduction;
        this.player.hitTimer = 0.25;
        pr.life = 0;
        this.cb.onDamageFlash(0.75);
      }
      if (pr.life <= 0) {
        this.scene.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      if (this.tracers[i].life <= 0) {
        this.scene.remove(this.tracers[i].line);
        this.tracers[i].line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 9.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }
    for (let i = this.cyanWaves.length - 1; i >= 0; i--) {
      const cw = this.cyanWaves[i];
      cw.life -= dt;
      const pRatio = 1 - Math.max(0, cw.life) / cw.maxLife;
      cw.mesh.scale.setScalar(1 + pRatio * cw.maxScale);
      (cw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - pRatio) * 0.85;
      if (cw.life <= 0) {
        this.scene.remove(cw.mesh);
        cw.mesh.geometry.dispose();
        (cw.mesh.material as THREE.Material).dispose();
        this.cyanWaves.splice(i, 1);
      }
    }
    for (const l of this.lootItems) {
      if (l.collected) continue;
      l.group.children[0].rotation.y += 1.6 * dt;
      // Automatic weapon and ammo pickup when walking directly over them
      if (
        (l.type === 'weapon' || l.type === 'ammo' || l.type === 'katana') &&
        l.group.position.distanceTo(this.player.pos) < 1.45
      ) {
        this.collectLootItem(l);
      }
    }
    for (let idx = 0; idx < this.survivors.length; idx++) {
      const sv = this.survivors[idx];
      sv.anim.update(dt);

      if (sv.following && !sv.escortedToShelter) {
        const insideShelter = this.player.pos.x < -23 && this.player.pos.z < -25;
        const distToPlayer = sv.pos.distanceTo(this.player.pos);

        if (insideShelter && distToPlayer < 9.5) {
          sv.following = false;
          sv.escortedToShelter = true;
          sv.rescued = true;
          sv.anim.play('idle', 0.2);
          sv.rig.setExpression('relieved');
          sv.pos.set(-34 - (idx % 3) * 2.2, 0, -37 + (idx % 2) * 1.5);
          this.player.rescuedCount++;
          this.player.humanityXp += 220;
          this.gainXP(160);
          this.sfx.heal();
          this.cb.onToast(`${sv.name} Safely Escorted to Aegis Shelter · +220 Humanity XP`);
          this.cb.onDialogue(
            sv.name.toUpperCase(),
            'We made it inside the green UV perimeter! Thank you, Ren—everyone here owes you their life.',
            5.0
          );
          this.checkStoryProgressionAfterAid();
        } else if (distToPlayer > 22) {
          _fwd.set(-Math.sin(this.camState.yaw), 0, -Math.cos(this.camState.yaw));
          sv.pos.copy(this.player.pos).addScaledVector(_fwd, -2.6);
          sv.pos.y = this.resolveWorldCollisions(sv.pos, 0.3, 1.7);
        } else if (distToPlayer > 2.4) {
          _v1.copy(this.player.pos).sub(sv.pos);
          _v1.y = 0;
          const speed = distToPlayer > 6 ? 6.8 : 4.4;
          if (_v1.lengthSq() > 0.001) {
            _v1.normalize();
            sv.pos.addScaledVector(_v1, speed * dt);
            sv.pos.y = this.resolveWorldCollisions(sv.pos, 0.3, 1.7);
            sv.rig.root.rotation.y = Math.atan2(_v1.x, _v1.z);
          }
          sv.anim.play(distToPlayer > 5.5 ? 'run' : 'walk', 0.16);
        } else {
          sv.anim.play('idle', 0.2);
        }
      }

      if (sv.healTimer > 0) {
        sv.healTimer -= dt;
        sv.medRing.rotation.y += 2.2 * dt;
        sv.medRing.lookAt(this.camera.position);
        if (sv.healTimer <= 0) {
          sv.medRing.visible = false;
          sv.anim.play('idle', 0.2);
          sv.rig.setExpression('relieved');
        }
      }
    }
    for (const m of this.extraMixers) m.update(dt);

    // Contextual Intel System Guides (non-intrusive milestone alerts)
    if (!this.intelFlags.enemyWarned) {
      const closeThreat = this.enemies.some(e => e.alive && e.pos.distanceTo(this.player.pos) < 11.5);
      if (closeThreat) {
        this.intelFlags.enemyWarned = true;
        this.cb.onDialogue('INTEL SYSTEM', 'Enemy detected ahead. Aim with Right Mouse and fire, or trigger Cyan Burst.', 4.0);
      }
    }
    if (!this.intelFlags.medWarned) {
      const closeMed = this.lootItems.some(
        l =>
          !l.collected &&
          (l.type === 'medkit' || l.type === 'bandage' || l.type === 'water') &&
          l.group.position.distanceTo(this.player.pos) < 9.5
      );
      if (closeMed) {
        this.intelFlags.medWarned = true;
        this.cb.onToast('Intel: Survival supplies located nearby');
      }
    }
    if (!this.intelFlags.survivorWarned) {
      const closeSurv = this.survivors.some(
        sv => !sv.rescued && !sv.following && sv.pos.distanceTo(this.player.pos) < 12.0
      );
      if (closeSurv) {
        this.intelFlags.survivorWarned = true;
        this.cb.onDialogue('INTEL SYSTEM', 'Civilian detected nearby. Approach and press [E] to speak and render aid.', 4.5);
      }
    }
    const curWeapon = this.weapons[this.player.activeSlot];
    if (
      curWeapon &&
      !curWeapon.melee &&
      !this.intelFlags.lowAmmoWarned &&
      this.player.magAmmo[curWeapon.id] + this.player.ammoReserve[curWeapon.id] <= 8
    ) {
      this.intelFlags.lowAmmoWarned = true;
      this.cb.onToast('Intel: Weapon ammunition running low');
    }

    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.renAnim.play('death', 0.1, true);
      this.finishGame(false);
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.04) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot(isMoving);
    }
  }

  private emitHudSnapshot(isMoving = false): void {
    const p = this.player.pos;
    let zoneName = 'Eclipse City — Quarantine Street';
    let zoneKey = 'Quarantine Street';
    if (p.z > 24 && Math.abs(p.x) < 16) {
      zoneName = 'Kurokawa Hospital — Ward 302';
      zoneKey = 'Kurokawa Hospital';
    } else if (p.x < -21 && p.z > -3 && p.z < 17) {
      zoneName = 'Kurokawa Pharmacy Mart';
      zoneKey = 'Kurokawa Pharmacy Mart';
    } else if (p.x > 21 && p.z > -7 && p.z < 19) {
      zoneName = p.y > 4 ? 'Police Outpost — Sniper Rooftop' : 'Police Outpost Armory';
      zoneKey = p.y > 4 ? 'Police Sniper Rooftop' : 'Police Outpost Armory';
    } else if (p.x < -23 && p.z < -25) {
      zoneName = 'Aegis Safe Shelter (UV Protected)';
      zoneKey = 'Aegis Safe Shelter';
    } else if (p.z < -16 && Math.abs(p.x) < 22) {
      zoneName = 'Eclipse Plaza';
      zoneKey = 'Eclipse Plaza';
    }

    if (this.started && !this.cutsceneActive && !this.player.discoveredZones.has(zoneKey)) {
      this.player.discoveredZones.add(zoneKey);
      this.gainXP(50);
      this.sfx.chime();
      this.cb.onToast(`Discovered: ${zoneKey} (+50 XP)`);
    }

    const boss = this.enemies.find(e => e.type === 'boss' && e.alive);
    const blips: RadarBlip[] = [];
    for (const l of this.lootItems) {
      if (!l.collected) blips.push({ x: l.group.position.x, z: l.group.position.z, kind: 'loot' });
    }
    for (const sv of this.survivors) {
      if (!sv.rescued && !sv.following) blips.push({ x: sv.pos.x, z: sv.pos.z, kind: 'survivor' });
    }
    for (const e of this.enemies) {
      if (e.alive) blips.push({ x: e.pos.x, z: e.pos.z, kind: e.type === 'boss' ? 'boss' : 'enemy' });
    }

    const nearbyEnemies = this.enemies.filter(
      e => e.alive && e.pos.distanceTo(p) < 22
    ).length;
    const escortingCount = this.survivors.filter(sv => sv.following && !sv.escortedToShelter).length;

    const near = this.started && !this.cutsceneActive ? this.findNearestInteractable() : null;
    const stageInfo = STORY_STAGES[this.story.stage] || STORY_STAGES[STORY_STAGES.length - 1];
    const crosshairSpread =
      (this.isAimingActive() ? 2 : isMoving ? 10 : 5) + Math.min(10, this.camState.recoilPitch * 120);

    this.cb.onHudUpdate({
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      stamina: this.player.stamina,
      maxStamina: this.player.maxStamina,
      xp: this.player.xp,
      xpNext: this.player.xpNext,
      humanityXp: this.player.humanityXp,
      level: this.player.level,
      kills: this.player.kills,
      headshots: this.player.headshots,
      rescuedCount: this.player.rescuedCount,
      rescuedTotal: this.survivors.length,
      escortingCount,
      medSupplies: this.player.medSupplies,
      bandages: this.player.bandages,
      cleanWater: this.player.cleanWater,
      discoveredCount: this.player.discoveredZones.size,
      discoveredTotal: 7,
      hasKeycard: this.player.hasKeycard,
      nearbyEnemies,
      activeSlot: this.player.activeSlot,
      weapons: this.weapons.map(w => ({ ...w })),
      magAmmo: { ...this.player.magAmmo },
      ammoReserve: { ...this.player.ammoReserve },
      isReloading: this.player.reloading > 0,
      reloadingProgress:
        this.player.reloading > 0 ? 1 - Math.max(0, this.player.reloading) / this.player.reloadTotal : 0,
      isAiming: this.isAimingActive(),
      isCrouching: this.player.crouching,
      isSheltered: this.isUnderRoof(this.player.pos),
      isAcidSurge: this.weather.isAcidSurge,
      weatherTimeLeft: Math.ceil(this.weather.timer),
      zoneName,
      missionStage: this.story.stage,
      missionTitle: stageInfo.title,
      missionDesc: stageInfo.desc,
      interactPrompt: near ? near.label : null,
      bossActive: Boolean(boss),
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      playerX: p.x,
      playerZ: p.z,
      camYaw: this.camState.yaw,
      radarBlips: blips,
      crosshairSpread,
      combatArmorUnlocked: this.player.level >= 3,
      activePerks: this.getActivePerks(),
      abilities: { ...this.player.abilities },
      modelStatus: this.modelStatus,
      pointerLocked: this.pointerLocked || document.pointerLockElement === this.renderer.domElement,
      cutsceneActive: this.cutsceneActive,
      cutsceneTitleCard: this.cutscenePhase === 'title',
      cutscenePhase: this.cutscenePhase
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onWebGLContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onWebGLContextRestored);

    this.sfx.dispose();
    this.textures.dispose();
    this.envMap?.dispose();
    this.pmremGenerator.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.auraPoints.geometry.dispose();
    (this.auraPoints.material as THREE.Material).dispose();
    for (const cw of this.cyanWaves) {
      cw.mesh.geometry.dispose();
      (cw.mesh.material as THREE.Material).dispose();
    }
    this.scene.traverse(obj => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach(m => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
