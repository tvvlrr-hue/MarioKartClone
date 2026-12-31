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

export interface BuiltKart {
  root: THREE.Group;
  bodyPivot: THREE.Group; // leans/tilts/spins during tricks & spinout
  driverGroup: THREE.Group;
  headGroup: THREE.Group;
  frontWheelPivots: THREE.Group[];
  allWheelMeshes: THREE.Object3D[];
  gliderPivot: THREE.Group;
  exhaustFlames: THREE.Mesh[];
  sparkAnchors: [THREE.Object3D, THREE.Object3D]; // left, right rear tires
  trailItemAnchor: THREE.Object3D;
  bodyMaterials: THREE.MeshStandardMaterial[];
  shadowDisc: THREE.Mesh;
  setStarEffect: (active: boolean, time: number) => void;
  setGliderOpen: (openAmount: number) => void;
  setBoostFlame: (intensity: number, colorHex?: number) => void;
  setWheelAnim: (steerRad: number, spinDeltaRad: number) => void;
  setHeldTrailItem: (itemId: string | null) => void;
}

function stdMat(color: string | number, roughness = 0.35, metalness = 0.25, emissive?: string | number, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: emissive !== undefined ? emissive : 0x000000,
    emissiveIntensity,
  });
}

function buildWheelMesh(def: WheelDef): THREE.Group {
  const g = new THREE.Group();
  const r = def.radius;
  const w = def.width;

  const tireMat = stdMat(def.tireColor, 0.82, 0.08);
  const rimMat = stdMat(def.rimColor, 0.25, 0.72);
  const accentMat = stdMat(def.accentColor, 0.35, 0.3, def.style === 'cyber' ? def.accentColor : undefined, def.style === 'cyber' ? 0.9 : 0);

  // Main tire cylinder rotated so axis is along X
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 18), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);

  // Rim hub
  const rimR = r * 0.58;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, w + 0.04, 14), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);

  // Center cap
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.24, r * 0.24, w + 0.09, 10), accentMat);
  cap.rotation.z = Math.PI / 2;
  g.add(cap);

  // Style details
  if (def.style === 'whitewall') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, 0.045, 6, 18), stdMat('#f8fafc', 0.5, 0.1));
    ring.rotation.y = Math.PI / 2;
    ring.position.x = w * 0.51;
    g.add(ring);
    const ring2 = ring.clone();
    ring2.position.x = -w * 0.51;
    g.add(ring2);
  } else if (def.style === 'cyber') {
    const glow = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, 0.035, 6, 18), stdMat(def.rimColor, 0.2, 0.4, def.rimColor, 1.3));
    glow.rotation.y = Math.PI / 2;
    glow.position.x = w * 0.52;
    g.add(glow);
    const glow2 = glow.clone();
    glow2.position.x = -w * 0.52;
    g.add(glow2);
  } else if (def.style === 'monster' || def.style === 'spike') {
    const nubCount = def.style === 'spike' ? 8 : 10;
    for (let i = 0; i < nubCount; i++) {
      const ang = (i / nubCount) * Math.PI * 2;
      const nub = new THREE.Mesh(
        def.style === 'spike'
          ? new THREE.ConeGeometry(0.06, 0.16, 6)
          : new THREE.BoxGeometry(w * 0.9, 0.1, 0.14),
        def.style === 'spike' ? accentMat : tireMat
      );
      nub.position.set(0, Math.sin(ang) * (r + 0.04), Math.cos(ang) * (r + 0.04));
      nub.rotation.x = -ang + Math.PI / 2;
      g.add(nub);
    }
  } else if (def.style === 'gold' || def.style === 'wood' || def.style === 'standard') {
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, r * 0.9, 0.06), accentMat);
      spoke.rotation.x = ang;
      g.add(spoke);
    }
  }

  return g;
}

