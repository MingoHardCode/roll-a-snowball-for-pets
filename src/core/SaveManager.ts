import type {
  AvatarPresetId,
  EasterEggId,
  GameSettings,
  OfflinePinataState,
  PlayableWorldId,
  PlayerSaveData,
  PotionId,
  QuestMetric,
  TitleId,
  WorldId,
} from '../shared/types';
import { DEFAULT_GAME_SETTINGS } from '../config/achievements';
import { EASTER_EGG_MAP } from '../config/easterEggs';
import { AVATAR_PRESET_MAP } from '../config/liveops';
import {
  FREE_BASELINE_CONFIG,
  INITIAL_SIMULATED_ROBUX,
  PASS_CONFIGS,
} from '../config/shop';
import { getSpeciesByWorld } from '../config/pets';
import { normalizeLoadedSave } from '../systems/_saveCompat';

const SAVE_STORAGE_KEY = 'roll_a_snowball_for_pets_save_v1';
const CURRENT_SAVE_VERSION = 2;
const MIN_OFFLINE_SECONDS_FOR_PINATA = 30;

function createDefaultQuestStats(): Record<QuestMetric, number> {
  return {
    pop_count: 0,
    stick_pet_count: 0,
    catch_thief_bear: 0,
    tree_level: 1,
    merge_count: 0,
    discover_species: 0,
    unlock_world_count: 1,
    boss_damage: 0,
    feed_pet_count: 0,
    total_coins: 0,
  };
}

export function createDefaultSaveData(now = Date.now()): PlayerSaveData {
  return {
    version: CURRENT_SAVE_VERSION,
    coins: 0,
    totalCoinsEarned: 0,
    robuxBalance: INITIAL_SIMULATED_ROBUX,
    totalRobuxSpent: 0,
    currentWorld: 'w1',
    unlockedWorlds: ['w1'],
    pets: [],
    discoveredSpeciesIds: [],
    maxStarSpeciesIds: [],
    treeLevel: 1,
    rebirthCount: 0,
    upgrades: {
      initialRadiusLevel: 1,
      rollGrowthLevel: 1,
      moveSpeedLevel: 1,
      staminaBootsLevel: 1,
    },
    ownedPasses: [],
    starterPackPurchased: false,
    autoRollEnabled: false,
    autoMeltEnabled: false,
    muted: false,
    lastSaveTimestamp: now,
    firstPopCompleted: false,
    starterOfferShown: false,
    quests: {
      claimedQuestIds: [],
      stats: createDefaultQuestStats(),
    },
    calendar: {
      claimedDays: [],
      lastClaimDayTimestamp: 0,
      unlockedRainbowTrail: false,
      dayIndex: 1,
    },
    unlockedAchievementIds: [],
    unlockedTitleIds: ['title_none'],
    equippedTitle: 'title_none',
    settings: { ...DEFAULT_GAME_SETTINGS },
    thankedEventIds: [],
    playerName: 'Snowballer',
    avatarPresetId: 'classic_santa',
    playtimeSeconds: 0,
    claimedPlaytimeIds: [],
    spinTickets: 1,
    freeSpinNextAt: 0,
    potionInventory: { coins_2x: 1, luck_2x: 1, growth_2x: 1 },
    activePotionEndsAt: { coins_2x: 0, luck_2x: 0, growth_2x: 0 },
    redeemedCodes: [],
    discoveredEasterEggIds: [],
    trialPet: null,
    lastActiveIslandWorldId: 'w1',
    activeTrialVouchers: {},
  };
}

function sanitizeEasterEggIds(raw: unknown): EasterEggId[] {
  if (!Array.isArray(raw)) return [];
  const valid = raw.filter(
    (id): id is EasterEggId => typeof id === 'string' && id in EASTER_EGG_MAP
  );
  return Array.from(new Set(valid));
}

function sanitizeAvatarPresetId(value: unknown): AvatarPresetId {
  if (typeof value === 'string' && value in AVATAR_PRESET_MAP) {
    return value as AvatarPresetId;
  }
  return 'classic_santa';
}

