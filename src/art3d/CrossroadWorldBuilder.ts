import * as THREE from 'three';
import {
  ARM_ORIGIN_ANGLES,
  BOSS_ARENA_CENTER_X,
  BOSS_ARENA_CENTER_Z,
  BOSS_ARENA_RADIUS,
  BOSS_BRIDGE_MAX_R,
  BOSS_BRIDGE_MIN_R,
  HUB_CENTER_RADIUS,
  HUB_MARKET_RADIUS,
  HUB_OUTER_RADIUS,
  TRACK_END_FORWARD,
  TRACK_START_FORWARD,
  trackHalfWidth,
} from '../shared/ArmCoordinateUtil';
import { EASTER_EGG_CONFIGS } from '../config/easterEggs';
import { HOME_BASE_PLOTS, PLAZA_CONFIG, WORLDS_CONFIG } from '../config/worlds';
import type {
  ArmIndex,
  BossState,
  BouncePadConfig,
  EasterEggConfig,
  EasterEggId,
  FireworkLauncherConfig,
  FragileWallConfig,
  PlayableWorldId,
  PrestigeTier,
  ServerEventId,
  SpeedBoostZoneConfig,
  WorldId,
} from '../shared/types';
import { animateAvatar, createBlockyAvatar } from './AvatarFactory';
import { BaseBuilder, BasePlotHandle, type Top3PodiumEntry } from './BaseBuilder';
import type {
  FragileWallHandle,
  NorthWorldGateHandle,
  PlazaBossHandle,
  SkyColossusHandle,
  SkyIslandLodHandle,
  UnifiedWorldHandle,
  WorldUnlockGateHandle,
} from './WorldBuilder';

export interface CrossroadBuilderDeps {
  createFragileWall: (wall: FragileWallConfig) => FragileWallHandle;
  createBoss: (position: { x: number; y: number; z: number }, heightMeters: number) => PlazaBossHandle;
  createSkyColossus: () => SkyColossusHandle;
  createEasterEgg: (cfg: EasterEggConfig) => {
    id: EasterEggId;
    root: THREE.Group;
    triggerTimer: number;
    update: (dt: number, elapsed: number, tp: number) => void;
  };
  createBouncePad: (pad: BouncePadConfig) => THREE.Group;
  createFireworkLauncher: (launcher: FireworkLauncherConfig) => THREE.Group;
  createBoostZone: (zone: SpeedBoostZoneConfig) => {
    group: THREE.Group;
    spinningRing?: THREE.Mesh;
  };
  createWorldUnlockGate: (worldId: PlayableWorldId) => WorldUnlockGateHandle;
  getCandyTex: () => THREE.CanvasTexture;
  getW1SnowTex: () => THREE.CanvasTexture;
  getW2SandTex: () => THREE.CanvasTexture;
  getClockFaceTex: () => THREE.CanvasTexture;
}

// ============================================================================
// Bright Toy-Box Procedural Textures for V6.6 Hub & W3/W4
// ============================================================================

function createPastelCyberGridTex(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // V6.6 Bright Mint-White Pastel Cyber (#f0fdfa) — NO dark #24104f!
  ctx.fillStyle = '#f0fdfa';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#a5f3fc';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  ctx.strokeStyle = '#ddd6fe';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(96, 64);
  ctx.lineTo(128, 96);
  ctx.lineTo(256, 96);
  ctx.stroke();

  ctx.fillStyle = '#f472b6';
  for (const [nx, ny] of [
    [96, 64],
    [128, 96],
    [64, 192],
    [192, 192],
  ] as const) {
    ctx.beginPath();
    ctx.arc(nx, ny, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.06, 0.06);
  tex.userData.sharedResource = true;
  return tex;
}

function createCreamGoldFestiveTex(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // V6.6 Bright Cream-Gold Festive (#fffbeb) — NO dark #991b1b!
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 4;
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      ctx.fillStyle = (x + y) % 128 === 0 ? '#fef3c7' : '#fffdf7';
      ctx.fillRect(x + 3, y + 3, 58, 58);
      ctx.strokeRect(x + 2, y + 2, 60, 60);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.beginPath();
      ctx.arc(x + 32, y + 32, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.05, 0.05);
  tex.userData.sharedResource = true;
  return tex;
}

function createStripedCanopyTex(stripeA: string, stripeB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const stripeW = 16;
  for (let x = 0; x < 128; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? stripeA : stripeB;
    ctx.fillRect(x, 0, stripeW, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createToyBoxSignSprite(
  title: string,
  subtitle: string,
  accentColor: string,
  scaleX = 3.2,
  scaleY = 1.05
): {
  sprite: THREE.Sprite;
  update: (nextTitle: string, nextSub: string, nextAccent?: string) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 120;
  const draw = (t: string, s: string, col: string) => {
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 360, 120);
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.roundRect(8, 8, 344, 104, 22);
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = col;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!s) {
      ctx.font = '900 44px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(t, 180, 62, 316);
    } else {
      ctx.font = '900 32px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(t, 180, 44, 316);
      ctx.font = 'bold 22px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#0369a1';
      ctx.fillText(s, 180, 84, 316);
    }
  };
  draw(title, subtitle, accentColor);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleX, scaleY, 1);
  let lastKey = `${title}|${subtitle}|${accentColor}`;
  return {
    sprite,
    update(nextTitle: string, nextSub: string, nextAccent = accentColor) {
      const k = `${nextTitle}|${nextSub}|${nextAccent}`;
      if (k === lastKey) return;
      lastKey = k;
      draw(nextTitle, nextSub, nextAccent);
      tex.needsUpdate = true;
    },
  };
}

// ============================================================================
// Exact Racket Contour Geometry (fwd = 62..228m using trackHalfWidth)
// ============================================================================

let cachedRacketGeo: THREE.BufferGeometry | null = null;
function getRacketTrackGeometry(): THREE.BufferGeometry {
  if (cachedRacketGeo) return cachedRacketGeo;

  const shape = new THREE.Shape();
  const samples: number[] = [];
  for (let fwd = TRACK_START_FORWARD; fwd <= TRACK_END_FORWARD; fwd += 2) {
    samples.push(fwd);
  }
  if (samples[samples.length - 1] !== TRACK_END_FORWARD) {
    samples.push(TRACK_END_FORWARD);
  }

  // Right edge going forward (62 -> 228)
  shape.moveTo(trackHalfWidth(samples[0]!), samples[0]!);
  for (let i = 1; i < samples.length; i++) {
    const fwd = samples[i]!;
    shape.lineTo(trackHalfWidth(fwd), fwd);
  }
  // Left edge returning backward (228 -> 62)
  for (let i = samples.length - 1; i >= 0; i--) {
    const fwd = samples[i]!;
    shape.lineTo(-trackHalfWidth(fwd), fwd);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.6,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // Rotate -PI/2 around X: shape (x, y) -> world (x, z_extrude, -y)
  // After rotation, extrusion depth [0, 1.6] goes along +Y; shift down -1.6 so top deck is y = 0
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -1.6, 0);
  geo.computeVertexNormals();
  geo.userData.sharedResource = true;
  cachedRacketGeo = geo;
  return geo;
}

function buildRacketBorderCurb(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  const pts: Array<[number, number]> = [];
  for (let fwd = TRACK_START_FORWARD; fwd <= TRACK_END_FORWARD; fwd += 4) {
    pts.push([trackHalfWidth(fwd), fwd]);
  }
  const segGeo = new THREE.BoxGeometry(0.9, 0.75, 4.4);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, f1] = pts[i]!;
    const [x2, f2] = pts[i + 1]!;
    const mx = (x1 + x2) * 0.5;
    const mf = (f1 + f2) * 0.5;
    const dx = x2 - x1;
    const dz = -(f2 - f1);
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, -dz);

    for (const s of [-1, 1] as const) {
      const curb = new THREE.Mesh(segGeo, mat);
      curb.position.set(s * mx, 0.36, -mf);
      curb.rotation.y = s * yaw;
      curb.scale.z = Math.max(0.5, len / 4.4);
      g.add(curb);
    }
  }
  return g;
}

