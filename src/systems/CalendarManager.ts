import type {
  CalendarSnapshot,
  PlayerSaveData,
  TitleId,
} from '../shared/types';
import {
  CALENDAR_CATCH_UP_COST_ROBUX,
  CALENDAR_DAY_INTERVAL_SEC,
  CALENDAR_DAYS_CONFIG,
} from '../config/calendar';
import { EconomyManager } from './EconomyManager';
import { PetManager } from './PetManager';
import { ensureRound1SaveFields } from './_saveCompat';

export interface CalendarClaimResult {
  success: boolean;
  day: number;
  usedCatchUp: boolean;
  robuxSpent: number;
  coinsAwarded: number;
  robuxAwarded: number;
  feastExpAwarded: number;
  unlockedRainbowTrail: boolean;
  speciesGranted: string | null;
  titleUnlocked: TitleId | null;
  reason?: 'invalid_day' | 'already_claimed' | 'locked' | 'insufficient_robux';
}

/**
 * 12 日圣诞签到日历管理器：
 * - 支持自然时间推进、本地测试一键推进下一天（体验全 12 天）及 29 R$ 补签
 * - D3 永久解锁彩虹雪球拖尾、D7 极光雪狐、D12 绝版神话星云冰龙 + 称号
 */
export class CalendarManager {
  private readonly save: PlayerSaveData;
  private readonly economy: EconomyManager;
  private readonly pets: PetManager;

  constructor(save: PlayerSaveData, economy: EconomyManager, pets: PetManager) {
    this.save = save;
    this.economy = economy;
    this.pets = pets;
    ensureRound1SaveFields(this.save);
  }

  public syncUnlockedDayByTime(now = Date.now()): number {
    const cal = this.save.calendar;
    if (cal.lastClaimDayTimestamp > 0 && cal.dayIndex < 12) {
      const elapsedSec = Math.max(0, (now - cal.lastClaimDayTimestamp) / 1000);
      const passedDays = Math.floor(elapsedSec / CALENDAR_DAY_INTERVAL_SEC);
      if (passedDays > 0) {
        cal.dayIndex = Math.min(12, Math.max(cal.dayIndex, cal.claimedDays.length + passedDays));
      }
    }
    cal.dayIndex = Math.max(1, Math.min(12, cal.dayIndex));
    return cal.dayIndex;
  }

  public getUnlockedDayCount(now = Date.now()): number {
    return this.syncUnlockedDayByTime(now);
  }

  public getNextUnlockInSec(now = Date.now()): number {
    const unlocked = this.getUnlockedDayCount(now);
    if (unlocked >= 12) return 0;
    const cal = this.save.calendar;
    if (cal.lastClaimDayTimestamp <= 0) return CALENDAR_DAY_INTERVAL_SEC;
    const elapsedSec = Math.max(0, (now - cal.lastClaimDayTimestamp) / 1000);
    const rem = CALENDAR_DAY_INTERVAL_SEC - (elapsedSec % CALENDAR_DAY_INTERVAL_SEC);
    return Math.max(0, Math.ceil(rem));
  }

  public canClaimToday(now = Date.now()): boolean {
    const unlocked = this.getUnlockedDayCount(now);
    const claimedSet = new Set(this.save.calendar.claimedDays);
    for (let d = 1; d <= unlocked; d++) {
      if (!claimedSet.has(d)) return true;
    }
    return false;
  }

  public getSnapshot(now = Date.now()): CalendarSnapshot {
    const unlockedDayCount = this.getUnlockedDayCount(now);
    return {
      claimedDays: [...this.save.calendar.claimedDays].sort((a, b) => a - b),
      unlockedDayCount,
      canClaimToday: this.canClaimToday(now),
      nextUnlockInSec: this.getNextUnlockInSec(now),
      unlockedRainbowTrail: this.save.calendar.unlockedRainbowTrail,
      catchUpCostRobux: CALENDAR_CATCH_UP_COST_ROBUX,
    };
  }

  /**
   * 模拟推进至下一个签到日（方便玩家/测试体验完整 12 日绝版大奖）
   */
  public unlockNextDay(): number {
    const cal = this.save.calendar;
    cal.dayIndex = Math.min(12, Math.max(1, cal.dayIndex) + 1);
    return cal.dayIndex;
  }

