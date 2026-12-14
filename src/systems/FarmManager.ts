import type {
  MutationType,
  OfflinePinataState,
  OwnedPet,
  PlayableWorldId,
  PlayerSaveData,
  SleighState,
} from '../shared/types';
import { FREE_BASELINE_CONFIG, PASS_CONFIGS } from '../config/shop';
import {
  getTreeHeightMeters,
  getTreeUpgradeCost,
  TREE_UPGRADE_CONFIG,
} from '../config/upgrades';
import { getPetSpecies, getSpeciesByWorld, MUTATION_CONFIGS } from '../config/pets';
import { WORLDS_CONFIG } from '../config/worlds';
import { EconomyManager } from './EconomyManager';
import type { PetManager } from './PetManager';
import { ensureRound1SaveFields } from './_saveCompat';

export interface FarmGiftBox {
  id: string;
  petUid: string;
  worldId: PlayableWorldId;
  valueCoins: number;
  createdAt: number;
}

export interface SleighDispatchResult {
  dispatched: boolean;
  mode: 'manual' | 'auto_free' | 'auto_pass_b';
  rawCoins: number;
  coinsAwarded: number;
  giftCount: number;
}

export interface TreeUpgradeResult {
  success: boolean;
  newLevel: number;
  newHeightMeters: number;
  cost: number;
  reason?: 'max_level' | 'insufficient_coins';
}

export interface RebirthResult {
  success: boolean;
  newRebirthCount: number;
  newMaxEquipSlots: number;
  reason?: 'tree_level_too_low';
}

export interface OfflineKickResult {
  success: boolean;
  coinsAwarded: number;
  offlineSeconds: number;
  ballDiameter: number;
  bonusPetSpeciesId?: string | null;
  bonusPetMutation?: MutationType | null;
}

export interface FarmTickCallbacks {
  onGiftsSpawned?: (gifts: FarmGiftBox[]) => void;
  onSleighDispatched?: (result: SleighDispatchResult) => void;
}

export interface PinataPopInput {
  stuckPetCount: number;
  stuckPets?: ReadonlyArray<{ speciesId: string; mutation?: MutationType }>;
  stuckSpeciesIds?: string[];
  stuckFoodCount?: number;
  diameter?: number;
  worldTierMult?: number;
  hitchhikeCapMult?: number;
  feverActive?: boolean;
  heatMultiplier?: 1 | 2 | 3;
}

export interface PinataPopResult {
  baseCoins: number;
  feverBonusCoins: number;
  heatBonusCoins: number;
  heatMultiplier: 1 | 2 | 3;
  totalCoins: number;
  sleighInjectedCoins: number;
  feverActive: boolean;
}

const GIFT_SPAWN_INTERVAL_SEC = 2.5;
const MAX_GROUND_GIFTS = 30;
const SLEIGH_ANIMATION_SEC = 3.0;
const MIN_OFFLINE_SECONDS_FOR_PINATA = 30;

let giftIdCounter = 1;

/**
 * 农场经营、雪橇发车、圣诞树升级/无损转生与离线皮纳塔系统：
 * - 基地上阵宠物定时吐礼盒 -> 磁吸装雪橇
 * - 免费 45s CD / 60% 保底自动发车 vs 手动摇铃 100% + 50% 红包 vs Pass B 无 CD 100% 全自动
 * - 圣诞树 Lv.1~50 升级与 Lv.25+ 无损转生（仅重置树级，绝对保留所有宠物/图鉴/世界/升级）
 * - 离线巨型皮纳塔结算与一脚踢爆
 */
export class FarmManager {
  private readonly save: PlayerSaveData;
  private readonly economy: EconomyManager;

  private groundGifts: FarmGiftBox[] = [];
  private giftSpawnTimer = 0;
  private sleighOutTimer = 0;

  private sleigh: SleighState;
  private pendingOfflinePinata: OfflinePinataState | null = null;
  private callbacks: FarmTickCallbacks = {};
  private pets?: PetManager;

