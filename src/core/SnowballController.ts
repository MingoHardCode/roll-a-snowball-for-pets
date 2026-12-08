import * as THREE from 'three';
import type {
  BallSkinId,
  BouncePadConfig,
  FeverState,
  FireworkLauncherConfig,
  IceWallGateConfig,
  MutationType,
  PetAnimMode,
  PetSpecies,
  PlayableWorldId,
  SizeTier,
  SnowballState,
  SpeedBoostZoneConfig,
  Vec3,
  WorldId,
  WorldPortalConfig,
  WorldUnlockGateConfig,
} from '../shared/types';
import { PET_SPECIES_LIST, getSpeciesByWorld, rollMutation } from '../config/pets';
import { FREE_BASELINE_CONFIG, PASS_CONFIGS, STARTER_PACK_CONFIG } from '../config/shop';
import { getUpgradeValue } from '../config/upgrades';
import {
  HOME_BASE_PLOTS,
  PLAYABLE_WORLD_IDS,
  PLAZA_CONFIG,
  UNIFIED_WORLD_BOUNDS,
  WORLDS_CONFIG,
  getWorldIdForPosition,
} from '../config/worlds';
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
}

export interface PlayerStatModifiers {
  initialRadiusLevel: number;
  rollGrowthLevel: number;
  moveSpeedLevel: number;
  hasPassA: boolean;
  hasPassB: boolean;
  hasPassC: boolean;
  hasPassD: boolean;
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
  private gateBumpCooldown = 0;
  private fullBumpCooldown = 0;
  private bossHitCooldown = 0;
  private trailEmitTimer = 0;
  private fireworkCooldown = 0;
  private stickComboCount = 0;
  private stickComboResetTimer = 0;
  private feverRemainingSec = 0;

  private unlockedWorldsSet = new Set<PlayableWorldId>(['w1']);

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
    hasPassA: false,
    hasPassB: false,
    hasPassC: false,
    hasPassD: false,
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

