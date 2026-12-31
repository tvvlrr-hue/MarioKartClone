import * as THREE from 'three';

/**
 * Zero-allocation pooled ring-buffer tire skid-mark ribbon renderer.
 * Works identically under both PostFXPipeline and dual-viewport SPLIT mode.
 */
export class SkidMarkSystem {
  public readonly mesh: THREE.Mesh;
  private readonly maxQuads: number;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private cursor = 0;

  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpC = new THREE.Vector3();
  private readonly tmpD = new THREE.Vector3();

  constructor(maxQuads = 700) {
    this.maxQuads = maxQuads;
    const vertCount = maxQuads * 4;
    const idxCount = maxQuads * 6;

    this.positions = new Float32Array(vertCount * 3);
    this.colors = new Float32Array(vertCount * 3);
    const indices = new Uint32Array(idxCount);

    for (let i = 0; i < maxQuads; i++) {
      const v = i * 4;
      const t = i * 6;
      indices[t + 0] = v + 0;
      indices[t + 1] = v + 1;
      indices[t + 2] = v + 2;
      indices[t + 3] = v + 1;
      indices[t + 4] = v + 3;
      indices[t + 5] = v + 2;
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.colAttr = new THREE.BufferAttribute(this.colors, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('color', this.colAttr);
    this.geometry.setIndex(new THREE.BufferAttribute(indices, 1));

    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  public stampQuad(
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    right: THREE.Vector3,
    halfWidth: number,
    color: THREE.Color,
    lift = 0.045
  ): void {
    const slot = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxQuads;

    this.tmpA.copy(p0).addScaledVector(right, -halfWidth);
    this.tmpB.copy(p0).addScaledVector(right, halfWidth);
    this.tmpC.copy(p1).addScaledVector(right, -halfWidth);
    this.tmpD.copy(p1).addScaledVector(right, halfWidth);

    this.tmpA.y += lift;
    this.tmpB.y += lift;
    this.tmpC.y += lift;
    this.tmpD.y += lift;

    const base = slot * 12;
    this.positions[base + 0] = this.tmpA.x;
    this.positions[base + 1] = this.tmpA.y;
    this.positions[base + 2] = this.tmpA.z;
    this.positions[base + 3] = this.tmpB.x;
    this.positions[base + 4] = this.tmpB.y;
    this.positions[base + 5] = this.tmpB.z;
    this.positions[base + 6] = this.tmpC.x;
    this.positions[base + 7] = this.tmpC.y;
    this.positions[base + 8] = this.tmpC.z;
    this.positions[base + 9] = this.tmpD.x;
    this.positions[base + 10] = this.tmpD.y;
    this.positions[base + 11] = this.tmpD.z;

    const r = color.r;
    const g = color.g;
    const b = color.b;
    for (let k = 0; k < 4; k++) {
      const cIdx = base + k * 3;
      this.colors[cIdx] = r;
      this.colors[cIdx + 1] = g;
      this.colors[cIdx + 2] = b;
    }

    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }

  public setEnabled(enabled: boolean): void {
    this.mesh.visible = enabled;
  }

  public clear(): void {
    this.positions.fill(0);
    this.colors.fill(0);
    this.cursor = 0;
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
