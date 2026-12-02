import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  highwayMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  buildingGlassMap: THREE.CanvasTexture;
  shopFacadeMap: THREE.CanvasTexture;
  carbonFiberMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  gaugeCanvas: HTMLCanvasElement;
  gaugeCtx: CanvasRenderingContext2D;
  gaugeTexture: THREE.CanvasTexture;
  dispose: () => void;
}

function configureColorTexture(
  tex: THREE.CanvasTexture,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);

  // 1. Two-lane City Road Asphalt
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = '#1b1e24';
  rctx.fillRect(0, 0, 512, 512);
  // Subtle aggregate grain
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 22);
    rctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    rctx.fillRect(x, y, 2, 2);
  }
  // Curbs / shoulder lines
  rctx.fillStyle = '#f8fafc';
  rctx.fillRect(14, 0, 12, 512);
  rctx.fillRect(486, 0, 12, 512);
  // Center dashed yellow line
  rctx.fillStyle = '#facc15';
  for (let y = 16; y < 512; y += 64) {
    rctx.fillRect(250, y, 12, 38);
  }
  const asphaltMap = configureColorTexture(new THREE.CanvasTexture(roadCanvas), maxAniso);

  // Asphalt Roughness Map (linear)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rgCtx = roughCanvas.getContext('2d')!;
  rgCtx.fillStyle = '#dcdcdc';
  rgCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const v = 195 + Math.floor(Math.random() * 55);
    rgCtx.fillStyle = `rgb(${v},${v},${v})`;
    rgCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const asphaltRoughness = new THREE.CanvasTexture(roughCanvas);
  asphaltRoughness.wrapS = THREE.RepeatWrapping;
  asphaltRoughness.wrapT = THREE.RepeatWrapping;
  asphaltRoughness.anisotropy = maxAniso;

  // 2. 4-Lane Highway Texture
  const hwCanvas = document.createElement('canvas');
  hwCanvas.width = 512;
  hwCanvas.height = 512;
  const hctx = hwCanvas.getContext('2d')!;
  hctx.fillStyle = '#181b21';
  hctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 10000; i++) {
    const v = 18 + Math.floor(Math.random() * 20);
    hctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    hctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Outer white lines
  hctx.fillStyle = '#f8fafc';
  hctx.fillRect(12, 0, 10, 512);
  hctx.fillRect(490, 0, 10, 512);
  // Center double yellow barrier lines
  hctx.fillStyle = '#facc15';
  hctx.fillRect(245, 0, 7, 512);
  hctx.fillRect(260, 0, 7, 512);
  // Dashed lane dividers
  hctx.fillStyle = '#e2e8f0';
  for (let y = 16; y < 512; y += 64) {
    hctx.fillRect(130, y, 6, 34);
    hctx.fillRect(376, y, 6, 34);
  }
  const highwayMap = configureColorTexture(new THREE.CanvasTexture(hwCanvas), maxAniso);

  // 3. Countryside Grass/Earth Texture
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 512;
  gCanvas.height = 512;
  const gctx = gCanvas.getContext('2d')!;
  gctx.fillStyle = '#2d4728';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const r = 34 + Math.floor(Math.random() * 26);
    const g = 60 + Math.floor(Math.random() * 34);
    const b = 30 + Math.floor(Math.random() * 18);
    gctx.fillStyle = `rgb(${r},${g},${b})`;
    gctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  const grassMap = configureColorTexture(new THREE.CanvasTexture(gCanvas), maxAniso, 40, 40);

  // 4. Modern Skyscraper Curtain Wall Texture
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bctx = bCanvas.getContext('2d')!;
  bctx.fillStyle = '#1b2432';
  bctx.fillRect(0, 0, 512, 512);
  const cols = 8;
  const rows = 16;
  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = Math.random() > 0.42;
      bctx.fillStyle = lit
        ? Math.random() > 0.7
          ? '#a5d8ff'
          : '#fde68a'
        : '#28364a';
      bctx.fillRect(c * cw + 6, r * rh + 5, cw - 12, rh - 10);
    }
  }
  const buildingGlassMap = configureColorTexture(new THREE.CanvasTexture(bCanvas), maxAniso);

  // 5. Street-Level Shopfront Facade
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 512;
  sCanvas.height = 512;
  const sctx = sCanvas.getContext('2d')!;
  sctx.fillStyle = '#3f3b38';
  sctx.fillRect(0, 0, 512, 512);
  // Upper apartments
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 6; c++) {
      sctx.fillStyle = Math.random() > 0.35 ? '#fcd34d' : '#1e293b';
      sctx.fillRect(c * 84 + 14, r * 86 + 18, 56, 54);
    }
  }
  // Ground floor storefronts
  sctx.fillStyle = '#18181b';
  sctx.fillRect(0, 360, 512, 152);
  sctx.fillStyle = '#fef3c7';
  sctx.fillRect(24, 392, 200, 96);
  sctx.fillRect(268, 392, 220, 96);
  sctx.fillStyle = '#dc2626';
  sctx.fillRect(16, 366, 218, 22);
  sctx.fillStyle = '#0284c7';
  sctx.fillRect(260, 366, 236, 22);
  const shopFacadeMap = configureColorTexture(new THREE.CanvasTexture(sCanvas), maxAniso);

  // 6. Carbon Fiber Trim Texture (for cockpit)
  const cfCanvas = document.createElement('canvas');
  cfCanvas.width = 64;
  cfCanvas.height = 64;
  const cfCtx = cfCanvas.getContext('2d')!;
  cfCtx.fillStyle = '#14161a';
  cfCtx.fillRect(0, 0, 64, 64);
  cfCtx.fillStyle = '#22262e';
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      if (((x + y) / 8) % 2 === 0) {
        cfCtx.fillRect(x, y, 4, 8);
      } else {
        cfCtx.fillRect(x, y, 8, 4);
      }
    }
  }
  const carbonFiberMap = configureColorTexture(new THREE.CanvasTexture(cfCanvas), maxAniso, 6, 6);

  // 7. Radial Contact Shadow
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 256;
  csCanvas.height = 256;
  const csCtx = csCanvas.getContext('2d')!;
  const grad = csCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = new THREE.CanvasTexture(csCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  // 8. Live 3D Cockpit Instrument Cluster Canvas
  const gaugeCanvas = document.createElement('canvas');
  gaugeCanvas.width = 512;
  gaugeCanvas.height = 192;
  const gaugeCtx = gaugeCanvas.getContext('2d')!;
  const gaugeTexture = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTexture.colorSpace = THREE.SRGBColorSpace;
  gaugeTexture.anisotropy = maxAniso;

  return {
    asphaltMap,
    asphaltRoughness,
    highwayMap,
    grassMap,
    buildingGlassMap,
    shopFacadeMap,
    carbonFiberMap,
    contactShadowMap,
    gaugeCanvas,
    gaugeCtx,
    gaugeTexture,
    dispose: () => {
      asphaltMap.dispose();
      asphaltRoughness.dispose();
      highwayMap.dispose();
      grassMap.dispose();
      buildingGlassMap.dispose();
      shopFacadeMap.dispose();
      carbonFiberMap.dispose();
      contactShadowMap.dispose();
      gaugeTexture.dispose();
    },
  };
}