function sanitizePotionRecord(
  raw: Partial<Record<PotionId, number>> | undefined,
  fallbackValue: number
): Record<PotionId, number> {
  return {
    coins_2x:
      typeof raw?.coins_2x === 'number' && Number.isFinite(raw.coins_2x)
        ? Math.max(0, raw.coins_2x)
        : fallbackValue,
    luck_2x:
      typeof raw?.luck_2x === 'number' && Number.isFinite(raw.luck_2x)
        ? Math.max(0, raw.luck_2x)
        : fallbackValue,
    growth_2x:
      typeof raw?.growth_2x === 'number' && Number.isFinite(raw.growth_2x)
        ? Math.max(0, raw.growth_2x)
        : fallbackValue,
  };
}

function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Snowballer';
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 16);
  return cleaned || 'Snowballer';
}

function isValidWorldId(value: unknown): value is WorldId {
  return (
    value === 'w1' ||
    value === 'w2' ||
    value === 'w3' ||
    value === 'w4' ||
    value === 'plaza'
  );
}

function sanitizePlayableWorlds(raw: unknown): PlayableWorldId[] {
  if (!Array.isArray(raw)) return ['w1'];
  const valid = raw.filter(
    (id): id is PlayableWorldId =>
      id === 'w1' || id === 'w2' || id === 'w3' || id === 'w4'
  );
  if (!valid.includes('w1')) valid.unshift('w1');
  return Array.from(new Set(valid));
}

function sanitizeSettings(raw: Partial<GameSettings> | undefined): GameSettings {
  const quality =
    raw?.particlesQuality === 'low' ||
    raw?.particlesQuality === 'medium' ||
    raw?.particlesQuality === 'high'
      ? raw.particlesQuality
      : DEFAULT_GAME_SETTINGS.particlesQuality;
  const maxRarity =
    raw?.autoMeltMaxRarity === 'common' ||
    raw?.autoMeltMaxRarity === 'uncommon' ||
    raw?.autoMeltMaxRarity === 'rare' ||
    raw?.autoMeltMaxRarity === 'epic' ||
    raw?.autoMeltMaxRarity === 'legendary' ||
    raw?.autoMeltMaxRarity === 'mythic'
      ? raw.autoMeltMaxRarity
      : DEFAULT_GAME_SETTINGS.autoMeltMaxRarity;

  return {
    bgmVolume:
      typeof raw?.bgmVolume === 'number'
        ? Math.max(0, Math.min(1, raw.bgmVolume))
        : DEFAULT_GAME_SETTINGS.bgmVolume,
    sfxVolume:
      typeof raw?.sfxVolume === 'number'
        ? Math.max(0, Math.min(1, raw.sfxVolume))
        : DEFAULT_GAME_SETTINGS.sfxVolume,
    particlesQuality: quality,
    showOtherBalls:
      typeof raw?.showOtherBalls === 'boolean'
        ? raw.showOtherBalls
        : DEFAULT_GAME_SETTINGS.showOtherBalls,
    autoMeltMaxRarity: maxRarity,
  };
}

/**
 * 纯函数：根据存档、当前产速与时间戳计算离线巨型雪球皮纳塔状态
 * 供运行时与自动化测试直接复用
 */
export function calculateOfflinePinata(
  save: PlayerSaveData,
  coinsPerSec: number,
  now = Date.now()
): OfflinePinataState | null {
  const lastTs = Number.isFinite(save.lastSaveTimestamp) ? save.lastSaveTimestamp : now;
  const offlineSeconds = Math.max(0, (now - lastTs) / 1000);
  if (offlineSeconds < MIN_OFFLINE_SECONDS_FOR_PINATA) {
    return null;
  }

  const hasPassB = save.ownedPasses.includes('pass_b');
  const hasPassC = save.ownedPasses.includes('pass_c');

  const maxCapHours = hasPassB
    ? PASS_CONFIGS.pass_b.effects.offlineCapHours ?? 12
    : FREE_BASELINE_CONFIG.freeOfflineCapHours;
  const maxCapSeconds = maxCapHours * 3600;
  const effectiveSeconds = Math.min(offlineSeconds, maxCapSeconds);
  const cappedHours = Number((effectiveSeconds / 3600).toFixed(2));

  const storageMult = hasPassC
    ? PASS_CONFIGS.pass_c.effects.offlineStorageMultiplier ?? 2
    : 1;

  // 若离线前尚无宠物产速，也给予 5 Coins/s 暖心保底基数，确保新玩家回流也能一脚踢爆领金币
  const effectiveRate = Math.max(5, coinsPerSec);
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

  const highestWorld: PlayableWorldId = save.unlockedWorlds.includes('w4')
    ? 'w4'
    : save.unlockedWorlds.includes('w3')
      ? 'w3'
      : save.unlockedWorlds.includes('w2')
        ? 'w2'
        : 'w1';
  const worldPool = getSpeciesByWorld(highestWorld, false);
  const discoveredInWorld = worldPool.filter((sp) =>
    save.discoveredSpeciesIds.includes(sp.id)
  );
  const bonusPool =
    discoveredInWorld.length > 0
      ? discoveredInWorld
      : worldPool.filter((sp) => sp.zoneTier === 0);
  const bonusSpeciesId = bonusPool[0]?.id ?? worldPool[0]?.id ?? 'w1_penguin';
  const bonusMutation = cappedHours >= 1 ? 'gold' : 'normal';

  return {
    offlineSeconds: Math.round(offlineSeconds),
    cappedHours,
    accumulatedCoins,
    ballDiameter,
    bonusSpeciesId,
    bonusMutation,
  };
}

