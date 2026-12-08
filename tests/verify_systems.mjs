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
    calculateOfflinePinata,
    PET_SPECIES_LIST,
    CORE_CODEX_SPECIES,
    getSpeciesByWorld,
    WORLDS_CONFIG,
    HOME_BASE_PLOTS,
    UNIFIED_WORLD_BOUNDS,
    getWorldIdForPosition,
    getWorldEffectiveUnlockCost,
    PLAZA_CONFIG,
    PRESTIGE_TIERS_CONFIG,
    getPrestigeTierForSpent,
    getNextPrestigeTier,
    FREE_BASELINE_CONFIG,
    PASS_CONFIGS,
    TREE_UPGRADE_CONFIG,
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
    AVATAR_PRESETS,
    POTIONS_CONFIG,
    PLAYTIME_REWARDS_CONFIG,
    WHEEL_SECTORS_CONFIG,
    REDEEM_CODES_CONFIG,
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
        duckBoss.baseCoinsPerSec === 3600 &&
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

    // 校验方案 1 一体化无缝大陆不变量：统一 center={0,0,0}、HOME_BASE_PLOTS、连续 zRange、3 座 unlockGate、iceWalls=[]
    assert.deepEqual(UNIFIED_WORLD_BOUNDS, { minX: -125, maxX: 145, minZ: -785, maxZ: 155 });
    assert.equal(HOME_BASE_PLOTS.length, 6, '全服共用 6 块南端神兽炫耀基地');
    assert.deepEqual(HOME_BASE_PLOTS[0].origin, { x: 0, y: 0, z: 122 }, 'Slot 0 应居中于 {0,0,122}');
    assert.deepEqual(HOME_BASE_PLOTS[1].origin, { x: 34, y: 0, z: 76 }, 'Slot 1 Tier 4 展台应在右前方 {34,0,76}');
    assert.deepEqual(HOME_BASE_PLOTS[2].origin, { x: -34, y: 0, z: 76 }, 'Slot 2 Tier 3 展台应在左前方 {-34,0,76}');

    for (const wid of ['w1', 'w2', 'w3', 'w4', 'plaza']) {
      const wCfg = WORLDS_CONFIG[wid];
      assert.deepEqual(wCfg.center, { x: 0, y: 0, z: 0 }, `${wid} center 必须统一为 {0,0,0}`);
      assert.equal(wCfg.iceWalls.length, 0, `${wid} 方案 1 必须清空旧 iceWalls`);
      assert.equal(wCfg.worldPortals.length, 0, `${wid} 方案 1 必须清空旧 worldPortals`);
    }

    assert.equal(WORLDS_CONFIG.w1.unlockGate, null);
    assert.deepEqual(WORLDS_CONFIG.w1.zRange, { minZ: -175, maxZ: 25 });
    assert.deepEqual(WORLDS_CONFIG.w2.zRange, { minZ: -375, maxZ: -175 });
    assert.deepEqual(WORLDS_CONFIG.w3.zRange, { minZ: -575, maxZ: -375 });
    assert.deepEqual(WORLDS_CONFIG.w4.zRange, { minZ: -775, maxZ: -575 });
    assert.equal(WORLDS_CONFIG.w2.unlockGate?.z, -175);
    assert.equal(WORLDS_CONFIG.w3.unlockGate?.z, -375);
    assert.equal(WORLDS_CONFIG.w4.unlockGate?.z, -575);
    assert.equal(WORLDS_CONFIG.w2.unlockGate?.width, 176);

    for (const wid of ['w1', 'w2', 'w3', 'w4']) {
      const wCfg = WORLDS_CONFIG[wid];
      assert.strictEqual(wCfg.basePlots, HOME_BASE_PLOTS, `${wid}.basePlots 应指向同一 HOME_BASE_PLOTS`);
      assert.ok(wCfg.basePlots[0].snowballStationOffset && wCfg.basePlots[0].treeStationOffset && wCfg.basePlots[0].championOffset);
    }

    // 校验实时坐标判区函数 getWorldIdForPosition
    assert.equal(getWorldIdForPosition(0, 110), 'w1');
    assert.equal(getWorldIdForPosition(0, -250), 'w2');
    assert.equal(getWorldIdForPosition(0, -450), 'w3');
    assert.equal(getWorldIdForPosition(0, -650), 'w4');
    assert.equal(getWorldIdForPosition(90, 60), 'plaza');
    assert.equal(getWorldIdForPosition(-82, 78), 'plaza');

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
    // 默认：先滚雪球 (roll) — 方案 1 引导文案含「大门」且淘汰旧「冰墙/传送门」
    const goalRoll = ctx2.economy.computeNextGoal({ stuckPetCount: 0, maxStickCapacity: 12 });
    assert.equal(goalRoll.actionType, 'roll');
    assert.ok(goalRoll.text.includes('大门') && !goalRoll.text.includes('冰墙') && !goalRoll.text.includes('传送门'));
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
    assert.ok(goalUnlock.text.includes('大门') && !goalUnlock.text.includes('传送门'));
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

    // 满 3600s 领取第 8 档赠送第 43 只绝版极光姜饼糖霜翼龙 + 200 R$ + 触发高光发现事件
    save.playtimeSeconds = 3600;
    const pt8 = liveOps.claimPlaytimeReward('pt_8');
    assert.equal(pt8.ok, true);
    assert.equal(pt8.speciesGranted, 'playtime_ginger_dragon');
    assert.equal(pt8.robuxAwarded, 200);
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

    // 4) 大转盘免费冷却、头奖 (rng=0.99 -> 极光恐龙)、转盘券与 29 R$ 兜底
    const freeSpin = liveOps.spinWheel('free', t0);
    assert.equal(freeSpin.ok, true);
    assert.equal(freeSpin.sectorIndex, 7);
    assert.equal(freeSpin.isGrandPrize, true);
    assert.ok(save.pets.some((p) => p.speciesId === 'w1_dino' && p.mutation === 'aurora'));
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

  console.log(`\n🎉 全部自动化校验通过：${passedCount} / ${passedCount} 项对外正式版 + 彩蛋全系统闭环测试全绿！`);
} finally {
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
}
