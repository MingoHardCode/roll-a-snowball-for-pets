import type {
  GameSettings,
  NextGoalInfo,
  OwnedPet,
  PassId,
  PlayableWorldId,
  PlayerSaveData,
  PotionId,
  PrestigeTier,
  PrestigeTierConfig,
  ServerEventId,
  SnowballState,
  TrialPetState,
  TrialVoucherId,
  UpgradeId,
} from '../shared/types';
import { ACHIEVEMENT_MAP } from '../config/achievements';
import { POTIONS_CONFIG } from '../config/liveops';
import {
  getDynamicDuckCoinsPerSec,
  getPetSpecies,
  getSpeciesByWorld,
  MAX_STAR_SPECIES_GLOBAL_BONUS,
  MUTATION_CONFIGS,
  SIZE_TIER_CONFIGS,
  STAR_CONFIGS,
} from '../config/pets';
import {
  getPrestigeTierForSpent,
  PASS_CONFIGS,
  STARTER_PACK_CONFIG,
} from '../config/shop';
import {
  getMaxEquipSlots,
  getRebirthMultiplier,
  getSnowballBaseCarryCap,
  getSnowballMaxCap,
  getSnowballStartDiameter,
  getSnowballVisualRingTier,
  getSpeedTierStats,
  getSprintCooldownSec as getConfigSprintCooldownSec,
  getTreeCoinsMultiplier,
  getTreeUpgradeCost,
  getUpgradeCost,
  getUpgradeValue,
  SNOWBALL_UPGRADES,
  type SpeedTierStats,
  TREE_UPGRADE_CONFIG,
} from '../config/upgrades';
import {
  getWorldConfig,
  getWorldEffectiveUnlockCost,
  PLAYABLE_WORLD_IDS,
  PLAZA_CONFIG,
  WORLDS_CONFIG,
} from '../config/worlds';
import { ensureRound1SaveFields } from './_saveCompat';

export interface EconomyExternalHooks {
  getAfkStacks?: () => number;
  isEventActive?: (eventId: ServerEventId) => boolean;
  getAchievementGlobalBonusPct?: () => number;
  getRoomServerAuraPct?: () => number;
  isPotionActive?: (potionId: PotionId) => boolean;
  getActiveTrialPet?: () => TrialPetState | null;
  getTrialVoucherRemainingSec?: (id: TrialVoucherId) => number;
}

export interface GlobalMultiplierBreakdown {
  treeMultiplier: number;
  rebirthMultiplier: number;
  codexMaxStarMultiplier: number;
  achievementMultiplier: number;
  afkCircleMultiplier: number;
  passCMultiplier: number;
  auroraPartyMultiplier: number;
  prestigeCoinsMultiplier: number;
  prestigePetRateMultiplier: number;
  roomServerAuraMultiplier: number;
  potionCoinsMultiplier: number;
  totalMultiplier: number;
}

export interface UpgradePurchaseResult {
  success: boolean;
  upgradeId: UpgradeId;
  newLevel: number;
  cost: number;
  reason?: 'max_level' | 'insufficient_coins';
}

export interface WorldUnlockCheck {
  canUnlock: boolean;
  alreadyUnlocked: boolean;
  missingPreviousWorld: boolean;
  missingCoins: number;
  missingCodex: number;
  requiredCodex: number;
  currentCodex: number;
  coinsCost: number;
  baseCost: number;
  effectiveCost: number;
  discountActive: boolean;
}

export interface UpgradeFlags {
  canUpgradeAnySnowball: boolean;
  canUpgradeTree: boolean;
  canRebirthTree: boolean;
  hasUpgradeableAction: boolean;
}

const SNOWBALL_UPGRADE_IDS: readonly UpgradeId[] = [
  'initial_radius',
  'move_speed',
] as const;