function buildKartChassis(def: KartDef, bodyMaterials: THREE.MeshStandardMaterial[]): { group: THREE.Group; seatY: number; wheelPositions: [number, number, number][] } {
  const g = new THREE.Group();
  const primary = stdMat(def.primary, 0.28, def.style === 'cyber' || def.style === 'apex' ? 0.55 : 0.28);
  const secondary = stdMat(def.secondary, 0.35, 0.35);
  const accent = stdMat(def.accent, 0.25, 0.5, def.style === 'cyber' ? def.accent : undefined, def.style === 'cyber' ? 1.1 : 0);
  bodyMaterials.push(primary, secondary, accent);

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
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
    [-0.95, 0.42, 0.98],
    [0.95, 0.42, 0.98],
    [-1.02, 0.42, -0.92],
    [1.02, 0.42, -0.92],
  ];

  // Floorpan
  add(new THREE.BoxGeometry(1.45, 0.24, 2.3), secondary, 0, 0.38, 0.05);

  switch (def.style) {
    case 'f1':
      add(new THREE.BoxGeometry(1.1, 0.36, 2.6), primary, 0, 0.56, 0.1);
      add(new THREE.BoxGeometry(0.68, 0.28, 1.1), primary, 0, 0.5, 1.5);
      add(new THREE.BoxGeometry(1.9, 0.1, 0.45), accent, 0, 0.34, 1.85);
      add(new THREE.BoxGeometry(1.6, 0.1, 0.42), accent, 0, 1.15, -1.25);
      add(new THREE.BoxGeometry(0.12, 0.55, 0.28), secondary, -0.58, 0.85, -1.22);
      add(new THREE.BoxGeometry(0.12, 0.55, 0.28), secondary, 0.58, 0.85, -1.22);
      wheelPositions = [
        [-1.05, 0.42, 1.15], [1.05, 0.42, 1.15],
        [-1.08, 0.42, -0.95], [1.08, 0.42, -0.95],
      ];
      break;
    case 'beetle':
      add(new THREE.SphereGeometry(0.95, 14, 10), primary, 0, 0.65, 0.15).scale.set(0.9, 0.55, 1.38);
      add(new THREE.BoxGeometry(1.55, 0.26, 0.4), accent, 0, 0.44, 1.32);
      add(new THREE.BoxGeometry(1.5, 0.24, 0.36), secondary, 0, 0.52, -1.15);
      break;
    case 'tank':
      add(new THREE.BoxGeometry(1.82, 0.56, 2.55), primary, 0, 0.62, 0.05);
      add(new THREE.BoxGeometry(1.95, 0.22, 0.38), accent, 0, 0.48, 1.42);
      add(new THREE.BoxGeometry(1.65, 0.25, 0.45), secondary, 0, 0.9, -0.9);
      add(new THREE.BoxGeometry(0.16, 0.5, 1.2), accent, -0.94, 0.72, 0);
      add(new THREE.BoxGeometry(0.16, 0.5, 1.2), accent, 0.94, 0.72, 0);
      seatY = 0.72;
      break;
    case 'cyber':
      add(new THREE.BoxGeometry(1.42, 0.34, 2.55), primary, 0, 0.54, 0.1);
      add(new THREE.BoxGeometry(0.9, 0.24, 1.1), secondary, 0, 0.48, 1.45, 0.16, 0, 0);
      add(new THREE.BoxGeometry(1.75, 0.08, 0.28), accent, 0, 0.38, 1.75);
      add(new THREE.BoxGeometry(0.08, 0.1, 2.3), accent, -0.74, 0.58, 0.05);
      add(new THREE.BoxGeometry(0.08, 0.1, 2.3), accent, 0.74, 0.58, 0.05);
      add(new THREE.BoxGeometry(1.7, 0.1, 0.36), accent, 0, 1.05, -1.25);
      break;
    case 'buggy':
      add(new THREE.BoxGeometry(1.42, 0.38, 2.2), primary, 0, 0.56, 0.08);
      add(new THREE.BoxGeometry(1.3, 0.22, 0.75), accent, 0, 0.46, 1.32, 0.22, 0, 0);
      // Roll cage
      add(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), secondary, -0.56, 1.05, -0.35, -0.25, 0, 0);
      add(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), secondary, 0.56, 1.05, -0.35, -0.25, 0, 0);
      add(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6), secondary, 0, 1.52, -0.5, 0, 0, Math.PI / 2);
      seatY = 0.68;
      break;
    case 'royal':
      add(new THREE.BoxGeometry(1.55, 0.46, 2.45), primary, 0, 0.6, 0.05);
      add(new THREE.BoxGeometry(1.66, 0.14, 2.55), secondary, 0, 0.8, 0.05);
      add(new THREE.SphereGeometry(0.45, 12, 8), secondary, 0, 0.6, 1.32).scale.set(1.2, 0.7, 0.9);
      add(new THREE.BoxGeometry(1.3, 0.5, 0.2), secondary, 0, 1.02, -1.1);
      break;
    case 'bike':
      add(new THREE.BoxGeometry(0.72, 0.48, 2.35), primary, 0, 0.58, 0.05);
      add(new THREE.BoxGeometry(0.95, 0.34, 0.72), secondary, 0, 0.68, 0.85, 0.25, 0, 0);
      add(new THREE.BoxGeometry(1.1, 0.1, 0.14), accent, 0, 0.92, 0.68);
      wheelPositions = [
        [-0.36, 0.42, 1.08], [0.36, 0.42, 1.08],
        [-0.42, 0.42, -0.96], [0.42, 0.42, -0.96],
      ];
      seatY = 0.68;
      break;
    case 'cloud':
      add(new THREE.SphereGeometry(0.88, 14, 10), primary, 0, 0.62, 0.1).scale.set(0.95, 0.52, 1.45);
      add(new THREE.BoxGeometry(1.6, 0.22, 0.5), secondary, 0, 0.5, 1.25);
      // Retro tailfins
      add(new THREE.BoxGeometry(0.14, 0.55, 0.9), accent, -0.68, 0.85, -0.95, -0.2, 0, -0.18);
      add(new THREE.BoxGeometry(0.14, 0.55, 0.9), accent, 0.68, 0.85, -0.95, -0.2, 0, 0.18);
      break;
    case 'apex':
      add(new THREE.BoxGeometry(1.5, 0.34, 2.55), primary, 0, 0.54, 0.08);
      add(new THREE.BoxGeometry(1.05, 0.26, 1.0), secondary, 0, 0.48, 1.38, 0.14, 0, 0);
      add(new THREE.BoxGeometry(1.85, 0.1, 0.45), accent, 0, 0.32, 1.72);
      add(new THREE.BoxGeometry(1.72, 0.1, 0.46), secondary, 0, 1.18, -1.24);
      add(new THREE.BoxGeometry(0.14, 0.62, 0.42), accent, -0.82, 0.86, -1.2);
      add(new THREE.BoxGeometry(0.14, 0.62, 0.42), accent, 0.82, 0.86, -1.2);
      break;
    default: // standard
      add(new THREE.BoxGeometry(1.42, 0.38, 2.25), primary, 0, 0.55, 0.08);
      add(new THREE.BoxGeometry(1.12, 0.28, 0.95), primary, 0, 0.5, 1.28, 0.18, 0, 0);
      add(new THREE.BoxGeometry(1.48, 0.18, 0.3), accent, 0, 0.42, 1.62);
      add(new THREE.BoxGeometry(1.32, 0.12, 0.32), secondary, 0, 0.98, -1.08);
      break;
  }

  // Seat + steering column + wheel
  add(new THREE.BoxGeometry(0.86, 0.56, 0.22), stdMat('#1f2937', 0.85, 0.1), 0, seatY + 0.26, -0.46, -0.18, 0, 0);
  add(new THREE.CylinderGeometry(0.06, 0.07, 0.65, 8), stdMat('#334155', 0.5, 0.5), 0, seatY + 0.28, 0.56, -0.55, 0, 0);
  const sWheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 16), stdMat('#111827', 0.6, 0.2));
  sWheel.position.set(0, seatY + 0.48, 0.38);
  sWheel.rotation.x = 0.4;
  g.add(sWheel);

  // Twin exhaust pipes (pointed back along -Z)
  for (const side of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.62, 10), stdMat('#64748b', 0.25, 0.85));
    pipe.position.set(side, 0.82, -1.16);
    pipe.rotation.x = Math.PI / 2 - 0.32;
    pipe.castShadow = true;
    g.add(pipe);
  }

  // Headlights
  for (const side of [-0.42, 0.42]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), stdMat('#fef9c3', 0.15, 0.2, '#fef08a', 1.1));
    lamp.position.set(side, 0.62, 1.56);
    g.add(lamp);
  }

  return { group: g, seatY, wheelPositions };
}

