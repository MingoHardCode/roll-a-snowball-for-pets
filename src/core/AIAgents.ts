import * as THREE from 'three';
import type {
  BallSkinId,
  ChatMessage,
  ContinentRadarNeighbor,
  MutationType,
  NeighborShowcasePet,
  NeighborSnapshot,
  PlayableWorldId,
  PlayerLocomotionMode,
  PrestigeTier,
  ServerEventId,
  SizeTier,
  StarLevel,
  TitleId,
  WorldId,
} from '../shared/types';
import {
  MUTATION_CONFIGS,
  SIZE_TIER_CONFIGS,
  STAR_CONFIGS,
  getPetSpecies,
  getSpeciesByWorld,
} from '../config/pets';
import { getPrestigeTierForSpent } from '../config/shop';
import {
  HOME_BASE_PLOTS,
  PLAZA_CONFIG,
  WORLDS_CONFIG,
  getWorldIdForPosition,
} from '../config/worlds';
import type { PetVisualAdapter, SnowballVisualAdapter } from './SnowballController';

export interface AvatarVisualAdapter {
  createAvatarMesh(
    displayName: string,
    bodyColor: string,
    hatColor: string,
    prestigeTier: PrestigeTier
  ): THREE.Object3D;
}

export interface BasePlotVisualAdapter {
  updateBaseVisual(
    slotIndex: number,
    treeLevel: number,
    ownerName: string,
    ownerColor: string,
    showcasePets: NeighborShowcasePet[],
    sleighProgress: number,
    agentCurrentWorld: WorldId,
    prestigeTier: PrestigeTier,
    isTopGifter: boolean
  ): void;
}

interface NeighborProfileSeed {
  id: string;
  displayName: string;
  avatarColor: string;
  hatColor: string;
  startWorld: PlayableWorldId;
  startCoins: number;
  startTreeLevel: number;
  coinsRate: number;
  totalRobuxSpent: number;
  equippedTitle: TitleId;
  hasVipPass: boolean;
  prestigeTier: PrestigeTier;
  showcaseSpecs: Array<{
    speciesId: string;
    mutation: MutationType;
    star: StarLevel;
    sizeTier: SizeTier;
  }>;
}

interface AIAgentInternal {
  id: string;
  displayName: string;
  avatarColor: string;
  hatColor: string;
  slotIndex: number; // 1..5（0 留给玩家）
  homeWorld: PlayableWorldId;
  activePlayWorld: PlayableWorldId;
  unlockedMaxWorld: PlayableWorldId;
  currentWorld: WorldId;
  currentSkin: BallSkinId;
  locomotionMode: PlayerLocomotionMode;
  homeVisitTimer: number;
  coins: number;
  coinsRate: number;
  treeLevel: number;
  totalRobuxSpent: number;
  equippedTitle: TitleId;
  hasVipPass: boolean;
  prestigeTier: PrestigeTier;
  bestPetSpeciesId: string;
  bestPetMutation: MutationType;
  bestPetSizeTier: SizeTier;
  showcasePets: NeighborShowcasePet[];
  isTopGifter: boolean;
  position: THREE.Vector3;
  targetPos: THREE.Vector3;
  ballDiameter: number;
  moveSpeed: number;
  retargetTimer: number;
  popTimer: number;
  sleighTimer: number;
  ballVisual: SnowballVisualAdapter;
  avatarMesh: THREE.Object3D;
  rootGroup: THREE.Group;
  stuckDecorEntries: { mesh: THREE.Object3D; normal: THREE.Vector3 }[];
}

interface PendingChatItem {
  delaySec: number;
  msg: Omit<ChatMessage, 'id' | 'timestamp'>;
}

interface WorldBand {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minBall: number;
  maxBall: number;
}

function getWorldBand(worldId: PlayableWorldId): WorldBand {
  const cfg = WORLDS_CONFIG[worldId];
  const halfX = worldId === 'w1' ? 54 : Math.max(20, cfg.boundsHalfSize.x - 16);
  const minZ = cfg.center.z + (worldId === 'w1' ? cfg.zRange.minZ + 12 : cfg.zRange.minZ + 18);
  const maxZ = cfg.center.z + (worldId === 'w1' ? -12 : cfg.zRange.maxZ - 18);
  if (worldId === 'w4') {
    return {
      minX: cfg.center.x - halfX,
      maxX: cfg.center.x + halfX,
      minZ,
      maxZ,
      minBall: 9.0,
      maxBall: 16.0,
    };
  }
  if (worldId === 'w3') {
    return {
      minX: cfg.center.x - halfX,
      maxX: cfg.center.x + halfX,
      minZ,
      maxZ,
      minBall: 7.0,
      maxBall: 13.0,
    };
  }
  if (worldId === 'w2') {
    return {
      minX: cfg.center.x - halfX,
      maxX: cfg.center.x + halfX,
      minZ,
      maxZ,
      minBall: 5.0,
      maxBall: 11.0,
    };
  }
  return {
    minX: cfg.center.x - halfX,
    maxX: cfg.center.x + halfX,
    minZ,
    maxZ,
    minBall: 2.4,
    maxBall: 8.5,
  };
}

