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
const SHARED_CONTACT_SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: '#0f172a',
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
});

function createContactShadow(radius: number, y: number): THREE.Mesh {
  const shadow = new THREE.Mesh(SHARED_CONTACT_SHADOW_GEO, SHARED_CONTACT_SHADOW_MAT);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = y;
  shadow.scale.setScalar(radius);
  return shadow;
}

function tagObjectInteractive(root: THREE.Object3D, data: Record<string, unknown>): void {
  root.traverse((obj) => {
    Object.assign(obj.userData, data);
  });
}

/** 0-GC 稀有度/变异光柱外观配置（返回 true 表示需要彩虹/动态流光动画） */
function applyRarityBeamVisual(
  beam: THREE.Mesh,
  rarity: RarityTier,
  mutation: MutationType
): boolean {
  const mat = beam.material as THREE.MeshBasicMaterial;
  if (mutation === 'mega_rgb' || rarity === 'mythic') {
    beam.visible = true;
    mat.color.set('#f43f5e');
    mat.opacity = 0.28;
    return true;
  }
  if (mutation === 'gold' || rarity === 'legendary') {
    beam.visible = true;
    mat.color.set('#facc15');
    mat.opacity = 0.24;
    return false;
  }
  if (mutation === 'aurora') {
    beam.visible = true;
    mat.color.set('#22d3ee');
    mat.opacity = 0.24;
    return false;
  }
  if (rarity === 'epic') {
    beam.visible = true;
    mat.color.set('#a855f7');
    mat.opacity = 0.22;
    return false;
  }
  beam.visible = false;
  return false;
}

// ============================================================================
// 工具：动态文字看板纹理（零外部资源，超清 Roblox 描边风格）
// ============================================================================

function getDarkReadableAccent(hex: string): string {
  const lower = hex.toLowerCase();
  if (lower === '#4ade80' || lower === '#22c55e') return '#15803d';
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

  // Modern Toy-Box 奶白/冰白糖果卡片底板（全面淘汰暗黑底板）
  ctx.fillStyle = isHolo ? '#f0f9ff' : '#fffdf7';
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 26);
  ctx.fill();

  // 顶部糖果彩带
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 26);
  ctx.clip();
  ctx.fillStyle = accentColor;
  ctx.fillRect(10, 10, w - 20, 16);
  ctx.restore();

  ctx.lineWidth = 8;
  ctx.strokeStyle = accentColor;
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 26);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = 'bold 34px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.fillText(title, w / 2, h * 0.43, w - 48);

  ctx.font = 'bold 24px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = getDarkReadableAccent(accentColor);
  ctx.fillText(subtitle, w / 2, h * 0.72, w - 48);
}

