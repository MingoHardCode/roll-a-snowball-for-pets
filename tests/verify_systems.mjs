import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = process.cwd();
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'roll-snowball-qa-'));
const BUNDLE_PATH = path.join(TMP_DIR, 'systems_bundle.mjs');

try {
  // 1. 使用 esbuild 动态打包纯 TS 核心逻辑（Systems + Config + SaveManager）
  await esbuild.build({
    stdin: {
      contents: `
        export * from './src/systems/index.ts';
        export * from './src/systems/_saveCompat.ts';
        export * from './src/shared/ArmCoordinateUtil.ts';
        export * from './src/config/pets.ts';
        export * from './src/config/worlds.ts';
        export * from './src/config/upgrades.ts';
        export * from './src/config/shop.ts';
        export * from './src/config/quests.ts';
        export * from './src/config/calendar.ts';
        export * from './src/config/achievements.ts';
        export * from './src/config/liveops.ts';
        export * from './src/config/easterEggs.ts';
        export * from './src/core/SaveManager.ts';
      `,
      resolveDir: ROOT,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: BUNDLE_PATH,
    logLevel: 'silent',
  });

  const mod = await import(pathToFileURL(BUNDLE_PATH).href);
  const {
    EconomyManager,
    PetManager,
    FarmManager,
    EventManager,
    MonetizationManager,
    QuestManager,
    CalendarManager,
    AchievementManager,
    LiveOpsManager,
    EasterEggManager,
    SaveManager,
    createDefaultSaveData,
    normalizeLoadedSave,
    calculateOfflinePinata,
    PET_SPECIES_LIST,
    CORE_CODEX_SPECIES,
    getSpeciesByWorld,
    getDynamicDuckCoinsPerSec,
    WORLDS_CONFIG,
    PLAYABLE_WORLD_IDS,
    HOME_BASE_PLOTS,
    NORTH_WORLD_GATES,
    UNIFIED_WORLD_BOUNDS,
    getWorldIdForPosition,
    getWorldBounds,
    getWorldEffectiveUnlockCost,
    PLAZA_CONFIG,
    PRESTIGE_TIERS_CONFIG,
    getPrestigeTierForSpent,
    getNextPrestigeTier,
    FREE_BASELINE_CONFIG,
    PASS_CONFIGS,
    PASS_LIST,
    STARTER_PACK_CONFIG,
    TREE_UPGRADE_CONFIG,
    SNOWBALL_UPGRADES,
    SNOWBALL_SIZE_TIERS,
    SNOWBALL_ONLY_UPGRADE_IDS,
    STAMINA_UPGRADE_IDS,
    getSnowballSizeTier,
    getSnowballMaxCap,
    getSnowballStartDiameter,
    getSnowballBaseCarryCap,
    getSnowballVisualRingTier,
    getSpeedTierStats,
    getSprintCooldownSec,
    getUpgradeCost,
    FEED_PET_CONFIG,
    QUEST_CONFIG_LIST,
    CALENDAR_DAYS_CONFIG,
    CALENDAR_CATCH_UP_COST_ROBUX,
    ACHIEVEMENT_LIST,
    TITLE_CONFIGS,
    EASTER_EGG_CONFIGS,
    DEFAULT_GAME_SETTINGS,
    getSizeTierForExp,
    FREE_SPIN_COOLDOWN_SEC,
    POTION_MAX_DURATION_SEC,
    WHEEL_ROBUX_SPIN_COST,
    WHEEL_ROBUX_TEN_SPIN_COST,
    AVATAR_PRESETS,
    POTIONS_CONFIG,
    PLAYTIME_REWARDS_CONFIG,
    WHEEL_SECTORS_CONFIG,
    REDEEM_CODES_CONFIG,
    HUB_CENTER_RADIUS,
    HUB_MARKET_RADIUS,
    HUB_OUTER_RADIUS,
    BOSS_BRIDGE_MIN_R,
    BOSS_BRIDGE_MAX_R,
    BOSS_ARENA_CENTER_X,
    BOSS_ARENA_CENTER_Z,
    BOSS_ARENA_RADIUS,
    HYSTERESIS,
    TRACK_END_FORWARD,
    trackHalfWidth,
    worldToArmLocal,
    armLocalToWorld,
    resolveLocomotionTransition,
    isSpawnAllowed,
  } = mod;

  let passedCount = 0;
  function runTest(name, fn) {
    fn();
    passedCount += 1;
    console.log(`✅ [PASS] ${name}`);
  }

  function createContext(now = 1_700_000_000_000, rng = Math.random) {
    const save = createDefaultSaveData(now);
    const economy = new EconomyManager(save);
    const pets = new PetManager(save, economy, rng);
    const farm = new FarmManager(save, economy);
    const events = new EventManager(save, economy, pets);
    const quests = new QuestManager(save, economy, pets);
    const calendar = new CalendarManager(save, economy, pets);
    const achievements = new AchievementManager(save, quests);
    economy.setExternalHooks({
      getAfkStacks: () => events.getAfkStacks(),
      isEventActive: (id) => events.isEventActive(id),
      getAchievementGlobalBonusPct: () => achievements.getGlobalCoinsBonusPct(),
    });
    const monetization = new MonetizationManager(save, pets, farm, events);
    return {
      save,
      economy,
      pets,
      farm,
      events,
      quests,
      calendar,
      achievements,
      monetization,
    };
  }

  // ==========================================================================
  // 测试 1：4 世界产值阶梯 (1x / 6x / 48x / 300x)、42 只全图鉴与解锁门槛
  // ==========================================================================
  runTest('1. W1 -> W2 -> W3 -> W4 产值阶梯 (1x/6x/48x/300x)、44 图鉴与解锁门槛校验', () => {
    assert.equal(
      PET_SPECIES_LIST.length,
      44,
      '全图鉴应包含 40 只4世界宠 + 首充金铃神鹿 + 签到星云冰龙 + 60m姜饼翼龙 + 彩蛋墨镜整活鸭皇 = 44 只'
    );
    assert.equal(CORE_CODEX_SPECIES.length, 40, '核心可捕获图鉴应为 40 只（4 世界 × 10 骨架）');
    const gingerDragon = PET_SPECIES_LIST.find((p) => p.id === 'playtime_ginger_dragon');
    assert.ok(gingerDragon && gingerDragon.isSpecial && gingerDragon.baseCoinsPerSec === 2400);
    const duckBoss = PET_SPECIES_LIST.find((p) => p.id === 'secret_sunglasses_duck');
    assert.ok(
      duckBoss &&
        duckBoss.isSpecial &&
        duckBoss.baseCoinsPerSec === 110 &&
        duckBoss.accessory === 'surf_sunglasses'
    );

    const w1List = getSpeciesByWorld('w1', false);
    const w2List = getSpeciesByWorld('w2', false);
    const w3List = getSpeciesByWorld('w3', false);
    const w4List = getSpeciesByWorld('w4', false);
    assert.equal(w1List.length, 10);
    assert.equal(w2List.length, 10);
    assert.equal(w3List.length, 10);
    assert.equal(w4List.length, 10);

    // 校验同骨架在 4 个世界的产值比例严格为 1 : 6 : 48 : 300
    for (const w1Pet of w1List) {
      const w2Pet = w2List.find((p) => p.skeleton === w1Pet.skeleton);
      const w3Pet = w3List.find((p) => p.skeleton === w1Pet.skeleton);
      const w4Pet = w4List.find((p) => p.skeleton === w1Pet.skeleton);
      assert.ok(w2Pet && w3Pet && w4Pet, `骨架 ${w1Pet.skeleton} 在四个世界均应存在`);
      assert.equal(w2Pet.baseCoinsPerSec, w1Pet.baseCoinsPerSec * 6);
      assert.equal(w3Pet.baseCoinsPerSec, w1Pet.baseCoinsPerSec * 48);
      assert.equal(w4Pet.baseCoinsPerSec, w1Pet.baseCoinsPerSec * 300);
    }

    // 校验 V6.6 十字辐射 4 臂基地 + 动态 Arm 0 赛道不变量
    assert.deepEqual(UNIFIED_WORLD_BOUNDS, { minX: -232, maxX: 232, minZ: -232, maxZ: 232 });
    assert.equal(HOME_BASE_PLOTS.length, 4, '全服共用 4 块 V6.6 十字辐射 32×32m 基地');
    assert.deepEqual(HOME_BASE_PLOTS[0].origin, { x: 0, y: 0, z: -42 }, 'Slot 0 (Arm 0 -Z) 应位于 {0,0,-42}');
    assert.deepEqual(HOME_BASE_PLOTS[1].origin, { x: 42, y: 0, z: 0 }, 'Slot 1 (Arm 1 +X) 应位于 {42,0,0}');
    assert.deepEqual(HOME_BASE_PLOTS[2].origin, { x: 0, y: 0, z: 42 }, 'Slot 2 (Arm 2 +Z) 应位于 {0,0,42}');
    assert.deepEqual(HOME_BASE_PLOTS[3].origin, { x: -42, y: 0, z: 0 }, 'Slot 3 (Arm 3 -X) 应位于 {-42,0,0}');
    assert.equal(HOME_BASE_PLOTS[0].facingAngleY, 0);
    assert.equal(HOME_BASE_PLOTS[1].facingAngleY, -Math.PI / 2);
    assert.equal(HOME_BASE_PLOTS[2].facingAngleY, Math.PI);
    assert.equal(HOME_BASE_PLOTS[3].facingAngleY, Math.PI / 2);

    for (const wid of ['w1', 'w2', 'w3', 'w4', 'plaza']) {
      const wCfg = WORLDS_CONFIG[wid];
      assert.deepEqual(wCfg.center, { x: 0, y: 0, z: 0 }, `${wid} center 应统一为 {0,0,0}`);
      assert.equal(wCfg.isFloatingIsland, false, `${wid} V6.6 动态换皮不启用浮岛`);
      assert.equal(wCfg.iceWalls.length, 0, `${wid} 必须清空旧 iceWalls`);
      assert.equal(wCfg.worldPortals.length, 0, `${wid} 必须清空旧 worldPortals`);
    }

    assert.equal(WORLDS_CONFIG.w1.unlockGate, null);
    for (const wid of ['w1', 'w2', 'w3', 'w4']) {
      assert.deepEqual(WORLDS_CONFIG[wid].zRange, { minZ: -228, maxZ: -68 });
      assert.deepEqual(WORLDS_CONFIG[wid].spawnOffset, { x: 0, y: 1.5, z: -46.5 });
    }
    assert.equal(WORLDS_CONFIG.w2.unlockGate?.z, -204);
    assert.equal(WORLDS_CONFIG.w3.unlockGate?.z, -204);
    assert.equal(WORLDS_CONFIG.w4.unlockGate?.z, -204);
    assert.equal(WORLDS_CONFIG.w2.unlockGate?.width, 28);

    for (const wid of ['w1', 'w2', 'w3', 'w4']) {
      const wCfg = WORLDS_CONFIG[wid];
      assert.strictEqual(wCfg.basePlots, HOME_BASE_PLOTS, `${wid}.basePlots 应指向同一 HOME_BASE_PLOTS`);
      assert.ok(
        wCfg.basePlots[0].snowballStationOffset &&
          wCfg.basePlots[0].staminaStationOffset &&
          wCfg.basePlots[0].treeStationOffset &&
          wCfg.basePlots[0].championOffset &&
          wCfg.basePlots[0].portalCannonOffset &&
          wCfg.basePlots[0].crateStationOffset &&
          wCfg.basePlots[0].worldSignOffset &&
          wCfg.basePlots[0].vipEaselOffset &&
          wCfg.basePlots[0].starterCartOffset
      );
    }

    // 校验 V6.6 实时坐标判区函数 getWorldIdForPosition
    assert.deepEqual(PLAZA_CONFIG.bossPosition, { x: 52, y: 0, z: -52 });
    assert.equal(getWorldIdForPosition(0, -46.5), 'plaza');
    assert.equal(getWorldIdForPosition(52, -52), 'plaza');
    assert.equal(getWorldIdForPosition(0, -100), 'w1');
    assert.equal(getWorldIdForPosition(0, -100, 'w3'), 'w3');
    assert.equal(getWorldIdForPosition(100, 0), 'w2');
    assert.equal(getWorldIdForPosition(0, 100), 'w4');
    assert.equal(getWorldIdForPosition(-100, 0), 'w3');

    // 校验 V2 金币主导解锁门槛（requiredCodexCount=0，集齐前序世界 >=8/10 图鉴享 7 折）
    const { save, economy, pets } = createContext();
    assert.equal(WORLDS_CONFIG.w2.unlockRequirement.coinsCost, 15000);
    assert.equal(WORLDS_CONFIG.w2.unlockRequirement.requiredCodexCount, 0);
    assert.equal(WORLDS_CONFIG.w2.unlockRequirement.discountCodexCount, 8);
    assert.equal(WORLDS_CONFIG.w2.unlockRequirement.codexDiscountRate, 0.3);
    assert.equal(WORLDS_CONFIG.w3.unlockRequirement.coinsCost, 2500000);
    assert.equal(WORLDS_CONFIG.w3.unlockRequirement.requiredCodexCount, 0);
    assert.equal(WORLDS_CONFIG.w4.unlockRequirement.coinsCost, 50000000);
    assert.equal(WORLDS_CONFIG.w4.unlockRequirement.requiredCodexCount, 0);
    assert.equal(WORLDS_CONFIG.w4.fireworkLaunchers.length, 4, 'W4 应配置 4 座烟花炮台');

    // W2：无图鉴可按原价 15,000 解锁；集齐 8/10 W1 图鉴触发 7 折（10,500）
    economy.addCoins(20000);
    assert.equal(economy.checkWorldUnlock('w2').canUnlock, true, 'V2 金币足够即允许解锁，无图鉴硬锁');
    assert.equal(economy.checkWorldUnlock('w2').effectiveCost, 15000);
    assert.equal(economy.checkWorldUnlock('w2').discountActive, false);

    for (let i = 0; i < 8; i += 1) {
      pets.addPet(w1List[i].id, 'normal');
    }
    const w2DiscountCheck = economy.checkWorldUnlock('w2');
    assert.equal(w2DiscountCheck.discountActive, true);
    assert.equal(w2DiscountCheck.effectiveCost, 10500);
    assert.equal(economy.unlockWorld('w2'), true);
    assert.ok(save.unlockedWorlds.includes('w2'));
    assert.equal(economy.getCoins(), 9500);

    // W3：验证无图鉴原价 2.5M 不可解（仅 9500）→ 给足 2.5M 且集齐 8/10 W2 图鉴享 7 折 (1.75M)
    assert.equal(economy.checkWorldUnlock('w3').canUnlock, false);
    assert.deepEqual(getWorldEffectiveUnlockCost('w3', 0), {
      baseCost: 2500000,
      effectiveCost: 2500000,
      discountActive: false,
    });
    for (let i = 0; i < 8; i += 1) {
      pets.addPet(w2List[i].id, 'normal');
    }
    economy.addCoins(1750000);
    assert.equal(economy.checkWorldUnlock('w3').discountActive, true);
    assert.equal(economy.checkWorldUnlock('w3').effectiveCost, 1750000);
    assert.equal(economy.unlockWorld('w3'), true);
    assert.ok(save.unlockedWorlds.includes('w3'));

    // W4：验证 8/10 W3 图鉴享 7 折 (35M)，金币主导无硬锁
    for (let i = 0; i < 7; i += 1) {
      pets.addPet(w3List[i].id, 'normal');
    }
    economy.addCoins(35000000);
    // 只有 7/10 时不享折扣，35M < 50M
    assert.equal(economy.checkWorldUnlock('w4').discountActive, false);
    assert.equal(economy.checkWorldUnlock('w4').canUnlock, false);
    pets.addPet(w3List[7].id, 'normal');
    assert.equal(economy.checkWorldUnlock('w4').discountActive, true);
    assert.equal(economy.checkWorldUnlock('w4').effectiveCost, 35000000);
    assert.equal(economy.checkWorldUnlock('w4').canUnlock, true);
    assert.equal(economy.unlockWorld('w4'), true);
    assert.ok(save.unlockedWorlds.includes('w4'));
  });

  // ==========================================================================
  // 测试 2：三层防爆仓漏斗（换强 -> 3合1 -> 熔炼含稀有度过滤）挂机 1000 次不爆仓
  // ==========================================================================
  runTest('2. 三层防爆仓漏斗连续挂机 1000 次不爆仓、尊重稀有度过滤、无崩溃', () => {
    // 场景 A：未勾选 Auto-Melt，靠 85% 自动合星 + 100 格兜底熔炼
    const ctxA = createContext(1_700_000_000_000, () => 0.5);
    const w1List = getSpeciesByWorld('w1', false);

    for (let i = 0; i < 1000; i += 1) {
      const sp = w1List[i % 5];
      const mut = i % 17 === 0 ? 'gold' : 'normal';
      ctxA.pets.addPet(sp.id, mut);
      assert.ok(
        ctxA.save.pets.length <= FEED_PET_CONFIG.maxInventoryCapacity,
        `第 ${i} 次捕获后库存 ${ctxA.save.pets.length} 超过 100 上限`
      );
    }
    assert.ok(ctxA.save.maxStarSpeciesIds.length >= 1, '1000 次挂机后应至少合成出 1 种 3★ 满星图鉴');
    assert.ok(
      ctxA.economy.getGlobalMultiplierBreakdown().codexMaxStarMultiplier > 1,
      '3★ 满星应激活永久 +5%/种 全局加成'
    );

    // 场景 B：勾选 Auto-Melt 并设 autoMeltMaxRarity = 'common'，验证保留稀有宠同时维持安全上限
    const ctxB = createContext(1_700_000_000_000, () => 0.5);
    ctxB.economy.updateSettings({ autoMeltMaxRarity: 'common' });
    ctxB.pets.toggleAutoMelt();
    // 塞入 2 只 epic（不应被 common 过滤的 Auto-Melt 熔掉）
    ctxB.pets.addPet('w1_monkey', 'normal');
    ctxB.pets.addPet('w1_dino', 'normal');
    for (let i = 0; i < 1000; i += 1) {
      const sp = w1List[i % 4];
      ctxB.pets.addPet(sp.id, 'normal');
      assert.ok(
        ctxB.save.pets.length <= FEED_PET_CONFIG.maxInventoryCapacity,
        `Auto-Melt 模式下库存 ${ctxB.save.pets.length} 不得突破 100 硬上限`
      );
    }
    assert.ok(
      ctxB.save.pets.some((p) => p.speciesId === 'w1_dino'),
      'autoMeltMaxRarity=common 时应妥善保留 epic 恐龙不误熔'
    );
    const strongest = ctxB.pets.getStrongestPet(true);
    assert.ok(strongest && strongest.feedExp > 0, 'Auto-Melt 熔炼应将经验灌注到主力出战宠');
    assert.ok(ctxB.economy.getCoins() > 0, 'Auto-Melt 熔炼应产生兜底金币');
  });

  // ==========================================================================
  // 测试 3：0 Coins 永不死锁
  // ==========================================================================
  runTest('3. 0 Coins 且空背包状态永不死锁', () => {
    const { save, economy, pets, farm } = createContext();
    assert.equal(economy.getCoins(), 0);
    assert.equal(save.pets.length, 0);
    assert.equal(economy.canAlwaysProgressZeroCoins(), true);

    assert.equal(economy.buySnowballUpgrade('initial_radius').reason, 'insufficient_coins');
    const capture = pets.capturePetsFromBall([
      { speciesId: 'w1_penguin', mutation: 'normal' },
      { speciesId: 'w1_sheep', mutation: 'normal' },
    ]);
    assert.equal(capture.addedCount, 2);
    assert.ok(economy.getTotalCoinsPerSec() > 0, '0 成本粘宠上阵后应立刻产生正秒产');

    for (let t = 0; t < 5; t += 0.5) {
      farm.update(0.5, { isPlayerNearHome: true });
    }
    const dispatch = farm.manualDispatchSleigh();
    assert.equal(dispatch.dispatched, true);
    assert.ok(economy.getCoins() > 0);
  });

  // ==========================================================================
  // 测试 4：Pass A × B × C × D 乘区严格正交无互噬
  // ==========================================================================
  runTest('4. Pass A × B × C × D 乘区严格正交无互噬', () => {
    const ctx = createContext(1_700_000_000_000, () => 0.05);
    const { save, economy, pets, farm, events, monetization } = ctx;
    monetization.grantTestRobux(2000);

    pets.addPet('w1_dragon', 'normal');
    const baseManualGrowth = economy.getEffectiveRollGrowthMultiplier(true);
    const baseAutoGrowth = economy.getEffectiveRollGrowthMultiplier(false);
    const baseManualSpeed = economy.getEffectiveMoveSpeed(false);
    const baseAutoSpeed = economy.getEffectiveMoveSpeed(true);
    const baseCoinsPerSec = economy.getTotalCoinsPerSec();
    const baseSlots = economy.getMaxEquipSlots();

    assert.equal(monetization.buySku('pass_a').success, true);
    assert.equal(economy.getEffectiveRollGrowthMultiplier(true), Number((baseManualGrowth * 2).toFixed(2)));
    assert.equal(economy.getEffectiveRollGrowthMultiplier(false), baseAutoGrowth, 'Pass A 不得加速 Auto 膨胀');
    assert.equal(economy.getEffectiveMagnetBonusPct(0), 0.5);
    assert.equal(economy.getGlobalMultiplierBreakdown().passCMultiplier, 1, 'Pass A 不得激活 Pass C 全局金币乘区');
    assert.equal(economy.getPrestigeTier(), 1, '消费 199 R$ 应顺带触发 Prestige Tier 1 (+10% 金币)');
    assert.equal(
      economy.getTotalCoinsPerSec(),
      Number((baseCoinsPerSec * 1.1).toFixed(2)),
      'Pass A 不得篡改全局金币乘区（仅叠加 Tier 1 正交 +10%）'
    );

    assert.equal(monetization.buySku('pass_b').success, true);
    assert.equal(economy.getEffectiveMoveSpeed(true), Number((baseAutoSpeed * 2).toFixed(2)));
    assert.equal(economy.getEffectiveMoveSpeed(false), baseManualSpeed, 'Pass B 不得改变手操移速');
    assert.equal(farm.getSleighState().autoCooldownTotalSec, 0, 'Pass B 应解除 45s 发车冷却');
    events.setInAfkCircle(true);
    assert.equal(events.getAfkCircleState().maxStacks, PLAZA_CONFIG.afkMaxStacksPassB);
    const bBreak = economy.getGlobalMultiplierBreakdown();
    assert.equal(bBreak.passCMultiplier, 1, 'Pass B 不得激活 Pass C 全局金币乘区');
    assert.equal(economy.getPrestigeTier(), 2, '累计消费 498 R$ 应升至 Prestige Tier 2 (+25% 金币, +10% 宠率)');
    assert.equal(bBreak.prestigeCoinsMultiplier, 1.25);
    assert.equal(bBreak.prestigePetRateMultiplier, 1.1);
    assert.equal(
      economy.getTotalCoinsPerSec(),
      Number((baseCoinsPerSec * 1.25 * 1.1 * bBreak.afkCircleMultiplier).toFixed(2)),
      'Pass B 不得篡改全局金币乘区（仅叠加 Tier 2 正交 +25% × +10%）'
    );

    assert.equal(monetization.buySku('pass_c').success, true);
    assert.equal(economy.getMaxEquipSlots(), baseSlots + 2);
    assert.equal(economy.getPrestigeTier(), 3, '累计消费 897 R$ 应升至 Prestige Tier 3 (+50% 金币, +10% 宠率)');
    const cBreak = economy.getGlobalMultiplierBreakdown();
    assert.equal(cBreak.roomServerAuraMultiplier, 1.05, 'Tier 3 自带 +5% 同服共享光环');
    assert.equal(
      economy.getTotalCoinsPerSec(),
      Number((baseCoinsPerSec * 2 * 1.5 * 1.1 * 1.05 * cBreak.afkCircleMultiplier).toFixed(2)),
      'Pass C 2x 与 Prestige Tier 3 (+50% × +10% × +5% 光环) 应严格正交相乘'
    );
    assert.equal(economy.getEffectiveRollGrowthMultiplier(true), Number((baseManualGrowth * 2).toFixed(2)));
    assert.equal(economy.getEffectiveMoveSpeed(true), Number((baseAutoSpeed * 2).toFixed(2)));

    assert.equal(getSizeTierForExp(3500, false), 'Mega', '无 Pass D 时最高止步 Mega');
    assert.equal(monetization.buySku('pass_d').success, true);
    assert.equal(getSizeTierForExp(3500, true), 'Titan', '拥有 Pass D 后可突破至 Titan');

    for (let i = 0; i < 3; i += 1) {
      pets.addPet('w1_penguin', 'normal', { skipAutoFunnel: true });
    }
    const mergeRes = pets.mergeThreeToOne('w1_penguin', 'normal', 0);
    assert.ok(mergeRes && mergeRes.jumpedTwoStars && mergeRes.newStar === 2, 'Pass D 应触发 0★->2★ 跳星暴击');

    const robuxBefore = monetization.getRobuxBalance();
    assert.equal(monetization.buySku('pass_c').reason, 'already_owned');
    assert.equal(monetization.getRobuxBalance(), robuxBefore);
    assert.equal(save.ownedPasses.length, 4);
  });

  // ==========================================================================
  // 测试 5：无损圣诞树转生绝不清空宠物、图鉴、世界、任务、签到与成就称号
  // ==========================================================================
  runTest('5. 无损圣诞树转生保留全部宠物、图鉴、世界、任务/签到/成就/设置', () => {
    const { save, economy, pets, farm, quests, calendar, achievements } = createContext();
    pets.addPet('w1_dragon', 'aurora');
    pets.addPet('w1_yeti', 'gold');
    save.unlockedWorlds.push('w2');
    save.maxStarSpeciesIds.push('w1_penguin');
    economy.addCoins(10_000_000);
    economy.buySnowballUpgrade('move_speed');

    quests.recordStat('pop_count', 10);
    calendar.claimDay(1);
    achievements.evaluateAchievements();
    achievements.equipTitle('title_icebreaker');

    assert.equal(farm.canRebirthTree(), false);
    assert.equal(farm.rebirthTree().reason, 'tree_level_too_low');

    while (save.treeLevel < TREE_UPGRADE_CONFIG.rebirthRequiredTreeLevel) {
      const up = farm.upgradeTree();
      assert.equal(up.success, true);
    }

    const petsBefore = save.pets.map((p) => p.uid);
    const codexBefore = [...save.discoveredSpeciesIds];
    const maxStarBefore = [...save.maxStarSpeciesIds];
    const worldsBefore = [...save.unlockedWorlds];
    const speedLevelBefore = save.upgrades.moveSpeedLevel;
    const slotsBefore = economy.getMaxEquipSlots();

    const rebirth = farm.rebirthTree();
    assert.equal(rebirth.success, true);
    assert.equal(save.treeLevel, 1);
    assert.equal(save.rebirthCount, 1);
    assert.equal(economy.getMaxEquipSlots(), slotsBefore + 1);
    assert.equal(economy.getGlobalMultiplierBreakdown().rebirthMultiplier, 2);

    assert.deepEqual(save.pets.map((p) => p.uid), petsBefore);
    assert.deepEqual(save.discoveredSpeciesIds, codexBefore);
    assert.deepEqual(save.maxStarSpeciesIds, maxStarBefore);
    assert.deepEqual(save.unlockedWorlds, worldsBefore);
    assert.equal(save.upgrades.moveSpeedLevel, speedLevelBefore);
    assert.deepEqual(save.calendar.claimedDays, [1], '转生不得重置签到记录');
    assert.equal(save.equippedTitle, 'title_icebreaker', '转生不得清空已佩戴称号');
    assert.ok(save.unlockedAchievementIds.includes('ach_icebreaker'), '转生不得清空已解锁成就');
  });

  // ==========================================================================
  // 测试 6：离线巨型皮纳塔时间上限、产速公式与一脚踢爆
  // ==========================================================================
  runTest('6. 离线巨型皮纳塔时间上限与公式校验', () => {
    const baseTs = 1_700_000_000_000;

    const shortCtx = createContext(baseTs);
    assert.equal(shortCtx.farm.evaluateOfflinePinata(baseTs + 20_000), null);

    const freeCtx = createContext(baseTs);
    freeCtx.pets.addPet('w1_dragon', 'normal');
    const rateFree = freeCtx.economy.getTotalCoinsPerSec();
    const freePinata = freeCtx.farm.evaluateOfflinePinata(baseTs + 5 * 3600 * 1000);
    assert.ok(freePinata);
    assert.equal(freePinata.cappedHours, FREE_BASELINE_CONFIG.freeOfflineCapHours);
    assert.equal(
      freePinata.accumulatedCoins,
      Math.round(3 * 3600 * rateFree * FREE_BASELINE_CONFIG.offlineYieldMultiplier)
    );

    const vipCtx = createContext(baseTs);
    vipCtx.monetization.grantTestRobux(1000);
    vipCtx.monetization.buySku('pass_b');
    vipCtx.monetization.buySku('pass_c');
    vipCtx.pets.addPet('w1_dragon', 'normal');
    const rateVip = vipCtx.economy.getTotalCoinsPerSec();
    const vipPinata = vipCtx.farm.evaluateOfflinePinata(baseTs + 15 * 3600 * 1000);
    assert.ok(vipPinata);
    assert.equal(vipPinata.cappedHours, PASS_CONFIGS.pass_b.effects.offlineCapHours);
    assert.equal(
      vipPinata.accumulatedCoins,
      Math.round(
        12 *
          3600 *
          rateVip *
          FREE_BASELINE_CONFIG.offlineYieldMultiplier *
          (PASS_CONFIGS.pass_c.effects.offlineStorageMultiplier ?? 2)
      )
    );
    assert.ok(vipPinata.ballDiameter <= 28 && vipPinata.ballDiameter >= 3.8);

    const pureRes = calculateOfflinePinata(vipCtx.save, rateVip, baseTs + 15 * 3600 * 1000);
    assert.deepEqual(pureRes, vipPinata);

    const kick = vipCtx.farm.kickOfflinePinata(baseTs + 15 * 3600 * 1000);
    assert.equal(kick.success, true);
    assert.equal(kick.coinsAwarded, vipPinata.accumulatedCoins);
    assert.equal(vipCtx.farm.getPendingOfflinePinata(), null);
    assert.equal(vipCtx.economy.getCoins(), vipPinata.accumulatedCoins);
  });

  // ==========================================================================
  // 测试 7：雪橇发车折扣/红包、偷货雪熊、Boss战、全服共生事件联动
  // ==========================================================================
  runTest('7. 雪橇发车、偷货雪熊 5x、50m Boss 与全服共生事件联动校验', () => {
    const { save, economy, pets, farm, events, monetization } = createContext();
    pets.addPet('w1_dragon', 'normal');

    let lastAutoDispatch = null;
    farm.setCallbacks({
      onSleighDispatched: (res) => {
        if (res.mode === 'auto_free') lastAutoDispatch = res;
      },
    });
    farm.addSleighPendingCoins(1000, 3);
    const manualRes = farm.manualDispatchSleigh();
    assert.equal(manualRes.dispatched, true);
    assert.equal(manualRes.coinsAwarded, 1500);

    farm.addSleighPendingCoins(1000, 3);
    for (let t = 0; t < 46; t += 0.5) {
      farm.update(0.5, { isPlayerNearHome: false });
    }
    assert.ok(lastAutoDispatch, '45s 冷却结束后应触发免费自动发车');
    assert.equal(
      lastAutoDispatch.coinsAwarded,
      Math.round(lastAutoDispatch.rawCoins * FREE_BASELINE_CONFIG.freeAutoSleighYieldRate)
    );

    const bear1 = events.spawnThiefBear({ worldId: 'w1' });
    assert.equal(bear1.active, true);
    for (let i = 0; i < 3; i += 1) {
      assert.equal(events.clickThiefBear().caught, false);
    }
    const finalClick = events.clickThiefBear();
    assert.equal(finalClick.caught, true);
    assert.equal(finalClick.coinsAwarded, bear1.rewardCoins);

    const coinsBeforeEscape = economy.getCoins();
    const petCountBeforeEscape = save.pets.length;
    events.spawnThiefBear({ worldId: 'w1' });
    for (let t = 0; t < 25; t += 0.5) {
      events.update(0.5);
    }
    assert.equal(events.getThiefBearState().active, false);
    assert.equal(economy.getCoins(), coinsBeforeEscape);
    assert.equal(save.pets.length, petCountBeforeEscape);

    events.summonOrJoinBoss();
    assert.equal(events.getBossState().active, true);
    const hitRes = events.damageBoss(PLAZA_CONFIG.bossMaxHp, true);
    assert.equal(hitRes.defeated, true);
    assert.ok(hitRes.result && hitRes.result.coinsAwarded > 0);
    assert.equal(hitRes.result.contributionPct, 100);

    monetization.grantTestRobux(500);
    const wishRes = monetization.buySku('dev_wish_star');
    assert.equal(wishRes.success, true);
    assert.equal(save.treeLevel, 3);
    assert.equal(monetization.getTopGifterName(), 'Snowballer');
    assert.equal(events.isEventActive('wish_star'), true);

    const feastRes = monetization.buySku('dev_feast_meal');
    assert.equal(feastRes.success, true);
    assert.ok(save.pets[0].feedExp >= 600);
  });

  // ==========================================================================
  // 测试 8：递进任务系统 (QuestManager)
  // ==========================================================================
  runTest('8. 递进任务系统追踪、领奖防重与批量全领校验', () => {
    const { save, economy, pets, quests } = createContext();
    assert.equal(QUEST_CONFIG_LIST.length, 12, '任务配置应含 12 条递进任务');
    pets.addPet('w1_penguin', 'normal');

    // 未完成不可领奖
    assert.equal(quests.claimQuest('q01_first_pop').reason, 'incomplete');
    assert.equal(quests.getClaimableQuestCount(), 0);

    // 触发统计后可领奖，且不重复发奖
    quests.recordStat('pop_count', 1);
    quests.recordStat('stick_pet_count', 8);
    assert.equal(quests.getClaimableQuestCount(), 2);

    const claim1 = quests.claimQuest('q01_first_pop');
    assert.equal(claim1.success, true);
    assert.equal(claim1.coinsAwarded, 350);
    assert.equal(claim1.feastExpAwarded, 100);
    assert.ok(save.pets[0].feedExp >= 100, '任务超级加餐应真实增加宠物 EXP');
    assert.equal(quests.claimQuest('q01_first_pop').reason, 'already_claimed');

    // 一键全领剩余可领任务
    const robuxBefore = save.robuxBalance;
    const batch = quests.claimAllQuests();
    assert.equal(batch.claimedCount, 1);
    assert.equal(batch.totalRobux, 25);
    assert.equal(save.robuxBalance, robuxBefore + 25);
    assert.ok(economy.getCoins() >= 1150);
  });

  // ==========================================================================
  // 测试 9：12 日圣诞签到系统 (CalendarManager)
  // ==========================================================================
  runTest('9. 12 日圣诞签到日历、29 R$ 补签、D3 彩虹拖尾与 D12 绝版星云冰龙', () => {
    const { save, calendar } = createContext();
    assert.equal(CALENDAR_DAYS_CONFIG.length, 12);

    // 未解锁第 2 天，不补签不可领
    assert.equal(calendar.claimDay(2, false).reason, 'locked');

    // 第 1 天正常领取 +2,500 Coins
    const d1 = calendar.claimDay(1, false);
    assert.equal(d1.success, true);
    assert.equal(d1.coinsAwarded, 2500);
    assert.equal(calendar.claimDay(1, false).reason, 'already_claimed');

    // 使用 29 R$ 补签第 3 天：永久解锁彩虹拖尾
    const robuxBefore = save.robuxBalance;
    const d3 = calendar.claimDay(3, true);
    assert.equal(d3.success, true);
    assert.equal(d3.robuxSpent, CALENDAR_CATCH_UP_COST_ROBUX);
    assert.equal(d3.unlockedRainbowTrail, true);
    assert.equal(save.robuxBalance, robuxBefore - CALENDAR_CATCH_UP_COST_ROBUX);
    assert.equal(save.calendar.unlockedRainbowTrail, true);

    // 推进至第 12 天并领取绝版神话星云冰龙 + 跨年传奇称号
    for (let i = 0; i < 10; i += 1) {
      calendar.unlockNextDay();
    }
    const d7 = calendar.claimDay(7, false);
    assert.equal(d7.success, true);
    assert.equal(d7.speciesGranted, 'w1_snowfox');

    const d12 = calendar.claimDay(12, false);
    assert.equal(d12.success, true);
    assert.equal(d12.speciesGranted, 'calendar_nebula_dragon');
    assert.equal(d12.titleUnlocked, 'title_newyear_legend');
    assert.ok(save.pets.some((p) => p.speciesId === 'calendar_nebula_dragon' && p.mutation === 'aurora'));
    assert.ok(save.discoveredSpeciesIds.includes('calendar_nebula_dragon'));
    assert.ok(save.unlockedTitleIds.includes('title_newyear_legend'));
  });

  // ==========================================================================
  // 测试 10：成就全局乘区 + 称号穿戴 + 系统设置更新
  // ==========================================================================
  runTest('10. 成就全局金币乘区、称号穿戴与系统设置校验', () => {
    const { save, economy, quests, achievements } = createContext();
    assert.equal(ACHIEVEMENT_LIST.length, 9);

    // 未解锁称号不能穿戴
    assert.equal(achievements.equipTitle('title_bear_hunter'), false);

    // 触发两项成就：10 次炸球 (+3%) & 5 只雪熊 (+5%) => 合计 +8% (1.08x)
    quests.recordStat('pop_count', 10);
    quests.recordStat('catch_thief_bear', 5);
    const unlocked = achievements.evaluateAchievements();
    assert.equal(unlocked.length, 2);
    assert.equal(achievements.getGlobalCoinsBonusPct(), 0.08);
    assert.equal(economy.getGlobalMultiplierBreakdown().achievementMultiplier, 1.08);

    // 已解锁称号可正常穿戴
    assert.equal(achievements.equipTitle('title_bear_hunter'), true);
    assert.equal(achievements.getEquippedTitle(), 'title_bear_hunter');

    // 系统设置更新（与 SoundEngine / 粒子画质 / Auto-Melt 稀有度联动）
    const nextSettings = economy.updateSettings({
      bgmVolume: 0.85,
      sfxVolume: 0.25,
      particlesQuality: 'medium',
      showOtherBalls: false,
      autoMeltMaxRarity: 'epic',
    });
    assert.equal(nextSettings.bgmVolume, 0.85);
    assert.equal(nextSettings.sfxVolume, 0.25);
    assert.equal(nextSettings.particlesQuality, 'medium');
    assert.equal(nextSettings.showOtherBalls, false);
    assert.equal(save.settings.autoMeltMaxRarity, 'epic');

    // Round 5 新增：一键预览解锁全 4 世界不扣金币且幂等
    const coinsBeforePreview = economy.getCoins();
    const newlyUnlocked = economy.unlockAllWorldsForPreview();
    assert.deepEqual(newlyUnlocked, ['w2', 'w3', 'w4']);
    assert.deepEqual(save.unlockedWorlds, ['w1', 'w2', 'w3', 'w4']);
    assert.equal(economy.getCoins(), coinsBeforePreview);
    assert.deepEqual(economy.unlockAllWorldsForPreview(), []);
  });

  // ==========================================================================
  // 测试 11：旧版 localStorage 存档向后兼容迁移校验
  // ==========================================================================
  runTest('11. 旧版本存档（缺失 quests/calendar/achievements/settings）无缝迁移', () => {
    const legacySave = {
      version: 1,
      coins: 12345,
      totalCoinsEarned: 67890,
      robuxBalance: 500,
      totalRobuxSpent: 149,
      currentWorld: 'w2',
      unlockedWorlds: ['w1', 'w2'],
      pets: [],
      discoveredSpeciesIds: ['w1_penguin'],
      maxStarSpeciesIds: [],
      treeLevel: 5,
      rebirthCount: 0,
      upgrades: { initialRadiusLevel: 2, rollGrowthLevel: 2, moveSpeedLevel: 1 },
      ownedPasses: ['pass_a'],
      starterPackPurchased: true,
      autoRollEnabled: false,
      autoMeltEnabled: true,
      muted: false,
      lastSaveTimestamp: 1_700_000_000_000,
      firstPopCompleted: true,
      starterOfferShown: true,
    };

    // 模拟浏览器 localStorage 供 SaveManager.load 读取旧存档
    const storageMap = new Map();
    globalThis.localStorage = {
      getItem: (k) => storageMap.get(k) ?? null,
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
    };
    const saveMgr = new SaveManager('qa_legacy_test_key');
    globalThis.localStorage.setItem('qa_legacy_test_key', JSON.stringify(legacySave));

    const migrated = saveMgr.load(1_700_000_050_000);
    assert.equal(migrated.coins, 12345);
    assert.equal(migrated.currentWorld, 'w2');
    assert.deepEqual(migrated.quests.claimedQuestIds, []);
    assert.equal(migrated.quests.stats.total_coins, 67890);
    assert.equal(migrated.quests.stats.tree_level, 5);
    assert.equal(migrated.quests.stats.discover_species, 1);
    assert.equal(migrated.quests.stats.unlock_world_count, 2);
    assert.equal(migrated.calendar.dayIndex, 1);
    assert.deepEqual(migrated.unlockedAchievementIds, []);
    assert.equal(migrated.equippedTitle, 'title_none');
    assert.deepEqual(migrated.settings, DEFAULT_GAME_SETTINGS);

    // 迁移后可立刻无缝接入所有新管理器
    const econ = new EconomyManager(migrated);
    const petMgr = new PetManager(migrated, econ);
    const qMgr = new QuestManager(migrated, econ, petMgr);
    const aMgr = new AchievementManager(migrated, qMgr);
    assert.equal(qMgr.getMetricValue('total_coins'), 67890);
    assert.equal(aMgr.getEquippedTitle(), 'title_none');
    assert.ok(Array.isArray(migrated.thankedEventIds), '旧存档迁移应补全 thankedEventIds 数组');
  });

  runTest('12. V2 大佬 Prestige Tier 0..4、Sticky Fever +25%、NextGoal 状态机与全服感谢验证', () => {
    // 1) Prestige Tier 0..4 配置与消费阈值校验
    assert.equal(PRESTIGE_TIERS_CONFIG.length, 5);
    assert.equal(getPrestigeTierForSpent(0).tier, 0);
    assert.equal(getPrestigeTierForSpent(49).tier, 1);
    assert.equal(getPrestigeTierForSpent(249).tier, 2);
    assert.equal(getPrestigeTierForSpent(599).tier, 3);
    assert.equal(getPrestigeTierForSpent(1000).tier, 4);
    assert.equal(getNextPrestigeTier(4), null);

    const { save, economy, pets, farm, events } = createContext();
    const tierUpEvents = [];
    const broadcasts = [];
    const shop = new MonetizationManager(save, pets, farm, events, {
      onPrestigeTierUp: (ev) => tierUpEvents.push(ev),
      onServerSymbiosisEvent: (b) => broadcasts.push(b),
    });

    // 2) Pass C 与 Prestige Tier 4 + 房间光环严格正交，且 Tier 4 拥有 +25% Boss 伤害加成
    shop.grantTestRobux(2000);
    assert.equal(shop.buySku('pass_c').success, true); // 消费 299 -> Tier 2 (249+)
    assert.equal(economy.getPrestigeTier(), 2);
    assert.equal(economy.getBossDamageMultiplier(), 1.0);

    // 继续消费到 >= 1000 R$ 晋升 Tier 4 (299 + 199 + 249 + 149 + 149 = 1045)
    assert.equal(shop.buySku('pass_b').success, true); // 498 -> Tier 2
    assert.equal(shop.buySku('pass_d').success, true); // 747 -> Tier 3
    assert.equal(economy.getPrestigeTier(), 3);
    assert.equal(shop.buySku('pass_a').success, true); // 896 -> Tier 3
    assert.equal(shop.buyDevProduct('dev_wish_star').success, true); // 1045 -> Tier 4
    assert.equal(economy.getPrestigeTier(), 4);
    assert.equal(economy.getBossDamageMultiplier(), 1.25);
    assert.ok(tierUpEvents.length >= 3, '消费跨档位应触发 onPrestigeTierUp');

    const mult = economy.getGlobalMultiplierBreakdown({
      afkStacks: 0,
      isAuroraParty: false,
      roomServerAuraPct: 0.1,
    });
    assert.equal(mult.passCMultiplier, 2);
    assert.equal(mult.prestigeCoinsMultiplier, 2.0); // 1 + 1.0
    assert.equal(mult.prestigePetRateMultiplier, 1.1); // 1 + 0.1
    assert.equal(mult.roomServerAuraMultiplier, 1.1); // 1 + 0.1
    const expectedTotal =
      mult.treeMultiplier *
      mult.rebirthMultiplier *
      mult.codexMaxStarMultiplier *
      mult.achievementMultiplier *
      mult.afkCircleMultiplier *
      mult.passCMultiplier *
      mult.auroraPartyMultiplier *
      mult.prestigeCoinsMultiplier *
      mult.prestigePetRateMultiplier *
      mult.roomServerAuraMultiplier;
    assert.ok(Math.abs(mult.totalMultiplier - expectedTotal) < 1e-6, 'Prestige 与 Pass 必须严格正交相乘');

    // 3) Sticky Fever 炸球 +25% 奖励校验
    const normalPop = farm.collectPinataPop({
      stuckPetCount: 4,
      stuckFoodCount: 3,
      diameter: 6,
      worldTierMult: 1,
      feverActive: false,
    });
    const feverPop = farm.collectPinataPop({
      stuckPetCount: 4,
      stuckFoodCount: 3,
      diameter: 6,
      worldTierMult: 1,
      feverActive: true,
    });
    assert.equal(normalPop.feverBonusCoins, 0);
    assert.equal(feverPop.feverActive, true);
    assert.equal(feverPop.feverBonusCoins, Math.round(feverPop.baseCoins * 0.25));
    assert.equal(feverPop.totalCoins, feverPop.baseCoins + feverPop.feverBonusCoins);
    assert.equal(feverPop.sleighInjectedCoins, Math.round(feverPop.totalCoins * 0.35));

    // 4) computeUpgradeFlags & computeNextGoal 优先级状态机校验
    const ctx2 = createContext();
    // 默认：先滚雪球 (roll) — V6.6 62m 起跑门引导文案
    const goalRoll = ctx2.economy.computeNextGoal({ stuckPetCount: 0, maxStickCapacity: 12 });
    assert.equal(goalRoll.actionType, 'roll');
    assert.ok(goalRoll.text.includes('62m') && !goalRoll.text.includes('冰墙') && !goalRoll.text.includes('传送门'));
    // 粘满 12 只：优先回基地炸球 (pop)
    assert.equal(ctx2.economy.computeNextGoal({ stuckPetCount: 12, maxStickCapacity: 12 }).actionType, 'pop');
    // 金币足够升级雪球但不够解锁 W2（未粘满）
    ctx2.economy.addCoins(200);
    const flags = ctx2.economy.computeUpgradeFlags();
    assert.equal(flags.canUpgradeAnySnowball, true);
    assert.equal(flags.hasUpgradeableAction, true);
    assert.equal(
      ctx2.economy.computeNextGoal({ stuckPetCount: 2, maxStickCapacity: 12 }).actionType,
      'upgrade_snowball'
    );
    // 金币足够解锁 W2 (15000) -> unlock_world 优先于 upgrade_snowball
    ctx2.economy.addCoins(20000);
    const goalUnlock = ctx2.economy.computeNextGoal({ stuckPetCount: 2, maxStickCapacity: 12 });
    assert.equal(goalUnlock.actionType, 'unlock_world');
    assert.ok(goalUnlock.text.includes('L-4') && !goalUnlock.text.includes('传送门'));
    // 圣诞树达到 25 级 -> rebirth 优先于 unlock_world
    ctx2.save.treeLevel = 25;
    assert.equal(
      ctx2.economy.computeNextGoal({ stuckPetCount: 2, maxStickCapacity: 12 }).actionType,
      'rebirth'
    );

    // 5) 全服 Dev Product 奇观巨兽高度 (28m/35m/45m) + 一键感谢领赏（每场限领 1 次）
    const p1 = shop.buyDevProduct('dev_gold_rain');
    const p2 = shop.buyDevProduct('dev_aurora_party');
    const p3 = shop.buyDevProduct('dev_wish_star');
    assert.equal(p1.success && p2.success && p3.success, true);
    assert.deepEqual(
      broadcasts.map((b) => b.colossusHeightMeters),
      [45, 28, 35, 45]
    );

    const petA = pets.addPet('w1_dragon', 'normal');
    pets.equipPet(petA.uid);
    const coinsBeforeThank = economy.getCoins();
    const thank1 = shop.thankCurrentServerEvent();
    assert.equal(thank1.success, true);
    assert.equal(thank1.coinsAwarded, 50); // w1 worldMult = 1 -> 50 * 1
    assert.equal(thank1.feastExpAwarded, 10);
    assert.equal(economy.getCoins(), coinsBeforeThank + 50);
    // 同一场活动重复点击感谢必须幂等拦截
    const thank2 = shop.thankCurrentServerEvent();
    assert.equal(thank2.success, false);
    assert.equal(thank2.reason, 'already_thanked');
  });

  // ==========================================================================
  // 测试 13：正式版 LiveOps — 8 档在线时长礼包、捏脸档案清洗与旧存档兼容
  // ==========================================================================
  runTest('13. 正式版 LiveOps：8 档在线时长礼包、捏脸清洗、第 43 宠与旧档迁移', () => {
    const t0 = 1_700_000_000_000;
    const { save, economy, pets } = createContext(t0);
    const liveOps = new LiveOpsManager(save, economy, pets);

    assert.equal(AVATAR_PRESETS.length, 6);
    assert.equal(PLAYTIME_REWARDS_CONFIG.length, 8);

    // 未点进游戏前 tick 不得累计在线时长
    liveOps.tick(10, false, t0 + 10_000);
    assert.equal(save.playtimeSeconds, 0);

    // 进局后累计，并验证单步 clamp 5s
    liveOps.tick(4, true, t0 + 14_000);
    assert.equal(save.playtimeSeconds, 4);

    // 捏脸与昵称清洗（去控制符、限 16 字、空回退 Snowballer）
    const pClean = liveOps.updateProfile('  \u0007SuperLongSnowballHero2026  ', 'gold_vip');
    assert.equal(pClean.playerName.length, 16);
    assert.equal(pClean.avatarPresetId, 'gold_vip');
    const pFallback = liveOps.updateProfile('   \u0000\n ', 'nonexistent');
    assert.equal(pFallback.playerName, 'Snowballer');
    assert.equal(pFallback.avatarPresetId, 'classic_santa');

    // 未满 60s 不得领取 pt_1；满 60s 可领取，防重复领取
    assert.equal(liveOps.claimPlaytimeReward('pt_1').ok, false);
    save.playtimeSeconds = 60;
    assert.equal(liveOps.getClaimablePlaytimeCount(), 1);
    const pt1 = liveOps.claimPlaytimeReward('pt_1');
    assert.equal(pt1.ok, true);
    assert.equal(pt1.coinsAwarded, 1200);
    assert.equal(pt1.spinTicketsAwarded, 1);
    assert.equal(liveOps.claimPlaytimeReward('pt_1').ok, false);

    // 满 3600s 领取第 8 档赠送第 43 只绝版极光姜饼糖霜翼龙 + 1,000,000 金币（无虚假 R$ 券）
    save.playtimeSeconds = 3600;
    const pt8 = liveOps.claimPlaytimeReward('pt_8');
    assert.equal(pt8.ok, true);
    assert.equal(pt8.speciesGranted, 'playtime_ginger_dragon');
    assert.equal(pt8.coinsAwarded, 1000000);
    assert.equal(pt8.robuxAwarded, 0);
    assert.ok(save.pets.some((p) => p.speciesId === 'playtime_ginger_dragon' && p.mutation === 'aurora'));
    assert.equal(liveOps.getLastDiscovery()?.speciesId, 'playtime_ginger_dragon');

    // 旧存档迁移应自动补齐全部 Launch Edition LiveOps 默认字段（含 3 种体验药水各 1 瓶）
    const oldSave = {
      version: 1,
      coins: 500,
      currentWorld: 'w1',
      unlockedWorlds: ['w1'],
      pets: [],
      codexIds: [],
      maxStarSpeciesIds: [],
      snowballUpgrades: { speed: 1, magnet: 1, capacity: 1 },
      treeLevel: 1,
      rebirthCount: 0,
    };
    const saveMgr = new SaveManager('qa_launch_legacy_key');
    globalThis.localStorage.setItem('qa_launch_legacy_key', JSON.stringify(oldSave));
    const migrated = saveMgr.load(t0);
    assert.equal(migrated.playerName, 'Snowballer');
    assert.equal(migrated.avatarPresetId, 'classic_santa');
    assert.equal(migrated.playtimeSeconds, 0);
    assert.equal(migrated.potionInventory.coins_2x, 1);
    assert.equal(migrated.potionInventory.luck_2x, 1);
    assert.equal(migrated.potionInventory.growth_2x, 1);
    assert.deepEqual(migrated.redeemedCodes, []);
  });

  // ==========================================================================
  // 测试 14：8 扇区幸运大转盘 + 3 种 5 分钟药水正交乘区与过期转化提示
  // ==========================================================================
  runTest('14. 8 扇区幸运大转盘、3 种 5 分钟双倍药水乘法正交与到期转化提示', () => {
    assert.equal(WHEEL_SECTORS_CONFIG.length, 8);
    const weightSum = WHEEL_SECTORS_CONFIG.reduce((s, item) => s + item.weight, 0);
    assert.ok(Math.abs(weightSum - 1.0) < 1e-6, '8 扇区概率权重和必须严格为 1.00');

    const t0 = Date.now();
    const { save, economy, pets, farm, events, monetization } = createContext(t0);
    const liveOps = new LiveOpsManager(save, economy, pets, () => 0.99);

    // 1) coins_2x 与 Pass C (2x) + Prestige 乘法正交，且重复使用延长不超 1800s 上限
    pets.addPet('w1_dragon', 'normal');
    monetization.grantTestRobux(1000);
    monetization.buySku('pass_c'); // Tier 2 (1.25 * 1.1) * Pass C (2)
    const baseCoinsRate = economy.getTotalCoinsPerSec();
    assert.equal(liveOps.usePotion('coins_2x', t0).ok, true);
    assert.equal(economy.getPotionCoinsMultiplier(t0), 2);
    assert.equal(
      economy.getTotalCoinsPerSec(),
      Number((baseCoinsRate * 2).toFixed(2)),
      'coins_2x 必须与 Pass C × Prestige 乘法叠加'
    );

    // 连续喂入 10 瓶药水检验 1800s 封顶
    save.potionInventory.coins_2x = 10;
    for (let i = 0; i < 8; i += 1) {
      liveOps.usePotion('coins_2x', t0);
    }
    assert.equal(liveOps.getPotionRemainingSec('coins_2x', t0), POTION_MAX_DURATION_SEC);

    // 2) growth_2x & luck_2x 倍率校验
    assert.equal(liveOps.usePotion('growth_2x', t0).ok, true);
    assert.equal(economy.getEffectiveRollGrowthMultiplier(true), 2);
    assert.equal(liveOps.usePotion('luck_2x', t0).ok, true);
    assert.equal(pets.getEffectiveMutationLuckMultiplier(false, t0), 2);

    // 3) 到期清理并返回 Pass 转化提示
    const tickExpired = liveOps.tick(1, true, t0 + POTION_MAX_DURATION_SEC * 1000 + 10);
    assert.equal(tickExpired.expiredPotions.length, 3);
    assert.ok(tickExpired.expiredPotions.some((e) => e.upsellPassId === 'pass_c' && e.message.includes('Pass C')));

    // 4) 大转盘免费冷却、头奖 (rng=0.99 -> 极光金铃圣诞神鹿，不泄露未发现40核心图鉴)、转盘券与 29 R$ 兜底
    const freeSpin = liveOps.spinWheel('free', t0);
    assert.equal(freeSpin.ok, true);
    assert.equal(freeSpin.sectorIndex, 7);
    assert.equal(freeSpin.isGrandPrize, true);
    assert.ok(save.pets.some((p) => p.speciesId === 'w1_golden_reindeer' && p.mutation === 'aurora'));
    assert.equal(liveOps.getFreeSpinCooldownSec(t0), FREE_SPIN_COOLDOWN_SEC);
    assert.equal(liveOps.spinWheel('free', t0 + 10_000).ok, false);

    // 券抽 & R$ 兜底
    save.spinTickets = 1;
    assert.equal(liveOps.spinWheel('ticket', t0).ok, true);
    assert.equal(save.spinTickets, 0);
    assert.equal(liveOps.spinWheel('ticket', t0).ok, false);
    const robuxBefore = save.robuxBalance;
    assert.equal(liveOps.spinWheel('robux', t0).ok, true);
    assert.equal(save.robuxBalance, robuxBefore - WHEEL_ROBUX_SPIN_COST);
  });

  // ==========================================================================
  // 测试 15：6 枚节日兑换码大小写防重领 + LiveOpsSnapshot + 昵称全服同步
  // ==========================================================================
  runTest('15. 6 枚节日兑换码防重刷、LiveOpsSnapshot 摘要与全服玩家名同步', () => {
    assert.equal(REDEEM_CODES_CONFIG.length, 6);
    const t0 = 1_700_000_000_000;
    const { save, economy, pets, farm, events, monetization } = createContext(t0);
    const liveOps = new LiveOpsManager(save, economy, pets);

    liveOps.updateProfile('FrostQueen99', 'cyber_neon');
    monetization.setBaselineTopGifter('BotA', 0);
    monetization.grantTestRobux(500);
    monetization.buySku('pass_a');
    assert.equal(monetization.getTopGifterName(), 'FrostQueen99', 'Top Gifter 应读取玩家自定义昵称而非硬编码 You');

    // 小写/混写全部 6 枚兑换码应正常入账并防重领
    assert.equal(liveOps.redeemCode('  xmas2026 ').ok, true);
    assert.equal(liveOps.redeemCode('XMAS2026').ok, false, '已兑换代码必须防重拦截');
    assert.equal(liveOps.redeemCode('snowball').ok, true);
    assert.equal(liveOps.redeemCode('FreePet').ok, true);
    assert.ok(save.pets.some((p) => p.speciesId === 'w1_snowfox' && p.mutation === 'aurora'));
    assert.equal(liveOps.redeemCode('luckyspin').ok, true);
    assert.equal(liveOps.redeemCode('boost2x').ok, true);
    assert.equal(liveOps.redeemCode('vipgift').ok, true);
    assert.equal(liveOps.redeemCode('INVALID999').ok, false);
    assert.equal(save.redeemedCodes.length, 6);

    save.playtimeSeconds = 180; // pt_1 (60s) & pt_2 (180s) 均已可领
    const snap = liveOps.getSnapshot(42, [], t0);
    assert.equal(snap.claimablePlaytimeCount, 2);
    assert.equal(snap.continentProgressPct, 42);
    assert.equal(snap.redeemedCodes.length, 6);
    assert.ok(snap.spinTickets >= 4);
  });

  // ==========================================================================
  // 测试 16：彩蛋首发现幂等性、独立冷却、15s 大头模式与第 44 宠
  // ==========================================================================
  runTest('16. 彩蛋首发现幂等性、冷却防刷、15s 大头倒计时与巨鸭皇第 44 宠', () => {
    assert.equal(EASTER_EGG_CONFIGS.length, 8);
    assert.equal(CORE_CODEX_SPECIES.length, 40);

    const t0 = Date.now();
    const { save, economy, pets, achievements } = createContext(t0);
    const liveOps = new LiveOpsManager(save, economy, pets);
    const eggMgr = new EasterEggManager(save, economy, pets, liveOps, achievements);

    // 红按钮首发现：+800 金币、+1 券、15s 大头模式，并在冷却内拦截重复触发
    const r1 = eggMgr.triggerEgg('egg_do_not_press', 1, t0);
    assert.equal(r1.ok, true);
    assert.equal(r1.isFirstDiscovery, true);
    assert.equal(r1.coinsAwarded, 800);
    assert.equal(r1.spinTicketsAwarded, 1);
    assert.equal(r1.bigHeadDurationSec, 15);
    assert.deepEqual(save.discoveredEasterEggIds, ['egg_do_not_press']);
    assert.ok(eggMgr.getBigHeadRemainingSec(t0 + 5_000) >= 9.9);
    assert.equal(eggMgr.getBigHeadRemainingSec(t0 + 16_000), 0);

    const coinsBeforeCd = economy.getCoins();
    const cdHit = eggMgr.triggerEgg('egg_do_not_press', 1, t0 + 5_000);
    assert.equal(cdHit.ok, false);
    assert.equal(cdHit.reason, 'cooldown');
    assert.equal(economy.getCoins(), coinsBeforeCd, '冷却内二次触发不得重复发币');

    // 冷却结束后重复触发改发 repeatCoins (200) 且不重复写入 discoveredIds
    const repeatHit = eggMgr.triggerEgg('egg_do_not_press', 1, t0 + 19_000);
    assert.equal(repeatHit.ok, true);
    assert.equal(repeatHit.isFirstDiscovery, false);
    assert.equal(repeatHit.coinsAwarded, 200);
    assert.equal(save.discoveredEasterEggIds.length, 1);

    // 墨镜巨鸭皇首发现赠送第 44 只绝版神兽，冷却后按世界倍率发 repeatCoins
    const duckRes = eggMgr.triggerEgg('egg_giant_duck', 1, t0);
    assert.equal(duckRes.ok, true);
    assert.equal(duckRes.speciesGranted, 'secret_sunglasses_duck');
    assert.ok(save.pets.some((p) => p.speciesId === 'secret_sunglasses_duck'));
    const duckRepeatW2 = eggMgr.triggerEgg('egg_giant_duck', 6, t0 + 25_000);
    assert.equal(duckRepeatW2.coinsAwarded, 1500 * 6);
  });

  // ==========================================================================
  // 测试 17：集齐 8/8 彩蛋全奖、+15% 全局金币成就与【整活大师】称号
  // ==========================================================================
  runTest('17. 集齐 8/8 彩蛋自动解锁 ach_prank_master (+15%) 与【整活大师】称号', () => {
    assert.equal(TITLE_CONFIGS.title_prank_master.label, '整活大师');
    assert.ok(ACHIEVEMENT_LIST.some((a) => a.id === 'ach_prank_master' && a.globalCoinsBonusPct === 0.15));

    const t0 = Date.now();
    const { save, economy, pets, achievements } = createContext(t0);
    const liveOps = new LiveOpsManager(save, economy, pets);
    const eggMgr = new EasterEggManager(save, economy, pets, liveOps, achievements);

    let lastRes = null;
    for (const cfg of EASTER_EGG_CONFIGS) {
      lastRes = eggMgr.triggerEgg(cfg.id, 1, t0);
      assert.equal(lastRes.ok, true);
    }

    assert.equal(save.discoveredEasterEggIds.length, 8);
    assert.equal(eggMgr.getDiscoveredIds().length, 8);
    assert.equal(lastRes.completedAllEight, true);
    assert.equal(achievements.getMetricValue('easter_egg_count'), 8);
    assert.ok(save.unlockedAchievementIds.includes('ach_prank_master'));
    assert.ok(save.unlockedTitleIds.includes('title_prank_master'));
    assert.equal(achievements.equipTitle('title_prank_master'), true);
    assert.equal(achievements.getEquippedTitle(), 'title_prank_master');
    assert.ok(economy.getGlobalMultiplierBreakdown().achievementMultiplier >= 1.15);
    assert.equal(CORE_CODEX_SPECIES.length, 40, '集齐彩蛋与第 44 宠后核心图鉴必须严格保持 40 只');
  });

  // ==========================================================================
  // 测试 18：彩蛋旧版存档向后兼容迁移与无效/重复 ID 清洗
  // ==========================================================================
  runTest('18. 彩蛋旧版存档兼容迁移与无效/重复 discoveredEasterEggIds 清洗', () => {
    const t0 = Date.now();
    // 1) 完全缺失 discoveredEasterEggIds 的旧存档
    const saveMgrMissing = new SaveManager('qa_egg_missing_key');
    globalThis.localStorage.setItem(
      'qa_egg_missing_key',
      JSON.stringify({ version: 1, coins: 250 })
    );
    const migratedMissing = saveMgrMissing.load(t0);
    assert.deepEqual(migratedMissing.discoveredEasterEggIds, []);

    // 2) 包含重复项与无效假 ID 的脏存档经 SaveManager 与 EasterEggManager 清洗
    const saveMgrDirty = new SaveManager('qa_egg_dirty_key');
    globalThis.localStorage.setItem(
      'qa_egg_dirty_key',
      JSON.stringify({
        version: 1,
        coins: 100,
        discoveredEasterEggIds: ['egg_do_not_press', 'egg_do_not_press', 'invalid_egg', 'egg_fortune_gong'],
      })
    );
    const migratedDirty = saveMgrDirty.load(t0);
    assert.deepEqual(migratedDirty.discoveredEasterEggIds, ['egg_do_not_press', 'egg_fortune_gong']);

    // 直接构造脏 save 进入 EasterEggManager 也必须去重过滤
    migratedDirty.discoveredEasterEggIds.push('fake_id_xyz', 'egg_do_not_press');
    const econ = new EconomyManager(migratedDirty);
    const petMgr = new PetManager(migratedDirty, econ);
    const liveOps = new LiveOpsManager(migratedDirty, econ, petMgr);
    const qMgr = new QuestManager(migratedDirty, econ, petMgr);
    const aMgr = new AchievementManager(migratedDirty, qMgr);
    const eggMgr = new EasterEggManager(migratedDirty, econ, petMgr, liveOps, aMgr);
    assert.deepEqual(eggMgr.getDiscoveredIds(), ['egg_do_not_press', 'egg_fortune_gong']);
  });

  // ==========================================================================
  // 测试 19：按宠所属世界结算倍率 + 浮岛隔离距离 + 120° 扇面无阻通道
  // ==========================================================================
  runTest('19. 按宠所属世界结算倍率 (W4 回 W1 保 300x)、浮岛 >=2000m 隔离与正北无阻通道', () => {
    const { save, farm } = createContext();
    save.currentWorld = 'w1';

    // 1) FarmManager.computeEffectiveWorldMultiplier 校验
    assert.equal(farm.computeEffectiveWorldMultiplier([], 1), 1, '空球应返回 fallbackWorldMult');
    assert.equal(
      farm.computeEffectiveWorldMultiplier([{ speciesId: 'w4_dragon' }], 1),
      300,
      'W4 宠在 W1 回盘结算必须保持 300x 不掉成 1x'
    );
    assert.equal(
      farm.computeEffectiveWorldMultiplier(
        [{ speciesId: 'w1_penguin' }, { speciesId: 'w4_dragon' }],
        1
      ),
      150.5,
      '混合 W1(1x)+W4(300x) 应取算术平均 150.5x'
    );

    const w4Mult = farm.computeEffectiveWorldMultiplier([{ speciesId: 'w4_dragon' }], 1);
    const popAtW1 = farm.collectPinataPop({
      stuckPetCount: 1,
      stuckFoodCount: 2,
      diameter: 5,
      worldTierMult: w4Mult,
    });
    // rawScore = 1*16 + 2*8 + 5*4 = 52; 52 * 300 = 15600
    assert.equal(popAtW1.baseCoins, 52 * 300, '回 W1 底座炸球仍按 300x 结算 W4 宠');

    // 2) V6.6 十字交叉中央广场 + 4 臂无遮挡前院 + NE Boss 独立擂台 + 轨道边界
    assert.equal(PLAZA_CONFIG.boulevardHalfWidth, 26);
    assert.equal(PLAZA_CONFIG.startLineZ, -62);
    assert.equal(PLAZA_CONFIG.hysteresisWalkZ, -59);
    assert.equal(PLAZA_CONFIG.hysteresisRollZ, -65);
    assert.equal(PLAZA_CONFIG.boulevardSpeedMultiplier, 1.35);

    assert.deepEqual(PLAZA_CONFIG.bossPosition, { x: 52, y: 0, z: -52 });
    assert.deepEqual(PLAZA_CONFIG.campfirePosition, { x: 11, y: 0, z: 9.6 });
    assert.equal(PLAZA_CONFIG.campfireRadius, 5.5);
    assert.deepEqual(PLAZA_CONFIG.podiumPosition, { x: -7.6, y: 0, z: 10.2 });
    assert.deepEqual(PLAZA_CONFIG.shopWheelPosition, { x: -8.6, y: 0, z: -8.6 });
    assert.deepEqual(PLAZA_CONFIG.partyAltarPosition, { x: 7.2, y: 0, z: 9.8 });
    assert.deepEqual(PLAZA_CONFIG.topGifterStatuePosition, { x: -10.8, y: 0, z: 7.6 });
    assert.deepEqual(
      WORLDS_CONFIG.plaza.spawnOffset,
      { x: 0, y: 1.5, z: -46.5 },
      'plaza.spawnOffset 必须严格等于 {0, 1.5, -46.5} 以保证全员出生在 Arm 0 Zone B 前院'
    );

    const slot0 = HOME_BASE_PLOTS[0];
    assert.deepEqual(slot0.snowballStationOffset, { x: -9.8, y: 0.2, z: -5.6 });
    assert.deepEqual(slot0.starterCartOffset, { x: -11.6, y: 0.2, z: -8.8 });
    assert.deepEqual(slot0.crateStationOffset, { x: -9.8, y: 0.2, z: -11.8 });
    assert.deepEqual(slot0.worldSignOffset, { x: -11.2, y: 0.2, z: -14.6 });
    assert.deepEqual(slot0.pinataPadOffset, { x: 10.2, y: 0.15, z: -6.2 });
    assert.deepEqual(slot0.staminaStationOffset, { x: 10.4, y: 0.2, z: -9.6 });
    assert.deepEqual(slot0.vipEaselOffset, { x: 10.8, y: 0.2, z: -13.0 });

    // 3) getWorldBounds 返回合法 V6.6 边界
    assert.deepEqual(getWorldBounds('plaza'), { minX: -232, maxX: 232, minZ: -232, maxZ: 232 });
    for (const wid of PLAYABLE_WORLD_IDS) {
      assert.deepEqual(getWorldBounds(wid), { minX: -68, maxX: 68, minZ: -228, maxZ: -68 });
    }
  });

  // ==========================================================================
  // 测试 20：蹭车红包封顶 1.5x + 10 分钟试用神龙生命周期 + 不污染 40 图鉴
  // ==========================================================================
  runTest('20. 蹭车 1.5x 红包封顶、10 分钟试用神龙生命周期与 40 核心图鉴零污染', () => {
    const t0 = 1_700_000_000_000;
    const { save, economy, pets, farm } = createContext(t0);
    const liveOps = new LiveOpsManager(save, economy, pets);
    economy.setExternalHooks({
      getActiveTrialPet: () => liveOps.getActiveTrialPet(t0),
    });

    // 1) 蹭车红包封顶：仅解锁 W1 (maxUnlockedTierMult = 1) 去 W4 蹭车，传入 hitchhikeCapMult = 1.5
    const maxUnlockedTierMult = 1;
    const hitchhikeCapMult = maxUnlockedTierMult * 1.5;
    const w4PetMult = farm.computeEffectiveWorldMultiplier([{ speciesId: 'w4_dragon' }], 1);
    assert.equal(w4PetMult, 300);

    const cappedPop = farm.collectPinataPop({
      stuckPetCount: 4,
      stuckFoodCount: 4,
      diameter: 8,
      worldTierMult: w4PetMult,
      hitchhikeCapMult,
    });
    // rawScore = 4*16 + 4*8 + 8*4 = 128; capped = 128 * 1.5 = 192 (而非 128 * 300 = 38400)
    assert.equal(cappedPop.baseCoins, Math.round(128 * 1.5), 'W1 玩家蹭车 W4 必须严格封顶 1.5x');

    // 解锁 W2 (6x) 后蹭车 W4 封顶 6 * 1.5 = 9x
    const w2CappedPop = farm.collectPinataPop({
      stuckPetCount: 4,
      stuckFoodCount: 4,
      diameter: 8,
      worldTierMult: w4PetMult,
      hitchhikeCapMult: 6 * 1.5,
    });
    assert.equal(w2CappedPop.baseCoins, Math.round(128 * 9), 'W2 玩家蹭车 W4 必须封顶 9x');

    // 2) 10 分钟 (600s) 试用神龙生命周期 + 产速纳入 + 不污染 40 图鉴与背包
    const trial = liveOps.grantTrialPet('w4_dragon', 'gold', 'w4', 'FrostyBloxer', 600, t0);
    assert.equal(trial.speciesId, 'w4_dragon');
    assert.equal(trial.mutation, 'gold');
    assert.equal(trial.sourceWorldId, 'w4');
    assert.equal(trial.hostName, 'FrostyBloxer');
    assert.equal(trial.expiresAt, t0 + 600_000);

    assert.ok(liveOps.getActiveTrialPet(t0) !== null);
    assert.equal(liveOps.getTrialPetRemainingSec(t0 + 120_000), 480);
    assert.equal(
      economy.getTrialPetCoinsPerSec(trial),
      180,
      'W1 玩家试用 W4 黄金神龙产值必须按最高已解锁世界封顶 (120 * 1 * 1.5 = 180/s)'
    );
    assert.equal(economy.getTotalCoinsPerSec(), 180, '试用神龙在有效期内应计入总秒产');
    assert.equal(save.pets.length, 0, '试用神龙不得写入 save.pets');
    assert.equal(save.discoveredSpeciesIds.length, 0, '试用神龙不得写入 discoveredSpeciesIds');
    assert.equal(CORE_CODEX_SPECIES.length, 40, '核心图鉴必须严格保持 40 只');

    // 过期后自动清理
    assert.equal(liveOps.getActiveTrialPet(t0 + 600_000), null);
    assert.equal(liveOps.getTrialPetRemainingSec(t0 + 600_000), 0);
    assert.equal(save.trialPet, null);

    // 再次发放并通过 tick 到期自动清理
    liveOps.grantTrialPet('w4_dragon', 'normal', 'w4', 'Host2', 60, t0);
    liveOps.tick(1, true, t0 + 61_000);
    assert.equal(save.trialPet, null, 'tick 过期后应自动清理 save.trialPet');

    // 3) _saveCompat.normalizeLoadedSave 清洗损坏/过期存档
    const dirtySave = createDefaultSaveData(t0);
    dirtySave.trialPet = {
      speciesId: 'w4_dragon',
      mutation: 'gold',
      sourceWorldId: 'w4',
      hostName: 'ExpiredHost',
      expiresAt: t0 - 1000,
    };
    dirtySave.lastActiveIslandWorldId = 'invalid_world';
    const normalizedExpired = normalizeLoadedSave(dirtySave, t0);
    assert.equal(normalizedExpired.trialPet, null, '过期 trialPet 应被 normalizeLoadedSave 清洗');
    assert.equal(normalizedExpired.lastActiveIslandWorldId, 'w1', '非法岛屿 ID 应回退 w1');

    const badSpeciesSave = createDefaultSaveData(t0);
    badSpeciesSave.trialPet = {
      speciesId: 'non_existent_pet',
      mutation: 'gold',
      sourceWorldId: 'w4',
      hostName: 'BadHost',
      expiresAt: t0 + 300_000,
    };
    badSpeciesSave.lastActiveIslandWorldId = 'w3';
    const normalizedBad = normalizeLoadedSave(badSpeciesSave, t0);
    assert.equal(normalizedBad.trialPet, null, '不存在的试用宠 speciesId 应被清洗');
    assert.equal(normalizedBad.lastActiveIslandWorldId, 'w3');
  });

  // ==========================================================================
  // 测试 21：V6.6 100% 全宽脆障墙 (118m / 170m) 与 entryFloorDiameter === 0 校验
  // ==========================================================================
  runTest('21. V6.6 100% 全宽封闭脆障墙 (118m/170m) 与 entryFloorDiameter === 0 校验', () => {
    const expectedWallRequirements = {
      w1: [3.0, 4.5],
      w2: [5.5, 6.5],
      w3: [7.5, 8.2],
      w4: [9.0, 9.5],
    };

    for (const wid of PLAYABLE_WORLD_IDS) {
      const cfg = WORLDS_CONFIG[wid];
      assert.equal(cfg.entryFloorDiameter, 0, `${wid}.entryFloorDiameter 在 V6.6 必须为 0（由 L-1 SIZE 决定起始直径）`);

      const walls = cfg.fragileWalls ?? [];
      assert.equal(walls.length, 2, `${wid} 应配置 118m 与 170m 两道全宽脆障墙`);
      assert.equal(walls[0].position.z, -118);
      assert.equal(walls[1].position.z, -170);
      assert.ok(walls[0].size.x >= trackHalfWidth(118) * 2, `${walls[0].id} 必须 100% 封死 118m 赛道全宽`);
      assert.ok(walls[1].size.x >= trackHalfWidth(170) * 2, `${walls[1].id} 必须 100% 封死 170m 赛道全宽`);

      assert.equal(walls[0].requiredDiameter, expectedWallRequirements[wid][0]);
      assert.equal(walls[1].requiredDiameter, expectedWallRequirements[wid][1]);
      for (const wall of walls) {
        assert.ok(wall.boostMultiplier > 1, `${wall.id} boostMultiplier 必须 > 1`);
        assert.ok(wall.boostDurationSec > 0, `${wall.id} boostDurationSec 必须 > 0`);
      }
    }
  });

  // ==========================================================================
  // 测试 22：V6.6 十字 4 臂零重叠净距、中心环岛市集与 8 彩蛋安全校验
  // ==========================================================================
  runTest('22. V6.6 4 臂 32×32m 基地零重叠、中心环岛设施与 8 彩蛋安全校验', () => {
    const plotHalf = 16; // V6.6 32×32m 规整基地 (fwd 26..58, lat -16..+16)

    // 1) 4 座十字辐射基地彼此零重叠且边缘净距 >= 10m
    for (let i = 0; i < HOME_BASE_PLOTS.length; i += 1) {
      for (let j = i + 1; j < HOME_BASE_PLOTS.length; j += 1) {
        const a = HOME_BASE_PLOTS[i];
        const b = HOME_BASE_PLOTS[j];
        const gapX = Math.abs(a.origin.x - b.origin.x) - plotHalf * 2;
        const gapZ = Math.abs(a.origin.z - b.origin.z) - plotHalf * 2;
        const edgeGap = Math.max(gapX, gapZ);
        assert.ok(
          edgeGap >= 10,
          `基地 Slot ${a.slotIndex} (${a.origin.x},${a.origin.z}) 与 Slot ${b.slotIndex} (${b.origin.x},${b.origin.z}) 边缘净距 ${edgeGap}m 必须 >= 10m`
        );
      }
    }

    // 2) 中央环岛市集设施均落在 inner_market (7 < r <= 16)，不撞中心喷泉也不侵入 16..26m 跑圈道
    const hubStalls = [
      { name: 'campfire', pos: PLAZA_CONFIG.campfirePosition },
      { name: 'podium', pos: PLAZA_CONFIG.podiumPosition },
      { name: 'shopWheel', pos: PLAZA_CONFIG.shopWheelPosition },
      { name: 'partyAltar', pos: PLAZA_CONFIG.partyAltarPosition },
      { name: 'topGifterStatue', pos: PLAZA_CONFIG.topGifterStatuePosition },
    ];
    for (const stall of hubStalls) {
      const r = Math.hypot(stall.pos.x, stall.pos.z);
      assert.ok(
        r > HUB_CENTER_RADIUS && r <= HUB_MARKET_RADIUS,
        `广场设施 ${stall.name} (r=${r.toFixed(2)}m) 必须位于 inner_market (7..16m)`
      );
    }

    // 3) NORTH_WORLD_GATES 位于 -62m 起跑门与 -204m 世界主题门
    assert.equal(NORTH_WORLD_GATES.length, 4);
    assert.equal(NORTH_WORLD_GATES[0].position.z, PLAZA_CONFIG.startLineZ);
    assert.equal(NORTH_WORLD_GATES[0].worldId, 'w1');
    for (let i = 1; i < NORTH_WORLD_GATES.length; i += 1) {
      assert.equal(NORTH_WORLD_GATES[i].position.z, -204);
    }

    // 4) w1..w4.zRange.maxZ <= -68 严禁在基地/缓冲区刷野宠糖果
    for (const wid of PLAYABLE_WORLD_IDS) {
      assert.ok(
        WORLDS_CONFIG[wid].zRange.maxZ <= -HYSTERESIS.NO_SPAWN_MIN_FORWARD,
        `${wid}.zRange.maxZ (${WORLDS_CONFIG[wid].zRange.maxZ}) 必须 <= -68`
      );
    }

    // 5) 8 大彩蛋互不碰撞，且不侵入任何 32×32m 基地或加速带/脆障墙中心
    assert.equal(EASTER_EGG_CONFIGS.length, 8);
    for (let i = 0; i < EASTER_EGG_CONFIGS.length; i += 1) {
      for (let j = i + 1; j < EASTER_EGG_CONFIGS.length; j += 1) {
        const a = EASTER_EGG_CONFIGS[i];
        const b = EASTER_EGG_CONFIGS[j];
        const dist = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
        assert.ok(dist >= 15, `彩蛋 ${a.id} 与 ${b.id} 距离 ${dist}m 必须 >= 15m`);
      }
    }
    for (const egg of EASTER_EGG_CONFIGS) {
      for (const plot of HOME_BASE_PLOTS) {
        const dx = Math.abs(egg.position.x - plot.origin.x);
        const dz = Math.abs(egg.position.z - plot.origin.z);
        assert.ok(
          dx >= plotHalf + egg.triggerRadius || dz >= plotHalf + egg.triggerRadius,
          `彩蛋 ${egg.id} (${egg.position.x},${egg.position.z}) 不得侵入 Slot ${plot.slotIndex} 底座`
        );
      }
      const wCfg = WORLDS_CONFIG[egg.worldId];
      for (const bz of wCfg.boostZones) {
        const dx = Math.abs(egg.position.x - bz.position.x);
        const dz = Math.abs(egg.position.z - bz.position.z);
        assert.ok(
          dx >= bz.size.x * 0.5 || dz >= bz.size.z * 0.5,
          `彩蛋 ${egg.id} 不得落在加速带 ${bz.id} 内`
        );
      }
      for (const fw of wCfg.fragileWalls ?? []) {
        const dx = Math.abs(egg.position.x - fw.position.x);
        const dz = Math.abs(egg.position.z - fw.position.z);
        assert.ok(
          dx >= fw.size.x * 0.5 || dz >= fw.size.z * 0.5,
          `彩蛋 ${egg.id} 中心不得落在脆障墙 ${fw.id} 内`
        );
      }
    }
  });

  // ==========================================================================
  // 测试 23：5 大黄金 Pass 正交性与 R-2 SPEED (move_speed) 冷却曲线
  // ==========================================================================
  runTest('23. V4 5 大黄金 Pass 正交定价 (<400 R$) 与 R-2 SPEED 猛冲冷却曲线 (2.8s->1.35s)', () => {
    // 1) 5 大黄金 Pass 配置与全线 < 400 R$ 校验
    assert.equal(PASS_LIST.length, 5, 'V4 必须配置 5 张黄金 Pass (E/B/A/C/D)');
    assert.equal(PASS_CONFIGS.pass_e.priceRobux, 149);
    assert.equal(PASS_CONFIGS.pass_b.priceRobux, 199);
    for (const p of PASS_LIST) {
      assert.ok(p.priceRobux > 0 && p.priceRobux < 400, `${p.id} 定价 (${p.priceRobux} R$) 必须 < 400 R$`);
    }

    const { save, economy, pets, monetization } = createContext();
    monetization.grantTestRobux(2000);
    pets.addPet('w1_dragon', 'normal');
    const baseManualGrowth = economy.getEffectiveRollGrowthMultiplier(true);
    const baseCoinsPerSec = economy.getTotalCoinsPerSec();

    // 2) 独立购买 pass_e (149 R$)：赋能随身光束/0CD瞬移，但不篡改 Pass A 膨胀、Pass B 无人机或 Pass C 2x 全局金币
    const buyE = monetization.buySku('pass_e');
    assert.equal(buyE.success, true);
    assert.equal(buyE.priceRobux, 149);
    assert.equal(monetization.buySku('pass_e').reason, 'already_owned', 'pass_e 必须幂等防重');
    assert.equal(economy.hasPortableBeamAccess(), true);
    assert.equal(economy.hasSuperMagnetAccess(), false, '买 pass_e 不得激活 pass_b 超导磁吸');
    assert.equal(economy.getEffectiveRollGrowthMultiplier(true), baseManualGrowth, 'pass_e 不得篡改手操膨胀');
    assert.equal(economy.getGlobalMultiplierBreakdown().passCMultiplier, 1, 'pass_e 不得激活 Pass C 2x');
    assert.equal(economy.getPrestigeTier(), 1, '消费 149 R$ 应推进至 Prestige Tier 1');
    assert.equal(economy.getTotalCoinsPerSec(), Number((baseCoinsPerSec * 1.1).toFixed(2)));

    // 3) 购买 pass_b (199 R$)：激活超导磁吸 +65% 与双无人机，仍保持 Pass A/C/D 正交
    assert.equal(monetization.buySku('pass_b').success, true);
    assert.equal(economy.hasSuperMagnetAccess(), true);
    assert.equal(economy.getSuperMagnetRadiusBonus(), 0.65);
    assert.equal(economy.getEffectiveMagnetBonusPct(0), 0, 'pass_b 不得篡改 Pass A 磁力百分比');
    assert.equal(economy.getGlobalMultiplierBreakdown().passCMultiplier, 1);

    // 集齐其余 Pass A / C / D
    assert.equal(monetization.buySku('pass_a').success, true);
    assert.equal(monetization.buySku('pass_c').success, true);
    assert.equal(monetization.buySku('pass_d').success, true);
    assert.equal(save.ownedPasses.length, 5);
    assert.equal(CORE_CODEX_SPECIES.length, 40, '集齐 5 Pass 后核心图鉴仍严格保持 40 只');

    // 4) V6.6 极简双摊 R-2 提速猛冲 (move_speed Lv.1 -> Lv.10: CD 2.8s -> 1.35s, 极速 12.5 -> 21.5m/s)
    assert.deepEqual(SNOWBALL_ONLY_UPGRADE_IDS, ['initial_radius']);
    assert.deepEqual(STAMINA_UPGRADE_IDS, ['move_speed']);
    assert.equal(SNOWBALL_UPGRADES.move_speed.maxLevel, 10);
    assert.equal(getSprintCooldownSec(1), 2.8);
    assert.equal(getSprintCooldownSec(10), 1.35);
    assert.equal(getSprintCooldownSec(20), 1.35, '超出 10 级必须封底 1.35s');

    assert.equal(economy.getSprintCooldownSec(), 2.8);
    assert.equal(economy.getSpeedStats().topSpeed, 12.5);
    assert.equal(economy.getSpeedStats().dashImpulse, 1.45);
    assert.equal(economy.getSpeedStats().magnetRadiusBonus, 0);

    economy.addCoins(100_000_000);
    for (let lv = 1; lv < 10; lv += 1) {
      const up = economy.buySnowballUpgrade('move_speed');
      assert.equal(up.success, true, `move_speed 升至 Lv.${lv + 1} 必须成功`);
      assert.equal(up.newLevel, lv + 1);
      assert.equal(economy.getSprintCooldownSec(), getSprintCooldownSec(lv + 1));
    }
    assert.equal(economy.getSprintCooldownSec(), 1.35);
    assert.equal(economy.getSpeedStats().topSpeed, 21.5);
    assert.equal(economy.getSpeedStats().dashImpulse, 2);
    assert.equal(economy.getSpeedStats().magnetRadiusBonus, 3.6);
    assert.equal(economy.buySnowballUpgrade('move_speed').reason, 'max_level');
  });

  // ==========================================================================
  // 测试 24：先体验后买体验券生命周期 + 存档清洗 + 权限门禁校验
  // ==========================================================================
  runTest('24. 体验券生命周期 (pt_2/pt_3/首充)、过期清理、_saveCompat 清洗与权限门禁', () => {
    const t0 = 1_700_000_000_000;
    const { save, economy, pets, monetization } = createContext(t0);
    const liveOps = new LiveOpsManager(save, economy, pets);
    let now = t0;
    economy.setExternalHooks({
      getTrialVoucherRemainingSec: (id) => liveOps.getTrialVoucherRemainingSec(id, now),
    });
    monetization.setTrialVoucherGranter((id, durSec) => {
      liveOps.grantTrialVoucher(id, durSec, now);
    });

    // 初始无权限
    assert.equal(economy.hasPortableBeamAccess(now), false);
    assert.equal(economy.hasSuperMagnetAccess(now), false);
    assert.equal(economy.getSuperMagnetRadiusBonus(now), 0);

    // 1) 在线 3 分钟 (pt_2) 送 300s portable_beam 体验券
    save.playtimeSeconds = 180;
    const pt2 = liveOps.claimPlaytimeReward('pt_2', now);
    assert.equal(pt2.ok, true);
    assert.equal(pt2.trialVoucherGranted, 'portable_beam');
    assert.equal(pt2.trialVoucherDurationSec, 300);
    assert.equal(liveOps.getTrialVoucherRemainingSec('portable_beam', now), 300);
    assert.equal(economy.hasPortableBeamAccess(now), true);
    assert.equal(economy.hasSuperMagnetAccess(now), false);

    // 2) 在线 5 分钟 (pt_3) 送 300s super_magnet 体验券
    save.playtimeSeconds = 300;
    const pt3 = liveOps.claimPlaytimeReward('pt_3', now);
    assert.equal(pt3.ok, true);
    assert.equal(pt3.trialVoucherGranted, 'super_magnet');
    assert.equal(pt3.trialVoucherDurationSec, 300);
    assert.equal(liveOps.getTrialVoucherRemainingSec('super_magnet', now), 300);
    assert.equal(economy.hasSuperMagnetAccess(now), true);
    assert.equal(economy.getSuperMagnetRadiusBonus(now), 0.65);

    // 3) 49 R$ 首充包额外送 600s portable_beam 体验券（在现有剩余时间上延长）
    assert.equal(STARTER_PACK_CONFIG.priceRobux, 49);
    const starterRes = monetization.buySku('starter_pack');
    assert.equal(starterRes.success, true);
    assert.equal(starterRes.starterBonusVoucherId, 'portable_beam');
    assert.equal(starterRes.voucherDurationSec, 600);
    assert.equal(liveOps.getTrialVoucherRemainingSec('portable_beam', now), 900);

    // 4) 时间推进至 super_magnet 过期 (now + 301s) -> 仅 super_magnet 过期清理，portable_beam 仍在
    now = t0 + 301_000;
    const tickMid = liveOps.tick(1, true, now);
    assert.deepEqual(tickMid.expiredVouchers, ['super_magnet']);
    assert.equal(economy.hasSuperMagnetAccess(now), false);
    assert.equal(economy.getSuperMagnetRadiusBonus(now), 0);
    assert.equal(economy.hasPortableBeamAccess(now), true);

    // 5) 时间推进至 portable_beam 也过期 (t0 + 901s) -> 全部清理恢复 false
    now = t0 + 901_000;
    const tickEnd = liveOps.tick(1, true, now);
    assert.deepEqual(tickEnd.expiredVouchers, ['portable_beam']);
    assert.equal(economy.hasPortableBeamAccess(now), false);
    assert.deepEqual(liveOps.getAllTrialVouchersRemainingSec(now), {
      portable_beam: 0,
      super_magnet: 0,
    });

    // 6) _saveCompat.normalizeLoadedSave 清洗缺失/损坏/过期存档
    const dirtySave = {
      version: 1,
      coins: 100,
      ownedPasses: ['pass_e', 'pass_fake_invalid', 'pass_e'],
      upgrades: {
        initialRadiusLevel: 2,
        rollGrowthLevel: 1,
        moveSpeedLevel: 1,
        staminaBootsLevel: -5,
      },
      activeTrialVouchers: {
        portable_beam: t0 - 1000, // 已过期
        super_magnet: t0 + 120_000, // 有效
        unknown_voucher: t0 + 120_000, // 非法 key
      },
    };
    const cleaned = normalizeLoadedSave(dirtySave, t0);
    assert.deepEqual(cleaned.ownedPasses, ['pass_e'], 'ownedPasses 应允许 pass_e 并过滤去重非法项');
    assert.equal(cleaned.upgrades.staminaBootsLevel, 1, '非法负数 staminaBootsLevel 应清洗回 1');
    assert.equal(cleaned.activeTrialVouchers?.portable_beam, undefined, '过期体验券应被清洗');
    assert.equal(cleaned.activeTrialVouchers?.super_magnet, t0 + 120_000, '有效未过期券应保留');
    assert.equal(cleaned.activeTrialVouchers?.unknown_voucher, undefined, '非法体验券 key 应被剔除');
  });

  // ==========================================================================
  // 测试 25：V5 Robux 10 连开箱保底 + PolicyService 按玩家受限门禁 + 40 图鉴守恒
  // ==========================================================================
  runTest('25. V5 Robux 10 连开箱 (249 R$ + 保底) 与 PolicyService 受限玩家自适应门禁', () => {
    const t0 = 1_700_000_000_000;
    const { save, economy, pets, monetization } = createContext(t0, () => 0);
    const liveOps = new LiveOpsManager(save, economy, pets, () => 0);
    monetization.grantTestRobux(1000);
    const robuxStart = monetization.getRobuxBalance();

    // 1) 默认全球开放：249 R$ 10 连开箱成功，触发最末位保底升格为 50K+ 暴富大奖
    assert.equal(WHEEL_ROBUX_TEN_SPIN_COST, 249);
    const tenRes = liveOps.spinWheel('robux_10', t0, { paidRandomItemsRestricted: false });
    assert.equal(tenRes.ok, true);
    assert.equal(tenRes.batchResults?.length, 10, '10 连开箱必须返回 10 份明细');
    assert.equal(
      tenRes.batchResults?.[9]?.sectorId,
      'ws_coins_jackpot',
      '10 连全中小奖时第 10 发必须触发保底大奖'
    );
    assert.equal(monetization.getRobuxBalance(), robuxStart - 249, '必须精确扣除 249 R$');

    // 2) PolicyService.ArePaidRandomItemsRestricted = true：仅拦截 R$ 随机开箱，免费冷却与券抽正常放行
    const blockedSingle = liveOps.spinWheel('robux', t0, { paidRandomItemsRestricted: true });
    assert.equal(blockedSingle.ok, false);
    const blockedTen = liveOps.spinWheel('robux_10', t0, { paidRandomItemsRestricted: true });
    assert.equal(blockedTen.ok, false);
    assert.equal(monetization.getRobuxBalance(), robuxStart - 249, '受限拦截不得扣费');

    save.spinTickets = 2;
    const ticketRes = liveOps.spinWheel('ticket', t0, { paidRandomItemsRestricted: true });
    assert.equal(ticketRes.ok, true, '受限地区仍应正常允许免费开箱券抽取');
    const freeRes = liveOps.spinWheel('free', t0, { paidRandomItemsRestricted: true });
    assert.equal(freeRes.ok, true, '受限地区仍应正常允许免费冷却抽取');
    assert.equal(CORE_CODEX_SPECIES.length, 40, '开箱后核心图鉴仍严格保持 40 只');
  });

  // ==========================================================================
  // 测试 26：V6.6 ArmCoordinateUtil 三步坐标数学、4 臂往返与 59/62/65/68m 迟滞状态机
  // ==========================================================================
  runTest('26. V6.6 ArmCoordinateUtil 三步坐标数学、NE Boss 桥擂台与 59/62/65/68m 迟滞校验', () => {
    // 1) Step 1: Hub 3 圈层
    const cFountain = worldToArmLocal(0, 0);
    assert.equal(cFountain.zone, 'hub');
    assert.equal(cFountain.hubSubzone, 'center_fountain');
    assert.equal(cFountain.armIndex, null);

    const cMarket = worldToArmLocal(10, 0);
    assert.equal(cMarket.zone, 'hub');
    assert.equal(cMarket.hubSubzone, 'inner_market');

    const cBoost = worldToArmLocal(0, -20);
    assert.equal(cBoost.zone, 'hub');
    assert.equal(cBoost.hubSubzone, 'boost_avenue');
    assert.equal(HUB_OUTER_RADIUS, 26);

    // 2) Step 2: NE 45° Boss Bridge & Arena
    const midBridge = Math.SQRT1_2 * ((BOSS_BRIDGE_MIN_R + BOSS_BRIDGE_MAX_R) * 0.5);
    const onBridge = worldToArmLocal(midBridge, -midBridge);
    assert.equal(onBridge.zone, 'boss_bridge');
    assert.equal(onBridge.armIndex, null);

    const inArena = worldToArmLocal(BOSS_ARENA_CENTER_X, BOSS_ARENA_CENTER_Z);
    assert.equal(inArena.zone, 'boss_arena');
    assert.equal(inArena.armIndex, null);
    const edgeArena = worldToArmLocal(
      BOSS_ARENA_CENTER_X + BOSS_ARENA_RADIUS - 1,
      BOSS_ARENA_CENTER_Z
    );
    assert.equal(edgeArena.zone, 'boss_arena');

    // 3) Step 3: 4 臂正向/逆向映射往返一致 + 分区边界 + cloud_sea_oob
    for (const armIndex of [0, 1, 2, 3]) {
      const worldPt = armLocalToWorld(armIndex, 100, 5);
      const local = worldToArmLocal(worldPt.x, worldPt.z);
      assert.equal(local.armIndex, armIndex);
      assert.equal(local.zone, 'track');
      assert.ok(Math.abs(local.localForward - 100) < 1e-6);
      assert.ok(Math.abs(local.localLateral - 5) < 1e-6);
    }

    assert.equal(worldToArmLocal(0, -35).zone, 'yard_zone_a');
    assert.equal(worldToArmLocal(0, -45).zone, 'yard_divider');
    assert.equal(worldToArmLocal(0, -50).zone, 'yard_zone_b');
    assert.equal(worldToArmLocal(0, -60).zone, 'apron');
    assert.equal(worldToArmLocal(0, -62).zone, 'track');
    assert.equal(worldToArmLocal(0, -228).zone, 'track');
    assert.equal(worldToArmLocal(0, -229).zone, 'cloud_sea_oob');
    assert.equal(worldToArmLocal(30, -80).zone, 'cloud_sea_oob');
    assert.equal(worldToArmLocal(40, 40).zone, 'cloud_sea_oob');

    assert.equal(trackHalfWidth(42), 16);
    assert.equal(trackHalfWidth(60), 14);
    assert.equal(trackHalfWidth(70), 17);
    assert.equal(trackHalfWidth(140), 68);
    assert.equal(trackHalfWidth(196), 68);
    assert.equal(trackHalfWidth(TRACK_END_FORWARD), 0);

    // 4) 59 / 62 / 65 / 68m 迟滞状态机与禁刷区
    assert.deepEqual(HYSTERESIS, {
      ROLL_TO_WALK_CASHOUT_FORWARD: 59,
      START_ARCH_FORWARD: 62,
      WALK_TO_ROLL_FORWARD: 65,
      NO_SPAWN_MIN_FORWARD: 68,
    });
    assert.deepEqual(resolveLocomotionTransition('walking', 64.9), {
      mode: 'walking',
      shouldCashout: false,
    });
    assert.deepEqual(resolveLocomotionTransition('walking', 65.0), {
      mode: 'rolling',
      shouldCashout: false,
    });
    assert.deepEqual(resolveLocomotionTransition('rolling', 59.1), {
      mode: 'rolling',
      shouldCashout: false,
    });
    assert.deepEqual(resolveLocomotionTransition('rolling', 59.0), {
      mode: 'walking',
      shouldCashout: true,
    });
    assert.equal(isSpawnAllowed(67.9), false);
    assert.equal(isSpawnAllowed(68.0), true);
    assert.equal(isSpawnAllowed(228.0), true);
    assert.equal(isSpawnAllowed(228.1), false);
  });

  // ==========================================================================
  // 测试 27：V6.6 10 档 L-1 SIZE 标尺 (1.2m -> 10.0m < 12m 拱门) & 40 物种分布校验
  // ==========================================================================
  runTest('27. V6.6 10 档 L-1 SIZE 标尺 (1.2m -> 10.0m 严守 <12m 拱门) 与 40 核心物种门槛校验', () => {
    assert.equal(SNOWBALL_SIZE_TIERS.length, 10);
    assert.equal(SNOWBALL_UPGRADES.initial_radius.maxLevel, 10);

    let prevStart = 0;
    let prevCap = 0;
    let prevCarry = 0;
    for (let lv = 1; lv <= 10; lv += 1) {
      const tier = getSnowballSizeTier(lv);
      assert.equal(tier.level, lv);
      assert.ok(tier.startDiameter > prevStart, `Lv.${lv} startDiameter 必须严格递增`);
      assert.ok(tier.maxSizeCap > prevCap, `Lv.${lv} maxSizeCap 必须严格递增`);
      assert.ok(tier.maxSizeCap < 12, `Lv.${lv} maxSizeCap (${tier.maxSizeCap}m) 必须严格 < 12m 起跑拱门`);
      assert.ok(tier.baseCarryCap > prevCarry, `Lv.${lv} baseCarryCap 必须严格递增`);
      prevStart = tier.startDiameter;
      prevCap = tier.maxSizeCap;
      prevCarry = tier.baseCarryCap;
    }

    assert.equal(getSnowballStartDiameter(1), 1.2);
    assert.equal(getSnowballMaxCap(1), 2.6);
    assert.equal(getSnowballBaseCarryCap(1), 6);
    assert.equal(getSnowballVisualRingTier(1), 1);

    assert.equal(getSnowballStartDiameter(10), 4.8);
    assert.equal(getSnowballMaxCap(10), 10.0);
    assert.equal(getSnowballBaseCarryCap(10), 16);
    assert.equal(getSnowballVisualRingTier(10), 4);

    // 验证 EconomyManager 接入新 10 档曲线
    const { economy } = createContext();
    economy.addCoins(100_000_000);
    assert.equal(economy.getSnowballStartDiameter(), 1.2);
    assert.equal(economy.getSnowballMaxCap(), 2.6);
    assert.equal(economy.getSnowballBaseCarryCap(), 6);
    assert.equal(economy.getSnowballVisualRingTier(), 1);
    for (let lv = 1; lv < 10; lv += 1) {
      assert.equal(economy.buySnowballUpgrade('initial_radius').success, true);
    }
    assert.equal(economy.getSnowballStartDiameter(), 4.8);
    assert.equal(economy.getSnowballMaxCap(), 10.0);
    assert.equal(economy.getSnowballBaseCarryCap(), 16);
    assert.equal(economy.getSnowballVisualRingTier(), 4);
    assert.equal(economy.buySnowballUpgrade('initial_radius').reason, 'max_level');

    // 验证 40 核心物种门槛严格落在 [1.2m, 9.8m] 且不超过 Lv.10 封顶 10.0m
    assert.equal(CORE_CODEX_SPECIES.length, 40);
    for (const sp of CORE_CODEX_SPECIES) {
      assert.ok(
        sp.minBallDiameter >= 1.2 && sp.minBallDiameter <= 9.8,
        `${sp.id}.minBallDiameter (${sp.minBallDiameter}) 必须在 [1.2, 9.8] 区间`
      );
    }
  });

  // ==========================================================================
  // 测试 28：V6.6 按物种产值权重炸球 + Heat x1/x2/x3 倍率 + 墨镜鸭皇动态放缩
  // ==========================================================================
  runTest('28. V6.6 价值加权炸球 (Mythic Dragon >> Penguin)、Heat x1/x2/x3 与鸭皇动态放缩', () => {
    const ctx = createContext();
    const { save, economy, pets, farm } = ctx;

    // 1) Mythic Dragon 炸球收益远超 Penguin
    const penguinPop = farm.collectPinataPop({
      stuckPetCount: 1,
      stuckPets: [{ speciesId: 'w1_penguin', mutation: 'normal' }],
      stuckFoodCount: 0,
      diameter: 5,
      worldTierMult: 1,
      heatMultiplier: 1,
    });
    const dragonPop = farm.collectPinataPop({
      stuckPetCount: 1,
      stuckPets: [{ speciesId: 'w1_dragon', mutation: 'normal' }],
      stuckFoodCount: 0,
      diameter: 5,
      worldTierMult: 1,
      heatMultiplier: 1,
    });
    assert.ok(
      dragonPop.baseCoins > penguinPop.baseCoins * 2,
      `Mythic Dragon 炸球 (${dragonPop.baseCoins}) 应远高于 Penguin (${penguinPop.baseCoins})`
    );
    assert.equal(dragonPop.heatMultiplier, 1);
    assert.equal(dragonPop.heatBonusCoins, 0);

    // 2) Heat x1 / x2 / x3 乘法校验
    const heat2Pop = farm.collectPinataPop({
      stuckPetCount: 1,
      stuckPets: [{ speciesId: 'w1_dragon', mutation: 'normal' }],
      stuckFoodCount: 0,
      diameter: 5,
      worldTierMult: 1,
      feverActive: true,
      heatMultiplier: 2,
    });
    assert.equal(heat2Pop.heatMultiplier, 2);
    assert.equal(
      heat2Pop.totalCoins,
      (heat2Pop.baseCoins + heat2Pop.feverBonusCoins) * 2
    );

    const heat3Pop = farm.collectPinataPop({
      stuckPetCount: 1,
      stuckPets: [{ speciesId: 'w1_dragon', mutation: 'normal' }],
      stuckFoodCount: 0,
      diameter: 5,
      worldTierMult: 1,
      feverActive: true,
      heatMultiplier: 3,
    });
    assert.equal(heat3Pop.heatMultiplier, 3);
    assert.equal(
      heat3Pop.totalCoins,
      (heat3Pop.baseCoins + heat3Pop.feverBonusCoins) * 3
    );

    // 3) secret_sunglasses_duck 动态产值 (110 -> 660 -> 5280 -> 33000)
    assert.equal(getDynamicDuckCoinsPerSec(['w1']), 110);
    assert.equal(getDynamicDuckCoinsPerSec(['w1', 'w2']), 660);
    assert.equal(getDynamicDuckCoinsPerSec(['w1', 'w2', 'w3']), 5280);
    assert.equal(getDynamicDuckCoinsPerSec(['w1', 'w2', 'w3', 'w4']), 33000);

    const duckRes = pets.addPet('secret_sunglasses_duck', 'normal');
    assert.ok(duckRes.pet);
    const duckPet = duckRes.pet;
    assert.equal(economy.getPetCoinsPerSec(duckPet), 110);
    save.unlockedWorlds.push('w2');
    assert.equal(economy.getPetCoinsPerSec(duckPet), 660);
    save.unlockedWorlds.push('w3');
    assert.equal(economy.getPetCoinsPerSec(duckPet), 5280);
    save.unlockedWorlds.push('w4');
    assert.equal(economy.getPetCoinsPerSec(duckPet), 33000);
  });

  // ==========================================================================
  // 测试 29：PolicyService 合规红线（零虚假 Robux 券、转盘/L-3 禁泄未发现 40 核心宠、离线宠奖励）
  // ==========================================================================
  runTest('29. PolicyService 合规红线：零 robux_tickets 奖励、40 核心图鉴不泄密与离线赠宠', () => {
    assert.equal(CORE_CODEX_SPECIES.length, 40);
    assert.ok(
      WHEEL_SECTORS_CONFIG.every((s) => s.rewardType !== 'robux_tickets'),
      '大转盘扇区严禁包含 robux_tickets 虚假 Robux 奖励'
    );
    assert.ok(
      PLAYTIME_REWARDS_CONFIG.every((t) => !t.robuxTickets),
      '在线时长礼包严禁包含 robuxTickets 虚假 Robux 奖励'
    );

    // 验证离线皮纳塔绑定 PetManager 时一脚踢爆会发放奖励宠物且不重复污染未解锁核心图鉴
    const t0 = 1_700_000_000_000;
    const { save, economy, pets, farm } = createContext(t0);
    farm.setPetManager(pets);
    const offlineState = farm.evaluateOfflinePinata(t0 + 2 * 3600 * 1000);
    assert.ok(offlineState && offlineState.bonusSpeciesId);
    const kick = farm.kickOfflinePinata(t0 + 2 * 3600 * 1000);
    assert.equal(kick.success, true);
    assert.ok(kick.bonusPetSpeciesId);
    assert.equal(kick.bonusPetMutation, 'gold');
    assert.ok(save.pets.some((p) => p.speciesId === kick.bonusPetSpeciesId && p.mutation === 'gold'));
    assert.equal(CORE_CODEX_SPECIES.length, 40);
  });

  console.log(`\n🎉 全部自动化校验通过：${passedCount} / ${passedCount} 项 V6.6 全系统闭环测试全绿！`);
} finally {
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
}
