import type {
  DevProductId,
  PassId,
  PlayerSaveData,
  PrestigeTier,
  PrestigeTierConfig,
  ShopSkuId,
  TrialVoucherId,
} from '../shared/types';
import {
  DEV_PRODUCT_CONFIGS,
  getNextPrestigeTier,
  getPrestigeTierForSpent,
  PASS_CONFIGS,
  STARTER_PACK_CONFIG,
} from '../config/shop';
import { EventManager, type ThankServerEventResult } from './EventManager';
import { FarmManager } from './FarmManager';
import { PetManager } from './PetManager';
import { ensureRound1SaveFields } from './_saveCompat';

export interface PurchaseResult {
  success: boolean;
  skuId: ShopSkuId;
  priceRobux: number;
  reason?: 'insufficient_robux' | 'already_owned' | 'invalid_sku';
  details?: string;
  starterBonusVoucherId?: TrialVoucherId;
  voucherDurationSec?: number;
}

export interface ServerSymbiosisBroadcast {
  productId: DevProductId;
  eventInstanceId: string;
  name: string;
  priceRobux: number;
  triggeredBy: string;
  buyerPrestigeTier: PrestigeTier;
  colossusHeightMeters: number;
  treeBonusLevels?: number;
  topGifterName: string;
  aiThankLines: string[];
}

export interface PrestigeTierUpEvent {
  oldTier: PrestigeTier;
  newTier: PrestigeTier;
  config: PrestigeTierConfig;
}

export interface MonetizationCallbacks {
  onServerSymbiosisEvent?: (broadcast: ServerSymbiosisBroadcast) => void;
  onPassPurchased?: (passId: PassId) => void;
  onStarterPackPurchased?: (bonusSpeciesId: string) => void;
  onFeastMealPurchased?: (result: { affectedCount: number; evolvedCount: number }) => void;
  onPrestigeTierUp?: (event: PrestigeTierUpEvent) => void;
  onTrialVoucherGranted?: (voucherId: TrialVoucherId, durationSec: number) => void;
}

const COLOSSUS_HEIGHT_BY_PRODUCT: Record<DevProductId, number> = {
  dev_gold_rain: 28,
  dev_aurora_party: 35,
  dev_wish_star: 45,
  dev_feast_meal: 0,
};

const AI_THANK_POOL: Record<DevProductId, string[]> = {
  dev_gold_rain: [
    'ty!! 黄金雨太爽啦!!',
    'TYSM!! 满地金币!!',
    'ty!! 大佬发财!!',
    'OMG GOLD RAIN ty!!',
    'tyty!! 一起抓金熊!',
  ],
  dev_aurora_party: [
    'ty!! 极光 2x 起飞!!',
    'TY!! 顺风 Buff 直接冲穿主题大门!',
    'ty!! 终于刷出极光龙了!',
    'W SERVER!! ty!!',
    'tyty!! 狂欢 Party 太赞了!',
  ],
  dev_wish_star: [
    'ty!! 收到神秘大礼盒!!',
    'TY!! 白嫖黄金礼包真香!',
    'ty!! 膜拜广场金雕像大佬!!',
    'OMG WISH STAR ty!!',
    'tyty!! 圣诞树光柱太帅了!',
  ],
  dev_feast_meal: [],
};

/**
 * 商业化与模拟 Robux 闭环管理器：
 * - 模拟 Robux 钱包（含免费一键体验充值）
 * - 49 R$ 启航首充包（90s 或首次炸球后触发，赠送金铃神鹿 +50% 初始球径）
 * - 正交 4 Pass（A/B/C/D 互斥防重叠、幂等防重复购买）
 * - 3 个全服共生 Dev Product（79/99/149 R$）+ 49 R$ 超级饱腹大餐
 * - 广场 Top Gifter 金雕像争夺归属判定
 */
export class MonetizationManager {
  private readonly save: PlayerSaveData;
  private readonly pets: PetManager;
  private readonly farm: FarmManager;
  private readonly events: EventManager;
  private callbacks: MonetizationCallbacks;

  private pendingStarterOffer = false;
  private baselineTopGifterName = 'SantaClaus_Pro';
  private baselineTopGifterRobux = 50;
  private trialVoucherGranter?: (voucherId: TrialVoucherId, durationSec: number) => void;

  constructor(
    save: PlayerSaveData,
    pets: PetManager,
    farm: FarmManager,
    events: EventManager,
    callbacks: MonetizationCallbacks = {}
  ) {
    this.save = save;
    this.pets = pets;
    this.farm = farm;
    this.events = events;
    this.callbacks = callbacks;
    ensureRound1SaveFields(this.save);
  }

