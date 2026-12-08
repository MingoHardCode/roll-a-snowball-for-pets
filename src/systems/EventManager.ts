import type {
  ActiveServerEventState,
  BossState,
  PlayableWorldId,
  PlayerSaveData,
  PrestigeTier,
  ServerEventId,
  ThiefBearState,
} from '../shared/types';
import { getSpeciesByWorld } from '../config/pets';
import { FREE_BASELINE_CONFIG, PASS_CONFIGS } from '../config/shop';
import { PLAZA_CONFIG, WORLDS_CONFIG } from '../config/worlds';
import { EconomyManager } from './EconomyManager';
import { PetManager } from './PetManager';
import { ensureRound1SaveFields } from './_saveCompat';

export interface ThiefBearCatchResult {
  caught: boolean;
  mode: 'click' | 'snowball' | 'butler';
  coinsAwarded: number;
  clicksRemaining: number;
}

export interface AfkAirdropResult {
  coinsAwarded: number;
  petSpeciesId: string;
  stacks: number;
}

export interface BossDefeatResult {
  coinsAwarded: number;
  contributionPct: number;
  bonusPetSpeciesId: string;
  participantsCount: number;
}

export interface ThankServerEventResult {
  success: boolean;
  eventId: ServerEventId | null;
  eventInstanceId: string | null;
  buyerName: string;
  coinsAwarded: number;
  feastExpAwarded: number;
  thanksCount: number;
  reason?: 'no_active_event' | 'already_thanked';
}

export interface EventTickCallbacks {
  onThiefBearSpawned?: (bear: ThiefBearState) => void;
  onThiefBearCaught?: (result: ThiefBearCatchResult) => void;
  onThiefBearEscaped?: () => void;
  onAfkAirdrop?: (result: AfkAirdropResult) => void;
  onW2TideTriggered?: () => void;
  onBossSpawned?: (boss: BossState) => void;
  onBossDefeated?: (result: BossDefeatResult) => void;
  onBossExpired?: () => void;
  onServerEventEnded?: (eventId: ServerEventId) => void;
}

const THIEF_BEAR_FIRST_SPAWN_SEC = 35;
const THIEF_BEAR_SPAWN_INTERVAL_SEC = 75;
const THIEF_BEAR_LIFETIME_SEC = 18;
const W2_TIDE_DURATION_SEC = 18;
const BOSS_BATTLE_DURATION_SEC = 90;
const AFK_GRACE_SEC = 30;
const AFK_DECAY_INTERVAL_SEC = 10;

let eventInstanceCounter = 1;

/**
 * 定时与全服事件管理器：
 * 1. 偷货雪熊定时潜入（狂点 4 下封箱 / 雪球碾粘 / Pass B 管家自动抓捕，5x 巨款零损失）
 * 2. 中央广场暖心挂机圈叠层（+5%/min，免费封顶 +50% / Pass B +100%）& 5 分钟扭蛋空投
 * 3. W2 90 秒潮汐浪潮周期
 * 4. 每 8 分钟（支持 1 键手动召唤）50m 大嘴 Boss 战与个人独立礼盒雨分红
 * 5. 全服共享事件倒计时（79/99/149 R$ 触发）
 */
export class EventManager {
  private readonly save: PlayerSaveData;
  private readonly economy: EconomyManager;
  private readonly pets: PetManager;
  private callbacks: EventTickCallbacks;

  private thiefBear: ThiefBearState;
  private thiefBearSpawnTimer = THIEF_BEAR_FIRST_SPAWN_SEC;
  private thiefBearActiveElapsed = 0;

  private inAfkCircle = false;
  private afkStacks = 0;
  private afkStackProgressSec = 0;
  private afkAirdropRemainingSec = PLAZA_CONFIG.afkAirdropIntervalSec;
  private afkOutGraceTimer = 0;
  private afkDecayTimer = 0;

  private w2TideCountdownSec = WORLDS_CONFIG.w2.mechanics.tideCycleSeconds;

  private boss: BossState;
  private bossPlayerDamage = 0;
  private bossTotalDamage = 0;
  private activeEvents: ActiveServerEventState[] = [];

