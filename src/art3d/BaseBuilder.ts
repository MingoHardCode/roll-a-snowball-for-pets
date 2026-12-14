import * as THREE from 'three';
import { getPetSpecies } from '../config/pets';
import { PRESTIGE_TIERS_CONFIG } from '../config/shop';
import { getTreeHeightMeters } from '../config/upgrades';
import type {
  BasePlotLayout,
  MutationType,
  NeighborShowcasePet,
  OwnedPet,
  PlayableWorldId,
  PrestigeTier,
  RarityTier,
  SizeTier,
  WorldId,
} from '../shared/types';
import { animateAvatar, createBlockyAvatar } from './AvatarFactory';
import { animatePet, createPetMeshById } from './PetFactory';

const UP_AXIS = new THREE.Vector3(0, 1, 0);

const SHARED_CONTACT_SHADOW_GEO = new THREE.CircleGeometry(1, 18);
SHARED_CONTACT_SHADOW_GEO.userData.sharedResource = true;
const SHARED_CONTACT_SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: '#0f172a',
  transparent: true,
  opacity: 0.2,
  depthWrite: false,
});
SHARED_CONTACT_SHADOW_MAT.userData.sharedResource = true;

function createContactShadow(radius: number, y: number): THREE.Mesh {
  const shadow = new THREE.Mesh(SHARED_CONTACT_SHADOW_GEO, SHARED_CONTACT_SHADOW_MAT);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = y;
  shadow.scale.setScalar(radius);
  shadow.castShadow = false;
  shadow.receiveShadow = false;
  shadow.userData.sharedResource = true;
  return shadow;
}

function tagObjectInteractive(root: THREE.Object3D, data: Record<string, unknown>): void {
  root.traverse((obj) => {
    Object.assign(obj.userData, data);
  });
}

function applyRarityBeamVisual(
  beam: THREE.Mesh,
  rarity: RarityTier,
  mutation: MutationType,
  sizeTier?: SizeTier
): boolean {
  const mat = beam.material as THREE.MeshBasicMaterial;
  const isTitanOrMega = sizeTier === 'Mega' || sizeTier === 'Titan';
  if (mutation === 'mega_rgb' || rarity === 'mythic') {
    beam.visible = true;
    mat.color.set('#f43f5e');
    mat.opacity = 0.28;
    return true;
  }
  if (isTitanOrMega) {
    beam.visible = true;
    mat.color.set(mutation === 'aurora' ? '#22d3ee' : '#facc15');
    mat.opacity = 0.24;
    return sizeTier === 'Titan';
  }
  beam.visible = false;
  return false;
}

// ============================================================================
// Modern Toy-Box 0/0/0 看板纹理与简明标牌工具
// ============================================================================

function getDarkReadableAccent(hex: string): string {
  const lower = hex.toLowerCase();
  if (lower === '#4ade80' || lower === '#22c55e' || lower === '#10b981') return '#15803d';
  if (lower === '#facc15' || lower === '#fde047' || lower === '#f59e0b' || lower === '#fb923c') {
    return '#b45309';
  }
  if (lower === '#f43f5e' || lower === '#fb7185' || lower === '#ef4444') return '#be123c';
  if (lower === '#a855f7' || lower === '#c084fc' || lower === '#e879f9') return '#7e22ce';
  return '#0369a1';
}

function drawSignTexture(
  canvas: HTMLCanvasElement,
  title: string,
  subtitle: string,
  accentColor: string,
  isHolo: boolean
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = isHolo ? '#f0f9ff' : '#fffdf7';
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 26);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 26);
  ctx.clip();
  ctx.fillStyle = accentColor;
  ctx.fillRect(10, 10, w - 20, 14);
  ctx.restore();

  ctx.lineWidth = 8;
  ctx.strokeStyle = accentColor;
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 26);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (subtitle.trim().length === 0) {
    ctx.font = '900 54px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(title, w / 2, h * 0.54, w - 44);
  } else {
    ctx.font = 'bold 34px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(title, w / 2, h * 0.43, w - 44);

    ctx.font = 'bold 24px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = getDarkReadableAccent(accentColor);
    ctx.fillText(subtitle, w / 2, h * 0.74, w - 44);
  }
}

function createTextBoard(
  width = 512,
  height = 160,
  scaleX = 4.2,
  scaleY = 1.32
): {
  sprite: THREE.Sprite;
  updateText: (title: string, subtitle: string, accentColor: string, isHolo: boolean) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  drawSignTexture(canvas, 'YARD', '', '#38bdf8', false);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleX, scaleY, 1);

  let lastKey = '';
  return {
    sprite,
    updateText(title: string, subtitle: string, accentColor: string, isHolo: boolean) {
      const key = `${title}|${subtitle}|${accentColor}|${isHolo}`;
      if (key === lastKey) return;
      lastKey = key;
      drawSignTexture(canvas, title, subtitle, accentColor, isHolo);
      tex.needsUpdate = true;
    },
  };
}

let cachedSandstoneTex: THREE.CanvasTexture | null = null;
function getZoneBSandstoneTexture(): THREE.CanvasTexture {
  if (cachedSandstoneTex) return cachedSandstoneTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#fde68a';
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      if (((x + y) / 64) % 2 === 0) {
        ctx.fillRect(x + 2, y + 2, 60, 60);
      }
    }
  }
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.18)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.userData.sharedResource = true;
  cachedSandstoneTex = tex;
  return tex;
}

let cachedGrassStudTex: THREE.CanvasTexture | null = null;
function getZoneAGrassTexture(): THREE.CanvasTexture {
  if (cachedGrassStudTex) return cachedGrassStudTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7ed957';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  for (let y = 16; y < 256; y += 32) {
    for (let x = 16; x < 256; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 4);
  tex.userData.sharedResource = true;
  cachedGrassStudTex = tex;
  return tex;
}

// ============================================================================
// 公共类型定义
// ============================================================================

export interface BaseSignboardOptions {
  ownerName: string;
  isLocalPlayer: boolean;
  currentWorld: WorldId;
  treeLevel: number;
  isTopGifter?: boolean;
  highestUnlockedWorld?: PlayableWorldId;
}

export interface BaseInteractiveStationPositions {
  // 7 Zone B Stalls
  l1Size: THREE.Vector3;
  l2Starter: THREE.Vector3;
  l3Crates: THREE.Vector3;
  l4Worlds: THREE.Vector3;
  r1Sell: THREE.Vector3;
  r2Speed: THREE.Vector3;
  r3Vip: THREE.Vector3;
  // Core & Backward-compatible fields
  snowballStation: THREE.Vector3;
  staminaStation: THREE.Vector3;
  staminaStationWorldPos: THREE.Vector3;
  treeStation: THREE.Vector3;
  tree: THREE.Vector3;
  championPedestal: THREE.Vector3;
  pinataPad: THREE.Vector3;
  targetPad: THREE.Vector3;
  portalCannon: THREE.Vector3;
  sleighBell: THREE.Vector3;
  offlineBall: THREE.Vector3;
}

export type BaseStationWorldPositions = BaseInteractiveStationPositions;

export interface BaseVisualUpdateInput {
  treeLevel: number;
  ownerName: string;
  currentWorld: WorldId;
  isLocalPlayer?: boolean;
  highestUnlockedWorld?: PlayableWorldId;
  prestigeTier?: PrestigeTier;
  isTopGifter?: boolean;
  sleighProgress?: number;
  showcasePets?: NeighborShowcasePet[];
}

// ============================================================================
// V6.6 Open-Sky Universal Toy-Box Yard (fwd 26..58m, width 32m, origin fwd=42m)
// ============================================================================

export class BasePlotHandle {
  public readonly root = new THREE.Group();
  public readonly plot: BasePlotLayout;
  public readonly worldId: PlayableWorldId;

  // Target Pad (fwd=59m center -> local z = -17)
  private readonly targetPadGroup = new THREE.Group();
  private readonly padRing: THREE.Mesh;
  private readonly padInner: THREE.Mesh;
  private readonly trophyHead: THREE.Mesh;

  // Zone A: Universal Wish Tree (41.5m right) + Titan Altar (41.5m left) + 3-Tier Open Terraces + Cloud Islands
  private readonly treeGroup = new THREE.Group();
  private readonly treeBodyGroup = new THREE.Group();
  private readonly treeStarMesh: THREE.Mesh;

  private readonly terraceTier2Group = new THREE.Group();
  private readonly terraceTier3Group = new THREE.Group();
  private readonly islandPair1Group = new THREE.Group();
  private readonly islandPair2Group = new THREE.Group();

  // R-1 Gold Coin Dispatch Cart (no sleigh / no reindeer)
  private readonly sellCartGroup = new THREE.Group();
  private readonly sellGiftGroup = new THREE.Group();
  private readonly sellCartGoldTrim = new THREE.Group();

  private readonly offlineBallGroup = new THREE.Group();
  private readonly offlineBallMesh: THREE.Mesh;
  private readonly offlineSign: ReturnType<typeof createTextBoard>;

  private readonly pedestals: THREE.Group[] = [];
  private readonly pedestalAnchors: THREE.Group[] = [];
  private readonly pedestalBeams: THREE.Mesh[] = [];
  private readonly pedestalBeamAnimated: boolean[] = [];
  private readonly activePetMeshes: THREE.Object3D[] = [];
  private petSignature = '';
  private neighborShowcaseSignature = '';

