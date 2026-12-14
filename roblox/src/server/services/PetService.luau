--!strict
-- V6.6 Authoritative Pet & 3-Layer Anti-Overflow Funnel Service:
--   1. Pet Capture, Codex Discovery & 100-Slot Hard Cap Funnel
--   2. Layer 1: Auto-Equip Stronger & Manual Slot/Center Assignment (1-based slots 1..maxSlots)
--   3. Layer 2: 3-to-1 Star Merge (Pass D 15% +2-star jump crit & 3* codex +5% global bonus)
--   4. Layer 3: Auto-Melt & Manual Melt + Feed Evolution (S -> L -> XL -> Mega -> Titan)

local DataService = require("../core/DataService")
local NetRouter = require("../core/NetRouter")
local EconomyService = require("./EconomyService")

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local NetContract: any
local PetConfig: any
local UpgradeConfig: any
local WorldConfig: any
local ShopConfig: any

if isRoblox then
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	local sharedFolder = ReplicatedStorage:WaitForChild("Shared")
	local configFolder = ReplicatedStorage:WaitForChild("Config")
	NetContract = dynamicRequire(sharedFolder:WaitForChild("NetContract"))
	PetConfig = dynamicRequire(configFolder:WaitForChild("PetConfig"))
	UpgradeConfig = dynamicRequire(configFolder:WaitForChild("UpgradeConfig"))
	WorldConfig = dynamicRequire(configFolder:WaitForChild("WorldConfig"))
	ShopConfig = dynamicRequire(configFolder:WaitForChild("ShopConfig"))
else
	NetContract = require("../../shared/NetContract")
	PetConfig = require("../../config/PetConfig")
	UpgradeConfig = require("../../config/UpgradeConfig")
	WorldConfig = require("../../config/WorldConfig")
	ShopConfig = require("../../config/ShopConfig")
end

export type PlayerLike = EconomyService.PlayerLike
export type OwnedPet = EconomyService.OwnedPet

export type CaptureItem = {
	speciesId: string,
	mutation: string,
}

export type CaptureBatchSummary = {
	addedCount: number,
	newDiscoveries: { string },
	autoEquippedCount: number,
	mergedCount: number,
	jumpCrits: number,
	meltedCount: number,
	meltExpGained: number,
	meltCoinsGained: number,
	newlyMaxedSpecies: { string },
}

local RARITY_RANK: { [string]: number } = table.freeze({
	common = 0,
	uncommon = 1,
	rare = 2,
	epic = 3,
	legendary = 4,
	mythic = 5,
})

local PetService = {}

local _initialized = false
local _started = false
local _clockFn: () -> number = os.time
local _rngFn: () -> number = math.random
local _uidSeq = 0

local function extractUserId(playerOrId: PlayerLike | number): number
	if typeof(playerOrId) == "number" then
		return math.floor(playerOrId)
	end
	return math.floor((playerOrId :: PlayerLike).UserId)
end

local function resolvePlayerLike(playerOrId: PlayerLike | number): PlayerLike
	if typeof(playerOrId) ~= "number" then
		return playerOrId :: PlayerLike
	end
	local userId = math.floor(playerOrId)
	if isRoblox then
		local Players = game:GetService("Players")
		local found = Players:GetPlayerByUserId(userId)
		if found ~= nil then
			return found :: any
		end
	end
	return { UserId = userId }
end

local function generatePetUid(userId: number): string
	_uidSeq += 1
	return string.format("pet_%d_%d_%d", userId, math.floor(_clockFn()), _uidSeq)
end

local function appendUniqueString(list: { string }, value: string): boolean
	for _, existing in ipairs(list) do
		if existing == value then
			return false
		end
	end
	table.insert(list, value)
	return true
end

local function cloneDict<K, V>(dict: { [K]: V }): { [K]: V }
	return table.clone(dict)
end

local function findPetByUid(data: DataService.PlayerSaveData, uid: string): (OwnedPet?, number?)
	for idx, pet in ipairs(data.pets) do
		if pet.uid == uid then
			return pet :: any, idx
		end
	end
	return nil, nil
