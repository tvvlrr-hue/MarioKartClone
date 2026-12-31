import * as THREE from 'three';
import { TrackDef } from '../data/tracks';
import { TrackSpline } from '../game/TrackSpline';
import {
  applyWindShader,
  getBarkTextures,
  getFoliageLeafTextures,
  getGoldCoinTextures,
  getLavaTextures,
  getRoadPBRTextures,
  getSkyscraperFacadeTexture,
  getTerrainTexture,
  updateWindTime,
} from './MaterialLibrary';

export interface WorldItemBox {
  mesh: THREE.Group;
  s: number;
  lateral: number;
  pos: THREE.Vector3;
  active: boolean;
  respawnTimer: number;
}

export interface WorldCoin {
  mesh: THREE.Mesh;
  s: number;
  lateral: number;
  pos: THREE.Vector3;
  active: boolean;
  respawnTimer: number;
}

export interface TrackPhysicsProp {
  mesh: THREE.Object3D;
  homePos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  radius: number;
  hit: boolean;
  resetTimer: number;
}

export interface BuiltTrack {
  group: THREE.Group;
  itemBoxes: WorldItemBox[];
  coins: WorldCoin[];
  physicsProps: TrackPhysicsProp[];
  startLights: THREE.MeshBasicMaterial[];
  animatedTextures: THREE.Texture[];
  update: (time: number, dt: number) => void;
  setStartLightState: (stage: 'off' | 'red1' | 'red2' | 'red3' | 'go') => void;
  dispose: () => void;
}

interface AnimatedProp {
  obj: THREE.Object3D;
  kind: 'windmill' | 'bubble' | 'wisp' | 'cloud' | 'balloon' | 'kelp' | 'flag' | 'ring';
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed?: number;
}

