import * as THREE from 'three';
import type {
  BallSkinId,
  ChatMessage,
  ContinentRadarNeighbor,
  MutationType,
  NeighborShowcasePet,
  NeighborSnapshot,
  PlayableWorldId,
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

function getWorldBand(worldId: PlayableWorldId): {
  minZ: number;
  maxZ: number;
  minBall: number;
  maxBall: number;
} {
  if (worldId === 'w4') {
    return { minZ: -750, maxZ: -600, minBall: 9.0, maxBall: 16.0 };
  }
  if (worldId === 'w3') {
    return { minZ: -555, maxZ: -400, minBall: 7.0, maxBall: 13.0 };
  }
  if (worldId === 'w2') {
    return { minZ: -355, maxZ: -200, minBall: 5.0, maxBall: 11.0 };
  }
  return { minZ: -155, maxZ: -15, minBall: 2.4, maxBall: 8.5 };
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
 * 方案 1 排位（严格对齐 HOME_BASE_PLOTS Slot 1..5）：
 * - Slot 1（出生右前方 {34,0,76}）= FrostyBloxer（Tier 4 圣诞神皇，8 只顶配发光巨兽）
 * - Slot 2（出生左前方 {-34,0,76}）= SantaClaus_Pro（Tier 3 极光大亨，6 只发光神兽）
 * - Slot 3（右翼 {46,0,120}）= xX_IceDragon_Xx（Tier 2 鎏金领主，5 只神兽）
 * - Slot 4（左翼 {-46,0,120}）= SnowyKitsune99（Tier 1 星耀新星，4 只神兽）
 * - Slot 5（左北 {-38,0,36}）= MochiPenguin（Tier 0，3 只萌宠）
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
  {
    id: 'ai_1',
    displayName: 'SnowyKitsune99',
    avatarColor: '#fb7185',
    hatColor: '#fef08a',
    startWorld: 'w1',
    startCoins: 4200,
    startTreeLevel: 5,
    coinsRate: 58,
    totalRobuxSpent: 49,
    prestigeTier: 1,
    equippedTitle: 'title_icebreaker',
    hasVipPass: false,
    showcaseSpecs: [
      { speciesId: 'w1_snowfox', mutation: 'aurora', star: 1, sizeTier: 'L' },
      { speciesId: 'w1_golden_reindeer', mutation: 'gold', star: 1, sizeTier: 'L' },
      { speciesId: 'w1_polarbear', mutation: 'normal', star: 1, sizeTier: 'S' },
      { speciesId: 'w1_shiba', mutation: 'gold', star: 0, sizeTier: 'S' },
    ],
  },
  {
    id: 'ai_4',
    displayName: 'MochiPenguin',
    avatarColor: '#a855f7',
    hatColor: '#f472b6',
    startWorld: 'w1',
    startCoins: 680,
    startTreeLevel: 2,
    coinsRate: 18,
    totalRobuxSpent: 0,
    prestigeTier: 0,
    equippedTitle: 'title_none',
    hasVipPass: false,
    showcaseSpecs: [
      { speciesId: 'w1_penguin', mutation: 'normal', star: 0, sizeTier: 'S' },
      { speciesId: 'w1_sheep', mutation: 'normal', star: 0, sizeTier: 'S' },
      { speciesId: 'w1_shiba', mutation: 'normal', star: 0, sizeTier: 'S' },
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
  private baseSyncTimer = 0.7; // 首帧很快同步一次确保 6 人大道立刻亮灯摆满神兽
  private ambientChatTimer = 18;
  private topGifterName = 'FrostyBloxer';
  private showOtherBalls = true;

  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpAxis = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();

  constructor(
    scene: THREE.Scene,
    createBallVisual: () => SnowballVisualAdapter,
    petAdapter: PetVisualAdapter,
    avatarAdapter: AvatarVisualAdapter,
    onPostChat: (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => void
  ) {
    this.scene = scene;
    this.petAdapter = petAdapter;
    this.onPostChat = onPostChat;

    NEIGHBOR_PROFILES.forEach((profile, index) => {
      const slotIndex = index + 1;
      const homeWorld = profile.startWorld;
      const band = getWorldBand(homeWorld);
      const laneOffsets = [-32, 28, -22, 34, -28];
      const startX = laneOffsets[index] ?? (index - 2) * 26;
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
        popTimer: 22 + index * 5,
        sleighTimer: index * 7,
        ballVisual,
        avatarMesh,
        rootGroup,
        stuckDecorEntries,
      };
      this.pickNextTarget(agent, false);
      this.agents.push(agent);
    });
  }

  public setOtherBallsVisible(visible: boolean): void {
    this.showOtherBalls = visible;
  }

  /**
   * 玩家跨区或点击前往广场时：确保目标主题区（W1/W2/W3/W4）内一定有常驻 + 高阶玩家真正在场推大球
   */
  public onPlayerWorldChanged(worldId: WorldId): void {
    if (worldId === 'plaza') {
      // 召唤部分邻居靠近东翼广场凑热闹，保持原地平滑奔跑过去
      for (let i = 0; i < Math.min(2, this.agents.length); i++) {
        this.pickNextTarget(this.agents[i]!, true);
      }
      return;
    }

    // 1. 恢复各自本命主世界的分配，若对应常驻玩家正在基地表演炸球则立刻传回赛道
    for (const agent of this.agents) {
      if (agent.homeWorld === worldId) {
        agent.activePlayWorld = worldId;
        if (agent.homeVisitTimer > 0 || getWorldIdForPosition(agent.position.x, agent.position.z) !== worldId) {
          this.teleportAgentToPlayWorld(agent, worldId);
        }
      } else {
        agent.activePlayWorld = agent.homeWorld;
      }
    }

    // 2. 若玩家进入 W2/W3/W4，额外调度 1 位高阶访客同屏滚球（避免只有 1 人孤单）
    if (worldId === 'w2' || worldId === 'w3' || worldId === 'w4') {
      const buddy =
        worldId === 'w2'
          ? this.agents.find((a) => a.id === 'ai_2') // SantaClaus_Pro 来 W2 串门
          : worldId === 'w3'
            ? this.agents.find((a) => a.id === 'ai_5') // FrostyBloxer 来 W3 串门
            : this.agents.find((a) => a.id === 'ai_2'); // SantaClaus_Pro 来 W4 陪跑
      if (buddy) {
        buddy.activePlayWorld = worldId;
        if (getWorldIdForPosition(buddy.position.x, buddy.position.z) !== worldId) {
          this.teleportAgentToPlayWorld(buddy, worldId);
        }
      }
    }
  }

  private teleportAgentToPlayWorld(agent: AIAgentInternal, worldId: PlayableWorldId): void {
    const band = getWorldBand(worldId);
    agent.homeVisitTimer = 0;
    agent.popTimer = 26 + Math.random() * 10;
    agent.ballDiameter = Number(((band.minBall + band.maxBall) * 0.45).toFixed(1));
    const lane = (agent.slotIndex % 2 === 0 ? -1 : 1) * (18 + agent.slotIndex * 6);
    const midZ = (band.minZ + band.maxZ) * 0.5 + (Math.random() - 0.5) * 40;
    agent.position.set(lane, 0, midZ);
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
    return this.agents.map((a) => ({
      id: a.id,
      displayName: a.displayName,
      avatarColor: a.avatarColor,
      slotIndex: a.slotIndex,
      currentWorld: a.currentWorld,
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
  }

  public getRadarPositions(): ContinentRadarNeighbor[] {
    return this.agents.map((a) => {
      const z = a.position.z;
      const progressPct = Math.max(0, Math.min(100, Math.round(((113 - z) / 888) * 100)));
      return {
        id: a.id,
        displayName: a.displayName,
        z: Number(z.toFixed(1)),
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
    // 站到展台正前方约 25m 处（与基地面向角对齐），一眼看到其冠军台与神兽阵列
    const sin = Math.sin(plot.facingAngleY);
    const cos = Math.cos(plot.facingAngleY);
    return {
      worldId: 'w1',
      x: Number((plot.origin.x - 25 * sin).toFixed(2)),
      z: Number((plot.origin.z - 25 * cos).toFixed(2)),
    };
  }

  public update(
    dt: number,
    isBossActive: boolean,
    baseAdapter?: BasePlotVisualAdapter
  ): void {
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

    // 3. 更新每个 AI 邻居的发育与一体化大世界滚球轨迹（6 人同图永不隐身）
    for (const agent of this.agents) {
      agent.coins += agent.coinsRate * dt;
      agent.sleighTimer = (agent.sleighTimer + dt) % 45;

      // 缓慢升树（上限 50 级）
      if (agent.coins > agent.treeLevel * 1200 && agent.treeLevel < 50) {
        agent.treeLevel += 1;
      }

      const visibleHere = this.showOtherBalls;
      agent.rootGroup.visible = visibleHere;

      const band = getWorldBand(agent.activePlayWorld);

      // 模拟真实玩家的 R 一键回家炸宠 + 停留炫耀 4.5s + 传送回主地图继续滚球循环
      if (agent.homeVisitTimer > 0) {
        agent.homeVisitTimer -= dt;
        agent.ballDiameter = band.minBall;
        const plot = HOME_BASE_PLOTS[agent.slotIndex];
        if (plot) {
          const padX = plot.origin.x + plot.pinataPadOffset.x;
          const padZ = plot.origin.z + plot.pinataPadOffset.z;
          agent.position.set(padX, 0, padZ);
          agent.currentWorld = 'w1';
          if (visibleHere) {
            agent.avatarMesh.position.set(padX, 0, padZ + band.minBall * 0.5 + 1.4);
            agent.avatarMesh.rotation.y = Math.PI;
          }
        }
        if (agent.homeVisitTimer <= 0) {
          this.teleportAgentToPlayWorld(agent, agent.activePlayWorld);
        }
      } else {
        agent.retargetTimer -= dt;
        agent.popTimer -= dt;

        if (agent.retargetTimer <= 0) {
          this.pickNextTarget(agent, isBossActive && agent.slotIndex <= 2);
        }

        if (agent.popTimer <= 0) {
          const plot = HOME_BASE_PLOTS[agent.slotIndex];
          agent.popTimer = 28 + Math.random() * 10;
          agent.homeVisitTimer = 4.5;
          agent.ballDiameter = band.minBall;
          if (plot) {
            agent.position.set(
              plot.origin.x + plot.pinataPadOffset.x,
              0,
              plot.origin.z + plot.pinataPadOffset.z
            );
            agent.currentWorld = 'w1';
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

          if (visibleHere) {
            const stepDist = Math.hypot(stepX, stepZ);
            const radius = agent.ballDiameter * 0.5;
            this.tmpDir.set(stepX, 0, stepZ).normalize();
            this.tmpAxis.copy(UP_AXIS).cross(this.tmpDir).normalize();
            this.tmpQuat.setFromAxisAngle(this.tmpAxis, stepDist / Math.max(0.5, radius));
            agent.ballVisual.shell.quaternion.premultiply(this.tmpQuat);

            // Q 版玩家角色跟在雪球后方推球
            const heading = Math.atan2(dx, dz);
            agent.avatarMesh.position.set(
              agent.position.x - (dx / dist) * (radius + 1.4),
              0,
              agent.position.z - (dz / dist) * (radius + 1.4)
            );
            agent.avatarMesh.rotation.y = heading;
          }
        } else if (agent.homeVisitTimer <= 0) {
          this.pickNextTarget(agent, isBossActive && agent.slotIndex <= 2);
        }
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
          agent.currentWorld,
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

    // 严格在所属世界 zRange 内高速滚球采集（绝不滞留南端/W1 出口处）
    const band = getWorldBand(agent.activePlayWorld);
    const x = (Math.random() * 2 - 1) * 72;
    const z = band.minZ + Math.random() * (band.maxZ - band.minZ);
    agent.targetPos.set(x, 0, z);
  }
}
