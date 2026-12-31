import * as THREE from 'three';
import {
  getHexGlassTexture,
  getSoccarBallTextures,
  getStadiumTurfTextures,
} from './MaterialLibrary';

export const ARENA_HALF_W = 52;
export const ARENA_HALF_L = 76;
export const ARENA_HEIGHT = 42;
export const GOAL_HALF_W = 16;
export const GOAL_H = 12.5;
export const GOAL_DEPTH = 13;
export const CORNER_BEVEL = 16;
export const BALL_RADIUS = 4.4;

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
  ballMesh: THREE.Mesh;
  ballRing: THREE.Mesh;
  ballShadow: THREE.Mesh;
  boostPads: BoostPad[];
  update: (time: number, dt: number) => void;
  setBallTeamColor: (colorHex: number) => void;
  dispose: () => void;
}

export function buildArenaScene(): BuiltArena {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Night stadium sky dome
  const skyC = document.createElement('canvas');
  skyC.width = 32;
  skyC.height = 256;
  const sctx = skyC.getContext('2d')!;
  const sg = sctx.createLinearGradient(0, 0, 0, 256);
  sg.addColorStop(0, '#020617');
  sg.addColorStop(0.45, '#0f172a');
  sg.addColorStop(0.75, '#1e3a8a');
  sg.addColorStop(1, '#020617');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 32, 256);
  const skyTex = new THREE.CanvasTexture(skyC);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(520, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  group.add(sky);
  disposables.push(skyTex);

  // Outer dark apron floor
  const outer = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 600),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 })
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.25;
  group.add(outer);

  // Mowed striped turf pitch
  const turf = getStadiumTurfTextures();
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_HALF_W * 2, ARENA_HALF_L * 2),
    new THREE.MeshStandardMaterial({
      map: turf.map,
      bumpMap: turf.bumpMap,
      bumpScale: 0.08,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  group.add(pitch);

  // Team glow goal lines
  const blueLineMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const orangeLineMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
  const blueLine = new THREE.Mesh(new THREE.BoxGeometry(GOAL_HALF_W * 2, 0.14, 0.7), blueLineMat);
  blueLine.position.set(0, 0.05, -ARENA_HALF_L);
  const orangeLine = new THREE.Mesh(new THREE.BoxGeometry(GOAL_HALF_W * 2, 0.14, 0.7), orangeLineMat);
  orangeLine.position.set(0, 0.05, ARENA_HALF_L);
  group.add(blueLine, orangeLine);

  // Hex-glass dome walls + bright perimeter rails
  const hexTex = getHexGlassTexture();
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    map: hexTex,
    transparent: true,
    opacity: 0.24,
    roughness: 0.15,
    metalness: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const solidTrimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.7 });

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
      new THREE.BoxGeometry(w, 0.45, 1.15),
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
  addWall(sideLen, ARENA_HEIGHT, -ARENA_HALF_W, ARENA_HEIGHT * 0.5, 0, Math.PI / 2, 0x38bdf8);
  addWall(sideLen, ARENA_HEIGHT, ARENA_HALF_W, ARENA_HEIGHT * 0.5, 0, -Math.PI / 2, 0xfb923c);

  // Back walls split around each goal opening!
  const segW = ARENA_HALF_W - GOAL_HALF_W - CORNER_BEVEL;
  const segOffsetX = GOAL_HALF_W + segW * 0.5;
  // South (-Z Blue end)
  addWall(segW, ARENA_HEIGHT, -segOffsetX, ARENA_HEIGHT * 0.5, -ARENA_HALF_L, 0, 0x38bdf8);
  addWall(segW, ARENA_HEIGHT, segOffsetX, ARENA_HEIGHT * 0.5, -ARENA_HALF_L, 0, 0x38bdf8);
  addWall(GOAL_HALF_W * 2, ARENA_HEIGHT - GOAL_H, 0, GOAL_H + (ARENA_HEIGHT - GOAL_H) * 0.5, -ARENA_HALF_L, 0, 0x38bdf8);
  // North (+Z Orange end)
  addWall(segW, ARENA_HEIGHT, -segOffsetX, ARENA_HEIGHT * 0.5, ARENA_HALF_L, Math.PI, 0xfb923c);
  addWall(segW, ARENA_HEIGHT, segOffsetX, ARENA_HEIGHT * 0.5, ARENA_HALF_L, Math.PI, 0xfb923c);
  addWall(GOAL_HALF_W * 2, ARENA_HEIGHT - GOAL_H, 0, GOAL_H + (ARENA_HEIGHT - GOAL_H) * 0.5, ARENA_HALF_L, Math.PI, 0xfb923c);

  // 45° beveled corner walls (smooth ball returns!)
  const diagLen = Math.hypot(CORNER_BEVEL, CORNER_BEVEL);
  const corners: Array<[number, number, number, number]> = [
    [-ARENA_HALF_W + CORNER_BEVEL * 0.5, -ARENA_HALF_L + CORNER_BEVEL * 0.5, Math.PI / 4, 0x38bdf8],
    [ARENA_HALF_W - CORNER_BEVEL * 0.5, -ARENA_HALF_L + CORNER_BEVEL * 0.5, -Math.PI / 4, 0x38bdf8],
    [-ARENA_HALF_W + CORNER_BEVEL * 0.5, ARENA_HALF_L - CORNER_BEVEL * 0.5, (3 * Math.PI) / 4, 0xfb923c],
    [ARENA_HALF_W - CORNER_BEVEL * 0.5, ARENA_HALF_L - CORNER_BEVEL * 0.5, -(3 * Math.PI) / 4, 0xfb923c],
  ];
  for (const [cx, cz, ry, col] of corners) {
    addWall(diagLen + 0.6, ARENA_HEIGHT, cx, ARENA_HEIGHT * 0.5, cz, ry, col);
  }

  // Translucent ceiling hex-glass roof
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_HALF_W * 2, ARENA_HALF_L * 2),
    glassMat
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ARENA_HEIGHT;
  group.add(ceiling);

  // Recessed Team Goals (Blue = -Z, Orange = +Z)
  const buildGoal = (isOrange: boolean) => {
    const zSign = isOrange ? 1 : -1;
    const col = isOrange ? 0xfb923c : 0x38bdf8;
    const gg = new THREE.Group();
    const backZ = zSign * (ARENA_HALF_L + GOAL_DEPTH);
    const frameMat = new THREE.MeshBasicMaterial({ color: col });
    const netMat = new THREE.MeshBasicMaterial({
      color: col,
      wireframe: true,
      transparent: true,
      opacity: 0.48,
    });

    // Posts + crossbar
    const postGeo = new THREE.BoxGeometry(1.1, GOAL_H + 0.6, 1.1);
    const pL = new THREE.Mesh(postGeo, frameMat);
    pL.position.set(-GOAL_HALF_W, GOAL_H * 0.5, zSign * ARENA_HALF_L);
    const pR = pL.clone();
    pR.position.x = GOAL_HALF_W;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(GOAL_HALF_W * 2 + 1.1, 1.1, 1.1), frameMat);
    bar.position.set(0, GOAL_H, zSign * ARENA_HALF_L);
    gg.add(pL, pR, bar);

    // Goal turf extension
    const gFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_DEPTH),
      new THREE.MeshStandardMaterial({ color: isOrange ? '#431407' : '#082f49', roughness: 0.6 })
    );
    gFloor.rotation.x = -Math.PI / 2;
    gFloor.position.set(0, 0.02, zSign * (ARENA_HALF_L + GOAL_DEPTH * 0.5));
    gg.add(gFloor);

    // Interior net box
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
    boostPads.push({
      id: padId++,
      pos: new THREE.Vector3(bx, 1.5, bz),
      isFull: true,
      active: true,
      respawnTimer: 0,
      mesh: g,
    });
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
    boostPads.push({
      id: padId++,
      pos: new THREE.Vector3(sx, 0.8, sz),
      isFull: false,
      active: true,
      respawnTimer: 0,
      mesh: g,
    });
  }

  // Giant Metallic Soccar Ball
  const ballPbr = getSoccarBallTextures();
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 28, 22),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: ballPbr.map,
      bumpMap: ballPbr.bumpMap,
      bumpScale: 0.12,
      roughness: 0.28,
      metalness: 0.65,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
    })
  );
  ballMesh.position.set(0, BALL_RADIUS, 0);
  ballMesh.castShadow = true;
  group.add(ballMesh);

  // Ground drop-indicator ring directly underneath the ball for crisp aerial reads!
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
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })
  );
  ballShadow.rotation.x = -Math.PI / 2;
  ballShadow.position.set(0, 0.06, 0);
  group.add(ballShadow);

  const setBallTeamColor = (colorHex: number) => {
    ballRingMat.color.setHex(colorHex);
  };

  const update = (time: number, dt: number) => {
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

  return { group, ballMesh, ballRing, ballShadow, boostPads, update, setBallTeamColor, dispose };
}
