import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag: string;
}

export interface RoofZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface FloorSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface StairRamp {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y0: number;
  y1: number;
  axis: 'z';
  dir: number;
}

export interface InteractiveDoor {
  mesh: THREE.Object3D;
  collider: ColliderBox;
  open: boolean;
  pos: THREE.Vector3;
  label: string;
}

export interface WorldGeometryData {
  colliders: ColliderBox[];
  roofZones: RoofZone[];
  floorSurfaces: FloorSurface[];
  stairRamps: StairRamp[];
  shootables: THREE.Object3D[];
  doors: InteractiveDoor[];
  hospRedLight: THREE.PointLight;
  hospFlickerLight: THREE.PointLight;
  classroomFlashLight: THREE.PointLight;
  fireLight: THREE.PointLight;
  vortexGroup: THREE.Group;
  helicopter: THREE.Group;
  helicopterRotor: THREE.Object3D;
  lightningLight: THREE.DirectionalLight;
}

function createSignTexture(text: string, bg: string, fg: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = fg;
  ctx.font = 'bold 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 84);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVortexTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 18, 256, 256, 250);
  grad.addColorStop(0, 'rgba(18, 8, 36, 0.96)');
  grad.addColorStop(0.24, 'rgba(162, 68, 255, 0.85)');
  grad.addColorStop(0.55, 'rgba(104, 34, 210, 0.48)');
  grad.addColorStop(1, 'rgba(16, 12, 34, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Spiral arms
  ctx.strokeStyle = 'rgba(216, 150, 255, 0.55)';
  ctx.lineWidth = 8;
  for (let arm = 0; arm < 5; arm++) {
    ctx.beginPath();
    const baseA = (arm / 5) * Math.PI * 2;
    for (let t = 0; t < 48; t++) {
      const r = 36 + t * 4.1;
      const a = baseA + t * 0.11;
      const x = 256 + Math.cos(a) * r;
      const y = 256 + Math.sin(a) * r;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildCityWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  castShadows: boolean
): WorldGeometryData {
  const colliders: ColliderBox[] = [];
  const roofZones: RoofZone[] = [];
  const floorSurfaces: FloorSurface[] = [];
  const stairRamps: StairRamp[] = [];
  const shootables: THREE.Object3D[] = [];
  const doors: InteractiveDoor[] = [];

  const addBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    opts: { noShadow?: boolean; noCollide?: boolean; noShootBlock?: boolean; tag?: string } = {}
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y + h * 0.5, z);
    mesh.castShadow = castShadows && !opts.noShadow;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (!opts.noCollide) {
      colliders.push({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: y,
        maxY: y + h,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        tag: opts.tag || 'wall'
      });
    }
    if (!opts.noShootBlock) shootables.push(mesh);
    return mesh;
  };

  // Rain-soaked reflective city asphalt extending cleanly into fog
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltMap,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.52,
    metalness: 0.22
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(280, 280), roadMat);
  ground.rotation.x = -Math.PI * 0.5;
  ground.receiveShadow = true;
  scene.add(ground);
  shootables.push(ground);

  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xc2cdd8,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  for (let z = -44; z <= 22; z += 6) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2.8), stripeMat);
    dash.rotation.x = -Math.PI * 0.5;
    dash.position.set(0, 0.025, z);
    scene.add(dash);
  }
  for (let x = -48; x <= 48; x += 6) {
    if (Math.abs(x) < 8) continue;
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.45), stripeMat);
    dash.rotation.x = -Math.PI * 0.5;
    dash.position.set(x, 0.025, 0);
    scene.add(dash);
  }

  // Flooded Street Rain Puddles (mirror-sheen low-roughness decals)
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x162436,
    roughness: 0.06,
    metalness: 0.78,
    transparent: true,
    opacity: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  for (const [px, pz, rx, rz] of [
    [-2.8, 16, 3.6, 5.2],
    [3.5, 4, 4.4, 3.8],
    [-4.2, -12, 5.1, 4.2],
    [2.5, -28, 4.8, 6.0]
  ]) {
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 20), puddleMat);
    puddle.rotation.x = -Math.PI * 0.5;
    puddle.scale.set(rx, rz, 1);
    puddle.position.set(px, 0.032, pz);
    scene.add(puddle);
  }

  // Quarantine Concrete Jersey Barriers
  const concMat = new THREE.MeshStandardMaterial({ map: textures.concreteMap, color: 0x5c6675, roughness: 0.88 });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0xd6962c, roughness: 0.65 });
  const addQuarantinePerimeter = (x: number, z: number, len: number, horizontal: boolean) => {
    const segs = Math.max(2, Math.floor(len / 8));
    for (let i = 0; i < segs; i++) {
      const offset = -len * 0.5 + (i + 0.5) * (len / segs);
      const bx = horizontal ? x + offset : x;
      const bz = horizontal ? z : z + offset;
      const w = horizontal ? len / segs - 0.35 : 1.1;
      const d = horizontal ? 1.1 : len / segs - 0.35;
      addBox(bx, 0, bz, w, 1.35, d, concMat, { tag: 'barricade' });
      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(horizontal ? w * 0.92 : 0.16, 0.14, horizontal ? 0.16 : d * 0.92),
        hazardMat
      );
      topRail.position.set(bx, 1.44, bz);
      scene.add(topRail);
    }
  };
  addQuarantinePerimeter(0, 58, 124, true);
  addQuarantinePerimeter(0, -56, 124, true);
  addQuarantinePerimeter(-62, 1, 114, false);
  addQuarantinePerimeter(62, 1, 114, false);

  // =========================================================================
  // A. KUROKAWA GENERAL HOSPITAL WARD (Reference Image 3 Aesthetic)
  // =========================================================================
  const hospWall = new THREE.MeshStandardMaterial({ color: 0xc2cedb, roughness: 0.72 });
  const hospFloorMat = new THREE.MeshStandardMaterial({ map: textures.hospitalTileMap, roughness: 0.35, metalness: 0.12 });
  const hospRoofMat = new THREE.MeshStandardMaterial({ map: textures.concreteMap, color: 0x364254, roughness: 0.8 });

  const hospFloor = new THREE.Mesh(new THREE.BoxGeometry(32, 0.08, 28), hospFloorMat);
  hospFloor.position.set(0, 0.04, 38);
  hospFloor.receiveShadow = true;
  scene.add(hospFloor);
  shootables.push(hospFloor);

  // Outer Hospital Walls (Double Exit Doors at x: -2.5..+2.5, z=24)
  addBox(-9.25, 0, 24, 13.5, 4.4, 0.6, hospWall);
  addBox(9.25, 0, 24, 13.5, 4.4, 0.6, hospWall);
  addBox(0, 3.2, 24, 5.0, 1.2, 0.6, hospWall, { noCollide: true });
  addBox(0, 0, 52, 32, 4.4, 0.6, hospWall);
  addBox(-16, 0, 38, 0.6, 4.4, 28, hospWall);
  addBox(16, 0, 38, 0.6, 4.4, 28, hospWall);

  // Left Wall Amber Gridded Windows (matching Reference Image 3)
  const warmWinMat = new THREE.MeshStandardMaterial({
    color: 0xffb86b,
    emissive: 0xd97629,
    emissiveIntensity: 0.72,
    roughness: 0.2
  });
  for (const wz of [30, 38, 46]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 3.8), warmWinMat);
    win.position.set(-15.65, 2.2, wz);
    scene.add(win);
  }

  // Hospital Roof & Overhead Cool-White Fluorescent Light Strips (2 parallel rows down ward)
  addBox(0, 4.4, 38, 32.6, 0.4, 28.6, hospRoofMat, { noCollide: true });
  roofZones.push({ minX: -16.3, maxX: 16.3, minZ: 23.7, maxZ: 52.3, y: 4.4 });

  const fluorHousingMat = new THREE.MeshStandardMaterial({ color: 0x26303d, roughness: 0.5, metalness: 0.45 });
  const fluorTubeMat = new THREE.MeshBasicMaterial({ color: 0xdff7ff });
  for (const fx of [-3.4, 3.4]) {
    for (const fz of [27, 33, 39, 45]) {
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 2.3), fluorHousingMat);
      fixture.position.set(fx, 4.32, fz);
      const tubes = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 2.1), fluorTubeMat);
      tubes.rotation.x = Math.PI * 0.5;
      tubes.position.set(fx, 4.27, fz);
      scene.add(fixture, tubes);
    }
  }

  // Arched Ceiling Beams & Tattered Atmosphere (Reference Image 1)
  const archMat = new THREE.MeshStandardMaterial({ color: 0x3b4859, roughness: 0.85 });
  for (const az of [29, 36, 43, 49]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(31.5, 0.42, 0.55), archMat);
    beam.position.set(0, 4.18, az);
    scene.add(beam);
  }

  // Interior Hospital Room Partitions (Ward 302 Patient Room, Medical Storage & Corridor -> Reception)
  addBox(-1.8, 0, 46, 0.45, 4.3, 11.5, hospWall);
  addBox(1.8, 0, 46, 0.45, 4.3, 11.5, hospWall);
  addBox(-10.5, 0, 36, 10.8, 4.3, 0.45, hospWall);
  addBox(10.5, 0, 36, 10.8, 4.3, 0.45, hospWall);

  // Shared PBR Materials & Geometries for Multi-Part Hospital Equipment (Intel iGPU Optimized)
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x9aa8b8, metalness: 0.78, roughness: 0.26 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x222a35, metalness: 0.68, roughness: 0.42 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x14171c, metalness: 0.05, roughness: 0.88 });
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0xe6f0fa, metalness: 0.02, roughness: 0.68 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0x3b678c, metalness: 0.02, roughness: 0.78 });
  const chassisDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e2936, metalness: 0.22, roughness: 0.42 });
  const cleanWhiteMat = new THREE.MeshStandardMaterial({ color: 0xd9e3ee, metalness: 0.14, roughness: 0.46 });
  const ivBagMat = new THREE.MeshStandardMaterial({
    color: 0x99e6ff,
    transparent: true,
    opacity: 0.78,
    roughness: 0.15,
    metalness: 0.1
  });

  const makeRoundedRectGeo = (w: number, h: number, depth: number, radius: number, bevel = 0.02): THREE.ExtrudeGeometry => {
    const hw = w * 0.5;
    const hh = h * 0.5;
    const r = Math.min(radius, hw * 0.45, hh * 0.45);
    const shape = new THREE.Shape();
    shape.moveTo(-hw + r, -hh);
    shape.lineTo(hw - r, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    shape.lineTo(hw, hh - r);
    shape.quadraticCurveTo(hw, hh, hw - r, hh);
    shape.lineTo(-hw + r, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    shape.lineTo(-hw, -hh + r);
    shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 6
    });
    geo.center();
    return geo;
  };

  // Shared Hospital Bed Geometries
  const bedCasterGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12);
  bedCasterGeo.rotateX(Math.PI * 0.5);
  const bedLegGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.24, 10);
  const bedDeckGeo = new THREE.BoxGeometry(2.18, 0.08, 1.24);
  const bedUnderBeamGeo = new THREE.BoxGeometry(1.72, 0.07, 0.88);
  const bedMattressGeo = makeRoundedRectGeo(2.08, 1.18, 0.17, 0.09, 0.022);
  bedMattressGeo.rotateX(Math.PI * 0.5);
  const bedBlanketGeo = makeRoundedRectGeo(1.26, 1.24, 0.06, 0.06, 0.018);
  bedBlanketGeo.rotateX(Math.PI * 0.5);
  const bedPillowGeo = makeRoundedRectGeo(0.40, 0.68, 0.09, 0.08, 0.024);
  bedPillowGeo.rotateX(Math.PI * 0.5);
  const boardArchGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.26, 10);
  boardArchGeo.rotateX(Math.PI * 0.5);
  const boardPostGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.62, 10);
  const boardRungGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8);
  const bedRailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.62, 0.54, 0),
    new THREE.Vector3(-0.62, 0.80, 0),
    new THREE.Vector3(0.18, 0.80, 0),
    new THREE.Vector3(0.18, 0.54, 0)
  ]);
  const bedRailGeo = new THREE.TubeGeometry(bedRailCurve, 14, 0.016, 8, false);
  const bedRailMidGeo = new THREE.BoxGeometry(0.78, 0.024, 0.024);

  // Shared IV Pole Geometries
  const ivHubGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.07, 10);
  const ivArmGeo = new THREE.BoxGeometry(0.48, 0.032, 0.04);
  const ivMastGeo = new THREE.CylinderGeometry(0.018, 0.025, 1.88, 10);
  const ivHookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.90, 0),
    new THREE.Vector3(0, 2.02, 0.06),
    new THREE.Vector3(0, 1.98, 0.14)
  ]);
  const ivHookGeo = new THREE.TubeGeometry(ivHookCurve, 10, 0.010, 6, false);
  const ivBagGeo = new THREE.CapsuleGeometry(0.055, 0.13, 4, 10);
  const ivDripTubeGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.66, 0.14),
      new THREE.Vector3(0.14, 1.15, 0.04),
      new THREE.Vector3(0.28, 0.72, -0.25)
    ]),
    12,
    0.007,
    6,
    false
  );

  const addHospitalBed = (bx: number, bz: number, faceDir: number, withIv = false) => {
    const bg = new THREE.Group();
    bg.position.set(bx, 0, bz);
    bg.rotation.y = faceDir;

    for (const cx of [-0.94, 0.94]) {
      for (const cz of [-0.52, 0.52]) {
        const caster = new THREE.Mesh(bedCasterGeo, rubberMat);
        caster.position.set(cx, 0.055, cz);
        const leg = new THREE.Mesh(bedLegGeo, frameMat);
        leg.position.set(cx, 0.22, cz);
        bg.add(caster, leg);
      }
    }

    const underBeam = new THREE.Mesh(bedUnderBeamGeo, darkMetalMat);
    underBeam.position.y = 0.24;
    const deck = new THREE.Mesh(bedDeckGeo, frameMat);
    deck.position.y = 0.40;
    deck.castShadow = castShadows;
    deck.receiveShadow = true;

    const mattress = new THREE.Mesh(bedMattressGeo, mattressMat);
    mattress.position.y = 0.54;
    mattress.castShadow = castShadows;
    mattress.receiveShadow = true;

    const blanket = new THREE.Mesh(bedBlanketGeo, blanketMat);
    blanket.position.set(0.36, 0.65, 0);
    const pillow = new THREE.Mesh(bedPillowGeo, mattressMat);
    pillow.position.set(-0.74, 0.69, 0);
    bg.add(underBeam, deck, mattress, blanket, pillow);

    // Sculpted Tubular Headboard & Footboard with Vertical Rungs
    for (const [bxOff, hOff] of [
      [-1.08, 0.68],
      [1.08, 0.56]
    ] as [number, number][]) {
      const bar = new THREE.Mesh(boardArchGeo, frameMat);
      bar.position.set(bxOff, hOff + 0.31, 0);
      bg.add(bar);
      for (const pz of [-0.59, 0.59]) {
        const post = new THREE.Mesh(boardPostGeo, frameMat);
        post.position.set(bxOff, hOff, pz);
        bg.add(post);
      }
      for (const rz of [-0.36, -0.12, 0.12, 0.36]) {
        const rung = new THREE.Mesh(boardRungGeo, frameMat);
        rung.position.set(bxOff, hOff + 0.06, rz);
        bg.add(rung);
      }
    }

    // Dual Chrome Safety Side Rails
    for (const sideZ of [-0.62, 0.62]) {
      const rail = new THREE.Mesh(bedRailGeo, frameMat);
      rail.position.z = sideZ;
      const midRail = new THREE.Mesh(bedRailMidGeo, frameMat);
      midRail.position.set(-0.22, 0.66, sideZ);
      bg.add(rail, midRail);
    }

    if (withIv) {
      const ivGroup = new THREE.Group();
      ivGroup.position.set(-0.86, 0, 0.86);
      const ivHub = new THREE.Mesh(ivHubGeo, darkMetalMat);
      ivHub.position.y = 0.10;
      const ivArmA = new THREE.Mesh(ivArmGeo, frameMat);
      ivArmA.position.y = 0.08;
      const ivArmB = new THREE.Mesh(ivArmGeo, frameMat);
      ivArmB.position.y = 0.08;
      ivArmB.rotation.y = Math.PI * 0.5;
      ivGroup.add(ivHub, ivArmA, ivArmB);
      for (const [cx, cz] of [
        [0.22, 0],
        [-0.22, 0],
        [0, 0.22],
        [0, -0.22]
      ]) {
        const w = new THREE.Mesh(bedCasterGeo, rubberMat);
        w.scale.setScalar(0.65);
        w.position.set(cx, 0.036, cz);
        ivGroup.add(w);
      }
      const pole = new THREE.Mesh(ivMastGeo, frameMat);
      pole.position.y = 1.02;
      const hook = new THREE.Mesh(ivHookGeo, frameMat);
      const ivBag = new THREE.Mesh(ivBagGeo, ivBagMat);
      ivBag.position.set(0, 1.80, 0.14);
      const drip = new THREE.Mesh(ivDripTubeGeo, ivBagMat);
      ivGroup.add(pole, hook, ivBag, drip);
      bg.add(ivGroup);
    }

    scene.add(bg);
    shootables.push(deck, mattress);
    colliders.push({
      minX: bx - 1.25,
      maxX: bx + 1.25,
      minY: 0,
      maxY: 1.1,
      minZ: bz - 0.78,
      maxZ: bz + 0.78,
      tag: 'bed'
    });
  };

  // Ren's Awakening Bed at (-4.8, 0, 42) + Ward Beds
  addHospitalBed(-4.8, 42, 0, true);
  addHospitalBed(-11.2, 42, 0, false);
  addHospitalBed(-4.8, 48, 0, false);
  addHospitalBed(5.8, 42, Math.PI, true);
  addHospitalBed(5.8, 48, Math.PI, false);
  addHospitalBed(10.8, 39, Math.PI, false);

  // Mobile Clinical ECG Vital Monitors (Shared Geometries & Live Canvas Waveform Texture)
  const monBaseArmGeo = new THREE.BoxGeometry(0.46, 0.032, 0.045);
  const monPoleGeo = new THREE.CylinderGeometry(0.025, 0.034, 1.18, 10);
  const monChassisGeo = makeRoundedRectGeo(0.46, 0.34, 0.18, 0.03, 0.015);
  const monHandleGeo = new THREE.BoxGeometry(0.24, 0.032, 0.045);
  const monScreenGeo = new THREE.PlaneGeometry(0.36, 0.25);
  const ecgScreenMat = new THREE.MeshStandardMaterial({
    map: textures.ecgMonitorMap,
    emissive: 0xffffff,
    emissiveMap: textures.ecgMonitorMap,
    emissiveIntensity: 0.75,
    roughness: 0.22
  });
  const monCableGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.21, 1.32, 0),
      new THREE.Vector3(0.44, 1.05, -0.32),
      new THREE.Vector3(0.75, 0.72, -0.78)
    ]),
    12,
    0.008,
    6,
    false
  );

  const addEcgMonitor = (mx: number, mz: number, rotY: number) => {
    const mg = new THREE.Group();
    mg.position.set(mx, 0, mz);
    mg.rotation.y = rotY;
    for (let i = 0; i < 2; i++) {
      const arm = new THREE.Mesh(monBaseArmGeo, darkMetalMat);
      arm.position.y = 0.075;
      arm.rotation.y = i * Math.PI * 0.5 + Math.PI * 0.25;
      mg.add(arm);
    }
    for (const [cx, cz] of [
      [0.18, 0.18],
      [-0.18, 0.18],
      [0.18, -0.18],
      [-0.18, -0.18]
    ]) {
      const wheel = new THREE.Mesh(bedCasterGeo, rubberMat);
      wheel.scale.setScalar(0.65);
      wheel.position.set(cx, 0.036, cz);
      mg.add(wheel);
    }
    const stand = new THREE.Mesh(monPoleGeo, frameMat);
    stand.position.y = 0.66;
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.025, 0.22), darkMetalMat);
    tray.position.y = 0.96;
    const chassis = new THREE.Mesh(monChassisGeo, chassisDarkMat);
    chassis.position.set(0, 1.38, 0);
    chassis.rotation.x = -0.10;
    const topHandle = new THREE.Mesh(monHandleGeo, frameMat);
    topHandle.position.set(0, 1.59, -0.02);
    const screenMesh = new THREE.Mesh(monScreenGeo, ecgScreenMat);
    screenMesh.position.set(0, 1.38, 0.108);
    screenMesh.rotation.x = -0.10;
    const cable = new THREE.Mesh(monCableGeo, rubberMat);
    mg.add(stand, tray, chassis, topHandle, screenMesh, cable);
    scene.add(mg);
  };
  addEcgMonitor(-6.4, 43.3, 0.35);
  addEcgMonitor(7.4, 40.7, -2.7);

  // Detailed Grounded Wheelchair in Ward 302 Corridor
  const wc = new THREE.Group();
  wc.position.set(-12.2, 0, 47.2);
  wc.rotation.y = 0.45;
  const wcCushionGeo = makeRoundedRectGeo(0.54, 0.50, 0.06, 0.04, 0.015);
  wcCushionGeo.rotateX(Math.PI * 0.5);
  const wcSeat = new THREE.Mesh(wcCushionGeo, darkMetalMat);
  wcSeat.position.y = 0.50;
  const wcBackGeo = makeRoundedRectGeo(0.54, 0.50, 0.05, 0.04, 0.015);
  const wcBack = new THREE.Mesh(wcBackGeo, darkMetalMat);
  wcBack.position.set(0, 0.78, -0.24);
  const wcWheelGeo = new THREE.TorusGeometry(0.28, 0.025, 8, 22);
  const wcPushRimGeo = new THREE.TorusGeometry(0.22, 0.010, 6, 18);
  const wcSpokeGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.52, 6);
  const wcFrontWheelGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.032, 12);
  wcFrontWheelGeo.rotateZ(Math.PI * 0.5);

  for (const sx of [-0.30, 0.30]) {
    const tire = new THREE.Mesh(wcWheelGeo, rubberMat);
    tire.rotation.y = Math.PI * 0.5;
    tire.position.set(sx, 0.305, -0.08);
    const pushRim = new THREE.Mesh(wcPushRimGeo, frameMat);
    pushRim.rotation.y = Math.PI * 0.5;
    pushRim.position.set(sx + (sx > 0 ? 0.032 : -0.032), 0.305, -0.08);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 10), frameMat);
    hub.rotation.z = Math.PI * 0.5;
    hub.position.set(sx, 0.305, -0.08);
    for (let s = 0; s < 3; s++) {
      const sp = new THREE.Mesh(wcSpokeGeo, frameMat);
      sp.position.set(sx, 0.305, -0.08);
      sp.rotation.x = (s * Math.PI) / 3;
      wc.add(sp);
    }
    const frontWheel = new THREE.Mesh(wcFrontWheelGeo, rubberMat);
    frontWheel.position.set(sx * 0.85, 0.09, 0.25);
    const frontFork = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.36, 0.045), frameMat);
    frontFork.position.set(sx * 0.85, 0.27, 0.24);
    const sideFrame = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.52), frameMat);
    sideFrame.position.set(sx * 0.88, 0.44, 0.0);
    const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.42), rubberMat);
    armrest.position.set(sx * 0.90, 0.68, -0.02);
    const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.62, 8), frameMat);
    backPost.position.set(sx * 0.88, 0.76, -0.25);
    const pushGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8), rubberMat);
    pushGrip.rotation.x = Math.PI * 0.5;
    pushGrip.position.set(sx * 0.88, 1.04, -0.31);
    const footPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.16), darkMetalMat);
    footPlate.position.set(sx * 0.52, 0.14, 0.34);
    wc.add(tire, pushRim, hub, frontWheel, frontFork, sideFrame, armrest, backPost, pushGrip, footPlate);
  }
  // Tubular X-cross brace under seat
  for (const ang of [0.65, -0.65]) {
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.58, 8), frameMat);
    brace.position.set(0, 0.34, 0);
    brace.rotation.z = ang;
    wc.add(brace);
  }
  wc.add(wcSeat, wcBack);
  scene.add(wc);

  // Grounded Rolling Medical Stretcher with Scissor X-Frame, Casters & Oxygen Cylinder
  const stretcher = new THREE.Group();
  stretcher.position.set(11.5, 0, 46.5);
  const strMattressGeo = makeRoundedRectGeo(2.04, 0.78, 0.11, 0.06, 0.018);
  strMattressGeo.rotateX(Math.PI * 0.5);
  const strBed = new THREE.Mesh(strMattressGeo, mattressMat);
  strBed.position.y = 0.80;
  const strPillow = new THREE.Mesh(bedPillowGeo, mattressMat);
  strPillow.scale.set(0.85, 1, 0.72);
  strPillow.position.set(-0.76, 0.90, 0);
  const strFrame = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.065, 0.82), frameMat);
  strFrame.position.y = 0.70;
  const strLowerTray = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.04, 0.64), darkMetalMat);
  strLowerTray.position.y = 0.18;
  for (const cx of [-0.82, 0.82]) {
    for (const cz of [-0.28, 0.28]) {
      const wheel = new THREE.Mesh(bedCasterGeo, rubberMat);
      wheel.position.set(cx, 0.055, cz);
      const fork = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.04), frameMat);
      fork.position.set(cx, 0.12, cz);
      stretcher.add(wheel, fork);
    }
  }
  for (const sz of [-0.25, 0.25]) {
    for (const ang of [0.78, -0.78]) {
      const scissor = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.76, 0.05), frameMat);
      scissor.position.set(0, 0.44, sz);
      scissor.rotation.z = ang;
      stretcher.add(scissor);
    }
  }
  for (const rz of [-0.42, 0.42]) {
    const rail = new THREE.Mesh(bedRailGeo, frameMat);
    rail.scale.set(1.15, 0.88, 1);
    rail.position.set(0.18, 0.26, rz);
    stretcher.add(rail);
  }
  const o2Tank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.56, 12),
    new THREE.MeshStandardMaterial({ color: 0x257953, metalness: 0.45, roughness: 0.35 })
  );
  o2Tank.rotation.z = Math.PI * 0.5;
  o2Tank.position.set(-0.42, 0.26, 0);
  const o2Valve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.032, 0.08, 8),
    new THREE.MeshStandardMaterial({ color: 0xc89d3e, metalness: 0.85, roughness: 0.25 })
  );
  o2Valve.rotation.z = Math.PI * 0.5;
  o2Valve.position.set(-0.73, 0.26, 0);
  stretcher.add(strBed, strPillow, strFrame, strLowerTray, o2Tank, o2Valve);
  scene.add(stretcher);

  // Medical Storage Cabinet with Glazed Medicine Doors + Emergency Crash Cart
  const cabGroup = new THREE.Group();
  cabGroup.position.set(-14.6, 0, 49.2);
  const cabPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.10, 0.84), darkMetalMat);
  cabPlinth.position.y = 0.05;
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.60, 1.94, 0.88), cleanWhiteMat);
  cabBody.position.y = 1.07;
  cabBody.castShadow = castShadows;
  cabBody.receiveShadow = true;
  const cabFront = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 1.84),
    new THREE.MeshStandardMaterial({ map: textures.hospitalCabinetMap, roughness: 0.28, metalness: 0.18 })
  );
  cabFront.position.set(0, 1.07, 0.445);
  const cabCrown = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.08, 0.92), frameMat);
  cabCrown.position.y = 2.07;
  cabGroup.add(cabPlinth, cabBody, cabFront, cabCrown);
  scene.add(cabGroup);
  shootables.push(cabBody);
  colliders.push({
    minX: -15.4,
    maxX: -13.8,
    minY: 0,
    maxY: 2.1,
    minZ: 48.75,
    maxZ: 49.65,
    tag: 'cabinet'
  });

  // Red & White Emergency Crash Cart beside Ward Wall (clear of medkit pickup at -13.2, 48.2)
  const cart = new THREE.Group();
  cart.position.set(-14.5, 0, 46.6);
  const cartRedMat = new THREE.MeshStandardMaterial({ color: 0xb92b3a, roughness: 0.42, metalness: 0.28 });
  for (const cx of [-0.28, 0.28]) {
    for (const cz of [-0.20, 0.20]) {
      const wheel = new THREE.Mesh(bedCasterGeo, rubberMat);
      wheel.position.set(cx, 0.055, cz);
      cart.add(wheel);
    }
  }
  const cartBase = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.50), darkMetalMat);
  cartBase.position.y = 0.13;
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.46), cartRedMat);
  cartBody.position.y = 0.52;
  const cartTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.52), cleanWhiteMat);
  cartTop.position.y = 0.90;
  for (let d = 0; d < 4; d++) {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.24), frameMat);
    handle.position.set(0.32, 0.28 + d * 0.16, 0);
    cart.add(handle);
  }
  const defib = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.24), chassisDarkMat);
  defib.position.set(0, 1.01, 0);
  cart.add(cartBase, cartBody, cartTop, defib);
  scene.add(cart);

  // Detailed L-Shaped Hospital Reception Counter + Dual Triage Monitors + Chair
  const recBaseMat = new THREE.MeshStandardMaterial({ color: 0x34597a, roughness: 0.52, metalness: 0.15 });
  const recTopMat = new THREE.MeshStandardMaterial({ color: 0xd8e2ec, roughness: 0.28, metalness: 0.22 });
  const triageScreenMat = new THREE.MeshStandardMaterial({
    map: textures.triageScreenMap,
    emissive: 0xffffff,
    emissiveMap: textures.triageScreenMap,
    emissiveIntensity: 0.72,
    roughness: 0.2
  });

  // Main front counter + East wing return with recessed toe-kick & raised privacy ledge
  addBox(8.6, 0, 29.0, 4.4, 0.10, 1.02, darkMetalMat, { noCollide: true });
  addBox(8.6, 0.10, 29.0, 4.4, 0.94, 1.1, recBaseMat, { tag: 'counter' });
  addBox(8.6, 1.04, 29.0, 4.52, 0.06, 1.22, recTopMat, { noCollide: true });
  addBox(8.6, 1.10, 28.62, 4.42, 0.22, 0.36, cleanWhiteMat, { noCollide: true });

  addBox(10.4, 0, 31.0, 1.02, 0.10, 3.2, darkMetalMat, { noCollide: true });
  addBox(10.4, 0.10, 31.0, 1.1, 0.94, 3.2, recBaseMat, { tag: 'counter' });
  addBox(10.4, 1.04, 31.0, 1.22, 0.06, 3.28, recTopMat, { noCollide: true });

  for (const tx of [7.9, 9.2]) {
    const mon = new THREE.Group();
    mon.position.set(tx, 1.10, 29.05);
    mon.rotation.y = tx < 8.5 ? 0.18 : -0.18;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.18), darkMetalMat);
    foot.position.y = 0.01;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.05), darkMetalMat);
    neck.position.y = 0.10;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.40, 0.04), chassisDarkMat);
    panel.position.y = 0.32;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.34), triageScreenMat);
    scr.position.set(0, 0.32, 0.022);
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.018, 0.14), darkMetalMat);
    kb.position.set(0, 0.01, 0.18);
    mon.add(foot, neck, panel, scr, kb);
    scene.add(mon);
  }

  // Ergonomic Reception Task Chair behind desk (clear of Keycard at 8.6, 30.6)
  const recChair = new THREE.Group();
  recChair.position.set(9.1, 0, 31.9);
  recChair.rotation.y = -2.4;
  const chairCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), frameMat);
  chairCyl.position.y = 0.26;
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.46), darkMetalMat);
  chairSeat.position.y = 0.46;
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.06), darkMetalMat);
  chairBack.position.set(0, 0.74, -0.21);
  for (let i = 0; i < 2; i++) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.03, 0.04), darkMetalMat);
    leg.position.y = 0.07;
    leg.rotation.y = i * Math.PI * 0.5;
    recChair.add(leg);
  }
  recChair.add(chairCyl, chairSeat, chairBack);
  scene.add(recChair);

  // Detailed Elevator Double Steel Doors (West Lobby Wall) & Fire Stairwell Door (East Lobby Wall)
  const elevMat = new THREE.MeshStandardMaterial({ color: 0x738191, metalness: 0.82, roughness: 0.24 });
  const elevGroup = new THREE.Group();
  elevGroup.position.set(-15.58, 0, 29.5);
  const elevJamb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.78, 2.62), darkMetalMat);
  elevJamb.position.y = 1.39;
  const elevLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.62, 1.14), elevMat);
  elevLeft.position.set(0.08, 1.31, -0.585);
  const elevRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.62, 1.14), elevMat);
  elevRight.position.set(0.08, 1.31, 0.585);
  const elevFloorInd = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.22, 0.62),
    new THREE.MeshBasicMaterial({ color: 0x0b1622 })
  );
  elevFloorInd.position.set(0.10, 2.95, 0);
  const elevNum = new THREE.Mesh(
    new THREE.PlaneGeometry(0.44, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xff425b })
  );
  elevNum.rotation.y = Math.PI * 0.5;
  elevNum.position.set(0.145, 2.95, 0);
  const callPlate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.16), frameMat);
  callPlate.position.set(0.10, 1.25, 1.56);
  elevGroup.add(elevJamb, elevLeft, elevRight, elevFloorInd, elevNum, callPlate);
  scene.add(elevGroup);

  const fireDoorMat = new THREE.MeshStandardMaterial({ color: 0x35644c, roughness: 0.45, metalness: 0.22 });
  const fireGlassMat = new THREE.MeshStandardMaterial({
    color: 0x99d6eb,
    transparent: true,
    opacity: 0.5,
    roughness: 0.15,
    metalness: 0.2
  });
  const stairDoorGroup = new THREE.Group();
  stairDoorGroup.position.set(15.58, 0, 29.5);
  const stairJamb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.58, 1.76), darkMetalMat);
  stairJamb.position.y = 1.29;
  const stairLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.46, 1.54), fireDoorMat);
  stairLeaf.position.set(-0.07, 1.23, 0);
  const stairWin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 0.34), fireGlassMat);
  stairWin.position.set(-0.07, 1.68, 0.28);
  const panicBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.12), frameMat);
  panicBar.position.set(-0.16, 1.04, 0);
  stairDoorGroup.add(stairJamb, stairLeaf, stairWin, panicBar);
  scene.add(stairDoorGroup);

  // Hospital Lights: Cool Cyan Ward Fill + Warm Amber Window Fill + Flickering Corridor + Red Exit Beacon
  const hospWardLight = new THREE.PointLight(0x9be5ff, 5.4, 28);
  hospWardLight.position.set(0, 3.9, 32);
  scene.add(hospWardLight);

  const hospFlickerLight = new THREE.PointLight(0x7ad7ff, 4.5, 20);
  hospFlickerLight.position.set(-8.5, 3.8, 43);
  scene.add(hospFlickerLight);

  const hospAmberLight = new THREE.PointLight(0xff9c42, 4.0, 18);
  hospAmberLight.position.set(-10, 2.8, 36);
  scene.add(hospAmberLight);

  const hospRedLight = new THREE.PointLight(0xff223d, 7.5, 22);
  hospRedLight.position.set(0, 3.6, 25.5);
  scene.add(hospRedLight);

  // Red Beacon Fixture Mesh & Glowing EXIT Sign above Double Exit Doors
  const beaconBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xff2b47 })
  );
  beaconBulb.position.set(0, 3.55, 24.4);
  const exitSignTex = createSignTexture('EXIT', '#1d070c', '#ff425b', '#ff425b');
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 0.48),
    new THREE.MeshBasicMaterial({ map: exitSignTex })
  );
  exitSign.position.set(0, 3.25, 24.36);
  exitSign.rotation.y = Math.PI;
  scene.add(beaconBulb, exitSign);

  // Fixed Outer Aluminum Frame & Wall Keycard Reader beside Hospital Exit
  const exitOuterFrame = new THREE.Group();
  exitOuterFrame.position.set(0, 0, 24);
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.22, 0.66), darkMetalMat);
  postL.position.set(-2.42, 1.61, 0);
  const postR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.22, 0.66), darkMetalMat);
  postR.position.set(2.42, 1.61, 0);
  const headerBar = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.16, 0.66), darkMetalMat);
  headerBar.position.set(0, 3.16, 0);
  const readerBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.10), chassisDarkMat);
  readerBox.position.set(-2.78, 1.28, 0.34);
  const readerLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.04, 0.02),
    new THREE.MeshBasicMaterial({ color: 0xff3b5c })
  );
  readerLed.position.set(-2.78, 1.36, 0.39);
  exitOuterFrame.add(postL, postR, headerBar, readerBox, readerLed);
  scene.add(exitOuterFrame);

  // Interactive Hospital Split Double Glass Exit Doors (unlocked by Security Keycard)
  const exitDoorGlassMat = new THREE.MeshStandardMaterial({
    color: 0x76d6f5,
    transparent: true,
    opacity: 0.44,
    roughness: 0.12,
    metalness: 0.25
  });
  const exitDoorGroup = new THREE.Group();
  exitDoorGroup.position.set(0, 0, 24);
  for (const sideSign of [-1, 1]) {
    const cx = sideSign * 1.14;
    const leafGroup = new THREE.Group();
    leafGroup.position.set(cx, 0, 0);
    const glassPane = new THREE.Mesh(new THREE.BoxGeometry(2.14, 2.86, 0.06), exitDoorGlassMat);
    glassPane.position.y = 1.52;
    const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.28, 0.14), frameMat);
    kickPlate.position.y = 0.14;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.14, 0.14), frameMat);
    topRail.position.y = 3.01;
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.10, 0.13), frameMat);
    midRail.position.y = 1.12;
    const stileOuter = new THREE.Mesh(new THREE.BoxGeometry(0.11, 3.08, 0.14), frameMat);
    stileOuter.position.set(sideSign * 1.075, 1.54, 0);
    const stileInner = new THREE.Mesh(new THREE.BoxGeometry(0.11, 3.08, 0.14), frameMat);
    stileInner.position.set(-sideSign * 1.075, 1.54, 0);
    const crashBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.10), cleanWhiteMat);
    crashBar.position.set(0, 1.12, 0.11);
    leafGroup.add(glassPane, kickPlate, topRail, midRail, stileOuter, stileInner, crashBar);
    exitDoorGroup.add(leafGroup);
    shootables.push(glassPane, kickPlate);
  }
  scene.add(exitDoorGroup);
  const exitDoorCollider: ColliderBox = {
    minX: -2.3,
    maxX: 2.3,
    minY: 0,
    maxY: 3.1,
    minZ: 23.875,
    maxZ: 24.125,
    tag: 'door'
  };
  colliders.push(exitDoorCollider);
  doors.push({
    mesh: exitDoorGroup,
    collider: exitDoorCollider,
    open: false,
    pos: new THREE.Vector3(0, 1.5, 24),
    label: '[E] Open Hospital Exit Doors (Keycard)'
  });

  // =========================================================================
  // A2. KUROKAWA HIGH CLASSROOM BAY (z = 90, isolated for Opening Cutscene)
  // =========================================================================
  const classWood = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.65 });
  const classWall = new THREE.MeshStandardMaterial({ color: 0xd6d1c4, roughness: 0.82 });
  const classFloor = new THREE.Mesh(new THREE.BoxGeometry(16, 0.1, 14), classWood);
  classFloor.position.set(0, 0.05, 92);
  scene.add(classFloor);

  addBox(0, 0, 85.2, 16, 4.2, 0.4, classWall, { noCollide: true });
  addBox(0, 0, 98.8, 16, 4.2, 0.4, classWall, { noCollide: true });
  addBox(-7.8, 0, 92, 0.4, 4.2, 14, classWall, { noCollide: true });
  addBox(7.8, 0, 92, 0.4, 4.2, 14, classWall, { noCollide: true });
  addBox(0, 4.2, 92, 16, 0.3, 14, classWall, { noCollide: true });

  // Chalkboard at front of Classroom
  const chalkMat = new THREE.MeshStandardMaterial({ color: 0x1e4031, roughness: 0.8 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.6, 0.1), chalkMat);
  board.position.set(0, 2.0, 85.5);
  scene.add(board);

  // Classroom Left-Wall Windows glowing with Eclipse sky outside
  const stormWinMat = new THREE.MeshStandardMaterial({
    color: 0x6b46c1,
    emissive: 0x4c2b99,
    emissiveIntensity: 0.9
  });
  for (const cwz of [88.5, 92.0, 95.5]) {
    const cw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.0, 2.6), stormWinMat);
    cw.position.set(-7.55, 2.1, cwz);
    scene.add(cw);
  }

  // Student Desks & Chairs (Ren seated at (0, 0, 91.5))
  const deskTopMat = new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.55 });
  for (const dx of [-3.2, 0, 3.2]) {
    for (const dz of [88.8, 91.5, 94.2]) {
      const dg = new THREE.Group();
      dg.position.set(dx, 0, dz);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.62), deskTopMat);
      top.position.set(0, 0.74, -0.45);
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.72, 0.50), frameMat);
      legs.position.set(0, 0.36, -0.45);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.44), deskTopMat);
      seat.position.set(0, 0.46, 0.08);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.05), deskTopMat);
      back.position.set(0, 0.72, 0.28);
      dg.add(top, legs, seat, back);
      scene.add(dg);
    }
  }
  const classroomLight = new THREE.PointLight(0xd9e8ff, 3.6, 18);
  classroomLight.position.set(0, 3.6, 92);
  const classroomFlashLight = new THREE.PointLight(0x8b5cf6, 0.5, 20);
  classroomFlashLight.position.set(-6.5, 2.5, 92);
  scene.add(classroomLight, classroomFlashLight);

  // =========================================================================
  // B. ENTERABLE PHARMACY MART + "ECLIPSE" BILLBOARD SIGN (Ref Image 1)
  // =========================================================================
  const pharmMat = new THREE.MeshStandardMaterial({ map: textures.concreteMap, color: 0x3d4b5e, roughness: 0.78 });
  addBox(-32, 4.1, 7, 20.6, 0.4, 18.6, pharmMat, { noCollide: true });
  roofZones.push({ minX: -42.3, maxX: -21.7, minZ: -2.3, maxZ: 16.3, y: 4.1 });
  addBox(-42, 0, 7, 0.6, 4.1, 18, pharmMat);
  addBox(-22, 0, 11.5, 0.6, 4.1, 9, pharmMat);
  addBox(-22, 0, 0.2, 0.6, 4.1, 4.4, pharmMat);
  addBox(-32, 0, 16, 20, 4.1, 0.6, pharmMat);
  addBox(-32, 0, -2, 20, 4.1, 0.6, pharmMat);

  // Upper facade + ECLIPSE glowing neon billboard (Reference Image 1)
  addBox(-32, 4.5, 7, 20, 4.2, 18, pharmMat, { noCollide: true });
  const eclipseSignTex = createSignTexture('ECLIPSE', '#0e1624', '#e8f5ff', '#38e8ff');
  const eclipseSign = new THREE.Mesh(
    new THREE.PlaneGeometry(9.5, 2.6),
    new THREE.MeshStandardMaterial({
      map: eclipseSignTex,
      emissive: 0x226688,
      emissiveMap: eclipseSignTex,
      emissiveIntensity: 0.9,
      roughness: 0.25
    })
  );
  eclipseSign.position.set(-21.9, 6.4, 7.5);
  eclipseSign.rotation.y = Math.PI * 0.5;
  scene.add(eclipseSign);

  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x5c6f82, roughness: 0.5, metalness: 0.3 });
  addBox(-35, 0, 4, 6, 1.8, 1.0, shelfMat);
  addBox(-35, 0, 10, 6, 1.8, 1.0, shelfMat);
  const pharmLight = new THREE.PointLight(0x52ffc8, 3.8, 18);
  pharmLight.position.set(-32, 3.5, 7);
  scene.add(pharmLight);

  // =========================================================================
  // C. POLICE OUTPOST + WALKABLE STAIRCASE + SNIPER ROOFTOP
  // =========================================================================
  const polMat = new THREE.MeshStandardMaterial({ map: textures.concreteMap, color: 0x303b4d, roughness: 0.78 });
  addBox(22, 0, 12, 0.6, 4.6, 12, polMat);
  addBox(22, 0, -2, 0.6, 4.6, 8, polMat);
  addBox(44, 0, 6, 0.6, 4.6, 24, polMat);
  addBox(33, 0, 18, 22, 4.6, 0.6, polMat);
  addBox(33, 0, -6, 22, 4.6, 0.6, polMat);

  addBox(
    33,
    4.6,
    6,
    22.6,
    0.3,
    24.6,
    new THREE.MeshStandardMaterial({ map: textures.concreteMap, color: 0x485569, roughness: 0.85 })
  );
  floorSurfaces.push({ minX: 21.8, maxX: 44.2, minZ: -6.2, maxZ: 18.2, y: 4.9 });
  roofZones.push({ minX: 21.8, maxX: 44.2, minZ: -6.2, maxZ: 18.2, y: 4.6 });

  addBox(22, 4.9, 6, 0.4, 0.9, 24, polMat);
  addBox(33, 4.9, 18, 22, 0.9, 0.4, polMat);
  addBox(33, 4.9, -6, 22, 0.9, 0.4, polMat);
  addBox(44, 4.9, 10, 0.4, 0.9, 16, polMat);

  const stairSteps = 18;
  const stairMat = new THREE.MeshStandardMaterial({
    map: textures.steelGrateMap,
    metalness: 0.68,
    roughness: 0.36
  });
  for (let i = 0; i < stairSteps; i++) {
    const t = i / stairSteps;
    const sz = 12 - t * 13;
    const sy = t * 4.9;
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.28, 0.85), stairMat);
    step.position.set(46.2, sy + 0.14, sz);
    step.castShadow = castShadows;
    step.receiveShadow = true;
    scene.add(step);
    shootables.push(step);
  }
  const landing = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.3, 5.2), stairMat);
  landing.position.set(46.0, 4.75, -3.5);
  landing.receiveShadow = true;
  scene.add(landing);
  shootables.push(landing);
  floorSurfaces.push({ minX: 44.0, maxX: 48.2, minZ: -6.1, maxZ: -0.9, y: 4.9 });
  stairRamps.push({ minX: 44.2, maxX: 48.2, minZ: -1.0, maxZ: 12.6, y0: 0, y1: 4.9, axis: 'z', dir: -1 });

  const polLight = new THREE.PointLight(0x3898ff, 4.5, 22);
  polLight.position.set(33, 3.8, 6);
  scene.add(polLight);

  // =========================================================================
  // D. AEGIS UV SAFE SHELTER
  // =========================================================================
  const bunkerMat = new THREE.MeshStandardMaterial({ map: textures.concreteMap, color: 0x243440, roughness: 0.58, metalness: 0.28 });
  addBox(-36, 4.2, -37, 24.4, 0.4, 22.4, bunkerMat, { noCollide: true });
  roofZones.push({ minX: -48.2, maxX: -23.8, minZ: -48.2, maxZ: -25.8, y: 4.2 });
  addBox(-48, 0, -37, 0.6, 4.2, 22, bunkerMat);
  addBox(-36, 0, -48, 24, 4.2, 0.6, bunkerMat);
  addBox(-24, 0, -41, 0.6, 4.2, 14, bunkerMat);
  addBox(-24, 0, -29, 0.6, 4.2, 6, bunkerMat);
  addBox(-36, 0, -26, 24, 4.2, 0.6, bunkerMat);

  const uvLight = new THREE.PointLight(0x38f29a, 6.5, 24);
  uvLight.position.set(-36, 3.4, -37);
  scene.add(uvLight);

  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(-42, 0, -38);
  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 1.0, 0.95),
    new THREE.MeshStandardMaterial({ color: 0x1c2b36, metalness: 0.5, roughness: 0.4 })
  );
  desk.position.y = 0.5;
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.65, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x123e36, emissive: 0x38f29a, emissiveIntensity: 0.72 })
  );
  screen.position.set(0, 1.35, -0.2);
  screen.rotation.x = -0.15;
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 1.4, 8), frameMat);
  antenna.position.set(0.7, 1.65, -0.25);
  consoleGroup.add(desk, screen, antenna);
  scene.add(consoleGroup);
  colliders.push({ minX: -42.9, maxX: -41.1, minY: 0, maxY: 1.6, minZ: -38.5, maxZ: -37.5, tag: 'console' });

  // =========================================================================
  // E. VEHICLES, BURNING RUBBLE PILE, RUINED BUILDINGS & ECLIPSE SKY VORTEX
  // =========================================================================
  const buildVehicle = (x: number, z: number, rotY: number, color: number, role: 'ambulance' | 'police' | 'sedan') => {
    const vg = new THREE.Group();
    vg.position.set(x, 0, z);
    vg.rotation.y = rotY;
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.36, metalness: 0.55 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0c1420, roughness: 0.14, metalness: 0.85 });
    const bumperMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.75 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.78, 4.4), bodyMat);
    chassis.position.y = 0.68;
    chassis.castShadow = castShadows;
    chassis.receiveShadow = true;

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.86, role === 'ambulance' ? 1.12 : 0.72, role === 'ambulance' ? 3.2 : 2.2),
      role === 'ambulance' ? bodyMat : glassMat
    );
    cabin.position.set(0, role === 'ambulance' ? 1.55 : 1.4, role === 'ambulance' ? -0.35 : -0.15);
    cabin.castShadow = castShadows;

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.25, 0.22), bumperMat);
    frontBumper.position.set(0, 0.42, 2.22);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.25, 0.22), bumperMat);
    rearBumper.position.set(0, 0.42, -2.22);

    vg.add(chassis, cabin, frontBumper, rearBumper);

    if (role === 'police' || role === 'ambulance') {
      const barRed = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.14, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xff2e4c, emissive: 0xff2e4c, emissiveIntensity: 0.9 })
      );
      barRed.position.set(-0.3, role === 'ambulance' ? 2.18 : 1.82, 0.2);
      const barBlue = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.14, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x3898ff, emissive: 0x3898ff, emissiveIntensity: 0.9 })
      );
      barBlue.position.set(0.3, role === 'ambulance' ? 2.18 : 1.82, 0.2);
      vg.add(barRed, barBlue);
    }

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x8a95a5, metalness: 0.8, roughness: 0.28 });
    for (const sx of [-0.98, 0.98]) {
      for (const sz of [-1.4, 1.4]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 14), tireMat);
        tire.rotation.z = Math.PI * 0.5;
        tire.position.set(sx, 0.38, sz);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.3, 10), rimMat);
        rim.rotation.z = Math.PI * 0.5;
        rim.position.set(sx, 0.38, sz);
        vg.add(tire, rim);
      }
    }

    scene.add(vg);
    shootables.push(chassis, cabin);
    const radX = Math.abs(Math.cos(rotY)) * 1.1 + Math.abs(Math.sin(rotY)) * 2.2;
    const radZ = Math.abs(Math.sin(rotY)) * 1.1 + Math.abs(Math.cos(rotY)) * 2.2;
    colliders.push({
      minX: x - radX,
      maxX: x + radX,
      minY: 0,
      maxY: 1.8,
      minZ: z - radZ,
      maxZ: z + radZ,
      tag: 'vehicle'
    });
  };

  buildVehicle(-6.5, 13, 0.2, 0xd8e0ea, 'ambulance');
  buildVehicle(7.2, 6, -0.35, 0xc86e2d, 'sedan'); // Orange sedan matching Reference 1
  buildVehicle(-14, -6, 1.45, 0x263850, 'police');
  buildVehicle(12, -22, 0.4, 0x3b4552, 'sedan');
  buildVehicle(-10, -28, -0.5, 0x4a5562, 'sedan');

  // Burning Rubble Fire Pile (Reference Image 2)
  const fireGroup = new THREE.Group();
  fireGroup.position.set(-8.5, 0, -2.5);
  const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.92 });
  for (let i = 0; i < 7; i++) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.18, 0), rubbleMat);
    r.position.set((Math.random() - 0.5) * 1.6, 0.25, (Math.random() - 0.5) * 1.6);
    fireGroup.add(r);
  }
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff7b29, transparent: true, opacity: 0.85 });
  for (let f = 0; f < 4; f++) {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.25, 7), flameMat);
    fl.position.set((f - 1.5) * 0.22, 0.65, (f % 2 - 0.5) * 0.2);
    fireGroup.add(fl);
  }
  scene.add(fireGroup);
  const fireLight = new THREE.PointLight(0xff6b22, 7.2, 20);
  fireLight.position.set(-8.5, 1.5, -2.5);
  scene.add(fireLight);

  addBox(0, 0, -16, 6, 1.15, 0.8, concMat);
  addBox(-9, 0, -19, 4.5, 1.15, 0.8, concMat);
  addBox(9, 0, -19, 4.5, 1.15, 0.8, concMat);

  // Streetlights
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b323d, metalness: 0.72, roughness: 0.32 });
  for (const [lx, lz, col] of [
    [-9, 18, 0x99d6ff],
    [9, -2, 0xffc67a],
    [-12, -22, 0xff7a5c],
    [14, -36, 0x99d6ff]
  ] as [number, number, number][]) {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(lx, 0, lz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 8), poleMat);
    pole.position.y = 3.1;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.09, 0.09), poleMat);
    arm.position.set(0.5, 6.05, 0);
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.12, 0.28),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.0 })
    );
    housing.position.set(0.95, 5.95, 0);
    lampGroup.add(pole, arm, housing);
    scene.add(lampGroup);

    const bulb = new THREE.PointLight(col, 4.2, 24);
    bulb.position.set(lx + 0.95, 5.7, lz);
    scene.add(bulb);
  }

  // Ruined Skyline Buildings with Glowing Warm Windows + Central Eclipse Tower (Ref Images 1 & 2)
  const skyMat = new THREE.MeshStandardMaterial({ color: 0x101826, roughness: 0.92 });
  const glowingWinAmber = new THREE.MeshBasicMaterial({ color: 0xff8c3b });
  const glowingWinBlue = new THREE.MeshBasicMaterial({ color: 0x42c2ff });

  for (const [bx, bz, bw, bh, bd] of [
    [-82, 30, 18, 38, 18],
    [82, 25, 20, 44, 20],
    [-82, -32, 22, 50, 22],
    [82, -38, 20, 40, 22],
    [-42, -84, 24, 42, 20],
    [42, -84, 24, 46, 20]
  ]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), skyMat);
    b.position.set(bx, bh * 0.5, bz);
    scene.add(b);
    // Warm lit window accents on ruined towers
    for (let wy = 8; wy < bh - 6; wy += 9) {
      const wPane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.2), glowingWinAmber);
      wPane.position.set(bx > 0 ? bx - bw * 0.5 - 0.1 : bx + bw * 0.5 + 0.1, wy, bz);
      wPane.rotation.y = bx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      scene.add(wPane);
    }
  }

  // Central Ruined Eclipse Tower Spire (North Skyline, z = -82)
  const spire = new THREE.Mesh(new THREE.BoxGeometry(22, 66, 18), skyMat);
  spire.position.set(0, 33, -86);
  const spireTop = new THREE.Mesh(new THREE.ConeGeometry(12, 24, 4), skyMat);
  spireTop.position.set(0, 76, -86);
  spireTop.rotation.y = Math.PI * 0.25;
  const spireCore = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 16), glowingWinBlue);
  spireCore.position.set(0, 38, -76.8);
  const plazaBillboard = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), glowingWinBlue);
  plazaBillboard.position.set(0, 18, -76.8);
  scene.add(spire, spireTop, spireCore, plazaBillboard);

  // Swirling Purple Eclipse Sky Vortex overhead above the Central Tower (Ref Image 1)
  const vortexGroup = new THREE.Group();
  vortexGroup.position.set(0, 92, -88);
  vortexGroup.rotation.x = Math.PI * 0.34;
  const vortexTex = createVortexTexture();
  const vortexDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(92, 92),
    new THREE.MeshBasicMaterial({ map: vortexTex, transparent: true, side: THREE.DoubleSide, depthWrite: false })
  );
  const vortexRing = new THREE.Mesh(
    new THREE.TorusGeometry(24, 1.3, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0xb25cff, transparent: true, opacity: 0.55 })
  );
  vortexGroup.add(vortexDisc, vortexRing);
  scene.add(vortexGroup);

  // Patrol Helicopter silhouette circling skyline
  const helicopter = new THREE.Group();
  helicopter.position.set(28, 38, -58);
  const heliMat = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.45, metalness: 0.5 });
  const heliBody = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 3.2, 6, 12), heliMat);
  heliBody.rotation.z = Math.PI * 0.5;
  const heliTail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 4.5, 8), heliMat);
  heliTail.rotation.z = Math.PI * 0.5;
  heliTail.position.set(3.4, 0.35, 0);
  const helicopterRotor = new THREE.Group();
  helicopterRotor.position.set(0, 1.3, 0);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.08, 0.32), heliMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 8.5), heliMat);
  helicopterRotor.add(blade1, blade2);
  helicopter.add(heliBody, heliTail, helicopterRotor);
  scene.add(helicopter);

  // Periodic Lightning Flash Directional Light
  const lightningLight = new THREE.DirectionalLight(0xaee6ff, 0);
  lightningLight.position.set(-25, 85, -45);
  scene.add(lightningLight);

  return {
    colliders,
    roofZones,
    floorSurfaces,
    stairRamps,
    shootables,
    doors,
    hospRedLight,
    hospFlickerLight,
    classroomFlashLight,
    fireLight,
    vortexGroup,
    helicopter,
    helicopterRotor,
    lightningLight
  };
}
