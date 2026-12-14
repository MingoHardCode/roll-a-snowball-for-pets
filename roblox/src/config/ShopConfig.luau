--!strict
-- V6.6 Monetization, GamePass, Dev Product, Deterministic Yard Lv.1-10, Skin, Free Baseline & Prestige SKUs
-- All Yard / Skin / SkyIsland / Potion / Pass Robux SKUs are 100% deterministic (isPaidRandom = false) for PolicyService compliance.
-- Lucky Wheel Robux SKUs (29 / 249 R$) are marked isPaidRandom = true and gated by PolicyGate.

export type PassEffects = {
	initialDiameterBonusPct: number?,
	manualGrowthMultiplier: number?,
	magnetRadiusBonusPct: number?,
	thiefBearMultiplier: number?,
	noCooldownAutoSleigh: boolean?,
	autoSleighRatePct: number?,
	autoRollSpeedMultiplier: number?,
	afkCircleMaxBonusPct: number?,
	offlineCapHours: number?,
	globalCoinsMultiplier: number?,
	ballPetCapacityBonusPct: number?,
	extraEquipSlots: number?,
	batchMergeEnabled: boolean?,
	offlineStorageMultiplier: number?,
	mutationLuckMultiplier: number?,
	mergeJumpStarChance: number?,
	unlockTitanSize: boolean?,
	unlockAuroraSkin: boolean?,
	portableBeamPop: boolean?,
	instantRecallTeleport: boolean?,
	hotStartDiameterPct: number?,
	dropCannonStunRadiusBonusPct: number?,
	warpDepthMeters: number?,
	superMagnetDrones: boolean?,
	superMagnetRadiusBonusPct: number?,
	autoIslandLoopEnabled: boolean?,
}

export type PassDef = {
	id: string,
	code: string,
	gamePassId: number,
	name: string,
	englishName: string,
	priceRobux: number,
	tagline: string,
	accentColor: string,
	effects: PassEffects,
}

export type DevProductDef = {
	id: string,
	productId: number,
	name: string,
	priceRobux: number,
	isServerWide: boolean,
	isPaidRandom: boolean,
	grantKind: string,
	grantParam: any,
}

export type YardLevelDef = {
	level: number,
	stage: number,
	name: string,
	normalSlots: number,
	titanSlots: number,
	passiveBonusPct: number,
	coinsCost: number,
	requiredRebirths: number,
	unlocksSkyIsland: string?,
}

export type PrestigeTierDef = {
	tier: number,
	minRobuxSpent: number,
	name: string,
	englishName: string,
	accentColor: string,
	pedestalScale: number,
	paradePetCount: number,
	chatStyle: string,
	globalCoinsBonus: number,
	petRateBonus: number,
	serverAuraBonus: number,
	bossDamageBonus: number,
}

local ShopConfig = {}

-- 免费基线参数 (与 Pass / 荣耀乘区正交叠加)
ShopConfig.FREE_BASELINE = table.freeze({
	freeAutoSleighCooldownSec = 45,
	freeAutoSleighYieldRate = 0.6,
	manualSleighBonusMultiplier = 1.5,
	offlineYieldMultiplier = 0.5,
	freeOfflineCapHours = 3,
	freeMaxStickCapacity = 12,
	maxVisualBallAttachments = 25,
	thiefBearRewardMultiplier = 5,
	thiefBearClicksToTrap = 4,
})

ShopConfig.STARTER_PACK_META = table.freeze({
	triggerAfterSec = 90,
	trialVoucherId = "portable_beam",
	trialVoucherDurationSec = 600,
})

