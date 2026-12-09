import type {
  AvatarPresetId,
  MutationType,
  PassId,
  PlayableWorldId,
  PlayerSaveData,
  PotionId,
  QuestMetric,
  TrialPetState,
  TrialVoucherId,
} from '../shared/types';
import { DEFAULT_GAME_SETTINGS } from '../config/achievements';
import { AVATAR_PRESET_MAP } from '../config/liveops';
import { MUTATION_CONFIGS, PET_SPECIES_MAP } from '../config/pets';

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
const ALL_TRIAL_VOUCHER_IDS: readonly TrialVoucherId[] = ['portable_beam', 'super_magnet'] as const;
const VALID_PASS_IDS = new Set<PassId>(['pass_a', 'pass_b', 'pass_c', 'pass_d', 'pass_e']);

function isValidPlayableWorldId(value: unknown): value is PlayableWorldId {
  return value === 'w1' || value === 'w2' || value === 'w3' || value === 'w4';
}

function sanitizeActiveTrialVouchers(
  raw: unknown,
  now: number
): Partial<Record<TrialVoucherId, number>> {
  const cleaned: Partial<Record<TrialVoucherId, number>> = {};
  if (!raw || typeof raw !== 'object') return cleaned;
  const record = raw as Record<string, unknown>;
  for (const vid of ALL_TRIAL_VOUCHER_IDS) {
    const val = record[vid];
    if (typeof val === 'number' && Number.isFinite(val) && val > now) {
      cleaned[vid] = val;
    }
  }
  return cleaned;
}

function sanitizeTrialPet(raw: unknown, now: number): TrialPetState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<TrialPetState>;
  if (typeof candidate.speciesId !== 'string' || !PET_SPECIES_MAP[candidate.speciesId]) {
    return null;
  }
  if (
    typeof candidate.expiresAt !== 'number' ||
    !Number.isFinite(candidate.expiresAt) ||
    candidate.expiresAt <= now
  ) {
    return null;
  }
  const mutation: MutationType =
    typeof candidate.mutation === 'string' && candidate.mutation in MUTATION_CONFIGS
      ? (candidate.mutation as MutationType)
      : 'normal';
  const sourceWorldId: PlayableWorldId = isValidPlayableWorldId(candidate.sourceWorldId)
    ? candidate.sourceWorldId
    : 'w1';
  const hostName =
    typeof candidate.hostName === 'string' && candidate.hostName.trim().length > 0
      ? candidate.hostName.trim().slice(0, 24)
      : 'Host';

  return {
    speciesId: candidate.speciesId,
    mutation,
    sourceWorldId,
    hostName,
    expiresAt: candidate.expiresAt,
  };
}

/**
 * 兼容旧版存档：在构造任意 System Manager 时安全补齐 Round 1 / V2 / Launch Edition 新增字段，
 * 确保测试脚本或旧版 localStorage 存档均可零报错无缝运行。
 */
export function ensureRound1SaveFields(save: PlayerSaveData, now = Date.now()): void {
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
    if (save.settings.paidRandomItemsRestricted !== undefined) {
      save.settings.paidRandomItemsRestricted = Boolean(save.settings.paidRandomItemsRestricted);
    }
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

  // V4 疾风冲刺靴升级、pass_e 合法化、浮岛与蹭车/体验券存档兼容字段
  if (!save.upgrades || typeof save.upgrades !== 'object') {
    save.upgrades = {
      initialRadiusLevel: 1,
      rollGrowthLevel: 1,
      moveSpeedLevel: 1,
      staminaBootsLevel: 1,
    };
  } else {
    save.upgrades.initialRadiusLevel = Number.isFinite(save.upgrades.initialRadiusLevel)
      ? Math.max(1, Math.floor(save.upgrades.initialRadiusLevel))
      : 1;
    save.upgrades.rollGrowthLevel = Number.isFinite(save.upgrades.rollGrowthLevel)
      ? Math.max(1, Math.floor(save.upgrades.rollGrowthLevel))
      : 1;
    save.upgrades.moveSpeedLevel = Number.isFinite(save.upgrades.moveSpeedLevel)
      ? Math.max(1, Math.floor(save.upgrades.moveSpeedLevel))
      : 1;
    save.upgrades.staminaBootsLevel = Number.isFinite(save.upgrades.staminaBootsLevel)
      ? Math.max(1, Math.floor(save.upgrades.staminaBootsLevel!))
      : 1;
  }

  if (!Array.isArray(save.ownedPasses)) {
    save.ownedPasses = [];
  } else {
    save.ownedPasses = Array.from(
      new Set(save.ownedPasses.filter((id): id is PassId => VALID_PASS_IDS.has(id as PassId)))
    );
  }

  save.activeTrialVouchers = sanitizeActiveTrialVouchers(save.activeTrialVouchers, now);
  save.trialPet = sanitizeTrialPet(save.trialPet, now);
  save.lastActiveIslandWorldId = isValidPlayableWorldId(save.lastActiveIslandWorldId)
    ? save.lastActiveIslandWorldId
    : 'w1';
}

export function normalizeLoadedSave(save: PlayerSaveData, now = Date.now()): PlayerSaveData {
  ensureRound1SaveFields(save, now);
  return save;
}

export const ensureLaunchSaveFields = ensureRound1SaveFields;
