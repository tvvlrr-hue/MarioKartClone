import * as THREE from 'three';
import { TrackDef } from '../data/tracks';
import { TrackSpline } from '../game/TrackSpline';
import { getLavaTextures, getRoadPBRTextures, getSkyscraperFacadeTexture } from './MaterialLibrary';

export interface WorldItemBox {
  mesh: THREE.Group;
  s: number;
  lateral: number;
  pos: THREE.Vector3;
  active: boolean;
  respawnTimer: number;
}

export interface WorldCoin {
  mesh: THREE.Mesh;
  s: number;
  lateral: number;
  pos: THREE.Vector3;
  active: boolean;
  respawnTimer: number;
}

export interface BuiltTrack {
  group: THREE.Group;
  itemBoxes: WorldItemBox[];
  coins: WorldCoin[];
  startLights: THREE.MeshBasicMaterial[];
  animatedTextures: THREE.Texture[];
  update: (time: number, dt: number) => void;
  setStartLightState: (stage: 'off' | 'red1' | 'red2' | 'red3' | 'go') => void;
  dispose: () => void;
}

function makeRoadTexture(track: TrackDef): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  if (track.theme === 'rainbow') {
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0.0, '#ff3366');
    grad.addColorStop(0.18, '#ff9900');
    grad.addColorStop(0.35, '#ffe600');
    grad.addColorStop(0.52, '#33ff77');
    grad.addColorStop(0.68, '#00e5ff');
    grad.addColorStop(0.84, '#6b4dff');
    grad.addColorStop(1.0, '#ff4fd8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 4;
    for (let y = 0; y < 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 40; i++) {
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 6, 6);
    }
  } else {
    ctx.fillStyle = track.roadBaseColor;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle aggregate grit
    for (let i = 0; i < 2400; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
      ctx.fillStyle = v;
      ctx.fillRect(x, y, 2, 3);
    }

    // Center dashed stripe
    ctx.fillStyle = track.roadStripeColor;
    ctx.fillRect(248, 32, 16, 180);
    ctx.fillRect(248, 290, 16, 180);

    // Edge lane lines
    ctx.fillStyle = track.theme === 'neon' ? '#ec4899' : 'rgba(255,255,255,0.65)';
    ctx.fillRect(22, 0, 12, 512);
    ctx.fillRect(478, 0, 12, 512);

    if (track.theme === 'neon') {
      ctx.strokeStyle = 'rgba(0,245,255,0.25)';
      ctx.lineWidth = 3;
      for (let y = 0; y < 512; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeCurbTexture(a: string, b: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = b;
  ctx.fillRect(0, 64, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeBoostPadTexture(kind: 'boost' | 'glider'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = kind === 'boost' ? '#111827' : '#082f49';
  ctx.fillRect(0, 0, 256, 256);

  const colors = kind === 'boost'
    ? ['#ff006e', '#ffbe0b', '#00f5d4', '#ff5400']
    : ['#00f5ff', '#38bdf8', '#e0f2fe', '#0284c7'];

  for (let i = 0; i < 4; i++) {
    const yBase = i * 64;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(20, yBase + 56);
    ctx.lineTo(128, yBase + 8);
    ctx.lineTo(236, yBase + 56);
    ctx.lineTo(236, yBase + 34);
    ctx.lineTo(128, yBase - 14);
    ctx.lineTo(20, yBase + 34);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeCheckeredTexture(cols = 12, rows = 2): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  const cw = c.width / cols;
  const ch = c.height / rows;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#111827';
      ctx.fillRect(x * cw, y * ch, cw, ch);
    }
  }
  return new THREE.CanvasTexture(c);
}

function makeItemBoxTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#00f5ff');
  grad.addColorStop(0.5, '#ff4fd8');
  grad.addColorStop(1, '#ffe600');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 118);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 88px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 64, 70);
  return new THREE.CanvasTexture(c);
}

function makeSkyDome(track: TrackDef): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, track.skyTop);
  grad.addColorStop(0.55, track.skyBottom);
  grad.addColorStop(1, track.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false });
  return new THREE.Mesh(new THREE.SphereGeometry(950, 24, 16), mat);
}

