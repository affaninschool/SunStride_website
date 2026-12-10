import * as THREE from 'three';

export interface HeroTextures {
  road: THREE.CanvasTexture;
  solar: THREE.CanvasTexture;
  busSign: THREE.CanvasTexture;
  routeMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  pidCanvas: HTMLCanvasElement;
  pidCtx: CanvasRenderingContext2D;
  pidTexture: THREE.CanvasTexture;
  dispose: () => void;
}

export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich dark asphalt base with subtle aggregate speckle
  ctx.fillStyle = '#262B33';
  ctx.fillRect(0, 0, 1024, 512);

  for (let i = 0; i < 6500; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 19341.123) % 1;
    const px = Math.abs(x) * 1024;
    const py = Math.abs(y) * 512;
    const shade = i % 3 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(10,12,16,0.16)';
    ctx.fillStyle = shade;
    ctx.fillRect(px, py, 2, 2);
  }

  // Subtle tire wear tracks
  const grad1 = ctx.createLinearGradient(0, 90, 0, 210);
  grad1.addColorStop(0, 'rgba(15,18,22,0)');
  grad1.addColorStop(0.5, 'rgba(12,15,18,0.22)');
  grad1.addColorStop(1, 'rgba(15,18,22,0)');
  ctx.fillStyle = grad1;
  ctx.fillRect(0, 90, 1024, 120);

  const grad2 = ctx.createLinearGradient(0, 300, 0, 420);
  grad2.addColorStop(0, 'rgba(15,18,22,0)');
  grad2.addColorStop(0.5, 'rgba(12,15,18,0.22)');
  grad2.addColorStop(1, 'rgba(15,18,22,0)');
  ctx.fillStyle = grad2;
  ctx.fillRect(0, 300, 1024, 120);

  // Outer crisp white edge lines
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 18, 1024, 8);
  ctx.fillRect(0, 486, 1024, 8);

  // Center double-dashed yellow-amber transit lane divider
  ctx.fillStyle = '#FBBF24';
  for (let x = 20; x < 1024; x += 128) {
    ctx.fillRect(x, 246, 68, 7);
    ctx.fillRect(x, 259, 68, 7);
  }

  // Bus lane green tint strip along near shoulder
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.fillRect(0, 28, 1024, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSolarPanelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Deep iridescent monocrystalline cobalt-indigo gradient
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#0C2461');
  grad.addColorStop(0.5, '#13388A');
  grad.addColorStop(1, '#0A1E4F');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Draw 6x6 silicon wafers with chamfered corners & silver busbars
  const cols = 6;
  const rows = 6;
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cellW;
      const y = r * cellH;
      const pad = 4;

      ctx.fillStyle = (r + c) % 2 === 0 ? '#143F9E' : '#103486';
      ctx.fillRect(x + pad, y + pad, cellW - pad * 2, cellH - pad * 2);

      // Fine horizontal collector fingers
      ctx.fillStyle = 'rgba(191, 219, 254, 0.25)';
      for (let fy = 12; fy < cellH - 8; fy += 10) {
        ctx.fillRect(x + pad, y + fy, cellW - pad * 2, 1);
      }

      // Twin vertical silver busbars
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(x + cellW * 0.3, y + pad, 2.2, cellH - pad * 2);
      ctx.fillRect(x + cellW * 0.7, y + pad, 2.2, cellH - pad * 2);

      // Subtle diamond intersection accents
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(x + cellW - 5, y + cellH - 5, 10, 10);
    }
  }

  // Outer perimeter metallic trim
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBusDestinationTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090D14';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);

  // Route badge block
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(18, 20, 112, 88);
  ctx.fillStyle = '#0B0F17';
  ctx.font = 'bold 46px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('24A', 74, 66);

  // LED destination text
  ctx.fillStyle = '#34D399';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SUNSTRIDE EXPRESS', 148, 52);

  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('EV HYBRID · RFID TAG ACTIVE', 148, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRouteMapTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(14, 14, 484, 228);

  // Header
  ctx.fillStyle = '#10B981';
  ctx.fillRect(24, 24, 464, 34);
  ctx.fillStyle = '#052E16';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('SUNSTRIDE CORRIDOR MAP · ROUTE 24A', 36, 47);

  // Transit line diagram
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(54, 128);
  ctx.lineTo(185, 128);
  ctx.lineTo(256, 92);
  ctx.lineTo(355, 92);
  ctx.lineTo(456, 128);
  ctx.stroke();

  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(54, 178);
  ctx.lineTo(456, 178);
  ctx.stroke();

  const stops = [
    { x: 54, y: 128, label: 'CITY GATE', active: false },
    { x: 185, y: 128, label: 'JNV CAMPUS', active: false },
    { x: 256, y: 92, label: 'SUNSTRIDE', active: true },
    { x: 355, y: 92, label: 'TECH PARK', active: false },
    { x: 456, y: 128, label: 'CENTRAL', active: false },
  ];

  stops.forEach((s) => {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.active ? 10 : 7, 0, Math.PI * 2);
    ctx.fillStyle = s.active ? '#FBBF24' : '#E2E8F0';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = s.active ? '#10B981' : '#0F172A';
    ctx.stroke();

    ctx.fillStyle = s.active ? '#FBBF24' : '#94A3B8';
    ctx.font = s.active ? 'bold 13px monospace' : '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(s.label, s.x, s.y - 16);
  });

  // Footer solar note
  ctx.fillStyle = '#94A3B8';
  ctx.font = '13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('LOCAL WIFI: SunStride-Station   |   OFFLINE RFID READY', 28, 224);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(8, 12, 18, 0.58)');
  grad.addColorStop(0.55, 'rgba(8, 12, 18, 0.24)');
  grad.addColorStop(1, 'rgba(8, 12, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function drawPidScreen(
  ctx: CanvasRenderingContext2D,
  texture: THREE.CanvasTexture,
  statusTitle: string,
  statusAccent: string,
  etaText: string,
  powerWatts: string
) {
  ctx.fillStyle = '#090D12';
  ctx.fillRect(0, 0, 512, 256);

  // Header strip
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 512, 54);

  ctx.fillStyle = '#34D399';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SUNSTRIDE LIVE PID', 22, 34);

  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(powerWatts, 490, 34);

  // Bus Card
  ctx.fillStyle = '#161E29';
  ctx.fillRect(18, 70, 476, 114);
  ctx.strokeStyle = statusAccent;
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 70, 476, 114);

  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(32, 86, 86, 82);
  ctx.fillStyle = '#090D12';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('24A', 75, 138);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(statusTitle, 136, 116);

  ctx.fillStyle = statusAccent;
  ctx.font = 'bold 22px monospace';
  ctx.fillText(etaText, 136, 154);

  // Bottom bar
  ctx.fillStyle = '#94A3B8';
  ctx.font = '15px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('ESP8266 SOFT-AP · STEPVOLT + SOLAR BUFFER', 22, 224);

  texture.needsUpdate = true;
}

export function createAllHeroTextures(maxAnisotropy: number): HeroTextures {
  const road = createRoadTexture(maxAnisotropy);
  const solar = createSolarPanelTexture(maxAnisotropy);
  const busSign = createBusDestinationTexture(maxAnisotropy);
  const routeMap = createRouteMapTexture(maxAnisotropy);
  const contactShadow = createContactShadowTexture();

  const pidCanvas = document.createElement('canvas');
  pidCanvas.width = 512;
  pidCanvas.height = 256;
  const pidCtx = pidCanvas.getContext('2d')!;
  const pidTexture = new THREE.CanvasTexture(pidCanvas);
  pidTexture.colorSpace = THREE.SRGBColorSpace;
  pidTexture.anisotropy = maxAnisotropy;

  drawPidScreen(pidCtx, pidTexture, 'BUS 24A EN ROUTE', '#38BDF8', 'SCANNING RFID...', '12.4W NET');

  return {
    road,
    solar,
    busSign,
    routeMap,
    contactShadow,
    pidCanvas,
    pidCtx,
    pidTexture,
    dispose: () => {
      road.dispose();
      solar.dispose();
      busSign.dispose();
      routeMap.dispose();
      contactShadow.dispose();
      pidTexture.dispose();
    },
  };
}
