import type {
  AvatarPresetId,
  ContinentRadarNeighbor,
  DiscoveryHighlightEvent,
  LiveOpsSnapshot,
  MutationType,
  PassId,
  PlayableWorldId,
  PlayerSaveData,
  PotionId,
  TrialPetState,
  TrialVoucherId,
  WheelSectorConfig,
} from '../shared/types';
import {
  AVATAR_PRESET_MAP,
  FREE_SPIN_COOLDOWN_SEC,
  PLAYTIME_REWARDS_CONFIG,
  POTION_MAX_DURATION_SEC,
  POTIONS_CONFIG,
  REDEEM_CODE_MAP,
  WHEEL_ROBUX_SPIN_COST,
  WHEEL_ROBUX_TEN_SPIN_COST,
  WHEEL_SECTORS_CONFIG,
} from '../config/liveops';
import { getPetSpecies, MUTATION_CONFIGS, PET_SPECIES_MAP } from '../config/pets';
import { WORLDS_CONFIG } from '../config/worlds';
import { EconomyManager } from './EconomyManager';
import { PetManager } from './PetManager';
import { ensureRound1SaveFields } from './_saveCompat';

export interface LiveOpsTickResult {
  expiredPotions: Array<{
    potionId: PotionId;
    upsellPassId: PassId;
    message: string;
  }>;
  expiredVouchers: TrialVoucherId[];
}

export interface PlaytimeClaimResult {
  ok: boolean;
  message: string;
  tierId: string;
  coinsAwarded: number;
  robuxAwarded: number;
  spinTicketsAwarded: number;
  speciesGranted: string | null;
  trialVoucherGranted?: TrialVoucherId;
  trialVoucherDurationSec?: number;
}

export interface WheelSpinResult {
  ok: boolean;
  sectorIndex?: number;
  sectorId?: string;
  rewardSummary?: string;
  message: string;
  isGrandPrize?: boolean;
  batchResults?: Array<{
    sectorIndex: number;
    sectorId: string;
    shortLabel: string;
    rewardSummary: string;
    isGrandPrize?: boolean;
  }>;
}

export interface PotionUseResult {
  ok: boolean;
  message: string;
  potionId: PotionId;
  remainingSec: number;
}

export interface CodeRedeemResult {
  ok: boolean;
  message: string;
  rewardSummary?: string;
}

const POTION_IDS: readonly PotionId[] = ['coins_2x', 'luck_2x', 'growth_2x'] as const;
const TRIAL_VOUCHER_IDS: readonly TrialVoucherId[] = ['portable_beam', 'super_magnet'] as const;

let discoveryCounter = 1;

/**
 * 正式版 LiveOps 留存与社交系统管理器：
 * - 角色昵称与 6 套预设捏脸档案同步
 * - 8 档在线时长礼包（1m..60m，含第 43 只绝版姜饼糖霜翼龙）
 * - 3 种 5 分钟消耗药水背包（coins_2x / luck_2x / growth_2x，叠加封顶 1800s）
 * - 8 扇区权重随机幸运大转盘（300s 免费冷却 / 转盘券 / 29 R$ 兜底）
 * - 6 枚节日兑换码（大小写不敏感 + 持久化去重防重领）
 * - 高光发现事件管理 & LiveOpsSnapshot 汇总
 */
export class LiveOpsManager {
  private readonly save: PlayerSaveData;
  private readonly economy: EconomyManager;
  private readonly pets: PetManager;
  private rng: () => number;
  private lastDiscovery: DiscoveryHighlightEvent | undefined;

  constructor(
    save: PlayerSaveData,
    economy: EconomyManager,
    pets: PetManager,
    rng: () => number = Math.random
  ) {
    this.save = save;
    this.economy = economy;
    this.pets = pets;
    this.rng = rng;
    ensureRound1SaveFields(this.save);
  }

  public setRng(rng: () => number): void {
    this.rng = rng;
  }

  // ============================================================================
  // 1. 帧更新：累计在线时长 & 药水到期转化提示
  // ============================================================================

