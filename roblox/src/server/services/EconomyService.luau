--!strict
-- V6.6 Authoritative Economy Service:
--   1. Multiplicative Global Coins Multiplier (Tree, Rebirth, Max-Star Codex, Yard, Pass C, Prestige, Potions, Server Events)
--   2. Server-authoritative Snowball/Stamina Upgrades, Tree Upgrades, Lossless Rebirth, World Unlocks & Switching
--   3. Full StateSnapshot Builder & Pusher + Passive Coins Tick
--   4. Bindable GoodSignal events for TrackService & PetService without circular requires

local DataService = require("../core/DataService")
local PolicyGate = require("../core/PolicyGate")
local NetRouter = require("../core/NetRouter")
local ArmAllocator = require("../core/ArmAllocator")
local WorldBootstrap = require("../core/WorldBootstrap")

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local NetContract: any
local WorldConfig: any
local ShopConfig: any
local PetConfig: any
local UpgradeConfig: any

if isRoblox then
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	local sharedFolder = ReplicatedStorage:WaitForChild("Shared")
	local configFolder = ReplicatedStorage:WaitForChild("Config")
	NetContract = dynamicRequire(sharedFolder:WaitForChild("NetContract"))
	WorldConfig = dynamicRequire(configFolder:WaitForChild("WorldConfig"))
	ShopConfig = dynamicRequire(configFolder:WaitForChild("ShopConfig"))
	PetConfig = dynamicRequire(configFolder:WaitForChild("PetConfig"))
	UpgradeConfig = dynamicRequire(configFolder:WaitForChild("UpgradeConfig"))
else
	NetContract = require("../../shared/NetContract")
	WorldConfig = require("../../config/WorldConfig")
	ShopConfig = require("../../config/ShopConfig")
	PetConfig = require("../../config/PetConfig")
	UpgradeConfig = require("../../config/UpgradeConfig")
end

export type PlayerLike = NetRouter.PlayerLike

export type OwnedPet = {
	uid: string,
	speciesId: string,
	mutation: string,
	star: number,
	sizeTier: string,
	feedExp: number,
	isEquipped: boolean,
	equipSlotIndex: number?,
	obtainedAt: number,
}

local function createSignal(): DataService.SimpleSignal
	if isRoblox then
		local ReplicatedStorage = game:GetService("ReplicatedStorage")
		local packages = ReplicatedStorage:FindFirstChild("Packages")
		local goodSignalMod = if packages ~= nil then packages:FindFirstChild("GoodSignal") else nil
		if goodSignalMod ~= nil and goodSignalMod:IsA("ModuleScript") then
			local GoodSignal = dynamicRequire(goodSignalMod)
			return GoodSignal.new() :: DataService.SimpleSignal
		end
	end
	local listeners: { (...any) -> () } = {}
	local sig = {} :: any
	function sig:Connect(fn: (...any) -> ()): DataService.SignalConnection
		table.insert(listeners, fn)
		return {
			Disconnect = function()
				local idx = table.find(listeners, fn)
				if idx ~= nil then
					table.remove(listeners, idx)
				end
			end,
		}
	end
	function sig:Fire(...: any): ()
		for _, fn in ipairs(table.clone(listeners)) do
			fn(...)
		end
	end
	function sig:DisconnectAll(): ()
		table.clear(listeners)
	end
	return sig :: DataService.SimpleSignal
end

local function cloneDict<K, V>(dict: { [K]: V }): { [K]: V }
	return table.clone(dict)
end

local EconomyService = {}

EconomyService.OnWorldSwitched = createSignal()
EconomyService.OnAutoMeltToggled = createSignal()
EconomyService.OnEquippedPetsChanged = createSignal()

local _initialized = false
local _started = false
local _clockFn: () -> number = os.time
local _activeServerEvents: { [string]: number } = {}
local _snowballStateProvider: ((userId: number) -> any?)? = nil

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

local function round4(val: number): number
	return math.floor(val * 10000 + 0.5) / 10000
end

local function round2(val: number): number
	return math.floor(val * 100 + 0.5) / 100