function buildUniversalStarStartArch(accentHex: string): {
  group: THREE.Group;
  stripMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  group.name = 'universal_start_arch_62m';
  group.position.set(0, 0, -TRACK_START_FORWARD);

  const creamMat = new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#f59e0b',
    emissiveIntensity: 0.65,
    metalness: 0.72,
    roughness: 0.22,
  });
  const stripMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.1,
  });

  // 22m wide inner opening (pillars at x = ±12m, height = 14.5m -> never blocks 10m+ balls!)
  for (const s of [-1, 1] as const) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 2.4), goldMat);
    plinth.position.set(s * 12.0, 0.6, 0);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 14.0, 10), creamMat);
    pillar.position.set(s * 12.0, 7.6, 0);
    const innerStrip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 13.0, 0.28), stripMat);
    innerStrip.position.set(s * 11.1, 7.2, 0);
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), goldMat);
    finial.position.set(s * 12.0, 15.6, 0);
    group.add(plinth, pillar, innerStrip, finial);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(26.0, 2.0, 2.0), creamMat);
  lintel.position.set(0, 14.8, 0);
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(25.0, 0.5, 2.2), goldMat);
  topTrim.position.set(0, 16.0, 0);
  const centerStar = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), goldMat);
  centerStar.position.set(0, 17.5, 0);
  const neonUnder = new THREE.Mesh(new THREE.BoxGeometry(22.0, 0.3, 0.4), stripMat);
  neonUnder.position.set(0, 13.7, 0);

  const startLine = new THREE.Mesh(
    new THREE.BoxGeometry(22.0, 0.08, 1.4),
    stripMat
  );
  startLine.position.set(0, 0.05, 0);

  const sign = createToyBoxSignSprite('ROLL!', '62m START', accentHex, 8.2, 2.4);
  sign.sprite.position.set(0, 19.6, 0);

  group.add(lintel, topTrim, centerStar, neonUnder, startLine, sign.sprite);

  // Non-colliding arch
  group.traverse((obj) => {
    obj.userData.canCollide = false;
  });

  return { group, stripMat };
}

function buildFlyHomeCatapultPad(x: number, z: number): {
  group: THREE.Group;
  ring: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = 'fly_home_catapult_pad';
  group.position.set(x, 0.15, z);

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.3, 0.35, 20),
    new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.3 })
  );
  const inner = new THREE.Mesh(
    new THREE.CylinderGeometry(3.1, 3.1, 0.4, 20),
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.9,
    })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(3.9, 0.2, 8, 28),
    new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 1.2,
    })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.25;

  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(1.3, 2.4, 4),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.1 })
  );
  arrow.rotation.x = Math.PI / 2;
  arrow.position.set(0, 0.85, 0.4);

  const sign = createToyBoxSignSprite('FLY HOME!', 'CATAPULT', '#38bdf8', 5.8, 1.8);
  sign.sprite.position.set(0, 3.6, 0);

  group.add(base, inner, ring, arrow, sign.sprite);
  group.traverse((obj) => {
    Object.assign(obj.userData, { interactiveKind: 'fly_home_catapult' });
  });
  return { group, ring };
}

// ============================================================================
// Main Crossroad Hub + 4-Arm Dynamic Racetrack Builder
// ============================================================================

interface TrackThemeBuilt {
  worldId: PlayableWorldId;
  group: THREE.Group;
  fragileWalls: FragileWallHandle[];
  bouncePads: Array<{ id: string; mesh: THREE.Group }>;
  fireworkLaunchers: Array<{ id: string; mesh: THREE.Group }>;
  boostZones: THREE.Group[];
  neonGateRings: THREE.Mesh[];
  easterEggs: Array<{ id: EasterEggId; runtime: ReturnType<CrossroadBuilderDeps['createEasterEgg']> }>;
  unlockGate: WorldUnlockGateHandle | null;
  animatedUpdate: (dt: number, elapsed: number) => void;
}

