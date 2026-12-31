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
}

function paintMat(
  primary: string,
  _secondary: string,
  _accent: string,
  _pattern: 'stripe' | 'solid' | 'gradient' | 'neon' | 'check' | 'royal' = 'stripe',
  metallic = 0.42
): THREE.MeshPhysicalMaterial {
  // Clean automotive metallic clearcoat paint (zero UV stretching on ExtrudeGeometry!)
  return new THREE.MeshPhysicalMaterial({
    color: primary,
    roughness: 0.18,
    metalness: metallic,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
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

function glassMat(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.06,
    metalness: 0.25,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.78,
  });
}

function chromeMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.12,
    metalness: 0.96,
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
    bumpScale: 0.048,
    roughness: 0.84,
    metalness: 0.08,
  });
  const rimMat = stdMat(def.rimColor, 0.16, 0.88);
  const accentMat = stdMat(
    def.accentColor,
    0.24,
    0.55,
    def.style === 'cyber' ? def.accentColor : undefined,
    def.style === 'cyber' ? 1.2 : 0
  );
  const shoulderMat = stdMat(def.tireColor, 0.78, 0.1);

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w * 0.88, 24), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);

  for (const side of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.TorusGeometry(r * 0.86, r * 0.14, 8, 24), shoulderMat);
    sh.rotation.y = Math.PI / 2;
    sh.position.x = side * (w * 0.36);
    g.add(sh);
  }

  // Brake rotor + red performance caliper
  const rotor = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.48, r * 0.48, w * 0.52, 16),
    stdMat('#64748b', 0.25, 0.9)
  );
  rotor.rotation.z = Math.PI / 2;
  g.add(rotor);
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, r * 0.24, r * 0.26), stdMat('#ef4444', 0.25, 0.4));
  caliper.position.set(0, r * 0.3, r * 0.28);
  g.add(caliper);

  // Concave metallic rim + chrome outer lip
  const rimR = r * 0.62;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, w * 0.92, 20), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  for (const side of [-1, 1]) {
    const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.98, 0.028, 8, 24), chromeMat());
    lip.rotation.y = Math.PI / 2;
    lip.position.x = side * (w * 0.48);
    g.add(lip);
  }

  // Multi-spoke alloy pattern
  const spokeCount = def.style === 'gold' || def.style === 'wood' ? 8 : def.style === 'slick' ? 7 : 5;
  for (let i = 0; i < spokeCount; i++) {
    const ang = (i / spokeCount) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, rimR * 1.85, 0.055), accentMat);
    sp.rotation.x = ang;
    g.add(sp);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.18, r * 0.22, w + 0.09, 12), chromeMat());
  cap.rotation.z = Math.PI / 2;
  g.add(cap);

  if (def.style === 'whitewall') {
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.74, 0.05, 8, 24), stdMat('#f8fafc', 0.4, 0.1));
      ring.rotation.y = Math.PI / 2;
      ring.position.x = side * (w * 0.48);
      g.add(ring);
    }
  } else if (def.style === 'cyber') {
    for (const side of [-1, 1]) {
      const glow = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.65, 0.042, 8, 24),
        stdMat(def.rimColor, 0.15, 0.4, def.rimColor, 1.5)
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
        def.style === 'spike' ? new THREE.ConeGeometry(0.065, 0.18, 6) : new THREE.BoxGeometry(w * 0.92, 0.09, 0.13),
        def.style === 'spike' ? accentMat : shoulderMat
      );
      nub.position.set(0, Math.sin(ang) * (r + 0.03), Math.cos(ang) * (r + 0.03));
      nub.rotation.x = -ang + Math.PI / 2;
      g.add(nub);
    }
  }

  return g;
}