end

function EconomyService.HasPass(data: DataService.PlayerSaveData, passId: string): boolean
	for _, id in ipairs(data.ownedPasses) do
		if id == passId then
			return true
		end
	end
	return false
end

function EconomyService.HasWorldUnlocked(data: DataService.PlayerSaveData, worldId: string): boolean
	for _, id in ipairs(data.unlockedWorlds) do
		if id == worldId then
			return true
		end
	end
	return false
end

function EconomyService.GetMaxEquipSlots(data: DataService.PlayerSaveData): number
	return UpgradeConfig.getMaxEquipSlots(data.rebirthCount, EconomyService.HasPass(data, "pass_c"))
end

function EconomyService.SetServerEventActive(eventId: string, expiresAtSec: number): ()
	_activeServerEvents[eventId] = math.floor(expiresAtSec)
end

function EconomyService.IsServerEventActive(eventId: string, nowSec: number?): boolean
	local now = nowSec or _clockFn()
	local exp = _activeServerEvents[eventId]
	if exp == nil then
		return false
	end
	if exp <= now then
		_activeServerEvents[eventId] = nil
		return false
	end
	return true
end

function EconomyService.GetActiveServerEvents(nowSec: number?): { [string]: number }
	local now = nowSec or _clockFn()
	local active: { [string]: number } = {}
	for eventId, exp in pairs(_activeServerEvents) do
		if exp > now then
			active[eventId] = exp
		else
			_activeServerEvents[eventId] = nil
		end
	end
	return active
end

function EconomyService.SetSnowballStateProvider(provider: (userId: number) -> any?): ()
	_snowballStateProvider = provider
end

function EconomyService.IsPotionActive(
	data: DataService.PlayerSaveData,
	potionId: string,
	nowSec: number?
): boolean
	local now = nowSec or _clockFn()
	local endAt = data.activePotionEndsAt[potionId] or 0
	return endAt > now
end

function EconomyService.GetPetCoinsPerSec(pet: OwnedPet): number
	return PetConfig.computePetCoinsPerSec(pet.speciesId, pet.mutation, pet.star, pet.sizeTier)
end

function EconomyService.GetBaseEquippedCoinsPerSec(data: DataService.PlayerSaveData): number
	local total = 0
	for _, pet in ipairs(data.pets) do
		if pet.isEquipped then
			total += EconomyService.GetPetCoinsPerSec(pet :: any)
		end
	end
	return total
end

function EconomyService.GetGlobalMultiplier(
	data: DataService.PlayerSaveData,
	nowSec: number?
): number
	local now = nowSec or _clockFn()
	local treeMult = UpgradeConfig.getTreeCoinsMultiplier(data.treeLevel)
	local rebirthMult = UpgradeConfig.getRebirthMultiplier(data.rebirthCount)
	local codexMaxStarMult = 1 + #data.maxStarSpeciesIds * PetConfig.MAX_STAR_SPECIES_GLOBAL_BONUS

	local yardLvl = math.clamp(math.floor(data.yardShowcaseLevel), 1, 10)
	local yardDef = ShopConfig.YARD_LEVELS[yardLvl]
	local yardPassiveMult = 1 + (if yardDef ~= nil then yardDef.passiveBonusPct / 100 else 0)

	local passCMult = if EconomyService.HasPass(data, "pass_c")
		then (ShopConfig.PASSES.pass_c.effects.globalCoinsMultiplier or 2.0)
		else 1.0

	local auroraMult = if EconomyService.IsServerEventActive("aurora_party", now) then 2.0 else 1.0

	local prestigeDef = ShopConfig.getPrestigeTierForSpent(data.totalRobuxSpent)
	local prestigeCoinsMult = 1 + prestigeDef.globalCoinsBonus
	local prestigePetRateMult = 1 + prestigeDef.petRateBonus

	local potionCoinsMult = if EconomyService.IsPotionActive(data, "coins_2x", now)
		then 2.0
		else 1.0

	return round4(
		treeMult
			* rebirthMult
			* codexMaxStarMult
			* yardPassiveMult
			* passCMult
			* auroraMult
			* prestigeCoinsMult
			* prestigePetRateMult
			* potionCoinsMult
	)