  // Interactive Zone B Carts & Station Visuals
  private readonly snowballStationGroup = new THREE.Group();
  private readonly snowballStationIcon = new THREE.Group();
  private readonly snowballStationRing: THREE.Mesh;
  private readonly snowballReadyArrow: THREE.Mesh;

  private readonly starterCartGroup = new THREE.Group();
  private readonly starterCartIcon = new THREE.Group();

  private readonly crateStationGroup = new THREE.Group();
  private readonly crateStationIcon = new THREE.Group();

  private readonly worldSignGroup = new THREE.Group();
  private readonly worldSignIcon = new THREE.Group();

  private readonly staminaStationOffset: { x: number; y: number; z: number };
  private readonly staminaStationGroup = new THREE.Group();
  private readonly staminaStationIcon = new THREE.Group();
  private readonly staminaStationRing: THREE.Mesh;
  private readonly staminaReadyArrow: THREE.Mesh;

  private readonly vipEaselGroup = new THREE.Group();
  private readonly vipEaselIcon = new THREE.Group();

  private readonly treeStationGroup = new THREE.Group();
  private readonly treeStationIcon = new THREE.Group();
  private readonly treeStationRing: THREE.Mesh;
  private readonly treeReadyArrow: THREE.Mesh;

  private readonly championGroup = new THREE.Group();
  private readonly championAnchor = new THREE.Group();
  private readonly championRing: THREE.Mesh;
  private readonly championBeam: THREE.Mesh;
  private championPetMesh: THREE.Object3D | null = null;
  private championPetData: OwnedPet | null = null;
  private championBeamAnimated = false;
  private championSignature = '';
  private neighborChampionSignature = '';

  private readonly vendorNpcs: THREE.Group[] = [];

  private readonly signboard: ReturnType<typeof createTextBoard>;
  private readonly holoFrameMesh: THREE.Mesh;

  private readonly skyArrivalGroup = new THREE.Group();
  private readonly skyArrivalOuterMat: THREE.MeshBasicMaterial;
  private readonly skyArrivalCoreMat: THREE.MeshBasicMaterial;
  private readonly skyArrivalPulseRing: THREE.Mesh;
  private readonly skyArrivalPulseMat: THREE.MeshBasicMaterial;
  private skyArrivalTimer = 0;

  private elapsed = 0;
  private padHighlighted = false;
  private snowballReady = false;
  private staminaReady = false;
  private treeReady = false;
  private sellAnimTimer = 0;
  private sellDispatching = false;
  private currentTreeLevel = 1;
  private currentRebirth = 0;
  private currentPrestigeTier: PrestigeTier = 0;
  private hasStarterStar = false;
  private signboardBaseY = 6.8;

  private readonly targetPadLocalOffset = { x: 0, y: 0.15, z: -17 };
  private readonly starterCartLocalOffset: { x: number; y: number; z: number };
  private readonly crateStationLocalOffset: { x: number; y: number; z: number };
  private readonly worldSignLocalOffset: { x: number; y: number; z: number };
  private readonly sellCartLocalOffset: { x: number; y: number; z: number };
  private readonly vipEaselLocalOffset: { x: number; y: number; z: number };

