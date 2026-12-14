--!strict
-- Canonical strict type contracts for Roll A Snowball For Pets! (V6.6)
-- Zero runtime dependencies; safe for Roblox Studio, luau-lsp, and headless Lune.

export type PlayableWorldId = "w1" | "w2" | "w3" | "w4"
export type WorldId = PlayableWorldId | "plaza"

-- 0 = North (-Z), 1 = East (+X), 2 = South (+Z), 3 = West (-X)
export type ArmIndex = number

export type HubSubzone = "center_fountain" | "inner_market" | "boost_avenue"

export type ZoneType =
	"hub"
	| "boss_bridge"
	| "boss_arena"
	| "yard_zone_a"
	| "yard_divider"
	| "yard_zone_b"
	| "apron"
	| "track"
	| "cloud_sea_oob"

export type LocomotionMode = "walking" | "rolling"

export type ArmLocalResult = {
	zone: ZoneType,
	hubSubzone: HubSubzone?,
	armIndex: ArmIndex?,
	localForward: number,
	localLateral: number,
	radialDistance: number,
	halfWidth: number,
}

export type YardSkinId =
	"default"
	| "arctic_xmas"
	| "tropical_resort"
	| "pastel_cyber"
	| "festive_newyear"

export type SkyIslandId = "L1" | "R1" | "L2" | "R2"

export type PassId = "pass_a" | "pass_b" | "pass_c" | "pass_d" | "pass_e"

export type DevProductId =
	"starter_pack"
	| "dev_gold_rain"
	| "dev_aurora_party"
	| "dev_wish_star"
	| "dev_feast_meal"
	| "dev_plot_deed_stage1"
	| "dev_terrace_upgrade_stage2"
	| "dev_sky_island_unlock"
	| "dev_sky_chain_bundle"
	| "skin_arctic_xmas"
	| "skin_tropical_resort"
	| "skin_pastel_cyber"
	| "skin_festive_newyear"
	| "dev_wheel_spin_1"
	| "dev_wheel_spin_10"
	| "dev_potion_coins_2x"
	| "dev_potion_luck_2x"
	| "dev_potion_growth_2x"

export type ShopSkuId = PassId | DevProductId

export type UpgradeId = "initial_radius" | "roll_growth" | "move_speed" | "stamina_boots"

export type RarityTier = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic"
export type MutationType = "normal" | "gold" | "aurora" | "mega_rgb"
export type SizeTier = "S" | "L" | "XL" | "Mega" | "Titan"

export type OwnedPet = {
	uid: string,
	speciesId: string,
	mutation: MutationType,
	star: number,
	sizeTier: SizeTier,
	feedExp: number,
	isEquipped: boolean,
	equipSlotIndex: number?,
	obtainedAt: number,
}

export type UpgradeLevels = {
	initialRadiusLevel: number,
	rollGrowthLevel: number,
	moveSpeedLevel: number,
	staminaBootsLevel: number,
}

export type PurchaseAuditEntry = {
	purchaseId: string,
	productId: number,
	skuId: string,
	priceRobux: number,
	grantedAt: number,
}

export type ParticlesQuality = "low" | "medium" | "high"

export type ShakePreset =
	"none"
	| "soft"
	| "medium"
	| "heavy"
	| "fragile_break"
	| "cashout_pop"
	| "boss_hit"
	| "boss_stomp"
	| "fever_start"
	| "mega_sticky"
	| "portal_warp"
	| "meteor_impact"
	| "easter_egg"

export type VfxCueId =
	"pet_stick"
	| "candy_pickup"
	| "cashout_pop"
	| "fragile_break"
	| "fever_burst"
	| "boss_hit"
	| "boss_defeat"
	| "portal_warp"
	| "yard_upgrade"
	| "wheel_win"
	| "server_event"
	| "easter_egg"

export type ServerEventId = "gold_rain" | "aurora_party" | "wish_star"

export type TrialVoucherId = "portable_beam" | "super_magnet"

export type PotionId = "coins_2x" | "luck_2x" | "growth_2x"