end

local function getEquippedPets(data: DataService.PlayerSaveData): { OwnedPet }
	local list: { OwnedPet } = {}
	for _, pet in ipairs(data.pets) do
		if pet.isEquipped then
			table.insert(list, pet :: any)
		end
	end
	table.sort(list, function(a, b)
		return (a.equipSlotIndex or 999) < (b.equipSlotIndex or 999)
	end)
	return list
end

local function getStrongestPet(data: DataService.PlayerSaveData, equippedOnly: boolean): OwnedPet?
	local pool: { OwnedPet } = if equippedOnly then getEquippedPets(data) else data.pets :: any
	if #pool == 0 then
		return nil
	end
	local best = pool[1]
	local bestPower = EconomyService.GetPetCoinsPerSec(best)
	for i = 2, #pool do
		local cand = pool[i]
		local pw = EconomyService.GetPetCoinsPerSec(cand)
		if pw > bestPower then
			best = cand
			bestPower = pw
		end
	end
	return best
end

local function tryAutoEquipIfStronger(
	data: DataService.PlayerSaveData,
	candidate: OwnedPet
): boolean
	if candidate.isEquipped then
		return false
	end
	local maxSlots = EconomyService.GetMaxEquipSlots(data)
	local equipped = getEquippedPets(data)

	if #equipped < maxSlots then
		local used: { [number]: boolean } = {}
		for _, p in ipairs(equipped) do
			if p.equipSlotIndex ~= nil then
				used[p.equipSlotIndex] = true
			end
		end
		local freeSlot = 1
		while used[freeSlot] and freeSlot <= maxSlots do
			freeSlot += 1
		end
		candidate.isEquipped = true
		candidate.equipSlotIndex = freeSlot
		return true
	end

	if #equipped == 0 then
		return false
	end

	local weakest = equipped[1]
	local weakestPower = EconomyService.GetPetCoinsPerSec(weakest)
	for i = 2, #equipped do
		local p = equipped[i]
		local pw = EconomyService.GetPetCoinsPerSec(p)
		if pw < weakestPower then
			weakest = p
			weakestPower = pw
		end
	end

	if EconomyService.GetPetCoinsPerSec(candidate) > weakestPower then
		local slot = weakest.equipSlotIndex or 1
		weakest.isEquipped = false
		weakest.equipSlotIndex = nil
		candidate.isEquipped = true
		candidate.equipSlotIndex = slot
		return true
	end

	return false
end

local function ensureBestEquipped(data: DataService.PlayerSaveData): ()
	local maxSlots = EconomyService.GetMaxEquipSlots(data)
	local equipped = getEquippedPets(data)

	if #equipped < maxSlots and #data.pets > #equipped then
		local unequipped: { OwnedPet } = {}
		for _, p in ipairs(data.pets) do
			if not p.isEquipped then
				table.insert(unequipped, p :: any)
			end
		end
		table.sort(unequipped, function(a, b)
			return EconomyService.GetPetCoinsPerSec(a) > EconomyService.GetPetCoinsPerSec(b)
		end)
		for _, pet in ipairs(unequipped) do
			if #getEquippedPets(data) >= maxSlots then
				break
			end
			tryAutoEquipIfStronger(data, pet)
		end
	end

	for _ = 1, maxSlots do
		local bestUnequipped: OwnedPet? = nil
		local bestPower = -1
		for _, p in ipairs(data.pets) do
			if not p.isEquipped then
				local pw = EconomyService.GetPetCoinsPerSec(p :: any)
				if pw > bestPower then
					bestPower = pw
					bestUnequipped = p :: any
				end
			end
		end
		if bestUnequipped == nil then
			break
		end
		if not tryAutoEquipIfStronger(data, bestUnequipped) then
			break
		end
	end
end