  public tick(dt: number, hasEnteredGame = true, now = Date.now()): LiveOpsTickResult {
    if (hasEnteredGame && Number.isFinite(dt) && dt > 0) {
      this.save.playtimeSeconds = (this.save.playtimeSeconds ?? 0) + Math.min(dt, 5);
    }

    const expiredPotions: LiveOpsTickResult['expiredPotions'] = [];
    const activeMap = this.save.activePotionEndsAt!;

    for (const pid of POTION_IDS) {
      const endAt = activeMap[pid] ?? 0;
      if (endAt > 0 && endAt <= now) {
        activeMap[pid] = 0;
        const cfg = POTIONS_CONFIG[pid];
        const passLabel =
          cfg.upsellPassId === 'pass_c'
            ? 'Pass C (永久 2x 金币)'
            : cfg.upsellPassId === 'pass_d'
              ? 'Pass D (永久 2x 变异)'
              : 'Pass A (永久 2x 膨胀)';
        expiredPotions.push({
          potionId: pid,
          upsellPassId: cfg.upsellPassId,
          message: `${cfg.name} 已结束！升级 ${passLabel} 可享永久加成`,
        });
      }
    }

    if (this.lastDiscovery && now - this.lastDiscovery.timestamp > 6000) {
      this.lastDiscovery = undefined;
    }

    if (
      this.save.trialPet &&
      (!this.save.trialPet.speciesId ||
        !PET_SPECIES_MAP[this.save.trialPet.speciesId] ||
        !Number.isFinite(this.save.trialPet.expiresAt) ||
        this.save.trialPet.expiresAt <= now)
    ) {
      this.save.trialPet = null;
    }

    const expiredVouchers: TrialVoucherId[] = [];
    if (this.save.activeTrialVouchers) {
      for (const vid of TRIAL_VOUCHER_IDS) {
        const endAt = this.save.activeTrialVouchers[vid];
        if (typeof endAt === 'number' && endAt > 0 && endAt <= now) {
          delete this.save.activeTrialVouchers[vid];
          expiredVouchers.push(vid);
        }
      }
    }

    return { expiredPotions, expiredVouchers };
  }

  // ============================================================================
  // 2. 欢迎捏脸档案更新
  // ============================================================================

  public updateProfile(
    rawName: string,
    presetId: AvatarPresetId
  ): { playerName: string; avatarPresetId: AvatarPresetId } {
    // 清除控制字符并裁剪至最多 16 字符
    const sanitized = rawName
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const chars = Array.from(sanitized).slice(0, 16).join('');
    const finalName = chars.length > 0 ? chars : 'Snowballer';
    const validPreset: AvatarPresetId = AVATAR_PRESET_MAP[presetId] ? presetId : 'classic_santa';

    this.save.playerName = finalName;
    this.save.avatarPresetId = validPreset;

    return {
      playerName: finalName,
      avatarPresetId: validPreset,
    };
  }

  // ============================================================================
  // 3. 8 档在线时长礼包
  // ============================================================================

  public getClaimablePlaytimeCount(): number {
    const elapsed = this.save.playtimeSeconds ?? 0;
    const claimedSet = new Set(this.save.claimedPlaytimeIds ?? []);
    let count = 0;
    for (const tier of PLAYTIME_REWARDS_CONFIG) {
      if (!claimedSet.has(tier.id) && elapsed >= tier.requiredSeconds) {
        count += 1;
      }
    }
    return count;
  }