  constructor(
    save: PlayerSaveData,
    economy: EconomyManager,
    pets: PetManager,
    callbacks: EventTickCallbacks = {}
  ) {
    this.save = save;
    this.economy = economy;
    this.pets = pets;
    this.callbacks = callbacks;
    ensureRound1SaveFields(this.save);

    this.thiefBear = {
      active: false,
      worldId: 'w1',
      position: { x: 0, y: 0, z: 82 },
      clicksRemaining: FREE_BASELINE_CONFIG.thiefBearClicksToTrap,
      rewardCoins: 0,
      remainingSec: 0,
    };

    this.boss = {
      active: false,
      hp: PLAZA_CONFIG.bossMaxHp,
      maxHp: PLAZA_CONFIG.bossMaxHp,
      nextSpawnInSec: PLAZA_CONFIG.bossCycleSeconds,
      remainingSec: 0,
      participantsCount: 1,
      playerContributionPct: 0,
    };
  }

  public setCallbacks(callbacks: EventTickCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  // ============================================================================
  // 只读状态查询
  // ============================================================================

  public getThiefBearState(): ThiefBearState {
    return { ...this.thiefBear, position: { ...this.thiefBear.position } };
  }

  public getBossState(): BossState {
    return { ...this.boss };
  }

  public getAfkCircleState(): {
    inCircle: boolean;
    stacks: number;
    maxStacks: number;
    bonusPct: number;
    nextAirdropInSec: number;
  } {
    const maxStacks = this.economy.hasPass('pass_b')
      ? PLAZA_CONFIG.afkMaxStacksPassB
      : PLAZA_CONFIG.afkMaxStacksFree;
    const clampedStacks = Math.min(this.afkStacks, maxStacks);
    return {
      inCircle: this.inAfkCircle,
      stacks: clampedStacks,
      maxStacks,
      bonusPct: Math.round(clampedStacks * PLAZA_CONFIG.afkPerStackBonus * 100),
      nextAirdropInSec: Math.ceil(this.afkAirdropRemainingSec),
    };
  }

  public getAfkStacks(): number {
    const maxStacks = this.economy.hasPass('pass_b')
      ? PLAZA_CONFIG.afkMaxStacksPassB
      : PLAZA_CONFIG.afkMaxStacksFree;
    return Math.min(this.afkStacks, maxStacks);
  }

  public getW2TideCountdownSec(): number {
    return Math.ceil(this.w2TideCountdownSec);
  }

  public getActiveEvents(): ActiveServerEventState[] {
    const thankedSet = new Set(this.save.thankedEventIds ?? []);
    return this.activeEvents.map((e) => ({
      ...e,
      playerThanked: e.eventInstanceId ? thankedSet.has(e.eventInstanceId) : Boolean(e.playerThanked),
    }));
  }

  public isEventActive(eventId: ServerEventId): boolean {
    return this.activeEvents.some((e) => e.id === eventId && e.remainingSec > 0);
  }

  // ============================================================================
  // 主循环 Update
  // ============================================================================

  public update(dt: number, options?: { aiParticipantsCount?: number }): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const clampedDt = Math.min(dt, 1.0);

    this.updateServerEvents(clampedDt);
    this.updateThiefBear(clampedDt);
    this.updateAfkCircle(clampedDt);
    this.updateW2Tide(clampedDt);
    this.updateBoss(clampedDt, options?.aiParticipantsCount ?? 4);
  }

  // ============================================================================
  // 1. 全服事件计时
  // ============================================================================

  public triggerServerEvent(
    id: ServerEventId,
    triggeredBy: string,
    durationSec: number,
    label: string,
    extras?: {
      eventInstanceId?: string;
      buyerPrestigeTier?: PrestigeTier;
      colossusHeightMeters?: number;
    }
  ): ActiveServerEventState {
    eventInstanceCounter += 1;
    const newInstanceId =
      extras?.eventInstanceId ?? `${id}_${Date.now().toString(36)}_${eventInstanceCounter}`;

    const existing = this.activeEvents.find((e) => e.id === id);
    if (existing) {
      existing.remainingSec = Math.max(existing.remainingSec, durationSec);
      existing.totalSec = Math.max(existing.totalSec, durationSec);
      existing.triggeredBy = triggeredBy;
      existing.label = label;
      if (extras?.buyerPrestigeTier !== undefined) {
        existing.buyerPrestigeTier = extras.buyerPrestigeTier;
      }
      if (extras?.colossusHeightMeters !== undefined) {
        existing.colossusHeightMeters = extras.colossusHeightMeters;
        existing.eventInstanceId = newInstanceId;
        existing.thanksCount = 0;
        existing.playerThanked = false;
      }
      return { ...existing };
    }

    const created: ActiveServerEventState = {
      id,
      label,
      triggeredBy,
      remainingSec: durationSec,
      totalSec: durationSec,
      eventInstanceId: newInstanceId,
      buyerPrestigeTier: extras?.buyerPrestigeTier,
      colossusHeightMeters: extras?.colossusHeightMeters,
      thanksCount: 0,
      playerThanked: false,
    };
    this.activeEvents.push(created);
    return { ...created };
  }

