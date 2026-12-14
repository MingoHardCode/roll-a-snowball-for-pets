--!strict
-- V6.6 Canonical Pet Codex, Mutation, Star & Feed Size Configuration
-- 1:1 port of src/config/pets.ts (40 core codex species + 4 special limited species = 44 total).
-- Economy tiers: W1 = 1x (10..120/s), W2 = 6x (60..720/s), W3 = 48x (480..5760/s), W4 = 300x (3000..36000/s).

export type PetSkeletonId =
	"penguin"
	| "snowfox"
	| "shiba"
	| "reindeer"
	| "polarbear"
	| "sheep"
	| "monkey"
	| "dino"
	| "yeti"
	| "dragon"

export type PetAccessoryId =
	"scarf_red"
	| "bell_collar"
	| "gingerbread_bow"
	| "santa_hat"
	| "knit_beanie"
	| "candy_cane"
	| "ice_crown"
	| "frost_horns"
	| "surf_sunglasses"
	| "straw_hat"
	| "flower_lei"
	| "coconut_drink"
	| "snorkel_mask"
	| "coral_crown"
	| "cyber_visor"
	| "astro_helmet"
	| "neon_antenna"
	| "holo_cape"
	| "pixel_collar"
	| "nebula_halo"
	| "golden_bell"
	| "red_lantern"
	| "gold_ingot_hat"
	| "firework_crown"
	| "lion_dance_hood"
	| "lucky_coin_collar"
	| "dragon_pearl"

export type RarityTier = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic"
export type MutationType = "normal" | "gold" | "aurora" | "mega_rgb"
export type SizeTier = "S" | "L" | "XL" | "Mega" | "Titan"
export type StarLevel = number -- 0 | 1 | 2 | 3

export type PetColorScheme = {
	primary: string,
	secondary: string,
	accent: string,
	belly: string?,
	emissive: string?,
}

export type PetSpecies = {
	id: string,
	skeleton: PetSkeletonId,
	worldId: string,
	displayName: string,
	englishName: string,
	rarity: RarityTier,
	minBallDiameter: number,
	ballGrowthGain: number,
	baseCoinsPerSec: number,
	spawnWeight: number,
	zoneTier: number, -- 0 = inner safe, 1 = mid, 2 = deep
	colors: PetColorScheme,
	accessory: PetAccessoryId,
	isSpecial: boolean,
}

export type MutationConfig = {
	id: MutationType,
	label: string,
	englishLabel: string,
	multiplier: number,
	baseProbability: number,
	badgeColor: string,
}

export type StarConfig = {
	star: StarLevel,
	label: string,
	multiplier: number,
	globalMaxStarBonus: number,
}

export type SizeTierConfig = {
	tier: SizeTier,
	label: string,
	visualScale: number,
	coinsMultiplier: number,
	requiredExp: number,
	requiresPassD: boolean,
}

local PetConfig = {}

PetConfig.CORE_CODEX_SPECIES_COUNT = 40
PetConfig.TOTAL_SPECIES_COUNT = 44
PetConfig.MAX_STAR_SPECIES_GLOBAL_BONUS = 0.05

local function makeSpecies(spec: PetSpecies): PetSpecies
	table.freeze(spec.colors)
	return table.freeze(spec)
end