function formatCompactCoins(amount: number): string {
  if (amount >= 1e9) return `${(amount / 1e9).toFixed(2)}B`;
  if (amount >= 1e6) return `${(amount / 1e6).toFixed(2)}M`;
  if (amount >= 1e3) return `${(amount / 1e3).toFixed(1)}K`;
  return String(Math.round(amount));
}

/**
 * 经济系统管理器（V2 终极版）：
 * - 唯一货币 Coins 零漏洞记账与防负/防 NaN 校验
 * - 严格乘法正交全局乘区（含 5 档圣诞荣耀阶梯 Prestige 0..4 与全房共享光环）
 * - 金币主导世界解锁 + 8/10 前序图鉴 7 折减免
 * - 升级红点计算与 HUD 【下一步目标】智能状态机
 */
export class EconomyManager {
  private readonly save: PlayerSaveData;
  private hooks: EconomyExternalHooks;

  constructor(save: PlayerSaveData, hooks: EconomyExternalHooks = {}) {
    this.save = save;
    this.hooks = hooks;
    ensureRound1SaveFields(this.save);
  }

  public updateSettings(patch: Partial<GameSettings>): GameSettings {
    this.save.settings = {
      ...this.save.settings,
      ...patch,
    };
    return { ...this.save.settings };
  }

  public setExternalHooks(hooks: EconomyExternalHooks): void {
    this.hooks = { ...this.hooks, ...hooks };
  }

  public hasPass(passId: PassId): boolean {
    return this.save.ownedPasses.includes(passId);
  }

  public hasPortableBeamAccess(now = Date.now()): boolean {
    if (this.hasPass('pass_e')) return true;
    if (this.hooks.getTrialVoucherRemainingSec) {
      return this.hooks.getTrialVoucherRemainingSec('portable_beam') > 0;
    }
    return (this.save.activeTrialVouchers?.portable_beam ?? 0) > now;
  }

  public hasSuperMagnetAccess(now = Date.now()): boolean {
    if (this.hasPass('pass_b')) return true;
    if (this.hooks.getTrialVoucherRemainingSec) {
      return this.hooks.getTrialVoucherRemainingSec('super_magnet') > 0;
    }
    return (this.save.activeTrialVouchers?.super_magnet ?? 0) > now;
  }

  public getSuperMagnetRadiusBonus(now = Date.now()): number {
    return this.hasSuperMagnetAccess(now)
      ? (PASS_CONFIGS.pass_b.effects.superMagnetRadiusBonusPct ?? 0.65)
      : 0;
  }

  public getSprintCooldownSec(): number {
    return getConfigSprintCooldownSec(this.getSnowballUpgradeLevel('move_speed'));
  }

  public getSnowballStartDiameter(): number {
    return getSnowballStartDiameter(this.getSnowballUpgradeLevel('initial_radius'));
  }

  public getSnowballMaxCap(): number {
    return getSnowballMaxCap(this.getSnowballUpgradeLevel('initial_radius'));
  }

  public getSnowballBaseCarryCap(): number {
    return getSnowballBaseCarryCap(this.getSnowballUpgradeLevel('initial_radius'));
  }

  public getSnowballVisualRingTier(): 1 | 2 | 3 | 4 {
    return getSnowballVisualRingTier(this.getSnowballUpgradeLevel('initial_radius'));
  }

  public getSpeedStats(): SpeedTierStats {
    return getSpeedTierStats(this.getSnowballUpgradeLevel('move_speed'));
  }

  // ============================================================================
  // V2 圣诞荣耀阶梯 (Prestige Tiers 0..4) 辅助查询
  // ============================================================================

  public getPlayerPrestigeConfig(): PrestigeTierConfig {
    return getPrestigeTierForSpent(this.save.totalRobuxSpent);
  }

  public getPrestigeTier(): PrestigeTier {
    return this.getPlayerPrestigeConfig().tier;
  }