  /**
   * V2 全服派对皇家横幅互动：发 ty!! 并领取微额感谢礼（每人每场事件限领 1 次）
   */
  public thankCurrentServerEvent(): ThankServerEventResult {
    const partyEvent =
      [...this.activeEvents]
        .reverse()
        .find(
          (e) =>
            e.remainingSec > 0 &&
            (e.id === 'gold_rain' ||
              e.id === 'aurora_party' ||
              e.id === 'wish_star' ||
              e.colossusHeightMeters !== undefined)
        ) ?? this.activeEvents.find((e) => e.remainingSec > 0);

    if (!partyEvent) {
      return {
        success: false,
        eventId: null,
        eventInstanceId: null,
        buyerName: '',
        coinsAwarded: 0,
        feastExpAwarded: 0,
        thanksCount: 0,
        reason: 'no_active_event',
      };
    }

    if (!Array.isArray(this.save.thankedEventIds)) {
      this.save.thankedEventIds = [];
    }

    const instanceId = partyEvent.eventInstanceId ?? `${partyEvent.id}_default`;
    if (partyEvent.playerThanked || this.save.thankedEventIds.includes(instanceId)) {
      return {
        success: false,
        eventId: partyEvent.id,
        eventInstanceId: instanceId,
        buyerName: partyEvent.triggeredBy,
        coinsAwarded: 0,
        feastExpAwarded: 0,
        thanksCount: partyEvent.thanksCount ?? 0,
        reason: 'already_thanked',
      };
    }

    partyEvent.playerThanked = true;
    partyEvent.thanksCount = (partyEvent.thanksCount ?? 0) + 1;
    this.save.thankedEventIds.push(instanceId);

    const worldMult = WORLDS_CONFIG[this.getCurrentPlayableWorld()].economyTierMultiplier;
    const coinsAwarded = this.economy.addCoins(50 * worldMult);
    const feastExpAwarded = 10;
    this.pets.grantFeastMeal(feastExpAwarded);

    return {
      success: true,
      eventId: partyEvent.id,
      eventInstanceId: instanceId,
      buyerName: partyEvent.triggeredBy,
      coinsAwarded,
      feastExpAwarded,
      thanksCount: partyEvent.thanksCount,
    };
  }

  private updateServerEvents(dt: number): void {
    const expired: ServerEventId[] = [];
    for (const ev of this.activeEvents) {
      ev.remainingSec -= dt;
      if (ev.remainingSec <= 0) {
        expired.push(ev.id);
      }
    }
    if (expired.length > 0) {
      this.activeEvents = this.activeEvents.filter((e) => e.remainingSec > 0);
      for (const id of expired) {
        this.callbacks.onServerEventEnded?.(id);
      }
    }
  }

  // ============================================================================
  // 2. 偷货雪熊潜入与抓捕（0 损失暴击红包）
  // ============================================================================

  private getCurrentPlayableWorld(): PlayableWorldId {
    return this.save.currentWorld === 'plaza' ? 'w1' : this.save.currentWorld;
  }

  private computeThiefBearReward(isGoldShared = false): number {
    const worldId = this.getCurrentPlayableWorld();
    const worldMult = WORLDS_CONFIG[worldId].economyTierMultiplier;
    const coinsPerSec = this.economy.getTotalCoinsPerSec();
    const effectiveRate = Math.max(25 * worldMult, coinsPerSec);
    // 5x 倍率红包（约 25 秒产值，全服黄金雨共享熊再翻倍爽感）
    const base = effectiveRate * 5 * FREE_BASELINE_CONFIG.thiefBearRewardMultiplier;
    const goldMult = isGoldShared || this.isEventActive('gold_rain') ? 2.0 : 1.0;
    return Math.max(150 * worldMult, Math.round(base * goldMult));
  }