  constructor(worldId: PlayableWorldId, plot: BasePlotLayout) {
    this.worldId = worldId;
    this.plot = plot;
    this.root.name = `base_plot_arm_${plot.armIndex ?? plot.slotIndex}`;
    this.root.position.set(plot.origin.x, plot.origin.y, plot.origin.z);
    this.root.rotation.y = plot.facingAngleY;

    this.starterCartLocalOffset = plot.starterCartOffset ?? { x: -11.6, y: 0.2, z: -8.8 };
    this.crateStationLocalOffset = plot.crateStationOffset ?? { x: -9.8, y: 0.2, z: -11.8 };
    this.worldSignLocalOffset = plot.worldSignOffset ?? { x: -11.2, y: 0.2, z: -14.6 };
    this.sellCartLocalOffset = plot.sleighOffset ?? { x: 10.2, y: 0.2, z: -6.2 };
    this.staminaStationOffset = plot.staminaStationOffset ?? { x: 10.4, y: 0.2, z: -9.6 };
    this.vipEaselLocalOffset = plot.vipEaselOffset ?? { x: 10.8, y: 0.2, z: -13.0 };

    const marbleMat = new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.42 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
      metalness: 0.68,
      roughness: 0.24,
    });
    const carpetMat = new THREE.MeshStandardMaterial({
      color: '#fb7185',
      roughness: 0.62,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    // ------------------------------------------------------------------------
    // 1. Zone A (fwd 26..44m -> local z +16..-2, width 32m) - 100% Open Sky
    // ------------------------------------------------------------------------
    const zoneAFloor = new THREE.Mesh(
      new THREE.BoxGeometry(32, 0.24, 18),
      new THREE.MeshStandardMaterial({
        map: getZoneAGrassTexture(),
        color: '#ffffff',
        roughness: 0.72,
      })
    );
    zoneAFloor.position.set(0, 0.12, 7);
    zoneAFloor.receiveShadow = true;
    this.root.add(zoneAFloor);

    // Cream marble outer trim along Zone A
    for (const s of [-1, 1] as const) {
      const sideCurb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.34, 18.2), marbleMat);
      sideCurb.position.set(s * 15.8, 0.17, 7);
      this.root.add(sideCurb);
    }
    const backCurb = new THREE.Mesh(new THREE.BoxGeometry(32.2, 0.34, 0.65), marbleMat);
    backCurb.position.set(0, 0.17, 15.8);
    this.root.add(backCurb);

    // ------------------------------------------------------------------------
    // 2. Divider Band (fwd 44..46m -> local z -2..-4, ZERO overhead beam)
    // ------------------------------------------------------------------------
    const dividerGround = new THREE.Mesh(new THREE.BoxGeometry(32.2, 0.26, 2.0), marbleMat);
    dividerGround.position.set(0, 0.13, -3.0);
    dividerGround.receiveShadow = true;
    this.root.add(dividerGround);

    const lampGlowMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 1.3,
    });
    for (const s of [-1, 1] as const) {
      const lowCurb = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.32, 0.45), goldMat);
      lowCurb.position.set(s * 10.8, 0.22, -3.0);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.5, 8), marbleMat);
      post.position.set(s * 5.6, 0.85, -3.0);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), lampGlowMat);
      cap.position.set(s * 5.6, 1.72, -3.0);
      this.root.add(lowCurb, post, cap);
    }

    // ------------------------------------------------------------------------
    // 3. Zone B (fwd 46..58m -> local z -4..-16, width 32m, warm sandstone)
    // ------------------------------------------------------------------------
    const zoneBFloor = new THREE.Mesh(
      new THREE.BoxGeometry(32, 0.24, 12),
      new THREE.MeshStandardMaterial({
        map: getZoneBSandstoneTexture(),
        color: '#ffffff',
        roughness: 0.66,
      })
    );
    zoneBFloor.position.set(0, 0.12, -10);
    zoneBFloor.receiveShadow = true;
    this.root.add(zoneBFloor);

    // 10m Central Coral-Red Carpet (#FB7185) through Zone A + Divider + Zone B
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.06, 32.0), carpetMat);
    carpet.position.set(0, 0.25, 0);
    carpet.receiveShadow = true;
    this.root.add(carpet);
    for (const s of [-1, 1] as const) {
      const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 32.0), goldMat);
      goldTrim.position.set(s * 5.05, 0.255, 0);
      this.root.add(goldTrim);
    }

    // ------------------------------------------------------------------------
    // 4. Parallel White-Gold 3-Tier Open Stepped Terraces (+0.4/+1.8/+3.6m)
    //    fwd = 26.5..38.5m -> local z = +3.5..+15.5 (center z = +9.5)
    // ------------------------------------------------------------------------
    for (const s of [-1, 1] as const) {
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.4, 12.0), marbleMat);
      t1.position.set(s * 7.25, 0.2, 9.5);
      const t1Trim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 12.05), goldMat);
      t1Trim.position.set(s * 5.5, 0.22, 9.5);
      this.root.add(t1, t1Trim);

      const t2 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.8, 12.0), marbleMat);
      t2.position.set(s * 10.75, 0.9, 9.5);
      const t2Trim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 12.05), goldMat);
      t2Trim.position.set(s * 9.0, 1.82, 9.5);
      this.terraceTier2Group.add(t2, t2Trim);

      const t3 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.6, 12.0), marbleMat);
      t3.position.set(s * 14.25, 1.8, 9.5);
      const t3Trim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 12.05), goldMat);
      t3Trim.position.set(s * 12.5, 3.62, 9.5);
      const t3Rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 11.8), goldMat);
      t3Rail.position.set(s * 15.9, 3.88, 9.5);
      this.terraceTier3Group.add(t3, t3Trim, t3Rail);
    }
    this.root.add(this.terraceTier2Group, this.terraceTier3Group);

    // ------------------------------------------------------------------------
    // 5. Floating Cloud Islands (Island_L1/R1 & L2/R2) + Short Rainbow Bridges
    // ------------------------------------------------------------------------
    this.buildCloudIslands(marbleMat, goldMat);

    // ------------------------------------------------------------------------
    // 6. 6 Open-Sky Pet Pedestals on Terraces (ZERO ceilings/roofs!)
    // ------------------------------------------------------------------------
    const pedCoords: Array<[number, number, number]> = [
      [-7.25, 0.4, 11.8],
      [7.25, 0.4, 11.8],
      [-10.75, 1.8, 9.2],
      [10.75, 1.8, 9.2],
      [-14.25, 3.6, 6.6],
      [14.25, 3.6, 6.6],
    ];
    const pedMat = new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.3 });
    const pedCollarMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    const glowDiscMat = new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: '#38bdf8',
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });

    for (let i = 0; i < pedCoords.length; i++) {
      const [px, py, pz] = pedCoords[i]!;
      const ped = new THREE.Group();
      ped.position.set(px, py, pz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.4, 12), pedMat);
      base.position.y = 0.2;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.07, 6, 16), pedCollarMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.08;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.1, 12), glowDiscMat);
      top.position.y = 0.42;
      const anchor = new THREE.Group();
      anchor.position.y = 0.48;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.9, 7.2, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#f43f5e',
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      beam.position.y = 4.1;
      beam.visible = false;
      ped.add(createContactShadow(1.35, 0.02), base, collar, top, anchor, beam);
      this.root.add(ped);
      this.pedestals.push(ped);
      this.pedestalAnchors.push(anchor);
      this.pedestalBeams.push(beam);
      this.pedestalBeamAnimated.push(false);
    }

    // ------------------------------------------------------------------------
    // 7. Zone A 41.5m Symmetrical Altars: Left Titan Altar + Right Universal Wish Tree
    // ------------------------------------------------------------------------
    const champBuilt = this.buildTitanAltar();
    this.championRing = champBuilt.ring;
    this.championBeam = champBuilt.beam;
    this.championGroup.position.set(plot.championOffset.x, plot.championOffset.y, plot.championOffset.z);
    this.root.add(this.championGroup);

    const treeX = plot.treeOffset.x;
    const treeZ = plot.treeOffset.z;
    this.treeGroup.position.set(treeX, 0.24, treeZ);
    const { starMesh } = this.buildUniversalWishTree();
    this.treeStarMesh = starMesh;
    this.root.add(this.treeGroup);

    const treeStationBuilt = this.buildTreeUpgradeStation();
    this.treeStationRing = treeStationBuilt.ring;
    this.treeReadyArrow = treeStationBuilt.arrow;
    this.treeStationGroup.position.set(
      plot.treeStationOffset.x,
      plot.treeStationOffset.y,
      plot.treeStationOffset.z
    );
    this.root.add(this.treeStationGroup);

    // Offline Golden Pinata Ball
    this.offlineBallGroup.position.set(plot.offlineBallOffset.x, 0.25, plot.offlineBallOffset.z);
    const { ballMesh, sign: offSign } = this.buildOfflineGoldenPinata();
    this.offlineBallMesh = ballMesh;
    this.offlineSign = offSign;
    this.offlineBallGroup.visible = false;
    this.root.add(this.offlineBallGroup);

    // Owner Signboard above Universal Wish Tree
    this.signboard = createTextBoard(512, 160, 4.4, 1.38);
    this.signboardBaseY = 6.8;
    this.signboard.sprite.position.set(treeX, this.signboardBaseY, treeZ);
    this.root.add(this.signboard.sprite);

    const holoMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.45,
      wireframe: true,
    });
    this.holoFrameMesh = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.52, 0.22), holoMat);
    this.holoFrameMesh.position.set(treeX, this.signboardBaseY, treeZ);
    this.holoFrameMesh.visible = false;
    this.root.add(this.holoFrameMesh);

    // ------------------------------------------------------------------------
    // 8. Zone B: 7 Roofless Open Wooden Carts (<= 1.6m) + Neon STEP Rings + Neutral NPCs
    // ------------------------------------------------------------------------
    // L-1: SIZE
    const l1 = this.buildZoneBCartL1Size();
    this.snowballStationRing = l1.ring;
    this.snowballReadyArrow = l1.arrow;
    this.snowballStationGroup.position.set(
      plot.snowballStationOffset.x,
      plot.snowballStationOffset.y,
      plot.snowballStationOffset.z
    );
    this.root.add(this.snowballStationGroup);

    // L-2: 49 R$!
    this.buildZoneBCartL2Starter();
    this.starterCartGroup.position.set(
      this.starterCartLocalOffset.x,
      this.starterCartLocalOffset.y,
      this.starterCartLocalOffset.z
    );
    this.root.add(this.starterCartGroup);

    // L-3: CRATES
    this.buildZoneBCartL3Crates();
    this.crateStationGroup.position.set(
      this.crateStationLocalOffset.x,
      this.crateStationLocalOffset.y,
      this.crateStationLocalOffset.z
    );
    this.root.add(this.crateStationGroup);

    // L-4: WORLDS
    this.buildZoneBCartL4Worlds();
    this.worldSignGroup.position.set(
      this.worldSignLocalOffset.x,
      this.worldSignLocalOffset.y,
      this.worldSignLocalOffset.z
    );
    this.root.add(this.worldSignGroup);

    // R-1: SELL (Open Gold Coin Dispatch Cart)
    this.buildZoneBCartR1Sell();
    this.sellCartGroup.position.set(
      this.sellCartLocalOffset.x,
      this.sellCartLocalOffset.y,
      this.sellCartLocalOffset.z
    );
    this.root.add(this.sellCartGroup);

    // R-2: SPEED (Open Treadmill & Winged Boots)
    const r2 = this.buildZoneBCartR2Speed();
    this.staminaStationRing = r2.ring;
    this.staminaReadyArrow = r2.arrow;
    this.staminaStationGroup.position.set(
      this.staminaStationOffset.x,
      this.staminaStationOffset.y,
      this.staminaStationOffset.z
    );
    this.root.add(this.staminaStationGroup);

    // R-3: VIP (Roofless Gold-Wood Easel)
    this.buildZoneBCartR3Vip();
    this.vipEaselGroup.position.set(
      this.vipEaselLocalOffset.x,
      this.vipEaselLocalOffset.y,
      this.vipEaselLocalOffset.z
    );
    this.root.add(this.vipEaselGroup);

    // ------------------------------------------------------------------------
    // 9. Golden Trophy Target Pad at fwd = 59m center (local z = -17)
    // ------------------------------------------------------------------------
    const padBuilt = this.buildGoldenTrophyTargetPad();
    this.padInner = padBuilt.padInner;
    this.padRing = padBuilt.padRing;
    this.trophyHead = padBuilt.trophyHead;
    this.targetPadGroup.position.set(0, 0.14, -17);
    this.root.add(this.targetPadGroup);

    // Home Beacon for Local Player (Arm 0)
    if (plot.slotIndex === 0) {
      const homeBeaconMat = new THREE.MeshBasicMaterial({
        color: '#facc15',
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      });
      const homeBeacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.9, 34, 12, 1, true),
        homeBeaconMat
      );
      homeBeacon.position.set(0, 17, -17);
      this.root.add(homeBeacon);
    }

    // Sky Arrival Beam Rig at Target Pad
    const skyBeamBuilt = this.buildSkyBeamArrivalRig();
    this.skyArrivalOuterMat = skyBeamBuilt.outerMat;
    this.skyArrivalCoreMat = skyBeamBuilt.coreMat;
    this.skyArrivalPulseRing = skyBeamBuilt.pulseRing;
    this.skyArrivalPulseMat = skyBeamBuilt.pulseMat;
    this.skyArrivalGroup.position.set(0, 0.2, -17);
    this.skyArrivalGroup.visible = false;
    this.root.add(this.skyArrivalGroup);

    this.setPrestigeTier(0, 0);
    this.setTreeLevel(1, 0, false);

    // ------------------------------------------------------------------------
    // 10. Interactive Raycast Tags
    // ------------------------------------------------------------------------
    tagObjectInteractive(this.root, {
      interactiveKind: 'neighbor_base',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.snowballStationGroup, {
      interactiveKind: 'snowball_station',
      tab: 'snowball',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.starterCartGroup, {
      interactiveKind: 'starter_cart',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.crateStationGroup, {
      interactiveKind: 'crate_station',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.worldSignGroup, {
      interactiveKind: 'world_sign',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.sellCartGroup, {
      interactiveKind: 'sleigh_bell',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.staminaStationGroup, {
      interactiveKind: 'stamina_station',
      tab: 'stamina',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.vipEaselGroup, {
      interactiveKind: 'vip_easel',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.treeStationGroup, {
      interactiveKind: 'tree_station',
      tab: 'tree',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.offlineBallGroup, {
      interactiveKind: 'offline_pinata',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.targetPadGroup, {
      interactiveKind: 'cashout_target_pad',
      slotIndex: plot.slotIndex,
    });
  }

  // --------------------------------------------------------------------------
  // 公共 API
  // --------------------------------------------------------------------------

  public setPadHighlight(active: boolean): void {
    this.padHighlighted = active;
  }

  public setPrestigeTier(tier: PrestigeTier, rebirthCount = this.currentRebirth): void {
    this.currentPrestigeTier = tier;
    this.currentRebirth = rebirthCount;
    this.syncStageVisibility();

    const ringMat = this.championRing.material as THREE.MeshStandardMaterial;
    if (tier >= 4) {
      ringMat.color.set('#f43f5e');
      ringMat.emissive.set('#facc15');
    } else if (tier >= 3) {
      ringMat.color.set('#22d3ee');
      ringMat.emissive.set('#a855f7');
    } else if (tier >= 2) {
      ringMat.color.set('#facc15');
      ringMat.emissive.set('#f59e0b');
    } else {
      ringMat.color.set('#fbbf24');
      ringMat.emissive.set('#f59e0b');
    }

    if (this.championPetData) {
      this.refreshChampionMeshScale();
    }
  }

  public setTreeLevel(level: number, rebirthCount = 0, hasStarterStar = false): void {
    this.currentTreeLevel = Math.max(1, level);
    this.currentRebirth = rebirthCount;
    this.hasStarterStar = hasStarterStar;
    this.syncStageVisibility();

    const targetMeters = getTreeHeightMeters(this.currentTreeLevel);
    const heightScale = THREE.MathUtils.clamp(targetMeters / 3.5, 1, 3.2);
    const widthScale = 1 + (heightScale - 1) * 0.38;
    this.treeBodyGroup.scale.set(widthScale, heightScale, widthScale);

    this.signboardBaseY = Math.max(6.8, 4.6 * heightScale + 2.2);
    this.signboard.sprite.position.y = this.signboardBaseY;
    this.holoFrameMesh.position.y = this.signboardBaseY;

    const starMat = this.treeStarMesh.material as THREE.MeshStandardMaterial;
    if (rebirthCount > 0) {
      starMat.color.set('#e879f9');
      starMat.emissive.set('#c084fc');
      starMat.emissiveIntensity = 1.5;
    } else if (hasStarterStar) {
      starMat.color.set('#fde047');
      starMat.emissive.set('#f59e0b');
      starMat.emissiveIntensity = 1.35;
    } else {
      starMat.color.set('#facc15');
      starMat.emissive.set('#eab308');
      starMat.emissiveIntensity = 0.9;
    }
  }

  private syncStageVisibility(): void {
    const showTerraces =
      this.currentTreeLevel >= 2 || this.currentPrestigeTier >= 1 || this.currentRebirth >= 1;
    const showIslands1 =
      this.currentTreeLevel >= 4 || this.currentPrestigeTier >= 2 || this.currentRebirth >= 1;
    const showIslands2 =
      this.currentTreeLevel >= 7 || this.currentPrestigeTier >= 3 || this.currentRebirth >= 2;

    this.terraceTier2Group.visible = showTerraces;
    this.terraceTier3Group.visible = showTerraces;
    this.islandPair1Group.visible = showIslands1;
    this.islandPair2Group.visible = showIslands2;
    this.sellCartGoldTrim.visible = this.currentPrestigeTier >= 2;
  }

  public setChampionPet(pet: OwnedPet | null): void {
    this.championPetData = pet;
    this.neighborChampionSignature = '';
    if (!pet) {
      this.championSignature = '';
      this.championAnchor.clear();
      this.championPetMesh = null;
      this.championBeam.visible = false;
      this.championBeamAnimated = false;
      return;
    }

    const sp = getPetSpecies(pet.speciesId);
    this.championBeamAnimated = applyRarityBeamVisual(
      this.championBeam,
      sp.rarity,
      pet.mutation,
      pet.sizeTier
    );

    const sig = `${pet.uid}:${pet.speciesId}:${pet.mutation}:${pet.sizeTier}:${pet.star}:${this.currentPrestigeTier}:${this.currentRebirth}`;
    if (sig === this.championSignature) return;
    this.championSignature = sig;

    const scaleMult = this.getChampionScaleMultiplier();
    this.championAnchor.clear();
    const mesh = createPetMeshById(pet.speciesId, {
      mutation: pet.mutation,
      sizeTier: pet.sizeTier,
      scaleMultiplier: scaleMult,
    });
    tagObjectInteractive(mesh, {
      interactiveKind: 'neighbor_base',
      slotIndex: this.plot.slotIndex,
    });
    this.championAnchor.add(mesh);
    this.championPetMesh = mesh;
  }

  public updateUpgradeStations(
    _snowballLabel: string,
    snowballReady: boolean,
    _treeLabel: string,
    treeReady: boolean,
    staminaReady = this.staminaReady
  ): void {
    this.snowballReady = snowballReady;
    this.staminaReady = staminaReady;
    this.treeReady = treeReady;
    this.snowballReadyArrow.visible = snowballReady;
    this.staminaReadyArrow.visible = staminaReady;
    this.treeReadyArrow.visible = treeReady;
  }

  public updateStaminaStation(staminaReady: boolean): void {
    this.staminaReady = staminaReady;
    this.staminaReadyArrow.visible = staminaReady;
  }

  private toWorldPosition(offset: { x: number; y: number; z: number }): THREE.Vector3 {
    return new THREE.Vector3(offset.x, offset.y, offset.z)
      .applyAxisAngle(UP_AXIS, this.plot.facingAngleY)
      .add(new THREE.Vector3(this.plot.origin.x, this.plot.origin.y, this.plot.origin.z));
  }

  public getStationWorldPositions(): BaseStationWorldPositions {
    const l1Size = this.toWorldPosition(this.plot.snowballStationOffset);
    const l2Starter = this.toWorldPosition(this.starterCartLocalOffset);
    const l3Crates = this.toWorldPosition(this.crateStationLocalOffset);
    const l4Worlds = this.toWorldPosition(this.worldSignLocalOffset);
    const r1Sell = this.toWorldPosition(this.sellCartLocalOffset);
    const r2Speed = this.toWorldPosition(this.staminaStationOffset);
    const r3Vip = this.toWorldPosition(this.vipEaselLocalOffset);
    const tree = this.toWorldPosition(this.plot.treeStationOffset);
    const targetPad = this.toWorldPosition(this.targetPadLocalOffset);
    const offlineBall = this.toWorldPosition(this.plot.offlineBallOffset);

    return {
      l1Size,
      l2Starter,
      l3Crates,
      l4Worlds,
      r1Sell,
      r2Speed,
      r3Vip,
      snowballStation: l1Size.clone(),
      staminaStation: r2Speed.clone(),
      staminaStationWorldPos: r2Speed.clone(),
      treeStation: tree.clone(),
      tree,
      championPedestal: this.toWorldPosition(this.plot.championOffset),
      pinataPad: targetPad.clone(),
      targetPad,
      portalCannon: l4Worlds.clone(),
      sleighBell: r1Sell.clone(),
      offlineBall,
    };
  }

  public getInteractiveStationWorldPositions(): BaseInteractiveStationPositions {
    return this.getStationWorldPositions();
  }

  public getLaunchCannonWorldPosition(): THREE.Vector3 {
    return this.toWorldPosition(this.worldSignLocalOffset);
  }

  public triggerSkyBeamArrival(colorHex = '#38bdf8'): void {
    this.skyArrivalOuterMat.color.set(colorHex);
    this.skyArrivalPulseMat.color.set(colorHex);
    this.skyArrivalCoreMat.color.set('#ffffff');
    this.skyArrivalTimer = 1.6;
    this.skyArrivalGroup.visible = true;
    this.skyArrivalPulseRing.scale.setScalar(0.45);
  }

  private getChampionScaleMultiplier(): number {
    const prestigeScale =
      PRESTIGE_TIERS_CONFIG[this.currentPrestigeTier]?.pedestalScale ?? 1.0;
    const rebirthScale =
      this.currentRebirth >= 3 ? 1.4 : this.currentRebirth >= 1 ? 1.2 : 1.0;
    return Math.max(prestigeScale, rebirthScale);
  }

  private refreshChampionMeshScale(): void {
    this.championSignature = '';
    this.setChampionPet(this.championPetData);
  }

  public setEquippedPets(equippedPets: OwnedPet[], maxSlots: number): void {
    const visiblePedCount = Math.min(this.pedestals.length, Math.max(1, maxSlots));
    for (let i = 0; i < this.pedestals.length; i++) {
      this.pedestals[i]!.visible = i < visiblePedCount;
    }

    const sig =
      equippedPets
        .slice(0, visiblePedCount)
        .map((p) => `${p.uid}:${p.speciesId}:${p.mutation}:${p.sizeTier}:${p.equipSlotIndex}`)
        .join('|') + `@${visiblePedCount}`;
    if (sig === this.petSignature) return;
    this.petSignature = sig;
    this.neighborShowcaseSignature = '';

    for (const anchor of this.pedestalAnchors) anchor.clear();
    for (let i = 0; i < this.pedestalBeams.length; i++) {
      this.pedestalBeams[i]!.visible = false;
      this.pedestalBeamAnimated[i] = false;
    }
    this.activePetMeshes.length = 0;

    for (let i = 0; i < Math.min(equippedPets.length, visiblePedCount); i++) {
      const pet = equippedPets[i]!;
      const slotIdx =
        pet.equipSlotIndex !== null && pet.equipSlotIndex < visiblePedCount
          ? pet.equipSlotIndex
          : i;
      const anchor = this.pedestalAnchors[slotIdx];
      if (!anchor) continue;

      const sp = getPetSpecies(pet.speciesId);
      const beam = this.pedestalBeams[slotIdx];
      if (beam) {
        this.pedestalBeamAnimated[slotIdx] = applyRarityBeamVisual(
          beam,
          sp.rarity,
          pet.mutation,
          pet.sizeTier
        );
      }

      const mesh = createPetMeshById(pet.speciesId, {
        mutation: pet.mutation,
        sizeTier: pet.sizeTier,
        scaleMultiplier: 1.05,
      });
      tagObjectInteractive(mesh, {
        interactiveKind: 'neighbor_base',
        slotIndex: this.plot.slotIndex,
      });
      anchor.add(mesh);
      this.activePetMeshes.push(mesh);
    }
  }

  public setNeighborShowcasePets(showcasePets: NeighborShowcasePet[]): void {
    const visiblePedCount = Math.min(this.pedestals.length, Math.max(1, showcasePets.length));
    for (let i = 0; i < this.pedestals.length; i++) {
      this.pedestals[i]!.visible = i < visiblePedCount;
    }

    const sig =
      showcasePets
        .slice(0, this.pedestals.length)
        .map((p, idx) => `${idx}:${p.speciesId}:${p.mutation}:${p.sizeTier}:${p.star}`)
        .join('|') + `@${visiblePedCount}`;
    if (sig !== this.neighborShowcaseSignature) {
      this.neighborShowcaseSignature = sig;
      this.petSignature = '';

      for (const anchor of this.pedestalAnchors) anchor.clear();
      for (let i = 0; i < this.pedestalBeams.length; i++) {
        this.pedestalBeams[i]!.visible = false;
        this.pedestalBeamAnimated[i] = false;
      }
      this.activePetMeshes.length = 0;

      const renderCount = Math.min(showcasePets.length, this.pedestals.length);
      for (let i = 0; i < renderCount; i++) {
        const pet = showcasePets[i]!;
        const anchor = this.pedestalAnchors[i];
        if (!anchor) continue;

        const sp = getPetSpecies(pet.speciesId);
        const beam = this.pedestalBeams[i];
        if (beam) {
          this.pedestalBeamAnimated[i] = applyRarityBeamVisual(
            beam,
            sp.rarity,
            pet.mutation,
            pet.sizeTier
          );
        }

        const mesh = createPetMeshById(pet.speciesId, {
          mutation: pet.mutation,
          sizeTier: pet.sizeTier,
          scaleMultiplier: 1.2,
        });
        tagObjectInteractive(mesh, {
          interactiveKind: 'neighbor_base',
          slotIndex: this.plot.slotIndex,
        });
        anchor.add(mesh);
        this.activePetMeshes.push(mesh);
      }
    }

    if (!this.championPetData) {
      if (showcasePets.length === 0) {
        if (this.neighborChampionSignature !== '') {
          this.neighborChampionSignature = '';
          this.championSignature = '';
          this.championAnchor.clear();
          this.championPetMesh = null;
          this.championBeam.visible = false;
          this.championBeamAnimated = false;
        }
        return;
      }

      let best = showcasePets[0]!;
      for (let i = 1; i < showcasePets.length; i++) {
        if (showcasePets[i]!.coinsPerSec > best.coinsPerSec) best = showcasePets[i]!;
      }
      const champSig = `${best.speciesId}:${best.mutation}:${best.sizeTier}:${best.star}:${this.currentPrestigeTier}`;
      if (champSig === this.neighborChampionSignature) return;
      this.neighborChampionSignature = champSig;
      this.championSignature = '';

      const sp = getPetSpecies(best.speciesId);
      const scaleMult = Math.max(this.getChampionScaleMultiplier(), 1.35);
      this.championAnchor.clear();
      const mesh = createPetMeshById(best.speciesId, {
        mutation: best.mutation,
        sizeTier: best.sizeTier,
        scaleMultiplier: scaleMult,
      });
      tagObjectInteractive(mesh, {
        interactiveKind: 'neighbor_base',
        slotIndex: this.plot.slotIndex,
      });
      this.championAnchor.add(mesh);
      this.championPetMesh = mesh;
      this.championBeamAnimated = applyRarityBeamVisual(
        this.championBeam,
        sp.rarity,
        best.mutation,
        best.sizeTier
      );
    }
  }

  public setSleighState(pendingGifts: number, isDispatching: boolean): void {
    const giftMeshes = this.sellGiftGroup.children;
    const activeGifts = Math.min(giftMeshes.length, Math.ceil(pendingGifts / 2));
    for (let i = 0; i < giftMeshes.length; i++) {
      giftMeshes[i]!.visible = i < activeGifts;
    }
    if (isDispatching && !this.sellDispatching) {
      this.sellDispatching = true;
      this.sellAnimTimer = 0;
    }
  }

  public triggerSleighDispatch(): void {
    this.sellDispatching = true;
    this.sellAnimTimer = 0;
  }

  public setOfflinePinata(coins: number, diameter: number): void {
    const active = coins > 0 && diameter > 0;
    this.offlineBallGroup.visible = active;
    if (!active) return;

    const radius = THREE.MathUtils.clamp(diameter * 0.42, 1.4, 3.2);
    this.offlineBallMesh.scale.setScalar(radius);
    this.offlineBallMesh.position.y = radius;
    this.offlineSign.sprite.position.y = radius * 2 + 1.8;
    this.offlineSign.updateText(
      `GOLD BALL (${diameter.toFixed(1)}m)`,
      `+${Math.round(coins).toLocaleString()} COINS`,
      '#facc15',
      false
    );
  }

  public setSignboard(opts: BaseSignboardOptions): void {
    const accent = opts.isTopGifter
      ? '#facc15'
      : opts.isLocalPlayer
        ? '#4ade80'
        : '#38bdf8';
    this.holoFrameMesh.visible = false;
    this.signboard.updateText(
      opts.ownerName,
      `WISH TREE Lv.${opts.treeLevel} (${getTreeHeightMeters(opts.treeLevel)}m)`,
      accent,
      false
    );
  }

  public updateBaseVisual(opts: BaseVisualUpdateInput): void {
    if (opts.prestigeTier !== undefined) {
      this.setPrestigeTier(opts.prestigeTier, this.currentRebirth);
    }
    this.setTreeLevel(opts.treeLevel, this.currentRebirth, this.hasStarterStar);
    if (opts.sleighProgress !== undefined) {
      this.setSleighState(Math.round(opts.sleighProgress * 6), opts.sleighProgress > 0.94);
    }
    if (opts.showcasePets) {
      this.setNeighborShowcasePets(opts.showcasePets);
    }
    this.setSignboard({
      ownerName: opts.ownerName,
      isLocalPlayer: opts.isLocalPlayer ?? this.plot.slotIndex === 0,
      currentWorld: opts.currentWorld,
      treeLevel: opts.treeLevel,
      isTopGifter: opts.isTopGifter,
      highestUnlockedWorld: opts.highestUnlockedWorld,
    });
  }

  public update(dt: number): void {
    this.elapsed += dt;

    // Target Pad pulse
    this.padRing.rotation.z += dt * (this.padHighlighted ? 3.2 : 1.0);
    const padMat = this.padInner.material as THREE.MeshStandardMaterial;
    padMat.emissiveIntensity = this.padHighlighted
      ? 1.45 + Math.sin(this.elapsed * 8) * 0.45
      : 0.8 + Math.sin(this.elapsed * 3) * 0.15;
    this.trophyHead.rotation.y += dt * 1.5;

    // Universal Wish Tree star & blossoms
    this.treeStarMesh.rotation.y += dt * 1.4;

    // Pets on open terraces
    for (const pet of this.activePetMeshes) {
      animatePet(pet, dt, 'idle');
    }
    for (let i = 0; i < this.pedestalBeams.length; i++) {
      const beam = this.pedestalBeams[i]!;
      if (!beam.visible) continue;
      const mat = beam.material as THREE.MeshBasicMaterial;
      if (this.pedestalBeamAnimated[i]) {
        mat.color.setHSL((this.elapsed * 0.35 + i * 0.08) % 1, 0.92, 0.62);
        mat.opacity = 0.24 + Math.sin(this.elapsed * 4.5 + i) * 0.06;
      } else {
        mat.opacity = 0.2 + Math.sin(this.elapsed * 2.8 + i) * 0.04;
      }
    }
    if (this.championPetMesh) {
      animatePet(this.championPetMesh, dt, 'idle');
    }
    if (this.championBeam.visible) {
      const mat = this.championBeam.material as THREE.MeshBasicMaterial;
      if (this.championBeamAnimated) {
        mat.color.setHSL((this.elapsed * 0.32) % 1, 0.95, 0.62);
        mat.opacity = 0.28 + Math.sin(this.elapsed * 4) * 0.07;
      } else {
        mat.opacity = 0.22 + Math.sin(this.elapsed * 2.5) * 0.05;
      }
    }
    this.championRing.rotation.z += dt * 1.1;

    // Zone B Cart spinning 3D products & ready arrows
    this.snowballStationIcon.rotation.y += dt * 1.4;
    this.starterCartIcon.rotation.y += dt * 1.3;
    this.crateStationIcon.rotation.y -= dt * 1.2;
    this.worldSignIcon.rotation.y += dt * 0.9;
    this.staminaStationIcon.rotation.y += dt * 1.5;
    this.vipEaselIcon.rotation.y += dt * 1.6;
    this.treeStationIcon.rotation.y -= dt * 1.3;

    this.snowballStationRing.rotation.z += dt * (this.snowballReady ? 2.6 : 0.7);
    this.staminaStationRing.rotation.z += dt * (this.staminaReady ? 2.8 : 0.8);
    this.treeStationRing.rotation.z -= dt * (this.treeReady ? 2.6 : 0.7);

    if (this.snowballReadyArrow.visible) {
      this.snowballReadyArrow.position.y = 2.4 + Math.abs(Math.sin(this.elapsed * 5)) * 0.35;
    }
    if (this.staminaReadyArrow.visible) {
      this.staminaReadyArrow.position.y = 2.4 + Math.abs(Math.sin(this.elapsed * 5 + 0.6)) * 0.35;
    }
    if (this.treeReadyArrow.visible) {
      this.treeReadyArrow.position.y = 2.6 + Math.abs(Math.sin(this.elapsed * 5 + 1.2)) * 0.35;
    }

    // Neutral Toy-Box Vendor NPCs waving gently
    for (let i = 0; i < this.vendorNpcs.length; i++) {
      const npc = this.vendorNpcs[i]!;
      animateAvatar(npc, dt, { isMoving: false, isPushingBall: false });
      npc.position.y = 0.24 + Math.abs(Math.sin(this.elapsed * 2.5 + i)) * 0.08;
    }

    // R-1 Gold Coin Cart Dispatch Pop Animation
    if (this.sellDispatching) {
      this.sellAnimTimer += dt;
      const duration = 1.4;
      if (this.sellAnimTimer >= duration) {
        this.sellDispatching = false;
        this.sellCartGroup.position.set(
          this.sellCartLocalOffset.x,
          this.sellCartLocalOffset.y,
          this.sellCartLocalOffset.z
        );
      } else {
        const p = this.sellAnimTimer / duration;
        this.sellCartGroup.position.y =
          this.sellCartLocalOffset.y + Math.abs(Math.sin(p * Math.PI * 2)) * 0.85;
      }
    }

    if (this.offlineBallGroup.visible) {
      this.offlineBallMesh.rotation.y += dt * 0.7;
      this.offlineBallGroup.position.y = 0.25 + Math.abs(Math.sin(this.elapsed * 3)) * 0.32;
    }

    if (this.skyArrivalTimer > 0) {
      this.skyArrivalTimer = Math.max(0, this.skyArrivalTimer - dt);
      if (this.skyArrivalTimer <= 0) {
        this.skyArrivalGroup.visible = false;
      } else {
        const p = 1 - this.skyArrivalTimer / 1.6;
        const fade = Math.max(0, 1 - p);
        this.skyArrivalOuterMat.opacity = fade * 0.55;
        this.skyArrivalCoreMat.opacity = fade * 0.72;
        this.skyArrivalPulseMat.opacity = fade * 0.85;
        this.skyArrivalPulseRing.scale.setScalar(0.45 + p * 2.35);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 内部构建子结构（100% 露天百搭 Toy-Box，零圣诞偏置）
  // --------------------------------------------------------------------------

  private buildCloudIslands(
    marbleMat: THREE.MeshStandardMaterial,
    goldMat: THREE.MeshStandardMaterial
  ): void {
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 });
    const rainbowCols = ['#fb7185', '#fbbf24', '#34d399', '#38bdf8', '#a855f7'];

    const createPair = (group: THREE.Group, localZ: number, y: number, bridgeFromZ: boolean) => {
      for (const s of [-1, 1] as const) {
        const island = new THREE.Group();
        island.position.set(s * 21.0, y, localZ);
        const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.8, 0.45, 16), marbleMat);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.14, 8, 24), goldMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.22;
        const cloud = new THREE.Mesh(new THREE.IcosahedronGeometry(3.1, 1), cloudMat);
        cloud.scale.set(1.2, 0.48, 1.2);
        cloud.position.y = -0.8;
        island.add(deck, rim, cloud);
        group.add(island);

        if (!bridgeFromZ) {
          // Bridge_1 from Tier 3 (|x|=16.0, y=3.6) to Island_1 (|x|=17.5, y=4.8)
          for (let r = 0; r < rainbowCols.length; r++) {
            const strip = new THREE.Mesh(
              new THREE.BoxGeometry(2.0, 0.14, 0.36),
              new THREE.MeshStandardMaterial({ color: rainbowCols[r]!, emissive: rainbowCols[r]!, emissiveIntensity: 0.25 })
            );
            strip.position.set(s * 16.75, y - 0.5, localZ + (r - 2) * 0.38);
            strip.rotation.z = s * 0.42;
            group.add(strip);
          }
        } else {
          // Bridge_2 connecting Island_1 -> Island_2 along Z
          for (let r = 0; r < rainbowCols.length; r++) {
            const strip = new THREE.Mesh(
              new THREE.BoxGeometry(0.36, 0.14, 2.2),
              new THREE.MeshStandardMaterial({ color: rainbowCols[r]!, emissive: rainbowCols[r]!, emissiveIntensity: 0.25 })
            );
            strip.position.set(s * 21.0 + (r - 2) * 0.38, y - 0.65, localZ + 4.25);
            strip.rotation.x = -0.35;
            group.add(strip);
          }
        }
      }
    };

    // Island_L1/R1 (fwd=36.5 -> local z=+5.5, y=+4.8) & Island_L2/R2 (fwd=45.0 -> local z=-3.0, y=+6.2)
    createPair(this.islandPair1Group, 5.5, 4.8, false);
    createPair(this.islandPair2Group, -3.0, 6.2, true);
    this.islandPair1Group.visible = false;
    this.islandPair2Group.visible = false;
    this.root.add(this.islandPair1Group, this.islandPair2Group);
  }

  private buildTitanAltar(): { ring: THREE.Mesh; beam: THREE.Mesh } {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.6, 0.55, 20),
      new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.3 })
    );
    base.position.y = 0.27;
    const topDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.95, 1.95, 0.12, 20),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 0.45,
        metalness: 0.68,
        roughness: 0.22,
      })
    );
    topDisc.position.y = 0.56;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.14, 8, 28),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.0 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.36;

    this.championAnchor.position.y = 0.64;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.55, 10.0, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#facc15',
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    beam.position.y = 5.64;
    beam.visible = false;

    const sign = createTextBoard(320, 100, 3.0, 0.94);
    sign.sprite.position.set(0, 4.4, 0);
    sign.updateText('TITAN', '', '#facc15', false);

    this.championGroup.add(createContactShadow(2.7, 0.02), base, topDisc, ring, beam, this.championAnchor, sign.sprite);
    return { ring, beam };
  }

  private buildUniversalWishTree(): { starMesh: THREE.Mesh } {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 });
    const leafMatA = new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.52 });
    const leafMatB = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
    });

    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.7, 0.65, 14),
      new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.35 })
    );
    pot.position.y = 0.32;
    const potRim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.1, 8, 20), goldMat);
    potRim.rotation.x = Math.PI / 2;
    potRim.position.y = 0.65;
    this.treeGroup.add(createContactShadow(2.6, 0.02), pot, potRim);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 1.8, 8), trunkMat);
    trunk.position.y = 1.25;
    this.treeBodyGroup.add(trunk);

    const canopyOffsets: Array<[number, number, number, number, boolean]> = [
      [0, 2.55, 0, 1.75, true],
      [-0.85, 2.35, 0.5, 1.15, false],
      [0.85, 2.35, -0.45, 1.15, false],
      [0, 3.45, 0, 1.35, true],
    ];
    for (const [cx, cy, cz, cr, isA] of canopyOffsets) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(cr, 1), isA ? leafMatA : leafMatB);
      puff.position.set(cx, cy, cz);
      this.treeBodyGroup.add(puff);
    }

    const starMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), goldMat);
    starMesh.position.y = 4.95;
    this.treeBodyGroup.add(starMesh);
    this.treeGroup.add(this.treeBodyGroup);
    return { starMesh };
  }

  private buildTreeUpgradeStation(): { ring: THREE.Mesh; arrow: THREE.Mesh } {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.12, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#4ade80', emissive: '#22c55e', emissiveIntensity: 1.0 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.2;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.65, 0.72, 10),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.45 })
    );
    pedestal.position.set(0, 0.44, -2.0);

    const miniGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.4, 0),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.2 })
    );
    miniGem.position.set(0, 1.25, 0);
    this.treeStationIcon.position.set(0, 0, -2.0);
    this.treeStationIcon.add(miniGem);

    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 0.68, 6),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.3 })
    );
    arrow.position.set(0, 2.5, -2.0);
    arrow.visible = false;

    this.treeStationGroup.add(ring, pedestal, this.treeStationIcon, arrow);
    return { ring, arrow };
  }

  // Helper: Roofless Open Wooden Cart (<= 1.6m) + Neon STEP ring + 1-2 word Toy-Box Sign + Neutral NPC
  private buildOpenWoodenCartBase(
    targetGroup: THREE.Group,
    accentHex: string,
    signWord: string,
    stepRingOffsetX: number,
    npcOffsetX?: number,
    npcShirtColor = '#38bdf8'
  ): { stepRing: THREE.Mesh } {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.65 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.4 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.75 });
    const neonMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.15,
    });

    // Open cart bed (height ~0.9m, strictly <= 1.6m total, ZERO roof!)
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 1.6), woodMat);
    bed.position.y = 0.55;
    const rim = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.12, 1.72), trimMat);
    rim.position.y = 0.86;
    targetGroup.add(createContactShadow(1.6, 0.02), bed, rim);

    for (const s of [-1, 1] as const) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 12), wheelMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(s * 0.72, 0.32, 0.85);
      const wheelB = wheel.clone();
      wheelB.position.z = -0.85;
      targetGroup.add(wheel, wheelB);
    }

    // Side Neon STEP Ring facing central carpet
    const stepRing = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.1, 8, 24), neonMat);
    stepRing.rotation.x = Math.PI / 2;
    stepRing.position.set(stepRingOffsetX, 0.12, 0);
    targetGroup.add(stepRing);

    // 1-2 Word Toy-Box Signboard
    const sign = createTextBoard(320, 110, 2.8, 0.96);
    sign.sprite.position.set(0, 2.25, 0);
    sign.updateText(signWord, '', accentHex, false);
    targetGroup.add(sign.sprite);

    // Neutral Toy-Box NPC (ZERO Santa hat!)
    if (npcOffsetX !== undefined) {
      const npc = createBlockyAvatar({
        shirtColor: npcShirtColor,
        pantsColor: '#1e293b',
        hasSantaHat: false,
        hasCrown: false,
      });
      npc.scale.setScalar(0.85);
      npc.position.set(npcOffsetX, 0.04, 0);
      npc.rotation.y = npcOffsetX < 0 ? Math.PI / 2 : -Math.PI / 2;
      targetGroup.add(npc);
      this.vendorNpcs.push(npc);
    }

    return { stepRing };
  }

  private buildZoneBCartL1Size(): { ring: THREE.Mesh; arrow: THREE.Mesh } {
    const { stepRing } = this.buildOpenWoodenCartBase(
      this.snowballStationGroup,
      '#38bdf8',
      'SIZE',
      2.1,
      -1.7,
      '#0284c7'
    );
    const ball = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.46, 1),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#bae6fd', emissiveIntensity: 0.3 })
    );
    ball.position.y = 1.25;
    this.snowballStationIcon.add(ball);

    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.58, 6),
      new THREE.MeshStandardMaterial({ color: '#4ade80', emissive: '#22c55e', emissiveIntensity: 1.3 })
    );
    arrow.position.y = 2.4;
    arrow.visible = false;
    this.snowballStationGroup.add(this.snowballStationIcon, arrow);
    return { ring: stepRing, arrow };
  }

  private buildZoneBCartL2Starter(): void {
    this.buildOpenWoodenCartBase(
      this.starterCartGroup,
      '#fb7185',
      '49 R$!',
      2.3,
      -1.7,
      '#f43f5e'
    );
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
    });
    const potionMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#22d3ee',
      emissiveIntensity: 1.0,
    });
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), goldMat);
    star.position.set(0, 1.28, 0);
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.45, 8), potionMat);
    bottle.position.set(0.55, 1.15, 0.2);
    this.starterCartIcon.add(star, bottle);
    this.starterCartGroup.add(this.starterCartIcon);
  }

  private buildZoneBCartL3Crates(): void {
    // Strictly #10B981 / #38BDF8 blue-green daily crates (ZERO purple, ZERO R$)
    this.buildOpenWoodenCartBase(
      this.crateStationGroup,
      '#10b981',
      'CRATES',
      2.1,
      -1.7,
      '#10b981'
    );
    const tealCrate = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.55, 0.7),
      new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.35 })
    );
    tealCrate.position.set(-0.25, 1.2, 0);
    const skyCrate = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.48, 0.55),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35 })
    );
    skyCrate.position.set(0.4, 1.18, 0.15);
    this.crateStationIcon.add(tealCrate, skyCrate);
    this.crateStationGroup.add(this.crateStationIcon);
  }

  private buildZoneBCartL4Worlds(): void {
    this.buildOpenWoodenCartBase(this.worldSignGroup, '#facc15', 'WORLDS', 2.0);
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.15, 1.1, 8),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.65 })
    );
    post.position.y = 1.1;
    const arrowColors = ['#38bdf8', '#f59e0b', '#22d3ee', '#fb7185'];
    for (let i = 0; i < 4; i++) {
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.18, 0.22),
        new THREE.MeshStandardMaterial({ color: arrowColors[i]! })
      );
      plank.position.set(0, 1.1 + (i - 1.5) * 0.22, 0);
      plank.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.45;
      this.worldSignIcon.add(plank);
    }
    this.worldSignIcon.add(post);
    this.worldSignGroup.add(this.worldSignIcon);
  }

  private buildZoneBCartR1Sell(): void {
    this.buildOpenWoodenCartBase(
      this.sellCartGroup,
      '#f59e0b',
      'SELL',
      -2.2,
      1.8,
      '#f59e0b'
    );
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      metalness: 0.72,
      roughness: 0.2,
    });
    const parcelColors = ['#38bdf8', '#4ade80', '#facc15', '#fb7185', '#f59e0b', '#22d3ee'];
    for (let i = 0; i < 6; i++) {
      const coinBox = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10),
        i % 2 === 0
          ? goldMat
          : new THREE.MeshStandardMaterial({ color: parcelColors[i]!, roughness: 0.35 })
      );
      coinBox.position.set(((i % 3) - 1) * 0.48, 1.05 + Math.floor(i / 3) * 0.26, ((i % 2) - 0.5) * 0.45);
      coinBox.visible = false;
      this.sellGiftGroup.add(coinBox);
    }
    const trimBar = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.12, 1.76), goldMat);
    trimBar.position.y = 0.72;
    this.sellCartGoldTrim.add(trimBar);
    this.sellCartGoldTrim.visible = false;
    this.sellCartGroup.add(this.sellGiftGroup, this.sellCartGoldTrim);
  }

  private buildZoneBCartR2Speed(): { ring: THREE.Mesh; arrow: THREE.Mesh } {
    const { stepRing } = this.buildOpenWoodenCartBase(
      this.staminaStationGroup,
      '#22d3ee',
      'SPEED',
      -2.4,
      1.8,
      '#10b981'
    );
    const bootMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 0.6,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
    });
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.7), bootMat);
    boot.position.y = 1.25;
    for (const s of [-1, 1] as const) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.42), wingMat);
      wing.position.set(s * 0.3, 1.35, -0.1);
      wing.rotation.z = s * 0.35;
      this.staminaStationIcon.add(wing);
    }
    this.staminaStationIcon.add(boot);

    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.58, 6),
      new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#facc15', emissiveIntensity: 1.3 })
    );
    arrow.position.y = 2.4;
    arrow.visible = false;
    this.staminaStationGroup.add(this.staminaStationIcon, arrow);
    return { ring: stepRing, arrow };
  }

  private buildZoneBCartR3Vip(): void {
    this.buildOpenWoodenCartBase(
      this.vipEaselGroup,
      '#facc15',
      'VIP',
      -2.2,
      1.6,
      '#eab308'
    );
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
      metalness: 0.75,
      roughness: 0.2,
    });
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.08, 8, 16), goldMat);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 1.22;
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#22d3ee', emissiveIntensity: 1.2 })
    );
    gem.position.y = 1.48;
    this.vipEaselIcon.add(crownRing, gem);
    this.vipEaselGroup.add(this.vipEaselIcon);
  }

  private buildGoldenTrophyTargetPad(): {
    padInner: THREE.Mesh;
    padRing: THREE.Mesh;
    trophyHead: THREE.Mesh;
  } {
    const padBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.5, 3.85, 0.24, 24),
      new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.3 })
    );
    const padInner = new THREE.Mesh(
      new THREE.CylinderGeometry(2.9, 2.9, 0.28, 24),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 0.85,
        roughness: 0.25,
      })
    );
    const bullseye = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.14, 8, 28),
      new THREE.MeshStandardMaterial({ color: '#fb7185', emissive: '#f43f5e', emissiveIntensity: 0.65 })
    );
    bullseye.rotation.x = Math.PI / 2;
    bullseye.position.y = 0.16;

    const padRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.45, 0.16, 8, 32),
      new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#facc15', emissiveIntensity: 1.2 })
    );
    padRing.rotation.x = Math.PI / 2;
    padRing.position.y = 0.18;

    // Mini Golden Trophy Pedestal at pad rim so center stays unobstructed for rolling
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.75,
      metalness: 0.78,
      roughness: 0.2,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.8, 12), padBase.material);
    plinth.position.set(3.9, 0.4, 0);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.22, 0.75, 10), goldMat);
    cup.position.set(3.9, 1.18, 0);
    const trophyHead = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), goldMat);
    trophyHead.position.set(3.9, 1.78, 0);

    const sign = createTextBoard(320, 100, 3.2, 1.0);
    sign.sprite.position.set(3.9, 2.75, 0);
    sign.updateText('CASHOUT!', '', '#facc15', false);

    this.targetPadGroup.add(padBase, padInner, bullseye, padRing, plinth, cup, trophyHead, sign.sprite);
    return { padInner, padRing, trophyHead };
  }

  private buildOfflineGoldenPinata(): {
    ballMesh: THREE.Mesh;
    sign: ReturnType<typeof createTextBoard>;
  } {
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.55,
      metalness: 0.75,
      roughness: 0.2,
    });
    const ballMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), goldMat);
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: '#fb7185',
      emissive: '#f43f5e',
      emissiveIntensity: 0.3,
    });
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.08, 8, 28), ribbonMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.08, 8, 28), ribbonMat);
    r2.rotation.y = Math.PI / 2;
    ballMesh.add(r1, r2);

    const sign = createTextBoard(512, 140, 6.2, 1.8);
    sign.sprite.position.set(0, 4.6, 0);
    this.offlineBallGroup.add(ballMesh, sign.sprite);
    return { ballMesh, sign };
  }

  private buildSkyBeamArrivalRig(): {
    outerMat: THREE.MeshBasicMaterial;
    coreMat: THREE.MeshBasicMaterial;
    pulseRing: THREE.Mesh;
    pulseMat: THREE.MeshBasicMaterial;
  } {
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pulseMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const outerBeam = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.8, 42, 14, 1, true), outerMat);
    outerBeam.position.y = 21;
    const coreBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.3, 42, 10, 1, true), coreMat);
    coreBeam.position.y = 21;
    const pulseRing = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.26, 8, 28), pulseMat);
    pulseRing.rotation.x = Math.PI / 2;
    pulseRing.position.y = 0.22;

    this.skyArrivalGroup.add(outerBeam, coreBeam, pulseRing);
    return { outerMat, coreMat, pulseRing, pulseMat };
  }
}

