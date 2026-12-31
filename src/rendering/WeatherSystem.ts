import * as THREE from 'three';

export type WeatherMode =
  | 'auto'
  | 'clear'
  | 'rain'
  | 'snow'
  | 'storm'
  | 'embers'
  | 'petals'
  | 'underwater'
  | 'stardust';

export const WEATHER_CYCLE_ORDER: readonly WeatherMode[] = [
  'clear',
  'rain',
  'storm',
  'snow',
  'embers',
  'petals',
  'underwater',
  'stardust',
];

const THEME_DEFAULT_WEATHER: Record<string, Exclude<WeatherMode, 'auto'>> = {
  sunburst: 'petals',
  farm: 'petals',
  underwater: 'underwater',
  snow: 'snow',
  haunted: 'storm',
  neon: 'rain',
  magma: 'embers',
  rainbow: 'stardust',
};

interface WeatherStyle {
  color: number;
  size: number;
  opacity: number;
  velY: number;
  velX: number;
  velZ: number;
  swirl: number;
  additive: boolean;
  streak: boolean;
  wetness: number;
}

const WEATHER_STYLES: Record<Exclude<WeatherMode, 'auto' | 'clear'>, WeatherStyle> = {
  rain: {
    color: 0xbae6fd,
    size: 0.72,
    opacity: 0.52,
    velY: -34,
    velX: -3.5,
    velZ: -1.5,
    swirl: 0.2,
    additive: true,
    streak: true,
    wetness: 0.65,
  },
  storm: {
    color: 0xcbd5e1,
    size: 0.85,
    opacity: 0.62,
    velY: -42,
    velX: -8.5,
    velZ: -3.0,
    swirl: 0.6,
    additive: true,
    streak: true,
    wetness: 0.65,
  },
  snow: {
    color: 0xf8fafc,
    size: 0.62,
    opacity: 0.88,
    velY: -4.6,
    velX: 1.4,
    velZ: 0.6,
    swirl: 1.8,
    additive: false,
    streak: false,
    wetness: 0.0,
  },
  embers: {
    color: 0xff7b29,
    size: 0.58,
    opacity: 0.92,
    velY: 6.2,
    velX: 1.6,
    velZ: -0.9,
    swirl: 2.2,
    additive: true,
    streak: false,
    wetness: 0.0,
  },
  petals: {
    color: 0xfef3c7,
    size: 0.44,
    opacity: 0.72,
    velY: -2.1,
    velX: 2.6,
    velZ: 0.8,
    swirl: 2.0,
    additive: false,
    streak: false,
    wetness: 0.0,
  },
  underwater: {
    color: 0x7dd3fc,
    size: 0.48,
    opacity: 0.55,
    velY: 3.4,
    velX: 0.3,
    velZ: 0.2,
    swirl: 1.5,
    additive: true,
    streak: false,
    wetness: 0.0,
  },
  stardust: {
    color: 0xe0f2fe,
    size: 0.64,
    opacity: 0.9,
    velY: -0.8,
    velX: 1.2,
    velZ: -1.1,
    swirl: 2.4,
    additive: true,
    streak: false,
    wetness: 0.0,
  },
};

function makeDotTexture(streak: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = streak ? 16 : 64;
  c.height = streak ? 64 : 64;
  const ctx = c.getContext('2d')!;
  if (streak) {
    const g = ctx.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.65)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.95)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(5, 0, 6, c.height);
  } else {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.75)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function wrapAround(val: number, center: number, halfSpan: number): number {
  const span = halfSpan * 2;
  let d = val - center;
  while (d > halfSpan) d -= span;
  while (d < -halfSpan) d += span;
  return center + d;
}

export class WeatherSystem {
  public readonly group = new THREE.Group();
  public mode: WeatherMode;

  private readonly trackTheme: string;
  private readonly count: number;
  private readonly positions: Float32Array;
  private readonly seeds: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.PointsMaterial;
  private readonly points: THREE.Points;
  private readonly dotTex: THREE.CanvasTexture;
  private readonly streakTex: THREE.CanvasTexture;