interface SceneryContext {
  group: THREE.Group;
  spline: TrackSpline;
  animatedTextures: THREE.Texture[];
  animatedProps: AnimatedProp[];
  flickerMats: THREE.MeshBasicMaterial[];
  pulseBeacons: THREE.MeshBasicMaterial[];
  rainbowRails: THREE.MeshStandardMaterial[];
  disposables: Array<{ dispose: () => void }>;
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

function makeCurbTexture(a: string, b: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = b;
  ctx.fillRect(0, 64, 64, 64);
  // Subtle seam bevels
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 62, 64, 4);
  ctx.fillRect(0, 124, 64, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBoostPadTexture(kind: 'boost' | 'glider'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = kind === 'boost' ? '#0f172a' : '#082f49';
  ctx.fillRect(0, 0, 256, 256);

  // Side accent rails
  ctx.fillStyle = kind === 'boost' ? '#ffbe0b' : '#00f5ff';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);

  const colors =
    kind === 'boost'
      ? ['#ff006e', '#ffbe0b', '#00f5d4', '#ff5400']
      : ['#00f5ff', '#38bdf8', '#e0f2fe', '#0284c7'];

  // NOTE: PlaneGeometry rotated -PI/2 around X maps canvas bottom (V=0) to +Z (forward)!
  // Draw chevrons pointing DOWN in canvas coordinates so tips point FORWARD along the track!
  for (let i = 0; i < 4; i++) {
    const yBase = i * 64;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(22, yBase + 8);
    ctx.lineTo(128, yBase + 56);
    ctx.lineTo(234, yBase + 8);
    ctx.lineTo(234, yBase + 28);
    ctx.lineTo(128, yBase + 74);
    ctx.lineTo(22, yBase + 28);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckeredTexture(cols = 12, rows = 2): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  const cw = c.width / cols;
  const ch = c.height / rows;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#111827';
      ctx.fillRect(x * cw, y * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeItemBoxTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#00f5ff');
  grad.addColorStop(0.5, '#ff4fd8');
  grad.addColorStop(1, '#ffe600');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 118);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 88px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeJackOLanternTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, 256, 128);
  // Vertical pumpkin ribs
  ctx.fillStyle = 'rgba(124,45,18,0.45)';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 5, 128);
  }
  // Glowing carved face on front (+Z)
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.moveTo(96, 56);
  ctx.lineTo(116, 40);
  ctx.lineTo(120, 62);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(160, 56);
  ctx.lineTo(140, 40);
  ctx.lineTo(136, 62);
  ctx.closePath();
  ctx.fill();
  // Grin
  ctx.beginPath();
  ctx.moveTo(90, 82);
  ctx.lineTo(106, 98);
  ctx.lineTo(128, 92);
  ctx.lineTo(150, 98);
  ctx.lineTo(166, 82);
  ctx.lineTo(150, 84);
  ctx.lineTo(128, 80);
  ctx.lineTo(106, 84);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBillboardTexture(label: string, fg: string, bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = fg;
  ctx.font = 'bold 36px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSkyDome(track: TrackDef): { mesh: THREE.Mesh; tex: THREE.CanvasTexture } {
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rng = mulberry32(track.id.charCodeAt(0) * 193 + track.id.length * 37);

  // Rich atmospheric sky gradient with bright horizon scattering band
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  if (track.theme === 'sunburst') {
    grad.addColorStop(0.0, '#0369a1');
    grad.addColorStop(0.28, '#0ea5e9');
    grad.addColorStop(0.46, '#bae6fd');
    grad.addColorStop(0.52, '#fef9c3');
    grad.addColorStop(0.62, '#7dd3fc');
    grad.addColorStop(1.0, '#38bdf8');
  } else if (track.theme === 'farm') {
    grad.addColorStop(0.0, '#0284c7');
    grad.addColorStop(0.28, '#38bdf8');
    grad.addColorStop(0.46, '#fde68a');
    grad.addColorStop(0.53, '#fffbeb');
    grad.addColorStop(0.65, '#fcd34d');
    grad.addColorStop(1.0, '#d97706');
  } else if (track.theme === 'underwater') {
    grad.addColorStop(0.0, '#0ea5e9');
    grad.addColorStop(0.22, '#0284c7');
    grad.addColorStop(0.48, '#0891b2');
    grad.addColorStop(0.65, '#0e7490');
    grad.addColorStop(1.0, '#042f2e');
  } else if (track.theme === 'snow') {
    grad.addColorStop(0.0, '#1e3a8a');
    grad.addColorStop(0.28, '#3b82f6');
    grad.addColorStop(0.46, '#dbeafe');
    grad.addColorStop(0.53, '#f8fafc');
    grad.addColorStop(1.0, '#cbd5e1');
  } else if (track.theme === 'haunted') {
    grad.addColorStop(0.0, '#05020e');
    grad.addColorStop(0.32, '#1e1042');
    grad.addColorStop(0.48, '#4c1d95');
    grad.addColorStop(0.55, '#2e1065');
    grad.addColorStop(1.0, '#090418');
  } else if (track.theme === 'neon') {
    grad.addColorStop(0.0, '#03020d');
    grad.addColorStop(0.32, '#130b33');
    grad.addColorStop(0.47, '#581c87');
    grad.addColorStop(0.52, '#ec4899');
    grad.addColorStop(0.58, '#1e1042');
    grad.addColorStop(1.0, '#04030e');
  } else if (track.theme === 'magma') {
    grad.addColorStop(0.0, '#0f0403');
    grad.addColorStop(0.32, '#450a0a');
    grad.addColorStop(0.48, '#c2410c');
    grad.addColorStop(0.54, '#ea580c');
    grad.addColorStop(0.66, '#7c2d12');
    grad.addColorStop(1.0, '#1c0a06');
  } else {
    grad.addColorStop(0.0, '#020012');
    grad.addColorStop(0.32, '#11063a');
    grad.addColorStop(0.5, '#2e1065');
    grad.addColorStop(0.68, '#0f072b');
    grad.addColorStop(1.0, '#020012');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Soft horizon atmospheric haze band
  const haze = ctx.createLinearGradient(0, H * 0.42, 0, H * 0.58);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(
    0.5,
    track.theme === 'magma'
      ? 'rgba(251,146,60,0.42)'
      : track.theme === 'neon'
        ? 'rgba(236,72,153,0.35)'
        : track.theme === 'haunted'
          ? 'rgba(168,85,247,0.3)'
          : track.theme === 'rainbow'
            ? 'rgba(56,189,248,0.22)'
            : 'rgba(255,255,255,0.28)'
  );
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, H * 0.42, W, H * 0.16);

  // Subtle stars on dark/cosmic themes
  if (
    track.theme === 'haunted' ||
    track.theme === 'neon' ||
    track.theme === 'rainbow' ||
    track.theme === 'snow'
  ) {
    const count = track.theme === 'rainbow' ? 420 : track.theme === 'snow' ? 80 : 220;
    for (let i = 0; i < count; i++) {
      const sx = rng() * W;
      const sy = rng() * H * 0.46;
      const r = 0.6 + rng() * (track.theme === 'rainbow' ? 2.0 : 1.3);
      ctx.fillStyle =
        track.theme === 'rainbow' && rng() > 0.55
          ? ['#67e8f9', '#f472b6', '#fde047', '#c084fc'][Math.floor(rng() * 4)]
          : 'rgba(255,255,255,0.85)';
      ctx.globalAlpha = 0.35 + rng() * 0.65;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Painted wispy cirrus clouds on daylight/snow tracks
  if (track.theme === 'sunburst' || track.theme === 'farm' || track.theme === 'snow') {
    for (let i = 0; i < 24; i++) {
      const cx = rng() * W;
      const cy = 64 + rng() * 145;
      const rw = 48 + rng() * 110;
      const rh = 8 + rng() * 16;
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw, rh, (rng() - 0.5) * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Aurora veil for snow & cosmic nebula bands for rainbow
  if (track.theme === 'snow') {
    const ag = ctx.createLinearGradient(0, 60, W, 160);
    ag.addColorStop(0, 'rgba(56,189,248,0)');
    ag.addColorStop(0.3, 'rgba(56,189,248,0.28)');
    ag.addColorStop(0.55, 'rgba(45,212,191,0.32)');
    ag.addColorStop(0.8, 'rgba(167,139,250,0.24)');
    ag.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.bezierCurveTo(280, 48, 620, 170, W, 90);
    ctx.lineTo(W, 175);
    ctx.bezierCurveTo(620, 215, 280, 118, 0, 180);
    ctx.closePath();
    ctx.fill();
  } else if (track.theme === 'rainbow') {
    for (const [nx, ny, nr, col] of [
      [260, 150, 160, 'rgba(244,114,182,0.32)'],
      [520, 130, 190, 'rgba(56,189,248,0.28)'],
      [760, 175, 165, 'rgba(168,85,247,0.34)'],
      [640, 220, 130, 'rgba(250,204,21,0.2)'],
    ] as const) {
      const ng = ctx.createRadialGradient(nx, ny, 8, nx, ny, nr);
      ng.addColorStop(0, col);
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(nx, ny, nr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Hero Celestial Disc: Sun / Full Moon / Synthwave Sunset / Eclipsed Magma Sun / Cosmic Disc
  const drawHalo = (cx: number, cy: number, rCore: number, rHalo: number, inner: string, mid: string) => {
    const g = ctx.createRadialGradient(cx, cy, rCore * 0.4, cx, cy, rHalo);
    g.addColorStop(0, inner);
    g.addColorStop(0.28, mid);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rHalo, 0, Math.PI * 2);
    ctx.fill();
  };

  if (track.theme === 'sunburst' || track.theme === 'farm' || track.theme === 'snow') {
    const sx = track.theme === 'farm' ? 680 : 320;
    const sy = track.theme === 'snow' ? 148 : 132;
    drawHalo(sx, sy, 28, 128, '#ffffff', track.theme === 'farm' ? 'rgba(254,240,138,0.68)' : 'rgba(224,242,254,0.65)');
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.fill();
  } else if (track.theme === 'underwater') {
    drawHalo(512, 86, 36, 175, '#e0f2fe', 'rgba(103,232,249,0.52)');
  } else if (track.theme === 'haunted') {
    // Giant eerie full moon with subtle crater shading
    const mx = 620;
    const my = 128;
    drawHalo(mx, my, 34, 126, 'rgba(254,249,195,0.9)', 'rgba(192,132,252,0.34)');
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(mx, my, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(148,163,184,0.28)';
    for (const [ox, oy, rr] of [
      [-10, -8, 8],
      [12, 6, 10],
      [-4, 16, 6],
      [14, -14, 5],
    ]) {
      ctx.beginPath();
      ctx.arc(mx + ox, my + oy, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (track.theme === 'neon') {
    // Iconic synthwave horizon sun disc with scanlines
    const sx = 512;
    const sy = 216;
    drawHalo(sx, sy, 52, 165, 'rgba(253,186,116,0.85)', 'rgba(236,72,153,0.4)');
    const sg = ctx.createLinearGradient(sx, sy - 54, sx, sy + 54);
    sg.addColorStop(0, '#fef08a');
    sg.addColorStop(0.5, '#fb923c');
    sg.addColorStop(1, '#ec4899');
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, 52, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 54, sy - 54, 108, 108);
    ctx.fillStyle = '#1e1042';
    for (let y = sy + 6; y < sy + 54; y += 11) {
      ctx.fillRect(sx - 54, y, 108, 4 + (y - sy) * 0.05);
    }
    ctx.restore();
  } else if (track.theme === 'magma') {
    // Fiery eclipsed volcano sun
    const sx = 512;
    const sy = 190;
    drawHalo(sx, sy, 42, 160, 'rgba(254,240,138,0.95)', 'rgba(234,88,12,0.55)');
    ctx.fillStyle = '#1c0a06';
    ctx.beginPath();
    ctx.arc(sx, sy, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(950, 32, 20), mat);
  return { mesh, tex };
}

function makeCrowdTexture(bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  const shirtColors = [
    '#ef4444',
    '#facc15',
    '#38bdf8',
    '#22c55e',
    '#f97316',
    '#ec4899',
    '#f8fafc',
    '#a855f7',
  ];
  const skinColors = ['#f6c9a5', '#e5a97c', '#c68642', '#fce0c5'];
  // 4 tiered bleacher rows of cheering spectators
  for (let row = 0; row < 4; row++) {
    const ry = 18 + row * 28;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(0, ry + 18, 512, 6);
    for (let x = 6; x < 508; x += 13) {
      const hash = (x * 37 + row * 97) % 100;
      const sx = x + ((hash % 5) - 2);
      const bob = hash % 3;
      ctx.fillStyle = shirtColors[(x + row * 3) % shirtColors.length];
      ctx.fillRect(sx, ry + 8 - bob, 10, 12);
      // Raised cheering arms on some fans
      if (hash % 4 === 0) {
        ctx.fillRect(sx - 2, ry + 1 - bob, 3, 9);
        ctx.fillRect(sx + 9, ry + 1 - bob, 3, 9);
      }
      ctx.fillStyle = skinColors[(x + row) % skinColors.length];
      ctx.beginPath();
      ctx.arc(sx + 5, ry + 4 - bob, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRibbon(
  spline: TrackSpline,
  leftOffsetFn: (i: number) => number,
  rightOffsetFn: (i: number) => number,
  yOffset: number,
  uvScaleV: number,
  includeMask?: (i: number) => boolean
): THREE.BufferGeometry {
  const n = spline.sampleCount;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const sIdx = i % n;
    const sample = spline.samples[sIdx];
    const lOff = leftOffsetFn(sIdx);
    const rOff = rightOffsetFn(sIdx);

    const pL = sample.pos
      .clone()
      .addScaledVector(sample.left, lOff)
      .addScaledVector(sample.up, yOffset);
    const pR = sample.pos
      .clone()
      .addScaledVector(sample.left, rOff)
      .addScaledVector(sample.up, yOffset);

    positions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
    normals.push(sample.up.x, sample.up.y, sample.up.z, sample.up.x, sample.up.y, sample.up.z);
    const v = (i / n) * uvScaleV;
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < n; i++) {
    if (includeMask && !includeMask(i)) continue;
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // Right-handed outward (+up) winding: (b-a) x (c-a) = (-left) x forward = +up
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildVerticalRailRibbon(
  spline: TrackSpline,
  side: -1 | 1,
  latExtra: number,
  yBottom: number,
  yTop: number,
  includeMask: (i: number) => boolean
): THREE.BufferGeometry {
  const rPos: number[] = [];
  const rIdx: number[] = [];
  const n = spline.sampleCount;
  for (let i = 0; i <= n; i++) {
    const sIdx = i % n;
    const sm = spline.samples[sIdx];
    const lat = side * (sm.halfWidth + latExtra);
    const b = sm.pos.clone().addScaledVector(sm.left, lat).addScaledVector(sm.up, yBottom);
    const t = sm.pos.clone().addScaledVector(sm.left, lat).addScaledVector(sm.up, yTop);
    rPos.push(b.x, b.y, b.z, t.x, t.y, t.z);
  }
  for (let i = 0; i < n; i++) {
    if (!includeMask(i)) continue;
    const a = i * 2;
    rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  rGeo.setIndex(rIdx);
  rGeo.computeVertexNormals();
  return rGeo;
}

export function buildTrackScene(spline: TrackSpline): BuiltTrack {
  const track = spline.track;
  const group = new THREE.Group();
  const animatedTextures: THREE.Texture[] = [];
  const animatedProps: AnimatedProp[] = [];
  const flickerMats: THREE.MeshBasicMaterial[] = [];
  const pulseBeacons: THREE.MeshBasicMaterial[] = [];
  const rainbowRails: THREE.MeshStandardMaterial[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Upgraded Atmospheric Sky Dome with Celestial Disc
  const sky = makeSkyDome(track);
  group.add(sky.mesh);
  disposables.push(sky.tex, sky.mesh.geometry, sky.mesh.material as THREE.Material);

  // 2. Main Road Surface (1024px PBR Albedo + Bump + Roughness + Emissive — preserves fixed +up winding!)
  const roadPbr = getRoadPBRTextures(track);
  const uvRepeatV = Math.max(12, Math.round(spline.totalLength / 48));
  const roadGeo = buildRibbon(
    spline,
    (i) => spline.samples[i].halfWidth,
    (i) => -spline.samples[i].halfWidth,
    0,
    uvRepeatV
  );
  const hasRoadEmissive =
    track.theme === 'rainbow' ||
    track.theme === 'magma' ||
    track.theme === 'neon' ||
    track.theme === 'underwater' ||
    track.theme === 'haunted';
  const isRainbow = track.theme === 'rainbow';
  const roadMat = isRainbow
    ? new THREE.MeshPhysicalMaterial({
        map: roadPbr.map,
        bumpMap: roadPbr.bumpMap,
        bumpScale: 0.04,
        roughness: 0.10,
        metalness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: roadPbr.emissiveMap ?? roadPbr.map,
        emissiveIntensity: 0.18,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshStandardMaterial({
        map: roadPbr.map,
        bumpMap: roadPbr.bumpMap,
        bumpScale: track.theme === 'haunted' || track.theme === 'magma' ? 0.14 : 0.08,
        roughnessMap: roadPbr.roughnessMap ?? null,
        roughness: track.theme === 'neon' || track.theme === 'underwater' ? 0.55 : 0.88,
        metalness: track.theme === 'neon' ? 0.22 : track.theme === 'underwater' ? 0.12 : 0.06,
        emissive: hasRoadEmissive ? new THREE.Color('#ffffff') : new THREE.Color('#000000'),
        emissiveMap: roadPbr.emissiveMap ?? null,
        emissiveIntensity:
          track.theme === 'magma'
            ? 1.15
            : track.theme === 'neon'
              ? 0.92
              : track.theme === 'underwater'
                ? 0.35
                : track.theme === 'haunted'
                  ? 0.45
                  : 0,
        side: THREE.DoubleSide,
      });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = !isRainbow;
  if (isRainbow) roadMesh.renderOrder = 2;
  group.add(roadMesh);
  disposables.push(roadGeo, roadMat);

  // Skip solid underside slab on Rainbow Road so stars & ringed planets shine straight through!
  if (!isRainbow) {
    const underGeo = buildRibbon(
      spline,
      (i) => spline.samples[i].halfWidth + 0.95,
      (i) => -(spline.samples[i].halfWidth + 0.95),
      -1.05,
      uvRepeatV
    );
    const underMat = new THREE.MeshStandardMaterial({
      color:
        track.theme === 'neon'
          ? '#1e1b4b'
          : track.theme === 'magma'
            ? '#1c1917'
            : '#334155',
      roughness: 0.82,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(underGeo, underMat));
    disposables.push(underGeo, underMat);
  }

  // 3. Curbs (Left and Right)
  const curbTex = makeCurbTexture(track.curbColorA, track.curbColorB);
  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.62,
    emissive: track.theme === 'neon' || track.theme === 'rainbow' ? '#ffffff' : '#000000',
    emissiveMap: track.theme === 'neon' || track.theme === 'rainbow' ? curbTex : null,
    emissiveIntensity: track.theme === 'neon' || track.theme === 'rainbow' ? 0.5 : 0,
    side: THREE.DoubleSide,
  });
  const curbLGeo = buildRibbon(
    spline,
    (i) => spline.samples[i].halfWidth + 1.18,
    (i) => spline.samples[i].halfWidth - 0.15,
    0.08,
    uvRepeatV * 4
  );
  const curbRGeo = buildRibbon(
    spline,
    (i) => -(spline.samples[i].halfWidth - 0.15),
    (i) => -(spline.samples[i].halfWidth + 1.18),
    0.08,
    uvRepeatV * 4
  );
  group.add(new THREE.Mesh(curbLGeo, curbMat), new THREE.Mesh(curbRGeo, curbMat));
  disposables.push(curbTex, curbMat, curbLGeo, curbRGeo);

  // 4. Upgraded Double-Beam Guardrails + 3D Metallic Support Posts (InstancedMesh)
  const railColor =
    track.theme === 'neon'
      ? '#00f5ff'
      : track.theme === 'magma'
        ? '#f97316'
        : track.theme === 'rainbow'
          ? '#f472b6'
          : '#e2e8f0';
  const railMat = new THREE.MeshStandardMaterial({
    color: railColor,
    roughness: 0.28,
    metalness: 0.68,
    emissive: track.theme === 'neon' || track.theme === 'rainbow' ? railColor : '#000000',
    emissiveIntensity: track.theme === 'neon' ? 0.72 : track.theme === 'rainbow' ? 0.45 : 0,
    side: THREE.DoubleSide,
  });
  if (track.theme === 'rainbow') rainbowRails.push(railMat);

  const railTrimColor =
    track.theme === 'neon'
      ? '#ec4899'
      : track.theme === 'magma'
        ? '#fb923c'
        : track.theme === 'rainbow'
          ? '#00f5ff'
          : '#94a3b8';
  const railTrimMat = new THREE.MeshStandardMaterial({
    color: railTrimColor,
    roughness: 0.32,
    metalness: 0.75,
    emissive:
      track.theme === 'neon' || track.theme === 'rainbow' || track.theme === 'magma'
        ? railTrimColor
        : '#000000',
    emissiveIntensity:
      track.theme === 'neon' || track.theme === 'rainbow' ? 0.75 : track.theme === 'magma' ? 0.45 : 0,
    side: THREE.DoubleSide,
  });
  if (track.theme === 'rainbow') rainbowRails.push(railTrimMat);

  const railMask = (i: number) => spline.samples[i].hasGuardrail;
  const postMatrices: THREE.Matrix4[] = [];
  const beaconMatrices: THREE.Matrix4[] = [];
  const tmpBasis = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3(1, 1, 1);

  for (const side of [-1, 1] as const) {
    // Lower main beam + upper double-beam trim
    const lowerGeo = buildVerticalRailRibbon(spline, side, 1.35, 0.25, 0.92, railMask);
    const upperGeo = buildVerticalRailRibbon(spline, side, 1.38, 1.15, 1.62, railMask);
    group.add(new THREE.Mesh(lowerGeo, railMat), new THREE.Mesh(upperGeo, railTrimMat));
    disposables.push(lowerGeo, upperGeo);

    // Collect 3D support post transforms along guardrail sections
    for (let i = 0; i < spline.sampleCount; i += 4) {
      if (!railMask(i)) continue;
      const sm = spline.samples[i];
      tmpBasis.makeBasis(sm.left, sm.up, sm.forward);
      tmpQuat.setFromRotationMatrix(tmpBasis);
      tmpPos
        .copy(sm.pos)
        .addScaledVector(sm.left, side * (sm.halfWidth + 1.52))
        .addScaledVector(sm.up, 0.86);
      const mat4 = new THREE.Matrix4().compose(tmpPos.clone(), tmpQuat.clone(), tmpScale);
      postMatrices.push(mat4);

      if (track.theme === 'neon' && i % 8 === 0) {
        const bPos = sm.pos
          .clone()
          .addScaledVector(sm.left, side * (sm.halfWidth + 1.52))
          .addScaledVector(sm.up, 1.88);
        beaconMatrices.push(new THREE.Matrix4().compose(bPos, tmpQuat.clone(), tmpScale));
      }
    }
  }
  disposables.push(railMat, railTrimMat);

  if (postMatrices.length > 0) {
    const postGeo = new THREE.BoxGeometry(0.28, 1.78, 0.28);
    const postMat = new THREE.MeshStandardMaterial({
      color: track.theme === 'neon' ? '#0f172a' : track.theme === 'magma' ? '#292524' : '#475569',
      roughness: 0.35,
      metalness: 0.78,
    });
    const postInst = new THREE.InstancedMesh(postGeo, postMat, postMatrices.length);
    for (let i = 0; i < postMatrices.length; i++) {
      postInst.setMatrixAt(i, postMatrices[i]);
    }
    postInst.instanceMatrix.needsUpdate = true;
    group.add(postInst);
    disposables.push(postGeo, postMat);
  }

  if (beaconMatrices.length > 0) {
    const bGeo = new THREE.BoxGeometry(0.45, 0.28, 0.45);
    const bMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
    pulseBeacons.push(bMat);
    const bInst = new THREE.InstancedMesh(bGeo, bMat, beaconMatrices.length);
    for (let i = 0; i < beaconMatrices.length; i++) {
      bInst.setMatrixAt(i, beaconMatrices[i]);
    }
    bInst.instanceMatrix.needsUpdate = true;
    group.add(bInst);
    disposables.push(bGeo, bMat);
  }

  // Off-road apron on grassy / farm / snow tracks (textured!)
  if (
    (track.theme === 'sunburst' || track.theme === 'farm' || track.theme === 'snow') &&
    track.offRoadWidth > 0
  ) {
    const apronPbr = getTerrainTexture(track.theme);
    const apronMat = new THREE.MeshStandardMaterial({
      map: apronPbr.map,
      bumpMap: apronPbr.bumpMap,
      bumpScale: 0.08,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    const offL = buildRibbon(
      spline,
      (i) => spline.samples[i].halfWidth + track.offRoadWidth + 2,
      (i) => spline.samples[i].halfWidth + 1.0,
      -0.08,
      uvRepeatV * 0.2
    );
    const offR = buildRibbon(
      spline,
      (i) => -(spline.samples[i].halfWidth + 1.0),
      (i) => -(spline.samples[i].halfWidth + track.offRoadWidth + 2),
      -0.08,
      uvRepeatV * 0.2
    );
    group.add(new THREE.Mesh(offL, apronMat), new THREE.Mesh(offR, apronMat));
    disposables.push(apronMat, offL, offR);
  }

  // 5. Upgraded Start / Finish Truss Gantry + LED Header Strip + Painted Starting Grid Boxes
  const startSample = spline.sampleAtS(0);
  const startBasis = new THREE.Matrix4().makeBasis(
    startSample.left,
    startSample.up,
    startSample.forward
  );
  const startGroup = new THREE.Group();
  startGroup.position.copy(startSample.pos);
  startGroup.quaternion.setFromRotationMatrix(startBasis);

  const checkTex = makeCheckeredTexture(12, 2);
  const finishLine = new THREE.Mesh(
    new THREE.PlaneGeometry(startSample.width, 4.4),
    new THREE.MeshBasicMaterial({
      map: checkTex,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.position.y = 0.08;
  startGroup.add(finishLine);

  // Painted starting grid boxes (8 staggered U-shaped pole-position brackets behind the line)
  const gridPaintMat = new THREE.MeshBasicMaterial({
    color: track.theme === 'rainbow' ? '#fef08a' : '#f8fafc',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const gridFrontGeo = new THREE.PlaneGeometry(3.4, 0.36);
  const gridSideGeo = new THREE.PlaneGeometry(0.32, 3.8);
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -1 : 1;
    const gx = col * 3.8;
    const gz = -7.5 - row * 5.8 - (col > 0 ? 1.8 : 0);
    const front = new THREE.Mesh(gridFrontGeo, gridPaintMat);
    front.rotation.x = -Math.PI / 2;
    front.position.set(gx, 0.06, gz + 1.9);
    const sideL = new THREE.Mesh(gridSideGeo, gridPaintMat);
    sideL.rotation.x = -Math.PI / 2;
    sideL.position.set(gx - 1.54, 0.06, gz);
    const sideR = new THREE.Mesh(gridSideGeo, gridPaintMat);
    sideR.rotation.x = -Math.PI / 2;
    sideR.position.set(gx + 1.54, 0.06, gz);
    startGroup.add(front, sideL, sideR);
  }
  disposables.push(checkTex, gridPaintMat, gridFrontGeo, gridSideGeo);

  // Detailed open-truss towers & overhead bridge
  const trussMat = new THREE.MeshStandardMaterial({
    color: track.theme === 'neon' ? '#1e293b' : '#263244',
    roughness: 0.32,
    metalness: 0.82,
  });
  const gantryAccent = new THREE.Color(track.accentColor);
  const ledStripMat = new THREE.MeshBasicMaterial({ color: gantryAccent });
  pulseBeacons.push(ledStripMat);

  const chordGeo = new THREE.BoxGeometry(0.42, 13.4, 0.42);
  const braceGeo = new THREE.BoxGeometry(1.9, 0.28, 0.28);
  const xSpan = startSample.halfWidth + 1.9;
  for (const side of [-1, 1]) {
    const tx = side * xSpan;
    for (const [ox, oz] of [
      [-0.78, -0.78],
      [0.78, -0.78],
      [-0.78, 0.78],
      [0.78, 0.78],
    ]) {
      const col = new THREE.Mesh(chordGeo, trussMat);
      col.position.set(tx + ox, 6.7, oz);
      startGroup.add(col);
    }
    // Horizontal & diagonal truss cross-braces
    for (let y = 1.6; y <= 11.6; y += 2.5) {
      const b1 = new THREE.Mesh(braceGeo, trussMat);
      b1.position.set(tx, y, 0.78);
      const b2 = new THREE.Mesh(braceGeo, trussMat);
      b2.position.set(tx, y, -0.78);
      const b3 = new THREE.Mesh(braceGeo, trussMat);
      b3.position.set(tx + 0.78, y, 0);
      b3.rotation.y = Math.PI / 2;
      const b4 = new THREE.Mesh(braceGeo, trussMat);
      b4.position.set(tx - 0.78, y, 0);
      b4.rotation.y = Math.PI / 2;
      const diag = new THREE.Mesh(braceGeo, trussMat);
      diag.position.set(tx, y + 1.25, 0.78);
      diag.rotation.z = 0.72;
      diag.scale.x = 1.25;
      startGroup.add(b1, b2, b3, b4, diag);
    }
    // Concrete plinth base
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 2.6), trussMat);
    base.position.set(tx, 0.6, 0);
    startGroup.add(base);
  }

  // Overhead checkered banner + top/bottom glowing LED header strips
  const bannerW = startSample.width + 5.6;
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(bannerW, 2.7, 1.9),
    new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.38, metalness: 0.15 })
  );
  banner.position.set(0, 12.1, 0);
  const topLed = new THREE.Mesh(new THREE.BoxGeometry(bannerW + 0.8, 0.36, 2.15), ledStripMat);
  topLed.position.set(0, 13.55, 0);
  const botLed = new THREE.Mesh(new THREE.BoxGeometry(bannerW + 0.8, 0.32, 2.15), ledStripMat);
  botLed.position.set(0, 10.68, 0);
  const trussBack = new THREE.Mesh(new THREE.BoxGeometry(bannerW + 1.4, 0.45, 0.45), trussMat);
  trussBack.position.set(0, 14.0, 0);
  startGroup.add(banner, topLed, botLed, trussBack);
  disposables.push(trussMat, ledStripMat, chordGeo, braceGeo);

  // 3 Start Lights with hooded bezels
  const startLights: THREE.MeshBasicMaterial[] = [];
  for (let i = -1; i <= 1; i++) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.75, 2.3), trussMat);
    housing.position.set(i * 3.8, 9.5, 0);
    startGroup.add(housing);
    const mat = new THREE.MeshBasicMaterial({ color: 0x2a2a2a });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.64, 14, 10), mat);
    bulb.position.set(i * 3.8, 9.5, -1.12);
    const bulbF = bulb.clone();
    bulbF.position.z = 1.12;
    startGroup.add(bulb, bulbF);
    startLights.push(mat);
  }
  group.add(startGroup);

  // 6. Boost Pads & Glider Ramps (PRESERVED chevron orientation & scroll!)
  const boostTex = makeBoostPadTexture('boost');
  const gliderTex = makeBoostPadTexture('glider');
  animatedTextures.push(boostTex, gliderTex);

  for (const f of spline.features) {
    const basis = new THREE.Matrix4().makeBasis(f.left, f.up, f.forward);
    const pad = new THREE.Group();
    pad.position.copy(f.pos);
    pad.quaternion.setFromRotationMatrix(basis);

    if (f.kind === 'boost') {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(f.width, f.length),
        new THREE.MeshBasicMaterial({ map: boostTex, side: THREE.DoubleSide })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.12;
      pad.add(m);
    } else {
      const ramp = new THREE.Mesh(
        new THREE.BoxGeometry(f.width, 0.7, f.length),
        new THREE.MeshStandardMaterial({
          map: gliderTex,
          emissive: '#0284c7',
          emissiveIntensity: 0.45,
        })
      );
      ramp.position.set(0, 1.4, 0);
      ramp.rotation.x = -0.22; // tilts upward along +Z
      pad.add(ramp);
    }
    group.add(pad);
  }

  // 7. Item Boxes
  const boxTex = makeItemBoxTexture();
  const boxGeo = new THREE.BoxGeometry(2.5, 2.5, 2.5);
  const boxMat = new THREE.MeshStandardMaterial({
    map: boxTex,
    emissive: '#a855f7',
    emissiveIntensity: 0.48,
    roughness: 0.15,
    metalness: 0.35,
    transparent: true,
    opacity: 0.92,
  });
  const itemBoxes: WorldItemBox[] = [];
  for (const rowS of track.itemRows) {
    const sm = spline.sampleAtS(rowS);
    const count = 4;
    const spread = Math.min(14, sm.width * 0.62);
    for (let i = 0; i < count; i++) {
      const lat = -spread / 2 + (i / (count - 1)) * spread;
      const pos = sm.pos.clone().addScaledVector(sm.left, lat).addScaledVector(sm.up, 2.2);
      const wrap = new THREE.Group();
      wrap.position.copy(pos);
      const cube = new THREE.Mesh(boxGeo, boxMat);
      wrap.add(cube);
      group.add(wrap);
      itemBoxes.push({ mesh: wrap, s: rowS, lateral: lat, pos, active: true, respawnTimer: 0 });
    }
  }
  disposables.push(boxTex, boxGeo, boxMat);

  // 8. Embossed 24k Gold Medallion Coins
  const coinPbr = getGoldCoinTextures();
  const coinGeo = new THREE.CylinderGeometry(0.96, 0.96, 0.22, 24);
  const coinMat = new THREE.MeshPhysicalMaterial({
    color: '#ffd54f',
    map: coinPbr.map,
    bumpMap: coinPbr.bumpMap,
    bumpScale: 0.09,
    roughnessMap: coinPbr.roughnessMap ?? null,
    roughness: 0.14,
    metalness: 0.96,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    emissive: '#b45309',
    emissiveIntensity: 0.18,
  });
  const coins: WorldCoin[] = [];
  for (const line of track.coinLines) {
    for (let i = 0; i < line.count; i++) {
      const s = (line.sStart + i * 0.011) % 1;
      const sm = spline.sampleAtS(s);
      const pos = sm.pos
        .clone()
        .addScaledVector(sm.left, line.lateral)
        .addScaledVector(sm.up, 1.45);
      const m = new THREE.Mesh(coinGeo, coinMat);
      m.position.copy(pos);
      m.rotation.z = Math.PI / 2;
      group.add(m);
      coins.push({ mesh: m, s, lateral: line.lateral, pos, active: true, respawnTimer: 0 });
    }
  }
  disposables.push(coinGeo, coinMat);

  // 9. Track Support Pillars for elevated sections
  if (track.theme !== 'rainbow') {
    const pillarMat = new THREE.MeshStandardMaterial({
      color:
        track.theme === 'neon'
          ? '#1e293b'
          : track.theme === 'magma'
            ? '#1c1917'
            : '#64748b',
      roughness: 0.72,
      metalness: track.theme === 'neon' ? 0.5 : 0.15,
    });
    const capGeo = new THREE.BoxGeometry(5.2, 1.2, 4.4);
    for (let i = 0; i < spline.sampleCount; i += 24) {
      const sm = spline.samples[i];
      if (sm.pos.y > 4) {
        const h = sm.pos.y + 45;
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, h, 8), pillarMat);
        cyl.position.set(sm.pos.x, sm.pos.y - h / 2 - 1.2, sm.pos.z);
        const cap = new THREE.Mesh(capGeo, pillarMat);
        cap.position.set(sm.pos.x, sm.pos.y - 1.2, sm.pos.z);
        cap.rotation.y = Math.atan2(sm.forward.x, sm.forward.z);
        group.add(cyl, cap);
      }
    }
    disposables.push(pillarMat, capGeo);
  }

  // 10. Rich Biome Scenery + Sightlines + Grandstands + Waving Flags + Knockable Physics Props
  const ctx: SceneryContext = {
    group,
    spline,
    animatedTextures,
    animatedProps,
    flickerMats,
    pulseBeacons,
    rainbowRails,
    disposables,
  };
  addScenery(ctx);
  addRacingSightlines(ctx);
  const physicsProps = addPhysicsProps(ctx);

  const tmpColor = new THREE.Color();

  const update = (time: number, dt: number) => {
    updateWindTime(time);
    // Scroll boost/glider chevron textures FORWARD along +Z!
    boostTex.offset.y = (time * 2.1) % 1;
    gliderTex.offset.y = (time * 1.8) % 1;
    for (let i = 2; i < animatedTextures.length; i++) {
      animatedTextures[i].offset.x = (time * 0.025) % 1;
      animatedTextures[i].offset.y = (time * 0.018) % 1;
    }

    // Animate scenery props
    for (const ap of animatedProps) {
      if (ap.kind === 'windmill') {
        ap.obj.rotation.z = time * 1.4 + ap.phase;
      } else if (ap.kind === 'bubble') {
        ap.obj.position.y = ap.baseY + ((time * 4.5 + ap.phase * 12) % 42);
        ap.obj.position.x = ap.baseX + Math.sin(time * 1.6 + ap.phase) * 1.2;
      } else if (ap.kind === 'wisp') {
        ap.obj.position.x = ap.baseX + Math.cos(time * 1.15 + ap.phase) * 5.2;
        ap.obj.position.z = ap.baseZ + Math.sin(time * 1.15 + ap.phase) * 5.2;
        ap.obj.position.y = ap.baseY + Math.sin(time * 2.2 + ap.phase) * 2.2;
      } else if (ap.kind === 'cloud') {
        const drift = ((time * (ap.speed ?? 3.5) + ap.phase * 140) % 1100) - 550;
        ap.obj.position.x = ap.baseX + drift;
        ap.obj.position.y = ap.baseY + Math.sin(time * 0.4 + ap.phase) * 1.8;
      } else if (ap.kind === 'balloon') {
        ap.obj.position.y = ap.baseY + Math.sin(time * 0.7 + ap.phase) * 6.5;
        ap.obj.rotation.y = time * 0.12 + ap.phase;
      } else if (ap.kind === 'kelp') {
        ap.obj.rotation.z = Math.sin(time * 1.8 + ap.phase) * 0.14;
      } else if (ap.kind === 'flag') {
        ap.obj.rotation.y = Math.sin(time * 3.8 + ap.phase) * 0.28;
      } else if (ap.kind === 'ring') {
        ap.obj.rotation.z = time * 0.28 + ap.phase;
      }
    }

    // Flickering magma braziers
    if (flickerMats.length > 0) {
      for (let i = 0; i < flickerMats.length; i++) {
        const f = 0.78 + Math.sin(time * 9.5 + i * 2.1) * 0.16 + Math.sin(time * 16.3 + i) * 0.08;
        tmpColor.setRGB(1.0 * f, 0.46 * f, 0.06 * f);
        flickerMats[i].color.copy(tmpColor);
      }
    }

    // Pulsing neon beacons & LED strips
    if (pulseBeacons.length > 0) {
      const p = 0.72 + Math.sin(time * 4.2) * 0.28;
      for (let i = 0; i < pulseBeacons.length; i++) {
        if (track.theme === 'neon') {
          tmpColor.setHSL(((time * 0.12 + i * 0.35) % 1) * 0.42 + 0.5, 1.0, 0.52 + p * 0.18);
          pulseBeacons[i].color.copy(tmpColor);
        }
      }
    }

    // Pulsing rainbow guardrails (soft crystal glow — zero eye blowout!)
    if (rainbowRails.length > 0) {
      for (let i = 0; i < rainbowRails.length; i++) {
        const hue = (time * 0.12 + i * 0.5) % 1;
        tmpColor.setHSL(hue, 0.88, 0.54);
        rainbowRails[i].color.copy(tmpColor);
        rainbowRails[i].emissive.copy(tmpColor);
        rainbowRails[i].emissiveIntensity = 0.44 + Math.sin(time * 2.8 + i) * 0.07;
      }
    }

    // Spin & bob item boxes
    for (const ib of itemBoxes) {
      if (!ib.active) {
        ib.respawnTimer -= dt;
        if (ib.respawnTimer <= 0) {
          ib.active = true;
          ib.mesh.visible = true;
        }
        continue;
      }
      ib.mesh.rotation.y = time * 2.2 + ib.s * 20;
      ib.mesh.rotation.x = Math.sin(time * 1.7 + ib.lateral) * 0.35;
      ib.mesh.position.y = ib.pos.y + Math.sin(time * 3.0 + ib.s * 15) * 0.38;
    }

    // Spin coins
    for (const cn of coins) {
      if (!cn.active) {
        cn.respawnTimer -= dt;
        if (cn.respawnTimer <= 0) {
          cn.active = true;
          cn.mesh.visible = true;
        }
        continue;
      }
      cn.mesh.rotation.y = time * 3.4 + cn.s * 30;
    }
  };

  const setStartLightState = (stage: 'off' | 'red1' | 'red2' | 'red3' | 'go') => {
    if (stage === 'off') {
      startLights.forEach((m) => m.color.setHex(0x222222));
    } else if (stage === 'red1') {
      startLights[0].color.setHex(0xff2222);
      startLights[1].color.setHex(0x222222);
      startLights[2].color.setHex(0x222222);
    } else if (stage === 'red2') {
      startLights[0].color.setHex(0xff2222);
      startLights[1].color.setHex(0xff2222);
      startLights[2].color.setHex(0x222222);
    } else if (stage === 'red3') {
      startLights.forEach((m) => m.color.setHex(0xff2222));
    } else if (stage === 'go') {
      startLights.forEach((m) => m.color.setHex(0x22ff66));
    }
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return {
    group,
    itemBoxes,
    coins,
    physicsProps,
    startLights,
    animatedTextures,
    update,
    setStartLightState,
    dispose,
  };
}

/**
 * GPU-Instanced organic trees with furrowed bark + leaf-textured foliage swaying in global wind!
 */
function addInstancedTrees(
  ctx: SceneryContext,
  positions: Array<{ x: number; y: number; z: number; scale: number; rot: number }>,
  style: 'oak' | 'pine' | 'snow_pine' | 'dead'
): void {
  const count = positions.length;
  if (count === 0) return;

  const barkPbr = getBarkTextures();
  const leafPbr = getFoliageLeafTextures();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: style === 'dead' ? '#3f3834' : '#ffffff',
    map: barkPbr.map,
    bumpMap: barkPbr.bumpMap,
    bumpScale: 0.12,
    roughness: 0.94,
  });
  if (style === 'dead') applyWindShader(trunkMat, 0.16, 1.9, 0.06);

  const trunkGeo =
    style === 'dead'
      ? new THREE.CylinderGeometry(0.35, 1.4, 18, 7)
      : new THREE.CylinderGeometry(0.55, 1.15, 7.6, 8);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  trunks.castShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const p = positions[i];
    dummy.position.set(p.x, p.y + (style === 'dead' ? 9.0 : 3.8) * p.scale, p.z);
    dummy.rotation.set(0, p.rot, style === 'dead' ? (i % 2 === 0 ? 0.14 : -0.14) : 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
  }
  trunks.instanceMatrix.needsUpdate = true;
  ctx.group.add(trunks);
  ctx.disposables.push(trunkGeo, trunkMat);

  if (style === 'oak') {
    const cMatA = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      map: leafPbr.map,
      bumpMap: leafPbr.bumpMap,
      bumpScale: 0.14,
      roughness: 0.82,
    });
    const cMatB = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      map: leafPbr.map,
      bumpMap: leafPbr.bumpMap,
      bumpScale: 0.14,
      roughness: 0.84,
    });
    applyWindShader(cMatA, 0.42, 2.2, 0.16);
    applyWindShader(cMatB, 0.48, 2.4, 0.18);
    const geoA = new THREE.IcosahedronGeometry(4.6, 1);
    const geoB = new THREE.IcosahedronGeometry(3.4, 1);
    const meshA = new THREE.InstancedMesh(geoA, cMatA, count);
    const meshB = new THREE.InstancedMesh(geoB, cMatB, count);
    meshA.castShadow = true;
    for (let i = 0; i < count; i++) {
      const p = positions[i];
      dummy.position.set(p.x, p.y + 8.4 * p.scale, p.z);
      dummy.rotation.set(i * 0.4, p.rot, 0);
      dummy.scale.set(p.scale * 1.15, p.scale * 0.92, p.scale * 1.1);
      dummy.updateMatrix();
      meshA.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x + Math.cos(p.rot) * 2.1 * p.scale, p.y + 10.6 * p.scale, p.z + Math.sin(p.rot) * 2.1 * p.scale);
      dummy.scale.setScalar(p.scale * 0.92);
      dummy.updateMatrix();
      meshB.setMatrixAt(i, dummy.matrix);
    }
    meshA.instanceMatrix.needsUpdate = true;
    meshB.instanceMatrix.needsUpdate = true;
    ctx.group.add(meshA, meshB);
    ctx.disposables.push(geoA, geoB, cMatA, cMatB);
  } else if (style === 'pine' || style === 'snow_pine') {
    const pMatA = new THREE.MeshStandardMaterial({
      color: style === 'snow_pine' ? '#1e463a' : '#166534',
      map: leafPbr.map,
      bumpMap: leafPbr.bumpMap,
      bumpScale: 0.12,
      roughness: 0.85,
    });
    const pMatB = new THREE.MeshStandardMaterial({
      color: style === 'snow_pine' ? '#e2e8f0' : '#22c55e',
      map: style === 'snow_pine' ? null : leafPbr.map,
      roughness: style === 'snow_pine' ? 0.72 : 0.82,
    });
    applyWindShader(pMatA, 0.36, 2.0, 0.15);
    applyWindShader(pMatB, 0.44, 2.3, 0.18);
    const g1 = new THREE.ConeGeometry(4.8, 8.2, 9);
    const g2 = new THREE.ConeGeometry(3.3, 6.8, 9);
    const m1 = new THREE.InstancedMesh(g1, pMatA, count);
    const m2 = new THREE.InstancedMesh(g2, pMatB, count);
    for (let i = 0; i < count; i++) {
      const p = positions[i];
      dummy.position.set(p.x, p.y + 8.6 * p.scale, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      m1.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 13.4 * p.scale, p.z);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      m2.setMatrixAt(i, dummy.matrix);
    }
    m1.instanceMatrix.needsUpdate = true;
    m2.instanceMatrix.needsUpdate = true;
    ctx.group.add(m1, m2);
    ctx.disposables.push(g1, g2, pMatA, pMatB);
  }
}

/**
 * GPU-Instanced wind-blown grass / wheat / kelp blades (1 draw call per biome!).
 */
function addInstancedGrass(
  ctx: SceneryContext,
  positions: Array<{ x: number; y: number; z: number; scale: number; rot: number }>,
  colorHex: number,
  height = 1.9
): void {
  const count = positions.length;
  if (count === 0) return;

  const bladeGeo = new THREE.PlaneGeometry(0.95, height, 1, 2);
  bladeGeo.translate(0, height * 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  applyWindShader(mat, 0.55, 3.0, 0.42);
  const mesh = new THREE.InstancedMesh(bladeGeo, mat, count * 2);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const p = positions[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i * 2, dummy.matrix);

    dummy.rotation.set(0, p.rot + Math.PI * 0.5, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i * 2 + 1, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  ctx.group.add(mesh);
  ctx.disposables.push(bladeGeo, mat);
}

/**
 * 24 biome-themed knockable trackside physics props (cones, barrels, buoys, pumpkins, prism crystals!).
 */
function addPhysicsProps(ctx: SceneryContext): TrackPhysicsProp[] {
  const props: TrackPhysicsProp[] = [];
  const theme = ctx.spline.track.theme;
  const count = 24;

  const propColor =
    theme === 'sunburst' ? 0xf97316 :
    theme === 'farm' ? 0xd97706 :
    theme === 'underwater' ? 0x22d3ee :
    theme === 'snow' ? 0x38bdf8 :
    theme === 'haunted' ? 0xff6b00 :
    theme === 'neon' ? 0xec4899 :
    theme === 'magma' ? 0xf59e0b : 0xa855f7;

  const mat = new THREE.MeshPhysicalMaterial({
    color: propColor,
    emissive: theme === 'neon' || theme === 'rainbow' || theme === 'underwater' || theme === 'haunted' ? propColor : 0x000000,
    emissiveIntensity: theme === 'neon' || theme === 'rainbow' ? 0.65 : theme === 'haunted' ? 0.45 : 0.12,
    roughness: 0.25,
    metalness: theme === 'neon' || theme === 'rainbow' ? 0.55 : 0.18,
    clearcoat: 0.9,
  });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
  ctx.disposables.push(mat, baseMat);

  for (let i = 0; i < count; i++) {
    const s = ((i + 0.35) / count) * 0.94 + 0.03;
    const sm = ctx.spline.sampleAtS(s);
    const side = i % 2 === 0 ? 1 : -1;
    const lat = side * Math.max(4, sm.halfWidth - 1.35);
    const home = sm.pos.clone().addScaledVector(sm.left, lat).addScaledVector(sm.up, 0.75);

    const g = new THREE.Group();
    if (theme === 'sunburst' || theme === 'snow') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 10), mat);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 1.1), baseMat);
      plate.position.y = -0.68;
      g.add(cone, plate);
    } else if (theme === 'haunted') {
      const pump = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 10), mat);
      pump.scale.set(1.15, 0.85, 1.15);
      g.add(pump);
    } else if (theme === 'rainbow') {
      const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.82, 0), mat);
      crys.scale.set(0.75, 1.35, 0.75);
      g.add(crys);
    } else {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 1.45, 12), mat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.06, 6, 14), baseMat);
      ring.rotation.x = Math.PI / 2;
      g.add(barrel, ring);
    }
    g.position.copy(home);
    ctx.group.add(g);
    props.push({
      mesh: g,
      homePos: home.clone(),
      pos: home.clone(),
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      radius: 1.4,
      hit: false,
      resetTimer: 0,
    });
  }
  return props;
}

