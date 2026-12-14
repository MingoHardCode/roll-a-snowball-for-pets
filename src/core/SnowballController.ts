import * as THREE from 'three';
import {
  armLocalToWorld,
  BOSS_ARENA_RADIUS,
  HYSTERESIS,
  resolveLocomotionTransition,
  trackHalfWidth,
  worldToArmLocalInto,
} from '../shared/ArmCoordinateUtil';
import type {
  ActiveTrackPowerUp,
  ArmIndex,
  ArmLocalResult,
  BallSkinId,
  BouncePadConfig,
  FeverState,
  FireworkLauncherConfig,
  FragileWallConfig,
  IceWallGateConfig,
  MutationType,
  PetAnimMode,
  PetBehaviorType,
  PetSpecies,
  PlayableWorldId,
  PlayerLocomotionMode,
  RarityTier,
  SizeTier,
  SnowballState,
  SpeedBoostZoneConfig,
  TrackPowerUpId,
  Vec3,
  WorldId,
  WorldPortalConfig,
  WorldUnlockGateConfig,
} from '../shared/types';
import { PET_SPECIES_LIST, getPetSpecies, getSpeciesByWorld, rollMutation } from '../config/pets';
import { FREE_BASELINE_CONFIG, PASS_CONFIGS, STARTER_PACK_CONFIG } from '../config/shop';
import {
  getSnowballBaseCarryCap,
  getSnowballMaxCap,
  getSnowballStartDiameter,
  getSnowballVisualRingTier,
  getSpeedTierStats,
  getSprintCooldownSec,
  getUpgradeValue,
} from '../config/upgrades';
import {
  HOME_BASE_PLOTS,
  PLAZA_CONFIG,
  WORLDS_CONFIG,
  getWorldIdForPosition,
} from '../config/worlds';
import { disposeObject3DTree } from '../art3d';
import type { InputManager } from './InputManager';
import type { WorldManager } from './WorldManager';

export interface PetVisualAdapter {
  createPetMesh(speciesId: string, mutation: MutationType, sizeTier: SizeTier): THREE.Object3D;
  animatePet(mesh: THREE.Object3D, dt: number, mode: PetAnimMode): void;
  createMysteryEggCritterMesh?: (rarityTier: RarityTier) => THREE.Object3D;
  createTrackPowerUpMesh?: (id: TrackPowerUpId) => THREE.Object3D;
  attachReadabilityRing?: (mesh: THREE.Object3D, radius?: number) => void;
  setReadabilityRingState?: (mesh: THREE.Object3D, canCatch: boolean) => void;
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
  setSizeRingTier?: (tier: 1 | 2 | 3 | 4) => void;
  setDashCharge?: (pct: number) => void;
  setHeatLevel?: (level: 1 | 2 | 3, isMaxCharged: boolean) => void;
  setPowerUpVisual?: (id: TrackPowerUpId | null) => void;
}

export interface FieldPetEntity {
  id: string;
  worldId: PlayableWorldId;
  species: PetSpecies;
  mutation: MutationType;
  behavior: PetBehaviorType;
  eggRarityTier?: RarityTier;
  position: THREE.Vector3;
  basePosition: THREE.Vector3;
  heading: number;
  wanderTimer: number;
  stunnedUntil: number;
  tripCycleTimer: number;
  trippedUntil: number;
  slapAnimUntil: number;
  slapCooldownUntil: number;
  beingPulled: boolean;
  canCatchNow: boolean;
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

export interface StuckMysteryEggRecord {
  rarityTier: RarityTier;
}

interface PendingScatterEntry {
  entity: FieldPetEntity;
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  scatterTarget: THREE.Vector3;
  arcHeight: number;
}

interface TrackPowerUpCrate {
  id: string;
  powerUpId: TrackPowerUpId;
  label: string;
  color: string;
  durationSec: number;
  position: THREE.Vector3;
  respawnRemainingSec: number;
  mesh: THREE.Object3D | null;
}

export interface RecallPopPayload {
  stuckPets: StuckPetRecord[];
  stuckMysteryEggs?: StuckMysteryEggRecord[];
  stuckFoodCount: number;
  hasStuckThiefBear: boolean;
  diameter: number;
  padWorldPos: THREE.Vector3;
  isFirstPop: boolean;
  feverActive: boolean;
  heatMultiplier?: 1 | 2 | 3;
  heatComboCount?: number;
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
  onStickMysteryEgg?: (rarityTier: RarityTier, worldPos: Vec3, comboIndex: number) => void;
  onEatFood?: (isGolden: boolean, worldPos: Vec3, gain: number) => void;
  onMaxCandyBurst?: (coinsAwarded: number, worldPos: Vec3) => void;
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
  onSprintStart?: (worldPos: Vec3, dashType?: 'tap' | 'slam') => void;
  onBowlingStrike?: (worldPos: Vec3, struckCount: number) => void;
  onGroundSlamImpact?: (worldPos: Vec3, stunnedCount: number) => void;
  onPowerUpPickup?: (id: TrackPowerUpId, label: string, worldPos: Vec3) => void;
  onMysteryEggTrip?: (worldPos: Vec3) => void;
  onSleepySlap?: (species: PetSpecies, worldPos: Vec3) => void;
  onCatapultLaunch?: (worldPos: Vec3) => void;
  onW3TurboArch?: (worldPos: Vec3) => void;
  onFragileWallReadyCheck?: (wallId: string, canBreak: boolean) => void;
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
const HEAT_WINDOW_SEC = 4.5;
const FEVER_TRIGGER_COMBO = 5;
const FEVER_DURATION_SEC = 8.0;
const DASH_SLAM_SCATTER_SEC = 0.35;
const EGG_FLEE_CYCLE_SEC = 2.0;
const EGG_TRIP_DURATION_SEC = 0.8;
const CRATE_RESPAWN_SEC = 14.0;
const CATAPULT_POS_X = 42;
const CATAPULT_POS_Z = -192;

const TRACK_CRATE_DEFS: ReadonlyArray<{
  id: string;
  forward: number;
  lateral: number;
  powerUpId: TrackPowerUpId;
  label: string;
  color: string;
  durationSec: number;
}> = [
  {
    id: 'crate_82_magnet',
    forward: 82,
    lateral: 0,
    powerUpId: 'super_magnet',
    label: '超级磁吸 10s',
    color: '#38bdf8',
    durationSec: 10,
  },
  {
    id: 'crate_136_turbo',
    forward: 136,
    lateral: 0,
    powerUpId: 'turbo_rocket',
    label: '涡轮火箭 8s',
    color: '#f97316',
    durationSec: 8,
  },
  {
    id: 'crate_184_golden',
    forward: 184,
    lateral: 0,
    powerUpId: 'golden_fever',
    label: '黄金狂热 10s',
    color: '#facc15',
    durationSec: 10,
  },
];

function getFibonacciSphereNormal(index: number, totalSlots = 25): THREE.Vector3 {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const y = 1 - ((index + 0.5) / totalSlots) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = goldenAngle * index;
  return new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta)).normalize();
}

function getEggMinDiameterForWorld(worldId: PlayableWorldId, eggIndex: number): number {
  if (worldId === 'w2') return [4.5, 5.0, 5.8, 6.5][eggIndex % 4]!;
  if (worldId === 'w3') return [6.8, 7.2, 7.8, 8.2][eggIndex % 4]!;
  if (worldId === 'w4') return [8.2, 8.6, 9.0, 9.4][eggIndex % 4]!;
  return [1.4, 2.0, 3.0, 3.8][eggIndex % 4]!;
}

function getEggRarityForIndex(eggIndex: number): RarityTier {
  return (['rare', 'epic', 'legendary', 'mythic'] as const)[eggIndex % 4]!;
}

function createFallbackCrateMesh(color: string): THREE.Object3D {
  const grp = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 2.1, 2.1),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    })
  );
  grp.add(box);
  return grp;
}