  public claimPlaytimeReward(tierId: string, now = Date.now()): PlaytimeClaimResult {
    const cfg = PLAYTIME_REWARDS_CONFIG.find((t) => t.id === tierId);
    if (!cfg) {
      return {
        ok: false,
        message: '在线礼包档位不存在',
        tierId,
        coinsAwarded: 0,
        robuxAwarded: 0,
        spinTicketsAwarded: 0,
        speciesGranted: null,
      };
    }

    const claimed = this.save.claimedPlaytimeIds!;
    if (claimed.includes(tierId)) {
      return {
        ok: false,
        message: '该在线时长礼包已领取',
        tierId,
        coinsAwarded: 0,
        robuxAwarded: 0,
        spinTicketsAwarded: 0,
        speciesGranted: null,
      };
    }

    const elapsed = this.save.playtimeSeconds ?? 0;
    if (elapsed < cfg.requiredSeconds) {
      const remain = Math.ceil(cfg.requiredSeconds - elapsed);
      return {
        ok: false,
        message: `在线时长不足，还需 ${remain} 秒解锁`,
        tierId,
        coinsAwarded: 0,
        robuxAwarded: 0,
        spinTicketsAwarded: 0,
        speciesGranted: null,
      };
    }

    claimed.push(tierId);

    let coinsAwarded = 0;
    let robuxAwarded = 0;
    let spinTicketsAwarded = 0;
    let speciesGranted: string | null = null;
    let trialVoucherGranted: TrialVoucherId | undefined;
    let trialVoucherDurationSec: number | undefined;

    if (cfg.coins && cfg.coins > 0) {
      coinsAwarded = this.economy.addCoins(cfg.coins);
    }
    if (cfg.robuxTickets && cfg.robuxTickets > 0) {
      robuxAwarded = this.economy.grantRobuxTickets(cfg.robuxTickets);
    }
    if (cfg.spinTickets && cfg.spinTickets > 0) {
      spinTicketsAwarded = Math.floor(cfg.spinTickets);
      this.save.spinTickets = (this.save.spinTickets ?? 0) + spinTicketsAwarded;
    }
    if (cfg.potionId) {
      const addCount = Math.max(1, Math.floor(cfg.potionCount ?? 1));
      this.save.potionInventory![cfg.potionId] =
        (this.save.potionInventory![cfg.potionId] ?? 0) + addCount;
    }
    if (cfg.feastExp && cfg.feastExp > 0) {
      this.pets.grantFeastMeal(cfg.feastExp);
    }
    if (cfg.speciesId) {
      const mut: MutationType = cfg.speciesMutation ?? 'normal';
      const addRes = this.pets.addPet(cfg.speciesId, mut);
      speciesGranted = cfg.speciesId;
      this.maybeRecordPetDiscovery(cfg.speciesId, mut, addRes.isNewDiscovery);
    }
    if (cfg.trialVoucherId) {
      const durSec = cfg.trialVoucherDurationSec ?? 300;
      this.grantTrialVoucher(cfg.trialVoucherId, durSec, now);
      trialVoucherGranted = cfg.trialVoucherId;
      trialVoucherDurationSec = durSec;
    }

    const voucherSuffix = trialVoucherGranted
      ? `（已激活 ${Math.max(1, Math.round((trialVoucherDurationSec ?? 300) / 60))} 分钟体验券）`
      : '';

    return {
      ok: true,
      message: `已领取【${cfg.label}】礼包：${cfg.rewardSummary}${voucherSuffix}`,
      tierId,
      coinsAwarded,
      robuxAwarded,
      spinTicketsAwarded,
      speciesGranted,
      ...(trialVoucherGranted ? { trialVoucherGranted, trialVoucherDurationSec } : {}),
    };
  }

  // ============================================================================
  // 4. 3 种 5 分钟双倍增益药水背包
  // ============================================================================

  public isPotionActive(potionId: PotionId, now = Date.now()): boolean {
    const endAt = this.save.activePotionEndsAt?.[potionId] ?? 0;
    return endAt > now;
  }

  public getPotionRemainingSec(potionId: PotionId, now = Date.now()): number {
    const endAt = this.save.activePotionEndsAt?.[potionId] ?? 0;
    if (endAt <= now) return 0;
    return Math.max(0, Math.ceil((endAt - now) / 1000));
  }