  public getEffectiveRoomServerAuraPct(overrideAuraPct?: number): number {
    if (overrideAuraPct !== undefined && Number.isFinite(overrideAuraPct)) {
      return Math.max(0, Number(overrideAuraPct.toFixed(4)));
    }
    if (this.hooks.getRoomServerAuraPct) {
      const val = this.hooks.getRoomServerAuraPct();
      return Number.isFinite(val) ? Math.max(0, Number(val.toFixed(4))) : 0;
    }
    return this.getPlayerPrestigeConfig().serverAuraBonus;
  }

  public getBossDamageMultiplier(): number {
    return 1 + this.getPlayerPrestigeConfig().bossDamageBonus;
  }

  // ============================================================================
  // Coins 货币管理
  // ============================================================================

  public getCoins(): number {
    return this.save.coins;
  }

  public canAffordCoins(cost: number): boolean {
    if (!Number.isFinite(cost) || cost < 0) return false;
    return this.save.coins >= cost;
  }

  public addCoins(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const valid = Math.floor(amount);
    if (valid <= 0) return 0;
    this.save.coins += valid;
    this.save.totalCoinsEarned += valid;
    return valid;
  }

  public spendCoins(cost: number): boolean {
    if (!Number.isFinite(cost) || cost < 0) return false;
    const valid = Math.floor(cost);
    if (this.save.coins < valid) return false;
    this.save.coins = Math.max(0, this.save.coins - valid);
    return true;
  }

  public grantRobuxTickets(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const valid = Math.floor(amount);
    if (valid <= 0) return 0;
    this.save.robuxBalance += valid;
    return valid;
  }

  public spendRobux(price: number): boolean {
    if (!Number.isFinite(price) || price < 0) return false;
    const valid = Math.floor(price);
    if (this.save.robuxBalance < valid) return false;
    this.save.robuxBalance -= valid;
    this.save.totalRobuxSpent += valid;
    return true;
  }

  public isPotionActive(potionId: PotionId, now = Date.now()): boolean {
    if (this.hooks.isPotionActive) {
      return this.hooks.isPotionActive(potionId);
    }
    return (this.save.activePotionEndsAt?.[potionId] ?? 0) > now;
  }

  public getPotionCoinsMultiplier(now = Date.now()): number {
    return this.isPotionActive('coins_2x', now) ? POTIONS_CONFIG.coins_2x.multiplier : 1.0;
  }

  public getPotionGrowthMultiplier(now = Date.now()): number {
    return this.isPotionActive('growth_2x', now) ? POTIONS_CONFIG.growth_2x.multiplier : 1.0;
  }

  // ============================================================================
  // 产值与全局乘区计算（严格乘法正交）
  // ============================================================================

  /**
   * 计算单只宠物的基础每秒产值（含所属世界阶梯 × 变异 × 星级 × 喂胖体型）
   */
  public getPetCoinsPerSec(pet: OwnedPet): number {
    const species = getPetSpecies(pet.speciesId);
    const baseRate =
      pet.speciesId === 'secret_sunglasses_duck'
        ? getDynamicDuckCoinsPerSec(this.save.unlockedWorlds)
        : species.baseCoinsPerSec;
    const mutationMult = MUTATION_CONFIGS[pet.mutation]?.multiplier ?? 1;
    const starMult = STAR_CONFIGS[pet.star]?.multiplier ?? 1;
    const sizeMult = SIZE_TIER_CONFIGS[pet.sizeTier]?.coinsMultiplier ?? 1;
    return baseRate * mutationMult * starMult * sizeMult;
  }

  /**
   * 所有已上阵宠物的基础每秒产值总和（未乘全局乘区）
   */
  public getBaseEquippedCoinsPerSec(): number {
    let total = 0;
    for (const pet of this.save.pets) {
      if (pet.isEquipped) {
        total += this.getPetCoinsPerSec(pet);
      }
    }
    return total;
  }

