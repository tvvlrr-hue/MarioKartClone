import * as THREE from 'three';
import {
  CharacterDef,
  CharacterSkin,
  GliderDef,
  KartDef,
  Loadout,
  WheelDef,
  getCharacter,
  getGlider,
  getKart,
  getWheel,
} from '../data/roster';
import {
  getCarbonWeaveTextures,
  getFabricBumpTexture,
  getTireTreadTextures,
} from './MaterialLibrary';

export interface BuiltKart {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  driverGroup: THREE.Group;
  headGroup: THREE.Group;
  frontWheelPivots: THREE.Group[];
  allWheelMeshes: THREE.Object3D[];
  gliderPivot: THREE.Group;
  exhaustFlames: THREE.Mesh[];
  sparkAnchors: [THREE.Object3D, THREE.Object3D];
  trailItemAnchor: THREE.Object3D;
  bodyMaterials: THREE.MeshStandardMaterial[];
  shadowDisc: THREE.Mesh;
  teamRing: THREE.Mesh;
  setStarEffect: (active: boolean, time: number) => void;
  setGliderOpen: (openAmount: number) => void;
  setBoostFlame: (intensity: number, colorHex?: number) => void;
  setWheelAnim: (steerRad: number, spinDeltaRad: number) => void;
  setHeldTrailItem: (itemId: string | null) => void;
  setTeamRingColor: (colorHex: number | null) => void;
  setBulletBillEffect: (active: boolean, time: number) => void;
  setOrbitItems: (kind: 'triple_shells' | 'triple_mines' | null, count: number, time: number) => void;
  setAntiGrav: (amt: number) => void;
  setRescueDrone: (active: boolean, time: number) => void;
  setWindSpeed: (speed: number, time: number) => void;
}

function paintMat(
  primary: string,
  _secondary: string,
  _accent: string,
  _pattern: 'stripe' | 'solid' | 'gradient' | 'neon' | 'check' | 'royal' = 'stripe',
  metallic = 0.44
): THREE.MeshPhysicalMaterial {
  // High-gloss automotive metallic clearcoat paint (zero UV stretching on ExtrudeGeometry!)
  return new THREE.MeshPhysicalMaterial({
    color: primary,
    roughness: 0.13,
    metalness: Math.max(0.48, metallic),
    clearcoat: 1.0,
    clearcoatRoughness: 0.035,
  });
}

function stdMat(
  color: string | number,
  roughness = 0.35,
  metalness = 0.25,
  emissive?: string | number,
  emissiveIntensity = 0,
  bumpMap?: THREE.Texture
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: emissive !== undefined ? emissive : 0x000000,
    emissiveIntensity,
    bumpMap: bumpMap ?? null,
    bumpScale: bumpMap ? 0.022 : 0,
  });
}

function glassMat(opacity = 0.78, tint = '#0b1628'): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: tint,
    roughness: 0.05,
    metalness: 0.28,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity,
  });
}

function chromeMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#e5ebf2',
    roughness: 0.1,
    metalness: 0.96,
  });
}

function carbonMat(): THREE.MeshStandardMaterial {
  const weave = getCarbonWeaveTextures();
  return new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: weave.map,
    bumpMap: weave.bumpMap,
    bumpScale: 0.035,
    roughnessMap: weave.roughnessMap ?? null,
    roughness: 0.34,
    metalness: 0.62,
  });
}

function goldMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.18,
    metalness: 0.9,
  });
}

/**
 * Extrudes a 2D automotive side profile (x = forward +Z, y = height +Y)
 * across width W along local X so cars have REAL sculpted hoods, fenders, windshields & roofs!
 */
function extrudeProfile(pts: Array<[number, number]>, width: number, bevel = 0.07): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.1, width - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  // Rotate so shape's X axis (+forward) maps to world +Z and extrusion depth runs symmetrically along X
  geo.translate(0, 0, -(width - bevel * 2) * 0.5);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function makeBeveledBox(w: number, h: number, l: number, bevel = 0.06): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const hw = Math.max(0.04, w * 0.5 - bevel);
  const hl = Math.max(0.04, l * 0.5 - bevel);
  s.moveTo(-hw, -hl);
  s.lineTo(hw, -hl);
  s.lineTo(hw, hl);
  s.lineTo(-hw, hl);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.04, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

function buildWheelMesh(def: WheelDef): THREE.Group {
  const g = new THREE.Group();
  const r = def.radius;
  const w = def.width;

  const tread = getTireTreadTextures(def.tireColor);
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: tread.map,
    bumpMap: tread.bumpMap,
    bumpScale: 0.052,
    roughness: 0.82,
    metalness: 0.08,
  });
  const rimMat = stdMat(def.rimColor, 0.14, 0.9);
  const accentMat = stdMat(
    def.accentColor,
    0.22,
    0.58,
    def.style === 'cyber' ? def.accentColor : undefined,
    def.style === 'cyber' ? 1.55 : 0
  );
  const shoulderMat = stdMat(def.tireColor, 0.74, 0.12);
  const chrome = chromeMat();

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w * 0.88, 28), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  tire.receiveShadow = true;
  g.add(tire);

  // Rounded tire shoulders for chunky Forza/MK8 silhouette
  for (const side of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.TorusGeometry(r * 0.855, r * 0.145, 10, 28), shoulderMat);
    sh.rotation.y = Math.PI / 2;
    sh.position.x = side * (w * 0.36);
    g.add(sh);
  }

  // Drilled brake rotor + painted performance caliper
  const rotor = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.49, r * 0.49, w * 0.54, 18),
    stdMat('#64748b', 0.22, 0.92)
  );
  rotor.rotation.z = Math.PI / 2;
  g.add(rotor);
  const caliper = new THREE.Mesh(
    makeBeveledBox(w * 0.62, r * 0.24, r * 0.28, 0.015),
    stdMat('#ef4444', 0.24, 0.42)
  );
  caliper.position.set(0, r * 0.29, r * 0.28);
  g.add(caliper);

  // Deep-dish concave metallic rim + rolled chrome outer lip
  const rimR = r * 0.63;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, w * 0.92, 24), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  for (const side of [-1, 1]) {
    const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.985, 0.028, 8, 28), chrome);
    lip.rotation.y = Math.PI / 2;
    lip.position.x = side * (w * 0.48);
    g.add(lip);
  }

  // Multi-spoke alloy pattern with hub ring & lug nuts
  const spokeCount = def.style === 'gold' || def.style === 'wood' ? 8 : def.style === 'slick' ? 7 : 5;
  for (let i = 0; i < spokeCount; i++) {
    const ang = (i / spokeCount) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(w + 0.045, rimR * 1.84, 0.056), accentMat);
    sp.rotation.x = ang;
    g.add(sp);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.17, r * 0.21, w + 0.1, 12), chrome);
  cap.rotation.z = Math.PI / 2;
  g.add(cap);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 6), stdMat('#94a3b8', 0.2, 0.9));
      lug.rotation.z = Math.PI / 2;
      lug.position.set(side * (w * 0.5 + 0.02), Math.sin(a) * r * 0.27, Math.cos(a) * r * 0.27);
      g.add(lug);
    }
  }

  if (def.style === 'whitewall') {
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.74, 0.052, 8, 28), stdMat('#f8fafc', 0.36, 0.08));
      ring.rotation.y = Math.PI / 2;
      ring.position.x = side * (w * 0.48);
      g.add(ring);
    }
  } else if (def.style === 'cyber') {
    for (const side of [-1, 1]) {
      const glow = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.66, 0.04, 8, 28),
        stdMat(def.rimColor, 0.12, 0.35, def.rimColor, 1.85)
      );
      glow.rotation.y = Math.PI / 2;
      glow.position.x = side * (w * 0.5);
      g.add(glow);
    }
  } else if (def.style === 'monster' || def.style === 'spike') {
    const count = def.style === 'spike' ? 10 : 12;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const nub = new THREE.Mesh(
        def.style === 'spike' ? new THREE.ConeGeometry(0.068, 0.2, 6) : new THREE.BoxGeometry(w * 0.92, 0.095, 0.135),
        def.style === 'spike' ? accentMat : shoulderMat
      );
      nub.position.set(0, Math.sin(ang) * (r + 0.03), Math.cos(ang) * (r + 0.03));
      nub.rotation.x = -ang + Math.PI / 2;
      g.add(nub);
    }
  }

  return g;
}

interface BuiltBodyResult {
  group: THREE.Group;
  seatY: number;
  seatZ: number;
  wheelPositions: Array<[number, number, number]>;
  isBike: boolean;
  exhaustPositions: Array<[number, number, number]>;
  gripX: number;
  gripY: number;
  gripZ: number;
}