  public spawnThiefBear(options?: { worldId?: PlayableWorldId; isGoldShared?: boolean }): ThiefBearState {
    const worldId = options?.worldId ?? this.getCurrentPlayableWorld();
    // 方案 1 一体化大世界：生成在南端神兽炫耀大道中央开阔区 (z = 92)，避开两侧邻居底座
    const xPositions = [-16, -8, 0, 8, 16];
    const x = xPositions[Math.floor(Math.random() * xPositions.length)] ?? 0;

    this.thiefBear = {
      active: true,
      worldId,
      position: { x, y: 0, z: 92 },
      clicksRemaining: FREE_BASELINE_CONFIG.thiefBearClicksToTrap,
      rewardCoins: this.computeThiefBearReward(options?.isGoldShared),
      remainingSec: THIEF_BEAR_LIFETIME_SEC,
    };
    this.thiefBearActiveElapsed = 0;
    this.thiefBearSpawnTimer = THIEF_BEAR_SPAWN_INTERVAL_SEC;

    this.callbacks.onThiefBearSpawned?.(this.getThiefBearState());
    return this.getThiefBearState();
  }

  private updateThiefBear(dt: number): void {
    if (!this.thiefBear.active) {
      this.thiefBearSpawnTimer -= dt;
      if (this.thiefBearSpawnTimer <= 0) {
        this.spawnThiefBear();
      }
      return;
    }

    this.thiefBearActiveElapsed += dt;
    this.thiefBear.remainingSec -= dt;

    // Pass B 圣诞小精灵管家：出现 2.5s 后自动封箱抓捕并入账，永不丢失
    if (this.economy.hasPass('pass_b') && this.thiefBearActiveElapsed >= 2.5) {
      this.finishCatchThiefBear('butler', 1.0);
      return;
    }

    if (this.thiefBear.remainingSec <= 0) {
      // 10-18s 未处理自动逃跑，玩家本金与场上资产 0 损失
      this.thiefBear.active = false;
      this.thiefBear.remainingSec = 0;
      this.callbacks.onThiefBearEscaped?.();
    }
  }

  public clickThiefBear(): ThiefBearCatchResult {
    if (!this.thiefBear.active) {
      return { caught: false, mode: 'click', coinsAwarded: 0, clicksRemaining: 0 };
    }

    this.thiefBear.clicksRemaining = Math.max(0, this.thiefBear.clicksRemaining - 1);
    if (this.thiefBear.clicksRemaining === 0) {
      return this.finishCatchThiefBear('click', 1.0);
    }

    return {
      caught: false,
      mode: 'click',
      coinsAwarded: 0,
      clicksRemaining: this.thiefBear.clicksRemaining,
    };
  }

  /**
   * 滚雪球直接碾粘捕获偷货雪熊（Pass A 享有 1.5x 额外收益）
   */
  public catchThiefBearBySnowball(awardImmediately = true): ThiefBearCatchResult {
    if (!this.thiefBear.active) {
      return { caught: false, mode: 'snowball', coinsAwarded: 0, clicksRemaining: 0 };
    }

    const passAMult = this.economy.hasPass('pass_a')
      ? PASS_CONFIGS.pass_a.effects.thiefBearMultiplier ?? 1.5
      : 1.0;

    if (!awardImmediately) {
      const potentialCoins = Math.round(this.thiefBear.rewardCoins * passAMult);
      this.thiefBear.active = false;
      this.thiefBear.remainingSec = 0;
      this.thiefBear.clicksRemaining = 0;
      return {
        caught: true,
        mode: 'snowball',
        coinsAwarded: potentialCoins,
        clicksRemaining: 0,
      };
    }

    return this.finishCatchThiefBear('snowball', passAMult);
  }

  private finishCatchThiefBear(
    mode: 'click' | 'snowball' | 'butler',
    bonusMult: number
  ): ThiefBearCatchResult {
    const coinsAwarded = this.economy.addCoins(Math.round(this.thiefBear.rewardCoins * bonusMult));
    this.thiefBear.active = false;
    this.thiefBear.remainingSec = 0;
    this.thiefBear.clicksRemaining = 0;

    const result: ThiefBearCatchResult = {
      caught: true,
      mode,
      coinsAwarded,
      clicksRemaining: 0,
    };
    this.callbacks.onThiefBearCaught?.(result);
    return result;
  }

  // ============================================================================
  // 3. 中央广场 AFK 暖心篝火圈 & 5 分钟挂机扭蛋空投
  // ============================================================================

  public setInAfkCircle(inCircle: boolean): void {
    if (inCircle && !this.inAfkCircle) {
      this.afkOutGraceTimer = 0;
    }
    this.inAfkCircle = inCircle;
  }

