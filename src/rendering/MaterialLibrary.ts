import * as THREE from 'three';
import { logger } from '../debug/Logger';
import { TrackDef, TrackTheme } from '../data/tracks';

export type EnvTheme =
  | 'studio'
  | 'sunburst'
  | 'farm'
  | 'underwater'
  | 'snow'
  | 'haunted'
  | 'neon'
  | 'magma'
  | 'rainbow'
  | 'arena';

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

function finalizeTex(
  c: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawGlowDisc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rInner: number,
  rOuter: number,
  coreColor: string,
  midColor: string
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rOuter);
  g.addColorStop(0, coreColor);
  g.addColorStop(Math.min(0.95, rInner / rOuter), midColor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rOuter, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Generates an offscreen equirectangular sky/studio canvas (1024x512) and feeds it through
 * PMREMGenerator so metallic chrome, gold rims, visors, and clearcoat paint receive rich reflections.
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

    const W = 1024;
    const H = 512;
    const [c, ctx] = makeCanvas(W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H);

    if (theme === 'studio') {
      grad.addColorStop(0.0, '#0f172a');
      grad.addColorStop(0.28, '#1e3a8a');
      grad.addColorStop(0.47, '#60a5fa');
      grad.addColorStop(0.51, '#e0f2fe');
      grad.addColorStop(0.56, '#1e293b');
      grad.addColorStop(0.75, '#0f172a');
      grad.addColorStop(1.0, '#020617');
    } else if (theme === 'sunburst') {
      grad.addColorStop(0.0, '#0369a1');
      grad.addColorStop(0.26, '#0ea5e9');
      grad.addColorStop(0.44, '#bae6fd');
      grad.addColorStop(0.495, '#fef9c3');
      grad.addColorStop(0.525, '#86efac');
      grad.addColorStop(0.68, '#22c55e');
      grad.addColorStop(1.0, '#14532d');
    } else if (theme === 'farm') {
      grad.addColorStop(0.0, '#0284c7');
      grad.addColorStop(0.28, '#38bdf8');
      grad.addColorStop(0.45, '#fde68a');
      grad.addColorStop(0.50, '#fffbeb');
      grad.addColorStop(0.55, '#ca8a04');
      grad.addColorStop(0.72, '#65a30d');
      grad.addColorStop(1.0, '#365314');
    } else if (theme === 'underwater') {
      grad.addColorStop(0.0, '#0284c7');
      grad.addColorStop(0.22, '#06b6d4');
      grad.addColorStop(0.45, '#67e8f9');
      grad.addColorStop(0.52, '#0891b2');
      grad.addColorStop(0.72, '#0e7490');
      grad.addColorStop(1.0, '#042f2e');
    } else if (theme === 'snow') {
      grad.addColorStop(0.0, '#1d4ed8');
      grad.addColorStop(0.26, '#60a5fa');
      grad.addColorStop(0.46, '#e0f2fe');
      grad.addColorStop(0.51, '#ffffff');
      grad.addColorStop(0.58, '#cbd5e1');
      grad.addColorStop(0.78, '#94a3b8');
      grad.addColorStop(1.0, '#475569');
    } else if (theme === 'haunted') {
      grad.addColorStop(0.0, '#060212');
      grad.addColorStop(0.28, '#1e1b4b');
      grad.addColorStop(0.45, '#6b21a8');
      grad.addColorStop(0.50, '#a855f7');
      grad.addColorStop(0.55, '#1f1635');
      grad.addColorStop(0.78, '#0f0a1d');
      grad.addColorStop(1.0, '#020617');
    } else if (theme === 'neon') {
      grad.addColorStop(0.0, '#050218');
      grad.addColorStop(0.28, '#1e1042');
      grad.addColorStop(0.45, '#ec4899');
      grad.addColorStop(0.50, '#00f5ff');
      grad.addColorStop(0.55, '#3b0764');
      grad.addColorStop(0.76, '#0b0624');
      grad.addColorStop(1.0, '#02010a');
    } else if (theme === 'magma') {
      grad.addColorStop(0.0, '#0c0402');
      grad.addColorStop(0.28, '#450a0a');
      grad.addColorStop(0.46, '#ea580c');
      grad.addColorStop(0.51, '#fde047');
      grad.addColorStop(0.58, '#dc2626');
      grad.addColorStop(0.78, '#7f1d1d');
      grad.addColorStop(1.0, '#1c0a06');
    } else if (theme === 'rainbow') {
      grad.addColorStop(0.0, '#040118');
      grad.addColorStop(0.24, '#312e81');
      grad.addColorStop(0.42, '#c084fc');
      grad.addColorStop(0.50, '#38bdf8');
      grad.addColorStop(0.58, '#f472b6');
      grad.addColorStop(0.78, '#1e1b4b');
      grad.addColorStop(1.0, '#020010');
    } else {
      // arena
      grad.addColorStop(0.0, '#081226');
      grad.addColorStop(0.26, '#0369a1');
      grad.addColorStop(0.45, '#7dd3fc');
      grad.addColorStop(0.50, '#fef3c7');
      grad.addColorStop(0.55, '#1e293b');
      grad.addColorStop(0.75, '#14532d');
      grad.addColorStop(1.0, '#052e16');
    }

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle crisp horizon glow band for clearcoat wrap reflections
    const hGlow = ctx.createLinearGradient(0, H * 0.44, 0, H * 0.56);
    hGlow.addColorStop(0, 'rgba(255,255,255,0)');
    hGlow.addColorStop(
      0.5,
      theme === 'neon'
        ? 'rgba(0,245,255,0.45)'
        : theme === 'magma'
          ? 'rgba(251,146,60,0.55)'
          : theme === 'haunted'
            ? 'rgba(192,132,252,0.35)'
            : theme === 'rainbow'
              ? 'rgba(244,114,182,0.48)'
              : 'rgba(255,255,255,0.36)'
    );
    hGlow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hGlow;
    ctx.fillRect(0, H * 0.44, W, H * 0.12);

    // Theme-specific bright HDR specular light sources & sun/moon discs
    if (theme === 'studio') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(110, 56, 260, 48);
      ctx.fillRect(630, 48, 260, 54);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(420, 26, 180, 26);
      drawGlowDisc(ctx, 130, 232, 24, 140, 'rgba(0,245,255,0.9)', 'rgba(0,245,255,0.28)');
      drawGlowDisc(ctx, 880, 230, 24, 140, 'rgba(255,79,216,0.9)', 'rgba(255,79,216,0.28)');
      // Overhead soft bounce rim
      ctx.fillStyle = 'rgba(226,232,240,0.22)';
      ctx.fillRect(0, 250, W, 12);
    } else if (theme === 'arena') {
      for (const x of [128, 384, 640, 896]) {
        drawGlowDisc(ctx, x, 118, 18, 86, '#ffffff', 'rgba(254,243,199,0.5)');
      }
      ctx.fillStyle = 'rgba(56,189,248,0.85)';
      ctx.fillRect(40, 246, 360, 16);
      ctx.fillStyle = 'rgba(251,146,60,0.85)';
      ctx.fillRect(624, 246, 360, 16);
      // Warm stadium roof ring
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, 185);
      ctx.lineTo(W, 185);
      ctx.stroke();
    } else if (theme === 'sunburst' || theme === 'farm') {
      const sunX = theme === 'sunburst' ? 320 : 710;
      const sunY = theme === 'sunburst' ? 116 : 128;
      drawGlowDisc(ctx, sunX, sunY, 34, 175, '#ffffff', theme === 'farm' ? 'rgba(254,240,138,0.65)' : 'rgba(224,242,254,0.65)');
      // Soft reflected cloud bands
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (const [cx, cy, rw, rh] of [
        [150, 170, 90, 16],
        [520, 155, 130, 18],
        [860, 178, 100, 14],
        [680, 198, 70, 10],
      ]) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (theme === 'underwater') {
      drawGlowDisc(ctx, 512, 82, 42, 220, '#e0f2fe', 'rgba(34,211,238,0.45)');
      // Overhead surface caustic shimmer bars
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = 'rgba(165,243,252,0.22)';
        ctx.fillRect(60 + i * 120, 120 + (i % 3) * 18, 65, 12);
      }
    } else if (theme === 'snow') {
      drawGlowDisc(ctx, 290, 108, 30, 160, '#ffffff', 'rgba(186,230,253,0.6)');
      // Subtle aurora veil
      const aGrad = ctx.createLinearGradient(0, 40, W, 140);
      aGrad.addColorStop(0, 'rgba(56,189,248,0)');
      aGrad.addColorStop(0.45, 'rgba(125,211,252,0.35)');
      aGrad.addColorStop(0.75, 'rgba(196,181,253,0.25)');
      aGrad.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = aGrad;
      ctx.fillRect(0, 50, W, 90);
      // Bright snow ground bounce
      ctx.fillStyle = 'rgba(241,245,249,0.5)';
      ctx.fillRect(0, 276, W, 60);
    } else if (theme === 'haunted') {
      drawGlowDisc(ctx, 640, 118, 28, 130, '#fef9c3', 'rgba(192,132,252,0.38)');
      drawGlowDisc(ctx, 240, 232, 16, 90, 'rgba(251,146,60,0.65)', 'rgba(234,88,12,0.18)');
    } else if (theme === 'neon') {
      ctx.fillStyle = '#00f5ff';
      ctx.fillRect(60, 198, 360, 18);
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(604, 198, 360, 18);
      drawGlowDisc(ctx, 512, 188, 24, 160, '#fdf2f8', 'rgba(236,72,153,0.55)');
      ctx.fillStyle = 'rgba(168,85,247,0.45)';
      ctx.fillRect(180, 96, 220, 16);
      ctx.fillRect(620, 112, 220, 16);
    } else if (theme === 'magma') {
      drawGlowDisc(ctx, 512, 224, 40, 210, '#fef08a', 'rgba(249,115,22,0.6)');
      drawGlowDisc(ctx, 180, 288, 30, 140, 'rgba(251,146,60,0.65)', 'rgba(220,38,38,0.25)');
      drawGlowDisc(ctx, 840, 284, 30, 140, 'rgba(251,146,60,0.65)', 'rgba(220,38,38,0.25)');
    } else if (theme === 'rainbow') {
      const rColors = ['#ff3366', '#ff9900', '#ffe600', '#33ff77', '#00e5ff', '#818cf8', '#ff4fd8'];
      for (let i = 0; i < rColors.length; i++) {
        ctx.fillStyle = rColors[i];
        ctx.globalAlpha = 0.52;
        ctx.fillRect(i * (W / rColors.length), 140, W / rColors.length + 2, 18);
      }
      ctx.globalAlpha = 1;
      drawGlowDisc(ctx, 280, 108, 26, 150, '#ffffff', 'rgba(56,189,248,0.55)');
      drawGlowDisc(ctx, 760, 130, 24, 140, '#fef08a', 'rgba(244,114,182,0.55)');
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

/**
 * Richly textured 1024x1024 PBR road maps (albedo, bump, roughness, and optional emissive)
 * tailored to all 8 racing biomes.
 */
export function getRoadPBRTextures(track: TrackDef): PBRMapSet {
  const key = `road_pbr_1024_${track.id}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const S = 1024;
  const rng = mulberry32(track.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7));
  const [c, ctx] = makeCanvas(S, S);
  const [bc, bctx] = makeCanvas(S, S);
  const [rc, rctx] = makeCanvas(S, S);
  let ec: HTMLCanvasElement | undefined;
  let ectx: CanvasRenderingContext2D | undefined;

  const initEmissive = () => {
    [ec, ectx] = makeCanvas(S, S);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, S, S);
  };

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#cfcfcf';
  rctx.fillRect(0, 0, S, S);

  if (track.theme === 'sunburst') {
    // Crisp dark-gray aggregate asphalt with subtle racing line, lane markings & cat's-eye studs
    ctx.fillStyle = '#3c434f';
    ctx.fillRect(0, 0, S, S);

    // Subtle tonal asphalt paving bands
    for (let i = 0; i < 14; i++) {
      const bx = rng() * S;
      const bw = 60 + rng() * 140;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.035)';
      ctx.fillRect(bx, 0, bw, S);
    }

    // Fine aggregate micro-grain (multi-scale stones)
    for (let i = 0; i < 24000; i++) {
      const x = rng() * S;
      const y = rng() * S;
      const sz = rng() < 0.85 ? 2 : 3;
      const pick = rng();
      if (pick < 0.42) {
        ctx.fillStyle = 'rgba(226,232,240,0.08)';
        bctx.fillStyle = '#a8a8a8';
      } else if (pick < 0.88) {
        ctx.fillStyle = 'rgba(15,23,42,0.14)';
        bctx.fillStyle = '#525252';
      } else {
        ctx.fillStyle = 'rgba(148,163,184,0.16)';
        bctx.fillStyle = '#c8c8c8';
      }
      ctx.fillRect(x, y, sz, sz);
      bctx.fillRect(x, y, sz, sz);
    }

    // Darkened subtle tire rubber racing line (smoother specular sheen!)
    for (const cx of [276, 748]) {
      const rg = ctx.createLinearGradient(cx - 105, 0, cx + 105, 0);
      rg.addColorStop(0, 'rgba(15,20,28,0)');
      rg.addColorStop(0.5, 'rgba(12,16,24,0.28)');
      rg.addColorStop(1, 'rgba(15,20,28,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(cx - 105, 0, 210, S);

      const roughGrad = rctx.createLinearGradient(cx - 105, 0, cx + 105, 0);
      roughGrad.addColorStop(0, 'rgba(120,120,120,0)');
      roughGrad.addColorStop(0.5, 'rgba(105,105,105,0.85)');
      roughGrad.addColorStop(1, 'rgba(120,120,120,0)');
      rctx.fillStyle = roughGrad;
      rctx.fillRect(cx - 105, 0, 210, S);
    }

    // Faint longitudinal tar crack seams
    ctx.strokeStyle = 'rgba(15,23,42,0.32)';
    ctx.lineWidth = 2;
    bctx.strokeStyle = '#303030';
    bctx.lineWidth = 2;
    for (let s = 0; s < 3; s++) {
      let px = 140 + rng() * 744;
      ctx.beginPath();
      bctx.beginPath();
      ctx.moveTo(px, 0);
      bctx.moveTo(px, 0);
      for (let y = 64; y <= S; y += 64) {
        px += (rng() - 0.5) * 18;
        ctx.lineTo(px, y);
        bctx.lineTo(px, y);
      }
      ctx.stroke();
      bctx.stroke();
    }

    // Slight dark rubber curb margin shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(0, 0, 34, S);
    ctx.fillRect(S - 34, 0, 34, S);

    // Crisp painted white edge lines
    ctx.fillStyle = 'rgba(248,250,252,0.92)';
    ctx.fillRect(40, 0, 22, S);
    ctx.fillRect(S - 62, 0, 22, S);
    rctx.fillStyle = '#808080';
    rctx.fillRect(40, 0, 22, S);
    rctx.fillRect(S - 62, 0, 22, S);

    // Crisp double-dashed golden center racing stripes
    ctx.fillStyle = '#fbbf24';
    for (const dy of [52, 564]) {
      ctx.fillRect(496, dy, 32, 340);
      // Slight wear stipple across paint
      for (let w = 0; w < 60; w++) {
        ctx.fillStyle = 'rgba(60,67,79,0.25)';
        ctx.fillRect(496 + rng() * 32, dy + rng() * 340, 4, 3);
      }
      ctx.fillStyle = '#fbbf24';
    }

    // Reflective cat's-eye road studs along edges & center
    for (let y = 64; y < S; y += 128) {
      for (const sx of [51, 512, S - 51]) {
        const isCenter = sx === 512;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(sx - 9, y - 9, 18, 18);
        ctx.fillStyle = isCenter ? '#fde047' : '#f8fafc';
        ctx.fillRect(sx - 6, y - 5, 12, 10);
        bctx.fillStyle = '#f2f2f2';
        bctx.fillRect(sx - 9, y - 9, 18, 18);
        rctx.fillStyle = '#202020';
        rctx.fillRect(sx - 7, y - 7, 14, 14);
      }
    }
  } else if (track.theme === 'farm') {
    // Layered packed earth with darker tire ruts, pebbles & golden grass verges
    ctx.fillStyle = '#a96b2f';
    ctx.fillRect(0, 0, S, S);
    rctx.fillStyle = '#e5e5e5';
    rctx.fillRect(0, 0, S, S);

    // Layered soil mottling patches
    for (let i = 0; i < 64; i++) {
      const x = rng() * S;
      const y = rng() * S;
      const rx = 40 + rng() * 110;
      const ry = 80 + rng() * 190;
      ctx.fillStyle =
        rng() > 0.45 ? 'rgba(217,155,78,0.14)' : 'rgba(92,48,14,0.16)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine dirt grit & clods
    for (let i = 0; i < 20000; i++) {
      const x = rng() * S;
      const y = rng() * S;
      const light = rng() > 0.48;
      ctx.fillStyle = light ? 'rgba(254,243,199,0.14)' : 'rgba(69,26,3,0.18)';
      ctx.fillRect(x, y, 2 + (rng() > 0.8 ? 2 : 0), 2 + (rng() > 0.8 ? 2 : 0));
      bctx.fillStyle = light ? '#b4b4b4' : '#4c4c4c';
      bctx.fillRect(x, y, 3, 3);
    }

    // Darker compacted tire ruts
    for (const cx of [258, 766]) {
      const g = ctx.createLinearGradient(cx - 105, 0, cx + 105, 0);
      g.addColorStop(0, 'rgba(69,26,3,0)');
      g.addColorStop(0.5, 'rgba(68,36,10,0.42)');
      g.addColorStop(1, 'rgba(69,26,3,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 105, 0, 210, S);

      bctx.fillStyle = '#565656';
      bctx.fillRect(cx - 58, 0, 116, S);
      rctx.fillStyle = '#9e9e9e';
      rctx.fillRect(cx - 64, 0, 128, S);
    }

    // Scattered small pebbles
    for (let i = 0; i < 420; i++) {
      const x = 68 + rng() * (S - 136);
      const y = rng() * S;
      const rx = 2.5 + rng() * 5;
      const ry = 2 + rng() * 4;
      const v = 130 + Math.floor(rng() * 70);
      ctx.fillStyle = `rgb(${v},${v - 14},${v - 32})`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      bctx.fillStyle = '#d6d6d6';
      bctx.beginPath();
      bctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      bctx.fill();
    }

    // Golden-green tufted grass verges
    for (const side of [0, 1]) {
      const gx0 = side === 0 ? 0 : S - 72;
      const gg = ctx.createLinearGradient(
        side === 0 ? 0 : S,
        0,
        side === 0 ? 92 : S - 92,
        0
      );
      gg.addColorStop(0, '#4d7c0f');
      gg.addColorStop(0.55, '#84cc16');
      gg.addColorStop(0.85, 'rgba(234,179,8,0.65)');
      gg.addColorStop(1, 'rgba(169,107,47,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(side === 0 ? 0 : S - 92, 0, 92, S);

      for (let i = 0; i < 650; i++) {
        const x = gx0 + rng() * 72;
        const y = rng() * S;
        ctx.fillStyle = rng() > 0.4 ? '#a3e635' : '#facc15';
        ctx.fillRect(x, y, 2, 7 + rng() * 7);
        bctx.fillStyle = '#c0c0c0';
        bctx.fillRect(x, y, 2, 6);
      }
    }

    // Soft cream center dashes
    ctx.fillStyle = 'rgba(254,243,199,0.72)';
    ctx.fillRect(498, 60, 28, 320);
    ctx.fillRect(498, 572, 28, 320);
  } else if (track.theme === 'underwater') {
    // Turquoise reef stone tiles with shimmering caustic webbing & coral flecks
    ctx.fillStyle = '#0b667d';
    ctx.fillRect(0, 0, S, S);
    rctx.fillStyle = '#3c3c3c';
    rctx.fillRect(0, 0, S, S);
    bctx.fillStyle = '#303030';
    bctx.fillRect(0, 0, S, S);

    // Beveled turquoise sandstone blocks
    const rows = 8;
    const cols = 4;
    const th = S / rows;
    const tw = S / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (tw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const x = col * tw + off;
        const y = r * th;
        const tint = Math.floor(rng() * 18);
        ctx.fillStyle = `rgb(${10 + tint},${102 + tint},${128 + tint})`;
        ctx.fillRect(x + 5, y + 5, tw - 10, th - 10);

        // Bevel highlights
        ctx.strokeStyle = 'rgba(165,243,252,0.22)';
        ctx.lineWidth = 4;
        ctx.strokeRect(x + 8, y + 8, tw - 16, th - 16);

        bctx.fillStyle = '#b4b4b4';
        bctx.fillRect(x + 7, y + 7, tw - 14, th - 14);
        bctx.strokeStyle = '#d8d8d8';
        bctx.lineWidth = 4;
        bctx.strokeRect(x + 9, y + 9, tw - 18, th - 18);
      }
    }

    // Subtle coral & shell flecks embedded in reef stone
    const flecks = ['#f472b6', '#fb923c', '#fde047', '#e0f2fe', '#c084fc'];
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = flecks[Math.floor(rng() * flecks.length)];
      ctx.globalAlpha = 0.25 + rng() * 0.2;
      ctx.beginPath();
      ctx.arc(rng() * S, rng() * S, 1.5 + rng() * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Shimmering caustic light webbing
    initEmissive();
    for (let layer = 0; layer < 2; layer++) {
      ctx.strokeStyle = layer === 0 ? 'rgba(103,232,249,0.34)' : 'rgba(224,242,254,0.32)';
      ctx.lineWidth = layer === 0 ? 11 : 4;
      ectx!.strokeStyle = layer === 0 ? 'rgba(34,211,238,0.32)' : 'rgba(165,243,252,0.4)';
      ectx!.lineWidth = layer === 0 ? 8 : 3;
      for (let i = 0; i < 52; i++) {
        const cx = rng() * S;
        const cy = rng() * S;
        const rx = 42 + rng() * 88;
        const ry = rx * (0.55 + rng() * 0.35);
        const rot = rng() * Math.PI;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
        ctx.stroke();
        ectx!.beginPath();
        ectx!.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
        ectx!.stroke();
      }
    }

    // Glowing aqua lane edges & center dashes
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(34, 0, 26, S);
    ctx.fillRect(S - 60, 0, 26, S);
    ectx!.fillStyle = '#22d3ee';
    ectx!.fillRect(34, 0, 26, S);
    ectx!.fillRect(S - 60, 0, 26, S);

    ctx.fillStyle = 'rgba(224,242,254,0.88)';
    for (const dy of [52, 564]) {
      ctx.fillRect(496, dy, 32, 340);
      ectx!.fillStyle = 'rgba(125,211,252,0.45)';
      ectx!.fillRect(496, dy, 32, 340);
    }
  } else if (track.theme === 'snow') {
    // Frosted alpine packed road with crisp tire grooves & sparkly ice crystal roughness patches
    ctx.fillStyle = '#8b9cb2';
    ctx.fillRect(0, 0, S, S);
    rctx.fillStyle = '#d4d4d4';
    rctx.fillRect(0, 0, S, S);

    // Packed snow drift mottling
    for (let i = 0; i < 90; i++) {
      const x = rng() * S;
      const y = rng() * S;
      const rx = 50 + rng() * 140;
      const ry = 35 + rng() * 90;
      ctx.fillStyle = rng() > 0.35 ? 'rgba(241,245,249,0.22)' : 'rgba(51,65,85,0.12)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine frost & ice micro-grain
    for (let i = 0; i < 20000; i++) {
      const x = rng() * S;
      const y = rng() * S;
      const isIce = rng() > 0.32;
      ctx.fillStyle = isIce ? 'rgba(248,250,252,0.34)' : 'rgba(51,65,85,0.18)';
      ctx.fillRect(x, y, 2, 2);
      bctx.fillStyle = isIce ? '#c8c8c8' : '#585858';
      bctx.fillRect(x, y, 2, 2);
    }

    // Sparkly glazed ice crystal roughness patches
    for (let i = 0; i < 42; i++) {
      const cx = 80 + rng() * (S - 160);
      const cy = rng() * S;
      const rx = 28 + rng() * 72;
      const ry = 40 + rng() * 110;
      ctx.fillStyle = 'rgba(186,230,253,0.24)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, (rng() - 0.5) * 0.5, 0, Math.PI * 2);
      ctx.fill();
      rctx.fillStyle = '#282828';
      rctx.beginPath();
      rctx.ellipse(cx, cy, rx, ry, (rng() - 0.5) * 0.5, 0, Math.PI * 2);
      rctx.fill();
    }

    // Tiny specular ice sparkles in roughness map
    for (let i = 0; i < 1600; i++) {
      const x = rng() * S;
      const y = rng() * S;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(x, y, 2, 2);
      rctx.fillStyle = '#141414';
      rctx.fillRect(x, y, 3, 3);
    }

    // Crisp dual tire grooves
    for (const cx of [268, 756]) {
      ctx.fillStyle = 'rgba(71,85,105,0.34)';
      ctx.fillRect(cx - 56, 0, 112, S);
      ctx.fillStyle = 'rgba(186,230,253,0.35)';
      ctx.fillRect(cx - 38, 0, 76, S);
      bctx.fillStyle = '#4a4a4a';
      bctx.fillRect(cx - 52, 0, 104, S);
      rctx.fillStyle = '#383838';
      rctx.fillRect(cx - 52, 0, 104, S);
    }

    // Snowbank shoulders
    const sbL = ctx.createLinearGradient(0, 0, 96, 0);
    sbL.addColorStop(0, '#ffffff');
    sbL.addColorStop(0.65, 'rgba(241,245,249,0.85)');
    sbL.addColorStop(1, 'rgba(241,245,249,0)');
    ctx.fillStyle = sbL;
    ctx.fillRect(0, 0, 96, S);

    const sbR = ctx.createLinearGradient(S, 0, S - 96, 0);
    sbR.addColorStop(0, '#ffffff');
    sbR.addColorStop(0.65, 'rgba(241,245,249,0.85)');
    sbR.addColorStop(1, 'rgba(241,245,249,0)');
    ctx.fillStyle = sbR;
    ctx.fillRect(S - 96, 0, 96, S);

    // Ice-blue center dashes
    ctx.fillStyle = '#0284c7';
    for (const dy of [48, 560]) {
      ctx.fillRect(496, dy, 32, 340);
    }
  } else if (track.theme === 'haunted') {
    // Wet moonlit beveled cobblestones with dark mossy mortar & puddle specular reflections
    ctx.fillStyle = '#151c1a'; // Dark mossy mortar
    ctx.fillRect(0, 0, S, S);
    bctx.fillStyle = '#1a1a1a';
    bctx.fillRect(0, 0, S, S);
    rctx.fillStyle = '#b4b4b4';
    rctx.fillRect(0, 0, S, S);

    // Moss patches inside mortar joints
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(34,84,61,0.45)' : 'rgba(54,83,20,0.35)';
      ctx.beginPath();
      ctx.arc(rng() * S, rng() * S, 6 + rng() * 14, 0, Math.PI * 2);
      ctx.fill();
    }

    const rowCount = 20;
    const rowH = S / rowCount;
    for (let row = 0; row < rowCount; row++) {
      const y = row * rowH;
      let x = -((row % 2) * 38);
      while (x < S) {
        const w = 54 + Math.floor(rng() * 34);
        const h = rowH - 6;
        const base = 46 + Math.floor(rng() * 32);
        const blueShift = 14 + Math.floor(rng() * 14);

        // Beveled dark stone rim
        ctx.fillStyle = `rgb(${base - 12},${base - 10},${base + blueShift - 8})`;
        ctx.fillRect(x + 3, y + 3, w - 6, h);

        // Crowned stone top
        const g = ctx.createLinearGradient(x + 6, y + 5, x + w - 6, y + h);
        g.addColorStop(0, `rgb(${base + 18},${base + 20},${base + blueShift + 22})`);
        g.addColorStop(0.55, `rgb(${base + 4},${base + 6},${base + blueShift + 8})`);
        g.addColorStop(1, `rgb(${base - 8},${base - 6},${base + blueShift - 4})`);
        ctx.fillStyle = g;
        ctx.fillRect(x + 6, y + 6, w - 12, h - 6);

        bctx.fillStyle = '#c8c8c8';
        bctx.fillRect(x + 6, y + 6, w - 12, h - 6);
        bctx.fillStyle = '#909090';
        bctx.fillRect(x + 3, y + 3, w - 6, 3);

        rctx.fillStyle = rng() > 0.4 ? '#6e6e6e' : '#888888';
        rctx.fillRect(x + 5, y + 5, w - 10, h - 4);

        x += w;
      }
    }

    // Wet moonlit mirror puddles (very low roughness!)
    for (let i = 0; i < 18; i++) {
      const px = 80 + rng() * (S - 160);
      const py = rng() * S;
      const rx = 44 + rng() * 92;
      const ry = 32 + rng() * 76;
      const rot = rng() * Math.PI;
      ctx.fillStyle = 'rgba(192,132,252,0.08)';
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();

      rctx.fillStyle = '#121212';
      rctx.beginPath();
      rctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      rctx.fill();

      bctx.fillStyle = '#828282';
      bctx.beginPath();
      bctx.ellipse(px, py, rx * 0.9, ry * 0.9, rot, 0, Math.PI * 2);
      bctx.fill();
    }

    // Spectral violet edge rails & amber center dashes
    initEmissive();
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(34, 0, 22, S);
    ctx.fillRect(S - 56, 0, 22, S);
    ectx!.fillStyle = 'rgba(168,85,247,0.55)';
    ectx!.fillRect(34, 0, 22, S);
    ectx!.fillRect(S - 56, 0, 22, S);

    ctx.fillStyle = '#fb923c';
    for (const dy of [56, 568]) {
      ctx.fillRect(498, dy, 28, 320);
      ectx!.fillStyle = 'rgba(249,115,22,0.4)';
      ectx!.fillRect(498, dy, 28, 320);
    }
  } else if (track.theme === 'neon') {
    // Dark wet carbon highway with glowing magenta/cyan lane gridlines & rain streaks
    initEmissive();
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, S, S);
    rctx.fillStyle = '#4a4a4a';
    rctx.fillRect(0, 0, S, S);

    // Subtle carbon-fiber diagonal micro-weave
    for (let y = 0; y < S; y += 16) {
      for (let x = 0; x < S; x += 16) {
        const alt = ((x + y) / 16) % 2 === 0;
        ctx.fillStyle = alt ? 'rgba(30,41,59,0.45)' : 'rgba(15,23,42,0.2)';
        ctx.fillRect(x, y, 8, 8);
        ctx.fillRect(x + 8, y + 8, 8, 8);
        bctx.fillStyle = alt ? '#969696' : '#6c6c6c';
        bctx.fillRect(x, y, 8, 8);
      }
    }

    // Wet rain streaks & glossy specular puddle pools
    for (let i = 0; i < 240; i++) {
      const rx = rng() * S;
      const ry = rng() * S;
      const len = 45 + rng() * 140;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(0,245,255,0.04)' : 'rgba(236,72,153,0.04)';
      ctx.fillRect(rx, ry, 2, len);
      rctx.fillStyle = '#181818';
      rctx.fillRect(rx, ry, 3, len);
    }
    for (let i = 0; i < 14; i++) {
      rctx.fillStyle = '#101010';
      rctx.beginPath();
      rctx.ellipse(rng() * S, rng() * S, 64 + rng() * 90, 40 + rng() * 75, rng(), 0, Math.PI * 2);
      rctx.fill();
    }

    // Glowing cyan transverse grid lines
    ctx.strokeStyle = 'rgba(0,245,255,0.34)';
    ctx.lineWidth = 4;
    ectx!.strokeStyle = 'rgba(0,245,255,0.6)';
    ectx!.lineWidth = 3;
    for (let y = 0; y < S; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
      ectx!.beginPath();
      ectx!.moveTo(0, y);
      ectx!.lineTo(S, y);
      ectx!.stroke();
    }

    // Thin inner magenta perspective guide rails
    for (const gx of [256, 768]) {
      ctx.fillStyle = 'rgba(236,72,153,0.38)';
      ctx.fillRect(gx - 3, 0, 6, S);
      ectx!.fillStyle = 'rgba(236,72,153,0.65)';
      ectx!.fillRect(gx - 3, 0, 6, S);
    }

    // Bold glowing outer magenta edge strips + cyan center dashes
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(32, 0, 26, S);
    ctx.fillRect(S - 58, 0, 26, S);
    ectx!.fillStyle = '#ff2ec4';
    ectx!.fillRect(32, 0, 26, S);
    ectx!.fillRect(S - 58, 0, 26, S);

    ctx.fillStyle = '#00f5ff';
    ectx!.fillStyle = '#00f5ff';
    for (const dy of [52, 564]) {
      ctx.fillRect(496, dy, 32, 340);
      ectx!.fillRect(496, dy, 32, 340);
    }
  } else if (track.theme === 'magma') {
    // Cracked obsidian stone blocks with glowing molten lava seams + emissiveMap
    initEmissive();
    ctx.fillStyle = '#ff5500';
    ctx.fillRect(0, 0, S, S);
    ectx!.fillStyle = '#ff4d00';
    ectx!.fillRect(0, 0, S, S);
    bctx.fillStyle = '#181818';
    bctx.fillRect(0, 0, S, S);
    rctx.fillStyle = '#a8a8a8';
    rctx.fillRect(0, 0, S, S);

    // Hot yellow core along mortar seams
    const rows = 8;
    const cols = 4;
    const bh = S / rows;
    const bw = S / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (bw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const x = col * bw + off;
        const y = r * bh;

        // Bright orange-yellow lava rim around block
        ectx!.strokeStyle = '#fde047';
        ectx!.lineWidth = 4;
        ectx!.strokeRect(x + 4, y + 4, bw - 8, bh - 8);

        // Dark cooling obsidian stone block
        const shade = 28 + Math.floor(rng() * 18);
        ctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 3})`;
        ctx.fillRect(x + 7, y + 7, bw - 14, bh - 14);
        ectx!.fillStyle = '#000000';
        ectx!.fillRect(x + 9, y + 9, bw - 18, bh - 18);

        // Heat-scorched edge gradient
        const glowEdge = ctx.createRadialGradient(
          x + bw / 2,
          y + bh / 2,
          Math.min(bw, bh) * 0.25,
          x + bw / 2,
          y + bh / 2,
          Math.max(bw, bh) * 0.62
        );
        glowEdge.addColorStop(0, 'rgba(0,0,0,0)');
        glowEdge.addColorStop(1, 'rgba(249,115,22,0.22)');
        ctx.fillStyle = glowEdge;
        ctx.fillRect(x + 7, y + 7, bw - 14, bh - 14);

        bctx.fillStyle = '#c4c4c4';
        bctx.fillRect(x + 8, y + 8, bw - 16, bh - 16);
        rctx.fillStyle = rng() > 0.5 ? '#585858' : '#787878';
        rctx.fillRect(x + 8, y + 8, bw - 16, bh - 16);

        // Jagged glowing lava fissure cracking across some obsidian blocks
        if (rng() < 0.48) {
          let fx = x + 16 + rng() * (bw - 32);
          let fy = y + 8;
          ectx!.strokeStyle = '#ff6b00';
          ectx!.lineWidth = 3.5;
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 4;
          bctx.strokeStyle = '#242424';
          bctx.lineWidth = 5;
          ctx.beginPath();
          ectx!.beginPath();
          bctx.beginPath();
          ctx.moveTo(fx, fy);
          ectx!.moveTo(fx, fy);
          bctx.moveTo(fx, fy);
          for (let st = 0; st < 4; st++) {
            fx += (rng() - 0.5) * 42;
            fy += bh * 0.22;
            ctx.lineTo(fx, fy);
            ectx!.lineTo(fx, fy);
            bctx.lineTo(fx, fy);
          }
          ctx.stroke();
          ectx!.stroke();
          bctx.stroke();
        }
      }
    }

    // Molten obsidian texture grain
    for (let i = 0; i < 10000; i++) {
      const x = rng() * S;
      const y = rng() * S;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Bright ember lane lines & center dashes
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(32, 0, 24, S);
    ctx.fillRect(S - 56, 0, 24, S);
    ectx!.fillStyle = '#ff6b00';
    ectx!.fillRect(32, 0, 24, S);
    ectx!.fillRect(S - 56, 0, 24, S);

    ctx.fillStyle = '#fde047';
    ectx!.fillStyle = '#f97316';
    for (const dy of [52, 564]) {
      ctx.fillRect(496, dy, 32, 340);
      ectx!.fillRect(496, dy, 32, 340);
    }
  } else {
    // Rainbow: Rich jewel-toned crystal prism glass (zero blinding white blowout!)
    initEmissive();
    rctx.fillStyle = '#181818';
    rctx.fillRect(0, 0, S, S);

    const grad = ctx.createLinearGradient(0, 0, S, 0);
    grad.addColorStop(0.0, '#c026d3');
    grad.addColorStop(0.17, '#e11d48');
    grad.addColorStop(0.34, '#d97706');
    grad.addColorStop(0.50, '#059669');
    grad.addColorStop(0.66, '#0284c7');
    grad.addColorStop(0.83, '#4f46e5');
    grad.addColorStop(1.0, '#9333ea');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);

    const eGrad = ectx!.createLinearGradient(0, 0, S, 0);
    eGrad.addColorStop(0.0, '#581c87');
    eGrad.addColorStop(0.25, '#831843');
    eGrad.addColorStop(0.50, '#065f46');
    eGrad.addColorStop(0.75, '#0c4a6e');
    eGrad.addColorStop(1.0, '#3b0764');
    ectx!.fillStyle = eGrad;
    ectx!.fillRect(0, 0, S, S);

    // Subtle crystalline diagonal prism facets
    const tile = 128;
    for (let y = 0; y < S; y += tile) {
      for (let x = 0; x < S; x += tile) {
        const bright = ((x + y) / tile) % 2 === 0;
        ctx.fillStyle = bright ? 'rgba(255,255,255,0.09)' : 'rgba(10,15,35,0.16)';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + tile, y);
        ctx.lineTo(x, y + tile);
        ctx.closePath();
        ctx.fill();

        bctx.fillStyle = bright ? '#b4b4b4' : '#747474';
        bctx.fillRect(x + 4, y + 4, tile - 8, tile - 8);
      }
    }

    // Sleek dark-glass prism grid seams + fine silver edge sheen
    ctx.strokeStyle = 'rgba(226,232,240,0.42)';
    ctx.lineWidth = 4;
    ectx!.strokeStyle = 'rgba(125,211,252,0.38)';
    ectx!.lineWidth = 3;
    bctx.strokeStyle = '#303030';
    bctx.lineWidth = 7;
    for (let y = 0; y <= S; y += tile) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
      ectx!.beginPath();
      ectx!.moveTo(0, y);
      ectx!.lineTo(S, y);
      ectx!.stroke();
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(S, y);
      bctx.stroke();
    }
    for (let x = 0; x <= S; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, S);
      ctx.stroke();
      bctx.beginPath();
      bctx.moveTo(x, 0);
      bctx.lineTo(x, S);
      bctx.stroke();
    }

    // Shimmering stardust flecks
    for (let i = 0; i < 240; i++) {
      const sx = rng() * S;
      const sy = rng() * S;
      const sr = 1.5 + rng() * 3.5;
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ectx!.fillStyle = 'rgba(255,255,255,0.9)';
      ectx!.beginPath();
      ectx!.arc(sx, sy, sr * 0.9, 0, Math.PI * 2);
      ectx!.fill();
    }

    // Crisp outer gold-white glowing rails
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(26, 0, 22, S);
    ctx.fillRect(S - 48, 0, 22, S);
    ectx!.fillStyle = '#fef9c3';
    ectx!.fillRect(26, 0, 22, S);
    ectx!.fillRect(S - 48, 0, 22, S);
  }

  const map = finalizeTex(c, 1, 1, true);
  const bumpMap = finalizeTex(bc, 1, 1, false);
  const roughnessMap = finalizeTex(rc, 1, 1, false);
  const emissiveMap = ec ? finalizeTex(ec, 1, 1, true) : undefined;

  const set: PBRMapSet = { map, bumpMap, roughnessMap, emissiveMap };
  textureCache.set(key, set);
  return set;
}