-- 5 Orthogonal GamePasses (all < 400 R$, zero cannibalization)
ShopConfig.PASSES = table.freeze({
	pass_a = table.freeze({
		id = "pass_a",
		code = "A",
		gamePassId = 900001, -- TODO_CREATOR_HUB_ID
		name = "Pass A · 磁力暴风雪球",
		englishName = "Magnetic Blizzard Ball",
		priceRobux = 149,
		tagline = "手操滚球膨胀 2x · 吸附 +50% · 粘熊 1.5x",
		accentColor = "#38bdf8",
		effects = table.freeze({
			initialDiameterBonusPct = 0.3,
			manualGrowthMultiplier = 2.0,
			magnetRadiusBonusPct = 0.5,
			thiefBearMultiplier = 1.5,
		}),
	}),
	pass_b = table.freeze({
		id = "pass_b",
		code = "B",
		gamePassId = 900002, -- TODO_CREATOR_HUB_ID
		name = "Pass B · 超导自动捕获 & 双精灵无人机",
		englishName = "Super Magnet & Elf Drones",
		priceRobux = 199,
		tagline = "双精灵无人机磁吸 +65% · Auto 2x · 0CD 满额发车 · 12h 离线",
		accentColor = "#4ade80",
		effects = table.freeze({
			noCooldownAutoSleigh = true,
			autoSleighRatePct = 1.0,
			autoRollSpeedMultiplier = 2.0,
			afkCircleMaxBonusPct = 1.0,
			offlineCapHours = 12,
			superMagnetDrones = true,
			superMagnetRadiusBonusPct = 0.65,
			autoIslandLoopEnabled = true,
		}),
	}),
	pass_c = table.freeze({
		id = "pass_c",
		code = "C",
		gamePassId = 900003, -- TODO_CREATOR_HUB_ID
		name = "Pass C · 黄金巨球 2x VIP",
		englishName = "Golden Giant 2x VIP",
		priceRobux = 299,
		tagline = "全 4 世界永久 2x Coins · 单球粘宠 +50% · 出战位 +2",
		accentColor = "#facc15",
		effects = table.freeze({
			globalCoinsMultiplier = 2.0,
			ballPetCapacityBonusPct = 0.5,
			extraEquipSlots = 2,
			batchMergeEnabled = true,
			offlineStorageMultiplier = 2.0,
		}),
	}),
	pass_d = table.freeze({
		id = "pass_d",
		code = "D",
		gamePassId = 900004, -- TODO_CREATOR_HUB_ID
		name = "Pass D · 极光引力与巨神皇冠",
		englishName = "Aurora Titan Crown",
		priceRobux = 249,
		tagline = "2x 变异 · 15% 跳星 · Titan 巨神体型 · 极光球皮",
		accentColor = "#e879f9",
		effects = table.freeze({
			mutationLuckMultiplier = 2.0,
			mergeJumpStarChance = 0.15,
			unlockTitanSize = true,
			unlockAuroraSkin = true,
		}),
	}),
	pass_e = table.freeze({
		id = "pass_e",
		code = "E",
		gamePassId = 900005, -- TODO_CREATOR_HUB_ID
		name = "Pass E · 跃迁光束 & 0CD 瞬移",
		englishName = "Warp Beam & Instant Recall",
		priceRobux = 149,
		tagline = "0秒飞当前雪道深处(180m) / 一键切已解锁高阶世界 + 本道垂直流星震晕 +50%",
		accentColor = "#06b6d4",
		effects = table.freeze({
			portableBeamPop = true,
			instantRecallTeleport = true,
			hotStartDiameterPct = 0.3,
			dropCannonStunRadiusBonusPct = 0.5,
			warpDepthMeters = 180,
		}),
	}),
})