function buildVehicleBody(
  def: KartDef,
  wheelRadius: number,
  bodyMaterials: THREE.MeshStandardMaterial[]
): BuiltBodyResult {
  const g = new THREE.Group();
  const pattern =
    def.style === 'cyber'
      ? 'neon'
      : def.style === 'rally'
        ? 'check'
        : def.style === 'muscle' || def.style === 'supercar' || def.style === 'lmp'
          ? 'stripe'
          : 'solid';

  const primary = paintMat(def.primary, def.secondary, def.accent, pattern, 0.46);
  const secondary = stdMat(def.secondary, 0.26, 0.58);
  const accent = stdMat(
    def.accent,
    0.2,
    0.6,
    def.style === 'cyber' || def.style === 'warrig' ? def.accent : undefined,
    def.style === 'cyber' ? 1.85 : def.style === 'warrig' ? 0.85 : 0
  );
  const chrome = chromeMat();
  const gold = goldMat();
  const carbon = carbonMat();
  const darkMetal = stdMat('#111827', 0.46, 0.72);
  const wheelLinerMat = new THREE.MeshStandardMaterial({
    color: '#090d14',
    roughness: 0.9,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const glass = glassMat();
  const headlightMat = stdMat('#f0f9ff', 0.08, 0.15, '#e0f7ff', 1.8);
  const drlMat = stdMat('#ffffff', 0.08, 0.15, '#d9f4ff', 1.8);
  const taillightMat = stdMat('#ff1e2d', 0.12, 0.2, '#ff1e2d', 1.6);
  const amberMat = stdMat('#fbbf24', 0.12, 0.2, '#f59e0b', 1.5);
  const boreMat = stdMat('#05070b', 0.95, 0.1);

  bodyMaterials.push(primary, secondary, accent);

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  /**
   * Aligns a 3D racing stripe flush onto a sloped top edge of a beveled ExtrudeGeometry!
   * Expands outward along the edge normal by `+bevel` so there is zero floating or clipping.
   */
  const addSurfaceStripe = (
    zA: number,
    yA: number,
    zB: number,
    yB: number,
    bevel: number,
    stripeW: number,
    sx: number,
    mat: THREE.Material,
    thickness = 0.026
  ) => {
    const z1 = zA <= zB ? zA : zB;
    const y1 = zA <= zB ? yA : yB;
    const z2 = zA <= zB ? zB : zA;
    const y2 = zA <= zB ? yB : yA;
    const dz = z2 - z1;
    const dy = y2 - y1;
    const len = Math.hypot(dz, dy);
    if (len < 0.05) return;
    const nxZ = -dy / len;
    const ny = dz / len;
    const midZ = (z1 + z2) * 0.5 + nxZ * (bevel + thickness * 0.45);
    const midY = (y1 + y2) * 0.5 + ny * (bevel + thickness * 0.45);
    const rx = -Math.atan2(dy, dz);
    const trimLen = Math.max(0.08, len - bevel * 0.85);
    add(new THREE.BoxGeometry(stripeW, thickness, trimLen), mat, sx, midY, midZ, rx, 0, 0);
  };

  const addWheelArch = (
    wx: number,
    wy: number,
    wz: number,
    r: number,
    flareMat: THREE.Material,
    thick = 0.082
  ) => {
    const signX = wx >= 0 ? 1 : -1;
    const archR = r + 0.135;
    const flare = new THREE.Mesh(new THREE.TorusGeometry(archR, thick, 9, 22, Math.PI * 1.06), flareMat);
    flare.rotation.y = Math.PI / 2;
    flare.rotation.z = -0.03;
    flare.position.set(wx + signX * 0.02, wy + 0.02, wz);
    flare.scale.set(1.06, 1.0, 1.75);
    flare.castShadow = true;
    flare.receiveShadow = true;
    g.add(flare);

    const liner = new THREE.Mesh(
      new THREE.CylinderGeometry(archR - 0.04, archR - 0.04, 0.36, 16, 1, true, 0, Math.PI),
      wheelLinerMat
    );
    liner.rotation.z = Math.PI / 2;
    liner.position.set(wx - signX * 0.08, wy + 0.02, wz);
    g.add(liner);
  };

  const addSideSkirtsAndHaunches = (bodyHalfW: number, baseY: number, skirtLen: number, haunchMat: THREE.Material) => {
    for (const side of [-1, 1]) {
      // Multi-width tapered lower side-skirt rail + outer carbon aero blade
      add(makeBeveledBox(0.24, 0.12, skirtLen, 0.025), carbon, side * (bodyHalfW + 0.04), baseY, 0.04);
      add(makeBeveledBox(0.1, 0.06, skirtLen * 0.88, 0.015), accent, side * (bodyHalfW + 0.16), baseY - 0.02, 0.04);
      // Rear aerodynamic haunch swell framing the rear fender
      add(makeBeveledBox(0.22, 0.28, 1.15, 0.06), haunchMat, side * (bodyHalfW + 0.03), baseY + 0.32, -1.06);
      // Front fender lower vent winglet
      add(makeBeveledBox(0.16, 0.18, 0.38, 0.02), darkMetal, side * (bodyHalfW + 0.05), baseY + 0.22, 0.82);
    }
  };

  const addFrontGrille = (z: number, y: number, w: number, h: number, slatCount = 3, slatMat: THREE.Material = chrome) => {
    // Recessed dark radiator cavity
    add(makeBeveledBox(w, h, 0.1, 0.02), boreMat, 0, y, z - 0.02);
    // Outer frame bars
    add(new THREE.BoxGeometry(w + 0.06, 0.035, 0.08), darkMetal, 0, y + h * 0.5, z + 0.01);
    add(new THREE.BoxGeometry(w + 0.06, 0.035, 0.08), darkMetal, 0, y - h * 0.5, z + 0.01);
    // Horizontal radiator slats
    for (let i = 0; i < slatCount; i++) {
      const t = slatCount === 1 ? 0 : (i / (slatCount - 1)) * 2 - 1;
      add(new THREE.BoxGeometry(w - 0.08, 0.024, 0.06), slatMat, 0, y + t * (h * 0.28), z + 0.02);
    }
    // Center vertical splitter vane
    add(new THREE.BoxGeometry(0.03, h - 0.04, 0.06), darkMetal, 0, y, z + 0.015);
  };

  const addRearDiffuser = (z: number, y: number, w: number, strakes = 5) => {
    add(makeBeveledBox(w, 0.18, 0.38, 0.025), carbon, 0, y, z);
    for (let i = 0; i < strakes; i++) {
      const t = strakes === 1 ? 0 : (i / (strakes - 1)) * 2 - 1;
      add(new THREE.BoxGeometry(0.04, 0.22, 0.34), darkMetal, t * (w * 0.42), y - 0.04, z - 0.06, 0.18, 0, 0);
    }
  };

  const addExhaustTip = (x: number, y: number, z: number, r = 0.115, len = 0.46) => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.14, r * 0.9, len, 14), chrome);
    barrel.position.set(x, y, z);
    barrel.rotation.x = Math.PI / 2;
    barrel.castShadow = true;
    g.add(barrel);

    const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 1.1, 0.018, 8, 16), chrome);
    lip.position.set(x, y, z - len * 0.5);
    g.add(lip);

    const bore = new THREE.Mesh(new THREE.CircleGeometry(r * 0.92, 12), boreMat);
    bore.rotation.y = Math.PI;
    bore.position.set(x, y, z - len * 0.5 - 0.005);
    g.add(bore);
  };

  const addHeadlightDRLs = (z: number, y: number, spreadX: number, w = 0.44, h = 0.12) => {
    for (const side of [-1, 1]) {
      // Dark housing bezel
      add(makeBeveledBox(w + 0.06, h + 0.05, 0.12, 0.015), darkMetal, side * spreadX, y, z - 0.02);
      // Glowing LED DRL signature strip
      add(new THREE.BoxGeometry(w, h * 0.42, 0.06), drlMat, side * spreadX, y + h * 0.18, z + 0.03);
      // Angled outer DRL eyebrow fang
      add(new THREE.BoxGeometry(0.05, h * 0.95, 0.06), drlMat, side * (spreadX + w * 0.44), y - 0.01, z + 0.02, 0, 0, side * 0.25);
      // Dual projector lenses
      add(new THREE.CylinderGeometry(h * 0.34, h * 0.34, 0.06, 10), headlightMat, side * (spreadX - w * 0.16), y - h * 0.12, z + 0.025, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(h * 0.28, h * 0.28, 0.06, 10), headlightMat, side * (spreadX + w * 0.14), y - h * 0.12, z + 0.025, Math.PI / 2, 0, 0);
    }
  };

  const addRearTailBar = (z: number, y: number, w = 1.84, h = 0.11) => {
    // Dark recessed light-bar fascia
    add(makeBeveledBox(w + 0.1, h + 0.07, 0.1, 0.02), darkMetal, 0, y, z + 0.02);
    // Full-width glowing LED brake/tail-light bar (#ff1e2d, emissiveIntensity 1.6)
    add(new THREE.BoxGeometry(w, h * 0.56, 0.08), taillightMat, 0, y, z - 0.02);
    // Bright corner brake pods
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.28, h * 0.95, 0.085), taillightMat, side * (w * 0.42), y, z - 0.025);
    }
  };

  let seatY = 0.62;
  let seatZ = -0.1;
  let isBike = false;
  let wheelPositions: Array<[number, number, number]> = [
    [-1.08, 0.44, 1.36],
    [1.08, 0.44, 1.36],
    [-1.12, 0.44, -1.24],
    [1.12, 0.44, -1.24],
  ];
  let exhaustPositions: Array<[number, number, number]> = [
    [-0.52, 0.42, -2.14],
    [0.52, 0.42, -2.14],
  ];
  let gripX = 0.2;
  let gripY = seatY + 0.48;
  let gripZ = seatZ + 0.42;

  // Shared dark aerodynamic undertray for 4-wheel cars
  if (def.style !== 'moto') {
    add(makeBeveledBox(2.08, 0.16, 3.68, 0.04), carbon, 0, 0.3, 0.06);
  }

  switch (def.style) {
    case 'moto': {
      // Genuine 2-wheel Superbike Moto-X!
      isBike = true;
      seatY = 0.72;
      seatZ = -0.22;
      wheelPositions = [
        [0, 0.44, 1.38],
        [0, 0.44, -1.24],
      ];
      exhaustPositions = [
        [-0.22, 1.04, -1.96],
        [0.22, 1.04, -1.96],
      ];
      gripX = 0.46;
      gripY = 1.24;
      gripZ = 0.76;

      // Sculpted aerodynamic fairing + muscular fuel tank + swept racing tail
      add(
        extrudeProfile(
          [
            [-1.62, 0.92], [-1.18, 0.74], [-0.52, 0.68], [0.42, 0.68],
            [1.38, 0.8], [1.68, 1.06], [1.24, 1.32], [0.76, 1.18],
            [0.34, 1.14], [-0.1, 1.04], [-0.62, 0.92], [-1.52, 1.18],
          ],
          0.56,
          0.08
        ),
        primary,
        0,
        0,
        0
      );
      // Lower sculpted belly pan cowl wrapping under engine
      add(makeBeveledBox(0.58, 0.22, 1.35, 0.05), secondary, 0, 0.36, 0.06, 0.08, 0, 0);
      // Sculpted side fairing cheek pods with diagonal aero gill vents
      for (const side of [-1, 1]) {
        add(makeBeveledBox(0.14, 0.42, 0.92, 0.045), primary, side * 0.32, 0.76, 0.62, 0.2, 0, side * -0.1);
        for (let i = 0; i < 3; i++) {
          add(new THREE.BoxGeometry(0.05, 0.04, 0.28), carbon, side * 0.39, 0.68 + i * 0.1, 0.56 - i * 0.06, 0.35, 0, 0);
        }
        // Racing accent fairing slash
        add(new THREE.BoxGeometry(0.03, 0.08, 0.68), accent, side * 0.39, 0.88, 0.66, 0.25, 0, 0);
      }
      // Curved fuel tank knee grips + chrome gas cap
      add(makeBeveledBox(0.62, 0.26, 0.66, 0.07), primary, 0, 1.08, 0.28, -0.16, 0, 0);
      add(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 12), chrome, 0, 1.24, 0.34);
      for (const side of [-1, 1]) {
        add(makeBeveledBox(0.06, 0.16, 0.34, 0.02), darkMetal, side * 0.31, 1.02, 0.16);
      }
      // Curved tinted windscreen bubble + bezel trim
      add(makeBeveledBox(0.54, 0.36, 0.58, 0.06), glassMat(0.62, '#0284c7'), 0, 1.32, 1.18, -0.58, 0, 0);
      add(new THREE.TorusGeometry(0.24, 0.02, 8, 16, Math.PI), carbon, 0, 1.34, 1.0, -0.55, 0, 0);
      // Digital TFT cockpit cluster behind windscreen
      add(makeBeveledBox(0.32, 0.14, 0.06, 0.015), darkMetal, 0, 1.26, 0.96, -0.45, 0, 0);
      add(new THREE.BoxGeometry(0.26, 0.09, 0.03), stdMat('#00f5ff', 0.15, 0.2, '#00f5ff', 1.45), 0, 1.26, 0.93, -0.45, 0, 0);

      // Exposed engine cylinder block + cooling fins + curved header pipes
      add(makeBeveledBox(0.54, 0.44, 0.78, 0.05), darkMetal, 0, 0.56, 0.04);
      for (let f = 0; f < 4; f++) {
        add(new THREE.BoxGeometry(0.62, 0.026, 0.52), stdMat('#94a3b8', 0.28, 0.85), 0, 0.46 + f * 0.075, 0.12);
      }
      for (const side of [-1, 1]) {
        // Clutch / stator cover
        add(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 12), gold, side * 0.3, 0.5, -0.05, 0, 0, Math.PI / 2);
        // Sweeping chrome exhaust header pipe curving back from engine
        const header = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.18, 0.54, 0.42),
          new THREE.Vector3(side * 0.24, 0.34, 0.2),
          new THREE.Vector3(side * 0.24, 0.36, -0.45),
          new THREE.Vector3(side * 0.22, 0.92, -1.16),
        ]);
        add(new THREE.TubeGeometry(header, 14, 0.038, 8, false), chrome, 0, 0, 0);
      }

      // Angled inverted telescopic front forks (gold upper + chrome lower + triple clamps)
      for (const side of [-0.23, 0.23]) {
        add(new THREE.CylinderGeometry(0.048, 0.048, 0.56, 10), gold, side, 0.96, 1.06, -0.42, 0, 0);
        add(new THREE.CylinderGeometry(0.038, 0.038, 0.54, 10), chrome, side, 0.62, 1.24, -0.42, 0, 0);
        // Front brake caliper mount
        add(new THREE.BoxGeometry(0.06, 0.12, 0.12), stdMat('#ef4444', 0.25, 0.4), side * 0.88, 0.48, 1.2);
      }
      // Upper & lower fork triple-clamp bridges
      add(makeBeveledBox(0.56, 0.06, 0.16, 0.015), darkMetal, 0, 1.18, 0.94, -0.42, 0, 0);
      add(makeBeveledBox(0.56, 0.07, 0.16, 0.015), darkMetal, 0, 0.94, 1.06, -0.42, 0, 0);
      // Sculpted front wheel hugger fender
      const fHugger = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius + 0.07, 0.06, 8, 18, Math.PI * 0.62), primary);
      fHugger.rotation.y = Math.PI / 2;
      fHugger.rotation.z = Math.PI * 0.2;
      fHugger.scale.set(1.02, 1.0, 2.2);
      fHugger.position.set(0, 0.46, 1.38);
      g.add(fHugger);

      // Rear sculpted aluminum swingarm + visible gold coil-over mono-shock!
      for (const side of [-0.24, 0.24]) {
        add(makeBeveledBox(0.085, 0.15, 1.02, 0.02), stdMat('#94a3b8', 0.22, 0.88), side, 0.46, -0.78, 0.04, 0, 0);
      }
      // Gold coil-over shock & spring rings
      add(new THREE.CylinderGeometry(0.036, 0.036, 0.52, 8), chrome, 0, 0.68, -0.62, -0.52, 0, 0);
      for (let i = 0; i < 6; i++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 6, 14), gold);
        coil.rotation.x = Math.PI / 2 - 0.52;
        coil.position.set(0, 0.56 + i * 0.045, -0.56 - i * 0.026);
        g.add(coil);
      }
      // Rear hugger fender
      const rHugger = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius + 0.075, 0.055, 8, 16, Math.PI * 0.52), carbon);
      rHugger.rotation.y = Math.PI / 2;
      rHugger.rotation.z = Math.PI * 0.24;
      rHugger.scale.set(1.0, 1.0, 2.4);
      rHugger.position.set(0, 0.46, -1.24);
      g.add(rHugger);

      // Dual under-tail flared chrome mufflers + carbon heat shields
      for (const side of [-0.22, 0.22]) {
        addExhaustTip(side, 1.04, -1.58, 0.085, 0.72);
        add(makeBeveledBox(0.11, 0.08, 0.48, 0.02), carbon, side * 1.15, 0.98, -1.42, -0.14, 0, 0);
      }

      // Clip-on handlebars + rubber grips + levers + mirrors
      for (const side of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.032, 0.032, 0.44, 8), chrome, side * 0.34, 1.24, 0.8, 0, side * -0.18, Math.PI / 2);
        add(new THREE.CylinderGeometry(0.042, 0.042, 0.22, 8), darkMetal, side * 0.47, 1.24, 0.76, 0, side * -0.18, Math.PI / 2);
        // Brake/clutch lever
        add(new THREE.BoxGeometry(0.18, 0.018, 0.026), chrome, side * 0.44, 1.22, 0.85, 0, side * -0.18, 0);
        // Bar-end mirror stalk + mirror
        add(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 6), darkMetal, side * 0.38, 1.38, 1.04, 0.3, 0, side * -0.45);
        add(makeBeveledBox(0.16, 0.09, 0.05, 0.015), carbon, side * 0.46, 1.46, 1.02);
      }

      // Alcantara sculpted seat saddle + rear seat cowl hump
      add(makeBeveledBox(0.46, 0.14, 0.72, 0.05), darkMetal, 0, 0.96, -0.28);
      add(makeBeveledBox(0.44, 0.18, 0.48, 0.06), primary, 0, 1.12, -1.04, -0.14, 0, 0);

      // Iconic Halo LED headlight ring + projector core + LED tail brake bar
      const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 8, 24), drlMat);
      haloRing.position.set(0, 1.06, 1.68);
      g.add(haloRing);
      add(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 14), headlightMat, 0, 1.06, 1.63, Math.PI / 2, 0, 0);
      add(makeBeveledBox(0.44, 0.09, 0.08, 0.015), taillightMat, 0, 1.12, -1.62);
      // Glowing license fender tail blade
      add(new THREE.BoxGeometry(0.06, 0.22, 0.26), carbon, 0, 0.96, -1.56, 0.55, 0, 0);
      break;
    }

    case 'supercar': {
      // Sleek low-slung Italian hypercar wedge!
      const bevel = 0.09;
      add(
        extrudeProfile(
          [
            [-1.88, 0.36], [1.92, 0.32], [2.02, 0.52], [1.62, 0.78],
            [0.82, 0.92], [0.22, 1.02], [-0.88, 1.02], [-1.72, 0.9], [-1.92, 0.68],
          ],
          2.08,
          bevel
        ),
        primary,
        0,
        0,
        0
      );
      // Flush beveled dual racing stripes along hood & rear deck
      for (const sx of [-0.24, 0.24]) {
        addSurfaceStripe(1.62, 0.78, 0.82, 0.92, bevel, 0.16, sx, accent);
        addSurfaceStripe(-0.88, 1.02, -1.72, 0.9, bevel, 0.16, sx, accent);
      }
      // Sculpted hood vent extractor
      add(makeBeveledBox(0.76, 0.04, 0.38, 0.012), carbon, 0, 0.96, 1.28, 0.17, 0, 0);
      // Aggressive carbon front splitter + endplate winglets
      add(makeBeveledBox(2.26, 0.08, 0.56, 0.02), carbon, 0, 0.24, 1.9);
      for (const side of [-1, 1]) {
        add(makeBeveledBox(0.06, 0.22, 0.42, 0.015), carbon, side * 1.12, 0.32, 1.88);
      }
      // Recessed front radiator grille + slats + LED DRLs
      addFrontGrille(1.98, 0.44, 1.28, 0.22, 3, darkMetal);
      addHeadlightDRLs(1.94, 0.68, 0.72, 0.44, 0.12);
      // Low raked windshield visor with A-pillars
      add(makeBeveledBox(1.68, 0.36, 0.58, 0.04), glass, 0, 1.06, 0.68, -0.62, 0, 0);
      for (const side of [-1, 1]) {
        add(new THREE.BoxGeometry(0.08, 0.42, 0.1), carbon, side * 0.84, 1.06, 0.66, -0.62, 0, side * 0.15);
        // Sculpted aero side intakes with vanes + side mirrors
        add(makeBeveledBox(0.14, 0.24, 0.92, 0.03), boreMat, side * 1.0, 0.68, -0.58);
        add(new THREE.BoxGeometry(0.12, 0.03, 0.86), accent, side * 1.02, 0.68, -0.58);
        add(makeBeveledBox(0.22, 0.09, 0.16, 0.02), primary, side * 1.06, 0.96, 0.62);
      }
      // Rear V12 louver engine deck slats
      for (let i = 0; i < 4; i++) {
        add(makeBeveledBox(0.92, 0.04, 0.12, 0.01), carbon, 0, 1.07 - i * 0.025, -0.96 - i * 0.22, -0.22, 0, 0);
      }
      // Swan-neck carbon GT rear wing + sculpted endplates
      add(makeBeveledBox(2.26, 0.09, 0.48, 0.02), carbon, 0, 1.36, -1.68, -0.1, 0, 0);
      for (const side of [-1, 1]) {
        add(makeBeveledBox(0.08, 0.44, 0.3, 0.015), darkMetal, side * 0.56, 1.12, -1.64);
        add(makeBeveledBox(0.06, 0.3, 0.56, 0.015), primary, side * 1.13, 1.36, -1.68);
      }
      addSideSkirtsAndHaunches(1.04, 0.3, 1.9, primary);
      addRearDiffuser(-1.82, 0.32, 1.88, 5);
      addRearTailBar(-1.92, 0.72, 1.86, 0.11);
      exhaustPositions = [
        [-0.58, 0.42, -2.14],
        [-0.36, 0.42, -2.14],
        [0.36, 0.42, -2.14],
        [0.58, 0.42, -2.14],
      ];
      for (const [ex, ey, ez] of exhaustPositions) addExhaustTip(ex, ey, ez + 0.24, 0.09, 0.46);
      seatY = 0.56;
      seatZ = -0.05;
      gripY = seatY + 0.48;
      gripZ = seatZ + 0.4;
      break;
    }

    case 'muscle': {
      // Widebody V8 Muscle Charger with chrome blower scoop!
      const bevel = 0.08;
      add(
        extrudeProfile(
          [
            [-1.92, 0.38], [1.96, 0.38], [2.0, 0.78], [1.85, 0.9],
            [0.65, 0.96], [-0.95, 0.98], [-1.85, 0.94], [-1.96, 0.72],
          ],
          2.14,
          bevel
        ),
        primary,
        0,
        0,
        0
      );
      // Flush beveled dual muscle racing stripes
      for (const sx of [-0.26, 0.26]) {
        addSurfaceStripe(1.85, 0.9, 0.65, 0.96, bevel, 0.2, sx, secondary);
        addSurfaceStripe(-0.95, 0.98, -1.85, 0.94, bevel, 0.2, sx, secondary);
      }
      // Iconic exposed chrome supercharger scoop + belt pulley + red butterfly valves!
      add(makeBeveledBox(0.56, 0.34, 0.72, 0.04), chrome, 0, 1.08, 1.18);
      add(new THREE.BoxGeometry(0.46, 0.14, 0.08), taillightMat, 0, 1.1, 1.54);
      add(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), darkMetal, 0, 1.02, 1.56, Math.PI / 2, 0, 0);
      for (const side of [-0.52, 0.52]) {
        // Chrome hood pins
        add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8), chrome, side, 1.02, 1.66);
      }
      addFrontGrille(2.0, 0.6, 1.62, 0.28, 4, chrome);
      addHeadlightDRLs(1.98, 0.72, 0.78, 0.36, 0.13);
      // Windshield + chrome surround trim
      add(makeBeveledBox(1.76, 0.38, 0.52, 0.04), glass, 0, 1.11, 0.48, -0.45, 0, 0);
      add(new THREE.BoxGeometry(1.82, 0.04, 0.05), chrome, 0, 1.29, 0.37);
      // Ducktail lip spoiler
      add(makeBeveledBox(2.14, 0.26, 0.18, 0.03), secondary, 0, 1.08, -1.88, -0.25, 0, 0);
      addSideSkirtsAndHaunches(1.07, 0.32, 1.92, primary);
      addRearDiffuser(-1.86, 0.34, 1.92, 4);
      addRearTailBar(-1.95, 0.76, 1.88, 0.14);
      exhaustPositions = [
        [-0.64, 0.42, -2.14],
        [-0.42, 0.42, -2.14],
        [0.42, 0.42, -2.14],
        [0.64, 0.42, -2.14],
      ];
      for (const [ex, ey, ez] of exhaustPositions) addExhaustTip(ex, ey, ez + 0.24, 0.1, 0.46);
      seatY = 0.58;
      gripY = seatY + 0.48;
      gripZ = seatZ + 0.4;
      break;
    }

    case 'f1': {
      // Sculpted open-wheel Formula GP Racer with Halo & Suspension Wishbones!
      add(
        extrudeProfile(
          [
            [-1.88, 0.34], [1.98, 0.32], [2.24, 0.42], [1.65, 0.62],
            [0.45, 0.78], [-0.65, 1.02], [-1.45, 0.9], [-1.88, 0.58],
          ],
          0.96,
          0.08
        ),
        primary,
        0,
        0,
        0
      );
      // Tapered nose stripe
      addSurfaceStripe(1.65, 0.62, 2.24, 0.42, 0.08, 0.22, 0, accent);
      // Sculpted sidepods with recessed radiator inlets + bargeboards
      for (const side of [-1, 1]) {
        add(makeBeveledBox(0.58, 0.36, 1.72, 0.075), secondary, side * 0.76, 0.46, -0.18);
        add(new THREE.BoxGeometry(0.42, 0.2, 0.08), boreMat, side * 0.76, 0.5, 0.67);
        add(new THREE.BoxGeometry(0.4, 0.035, 0.06), accent, side * 0.76, 0.56, 0.69);
        // Sculpted aero bargeboard blade
        add(makeBeveledBox(0.06, 0.34, 0.52, 0.015), carbon, side * 1.02, 0.44, 0.56, 0, side * 0.14, 0);
      }
      // Titanium Halo safety hoop (sweeps forward around cockpit without hiding leader!)
      const haloCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.48, 0.88, -0.26),
        new THREE.Vector3(-0.42, 0.98, 0.28),
        new THREE.Vector3(0, 0.96, 0.64),
        new THREE.Vector3(0.42, 0.98, 0.28),
        new THREE.Vector3(0.48, 0.88, -0.26),
      ]);
      add(new THREE.TubeGeometry(haloCurve, 22, 0.042, 8, false), carbon, 0, 0, 0);
      add(new THREE.CylinderGeometry(0.034, 0.038, 0.28, 8), carbon, 0, 0.84, 0.66, -0.35, 0, 0);
      // Roll-hoop airbox intake + T-camera behind head
      add(makeBeveledBox(0.28, 0.38, 0.36, 0.04), primary, 0, 1.18, -0.58);
      add(new THREE.BoxGeometry(0.16, 0.18, 0.08), boreMat, 0, 1.24, -0.4);
      add(new THREE.BoxGeometry(0.42, 0.04, 0.08), accent, 0, 1.4, -0.58);
      // Shark fin spine
      add(makeBeveledBox(0.06, 0.32, 0.82, 0.015), secondary, 0, 1.1, -1.04);
      // Multi-element front wing + endplates + nose camera pods
      add(makeBeveledBox(2.28, 0.07, 0.56, 0.02), accent, 0, 0.26, 2.08);
      add(makeBeveledBox(2.22, 0.06, 0.28, 0.015), secondary, 0, 0.36, 2.0, -0.18, 0, 0);
      for (const side of [-1, 1]) {
        add(makeBeveledBox(0.07, 0.3, 0.58, 0.02), primary, side * 1.12, 0.38, 2.08);
        add(new THREE.BoxGeometry(0.18, 0.05, 0.14), carbon, side * 0.28, 0.58, 1.65);
      }
      // High dual-element DRS rear wing + endplates + rain light
      add(makeBeveledBox(1.94, 0.08, 0.46, 0.02), accent, 0, 1.26, -1.64, -0.1, 0, 0);
      add(makeBeveledBox(1.92, 0.07, 0.24, 0.015), primary, 0, 1.38, -1.72, -0.22, 0, 0);
      for (const side of [-1, 1]) {
        add(makeBeveledBox(0.08, 0.68, 0.48, 0.02), secondary, side * 0.94, 1.0, -1.64);
      }
      wheelPositions = [
        [-1.16, 0.44, 1.48], [1.16, 0.44, 1.48],
        [-1.2, 0.46, -1.24], [1.2, 0.46, -1.24],
      ];
      // Exposed double-wishbone suspension arms
      for (const [wx, wy, wz] of wheelPositions) {
        add(new THREE.CylinderGeometry(0.028, 0.028, Math.abs(wx) * 0.95, 8), carbon, wx * 0.48, wy + 0.14, wz, 0, 0, Math.PI / 2);
        add(new THREE.CylinderGeometry(0.024, 0.024, Math.abs(wx) * 0.95, 8), carbon, wx * 0.48, wy - 0.08, wz + (wz > 0 ? -0.12 : 0.12), 0, 0, Math.PI / 2);
      }
      // Subtle F1 wing-brow winglets over front inside tire edges
      for (const side of [-1, 1]) {
        const brow = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.032, 6, 16, Math.PI * 0.52), carbon);
        brow.rotation.y = Math.PI / 2;
        brow.rotation.z = Math.PI * 0.22;
        brow.position.set(side * 0.96, 0.48, 1.48);
        g.add(brow);
      }
      addRearDiffuser(-1.8, 0.3, 1.24, 5);
      // Iconic F1 center flashing rain-light LED + subtle rear wing tips
      add(new THREE.BoxGeometry(0.18, 0.26, 0.1), taillightMat, 0, 0.54, -1.9);
      for (const side of [-1, 1]) {
        add(new THREE.BoxGeometry(0.08, 0.36, 0.06), taillightMat, side * 0.95, 1.12, -1.86);
      }
      // Nose-cone DRL LED accents
      addHeadlightDRLs(1.68, 0.54, 0.32, 0.22, 0.07);
      exhaustPositions = [[0, 0.5, -2.06]];
      addExhaustTip(0, 0.5, -1.82, 0.13, 0.44);
      seatY = 0.52;
      gripY = seatY + 0.46;
      gripZ = seatZ + 0.38;
      break;
    }

    case 'rally': {
      // Widebody Rally Turbo WRC!
      const bevel = 0.09;
      add(
        extrudeProfile(
          [
            [-1.78, 0.42], [1.78, 0.4], [1.84, 0.84], [1.15, 0.96],
            [0.65, 1.05], [-1.05, 1.06], [-1.72, 1.0], [-1.82, 0.7],
          ],
          2.14,
          bevel
        ),
        primary,
        0,
        0,
        0
      );
      // Rally stripes + hood scoop + red tow hook
      addSurfaceStripe(1.84, 0.84, 1.15, 0.96, bevel, 0.28, -0.34, accent);
      addSurfaceStripe(1.84, 0.84, 1.15, 0.96, bevel, 0.28, 0.34, accent);
      add(makeBeveledBox(0.62, 0.14, 0.46, 0.03), secondary, 0, 1.08, 1.15, 0.14, 0, 0);
      add(new THREE.TorusGeometry(0.06, 0.02, 6, 12), stdMat('#ef4444', 0.25, 0.5), 0.54, 0.48, 1.88);
      addFrontGrille(1.84, 0.58, 1.38, 0.22, 3, darkMetal);
      addHeadlightDRLs(1.82, 0.78, 0.76, 0.38, 0.12);
      // 4 iconic glowing rally fog light pods on front bar!
      for (const fx of [-0.54, -0.18, 0.18, 0.54]) {
        add(new THREE.CylinderGeometry(0.115, 0.115, 0.12, 12), carbon, fx, 0.76, 1.85, Math.PI / 2, 0, 0);
        add(new THREE.CylinderGeometry(0.092, 0.092, 0.08, 12), amberMat, fx, 0.76, 1.9, Math.PI / 2, 0, 0);
      }
      add(makeBeveledBox(1.8, 0.4, 0.5, 0.04), glass, 0, 1.17, 0.58, -0.45, 0, 0);
      // Big rally box wing
      add(makeBeveledBox(2.08, 0.12, 0.5, 0.025), accent, 0, 1.48, -1.58, -0.08, 0, 0);
      add(makeBeveledBox(0.1, 0.5, 0.46, 0.02), secondary, -0.98, 1.24, -1.58);
      add(makeBeveledBox(0.1, 0.5, 0.46, 0.02), secondary, 0.98, 1.24, -1.58);
      // Colored rally mudflaps behind all 4 wheels
      for (const [wx, , wz] of wheelPositions) {
        add(new THREE.BoxGeometry(0.38, 0.32, 0.04), accent, wx, 0.32, wz - 0.48);
      }
      addSideSkirtsAndHaunches(1.07, 0.36, 1.8, secondary);
      addRearDiffuser(-1.76, 0.38, 1.86, 4);
      addRearTailBar(-1.84, 0.78, 1.84, 0.12);
      exhaustPositions = [
        [-0.58, 0.46, -2.02],
        [0.58, 0.46, -2.02],
      ];
      for (const [ex, ey, ez] of exhaustPositions) addExhaustTip(ex, ey, ez + 0.24, 0.115, 0.46);
      seatY = 0.68;
      gripY = seatY + 0.48;
      gripZ = seatZ + 0.4;
      break;
    }

    case 'cyber': {
      // Angular Cyber Interceptor with glowing neon blades!
      add(
        extrudeProfile(
          [
            [-1.94, 0.34], [1.98, 0.3], [2.1, 0.56], [1.35, 0.88],
            [0.2, 1.04], [-1.3, 1.06], [-1.96, 0.84],
          ],
          2.1,
          0.06
        ),
        primary,
        0,
        0,
        0
      );
      // Glowing cyan/magenta neon blades framing the wedge
      const neonPink = stdMat(def.secondary, 0.12, 0.3, def.secondary, 1.75);
      add(new THREE.BoxGeometry(2.12, 0.07, 0.14), accent, 0, 0.52, 2.1);
      add(new THREE.BoxGeometry(0.08, 0.08, 3.65), accent, -1.09, 0.54, 0.04);
      add(new THREE.BoxGeometry(0.08, 0.08, 3.65), accent, 1.09, 0.54, 0.04);
      // Flush rear synthwave louver slats + neon glow ribs
      for (let i = 0; i < 4; i++) {
        add(new THREE.BoxGeometry(1.18, 0.035, 0.1), carbon, 0, 1.13 - i * 0.03, -0.96 - i * 0.22);
        add(new THREE.BoxGeometry(0.9, 0.02, 0.03), neonPink, 0, 1.13 - i * 0.03, -1.02 - i * 0.22);
      }
      addFrontGrille(2.02, 0.4, 1.54, 0.16, 2, accent);
      addHeadlightDRLs(2.06, 0.58, 0.72, 0.48, 0.09);
      add(makeBeveledBox(1.76, 0.32, 0.56, 0.03), glassMat(0.75, '#0c1b3a'), 0, 1.04, 0.64, -0.64, 0, 0);
      add(makeBeveledBox(2.18, 0.09, 0.38, 0.02), accent, 0, 1.26, -1.78, -0.1, 0, 0);
      for (const side of [-1, 1]) {
        add(makeBeveledBox(0.07, 0.28, 0.42, 0.015), neonPink, side * 1.09, 1.2, -1.78);
      }
      addSideSkirtsAndHaunches(1.05, 0.3, 1.88, secondary);
      addRearDiffuser(-1.86, 0.32, 1.9, 5);
      addRearTailBar(-1.96, 0.72, 1.9, 0.11);
      exhaustPositions = [
        [-0.58, 0.44, -2.14],
        [-0.36, 0.44, -2.14],
        [0.36, 0.44, -2.14],
        [0.58, 0.44, -2.14],
      ];
      for (const [ex, ey, ez] of exhaustPositions) addExhaustTip(ex, ey, ez + 0.24, 0.09, 0.46);
      seatY = 0.56;
      gripY = seatY + 0.48;
      gripZ = seatZ + 0.4;
      break;
    }

    case 'truck': {
      // Baja Trophy Truck with bullbar, roof LED bar, bypass shocks & spare tire!
      const bevel = 0.09;
      add(
        extrudeProfile(
          [
            [-1.92, 0.54], [1.94, 0.54], [1.96, 1.08], [1.1, 1.18],
            [0.4, 1.22], [-0.45, 1.22], [-0.55, 1.04], [-1.92, 1.04],
          ],
          2.22,
          bevel
        ),
        primary,
        0,
        0,
        0
      );
      addSurfaceStripe(1.96, 1.08, 1.1, 1.18, bevel, 0.32, 0, secondary);
      // Heavy chrome front bullbar + skid plate
      add(makeBeveledBox(2.08, 0.38, 0.24, 0.04), chrome, 0, 0.72, 2.04);
      add(makeBeveledBox(1.42, 0.24, 0.46, 0.03), stdMat('#94a3b8', 0.35, 0.8), 0, 0.46, 1.88, 0.42, 0, 0);
      addFrontGrille(1.96, 0.88, 1.48, 0.24, 3, chrome);
      addHeadlightDRLs(1.96, 0.94, 0.82, 0.38, 0.14);
      // Spare off-road tire angled in rear bed + X-straps!
      const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 18), stdMat('#111827', 0.85, 0.05));
      spare.position.set(0, 1.16, -1.35);
      spare.rotation.x = 0.55;
      g.add(spare);
      for (const s of [-0.65, 0.65]) {
        add(new THREE.BoxGeometry(0.05, 0.04, 0.95), stdMat('#f97316', 0.5, 0.2), 0, 1.38, -1.26, 0.55, s, 0);
      }
      // Tubular chrome roll bar behind driver + diagonal bed braces
      const roll = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.82, 1.05, -0.58),
        new THREE.Vector3(-0.82, 1.74, -0.58),
        new THREE.Vector3(0.82, 1.74, -0.58),
        new THREE.Vector3(0.82, 1.05, -0.58),
      ]);
      add(new THREE.TubeGeometry(roll, 18, 0.065, 8, false), chrome, 0, 0, 0);
      for (const side of [-0.82, 0.82]) {
        const brace = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side, 1.66, -0.58),
          new THREE.Vector3(side, 1.08, -1.78),
        ]);
        add(new THREE.TubeGeometry(brace, 8, 0.048, 8, false), chrome, 0, 0, 0);
      }
      // Roof-mounted high-output LED lightbar
      add(makeBeveledBox(1.52, 0.16, 0.18, 0.025), darkMetal, 0, 1.8, -0.58);
      add(new THREE.BoxGeometry(1.4, 0.1, 0.08), drlMat, 0, 1.8, -0.49);
      wheelPositions = [
        [-1.2, 0.54, 1.38], [1.2, 0.54, 1.38],
        [-1.24, 0.54, -1.26], [1.24, 0.54, -1.26],
      ];
      // Visible gold bypass shock absorbers above suspension
      for (const [wx, wy, wz] of wheelPositions) {
        add(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 8), gold, wx * 0.78, wy + 0.28, wz, 0, 0, wx > 0 ? 0.2 : -0.2);
      }
      addSideSkirtsAndHaunches(1.11, 0.46, 1.85, secondary);
      addRearDiffuser(-1.84, 0.48, 1.94, 4);
      addRearTailBar(-1.92, 0.86, 1.96, 0.14);
      exhaustPositions = [
        [-0.68, 0.54, -2.14],
        [0.68, 0.54, -2.14],
      ];
      for (const [ex, ey, ez] of exhaustPositions) addExhaustTip(ex, ey, ez + 0.24, 0.125, 0.46);
      seatY = 0.84;
      gripY = seatY + 0.48;
      gripZ = seatZ + 0.42;
      break;
    }

    case 'roadster': {
      // Classic 60s Open-Top Convertible Roadster!
      const bevel = 0.11;
      add(
        extrudeProfile(
          [
            [-1.82, 0.36], [1.88, 0.36], [1.96, 0.68], [1.3, 0.86],
            [0.3, 0.88], [-0.9, 0.88], [-1.72, 0.84], [-1.86, 0.62],
          ],
          1.98,
          bevel
        ),
        primary,
        0,
        0,
        0
      );
      // Classic dual thin cream stripes on beveled hood & rear deck
      for (const sx of [-0.18, 0.18]) {
        addSurfaceStripe(1.96, 0.68, 1.3, 0.86, bevel, 0.1, sx, secondary);
        addSurfaceStripe(-0.9, 0.88, -1.72, 0.84, bevel, 0.1, sx, secondary);
      }
      // Chrome bumpers with classic overriders
      add(makeBeveledBox(1.92, 0.18, 0.22, 0.05), chrome, 0, 0.42, 2.0);
      add(makeBeveledBox(1.88, 0.18, 0.2, 0.05), chrome, 0, 0.44, -1.92);
      for (const side of [-0.52, 0.52]) {
        add(makeBeveledBox(0.1, 0.28, 0.16, 0.03), chrome, side, 0.46, 2.08);
        add(makeBeveledBox(0.1, 0.26, 0.14, 0.03), chrome, side, 0.46, -1.98);
      }
      // Iconic egg-crate chrome grille + round halo headlights
      addFrontGrille(1.95, 0.62, 1.04, 0.24, 3, chrome);
      for (const side of [-0.74, 0.74]) {
        add(new THREE.TorusGeometry(0.16, 0.032, 8, 18), chrome, side, 0.72, 1.94);
        add(new THREE.CylinderGeometry(0.135, 0.135, 0.08, 14), headlightMat, side, 0.72, 1.9, Math.PI / 2, 0, 0);
        // Side fender chrome vents
        add(new THREE.BoxGeometry(0.06, 0.14, 0.34), chrome, side * 1.34, 0.72, 0.86);
      }
      // Chrome-framed low curved windshield + twin roll hoops
      add(makeBeveledBox(1.62, 0.34, 0.14, 0.03), glass, 0, 1.04, 0.52, -0.45, 0, 0);
      add(new THREE.BoxGeometry(1.66, 0.035, 0.06), chrome, 0, 1.2, 0.46);
      for (const side of [-0.46, 0.46]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 18, Math.PI), chrome);
        hoop.position.set(side, 0.9, -0.68);
        g.add(hoop);
      }
      addSideSkirtsAndHaunches(0.99, 0.32, 1.76, primary);
      addRearDiffuser(-1.76, 0.34, 1.56, 3);
      addRearTailBar(-1.86, 0.68, 1.62, 0.1);
      exhaustPositions = [
        [-0.48, 0.42, -2.1],
        [0.48, 0.42, -2.1],
      ];
      for (const [ex, ey, ez] of exhaustPositions) addExhaustTip(ex, ey, ez + 0.22, 0.1, 0.46);
      seatY = 0.58;
      gripY = seatY + 0.48;
      gripZ = seatZ + 0.4;
      break;
    }

    case 'warrig': {
      // Armored Twisted Metal War-Rig with ramming plow, smokestacks & rocket racks!
      add(
        extrudeProfile(
          [
            [-1.98, 0.46], [1.85, 0.44], [1.95, 1.04], [0.8, 1.18],
            [-0.45, 1.24], [-1.85, 1.18], [-2.02, 0.78],
          ],
          2.24,
          0.07
        ),
        primary,
        0,
        0,
        0
      );
      // Giant sloped steel ramming plow + serrated teeth!
      add(makeBeveledBox(2.42, 0.72, 0.42, 0.03), secondary, 0, 0.52, 2.04, 0.38, 0, 0);
      for (let i = -4; i <= 4; i++) {
        add(new THREE.ConeGeometry(0.08, 0.26, 6), chrome, i * 0.25, 0.22, 2.28, Math.PI / 2, 0, 0);
      }
      // Heavy armored front grille slats + amber headlights
      addFrontGrille(1.94, 0.96, 1.38, 0.26, 5, stdMat('#64748b', 0.4, 0.8));
      addHeadlightDRLs(1.94, 0.98, 0.84, 0.36, 0.12);
      // Twin towering vertical diesel smokestacks + heat shields
      for (const side of [-1.06, 1.06]) {
        add(new THREE.CylinderGeometry(0.115, 0.13, 1.42, 12), chrome, side, 1.4, -0.82);
        add(new THREE.CylinderGeometry(0.15, 0.15, 0.65, 12, 1, true), darkMetal, side, 1.18, -0.82);
        // Side-mounted armored quad rocket launcher pods!
        add(makeBeveledBox(0.36, 0.34, 0.98, 0.03), darkMetal, side * 1.12, 1.04, 0.15);
        for (const ox of [-0.08, 0.08]) {
          for (const oy of [-0.08, 0.08]) {
            add(new THREE.CylinderGeometry(0.058, 0.058, 0.16, 8), accent, side * 1.12 + ox, 1.04 + oy, 0.66, Math.PI / 2, 0, 0);
          }
        }
        // Bolted armor flank plates
        add(makeBeveledBox(0.08, 0.36, 1.1, 0.02), secondary, side * 1.12, 0.72, -0.92);
      }
      // Glowing amber cab warning markers
      for (const mx of [-0.4, 0, 0.4]) {
        add(new THREE.BoxGeometry(0.14, 0.07, 0.08), amberMat, mx, 1.24, 0.78);
      }
      addSideSkirtsAndHaunches(1.12, 0.38, 1.9, secondary);
      addRearDiffuser(-1.92, 0.4, 1.98, 4);
      addRearTailBar(-2.0, 0.84, 1.96, 0.14);
      exhaustPositions = [
        [-0.62, 0.5, -2.2],
        [0.62, 0.5, -2.2],
      ];
      for (const [ex, ey, ez] of exhaustPositions) addExhaustTip(ex, ey, ez + 0.24, 0.135, 0.48);
      seatY = 0.84;
      gripY = seatY + 0.48;
      gripZ = seatZ + 0.42;
      break;
    }

    default: {
      // Le Mans Hyper-Jet Endurance Prototype (lmp)!
      const bevel = 0.09;
      add(
        extrudeProfile(
          [
            [-1.92, 0.32], [1.95, 0.28], [2.06, 0.5], [1.3, 0.82],
            [0.35, 1.08], [-0.95, 1.04], [-1.85, 0.84], [-1.96, 0.52],
          ],
          2.14,
          bevel
        ),
        primary,
        0,
        0,
        0
      );
      // Center endurance stripe on beveled nose
      addSurfaceStripe(2.06, 0.5, 1.3, 0.82, bevel, 0.34, 0, secondary);
      // Central LMP shark fin with accent sponsor trim!
      add(makeBeveledBox(0.08, 0.58, 1.54, 0.02), secondary, 0, 1.2, -1.04);
      add(new THREE.BoxGeometry(0.095, 0.12, 1.4), accent, 0, 1.36, -1.08);
      // Roof snorkel intake scoop
      add(makeBeveledBox(0.28, 0.2, 0.44, 0.03), secondary, 0, 1.18, -0.34);
      add(new THREE.BoxGeometry(0.18, 0.11, 0.08), boreMat, 0, 1.18, -0.12);
      // Front aero splitter & endurance number glow strips
      add(makeBeveledBox(2.26, 0.08, 0.56, 0.02), carbon, 0, 0.22, 1.92);
      addFrontGrille(2.02, 0.38, 1.26, 0.18, 2, darkMetal);
      addHeadlightDRLs(1.94, 0.62, 0.78, 0.4, 0.12);
      // Active-aero rear wing + massive sculpted endplates
      add(makeBeveledBox(2.2, 0.09, 0.48, 0.02), secondary, 0, 1.3, -1.78, -0.1, 0, 0);
      for (const side of [-1, 1]) {
        add(makeBeveledBox(0.07, 0.56, 0.62, 0.015), carbon, side * 1.1, 1.08, -1.76);
        add(makeBeveledBox(0.07, 0.34, 0.28, 0.015), carbon, side * 0.54, 1.1, -1.7);
        // Sculpted LMP front fender louver vents
        add(makeBeveledBox(0.32, 0.04, 0.44, 0.01), boreMat, side * 0.82, 0.96, 1.28, 0.25, 0, 0);
      }
      add(makeBeveledBox(1.58, 0.32, 0.62, 0.04), glass, 0, 1.04, 0.62, -0.62, 0, 0);
      addSideSkirtsAndHaunches(1.07, 0.28, 1.9, secondary);
      addRearDiffuser(-1.86, 0.3, 1.92, 6);
      addRearTailBar(-1.94, 0.68, 1.9, 0.11);
      exhaustPositions = [
        [-0.56, 0.4, -2.14],
        [-0.36, 0.4, -2.14],
        [0.36, 0.4, -2.14],
        [0.56, 0.4, -2.14],
      ];
      for (const [ex, ey, ez] of exhaustPositions) addExhaustTip(ex, ey, ez + 0.24, 0.088, 0.46);
      seatY = 0.56;
      gripY = seatY + 0.48;
      gripZ = seatZ + 0.4;
      break;
    }
  }

  // Sculpted 3D wheel arches / fender flares wrapping over each wheel on closed-wheel 4-wheel cars!
  if (!isBike && def.style !== 'f1') {
    const flareMat =
      def.style === 'truck' || def.style === 'warrig' || def.style === 'rally' ? secondary : primary;
    const flareThick = def.style === 'truck' || def.style === 'warrig' ? 0.105 : 0.082;
    for (const [wx, wy, wz] of wheelPositions) {
      addWheelArch(wx, wy, wz, wheelRadius, flareMat, flareThick);
    }
  }

  // Shared detailed cockpit: bucket seat, sculpted bolsters, dashboard gauges, center console & racing steering wheel!
  if (!isBike) {
    // Axles connecting wheels underneath
    if (def.style !== 'f1') {
      for (const [wx, wy, wz] of wheelPositions) {
        add(new THREE.CylinderGeometry(0.055, 0.055, Math.abs(wx) * 0.9, 8), darkMetal, wx * 0.5, wy, wz, 0, 0, Math.PI / 2);
      }
    }
    // Sculpted bucket seat + side bolsters + headrest
    add(makeBeveledBox(0.9, 0.58, 0.2, 0.05), darkMetal, 0, seatY + 0.26, seatZ - 0.44, -0.18, 0, 0);
    for (const side of [-1, 1]) {
      add(makeBeveledBox(0.14, 0.42, 0.42, 0.04), darkMetal, side * 0.44, seatY + 0.2, seatZ - 0.18);
    }
    add(makeBeveledBox(0.42, 0.2, 0.14, 0.04), accent, 0, seatY + 0.62, seatZ - 0.5, -0.18, 0, 0);

    // Sculpted cockpit dashboard cowling + telemetry screen + twin round gauges
    add(makeBeveledBox(1.36, 0.22, 0.36, 0.045), darkMetal, 0, seatY + 0.36, seatZ + 0.68, -0.18, 0, 0);
    add(new THREE.BoxGeometry(0.38, 0.11, 0.04), stdMat('#00f5ff', 0.15, 0.2, '#00f5ff', 1.3), 0, seatY + 0.42, seatZ + 0.56, -0.35, 0, 0);
    for (const gx of [-0.34, 0.34]) {
      add(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 12), chrome, gx, seatY + 0.42, seatZ + 0.57, Math.PI / 2 - 0.35, 0, 0);
      add(new THREE.CircleGeometry(0.052, 12), stdMat('#38bdf8', 0.1, 0.2, '#38bdf8', 1.15), gx, seatY + 0.42, seatZ + 0.545, -0.35, 0, 0);
    }
    // Steering column + racing steering wheel with spokes & red 12-o'clock marker!
    add(new THREE.CylinderGeometry(0.048, 0.06, 0.58, 8), darkMetal, 0, seatY + 0.28, seatZ + 0.56, -0.58, 0, 0);
    const sWheel = new THREE.Group();
    sWheel.position.set(0, seatY + 0.46, seatZ + 0.38);
    sWheel.rotation.x = 0.42;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.036, 10, 22), stdMat('#0f172a', 0.62, 0.22));
    sWheel.add(rim);
    // Red 12-o'clock top centering marker
    const topMark = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.082), stdMat('#ef4444', 0.35, 0.2));
    topMark.position.set(0, 0.21, 0);
    sWheel.add(topMark);
    // Metallic 3-spoke center hub
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.045, 12), carbon);
    hub.rotation.x = Math.PI / 2;
    sWheel.add(hub);
    for (const ang of [0, (Math.PI * 2) / 3, -(Math.PI * 2) / 3]) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.18, 0.025), stdMat('#cbd5e1', 0.2, 0.85));
      sp.position.set(Math.sin(ang) * 0.1, -Math.cos(ang) * 0.1, 0);
      sp.rotation.z = ang;
      sWheel.add(sp);
    }
    g.add(sWheel);
  }

  return { group: g, seatY, seatZ, wheelPositions, isBike, exhaustPositions, gripX, gripY, gripZ };
}