  private updateAfkCircle(dt: number): void {
    const maxStacks = this.economy.hasPass('pass_b')
      ? PLAZA_CONFIG.afkMaxStacksPassB
      : PLAZA_CONFIG.afkMaxStacksFree;

    if (this.inAfkCircle) {
      this.afkOutGraceTimer = 0;
      this.afkDecayTimer = 0;

      // 每 60s 叠 1 层暖心加成（+5%/层）
      if (this.afkStacks < maxStacks) {
        this.afkStackProgressSec += dt;
        while (this.afkStackProgressSec >= PLAZA_CONFIG.afkStackIntervalSec) {
          this.afkStackProgressSec -= PLAZA_CONFIG.afkStackIntervalSec;
          if (this.afkStacks < maxStacks) {
            this.afkStacks += 1;
          }
        }
      }

      // 每 5 分钟发放 1 次挂机扭蛋空投
      this.afkAirdropRemainingSec -= dt;
      if (this.afkAirdropRemainingSec <= 0) {
        this.afkAirdropRemainingSec += PLAZA_CONFIG.afkAirdropIntervalSec;
        this.grantAfkAirdrop();
      }
      return;
    }

    // 离开篝火圈宽限 30s，避免短暂跑动立刻清零全部挂机层数
    if (this.afkStacks > 0) {
      this.afkOutGraceTimer += dt;
      if (this.afkOutGraceTimer >= AFK_GRACE_SEC) {
        this.afkDecayTimer += dt;
        while (this.afkDecayTimer >= AFK_DECAY_INTERVAL_SEC && this.afkStacks > 0) {
          this.afkDecayTimer -= AFK_DECAY_INTERVAL_SEC;
          this.afkStacks -= 1;
        }
      }
    }
  }

  public grantAfkAirdrop(): AfkAirdropResult {
    const highestWorld = this.getHighestUnlockedWorld();
    const pool = getSpeciesByWorld(highestWorld, false);
    const chosen = pool[Math.floor(Math.random() * Math.min(pool.length, 7))] ?? pool[0]!;
    const mutation = this.pets.rollWildMutation(this.isEventActive('aurora_party'));
    this.pets.addPet(chosen.id, mutation);

    const worldMult = WORLDS_CONFIG[highestWorld].economyTierMultiplier;
    const bonusCoins = Math.max(
      250 * worldMult,
      Math.round(this.economy.getTotalCoinsPerSec() * 30)
    );
    const coinsAwarded = this.economy.addCoins(bonusCoins);

    const res: AfkAirdropResult = {
      coinsAwarded,
      petSpeciesId: chosen.id,
      stacks: this.getAfkStacks(),
    };
    this.callbacks.onAfkAirdrop?.(res);
    return res;
  }

  // ============================================================================
  // 4. W2 90 秒潮汐浪潮
  // ============================================================================

  private updateW2Tide(dt: number): void {
    const cycle = WORLDS_CONFIG.w2.mechanics.tideCycleSeconds;
    if (cycle <= 0) return;

    this.w2TideCountdownSec -= dt;
    if (this.w2TideCountdownSec <= 0) {
      this.w2TideCountdownSec += cycle;
      this.triggerServerEvent('w2_tide', 'W2 热带潮汐', W2_TIDE_DURATION_SEC, '🌊 热带潮汐兽群来袭');
      this.callbacks.onW2TideTriggered?.();
    }
  }

  // ============================================================================
  // 5. 每 8 分钟（可 1 键召唤）50m 大嘴 Boss 战与个人礼盒雨分红
  // ============================================================================

  public summonOrJoinBoss(): BossState {
    if (!this.boss.active) {
      this.spawnBoss();
    } else {
      // 若已在激战中，加速让 AI 伙伴协同增援并保证玩家参战计数
      this.boss.participantsCount = Math.max(this.boss.participantsCount, 4);
    }
    return this.getBossState();
  }

  public spawnBoss(): void {
    this.boss = {
      active: true,
      hp: PLAZA_CONFIG.bossMaxHp,
      maxHp: PLAZA_CONFIG.bossMaxHp,
      nextSpawnInSec: 0,
      remainingSec: BOSS_BATTLE_DURATION_SEC,
      participantsCount: 5,
      playerContributionPct: 0,
    };
    this.bossPlayerDamage = 0;
    this.bossTotalDamage = 0;

    this.triggerServerEvent(
      'boss_battle',
      '中央广场',
      BOSS_BATTLE_DURATION_SEC,
      '👹 50m 贪吃大嘴 Boss 现身!'
    );
    this.callbacks.onBossSpawned?.(this.getBossState());
  }

