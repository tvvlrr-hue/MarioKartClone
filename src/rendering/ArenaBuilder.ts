import * as THREE from 'three';
import {
  applyWindShader,
  getHexGlassTexture,
  getSkyscraperFacadeTexture,
  getSoccarBallTextures,
  getStadiumAdRibbonTexture,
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
export const WALL_CURVE_R = 8.0;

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
  ballMat: THREE.MeshPhysicalMaterial;
  ballRing: THREE.Mesh;
  ballShadow: THREE.Mesh;
  boostPads: BoostPad[];
  update: (time: number, dt: number) => void;
  setBallTeamColor: (colorHex: number) => void;
  updateScoreboard: (blue: number, orange: number, clockText: string) => void;
  triggerGoalFlash: (colorHex: number) => void;
  dispose: () => void;
}

/**
 * Builds a sleek quarter-pipe curved floor-to-wall ramp along X in [-len/2, +len/2].
 * At z = -radius -> y = 0 (floor edge); curves smoothly up to z = 0 -> y = radius (wall face).
 * Normals face toward the interior (-Z / +Y).
 */
function buildQuarterPipeRamp(length: number, radius: number, segments = 8): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const halfL = length * 0.5;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * (Math.PI * 0.5);
    // Curve tangent starts horizontal at (-radius, 0) and ends vertical at (0, radius)
    const y = radius * (1 - Math.cos(angle));
    const z = -radius + radius * Math.sin(angle);

    positions.push(-halfL, y, z);
    uvs.push(0, t);
    positions.push(halfL, y, z);
    uvs.push(length / 16, t);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildArenaScene(themeId: ArenaThemeId = 'cyber_dome'): BuiltArena {
  const theme = getArenaTheme(themeId);
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const isDaylight = theme.id === 'sunset_bowl' || theme.id === 'alpine_arena';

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
    new THREE.SphereGeometry(540, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  group.add(sky);
  disposables.push(skyTex);

  // Outer stadium apron floor
  const outer = new THREE.Mesh(
    new THREE.PlaneGeometry(760, 760),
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
      roughness: 0.84,
      metalness: 0.04,
    })
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  group.add(pitch);

  // Team glow goal lines
  const blueLineMat = new THREE.MeshStandardMaterial({ color: theme.railBlue, emissive: theme.railBlue, emissiveIntensity: 1.5 });
  const orangeLineMat = new THREE.MeshStandardMaterial({ color: theme.railOrange, emissive: theme.railOrange, emissiveIntensity: 1.5 });
  const blueLine = new THREE.Mesh(new THREE.BoxGeometry(GOAL_HALF_W * 2, 0.14, 0.72), blueLineMat);
  blueLine.position.set(0, 0.05, -ARENA_HALF_L);
  const orangeLine = new THREE.Mesh(new THREE.BoxGeometry(GOAL_HALF_W * 2, 0.14, 0.72), orangeLineMat);
  orangeLine.position.set(0, 0.05, ARENA_HALF_L);
  group.add(blueLine, orangeLine);

  // Crystal-clear hex-glass dome walls + dark brushed steel curved quarter-pipe ramps!
  const hexTex = getHexGlassTexture();
  const glassMat = new THREE.MeshStandardMaterial({
    color: theme.id === 'volcano_colosseum' ? '#fed7aa' : '#e0f2fe',
    map: hexTex,
    transparent: true,
    opacity: isDaylight ? 0.11 : 0.16,
    roughness: 0.08,
    metalness: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const solidTrimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.34, metalness: 0.78 });
  const rampMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.32,
    metalness: 0.68,
    side: THREE.DoubleSide,
  });
  disposables.push(glassMat, solidTrimMat, rampMat);

  const addWall = (
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    ry: number,
    railColor: number,
    withRamp = true
  ) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = ry;

    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    wg.add(panel);

    const baseRail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 1.0), solidTrimMat);
    baseRail.position.y = -h * 0.5 + 0.45;
    wg.add(baseRail);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.95, 1.25), solidTrimMat);
    topRail.position.y = h * 0.5;
    wg.add(topRail);

    if (withRamp) {
      const rampGeo = buildQuarterPipeRamp(w, WALL_CURVE_R, 8);
      disposables.push(rampGeo);
      const ramp = new THREE.Mesh(rampGeo, rampMat);
      // Local +Z faces outward from the arena on ry=0 at -Z? Wait: align ramp inside!
      // For the -Z wall (ry=0), interior is +Z, so rotate Y by PI so ramp sits at +Z curving up to wall.
      ramp.rotation.y = Math.PI;
      ramp.position.y = -h * 0.5 + 0.02;
      ramp.receiveShadow = true;
      wg.add(ramp);

      // Glowing turf-to-wall LED trim along top of curved ramp
      const rampLed = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.42, 0.48),
        new THREE.MeshStandardMaterial({ color: railColor, emissive: railColor, emissiveIntensity: 1.75 })
      );
      rampLed.position.set(0, -h * 0.5 + WALL_CURVE_R + 0.08, 0.28);
      wg.add(rampLed);
    } else {
      const neon = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.44, 0.9),
        new THREE.MeshStandardMaterial({ color: railColor, emissive: railColor, emissiveIntensity: 1.65 })
      );
      neon.position.y = -h * 0.5 + 0.4;
      wg.add(neon);
    }

    // Subtle vertical glass mullion stanchions every ~26 units
    const posts = Math.max(1, Math.floor(w / 26));
    for (let i = 1; i < posts; i++) {
      const px = -w * 0.5 + (i / posts) * w;
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.42, h, 0.52), solidTrimMat);
      mullion.position.set(px, 0, -0.2);
      wg.add(mullion);
    }

    group.add(wg);
  };

  // Side walls (X = ±HALF_W)
  const sideLen = ARENA_HALF_L * 2 - CORNER_BEVEL * 2;
  addWall(sideLen, ARENA_HEIGHT, -ARENA_HALF_W, ARENA_HEIGHT * 0.5, 0, Math.PI / 2, theme.railBlue, true);
  addWall(sideLen, ARENA_HEIGHT, ARENA_HALF_W, ARENA_HEIGHT * 0.5, 0, -Math.PI / 2, theme.railOrange, true);

  // Back walls split around each goal opening (ramps ONLY on the outer wing walls — never blocking goals!)
  const segW = ARENA_HALF_W - GOAL_HALF_W - CORNER_BEVEL;
  const segOffsetX = GOAL_HALF_W + segW * 0.5;
  addWall(segW, ARENA_HEIGHT, -segOffsetX, ARENA_HEIGHT * 0.5, -ARENA_HALF_L, 0, theme.railBlue, true);
  addWall(segW, ARENA_HEIGHT, segOffsetX, ARENA_HEIGHT * 0.5, -ARENA_HALF_L, 0, theme.railBlue, true);
  addWall(GOAL_HALF_W * 2, ARENA_HEIGHT - GOAL_H, 0, GOAL_H + (ARENA_HEIGHT - GOAL_H) * 0.5, -ARENA_HALF_L, 0, theme.railBlue, false);

  addWall(segW, ARENA_HEIGHT, -segOffsetX, ARENA_HEIGHT * 0.5, ARENA_HALF_L, Math.PI, theme.railOrange, true);
  addWall(segW, ARENA_HEIGHT, segOffsetX, ARENA_HEIGHT * 0.5, ARENA_HALF_L, Math.PI, theme.railOrange, true);
  addWall(GOAL_HALF_W * 2, ARENA_HEIGHT - GOAL_H, 0, GOAL_H + (ARENA_HEIGHT - GOAL_H) * 0.5, ARENA_HALF_L, Math.PI, theme.railOrange, false);

  // 45° beveled corner walls + matching curved quarter-pipe ramps
  const diagLen = Math.hypot(CORNER_BEVEL, CORNER_BEVEL);
  const corners: Array<[number, number, number, number]> = [
    [-ARENA_HALF_W + CORNER_BEVEL * 0.5, -ARENA_HALF_L + CORNER_BEVEL * 0.5, Math.PI / 4, theme.railBlue],
    [ARENA_HALF_W - CORNER_BEVEL * 0.5, -ARENA_HALF_L + CORNER_BEVEL * 0.5, -Math.PI / 4, theme.railBlue],
    [-ARENA_HALF_W + CORNER_BEVEL * 0.5, ARENA_HALF_L - CORNER_BEVEL * 0.5, (3 * Math.PI) / 4, theme.railOrange],
    [ARENA_HALF_W - CORNER_BEVEL * 0.5, ARENA_HALF_L - CORNER_BEVEL * 0.5, -(3 * Math.PI) / 4, theme.railOrange],
  ];
  for (const [cx, cz, ry, col] of corners) {
    addWall(diagLen + 0.8, ARENA_HEIGHT, cx, ARENA_HEIGHT * 0.5, cz, ry, col, true);
  }

  // Sweeping Arched Steel-Truss Dome Roof (7 curved arch ribs + longitudinal purlins + ultra-clear glass vault!)
  const archPeakLift = 7.0;
  const roofCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-ARENA_HALF_W - 0.5, ARENA_HEIGHT, 0),
    new THREE.Vector3(-ARENA_HALF_W * 0.55, ARENA_HEIGHT + archPeakLift * 0.72, 0),
    new THREE.Vector3(0, ARENA_HEIGHT + archPeakLift, 0),
    new THREE.Vector3(ARENA_HALF_W * 0.55, ARENA_HEIGHT + archPeakLift * 0.72, 0),
    new THREE.Vector3(ARENA_HALF_W + 0.5, ARENA_HEIGHT, 0),
  ]);
  const archTubeGeo = new THREE.TubeGeometry(roofCurve, 20, 0.72, 6, false);
  disposables.push(archTubeGeo);

  for (let i = 0; i < 7; i++) {
    const z = -ARENA_HALF_L + 10 + (i / 6) * (ARENA_HALF_L * 2 - 20);
    const rib = new THREE.Mesh(archTubeGeo, solidTrimMat);
    rib.position.z = z;
    group.add(rib);

    // Subtle glowing team-gradient accent underside strip on outer arch ribs
    if (i === 0 || i === 6) {
      const col = i === 0 ? theme.railBlue : theme.railOrange;
      const glowArch = new THREE.Mesh(
        new THREE.TubeGeometry(roofCurve, 18, 0.34, 4, false),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.55 })
      );
      glowArch.position.set(0, -0.45, z);
      group.add(glowArch);
    }
  }

  // Longitudinal roof purlins
  for (const frac of [0.2, 0.5, 0.8]) {
    const pt = roofCurve.getPoint(frac);
    const purlin = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.65, ARENA_HALF_L * 2 - 12),
      solidTrimMat
    );
    purlin.position.set(pt.x, pt.y, 0);
    group.add(purlin);
  }

  // Ultra-clear arched glass dome vault
  const vaultPts = roofCurve.getPoints(16);
  const vaultGeo = new THREE.BufferGeometry();
  const vp: number[] = [];
  const vu: number[] = [];
  const vi: number[] = [];
  for (let i = 0; i < vaultPts.length; i++) {
    const p = vaultPts[i];
    const v = i / (vaultPts.length - 1);
    vp.push(p.x, p.y, -ARENA_HALF_L);
    vu.push(0, v);
    vp.push(p.x, p.y, ARENA_HALF_L);
    vu.push(1, v);
  }
  for (let i = 0; i < vaultPts.length - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    vi.push(a, b, c, b, d, c);
  }
  vaultGeo.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3));
  vaultGeo.setAttribute('uv', new THREE.Float32BufferAttribute(vu, 2));
  vaultGeo.setIndex(vi);
  vaultGeo.computeVertexNormals();
  const vaultMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    map: hexTex,
    transparent: true,
    opacity: 0.08,
    roughness: 0.08,
    metalness: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const vault = new THREE.Mesh(vaultGeo, vaultMat);
  group.add(vault);
  disposables.push(vaultGeo, vaultMat);

  // 360° Glowing LED Perimeter Ad-Ribbon Boards behind the glass
  const adPbr = getStadiumAdRibbonTexture();
  const adMat = new THREE.MeshStandardMaterial({
    map: adPbr.map,
    emissive: '#ffffff',
    emissiveMap: adPbr.emissiveMap ?? null,
    emissiveIntensity: 1.3,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  disposables.push(adMat);
  for (const side of [-1, 1]) {
    const ribBoard = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_HALF_L * 1.92, 4.2), adMat);
    ribBoard.position.set(side * (ARENA_HALF_W + 6.5), 11.5, 0);
    ribBoard.rotation.y = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    group.add(ribBoard);
  }

  // Realistic 5-tier terraced grandstands set back behind concourse + 420 properly-scaled cheering fans!
  const standMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.82 });
  const specGeo = new THREE.CapsuleGeometry(0.42, 0.72, 3, 6);
  const specMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72 });
  const specCount = 420;
  const spectators = new THREE.InstancedMesh(specGeo, specMat, specCount);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const specColors = [0x38bdf8, 0xfb923c, 0xfacc15, 0x22c55e, 0xf472b6, 0xe2e8f0, 0x93c5fd, 0xfdba74];
  const specBasePos: Array<{ x: number; y: number; z: number; ry: number; phase: number; scale: number }> = [];
  let sIdx = 0;

  for (const side of [-1, 1]) {
    const baseX = side * (ARENA_HALF_W + 18);
    // 5 terraced stadium seating decks
    for (let row = 0; row < 5; row++) {
      const rx = baseX + side * (row * 3.6);
      const ry = 8 + row * 4.2;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.2, ARENA_HALF_L * 1.96), standMat);
      tier.position.set(rx, ry, 0);
      group.add(tier);

      for (let k = 0; k < 42 && sIdx < specCount; k++) {
        const z = -ARENA_HALF_L * 0.88 + (k / 41) * ARENA_HALF_L * 1.76;
        const sx = rx - side * 0.9;
        const sy = ry + 2.85;
        const sc = 0.86 + ((k * 7 + row * 3) % 4) * 0.08;
        const ryRot = side * Math.PI * 0.5;
        specBasePos.push({ x: sx, y: sy, z, ry: ryRot, phase: k * 0.7 + row * 1.3 + (side > 0 ? 2 : 0), scale: sc });
        dummy.position.set(sx, sy, z);
        dummy.rotation.set(0, ryRot, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        spectators.setMatrixAt(sIdx, dummy.matrix);
        cTmp.setHex(specColors[(k + row * 2 + (side > 0 ? 1 : 0)) % specColors.length]);
        spectators.setColorAt(sIdx, cTmp);
        sIdx++;
      }
    }

    // Sweeping cantilever stadium canopy overhang + wind-blown pennants
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(26, 1.5, ARENA_HALF_L * 2.02), solidTrimMat);
    canopy.position.set(baseX + side * 6, 31, 0);
    canopy.rotation.z = side * -0.14;
    group.add(canopy);

    const flagGeo = new THREE.PlaneGeometry(4.4, 2.5, 2, 1);
    const fCol = side < 0 ? theme.railBlue : theme.railOrange;
    const flagMat = new THREE.MeshStandardMaterial({ color: fCol, emissive: fCol, emissiveIntensity: 0.4, side: THREE.DoubleSide });
    applyWindShader(flagMat, 0.45, 4.0, 0.45);
    for (let f = -3; f <= 3; f++) {
      const fz = f * 20;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 9, 6), solidTrimMat);
      pole.position.set(baseX + side * 8, 36.5, fz);
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(baseX + side * 8 + 2.2, 39.8, fz);
      group.add(pole, flag);
    }
  }
  spectators.instanceMatrix.needsUpdate = true;
  if (spectators.instanceColor) spectators.instanceColor.needsUpdate = true;
  group.add(spectators);
  disposables.push(specGeo, specMat, standMat);

  // Dual End-Zone Live 3D Stadium Jumbotrons
  const jbCanvas = document.createElement('canvas');
  jbCanvas.width = 512;
  jbCanvas.height = 192;
  const jbCtx = jbCanvas.getContext('2d')!;
  const jbTex = new THREE.CanvasTexture(jbCanvas);
  jbTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(jbTex);

  const jbMat = new THREE.MeshStandardMaterial({
    map: jbTex,
    emissive: '#ffffff',
    emissiveMap: jbTex,
    emissiveIntensity: 1.15,
    roughness: 0.22,
  });
  disposables.push(jbMat);

  let lastScoreKey = '';
  const updateScoreboard = (blue: number, orange: number, clockText: string) => {
    const key = `${blue}|${orange}|${clockText}`;
    if (key === lastScoreKey) return;
    lastScoreKey = key;

    jbCtx.fillStyle = '#050b18';
    jbCtx.fillRect(0, 0, 512, 192);

    // Subtle LED frame
    jbCtx.strokeStyle = '#334155';
    jbCtx.lineWidth = 8;
    jbCtx.strokeRect(4, 4, 504, 184);

    // Left Blue Box
    jbCtx.fillStyle = '#0284c7';
    jbCtx.fillRect(16, 18, 152, 156);
    jbCtx.fillStyle = '#e0f2fe';
    jbCtx.font = '900 22px "Segoe UI", Arial, sans-serif';
    jbCtx.textAlign = 'center';
    jbCtx.fillText('BLUE', 92, 50);
    jbCtx.fillStyle = '#ffffff';
    jbCtx.font = '900 84px "Segoe UI", Arial, sans-serif';
    jbCtx.fillText(String(blue), 92, 140);

    // Right Orange Box
    jbCtx.fillStyle = '#ea580c';
    jbCtx.fillRect(344, 18, 152, 156);
    jbCtx.fillStyle = '#ffedd5';
    jbCtx.font = '900 22px "Segoe UI", Arial, sans-serif';
    jbCtx.fillText('ORANGE', 420, 50);
    jbCtx.fillStyle = '#ffffff';
    jbCtx.font = '900 84px "Segoe UI", Arial, sans-serif';
    jbCtx.fillText(String(orange), 420, 140);

    // Center Clock
    jbCtx.fillStyle = '#facc15';
    jbCtx.font = '900 44px "Segoe UI", Arial, sans-serif';
    jbCtx.fillText(clockText, 256, 108);
    jbCtx.fillStyle = '#94a3b8';
    jbCtx.font = '800 14px "Segoe UI", Arial, sans-serif';
    jbCtx.fillText('TURBO STRIKE', 256, 146);

    jbTex.needsUpdate = true;
  };
  updateScoreboard(0, 0, '3:00');

  for (const zSign of [-1, 1]) {
    const jg = new THREE.Group();
    jg.position.set(0, 26, zSign * (ARENA_HALF_L + 16));
    jg.rotation.y = zSign > 0 ? Math.PI : 0;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(34, 13.5, 1.8), solidTrimMat);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(31.5, 11.8), jbMat);
    screen.position.z = 0.96;

    const strutL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 24, 1.4), solidTrimMat);
    strutL.position.set(-11, -18, -0.2);
    const strutR = strutL.clone();
    strutR.position.x = 11;

    jg.add(frame, screen, strutL, strutR);
    group.add(jg);
  }

  // Theme-specific exterior skyline / landmarks
  if (theme.id === 'cyber_dome') {
    const facC = getSkyscraperFacadeTexture('#00f5ff');
    const facM = getSkyscraperFacadeTexture('#ec4899');
    const mC = new THREE.MeshStandardMaterial({ map: facC.map, emissive: '#ffffff', emissiveMap: facC.emissiveMap ?? null, emissiveIntensity: 0.78 });
    const mM = new THREE.MeshStandardMaterial({ map: facM.map, emissive: '#ffffff', emissiveMap: facM.emissiveMap ?? null, emissiveIntensity: 0.78 });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const dist = 175 + (i % 3) * 35;
      const h = 90 + (i % 5) * 30;
      const b = new THREE.Mesh(new THREE.BoxGeometry(24, h, 24), i % 2 === 0 ? mC : mM);
      b.position.set(Math.cos(a) * dist, h * 0.5 - 2, Math.sin(a) * dist);
      group.add(b);
    }
  } else if (theme.id === 'alpine_arena') {
    const rock = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const dist = 195 + (i % 3) * 32;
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
    const ring = new THREE.Mesh(new THREE.RingGeometry(118, 270, 32), lava);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.2;
    group.add(ring);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const h = 90 + (i % 4) * 28;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(42, h, 7), obs);
      cone.position.set(Math.cos(a) * 205, h * 0.5 - 4, Math.sin(a) * 205);
      group.add(cone);
    }
  } else if (theme.id === 'orbital_station') {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(72, 24, 20),
      new THREE.MeshStandardMaterial({ color: '#4f46e5', emissive: '#312e81', emissiveIntensity: 0.5, roughness: 0.4 })
    );
    planet.position.set(-185, 95, -225);
    const pr = new THREE.Mesh(
      new THREE.RingGeometry(95, 138, 42),
      new THREE.MeshBasicMaterial({ color: 0xf472b6, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    pr.rotation.x = Math.PI / 2.2;
    planet.add(pr);
    group.add(planet);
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
      beam.position.set(Math.cos(a) * 150, 70, Math.sin(a) * 150);
      beam.rotation.z = 0.14;
      group.add(beam);
    }
  } else {
    // Sunset bowl golden low sun disc
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(54, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    sunDisc.position.set(0, 58, -350);
    group.add(sunDisc);
  }

  // Towering 4-Corner Stadium Floodlight Pylons + Volumetric God-Ray Cones!
  const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.78 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: theme.id === 'sunset_bowl' ? 0xffedd5 : 0xe0f2fe,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const beamConeGeo = new THREE.CylinderGeometry(2.5, 22, 95, 16, 1, true);
  beamConeGeo.translate(0, -47.5, 0);
  const beamConeMat = new THREE.MeshBasicMaterial({
    color: theme.id === 'sunset_bowl' ? 0xfef3c7 : 0xe0f2fe,
    transparent: true,
    opacity: isDaylight ? 0.032 : 0.052,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(poleMat, lampMat, beamConeGeo, beamConeMat);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tx = sx * (ARENA_HALF_W + 20);
      const tz = sz * (ARENA_HALF_L - 4);
      const tower = new THREE.Group();
      tower.position.set(tx, 0, tz);

      // Angled steel lattice legs
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 64, 6), poleMat);
      pole.position.y = 32;
      pole.rotation.z = sx * 0.08;
      pole.rotation.x = sz * -0.06;

      const headGroup = new THREE.Group();
      headGroup.position.set(-sx * 2.2, 62, -sz * 1.5);
      headGroup.lookAt(0, 4, 0);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(12, 6.2, 2.2), solidTrimMat);
      const ledBank = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 5.0), lampMat);
      ledBank.position.z = 1.15;

      // Volumetric light cone oriented along head's +Z aim toward pitch center
      const cone = new THREE.Mesh(beamConeGeo, beamConeMat);
      cone.rotation.x = -Math.PI * 0.5;
      cone.position.z = 1.2;

      headGroup.add(housing, ledBank, cone);
      tower.add(pole, headGroup);
      group.add(tower);
    }
  }

  // Illuminated Rocket League Hex-Forcefield Goals (Blue = -Z, Orange = +Z)
  const goalLights: THREE.PointLight[] = [];
  let goalFlashTimer = 0;

  const buildGoal = (isOrange: boolean) => {
    const zSign = isOrange ? 1 : -1;
    const col = isOrange ? theme.railOrange : theme.railBlue;
    const gg = new THREE.Group();
    const backZ = zSign * (ARENA_HALF_L + GOAL_DEPTH);
    const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.85 });
    const ledBorderMat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.0, roughness: 0.15 });
    const netMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.0,
      map: hexTex,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const postGeo = new THREE.BoxGeometry(1.35, GOAL_H + 0.8, 1.35);
    const pL = new THREE.Mesh(postGeo, frameMat);
    pL.position.set(-GOAL_HALF_W, GOAL_H * 0.5, zSign * ARENA_HALF_L);
    const pR = pL.clone();
    pR.position.x = GOAL_HALF_W;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(GOAL_HALF_W * 2 + 1.4, 1.35, 1.35), frameMat);
    bar.position.set(0, GOAL_H, zSign * ARENA_HALF_L);

    // Bright glowing inner LED borders
    const ledL = new THREE.Mesh(new THREE.BoxGeometry(0.45, GOAL_H, 0.45), ledBorderMat);
    ledL.position.set(-GOAL_HALF_W + 0.55, GOAL_H * 0.5, zSign * ARENA_HALF_L);
    const ledR = ledL.clone();
    ledR.position.x = GOAL_HALF_W - 0.55;
    const ledBar = new THREE.Mesh(new THREE.BoxGeometry(GOAL_HALF_W * 2 - 0.8, 0.45, 0.45), ledBorderMat);
    ledBar.position.set(0, GOAL_H - 0.55, zSign * ARENA_HALF_L);
    gg.add(pL, pR, bar, ledL, ledR, ledBar);

    const gFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_DEPTH),
      new THREE.MeshStandardMaterial({ color: isOrange ? '#431407' : '#082f49', roughness: 0.5 })
    );
    gFloor.rotation.x = -Math.PI / 2;
    gFloor.position.set(0, 0.02, zSign * (ARENA_HALF_L + GOAL_DEPTH * 0.5));
    const floorStrip = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF_W * 1.9, 0.6), ledBorderMat);
    floorStrip.rotation.x = -Math.PI / 2;
    floorStrip.position.set(0, 0.04, zSign * (ARENA_HALF_L + 3.0));
    gg.add(gFloor, floorStrip);

    const backNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_H), netMat);
    backNet.position.set(0, GOAL_H * 0.5, backZ);
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_DEPTH), netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, GOAL_H, zSign * (ARENA_HALF_L + GOAL_DEPTH * 0.5));
    const sideNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_H);
    const sL = new THREE.Mesh(sideNetGeo, netMat);
    sL.rotation.y = Math.PI / 2;
    sL.position.set(-GOAL_HALF_W, GOAL_H * 0.5, zSign * (ARENA_HALF_L + GOAL_DEPTH * 0.5));
    const sR = sL.clone();
    sR.position.x = GOAL_HALF_W;
    gg.add(backNet, topNet, sL, sR);

    const gLight = new THREE.PointLight(col, 24, 52);
    gLight.position.set(0, GOAL_H * 0.55, zSign * (ARENA_HALF_L + GOAL_DEPTH * 0.45));
    gg.add(gLight);
    goalLights.push(gLight);

    group.add(gg);
  };
  buildGoal(false);
  buildGoal(true);

  const triggerGoalFlash = (colorHex: number) => {
    goalFlashTimer = 1.2;
    for (const gl of goalLights) {
      gl.color.setHex(colorHex);
      gl.intensity = 160;
    }
  };

  // Rocket League Flush Boost Pads: 6 Large 100% Corner/Mid Orbs + 16 Small Diamond Pads
  const boostPads: BoostPad[] = [];
  let padId = 0;

  const fullPositions: Array<[number, number]> = [
    [-40, -60], [40, -60],
    [-46, 0], [46, 0],
    [-40, 60], [40, 60],
  ];
  const plasmaMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 2.2,
    roughness: 0.1,
    metalness: 0.25,
  });
  const basePlateMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.85 });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.8,
    side: THREE.DoubleSide,
  });
  const pillarGeo = new THREE.CylinderGeometry(1.1, 1.5, 5.2, 12, 1, true);
  pillarGeo.translate(0, 2.6, 0);
  const pillarMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(plasmaMat, basePlateMat, ringMat, pillarGeo, pillarMat);

  for (const [bx, bz] of fullPositions) {
    const g = new THREE.Group();
    g.position.set(bx, 0, bz);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.25, 0.18, 8), basePlateMat);
    plate.position.y = 0.09;
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.12, 6, 8), ringMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.2;

    const fxGroup = new THREE.Group();
    fxGroup.name = 'orb';
    const orb = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 12), plasmaMat);
    orb.position.y = 1.75;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.1, 6, 20), ringMat);
    halo.position.y = 1.75;
    halo.rotation.x = 0.65;
    halo.name = 'halo';
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    fxGroup.add(orb, halo, pillar);

    g.add(plate, baseRing, fxGroup);
    group.add(g);
    boostPads.push({ id: padId++, pos: new THREE.Vector3(bx, 1.5, bz), isFull: true, active: true, respawnTimer: 0, mesh: g });
  }

  const smallPositions: Array<[number, number]> = [
    [0, -52], [-18, -42], [18, -42], [-28, -22], [0, -24], [28, -22], [-14, -14], [14, -14],
    [-14, 14], [14, 14], [-28, 22], [0, 24], [28, 22], [-18, 42], [18, 42], [0, 52],
  ];
  const smallPlateGeo = new THREE.CylinderGeometry(1.15, 1.25, 0.1, 6);
  const smallGemGeo = new THREE.OctahedronGeometry(0.42, 0);
  const smallRingGeo = new THREE.TorusGeometry(1.02, 0.08, 6, 6);
  disposables.push(smallPlateGeo, smallGemGeo, smallRingGeo);

  for (const [sx, sz] of smallPositions) {
    const g = new THREE.Group();
    g.position.set(sx, 0, sz);
    const plate = new THREE.Mesh(smallPlateGeo, basePlateMat);
    plate.position.y = 0.05;
    const sRing = new THREE.Mesh(smallRingGeo, ringMat);
    sRing.rotation.x = Math.PI / 2;
    sRing.position.y = 0.12;
    const gem = new THREE.Mesh(smallGemGeo, plasmaMat);
    gem.position.y = 0.65;
    gem.name = 'orb';
    g.add(plate, sRing, gem);
    group.add(g);
    boostPads.push({ id: padId++, pos: new THREE.Vector3(sx, 0.8, sz), isFull: false, active: true, respawnTimer: 0, mesh: g });
  }

  // Futuristic Metallic Armored Tech-Core Soccer Ball (with HDR emissive seams!)
  const ballPbr = getSoccarBallTextures();
  const ballMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    map: ballPbr.map,
    bumpMap: ballPbr.bumpMap,
    bumpScale: 0.14,
    roughnessMap: ballPbr.roughnessMap ?? null,
    roughness: 0.24,
    metalness: 0.72,
    clearcoat: 0.88,
    clearcoatRoughness: 0.14,
    emissive: new THREE.Color(0xe0f2fe),
    emissiveMap: ballPbr.emissiveMap ?? null,
    emissiveIntensity: 1.55,
  });
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 36, 28), ballMat);
  ballMesh.position.set(0, BALL_RADIUS, 0);
  ballMesh.castShadow = true;
  group.add(ballMesh);

  // Crisp concentric Rocket League ground reticle drop indicator
  const ballRingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const ballRing = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.05, 36), ballRingMat);
  ballRing.rotation.x = -Math.PI / 2;
  ballRing.position.set(0, 0.09, 0);
  const innerReticle = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 2.05, 28),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.52, depthWrite: false })
  );
  ballRing.add(innerReticle);
  group.add(ballRing);

  const ballShadow = new THREE.Mesh(
    new THREE.CircleGeometry(BALL_RADIUS * 0.92, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false })
  );
  ballShadow.rotation.x = -Math.PI / 2;
  ballShadow.position.set(0, 0.06, 0);
  group.add(ballShadow);

  const setBallTeamColor = (colorHex: number) => {
    ballRingMat.color.setHex(colorHex);
    ballMat.emissive.setHex(colorHex);
  };

  let crowdAnimAccum = 0;
  const update = (time: number, dt: number) => {
    updateWindTime(time);

    // Scroll LED perimeter ad-ribbon boards
    adPbr.map.offset.x = (time * 0.08) % 1;
    if (adPbr.emissiveMap) adPbr.emissiveMap.offset.x = adPbr.map.offset.x;

    // Gentle spectator wave motion (updated ~30Hz for tiny CPU overhead)
    crowdAnimAccum += dt;
    if (crowdAnimAccum >= 0.033) {
      crowdAnimAccum = 0;
      for (let i = 0; i < specBasePos.length; i++) {
        const sp = specBasePos[i];
        dummy.position.set(sp.x, sp.y + Math.sin(time * 4.2 + sp.phase) * 0.22, sp.z);
        dummy.rotation.set(0, sp.ry, 0);
        dummy.scale.setScalar(sp.scale);
        dummy.updateMatrix();
        spectators.setMatrixAt(i, dummy.matrix);
      }
      spectators.instanceMatrix.needsUpdate = true;
    }

    // Decay goal flash lighting back to ambient
    if (goalFlashTimer > 0) {
      goalFlashTimer = Math.max(0, goalFlashTimer - dt);
      const t = goalFlashTimer / 1.2;
      goalLights[0].intensity = 24 + t * 136;
      goalLights[1].intensity = 24 + t * 136;
      if (goalFlashTimer === 0) {
        goalLights[0].color.setHex(theme.railBlue);
        goalLights[1].color.setHex(theme.railOrange);
      }
    }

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
        if (pad.isFull) {
          orb.position.y = Math.sin(time * 3.8 + pad.id) * 0.2;
          const halo = orb.getObjectByName('halo');
          if (halo) {
            halo.rotation.y = time * 2.8 + pad.id;
            halo.rotation.z = time * 1.4;
          }
        } else {
          orb.position.y = 0.65 + Math.sin(time * 4.4 + pad.id) * 0.1;
          orb.rotation.y = time * 3.0 + pad.id;
        }
      }
    }
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return {
    group,
    theme,
    ballMesh,
    ballMat,
    ballRing,
    ballShadow,
    boostPads,
    update,
    setBallTeamColor,
    updateScoreboard,
    triggerGoalFlash,
    dispose,
  };
}