function buildDriver(
  charDef: CharacterDef,
  skin: CharacterSkin,
  seatY: number,
  seatZ: number,
  bodyMaterials: THREE.MeshStandardMaterial[],
  gripX = 0.2,
  gripY = seatY + 0.48,
  gripZ = seatZ + 0.4
): { driver: THREE.Group; head: THREE.Group } {
  const driver = new THREE.Group();
  driver.position.set(0, seatY, seatZ);

  const fabric = getFabricBumpTexture();
  const primary = stdMat(skin.primary, 0.46, 0.14, undefined, 0, fabric);
  const secondary = stdMat(skin.secondary, 0.5, 0.12, undefined, 0, fabric);
  const accent = stdMat(skin.accent, 0.26, 0.5);
  const skinTone = stdMat('#f6c9a5', 0.52, 0.04);
  const innerEarMat = stdMat('#e8ae8e', 0.65, 0.02);
  const gold = goldMat();
  const chrome = chromeMat();
  bodyMaterials.push(primary, secondary, accent);

  // Cute chubby Mario-style chibi proportions!
  const scale = charDef.weightClass === 'Heavy' ? 1.1 : charDef.weightClass === 'Light' ? 0.92 : 1.0;
  driver.scale.setScalar(scale);

  const localGripY = (gripY - seatY) / scale;
  const localGripZ = (gripZ - seatZ) / scale;
  const localGripX = gripX / scale;

  // Plump torso + tailored high collar + sash belt + brass coat buttons
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), primary);
  torso.scale.set(0.96, 1.08, 0.88);
  torso.position.set(0, 0.44, -0.04);
  torso.castShadow = true;
  driver.add(torso);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.14, 16), secondary);
  collar.position.set(0, 0.78, -0.02);
  driver.add(collar);

  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.405, 0.405, 0.1, 18), accent);
  sash.position.set(0, 0.32, -0.04);
  driver.add(sash);
  const buckle = new THREE.Mesh(makeBeveledBox(0.14, 0.12, 0.06, 0.015), gold);
  buckle.position.set(0, 0.32, 0.36);
  driver.add(buckle);

  // Double-breasted front button dots
  for (const bx of [-0.1, 0.1]) {
    for (const by of [0.46, 0.6]) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), gold);
      btn.position.set(bx, by, 0.34);
      driver.add(btn);
    }
  }

  // Tailored rounded shoulder pads / epaulettes + arms + crisp gloved hands gripping steering wheel/handlebars!
  for (const side of [-1, 1]) {
    const shPad = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), primary);
    shPad.position.set(side * 0.38, 0.64, -0.02);
    driver.add(shPad);

    const start = new THREE.Vector3(side * 0.38, 0.6, 0.0);
    const end = new THREE.Vector3(side * localGripX, Math.max(0.36, localGripY), Math.max(0.28, localGripZ));
    const mid = start.clone().lerp(end, 0.52);
    mid.y -= 0.08;
    mid.x += side * 0.08;
    const armCurve = new THREE.CatmullRomCurve3([start, mid, end]);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.092, 10, false), primary);
    arm.castShadow = true;
    driver.add(arm);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.024, 6, 12), accent);
    cuff.position.copy(end).lerp(mid, 0.18);
    cuff.lookAt(end);
    driver.add(cuff);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), secondary);
    glove.position.copy(end);
    glove.castShadow = true;
    driver.add(glove);
  }

  // Big adorable chibi head!
  const head = new THREE.Group();
  head.position.set(0, 1.0, 0.0);
  driver.add(head);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 20), skinTone);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Cute sculpted ears with inner ear tint
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), skinTone);
    ear.scale.set(0.65, 1.0, 0.8);
    ear.position.set(side * 0.38, 0.0, -0.02);
    head.add(ear);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), innerEarMat);
    inner.scale.set(0.55, 0.8, 0.5);
    inner.position.set(side * 0.415, 0.0, 0.01);
    head.add(inner);
  }

  // Cute round nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), skinTone);
  nose.position.set(0, -0.02, 0.38);
  head.add(nose);

  // Layered expressive eyes: white sclera + colored iris + dark pupil + dual white catchlights!
  const scleraMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.12, clearcoat: 1.0 });
  const irisMat = new THREE.MeshPhysicalMaterial({ color: skin.visorOrEye, roughness: 0.08, clearcoat: 1.0 });
  const pupilMat = stdMat('#090d16', 0.12, 0.2);
  const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekMat = stdMat('#f28482', 0.65, 0.02);

  // Expressive brow tint & angle by leader personality
  const browColor =
    charDef.archetype === 'washington' || charDef.archetype === 'marie'
      ? '#e2e8f0'
      : charDef.archetype === 'caesar' || charDef.archetype === 'victoria' || charDef.archetype === 'napoleon'
        ? '#4a2f1d'
        : '#1c1917';
  const browTilt =
    charDef.archetype === 'nobunaga' || charDef.archetype === 'genghis'
      ? 0.34
      : charDef.archetype === 'caesar' || charDef.archetype === 'joan'
        ? 0.18
        : charDef.archetype === 'cleopatra' || charDef.archetype === 'marie' || charDef.archetype === 'victoria'
          ? -0.14
          : 0.08;
  const browMat = stdMat(browColor, 0.75, 0.05);

  for (const side of [-1, 1]) {
    const eyeX = side * 0.145;
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), scleraMat);
    sclera.scale.set(0.95, 1.08, 0.58);
    sclera.position.set(eyeX, 0.08, 0.335);
    head.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), irisMat);
    iris.scale.set(0.92, 1.05, 0.45);
    iris.position.set(eyeX, 0.075, 0.372);
    head.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), pupilMat);
    pupil.scale.set(1.0, 1.0, 0.5);
    pupil.position.set(eyeX, 0.075, 0.39);
    head.add(pupil);

    const catch1 = new THREE.Mesh(new THREE.SphereGeometry(0.021, 6, 6), catchMat);
    catch1.position.set(eyeX + 0.02, 0.102, 0.402);
    head.add(catch1);

    const catch2 = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), catchMat);
    catch2.position.set(eyeX - 0.016, 0.056, 0.4);
    head.add(catch2);

    // Expressive curved eyebrows
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.105, 4, 8), browMat);
    brow.position.set(eyeX, 0.195, 0.34);
    brow.rotation.set(0, 0, Math.PI / 2 - side * browTilt);
    head.add(brow);

    // Soft rosy cheeks
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), cheekMat);
    cheek.scale.set(1.25, 0.72, 0.38);
    cheek.position.set(side * 0.215, -0.05, 0.305);
    head.add(cheek);
  }

  // Subtle cute smile arc (omitted when covered by mustache/beard)
  if (charDef.archetype !== 'genghis') {
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.012, 6, 12, Math.PI * 0.78),
      stdMat('#9a3412', 0.5, 0.05)
    );
    smile.rotation.z = Math.PI * 1.11;
    smile.position.set(0, -0.105, 0.365);
    head.add(smile);
  }

  // Helpers for back hair & capes so every leader looks AMAZING from behind while racing!
  const addEpaulettes = (mat: THREE.Material = gold) => {
    for (const side of [-1, 1]) {
      const ep = new THREE.Mesh(makeBeveledBox(0.24, 0.08, 0.22, 0.02), mat);
      ep.position.set(side * 0.38, 0.74, -0.02);
      ep.rotation.z = side * -0.22;
      driver.add(ep);
    }
  };
  const addCape = (capeMat: THREE.Material, trimMat: THREE.Material = gold, width = 0.78, len = 0.74) => {
    const cape = new THREE.Mesh(makeBeveledBox(width, len, 0.08, 0.025), capeMat);
    cape.position.set(0, 0.44, -0.44);
    cape.rotation.x = 0.28;
    cape.castShadow = true;
    driver.add(cape);
    const hem = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, 0.075, 0.095), trimMat);
    hem.position.set(0, 0.44 - len * 0.44, -0.44 - len * 0.12);
    hem.rotation.x = 0.28;
    driver.add(hem);
    const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.06, 12), trimMat);
    clasp.rotation.x = Math.PI / 2;
    clasp.position.set(0, 0.72, -0.42);
    driver.add(clasp);
  };

  // Iconic Chibi Historical World Leader headgear, full 360° hair, capes & regalia!
  switch (charDef.archetype) {
    case 'caesar': {
      const hairMat = stdMat('#5c3a21', 0.72, 0.06);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.415, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
      hair.position.set(0, 0.04, -0.03);
      head.add(hair);
      // Sculpted Roman nape curls wrapping around back of head
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.38;
        const lock = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), hairMat);
        lock.position.set(Math.sin(a) * 0.35, -0.1, -Math.cos(a) * 0.34);
        head.add(lock);
      }
      // Golden laurel wreath with sculpted individual leaf blades
      const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.044, 8, 24), gold);
      wreath.rotation.x = Math.PI / 2 - 0.24;
      wreath.position.set(0, 0.22, 0);
      head.add(wreath);
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 1.65 - Math.PI * 0.825;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.13, 5), gold);
        leaf.position.set(Math.sin(ang) * 0.435, 0.24 + Math.cos(ang) * 0.06, Math.cos(ang) * 0.42);
        leaf.rotation.set(0.35, ang, ang > 0 ? -0.6 : 0.6);
        head.add(leaf);
      }
      addCape(primary, gold, 0.82, 0.78);
      addEpaulettes(gold);
      break;
    }
    case 'cleopatra': {
      // Sculpted striped Egyptian nemes headdress with side lappets & back tail
      const nemes = new THREE.Mesh(new THREE.CylinderGeometry(0.415, 0.49, 0.58, 16), primary);
      nemes.position.set(0, 0.11, -0.06);
      head.add(nemes);
      // Horizontal royal blue/secondary stripes across nemes
      for (let i = 0; i < 3; i++) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.44 + i * 0.015, 0.035, 6, 20), secondary);
        band.rotation.x = Math.PI / 2;
        band.position.set(0, 0.22 - i * 0.14, -0.06);
        head.add(band);
      }
      // Side lappets framing shoulders & structured back nemes tail
      for (const side of [-1, 1]) {
        const lappet = new THREE.Mesh(makeBeveledBox(0.16, 0.46, 0.18, 0.03), primary);
        lappet.position.set(side * 0.38, -0.22, 0.02);
        head.add(lappet);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.06, 0.195), secondary);
        strip.position.set(side * 0.38, -0.24, 0.02);
        head.add(strip);
      }
      const tail = new THREE.Mesh(makeBeveledBox(0.24, 0.48, 0.14, 0.03), secondary);
      tail.position.set(0, -0.24, -0.44);
      tail.rotation.x = 0.22;
      head.add(tail);
      // Gleaming golden cobra (uraeus) crest with glowing ruby eye
      const cobra = new THREE.Mesh(new THREE.OctahedronGeometry(0.095), gold);
      cobra.position.set(0, 0.42, 0.35);
      head.add(cobra);
      const ruby = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), stdMat('#ef4444', 0.1, 0.3, '#ef4444', 1.2));
      ruby.position.set(0, 0.42, 0.42);
      head.add(ruby);
      // Bejeweled royal collar (usekh)
      const usekh = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 8, 20), gold);
      usekh.rotation.x = Math.PI / 2 - 0.15;
      usekh.position.set(0, 0.72, 0.02);
      driver.add(usekh);
      break;
    }
    case 'napoleon': {
      const hairMat = stdMat('#4a2f1d', 0.74, 0.05);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.41, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
      hair.position.set(0, 0.02, -0.05);
      head.add(hair);
      for (let i = -2; i <= 2; i++) {
        const curl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), hairMat);
        curl.position.set(i * 0.14, -0.1, -0.34);
        head.add(curl);
      }
      // Oversized iconic bicorne hat with gold trim & tricolor cockade
      const hat = new THREE.Mesh(makeBeveledBox(0.98, 0.4, 0.32, 0.06), stdMat('#1e293b', 0.62, 0.15));
      hat.position.set(0, 0.4, 0.02);
      head.add(hat);
      const hatTrim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.34), gold);
      hatTrim.position.set(0, 0.24, 0.02);
      head.add(hatTrim);
      const cockade = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.06, 14), accent);
      cockade.rotation.x = Math.PI / 2;
      cockade.position.set(0, 0.44, 0.2);
      head.add(cockade);
      const cockadeMid = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.072, 12), stdMat('#f8fafc', 0.5, 0.1));
      cockadeMid.rotation.x = Math.PI / 2;
      cockadeMid.position.set(0, 0.44, 0.205);
      head.add(cockadeMid);
      addEpaulettes(gold);
      addCape(stdMat('#1e293b', 0.65, 0.1), accent, 0.72, 0.6);
      break;
    }
    case 'lincoln': {
      const hairMat = stdMat('#1c1917', 0.85, 0.05);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.41, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), hairMat);
      hair.position.set(0, 0.02, -0.05);
      head.add(hair);
      for (let i = -3; i <= 3; i++) {
        const lock = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), hairMat);
        lock.position.set(i * 0.11, -0.14, -0.34);
        head.add(lock);
      }
      // Towering stovepipe top hat + satin ribbon band & gold buckle
      const hatMat = stdMat('#0f172a', 0.68, 0.12);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.53, 0.07, 22), hatMat);
      brim.position.set(0, 0.32, 0);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.32, 0.72, 20), hatMat);
      top.position.set(0, 0.7, 0);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.33, 0.11, 20), stdMat('#334155', 0.32, 0.35));
      band.position.set(0, 0.41, 0);
      const hatBuckle = new THREE.Mesh(makeBeveledBox(0.11, 0.09, 0.04, 0.01), gold);
      hatBuckle.position.set(0, 0.41, 0.34);
      // Iconic chinstrap beard
      const beard = new THREE.Mesh(
        new THREE.SphereGeometry(0.37, 14, 10, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.46),
        hairMat
      );
      beard.position.set(0, -0.08, 0.06);
      head.add(brim, top, band, hatBuckle, beard);
      // Classic bow tie + frock coat back coattails
      const bowtie = new THREE.Mesh(makeBeveledBox(0.24, 0.09, 0.07, 0.02), stdMat('#0f172a', 0.55, 0.1));
      bowtie.position.set(0, 0.72, 0.29);
      driver.add(bowtie);
      addCape(stdMat('#1e293b', 0.7, 0.1), accent, 0.68, 0.58);
      break;
    }
    case 'victoria': {
      const hairMat = stdMat('#5c3a21', 0.7, 0.06);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.415, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
      hair.position.set(0, 0.04, -0.04);
      head.add(hair);
      // Sculpted braided Victorian chignon bun on back of head!
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), hairMat);
      bun.position.set(0, -0.02, -0.4);
      const bunRibbon = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.032, 6, 16), gold);
      bunRibbon.position.set(0, -0.02, -0.32);
      head.add(bun, bunRibbon);
      // Regal jeweled velvet crown!
      const velvet = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 10), stdMat('#9f1239', 0.75, 0.1));
      velvet.scale.set(1, 0.72, 1);
      velvet.position.set(0, 0.48, 0);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.22, 0.26, 10), gold);
      crown.position.set(0, 0.44, 0);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.085), stdMat('#38bdf8', 0.08, 0.3, '#38bdf8', 1.4));
      gem.position.set(0, 0.46, 0.26);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), gold);
      orb.position.set(0, 0.68, 0);
      head.add(velvet, crown, gem, orb);
      // Ermine-trimmed royal mantle cape with clasp
      addCape(primary, stdMat('#f8fafc', 0.85, 0.05), 0.84, 0.78);
      addEpaulettes(stdMat('#f8fafc', 0.85, 0.05));
      break;
    }
    case 'nobunaga': {
      const armorMat = stdMat('#18181b', 0.26, 0.78);
      // Samurai kabuto dome + tiered neck-guard shikoro wrapping around BACK!
      const kabuto = new THREE.Mesh(new THREE.SphereGeometry(0.425, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), armorMat);
      kabuto.position.set(0, 0.08, 0);
      head.add(kabuto);
      for (let t = 0; t < 3; t++) {
        const guard = new THREE.Mesh(
          new THREE.CylinderGeometry(0.44 + t * 0.04, 0.48 + t * 0.045, 0.095, 16, 1, true, Math.PI * 0.48, Math.PI * 1.04),
          t % 2 === 0 ? armorMat : primary
        );
        guard.position.set(0, -0.02 - t * 0.085, -0.04);
        head.add(guard);
      }
      // Sweeping golden crescent samurai horns (maedate)
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.5, 8), gold);
        horn.position.set(side * 0.24, 0.5, 0.2);
        horn.rotation.z = side * -0.55;
        horn.rotation.x = 0.22;
        head.add(horn);
      }
      const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12), gold);
      crest.rotation.x = Math.PI / 2;
      crest.position.set(0, 0.34, 0.4);
      head.add(crest);
      // Fierce samurai mustache
      const stache = new THREE.Mesh(makeBeveledBox(0.32, 0.055, 0.07, 0.015), stdMat('#1c1917', 0.85, 0.05));
      stache.position.set(0, -0.09, 0.37);
      head.add(stache);
      // War surcoat cape + gold mon emblem on back!
      addCape(primary, gold, 0.8, 0.74);
      const mon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 14), gold);
      mon.rotation.x = Math.PI / 2 + 0.28;
      mon.position.set(0, 0.48, -0.49);
      driver.add(mon);
      addEpaulettes(armorMat);
      break;
    }
    case 'genghis': {
      // Thick braided dark steppe ponytail hanging down his back!
      const hairMat = stdMat('#1c1917', 0.82, 0.05);
      for (let i = 0; i < 4; i++) {
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.12 - i * 0.016, 10, 8), hairMat);
        bead.position.set(0, -0.08 - i * 0.15, -0.39 - i * 0.03);
        head.add(bead);
      }
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 6, 12), gold);
      tie.position.set(0, -0.22, -0.42);
      tie.rotation.x = Math.PI / 2;
      head.add(tie);
      // Fur-trimmed bronze steppe helm + spike
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.115, 10, 22), stdMat('#fef3c7', 0.9, 0.04));
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 0.24, 0);
      const helm = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.52, 12), stdMat('#92400e', 0.32, 0.74));
      helm.position.set(0, 0.49, 0);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 8), gold);
      spike.position.set(0, 0.8, 0);
      const stache = new THREE.Mesh(makeBeveledBox(0.46, 0.085, 0.1, 0.02), hairMat);
      stache.position.set(0, -0.1, 0.36);
      head.add(rim, helm, spike, stache);
      addCape(accent, gold, 0.84, 0.76);
      addEpaulettes(stdMat('#78350f', 0.5, 0.45));
      break;
    }
    case 'washington': {
      const wigMat = stdMat('#f8fafc', 0.82, 0.04);
      const backWig = new THREE.Mesh(new THREE.SphereGeometry(0.405, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), wigMat);
      backWig.position.set(0, 0.02, -0.06);
      head.add(backWig);
      // Tied black-ribboned back queue (ponytail) visible from behind!
      const queue = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.28, 6, 10), wigMat);
      queue.position.set(0, -0.18, -0.4);
      queue.rotation.x = 0.24;
      const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.028, 6, 12), stdMat('#0f172a', 0.6, 0.1));
      ribbon.position.set(0, -0.1, -0.39);
      ribbon.rotation.x = Math.PI / 2;
      head.add(queue, ribbon);
      // Powdered side curls + navy-and-gold tricorne hat + rosette
      for (const side of [-0.36, 0.36]) {
        for (let r = 0; r < 2; r++) {
          const curl = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), wigMat);
          curl.position.set(side, 0.02 - r * 0.13, -0.08);
          head.add(curl);
        }
      }
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.42, 0.23, 3), stdMat('#1e3a8a', 0.58, 0.16));
      hat.position.set(0, 0.38, 0);
      const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.47, 0.04, 3), gold);
      hatBand.position.set(0, 0.48, 0);
      const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 12), accent);
      rosette.rotation.x = Math.PI / 2;
      rosette.position.set(-0.22, 0.4, 0.26);
      head.add(hat, hatBand, rosette);
      addEpaulettes(gold);
      addCape(primary, secondary, 0.76, 0.62);
      break;
    }
    case 'joan': {
      // Polished silver knight helm + visor brow + hinged cheek guards + neck gorget + sweeping plume!
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.425, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.64), chrome);
      helm.position.set(0, 0.06, 0);
      const browBand = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.036, 8, 22), gold);
      browBand.rotation.x = Math.PI / 2 - 0.12;
      browBand.position.set(0, 0.18, 0.02);
      // Layered steel neck guard wrapping around back
      const gorget = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.47, 0.24, 16, 1, true, Math.PI * 0.42, Math.PI * 1.16),
        chrome
      );
      gorget.position.set(0, -0.14, -0.04);
      // Dramatic sweeping feathered crest plume flowing backward!
      const plume = new THREE.Mesh(makeBeveledBox(0.11, 0.26, 0.62, 0.04), accent);
      plume.position.set(0, 0.46, -0.14);
      plume.rotation.x = -0.18;
      const plumeTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), accent);
      plumeTip.position.set(0, 0.36, -0.44);
      head.add(helm, browBand, gorget, plume, plumeTip);
      addEpaulettes(chrome);
      addCape(secondary, gold, 0.78, 0.72);
      break;
    }
    case 'marie': {
      // Towering 360° powdered Versailles coiffure with ribbon band, back bow & tilted gold crown!
      const wigMat = stdMat('#fff5f7', 0.8, 0.04);
      const wig = new THREE.Mesh(new THREE.SphereGeometry(0.445, 20, 16), wigMat);
      wig.scale.set(1.06, 1.38, 0.96);
      wig.position.set(0, 0.34, -0.06);
      head.add(wig);
      // Tiered pastel curls wrapping full 360° (looks gorgeous from behind!)
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const curl = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), wigMat);
        curl.position.set(Math.sin(ang) * 0.38, 0.04, Math.cos(ang) * 0.36 - 0.06);
        head.add(curl);
      }
      // Silky ribbon band + big satin back bow
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.045, 8, 22), primary);
      rib.rotation.x = Math.PI / 2;
      rib.position.set(0, 0.28, -0.06);
      head.add(rib);
      for (const side of [-1, 1]) {
        const bow = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), primary);
        bow.scale.set(1.2, 0.8, 0.55);
        bow.position.set(side * 0.14, 0.24, -0.49);
        head.add(bow);
      }
      // Tilted mini jeweled Versailles crown!
      const miniCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.125, 0.17, 8), gold);
      miniCrown.position.set(0.06, 0.92, 0.02);
      miniCrown.rotation.z = -0.18;
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), stdMat('#f8fafc', 0.15, 0.2));
      pearl.position.set(0.08, 1.02, 0.02);
      head.add(miniCrown, pearl);
      addCape(primary, secondary, 0.8, 0.72);
      break;
    }
  }

  return { driver, head };
}