  public usePotion(potionId: PotionId, now = Date.now()): PotionUseResult {
    const cfg = POTIONS_CONFIG[potionId];
    if (!cfg) {
      return {
        ok: false,
        message: '未知药水类型',
        potionId,
        remainingSec: 0,
      };
    }

    const inv = this.save.potionInventory!;
    const count = inv[potionId] ?? 0;
    if (count <= 0) {
      return {
        ok: false,
        message: `${cfg.name} 库存不足，可通过在线礼包/大转盘/兑换码获取`,
        potionId,
        remainingSec: this.getPotionRemainingSec(potionId, now),
      };
    }

    inv[potionId] = count - 1;
    const activeMap = this.save.activePotionEndsAt!;
    const baseEnd = Math.max(now, activeMap[potionId] ?? 0);
    const maxEnd = now + POTION_MAX_DURATION_SEC * 1000;
    const nextEnd = Math.min(maxEnd, baseEnd + cfg.durationSec * 1000);
    activeMap[potionId] = nextEnd;

    const remainingSec = Math.max(1, Math.ceil((nextEnd - now) / 1000));
    return {
      ok: true,
      message: `已激活 ${cfg.name}（剩余 ${Math.ceil(remainingSec / 60)} 分钟）`,
      potionId,
      remainingSec,
    };
  }

  // ============================================================================
  // 5. 8 扇区幸运大转盘
  // ============================================================================

  public getFreeSpinCooldownSec(now = Date.now()): number {
    const nextAt = this.save.freeSpinNextAt ?? 0;
    if (nextAt <= now) return 0;
    return Math.max(0, Math.ceil((nextAt - now) / 1000));
  }

  public spinWheel(
    mode: 'free' | 'ticket' | 'robux' | 'robux_10',
    now = Date.now(),
    options?: { paidRandomItemsRestricted?: boolean }
  ): WheelSpinResult {
    const isPaidRandom = mode === 'robux' || mode === 'robux_10';
    if (isPaidRandom && options?.paidRandomItemsRestricted) {
      return {
        ok: false,
        message: '当前地区受 PolicyService 限制，请使用免费冷却或开箱券抽取',
      };
    }

    if (mode === 'free') {
      const cd = this.getFreeSpinCooldownSec(now);
      if (cd > 0) {
        return {
          ok: false,
          message: `免费抽奖冷却中，还需 ${cd} 秒`,
        };
      }
      this.save.freeSpinNextAt = now + FREE_SPIN_COOLDOWN_SEC * 1000;
    } else if (mode === 'ticket') {
      const tickets = this.save.spinTickets ?? 0;
      if (tickets < 1) {
        return {
          ok: false,
          message: '开箱券不足！可通过滚球炸宠、在线礼包或兑换码获取',
        };
      }
      this.save.spinTickets = tickets - 1;
    } else if (mode === 'robux_10') {
      if (!this.economy.spendRobux(WHEEL_ROBUX_TEN_SPIN_COST)) {
        return {
          ok: false,
          message: `体验 R$ 不足（10 连开箱需要 ${WHEEL_ROBUX_TEN_SPIN_COST} R$）`,
        };
      }
      const picked: WheelSectorConfig[] = [];
      for (let i = 0; i < 10; i++) {
        picked.push(this.pickWeightedSector());
      }
      // 10 连开箱保底机制：若全部命中基础小金币，最后 1 发必保底升格为 50K+ 暴富大奖
      if (picked.every((s) => s.id === 'ws_coins_small')) {
        const jackpot =
          WHEEL_SECTORS_CONFIG.find((s) => s.id === 'ws_coins_jackpot') ??
          WHEEL_SECTORS_CONFIG[6]!;
        picked[9] = jackpot;
      }

      const batchResults = picked.map((sector) => {
        const rewardSummary = this.grantWheelSectorReward(sector);
        return {
          sectorIndex: sector.index,
          sectorId: sector.id,
          shortLabel: sector.shortLabel,
          rewardSummary,
          isGrandPrize: Boolean(sector.isGrandPrize),
        };
      });

      let bestSector = picked[0]!;
      let bestSummary = batchResults[0]!.rewardSummary;
      for (let i = 1; i < picked.length; i++) {
        const cand = picked[i]!;
        const candRank = cand.isGrandPrize ? 0 : cand.id === 'ws_coins_jackpot' ? 1 : 2;
        const bestRank = bestSector.isGrandPrize ? 0 : bestSector.id === 'ws_coins_jackpot' ? 1 : 2;
        if (candRank < bestRank || (candRank === bestRank && cand.weight < bestSector.weight)) {
          bestSector = cand;
          bestSummary = batchResults[i]!.rewardSummary;
        }
      }

      return {
        ok: true,
        sectorIndex: bestSector.index,
        sectorId: bestSector.id,
        rewardSummary: bestSummary,
        message: `10 连开箱完成! 最高斩获【${bestSector.shortLabel}】：${bestSummary}`,
        isGrandPrize: batchResults.some((r) => r.isGrandPrize),
        batchResults,
      };
    } else {
      if (!this.economy.spendRobux(WHEEL_ROBUX_SPIN_COST)) {
        return {
          ok: false,
          message: `体验 R$ 不足（需要 ${WHEEL_ROBUX_SPIN_COST} R$）`,
        };
      }
    }

    const sector = this.pickWeightedSector();
    const rewardSummary = this.grantWheelSectorReward(sector);

    return {
      ok: true,
      sectorIndex: sector.index,
      sectorId: sector.id,
      rewardSummary,
      message: `恭喜开出【${sector.shortLabel}】：${rewardSummary}`,
      isGrandPrize: Boolean(sector.isGrandPrize),
    };
  }

