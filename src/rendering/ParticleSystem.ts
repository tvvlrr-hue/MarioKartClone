import * as THREE from 'three';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  size: number;
  color: THREE.Color;
  gravity: number;
}

function makeRadialGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.42, 'rgba(255,255,255,0.42)');
  grad.addColorStop(0.72, 'rgba(255,255,255,0.10)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class ParticleSystem {
  public readonly mesh: THREE.Points;
  private particles: Particle[] = [];
  private maxParticles = 320;
  private cursor = 0;
  private enabled = true;

  private positions: Float32Array;
  private colors: Float32Array;
  private sizes: Float32Array;
  private alphas: Float32Array;

  private posAttr: THREE.BufferAttribute;
  private colAttr: THREE.BufferAttribute;
  private sizeAttr: THREE.BufferAttribute;
  private alphaAttr: THREE.BufferAttribute;

  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;
  private spriteTex: THREE.CanvasTexture;
  private lastViewportH = 0;
  private lastDpr = 0;

  constructor(maxParticles = 320) {
    this.maxParticles = maxParticles;
    this.positions = new Float32Array(this.maxParticles * 3);
    this.colors = new Float32Array(this.maxParticles * 3);
    this.sizes = new Float32Array(this.maxParticles);
    this.alphas = new Float32Array(this.maxParticles);

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.5,
        size: 1,
        color: new THREE.Color(0xffffff),
        gravity: 0,
      });
      this.colors[i * 3] = 1;
      this.colors[i * 3 + 1] = 1;
      this.colors[i * 3 + 2] = 1;
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.colAttr = new THREE.BufferAttribute(this.colors, 3);
    this.sizeAttr = new THREE.BufferAttribute(this.sizes, 1);
    this.alphaAttr = new THREE.BufferAttribute(this.alphas, 1);

    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.alphaAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aColor', this.colAttr);
    this.geometry.setAttribute('aSize', this.sizeAttr);
    this.geometry.setAttribute('aAlpha', this.alphaAttr);

    this.spriteTex = makeRadialGlowTexture();
    const initialScale = this.computeViewportScale();

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.spriteTex },
        uScale: { value: initialScale },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        uniform float uScale;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(1.2, -mvPos.z);
          gl_PointSize = clamp(aSize * uScale / dist, 0.0, 128.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.004) discard;
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float a = tex.a * vAlpha;
          if (a <= 0.004) discard;
          // Hot white-tinted luminous core encourages crisp selective HDR Bloom
          float core = smoothstep(0.45, 0.98, tex.a);
          vec3 glowColor = mix(vColor, vec3(1.0), core * 0.45) * (1.0 + core * 0.35);
          gl_FragColor = vec4(glowColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.mesh = new THREE.Points(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }

  private computeViewportScale(): number {
    const h = typeof window !== 'undefined' ? window.innerHeight || 720 : 720;
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    this.lastViewportH = h;
    this.lastDpr = dpr;
    return h * dpr * 0.92;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.mesh.visible = enabled;
  }

  public spawn(opts: {
    pos: THREE.Vector3;
    vel?: THREE.Vector3;
    color: number | string;
    size?: number;
    maxAge?: number;
    gravity?: number;
  }): void {
    if (!this.enabled) return;
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxParticles;
    p.active = true;
    p.pos.copy(opts.pos);
    if (opts.vel) p.vel.copy(opts.vel);
    else p.vel.set((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4);
    p.age = 0;
    p.maxAge = opts.maxAge ?? 0.45;
    p.size = opts.size ?? 1.0;
    p.color.set(opts.color);
    p.gravity = opts.gravity ?? -8;
  }

  public burst(pos: THREE.Vector3, color: number | string, count = 12, speed = 10, size = 1.1): void {
    if (!this.enabled) return;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.7);
      this.spawn({
        pos,
        vel: new THREE.Vector3(
          Math.cos(ang) * spd,
          2 + Math.random() * speed * 0.8,
          Math.sin(ang) * spd
        ),
        color,
        size: size * (0.7 + Math.random() * 0.6),
        maxAge: 0.35 + Math.random() * 0.35,
        gravity: -14,
      });
    }
  }

  public update(dt: number): void {
    if (!this.enabled) return;

    if (typeof window !== 'undefined') {
      const h = window.innerHeight || 720;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (h !== this.lastViewportH || dpr !== this.lastDpr) {
        this.material.uniforms.uScale.value = this.computeViewportScale();
      }
    }

    let dirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.sizes[i] = 0;
        this.alphas[i] = 0;
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);

      const life = p.age / p.maxAge;
      const inv = 1 - life;
      // Soft fade-in over first 8% of lifetime, silky quadratic fade-out
      const fadeIn = Math.min(1, life / 0.08);
      const alpha = fadeIn * inv * inv * 0.96;
      // Subtle expansion on birth tapering softly out
      const sizeScale = 0.85 + Math.sin(life * Math.PI) * 0.35;

      const i3 = i * 3;
      this.positions[i3] = p.pos.x;
      this.positions[i3 + 1] = p.pos.y;
      this.positions[i3 + 2] = p.pos.z;

      this.colors[i3] = p.color.r;
      this.colors[i3 + 1] = p.color.g;
      this.colors[i3 + 2] = p.color.b;

      this.sizes[i] = p.size * 1.45 * sizeScale * (0.45 + 0.55 * inv);
      this.alphas[i] = alpha;
    }

    if (dirty) {
      this.posAttr.needsUpdate = true;
      this.colAttr.needsUpdate = true;
      this.sizeAttr.needsUpdate = true;
      this.alphaAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.spriteTex.dispose();
  }
}
