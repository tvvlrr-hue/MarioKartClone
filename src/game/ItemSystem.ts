import * as THREE from 'three';
import { ITEMS, ItemId, rollItemForRank } from '../data/items';
import { RacerState, triggerBoost, triggerHit } from './KartPhysics';
import { TrackSpline } from './TrackSpline';
import { getGoldCoinTextures } from '../rendering/MaterialLibrary';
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

export interface DroppedCoin {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  mesh: THREE.Mesh;
  age: number;
  sampleIdx: number;
}

export interface ItemCallbacks {
  onCoin?: (r: RacerState) => void;
  onItemBox?: (r: RacerState) => void;
  onRouletteTick?: () => void;
  onRouletteLock?: (r: RacerState, item: ItemId) => void;
  onShellFire?: () => void;
  onBounce?: () => void;
  onShieldBlock?: (r: RacerState) => void;
  onBulletBill?: (r: RacerState) => void;
  onHit?: (r: RacerState, kind: string) => void;
  onExplosion?: (pos: THREE.Vector3) => void;
  onLightning?: (caster: RacerState) => void;
  onInk?: (caster: RacerState) => void;
  onBoost?: (r: RacerState, kind: 'mushroom' | 'mini' | 'pad' | 'rocket') => void;
  onLaunchPredator?: (caster: RacerState) => void;
  onRemoteItemAction?: (action: ItemNetworkAction) => void;
}

export interface ItemNetworkAction {
  kind: 'use' | 'hit' | 'predator_blast';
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
    // Sleek Twisted Metal / military combat missiles & rockets!
    const warheadColor = kind === 'green_shell' ? '#22c55e' : kind === 'red_shell' ? '#ef4444' : '#0ea5e9';
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 1.8, 12),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.78 })
    );
    body.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.34, 0.85, 12),
      new THREE.MeshStandardMaterial({
        color: warheadColor,
        emissive: warheadColor,
        emissiveIntensity: kind === 'blue_shell' ? 0.9 : 0.45,
        roughness: 0.2,
        metalness: 0.4,
      })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 1.3;
    g.add(body, tip);

    // 4 Tail stabilizing fins
    const finMat = new THREE.MeshStandardMaterial({ color: warheadColor, roughness: 0.4, metalness: 0.5 });
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 0.65), finMat);
      fin.position.set(Math.cos(ang) * 0.38, Math.sin(ang) * 0.38, -0.78);
      fin.rotation.z = ang + Math.PI / 2;
      g.add(fin);
    }

    // Glowing rocket exhaust plume
    const plume = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 1.3, 8),
      new THREE.MeshBasicMaterial({ color: kind === 'blue_shell' ? 0x38bdf8 : 0xffaa00, transparent: true, opacity: 0.9 })
    );
    plume.rotation.x = -Math.PI / 2;
    plume.position.z = -1.55;
    g.add(plume);

    if (kind === 'blue_shell') {
      g.scale.setScalar(1.38);
    }
  } else if (kind === 'banana') {
    // Armed steel Proximity Mine with blinking red beacon!
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.15, 0.38, 14),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.38, metalness: 0.75 })
    );
    disc.position.y = 0.2;
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2222 })
    );
    led.position.y = 0.46;
    led.name = 'led';
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.38, 18),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(disc, led, ring);
  } else {
    // Tactical Frag Grenade!
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.45, metalness: 0.55 })
    );
    body.scale.set(1, 1.15, 1);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.74, 0.08, 6, 14),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3 })
    );
    band.rotation.x = Math.PI / 2;
    const lever = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.52, 0.36),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.2 })
    );
    lever.position.set(0, 0.82, 0.22);
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ff5500' })
    );
    flash.position.y = 1.05;
    flash.name = 'led';
    g.add(body, band, lever, flash);
  }
  return g;
}

export class ItemSystem {
  public readonly group = new THREE.Group();
  public hazards: ActiveHazard[] = [];
  public droppedCoins: DroppedCoin[] = [];
  private droppedCoinGeo = new THREE.CylinderGeometry(0.88, 0.88, 0.22, 24);
  private droppedCoinMat = (() => {
    const coinPbr = getGoldCoinTextures();
    return new THREE.MeshPhysicalMaterial({
      color: '#ffd54f',
      map: coinPbr.map,
      bumpMap: coinPbr.bumpMap,
      bumpScale: 0.08,
      roughnessMap: coinPbr.roughnessMap ?? null,
      roughness: 0.14,
      metalness: 0.96,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      emissive: '#b45309',
      emissiveIntensity: 0.2,
    });
  })();
  private spline: TrackSpline;
  private particles: ParticleSystem;
  private cb: ItemCallbacks;
  private lastTickAt = 0;
  public broadcastAI = false;

