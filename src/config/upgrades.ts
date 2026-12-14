import type {
  FeedPetConfig,
  OwnedPet,
  SizeTier,
  TreeUpgradeConfig,
  UpgradeCurveConfig,
  UpgradeId,
} from '../shared/types';
import { getPetSpecies, SIZE_TIER_CONFIGS, SIZE_TIER_ORDER } from './pets';

export interface SnowballSizeTierConfig {
  level: number;
  startDiameter: number;
  maxSizeCap: number;
  baseCarryCap: number;
  visualRingTier: 1 | 2 | 3 | 4;
  nextCost: number;
}

export interface SpeedTierStats {
  level: number;
  topSpeed: number;
  dashImpulse: number;
  dashCooldownSec: number;
  magnetRadiusBonus: number;
  nextCost: number;
}

/**
 * V6.6 L-1 雪球变大 (SIZE) Lv.1–10 核心标尺（1.2m → 10.0m，严格低于 12m 起跑拱门）
 */
export const SNOWBALL_SIZE_TIERS: readonly SnowballSizeTierConfig[] = [
  { level: 1, startDiameter: 1.2, maxSizeCap: 2.6, baseCarryCap: 6, visualRingTier: 1, nextCost: 60 },
  { level: 2, startDiameter: 1.5, maxSizeCap: 3.6, baseCarryCap: 7, visualRingTier: 2, nextCost: 240 },
  { level: 3, startDiameter: 1.9, maxSizeCap: 5.0, baseCarryCap: 8, visualRingTier: 2, nextCost: 1200 },
  { level: 4, startDiameter: 2.3, maxSizeCap: 5.8, baseCarryCap: 9, visualRingTier: 2, nextCost: 6500 },
  { level: 5, startDiameter: 2.7, maxSizeCap: 6.6, baseCarryCap: 10, visualRingTier: 3, nextCost: 28000 },
  { level: 6, startDiameter: 3.1, maxSizeCap: 7.4, baseCarryCap: 11, visualRingTier: 3, nextCost: 140000 },
  { level: 7, startDiameter: 3.5, maxSizeCap: 8.0, baseCarryCap: 12, visualRingTier: 3, nextCost: 900000 },
  { level: 8, startDiameter: 3.9, maxSizeCap: 8.8, baseCarryCap: 13, visualRingTier: 4, nextCost: 5500000 },
  { level: 9, startDiameter: 4.3, maxSizeCap: 9.4, baseCarryCap: 14, visualRingTier: 4, nextCost: 28000000 },
  { level: 10, startDiameter: 4.8, maxSizeCap: 10.0, baseCarryCap: 16, visualRingTier: 4, nextCost: Infinity },
] as const;

const SPEED_TIER_COSTS: readonly number[] = [
  60,
  220,
  1000,
  5200,
  22000,
  110000,
  720000,
  4200000,
  22000000,
  Infinity,
] as const;

function clampTierLevel(level: number, maxLevel = 10): number {
  if (!Number.isFinite(level)) return 1;
  return Math.max(1, Math.min(maxLevel, Math.floor(level)));
}

export function getSnowballSizeTier(level: number): SnowballSizeTierConfig {
  const lv = clampTierLevel(level, SNOWBALL_SIZE_TIERS.length);
  return SNOWBALL_SIZE_TIERS[lv - 1]!;
}

export function getSnowballMaxCap(level: number): number {
  return getSnowballSizeTier(level).maxSizeCap;
}

export function getSnowballStartDiameter(level: number): number {
  return getSnowballSizeTier(level).startDiameter;
}

export function getSnowballBaseCarryCap(level: number): number {
  return getSnowballSizeTier(level).baseCarryCap;
}

export function getSnowballVisualRingTier(level: number): 1 | 2 | 3 | 4 {
  return getSnowballSizeTier(level).visualRingTier;
}

/**
 * V6.6 R-2 提速猛冲 (SPEED) Lv.1–10 数值曲线
 */