// ============================================================================
// 中央广场 Top Gifter 金雕像 (SW-B standalone 4.5m Gold Statue)
// ============================================================================

export class TopGifterStatueHandle {
  public readonly root = new THREE.Group();
  private readonly statueGroup = new THREE.Group();
  private readonly sign: ReturnType<typeof createTextBoard>;
  private elapsed = 0;

  constructor(position: { x: number; y: number; z: number }) {
    this.root.name = 'top_gifter_statue';
    this.root.position.set(position.x, position.y, position.z);

    const marbleMat = new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.18,
    });

    // 0.5m base + 4.0m blocky statue = 4.5m total height
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.5, 16), marbleMat);
    base.position.y = 0.25;
    this.root.add(base);

    this.statueGroup.position.y = 0.5;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.15, 0.5), goldMat);
    legs.position.y = 0.58;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.15, 0.55), goldMat);
    torso.position.y = 1.72;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.78, 0.78), goldMat);
    head.position.y = 2.75;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.65, 5), goldMat);
    crown.position.y = 3.45;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.38), goldMat);
    armL.position.set(-0.78, 1.9, 0.12);
    armL.rotation.x = -0.5;
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.38), goldMat);
    armR.position.set(0.78, 2.25, 0.12);
    armR.rotation.x = -2.2;
    this.statueGroup.add(legs, torso, head, crown, armL, armR);
    this.root.add(this.statueGroup);

    this.sign = createTextBoard(320, 110, 3.2, 1.1);
    this.sign.sprite.position.set(0, 5.1, 0);
    this.sign.updateText('TOP #1', 'GOLD GIFTER', '#facc15', false);
    this.root.add(this.sign.sprite);
  }

  public setTopGifterName(name: string): void {
    this.sign.updateText('TOP #1', name, '#facc15', false);
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.statueGroup.rotation.y = Math.sin(this.elapsed * 0.6) * 0.25;
  }
}

