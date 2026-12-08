import type {
  MutationType,
  OwnedPet,
  PlayableWorldId,
  PlayerSaveData,
  RarityTier,
  SizeTier,
  StarLevel,
} from '../shared/types';
import { ensureRound1SaveFields } from './_saveCompat';
import {
  CORE_CODEX_SPECIES,
  getPetSpecies,
  MUTATION_CONFIGS,
  rollMutation,
} from '../config/pets';
import { PASS_CONFIGS } from '../config/shop';
import {
  FEED_PET_CONFIG,
  getFeedCostCoins,
  getSizeTierForExp,
} from '../config/upgrades';
import { WORLDS_CONFIG } from '../config/worlds';
import { EconomyManager } from './EconomyManager';

export interface AddPetResult {
  pet: OwnedPet | null;
  isNewDiscovery: boolean;
  autoEquipped: boolean;
  mergedCount: number;
  meltedCount: number;
  meltExpGained: number;
  meltCoinsGained: number;
}

export interface MergeResult {
  upgradedPet: OwnedPet;
  consumedUids: string[];
  oldStar: StarLevel;
  newStar: StarLevel;
  jumpedTwoStars: boolean;
  unlockedMaxStarCodex: boolean;
}

export interface BatchMergeResult {
  totalMerges: number;
  jumpCrits: number;
  newlyMaxedSpecies: string[];
  results: MergeResult[];
}

export interface FeedPetResult {
  success: boolean;
  cost: number;
  oldTier: SizeTier;
  newTier: SizeTier;
  evolved: boolean;
  reason?: 'not_found' | 'max_size_reached' | 'insufficient_coins';
}

export interface MeltResult {
  success: boolean;
  expGained: number;
  coinsGained: number;
  recipientUid: string | null;
  reason?: 'not_found' | 'is_equipped' | 'last_pet';
}

export interface CaptureBatchSummary {
  addedCount: number;
  newDiscoveries: string[];
  autoEquippedCount: number;
  mergedCount: number;
  jumpCrits: number;
  meltedCount: number;
  meltExpGained: number;
  meltCoinsGained: number;
  newlyMaxedSpecies: string[];
}

const RARITY_RANK: Record<RarityTier, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
  mythic: 5,
};

