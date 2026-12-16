import * as THREE from 'three';

export type FacialExpression = 'neutral' | 'aim' | 'hurt' | 'fierce' | 'relieved';

export interface RigBuildOptions {
  scale?: number;
  skinColor?: number;
  hairColor?: number;
  eyeColor?: number;
  shirtColor?: number;
  jacketColor?: number;
  pantsColor?: number;
  bootColor?: number;
  hairStyle?: 'ren' | 'survivor' | 'doctor' | 'nurse' | 'elderly' | 'child';
  roleArchetype?: 'doctor' | 'nurse' | 'elderly' | 'child' | 'civilian';
  isRen?: boolean;
  isInfected?: boolean;
  enemyVariant?: 'shambler' | 'sprinter' | 'spitter' | 'boss';
  isMedic?: boolean;
  bald?: boolean;
  combatOutfit?: boolean;
  contactShadowMap?: THREE.Texture;
  renJacketMap?: THREE.Texture;
  renJacketBump?: THREE.Texture;
  renPantsCargoMap?: THREE.Texture;
  renLeatherBump?: THREE.Texture;
  renBootLaceMap?: THREE.Texture;
  renBootLaceBump?: THREE.Texture;
}

export interface HumanoidRig {
  root: THREE.Group;
  skeleton?: THREE.Skeleton;
  bones?: THREE.Bone[];
  weaponSocket: THREE.Object3D;
  headBone?: THREE.Bone;
  chestBone?: THREE.Bone;
  spineBone?: THREE.Bone;
  hipsBone?: THREE.Bone;
  rightUpperArmBone?: THREE.Bone;
  rightLowerArmBone?: THREE.Bone;
  rightHandBone?: THREE.Bone;
  leftUpperArmBone?: THREE.Bone;
  leftLowerArmBone?: THREE.Bone;
  leftHandBone?: THREE.Bone;
  setCombatArmor: (active: boolean) => void;
  setExpression: (expr: FacialExpression) => void;
  setEyeGlow: (intensity: number) => void;
  setEyesClosed: (amount: number) => void; // 0 = open, 1 = closed
  setScanGlow?: (intensity: number) => void;
}

function createLatheLimb(radiiPoints: [number, number][], length: number, radialSegs = 18): THREE.LatheGeometry {
  const pts = radiiPoints.map(([t, r]) => new THREE.Vector2(Math.max(0.001, r), -t * length));
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.computeVertexNormals();
  return geo;
}

function skinSingleChain(
  geo: THREE.BufferGeometry,
  boneA: number,
  boneB: number,
  length: number,
  blendStart = 0.70
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const count = pos.count;
  const idx = new Uint16Array(count * 4);
  const wts = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(-y / length, 0, 1);
    let wB = 0;
    if (t > blendStart) {
      wB = (t - blendStart) / (1 - blendStart);
      wB = wB * wB * (3 - 2 * wB);
    }
    const wA = 1 - wB;
    idx[i * 4] = boneA;
    idx[i * 4 + 1] = boneB;
    wts[i * 4] = wA;
    wts[i * 4 + 1] = wB;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
  return geo;
}

function createAnatomicalTorsoGeo(isInfected: boolean, frontCenterUv = false): THREE.BufferGeometry {
  const rings = 24;
  const radial = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const skinIdx: number[] = [];
  const skinWts: number[] = [];

  const profile = (t: number) => {
    const y = -0.06 + t * 0.66;
    let rx: number;
    let rz: number;
    if (t < 0.24) {
      const k = t / 0.24;
      rx = THREE.MathUtils.lerp(0.152, isInfected ? 0.122 : 0.128, k);
      rz = THREE.MathUtils.lerp(0.110, 0.092, k);
    } else if (t < 0.76) {
      const k = (t - 0.24) / 0.52;
      rx = THREE.MathUtils.lerp(isInfected ? 0.122 : 0.128, isInfected ? 0.205 : 0.198, Math.sin(k * Math.PI * 0.5));
      rz = THREE.MathUtils.lerp(0.092, isInfected ? 0.132 : 0.126, Math.sin(k * Math.PI * 0.5));
    } else if (t < 0.84) {
      const k = (t - 0.76) / 0.08;
      rx = THREE.MathUtils.lerp(isInfected ? 0.205 : 0.198, isInfected ? 0.192 : 0.186, k);
      rz = THREE.MathUtils.lerp(isInfected ? 0.132 : 0.126, 0.114, k);
    } else if (t < 0.92) {
      const k = (t - 0.84) / 0.08;
      rx = THREE.MathUtils.lerp(isInfected ? 0.192 : 0.186, 0.056, k);
      rz = THREE.MathUtils.lerp(0.114, 0.052, k);
    } else {
      const k = (t - 0.92) / 0.08;
      rx = THREE.MathUtils.lerp(0.056, 0.049, k);
      rz = THREE.MathUtils.lerp(0.052, 0.047, k);
    }
    let b0 = 0, b1 = 1, w0 = 1, w1 = 0;
    if (t < 0.28) {
      b0 = 0; b1 = 1; w1 = t / 0.28; w0 = 1 - w1;
    } else if (t < 0.62) {
      b0 = 1; b1 = 2; w1 = (t - 0.28) / 0.34; w0 = 1 - w1;
    } else if (t < 0.89) {
      b0 = 2; b1 = 3; w1 = Math.max(0, (t - 0.76) / 0.13); w0 = 1 - w1;
    } else {
      b0 = 3; b1 = 3; w0 = 1; w1 = 0;
    }
    return { y, rx, rz, b0, b1, w0, w1 };
  };

  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const p = profile(t);
    for (let s = 0; s <= radial; s++) {
      const u = s / radial;
      const ang = frontCenterUv ? (u - 0.5) * Math.PI * 2 : u * Math.PI * 2;
      const x = Math.sin(ang) * p.rx;
      let z = Math.cos(ang) * p.rz;
      if (t > 0.45 && t < 0.74 && Math.cos(ang) > 0) {
        z += 0.015 * Math.cos(ang);
      }
      positions.push(x, p.y, z);
      uvs.push(u, t);
      skinIdx.push(p.b0, p.b1, 0, 0);
      skinWts.push(p.w0, p.w1, 0, 0);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < radial; s++) {
      const a = r * (radial + 1) + s;
      const b = a + radial + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIdx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWts, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createRoundedBevelShell(width: number, height: number, depth: number, radius = 0.008): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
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
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: Math.min(0.003, depth * 0.35),
    bevelThickness: Math.min(0.003, depth * 0.35)
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function createSilverFrameBuckle(width: number, height: number, depth: number, mat: THREE.Material): THREE.Group {
  const grp = new THREE.Group();
  const barT = Math.max(0.0045, Math.min(width, height) * 0.20);
  const top = new THREE.Mesh(createRoundedBevelShell(width, barT, depth, 0.002), mat);
  top.position.y = (height - barT) * 0.5;
  const bot = new THREE.Mesh(createRoundedBevelShell(width, barT, depth, 0.002), mat);
  bot.position.y = -(height - barT) * 0.5;
  const left = new THREE.Mesh(createRoundedBevelShell(barT, height, depth, 0.002), mat);
  left.position.x = -(width - barT) * 0.5;
  const right = new THREE.Mesh(createRoundedBevelShell(barT, height, depth, 0.002), mat);
  right.position.x = (width - barT) * 0.5;
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(barT * 0.35, barT * 0.35, height * 0.72, 6), mat);
  pin.position.z = depth * 0.25;
  grp.add(top, bot, left, right, pin);
  return grp;
}

function createTaperedCurveRibbon(
  pts: [number, number, number][],
  r0: number,
  r1: number,
  scaleX = 1.0,
  scaleZ = 0.35
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  const segs = 14;
  const radSegs = 8;
  const tube = new THREE.TubeGeometry(curve, segs, 1, radSegs, false);
  const pos = tube.attributes.position;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const rad = THREE.MathUtils.lerp(r0, r1, t);
    const c = curve.getPointAt(t);
    for (let j = 0; j <= radSegs; j++) {
      const vi = i * (radSegs + 1) + j;
      const vx = pos.getX(vi) - c.x;
      const vy = pos.getY(vi) - c.y;
      const vz = pos.getZ(vi) - c.z;
      pos.setXYZ(vi, c.x + vx * rad * scaleX, c.y + vy * rad, c.z + vz * rad * scaleZ);
    }
  }
  tube.computeVertexNormals();
  return tube;
}