export function buildCrossroadUnifiedWorld(deps: CrossroadBuilderDeps): UnifiedWorldHandle {
  const root = new THREE.Group();
  root.name = 'v66_crossroad_world_root';

  const southAvenueGroup = new THREE.Group();
  southAvenueGroup.name = 'crossroad_arms_and_yards';
  const plazaGroup = new THREE.Group();
  plazaGroup.name = 'crossroad_central_hub_and_boss';

  const zoneGroups: Record<PlayableWorldId, THREE.Group> = {
    w1: new THREE.Group(),
    w2: new THREE.Group(),
    w3: new THREE.Group(),
    w4: new THREE.Group(),
  };
  zoneGroups.w1.name = 'arm0_theme_w1';
  zoneGroups.w2.name = 'arm0_theme_w2';
  zoneGroups.w3.name = 'arm0_theme_w3';
  zoneGroups.w4.name = 'arm0_theme_w4';

  root.add(plazaGroup, southAvenueGroup);

  // --------------------------------------------------------------------------
  // 1. Bright Cloud Sea (y = -3.5m sky-blue floor + ring of fluffy white clouds)
  // --------------------------------------------------------------------------
  const cloudSeaFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(760, 760),
    new THREE.MeshBasicMaterial({ color: '#bae6fd' })
  );
  cloudSeaFloor.rotation.x = -Math.PI / 2;
  cloudSeaFloor.position.y = -3.5;
  plazaGroup.add(cloudSeaFloor);

  const cloudRingGeo = new THREE.IcosahedronGeometry(7.2, 1);
  const cloudRingMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e0f2fe',
    emissiveIntensity: 0.25,
    roughness: 0.85,
  });
  const cloudCoords: Array<[number, number, number, number]> = [];
  for (let i = 0; i < 48; i++) {
    const ang = (i / 48) * Math.PI * 2;
    const deg = ((ang * 180) / Math.PI + 360) % 360;
    // Place clouds prominently in diagonal gaps between the 4 arms (45, 135, 225, 315 deg)
    const distFromDiag = Math.min(
      Math.abs(((deg - 45 + 540) % 360) - 180),
      Math.abs(((deg - 135 + 540) % 360) - 180),
      Math.abs(((deg - 225 + 540) % 360) - 180),
      Math.abs(((deg - 315 + 540) % 360) - 180)
    );
    if (distFromDiag < 34) {
      const r = 92 + (i % 4) * 32;
      cloudCoords.push([Math.cos(ang) * r, -2.6 + (i % 3) * 0.5, Math.sin(ang) * r, 1.0 + (i % 3) * 0.35]);
    }
  }
  const cloudInst = new THREE.InstancedMesh(cloudRingGeo, cloudRingMat, cloudCoords.length);
  const dummy = new THREE.Object3D();
  cloudCoords.forEach(([x, y, z, s], idx) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.scale.set(s * 1.4, s * 0.55, s * 1.2);
    dummy.updateMatrix();
    cloudInst.setMatrixAt(idx, dummy.matrix);
  });
  cloudInst.instanceMatrix.needsUpdate = true;
  plazaGroup.add(cloudInst);

  // --------------------------------------------------------------------------
  // 2. Central Hub (r = 0..26m): Marble Floor, 1.35x Boost Ring, 10m Clear Avenues, Fountain & 8 Stalls
  // --------------------------------------------------------------------------
  const hubDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(HUB_OUTER_RADIUS, HUB_OUTER_RADIUS + 0.6, 1.4, 48),
    new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.48 })
  );
  hubDisc.position.y = -0.7;
  hubDisc.receiveShadow = true;
  plazaGroup.add(hubDisc);

  // Inner market ring floor (r=7..16)
  const marketRing = new THREE.Mesh(
    new THREE.RingGeometry(HUB_CENTER_RADIUS, HUB_MARKET_RADIUS, 48),
    new THREE.MeshStandardMaterial({ color: '#fefce8', roughness: 0.55 })
  );
  marketRing.rotation.x = -Math.PI / 2;
  marketRing.position.y = 0.02;
  plazaGroup.add(marketRing);

  // Outer 1.35x Boost Ring (r = 16..26m) with twin cyan-green neon chevrons
  const boostRingFloor = new THREE.Mesh(
    new THREE.RingGeometry(HUB_MARKET_RADIUS, HUB_OUTER_RADIUS, 48),
    new THREE.MeshStandardMaterial({ color: '#f0fdf4', roughness: 0.45 })
  );
  boostRingFloor.rotation.x = -Math.PI / 2;
  boostRingFloor.position.y = 0.03;
  plazaGroup.add(boostRingFloor);

  const cyanChevronMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#06b6d4',
    emissiveIntensity: 1.05,
  });
  const greenChevronMat = new THREE.MeshStandardMaterial({
    color: '#34d399',
    emissive: '#10b981',
    emissiveIntensity: 1.05,
  });
  for (const [rad, mat] of [
    [18.8, cyanChevronMat],
    [23.2, greenChevronMat],
  ] as const) {
    const ringTrack = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.16, 6, 48), mat);
    ringTrack.rotation.x = Math.PI / 2;
    ringTrack.position.y = 0.06;
    plazaGroup.add(ringTrack);
  }
  const chevronGeo = new THREE.ConeGeometry(0.65, 1.3, 3);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const chev = new THREE.Mesh(chevronGeo, i % 2 === 0 ? cyanChevronMat : greenChevronMat);
    chev.position.set(Math.cos(ang) * 21.0, 0.1, Math.sin(ang) * 21.0);
    chev.rotation.x = Math.PI / 2;
    chev.rotation.z = ang;
    plazaGroup.add(chev);
  }

  // 10m N/E/S/W Clear Avenues (coral-red carpet strips connecting Hub to the 4 Yards)
  const avenueMat = new THREE.MeshStandardMaterial({
    color: '#fb7185',
    roughness: 0.58,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const aveNS = new THREE.Mesh(new THREE.BoxGeometry(10, 0.06, 52), avenueMat);
  aveNS.position.set(0, 0.04, 0);
  const aveEW = new THREE.Mesh(new THREE.BoxGeometry(52, 0.06, 10), avenueMat);
  aveEW.position.set(0, 0.04, 0);
  plazaGroup.add(aveNS, aveEW);

  // Center Low Candy Fountain (r <= 7m, height <= 3.1m)
  const fountainGroup = new THREE.Group();
  fountainGroup.name = 'hub_candy_fountain';
  const fMarble = new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.35 });
  const fWater = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.5,
    roughness: 0.15,
  });
  const fGold = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#f59e0b',
    emissiveIntensity: 0.65,
  });
  const fOuter = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 0.7, 24), fMarble);
  fOuter.position.y = 0.35;
  const fPool = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.3, 0.5, 24), fWater);
  fPool.position.y = 0.5;
  const fPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 1.8, 12), fMarble);
  fPillar.position.y = 1.3;
  const fBowl = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.2, 0.5, 16), fMarble);
  fBowl.position.y = 2.1;
  const fSpout = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), fGold);
  fSpout.position.y = 2.85;
  const fountainWaterRing = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.16, 8, 24), fWater);
  fountainWaterRing.rotation.x = Math.PI / 2;
  fountainWaterRing.position.y = 1.65;
  fountainGroup.add(fOuter, fPool, fPillar, fBowl, fSpout, fountainWaterRing);
  plazaGroup.add(fountainGroup);

  // --------------------------------------------------------------------------
  // 2B. 4-Quadrant 8 Open-Air Striped-Canopy Market Stalls (r = 7..16m, <= 3.2m)
  // --------------------------------------------------------------------------
  const hubNpcs: THREE.Group[] = [];
  const createOpenStripedStall = (
    name: string,
    x: number,
    z: number,
    stripeColor: string,
    signTitle: string,
    signSub: string,
    interactiveKind: string,
    stepX: number,
    stepZ: number,
    stepRadius = 1.3
  ): { group: THREE.Group; sign: ReturnType<typeof createToyBoxSignSprite> } => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, 0, z);

    const poleMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.6 });
    const canopyMat = new THREE.MeshStandardMaterial({
      map: createStripedCanopyTex('#fffdf7', stripeColor),
      roughness: 0.5,
      side: THREE.DoubleSide,
    });
    const tableMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.55 });

    // 4 slender posts + open striped canopy (height <= 3.0m, ZERO walls!)
    for (const px of [-1.45, 1.45]) {
      for (const pz of [-1.15, 1.15]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.5, 6), poleMat);
        post.position.set(px, 1.25, pz);
        g.add(post);
      }
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 2.8), canopyMat);
    canopy.position.y = 2.55;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 1.5), tableMat);
    counter.position.y = 0.42;

    const stepMat = new THREE.MeshStandardMaterial({
      color: stripeColor,
      emissive: stripeColor,
      emissiveIntensity: 1.1,
    });
    const stepRing = new THREE.Mesh(new THREE.TorusGeometry(stepRadius, 0.12, 8, 24), stepMat);
    stepRing.rotation.x = Math.PI / 2;
    stepRing.position.set(stepX - x, 0.1, stepZ - z);

    const sign = createToyBoxSignSprite(signTitle, signSub, stripeColor, 3.2, 1.0);
    sign.sprite.position.set(0, 3.3, 0);

    g.add(canopy, counter, stepRing, sign.sprite);
    g.traverse((obj) => {
      Object.assign(obj.userData, { interactiveKind });
    });
    plazaGroup.add(g);
    return { group: g, sign };
  };

  // NW-A: Purple-gold Limited Crate Stall
  const nwa = createOpenStripedStall(
    'market_nwa_limited',
    -10.5,
    -6.8,
    '#a855f7',
    'LIMITED',
    '2%',
    'plaza_shop_wheel',
    -11.9,
    -7.4,
    1.45
  );
  const vaultMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.0, 1.1),
    new THREE.MeshStandardMaterial({ color: '#9333ea', emissive: '#a855f7', emissiveIntensity: 0.45 })
  );
  vaultMesh.position.y = 1.35;
  nwa.group.add(vaultMesh);

  // NW-B: Lucky Wheel Stall
  const nwb = createOpenStripedStall(
    'market_nwb_wheel',
    -6.8,
    -10.5,
    '#f43f5e',
    'WHEEL',
    'SPIN',
    'plaza_shop_wheel',
    -7.4,
    -11.9,
    1.45
  );
  const wheelMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 0.24, 16),
    new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#fb7185', emissiveIntensity: 0.7 })
  );
  wheelMesh.rotation.x = Math.PI / 2;
  wheelMesh.position.y = 1.65;
  nwb.group.add(wheelMesh);

  const nwNpc = createBlockyAvatar({ shirtColor: '#22d3ee', pantsColor: '#1e293b', hasSantaHat: false });
  nwNpc.position.set(-8.5, 0, -8.5);
  nwNpc.rotation.y = Math.PI * 0.25;
  plazaGroup.add(nwNpc);
  hubNpcs.push(nwNpc);

  // NE-A: 5-Pass Open Rack (r=11.6m, 38..56 deg)
  const nea = createOpenStripedStall(
    'market_nea_passes',
    8.4,
    -7.8,
    '#38bdf8',
    'PASSES',
    '5 VIP',
    'plaza_pass_showcase',
    9.8,
    -9.2,
    1.2
  );
  const passColors = ['#ef4444', '#fb923c', '#22d3ee', '#a855f7', '#facc15'];
  for (let p = 0; p < 5; p++) {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({ color: passColors[p]!, emissive: passColors[p]!, emissiveIntensity: 0.9 })
    );
    gem.position.set((p - 2) * 0.48, 1.25, 0);
    nea.group.add(gem);
  }

  // NE-B: 49 R$ Starter Cart
  const neb = createOpenStripedStall(
    'market_neb_starter',
    6.5,
    -12.5,
    '#ef4444',
    '49 R$!',
    'PACK',
    'starter_cart',
    6.5,
    -14.1,
    1.2
  );
  const goldPack = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.9 })
  );
  goldPack.position.y = 1.4;
  neb.group.add(goldPack);

  const neNpc = createBlockyAvatar({ shirtColor: '#facc15', pantsColor: '#1e293b', hasSantaHat: false });
  neNpc.position.set(8.8, 0, -9.8);
  neNpc.rotation.y = -Math.PI * 0.25;
  plazaGroup.add(neNpc);
  hubNpcs.push(neNpc);

  // SE-A: Server Party Golden Cup Stall
  const sea = createOpenStripedStall(
    'market_sea_party',
    7.2,
    9.8,
    '#a855f7',
    'PARTY',
    'BOOST',
    'plaza_party_altar',
    7.2,
    11.6,
    1.35
  );
  const partyCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.25, 0.9, 10),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.8 })
  );
  partyCup.position.y = 1.35;
  sea.group.add(partyCup);

  // SE-B: 5-Minute Cozy Campfire
  const seb = new THREE.Group();
  seb.name = 'market_seb_campfire';
  seb.position.set(11.0, 0, 9.6);
  const campRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.2, 0.14, 6, 32),
    new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#f97316', emissiveIntensity: 0.9 })
  );
  campRing.rotation.x = Math.PI / 2;
  campRing.position.y = 0.08;
  const logMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.8 });
  for (let l = 0; l < 4; l++) {
    const ang = (l / 4) * Math.PI;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 2.2, 7), logMat);
    log.position.y = 0.22;
    log.rotation.z = Math.PI / 2;
    log.rotation.y = ang;
    seb.add(log);
  }
  const campfireFlames: THREE.Mesh[] = [];
  for (let f = 0; f < 3; f++) {
    const col = f === 0 ? '#ef4444' : f === 1 ? '#f97316' : '#facc15';
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.75 - f * 0.15, 1.8 - f * 0.25, 6),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.5 })
    );
    flame.position.set((f - 1) * 0.25, 0.95, 0);
    seb.add(flame);
    campfireFlames.push(flame);
  }
  const campSign = createToyBoxSignSprite('CAMPFIRE', 'AFK +50%', '#fb923c', 3.0, 0.95);
  campSign.sprite.position.set(0, 2.9, 0);
  seb.add(campRing, campSign.sprite);
  plazaGroup.add(seb);

  const seNpc = createBlockyAvatar({ shirtColor: '#fb923c', pantsColor: '#1e293b', hasSantaHat: false });
  seNpc.position.set(8.8, 0, 8.4);
  seNpc.rotation.y = -Math.PI * 0.75;
  plazaGroup.add(seNpc);
  hubNpcs.push(seNpc);

  // SW-A: Top-3 Podium Canopy
  const swaCanopy = createOpenStripedStall(
    'market_swa_top3_canopy',
    -7.6,
    10.2,
    '#38bdf8',
    'TOP 3',
    'PODIUM',
    'plaza_podium',
    -7.8,
    12.2,
    1.45
  );
  // Remove counter inside SW-A so Top3PodiumHandle sits cleanly under the canopy
  swaCanopy.group.children.forEach((c) => {
    if (c instanceof THREE.Mesh && c.geometry instanceof THREE.BoxGeometry && c.position.y < 1.0) {
      c.visible = false;
    }
  });
  const top3Podium = BaseBuilder.buildTop3Podium({ x: -7.6, y: 0, z: 10.2 });
  top3Podium.root.scale.setScalar(0.65);
  top3Podium.root.traverse((obj) => {
    Object.assign(obj.userData, { interactiveKind: 'plaza_podium' });
  });
  plazaGroup.add(top3Podium.root);

  // SW-B: Standalone 4.5m Gold Top Gifter Statue (NO canopy!)
  const topGifterStatue = BaseBuilder.buildTopGifterStatue({ x: -10.8, y: 0, z: 7.6 });
  topGifterStatue.root.traverse((obj) => {
    Object.assign(obj.userData, { interactiveKind: 'top_gifter_statue' });
  });
  plazaGroup.add(topGifterStatue.root);

  const swNpc = createBlockyAvatar({ shirtColor: '#4ade80', pantsColor: '#1e293b', hasSantaHat: false });
  swNpc.position.set(-9.0, 0, 8.6);
  swNpc.rotation.y = Math.PI * 0.75;
  plazaGroup.add(swNpc);
  hubNpcs.push(swNpc);

  // --------------------------------------------------------------------------
  // 3. 3 Outer Easter Egg Alcoves (NW, SE, SW)
  // --------------------------------------------------------------------------
  const alcoveMat = new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.45 });
  const alcoveRimMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.55,
  });
  for (const [ax, az] of [
    [-21.5, -21.5],
    [21.5, 21.5],
    [-21.5, 21.5],
  ] as const) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.6, 1.3, 20), alcoveMat);
    pad.position.set(ax, -0.65, az);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.18, 6, 24), alcoveRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(ax, 0.05, az);
    plazaGroup.add(pad, rim);
  }

  // --------------------------------------------------------------------------
  // 4. NE 45-deg Wooden Boss Bridge (r=25..50.5m, w=6m) & Boss Arena ((52,-52), r=24m)
  // --------------------------------------------------------------------------
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'ne_boss_wooden_bridge';
  const bridgeLen = BOSS_BRIDGE_MAX_R - BOSS_BRIDGE_MIN_R;
  const bridgeMidR = (BOSS_BRIDGE_MIN_R + BOSS_BRIDGE_MAX_R) * 0.5;
  const dirX = Math.SQRT1_2;
  const dirZ = -Math.SQRT1_2;
  bridgeGroup.position.set(dirX * bridgeMidR, 0, dirZ * bridgeMidR);
  bridgeGroup.rotation.y = -Math.PI / 4; // +Z/-Z rotated to NE 45 deg

  const woodDeckMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.72 });
  const woodPostMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.78 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.6, bridgeLen), woodDeckMat);
  deck.position.y = -0.25;
  bridgeGroup.add(deck);

  for (const s of [-1, 1] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, bridgeLen), woodPostMat);
    rail.position.set(s * 2.85, 0.9, 0);
    bridgeGroup.add(rail);
    for (let pz = -bridgeLen * 0.45; pz <= bridgeLen * 0.45; pz += 4.2) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.1, 0.32), woodPostMat);
      post.position.set(s * 2.85, 0.5, pz);
      bridgeGroup.add(post);
    }
  }
  const bossArchSign = createToyBoxSignSprite('BOSS ARENA', 'ICE DRAGON', '#38bdf8', 4.6, 1.3);
  bossArchSign.sprite.position.set(0, 3.8, bridgeLen * 0.42);
  bridgeGroup.add(bossArchSign.sprite);
  plazaGroup.add(bridgeGroup);

  // NE Boss Arena
  const bossArenaDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(BOSS_ARENA_RADIUS, BOSS_ARENA_RADIUS + 0.8, 1.5, 36),
    new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.42 })
  );
  bossArenaDisc.position.set(BOSS_ARENA_CENTER_X, -0.75, BOSS_ARENA_CENTER_Z);
  const bossArenaRim = new THREE.Mesh(
    new THREE.TorusGeometry(BOSS_ARENA_RADIUS - 0.3, 0.36, 8, 40),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#38bdf8', emissiveIntensity: 0.75 })
  );
  bossArenaRim.rotation.x = Math.PI / 2;
  bossArenaRim.position.set(BOSS_ARENA_CENTER_X, 0.08, BOSS_ARENA_CENTER_Z);
  plazaGroup.add(bossArenaDisc, bossArenaRim);

  const bossHandle = deps.createBoss(PLAZA_CONFIG.bossPosition, PLAZA_CONFIG.bossHeightMeters);
  bossHandle.root.traverse((obj) => {
    Object.assign(obj.userData, { interactiveKind: 'plaza_boss' });
  });
  plazaGroup.add(bossHandle.root);

  // --------------------------------------------------------------------------
  // 5. 4 Arms: BasePlots + Aprons (58..62m) + Universal Start Arches (62m) + TrackMount_i (62..228m)
  // --------------------------------------------------------------------------
  const basePlots = HOME_BASE_PLOTS.map((plot, idx) => {
    const defaultWorld: PlayableWorldId =
      idx === 0 ? 'w1' : idx === 1 ? 'w2' : idx === 2 ? 'w4' : 'w3';
    return new BasePlotHandle(defaultWorld, plot);
  });
  for (const plot of basePlots) {
    southAvenueGroup.add(plot.root);
  }

  // Runtime handle maps (dynamically reflect Arm 0's active world + static arms)
  const fragileWallHandles = new Map<string, FragileWallHandle>();
  const brokenFragileWalls = new Set<string>();
  const bouncePadMeshes = new Map<string, THREE.Group>();
  const fireworkLauncherMeshes = new Map<string, THREE.Group>();
  const boostZoneMeshes: THREE.Group[] = [];
  const worldUnlockGates = new Map<PlayableWorldId, WorldUnlockGateHandle>();
  const gateCachedStates = new Map<
    PlayableWorldId,
    { unlocked: boolean; canAfford: boolean; subtitle: string }
  >();
  const easterEggHandles = new Map<EasterEggId, THREE.Group>();
  const easterEggRuntimes = new Map<EasterEggId, ReturnType<CrossroadBuilderDeps['createEasterEgg']>>();
  const padAnimations = new Map<string, number>();
  const launcherAnimations = new Map<string, number>();

  // Hub Easter Eggs (NW, SE, SW alcoves)
  for (const eggCfg of EASTER_EGG_CONFIGS) {
    if (
      eggCfg.id === 'egg_do_not_press' ||
      eggCfg.id === 'egg_dj_yeti' ||
      eggCfg.id === 'egg_developer_bench'
    ) {
      const rt = deps.createEasterEgg(eggCfg);
      plazaGroup.add(rt.root);
      easterEggHandles.set(eggCfg.id, rt.root);
      easterEggRuntimes.set(eggCfg.id, rt);
    }
  }

  // Shared Track Textures (0-GC across swaps)
  const pastelCyberTex = createPastelCyberGridTex();
  const creamGoldFestiveTex = createCreamGoldFestiveTex();
  const racketGeo = getRacketTrackGeometry();

  // Helper: build a canonical North (-Z) TrackTheme for any PlayableWorldId
  const buildTrackTheme = (worldId: PlayableWorldId): TrackThemeBuilt => {
    const cfg = WORLDS_CONFIG[worldId];
    const g = new THREE.Group();
    g.name = `track_theme_${worldId}`;

    // 1. Exact Racket Contour Floor (62..228m)
    let floorMat: THREE.MeshStandardMaterial;
    let curbColor = cfg.themeAccentColor;
    if (worldId === 'w1') {
      const tex = deps.getW1SnowTex().clone();
      tex.needsUpdate = true;
      tex.repeat.set(0.05, 0.05);
      floorMat = new THREE.MeshStandardMaterial({ map: tex, color: '#f8fafc', roughness: 0.62 });
      curbColor = '#38bdf8';
    } else if (worldId === 'w2') {
      const tex = deps.getW2SandTex().clone();
      tex.needsUpdate = true;
      tex.repeat.set(0.05, 0.05);
      floorMat = new THREE.MeshStandardMaterial({ map: tex, color: '#fde68a', roughness: 0.78 });
      curbColor = '#2dd4bf';
    } else if (worldId === 'w3') {
      floorMat = new THREE.MeshStandardMaterial({
        map: pastelCyberTex,
        color: '#f0fdfa',
        roughness: 0.38,
      });
      curbColor = '#22d3ee';
    } else {
      floorMat = new THREE.MeshStandardMaterial({
        map: creamGoldFestiveTex,
        color: '#fffbeb',
        roughness: 0.45,
      });
      curbColor = '#facc15';
    }

    const deckMesh = new THREE.Mesh(racketGeo, floorMat);
    deckMesh.receiveShadow = true;
    g.add(deckMesh, buildRacketBorderCurb(curbColor));

    // 2. Fragile Walls (100% full width at 118m & 170m)
    const fwHandles: FragileWallHandle[] = [];
    for (const fw of cfg.fragileWalls ?? []) {
      const handle = deps.createFragileWall(fw);
      g.add(handle.root);
      fwHandles.push(handle);
    }

    // 3. Boost Zones (slopes / neon arches / dragon ramps)
    const themeBoosts: THREE.Group[] = [];
    const neonRings: THREE.Mesh[] = [];
    for (const bz of cfg.boostZones) {
      const built = deps.createBoostZone(bz);
      g.add(built.group);
      themeBoosts.push(built.group);
      if (built.spinningRing) neonRings.push(built.spinningRing);
    }

    // 4. Bounce Pads (W2) & Firework Launchers (W4)
    const themeBouncePads: Array<{ id: string; mesh: THREE.Group }> = [];
    for (const pad of cfg.bouncePads) {
      const mesh = deps.createBouncePad(pad);
      g.add(mesh);
      themeBouncePads.push({ id: pad.id, mesh });
    }
    const themeLaunchers: Array<{ id: string; mesh: THREE.Group }> = [];
    for (const ln of cfg.fireworkLaunchers) {
      const mesh = deps.createFireworkLauncher(ln);
      g.add(mesh);
      themeLaunchers.push({ id: ln.id, mesh });
    }

    // 5. FLY HOME! Return Catapult Pad at (42, 0, -192)
    const catapultR = buildFlyHomeCatapultPad(42, -192);
    g.add(catapultR.group);

    // 6. 204m Next World Portal (only on Arm 0 or visual portal)
    let unlockGate: WorldUnlockGateHandle | null = null;
    const nextWorldMap: Record<PlayableWorldId, PlayableWorldId | null> = {
      w1: 'w2',
      w2: 'w3',
      w3: 'w4',
      w4: null,
    };
    const nextTarget = nextWorldMap[worldId];
    if (nextTarget) {
      unlockGate = deps.createWorldUnlockGate(nextTarget);
      unlockGate.root.position.set(0, 0, -204);
      g.add(unlockGate.root);
    }

    // 7. Track Easter Eggs
    const themeEggs: Array<{ id: EasterEggId; runtime: ReturnType<CrossroadBuilderDeps['createEasterEgg']> }> = [];
    for (const eggCfg of EASTER_EGG_CONFIGS) {
      if (
        eggCfg.worldId === worldId &&
        eggCfg.id !== 'egg_do_not_press' &&
        eggCfg.id !== 'egg_dj_yeti' &&
        eggCfg.id !== 'egg_developer_bench'
      ) {
        const rt = deps.createEasterEgg(eggCfg);
        g.add(rt.root);
        themeEggs.push({ id: eggCfg.id, runtime: rt });
      }
    }

    // 8. Mid-Track Signature Arch (~148m) + Towering 45m Landmarks (214..228m)
    let animatedUpdate: (dt: number, elapsed: number) => void = () => {};

    if (worldId === 'w1') {
      // Mid-track Candy Cane Arch at z=-148
      const candyMat = new THREE.MeshStandardMaterial({ map: deps.getCandyTex(), roughness: 0.4 });
      const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.65 });
      for (const s of [-1, 1] as const) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 16, 10), candyMat);
        p.position.set(s * 24, 8, -148);
        g.add(p);
      }
      const beam = new THREE.Mesh(new THREE.TorusGeometry(24, 1.1, 8, 24, Math.PI), candyMat);
      beam.position.set(0, 16, -148);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(2.0, 0), goldMat);
      star.position.set(0, 40.5, -148);
      g.add(beam, star);

      // Towering 45m Landmarks: Left Candy Ferris Wheel + Right Gingerbread Clocktower
      const wheelPivot = new THREE.Group();
      wheelPivot.position.set(-34, 24, -214);
      const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });
      const whiteMat = new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: 0.45 });
      const rim = new THREE.Mesh(new THREE.TorusGeometry(16, 0.8, 8, 28), redMat);
      wheelPivot.add(rim);
      for (let c = 0; c < 8; c++) {
        const ang = (c / 8) * Math.PI * 2;
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.8, 2.8), c % 2 === 0 ? goldMat : whiteMat);
        cab.position.set(Math.cos(ang) * 16, Math.sin(ang) * 16, 0);
        wheelPivot.add(cab);
      }
      for (const s of [-1, 1] as const) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 26, 8), candyMat);
        leg.position.set(-34 + s * 6, 12, -214);
        leg.rotation.z = s * 0.22;
        g.add(leg);
      }
      g.add(wheelPivot);

      const tower = new THREE.Group();
      tower.position.set(34, 0, -214);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(10, 32, 10), new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.65 }));
      shaft.position.y = 16;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(8.5, 11, 4), whiteMat);
      roof.position.y = 37.5;
      roof.rotation.y = Math.PI / 4;
      const dial = new THREE.Mesh(new THREE.CircleGeometry(3.2, 18), new THREE.MeshBasicMaterial({ map: deps.getClockFaceTex() }));
      dial.position.set(0, 26, 5.1);
      tower.add(shaft, roof, dial);
      g.add(tower);

      animatedUpdate = (dt) => {
        wheelPivot.rotation.z += dt * 0.45;
        catapultR.ring.rotation.z += dt * 1.4;
      };
    } else if (worldId === 'w2') {
      // ZERO Christmas props! Wooden Hibiscus Totem Arch at z=-148
      const woodMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 });
      const coralMat = new THREE.MeshStandardMaterial({ color: '#fb7185', emissive: '#f43f5e', emissiveIntensity: 0.4 });
      const turqMat = new THREE.MeshStandardMaterial({ color: '#2dd4bf', emissive: '#14b8a6', emissiveIntensity: 0.45 });
      for (const s of [-1, 1] as const) {
        const totem = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 16, 8), woodMat);
        totem.position.set(s * 24, 8, -148);
        const mask = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.2, 2.8), turqMat);
        mask.position.set(s * 24, 11, -148);
        g.add(totem, mask);
      }
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(52, 2.2, 2.2), woodMat);
      crossBeam.position.set(0, 16.5, -148);
      const hibiscus = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), coralMat);
      hibiscus.position.set(0, 19.2, -148);
      g.add(crossBeam, hibiscus);

      // Palm trees along shoulder (NO snow, NO candy canes!)
      const palmLeafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.55 });
      for (let f = 80; f <= 180; f += 25) {
        const hw = trackHalfWidth(f) + 2.5;
        for (const s of [-1, 1] as const) {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 9, 7), woodMat);
          trunk.position.set(s * hw, 4.5, -f);
          const crown = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.6, 6), palmLeafMat);
          crown.position.set(s * hw, 9.5, -f);
          g.add(trunk, crown);
        }
      }

      // Towering 45m Landmarks: White-Red Lighthouse (left) + Smiling Tiki Volcano (right)
      const lh = new THREE.Group();
      lh.position.set(-34, 0, -214);
      const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
      const whiteMat = new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: 0.45 });
      for (let seg = 0; seg < 6; seg++) {
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(5.5 - seg * 0.45, 6.0 - seg * 0.45, 6, 12),
          seg % 2 === 0 ? redMat : whiteMat
        );
        band.position.y = 3 + seg * 6;
        lh.add(band);
      }
      const lantern = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.2, 4, 10),
        new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#facc15', emissiveIntensity: 1.4 })
      );
      lantern.position.y = 38;
      const beamPivot = new THREE.Group();
      beamPivot.position.y = 38;
      const beamMesh = new THREE.Mesh(
        new THREE.ConeGeometry(8, 34, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
      );
      beamMesh.rotation.z = Math.PI / 2;
      beamMesh.position.x = 17;
      beamPivot.add(beamMesh);
      lh.add(lantern, beamPivot);
      g.add(lh);

      const volcano = new THREE.Group();
      volcano.position.set(34, 0, -214);
      const vCone = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 20, 42, 10), woodMat);
      vCone.position.y = 21;
      const lava = new THREE.Mesh(
        new THREE.SphereGeometry(5.5, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#f97316', emissiveIntensity: 1.4 })
      );
      lava.position.y = 43;
      const smile = new THREE.Mesh(new THREE.BoxGeometry(8, 2, 1.5), whiteMat);
      smile.position.set(0, 14, 14);
      volcano.add(vCone, lava, smile);
      g.add(volcano);

      animatedUpdate = (dt) => {
        beamPivot.rotation.y += dt * 0.9;
        catapultR.ring.rotation.z += dt * 1.4;
      };
    } else if (worldId === 'w3') {
      // Bright Pastel Cyber Landmarks: 45m Smiling Mecha Colossus + Pastel Crystals
      const mecha = new THREE.Group();
      mecha.position.set(0, 22, -216);
      const armorMat = new THREE.MeshStandardMaterial({ color: '#a5f3fc', roughness: 0.28 });
      const lavenderMat = new THREE.MeshStandardMaterial({ color: '#ddd6fe', roughness: 0.3 });
      const visorMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#fde047', emissiveIntensity: 1.3 });
      const pinkMat = new THREE.MeshStandardMaterial({ color: '#f472b6', emissive: '#ec4899', emissiveIntensity: 0.9 });

      const torso = new THREE.Mesh(new THREE.BoxGeometry(16, 16, 12), lavenderMat);
      torso.position.y = -8;
      const head = new THREE.Mesh(new THREE.BoxGeometry(14, 12, 12), armorMat);
      head.position.y = 7;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(11, 3.2, 1.8), visorMat);
      visor.position.set(0, 8, 6.2);
      const crest = new THREE.Mesh(new THREE.ConeGeometry(3.2, 7, 4), pinkMat);
      crest.position.set(0, 16.5, 0);
      mecha.add(torso, head, visor, crest);

      const halo = new THREE.Mesh(new THREE.TorusGeometry(15, 0.7, 8, 32), pinkMat);
      halo.position.set(0, 7, -2);
      mecha.add(halo);
      g.add(mecha);

      animatedUpdate = (dt, elapsed) => {
        halo.rotation.z += dt * 1.1;
        mecha.position.y = 22 + Math.sin(elapsed * 1.6) * 1.2;
        catapultR.ring.rotation.z += dt * 1.4;
      };
    } else {
      // W4 Bright Cream-Gold Festive New Year: Mid-track Dragon Gong Arch (z=-155) + 45m Gold-Roof Pagoda (z=-216)
      const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 0.75,
        metalness: 0.75,
        roughness: 0.22,
      });

      for (const s of [-1, 1] as const) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 16, 10), redMat);
        col.position.set(s * 24, 8, -155);
        g.add(col);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(52, 2.0, 2.2), goldMat);
      beam.position.set(0, 16.5, -155);
      g.add(beam);

      const pagoda = new THREE.Group();
      pagoda.position.set(0, 0, -216);
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(16, 19, 4, 8), new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.4 }));
      plinth.position.y = 2;
      pagoda.add(plinth);
      for (let t = 0; t < 3; t++) {
        const w = 13 - t * 2.5;
        const yB = 4 + t * 11;
        const wall = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.75, w * 0.8, 8, 8), redMat);
        wall.position.y = yB + 4;
        const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 1.1, 4.2, 8), goldMat);
        eave.position.y = yB + 9.5;
        pagoda.add(wall, eave);
      }
      const pearl = new THREE.Mesh(
        new THREE.OctahedronGeometry(2.6, 0),
        new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#facc15', emissiveIntensity: 1.5 })
      );
      pearl.position.y = 43.5;
      pagoda.add(pearl);
      g.add(pagoda);

      animatedUpdate = (dt) => {
        pearl.rotation.y += dt * 1.3;
        catapultR.ring.rotation.z += dt * 1.4;
      };
    }

    return {
      worldId,
      group: g,
      fragileWalls: fwHandles,
      bouncePads: themeBouncePads,
      fireworkLaunchers: themeLaunchers,
      boostZones: themeBoosts,
      neonGateRings: neonRings,
      easterEggs: themeEggs,
      unlockGate,
      animatedUpdate,
    };
  };

  // Build 4 Arms (Arm 0 = dynamic w1..w4; Arm 1 = w2; Arm 2 = w4; Arm 3 = w3)
  const armContainers: THREE.Group[] = [];
  const armStartArchStrips: THREE.MeshStandardMaterial[] = [];
  const armTrackMounts: THREE.Group[] = [];
  const armThemes = new Map<ArmIndex, Map<PlayableWorldId, TrackThemeBuilt>>();
  const activeArmWorlds: [PlayableWorldId, PlayableWorldId, PlayableWorldId, PlayableWorldId] = [
    'w1',
    'w2',
    'w4',
    'w3',
  ];

  for (let i = 0; i < 4; i++) {
    const armIdx = i as ArmIndex;
    const armGroup = new THREE.Group();
    armGroup.name = `Arm_${armIdx}`;
    armGroup.rotation.y = ARM_ORIGIN_ANGLES[armIdx];

    // Apron (58..62m)
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(28, 0.3, 4.0),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.55 })
    );
    apron.position.set(0, 0.05, -60.0);
    apron.receiveShadow = true;
    armGroup.add(apron);

    // Universal Cream-Gold Star Start Arch (62m)
    const defaultW = activeArmWorlds[armIdx];
    const startArch = buildUniversalStarStartArch(WORLDS_CONFIG[defaultW].themeAccentColor);
    armGroup.add(startArch.group);
    armStartArchStrips.push(startArch.stripMat);

    const mount = new THREE.Group();
    mount.name = `TrackMount_${armIdx}`;
    armGroup.add(mount);
    armTrackMounts.push(mount);

    const themeMap = new Map<PlayableWorldId, TrackThemeBuilt>();
    if (armIdx === 0) {
      for (const wid of ['w1', 'w2', 'w3', 'w4'] as const) {
        const built = buildTrackTheme(wid);
        built.group.visible = wid === defaultW;
        mount.add(built.group);
        themeMap.set(wid, built);
      }
      // Also attach Arm 0 themes to zoneGroups for any legacy visibility checks
      zoneGroups.w1 = themeMap.get('w1')!.group;
      zoneGroups.w2 = themeMap.get('w2')!.group;
      zoneGroups.w3 = themeMap.get('w3')!.group;
      zoneGroups.w4 = themeMap.get('w4')!.group;
    } else {
      const built = buildTrackTheme(defaultW);
      mount.add(built.group);
      themeMap.set(defaultW, built);
    }

    armThemes.set(armIdx, themeMap);
    armContainers.push(armGroup);
    southAvenueGroup.add(armGroup);
  }

  // Sync active handle maps to Arm 0's active theme
  const syncActiveArm0Maps = () => {
    const wid = activeArmWorlds[0];
    const activeTheme = armThemes.get(0)?.get(wid);
    if (!activeTheme) return;

    fragileWallHandles.clear();
    for (const fw of activeTheme.fragileWalls) {
      fw.setBroken(brokenFragileWalls.has(fw.wall.id));
      fragileWallHandles.set(fw.wall.id, fw);
    }

    bouncePadMeshes.clear();
    for (const bp of activeTheme.bouncePads) {
      bouncePadMeshes.set(bp.id, bp.mesh);
    }

    fireworkLauncherMeshes.clear();
    for (const ln of activeTheme.fireworkLaunchers) {
      fireworkLauncherMeshes.set(ln.id, ln.mesh);
    }

    boostZoneMeshes.length = 0;
    boostZoneMeshes.push(...activeTheme.boostZones);

    for (const te of activeTheme.easterEggs) {
      easterEggHandles.set(te.id, te.runtime.root);
      easterEggRuntimes.set(te.id, te.runtime);
    }

    worldUnlockGates.clear();
    if (activeTheme.unlockGate) {
      worldUnlockGates.set(activeTheme.unlockGate.worldId, activeTheme.unlockGate);
      const cached = gateCachedStates.get(activeTheme.unlockGate.worldId);
      if (cached) {
        activeTheme.unlockGate.setState(cached.unlocked, cached.canAfford, cached.subtitle);
      }
    }
  };
  syncActiveArm0Maps();

  const setArmWorldTheme = (armIndex: ArmIndex, worldId: PlayableWorldId) => {
    const map = armThemes.get(armIndex);
    const mount = armTrackMounts[armIndex];
    if (!map || !mount) return;

    let target = map.get(worldId);
    if (!target) {
      target = buildTrackTheme(worldId);
      mount.add(target.group);
      map.set(worldId, target);
    }

    for (const [wid, built] of map.entries()) {
      built.group.visible = wid === worldId;
    }

    activeArmWorlds[armIndex] = worldId;
    const strip = armStartArchStrips[armIndex];
    if (strip) {
      strip.color.set(WORLDS_CONFIG[worldId].themeAccentColor);
      strip.emissive.set(WORLDS_CONFIG[worldId].themeAccentColor);
    }

    if (armIndex === 0) {
      syncActiveArm0Maps();
    }
  };

  const setFragileWallReady = (wallId: string, canBreak: boolean) => {
    const handle = fragileWallHandles.get(wallId);
    handle?.setReady?.(canBreak);
  };

  const setPolicyRestricted = (restricted: boolean) => {
    nwa.sign.update('LIMITED', restricted ? 'FREE TICKETS' : '2%', '#a855f7');
  };

  const northGates = new Map<NorthWorldGateHandle['config']['worldId'], NorthWorldGateHandle>();
  const skyIslands = new Map<PlayableWorldId, SkyIslandLodHandle>();
  const skyColossus = deps.createSkyColossus();
  plazaGroup.add(skyColossus.root);

  let elapsed = 0;

  return {
    root,
    southAvenueGroup,
    plazaGroup,
    zoneGroups,
    basePlots,
    worldUnlockGates,
    fragileWallHandles,
    bouncePadMeshes,
    fireworkLauncherMeshes,
    boostZoneMeshes,
    easterEggHandles,
    northGates,
    skyIslands,
    bossHandle,
    topGifterStatue,
    top3Podium,
    skyColossus,
    setArmWorldTheme,
    setFragileWallReady,
    setPolicyRestricted,
    triggerEasterEggVisual(id: EasterEggId) {
      const runtime = easterEggRuntimes.get(id);
      if (runtime) runtime.triggerTimer = 1.8;
    },
    setWorldGateState(worldId: PlayableWorldId, unlocked: boolean, canAfford: boolean, subtitle: string) {
      gateCachedStates.set(worldId, { unlocked, canAfford, subtitle });
      worldUnlockGates.get(worldId)?.setState(unlocked, canAfford, subtitle);
    },
    setFragileWallBroken(wallId: string, broken: boolean) {
      if (broken) brokenFragileWalls.add(wallId);
      else brokenFragileWalls.delete(wallId);
      fragileWallHandles.get(wallId)?.setBroken(broken);
    },
    ensureFloatingIsland(_worldId: PlayableWorldId) {
      // V6.6 uses Arm 0 dynamic Theme Swap instead of distant floating islands
    },
    unloadFloatingIslandsExcept(_keepWorldId: PlayableWorldId | null) {
      // No-op in V6.6 4-Arm Crossroad architecture
    },
    updateVisibilityForWorld(activeWorldId: WorldId) {
      if (activeWorldId !== 'plaza' && activeWorldId !== activeArmWorlds[0]) {
        setArmWorldTheme(0, activeWorldId);
      }
      root.visible = true;
      plazaGroup.visible = true;
      southAvenueGroup.visible = true;
    },
    updateSkyIslands(_dt: number) {},
    getSkyIslandWorldPosition(worldId: PlayableWorldId) {
      const plot = HOME_BASE_PLOTS[0]!;
      return new THREE.Vector3(plot.origin.x, 12, -160);
    },
    setSkyColossus(active, buyerName, prestigeTier, heightMeters, eventId, anchorZ) {
      skyColossus.setState(active, buyerName, prestigeTier, heightMeters, eventId, anchorZ ?? 0);
    },
    triggerBouncePad(padId: string) {
      padAnimations.set(padId, 0.55);
    },
    triggerFireworkLauncher(launcherId: string) {
      launcherAnimations.set(launcherId, 0.8);
    },
    updateVisibilityForZ(_playerZ: number) {
      // All 4 arms stay visible in unified Crossroad Hub view
    },
    update(dt: number, options) {
      elapsed += dt;

      // Hub fountain & campfire & NPCs
      fountainWaterRing.scale.setScalar(1 + Math.sin(elapsed * 3.5) * 0.08);
      for (let i = 0; i < campfireFlames.length; i++) {
        const fl = campfireFlames[i]!;
        fl.scale.y = 0.85 + Math.sin(elapsed * 9 + i * 1.4) * 0.25;
      }
      for (let i = 0; i < hubNpcs.length; i++) {
        animateAvatar(hubNpcs[i]!, dt, { isMoving: false, isPushingBall: false });
      }

      for (const plot of basePlots) {
        plot.update(dt);
      }
      bossHandle.update(dt, options?.bossState);
      topGifterStatue.update(dt);
      top3Podium.update(dt);
      skyColossus.update(dt);

      if (options?.topGifterName) {
        topGifterStatue.setTopGifterName(options.topGifterName);
      }
      if (options?.top3Entries && options.top3Entries.length > 0) {
        top3Podium.setTop3(options.top3Entries);
      }

      // Active arm track animations
      for (let i = 0; i < 4; i++) {
        const armIdx = i as ArmIndex;
        const wid = activeArmWorlds[armIdx];
        const built = armThemes.get(armIdx)?.get(wid);
        if (built) {
          built.animatedUpdate(dt, elapsed);
          for (const ring of built.neonGateRings) {
            ring.rotation.z += dt * 3.2;
          }
          built.unlockGate?.update(dt);
        }
      }

      // Easter eggs
      for (const rt of easterEggRuntimes.values()) {
        if (rt.triggerTimer > 0) rt.triggerTimer = Math.max(0, rt.triggerTimer - dt);
        rt.update(dt, elapsed, rt.triggerTimer / 1.8);
      }

      // Bounce pad & firework launcher animations
      for (const [id, timer] of padAnimations.entries()) {
        const next = Math.max(0, timer - dt);
        const mesh = bouncePadMeshes.get(id);
        if (mesh) mesh.scale.y = next > 0 ? 1 + Math.sin((next / 0.55) * Math.PI) * 0.65 : 1;
        if (next <= 0) padAnimations.delete(id);
        else padAnimations.set(id, next);
      }
      for (const [id, timer] of launcherAnimations.entries()) {
        const next = Math.max(0, timer - dt);
        const mesh = fireworkLauncherMeshes.get(id);
        if (mesh) mesh.scale.setScalar(next > 0 ? 1 + Math.sin((next / 0.8) * Math.PI) * 0.25 : 1);
        if (next <= 0) launcherAnimations.delete(id);
        else launcherAnimations.set(id, next);
      }
    },
  };
}
