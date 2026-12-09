import * as THREE from 'three';
import type {
  BallSkinId,
  BouncePadConfig,
  FeverState,
  FireworkLauncherConfig,
  FragileWallConfig,
  IceWallGateConfig,
  MutationType,
  PetAnimMode,
  PetSpecies,
  PlayableWorldId,
  PlayerLocomotionMode,
  SizeTier,
  SnowballState,
  SpeedBoostZoneConfig,
  Vec3,
  WorldId,
  WorldPortalConfig,
  WorldUnlockGateConfig,
} from '../shared/types';
import { PET_SPECIES_LIST, getPetSpecies, getSpeciesByWorld, rollMutation } from '../config/pets';
import { FREE_BASELINE_CONFIG, PASS_CONFIGS, STARTER_PACK_CONFIG } from '../config/shop';
import { getSprintCooldownSec, getUpgradeValue } from '../config/upgrades';
import {
  HOME_BASE_PLOTS,
  PLAZA_CONFIG,
  UNIFIED_WORLD_BOUNDS,
  WORLDS_CONFIG,
  getWorldBounds,
  getWorldIdForPosition,
} from '../config/worlds';
import { disposeObject3DTree } from '../art3d';
import type { InputManager } from './InputManager';
import type { WorldManager } from './WorldManager';

export interface PetVisualAdapter {
  createPetMesh(speciesId: string, mutation: MutationType, sizeTier: SizeTier): THREE.Object3D;
  animatePet(mesh: THREE.Object3D, dt: number, mode: PetAnimMode): void;
}

export interface SnowballVisualAdapter {
  root: THREE.Group;
  shell: THREE.Group;
  setDiameter(diameter: number): void;
  setSkin(skinId: BallSkinId): void;
  setOpacity(opacity: number): void;
  addPetAttachment?: (mesh: THREE.Object3D, normal?: THREE.Vector3) => boolean;
  clearPetAttachments?: () => void;
  updateVisual?: (dt: number, isBoosting?: boolean) => void;
  setLocomotionMode?: (mode: PlayerLocomotionMode) => void;
  setSuperMagnetVisual?: (active: boolean) => void;
  triggerBeamPopVisual?: () => void;
}

export interface FieldPetEntity {
  id: string;
  worldId: PlayableWorldId;
  species: PetSpecies;
  mutation: MutationType;
  position: THREE.Vector3;
  basePosition: THREE.Vector3;
  heading: number;
  wanderTimer: number;
  stunnedUntil: number;
  beingPulled: boolean;
  mesh: THREE.Object3D | null;
}

export interface FieldFoodEntity {
  id: string;
  worldId: WorldId;
  position: THREE.Vector3;
  isGolden: boolean;
  diameterGain: number;
  noCoins?: boolean;
  beingPulled: boolean;
  mesh: THREE.Object3D | null;
}

export interface StuckPetRecord {
  speciesId: string;
  mutation: MutationType;
}

export interface RecallPopPayload {
  stuckPets: StuckPetRecord[];
  stuckFoodCount: number;
  hasStuckThiefBear: boolean;
  diameter: number;
  padWorldPos: THREE.Vector3;
  isFirstPop: boolean;
  feverActive: boolean;
  isBeamPop?: boolean;
  isFreeRecyclePad?: boolean;
  popWorldPos?: THREE.Vector3;
  sourceWorldId?: WorldId;
}

export interface PlayerStatModifiers {
  initialRadiusLevel: number;
  rollGrowthLevel: number;
  moveSpeedLevel: number;
  staminaBootsLevel?: number;
  hasPassA: boolean;
  hasPassB: boolean;
  hasPassC: boolean;
  hasPassD: boolean;
  hasPortableBeamAccess?: boolean;
  hasSuperMagnetAccess?: boolean;
  starterPackPurchased: boolean;
  auroraPartyActive: boolean;
  goldRainActive: boolean;
  firstPopCompleted: boolean;
  luckPotionActive?: boolean;
  growthPotionActive?: boolean;
}

export interface SnowballEventHooks {
  onStickPet?: (
    species: PetSpecies,
    mutation: MutationType,
    worldPos: Vec3,
    comboIndex: number
  ) => void;
  onEatFood?: (isGolden: boolean, worldPos: Vec3, gain: number) => void;
  onHitWorldGate?: (gate: WorldUnlockGateConfig, worldPos: Vec3) => boolean;
  onEnterUnlockedWorldGate?: (worldId: PlayableWorldId, worldPos: Vec3) => void;
  onIceWallShatter?: (wall: IceWallGateConfig, worldPos: Vec3) => void;
  onIceWallBlocked?: (wall: IceWallGateConfig, worldPos: Vec3) => void;
  onBoostTriggered?: (zone: SpeedBoostZoneConfig, worldPos: Vec3) => void;
  onBouncePadLaunch?: (pad: BouncePadConfig, worldPos: Vec3) => void;
  onBouncePadStun?: (pad: BouncePadConfig, stunnedCount: number, worldPos: Vec3) => void;
  onFireworkLaunch?: (launcher: FireworkLauncherConfig, worldPos: Vec3) => void;
  onEnterWorldPortal?: (portal: WorldPortalConfig, worldPos: Vec3) => void;
  onFeverTriggered?: (worldPos: Vec3) => void;
  onSprintStart?: (worldPos: Vec3) => void;
  onRecallPop?: (payload: RecallPopPayload) => void;
  onHitBoss?: (damage: number, worldPos: Vec3) => void;
  onCatchThiefBear?: (worldPos: Vec3) => void;
  onFullStickBump?: (worldPos: Vec3) => void;
  onBreakFragileWall?: (wall: FragileWallConfig, worldPos: Vec3) => void;
  onResetFragileWall?: (wallId: string) => void;
  onRejectObstacle?: (requiredDiameter: number, currentDiameter: number, worldPos: Vec3) => void;
  onSmartReplacePet?: (replaced: PetSpecies, picked: PetSpecies, worldPos: Vec3) => void;
  onPetTooBigReject?: (species: PetSpecies, currentDiameter: number, worldPos: Vec3) => void;
  onLocomotionModeChanged?: (mode: PlayerLocomotionMode) => void;
  onEnterFreeRecyclePad?: (worldId: PlayableWorldId, worldPos: Vec3) => void;
  onEnterFreeReturnPortal?: (worldId: PlayableWorldId, worldPos: Vec3) => void;
}

interface StuckVisualEntry {
  mesh: THREE.Object3D;
  normal: THREE.Vector3;
}

const UP_VEC = new THREE.Vector3(0, 1, 0);
const PLAYER_BASE_SLOT = 0;
const FEVER_TRIGGER_COMBO = 5;
const FEVER_COMBO_WINDOW_SEC = 4.0;
const FEVER_DURATION_SEC = 8.0;

/**
 * 黄金角度球面均匀分布向量（确保最多 25 只宠物均匀脚朝外贴在雪球表面）
 */
function getFibonacciSphereNormal(index: number, totalSlots = 25): THREE.Vector3 {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const y = 1 - ((index + 0.5) / totalSlots) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = goldenAngle * index;
  return new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta)).normalize();
}

/**
 * 核心假物理滚球控制器（方案 1 一体化无缝大世界）：
 * - 在 UNIFIED_WORLD_BOUNDS (x ∈ [-125, 145], z ∈ [-785, 155]) 内单滑行无缝滚球
 * - 移除旧冰墙与传送门阻挡，仅在未解锁的 3 座主题世界解锁大门 (z = -175 / -375 / -575) 检测撞门
 * - CFrame-like 叉乘平滑自转 + ScaleTo 膨胀 + 最多 25 只外露踢腿宠物
 * - Sticky Fever 8 秒狂热暴走 + Auto 安全巡航 + 0 CD 一键回 Slot 0 炫耀基地炸开
 */
export class SnowballController {
  private readonly scene: THREE.Scene;
  private readonly worldManager: WorldManager;
  private readonly ballVisual: SnowballVisualAdapter;
  private readonly petAdapter: PetVisualAdapter;
  private readonly hooks: SnowballEventHooks;

  public readonly position = new THREE.Vector3();
  private velocityX = 0;
  private velocityZ = 0;
  private verticalOffset = 0;
  private forcedVerticalOffset: number | null = null;
  private verticalVelocity = 0;
  private pendingBouncePad: BouncePadConfig | null = null;

  private diameter = 1.0;
  private visualDiameter = 1.0;
  private currentOpacity = 1.0;

  private stuckPets: StuckPetRecord[] = [];
  private visualStuckPets: StuckVisualEntry[] = [];
  private stuckFoodCount = 0;
  private hasStuckThiefBear = false;

  private boostRemainingSec = 0;
  private boostMultiplier = 1.0;
  private sprintCooldownSec = 0;
  private sprintActiveSec = 0;

  private isAutoRolling = false;
  private autoTargetPos = new THREE.Vector3();
  private autoPatrolAngle = 0;
  private isNearHomePad = false;

  private elapsedTime = 0;
  private currentActiveWorldId: WorldId = 'w1';
  private locomotionMode: PlayerLocomotionMode = 'walking';
  private gateBumpCooldown = 0;
  private fullBumpCooldown = 0;
  private bossHitCooldown = 0;
  private trailEmitTimer = 0;
  private fireworkCooldown = 0;
  private beamSplashCooldownSec = 0;
  private obstacleRejectCooldownSec = 0;
  private petRejectCooldownSec = 0;
  private islandRecycleCooldownSec = 0;
  private islandReturnPortalCooldownSec = 0;
  private stickComboCount = 0;
  private stickComboResetTimer = 0;
  private feverRemainingSec = 0;
  private fitnessWarmupRemainingSec = 0;