function buildVehicleBody(
  def: KartDef,
  bodyMaterials: THREE.MeshStandardMaterial[]
): { group: THREE.Group; seatY: number; seatZ: number; wheelPositions: Array<[number, number, number]>; isBike: boolean } {
  const g = new THREE.Group();
  const pattern =
    def.style === 'cyber'
      ? 'neon'
      : def.style === 'rally'
        ? 'check'
        : def.style === 'muscle' || def.style === 'supercar' || def.style === 'lmp'
          ? 'stripe'
          : 'solid';

  const primary = paintMat(def.primary, def.secondary, def.accent, pattern, 0.45);
  const secondary = stdMat(def.secondary, 0.3, 0.55);
  const accent = stdMat(
    def.accent,
    0.22,
    0.6,
    def.style === 'cyber' || def.style === 'warrig' ? def.accent : undefined,
    def.style === 'cyber' ? 1.35 : def.style === 'warrig' ? 0.45 : 0
  );
  const chrome = chromeMat();
  const darkMetal = stdMat('#111827', 0.48, 0.72);
  const glass = glassMat();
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

  let seatY = 0.62;
  let seatZ = -0.1;
  let isBike = false;
  let wheelPositions: Array<[number, number, number]> = [
    [-1.08, 0.44, 1.36],
    [1.08, 0.44, 1.36],
    [-1.12, 0.44, -1.24],
    [1.12, 0.44, -1.24],
  ];

  // Shared dark aerodynamic undertray for 4-wheel cars
  if (def.style !== 'moto') {
    add(makeBeveledBox(2.08, 0.16, 3.65, 0.04), darkMetal, 0, 0.3, 0.06);
  }

  switch (def.style) {
    case 'moto': {
      // Genuine 2-wheel Sportbike!
      isBike = true;
      seatY = 0.72;
      seatZ = -0.22;
      wheelPositions = [
        [0, 0.44, 1.35],
        [0, 0.44, -1.22],
      ];
      // Sculpted sportbike fairing + fuel tank profile
      add(
        extrudeProfile(
          [
            [-1.55, 0.85], [-1.1, 0.68], [-0.4, 0.62], [0.55, 0.6],
            [1.45, 0.76], [1.65, 1.05], [1.18, 1.28], [0.68, 1.18],
            [0.25, 1.02], [-0.65, 0.94], [-1.42, 1.14],
          ],
          0.62,
          0.08
        ),
        primary,
        0,
        0,
        0
      );
      // Tinted curved windscreen bubble
      add(makeBeveledBox(0.54, 0.34, 0.56, 0.05), glass, 0, 1.28, 1.15, -0.52, 0, 0);
      // Exposed engine block + dual chrome forks + swingarm
      add(makeBeveledBox(0.52, 0.46, 0.95, 0.05), darkMetal, 0, 0.58, 0.05);
      for (const side of [-0.24, 0.24]) {
        add(new THREE.CylinderGeometry(0.045, 0.045, 0.98, 8), chrome, side, 0.84, 1.12, -0.32, 0, 0);
        add(new THREE.BoxGeometry(0.08, 0.14, 0.92), secondary, side, 0.46, -0.82);
        // Under-tail chrome exhausts
        add(new THREE.CylinderGeometry(0.075, 0.065, 0.78, 10), chrome, side * 0.9, 0.98, -1.48, Math.PI / 2 - 0.15, 0, 0);
      }
      // Handlebars
      add(new THREE.CylinderGeometry(0.04, 0.04, 1.16, 8), chrome, 0, 1.22, 0.82, 0, 0, Math.PI / 2);
      // Seat saddle
      add(makeBeveledBox(0.46, 0.14, 0.72, 0.04), darkMetal, 0, 0.96, -0.26);
      break;
    }

    case 'supercar': {
      // Sleek low-slung Italian supercar wedge silhouette!
      add(
        extrudeProfile(
          [
            [-1.88, 0.36], [1.92, 0.32], [2.02, 0.52], [1.62, 0.78],
            [0.82, 0.92], [0.22, 1.02], [-0.88, 1.02], [-1.72, 0.9], [-1.92, 0.68],
          ],
          2.08,
          0.09
        ),
        primary,
        0,
        0,
        0
      );
      // Sleek longitudinal dual racing stripes along hood & rear deck (aligned to beveled top surface!)
      for (const sx of [-0.24, 0.24]) {
        add(new THREE.BoxGeometry(0.16, 0.03, 0.82), accent, sx, 0.955, 1.22, 0.173, 0, 0);
        add(new THREE.BoxGeometry(0.16, 0.03, 0.8), accent, sx, 1.065, -1.3, -0.142, 0, 0);
      }
      // Front splitter + wide air intakes
      add(makeBeveledBox(2.22, 0.08, 0.52, 0.02), darkMetal, 0, 0.25, 1.88);
      // Low raked windshield visor (driver sits visibly in open-targa cockpit!)
      add(makeBeveledBox(1.66, 0.34, 0.56, 0.04), glass, 0, 1.05, 0.68, -0.62, 0, 0);
      // Tucked aerodynamic rear air ducts + side mirrors
      for (const side of [-0.98, 0.98]) {
        add(makeBeveledBox(0.12, 0.2, 0.88, 0.03), darkMetal, side, 0.68, -0.58);
        add(makeBeveledBox(0.18, 0.09, 0.16, 0.02), primary, side * 1.04, 0.96, 0.62);
      }
      // Carbon GT rear wing on twin pylons
      add(makeBeveledBox(2.2, 0.09, 0.44, 0.02), secondary, 0, 1.32, -1.66, -0.1, 0, 0);
      for (const side of [-0.55, 0.55]) {
        add(makeBeveledBox(0.08, 0.42, 0.28, 0.015), darkMetal, side, 1.1, -1.64);
      }
      seatY = 0.56;
      seatZ = -0.05;
      break;
    }

    case 'muscle': {
      // Widebody V8 Muscle Charger with chrome blower intake!
      add(
        extrudeProfile(
          [
            [-1.92, 0.38], [1.96, 0.38], [2.0, 0.78], [1.85, 0.9],
            [0.65, 0.96], [-0.95, 0.98], [-1.85, 0.94], [-1.96, 0.72],
          ],
          2.14,
          0.08
        ),
        primary,
        0,
        0,
        0
      );
      // Dual muscle racing stripes running front-to-back (aligned to beveled top surface!)
      for (const sx of [-0.26, 0.26]) {
        add(new THREE.BoxGeometry(0.2, 0.03, 1.18), secondary, sx, 1.025, 1.24, 0.05, 0, 0);
        add(new THREE.BoxGeometry(0.2, 0.03, 0.84), secondary, sx, 1.055, -1.4, -0.04, 0, 0);
      }
      // Iconic exposed chrome supercharger scoop poking through hood!
      add(makeBeveledBox(0.54, 0.34, 0.68, 0.04), chrome, 0, 1.06, 1.16);
      add(new THREE.BoxGeometry(0.46, 0.14, 0.08), stdMat('#dc2626', 0.2, 0.2, '#ff2222', 0.9), 0, 1.08, 1.5);
      // Windshield
      add(makeBeveledBox(1.74, 0.38, 0.5, 0.04), glass, 0, 1.1, 0.48, -0.45, 0, 0);
      // Ducktail lip spoiler
      add(makeBeveledBox(2.12, 0.24, 0.18, 0.03), secondary, 0, 1.06, -1.86, -0.25, 0, 0);
      seatY = 0.58;
      break;
    }

    case 'f1': {
      // Sculpted open-wheel Formula GP Racer!
      add(
        extrudeProfile(
          [
            [-1.85, 0.34], [1.95, 0.32], [2.2, 0.42], [1.65, 0.62],
            [0.45, 0.78], [-0.65, 0.98], [-1.45, 0.88], [-1.85, 0.58],
          ],
          0.98,
          0.08
        ),
        primary,
        0,
        0,
        0
      );
      for (const side of [-0.76, 0.76]) {
        add(makeBeveledBox(0.56, 0.34, 1.65, 0.07), secondary, side, 0.46, -0.18);
      }
      // Front wing + endplates
      add(makeBeveledBox(2.26, 0.08, 0.52, 0.02), accent, 0, 0.28, 2.08);
      add(makeBeveledBox(0.08, 0.28, 0.56, 0.02), primary, -1.1, 0.38, 2.08);
      add(makeBeveledBox(0.08, 0.28, 0.56, 0.02), primary, 1.1, 0.38, 2.08);
      // High rear dual-element wing
      add(makeBeveledBox(1.92, 0.09, 0.48, 0.02), accent, 0, 1.24, -1.64, -0.12, 0, 0);
      add(makeBeveledBox(0.08, 0.62, 0.42, 0.02), secondary, -0.92, 0.96, -1.62);
      add(makeBeveledBox(0.08, 0.62, 0.42, 0.02), secondary, 0.92, 0.96, -1.62);
      wheelPositions = [
        [-1.16, 0.44, 1.48], [1.16, 0.44, 1.48],
        [-1.2, 0.46, -1.24], [1.2, 0.46, -1.24],
      ];
      seatY = 0.52;
      break;
    }

    case 'rally': {
      // Widebody Rally Turbo WRC!
      add(
        extrudeProfile(
          [
            [-1.78, 0.42], [1.78, 0.4], [1.84, 0.84], [1.15, 0.96],
            [0.65, 1.05], [-1.05, 1.06], [-1.72, 1.0], [-1.82, 0.7],
          ],
          2.14,
          0.09
        ),
        primary,
        0,
        0,
        0
      );
      add(makeBeveledBox(1.78, 0.4, 0.5, 0.04), glass, 0, 1.16, 0.58, -0.45, 0, 0);
      // 4 rally fog lights on bumper!
      for (const fx of [-0.54, -0.18, 0.18, 0.54]) {
        add(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10), stdMat('#fef08a', 0.1, 0.2, '#fde047', 1.5), fx, 0.76, 1.84, Math.PI / 2, 0, 0);
      }
      // Big rally box wing
      add(makeBeveledBox(2.04, 0.12, 0.48, 0.025), accent, 0, 1.46, -1.58, -0.08, 0, 0);
      add(makeBeveledBox(0.1, 0.48, 0.44, 0.02), secondary, -0.96, 1.24, -1.58);
      add(makeBeveledBox(0.1, 0.48, 0.44, 0.02), secondary, 0.96, 1.24, -1.58);
      seatY = 0.68;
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
      add(new THREE.BoxGeometry(2.05, 0.08, 0.16), accent, 0, 0.54, 2.08);
      add(new THREE.BoxGeometry(0.08, 0.09, 3.6), accent, -1.08, 0.56, 0.04);
      add(new THREE.BoxGeometry(0.08, 0.09, 3.6), accent, 1.08, 0.56, 0.04);
      add(makeBeveledBox(1.74, 0.32, 0.56, 0.03), glass, 0, 1.04, 0.64, -0.64, 0, 0);
      add(makeBeveledBox(2.14, 0.1, 0.38, 0.02), accent, 0, 1.24, -1.78, -0.1, 0, 0);
      seatY = 0.56;
      break;
    }

    case 'truck': {
      // Baja Trophy Truck with bullbar, roof LED bar & spare tire!
      add(
        extrudeProfile(
          [
            [-1.92, 0.54], [1.94, 0.54], [1.96, 1.08], [1.1, 1.18],
            [0.4, 1.22], [-0.45, 1.22], [-0.55, 1.04], [-1.92, 1.04],
          ],
          2.22,
          0.09
        ),
        primary,
        0,
        0,
        0
      );
      // Chrome front bullbar
      add(makeBeveledBox(2.04, 0.36, 0.24, 0.04), chrome, 0, 0.68, 2.02);
      // Spare off-road tire angled in rear bed!
      const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 16), stdMat('#111827', 0.85, 0.05));
      spare.position.set(0, 1.12, -1.35);
      spare.rotation.x = 0.55;
      g.add(spare);
      // Tubular roll bar behind driver
      const roll = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.78, 1.05, -0.58),
        new THREE.Vector3(-0.78, 1.72, -0.58),
        new THREE.Vector3(0.78, 1.72, -0.58),
        new THREE.Vector3(0.78, 1.05, -0.58),
      ]);
      add(new THREE.TubeGeometry(roll, 16, 0.065, 8, false), chrome, 0, 0, 0);
      add(new THREE.BoxGeometry(1.4, 0.14, 0.14), stdMat('#ffffff', 0.1, 0.1, '#e0f2fe', 1.6), 0, 1.78, -0.58);
      wheelPositions = [
        [-1.2, 0.54, 1.38], [1.2, 0.54, 1.38],
        [-1.24, 0.54, -1.26], [1.24, 0.54, -1.26],
      ];
      seatY = 0.84;
      break;
    }

    case 'roadster': {
      // Classic 60s Open-Top Convertible Roadster!
      add(
        extrudeProfile(
          [
            [-1.82, 0.36], [1.88, 0.36], [1.96, 0.68], [1.3, 0.86],
            [0.3, 0.88], [-0.9, 0.88], [-1.72, 0.84], [-1.86, 0.62],
          ],
          1.98,
          0.11
        ),
        primary,
        0,
        0,
        0
      );
      add(makeBeveledBox(1.88, 0.2, 0.22, 0.05), chrome, 0, 0.42, 1.98);
      add(makeBeveledBox(1.84, 0.18, 0.2, 0.05), chrome, 0, 0.44, -1.9);
      add(makeBeveledBox(1.62, 0.34, 0.14, 0.03), glass, 0, 1.04, 0.52, -0.45, 0, 0);
      for (const side of [-0.46, 0.46]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 16, Math.PI), chrome);
        hoop.position.set(side, 0.9, -0.68);
        g.add(hoop);
      }
      seatY = 0.58;
      break;
    }

    case 'warrig': {
      // Armored Twisted Metal War-Rig with ramming plow & vertical smokestacks!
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
      // Giant sloped steel ramming plow on front!
      add(makeBeveledBox(2.38, 0.72, 0.42, 0.03), secondary, 0, 0.52, 2.04, 0.38, 0, 0);
      // Twin vertical diesel smokestacks
      for (const side of [-1.05, 1.05]) {
        add(new THREE.CylinderGeometry(0.11, 0.13, 1.35, 10), chrome, side, 1.35, -0.82);
        // Side rocket launcher pods!
        add(makeBeveledBox(0.32, 0.32, 0.96, 0.03), accent, side * 1.1, 1.02, 0.15);
      }
      seatY = 0.84;
      break;
    }

    default: {
      // Le Mans Hyper-Jet Prototype (lmp)
      add(
        extrudeProfile(
          [
            [-1.92, 0.32], [1.95, 0.28], [2.06, 0.5], [1.3, 0.82],
            [0.35, 1.08], [-0.95, 1.04], [-1.85, 0.84], [-1.96, 0.52],
          ],
          2.14,
          0.09
        ),
        primary,
        0,
        0,
        0
      );
      // Central LMP shark fin!
      add(makeBeveledBox(0.08, 0.56, 1.48, 0.02), secondary, 0, 1.18, -1.04);
      add(makeBeveledBox(2.14, 0.09, 0.44, 0.02), accent, 0, 1.26, -1.78, -0.1, 0, 0);
      add(makeBeveledBox(1.56, 0.32, 0.6, 0.04), glass, 0, 1.04, 0.62, -0.62, 0, 0);
      seatY = 0.56;
      break;
    }
  }

  // Shared steering wheel, dashboard & bucket seat
  if (!isBike) {
    for (const [wx, wy, wz] of wheelPositions) {
      add(new THREE.CylinderGeometry(0.055, 0.055, Math.abs(wx) * 0.9, 8), darkMetal, wx * 0.5, wy, wz, 0, 0, Math.PI / 2);
    }
    add(makeBeveledBox(0.88, 0.56, 0.22, 0.05), darkMetal, 0, seatY + 0.26, seatZ - 0.44, -0.18, 0, 0);
    add(new THREE.CylinderGeometry(0.05, 0.06, 0.62, 8), darkMetal, 0, seatY + 0.26, seatZ + 0.56, -0.55, 0, 0);
    const sWheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.036, 8, 18), stdMat('#0f172a', 0.6, 0.2));
    sWheel.position.set(0, seatY + 0.44, seatZ + 0.38);
    sWheel.rotation.x = 0.4;
    g.add(sWheel);
    add(new THREE.BoxGeometry(0.36, 0.1, 0.06), stdMat('#00f5ff', 0.2, 0.2, '#00e5ff', 1.0), 0, seatY + 0.38, seatZ + 0.66, -0.3, 0, 0);

    // Flared chrome exhaust pipes pointing backward (-Z)
    for (const side of [-0.52, 0.52]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.52, 12), chrome);
      pipe.position.set(side, 0.42, -1.86);
      pipe.rotation.x = Math.PI / 2;
      g.add(pipe);
    }
    // Full-width LED tailbar brake light!
    add(new THREE.BoxGeometry(1.78, 0.1, 0.08), stdMat('#dc2626', 0.15, 0.2, '#ff2222', 1.55), 0, 0.72, -1.9);
    // Crisp LED headlights!
    for (const side of [-0.66, 0.66]) {
      add(new THREE.BoxGeometry(0.38, 0.12, 0.1), stdMat('#e0f2fe', 0.1, 0.2, '#fef9c3', 1.65), side, 0.64, 1.94);
    }
  } else {
    add(new THREE.BoxGeometry(0.36, 0.1, 0.08), stdMat('#dc2626', 0.15, 0.2, '#ff2222', 1.6), 0, 1.04, -1.56);
    add(new THREE.BoxGeometry(0.34, 0.16, 0.1), stdMat('#e0f2fe', 0.1, 0.2, '#fef9c3', 1.8), 0, 1.06, 1.62);
  }

  return { group: g, seatY, seatZ, wheelPositions, isBike };
}