function buildDriver(charDef: CharacterDef, skin: CharacterSkin, seatY: number, bodyMaterials: THREE.MeshStandardMaterial[]): { driver: THREE.Group; head: THREE.Group } {
  const driver = new THREE.Group();
  driver.position.set(0, seatY, -0.05);

  const primary = stdMat(skin.primary, 0.35, 0.2);
  const secondary = stdMat(skin.secondary, 0.45, 0.15);
  const accent = stdMat(skin.accent, 0.3, 0.35, skin.pattern === 'neon' ? skin.accent : undefined, skin.pattern === 'neon' ? 0.65 : 0);
  const eyeMat = stdMat(skin.visorOrEye, 0.15, 0.2, skin.pattern === 'neon' || charDef.archetype === 'phantom' || charDef.archetype === 'sprite' ? skin.visorOrEye : undefined, 0.8);
  bodyMaterials.push(primary, secondary, accent);

  const scale = charDef.weightClass === 'Heavy' ? 1.12 : charDef.weightClass === 'Light' ? 0.88 : 1.0;
  driver.scale.setScalar(scale);

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.36, 6, 12), primary);
  torso.position.set(0, 0.42, -0.06);
  torso.rotation.x = 0.12;
  torso.castShadow = true;
  driver.add(torso);

  // Stripe / belt accent
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.12, 12), accent);
  belt.position.set(0, 0.36, -0.06);
  driver.add(belt);

  // Arms reaching forward to steering wheel
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.42, 4, 8), secondary);
    arm.position.set(side * 0.34, 0.48, 0.16);
    arm.rotation.set(Math.PI / 2 - 0.15, 0, side * -0.25);
    arm.castShadow = true;
    driver.add(arm);
  }

  // Head group (turns with steering!)
  const head = new THREE.Group();
  head.position.set(0, 0.94, -0.02);
  driver.add(head);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), primary);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Eyes / Visor facing +Z
  if (charDef.archetype === 'racer' || charDef.archetype === 'android') {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.24), eyeMat);
    visor.position.set(0, 0.04, 0.24);
    head.add(visor);
  } else {
    for (const side of [-0.14, 0.14]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), eyeMat);
      eye.position.set(side, 0.05, 0.3);
      head.add(eye);
    }
  }

  // Archetype iconic silhouette extras
  switch (charDef.archetype) {
    case 'racer': {
      // Racing cap / helmet crest
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.56), accent);
      crest.position.set(0, 0.32, -0.04);
      head.add(crest);
      break;
    }
    case 'fox': {
      for (const side of [-0.22, 0.22]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 6), primary);
        ear.position.set(side, 0.34, -0.02);
        ear.rotation.z = -side * 1.1;
        head.add(ear);
      }
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 8), secondary);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, -0.08, 0.36);
      head.add(snout);
      break;
    }
    case 'dino': {
      // Spikes + shell on back
      for (let i = 0; i < 3; i++) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 6), accent);
        horn.position.set(0, 0.36 - i * 0.1, -0.05 - i * 0.2);
        horn.rotation.x = -0.35 - i * 0.35;
        head.add(horn);
      }
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), accent);
      shell.scale.set(0.95, 0.95, 0.65);
      shell.position.set(0, 0.44, -0.36);
      driver.add(shell);
      break;
    }
    case 'android': {
      for (const side of [-0.26, 0.26]) {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 6), accent);
        ant.position.set(side, 0.38, -0.05);
        ant.rotation.z = -side * 0.8;
        head.add(ant);
      }
      break;
    }
    case 'sprite': {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 18), stdMat(skin.accent, 0.2, 0.5, skin.accent, 1.3));
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, 0.5, 0);
      head.add(halo);
      break;
    }
    case 'bear': {
      for (const side of [-0.26, 0.26]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), secondary);
        ear.position.set(side, 0.32, 0);
        head.add(ear);
      }
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.08, 8, 16), accent);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.set(0, 0.66, -0.04);
      driver.add(scarf);
      break;
    }
    case 'royal': {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.26, 6), stdMat('#facc15', 0.2, 0.8));
      crown.position.set(0, 0.42, 0);
      head.add(crown);
      const cape = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.68, 0.08), accent);
      cape.position.set(0, 0.38, -0.44);
      cape.rotation.x = 0.25;
      driver.add(cape);
      break;
    }
    case 'monkey': {
      for (const side of [-0.36, 0.36]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), secondary);
        ear.position.set(side, 0.04, -0.02);
        head.add(ear);
      }
      const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.14), accent);
      goggles.position.set(0, 0.22, 0.2);
      head.add(goggles);
      break;
    }
    case 'phantom': {
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.56, 8), secondary);
      hood.position.set(0, 0.36, -0.14);
      hood.rotation.x = -0.35;
      head.add(hood);
      break;
    }
    case 'shark': {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 4), accent);
      fin.scale.set(0.35, 1, 1.4);
      fin.position.set(0, 0.42, -0.08);
      fin.rotation.x = -0.3;
      head.add(fin);
      const shades = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.18), stdMat('#0f172a', 0.1, 0.8));
      shades.position.set(0, 0.06, 0.29);
      head.add(shades);
      break;
    }
  }

  return { driver, head };
}

