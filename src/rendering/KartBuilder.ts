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
  getCarLiveryTextures,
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
  secondary: string,
  accent: string,
  pattern: 'stripe' | 'solid' | 'gradient' | 'neon' | 'check' | 'royal' = 'stripe',
  metallic = 0.32
): THREE.MeshPhysicalMaterial {
  const tex = getCarLiveryTextures(primary, secondary, accent, pattern);
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.018,
    roughness: 0.24,
    metalness: metallic,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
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
    bumpScale: bumpMap ? 0.025 : 0,
  });
}

function chromeMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.14,
    metalness: 0.94,
  });
}

function makeBeveledBox(w: number, h: number, l: number, bevel = 0.08): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const hw = Math.max(0.05, w * 0.5 - bevel);
  const hl = Math.max(0.05, l * 0.5 - bevel);
  s.moveTo(-hw, -hl);
  s.lineTo(hw, -hl);
  s.lineTo(hw, hl);
  s.lineTo(-hw, hl);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.05, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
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
    bumpScale: 0.045,
    roughness: 0.84,
    metalness: 0.08,
  });
  const rimMat = stdMat(def.rimColor, 0.2, 0.82);
  const accentMat = stdMat(
    def.accentColor,
    0.26,
    0.5,
    def.style === 'cyber' ? def.accentColor : undefined,
    def.style === 'cyber' ? 1.15 : 0
  );

  // Main tread cylinder + curved shoulder bevel torus rings
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w * 0.88, 22), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);

  const shoulderMat = stdMat(def.tireColor, 0.78, 0.1);
  for (const side of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.TorusGeometry(r * 0.86, r * 0.14, 8, 22), shoulderMat);
    sh.rotation.y = Math.PI / 2;
    sh.position.x = side * (w * 0.36);
    g.add(sh);
  }

  // Inner brake rotor disc
  const rotor = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.44, r * 0.44, w * 0.55, 16),
    stdMat('#64748b', 0.28, 0.88)
  );
  rotor.rotation.z = Math.PI / 2;
  g.add(rotor);

  // Recessed metallic dish rim
  const rimR = r * 0.58;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, w + 0.03, 18), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);

  // Outer lip ring
  for (const side of [-1, 1]) {
    const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.96, 0.025, 6, 20), chromeMat());
    lip.rotation.y = Math.PI / 2;
    lip.position.x = side * (w * 0.5);
    g.add(lip);
  }

  // Center lug cap
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.25, w + 0.1, 12), accentMat);
  cap.rotation.z = Math.PI / 2;
  g.add(cap);

  if (def.style === 'whitewall') {
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, 0.048, 8, 22), stdMat('#f8fafc', 0.45, 0.1));
      ring.rotation.y = Math.PI / 2;
      ring.position.x = side * (w * 0.5);
      g.add(ring);
    }
  } else if (def.style === 'cyber') {
    for (const side of [-1, 1]) {
      const glow = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.62, 0.04, 8, 24),
        stdMat(def.rimColor, 0.18, 0.4, def.rimColor, 1.45)
      );
      glow.rotation.y = Math.PI / 2;
      glow.position.x = side * (w * 0.52);
      g.add(glow);
    }
  } else if (def.style === 'monster' || def.style === 'spike') {
    const nubCount = def.style === 'spike' ? 10 : 12;
    for (let i = 0; i < nubCount; i++) {
      const ang = (i / nubCount) * Math.PI * 2;
      const nub = new THREE.Mesh(
        def.style === 'spike'
          ? new THREE.ConeGeometry(0.06, 0.17, 6)
          : new THREE.BoxGeometry(w * 0.92, 0.095, 0.13),
        def.style === 'spike' ? accentMat : shoulderMat
      );
      nub.position.set(0, Math.sin(ang) * (r + 0.03), Math.cos(ang) * (r + 0.03));
      nub.rotation.x = -ang + Math.PI / 2;
      g.add(nub);
    }
  } else {
    const spokes = def.style === 'gold' || def.style === 'wood' ? 6 : 5;
    for (let i = 0; i < spokes; i++) {
      const ang = (i / spokes) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, r * 0.94, 0.055), accentMat);
      spoke.rotation.x = ang;
      g.add(spoke);
    }
  }

  return g;
}