// ============================================================================
// 中央广场 3D Top-3 领奖台 (SW-A <= 3.2m)
// ============================================================================

export interface Top3PodiumEntry {
  rank: 1 | 2 | 3;
  displayName: string;
  avatarColor?: string;
  subtitle: string;
  bestPetSpeciesId?: string;
  bestPetMutation?: MutationType;
  bestPetSizeTier?: SizeTier;
}

interface PodiumSlot {
  rank: 1 | 2 | 3;
  avatarAnchor: THREE.Group;
  petAnchor: THREE.Group;
  sign: ReturnType<typeof createTextBoard>;
  height: number;
  signature: string;
  avatarMesh?: THREE.Group;
  petMesh?: THREE.Group;
}

export class Top3PodiumHandle {
  public readonly root = new THREE.Group();
  private readonly slots: PodiumSlot[] = [];
  private elapsed = 0;

  constructor(position: { x: number; y: number; z: number }) {
    this.root.name = 'plaza_top3_podium';
    this.root.position.set(position.x, position.y, position.z);

    const configs: Array<{
      rank: 1 | 2 | 3;
      x: number;
      z: number;
      height: number;
      radius: number;
      color: string;
      emissive: string;
      label: string;
    }> = [
      { rank: 1, x: 0, z: 0, height: 1.45, radius: 1.35, color: '#facc15', emissive: '#d97706', label: '#1' },
      { rank: 2, x: -2.4, z: 0.4, height: 1.0, radius: 1.15, color: '#e2e8f0', emissive: '#38bdf8', label: '#2' },
      { rank: 3, x: 2.4, z: 0.4, height: 0.78, radius: 1.1, color: '#fb923c', emissive: '#b45309', label: '#3' },
    ];

    for (const cfg of configs) {
      const slotGroup = new THREE.Group();
      slotGroup.position.set(cfg.x, 0, cfg.z);

      const tierMat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.emissive,
        emissiveIntensity: 0.4,
        metalness: 0.6,
        roughness: 0.25,
      });
      const stepBase = new THREE.Mesh(
        new THREE.CylinderGeometry(cfg.radius, cfg.radius + 0.18, cfg.height, 14),
        tierMat
      );
      stepBase.position.y = cfg.height * 0.5;