-- 49 R$ Starter Pack + Server-Wide Events + Deterministic Yard/Skin/Potion + Policy-Gated Wheel Dev Products
ShopConfig.DEV_PRODUCTS = table.freeze({
	starter_pack = table.freeze({
		id = "starter_pack",
		productId = 800001, -- TODO_CREATOR_HUB_ID
		name = "49 R$ 极速大雪球启航包",
		priceRobux = 49,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "starter_pack",
		grantParam = table.freeze({
			bonusSpeciesId = "w1_golden_reindeer",
			bonusCoins = 2500,
			initialDiameterBonusPct = 0.5,
			trialVoucherId = "portable_beam",
			trialVoucherDurationSec = 600,
		}),
	}),
	dev_gold_rain = table.freeze({
		id = "dev_gold_rain",
		productId = 800002, -- TODO_CREATOR_HUB_ID
		name = "全服暴雪黄金球雨",
		priceRobux = 79,
		isServerWide = true,
		isPaidRandom = false,
		grantKind = "server_event",
		grantParam = table.freeze({ eventId = "gold_rain", durationSec = 60, bonusCoins = 5000 }),
	}),
	dev_aurora_party = table.freeze({
		id = "dev_aurora_party",
		productId = 800003, -- TODO_CREATOR_HUB_ID
		name = "全服极光顺风 Party",
		priceRobux = 99,
		isServerWide = true,
		isPaidRandom = false,
		grantKind = "server_event",
		grantParam = table.freeze({
			eventId = "aurora_party",
			durationSec = 900,
			bonusCoins = 10000,
		}),
	}),
	dev_wish_star = table.freeze({
		id = "dev_wish_star",
		productId = 800004, -- TODO_CREATOR_HUB_ID
		name = "世界奇观祈愿星",
		priceRobux = 149,
		isServerWide = true,
		isPaidRandom = false,
		grantKind = "wish_star",
		grantParam = table.freeze({ eventId = "wish_star", treeLevels = 2, durationSec = 120 }),
	}),
	dev_feast_meal = table.freeze({
		id = "dev_feast_meal",
		productId = 800005, -- TODO_CREATOR_HUB_ID
		name = "超级神兽饱腹大餐",
		priceRobux = 49,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "feast_meal",
		grantParam = table.freeze({ feastExp = 600 }),
	}),
	-- V6.6 Deterministic Yard Lv.1-10 Fast-Track SKUs (0 RNG, PolicyService compliant)
	dev_plot_deed_stage1 = table.freeze({
		id = "dev_plot_deed_stage1",
		productId = 800101, -- TODO_CREATOR_HUB_ID
		name = "79 R$ 极速扩地契约 (直达 Lv.3)",
		priceRobux = 79,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "yard_level_min",
		grantParam = 3,
	}),
	dev_terrace_upgrade_stage2 = table.freeze({
		id = "dev_terrace_upgrade_stage2",
		productId = 800102, -- TODO_CREATOR_HUB_ID
		name = "149 R$ 阶梯神殿直通卡 (直达 Lv.6)",
		priceRobux = 149,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "yard_level_min",
		grantParam = 6,
	}),
	dev_sky_island_unlock = table.freeze({
		id = "dev_sky_island_unlock",
		productId = 800103, -- TODO_CREATOR_HUB_ID
		name = "199 R$ 单座云端浮空岛直解",
		priceRobux = 199,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "sky_island_next",
		grantParam = 1,
	}),
	dev_sky_chain_bundle = table.freeze({
		id = "dev_sky_chain_bundle",
		productId = 800104, -- TODO_CREATOR_HUB_ID
		name = "299 R$ 全 4 座浮空岛链礼包",
		priceRobux = 299,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "sky_island_all",
		grantParam = 4,
	}),
	-- V6.6 Stage 2 Deterministic Biome Yard Skins (0 RNG, PolicyService compliant)
	skin_arctic_xmas = table.freeze({
		id = "skin_arctic_xmas",
		productId = 800201, -- TODO_CREATOR_HUB_ID
		name = "极地圣诞庭院皮肤",
		priceRobux = 99,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "yard_skin",
		grantParam = "arctic_xmas",
	}),
	skin_tropical_resort = table.freeze({
		id = "skin_tropical_resort",
		productId = 800202, -- TODO_CREATOR_HUB_ID
		name = "热带度假村庭院皮肤",
		priceRobux = 99,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "yard_skin",
		grantParam = "tropical_resort",
	}),
	skin_pastel_cyber = table.freeze({
		id = "skin_pastel_cyber",
		productId = 800203, -- TODO_CREATOR_HUB_ID
		name = "粉彩赛博庭院皮肤",
		priceRobux = 129,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "yard_skin",
		grantParam = "pastel_cyber",
	}),
	skin_festive_newyear = table.freeze({
		id = "skin_festive_newyear",
		productId = 800204, -- TODO_CREATOR_HUB_ID
		name = "金红新春庭院皮肤",
		priceRobux = 149,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "yard_skin",
		grantParam = "festive_newyear",
	}),
	-- Policy-Gated Paid Random Lucky Wheel SKUs (29 R$ / 249 R$)
	dev_wheel_spin_1 = table.freeze({
		id = "dev_wheel_spin_1",
		productId = 800301, -- TODO_CREATOR_HUB_ID
		name = "29 R$ 幸运大转盘单抽",
		priceRobux = 29,
		isServerWide = false,
		isPaidRandom = true,
		grantKind = "wheel_spin",
		grantParam = 1,
	}),
	dev_wheel_spin_10 = table.freeze({
		id = "dev_wheel_spin_10",
		productId = 800302, -- TODO_CREATOR_HUB_ID
		name = "249 R$ 幸运大转盘十连抽",
		priceRobux = 249,
		isServerWide = false,
		isPaidRandom = true,
		grantKind = "wheel_spin",
		grantParam = 10,
	}),
	-- Deterministic 2x Potion SKUs (0 RNG, PolicyService compliant)
	dev_potion_coins_2x = table.freeze({
		id = "dev_potion_coins_2x",
		productId = 800401, -- TODO_CREATOR_HUB_ID
		name = "29 R$ 2x 金币狂潮药水",
		priceRobux = 29,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "potion",
		grantParam = table.freeze({ potionId = "coins_2x", count = 1 }),
	}),
	dev_potion_luck_2x = table.freeze({
		id = "dev_potion_luck_2x",
		productId = 800402, -- TODO_CREATOR_HUB_ID
		name = "29 R$ 2x 极光幸运药水",
		priceRobux = 29,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "potion",
		grantParam = table.freeze({ potionId = "luck_2x", count = 1 }),
	}),
	dev_potion_growth_2x = table.freeze({
		id = "dev_potion_growth_2x",
		productId = 800403, -- TODO_CREATOR_HUB_ID
		name = "29 R$ 2x 巨球暴涨药水",
		priceRobux = 29,
		isServerWide = false,
		isPaidRandom = false,
		grantKind = "potion",
		grantParam = table.freeze({ potionId = "growth_2x", count = 1 }),
	}),
})