export function getSpeedTierStats(level: number): SpeedTierStats {
  const lv = clampTierLevel(level, 10);
  const t = (lv - 1) / 9;
  return {
    level: lv,
    topSpeed: Number((12.5 + 9.0 * t).toFixed(2)),
    dashImpulse: Number((1.45 + 0.55 * t).toFixed(2)),
    dashCooldownSec: Number((2.8 - 1.45 * t).toFixed(2)),
    magnetRadiusBonus: Number((3.6 * t).toFixed(2)),
    nextCost: SPEED_TIER_COSTS[lv - 1] ?? Infinity,
  };
}

/**
 * 雪球核心属性升级曲线（V6.6 极简双摊：L-1 雪球变大 SIZE + R-2 提速猛冲 SPEED；保留旧 ID 向后兼容）
 */
export const SNOWBALL_UPGRADES: Record<UpgradeId, UpgradeCurveConfig> = {
  initial_radius: {
    id: 'initial_radius',
    name: '雪球变大 (SIZE)',
    description: '提升开局直径与单趟最大上限 (1.2m → 10.0m)，正面撞破深区冰墙与高阶神兽！',
    maxLevel: 10,
    baseCost: 60,
    costGrowthFactor: 4.3,
    baseValue: 1.2, // 米（起始直径）
    perLevelIncrement: 0.4,
    unitLabel: 'm',
  },
  roll_growth: {
    id: 'roll_growth',
    name: '雪球滚胀倍率',
    description: '吃糖果与粘宠物时球体膨胀更快（向后兼容保留项）。',
    maxLevel: 20,
    baseCost: 75,
    costGrowthFactor: 1.6,
    baseValue: 1.0,
    perLevelIncrement: 0.15,
    unitLabel: 'x',
  },
  move_speed: {
    id: 'move_speed',
    name: '提速猛冲 (SPEED)',
    description: '提升推球极速 (12.5→21.5m/s)、猛冲推力并缩减冷却 (2.8s→1.35s)，追捕逃跑金蛋更快！',
    maxLevel: 10,
    baseCost: 60,
    costGrowthFactor: 4.2,
    baseValue: 12.5,
    perLevelIncrement: 1.0,
    unitLabel: ' m/s',
  },
  stamina_boots: {
    id: 'stamina_boots',
    name: '疾风冲刺靴',
    description: '缩减冲刺冷却并提升耐力（向后兼容保留项）。',
    maxLevel: 15,
    baseCost: 55,
    costGrowthFactor: 1.52,
    baseValue: 2.8,
    perLevelIncrement: -0.1,
    unitLabel: 's CD',
  },
};

export const SNOWBALL_UPGRADE_LIST: UpgradeCurveConfig[] = [
  SNOWBALL_UPGRADES.initial_radius,
  SNOWBALL_UPGRADES.move_speed,
];

export const SNOWBALL_ONLY_UPGRADE_IDS: UpgradeId[] = ['initial_radius'];
export const STAMINA_UPGRADE_IDS: UpgradeId[] = ['move_speed'];

/**
 * 基地圣诞树 Lv.1–Lv.50 升级与无损转生公式
 * 无损转生：仅重置圣诞树等级，保留所有宠物、图鉴、已解锁世界与雪球升级，
 * 永久赐予 +100% 全局金币加成 与 +1 上阵槽位！
 */
export const TREE_UPGRADE_CONFIG: TreeUpgradeConfig = {
  maxLevel: 50,
  baseUpgradeCost: 120,
  costGrowthFactor: 1.38,
  perLevelCoinsBonus: 0.1, // 每升 1 级 +10% 全局金币
  perLevelHeightGain: 0.45, // Lv.1 = 3.5m -> Lv.50 = 25.55m 参天圣诞树
  rebirthRequiredTreeLevel: 25,
  rebirthGlobalCoinsBonus: 1.0, // +100%
  rebirthExtraEquipSlots: 1,
  baseEquipSlots: 4,
};

/**
 * 喂胖宠物 & 自动熔炼兜底参数
 */
export const FEED_PET_CONFIG: FeedPetConfig = {
  baseCoinsPerFeed: 80,
  expPerFeed: 50,
  autoMeltExpPerPet: 25,
  autoMeltCoinsBase: 15,
  maxInventoryCapacity: 100,
};