function createSculptedAnimeHead(cfg: Required<RigBuildOptions>) {
  const headGroup = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skinColor, roughness: 0.60, metalness: 0.02 });

  const headGeo = new THREE.SphereGeometry(0.118, 30, 26);
  const hp = headGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i);
    let y = hp.getY(i);
    let z = hp.getZ(i);
    y *= 1.14;
    if (y < 0) {
      const k = Math.min(1, -y / 0.13);
      x *= 1 - 0.39 * k;
      if (z > 0) z *= 1 - 0.10 * k;
      else z *= 1 - 0.44 * k;
      if (y < -0.08 && z > 0.02) z += 0.015 * k;
    }
    if (z > 0.08 && Math.abs(x) < 0.015 && y > -0.04 && y < 0.022) {
      z += 0.019 * (1 - Math.abs(x) / 0.015) * (1 - Math.abs(y + 0.008) / 0.036);
    }
    hp.setXYZ(i, x, y + 0.095, z);
  }
  headGeo.computeVertexNormals();
  const skull = new THREE.Mesh(headGeo, skinMat);
  skull.castShadow = true;
  headGroup.add(skull);

  const earGeo = new THREE.SphereGeometry(0.022, 10, 10);
  earGeo.scale(0.45, 1.1, 0.75);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.112, 0.088, -0.005);
    ear.rotation.y = side * 0.25;
    headGroup.add(ear);
  }

  const scleraMat = new THREE.MeshStandardMaterial({
    color: cfg.isInfected ? 0x261d22 : 0xfafcff,
    roughness: 0.24
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: cfg.eyeColor,
    emissive: cfg.isRen || cfg.isInfected ? cfg.eyeColor : 0x000000,
    emissiveIntensity: cfg.isInfected ? 1.45 : cfg.isRen ? 0.45 : 0.0,
    roughness: 0.16
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x090b10 });
  const lashMat = new THREE.MeshStandardMaterial({ color: cfg.hairColor, roughness: 0.55 });

  const brows: { mesh: THREE.Mesh; side: number }[] = [];
  const eyelids: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    const eyeWrap = new THREE.Group();
    eyeWrap.position.set(side * 0.042, 0.095, 0.097);
    eyeWrap.rotation.y = side * 0.22;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.0185, 14, 12), scleraMat);
    sclera.scale.set(1.16, 0.88, 0.45);
    eyeWrap.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0128, 14, 12), irisMat);
    iris.scale.set(0.92, 1.06, 0.48);
    iris.position.set(0, 0, 0.004);
    eyeWrap.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0058, 10, 10), pupilMat);
    pupil.scale.set(1, 1, 0.5);
    pupil.position.set(0, -0.001, 0.0076);
    eyeWrap.add(pupil);

    if (!cfg.isInfected) {
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      glint.position.set(0.0045, 0.0048, 0.0092);
      eyeWrap.add(glint);
    }

    const lash = new THREE.Mesh(new THREE.TorusGeometry(0.0185, 0.0032, 6, 12, Math.PI * 0.85), lashMat);
    lash.rotation.z = Math.PI * 0.08;
    lash.position.set(0, 0.003, 0.005);
    eyeWrap.add(lash);

    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), skinMat);
    lid.scale.set(1.18, 0.9, 0.5);
    lid.position.set(0, 0.002, 0.003);
    lid.rotation.x = -0.78;
    eyeWrap.add(lid);
    eyelids.push(lid);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0026, 0.023, 4, 8), lashMat);
    brow.rotation.z = Math.PI * 0.5 + (cfg.isInfected ? side * 0.26 : side * -0.08);
    brow.position.set(0, 0.024, 0.006);
    eyeWrap.add(brow);
    brows.push({ mesh: brow, side });

    headGroup.add(eyeWrap);
  }

  const mouth = new THREE.Mesh(
    new THREE.TorusGeometry(0.012, 0.0022, 6, 10, Math.PI * 0.7),
    new THREE.MeshStandardMaterial({ color: cfg.isInfected ? 0x45121a : 0xa35a58, roughness: 0.6 })
  );
  mouth.position.set(0, 0.032, 0.098);
  mouth.rotation.z = Math.PI * 1.15;
  headGroup.add(mouth);

  if (!cfg.bald) {
    const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hairColor, roughness: 0.34, metalness: 0.16 });
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.125, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.64), hairMat);
    crown.position.set(0, 0.102, -0.008);
    crown.rotation.x = -0.18;
    crown.castShadow = true;
    headGroup.add(crown);

    const addHairLock = (pts: [number, number, number][], r0: number, r1: number) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
      const segs = 12;
      const radSegs = 7;
      const tube = new THREE.TubeGeometry(curve, segs, 1, radSegs, false);
      const pos = tube.attributes.position;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const rad = THREE.MathUtils.lerp(r0, r1, t);
        const c = curve.getPointAt(t);
        for (let j = 0; j <= radSegs; j++) {
          const vi = i * (radSegs + 1) + j;
          const vx = pos.getX(vi) - c.x;
          const vy = pos.getY(vi) - c.y;
          const vz = pos.getZ(vi) - c.z;
          pos.setXYZ(vi, c.x + vx * rad, c.y + vy * rad, c.z + vz * rad);
        }
      }
      tube.computeVertexNormals();
      const m = new THREE.Mesh(tube, hairMat);
      m.castShadow = true;
      headGroup.add(m);
    };

    if (cfg.hairStyle === 'ren') {
      // Messy layered black anime hair matching the 3-view turnaround (tousled crown + parted spiky bangs + spiky nape)
      crown.scale.set(1.03, 0.98, 1.04);

      // Tousled spiky front bangs falling over forehead toward sharp blue eyes
      addHairLock([[-0.018, 0.215, 0.055], [-0.008, 0.172, 0.106], [0.004, 0.118, 0.116]], 0.021, 0.003);
      addHairLock([[-0.044, 0.212, 0.048], [-0.036, 0.165, 0.104], [-0.022, 0.114, 0.114]], 0.022, 0.003);
      addHairLock([[0.024, 0.214, 0.052], [0.036, 0.166, 0.104], [0.026, 0.116, 0.115]], 0.021, 0.003);
      addHairLock([[-0.068, 0.202, 0.036], [-0.072, 0.152, 0.092], [-0.062, 0.106, 0.102]], 0.022, 0.004);
      addHairLock([[0.062, 0.204, 0.038], [0.074, 0.152, 0.092], [0.064, 0.108, 0.100]], 0.021, 0.004);

      // Side temple tufts framing ears & jawline
      addHairLock([[-0.088, 0.186, 0.014], [-0.104, 0.132, 0.048], [-0.098, 0.076, 0.064]], 0.022, 0.004);
      addHairLock([[0.088, 0.186, 0.014], [0.104, 0.132, 0.048], [0.098, 0.076, 0.064]], 0.022, 0.004);

      // Messy crown spikes & upper layered volume (visible in side & back profiles)
      addHairLock([[-0.028, 0.218, 0.010], [-0.045, 0.244, -0.005], [-0.078, 0.228, -0.022]], 0.024, 0.006);
      addHairLock([[0.015, 0.220, 0.015], [0.036, 0.246, -0.008], [0.074, 0.226, -0.026]], 0.024, 0.006);
      addHairLock([[0.0, 0.224, -0.010], [0.006, 0.248, -0.052], [0.012, 0.216, -0.098]], 0.026, 0.006);
      addHairLock([[-0.048, 0.212, -0.025], [-0.068, 0.224, -0.074], [-0.085, 0.186, -0.105]], 0.024, 0.005);
      addHairLock([[0.048, 0.212, -0.025], [0.068, 0.224, -0.074], [0.085, 0.186, -0.105]], 0.024, 0.005);

      // Layered spiky back & nape hair sitting cleanly above the hoodie cowl
      for (let a = -2; a <= 2; a++) {
        const x = a * 0.034;
        addHairLock([[x, 0.194, -0.054], [x * 1.12, 0.118, -0.126], [x * 0.94, 0.042, -0.108]], 0.027, 0.004);
      }
      addHairLock([[-0.056, 0.145, -0.086], [-0.084, 0.092, -0.112], [-0.078, 0.036, -0.098]], 0.022, 0.004);
      addHairLock([[0.056, 0.145, -0.086], [0.084, 0.092, -0.112], [0.078, 0.036, -0.098]], 0.022, 0.004);
    } else if (cfg.hairStyle === 'nurse') {
      // Soft parted front bangs + tied-back chignon bun + crisp pleated white nurse cap
      addHairLock([[-0.022, 0.212, 0.050], [-0.046, 0.158, 0.098], [-0.068, 0.102, 0.094]], 0.021, 0.004);
      addHairLock([[0.022, 0.212, 0.050], [0.046, 0.158, 0.098], [0.068, 0.102, 0.094]], 0.021, 0.004);
      addHairLock([[-0.078, 0.180, 0.015], [-0.102, 0.122, 0.035], [-0.096, 0.072, 0.048]], 0.020, 0.005);
      addHairLock([[0.078, 0.180, 0.015], [0.102, 0.122, 0.035], [0.096, 0.072, 0.048]], 0.020, 0.005);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), hairMat);
      bun.position.set(0, 0.115, -0.132);
      bun.castShadow = true;
      headGroup.add(bun);

      const capMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.45 });
      const capBand = new THREE.Mesh(createRoundedBevelShell(0.145, 0.052, 0.022, 0.006), capMat);
      capBand.position.set(0, 0.228, -0.012);
      capBand.rotation.x = -0.18;
      const crossMat = new THREE.MeshStandardMaterial({ color: 0xe63956, roughness: 0.35 });
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.010, 0.006), crossMat);
      crossH.position.set(0, 0.230, 0.001);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.032, 0.006), crossMat);
      crossV.position.set(0, 0.230, 0.001);
      headGroup.add(capBand, crossH, crossV);
    } else if (cfg.hairStyle === 'doctor') {
      // Clean parted clinical hairstyle + thin wire-frame glasses
      addHairLock([[-0.035, 0.214, 0.048], [-0.055, 0.165, 0.102], [-0.082, 0.118, 0.084]], 0.022, 0.004);
      addHairLock([[0.015, 0.214, 0.052], [0.048, 0.172, 0.104], [0.078, 0.125, 0.088]], 0.020, 0.004);
      for (let a = -2; a <= 2; a++) {
        const x = a * 0.036;
        addHairLock([[x, 0.190, -0.052], [x * 1.04, 0.105, -0.122], [x * 0.92, 0.042, -0.106]], 0.025, 0.005);
      }
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a3342, metalness: 0.78, roughness: 0.25 });
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0022, 6, 14), frameMat);
        rim.position.set(side * 0.042, 0.095, 0.116);
        rim.rotation.y = side * 0.18;
        headGroup.add(rim);
      }
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.022, 6), frameMat);
      bridge.rotation.z = Math.PI * 0.5;
      bridge.position.set(0, 0.097, 0.122);
      headGroup.add(bridge);
    } else if (cfg.hairStyle === 'elderly') {
      // Receding silver-white swept back hair + warm reading glasses
      crown.scale.set(0.98, 0.92, 0.98);
      crown.position.set(0, 0.106, -0.020);
      addHairLock([[-0.085, 0.172, 0.022], [-0.106, 0.122, -0.008], [-0.096, 0.068, -0.055]], 0.020, 0.005);
      addHairLock([[0.085, 0.172, 0.022], [0.106, 0.122, -0.008], [0.096, 0.068, -0.055]], 0.020, 0.005);
      for (let a = -2; a <= 2; a++) {
        const x = a * 0.036;
        addHairLock([[x, 0.184, -0.054], [x * 1.02, 0.102, -0.118], [x * 0.88, 0.044, -0.102]], 0.022, 0.005);
      }
      const glassMat = new THREE.MeshStandardMaterial({ color: 0xb8965c, metalness: 0.82, roughness: 0.25 });
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0022, 6, 14), glassMat);
        rim.position.set(side * 0.042, 0.092, 0.116);
        rim.rotation.y = side * 0.18;
        headGroup.add(rim);
      }
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.022, 6), glassMat);
      bridge.rotation.z = Math.PI * 0.5;
      bridge.position.set(0, 0.094, 0.122);
      headGroup.add(bridge);
    } else if (cfg.hairStyle === 'child') {
      // Soft layered shoulder-bob hairstyle with twin side hair clips
      addHairLock([[-0.028, 0.214, 0.052], [-0.022, 0.168, 0.108], [-0.012, 0.124, 0.116]], 0.020, 0.004);
      addHairLock([[0.024, 0.214, 0.052], [0.028, 0.168, 0.108], [0.018, 0.124, 0.116]], 0.020, 0.004);
      for (const side of [-1, 1]) {
        addHairLock([[side * 0.075, 0.195, 0.025], [side * 0.115, 0.105, 0.025], [side * 0.102, 0.015, 0.015]], 0.026, 0.008);
        const clip = new THREE.Mesh(
          createRoundedBevelShell(0.022, 0.009, 0.008, 0.002),
          new THREE.MeshStandardMaterial({ color: 0xff8fab, roughness: 0.3 })
        );
        clip.position.set(side * 0.088, 0.158, 0.068);
        clip.rotation.y = side * 0.65;
        headGroup.add(clip);
      }
      for (let a = -2; a <= 2; a++) {
        const x = a * 0.036;
        addHairLock([[x, 0.192, -0.050], [x * 1.12, 0.095, -0.124], [x * 1.04, 0.008, -0.110]], 0.028, 0.008);
      }
    } else {
      for (let a = -2; a <= 2; a++) {
        const x = a * 0.04;
        addHairLock([[x, 0.20, 0.03], [x * 1.05, 0.14, 0.105], [x * 0.9, 0.08, 0.108]], 0.024, 0.005);
        addHairLock([[x, 0.19, -0.05], [x * 1.1, 0.08, -0.125], [x * 1.1, -0.04, -0.11]], 0.03, 0.006);
      }
    }
  } else if (cfg.isInfected && cfg.enemyVariant !== 'boss') {
    // Tattered uneven damp hair strands on infected humanoids (avoid smooth plastic bald spheres)
    const infHairMat = new THREE.MeshStandardMaterial({ color: cfg.hairColor, roughness: 0.78 });
    for (const [hx, hy, hz, ex, ey, ez] of [
      [-0.05, 0.20, 0.01, -0.09, 0.12, 0.06],
      [0.04, 0.21, -0.02, 0.08, 0.11, 0.05],
      [0.0, 0.19, -0.07, 0.02, 0.06, -0.12],
      [-0.06, 0.17, -0.06, -0.09, 0.05, -0.10]
    ] as [number, number, number, number, number, number][]) {
      const strand = new THREE.Mesh(
        createTaperedCurveRibbon([[hx, hy, hz], [(hx + ex) * 0.5, (hy + ey) * 0.5 + 0.01, (hz + ez) * 0.5], [ex, ey, ez]], 0.018, 0.004, 1.0, 0.55),
        infHairMat
      );
      headGroup.add(strand);
    }
  }

  const setExpression = (expr: FacialExpression) => {
    if (cfg.isInfected) return;
    for (const { mesh, side } of brows) {
      if (expr === 'aim' || expr === 'fierce') {
        mesh.rotation.z = Math.PI * 0.5 + side * 0.24;
        mesh.position.y = 0.021;
      } else if (expr === 'hurt') {
        mesh.rotation.z = Math.PI * 0.5 - side * 0.25;
        mesh.position.y = 0.025;
      } else {
        mesh.rotation.z = Math.PI * 0.5 - side * 0.08;
        mesh.position.y = 0.024;
      }
    }
    for (const lid of eyelids) {
      if (expr === 'aim') lid.rotation.x = -0.35;
      else if (expr === 'hurt') lid.rotation.x = -0.12;
      else lid.rotation.x = -0.78;
    }
    if (expr === 'relieved') {
      mouth.rotation.z = Math.PI * 1.15;
      mouth.scale.set(1.15, 1.15, 1);
    } else if (expr === 'hurt') {
      mouth.rotation.z = Math.PI * 0.15;
      mouth.scale.set(1.1, 1.3, 1);
    } else {
      mouth.rotation.z = Math.PI * 1.15;
      mouth.scale.set(1, 0.8, 1);
    }
  };

  const setEyeGlow = (intensity: number) => {
    irisMat.emissiveIntensity = intensity;
  };

  const setEyesClosed = (amount: number) => {
    const k = THREE.MathUtils.clamp(amount, 0, 1);
    for (const lid of eyelids) {
      lid.rotation.x = THREE.MathUtils.lerp(-0.78, 0.25, k);
    }
  };

  return { headGroup, setExpression, setEyeGlow, setEyesClosed };
}