function buildShowcasePets(
  specs: NeighborProfileSeed['showcaseSpecs']
): NeighborShowcasePet[] {
  return specs.map((spec) => {
    const sp = getPetSpecies(spec.speciesId);
    const mutMult = MUTATION_CONFIGS[spec.mutation].multiplier;
    const starMult = STAR_CONFIGS[spec.star].multiplier;
    const sizeMult = SIZE_TIER_CONFIGS[spec.sizeTier].coinsMultiplier;
    return {
      speciesId: spec.speciesId,
      mutation: spec.mutation,
      star: spec.star,
      sizeTier: spec.sizeTier,
      coinsPerSec: Math.round(sp.baseCoinsPerSec * mutMult * starMult * sizeMult),
    };
  });
}

/**
 * V5 一排 4 户联排排位（Slot 0 为玩家 {-17,0,44}；Slot 1..3 为 3 名满编 AI 邻居）：
 * - Slot 1（玩家右侧紧邻 {+17,0,44}）= FrostyBloxer（Tier 4 圣诞神皇，8 只顶配发光巨兽）
 * - Slot 2（玩家左侧紧邻 {-51,0,44}）= SantaClaus_Pro（Tier 3 极光大亨，6 只发光神兽）
 * - Slot 3（最右豪宅 {+51,0,44}）= xX_IceDragon_Xx（Tier 2 鎏金领主，5 只神兽）
 */
const NEIGHBOR_PROFILES: NeighborProfileSeed[] = [
  {
    id: 'ai_5',
    displayName: 'FrostyBloxer',
    avatarColor: '#22c55e',
    hatColor: '#facc15',
    startWorld: 'w4',
    startCoins: 4850000,
    startTreeLevel: 24,
    coinsRate: 18500,
    totalRobuxSpent: 1099,
    prestigeTier: 4,
    equippedTitle: 'title_newyear_legend',
    hasVipPass: true,
    showcaseSpecs: [
      { speciesId: 'w4_dragon', mutation: 'mega_rgb', star: 3, sizeTier: 'Titan' },
      { speciesId: 'calendar_nebula_dragon', mutation: 'aurora', star: 3, sizeTier: 'Mega' },
      { speciesId: 'w4_yeti', mutation: 'gold', star: 3, sizeTier: 'XL' },
      { speciesId: 'w3_dragon', mutation: 'aurora', star: 3, sizeTier: 'Mega' },
      { speciesId: 'w3_dino', mutation: 'gold', star: 2, sizeTier: 'XL' },
      { speciesId: 'w2_dragon', mutation: 'aurora', star: 2, sizeTier: 'XL' },
      { speciesId: 'w4_reindeer', mutation: 'gold', star: 2, sizeTier: 'L' },
      { speciesId: 'w1_golden_reindeer', mutation: 'gold', star: 2, sizeTier: 'L' },
    ],
  },
  {
    id: 'ai_2',
    displayName: 'SantaClaus_Pro',
    avatarColor: '#ef4444',
    hatColor: '#ffffff',
    startWorld: 'w3',
    startCoins: 245000,
    startTreeLevel: 15,
    coinsRate: 2850,
    totalRobuxSpent: 599,
    prestigeTier: 3,
    equippedTitle: 'title_room_tycoon',
    hasVipPass: true,
    showcaseSpecs: [
      { speciesId: 'w3_dragon', mutation: 'aurora', star: 3, sizeTier: 'Mega' },
      { speciesId: 'w3_yeti', mutation: 'gold', star: 2, sizeTier: 'XL' },
      { speciesId: 'w2_dragon', mutation: 'gold', star: 2, sizeTier: 'XL' },
      { speciesId: 'w1_dragon', mutation: 'aurora', star: 2, sizeTier: 'XL' },
      { speciesId: 'w1_golden_reindeer', mutation: 'gold', star: 1, sizeTier: 'L' },
      { speciesId: 'w2_yeti', mutation: 'normal', star: 1, sizeTier: 'L' },
    ],
  },
  {
    id: 'ai_3',
    displayName: 'xX_IceDragon_Xx',
    avatarColor: '#38bdf8',
    hatColor: '#1e3a8a',
    startWorld: 'w2',
    startCoins: 34000,
    startTreeLevel: 11,
    coinsRate: 420,
    totalRobuxSpent: 249,
    prestigeTier: 2,
    equippedTitle: 'title_bear_hunter',
    hasVipPass: false,
    showcaseSpecs: [
      { speciesId: 'w2_dragon', mutation: 'aurora', star: 2, sizeTier: 'XL' },
      { speciesId: 'w2_dino', mutation: 'gold', star: 1, sizeTier: 'L' },
      { speciesId: 'w1_yeti', mutation: 'gold', star: 1, sizeTier: 'L' },
      { speciesId: 'w2_polarbear', mutation: 'normal', star: 1, sizeTier: 'S' },
      { speciesId: 'w1_snowfox', mutation: 'aurora', star: 1, sizeTier: 'L' },
    ],
  },
];

const UP_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * 5 名高活跃 AI 房客模拟系统（方案 1 一体化无缝大世界）：
 * - 全员永久在同一连续大陆中活动与炫耀，出生第 0 帧两侧即为 Tier 4/Tier 3 大佬满编神兽展台
 * - 各自拥有独立基地槽位 1..5、实时增高的圣诞树与雪橇，在 W1..W4 已解锁纵深赛道推球回盘
 * - 玩家触发全服事件时刷出真实感 `ty!!` / `W gifter!` 聊天弹幕
 */