function addDriftingClouds(
  ctx: SceneryContext,
  count: number,
  baseHeight: number,
  tintHex = 0xffffff
): void {
  const { group, animatedProps, disposables } = ctx;
  const cloudTopMat = new THREE.MeshStandardMaterial({
    color: tintHex,
    emissive: tintHex,
    emissiveIntensity: 0.25,
    roughness: 0.95,
    transparent: true,
    opacity: 0.9,
  });
  const puffGeo = new THREE.SphereGeometry(14, 10, 8);
  disposables.push(cloudTopMat, puffGeo);

  for (let i = 0; i < count; i++) {
    const cloud = new THREE.Group();
    const baseZ = ((i * 197) % 900) - 450;
    const baseY = baseHeight + (i % 4) * 18;
    const scale = 0.9 + (i % 3) * 0.4;
    cloud.scale.setScalar(scale);
    for (let j = -2; j <= 2; j++) {
      const puff = new THREE.Mesh(puffGeo, cloudTopMat);
      puff.position.set(j * 11, j === 0 ? 5 : Math.abs(j) === 1 ? 2 : -1, (j % 2) * 3);
      puff.scale.set(
        j === 0 ? 1.35 : 0.95,
        j === 0 ? 0.68 : 0.48,
        0.85
      );
      cloud.add(puff);
    }
    cloud.position.set(110, baseY, baseZ);
    group.add(cloud);
    animatedProps.push({
      obj: cloud,
      kind: 'cloud',
      baseX: 110,
      baseY,
      baseZ,
      phase: i * 1.13,
      speed: 2.8 + (i % 4) * 1.1,
    });
  }
}