function buildGlider(def: GliderDef): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(0, 2.38, -0.2);

  const isGlow = def.style === 'prism' || def.style === 'solar';
  const pMat = stdMat(
    def.primary,
    0.24,
    0.3,
    isGlow ? def.primary : undefined,
    isGlow ? 0.95 : 0
  );
  const sMat = stdMat(def.secondary, 0.3, 0.24);
  const aMat = stdMat(
    def.accent,
    0.22,
    0.55,
    isGlow ? def.accent : undefined,
    isGlow ? 1.1 : 0
  );
  pMat.side = THREE.DoubleSide;
  sMat.side = THREE.DoubleSide;

  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 1.42, 8), chromeMat());
    strut.position.set(side * 0.42, -0.6, 0);
    strut.rotation.z = side * -0.45;
    pivot.add(strut);
  }

  if (def.style === 'parasol') {
    const dome = new THREE.Mesh(new THREE.ConeGeometry(2.2, 0.86, 16, 1, true), pMat);
    dome.position.set(0, 0.28, 0);
    pivot.add(dome);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.065, 8, 28), sMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, -0.14, 0);
    pivot.add(rim);
  } else if (def.style === 'delta' || def.style === 'dart' || def.style === 'bat') {
    const wing = new THREE.Mesh(makeBeveledBox(4.55, 0.12, 1.6, 0.03), pMat);
    wing.position.set(0, 0.1, -0.15);
    pivot.add(wing);
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(makeBeveledBox(1.45, 0.1, 1.18, 0.025), sMat);
      tip.position.set(side * 1.94, 0.2, -0.46);
      tip.rotation.set(0, side * 0.45, side * 0.18);
      pivot.add(tip);
    }
    const fin = new THREE.Mesh(makeBeveledBox(0.14, 0.58, 1.28, 0.02), aMat);
    fin.position.set(0, 0.36, -0.35);
    pivot.add(fin);
  } else if (def.style === 'butterfly') {
    for (const side of [-1, 1]) {
      const upper = new THREE.Mesh(new THREE.CircleGeometry(1.4, 16), pMat);
      upper.position.set(side * 1.48, 0.2, 0.15);
      upper.rotation.set(-Math.PI / 2, side * -0.18, 0);
      upper.scale.set(1.2, 0.85, 1);
      pivot.add(upper);
      const lower = new THREE.Mesh(new THREE.CircleGeometry(0.96, 12), sMat);
      lower.position.set(side * 1.12, 0.12, -0.82);
      lower.rotation.x = -Math.PI / 2;
      pivot.add(lower);
    }
  } else if (def.style === 'cloud') {
    for (let i = -2; i <= 2; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.76 + (i === 0 ? 0.26 : 0), 14, 10), i % 2 === 0 ? pMat : sMat);
      puff.position.set(i * 0.9, i === 0 ? 0.25 : 0.12, -Math.abs(i) * 0.15);
      puff.scale.set(1.15, 0.42, 1.1);
      pivot.add(puff);
    }
  } else {
    const center = new THREE.Mesh(makeBeveledBox(2.68, 0.12, 1.52, 0.03), pMat);
    center.position.set(0, 0.15, 0);
    pivot.add(center);
    for (const side of [-1, 1]) {
      const flap = new THREE.Mesh(makeBeveledBox(1.58, 0.1, 1.32, 0.025), sMat);
      flap.position.set(side * 1.9, 0.02, -0.12);
      flap.rotation.z = side * -0.22;
      pivot.add(flap);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 1.56), aMat);
      stripe.position.set(side * 0.9, 0.16, 0);
      pivot.add(stripe);
    }
  }

  pivot.scale.set(0.001, 0.001, 0.001);
  pivot.visible = false;
  return pivot;
}

