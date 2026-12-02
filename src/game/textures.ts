import * as THREE from 'three';

function makeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  srgb = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface CityTextures {
  asphalt: THREE.CanvasTexture;
  meskelStone: THREE.CanvasTexture;
  boleFacade: THREE.CanvasTexture;
  piazzaFacade: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createCityTextures(maxAnisotropy: number): CityTextures {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Asphalt Road Texture
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 256;
  roadCanvas.height = 256;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = '#2b2d34';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 36 + (i % 18);
    rctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    rctx.fillRect(x, y, 2, 2);
  }
  // Subtle edge curbs
  rctx.fillStyle = '#474a54';
  rctx.fillRect(0, 0, 12, 256);
  rctx.fillRect(244, 0, 12, 256);
  // Dashed yellow Addis avenue center line
  rctx.fillStyle = '#e6b438';
  rctx.fillRect(124, 24, 8, 84);
  rctx.fillRect(124, 152, 8, 84);
  const asphalt = makeTexture(roadCanvas, aniso, true, 1, 1);

  // 2. Meskel Square Ethiopian Stone Mosaic
  const meskelCanvas = document.createElement('canvas');
  meskelCanvas.width = 256;
  meskelCanvas.height = 256;
  const mctx = meskelCanvas.getContext('2d')!;
  mctx.fillStyle = '#c9a67d';
  mctx.fillRect(0, 0, 256, 256);
  const tileColors = ['#cfa97e', '#bc8e60', '#d8b78f', '#b28258'];
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      mctx.fillStyle = tileColors[(gx + gy * 3) % tileColors.length];
      mctx.fillRect(gx * 32 + 2, gy * 32 + 2, 28, 28);
    }
  }
  // Ethiopian cross diamond motif in tile center
  mctx.strokeStyle = 'rgba(110, 62, 32, 0.22)';
  mctx.lineWidth = 3;
  mctx.strokeRect(16, 16, 224, 224);
  const meskelStone = makeTexture(meskelCanvas, aniso, true, 8, 8);

  // 3. Bole Avenue Glass & Steel Curtain Facade
  const boleCanvas = document.createElement('canvas');
  boleCanvas.width = 256;
  boleCanvas.height = 512;
  const bctx = boleCanvas.getContext('2d')!;
  bctx.fillStyle = '#203647';
  bctx.fillRect(0, 0, 256, 512);
  for (let row = 0; row < 12; row++) {
    const y = row * 40 + 8;
    for (let col = 0; col < 6; col++) {
      const x = col * 40 + 8;
      const warmLit = (row * 5 + col * 3) % 7 === 0;
      bctx.fillStyle = warmLit ? '#f2c166' : '#5889a8';
      bctx.fillRect(x, y, 28, 28);
      bctx.fillStyle = 'rgba(255,255,255,0.16)';
      bctx.fillRect(x + 2, y + 2, 10, 24);
    }
    // Concrete slab band
    bctx.fillStyle = '#8b99a3';
    bctx.fillRect(0, row * 40, 256, 5);
  }
  const boleFacade = makeTexture(boleCanvas, aniso, true, 2, 2);

  // 4. Piazza Heritage Plaster & Arched Windows
  const piazzaCanvas = document.createElement('canvas');
  piazzaCanvas.width = 256;
  piazzaCanvas.height = 256;
  const pctx = piazzaCanvas.getContext('2d')!;
  pctx.fillStyle = '#d48d59';
  pctx.fillRect(0, 0, 256, 256);
  // Subtle stucco grain
  for (let i = 0; i < 600; i++) {
    pctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,210,0.08)' : 'rgba(90,45,20,0.08)';
    pctx.fillRect((i * 53) % 256, (i * 97) % 256, 4, 4);
  }
  // Arched heritage windows
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = col * 60 + 18;
      const wy = row * 78 + 22;
      pctx.fillStyle = '#f3dfc1';
      pctx.fillRect(wx - 3, wy - 3, 30, 48);
      pctx.fillStyle = '#382a24';
      pctx.fillRect(wx, wy, 24, 42);
      pctx.fillStyle = '#5e8896';
      pctx.fillRect(wx + 3, wy + 3, 18, 36);
    }
  }
  // Decorative Ethiopian geometric frieze at top
  pctx.fillStyle = '#1f6f4a';
  pctx.fillRect(0, 0, 256, 8);
  pctx.fillStyle = '#eab308';
  pctx.fillRect(0, 8, 256, 6);
  pctx.fillStyle = '#dc2626';
  pctx.fillRect(0, 14, 256, 6);
  const piazzaFacade = makeTexture(piazzaCanvas, aniso, true, 2, 2);

  // 5. Soft Radial Contact Shadow Disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 12, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 8, 12, 0.72)');
  grad.addColorStop(0.6, 'rgba(10, 8, 12, 0.35)');
  grad.addColorStop(1, 'rgba(10, 8, 12, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = makeTexture(shadowCanvas, 1, true, 1, 1);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  return {
    asphalt,
    meskelStone,
    boleFacade,
    piazzaFacade,
    contactShadow,
    dispose: () => {
      asphalt.dispose();
      meskelStone.dispose();
      boleFacade.dispose();
      piazzaFacade.dispose();
      contactShadow.dispose();
    },
  };
}
