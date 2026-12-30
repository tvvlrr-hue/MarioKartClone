import * as THREE from 'three';
import { ITEMS, ItemId, rollItemForRank } from '../data/items';
import { RacerState, triggerBoost, triggerHit } from './KartPhysics';
import { TrackSpline } from './TrackSpline';
import { WorldCoin, WorldItemBox } from '../rendering/TrackBuilder';
import { ParticleSystem } from '../rendering/ParticleSystem';

export interface ActiveHazard {
  id: string;
  kind: 'green_shell' | 'red_shell' | 'blue_shell' | 'banana' | 'bomb';
  ownerId: string;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  mesh: THREE.Group;
  age: number;
  maxAge: number;
  bouncesLeft: number;
  s: number;
  sampleIdx: number;
  targetId?: string;
}

export interface ItemCallbacks {
  onCoin?: (r: RacerState) => void;
  onItemBox?: (r: RacerState) => void;
  onRouletteTick?: () => void;
  onRouletteLock?: (r: RacerState, item: ItemId) => void;
  onShellFire?: () => void;
  onBounce?: () => void;
  onHit?: (r: RacerState, kind: string) => void;
  onExplosion?: (pos: THREE.Vector3) => void;
  onLightning?: (caster: RacerState) => void;
  onInk?: (caster: RacerState) => void;
  onBoost?: (r: RacerState, kind: 'mushroom' | 'mini' | 'pad' | 'rocket') => void;
  onRemoteItemAction?: (action: ItemNetworkAction) => void;
}

export interface ItemNetworkAction {
  kind: 'use' | 'hit';
  itemId?: ItemId;
  casterId: string;
  targetId?: string;
  x?: number;
  y?: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
}

function makeHazardMesh(kind: ActiveHazard['kind']): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'green_shell' || kind === 'red_shell' || kind === 'blue_shell') {
    const color = kind === 'green_shell' ? '#22c55e' : kind === 'red_shell' ? '#ef4444' : '#0ea5e9';
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 14, 10),
      new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.35, emissive: kind === 'blue_shell' ? '#0284c7' : '#000000', emissiveIntensity: kind === 'blue_shell' ? 0.65 : 0 })
    );
    dome.scale.set(1, 0.72, 1);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.9, 0.16, 8, 18),
      new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.5 })
    );
    rim.rotation.x = Math.PI / 2;
    g.add(dome, rim);
    if (kind === 'blue_shell') {
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.65, 6), new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.2 }));
        spike.position.set(Math.cos(ang) * 0.7, 0.65, Math.sin(ang) * 0.7);
        spike.rotation.z = -Math.cos(ang) * 0.6;
        spike.rotation.x = Math.sin(ang) * 0.6;
        g.add(spike);
      }
      // Wings
      const wingMat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.6), wingMat);
        wing.position.set(side * 1.15, 0.5, 0);
        wing.rotation.z = side * 0.4;
        g.add(wing);
      }
    }
  } else if (kind === 'banana') {
    const body = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 1.35, 8),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 })
    );
    body.position.y = 0.65;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.14, 0.35, 6),
      new THREE.MeshStandardMaterial({ color: '#78350f' })
    );
    stem.position.y = 1.35;
    g.add(body, stem);
  } else {
    // Bob-omb
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.65 })
    );
    const fuse = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.45, 6),
      new THREE.MeshStandardMaterial({ color: '#f59e0b' })
    );
    fuse.position.y = 0.95;
    const spark = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ff5500' })
    );
    spark.position.y = 1.25;
    g.add(body, fuse, spark);
  }
  return g;
}

export class ItemSystem {
  public readonly group = new THREE.Group();
  public hazards: ActiveHazard[] = [];
  private spline: TrackSpline;
  private particles: ParticleSystem;
  private cb: ItemCallbacks;
  private lastTickAt = 0;

  constructor(spline: TrackSpline, particles: ParticleSystem, cb: ItemCallbacks) {
    this.spline = spline;
    this.particles = particles;
    this.cb = cb;
  }

  public clear(): void {
    for (const h of this.hazards) this.group.remove(h.mesh);
    this.hazards = [];
  }