function buildKartChassis(
  def: KartDef,
  bodyMaterials: THREE.MeshStandardMaterial[]
): { group: THREE.Group; seatY: number; wheelPositions: [number, number, number][] } {
  const g = new THREE.Group();

  const pattern =
    def.style === 'cyber'
      ? 'neon'
      : def.style === 'royal'
        ? 'royal'
        : def.style === 'apex'
          ? 'stripe'
          : def.style === 'beetle'
            ? 'check'
            : 'stripe';
  const primary = paintMat(def.primary, def.secondary, def.accent, pattern, def.style === 'cyber' || def.style === 'apex' ? 0.52 : 0.28);
  const secondary = stdMat(def.secondary, 0.28, 0.55);
  const accent = stdMat(
    def.accent,
    0.22,
    0.6,
    def.style === 'cyber' ? def.accent : undefined,
    def.style === 'cyber' ? 1.25 : 0
  );
  const chrome = chromeMat();
  const darkMetal = stdMat('#1e293b', 0.45, 0.72);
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
  let wheelPositions: [number, number, number][] = [
    [-0.98, 0.42, 0.98],
    [0.98, 0.42, 0.98],
    [-1.06, 0.42, -0.94],
    [1.06, 0.42, -0.94],
  ];

  // Beveled undertray + front splitter
  add(makeBeveledBox(1.52, 0.24, 2.45, 0.05), darkMetal, 0, 0.36, 0.05);

  switch (def.style) {
    case 'f1':
      add(makeBeveledBox(1.06, 0.38, 2.65, 0.07), primary, 0, 0.56, 0.06);
      // Tapered F1 nose cone
      add(makeBeveledBox(0.62, 0.28, 1.18, 0.07), primary, 0, 0.48, 1.56, 0.08, 0, 0);
      // Sidepods
      add(makeBeveledBox(0.42, 0.28, 1.45, 0.06), secondary, -0.68, 0.48, -0.1);
      add(makeBeveledBox(0.42, 0.28, 1.45, 0.06), secondary, 0.68, 0.48, -0.1);
      // Front wing + endplates
      add(makeBeveledBox(2.05, 0.1, 0.48, 0.025), accent, 0, 0.32, 1.9);
      add(makeBeveledBox(0.08, 0.28, 0.52, 0.02), primary, -1.0, 0.42, 1.9);
      add(makeBeveledBox(0.08, 0.28, 0.52, 0.02), primary, 1.0, 0.42, 1.9);
      // Rear dual-plane wing
      add(makeBeveledBox(1.78, 0.1, 0.46, 0.025), accent, 0, 1.18, -1.26, -0.12, 0, 0);
      add(makeBeveledBox(0.09, 0.56, 0.42, 0.02), secondary, -0.86, 0.94, -1.24);
      add(makeBeveledBox(0.09, 0.56, 0.42, 0.02), secondary, 0.86, 0.94, -1.24);
      wheelPositions = [
        [-1.08, 0.42, 1.16], [1.08, 0.42, 1.16],
        [-1.12, 0.42, -0.96], [1.12, 0.42, -0.96],
      ];
      break;
    case 'beetle':
      add(new THREE.SphereGeometry(0.95, 20, 14), primary, 0, 0.66, 0.12).scale.set(0.94, 0.56, 1.42);
      add(makeBeveledBox(1.62, 0.24, 0.44, 0.06), chrome, 0, 0.42, 1.38);
      add(makeBeveledBox(1.58, 0.22, 0.4, 0.06), chrome, 0, 0.48, -1.18);
      break;
    case 'tank':
      add(makeBeveledBox(1.88, 0.54, 2.62, 0.08), primary, 0, 0.64, 0.04);
      add(makeBeveledBox(2.04, 0.24, 0.42, 0.05), accent, 0, 0.46, 1.46);
      add(makeBeveledBox(1.7, 0.26, 0.48, 0.05), secondary, 0, 0.94, -0.92);
      add(makeBeveledBox(0.22, 0.5, 1.3, 0.04), accent, -0.96, 0.72, 0);
      add(makeBeveledBox(0.22, 0.5, 1.3, 0.04), accent, 0.96, 0.72, 0);
      seatY = 0.72;
      break;
    case 'cyber':
      add(makeBeveledBox(1.48, 0.34, 2.62, 0.07), primary, 0, 0.54, 0.08);
      add(makeBeveledBox(1.0, 0.24, 1.15, 0.06), secondary, 0, 0.46, 1.48, 0.14, 0, 0);
      add(new THREE.BoxGeometry(1.82, 0.07, 0.22), accent, 0, 0.36, 1.82);
      add(new THREE.BoxGeometry(0.08, 0.09, 2.38), accent, -0.78, 0.58, 0.05);
      add(new THREE.BoxGeometry(0.08, 0.09, 2.38), accent, 0.78, 0.58, 0.05);
      add(makeBeveledBox(1.78, 0.09, 0.38, 0.02), accent, 0, 1.08, -1.26, -0.1, 0, 0);
      break;
    case 'buggy': {
      add(makeBeveledBox(1.46, 0.38, 2.28, 0.07), primary, 0, 0.56, 0.06);
      add(makeBeveledBox(1.36, 0.22, 0.82, 0.05), accent, 0, 0.46, 1.32, 0.2, 0, 0);
      // Curved tubular roll cage
      const curveL = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.56, 0.65, 0.42),
        new THREE.Vector3(-0.56, 1.48, -0.1),
        new THREE.Vector3(-0.56, 1.48, -0.78),
        new THREE.Vector3(-0.56, 0.72, -1.06),
      ]);
      const curveR = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.56, 0.65, 0.42),
        new THREE.Vector3(0.56, 1.48, -0.1),
        new THREE.Vector3(0.56, 1.48, -0.78),
        new THREE.Vector3(0.56, 0.72, -1.06),
      ]);
      add(new THREE.TubeGeometry(curveL, 14, 0.055, 8, false), chrome, 0, 0, 0);
      add(new THREE.TubeGeometry(curveR, 14, 0.055, 8, false), chrome, 0, 0, 0);
      add(new THREE.CylinderGeometry(0.055, 0.055, 1.15, 8), chrome, 0, 1.48, -0.42, 0, 0, Math.PI / 2);
      seatY = 0.68;
      break;
    }
    case 'royal':
      add(makeBeveledBox(1.58, 0.48, 2.48, 0.1), primary, 0, 0.6, 0.04);
      add(makeBeveledBox(1.7, 0.12, 2.6, 0.04), accent, 0, 0.82, 0.04);
      add(new THREE.SphereGeometry(0.48, 16, 12), accent, 0, 0.6, 1.34).scale.set(1.22, 0.68, 0.92);
      add(makeBeveledBox(1.36, 0.56, 0.22, 0.06), accent, 0, 1.04, -1.12);
      break;
    case 'bike':
      add(makeBeveledBox(0.76, 0.48, 2.4, 0.09), primary, 0, 0.58, 0.04);
      add(makeBeveledBox(0.98, 0.34, 0.76, 0.08), secondary, 0, 0.68, 0.86, 0.22, 0, 0);
      add(new THREE.CylinderGeometry(0.045, 0.045, 1.18, 8), chrome, 0, 0.94, 0.68, 0, 0, Math.PI / 2);
      wheelPositions = [
        [-0.38, 0.42, 1.08], [0.38, 0.42, 1.08],
        [-0.44, 0.42, -0.96], [0.44, 0.42, -0.96],
      ];
      seatY = 0.68;
      break;
    case 'cloud':
      add(new THREE.SphereGeometry(0.9, 20, 14), primary, 0, 0.62, 0.08).scale.set(0.96, 0.54, 1.48);
      add(makeBeveledBox(1.66, 0.22, 0.54, 0.06), chrome, 0, 0.48, 1.28);
      add(makeBeveledBox(0.14, 0.58, 0.98, 0.04), accent, -0.7, 0.88, -0.95, -0.18, 0, -0.2);
      add(makeBeveledBox(0.14, 0.58, 0.98, 0.04), accent, 0.7, 0.88, -0.95, -0.18, 0, 0.2);
      break;
    case 'apex':
      add(makeBeveledBox(1.54, 0.34, 2.6, 0.07), primary, 0, 0.54, 0.06);
      add(makeBeveledBox(1.08, 0.26, 1.05, 0.06), secondary, 0, 0.48, 1.4, 0.14, 0, 0);
      add(makeBeveledBox(1.94, 0.1, 0.48, 0.025), accent, 0, 0.32, 1.78);
      add(makeBeveledBox(1.82, 0.1, 0.5, 0.025), secondary, 0, 1.22, -1.25, -0.1, 0, 0);
      add(makeBeveledBox(0.12, 0.64, 0.46, 0.02), accent, -0.84, 0.88, -1.22);
      add(makeBeveledBox(0.12, 0.64, 0.46, 0.02), accent, 0.84, 0.88, -1.22);
      break;
    default: // standard
      add(makeBeveledBox(1.48, 0.38, 2.34, 0.08), primary, 0, 0.55, 0.06);
      add(makeBeveledBox(1.14, 0.28, 1.0, 0.07), primary, 0, 0.5, 1.28, 0.18, 0, 0);
      add(makeBeveledBox(1.56, 0.18, 0.32, 0.04), accent, 0, 0.42, 1.66);
      add(makeBeveledBox(1.44, 0.12, 0.36, 0.03), secondary, 0, 1.02, -1.12, -0.1, 0, 0);
      add(makeBeveledBox(0.1, 0.44, 0.28, 0.02), darkMetal, -0.56, 0.8, -1.1);
      add(makeBeveledBox(0.1, 0.44, 0.28, 0.02), darkMetal, 0.56, 0.8, -1.1);
      break;
  }

  // Visible suspension wishbone axles connecting chassis to wheel hubs
  for (const [wx, wy, wz] of wheelPositions) {
    const axleLen = Math.abs(wx) * 0.92;
    add(new THREE.CylinderGeometry(0.05, 0.05, axleLen, 8), darkMetal, wx * 0.5, wy, wz, 0, 0, Math.PI / 2);
  }

  // Sculpted racing bucket seat + headrest + glowing dash cluster
  add(makeBeveledBox(0.9, 0.62, 0.24, 0.06), stdMat('#111827', 0.82, 0.12), 0, seatY + 0.28, -0.48, -0.18, 0, 0);
  add(makeBeveledBox(0.46, 0.24, 0.2, 0.05), stdMat('#1f2937', 0.82, 0.1), 0, seatY + 0.68, -0.56);
  add(new THREE.CylinderGeometry(0.055, 0.068, 0.68, 10), darkMetal, 0, seatY + 0.28, 0.58, -0.55, 0, 0);
  const sWheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 10, 20), stdMat('#0f172a', 0.6, 0.2));
  sWheel.position.set(0, seatY + 0.48, 0.39);
  sWheel.rotation.x = 0.4;
  g.add(sWheel);
  // Dash screen glow
  add(new THREE.BoxGeometry(0.38, 0.12, 0.06), stdMat('#00f5ff', 0.2, 0.2, '#00e5ff', 0.95), 0, seatY + 0.42, 0.68, -0.3, 0, 0);

  // Flared chrome turbine exhaust trumpets pointing backward (-Z)
  for (const side of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.68, 14), chrome);
    pipe.position.set(side, 0.84, -1.18);
    pipe.rotation.x = Math.PI / 2 - 0.32;
    pipe.castShadow = true;
    g.add(pipe);
    const core = new THREE.Mesh(
      new THREE.CircleGeometry(0.1, 12),
      stdMat('#0f172a', 0.2, 0.5, '#ff6b00', 0.65)
    );
    core.position.set(side, 0.94, -1.51);
    core.rotation.y = Math.PI;
    g.add(core);
  }

  // Ringed front headlights + rear red brake light lenses
  for (const side of [-0.42, 0.42]) {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 14), chrome);
    bezel.position.set(side, 0.62, 1.56);
    g.add(bezel);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), stdMat('#fef9c3', 0.1, 0.2, '#fef08a', 1.4));
    lamp.position.set(side, 0.62, 1.54);
    g.add(lamp);

    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.08), stdMat('#dc2626', 0.2, 0.2, '#ff2222', 1.25));
    brake.position.set(side, 0.62, -1.26);
    g.add(brake);
  }

  return { group: g, seatY, wheelPositions };
}