/**
 * Tileable 512x512 ground terrain PBR textures so surrounding biome ground planes
 * (meadow grass, seabed sand, alpine snow, graveyard turf, volcanic ash, pasture)
 * look richly detailed instead of flat colors.
 */
export function getTerrainTexture(theme: TrackTheme | EnvTheme): PBRMapSet {
  const key = `terrain_${theme}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const S = 512;
  const rng = mulberry32(theme.split('').reduce((a, ch) => a * 41 + ch.charCodeAt(0), 19));
  const [c, ctx] = makeCanvas(S, S);
  const [bc, bctx] = makeCanvas(S, S);
  const [rc, rctx] = makeCanvas(S, S);
  let ec: HTMLCanvasElement | undefined;
  let ectx: CanvasRenderingContext2D | undefined;

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#dcdcdc';
  rctx.fillRect(0, 0, S, S);

  if (theme === 'sunburst') {
    ctx.fillStyle = '#2f9e59';
    ctx.fillRect(0, 0, S, S);
    // Subtle sun-dappled meadow bands
    for (let y = 0; y < S; y += 64) {
      ctx.fillStyle = (y / 64) % 2 === 0 ? 'rgba(74,222,128,0.12)' : 'rgba(21,128,61,0.14)';
      ctx.fillRect(0, y, S, 64);
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(134,239,172,0.14)' : 'rgba(20,83,45,0.16)';
      ctx.beginPath();
      ctx.ellipse(rng() * S, rng() * S, 24 + rng() * 68, 20 + rng() * 54, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 8500; i++) {
      const x = rng() * S;
      const y = rng() * S;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(187,247,208,0.22)' : 'rgba(20,83,45,0.26)';
      ctx.fillRect(x, y, 2, 5);
      bctx.fillStyle = rng() > 0.5 ? '#b0b0b0' : '#585858';
      bctx.fillRect(x, y, 2, 4);
    }
    // Tiny scattered wildflowers
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = rng() > 0.45 ? '#fef08a' : rng() > 0.5 ? '#ffffff' : '#fda4af';
      ctx.fillRect(rng() * S, rng() * S, 3, 3);
    }
  } else if (theme === 'farm') {
    ctx.fillStyle = '#6ea016';
    ctx.fillRect(0, 0, S, S);
    // Plowed/mowed golden-green pasture rows
    for (let x = 0; x < S; x += 32) {
      ctx.fillStyle = (x / 32) % 2 === 0 ? 'rgba(234,179,8,0.14)' : 'rgba(77,124,15,0.16)';
      ctx.fillRect(x, 0, 32, S);
    }
    for (let i = 0; i < 8500; i++) {
      const x = rng() * S;
      const y = rng() * S;
      ctx.fillStyle = rng() > 0.55 ? 'rgba(250,204,21,0.22)' : 'rgba(54,83,20,0.25)';
      ctx.fillRect(x, y, 2, 6);
      bctx.fillStyle = rng() > 0.5 ? '#b8b8b8' : '#525252';
      bctx.fillRect(x, y, 2, 4);
    }
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = rng() > 0.5 ? '#fef3c7' : '#facc15';
      ctx.fillRect(rng() * S, rng() * S, 3, 3);
    }
  } else if (theme === 'underwater') {
    // Rippled sandy seabed with faint caustic shadow mottling
    ctx.fillStyle = '#0f5c73';
    ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 16) {
      ctx.strokeStyle = 'rgba(125,211,252,0.16)';
      ctx.lineWidth = 6;
      bctx.strokeStyle = '#b8b8b8';
      bctx.lineWidth = 6;
      ctx.beginPath();
      bctx.beginPath();
      for (let x = 0; x <= S; x += 32) {
        const wy = y + Math.sin((x / S) * Math.PI * 4 + y * 0.08) * 5;
        if (x === 0) {
          ctx.moveTo(x, wy);
          bctx.moveTo(x, wy);
        } else {
          ctx.lineTo(x, wy);
          bctx.lineTo(x, wy);
        }
      }
      ctx.stroke();
      bctx.stroke();
    }
    for (let i = 0; i < 7500; i++) {
      const x = rng() * S;
      const y = rng() * S;
      ctx.fillStyle = rng() > 0.45 ? 'rgba(224,242,254,0.14)' : 'rgba(8,51,68,0.22)';
      ctx.fillRect(x, y, 2, 2);
    }
    for (let i = 0; i < 24; i++) {
      ctx.strokeStyle = 'rgba(103,232,249,0.2)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(rng() * S, rng() * S, 24 + rng() * 44, 16 + rng() * 28, rng() * Math.PI, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (theme === 'snow') {
    // Windswept alpine snowdrifts with icy sparkle roughness
    ctx.fillStyle = '#e8f1f8';
    ctx.fillRect(0, 0, S, S);
    rctx.fillStyle = '#c4c4c4';
    rctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 36; i++) {
      const x = rng() * S;
      const y = rng() * S;
      const rx = 50 + rng() * 110;
      const ry = 18 + rng() * 34;
      ctx.fillStyle = rng() > 0.4 ? 'rgba(255,255,255,0.45)' : 'rgba(148,163,184,0.22)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, -0.25, 0, Math.PI * 2);
      ctx.fill();
      bctx.fillStyle = rng() > 0.4 ? '#c4c4c4' : '#646464';
      bctx.beginPath();
      bctx.ellipse(x, y, rx, ry, -0.25, 0, Math.PI * 2);
      bctx.fill();
    }
    for (let i = 0; i < 2200; i++) {
      const x = rng() * S;
      const y = rng() * S;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(x, y, 2, 2);
      rctx.fillStyle = '#181818';
      rctx.fillRect(x, y, 2, 2);
    }
  } else if (theme === 'haunted') {
    // Dark mossy graveyard turf with dead leaves & pebbles
    ctx.fillStyle = '#161724';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(30,58,42,0.32)' : 'rgba(76,29,149,0.2)';
      ctx.beginPath();
      ctx.ellipse(rng() * S, rng() * S, 24 + rng() * 64, 18 + rng() * 48, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 7000; i++) {
      const x = rng() * S;
      const y = rng() * S;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(71,85,105,0.22)' : 'rgba(15,10,28,0.38)';
      ctx.fillRect(x, y, 2, 4);
      bctx.fillStyle = rng() > 0.5 ? '#a8a8a8' : '#4a4a4a';
      bctx.fillRect(x, y, 3, 3);
    }
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(120,53,15,0.45)' : 'rgba(100,116,139,0.35)';
      ctx.fillRect(rng() * S, rng() * S, 4, 2);
    }
  } else if (theme === 'magma') {
    // Volcanic ash & cracked basalt crust with subtle glowing ember fissures
    [ec, ectx] = makeCanvas(S, S);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#231b19';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 7000; i++) {
      const x = rng() * S;
      const y = rng() * S;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(87,83,78,0.2)' : 'rgba(12,10,9,0.35)';
      ctx.fillRect(x, y, 3, 3);
      bctx.fillStyle = rng() > 0.5 ? '#b4b4b4' : '#404040';
      bctx.fillRect(x, y, 3, 3);
    }
    for (let i = 0; i < 20; i++) {
      let fx = rng() * S;
      let fy = rng() * S;
      ctx.strokeStyle = 'rgba(249,115,22,0.55)';
      ctx.lineWidth = 3;
      ectx.strokeStyle = '#ff5500';
      ectx.lineWidth = 2.5;
      ctx.beginPath();
      ectx.beginPath();
      ctx.moveTo(fx, fy);
      ectx.moveTo(fx, fy);
      for (let st = 0; st < 5; st++) {
        fx += (rng() - 0.5) * 44;
        fy += (rng() - 0.5) * 44;
        ctx.lineTo(fx, fy);
        ectx.lineTo(fx, fy);
      }
      ctx.stroke();
      ectx.stroke();
    }
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 2000; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(rng() * S, rng() * S, 2, 2);
    }
  }

  const repeat = theme === 'magma' ? 10 : 28;
  const set: PBRMapSet = {
    map: finalizeTex(c, repeat, repeat, true),
    bumpMap: finalizeTex(bc, repeat, repeat, false),
    roughnessMap: finalizeTex(rc, repeat, repeat, false),
    emissiveMap: ec ? finalizeTex(ec, repeat, repeat, true) : undefined,
  };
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

  ctx.fillStyle = '#090e1c';
  ctx.fillRect(0, 0, 256, 512);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 512);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, 256, 512);

  const rng = mulberry32(accentHex.charCodeAt(1) * 97 + accentHex.charCodeAt(3) * 13);
  for (let y = 12; y < 500; y += 22) {
    // Occasional glowing architectural ribbon floor
    if (rng() < 0.08) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, y, 256, 8);
      ectx.fillStyle = accentHex;
      ectx.fillRect(0, y, 256, 8);
      continue;
    }
    for (let x = 10; x < 246; x += 24) {
      const lit = rng() < 0.58;
      const warm = rng() < 0.34;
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

  const S = 512;
  const rng = mulberry32(99173);
  const [c, ctx] = makeCanvas(S, S);
  const [bc, bctx] = makeCanvas(S, S);

  ctx.fillStyle = '#9a3412';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#383838';
  bctx.fillRect(0, 0, S, S);

  // Glowing molten veins & convection pools
  for (let i = 0; i < 64; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 24 + rng() * 58;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.4, '#ff5500');
    g.addColorStop(0.75, '#dc2626');
    g.addColorStop(1, 'rgba(69,10,10,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark cooling basalt crust islands with raised bump
  ctx.fillStyle = 'rgba(24, 12, 8, 0.78)';
  bctx.fillStyle = '#d4d4d4';
  for (let i = 0; i < 42; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const rx = 18 + rng() * 38;
    const ry = 14 + rng() * 28;
    const rot = rng() * Math.PI;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
    bctx.beginPath();
    bctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    bctx.fill();
  }

  const map = finalizeTex(c, 12, 12, true);
  const bumpMap = finalizeTex(bc, 12, 12, false);
  const set: PBRMapSet = { map, bumpMap, emissiveMap: map };
  textureCache.set(key, set);
  return set;
}

export const windUniforms = { uWindTime: { value: 0 } };

export function updateWindTime(time: number): void {
  windUniforms.uWindTime.value = time;
}

export function applyWindShader(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  amp = 0.28,
  speed = 2.1,
  heightBias = 0.14
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.vertexShader = `uniform float uWindTime;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float wFactor = clamp(position.y * ${heightBias.toFixed(3)}, 0.0, 2.5);
      float wPhase = uWindTime * ${speed.toFixed(2)} + position.x * 0.45 + position.z * 0.45;
      #ifdef USE_INSTANCING
        wPhase += instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.19;
      #endif
      transformed.x += sin(wPhase) * ${amp.toFixed(3)} * wFactor;
      transformed.z += cos(wPhase * 0.83) * ${(amp * 0.72).toFixed(3)} * wFactor;`
    );
  };
  mat.customProgramCacheKey = () => `wind_${amp}_${speed}_${heightBias}`;
}

export function getGoldCoinTextures(): PBRMapSet {
  const key = 'gold_coin_pbr';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const S = 512;
  const H = S * 0.5;
  const [c, ctx] = makeCanvas(S, S);
  const [bc, bctx] = makeCanvas(S, S);
  const [rc, rctx] = makeCanvas(S, S);

  const grad = ctx.createRadialGradient(H * 0.85, H * 0.82, 12, H, H, H);
  grad.addColorStop(0.0, '#fff4b8');
  grad.addColorStop(0.32, '#ffd54f');
  grad.addColorStop(0.75, '#eab308');
  grad.addColorStop(1.0, '#b45309');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#242424';
  rctx.fillRect(0, 0, S, S);

  // Subtle brushed metal radial streaks
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(120,53,15,0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(H + Math.cos(a) * 58, H + Math.sin(a) * 58);
    ctx.lineTo(H + Math.cos(a) * 238, H + Math.sin(a) * 238);
    ctx.stroke();
  }

  // Raised milled outer rim & beaded ring
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 28;
  ctx.beginPath();
  ctx.arc(H, H, 224, 0, Math.PI * 2);
  ctx.stroke();

  bctx.strokeStyle = '#f2f2f2';
  bctx.lineWidth = 30;
  bctx.beginPath();
  bctx.arc(H, H, 224, 0, Math.PI * 2);
  bctx.stroke();

  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const bx = H + Math.cos(a) * 194;
    const by = H + Math.sin(a) * 194;
    bctx.fillStyle = '#e0e0e0';
    bctx.beginPath();
    bctx.arc(bx, by, 7, 0, Math.PI * 2);
    bctx.fill();
    ctx.fillStyle = 'rgba(254,240,138,0.6)';
    ctx.beginPath();
    ctx.arc(bx, by, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Embossed center vertical crest & recessed bevel
  ctx.fillStyle = '#b45309';
  ctx.fillRect(H - 28, H - 108, 56, 216);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(H - 20, H - 100, 40, 200);
  bctx.fillStyle = '#e8e8e8';
  bctx.fillRect(H - 24, H - 104, 48, 208);
  rctx.fillStyle = '#181818';
  rctx.fillRect(H - 24, H - 104, 48, 208);

  const set: PBRMapSet = {
    map: finalizeTex(c, 1, 1, true),
    bumpMap: finalizeTex(bc, 1, 1, false),
    roughnessMap: finalizeTex(rc, 1, 1, false),
  };
  textureCache.set(key, set);
  return set;
}

export function getCarbonWeaveTextures(): PBRMapSet {
  const key = 'carbon_weave_pbr';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  const [bc, bctx] = makeCanvas(S, S);
  const [rc, rctx] = makeCanvas(S, S);

  ctx.fillStyle = '#0d1118';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#525252';
  rctx.fillRect(0, 0, S, S);

  const cell = 16;
  for (let y = 0; y < S; y += cell) {
    for (let x = 0; x < S; x += cell) {
      const diag = ((x / cell) + (y / cell)) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, x + cell, y + cell);
      if (diag) {
        g.addColorStop(0, '#1e293b');
        g.addColorStop(0.5, '#334155');
        g.addColorStop(1, '#0f172a');
      } else {
        g.addColorStop(0, '#090d16');
        g.addColorStop(0.5, '#1e293b');
        g.addColorStop(1, '#090d16');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cell, cell);
      bctx.fillStyle = diag ? '#c8c8c8' : '#4a4a4a';
      bctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
      rctx.fillStyle = diag ? '#3a3a3a' : '#707070';
      rctx.fillRect(x, y, cell, cell);
    }
  }

  const set: PBRMapSet = {
    map: finalizeTex(c, 3, 3, true),
    bumpMap: finalizeTex(bc, 3, 3, false),
    roughnessMap: finalizeTex(rc, 3, 3, false),
  };
  textureCache.set(key, set);
  return set;
}

export function getBarkTextures(): PBRMapSet {
  const key = 'bark_pbr';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const S = 256;
  const rng = mulberry32(41771);
  const [c, ctx] = makeCanvas(S, S);
  const [bc, bctx] = makeCanvas(S, S);
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 65; i++) {
    const x = rng() * S;
    const w = 4 + rng() * 11;
    const dark = rng() > 0.45;
    ctx.fillStyle = dark ? '#2d1c10' : '#65442b';
    ctx.fillRect(x, 0, w, S);
    bctx.fillStyle = dark ? '#343434' : '#c6c6c6';
    bctx.fillRect(x, 0, w, S);
  }
  for (let i = 0; i < 1800; i++) {
    const x = rng() * S;
    const y = rng() * S;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.22)' : 'rgba(161,122,88,0.16)';
    ctx.fillRect(x, y, 2, 10 + rng() * 14);
  }

  const set: PBRMapSet = {
    map: finalizeTex(c, 2, 2, true),
    bumpMap: finalizeTex(bc, 2, 2, false),
  };
  textureCache.set(key, set);
  return set;
}

export function getFoliageLeafTextures(): PBRMapSet {
  const key = 'foliage_leaf_pbr';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const S = 256;
  const rng = mulberry32(82193);
  const [c, ctx] = makeCanvas(S, S);
  const [bc, bctx] = makeCanvas(S, S);
  ctx.fillStyle = '#14532d';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, S, S);

  const greens = ['#15803d', '#16a34a', '#22c55e', '#4ade80', '#166534', '#0f5132'];
  for (let i = 0; i < 620; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const rx = 5 + rng() * 10;
    const ry = 3 + rng() * 6;
    const a = rng() * Math.PI * 2;
    ctx.fillStyle = greens[Math.floor(rng() * greens.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
    ctx.fill();
    bctx.fillStyle = i % 2 === 0 ? '#c8c8c8' : '#787878';
    bctx.beginPath();
    bctx.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
    bctx.fill();
  }

  const set: PBRMapSet = {
    map: finalizeTex(c, 2, 2, true),
    bumpMap: finalizeTex(bc, 2, 2, false),
  };
  textureCache.set(key, set);
  return set;
}

export function getStadiumTurfTextures(): PBRMapSet {
  const key = 'stadium_turf';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const W = 1024;
  const H = 1024;
  const rng = mulberry32(55109);
  const [c, ctx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);
  const [rc, rctx] = makeCanvas(W, H);

  // Alternating championship mowed grass lanes
  const stripes = 12;
  const stripeH = H / stripes;
  for (let i = 0; i < stripes; i++) {
    const even = i % 2 === 0;
    ctx.fillStyle = even ? '#1c7c41' : '#269c53';
    ctx.fillRect(0, i * stripeH, W, stripeH);
    rctx.fillStyle = even ? '#cfcfcf' : '#e0e0e0';
    rctx.fillRect(0, i * stripeH, W, stripeH);
  }

  // Dense directional grass blade micro-noise
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 24000; i++) {
    const x = rng() * W;
    const y = rng() * H;
    ctx.fillStyle = rng() > 0.48 ? 'rgba(187,247,208,0.06)' : 'rgba(5,46,22,0.11)';
    ctx.fillRect(x, y, 2, 5);
    bctx.fillStyle = rng() > 0.5 ? '#b0b0b0' : '#585858';
    bctx.fillRect(x, y, 2, 4);
  }

  // Realistic worn scuff patches in both goal mouths & center spot
  for (const [wx, wy, rx, ry] of [
    [W * 0.5, 92, 130, 56],
    [W * 0.5, H - 92, 130, 56],
    [W * 0.5, H * 0.5, 68, 68],
  ]) {
    const wg = ctx.createRadialGradient(wx, wy, 10, wx, wy, rx);
    wg.addColorStop(0, 'rgba(120,88,48,0.28)');
    wg.addColorStop(0.65, 'rgba(92,102,42,0.12)');
    wg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp chalk pitch markings
  ctx.strokeStyle = 'rgba(248,250,252,0.9)';
  ctx.lineWidth = 10;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  ctx.beginPath();
  ctx.moveTo(32, H * 0.5);
  ctx.lineTo(W - 32, H * 0.5);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.5, 118, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(248,250,252,0.92)';
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.5, 12, 0, Math.PI * 2);
  ctx.fill();

  // Team penalty boxes & arcs
  ctx.fillStyle = 'rgba(56,189,248,0.12)';
  ctx.fillRect(W * 0.25, 32, W * 0.5, 148);
  ctx.strokeStyle = '#38bdf8';
  ctx.strokeRect(W * 0.25, 32, W * 0.5, 148);
  ctx.beginPath();
  ctx.arc(W * 0.5, 180, 62, 0, Math.PI);
  ctx.stroke();

  ctx.fillStyle = 'rgba(251,146,60,0.12)';
  ctx.fillRect(W * 0.25, H - 180, W * 0.5, 148);
  ctx.strokeStyle = '#fb923c';
  ctx.strokeRect(W * 0.25, H - 180, W * 0.5, 148);
  ctx.beginPath();
  ctx.arc(W * 0.5, H - 180, 62, Math.PI, Math.PI * 2);
  ctx.stroke();

  const set: PBRMapSet = {
    map: finalizeTex(c, 1, 1, true),
    bumpMap: finalizeTex(bc, 1, 1, false),
    roughnessMap: finalizeTex(rc, 1, 1, false),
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
  ctx.strokeStyle = 'rgba(224,242,254,0.34)';
  ctx.lineWidth = 2;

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

  const tex = finalizeTex(c, 10, 4, true);
  textureCache.set(key, { map: tex, bumpMap: tex });
  return tex;
}

export function getStadiumAdRibbonTexture(): PBRMapSet {
  const key = 'stadium_ad_ribbon';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const W = 1024;
  const H = 128;
  const [c, ctx] = makeCanvas(W, H);
  const [ec, ectx] = makeCanvas(W, H);

  ctx.fillStyle = '#060b19';
  ctx.fillRect(0, 0, W, H);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);

  // Subtle LED pixel scanlines
  for (let y = 0; y < H; y += 6) {
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, y, W, 2);
  }

  // Top & bottom dual team LED trim bars
  const gradTop = ctx.createLinearGradient(0, 0, W, 0);
  gradTop.addColorStop(0, '#0284c7');
  gradTop.addColorStop(0.5, '#38bdf8');
  gradTop.addColorStop(1, '#fb923c');
  ctx.fillStyle = gradTop;
  ctx.fillRect(0, 0, W, 10);
  ctx.fillRect(0, H - 10, W, 10);
  ectx.fillStyle = gradTop;
  ectx.fillRect(0, 0, W, 10);
  ectx.fillRect(0, H - 10, W, 10);

  // Angled glowing team chevrons
  for (let i = 0; i < 6; i++) {
    const x = 40 + i * 170;
    const col = i % 2 === 0 ? '#38bdf8' : '#fb923c';
    for (const target of [ctx, ectx]) {
      target.fillStyle = col;
      target.beginPath();
      target.moveTo(x, 22);
      target.lineTo(x + 22, 22);
      target.lineTo(x + 42, H * 0.5);
      target.lineTo(x + 22, H - 22);
      target.lineTo(x, H - 22);
      target.lineTo(x + 20, H * 0.5);
      target.closePath();
      target.fill();
    }
  }

  // Bold LED typography
  const text = 'TURBO STRIKE   ◆   CHAMPIONS FIELD   ◆   SHELLSHOCK GP   ◆   LIVE';
  ctx.font = 'italic 900 36px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(text, W * 0.5, H * 0.5 + 2);

  ectx.font = 'italic 900 36px "Segoe UI", Arial, sans-serif';
  ectx.textAlign = 'center';
  ectx.textBaseline = 'middle';
  ectx.fillStyle = '#e0f2fe';
  ectx.fillText(text, W * 0.5, H * 0.5 + 2);

  const map = finalizeTex(c, 4, 1, true);
  const emissiveMap = finalizeTex(ec, 4, 1, true);
  const set: PBRMapSet = { map, bumpMap: map, emissiveMap };
  textureCache.set(key, set);
  return set;
}

export function getSoccarBallTextures(): PBRMapSet {
  const key = 'soccar_ball_tech';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const W = 1024;
  const H = 512;
  const rng = mulberry32(99041);
  const [c, ctx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);
  const [rc, rctx] = makeCanvas(W, H);
  const [ec, ectx] = makeCanvas(W, H);

  // Brushed metallic titanium armored core base
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#b8b8b8';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = '#383838';
  rctx.fillRect(0, 0, W, H);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);

  // Fine brushed titanium anisotropic streaks across whole sphere
  for (let i = 0; i < 6500; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const len = 10 + rng() * 34;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
    ctx.fillRect(x, y, len, 1.5);
    bctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(70,70,70,0.14)';
    bctx.fillRect(x, y, len, 1.5);
  }

  const drawPoly = (target: CanvasRenderingContext2D, cx: number, cy: number, r: number, sides = 6) => {
    target.beginPath();
    for (let i = 0; i < sides; i++) {
      const ang = (i * Math.PI * 2) / sides;
      const px = cx + r * Math.cos(ang);
      const py = cy + r * Math.sin(ang);
      if (i === 0) target.moveTo(px, py);
      else target.lineTo(px, py);
    }
    target.closePath();
  };

  // Futuristic armored hex/pentagon panels with glowing tech seams & LED core nodes
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 12; col++) {
      const cx = col * 92 + (row % 2 === 0 ? 46 : 0);
      const cy = row * 80 + 32;
      const dark = (row + col) % 3 === 0;
      const mid = (row + col) % 3 === 1;

      drawPoly(ctx, cx, cy, 42, 6);
      if (dark) {
        const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, 42);
        g.addColorStop(0, '#334155');
        g.addColorStop(1, '#1e293b');
        ctx.fillStyle = g;
        ctx.fill();
        drawPoly(rctx, cx, cy, 42, 6);
        rctx.fillStyle = '#525252';
        rctx.fill();
      } else if (mid) {
        ctx.fillStyle = '#64748b';
        ctx.fill();
        drawPoly(rctx, cx, cy, 42, 6);
        rctx.fillStyle = '#323232';
        rctx.fill();
      } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.fill();
        drawPoly(rctx, cx, cy, 42, 6);
        rctx.fillStyle = '#242424';
        rctx.fill();
      }

      // Recessed dark armored seam + bright glowing white tech trace
      drawPoly(ctx, cx, cy, 42, 6);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 8;
      ctx.stroke();

      drawPoly(ctx, cx, cy, 42, 6);
      ctx.strokeStyle = 'rgba(248,250,252,0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      drawPoly(ectx, cx, cy, 42, 6);
      ectx.strokeStyle = 'rgba(255,255,255,0.68)';
      ectx.lineWidth = 3;
      ectx.stroke();

      drawPoly(bctx, cx, cy, 42, 6);
      bctx.strokeStyle = '#181818';
      bctx.lineWidth = 10;
      bctx.stroke();

      // Corner metallic rivets
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI * 2) / 6;
        const rx = cx + 33 * Math.cos(ang);
        const ry = cy + 33 * Math.sin(ang);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
        ctx.fill();
        bctx.fillStyle = '#f0f0f0';
        bctx.beginPath();
        bctx.arc(rx, ry, 2.6, 0, Math.PI * 2);
        bctx.fill();
      }

      // Glowing circular LED tech-core node inside dark armor plates
      if (dark) {
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 12, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();

        ectx.strokeStyle = '#ffffff';
        ectx.lineWidth = 4;
        ectx.beginPath();
        ectx.arc(cx, cy, 12, 0, Math.PI * 2);
        ectx.stroke();

        ectx.fillStyle = '#ffffff';
        ectx.beginPath();
        ectx.arc(cx, cy, 5.5, 0, Math.PI * 2);
        ectx.fill();
      }
    }
  }

  // Glowing metallic equatorial tracking ring for crisp high-speed spin read!
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, H * 0.5 - 10, W, 20);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, H * 0.5 - 4, W, 8);
  ectx.fillStyle = '#ffffff';
  ectx.fillRect(0, H * 0.5 - 4.5, W, 9);

  const set: PBRMapSet = {
    map: finalizeTex(c, 1, 1, true),
    bumpMap: finalizeTex(bc, 1, 1, false),
    roughnessMap: finalizeTex(rc, 1, 1, false),
    emissiveMap: finalizeTex(ec, 1, 1, true),
  };
  textureCache.set(key, set);
  return set;
}