  public checkPickups(
    racers: RacerState[],
    itemBoxes: WorldItemBox[],
    coins: WorldCoin[],
    dt: number,
    isTimeTrial: boolean
  ): void {
    for (const r of racers) {
      if (r.respawnTimer > 0) continue;

      // Coin pickup
      for (const cn of coins) {
        if (!cn.active) continue;
        if (r.pos.distanceToSquared(cn.pos) < 8.5) {
          cn.active = false;
          cn.respawnTimer = 6.5;
          cn.mesh.visible = false;
          if (r.coins < 10) r.coins += 1;
          this.particles.burst(cn.pos, 0xfbbf24, 6, 7, 0.65);
          if (r.isLocal) this.cb.onCoin?.(r);
        }
      }

      // Item boxes disabled in pure Time Trial (player starts with 3x Mushroom!)
      if (!isTimeTrial) {
        for (const ib of itemBoxes) {
          if (!ib.active) continue;
          if (r.pos.distanceToSquared(ib.pos) < 11.5) {
            ib.active = false;
            ib.respawnTimer = 3.5;
            ib.mesh.visible = false;
            this.particles.burst(ib.pos, 0x00f5ff, 10, 9, 0.85);
            if (!r.heldItem && r.rouletteTimer <= 0 && !r.isRemote) {
              r.rouletteTimer = r.isLocal ? 1.45 : 0.6;
              if (r.isLocal) this.cb.onItemBox?.(r);
            }
          }
        }
      }

      // Advance roulette
      if (r.rouletteTimer > 0) {
        r.rouletteTimer -= dt;
        if (r.isLocal && performance.now() - this.lastTickAt > 95) {
          this.lastTickAt = performance.now();
          this.cb.onRouletteTick?.();
        }
        if (r.rouletteTimer <= 0) {
          r.rouletteTimer = 0;
          const rolled = rollItemForRank(r.rank, racers.length);
          r.heldItem = rolled;
          r.itemCharges = ITEMS[rolled].charges;
          if (r.isLocal) this.cb.onRouletteLock?.(r, rolled);
        }
      }
    }
  }

  public useItem(r: RacerState, racers: RacerState[], lookBack: boolean, fromNetwork = false): void {
    // Allow early roulette lock on local tap
    if (!fromNetwork && r.rouletteTimer > 0 && r.rouletteTimer < 1.15) {
      r.rouletteTimer = 0;
      const rolled = rollItemForRank(r.rank, racers.length);
      r.heldItem = rolled;
      r.itemCharges = ITEMS[rolled].charges;
      if (r.isLocal) this.cb.onRouletteLock?.(r, rolled);
      return;
    }

    if (!r.heldItem || r.itemCharges <= 0) return;
    const item = r.heldItem;
    r.itemCharges -= 1;
    if (r.itemCharges <= 0) {
      r.heldItem = null;
    }

    const fwdX = Math.sin(r.yaw);
    const fwdZ = Math.cos(r.yaw);
    const dir = lookBack ? -1 : 1;

    if (r.isLocal && !fromNetwork) {
      this.cb.onRemoteItemAction?.({
        kind: 'use',
        itemId: item,
        casterId: r.id,
        x: r.pos.x,
        y: r.pos.y,
        z: r.pos.z,
        vx: fwdX * dir,
        vy: 0,
        vz: fwdZ * dir,
      });
    }

    switch (item) {
      case 'mushroom':
      case 'triple_mushroom':
        triggerBoost(r, 1.35, 0.36, 0xff5500, undefined, 'mushroom');
        this.particles.burst(r.pos, 0xff5500, 12, 10, 0.9);
        if (r.isLocal) this.cb.onBoost?.(r, 'mushroom');
        break;

      case 'star':
        r.starTimer = 7.5;
        triggerBoost(r, 1.0, 0.2, 0xfbbf24);
        this.particles.burst(r.pos, 0xfbbf24, 18, 12, 1.0);
        if (r.isLocal) this.cb.onBoost?.(r, 'mushroom');
        break;

      case 'lightning':
        for (const o of racers) {
          if (o.id === r.id || o.starTimer > 0) continue;
          o.shrunkTimer = 5.0;
          o.heldItem = null;
          o.itemCharges = 0;
          o.speed *= 0.55;
          triggerHit(o, 0.8, 2);
        }
        this.cb.onLightning?.(r);
        break;

      case 'ink':
        for (const o of racers) {
          if (o.id === r.id || o.rank >= r.rank || o.starTimer > 0) continue;
          o.inkTimer = 4.6;
        }
        this.cb.onInk?.(r);
        break;

      case 'banana': {
        const dropPos = r.pos.clone().add(new THREE.Vector3(-fwdX * 3.0 * dir, 0.2, -fwdZ * 3.0 * dir));
        this.spawnHazard('banana', r.id, dropPos, new THREE.Vector3(0, 0, 0), r.s, r.sampleIdx);
        break;
      }

      case 'green_shell': {
        const spawnPos = r.pos.clone().add(new THREE.Vector3(fwdX * 3.1 * dir, 0.8, fwdZ * 3.1 * dir));
        const spd = 76;
        this.spawnHazard(
          'green_shell',
          r.id,
          spawnPos,
          new THREE.Vector3(fwdX * spd * dir, 0, fwdZ * spd * dir),
          r.s,
          r.sampleIdx
        );
        if (r.isLocal) this.cb.onShellFire?.();
        break;
      }

      case 'red_shell': {
        const ahead = racers.find((o) => o.rank === r.rank - 1 && o.id !== r.id);
        const spawnPos = r.pos.clone().add(new THREE.Vector3(fwdX * 3.1, 0.8, fwdZ * 3.1));
        const spd = 68;
        this.spawnHazard(
          'red_shell',
          r.id,
          spawnPos,
          new THREE.Vector3(fwdX * spd, 0, fwdZ * spd),
          r.s,
          r.sampleIdx,
          ahead?.id
        );
        if (r.isLocal) this.cb.onShellFire?.();
        break;
      }

      case 'blue_shell': {
        const leader = racers.find((o) => o.rank === 1);
        const spawnPos = r.pos.clone().add(new THREE.Vector3(fwdX * 3.2, 2.5, fwdZ * 3.2));
        this.spawnHazard(
          'blue_shell',
          r.id,
          spawnPos,
          new THREE.Vector3(fwdX * 78, 0, fwdZ * 78),
          r.s,
          r.sampleIdx,
          leader?.id
        );
        if (r.isLocal) this.cb.onShellFire?.();
        break;
      }

      case 'bomb': {
        const spawnPos = r.pos.clone().add(new THREE.Vector3(fwdX * 2.8 * dir, 1.4, fwdZ * 2.8 * dir));
        const throwSpd = lookBack ? 6 : 26;
        this.spawnHazard(
          'bomb',
          r.id,
          spawnPos,
          new THREE.Vector3(fwdX * throwSpd * dir, 8, fwdZ * throwSpd * dir),
          r.s,
          r.sampleIdx
        );
        if (r.isLocal) this.cb.onShellFire?.();
        break;
      }
    }
  }