local function mergeThreePetsInternal(
	data: DataService.PlayerSaveData,
	keeper: OwnedPet,
	fodder1: OwnedPet,
	fodder2: OwnedPet
): (boolean, boolean)
	local hasPassD = EconomyService.HasPass(data, "pass_d")
	local maxExp = math.max(keeper.feedExp, fodder1.feedExp, fodder2.feedExp)
	keeper.feedExp = maxExp
	keeper.sizeTier = UpgradeConfig.getSizeTierForExp(keeper.feedExp, hasPassD)

	local jumpChance = if hasPassD
		then (ShopConfig.PASSES.pass_d.effects.mergeJumpStarChance or 0.15)
		else 0
	local jumpedTwo = keeper.star < 2 and jumpChance > 0 and _rngFn() < jumpChance
	local newStar = math.min(3, keeper.star + (if jumpedTwo then 2 else 1))
	keeper.star = newStar

	local remaining: { any } = {}
	for _, p in ipairs(data.pets) do
		if p.uid ~= fodder1.uid and p.uid ~= fodder2.uid then
			table.insert(remaining, p)
		end
	end
	data.pets = remaining

	local unlockedMaxStar = false
	if newStar == 3 then
		unlockedMaxStar = appendUniqueString(data.maxStarSpeciesIds, keeper.speciesId)
	end

	tryAutoEquipIfStronger(data, keeper)
	return jumpedTwo, unlockedMaxStar
end

local function batchMergeAllInternal(data: DataService.PlayerSaveData): (number, number, { string })
	local totalMerges = 0
	local jumpCrits = 0
	local newlyMaxed: { string } = {}

	for _ = 1, 500 do
		local buckets: { [string]: { OwnedPet } } = {}
		for _, pet in ipairs(data.pets) do
			if pet.star < 3 then
				local key = string.format("%s__%s__%d", pet.speciesId, pet.mutation, pet.star)
				local bucket = buckets[key]
				if bucket == nil then
					bucket = {}
					buckets[key] = bucket
				end
				table.insert(bucket, pet :: any)
			end
		end

		local mergedInPass = false
		for _, group in pairs(buckets) do
			if #group >= 3 then
				table.sort(group, function(a, b)
					if a.isEquipped ~= b.isEquipped then
						return a.isEquipped
					end
					return a.feedExp > b.feedExp
				end)
				local jumped, maxed = mergeThreePetsInternal(data, group[1], group[2], group[3])
				totalMerges += 1
				mergedInPass = true
				if jumped then
					jumpCrits += 1
				end
				if maxed then
					table.insert(newlyMaxed, group[1].speciesId)
				end
			end
		end

		if not mergedInPass then
			break
		end
	end

	return totalMerges, jumpCrits, newlyMaxed
end

local function findWeakestUnequippedIndex(data: DataService.PlayerSaveData): number?
	local weakestIdx: number? = nil
	local weakestScore = math.huge
	for i, pet in ipairs(data.pets) do
		if not pet.isEquipped then
			local sp = PetConfig.getPetSpecies(pet.speciesId)
			local specialPenalty = if sp.isSpecial then 1e9 else 0
			local rarityPenalty = (RARITY_RANK[sp.rarity] or 0) * 1e4
			local score = EconomyService.GetPetCoinsPerSec(pet :: any)
				+ pet.star * 1e5
				+ pet.feedExp * 10
				+ rarityPenalty
				+ specialPenalty
			if score < weakestScore then
				weakestScore = score
				weakestIdx = i
			end
		end
	end
	return weakestIdx
end

local function executeMeltAtIndex(data: DataService.PlayerSaveData, index: number): (number, number)
	local victim = data.pets[index] :: OwnedPet
	local species = PetConfig.getPetSpecies(victim.speciesId)
	local worldDef = WorldConfig.WORLDS[species.worldId]
	local worldTierMult = if worldDef ~= nil then worldDef.economyTierMultiplier else 1

	table.remove(data.pets, index)

	local expGained = UpgradeConfig.FEED_PET.autoMeltExpPerPet
	local coinsGained = math.floor(UpgradeConfig.FEED_PET.autoMeltCoinsBase * worldTierMult + 0.5)
	EconomyService.AddCoins(data, coinsGained)

	local recipient = getStrongestPet(data, true) or getStrongestPet(data, false)
	if recipient ~= nil then
		recipient.feedExp += expGained
		recipient.sizeTier = UpgradeConfig.getSizeTierForExp(
			recipient.feedExp,
			EconomyService.HasPass(data, "pass_d")
		)
	end

	return expGained, coinsGained