const yardFloorTexCache = new Map<PlayableWorldId, THREE.CanvasTexture>();
function getBaseYardTexture(worldId: PlayableWorldId): THREE.CanvasTexture {
  const cached = yardFloorTexCache.get(worldId);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bg =
    worldId === 'w1'
      ? '#f8fbff'
      : worldId === 'w2'
        ? '#fef3c7'
        : worldId === 'w3'
          ? '#ede9fe'
          : '#fee2e2';
  const seam =
    worldId === 'w1'
      ? '#bae6fd'
      : worldId === 'w2'
        ? '#fde68a'
        : worldId === 'w3'
          ? '#c4b5fd'
          : '#fca5a5';
  const runner =
    worldId === 'w1'
      ? '#dc2626'
      : worldId === 'w2'
        ? '#0ea5e9'
        : worldId === 'w3'
          ? '#7c3aed'
          : '#b91c1c';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // 糖果石砖网格线
  ctx.strokeStyle = seam;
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

  // 中轴迎宾红金地毯纹理条
  ctx.fillStyle = runner;
  ctx.fillRect(96, 0, 64, 256);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(92, 0, 5, 256);
  ctx.fillRect(159, 0, 5, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  yardFloorTexCache.set(worldId, tex);
  return tex;
}

function createTextBoard(
  width = 512,
  height = 160,
  scaleX = 11,
  scaleY = 3.5
): {
  sprite: THREE.Sprite;
  updateText: (title: string, subtitle: string, accentColor: string, isHolo: boolean) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  drawSignTexture(canvas, '基地空位', '等待入驻', '#38bdf8', false);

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

// ============================================================================
// 基地单槽位控制句柄
// ============================================================================

export interface BaseSignboardOptions {
  ownerName: string;
  isLocalPlayer: boolean;
  currentWorld: WorldId;
  treeLevel: number;
  isTopGifter?: boolean;
}

export interface BaseInteractiveStationPositions {
  snowballStation: THREE.Vector3;
  treeStation: THREE.Vector3;
  championPedestal: THREE.Vector3;
  pinataPad: THREE.Vector3;
}

export class BasePlotHandle {
  public readonly root = new THREE.Group();
  public readonly plot: BasePlotLayout;
  public readonly worldId: PlayableWorldId;

  private readonly padRing: THREE.Mesh;
  private readonly padInner: THREE.Mesh;
  private readonly treeGroup = new THREE.Group();
  private readonly treeBodyGroup = new THREE.Group();
  private readonly treeStarMesh: THREE.Mesh;
  private readonly treeBulbs: THREE.Mesh[] = [];

  private readonly sleighGroup = new THREE.Group();
  private readonly sleighGiftGroup = new THREE.Group();
  private readonly sleighGoldGroup = new THREE.Group();
  private readonly sleighWingGroup = new THREE.Group();
  private readonly sleighRoyalAura = new THREE.Group();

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

  // V2 双实体 3D 升级台 + C 位冠军展台
  private readonly snowballStationGroup = new THREE.Group();
  private readonly snowballStationIcon = new THREE.Group();
  private readonly snowballStationRing: THREE.Mesh;
  private readonly snowballReadyArrow: THREE.Mesh;
  private readonly snowballStationSign: ReturnType<typeof createTextBoard>;

  private readonly treeStationGroup = new THREE.Group();
  private readonly treeStationIcon = new THREE.Group();
  private readonly treeStationRing: THREE.Mesh;
  private readonly treeReadyArrow: THREE.Mesh;
  private readonly treeStationSign: ReturnType<typeof createTextBoard>;

  private readonly championGroup = new THREE.Group();
  private readonly championAnchor = new THREE.Group();
  private readonly championRing: THREE.Mesh;
  private readonly championBeam: THREE.Mesh;
  private readonly championSign: ReturnType<typeof createTextBoard>;
  private championPetMesh: THREE.Object3D | null = null;
  private championPetData: OwnedPet | null = null;
  private championBeamAnimated = false;
  private championSignature = '';
  private neighborChampionSignature = '';

  // V2 5 档荣耀阶梯 0-GC 显隐进化组
  private readonly tier1Group = new THREE.Group();
  private readonly tier2Group = new THREE.Group();
  private readonly tier3Group = new THREE.Group();
  private readonly tier4Group = new THREE.Group();
  private readonly tier3HoloRing: THREE.Mesh;
  private readonly tier4SkyCrown: THREE.Group;
  private readonly rebirthSilverRing: THREE.Mesh;

  private readonly signboard: ReturnType<typeof createTextBoard>;
  private readonly holoFrameMesh: THREE.Mesh;

  private elapsed = 0;
  private padHighlighted = false;
  private snowballReady = false;
  private treeReady = false;
  private sleighAnimTimer = 0;
  private sleighDispatching = false;
  private currentTreeLevel = 1;
  private currentRebirth = 0;
  private currentPrestigeTier: PrestigeTier = 0;
  private hasStarterStar = false;
  private signboardBaseY = 7.4;

  constructor(worldId: PlayableWorldId, plot: BasePlotLayout) {
    this.worldId = worldId;
    this.plot = plot;
    this.root.name = `base_plot_${worldId}_${plot.slotIndex}`;
    this.root.position.set(plot.origin.x, plot.origin.y, plot.origin.z);
    this.root.rotation.y = plot.facingAngleY;

    // 1. V2 开放式 0.22m 低矮发光嵌入基地平台（彻底取消三面木栅栏切割感）
    const floorColor =
      worldId === 'w1'
        ? '#e2e8f0'
        : worldId === 'w2'
          ? '#fde68a'
          : worldId === 'w3'
            ? '#312e81'
            : '#7f1d1d';
    const trimColor =
      worldId === 'w1'
        ? '#38bdf8'
        : worldId === 'w2'
          ? '#f59e0b'
          : worldId === 'w3'
            ? '#22d3ee'
            : '#facc15';

    const yardFloor = new THREE.Mesh(
      new THREE.BoxGeometry(28, 0.22, 32),
      new THREE.MeshStandardMaterial({
        map: getBaseYardTexture(worldId),
        color: '#ffffff',
        roughness: 0.65,
      })
    );
    yardFloor.position.set(0, 0.11, -3);
    yardFloor.receiveShadow = true;
    this.root.add(yardFloor);

    // 入口积雪迎宾木栈道台阶（z = -19.5）
    const woodMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 });
    const frostMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.68 });
    for (let s = 0; s < 3; s++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.14, 0.8), woodMat);
      plank.position.set(0, 0.12 - s * 0.03, -19.3 - s * 0.85);
      plank.receiveShadow = true;
      this.root.add(plank);
    }
    for (const side of [-1, 1] as const) {
      const snowEdge = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 2.7), frostMat);
      snowEdge.position.set(side * 4.7, 0.14, -20.1);
      this.root.add(snowEdge);
    }

    const trimMat = new THREE.MeshStandardMaterial({
      color: trimColor,
      emissive: trimColor,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 32.4), trimMat);
    trimL.position.set(-14.1, 0.12, -3);
    const trimR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 32.4), trimMat);
    trimR.position.set(14.1, 0.12, -3);
    const trimBack = new THREE.Mesh(new THREE.BoxGeometry(28.6, 0.18, 0.45), trimMat);
    trimBack.position.set(0, 0.12, 13.1);
    const trimFront = new THREE.Mesh(new THREE.BoxGeometry(28.6, 0.14, 0.45), trimMat);
    trimFront.position.set(0, 0.1, -19.1);
    this.root.add(trimL, trimR, trimBack, trimFront);

    // 4 角矮圣诞光柱（开放不挡路）
    const bollardLampMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.2,
    });
    for (const [bx, bz] of [
      [-13.8, -18.8],
      [13.8, -18.8],
      [-13.8, 12.8],
      [13.8, 12.8],
    ] as const) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.3, 8), trimMat);
      post.position.set(bx, 0.65, bz);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), bollardLampMat);
      orb.position.set(bx, 1.4, bz);
      this.root.add(post, orb);
    }

    // 2. 主题木屋 / 海岛小屋 / 赛博舱（后方中央）
    this.buildThemedCabin(worldId);

    // 3. 发光皮纳塔圆盘（pinataPadOffset）
    const padGroup = new THREE.Group();
    padGroup.position.set(
      plot.pinataPadOffset.x,
      plot.pinataPadOffset.y + 0.3,
      plot.pinataPadOffset.z
    );
    const padBase = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.85, 0.36, 24),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28 })
    );
    const padCandyTrim = new THREE.Mesh(
      new THREE.TorusGeometry(4.62, 0.16, 8, 28),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.2 })
    );
    padCandyTrim.rotation.x = Math.PI / 2;
    padCandyTrim.position.y = -0.06;
    const padInnerMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    this.padInner = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 0.42, 24), padInnerMat);
    const padRingMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    this.padRing = new THREE.Mesh(new THREE.TorusGeometry(4.35, 0.18, 8, 32), padRingMat);
    this.padRing.rotation.x = Math.PI / 2;
    this.padRing.position.y = 0.24;
    padGroup.add(padBase, padCandyTrim, this.padInner, this.padRing);
    this.root.add(padGroup);

    // 4. 6–12 格发光宠物展台（左右双排布置，支持最多 12 只同时炫耀）
    const pedPositions: Array<[number, number]> = [
      [-10.5, -9],
      [-10.5, -4],
      [-10.5, 1],
      [10.5, -9],
      [10.5, -4],
      [10.5, 1],
      [-6.8, 1.5],
      [-3.4, 1.5],
      [0, 1.5],
      [3.4, 1.5],
      [6.8, 1.5],
      [0, -4.5],
    ];
    const pedMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28 });
    const pedCandyCollarMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.2,
      roughness: 0.3,
    });
    const glowDiscMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#38bdf8',
      emissiveIntensity: 0.7,
      roughness: 0.25,
    });

    for (let i = 0; i < 12; i++) {
      const [px, pz] = pedPositions[i]!;
      const ped = new THREE.Group();
      ped.position.set(px, 0.4, pz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.45, 12), pedMat);
      base.position.y = 0.22;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.08, 6, 16), pedCandyCollarMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.1;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.1, 12), glowDiscMat);
      top.position.y = 0.46;
      const anchor = new THREE.Group();
      anchor.position.y = 0.52;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.96, 7.5, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#a855f7',
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      beam.position.y = 0.52 + 3.75;
      beam.visible = false;
      const baseShadow = createContactShadow(1.5, -0.16);
      const topShadow = createContactShadow(0.85, 0.525);
      ped.add(baseShadow, base, collar, top, topShadow, anchor, beam);
      ped.visible = i < 6; // 默认先亮起 6 格，解锁更多槽位自动亮起至 12 格
      this.root.add(ped);
      this.pedestals.push(ped);
      this.pedestalAnchors.push(anchor);
      this.pedestalBeams.push(beam);
      this.pedestalBeamAnimated.push(false);
    }

    // 5. 动态拔节圣诞树（treeOffset 略向内收拢，确保桌面端与手机竖屏都完整可见不切边）
    const treeX = plot.treeOffset.x * 0.68;
    const treeZ = plot.treeOffset.z - 1.6;
    this.treeGroup.position.set(treeX, 0.4, treeZ);
    const { starMesh } = this.buildXmasTree();
    this.treeStarMesh = starMesh;
    this.root.add(this.treeGroup);

    // 6. 门口圣诞驯鹿雪橇（sleighOffset）
    this.sleighGroup.position.set(plot.sleighOffset.x, 0.4, plot.sleighOffset.z);
    this.buildReindeerSleigh();
    this.root.add(this.sleighGroup);

    // 7. 离线巨型黄金雪球皮纳塔（offlineBallOffset）
    this.offlineBallGroup.position.set(
      plot.offlineBallOffset.x,
      0.4,
      plot.offlineBallOffset.z
    );
    const { ballMesh, sign } = this.buildOfflineGoldenPinata();
    this.offlineBallMesh = ballMesh;
    this.offlineSign = sign;
    this.offlineBallGroup.visible = false;
    this.root.add(this.offlineBallGroup);

    // 8. 空缺 / 跨岛全息门牌（悬停在圣诞树树尖上方并内收，保证竖屏不切左边界且不遮挡角色）
    this.signboard = createTextBoard(512, 160, 4.0, 1.28);
    this.signboardBaseY = 7.1;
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
    this.holoFrameMesh = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.48, 0.22), holoMat);
    this.holoFrameMesh.position.set(treeX, this.signboardBaseY, treeZ);
    this.holoFrameMesh.visible = false;
    this.root.add(this.holoFrameMesh);

    // 9. V2 左右双实体 3D 升级台（雪球强化台 / 圣诞树转生台）+ C 位冠军展台
    const snowStationBuilt = this.buildSnowballUpgradeStation();
    this.snowballStationRing = snowStationBuilt.ring;
    this.snowballReadyArrow = snowStationBuilt.arrow;
    this.snowballStationSign = snowStationBuilt.sign;
    this.snowballStationGroup.position.set(
      plot.snowballStationOffset.x,
      plot.snowballStationOffset.y,
      plot.snowballStationOffset.z
    );
    this.root.add(this.snowballStationGroup);

    const treeStationBuilt = this.buildTreeUpgradeStation();
    this.treeStationRing = treeStationBuilt.ring;
    this.treeReadyArrow = treeStationBuilt.arrow;
    this.treeStationSign = treeStationBuilt.sign;
    this.treeStationGroup.position.set(
      plot.treeStationOffset.x,
      plot.treeStationOffset.y,
      plot.treeStationOffset.z
    );
    this.root.add(this.treeStationGroup);

    const champBuilt = this.buildChampionPedestal();
    this.championRing = champBuilt.ring;
    this.championBeam = champBuilt.beam;
    this.championSign = champBuilt.sign;
    this.rebirthSilverRing = champBuilt.rebirthSilverRing;
    this.championGroup.position.set(
      plot.championOffset.x,
      plot.championOffset.y,
      plot.championOffset.z
    );
    this.root.add(this.championGroup);

    // 10. V2 5 档圣诞荣耀阶梯（0-GC 预建显隐切换组）
    const prestigeBuilt = this.buildPrestigeEvolutions();
    this.tier3HoloRing = prestigeBuilt.tier3HoloRing;
    this.tier4SkyCrown = prestigeBuilt.tier4SkyCrown;

    // 全部子部件初始化完毕后再同步初始树高、荣耀形态与牌匾悬停高度
    this.setPrestigeTier(0, 0);
    this.setTreeLevel(1, 0, false);

    // 11. 0-GC 地面软接触阴影与 3D 射线点击 userData 绑定
    this.treeGroup.add(createContactShadow(3.1, -0.16));
    this.sleighGroup.add(createContactShadow(3.0, -0.16));
    this.championGroup.add(createContactShadow(3.3, -0.16));
    this.championGroup.add(createContactShadow(1.45, 0.745));

    tagObjectInteractive(this.root, {
      interactiveKind: 'neighbor_base',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.snowballStationGroup, {
      interactiveKind: 'upgrade_station',
      tab: 'snowball',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.treeStationGroup, {
      interactiveKind: 'upgrade_station',
      tab: 'tree',
      slotIndex: plot.slotIndex,
    });
    tagObjectInteractive(this.offlineBallGroup, {
      interactiveKind: 'offline_pinata',
      slotIndex: plot.slotIndex,
    });
  }

  // --------------------------------------------------------------------------
  // 公共刷新接口
  // --------------------------------------------------------------------------

  public setPadHighlight(active: boolean): void {
    this.padHighlighted = active;
  }

  public setPrestigeTier(tier: PrestigeTier, rebirthCount = this.currentRebirth): void {
    this.currentPrestigeTier = tier;
    this.currentRebirth = rebirthCount;

    this.tier1Group.visible = tier >= 1;
    this.tier2Group.visible = tier >= 2;
    this.tier3Group.visible = tier >= 3;
    this.tier4Group.visible = tier >= 4;

    this.sleighGoldGroup.visible = tier >= 2;
    this.sleighWingGroup.visible = tier >= 3;
    this.sleighRoyalAura.visible = tier >= 4;

    this.rebirthSilverRing.visible = rebirthCount >= 1;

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
    } else if (rebirthCount >= 1) {
      ringMat.color.set('#e2e8f0');
      ringMat.emissive.set('#38bdf8');
    } else {
      ringMat.color.set('#94a3b8');
      ringMat.emissive.set('#38bdf8');
    }

    // 荣耀档位变化时同步刷新冠军展台宠物缩放
    if (this.championPetData) {
      this.refreshChampionMeshScale();
    }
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
      this.championSign.updateText('🏆 冠军巨兽展台', '抓获首只萌宠自动登台', '#facc15', false);
      return;
    }

    const sp = getPetSpecies(pet.speciesId);
    this.championBeamAnimated = applyRarityBeamVisual(
      this.championBeam,
      sp.rarity,
      pet.mutation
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

    const starStr = pet.star > 0 ? ` ${'★'.repeat(pet.star)}` : '';
    const tierBadge = this.currentPrestigeTier >= 1 ? ` · ${scaleMult.toFixed(1)}x` : '';
    this.championSign.updateText(
      `🏆 ${sp.displayName}${starStr}`,
      `冠军展台${tierBadge} (${pet.sizeTier})`,
      '#fde047',
      false
    );
  }

  public updateUpgradeStations(
    snowballLabel: string,
    snowballReady: boolean,
    treeLabel: string,
    treeReady: boolean
  ): void {
    this.snowballReady = snowballReady;
    this.treeReady = treeReady;
    this.snowballReadyArrow.visible = snowballReady;
    this.treeReadyArrow.visible = treeReady;

    this.snowballStationSign.updateText(
      '❄️ 雪球强化台',
      snowballLabel,
      snowballReady ? '#4ade80' : '#38bdf8',
      false
    );
    this.treeStationSign.updateText(
      '🎄 圣诞树 / 转生台',
      treeLabel,
      treeReady ? '#facc15' : '#4ade80',
      false
    );
  }

  private toWorldPosition(offset: { x: number; y: number; z: number }): THREE.Vector3 {
    return new THREE.Vector3(offset.x, offset.y, offset.z)
      .applyAxisAngle(UP_AXIS, this.plot.facingAngleY)
      .add(new THREE.Vector3(this.plot.origin.x, this.plot.origin.y, this.plot.origin.z));
  }

  public getInteractiveStationWorldPositions(): BaseInteractiveStationPositions {
    return {
      snowballStation: this.toWorldPosition(this.plot.snowballStationOffset),
      treeStation: this.toWorldPosition(this.plot.treeStationOffset),
      championPedestal: this.toWorldPosition(this.plot.championOffset),
      pinataPad: this.toWorldPosition(this.plot.pinataPadOffset),
    };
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

  public setTreeLevel(level: number, rebirthCount = 0, hasStarterStar = false): void {
    this.currentTreeLevel = Math.max(1, level);
    this.currentRebirth = rebirthCount;
    this.hasStarterStar = hasStarterStar;

    const targetMeters = getTreeHeightMeters(this.currentTreeLevel);
    // 基础树高约 3.5m，随等级按比例物理拔节长高（最高 25m+ 参天大树）
    const heightScale = targetMeters / 3.5;
    const widthScale = 1 + (heightScale - 1) * 0.42;
    this.treeBodyGroup.scale.set(widthScale, heightScale, widthScale);

    // 牌匾始终悬停在树顶星上方，避免遮挡地面角色/雪球
    this.signboardBaseY = Math.max(7.2, 4.8 * heightScale + 2.4);
    if (this.signboard?.sprite) {
      this.signboard.sprite.position.y = this.signboardBaseY;
    }
    if (this.holoFrameMesh) {
      this.holoFrameMesh.position.y = this.signboardBaseY;
    }

    if (!this.treeStarMesh) return;
    const starMat = this.treeStarMesh.material as THREE.MeshStandardMaterial;
    if (rebirthCount > 0) {
      starMat.color.set('#e879f9');
      starMat.emissive.set('#c084fc');
      starMat.emissiveIntensity = 1.6;
    } else if (hasStarterStar) {
      starMat.color.set('#fde047');
      starMat.emissive.set('#f59e0b');
      starMat.emissiveIntensity = 1.45;
    } else {
      starMat.color.set('#facc15');
      starMat.emissive.set('#eab308');
      starMat.emissiveIntensity = 0.9;
    }
  }

  public setEquippedPets(equippedPets: OwnedPet[], maxSlots: number): void {
    const visiblePedCount = Math.min(12, Math.max(6, maxSlots));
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

    for (const anchor of this.pedestalAnchors) {
      anchor.clear();
    }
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
          pet.mutation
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

  /**
   * 6 人神兽炫耀大道专用：渲染邻居展台阵容（支持 6~12 只大号神兽 + 自动点亮稀有度通天光柱 + 冠军展台联动）
   */
  public setNeighborShowcasePets(showcasePets: NeighborShowcasePet[]): void {
    const visiblePedCount = Math.max(6, Math.min(this.pedestals.length, showcasePets.length));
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

      for (const anchor of this.pedestalAnchors) {
        anchor.clear();
      }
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
            pet.mutation
          );
        }

        const mesh = createPetMeshById(pet.speciesId, {
          mutation: pet.mutation,
          sizeTier: pet.sizeTier,
          scaleMultiplier: 1.25,
        });
        tagObjectInteractive(mesh, {
          interactiveKind: 'neighbor_base',
          slotIndex: this.plot.slotIndex,
        });
        anchor.add(mesh);
        this.activePetMeshes.push(mesh);
      }
    }

    // 若未单独通过 setChampionPet 指定本地冠军宠，自动将最强邻居神兽放上 C 位冠军展台
    if (!this.championPetData) {
      if (showcasePets.length === 0) {
        if (this.neighborChampionSignature !== '') {
          this.neighborChampionSignature = '';
          this.championSignature = '';
          this.championAnchor.clear();
          this.championPetMesh = null;
          this.championBeam.visible = false;
          this.championBeamAnimated = false;
          this.championSign.updateText('🏆 冠军巨兽展台', '等待神兽登台展示', '#facc15', false);
        }
        return;
      }

      let best = showcasePets[0]!;
      for (let i = 1; i < showcasePets.length; i++) {
        if (showcasePets[i]!.coinsPerSec > best.coinsPerSec) {
          best = showcasePets[i]!;
        }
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
        best.mutation
      );

      const starStr = best.star > 0 ? ` ${'★'.repeat(best.star)}` : '';
      this.championSign.updateText(
        `🏆 ${sp.displayName}${starStr}`,
        `大道霸主 · ${scaleMult.toFixed(1)}x (${best.sizeTier})`,
        '#fde047',
        false
      );
    }
  }

  public setSleighState(pendingGifts: number, isDispatching: boolean): void {
    const giftMeshes = this.sleighGiftGroup.children;
    const activeGifts = Math.min(giftMeshes.length, Math.ceil(pendingGifts / 2));
    for (let i = 0; i < giftMeshes.length; i++) {
      giftMeshes[i]!.visible = i < activeGifts;
    }
    if (isDispatching && !this.sleighDispatching) {
      this.sleighDispatching = true;
      this.sleighAnimTimer = 0;
    }
  }

  public triggerSleighDispatch(): void {
    this.sleighDispatching = true;
    this.sleighAnimTimer = 0;
  }

  public setOfflinePinata(coins: number, diameter: number): void {
    const active = coins > 0 && diameter > 0;
    this.offlineBallGroup.visible = active;
    if (!active) return;

    const radius = THREE.MathUtils.clamp(diameter * 0.5, 1.5, 4.5);
    this.offlineBallMesh.scale.setScalar(radius);
    this.offlineBallMesh.position.y = radius;
    this.offlineSign.sprite.position.y = radius * 2 + 2.2;
    this.offlineSign.updateText(
      `🎁 离线黄金大雪球 (${diameter.toFixed(1)}m)`,
      `点击踢爆领 +${Math.round(coins).toLocaleString()} 金币!`,
      '#facc15',
      false
    );
  }

  public setSignboard(opts: BaseSignboardOptions): void {
    const worldLabels: Record<WorldId, string> = {
      w1: 'W1 北极',
      w2: 'W2 海岛',
      w3: 'W3 宇宙',
      w4: 'W4 跨年城',
      plaza: '中央广场',
    };
    const isHere = opts.currentWorld === this.worldId;
    if (!isHere) {
      this.holoFrameMesh.visible = true;
      this.signboard.updateText(
        `${opts.ownerName} 的基地`,
        `⚡ 主人正在 ${worldLabels[opts.currentWorld]} 激战（实景挂机中）`,
        '#38bdf8',
        true
      );
    } else {
      this.holoFrameMesh.visible = false;
      const prefix = opts.isTopGifter ? '👑 ' : opts.isLocalPlayer ? '⭐ ' : '';
      const accent = opts.isTopGifter
        ? '#facc15'
        : opts.isLocalPlayer
          ? '#4ade80'
          : '#fb923c';
      this.signboard.updateText(
        `${prefix}${opts.ownerName}`,
        `🎄 圣诞树 Lv.${opts.treeLevel} (${getTreeHeightMeters(opts.treeLevel)}m)`,
        accent,
        false
      );
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;

    // 圆盘呼吸旋转
    this.padRing.rotation.z += dt * (this.padHighlighted ? 2.8 : 0.9);
    const padMat = this.padInner.material as THREE.MeshStandardMaterial;
    padMat.emissiveIntensity = this.padHighlighted
      ? 1.35 + Math.sin(this.elapsed * 8) * 0.45
      : 0.75 + Math.sin(this.elapsed * 3) * 0.15;

    // 圣诞树彩灯闪烁 + 树顶星自转
    this.treeStarMesh.rotation.y += dt * 1.4;
    for (let i = 0; i < this.treeBulbs.length; i++) {
      const mat = this.treeBulbs[i]!.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.5 + 0.9 * Math.max(0, Math.sin(this.elapsed * 5 + i * 0.7));
    }

    // 展台宠物 & 冠军神兽开心弹跳 + 稀有度光柱流光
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

    // 左右双升级台图标自转 & 可升级箭头弹跳
    this.snowballStationIcon.rotation.y += dt * 1.4;
    this.treeStationIcon.rotation.y -= dt * 1.3;
    this.snowballStationRing.rotation.z += dt * (this.snowballReady ? 2.6 : 0.7);
    this.treeStationRing.rotation.z -= dt * (this.treeReady ? 2.6 : 0.7);
    if (this.snowballReadyArrow.visible) {
      this.snowballReadyArrow.position.y = 3.2 + Math.abs(Math.sin(this.elapsed * 5)) * 0.45;
    }
    if (this.treeReadyArrow.visible) {
      this.treeReadyArrow.position.y = 3.2 + Math.abs(Math.sin(this.elapsed * 5 + 1.2)) * 0.45;
    }

    // 荣耀阶梯光环/天空皇冠动态旋转
    if (this.tier3Group.visible) {
      this.tier3HoloRing.rotation.z += dt * 1.2;
    }
    if (this.tier4Group.visible) {
      this.tier4SkyCrown.rotation.y += dt * 0.9;
      this.tier4SkyCrown.position.y = Math.max(9.6, this.signboardBaseY + 2.1) + Math.sin(this.elapsed * 2.2) * 0.3;
    }

    // 雪橇发车动画（前冲飞出再平稳返回）
    if (this.sleighDispatching) {
      this.sleighAnimTimer += dt;
      const duration = 2.2;
      if (this.sleighAnimTimer >= duration) {
        this.sleighDispatching = false;
        this.sleighGroup.position.set(this.plot.sleighOffset.x, 0.4, this.plot.sleighOffset.z);
        this.sleighGroup.rotation.x = 0;
      } else {
        const p = this.sleighAnimTimer / duration;
        const arc = Math.sin(p * Math.PI);
        this.sleighGroup.position.z = this.plot.sleighOffset.z - arc * 16;
        this.sleighGroup.position.y = 0.4 + Math.sin(p * Math.PI * 2) * 1.2 + arc * 1.6;
        this.sleighGroup.rotation.x = Math.cos(p * Math.PI) * 0.15;
      }
    }

    // 离线巨型黄金雪球轻微上下弹跳
    if (this.offlineBallGroup.visible) {
      this.offlineBallMesh.rotation.y += dt * 0.7;
      this.offlineBallGroup.position.y = 0.4 + Math.abs(Math.sin(this.elapsed * 3)) * 0.35;
    }

    // 跨岛全息边框呼吸
    if (this.holoFrameMesh.visible) {
      this.holoFrameMesh.position.y = this.signboardBaseY + Math.sin(this.elapsed * 2.5) * 0.2;
    }
  }

  // --------------------------------------------------------------------------
  // 内部构建子结构
  // --------------------------------------------------------------------------

  private buildThemedCabin(worldId: PlayableWorldId): void {
    const cabin = new THREE.Group();
    // 移至底座左侧圣诞树外侧偏前位置 (-14.2, 0.4, 2.0) 并缩为 0.56，彻底让开左下角摇杆象限
    cabin.position.set(-14.2, 0.4, 2.0);
    cabin.scale.setScalar(0.56);

    if (worldId === 'w1') {
      const logMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.7 });
      const roofMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
      const brickMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.75 });
      const winMat = new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 1.1,
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(10, 5.2, 6.4), logMat);
      body.position.y = 2.6;
      body.castShadow = true;

      const roof = new THREE.Mesh(new THREE.ConeGeometry(7.8, 3.6, 4), roofMat);
      roof.position.y = 6.9;
      roof.rotation.y = Math.PI / 4;

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.4, 1.4), brickMat);
      chimney.position.set(3.2, 6.8, 1.2);

      const door = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.1, 0.3), brickMat);
      door.position.set(0, 1.55, -3.25);

      const winL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.25), winMat);
      winL.position.set(-2.8, 3.0, -3.25);
      const winR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.25), winMat);
      winR.position.set(2.8, 3.0, -3.25);

      // 圣诞花环 + 门廊礼盒 + 烟囱白雪球烟
      const hollyMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.55 });
      const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.18, 6, 14), hollyMat);
      wreath.position.set(0, 3.7, -3.35);
      const wreathBow = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.22), brickMat);
      wreathBow.position.set(0, 4.3, -3.45);
      const porchGift = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 1.0, 1.1),
        new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 })
      );
      porchGift.position.set(2.4, 0.5, -3.8);
      const puff1 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), roofMat);
      puff1.position.set(3.2, 9.2, 1.2);
      const puff2 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), roofMat);
      puff2.position.set(3.5, 10.2, 1.4);

      cabin.add(body, roof, chimney, door, winL, winR, wreath, wreathBow, porchGift, puff1, puff2);
    } else if (worldId === 'w2') {
      const bambooMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.7 });
      const thatchMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.8 });
      const neonMat = new THREE.MeshStandardMaterial({
        color: '#2dd4bf',
        emissive: '#14b8a6',
        emissiveIntensity: 0.8,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.6, 6), bambooMat);
      body.position.y = 2.3;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(7.6, 3.4, 6), thatchMat);
      roof.position.y = 6.3;
      const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.1, 0.35), neonMat);
      sign.position.set(0, 4.4, -3.1);
      cabin.add(body, roof, sign);
    } else if (worldId === 'w3') {
      const podMat = new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.35, metalness: 0.4 });
      const neonMat = new THREE.MeshStandardMaterial({
        color: '#e879f9',
        emissive: '#c084fc',
        emissiveIntensity: 1.2,
      });
      const cyanMat = new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: '#06b6d4',
        emissiveIntensity: 1.1,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(10, 5.2, 6), podMat);
      body.position.y = 2.6;
      const dome = new THREE.Mesh(new THREE.OctahedronGeometry(3.4, 0), neonMat);
      dome.position.y = 6.8;
      const gate = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.28, 8, 20, Math.PI), cyanMat);
      gate.position.set(0, 0.4, -3.2);
      cabin.add(body, dome, gate);
    } else {
      // W4 红金跨年烟花楼阁（飞檐金顶 + 门前红灯笼）
      const redWallMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.5 });
      const goldRoofMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#d97706',
        emissiveIntensity: 0.35,
        metalness: 0.72,
        roughness: 0.22,
      });
      const lanternMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#f97316',
        emissiveIntensity: 1.3,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(10.2, 4.8, 6.2), redWallMat);
      body.position.y = 2.4;
      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(8.2, 2.4, 4), goldRoofMat);
      roof1.position.y = 5.9;
      roof1.rotation.y = Math.PI / 4;
      const roof2 = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.2, 4), goldRoofMat);
      roof2.position.y = 7.8;
      roof2.rotation.y = Math.PI / 4;
      const ingot = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), goldRoofMat);
      ingot.position.y = 9.4;
      for (const s of [-1, 1] as const) {
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), lanternMat);
        lan.position.set(s * 3.8, 3.8, -3.4);
        cabin.add(lan);
      }
      cabin.add(body, roof1, roof2, ingot);
    }

    this.root.add(cabin);
  }

  private buildXmasTree(): { starMesh: THREE.Mesh } {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.65 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });

    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.35, 0.8, 10),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 })
    );
    pot.position.y = 0.4;
    this.treeGroup.add(pot);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 1.4, 8), trunkMat);
    trunk.position.y = 1.1;
    this.treeBodyGroup.add(trunk);

    const tiers: Array<{ r: number; h: number; y: number }> = [
      { r: 2.3, h: 1.7, y: 1.9 },
      { r: 1.8, h: 1.5, y: 2.75 },
      { r: 1.3, h: 1.3, y: 3.55 },
    ];
    const bulbColors = ['#ef4444', '#facc15', '#38bdf8', '#e879f9', '#4ade80'];

    tiers.forEach((tier, tIdx) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 8), leafMat);
      cone.position.y = tier.y;
      cone.castShadow = true;
      this.treeBodyGroup.add(cone);

      const snow = new THREE.Mesh(new THREE.ConeGeometry(tier.r * 0.55, tier.h * 0.36, 8), snowCapMat);
      snow.position.y = tier.y + tier.h * 0.33;
      this.treeBodyGroup.add(snow);

      const bulbCount = 6 - tIdx;
      for (let b = 0; b < bulbCount; b++) {
        const ang = (b / bulbCount) * Math.PI * 2 + tIdx * 0.5;
        const col = bulbColors[(b + tIdx) % bulbColors.length]!;
        const bMat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 1.0,
        });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), bMat);
        bulb.position.set(
          Math.cos(ang) * tier.r * 0.72,
          tier.y - tier.h * 0.25,
          Math.sin(ang) * tier.r * 0.72
        );
        this.treeBodyGroup.add(bulb);
        this.treeBulbs.push(bulb);
      }
    });

    const starMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#eab308',
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    const starMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), starMat);
    starMesh.position.y = 4.45;
    this.treeBodyGroup.add(starMesh);

    this.treeGroup.add(this.treeBodyGroup);
    return { starMesh };
  }

  private buildReindeerSleigh(): void {
    const redMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      emissive: '#991b1b',
      emissiveIntensity: 0.15,
      roughness: 0.32,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.25,
      metalness: 0.78,
      roughness: 0.22,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
    const brownMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.65 });

    // 弯翘红雪橇车厢（底座 + 左右弧形挡板 + 后靠背 + 金色滚边）
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.36, 3.4), redMat);
    deck.position.set(0, 0.48, 0);
    const backRest = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.15, 0.32), redMat);
    backRest.position.set(0, 1.05, 1.55);
    backRest.rotation.x = 0.18;
    const frontDash = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.78, 0.3), redMat);
    frontDash.position.set(0, 0.85, -1.62);
    frontDash.rotation.x = -0.35;
    const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.16, 3.55), goldMat);
    goldTrim.position.set(0, 0.92, 0);
    this.sleighGroup.add(deck, backRest, frontDash, goldTrim);

    for (const s of [-1, 1] as const) {
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 3.3), redMat);
      sidePanel.position.set(s * 1.1, 0.82, 0);
      // 弯翘金色雪橇滑板（长滑板 + 前弯翘圆弧卷头）
      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 4.1), goldMat);
      runner.position.set(s * 0.98, 0.12, -0.1);
      const curlTip = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.08, 6, 12, Math.PI * 1.15),
        goldMat
      );
      curlTip.position.set(s * 0.98, 0.52, -2.05);
      curlTip.rotation.y = Math.PI / 2;
      const strutF = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 6), goldMat);
      strutF.position.set(s * 0.98, 0.32, -1.1);
      const strutB = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 6), goldMat);
      strutB.position.set(s * 0.98, 0.32, 1.1);
      // 金色缰绳连到驯鹿
      const rein = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 5), goldMat);
      rein.position.set(s * 0.48, 0.92, -2.35);
      rein.rotation.x = Math.PI / 2;
      this.sleighGroup.add(sidePanel, runner, curlTip, strutF, strutB, rein);
    }

    // 满车缤纷闪亮圣诞礼盒堆（最高 7 盒）
    const giftColors = ['#38bdf8', '#4ade80', '#facc15', '#e879f9', '#fb7185', '#fb923c', '#a855f7'];
    for (let i = 0; i < 7; i++) {
      const boxWrap = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.62, 0.68),
        new THREE.MeshStandardMaterial({ color: giftColors[i % giftColors.length]!, roughness: 0.35 })
      );
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.65, 0.16), goldMat);
      boxWrap.add(box, rib);
      boxWrap.position.set(
        ((i % 2) - 0.5) * 0.72,
        0.95 + Math.floor(i / 2) * 0.52,
        0.75 - (i % 3) * 0.55
      );
      boxWrap.rotation.y = i * 0.35;
      boxWrap.visible = false;
      this.sleighGiftGroup.add(boxWrap);
    }
    this.sleighGroup.add(this.sleighGiftGroup);

    // 发光鹿角 + 超亮红鼻拉车驯鹿
    const deer = new THREE.Group();
    deer.position.set(0, 0, -3.35);
    const dBody = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.68, 1.4), brownMat);
    dBody.position.y = 0.75;
    const dSaddle = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.55), redMat);
    dSaddle.position.set(0, 1.08, 0);
    const dHead = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.58, 0.68), brownMat);
    dHead.position.set(0, 1.28, -0.58);
    const dNose = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.5 })
    );
    dNose.position.set(0, 1.24, -0.96);
    const antlerMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
    });
    for (const s of [-1, 1] as const) {
      const legF = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.16), brownMat);
      legF.position.set(s * 0.25, 0.24, -0.42);
      const legB = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.16), brownMat);
      legB.position.set(s * 0.25, 0.24, 0.42);
      const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 6), antlerMat);
      antler.position.set(s * 0.2, 1.76, -0.55);
      antler.rotation.z = -s * 0.3;
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), goldMat);
      bell.position.set(0, 0.96, -0.78);
      deer.add(legF, legB, antler, bell);
    }
    const dTail = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 6), whiteMat);
    dTail.position.set(0, 0.88, 0.72);
    deer.add(dBody, dSaddle, dHead, dNose, dTail);
    this.sleighGroup.add(deer);

    // V2 Tier 2: 鎏金雪橇金边包裹与前灯笼
    const sleighGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.26, 3.62), goldMat);
    sleighGoldTrim.position.set(0, 0.56, 0);
    for (const s of [-1, 1] as const) {
      const lan = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 6),
        new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 1.5 })
      );
      lan.position.set(s * 1.15, 1.32, -1.55);
      this.sleighGoldGroup.add(lan);
    }
    this.sleighGoldGroup.add(sleighGoldTrim);
    this.sleighGoldGroup.visible = false;
    this.sleighGroup.add(this.sleighGoldGroup);

    // V2 Tier 3: 黄金飞翼 + 第二只护驾驯鹿
    const wingMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#a855f7',
      emissiveIntensity: 1.1,
    });
    for (const s of [-1, 1] as const) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.9), wingMat);
      wing.position.set(s * 1.65, 1.05, 0.2);
      wing.rotation.z = s * 0.35;
      this.sleighWingGroup.add(wing);
    }
    const wingDeer = deer.clone();
    wingDeer.position.set(1.35, 0, -3.55);
    this.sleighWingGroup.add(wingDeer);
    this.sleighWingGroup.visible = false;
    this.sleighGroup.add(this.sleighWingGroup);

    // V2 Tier 4: 皇家神鹿光环
    const royalHalo = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.12, 6, 24),
      new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#facc15', emissiveIntensity: 1.4 })
    );
    royalHalo.rotation.x = Math.PI / 2;
    royalHalo.position.y = 0.16;
    this.sleighRoyalAura.add(royalHalo);
    this.sleighRoyalAura.visible = false;
    this.sleighGroup.add(this.sleighRoyalAura);
  }

  private buildSnowballUpgradeStation(): {
    ring: THREE.Mesh;
    arrow: THREE.Mesh;
    sign: ReturnType<typeof createTextBoard>;
  } {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.6, 0.3, 18),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28 })
    );
    pad.position.y = 0.15;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.45, 0.14, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 1.1 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.32;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 1.0, 1.1, 10),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.3 })
    );
    pedestal.position.y = 0.7;

    const miniBall = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.68, 1),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#bae6fd', emissiveIntensity: 0.35 })
    );
    miniBall.position.y = 1.95;
    this.snowballStationIcon.add(miniBall);

    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.85, 6),
      new THREE.MeshStandardMaterial({ color: '#4ade80', emissive: '#22c55e', emissiveIntensity: 1.4 })
    );
    arrow.position.y = 3.2;
    arrow.visible = false;

    const sign = createTextBoard(440, 140, 4.4, 1.4);
    sign.sprite.position.set(0, 4.5, 0);
    sign.updateText('❄️ 雪球强化台', '靠近/点击强化滚球', '#38bdf8', false);

    this.snowballStationGroup.add(pad, ring, pedestal, this.snowballStationIcon, arrow, sign.sprite);
    return { ring, arrow, sign };
  }

  private buildTreeUpgradeStation(): {
    ring: THREE.Mesh;
    arrow: THREE.Mesh;
    sign: ReturnType<typeof createTextBoard>;
  } {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.6, 0.3, 18),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28 })
    );
    pad.position.y = 0.15;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.45, 0.14, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#4ade80', emissive: '#22c55e', emissiveIntensity: 1.05 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.32;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 1.0, 1.1, 10),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.42 })
    );
    pedestal.position.y = 0.7;

    const miniTree = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 1.25, 7),
      new THREE.MeshStandardMaterial({ color: '#16a34a', emissive: '#15803d', emissiveIntensity: 0.3 })
    );
    miniTree.position.y = 1.9;
    const miniStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.3 })
    );
    miniStar.position.y = 2.68;
    this.treeStationIcon.add(miniTree, miniStar);

    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.85, 6),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.4 })
    );
    arrow.position.y = 3.2;
    arrow.visible = false;

    const sign = createTextBoard(440, 140, 4.4, 1.4);
    sign.sprite.position.set(0, 4.5, 0);
    sign.updateText('🎄 圣诞树 / 转生台', '靠近/点击升级或转生', '#4ade80', false);

    this.treeStationGroup.add(pad, ring, pedestal, this.treeStationIcon, arrow, sign.sprite);
    return { ring, arrow, sign };
  }

  private buildChampionPedestal(): {
    ring: THREE.Mesh;
    beam: THREE.Mesh;
    sign: ReturnType<typeof createTextBoard>;
    rebirthSilverRing: THREE.Mesh;
  } {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.1, 0.65, 20),
      new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.28 })
    );
    base.position.y = 0.32;
    const topDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.35, 0.14, 20),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 0.55,
        metalness: 0.7,
        roughness: 0.2,
      })
    );
    topDisc.position.y = 0.66;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.75, 0.15, 8, 32),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.05 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.45;

    const rebirthSilverRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.15, 0.11, 6, 32),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', emissive: '#38bdf8', emissiveIntensity: 1.15 })
    );
    rebirthSilverRing.rotation.x = Math.PI / 2;
    rebirthSilverRing.position.y = 0.25;
    rebirthSilverRing.visible = false;

    this.championAnchor.position.y = 0.74;

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.8, 10.5, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#facc15',
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    beam.position.y = 0.74 + 5.25;
    beam.visible = false;

    const sign = createTextBoard(440, 140, 4.4, 1.4);
    sign.sprite.position.set(0, 4.8, 0);
    sign.updateText('🏆 冠军巨兽展台', '抓获首只萌宠自动登台', '#facc15', false);

    this.championGroup.add(base, topDisc, ring, rebirthSilverRing, beam, this.championAnchor, sign.sprite);
    return { ring, beam, sign, rebirthSilverRing };
  }

  private buildPrestigeEvolutions(): {
    tier3HoloRing: THREE.Mesh;
    tier4SkyCrown: THREE.Group;
  } {
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      metalness: 0.82,
      roughness: 0.2,
    });
    const candyMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.25,
      roughness: 0.4,
    });
    const auroraMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#a855f7',
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.78,
    });

    // Tier 1: 小屋屋顶金边（对齐左侧偏前小屋坐标 (-14.2, 0.4, 2.0) 与 0.56 缩放）+ 门前双金星灯柱
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.32, 6.8), goldMat);
    roofTrim.position.set(-14.2, 0.4 + 5.25 * 0.56, 2.0);
    roofTrim.scale.setScalar(0.56);
    this.tier1Group.add(roofTrim);
    for (const s of [-1, 1] as const) {
      const starPost = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 3.6, 8), goldMat);
      starPost.position.set(s * 5.6, 1.8, -17.5);
      const starTop = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), goldMat);
      starTop.position.set(s * 5.6, 4.1, -17.5);
      this.tier1Group.add(starPost, starTop);
    }
    this.tier1Group.visible = false;
    this.root.add(this.tier1Group);

    // Tier 2: 糖果柱 + 鎏金大理石地台边 + 冠军双侧聚光灯柱
    const goldEdgeF = new THREE.Mesh(new THREE.BoxGeometry(29.2, 0.26, 0.8), goldMat);
    goldEdgeF.position.set(0, 0.16, -19.2);
    this.tier2Group.add(goldEdgeF);
    for (const s of [-1, 1] as const) {
      const candyPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 6.2, 8), candyMat);
      candyPillar.position.set(s * 12.8, 3.1, -16.5);
      const spot = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.2, 8), goldMat);
      spot.position.set(s * 3.8, 1.8, -20.5);
      spot.rotation.z = s * 0.45;
      this.tier2Group.add(candyPillar, spot);
    }
    this.tier2Group.visible = false;
    this.root.add(this.tier2Group);

    // Tier 3: 极光穹顶底座光环 + 旋转极光全息环
    const tier3HoloRing = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.24, 8, 40), auroraMat);
    tier3HoloRing.rotation.x = Math.PI / 2;
    tier3HoloRing.position.set(0, 0.45, -3);
    const domeArch = new THREE.Mesh(new THREE.TorusGeometry(10.5, 0.22, 8, 28, Math.PI), auroraMat);
    domeArch.position.set(0, 0.4, -18.5);
    this.tier3Group.add(tier3HoloRing, domeArch);
    this.tier3Group.visible = false;
    this.root.add(this.tier3Group);

    // Tier 4: 黄金水晶宫殿天幕柱 + 树顶后方精致悬浮神皇冠（收拢尺寸，绝不横切镜头上方 HUD）
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f43f5e',
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.38,
    });
    for (const s of [-1, 1] as const) {
      const skyBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 18, 8), pillarMat);
      skyBeam.position.set(s * 12.8, 9, 4.5);
      this.tier4Group.add(skyBeam);
    }
    const tier4SkyCrown = new THREE.Group();
    tier4SkyCrown.position.set(this.plot.treeOffset.x * 0.68, 9.6, this.plot.treeOffset.z - 1.6);
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.18, 8, 24), goldMat);
    crownRing.rotation.x = Math.PI / 2;
    tier4SkyCrown.add(crownRing);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.15, 5), goldMat);
      spire.position.set(Math.cos(ang) * 1.68, 0.58, Math.sin(ang) * 1.68);
      tier4SkyCrown.add(spire);
    }
    this.tier4Group.add(tier4SkyCrown);
    this.tier4Group.visible = false;
    this.root.add(this.tier4Group);

    return { tier3HoloRing, tier4SkyCrown };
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
      color: '#ef4444',
      emissive: '#b91c1c',
      emissiveIntensity: 0.3,
    });
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.08, 8, 28), ribbonMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.08, 8, 28), ribbonMat);
    r2.rotation.y = Math.PI / 2;
    ballMesh.add(r1, r2);

    const sign = createTextBoard(512, 140, 10, 2.8);
    sign.sprite.position.set(0, 6, 0);
    this.offlineBallGroup.add(ballMesh, sign.sprite);

    return { ballMesh, sign };
  }
}