export class AIAgentsManager {
  private readonly scene: THREE.Scene;
  private readonly petAdapter: PetVisualAdapter;
  private readonly agents: AIAgentInternal[] = [];
  private readonly pendingChats: PendingChatItem[] = [];
  private readonly onPostChat: (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => void;
  private onNeighborRemoteBeamPop?: (
    slotIndex: number,
    worldId: PlayableWorldId,
    accentColor: string
  ) => void;
  private baseSyncTimer = 0.7; // 首帧很快同步一次确保 6 人大道立刻亮灯摆满神兽
  private ambientChatTimer = 18;
  private topGifterName = 'FrostyBloxer';
  private showOtherBalls = true;
  private playerWorldId: WorldId = 'w1';

  // 0.2s (5Hz) 快照缓存（避免每帧多次深拷贝）
  private cachedSnapshots: NeighborSnapshot[] = [];
  private snapshotCacheAgeSec = Infinity;

  // 冷门浮岛纯视觉陪滚镜像球友（不进入排行榜与基地展台）
  private readonly mirrorBuddy: {
    active: boolean;
    worldId: PlayableWorldId;
    position: THREE.Vector3;
    targetPos: THREE.Vector3;
    ballDiameter: number;
    moveSpeed: number;
    retargetTimer: number;
    ballVisual: SnowballVisualAdapter;
    avatarMesh: THREE.Object3D;
    rootGroup: THREE.Group;
    stuckDecorEntries: { mesh: THREE.Object3D; normal: THREE.Vector3 }[];
  };

  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpAxis = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();

  constructor(
    scene: THREE.Scene,
    createBallVisual: () => SnowballVisualAdapter,
    petAdapter: PetVisualAdapter,
    avatarAdapter: AvatarVisualAdapter,
    onPostChat: (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => void,
    onNeighborRemoteBeamPop?: (
      slotIndex: number,
      worldId: PlayableWorldId,
      accentColor: string
    ) => void
  ) {
    this.scene = scene;
    this.petAdapter = petAdapter;
    this.onPostChat = onPostChat;
    this.onNeighborRemoteBeamPop = onNeighborRemoteBeamPop;

    NEIGHBOR_PROFILES.forEach((profile, index) => {
      const slotIndex = index + 1;
      const homeWorld = profile.startWorld;
      const band = getWorldBand(homeWorld);
      const laneOffsets = [-32, 28, -22, 34, -28];
      const startX = THREE.MathUtils.clamp(
        WORLDS_CONFIG[homeWorld].center.x + (laneOffsets[index] ?? (index - 2) * 26),
        band.minX,
        band.maxX
      );
      const w1Ratio = index === 3 ? 0.35 : index === 4 ? 0.68 : 0.5;
      const startZ = Number((band.minZ + (band.maxZ - band.minZ) * w1Ratio).toFixed(1));
      const worldCfg = WORLDS_CONFIG[homeWorld];
      const showcasePets = buildShowcasePets(profile.showcaseSpecs);
      const bestPet = showcasePets[0]!;

      const rootGroup = new THREE.Group();
      const ballVisual = createBallVisual();
      const startSkin = worldCfg.mechanics.ballSkin;
      ballVisual.setSkin(startSkin);
      const ballDiameter = Number(((band.minBall + band.maxBall) * 0.45).toFixed(1));
      ballVisual.setDiameter(ballDiameter);

      // 给 AI 雪球表面贴 2~4 只装饰宠，清晰露在球壳外乱蹬
      const pool = getSpeciesByWorld(profile.startWorld, false);
      const decorCount = Math.min(4, 2 + (index % 3));
      const stuckDecorEntries: { mesh: THREE.Object3D; normal: THREE.Vector3 }[] = [];
      for (let d = 0; d < decorCount; d++) {
        const sp = pool[(index + d) % pool.length]!;
        const petMesh = petAdapter.createPetMesh(sp.id, d === 0 ? 'gold' : 'normal', 'S');
        const angle = (d / decorCount) * Math.PI * 2;
        const normal = new THREE.Vector3(Math.cos(angle) * 0.85, 0.5, Math.sin(angle) * 0.85).normalize();
        if (ballVisual.addPetAttachment) {
          ballVisual.addPetAttachment(petMesh, normal);
        } else {
          petMesh.position.copy(normal).multiplyScalar(ballDiameter * 0.54);
          petMesh.quaternion.setFromUnitVectors(UP_AXIS, normal);
          petMesh.rotateX(Math.PI * 0.62);
          petMesh.scale.setScalar(0.75);
          ballVisual.shell.add(petMesh);
        }
        stuckDecorEntries.push({ mesh: petMesh, normal });
      }

      const prestigeTier = getPrestigeTierForSpent(profile.totalRobuxSpent).tier;
      const avatarMesh = avatarAdapter.createAvatarMesh(
        profile.displayName,
        profile.avatarColor,
        profile.hatColor,
        prestigeTier
      );

      rootGroup.add(ballVisual.root);
      rootGroup.add(avatarMesh);
      this.scene.add(rootGroup);

      const agent: AIAgentInternal = {
        id: profile.id,
        displayName: profile.displayName,
        avatarColor: profile.avatarColor,
        hatColor: profile.hatColor,
        slotIndex,
        homeWorld,
        activePlayWorld: homeWorld,
        unlockedMaxWorld: profile.startWorld,
        currentWorld: getWorldIdForPosition(startX, startZ),
        currentSkin: startSkin,
        locomotionMode: 'rolling',
        homeVisitTimer: 0,
        coins: profile.startCoins,
        coinsRate: profile.coinsRate,
        treeLevel: profile.startTreeLevel,
        totalRobuxSpent: profile.totalRobuxSpent,
        equippedTitle: profile.equippedTitle,
        hasVipPass: profile.hasVipPass,
        prestigeTier,
        bestPetSpeciesId: bestPet.speciesId,
        bestPetMutation: bestPet.mutation,
        bestPetSizeTier: bestPet.sizeTier,
        showcasePets,
        isTopGifter: profile.displayName === this.topGifterName,
        position: new THREE.Vector3(startX, 0, startZ),
        targetPos: new THREE.Vector3(startX, 0, startZ - 28),
        ballDiameter,
        moveSpeed: 12 + (4 - index) * 1.3,
        retargetTimer: 0.8 + index * 0.5,
        popTimer: 24 + ((index * 3) % 9),
        sleighTimer: index * 7,
        ballVisual,
        avatarMesh,
        rootGroup,
        stuckDecorEntries,
      };
      this.pickNextTarget(agent, false);
      this.agents.push(agent);
    });

    // 预构建 1 个纯视觉浮岛伴滚镜像球友（0-GC 按需显隐）
    const mirrorRoot = new THREE.Group();
    mirrorRoot.visible = false;
    const mirrorBall = createBallVisual();
    mirrorBall.setSkin('cyber_blackhole');
    mirrorBall.setDiameter(7.2);
    const mirrorDecor: { mesh: THREE.Object3D; normal: THREE.Vector3 }[] = [];
    const w3Pool = getSpeciesByWorld('w3', false);
    for (let d = 0; d < 3; d++) {
      const sp = w3Pool[d % w3Pool.length]!;
      const petMesh = petAdapter.createPetMesh(sp.id, d === 0 ? 'aurora' : 'normal', 'S');
      const angle = (d / 3) * Math.PI * 2;
      const normal = new THREE.Vector3(Math.cos(angle) * 0.85, 0.5, Math.sin(angle) * 0.85).normalize();
      if (mirrorBall.addPetAttachment) {
        mirrorBall.addPetAttachment(petMesh, normal);
      } else {
        petMesh.position.copy(normal).multiplyScalar(3.8);
        petMesh.quaternion.setFromUnitVectors(UP_AXIS, normal);
        petMesh.rotateX(Math.PI * 0.62);
        petMesh.scale.setScalar(0.75);
        mirrorBall.shell.add(petMesh);
      }
      mirrorDecor.push({ mesh: petMesh, normal });
    }
    const mirrorAvatar = avatarAdapter.createAvatarMesh('StarRunner_VIP', '#22d3ee', '#facc15', 3);
    mirrorRoot.add(mirrorBall.root);
    mirrorRoot.add(mirrorAvatar);
    this.scene.add(mirrorRoot);
    this.mirrorBuddy = {
      active: false,
      worldId: 'w3',
      position: new THREE.Vector3(0, 0, -2400),
      targetPos: new THREE.Vector3(24, 0, -2420),
      ballDiameter: 7.2,
      moveSpeed: 15.5,
      retargetTimer: 2.0,
      ballVisual: mirrorBall,
      avatarMesh: mirrorAvatar,
      rootGroup: mirrorRoot,
      stuckDecorEntries: mirrorDecor,
    };
  }

  public setOtherBallsVisible(visible: boolean): void {
    this.showOtherBalls = visible;
  }

  public setRemoteBeamPopHandler(
    handler: (slotIndex: number, worldId: PlayableWorldId, accentColor: string) => void
  ): void {
    this.onNeighborRemoteBeamPop = handler;
  }

  /**
   * 玩家切换世界时：保持 5 名 AI 稳定跨图分布，同时控制渲染裁剪与冷门浮岛伴滚镜像补位
   */
  public onPlayerWorldChanged(worldId: WorldId): void {
    this.playerWorldId = worldId;
    this.snapshotCacheAgeSec = Infinity;

    if (worldId === 'plaza') {
      this.mirrorBuddy.active = false;
      this.mirrorBuddy.rootGroup.visible = false;
      for (const agent of this.agents) {
        if (agent.activePlayWorld === 'w1') {
          this.pickNextTarget(agent, true);
        }
      }
      return;
    }

    if (worldId === 'w1') {
      const hasW1Resident = this.agents.some((a) => a.activePlayWorld === 'w1');
      if (!hasW1Resident) {
        const band = getWorldBand('w1');
        this.mirrorBuddy.active = true;
        this.mirrorBuddy.worldId = 'w1';
        this.mirrorBuddy.ballDiameter = Number(((band.minBall + band.maxBall) * 0.48).toFixed(1));
        this.mirrorBuddy.position.set(22, 0, -48);
        this.mirrorBuddy.ballVisual.setSkin('snow_white');
        this.mirrorBuddy.ballVisual.setDiameter(this.mirrorBuddy.ballDiameter);
        this.mirrorBuddy.targetPos.set(-18, 0, -110);
        this.mirrorBuddy.retargetTimer = 2.2;
        this.mirrorBuddy.rootGroup.visible = this.showOtherBalls;
      } else {
        this.mirrorBuddy.active = false;
        this.mirrorBuddy.rootGroup.visible = false;
      }
      return;
    }

    // 浮岛 (w2/w3/w4)：统计当前常驻该浮岛的 AI 数量；若 < 2 则激活纯视觉伴滚镜像球友
    let residentCount = 0;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i]!;
      if (a.activePlayWorld === worldId) {
        residentCount++;
        if (a.homeVisitTimer > 0 || a.currentWorld !== worldId) {
          this.teleportAgentToPlayWorld(a, worldId);
        }
      }
    }

    if (residentCount < 2) {
      const band = getWorldBand(worldId);
      this.mirrorBuddy.active = true;
      this.mirrorBuddy.worldId = worldId;
      this.mirrorBuddy.ballDiameter = Number(((band.minBall + band.maxBall) * 0.48).toFixed(1));
      this.mirrorBuddy.position.set(
        WORLDS_CONFIG[worldId].center.x - 24,
        0,
        WORLDS_CONFIG[worldId].center.z + 24
      );
      this.mirrorBuddy.ballVisual.setSkin(WORLDS_CONFIG[worldId].mechanics.ballSkin);
      this.mirrorBuddy.ballVisual.setDiameter(this.mirrorBuddy.ballDiameter);
      this.mirrorBuddy.targetPos.set(
        WORLDS_CONFIG[worldId].center.x + 28,
        0,
        WORLDS_CONFIG[worldId].center.z - 28
      );
      this.mirrorBuddy.retargetTimer = 2.2;
      this.mirrorBuddy.rootGroup.visible = this.showOtherBalls;
    } else {
      this.mirrorBuddy.active = false;
      this.mirrorBuddy.rootGroup.visible = false;
    }
  }