  /**
   * 获取全局乘区分项明细（供 HUD/面板/自动化测试校验）
   */
  public getGlobalMultiplierBreakdown(overrides?: {
    afkStacks?: number;
    isAuroraParty?: boolean;
    roomServerAuraPct?: number;
  }): GlobalMultiplierBreakdown {
    const treeMultiplier = getTreeCoinsMultiplier(this.save.treeLevel);
    const rebirthMultiplier = getRebirthMultiplier(this.save.rebirthCount);
    const codexMaxStarMultiplier =
      1 + this.save.maxStarSpeciesIds.length * MAX_STAR_SPECIES_GLOBAL_BONUS;

    let achievementBonusPct = this.hooks.getAchievementGlobalBonusPct?.();
    if (achievementBonusPct === undefined) {
      achievementBonusPct = 0;
      for (const id of this.save.unlockedAchievementIds) {
        achievementBonusPct += ACHIEVEMENT_MAP[id]?.globalCoinsBonusPct ?? 0;
      }
    }
    const achievementMultiplier = Number((1 + achievementBonusPct).toFixed(4));

    const rawStacks = overrides?.afkStacks ?? this.hooks.getAfkStacks?.() ?? 0;
    const maxAfkStacks = this.hasPass('pass_b')
      ? PLAZA_CONFIG.afkMaxStacksPassB
      : PLAZA_CONFIG.afkMaxStacksFree;
    const clampedStacks = Math.max(0, Math.min(maxAfkStacks, rawStacks));
    const afkCircleMultiplier = 1 + clampedStacks * PLAZA_CONFIG.afkPerStackBonus;

    const passCMultiplier = this.hasPass('pass_c')
      ? PASS_CONFIGS.pass_c.effects.globalCoinsMultiplier ?? 2
      : 1;

    const auroraActive =
      overrides?.isAuroraParty ?? this.hooks.isEventActive?.('aurora_party') ?? false;
    const auroraPartyMultiplier = auroraActive ? 2 : 1;

    const prestigeCfg = this.getPlayerPrestigeConfig();
    const prestigeCoinsMultiplier = Number((1 + prestigeCfg.globalCoinsBonus).toFixed(4));
    const prestigePetRateMultiplier = Number((1 + prestigeCfg.petRateBonus).toFixed(4));
    const roomServerAuraMultiplier = Number(
      (1 + this.getEffectiveRoomServerAuraPct(overrides?.roomServerAuraPct)).toFixed(4)
    );
    const potionCoinsMultiplier = this.getPotionCoinsMultiplier();

    const totalMultiplier = Number(
      (
        treeMultiplier *
        rebirthMultiplier *
        codexMaxStarMultiplier *
        achievementMultiplier *
        afkCircleMultiplier *
        passCMultiplier *
        auroraPartyMultiplier *
        prestigeCoinsMultiplier *
        prestigePetRateMultiplier *
        roomServerAuraMultiplier *
        potionCoinsMultiplier
      ).toFixed(4)
    );

    return {
      treeMultiplier,
      rebirthMultiplier,
      codexMaxStarMultiplier,
      achievementMultiplier,
      afkCircleMultiplier,
      passCMultiplier,
      auroraPartyMultiplier,
      prestigeCoinsMultiplier,
      prestigePetRateMultiplier,
      roomServerAuraMultiplier,
      potionCoinsMultiplier,
      totalMultiplier,
    };
  }

  public getGlobalMultiplier(overrides?: {
    afkStacks?: number;
    isAuroraParty?: boolean;
    roomServerAuraPct?: number;
  }): number {
    return this.getGlobalMultiplierBreakdown(overrides).totalMultiplier;
  }

  private getMaxUnlockedWorldMultiplier(): number {
    let maxMult = 1;
    for (const wid of this.save.unlockedWorlds) {
      const mult = WORLDS_CONFIG[wid]?.economyTierMultiplier ?? 1;
      if (Number.isFinite(mult) && mult > maxMult) {
        maxMult = mult;
      }
    }
    return maxMult;
  }