  private pickWeightedSector(): WheelSectorConfig {
    let totalWeight = 0;
    for (const s of WHEEL_SECTORS_CONFIG) {
      totalWeight += Math.max(0, s.weight);
    }
    const roll = this.rng() * totalWeight;
    let acc = 0;
    for (const s of WHEEL_SECTORS_CONFIG) {
      acc += Math.max(0, s.weight);
      if (roll < acc) return s;
    }
    return WHEEL_SECTORS_CONFIG[WHEEL_SECTORS_CONFIG.length - 1]!;
  }

  private grantWheelSectorReward(sector: WheelSectorConfig): string {
    const playableWorld: PlayableWorldId =
      this.save.currentWorld === 'plaza' ? 'w1' : this.save.currentWorld;
    const worldMult = WORLDS_CONFIG[playableWorld].economyTierMultiplier;

    switch (sector.rewardType) {
      case 'coins': {
        const coins = this.economy.addCoins((sector.coinsBase ?? 1000) * worldMult);
        return `+${coins.toLocaleString()} Coins`;
      }
      case 'robux_tickets': {
        const robux = this.economy.grantRobuxTickets(sector.robuxAmount ?? 25);
        return `+${robux} 体验 R$`;
      }
      case 'spin_tickets': {
        const tickets = Math.max(1, Math.floor(sector.spinTickets ?? 1));
        this.save.spinTickets = (this.save.spinTickets ?? 0) + tickets;
        return `+${tickets} 张幸运转盘券`;
      }
      case 'potion': {
        const pid = sector.potionId ?? 'coins_2x';
        const cnt = Math.max(1, Math.floor(sector.potionCount ?? 1));
        this.save.potionInventory![pid] = (this.save.potionInventory![pid] ?? 0) + cnt;
        return `${POTIONS_CONFIG[pid].name} x${cnt}`;
      }
      case 'species': {
        let spId = sector.speciesId ?? 'w1_golden_reindeer';
        const candidateSp = getPetSpecies(spId);
        // V6.6 铁律：转盘/L-3 宝箱绝不产出尚未通过赛道探索解锁的 40 核心图鉴物种
        if (!candidateSp.isSpecial && !this.save.discoveredSpeciesIds.includes(spId)) {
          spId = 'w1_golden_reindeer';
        }
        const mut: MutationType = sector.speciesMutation ?? 'aurora';
        const res = this.pets.addPet(spId, mut);
        this.maybeRecordPetDiscovery(spId, mut, res.isNewDiscovery);
        const sp = getPetSpecies(spId);
        return `极光神兽【${sp.displayName}】`;
      }
    }
  }

  // ============================================================================
  // 6. 6 枚节日兑换码
  // ============================================================================

  public redeemCode(rawCode: string): CodeRedeemResult {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) {
      return { ok: false, message: '请输入兑换码' };
    }

    const cfg = REDEEM_CODE_MAP[normalized];
    if (!cfg) {
      return { ok: false, message: `兑换码「${normalized}」无效` };
    }

    const redeemed = this.save.redeemedCodes!;
    if (redeemed.includes(normalized)) {
      return { ok: false, message: `兑换码「${normalized}」已领取，不可重复兑换` };
    }

