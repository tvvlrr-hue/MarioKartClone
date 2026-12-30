import * as THREE from 'three';
import { Loadout } from '../data/roster';
import { BuiltKart, buildKartMesh } from './KartBuilder';

export class ShowroomScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private podium: THREE.Group;
  private kartHolder: THREE.Group;
  private currentKart: BuiltKart | null = null;
  private rafId: number | null = null;
  private running = false;
  private lastTime = 0;

  private orbitYaw = 0.6;
  private autoRotate = true;
  private isDragging = false;
  private lastDragX = 0;
  private gliderPreview = false;
  private gliderAmt = 0;
  private container: HTMLElement;

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      100
    );
    this.camera.position.set(0, 2.35, 6.2);
    this.camera.lookAt(0, 0.9, 0);

    // Rich studio lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e1b4b, 1.0);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    this.scene.add(key);

    const rimA = new THREE.PointLight(0x00f5ff, 3.0, 24);
    rimA.position.set(-5, 3, -3);
    this.scene.add(rimA);

    const rimB = new THREE.PointLight(0xff4fd8, 2.8, 24);
    rimB.position.set(5, 2.8, -4);
    this.scene.add(rimB);

    // Rotating illuminated podium
    this.podium = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.6, 0.45, 48),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.28, metalness: 0.65 })
    );
    base.position.y = -0.22;
    base.receiveShadow = true;
    this.podium.add(base);

    const neonRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.22, 0.06, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0x00f5ff })
    );
    neonRing.rotation.x = Math.PI / 2;
    neonRing.position.y = 0.02;
    this.podium.add(neonRing);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.035, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.025;
    this.podium.add(innerRing);

    this.kartHolder = new THREE.Group();
    this.podium.add(this.kartHolder);
    this.scene.add(this.podium);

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
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public setLoadout(loadout: Loadout): void {
    if (this.currentKart) {
      this.kartHolder.remove(this.currentKart.root);
    }
    this.currentKart = buildKartMesh(loadout);
    this.kartHolder.add(this.currentKart.root);
    this.currentKart.setGliderOpen(this.gliderAmt);
  }

  public setGliderPreview(open: boolean): void {
    this.gliderPreview = open;
  }

  public setOffsetMode(mode: 'menu' | 'garage'): void {
    if (mode === 'menu') {
      this.camera.position.set(-1.35, 2.25, 6.2);
      this.camera.lookAt(-0.9, 1.0, 0);
    } else {
      this.camera.position.set(0, this.gliderPreview ? 3.2 : 2.3, this.gliderPreview ? 7.8 : 6.1);
      this.camera.lookAt(0, this.gliderPreview ? 1.4 : 0.9, 0);
    }
  }

  public start(): void {
    if (this.running) return;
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
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.autoRotate) {
      this.orbitYaw += dt * 0.42;
    }
    this.podium.rotation.y = this.orbitYaw;

    const targetGlider = this.gliderPreview ? 1 : 0;
    this.gliderAmt += (targetGlider - this.gliderAmt) * Math.min(1, dt * 8);
    if (this.currentKart) {
      this.currentKart.setGliderOpen(this.gliderAmt);
      this.currentKart.setWheelAnim(Math.sin(now * 0.0014) * 0.22, dt * 3.0);
      this.currentKart.bodyPivot.position.y = Math.sin(now * 0.003) * 0.04 + (this.gliderAmt * 0.55);
    }

    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.loop);
  };

  public dispose(): void {
    this.stop();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
