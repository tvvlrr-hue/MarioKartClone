import * as THREE from 'three';
import { logger } from '../debug/Logger';
import { TrackDef } from '../data/tracks';

export type EnvTheme = 'studio' | 'sunburst' | 'farm' | 'underwater' | 'snow' | 'haunted' | 'neon' | 'magma' | 'rainbow' | 'arena';

export interface PBRMapSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

const textureCache = new Map<string, PBRMapSet>();
const envCache = new Map<EnvTheme, THREE.Texture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeTex(c: HTMLCanvasElement, repeatX = 1, repeatY = 1, isColor = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/**
 * Generates an offscreen equirectangular studio/sky canvas and feeds it through PMREMGenerator
 * so metallic chrome, gold rims, visors, and clearcoat car paint receive realistic reflections.
 */
export function applyProceduralEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  theme: EnvTheme
): void {
  try {
    const cached = envCache.get(theme);
    if (cached) {
      scene.environment = cached;
      return;
    }

    const [c, ctx] = makeCanvas(512, 256);
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    if (theme === 'studio') {
      grad.addColorStop(0, '#1e3a8a');
      grad.addColorStop(0.45, '#3b82f6');
      grad.addColorStop(0.55, '#0f172a');
      grad.addColorStop(1, '#020617');
    } else if (theme === 'sunburst') {
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(0.48, '#e0f2fe');
      grad.addColorStop(0.55, '#4ade80');
      grad.addColorStop(1, '#166534');
    } else if (theme === 'farm') {
      grad.addColorStop(0, '#0ea5e9');
      grad.addColorStop(0.48, '#fef3c7');
      grad.addColorStop(0.56, '#eab308');
      grad.addColorStop(1, '#15803d');
    } else if (theme === 'underwater') {
      grad.addColorStop(0, '#0369a1');
      grad.addColorStop(0.48, '#22d3ee');
      grad.addColorStop(0.58, '#0e7490');
      grad.addColorStop(1, '#083344');
    } else if (theme === 'snow') {
      grad.addColorStop(0, '#1e3a8a');
      grad.addColorStop(0.48, '#f0f9ff');
      grad.addColorStop(0.58, '#cbd5e1');
      grad.addColorStop(1, '#64748b');
    } else if (theme === 'haunted') {
      grad.addColorStop(0, '#090418');
      grad.addColorStop(0.45, '#6b21a8');
      grad.addColorStop(0.56, '#1e1b4b');
      grad.addColorStop(1, '#020617');
    } else if (theme === 'neon') {
      grad.addColorStop(0, '#09021f');
      grad.addColorStop(0.45, '#ec4899');
      grad.addColorStop(0.55, '#00f5ff');
      grad.addColorStop(1, '#060516');
    } else if (theme === 'magma') {
      grad.addColorStop(0, '#1c0a06');
      grad.addColorStop(0.48, '#f97316');
      grad.addColorStop(0.65, '#dc2626');
      grad.addColorStop(1, '#450a0a');
    } else if (theme === 'rainbow') {
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.35, '#a855f7');
      grad.addColorStop(0.52, '#38bdf8');
      grad.addColorStop(0.7, '#f472b6');
      grad.addColorStop(1, '#030014');
    } else {
      // arena
      grad.addColorStop(0, '#0b132b');
      grad.addColorStop(0.42, '#38bdf8');
      grad.addColorStop(0.52, '#1e293b');
      grad.addColorStop(1, '#166534');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Bright specular softboxes / stadium lights / sun disc
    ctx.fillStyle = '#ffffff';
    if (theme === 'studio') {
      ctx.fillRect(70, 32, 130, 36);
      ctx.fillRect(310, 28, 130, 42);
      ctx.fillStyle = '#00f5ff';
      ctx.fillRect(10, 110, 90, 24);
      ctx.fillStyle = '#ff4fd8';
      ctx.fillRect(405, 108, 90, 24);
    } else if (theme === 'arena') {
      for (const x of [64, 192, 320, 448]) {
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(x, 62, 20, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(20, 122, 180, 16);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(312, 122, 180, 16);
    } else if (theme === 'sunburst') {
      ctx.beginPath();
      ctx.arc(160, 58, 28, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'neon') {
      ctx.fillStyle = '#00f5ff';
      ctx.fillRect(40, 88, 180, 14);
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(290, 88, 180, 14);
    }

    const equi = new THREE.CanvasTexture(c);
    equi.mapping = THREE.EquirectangularReflectionMapping;
    equi.colorSpace = THREE.SRGBColorSpace;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromEquirectangular(equi);
    equi.dispose();
    pmrem.dispose();

    envCache.set(theme, rt.texture);
    scene.environment = rt.texture;
  } catch (err) {
    logger.warn('WEBGL', `Procedural environment map skipped for ${theme}`, err);
  }
}

export function getCarLiveryTextures(
  primary: string,
  secondary: string,
  accent: string,
  pattern: 'stripe' | 'solid' | 'gradient' | 'neon' | 'check' | 'royal' = 'stripe'
): PBRMapSet {
  const key = `livery_${primary}_${secondary}_${accent}_${pattern}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(256, 256);
  const [bc, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);

  if (pattern === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, primary);
    g.addColorStop(0.55, accent);
    g.addColorStop(1, secondary);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  } else if (pattern === 'stripe') {
    ctx.fillStyle = secondary;
    ctx.fillRect(96, 0, 64, 256);
    ctx.fillStyle = accent;
    ctx.fillRect(88, 0, 10, 256);
    ctx.fillRect(158, 0, 10, 256);
  } else if (pattern === 'check') {
    ctx.fillStyle = accent;
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        if (((x + y) / 32) % 2 === 0 && (x < 64 || x >= 192)) ctx.fillRect(x, y, 32, 32);
      }
    }
  } else if (pattern === 'neon') {
    ctx.fillStyle = secondary;
    ctx.fillRect(0, 108, 256, 40);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 102, 256, 6);
    ctx.fillRect(0, 148, 256, 6);
    ctx.fillRect(122, 0, 12, 256);
  } else if (pattern === 'royal') {
    ctx.fillStyle = secondary;
    ctx.fillRect(0, 114, 256, 28);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(128, 20);
    ctx.lineTo(256, 64);
    ctx.stroke();
  }

  // Subtle metallic paint flake + panel seam lines
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const v = 115 + Math.floor(Math.random() * 26);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 2;
  bctx.strokeRect(18, 18, 220, 220);

  const set: PBRMapSet = {
    map: finalizeTex(c, 1, 1, true),
    bumpMap: finalizeTex(bc, 1, 1, false),
  };
  textureCache.set(key, set);
  return set;
}

export function getTireTreadTextures(tireColor: string): PBRMapSet {
  const key = `tire_${tireColor}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(256, 128);
  const [bc, bctx] = makeCanvas(256, 128);

  ctx.fillStyle = tireColor;
  ctx.fillRect(0, 0, 256, 128);
  bctx.fillStyle = '#a0a0a0';
  bctx.fillRect(0, 0, 256, 128);

  // Angled racing herringbone tread grooves
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  bctx.strokeStyle = '#242424';
  ctx.lineWidth = 6;
  bctx.lineWidth = 8;
  for (let x = -32; x < 288; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 18, 64);
    ctx.lineTo(x, 128);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(x, 0);
    bctx.lineTo(x + 18, 64);
    bctx.lineTo(x, 128);
    bctx.stroke();
  }

  // Center circumferential groove
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 58, 256, 12);
  bctx.fillStyle = '#1a1a1a';
  bctx.fillRect(0, 56, 256, 16);

  const set: PBRMapSet = {
    map: finalizeTex(c, 2, 1, true),
    bumpMap: finalizeTex(bc, 2, 1, false),
  };
  textureCache.set(key, set);
  return set;
}

export function getFabricBumpTexture(): THREE.CanvasTexture {
  const key = 'fabric_bump';
  const existing = textureCache.get(key);
  if (existing) return existing.bumpMap;

  const [bc, bctx] = makeCanvas(128, 128);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      bctx.fillStyle = (x + y) % 8 === 0 ? '#9e9e9e' : '#686868';
      bctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = finalizeTex(bc, 3, 3, false);
  textureCache.set(key, { map: tex, bumpMap: tex });
  return tex;
}

export function getRoadPBRTextures(track: TrackDef): PBRMapSet {
  const key = `road_pbr_${track.id}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(512, 512);
  const [bc, bctx] = makeCanvas(512, 512);
  const [rc, rctx] = makeCanvas(512, 512);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = track.theme === 'neon' ? '#606060' : track.theme === 'rainbow' ? '#404040' : '#c8c8c8';
  rctx.fillRect(0, 0, 512, 512);

    if (track.theme === 'rainbow') {
      const grad = ctx.createLinearGradient(0, 0, 512, 0);
      grad.addColorStop(0.0, '#ff3366');
      grad.addColorStop(0.18, '#ff9900');
      grad.addColorStop(0.35, '#ffe600');
      grad.addColorStop(0.52, '#33ff77');
      grad.addColorStop(0.68, '#00e5ff');
      grad.addColorStop(0.84, '#6b4dff');
      grad.addColorStop(1.0, '#ff4fd8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(255,255,255,0.52)';
      ctx.lineWidth = 4;
      for (let y = 0; y < 512; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
        bctx.fillStyle = '#383838';
        bctx.fillRect(0, y - 2, 512, 4);
      }
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 6, 6);
      }
    } else if (track.theme === 'farm') {
      // Sunlit country packed dirt road with soft grass edges & tire ruts
      ctx.fillStyle = '#b47431';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 4200; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const l = Math.random() > 0.5;
        ctx.fillStyle = l ? 'rgba(254,243,199,0.12)' : 'rgba(69,26,3,0.14)';
        ctx.fillRect(x, y, 3, 3);
        bctx.fillStyle = l ? '#b8b8b8' : '#4a4a4a';
        bctx.fillRect(x, y, 3, 3);
      }
      // Subtle wheel tracks
      ctx.fillStyle = 'rgba(92,50,12,0.28)';
      ctx.fillRect(100, 0, 68, 512);
      ctx.fillRect(344, 0, 68, 512);
      // Grassy shoulder trim
      ctx.fillStyle = '#4d7c0f';
      ctx.fillRect(0, 0, 26, 512);
      ctx.fillRect(486, 0, 26, 512);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(250, 40, 12, 160);
      ctx.fillRect(250, 300, 12, 160);
    } else if (track.theme === 'underwater') {
      // Reef sandstone road with glowing water caustic webbing!
      ctx.fillStyle = '#0c6b85';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 38; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const r = 24 + Math.random() * 44;
        ctx.strokeStyle = 'rgba(165,243,252,0.42)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.65, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.stroke();
        bctx.strokeStyle = '#c8c8c8';
        bctx.lineWidth = 4;
        bctx.beginPath();
        bctx.ellipse(x, y, r, r * 0.65, 0, 0, Math.PI * 2);
        bctx.stroke();
      }
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(18, 0, 14, 512);
      ctx.fillRect(480, 0, 14, 512);
      ctx.fillStyle = 'rgba(224,242,254,0.8)';
      ctx.fillRect(248, 32, 16, 175);
      ctx.fillRect(248, 290, 16, 175);
      rctx.fillStyle = '#404040';
      rctx.fillRect(0, 0, 512, 512);
    } else if (track.theme === 'haunted') {
      // Wet moonlit gothic cobblestone blocks
      ctx.fillStyle = '#1e1b2e';
      ctx.fillRect(0, 0, 512, 512);
      bctx.fillStyle = '#202020';
      bctx.fillRect(0, 0, 512, 512);
      for (let row = 0; row < 16; row++) {
        const y = row * 32;
        const offset = (row % 2) * 24;
        for (let col = -1; col < 12; col++) {
          const x = col * 48 + offset;
          const shade = 48 + Math.floor(Math.random() * 28);
          ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 18})`;
          ctx.fillRect(x + 2, y + 2, 44, 28);
          bctx.fillStyle = '#b4b4b4';
          bctx.fillRect(x + 3, y + 3, 42, 26);
        }
      }
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(18, 0, 10, 512);
      ctx.fillRect(484, 0, 10, 512);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(250, 32, 12, 165);
      ctx.fillRect(250, 292, 12, 165);
      rctx.fillStyle = '#4c4c4c';
      rctx.fillRect(0, 0, 512, 512);
    } else if (track.theme === 'snow') {
      // Frosted packed alpine road with icy specular tire tracks
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 3800; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const w = Math.random() > 0.35;
        ctx.fillStyle = w ? 'rgba(240,249,255,0.28)' : 'rgba(51,65,85,0.16)';
        ctx.fillRect(x, y, 3, 3);
        bctx.fillStyle = w ? '#c4c4c4' : '#585858';
        bctx.fillRect(x, y, 2, 2);
      }
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 32, 512);
      ctx.fillRect(480, 0, 32, 512);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(110, 0, 48, 512);
      ctx.fillRect(354, 0, 48, 512);
      rctx.fillStyle = '#505050';
      rctx.fillRect(110, 0, 48, 512);
      rctx.fillRect(354, 0, 48, 512);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(248, 30, 16, 175);
      ctx.fillRect(248, 290, 16, 175);
    } else {
      ctx.fillStyle = track.roadBaseColor;
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(108, 0, 54, 512);
      ctx.fillRect(350, 0, 54, 512);
      rctx.fillStyle = track.theme === 'neon' ? '#383838' : '#8e8e8e';
      rctx.fillRect(108, 0, 54, 512);
      rctx.fillRect(350, 0, 54, 512);

      for (let i = 0; i < 4200; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const light = Math.random() > 0.5;
        ctx.fillStyle = light ? 'rgba(255,255,255,0.065)' : 'rgba(0,0,0,0.11)';
        ctx.fillRect(x, y, 2, 3);
        bctx.fillStyle = light ? '#b8b8b8' : '#424242';
        bctx.fillRect(x, y, 2, 2);
      }

      if (track.theme === 'magma') {
        // Volcanic obsidian brick seams + glowing ember cracks
        ctx.strokeStyle = 'rgba(249,115,22,0.42)';
        ctx.lineWidth = 3;
        for (let y = 0; y < 512; y += 64) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(512, y);
          ctx.stroke();
        }
      }

      ctx.fillStyle = track.roadStripeColor;
      ctx.fillRect(248, 32, 16, 180);
      ctx.fillRect(248, 290, 16, 180);
      ctx.fillStyle = track.theme === 'neon' ? '#ec4899' : 'rgba(255,255,255,0.78)';
      ctx.fillRect(20, 0, 12, 512);
      ctx.fillRect(480, 0, 12, 512);

      if (track.theme === 'neon') {
        ctx.strokeStyle = 'rgba(0,245,255,0.32)';
        ctx.lineWidth = 3;
        for (let y = 0; y < 512; y += 64) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(512, y);
          ctx.stroke();
        }
        for (let i = 0; i < 6; i++) {
          rctx.fillStyle = '#181818';
          rctx.beginPath();
          rctx.ellipse(Math.random() * 512, Math.random() * 512, 48, 26, Math.random(), 0, Math.PI * 2);
          rctx.fill();
        }
      }
    }

  const map = finalizeTex(c, 1, 1, true);
  const bumpMap = finalizeTex(bc, 1, 1, false);
  const roughnessMap = finalizeTex(rc, 1, 1, false);

  const set: PBRMapSet = { map, bumpMap, roughnessMap };
  textureCache.set(key, set);
  return set;
}