  private teleportAgentToPlayWorld(agent: AIAgentInternal, worldId: PlayableWorldId): void {
    const band = getWorldBand(worldId);
    const center = WORLDS_CONFIG[worldId].center;
    agent.homeVisitTimer = 0;
    agent.popTimer = 24 + Math.random() * 8;
    agent.ballDiameter = Number(((band.minBall + band.maxBall) * 0.45).toFixed(1));
    const lane = (agent.slotIndex % 2 === 0 ? -1 : 1) * (18 + agent.slotIndex * 6);
    const posX = THREE.MathUtils.clamp(center.x + lane, band.minX, band.maxX);
    const midZ = (band.minZ + band.maxZ) * 0.5 + (Math.random() - 0.5) * 40;
    agent.position.set(posX, 0, midZ);
    agent.currentWorld = worldId;
    const nextSkin = WORLDS_CONFIG[worldId].mechanics.ballSkin;
    if (nextSkin !== agent.currentSkin) {
      agent.currentSkin = nextSkin;
      agent.ballVisual.setSkin(nextSkin);
    }
    this.pickNextTarget(agent, false);
  }

  /**
   * 玩家触发全服共生事件时，邻居们错峰刷屏 `ty!!` 并同步领红包成长
   */
  public triggerServerEventReaction(eventId: ServerEventId, triggeredBy: string): void {
    this.topGifterName = triggeredBy;
    for (const agent of this.agents) {
      agent.isTopGifter = agent.displayName === triggeredBy;
    }

    const linesByEvent: Record<ServerEventId, string[]> = {
      gold_rain: ['ty!!', 'OMG 黄金雨 ty!!', 'W gifter ty!!', 'tysm!! 冲鸭!!', 'ty!! 发财了'],
      aurora_party: ['ty!! 极光好美!', 'TYSM 2x 爽翻!', 'ty!! 冲破世界大门了!', 'W!! ty!', 'ty!!'],
      wish_star: ['ty!! 基地爆金球了!!', 'OMG 谢谢大佬!!', 'W top gifter!! ty!', 'tysm!! 树长高了!', 'ty!!'],
      boss_battle: ['来东翼广场一起滚 Boss!!', '冲鸭 50m 大嘴怪!!', 'gg!! 礼盒雨!!'],
      w2_tide: ['W2 热带海岛退潮了快冲!!', '冲鸭海岛潮汐!!'],
    };

    const pool = linesByEvent[eventId] ?? ['ty!!'];
    this.agents.forEach((agent, idx) => {
      if (eventId === 'wish_star') {
        agent.treeLevel = Math.min(50, agent.treeLevel + 1);
        agent.coins += 2500;
      }
      this.pendingChats.push({
        delaySec: 0.5 + idx * 0.65 + Math.random() * 0.4,
        msg: {
          sender: agent.displayName,
          senderColor: agent.avatarColor,
          text: pool[idx % pool.length]!,
          kind: 'ai',
          prestigeTier: agent.prestigeTier,
        },
      });
    });
  }