/**
 * V6.6 核心假物理滚球控制器（十字交叉 4 臂中心岛 + 动态换皮 Arm 0 赛道）：
 * - 基于 ArmCoordinateUtil 的 59m 砸奖 / 62m 起跑 / 65m 开滚 / 68..228m 生成迟滞状态机
 * - 10 档 L-1 SIZE 成长曲线 (1.2m → 10.0m，无 entryFloorDiameter 覆写) + MAX! 冲刺爆金
 * - 100% 全宽脆障墙 (118m / 170m) + Super Dash Slam (+0.2m 技巧破墙) + 0.35s 飞散吸球 STRIKE!
 * - 3 种赛道宠物性格 (timid_huddle / fleeing_egg / sleepy_slap) + Heat Combo (x1/x2/x3)
 * - 10 秒神庙跑酷道具箱 (82m / 136m / 184m) + (42, 0, -192) FLY HOME! 弹射器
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
  private pendingGroundSlam = false;

  private diameter = 1.2;
  private visualDiameter = 1.2;
  private currentOpacity = 1.0;

  private stuckPets: StuckPetRecord[] = [];
  private stuckMysteryEggs: StuckMysteryEggRecord[] = [];
  private visualStuckPets: StuckVisualEntry[] = [];
  private stuckFoodCount = 0;
  private hasStuckThiefBear = false;

  private boostRemainingSec = 0;
  private boostMultiplier = 1.0;
  private sprintCooldownSec = 0;
  private sprintActiveSec = 0;
  private dashSlamActiveSec = 0;
  private turboDashZeroCdSec = 0;
  private meteorBallRemainingSec = 0;
  private dashChargePct = 0;
  private playerSpinTimerSec = 0;

  private isAutoRolling = false;
  private autoTargetPos = new THREE.Vector3();
  private autoPatrolAngle = 0;
  private isNearHomePad = false;

  private elapsedTime = 0;
  private currentActiveWorldId: WorldId = 'plaza';
  private currentPopulatedTrackWorld: PlayableWorldId | null = null;
  private currentArmIndex: ArmIndex | null = 0;
  private locomotionMode: PlayerLocomotionMode = 'walking';
  private gateBumpCooldown = 0;
  private fullBumpCooldown = 0;
  private bossHitCooldown = 0;
  private trailEmitTimer = 0;
  private fireworkCooldown = 0;
  private obstacleRejectCooldownSec = 0;
  private petRejectCooldownSec = 0;
  private maxBurstCooldownSec = 0;

  private heatComboCount = 0;
  private heatRemainingSec = 0;
  private feverRemainingSec = 0;
  private fitnessWarmupRemainingSec = 0;

  private unlockedWorldsSet = new Set<PlayableWorldId>(['w1']);
  private brokenFragileWallIds = new Set<string>();
  private lastCreateFoodMesh: ((isGolden: boolean, worldId: WorldId) => THREE.Object3D) | null = null;

  private fieldPets: FieldPetEntity[] = [];
  private fieldFoods: FieldFoodEntity[] = [];
  private pendingScatters: PendingScatterEntry[] = [];
  private trackCrates: TrackPowerUpCrate[] = [];
  private activePowerUps = new Map<TrackPowerUpId, ActiveTrackPowerUp>();
  private readonly fieldGroup = new THREE.Group();
  private fieldSeedCounter = 1;

  private catapultFlight: {
    elapsed: number;
    duration: number;
    startX: number;
    startZ: number;
    endX: number;
    endZ: number;
  } | null = null;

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
  private readonly tmpArmLoc: ArmLocalResult = {
    zone: 'hub',
    hubSubzone: null,
    armIndex: null,
    localForward: 0,
    localLateral: 0,
    radialDistance: 0,
    halfWidth: 0,
  };
  private readonly tmpCheckLoc: ArmLocalResult = {
    zone: 'hub',
    hubSubzone: null,
    armIndex: null,
    localForward: 0,
    localLateral: 0,
    radialDistance: 0,
    halfWidth: 0,
  };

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

    this.initTrackPowerUpCrates();
    this.resetToWorldSpawn('plaza');
  }

  private initTrackPowerUpCrates(): void {
    for (const def of TRACK_CRATE_DEFS) {
      const worldPos = armLocalToWorld(0, def.forward, def.lateral);
      const pos = new THREE.Vector3(worldPos.x, 1.0, worldPos.z);
      const mesh =
        this.petAdapter.createTrackPowerUpMesh?.(def.powerUpId) ??
        createFallbackCrateMesh(def.color);
      mesh.position.copy(pos);
      this.fieldGroup.add(mesh);
      this.trackCrates.push({
        id: def.id,
        powerUpId: def.powerUpId,
        label: def.label,
        color: def.color,
        durationSec: def.durationSec,
        position: pos,
        respawnRemainingSec: 0,
        mesh,
      });
    }
  }

  public setUnlockedWorlds(unlocked: readonly PlayableWorldId[]): void {
    this.unlockedWorldsSet = new Set<PlayableWorldId>(unlocked);
    this.unlockedWorldsSet.add('w1');
  }

  public setModifiers(mods: PlayerStatModifiers): void {
    const prevInitial = this.getInitialDiameter();
    this.modifiers = { ...mods };
    const nextInitial = this.getInitialDiameter();
    const maxCap = this.getMaxSizeCap();
    if (
      this.stuckPets.length === 0 &&
      this.stuckMysteryEggs.length === 0 &&
      this.stuckFoodCount === 0 &&
      this.diameter < nextInitial
    ) {
      this.diameter = nextInitial;
    } else if (nextInitial > prevInitial && this.diameter < nextInitial) {
      this.diameter = nextInitial;
    }
    this.diameter = Math.min(maxCap, this.diameter);
    this.ballVisual.setSuperMagnetVisual?.(Boolean(mods.hasSuperMagnetAccess));
    this.ballVisual.setSizeRingTier?.(
      getSnowballVisualRingTier(this.modifiers.initialRadiusLevel)
    );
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

  /** V6.6 无 entryFloorDiameter 覆写，严格由 L-1 SIZE 等级决定 */
  public getFloorDiameterForWorld(_worldId: WorldId): number {
    return this.getInitialDiameter();
  }

  public getInitialDiameter(): number {
    let base = getSnowballStartDiameter(this.modifiers.initialRadiusLevel);
    if (this.modifiers.starterPackPurchased) {
      base *= 1 + STARTER_PACK_CONFIG.initialDiameterBonusPct;
    }
    if (this.modifiers.hasPassA) {
      base *= 1 + (PASS_CONFIGS.pass_a.effects.initialDiameterBonusPct ?? 0.3);
    }
    return Number(Math.min(this.getMaxSizeCap(), base).toFixed(2));
  }

  public getMaxSizeCap(): number {
    return getSnowballMaxCap(this.modifiers.initialRadiusLevel);
  }

  public isMaxSizeCharged(): boolean {
    return this.diameter >= this.getMaxSizeCap() - 0.01;
  }

  public getHeatMultiplier(): 1 | 2 | 3 {
    if (this.heatComboCount >= 12) return 3;
    if (this.heatComboCount >= 5) return 2;
    return 1;
  }

  public getMaxStickCapacity(): number {
    const base = getSnowballBaseCarryCap(this.modifiers.initialRadiusLevel);
    if (this.modifiers.hasPassC) {
      return Math.round(base * (1 + (PASS_CONFIGS.pass_c.effects.ballPetCapacityBonusPct ?? 0.5)));
    }
    return base;
  }

  public refreshBallSkin(): void {
    const activeArm0 = this.worldManager.getActiveArm0WorldId();
    const zoneId = getWorldIdForPosition(this.position.x, this.position.z, activeArm0);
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
    this.pendingGroundSlam = false;
    this.catapultFlight = null;

    const startD = this.getInitialDiameter();
    if (
      this.stuckPets.length === 0 &&
      this.stuckMysteryEggs.length === 0 &&
      this.stuckFoodCount === 0
    ) {
      this.diameter = startD;
    } else {
      this.diameter = Math.min(this.getMaxSizeCap(), Math.max(this.diameter, startD));
    }
    this.visualDiameter = this.diameter;

    this.locomotionMode = 'walking';
    this.ballVisual.setLocomotionMode?.('walking');
    this.ballVisual.setSizeRingTier?.(
      getSnowballVisualRingTier(this.modifiers.initialRadiusLevel)
    );

    this.refreshBallSkin();
    this.syncBallTransform();
  }

  private getTargetPadWorldPos(): THREE.Vector3 {
    const pos = armLocalToWorld(0, HYSTERESIS.ROLL_TO_WALK_CASHOUT_FORWARD, 0);
    return new THREE.Vector3(pos.x, 0.15, pos.z);
  }

  /**
   * 越过 Arm 0 59m 黄金奖杯靶盘时的自动砸奖结算（不瞬移拉回）
   */
  public cashoutAtHomePadWithoutTeleport(): RecallPopPayload | null {
    const hasRewards =
      this.stuckPets.length > 0 ||
      this.stuckMysteryEggs.length > 0 ||
      this.stuckFoodCount > 0 ||
      this.hasStuckThiefBear;
    if (!hasRewards) return null;

    const activeArm0 = this.worldManager.getActiveArm0WorldId();
    const padWorldPos = this.getTargetPadWorldPos();
    const heatMult = this.getHeatMultiplier();

    const payload: RecallPopPayload = {
      stuckPets: [...this.stuckPets],
      stuckMysteryEggs: [...this.stuckMysteryEggs],
      stuckFoodCount: this.stuckFoodCount,
      hasStuckThiefBear: this.hasStuckThiefBear,
      diameter: Number(this.diameter.toFixed(2)),
      padWorldPos: padWorldPos.clone(),
      isFirstPop: !this.modifiers.firstPopCompleted,
      feverActive: this.feverRemainingSec > 0 || this.activePowerUps.has('golden_fever'),
      heatMultiplier: heatMult,
      heatComboCount: this.heatComboCount,
      isBeamPop: false,
      popWorldPos: padWorldPos.clone(),
      sourceWorldId: activeArm0,
    };

    this.clearStuckVisualPets();
    this.stuckPets = [];
    this.stuckMysteryEggs = [];
    this.stuckFoodCount = 0;
    this.hasStuckThiefBear = false;
    this.heatComboCount = 0;
    this.heatRemainingSec = 0;
    this.resetFragileWallsState();
    this.diameter = this.getInitialDiameter();
    this.visualDiameter = this.diameter * 0.72;
    this.refreshBallSkin();
    this.syncBallTransform();

    this.hooks.onRecallPop?.(payload);
    return payload;
  }

  /**
   * 一键回 59m 黄金奖杯靶盘结算
   */
  public recallAndPop(): RecallPopPayload | null {
    const activeArm0 = this.worldManager.getActiveArm0WorldId();
    const padWorldPos = this.getTargetPadWorldPos();

    this.position.x = padWorldPos.x;
    this.position.z = padWorldPos.z;
    this.currentActiveWorldId = 'plaza';
    this.velocityX = 0;
    this.velocityZ = 0;
    this.verticalOffset = 0;
    this.verticalVelocity = 0;
    this.pendingBouncePad = null;
    this.pendingGroundSlam = false;
    this.catapultFlight = null;

    const hasRewards =
      this.stuckPets.length > 0 ||
      this.stuckMysteryEggs.length > 0 ||
      this.stuckFoodCount > 0 ||
      this.hasStuckThiefBear;

    const payload: RecallPopPayload = {
      stuckPets: [...this.stuckPets],
      stuckMysteryEggs: [...this.stuckMysteryEggs],
      stuckFoodCount: this.stuckFoodCount,
      hasStuckThiefBear: this.hasStuckThiefBear,
      diameter: Number(this.diameter.toFixed(2)),
      padWorldPos: padWorldPos.clone(),
      isFirstPop: !this.modifiers.firstPopCompleted && hasRewards,
      feverActive: this.feverRemainingSec > 0 || this.activePowerUps.has('golden_fever'),
      heatMultiplier: this.getHeatMultiplier(),
      heatComboCount: this.heatComboCount,
      isBeamPop: false,
      popWorldPos: padWorldPos.clone(),
      sourceWorldId: activeArm0,
    };

    this.clearStuckVisualPets();
    this.stuckPets = [];
    this.stuckMysteryEggs = [];
    this.stuckFoodCount = 0;
    this.hasStuckThiefBear = false;
    this.heatComboCount = 0;
    this.heatRemainingSec = 0;
    this.resetFragileWallsState();
    this.diameter = this.getInitialDiameter();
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
   * P1 原地光束炸宠
   */
  public beamPopInPlace(
    activeWorldId: PlayableWorldId,
    options?: { fromFreePad?: boolean }
  ): RecallPopPayload | null {
    this.velocityX = 0;
    this.velocityZ = 0;
    this.verticalOffset = 0;
    this.verticalVelocity = 0;
    this.pendingBouncePad = null;
    this.pendingGroundSlam = false;

    const hasRewards =
      this.stuckPets.length > 0 ||
      this.stuckMysteryEggs.length > 0 ||
      this.stuckFoodCount > 0 ||
      this.hasStuckThiefBear;
    if (!hasRewards) return null;

    const fromFreePad = Boolean(options?.fromFreePad);
    const hasPortableBeam = Boolean(this.modifiers.hasPortableBeamAccess);
    const prevDiameter = this.diameter;
    const popWorldPos = new THREE.Vector3(this.position.x, 0, this.position.z);

    const payload: RecallPopPayload = {
      stuckPets: [...this.stuckPets],
      stuckMysteryEggs: [...this.stuckMysteryEggs],
      stuckFoodCount: this.stuckFoodCount,
      hasStuckThiefBear: this.hasStuckThiefBear,
      diameter: Number(this.diameter.toFixed(2)),
      padWorldPos: popWorldPos.clone(),
      isFirstPop: !this.modifiers.firstPopCompleted,
      feverActive: this.feverRemainingSec > 0 || this.activePowerUps.has('golden_fever'),
      heatMultiplier: this.getHeatMultiplier(),
      heatComboCount: this.heatComboCount,
      isBeamPop: true,
      isFreeRecyclePad: fromFreePad,
      popWorldPos,
      sourceWorldId: activeWorldId,
    };

    this.clearStuckVisualPets();
    this.stuckPets = [];
    this.stuckMysteryEggs = [];
    this.stuckFoodCount = 0;
    this.hasStuckThiefBear = false;
    this.heatComboCount = 0;
    this.heatRemainingSec = 0;
    this.resetFragileWallsState();

    const startD = this.getInitialDiameter();
    const keepHotStart = hasPortableBeam && !fromFreePad;
    this.diameter = keepHotStart
      ? Math.max(startD, Math.min(this.getMaxSizeCap(), Number((prevDiameter * 0.35).toFixed(2))))
      : startD;
    this.visualDiameter = this.diameter * 0.72;
    this.refreshBallSkin();
    this.syncBallTransform();

    if (!fromFreePad || hasPortableBeam) {
      this.ballVisual.triggerBeamPopVisual?.();
    }

    this.hooks.onRecallPop?.(payload);
    return payload;
  }

  /**
   * 击晕/吸引范围内野生宠（落地冲击波 & 空中砸地通用）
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
        if (
          this.diameter >= pet.species.minBallDiameter &&
          this.getTotalStuckCount() < maxCap
        ) {
          pet.beingPulled = true;
        }
        stunnedCount++;
      }
    }
    return stunnedCount;
  }

  private getTotalStuckCount(): number {
    return this.stuckPets.length + this.stuckMysteryEggs.length;
  }

  private resetFragileWallsState(): void {
    if (this.brokenFragileWallIds.size === 0) return;
    for (const wallId of this.brokenFragileWallIds) {
      this.hooks.onResetFragileWall?.(wallId);
    }
    this.brokenFragileWallIds.clear();
  }

  public triggerSprint(dashType: 'tap' | 'slam' = 'tap', chargePct = 0): boolean {
    const isTurboFree = this.turboDashZeroCdSec > 0;
    if (!isTurboFree && this.sprintCooldownSec > 0) return false;

    const speedStats = getSpeedTierStats(this.modifiers.moveSpeedLevel);
    this.sprintCooldownSec = isTurboFree ? 0 : speedStats.dashCooldownSec;

    // 若在半空中按 Dash，直接触发 14m Airborne Ground Slam 震晕吸宠
    if (this.verticalOffset > 0.6) {
      this.verticalVelocity = -48;
      this.pendingGroundSlam = true;
      this.hooks.onSprintStart?.(this.getWorldCenterPosition(), 'slam');
      return true;
    }

    if (dashType === 'slam') {
      this.sprintActiveSec = 1.05;
      this.dashSlamActiveSec = 0.65;
      this.applyDashImpulse(speedStats.topSpeed * (speedStats.dashImpulse + 0.55 * chargePct), false);
      this.executeBowlingDashSlam();
      this.hooks.onSprintStart?.(this.getWorldCenterPosition(), 'slam');
    } else {
      this.sprintActiveSec = 0.85;
      this.applyDashImpulse(speedStats.topSpeed * speedStats.dashImpulse, true);
      this.hooks.onSprintStart?.(this.getWorldCenterPosition(), 'tap');
    }
    return true;
  }

  private applyDashImpulse(impulseSpeed: number, softAutoAim: boolean): void {
    let dirX = this.velocityX;
    let dirZ = this.velocityZ;
    const mag = Math.hypot(dirX, dirZ);
    if (mag > 0.1) {
      dirX /= mag;
      dirZ /= mag;
    } else {
      dirX = 0;
      dirZ = -1;
    }

    // Dash Tap：14m 锥形柔和自动瞄准可粘宠/逃跑金蛋
    if (softAutoAim && this.locomotionMode === 'rolling') {
      let bestDist = 14;
      let aimX = dirX;
      let aimZ = dirZ;
      let foundAim = false;
      for (let i = 0; i < this.fieldPets.length; i++) {
        const pet = this.fieldPets[i]!;
        if (this.diameter < pet.species.minBallDiameter) continue;
        const px = pet.position.x - this.position.x;
        const pz = pet.position.z - this.position.z;
        const d = Math.hypot(px, pz);
        if (d < 0.8 || d > bestDist) continue;
        const nx = px / d;
        const nz = pz / d;
        const dot = nx * dirX + nz * dirZ;
        if (dot >= 0.42) {
          const priorityDist = pet.behavior === 'fleeing_egg' ? d * 0.65 : d;
          if (priorityDist < bestDist) {
            bestDist = priorityDist;
            aimX = nx;
            aimZ = nz;
            foundAim = true;
          }
        }
      }
      if (foundAim) {
        dirX = THREE.MathUtils.lerp(dirX, aimX, 0.72);
        dirZ = THREE.MathUtils.lerp(dirZ, aimZ, 0.72);
        const norm = Math.hypot(dirX, dirZ) || 1;
        dirX /= norm;
        dirZ /= norm;
      }
    }

    const cappedImpulse = Math.min(impulseSpeed, 34);
    this.velocityX = dirX * cappedImpulse;
    this.velocityZ = dirZ * cappedImpulse;
  }

  /**
   * 长按蓄力保龄球猛砸：前向 14m 锥内可粘宠先飞出 0.35s 散射抛物线，再吸回粘球 + STRIKE!
   */
  private executeBowlingDashSlam(): void {
    if (this.locomotionMode !== 'rolling') return;
    let dirX = this.velocityX;
    let dirZ = this.velocityZ;
    const mag = Math.hypot(dirX, dirZ);
    if (mag > 0.1) {
      dirX /= mag;
      dirZ /= mag;
    } else {
      dirX = 0;
      dirZ = -1;
    }

    let struckCount = 0;
    const maxCap = this.getMaxStickCapacity();
    for (let i = this.fieldPets.length - 1; i >= 0; i--) {
      if (this.getTotalStuckCount() + this.pendingScatters.length >= maxCap) break;
      const pet = this.fieldPets[i]!;
      if (this.diameter < pet.species.minBallDiameter) continue;
      const dx = pet.position.x - this.position.x;
      const dz = pet.position.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 14.5) continue;
      const dot = dist > 0.1 ? (dx / dist) * dirX + (dz / dist) * dirZ : 1;
      if (dist <= 5.5 || dot >= 0.35) {
        this.fieldPets.splice(i, 1);
        const sideSign = struckCount % 2 === 0 ? 1 : -1;
        const perpX = -dirZ * sideSign;
        const perpZ = dirX * sideSign;
        const scatterTarget = new THREE.Vector3(
          pet.position.x + dirX * 5.5 + perpX * (3.2 + Math.random() * 2.5),
          0,
          pet.position.z + dirZ * 5.5 + perpZ * (3.2 + Math.random() * 2.5)
        );
        this.pendingScatters.push({
          entity: pet,
          elapsed: 0,
          duration: DASH_SLAM_SCATTER_SEC,
          startPos: pet.position.clone(),
          scatterTarget,
          arcHeight: 3.4 + (struckCount % 3) * 0.6,
        });
        struckCount++;
      }
    }

    this.hooks.onBowlingStrike?.(this.getWorldCenterPosition(), struckCount);
  }

  public addDiameterBonus(gain: number): void {
    if (gain > 0) {
      this.diameter = Math.min(this.getMaxSizeCap(), this.diameter + gain);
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

  public getPlayerSpinRotationRad(): number {
    if (this.playerSpinTimerSec <= 0) return 0;
    const progress = 1 - this.playerSpinTimerSec / 0.65;
    return progress * Math.PI * 4; // 720 deg harmless spin
  }

  public getFeverState(): FeverState {
    const active = this.feverRemainingSec > 0 || this.activePowerUps.has('golden_fever');
    const rem = Math.max(
      this.feverRemainingSec,
      this.activePowerUps.get('golden_fever')?.remainingSec ?? 0
    );
    const chargePct = active
      ? Math.round((rem / FEVER_DURATION_SEC) * 100)
      : Math.min(100, Math.round((this.heatComboCount / FEVER_TRIGGER_COMBO) * 100));
    return {
      active,
      chargePct,
      comboCount: this.heatComboCount,
      remainingSec: Number(rem.toFixed(1)),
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
    const effectiveBoost = Math.max(
      this.boostRemainingSec,
      this.sprintActiveSec,
      this.meteorBallRemainingSec
    );
    const maxSizeCap = this.getMaxSizeCap();
    const isMaxCharged = this.isMaxSizeCharged();
    const heatMultiplier = this.getHeatMultiplier();
    const activePowerUps = Array.from(this.activePowerUps.values()).map((p) => ({
      ...p,
      remainingSec: Number(p.remainingSec.toFixed(1)),
    }));
    return {
      diameter: Number(this.diameter.toFixed(2)),
      radius: Number((this.diameter * 0.5).toFixed(2)),
      stuckPetCount: this.stuckPets.length,
      maxStickCapacity: this.getMaxStickCapacity(),
      stuckFoodCount: this.stuckFoodCount,
      hasStuckThiefBear: this.hasStuckThiefBear,
      boostRemainingSec: Number(effectiveBoost.toFixed(1)),
      sprintCooldownSec: Number(
        (this.turboDashZeroCdSec > 0 ? 0 : this.sprintCooldownSec).toFixed(1)
      ),
      isAutoRolling: this.isAutoRolling,
      isNearHomePad: this.isNearHomePad,
      skinId: this.currentSkinId,
      fever: this.getFeverState(),
      locomotionMode: this.locomotionMode,
      fitnessWarmupRemainingSec: Number(this.fitnessWarmupRemainingSec.toFixed(1)),
      maxSizeCap,
      isMaxCharged,
      heatMultiplier,
      heatComboCount: this.heatComboCount,
      heatRemainingSec: Number(this.heatRemainingSec.toFixed(1)),
      dashChargePct: Number(this.dashChargePct.toFixed(2)),
      activePowerUps,
      stuckMysteryEggCount: this.stuckMysteryEggs.length,
      armIndex: this.currentArmIndex,
      sizeRingTier: getSnowballVisualRingTier(this.modifiers.initialRadiusLevel),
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
   * 仅在 Arm 0 动态赛道 (68..228m) 维护 <= 22 颗食物 + <= 24 只野宠 (含 4 逃跑金蛋 + 2 嗜睡暴躁怪 + ~18 胆小怪)
   */
  public ensureFieldPopulation(
    _activeWorldId: WorldId,
    createFoodMesh: (isGolden: boolean, worldId: WorldId) => THREE.Object3D
  ): void {
    this.lastCreateFoodMesh = createFoodMesh;
    const targetPlayWorld: PlayableWorldId = this.worldManager.getActiveArm0WorldId();

    if (this.currentPopulatedTrackWorld !== targetPlayWorld) {
      this.currentPopulatedTrackWorld = targetPlayWorld;
      for (let i = this.fieldFoods.length - 1; i >= 0; i--) {
        const food = this.fieldFoods[i]!;
        if (food.mesh) {
          this.fieldGroup.remove(food.mesh);
        }
      }
      this.fieldFoods.length = 0;

      for (let i = this.fieldPets.length - 1; i >= 0; i--) {
        const pet = this.fieldPets[i]!;
        if (pet.mesh) {
          this.fieldGroup.remove(pet.mesh);
          disposeObject3DTree(pet.mesh);
        }
      }
      this.fieldPets.length = 0;
    }

    const cfg = WORLDS_CONFIG[targetPlayWorld];

    // 1. 补充 Arm 0 食物（常驻 22 颗，严格 <= 28）
    const targetFoodCount = 22;
    while (this.fieldFoods.length < targetFoodCount) {
      const idx = this.fieldFoods.length;
      const isGolden = this.modifiers.goldRainActive || Math.random() < 0.16;
      const tierRoll = idx % 3 === 0 ? 0 : idx % 3 === 1 ? 1 : 2;
      const pos = this.pickFieldPosition(targetPlayWorld, tierRoll as 0 | 1 | 2);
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

    // 2. 补充 Arm 0 野生宠（上限 24 <= 28：4 只 fleeing_egg + 2 只 sleepy_slap + 18 只 timid_huddle）
    const targetPetCount = 24;
    if (this.fieldPets.length < targetPetCount) {
      const pool = getSpeciesByWorld(targetPlayWorld, false);
      const luck = this.getMutationLuckMultiplier();

      let eggCount = 0;
      let sleepyCount = 0;
      for (let i = 0; i < this.fieldPets.length; i++) {
        const b = this.fieldPets[i]!.behavior;
        if (b === 'fleeing_egg') eggCount++;
        else if (b === 'sleepy_slap') sleepyCount++;
      }

      while (this.fieldPets.length < targetPetCount) {
        let behavior: PetBehaviorType = 'timid_huddle';
        let eggRarityTier: RarityTier | undefined;
        let species: PetSpecies;
        let zoneTier: 0 | 1 | 2;

        if (eggCount < 4) {
          behavior = 'fleeing_egg';
          eggRarityTier = getEggRarityForIndex(eggCount);
          const minD = getEggMinDiameterForWorld(targetPlayWorld, eggCount);
          const refSpecies = pool[Math.min(pool.length - 1, eggCount * 2 + 1)] ?? pool[0]!;
          species = { ...refSpecies, minBallDiameter: minD };
          zoneTier = eggCount === 0 ? 0 : eggCount <= 2 ? 1 : 2;
          eggCount++;
        } else if (sleepyCount < 2) {
          behavior = 'sleepy_slap';
          const bigPool = pool.filter((sp) => sp.zoneTier >= 1);
          species = bigPool[sleepyCount % bigPool.length] ?? pool[pool.length - 1]!;
          zoneTier = sleepyCount === 0 ? 1 : 2;
          sleepyCount++;
        } else {
          behavior = 'timid_huddle';
          species = this.pickWeightedSpecies(pool);
          zoneTier = species.zoneTier;
        }

        const mutation: MutationType =
          behavior === 'fleeing_egg' ? 'normal' : rollMutation(luck);
        const pos = this.pickFieldPosition(targetPlayWorld, zoneTier);
        const worldPos = new THREE.Vector3(pos.x, 0, pos.z);

        let mesh: THREE.Object3D;
        if (behavior === 'fleeing_egg' && this.petAdapter.createMysteryEggCritterMesh) {
          mesh = this.petAdapter.createMysteryEggCritterMesh(eggRarityTier ?? 'rare');
        } else {
          mesh = this.petAdapter.createPetMesh(species.id, mutation, 'S');
        }
        this.petAdapter.attachReadabilityRing?.(mesh, behavior === 'sleepy_slap' ? 1.15 : 0.9);
        const canCatch = this.diameter >= species.minBallDiameter;
        this.petAdapter.setReadabilityRingState?.(mesh, canCatch);

        mesh.position.copy(worldPos);
        mesh.visible = true;
        this.fieldGroup.add(mesh);

        this.fieldPets.push({
          id: `fpet_${this.fieldSeedCounter++}`,
          worldId: targetPlayWorld,
          species,
          mutation,
          behavior,
          eggRarityTier,
          position: worldPos,
          basePosition: worldPos.clone(),
          heading: Math.random() * Math.PI * 2,
          wanderTimer: Math.random() * 3,
          stunnedUntil: 0,
          tripCycleTimer: Math.random() * EGG_FLEE_CYCLE_SEC,
          trippedUntil: 0,
          slapAnimUntil: 0,
          slapCooldownUntil: 0,
          beingPulled: false,
          canCatchNow: canCatch,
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
    if (this.activePowerUps.has('golden_fever')) {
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

  private pickFieldPosition(_worldId: WorldId, zoneTier: 0 | 1 | 2): Vec3 {
    let fwdMin = 68;
    let fwdMax = 113;
    if (zoneTier === 1) {
      fwdMin = 122;
      fwdMax = 166;
    } else if (zoneTier === 2) {
      fwdMin = 174;
      fwdMax = 218;
    }
    const fwd = fwdMin + Math.random() * (fwdMax - fwdMin);
    const halfW = Math.max(8, trackHalfWidth(fwd) - 6);
    const lat = (Math.random() * 2 - 1) * halfW;
    const wPos = armLocalToWorld(0, fwd, lat);
    return { x: wPos.x, y: 0, z: wPos.z };
  }

  /**
   * 帧更新：输入、ArmCoordinateUtil 迟滞、0.4s Dash 蓄力、14m Ground Slam、3 性格野宠、Heat Combo、道具箱与弹射器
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
    this.obstacleRejectCooldownSec = Math.max(0, this.obstacleRejectCooldownSec - clampedDt);
    this.petRejectCooldownSec = Math.max(0, this.petRejectCooldownSec - clampedDt);
    this.maxBurstCooldownSec = Math.max(0, this.maxBurstCooldownSec - clampedDt);
    this.boostRemainingSec = Math.max(0, this.boostRemainingSec - clampedDt);
    this.sprintCooldownSec = Math.max(0, this.sprintCooldownSec - clampedDt);
    this.sprintActiveSec = Math.max(0, this.sprintActiveSec - clampedDt);
    this.dashSlamActiveSec = Math.max(0, this.dashSlamActiveSec - clampedDt);
    this.turboDashZeroCdSec = Math.max(0, this.turboDashZeroCdSec - clampedDt);
    this.meteorBallRemainingSec = Math.max(0, this.meteorBallRemainingSec - clampedDt);
    this.playerSpinTimerSec = Math.max(0, this.playerSpinTimerSec - clampedDt);
    if (this.fitnessWarmupRemainingSec > 0) {
      this.fitnessWarmupRemainingSec = Math.max(0, this.fitnessWarmupRemainingSec - clampedDt);
    }
    if (this.feverRemainingSec > 0) {
      this.feverRemainingSec = Math.max(0, this.feverRemainingSec - clampedDt);
    }
    if (this.heatRemainingSec > 0) {
      this.heatRemainingSec -= clampedDt;
      if (this.heatRemainingSec <= 0) {
        this.heatRemainingSec = 0;
        this.heatComboCount = 0;
      }
    }

    // 更新 10s 神庙跑酷道具计时与赛道道具箱复活
    for (const [id, pu] of this.activePowerUps.entries()) {
      pu.remainingSec -= clampedDt;
      if (pu.remainingSec <= 0) {
        this.activePowerUps.delete(id);
      }
    }
    const primaryPu = this.activePowerUps.keys().next().value ?? null;
    this.ballVisual.setPowerUpVisual?.(primaryPu);

    for (let i = 0; i < this.trackCrates.length; i++) {
      const crate = this.trackCrates[i]!;
      if (crate.respawnRemainingSec > 0) {
        crate.respawnRemainingSec = Math.max(0, crate.respawnRemainingSec - clampedDt);
        if (crate.respawnRemainingSec <= 0 && crate.mesh) {
          crate.mesh.visible = true;
        }
      }
      if (crate.mesh && crate.mesh.visible) {
        crate.mesh.rotation.y += clampedDt * 2.1;
        crate.mesh.position.y = 1.0 + Math.sin(this.elapsedTime * 3.2 + i) * 0.25;
      }
    }

    // 处理深区 FLY HOME! 弹射器直飞 59m 黄金靶盘
    if (this.catapultFlight) {
      const cf = this.catapultFlight;
      cf.elapsed += clampedDt;
      const t = Math.min(1, cf.elapsed / cf.duration);
      this.position.x = THREE.MathUtils.lerp(cf.startX, cf.endX, t);
      this.position.z = THREE.MathUtils.lerp(cf.startZ, cf.endZ, t);
      this.verticalOffset = 4 * 26 * t * (1 - t);
      this.ballVisual.shell.rotation.x -= clampedDt * 14;
      if (t >= 1) {
        this.catapultFlight = null;
        this.verticalOffset = 0;
        this.velocityX = 0;
        this.velocityZ = 0;
        this.setLocomotionMode('walking');
        this.cashoutAtHomePadWithoutTeleport();
      }
      this.syncBallTransform();
      return;
    }

    const activeArm0 = this.worldManager.getActiveArm0WorldId();
    const loc = worldToArmLocalInto(this.position.x, this.position.z, this.tmpArmLoc);
    this.currentArmIndex = loc.armIndex;
    const activeZoneId = getWorldIdForPosition(this.position.x, this.position.z, activeArm0);
    this.currentActiveWorldId = activeZoneId;
    const cfg = WORLDS_CONFIG[activeZoneId];

    // V6.6 方向迟滞状态机：59m 砸奖回步行 / 65m 展开推球 / Boss 擂台自动切推球
    if (loc.zone === 'boss_arena') {
      if (this.locomotionMode !== 'rolling') {
        const startD = this.getInitialDiameter();
        if (this.diameter < startD) this.diameter = startD;
        this.setLocomotionMode('rolling');
      }
    } else if (loc.armIndex === 0 && (loc.zone === 'track' || loc.zone === 'apron' || loc.zone === 'yard_zone_b')) {
      const transition = resolveLocomotionTransition(this.locomotionMode, loc.localForward);
      if (transition.mode !== this.locomotionMode) {
        if (transition.mode === 'rolling') {
          const startD = this.getInitialDiameter();
          if (this.diameter < startD) this.diameter = startD;
        }
        this.setLocomotionMode(transition.mode);
        if (transition.shouldCashout) {
          this.cashoutAtHomePadWithoutTeleport();
        }
      }
    } else if ((loc.zone === 'hub' || loc.zone === 'boss_bridge') && this.locomotionMode === 'rolling') {
      this.cashoutAtHomePadWithoutTeleport();
      this.setLocomotionMode('walking');
    }

    // 刷新 Arm 0 当前主题的野外食物与 3 性格野宠
    this.ensureFieldPopulation(activeZoneId, createFoodMesh);

    // 同步 Dash 蓄力进度与松手释放
    this.dashChargePct = input.getDashChargePct();
    this.ballVisual.setDashCharge?.(this.dashChargePct);
    this.ballVisual.setHeatLevel?.(this.getHeatMultiplier(), this.isMaxSizeCharged());

    const dashEvt = input.consumeDashRelease();
    if (dashEvt) {
      this.triggerSprint(dashEvt.type, dashEvt.chargePct);
    } else if (input.consumeSprintPressed()) {
      this.triggerSprint('tap', 0);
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

    // 2. 合成实际速度（舒适手感曲线 + 叠乘软封顶防晕 + 蓄力微减速蓄势）
    const speedStats = getSpeedTierStats(this.modifiers.moveSpeedLevel);
    const baseRoll = speedStats.topSpeed * cfg.mechanics.baseMoveSpeed;
    let speed =
      this.locomotionMode === 'walking'
        ? Math.min(13.5, 9.2 + (speedStats.level - 1) * 0.45)
        : baseRoll;

    if (loc.zone === 'hub' && loc.hubSubzone === 'boost_avenue') {
      speed *=
        this.locomotionMode === 'walking'
          ? Math.min(1.2, PLAZA_CONFIG.boulevardSpeedMultiplier)
          : PLAZA_CONFIG.boulevardSpeedMultiplier;
    }
    // MAX! Rush：滚满上限后向南返回 59m 靶盘享受 +25% 冲刺返程加速
    if (this.locomotionMode === 'rolling' && this.isMaxSizeCharged() && isMoving && dirZ > 0.15) {
      speed *= 1.25;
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
      speed *= speedStats.dashImpulse;
    }
    if (this.activePowerUps.has('turbo_rocket')) {
      speed *= 1.5;
    }
    if (this.feverRemainingSec > 0 || this.activePowerUps.has('golden_fever')) {
      speed *= 1.35;
    }
    if (this.modifiers.auroraPartyActive) {
      speed *= 1.3;
    }

    if (this.locomotionMode === 'walking') {
      speed = Math.min(speed, 16);
    } else {
      speed = Math.min(speed, baseRoll * 1.9, 31);
      if (this.dashChargePct > 0.05) {
        speed *= 0.75;
      }
    }

    const targetVx = isMoving ? dirX * speed : 0;
    const targetVz = isMoving ? dirZ * speed : 0;
    const accel =
      this.locomotionMode === 'walking' ? (isMoving ? 15 : 18) : isMoving ? 6.5 : 4.2;
    const blend = 1 - Math.exp(-accel * clampedDt);
    this.velocityX = THREE.MathUtils.lerp(this.velocityX, targetVx, blend);
    this.velocityZ = THREE.MathUtils.lerp(this.velocityZ, targetVz, blend);

    // 3. 单滑行轴向分离碰撞（基于 ArmCoordinateUtil）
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

    // 4. 垂直抛物线 & Airborne Ground Slam (14m 震晕吸宠)
    if (this.verticalOffset > 0 || this.verticalVelocity !== 0) {
      this.verticalOffset += this.verticalVelocity * clampedDt;
      this.verticalVelocity -= 34 * clampedDt;
      if (this.verticalOffset <= 0) {
        this.verticalOffset = 0;
        this.verticalVelocity = 0;
        if (this.pendingGroundSlam) {
          this.pendingGroundSlam = false;
          const stunned = this.stunNearbyPets(this.position, 14, 3.5);
          this.hooks.onGroundSlamImpact?.(this.getWorldCenterPosition(), stunned);
        }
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

    // 6. 滚球拖尾粒子回调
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

    // 7. 靠近他人基地自动 40% 半透明
    const nearOther = this.worldManager.isNearOtherBase(activeZoneId, this.position, 0);
    const targetAlpha = nearOther ? 0.4 : 1.0;
    this.currentOpacity = THREE.MathUtils.lerp(
      this.currentOpacity,
      targetAlpha,
      1 - Math.exp(-12 * clampedDt)
    );
    this.ballVisual.setOpacity(this.currentOpacity);

    // 8. 检查 59m 黄金奖杯靶盘距离
    this.updateHomePadStatus();

    // 9. 检查 Arm 0 赛道 100% 全宽脆障墙、道具箱、弹跳垫、烟花炮台、弹射器与 Boss
    this.checkWorldZonesAndSpecials(activeArm0);

    // 10. 更新 Bowling Dash Slam 0.35s 飞散吸宠队列
    this.updatePendingScatters(clampedDt);

    // 11. 更新野外食物与 3 性格野宠
    const isManualControl = manualInput.hasInput || !this.isAutoRolling;
    this.updateFieldEntities(activeArm0, clampedDt, isManualControl);

    // 12. 更新球面附着宠物
    this.updateStuckPetVisuals(clampedDt, visualRadius);

    // 13. 同步皮肤与位置
    this.refreshBallSkin();
    this.syncBallTransform();
  }

  private canOccupyPosition(worldX: number, worldZ: number, radius: number): boolean {
    const loc = worldToArmLocalInto(worldX, worldZ, this.tmpCheckLoc);
    if (loc.zone === 'cloud_sea_oob') {
      return false;
    }

    if (loc.zone === 'boss_bridge') {
      return Math.abs(loc.localLateral) <= loc.halfWidth;
    }

    if (loc.zone === 'boss_arena') {
      return loc.radialDistance <= BOSS_ARENA_RADIUS;
    }

    if (loc.zone === 'track') {
      // 玩家核心赛道锁定在 Arm 0（动态换皮 Arm 0）；Arm 1/2/3 允许逛到 Yard & Apron 围观邻居
      if (loc.armIndex !== 0) {
        return false;
      }
      const lateralLimit = Math.max(4, loc.halfWidth - Math.min(radius * 0.5, 4));
      if (Math.abs(loc.localLateral) > lateralLimit) {
        return false;
      }

      // 检测 204m 下一主题世界解锁大门
      const activeArm0 = this.worldManager.getActiveArm0WorldId();
      const nextWorldId: PlayableWorldId | null =
        activeArm0 === 'w1'
          ? 'w2'
          : activeArm0 === 'w2'
            ? 'w3'
            : activeArm0 === 'w3'
              ? 'w4'
              : null;
      if (nextWorldId) {
        const gate = WORLDS_CONFIG[nextWorldId].unlockGate;
        if (gate && worldZ < gate.z + radius + 1.8) {
          if (!this.unlockedWorldsSet.has(nextWorldId)) {
            if (this.gateBumpCooldown <= 0) {
              this.gateBumpCooldown = 0.85;
              const unlockedNow = this.hooks.onHitWorldGate?.(gate, {
                x: worldX,
                y: 2.2,
                z: gate.z,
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
              z: gate.z,
            });
          }
          return true;
        }
      }
    }

    return true;
  }

  private computeAutoRollDirection(): { x: number; z: number } {
    const activeArm0 = this.worldManager.getActiveArm0WorldId();

    if (this.locomotionMode === 'walking') {
      const targetStart = armLocalToWorld(0, HYSTERESIS.WALK_TO_ROLL_FORWARD + 3, 0);
      const dx = targetStart.x - this.position.x;
      const dz = targetStart.z - this.position.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) return { x: 0, z: -1 };
      return { x: dx / len, z: dz / len };
    }

    const maxCap = this.getMaxStickCapacity();
    if (
      this.getTotalStuckCount() >= maxCap ||
      this.isMaxSizeCharged() ||
      (this.hasStuckThiefBear && this.stuckPets.length >= 2)
    ) {
      if (this.modifiers.hasPortableBeamAccess && this.modifiers.hasSuperMagnetAccess) {
        this.beamPopInPlace(activeArm0);
        return { x: 0, z: 0 };
      }

      const padPos = this.getTargetPadWorldPos();
      const dx = padPos.x - this.position.x;
      const dz = padPos.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.0) return { x: 0, z: 0 };
      return { x: dx / dist, z: dz / dist };
    }

    const safeMinZ = this.getSafeUnlockedMinZ(activeArm0);
    let bestPetScore = -Infinity;
    let foundTarget = false;

    if (this.getTotalStuckCount() < maxCap) {
      for (let i = 0; i < this.fieldPets.length; i++) {
        const pet = this.fieldPets[i]!;
        if (pet.worldId !== activeArm0) continue;
        if (pet.position.z < safeMinZ) continue;
        if (this.diameter < pet.species.minBallDiameter) continue;
        const dx = pet.position.x - this.position.x;
        const dz = pet.position.z - this.position.z;
        const dist = Math.hypot(dx, dz);
        const eggBonus = pet.behavior === 'fleeing_egg' ? 2.5 : 1.0;
        const score = (pet.species.baseCoinsPerSec * eggBonus) / (1 + dist * 0.04);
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
        if (food.worldId !== activeArm0) continue;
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
      this.autoPatrolAngle += 0.025;
      this.autoTargetPos.set(
        Math.cos(this.autoPatrolAngle) * 28,
        0,
        -110 + Math.sin(this.autoPatrolAngle) * 30
      );
    }

    const dx = this.autoTargetPos.x - this.position.x;
    const dz = this.autoTargetPos.z - this.position.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return { x: 0, z: 0 };
    return { x: dx / len, z: dz / len };
  }

  private getSafeUnlockedMinZ(activeArm0: PlayableWorldId): number {
    // 避开尚未够球径撞破的 118m / 170m 全宽脆障墙
    const walls = WORLDS_CONFIG[activeArm0].fragileWalls ?? [];
    let safeMin = -220;
    for (const wall of walls) {
      if (this.brokenFragileWallIds.has(wall.id)) continue;
      if (this.diameter < wall.requiredDiameter) {
        safeMin = Math.max(safeMin, wall.position.z + 6);
      }
    }
    return safeMin;
  }

  private updateHomePadStatus(): void {
    const padPos = this.getTargetPadWorldPos();
    const distSq =
      (this.position.x - padPos.x) * (this.position.x - padPos.x) +
      (this.position.z - padPos.z) * (this.position.z - padPos.z);
    const home = HOME_BASE_PLOTS[0]!;
    const sleighX = home.origin.x + home.pinataPadOffset.x;
    const sleighZ = home.origin.z + home.pinataPadOffset.z;
    const sleighDistSq =
      (this.position.x - sleighX) * (this.position.x - sleighX) +
      (this.position.z - sleighZ) * (this.position.z - sleighZ);
    this.isNearHomePad = distSq < 8.5 * 8.5 || sleighDistSq < 8.5 * 8.5;
  }

  private checkWorldZonesAndSpecials(activeArm0: PlayableWorldId): void {
    const radius = this.diameter * 0.5;
    const wCfg = WORLDS_CONFIG[activeArm0];
    const inArm0Track = this.currentArmIndex === 0 && this.position.z <= -62;

    if (inArm0Track) {
      // 1. 加速斜坡 / W3 双霓虹拱门 (3s 零CD涡轮冲刺) / W4 金龙斜坡
      for (let i = 0; i < wCfg.boostZones.length; i++) {
        const zone = wCfg.boostZones[i]!;
        const zx = zone.position.x;
        const zz = zone.position.z;
        const halfW = zone.size.x * 0.5 + radius * 0.5;
        const halfD = zone.size.z * 0.5 + radius * 0.5;
        if (Math.abs(this.position.x - zx) < halfW && Math.abs(this.position.z - zz) < halfD) {
          const wasBoosted = this.boostRemainingSec > 0.5;
          this.boostRemainingSec = Math.max(this.boostRemainingSec, zone.durationSec);
          this.boostMultiplier = Math.max(this.boostMultiplier, zone.speedMultiplier);
          if (activeArm0 === 'w3' && zone.kind === 'neon_gate') {
            const wasTurbo = this.turboDashZeroCdSec > 0.2;
            this.turboDashZeroCdSec = 3.0;
            this.sprintCooldownSec = 0;
            if (!wasTurbo) {
              this.hooks.onW3TurboArch?.(this.getWorldCenterPosition());
            }
          }
          if (!wasBoosted) {
            this.hooks.onBoostTriggered?.(zone, this.getWorldCenterPosition());
          }
        }
      }

      // 2. 100% 全宽脆障墙 (118m & 170m) + 每帧 setFragileWallReady 状态同步 + Dash Slam +0.2m 技巧破墙
      const fragileWalls = wCfg.fragileWalls ?? [];
      const slamSkillBonus = this.dashSlamActiveSec > 0 ? 0.2 : 0;
      for (let i = 0; i < fragileWalls.length; i++) {
        const wall = fragileWalls[i]!;
        if (this.brokenFragileWallIds.has(wall.id)) continue;

        const canBreakNow = this.diameter + slamSkillBonus >= wall.requiredDiameter;
        this.hooks.onFragileWallReadyCheck?.(wall.id, canBreakNow);

        const wallFwd = Math.abs(wall.position.z);
        const fullHalfW = trackHalfWidth(wallFwd) + radius;
        const wz = wall.position.z;
        const halfD = wall.size.z * 0.5 + radius;

        if (Math.abs(this.position.x) <= fullHalfW && Math.abs(this.position.z - wz) < halfD) {
          if (canBreakNow) {
            this.brokenFragileWallIds.add(wall.id);
            this.applyTempBoost(wall.boostMultiplier, wall.boostDurationSec);
            if (this.heatComboCount > 0) {
              this.heatRemainingSec = HEAT_WINDOW_SEC;
            }
            this.hooks.onBreakFragileWall?.(wall, { x: this.position.x, y: 2.5, z: wz });
          } else {
            const signZ = this.position.z >= wz ? 1 : -1;
            this.position.z = wz + signZ * (halfD + 0.25);
            this.velocityZ = signZ * Math.max(8, Math.abs(this.velocityZ) * 0.5);
            if (this.obstacleRejectCooldownSec <= 0) {
              this.obstacleRejectCooldownSec = 0.75;
              this.hooks.onRejectObstacle?.(wall.requiredDiameter, this.diameter, {
                x: this.position.x,
                y: 2.5,
                z: wz,
              });
            }
          }
        }
      }

      // 3. 10s 神庙跑酷赛道道具箱 (82m / 136m / 184m)
      if (this.locomotionMode === 'rolling') {
        for (let i = 0; i < this.trackCrates.length; i++) {
          const crate = this.trackCrates[i]!;
          if (crate.respawnRemainingSec > 0) continue;
          const dx = this.position.x - crate.position.x;
          const dz = this.position.z - crate.position.z;
          const hitR = radius + 2.2;
          if (dx * dx + dz * dz <= hitR * hitR) {
            crate.respawnRemainingSec = CRATE_RESPAWN_SEC;
            if (crate.mesh) crate.mesh.visible = false;
            this.activePowerUps.set(crate.powerUpId, {
              id: crate.powerUpId,
              label: crate.label,
              remainingSec: crate.durationSec,
              durationSec: crate.durationSec,
              color: crate.color,
            });
            if (crate.powerUpId === 'golden_fever') {
              this.feverRemainingSec = Math.max(this.feverRemainingSec, crate.durationSec);
            }
            if (this.heatComboCount > 0) {
              this.heatRemainingSec = HEAT_WINDOW_SEC;
            }
            this.hooks.onPowerUpPickup?.(
              crate.powerUpId,
              crate.label,
              crate.position.clone()
            );
          }
        }
      }

      // 4. 深区 FLY HOME! 弹射器 (42, 0, -192) -> 直飞 59m 黄金奖杯靶盘
      if (this.locomotionMode === 'rolling' && !this.catapultFlight) {
        const cdx = this.position.x - CATAPULT_POS_X;
        const cdz = this.position.z - CATAPULT_POS_Z;
        if (cdx * cdx + cdz * cdz <= (radius + 5.0) * (radius + 5.0)) {
          this.catapultFlight = {
            elapsed: 0,
            duration: 0.75,
            startX: this.position.x,
            startZ: this.position.z,
            endX: 0,
            endZ: -HYSTERESIS.ROLL_TO_WALK_CASHOUT_FORWARD,
          };
          this.hooks.onCatapultLaunch?.({ x: CATAPULT_POS_X, y: 1.5, z: CATAPULT_POS_Z });
          return;
        }
      }

      // 5. W2 椰林弹跳垫 & W4 跨年烟花礼炮 (烈焰流星保龄球)
      if (this.verticalOffset <= 0.05 && this.verticalVelocity <= 0) {
        if (activeArm0 === 'w2') {
          for (let i = 0; i < wCfg.bouncePads.length; i++) {
            const pad = wCfg.bouncePads[i]!;
            const px = pad.position.x;
            const pz = pad.position.z;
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

        if (this.fireworkCooldown <= 0 && activeArm0 === 'w4') {
          for (let i = 0; i < wCfg.fireworkLaunchers.length; i++) {
            const fw = wCfg.fireworkLaunchers[i]!;
            const fx = fw.position.x;
            const fz = fw.position.z;
            const distSq =
              (this.position.x - fx) * (this.position.x - fx) +
              (this.position.z - fz) * (this.position.z - fz);
            if (distSq <= (fw.radius + radius * 0.45) * (fw.radius + radius * 0.45)) {
              this.fireworkCooldown = 1.8;
              this.verticalVelocity = Math.sqrt(2 * 34 * fw.launchHeight);
              this.verticalOffset = 0.14;
              this.boostRemainingSec = Math.max(this.boostRemainingSec, fw.boostDurationSec);
              this.boostMultiplier = Math.max(this.boostMultiplier, fw.speedBoostMultiplier);
              this.meteorBallRemainingSec = Math.max(
                this.meteorBallRemainingSec,
                fw.boostDurationSec
              );
              this.dashSlamActiveSec = Math.max(this.dashSlamActiveSec, fw.boostDurationSec);
              this.diameter = Math.min(
                this.getMaxSizeCap(),
                this.diameter + fw.bonusDiameterGain
              );
              this.hooks.onFireworkLaunch?.(fw, { x: fx, y: 1.2, z: fz });
              break;
            }
          }
        }
      }
    }

    // 6. 偷货雪熊用球碾粘
    if (
      this.locomotionMode === 'rolling' &&
      this.activeThiefBear.active &&
      !this.hasStuckThiefBear
    ) {
      const dx = this.position.x - this.activeThiefBear.position.x;
      const dz = this.position.z - this.activeThiefBear.position.z;
      const grabR = radius + (this.modifiers.hasSuperMagnetAccess ? 6.5 : 2.6);
      if (dx * dx + dz * dz <= grabR * grabR) {
        this.hasStuckThiefBear = true;
        this.activeThiefBear.active = false;
        this.diameter = Math.min(this.getMaxSizeCap(), this.diameter + 1.0);
        this.hooks.onCatchThiefBear?.({
          x: this.activeThiefBear.position.x,
          y: 1.5,
          z: this.activeThiefBear.position.z,
        });
      }
    }

    // 7. NE 独立 Boss 擂台 (52, -52) 撞击
    if (this.locomotionMode === 'rolling' && this.bossActive && this.bossHitCooldown <= 0) {
      const bx = PLAZA_CONFIG.bossPosition.x;
      const bz = PLAZA_CONFIG.bossPosition.z;
      const dx = this.position.x - bx;
      const dz = this.position.z - bz;
      const hitDist = radius + 12.5;
      if (dx * dx + dz * dz <= hitDist * hitDist) {
        this.bossHitCooldown = 0.45;
        const dmg = Math.round(120 + this.diameter * 45 + this.stuckPets.length * 35);
        this.hooks.onHitBoss?.(dmg, { x: bx, y: 10, z: bz });
      }
    }
  }

  private triggerBouncePadLandingStun(pad: BouncePadConfig): void {
    const centerX = this.position.x;
    const centerZ = this.position.z;
    const stunR2 = pad.stunRadius * pad.stunRadius;
    let stunnedCount = 0;

    for (const pet of this.fieldPets) {
      const dx = pet.position.x - centerX;
      const dz = pet.position.z - centerZ;
      if (dx * dx + dz * dz <= stunR2) {
        pet.stunnedUntil = this.elapsedTime + 3.5;
        if (
          this.diameter >= pet.species.minBallDiameter &&
          this.getTotalStuckCount() < this.getMaxStickCapacity()
        ) {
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

  private updatePendingScatters(dt: number): void {
    for (let i = this.pendingScatters.length - 1; i >= 0; i--) {
      const entry = this.pendingScatters[i]!;
      entry.elapsed += dt;
      const t = Math.min(1, entry.elapsed / entry.duration);
      const pet = entry.entity;

      if (t < 0.65) {
        const sub = t / 0.65;
        pet.position.x = THREE.MathUtils.lerp(entry.startPos.x, entry.scatterTarget.x, sub);
        pet.position.z = THREE.MathUtils.lerp(entry.startPos.z, entry.scatterTarget.z, sub);
      } else {
        const snapT = (t - 0.65) / 0.35;
        pet.position.x = THREE.MathUtils.lerp(entry.scatterTarget.x, this.position.x, snapT);
        pet.position.z = THREE.MathUtils.lerp(entry.scatterTarget.z, this.position.z, snapT);
      }

      const arcY = 4 * entry.arcHeight * t * (1 - t);
      if (pet.mesh) {
        pet.mesh.position.set(pet.position.x, arcY, pet.position.z);
        pet.mesh.rotation.y += dt * 16;
        this.petAdapter.animatePet(pet.mesh, dt, 'panic');
      }

      if (t >= 1) {
        this.collectPetOntoSnowball(pet, 1.0);
        this.pendingScatters.splice(i, 1);
      }
    }
  }

  private collectPetOntoSnowball(pet: FieldPetEntity, growthMult: number): void {
    const maxCap = this.getMaxStickCapacity();
    if (pet.behavior === 'fleeing_egg') {
      if (this.getTotalStuckCount() < maxCap) {
        const rarity = pet.eggRarityTier ?? 'rare';
        this.stuckMysteryEggs.push({ rarityTier: rarity });
        this.incrementHeatCombo();
        const maxCapSize = this.getMaxSizeCap();
        this.diameter = Math.min(maxCapSize, this.diameter + pet.species.ballGrowthGain * growthMult);
        this.attachVisualMysteryEggToBall(rarity);
        this.hooks.onStickMysteryEgg?.(rarity, pet.position.clone(), this.heatComboCount);
      }
    } else if (this.getTotalStuckCount() < maxCap) {
      this.stuckPets.push({
        speciesId: pet.species.id,
        mutation: pet.mutation,
      });
      this.incrementHeatCombo();
      const maxCapSize = this.getMaxSizeCap();
      this.diameter = Math.min(maxCapSize, this.diameter + pet.species.ballGrowthGain * growthMult);
      this.attachVisualPetToBall(pet.species.id, pet.mutation);
      this.hooks.onStickPet?.(
        pet.species,
        pet.mutation,
        pet.position.clone(),
        this.heatComboCount
      );
    }

    if (pet.mesh) {
      this.fieldGroup.remove(pet.mesh);
      disposeObject3DTree(pet.mesh);
    }
  }

  private incrementHeatCombo(): void {
    this.heatComboCount += 1;
    this.heatRemainingSec = HEAT_WINDOW_SEC;
    if (this.heatComboCount >= FEVER_TRIGGER_COMBO) {
      const wasActive = this.feverRemainingSec > 0;
      this.feverRemainingSec = FEVER_DURATION_SEC;
      if (!wasActive) {
        this.hooks.onFeverTriggered?.(this.getWorldCenterPosition());
      }
    }
  }

  private updateFieldEntities(
    activeArm0: PlayableWorldId,
    dt: number,
    isManualControl: boolean
  ): void {
    const cfg = WORLDS_CONFIG[activeArm0];
    const isWalking = this.locomotionMode === 'walking';
    const radius = this.diameter * 0.5;
    const speedStats = getSpeedTierStats(this.modifiers.moveSpeedLevel);

    const feverMagnetBonus =
      this.feverRemainingSec > 0 || this.activePowerUps.has('golden_fever') ? 0.45 : 0;
    const superMagnetBonus = this.modifiers.hasSuperMagnetAccess
      ? (PASS_CONFIGS.pass_b.effects.superMagnetRadiusBonusPct ?? 0.65)
      : 0;
    const crateMagnetMult = this.activePowerUps.has('super_magnet') ? 2.15 : 1.0;

    const magnetMult =
      (1 +
        cfg.mechanics.gravityMagnetBonus +
        feverMagnetBonus +
        superMagnetBonus +
        (this.modifiers.hasPassA ? PASS_CONFIGS.pass_a.effects.magnetRadiusBonusPct ?? 0.5 : 0)) *
      crateMagnetMult;

    const magnetRadius = isWalking
      ? 0
      : (radius + 1.5 + speedStats.magnetRadiusBonus) * magnetMult;
    const pickupRadius = isWalking ? 0 : radius + 0.95;

    const growthMult =
      getUpgradeValue('roll_growth', this.modifiers.rollGrowthLevel) *
      (isManualControl && this.modifiers.hasPassA
        ? PASS_CONFIGS.pass_a.effects.manualGrowthMultiplier ?? 2.0
        : 1) *
      (this.feverRemainingSec > 0 || this.activePowerUps.has('golden_fever') ? 1.6 : 1) *
      (this.modifiers.auroraPartyActive ? 1.3 : 1) *
      (this.modifiers.growthPotionActive ? 2.0 : 1);

    const maxSizeCap = this.getMaxSizeCap();
    const isMaxNow = this.isMaxSizeCharged();

    // 1. 食物吸收与 MAX! 余量爆金保鲜
    for (let i = this.fieldFoods.length - 1; i >= 0; i--) {
      const food = this.fieldFoods[i]!;
      const zDist = Math.abs(food.position.z - this.position.z);
      if (zDist > 165) continue;

      const dx = this.position.x - food.position.x;
      const dz = this.position.z - food.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= magnetRadius || food.beingPulled) {
        food.beingPulled = true;
        const pullSpeed = Math.max(20, radius * 4.5);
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
        if (isMaxNow) {
          // MAX! Rush: 额外糖果直接爆金币 + 续命 Heat 连击计时器
          if (this.heatComboCount > 0) {
            this.heatRemainingSec = HEAT_WINDOW_SEC;
          }
          const coinBurst = Math.round(
            (food.isGolden ? 45 : 15) * cfg.economyTierMultiplier * this.getHeatMultiplier()
          );
          if (this.maxBurstCooldownSec <= 0) {
            this.maxBurstCooldownSec = 0.15;
            this.hooks.onMaxCandyBurst?.(coinBurst, food.position.clone());
          } else {
            this.hooks.onEatFood?.(food.isGolden, food.position.clone(), 0);
          }
        } else {
          const gain = food.diameterGain * growthMult;
          this.diameter = Math.min(maxSizeCap, this.diameter + gain);
          if (!food.noCoins) {
            this.stuckFoodCount += 1;
          }
          if (this.heatComboCount > 0) {
            this.heatRemainingSec = HEAT_WINDOW_SEC;
          }
          this.hooks.onEatFood?.(food.isGolden, food.position.clone(), gain);
        }
        if (food.mesh) {
          this.fieldGroup.remove(food.mesh);
        }
        this.fieldFoods.splice(i, 1);
      }
    }

    // 2. 野外 3 性格宠物更新：timid_huddle / fleeing_egg / sleepy_slap
    const maxCap = this.getMaxStickCapacity();
    for (let i = this.fieldPets.length - 1; i >= 0; i--) {
      const pet = this.fieldPets[i]!;
      const zDist = Math.abs(pet.position.z - this.position.z);
      if (zDist > 210) continue;

      const canCatch = this.diameter >= pet.species.minBallDiameter;
      if (pet.canCatchNow !== canCatch && pet.mesh) {
        pet.canCatchNow = canCatch;
        this.petAdapter.setReadabilityRingState?.(pet.mesh, canCatch);
      }

      const dx = this.position.x - pet.position.x;
      const dz = this.position.z - pet.position.z;
      const dist = Math.hypot(dx, dz);
      const canStickDirect =
        !isWalking && this.getTotalStuckCount() < maxCap && canCatch;

      let animMode: PetAnimMode = 'run';

      if (canStickDirect && (dist <= magnetRadius || pet.beingPulled)) {
        pet.beingPulled = true;
        const pullSpeed = Math.max(24, radius * 4.8);
        if (dist > 0.01) {
          pet.position.x += (dx / dist) * pullSpeed * dt;
          pet.position.z += (dz / dist) * pullSpeed * dt;
        }
        animMode = 'panic';
      } else if (this.elapsedTime < pet.stunnedUntil) {
        animMode = 'stuck';
      } else if (pet.behavior === 'fleeing_egg') {
        if (this.elapsedTime < pet.trippedUntil) {
          animMode = 'trip';
        } else if (!isWalking && dist < 16) {
          pet.tripCycleTimer += dt;
          if (pet.tripCycleTimer >= EGG_FLEE_CYCLE_SEC) {
            pet.tripCycleTimer = 0;
            pet.trippedUntil = this.elapsedTime + EGG_TRIP_DURATION_SEC;
            animMode = 'trip';
            this.hooks.onMysteryEggTrip?.(pet.position.clone());
          } else {
            const awayAngle = Math.atan2(-dx, -dz);
            const sCurve = Math.sin(this.elapsedTime * 5.5 + i) * 0.85;
            pet.heading = awayAngle + sCurve;
            const fleeSpeed = 10.5;
            const nextX = pet.position.x + Math.sin(pet.heading) * fleeSpeed * dt;
            const nextZ = pet.position.z + Math.cos(pet.heading) * fleeSpeed * dt;
            const fwd = -nextZ;
            const hw = Math.max(6, trackHalfWidth(fwd) - 4);
            if (fwd >= 68 && fwd <= 224 && Math.abs(nextX) <= hw) {
              pet.position.x = nextX;
              pet.position.z = nextZ;
            }
            animMode = 'panic';
          }
        } else {
          this.stepCalmWander(pet, dt, 3.0);
          animMode = 'run';
        }
      } else if (pet.behavior === 'sleepy_slap') {
        if (this.elapsedTime < pet.slapAnimUntil) {
          animMode = 'slap';
        } else {
          animMode = 'sleep';
        }
      } else {
        // timid_huddle
        if (!isWalking && canCatch && dist < 12.5) {
          const awayAngle = Math.atan2(-dx, -dz);
          pet.heading = awayAngle;
          const panicSpeed = 4.5;
          const nextX = pet.position.x + Math.sin(pet.heading) * panicSpeed * dt;
          const nextZ = pet.position.z + Math.cos(pet.heading) * panicSpeed * dt;
          const fwd = -nextZ;
          const hw = Math.max(6, trackHalfWidth(fwd) - 4);
          if (fwd >= 68 && fwd <= 224 && Math.abs(nextX) <= hw) {
            pet.position.x = nextX;
            pet.position.z = nextZ;
          }
          animMode = 'panic';
        } else {
          this.stepCalmWander(pet, dt, 2.4);
          animMode = 'run';
        }
      }

      if (pet.mesh) {
        pet.mesh.position.set(pet.position.x, 0, pet.position.z);
        pet.mesh.rotation.y = pet.heading;
        this.petAdapter.animatePet(pet.mesh, dt, animMode);
      }

      if (canStickDirect && dist <= pickupRadius) {
        this.collectPetOntoSnowball(pet, growthMult);
        this.fieldPets.splice(i, 1);
      } else if (
        !isWalking &&
        pet.behavior !== 'fleeing_egg' &&
        this.getTotalStuckCount() >= maxCap &&
        canCatch &&
        dist <= pickupRadius
      ) {
        // 满仓智能挤出替换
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
          this.incrementHeatCombo();
          const growth = pet.species.ballGrowthGain * growthMult * 0.6;
          this.diameter = Math.min(maxSizeCap, this.diameter + growth);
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
      } else if (!isWalking && !canCatch && dist <= pickupRadius) {
        const nx = dist > 0.01 ? dx / dist : 0;
        const nz = dist > 0.01 ? dz / dist : 1;
        if (pet.behavior === 'sleepy_slap' && this.elapsedTime >= pet.slapCooldownUntil) {
          // 嗜睡暴躁怪巴掌：触发无害 720° 陀螺旋转
          pet.slapAnimUntil = this.elapsedTime + 0.6;
          pet.slapCooldownUntil = this.elapsedTime + 1.4;
          this.playerSpinTimerSec = 0.65;
          this.velocityX = nx * 14;
          this.velocityZ = nz * 14;
          this.hooks.onSleepySlap?.(pet.species, pet.position.clone());
        } else {
          this.velocityX = nx * Math.max(7.5, Math.abs(this.velocityX) * 0.55);
          this.velocityZ = nz * Math.max(7.5, Math.abs(this.velocityZ) * 0.55);
          if (this.petRejectCooldownSec <= 0) {
            this.petRejectCooldownSec = 0.65;
            this.hooks.onPetTooBigReject?.(pet.species, this.diameter, pet.position.clone());
          }
        }
      }
    }
  }

  private stepCalmWander(pet: FieldPetEntity, dt: number, walkSpeed: number): void {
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
    pet.position.x += Math.sin(pet.heading) * walkSpeed * dt;
    pet.position.z += Math.cos(pet.heading) * walkSpeed * dt;
  }

  private rebuildVisualPetAttachments(): void {
    this.clearStuckVisualPets();
    const maxVisual = FREE_BASELINE_CONFIG.maxVisualBallAttachments;
    for (let i = 0; i < this.stuckPets.length && this.visualStuckPets.length < maxVisual; i++) {
      const rec = this.stuckPets[i]!;
      this.attachVisualPetToBall(rec.speciesId, rec.mutation);
    }
    for (
      let i = 0;
      i < this.stuckMysteryEggs.length && this.visualStuckPets.length < maxVisual;
      i++
    ) {
      this.attachVisualMysteryEggToBall(this.stuckMysteryEggs[i]!.rarityTier);
    }
  }

  private attachVisualPetToBall(speciesId: string, mutation: MutationType): void {
    const maxVisual = FREE_BASELINE_CONFIG.maxVisualBallAttachments;
    if (this.visualStuckPets.length >= maxVisual) return;

    const index = this.visualStuckPets.length;
    const normal = getFibonacciSphereNormal(index, maxVisual);
    const mesh = this.petAdapter.createPetMesh(speciesId, mutation, 'S');
    this.mountAttachmentMesh(mesh, normal);
  }

  private attachVisualMysteryEggToBall(rarityTier: RarityTier): void {
    const maxVisual = FREE_BASELINE_CONFIG.maxVisualBallAttachments;
    if (this.visualStuckPets.length >= maxVisual) return;

    const index = this.visualStuckPets.length;
    const normal = getFibonacciSphereNormal(index, maxVisual);
    const mesh = this.petAdapter.createMysteryEggCritterMesh
      ? this.petAdapter.createMysteryEggCritterMesh(rarityTier)
      : this.petAdapter.createPetMesh('w1_penguin', 'gold', 'S');
    this.mountAttachmentMesh(mesh, normal);
  }

  private mountAttachmentMesh(mesh: THREE.Object3D, normal: THREE.Vector3): void {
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
    this.ballVisual.root.position.set(
      this.position.x,
      this.getActiveVerticalOffset(),
      this.position.z
    );
    this.ballVisual.setDiameter(this.visualDiameter);
  }
}