  constructor(spline: TrackSpline, particles: ParticleSystem, cb: ItemCallbacks) {
    this.spline = spline;
    this.particles = particles;
    this.cb = cb;
  }

  public clear(): void {
    for (const h of this.hazards) this.group.remove(h.mesh);
    this.hazards = [];
    for (const c of this.droppedCoins) this.group.remove(c.mesh);
    this.droppedCoins = [];
  }

  public dropCoins(pos: THREE.Vector3, count: number, sampleIdx?: number): void {
    const n = Math.min(3, Math.max(0, count));
    for (let i = 0; i < n; i++) {
      if (this.droppedCoins.length >= 36) {
        const old = this.droppedCoins.shift()!;
        this.group.remove(old.mesh);
      }
      const ang = (i / Math.max(1, n)) * Math.PI * 2 + Math.random() * 0.8;
      const mesh = new THREE.Mesh(this.droppedCoinGeo, this.droppedCoinMat);
      mesh.rotation.z = Math.PI / 2;
      mesh.position.copy(pos).add(new THREE.Vector3(0, 1.5, 0));
      this.group.add(mesh);
      this.droppedCoins.push({
        pos: mesh.position.clone(),
        vel: new THREE.Vector3(Math.cos(ang) * 9, 10 + Math.random() * 4, Math.sin(ang) * 9),
        mesh,
        age: 0,
        sampleIdx: sampleIdx ?? 0,
      });
    }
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

      for (const cn of coins) {
        if (!cn.active) continue;
        if (r.pos.distanceToSquared(cn.pos) < 8.5) {
          cn.active = false;
          cn.respawnTimer = 6.5;
          cn.mesh.visible = false;
          if (r.coins < 10) r.coins += 1;
          r.speed += 2.2; // tiny acceleration micro-burst on pickup!
          this.particles.burst(cn.pos, 0xfbbf24, 6, 7, 0.65);
          if (r.isLocal) this.cb.onCoin?.(r);
        }
      }

      // Physical dropped coins bounced onto the track when racers get hit
      for (let ci = this.droppedCoins.length - 1; ci >= 0; ci--) {
        const dc = this.droppedCoins[ci];
        if (dc.age < 0.45) continue;
        if (r.pos.distanceToSquared(dc.pos) < 8.5) {
          this.group.remove(dc.mesh);
          this.droppedCoins.splice(ci, 1);
          if (r.coins < 10) r.coins += 1;
          r.speed += 2.2;
          this.particles.burst(dc.pos, 0xfbbf24, 6, 7, 0.65);
          if (r.isLocal) this.cb.onCoin?.(r);
        }
      }

      if (!isTimeTrial) {
        for (const ib of itemBoxes) {
          if (!ib.active) continue;
          if (r.pos.distanceToSquared(ib.pos) < 12.0) {
            ib.active = false;
            ib.respawnTimer = 3.5;
            ib.mesh.visible = false;
            this.particles.burst(ib.pos, 0x00f5ff, 10, 9, 0.85);
            if (!r.heldItem && r.rouletteTimer <= 0 && !r.isRemote) {
              r.rouletteTimer = r.isLocal ? 1.35 : 0.6;
              if (r.isLocal) this.cb.onItemBox?.(r);
            }
          }
        }
      }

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
    if (!fromNetwork && r.rouletteTimer > 0 && r.rouletteTimer < 1.05) {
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

    if ((r.isLocal || (r.isAI && this.broadcastAI)) && !fromNetwork) {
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
        r.starTimer = 8.0;
        triggerBoost(r, 1.0, 0.25, 0xfbbf24);
        this.particles.burst(r.pos, 0xfbbf24, 18, 12, 1.0);
        if (r.isLocal) this.cb.onBoost?.(r, 'mushroom');
        break;

      case 'bullet_bill':
        r.bulletBillTimer = 7.0;
        r.invulnTimer = Math.max(r.invulnTimer, 7.4);
        r.drifting = false;
        r.shrunkTimer = 0;
        this.particles.burst(r.pos, 0xff6b00, 22, 14, 1.25);
        this.cb.onBulletBill?.(r);
        break;

      case 'triple_mines': {
        const dropPos = r.pos.clone().add(new THREE.Vector3(-fwdX * 3.4 * dir, 0.15, -fwdZ * 3.4 * dir));
        this.spawnHazard('banana', r.id, dropPos, new THREE.Vector3(0, 0, 0), r.s, r.sampleIdx);
        break;
      }

      case 'triple_shells': {
        const spawnPos = r.pos.clone().add(new THREE.Vector3(fwdX * 3.4 * dir, 1.1, fwdZ * 3.4 * dir));
        const spd = 86;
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

      case 'lightning':
        for (const o of racers) {
          if (o.id === r.id || o.starTimer > 0 || o.bulletBillTimer > 0) continue;
          o.shrunkTimer = 6.0;
          o.heldItem = null;
          o.itemCharges = 0;
          o.trailingShield = false;
          o.speed *= 0.55;
          if (triggerHit(o, 0.9, 2)) {
            const dropN = Math.min(3, o.coins);
            o.coins -= dropN;
            if (dropN > 0) this.dropCoins(o.pos, dropN, o.sampleIdx);
          }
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

      case 'predator':
        if (fromNetwork) {
          // Real detonation will arrive via 'predator_blast' from the caster
          break;
        }
        if (r.isLocal) {
          this.cb.onLaunchPredator?.(r);
        } else {
          // AI Predator strikes leader directly after brief delay
          const leader = racers.find((o) => o.rank === 1 && o.id !== r.id);
          if (leader) {
            setTimeout(() => {
              const blastPos = leader.pos.clone();
              this.explode(blastPos, 16, racers, 'predator');
              if (this.broadcastAI) {
                this.cb.onRemoteItemAction?.({
                  kind: 'predator_blast',
                  casterId: r.id,
                  x: blastPos.x,
                  y: blastPos.y,
                  z: blastPos.z,
                });
              }
            }, 900);
          }
        }
        break;

      case 'banana': {
        const dropPos = r.pos.clone().add(new THREE.Vector3(-fwdX * 3.4 * dir, 0.15, -fwdZ * 3.4 * dir));
        this.spawnHazard('banana', r.id, dropPos, new THREE.Vector3(0, 0, 0), r.s, r.sampleIdx);
        break;
      }

      case 'green_shell': {
        const spawnPos = r.pos.clone().add(new THREE.Vector3(fwdX * 3.4 * dir, 1.1, fwdZ * 3.4 * dir));
        const spd = 86;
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
        const spawnPos = r.pos.clone().add(new THREE.Vector3(fwdX * 3.4, 1.2, fwdZ * 3.4));
        const spd = 76;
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
        const spawnPos = r.pos.clone().add(new THREE.Vector3(fwdX * 3.5, 2.8, fwdZ * 3.5));
        this.spawnHazard(
          'blue_shell',
          r.id,
          spawnPos,
          new THREE.Vector3(fwdX * 86, 0, fwdZ * 86),
          r.s,
          r.sampleIdx,
          leader?.id
        );
        if (r.isLocal) this.cb.onShellFire?.();
        break;
      }

      case 'bomb': {
        // Long-arc Frag Grenade lobbed way UP the track ahead!
        const spawnPos = r.pos.clone().add(new THREE.Vector3(fwdX * 3.0 * dir, 2.0, fwdZ * 3.0 * dir));
        const throwSpd = lookBack ? 10 : Math.max(58, r.speed + 36);
        this.spawnHazard(
          'bomb',
          r.id,
          spawnPos,
          new THREE.Vector3(fwdX * throwSpd * dir, 16.5, fwdZ * throwSpd * dir),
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
      maxAge: kind === 'banana' ? 45 : kind === 'bomb' ? 2.1 : kind === 'blue_shell' ? 14 : 9,
      bouncesLeft: 5,
      s,
      sampleIdx,
      targetId,
    });
  }

  public explodeAt(pos: THREE.Vector3, radius: number, racers: RacerState[], kind: string): void {
    this.explode(pos, radius, racers, kind);
  }

  public update(dt: number, racers: RacerState[]): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.age += dt;
      let remove = h.age >= h.maxAge;

      if (h.kind === 'bomb') {
        h.vel.y -= 28 * dt;
        h.pos.addScaledVector(h.vel, dt);
        h.mesh.rotation.x += dt * 7;
        const proj = this.spline.projectPoint(h.pos, h.sampleIdx);
        h.sampleIdx = proj.sampleIdx;
        h.s = proj.s;
        const surfY = proj.center.y + proj.left.y * proj.lateral + 0.78;
        if (h.pos.y < surfY) {
          h.pos.y = surfY;
          h.vel.y = Math.abs(h.vel.y) * 0.42;
          h.vel.x *= 0.78;
          h.vel.z *= 0.78;
        }
        const led = h.mesh.getObjectByName('led');
        if (led) led.visible = Math.floor(h.age * 16) % 2 === 0;
        const scale = 1 + (h.age / h.maxAge) * 0.35;
        h.mesh.scale.setScalar(scale);

        if (h.age >= h.maxAge) {
          this.explode(h.pos, 18, racers, 'bomb');
          remove = true;
        }
      } else if (h.kind === 'green_shell') {
        h.pos.addScaledVector(h.vel, dt);
        const proj = this.spline.projectPoint(h.pos, h.sampleIdx);
        h.sampleIdx = proj.sampleIdx;
        h.s = proj.s;
        h.pos.y = proj.center.y + proj.left.y * proj.lateral + 1.1;
        h.mesh.rotation.y = Math.atan2(h.vel.x, h.vel.z);
        if (Math.random() < 0.75) {
          this.particles.spawn({ pos: h.pos.clone(), color: 0xe2e8f0, size: 0.48, maxAge: 0.32, gravity: 1.2 });
        }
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
        if (target && h.pos.distanceTo(target.pos) < 68) {
          const dir = new THREE.Vector3().subVectors(target.pos, h.pos);
          dir.y = 0;
          dir.normalize();
          h.vel.lerp(dir.multiplyScalar(80), Math.min(1, dt * 8.5));
        } else {
          h.s = (h.s + (76 * dt) / this.spline.totalLength) % 1;
          const sm = this.spline.sampleAtS(h.s);
          h.vel.copy(sm.forward.clone().multiplyScalar(76));
        }
        h.pos.addScaledVector(h.vel, dt);
        const proj = this.spline.projectPoint(h.pos, h.sampleIdx);
        h.sampleIdx = proj.sampleIdx;
        h.s = proj.s;
        h.pos.y = proj.center.y + proj.left.y * proj.lateral + 1.2;
        h.mesh.rotation.y = Math.atan2(h.vel.x, h.vel.z);
        if (Math.random() < 0.85) {
          this.particles.spawn({ pos: h.pos.clone(), color: 0xff8800, size: 0.56, maxAge: 0.28, gravity: 1 });
        }
      } else if (h.kind === 'blue_shell') {
        const target = racers.find((o) => o.id === h.targetId) ?? racers.find((o) => o.rank === 1);
        if (target && h.pos.distanceTo(target.pos) < 19) {
          this.explode(target.pos.clone(), 18, racers, 'blue_shell');
          remove = true;
        } else {
          h.s = (h.s + (92 * dt) / this.spline.totalLength) % 1;
          const sm = this.spline.sampleAtS(h.s);
          h.pos.copy(sm.pos).addScaledVector(sm.up, 3.0);
          h.mesh.rotation.y = Math.atan2(sm.forward.x, sm.forward.z);
          this.particles.spawn({ pos: h.pos.clone(), color: 0x38bdf8, size: 0.72, maxAge: 0.3, gravity: 0 });
        }
      } else if (h.kind === 'banana') {
        const led = h.mesh.getObjectByName('led');
        if (led) led.visible = Math.floor(h.age * 4) % 2 === 0;
      }

      if (!remove) {
        for (const r of racers) {
          if (r.id === h.ownerId && h.age < 0.6) continue;
          const hitRad = h.kind === 'banana' ? 2.8 : 3.3;
          if (r.pos.distanceToSquared(h.pos) < hitRad * hitRad) {
            if (h.kind === 'bomb') {
              this.explode(h.pos, 18, racers, 'bomb');
              remove = true;
              break;
            } else if (h.kind === 'blue_shell' && r.id === h.targetId) {
              this.explode(r.pos.clone(), 18, racers, 'blue_shell');
              remove = true;
              break;
            } else {
              // Rear-guard trailing item block!
              if (
                (h.kind === 'green_shell' || h.kind === 'red_shell') &&
                r.trailingShield &&
                r.heldItem &&
                ITEMS[r.heldItem].canTrail
              ) {
                r.heldItem = null;
                r.itemCharges = 0;
                r.trailingShield = false;
                this.particles.burst(h.pos, 0x38bdf8, 16, 12, 1.0);
                this.cb.onShieldBlock?.(r);
                remove = true;
                break;
              }
              if (h.kind === 'green_shell' || h.kind === 'red_shell') {
                this.explode(h.pos, 9, racers, h.kind);
              } else if (triggerHit(r, 1.5, 2)) {
                const dropN = Math.min(3, r.coins);
                r.coins -= dropN;
                if (dropN > 0) this.dropCoins(r.pos, dropN, r.sampleIdx);
                this.particles.burst(r.pos, 0xfacc15, 12, 10, 0.9);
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

    // Orbiting Triple Item collisions (spins out any rival brushing the ring!)
    for (const owner of racers) {
      if ((owner.heldItem !== 'triple_shells' && owner.heldItem !== 'triple_mines') || owner.itemCharges <= 0) continue;
      for (const rival of racers) {
        if (rival.id === owner.id || rival.starTimer > 0 || rival.bulletBillTimer > 0 || rival.invulnTimer > 0) continue;
        if (owner.pos.distanceToSquared(rival.pos) < 13.7 && Math.abs(owner.pos.y - rival.pos.y) < 3.0) {
          owner.itemCharges -= 1;
          if (owner.itemCharges <= 0) owner.heldItem = null;
          if (triggerHit(rival, 1.35, 2)) {
            const dropN = Math.min(3, rival.coins);
            rival.coins -= dropN;
            if (dropN > 0) this.dropCoins(rival.pos, dropN, rival.sampleIdx);
            this.particles.burst(rival.pos, 0x22c55e, 14, 11, 0.95);
            this.cb.onHit?.(rival, 'orbit');
          }
          break;
        }
      }
    }

    // Step dropped bouncing physical coins
    for (let i = this.droppedCoins.length - 1; i >= 0; i--) {
      const dc = this.droppedCoins[i];
      dc.age += dt;
      if (dc.age > 16) {
        this.group.remove(dc.mesh);
        this.droppedCoins.splice(i, 1);
        continue;
      }
      dc.vel.y -= 28 * dt;
      dc.pos.addScaledVector(dc.vel, dt);
      const proj = this.spline.projectPoint(dc.pos, dc.sampleIdx);
      dc.sampleIdx = proj.sampleIdx;
      const surfY = proj.center.y + proj.left.y * proj.lateral + 1.0;
      if (dc.pos.y < surfY) {
        dc.pos.y = surfY;
        dc.vel.y = Math.abs(dc.vel.y) * 0.42;
        dc.vel.x *= 0.72;
        dc.vel.z *= 0.72;
      }
      dc.mesh.position.copy(dc.pos);
      dc.mesh.rotation.y += dt * 4.5;
    }
  }

  private explode(pos: THREE.Vector3, radius: number, racers: RacerState[], kind: string): void {
    this.particles.burst(pos, kind === 'blue_shell' ? 0x0ea5e9 : kind === 'predator' ? 0x10b981 : 0xff5500, 32, 22, 1.65);
    this.particles.burst(pos, 0xfef08a, 18, 16, 1.25);
    this.cb.onExplosion?.(pos);
    const rSq = radius * radius;
    for (const r of racers) {
      if (r.pos.distanceToSquared(pos) <= rSq) {
        if (triggerHit(r, 1.45, 2)) {
          const dropN = Math.min(3, r.coins);
          r.coins -= dropN;
          if (dropN > 0) this.dropCoins(r.pos, dropN, r.sampleIdx);
          this.cb.onHit?.(r, kind);
        }
      }
    }
  }

  public isShellIncomingFor(r: RacerState): boolean {
    for (const h of this.hazards) {
      if ((h.kind === 'red_shell' || h.kind === 'blue_shell') && h.targetId === r.id) {
        if (h.pos.distanceTo(r.pos) < 95) return true;
      }
    }
    return false;
  }
}