export function getSkyscraperFacadeTexture(accentHex: string): PBRMapSet {
  const key = `facade_${accentHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(256, 512);
  const [ec, ectx] = makeCanvas(256, 512);
  const [bc, bctx] = makeCanvas(256, 512);

  ctx.fillStyle = '#0b1120';
  ctx.fillRect(0, 0, 256, 512);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 512);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, 256, 512);

  for (let y = 12; y < 500; y += 22) {
    for (let x = 10; x < 246; x += 24) {
      const lit = Math.random() < 0.56;
      const warm = Math.random() < 0.35;
      const col = lit ? (warm ? '#fde68a' : accentHex) : '#172554';
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 16, 12);
      if (lit) {
        ectx.fillStyle = col;
        ectx.fillRect(x, y, 16, 12);
      }
      bctx.fillStyle = '#383838';
      bctx.fillRect(x, y, 16, 12);
    }
  }

  const set: PBRMapSet = {
    map: finalizeTex(c, 1, 2, true),
    emissiveMap: finalizeTex(ec, 1, 2, true),
    bumpMap: finalizeTex(bc, 1, 2, false),
  };
  textureCache.set(key, set);
  return set;
}

export function getLavaTextures(): PBRMapSet {
  const key = 'lava_pbr';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(256, 256);
  const [bc, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = '#9a3412';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, 256, 256);

  // Glowing molten veins
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 14 + Math.random() * 26;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.45, '#ff5500');
    g.addColorStop(1, 'rgba(69,10,10,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark cooling basalt crust islands
  ctx.fillStyle = 'rgba(28, 12, 8, 0.72)';
  bctx.fillStyle = '#d0d0d0';
  for (let i = 0; i < 24; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rx = 12 + Math.random() * 18;
    const ry = 10 + Math.random() * 14;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    bctx.beginPath();
    bctx.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
    bctx.fill();
  }

  const map = finalizeTex(c, 12, 12, true);
  const bumpMap = finalizeTex(bc, 12, 12, false);
  const set: PBRMapSet = { map, bumpMap, emissiveMap: map };
  textureCache.set(key, set);
  return set;
}

export function getStadiumTurfTextures(): PBRMapSet {
  const key = 'stadium_turf';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(512, 768);
  const [bc, bctx] = makeCanvas(512, 768);

  // Mowed alternating stripes
  const stripeH = 64;
  for (let y = 0; y < 768; y += stripeH) {
    ctx.fillStyle = Math.floor(y / stripeH) % 2 === 0 ? '#1e8449' : '#239b56';
    ctx.fillRect(0, y, 512, stripeH);
  }

  // Subtle grass grain
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 768);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 768;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(x, y, 2, 3);
    bctx.fillStyle = Math.random() > 0.5 ? '#a4a4a4' : '#5e5e5e';
    bctx.fillRect(x, y, 2, 2);
  }

  // Crisp field markings
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7;
  ctx.strokeRect(18, 18, 476, 732);

  // Midfield line & circle
  ctx.beginPath();
  ctx.moveTo(18, 384);
  ctx.lineTo(494, 384);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 384, 78, 0, Math.PI * 2);
  ctx.stroke();

  // Blue end penalty box (top in canvas UV -> -Z)
  ctx.fillStyle = 'rgba(56,189,248,0.18)';
  ctx.fillRect(140, 18, 232, 92);
  ctx.strokeStyle = '#38bdf8';
  ctx.strokeRect(140, 18, 232, 92);

  // Orange end penalty box (bottom in canvas UV -> +Z)
  ctx.fillStyle = 'rgba(251,146,60,0.18)';
  ctx.fillRect(140, 658, 232, 92);
  ctx.strokeStyle = '#fb923c';
  ctx.strokeRect(140, 658, 232, 92);

  const set: PBRMapSet = {
    map: finalizeTex(c, 1, 1, true),
    bumpMap: finalizeTex(bc, 1, 1, false),
  };
  textureCache.set(key, set);
  return set;
}

export function getHexGlassTexture(): THREE.CanvasTexture {
  const key = 'hex_glass';
  const existing = textureCache.get(key);
  if (existing) return existing.map;

  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(125,211,252,0.42)';
  ctx.lineWidth = 3;

  const r = 24;
  const h = r * Math.sqrt(3);
  for (let row = -1; row < 10; row++) {
    for (let col = -1; col < 10; col++) {
      const cx = col * r * 1.5;
      const cy = row * h + (col % 2 === 0 ? 0 : h * 0.5);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3;
        const px = cx + r * Math.cos(ang);
        const py = cy + r * Math.sin(ang);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = finalizeTex(c, 6, 2, true);
  textureCache.set(key, { map: tex, bumpMap: tex });
  return tex;
}

export function getSoccarBallTextures(): PBRMapSet {
  const key = 'soccar_ball';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(512, 256);
  const [bc, bctx] = makeCanvas(512, 256);

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 512, 256);
  bctx.fillStyle = '#b0b0b0';
  bctx.fillRect(0, 0, 512, 256);

  // Iconic dark geometric hex panels & metallic seams
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 8;
  bctx.strokeStyle = '#202020';
  bctx.lineWidth = 10;

  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 10; col++) {
      const cx = col * 52 + (row % 2 === 0 ? 26 : 0);
      const cy = row * 44 + 22;
      ctx.beginPath();
      bctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3;
        const px = cx + 22 * Math.cos(ang);
        const py = cy + 22 * Math.sin(ang);
        if (i === 0) {
          ctx.moveTo(px, py);
          bctx.moveTo(px, py);
        } else {
          ctx.lineTo(px, py);
          bctx.lineTo(px, py);
        }
      }
      ctx.closePath();
      bctx.closePath();
      if ((row + col) % 3 === 0) {
        ctx.fillStyle = '#1e293b';
        ctx.fill();
      }
      ctx.stroke();
      bctx.stroke();
    }
  }

  // Equator accent seam
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 124, 512, 8);

  const set: PBRMapSet = {
    map: finalizeTex(c, 1, 1, true),
    bumpMap: finalizeTex(bc, 1, 1, false),
  };
  textureCache.set(key, set);
  return set;
}