export function updateCockpitDashboardTexture(
  ctx: CanvasRenderingContext2D,
  tex: THREE.CanvasTexture,
  speedKmh: number,
  rpm: number,
  maxRpm: number,
  gear: string,
  headlightsOn: boolean
) {
  const w = 512;
  const h = 192;
  ctx.fillStyle = '#070a10';
  ctx.fillRect(0, 0, w, h);

  // Subtle metallic bezel border
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // RPM Bar Arc (left dial)
  const rpmRatio = Math.min(1, Math.max(0, rpm / maxRpm));
  const cx = 112;
  const cy = 104;
  const radius = 64;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI * 0.78, Math.PI * 2.22);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 12;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI * 0.78, Math.PI * 0.78 + rpmRatio * Math.PI * 1.44);
  ctx.strokeStyle = rpmRatio > 0.85 ? '#ef4444' : rpmRatio > 0.65 ? '#f59e0b' : '#38bdf8';
  ctx.lineWidth = 12;
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RPM', cx, cy - 12);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px monospace';
  ctx.fillText(Math.round(rpm).toString(), cx, cy + 16);

  // Center Speed & Gear Display
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 54px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(Math.round(speedKmh).toString(), 274, 96);
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('KM/H', 274, 120);

  // Gear Box
  ctx.fillStyle = gear === 'R' ? '#ef4444' : '#f59e0b';
  ctx.fillRect(365, 48, 86, 94);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(369, 52, 78, 86);
  ctx.fillStyle = gear === 'R' ? '#f87171' : '#fbbf24';
  ctx.font = 'bold 52px monospace';
  ctx.fillText(gear, 408, 113);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('GEAR', 408, 158);

  // Headlight indicator
  if (headlightsOn) {
    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('LIGHTS ON', 274, 158);
  }

  tex.needsUpdate = true;
}