end

function EconomyService.GetTotalCoinsPerSec(
	data: DataService.PlayerSaveData,
	nowSec: number?
): number
	local now = nowSec or _clockFn()
	local base = EconomyService.GetBaseEquippedCoinsPerSec(data)
	local trialBase = 0
	if data.trialPet ~= nil and data.trialPet.expiresAt > now then
		local sp = PetConfig.tryGetPetSpecies(data.trialPet.speciesId)
		if sp ~= nil then
			local maxWorldMult = 1
			for _, wid in ipairs(data.unlockedWorlds) do
				local w = WorldConfig.WORLDS[wid]
				if w ~= nil and w.economyTierMultiplier > maxWorldMult then
					maxWorldMult = w.economyTierMultiplier
				end
			end
			trialBase = math.min(sp.baseCoinsPerSec * 2, 120 * maxWorldMult * 1.5)
		end
	end
	return round2((base + trialBase) * EconomyService.GetGlobalMultiplier(data, now))
end

function EconomyService.GetEffectiveInitialDiameter(data: DataService.PlayerSaveData): number
	local base = UpgradeConfig.getUpgradeValue("initial_radius", data.upgrades.initialRadiusLevel)
	local starterBonus = if data.starterPackPurchased then 0.5 else 0
	local passABonus = if EconomyService.HasPass(data, "pass_a")
		then (ShopConfig.PASSES.pass_a.effects.initialDiameterBonusPct or 0.3)
		else 0
	return round2(base * (1 + starterBonus + passABonus))
end

function EconomyService.GetEffectiveRollGrowthMultiplier(
	data: DataService.PlayerSaveData,
	isManual: boolean,
	nowSec: number?
): number
	local now = nowSec or _clockFn()
	local base = UpgradeConfig.getUpgradeValue("roll_growth", data.upgrades.rollGrowthLevel)
	local passAMult = if isManual and EconomyService.HasPass(data, "pass_a")
		then (ShopConfig.PASSES.pass_a.effects.manualGrowthMultiplier or 2.0)
		else 1.0
	local auroraMult = if EconomyService.IsServerEventActive("aurora_party", now) then 1.3 else 1.0
	local goldRainMult = if EconomyService.IsServerEventActive("gold_rain", now) then 3.0 else 1.0
	local potionMult = if EconomyService.IsPotionActive(data, "growth_2x", now) then 2.0 else 1.0
	return round2(base * passAMult * auroraMult * goldRainMult * potionMult)
end

function EconomyService.GetEffectiveMutationLuckMultiplier(
	data: DataService.PlayerSaveData,
	nowSec: number?
): number
	local now = nowSec or _clockFn()
	local passDMult = if EconomyService.HasPass(data, "pass_d") then 2 else 1
	local auroraMult = if EconomyService.IsServerEventActive("aurora_party", now) then 2 else 1
	local potionMult = if EconomyService.IsPotionActive(data, "luck_2x", now) then 2 else 1
	return passDMult * auroraMult * potionMult
end

function EconomyService.AddCoins(data: DataService.PlayerSaveData, amount: number): number
	if typeof(amount) ~= "number" or amount ~= amount or amount <= 0 then
		return 0
	end
	local valid = math.floor(amount)
	if valid <= 0 then
		return 0
	end
	data.coins += valid
	data.totalCoinsEarned += valid
	return valid
end

function EconomyService.SpendCoins(data: DataService.PlayerSaveData, cost: number): boolean
	if typeof(cost) ~= "number" or cost ~= cost or cost < 0 or cost == math.huge then
		return false
	end
	local valid = math.floor(cost)
	if data.coins < valid then
		return false
	end
	data.coins = math.max(0, data.coins - valid)
	return true
end