function createArticulatedHand(
  handBone: THREE.Bone,
  skinMat: THREE.Material,
  isLeft: boolean,
  clawed: boolean,
  gloveMat?: THREE.Material
): void {
  const side = isLeft ? 1 : -1;
  const palmGeo = new THREE.SphereGeometry(0.034, 12, 10);
  palmGeo.scale(0.84, 1.18, 0.52);
  const palm = new THREE.Mesh(palmGeo, gloveMat || skinMat);
  palm.position.set(0, -0.034, 0.006);
  handBone.add(palm);

  if (gloveMat) {
    const wristStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.030, 0.024, 12), gloveMat);
    wristStrap.position.set(0, -0.008, 0.002);
    handBone.add(wristStrap);
  }

  const proxGeo = new THREE.CapsuleGeometry(clawed ? 0.0058 : 0.0066, clawed ? 0.024 : 0.020, 4, 8);
  const distGeo = new THREE.CapsuleGeometry(clawed ? 0.0050 : 0.0058, clawed ? 0.022 : 0.017, 4, 8);

  for (let f = 0; f < 4; f++) {
    const zOff = (1.5 - f) * 0.0125;
    const fingerGroup = new THREE.Group();
    // Knuckle origin at bottom edge of palm
    fingerGroup.position.set(0, -0.068, zOff + 0.007);
    // Curl proximal phalanx inward toward grip center (+side * X or +Z wrap)
    fingerGroup.rotation.z = side * (clawed ? 0.34 : 0.68);
    if (!isLeft && !clawed && f === 0) {
      // Index finger slightly extended forward for trigger discipline
      fingerGroup.rotation.z = side * 0.44;
    }

    const prox = new THREE.Mesh(proxGeo, skinMat);
    prox.position.set(0, -0.013, 0);
    fingerGroup.add(prox);

    const dist = new THREE.Mesh(distGeo, skinMat);
    dist.position.set(-side * 0.008, -0.031, 0);
    dist.rotation.z = side * (clawed ? 0.42 : 0.85);
    fingerGroup.add(dist);

    handBone.add(fingerGroup);
  }

  // Opposable thumb wrapping across front/top of grip
  const thumbGroup = new THREE.Group();
  thumbGroup.position.set(-side * 0.012, -0.032, 0.024);
  thumbGroup.rotation.x = 0.42;
  thumbGroup.rotation.z = side * (clawed ? 0.15 : 0.48);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0072, 0.026, 4, 8), skinMat);
  thumb.position.set(0, -0.016, 0);
  thumbGroup.add(thumb);
  handBone.add(thumbGroup);
}

