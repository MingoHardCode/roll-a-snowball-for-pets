import type {
  FeedPetConfig,
  OwnedPet,
  SizeTier,
  TreeUpgradeConfig,
  UpgradeCurveConfig,
  UpgradeId,
} from '../shared/types';
import { getPetSpecies, SIZE_TIER_CONFIGS, SIZE_TIER_ORDER } from './pets';

/**
 * 雪球 3 项核心属性升级曲线（初始球径 / 滚动膨胀力 / 滚球移速）
 */
export const SNOWBALL_UPGRADES: Record<UpgradeId, UpgradeCurveConfig> = {
  initial_radius: {
    id: 'initial_radius',
    name: '初始雪球直径',
    description: '出生与炸球后自带更大的初始雪球，开局直接粘大宠！',
    maxLevel: 20,
    baseCost: 50,
    costGrowthFactor: 1.55,
    baseValue: 1.0, // 米（直径）
    perLevelIncrement: 0.25,
    unitLabel: 'm',
  },
  roll_growth: {
    id: 'roll_growth',
    name: '雪球滚胀倍率',
    description: '吃糖果与粘宠物时球体膨胀更快，轻松冲上 20m+ 巨球！',
    maxLevel: 20,
    baseCost: 75,
    costGrowthFactor: 1.6,
    baseValue: 1.0,
    perLevelIncrement: 0.15,
    unitLabel: 'x',
  },
  move_speed: {
    id: 'move_speed',
    name: '雪橇推球极速',
    description: '提升手推雪球的常规移动速度，抢深区神龙快人一步！',
    maxLevel: 15,
    baseCost: 60,
    costGrowthFactor: 1.55,
    baseValue: 18,
    perLevelIncrement: 1.2,
    unitLabel: ' m/s',
  },
  stamina_boots: {
    id: 'stamina_boots',
    name: '疾风冲刺靴',
    description: '缩减冲刺冷却(3.2s→1.8s)并提升广场步行与冲刺爆发耐力！',
    maxLevel: 15,
    baseCost: 55,
    costGrowthFactor: 1.52,
    baseValue: 3.2,
    perLevelIncrement: -0.1,
    unitLabel: 's CD',
  },
};

export const SNOWBALL_UPGRADE_LIST: UpgradeCurveConfig[] = [
  SNOWBALL_UPGRADES.initial_radius,
  SNOWBALL_UPGRADES.roll_growth,
  SNOWBALL_UPGRADES.move_speed,
  SNOWBALL_UPGRADES.stamina_boots,
];

export const SNOWBALL_ONLY_UPGRADE_IDS: UpgradeId[] = ['initial_radius', 'roll_growth'];
export const STAMINA_UPGRADE_IDS: UpgradeId[] = ['move_speed', 'stamina_boots'];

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
  return Math.round(cfg.baseCost * Math.pow(cfg.costGrowthFactor, Math.max(0, currentLevel - 1)));
}

export function getUpgradeValue(upgradeId: UpgradeId, level: number): number {
  const cfg = SNOWBALL_UPGRADES[upgradeId];
  return Number((cfg.baseValue + Math.max(0, level - 1) * cfg.perLevelIncrement).toFixed(2));
}

/**
 * 计算疾风冲刺靴等级对应的冲刺冷却秒数（Lv.1 = 3.2s -> Lv.15 = 1.8s）
 */
export function getSprintCooldownSec(staminaBootsLevel: number): number {
  return Math.max(1.8, Number((3.2 - Math.max(0, staminaBootsLevel - 1) * 0.1).toFixed(2)));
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