end

local function enforceThreeLayerFunnel(
	data: DataService.PlayerSaveData
): (number, number, number, number, number, { string })
	local cap = UpgradeConfig.FEED_PET.maxInventoryCapacity
	local mergedCount = 0
	local jumpCrits = 0
	local meltedCount = 0
	local meltExpGained = 0
	local meltCoinsGained = 0
	local newlyMaxedSpecies: { string } = {}

	ensureBestEquipped(data)

	if data.autoMeltEnabled or #data.pets >= math.floor(cap * 0.85) then
		local m, j, maxed = batchMergeAllInternal(data)
		mergedCount += m
		jumpCrits += j
		for _, spId in ipairs(maxed) do
			table.insert(newlyMaxedSpecies, spId)
		end
		if m > 0 then
			ensureBestEquipped(data)
		end
	end

	local maxSlots = EconomyService.GetMaxEquipSlots(data)
	local autoMeltTargetCap = math.min(cap, maxSlots + 12)
	if data.autoMeltEnabled then
		while #data.pets > autoMeltTargetCap do
			local victimIdx = findWeakestUnequippedIndex(data)
			if victimIdx == nil then
				break
			end
			local expG, coinsG = executeMeltAtIndex(data, victimIdx)
			meltedCount += 1
			meltExpGained += expG
			meltCoinsGained += coinsG
		end
	end

	while #data.pets > cap do
		local m, j, maxed = batchMergeAllInternal(data)
		if m > 0 then
			mergedCount += m
			jumpCrits += j
			for _, spId in ipairs(maxed) do
				table.insert(newlyMaxedSpecies, spId)
			end
			ensureBestEquipped(data)
			if #data.pets <= cap then
				break
			end
		end

		local victimIdx = findWeakestUnequippedIndex(data)
		if victimIdx == nil then
			break
		end
		local expG, coinsG = executeMeltAtIndex(data, victimIdx)
		meltedCount += 1
		meltExpGained += expG
		meltCoinsGained += coinsG
	end

	return mergedCount, jumpCrits, meltedCount, meltExpGained, meltCoinsGained, newlyMaxedSpecies
end

function PetService.PushPetsUpdate(playerOrId: PlayerLike | number): boolean
	local userId = extractUserId(playerOrId)
	local data = DataService.GetData(userId)
	if data == nil then
		return false
	end
	local clonedPets: { any } = {}
	for i, pet in ipairs(data.pets) do
		clonedPets[i] = cloneDict(pet :: any)
	end
	local payload = {
		pets = clonedPets,
		discoveredSpeciesIds = table.clone(data.discoveredSpeciesIds),
		maxStarSpeciesIds = table.clone(data.maxStarSpeciesIds),
	}
	return NetRouter.SendToClient(
		resolvePlayerLike(playerOrId),
		NetContract.S2C.PetsUpdate,
		payload
	)
end

function PetService.AddPet(
	playerOrId: PlayerLike | number,
	speciesId: string,
	mutation: string?,
	options: { skipAutoFunnel: boolean? }?
): (OwnedPet?, boolean)
	local userId = extractUserId(playerOrId)
	local data = DataService.GetData(userId)
	if data == nil then
		return nil, false
	end
	if PetConfig.tryGetPetSpecies(speciesId) == nil then
		return nil, false
	end

	local isNewDiscovery = appendUniqueString(data.discoveredSpeciesIds, speciesId)
	local newPet: OwnedPet = {
		uid = generatePetUid(userId),
		speciesId = speciesId,
		mutation = mutation or "normal",
		star = 0,
		sizeTier = "S",
		feedExp = 0,
		isEquipped = false,
		equipSlotIndex = nil,
		obtainedAt = math.floor(_clockFn()),
	}
	table.insert(data.pets, newPet)

	if options == nil or not options.skipAutoFunnel then
		tryAutoEquipIfStronger(data, newPet)
		enforceThreeLayerFunnel(data)
	end

	local surviving = findPetByUid(data, newPet.uid)
	EconomyService.OnEquippedPetsChanged:Fire(resolvePlayerLike(playerOrId))
	PetService.PushPetsUpdate(playerOrId)
	EconomyService.PushStateSnapshot(playerOrId)
	return surviving, isNewDiscovery
