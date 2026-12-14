--!strict
-- Pure V6.6 Save Compatibility, Default Factory, V5/V6.2 -> V6.6 Lossless Migration & Sanitization
-- Zero Roblox engine globals required; runs identically in Roblox Studio and headless Lune.

local SaveCompat = {}

SaveCompat.CURRENT_SAVE_VERSION = 2
SaveCompat.MAX_PROCESSED_PURCHASE_IDS = 200
SaveCompat.MAX_PURCHASE_AUDIT_ENTRIES = 200
SaveCompat.MIN_YARD_LEVEL = 1
SaveCompat.MAX_YARD_LEVEL = 10

local VALID_PLAYABLE_WORLDS: { [string]: boolean } = table.freeze({
	w1 = true,
	w2 = true,
	w3 = true,
	w4 = true,
})

local VALID_WORLDS: { [string]: boolean } = table.freeze({
	w1 = true,
	w2 = true,
	w3 = true,
	w4 = true,
	plaza = true,
})

local VALID_PASSES: { [string]: boolean } = table.freeze({
	pass_a = true,
	pass_b = true,
	pass_c = true,
	pass_d = true,
	pass_e = true,
})

local VALID_YARD_SKINS: { [string]: boolean } = table.freeze({
	default = true,
	arctic_xmas = true,
	tropical_resort = true,
	pastel_cyber = true,
	festive_newyear = true,
})

local VALID_SKY_ISLANDS: { [string]: boolean } = table.freeze({
	L1 = true,
	R1 = true,
	L2 = true,
	R2 = true,
})

local SKY_ISLAND_ORDER = table.freeze({ "L1", "R1", "L2", "R2" })

export type PurchaseAuditEntry = {
	purchaseId: string,
	productId: number,
	skuId: string,
	priceRobux: number,
	grantedAt: number,
}

export type SaveMeta = {
	ProcessedPurchaseIds: { string },
	PurchaseAuditLog: { PurchaseAuditEntry },
	CreatedAt: number,
	LastSavedAt: number,
}

export type UpgradeLevels = {
	initialRadiusLevel: number,
	rollGrowthLevel: number,
	moveSpeedLevel: number,
	staminaBootsLevel: number,
}

export type TrialPetState = {
	speciesId: string,
	expiresAt: number,
}

