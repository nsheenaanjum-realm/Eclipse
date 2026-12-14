import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  hospitalTileMap: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  steelGrateMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  renJacketMap: THREE.CanvasTexture;
  renJacketBump: THREE.CanvasTexture;
  renPantsCargoMap: THREE.CanvasTexture;
  renLeatherBump: THREE.CanvasTexture;
  renBootLaceMap: THREE.CanvasTexture;
  renBootLaceBump: THREE.CanvasTexture;
  ecgMonitorMap: THREE.CanvasTexture;
  triageScreenMap: THREE.CanvasTexture;
  hospitalCabinetMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function drawHunterStarEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  alpha = 0.92
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = `rgba(226, 234, 245, ${alpha})`;
  ctx.fillStyle = `rgba(218, 228, 240, ${alpha})`;

  // Outer subtle compass ring
  ctx.lineWidth = Math.max(1.5, radius * 0.075);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.58, 0, Math.PI * 2);
  ctx.stroke();

  // Primary 4 sharp compass points (N, S, E, W)
  const drawPoint = (angle: number, len: number, width: number) => {
    ctx.save();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(width, 0);
    ctx.lineTo(0, len * 0.18);
    ctx.lineTo(-width, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  for (let i = 0; i < 4; i++) {
    drawPoint((i * Math.PI) / 2, radius, radius * 0.16);
  }
  // Diagonal 4 secondary star rays
  for (let i = 0; i < 4; i++) {
    drawPoint((i * Math.PI) / 2 + Math.PI / 4, radius * 0.68, radius * 0.095);
  }

  // Center core diamond
  ctx.fillStyle = '#181c24';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(235, 242, 250, ${alpha})`;
  ctx.lineWidth = Math.max(1, radius * 0.06);
  ctx.stroke();
  ctx.restore();
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Wet City Asphalt Color + Roughness Puddle Map
  const [asphC, asphCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#1b212b';
  asphCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 24);
    asphCtx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
    asphCtx.fillRect(x, y, 2, 2);
  }
  // Subtle damp rain puddles
  for (let p = 0; p < 12; p++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const r = 32 + Math.random() * 68;
    const grad = asphCtx.createRadialGradient(px, py, 2, px, py, r);
    grad.addColorStop(0, 'rgba(10, 14, 22, 0.55)');
    grad.addColorStop(1, 'rgba(27, 33, 43, 0)');
    asphCtx.fillStyle = grad;
    asphCtx.beginPath();
    asphCtx.arc(px, py, r, 0, Math.PI * 2);
    asphCtx.fill();
  }
  const asphaltMap = new THREE.CanvasTexture(asphC);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.repeat.set(16, 16);
  asphaltMap.anisotropy = aniso;

  const [rC, rCtx] = makeCanvas(512, 512);
  rCtx.fillStyle = '#b8b8b8';
  rCtx.fillRect(0, 0, 512, 512);
  for (let p = 0; p < 14; p++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const r = 30 + Math.random() * 72;
    const grad = rCtx.createRadialGradient(px, py, 2, px, py, r);
    grad.addColorStop(0, '#222222'); // mirror-like wet puddle
    grad.addColorStop(1, 'rgba(184,184,184,0)');
    rCtx.fillStyle = grad;
    rCtx.beginPath();
    rCtx.arc(px, py, r, 0, Math.PI * 2);
    rCtx.fill();
  }
  const asphaltRoughness = new THREE.CanvasTexture(rC);
  asphaltRoughness.wrapS = THREE.RepeatWrapping;
  asphaltRoughness.wrapT = THREE.RepeatWrapping;
  asphaltRoughness.repeat.set(16, 16);
  asphaltRoughness.anisotropy = aniso;

  // 2. Hospital Tile Floor
  const [tileC, tileCtx] = makeCanvas(256, 256);
  tileCtx.fillStyle = '#90a4b6';
  tileCtx.fillRect(0, 0, 256, 256);
  tileCtx.strokeStyle = '#627688';
  tileCtx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    tileCtx.beginPath();
    tileCtx.moveTo(i, 0);
    tileCtx.lineTo(i, 256);
    tileCtx.stroke();
    tileCtx.beginPath();
    tileCtx.moveTo(0, i);
    tileCtx.lineTo(256, i);
    tileCtx.stroke();
  }
  for (let s = 0; s < 180; s++) {
    tileCtx.fillStyle = 'rgba(40, 52, 64, 0.08)';
    tileCtx.fillRect(Math.random() * 256, Math.random() * 256, 8, 8);
  }
  const hospitalTileMap = new THREE.CanvasTexture(tileC);
  hospitalTileMap.colorSpace = THREE.SRGBColorSpace;
  hospitalTileMap.wrapS = THREE.RepeatWrapping;
  hospitalTileMap.wrapT = THREE.RepeatWrapping;
  hospitalTileMap.repeat.set(6, 6);
  hospitalTileMap.anisotropy = aniso;

  // 3. Weathered Urban Concrete
  const [concC, concCtx] = makeCanvas(256, 256);
  concCtx.fillStyle = '#475363';
  concCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const shade = 58 + Math.floor(Math.random() * 34);
    concCtx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 14})`;
    concCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  concCtx.strokeStyle = 'rgba(20, 26, 34, 0.35)';
  concCtx.lineWidth = 2;
  concCtx.strokeRect(1, 1, 254, 126);
  concCtx.strokeRect(1, 129, 254, 126);
  const concreteMap = new THREE.CanvasTexture(concC);
  concreteMap.colorSpace = THREE.SRGBColorSpace;
  concreteMap.wrapS = THREE.RepeatWrapping;
  concreteMap.wrapT = THREE.RepeatWrapping;
  concreteMap.repeat.set(3, 2);
  concreteMap.anisotropy = aniso;

  // 4. Industrial Steel Grate (Staircases)
  const [grateC, grateCtx] = makeCanvas(128, 128);
  grateCtx.fillStyle = '#3d4859';
  grateCtx.fillRect(0, 0, 128, 128);
  grateCtx.strokeStyle = '#6c7c92';
  grateCtx.lineWidth = 3;
  for (let i = 0; i <= 128; i += 16) {
    grateCtx.beginPath();
    grateCtx.moveTo(i, 0);
    grateCtx.lineTo(i, 128);
    grateCtx.stroke();
    grateCtx.beginPath();
    grateCtx.moveTo(0, i);
    grateCtx.lineTo(128, i);
    grateCtx.stroke();
  }
  const steelGrateMap = new THREE.CanvasTexture(grateC);
  steelGrateMap.colorSpace = THREE.SRGBColorSpace;
  steelGrateMap.wrapS = THREE.RepeatWrapping;
  steelGrateMap.wrapT = THREE.RepeatWrapping;
  steelGrateMap.anisotropy = aniso;

  // 5. Contact Shadow Radial Texture
  const [shadC, shadCtx] = makeCanvas(128, 128);
  const sGrad = shadCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  sGrad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  sGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0.25)');
  sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shadCtx.fillStyle = sGrad;
  shadCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shadC);

  // 6. Ren Hunter Hoodie Jacket + Inner Black Mock-Neck Shirt Map
  // Torso UV layout (with ang = (u - 0.5) * 2*PI):
  // u = 0.5 is dead FRONT (+Z); u = 0.0 / 1.0 is dead BACK (-Z);
  // u = 0.65 is Ren's LEFT chest (+X), u = 0.35 is Ren's RIGHT chest (-X).
  // v = 0 is bottom of torso (hips), v = 1 is top of neck (Note: Canvas y = (1 - v) * 512).
  const [jC, jCtx] = makeCanvas(512, 512);
  jCtx.fillStyle = '#1c2029';
  jCtx.fillRect(0, 0, 512, 512);

  // Subtle dark tactical fabric grain + folds
  for (let i = 0; i < 4200; i++) {
    const shade = 24 + Math.floor(Math.random() * 14);
    jCtx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 7})`;
    jCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Vertical fabric panel shading & seams
  jCtx.strokeStyle = 'rgba(10, 12, 18, 0.72)';
  jCtx.lineWidth = 2;
  for (const sx of [96, 172, 340, 416]) {
    jCtx.beginPath();
    jCtx.moveTo(sx, 80);
    jCtx.lineTo(sx, 490);
    jCtx.stroke();
  }
  // Ribbed jacket hem band at waist
  jCtx.fillStyle = '#151820';
  jCtx.fillRect(0, 446, 512, 46);
  jCtx.strokeStyle = '#2d3340';
  jCtx.lineWidth = 1.5;
  for (let rx = 4; rx < 512; rx += 8) {
    jCtx.beginPath();
    jCtx.moveTo(rx, 450);
    jCtx.lineTo(rx, 490);
    jCtx.stroke();
  }

  // Front open jacket center revealing solid black mock-neck undershirt (u = 0.42..0.58 -> x = 215..297)
  jCtx.fillStyle = '#12141a';
  jCtx.fillRect(216, 42, 80, 448);
  // Subtle mock-neck horizontal knit ribs near top chest/neck (y = 32..120)
  jCtx.fillStyle = '#151820';
  jCtx.fillRect(0, 0, 512, 92);
  jCtx.strokeStyle = 'rgba(42, 48, 60, 0.38)';
  jCtx.lineWidth = 1;
  for (let y = 18; y < 95; y += 7) {
    jCtx.beginPath();
    jCtx.moveTo(205, y);
    jCtx.lineTo(307, y);
    jCtx.stroke();
  }

  // Front silver zipper trim along both open jacket edges (x ≈ 215 and 297)
  for (const zx of [214, 296]) {
    jCtx.fillStyle = '#38404f';
    jCtx.fillRect(zx - 3, 98, 6, 388);
    jCtx.fillStyle = '#8b96ab';
    for (let zy = 104; zy < 480; zy += 7) {
      jCtx.fillRect(zx - 1.5, zy, 3, 3);
    }
  }

  // Left chest Hunter Star-Compass Emblem (u ≈ 0.64 -> x ≈ 328, upper chest v ≈ 0.65 -> y ≈ 178)
  drawHunterStarEmblem(jCtx, 332, 182, 22, 0.94);

  // Upper Back large Hunter Star-Compass Emblem (split cleanly across u = 0 and u = 1 so it centers on -Z back!)
  drawHunterStarEmblem(jCtx, 0, 210, 46, 0.95);
  drawHunterStarEmblem(jCtx, 512, 210, 46, 0.95);

  // Subtle vertical back harness strap seams flanking the back emblem
  jCtx.fillStyle = '#13161d';
  jCtx.fillRect(36, 95, 16, 355);
  jCtx.fillRect(460, 95, 16, 355);

  const renJacketMap = new THREE.CanvasTexture(jC);
  renJacketMap.colorSpace = THREE.SRGBColorSpace;
  renJacketMap.wrapS = THREE.RepeatWrapping;
  renJacketMap.wrapT = THREE.ClampToEdgeWrapping;
  renJacketMap.anisotropy = aniso;

  // Jacket bump map (fabric weave + seams + zipper teeth)
  const [jbC, jbCtx] = makeCanvas(256, 256);
  jbCtx.fillStyle = '#808080';
  jbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const v = 110 + Math.floor(Math.random() * 38);
    jbCtx.fillStyle = `rgb(${v},${v},${v})`;
    jbCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  jbCtx.strokeStyle = '#555555';
  jbCtx.lineWidth = 2;
  jbCtx.strokeRect(106, 48, 44, 195);
  const renJacketBump = new THREE.CanvasTexture(jbC);
  renJacketBump.wrapS = THREE.RepeatWrapping;
  renJacketBump.wrapT = THREE.ClampToEdgeWrapping;
  renJacketBump.anisotropy = aniso;

  // 7. Ren Tactical Cargo Pants Map + Leather Micro-Grain Bump
  const [pC, pCtx] = makeCanvas(256, 256);
  pCtx.fillStyle = '#181c24';
  pCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2800; i++) {
    const v = 20 + Math.floor(Math.random() * 14);
    pCtx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 6})`;
    pCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Articulated knee pleats & seam lines
  pCtx.strokeStyle = 'rgba(48, 56, 70, 0.45)';
  pCtx.lineWidth = 2;
  pCtx.beginPath();
  pCtx.moveTo(0, 148);
  pCtx.lineTo(256, 148);
  pCtx.moveTo(0, 162);
  pCtx.lineTo(256, 162);
  pCtx.stroke();
  pCtx.strokeStyle = 'rgba(10, 12, 16, 0.7)';
  pCtx.beginPath();
  pCtx.moveTo(64, 0);
  pCtx.lineTo(64, 256);
  pCtx.moveTo(192, 0);
  pCtx.lineTo(192, 256);
  pCtx.stroke();

  const renPantsCargoMap = new THREE.CanvasTexture(pC);
  renPantsCargoMap.colorSpace = THREE.SRGBColorSpace;
  renPantsCargoMap.wrapS = THREE.RepeatWrapping;
  renPantsCargoMap.wrapT = THREE.RepeatWrapping;
  renPantsCargoMap.anisotropy = aniso;

  const [lBumpC, lBumpCtx] = makeCanvas(256, 256);
  lBumpCtx.fillStyle = '#808080';
  lBumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const v = 104 + Math.floor(Math.random() * 48);
    lBumpCtx.fillStyle = `rgb(${v},${v},${v})`;
    lBumpCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const renLeatherBump = new THREE.CanvasTexture(lBumpC);
  renLeatherBump.wrapS = THREE.RepeatWrapping;
  renLeatherBump.wrapT = THREE.RepeatWrapping;
  renLeatherBump.anisotropy = aniso;

  // 8. Tall Combat Boot Lace + Eyelets Map & Bump (u = 0.5 is dead front +Z when phiStart = -Math.PI)
  const [bC, bCtx] = makeCanvas(256, 256);
  bCtx.fillStyle = '#161920';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = 18 + Math.floor(Math.random() * 14);
    bCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    bCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Recessed center tongue strip
  bCtx.fillStyle = '#0f1217';
  bCtx.fillRect(108, 12, 40, 232);
  // Leather eyestay borders
  bCtx.strokeStyle = '#333b4a';
  bCtx.lineWidth = 2;
  bCtx.strokeRect(106, 12, 44, 232);

  // Criss-cross laces + metallic silver eyelets
  const [bbC, bbCtx] = makeCanvas(256, 256);
  bbCtx.fillStyle = '#787878';
  bbCtx.fillRect(0, 0, 256, 256);
  bbCtx.fillStyle = '#505050';
  bbCtx.fillRect(108, 12, 40, 232);

  const eyeletRows = 9;
  for (let r = 0; r < eyeletRows; r++) {
    const y = 26 + r * 24;
    if (r < eyeletRows - 1) {
      const yNext = 26 + (r + 1) * 24;
      bCtx.strokeStyle = '#2c323e';
      bCtx.lineWidth = 4;
      bCtx.beginPath();
      bCtx.moveTo(114, y);
      bCtx.lineTo(142, yNext);
      bCtx.moveTo(142, y);
      bCtx.lineTo(114, yNext);
      bCtx.stroke();

      bbCtx.strokeStyle = '#d4d4d4';
      bbCtx.lineWidth = 4;
      bbCtx.beginPath();
      bbCtx.moveTo(114, y);
      bbCtx.lineTo(142, yNext);
      bbCtx.moveTo(142, y);
      bbCtx.lineTo(114, yNext);
      bbCtx.stroke();
    }
    for (const ex of [112, 144]) {
      bCtx.fillStyle = '#9aa8bd';
      bCtx.beginPath();
      bCtx.arc(ex, y, 4, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.fillStyle = '#0c0e12';
      bCtx.beginPath();
      bCtx.arc(ex, y, 1.8, 0, Math.PI * 2);
      bCtx.fill();

      bbCtx.fillStyle = '#ffffff';
      bbCtx.beginPath();
      bbCtx.arc(ex, y, 4.2, 0, Math.PI * 2);
      bbCtx.fill();
    }
  }
  const renBootLaceMap = new THREE.CanvasTexture(bC);
  renBootLaceMap.colorSpace = THREE.SRGBColorSpace;
  renBootLaceMap.anisotropy = aniso;

  const renBootLaceBump = new THREE.CanvasTexture(bbC);
  renBootLaceBump.anisotropy = aniso;

  // 9. Clinical Patient ECG Vital Monitor Screen Texture
  const [ecgC, ecgCtx] = makeCanvas(256, 192);
  ecgCtx.fillStyle = '#07131a';
  ecgCtx.fillRect(0, 0, 256, 192);
  ecgCtx.strokeStyle = 'rgba(38, 232, 164, 0.14)';
  ecgCtx.lineWidth = 1;
  for (let gx = 0; gx < 256; gx += 16) {
    ecgCtx.beginPath(); ecgCtx.moveTo(gx, 0); ecgCtx.lineTo(gx, 192); ecgCtx.stroke();
  }
  for (let gy = 0; gy < 192; gy += 16) {
    ecgCtx.beginPath(); ecgCtx.moveTo(0, gy); ecgCtx.lineTo(256, gy); ecgCtx.stroke();
  }
  // ECG P-QRS-T heartbeat trace
  ecgCtx.strokeStyle = '#2cf2a2';
  ecgCtx.lineWidth = 2.5;
  ecgCtx.beginPath();
  ecgCtx.moveTo(8, 62);
  ecgCtx.lineTo(44, 62); ecgCtx.lineTo(52, 54); ecgCtx.lineTo(60, 62);
  ecgCtx.lineTo(68, 68); ecgCtx.lineTo(75, 22); ecgCtx.lineTo(82, 82); ecgCtx.lineTo(90, 62);
  ecgCtx.lineTo(106, 52); ecgCtx.lineTo(118, 62);
  ecgCtx.lineTo(148, 62); ecgCtx.lineTo(156, 55); ecgCtx.lineTo(164, 62);
  ecgCtx.lineTo(170, 68); ecgCtx.lineTo(177, 24); ecgCtx.lineTo(184, 80); ecgCtx.lineTo(192, 62);
  ecgCtx.lineTo(248, 62);
  ecgCtx.stroke();
  // SpO2 cyan wave
  ecgCtx.strokeStyle = '#38e8ff';
  ecgCtx.lineWidth = 2;
  ecgCtx.beginPath();
  for (let x = 8; x <= 248; x += 4) {
    const y = 122 + Math.sin(x * 0.08) * 10 + Math.sin(x * 0.16) * 4;
    if (x === 8) ecgCtx.moveTo(x, y);
    else ecgCtx.lineTo(x, y);
  }
  ecgCtx.stroke();
  ecgCtx.fillStyle = '#2cf2a2';
  ecgCtx.font = 'bold 22px monospace';
  ecgCtx.fillText('HR 78', 14, 24);
  ecgCtx.fillStyle = '#38e8ff';
  ecgCtx.font = 'bold 18px monospace';
  ecgCtx.fillText('SpO2 98%', 14, 166);
  ecgCtx.fillStyle = '#f5b942';
  ecgCtx.fillText('120/78', 156, 166);
  const ecgMonitorMap = new THREE.CanvasTexture(ecgC);
  ecgMonitorMap.colorSpace = THREE.SRGBColorSpace;
  ecgMonitorMap.anisotropy = aniso;

  // 10. Hospital Triage Reception Screen Texture
  const [trC, trCtx] = makeCanvas(256, 160);
  trCtx.fillStyle = '#081829';
  trCtx.fillRect(0, 0, 256, 160);
  trCtx.fillStyle = '#0e2d47';
  trCtx.fillRect(8, 8, 240, 26);
  trCtx.fillStyle = '#5eead4';
  trCtx.font = 'bold 13px sans-serif';
  trCtx.fillText('KUROKAWA GENERAL · WARD 302', 16, 25);
  for (let row = 0; row < 4; row++) {
    const ry = 44 + row * 26;
    trCtx.fillStyle = 'rgba(56, 232, 255, 0.12)';
    trCtx.fillRect(10, ry, 236, 20);
    trCtx.fillStyle = row === 0 ? '#38f29a' : '#7dd3fc';
    trCtx.fillRect(14, ry + 5, 10, 10);
    trCtx.fillStyle = '#e2e8f0';
    trCtx.font = '11px monospace';
    trCtx.fillText(`BED 30${row + 1} · ${row === 0 ? 'AWAKENED' : 'STABLE'}`, 32, ry + 14);
  }
  const triageScreenMap = new THREE.CanvasTexture(trC);
  triageScreenMap.colorSpace = THREE.SRGBColorSpace;
  triageScreenMap.anisotropy = aniso;

  // 11. Hospital Medical Cabinet Glazed Front Texture
  const [cabC, cabCtx] = makeCanvas(256, 256);
  cabCtx.fillStyle = '#d4dee8';
  cabCtx.fillRect(0, 0, 256, 256);
  cabCtx.fillStyle = '#243a4d';
  cabCtx.fillRect(18, 16, 100, 128);
  cabCtx.fillRect(138, 16, 100, 128);
  for (const sx of [24, 144]) {
    cabCtx.fillStyle = '#8cb2c9';
    cabCtx.fillRect(sx, 56, 88, 4);
    cabCtx.fillRect(sx, 98, 88, 4);
    for (let b = 0; b < 4; b++) {
      cabCtx.fillStyle = b % 2 === 0 ? '#38e8ff' : '#38f29a';
      cabCtx.fillRect(sx + 10 + b * 20, 34, 10, 20);
      cabCtx.fillStyle = '#f8fafc';
      cabCtx.fillRect(sx + 12 + b * 20, 74, 12, 22);
    }
  }
  cabCtx.strokeStyle = '#6c8094';
  cabCtx.lineWidth = 3;
  cabCtx.strokeRect(18, 156, 220, 40);
  cabCtx.strokeRect(18, 204, 220, 40);
  cabCtx.fillStyle = '#5a6d80';
  cabCtx.fillRect(108, 173, 40, 6);
  cabCtx.fillRect(108, 221, 40, 6);
  const hospitalCabinetMap = new THREE.CanvasTexture(cabC);
  hospitalCabinetMap.colorSpace = THREE.SRGBColorSpace;
  hospitalCabinetMap.anisotropy = aniso;

  return {
    asphaltMap,
    asphaltRoughness,
    hospitalTileMap,
    concreteMap,
    steelGrateMap,
    contactShadowMap,
    renJacketMap,
    renJacketBump,
    renPantsCargoMap,
    renLeatherBump,
    renBootLaceMap,
    renBootLaceBump,
    ecgMonitorMap,
    triageScreenMap,
    hospitalCabinetMap,
    dispose: () => {
      asphaltMap.dispose();
      asphaltRoughness.dispose();
      hospitalTileMap.dispose();
      concreteMap.dispose();
      steelGrateMap.dispose();
      contactShadowMap.dispose();
      renJacketMap.dispose();
      renJacketBump.dispose();
      renPantsCargoMap.dispose();
      renLeatherBump.dispose();
      renBootLaceMap.dispose();
      renBootLaceBump.dispose();
      ecgMonitorMap.dispose();
      triageScreenMap.dispose();
      hospitalCabinetMap.dispose();
    }
  };
}
