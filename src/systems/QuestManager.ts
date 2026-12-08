import type {
  PlayerSaveData,
  QuestMetric,
  QuestSnapshotItem,
  TitleId,
} from '../shared/types';
import { QUEST_CONFIG_LIST, QUEST_CONFIG_MAP } from '../config/quests';
import { EconomyManager } from './EconomyManager';
import { PetManager } from './PetManager';
import { ensureRound1SaveFields } from './_saveCompat';

export interface QuestClaimResult {
  success: boolean;
  questId: string;
  coinsAwarded: number;
  robuxAwarded: number;
  feastExpAwarded: number;
  titleUnlocked: TitleId | null;
  reason?: 'not_found' | 'already_claimed' | 'incomplete';
}

export interface BatchQuestClaimResult {
  claimedCount: number;
  totalCoins: number;
  totalRobux: number;
  totalFeastExp: number;
  titlesUnlocked: TitleId[];
}

/**
 * 递进任务系统管理器：
 * - 实时统计并合并持久化事件指标与实时存档状态（防止历史进度丢失）
 * - 支持单项领奖与一键全部领奖（Coins / 体验 R$ 券 / 超级加餐 / 专属称号）
 */
export class QuestManager {
  private readonly save: PlayerSaveData;
  private readonly economy: EconomyManager;
  private readonly pets: PetManager;

  constructor(save: PlayerSaveData, economy: EconomyManager, pets: PetManager) {
    this.save = save;
    this.economy = economy;
    this.pets = pets;
    ensureRound1SaveFields(this.save);
  }

  public recordStat(metric: QuestMetric, delta = 1): void {
    if (!Number.isFinite(delta) || delta <= 0) return;
    const prev = this.save.quests.stats[metric] ?? 0;
    this.save.quests.stats[metric] = prev + delta;
  }

  public setStatMax(metric: QuestMetric, value: number): void {
    if (!Number.isFinite(value)) return;
    const prev = this.save.quests.stats[metric] ?? 0;
    if (value > prev) {
      this.save.quests.stats[metric] = value;
    }
  }

  /**
   * 综合读取指标当前值（实时存档字段与历史最高累计取最大值）
   */
  public getMetricValue(metric: QuestMetric): number {
    const stored = this.save.quests.stats[metric] ?? 0;
    switch (metric) {
      case 'tree_level':
        return Math.max(stored, this.save.treeLevel);
      case 'discover_species':
        return Math.max(stored, this.save.discoveredSpeciesIds.length);
      case 'unlock_world_count':
        return Math.max(stored, this.save.unlockedWorlds.length);
      case 'total_coins':
        return Math.max(stored, this.save.totalCoinsEarned);
      default:
        return stored;
    }
  }

  public getQuestSnapshots(): QuestSnapshotItem[] {
    const claimedSet = new Set(this.save.quests.claimedQuestIds);
    return QUEST_CONFIG_LIST.map((config) => {
      const currentValue = Math.min(config.targetValue, this.getMetricValue(config.metric));
      const claimed = claimedSet.has(config.id);
      const completed = this.getMetricValue(config.metric) >= config.targetValue;
      return {
        config,
        currentValue,
        completed,
        claimed,
      };
    });
  }

  public getClaimableQuestCount(): number {
    const claimedSet = new Set(this.save.quests.claimedQuestIds);
    let count = 0;
    for (const cfg of QUEST_CONFIG_LIST) {
      if (!claimedSet.has(cfg.id) && this.getMetricValue(cfg.metric) >= cfg.targetValue) {
        count += 1;
      }
    }
    return count;
  }

  public claimQuest(questId: string): QuestClaimResult {
    const cfg = QUEST_CONFIG_MAP[questId];
    if (!cfg) {
      return {
        success: false,
        questId,
        coinsAwarded: 0,
        robuxAwarded: 0,
        feastExpAwarded: 0,
        titleUnlocked: null,
        reason: 'not_found',
      };
    }

    if (this.save.quests.claimedQuestIds.includes(questId)) {
      return {
        success: false,
        questId,
        coinsAwarded: 0,
        robuxAwarded: 0,
        feastExpAwarded: 0,
        titleUnlocked: null,
        reason: 'already_claimed',
      };
    }

    if (this.getMetricValue(cfg.metric) < cfg.targetValue) {
      return {
        success: false,
        questId,
        coinsAwarded: 0,
        robuxAwarded: 0,
        feastExpAwarded: 0,
        titleUnlocked: null,
        reason: 'incomplete',
      };
    }

    this.save.quests.claimedQuestIds.push(questId);

    let coinsAwarded = 0;
    let robuxAwarded = 0;
    let feastExpAwarded = 0;
    let titleUnlocked: TitleId | null = null;

    if (cfg.reward.coins && cfg.reward.coins > 0) {
      coinsAwarded = this.economy.addCoins(cfg.reward.coins);
    }
    if (cfg.reward.robuxTickets && cfg.reward.robuxTickets > 0) {
      robuxAwarded = Math.floor(cfg.reward.robuxTickets);
      this.save.robuxBalance += robuxAwarded;
    }
    if (cfg.reward.feastExp && cfg.reward.feastExp > 0) {
      feastExpAwarded = cfg.reward.feastExp;
      this.pets.grantFeastMeal(cfg.reward.feastExp);
    }
    if (cfg.reward.titleId && cfg.reward.titleId !== 'title_none') {
      if (!this.save.unlockedTitleIds.includes(cfg.reward.titleId)) {
        this.save.unlockedTitleIds.push(cfg.reward.titleId);
        titleUnlocked = cfg.reward.titleId;
      }
    }

    return {
      success: true,
      questId,
      coinsAwarded,
      robuxAwarded,
      feastExpAwarded,
      titleUnlocked,
    };
  }

  public claimAllQuests(): BatchQuestClaimResult {
    let claimedCount = 0;
    let totalCoins = 0;
    let totalRobux = 0;
    let totalFeastExp = 0;
    const titlesUnlocked: TitleId[] = [];

    for (const cfg of QUEST_CONFIG_LIST) {
      const res = this.claimQuest(cfg.id);
      if (res.success) {
        claimedCount += 1;
        totalCoins += res.coinsAwarded;
        totalRobux += res.robuxAwarded;
        totalFeastExp += res.feastExpAwarded;
        if (res.titleUnlocked) {
          titlesUnlocked.push(res.titleUnlocked);
        }
      }
    }

    return {
      claimedCount,
      totalCoins,
      totalRobux,
      totalFeastExp,
      titlesUnlocked,
    };
  }
}