export type PlayerSaveData = {
	version: number,
	coins: number,
	totalCoinsEarned: number,
	totalRobuxSpent: number,
	currentWorld: string,
	unlockedWorlds: { string },
	pets: { any },
	discoveredSpeciesIds: { string },
	maxStarSpeciesIds: { string },
	treeLevel: number,
	rebirthCount: number,
	upgrades: UpgradeLevels,
	ownedPasses: { string },
	starterPackPurchased: boolean,
	yardShowcaseLevel: number,
	activeYardSkin: string,
	ownedYardSkins: { string },
	unlockedSkyIslands: { string },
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

local function isFiniteNumber(value: any): boolean
	return typeof(value) == "number"
		and value == value
		and value ~= math.huge
		and value ~= -math.huge
end

function SaveCompat.sanitizeNumber(
	value: any,
	fallback: number,
	minVal: number?,
	maxVal: number?
): number
	if not isFiniteNumber(value) then
		return fallback
	end
	local num = value :: number
	if minVal ~= nil and num < minVal then
		num = minVal
	end
	if maxVal ~= nil and num > maxVal then
		num = maxVal
	end
	return num
end

function SaveCompat.sanitizeInt(
	value: any,
	fallback: number,
	minVal: number?,
	maxVal: number?
): number
	local num = SaveCompat.sanitizeNumber(value, fallback, minVal, maxVal)
	return math.floor(num)
end

local function isValidIdString(value: any, maxLen: number): boolean
	if typeof(value) ~= "string" then
		return false
	end
	local str = value :: string
	local len = #str
	if len == 0 or len > maxLen then
		return false
	end
	return string.match(str, "^[A-Za-z0-9_%-%.:]+$") ~= nil
end

local function dedupeStringList(
	rawList: any,
	allowlist: { [string]: boolean }?,
	maxLen: number,
	maxEntries: number?
): { string }
	local result: { string } = {}
	if typeof(rawList) ~= "table" then
		return result
	end
	local seen: { [string]: boolean } = {}
	for _, entry in ipairs(rawList :: { any }) do
		if isValidIdString(entry, maxLen) then
			local id = entry :: string
			if (allowlist == nil or allowlist[id] == true) and not seen[id] then
				seen[id] = true
				table.insert(result, id)
			end
		end
	end
	if maxEntries ~= nil and #result > maxEntries then
		local trimmed: { string } = {}
		local startIdx = #result - maxEntries + 1
		for i = startIdx, #result do
			table.insert(trimmed, result[i])
		end
		return trimmed
	end
	return result
end

function SaveCompat.deepClone<T>(value: T): T
	if typeof(value) ~= "table" then
		return value
	end
	local copy: { [any]: any } = {}
	for k, v in pairs(value :: any) do
		copy[k] = SaveCompat.deepClone(v)
	end
	return (copy :: any) :: T
end

local function sanitizeIdIntMap(
	rawMap: any,
	maxEntries: number,
	maxValue: number?
): { [string]: number }
	local result: { [string]: number } = {}
	if typeof(rawMap) ~= "table" then
		return result
	end
	local count = 0
	for k, v in pairs(rawMap :: { [any]: any }) do
		if count >= maxEntries then
			break
		end
		if isValidIdString(k, 48) and isFiniteNumber(v) then
			local num = SaveCompat.sanitizeInt(v, 0, 0, maxValue)
			if num > 0 then
				result[k :: string] = num
				count += 1
			end
		end
	end
	return result
end

function SaveCompat.createDefaultSave(nowSec: number?): PlayerSaveData
	local ts = if isFiniteNumber(nowSec) then math.floor(nowSec :: number) else os.time()
	return {
		version = SaveCompat.CURRENT_SAVE_VERSION,
		coins = 0,
		totalCoinsEarned = 0,
		totalRobuxSpent = 0,
		currentWorld = "w1",
		unlockedWorlds = { "w1" },
		pets = {},
		discoveredSpeciesIds = {},
		maxStarSpeciesIds = {},
		treeLevel = 1,
		rebirthCount = 0,
		upgrades = {
			initialRadiusLevel = 1,
			rollGrowthLevel = 1,
			moveSpeedLevel = 1,
			staminaBootsLevel = 1,
		},
		ownedPasses = {},
		starterPackPurchased = false,
		yardShowcaseLevel = 1,
		activeYardSkin = "default",
		ownedYardSkins = { "default" },
		unlockedSkyIslands = {},
		autoRollEnabled = false,
		autoMeltEnabled = false,
		spinTickets = 0,
		feastExpBonus = 0,
		lastSeenAt = ts,
		freeSpinNextAt = 0,
		trialVouchers = {},
		trialPet = nil,
		potionInventory = {},
		activePotionEndsAt = {},
		discoveredEasterEggIds = {},
		Meta = {
			ProcessedPurchaseIds = {},
			PurchaseAuditLog = {},
			CreatedAt = ts,
			LastSavedAt = ts,
		},
	}
end

function SaveCompat.migrate(raw: any, nowSec: number?): PlayerSaveData
	local base = SaveCompat.createDefaultSave(nowSec)
	if typeof(raw) ~= "table" then
		return base
	end

	local src = raw :: { [string]: any }
	local ts = base.Meta.LastSavedAt

	base.version = SaveCompat.CURRENT_SAVE_VERSION
	base.coins = SaveCompat.sanitizeNumber(src.coins, 0, 0, nil)
	base.totalCoinsEarned =
		math.max(base.coins, SaveCompat.sanitizeNumber(src.totalCoinsEarned, base.coins, 0, nil))
	base.totalRobuxSpent = SaveCompat.sanitizeNumber(src.totalRobuxSpent, 0, 0, nil)

	-- World unlock & currentWorld validation
	local worlds = dedupeStringList(src.unlockedWorlds, VALID_PLAYABLE_WORLDS, 16, 4)
	local hasW1 = false
	for _, w in ipairs(worlds) do
		if w == "w1" then
			hasW1 = true
			break
		end
	end
	if not hasW1 then
		table.insert(worlds, 1, "w1")
	end
	base.unlockedWorlds = worlds

	if typeof(src.currentWorld) == "string" and VALID_WORLDS[src.currentWorld] then
		base.currentWorld = src.currentWorld
	else
		base.currentWorld = "w1"
	end

	-- Pets & codex lists (preserve veteran pets, scrub NaN fields)
	if typeof(src.pets) == "table" then
		local cleanPets: { any } = {}
		for _, pet in ipairs(src.pets :: { any }) do
			if
				typeof(pet) == "table"
				and isValidIdString(pet.uid, 64)
				and isValidIdString(pet.speciesId, 48)
			then
				local cloned = SaveCompat.deepClone(pet)
				cloned.star = SaveCompat.sanitizeInt(cloned.star, 0, 0, 3)
				cloned.feedExp = SaveCompat.sanitizeNumber(cloned.feedExp, 0, 0, nil)
				cloned.obtainedAt = SaveCompat.sanitizeInt(cloned.obtainedAt, ts, 0, nil)
				cloned.isEquipped = cloned.isEquipped == true
				table.insert(cleanPets, cloned)
			end
		end
		base.pets = cleanPets
	end

	base.discoveredSpeciesIds = dedupeStringList(src.discoveredSpeciesIds, nil, 48, 256)
	base.maxStarSpeciesIds = dedupeStringList(src.maxStarSpeciesIds, nil, 48, 256)

	base.treeLevel = SaveCompat.sanitizeInt(src.treeLevel, 1, 1, 9999)
	base.rebirthCount = SaveCompat.sanitizeInt(src.rebirthCount, 0, 0, 9999)

	if typeof(src.upgrades) == "table" then
		local u = src.upgrades :: { [string]: any }
		base.upgrades.initialRadiusLevel = SaveCompat.sanitizeInt(u.initialRadiusLevel, 1, 1, 999)
		base.upgrades.rollGrowthLevel = SaveCompat.sanitizeInt(u.rollGrowthLevel, 1, 1, 999)
		base.upgrades.moveSpeedLevel = SaveCompat.sanitizeInt(u.moveSpeedLevel, 1, 1, 999)
		base.upgrades.staminaBootsLevel = SaveCompat.sanitizeInt(u.staminaBootsLevel, 1, 1, 999)
	end

	-- Passes & starter pack
	base.ownedPasses = dedupeStringList(src.ownedPasses, VALID_PASSES, 16, 5)
	base.starterPackPurchased = src.starterPackPurchased == true

	-- V6.6 Yard Evolution & Skins & Sky Islands (additive lossless upgrade from V5/V6.2)
	base.yardShowcaseLevel = SaveCompat.sanitizeInt(
		src.yardShowcaseLevel,
		1,
		SaveCompat.MIN_YARD_LEVEL,
		SaveCompat.MAX_YARD_LEVEL
	)

	local ownedSkins = dedupeStringList(src.ownedYardSkins, VALID_YARD_SKINS, 32, 16)
	local hasDefaultSkin = false
	for _, s in ipairs(ownedSkins) do
		if s == "default" then
			hasDefaultSkin = true
			break
		end
	end
	if not hasDefaultSkin then
		table.insert(ownedSkins, 1, "default")
	end
	base.ownedYardSkins = ownedSkins

	local requestedSkin = if typeof(src.activeYardSkin) == "string"
		then src.activeYardSkin
		else "default"
	local ownsRequestedSkin = false
	for _, s in ipairs(ownedSkins) do
		if s == requestedSkin then
			ownsRequestedSkin = true
			break
		end
	end
	base.activeYardSkin = if ownsRequestedSkin then requestedSkin else "default"

	local skyIslands = dedupeStringList(src.unlockedSkyIslands, VALID_SKY_ISLANDS, 8, 4)
	-- Ensure Stage 3 yardShowcaseLevel (7..10) stays consistent with unlockedSkyIslands
	if base.yardShowcaseLevel >= 7 then
		local expectedCount = math.min(4, base.yardShowcaseLevel - 6)
		local existingSet: { [string]: boolean } = {}
		for _, id in ipairs(skyIslands) do
			existingSet[id] = true
		end
		for i = 1, expectedCount do
			local islandId = SKY_ISLAND_ORDER[i]
			if not existingSet[islandId] then
				existingSet[islandId] = true
				table.insert(skyIslands, islandId)
			end
		end
	end
	base.unlockedSkyIslands = skyIslands

	base.autoRollEnabled = src.autoRollEnabled == true
	base.autoMeltEnabled = src.autoMeltEnabled == true
	base.spinTickets = SaveCompat.sanitizeInt(src.spinTickets, 0, 0, 999999)
	base.feastExpBonus = SaveCompat.sanitizeNumber(src.feastExpBonus, 0, 0, nil)
	base.lastSeenAt = SaveCompat.sanitizeInt(src.lastSeenAt, ts, 0, nil)
	base.freeSpinNextAt = SaveCompat.sanitizeInt(src.freeSpinNextAt, 0, 0, nil)
	base.trialVouchers = sanitizeIdIntMap(src.trialVouchers, 16, nil)
	if typeof(src.trialPet) == "table" then
		local rawTrialPet = src.trialPet :: { [string]: any }
		if isValidIdString(rawTrialPet.speciesId, 48) and isFiniteNumber(rawTrialPet.expiresAt) then
			local expiresAt = SaveCompat.sanitizeInt(rawTrialPet.expiresAt, 0, 0, nil)
			if expiresAt > 0 then
				base.trialPet = {
					speciesId = rawTrialPet.speciesId :: string,
					expiresAt = expiresAt,
				}
			end
		end
	end
	base.potionInventory = sanitizeIdIntMap(src.potionInventory, 16, 9999)
	base.activePotionEndsAt = sanitizeIdIntMap(src.activePotionEndsAt, 16, nil)
	base.discoveredEasterEggIds = dedupeStringList(src.discoveredEasterEggIds, nil, 48, 32)

	-- Meta: 200-ID PurchaseId ring buffer & audit log
	if typeof(src.Meta) == "table" then
		local rawMeta = src.Meta :: { [string]: any }
		base.Meta.ProcessedPurchaseIds = dedupeStringList(
			rawMeta.ProcessedPurchaseIds,
			nil,
			128,
			SaveCompat.MAX_PROCESSED_PURCHASE_IDS
		)
		base.Meta.CreatedAt = SaveCompat.sanitizeInt(rawMeta.CreatedAt, ts, 0, nil)
		base.Meta.LastSavedAt = SaveCompat.sanitizeInt(rawMeta.LastSavedAt, ts, 0, nil)

		if typeof(rawMeta.PurchaseAuditLog) == "table" then
			local cleanLog: { PurchaseAuditEntry } = {}
			for _, item in ipairs(rawMeta.PurchaseAuditLog :: { any }) do
				if
					typeof(item) == "table"
					and isValidIdString(item.purchaseId, 128)
					and isValidIdString(item.skuId, 48)
					and isFiniteNumber(item.productId)
				then
					table.insert(cleanLog, {
						purchaseId = item.purchaseId :: string,
						productId = math.floor(item.productId :: number),
						skuId = item.skuId :: string,
						priceRobux = SaveCompat.sanitizeNumber(item.priceRobux, 0, 0, nil),
						grantedAt = SaveCompat.sanitizeInt(item.grantedAt, ts, 0, nil),
					})
				end
			end
			if #cleanLog > SaveCompat.MAX_PURCHASE_AUDIT_ENTRIES then
				local trimmedLog: { PurchaseAuditEntry } = {}
				local startIdx = #cleanLog - SaveCompat.MAX_PURCHASE_AUDIT_ENTRIES + 1
				for i = startIdx, #cleanLog do
					table.insert(trimmedLog, cleanLog[i])
				end
				base.Meta.PurchaseAuditLog = trimmedLog
			else
				base.Meta.PurchaseAuditLog = cleanLog
			end
		end
	end

	return base
end

function SaveCompat.hasProcessedPurchaseId(save: PlayerSaveData, purchaseId: string): boolean
	if save.Meta == nil or save.Meta.ProcessedPurchaseIds == nil then
		return false
	end
	for _, existing in ipairs(save.Meta.ProcessedPurchaseIds) do
		if existing == purchaseId then
			return true
		end
	end
	return false
end

function SaveCompat.appendProcessedPurchaseId(save: PlayerSaveData, purchaseId: string): ()
	if SaveCompat.hasProcessedPurchaseId(save, purchaseId) then
		return
	end
	local list = save.Meta.ProcessedPurchaseIds
	table.insert(list, purchaseId)
	while #list > SaveCompat.MAX_PROCESSED_PURCHASE_IDS do
		table.remove(list, 1)
	end
end

function SaveCompat.appendAuditEntry(save: PlayerSaveData, entry: PurchaseAuditEntry): ()
	local log = save.Meta.PurchaseAuditLog
	table.insert(log, entry)
	while #log > SaveCompat.MAX_PURCHASE_AUDIT_ENTRIES do
		table.remove(log, 1)
	end
end

return table.freeze(SaveCompat)