let uidCounter = 1;
function generatePetUid(): string {
  uidCounter += 1;
  return `pet_${Date.now().toString(36)}_${uidCounter.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

/**
 * 宠物与防爆仓漏斗系统：
 * 1. 捕获入库与图鉴解锁
 * 2. 三层全自动防爆仓漏斗：
 *    ① 自动换强上展台 + 手动调 C 位 / 上下阵
 *    ② 自动/批量 3 合 1 升星（支持 Pass D 15% 跳星暴击 + 3★ 满星图鉴永久 +5%）
 *    ③ 免费 Auto-Melt 勾选与 100 格上限绝对兜底熔炼成主力经验与金币
 * 3. 花金币喂胖进化（S -> L -> XL -> Mega -> Titan）
 */
export class PetManager {
  private readonly save: PlayerSaveData;
  private readonly economy: EconomyManager;
  private rng: () => number;

  constructor(save: PlayerSaveData, economy: EconomyManager, rng: () => number = Math.random) {
    this.save = save;
    this.economy = economy;
    this.rng = rng;
    ensureRound1SaveFields(this.save);
  }

  public getBestPetSummary(): {
    speciesId: string;
    mutation: MutationType;
    sizeTier: SizeTier;
  } | null {
    const best = this.getStrongestPet(true) ?? this.getStrongestPet(false);
    if (!best) return null;
    return {
      speciesId: best.speciesId,
      mutation: best.mutation,
      sizeTier: best.sizeTier,
    };
  }

  public unlockAllWorldsForPreview(): PlayableWorldId[] {
    return this.economy.unlockAllWorldsForPreview();
  }

  public setRng(rng: () => number): void {
    this.rng = rng;
  }

  public hasPassD(): boolean {
    return this.economy.hasPass('pass_d');
  }

  public isLuckPotionActive(now = Date.now()): boolean {
    return (this.save.activePotionEndsAt?.luck_2x ?? 0) > now;
  }

  public getEffectiveMutationLuckMultiplier(isAuroraParty = false, now = Date.now()): number {
    return (this.hasPassD() ? 2 : 1) * (isAuroraParty ? 2 : 1) * (this.isLuckPotionActive(now) ? 2 : 1);
  }

  /**
   * 抽取野生变异（受 Pass D 2x × 全服极光派对 2x × 2x 幸运药水叠加）
   */
  public rollWildMutation(isAuroraParty = false, extraLuckMult = 1): MutationType {
    const luckMult = this.getEffectiveMutationLuckMultiplier(isAuroraParty) * Math.max(1, extraLuckMult);
    return rollMutation(luckMult, this.rng);
  }

  public getPetPower(pet: OwnedPet): number {
    return this.economy.getPetCoinsPerSec(pet);
  }

  public getPetByUid(uid: string): OwnedPet | undefined {
    return this.save.pets.find((p) => p.uid === uid);
  }

  public getEquippedPets(): OwnedPet[] {
    return this.save.pets
      .filter((p) => p.isEquipped)
      .sort((a, b) => (a.equipSlotIndex ?? 999) - (b.equipSlotIndex ?? 999));
  }

  public getStrongestPet(equippedOnly = false): OwnedPet | undefined {
    const pool = equippedOnly ? this.getEquippedPets() : this.save.pets;
    if (pool.length === 0) return undefined;
    let best = pool[0]!;
    let bestPower = this.getPetPower(best);
    for (let i = 1; i < pool.length; i++) {
      const candidate = pool[i]!;
      const power = this.getPetPower(candidate);
      if (power > bestPower) {
        best = candidate;
        bestPower = power;
      }
    }
    return best;
  }

  // ============================================================================
  // 捕获入库与图鉴记录
  // ============================================================================

  public addPet(
    speciesId: string,
    mutation: MutationType = 'normal',
    options?: { skipAutoFunnel?: boolean }
  ): AddPetResult {
    const isNewDiscovery = !this.save.discoveredSpeciesIds.includes(speciesId);
    if (isNewDiscovery) {
      this.save.discoveredSpeciesIds.push(speciesId);
    }

    const newPet: OwnedPet = {
      uid: generatePetUid(),
      speciesId,
      mutation,
      star: 0,
      sizeTier: 'S',
      feedExp: 0,
      isEquipped: false,
      equipSlotIndex: null,
      obtainedAt: Date.now(),
    };
    this.save.pets.push(newPet);

    if (options?.skipAutoFunnel) {
      return {
        pet: newPet,
        isNewDiscovery,
        autoEquipped: false,
        mergedCount: 0,
        meltedCount: 0,
        meltExpGained: 0,
        meltCoinsGained: 0,
      };
    }

    const funnel = this.runAutoFunnelForCandidate(newPet);
    const stillExists = this.getPetByUid(newPet.uid) ?? null;

    return {
      pet: stillExists,
      isNewDiscovery,
      autoEquipped: funnel.autoEquipped,
      mergedCount: funnel.mergedCount,
      meltedCount: funnel.meltedCount,
      meltExpGained: funnel.meltExpGained,
      meltCoinsGained: funnel.meltCoinsGained,
    };
  }

  /**
   * 批量结算滚球带回基地的宠物列表
   */
  public capturePetsFromBall(
    capturedList: Array<{ speciesId: string; mutation: MutationType }>
  ): CaptureBatchSummary {
    const summary: CaptureBatchSummary = {
      addedCount: capturedList.length,
      newDiscoveries: [],
      autoEquippedCount: 0,
      mergedCount: 0,
      jumpCrits: 0,
      meltedCount: 0,
      meltExpGained: 0,
      meltCoinsGained: 0,
      newlyMaxedSpecies: [],
    };

    for (const item of capturedList) {
      const isNew = !this.save.discoveredSpeciesIds.includes(item.speciesId);
      if (isNew) {
        this.save.discoveredSpeciesIds.push(item.speciesId);
        summary.newDiscoveries.push(item.speciesId);
      }

      const pet: OwnedPet = {
        uid: generatePetUid(),
        speciesId: item.speciesId,
        mutation: item.mutation,
        star: 0,
        sizeTier: 'S',
        feedExp: 0,
        isEquipped: false,
        equipSlotIndex: null,
        obtainedAt: Date.now(),
      };
      this.save.pets.push(pet);

      if (this.tryAutoEquipIfStronger(pet)) {
        summary.autoEquippedCount += 1;
      }
    }

    const funnel = this.enforceThreeLayerFunnel();
    summary.mergedCount += funnel.mergedCount;
    summary.jumpCrits += funnel.jumpCrits;
    summary.meltedCount += funnel.meltedCount;
    summary.meltExpGained += funnel.meltExpGained;
    summary.meltCoinsGained += funnel.meltCoinsGained;
    summary.newlyMaxedSpecies.push(...funnel.newlyMaxedSpecies);

    return summary;
  }

  // ============================================================================
  // 层 ①：自动换强上阵 + 手动调 C 位 / 装备
  // ============================================================================

  /**
   * 若存在空槽位，或候选宠战力强于当前最弱上阵宠，则自动替换上阵
   */
  public tryAutoEquipIfStronger(candidate: OwnedPet): boolean {
    if (candidate.isEquipped) return false;
    const maxSlots = this.economy.getMaxEquipSlots();
    const equipped = this.getEquippedPets();

    if (equipped.length < maxSlots) {
      const usedSlots = new Set(equipped.map((p) => p.equipSlotIndex));
      let freeSlot = 0;
      while (usedSlots.has(freeSlot) && freeSlot < maxSlots) {
        freeSlot += 1;
      }
      candidate.isEquipped = true;
      candidate.equipSlotIndex = freeSlot;
      return true;
    }

    if (equipped.length === 0) return false;

    let weakest = equipped[0]!;
    let weakestPower = this.getPetPower(weakest);
    for (let i = 1; i < equipped.length; i++) {
      const p = equipped[i]!;
      const pw = this.getPetPower(p);
      if (pw < weakestPower) {
        weakest = p;
        weakestPower = pw;
      }
    }

    if (this.getPetPower(candidate) > weakestPower) {
      const slot = weakest.equipSlotIndex ?? 0;
      weakest.isEquipped = false;
      weakest.equipSlotIndex = null;
      candidate.isEquipped = true;
      candidate.equipSlotIndex = slot;
      return true;
    }

    return false;
  }

  /**
   * 一键按战力最强自动重排上阵阵容
   */
  public autoEquipBest(): number {
    const maxSlots = this.economy.getMaxEquipSlots();
    const sorted = [...this.save.pets].sort((a, b) => {
      const diff = this.getPetPower(b) - this.getPetPower(a);
      if (diff !== 0) return diff;
      if (b.star !== a.star) return b.star - a.star;
      return b.feedExp - a.feedExp;
    });

    for (const p of this.save.pets) {
      p.isEquipped = false;
      p.equipSlotIndex = null;
    }

    let equippedCount = 0;
    for (let i = 0; i < sorted.length && i < maxSlots; i++) {
      const pet = sorted[i]!;
      pet.isEquipped = true;
      pet.equipSlotIndex = i;
      equippedCount += 1;
    }
    return equippedCount;
  }

  /**
   * 手动上阵或调换至指定槽位（默认 targetSlotIndex = 0 即 C 位）
   */
  public equipPet(petUid: string, targetSlotIndex?: number): boolean {
    const pet = this.getPetByUid(petUid);
    if (!pet) return false;
    const maxSlots = this.economy.getMaxEquipSlots();

    if (targetSlotIndex !== undefined) {
      if (targetSlotIndex < 0 || targetSlotIndex >= maxSlots) return false;
      const occupant = this.save.pets.find(
        (p) => p.isEquipped && p.equipSlotIndex === targetSlotIndex && p.uid !== pet.uid
      );
      if (occupant) {
        if (pet.isEquipped && pet.equipSlotIndex !== null) {
          // 两只已上阵宠物互换位置（调 C 位）
          occupant.equipSlotIndex = pet.equipSlotIndex;
        } else {
          occupant.isEquipped = false;
          occupant.equipSlotIndex = null;
        }
      }
      pet.isEquipped = true;
      pet.equipSlotIndex = targetSlotIndex;
      return true;
    }

    if (pet.isEquipped) return true;

    const equipped = this.getEquippedPets();
    if (equipped.length < maxSlots) {
      const used = new Set(equipped.map((p) => p.equipSlotIndex));
      let slot = 0;
      while (used.has(slot) && slot < maxSlots) slot += 1;
      pet.isEquipped = true;
      pet.equipSlotIndex = slot;
      return true;
    }

    // 满槽时替换最弱上阵宠
    let weakest = equipped[0]!;
    for (const e of equipped) {
      if (this.getPetPower(e) < this.getPetPower(weakest)) {
        weakest = e;
      }
    }
    const slot = weakest.equipSlotIndex ?? 0;
    weakest.isEquipped = false;
    weakest.equipSlotIndex = null;
    pet.isEquipped = true;
    pet.equipSlotIndex = slot;
    return true;
  }

  public setCenterSlot(petUid: string): boolean {
    return this.equipPet(petUid, 0);
  }

  public unequipPet(petUid: string): boolean {
    const pet = this.getPetByUid(petUid);
    if (!pet || !pet.isEquipped) return false;
    pet.isEquipped = false;
    pet.equipSlotIndex = null;
    return true;
  }

  // ============================================================================
  // 层 ②：3 合 1 升星（支持 Pass D 15% 跳星暴击 & 3★ 满星图鉴 +5%）
  // ============================================================================

  public getMergeableGroups(): Array<{
    speciesId: string;
    mutation: MutationType;
    star: StarLevel;
    count: number;
  }> {
    const buckets = new Map<
      string,
      { speciesId: string; mutation: MutationType; star: StarLevel; count: number }
    >();

    for (const pet of this.save.pets) {
      if (pet.star >= 3) continue;
      const key = `${pet.speciesId}__${pet.mutation}__${pet.star}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        buckets.set(key, {
          speciesId: pet.speciesId,
          mutation: pet.mutation,
          star: pet.star,
          count: 1,
        });
      }
    }

    const result: Array<{
      speciesId: string;
      mutation: MutationType;
      star: StarLevel;
      count: number;
    }> = [];
    for (const item of buckets.values()) {
      if (item.count >= 3) {
        result.push(item);
      }
    }
    return result;
  }

  public mergeThreeToOne(
    speciesId: string,
    mutation: MutationType,
    star: StarLevel
  ): MergeResult | null {
    if (star >= 3) return null;

    const candidates = this.save.pets
      .filter((p) => p.speciesId === speciesId && p.mutation === mutation && p.star === star)
      .sort((a, b) => {
        // 优先保留已上阵和高喂胖经验的主体，优先消耗未上阵的低经验胚子
        if (a.isEquipped !== b.isEquipped) return a.isEquipped ? -1 : 1;
        return b.feedExp - a.feedExp;
      });

    if (candidates.length < 3) return null;

    const keeper = candidates[0]!;
    const fodder1 = candidates[1]!;
    const fodder2 = candidates[2]!;
    const consumedUids = [fodder1.uid, fodder2.uid];

    // 继承 3 只中的最高喂胖经验，避免玩家喂食资产损失
    const maxExp = Math.max(keeper.feedExp, fodder1.feedExp, fodder2.feedExp);
    keeper.feedExp = maxExp;
    keeper.sizeTier = getSizeTierForExp(keeper.feedExp, this.hasPassD());

    // Pass D 15% 跳星暴击：直接 +2 星（封顶 3★）
    const jumpChance = this.hasPassD()
      ? PASS_CONFIGS.pass_d.effects.mergeJumpStarChance ?? 0.15
      : 0;
    const jumpedTwoStars = star < 2 && jumpChance > 0 && this.rng() < jumpChance;
    const oldStar = keeper.star;
    const newStar = Math.min(3, star + (jumpedTwoStars ? 2 : 1)) as StarLevel;
    keeper.star = newStar;

    // 移除 2 只素材宠
    this.save.pets = this.save.pets.filter((p) => p.uid !== fodder1.uid && p.uid !== fodder2.uid);

    // 3★ 满星图鉴永久全球 +5%
    let unlockedMaxStarCodex = false;
    if (newStar === 3 && !this.save.maxStarSpeciesIds.includes(speciesId)) {
      this.save.maxStarSpeciesIds.push(speciesId);
      unlockedMaxStarCodex = true;
    }

    // 升星后战力暴涨，触发自动换强上阵检查
    this.tryAutoEquipIfStronger(keeper);

    return {
      upgradedPet: keeper,
      consumedUids,
      oldStar,
      newStar,
      jumpedTwoStars,
      unlockedMaxStarCodex,
    };
  }

  public batchMergeAll(): BatchMergeResult {
    const results: MergeResult[] = [];
    let jumpCrits = 0;
    const newlyMaxedSpecies: string[] = [];

    let safetyIter = 0;
    while (safetyIter < 500) {
      safetyIter += 1;
      const groups = this.getMergeableGroups();
      if (groups.length === 0) break;

      let mergedInPass = false;
      for (const grp of groups) {
        const res = this.mergeThreeToOne(grp.speciesId, grp.mutation, grp.star);
        if (res) {
          results.push(res);
          mergedInPass = true;
          if (res.jumpedTwoStars) jumpCrits += 1;
          if (res.unlockedMaxStarCodex) newlyMaxedSpecies.push(res.upgradedPet.speciesId);
        }
      }
      if (!mergedInPass) break;
    }

    return {
      totalMerges: results.length,
      jumpCrits,
      newlyMaxedSpecies,
      results,
    };
  }

  // ============================================================================
  // 层 ③：Auto-Melt 熔炼 & 100 格绝对防爆仓兜底
  // ============================================================================

  public toggleAutoMelt(): boolean {
    this.save.autoMeltEnabled = !this.save.autoMeltEnabled;
    if (this.save.autoMeltEnabled) {
      this.enforceThreeLayerFunnel();
    }
    return this.save.autoMeltEnabled;
  }

  public meltPet(petUid: string): MeltResult {
    const index = this.save.pets.findIndex((p) => p.uid === petUid);
    if (index === -1) {
      return {
        success: false,
        expGained: 0,
        coinsGained: 0,
        recipientUid: null,
        reason: 'not_found',
      };
    }

    const victim = this.save.pets[index]!;
    if (victim.isEquipped) {
      return {
        success: false,
        expGained: 0,
        coinsGained: 0,
        recipientUid: null,
        reason: 'is_equipped',
      };
    }

    if (this.save.pets.length <= 1) {
      return {
        success: false,
        expGained: 0,
        coinsGained: 0,
        recipientUid: null,
        reason: 'last_pet',
      };
    }

    return this.executeMeltAtIndex(index);
  }

  private executeMeltAtIndex(index: number): MeltResult {
    const victim = this.save.pets[index]!;
    const species = getPetSpecies(victim.speciesId);
    const worldTierMult = WORLDS_CONFIG[species.worldId]?.economyTierMultiplier ?? 1;

    this.save.pets.splice(index, 1);

    const expGained = FEED_PET_CONFIG.autoMeltExpPerPet;
    const coinsGained = Math.round(FEED_PET_CONFIG.autoMeltCoinsBase * worldTierMult);

    this.economy.addCoins(coinsGained);

    // 经验灌注给当前最强的主力出战宠（若无上阵则灌给最强库存宠）
    const recipient = this.getStrongestPet(true) ?? this.getStrongestPet(false);
    if (recipient) {
      recipient.feedExp += expGained;
      recipient.sizeTier = getSizeTierForExp(recipient.feedExp, this.hasPassD());
    }

    return {
      success: true,
      expGained,
      coinsGained,
      recipientUid: recipient?.uid ?? null,
    };
  }

  private runAutoFunnelForCandidate(candidate: OwnedPet): {
    autoEquipped: boolean;
    mergedCount: number;
    meltedCount: number;
    meltExpGained: number;
    meltCoinsGained: number;
  } {
    const autoEquipped = this.tryAutoEquipIfStronger(candidate);
    const summary = this.enforceThreeLayerFunnel();
    return {
      autoEquipped,
      mergedCount: summary.mergedCount,
      meltedCount: summary.meltedCount,
      meltExpGained: summary.meltExpGained,
      meltCoinsGained: summary.meltCoinsGained,
    };
  }

  /**
   * 执行完整三层防爆仓漏斗：
   * 1) 确保最强阵容上阵
   * 2) 当开启 Auto-Melt、拥有 Pass C 或接近/超过 100 格上限时，先执行 3 合 1 升星避免浪费高星胚子
   * 3) 若开启 Auto-Melt（保留少量合星余量后）或超出 100 格硬上限，自动熔炼最弱未上阵宠
   */
  public enforceThreeLayerFunnel(): {
    mergedCount: number;
    jumpCrits: number;
    meltedCount: number;
    meltExpGained: number;
    meltCoinsGained: number;
    newlyMaxedSpecies: string[];
  } {
    const cap = FEED_PET_CONFIG.maxInventoryCapacity;
    let mergedCount = 0;
    let jumpCrits = 0;
    let meltedCount = 0;
    let meltExpGained = 0;
    let meltCoinsGained = 0;
    const newlyMaxedSpecies: string[] = [];

    // 层 ①：若有空槽或更强宠，优先换强
    this.ensureBestEquipped();

    // 层 ②：开启 Auto-Melt 或接近容量警戒线（>= 85 格）时自动 3 合 1
    if (this.save.autoMeltEnabled || this.save.pets.length >= Math.floor(cap * 0.85)) {
      const mergeRes = this.batchMergeAll();
      mergedCount += mergeRes.totalMerges;
      jumpCrits += mergeRes.jumpCrits;
      newlyMaxedSpecies.push(...mergeRes.newlyMaxedSpecies);
      if (mergeRes.totalMerges > 0) {
        this.ensureBestEquipped();
      }
    }

    // 层 ③：当开启 Auto-Melt 时，将超出安全缓冲区（maxEquipSlots + 12）且符合稀有度过滤的最弱未上阵宠自动熔炼
    const maxSlots = this.economy.getMaxEquipSlots();
    const autoMeltTargetCap = Math.min(cap, maxSlots + 12);
    const maxMeltRarity = this.save.settings.autoMeltMaxRarity;

    if (this.save.autoMeltEnabled) {
      while (this.save.pets.length > autoMeltTargetCap) {
        const victimIdx = this.findWeakestUnequippedIndex(maxMeltRarity);
        if (victimIdx === -1) break;
        const meltRes = this.executeMeltAtIndex(victimIdx);
        if (!meltRes.success) break;
        meltedCount += 1;
        meltExpGained += meltRes.expGained;
        meltCoinsGained += meltRes.coinsGained;
      }
    }

    // 绝对兜底：无论是否勾选 Auto-Melt，严禁超过 maxInventoryCapacity (100)
    while (this.save.pets.length > cap) {
      const preMerge = this.batchMergeAll();
      if (preMerge.totalMerges > 0) {
        mergedCount += preMerge.totalMerges;
        jumpCrits += preMerge.jumpCrits;
        newlyMaxedSpecies.push(...preMerge.newlyMaxedSpecies);
        this.ensureBestEquipped();
        if (this.save.pets.length <= cap) break;
      }
      // 优先熔炼受稀有度上限约束的胚子；若全部超出仍触及 100 格硬上限则强行熔炼最弱胚子防爆仓
      let victimIdx = this.findWeakestUnequippedIndex(maxMeltRarity);
      if (victimIdx === -1) {
        victimIdx = this.findWeakestUnequippedIndex();
      }
      if (victimIdx === -1) break;
      const meltRes = this.executeMeltAtIndex(victimIdx);
      if (!meltRes.success) break;
      meltedCount += 1;
      meltExpGained += meltRes.expGained;
      meltCoinsGained += meltRes.coinsGained;
    }

    return {
      mergedCount,
      jumpCrits,
      meltedCount,
      meltExpGained,
      meltCoinsGained,
      newlyMaxedSpecies,
    };
  }

  private ensureBestEquipped(): void {
    const maxSlots = this.economy.getMaxEquipSlots();
    const equipped = this.getEquippedPets();

    // 若有空位先补齐最强未上阵宠
    if (equipped.length < maxSlots && this.save.pets.length > equipped.length) {
      const unequipped = this.save.pets
        .filter((p) => !p.isEquipped)
        .sort((a, b) => this.getPetPower(b) - this.getPetPower(a));
      for (const pet of unequipped) {
        if (this.getEquippedPets().length >= maxSlots) break;
        this.tryAutoEquipIfStronger(pet);
      }
    }

    // 再检查是否有未上阵宠强于最弱上阵宠
    let safety = 0;
    while (safety < maxSlots) {
      safety += 1;
      const strongestUnequipped = this.save.pets
        .filter((p) => !p.isEquipped)
        .sort((a, b) => this.getPetPower(b) - this.getPetPower(a))[0];
      if (!strongestUnequipped) break;
      if (!this.tryAutoEquipIfStronger(strongestUnequipped)) break;
    }
  }

  private findWeakestUnequippedIndex(maxRarity?: RarityTier): number {
    let weakestIdx = -1;
    let weakestScore = Infinity;
    const maxRank = maxRarity ? RARITY_RANK[maxRarity] : Infinity;

    for (let i = 0; i < this.save.pets.length; i++) {
      const pet = this.save.pets[i]!;
      if (pet.isEquipped) continue;

      const sp = getPetSpecies(pet.speciesId);
      if (RARITY_RANK[sp.rarity] > maxRank) continue;

      // 尽量保护限定宠与已喂胖/高星宠，优先熔炼 0★ 低战力普通胚子
      const specialPenalty = sp.isSpecial ? 1e9 : 0;
      const score = this.getPetPower(pet) + pet.star * 1e5 + pet.feedExp * 10 + specialPenalty;
      if (score < weakestScore) {
        weakestScore = score;
        weakestIdx = i;
      }
    }
    return weakestIdx;
  }

  // ============================================================================
  // 喂胖进化（S -> L -> XL -> Mega -> Titan）
  // ============================================================================

  public getFeedCost(petUid: string): number {
    const pet = this.getPetByUid(petUid);
    if (!pet) return Infinity;
    return getFeedCostCoins(pet);
  }

  public feedPet(petUid: string): FeedPetResult {
    const pet = this.getPetByUid(petUid);
    if (!pet) {
      return {
        success: false,
        cost: 0,
        oldTier: 'S',
        newTier: 'S',
        evolved: false,
        reason: 'not_found',
      };
    }

    const hasPassD = this.hasPassD();
    const maxTierForPlayer: SizeTier = hasPassD ? 'Titan' : 'Mega';
    if (pet.sizeTier === maxTierForPlayer) {
      return {
        success: false,
        cost: 0,
        oldTier: pet.sizeTier,
        newTier: pet.sizeTier,
        evolved: false,
        reason: 'max_size_reached',
      };
    }

    const cost = getFeedCostCoins(pet);
    if (!this.economy.spendCoins(cost)) {
      return {
        success: false,
        cost,
        oldTier: pet.sizeTier,
        newTier: pet.sizeTier,
        evolved: false,
        reason: 'insufficient_coins',
      };
    }

    const oldTier = pet.sizeTier;
    pet.feedExp += FEED_PET_CONFIG.expPerFeed;
    pet.sizeTier = getSizeTierForExp(pet.feedExp, hasPassD);

    this.tryAutoEquipIfStronger(pet);

    return {
      success: true,
      cost,
      oldTier,
      newTier: pet.sizeTier,
      evolved: pet.sizeTier !== oldTier,
    };
  }

  /**
   * 49 R$ 超级饱腹大餐：立刻为全部上阵宠物灌注 +600 喂胖经验
   */
  public grantFeastMeal(expPerPet = 600): { affectedCount: number; evolvedCount: number } {
    const hasPassD = this.hasPassD();
    const equipped = this.getEquippedPets();
    const targets = equipped.length > 0 ? equipped : this.save.pets.slice(0, 1);

    let evolvedCount = 0;
    for (const pet of targets) {
      const oldTier = pet.sizeTier;
      pet.feedExp += expPerPet;
      pet.sizeTier = getSizeTierForExp(pet.feedExp, hasPassD);
      if (pet.sizeTier !== oldTier) evolvedCount += 1;
    }

    return {
      affectedCount: targets.length,
      evolvedCount,
    };
  }

  /**
   * 购买 Pass D 后立刻重算既有宠物体型（若已有 >= 3000 EXP 直接晋升 Titan）
   */
  public refreshAllSizeTiers(): void {
    const hasPassD = this.hasPassD();
    for (const pet of this.save.pets) {
      pet.sizeTier = getSizeTierForExp(pet.feedExp, hasPassD);
    }
  }

  public getTotalCoreCodexProgress(): { discovered: number; total: number } {
    const discoveredSet = new Set(this.save.discoveredSpeciesIds);
    let discovered = 0;
    for (const sp of CORE_CODEX_SPECIES) {
      if (discoveredSet.has(sp.id)) discovered += 1;
    }
    return { discovered, total: CORE_CODEX_SPECIES.length };
  }

  /**
   * 供 UI 显示可融合组数徽标（同物种+变异+星级且星级 < 3 凑齐 >= 3 只）
   */
  public getMergeableGroupCount(): number {
    return this.getMergeableGroups().length;
  }

  public getMutationLabel(mutation: MutationType): string {
    return MUTATION_CONFIGS[mutation]?.label ?? '普通';
  }
}