function EconomyService.GetEquippedPetSpeciesIds(data: DataService.PlayerSaveData): { string }
	local equipped: { OwnedPet } = {}
	for _, pet in ipairs(data.pets) do
		if pet.isEquipped then
			table.insert(equipped, pet :: any)
		end
	end
	table.sort(equipped, function(a, b)
		return (a.equipSlotIndex or 999) < (b.equipSlotIndex or 999)
	end)
	local speciesIds: { string } = {}
	for _, pet in ipairs(equipped) do
		table.insert(speciesIds, pet.speciesId)
	end
	return speciesIds
end

function EconomyService.BuildStateSnapshot(playerOrId: PlayerLike | number): any?
	local userId = extractUserId(playerOrId)
	local data = DataService.GetData(userId)
	if data == nil then
		return nil
	end

	local clonedPets: { any } = {}
	for i, pet in ipairs(data.pets) do
		clonedPets[i] = cloneDict(pet :: any)
	end

	local snowballState = if _snowballStateProvider ~= nil
		then _snowballStateProvider(userId)
		else nil

	return {
		coins = data.coins,
		coinsPerSec = EconomyService.GetTotalCoinsPerSec(data),
		globalMultiplier = EconomyService.GetGlobalMultiplier(data),
		totalCoinsEarned = data.totalCoinsEarned,
		totalRobuxSpent = data.totalRobuxSpent,
		currentWorld = data.currentWorld,
		unlockedWorlds = table.clone(data.unlockedWorlds),
		armIndex = ArmAllocator.GetArm(userId),
		yardShowcaseLevel = data.yardShowcaseLevel,
		activeYardSkin = data.activeYardSkin,
		ownedYardSkins = table.clone(data.ownedYardSkins),
		unlockedSkyIslands = table.clone(data.unlockedSkyIslands),
		ownedPasses = table.clone(data.ownedPasses),
		starterPackPurchased = data.starterPackPurchased,
		treeLevel = data.treeLevel,
		rebirthCount = data.rebirthCount,
		upgrades = cloneDict(data.upgrades :: any),
		pets = clonedPets,
		petCount = #clonedPets,
		equippedPetIds = EconomyService.GetEquippedPetSpeciesIds(data),
		discoveredSpeciesIds = table.clone(data.discoveredSpeciesIds),
		maxStarSpeciesIds = table.clone(data.maxStarSpeciesIds),
		autoRollEnabled = data.autoRollEnabled,
		autoMeltEnabled = data.autoMeltEnabled,
		spinTickets = data.spinTickets,
		freeSpinNextAt = data.freeSpinNextAt,
		feastExpBonus = data.feastExpBonus,
		lastSeenAt = data.lastSeenAt,
		trialVouchers = cloneDict(data.trialVouchers),
		trialPet = if data.trialPet ~= nil then cloneDict(data.trialPet :: any) else nil,
		potionInventory = cloneDict(data.potionInventory),
		activePotionEndsAt = cloneDict(data.activePotionEndsAt),
		discoveredEasterEggIds = table.clone(data.discoveredEasterEggIds),
		snowball = snowballState,
		activeServerEvents = EconomyService.GetActiveServerEvents(),
		policy = PolicyGate.GetPolicySnapshot(userId),
	}
end

function EconomyService.PushStateSnapshot(playerOrId: PlayerLike | number): boolean
	local snapshot = EconomyService.BuildStateSnapshot(playerOrId)
	if snapshot == nil then
		return false
	end
	local playerLike = resolvePlayerLike(playerOrId)
	return NetRouter.SendToClient(playerLike, NetContract.S2C.StateSnapshot, snapshot)
end

local function getUpgradeLevel(data: DataService.PlayerSaveData, upgradeId: string): number
	if upgradeId == "initial_radius" then
		return data.upgrades.initialRadiusLevel
	elseif upgradeId == "roll_growth" then
		return data.upgrades.rollGrowthLevel
	elseif upgradeId == "move_speed" then
		return data.upgrades.moveSpeedLevel
	elseif upgradeId == "stamina_boots" then
		return data.upgrades.staminaBootsLevel
	end
	return 1
end