function buildRibbon(
  spline: TrackSpline,
  leftOffsetFn: (i: number) => number,
  rightOffsetFn: (i: number) => number,
  yOffset: number,
  uvScaleV: number,
  includeMask?: (i: number) => boolean
): THREE.BufferGeometry {
  const n = spline.sampleCount;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const sIdx = i % n;
    const sample = spline.samples[sIdx];
    const lOff = leftOffsetFn(sIdx);
    const rOff = rightOffsetFn(sIdx);

    const pL = sample.pos.clone().addScaledVector(sample.left, lOff).addScaledVector(sample.up, yOffset);
    const pR = sample.pos.clone().addScaledVector(sample.left, rOff).addScaledVector(sample.up, yOffset);

    positions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
    normals.push(sample.up.x, sample.up.y, sample.up.z, sample.up.x, sample.up.y, sample.up.z);
    const v = (i / n) * uvScaleV;
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < n; i++) {
    if (includeMask && !includeMask(i)) continue;
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // Right-handed outward (+up) winding: (b-a) x (c-a) = (-left) x forward = +up
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function buildTrackScene(spline: TrackSpline): BuiltTrack {
  const track = spline.track;
  const group = new THREE.Group();
  const animatedTextures: THREE.Texture[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  // Sky Dome
  const sky = makeSkyDome(track);
  group.add(sky);

  // Main Road Surface (PBR Albedo + Bump + Roughness — preserves fixed +up winding!)
  const roadPbr = getRoadPBRTextures(track);
  const roadTex = roadPbr.map;
  const uvRepeatV = Math.max(12, Math.round(spline.totalLength / 48));
  const roadGeo = buildRibbon(
    spline,
    (i) => spline.samples[i].halfWidth,
    (i) => -spline.samples[i].halfWidth,
    0,
    uvRepeatV
  );
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadPbr.map,
    bumpMap: roadPbr.bumpMap,
    bumpScale: track.theme === 'rainbow' ? 0.03 : 0.08,
    roughnessMap: roadPbr.roughnessMap ?? null,
    roughness: track.theme === 'rainbow' ? 0.25 : 0.85,
    metalness: track.theme === 'rainbow' ? 0.25 : track.theme === 'neon' ? 0.18 : 0.06,
    emissive: track.theme === 'rainbow' ? new THREE.Color('#ffffff') : new THREE.Color('#000000'),
    emissiveMap: track.theme === 'rainbow' ? roadPbr.map : null,
    emissiveIntensity: track.theme === 'rainbow' ? 0.68 : 0,
    side: THREE.DoubleSide,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);
  disposables.push(roadTex, roadGeo, roadMat);

  // Road underside slab for depth
  const underGeo = buildRibbon(
    spline,
    (i) => spline.samples[i].halfWidth + 0.9,
    (i) => -(spline.samples[i].halfWidth + 0.9),
    -1.0,
    uvRepeatV
  );
  const underMat = new THREE.MeshStandardMaterial({
    color: track.theme === 'neon' ? '#1e1b4b' : track.theme === 'rainbow' ? '#3b0764' : '#334155',
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(underGeo, underMat));
  disposables.push(underGeo, underMat);

  // Curbs (Left and Right)
  const curbTex = makeCurbTexture(track.curbColorA, track.curbColorB);
  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.65,
    emissive: track.theme === 'neon' || track.theme === 'rainbow' ? '#ffffff' : '#000000',
    emissiveMap: track.theme === 'neon' || track.theme === 'rainbow' ? curbTex : null,
    emissiveIntensity: track.theme === 'neon' || track.theme === 'rainbow' ? 0.45 : 0,
    side: THREE.DoubleSide,
  });
  const curbLGeo = buildRibbon(spline, (i) => spline.samples[i].halfWidth + 1.15, (i) => spline.samples[i].halfWidth - 0.15, 0.08, uvRepeatV * 4);
  const curbRGeo = buildRibbon(spline, (i) => -(spline.samples[i].halfWidth - 0.15), (i) => -(spline.samples[i].halfWidth + 1.15), 0.08, uvRepeatV * 4);
  group.add(new THREE.Mesh(curbLGeo, curbMat), new THREE.Mesh(curbRGeo, curbMat));
  disposables.push(curbTex, curbMat, curbLGeo, curbRGeo);

  // Guardrails where hasGuardrail is true
  const railColor = track.theme === 'neon' ? '#00f5ff' : track.theme === 'magma' ? '#f97316' : track.theme === 'rainbow' ? '#f472b6' : '#e2e8f0';
  const railMat = new THREE.MeshStandardMaterial({
    color: railColor,
    roughness: 0.35,
    metalness: 0.55,
    emissive: track.theme === 'neon' || track.theme === 'rainbow' ? railColor : '#000000',
    emissiveIntensity: track.theme === 'neon' || track.theme === 'rainbow' ? 0.65 : 0,
    side: THREE.DoubleSide,
  });
  const railMask = (i: number) => spline.samples[i].hasGuardrail;
  for (const side of [-1, 1]) {
    const rPos: number[] = [];
    const rIdx: number[] = [];
    const n = spline.sampleCount;
    for (let i = 0; i <= n; i++) {
      const sIdx = i % n;
      const sm = spline.samples[sIdx];
      const lat = side * (sm.halfWidth + 1.35);
      const b = sm.pos.clone().addScaledVector(sm.left, lat);
      const t = b.clone().addScaledVector(sm.up, 1.5);
      rPos.push(b.x, b.y, b.z, t.x, t.y, t.z);
    }
    for (let i = 0; i < n; i++) {
      if (!railMask(i)) continue;
      const a = i * 2;
      rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    rGeo.setIndex(rIdx);
    rGeo.computeVertexNormals();
    group.add(new THREE.Mesh(rGeo, railMat));
    disposables.push(rGeo);
  }
  disposables.push(railMat);

  // Off-road grassy apron on Sunburst
  if (track.theme === 'sunburst' && track.offRoadWidth > 0) {
    const grassMat = new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.92, side: THREE.DoubleSide });
    const offL = buildRibbon(spline, (i) => spline.samples[i].halfWidth + track.offRoadWidth + 2, (i) => spline.samples[i].halfWidth + 1.0, -0.08, uvRepeatV);
    const offR = buildRibbon(spline, (i) => -(spline.samples[i].halfWidth + 1.0), (i) => -(spline.samples[i].halfWidth + track.offRoadWidth + 2), -0.08, uvRepeatV);
    group.add(new THREE.Mesh(offL, grassMat), new THREE.Mesh(offR, grassMat));
    disposables.push(grassMat, offL, offR);
  }

  // Start / Finish Checkered Line + Gantry + Starting Lights
  const startSample = spline.sampleAtS(0);
  const startBasis = new THREE.Matrix4().makeBasis(startSample.left, startSample.up, startSample.forward);
  const startGroup = new THREE.Group();
  startGroup.position.copy(startSample.pos);
  startGroup.quaternion.setFromRotationMatrix(startBasis);

  const checkTex = makeCheckeredTexture(12, 2);
  const finishLine = new THREE.Mesh(
    new THREE.PlaneGeometry(startSample.width, 4.4),
    new THREE.MeshBasicMaterial({ map: checkTex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.position.y = 0.08;
  startGroup.add(finishLine);

  const archMat = new THREE.MeshStandardMaterial({ color: track.theme === 'neon' ? '#0f172a' : '#1e293b', roughness: 0.35, metalness: 0.7 });
  const pillarGeo = new THREE.BoxGeometry(1.6, 12.5, 1.6);
  const pL = new THREE.Mesh(pillarGeo, archMat);
  pL.position.set(startSample.halfWidth + 1.5, 6.2, 0);
  const pR = pL.clone();
  pR.position.x = -(startSample.halfWidth + 1.5);
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(startSample.width + 4.8, 2.8, 1.8),
    new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.4 })
  );
  banner.position.set(0, 12, 0);
  startGroup.add(pL, pR, banner);

  // 3 Start Lights
  const startLights: THREE.MeshBasicMaterial[] = [];
  for (let i = -1; i <= 1; i++) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 2.2), archMat);
    housing.position.set(i * 3.8, 9.6, 0);
    startGroup.add(housing);
    const mat = new THREE.MeshBasicMaterial({ color: 0x333333 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), mat);
    bulb.position.set(i * 3.8, 9.6, -1.05);
    startGroup.add(bulb);
    const bulbF = bulb.clone();
    bulbF.position.z = 1.05;
    startGroup.add(bulbF);
    startLights.push(mat);
  }
  group.add(startGroup);

  // Boost Pads & Glider Ramps
  const boostTex = makeBoostPadTexture('boost');
  const gliderTex = makeBoostPadTexture('glider');
  animatedTextures.push(boostTex, gliderTex);

  for (const f of spline.features) {
    const basis = new THREE.Matrix4().makeBasis(f.left, f.up, f.forward);
    const pad = new THREE.Group();
    pad.position.copy(f.pos);
    pad.quaternion.setFromRotationMatrix(basis);

    if (f.kind === 'boost') {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(f.width, f.length),
        new THREE.MeshBasicMaterial({ map: boostTex, side: THREE.DoubleSide })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.12;
      pad.add(m);
    } else {
      const ramp = new THREE.Mesh(
        new THREE.BoxGeometry(f.width, 0.7, f.length),
        new THREE.MeshStandardMaterial({ map: gliderTex, emissive: '#0284c7', emissiveIntensity: 0.45 })
      );
      ramp.position.set(0, 1.4, 0);
      ramp.rotation.x = -0.22; // tilts upward along +Z
      pad.add(ramp);
    }
    group.add(pad);
  }

  // Item Boxes
  const boxTex = makeItemBoxTexture();
  const boxGeo = new THREE.BoxGeometry(2.5, 2.5, 2.5);
  const boxMat = new THREE.MeshStandardMaterial({
    map: boxTex,
    emissive: '#a855f7',
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.35,
    transparent: true,
    opacity: 0.92,
  });
  const itemBoxes: WorldItemBox[] = [];
  for (const rowS of track.itemRows) {
    const sm = spline.sampleAtS(rowS);
    const count = 4;
    const spread = Math.min(14, sm.width * 0.62);
    for (let i = 0; i < count; i++) {
      const lat = -spread / 2 + (i / (count - 1)) * spread;
      const pos = sm.pos.clone().addScaledVector(sm.left, lat).addScaledVector(sm.up, 2.2);
      const wrap = new THREE.Group();
      wrap.position.copy(pos);
      const cube = new THREE.Mesh(boxGeo, boxMat);
      wrap.add(cube);
      group.add(wrap);
      itemBoxes.push({ mesh: wrap, s: rowS, lateral: lat, pos, active: true, respawnTimer: 0 });
    }
  }

  // Gold Coins
  const coinGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.25, 14);
  const coinMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 0.5,
    roughness: 0.2,
    metalness: 0.85,
  });
  const coins: WorldCoin[] = [];
  for (const line of track.coinLines) {
    for (let i = 0; i < line.count; i++) {
      const s = (line.sStart + i * 0.011) % 1;
      const sm = spline.sampleAtS(s);
      const pos = sm.pos.clone().addScaledVector(sm.left, line.lateral).addScaledVector(sm.up, 1.45);
      const m = new THREE.Mesh(coinGeo, coinMat);
      m.position.copy(pos);
      m.rotation.z = Math.PI / 2;
      group.add(m);
      coins.push({ mesh: m, s, lateral: line.lateral, pos, active: true, respawnTimer: 0 });
    }
  }

  // Track Pillars for elevated sections
  const pillarMat = new THREE.MeshStandardMaterial({
    color: track.theme === 'neon' ? '#1e293b' : track.theme === 'magma' ? '#1c1917' : '#64748b',
    roughness: 0.75,
  });
  if (track.theme !== 'rainbow') {
    for (let i = 0; i < spline.sampleCount; i += 24) {
      const sm = spline.samples[i];
      if (sm.pos.y > 4) {
        const h = sm.pos.y + 45;
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, h, 8), pillarMat);
        cyl.position.set(sm.pos.x, sm.pos.y - h / 2 - 1, sm.pos.z);
        group.add(cyl);
      }
    }
  }

  // Theme Scenery + Sharp-Turn Sightline Chevrons + Overhead Arches + Grandstands
  addScenery(group, spline, animatedTextures);
  addRacingSightlines(group, spline);

  const update = (time: number, dt: number) => {
    // Scroll boost/glider chevron textures
    boostTex.offset.y = -(time * 1.9) % 1;
    gliderTex.offset.y = -(time * 1.6) % 1;
    for (let i = 2; i < animatedTextures.length; i++) {
      animatedTextures[i].offset.x = (time * 0.025) % 1;
      animatedTextures[i].offset.y = (time * 0.018) % 1;
    }

    // Spin & bob item boxes
    for (const ib of itemBoxes) {
      if (!ib.active) {
        ib.respawnTimer -= dt;
        if (ib.respawnTimer <= 0) {
          ib.active = true;
          ib.mesh.visible = true;
        }
        continue;
      }
      ib.mesh.rotation.y = time * 2.2 + ib.s * 20;
      ib.mesh.rotation.x = Math.sin(time * 1.7 + ib.lateral) * 0.35;
      ib.mesh.position.y = ib.pos.y + Math.sin(time * 3.0 + ib.s * 15) * 0.38;
    }

    // Spin coins
    for (const cn of coins) {
      if (!cn.active) {
        cn.respawnTimer -= dt;
        if (cn.respawnTimer <= 0) {
          cn.active = true;
          cn.mesh.visible = true;
        }
        continue;
      }
      cn.mesh.rotation.y = time * 3.4 + cn.s * 30;
    }
  };

  const setStartLightState = (stage: 'off' | 'red1' | 'red2' | 'red3' | 'go') => {
    if (stage === 'off') {
      startLights.forEach((m) => m.color.setHex(0x222222));
    } else if (stage === 'red1') {
      startLights[0].color.setHex(0xff2222);
      startLights[1].color.setHex(0x222222);
      startLights[2].color.setHex(0x222222);
    } else if (stage === 'red2') {
      startLights[0].color.setHex(0xff2222);
      startLights[1].color.setHex(0xff2222);
      startLights[2].color.setHex(0x222222);
    } else if (stage === 'red3') {
      startLights.forEach((m) => m.color.setHex(0xff2222));
    } else if (stage === 'go') {
      startLights.forEach((m) => m.color.setHex(0x22ff66));
    }
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return { group, itemBoxes, coins, startLights, animatedTextures, update, setStartLightState, dispose };
}