/**
 * 存档管理器：localStorage 自动保存与恢复 + 离线巨型雪球皮纳塔差值结算
 */
export class SaveManager {
  private readonly storageKey: string;

  constructor(storageKey = SAVE_STORAGE_KEY) {
    this.storageKey = storageKey;
  }

  public load(now = Date.now()): PlayerSaveData {
    const defaults = createDefaultSaveData(now);
    try {
      if (typeof localStorage === 'undefined') {
        return normalizeLoadedSave(defaults, now);
      }
      const rawText = localStorage.getItem(this.storageKey);
      if (!rawText) {
        return normalizeLoadedSave(defaults, now);
      }
      const parsed = JSON.parse(rawText) as Partial<PlayerSaveData>;
      const unlockedWorlds = sanitizePlayableWorlds(parsed.unlockedWorlds);
      const discovered = Array.isArray(parsed.discoveredSpeciesIds)
        ? parsed.discoveredSpeciesIds
        : [];
      const defaultStats = createDefaultQuestStats();
      const parsedStats = parsed.quests?.stats;
      const mergedStats: Record<QuestMetric, number> = {
        ...defaultStats,
        ...(parsedStats ?? {}),
        tree_level: Math.max(
          1,
          Number(parsedStats?.tree_level ?? parsed.treeLevel ?? 1)
        ),
        discover_species: Math.max(
          discovered.length,
          Number(parsedStats?.discover_species ?? 0)
        ),
        unlock_world_count: Math.max(
          unlockedWorlds.length,
          Number(parsedStats?.unlock_world_count ?? 1)
        ),
        total_coins: Math.max(
          0,
          Number(parsedStats?.total_coins ?? parsed.totalCoinsEarned ?? 0)
        ),
      };

      const unlockedTitles = Array.isArray(parsed.unlockedTitleIds)
        ? (parsed.unlockedTitleIds as TitleId[])
        : ['title_none' as TitleId];
      if (!unlockedTitles.includes('title_none')) {
        unlockedTitles.unshift('title_none');
      }

      const merged: PlayerSaveData = {
        ...defaults,
        ...parsed,
        version: CURRENT_SAVE_VERSION,
        currentWorld: isValidWorldId(parsed.currentWorld) ? parsed.currentWorld : 'w1',
        unlockedWorlds,
        pets: Array.isArray(parsed.pets) ? parsed.pets : [],
        discoveredSpeciesIds: discovered,
        maxStarSpeciesIds: Array.isArray(parsed.maxStarSpeciesIds)
          ? parsed.maxStarSpeciesIds
          : [],
        ownedPasses: Array.isArray(parsed.ownedPasses) ? parsed.ownedPasses : [],
        upgrades: {
          initialRadiusLevel: Math.max(1, Math.floor(Number(parsed.upgrades?.initialRadiusLevel ?? 1) || 1)),
          rollGrowthLevel: Math.max(1, Math.floor(Number(parsed.upgrades?.rollGrowthLevel ?? 1) || 1)),
          moveSpeedLevel: Math.max(1, Math.floor(Number(parsed.upgrades?.moveSpeedLevel ?? 1) || 1)),
          staminaBootsLevel: Math.max(
            1,
            Math.floor(Number(parsed.upgrades?.staminaBootsLevel ?? 1) || 1)
          ),
        },
        coins: Math.max(0, Number(parsed.coins ?? 0)),
        totalCoinsEarned: Math.max(0, Number(parsed.totalCoinsEarned ?? 0)),
        robuxBalance: Math.max(0, Number(parsed.robuxBalance ?? INITIAL_SIMULATED_ROBUX)),
        totalRobuxSpent: Math.max(0, Number(parsed.totalRobuxSpent ?? 0)),
        treeLevel: Math.max(1, Number(parsed.treeLevel ?? 1)),
        rebirthCount: Math.max(0, Number(parsed.rebirthCount ?? 0)),
        lastSaveTimestamp: Number(parsed.lastSaveTimestamp ?? now),
        quests: {
          claimedQuestIds: Array.isArray(parsed.quests?.claimedQuestIds)
            ? parsed.quests.claimedQuestIds
            : [],
          stats: mergedStats,
        },
        calendar: {
          claimedDays: Array.isArray(parsed.calendar?.claimedDays)
            ? parsed.calendar.claimedDays
            : [],
          lastClaimDayTimestamp: Number(parsed.calendar?.lastClaimDayTimestamp ?? 0),
          unlockedRainbowTrail: Boolean(parsed.calendar?.unlockedRainbowTrail),
          dayIndex: Math.max(1, Math.min(12, Number(parsed.calendar?.dayIndex ?? 1))),
        },
        unlockedAchievementIds: Array.isArray(parsed.unlockedAchievementIds)
          ? parsed.unlockedAchievementIds
          : [],
        unlockedTitleIds: unlockedTitles,
        equippedTitle:
          typeof parsed.equippedTitle === 'string' &&
          unlockedTitles.includes(parsed.equippedTitle as TitleId)
            ? (parsed.equippedTitle as TitleId)
            : 'title_none',
        settings: sanitizeSettings(parsed.settings),
        thankedEventIds: Array.isArray(parsed.thankedEventIds)
          ? parsed.thankedEventIds
          : [],
        playerName: sanitizePlayerName(parsed.playerName),
        avatarPresetId: sanitizeAvatarPresetId(parsed.avatarPresetId),
        playtimeSeconds: Math.max(0, Number(parsed.playtimeSeconds ?? 0)),
        claimedPlaytimeIds: Array.isArray(parsed.claimedPlaytimeIds)
          ? parsed.claimedPlaytimeIds.filter((id): id is string => typeof id === 'string')
          : [],
        spinTickets:
          typeof parsed.spinTickets === 'number' && Number.isFinite(parsed.spinTickets)
            ? Math.max(0, Math.floor(parsed.spinTickets))
            : 1,
        freeSpinNextAt:
          typeof parsed.freeSpinNextAt === 'number' && Number.isFinite(parsed.freeSpinNextAt)
            ? Math.max(0, parsed.freeSpinNextAt)
            : 0,
        potionInventory: sanitizePotionRecord(parsed.potionInventory, 1),
        activePotionEndsAt: sanitizePotionRecord(parsed.activePotionEndsAt, 0),
        redeemedCodes: Array.isArray(parsed.redeemedCodes)
          ? parsed.redeemedCodes.filter((c): c is string => typeof c === 'string')
          : [],
        discoveredEasterEggIds: sanitizeEasterEggIds(parsed.discoveredEasterEggIds),
      };
      return normalizeLoadedSave(merged, now);
    } catch {
      return normalizeLoadedSave(defaults, now);
    }
  }

  public save(data: PlayerSaveData, now = Date.now()): void {
    data.lastSaveTimestamp = now;
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(this.storageKey, JSON.stringify(data));
    } catch {
      // 忽略隐私模式或配额限制异常
    }
  }

  public reset(now = Date.now()): PlayerSaveData {
    const fresh = createDefaultSaveData(now);
    this.save(fresh, now);
    return fresh;
  }

  public computeOfflinePinata(
    save: PlayerSaveData,
    coinsPerSec: number,
    now = Date.now()
  ): OfflinePinataState | null {
    return calculateOfflinePinata(save, coinsPerSec, now);
  }
}