function buildDriver(
  charDef: CharacterDef,
  skin: CharacterSkin,
  seatY: number,
  seatZ: number,
  bodyMaterials: THREE.MeshStandardMaterial[]
): { driver: THREE.Group; head: THREE.Group } {
  const driver = new THREE.Group();
  driver.position.set(0, seatY, seatZ);

  const fabric = getFabricBumpTexture();
  const primary = stdMat(skin.primary, 0.48, 0.15, undefined, 0, fabric);
  const secondary = stdMat(skin.secondary, 0.52, 0.14, undefined, 0, fabric);
  const accent = stdMat(skin.accent, 0.28, 0.45);
  const skinTone = stdMat('#f6c9a5', 0.55, 0.05);
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: skin.visorOrEye, roughness: 0.08, clearcoat: 1.0 });
  bodyMaterials.push(primary, secondary, accent);

  // Cute chubby Mario-style chibi proportions!
  const scale = charDef.weightClass === 'Heavy' ? 1.1 : charDef.weightClass === 'Light' ? 0.92 : 1.0;
  driver.scale.setScalar(scale);

  // Plump torso + coat collar + gold belt
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), primary);
  torso.scale.set(0.95, 1.08, 0.88);
  torso.position.set(0, 0.44, -0.04);
  torso.castShadow = true;
  driver.add(torso);

  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 16), accent);
  sash.position.set(0, 0.32, -0.04);
  driver.add(sash);

  // Chubby arms + crisp white/gold gloves gripping the steering wheel
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.38, 6, 10), primary);
    arm.position.set(side * 0.36, 0.52, 0.18);
    arm.rotation.set(Math.PI / 2 - 0.15, 0, side * -0.25);
    driver.add(arm);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), secondary);
    glove.position.set(side * 0.24, 0.48, 0.42);
    driver.add(glove);
  }

  // Big adorable chibi head!
  const head = new THREE.Group();
  head.position.set(0, 1.0, 0.0);
  driver.add(head);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.4, 22, 18), skinTone);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Cute round nose + glossy expressive eyes + rosy cheeks
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinTone);
  nose.position.set(0, -0.02, 0.38);
  head.add(nose);
  const cheekMat = stdMat('#f28482', 0.65, 0.02);
  for (const side of [-0.14, 0.14]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), eyeMat);
    eye.position.set(side, 0.08, 0.34);
    head.add(eye);
    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    sparkle.position.set(side + 0.02, 0.11, 0.39);
    head.add(sparkle);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), cheekMat);
    cheek.scale.set(1.2, 0.7, 0.4);
    cheek.position.set(side * 1.45, -0.05, 0.31);
    head.add(cheek);
  }

  // Iconic Chibi Historical World Leader headgear & robes!
  switch (charDef.archetype) {
    case 'caesar': {
      // Short Roman chestnut hair cap (reads great from behind!) + golden laurel wreath + imperial cape
      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.415, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
        stdMat('#5c3a21', 0.72, 0.06)
      );
      hair.position.set(0, 0.04, -0.03);
      head.add(hair);
      const backHair = new THREE.Mesh(
        new THREE.SphereGeometry(0.39, 14, 12, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.3, Math.PI * 0.42),
        stdMat('#5c3a21', 0.72, 0.06)
      );
      backHair.rotation.y = Math.PI;
      backHair.position.set(0, -0.02, -0.04);
      head.add(backHair);
      const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.055, 8, 22), stdMat('#facc15', 0.22, 0.8));
      wreath.rotation.x = Math.PI / 2 - 0.25;
      wreath.position.set(0, 0.21, 0);
      head.add(wreath);
      const cape = new THREE.Mesh(makeBeveledBox(0.76, 0.72, 0.1, 0.02), primary);
      cape.position.set(0, 0.42, -0.44);
      cape.rotation.x = 0.25;
      driver.add(cape);
      const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), stdMat('#facc15', 0.2, 0.88));
      clasp.rotation.x = Math.PI / 2;
      clasp.position.set(0, 0.66, -0.46);
      driver.add(clasp);
      break;
    }
    case 'cleopatra': {
      // Striped Egyptian nemes headdress + golden cobra crest
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.56, 12), primary);
      hood.position.set(0, 0.12, -0.06);
      head.add(hood);
      const cobra = new THREE.Mesh(new THREE.OctahedronGeometry(0.095), stdMat('#facc15', 0.18, 0.88));
      cobra.position.set(0, 0.42, 0.34);
      head.add(cobra);
      break;
    }
    case 'napoleon': {
      // Oversized iconic bicorne hat + red/white cockade!
      const hat = new THREE.Mesh(makeBeveledBox(0.95, 0.38, 0.32, 0.06), stdMat('#1e293b', 0.65, 0.15));
      hat.position.set(0, 0.4, 0.02);
      head.add(hat);
      const cockade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), accent);
      cockade.rotation.x = Math.PI / 2;
      cockade.position.set(0, 0.44, 0.2);
      head.add(cockade);
      break;
    }
    case 'lincoln': {
      // Towering stovepipe top hat + cute chinstrap beard!
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.07, 18), stdMat('#0f172a', 0.7, 0.1));
      brim.position.set(0, 0.32, 0);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.32, 0.68, 16), stdMat('#0f172a', 0.7, 0.1));
      top.position.set(0, 0.68, 0);
      const beard = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48), stdMat('#1c1917', 0.85, 0.05));
      beard.position.set(0, -0.08, 0.06);
      head.add(brim, top, beard);
      break;
    }
    case 'victoria': {
      // Jeweled velvet crown + ermine mantle!
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.28, 8), stdMat('#facc15', 0.18, 0.9));
      crown.position.set(0, 0.44, 0);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), stdMat('#38bdf8', 0.1, 0.3, '#38bdf8', 0.9));
      gem.position.set(0, 0.46, 0.25);
      head.add(crown, gem);
      break;
    }
    case 'nobunaga': {
      // Samurai kabuto helmet + sweeping golden crescent horns!
      const kabuto = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), stdMat('#18181b', 0.28, 0.75));
      kabuto.position.set(0, 0.08, 0);
      const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.46, 6), stdMat('#facc15', 0.2, 0.88));
      hornL.position.set(-0.22, 0.5, 0.18);
      hornL.rotation.z = 0.55;
      const hornR = hornL.clone();
      hornR.position.x = 0.22;
      hornR.rotation.z = -0.55;
      head.add(kabuto, hornL, hornR);
      break;
    }
    case 'genghis': {
      // Fur-trimmed steppe helm + brass spike + handlebar mustache!
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.11, 8, 18), stdMat('#fef3c7', 0.9, 0.05));
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 0.24, 0);
      const helm = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.5, 10), stdMat('#92400e', 0.35, 0.7));
      helm.position.set(0, 0.48, 0);
      const stache = new THREE.Mesh(makeBeveledBox(0.44, 0.08, 0.1, 0.02), stdMat('#1c1917', 0.85, 0.05));
      stache.position.set(0, -0.1, 0.36);
      head.add(rim, helm, stache);
      break;
    }
    case 'washington': {
      // Tricorne hat + white powdered side curls!
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.22, 3), stdMat('#1e3a8a', 0.6, 0.15));
      hat.position.set(0, 0.38, 0);
      head.add(hat);
      for (const side of [-0.36, 0.36]) {
        const curl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), stdMat('#f8fafc', 0.85, 0.05));
        curl.position.set(side, -0.02, -0.1);
        head.add(curl);
      }
      break;
    }
    case 'joan': {
      // Polished silver knight helm with crest + plume!
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65), chromeMat());
      helm.position.set(0, 0.06, 0);
      const plume = new THREE.Mesh(makeBeveledBox(0.1, 0.26, 0.56, 0.03), accent);
      plume.position.set(0, 0.44, -0.1);
      head.add(helm, plume);
      break;
    }
    case 'marie': {
      // Towering powdered Versailles coiffure + mini gold crown!
      const wig = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 14), stdMat('#f8fafc', 0.82, 0.05));
      wig.scale.set(1.05, 1.38, 0.96);
      wig.position.set(0, 0.34, -0.06);
      const miniCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.16, 6), stdMat('#facc15', 0.2, 0.9));
      miniCrown.position.set(0, 0.9, 0);
      head.add(wig, miniCrown);
      break;
    }
  }

  return { driver, head };
}