  private unlockedWorldsSet = new Set<PlayableWorldId>(['w1']);
  private brokenFragileWallIds = new Set<string>();
  private lastCreateFoodMesh: ((isGolden: boolean, worldId: WorldId) => THREE.Object3D) | null = null;

  // 野外宠物与食物实体池
  private fieldPets: FieldPetEntity[] = [];
  private fieldFoods: FieldFoodEntity[] = [];
  private readonly fieldGroup = new THREE.Group();
  private fieldSeedCounter = 1;

  // 偷货雪熊实体位置
  private activeThiefBear: {
    active: boolean;
    worldId: PlayableWorldId;
    position: THREE.Vector3;
  } = {
    active: false,
    worldId: 'w1',
    position: new THREE.Vector3(),
  };

  private bossActive = false;

  private modifiers: PlayerStatModifiers = {
    initialRadiusLevel: 1,
    rollGrowthLevel: 1,
    moveSpeedLevel: 1,
    staminaBootsLevel: 1,
    hasPassA: false,
    hasPassB: false,
    hasPassC: false,
    hasPassD: false,
    hasPortableBeamAccess: false,
    hasSuperMagnetAccess: false,
    starterPackPurchased: false,
    auroraPartyActive: false,
    goldRainActive: false,
    firstPopCompleted: false,
    luckPotionActive: false,
    growthPotionActive: false,
  };

  private currentSkinId: BallSkinId = 'snow_white';

  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpAxis = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();

  constructor(
    scene: THREE.Scene,
    worldManager: WorldManager,
    ballVisual: SnowballVisualAdapter,
    petAdapter: PetVisualAdapter,
    hooks: SnowballEventHooks = {}
  ) {
    this.scene = scene;
    this.worldManager = worldManager;
    this.ballVisual = ballVisual;
    this.petAdapter = petAdapter;
    this.hooks = hooks;

    this.scene.add(this.ballVisual.root);
    this.scene.add(this.fieldGroup);

    this.resetToWorldSpawn('plaza');
  }

  public setUnlockedWorlds(unlocked: readonly PlayableWorldId[]): void {
    this.unlockedWorldsSet = new Set<PlayableWorldId>(unlocked);
    this.unlockedWorldsSet.add('w1');
  }

  public setModifiers(mods: PlayerStatModifiers): void {
    const prevInitial = this.getFloorDiameterForWorld(this.currentActiveWorldId);
    this.modifiers = { ...mods };
    const nextInitial = this.getFloorDiameterForWorld(this.currentActiveWorldId);
    if (this.stuckPets.length === 0 && this.stuckFoodCount === 0 && this.diameter < nextInitial) {
      this.diameter = nextInitial;
    } else if (nextInitial > prevInitial && this.diameter < nextInitial) {
      this.diameter = nextInitial;
    }
    this.ballVisual.setSuperMagnetVisual?.(Boolean(mods.hasSuperMagnetAccess));
    this.refreshBallSkin();
  }

  public getLocomotionMode(): PlayerLocomotionMode {
    return this.locomotionMode;
  }

  public setLocomotionMode(mode: PlayerLocomotionMode, silent = false): void {
    if (this.locomotionMode === mode) return;
    this.locomotionMode = mode;
    this.ballVisual.setLocomotionMode?.(mode);
    if (!silent) {
      this.hooks.onLocomotionModeChanged?.(mode);
    }
  }

  public setAutoRolling(enabled: boolean): void {
    this.isAutoRolling = enabled;
  }

  public isAutoRollActive(): boolean {
    return this.isAutoRolling;
  }

  public setThiefBearTarget(active: boolean, worldId: PlayableWorldId, pos?: Vec3): void {
    this.activeThiefBear.active = active;
    this.activeThiefBear.worldId = worldId;
    if (pos) {
      this.activeThiefBear.position.set(pos.x, pos.y, pos.z);
    }
  }

  public setBossActive(active: boolean): void {
    this.bossActive = active;
  }

  public getBrokenWallIds(): Set<string> {
    return new Set<string>(this.brokenFragileWallIds);
  }

  public getFloorDiameterForWorld(worldId: WorldId): number {
    return Math.max(this.getInitialDiameter(), WORLDS_CONFIG[worldId].entryFloorDiameter ?? 1.2);
  }

  public getInitialDiameter(): number {
    let base = getUpgradeValue('initial_radius', this.modifiers.initialRadiusLevel);
    if (this.modifiers.starterPackPurchased) {
      base *= 1 + STARTER_PACK_CONFIG.initialDiameterBonusPct;
    }
    if (this.modifiers.hasPassA) {
      base *= 1 + (PASS_CONFIGS.pass_a.effects.initialDiameterBonusPct ?? 0.3);
    }
    return Number(base.toFixed(2));
  }

  public getMaxStickCapacity(): number {
    const base = FREE_BASELINE_CONFIG.freeMaxStickCapacity;
    if (this.modifiers.hasPassC) {
      return Math.round(base * (1 + (PASS_CONFIGS.pass_c.effects.ballPetCapacityBonusPct ?? 0.5)));
    }
    return base;
  }

  public refreshBallSkin(): void {
    const zoneId = getWorldIdForPosition(this.position.x, this.position.z);
    const zoneCfg = WORLDS_CONFIG[zoneId];
    const targetSkin: BallSkinId = this.modifiers.hasPassD
      ? 'aurora_nebula'
      : zoneCfg.mechanics.ballSkin;
    if (targetSkin !== this.currentSkinId) {
      this.currentSkinId = targetSkin;
      this.ballVisual.setSkin(targetSkin);
    }
  }

  public resetToWorldSpawn(worldId: WorldId): void {
    const cfg = WORLDS_CONFIG[worldId];
    this.currentActiveWorldId = worldId;
    this.position.set(
      cfg.center.x + cfg.spawnOffset.x,
      0,
      cfg.center.z + cfg.spawnOffset.z
    );
    this.velocityX = 0;
    this.velocityZ = 0;
    this.verticalOffset = 0;
    this.verticalVelocity = 0;
    this.pendingBouncePad = null;
    const floorDiameter = this.getFloorDiameterForWorld(worldId);
    if (this.stuckPets.length === 0 && this.stuckFoodCount === 0) {
      this.diameter = floorDiameter;
    } else {
      this.diameter = Math.max(this.diameter, floorDiameter);
    }
    this.visualDiameter = this.diameter;

    const isFloating = worldId === 'w2' || worldId === 'w3' || worldId === 'w4';
    const nextMode: PlayerLocomotionMode = isFloating ? 'rolling' : 'walking';
    this.locomotionMode = nextMode;
    this.ballVisual.setLocomotionMode?.(nextMode);

    this.refreshBallSkin();
    this.syncBallTransform();
  }

  /**
   * 越过起跑线回到中心广场时的自动回家炸宠保护（不瞬间拉回，宠与金币飞向 Slot 0 底座）
   */
  public cashoutAtHomePadWithoutTeleport(): RecallPopPayload | null {
    const hasRewards =
      this.stuckPets.length > 0 || this.stuckFoodCount > 0 || this.hasStuckThiefBear;
    if (!hasRewards) return null;

    const prevWorldId = this.currentActiveWorldId;
    const homePlot = HOME_BASE_PLOTS[PLAYER_BASE_SLOT]!;
    const padWorldPos = new THREE.Vector3(
      homePlot.origin.x + homePlot.pinataPadOffset.x,
      0,
      homePlot.origin.z + homePlot.pinataPadOffset.z
    );

    const payload: RecallPopPayload = {
      stuckPets: [...this.stuckPets],
      stuckFoodCount: this.stuckFoodCount,
      hasStuckThiefBear: this.hasStuckThiefBear,
      diameter: Number(this.diameter.toFixed(2)),
      padWorldPos: padWorldPos.clone(),
      isFirstPop: !this.modifiers.firstPopCompleted,
      feverActive: this.feverRemainingSec > 0,
      isBeamPop: false,
      popWorldPos: padWorldPos.clone(),
      sourceWorldId: prevWorldId,
    };

    this.clearStuckVisualPets();
    this.stuckPets = [];
    this.stuckFoodCount = 0;
    this.hasStuckThiefBear = false;
    this.stickComboCount = 0;
    this.stickComboResetTimer = 0;
    this.resetFragileWallsState();
    this.diameter = this.getFloorDiameterForWorld('w1');
    this.visualDiameter = this.diameter * 0.72;
    this.refreshBallSkin();
    this.syncBallTransform();

    this.hooks.onRecallPop?.(payload);
    return payload;
  }