    this.resetToWorldSpawn('w1');
  }

  public setUnlockedWorlds(unlocked: readonly PlayableWorldId[]): void {
    this.unlockedWorldsSet = new Set<PlayableWorldId>(unlocked);
    this.unlockedWorldsSet.add('w1');
  }

  public setModifiers(mods: PlayerStatModifiers): void {
    const prevInitial = this.getInitialDiameter();
    this.modifiers = { ...mods };
    const nextInitial = this.getInitialDiameter();
    if (this.stuckPets.length === 0 && this.stuckFoodCount === 0 && this.diameter < nextInitial) {
      this.diameter = nextInitial;
    } else if (nextInitial > prevInitial && this.diameter < nextInitial) {
      this.diameter = nextInitial;
    }
    this.refreshBallSkin();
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

  /** 兼容保留（方案 1 已移除内部冰墙） */
  public getBrokenWallIds(): Set<string> {
    return new Set<string>();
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
    this.diameter = Math.max(this.diameter, this.getInitialDiameter());
    this.visualDiameter = this.diameter;
    this.refreshBallSkin();
    this.syncBallTransform();
  }

  /**
   * 0 CD 一键回盘炸开：
   * 永久回到南端神兽炫耀大道 Slot 0 自家圆盘位置并触发收获结算
   */
  public recallAndPop(): RecallPopPayload | null {
    const homePlot = HOME_BASE_PLOTS[PLAYER_BASE_SLOT]!;
    const padWorldPos = new THREE.Vector3(
      homePlot.origin.x + homePlot.pinataPadOffset.x,
      0,
      homePlot.origin.z + homePlot.pinataPadOffset.z
    );

    this.position.x = padWorldPos.x;
    this.position.z = padWorldPos.z;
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
    };

    this.clearStuckVisualPets();
    this.stuckPets = [];
    this.stuckFoodCount = 0;
    this.hasStuckThiefBear = false;
    this.stickComboCount = 0;
    this.stickComboResetTimer = 0;
    this.diameter = this.getInitialDiameter();
    this.visualDiameter = this.diameter * 0.72;
    this.refreshBallSkin();
    this.syncBallTransform();

    if (hasRewards && this.hooks.onRecallPop) {
      this.hooks.onRecallPop(payload);
    }

    return hasRewards ? payload : null;
  }

  public triggerSprint(): boolean {
    if (this.sprintCooldownSec > 0) return false;
    this.sprintActiveSec = 1.6;
    this.sprintCooldownSec = 3.2;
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
   * 一体化大陆野外刷新：同时维持 W1~W4 已解锁区段与东西广场的怪物/糖果，
   * 距离玩家超过 260m 的实体自动隐藏 Mesh 保证 60 FPS。
   */
  public ensureFieldPopulation(
    _activeWorldId: WorldId,
    createFoodMesh: (isGolden: boolean, worldId: WorldId) => THREE.Object3D
  ): void {
    const zonesToPopulate: PlayableWorldId[] = PLAYABLE_WORLD_IDS.filter((w) =>
      this.unlockedWorldsSet.has(w)
    );

    for (const wId of zonesToPopulate) {
      const cfg = WORLDS_CONFIG[wId];

      // 1. 糖果食物（每个已解锁区保持 22 颗）
      const targetFoodCount = 22;
      const curFoods = this.fieldFoods.filter((f) => f.worldId === wId);
      for (let i = curFoods.length; i < targetFoodCount; i++) {
        const isGolden = this.modifiers.goldRainActive || Math.random() < 0.14;
        const pos = this.pickFieldPosition(wId, i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2);
        const worldPos = new THREE.Vector3(pos.x, 0.55, pos.z);
        const mesh = createFoodMesh(isGolden, wId);
        mesh.position.copy(worldPos);
        this.fieldGroup.add(mesh);

        this.fieldFoods.push({
          id: `food_${this.fieldSeedCounter++}`,
          worldId: wId,
          position: worldPos,
          isGolden,
          diameterGain: cfg.mechanics.foodDiameterGain * (isGolden ? 3 : 1),
          beingPulled: false,
          mesh,
        });
      }

      // 2. 野生宠物（每个已解锁区保持 22 只）
      const targetPetCount = 22;
      const curPets = this.fieldPets.filter((p) => p.worldId === wId);
      const pool = getSpeciesByWorld(wId, false);
      const luck = this.getMutationLuckMultiplier();

      for (let i = curPets.length; i < targetPetCount; i++) {
        const species = this.pickWeightedSpecies(pool);
        const mutation = rollMutation(luck);
        const pos = this.pickFieldPosition(wId, species.zoneTier);
        const worldPos = new THREE.Vector3(pos.x, 0, pos.z);
        const mesh = this.petAdapter.createPetMesh(species.id, mutation, 'S');
        mesh.position.copy(worldPos);
        this.fieldGroup.add(mesh);

        this.fieldPets.push({
          id: `fpet_${this.fieldSeedCounter++}`,
          worldId: wId,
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

    // 东翼 Boss / 西翼广场少量金糖果
    const plazaFoods = this.fieldFoods.filter((f) => f.worldId === 'plaza');
    for (let i = plazaFoods.length; i < 10; i++) {
      const isGolden = this.modifiers.goldRainActive || Math.random() < 0.25;
      const pos = this.pickFieldPosition('plaza', 0);
      const worldPos = new THREE.Vector3(pos.x, 0.55, pos.z);
      const mesh = createFoodMesh(isGolden, 'plaza');
      mesh.position.copy(worldPos);
      this.fieldGroup.add(mesh);
      this.fieldFoods.push({
        id: `food_${this.fieldSeedCounter++}`,
        worldId: 'plaza',
        position: worldPos,
        isGolden,
        diameterGain: WORLDS_CONFIG.plaza.mechanics.foodDiameterGain * (isGolden ? 3 : 1),
        beingPulled: false,
        mesh,
      });
    }

    // 根据 Z 距离显隐裁剪遥远实体
    for (const pet of this.fieldPets) {
      if (pet.mesh) {
        pet.mesh.visible = Math.abs(pet.position.z - this.position.z) <= 260;
      }
    }
    for (const food of this.fieldFoods) {
      if (food.mesh) {
        food.mesh.visible = Math.abs(food.position.z - this.position.z) <= 260;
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
    if (worldId === 'plaza') {
      const isEast = Math.random() < 0.5;
      const anchor = isEast ? PLAZA_CONFIG.bossPosition : PLAZA_CONFIG.campfirePosition;
      const angle = Math.random() * Math.PI * 2;
      const dist = 10 + Math.random() * 24;
      return {
        x: THREE.MathUtils.clamp(anchor.x + Math.cos(angle) * dist, UNIFIED_WORLD_BOUNDS.minX + 6, UNIFIED_WORLD_BOUNDS.maxX - 6),
        y: 0,
        z: THREE.MathUtils.clamp(anchor.z + Math.sin(angle) * dist, 14, 130),
      };
    }

    if (worldId === 'w1') {
      // 新手出生在 z=113 正面沿中轴大道直接就能吃到 Tier 0 糖果与雪地萌宠，向北纵深至 -175
      if (zoneTier === 0) {
        // 既有南端中央大道 (x ∈ [-20, 20], z ∈ [26, 90]) 又有 W1 前段 (z ∈ [-45, 25])
        if (Math.random() < 0.45) {
          return {
            x: (Math.random() * 2 - 1) * 18,
            y: 0,
            z: 28 + Math.random() * 60,
          };
        }
        return {
          x: (Math.random() * 2 - 1) * 72,
          y: 0,
          z: -45 + Math.random() * 70,
        };
      }
      if (zoneTier === 1) {
        return {
          x: (Math.random() * 2 - 1) * 74,
          y: 0,
          z: -112 + Math.random() * 65,
        };
      }
      return {
        x: (Math.random() * 2 - 1) * 74,
        y: 0,
        z: -168 + Math.random() * 56,
      };
    }

    const cfg = WORLDS_CONFIG[worldId];
    const minZ = cfg.zRange.minZ + 8;
    const maxZ = cfg.zRange.maxZ - 8;
    const span = maxZ - minZ;
    const bandMin = minZ + ((2 - zoneTier) / 3) * span;
    const bandMax = bandMin + span / 3;
    return {
      x: (Math.random() * 2 - 1) * 74,
      y: 0,
      z: bandMin + Math.random() * (bandMax - bandMin),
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
    this.boostRemainingSec = Math.max(0, this.boostRemainingSec - clampedDt);
    this.sprintCooldownSec = Math.max(0, this.sprintCooldownSec - clampedDt);
    this.sprintActiveSec = Math.max(0, this.sprintActiveSec - clampedDt);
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
    const cfg = WORLDS_CONFIG[activeZoneId];

    // 刷新一体化大陆野外实体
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

    // 2. 合成实际速度
    const upgradeSpeed = getUpgradeValue('move_speed', this.modifiers.moveSpeedLevel);
    let speed = upgradeSpeed * cfg.mechanics.baseMoveSpeed;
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

    // 3. 单滑行轴向分离碰撞（防卡墙 + 世界大门解锁检测）
    const prevX = this.position.x;
    const prevZ = this.position.z;
    const radius = Math.max(0.5, this.diameter * 0.5);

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

    if (movedDist > 0.0002 && this.verticalOffset < 0.25) {
      this.tmpDir.set(movedDx, 0, movedDz).normalize();
      this.tmpAxis.copy(UP_VEC).cross(this.tmpDir).normalize();
      const angle = movedDist / visualRadius;
      this.tmpQuat.setFromAxisAngle(this.tmpAxis, angle);
      this.ballVisual.shell.quaternion.premultiply(this.tmpQuat);
    }

    // 6. 滚球拖尾粒子回调
    const speedMag = movedDist / Math.max(0.001, clampedDt);
    this.trailEmitTimer += clampedDt;
    if (speedMag > 4 && this.verticalOffset < 0.3 && this.trailEmitTimer >= 0.055) {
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
    // 1. 南端炫耀大道+东西翼广场 (z >= 10) 使用 UNIFIED_WORLD_BOUNDS，北侧 4 大赛道 (z < 10) 约束在 [-88, 88]
    const minX = (worldZ >= 10 ? UNIFIED_WORLD_BOUNDS.minX : -88) + radius;
    const maxX = (worldZ >= 10 ? UNIFIED_WORLD_BOUNDS.maxX : 88) - radius;
    const minZ = UNIFIED_WORLD_BOUNDS.minZ + radius;
    const maxZ = UNIFIED_WORLD_BOUNDS.maxZ - radius;

    if (worldX < minX || worldX > maxX || worldZ < minZ || worldZ > maxZ) {
      return false;
    }

    // 2. 仅检测尚未解锁的 3 座主题世界解锁大门 (W2 z=-175 / W3 z=-375 / W4 z=-575)
    for (const wId of ['w2', 'w3', 'w4'] as const) {
      if (this.unlockedWorldsSet.has(wId)) continue;
      const gate = WORLDS_CONFIG[wId].unlockGate;
      if (!gate) continue;
      if (worldZ < gate.z + radius + 1.8) {
        if (this.gateBumpCooldown <= 0) {
          this.gateBumpCooldown = 0.85;
          const unlockedNow = this.hooks.onHitWorldGate?.(gate, {
            x: worldX,
            y: 2.2,
            z: gate.z,
          });
          if (unlockedNow || this.unlockedWorldsSet.has(wId)) {
            return true;
          }
        }
        return false;
      }
    }

    return true;
  }

  private computeAutoRollDirection(): { x: number; z: number } {
    const home = HOME_BASE_PLOTS[PLAYER_BASE_SLOT]!;
    const padX = home.origin.x + home.pinataPadOffset.x;
    const padZ = home.origin.z + home.pinataPadOffset.z;

    const maxCap = this.getMaxStickCapacity();
    if (
      this.stuckPets.length >= maxCap ||
      (this.hasStuckThiefBear && this.stuckPets.length >= 2)
    ) {
      const dx = padX - this.position.x;
      const dz = padZ - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 4.5) {
        this.recallAndPop();
        return { x: 0, z: 0 };
      }
      return { x: dx / dist, z: dz / dist };
    }

    // 计算当前已解锁最北可滚区域下界（Auto 滚球机安全寻路，绝不死撞未解锁大门）
    const safeMinZ = this.getSafeUnlockedMinZ();
    let bestDistSq = Infinity;
    let foundTarget = false;

    if (this.stuckPets.length < maxCap) {
      for (const pet of this.fieldPets) {
        if (!this.unlockedWorldsSet.has(pet.worldId)) continue;
        if (pet.position.z < safeMinZ) continue;
        if (this.diameter < pet.species.minBallDiameter) continue;
        const dx = pet.position.x - this.position.x;
        const dz = pet.position.z - this.position.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          this.autoTargetPos.copy(pet.position);
          foundTarget = true;
        }
      }
    }

    if (!foundTarget) {
      for (const food of this.fieldFoods) {
        if (food.worldId !== 'plaza' && !this.unlockedWorldsSet.has(food.worldId)) continue;
        if (food.position.z < safeMinZ) continue;
        const dx = food.position.x - this.position.x;
        const dz = food.position.z - this.position.z;
        const dSq = dx * dx + dz * dz;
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
        Math.cos(this.autoPatrolAngle) * 44,
        0,
        -40 + Math.sin(this.autoPatrolAngle) * 36
      );
    }

    const dx = this.autoTargetPos.x - this.position.x;
    const dz = this.autoTargetPos.z - this.position.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return { x: 0, z: 0 };
    return { x: dx / len, z: dz / len };
  }

  private getSafeUnlockedMinZ(): number {
    for (const wId of ['w2', 'w3', 'w4'] as const) {
      if (!this.unlockedWorldsSet.has(wId)) {
        const gate = WORLDS_CONFIG[wId].unlockGate;
        if (gate) return gate.z + 10;
      }
    }
    return UNIFIED_WORLD_BOUNDS.minZ + 12;
  }

  private updateHomePadStatus(): void {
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

    // 1. 全图加速斜坡 & 霓虹加速光门（仅检测与当前位置接近的已解锁区）
    for (const wId of PLAYABLE_WORLD_IDS) {
      if (!this.unlockedWorldsSet.has(wId)) continue;
      const wCfg = WORLDS_CONFIG[wId];
      for (const zone of wCfg.boostZones) {
        const zx = zone.position.x;
        const zz = zone.position.z;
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
    }

    // 2. W2 椰林弹跳垫 & W4 跨年烟花炮台冲天弹射
    if (this.verticalOffset <= 0.05 && this.verticalVelocity <= 0) {
      if (this.unlockedWorldsSet.has('w2')) {
        for (const pad of WORLDS_CONFIG.w2.bouncePads) {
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

      if (this.fireworkCooldown <= 0 && this.unlockedWorldsSet.has('w4')) {
        for (const fw of WORLDS_CONFIG.w4.fireworkLaunchers) {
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
            this.diameter = Math.min(45, this.diameter + fw.bonusDiameterGain);
            this.hooks.onFireworkLaunch?.(fw, { x: fx, y: 1.2, z: fz });
            break;
          }
        }
      }
    }

    // 3. 偷货雪熊直接用球碾粘（同图任意位置均生效）
    if (this.activeThiefBear.active && !this.hasStuckThiefBear) {
      const dx = this.position.x - this.activeThiefBear.position.x;
      const dz = this.position.z - this.activeThiefBear.position.z;
      const grabR = radius + 2.6;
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

    // 4. 东翼广场 50m 大嘴 Boss 撞击（精确对齐 {102, 0, 46} 15m 光圈）
    if (this.bossActive && this.bossHitCooldown <= 0) {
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
    const radius = this.diameter * 0.5;
    const feverMagnetBonus = this.feverRemainingSec > 0 ? 0.45 : 0;
    const magnetMult =
      1 +
      cfg.mechanics.gravityMagnetBonus +
      feverMagnetBonus +
      (this.modifiers.hasPassA ? PASS_CONFIGS.pass_a.effects.magnetRadiusBonusPct ?? 0.5 : 0);
    const magnetRadius = (radius + 1.5) * magnetMult;
    const pickupRadius = radius + 0.95;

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

      if (dist <= pickupRadius) {
        const gain = food.diameterGain * growthMult;
        this.diameter = Math.min(45, this.diameter + gain);
        this.stuckFoodCount += 1;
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

    // 2. 野外宠物游走与粘附
    const maxCap = this.getMaxStickCapacity();
    for (let i = this.fieldPets.length - 1; i >= 0; i--) {
      const pet = this.fieldPets[i]!;
      const zDist = Math.abs(pet.position.z - this.position.z);
      if (zDist > 165) continue;

      const dx = this.position.x - pet.position.x;
      const dz = this.position.z - pet.position.z;
      const dist = Math.hypot(dx, dz);
      const canStick =
        this.stuckPets.length < maxCap && this.diameter >= pet.species.minBallDiameter;

      if (canStick && (dist <= magnetRadius || pet.beingPulled)) {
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

      if (canStick && dist <= pickupRadius) {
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
        }
        this.fieldPets.splice(i, 1);
      } else if (
        this.stuckPets.length >= maxCap &&
        this.diameter >= pet.species.minBallDiameter &&
        dist <= pickupRadius &&
        this.fullBumpCooldown <= 0
      ) {
        this.fullBumpCooldown = 2.5;
        this.hooks.onFullStickBump?.(this.getWorldCenterPosition());
      }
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
    } else {
      for (const entry of this.visualStuckPets) {
        this.ballVisual.shell.remove(entry.mesh);
      }
    }
    this.visualStuckPets = [];
  }

  private syncBallTransform(): void {
    this.ballVisual.root.position.set(this.position.x, this.getActiveVerticalOffset(), this.position.z);
    this.ballVisual.setDiameter(this.visualDiameter);
  }
}
