import * as THREE from 'three';
import {
  applyWindShader,
  getHexGlassTexture,
  getSkyscraperFacadeTexture,
  getSoccarBallTextures,
  getStadiumTurfTextures,
  updateWindTime,
} from './MaterialLibrary';

export const ARENA_HALF_W = 52;
export const ARENA_HALF_L = 76;
export const ARENA_HEIGHT = 42;
export const GOAL_HALF_W = 16;
export const GOAL_H = 12.5;
export const GOAL_DEPTH = 13;
export const CORNER_BEVEL = 16;
export const BALL_RADIUS = 4.4;

export type ArenaThemeId =
  | 'cyber_dome'
  | 'sunset_bowl'
  | 'alpine_arena'
  | 'volcano_colosseum'
  | 'orbital_station'
  | 'ocean_reef';

export interface ArenaThemeDef {
  id: ArenaThemeId;
  name: string;
  icon: string;
  subtitle: string;
  skyTop: string;
  skyMid: string;
  skyBot: string;
  fogColor: string;
  hemiSky: number;
  hemiGround: number;
  sunColor: number;
  sunInt: number;
  railBlue: number;
  railOrange: number;
  apronColor: string;
}

export const ARENA_THEMES: readonly ArenaThemeDef[] = [
  {
    id: 'cyber_dome',
    name: 'Cyber Neon Dome',
    icon: '🌃',
    subtitle: 'Midnight skyscrapers & LED glass dome',
    skyTop: '#020617',
    skyMid: '#0f172a',
    skyBot: '#1e3a8a',
    fogColor: '#0b132b',
    hemiSky: 0xdbeafe,
    hemiGround: 0x166534,
    sunColor: 0xfffbeb,
    sunInt: 2.0,
    railBlue: 0x38bdf8,
    railOrange: 0xfb923c,
    apronColor: '#0f172a',
  },
  {
    id: 'sunset_bowl',
    name: 'Golden Sunset Bowl',
    icon: '🌅',
    subtitle: 'Championship open-air golden hour stadium',
    skyTop: '#1e3a8a',
    skyMid: '#f97316',
    skyBot: '#fde047',
    fogColor: '#7c2d12',
    hemiSky: 0xfef3c7,
    hemiGround: 0x15803d,
    sunColor: 0xffedd5,
    sunInt: 2.45,
    railBlue: 0x0ea5e9,
    railOrange: 0xf97316,
    apronColor: '#334155',
  },
  {
    id: 'alpine_arena',
    name: 'Alpine Frost Peak',
    icon: '🏔',
    subtitle: 'Glaciated peaks & crisp mountain daylight',
    skyTop: '#0c4a6e',
    skyMid: '#38bdf8',
    skyBot: '#e0f2fe',
    fogColor: '#bae6fd',
    hemiSky: 0xf0f9ff,
    hemiGround: 0x64748b,
    sunColor: 0xffffff,
    sunInt: 2.35,
    railBlue: 0x0284c7,
    railOrange: 0xfb923c,
    apronColor: '#e2e8f0',
  },
  {
    id: 'volcano_colosseum',
    name: 'Volcano Colosseum',
    icon: '🌋',
    subtitle: 'Obsidian cauldron ringed by molten lava',
    skyTop: '#1f0707',
    skyMid: '#7c2d12',
    skyBot: '#ea580c',
    fogColor: '#450a0a',
    hemiSky: 0xfdba74,
    hemiGround: 0x451a03,
    sunColor: 0xffedd5,
    sunInt: 2.1,
    railBlue: 0x22d3ee,
    railOrange: 0xff5500,
    apronColor: '#1c1917',
  },
  {
    id: 'orbital_station',
    name: 'Orbital Star Arena',
    icon: '🚀',
    subtitle: 'Deep-space ring station & ringed gas giant',
    skyTop: '#02010a',
    skyMid: '#0f172a',
    skyBot: '#312e81',
    fogColor: '#090720',
    hemiSky: 0xc4b5fd,
    hemiGround: 0x1e293b,
    sunColor: 0xfde68a,
    sunInt: 2.15,
    railBlue: 0x38bdf8,
    railOrange: 0xf472b6,
    apronColor: '#0f172a',
  },
  {
    id: 'ocean_reef',
    name: 'Abyssal Reef Dome',
    icon: '🐠',
    subtitle: 'Submerged glass dome with glowing coral & sunbeams',
    skyTop: '#042f2e',
    skyMid: '#0e7490',
    skyBot: '#38bdf8',
    fogColor: '#0c4a6e',
    hemiSky: 0x67e8f9,
    hemiGround: 0x134e4a,
    sunColor: 0xa5f3fc,
    sunInt: 2.0,
    railBlue: 0x22d3ee,
    railOrange: 0xfb7185,
    apronColor: '#0f4c5c',
  },
];

