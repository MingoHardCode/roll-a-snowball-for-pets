import type {
  AchievementConfig,
  AchievementMetric,
  AchievementSnapshotItem,
  PlayerSaveData,
  TitleId,
} from '../shared/types';
import {
  ACHIEVEMENT_LIST,
  ACHIEVEMENT_MAP,
  TITLE_CONFIGS,
} from '../config/achievements';
import { QuestManager } from './QuestManager';
import { ensureRound1SaveFields } from './_saveCompat';

/**
 * 成就与可穿戴炫耀称号系统：
 * - 自动检测 8 项核心里程碑成就，累计永久提供最高 +50% 全局金币加成
 * - 解锁并穿戴 6 枚炫耀称号徽章，同步展示在排行榜与玩家名牌
 */
export class AchievementManager {
  private readonly save: PlayerSaveData;
  private readonly quests: QuestManager;

  constructor(save: PlayerSaveData, quests: QuestManager) {
    this.save = save;
    this.quests = quests;
    ensureRound1SaveFields(this.save);
  }

  public getMetricValue(metric: AchievementMetric): number {
    switch (metric) {
      case 'max_star_species':
        return this.save.maxStarSpeciesIds.length;
      case 'rebirth_count':
        return this.save.rebirthCount;
      case 'robux_spent':
        return this.save.totalRobuxSpent;
      case 'easter_egg_count':
        return this.save.discoveredEasterEggIds?.length ?? 0;
      default:
        return this.quests.getMetricValue(metric);
    }
  }

  /**
   * 扫描所有成就并解锁新达成项及对应称号，返回本轮新解锁的成就列表
   */
  public evaluateAchievements(): AchievementConfig[] {
    const newlyUnlocked: AchievementConfig[] = [];
    for (const ach of ACHIEVEMENT_LIST) {
      if (this.save.unlockedAchievementIds.includes(ach.id)) continue;
      if (this.getMetricValue(ach.metric) >= ach.targetValue) {
        this.save.unlockedAchievementIds.push(ach.id);
        this.unlockTitle(ach.rewardTitleId);
        newlyUnlocked.push(ach);
      }
    }
    return newlyUnlocked;
  }

  /**
   * 计算所有已解锁成就合计的永久全局金币加成比例（如 0.50 = +50%）
   */
  public getGlobalCoinsBonusPct(): number {
    let total = 0;
    for (const id of this.save.unlockedAchievementIds) {
      const ach = ACHIEVEMENT_MAP[id];
      if (ach) {
        total += ach.globalCoinsBonusPct;
      }
    }
    return Number(total.toFixed(4));
  }

  public getAchievementSnapshots(): AchievementSnapshotItem[] {
    const unlockedSet = new Set(this.save.unlockedAchievementIds);
    return ACHIEVEMENT_LIST.map((config) => ({
      config,
      currentValue: Math.min(config.targetValue, this.getMetricValue(config.metric)),
      unlocked: unlockedSet.has(config.id),
    }));
  }

  public unlockTitle(titleId: TitleId): boolean {
    if (!TITLE_CONFIGS[titleId]) return false;
    if (!this.save.unlockedTitleIds.includes(titleId)) {
      this.save.unlockedTitleIds.push(titleId);
      return true;
    }
    return false;
  }

  public equipTitle(titleId: TitleId): boolean {
    if (titleId !== 'title_none' && !this.save.unlockedTitleIds.includes(titleId)) {
      return false;
    }
    this.save.equippedTitle = titleId;
    return true;
  }

  public getEquippedTitle(): TitleId {
    return this.save.equippedTitle ?? 'title_none';
  }
}