// ============================================================================
// 中央广场 Top Gifter 金雕像
// ============================================================================

export class TopGifterStatueHandle {
  public readonly root = new THREE.Group();
  private readonly statueGroup = new THREE.Group();
  private readonly sign: ReturnType<typeof createTextBoard>;
  private elapsed = 0;

  constructor(position: { x: number; y: number; z: number }) {
    this.root.name = 'top_gifter_statue';
    this.root.position.set(position.x, position.y, position.z);

    const marbleMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.45,
      metalness: 0.88,
      roughness: 0.18,
    });

    const base1 = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 1.0, 16), marbleMat);
    base1.position.y = 0.5;
    const base2 = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 1.2, 16), goldMat);
    base2.position.y = 1.6;
    this.root.add(base1, base2);

    // 黄金 Blocky 雕像
    this.statueGroup.position.y = 2.2;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.0, 0.9), goldMat);
    legs.position.y = 1.0;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.1, 1.0), goldMat);
    torso.position.y = 3.05;
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.35, 1.35), goldMat);
    head.position.y = 4.9;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.1, 5), goldMat);
    crown.position.y = 6.0;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.0, 0.75), goldMat);
    armL.position.set(-1.5, 3.6, 0.3);
    armL.rotation.x = -0.6;
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.0, 0.75), goldMat);
    armR.position.set(1.5, 4.1, 0.3);
    armR.rotation.x = -2.4;
    const trophyStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.75, 0),
      new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#fbbf24', emissiveIntensity: 1.2 })
    );
    trophyStar.position.set(1.5, 5.5, 0.4);
    this.statueGroup.add(legs, torso, head, crown, armL, armR, trophyStar);
    this.root.add(this.statueGroup);

    this.sign = createTextBoard(512, 150, 11, 3.3);
    this.sign.sprite.position.set(0, 9.6, 0);
    this.sign.updateText('🏆 全服 Top Gifter 雕像', '虚位以待 (送出祈愿星上榜)', '#facc15', false);
    this.root.add(this.sign.sprite);
  }

  public setTopGifterName(name: string): void {
    this.sign.updateText('🏆 全服 Top Gifter 金雕像', `👑 ${name}`, '#facc15', false);
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.statueGroup.rotation.y = Math.sin(this.elapsed * 0.6) * 0.25;
  }
}