  private getCappedTrialPetBaseCoinsPerSec(trialPet: TrialPetState | null | undefined): number {
    if (!trialPet) return 0;
    const species = getPetSpecies(trialPet.speciesId);
    const mutationMult = MUTATION_CONFIGS[trialPet.mutation]?.multiplier ?? 1;
    const rawTrialBase = species.baseCoinsPerSec * mutationMult;
    const maxUnlockedWorldMult = this.getMaxUnlockedWorldMultiplier();
    const capBase = 120 * maxUnlockedWorldMult * 1.5;
    return Math.min(rawTrialBase, capBase);
  }

  /**
   * 计算限时试用神龙的每秒产值（基础产值按玩家最高已解锁世界封顶，再乘全局乘区，不污染正式宠物与图鉴）
   */
  public getTrialPetCoinsPerSec(
    trialPet: TrialPetState | null | undefined,
    overrides?: {
      afkStacks?: number;
      isAuroraParty?: boolean;
      roomServerAuraPct?: number;
    }
  ): number {
    if (!trialPet) return 0;
    return Number(
      (
        this.getCappedTrialPetBaseCoinsPerSec(trialPet) *
        this.getGlobalMultiplier(overrides)
      ).toFixed(2)
    );
  }

  public getTotalCoinsPerSec(overrides?: {
    afkStacks?: number;
    isAuroraParty?: boolean;
    roomServerAuraPct?: number;
    trialPet?: TrialPetState | null;
  }): number {
    const activeTrialPet =
      overrides?.trialPet !== undefined
        ? overrides.trialPet
        : (this.hooks.getActiveTrialPet?.() ?? null);
    const trialBase = this.getCappedTrialPetBaseCoinsPerSec(activeTrialPet);
    return Number(
      (
        (this.getBaseEquippedCoinsPerSec() + trialBase) *
        this.getGlobalMultiplier(overrides)
      ).toFixed(2)
    );
  }

  public getMaxEquipSlots(): number {
    return getMaxEquipSlots(this.save.rebirthCount, this.hasPass('pass_c'));
  }

  // ============================================================================
  // 雪球基础属性 & 加成后有效属性
  // ============================================================================

  public getSnowballUpgradeLevel(upgradeId: UpgradeId): number {
    switch (upgradeId) {
      case 'initial_radius':
        return this.save.upgrades.initialRadiusLevel;
      case 'roll_growth':
        return this.save.upgrades.rollGrowthLevel;
      case 'move_speed':
        return this.save.upgrades.moveSpeedLevel;
      case 'stamina_boots':
        return this.save.upgrades.staminaBootsLevel ?? 1;
    }
  }

  public getUpgradeLevel(upgradeId: UpgradeId): number {
    return this.getSnowballUpgradeLevel(upgradeId);
  }

  private setSnowballUpgradeLevel(upgradeId: UpgradeId, level: number): void {
    switch (upgradeId) {
      case 'initial_radius':
        this.save.upgrades.initialRadiusLevel = level;
        break;
      case 'roll_growth':
        this.save.upgrades.rollGrowthLevel = level;
        break;
      case 'move_speed':
        this.save.upgrades.moveSpeedLevel = level;
        break;
      case 'stamina_boots':
        this.save.upgrades.staminaBootsLevel = level;
        break;
    }
  }

  public getSnowballUpgradeCost(upgradeId: UpgradeId): number {
    return getUpgradeCost(upgradeId, this.getSnowballUpgradeLevel(upgradeId));
  }

  public getSnowballUpgradeValue(upgradeId: UpgradeId): number {
    return getUpgradeValue(upgradeId, this.getSnowballUpgradeLevel(upgradeId));
  }