function addScenery(ctx: SceneryContext): void {
  const {
    group,
    spline,
    animatedTextures,
    animatedProps,
    flickerMats,
    pulseBeacons,
    disposables,
  } = ctx;
  const theme = spline.track.theme;
  const rng = mulberry32(theme.charCodeAt(0) * 997 + theme.charCodeAt(1) * 31);

  if (theme === 'farm') {
    const ter = getTerrainTexture('farm');
    const groundMat = new THREE.MeshStandardMaterial({
      map: ter.map,
      bumpMap: ter.bumpMap,
      bumpScale: 0.14,
      roughnessMap: ter.roughnessMap ?? null,
      roughness: 0.95,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -4.5;
    ground.receiveShadow = true;
    group.add(ground);
    disposables.push(ground.geometry, groundMat);

    // Sunlit rolling hills around farm perimeter
    const hillMat = new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.95 });
    const hillGeo = new THREE.SphereGeometry(95, 16, 12);
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const dist = 470 + (i % 3) * 85;
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.position.set(Math.cos(ang) * dist + 115, -36, Math.sin(ang) * dist);
      hill.scale.set(1.5 + (i % 2) * 0.4, 0.72 + (i % 3) * 0.18, 1.3);
      group.add(hill);
    }
    disposables.push(hillGeo, hillMat);

    const barnRed = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.78 });
    const roofDark = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.88 });
    const trimWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
    const siloMetal = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.3,
      metalness: 0.72,
    });
    const hayMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.95 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    disposables.push(barnRed, roofDark, trimWhite, siloMetal, hayMat, woodMat);

    // Classic Red Timber Barns with White X-Doors, Silver Silos & Spinning Windmills
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.4;
      const dist = 290 + (i % 2) * 45;
      const gx = Math.cos(ang) * dist + 115;
      const gz = Math.sin(ang) * dist;

      const barn = new THREE.Group();
      barn.position.set(gx, -4.5, gz);
      barn.rotation.y = -ang + Math.PI / 2;

      const body = new THREE.Mesh(new THREE.BoxGeometry(24, 15, 34), barnRed);
      body.position.y = 7.5;
      // Pitched gable roof
      const roof = new THREE.Mesh(new THREE.ConeGeometry(21, 11, 4), roofDark);
      roof.position.y = 20.5;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.0, 1.0, 1.28);

      // Iconic White X-Doors on both front & rear
      for (const zSign of [-1, 1]) {
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(10.8, 9.6, 0.7), trimWhite);
        doorFrame.position.set(0, 4.8, zSign * 17.1);
        const innerDoor = new THREE.Mesh(new THREE.BoxGeometry(9.2, 8.4, 0.8), barnRed);
        innerDoor.position.set(0, 4.8, zSign * 17.15);
        const xBar1 = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.85, 0.95), trimWhite);
        xBar1.position.set(0, 4.8, zSign * 17.25);
        xBar1.rotation.z = 0.72;
        const xBar2 = xBar1.clone();
        xBar2.rotation.z = -0.72;
        // Loft hay window
        const loft = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.2, 0.7), trimWhite);
        loft.position.set(0, 12.2, zSign * 17.1);
        barn.add(doorFrame, innerDoor, xBar1, xBar2, loft);
      }

      // Corner white trim beams
      for (const cx of [-12, 12]) {
        for (const cz of [-17, 17]) {
          const ct = new THREE.Mesh(new THREE.BoxGeometry(0.9, 15.2, 0.9), trimWhite);
          ct.position.set(cx, 7.5, cz);
          barn.add(ct);
        }
      }

      // Silver grain silo + dome + band rings
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 28, 14), siloMetal);
      silo.position.set(16.5, 14, -4);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(5.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        siloMetal
      );
      cap.position.set(16.5, 28, -4);
      barn.add(body, roof, silo, cap);
      group.add(barn);

      if (i % 2 === 0) {
        const wm = new THREE.Group();
        wm.position.set(gx - 24, -4.5, gz + 18);
        wm.rotation.y = -ang;
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 4.2, 32, 8), woodMat);
        tower.position.y = 16;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.2, 10), siloMetal);
        hub.rotation.x = Math.PI / 2;
        hub.position.set(0, 29, 2.1);
        const blades = new THREE.Group();
        blades.position.set(0, 29, 2.8);
        for (let b = 0; b < 4; b++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(2.6, 15, 0.45), trimWhite);
          blade.position.set(Math.sin((b * Math.PI) / 2) * 7.5, Math.cos((b * Math.PI) / 2) * 7.5, 0);
          blade.rotation.z = -(b * Math.PI) / 2;
          blades.add(blade);
        }
        wm.add(tower, hub, blades);
        group.add(wm);
        animatedProps.push({
          obj: blades,
          kind: 'windmill',
          baseX: wm.position.x,
          baseY: 29,
          baseZ: wm.position.z,
          phase: i,
        });
      }
    }

    // Golden Hay Bales (shared geometry)
    const baleGeo = new THREE.CylinderGeometry(2.2, 2.2, 3.6, 12);
    const fencePostGeo = new THREE.BoxGeometry(0.45, 2.4, 0.45);
    const fenceRailGeo = new THREE.BoxGeometry(0.28, 0.28, 8.5);
    disposables.push(baleGeo, fencePostGeo, fenceRailGeo);

    for (let i = 0; i < spline.sampleCount; i += 14) {
      const sm = spline.samples[i];
      for (const side of [-1, 1]) {
        const fPos = sm.pos.clone().addScaledVector(sm.left, side * (sm.halfWidth + 11.5));
        const fence = new THREE.Group();
        fence.position.set(fPos.x, -4.5, fPos.z);
        fence.rotation.y = Math.atan2(sm.forward.x, sm.forward.z);
        const fp = new THREE.Mesh(fencePostGeo, woodMat);
        fp.position.y = 1.2;
        const fr1 = new THREE.Mesh(fenceRailGeo, woodMat);
        fr1.position.set(0, 1.85, 0);
        const fr2 = new THREE.Mesh(fenceRailGeo, woodMat);
        fr2.position.set(0, 1.0, 0);
        fence.add(fp, fr1, fr2);
        group.add(fence);

        if (i % 28 === 0) {
          const bale = new THREE.Mesh(baleGeo, hayMat);
          const pos = sm.pos.clone().addScaledVector(sm.left, side * (sm.halfWidth + 17));
          bale.position.set(pos.x, -2.3, pos.z);
          bale.rotation.z = Math.PI / 2;
          bale.rotation.y = (i * 0.8) % Math.PI;
          group.add(bale);
        }
      }
    }

    // Lush swaying golden wheat fields + wind-blown oak trees around Moo Meadow
    const farmTrees: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    const wheatPos: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    for (let i = 0; i < spline.sampleCount; i += 10) {
      const sm = spline.samples[i];
      for (const side of [-1, 1]) {
        const gPos = sm.pos.clone().addScaledVector(sm.left, side * (sm.halfWidth + 14 + (i % 5) * 3));
        wheatPos.push({ x: gPos.x, y: -4.4, z: gPos.z, scale: 0.9 + (i % 4) * 0.25, rot: i * 0.9 + side });
        if (i % 20 === 0) {
          const tPos = sm.pos.clone().addScaledVector(sm.left, side * (sm.halfWidth + 32 + (i % 7) * 4));
          farmTrees.push({ x: tPos.x, y: -4.5, z: tPos.z, scale: 0.92 + (i % 5) * 0.14, rot: i * 1.1 });
        }
      }
    }
    addInstancedGrass(ctx, wheatPos, 0xeab308, 2.5);
    addInstancedTrees(ctx, farmTrees, 'oak');

    addDriftingClouds(ctx, 14, 96, 0xfffbeb);
  } else if (theme === 'underwater') {
    const ter = getTerrainTexture('underwater');
    const floorMat = new THREE.MeshStandardMaterial({
      map: ter.map,
      bumpMap: ter.bumpMap,
      bumpScale: 0.22,
      roughness: 0.9,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -24;
    group.add(floor);
    disposables.push(floor.geometry, floorMat);

    // Translucent caustic sunbeam light shafts descending from the ocean surface!
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.085,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beamGeo = new THREE.CylinderGeometry(8, 28, 175, 14, 1, true);
    disposables.push(beamMat, beamGeo);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const dist = 110 + (i % 3) * 75;
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(Math.cos(ang) * dist + 115, 62, Math.sin(ang) * dist);
      beam.rotation.z = 0.14 - (i % 3) * 0.06;
      beam.rotation.x = 0.08;
      group.add(beam);
    }

    const coralCols = [0xf43f5e, 0xfb923c, 0x22d3ee, 0xc084fc];
    const coralMats = coralCols.map(
      (col) =>
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.28,
          roughness: 0.65,
        })
    );
    const kelpMat = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.72 });
    applyWindShader(kelpMat, 1.35, 1.7, 0.09);
    const bubbleMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.58,
    });
    const marbleMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.76 });
    const branchGeo = new THREE.CylinderGeometry(0.65, 1.35, 11, 7);
    const kelpGeo = new THREE.CylinderGeometry(0.35, 0.85, 34, 6);
    const bubbleGeo = new THREE.SphereGeometry(0.95, 8, 8);
    const colGeo = new THREE.CylinderGeometry(2.6, 3.0, 32, 10);
    const lintelGeo = new THREE.BoxGeometry(22, 3.2, 4.8);
    disposables.push(...coralMats, kelpMat, bubbleMat, marbleMat, branchGeo, kelpGeo, bubbleGeo, colGeo, lintelGeo);

    for (let i = 0; i < spline.sampleCount; i += 16) {
      const sm = spline.samples[i];
      const side = i % 32 === 0 ? 1 : -1;
      const dist = sm.halfWidth + 18 + (i % 5) * 4;
      const pos = sm.pos.clone().addScaledVector(sm.left, side * dist);

      if (i % 64 === 0) {
        // Sunken marble temple arch
        const arch = new THREE.Group();
        arch.position.set(pos.x, -24, pos.z);
        arch.rotation.y = Math.atan2(sm.forward.x, sm.forward.z);
        const c1 = new THREE.Mesh(colGeo, marbleMat);
        c1.position.set(-7.5, 16, 0);
        const c2 = new THREE.Mesh(colGeo, marbleMat);
        c2.position.set(7.5, 16, 0);
        const lintel = new THREE.Mesh(lintelGeo, marbleMat);
        lintel.position.set(0, 33, 0);
        lintel.rotation.z = (i % 128 === 0 ? 0.06 : -0.04);
        arch.add(c1, c2, lintel);
        group.add(arch);
      } else {
        // Multi-branch coral cluster
        const cGroup = new THREE.Group();
        cGroup.position.set(pos.x, -22, pos.z);
        const cMat = coralMats[i % coralMats.length];
        for (let b = 0; b < 4; b++) {
          const br = new THREE.Mesh(branchGeo, cMat);
          br.position.set(Math.cos(b * 1.6) * 2.2, 5 + (b % 2) * 2.5, Math.sin(b * 1.6) * 2.2);
          br.rotation.z = (b - 1.5) * 0.34;
          br.rotation.x = (b % 2 === 0 ? 0.22 : -0.2);
          cGroup.add(br);
        }
        group.add(cGroup);
      }

      // Waving kelp frond
      const kelp = new THREE.Mesh(kelpGeo, kelpMat);
      kelp.position.set(pos.x + 8 * side, -7, pos.z);
      group.add(kelp);
      animatedProps.push({
        obj: kelp,
        kind: 'kelp',
        baseX: kelp.position.x,
        baseY: -7,
        baseZ: pos.z,
        phase: i * 0.4,
      });

      // Rising animated bubble
      const bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
      bubble.position.set(pos.x - 4 * side, -18, pos.z);
      const bScale = 0.65 + (i % 3) * 0.45;
      bubble.scale.setScalar(bScale);
      group.add(bubble);
      animatedProps.push({
        obj: bubble,
        kind: 'bubble',
        baseX: bubble.position.x,
        baseY: -18,
        baseZ: pos.z,
        phase: i * 0.3,
      });
    }
  } else if (theme === 'snow') {
    const ter = getTerrainTexture('snow');
    const groundMat = new THREE.MeshStandardMaterial({
      map: ter.map,
      bumpMap: ter.bumpMap,
      bumpScale: 0.14,
      roughnessMap: ter.roughnessMap ?? null,
      roughness: 0.85,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -4;
    ground.receiveShadow = true;
    group.add(ground);
    disposables.push(ground.geometry, groundMat);

    const snowMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72 });
    const rockMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.88 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
    const winMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const pineMat = new THREE.MeshStandardMaterial({ color: '#065f46', roughness: 0.82 });
    const pineGeo1 = new THREE.ConeGeometry(4.8, 10, 8);
    const pineGeo2 = new THREE.ConeGeometry(3.4, 8, 8);
    const trunkGeo = new THREE.CylinderGeometry(0.6, 0.95, 6, 7);
    disposables.push(snowMat, rockMat, woodMat, winMat, pineMat, pineGeo1, pineGeo2, trunkGeo);

    // Snow-capped jagged alpine peaks around perimeter
    for (let i = 0; i < 22; i++) {
      const ang = (i / 22) * Math.PI * 2;
      const dist = 345 + (i % 3) * 65;
      const h = 115 + (i % 5) * 30;
      const r = 64 + (i % 3) * 16;
      const mt = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rockMat);
      mt.position.set(Math.cos(ang) * dist + 115, h / 2 - 6, Math.sin(ang) * dist);
      mt.rotation.y = i * 0.7;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.44, h * 0.4, 7), snowMat);
      cap.position.set(mt.position.x, h * 0.78 - 2, mt.position.z);
      cap.rotation.y = mt.rotation.y;
      group.add(mt, cap);
    }

    // GPU-Instanced wind-blown snow pines around Alpine Frost Peak
    const snowTrees: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    for (let i = 0; i < spline.sampleCount; i += 14) {
      const sm = spline.samples[i];
      for (const side of [-1, 1]) {
        const pos = sm.pos.clone().addScaledVector(sm.left, side * (sm.halfWidth + 21));
        if (i % 56 === 0 && side === 1) {
          const chalet = new THREE.Group();
          chalet.position.set(pos.x, -4, pos.z);
          chalet.rotation.y = Math.atan2(sm.left.x, sm.left.z);
          const body = new THREE.Mesh(new THREE.BoxGeometry(17, 10.5, 14), woodMat);
          body.position.y = 5.25;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(14, 8.5, 4), snowMat);
          roof.position.y = 14.5;
          roof.rotation.y = Math.PI / 4;
          const chimney = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6, 2.2), rockMat);
          chimney.position.set(4.5, 16, -2);
          for (const wx of [-4.2, 4.2]) {
            const win = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 0.55), winMat);
            win.position.set(wx, 5.5, 7.15);
            chalet.add(win);
          }
          const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.8, 0.5), woodMat);
          door.position.set(0, 2.4, 7.12);
          chalet.add(body, roof, chimney, door);
          group.add(chalet);
        } else {
          snowTrees.push({
            x: pos.x,
            y: -4,
            z: pos.z,
            scale: 0.85 + (i % 4) * 0.16,
            rot: i * 1.3 + side,
          });
        }
      }
    }
    addInstancedTrees(ctx, snowTrees, 'snow_pine');

    addDriftingClouds(ctx, 12, 106, 0xf1f5f9);
  } else if (theme === 'haunted') {
    const ter = getTerrainTexture('haunted');
    const groundMat = new THREE.MeshStandardMaterial({
      map: ter.map,
      bumpMap: ter.bumpMap,
      bumpScale: 0.16,
      roughness: 0.94,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -4;
    group.add(ground);
    disposables.push(ground.geometry, groundMat);

    // Towering Gothic Haunted Mansion with glowing amber windows & tall spires!
    const manorMat = new THREE.MeshStandardMaterial({ color: '#1e1b2e', roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#3b0764', roughness: 0.65 });
    const winGlow = new THREE.MeshBasicMaterial({ color: 0xfb923c });
    const manor = new THREE.Group();
    manor.position.set(110, -4, -320);

    const keep = new THREE.Mesh(new THREE.BoxGeometry(74, 48, 44), manorMat);
    keep.position.y = 24;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(54, 28, 4), roofMat);
    roof.position.y = 61;
    roof.rotation.y = Math.PI / 4;
    // Central bell spire
    const bellTower = new THREE.Mesh(new THREE.BoxGeometry(16, 36, 16), manorMat);
    bellTower.position.set(0, 56, 0);
    const bellSpire = new THREE.Mesh(new THREE.ConeGeometry(12, 32, 4), roofMat);
    bellSpire.position.set(0, 88, 0);
    bellSpire.rotation.y = Math.PI / 4;
    manor.add(keep, roof, bellTower, bellSpire);

    for (const tx of [-40, 40]) {
      const tur = new THREE.Mesh(new THREE.CylinderGeometry(10, 12.5, 68, 8), manorMat);
      tur.position.set(tx, 34, 8);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(13.5, 30, 8), roofMat);
      spire.position.set(tx, 82, 8);
      const tWin = new THREE.Mesh(new THREE.BoxGeometry(4.5, 8.5, 1), winGlow);
      tWin.position.set(tx, 48, 18.5);
      manor.add(tur, spire, tWin);
    }
    for (let wy = 16; wy <= 34; wy += 16) {
      for (let wx = -24; wx <= 24; wx += 16) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(6, 10, 1), winGlow);
        win.position.set(wx, wy, 22.3);
        manor.add(win);
      }
    }
    group.add(manor);
    disposables.push(manorMat, roofMat, winGlow);

    // Dead twisted trees, carved glowing jack-o'-lanterns & orbiting purple wisps
    const jackTex = makeJackOLanternTexture();
    const pumMat = new THREE.MeshStandardMaterial({
      map: jackTex,
      emissive: '#ff5500',
      emissiveMap: jackTex,
      emissiveIntensity: 0.65,
      roughness: 0.65,
    });
    const wispMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.72,
    });
    const deadMat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.95 });
    applyWindShader(deadMat, 0.24, 2.2, 0.08);
    const tombMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 });
    const pumGeo = new THREE.SphereGeometry(2.3, 12, 10);
    const branchGeo = new THREE.CylinderGeometry(0.28, 0.75, 11, 6);
    const tombGeo = new THREE.BoxGeometry(2.2, 4.2, 0.65);
    disposables.push(jackTex, pumMat, wispMat, deadMat, tombMat, pumGeo, branchGeo, tombGeo);

    for (let i = 0; i < spline.sampleCount; i += 20) {
      const sm = spline.samples[i];
      const side = i % 40 === 0 ? 1 : -1;
      const pos = sm.pos.clone().addScaledVector(sm.left, side * (sm.halfWidth + 10));

      const pumpkin = new THREE.Mesh(pumGeo, pumMat);
      pumpkin.position.set(pos.x, pos.y + 1.8, pos.z);
      pumpkin.scale.set(1.18, 0.86, 1.18);
      pumpkin.rotation.y = Math.atan2(sm.left.x, sm.left.z) * -side;
      group.add(pumpkin);

      // Multi-branch gnarled dead tree
      const tree = new THREE.Group();
      tree.position.set(pos.x + side * 9, -4, pos.z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.5, 22, 6), deadMat);
      trunk.position.y = 10;
      trunk.rotation.z = side * 0.16;
      const limb1 = new THREE.Mesh(branchGeo, deadMat);
      limb1.position.set(side * 2.5, 16, 0.6);
      limb1.rotation.z = -side * 0.85;
      const limb2 = new THREE.Mesh(branchGeo, deadMat);
      limb2.position.set(-side * 2.2, 13, -1.2);
      limb2.rotation.z = side * 0.78;
      limb2.rotation.x = 0.35;
      tree.add(trunk, limb1, limb2);
      group.add(tree);

      // Weathered headstone
      if (i % 40 !== 0) {
        const tomb = new THREE.Mesh(tombGeo, tombMat);
        tomb.position.set(pos.x + side * 4.5, -2.0, pos.z + 3);
        tomb.rotation.z = (rng() - 0.5) * 0.18;
        tomb.rotation.y = rng() * Math.PI;
        group.add(tomb);
      }

      if (i % 40 === 0) {
        const wisp = new THREE.Mesh(new THREE.SphereGeometry(1.35, 10, 8), wispMat);
        wisp.position.set(pos.x, pos.y + 8.5, pos.z);
        group.add(wisp);
        animatedProps.push({
          obj: wisp,
          kind: 'wisp',
          baseX: pos.x,
          baseY: pos.y + 8.5,
          baseZ: pos.z,
          phase: i * 0.5,
        });
      }
    }
  } else if (theme === 'sunburst') {
    const ter = getTerrainTexture('sunburst');
    const groundMat = new THREE.MeshStandardMaterial({
      map: ter.map,
      bumpMap: ter.bumpMap,
      bumpScale: 0.12,
      roughnessMap: ter.roughnessMap ?? null,
      roughness: 0.94,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -4.5;
    ground.receiveShadow = true;
    group.add(ground);
    disposables.push(ground.geometry, groundMat);

    // Rolling emerald hills ring
    const hillMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.92 });
    const hillGeo = new THREE.SphereGeometry(95, 16, 12);
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = 470 + (i % 3) * 85;
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.position.set(Math.cos(ang) * dist + 115, -38, Math.sin(ang) * dist);
      hill.scale.set(1.55 + (i % 2) * 0.4, 0.78 + (i % 3) * 0.2, 1.35);
      group.add(hill);
    }
    disposables.push(hillGeo, hillMat);

    // Multi-tier layered pine & broadleaf oak trees with dark wood trunks
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c2f12', roughness: 0.92 });
    const leafMatA = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 });
    const leafMatB = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.8 });
    const leafMatC = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.82 });
    const trunkGeo = new THREE.CylinderGeometry(0.65, 1.05, 6.2, 7);
    const oakGeo = new THREE.DodecahedronGeometry(4.4, 0);
    const pineGeo1 = new THREE.ConeGeometry(4.6, 7.6, 8);
    const pineGeo2 = new THREE.ConeGeometry(3.4, 6.4, 8);
    const pineGeo3 = new THREE.ConeGeometry(2.1, 4.8, 8);
    disposables.push(
      trunkMat,
      leafMatA,
      leafMatB,
      leafMatC,
      trunkGeo,
      oakGeo,
      pineGeo1,
      pineGeo2,
      pineGeo3
    );

    // GPU-Instanced lush wind-blown oak & pine forest + swaying trackside grass!
    const oakTrees: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    const pineTrees: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    const grassPos: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    for (let i = 0; i < spline.sampleCount; i += 10) {
      const sm = spline.samples[i];
      for (const side of [-1, 1]) {
        const gDist = sm.halfWidth + 8 + (i % 6) * 2.2;
        const gPos = sm.pos.clone().addScaledVector(sm.left, side * gDist);
        grassPos.push({ x: gPos.x, y: -4.4, z: gPos.z, scale: 0.9 + (i % 4) * 0.2, rot: i * 1.1 + side });
        if (i % 14 === 0) {
          const dist = sm.halfWidth + 22 + (i % 7) * 5;
          const pos = sm.pos.clone().addScaledVector(sm.left, side * dist);
          const entry = {
            x: pos.x,
            y: -4.5,
            z: pos.z,
            scale: 0.9 + ((i * 37) % 10) * 0.06,
            rot: (i * 1.7 + side) % (Math.PI * 2),
          };
          if (i % 3 === 0) oakTrees.push(entry);
          else pineTrees.push(entry);
        }
      }
    }
    addInstancedTrees(ctx, oakTrees, 'oak');
    addInstancedTrees(ctx, pineTrees, 'pine');
    addInstancedGrass(ctx, grassPos, 0x4ade80, 1.9);

    // Floating colorful Hot-Air Balloons!
    const balloonColors = [0xef4444, 0xfacc15, 0x0ea5e9, 0xec4899, 0x22c55e, 0xf97316];
    const envGeo = new THREE.SphereGeometry(12, 16, 12);
    const basketGeo = new THREE.BoxGeometry(4.2, 3.6, 4.2);
    const ropeMat = new THREE.MeshBasicMaterial({ color: 0x3f2e21 });
    disposables.push(envGeo, basketGeo, ropeMat);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.3;
      const dist = 240 + (i % 2) * 90;
      const bGroup = new THREE.Group();
      const by = 78 + (i % 3) * 20;
      bGroup.position.set(Math.cos(ang) * dist + 115, by, Math.sin(ang) * dist);
      const envMat = new THREE.MeshStandardMaterial({
        color: balloonColors[i % balloonColors.length],
        roughness: 0.55,
      });
      const env = new THREE.Mesh(envGeo, envMat);
      env.scale.set(1, 1.24, 1);
      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(11.9, 0.9, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      stripe.rotation.x = Math.PI / 2;
      const basket = new THREE.Mesh(basketGeo, ropeMat);
      basket.position.y = -18.5;
      bGroup.add(env, stripe, basket);
      group.add(bGroup);
      animatedProps.push({
        obj: bGroup,
        kind: 'balloon',
        baseX: bGroup.position.x,
        baseY: by,
        baseZ: bGroup.position.z,
        phase: i * 1.4,
      });
      disposables.push(envMat);
    }

    addDriftingClouds(ctx, 16, 98, 0xffffff);
  } else if (theme === 'neon') {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(2000, 2000),
      new THREE.MeshStandardMaterial({ color: '#050412', roughness: 0.25, metalness: 0.65 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -40;
    group.add(floor);
    disposables.push(floor.geometry, floor.material as THREE.Material);

    const grid = new THREE.GridHelper(1600, 56, 0x00f5ff, 0x4c1d95);
    grid.position.y = -39.5;
    group.add(grid);

    const facadeCyan = getSkyscraperFacadeTexture('#00f5ff');
    const facadeMag = getSkyscraperFacadeTexture('#ec4899');
    const bMatCyan = new THREE.MeshStandardMaterial({
      map: facadeCyan.map,
      emissive: '#ffffff',
      emissiveMap: facadeCyan.emissiveMap ?? null,
      emissiveIntensity: 0.92,
      bumpMap: facadeCyan.bumpMap,
      bumpScale: 0.08,
      roughness: 0.32,
      metalness: 0.6,
    });
    const bMatMag = new THREE.MeshStandardMaterial({
      map: facadeMag.map,
      emissive: '#ffffff',
      emissiveMap: facadeMag.emissiveMap ?? null,
      emissiveIntensity: 0.92,
      bumpMap: facadeMag.bumpMap,
      bumpScale: 0.08,
      roughness: 0.32,
      metalness: 0.6,
    });
    const winCyan = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
    const winMag = new THREE.MeshBasicMaterial({ color: 0xec4899 });
    pulseBeacons.push(winCyan, winMag);

    const signTextures = [
      makeBillboardTexture('CYBER GP', '#00f5ff', '#09021f'),
      makeBillboardTexture('NITRO', '#ec4899', '#130428'),
      makeBillboardTexture('SKYLINE', '#fde047', '#0f172a'),
      makeBillboardTexture('HYPER', '#a855f7', '#09021f'),
    ];
    const signMats = signTextures.map((t) => {
      const m = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.65, side: THREE.DoubleSide });
      applyWindShader(m, 0.25, 2.6, 0.06);
      return m;
    });
    disposables.push(bMatCyan, bMatMag, winCyan, winMag, ...signTextures, ...signMats);

    // Dense cyberpunk skyline towers + glowing rooftop neon signs
    for (let i = 0; i < 44; i++) {
      const ang = (i / 44) * Math.PI * 2;
      const dist = 335 + (i % 4) * 58;
      const w = 22 + (i % 5) * 8;
      const h = 95 + (i % 7) * 32;
      const tx = Math.cos(ang) * dist + 120;
      const tz = Math.sin(ang) * dist;
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, w),
        i % 2 === 0 ? bMatCyan : bMatMag
      );
      tower.position.set(tx, h / 2 - 40, tz);
      group.add(tower);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 1.4, 3.2, w + 1.4),
        i % 2 === 0 ? winCyan : winMag
      );
      trim.position.set(tx, tower.position.y + h * 0.44, tz);
      group.add(trim);

      // Rooftop neon billboard signs facing inward
      if (i % 3 === 0) {
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(w * 0.95, 14),
          signMats[i % signMats.length]
        );
        sign.position.set(tx, h - 28, tz);
        sign.lookAt(120, h - 28, 0);
        group.add(sign);
      }
    }
  } else if (theme === 'magma') {
    // Textured scrolling molten lava lake
    const lavaPbr = getLavaTextures();
    animatedTextures.push(lavaPbr.map);
    const lavaMat = new THREE.MeshStandardMaterial({
      map: lavaPbr.map,
      emissive: '#ff6b00',
      emissiveMap: lavaPbr.emissiveMap ?? lavaPbr.map,
      emissiveIntensity: 1.05,
      bumpMap: lavaPbr.bumpMap,
      bumpScale: 0.25,
      roughness: 0.7,
    });
    const lava = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), lavaMat);
    lava.rotation.x = -Math.PI / 2;
    lava.position.y = -22;
    group.add(lava);
    disposables.push(lava.geometry, lavaMat);

    // Volcanic ash/basalt perimeter ledges using getTerrainTexture('magma')
    const ashTer = getTerrainTexture('magma');
    const ashMat = new THREE.MeshStandardMaterial({
      map: ashTer.map,
      bumpMap: ashTer.bumpMap,
      bumpScale: 0.35,
      emissive: '#ff5500',
      emissiveMap: ashTer.emissiveMap ?? null,
      emissiveIntensity: 0.55,
      roughness: 0.9,
    });
    const bankGeo = new THREE.CylinderGeometry(48, 72, 16, 8);
    disposables.push(ashMat, bankGeo);
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.15;
      const dist = 345 + (i % 2) * 55;
      const ledge = new THREE.Mesh(bankGeo, ashMat);
      ledge.position.set(Math.cos(ang) * dist + 120, -16, Math.sin(ang) * dist);
      ledge.scale.set(1.4, 0.75, 1.1);
      group.add(ledge);
    }

    // Fiery volcano peaks with glowing lava caps
    const rockMat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.92 });
    const glowMat = new THREE.MeshBasicMaterial({ color: '#ff6600' });
    flickerMats.push(glowMat);
    disposables.push(rockMat, glowMat);

    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2;
      const dist = 365 + (i % 3) * 70;
      const h = 95 + (i % 5) * 28;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(58 + (i % 4) * 14, h, 7), rockMat);
      cone.position.set(Math.cos(ang) * dist + 120, h / 2 - 22, Math.sin(ang) * dist);
      group.add(cone);

      if (i % 2 === 0) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(14, 18, 6.5, 8), glowMat);
        cap.position.set(cone.position.x, h - 22, cone.position.z);
        group.add(cap);
      }
    }

    // Obsidian castle battlements & burning iron braziers with flickering glow
    const castleMat = new THREE.MeshStandardMaterial({
      color: '#1c1917',
      roughness: 0.72,
      metalness: 0.42,
    });
    const merlonGeo = new THREE.BoxGeometry(1.1, 1.4, 1.1);
    const bowlGeo = new THREE.CylinderGeometry(1.75, 1.0, 1.1, 8);
    disposables.push(castleMat, merlonGeo, bowlGeo);

    for (let i = 0; i < spline.sampleCount; i += 32) {
      const sm = spline.samples[i];
      for (const side of [-1, 1]) {
        const p = sm.pos.clone().addScaledVector(sm.left, side * (sm.halfWidth + 4.8));
        const tower = new THREE.Mesh(new THREE.BoxGeometry(3.8, 10, 3.8), castleMat);
        tower.position.set(p.x, p.y + 3.8, p.z);
        group.add(tower);
        for (const [mx, mz] of [
          [-1.3, -1.3],
          [1.3, -1.3],
          [-1.3, 1.3],
          [1.3, 1.3],
        ]) {
          const merlon = new THREE.Mesh(merlonGeo, castleMat);
          merlon.position.set(p.x + mx, p.y + 9.4, p.z + mz);
          group.add(merlon);
        }
        const bowl = new THREE.Mesh(bowlGeo, castleMat);
        bowl.position.set(p.x, p.y + 9.5, p.z);
        const fMat = new THREE.MeshBasicMaterial({ color: 0xff7700 });
        flickerMats.push(fMat);
        const fire = new THREE.Mesh(new THREE.SphereGeometry(1.35, 8, 8), fMat);
        fire.position.set(p.x, p.y + 10.9, p.z);
        fire.scale.set(1, 1.35, 1);
        group.add(bowl, fire);
        disposables.push(fMat);
      }
    }
  } else {
    // Starlight Rainbow: dense multicolor starfield + glowing tilted star rings + twin ringed planets
    const starCount = 2200;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0x67e8f9),
      new THREE.Color(0xf472b6),
      new THREE.Color(0xfde047),
      new THREE.Color(0xc084fc),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 400 + rng() * 480;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta) + 120;
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = palette[Math.floor(rng() * palette.length)];
      starCol[i * 3] = c.r;
      starCol[i * 3 + 1] = c.g;
      starCol[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    const starMat = new THREE.PointsMaterial({
      size: 3.1,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
    });
    const stars = new THREE.Points(starGeo, starMat);
    group.add(stars);
    disposables.push(starGeo, starMat);

    // Glowing tilted star rings framing the track
    const ringColors = [0x00f5ff, 0xf472b6, 0xfde047, 0xa855f7];
    for (let i = 0; i < 4; i++) {
      const sVal = 0.14 + i * 0.24;
      const sm = spline.sampleAtS(sVal);
      const basis = new THREE.Matrix4().makeBasis(sm.left, sm.up, sm.forward);
      const rWrap = new THREE.Group();
      rWrap.position.copy(sm.pos).addScaledVector(sm.up, 2.5);
      rWrap.quaternion.setFromRotationMatrix(basis);

      const rMat = new THREE.MeshBasicMaterial({ color: ringColors[i % ringColors.length] });
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(sm.halfWidth + 13, 0.9, 10, 48),
        rMat
      );
      torus.rotation.x = 0.24 * (i % 2 === 0 ? 1 : -1);
      rWrap.add(torus);
      group.add(rWrap);
      animatedProps.push({
        obj: torus,
        kind: 'ring',
        baseX: 0,
        baseY: 0,
        baseZ: 0,
        phase: i * 1.1,
      });
      disposables.push(rMat);
    }

    // Twin illuminated ringed planets
    const p1 = new THREE.Mesh(
      new THREE.SphereGeometry(68, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#6366f1',
        emissive: '#4f46e5',
        emissiveIntensity: 0.42,
        roughness: 0.35,
      })
    );
    p1.position.set(-280, 120, 260);
    const r1 = new THREE.Mesh(
      new THREE.RingGeometry(88, 128, 42),
      new THREE.MeshBasicMaterial({
        color: '#f472b6',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.68,
      })
    );
    r1.rotation.x = Math.PI / 2.3;
    r1.rotation.y = 0.32;
    p1.add(r1);
    group.add(p1);

    const p2 = new THREE.Mesh(
      new THREE.SphereGeometry(48, 22, 16),
      new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0.46,
        roughness: 0.4,
      })
    );
    p2.position.set(510, 118, -250);
    const r2 = new THREE.Mesh(
      new THREE.RingGeometry(64, 92, 38),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.62,
      })
    );
    r2.rotation.x = Math.PI / 2.1;
    r2.rotation.y = -0.35;
    p2.add(r2);
    group.add(p2);
  }
}