  constructor(
    save: PlayerSaveData,
    economy: EconomyManager,
    callbacks: FarmTickCallbacks = {},
    pets?: PetManager
  ) {
    this.save = save;
    this.economy = economy;
    this.callbacks = callbacks;
    this.pets = pets;
    ensureRound1SaveFields(this.save);
    this.sleigh = {
      pendingCoins: 0,
      pendingGiftCount: 0,
      autoCooldownRemainingSec: this.hasPassB()
        ? 0
        : FREE_BASELINE_CONFIG.freeAutoSleighCooldownSec,
      autoCooldownTotalSec: this.hasPassB()
        ? 0
        : FREE_BASELINE_CONFIG.freeAutoSleighCooldownSec,
      isSleighOut: false,
    };
  }

  public setPetManager(pets: PetManager): void {
    this.pets = pets;
  }

  public setCallbacks(callbacks: FarmTickCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  private hasPassB(): boolean {
    return this.economy.hasPass('pass_b');
  }

  public getSleighState(): SleighState {
    const hasB = this.hasPassB();
    return {
      ...this.sleigh,
      autoCooldownTotalSec: hasB ? 0 : FREE_BASELINE_CONFIG.freeAutoSleighCooldownSec,
      autoCooldownRemainingSec: hasB ? 0 : Math.max(0, this.sleigh.autoCooldownRemainingSec),
    };
  }

  public getGroundGifts(): readonly FarmGiftBox[] {
    return this.groundGifts;
  }

  public getPendingOfflinePinata(): OfflinePinataState | null {
    return this.pendingOfflinePinata;
  }

  public getTreeHeightMeters(): number {
    return getTreeHeightMeters(this.save.treeLevel);
  }

  // ============================================================================
  // 主循环：宠物吐礼盒 + 磁吸装雪橇 + 自动发车
  // ============================================================================

  public update(dt: number, options?: { isPlayerNearHome?: boolean }): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const clampedDt = Math.min(dt, 1.0);

    // 1. 更新雪橇外出巡游动画定时器
    if (this.sleigh.isSleighOut) {
      this.sleighOutTimer -= clampedDt;
      if (this.sleighOutTimer <= 0) {
        this.sleighOutTimer = 0;
        this.sleigh.isSleighOut = false;
      }
    }

    // 2. 基地宠物定时吐礼盒
    const equippedPets = this.save.pets.filter((p) => p.isEquipped);
    if (equippedPets.length > 0) {
      this.giftSpawnTimer += clampedDt;
      while (this.giftSpawnTimer >= GIFT_SPAWN_INTERVAL_SEC) {
        this.giftSpawnTimer -= GIFT_SPAWN_INTERVAL_SEC;
        this.spawnGiftBatch(equippedPets.map((p) => p.uid));
      }
    }

    // 3. 磁吸装雪橇（Pass B 管家全场自动磁吸，或玩家靠近基地自动大磁吸）
    const hasB = this.hasPassB();
    if (hasB || options?.isPlayerNearHome) {
      this.magnetizeGiftsToSleigh();
    }

    // 4. 自动发车逻辑
    if (hasB) {
      this.sleigh.autoCooldownRemainingSec = 0;
      this.sleigh.autoCooldownTotalSec = 0;
      if (this.sleigh.pendingCoins > 0 && !this.sleigh.isSleighOut) {
        this.executeDispatch('auto_pass_b', PASS_CONFIGS.pass_b.effects.autoSleighRatePct ?? 1.0);
      }
    } else {
      this.sleigh.autoCooldownTotalSec = FREE_BASELINE_CONFIG.freeAutoSleighCooldownSec;
      this.sleigh.autoCooldownRemainingSec = Math.max(
        0,
        this.sleigh.autoCooldownRemainingSec - clampedDt
      );

      if (this.sleigh.autoCooldownRemainingSec <= 0) {
        this.magnetizeGiftsToSleigh();
        if (this.sleigh.pendingCoins > 0) {
          this.executeDispatch('auto_free', FREE_BASELINE_CONFIG.freeAutoSleighYieldRate);
        }
        this.sleigh.autoCooldownRemainingSec = FREE_BASELINE_CONFIG.freeAutoSleighCooldownSec;
      }
    }
  }

