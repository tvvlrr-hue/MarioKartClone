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

export class ParticleSystem {
  public readonly mesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private maxParticles = 320;
  private cursor = 0;
  private dummy = new THREE.Object3D();
  private enabled = true;

  constructor(maxParticles = 320) {
    this.maxParticles = maxParticles;
    const geo = new THREE.SphereGeometry(0.28, 6, 5);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.maxParticles);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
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
      this.mesh.setMatrixAt(i, zeroMat);
      this.mesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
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
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2 + Math.random() * speed * 0.8, Math.sin(ang) * spd),
        color,
        size: size * (0.7 + Math.random() * 0.6),
        maxAge: 0.35 + Math.random() * 0.35,
        gravity: -14,
      });
    }
  }

  public update(dt: number): void {
    if (!this.enabled) return;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = 1 - p.age / p.maxAge;
      const s = p.size * t;
      this.dummy.position.copy(p.pos);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, p.color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