export function buildAnimeRig(options: RigBuildOptions = {}): HumanoidRig {
  const isRen = !!options.isRen;
  const cfg: Required<RigBuildOptions> = {
    scale: options.scale ?? 1.0,
    skinColor: options.skinColor ?? (isRen ? 0xf0cbb8 : 0xf3cbb8),
    hairColor: options.hairColor ?? (isRen ? 0x111319 : 0x12151d),
    eyeColor: options.eyeColor ?? (isRen ? 0x42a8ff : 0x38e8ff),
    shirtColor: options.shirtColor ?? (isRen ? 0x14171f : 0x10141c),
    jacketColor: options.jacketColor ?? (isRen ? 0xf2f5fa : 0x161c28),
    pantsColor: options.pantsColor ?? (isRen ? 0xf2f5fa : 0x1a1f2b),
    bootColor: options.bootColor ?? (isRen ? 0xf2f5fa : 0x11141a),
    hairStyle: options.hairStyle ?? 'ren',
    roleArchetype: options.roleArchetype ?? 'civilian',
    isRen,
    isInfected: !!options.isInfected,
    enemyVariant: options.enemyVariant ?? 'shambler',
    isMedic: !!options.isMedic,
    bald: !!options.bald,
    combatOutfit: !!options.combatOutfit,
    contactShadowMap: options.contactShadowMap ?? (null as unknown as THREE.Texture),
    renJacketMap: options.renJacketMap ?? (null as unknown as THREE.Texture),
    renJacketBump: options.renJacketBump ?? (null as unknown as THREE.Texture),
    renPantsCargoMap: options.renPantsCargoMap ?? (null as unknown as THREE.Texture),
    renLeatherBump: options.renLeatherBump ?? (null as unknown as THREE.Texture),
    renBootLaceMap: options.renBootLaceMap ?? (null as unknown as THREE.Texture),
    renBootLaceBump: options.renBootLaceBump ?? (null as unknown as THREE.Texture)
  };

  const root = new THREE.Group();
  const effectiveScale = cfg.roleArchetype === 'child' ? cfg.scale * 0.72 : cfg.scale;

  if (cfg.contactShadowMap) {
    const shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.98),
      new THREE.MeshBasicMaterial({
        map: cfg.contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.72
      })
    );
    shadowMesh.rotation.x = -Math.PI * 0.5;
    shadowMesh.position.y = 0.018;
    root.add(shadowMesh);
  }

  const Hips = new THREE.Bone(); Hips.name = 'Hips'; Hips.position.set(0, 0.94, 0);
  const Spine = new THREE.Bone(); Spine.name = 'Spine'; Spine.position.set(0, 0.14, 0);
  const Chest = new THREE.Bone(); Chest.name = 'Chest'; Chest.position.set(0, 0.20, 0);
  const Neck = new THREE.Bone(); Neck.name = 'Neck'; Neck.position.set(0, 0.24, 0);
  const Head = new THREE.Bone(); Head.name = 'Head'; Head.position.set(0, 0.09, 0);

  const LeftShoulder = new THREE.Bone(); LeftShoulder.name = 'LeftShoulder'; LeftShoulder.position.set(0.08, 0.155, 0);
  const LeftUpperArm = new THREE.Bone(); LeftUpperArm.name = 'LeftUpperArm'; LeftUpperArm.position.set(0.105, -0.01, 0);
  const LeftLowerArm = new THREE.Bone(); LeftLowerArm.name = 'LeftLowerArm'; LeftLowerArm.position.set(0, -0.27, 0);
  const LeftHand = new THREE.Bone(); LeftHand.name = 'LeftHand'; LeftHand.position.set(0, -0.25, 0);

  const RightShoulder = new THREE.Bone(); RightShoulder.name = 'RightShoulder'; RightShoulder.position.set(-0.08, 0.155, 0);
  const RightUpperArm = new THREE.Bone(); RightUpperArm.name = 'RightUpperArm'; RightUpperArm.position.set(-0.105, -0.01, 0);
  const RightLowerArm = new THREE.Bone(); RightLowerArm.name = 'RightLowerArm'; RightLowerArm.position.set(0, -0.27, 0);
  const RightHand = new THREE.Bone(); RightHand.name = 'RightHand'; RightHand.position.set(0, -0.25, 0);

  const LeftUpperLeg = new THREE.Bone(); LeftUpperLeg.name = 'LeftUpperLeg'; LeftUpperLeg.position.set(0.095, -0.03, 0);
  const LeftLowerLeg = new THREE.Bone(); LeftLowerLeg.name = 'LeftLowerLeg'; LeftLowerLeg.position.set(0, -0.44, 0);
  const LeftFoot = new THREE.Bone(); LeftFoot.name = 'LeftFoot'; LeftFoot.position.set(0, -0.43, 0);

  const RightUpperLeg = new THREE.Bone(); RightUpperLeg.name = 'RightUpperLeg'; RightUpperLeg.position.set(-0.095, -0.03, 0);
  const RightLowerLeg = new THREE.Bone(); RightLowerLeg.name = 'RightLowerLeg'; RightLowerLeg.position.set(0, -0.44, 0);
  const RightFoot = new THREE.Bone(); RightFoot.name = 'RightFoot'; RightFoot.position.set(0, -0.43, 0);

  Hips.add(Spine, LeftUpperLeg, RightUpperLeg);
  Spine.add(Chest);
  Chest.add(Neck, LeftShoulder, RightShoulder);
  Neck.add(Head);
  LeftShoulder.add(LeftUpperArm); LeftUpperArm.add(LeftLowerArm); LeftLowerArm.add(LeftHand);
  RightShoulder.add(RightUpperArm); RightUpperArm.add(RightLowerArm); RightLowerArm.add(RightHand);
  LeftUpperLeg.add(LeftLowerLeg); LeftLowerLeg.add(LeftFoot);
  RightUpperLeg.add(RightLowerLeg); RightLowerLeg.add(RightFoot);

  root.add(Hips);

  const bones = [
    Hips, Spine, Chest, Neck, Head,
    LeftUpperArm, LeftLowerArm, LeftHand,
    RightUpperArm, RightLowerArm, RightHand,
    LeftUpperLeg, LeftLowerLeg, LeftFoot,
    RightUpperLeg, RightLowerLeg, RightFoot
  ];
  const skeleton = new THREE.Skeleton(bones);

  const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skinColor, roughness: 0.58, metalness: 0.02 });
  const renHasJacketTex = cfg.isRen && Boolean(cfg.renJacketMap);
  const renHasPantsTex = cfg.isRen && Boolean(cfg.renPantsCargoMap);
  const renHasBootTex = cfg.isRen && Boolean(cfg.renBootLaceMap);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: renHasJacketTex ? 0xf2f4f8 : cfg.isRen ? 0x1a1e26 : cfg.jacketColor,
    map: renHasJacketTex ? cfg.renJacketMap : null,
    bumpMap: cfg.isRen && cfg.renJacketBump ? cfg.renJacketBump : null,
    bumpScale: cfg.isRen ? 0.008 : 0,
    roughness: cfg.isRen ? 0.56 : 0.56,
    metalness: cfg.isRen ? 0.14 : 0.10
  });
  const fabricTrimMat = new THREE.MeshStandardMaterial({
    color: cfg.isRen ? 0x1a1e27 : cfg.jacketColor,
    bumpMap: cfg.isRen && cfg.renJacketBump ? cfg.renJacketBump : null,
    bumpScale: cfg.isRen ? 0.007 : 0,
    roughness: 0.58,
    metalness: 0.12
  });
  const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirtColor, roughness: 0.68, metalness: 0.06 });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: renHasPantsTex ? 0xf2f4f8 : cfg.isRen ? 0x161a22 : cfg.pantsColor,
    map: renHasPantsTex ? cfg.renPantsCargoMap : null,
    bumpMap: cfg.isRen && cfg.renLeatherBump ? cfg.renLeatherBump : null,
    bumpScale: cfg.isRen ? 0.006 : 0,
    roughness: cfg.isRen ? 0.64 : 0.64
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: cfg.isRen ? 0x151820 : cfg.bootColor,
    bumpMap: cfg.isRen && cfg.renLeatherBump ? cfg.renLeatherBump : null,
    bumpScale: cfg.isRen ? 0.005 : 0,
    roughness: 0.34,
    metalness: 0.24
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: renHasBootTex ? 0xf2f4f8 : cfg.isRen ? 0x14171e : cfg.bootColor,
    map: renHasBootTex ? cfg.renBootLaceMap : null,
    bumpMap: cfg.isRen && cfg.renBootLaceBump ? cfg.renBootLaceBump : null,
    bumpScale: cfg.isRen ? 0.012 : 0,
    roughness: 0.30,
    metalness: 0.26
  });
  const metalBuckleMat = new THREE.MeshStandardMaterial({ color: 0xbac4d4, roughness: 0.22, metalness: 0.88 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38e8ff,
    emissive: 0x22a8cc,
    emissiveIntensity: 0.85,
    roughness: 0.25
  });

  root.updateMatrixWorld(true);
  const torsoGeo = createAnatomicalTorsoGeo(cfg.isInfected, cfg.isRen);
  torsoGeo.translate(0, 0.94, 0);
  const torsoMesh = new THREE.SkinnedMesh(torsoGeo, cfg.isInfected ? skinMat : jacketMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoMesh.frustumCulled = false;
  torsoMesh.bind(skeleton);
  root.add(torsoMesh);

  if (!cfg.isInfected && !cfg.isRen) {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.088, 0.085, 18),
      shirtMat
    );
    collar.position.set(0, 0.205, 0.008);
    Chest.add(collar);
  }
  const neckStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.052, 0.125, 14),
    skinMat
  );
  neckStem.position.set(0, 0.032, 0.003);
  Neck.add(neckStem);
  const addSkinnedLimb = (
    bone: THREE.Bone,
    boneIdxA: number,
    boneIdxB: number,
    len: number,
    pts: [number, number][],
    mat: THREE.Material
  ) => {
    const geo = skinSingleChain(createLatheLimb(pts, len, 16), boneIdxA, boneIdxB, len, 0.70);
    const wp = bone.getWorldPosition(new THREE.Vector3());
    geo.translate(wp.x, wp.y, wp.z);
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(skeleton);
    root.add(mesh);
    return mesh;
  };

  const upperArmPts: [number, number][] = cfg.isInfected
    ? [[0, 0.060], [0.25, 0.056], [0.65, 0.044], [1, 0.036]]
    : [[0, 0.056], [0.25, 0.050], [0.65, 0.044], [1, 0.039]];
  const lowerArmPts: [number, number][] = cfg.isInfected
    ? [[0, 0.038], [0.25, 0.040], [0.75, 0.028], [1, 0.022]]
    : [[0, 0.042], [0.25, 0.043], [0.75, 0.034], [1, 0.027]];

  addSkinnedLimb(LeftUpperArm, 5, 6, 0.27, upperArmPts, cfg.isInfected ? skinMat : fabricTrimMat);
  addSkinnedLimb(
    LeftLowerArm,
    6,
    7,
    0.25,
    lowerArmPts,
    cfg.isInfected || cfg.isRen ? skinMat : fabricTrimMat
  );
  addSkinnedLimb(RightUpperArm, 8, 9, 0.27, upperArmPts, cfg.isInfected ? skinMat : fabricTrimMat);
  addSkinnedLimb(
    RightLowerArm,
    9,
    10,
    0.25,
    lowerArmPts,
    cfg.isInfected || cfg.isRen ? skinMat : fabricTrimMat
  );

  const shoulderCapGeo = new THREE.SphereGeometry(cfg.isInfected ? 0.054 : 0.046, 12, 10);
  const shoulderCapMat = cfg.isInfected ? skinMat : cfg.isRen ? fabricTrimMat : jacketMat;
  for (const upperArmBone of [LeftUpperArm, RightUpperArm]) {
    const cap = new THREE.Mesh(shoulderCapGeo, shoulderCapMat);
    cap.position.set(0, -0.014, 0);
    upperArmBone.add(cap);
  }

  if (cfg.isRen) {
    // Upper-arm tactical sleeve buckle straps + left-arm Hunter patch pocket with cyan micro-tab
    for (const [upperArmBone, side] of [[LeftUpperArm, 1], [RightUpperArm, -1]] as [THREE.Bone, number][]) {
      const sleeveStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.051, 0.050, 0.022, 16), leatherMat);
      sleeveStrap.position.set(0, -0.145, 0);
      upperArmBone.add(sleeveStrap);

      const sleeveBuckle = createSilverFrameBuckle(0.018, 0.024, 0.008, metalBuckleMat);
      sleeveBuckle.position.set(side * 0.051, -0.145, 0.004);
      sleeveBuckle.rotation.y = side * Math.PI * 0.5;
      upperArmBone.add(sleeveBuckle);
    }

    // Left outer sleeve pocket + blue tactical tab (matches Front & Back views)
    const armPocket = new THREE.Mesh(createRoundedBevelShell(0.018, 0.072, 0.054, 0.006), fabricTrimMat);
    armPocket.position.set(0.048, -0.135, -0.004);
    LeftUpperArm.add(armPocket);
    const blueTab = new THREE.Mesh(createRoundedBevelShell(0.006, 0.020, 0.018, 0.002), accentMat);
    blueTab.position.set(0.057, -0.145, 0.012);
    LeftUpperArm.add(blueTab);

    // Rolled-up hoodie jacket sleeves right below the elbows, exposing bare forearms
    for (const forearmBone of [LeftLowerArm, RightLowerArm]) {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.047, 0.076, 16), fabricTrimMat);
      cuff.position.set(0, -0.036, 0);
      cuff.castShadow = true;
      const foldRing = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.011, 8, 18), fabricTrimMat);
      foldRing.rotation.x = Math.PI * 0.5;
      foldRing.position.set(0, -0.074, 0);
      forearmBone.add(cuff, foldRing);
    }
  }

  createArticulatedHand(LeftHand, skinMat, true, cfg.isInfected, cfg.isRen ? leatherMat : undefined);
  createArticulatedHand(RightHand, skinMat, false, cfg.isInfected, cfg.isRen ? leatherMat : undefined);

  const thighPts: [number, number][] = [[0, 0.088], [0.25, 0.082], [0.65, 0.068], [1, 0.054]];
  const calfPts: [number, number][] = [[0, 0.056], [0.25, 0.058], [0.68, 0.044], [1, 0.036]];
  addSkinnedLimb(LeftUpperLeg, 11, 12, 0.44, thighPts, pantsMat);
  addSkinnedLimb(LeftLowerLeg, 12, 13, 0.43, calfPts, cfg.isInfected ? skinMat : pantsMat);
  addSkinnedLimb(RightUpperLeg, 14, 15, 0.44, thighPts, pantsMat);
  addSkinnedLimb(RightLowerLeg, 15, 16, 0.43, calfPts, cfg.isInfected ? skinMat : pantsMat);

  if (cfg.isRen) {
    // Tall mid-calf lace-up combat boots (phiStart = -Math.PI places UV u = 0.5 dead front +Z!)
    const bootShaftPts = [
      new THREE.Vector2(0.058, -0.095),
      new THREE.Vector2(0.054, -0.175),
      new THREE.Vector2(0.049, -0.295),
      new THREE.Vector2(0.046, -0.395),
      new THREE.Vector2(0.045, -0.425)
    ];
    const bootShaftGeo = new THREE.LatheGeometry(bootShaftPts, 20, -Math.PI, Math.PI * 2);
    bootShaftGeo.computeVertexNormals();

    for (const shinBone of [LeftLowerLeg, RightLowerLeg]) {
      const bootShaft = new THREE.Mesh(bootShaftGeo, bootMat);
      bootShaft.castShadow = true;
      bootShaft.receiveShadow = true;

      // Bloused pant fold resting atop boot collar
      const pantFold = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 8, 18), pantsMat);
      pantFold.rotation.x = Math.PI * 0.5;
      pantFold.position.set(0, -0.095, 0);

      // Twin horizontal leather shin buckle straps with silver buckles (Front, Side, Back reference)
      for (const strapY of [-0.145, -0.255]) {
        const strapR = strapY > -0.20 ? 0.058 : 0.053;
        const shinStrap = new THREE.Mesh(new THREE.CylinderGeometry(strapR, strapR, 0.022, 18), leatherMat);
        shinStrap.position.set(0, strapY, 0);
        const shinBuckle = createSilverFrameBuckle(0.020, 0.024, 0.008, metalBuckleMat);
        shinBuckle.position.set(0, strapY, strapR + 0.002);
        shinBone.add(shinStrap, shinBuckle);
      }

      shinBone.add(bootShaft, pantFold);
    }
  }

  const buildBoot = (footBone: THREE.Bone) => {
    const boot = new THREE.Group();
    const mat = cfg.isInfected ? skinMat : leatherMat;
    if (cfg.isRen) {
      // Sculpted combat boot foot + thick lugged sole resting flush at y = 0
      const vamp = new THREE.Mesh(new THREE.CapsuleGeometry(0.043, 0.125, 8, 14), mat);
      vamp.rotation.x = Math.PI * 0.5;
      vamp.scale.set(1.02, 1.0, 0.62);
      vamp.position.set(0, -0.022, 0.046);
      vamp.castShadow = true;

      const lugSole = new THREE.Mesh(createRoundedBevelShell(0.094, 0.022, 0.225, 0.026), mat);
      lugSole.position.set(0, -0.039, 0.044);
      lugSole.castShadow = true;

      const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.049, 0.055, 16), mat);
      ankle.position.set(0, -0.010, 0.0);
      boot.add(vamp, lugSole, ankle);
    } else {
      const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.135, 6, 12), mat);
      sole.rotation.x = Math.PI * 0.5;
      sole.scale.set(1.0, 1.0, 0.54);
      sole.position.set(0, -0.052, 0.046);
      sole.castShadow = true;
      const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.08, 12), mat);
      ankle.position.set(0, -0.02, 0.0);
      boot.add(sole, ankle);
    }
    footBone.add(boot);
  };
  buildBoot(LeftFoot);
  buildBoot(RightFoot);

  const { headGroup, setExpression, setEyeGlow, setEyesClosed } = createSculptedAnimeHead(cfg);
  if (cfg.roleArchetype === 'child') {
    headGroup.scale.setScalar(1.13);
  }
  Head.add(headGroup);

  const weaponSocket = new THREE.Group();
  weaponSocket.position.set(0.010, -0.056, 0.026);
  weaponSocket.rotation.set(Math.PI * 0.5, 0, 0);
  RightHand.add(weaponSocket);

  let setCombatArmor = (_active: boolean) => {};

  if (cfg.isMedic || cfg.roleArchetype === 'doctor' || cfg.roleArchetype === 'nurse') {
    const crossMat = new THREE.MeshStandardMaterial({ color: 0xff4c78, emissive: 0xaa2045, emissiveIntensity: 0.4 });
    const barH = new THREE.Mesh(createRoundedBevelShell(0.052, 0.016, 0.010, 0.002), crossMat);
    const barV = new THREE.Mesh(createRoundedBevelShell(0.016, 0.052, 0.010, 0.002), crossMat);
    barH.position.set(0.075, 0.145, 0.125);
    barV.position.set(0.075, 0.145, 0.125);
    Chest.add(barH, barV);
  }

  if (!cfg.isRen && !cfg.isInfected) {
    if (cfg.roleArchetype === 'doctor') {
      // Sculpted open white medical lab coat + lapels + necktie + stethoscope + ID badge
      const coatMat = new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.52, side: THREE.DoubleSide });
      const coatSkirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.156, 0.195, 0.42, 20, 1, true, Math.PI * 0.18, Math.PI * 1.64),
        coatMat
      );
      coatSkirt.position.set(0, -0.14, -0.005);
      coatSkirt.rotation.y = Math.PI;
      coatSkirt.castShadow = true;
      Hips.add(coatSkirt);

      const tie = new THREE.Mesh(
        createRoundedBevelShell(0.028, 0.18, 0.012, 0.003),
        new THREE.MeshStandardMaterial({ color: 0x223854, roughness: 0.45 })
      );
      tie.position.set(0, 0.11, 0.122);
      Chest.add(tie);

      for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(
          createTaperedCurveRibbon(
            [[side * 0.052, 0.21, 0.07], [side * 0.056, 0.12, 0.125], [side * 0.046, -0.04, 0.116]],
            0.020, 0.014, 1.3, 0.35
          ),
          coatMat
        );
        Chest.add(lapel);
      }

      // Stethoscope tubing around neck + metal chest diaphragm
      const scopeTubeMat = new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.45 });
      const scopeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.072, 0.12, 0.115),
        new THREE.Vector3(-0.062, 0.215, 0.045),
        new THREE.Vector3(0, 0.232, -0.075),
        new THREE.Vector3(0.062, 0.215, 0.045),
        new THREE.Vector3(0.065, 0.09, 0.118)
      ]);
      const scopeTube = new THREE.Mesh(new THREE.TubeGeometry(scopeCurve, 22, 0.0065, 8, false), scopeTubeMat);
      const diaphragm = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.012, 14), metalBuckleMat);
      diaphragm.rotation.x = Math.PI * 0.5;
      diaphragm.position.set(0.065, 0.085, 0.124);
      const idBadge = new THREE.Mesh(
        createRoundedBevelShell(0.036, 0.048, 0.006, 0.002),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 })
      );
      idBadge.position.set(-0.082, 0.12, 0.122);
      Chest.add(scopeTube, diaphragm, idBadge);
    } else if (cfg.roleArchetype === 'nurse') {
      // Scrub V-neck collar trim + waist utility pocket pouch
      const scrubTrim = new THREE.Mesh(
        new THREE.TorusGeometry(0.068, 0.010, 8, 16, Math.PI * 1.25),
        new THREE.MeshStandardMaterial({ color: 0xd8f3f8, roughness: 0.5 })
      );
      scrubTrim.position.set(0, 0.205, 0.018);
      scrubTrim.rotation.x = Math.PI * 0.42;
      scrubTrim.rotation.z = -Math.PI * 0.12;
      Chest.add(scrubTrim);

      const pouch = new THREE.Mesh(
        createRoundedBevelShell(0.085, 0.075, 0.036, 0.006),
        new THREE.MeshStandardMaterial({ color: 0xf0f6fa, roughness: 0.5 })
      );
      pouch.position.set(-0.14, 0.01, 0.04);
      Hips.add(pouch);
    } else if (cfg.roleArchetype === 'elderly') {
      // Open cardigan knit hem + wooden walking cane grounded from RightHand
      const cardiganMat = new THREE.MeshStandardMaterial({ color: cfg.jacketColor, roughness: 0.78 });
      const cardHem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.152, 0.168, 0.16, 18, 1, true, Math.PI * 0.2, Math.PI * 1.6),
        cardiganMat
      );
      cardHem.position.set(0, -0.02, -0.004);
      cardHem.rotation.y = Math.PI;
      Hips.add(cardHem);

      const caneMat = new THREE.MeshStandardMaterial({ color: 0x6b442a, roughness: 0.42, metalness: 0.12 });
      const caneShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.010, 0.82, 10), caneMat);
      caneShaft.position.set(0.0, -0.05, 0.34);
      caneShaft.rotation.x = Math.PI * 0.5;
      const caneCrook = new THREE.Mesh(
        new THREE.TorusGeometry(0.042, 0.012, 8, 14, Math.PI),
        caneMat
      );
      caneCrook.position.set(0, 0.038, -0.07);
      caneCrook.rotation.y = Math.PI * 0.5;
      const caneTip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.016, 0.035, 10),
        new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.85 })
      );
      caneTip.position.set(0, -0.05, 0.75);
      caneTip.rotation.x = Math.PI * 0.5;
      weaponSocket.add(caneShaft, caneCrook, caneTip);
    } else if (cfg.roleArchetype === 'child') {
      // Sculpted rounded school/hospital daypack on child's back
      const packMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.58 });
      const pack = new THREE.Mesh(createRoundedBevelShell(0.18, 0.23, 0.095, 0.018), packMat);
      pack.position.set(0, 0.08, -0.145);
      pack.castShadow = true;
      const packPocket = new THREE.Mesh(
        createRoundedBevelShell(0.13, 0.10, 0.035, 0.010),
        new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.5 })
      );
      packPocket.position.set(0, 0.03, -0.198);
      Chest.add(pack, packPocket);
    }
  }

  if (cfg.isRen) {
    // 1. Solid Black Mock-Neck Collar + Silver Chain & Glowing Faceted Cyan Crystal Pendant
    const mockNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.064, 0.082, 20), shirtMat);
    mockNeck.position.set(0, 0.032, 0.004);
    Neck.add(mockNeck);

    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.046, 0.212, 0.045),
      new THREE.Vector3(-0.028, 0.155, 0.108),
      new THREE.Vector3(0.0, 0.126, 0.126),
      new THREE.Vector3(0.028, 0.155, 0.108),
      new THREE.Vector3(0.046, 0.212, 0.045)
    ]);
    const chainMesh = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 22, 0.0026, 8, false), metalBuckleMat);
    Chest.add(chainMesh);

    const pendantBail = new THREE.Mesh(new THREE.TorusGeometry(0.0055, 0.0016, 6, 12), metalBuckleMat);
    pendantBail.position.set(0, 0.122, 0.127);
    const crystalGeo = new THREE.OctahedronGeometry(0.012, 0);
    crystalGeo.scale(0.68, 1.75, 0.45);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x4cc4ff,
      emissive: 0x1d88ff,
      emissiveIntensity: 0.95,
      roughness: 0.14,
      metalness: 0.25
    });
    const crystalPendant = new THREE.Mesh(crystalGeo, crystalMat);
    crystalPendant.position.set(0, 0.104, 0.129);
    Chest.add(pendantBail, crystalPendant);

    // 2. Folded Black Hoodie Cowl resting around shoulders/nape (visible from Front, Side, and Back)
    const hoodMat = new THREE.MeshStandardMaterial({
      color: cfg.isRen ? 0x1a1e27 : cfg.jacketColor,
      bumpMap: cfg.renJacketBump || null,
      bumpScale: 0.006,
      roughness: 0.58,
      metalness: 0.12,
      side: THREE.DoubleSide
    });
    const hoodCowl = new THREE.Mesh(
      createTaperedCurveRibbon(
        [
          [-0.088, 0.175, 0.068],
          [-0.122, 0.205, -0.025],
          [-0.072, 0.232, -0.108],
          [0.0, 0.238, -0.128],
          [0.072, 0.232, -0.108],
          [0.122, 0.205, -0.025],
          [0.088, 0.175, 0.068]
        ],
        0.024,
        0.024,
        1.1,
        1.35
      ),
      hoodMat
    );
    hoodCowl.castShadow = true;
    const hoodBackDrape = new THREE.Mesh(
      createTaperedCurveRibbon(
        [
          [-0.095, 0.212, -0.072],
          [-0.062, 0.165, -0.134],
          [0.0, 0.148, -0.146],
          [0.062, 0.165, -0.134],
          [0.095, 0.212, -0.072]
        ],
        0.026,
        0.026,
        1.05,
        0.72
      ),
      hoodMat
    );
    hoodBackDrape.castShadow = true;
    Chest.add(hoodCowl, hoodBackDrape);

    // 3. Sculpted Open Front Jacket Plackets / Zipper Trim & Waist-Length Ribbed Hem (NO long trench coat)
    for (const side of [-1, 1]) {
      const placketCurve = createTaperedCurveRibbon(
        [
          [side * 0.056, 0.205, 0.078],
          [side * 0.062, 0.125, 0.130],
          [side * 0.054, 0.015, 0.120],
          [side * 0.048, -0.095, 0.108]
        ],
        0.018,
        0.015,
        1.25,
        0.48
      );
      const placket = new THREE.Mesh(placketCurve, fabricTrimMat);
      placket.castShadow = true;
      Chest.add(placket);

      // Two vertical/angled Back Harness Straps + Silver Buckles framing the Back Star-Compass Emblem
      const backHarness = new THREE.Mesh(
        createTaperedCurveRibbon(
          [
            [side * 0.092, 0.205, -0.092],
            [side * 0.082, 0.105, -0.125],
            [side * 0.072, -0.015, -0.114],
            [side * 0.068, -0.115, -0.102]
          ],
          0.014,
          0.013,
          1.15,
          0.35
        ),
        leatherMat
      );
      backHarness.castShadow = true;
      const harnessBuckle = createSilverFrameBuckle(0.022, 0.026, 0.008, metalBuckleMat);
      harnessBuckle.position.set(side * 0.082, 0.122, -0.128);
      Chest.add(backHarness, harnessBuckle);
    }

    // Short waist-length open hoodie jacket hem + subtle short back tail (stops right below belt!)
    const waistJacketHem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.150, 0.162, 0.105, 22, 1, true, Math.PI * 0.22, Math.PI * 1.56),
      hoodMat
    );
    waistJacketHem.position.set(0, 0.018, -0.005);
    waistJacketHem.rotation.y = Math.PI;
    waistJacketHem.castShadow = true;
    Hips.add(waistJacketHem);

    // 4. Black Utility Belt + Silver Frame Buckle + Two Diagonal Hanging Hip Straps (Front, Side, Back)
    const utilityBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.158, 0.046, 22), leatherMat);
    utilityBelt.scale.set(1.03, 1.0, 0.78);
    utilityBelt.position.set(0, 0.018, 0);
    Hips.add(utilityBelt);

    const beltBuckle = createSilverFrameBuckle(0.046, 0.038, 0.012, metalBuckleMat);
    beltBuckle.position.set(0, 0.018, 0.124);
    Hips.add(beltBuckle);

    // Diagonal hanging black straps draping from belt over outer hips/thighs (matching turnaround views)
    const leftHangStrap = new THREE.Mesh(
      createTaperedCurveRibbon(
        [
          [0.065, 0.018, 0.118],
          [0.145, -0.055, 0.092],
          [0.186, -0.175, 0.025],
          [0.202, -0.295, -0.045]
        ],
        0.015,
        0.013,
        1.15,
        0.34
      ),
      leatherMat
    );
    leftHangStrap.castShadow = true;

    const rightHangStrap = new THREE.Mesh(
      createTaperedCurveRibbon(
        [
          [-0.082, 0.018, 0.112],
          [-0.152, -0.060, 0.072],
          [-0.184, -0.185, -0.012],
          [-0.194, -0.290, -0.078]
        ],
        0.015,
        0.013,
        1.15,
        0.34
      ),
      leatherMat
    );
    rightHangStrap.castShadow = true;
    Hips.add(leftHangStrap, rightHangStrap);

    // 5. Sculpted Outer-Thigh Cargo Pockets + Horizontal Thigh Buckle Straps
    for (const [legBone, side] of [[LeftUpperLeg, 1], [RightUpperLeg, -1]] as [THREE.Bone, number][]) {
      const pocketBody = new THREE.Mesh(createRoundedBevelShell(0.032, 0.135, 0.095, 0.008), fabricTrimMat);
      pocketBody.position.set(side * 0.076, -0.235, 0.002);
      pocketBody.rotation.z = side * 0.04;
      pocketBody.castShadow = true;

      const pocketFlap = new THREE.Mesh(createRoundedBevelShell(0.036, 0.034, 0.100, 0.006), leatherMat);
      pocketFlap.position.set(side * 0.078, -0.175, 0.002);

      const thighStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.075, 0.024, 18), leatherMat);
      thighStrap.position.set(0, -0.155, 0);

      const thighBuckle = createSilverFrameBuckle(0.020, 0.024, 0.008, metalBuckleMat);
      thighBuckle.position.set(side * 0.018, -0.155, 0.076);
      legBone.add(pocketBody, pocketFlap, thighStrap, thighBuckle);
    }

    // Preserve Ren's exact Hunter hoodie, crystal pendant, rolled sleeves, and silhouette across all levels
    setCombatArmor = (active: boolean) => {
      crystalMat.emissiveIntensity = active ? 1.45 : 0.95;
    };
    setCombatArmor(cfg.combatOutfit);
  }

  let setScanGlow: ((intensity: number) => void) | undefined;

  if (cfg.isInfected) {
    const coreColor =
      cfg.enemyVariant === 'boss'
        ? 0x52c8ff
        : cfg.enemyVariant === 'spitter'
          ? 0x4ef294
          : 0xff3b5c;
    const sporeMat = new THREE.MeshStandardMaterial({
      color: coreColor,
      emissive: coreColor,
      emissiveIntensity: cfg.enemyVariant === 'boss' ? 1.65 : 1.15,
      roughness: 0.28
    });
    const carapaceMat = new THREE.MeshStandardMaterial({
      color: cfg.enemyVariant === 'boss' ? 0x1a263a : 0x2d242a,
      emissive: cfg.enemyVariant === 'boss' ? 0x2a669e : 0x000000,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.45
    });

    const chestCore = new THREE.Mesh(
      new THREE.SphereGeometry(cfg.enemyVariant === 'boss' ? 0.055 : 0.036, 10, 10),
      sporeMat
    );
    chestCore.position.set(0, 0.11, 0.122);
    Chest.add(chestCore);

    if (cfg.enemyVariant === 'boss') {
      // Swept Glowing Eclipse Horns + Armored Carapace Pauldrons (inspired by Reference Image 4)
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.26, 7), sporeMat);
        horn.position.set(side * 0.085, 0.24, -0.01);
        horn.rotation.z = -side * 0.52;
        horn.rotation.x = -0.35;
        Head.add(horn);

        const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 6), carapaceMat);
        pauldron.position.set(side * 0.22, 0.22, 0);
        pauldron.rotation.z = -side * 0.85;
        Chest.add(pauldron);
      }
      for (let sp = 0; sp < 3; sp++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 6), sporeMat);
        spike.position.set(0, 0.06 + sp * 0.07, -0.14);
        spike.rotation.x = -Math.PI * 0.48;
        Chest.add(spike);
      }
    } else if (cfg.enemyVariant === 'spitter') {
      // Acid Mutant glowing dorsal & shoulder pustules + tattered hazmat collar shreds
      for (const [px, py, pz, r] of [
        [0.12, 0.16, 0.04, 0.044],
        [-0.10, 0.18, -0.04, 0.038],
        [0.04, 0.08, -0.12, 0.042]
      ]) {
        const node = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), sporeMat);
        node.position.set(px, py, pz);
        Chest.add(node);
      }
      const shredMat = new THREE.MeshStandardMaterial({ color: 0x2a4034, roughness: 0.85, side: THREE.DoubleSide });
      const collarShred = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.17, 0.14, 14, 1, true, 0.4, Math.PI * 1.45),
        shredMat
      );
      collarShred.position.set(0, 0.17, -0.01);
      Chest.add(collarShred);
    } else if (cfg.enemyVariant === 'sprinter') {
      // Torn security/runner jacket shreds + jagged dorsal crimson ridges
      const tornMat = new THREE.MeshStandardMaterial({ color: 0x262934, roughness: 0.82, side: THREE.DoubleSide });
      for (const side of [-1, 1]) {
        const sleeveShred = new THREE.Mesh(
          createTaperedCurveRibbon([[side * 0.13, 0.19, 0.03], [side * 0.15, 0.06, 0.09], [side * 0.12, -0.08, 0.05]], 0.024, 0.008, 1.1, 0.35),
          tornMat
        );
        Chest.add(sleeveShred);
      }
      for (let sp = 0; sp < 3; sp++) {
        const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.11, 5), sporeMat);
        ridge.position.set(0, 0.05 + sp * 0.065, -0.125);
        ridge.rotation.x = -Math.PI * 0.46;
        Chest.add(ridge);
      }
    } else if (cfg.enemyVariant === 'shambler') {
      // Tattered hospital patient gown shreds + mutated bone-crystal growths
      const gownMat = new THREE.MeshStandardMaterial({ color: 0x9ab0bd, roughness: 0.88, side: THREE.DoubleSide });
      const gownSkirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.152, 0.185, 0.32, 16, 1, true, 0.35, Math.PI * 1.55),
        gownMat
      );
      gownSkirt.position.set(0, -0.09, 0);
      Hips.add(gownSkirt);

      const growth = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 5), carapaceMat);
      growth.position.set(0.13, 0.19, 0.02);
      growth.rotation.z = -0.65;
      const growth2 = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 5), sporeMat);
      growth2.position.set(-0.11, 0.15, -0.05);
      growth2.rotation.z = 0.72;
      Chest.add(growth, growth2);
    }

    setScanGlow = (intensity: number) => {
      if (intensity > 1.25) {
        skinMat.emissive.setHex(0xff3b5c);
        skinMat.emissiveIntensity = intensity - 0.35;
      } else {
        skinMat.emissive.setHex(intensity > 0 ? 0x1680a8 : 0x000000);
        skinMat.emissiveIntensity = intensity;
      }
    };
  }

  root.scale.setScalar(effectiveScale);

  return {
    root,
    skeleton,
    bones,
    weaponSocket,
    headBone: Head,
    chestBone: Chest,
    spineBone: Spine,
    hipsBone: Hips,
    rightUpperArmBone: RightUpperArm,
    rightLowerArmBone: RightLowerArm,
    rightHandBone: RightHand,
    leftUpperArmBone: LeftUpperArm,
    leftLowerArmBone: LeftLowerArm,
    leftHandBone: LeftHand,
    setCombatArmor,
    setExpression,
    setEyeGlow,
    setEyesClosed,
    setScanGlow
  };
}