  public spawnHazard(
    kind: ActiveHazard['kind'],
    ownerId: string,
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    s: number,
    sampleIdx: number,
    targetId?: string
  ): void {
    const mesh = makeHazardMesh(kind);
    mesh.position.copy(pos);
    this.group.add(mesh);
    this.hazards.push({
      id: `${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      ownerId,
      pos: pos.clone(),
      vel: vel.clone(),
      mesh,
      age: 0,
      maxAge: kind === 'banana' ? 45 : kind === 'bomb' ? 1.85 : kind === 'blue_shell' ? 14 : 9,
      bouncesLeft: 5,
      s,
      sampleIdx,
      targetId,
    });
  }

  public update(dt: number, racers: RacerState[]): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.age += dt;
      let remove = h.age >= h.maxAge;

      if (h.kind === 'bomb') {
        h.vel.y -= 28 * dt;
        h.pos.addScaledVector(h.vel, dt);
        const proj = this.spline.projectPoint(h.pos, h.sampleIdx);
        h.sampleIdx = proj.sampleIdx;
        const surfY = proj.center.y + proj.left.y * proj.lateral + 0.85;
        if (h.pos.y < surfY) {
          h.pos.y = surfY;
          h.vel.y = Math.abs(h.vel.y) * 0.3;
          h.vel.x *= 0.8;
          h.vel.z *= 0.8;
        }
        // Detonate flash
        const scale = 1 + (h.age / h.maxAge) * 0.45 + Math.sin(h.age * 28) * 0.1;
        h.mesh.scale.setScalar(scale);

        if (h.age >= h.maxAge) {
          this.explode(h.pos, 15, racers, 'bomb');
          remove = true;
        }
      } else if (h.kind === 'green_shell') {
        h.pos.addScaledVector(h.vel, dt);
        const proj = this.spline.projectPoint(h.pos, h.sampleIdx);
        h.sampleIdx = proj.sampleIdx;
        h.pos.y = proj.center.y + proj.left.y * proj.lateral + 0.9;
        h.mesh.rotation.y += dt * 16;
        if (Math.abs(proj.lateral) > proj.halfWidth) {
          const normal = proj.left.clone().multiplyScalar(-Math.sign(proj.lateral));
          const dot = h.vel.dot(normal);
          if (dot < 0) {
            h.vel.addScaledVector(normal, -2 * dot);
            h.bouncesLeft -= 1;
            this.cb.onBounce?.();
            if (h.bouncesLeft <= 0) remove = true;
          }
        }
      } else if (h.kind === 'red_shell') {
        const target = racers.find((o) => o.id === h.targetId);
        if (target && h.pos.distanceTo(target.pos) < 55) {
          const dir = new THREE.Vector3().subVectors(target.pos, h.pos);
          dir.y = 0;
          dir.normalize();
          h.vel.lerp(dir.multiplyScalar(72), Math.min(1, dt * 8));
        } else {
          // Hug track spline forward
          h.s = (h.s + (70 * dt) / this.spline.totalLength) % 1;
          const sm = this.spline.sampleAtS(h.s);
          const dir = sm.forward.clone();
          h.vel.copy(dir.multiplyScalar(70));
        }
        h.pos.addScaledVector(h.vel, dt);
        const proj = this.spline.projectPoint(h.pos, h.sampleIdx);
        h.sampleIdx = proj.sampleIdx;
        h.s = proj.s;
        h.pos.y = proj.center.y + proj.left.y * proj.lateral + 0.95;
        h.mesh.rotation.y += dt * 18;
      } else if (h.kind === 'blue_shell') {
        const target = racers.find((o) => o.id === h.targetId) ?? racers.find((o) => o.rank === 1);
        if (target && h.pos.distanceTo(target.pos) < 18) {
          this.explode(target.pos.clone(), 16, racers, 'blue_shell');
          remove = true;
        } else {
          h.s = (h.s + (86 * dt) / this.spline.totalLength) % 1;
          const sm = this.spline.sampleAtS(h.s);
          h.pos.copy(sm.pos).addScaledVector(sm.up, 2.8);
          h.mesh.rotation.y += dt * 12;
        }
      } else if (h.kind === 'banana') {
        h.mesh.rotation.y += dt * 1.4;
      }

      // Check direct kart collisions
      if (!remove) {
        for (const r of racers) {
          if (r.id === h.ownerId && h.age < 0.6) continue;
          const hitRad = h.kind === 'banana' ? 2.6 : 3.1;
          if (r.pos.distanceToSquared(h.pos) < hitRad * hitRad) {
            if (h.kind === 'bomb') {
              this.explode(h.pos, 15, racers, 'bomb');
              remove = true;
              break;
            } else if (h.kind === 'blue_shell' && r.id === h.targetId) {
              this.explode(r.pos.clone(), 16, racers, 'blue_shell');
              remove = true;
              break;
            } else {
              if (triggerHit(r, h.kind === 'banana' ? 1.0 : 1.25, 2)) {
                this.particles.burst(r.pos, 0xfacc15, 10, 9, 0.85);
                this.cb.onHit?.(r, h.kind);
              }
              if (h.kind !== 'blue_shell') {
                remove = true;
                break;
              }
            }
          }
        }
      }

      if (remove) {
        this.group.remove(h.mesh);
        this.hazards.splice(i, 1);
      } else {
        h.mesh.position.copy(h.pos);
      }
    }
  }

  private explode(pos: THREE.Vector3, radius: number, racers: RacerState[], kind: string): void {
    this.particles.burst(pos, kind === 'blue_shell' ? 0x0ea5e9 : 0xff5500, 26, 18, 1.45);
    this.particles.burst(pos, 0xfef08a, 14, 14, 1.15);
    this.cb.onExplosion?.(pos);
    const rSq = radius * radius;
    for (const r of racers) {
      if (r.pos.distanceToSquared(pos) <= rSq) {
        if (triggerHit(r, 1.45, 3)) {
          this.cb.onHit?.(r, kind);
        }
      }
    }
  }

  public isShellIncomingFor(r: RacerState): boolean {
    for (const h of this.hazards) {
      if ((h.kind === 'red_shell' || h.kind === 'blue_shell') && h.targetId === r.id) {
        if (h.pos.distanceTo(r.pos) < 85) return true;
      }
    }
    return false;
  }
}