function buildDriver(
  charDef: CharacterDef,
  skin: CharacterSkin,
  seatY: number,
  bodyMaterials: THREE.MeshStandardMaterial[]
): { driver: THREE.Group; head: THREE.Group } {
  const driver = new THREE.Group();
  driver.position.set(0, seatY, -0.05);

  const fabric = getFabricBumpTexture();
  const primary = stdMat(skin.primary, 0.46, 0.18, undefined, 0, fabric);
  const secondary = stdMat(skin.secondary, 0.52, 0.14, undefined, 0, fabric);
  const accent = stdMat(
    skin.accent,
    0.28,
    0.42,
    skin.pattern === 'neon' ? skin.accent : undefined,
    skin.pattern === 'neon' ? 0.75 : 0
  );
  const glossyEye = new THREE.MeshPhysicalMaterial({
    color: skin.visorOrEye,
    roughness: 0.08,
    metalness: 0.35,
    clearcoat: 1.0,
    emissive:
      skin.pattern === 'neon' || charDef.archetype === 'phantom' || charDef.archetype === 'sprite'
        ? skin.visorOrEye
        : '#000000',
    emissiveIntensity:
      skin.pattern === 'neon' || charDef.archetype === 'phantom' || charDef.archetype === 'sprite' ? 0.9 : 0,
  });
  bodyMaterials.push(primary, secondary, accent);

  const scale = charDef.weightClass === 'Heavy' ? 1.12 : charDef.weightClass === 'Light' ? 0.88 : 1.0;
  driver.scale.setScalar(scale);

  // Sculpted torso + collar + racing belt
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.36, 8, 16), primary);
  torso.position.set(0, 0.42, -0.06);
  torso.rotation.x = 0.12;
  torso.castShadow = true;
  driver.add(torso);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 16), accent);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.68, -0.04);
  driver.add(collar);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.12, 16), accent);
  belt.position.set(0, 0.35, -0.06);
  driver.add(belt);

  // Shoulders, arms, and gloved hands gripping steering wheel
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.42, 6, 10), secondary);
    arm.position.set(side * 0.34, 0.48, 0.16);
    arm.rotation.set(Math.PI / 2 - 0.15, 0, side * -0.25);
    arm.castShadow = true;
    driver.add(arm);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), accent);
    glove.position.set(side * 0.22, 0.46, 0.42);
    driver.add(glove);
  }

  // Head group
  const head = new THREE.Group();
  head.position.set(0, 0.94, -0.02);
  driver.add(head);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), primary);
  headMesh.castShadow = true;
  head.add(headMesh);

  if (charDef.archetype === 'racer' || charDef.archetype === 'android') {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.21, 0.26), glossyEye);
    visor.position.set(0, 0.04, 0.24);
    head.add(visor);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.045, 0.28), chromeMat());
    rim.position.set(0, 0.15, 0.23);
    head.add(rim);
  } else {
    for (const side of [-0.14, 0.14]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), glossyEye);
      eye.position.set(side, 0.05, 0.31);
      head.add(eye);
      const gleam = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      gleam.position.set(side + 0.02, 0.08, 0.36);
      head.add(gleam);
    }
  }

  // Archetype iconic sculpted extras
  switch (charDef.archetype) {
    case 'racer': {
      const crest = new THREE.Mesh(makeBeveledBox(0.14, 0.19, 0.58, 0.03), accent);
      crest.position.set(0, 0.33, -0.04);
      head.add(crest);
      break;
    }
    case 'fox': {
      for (const side of [-0.22, 0.22]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 8), primary);
        ear.position.set(side, 0.34, -0.02);
        ear.rotation.z = -side * 1.1;
        head.add(ear);
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), secondary);
        inner.position.set(side, 0.32, 0.04);
        inner.rotation.z = -side * 1.1;
        head.add(inner);
      }
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 10), secondary);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, -0.08, 0.36);
      head.add(snout);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), stdMat('#111827', 0.2, 0.3));
      nose.position.set(0, -0.06, 0.5);
      head.add(nose);
      break;
    }
    case 'dino': {
      for (let i = 0; i < 3; i++) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 8), accent);
        horn.position.set(0, 0.36 - i * 0.1, -0.05 - i * 0.2);
        horn.rotation.x = -0.35 - i * 0.35;
        head.add(horn);
      }
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 12), accent);
      shell.scale.set(0.95, 0.95, 0.65);
      shell.position.set(0, 0.44, -0.38);
      driver.add(shell);
      break;
    }
    case 'android': {
      for (const side of [-0.26, 0.26]) {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 8), chromeMat());
        ant.position.set(side, 0.38, -0.05);
        ant.rotation.z = -side * 0.8;
        head.add(ant);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), stdMat(skin.accent, 0.15, 0.3, skin.accent, 1.3));
        tip.position.set(side * 1.35, 0.52, -0.05);
        head.add(tip);
      }
      break;
    }
    case 'sprite': {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.042, 10, 24),
        stdMat(skin.accent, 0.15, 0.5, skin.accent, 1.45)
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, 0.5, 0);
      head.add(halo);
      break;
    }
    case 'bear': {
      for (const side of [-0.26, 0.26]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), secondary);
        ear.position.set(side, 0.32, 0);
        head.add(ear);
      }
      const scarfTail = new THREE.Mesh(makeBeveledBox(0.22, 0.08, 0.5, 0.02), accent);
      scarfTail.position.set(0.18, 0.62, -0.38);
      scarfTail.rotation.x = 0.28;
      driver.add(scarfTail);
      break;
    }
    case 'royal': {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.19, 0.26, 8), stdMat('#facc15', 0.18, 0.88));
      crown.position.set(0, 0.42, 0);
      head.add(crown);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), stdMat(skin.accent, 0.1, 0.2, skin.accent, 1.2));
      gem.position.set(0, 0.44, 0.23);
      head.add(gem);
      const cape = new THREE.Mesh(makeBeveledBox(0.72, 0.68, 0.08, 0.02), accent);
      cape.position.set(0, 0.38, -0.44);
      cape.rotation.x = 0.28;
      driver.add(cape);
      break;
    }
    case 'monkey': {
      for (const side of [-0.36, 0.36]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), secondary);
        ear.position.set(side, 0.04, -0.02);
        head.add(ear);
      }
      const goggles = new THREE.Mesh(makeBeveledBox(0.58, 0.18, 0.16, 0.03), accent);
      goggles.position.set(0, 0.22, 0.21);
      head.add(goggles);
      break;
    }
    case 'phantom': {
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.39, 0.6, 12), secondary);
      hood.position.set(0, 0.36, -0.14);
      hood.rotation.x = -0.35;
      head.add(hood);
      break;
    }
    case 'shark': {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.44, 6), accent);
      fin.scale.set(0.35, 1, 1.4);
      fin.position.set(0, 0.42, -0.08);
      fin.rotation.x = -0.3;
      head.add(fin);
      const shades = new THREE.Mesh(makeBeveledBox(0.58, 0.16, 0.18, 0.02), chromeMat());
      shades.position.set(0, 0.06, 0.29);
      head.add(shades);
      break;
    }
  }

  return { driver, head };
}

