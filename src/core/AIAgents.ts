import * as THREE from 'three';
import {
  armLocalToWorld,
  trackHalfWidth,
  worldToArmLocal,
} from '../shared/ArmCoordinateUtil';
import type {
  ArmIndex,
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
  slotIndex: number;
  armIndex: ArmIndex;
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
  slotIndex: number; // 1..3（0 留给玩家）
  armIndex: ArmIndex; // 1=East(W2), 2=South(W4), 3=West(W3)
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
  minForward: number;
  maxForward: number;
  minBall: number;
  maxBall: number;
}

function getWorldBand(worldId: PlayableWorldId): WorldBand {
  if (worldId === 'w4') {
    return { minForward: 76, maxForward: 210, minBall: 6.5, maxBall: 9.8 };
  }
  if (worldId === 'w3') {
    return { minForward: 76, maxForward: 210, minBall: 5.5, maxBall: 8.6 };
  }
  if (worldId === 'w2') {
    return { minForward: 74, maxForward: 210, minBall: 3.8, maxBall: 7.2 };
  }
  return { minForward: 72, maxForward: 204, minBall: 1.5, maxBall: 4.8 };
}

function sampleArmTrackWorldPos(
  armIndex: ArmIndex,
  minForward: number,
  maxForward: number
): { x: number; z: number } {
  const fwd = minForward + Math.random() * (maxForward - minForward);
  const halfW = Math.max(6, trackHalfWidth(fwd) - 7);
  const lat = (Math.random() * 2 - 1) * halfW;
  return armLocalToWorld(armIndex, fwd, lat);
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
 * V6.6 十字交叉 4 臂邻居布局（Slot 0 为玩家 Arm 0 North -Z；Slot 1..3 分别镇守 Arm 1 East/W2、Arm 2 South/W4、Arm 3 West/W3）：
 * - Slot 1 (Arm 1 East +X, W2) = xX_IceDragon_Xx（Tier 2 鎏金领主，5 只神兽）
 * - Slot 2 (Arm 2 South +Z, W4) = FrostyBloxer（Tier 4 圣诞神皇，8 只顶配发光巨兽）
 * - Slot 3 (Arm 3 West -X, W3) = SantaClaus_Pro（Tier 3 极光大亨，6 只发光神兽）
 */
const NEIGHBOR_PROFILES: NeighborProfileSeed[] = [
  {
    id: 'ai_3',
    displayName: 'xX_IceDragon_Xx',
    avatarColor: '#38bdf8',
    hatColor: '#1e3a8a',
    slotIndex: 1,
    armIndex: 1,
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
  {
    id: 'ai_5',
    displayName: 'FrostyBloxer',
    avatarColor: '#22c55e',
    hatColor: '#facc15',
    slotIndex: 2,
    armIndex: 2,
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
    slotIndex: 3,
    armIndex: 3,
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
      const slotIndex = profile.slotIndex;
      const armIndex = profile.armIndex;
      const homeWorld = profile.startWorld;
      const band = getWorldBand(homeWorld);
      const startFwd = 108 + index * 24;
      const startLat = (index % 2 === 0 ? -1 : 1) * 14;
      const startPos = armLocalToWorld(armIndex, startFwd, startLat);
      const startX = startPos.x;
      const startZ = startPos.z;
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

      const nextTargetWorld = armLocalToWorld(armIndex, startFwd + 26, -startLat);
      const agent: AIAgentInternal = {
        id: profile.id,
        displayName: profile.displayName,
        avatarColor: profile.avatarColor,
        hatColor: profile.hatColor,
        slotIndex,
        armIndex,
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
        targetPos: new THREE.Vector3(nextTargetWorld.x, 0, nextTargetWorld.z),
        ballDiameter,
        moveSpeed: 13 + (3 - index) * 1.3,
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
   * V6.6 十字交叉 4 臂一体化无缝世界：AI 邻居常驻 Arm 1/2/3，无需镜像假球友
   */
  public onPlayerWorldChanged(worldId: WorldId): void {
    this.playerWorldId = worldId;
    this.snapshotCacheAgeSec = Infinity;
    this.mirrorBuddy.active = false;
    this.mirrorBuddy.rootGroup.visible = false;
  }

  private teleportAgentToPlayWorld(agent: AIAgentInternal, worldId: PlayableWorldId): void {
    const band = getWorldBand(worldId);
    agent.homeVisitTimer = 0;
    agent.popTimer = 24 + Math.random() * 8;
    agent.ballDiameter = Number(((band.minBall + band.maxBall) * 0.45).toFixed(1));
    const fwd = (band.minForward + band.maxForward) * 0.48 + (Math.random() - 0.5) * 32;
    const lat = (agent.slotIndex % 2 === 0 ? -1 : 1) * (10 + agent.slotIndex * 4);
    const pos = armLocalToWorld(agent.armIndex, fwd, lat);
    agent.position.set(pos.x, 0, pos.z);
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
      const loc = worldToArmLocal(a.position.x, a.position.z);
      const progressPct = Math.max(
        0,
        Math.min(100, Math.round(((loc.localForward - 62) / (228 - 62)) * 100))
      );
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
   * 获取指定邻居基地展台前方的世界坐标（位于该臂 Zone A 前方 fwd=28m）
   */
  public getNeighborWorldSpawnOffset(neighborId: string): { worldId: WorldId; x: number; z: number } | null {
    const found = this.agents.find((a) => a.id === neighborId);
    if (!found) return null;
    const pos = armLocalToWorld(found.armIndex, 28, 0);
    return {
      worldId: 'plaza',
      x: Number(pos.x.toFixed(2)),
      z: Number(pos.z.toFixed(2)),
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
        '许愿树又长高了一截!',
        '冲破 170m 大门深区刷金蛋爽翻!',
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

    // 3. 更新 3 名 AI 邻居在 Arm 1/2/3 的推球与回盘结算（十字交叉全图始终可见）
    for (const agent of this.agents) {
      agent.coins += agent.coinsRate * dt;
      agent.sleighTimer = (agent.sleighTimer + dt) % 45;

      // 缓慢升树（上限 50 级）
      if (agent.coins > agent.treeLevel * 1200 && agent.treeLevel < 50) {
        agent.treeLevel += 1;
      }

      const band = getWorldBand(agent.activePlayWorld);
      const visibleHere = this.showOtherBalls;
      agent.rootGroup.visible = visibleHere;

      if (agent.homeVisitTimer > 0) {
        agent.homeVisitTimer -= dt;
        agent.ballDiameter = band.minBall;
        const padPos = armLocalToWorld(agent.armIndex, 59, 0);
        agent.position.set(padPos.x, 0, padPos.z);
        agent.currentWorld = 'plaza';
        if (visibleHere) {
          agent.avatarMesh.position.set(padPos.x, 0, padPos.z);
          const plot = HOME_BASE_PLOTS[agent.slotIndex];
          agent.avatarMesh.rotation.y = (plot?.facingAngleY ?? 0) + Math.PI;
        }
        if (agent.homeVisitTimer <= 0) {
          this.teleportAgentToPlayWorld(agent, agent.activePlayWorld);
        }
      } else {
        agent.retargetTimer -= dt;
        agent.popTimer -= dt;

        if (agent.retargetTimer <= 0) {
          this.pickNextTarget(agent, isBossActive && agent.slotIndex === 1);
        }

        if (agent.popTimer <= 0) {
          agent.popTimer = 24 + Math.random() * 8;
          agent.ballDiameter = band.minBall;
          agent.homeVisitTimer = 3.5;
          const padPos = armLocalToWorld(agent.armIndex, 59, 0);
          agent.position.set(padPos.x, 0, padPos.z);
          agent.currentWorld = 'plaza';
          this.onNeighborRemoteBeamPop?.(
            agent.slotIndex,
            agent.activePlayWorld,
            WORLDS_CONFIG[agent.activePlayWorld].themeAccentColor
          );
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

          const loc = worldToArmLocal(agent.position.x, agent.position.z);
          const isWalkingHere = loc.zone !== 'track' && loc.zone !== 'boss_arena';

          if (visibleHere) {
            const stepDist = Math.hypot(stepX, stepZ);
            const radius = isWalkingHere ? 0.3 : agent.ballDiameter * 0.5;
            if (!isWalkingHere) {
              this.tmpDir.set(stepX, 0, stepZ).normalize();
              this.tmpAxis.copy(UP_AXIS).cross(this.tmpDir).normalize();
              this.tmpQuat.setFromAxisAngle(this.tmpAxis, stepDist / Math.max(0.5, radius));
              agent.ballVisual.shell.quaternion.premultiply(this.tmpQuat);
            }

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
          this.pickNextTarget(agent, isBossActive && agent.slotIndex === 1);
        }
      }

      const locAfter = worldToArmLocal(agent.position.x, agent.position.z);
      const nextLocMode: PlayerLocomotionMode =
        agent.homeVisitTimer > 0 || (locAfter.zone !== 'track' && locAfter.zone !== 'boss_arena')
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

    this.mirrorBuddy.rootGroup.visible = false;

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
        PLAZA_CONFIG.bossPosition.x + Math.cos(angle) * 12,
        0,
        PLAZA_CONFIG.bossPosition.z + Math.sin(angle) * 12
      );
      return;
    }

    const band = getWorldBand(agent.activePlayWorld);
    const pos = sampleArmTrackWorldPos(agent.armIndex, band.minForward, band.maxForward);
    agent.targetPos.set(pos.x, 0, pos.z);
  }
}