function addScenery(group: THREE.Group, spline: TrackSpline, animatedTextures: THREE.Texture[]): void {
  const theme = spline.track.theme;

  if (theme === 'sunburst') {
    // Ground plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1800, 1800),
      new THREE.MeshStandardMaterial({ color: '#38a169', roughness: 0.96 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -4.5;
    ground.receiveShadow = true;
    group.add(ground);

    // Stylized multi-tier trees around circuit (varied scale, rotation & shade for anti-repetition)
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const leafMatA = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 });
    const leafMatB = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.8 });
    const leafMatC = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.82 });
    for (let i = 0; i < spline.sampleCount; i += 14) {
      const sm = spline.samples[i];
      for (const side of [-1, 1]) {
        const dist = sm.halfWidth + 22 + (i % 7) * 5;
        const pos = sm.pos.clone().addScaledVector(sm.left, side * dist);
        const tree = new THREE.Group();
        tree.position.set(pos.x, -4.5, pos.z);
        const scale = 0.85 + ((i * 37) % 10) * 0.055;
        tree.scale.setScalar(scale);
        tree.rotation.y = (i * 1.7 + side) % (Math.PI * 2);
        const h = 8 + (i % 5) * 1.8;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.95, h * 0.45, 7), trunkMat);
        trunk.position.y = h * 0.22;
        if (i % 3 === 0) {
          // Broadleaf canopy
          const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(4.2, 0), leafMatB);
          puff.position.y = h * 0.65;
          puff.castShadow = true;
          tree.add(trunk, puff);
        } else {
          // Layered pine
          const c1 = new THREE.Mesh(new THREE.ConeGeometry(4.2, h * 0.55, 8), i % 2 === 0 ? leafMatA : leafMatC);
          c1.position.y = h * 0.56;
          c1.castShadow = true;
          const c2 = new THREE.Mesh(new THREE.ConeGeometry(2.8, h * 0.48, 8), leafMatB);
          c2.position.y = h * 0.92;
          tree.add(trunk, c1, c2);
        }
        group.add(tree);
      }
    }

    // Floating fluffy clouds
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = 280 + (i % 3) * 120;
      const cloud = new THREE.Group();
      cloud.position.set(Math.cos(ang) * dist + 110, 88 + (i % 4) * 16, Math.sin(ang) * dist);
      for (let j = -1; j <= 1; j++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(14 + (j === 0 ? 5 : 0), 10, 8), cloudMat);
        puff.position.set(j * 14, j === 0 ? 4 : 0, 0);
        puff.scale.set(1.2, 0.55, 0.8);
        cloud.add(puff);
      }
      group.add(cloud);
    }
  } else if (theme === 'neon') {
    // Dark city floor grid
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(1800, 1800),
      new THREE.MeshBasicMaterial({ color: '#060516' })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -40;
    group.add(floor);

    const grid = new THREE.GridHelper(1400, 48, 0x00f5ff, 0x3b0764);
    grid.position.y = -39.5;
    group.add(grid);

    // Neon skyscrapers with lit procedural window facade textures
    const facadeCyan = getSkyscraperFacadeTexture('#00f5ff');
    const facadeMag = getSkyscraperFacadeTexture('#ec4899');
    const bMatCyan = new THREE.MeshStandardMaterial({
      map: facadeCyan.map,
      emissive: '#ffffff',
      emissiveMap: facadeCyan.emissiveMap ?? null,
      emissiveIntensity: 0.9,
      bumpMap: facadeCyan.bumpMap,
      bumpScale: 0.08,
      roughness: 0.35,
      metalness: 0.55,
    });
    const bMatMag = new THREE.MeshStandardMaterial({
      map: facadeMag.map,
      emissive: '#ffffff',
      emissiveMap: facadeMag.emissiveMap ?? null,
      emissiveIntensity: 0.9,
      bumpMap: facadeMag.bumpMap,
      bumpScale: 0.08,
      roughness: 0.35,
      metalness: 0.55,
    });
    const winCyan = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
    const winMag = new THREE.MeshBasicMaterial({ color: 0xec4899 });
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const dist = 340 + (i % 4) * 55;
      const w = 22 + (i % 5) * 8;
      const h = 95 + (i % 7) * 28;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), i % 2 === 0 ? bMatCyan : bMatMag);
      tower.position.set(Math.cos(ang) * dist + 120, h / 2 - 40, Math.sin(ang) * dist);
      group.add(tower);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 3.2, w + 1.4), i % 2 === 0 ? winCyan : winMag);
      trim.position.set(tower.position.x, tower.position.y + h * 0.42, tower.position.z);
      group.add(trim);
    }
  } else if (theme === 'magma') {
    // Glowing scrolling cracked magma sea
    const lavaPbr = getLavaTextures();
    animatedTextures.push(lavaPbr.map);
    const lava = new THREE.Mesh(
      new THREE.PlaneGeometry(1800, 1800),
      new THREE.MeshStandardMaterial({
        map: lavaPbr.map,
        emissive: '#ff6b00',
        emissiveMap: lavaPbr.emissiveMap ?? lavaPbr.map,
        emissiveIntensity: 0.95,
        bumpMap: lavaPbr.bumpMap,
        bumpScale: 0.25,
        roughness: 0.7,
      })
    );
    lava.rotation.x = -Math.PI / 2;
    lava.position.y = -22;
    group.add(lava);

    // Volcanic mountains around perimeter
    const rockMat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.92 });
    const glowMat = new THREE.MeshBasicMaterial({ color: '#ff5500' });
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2;
      const dist = 360 + (i % 3) * 70;
      const h = 90 + (i % 5) * 28;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(55 + (i % 4) * 14, h, 7), rockMat);
      cone.position.set(Math.cos(ang) * dist + 120, h / 2 - 22, Math.sin(ang) * dist);
      group.add(cone);

      if (i % 3 === 0) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(12, 16, 6, 8), glowMat);
        cap.position.set(cone.position.x, h - 22, cone.position.z);
        group.add(cap);
      }
    }
  } else {
    // Starlight Rainbow: Deep space starfield + ringed planets
    const starCount = 1400;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 420 + Math.random() * 440;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta) + 120;
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: true }));
    group.add(stars);

    // Giant ringed planet
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(68, 24, 18),
      new THREE.MeshStandardMaterial({ color: '#6366f1', emissive: '#4f46e5', emissiveIntensity: 0.35, roughness: 0.4 })
    );
    planet.position.set(-280, 120, 260);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(88, 126, 36),
      new THREE.MeshBasicMaterial({ color: '#f472b6', side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    ring.rotation.x = Math.PI / 2.3;
    ring.rotation.y = 0.3;
    planet.add(ring);
    group.add(planet);

    // Second warm planet
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(42, 20, 16),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.4, roughness: 0.5 })
    );
    moon.position.set(520, 110, -260);
    group.add(moon);
  }
}