  /**
   * 0 CD 一键回盘炸开：
   * 永久回到中心岛 Slot 0 自家圆盘位置并触发收获结算
   */
  public recallAndPop(): RecallPopPayload | null {
    const prevWorldId = this.currentActiveWorldId;
    const homePlot = HOME_BASE_PLOTS[PLAYER_BASE_SLOT]!;
    const padWorldPos = new THREE.Vector3(
      homePlot.origin.x + homePlot.pinataPadOffset.x,
      0,
      homePlot.origin.z + homePlot.pinataPadOffset.z
    );

    this.position.x = padWorldPos.x;
    this.position.z = padWorldPos.z;
    this.currentActiveWorldId = 'w1';
    this.velocityX = 0;
    this.velocityZ = 0;
    this.verticalOffset = 0;
    this.verticalVelocity = 0;
    this.pendingBouncePad = null;

    const hasRewards =
      this.stuckPets.length > 0 || this.stuckFoodCount > 0 || this.hasStuckThiefBear;

    const payload: RecallPopPayload = {
      stuckPets: [...this.stuckPets],
      stuckFoodCount: this.stuckFoodCount,
      hasStuckThiefBear: this.hasStuckThiefBear,
      diameter: Number(this.diameter.toFixed(2)),
      padWorldPos: padWorldPos.clone(),
      isFirstPop: !this.modifiers.firstPopCompleted && hasRewards,
      feverActive: this.feverRemainingSec > 0,
      isBeamPop: false,
      popWorldPos: padWorldPos.clone(),
      sourceWorldId: prevWorldId,
    };

    this.clearStuckVisualPets();
    this.stuckPets = [];
    this.stuckFoodCount = 0;
    this.hasStuckThiefBear = false;
    this.stickComboCount = 0;
    this.stickComboResetTimer = 0;
    this.resetFragileWallsState();
    this.diameter = this.getFloorDiameterForWorld('w1');
    this.visualDiameter = this.diameter * 0.72;
    this.setLocomotionMode('walking', true);
    this.refreshBallSkin();
    this.syncBallTransform();

    if (hasRewards && this.hooks.onRecallPop) {
      this.hooks.onRecallPop(payload);
    }

    return hasRewards ? payload : null;
  }

  /**
   * 浮岛原地光束炸宠 / 南端免费回收圈结算：保持玩家在当前 (x, z) 原地不动
   */
  public beamPopInPlace(
    activeWorldId: PlayableWorldId,
    options?: { fromFreePad?: boolean }
  ): RecallPopPayload | null {
    this.currentActiveWorldId = activeWorldId;
    this.velocityX = 0;
    this.velocityZ = 0;
    this.verticalOffset = 0;
    this.verticalVelocity = 0;
    this.pendingBouncePad = null;

    const hasRewards =
      this.stuckPets.length > 0 || this.stuckFoodCount > 0 || this.hasStuckThiefBear;
    if (!hasRewards) {
      return null;
    }

    const fromFreePad = Boolean(options?.fromFreePad);
    const hasPortableBeam = Boolean(this.modifiers.hasPortableBeamAccess);
    const prevStuckPetCount = this.stuckPets.length;
    const prevDiameter = this.diameter;
    const maxCap = this.getMaxStickCapacity();
    const popWorldPos = new THREE.Vector3(this.position.x, 0, this.position.z);

    const payload: RecallPopPayload = {
      stuckPets: [...this.stuckPets],
      stuckFoodCount: this.stuckFoodCount,
      hasStuckThiefBear: this.hasStuckThiefBear,
      diameter: Number(this.diameter.toFixed(2)),
      padWorldPos: popWorldPos.clone(),
      isFirstPop: !this.modifiers.firstPopCompleted,
      feverActive: this.feverRemainingSec > 0,
      isBeamPop: true,
      isFreeRecyclePad: fromFreePad,
      popWorldPos,
      sourceWorldId: activeWorldId,
    };

    this.clearStuckVisualPets();
    this.stuckPets = [];
    this.stuckFoodCount = 0;
    this.hasStuckThiefBear = false;
    this.stickComboCount = 0;
    this.stickComboResetTimer = 0;
    this.resetFragileWallsState();

    const floorDiameter = this.getFloorDiameterForWorld(activeWorldId);
    const keepHotStart = hasPortableBeam && !fromFreePad;
    this.diameter = keepHotStart
      ? Math.max(floorDiameter, Number((prevDiameter * 0.3).toFixed(2)))
      : floorDiameter;
    this.visualDiameter = this.diameter * 0.72;
    this.refreshBallSkin();
    this.syncBallTransform();

    if (!fromFreePad || hasPortableBeam) {
      this.ballVisual.triggerBeamPopVisual?.();
    }

    // P1 防刷溅糖机制：当携宠 >= 6 或满球且 12s 冷却就绪时在 12m 环形溅落 6 颗纯涨球径金糖
    if (
      (!fromFreePad || hasPortableBeam) &&
      (prevStuckPetCount >= 6 || prevStuckPetCount >= maxCap) &&
      this.beamSplashCooldownSec <= 0
    ) {
      this.beamSplashCooldownSec = 12;
      const bounds = getWorldBounds(activeWorldId);
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const sx = THREE.MathUtils.clamp(
          this.position.x + Math.cos(angle) * 12,
          bounds.minX + 3,
          bounds.maxX - 3
        );
        const sz = THREE.MathUtils.clamp(
          this.position.z + Math.sin(angle) * 12,
          bounds.minZ + 3,
          bounds.maxZ - 3
        );
        const worldPos = new THREE.Vector3(sx, 0.55, sz);
        const mesh = this.lastCreateFoodMesh ? this.lastCreateFoodMesh(true, activeWorldId) : null;
        if (mesh) {
          mesh.position.copy(worldPos);
          this.fieldGroup.add(mesh);
        }
        this.fieldFoods.push({
          id: `food_${this.fieldSeedCounter++}`,
          worldId: activeWorldId,
          position: worldPos,
          isGolden: true,
          diameterGain: 0.9,
          noCoins: true,
          beingPulled: false,
          mesh,
        });
      }
      while (this.fieldFoods.length > 28) {
        const nonSplashIdx = this.fieldFoods.findIndex((f) => !f.noCoins);
        const dropIdx = nonSplashIdx >= 0 ? nonSplashIdx : 0;
        const removed = this.fieldFoods.splice(dropIdx, 1)[0];
        if (removed?.mesh) {
          this.fieldGroup.remove(removed.mesh);
        }
      }
    }

    if (this.hooks.onRecallPop) {
      this.hooks.onRecallPop(payload);
    }

