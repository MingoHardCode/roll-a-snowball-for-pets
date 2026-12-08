import type {
  AchievementConfig,
  EasterEggHighlightEvent,
  EasterEggId,
  EasterEggSnapshot,
  MutationType,
  PlayerSaveData,
} from '../shared/types';
import { EASTER_EGG_CONFIGS, EASTER_EGG_MAP } from '../config/easterEggs';
import { AchievementManager } from './AchievementManager';
import { EconomyManager } from './EconomyManager';
import { LiveOpsManager } from './LiveOpsManager';
import { PetManager } from './PetManager';

export interface EasterEggTriggerOutcome {
  ok: boolean;
  reason?: 'not_found' | 'cooldown';
  eggId: EasterEggId;
  isFirstDiscovery: boolean;
  discoveredCount: number;
  totalCount: number;
  cooldownRemainingSec: number;
  coinsAwarded: number;
  spinTicketsAwarded: number;
  robuxTicketsAwarded: number;
  potionGranted: string | null;
  speciesGranted: string | null;
  bonusDiameterGain: number;
  bigHeadDurationSec: number;
  completedAllEight: boolean;
  newlyUnlockedAchievements: AchievementConfig[];
  highlightEvent?: EasterEggHighlightEvent;
}

const BANNER_AUTO_EXPIRE_MS = 4500;

/**
 * 8 大病毒式整活彩蛋系统管理器：
 * - 管理 8 个彩蛋的独立冷却、首次发现奖励（Coins/券/药水/R$/第44只绝版墨镜整活鸭皇）与重复触发幽默奖励
 * - 驱动红按钮 15s 全员大头整活模式倒计时 & 顶部彩蛋欢呼横幅状态
 * - 集齐 8/8 自动触发成就评估、解锁【整活大师】称号及 +15% 全局金币，并兜底补发墨镜整活鸭皇
 */
export class EasterEggManager {
  private readonly save: PlayerSaveData;
  private readonly economy: EconomyManager;
  private readonly pets: PetManager;
  private readonly liveops: LiveOpsManager;
  private readonly achievements: AchievementManager;

  private readonly cooldownEndsAt: Partial<Record<EasterEggId, number>> = {};
  private bigHeadEndsAt = 0;
  private lastTriggeredEgg: EasterEggHighlightEvent | undefined;

  constructor(
    save: PlayerSaveData,
    economy: EconomyManager,
    pets: PetManager,
    liveops: LiveOpsManager,
    achievements: AchievementManager
  ) {
    this.save = save;
    this.economy = economy;
    this.pets = pets;
    this.liveops = liveops;
    this.achievements = achievements;

    if (!Array.isArray(this.save.discoveredEasterEggIds)) {
      this.save.discoveredEasterEggIds = [];
    } else {
      const validIds = new Set<EasterEggId>();
      for (const id of this.save.discoveredEasterEggIds) {
        if (EASTER_EGG_MAP[id]) validIds.add(id);
      }
      this.save.discoveredEasterEggIds = Array.from(validIds);
    }
  }

  public getDiscoveredIds(): EasterEggId[] {
    return [...(this.save.discoveredEasterEggIds ?? [])];
  }

  public getTotalCount(): number {
    return EASTER_EGG_CONFIGS.length;
  }

  public getCooldownRemainingSec(eggId: EasterEggId, now = Date.now()): number {
    const endAt = this.cooldownEndsAt[eggId] ?? 0;
    if (endAt <= now) return 0;
    return Math.max(0, Math.ceil((endAt - now) / 1000));
  }

  public getBigHeadRemainingSec(now = Date.now()): number {
    if (this.bigHeadEndsAt <= now) return 0;
    return Math.max(0, Number(((this.bigHeadEndsAt - now) / 1000).toFixed(1)));
  }

  public tick(now = Date.now()): void {
    if (this.bigHeadEndsAt > 0 && now >= this.bigHeadEndsAt) {
      this.bigHeadEndsAt = 0;
    }
    if (this.lastTriggeredEgg && now - this.lastTriggeredEgg.timestamp >= BANNER_AUTO_EXPIRE_MS) {
      this.lastTriggeredEgg = undefined;
    }
  }

  public dismissBanner(): void {
    this.lastTriggeredEgg = undefined;
  }

  public getSnapshot(now = Date.now()): EasterEggSnapshot {
    this.tick(now);
    return {
      discoveredIds: this.getDiscoveredIds(),
      totalCount: this.getTotalCount(),
      bigHeadRemainingSec: this.getBigHeadRemainingSec(now),
      lastTriggeredEgg: this.lastTriggeredEgg,
    };
  }