function eulerQ(x: number, y: number, z: number): [number, number, number, number] {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'XYZ'));
  return [q.x, q.y, q.z, q.w];
}

function buildClip(
  name: string,
  duration: number,
  boneTracks: Record<string, [number, number, number, number][]>,
  hipsPos: [number, number, number, number][] | null = null
): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const [boneName, keyframes] of Object.entries(boneTracks)) {
    const times = keyframes.map(k => k[0] * duration);
    const vals: number[] = [];
    for (const k of keyframes) vals.push(...eulerQ(k[1], k[2], k[3]));
    tracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, vals));
  }
  if (hipsPos) {
    const times = hipsPos.map(k => k[0] * duration);
    const vals = hipsPos.flatMap(k => [k[1], k[2], k[3]]);
    tracks.push(new THREE.VectorKeyframeTrack('Hips.position', times, vals));
  }
  return new THREE.AnimationClip(name, duration, tracks);
}

export function createHumanoidAnimationClips(baseHipY = 0.94): Record<string, THREE.AnimationClip> {
  const clips: Record<string, THREE.AnimationClip> = {};

  clips.idle = buildClip(
    'idle',
    2.4,
    {
      Hips: [[0, 0, 0.04, 0], [0.5, 0, -0.04, 0], [1, 0, 0.04, 0]],
      Spine: [[0, 0.03, 0, 0], [0.5, -0.01, 0, 0], [1, 0.03, 0, 0]],
      Chest: [[0, 0.02, 0, 0], [0.5, -0.02, 0, 0], [1, 0.02, 0, 0]],
      Head: [[0, 0.02, -0.04, 0], [0.5, -0.02, 0.04, 0], [1, 0.02, -0.04, 0]],
      LeftUpperArm: [[0, 0.06, 0, 0.14], [0.5, 0.02, 0, 0.17], [1, 0.06, 0, 0.14]],
      LeftLowerArm: [[0, -0.22, 0, 0], [1, -0.22, 0, 0]],
      RightUpperArm: [[0, 0.06, 0, -0.14], [0.5, 0.02, 0, -0.17], [1, 0.06, 0, -0.14]],
      RightLowerArm: [[0, -0.24, 0, 0], [1, -0.24, 0, 0]],
      LeftUpperLeg: [[0, -0.03, 0, 0.02], [1, -0.03, 0, 0.02]],
      LeftLowerLeg: [[0, 0.06, 0, 0], [1, 0.06, 0, 0]],
      RightUpperLeg: [[0, 0.03, 0, -0.02], [1, 0.03, 0, -0.02]],
      RightLowerLeg: [[0, 0.06, 0, 0], [1, 0.06, 0, 0]]
    },
    [[0, 0, baseHipY, 0], [0.5, 0, baseHipY + 0.015, 0], [1, 0, baseHipY, 0]]
  );

  // Classroom Seated Pose (opening classroom scene)
  clips.classroom = buildClip(
    'classroom',
    2.4,
    {
      Hips: [[0, 0, 0, 0], [1, 0, 0, 0]],
      Spine: [[0, 0.08, 0, 0], [0.5, 0.11, 0, 0], [1, 0.08, 0, 0]],
      Head: [[0, 0.06, -0.05, 0], [0.5, 0.02, 0.18, 0], [1, 0.06, -0.05, 0]],
      LeftUpperArm: [[0, -0.45, 0.1, 0.14], [1, -0.45, 0.1, 0.14]],
      LeftLowerArm: [[0, -0.95, 0, 0], [1, -0.95, 0, 0]],
      RightUpperArm: [[0, -0.48, -0.1, -0.14], [1, -0.48, -0.1, -0.14]],
      RightLowerArm: [[0, -0.95, 0, 0], [1, -0.95, 0, 0]],
      LeftUpperLeg: [[0, -1.42, 0, 0.04], [1, -1.42, 0, 0.04]],
      LeftLowerLeg: [[0, 1.48, 0, 0], [1, 1.48, 0, 0]],
      RightUpperLeg: [[0, -1.42, 0, -0.04], [1, -1.42, 0, -0.04]],
      RightLowerLeg: [[0, 1.48, 0, 0], [1, 1.48, 0, 0]]
    },
    [[0, 0, baseHipY - 0.34, 0], [1, 0, baseHipY - 0.34, 0]]
  );

  // Supernatural Cyan Ability Burst/Pulse Cast
  clips.ability = buildClip('ability', 0.48, {
    Chest: [[0, -0.15, 0, 0], [0.45, 0.25, 0, 0], [1, 0, 0, 0]],
    LeftUpperArm: [[0, -0.6, 0, 0.9], [0.45, -1.2, -0.5, 1.15], [1, 0.05, 0, 0.14]],
    RightUpperArm: [[0, -0.6, 0, -0.9], [0.45, -1.2, 0.5, -1.15], [1, 0.05, 0, -0.14]]
  });

  // First-Aid / Healing Action
  clips.heal = buildClip(
    'heal',
    0.85,
    {
      Spine: [[0, 0.35, 0, 0], [0.5, 0.42, 0, 0], [1, 0.1, 0, 0]],
      LeftUpperArm: [[0, -0.95, -0.25, 0.1], [0.5, -1.05, -0.2, 0.1], [1, -0.3, 0, 0.14]],
      RightUpperArm: [[0, -0.95, 0.25, -0.1], [0.5, -1.05, 0.2, -0.1], [1, -0.3, 0, -0.14]],
      LeftUpperLeg: [[0, -0.95, 0, 0.06], [1, -0.2, 0, 0.02]],
      LeftLowerLeg: [[0, 1.55, 0, 0], [1, 0.1, 0, 0]]
    },
    [[0, 0, baseHipY - 0.26, 0], [0.5, 0, baseHipY - 0.28, 0], [1, 0, baseHipY, 0]]
  );

  // Cinematic Hospital Awakening clip: lying on bed -> sitting upright -> looking at hands
  clips.awaken = buildClip(
    'awaken',
    4.2,
    {
      Hips: [[0, -1.38, 0, 0], [0.4, -1.35, 0, 0], [0.78, -0.22, 0, 0], [1, 0, 0, 0]],
      Spine: [[0, 0.05, 0, 0], [0.5, 0.35, 0, 0], [0.85, 0.14, 0, 0], [1, 0.03, 0, 0]],
      Chest: [[0, 0, 0, 0], [0.5, 0.25, 0, 0], [1, 0.02, 0, 0]],
      Head: [[0, 0.12, 0, 0], [0.45, 0.32, 0.22, 0], [0.85, 0.05, -0.15, 0], [1, 0, 0, 0]],
      LeftUpperArm: [[0, 0.2, 0, 0.25], [0.55, -0.45, 0.1, 0.2], [1, 0.06, 0, 0.14]],
      LeftLowerArm: [[0, -0.15, 0, 0], [0.55, -0.95, 0, 0], [1, -0.22, 0, 0]],
      RightUpperArm: [[0, 0.2, 0, -0.25], [0.6, -0.85, -0.1, -0.15], [1, 0.06, 0, -0.14]],
      RightLowerArm: [[0, -0.15, 0, 0], [0.6, -0.8, 0, 0], [1, -0.24, 0, 0]],
      LeftUpperLeg: [[0, -0.05, 0, 0.04], [0.75, -0.85, 0, 0.04], [1, -0.03, 0, 0.02]],
      LeftLowerLeg: [[0, 0.05, 0, 0], [0.75, 1.35, 0, 0], [1, 0.06, 0, 0]],
      RightUpperLeg: [[0, -0.05, 0, -0.04], [0.75, -0.85, 0, -0.04], [1, 0.03, 0, -0.02]],
      RightLowerLeg: [[0, 0.05, 0, 0], [0.75, 1.35, 0, 0], [1, 0.06, 0, 0]]
    },
    [
      [0, 0, 0.84, 0.32],
      [0.45, 0, 0.88, 0.20],
      [0.82, 0, 0.80, 0.05],
      [1, 0, baseHipY, 0]
    ]
  );

  const makeLocomotion = (
    name: string,
    dur: number,
    stride: number,
    knee: number,
    armSwing: number,
    lean: number,
    hipDrop: number
  ) =>
    buildClip(
      name,
      dur,
      {
        Hips: [[0, 0, -0.08, 0], [0.5, 0, 0.08, 0], [1, 0, -0.08, 0]],
        Spine: [[0, lean, 0.05, 0], [0.5, lean, -0.05, 0], [1, lean, 0.05, 0]],
        Chest: [[0, lean * 0.5, 0.08, 0], [0.5, lean * 0.5, -0.08, 0], [1, lean * 0.5, 0.08, 0]],
        LeftUpperLeg: [[0, -stride, 0, 0], [0.25, 0.05, 0, 0], [0.5, stride * 0.85, 0, 0], [0.75, -stride * 0.4, 0, 0], [1, -stride, 0, 0]],
        LeftLowerLeg: [[0, 0.12, 0, 0], [0.25, 0.18, 0, 0], [0.5, 0.35, 0, 0], [0.75, knee, 0, 0], [1, 0.12, 0, 0]],
        RightUpperLeg: [[0, stride * 0.85, 0, 0], [0.25, -stride * 0.4, 0, 0], [0.5, -stride, 0, 0], [0.75, 0.05, 0, 0], [1, stride * 0.85, 0, 0]],
        RightLowerLeg: [[0, 0.35, 0, 0], [0.25, knee, 0, 0], [0.5, 0.12, 0, 0], [0.75, 0.18, 0, 0], [1, 0.35, 0, 0]],
        LeftUpperArm: [[0, armSwing, 0, 0.14], [0.5, -armSwing, 0, 0.14], [1, armSwing, 0, 0.14]],
        LeftLowerArm: [[0, -0.55, 0, 0], [0.5, -0.85, 0, 0], [1, -0.55, 0, 0]],
        RightUpperArm: [[0, -armSwing, 0, -0.14], [0.5, armSwing, 0, -0.14], [1, -armSwing, 0, -0.14]],
        RightLowerArm: [[0, -0.85, 0, 0], [0.5, -0.55, 0, 0], [1, -0.85, 0, 0]]
      },
      [
        [0, 0, baseHipY - hipDrop, 0],
        [0.25, 0, baseHipY + hipDrop * 0.5, 0],
        [0.5, 0, baseHipY - hipDrop, 0],
        [0.75, 0, baseHipY + hipDrop * 0.5, 0],
        [1, 0, baseHipY - hipDrop, 0]
      ]
    );

  clips.walk = makeLocomotion('walk', 0.92, 0.48, 0.72, 0.36, 0.06, 0.025);
  clips.run = makeLocomotion('run', 0.62, 0.75, 1.05, 0.62, 0.14, 0.045);
  clips.sprint = makeLocomotion('sprint', 0.46, 0.95, 1.28, 0.88, 0.24, 0.065);

  clips.jump = buildClip(
    'jump',
    0.6,
    {
      Spine: [[0, 0.15, 0, 0], [1, 0.15, 0, 0]],
      LeftUpperLeg: [[0, -0.65, 0, 0], [1, -0.45, 0, 0]],
      LeftLowerLeg: [[0, 1.05, 0, 0], [1, 0.75, 0, 0]],
      RightUpperLeg: [[0, -0.25, 0, 0], [1, -0.15, 0, 0]],
      RightLowerLeg: [[0, 0.65, 0, 0], [1, 0.45, 0, 0]],
      LeftUpperArm: [[0, -0.4, 0, 0.45], [1, -0.2, 0, 0.4]],
      RightUpperArm: [[0, -0.5, 0, -0.35], [1, -0.3, 0, -0.3]]
    },
    [[0, 0, baseHipY + 0.05, 0], [1, 0, baseHipY + 0.02, 0]]
  );

  clips.land = buildClip(
    'land',
    0.28,
    {
      Spine: [[0, 0.28, 0, 0], [0.45, 0.34, 0, 0], [1, 0.06, 0, 0]],
      Chest: [[0, 0.16, 0, 0], [1, 0.02, 0, 0]],
      LeftUpperLeg: [[0, -0.78, 0, 0.05], [0.45, -0.88, 0, 0.06], [1, -0.08, 0, 0.02]],
      LeftLowerLeg: [[0, 1.25, 0, 0], [0.45, 1.42, 0, 0], [1, 0.12, 0, 0]],
      RightUpperLeg: [[0, -0.68, 0, -0.05], [0.45, -0.76, 0, -0.06], [1, -0.04, 0, -0.02]],
      RightLowerLeg: [[0, 1.12, 0, 0], [0.45, 1.26, 0, 0], [1, 0.12, 0, 0]],
      LeftUpperArm: [[0, 0.18, 0, 0.45], [0.45, 0.24, 0, 0.52], [1, 0.06, 0, 0.16]],
      LeftLowerArm: [[0, -0.45, 0, 0], [1, -0.24, 0, 0]],
      RightUpperArm: [[0, 0.18, 0, -0.45], [0.45, 0.24, 0, -0.52], [1, 0.06, 0, -0.16]],
      RightLowerArm: [[0, -0.45, 0, 0], [1, -0.24, 0, 0]]
    },
    [[0, 0, baseHipY - 0.18, 0], [0.4, 0, baseHipY - 0.24, 0], [1, 0, baseHipY, 0]]
  );

  clips.combatStance = buildClip(
    'combatStance',
    1.6,
    {
      Hips: [[0, 0, -0.24, 0], [0.5, 0, -0.22, 0], [1, 0, -0.24, 0]],
      Spine: [[0, 0.16, 0.10, 0], [0.5, 0.19, 0.10, 0], [1, 0.16, 0.10, 0]],
      Chest: [[0, 0.10, 0.18, 0], [0.5, 0.12, 0.16, 0], [1, 0.10, 0.18, 0]],
      Head: [[0, -0.12, -0.24, 0], [0.5, -0.14, -0.22, 0], [1, -0.12, -0.24, 0]],
      LeftUpperLeg: [[0, -0.44, 0.14, 0.08], [0.5, -0.48, 0.14, 0.08], [1, -0.44, 0.14, 0.08]],
      LeftLowerLeg: [[0, 0.62, 0, 0], [0.5, 0.68, 0, 0], [1, 0.62, 0, 0]],
      RightUpperLeg: [[0, 0.26, -0.14, -0.08], [0.5, 0.29, -0.14, -0.08], [1, 0.26, -0.14, -0.08]],
      RightLowerLeg: [[0, 0.34, 0, 0], [0.5, 0.38, 0, 0], [1, 0.34, 0, 0]],
      LeftUpperArm: [[0, -0.78, -0.18, 0.28], [0.5, -0.84, -0.18, 0.32], [1, -0.78, -0.18, 0.28]],
      LeftLowerArm: [[0, -1.05, 0, 0], [0.5, -1.12, 0, 0], [1, -1.05, 0, 0]],
      RightUpperArm: [[0, -0.86, 0.32, -0.26], [0.5, -0.92, 0.30, -0.28], [1, -0.86, 0.32, -0.26]],
      RightLowerArm: [[0, -0.92, 0, 0], [0.5, -0.96, 0, 0], [1, -0.92, 0, 0]],
      RightHand: [[0, 0.16, 0, -0.22], [1, 0.16, 0, -0.22]]
    },
    [[0, 0, baseHipY - 0.10, 0], [0.5, 0, baseHipY - 0.115, 0], [1, 0, baseHipY - 0.10, 0]]
  );

  clips.crouch = buildClip(
    'crouch',
    1.4,
    {
      Spine: [[0, 0.25, 0, 0], [0.5, 0.28, 0, 0], [1, 0.25, 0, 0]],
      LeftUpperLeg: [[0, -0.95, 0, 0.08], [1, -0.95, 0, 0.08]],
      LeftLowerLeg: [[0, 1.55, 0, 0], [1, 1.55, 0, 0]],
      RightUpperLeg: [[0, -0.75, 0, -0.08], [1, -0.75, 0, -0.08]],
      RightLowerLeg: [[0, 1.35, 0, 0], [1, 1.35, 0, 0]],
      LeftUpperArm: [[0, -0.45, 0, 0.22], [1, -0.45, 0, 0.22]],
      LeftLowerArm: [[0, -0.85, 0, 0], [1, -0.85, 0, 0]],
      RightUpperArm: [[0, -0.55, 0, -0.2], [1, -0.55, 0, -0.2]],
      RightLowerArm: [[0, -0.9, 0, 0], [1, -0.9, 0, 0]]
    },
    [[0, 0, baseHipY - 0.30, 0], [1, 0, baseHipY - 0.30, 0]]
  );

  clips.crouchWalk = buildClip(
    'crouchWalk',
    0.78,
    {
      Spine: [[0, 0.28, 0, 0], [1, 0.28, 0, 0]],
      LeftUpperLeg: [[0, -1.15, 0, 0.06], [0.5, -0.65, 0, 0.06], [1, -1.15, 0, 0.06]],
      LeftLowerLeg: [[0, 1.65, 0, 0], [0.5, 1.25, 0, 0], [1, 1.65, 0, 0]],
      RightUpperLeg: [[0, -0.65, 0, -0.06], [0.5, -1.15, 0, -0.06], [1, -0.65, 0, -0.06]],
      RightLowerLeg: [[0, 1.25, 0, 0], [0.5, 1.65, 0, 0], [1, 1.25, 0, 0]]
    },
    [[0, 0, baseHipY - 0.31, 0], [0.5, 0, baseHipY - 0.28, 0], [1, 0, baseHipY - 0.31, 0]]
  );

  clips.aim = buildClip('aim', 1.2, {
    Chest: [[0, 0.04, -0.16, 0], [1, 0.04, -0.16, 0]],
    Head: [[0, 0.0, 0.14, 0], [1, 0.0, 0.14, 0]],
    RightUpperArm: [[0, -1.42, 0.08, -0.06], [1, -1.42, 0.08, -0.06]],
    RightLowerArm: [[0, -0.28, 0, 0], [1, -0.28, 0, 0]],
    RightHand: [[0, 0.13, 0, 0], [1, 0.13, 0, 0]],
    LeftUpperArm: [[0, -1.16, -0.46, 0.12], [1, -1.16, -0.46, 0.12]],
    LeftLowerArm: [[0, -0.82, 0, 0], [1, -0.82, 0, 0]]
  });

  clips.shoot = buildClip('shoot', 0.18, {
    Chest: [[0, 0.02, -0.16, 0], [0.35, -0.07, -0.16, 0], [1, 0.04, -0.16, 0]],
    RightUpperArm: [[0, -1.42, 0.08, -0.06], [0.35, -1.56, 0.08, -0.06], [1, -1.42, 0.08, -0.06]],
    RightLowerArm: [[0, -0.28, 0, 0], [0.35, -0.42, 0, 0], [1, -0.28, 0, 0]],
    RightHand: [[0, 0.13, 0, 0], [0.35, 0.22, 0, 0], [1, 0.13, 0, 0]],
    LeftUpperArm: [[0, -1.16, -0.46, 0.12], [0.35, -1.28, -0.46, 0.12], [1, -1.16, -0.46, 0.12]]
  });

  clips.reload = buildClip('reload', 1.35, {
    Chest: [[0, 0.12, 0.1, 0], [0.5, 0.18, 0.16, 0], [1, 0.12, 0.1, 0]],
    RightUpperArm: [[0, -0.95, 0.22, -0.15], [0.5, -1.02, 0.26, -0.12], [1, -0.95, 0.22, -0.15]],
    RightLowerArm: [[0, -1.05, 0, 0], [0.5, -0.92, 0, 0], [1, -1.05, 0, 0]],
    RightHand: [[0, 0.12, 0, 0.42], [0.5, 0.12, 0, 0.48], [1, 0.12, 0, 0.42]],
    LeftUpperArm: [[0, -0.45, -0.2, 0.15], [0.5, -1.05, -0.35, 0.1], [0.8, -0.78, -0.28, 0.1], [1, -0.92, -0.3, 0.1]],
    LeftLowerArm: [[0, -0.45, 0, 0], [0.5, -1.22, 0, 0], [1, -0.85, 0, 0]]
  });

  clips.melee = buildClip(
    'melee',
    0.42,
    {
      Hips: [[0, 0, -0.26, 0], [0.42, 0.08, 0.22, 0], [1, 0, -0.18, 0]],
      Spine: [[0, 0.12, 0.15, 0], [0.42, 0.28, -0.22, 0], [1, 0.12, 0.06, 0]],
      Chest: [[0, 0.08, 0.56, 0], [0.42, 0.22, -0.72, 0], [1, 0.06, 0.08, 0]],
      RightUpperArm: [[0, -0.92, 0.78, -0.72], [0.42, -1.56, -0.66, -0.28], [1, -0.78, 0.22, -0.22]],
      RightLowerArm: [[0, -0.82, 0, 0], [0.42, -0.16, 0, 0], [1, -0.82, 0, 0]],
      RightHand: [[0, 0.18, 0, -0.28], [0.42, 0.42, 0, 0.18], [1, 0.14, 0, -0.16]],
      LeftUpperArm: [[0, -0.46, 0, 0.48], [0.42, 0.28, 0, 0.44], [1, -0.62, -0.15, 0.26]]
    },
    [[0, 0, baseHipY - 0.08, 0], [0.42, 0, baseHipY - 0.13, 0], [1, 0, baseHipY - 0.08, 0]]
  );

  clips.dodge = buildClip(
    'dodge',
    0.52,
    {
      Hips: [[0, 0, 0, 0], [0.5, 0.55, 0, 0], [1, 0, 0, 0]],
      Spine: [[0, 0.4, 0, 0], [0.5, 0.85, 0, 0], [1, 0.15, 0, 0]],
      LeftUpperLeg: [[0, -0.8, 0, 0], [0.5, -1.2, 0, 0], [1, -0.15, 0, 0]],
      LeftLowerLeg: [[0, 1.3, 0, 0], [0.5, 1.7, 0, 0], [1, 0.2, 0, 0]],
      RightUpperLeg: [[0, -0.5, 0, 0], [0.5, -1.1, 0, 0], [1, -0.15, 0, 0]],
      RightLowerLeg: [[0, 1.1, 0, 0], [0.5, 1.6, 0, 0], [1, 0.2, 0, 0]],
      LeftUpperArm: [[0, -0.8, 0, 0.4], [0.5, -1.4, 0, 0.3], [1, -0.2, 0, 0.2]],
      RightUpperArm: [[0, -0.8, 0, -0.4], [0.5, -1.4, 0, -0.3], [1, -0.2, 0, -0.2]]
    },
    [[0, 0, baseHipY - 0.28, 0], [0.5, 0, baseHipY - 0.42, 0], [1, 0, baseHipY, 0]]
  );

  clips.hit = buildClip('hit', 0.36, {
    Spine: [[0, -0.22, 0.16, 0], [0.4, -0.34, -0.14, 0], [1, 0, 0, 0]],
    Chest: [[0, -0.18, 0.12, 0], [0.4, -0.24, -0.1, 0], [1, 0, 0, 0]],
    Head: [[0, -0.28, -0.08, 0], [0.4, -0.32, 0.08, 0], [1, 0, 0, 0]],
    LeftUpperArm: [[0, 0.24, 0, 0.56], [0.4, 0.32, 0, 0.65], [1, 0, 0, 0.15]],
    RightUpperArm: [[0, 0.24, 0, -0.56], [0.4, 0.32, 0, -0.65], [1, 0, 0, -0.15]]
  });

  clips.death = buildClip(
    'death',
    0.9,
    {
      Hips: [[0, 0, 0, 0], [0.5, -0.75, 0, 0.15], [1, -1.52, 0, 0.2]],
      Spine: [[0, 0.1, 0, 0], [1, -0.25, 0.15, 0]],
      LeftUpperLeg: [[0, -0.1, 0, 0.1], [1, 0.15, 0, 0.22]],
      RightUpperLeg: [[0, -0.1, 0, -0.1], [1, -0.1, 0, -0.18]],
      LeftUpperArm: [[0, -0.2, 0, 0.3], [1, 0.2, 0, 1.1]],
      RightUpperArm: [[0, -0.2, 0, -0.3], [1, 0.3, 0, -1.0]]
    },
    [[0, 0, baseHipY, 0], [0.5, 0, 0.48, 0], [1, 0, 0.16, 0]]
  );

  return clips;
}

