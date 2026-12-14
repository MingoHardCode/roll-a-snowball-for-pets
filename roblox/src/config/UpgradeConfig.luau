--!strict
-- V6.6 Canonical Snowball/Stamina Upgrade Curves, Christmas Tree Lv.1-50, Rebirth & Feed/Melt Formulas
-- 1:1 port of src/config/upgrades.ts.

local PetConfig = require("./PetConfig")

export type UpgradeId = "initial_radius" | "roll_growth" | "move_speed" | "stamina_boots"

export type UpgradeCurveConfig = {
	id: UpgradeId,
	name: string,
	description: string,
	maxLevel: number,
	baseCost: number,
	costGrowthFactor: number,
	baseValue: number,
	perLevelIncrement: number,
	unitLabel: string,
}

export type TreeUpgradeConfig = {
	maxLevel: number,
	baseUpgradeCost: number,
	costGrowthFactor: number,
	perLevelCoinsBonus: number,
	perLevelHeightGain: number,
	rebirthRequiredTreeLevel: number,
	rebirthGlobalCoinsBonus: number,
	rebirthExtraEquipSlots: number,
	baseEquipSlots: number,
}

export type FeedPetConfig = {
	baseCoinsPerFeed: number,
	expPerFeed: number,
	autoMeltExpPerPet: number,
	autoMeltCoinsBase: number,
	maxInventoryCapacity: number,
}

local UpgradeConfig = {}

local function round2(value: number): number
	return math.floor(value * 100 + 0.5) / 100
end

local function roundInt(value: number): number
	return math.floor(value + 0.5)
end

-- 雪球与体能 4 项核心属性升级曲线
UpgradeConfig.SNOWBALL_UPGRADES = table.freeze({
	initial_radius = table.freeze({
		id = "initial_radius" :: UpgradeId,
		name = "初始雪球直径",
		description = "出生与炸球后自带更大的初始雪球，开局直接粘大宠！",
		maxLevel = 20,
		baseCost = 50,
		costGrowthFactor = 1.55,
		baseValue = 1.0,
		perLevelIncrement = 0.25,
		unitLabel = "m",
	}),
	roll_growth = table.freeze({
		id = "roll_growth" :: UpgradeId,
		name = "雪球滚胀倍率",
		description = "吃糖果与粘宠物时球体膨胀更快，轻松冲上 20m+ 巨球！",
		maxLevel = 20,
		baseCost = 75,
		costGrowthFactor = 1.6,
		baseValue = 1.0,
		perLevelIncrement = 0.15,
		unitLabel = "x",
	}),
	move_speed = table.freeze({
		id = "move_speed" :: UpgradeId,
		name = "雪橇推球极速",
		description = "提升手推雪球的常规移动速度，抢深区神龙快人一步！",
		maxLevel = 15,
		baseCost = 60,
		costGrowthFactor = 1.55,
		baseValue = 18,
		perLevelIncrement = 1.2,
		unitLabel = " m/s",
	}),
	stamina_boots = table.freeze({
		id = "stamina_boots" :: UpgradeId,
		name = "疾风冲刺靴",
		description = "缩减冲刺冷却(3.2s→1.8s)并提升广场步行与冲刺爆发耐力！",
		maxLevel = 15,
		baseCost = 55,
		costGrowthFactor = 1.52,
		baseValue = 3.2,
		perLevelIncrement = -0.1,
		unitLabel = "s CD",
	}),
})

UpgradeConfig.SNOWBALL_UPGRADE_LIST = table.freeze({
	UpgradeConfig.SNOWBALL_UPGRADES.initial_radius,
	UpgradeConfig.SNOWBALL_UPGRADES.roll_growth,
	UpgradeConfig.SNOWBALL_UPGRADES.move_speed,
	UpgradeConfig.SNOWBALL_UPGRADES.stamina_boots,
})

UpgradeConfig.SNOWBALL_ONLY_UPGRADE_IDS = table.freeze({ "initial_radius", "roll_growth" })
UpgradeConfig.STAMINA_UPGRADE_IDS = table.freeze({ "move_speed", "stamina_boots" })

-- 基地许愿神树/圣诞树 Lv.1–Lv.50 升级与无损转生公式
UpgradeConfig.TREE_UPGRADE = table.freeze({
	maxLevel = 50,
	baseUpgradeCost = 120,
	costGrowthFactor = 1.38,
	perLevelCoinsBonus = 0.1,
	perLevelHeightGain = 0.45,
	rebirthRequiredTreeLevel = 25,
	rebirthGlobalCoinsBonus = 1.0,
	rebirthExtraEquipSlots = 1,
	baseEquipSlots = 4,
})