function buildGlider(def: GliderDef): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(0, 2.28, -0.2);

  const pMat = stdMat(
    def.primary,
    0.28,
    0.28,
    def.style === 'prism' || def.style === 'solar' ? def.primary : undefined,
    def.style === 'prism' || def.style === 'solar' ? 0.55 : 0
  );
  const sMat = stdMat(def.secondary, 0.34, 0.22);
  const aMat = stdMat(def.accent, 0.26, 0.5);
  pMat.side = THREE.DoubleSide;
  sMat.side = THREE.DoubleSide;

  // Twin brushed-metal V support struts
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 1.38, 8), chromeMat());
    strut.position.set(side * 0.42, -0.58, 0);
    strut.rotation.z = side * -0.45;
    pivot.add(strut);
  }

  if (def.style === 'parasol') {
    const dome = new THREE.Mesh(new THREE.ConeGeometry(2.2, 0.85, 16, 1, true), pMat);
    dome.position.set(0, 0.28, 0);
    pivot.add(dome);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.065, 8, 28), sMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, -0.14, 0);
    pivot.add(rim);
  } else if (def.style === 'delta' || def.style === 'dart' || def.style === 'bat') {
    const wing = new THREE.Mesh(makeBeveledBox(4.5, 0.12, 1.6, 0.03), pMat);
    wing.position.set(0, 0.1, -0.15);
    pivot.add(wing);
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(makeBeveledBox(1.45, 0.1, 1.18, 0.025), sMat);
      tip.position.set(side * 1.92, 0.2, -0.46);
      tip.rotation.set(0, side * 0.45, side * 0.18);
      pivot.add(tip);
    }
    const fin = new THREE.Mesh(makeBeveledBox(0.14, 0.58, 1.28, 0.02), aMat);
    fin.position.set(0, 0.36, -0.35);
    pivot.add(fin);
  } else if (def.style === 'butterfly') {
    for (const side of [-1, 1]) {
      const upper = new THREE.Mesh(new THREE.CircleGeometry(1.38, 16), pMat);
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
    const center = new THREE.Mesh(makeBeveledBox(2.65, 0.12, 1.52, 0.03), pMat);
    center.position.set(0, 0.15, 0);
    pivot.add(center);
    for (const side of [-1, 1]) {
      const flap = new THREE.Mesh(makeBeveledBox(1.58, 0.1, 1.32, 0.025), sMat);
      flap.position.set(side * 1.88, 0.02, -0.12);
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
  const { group: chassis, seatY, wheelPositions } = buildKartChassis(kartDef, bodyMaterials);
  bodyPivot.add(chassis);

  const { driver: driverGroup, head: headGroup } = buildDriver(charDef, skin, seatY, bodyMaterials);
  bodyPivot.add(driverGroup);

  const frontWheelPivots: THREE.Group[] = [];
  const allWheelMeshes: THREE.Object3D[] = [];

  for (let i = 0; i < 4; i++) {
    const [wx, wy, wz] = wheelPositions[i];
    const isFront = i < 2;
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
  for (const side of [-0.46, 0.46]) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 1.05, 10),
      new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.92 })
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side, 0.94, -1.86);
    flame.visible = false;
    bodyPivot.add(flame);
    exhaustFlames.push(flame);
  }

  const sparkL = new THREE.Object3D();
  sparkL.position.set(-1.08, 0.2, -1.06);
  const sparkR = new THREE.Object3D();
  sparkR.position.set(1.08, 0.2, -1.06);
  bodyPivot.add(sparkL, sparkR);

  const trailItemAnchor = new THREE.Object3D();
  trailItemAnchor.position.set(0, 0.72, -2.08);
  bodyPivot.add(trailItemAnchor);

  // Contact ground shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.62, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, 0.06, 0);
  root.add(shadowDisc);

  // Team glow ring for Turbo Strike (Blue vs Orange — hidden in races!)
  const teamRing = new THREE.Mesh(
    new THREE.RingGeometry(1.68, 2.02, 28),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
  );
  teamRing.rotation.x = -Math.PI / 2;
  teamRing.position.set(0, 0.1, 0);
  teamRing.visible = false;
  root.add(teamRing);

  // Visual held trailing item (banana / green shell / red shell)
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
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.9, 8), stdMat('#facc15', 0.35, 0.1));
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.24, 6), stdMat('#78350f', 0.8, 0.05));
      stem.position.y = 0.52;
      g.add(body, stem);
    } else {
      const col = allowed === 'green_shell' ? '#22c55e' : '#ef4444';
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 8), stdMat(col, 0.25, 0.35));
      dome.scale.set(1, 0.72, 1);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.1, 6, 14), stdMat('#fef9c3', 0.5, 0.1));
      rim.rotation.x = Math.PI / 2;
      g.add(dome, rim);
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
    driverGroup.rotation.z = -steerRad * 0.25;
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
