import * as THREE from 'three';
import { FeatureRange, TrackDef } from '../data/tracks';

export interface SplineSample {
  idx: number;
  s: number; // normalized [0, 1)
  dist: number; // arc distance from start
  pos: THREE.Vector3;
  forward: THREE.Vector3; // unit tangent (+Z local)
  left: THREE.Vector3; // unit left (+X local)
  up: THREE.Vector3; // unit up (+Y local)
  width: number;
  halfWidth: number;
  bankRad: number;
  hasGuardrail: boolean;
  curvature: number; // signed turn sharpness (positive = turning left)
  antiGrav: boolean;
}

export interface TrackProjection {
  s: number;
  sampleIdx: number;
  center: THREE.Vector3;
  forward: THREE.Vector3;
  up: THREE.Vector3;
  left: THREE.Vector3;
  lateral: number; // signed distance along left (+left, -right)
  heightOffset: number; // signed distance along up
  width: number;
  halfWidth: number;
  bankRad: number;
  hasGuardrail: boolean;
  surface: 'road' | 'curb' | 'offroad' | 'void';
  onBoostPad: boolean;
  onGliderRamp: boolean;
  curvature: number;
  antiGrav: boolean;
}

export interface PlacedFeature {
  kind: 'boost' | 'glider';
  s: number;
  lateral: number;
  width: number;
  length: number;
  pos: THREE.Vector3;
  forward: THREE.Vector3;
  left: THREE.Vector3;
  up: THREE.Vector3;
  sHalfLen: number;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

function wrapS(s: number): number {
  let r = s % 1;
  if (r < 0) r += 1;
  return r;
}

function sDiff(a: number, b: number): number {
  let d = a - b;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return d;
}

export class TrackSpline {
  public readonly track: TrackDef;
  public readonly samples: SplineSample[] = [];
  public readonly totalLength: number;
  public readonly sampleCount = 600;
  public readonly features: PlacedFeature[] = [];
  public readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number };

  private tmpVec = new THREE.Vector3();

  constructor(track: TrackDef) {
    this.track = track;

    const rawPts = track.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    const curve = new THREE.CatmullRomCurve3(rawPts, true, 'catmullrom', 0.5);
    this.totalLength = curve.getLength();

    // Precompute per-control-point properties by approximate t
    const ctrlCount = track.points.length;
    const widths: number[] = [];
    const banks: number[] = [];
    const noRails: boolean[] = [];

    for (let i = 0; i < this.sampleCount; i++) {
      const s = i / this.sampleCount;
      const cf = s * ctrlCount;
      const i0 = Math.floor(cf) % ctrlCount;
      const i1 = (i0 + 1) % ctrlCount;
      const f = cf - Math.floor(cf);

      const p0 = track.points[i0];
      const p1 = track.points[i1];
      const w0 = p0.width ?? track.defaultWidth;
      const w1 = p1.width ?? track.defaultWidth;
      const b0 = p0.bank ?? 0;
      const b1 = p1.bank ?? 0;

      widths.push(w0 + (w1 - w0) * f);
      banks.push(THREE.MathUtils.degToRad(b0 + (b1 - b0) * f));
      noRails.push(Boolean(f < 0.5 ? p0.noRail : p1.noRail));
    }

    const spaced = curve.getSpacedPoints(this.sampleCount);
    // Spaced has length sampleCount + 1 (closed loop wraps back to start)
    const positions = spaced.slice(0, this.sampleCount);

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity, maxY = -Infinity;

    for (let i = 0; i < this.sampleCount; i++) {
      const prev = positions[(i - 1 + this.sampleCount) % this.sampleCount];
      const curr = positions[i];
      const next = positions[(i + 1) % this.sampleCount];

      const forward = new THREE.Vector3().subVectors(next, prev).normalize();
      // Right-handed check: (0,1,0) x (0,0,1) = (1,0,0) = +X = left
      const flatLeft = new THREE.Vector3().crossVectors(WORLD_UP, forward);
      if (flatLeft.lengthSq() < 1e-6) {
        flatLeft.set(1, 0, 0);
      } else {
        flatLeft.normalize();
      }
      // (0,0,1) x (1,0,0) = (0,1,0) = +Y = up
      const flatUp = new THREE.Vector3().crossVectors(forward, flatLeft).normalize();

      const bankRad = banks[i];
      const qBank = new THREE.Quaternion().setFromAxisAngle(forward, bankRad);
      const left = flatLeft.clone().applyQuaternion(qBank).normalize();
      const up = flatUp.clone().applyQuaternion(qBank).normalize();

      // Approximate signed curvature using wider window for smooth AI drift detection
      const prevW = positions[(i - 6 + this.sampleCount) % this.sampleCount];
      const nextW = positions[(i + 6) % this.sampleCount];
      const dirA = new THREE.Vector3().subVectors(curr, prevW).normalize();
      const dirB = new THREE.Vector3().subVectors(nextW, curr).normalize();
      const crossY = dirA.z * dirB.x - dirA.x * dirB.z; // positive when curving left (+X relative to +Z)
      const curvature = crossY;

      minX = Math.min(minX, curr.x);
      maxX = Math.max(maxX, curr.x);
      minZ = Math.min(minZ, curr.z);
      maxZ = Math.max(maxZ, curr.z);
      minY = Math.min(minY, curr.y);
      maxY = Math.max(maxY, curr.y);

      const width = widths[i];
      const sVal = i / this.sampleCount;
      const antiGrav =
        Math.abs(bankRad) >= 0.085 ||
        (track.theme === 'rainbow' && sVal >= 0.24 && sVal <= 0.78) ||
        (track.theme === 'neon' && sVal >= 0.36 && sVal <= 0.72) ||
        (track.theme === 'underwater' && sVal >= 0.3 && sVal <= 0.62);
      this.samples.push({
        idx: i,
        s: sVal,
        dist: sVal * this.totalLength,
        pos: curr.clone(),
        forward,
        left,
        up,
        width,
        halfWidth: width * 0.5,
        bankRad,
        hasGuardrail: !noRails[i],
        curvature,
        antiGrav,
      });
    }

    this.bounds = { minX, maxX, minZ, maxZ, minY, maxY };

    // Preplace boost pads & glider ramps
    for (const bp of track.boostPads) {
      this.features.push(this.buildFeature('boost', bp));
    }
    for (const gr of track.gliderRamps) {
      this.features.push(this.buildFeature('glider', gr));
    }
  }