export function getArenaTheme(id?: string): ArenaThemeDef {
  return ARENA_THEMES.find((t) => t.id === id) ?? ARENA_THEMES[0];
}

export interface BoostPad {
  id: number;
  pos: THREE.Vector3;
  isFull: boolean;
  active: boolean;
  respawnTimer: number;
  mesh: THREE.Group;
}

export interface BuiltArena {
  group: THREE.Group;
  theme: ArenaThemeDef;
  ballMesh: THREE.Mesh;
  ballRing: THREE.Mesh;
  ballShadow: THREE.Mesh;
  boostPads: BoostPad[];
  update: (time: number, dt: number) => void;
  setBallTeamColor: (colorHex: number) => void;
  dispose: () => void;
}

export function buildArenaScene(themeId: ArenaThemeId = 'cyber_dome'): BuiltArena {
  const theme = getArenaTheme(themeId);
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Theme sky dome
  const skyC = document.createElement('canvas');
  skyC.width = 32;
  skyC.height = 256;
  const sctx = skyC.getContext('2d')!;
  const sg = sctx.createLinearGradient(0, 0, 0, 256);
  sg.addColorStop(0, theme.skyTop);
  sg.addColorStop(0.5, theme.skyMid);
  sg.addColorStop(1, theme.skyBot);
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 32, 256);
  const skyTex = new THREE.CanvasTexture(skyC);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(520, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  group.add(sky);
  disposables.push(skyTex);

  // Outer stadium apron floor
  const outer = new THREE.Mesh(
    new THREE.PlaneGeometry(680, 680),
    new THREE.MeshStandardMaterial({ color: theme.apronColor, roughness: 0.9 })
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.25;
  group.add(outer);

  // Photoreal 1024px mowed championship turf pitch
  const turf = getStadiumTurfTextures();
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_HALF_W * 2, ARENA_HALF_L * 2),
    new THREE.MeshStandardMaterial({
      map: turf.map,
      bumpMap: turf.bumpMap,
      bumpScale: 0.1,
      roughnessMap: turf.roughnessMap ?? null,
      roughness: 0.86,
      metalness: 0.03,
    })
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  group.add(pitch);

  // Team glow goal lines
  const blueLineMat = new THREE.MeshBasicMaterial({ color: theme.railBlue });
  const orangeLineMat = new THREE.MeshBasicMaterial({ color: theme.railOrange });
  const blueLine = new THREE.Mesh(new THREE.BoxGeometry(GOAL_HALF_W * 2, 0.14, 0.7), blueLineMat);
  blueLine.position.set(0, 0.05, -ARENA_HALF_L);
  const orangeLine = new THREE.Mesh(new THREE.BoxGeometry(GOAL_HALF_W * 2, 0.14, 0.7), orangeLineMat);
  orangeLine.position.set(0, 0.05, ARENA_HALF_L);
  group.add(blueLine, orangeLine);

  // Hex-glass dome walls + bright perimeter rails
  const hexTex = getHexGlassTexture();
  const glassMat = new THREE.MeshStandardMaterial({
    color: theme.id === 'volcano_colosseum' ? '#fed7aa' : '#bae6fd',
    map: hexTex,
    transparent: true,
    opacity: theme.id === 'sunset_bowl' || theme.id === 'alpine_arena' ? 0.18 : 0.24,
    roughness: 0.12,
    metalness: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const solidTrimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.74 });

  const addWall = (w: number, h: number, x: number, y: number, z: number, ry: number, railColor: number) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = ry;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    wg.add(panel);

    const baseRail = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, 1.0), solidTrimMat);
    baseRail.position.y = -h * 0.5 + 0.7;
    wg.add(baseRail);

    const neon = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.48, 1.15),
      new THREE.MeshBasicMaterial({ color: railColor })
    );
    neon.position.y = -h * 0.5 + 1.65;
    wg.add(neon);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 1.1), solidTrimMat);
    topRail.position.y = h * 0.5;
    wg.add(topRail);

    group.add(wg);
  };

  // Side walls (X = ±HALF_W)
  const sideLen = ARENA_HALF_L * 2 - CORNER_BEVEL * 2;
  addWall(sideLen, ARENA_HEIGHT, -ARENA_HALF_W, ARENA_HEIGHT * 0.5, 0, Math.PI / 2, theme.railBlue);
  addWall(sideLen, ARENA_HEIGHT, ARENA_HALF_W, ARENA_HEIGHT * 0.5, 0, -Math.PI / 2, theme.railOrange);

  // Back walls split around each goal opening
  const segW = ARENA_HALF_W - GOAL_HALF_W - CORNER_BEVEL;
  const segOffsetX = GOAL_HALF_W + segW * 0.5;
  addWall(segW, ARENA_HEIGHT, -segOffsetX, ARENA_HEIGHT * 0.5, -ARENA_HALF_L, 0, theme.railBlue);
  addWall(segW, ARENA_HEIGHT, segOffsetX, ARENA_HEIGHT * 0.5, -ARENA_HALF_L, 0, theme.railBlue);
  addWall(GOAL_HALF_W * 2, ARENA_HEIGHT - GOAL_H, 0, GOAL_H + (ARENA_HEIGHT - GOAL_H) * 0.5, -ARENA_HALF_L, 0, theme.railBlue);

  addWall(segW, ARENA_HEIGHT, -segOffsetX, ARENA_HEIGHT * 0.5, ARENA_HALF_L, Math.PI, theme.railOrange);
  addWall(segW, ARENA_HEIGHT, segOffsetX, ARENA_HEIGHT * 0.5, ARENA_HALF_L, Math.PI, theme.railOrange);
  addWall(GOAL_HALF_W * 2, ARENA_HEIGHT - GOAL_H, 0, GOAL_H + (ARENA_HEIGHT - GOAL_H) * 0.5, ARENA_HALF_L, Math.PI, theme.railOrange);

  // 45° beveled corner walls (hermetic containment matches physics clamp!)
  const diagLen = Math.hypot(CORNER_BEVEL, CORNER_BEVEL);
  const corners: Array<[number, number, number, number]> = [
    [-ARENA_HALF_W + CORNER_BEVEL * 0.5, -ARENA_HALF_L + CORNER_BEVEL * 0.5, Math.PI / 4, theme.railBlue],
    [ARENA_HALF_W - CORNER_BEVEL * 0.5, -ARENA_HALF_L + CORNER_BEVEL * 0.5, -Math.PI / 4, theme.railBlue],
    [-ARENA_HALF_W + CORNER_BEVEL * 0.5, ARENA_HALF_L - CORNER_BEVEL * 0.5, (3 * Math.PI) / 4, theme.railOrange],
    [ARENA_HALF_W - CORNER_BEVEL * 0.5, ARENA_HALF_L - CORNER_BEVEL * 0.5, -(3 * Math.PI) / 4, theme.railOrange],
  ];
  for (const [cx, cz, ry, col] of corners) {
    addWall(diagLen + 0.8, ARENA_HEIGHT, cx, ARENA_HEIGHT * 0.5, cz, ry, col);
  }

  // Translucent ceiling hex-glass roof
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_HALF_W * 2, ARENA_HALF_L * 2),
    glassMat
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ARENA_HEIGHT;
  group.add(ceiling);

  // Multi-tier exterior stadium seating bowl + GPU-instanced cheering spectators + wind pennant flags!
  const standMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.78 });
  const specGeo = new THREE.CylinderGeometry(0.65, 0.75, 2.2, 6);
  const specMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
  const specCount = 168;
  const spectators = new THREE.InstancedMesh(specGeo, specMat, specCount);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const specColors = [0x38bdf8, 0xfb923c, 0xfacc15, 0x22c55e, 0xf472b6, 0xe2e8f0];
  let sIdx = 0;

  for (const side of [-1, 1]) {
    const sx = side * (ARENA_HALF_W + 14);
    const bowl = new THREE.Mesh(new THREE.BoxGeometry(16, 18, ARENA_HALF_L * 1.8), standMat);
    bowl.position.set(sx, 8, 0);
    group.add(bowl);

    // Roof overhang + wind-blown stadium pennants
    const roof = new THREE.Mesh(new THREE.BoxGeometry(20, 1.4, ARENA_HALF_L * 1.84), solidTrimMat);
    roof.position.set(sx - side * 2, 24, 0);
    group.add(roof);

    const flagGeo = new THREE.PlaneGeometry(4.2, 2.4, 2, 1);
    const fCol = side < 0 ? theme.railBlue : theme.railOrange;
    const flagMat = new THREE.MeshStandardMaterial({ color: fCol, emissive: fCol, emissiveIntensity: 0.35, side: THREE.DoubleSide });
    applyWindShader(flagMat, 0.45, 4.0, 0.45);
    for (let f = -3; f <= 3; f++) {
      const fz = f * 18;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 9, 6), solidTrimMat);
      pole.position.set(sx, 29, fz);
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(sx + 2.1, 32.2, fz);
      group.add(pole, flag);
    }

    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 28 && sIdx < specCount; k++) {
        const z = -ARENA_HALF_L * 0.8 + (k / 27) * ARENA_HALF_L * 1.6;
        dummy.position.set(sx - side * (9.2 - row * 1.8), 11 + row * 2.8, z);
        dummy.rotation.set(0, side * Math.PI * 0.5, 0);
        dummy.scale.setScalar(0.95 + ((k * 7 + row) % 3) * 0.14);
        dummy.updateMatrix();
        spectators.setMatrixAt(sIdx, dummy.matrix);
        cTmp.setHex(specColors[(k + row * 2 + (side > 0 ? 1 : 0)) % specColors.length]);
        spectators.setColorAt(sIdx, cTmp);
        sIdx++;
      }
    }
  }
  spectators.instanceMatrix.needsUpdate = true;
  if (spectators.instanceColor) spectators.instanceColor.needsUpdate = true;
  group.add(spectators);
  disposables.push(specGeo, specMat, standMat);

  // Theme-specific exterior skyline / landmarks
  if (theme.id === 'cyber_dome') {
    const facC = getSkyscraperFacadeTexture('#00f5ff');
    const facM = getSkyscraperFacadeTexture('#ec4899');
    const mC = new THREE.MeshStandardMaterial({ map: facC.map, emissive: '#ffffff', emissiveMap: facC.emissiveMap ?? null, emissiveIntensity: 0.75 });
    const mM = new THREE.MeshStandardMaterial({ map: facM.map, emissive: '#ffffff', emissiveMap: facM.emissiveMap ?? null, emissiveIntensity: 0.75 });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const dist = 165 + (i % 3) * 35;
      const h = 85 + (i % 5) * 28;
      const b = new THREE.Mesh(new THREE.BoxGeometry(24, h, 24), i % 2 === 0 ? mC : mM);
      b.position.set(Math.cos(a) * dist, h * 0.5 - 2, Math.sin(a) * dist);
      group.add(b);
    }
  } else if (theme.id === 'alpine_arena') {
    const rock = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const dist = 185 + (i % 3) * 32;
      const h = 95 + (i % 4) * 30;
      const mt = new THREE.Mesh(new THREE.ConeGeometry(46, h, 7), rock);
      mt.position.set(Math.cos(a) * dist, h * 0.5 - 4, Math.sin(a) * dist);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(22, h * 0.4, 7), capMat);
      cap.position.set(Math.cos(a) * dist, h * 0.8 - 4, Math.sin(a) * dist);
      group.add(mt, cap);
    }
  } else if (theme.id === 'volcano_colosseum') {
    const obs = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.9 });
    const lava = new THREE.MeshBasicMaterial({ color: 0xff5500 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(110, 260, 32), lava);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.2;
    group.add(ring);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const h = 90 + (i % 4) * 28;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(42, h, 7), obs);
      cone.position.set(Math.cos(a) * 195, h * 0.5 - 4, Math.sin(a) * 195);
      group.add(cone);
    }
  } else if (theme.id === 'orbital_station') {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(72, 24, 20),
      new THREE.MeshStandardMaterial({ color: '#4f46e5', emissive: '#312e81', emissiveIntensity: 0.5, roughness: 0.4 })
    );
    planet.position.set(-180, 95, -220);
    const pr = new THREE.Mesh(
      new THREE.RingGeometry(95, 138, 42),
      new THREE.MeshBasicMaterial({ color: 0xf472b6, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    pr.rotation.x = Math.PI / 2.2;
    planet.add(pr);
    group.add(planet);
    // Starfield
    const sp = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const r = 240 + Math.random() * 200;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      sp[i * 3] = r * Math.sin(ph) * Math.cos(th);
      sp[i * 3 + 1] = r * Math.cos(ph);
      sp[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const sgGeo = new THREE.BufferGeometry();
    sgGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    group.add(new THREE.Points(sgGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.8 })));
  } else if (theme.id === 'ocean_reef') {
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(8, 26, 160, 12, 1, true), beamMat);
      beam.position.set(Math.cos(a) * 145, 70, Math.sin(a) * 145);
      beam.rotation.z = 0.14;
      group.add(beam);
    }
  } else {
    // Sunset bowl golden arch halo
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(52, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    sunDisc.position.set(0, 56, -340);
    group.add(sunDisc);
  }

  // Recessed Team Goals (Blue = -Z, Orange = +Z)
  const buildGoal = (isOrange: boolean) => {
    const zSign = isOrange ? 1 : -1;
    const col = isOrange ? theme.railOrange : theme.railBlue;
    const gg = new THREE.Group();
    const backZ = zSign * (ARENA_HALF_L + GOAL_DEPTH);
    const frameMat = new THREE.MeshBasicMaterial({ color: col });
    const netMat = new THREE.MeshBasicMaterial({
      color: col,
      wireframe: true,
      transparent: true,
      opacity: 0.52,
    });

    const postGeo = new THREE.BoxGeometry(1.1, GOAL_H + 0.6, 1.1);
    const pL = new THREE.Mesh(postGeo, frameMat);
    pL.position.set(-GOAL_HALF_W, GOAL_H * 0.5, zSign * ARENA_HALF_L);
    const pR = pL.clone();
    pR.position.x = GOAL_HALF_W;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(GOAL_HALF_W * 2 + 1.1, 1.1, 1.1), frameMat);
    bar.position.set(0, GOAL_H, zSign * ARENA_HALF_L);
    gg.add(pL, pR, bar);

    const gFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_DEPTH),
      new THREE.MeshStandardMaterial({ color: isOrange ? '#431407' : '#082f49', roughness: 0.6 })
    );
    gFloor.rotation.x = -Math.PI / 2;
    gFloor.position.set(0, 0.02, zSign * (ARENA_HALF_L + GOAL_DEPTH * 0.5));
    gg.add(gFloor);

    const backNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_H, 10, 6), netMat);
    backNet.position.set(0, GOAL_H * 0.5, backZ);
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_DEPTH, 10, 5), netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, GOAL_H, zSign * (ARENA_HALF_L + GOAL_DEPTH * 0.5));
    const sideNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_H, 5, 6);
    const sL = new THREE.Mesh(sideNetGeo, netMat);
    sL.rotation.y = Math.PI / 2;
    sL.position.set(-GOAL_HALF_W, GOAL_H * 0.5, zSign * (ARENA_HALF_L + GOAL_DEPTH * 0.5));
    const sR = sL.clone();
    sR.position.x = GOAL_HALF_W;
    gg.add(backNet, topNet, sL, sR);

    group.add(gg);
  };
  buildGoal(false);
  buildGoal(true);

  // Exterior stadium floodlight towers
  const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.7 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tower = new THREE.Group();
      tower.position.set(sx * (ARENA_HALF_W + 14), 0, sz * (ARENA_HALF_L - 8));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 56, 8), poleMat);
      pole.position.y = 28;
      const head = new THREE.Mesh(new THREE.BoxGeometry(10, 5, 2.2), lampMat);
      head.position.y = 56;
      head.lookAt(0, 0, 0);
      tower.add(pole, head);
      group.add(tower);
    }
  }

  // Boost Pickups: 6 Large Full-Boost Orbs (100%) + 12 Small Boost Pads (+15%)
  const boostPads: BoostPad[] = [];
  let padId = 0;

  const fullPositions: Array<[number, number]> = [
    [-40, -60], [40, -60],
    [-46, 0], [46, 0],
    [-40, 60], [40, 60],
  ];
  const orbMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 1.4,
    roughness: 0.15,
    metalness: 0.4,
  });
  const basePlateMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.7 });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide });

  for (const [bx, bz] of fullPositions) {
    const g = new THREE.Group();
    g.position.set(bx, 0, bz);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.35, 16), basePlateMat);
    plate.position.y = 0.17;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(1.45, 14, 12), orbMat);
    orb.position.y = 2.3;
    orb.name = 'orb';
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.14, 8, 22), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.42;
    g.add(plate, orb, ring);
    group.add(g);
    boostPads.push({ id: padId++, pos: new THREE.Vector3(bx, 1.5, bz), isFull: true, active: true, respawnTimer: 0, mesh: g });
  }

  const smallPositions: Array<[number, number]> = [
    [0, -48], [-18, -36], [18, -36], [-24, -18], [24, -18], [0, -24],
    [0, 24], [-24, 18], [24, 18], [-18, 36], [18, 36], [0, 48],
  ];
  for (const [sx, sz] of smallPositions) {
    const g = new THREE.Group();
    g.position.set(sx, 0, sz);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.4, 0.2, 12), basePlateMat);
    plate.position.y = 0.1;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), orbMat);
    dot.position.y = 0.9;
    dot.name = 'orb';
    g.add(plate, dot);
    group.add(g);
    boostPads.push({ id: padId++, pos: new THREE.Vector3(sx, 0.8, sz), isFull: false, active: true, respawnTimer: 0, mesh: g });
  }

  // Photoreal 32-Panel Stitched Leather Match Soccer Ball!
  const ballPbr = getSoccarBallTextures();
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 36, 28),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: ballPbr.map,
      bumpMap: ballPbr.bumpMap,
      bumpScale: 0.16,
      roughnessMap: ballPbr.roughnessMap ?? null,
      roughness: 0.34,
      metalness: 0.18,
      clearcoat: 0.92,
      clearcoatRoughness: 0.14,
    })
  );
  ballMesh.position.set(0, BALL_RADIUS, 0);
  ballMesh.castShadow = true;
  group.add(ballMesh);

  const ballRingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const ballRing = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.1, 32), ballRingMat);
  ballRing.rotation.x = -Math.PI / 2;
  ballRing.position.set(0, 0.08, 0);
  group.add(ballRing);

  const ballShadow = new THREE.Mesh(
    new THREE.CircleGeometry(BALL_RADIUS * 0.95, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.44, depthWrite: false })
  );
  ballShadow.rotation.x = -Math.PI / 2;
  ballShadow.position.set(0, 0.06, 0);
  group.add(ballShadow);

  const setBallTeamColor = (colorHex: number) => {
    ballRingMat.color.setHex(colorHex);
  };

  const update = (time: number, dt: number) => {
    updateWindTime(time);
    for (const pad of boostPads) {
      const orb = pad.mesh.getObjectByName('orb');
      if (!pad.active) {
        pad.respawnTimer -= dt;
        if (pad.respawnTimer <= 0) {
          pad.active = true;
          if (orb) orb.visible = true;
        }
        continue;
      }
      if (orb) {
        orb.visible = true;
        orb.position.y = (pad.isFull ? 2.3 : 0.9) + Math.sin(time * 4 + pad.id) * (pad.isFull ? 0.35 : 0.14);
        orb.rotation.y = time * 2.5 + pad.id;
      }
    }
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return { group, theme, ballMesh, ballRing, ballShadow, boostPads, update, setBallTeamColor, dispose };
}