  public setCallbacks(callbacks: MonetizationCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  public setTrialVoucherGranter(
    granter: (voucherId: TrialVoucherId, durationSec: number) => void
  ): void {
    this.trialVoucherGranter = granter;
  }

  // ============================================================================
  // 模拟 Robux 钱包
  // ============================================================================

  public getRobuxBalance(): number {
    return this.save.robuxBalance;
  }

  public grantTestRobux(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const valid = Math.floor(amount);
    this.save.robuxBalance += valid;
    return valid;
  }

  public getPrestigeTierConfig(): PrestigeTierConfig {
    return getPrestigeTierForSpent(this.save.totalRobuxSpent);
  }

  public getPrestigeTier(): PrestigeTier {
    return this.getPrestigeTierConfig().tier;
  }

  public getPrestigeProgress(): {
    currentTier: PrestigeTier;
    currentConfig: PrestigeTierConfig;
    nextConfig: PrestigeTierConfig | null;
    totalRobuxSpent: number;
    remainingRobux: number;
    progressPct: number;
  } {
    const currentConfig = this.getPrestigeTierConfig();
    const nextConfig = getNextPrestigeTier(currentConfig.tier);
    const totalRobuxSpent = this.save.totalRobuxSpent;
    if (!nextConfig) {
      return {
        currentTier: currentConfig.tier,
        currentConfig,
        nextConfig: null,
        totalRobuxSpent,
        remainingRobux: 0,
        progressPct: 100,
      };
    }

    const span = Math.max(1, nextConfig.minRobuxSpent - currentConfig.minRobuxSpent);
    const gained = Math.max(0, totalRobuxSpent - currentConfig.minRobuxSpent);
    return {
      currentTier: currentConfig.tier,
      currentConfig,
      nextConfig,
      totalRobuxSpent,
      remainingRobux: Math.max(0, nextConfig.minRobuxSpent - totalRobuxSpent),
      progressPct: Math.min(100, Math.round((gained / span) * 100)),
    };
  }

  public thankCurrentServerEvent(): ThankServerEventResult {
    return this.events.thankCurrentServerEvent();
  }

  private spendRobux(price: number): boolean {
    if (!Number.isFinite(price) || price < 0) return false;
    if (this.save.robuxBalance < price) return false;
    const oldTier = this.getPrestigeTier();
    this.save.robuxBalance -= price;
    this.save.totalRobuxSpent += price;
    const newConfig = this.getPrestigeTierConfig();
    if (newConfig.tier > oldTier) {
      this.callbacks.onPrestigeTierUp?.({
        oldTier,
        newTier: newConfig.tier,
        config: newConfig,
      });
    }
    return true;
  }

  // ============================================================================
  // Top Gifter 金雕像归属
  // ============================================================================

  public setBaselineTopGifter(name: string, spentRobux: number): void {
    this.baselineTopGifterName = name;
    this.baselineTopGifterRobux = Math.max(0, spentRobux);
  }

  public getTopGifterName(): string {
    const playerName =
      typeof this.save.playerName === 'string' && this.save.playerName.trim().length > 0
        ? this.save.playerName.trim()
        : 'Snowballer';
    return this.save.totalRobuxSpent > this.baselineTopGifterRobux
      ? playerName
      : this.baselineTopGifterName;
  }

  // ============================================================================
  // 49 R$ 启航首充触发展示控制
  // ============================================================================

  public isPendingStarterOffer(): boolean {
    return this.pendingStarterOffer && !this.save.starterPackPurchased;
  }

  public updateStarterOfferTrigger(elapsedPlaySec: number): boolean {
    if (this.save.starterPackPurchased || this.save.starterOfferShown) {
      this.pendingStarterOffer = false;
      return false;
    }

    if (
      elapsedPlaySec >= STARTER_PACK_CONFIG.triggerAfterSec ||
      this.save.firstPopCompleted
    ) {
      this.pendingStarterOffer = true;
      return true;
    }
    return false;
  }

  public dismissStarterOffer(): void {
    this.pendingStarterOffer = false;
    this.save.starterOfferShown = true;
  }

  // ============================================================================
  // 统一购买入口
  // ============================================================================

  public hasPass(passId: PassId): boolean {
    return this.save.ownedPasses.includes(passId);
  }

  public buySku(skuId: ShopSkuId): PurchaseResult {
    if (skuId === 'starter_pack') {
      return this.buyStarterPack();
    }
    if (
      skuId === 'pass_a' ||
      skuId === 'pass_b' ||
      skuId === 'pass_c' ||
      skuId === 'pass_d' ||
      skuId === 'pass_e'
    ) {
      return this.buyPass(skuId);
    }
    if (
      skuId === 'dev_gold_rain' ||
      skuId === 'dev_aurora_party' ||
      skuId === 'dev_wish_star' ||
      skuId === 'dev_feast_meal'
    ) {
      return this.buyDevProduct(skuId);
    }
    return {
      success: false,
      skuId,
      priceRobux: 0,
      reason: 'invalid_sku',
    };
  }

  public buyStarterPack(): PurchaseResult {
    const price = STARTER_PACK_CONFIG.priceRobux;
    if (this.save.starterPackPurchased) {
      return {
        success: false,
        skuId: 'starter_pack',
        priceRobux: price,
        reason: 'already_owned',
      };
    }

    if (!this.spendRobux(price)) {
      return {
        success: false,
        skuId: 'starter_pack',
        priceRobux: price,
        reason: 'insufficient_robux',
      };
    }

    this.save.starterPackPurchased = true;
    this.save.starterOfferShown = true;
    this.pendingStarterOffer = false;

    this.pets.addPet(STARTER_PACK_CONFIG.bonusSpeciesId, 'normal');
    this.callbacks.onStarterPackPurchased?.(STARTER_PACK_CONFIG.bonusSpeciesId);

    const starterBonusVoucherId: TrialVoucherId = 'portable_beam';
    const voucherDurationSec = 600;
    this.trialVoucherGranter?.(starterBonusVoucherId, voucherDurationSec);
    this.callbacks.onTrialVoucherGranted?.(starterBonusVoucherId, voucherDurationSec);

    return {
      success: true,
      skuId: 'starter_pack',
      priceRobux: price,
      details: STARTER_PACK_CONFIG.name,
      starterBonusVoucherId,
      voucherDurationSec,
    };
  }

  public buyPass(passId: PassId): PurchaseResult {
    const cfg = PASS_CONFIGS[passId];
    if (this.hasPass(passId)) {
      return {
        success: false,
        skuId: passId,
        priceRobux: cfg.priceRobux,
        reason: 'already_owned',
      };
    }

    if (!this.spendRobux(cfg.priceRobux)) {
      return {
        success: false,
        skuId: passId,
        priceRobux: cfg.priceRobux,
        reason: 'insufficient_robux',
      };
    }

    this.save.ownedPasses.push(passId);

    // 立即生效的即时联动
    if (passId === 'pass_c') {
      // +2 上阵槽位立刻自动填满最强宠物
      this.pets.autoEquipBest();
    } else if (passId === 'pass_d') {
      // 解锁 Titan 体型，立刻刷新现有满经验宠物体型
      this.pets.refreshAllSizeTiers();
    }

    this.callbacks.onPassPurchased?.(passId);

    return {
      success: true,
      skuId: passId,
      priceRobux: cfg.priceRobux,
      details: cfg.name,
    };
  }

  public buyDevProduct(productId: DevProductId): PurchaseResult {
    const cfg = DEV_PRODUCT_CONFIGS[productId];
    if (!this.spendRobux(cfg.priceRobux)) {
      return {
        success: false,
        skuId: productId,
        priceRobux: cfg.priceRobux,
        reason: 'insufficient_robux',
      };
    }

    if (productId === 'dev_feast_meal') {
      const feastRes = this.pets.grantFeastMeal(600);
      this.callbacks.onFeastMealPurchased?.(feastRes);
      return {
        success: true,
        skuId: productId,
        priceRobux: cfg.priceRobux,
        details: `已为 ${feastRes.affectedCount} 只出战宠灌注 +600 EXP`,
      };
    }

    let treeBonusLevels = 0;
    const buyerName =
      typeof this.save.playerName === 'string' && this.save.playerName.trim().length > 0
        ? this.save.playerName.trim()
        : 'Snowballer';
    const buyerPrestigeTier = this.getPrestigeTier();
    const colossusHeightMeters = COLOSSUS_HEIGHT_BY_PRODUCT[productId];
    let triggeredEventId = `${productId}_${Date.now().toString(36)}`;

    if (productId === 'dev_gold_rain') {
      const ev = this.events.triggerServerEvent(
        'gold_rain',
        buyerName,
        cfg.durationSec,
        '🌟 全服暴雪黄金球雨 (3x)',
        { buyerPrestigeTier, colossusHeightMeters }
      );
      triggeredEventId = ev.eventInstanceId ?? triggeredEventId;
      this.events.spawnThiefBear({ isGoldShared: true });
    } else if (productId === 'dev_aurora_party') {
      const ev = this.events.triggerServerEvent(
        'aurora_party',
        buyerName,
        cfg.durationSec,
        '🌌 全服极光顺风 Party (2x)',
        { buyerPrestigeTier, colossusHeightMeters }
      );
      triggeredEventId = ev.eventInstanceId ?? triggeredEventId;
    } else if (productId === 'dev_wish_star') {
      const ev = this.events.triggerServerEvent(
        'wish_star',
        buyerName,
        cfg.durationSec,
        '🌠 世界奇观祈愿星',
        { buyerPrestigeTier, colossusHeightMeters }
      );
      triggeredEventId = ev.eventInstanceId ?? triggeredEventId;
      treeBonusLevels = this.farm.grantFreeTreeLevels(2);
    }

    this.callbacks.onServerSymbiosisEvent?.({
      productId,
      eventInstanceId: triggeredEventId,
      name: cfg.name,
      priceRobux: cfg.priceRobux,
      triggeredBy: buyerName,
      buyerPrestigeTier,
      colossusHeightMeters,
      treeBonusLevels,
      topGifterName: this.getTopGifterName(),
      aiThankLines: AI_THANK_POOL[productId],
    });

    return {
      success: true,
      skuId: productId,
      priceRobux: cfg.priceRobux,
      details: cfg.name,
    };
  }
}