  public getTopGifterName(): string {
    return this.topGifterName;
  }

  public getSnapshots(): NeighborSnapshot[] {
    if (this.cachedSnapshots.length > 0 && this.snapshotCacheAgeSec < 0.2) {
      return this.cachedSnapshots;
    }
    this.snapshotCacheAgeSec = 0;
    this.cachedSnapshots = this.agents.map((a) => ({
      id: a.id,
      displayName: a.displayName,
      avatarColor: a.avatarColor,
      slotIndex: a.slotIndex,
      currentWorld: a.activePlayWorld,
      coins: Math.round(a.coins),
      coinsPerSec: Math.round(a.coinsRate),
      treeLevel: a.treeLevel,
      ballDiameter: Number(a.ballDiameter.toFixed(1)),
      totalRobuxSpent: a.totalRobuxSpent,
      equippedTitle: a.equippedTitle,
      hasVipPass: a.hasVipPass,
      prestigeTier: a.prestigeTier,
      bestPetSpeciesId: a.bestPetSpeciesId,
      bestPetMutation: a.bestPetMutation,
      bestPetSizeTier: a.bestPetSizeTier,
      showcasePets: a.showcasePets.map((p) => ({ ...p })),
      isTopGifter: a.isTopGifter,
    }));
    return this.cachedSnapshots;
  }