-- Reverse lookup: Roblox ProductId -> DevProductDef
local productById: { [number]: DevProductDef } = {}
for _, def in pairs(ShopConfig.DEV_PRODUCTS) do
	productById[def.productId] = def
end
ShopConfig.DEV_PRODUCT_BY_ID = table.freeze(productById)

-- Reverse lookup: Roblox GamePassId -> PassDef
local passById: { [number]: PassDef } = {}
for _, def in pairs(ShopConfig.PASSES) do
	passById[def.gamePassId] = def
end
ShopConfig.PASS_BY_ID = table.freeze(passById)

-- 5 档荣耀阶梯 (Prestige Tiers 0..4)
local prestigeTiers: { [number]: PrestigeTierDef } = {
	[0] = table.freeze({
		tier = 0,
		minRobuxSpent = 0,
		name = "冰雪新兵",
		englishName = "Frost Rookie",
		accentColor = "#94a3b8",
		pedestalScale = 1.0,
		paradePetCount = 1,
		chatStyle = "normal",
		globalCoinsBonus = 0,
		petRateBonus = 0,
		serverAuraBonus = 0,
		bossDamageBonus = 0,
	}),
	[1] = table.freeze({
		tier = 1,
		minRobuxSpent = 49,
		name = "星耀新星",
		englishName = "Starlight Rising",
		accentColor = "#fbbf24",
		pedestalScale = 1.25,
		paradePetCount = 1,
		chatStyle = "gold_vip",
		globalCoinsBonus = 0.1,
		petRateBonus = 0,
		serverAuraBonus = 0,
		bossDamageBonus = 0,
	}),
	[2] = table.freeze({
		tier = 2,
		minRobuxSpent = 249,
		name = "鎏金领主",
		englishName = "Gilded Lord",
		accentColor = "#f59e0b",
		pedestalScale = 1.6,
		paradePetCount = 2,
		chatStyle = "amber_lord",
		globalCoinsBonus = 0.25,
		petRateBonus = 0.1,
		serverAuraBonus = 0,
		bossDamageBonus = 0,
	}),
	[3] = table.freeze({
		tier = 3,
		minRobuxSpent = 599,
		name = "极光大亨",
		englishName = "Aurora Tycoon",
		accentColor = "#22d3ee",
		pedestalScale = 2.0,
		paradePetCount = 3,
		chatStyle = "aurora_gradient",
		globalCoinsBonus = 0.5,
		petRateBonus = 0.1,
		serverAuraBonus = 0.05,
		bossDamageBonus = 0,
	}),
	[4] = table.freeze({
		tier = 4,
		minRobuxSpent = 1000,
		name = "圣诞神皇",
		englishName = "Xmas Sovereign",
		accentColor = "#f43f5e",
		pedestalScale = 2.2,
		paradePetCount = 4,
		chatStyle = "rainbow_sovereign",
		globalCoinsBonus = 1.0,
		petRateBonus = 0.1,
		serverAuraBonus = 0.1,
		bossDamageBonus = 0.25,
	}),
}