end

function PetService.CaptureBatch(
	playerOrId: PlayerLike | number,
	capturedList: { CaptureItem }
): CaptureBatchSummary?
	local userId = extractUserId(playerOrId)
	local data = DataService.GetData(userId)
	if data == nil then
		return nil
	end

	local summary: CaptureBatchSummary = {
		addedCount = 0,
		newDiscoveries = {},
		autoEquippedCount = 0,
		mergedCount = 0,
		jumpCrits = 0,
		meltedCount = 0,
		meltExpGained = 0,
		meltCoinsGained = 0,
		newlyMaxedSpecies = {},
	}

	local now = math.floor(_clockFn())
	for _, item in ipairs(capturedList) do
		if PetConfig.tryGetPetSpecies(item.speciesId) ~= nil then
			summary.addedCount += 1
			if appendUniqueString(data.discoveredSpeciesIds, item.speciesId) then
				table.insert(summary.newDiscoveries, item.speciesId)
			end
			local pet: OwnedPet = {
				uid = generatePetUid(userId),
				speciesId = item.speciesId,
				mutation = item.mutation,
				star = 0,
				sizeTier = "S",
				feedExp = 0,
				isEquipped = false,
				equipSlotIndex = nil,
				obtainedAt = now,
			}
			table.insert(data.pets, pet)
			if tryAutoEquipIfStronger(data, pet) then
				summary.autoEquippedCount += 1
			end
		end
	end

	local merged, jumps, melted, meltExp, meltCoins, maxed = enforceThreeLayerFunnel(data)
	summary.mergedCount = merged
	summary.jumpCrits = jumps
	summary.meltedCount = melted
	summary.meltExpGained = meltExp
	summary.meltCoinsGained = meltCoins
	summary.newlyMaxedSpecies = maxed

	EconomyService.OnEquippedPetsChanged:Fire(resolvePlayerLike(playerOrId))
	PetService.PushPetsUpdate(playerOrId)
	EconomyService.PushStateSnapshot(playerOrId)
	return summary
end

function PetService.GrantFeastMeal(playerOrId: PlayerLike | number, feastExp: number): number
	local userId = extractUserId(playerOrId)
	local data = DataService.GetData(userId)
	if data == nil or feastExp <= 0 then
		return 0
	end

	local hasPassD = EconomyService.HasPass(data, "pass_d")
	local targets = getEquippedPets(data)
	if #targets == 0 then
		local strongest = getStrongestPet(data, false)
		if strongest ~= nil then
			targets = { strongest }
		end
	end

	if #targets == 0 then
		return 0
	end

	for _, pet in ipairs(targets) do
		pet.feedExp += feastExp
		pet.sizeTier = UpgradeConfig.getSizeTierForExp(pet.feedExp, hasPassD)
	end

	data.feastExpBonus = math.max(0, data.feastExpBonus - feastExp)
	EconomyService.OnEquippedPetsChanged:Fire(resolvePlayerLike(playerOrId))
	PetService.PushPetsUpdate(playerOrId)
	EconomyService.PushStateSnapshot(playerOrId)
	return #targets
end

function PetService.EnforceFunnel(playerOrId: PlayerLike | number): ()
	local userId = extractUserId(playerOrId)
	local data = DataService.GetData(userId)
	if data == nil then
		return
	end
	enforceThreeLayerFunnel(data)
	EconomyService.OnEquippedPetsChanged:Fire(resolvePlayerLike(playerOrId))
	PetService.PushPetsUpdate(playerOrId)
	EconomyService.PushStateSnapshot(playerOrId)
