import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { logger } from '../debug/Logger';

const DisplayOpticsShader = {
  uniforms: {
    tDiffuse: { value: null },
    uChromatic: { value: 0.0 },
    uVignette: { value: 0.12 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uChromatic;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      vec2 dir = uv - 0.5;
      float dist = length(dir);
      vec2 off = dir * dist * uChromatic;
      float r = texture2D(tDiffuse, uv + off).r;
      vec4 base = texture2D(tDiffuse, uv);
      float b = texture2D(tDiffuse, uv - off).b;
      vec3 col = vec3(r, base.g, b);
      col *= 1.0 - smoothstep(0.42, 0.96, dist) * uVignette;
      gl_FragColor = vec4(col, base.a);
    }
  `,
};

export interface PostFXOptions {
  bloomStrength?: number;
  bloomRadius?: number;
  bloomThreshold?: number;
  enabled?: boolean;
}

/**
 * Selective HDR Bloom post-processing pipeline wrapping EffectComposer,
 * RenderPass, UnrealBloomPass, and OutputPass.
 *
 * Defaults are tuned so ONLY bright emissive elements (headlights, tail-lights,
 * neon trim, boost flames, drift sparks, star rainbow glow, magma seams) bloom
 * without ever washing out bright daytime tracks.
 *
 * Setup and per-frame rendering are wrapped in try/catch and fall back cleanly
 * to direct `renderer.render(scene, camera)` if WebGL render targets or shaders fail.
 */
export class PostFXPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;

  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private opticsPass: ShaderPass | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;

  private enabled: boolean;
  private bloomStrength: number;
  private bloomRadius: number;
  private bloomThreshold: number;
  private failed = false;
  private disposed = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    opts?: PostFXOptions
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    this.bloomStrength = opts?.bloomStrength ?? 0.32;
    this.bloomRadius = opts?.bloomRadius ?? 0.5;
    this.bloomThreshold = opts?.bloomThreshold ?? 0.88;
    this.enabled = opts?.enabled ?? true;

    this.initComposer();
  }

  private initComposer(): void {
    try {
      const size = new THREE.Vector2();
      this.renderer.getSize(size);
      const w = Math.max(1, Math.floor(size.x || window.innerWidth || 1));
      const h = Math.max(1, Math.floor(size.y || window.innerHeight || 1));
      const pixelRatio = this.renderer.getPixelRatio() || 1;

      const rtW = Math.max(1, Math.floor(w * pixelRatio));
      const rtH = Math.max(1, Math.floor(h * pixelRatio));

      // Prefer HalfFloatType render target on WebGL2 so HDR emissive peaks (>1.0)
      // survive into UnrealBloomPass before OutputPass applies ACES tone mapping.
      if (this.renderer.capabilities.isWebGL2) {
        this.renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
          type: THREE.HalfFloatType,
          format: THREE.RGBAFormat,
        });
        this.composer = new EffectComposer(this.renderer, this.renderTarget);
      } else {
        this.composer = new EffectComposer(this.renderer);
      }

      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(w, h);

      this.renderPass = new RenderPass(this.scene, this.camera);
      this.composer.addPass(this.renderPass);

      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        this.bloomStrength,
        this.bloomRadius,
        this.bloomThreshold
      );
      this.bloomPass.enabled = this.bloomStrength > 0.001;
      this.composer.addPass(this.bloomPass);

      this.outputPass = new OutputPass();
      this.composer.addPass(this.outputPass);

      this.opticsPass = new ShaderPass(DisplayOpticsShader);
      this.composer.addPass(this.opticsPass);
    } catch (err) {
      this.failed = true;
      this.cleanupPasses();
      logger.warn('WEBGL', 'PostFXPipeline initialization failed; falling back to direct render', err);
    }
  }

  private cleanupPasses(): void {
    try {
      if (this.bloomPass) {
        this.bloomPass.dispose();
        this.bloomPass = null;
      }
      if (this.renderPass) {
        this.renderPass.dispose();
        this.renderPass = null;
      }
      if (this.outputPass) {
        this.outputPass.dispose();
        this.outputPass = null;
      }
      if (this.opticsPass) {
        this.opticsPass.dispose();
        this.opticsPass = null;
      }
      if (this.composer) {
        this.composer.dispose();
        this.composer = null;
      }
      if (this.renderTarget) {
        this.renderTarget.dispose();
        this.renderTarget = null;
      }
    } catch {
      // Ignore secondary disposal errors during fallback teardown
    }
  }

  public setSize(w: number, h: number): void {
    if (this.disposed || this.failed || !this.composer) return;
    try {
      const safeW = Math.max(1, Math.floor(w));
      const safeH = Math.max(1, Math.floor(h));
      const pixelRatio = this.renderer.getPixelRatio() || 1;
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(safeW, safeH);
      if (this.bloomPass) {
        this.bloomPass.resolution.set(safeW, safeH);
      }
    } catch (err) {
      this.failed = true;
      logger.warn('WEBGL', 'PostFXPipeline resize failed; falling back to direct render', err);
    }
  }

  public setBloom(strength: number, radius: number, threshold: number): void {
    this.bloomStrength = strength;
    this.bloomRadius = radius;
    this.bloomThreshold = threshold;
    if (!this.bloomPass) return;
    this.bloomPass.strength = strength;
    this.bloomPass.radius = radius;
    this.bloomPass.threshold = threshold;
    this.bloomPass.enabled = strength > 0.001;
  }

  public setOptics(chromatic: number, vignette: number): void {
    if (!this.opticsPass) return;
    this.opticsPass.uniforms.uChromatic.value = Math.max(0, Math.min(0.012, chromatic));
    this.opticsPass.uniforms.uVignette.value = Math.max(0, Math.min(0.45, vignette));
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public render(): void {
    if (this.disposed) return;
    if (!this.enabled || this.failed || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    try {
      this.composer.render();
    } catch (err) {
      this.failed = true;
      logger.warn('WEBGL', 'PostFXPipeline render failed; falling back to direct render', err);
      this.cleanupPasses();
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cleanupPasses();
  }
}