ShopConfig.PRESTIGE_TIERS = table.freeze(prestigeTiers)

function ShopConfig.getPrestigeTierForSpent(totalRobuxSpent: number): PrestigeTierDef
	local matched = prestigeTiers[0]
	for tier = 0, 4 do
		local cfg = prestigeTiers[tier]
		if cfg ~= nil and totalRobuxSpent >= cfg.minRobuxSpent then
			matched = cfg
		end
	end
	return matched
end

function ShopConfig.getNextPrestigeTier(currentTier: number): PrestigeTierDef?
	return prestigeTiers[currentTier + 1]
end

-- V6.6 Deterministic 3-Stage Yard Evolution (Lv.1-10, +8%..+80% passive bonus)
ShopConfig.SKY_ISLAND_ORDER = table.freeze({ "L1", "R1", "L2", "R2" })

local yardLevels: { [number]: YardLevelDef } = {
	[1] = table.freeze({
		level = 1,
		stage = 1,
		name = "原木花园小院",
		normalSlots = 4,
		titanSlots = 1,
		passiveBonusPct = 8,
		coinsCost = 0,
		requiredRebirths = 0,
		unlocksSkyIsland = nil :: string?,
	}),
	[2] = table.freeze({
		level = 2,
		stage = 1,
		name = "奶油石庭院",
		normalSlots = 6,
		titanSlots = 1,
		passiveBonusPct = 16,
		coinsCost = 3500,
		requiredRebirths = 0,
		unlocksSkyIsland = nil,
	}),
	[3] = table.freeze({
		level = 3,
		stage = 1,
		name = "大理石大广场",
		normalSlots = 8,
		titanSlots = 1,
		passiveBonusPct = 24,
		coinsCost = 120000,
		requiredRebirths = 0,
		unlocksSkyIsland = nil,
	}),
	[4] = table.freeze({
		level = 4,
		stage = 2,
		name = "白石英露天二阶梯田",
		normalSlots = 10,
		titanSlots = 1,
		passiveBonusPct = 32,
		coinsCost = 3500000,
		requiredRebirths = 0,
		unlocksSkyIsland = nil,
	}),
	[5] = table.freeze({
		level = 5,
		stage = 2,
		name = "象牙金罗马三阶梯田",
		normalSlots = 12,
		titanSlots = 1,
		passiveBonusPct = 40,
		coinsCost = 65000000,
		requiredRebirths = 0,
		unlocksSkyIsland = nil,
	}),
	[6] = table.freeze({
		level = 6,
		stage = 2,
		name = "至尊皇金露天剧场",
		normalSlots = 14,
		titanSlots = 1,
		passiveBonusPct = 48,
		coinsCost = 300000000,
		requiredRebirths = 0,
		unlocksSkyIsland = nil,
	}),
	[7] = table.freeze({
		level = 7,
		stage = 3,
		name = "浮空岛链 1 · Island_L1",
		normalSlots = 16,
		titanSlots = 2,
		passiveBonusPct = 56,
		coinsCost = 1200000000,
		requiredRebirths = 1,
		unlocksSkyIsland = "L1",
	}),
	[8] = table.freeze({
		level = 8,
		stage = 3,
		name = "浮空岛链 2 · Island_R1",
		normalSlots = 18,
		titanSlots = 3,
		passiveBonusPct = 64,
		coinsCost = 4500000000,
		requiredRebirths = 1,
		unlocksSkyIsland = "R1",
	}),
	[9] = table.freeze({
		level = 9,
		stage = 3,
		name = "浮空岛链 3 · Island_L2",
		normalSlots = 20,
		titanSlots = 4,
		passiveBonusPct = 72,
		coinsCost = 18000000000,
		requiredRebirths = 2,
		unlocksSkyIsland = "L2",
	}),
	[10] = table.freeze({
		level = 10,
		stage = 3,
		name = "浮空岛链 4 · Island_R2",
		normalSlots = 22,
		titanSlots = 5,
		passiveBonusPct = 80,
		coinsCost = 60000000000,
		requiredRebirths = 3,
		unlocksSkyIsland = "R2",
	}),
}

ShopConfig.YARD_LEVELS = table.freeze(yardLevels)

return table.freeze(ShopConfig)