function makeChevronBoardTexture(color: string, pointLeft: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = color;
  ctx.beginPath();
  if (pointLeft) {
    ctx.moveTo(106, 6);
    ctx.lineTo(50, 6);
    ctx.lineTo(14, 32);
    ctx.lineTo(50, 58);
    ctx.lineTo(106, 58);
    ctx.lineTo(70, 32);
  } else {
    ctx.moveTo(22, 6);
    ctx.lineTo(78, 6);
    ctx.lineTo(114, 32);
    ctx.lineTo(78, 58);
    ctx.lineTo(22, 58);
    ctx.lineTo(58, 32);
  }
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addRacingSightlines(ctx: SceneryContext): void {
  const { group, spline, animatedProps, disposables } = ctx;
  const theme = spline.track.theme;

  // 1. Correctly oriented Left/Right turn chevron signs on outside edge (separate textures!)
  const chevColor =
    theme === 'neon'
      ? '#00f5ff'
      : theme === 'magma'
        ? '#ff7b00'
        : theme === 'rainbow'
          ? '#f472b6'
          : theme === 'underwater'
            ? '#22d3ee'
            : theme === 'haunted'
              ? '#c084fc'
              : '#facc15';
  const chevLeftTex = makeChevronBoardTexture(chevColor, true);
  const chevRightTex = makeChevronBoardTexture(chevColor, false);
  const chevLeftMat = new THREE.MeshBasicMaterial({ map: chevLeftTex, side: THREE.DoubleSide });
  const chevRightMat = new THREE.MeshBasicMaterial({ map: chevRightTex, side: THREE.DoubleSide });
  const chevGeo = new THREE.PlaneGeometry(4.4, 2.2);
  disposables.push(chevLeftTex, chevRightTex, chevLeftMat, chevRightMat, chevGeo);

  for (let i = 0; i < spline.sampleCount; i += 10) {
    const sm = spline.samples[i];
    if (sm.s < 0.08 || sm.s > 0.92) continue;
    if (Math.abs(sm.curvature) < 0.085) continue;
    const turningLeft = sm.curvature > 0;
    const outsideSign = turningLeft ? -1 : 1;
    const pos = sm.pos
      .clone()
      .addScaledVector(sm.left, outsideSign * (sm.halfWidth + 2.6))
      .addScaledVector(sm.up, 2.6);
    const board = new THREE.Mesh(chevGeo, turningLeft ? chevLeftMat : chevRightMat);
    board.position.copy(pos);
    const basis = new THREE.Matrix4().makeBasis(sm.left, sm.up, sm.forward);
    board.quaternion.setFromRotationMatrix(basis);
    board.rotateY(Math.PI + outsideSign * 0.25);
    group.add(board);
  }

  // 2. Packed cheering Spectator Grandstands with waving stadium banner flags!
  const st = spline.sampleAtS(0);
  const stBasis = new THREE.Matrix4().makeBasis(st.left, st.up, st.forward);
  const standColor = theme === 'neon' ? '#1e1b4b' : theme === 'magma' ? '#292524' : '#334155';
  const roofColor = spline.track.accentColor;
  const standMat = new THREE.MeshStandardMaterial({ color: standColor, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofColor,
    emissive: theme === 'neon' || theme === 'rainbow' ? roofColor : '#000000',
    emissiveIntensity: theme === 'neon' || theme === 'rainbow' ? 0.5 : 0,
    roughness: 0.35,
  });

  if (theme !== 'rainbow') {
    const crowdTex = makeCrowdTexture(standColor);
    const crowdMat = new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.78 });
    const postMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.45,
      metalness: 0.72,
    });
    const flagColors = [0xef4444, 0xfacc15, 0x0ea5e9, 0x22c55e, 0xec4899, 0xa855f7];
    const flagMats = flagColors.map((col) => {
      const m = new THREE.MeshStandardMaterial({
        color: col,
        emissive: theme === 'neon' ? col : 0x000000,
        emissiveIntensity: theme === 'neon' ? 0.35 : 0,
        side: THREE.DoubleSide,
      });
      applyWindShader(m, 0.34, 4.2, 0.55);
      return m;
    });
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.16, 4.8, 6);
    const flagGeo = new THREE.PlaneGeometry(3.2, 1.8);
    disposables.push(standMat, roofMat, crowdTex, crowdMat, postMat, ...flagMats, poleGeo, flagGeo);

    for (const side of [-1, 1]) {
      const stand = new THREE.Group();
      stand.position.copy(st.pos).addScaledVector(st.left, side * (st.halfWidth + 11.4));
      stand.quaternion.setFromRotationMatrix(stBasis);
      const base = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.2, 42), standMat);
      base.position.y = 1.6;
      const crowdWall = new THREE.Mesh(new THREE.PlaneGeometry(40, 5.4), crowdMat);
      crowdWall.position.set(-side * 4.18, 5.4, 0);
      crowdWall.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      const backing = new THREE.Mesh(new THREE.BoxGeometry(8.2, 5.4, 42), standMat);
      backing.position.y = 5.4;
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(9.4, 1.1, 43), roofMat);
      fascia.position.y = 8.4;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(11.8, 1.0, 45), roofMat);
      roof.position.y = 12.1;
      stand.add(base, backing, crowdWall, fascia, roof);

      // Structural roof columns
      for (const pz of [-18, -6, 6, 18]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.2, 8), postMat);
        post.position.set(-side * 4.3, 10.1, pz);
        stand.add(post);
      }

      // Colorful waving stadium banner flags along roof edge
      for (let f = 0; f < 5; f++) {
        const fz = -16 + f * 8;
        const pole = new THREE.Mesh(poleGeo, postMat);
        pole.position.set(0, 14.8, fz);
        const flagPivot = new THREE.Group();
        flagPivot.position.set(0, 16.2, fz);
        const flag = new THREE.Mesh(flagGeo, flagMats[(f + (side > 0 ? 0 : 2)) % flagMats.length]);
        flag.position.set(1.6, 0, 0);
        flagPivot.add(flag);
        stand.add(pole, flagPivot);
        animatedProps.push({
          obj: flagPivot,
          kind: 'flag',
          baseX: 0,
          baseY: 16.2,
          baseZ: fz,
          phase: f * 0.9 + side,
        });
      }

      group.add(stand);
    }
  } else {
    disposables.push(standMat, roofMat);
  }

  // 3. Themed Overhead Arches around the circuit (landmarks & depth perception!)
  const archPositions = [0.22, 0.5, 0.76];
  const archColors =
    theme === 'rainbow'
      ? [0x00f5ff, 0xf472b6, 0xfde047]
      : theme === 'neon'
        ? [0x00f5ff, 0xec4899, 0xa855f7]
        : theme === 'magma'
          ? [0xff5500, 0xf97316, 0xfbbf24]
          : [0xfacc15, 0xef4444, 0x22c55e];

  archPositions.forEach((sVal, idx) => {
    const sm = spline.sampleAtS(sVal);
    const basis = new THREE.Matrix4().makeBasis(sm.left, sm.up, sm.forward);
    const arch = new THREE.Group();
    arch.position.copy(sm.pos);
    arch.quaternion.setFromRotationMatrix(basis);

    const torusMat = new THREE.MeshStandardMaterial({
      color: archColors[idx % archColors.length],
      emissive: archColors[idx % archColors.length],
      emissiveIntensity: theme === 'sunburst' || theme === 'farm' ? 0.18 : 0.78,
      roughness: 0.3,
      metalness: 0.5,
    });
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(sm.halfWidth + 2.3, 0.88, 10, 36, Math.PI),
      torusMat
    );
    ring.position.y = 0.5;
    arch.add(ring);
    group.add(arch);
    disposables.push(torusMat);
  });
}