function makeChevronBoardTexture(color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(22, 6);
  ctx.lineTo(78, 6);
  ctx.lineTo(114, 32);
  ctx.lineTo(78, 58);
  ctx.lineTo(22, 58);
  ctx.lineTo(58, 32);
  ctx.closePath();
  ctx.fill();
  return new THREE.CanvasTexture(c);
}

function addRacingSightlines(group: THREE.Group, spline: TrackSpline): void {
  const theme = spline.track.theme;

  // 1. Sharp-turn directional chevron signs on outside edge for crisp racing readability
  const chevColor = theme === 'neon' ? '#00f5ff' : theme === 'magma' ? '#ff7b00' : theme === 'rainbow' ? '#f472b6' : '#facc15';
  const chevTex = makeChevronBoardTexture(chevColor);
  const chevMat = new THREE.MeshBasicMaterial({ map: chevTex, side: THREE.DoubleSide });
  const chevGeo = new THREE.PlaneGeometry(4.2, 2.1);

  for (let i = 0; i < spline.sampleCount; i += 10) {
    const sm = spline.samples[i];
    // Never place chevrons on the start/finish grandstand straightaway
    if (sm.s < 0.08 || sm.s > 0.92) continue;
    if (Math.abs(sm.curvature) < 0.085) continue;
    // Place on the outside of the corner!
    const outsideSign = sm.curvature > 0 ? -1 : 1;
    const pos = sm.pos.clone()
      .addScaledVector(sm.left, outsideSign * (sm.halfWidth + 2.6))
      .addScaledVector(sm.up, 2.6);
    const board = new THREE.Mesh(chevGeo, chevMat);
    board.position.copy(pos);
    const basis = new THREE.Matrix4().makeBasis(sm.left, sm.up, sm.forward);
    board.quaternion.setFromRotationMatrix(basis);
    // Point arrow slightly inward toward road
    board.rotateY(Math.PI + outsideSign * 0.25);
    group.add(board);
  }

  // 2. Spectator Grandstands flanking the Start/Finish straight
  const st = spline.sampleAtS(0);
  const stBasis = new THREE.Matrix4().makeBasis(st.left, st.up, st.forward);
  const standColor = theme === 'neon' ? '#1e1b4b' : theme === 'magma' ? '#292524' : '#334155';
  const roofColor = spline.track.accentColor;
  const standMat = new THREE.MeshStandardMaterial({ color: standColor, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofColor,
    emissive: theme === 'neon' || theme === 'rainbow' ? roofColor : '#000000',
    emissiveIntensity: theme === 'neon' || theme === 'rainbow' ? 0.45 : 0,
    roughness: 0.35,
  });

  if (theme !== 'rainbow') {
    for (const side of [-1, 1]) {
      const stand = new THREE.Group();
      stand.position.copy(st.pos).addScaledVector(st.left, side * (st.halfWidth + 11));
      stand.quaternion.setFromRotationMatrix(stBasis);
      const base = new THREE.Mesh(new THREE.BoxGeometry(8, 7, 38), standMat);
      base.position.y = 3.5;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(11, 1.2, 42), roofMat);
      roof.position.y = 11.5;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(6, 2.5, 36), roofMat);
      tier.position.set(-side * 1.5, 6.2, 0);
      stand.add(base, roof, tier);
      group.add(stand);
    }
  }

  // 3. Themed Overhead Arches around the circuit (landmarks & depth perception!)
  const archPositions = [0.22, 0.50, 0.76];
  const archColors = theme === 'rainbow'
    ? [0x00f5ff, 0xf472b6, 0xfde047]
    : theme === 'neon'
      ? [0x00f5ff, 0xec4899, 0xa855f7]
      : theme === 'magma'
        ? [0xff5500, 0xf97316, 0xfbbf24]
        : [0xfacc15, 0xef4444, 0x22c55e];

  archPositions.forEach((sVal, idx) => {
    const sm = spline.sampleAtS(sVal);
    const basis = new THREE.Matrix4().makeBasis(sm.left, sm.up, sm.forward);
    const arch = new THREE.Group();
    arch.position.copy(sm.pos);
    arch.quaternion.setFromRotationMatrix(basis);

    const torusMat = new THREE.MeshStandardMaterial({
      color: archColors[idx % archColors.length],
      emissive: archColors[idx % archColors.length],
      emissiveIntensity: theme === 'sunburst' ? 0.18 : 0.75,
      roughness: 0.3,
      metalness: 0.5,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(sm.halfWidth + 2.2, 0.85, 8, 32, Math.PI), torusMat);
    ring.position.y = 0.5;
    arch.add(ring);
    group.add(arch);
  });
}