local SPECIES_LIST: { PetSpecies } = {
	-- ======================== W1: 北极圣诞斜坡 (1x) ========================
	makeSpecies({
		id = "w1_penguin",
		skeleton = "penguin",
		worldId = "w1",
		displayName = "围巾企鹅",
		englishName = "Scarf Penguin",
		rarity = "common",
		minBallDiameter = 1.2,
		ballGrowthGain = 0.45,
		baseCoinsPerSec = 10,
		spawnWeight = 35,
		zoneTier = 0,
		colors = {
			primary = "#1e293b",
			secondary = "#ffffff",
			accent = "#f97316",
			belly = "#f8fafc",
		},
		accessory = "scarf_red",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w1_sheep",
		skeleton = "sheep",
		worldId = "w1",
		displayName = "铃铛绵羊",
		englishName = "Bell Sheep",
		rarity = "common",
		minBallDiameter = 1.6,
		ballGrowthGain = 0.5,
		baseCoinsPerSec = 14,
		spawnWeight = 28,
		zoneTier = 0,
		colors = {
			primary = "#f8fafc",
			secondary = "#cbd5e1",
			accent = "#facc15",
			belly = "#ffffff",
		},
		accessory = "bell_collar",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w1_shiba",
		skeleton = "shiba",
		worldId = "w1",
		displayName = "姜饼柴犬",
		englishName = "Gingerbread Shiba",
		rarity = "uncommon",
		minBallDiameter = 2.2,
		ballGrowthGain = 0.6,
		baseCoinsPerSec = 20,
		spawnWeight = 18,
		zoneTier = 0,
		colors = {
			primary = "#d97706",
			secondary = "#fef3c7",
			accent = "#ef4444",
			belly = "#fffbeb",
		},
		accessory = "gingerbread_bow",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w1_snowfox",
		skeleton = "snowfox",
		worldId = "w1",
		displayName = "雪地白狐",
		englishName = "Frost Snowfox",
		rarity = "uncommon",
		minBallDiameter = 3.0,
		ballGrowthGain = 0.7,
		baseCoinsPerSec = 28,
		spawnWeight = 13,
		zoneTier = 0,
		colors = {
			primary = "#e0f2fe",
			secondary = "#38bdf8",
			accent = "#f43f5e",
			belly = "#ffffff",
		},
		accessory = "santa_hat",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w1_reindeer",
		skeleton = "reindeer",
		worldId = "w1",
		displayName = "红鼻驯鹿",
		englishName = "Red-Nose Reindeer",
		rarity = "rare",
		minBallDiameter = 4.2,
		ballGrowthGain = 0.85,
		baseCoinsPerSec = 38,
		spawnWeight = 8,
		zoneTier = 1,
		colors = {
			primary = "#92400e",
			secondary = "#fde68a",
			accent = "#ef4444",
			belly = "#fef3c7",
		},
		accessory = "bell_collar",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w1_polarbear",
		skeleton = "polarbear",
		worldId = "w1",
		displayName = "毛线帽北极熊",
		englishName = "Beanie Polar Bear",
		rarity = "rare",
		minBallDiameter = 5.8,
		ballGrowthGain = 1.0,
		baseCoinsPerSec = 50,
		spawnWeight = 5.5,
		zoneTier = 1,
		colors = {
			primary = "#f1f5f9",
			secondary = "#93c5fd",
			accent = "#ef4444",
			belly = "#ffffff",
		},
		accessory = "knit_beanie",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w1_monkey",
		skeleton = "monkey",
		worldId = "w1",
		displayName = "拐杖糖小猴",
		englishName = "Candy Cane Monkey",
		rarity = "epic",
		minBallDiameter = 7.8,
		ballGrowthGain = 1.2,
		baseCoinsPerSec = 65,
		spawnWeight = 3.2,
		zoneTier = 1,
		colors = {
			primary = "#78350f",
			secondary = "#fcd34d",
			accent = "#ef4444",
			belly = "#fde68a",
		},
		accessory = "candy_cane",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w1_dino",
		skeleton = "dino",
		worldId = "w1",
		displayName = "冰晶小恐龙",
		englishName = "Ice Crystal Dino",
		rarity = "epic",
		minBallDiameter = 10.2,
		ballGrowthGain = 1.4,
		baseCoinsPerSec = 82,
		spawnWeight = 1.8,
		zoneTier = 2,
		colors = {
			primary = "#06b6d4",
			secondary = "#a5f3fc",
			accent = "#facc15",
			belly = "#ecfeff",
		},
		accessory = "ice_crown",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w1_yeti",
		skeleton = "yeti",
		worldId = "w1",
		displayName = "雪怪 Yeti",
		englishName = "Abominable Yeti",
		rarity = "legendary",
		minBallDiameter = 13.5,
		ballGrowthGain = 1.8,
		baseCoinsPerSec = 100,
		spawnWeight = 0.9,
		zoneTier = 2,
		colors = {
			primary = "#bae6fd",
			secondary = "#0284c7",
			accent = "#f97316",
			belly = "#f0f9ff",
		},
		accessory = "frost_horns",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w1_dragon",
		skeleton = "dragon",
		worldId = "w1",
		displayName = "冰霜圣诞巨龙",
		englishName = "Frost Xmas Dragon",
		rarity = "mythic",
		minBallDiameter = 17.5,
		ballGrowthGain = 2.4,
		baseCoinsPerSec = 120,
		spawnWeight = 0.35,
		zoneTier = 2,
		colors = {
			primary = "#2563eb",
			secondary = "#67e8f9",
			accent = "#facc15",
			belly = "#dbeafe",
			emissive = "#38bdf8",
		},
		accessory = "santa_hat",
		isSpecial = false,
	}),

	-- ======================== W2: 热带圣诞海岛 (6x) ========================
	makeSpecies({
		id = "w2_penguin",
		skeleton = "penguin",
		worldId = "w2",
		displayName = "冲浪墨镜企鹅",
		englishName = "Surfer Penguin",
		rarity = "common",
		minBallDiameter = 1.4,
		ballGrowthGain = 0.5,
		baseCoinsPerSec = 60,
		spawnWeight = 35,
		zoneTier = 0,
		colors = {
			primary = "#0f172a",
			secondary = "#38bdf8",
			accent = "#fb7185",
			belly = "#fef9c3",
		},
		accessory = "surf_sunglasses",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w2_sheep",
		skeleton = "sheep",
		worldId = "w2",
		displayName = "草裙棉花羊",
		englishName = "Hula Beach Sheep",
		rarity = "common",
		minBallDiameter = 1.8,
		ballGrowthGain = 0.55,
		baseCoinsPerSec = 84,
		spawnWeight = 28,
		zoneTier = 0,
		colors = {
			primary = "#fef3c7",
			secondary = "#22c55e",
			accent = "#ec4899",
			belly = "#ffffff",
		},
		accessory = "flower_lei",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w2_shiba",
		skeleton = "shiba",
		worldId = "w2",
		displayName = "沙滩晒黑柴犬",
		englishName = "Sunburn Beach Shiba",
		rarity = "uncommon",
		minBallDiameter = 2.5,
		ballGrowthGain = 0.65,
		baseCoinsPerSec = 120,
		spawnWeight = 18,
		zoneTier = 0,
		colors = {
			primary = "#ea580c",
			secondary = "#fde047",
			accent = "#06b6d4",
			belly = "#ffedd5",
		},
		accessory = "straw_hat",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w2_snowfox",
		skeleton = "snowfox",
		worldId = "w2",
		displayName = "芒果珊瑚狐",
		englishName = "Mango Coral Fox",
		rarity = "uncommon",
		minBallDiameter = 3.4,
		ballGrowthGain = 0.75,
		baseCoinsPerSec = 168,
		spawnWeight = 13,
		zoneTier = 0,
		colors = {
			primary = "#fb923c",
			secondary = "#fef08a",
			accent = "#f43f5e",
			belly = "#fff7ed",
		},
		accessory = "flower_lei",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w2_reindeer",
		skeleton = "reindeer",
		worldId = "w2",
		displayName = "夏威夷花环鹿",
		englishName = "Luau Reindeer",
		rarity = "rare",
		minBallDiameter = 4.8,
		ballGrowthGain = 0.9,
		baseCoinsPerSec = 228,
		spawnWeight = 8,
		zoneTier = 1,
		colors = {
			primary = "#b45309",
			secondary = "#4ade80",
			accent = "#fb7185",
			belly = "#fef3c7",
		},
		accessory = "straw_hat",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w2_polarbear",
		skeleton = "polarbear",
		worldId = "w2",
		displayName = "潜水镜白熊",
		englishName = "Snorkel Polar Bear",
		rarity = "rare",
		minBallDiameter = 6.5,
		ballGrowthGain = 1.05,
		baseCoinsPerSec = 300,
		spawnWeight = 5.5,
		zoneTier = 1,
		colors = {
			primary = "#f8fafc",
			secondary = "#2dd4bf",
			accent = "#fbbf24",
			belly = "#ffffff",
		},
		accessory = "snorkel_mask",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w2_monkey",
		skeleton = "monkey",
		worldId = "w2",
		displayName = "黄金椰子猴",
		englishName = "Golden Coconut Monkey",
		rarity = "epic",
		minBallDiameter = 8.6,
		ballGrowthGain = 1.3,
		baseCoinsPerSec = 390,
		spawnWeight = 3.2,
		zoneTier = 1,
		colors = {
			primary = "#713f12",
			secondary = "#facc15",
			accent = "#22c55e",
			belly = "#fef08a",
		},
		accessory = "coconut_drink",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w2_dino",
		skeleton = "dino",
		worldId = "w2",
		displayName = "海岛暴龙",
		englishName = "Tiki Lagoon Dino",
		rarity = "epic",
		minBallDiameter = 11.2,
		ballGrowthGain = 1.55,
		baseCoinsPerSec = 492,
		spawnWeight = 1.8,
		zoneTier = 2,
		colors = {
			primary = "#10b981",
			secondary = "#fde047",
			accent = "#f97316",
			belly = "#d1fae5",
		},
		accessory = "surf_sunglasses",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w2_yeti",
		skeleton = "yeti",
		worldId = "w2",
		displayName = "沙滩椰林雪怪",
		englishName = "Coconut Beach Yeti",
		rarity = "legendary",
		minBallDiameter = 14.5,
		ballGrowthGain = 1.9,
		baseCoinsPerSec = 600,
		spawnWeight = 0.9,
		zoneTier = 2,
		colors = {
			primary = "#5eead4",
			secondary = "#0d9488",
			accent = "#f59e0b",
			belly = "#ccfbf1",
		},
		accessory = "coral_crown",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w2_dragon",
		skeleton = "dragon",
		worldId = "w2",
		displayName = "热带珊瑚巨龙",
		englishName = "Tropical Coral Dragon",
		rarity = "mythic",
		minBallDiameter = 18.5,
		ballGrowthGain = 2.6,
		baseCoinsPerSec = 720,
		spawnWeight = 0.35,
		zoneTier = 2,
		colors = {
			primary = "#f43f5e",
			secondary = "#fbbf24",
			accent = "#2dd4bf",
			belly = "#ffe4e6",
			emissive = "#fb7185",
		},
		accessory = "coral_crown",
		isSpecial = false,
	}),

	-- ======================== W3: 赛博玩具宇宙 (48x) ========================
	makeSpecies({
		id = "w3_penguin",
		skeleton = "penguin",
		worldId = "w3",
		displayName = "宇航员企鹅",
		englishName = "Astro Penguin",
		rarity = "common",
		minBallDiameter = 1.6,
		ballGrowthGain = 0.55,
		baseCoinsPerSec = 480,
		spawnWeight = 35,
		zoneTier = 0,
		colors = {
			primary = "#312e81",
			secondary = "#22d3ee",
			accent = "#e879f9",
			belly = "#e0e7ff",
		},
		accessory = "astro_helmet",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w3_sheep",
		skeleton = "sheep",
		worldId = "w3",
		displayName = "全息电波羊",
		englishName = "Holo Synth Sheep",
		rarity = "common",
		minBallDiameter = 2.1,
		ballGrowthGain = 0.6,
		baseCoinsPerSec = 672,
		spawnWeight = 28,
		zoneTier = 0,
		colors = {
			primary = "#a855f7",
			secondary = "#38bdf8",
			accent = "#f472b6",
			belly = "#f3e8ff",
		},
		accessory = "neon_antenna",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w3_shiba",
		skeleton = "shiba",
		worldId = "w3",
		displayName = "像素霓虹柴犬",
		englishName = "Pixel Neon Shiba",
		rarity = "uncommon",
		minBallDiameter = 2.9,
		ballGrowthGain = 0.72,
		baseCoinsPerSec = 960,
		spawnWeight = 18,
		zoneTier = 0,
		colors = {
			primary = "#f43f5e",
			secondary = "#22d3ee",
			accent = "#fde047",
			belly = "#ffe4e6",
		},
		accessory = "pixel_collar",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w3_snowfox",
		skeleton = "snowfox",
		worldId = "w3",
		displayName = "发光赛博狐",
		englishName = "Cyber Pulse Fox",
		rarity = "uncommon",
		minBallDiameter = 4.0,
		ballGrowthGain = 0.85,
		baseCoinsPerSec = 1344,
		spawnWeight = 13,
		zoneTier = 0,
		colors = {
			primary = "#06b6d4",
			secondary = "#c084fc",
			accent = "#fde047",
			belly = "#cffafe",
			emissive = "#22d3ee",
		},
		accessory = "cyber_visor",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w3_reindeer",
		skeleton = "reindeer",
		worldId = "w3",
		displayName = "星座光速驯鹿",
		englishName = "Constellation Reindeer",
		rarity = "rare",
		minBallDiameter = 5.5,
		ballGrowthGain = 1.0,
		baseCoinsPerSec = 1824,
		spawnWeight = 8,
		zoneTier = 1,
		colors = {
			primary = "#4f46e5",
			secondary = "#facc15",
			accent = "#22d3ee",
			belly = "#e0e7ff",
			emissive = "#818cf8",
		},
		accessory = "nebula_halo",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w3_polarbear",
		skeleton = "polarbear",
		worldId = "w3",
		displayName = "机甲量子白熊",
		englishName = "Mecha Quantum Bear",
		rarity = "rare",
		minBallDiameter = 7.4,
		ballGrowthGain = 1.2,
		baseCoinsPerSec = 2400,
		spawnWeight = 5.5,
		zoneTier = 1,
		colors = {
			primary = "#64748b",
			secondary = "#22d3ee",
			accent = "#f43f5e",
			belly = "#e2e8f0",
		},
		accessory = "cyber_visor",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w3_monkey",
		skeleton = "monkey",
		worldId = "w3",
		displayName = "反重力电音猴",
		englishName = "Zero-G Synth Monkey",
		rarity = "epic",
		minBallDiameter = 9.6,
		ballGrowthGain = 1.45,
		baseCoinsPerSec = 3120,
		spawnWeight = 3.2,
		zoneTier = 1,
		colors = {
			primary = "#7e22ce",
			secondary = "#4ade80",
			accent = "#facc15",
			belly = "#ede9fe",
		},
		accessory = "astro_helmet",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w3_dino",
		skeleton = "dino",
		worldId = "w3",
		displayName = "激光玩具暴龙",
		englishName = "Laser Toy Rex",
		rarity = "epic",
		minBallDiameter = 12.5,
		ballGrowthGain = 1.7,
		baseCoinsPerSec = 3936,
		spawnWeight = 1.8,
		zoneTier = 2,
		colors = {
			primary = "#16a34a",
			secondary = "#e879f9",
			accent = "#22d3ee",
			belly = "#dcfce7",
			emissive = "#4ade80",
		},
		accessory = "holo_cape",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w3_yeti",
		skeleton = "yeti",
		worldId = "w3",
		displayName = "黑洞引力雪怪",
		englishName = "Void Gravity Yeti",
		rarity = "legendary",
		minBallDiameter = 16.0,
		ballGrowthGain = 2.1,
		baseCoinsPerSec = 4800,
		spawnWeight = 0.9,
		zoneTier = 2,
		colors = {
			primary = "#1e1b4b",
			secondary = "#c084fc",
			accent = "#22d3ee",
			belly = "#312e81",
			emissive = "#a855f7",
		},
		accessory = "nebula_halo",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w3_dragon",
		skeleton = "dragon",
		worldId = "w3",
		displayName = "星云圣诞巨龙",
		englishName = "Nebula Xmas Dragon",
		rarity = "mythic",
		minBallDiameter = 20.0,
		ballGrowthGain = 2.8,
		baseCoinsPerSec = 5760,
		spawnWeight = 0.35,
		zoneTier = 2,
		colors = {
			primary = "#9333ea",
			secondary = "#22d3ee",
			accent = "#fde047",
			belly = "#f5d0fe",
			emissive = "#e879f9",
		},
		accessory = "holo_cape",
		isSpecial = false,
	}),

	-- ======================== W4: 跨年烟花金元宝城 (300x) ========================
	makeSpecies({
		id = "w4_penguin",
		skeleton = "penguin",
		worldId = "w4",
		displayName = "灯笼唐装企鹅",
		englishName = "Lantern Festive Penguin",
		rarity = "common",
		minBallDiameter = 1.8,
		ballGrowthGain = 0.65,
		baseCoinsPerSec = 3000,
		spawnWeight = 35,
		zoneTier = 0,
		colors = {
			primary = "#991b1b",
			secondary = "#fde047",
			accent = "#f97316",
			belly = "#fef3c7",
		},
		accessory = "red_lantern",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w4_sheep",
		skeleton = "sheep",
		worldId = "w4",
		displayName = "招财金元宝羊",
		englishName = "Gold Ingot Sheep",
		rarity = "common",
		minBallDiameter = 2.4,
		ballGrowthGain = 0.75,
		baseCoinsPerSec = 4200,
		spawnWeight = 28,
		zoneTier = 0,
		colors = {
			primary = "#fef08a",
			secondary = "#f59e0b",
			accent = "#ef4444",
			belly = "#fffbeb",
		},
		accessory = "gold_ingot_hat",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w4_shiba",
		skeleton = "shiba",
		worldId = "w4",
		displayName = "红包舞狮柴犬",
		englishName = "Lion Dance Shiba",
		rarity = "uncommon",
		minBallDiameter = 3.3,
		ballGrowthGain = 0.9,
		baseCoinsPerSec = 6000,
		spawnWeight = 18,
		zoneTier = 0,
		colors = {
			primary = "#dc2626",
			secondary = "#facc15",
			accent = "#22c55e",
			belly = "#fef3c7",
		},
		accessory = "lion_dance_hood",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w4_snowfox",
		skeleton = "snowfox",
		worldId = "w4",
		displayName = "流光烟花狐",
		englishName = "Firework Spark Fox",
		rarity = "uncommon",
		minBallDiameter = 4.5,
		ballGrowthGain = 1.05,
		baseCoinsPerSec = 8400,
		spawnWeight = 13,
		zoneTier = 0,
		colors = {
			primary = "#f43f5e",
			secondary = "#fde047",
			accent = "#38bdf8",
			belly = "#fff1f2",
			emissive = "#fb7185",
		},
		accessory = "firework_crown",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w4_reindeer",
		skeleton = "reindeer",
		worldId = "w4",
		displayName = "金角锦鲤驯鹿",
		englishName = "Gilded Fortune Reindeer",
		rarity = "rare",
		minBallDiameter = 6.2,
		ballGrowthGain = 1.25,
		baseCoinsPerSec = 11400,
		spawnWeight = 8,
		zoneTier = 1,
		colors = {
			primary = "#d97706",
			secondary = "#fef08a",
			accent = "#ef4444",
			belly = "#fffbeb",
			emissive = "#facc15",
		},
		accessory = "lucky_coin_collar",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w4_polarbear",
		skeleton = "polarbear",
		worldId = "w4",
		displayName = "元宝财神白熊",
		englishName = "Fortune Ingot Bear",
		rarity = "rare",
		minBallDiameter = 8.2,
		ballGrowthGain = 1.45,
		baseCoinsPerSec = 15000,
		spawnWeight = 5.5,
		zoneTier = 1,
		colors = {
			primary = "#fffbeb",
			secondary = "#f59e0b",
			accent = "#dc2626",
			belly = "#ffffff",
		},
		accessory = "gold_ingot_hat",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w4_monkey",
		skeleton = "monkey",
		worldId = "w4",
		displayName = "齐天烟花灵猴",
		englishName = "Firecracker Sun Monkey",
		rarity = "epic",
		minBallDiameter = 10.6,
		ballGrowthGain = 1.7,
		baseCoinsPerSec = 19500,
		spawnWeight = 3.2,
		zoneTier = 1,
		colors = {
			primary = "#b45309",
			secondary = "#facc15",
			accent = "#ef4444",
			belly = "#fef3c7",
			emissive = "#fbbf24",
		},
		accessory = "firework_crown",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w4_dino",
		skeleton = "dino",
		worldId = "w4",
		displayName = "鎏金爆竹年兽龙",
		englishName = "Nian Firecracker Dino",
		rarity = "epic",
		minBallDiameter = 13.8,
		ballGrowthGain = 2.0,
		baseCoinsPerSec = 24600,
		spawnWeight = 1.8,
		zoneTier = 2,
		colors = {
			primary = "#dc2626",
			secondary = "#fde047",
			accent = "#38bdf8",
			belly = "#fee2e2",
			emissive = "#f59e0b",
		},
		accessory = "lion_dance_hood",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w4_yeti",
		skeleton = "yeti",
		worldId = "w4",
		displayName = "赤金鼓手雪怪",
		englishName = "Golden Drum Yeti",
		rarity = "legendary",
		minBallDiameter = 17.5,
		ballGrowthGain = 2.5,
		baseCoinsPerSec = 30000,
		spawnWeight = 0.9,
		zoneTier = 2,
		colors = {
			primary = "#f59e0b",
			secondary = "#991b1b",
			accent = "#fef08a",
			belly = "#fef3c7",
			emissive = "#fbbf24",
		},
		accessory = "red_lantern",
		isSpecial = false,
	}),
	makeSpecies({
		id = "w4_dragon",
		skeleton = "dragon",
		worldId = "w4",
		displayName = "跨年九霄烟花龙",
		englishName = "New Year Celestial Dragon",
		rarity = "mythic",
		minBallDiameter = 22.0,
		ballGrowthGain = 3.2,
		baseCoinsPerSec = 36000,
		spawnWeight = 0.35,
		zoneTier = 2,
		colors = {
			primary = "#e11d48",
			secondary = "#facc15",
			accent = "#22d3ee",
			belly = "#ffe4e6",
			emissive = "#fbbf24",
		},
		accessory = "dragon_pearl",
		isSpecial = false,
	}),

	-- ======================== 特殊限定神兽 (4 只 -> 总计 44 只全图鉴) ========================
	makeSpecies({
		id = "w1_golden_reindeer",
		skeleton = "reindeer",
		worldId = "w1",
		displayName = "金铃圣诞神鹿",
		englishName = "Golden Bell Reindeer",
		rarity = "legendary",
		minBallDiameter = 1.0,
		ballGrowthGain = 1.0,
		baseCoinsPerSec = 75,
		spawnWeight = 0,
		zoneTier = 0,
		colors = {
			primary = "#f59e0b",
			secondary = "#fef08a",
			accent = "#ef4444",
			belly = "#fffbeb",
			emissive = "#fbbf24",
		},
		accessory = "golden_bell",
		isSpecial = true,
	}),
	makeSpecies({
		id = "calendar_nebula_dragon",
		skeleton = "dragon",
		worldId = "w1",
		displayName = "绝版神话·星云冰龙",
		englishName = "Mythic Nebula Frost Dragon",
		rarity = "mythic",
		minBallDiameter = 1.0,
		ballGrowthGain = 2.5,
		baseCoinsPerSec = 1800,
		spawnWeight = 0,
		zoneTier = 0,
		colors = {
			primary = "#4f46e5",
			secondary = "#22d3ee",
			accent = "#fde047",
			belly = "#e0e7ff",
			emissive = "#a855f7",
		},
		accessory = "dragon_pearl",
		isSpecial = true,
	}),
	makeSpecies({
		id = "playtime_ginger_dragon",
		skeleton = "dragon",
		worldId = "w1",
		displayName = "姜饼糖霜翼龙",
		englishName = "Gingerbread Frost Dragon",
		rarity = "mythic",
		minBallDiameter = 1.0,
		ballGrowthGain = 2.6,
		baseCoinsPerSec = 2400,
		spawnWeight = 0,
		zoneTier = 0,
		colors = {
			primary = "#d97706",
			secondary = "#fef3c7",
			accent = "#fb7185",
			belly = "#fffbeb",
			emissive = "#f59e0b",
		},
		accessory = "gingerbread_bow",
		isSpecial = true,
	}),
	makeSpecies({
		id = "secret_sunglasses_duck",
		skeleton = "penguin",
		worldId = "w1",
		displayName = "墨镜整活鸭皇",
		englishName = "Boss Shades Duck",
		rarity = "mythic",
		minBallDiameter = 1.0,
		ballGrowthGain = 1.5,
		baseCoinsPerSec = 3600,
		spawnWeight = 0,
		zoneTier = 0,
		colors = {
			primary = "#facc15",
			secondary = "#f97316",
			accent = "#0f172a",
			belly = "#fef08a",
			emissive = "#fbbf24",
		},
		accessory = "surf_sunglasses",
		isSpecial = true,
	}),
}