end

local function handleRequestEquipPet(player: NetRouter.PlayerLike, payload: any): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local pet = findPetByUid(data, payload.petUid)
	if pet == nil then
		return false, "pet_not_found"
	end

	local maxSlots = EconomyService.GetMaxEquipSlots(data)
	local targetSlot: number? = if typeof(payload.slotIndex) == "number"
		then math.floor(payload.slotIndex)
		else nil

	if targetSlot ~= nil then
		if targetSlot < 1 or targetSlot > maxSlots then
			return false, "slot_out_of_range"
		end
		local occupant: OwnedPet? = nil
		for _, p in ipairs(data.pets) do
			if p.isEquipped and p.equipSlotIndex == targetSlot and p.uid ~= pet.uid then
				occupant = p :: any
				break
			end
		end
		if occupant ~= nil then
			if pet.isEquipped and pet.equipSlotIndex ~= nil then
				occupant.equipSlotIndex = pet.equipSlotIndex
			else
				occupant.isEquipped = false
				occupant.equipSlotIndex = nil
			end
		end
		pet.isEquipped = true
		pet.equipSlotIndex = targetSlot
	elseif not pet.isEquipped then
		local equipped = getEquippedPets(data)
		if #equipped < maxSlots then
			local used: { [number]: boolean } = {}
			for _, p in ipairs(equipped) do
				if p.equipSlotIndex ~= nil then
					used[p.equipSlotIndex] = true
				end
			end
			local freeSlot = 1
			while used[freeSlot] and freeSlot <= maxSlots do
				freeSlot += 1
			end
			pet.isEquipped = true
			pet.equipSlotIndex = freeSlot
		else
			local weakest = equipped[1]
			local weakestPower = EconomyService.GetPetCoinsPerSec(weakest)
			for i = 2, #equipped do
				local pw = EconomyService.GetPetCoinsPerSec(equipped[i])
				if pw < weakestPower then
					weakest = equipped[i]
					weakestPower = pw
				end
			end
			local slot = weakest.equipSlotIndex or 1
			weakest.isEquipped = false
			weakest.equipSlotIndex = nil
			pet.isEquipped = true
			pet.equipSlotIndex = slot
		end
	end

	EconomyService.OnEquippedPetsChanged:Fire(player)
	PetService.PushPetsUpdate(player)
	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestUnequipPet(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local pet = findPetByUid(data, payload.petUid)
	if pet == nil or not pet.isEquipped then
		return false, "pet_not_equipped"
	end

	pet.isEquipped = false
	pet.equipSlotIndex = nil
	EconomyService.OnEquippedPetsChanged:Fire(player)
	PetService.PushPetsUpdate(player)
	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestEquipBestPets(
	player: NetRouter.PlayerLike,
	_payload: any
): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local maxSlots = EconomyService.GetMaxEquipSlots(data)
	local sorted: { OwnedPet } = {}
	for _, p in ipairs(data.pets) do
		p.isEquipped = false
		p.equipSlotIndex = nil
		table.insert(sorted, p :: any)
	end

	table.sort(sorted, function(a, b)
		local pa = EconomyService.GetPetCoinsPerSec(a)
		local pb = EconomyService.GetPetCoinsPerSec(b)
		if pa ~= pb then
			return pa > pb
		end
		if a.star ~= b.star then
			return a.star > b.star
		end
		return a.feedExp > b.feedExp
	end)

	for i = 1, math.min(maxSlots, #sorted) do
		sorted[i].isEquipped = true
		sorted[i].equipSlotIndex = i
	end

	EconomyService.OnEquippedPetsChanged:Fire(player)
	PetService.PushPetsUpdate(player)
	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestMergePets(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local uids = payload.petUids :: { string }
	local candidates: { OwnedPet } = {}
	for _, uid in ipairs(uids) do
		local found = findPetByUid(data, uid)
		if found == nil then
			return false, "pet_not_found"
		end
		table.insert(candidates, found)
	end

	local base = candidates[1]
	if base.star >= 3 then
		return false, "already_max_star"
	end
	for i = 2, 3 do
		local other = candidates[i]
		if
			other.speciesId ~= base.speciesId
			or other.mutation ~= base.mutation
			or other.star ~= base.star
		then
			return false, "merge_mismatch"
		end
	end

	table.sort(candidates, function(a, b)
		if a.isEquipped ~= b.isEquipped then
			return a.isEquipped
		end
		return a.feedExp > b.feedExp
	end)

	mergeThreePetsInternal(data, candidates[1], candidates[2], candidates[3])
	EconomyService.OnEquippedPetsChanged:Fire(player)
	PetService.PushPetsUpdate(player)
	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestFeedPet(player: NetRouter.PlayerLike, payload: any): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local pet = findPetByUid(data, payload.petUid)
	if pet == nil then
		return false, "pet_not_found"
	end

	local hasPassD = EconomyService.HasPass(data, "pass_d")
	local maxTier: string = if hasPassD then "Titan" else "Mega"
	local amount = if typeof(payload.amount) == "number" then math.floor(payload.amount) else 1
	local fedCount = 0
	local failReason: string? = nil

	for _ = 1, amount do
		if pet.sizeTier == maxTier or pet.sizeTier == "Titan" then
			failReason = "max_size_reached"
			break
		end
		local cost = UpgradeConfig.getFeedCostCoins(pet)
		if not EconomyService.SpendCoins(data, cost) then
			failReason = "insufficient_coins"
			break
		end
		pet.feedExp += UpgradeConfig.FEED_PET.expPerFeed
		pet.sizeTier = UpgradeConfig.getSizeTierForExp(pet.feedExp, hasPassD)
		fedCount += 1
	end

	if fedCount == 0 then
		return false, failReason or "feed_failed"
	end

	EconomyService.OnEquippedPetsChanged:Fire(player)
	PetService.PushPetsUpdate(player)
	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestMeltPets(player: NetRouter.PlayerLike, payload: any): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local uids = payload.petUids :: { string }
	local melted = 0
	for _, uid in ipairs(uids) do
		if #data.pets <= 1 then
			break
		end
		local pet, idx = findPetByUid(data, uid)
		if pet ~= nil and idx ~= nil and not pet.isEquipped then
			executeMeltAtIndex(data, idx)
			melted += 1
		end
	end

	if melted == 0 then
		return false, "cannot_melt_pets"
	end

	EconomyService.OnEquippedPetsChanged:Fire(player)
	PetService.PushPetsUpdate(player)
	EconomyService.PushStateSnapshot(player)
	return true, nil
end

function PetService.Init(options: { clockFn: (() -> number)?, rngFn: (() -> number)? }?): ()
	if _initialized then
		return
	end
	if options ~= nil then
		if options.clockFn ~= nil then
			_clockFn = options.clockFn
		end
		if options.rngFn ~= nil then
			_rngFn = options.rngFn
		end
	end
	_initialized = true
end

function PetService.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		PetService.Init()
	end
	_started = true

	NetRouter.RegisterHandler(NetContract.C2S.RequestEquipPet, handleRequestEquipPet)
	NetRouter.RegisterHandler(NetContract.C2S.RequestUnequipPet, handleRequestUnequipPet)
	NetRouter.RegisterHandler(NetContract.C2S.RequestEquipBestPets, handleRequestEquipBestPets)
	NetRouter.RegisterHandler(NetContract.C2S.RequestMergePets, handleRequestMergePets)
	NetRouter.RegisterHandler(NetContract.C2S.RequestFeedPet, handleRequestFeedPet)
	NetRouter.RegisterHandler(NetContract.C2S.RequestMeltPets, handleRequestMeltPets)

	EconomyService.OnAutoMeltToggled:Connect(function(player: any, enabled: boolean)
		if enabled then
			PetService.EnforceFunnel(player)
		end
	end)
end

function PetService.ResetForTests(): ()
	_uidSeq = 0
	_clockFn = os.time
	_rngFn = math.random
	_initialized = false
	_started = false
end

return PetService
