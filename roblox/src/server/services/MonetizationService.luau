--!strict
-- V6.6 Authoritative Monetization, Server Symbiosis Events & Policy-Gated Lucky Wheel Service
-- Hooks ReceiptProcessor signals (NEVER assigns ProcessReceipt) and pushes PurchaseResult + StateSnapshot.

local DataService = require("../core/DataService")
local PolicyGate = require("../core/PolicyGate")
local ReceiptProcessor = require("../core/ReceiptProcessor")
local NetRouter = require("../core/NetRouter")
local EconomyService = require("./EconomyService")
local PetService = require("./PetService")
local YardService = require("./YardService")

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local NetContract: any
local LiveOpsConfig: any
local WorldConfig: any

if isRoblox then
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	local sharedFolder = ReplicatedStorage:WaitForChild("Shared")
	local configFolder = ReplicatedStorage:WaitForChild("Config")
	NetContract = dynamicRequire(sharedFolder:WaitForChild("NetContract"))
	LiveOpsConfig = dynamicRequire(configFolder:WaitForChild("LiveOpsConfig"))
	WorldConfig = dynamicRequire(configFolder:WaitForChild("WorldConfig"))
else
	NetContract = require("../../shared/NetContract")
	LiveOpsConfig = require("../../config/LiveOpsConfig")
	WorldConfig = require("../../config/WorldConfig")
end

local MonetizationService = {}

local _initialized = false
local _started = false
local _clockFn: () -> number = os.time
local _rngFn: () -> number = math.random

local function extractUserId(playerOrId: EconomyService.PlayerLike | number): number
	if typeof(playerOrId) == "number" then
		return math.floor(playerOrId)
	end
	return math.floor((playerOrId :: EconomyService.PlayerLike).UserId)
end

local function resolvePlayerLike(
	playerOrId: EconomyService.PlayerLike | number
): EconomyService.PlayerLike
	if typeof(playerOrId) ~= "number" then
		return playerOrId :: EconomyService.PlayerLike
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

local function getPlayableWorldMultiplier(data: DataService.PlayerSaveData): number
	local worldId = if data.currentWorld == "plaza" then "w1" else data.currentWorld
	local worldDef = WorldConfig.WORLDS[worldId]
	if worldDef ~= nil then
		return worldDef.economyTierMultiplier
	end
	return 1
end

local function grantWheelSector(
	player: EconomyService.PlayerLike,
	data: DataService.PlayerSaveData,
	sector: any
): string
	local rewardType = sector.rewardType :: string
	local worldMult = getPlayableWorldMultiplier(data)

	if rewardType == "coins" then
		local amount = (sector.coinsBase or 5000) * worldMult
		local granted = EconomyService.AddCoins(data, amount)
		return string.format("+%d Coins", granted)
	end

	if rewardType == "robux_tickets" then
		local baseAmt = sector.robuxAmount or 50
		data.spinTickets += 1
		local bonusCoins = EconomyService.AddCoins(data, baseAmt * 50 * worldMult)
		return string.format("+1 Ticket & +%d Coins", bonusCoins)
	end

	if rewardType == "spin_tickets" then
		local tickets = math.max(1, math.floor(sector.spinTickets or 1))
		data.spinTickets += tickets
		return string.format("+%d Spin Tickets", tickets)
	end

	if rewardType == "potion" then
		local pid = if typeof(sector.potionId) == "string" then sector.potionId else "coins_2x"
		local cnt = math.max(1, math.floor(sector.potionCount or 1))
		data.potionInventory[pid] = (data.potionInventory[pid] or 0) + cnt
		return string.format("+%d %s", cnt, pid)
	end

	if rewardType == "species" then
		local speciesId = if typeof(sector.speciesId) == "string"
			then sector.speciesId
			else "w1_dino"
		local mut = if typeof(sector.speciesMutation) == "string"
			then sector.speciesMutation
			else "aurora"
		PetService.AddPet(player, speciesId, mut :: any)
		return speciesId
	end

	return "reward"
end

local function executeWheelSpin(
	player: EconomyService.PlayerLike,
	data: DataService.PlayerSaveData,
	rolls: number
): {
	{
		sectorId: string,
		sectorIndex: number,
		shortLabel: string,
		summary: string,
		isGrandPrize: boolean,
	}
}
	local picked: { any } = {}
	for i = 1, rolls do
		picked[i] = LiveOpsConfig.rollWheelSector(_rngFn)
	end

	if rolls == 10 then
		local allSmall = true
		for _, s in ipairs(picked) do
			if s.id ~= "ws_coins_small" then
				allSmall = false
				break
			end
		end
		if allSmall then
			for _, s in ipairs(LiveOpsConfig.WHEEL_SECTORS) do
				if s.id == "ws_coins_jackpot" then
					picked[10] = s
					break
				end
			end
		end
	end

	local results: {
		{
			sectorId: string,
			sectorIndex: number,
			shortLabel: string,
			summary: string,
			isGrandPrize: boolean,
		}
	} =
		{}

	for _, sector in ipairs(picked) do
		local summary = grantWheelSector(player, data, sector)
		table.insert(results, {
			sectorId = sector.id,
			sectorIndex = sector.index,
			shortLabel = sector.shortLabel,
			summary = summary,
			isGrandPrize = sector.isGrandPrize == true,
		})
	end

	return results
end