-- 喂胖宠物 & 自动熔炼兜底参数 (100 格背包)
UpgradeConfig.FEED_PET = table.freeze({
	baseCoinsPerFeed = 80,
	expPerFeed = 50,
	autoMeltExpPerPet = 25,
	autoMeltCoinsBase = 15,
	maxInventoryCapacity = 100,
})

function UpgradeConfig.getUpgradeCost(upgradeId: UpgradeId, currentLevel: number): number
	local cfg = UpgradeConfig.SNOWBALL_UPGRADES[upgradeId]
	assert(cfg ~= nil, "Unknown upgradeId: " .. tostring(upgradeId))
	if currentLevel >= cfg.maxLevel then
		return math.huge
	end
	local exp = math.max(0, currentLevel - 1)
	return roundInt(cfg.baseCost * (cfg.costGrowthFactor ^ exp))
end

function UpgradeConfig.getUpgradeValue(upgradeId: UpgradeId, level: number): number
	local cfg = UpgradeConfig.SNOWBALL_UPGRADES[upgradeId]
	assert(cfg ~= nil, "Unknown upgradeId: " .. tostring(upgradeId))
	local steps = math.max(0, level - 1)
	return round2(cfg.baseValue + steps * cfg.perLevelIncrement)
end

function UpgradeConfig.getSprintCooldownSec(staminaBootsLevel: number): number
	local steps = math.max(0, staminaBootsLevel - 1)
	return math.max(1.8, round2(3.2 - steps * 0.1))
end

function UpgradeConfig.getTreeUpgradeCost(currentTreeLevel: number): number
	if currentTreeLevel >= UpgradeConfig.TREE_UPGRADE.maxLevel then
		return math.huge
	end
	local exp = math.max(0, currentTreeLevel - 1)
	return roundInt(
		UpgradeConfig.TREE_UPGRADE.baseUpgradeCost
			* (UpgradeConfig.TREE_UPGRADE.costGrowthFactor ^ exp)
	)
end

function UpgradeConfig.getTreeCoinsMultiplier(treeLevel: number): number
	return 1 + math.max(0, treeLevel - 1) * UpgradeConfig.TREE_UPGRADE.perLevelCoinsBonus
end

function UpgradeConfig.getTreeHeightMeters(treeLevel: number): number
	return round2(3.5 + math.max(0, treeLevel - 1) * UpgradeConfig.TREE_UPGRADE.perLevelHeightGain)
end

function UpgradeConfig.getRebirthMultiplier(rebirthCount: number): number
	return 1 + math.max(0, rebirthCount) * UpgradeConfig.TREE_UPGRADE.rebirthGlobalCoinsBonus
end

function UpgradeConfig.getMaxEquipSlots(rebirthCount: number, hasPassC: boolean): number
	return UpgradeConfig.TREE_UPGRADE.baseEquipSlots
		+ math.max(0, rebirthCount) * UpgradeConfig.TREE_UPGRADE.rebirthExtraEquipSlots
		+ (if hasPassC then 2 else 0)
end

function UpgradeConfig.getFeedCostCoins(
	pet: { speciesId: string, sizeTier: PetConfig.SizeTier }
): number
	local species = PetConfig.getPetSpecies(pet.speciesId)
	local worldScale = math.max(1, species.baseCoinsPerSec / 10)
	local tierIndex = 0
	for idx, tier in ipairs(PetConfig.SIZE_TIER_ORDER) do
		if tier == pet.sizeTier then
			tierIndex = idx - 1
			break
		end
	end
	return roundInt(UpgradeConfig.FEED_PET.baseCoinsPerFeed * worldScale * (1.45 ^ tierIndex))
end

function UpgradeConfig.getSizeTierForExp(feedExp: number, hasPassD: boolean): PetConfig.SizeTier
	local result: PetConfig.SizeTier = "S"
	for _, tier in ipairs(PetConfig.SIZE_TIER_ORDER) do
		local cfg = PetConfig.SIZE_TIERS[tier]
		if not (cfg.requiresPassD and not hasPassD) then
			if feedExp >= cfg.requiredExp then
				result = (tier :: any) :: PetConfig.SizeTier
			end
		end
	end
	return result
end

return table.freeze(UpgradeConfig)