  private spawnGiftBatch(equippedUids: string[]): void {
    const totalCoinsPerSec = this.economy.getTotalCoinsPerSec();
    if (totalCoinsPerSec <= 0 || equippedUids.length === 0) return;

    const batchCoins = totalCoinsPerSec * GIFT_SPAWN_INTERVAL_SEC;
    const perGiftCoins = batchCoins / equippedUids.length;
    const activeWorld: PlayableWorldId =
      this.save.currentWorld === 'plaza' ? 'w1' : this.save.currentWorld;

    const spawned: FarmGiftBox[] = [];
    const now = Date.now();

    for (const petUid of equippedUids) {
      if (this.groundGifts.length >= MAX_GROUND_GIFTS) {
        // 超出同屏上限时将价值合并进现有礼盒，保证 0 收益丢失且不卡顿
        const last = this.groundGifts[this.groundGifts.length - 1];
        if (last) {
          last.valueCoins += perGiftCoins;
        }
        continue;
      }

      giftIdCounter += 1;
      const box: FarmGiftBox = {
        id: `gift_${giftIdCounter}`,
        petUid,
        worldId: activeWorld,
        valueCoins: perGiftCoins,
        createdAt: now,
      };
      this.groundGifts.push(box);
      spawned.push(box);
    }

    if (spawned.length > 0) {
      this.callbacks.onGiftsSpawned?.(spawned);
    }
  }

  /**
   * 磁吸基地地面全部礼盒装入雪橇
   */
  public magnetizeGiftsToSleigh(): number {
    if (this.groundGifts.length === 0) return 0;
    let pulledCoins = 0;
    const pulledCount = this.groundGifts.length;

    for (const g of this.groundGifts) {
      pulledCoins += g.valueCoins;
    }
    this.groundGifts = [];
    this.sleigh.pendingCoins += pulledCoins;
    this.sleigh.pendingGiftCount += pulledCount;
    return pulledCount;
  }

  /**
   * 玩家手动摇铃发车：强制磁吸所有地面礼盒并 100% + 50% 红包（1.5x）发车
   */
  public manualDispatchSleigh(): SleighDispatchResult {
    this.magnetizeGiftsToSleigh();
    if (this.sleigh.pendingCoins <= 0) {
      return {
        dispatched: false,
        mode: 'manual',
        rawCoins: 0,
        coinsAwarded: 0,
        giftCount: 0,
      };
    }

    const result = this.executeDispatch(
      'manual',
      FREE_BASELINE_CONFIG.manualSleighBonusMultiplier
    );
    if (!this.hasPassB()) {
      this.sleigh.autoCooldownRemainingSec = FREE_BASELINE_CONFIG.freeAutoSleighCooldownSec;
    }
    return result;
  }

  /**
   * 根据球内每只宠物的实际所属世界倍率计算有效产值倍率（所有粘附宠物所属世界倍率的平均值，保留 2 位小数）；
   * 若球内无宠物则返回 fallbackWorldMult。
   */
  public computeEffectiveWorldMultiplier(
    stuckPets: ReadonlyArray<{ speciesId: string }>,
    fallbackWorldMult: number
  ): number {
    if (!stuckPets || stuckPets.length === 0) {
      return fallbackWorldMult;
    }
    let sum = 0;
    for (const pet of stuckPets) {
      const species = getPetSpecies(pet.speciesId);
      const mult = WORLDS_CONFIG[species.worldId]?.economyTierMultiplier ?? fallbackWorldMult;
      sum += mult;
    }
    return Number((sum / stuckPets.length).toFixed(2));
  }

