--!strict
-- V6.6 World & Racetrack Configuration (frozen authoritative constants)
-- Matches ROBLOX_REAL_MAP_DESIGN_BIBLE.md V6.6 and src/config/worlds.ts economy ratios.

export type FragileWallDef = {
	id: string,
	localForward: number,
	lateralOffsetRatio: number,
	widthCoverageRatio: number,
	requiredDiameter: number,
	hitstopMs: number,
	boostMultiplier: number,
	boostDurationSec: number,
}

export type WorldUnlockDef = {
	coinsCost: number,
	previousWorldId: string?,
	discountCodexCount: number,
	codexDiscountRate: number,
}

export type WorldDef = {
	id: string,
	name: string,
	englishName: string,
	themeModelName: string,
	economyTierMultiplier: number,
	entryFloorDiameter: number,
	accentColorHex: string,
	primaryGroundHex: string,
	baseMoveSpeed: number,
	boostSpeedMultiplier: number,
	gravityMagnetBonus: number,
	tideCycleSeconds: number,
	nextPortalForward: number,
	unlockRequirement: WorldUnlockDef,
	fragileWalls: { FragileWallDef },
}

local WorldConfig = {}

WorldConfig.CORE_CODEX_SPECIES_COUNT = 40
WorldConfig.SPECIES_PER_WORLD = 10
WorldConfig.MAX_PLAYERS_PER_SERVER = 4
WorldConfig.STUDS_PER_METER = 4
WorldConfig.NEXT_WORLD_PORTAL_FORWARD = 204.0
WorldConfig.SPAWN_LOCAL_FORWARD = 46.5
WorldConfig.BOSS_CYCLE_SECONDS = 480
WorldConfig.BOSS_MAX_HP = 50000

WorldConfig.PLAYABLE_WORLD_IDS = table.freeze({ "w1", "w2", "w3", "w4" })