function buildGlider(def: GliderDef): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(0, 2.38, -0.2);

  const pMat = stdMat(
    def.primary,
    0.26,
    0.28,
    def.style === 'prism' || def.style === 'solar' ? def.primary : undefined,
    def.style === 'prism' || def.style === 'solar' ? 0.55 : 0
  );
  const sMat = stdMat(def.secondary, 0.32, 0.22);
  const aMat = stdMat(def.accent, 0.24, 0.5);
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
  const { group: chassis, seatY, seatZ, wheelPositions, isBike } = buildVehicleBody(kartDef, bodyMaterials);
  bodyPivot.add(chassis);

  const { driver: driverGroup, head: headGroup } = buildDriver(charDef, skin, seatY, seatZ, bodyMaterials);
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

  // Exhaust flames
  const exhaustFlames: THREE.Mesh[] = [];
  const exhaustOffsets = isBike ? [-0.22, 0.22] : [-0.52, 0.52];
  for (const side of exhaustOffsets) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 1.15, 10),
      new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.92 })
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side, isBike ? 0.98 : 0.44, isBike ? -2.25 : -2.42);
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
    new THREE.CircleGeometry(isBike ? 1.35 : 1.95, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false })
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
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), stdMat('#ef4444', 0.1, 0.2, '#ff2222', 1.6));
      led.position.y = 0.16;
      g.add(disc, led);
    } else {
      const col = allowed === 'green_shell' ? '#22c55e' : '#ef4444';
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.95, 10), stdMat('#cbd5e1', 0.3, 0.75));
      body.rotation.x = Math.PI / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 10), stdMat(col, 0.25, 0.4, col, 0.6));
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
        m.emissiveIntensity = 0.95;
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
  };
}