  /**
   * 基地皮纳塔炸球收益结算（V6.6 按粘附动物产值权重结算 + Heat 连击倍率 x1/x2/x3 + Sticky Fever +25% + 蹭车封顶）
   */
  public collectPinataPop(input: PinataPopInput): PinataPopResult {
    const activeWorld = this.save.currentWorld;
    const effectiveWorldMult =
      input.worldTierMult ?? WORLDS_CONFIG[activeWorld].economyTierMultiplier;
    const capMult =
      input.hitchhikeCapMult !== undefined &&
      Number.isFinite(input.hitchhikeCapMult) &&
      input.hitchhikeCapMult > 0
        ? input.hitchhikeCapMult
        : undefined;
    const worldMult =
      capMult !== undefined ? Math.min(effectiveWorldMult, capMult) : effectiveWorldMult;

    const petEntries: Array<{ speciesId: string; mutation?: MutationType }> =
      input.stuckPets && input.stuckPets.length > 0
        ? [...input.stuckPets]
        : input.stuckSpeciesIds && input.stuckSpeciesIds.length > 0
          ? input.stuckSpeciesIds.map((speciesId) => ({ speciesId }))
          : [];

    let petWeightedScore = 0;
    if (petEntries.length > 0) {
      for (const entry of petEntries) {
        const sp = getPetSpecies(entry.speciesId);
        const mutMult = entry.mutation ? (MUTATION_CONFIGS[entry.mutation]?.multiplier ?? 1) : 1;
        const petWorldMult = WORLDS_CONFIG[sp.worldId]?.economyTierMultiplier ?? 1;
        const capScale =
          capMult !== undefined && petWorldMult > capMult ? capMult / petWorldMult : 1;
        petWeightedScore += sp.baseCoinsPerSec * 1.6 * mutMult * capScale;
      }
    } else {
      petWeightedScore = Math.max(0, input.stuckPetCount) * 16 * worldMult;
    }

    const fillerScore =
      (Math.max(0, input.stuckFoodCount ?? 0) * 8 + Math.max(0, input.diameter ?? 0) * 4) *
      worldMult;

    const baseCoins = Math.max(
      0,
      Math.round((petWeightedScore + fillerScore) * this.economy.getGlobalMultiplier())
    );
    const feverActive = Boolean(input.feverActive);
    const feverBonusCoins = feverActive ? Math.round(baseCoins * 0.25) : 0;
    const heatMultiplier: 1 | 2 | 3 =
      input.heatMultiplier === 3 ? 3 : input.heatMultiplier === 2 ? 2 : 1;
    const afterFever = baseCoins + feverBonusCoins;
    const heatBonusCoins =
      heatMultiplier > 1 ? Math.round(afterFever * (heatMultiplier - 1)) : 0;
    const totalCoins = this.economy.addCoins(afterFever + heatBonusCoins);

    const sleighInjectedCoins = Math.round(totalCoins * 0.35);
    if (sleighInjectedCoins > 0) {
      this.addSleighPendingCoins(
        sleighInjectedCoins,
        Math.max(1, petEntries.length || input.stuckPetCount)
      );
    }

    return {
      baseCoins,
      feverBonusCoins,
      heatBonusCoins,
      heatMultiplier,
      totalCoins,
      sleighInjectedCoins,
      feverActive,
    };
  }

  /**
   * 直接向雪橇注入礼盒金币（例如回盘炸球或事件额外塞盒）
   */
  public addSleighPendingCoins(coins: number, giftCount = 1): void {
    if (!Number.isFinite(coins) || coins <= 0) return;
    this.sleigh.pendingCoins += coins;
    this.sleigh.pendingGiftCount += Math.max(1, giftCount);
  }

  private executeDispatch(
    mode: 'manual' | 'auto_free' | 'auto_pass_b',
    multiplier: number
  ): SleighDispatchResult {
    const rawCoins = this.sleigh.pendingCoins;
    const giftCount = this.sleigh.pendingGiftCount;
    const coinsAwarded = Math.max(1, Math.round(rawCoins * multiplier));

    this.sleigh.pendingCoins = 0;
    this.sleigh.pendingGiftCount = 0;
    this.sleigh.isSleighOut = true;
    this.sleighOutTimer = SLEIGH_ANIMATION_SEC;

    this.economy.addCoins(coinsAwarded);

    const result: SleighDispatchResult = {
      dispatched: true,
      mode,
      rawCoins: Math.round(rawCoins),
      coinsAwarded,
      giftCount,
    };

    this.callbacks.onSleighDispatched?.(result);
    return result;
  }