  /**
   * 有效初始雪球直径（受 49 R$ 首充 +50% 与 Pass A +30% 叠加）
   */
  public getEffectiveInitialDiameter(): number {
    const base = this.getSnowballUpgradeValue('initial_radius');
    const starterBonus = this.save.starterPackPurchased
      ? STARTER_PACK_CONFIG.initialDiameterBonusPct
      : 0;
    const passABonus = this.hasPass('pass_a')
      ? PASS_CONFIGS.pass_a.effects.initialDiameterBonusPct ?? 0
      : 0;
    return Number((base * (1 + starterBonus + passABonus)).toFixed(2));
  }

  /**
   * 有效滚球膨胀倍率：Pass A 仅加速手操滚粘，绝不加速 Auto（保障与 Pass B 正交）
   */
  public getEffectiveRollGrowthMultiplier(isManual: boolean): number {
    const base = this.getSnowballUpgradeValue('roll_growth');
    const passAMult =
      isManual && this.hasPass('pass_a')
        ? PASS_CONFIGS.pass_a.effects.manualGrowthMultiplier ?? 2
        : 1;
    const auroraMult = this.hooks.isEventActive?.('aurora_party') ? 1.3 : 1;
    const goldRainMult = this.hooks.isEventActive?.('gold_rain') ? 3 : 1;
    const potionGrowthMult = this.getPotionGrowthMultiplier();
    return Number((base * passAMult * auroraMult * goldRainMult * potionGrowthMult).toFixed(2));
  }

  /**
   * 有效滚球移速（m/s）：Pass B 仅加速 Auto 巡航（2x），与 Pass A 手操正交
   */
  public getEffectiveMoveSpeed(isAuto: boolean): number {
    const base = this.getSnowballUpgradeValue('move_speed');
    const passBMult =
      isAuto && this.hasPass('pass_b')
        ? PASS_CONFIGS.pass_b.effects.autoRollSpeedMultiplier ?? 2
        : 1;
    const auroraMult = this.hooks.isEventActive?.('aurora_party') ? 1.3 : 1;
    return Number((base * passBMult * auroraMult).toFixed(2));
  }

  /**
   * 有效吸附磁力倍率（基础 1.0 + Pass A +50% + 世界引力加成如 W3 +40%）
   */
  public getEffectiveMagnetBonusPct(worldGravityBonusPct = 0): number {
    const passABonus = this.hasPass('pass_a')
      ? PASS_CONFIGS.pass_a.effects.magnetRadiusBonusPct ?? 0
      : 0;
    return Number((passABonus + worldGravityBonusPct).toFixed(2));
  }

  public buySnowballUpgrade(upgradeId: UpgradeId): UpgradePurchaseResult {
    const currentLevel = this.getSnowballUpgradeLevel(upgradeId);
    const cfg = SNOWBALL_UPGRADES[upgradeId];
    if (currentLevel >= cfg.maxLevel) {
      return {
        success: false,
        upgradeId,
        newLevel: currentLevel,
        cost: Infinity,
        reason: 'max_level',
      };
    }

    const cost = getUpgradeCost(upgradeId, currentLevel);
    if (!this.spendCoins(cost)) {
      return {
        success: false,
        upgradeId,
        newLevel: currentLevel,
        cost,
        reason: 'insufficient_coins',
      };
    }

    const newLevel = currentLevel + 1;
    this.setSnowballUpgradeLevel(upgradeId, newLevel);
    return {
      success: true,
      upgradeId,
      newLevel,
      cost,
    };
  }

  // ============================================================================
  // 世界解锁（V2 金币主导 + 8/10 图鉴立享 7 折）与防死锁校验
  // ============================================================================

  public getWorldCodexCount(worldId: PlayableWorldId): { discovered: number; total: number } {
    const worldSpecies = getSpeciesByWorld(worldId, false);
    const discoveredSet = new Set(this.save.discoveredSpeciesIds);
    let discovered = 0;
    for (const sp of worldSpecies) {
      if (discoveredSet.has(sp.id)) discovered++;
    }
    return { discovered, total: worldSpecies.length };
  }