  public damageBoss(damage: number, isPlayer = true): { defeated: boolean; result?: BossDefeatResult } {
    if (!this.boss.active || !Number.isFinite(damage) || damage <= 0) {
      return { defeated: false };
    }

    const effectiveDamage = isPlayer ? damage * this.economy.getBossDamageMultiplier() : damage;
    const applied = Math.min(this.boss.hp, effectiveDamage);
    this.boss.hp = Math.max(0, this.boss.hp - applied);
    this.bossTotalDamage += applied;
    if (isPlayer) {
      this.bossPlayerDamage += applied;
    }

    this.boss.playerContributionPct =
      this.bossTotalDamage > 0
        ? Math.min(100, Math.round((this.bossPlayerDamage / this.bossTotalDamage) * 100))
        : 0;

    if (this.boss.hp <= 0) {
      const result = this.completeBossDefeat();
      return { defeated: true, result };
    }

    return { defeated: false };
  }

  private updateBoss(dt: number, aiCount: number): void {
    if (!this.boss.active) {
      this.boss.nextSpawnInSec -= dt;
      if (this.boss.nextSpawnInSec <= 0) {
        this.spawnBoss();
      }
      return;
    }

    this.boss.participantsCount = 1 + Math.max(0, aiCount);
    this.boss.remainingSec -= dt;

    // 当玩家正在广场或已造成过伤害时，AI 邻居共同推进 Boss 血量，营造 6 人合撞热血氛围
    if (this.save.currentWorld === 'plaza' || this.bossPlayerDamage > 0) {
      const aiDps = Math.max(80, aiCount * 45);
      const { defeated } = this.damageBoss(aiDps * dt, false);
      if (defeated) return;
    }

    if (this.boss.remainingSec <= 0) {
      this.boss.active = false;
      this.boss.nextSpawnInSec = PLAZA_CONFIG.bossCycleSeconds;
      this.activeEvents = this.activeEvents.filter((e) => e.id !== 'boss_battle');
      this.callbacks.onBossExpired?.();
    }
  }

  private completeBossDefeat(): BossDefeatResult {
    const highestWorld = this.getHighestUnlockedWorld();
    const worldMult = WORLDS_CONFIG[highestWorld].economyTierMultiplier;
    const coinsPerSec = this.economy.getTotalCoinsPerSec();
    const contributionPct = this.boss.playerContributionPct;

    // 个人独立礼盒雨分红：保底 40% + 贡献度最高额外 60%
    const basePool = Math.max(600 * worldMult, coinsPerSec * 45);
    const shareFactor = this.bossPlayerDamage > 0 ? 0.4 + 0.6 * (contributionPct / 100) : 0.25;
    const coinsAwarded = this.economy.addCoins(Math.round(basePool * shareFactor));

    // 额外奖励 1 只高稀有度宠物（Zone 1~2）
    const pool = getSpeciesByWorld(highestWorld, false).filter((sp) => sp.zoneTier >= 1);
    const chosen = pool[Math.floor(Math.random() * pool.length)] ?? getSpeciesByWorld(highestWorld)[0]!;
    const mutation = this.pets.rollWildMutation(this.isEventActive('aurora_party'));
    this.pets.addPet(chosen.id, mutation);

    const participantsCount = this.boss.participantsCount;

    this.boss.active = false;
    this.boss.hp = 0;
    this.boss.remainingSec = 0;
    this.boss.nextSpawnInSec = PLAZA_CONFIG.bossCycleSeconds;
    this.activeEvents = this.activeEvents.filter((e) => e.id !== 'boss_battle');

    const result: BossDefeatResult = {
      coinsAwarded,
      contributionPct,
      bonusPetSpeciesId: chosen.id,
      participantsCount,
    };
    this.callbacks.onBossDefeated?.(result);
    return result;
  }

  private getHighestUnlockedWorld(): PlayableWorldId {
    if (this.save.unlockedWorlds.includes('w4')) return 'w4';
    if (this.save.unlockedWorlds.includes('w3')) return 'w3';
    if (this.save.unlockedWorlds.includes('w2')) return 'w2';
    return 'w1';
  }
}