  // ============================================================================
  // 圣诞树升级与无损转生
  // ============================================================================

  public getTreeUpgradeCost(): number {
    return getTreeUpgradeCost(this.save.treeLevel);
  }

  public upgradeTree(): TreeUpgradeResult {
    if (this.save.treeLevel >= TREE_UPGRADE_CONFIG.maxLevel) {
      return {
        success: false,
        newLevel: this.save.treeLevel,
        newHeightMeters: this.getTreeHeightMeters(),
        cost: Infinity,
        reason: 'max_level',
      };
    }

    const cost = getTreeUpgradeCost(this.save.treeLevel);
    if (!this.economy.spendCoins(cost)) {
      return {
        success: false,
        newLevel: this.save.treeLevel,
        newHeightMeters: this.getTreeHeightMeters(),
        cost,
        reason: 'insufficient_coins',
      };
    }

    this.save.treeLevel += 1;
    return {
      success: true,
      newLevel: this.save.treeLevel,
      newHeightMeters: this.getTreeHeightMeters(),
      cost,
    };
  }

  /**
   * 祈愿星等活动免费赠送圣诞树等级（封顶 maxLevel）
   */
  public grantFreeTreeLevels(levels: number): number {
    if (!Number.isFinite(levels) || levels <= 0) return 0;
    const prev = this.save.treeLevel;
    this.save.treeLevel = Math.min(TREE_UPGRADE_CONFIG.maxLevel, this.save.treeLevel + Math.floor(levels));
    return this.save.treeLevel - prev;
  }

  public canRebirthTree(): boolean {
    return this.save.treeLevel >= TREE_UPGRADE_CONFIG.rebirthRequiredTreeLevel;
  }

  /**
   * 无损圣诞树转生：仅重置 treeLevel -> 1，
   * 绝对保留全部宠物、图鉴、满星记录、已解锁世界与雪球升级！
   */
  public rebirthTree(): RebirthResult {
    if (!this.canRebirthTree()) {
      return {
        success: false,
        newRebirthCount: this.save.rebirthCount,
        newMaxEquipSlots: this.economy.getMaxEquipSlots(),
        reason: 'tree_level_too_low',
      };
    }

    this.save.treeLevel = 1;
    this.save.rebirthCount += 1;

    return {
      success: true,
      newRebirthCount: this.save.rebirthCount,
      newMaxEquipSlots: this.economy.getMaxEquipSlots(),
    };
  }

  // ============================================================================
  // 离线巨型皮纳塔结算与一脚踢爆
  // ============================================================================

  public evaluateOfflinePinata(
    nowTimestamp = Date.now(),
    minOfflineSec = MIN_OFFLINE_SECONDS_FOR_PINATA
  ): OfflinePinataState | null {
    const lastTs = Number.isFinite(this.save.lastSaveTimestamp)
      ? this.save.lastSaveTimestamp
      : nowTimestamp;
    const offlineSeconds = Math.max(0, (nowTimestamp - lastTs) / 1000);
    if (offlineSeconds < minOfflineSec) {
      this.pendingOfflinePinata = null;
      return null;
    }

    const hasPassB = this.hasPassB();
    const hasPassC = this.economy.hasPass('pass_c');

    const maxCapHours = hasPassB
      ? PASS_CONFIGS.pass_b.effects.offlineCapHours ?? 12
      : FREE_BASELINE_CONFIG.freeOfflineCapHours;
    const maxCapSeconds = maxCapHours * 3600;
    const effectiveSeconds = Math.min(offlineSeconds, maxCapSeconds);
    const cappedHours = Number((effectiveSeconds / 3600).toFixed(2));

    const storageMult = hasPassC
      ? PASS_CONFIGS.pass_c.effects.offlineStorageMultiplier ?? 2
      : 1;

    const currentRate = this.economy.getTotalCoinsPerSec();
    const effectiveRate = Math.max(5, currentRate);
    const accumulatedCoins = Math.max(
      50,
      Math.round(
        effectiveSeconds *
          effectiveRate *
          FREE_BASELINE_CONFIG.offlineYieldMultiplier *
          storageMult
      )
    );

    const ballDiameter = Number(
      Math.min(28, 3.8 + Math.log10(Math.max(10, accumulatedCoins)) * 2.4).toFixed(1)
    );

    const { speciesId: bonusSpeciesId, mutation: bonusMutation } =
      this.resolveOfflineBonusPet(cappedHours);

    this.pendingOfflinePinata = {
      offlineSeconds: Math.round(offlineSeconds),
      cappedHours,
      accumulatedCoins,
      ballDiameter,
      bonusSpeciesId,
      bonusMutation,
    };

    return this.pendingOfflinePinata;
  }