  public claimDay(day: number, useCatchUp = false, now = Date.now()): CalendarClaimResult {
    const cfg = CALENDAR_DAYS_CONFIG.find((d) => d.day === day);
    if (!cfg) {
      return {
        success: false,
        day,
        usedCatchUp: false,
        robuxSpent: 0,
        coinsAwarded: 0,
        robuxAwarded: 0,
        feastExpAwarded: 0,
        unlockedRainbowTrail: false,
        speciesGranted: null,
        titleUnlocked: null,
        reason: 'invalid_day',
      };
    }

    if (this.save.calendar.claimedDays.includes(day)) {
      return {
        success: false,
        day,
        usedCatchUp: false,
        robuxSpent: 0,
        coinsAwarded: 0,
        robuxAwarded: 0,
        feastExpAwarded: 0,
        unlockedRainbowTrail: false,
        speciesGranted: null,
        titleUnlocked: null,
        reason: 'already_claimed',
      };
    }

    const unlocked = this.getUnlockedDayCount(now);
    let robuxSpent = 0;

    if (day > unlocked) {
      if (!useCatchUp) {
        return {
          success: false,
          day,
          usedCatchUp: false,
          robuxSpent: 0,
          coinsAwarded: 0,
          robuxAwarded: 0,
          feastExpAwarded: 0,
          unlockedRainbowTrail: false,
          speciesGranted: null,
          titleUnlocked: null,
          reason: 'locked',
        };
      }
      if (this.save.robuxBalance < CALENDAR_CATCH_UP_COST_ROBUX) {
        return {
          success: false,
          day,
          usedCatchUp: true,
          robuxSpent: 0,
          coinsAwarded: 0,
          robuxAwarded: 0,
          feastExpAwarded: 0,
          unlockedRainbowTrail: false,
          speciesGranted: null,
          titleUnlocked: null,
          reason: 'insufficient_robux',
        };
      }
      this.save.robuxBalance -= CALENDAR_CATCH_UP_COST_ROBUX;
      this.save.totalRobuxSpent += CALENDAR_CATCH_UP_COST_ROBUX;
      robuxSpent = CALENDAR_CATCH_UP_COST_ROBUX;
      this.save.calendar.dayIndex = Math.max(this.save.calendar.dayIndex, day);
    }

    this.save.calendar.claimedDays.push(day);
    this.save.calendar.claimedDays.sort((a, b) => a - b);
    this.save.calendar.lastClaimDayTimestamp = now;

    let coinsAwarded = 0;
    let robuxAwarded = 0;
    let feastExpAwarded = 0;
    let unlockedRainbowTrail = false;
    let speciesGranted: string | null = null;
    let titleUnlocked: TitleId | null = null;

    switch (cfg.rewardType) {
      case 'coins':
        coinsAwarded = this.economy.addCoins(cfg.coinsAmount ?? 0);
        break;
      case 'robux_tickets':
        robuxAwarded = Math.floor(cfg.robuxAmount ?? 0);
        this.save.robuxBalance += robuxAwarded;
        break;
      case 'feast_exp':
        feastExpAwarded = cfg.feastExpAmount ?? 0;
        this.pets.grantFeastMeal(feastExpAwarded);
        break;
      case 'rainbow_trail':
        this.save.calendar.unlockedRainbowTrail = true;
        unlockedRainbowTrail = true;
        break;
      case 'species':
        if (cfg.speciesId) {
          this.pets.addPet(cfg.speciesId, cfg.speciesMutation ?? 'normal');
          speciesGranted = cfg.speciesId;
        }
        break;
    }

    if (cfg.bonusTitleId && cfg.bonusTitleId !== 'title_none') {
      if (!this.save.unlockedTitleIds.includes(cfg.bonusTitleId)) {
        this.save.unlockedTitleIds.push(cfg.bonusTitleId);
        titleUnlocked = cfg.bonusTitleId;
      }
    }

    return {
      success: true,
      day,
      usedCatchUp: robuxSpent > 0,
      robuxSpent,
      coinsAwarded,
      robuxAwarded,
      feastExpAwarded,
      unlockedRainbowTrail,
      speciesGranted,
      titleUnlocked,
    };
  }
}