// ============================================================================
// 中央广场 3D Top-3 领奖台（#1 / #2 / #3 发光台座 + 角色雕像 + 脚边最强巨兽）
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
      {
        rank: 1,
        x: 0,
        z: 0,
        height: 3.6,
        radius: 4.4,
        color: '#facc15',
        emissive: '#d97706',
        label: '#1',
      },
      {
        rank: 2,
        x: -9.5,
        z: 1.5,
        height: 2.5,
        radius: 3.8,
        color: '#e2e8f0',
        emissive: '#38bdf8',
        label: '#2',
      },
      {
        rank: 3,
        x: 9.5,
        z: 1.5,
        height: 1.9,
        radius: 3.6,
        color: '#fb923c',
        emissive: '#b45309',
        label: '#3',
      },
    ];

    for (const cfg of configs) {
      const slotGroup = new THREE.Group();
      slotGroup.position.set(cfg.x, 0, cfg.z);

      const tierMat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.emissive,
        emissiveIntensity: 0.45,
        metalness: 0.65,
        roughness: 0.25,
      });
      const stepBase = new THREE.Mesh(
        new THREE.CylinderGeometry(cfg.radius, cfg.radius + 0.55, cfg.height, 16),
        tierMat
      );
      stepBase.position.y = cfg.height * 0.5;
      stepBase.castShadow = true;
      stepBase.receiveShadow = true;

      const glowRing = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.radius + 0.12, 0.16, 8, 28),
        new THREE.MeshStandardMaterial({
          color: cfg.color,
          emissive: cfg.color,
          emissiveIntensity: 1.15,
        })
      );
      glowRing.rotation.x = Math.PI / 2;
      glowRing.position.y = cfg.height + 0.08;

      const avatarAnchor = new THREE.Group();
      avatarAnchor.position.set(-0.65, cfg.height, 0);
      avatarAnchor.scale.setScalar(cfg.rank === 1 ? 1.45 : 1.25);

      const petAnchor = new THREE.Group();
      petAnchor.position.set(cfg.rank === 1 ? 1.85 : 1.55, cfg.height, 0.55);
      petAnchor.scale.setScalar(cfg.rank === 1 ? 1.3 : 1.1);

      const sign = createTextBoard(512, 150, 4.2, 1.25);
      sign.sprite.position.set(0, cfg.height + 4.9, 0);
      sign.updateText(`${cfg.label} 虚位以待`, '推雪球冲榜上领奖台!', cfg.color, false);

      slotGroup.add(stepBase, glowRing, avatarAnchor, petAnchor, sign.sprite);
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
    const rankColors: Record<1 | 2 | 3, string> = {
      1: '#facc15',
      2: '#38bdf8',
      3: '#fb923c',
    };
    const rankMedals: Record<1 | 2 | 3, string> = {
      1: '🥇 #1',
      2: '🥈 #2',
      3: '🥉 #3',
    };

    for (const slot of this.slots) {
      const entry = entries.find((e) => e.rank === slot.rank);
      if (!entry) continue;

      const petId = entry.bestPetSpeciesId ?? 'w1_penguin';
      const petMut = entry.bestPetMutation ?? 'normal';
      const petTier = entry.bestPetSizeTier ?? 'L';
      const sig = `${entry.displayName}|${entry.avatarColor ?? ''}|${petId}|${petMut}|${petTier}`;

      slot.sign.updateText(
        `${rankMedals[slot.rank]} ${entry.displayName}`,
        entry.subtitle,
        rankColors[slot.rank],
        false
      );

      if (sig === slot.signature) continue;
      slot.signature = sig;

      slot.avatarAnchor.clear();
      slot.petAnchor.clear();

      const avatar = createBlockyAvatar({
        shirtColor: entry.avatarColor ?? rankColors[slot.rank],
        hasSantaHat: true,
        hasCrown: slot.rank === 1,
      });
      slot.avatarAnchor.add(avatar);
      slot.avatarMesh = avatar;

      const pet = createPetMeshById(petId, {
        mutation: petMut,
        sizeTier: petTier,
        scaleMultiplier: 0.92,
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
