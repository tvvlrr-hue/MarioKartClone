import * as THREE from 'three';
import { Loadout } from '../data/roster';
import { logger } from '../debug/Logger';
import { BuiltKart, buildKartMesh } from './KartBuilder';
import { createSafeWebGLRenderer } from './WebGLUtils';
import { applyProceduralEnvironment } from './MaterialLibrary';
import { PostFXPipeline } from './PostFX';

function makePodiumDecalTexture(): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Glossy deep slate-indigo radial base
  const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
  bg.addColorStop(0, '#1e2942');
  bg.addColorStop(0.55, '#0f172a');
  bg.addColorStop(0.88, '#080e1d');
  bg.addColorStop(1, '#050814');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle brushed radial sheen streaks
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 180; i++) {
    const ang = (i / 180) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(148, 163, 184, 0.035)' : 'rgba(56, 189, 248, 0.025)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 90, Math.sin(ang) * 90);
    ctx.lineTo(Math.cos(ang) * (size * 0.49), Math.sin(ang) * (size * 0.49));
    ctx.stroke();
  }

  // Concentric technical showroom rings
  const ringSpecs: Array<[number, string, number, number[]]> = [
    [size * 0.46, 'rgba(0, 245, 255, 0.36)', 3, []],
    [size * 0.43, 'rgba(255, 255, 255, 0.14)', 1.5, [12, 8]],
    [size * 0.365, 'rgba(250, 204, 21, 0.32)', 2.5, []],
    [size * 0.31, 'rgba(148, 163, 184, 0.14)', 1.5, [6, 10]],
    [size * 0.22, 'rgba(0, 245, 255, 0.2)', 2, []],
    [size * 0.12, 'rgba(255, 255, 255, 0.1)', 1.2, []],
  ];
  for (const [r, color, lw, dash] of ringSpecs) {
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Degree tick marks around outer bezel ring
  for (let d = 0; d < 72; d++) {
    const ang = (d / 72) * Math.PI * 2;
    const major = d % 6 === 0;
    const r0 = major ? size * 0.405 : size * 0.418;
    const r1 = size * 0.435;
    ctx.strokeStyle = major ? 'rgba(0, 245, 255, 0.55)' : 'rgba(226, 232, 240, 0.22)';
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
    ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
    ctx.stroke();
  }

  // Subtle cross-axis hairline alignment marks
  for (let q = 0; q < 4; q++) {
    const ang = (q * Math.PI) / 2;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * (size * 0.14), Math.sin(ang) * (size * 0.14));
    ctx.lineTo(Math.cos(ang) * (size * 0.34), Math.sin(ang) * (size * 0.34));
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function makeStudioBackdropTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#091026');
  grad.addColorStop(0.32, '#142047');
  grad.addColorStop(0.5, '#192a56');
  grad.addColorStop(0.62, '#0b1126');
  grad.addColorStop(1, '#040712');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle cyan and magenta ambient studio glow plumes along horizon
  const cyanGlow = ctx.createRadialGradient(130, 255, 8, 130, 255, 190);
  cyanGlow.addColorStop(0, 'rgba(0, 245, 255, 0.22)');
  cyanGlow.addColorStop(1, 'rgba(0, 245, 255, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, 512, 512);

  const pinkGlow = ctx.createRadialGradient(390, 248, 8, 390, 248, 195);
  pinkGlow.addColorStop(0, 'rgba(255, 79, 216, 0.18)');
  pinkGlow.addColorStop(1, 'rgba(255, 79, 216, 0)');
  ctx.fillStyle = pinkGlow;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBokehTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 2, half, half, half);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.28, 'rgba(255, 255, 255, 0.55)');
  g.addColorStop(0.65, 'rgba(255, 255, 255, 0.16)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class ShowroomScene {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private postFX: PostFXPipeline | null = null;
  private podium: THREE.Group | null = null;
  private kartHolder: THREE.Group | null = null;
  private currentKart: BuiltKart | null = null;
  private bokehPoints: THREE.Points | null = null;
  private bokehBasePos: Float32Array | null = null;
  private bokehPhases: Float32Array | null = null;
  private ownedTextures: THREE.Texture[] = [];
  private fallbackEl: HTMLDivElement | null = null;
  private rafId: number | null = null;
  private running = false;
  private lastTime = 0;
  private loopCrashed = false;

  private orbitYaw = 0.6;
  private autoRotate = true;
  private isDragging = false;
  private lastDragX = 0;
  private gliderPreview = false;
  private gliderAmt = 0;
  private container: HTMLElement;

  public readonly webglReady: boolean;
  public readonly webglError: string | null;
  public readonly gpuInfo: string;

  constructor(container: HTMLElement) {
    this.container = container;
    const res = createSafeWebGLRenderer({ antialias: true, alpha: true, label: 'Showroom' });

    if (!res.renderer) {
      this.webglReady = false;
      this.webglError = res.error ?? 'WebGL unavailable';
      this.gpuInfo = `Unavailable (${this.webglError})`;
      const fb = document.createElement('div');
      fb.className = 'webgl-fallback-banner';
      fb.innerHTML = `<strong>3D preview unavailable (WebGL disabled/blocked).</strong><br/>Menus, Garage stats, Leaderboards & Settings still work. Press <code>F9</code> or click <strong>Logs</strong> for details.`;
      this.container.appendChild(fb);
      this.fallbackEl = fb;
      return;
    }

    this.webglReady = true;
    this.webglError = null;
    this.gpuInfo = res.info ?? 'WebGL ready';
    this.renderer = res.renderer;

    const w = container.clientWidth || window.innerWidth;
    const h = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.26;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x060b1c, 0.028);
    applyProceduralEnvironment(this.renderer, this.scene, 'studio');

    // Rich dark studio dome backdrop (matches UI palette & plays cleanly with PostFX bloom)
    const backdropTex = makeStudioBackdropTexture();
    this.ownedTextures.push(backdropTex);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(42, 32, 20),
      new THREE.MeshBasicMaterial({ map: backdropTex, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    this.scene.add(skyDome);

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    // Default unobstructed left-side menu framing
    this.camera.position.set(1.55, 2.25, 7.1);
    this.camera.lookAt(1.25, 0.82, 0);

    // Rich studio lighting
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x111827, 1.15);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 2.65);
    key.position.set(5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xdbeafe, 1.2);
    fill.position.set(-4, 4, 7);
    this.scene.add(fill);

    const rimA = new THREE.PointLight(0x00f5ff, 4.2, 28);
    rimA.position.set(-5.2, 3.2, -3.2);
    this.scene.add(rimA);

    const rimB = new THREE.PointLight(0xff4fd8, 3.4, 26);
    rimB.position.set(5.2, 3.0, -4.0);
    this.scene.add(rimB);

    const overheadGlow = new THREE.PointLight(0xf8fafc, 2.2, 18);
    overheadGlow.position.set(0, 5.4, 0.5);
    this.scene.add(overheadGlow);

    // Endless glossy dark reflective studio floor surrounding the podium
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(36, 48),
      new THREE.MeshPhysicalMaterial({
        color: '#060a17',
        roughness: 0.24,
        metalness: 0.68,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.56;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle overhead architectural studio LED light strips
    const rigGroup = new THREE.Group();
    const housingMat = new THREE.MeshStandardMaterial({ color: '#0b1120', roughness: 0.45, metalness: 0.8 });
    const stripWhiteMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e0f2fe',
      emissiveIntensity: 1.85,
      roughness: 0.15,
    });
    const stripCyanMat = new THREE.MeshStandardMaterial({
      color: '#00f5ff',
      emissive: '#00f5ff',
      emissiveIntensity: 1.75,
      roughness: 0.15,
    });
    const stripSpecs: Array<[number, number, number, number, number, THREE.Material]> = [
      [0, 5.65, -0.6, 5.6, 0, stripWhiteMat],
      [-2.8, 5.35, 0.2, 4.4, 0.32, stripCyanMat],
      [2.8, 5.35, 0.2, 4.4, -0.32, stripWhiteMat],
      [0, 5.2, -3.2, 6.2, 0, stripCyanMat],
    ];
    for (const [sx, sy, sz, len, rz, sMat] of stripSpecs) {
      const bar = new THREE.Group();
      bar.position.set(sx, sy, sz);
      bar.rotation.z = rz;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(len + 0.14, 0.1, 0.28), housingMat);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(len, 0.045, 0.16), sMat);
      lens.position.y = -0.055;
      bar.add(frame, lens);
      rigGroup.add(bar);
    }
    this.scene.add(rigGroup);

    // Rotating glossy dark reflective showroom podium stage
    this.podium = new THREE.Group();

    const decalTex = makePodiumDecalTexture();
    this.ownedTextures.push(decalTex);

    // Upper reflective turntable disc with radial/concentric ring decal + clearcoat
    const topDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.26, 3.36, 0.3, 64),
      new THREE.MeshPhysicalMaterial({
        map: decalTex,
        color: '#dbeafe',
        roughness: 0.16,
        metalness: 0.72,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      })
    );
    topDisc.position.y = -0.15;
    topDisc.receiveShadow = true;
    this.podium.add(topDisc);

    // Lower stepped plinth base
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.7, 4.05, 0.28, 64),
      new THREE.MeshPhysicalMaterial({
        color: '#0b1224',
        roughness: 0.28,
        metalness: 0.78,
        clearcoat: 0.75,
        clearcoatRoughness: 0.12,
      })
    );
    plinth.position.y = -0.43;
    plinth.receiveShadow = true;
    this.podium.add(plinth);

    // Dual glowing cyan & gold neon edge rings (emissive HDR triggers selective bloom!)
    const cyanRingMat = new THREE.MeshStandardMaterial({
      color: '#00f5ff',
      emissive: '#00f5ff',
      emissiveIntensity: 1.75,
      roughness: 0.12,
      metalness: 0.2,
    });
    const goldRingMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#facc15',
      emissiveIntensity: 1.55,
      roughness: 0.16,
      metalness: 0.45,
    });

    const outerCyanRing = new THREE.Mesh(new THREE.TorusGeometry(3.28, 0.048, 12, 80), cyanRingMat);
    outerCyanRing.rotation.x = Math.PI / 2;
    outerCyanRing.position.y = 0.015;
    this.podium.add(outerCyanRing);

    const innerGoldRing = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.032, 10, 64), goldRingMat);
    innerGoldRing.rotation.x = Math.PI / 2;
    innerGoldRing.position.y = 0.018;
    this.podium.add(innerGoldRing);

    // Subtle recessed cyan underglow ring beneath podium lip
    const underRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.72, 0.04, 10, 72),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#00e5ff',
        emissiveIntensity: 1.35,
        roughness: 0.2,
      })
    );
    underRing.rotation.x = Math.PI / 2;
    underRing.position.y = -0.3;
    this.podium.add(underRing);

    this.kartHolder = new THREE.Group();
    this.podium.add(this.kartHolder);
    this.scene.add(this.podium);

    // Subtle floating studio bokeh particles
    const bokehCount = 46;
    const positions = new Float32Array(bokehCount * 3);
    const colors = new Float32Array(bokehCount * 3);
    this.bokehBasePos = new Float32Array(bokehCount * 3);
    this.bokehPhases = new Float32Array(bokehCount);

    const palette = [
      new THREE.Color(0x00f5ff),
      new THREE.Color(0xfacc15),
      new THREE.Color(0xff4fd8),
      new THREE.Color(0xe0f2fe),
    ];

    for (let i = 0; i < bokehCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 2.6 + Math.random() * 6.5;
      const px = Math.cos(ang) * rad;
      const py = 0.2 + Math.random() * 4.8;
      const pz = Math.sin(ang) * rad - 0.8;
      positions[i * 3] = px;
      positions[i * 3 + 1] = py;
      positions[i * 3 + 2] = pz;
      this.bokehBasePos[i * 3] = px;
      this.bokehBasePos[i * 3 + 1] = py;
      this.bokehBasePos[i * 3 + 2] = pz;
      this.bokehPhases[i] = Math.random() * Math.PI * 2;

      const col = palette[i % palette.length];
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    bokehGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const bokehTex = makeBokehTexture();
    this.ownedTextures.push(bokehTex);
    const bokehMat = new THREE.PointsMaterial({
      map: bokehTex,
      size: 0.24,
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.bokehPoints = new THREE.Points(bokehGeo, bokehMat);
    this.scene.add(this.bokehPoints);

    // Selective HDR Bloom PostFX pipeline
    this.postFX = new PostFXPipeline(this.renderer, this.scene, this.camera, {
      bloomStrength: 0.34,
      bloomThreshold: 0.86,
      bloomRadius: 0.52,
      enabled: true,
    });

    // Drag to orbit
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  private onPointerDown = (e: PointerEvent) => {
    this.isDragging = true;
    this.autoRotate = false;
    this.lastDragX = e.clientX;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastDragX;
    this.lastDragX = e.clientX;
    this.orbitYaw += dx * 0.012;
  };

  private onPointerUp = () => {
    this.isDragging = false;
    this.autoRotate = true;
  };

  public onResize = () => {
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postFX?.setSize(w, h);
  };

  public setLoadout(loadout: Loadout): void {
    if (!this.kartHolder) return;
    try {
      if (this.currentKart) {
        this.kartHolder.remove(this.currentKart.root);
      }
      this.currentKart = buildKartMesh(loadout);
      this.kartHolder.add(this.currentKart.root);
      this.currentKart.setGliderOpen(this.gliderAmt);
    } catch (err) {
      logger.error('WEBGL', 'Failed to build kart preview mesh', err);
    }
  }

  public setGliderPreview(open: boolean): void {
    this.gliderPreview = open;
  }

  public setOffsetMode(mode: 'menu' | 'garage'): void {
    if (!this.camera) return;
    if (mode === 'menu') {
      // Shift camera target right (+X) so the entire sculpted car + driver sit unobstructed on the open left side!
      this.camera.position.set(1.55, 2.25, 7.1);
      this.camera.lookAt(1.25, 0.82, 0);
    } else {
      this.camera.position.set(0, this.gliderPreview ? 3.2 : 2.3, this.gliderPreview ? 7.8 : 6.1);
      this.camera.lookAt(0, this.gliderPreview ? 1.4 : 0.9, 0);
    }
  }

  public start(): void {
    if (!this.webglReady || this.running || this.loopCrashed) return;
    this.running = true;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private loop = (now: number) => {
    if (!this.running || !this.renderer || !this.scene || !this.camera || !this.podium) return;
    try {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      const t = now * 0.001;

      if (this.autoRotate) {
        this.orbitYaw += dt * 0.42;
      }
      this.podium.rotation.y = this.orbitYaw;

      const targetGlider = this.gliderPreview ? 1 : 0;
      this.gliderAmt += (targetGlider - this.gliderAmt) * Math.min(1, dt * 8);
      if (this.currentKart) {
        this.currentKart.setGliderOpen(this.gliderAmt);
        this.currentKart.setWheelAnim(Math.sin(t * 1.4) * 0.22, dt * 3.0);
        this.currentKart.bodyPivot.position.y = Math.sin(t * 3.0) * 0.04 + this.gliderAmt * 0.55;
      }

      // Gently float and drift bokeh particles
      if (this.bokehPoints && this.bokehBasePos && this.bokehPhases) {
        const attr = this.bokehPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const count = this.bokehPhases.length;
        for (let i = 0; i < count; i++) {
          const ph = this.bokehPhases[i];
          arr[i * 3] = this.bokehBasePos[i * 3] + Math.sin(t * 0.45 + ph) * 0.28;
          arr[i * 3 + 1] = this.bokehBasePos[i * 3 + 1] + Math.sin(t * 0.6 + ph * 1.3) * 0.34;
          arr[i * 3 + 2] = this.bokehBasePos[i * 3 + 2] + Math.cos(t * 0.38 + ph) * 0.28;
        }
        attr.needsUpdate = true;
        this.bokehPoints.rotation.y = t * 0.03;
      }

      if (this.postFX) {
        this.postFX.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      this.rafId = requestAnimationFrame(this.loop);
    } catch (err) {
      this.loopCrashed = true;
      this.running = false;
      logger.error('WEBGL', 'Showroom render loop stopped due to error', err);
    }
  };

  public dispose(): void {
    this.stop();
    if (this.postFX) {
      this.postFX.dispose();
      this.postFX = null;
    }
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures = [];
    if (this.fallbackEl && this.fallbackEl.parentNode === this.container) {
      this.container.removeChild(this.fallbackEl);
      this.fallbackEl = null;
    }
    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.onPointerDown);
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerup', this.onPointerUp);
      window.removeEventListener('resize', this.onResize);
      this.renderer.dispose();
      if (dom.parentNode === this.container) {
        this.container.removeChild(dom);
      }
      this.renderer = null;
    }
  }
}