local function handleRequestPaidSpin(player: NetRouter.PlayerLike, payload: any): (boolean, string?)
	local userId = extractUserId(player)
	if not PolicyGate.CanUsePaidRandom(userId) then
		return false, "paid_random_restricted"
	end

	local data = DataService.GetData(userId)
	if data == nil then
		return false, "session_not_active"
	end

	local rolls = if typeof(payload) == "table" and typeof(payload.rolls) == "number"
		then math.floor(payload.rolls)
		else 1

	if data.spinTickets < rolls then
		return false, "insufficient_spin_tickets"
	end

	data.spinTickets -= rolls
	local results = executeWheelSpin(player, data, rolls)

	EconomyService.PushStateSnapshot(player)
	NetRouter.SendToClient(player, NetContract.S2C.PurchaseResult, {
		ok = true,
		kind = "wheel_spin",
		mode = "paid",
		rolls = rolls,
		results = results,
	})
	NetRouter.SendToClient(player, NetContract.S2C.VfxSfxCue, {
		cueId = "wheel_win",
		intensity = if rolls >= 10 then 1.2 else 0.9,
		sourceUserId = userId,
	})
	return true, nil
end

local function handleRequestFreeSpin(
	player: NetRouter.PlayerLike,
	_payload: any
): (boolean, string?)
	local userId = extractUserId(player)
	local data = DataService.GetData(userId)
	if data == nil then
		return false, "session_not_active"
	end

	local now = math.floor(_clockFn())
	if now < data.freeSpinNextAt then
		return false, "free_spin_cooldown"
	end

	data.freeSpinNextAt = now + LiveOpsConfig.FREE_SPIN_COOLDOWN_SEC
	local results = executeWheelSpin(player, data, 1)

	EconomyService.PushStateSnapshot(player)
	NetRouter.SendToClient(player, NetContract.S2C.PurchaseResult, {
		ok = true,
		kind = "wheel_spin",
		mode = "free",
		rolls = 1,
		results = results,
	})
	NetRouter.SendToClient(player, NetContract.S2C.VfxSfxCue, {
		cueId = "wheel_win",
		intensity = 0.8,
		sourceUserId = userId,
	})
	return true, nil
end

local function onReceiptPurchaseGranted(
	userId: number,
	productDef: any,
	_data: DataService.PlayerSaveData,
	wasCompensated: boolean?,
	compensationReason: string?
): ()
	local player = resolvePlayerLike(userId)
	local grantKind = productDef.grantKind

	if grantKind == "feast_meal" then
		local exp = if typeof(productDef.grantParam) == "table"
			then (productDef.grantParam.feastExp or 600)
			else 600
		PetService.GrantFeastMeal(userId, exp)
	elseif grantKind == "starter_pack" then
		PetService.EnforceFunnel(userId)
	elseif
		grantKind == "yard_level_min"
		or grantKind == "sky_island_next"
		or grantKind == "sky_island_all"
		or grantKind == "yard_skin"
	then
		YardService.RefreshPlayerYard(userId)
	end

	if productDef.isServerWide and typeof(productDef.grantParam) == "table" then
		local eventId = productDef.grantParam.eventId
		local durationSec = productDef.grantParam.durationSec or 60
		if typeof(eventId) == "string" then
			local now = math.floor(_clockFn())
			local expiresAt = now + durationSec
			EconomyService.SetServerEventActive(eventId, expiresAt)
			NetRouter.Broadcast(NetContract.S2C.ServerEventBanner, {
				eventId = eventId,
				name = productDef.name,
				triggeredByUserId = userId,
				durationSec = durationSec,
				expiresAt = expiresAt,
			})
			NetRouter.Broadcast(NetContract.S2C.VfxSfxCue, {
				cueId = "server_event",
				intensity = 1.0,
				sourceUserId = userId,
			})
		end
	end

	NetRouter.SendToClient(player, NetContract.S2C.PurchaseResult, {
		ok = true,
		kind = "dev_product",
		skuId = productDef.id,
		productId = productDef.productId,
		wasCompensated = wasCompensated == true,
		compensationReason = compensationReason,
	})
	EconomyService.PushStateSnapshot(userId)
end

local function onReceiptPassGranted(
	userId: number,
	passDef: any,
	_data: DataService.PlayerSaveData
): ()
	local player = resolvePlayerLike(userId)
	PetService.EnforceFunnel(userId)
	NetRouter.SendToClient(player, NetContract.S2C.PurchaseResult, {
		ok = true,
		kind = "game_pass",
		skuId = passDef.id,
		gamePassId = passDef.gamePassId,
	})
	EconomyService.PushStateSnapshot(userId)
end

function MonetizationService.Init(
	options: { clockFn: (() -> number)?, rngFn: (() -> number)? }?
): ()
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

function MonetizationService.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		MonetizationService.Init()
	end
	_started = true

	NetRouter.RegisterHandler(NetContract.C2S.RequestPaidSpin, handleRequestPaidSpin)
	NetRouter.RegisterHandler(NetContract.C2S.RequestFreeSpin, handleRequestFreeSpin)

	ReceiptProcessor.OnPurchaseGranted:Connect(onReceiptPurchaseGranted)
	ReceiptProcessor.OnPassGranted:Connect(onReceiptPassGranted)
end

function MonetizationService.ResetForTests(): ()
	_clockFn = os.time
	_rngFn = math.random
	_initialized = false
	_started = false
end

return MonetizationService