  public getRadarPositions(): ContinentRadarNeighbor[] {
    return this.agents.map((a) => {
      const centerZ = WORLDS_CONFIG[a.activePlayWorld].center.z;
      const localZ = a.position.z - centerZ;
      const progressPct =
        a.activePlayWorld === 'w1'
          ? Math.max(0, Math.min(100, Math.round(((2 - localZ) / 200) * 100)))
          : Math.max(0, Math.min(100, Math.round(((110 - localZ) / 220) * 100)));
      return {
        id: a.id,
        displayName: a.displayName,
        z: Number(a.position.z.toFixed(1)),
        progressPct,
        color: a.avatarColor,
      };
    });
  }

  /**
   * 获取指定邻居基地展台正前方的统一世界坐标（用于【瞬移去他基地围观】）
   */
  public getNeighborWorldSpawnOffset(neighborId: string): { worldId: WorldId; x: number; z: number } | null {
    const found = this.agents.find((a) => a.id === neighborId);
    if (!found) return null;
    const plot = HOME_BASE_PLOTS[found.slotIndex];
    if (!plot) {
      return { worldId: 'w1', x: 0, z: 95 };
    }
    // 站到展台正前方横向商业街约 18m 处（与基地面向角对齐），一眼看到其冠军台与神兽阵列
    const sin = Math.sin(plot.facingAngleY);
    const cos = Math.cos(plot.facingAngleY);
    return {
      worldId: 'w1',
      x: Number((plot.origin.x - 18 * sin).toFixed(2)),
      z: Number((plot.origin.z - 18 * cos).toFixed(2)),
    };
  }