  private buildFeature(kind: 'boost' | 'glider', r: FeatureRange): PlacedFeature {
    const sample = this.sampleAtS(r.s);
    const lateral = r.lateral ?? 0;
    const width = r.width ?? (kind === 'glider' ? 14 : 5);
    const length = r.length ?? 12;
    const pos = sample.pos.clone().addScaledVector(sample.left, lateral);
    return {
      kind,
      s: wrapS(r.s),
      lateral,
      width,
      length,
      pos,
      forward: sample.forward.clone(),
      left: sample.left.clone(),
      up: sample.up.clone(),
      sHalfLen: (length * 0.55) / this.totalLength,
    };
  }

  public sampleAtS(sInput: number): SplineSample {
    const s = wrapS(sInput);
    const fIdx = s * this.sampleCount;
    const i0 = Math.floor(fIdx) % this.sampleCount;
    const i1 = (i0 + 1) % this.sampleCount;
    const t = fIdx - Math.floor(fIdx);
    const a = this.samples[i0];
    const b = this.samples[i1];

    const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, t);
    const forward = new THREE.Vector3().lerpVectors(a.forward, b.forward, t).normalize();
    const left = new THREE.Vector3().lerpVectors(a.left, b.left, t).normalize();
    const up = new THREE.Vector3().crossVectors(forward, left).normalize();
    const width = a.width + (b.width - a.width) * t;

    return {
      idx: i0,
      s,
      dist: s * this.totalLength,
      pos,
      forward,
      left,
      up,
      width,
      halfWidth: width * 0.5,
      bankRad: a.bankRad + (b.bankRad - a.bankRad) * t,
      hasGuardrail: t < 0.5 ? a.hasGuardrail : b.hasGuardrail,
      curvature: a.curvature + (b.curvature - a.curvature) * t,
      antiGrav: t < 0.5 ? a.antiGrav : b.antiGrav,
    };
  }

  public projectPoint(worldPos: THREE.Vector3, hintIdx?: number): TrackProjection {
    const n = this.sampleCount;
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIdx !== undefined && hintIdx >= 0 && hintIdx < n) {
      for (let off = -26; off <= 30; off++) {
        const idx = (hintIdx + off + n) % n;
        const p = this.samples[idx].pos;
        const dx = worldPos.x - p.x;
        const dy = worldPos.y - p.y;
        const dz = worldPos.z - p.z;
        const dSq = dx * dx + dy * dy * 0.25 + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
      // If very far from local window, do full fallback
      if (bestDistSq > 1600) {
        bestDistSq = Infinity;
        for (let idx = 0; idx < n; idx++) {
          const p = this.samples[idx].pos;
          const dx = worldPos.x - p.x;
          const dy = worldPos.y - p.y;
          const dz = worldPos.z - p.z;
          const dSq = dx * dx + dy * dy * 0.25 + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = idx;
          }
        }
      }
    } else {
      for (let idx = 0; idx < n; idx++) {
        const p = this.samples[idx].pos;
        const dx = worldPos.x - p.x;
        const dy = worldPos.y - p.y;
        const dz = worldPos.z - p.z;
        const dSq = dx * dx + dy * dy * 0.25 + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    const base = this.samples[bestIdx];
    this.tmpVec.subVectors(worldPos, base.pos);
    const along = this.tmpVec.dot(base.forward);
    const segLen = this.totalLength / n;
    const s = wrapS(base.s + along / this.totalLength);
    const refined = Math.abs(along) > segLen * 0.05 ? this.sampleAtS(s) : base;

    this.tmpVec.subVectors(worldPos, refined.pos);
    const lateral = this.tmpVec.dot(refined.left);
    const heightOffset = this.tmpVec.dot(refined.up);
    const absLat = Math.abs(lateral);

    let surface: TrackProjection['surface'] = 'road';
    if (absLat <= refined.halfWidth - 0.8) {
      surface = 'road';
    } else if (absLat <= refined.halfWidth + 0.8) {
      surface = 'curb';
    } else if (absLat <= refined.halfWidth + this.track.offRoadWidth && this.track.offRoadWidth > 0) {
      surface = 'offroad';
    } else {
      surface = 'void';
    }

    let onBoostPad = false;
    let onGliderRamp = false;
    for (const f of this.features) {
      if (Math.abs(sDiff(s, f.s)) <= f.sHalfLen && Math.abs(lateral - f.lateral) <= f.width * 0.56) {
        if (f.kind === 'boost') onBoostPad = true;
        else onGliderRamp = true;
      }
    }

    return {
      s,
      sampleIdx: bestIdx,
      center: refined.pos.clone(),
      forward: refined.forward.clone(),
      up: refined.up.clone(),
      left: refined.left.clone(),
      lateral,
      heightOffset,
      width: refined.width,
      halfWidth: refined.halfWidth,
      bankRad: refined.bankRad,
      hasGuardrail: refined.hasGuardrail,
      surface,
      onBoostPad,
      onGliderRamp,
      curvature: refined.curvature,
      antiGrav: refined.antiGrav,
    };
  }
}

export { wrapS, sDiff };