  public triggerEgg(
    eggId: EasterEggId,
    currentWorldMultiplier = 1,
    now = Date.now()
  ): EasterEggTriggerOutcome {
    const cfg = EASTER_EGG_MAP[eggId];
    if (!cfg) {
      return {
        ok: false,
        reason: 'not_found',
        eggId,
        isFirstDiscovery: false,
        discoveredCount: this.save.discoveredEasterEggIds?.length ?? 0,
        totalCount: this.getTotalCount(),
        cooldownRemainingSec: 0,
        coinsAwarded: 0,
        spinTicketsAwarded: 0,
        robuxTicketsAwarded: 0,
        potionGranted: null,
        speciesGranted: null,
        bonusDiameterGain: 0,
        bigHeadDurationSec: 0,
        completedAllEight: false,
        newlyUnlockedAchievements: [],
      };
    }

    const cdRemaining = this.getCooldownRemainingSec(eggId, now);
    if (cdRemaining > 0) {
      return {
        ok: false,
        reason: 'cooldown',
        eggId,
        isFirstDiscovery: false,
        discoveredCount: this.save.discoveredEasterEggIds?.length ?? 0,
        totalCount: this.getTotalCount(),
        cooldownRemainingSec: cdRemaining,
        coinsAwarded: 0,
        spinTicketsAwarded: 0,
        robuxTicketsAwarded: 0,
        potionGranted: null,
        speciesGranted: null,
        bonusDiameterGain: 0,
        bigHeadDurationSec: 0,
        completedAllEight: false,
        newlyUnlockedAchievements: [],
      };
    }

    this.cooldownEndsAt[eggId] = now + cfg.cooldownSec * 1000;

    if (!Array.isArray(this.save.discoveredEasterEggIds)) {
      this.save.discoveredEasterEggIds = [];
    }

    const isFirstDiscovery = !this.save.discoveredEasterEggIds.includes(eggId);
    if (isFirstDiscovery) {
      this.save.discoveredEasterEggIds.push(eggId);
    }

    let coinsAwarded = 0;
    let spinTicketsAwarded = 0;
    let robuxTicketsAwarded = 0;
    let potionGranted: string | null = null;
    let speciesGranted: string | null = null;
    let bonusDiameterGain = 0;
    const bigHeadDurationSec = cfg.bigHeadDurationSec ?? 0;

    if (isFirstDiscovery) {
      if (cfg.rewardCoins > 0) {
        coinsAwarded = this.economy.addCoins(cfg.rewardCoins);
      }
      if (cfg.rewardTickets && cfg.rewardTickets > 0) {
        spinTicketsAwarded = Math.floor(cfg.rewardTickets);
        this.save.spinTickets = (this.save.spinTickets ?? 0) + spinTicketsAwarded;
      }
      if (cfg.rewardRobuxTickets && cfg.rewardRobuxTickets > 0) {
        robuxTicketsAwarded = this.economy.grantRobuxTickets(cfg.rewardRobuxTickets);
      }
      if (cfg.rewardPotionId) {
        if (!this.save.potionInventory) {
          this.save.potionInventory = { coins_2x: 0, luck_2x: 0, growth_2x: 0 };
        }
        this.save.potionInventory[cfg.rewardPotionId] =
          (this.save.potionInventory[cfg.rewardPotionId] ?? 0) + 1;
        potionGranted = cfg.rewardPotionId;
      }
      if (cfg.rewardSpeciesId) {
        const mut: MutationType = cfg.rewardSpeciesMutation ?? 'normal';
        const addRes = this.pets.addPet(cfg.rewardSpeciesId, mut);
        speciesGranted = cfg.rewardSpeciesId;
        this.liveops.maybeRecordPetDiscovery(cfg.rewardSpeciesId, mut, addRes.isNewDiscovery);
      }
      bonusDiameterGain = cfg.bonusDiameterGain ?? 0;
    } else {
      const worldScale =
        eggId === 'egg_giant_duck' ? Math.max(1, currentWorldMultiplier) : 1;
      if (cfg.repeatCoins > 0) {
        coinsAwarded = this.economy.addCoins(Math.round(cfg.repeatCoins * worldScale));
      }
      if (eggId === 'egg_chimney_cannon') {
        bonusDiameterGain = 1.2;
      }
    }

    if (bigHeadDurationSec > 0) {
      this.bigHeadEndsAt = Math.max(this.bigHeadEndsAt, now + bigHeadDurationSec * 1000);
    }

    const discoveredCount = this.save.discoveredEasterEggIds.length;
    const totalCount = this.getTotalCount();
    const completedAllEight = discoveredCount >= totalCount;

    if (completedAllEight) {
      this.achievements.unlockTitle('title_prank_master');
      if (!this.save.pets.some((p) => p.speciesId === 'secret_sunglasses_duck')) {
        const addRes = this.pets.addPet('secret_sunglasses_duck', 'normal');
        speciesGranted = speciesGranted ?? 'secret_sunglasses_duck';
        this.liveops.maybeRecordPetDiscovery('secret_sunglasses_duck', 'normal', addRes.isNewDiscovery);
      }
    }

    const newlyUnlockedAchievements = this.achievements.evaluateAchievements();

    const repeatSummaryParts: string[] = [];
    if (coinsAwarded > 0) repeatSummaryParts.push(`+${coinsAwarded.toLocaleString()} 金币`);
    if (bonusDiameterGain > 0) repeatSummaryParts.push(`雪球 +${bonusDiameterGain.toFixed(1)}m`);
    if (bigHeadDurationSec > 0) repeatSummaryParts.push(`${bigHeadDurationSec}s 全员大头`);

    const highlightEvent: EasterEggHighlightEvent = {
      id: cfg.id,
      title: cfg.title,
      punchline: cfg.punchline,
      rewardSummary: isFirstDiscovery
        ? cfg.rewardSummary
        : repeatSummaryParts.join(' + ') || cfg.rewardSummary,
      isFirstDiscovery,
      timestamp: now,
      accentColor: cfg.accentColor,
    };
    this.lastTriggeredEgg = highlightEvent;

    return {
      ok: true,
      eggId,
      isFirstDiscovery,
      discoveredCount,
      totalCount,
      cooldownRemainingSec: cfg.cooldownSec,
      coinsAwarded,
      spinTicketsAwarded,
      robuxTicketsAwarded,
      potionGranted,
      speciesGranted,
      bonusDiameterGain,
      bigHeadDurationSec,
      completedAllEight,
      newlyUnlockedAchievements,
      highlightEvent,
    };
  }
}