export function buildKartMesh(loadout: Loadout): BuiltKart {
  const charDef = getCharacter(loadout.characterId);
  const skin = charDef.skins[loadout.skinIndex] ?? charDef.skins[0];
  const kartDef = getKart(loadout.kartId);
  const wheelDef = getWheel(loadout.wheelId);
  const gliderDef = getGlider(loadout.gliderId);

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const bodyMaterials: THREE.MeshStandardMaterial[] = [];
  const {
    group: chassis,
    seatY,
    seatZ,
    wheelPositions,
    isBike,
    exhaustPositions,
    gripX,
    gripY,
    gripZ,
  } = buildVehicleBody(kartDef, wheelDef.radius, bodyMaterials);
  bodyPivot.add(chassis);

  const { driver: driverGroup, head: headGroup } = buildDriver(
    charDef,
    skin,
    seatY,
    seatZ,
    bodyMaterials,
    gripX,
    gripY,
    gripZ
  );
  bodyPivot.add(driverGroup);

  const frontWheelPivots: THREE.Group[] = [];
  const allWheelMeshes: THREE.Object3D[] = [];

  for (let i = 0; i < wheelPositions.length; i++) {
    const [wx, wy, wz] = wheelPositions[i];
    const isFront = isBike ? i === 0 : i < 2;
    const pivot = new THREE.Group();
    pivot.position.set(wx, Math.max(wheelDef.radius, wy), wz);
    const wMesh = buildWheelMesh(wheelDef);
    pivot.add(wMesh);
    bodyPivot.add(pivot);
    allWheelMeshes.push(wMesh);
    if (isFront) frontWheelPivots.push(pivot);
  }

  const gliderPivot = buildGlider(gliderDef);
  bodyPivot.add(gliderPivot);

  // Exhaust flames aligned precisely to each vehicle's twin/quad/center exhaust pipes!
  const exhaustFlames: THREE.Mesh[] = [];
  for (const [ex, ey, ez] of exhaustPositions) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(isBike ? 0.16 : 0.18, 1.1, 10),
      new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.92 })
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(ex, ey, ez - 0.36);
    flame.visible = false;
    bodyPivot.add(flame);
    exhaustFlames.push(flame);
  }

  const sparkL = new THREE.Object3D();
  sparkL.position.set(isBike ? -0.35 : -1.14, 0.2, -1.24);
  const sparkR = new THREE.Object3D();
  sparkR.position.set(isBike ? 0.35 : 1.14, 0.2, -1.24);
  bodyPivot.add(sparkL, sparkR);

  const trailItemAnchor = new THREE.Object3D();
  trailItemAnchor.position.set(0, 0.78, -2.55);
  bodyPivot.add(trailItemAnchor);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(isBike ? 1.35 : 1.98, 28),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, 0.06, 0);
  root.add(shadowDisc);

  const teamRing = new THREE.Mesh(
    new THREE.RingGeometry(1.9, 2.25, 28),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
  );
  teamRing.rotation.x = -Math.PI / 2;
  teamRing.position.set(0, 0.1, 0);
  teamRing.visible = false;
  root.add(teamRing);

  // Visual held trailing item (Proximity Mine / Rocket / Homing Missile)
  let currentTrailKind: string | null = null;
  let currentTrailMesh: THREE.Object3D | null = null;
  const setHeldTrailItem = (itemId: string | null) => {
    const allowed = itemId === 'banana' || itemId === 'green_shell' || itemId === 'red_shell' ? itemId : null;
    if (allowed === currentTrailKind) return;
    currentTrailKind = allowed;
    if (currentTrailMesh) {
      trailItemAnchor.remove(currentTrailMesh);
      currentTrailMesh = null;
    }
    if (!allowed) return;
    const g = new THREE.Group();
    if (allowed === 'banana') {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.22, 12), stdMat('#334155', 0.4, 0.7));
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), stdMat('#ef4444', 0.1, 0.2, '#ff2222', 1.65));
      led.position.y = 0.16;
      g.add(disc, led);
    } else {
      const col = allowed === 'green_shell' ? '#22c55e' : '#ef4444';
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.95, 10), stdMat('#cbd5e1', 0.3, 0.75));
      body.rotation.x = Math.PI / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 10), stdMat(col, 0.25, 0.4, col, 0.85));
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.68;
      g.add(body, tip);
    }
    trailItemAnchor.add(g);
    currentTrailMesh = g;
  };

  const setTeamRingColor = (colorHex: number | null) => {
    if (colorHex === null) {
      teamRing.visible = false;
      return;
    }
    teamRing.visible = true;
    (teamRing.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
  };

  const baseEmissives = bodyMaterials.map((m) => ({
    color: m.emissive.clone(),
    intensity: m.emissiveIntensity,
  }));

  const setStarEffect = (active: boolean, time: number) => {
    if (active) {
      const hue = (time * 3.5) % 1;
      for (const m of bodyMaterials) {
        m.emissive.setHSL(hue, 1, 0.55);
        m.emissiveIntensity = 1.05;
      }
    } else {
      for (let i = 0; i < bodyMaterials.length; i++) {
        bodyMaterials[i].emissive.copy(baseEmissives[i].color);
        bodyMaterials[i].emissiveIntensity = baseEmissives[i].intensity;
      }
    }
  };

  const setGliderOpen = (openAmount: number) => {
    const clamped = Math.max(0, Math.min(1, openAmount));
    if (clamped <= 0.01) {
      gliderPivot.visible = false;
      return;
    }
    gliderPivot.visible = true;
    gliderPivot.scale.set(clamped, clamped, clamped);
  };

  const setBoostFlame = (intensity: number, colorHex?: number) => {
    const active = intensity > 0.05;
    for (const f of exhaustFlames) {
      f.visible = active;
      if (active) {
        const flicker = 0.8 + Math.random() * 0.45;
        f.scale.set(0.8 + intensity * 0.45, intensity * 1.55 * flicker, 0.8 + intensity * 0.45);
        if (colorHex !== undefined) {
          (f.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
        }
      }
    }
  };

  const setWheelAnim = (steerRad: number, spinDeltaRad: number) => {
    for (const p of frontWheelPivots) p.rotation.y = steerRad;
    for (const w of allWheelMeshes) w.rotation.x += spinDeltaRad;
    headGroup.rotation.y = steerRad * 0.65;
    driverGroup.rotation.z = -steerRad * (isBike ? 0.45 : 0.25);
  };

  // ===== Bullet Bill Rocket Transformation Mesh =====
  const bulletGroup = new THREE.Group();
  bulletGroup.visible = false;
  const bbBody = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.08, 2.9, 18),
    stdMat('#111827', 0.18, 0.72)
  );
  bbBody.rotation.x = Math.PI / 2;
  bbBody.position.y = 1.05;
  const bbNose = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 18, 14),
    stdMat('#111827', 0.18, 0.72)
  );
  bbNose.position.set(0, 1.05, 1.45);
  const bbBand = new THREE.Mesh(
    new THREE.TorusGeometry(1.14, 0.12, 8, 24),
    stdMat('#ef4444', 0.2, 0.4, '#ef4444', 1.4)
  );
  bbBand.position.set(0, 1.05, -1.1);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    eye.scale.set(0.75, 0.85, 0.45);
    eye.position.set(side * 0.68, 1.25, 2.28);
    bulletGroup.add(eye);
  }
  const bbFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.92, 3.0, 12),
    new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.9 })
  );
  bbFlame.rotation.x = -Math.PI / 2;
  bbFlame.position.set(0, 1.05, -2.9);
  bulletGroup.add(bbBody, bbNose, bbBand, bbFlame);
  root.add(bulletGroup);

  const setBulletBillEffect = (active: boolean, time: number) => {
    bulletGroup.visible = active;
    bodyPivot.visible = !active;
    if (active) {
      bbFlame.scale.set(1, 0.85 + Math.sin(time * 36) * 0.25, 1);
      bulletGroup.rotation.z = Math.sin(time * 14) * 0.05;
    }
  };

  // ===== Orbiting Triple Rockets / Triple Mines Cluster =====
  const orbitGroup = new THREE.Group();
  root.add(orbitGroup);
  let lastOrbitKind: 'triple_shells' | 'triple_mines' | null = null;
  let lastOrbitCount = 0;

  const setOrbitItems = (kind: 'triple_shells' | 'triple_mines' | null, count: number, time: number) => {
    const clamped = kind ? Math.max(0, Math.min(3, count)) : 0;
    if (kind !== lastOrbitKind || clamped !== lastOrbitCount) {
      while (orbitGroup.children.length > 0) orbitGroup.remove(orbitGroup.children[0]);
      lastOrbitKind = kind;
      lastOrbitCount = clamped;
      for (let i = 0; i < clamped; i++) {
        const g = new THREE.Group();
        if (kind === 'triple_mines') {
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.54, 0.2, 12), stdMat('#334155', 0.35, 0.72));
          const led = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), stdMat('#ef4444', 0.1, 0.2, '#ff2222', 1.65));
          led.position.y = 0.18;
          g.add(disc, led);
        } else {
          const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.95, 10), stdMat('#e2e8f0', 0.25, 0.75));
          body.rotation.x = Math.PI / 2;
          const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.48, 10), stdMat('#22c55e', 0.2, 0.4, '#22c55e', 1.25));
          tip.rotation.x = Math.PI / 2;
          tip.position.z = 0.7;
          g.add(body, tip);
        }
        orbitGroup.add(g);
      }
    }
    for (let i = 0; i < orbitGroup.children.length; i++) {
      const ang = time * 3.4 + (i / orbitGroup.children.length) * Math.PI * 2;
      const item = orbitGroup.children[i];
      item.position.set(Math.sin(ang) * 2.4, 0.95 + Math.sin(time * 5 + i) * 0.12, Math.cos(ang) * 2.4);
      item.rotation.y = ang + Math.PI * 0.5;
    }
  };

  // ===== Anti-Gravity Cyan Hover-Wheel Glow Rings =====
  const agRings: THREE.Mesh[] = [];
  for (const wm of allWheelMeshes) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.045, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0x00f5ff, transparent: true, opacity: 0 })
    );
    ring.rotation.y = Math.PI / 2;
    wm.add(ring);
    agRings.push(ring);
  }
  const setAntiGrav = (amt: number) => {
    const c = Math.max(0, Math.min(1, amt));
    for (const r of agRings) {
      r.visible = c > 0.04;
      (r.material as THREE.MeshBasicMaterial).opacity = c * 0.85;
    }
    for (const p of frontWheelPivots) {
      p.rotation.z = c * 0.72 * (p.position.x >= 0 ? 1 : -1);
    }
  };

  // ===== Lakitu-Style Rescue Quad-Drone (during out-of-bounds respawn) =====
  const droneGroup = new THREE.Group();
  droneGroup.visible = false;
  const droneCore = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 1.1), stdMat('#facc15', 0.28, 0.55));
  droneCore.position.y = 4.6;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.75, 4.2, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
  );
  beam.position.y = 2.5;
  droneGroup.add(droneCore, beam);
  for (const [rx, rz] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) {
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 10), new THREE.MeshBasicMaterial({ color: 0x00f5ff }));
    rotor.position.set(rx, 4.86, rz);
    droneGroup.add(rotor);
  }
  root.add(droneGroup);
  const setRescueDrone = (active: boolean, time: number) => {
    droneGroup.visible = active;
    if (active) {
      droneGroup.position.y = Math.sin(time * 8) * 0.2;
      droneCore.rotation.y = Math.sin(time * 3) * 0.12;
    }
  };

  // ===== Wind-reactive scarf/cape ribbon attached to every driver! =====
  const clothMat = stdMat(skin.accent, 0.55, 0.15);
  const windRibbonPivot = new THREE.Group();
  windRibbonPivot.position.set(0, 0.72, -0.34);
  const ribbonMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.72), clothMat);
  ribbonMesh.position.set(0, 0, -0.34);
  windRibbonPivot.add(ribbonMesh);
  driverGroup.add(windRibbonPivot);
  bodyMaterials.push(clothMat);
  baseEmissives.push({ color: clothMat.emissive.clone(), intensity: clothMat.emissiveIntensity });

  const setWindSpeed = (speed: number, time: number) => {
    const s = Math.max(0, Math.min(1.4, speed / 48));
    windRibbonPivot.rotation.x = 0.25 - s * 0.42 + Math.sin(time * (8 + s * 16)) * (0.08 + s * 0.24);
    windRibbonPivot.rotation.y = Math.sin(time * (6 + s * 14)) * (0.06 + s * 0.22);
    ribbonMesh.scale.z = 0.8 + s * 0.65;
  };

  return {
    root,
    bodyPivot,
    driverGroup,
    headGroup,
    frontWheelPivots,
    allWheelMeshes,
    gliderPivot,
    exhaustFlames,
    sparkAnchors: [sparkL, sparkR],
    trailItemAnchor,
    bodyMaterials,
    shadowDisc,
    teamRing,
    setStarEffect,
    setGliderOpen,
    setBoostFlame,
    setWheelAnim,
    setHeldTrailItem,
    setTeamRingColor,
    setBulletBillEffect,
    setOrbitItems,
    setAntiGrav,
    setRescueDrone,
    setWindSpeed,
  };
}