  private resolveOfflineBonusPet(cappedHours: number): {
    speciesId: string;
    mutation: MutationType;
  } {
    const highestWorld: PlayableWorldId = this.save.unlockedWorlds.includes('w4')
      ? 'w4'
      : this.save.unlockedWorlds.includes('w3')
        ? 'w3'
        : this.save.unlockedWorlds.includes('w2')
          ? 'w2'
          : 'w1';
    const worldPool = getSpeciesByWorld(highestWorld, false);
    const discoveredInWorld = worldPool.filter((sp) =>
      this.save.discoveredSpeciesIds.includes(sp.id)
    );
    const bonusPool =
      discoveredInWorld.length > 0
        ? discoveredInWorld
        : worldPool.filter((sp) => sp.zoneTier === 0);
    const speciesId = bonusPool[0]?.id ?? worldPool[0]?.id ?? 'w1_penguin';
    const mutation: MutationType = cappedHours >= 1 ? 'gold' : 'normal';
    return { speciesId, mutation };
  }

  public setPendingOfflinePinata(state: OfflinePinataState | null): void {
    this.pendingOfflinePinata = state;
  }

  public kickOfflinePinata(nowTimestamp = Date.now()): OfflineKickResult {
    if (!this.pendingOfflinePinata) {
      return {
        success: false,
        coinsAwarded: 0,
        offlineSeconds: 0,
        ballDiameter: 0,
        bonusPetSpeciesId: null,
        bonusPetMutation: null,
      };
    }

    const { accumulatedCoins, offlineSeconds, ballDiameter, cappedHours } =
      this.pendingOfflinePinata;
    const fallbackPet = this.resolveOfflineBonusPet(cappedHours);
    const bonusSpeciesId = this.pendingOfflinePinata.bonusSpeciesId ?? fallbackPet.speciesId;
    const bonusMutation = this.pendingOfflinePinata.bonusMutation ?? fallbackPet.mutation;

    const awarded = this.economy.addCoins(accumulatedCoins);

    if (this.pets) {
      this.pets.addPet(bonusSpeciesId, bonusMutation);
    } else {
      if (!this.save.discoveredSpeciesIds.includes(bonusSpeciesId)) {
        this.save.discoveredSpeciesIds.push(bonusSpeciesId);
      }
      const pet: OwnedPet = {
        uid: `offline_${nowTimestamp.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        speciesId: bonusSpeciesId,
        mutation: bonusMutation,
        star: 0,
        sizeTier: 'S',
        feedExp: 0,
        isEquipped: false,
        equipSlotIndex: null,
        obtainedAt: nowTimestamp,
      };
      this.save.pets.push(pet);
    }

    this.pendingOfflinePinata = null;
    this.save.lastSaveTimestamp = nowTimestamp;

    return {
      success: true,
      coinsAwarded: awarded,
      offlineSeconds,
      ballDiameter,
      bonusPetSpeciesId: bonusSpeciesId,
      bonusPetMutation: bonusMutation,
    };
  }
}