    redeemed.push(normalized);

    if (cfg.coins && cfg.coins > 0) {
      this.economy.addCoins(cfg.coins);
    }
    if (cfg.robuxTickets && cfg.robuxTickets > 0) {
      this.economy.grantRobuxTickets(cfg.robuxTickets);
    }
    if (cfg.spinTickets && cfg.spinTickets > 0) {
      this.save.spinTickets = (this.save.spinTickets ?? 0) + Math.floor(cfg.spinTickets);
    }
    if (Array.isArray(cfg.potionIds)) {
      for (const pid of cfg.potionIds) {
        this.save.potionInventory![pid] = (this.save.potionInventory![pid] ?? 0) + 1;
      }
    }
    if (cfg.feastExp && cfg.feastExp > 0) {
      this.pets.grantFeastMeal(cfg.feastExp);
    }
    if (cfg.speciesId) {
      const mut: MutationType = cfg.speciesMutation ?? 'normal';
      const addRes = this.pets.addPet(cfg.speciesId, mut);
      this.maybeRecordPetDiscovery(cfg.speciesId, mut, addRes.isNewDiscovery);
    }

    return {
      ok: true,
      message: `兑换成功：【${cfg.label}】`,
      rewardSummary: cfg.rewardSummary,
    };
  }

  // ============================================================================
  // 6.5 跨级蹭车限时试用神龙（绝对不写入 save.pets 或 discoveredSpeciesIds）
  // ============================================================================

  public grantTrialPet(
    speciesId: string,
    mutation: MutationType,
    sourceWorldId: PlayableWorldId,
    hostName: string,
    durationSec = 600,
    nowMs = Date.now()
  ): TrialPetState {
    const validSpeciesId = PET_SPECIES_MAP[speciesId] ? speciesId : getPetSpecies(speciesId).id;
    const validMutation: MutationType = MUTATION_CONFIGS[mutation] ? mutation : 'normal';
    const validSourceWorldId: PlayableWorldId =
      sourceWorldId === 'w1' ||
      sourceWorldId === 'w2' ||
      sourceWorldId === 'w3' ||
      sourceWorldId === 'w4'
        ? sourceWorldId
        : 'w1';
    const cleanHost =
      typeof hostName === 'string' && hostName.trim().length > 0
        ? hostName.trim().slice(0, 24)
        : 'Host';
    const safeDuration = Number.isFinite(durationSec) ? Math.max(0, durationSec) : 600;

    const state: TrialPetState = {
      speciesId: validSpeciesId,
      mutation: validMutation,
      sourceWorldId: validSourceWorldId,
      hostName: cleanHost,
      expiresAt: nowMs + Math.round(safeDuration * 1000),
    };
    this.save.trialPet = state;
    return { ...state };
  }

  public getActiveTrialPet(nowMs = Date.now()): TrialPetState | null {
    const tp = this.save.trialPet;
    if (!tp) return null;
    if (
      !tp.speciesId ||
      !PET_SPECIES_MAP[tp.speciesId] ||
      !Number.isFinite(tp.expiresAt) ||
      tp.expiresAt <= nowMs
    ) {
      this.save.trialPet = null;
      return null;
    }
    return { ...tp };
  }

  public getTrialPetRemainingSec(nowMs = Date.now()): number {
    const active = this.getActiveTrialPet(nowMs);
    if (!active) return 0;
    return Math.max(0, Math.ceil((active.expiresAt - nowMs) / 1000));
  }

  // ============================================================================
  // 6.6 V4 先爽后买限时体验券生命周期 (portable_beam / super_magnet)
  // ============================================================================

  public grantTrialVoucher(id: TrialVoucherId, durationSec: number, now = Date.now()): number {
    if (!this.save.activeTrialVouchers || typeof this.save.activeTrialVouchers !== 'object') {
      this.save.activeTrialVouchers = {};
    }
    const safeDuration = Number.isFinite(durationSec) ? Math.max(0, durationSec) : 0;
    if (safeDuration <= 0) {
      delete this.save.activeTrialVouchers[id];
      return 0;
    }
    const currentEnd = this.save.activeTrialVouchers[id] ?? 0;
    const baseEnd = Number.isFinite(currentEnd) ? Math.max(now, currentEnd) : now;
    const nextEnd = baseEnd + Math.round(safeDuration * 1000);
    this.save.activeTrialVouchers[id] = nextEnd;
    return Math.max(0, Math.ceil((nextEnd - now) / 1000));
  }

  public getTrialVoucherRemainingSec(id: TrialVoucherId, now = Date.now()): number {
    const map = this.save.activeTrialVouchers;
    if (!map) return 0;
    const endAt = map[id];
    if (typeof endAt !== 'number' || !Number.isFinite(endAt) || endAt <= now) {
      if (endAt !== undefined) {
        delete map[id];
      }
      return 0;
    }
    return Math.max(0, Math.ceil((endAt - now) / 1000));
  }

  public getAllTrialVouchersRemainingSec(now = Date.now()): Record<TrialVoucherId, number> {
    return {
      portable_beam: this.getTrialVoucherRemainingSec('portable_beam', now),
      super_magnet: this.getTrialVoucherRemainingSec('super_magnet', now),
    };
  }

  // ============================================================================
  // 7. 高光发现贴纸事件 & LiveOpsSnapshot 汇总
  // ============================================================================

  public maybeRecordPetDiscovery(
    speciesId: string,
    mutation: MutationType,
    isNewCodex: boolean
  ): DiscoveryHighlightEvent | undefined {
    const sp = getPetSpecies(speciesId);
    const isHighTier =
      sp.rarity === 'epic' || sp.rarity === 'legendary' || sp.rarity === 'mythic';
    const isRareMut = mutation === 'aurora' || mutation === 'mega_rgb';

    if (!isNewCodex && !isHighTier && !isRareMut) {
      return undefined;
    }

    discoveryCounter += 1;
    const evt: DiscoveryHighlightEvent = {
      id: `disc_${discoveryCounter}`,
      speciesId,
      displayName: sp.displayName,
      rarity: sp.rarity,
      mutation,
      isNewCodex,
      timestamp: Date.now(),
    };
    this.lastDiscovery = evt;
    return evt;
  }

  public dismissDiscovery(): void {
    this.lastDiscovery = undefined;
  }

  public getLastDiscovery(): DiscoveryHighlightEvent | undefined {
    return this.lastDiscovery;
  }

  public getSnapshot(
    continentProgressPct: number,
    continentRadar: ContinentRadarNeighbor[],
    now = Date.now()
  ): LiveOpsSnapshot {
    const claimablePlaytimeCount = this.getClaimablePlaytimeCount();
    const spinTickets = this.save.spinTickets ?? 0;
    const freeSpinCooldownSec = this.getFreeSpinCooldownSec(now);
    const totalNotificationCount =
      claimablePlaytimeCount + (freeSpinCooldownSec === 0 ? 1 : 0) + (spinTickets > 0 ? 1 : 0);

    return {
      playtimeSeconds: Math.floor(this.save.playtimeSeconds ?? 0),
      claimedPlaytimeIds: [...(this.save.claimedPlaytimeIds ?? [])],
      claimablePlaytimeCount,
      spinTickets,
      freeSpinCooldownSec,
      potionInventory: {
        coins_2x: this.save.potionInventory?.coins_2x ?? 0,
        luck_2x: this.save.potionInventory?.luck_2x ?? 0,
        growth_2x: this.save.potionInventory?.growth_2x ?? 0,
      },
      activePotions: {
        coins_2x: this.getPotionRemainingSec('coins_2x', now),
        luck_2x: this.getPotionRemainingSec('luck_2x', now),
        growth_2x: this.getPotionRemainingSec('growth_2x', now),
      },
      redeemedCodes: [...(this.save.redeemedCodes ?? [])],
      continentProgressPct: Math.max(0, Math.min(100, Math.round(continentProgressPct))),
      totalNotificationCount,
      continentRadar,
      lastDiscovery: this.lastDiscovery,
      paidRandomItemsRestricted: Boolean(this.save.settings?.paidRandomItemsRestricted),
    };
  }
}