PetConfig.SPECIES_LIST = table.freeze(SPECIES_LIST)

local speciesById: { [string]: PetSpecies } = {}
local coreCodexSpecies: { PetSpecies } = {}
local speciesByWorld: { [string]: { PetSpecies } } = {
	w1 = {},
	w2 = {},
	w3 = {},
	w4 = {},
}

for _, sp in ipairs(SPECIES_LIST) do
	speciesById[sp.id] = sp
	if not sp.isSpecial then
		table.insert(coreCodexSpecies, sp)
		local bucket = speciesByWorld[sp.worldId]
		if bucket ~= nil then
			table.insert(bucket, sp)
		end
	end
end

for worldId, bucket in pairs(speciesByWorld) do
	speciesByWorld[worldId] = table.freeze(bucket)
end

PetConfig.SPECIES_BY_ID = table.freeze(speciesById)
PetConfig.CORE_CODEX_SPECIES = table.freeze(coreCodexSpecies)
PetConfig.SPECIES_BY_WORLD = table.freeze(speciesByWorld)

-- 4 档变异倍率配置 (1x / 2x / 4x / 8x)
PetConfig.MUTATIONS = table.freeze({
	normal = table.freeze({
		id = "normal" :: MutationType,
		label = "普通",
		englishLabel = "Normal",
		multiplier = 1,
		baseProbability = 0.85,
		badgeColor = "#94a3b8",
	}),
	gold = table.freeze({
		id = "gold" :: MutationType,
		label = "黄金",
		englishLabel = "Gold",
		multiplier = 2,
		baseProbability = 0.11,
		badgeColor = "#facc15",
	}),
	aurora = table.freeze({
		id = "aurora" :: MutationType,
		label = "极光",
		englishLabel = "Aurora",
		multiplier = 4,
		baseProbability = 0.032,
		badgeColor = "#2dd4bf",
	}),
	mega_rgb = table.freeze({
		id = "mega_rgb" :: MutationType,
		label = "炫彩 RGB",
		englishLabel = "Mega RGB",
		multiplier = 8,
		baseProbability = 0.008,
		badgeColor = "#f43f5e",
	}),
})