// ============================================================================
// 共享数值计算纯函数（保证 Systems / UI / QA 100% 口径一致）
// ============================================================================

export function getUpgradeCost(upgradeId: UpgradeId, currentLevel: number): number {
  const cfg = SNOWBALL_UPGRADES[upgradeId];
  if (currentLevel >= cfg.maxLevel) return Infinity;
  if (upgradeId === 'initial_radius') {
    return getSnowballSizeTier(currentLevel).nextCost;
  }
  if (upgradeId === 'move_speed') {
    return getSpeedTierStats(currentLevel).nextCost;
  }
  return Math.round(cfg.baseCost * Math.pow(cfg.costGrowthFactor, Math.max(0, currentLevel - 1)));
}

export function getUpgradeValue(upgradeId: UpgradeId, level: number): number {
  if (upgradeId === 'initial_radius') {
    return getSnowballStartDiameter(level);
  }
  if (upgradeId === 'move_speed') {
    return getSpeedTierStats(level).topSpeed;
  }
  const cfg = SNOWBALL_UPGRADES[upgradeId];
  return Number((cfg.baseValue + Math.max(0, level - 1) * cfg.perLevelIncrement).toFixed(2));
}

/**
 * 计算 R-2 SPEED (move_speed) 等级对应的猛冲冷却秒数（Lv.1 = 2.8s -> Lv.10 = 1.35s）
 */
export function getSprintCooldownSec(speedOrStaminaLevel: number): number {
  return getSpeedTierStats(speedOrStaminaLevel).dashCooldownSec;
}

export function getTreeUpgradeCost(currentTreeLevel: number): number {
  if (currentTreeLevel >= TREE_UPGRADE_CONFIG.maxLevel) return Infinity;
  return Math.round(
    TREE_UPGRADE_CONFIG.baseUpgradeCost *
      Math.pow(TREE_UPGRADE_CONFIG.costGrowthFactor, Math.max(0, currentTreeLevel - 1))
  );
}

export function getTreeCoinsMultiplier(treeLevel: number): number {
  return 1 + Math.max(0, treeLevel - 1) * TREE_UPGRADE_CONFIG.perLevelCoinsBonus;
}

export function getTreeHeightMeters(treeLevel: number): number {
  return Number((3.5 + Math.max(0, treeLevel - 1) * TREE_UPGRADE_CONFIG.perLevelHeightGain).toFixed(2));
}

export function getRebirthMultiplier(rebirthCount: number): number {
  return 1 + Math.max(0, rebirthCount) * TREE_UPGRADE_CONFIG.rebirthGlobalCoinsBonus;
}

export function getMaxEquipSlots(rebirthCount: number, hasPassC: boolean): number {
  return (
    TREE_UPGRADE_CONFIG.baseEquipSlots +
    Math.max(0, rebirthCount) * TREE_UPGRADE_CONFIG.rebirthExtraEquipSlots +
    (hasPassC ? 2 : 0)
  );
}

/**
 * 计算单次用 Coins 喂胖指定宠物的花费（随宠物基础产值阶梯平滑适配）
 */
export function getFeedCostCoins(pet: OwnedPet): number {
  const species = getPetSpecies(pet.speciesId);
  const worldScale = Math.max(1, species.baseCoinsPerSec / 10);
  const tierIndex = Math.max(0, SIZE_TIER_ORDER.indexOf(pet.sizeTier));
  return Math.round(FEED_PET_CONFIG.baseCoinsPerFeed * worldScale * Math.pow(1.45, tierIndex));
}

/**
 * 根据累计经验与是否拥有 Pass D 判定当前应属体型
 */
export function getSizeTierForExp(feedExp: number, hasPassD: boolean): SizeTier {
  let result: SizeTier = 'S';
  for (const tier of SIZE_TIER_ORDER) {
    const cfg = SIZE_TIER_CONFIGS[tier];
    if (cfg.requiresPassD && !hasPassD) {
      continue;
    }
    if (feedExp >= cfg.requiredExp) {
      result = tier;
    }
  }
  return result;
}
