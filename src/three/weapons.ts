import * as THREE from 'three';
import type { WeaponId } from '../types/game';

export interface WeaponMeshObject extends THREE.Group {
  userData: {
    muzzleLocal: THREE.Vector3;
    muzzleFlash: THREE.Mesh;
  };
}

export function createWeaponMesh(weaponId: WeaponId): WeaponMeshObject {
  const g = new THREE.Group() as WeaponMeshObject;
  const gunMetal = new THREE.MeshStandardMaterial({ color: 0x262d38, metalness: 0.85, roughness: 0.24 });
  const darkPolymer = new THREE.MeshStandardMaterial({ color: 0x13161c, roughness: 0.68, metalness: 0.14 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x613922, roughness: 0.56 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xdbe6f2, metalness: 0.94, roughness: 0.12 });

  const muzzleLocal = new THREE.Vector3(0, 0.04, 0.32);

  if (weaponId === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.038, 0.20), gunMetal);
    slide.position.set(0, 0.044, 0.065);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.098, 0.040), darkPolymer);
    grip.position.set(0, -0.008, 0.0);
    grip.rotation.x = 0.20;
    const sight = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.01, 0.016),
      new THREE.MeshBasicMaterial({ color: 0x38f29a })
    );
    sight.position.set(0, 0.066, 0.145);
    g.add(slide, grip, sight);
    muzzleLocal.set(0, 0.048, 0.175);
  } else if (weaponId === 'shotgun') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.088, 0.042), woodMat);
    grip.position.set(0, -0.005, 0.0);
    grip.rotation.x = 0.26;
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.060, 0.22), gunMetal);
    rec.position.set(0, 0.036, 0.12);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.50, 10), gunMetal);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.052, 0.44);
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 10), woodMat);
    pump.rotation.x = Math.PI * 0.5;
    pump.position.set(0, 0.018, 0.36);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.082, 0.17), woodMat);
    stock.position.set(0, 0.012, -0.075);
    stock.rotation.x = 0.12;
    g.add(grip, rec, barrel, pump, stock);
    muzzleLocal.set(0, 0.052, 0.69);
  } else if (weaponId === 'ar') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.090, 0.038), darkPolymer);
    grip.position.set(0, -0.008, 0.0);
    grip.rotation.x = 0.24;
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.064, 0.27), gunMetal);
    rec.position.set(0, 0.038, 0.09);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.40, 10), gunMetal);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.052, 0.39);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.048, 0.20), darkPolymer);
    handguard.position.set(0, 0.038, 0.29);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.155, 0.052), darkPolymer);
    mag.position.set(0, -0.058, 0.14);
    mag.rotation.x = -0.24;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.078, 0.17), darkPolymer);
    stock.position.set(0, 0.022, -0.115);
    g.add(grip, rec, barrel, handguard, mag, stock);
    muzzleLocal.set(0, 0.052, 0.60);
  } else if (weaponId === 'sniper') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.090, 0.040), darkPolymer);
    grip.position.set(0, -0.008, 0.0);
    grip.rotation.x = 0.22;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.060, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x354736, roughness: 0.52 })
    );
    body.position.set(0, 0.030, 0.15);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.62, 12), gunMetal);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.050, 0.58);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.25, 12), gunMetal);
    scope.rotation.x = Math.PI * 0.5;
    scope.position.set(0, 0.092, 0.13);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.088, 0.18), darkPolymer);
    stock.position.set(0, 0.012, -0.12);
    g.add(grip, body, barrel, scope, stock);
    muzzleLocal.set(0, 0.050, 0.89);
  } else if (weaponId === 'pipe') {
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x7b8591, metalness: 0.82, roughness: 0.42 });
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.021, 0.22, 10), darkPolymer);
    grip.rotation.x = Math.PI * 0.5;
    grip.position.set(0, 0, 0.04);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.64, 12), pipeMat);
    shaft.rotation.x = Math.PI * 0.5;
    shaft.position.set(0, 0, 0.36);
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.055, 12), pipeMat);
    flange.rotation.x = Math.PI * 0.5;
    flange.position.set(0, 0, 0.66);
    g.add(grip, shaft, flange);
    muzzleLocal.set(0, 0, 0.69);
  } else if (weaponId === 'knife') {
    // Sleek Ren Hunter Blade: contoured wrapped grip + angled crossguard + beveled dark-titanium tanto blade + cyan fuller
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.135, 12), darkPolymer);
    hilt.rotation.x = Math.PI * 0.5;
    hilt.position.set(0, 0, -0.005);

    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.013, 0.022, 10), gunMetal);
    pommel.rotation.x = Math.PI * 0.5;
    pommel.position.set(0, 0, -0.075);

    const guardShape = new THREE.Shape();
    guardShape.moveTo(-0.012, -0.028);
    guardShape.lineTo(0.012, -0.028);
    guardShape.lineTo(0.014, 0.032);
    guardShape.lineTo(-0.014, 0.032);
    guardShape.closePath();
    const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.002,
      bevelThickness: 0.002
    });
    guardGeo.center();
    const guard = new THREE.Mesh(guardGeo, gunMetal);
    guard.position.set(0, 0.002, 0.068);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0.0, -0.014);
    bladeShape.lineTo(0.24, -0.012);
    bladeShape.lineTo(0.305, 0.004);
    bladeShape.lineTo(0.23, 0.022);
    bladeShape.lineTo(0.0, 0.018);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.0045,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.0018,
      bevelThickness: 0.0015
    });
    bladeGeo.center();
    bladeGeo.rotateY(-Math.PI * 0.5);
    const bladeSpine = new THREE.Mesh(bladeGeo, new THREE.MeshStandardMaterial({ color: 0x262f3e, metalness: 0.88, roughness: 0.22 }));
    bladeSpine.position.set(0, 0.003, 0.225);

    const edgeStrip = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.235, 6), bladeMat);
    edgeStrip.rotation.x = Math.PI * 0.5;
    edgeStrip.position.set(0, 0.019, 0.195);

    const cyanFuller = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0014, 0.0014, 0.175, 6),
      new THREE.MeshBasicMaterial({ color: 0x38e8ff })
    );
    cyanFuller.rotation.x = Math.PI * 0.5;
    cyanFuller.position.set(0, 0.004, 0.19);

    g.add(hilt, pommel, guard, bladeSpine, edgeStrip, cyanFuller);
    muzzleLocal.set(0, 0, 0.37);
  } else if (weaponId === 'katana') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.24, 10), darkPolymer);
    hilt.rotation.x = Math.PI * 0.5;
    hilt.position.set(0, 0, -0.02);
    const guard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.01, 14),
      new THREE.MeshStandardMaterial({ color: 0xc9a043, metalness: 0.85, roughness: 0.22 })
    );
    guard.rotation.x = Math.PI * 0.5;
    guard.position.set(0, 0, 0.10);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.028, 0.82), bladeMat);
    blade.position.set(0, 0.005, 0.51);
    const edgeGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.004, 0.008, 0.80),
      new THREE.MeshBasicMaterial({ color: 0x38e8ff })
    );
    edgeGlow.position.set(0, 0.021, 0.51);
    g.add(hilt, guard, blade, edgeGlow);
    muzzleLocal.set(0, 0, 0.91);
  }

  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.08, 0),
    new THREE.MeshBasicMaterial({ color: 0xffd275, transparent: true, opacity: 0.92 })
  );
  muzzleFlash.position.copy(muzzleLocal);
  muzzleFlash.visible = false;
  g.add(muzzleFlash);
  g.userData = { muzzleLocal, muzzleFlash };
  return g;
}
