--!strict
-- V6.6 Canonical Asset Paths, CollisionGroups, CollectionService Tags & Mobile Budgets

local AssetContract = {}

-- Canonical ReplicatedStorage/Assets paths
AssetContract.ASSET_PATHS = table.freeze({
	ROOT = "ReplicatedStorage/Assets",
	PETS = "ReplicatedStorage/Assets/Pets",
	CANDIES = "ReplicatedStorage/Assets/Candies",
	STALLS = "ReplicatedStorage/Assets/Stalls",
	PROPS = "ReplicatedStorage/Assets/Props",
	VFX = "ReplicatedStorage/Assets/VFX",
	AUDIO = "ReplicatedStorage/Assets/Audio",
	MATERIALS = "ReplicatedStorage/Assets/Materials",
})

-- Canonical ServerStorage/TrackThemes/{W1..W4} (authored facing North / -Z at origin)
AssetContract.TRACK_THEMES = table.freeze({
	ROOT = "ServerStorage/TrackThemes",
	w1 = "ServerStorage/TrackThemes/W1",
	w2 = "ServerStorage/TrackThemes/W2",
	w3 = "ServerStorage/TrackThemes/W3",
	w4 = "ServerStorage/TrackThemes/W4",
})

-- Canonical ServerStorage/YardStageModels/* (zero-ceiling 3-stage yard evolution)
AssetContract.YARD_STAGE_MODELS = table.freeze({
	ROOT = "ServerStorage/YardStageModels",
	STAGE1_PLOTS = "ServerStorage/YardStageModels/Stage1_Plots",
	STAGE2_TERRACES = "ServerStorage/YardStageModels/Stage2_Terraces",
	STAGE2_SKINS = "ServerStorage/YardStageModels/Stage2_Skins",
	STAGE3_SKY_ISLANDS = "ServerStorage/YardStageModels/Stage3_SkyIslands",
	SKIN_MODELS = table.freeze({
		arctic_xmas = "ServerStorage/YardStageModels/Stage2_Skins/Skin_ArcticXmas",
		tropical_resort = "ServerStorage/YardStageModels/Stage2_Skins/Skin_TropicalResort",
		pastel_cyber = "ServerStorage/YardStageModels/Stage2_Skins/Skin_PastelCyber",
		festive_newyear = "ServerStorage/YardStageModels/Stage2_Skins/Skin_FestiveNewYear",
	}),
	SKY_ISLAND_MODELS = table.freeze({
		L1 = "ServerStorage/YardStageModels/Stage3_SkyIslands/Island_L1",
		R1 = "ServerStorage/YardStageModels/Stage3_SkyIslands/Island_R1",
		L2 = "ServerStorage/YardStageModels/Stage3_SkyIslands/Island_L2",
		R2 = "ServerStorage/YardStageModels/Stage3_SkyIslands/Island_R2",
		Bridge_1 = "ServerStorage/YardStageModels/Stage3_SkyIslands/Bridge_1",
		Bridge_2 = "ServerStorage/YardStageModels/Stage3_SkyIslands/Bridge_2",
		RainbowAura = "ServerStorage/YardStageModels/Stage3_SkyIslands/RainbowAura",
	}),
})

-- 5 V6.6 Physics CollisionGroups
AssetContract.COLLISION_GROUPS = table.freeze({
	PLAYERS = "Players",
	SNOWBALLS = "Snowballs",
	PETS_AND_CANDIES = "PetsAndCandies",
	START_ARCH_VISUAL = "StartArchVisual",
	CLOUD_SEA_WALL = "CloudSeaWall",
})

export type CollisionRule = {
	groupA: string,
	groupB: string,
	collidable: boolean,
}

AssetContract.COLLISION_MATRIX = table.freeze({
	-- Players do not collide with each other (prevents start-arch blocking)
	table.freeze({ groupA = "Players", groupB = "Players", collidable = false }),
	-- Players & Snowballs ignore visual-only start arches and pickup meshes
	table.freeze({ groupA = "Players", groupB = "StartArchVisual", collidable = false }),
	table.freeze({ groupA = "Snowballs", groupB = "StartArchVisual", collidable = false }),
	table.freeze({ groupA = "Players", groupB = "PetsAndCandies", collidable = false }),
	table.freeze({ groupA = "Snowballs", groupB = "PetsAndCandies", collidable = false }),
	table.freeze({ groupA = "PetsAndCandies", groupB = "PetsAndCandies", collidable = false }),
	table.freeze({ groupA = "PetsAndCandies", groupB = "Default", collidable = false }),
	table.freeze({ groupA = "StartArchVisual", groupB = "Default", collidable = false }),
	-- CloudSeaWall blocks both Players and Snowballs from crossing between arms
	table.freeze({ groupA = "Players", groupB = "CloudSeaWall", collidable = true }),
	table.freeze({ groupA = "Snowballs", groupB = "CloudSeaWall", collidable = true }),
})

-- Canonical CollectionService tags
AssetContract.TAGS = table.freeze({
	CANDY_PICKUP = "CandyPickup",
	WILD_PET = "WildPet",
	FRAGILE_WALL = "FragileWall",
	SPEED_RING = "SpeedRing",
	CASHOUT_PAD = "CashoutPad",
	SHOWCASE_SLOT = "ShowcaseSlot",
	TERRACE_SLOT = "TerraceSlot",
	SKY_ISLAND_SLOT = "SkyIslandSlot",
	STREET_STALL = "StreetStall",
	STEP_ON_PAD = "StepOnPad",
	VENDOR_NPC = "VendorNPC",
	EASTER_EGG_TRIGGER = "EasterEggTrigger",
	TELEPORT_PORTAL = "TeleportPortal",
	PERSISTENT_LANDMARK = "PersistentLandmark",
})

-- Canonical Hub fountain & arm-end landmark model names kept Persistent under StreamingEnabled
AssetContract.PERSISTENT_LANDMARKS = table.freeze({
	HUB_FOUNTAIN_NAMES = table.freeze({ "CenterFountain", "Hub_CenterFountain", "PROP_HUB_01" }),
	ARM_LANDMARK_NAMES = table.freeze({
		"ArmLandmark",
		"EndLandmark",
		"EndPortal",
		"TeleportPortal",
		"FerrisWheel",
		"ClockTower",
	}),
})

-- 2GB RAM Mobile (< 500 MB) & Streaming Envelope Caps
AssetContract.ENVELOPE_CAPS = table.freeze({
	STREAMING_MIN_RADIUS_STUDS = 160,
	STREAMING_TARGET_RADIUS_STUDS = 768,
	MAX_CANDIES_PER_ACTIVE_ARM = 28,
	MAX_WILD_PETS_PER_ACTIVE_ARM = 28,
	MAX_VISUAL_BALL_ATTACHMENTS = 25,
	MAX_PARTICLE_EMITTERS = 28,
	MAX_ACTIVE_PARTICLES = 260,
	MAX_DRAW_CALLS = 130,
	MAX_TRIANGLES_PER_VIEW = 300000,
	STUD_MATERIAL_TEXTURE_PX = 256,
	ALLOW_PET_HUMANOID = false,
})

return table.freeze(AssetContract)