function buildGlider(def: GliderDef): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(0, 2.25, -0.2);

  const pMat = stdMat(def.primary, 0.35, 0.2, def.style === 'prism' || def.style === 'solar' ? def.primary : undefined, def.style === 'prism' || def.style === 'solar' ? 0.45 : 0);
  const sMat = stdMat(def.secondary, 0.4, 0.18);
  const aMat = stdMat(def.accent, 0.3, 0.45);
  pMat.side = THREE.DoubleSide;
  sMat.side = THREE.DoubleSide;

  // Support mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 6), stdMat('#334155', 0.5, 0.5));
  mast.position.set(0, -0.58, 0);
  pivot.add(mast);

  if (def.style === 'parasol') {
    const dome = new THREE.Mesh(new THREE.ConeGeometry(2.15, 0.8, 12, 1, true), pMat);
    dome.position.set(0, 0.25, 0);
    pivot.add(dome);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.06, 6, 20), sMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, -0.14, 0);
    pivot.add(rim);
  } else if (def.style === 'delta' || def.style === 'dart' || def.style === 'bat') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.1, 1.55), pMat);
    wing.position.set(0, 0.1, -0.15);
    pivot.add(wing);
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.09, 1.15), sMat);
      tip.position.set(side * 1.9, 0.2, -0.45);
      tip.rotation.set(0, side * 0.45, side * 0.18);
      pivot.add(tip);
    }
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 1.25), aMat);
    fin.position.set(0, 0.35, -0.35);
    pivot.add(fin);
  } else if (def.style === 'butterfly') {
    for (const side of [-1, 1]) {
      const upper = new THREE.Mesh(new THREE.CircleGeometry(1.35, 12), pMat);
      upper.position.set(side * 1.45, 0.2, 0.15);
      upper.rotation.set(-Math.PI / 2, 0, 0);
      upper.rotation.y = side * -0.18;
      upper.scale.set(1.2, 0.85, 1);
      pivot.add(upper);

      const lower = new THREE.Mesh(new THREE.CircleGeometry(0.95, 10), sMat);
      lower.position.set(side * 1.1, 0.12, -0.82);
      lower.rotation.set(-Math.PI / 2, 0, 0);
      pivot.add(lower);
    }
  } else if (def.style === 'cloud') {
    for (let i = -2; i <= 2; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.75 + (i === 0 ? 0.25 : 0), 10, 8), i % 2 === 0 ? pMat : sMat);
      puff.position.set(i * 0.9, Math.abs(i) === 0 ? 0.25 : 0.12, -Math.abs(i) * 0.15);
      puff.scale.set(1.15, 0.42, 1.1);
      pivot.add(puff);
    }
  } else {
    // Wing / Canopy / Solar / Prism
    const center = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.5), pMat);
    center.position.set(0, 0.15, 0);
    pivot.add(center);
    for (const side of [-1, 1]) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 1.3), sMat);
      flap.position.set(side * 1.85, 0.02, -0.12);
      flap.rotation.z = side * -0.22;
      pivot.add(flap);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 1.52), aMat);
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
      new THREE.ConeGeometry(0.18, 0.9, 8),
      new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.9 })
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side, 0.92, -1.78);
    flame.visible = false;
    bodyPivot.add(flame);
    exhaustFlames.push(flame);
  }

  const sparkL = new THREE.Object3D();
  sparkL.position.set(-1.05, 0.2, -1.05);
  const sparkR = new THREE.Object3D();
  sparkR.position.set(1.05, 0.2, -1.05);
  bodyPivot.add(sparkL, sparkR);

  const trailItemAnchor = new THREE.Object3D();
  trailItemAnchor.position.set(0, 0.72, -2.05);
  bodyPivot.add(trailItemAnchor);

  // Soft contact shadow disc anchored beneath the kart (adds depth on ground & jumps)
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.55, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, 0.06, 0);
  root.add(shadowDisc);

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
        f.scale.set(0.8 + intensity * 0.45, intensity * 1.45 * flicker, 0.8 + intensity * 0.45);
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
    setStarEffect,
    setGliderOpen,
    setBoostFlame,
    setWheelAnim,
    setHeldTrailItem,
  };
}