  public update(
    dt: number,
    isBossActive: boolean,
    baseAdapter?: BasePlotVisualAdapter
  ): void {
    this.snapshotCacheAgeSec += dt;

    // 1. 延迟聊天气泡派发
    for (let i = this.pendingChats.length - 1; i >= 0; i--) {
      const item = this.pendingChats[i]!;
      item.delaySec -= dt;
      if (item.delaySec <= 0) {
        this.onPostChat(item.msg);
        this.pendingChats.splice(i, 1);
      }
    }

    // 2. 偶尔自然寒暄，增加多人在线活人感
    this.ambientChatTimer -= dt;
    if (this.ambientChatTimer <= 0) {
      this.ambientChatTimer = 26 + Math.random() * 18;
      const speaker = this.agents[Math.floor(Math.random() * this.agents.length)]!;
      const casualLines = [
        '我的雪球滚到 8 米啦!!',
        '刚刚在大道展台摆满黄金神兽了哈哈',
        '圣诞树又长高了一截 🎄',
        '冲破 W2 大门一路向北爽翻！',
        'Auto 挂机真香！',
      ];
      this.onPostChat({
        sender: speaker.displayName,
        senderColor: speaker.avatarColor,
        text: casualLines[Math.floor(Math.random() * casualLines.length)]!,
        kind: 'ai',
        prestigeTier: speaker.prestigeTier,
      });
    }

    // 3. 更新每个 AI 邻居的发育与跨浮岛滚球轨迹（仅显示当前玩家所在世界的球体）
    const playerInHub = this.playerWorldId === 'w1' || this.playerWorldId === 'plaza';
    for (const agent of this.agents) {
      agent.coins += agent.coinsRate * dt;
      agent.sleighTimer = (agent.sleighTimer + dt) % 45;

      // 缓慢升树（上限 50 级）
      if (agent.coins > agent.treeLevel * 1200 && agent.treeLevel < 50) {
        agent.treeLevel += 1;
      }

      const band = getWorldBand(agent.activePlayWorld);
      const isFloatingAgent =
        agent.activePlayWorld === 'w2' ||
        agent.activePlayWorld === 'w3' ||
        agent.activePlayWorld === 'w4';

      const visibleHere =
        this.showOtherBalls &&
        (playerInHub
          ? agent.currentWorld === 'w1' || agent.currentWorld === 'plaza'
          : agent.currentWorld === this.playerWorldId);
      agent.rootGroup.visible = visibleHere;

      // 模拟真实玩家的 R 一键回家炸宠 / 浮岛原地光束炸宠
      if (agent.homeVisitTimer > 0) {
        agent.homeVisitTimer -= dt;
        agent.ballDiameter = band.minBall;
        const plot = HOME_BASE_PLOTS[agent.slotIndex];
        if (plot) {
          const padOffset = new THREE.Vector3(
            plot.pinataPadOffset.x,
            0,
            plot.pinataPadOffset.z
          ).applyAxisAngle(UP_AXIS, plot.facingAngleY);
          const padX = plot.origin.x + padOffset.x;
          const padZ = plot.origin.z + padOffset.z;
          agent.position.set(padX, 0, padZ);
          agent.currentWorld = 'plaza';
          if (visibleHere) {
            agent.avatarMesh.position.set(padX, 0, padZ);
            agent.avatarMesh.rotation.y = plot.facingAngleY + Math.PI;
          }
        }
        if (agent.homeVisitTimer <= 0) {
          this.teleportAgentToPlayWorld(agent, agent.activePlayWorld);
        }
      } else {
        agent.retargetTimer -= dt;
        agent.popTimer -= dt;

        if (agent.retargetTimer <= 0) {
          this.pickNextTarget(agent, isBossActive && agent.activePlayWorld === 'w1');
        }

        if (agent.popTimer <= 0) {
          agent.popTimer = 24 + Math.random() * 8;
          agent.ballDiameter = band.minBall;
          if (isFloatingAgent) {
            // 浮岛 AI 原地光束炸宠，同步通知大厅底座降下跨图炫耀光柱（偶有 20% 概率回大厅炫耀）
            this.onNeighborRemoteBeamPop?.(
              agent.slotIndex,
              agent.activePlayWorld,
              WORLDS_CONFIG[agent.activePlayWorld].themeAccentColor
            );
            if (this.playerWorldId !== agent.activePlayWorld && Math.random() < 0.2) {
              const plot = HOME_BASE_PLOTS[agent.slotIndex];
              if (plot) {
                agent.homeVisitTimer = 4.0;
                agent.position.set(
                  plot.origin.x + plot.pinataPadOffset.x,
                  0,
                  plot.origin.z + plot.pinataPadOffset.z
                );
                agent.currentWorld = 'w1';
              }
            }
          } else {
            const plot = HOME_BASE_PLOTS[agent.slotIndex];
            agent.homeVisitTimer = 4.5;
            if (plot) {
              agent.position.set(
                plot.origin.x + plot.pinataPadOffset.x,
                0,
                plot.origin.z + plot.pinataPadOffset.z
              );
              agent.currentWorld = 'w1';
            }
          }
        } else {
          agent.ballDiameter = Math.min(band.maxBall, agent.ballDiameter + dt * 0.22);
        }

        const dx = agent.targetPos.x - agent.position.x;
        const dz = agent.targetPos.z - agent.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 1.2 && agent.homeVisitTimer <= 0) {
          const vx = (dx / dist) * agent.moveSpeed;
          const vz = (dz / dist) * agent.moveSpeed;
          const stepX = vx * dt;
          const stepZ = vz * dt;
          agent.position.x += stepX;
          agent.position.z += stepZ;

          const nextZone = getWorldIdForPosition(agent.position.x, agent.position.z);
          if (nextZone !== agent.currentWorld) {
            agent.currentWorld = nextZone;
            const nextSkin = WORLDS_CONFIG[nextZone].mechanics.ballSkin;
            if (nextSkin !== agent.currentSkin) {
              agent.currentSkin = nextSkin;
              agent.ballVisual.setSkin(nextSkin);
            }
          }

          const inBossCircle =
            Math.hypot(
              agent.position.x - PLAZA_CONFIG.bossPosition.x,
              agent.position.z - PLAZA_CONFIG.bossPosition.z
            ) <= 22;
          const isWalkingHere =
            agent.activePlayWorld === 'w1' &&
            agent.position.z >= PLAZA_CONFIG.startLineZ &&
            !inBossCircle;

          if (visibleHere) {
            const stepDist = Math.hypot(stepX, stepZ);
            const radius = isWalkingHere ? 0.3 : agent.ballDiameter * 0.5;
            if (!isWalkingHere) {
              this.tmpDir.set(stepX, 0, stepZ).normalize();
              this.tmpAxis.copy(UP_AXIS).cross(this.tmpDir).normalize();
              this.tmpQuat.setFromAxisAngle(this.tmpAxis, stepDist / Math.max(0.5, radius));
              agent.ballVisual.shell.quaternion.premultiply(this.tmpQuat);
            }

            // Q 版玩家角色（步行态直接奔跑，推球态跟在雪球后方）
            const heading = Math.atan2(dx, dz);
            const backOffset = isWalkingHere ? 0.45 : radius + 1.4;
            agent.avatarMesh.position.set(
              agent.position.x - (dx / dist) * backOffset,
              0,
              agent.position.z - (dz / dist) * backOffset
            );
            agent.avatarMesh.rotation.y = heading;
          }
        } else if (agent.homeVisitTimer <= 0) {
          this.pickNextTarget(agent, isBossActive && agent.activePlayWorld === 'w1');
        }
      }

      // 广场区（z >= startLineZ 且不在 Boss 圈）同步切为紧凑步行态 0.45m 迷你跟随球
      const agentInBossCircle =
        Math.hypot(
          agent.position.x - PLAZA_CONFIG.bossPosition.x,
          agent.position.z - PLAZA_CONFIG.bossPosition.z
        ) <= 22;
      const nextLocMode: PlayerLocomotionMode =
        agent.homeVisitTimer > 0 ||
        (!isFloatingAgent && agent.position.z >= PLAZA_CONFIG.startLineZ && !agentInBossCircle)
          ? 'walking'
          : 'rolling';
      if (agent.locomotionMode !== nextLocMode) {
        agent.locomotionMode = nextLocMode;
        agent.ballVisual.setLocomotionMode?.(nextLocMode);
      }

      if (visibleHere) {
        agent.ballVisual.root.position.set(agent.position.x, 0, agent.position.z);
        agent.ballVisual.setDiameter(agent.ballDiameter);

        if (agent.ballVisual.updateVisual) {
          agent.ballVisual.updateVisual(dt, false);
        } else {
          const aiRadius = agent.ballDiameter * 0.5;
          const decorScale = Math.max(0.65, Math.min(2.4, aiRadius * 0.24));
          const attachR = aiRadius * 1.02 + decorScale * 0.45;
          for (const entry of agent.stuckDecorEntries) {
            entry.mesh.position.copy(entry.normal).multiplyScalar(attachR);
            entry.mesh.scale.setScalar(decorScale);
            this.petAdapter.animatePet(entry.mesh, dt, 'stuck');
          }
        }
      }
    }