export type TrialPetState = {
	speciesId: string,
	expiresAt: number,
}

export type SnowballState = {
	mode: LocomotionMode,
	diameter: number,
	attachedCount: number,
	feverRemainingSec: number,
	armIndex: ArmIndex?,
}

export type BossState = {
	isActive: boolean,
	hp: number,
	maxHp: number,
	cycleRemainingSec: number,
	topDamagerUserId: number?,
}

export type SaveMeta = {
	ProcessedPurchaseIds: { string },
	PurchaseAuditLog: { PurchaseAuditEntry },
	CreatedAt: number,
	LastSavedAt: number,
}

export type PlayerSaveData = {
	version: number,
	coins: number,
	totalCoinsEarned: number,
	totalRobuxSpent: number,
	currentWorld: WorldId,
	unlockedWorlds: { PlayableWorldId },
	pets: { OwnedPet },
	discoveredSpeciesIds: { string },
	maxStarSpeciesIds: { string },
	treeLevel: number,
	rebirthCount: number,
	upgrades: UpgradeLevels,
	ownedPasses: { PassId },
	starterPackPurchased: boolean,
	yardShowcaseLevel: number,
	activeYardSkin: YardSkinId,
	ownedYardSkins: { YardSkinId },
	unlockedSkyIslands: { SkyIslandId },
	autoRollEnabled: boolean,
	autoMeltEnabled: boolean,
	spinTickets: number,
	feastExpBonus: number,
	lastSeenAt: number,
	freeSpinNextAt: number,
	trialVouchers: { [string]: number },
	trialPet: TrialPetState?,
	potionInventory: { [string]: number },
	activePotionEndsAt: { [string]: number },
	discoveredEasterEggIds: { string },
	Meta: SaveMeta,
}

export type PolicySnapshot = {
	arePaidRandomItemsRestricted: boolean,
	isSubjectToChinaPolicies: boolean,
	allowedExternalLinkReferences: { string },
	fetchedAt: number,
	isFallbackRestricted: boolean,
}

export type ReceiptDecision = "PurchaseGranted" | "NotProcessedYet"

export type ReceiptInfo = {
	PlayerId: number,
	PlaceIdWherePurchased: number?,
	PurchaseId: string,
	ProductId: number,
	CurrencySpent: number?,
	CurrencyType: any?,
}

export type StateSnapshot = {
	coins: number,
	totalCoinsEarned: number,
	totalRobuxSpent: number,
	currentWorld: WorldId,
	unlockedWorlds: { PlayableWorldId },
	armIndex: ArmIndex?,
	yardShowcaseLevel: number,
	activeYardSkin: YardSkinId,
	ownedYardSkins: { YardSkinId },
	unlockedSkyIslands: { SkyIslandId },
	ownedPasses: { PassId },
	starterPackPurchased: boolean,
	treeLevel: number,
	rebirthCount: number,
	upgrades: UpgradeLevels,
	pets: { OwnedPet },
	petCount: number,
	discoveredSpeciesIds: { string },
	maxStarSpeciesIds: { string },
	autoRollEnabled: boolean,
	autoMeltEnabled: boolean,
	spinTickets: number,
	freeSpinNextAt: number,
	feastExpBonus: number,
	lastSeenAt: number,
	trialVouchers: { [string]: number },
	trialPet: TrialPetState?,
	potionInventory: { [string]: number },
	activePotionEndsAt: { [string]: number },
	discoveredEasterEggIds: { string },
	snowball: SnowballState?,
	activeServerEvents: { [string]: number }?,
	policy: PolicySnapshot,
}

export type PetsUpdatePayload = {
	pets: { OwnedPet },
	discoveredSpeciesIds: { string },
	maxStarSpeciesIds: { string },
}

export type VfxSfxCuePayload = {
	cueId: string,
	worldPos: { number }?,
	intensity: number?,
	comboCount: number?,
	shakePreset: ShakePreset?,
	sourceUserId: number?,
}

return table.freeze({})