export const SHARED_HUMANOID_CLIPS = createHumanoidAnimationClips(0.94);

export class CharacterAnimator {
  public mixer: THREE.AnimationMixer;
  public actions: Record<string, THREE.AnimationAction> = {};
  public current = 'idle';

  constructor(rig: HumanoidRig, customClips: Record<string, THREE.AnimationClip> | null = null) {
    this.mixer = new THREE.AnimationMixer(rig.root);
    const clipSet = customClips || SHARED_HUMANOID_CLIPS;
    for (const [key, clip] of Object.entries(clipSet)) {
      const act = this.mixer.clipAction(clip);
      if (
        key === 'death' ||
        key === 'jump' ||
        key === 'land' ||
        key === 'melee' ||
        key === 'reload' ||
        key === 'dodge' ||
        key === 'hit' ||
        key === 'shoot' ||
        key === 'awaken' ||
        key === 'ability' ||
        key === 'heal'
      ) {
        act.setLoop(THREE.LoopOnce, 1);
        act.clampWhenFinished = key === 'death' || key === 'awaken';
      }
      this.actions[key] = act;
    }
    if (this.actions.idle) this.actions.idle.play();
  }

  public play(name: string, fade = 0.16, forceRestart = false): void {
    const next = this.actions[name] || this.actions.idle;
    if (!next) return;
    if (this.current === name && !forceRestart) return;
    const prev = this.actions[this.current];
    if (prev && prev !== next) {
      next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      prev.crossFadeTo(next, fade, true);
    } else {
      next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    }
    this.current = name;
  }

  public update(dt: number): void {
    this.mixer.update(dt);
  }
}