    // 3.5 更新冷门浮岛纯视觉陪滚镜像球友（若当前浮岛常驻 AI < 2）
    if (this.mirrorBuddy.active) {
      const mVisible = this.showOtherBalls && this.mirrorBuddy.worldId === this.playerWorldId;
      this.mirrorBuddy.rootGroup.visible = mVisible;
      const mBand = getWorldBand(this.mirrorBuddy.worldId);
      this.mirrorBuddy.retargetTimer -= dt;
      this.mirrorBuddy.ballDiameter = Math.min(
        mBand.maxBall,
        this.mirrorBuddy.ballDiameter + dt * 0.2
      );
      if (this.mirrorBuddy.retargetTimer <= 0) {
        this.mirrorBuddy.retargetTimer = 2.6 + Math.random() * 2.8;
        this.mirrorBuddy.targetPos.set(
          mBand.minX + Math.random() * (mBand.maxX - mBand.minX),
          0,
          mBand.minZ + Math.random() * (mBand.maxZ - mBand.minZ)
        );
      }
      const mdx = this.mirrorBuddy.targetPos.x - this.mirrorBuddy.position.x;
      const mdz = this.mirrorBuddy.targetPos.z - this.mirrorBuddy.position.z;
      const mDist = Math.hypot(mdx, mdz);
      if (mDist > 1.2) {
        const sx = (mdx / mDist) * this.mirrorBuddy.moveSpeed * dt;
        const sz = (mdz / mDist) * this.mirrorBuddy.moveSpeed * dt;
        this.mirrorBuddy.position.x += sx;
        this.mirrorBuddy.position.z += sz;
        if (mVisible) {
          const stepDist = Math.hypot(sx, sz);
          const radius = this.mirrorBuddy.ballDiameter * 0.5;
          this.tmpDir.set(sx, 0, sz).normalize();
          this.tmpAxis.copy(UP_AXIS).cross(this.tmpDir).normalize();
          this.tmpQuat.setFromAxisAngle(this.tmpAxis, stepDist / Math.max(0.5, radius));
          this.mirrorBuddy.ballVisual.shell.quaternion.premultiply(this.tmpQuat);
          this.mirrorBuddy.avatarMesh.position.set(
            this.mirrorBuddy.position.x - (mdx / mDist) * (radius + 1.4),
            0,
            this.mirrorBuddy.position.z - (mdz / mDist) * (radius + 1.4)
          );
          this.mirrorBuddy.avatarMesh.rotation.y = Math.atan2(mdx, mdz);
        }
      } else {
        this.mirrorBuddy.retargetTimer = 0;
      }
      if (mVisible) {
        this.mirrorBuddy.ballVisual.root.position.set(
          this.mirrorBuddy.position.x,
          0,
          this.mirrorBuddy.position.z
        );
        this.mirrorBuddy.ballVisual.setDiameter(this.mirrorBuddy.ballDiameter);
        this.mirrorBuddy.ballVisual.updateVisual?.(dt, false);
      }
    } else {
      this.mirrorBuddy.rootGroup.visible = false;
    }

    // 4. 每 0.8 秒同步南端神兽炫耀大道 5 块邻居基地的树高、全编展示神兽、雪橇进度与荣耀阶梯
    this.baseSyncTimer += dt;
    if (baseAdapter && this.baseSyncTimer >= 0.8) {
      this.baseSyncTimer = 0;
      for (const agent of this.agents) {
        baseAdapter.updateBaseVisual(
          agent.slotIndex,
          agent.treeLevel,
          agent.displayName,
          agent.avatarColor,
          agent.showcasePets,
          agent.sleighTimer / 45,
          agent.activePlayWorld,
          agent.prestigeTier,
          agent.isTopGifter
        );
      }
    }
  }

  private pickNextTarget(agent: AIAgentInternal, chargeBoss: boolean): void {
    agent.retargetTimer = 2.8 + Math.random() * 3.5;

    if (chargeBoss) {
      const angle = Math.random() * Math.PI * 2;
      agent.targetPos.set(
        PLAZA_CONFIG.bossPosition.x + Math.cos(angle) * 14,
        0,
        PLAZA_CONFIG.bossPosition.z + Math.sin(angle) * 14
      );
      return;
    }

    // 严格在所属世界 bounds 内高速滚球采集（绝不滞留中心岛出口处）
    const band = getWorldBand(agent.activePlayWorld);
    const x = band.minX + Math.random() * (band.maxX - band.minX);
    const z = band.minZ + Math.random() * (band.maxZ - band.minZ);
    agent.targetPos.set(x, 0, z);
  }
}