  public getWorldEffectiveCost(worldId: PlayableWorldId): {
    baseCost: number;
    effectiveCost: number;
    discountActive: boolean;
    prevCodex: number;
  } {
    const cfg = getWorldConfig(worldId);
    const prevCodex = cfg.unlockRequirement.previousWorldId
      ? this.getWorldCodexCount(cfg.unlockRequirement.previousWorldId).discovered
      : 0;
    const { baseCost, effectiveCost, discountActive } = getWorldEffectiveUnlockCost(
      worldId,
      prevCodex
    );
    return { baseCost, effectiveCost, discountActive, prevCodex };
  }

  public getWorldUnlockCostsMap(): Record<
    PlayableWorldId,
    { baseCost: number; effectiveCost: number; discountActive: boolean }
  > {
    const result = {} as Record<
      PlayableWorldId,
      { baseCost: number; effectiveCost: number; discountActive: boolean }
    >;
    for (const wid of PLAYABLE_WORLD_IDS) {
      const { baseCost, effectiveCost, discountActive } = this.getWorldEffectiveCost(wid);
      result[wid] = { baseCost, effectiveCost, discountActive };
    }
    return result;
  }

  public checkWorldUnlock(worldId: PlayableWorldId): WorldUnlockCheck {
    const cfg = getWorldConfig(worldId);
    const alreadyUnlocked = this.save.unlockedWorlds.includes(worldId);
    const req = cfg.unlockRequirement;

    const missingPreviousWorld =
      req.previousWorldId !== null && !this.save.unlockedWorlds.includes(req.previousWorldId);

    const { baseCost, effectiveCost, discountActive, prevCodex } =
      this.getWorldEffectiveCost(worldId);
    const missingCodex = Math.max(0, req.requiredCodexCount - prevCodex);
    const missingCoins = Math.max(0, effectiveCost - this.save.coins);

    const canUnlock =
      !alreadyUnlocked && !missingPreviousWorld && missingCodex === 0 && missingCoins === 0;

    return {
      canUnlock,
      alreadyUnlocked,
      missingPreviousWorld,
      missingCoins,
      missingCodex,
      requiredCodex: req.requiredCodexCount,
      currentCodex: prevCodex,
      coinsCost: effectiveCost,
      baseCost,
      effectiveCost,
      discountActive,
    };
  }

  public unlockWorld(worldId: PlayableWorldId): boolean {
    const check = this.checkWorldUnlock(worldId);
    if (!check.canUnlock) return false;
    if (!this.spendCoins(check.effectiveCost)) return false;

    this.save.unlockedWorlds.push(worldId);
    return true;
  }

  /**
   * 网页体验调试预览：安全解锁 w1..w4 全部世界，不影响正常解锁门槛逻辑
   */
  public unlockAllWorldsForPreview(): PlayableWorldId[] {
    const newlyUnlocked: PlayableWorldId[] = [];
    for (const worldId of PLAYABLE_WORLD_IDS) {
      if (!this.save.unlockedWorlds.includes(worldId)) {
        this.save.unlockedWorlds.push(worldId);
        newlyUnlocked.push(worldId);
      }
    }
    return newlyUnlocked;
  }

  /**
   * 防死锁健康检查：任何时候雪球、食物、野外宠物均 0 成本刷新，玩家永不死锁
   */
  public canAlwaysProgressZeroCoins(): boolean {
    return this.save.unlockedWorlds.includes('w1');
  }

  // ============================================================================
  // V2 升级红点与 HUD 【下一步目标】智能状态机
  // ============================================================================