      const avatarAnchor = new THREE.Group();
      avatarAnchor.position.set(-0.32, cfg.height, 0);
      avatarAnchor.scale.setScalar(cfg.rank === 1 ? 0.65 : 0.55);

      const petAnchor = new THREE.Group();
      petAnchor.position.set(0.48, cfg.height, 0.2);
      petAnchor.scale.setScalar(cfg.rank === 1 ? 0.55 : 0.45);

      const sign = createTextBoard(320, 100, 1.9, 0.6);
      sign.sprite.position.set(0, cfg.height + 1.55, 0);
      sign.updateText(cfg.label, 'TOP 3', cfg.color, false);

      slotGroup.add(stepBase, avatarAnchor, petAnchor, sign.sprite);
      this.root.add(slotGroup);

      this.slots.push({
        rank: cfg.rank,
        avatarAnchor,
        petAnchor,
        sign,
        height: cfg.height,
        signature: '',
      });
    }
  }

  public setTop3(entries: Top3PodiumEntry[]): void {
    const rankColors: Record<1 | 2 | 3, string> = { 1: '#facc15', 2: '#38bdf8', 3: '#fb923c' };

    for (const slot of this.slots) {
      const entry = entries.find((e) => e.rank === slot.rank);
      if (!entry) continue;

      const petId = entry.bestPetSpeciesId ?? 'w1_penguin';
      const petMut = entry.bestPetMutation ?? 'normal';
      const petTier = entry.bestPetSizeTier ?? 'L';
      const sig = `${entry.displayName}|${entry.avatarColor ?? ''}|${petId}|${petMut}|${petTier}`;

      slot.sign.updateText(`#${slot.rank} ${entry.displayName}`, entry.subtitle, rankColors[slot.rank], false);
      if (sig === slot.signature) continue;
      slot.signature = sig;

      slot.avatarAnchor.clear();
      slot.petAnchor.clear();

      const avatar = createBlockyAvatar({
        shirtColor: entry.avatarColor ?? rankColors[slot.rank],
        hasSantaHat: false,
        hasCrown: slot.rank === 1,
      });
      slot.avatarAnchor.add(avatar);
      slot.avatarMesh = avatar;

      const pet = createPetMeshById(petId, {
        mutation: petMut,
        sizeTier: petTier,
        scaleMultiplier: 0.9,
      });
      slot.petAnchor.add(pet);
      slot.petMesh = pet;
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    for (const slot of this.slots) {
      if (slot.avatarMesh) {
        animateAvatar(slot.avatarMesh, dt, { isMoving: false, isPushingBall: false });
        slot.avatarMesh.rotation.y = Math.sin(this.elapsed * 0.9 + slot.rank) * 0.25;
      }
      if (slot.petMesh) {
        animatePet(slot.petMesh, dt, 'idle');
      }
    }
  }
}

export class BaseBuilder {
  static buildPlot(worldId: PlayableWorldId, plot: BasePlotLayout): BasePlotHandle {
    return new BasePlotHandle(worldId, plot);
  }

  static buildWorldBases(worldId: PlayableWorldId, plots: BasePlotLayout[]): BasePlotHandle[] {
    return plots.map((plot) => new BasePlotHandle(worldId, plot));
  }

  static buildTopGifterStatue(position: { x: number; y: number; z: number }): TopGifterStatueHandle {
    return new TopGifterStatueHandle(position);
  }

  static buildTop3Podium(position: { x: number; y: number; z: number }): Top3PodiumHandle {
    return new Top3PodiumHandle(position);
  }
}