WorldConfig.WORLDS = table.freeze({
	w1 = table.freeze({
		id = "w1",
		name = "W1 · 极地糖果雪国",
		englishName = "Arctic Candy Slopes",
		themeModelName = "W1",
		economyTierMultiplier = 1,
		entryFloorDiameter = 1.2,
		accentColorHex = "#38BDF8",
		primaryGroundHex = "#F8FAFC",
		baseMoveSpeed = 1.0,
		boostSpeedMultiplier = 1.5,
		gravityMagnetBonus = 0,
		tideCycleSeconds = 0,
		nextPortalForward = 204.0,
		unlockRequirement = table.freeze({
			coinsCost = 0,
			previousWorldId = nil,
			discountCodexCount = 0,
			codexDiscountRate = 0,
		}),
		fragileWalls = table.freeze({
			table.freeze({
				id = "w1_fw_118",
				localForward = 118.0,
				lateralOffsetRatio = -0.22,
				widthCoverageRatio = 0.55,
				requiredDiameter = 4.5,
				hitstopMs = 80,
				boostMultiplier = 1.45,
				boostDurationSec = 2.5,
			}),
			table.freeze({
				id = "w1_fw_170",
				localForward = 170.0,
				lateralOffsetRatio = 0.22,
				widthCoverageRatio = 0.55,
				requiredDiameter = 11.0,
				hitstopMs = 80,
				boostMultiplier = 1.55,
				boostDurationSec = 3.0,
			}),
		}),
	}),

	w2 = table.freeze({
		id = "w2",
		name = "W2 · 阳光珊瑚海滩",
		englishName = "Sunny Coral Beach",
		themeModelName = "W2",
		economyTierMultiplier = 6,
		entryFloorDiameter = 2.0,
		accentColorHex = "#2DD4BF",
		primaryGroundHex = "#FDE68A",
		baseMoveSpeed = 1.08,
		boostSpeedMultiplier = 1.65,
		gravityMagnetBonus = 0.1,
		tideCycleSeconds = 90,
		nextPortalForward = 204.0,
		unlockRequirement = table.freeze({
			coinsCost = 15000,
			previousWorldId = "w1",
			discountCodexCount = 8,
			codexDiscountRate = 0.3,
		}),
		fragileWalls = table.freeze({
			table.freeze({
				id = "w2_fw_118",
				localForward = 118.0,
				lateralOffsetRatio = -0.22,
				widthCoverageRatio = 0.55,
				requiredDiameter = 6.0,
				hitstopMs = 80,
				boostMultiplier = 1.55,
				boostDurationSec = 2.5,
			}),
			table.freeze({
				id = "w2_fw_170",
				localForward = 170.0,
				lateralOffsetRatio = 0.22,
				widthCoverageRatio = 0.55,
				requiredDiameter = 13.0,
				hitstopMs = 80,
				boostMultiplier = 1.65,
				boostDurationSec = 3.0,
			}),
		}),
	}),

	w3 = table.freeze({
		id = "w3",
		name = "W3 · 明亮粉彩赛博",
		englishName = "Pastel Cyber Playground",
		themeModelName = "W3",
		economyTierMultiplier = 48,
		entryFloorDiameter = 2.8,
		accentColorHex = "#22D3EE",
		primaryGroundHex = "#F0FDFA",
		baseMoveSpeed = 1.16,
		boostSpeedMultiplier = 2.0,
		gravityMagnetBonus = 0.4,
		tideCycleSeconds = 0,
		nextPortalForward = 204.0,
		unlockRequirement = table.freeze({
			coinsCost = 2500000,
			previousWorldId = "w2",
			discountCodexCount = 8,
			codexDiscountRate = 0.3,
		}),
		fragileWalls = table.freeze({
			table.freeze({
				id = "w3_fw_118",
				localForward = 118.0,
				lateralOffsetRatio = -0.22,
				widthCoverageRatio = 0.55,
				requiredDiameter = 6.0,
				hitstopMs = 80,
				boostMultiplier = 1.7,
				boostDurationSec = 2.5,
			}),
			table.freeze({
				id = "w3_fw_170",
				localForward = 170.0,
				lateralOffsetRatio = 0.22,
				widthCoverageRatio = 0.55,
				requiredDiameter = 13.0,
				hitstopMs = 80,
				boostMultiplier = 1.85,
				boostDurationSec = 3.0,
			}),
		}),
	}),

	w4 = table.freeze({
		id = "w4",
		name = "W4 · 金红庆典新年",
		englishName = "Festive Gold New Year",
		themeModelName = "W4",
		economyTierMultiplier = 300,
		entryFloorDiameter = 3.6,
		accentColorHex = "#FACC15",
		primaryGroundHex = "#FFFBEB",
		baseMoveSpeed = 1.24,
		boostSpeedMultiplier = 2.2,
		gravityMagnetBonus = 0.45,
		tideCycleSeconds = 0,
		nextPortalForward = 204.0,
		unlockRequirement = table.freeze({
			coinsCost = 50000000,
			previousWorldId = "w3",
			discountCodexCount = 8,
			codexDiscountRate = 0.3,
		}),
		fragileWalls = table.freeze({
			table.freeze({
				id = "w4_fw_118",
				localForward = 118.0,
				lateralOffsetRatio = -0.22,
				widthCoverageRatio = 0.55,
				requiredDiameter = 6.0,
				hitstopMs = 80,
				boostMultiplier = 1.85,
				boostDurationSec = 2.5,
			}),
			table.freeze({
				id = "w4_fw_170",
				localForward = 170.0,
				lateralOffsetRatio = 0.22,
				widthCoverageRatio = 0.55,
				requiredDiameter = 13.0,
				hitstopMs = 80,
				boostMultiplier = 2.0,
				boostDurationSec = 3.0,
			}),
		}),
	}),
})

function WorldConfig.getEffectiveUnlockCost(
	worldId: string,
	previousWorldCodexCount: number
): (number, number, boolean)
	local def = WorldConfig.WORLDS[worldId]
	assert(def ~= nil, "Unknown playable worldId: " .. tostring(worldId))
	local req = def.unlockRequirement
	local baseCost = req.coinsCost
	local discountActive = req.previousWorldId ~= nil
		and req.codexDiscountRate > 0
		and previousWorldCodexCount >= req.discountCodexCount
	local effectiveCost = if discountActive
		then math.floor(baseCost * (1.0 - req.codexDiscountRate) + 0.5)
		else baseCost
	return baseCost, effectiveCost, discountActive
end

return table.freeze(WorldConfig)