local function setUpgradeLevel(
	data: DataService.PlayerSaveData,
	upgradeId: string,
	newLevel: number
): ()
	if upgradeId == "initial_radius" then
		data.upgrades.initialRadiusLevel = newLevel
	elseif upgradeId == "roll_growth" then
		data.upgrades.rollGrowthLevel = newLevel
	elseif upgradeId == "move_speed" then
		data.upgrades.moveSpeedLevel = newLevel
	elseif upgradeId == "stamina_boots" then
		data.upgrades.staminaBootsLevel = newLevel
	end
end

local function countDiscoveredInWorld(data: DataService.PlayerSaveData, worldId: string): number
	local count = 0
	for _, speciesId in ipairs(data.discoveredSpeciesIds) do
		local sp = PetConfig.tryGetPetSpecies(speciesId)
		if sp ~= nil and sp.worldId == worldId and not sp.isSpecial then
			count += 1
		end
	end
	return count
end

local function handleRequestStateSync(
	player: NetRouter.PlayerLike,
	_payload: any
): (boolean, string?)
	local pushed = EconomyService.PushStateSnapshot(player)
	NetRouter.SendToClient(
		player,
		NetContract.S2C.PolicySnapshot,
		PolicyGate.GetPolicySnapshot(player.UserId)
	)
	if not pushed then
		return false, "session_not_active"
	end
	return true, nil
end