  private readonly halfX = 45;
  private readonly halfY = 19;
  private readonly halfZ = 45;
  private clock = 0;
  private nextLightningAt = 8.5;
  private lightningPulse = 0;
  private rngState = 133791;

  constructor(trackTheme: string, quality: 'low' | 'medium' | 'high', initialMode: WeatherMode = 'auto') {
    this.trackTheme = trackTheme;
    this.count = quality === 'high' ? 480 : quality === 'medium' ? 240 : 0;

    this.positions = new Float32Array(Math.max(1, this.count) * 3);
    this.seeds = new Float32Array(Math.max(1, this.count));
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      this.positions[i3] = (this.rand() - 0.5) * this.halfX * 2;
      this.positions[i3 + 1] = (this.rand() - 0.5) * this.halfY * 2;
      this.positions[i3 + 2] = (this.rand() - 0.5) * this.halfZ * 2;
      this.seeds[i] = this.rand() * Math.PI * 2;
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);

    this.dotTex = makeDotTexture(false);
    this.streakTex = makeDotTexture(true);

    this.material = new THREE.PointsMaterial({
      size: 0.6,
      map: this.dotTex,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      sizeAttenuation: true,
      blending: THREE.NormalBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.group.add(this.points);

    this.mode = 'clear';
    this.setMode(initialMode);
  }

  private rand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  public resolveMode(mode: WeatherMode): Exclude<WeatherMode, 'auto'> {
    if (mode === 'auto') {
      return THEME_DEFAULT_WEATHER[this.trackTheme] ?? 'clear';
    }
    return mode;
  }

  public setMode(mode: WeatherMode): void {
    const resolved = this.resolveMode(mode);
    this.mode = resolved;
    this.lightningPulse = 0;
    this.nextLightningAt = this.clock + 7 + this.rand() * 6;

    if (this.count === 0 || resolved === 'clear') {
      this.points.visible = false;
      return;
    }

    const st = WEATHER_STYLES[resolved];
    this.points.visible = true;
    this.material.color.setHex(st.color);
    this.material.size = st.size;
    this.material.opacity = st.opacity;
    this.material.map = st.streak ? this.streakTex : this.dotTex;
    this.material.blending = st.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.material.needsUpdate = true;
  }

  public getWetness(): number {
    if (this.mode === 'clear' || this.mode === 'auto') return 0.0;
    return WEATHER_STYLES[this.mode].wetness;
  }

  public getLightningPulse(): number {
    return this.lightningPulse;
  }

  public update(dt: number, anchorPos: THREE.Vector3): void {
    this.clock += dt;

    // Deterministic seeded lightning pulses in storm mode
    if (this.mode === 'storm') {
      if (this.clock >= this.nextLightningAt) {
        this.lightningPulse = 1.0;
        this.nextLightningAt = this.clock + 7 + this.rand() * 6;
      } else {
        this.lightningPulse = Math.max(0, this.lightningPulse - dt * 3.8);
      }
    } else {
      this.lightningPulse = 0;
    }

    if (!this.points.visible || this.count === 0 || this.mode === 'clear' || this.mode === 'auto') return;

    const st = WEATHER_STYLES[this.mode];
    const centerY = anchorPos.y + 8;

    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      const seed = this.seeds[i];
      const swayX = Math.sin(this.clock * 1.4 + seed) * st.swirl;
      const swayZ = Math.cos(this.clock * 1.1 + seed * 1.3) * st.swirl;

      let x = this.positions[i3] + (st.velX + swayX) * dt;
      let y = this.positions[i3 + 1] + st.velY * dt;
      let z = this.positions[i3 + 2] + (st.velZ + swayZ) * dt;

      x = wrapAround(x, anchorPos.x, this.halfX);
      y = wrapAround(y, centerY, this.halfY);
      z = wrapAround(z, anchorPos.z, this.halfZ);

      this.positions[i3] = x;
      this.positions[i3 + 1] = y;
      this.positions[i3 + 2] = z;
    }

    this.posAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.dotTex.dispose();
    this.streakTex.dispose();
  }
}
