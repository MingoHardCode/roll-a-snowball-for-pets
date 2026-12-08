import type {
  AvatarPresetId,
  PlayerSaveData,
  PotionId,
  QuestMetric,
} from '../shared/types';
import { DEFAULT_GAME_SETTINGS } from '../config/achievements';
import { AVATAR_PRESET_MAP } from '../config/liveops';

const ALL_QUEST_METRICS: readonly QuestMetric[] = [
  'pop_count',
  'stick_pet_count',
  'catch_thief_bear',
  'tree_level',
  'merge_count',
  'discover_species',
  'unlock_world_count',
  'boss_damage',
  'feed_pet_count',
  'total_coins',
];

const ALL_POTION_IDS: readonly PotionId[] = ['coins_2x', 'luck_2x', 'growth_2x'] as const;

/**
 * 兼容旧版存档：在构造任意 System Manager 时安全补齐 Round 1 / V2 / Launch Edition 新增字段，
 * 确保测试脚本或旧版 localStorage 存档均可零报错无缝运行。
 */
export function ensureRound1SaveFields(save: PlayerSaveData): void {
  if (!save.quests || typeof save.quests !== 'object') {
    save.quests = {
      claimedQuestIds: [],
      stats: {
        pop_count: 0,
        stick_pet_count: 0,
        catch_thief_bear: 0,
        tree_level: save.treeLevel ?? 1,
        merge_count: 0,
        discover_species: save.discoveredSpeciesIds?.length ?? 0,
        unlock_world_count: save.unlockedWorlds?.length ?? 1,
        boss_damage: 0,
        feed_pet_count: 0,
        total_coins: save.totalCoinsEarned ?? 0,
      },
    };
  } else {
    if (!Array.isArray(save.quests.claimedQuestIds)) {
      save.quests.claimedQuestIds = [];
    }
    if (!save.quests.stats || typeof save.quests.stats !== 'object') {
      save.quests.stats = {} as Record<QuestMetric, number>;
    }
    for (const m of ALL_QUEST_METRICS) {
      if (!Number.isFinite(save.quests.stats[m])) {
        save.quests.stats[m] = 0;
      }
    }
  }

  if (!save.calendar || typeof save.calendar !== 'object') {
    save.calendar = {
      claimedDays: [],
      lastClaimDayTimestamp: 0,
      unlockedRainbowTrail: false,
      dayIndex: 1,
    };
  } else {
    if (!Array.isArray(save.calendar.claimedDays)) save.calendar.claimedDays = [];
    if (!Number.isFinite(save.calendar.lastClaimDayTimestamp)) {
      save.calendar.lastClaimDayTimestamp = 0;
    }
    save.calendar.unlockedRainbowTrail = Boolean(save.calendar.unlockedRainbowTrail);
    save.calendar.dayIndex = Math.max(1, Math.min(12, Math.floor(save.calendar.dayIndex || 1)));
  }

  if (!Array.isArray(save.unlockedAchievementIds)) {
    save.unlockedAchievementIds = [];
  }
  if (!Array.isArray(save.unlockedTitleIds)) {
    save.unlockedTitleIds = ['title_none'];
  } else if (!save.unlockedTitleIds.includes('title_none')) {
    save.unlockedTitleIds.unshift('title_none');
  }
  if (!save.equippedTitle) {
    save.equippedTitle = 'title_none';
  }
  if (!save.settings || typeof save.settings !== 'object') {
    save.settings = { ...DEFAULT_GAME_SETTINGS };
  } else {
    save.settings = {
      ...DEFAULT_GAME_SETTINGS,
      ...save.settings,
    };
  }
  if (!Array.isArray(save.thankedEventIds)) {
    save.thankedEventIds = [];
  }

  // Launch Edition 正式版 LiveOps 字段向下兼容补齐
  if (typeof save.playerName !== 'string' || save.playerName.trim().length === 0) {
    save.playerName = 'Snowballer';
  }
  if (!save.avatarPresetId || !AVATAR_PRESET_MAP[save.avatarPresetId as AvatarPresetId]) {
    save.avatarPresetId = 'classic_santa';
  }
  if (!Number.isFinite(save.playtimeSeconds)) {
    save.playtimeSeconds = 0;
  } else {
    save.playtimeSeconds = Math.max(0, save.playtimeSeconds!);
  }
  if (!Array.isArray(save.claimedPlaytimeIds)) {
    save.claimedPlaytimeIds = [];
  }
  if (!Number.isFinite(save.spinTickets)) {
    save.spinTickets = 0;
  } else {
    save.spinTickets = Math.max(0, Math.floor(save.spinTickets!));
  }
  if (!Number.isFinite(save.freeSpinNextAt)) {
    save.freeSpinNextAt = 0;
  } else {
    save.freeSpinNextAt = Math.max(0, save.freeSpinNextAt!);
  }
  if (!save.potionInventory || typeof save.potionInventory !== 'object') {
    // 开局初始赠送每种体验药水各 1 瓶
    save.potionInventory = { coins_2x: 1, luck_2x: 1, growth_2x: 1 };
  } else {
    for (const pid of ALL_POTION_IDS) {
      const val = save.potionInventory[pid];
      save.potionInventory[pid] = Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
    }
  }
  if (!save.activePotionEndsAt || typeof save.activePotionEndsAt !== 'object') {
    save.activePotionEndsAt = { coins_2x: 0, luck_2x: 0, growth_2x: 0 };
  } else {
    for (const pid of ALL_POTION_IDS) {
      const val = save.activePotionEndsAt[pid];
      save.activePotionEndsAt[pid] = Number.isFinite(val) ? Math.max(0, val) : 0;
    }
  }
  if (!Array.isArray(save.redeemedCodes)) {
    save.redeemedCodes = [];
  }
}

export const ensureLaunchSaveFields = ensureRound1SaveFields;