-- 3 合 1 升星倍率配置 (1x / 2.5x / 6x / 15x，满星全球 +5%)
PetConfig.STARS = table.freeze({
	[0] = table.freeze({ star = 0, label = "0★", multiplier = 1, globalMaxStarBonus = 0 }),
	[1] = table.freeze({ star = 1, label = "★", multiplier = 2.5, globalMaxStarBonus = 0 }),
	[2] = table.freeze({ star = 2, label = "★★", multiplier = 6, globalMaxStarBonus = 0 }),
	[3] = table.freeze({
		star = 3,
		label = "★★★",
		multiplier = 15,
		globalMaxStarBonus = 0.05,
	}),
})

-- 5 档喂胖体型缩放表 (S / L / XL / Mega / Titan)
PetConfig.SIZE_TIERS = table.freeze({
	S = table.freeze({
		tier = "S" :: SizeTier,
		label = "S 迷你",
		visualScale = 1.0,
		coinsMultiplier = 1.0,
		requiredExp = 0,
		requiresPassD = false,
	}),
	L = table.freeze({
		tier = "L" :: SizeTier,
		label = "L 敦实",
		visualScale = 1.28,
		coinsMultiplier = 1.35,
		requiredExp = 100,
		requiresPassD = false,
	}),
	XL = table.freeze({
		tier = "XL" :: SizeTier,
		label = "XL 巨胖",
		visualScale = 1.62,
		coinsMultiplier = 1.85,
		requiredExp = 350,
		requiresPassD = false,
	}),
	Mega = table.freeze({
		tier = "Mega" :: SizeTier,
		label = "Mega 巨兽",
		visualScale = 2.1,
		coinsMultiplier = 2.6,
		requiredExp = 1000,
		requiresPassD = false,
	}),
	Titan = table.freeze({
		tier = "Titan" :: SizeTier,
		label = "Titan 泰坦巨神",
		visualScale = 2.85,
		coinsMultiplier = 4.0,
		requiredExp = 3000,
		requiresPassD = true,
	}),
})