    return payload;
  }

  /**
   * 空降落地冲击波：击晕范围内野生宠并返回击晕数量
   */
  public stunNearbyPets(center: Vec3, radius: number, durationSec: number): number {
    const rSq = radius * radius;
    const maxCap = this.getMaxStickCapacity();
    let stunnedCount = 0;
    for (let i = 0; i < this.fieldPets.length; i++) {
      const pet = this.fieldPets[i]!;
      const dx = pet.position.x - center.x;
      const dz = pet.position.z - center.z;
      if (dx * dx + dz * dz <= rSq) {
        pet.stunnedUntil = Math.max(pet.stunnedUntil, this.elapsedTime + durationSec);
        if (this.diameter >= pet.species.minBallDiameter && this.stuckPets.length < maxCap) {
          pet.beingPulled = true;
        }
        stunnedCount++;
      }
    }
    return stunnedCount;
  }

  private resetFragileWallsState(): void {
    if (this.brokenFragileWallIds.size === 0) return;
    for (const wallId of this.brokenFragileWallIds) {
      this.hooks.onResetFragileWall?.(wallId);
    }
    this.brokenFragileWallIds.clear();
  }

  public triggerSprint(): boolean {
    if (this.sprintCooldownSec > 0) return false;
    this.sprintActiveSec = 1.6;
    this.sprintCooldownSec = getSprintCooldownSec(this.modifiers.staminaBootsLevel ?? 1);
    this.hooks.onSprintStart?.(this.getWorldCenterPosition());
    return true;
  }

  public addDiameterBonus(gain: number): void {
    if (gain > 0) {
      this.diameter = Math.min(45, this.diameter + gain);
    }
  }

  public applyTempBoost(multiplier: number, durationSec: number): void {
    this.boostMultiplier = Math.max(this.boostMultiplier, multiplier);
    this.boostRemainingSec = Math.max(this.boostRemainingSec, durationSec);
  }

  public setForcedVerticalOffset(y: number | null): void {
    this.forcedVerticalOffset = y;
    this.syncBallTransform();
  }

  public getActiveVerticalOffset(): number {
    return this.forcedVerticalOffset !== null
      ? Math.max(this.verticalOffset, this.forcedVerticalOffset)
      : this.verticalOffset;
  }

  public getWorldCenterPosition(): THREE.Vector3 {
    const r = this.visualDiameter * 0.5;
    return new THREE.Vector3(this.position.x, r + this.getActiveVerticalOffset(), this.position.z);
  }

  public getFeverState(): FeverState {
    const active = this.feverRemainingSec > 0;
    const chargePct = active
      ? Math.round((this.feverRemainingSec / FEVER_DURATION_SEC) * 100)
      : Math.min(100, Math.round((this.stickComboCount / FEVER_TRIGGER_COMBO) * 100));
    return {
      active,
      chargePct,
      comboCount: this.stickComboCount,
      remainingSec: Number(this.feverRemainingSec.toFixed(1)),
      durationSec: FEVER_DURATION_SEC,
    };
  }

  public grantFitnessWarmup(durationSec = 60): void {
    this.fitnessWarmupRemainingSec = Math.max(this.fitnessWarmupRemainingSec, durationSec);
  }

  public getFitnessWarmupRemainingSec(): number {
    return this.fitnessWarmupRemainingSec;
  }

  public getState(): SnowballState {
    const effectiveBoost = Math.max(this.boostRemainingSec, this.sprintActiveSec);
    return {
      diameter: Number(this.diameter.toFixed(2)),
      radius: Number((this.diameter * 0.5).toFixed(2)),
      stuckPetCount: this.stuckPets.length,
      maxStickCapacity: this.getMaxStickCapacity(),
      stuckFoodCount: this.stuckFoodCount,
      hasStuckThiefBear: this.hasStuckThiefBear,
      boostRemainingSec: Number(effectiveBoost.toFixed(1)),
      sprintCooldownSec: Number(this.sprintCooldownSec.toFixed(1)),
      isAutoRolling: this.isAutoRolling,
      isNearHomePad: this.isNearHomePad,
      skinId: this.currentSkinId,
      fever: this.getFeverState(),
      locomotionMode: this.locomotionMode,
      fitnessWarmupRemainingSec: Number(this.fitnessWarmupRemainingSec.toFixed(1)),
    };
  }

  public getFieldPets(): readonly FieldPetEntity[] {
    return this.fieldPets;
  }

  public getFieldFoods(): readonly FieldFoodEntity[] {
    return this.fieldFoods;
  }

  public getSceneEntityRefs(): {
    ballRoot: THREE.Group;
    fieldGroup: THREE.Group;
    position: THREE.Vector3;
  } {
    return {
      ballRoot: this.ballVisual.root,
      fieldGroup: this.fieldGroup,
      position: this.position,
    };
  }

  /**
   * 仅刷新当前所在世界 activeWorldId（plaza 归并刷新 w1 中心岛）：
   * 活跃实体上限 <= 28 食物 + <= 28 野生宠，移除并清理非当前世界的旧实体（0-GC 无 Set/filter 分配）
   */
  public ensureFieldPopulation(
    activeWorldId: WorldId,
    createFoodMesh: (isGolden: boolean, worldId: WorldId) => THREE.Object3D
  ): void {
    this.lastCreateFoodMesh = createFoodMesh;
    const targetPlayWorld: PlayableWorldId = activeWorldId === 'plaza' ? 'w1' : activeWorldId;

    // 1. 清理非当前世界的旧实体（0-GC 原地倒序移除）
    for (let i = this.fieldFoods.length - 1; i >= 0; i--) {
      const food = this.fieldFoods[i]!;
      if (food.worldId !== targetPlayWorld) {
        if (food.mesh) {
          this.fieldGroup.remove(food.mesh);
        }
        this.fieldFoods.splice(i, 1);
      }
    }
    for (let i = this.fieldPets.length - 1; i >= 0; i--) {
      const pet = this.fieldPets[i]!;
      if (pet.worldId !== targetPlayWorld) {
        if (pet.mesh) {
          this.fieldGroup.remove(pet.mesh);
          disposeObject3DTree(pet.mesh);
        }
        this.fieldPets.splice(i, 1);
      }
    }

    const cfg = WORLDS_CONFIG[targetPlayWorld];

    // 2. 补充当前世界食物（常驻 22 颗，叠加光束溅糖后严格 <= 28）
    const targetFoodCount = 22;
    while (this.fieldFoods.length < targetFoodCount) {
      const idx = this.fieldFoods.length;
      const isGolden = this.modifiers.goldRainActive || Math.random() < 0.14;
      const tierRoll = idx % 3 === 0 ? 0 : idx % 3 === 1 ? 1 : 2;
      const pos = this.pickFieldPosition(targetPlayWorld, tierRoll);
      const worldPos = new THREE.Vector3(pos.x, 0.55, pos.z);
      const mesh = createFoodMesh(isGolden, targetPlayWorld);
      mesh.position.copy(worldPos);
      mesh.visible = true;
      this.fieldGroup.add(mesh);

      this.fieldFoods.push({
        id: `food_${this.fieldSeedCounter++}`,
        worldId: targetPlayWorld,
        position: worldPos,
        isGolden,
        diameterGain: cfg.mechanics.foodDiameterGain * (isGolden ? 3 : 1),
        beingPulled: false,
        mesh,
      });
    }

    // 3. 补充当前世界野生宠（上限 <= 28）
    const targetPetCount = 24;
    if (this.fieldPets.length < targetPetCount) {
      const pool = getSpeciesByWorld(targetPlayWorld, false);
      const luck = this.getMutationLuckMultiplier();
      while (this.fieldPets.length < targetPetCount) {
        const species = this.pickWeightedSpecies(pool);
        const mutation = rollMutation(luck);
        const pos = this.pickFieldPosition(targetPlayWorld, species.zoneTier);
        const worldPos = new THREE.Vector3(pos.x, 0, pos.z);
        const mesh = this.petAdapter.createPetMesh(species.id, mutation, 'S');
        mesh.position.copy(worldPos);
        mesh.visible = true;
        this.fieldGroup.add(mesh);

        this.fieldPets.push({
          id: `fpet_${this.fieldSeedCounter++}`,
          worldId: targetPlayWorld,
          species,
          mutation,
          position: worldPos,
          basePosition: worldPos.clone(),
          heading: Math.random() * Math.PI * 2,
          wanderTimer: Math.random() * 3,
          stunnedUntil: 0,
          beingPulled: false,
          mesh,
        });
      }
    }
  }

  private getMutationLuckMultiplier(): number {
    let mult = 1;
    if (this.modifiers.hasPassD) {
      mult *= PASS_CONFIGS.pass_d.effects.mutationLuckMultiplier ?? 2;
    }
    if (this.modifiers.auroraPartyActive) {
      mult *= 2;
    }
    if (this.modifiers.luckPotionActive) {
      mult *= 2;
    }
    return mult;
  }

  private pickWeightedSpecies(pool: PetSpecies[]): PetSpecies {
    let total = 0;
    for (const sp of pool) total += sp.spawnWeight;
    let roll = Math.random() * total;
    for (const sp of pool) {
      roll -= sp.spawnWeight;
      if (roll <= 0) return sp;
    }
    return pool[0] ?? PET_SPECIES_LIST[0]!;
  }

  private pickFieldPosition(worldId: WorldId, zoneTier: 0 | 1 | 2): Vec3 {
    // 中心岛严格杜绝 z > -4 生成任何野宠或糖果（确保商业广场 100% 干净步行）
    if (worldId === 'plaza') {
      const anchor = PLAZA_CONFIG.bossPosition;
      const angle = Math.random() * Math.PI * 2;
      const dist = 10 + Math.random() * 18;
      return {
        x: THREE.MathUtils.clamp(anchor.x + Math.cos(angle) * dist, -58, 58),
        y: 0,
        z: THREE.MathUtils.clamp(anchor.z + Math.sin(angle) * dist, -64, -10),
      };
    }

    if (worldId === 'w1') {
      if (zoneTier === 0) {
        return {
          x: (Math.random() * 2 - 1) * 52,
          y: 0,
          z: -72 + Math.random() * 64, // [-72, -8]，严格 <= -4
        };
      }
      if (zoneTier === 1) {
        return {
          x: (Math.random() * 2 - 1) * 56,
          y: 0,
          z: -135 + Math.random() * 58,
        };
      }
      return {
        x: (Math.random() * 2 - 1) * 56,
        y: 0,
        z: -190 + Math.random() * 50,
      };
    }

    const cfg = WORLDS_CONFIG[worldId];
    const halfX = Math.max(24, cfg.boundsHalfSize.x - 16);
    const minZ = cfg.zRange.minZ + 14;
    const maxZ = cfg.zRange.maxZ - 14;
    const span = maxZ - minZ;
    const bandMin = minZ + ((2 - zoneTier) / 3) * span;
    const bandMax = bandMin + span / 3;
    return {
      x: cfg.center.x + (Math.random() * 2 - 1) * halfX,
      y: 0,
      z: cfg.center.z + bandMin + Math.random() * (bandMax - bandMin),
    };
  }

  /**
   * 帧更新：输入、单滑行碰撞、CFrame 叉乘自转、弹跳垫/烟花炮台、世界大门、吸宠粘宠、Auto 巡航
   */
  public update(
    dt: number,
    input: InputManager,
    createFoodMesh: (isGolden: boolean, worldId: WorldId) => THREE.Object3D,
    onTrailEmit?: (worldPos: Vec3, speed: number) => void
  ): void {
    const clampedDt = Math.min(0.05, dt);
    this.elapsedTime += clampedDt;
    this.gateBumpCooldown = Math.max(0, this.gateBumpCooldown - clampedDt);
    this.fullBumpCooldown = Math.max(0, this.fullBumpCooldown - clampedDt);
    this.bossHitCooldown = Math.max(0, this.bossHitCooldown - clampedDt);
    this.fireworkCooldown = Math.max(0, this.fireworkCooldown - clampedDt);
    this.beamSplashCooldownSec = Math.max(0, this.beamSplashCooldownSec - clampedDt);
    this.obstacleRejectCooldownSec = Math.max(0, this.obstacleRejectCooldownSec - clampedDt);
    this.petRejectCooldownSec = Math.max(0, this.petRejectCooldownSec - clampedDt);
    this.islandRecycleCooldownSec = Math.max(0, this.islandRecycleCooldownSec - clampedDt);
    this.islandReturnPortalCooldownSec = Math.max(0, this.islandReturnPortalCooldownSec - clampedDt);
    this.boostRemainingSec = Math.max(0, this.boostRemainingSec - clampedDt);
    this.sprintCooldownSec = Math.max(0, this.sprintCooldownSec - clampedDt);
    this.sprintActiveSec = Math.max(0, this.sprintActiveSec - clampedDt);
    if (this.fitnessWarmupRemainingSec > 0) {
      this.fitnessWarmupRemainingSec = Math.max(0, this.fitnessWarmupRemainingSec - clampedDt);
    }
    if (this.feverRemainingSec > 0) {
      this.feverRemainingSec = Math.max(0, this.feverRemainingSec - clampedDt);
    }
    if (this.stickComboResetTimer > 0) {
      this.stickComboResetTimer -= clampedDt;
      if (this.stickComboResetTimer <= 0) {
        this.stickComboCount = 0;
      }
    }

    const activeZoneId = getWorldIdForPosition(this.position.x, this.position.z);
    this.currentActiveWorldId = activeZoneId;
    const cfg = WORLDS_CONFIG[activeZoneId];
    const isFloating = activeZoneId === 'w2' || activeZoneId === 'w3' || activeZoneId === 'w4';

    // V4 Walking <-> Rolling 6m 迟滞状态机（仅中心岛切换，浮岛强制保持 rolling）
    if (isFloating) {
      this.setLocomotionMode('rolling');
    } else {
      const inBossCircle =
        Math.hypot(
          this.position.x - PLAZA_CONFIG.bossPosition.x,
          this.position.z - PLAZA_CONFIG.bossPosition.z
        ) <= 22;
      if (inBossCircle || this.position.z <= PLAZA_CONFIG.hysteresisRollZ) {
        if (this.locomotionMode !== 'rolling') {
          const floorD = this.getFloorDiameterForWorld('w1');
          if (this.diameter < floorD) this.diameter = floorD;
          this.setLocomotionMode('rolling');
        }
      } else if (!inBossCircle && this.position.z >= PLAZA_CONFIG.hysteresisWalkZ) {
        if (this.locomotionMode !== 'walking') {
          if (this.stuckPets.length > 0 || this.stuckFoodCount > 0 || this.hasStuckThiefBear) {
            this.cashoutAtHomePadWithoutTeleport();
          }
          this.setLocomotionMode('walking');
        }
      }
    }

    // 刷新当前所在世界野外实体
    this.ensureFieldPopulation(activeZoneId, createFoodMesh);

    if (input.consumeSprintPressed()) {
      this.triggerSprint();
    }

    // 1. 决定移动方向
    const manualInput = input.getMoveInput();
    let dirX = 0;
    let dirZ = 0;
    let isMoving = false;

    if (manualInput.hasInput) {
      dirX = manualInput.x;
      dirZ = manualInput.z;
      isMoving = true;
    } else if (this.isAutoRolling) {
      const autoDir = this.computeAutoRollDirection();
      dirX = autoDir.x;
      dirZ = autoDir.z;
      isMoving = Math.hypot(dirX, dirZ) > 0.05;
    }

    // 2. 合成实际速度（广场步行态 20+m/s，中轴黄金大道叠加 1.35x）
    const upgradeSpeed = getUpgradeValue('move_speed', this.modifiers.moveSpeedLevel);
    let speed =
      this.locomotionMode === 'walking'
        ? Math.max(20, upgradeSpeed * 1.1)
        : upgradeSpeed * cfg.mechanics.baseMoveSpeed;
    if (
      !isFloating &&
      Math.abs(this.position.x) <= PLAZA_CONFIG.boulevardHalfWidth &&
      this.position.z >= PLAZA_CONFIG.startLineZ &&
      this.position.z <= 32
    ) {
      speed *= PLAZA_CONFIG.boulevardSpeedMultiplier;
    }
    if (this.fitnessWarmupRemainingSec > 0) {
      speed *= 1.25;
    }
    if (!manualInput.hasInput && this.isAutoRolling && this.modifiers.hasPassB) {
      speed *= PASS_CONFIGS.pass_b.effects.autoRollSpeedMultiplier ?? 2.0;
    }
    if (this.boostRemainingSec > 0) {
      speed *= this.boostMultiplier;
    }
    if (this.sprintActiveSec > 0) {
      speed *= 1.55;
    }
    if (this.feverRemainingSec > 0) {
      speed *= 1.35;
    }
    if (this.modifiers.auroraPartyActive) {
      speed *= 1.3;
    }

    const targetVx = isMoving ? dirX * speed : 0;
    const targetVz = isMoving ? dirZ * speed : 0;
    const accel = isMoving ? 11 : 9;
    const blend = 1 - Math.exp(-accel * clampedDt);
    this.velocityX = THREE.MathUtils.lerp(this.velocityX, targetVx, blend);
    this.velocityZ = THREE.MathUtils.lerp(this.velocityZ, targetVz, blend);

    // 3. 单滑行轴向分离碰撞（步行态用紧凑 0.45m 半径绝不卡门口）
    const prevX = this.position.x;
    const prevZ = this.position.z;
    const radius =
      this.locomotionMode === 'walking' ? 0.5 : Math.max(0.5, this.diameter * 0.5);

    const stepX = this.velocityX * clampedDt;
    if (Math.abs(stepX) > 1e-5) {
      const tryX = this.position.x + stepX;
      if (this.canOccupyPosition(tryX, this.position.z, radius)) {
        this.position.x = tryX;
      } else {
        this.velocityX = 0;
      }
    }

    const stepZ = this.velocityZ * clampedDt;
    if (Math.abs(stepZ) > 1e-5) {
      const tryZ = this.position.z + stepZ;
      if (this.canOccupyPosition(this.position.x, tryZ, radius)) {
        this.position.z = tryZ;
      } else {
        this.velocityZ = 0;
      }
    }

    // 4. W2 弹跳垫 / W4 烟花炮台 垂直抛物线更新
    if (this.verticalOffset > 0 || this.verticalVelocity !== 0) {
      this.verticalOffset += this.verticalVelocity * clampedDt;
      this.verticalVelocity -= 34 * clampedDt;
      if (this.verticalOffset <= 0) {
        this.verticalOffset = 0;
        this.verticalVelocity = 0;
        if (this.pendingBouncePad) {
          this.triggerBouncePadLandingStun(this.pendingBouncePad);
          this.pendingBouncePad = null;
        }
      }
    }

    // 5. CFrame-like 叉乘平滑自转
    const movedDx = this.position.x - prevX;
    const movedDz = this.position.z - prevZ;
    const movedDist = Math.hypot(movedDx, movedDz);

    this.visualDiameter = THREE.MathUtils.lerp(
      this.visualDiameter,
      this.diameter,
      1 - Math.exp(-10 * clampedDt)
    );
    const visualRadius = Math.max(0.4, this.visualDiameter * 0.5);

    if (
      this.locomotionMode === 'rolling' &&
      movedDist > 0.0002 &&
      this.verticalOffset < 0.25
    ) {
      this.tmpDir.set(movedDx, 0, movedDz).normalize();
      this.tmpAxis.copy(UP_VEC).cross(this.tmpDir).normalize();
      const angle = movedDist / visualRadius;
      this.tmpQuat.setFromAxisAngle(this.tmpAxis, angle);
      this.ballVisual.shell.quaternion.premultiply(this.tmpQuat);
    }

    // 6. 滚球拖尾粒子回调（仅滚动状态触发）
    const speedMag = movedDist / Math.max(0.001, clampedDt);
    this.trailEmitTimer += clampedDt;
    if (
      this.locomotionMode === 'rolling' &&
      speedMag > 4 &&
      this.verticalOffset < 0.3 &&
      this.trailEmitTimer >= 0.055
    ) {
      this.trailEmitTimer = 0;
      onTrailEmit?.({ x: this.position.x, y: 0.25, z: this.position.z }, speedMag);
    }

    // 7. 靠近他人基地自动 40% 半透明（防止遮挡他人神兽展台）
    const nearOther = this.worldManager.isNearOtherBase(activeZoneId, this.position, PLAYER_BASE_SLOT);
    const targetAlpha = nearOther ? 0.4 : 1.0;
    this.currentOpacity = THREE.MathUtils.lerp(
      this.currentOpacity,
      targetAlpha,
      1 - Math.exp(-12 * clampedDt)
    );
    this.ballVisual.setOpacity(this.currentOpacity);

    // 8. 检查自家回盘距离 & 走进自动炸开
    this.updateHomePadStatus();

    // 9. 检查全图斜坡/霓虹光门、W2 弹跳垫、W4 烟花炮台、广场 Boss 撞击、偷货雪熊
    this.checkWorldZonesAndSpecials();

    // 10. 更新野外宠物游走与磁力吸附粘取 + 吃食物急速增肥
    const isManualControl = manualInput.hasInput || !this.isAutoRolling;
    this.updateFieldEntities(activeZoneId, clampedDt, isManualControl);

    // 11. 更新球面 25 只附着宠物的踢腿动画与实时球径贴合
    this.updateStuckPetVisuals(clampedDt, visualRadius);

    // 12. 同步整体视觉 Transform（如跨区自动切换球皮肤）
    this.refreshBallSkin();
    this.syncBallTransform();
  }

  private canOccupyPosition(worldX: number, worldZ: number, radius: number): boolean {
    const activeWorld = this.currentActiveWorldId;
    const bounds = getWorldBounds(activeWorld);
    const minX = bounds.minX + radius;
    const maxX = bounds.maxX - radius;
    const minZ = bounds.minZ + radius;
    const maxZ = bounds.maxZ - radius;

    if (worldX < minX || worldX > maxX || worldZ < minZ || worldZ > maxZ) {
      return false;
    }

    // 检测当前所在世界北端的下一世界解锁大门（w1->w2, w2->w3, w3->w4）
    const hostPlayable: PlayableWorldId = activeWorld === 'plaza' ? 'w1' : activeWorld;
    const nextWorldId: PlayableWorldId | null =
      hostPlayable === 'w1'
        ? 'w2'
        : hostPlayable === 'w2'
          ? 'w3'
          : hostPlayable === 'w3'
            ? 'w4'
            : null;
    if (nextWorldId) {
      const gate = WORLDS_CONFIG[nextWorldId].unlockGate;
      if (gate) {
        const hostCenter = WORLDS_CONFIG[hostPlayable].center;
        const gateWorldZ = hostCenter.z + gate.z;
        if (worldZ < gateWorldZ + radius + 1.8) {
          if (!this.unlockedWorldsSet.has(nextWorldId)) {
            if (this.gateBumpCooldown <= 0) {
              this.gateBumpCooldown = 0.85;
              const unlockedNow = this.hooks.onHitWorldGate?.(gate, {
                x: worldX,
                y: 2.2,
                z: gateWorldZ,
              });
              if (unlockedNow || this.unlockedWorldsSet.has(nextWorldId)) {
                return true;
              }
            }
            return false;
          }

          if (this.gateBumpCooldown <= 0) {
            this.gateBumpCooldown = 1.2;
            this.hooks.onEnterUnlockedWorldGate?.(nextWorldId, {
              x: worldX,
              y: 2.2,
              z: gateWorldZ,
            });
          }
          return true;
        }
      }
    }

    return true;
  }

  private computeAutoRollDirection(): { x: number; z: number } {
    const activePlayWorld: PlayableWorldId =
      this.currentActiveWorldId === 'plaza' ? 'w1' : this.currentActiveWorldId;
    const isFloating =
      activePlayWorld === 'w2' || activePlayWorld === 'w3' || activePlayWorld === 'w4';

    // 在广场步行态开启 Auto 时，先沿中轴黄金大道穿过起跑拱门开滚
    if (!isFloating && this.locomotionMode === 'walking') {
      const dx = 0 - this.position.x;
      const dz = -18 - this.position.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) return { x: 0, z: -1 };
      return { x: dx / len, z: dz / len };
    }

    const maxCap = this.getMaxStickCapacity();
    if (
      this.stuckPets.length >= maxCap ||
      (this.hasStuckThiefBear && this.stuckPets.length >= 2)
    ) {
      if (isFloating) {
        if (this.modifiers.hasPortableBeamAccess && this.modifiers.hasSuperMagnetAccess) {
          this.beamPopInPlace(activePlayWorld);
          return { x: 0, z: 0 };
        }

        // 仅 P2 或免费 Auto：顺最近东西 O-Ring 滑向南端免费回收炸宠圈 (0, +86)
        const cfg = WORLDS_CONFIG[activePlayWorld];
        const padCfg = cfg.islandPads;
        const padX = cfg.center.x + (padCfg?.recyclePadOffset.x ?? 0);
        const padZ = cfg.center.z + (padCfg?.recyclePadOffset.z ?? 86);
        let targetX = padX;
        let targetZ = padZ;
        if (this.position.z < cfg.center.z + 52 && Math.abs(this.position.x - cfg.center.x) > 18) {
          const sideSign = this.position.x >= cfg.center.x ? 1 : -1;
          targetX = cfg.center.x + sideSign * 68;
          targetZ = cfg.center.z + 62;
        }
        if (!this.modifiers.hasSuperMagnetAccess && this.fullBumpCooldown <= 0) {
          this.fullBumpCooldown = 3.5;
          this.hooks.onFullStickBump?.(this.getWorldCenterPosition());
        }
        const dx = targetX - this.position.x;
        const dz = targetZ - this.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.0) return { x: 0, z: 0 };
        return { x: dx / dist, z: dz / dist };
      }

      if (this.modifiers.hasPortableBeamAccess && this.modifiers.hasSuperMagnetAccess) {
        this.recallAndPop();
        return { x: 0, z: 0 };
      }

      // W1 满球后滑回起跑线南侧触发 Auto-Cashout Guard
      const dx = 0 - this.position.x;
      const dz = 10 - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.0) return { x: 0, z: 0 };
      return { x: dx / dist, z: dz / dist };
    }

    // 锁定在当前所在世界：优先向当前岛内可粘最高产值宠滚去，其次找最近食物
    const safeMinZ = this.getSafeUnlockedMinZ(activePlayWorld);
    let bestPetScore = -Infinity;
    let foundTarget = false;

    if (this.stuckPets.length < maxCap) {
      for (let i = 0; i < this.fieldPets.length; i++) {
        const pet = this.fieldPets[i]!;
        if (pet.worldId !== activePlayWorld) continue;
        if (pet.position.z < safeMinZ) continue;
        if (this.diameter < pet.species.minBallDiameter) continue;
        const dx = pet.position.x - this.position.x;
        const dz = pet.position.z - this.position.z;
        const dist = Math.hypot(dx, dz);
        const score = pet.species.baseCoinsPerSec / (1 + dist * 0.04);
        if (score > bestPetScore) {
          bestPetScore = score;
          this.autoTargetPos.copy(pet.position);
          foundTarget = true;
        }
      }
    }

    if (!foundTarget) {
      let bestDistSq = Infinity;
      for (let i = 0; i < this.fieldFoods.length; i++) {
        const food = this.fieldFoods[i]!;
        if (food.worldId !== activePlayWorld) continue;
        if (food.position.z < safeMinZ) continue;
        const dx = food.position.x - this.position.x;
        const dz = food.position.z - this.position.z;
        const dSq = (dx * dx + dz * dz) * (food.isGolden ? 0.65 : 1);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          this.autoTargetPos.copy(food.position);
          foundTarget = true;
        }
      }
    }

    if (!foundTarget) {
      const center = WORLDS_CONFIG[activePlayWorld].center;
      this.autoPatrolAngle += 0.025;
      this.autoTargetPos.set(
        center.x + Math.cos(this.autoPatrolAngle) * 42,
        0,
        center.z + (isFloating ? 0 : -45) + Math.sin(this.autoPatrolAngle) * 36
      );
    }

    const dx = this.autoTargetPos.x - this.position.x;
    const dz = this.autoTargetPos.z - this.position.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return { x: 0, z: 0 };
    return { x: dx / len, z: dz / len };
  }

  private getSafeUnlockedMinZ(activePlayWorld: PlayableWorldId): number {
    const nextWorldId: PlayableWorldId | null =
      activePlayWorld === 'w1'
        ? 'w2'
        : activePlayWorld === 'w2'
          ? 'w3'
          : activePlayWorld === 'w3'
            ? 'w4'
            : null;
    if (nextWorldId && !this.unlockedWorldsSet.has(nextWorldId)) {
      const gate = WORLDS_CONFIG[nextWorldId].unlockGate;
      if (gate) {
        return WORLDS_CONFIG[activePlayWorld].center.z + gate.z + 10;
      }
    }
    return getWorldBounds(activePlayWorld).minZ + 10;
  }

  private updateHomePadStatus(): void {
    if (this.currentActiveWorldId !== 'w1' && this.currentActiveWorldId !== 'plaza') {
      this.isNearHomePad = false;
      return;
    }
    const home = HOME_BASE_PLOTS[PLAYER_BASE_SLOT]!;
    const padX = home.origin.x + home.pinataPadOffset.x;
    const padZ = home.origin.z + home.pinataPadOffset.z;
    const distSq =
      (this.position.x - padX) * (this.position.x - padX) +
      (this.position.z - padZ) * (this.position.z - padZ);
    const wasNear = this.isNearHomePad;
    this.isNearHomePad = distSq < 8.5 * 8.5;

    if (
      !wasNear &&
      this.isNearHomePad &&
      (this.stuckPets.length > 0 || this.hasStuckThiefBear)
    ) {
      this.recallAndPop();
    }
  }

  private checkWorldZonesAndSpecials(): void {
    const radius = this.diameter * 0.5;
    const hostPlayable: PlayableWorldId =
      this.currentActiveWorldId === 'plaza' ? 'w1' : this.currentActiveWorldId;
    const wCfg = WORLDS_CONFIG[hostPlayable];
    const cx = wCfg.center.x;
    const cz = wCfg.center.z;

    // 1. 当前世界加速斜坡 / 霓虹加速光门 / 龙坡（局部坐标 + center）
    for (let i = 0; i < wCfg.boostZones.length; i++) {
      const zone = wCfg.boostZones[i]!;
      const zx = cx + zone.position.x;
      const zz = cz + zone.position.z;
      const halfW = zone.size.x * 0.5 + radius * 0.5;
      const halfD = zone.size.z * 0.5 + radius * 0.5;
      if (Math.abs(this.position.x - zx) < halfW && Math.abs(this.position.z - zz) < halfD) {
        const wasBoosted = this.boostRemainingSec > 0.5;
        this.boostRemainingSec = zone.durationSec;
        this.boostMultiplier = Math.max(this.boostMultiplier, zone.speedMultiplier);
        if (!wasBoosted) {
          this.hooks.onBoostTriggered?.(zone, this.getWorldCenterPosition());
        }
      }
    }

    // 2. 当前世界半宽可绕行脆障墙 AABB 判定（局部坐标 + center）
    const fragileWalls = wCfg.fragileWalls;
    if (fragileWalls && fragileWalls.length > 0) {
      const bounds = getWorldBounds(this.currentActiveWorldId);
      for (let i = 0; i < fragileWalls.length; i++) {
        const wall = fragileWalls[i]!;
        if (this.brokenFragileWallIds.has(wall.id)) continue;
        const wx = cx + wall.position.x;
        const wz = cz + wall.position.z;
        const halfW = wall.size.x * 0.5 + radius;
        const halfD = wall.size.z * 0.5 + radius;
        if (Math.abs(this.position.x - wx) < halfW && Math.abs(this.position.z - wz) < halfD) {
          if (this.diameter >= wall.requiredDiameter) {
            this.brokenFragileWallIds.add(wall.id);
            this.applyTempBoost(wall.boostMultiplier, wall.boostDurationSec);
            this.hooks.onBreakFragileWall?.(wall, { x: wx, y: 2.5, z: wz });
          } else {
            const penX = halfW - Math.abs(this.position.x - wx);
            const penZ = halfD - Math.abs(this.position.z - wz);
            if (penX < penZ) {
              const signX = this.position.x >= wx ? 1 : -1;
              this.position.x = THREE.MathUtils.clamp(
                wx + signX * (halfW + 0.2),
                bounds.minX + radius,
                bounds.maxX - radius
              );
              this.velocityX = signX * Math.max(7, Math.abs(this.velocityX) * 0.55);
            } else {
              const signZ = this.position.z >= wz ? 1 : -1;
              this.position.z = THREE.MathUtils.clamp(
                wz + signZ * (halfD + 0.2),
                bounds.minZ + radius,
                bounds.maxZ - radius
              );
              this.velocityZ = signZ * Math.max(7, Math.abs(this.velocityZ) * 0.55);
            }
            if (this.obstacleRejectCooldownSec <= 0) {
              this.obstacleRejectCooldownSec = 0.75;
              this.hooks.onRejectObstacle?.(wall.requiredDiameter, this.diameter, {
                x: wx,
                y: 2.5,
                z: wz,
              });
            }
          }
        }
      }
    }

    // 3. W2 椰林弹跳垫 & W4 跨年烟花炮台冲天弹射（局部坐标 + center）
    if (this.verticalOffset <= 0.05 && this.verticalVelocity <= 0) {
      if (hostPlayable === 'w2') {
        for (let i = 0; i < wCfg.bouncePads.length; i++) {
          const pad = wCfg.bouncePads[i]!;
          const px = cx + pad.position.x;
          const pz = cz + pad.position.z;
          const distSq =
            (this.position.x - px) * (this.position.x - px) +
            (this.position.z - pz) * (this.position.z - pz);
          if (distSq <= (pad.radius + radius * 0.45) * (pad.radius + radius * 0.45)) {
            this.verticalVelocity = Math.sqrt(2 * 34 * pad.launchHeight);
            this.verticalOffset = 0.1;
            this.pendingBouncePad = pad;
            this.hooks.onBouncePadLaunch?.(pad, { x: px, y: 0.5, z: pz });
            break;
          }
        }
      }

      if (this.fireworkCooldown <= 0 && hostPlayable === 'w4') {
        for (let i = 0; i < wCfg.fireworkLaunchers.length; i++) {
          const fw = wCfg.fireworkLaunchers[i]!;
          const fx = cx + fw.position.x;
          const fz = cz + fw.position.z;
          const distSq =
            (this.position.x - fx) * (this.position.x - fx) +
            (this.position.z - fz) * (this.position.z - fz);
          if (distSq <= (fw.radius + radius * 0.45) * (fw.radius + radius * 0.45)) {
            this.fireworkCooldown = 1.8;
            this.verticalVelocity = Math.sqrt(2 * 34 * fw.launchHeight);
            this.verticalOffset = 0.14;
            this.boostRemainingSec = Math.max(this.boostRemainingSec, fw.boostDurationSec);
            this.boostMultiplier = Math.max(this.boostMultiplier, fw.speedBoostMultiplier);
            this.diameter = Math.min(45, this.diameter + fw.bonusDiameterGain);
            this.hooks.onFireworkLaunch?.(fw, { x: fx, y: 1.2, z: fz });
            break;
          }
        }
      }
    }

    // 4. 浮岛南端免费物理回收圈 & 免费回大厅传送门 (w2/w3/w4)
    if (
      (hostPlayable === 'w2' || hostPlayable === 'w3' || hostPlayable === 'w4') &&
      wCfg.islandPads
    ) {
      const pads = wCfg.islandPads;
      const rx = cx + pads.recyclePadOffset.x;
      const rz = cz + pads.recyclePadOffset.z;
      const rDistSq = (this.position.x - rx) * (this.position.x - rx) + (this.position.z - rz) * (this.position.z - rz);
      if (
        rDistSq <= pads.recyclePadRadius * pads.recyclePadRadius &&
        this.islandRecycleCooldownSec <= 0 &&
        (this.stuckPets.length > 0 || this.stuckFoodCount > 0 || this.hasStuckThiefBear)
      ) {
        this.islandRecycleCooldownSec = 1.5;
        this.hooks.onEnterFreeRecyclePad?.(hostPlayable, { x: rx, y: 0.4, z: rz });
        this.beamPopInPlace(hostPlayable, { fromFreePad: true });
      }

      const px = cx + pads.returnPortalOffset.x;
      const pz = cz + pads.returnPortalOffset.z;
      const pDistSq = (this.position.x - px) * (this.position.x - px) + (this.position.z - pz) * (this.position.z - pz);
      if (
        pDistSq <= pads.returnPortalRadius * pads.returnPortalRadius &&
        this.islandReturnPortalCooldownSec <= 0
      ) {
        this.islandReturnPortalCooldownSec = 2.0;
        this.hooks.onEnterFreeReturnPortal?.(hostPlayable, { x: px, y: 0.4, z: pz });
      }
    }

    // 5. 偷货雪熊直接用球碾粘（仅滚动状态生效；P2 超导磁吸扩大抓取半径）
    if (
      this.locomotionMode === 'rolling' &&
      hostPlayable === 'w1' &&
      this.activeThiefBear.active &&
      !this.hasStuckThiefBear
    ) {
      const dx = this.position.x - this.activeThiefBear.position.x;
      const dz = this.position.z - this.activeThiefBear.position.z;
      const grabR = radius + (this.modifiers.hasSuperMagnetAccess ? 6.5 : 2.6);
      if (dx * dx + dz * dz <= grabR * grabR) {
        this.hasStuckThiefBear = true;
        this.activeThiefBear.active = false;
        this.diameter += 1.2;
        this.hooks.onCatchThiefBear?.({
          x: this.activeThiefBear.position.x,
          y: 1.5,
          z: this.activeThiefBear.position.z,
        });
      }
    }

    // 6. 东侧 50m 大嘴 Boss 撞击（中心岛生效）
    if (
      this.locomotionMode === 'rolling' &&
      hostPlayable === 'w1' &&
      this.bossActive &&
      this.bossHitCooldown <= 0
    ) {
      const bx = PLAZA_CONFIG.bossPosition.x;
      const bz = PLAZA_CONFIG.bossPosition.z;
      const dx = this.position.x - bx;
      const dz = this.position.z - bz;
      const hitDist = radius + 15.5;
      if (dx * dx + dz * dz <= hitDist * hitDist) {
        this.bossHitCooldown = 0.45;
        const dmg = Math.round(120 + this.diameter * 45 + this.stuckPets.length * 35);
        this.hooks.onHitBoss?.(dmg, { x: bx, y: 12, z: bz - 8 });
      }
    }
  }

  private triggerBouncePadLandingStun(pad: BouncePadConfig): void {
    const centerX = this.position.x;
    const centerZ = this.position.z;
    const stunR2 = pad.stunRadius * pad.stunRadius;
    let stunnedCount = 0;

    for (const pet of this.fieldPets) {
      if (pet.worldId !== 'w2') continue;
      const dx = pet.position.x - centerX;
      const dz = pet.position.z - centerZ;
      if (dx * dx + dz * dz <= stunR2) {
        pet.stunnedUntil = this.elapsedTime + 3.5;
        if (this.diameter >= pet.species.minBallDiameter) {
          pet.beingPulled = true;
        }
        stunnedCount++;
      }
    }

    this.hooks.onBouncePadStun?.(pad, stunnedCount, {
      x: centerX,
      y: 0.4,
      z: centerZ,
    });
  }

  private updateFieldEntities(activeZoneId: WorldId, dt: number, isManualControl: boolean): void {
    const cfg = WORLDS_CONFIG[activeZoneId];
    const isWalking = this.locomotionMode === 'walking';
    const radius = this.diameter * 0.5;
    const feverMagnetBonus = this.feverRemainingSec > 0 ? 0.45 : 0;
    const superMagnetBonus = this.modifiers.hasSuperMagnetAccess
      ? (PASS_CONFIGS.pass_b.effects.superMagnetRadiusBonusPct ?? 0.65)
      : 0;
    const magnetMult =
      1 +
      cfg.mechanics.gravityMagnetBonus +
      feverMagnetBonus +
      superMagnetBonus +
      (this.modifiers.hasPassA ? PASS_CONFIGS.pass_a.effects.magnetRadiusBonusPct ?? 0.5 : 0);
    const magnetRadius = isWalking ? 0 : (radius + 1.5) * magnetMult;
    const pickupRadius = isWalking ? 0 : radius + 0.95;

    const growthMult =
      getUpgradeValue('roll_growth', this.modifiers.rollGrowthLevel) *
      (isManualControl && this.modifiers.hasPassA
        ? PASS_CONFIGS.pass_a.effects.manualGrowthMultiplier ?? 2.0
        : 1) *
      (this.feverRemainingSec > 0 ? 1.6 : 1) *
      (this.modifiers.auroraPartyActive ? 1.3 : 1) *
      (this.modifiers.growthPotionActive ? 2.0 : 1);

    // 1. 食物吸收与急速膨胀
    for (let i = this.fieldFoods.length - 1; i >= 0; i--) {
      const food = this.fieldFoods[i]!;
      const zDist = Math.abs(food.position.z - this.position.z);
      if (zDist > 165) continue;

      const dx = this.position.x - food.position.x;
      const dz = this.position.z - food.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= magnetRadius || food.beingPulled) {
        food.beingPulled = true;
        const pullSpeed = Math.max(18, radius * 4);
        if (dist > 0.01) {
          food.position.x += (dx / dist) * pullSpeed * dt;
          food.position.z += (dz / dist) * pullSpeed * dt;
        }
      }

      if (food.mesh) {
        food.mesh.position.set(
          food.position.x,
          0.55 + Math.sin(this.elapsedTime * 3.5 + i) * 0.16,
          food.position.z
        );
        food.mesh.rotation.y += dt * 2.2;
      }

      if (!isWalking && dist <= pickupRadius) {
        const gain = food.diameterGain * growthMult;
        this.diameter = Math.min(45, this.diameter + gain);
        if (!food.noCoins) {
          this.stuckFoodCount += 1;
        }
        if (this.stickComboCount > 0) {
          this.stickComboResetTimer = FEVER_COMBO_WINDOW_SEC;
        }
        this.hooks.onEatFood?.(food.isGolden, food.position.clone(), gain);
        if (food.mesh) {
          this.fieldGroup.remove(food.mesh);
        }
        this.fieldFoods.splice(i, 1);
      }
    }

    // 2. 野外宠物游走与粘附（含满仓智能挤出替换与过大宠轻弹拒粘反馈）
    const maxCap = this.getMaxStickCapacity();
    const bounds = getWorldBounds(activeZoneId);
    for (let i = this.fieldPets.length - 1; i >= 0; i--) {
      const pet = this.fieldPets[i]!;
      const zDist = Math.abs(pet.position.z - this.position.z);
      if (zDist > 220) continue;

      const dx = this.position.x - pet.position.x;
      const dz = this.position.z - pet.position.z;
      const dist = Math.hypot(dx, dz);
      const canStickDirect =
        !isWalking &&
        this.stuckPets.length < maxCap &&
        this.diameter >= pet.species.minBallDiameter;

      if (canStickDirect && (dist <= magnetRadius || pet.beingPulled)) {
        pet.beingPulled = true;
        const pullSpeed = Math.max(22, radius * 4.5);
        if (dist > 0.01) {
          pet.position.x += (dx / dist) * pullSpeed * dt;
          pet.position.z += (dz / dist) * pullSpeed * dt;
        }
      } else if (this.elapsedTime >= pet.stunnedUntil) {
        pet.wanderTimer -= dt;
        if (pet.wanderTimer <= 0) {
          pet.wanderTimer = 1.6 + Math.random() * 2.5;
          const toOriginX = pet.basePosition.x - pet.position.x;
          const toOriginZ = pet.basePosition.z - pet.position.z;
          if (Math.hypot(toOriginX, toOriginZ) > 10) {
            pet.heading = Math.atan2(toOriginX, toOriginZ);
          } else {
            pet.heading += (Math.random() - 0.5) * 2.4;
          }
        }
        const walkSpeed = 2.6;
        pet.position.x += Math.sin(pet.heading) * walkSpeed * dt;
        pet.position.z += Math.cos(pet.heading) * walkSpeed * dt;
      }

      if (pet.mesh) {
        pet.mesh.position.set(pet.position.x, 0, pet.position.z);
        pet.mesh.rotation.y = pet.heading;
        this.petAdapter.animatePet(
          pet.mesh,
          dt,
          this.elapsedTime < pet.stunnedUntil ? 'stuck' : 'run'
        );
      }

      if (canStickDirect && dist <= pickupRadius) {
        this.stuckPets.push({
          speciesId: pet.species.id,
          mutation: pet.mutation,
        });
        this.stickComboCount += 1;
        this.stickComboResetTimer = FEVER_COMBO_WINDOW_SEC;
        if (this.stickComboCount >= FEVER_TRIGGER_COMBO) {
          const wasActive = this.feverRemainingSec > 0;
          this.feverRemainingSec = FEVER_DURATION_SEC;
          if (!wasActive) {
            this.hooks.onFeverTriggered?.(this.getWorldCenterPosition());
          }
        }
        const growth = pet.species.ballGrowthGain * growthMult;
        this.diameter = Math.min(45, this.diameter + growth);

        this.attachVisualPetToBall(pet.species.id, pet.mutation);
        this.hooks.onStickPet?.(
          pet.species,
          pet.mutation,
          pet.position.clone(),
          this.stickComboCount
        );

        if (pet.mesh) {
          this.fieldGroup.remove(pet.mesh);
          disposeObject3DTree(pet.mesh);
        }
        this.fieldPets.splice(i, 1);
      } else if (
        !isWalking &&
        this.stuckPets.length >= maxCap &&
        this.diameter >= pet.species.minBallDiameter &&
        dist <= pickupRadius
      ) {
        // 满仓智能挤出替换：若当前野生宠产值高于球内最弱宠，则挤出最弱宠并粘上高阶宠
        let weakestIdx = -1;
        let weakestCoins = Infinity;
        let weakestSpecies: PetSpecies | null = null;
        for (let s = 0; s < this.stuckPets.length; s++) {
          const sp = getPetSpecies(this.stuckPets[s]!.speciesId);
          if (sp.baseCoinsPerSec < weakestCoins) {
            weakestCoins = sp.baseCoinsPerSec;
            weakestIdx = s;
            weakestSpecies = sp;
          }
        }

        if (weakestIdx >= 0 && weakestSpecies && pet.species.baseCoinsPerSec > weakestCoins) {
          this.stuckPets[weakestIdx] = {
            speciesId: pet.species.id,
            mutation: pet.mutation,
          };
          this.stickComboCount += 1;
          this.stickComboResetTimer = FEVER_COMBO_WINDOW_SEC;
          const growth = pet.species.ballGrowthGain * growthMult * 0.6;
          this.diameter = Math.min(45, this.diameter + growth);
          this.rebuildVisualPetAttachments();
          this.hooks.onSmartReplacePet?.(weakestSpecies, pet.species, pet.position.clone());
          if (pet.mesh) {
            this.fieldGroup.remove(pet.mesh);
            disposeObject3DTree(pet.mesh);
          }
          this.fieldPets.splice(i, 1);
        } else if (this.fullBumpCooldown <= 0) {
          this.fullBumpCooldown = 2.5;
          this.hooks.onFullStickBump?.(this.getWorldCenterPosition());
        }
      } else if (!isWalking && this.diameter < pet.species.minBallDiameter && dist <= pickupRadius) {
        // 球径不足拒粘轻弹阻尼回推 + 0.65s 冷却提示
        const nx = dist > 0.01 ? dx / dist : 0;
        const nz = dist > 0.01 ? dz / dist : 1;
        this.position.x = THREE.MathUtils.clamp(
          this.position.x + nx * 0.3,
          bounds.minX + radius,
          bounds.maxX - radius
        );
        this.position.z = THREE.MathUtils.clamp(
          this.position.z + nz * 0.3,
          bounds.minZ + radius,
          bounds.maxZ - radius
        );
        this.velocityX = nx * Math.max(7.5, Math.abs(this.velocityX) * 0.55);
        this.velocityZ = nz * Math.max(7.5, Math.abs(this.velocityZ) * 0.55);
        if (this.petRejectCooldownSec <= 0) {
          this.petRejectCooldownSec = 0.65;
          this.hooks.onPetTooBigReject?.(pet.species, this.diameter, pet.position.clone());
        }
      }
    }
  }

  private rebuildVisualPetAttachments(): void {
    this.clearStuckVisualPets();
    const maxVisual = FREE_BASELINE_CONFIG.maxVisualBallAttachments;
    const count = Math.min(this.stuckPets.length, maxVisual);
    for (let i = 0; i < count; i++) {
      const rec = this.stuckPets[i]!;
      this.attachVisualPetToBall(rec.speciesId, rec.mutation);
    }
  }

  private attachVisualPetToBall(speciesId: string, mutation: MutationType): void {
    const maxVisual = FREE_BASELINE_CONFIG.maxVisualBallAttachments;
    if (this.visualStuckPets.length >= maxVisual) {
      return;
    }

    const index = this.visualStuckPets.length;
    const normal = getFibonacciSphereNormal(index, maxVisual);
    const mesh = this.petAdapter.createPetMesh(speciesId, mutation, 'S');

    if (this.ballVisual.addPetAttachment) {
      this.ballVisual.addPetAttachment(mesh, normal);
    } else {
      mesh.quaternion.setFromUnitVectors(UP_VEC, normal);
      mesh.rotateX(Math.PI * 0.62);
      this.ballVisual.shell.add(mesh);
    }

    this.visualStuckPets.push({ mesh, normal });
  }

  private updateStuckPetVisuals(dt: number, visualRadius: number): void {
    if (this.ballVisual.addPetAttachment) {
      return;
    }
    const petScale = Math.max(0.65, Math.min(3.2, visualRadius * 0.24));
    const attachRadius = visualRadius * 1.02 + petScale * 0.45;
    for (const entry of this.visualStuckPets) {
      entry.mesh.position.copy(entry.normal).multiplyScalar(attachRadius);
      entry.mesh.scale.setScalar(petScale);
      this.petAdapter.animatePet(entry.mesh, dt, 'stuck');
    }
  }

  private clearStuckVisualPets(): void {
    if (this.ballVisual.clearPetAttachments) {
      this.ballVisual.clearPetAttachments();
      for (let i = 0; i < this.visualStuckPets.length; i++) {
        disposeObject3DTree(this.visualStuckPets[i]!.mesh);
      }
    } else {
      for (const entry of this.visualStuckPets) {
        this.ballVisual.shell.remove(entry.mesh);
        disposeObject3DTree(entry.mesh);
      }
    }
    this.visualStuckPets = [];
  }

  private syncBallTransform(): void {
    this.ballVisual.root.position.set(this.position.x, this.getActiveVerticalOffset(), this.position.z);
    this.ballVisual.setDiameter(this.visualDiameter);
  }
}