local function handleRequestUpgrade(player: NetRouter.PlayerLike, payload: any): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local upgradeId = payload.upgradeId :: string
	local cfg = UpgradeConfig.SNOWBALL_UPGRADES[upgradeId]
	if cfg == nil then
		return false, "unknown_upgrade"
	end

	local count = if typeof(payload.count) == "number" then math.floor(payload.count) else 1
	local purchased = 0
	local failReason: string? = nil

	for _ = 1, count do
		local curLevel = getUpgradeLevel(data, upgradeId)
		if curLevel >= cfg.maxLevel then
			failReason = "max_level"
			break
		end
		local cost = UpgradeConfig.getUpgradeCost(upgradeId, curLevel)
		if not EconomyService.SpendCoins(data, cost) then
			failReason = "insufficient_coins"
			break
		end
		setUpgradeLevel(data, upgradeId, curLevel + 1)
		purchased += 1
	end

	if purchased == 0 then
		return false, failReason or "upgrade_failed"
	end

	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestUnlockWorld(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local worldId = payload.worldId :: string
	local worldDef = WorldConfig.WORLDS[worldId]
	if worldDef == nil then
		return false, "unknown_world"
	end

	if EconomyService.HasWorldUnlocked(data, worldId) then
		return false, "already_unlocked"
	end

	local prevWorldId = worldDef.unlockRequirement.previousWorldId
	if prevWorldId ~= nil and not EconomyService.HasWorldUnlocked(data, prevWorldId) then
		return false, "missing_previous_world"
	end

	local prevCodexCount = if prevWorldId ~= nil
		then countDiscoveredInWorld(data, prevWorldId)
		else 0
	local _, effectiveCost, _ = WorldConfig.getEffectiveUnlockCost(worldId, prevCodexCount)

	if not EconomyService.SpendCoins(data, effectiveCost) then
		return false, "insufficient_coins"
	end

	table.insert(data.unlockedWorlds, worldId)
	data.currentWorld = worldId
	ArmAllocator.SyncPlayerAttributes(player, worldId)
	WorldBootstrap.LogFunnelStep(
		player,
		"world_progression",
		#data.unlockedWorlds,
		"unlock_" .. worldId
	)
	EconomyService.OnWorldSwitched:Fire(player, worldId)
	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestSwitchWorld(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local worldId = payload.worldId :: string
	if not EconomyService.HasWorldUnlocked(data, worldId) then
		return false, "world_locked"
	end

	data.currentWorld = worldId
	ArmAllocator.SyncPlayerAttributes(player, worldId)
	EconomyService.OnWorldSwitched:Fire(player, worldId)
	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestToggleAutoRoll(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	data.autoRollEnabled = payload.enabled == true
	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestToggleAutoMelt(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local enabled = payload.enabled == true
	data.autoMeltEnabled = enabled
	EconomyService.OnAutoMeltToggled:Fire(player, enabled)
	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestUpgradeTree(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local count = if typeof(payload) == "table" and typeof(payload.count) == "number"
		then math.floor(payload.count)
		else 1
	local purchased = 0
	local failReason: string? = nil

	for _ = 1, count do
		if data.treeLevel >= UpgradeConfig.TREE_UPGRADE.maxLevel then
			failReason = "max_level"
			break
		end
		local cost = UpgradeConfig.getTreeUpgradeCost(data.treeLevel)
		if not EconomyService.SpendCoins(data, cost) then
			failReason = "insufficient_coins"
			break
		end
		data.treeLevel += 1
		purchased += 1
	end

	if purchased == 0 then
		return false, failReason or "tree_upgrade_failed"
	end

	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestRebirth(player: NetRouter.PlayerLike, _payload: any): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	if data.treeLevel < UpgradeConfig.TREE_UPGRADE.rebirthRequiredTreeLevel then
		return false, "tree_level_too_low"
	end

	data.treeLevel = 1
	data.rebirthCount += 1
	EconomyService.PushStateSnapshot(player)
	NetRouter.SendToClient(player, NetContract.S2C.VfxSfxCue, {
		cueId = "yard_upgrade",
		intensity = 1.0,
		shakePreset = "heavy",
		sourceUserId = player.UserId,
	})
	return true, nil
end

function EconomyService.Init(options: { clockFn: (() -> number)? }?): ()
	if _initialized then
		return
	end
	if options ~= nil and options.clockFn ~= nil then
		_clockFn = options.clockFn
	end
	_initialized = true
end

function EconomyService.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		EconomyService.Init()
	end
	_started = true

	NetRouter.RegisterHandler(NetContract.C2S.RequestStateSync, handleRequestStateSync)
	NetRouter.RegisterHandler(NetContract.C2S.RequestUpgrade, handleRequestUpgrade)
	NetRouter.RegisterHandler(NetContract.C2S.RequestUnlockWorld, handleRequestUnlockWorld)
	NetRouter.RegisterHandler(NetContract.C2S.RequestSwitchWorld, handleRequestSwitchWorld)
	NetRouter.RegisterHandler(NetContract.C2S.RequestToggleAutoRoll, handleRequestToggleAutoRoll)
	NetRouter.RegisterHandler(NetContract.C2S.RequestToggleAutoMelt, handleRequestToggleAutoMelt)
	NetRouter.RegisterHandler(NetContract.C2S.RequestUpgradeTree, handleRequestUpgradeTree)
	NetRouter.RegisterHandler(NetContract.C2S.RequestRebirth, handleRequestRebirth)

	DataService.OnPlayerLoaded:Connect(function(player: any)
		EconomyService.PushStateSnapshot(player)
	end)
	ArmAllocator.OnArmAllocated:Connect(function(_userId: number, _armIndex: number, player: any)
		if player ~= nil then
			EconomyService.PushStateSnapshot(player)
		end
	end)

	if isRoblox then
		local Players = game:GetService("Players")
		task.spawn(function()
			while _started do
				task.wait(1)
				local now = _clockFn()
				for _, player in ipairs(Players:GetPlayers()) do
					local data = DataService.GetData(player :: any)
					if data ~= nil then
						local cps = EconomyService.GetTotalCoinsPerSec(data, now)
						if cps >= 1 then
							EconomyService.AddCoins(data, cps)
						end
					end
				end
			end
		end)
	end
end

function EconomyService.ResetForTests(): ()
	_activeServerEvents = {}
	_snowballStateProvider = nil
	_clockFn = os.time
	_initialized = false
	_started = false
	EconomyService.OnWorldSwitched:DisconnectAll()
	EconomyService.OnAutoMeltToggled:DisconnectAll()
	EconomyService.OnEquippedPetsChanged:DisconnectAll()
end

return EconomyService