local sizeTierOrder: { SizeTier } = { "S", "L", "XL", "Mega", "Titan" }
PetConfig.SIZE_TIER_ORDER = table.freeze(sizeTierOrder)

function PetConfig.getSpeciesByWorld(worldId: string, includeSpecial: boolean?): { PetSpecies }
	if includeSpecial then
		local list: { PetSpecies } = {}
		for _, sp in ipairs(SPECIES_LIST) do
			if sp.worldId == worldId then
				table.insert(list, sp)
			end
		end
		return list
	end
	local bucket = speciesByWorld[worldId]
	if bucket ~= nil then
		return bucket
	end
	return {}
end

function PetConfig.tryGetPetSpecies(speciesId: string): PetSpecies?
	return speciesById[speciesId]
end

function PetConfig.getPetSpecies(speciesId: string): PetSpecies
	local found = speciesById[speciesId]
	if found ~= nil then
		return found
	end
	return SPECIES_LIST[1]
end

function PetConfig.rollMutation(luckMultiplier: number?, rngFn: (() -> number)?): MutationType
	local mult = luckMultiplier or 1
	local goldChance = math.min(0.45, PetConfig.MUTATIONS.gold.baseProbability * mult)
	local auroraChance = math.min(0.25, PetConfig.MUTATIONS.aurora.baseProbability * mult)
	local rgbChance = math.min(0.12, PetConfig.MUTATIONS.mega_rgb.baseProbability * mult)

	local roll = if rngFn ~= nil then rngFn() else math.random()
	if roll < rgbChance then
		return "mega_rgb"
	end
	if roll < rgbChance + auroraChance then
		return "aurora"
	end
	if roll < rgbChance + auroraChance + goldChance then
		return "gold"
	end
	return "normal"
end

function PetConfig.computePetCoinsPerSec(
	speciesId: string,
	mutation: MutationType,
	star: number,
	sizeTier: SizeTier
): number
	local species = PetConfig.getPetSpecies(speciesId)
	local mutCfg = PetConfig.MUTATIONS[mutation] or PetConfig.MUTATIONS.normal
	local clampedStar = math.clamp(math.floor(star), 0, 3)
	local starCfg = PetConfig.STARS[clampedStar] or PetConfig.STARS[0]
	local sizeCfg = PetConfig.SIZE_TIERS[sizeTier] or PetConfig.SIZE_TIERS.S
	return species.baseCoinsPerSec
		* mutCfg.multiplier
		* starCfg.multiplier
		* sizeCfg.coinsMultiplier
end

return table.freeze(PetConfig)