  public computeUpgradeFlags(): UpgradeFlags {
    let canUpgradeAnySnowball = false;
    for (const id of SNOWBALL_UPGRADE_IDS) {
      const lv = this.getSnowballUpgradeLevel(id);
      if (lv < SNOWBALL_UPGRADES[id].maxLevel) {
        const cost = getUpgradeCost(id, lv);
        if (this.canAffordCoins(cost)) {
          canUpgradeAnySnowball = true;
          break;
        }
      }
    }

    const canUpgradeTree =
      this.save.treeLevel < TREE_UPGRADE_CONFIG.maxLevel &&
      this.canAffordCoins(getTreeUpgradeCost(this.save.treeLevel));

    const canRebirthTree =
      this.save.treeLevel >= TREE_UPGRADE_CONFIG.rebirthRequiredTreeLevel;

    return {
      canUpgradeAnySnowball,
      canUpgradeTree,
      canRebirthTree,
      hasUpgradeableAction: canUpgradeAnySnowball || canUpgradeTree || canRebirthTree,
    };
  }

  public hasUpgradeableAction(): boolean {
    return this.computeUpgradeFlags().hasUpgradeableAction;
  }

  public computeNextGoal(
    snowball: Pick<SnowballState, 'stuckPetCount' | 'maxStickCapacity'> & {
      isMaxCharged?: boolean;
    }
  ): NextGoalInfo {
    // P1: 雪球粘满或滚至当前上限 MAX! 时优先冲回 59m 黄金靶盘砸奖
    if (
      snowball.isMaxCharged ||
      (snowball.maxStickCapacity > 0 && snowball.stuckPetCount >= snowball.maxStickCapacity)
    ) {
      return {
        text: '雪球已满 (MAX!) 冲回 59m 黄金靶盘砸开爆金币！',
        actionType: 'pop',
      };
    }

    const flags = this.computeUpgradeFlags();

    // P2: 圣诞树满 25 级优先提醒无损转生
    if (flags.canRebirthTree) {
      return {
        text: '许愿树满 25 级！立即无损转生 +100% 金币',
        actionType: 'rebirth',
        focusTab: 'tree',
      };
    }

    // P3: 下一张未解锁世界金币已达标
    let nextLockedWorld: PlayableWorldId | null = null;
    for (const wid of PLAYABLE_WORLD_IDS) {
      if (!this.save.unlockedWorlds.includes(wid)) {
        nextLockedWorld = wid;
        break;
      }
    }
    if (nextLockedWorld) {
      const check = this.checkWorldUnlock(nextLockedWorld);
      if (check.canUnlock) {
        const worldName = WORLDS_CONFIG[nextLockedWorld].name;
        return {
          text: `可解锁【${worldName}】！去 L-4 路牌或点此切换赛道`,
          actionType: 'unlock_world',
          targetWorldId: nextLockedWorld,
        };
      }
    }

    // P4: 金币够强化雪球或升级许愿树
    if (flags.canUpgradeAnySnowball) {
      return {
        text: '金币充足！去前院 L-1 升级雪球（或点此升级）',
        actionType: 'upgrade_snowball',
        focusTab: 'snowball',
      };
    }
    if (flags.canUpgradeTree) {
      return {
        text: '金币充足！去前院培育许愿树（或点此升级）',
        actionType: 'upgrade_tree',
        focusTab: 'tree',
      };
    }

    // P5: 常规滚球蓄力提示
    if (nextLockedWorld) {
      const check = this.checkWorldUnlock(nextLockedWorld);
      const remaining = Math.max(0, check.missingCoins);
      const discountTip = check.discountActive ? '已享8/10图鉴7折' : '8/10图鉴7折';
      const worldName = WORLDS_CONFIG[nextLockedWorld].name;
      return {
        text: `冲过 62m 起跑门滚雪球抓金蛋！解锁【${worldName}】(差 ${formatCompactCoins(remaining)} 金币，${discountTip})`,
        actionType: 'roll',
        targetWorldId: nextLockedWorld,
      };
    }

    return {
      text: '全 4 大主题赛道已解锁！滚烫连击 x3 冲刺许愿树 Lv.50',
      actionType: 'roll',
    };
  }
}
