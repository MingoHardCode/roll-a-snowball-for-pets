--!strict
-- Authoritative Financial Transaction Engine & GamePass Monotonic Union Synchronizer
-- THIS FILE IS THE SOLE OWNER OF MarketplaceService.ProcessReceipt IN THE ENTIRE CODEBASE!
--
-- 3-Stage Zero-Dropped-Payment Financial Transaction:
--   Stage 0: Validate receipt & require active loaded profile (else NotProcessedYet)
--   Stage 1: Idempotency check against persistent 200-ID ProcessedPurchaseIds ring buffer
--            + in-flight re-entrancy guard (duplicate -> PurchaseGranted, zero double-grant)
--   Stage 2: Snapshot rollback state -> grant SKU from ShopConfig -> record PurchaseId & AuditLog
--   Stage 3: DataService.SaveNow(player) -> PurchaseGranted ONLY if write succeeds;
--            on write failure, rollback memory state in-place and return NotProcessedYet!

local SaveCompat = require("./SaveCompat")
local DataService = require("./DataService")
local PolicyGate = require("./PolicyGate")

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local ShopConfig: any
if isRoblox then
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	ShopConfig = dynamicRequire(ReplicatedStorage:WaitForChild("Config"):WaitForChild("ShopConfig"))
else
	ShopConfig = require("../../config/ShopConfig")
end

export type ReceiptInfo = {
	PlayerId: number,
	PlaceIdWherePurchased: number?,
	PurchaseId: string,
	ProductId: number,
	CurrencySpent: number?,
	CurrencyType: any?,
}

export type ReceiptProcessorOptions = {
	clockFn: (() -> number)?,
	sleepFn: ((seconds: number) -> ())?,
	ownsPassFn: ((userId: number, gamePassId: number) -> (boolean, string?))?,
	onServerEventFn: ((userId: number, eventId: string, durationSec: number) -> ())?,
	maxPassRetries: number?,
}

local ReceiptProcessor = {}

local function createSignal(): any
	if isRoblox then
		local ReplicatedStorage = game:GetService("ReplicatedStorage")
		local packages = ReplicatedStorage:FindFirstChild("Packages")
		local goodSignalMod = if packages ~= nil then packages:FindFirstChild("GoodSignal") else nil
		if goodSignalMod ~= nil and goodSignalMod:IsA("ModuleScript") then
			local GoodSignal = dynamicRequire(goodSignalMod)
			return GoodSignal.new()
		end
	end
	local listeners: { (...any) -> () } = {}
	return {
		Connect = function(_self: any, fn: (...any) -> ())
			table.insert(listeners, fn)
			return {
				Disconnect = function()
					local idx = table.find(listeners, fn)
					if idx ~= nil then
						table.remove(listeners, idx)
					end
				end,
			}
		end,
		Fire = function(_self: any, ...: any)
			for _, fn in ipairs(table.clone(listeners)) do
				fn(...)
			end
		end,
		DisconnectAll = function()
			table.clear(listeners)
		end,
	}
end

-- Fired ONLY after durable DataService.SaveNow() succeeds:
-- (userId: number, productDef: any, data: PlayerSaveData, wasCompensated: boolean, reason: string?)
ReceiptProcessor.OnPurchaseGranted = createSignal()
-- Fired when a GamePass is newly unlocked (in-game or web sync):
-- (userId: number, passDef: any, data: PlayerSaveData)
ReceiptProcessor.OnPassGranted = createSignal()

local GRANT_DECISION: any = if isRoblox
	then Enum.ProductPurchaseDecision.PurchaseGranted
	else "PurchaseGranted"
local RETRY_DECISION: any = if isRoblox
	then Enum.ProductPurchaseDecision.NotProcessedYet
	else "NotProcessedYet"

ReceiptProcessor.DECISIONS = table.freeze({
	PurchaseGranted = GRANT_DECISION,
	NotProcessedYet = RETRY_DECISION,
})

local _initialized = false
local _started = false
local function defaultSleepFn(seconds: number): ()
	if isRoblox then
		task.wait(seconds)
	end
end

local _clockFn: () -> number = os.time
local _sleepFn: (seconds: number) -> () = defaultSleepFn
local _ownsPassFn: ((userId: number, gamePassId: number) -> (boolean, string?))? = nil
local _onServerEventFn: ((userId: number, eventId: string, durationSec: number) -> ())? = nil
local _maxPassRetries = 3
local _inFlightPurchases: { [string]: boolean } = {}

local function restoreTableInPlace(target: { [any]: any }, snapshot: { [any]: any }): ()
	for k in pairs(target) do
		target[k] = nil
	end
	for k, v in pairs(snapshot) do
		target[k] = v
	end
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

local function grantFallbackCoins(data: SaveCompat.PlayerSaveData, amount: number): ()
	if amount > 0 then
		data.coins += amount
		data.totalCoinsEarned += amount
	end
end

-- Returns (grantedOk, wasCompensated, compensationReason)
-- Hard invariant: NEVER consume Robux and grant nothing on duplicate/maxed deterministic SKUs!
local function grantDevProduct(
	data: SaveCompat.PlayerSaveData,
	productDef: any,
	userId: number,
	nowSec: number
): (boolean, boolean, string?)
	local grantKind = productDef.grantKind
	local param = productDef.grantParam
	local priceRobux = if typeof(productDef.priceRobux) == "number"
		then productDef.priceRobux
		else 0

	if grantKind == "starter_pack" then
		local bonusCoins = if typeof(param) == "table" then (param.bonusCoins or 0) else 0
		if data.starterPackPurchased then
			local compCoins = math.max(5000, bonusCoins * 2)
			grantFallbackCoins(data, compCoins)
			data.spinTickets += 1
			data.feastExpBonus += 300
			return true, true, "duplicate_starter_pack_compensated"
		end

		data.starterPackPurchased = true
		grantFallbackCoins(data, bonusCoins)
		local speciesId = if typeof(param) == "table" then param.bonusSpeciesId else nil
		if typeof(speciesId) == "string" then
			appendUniqueString(data.discoveredSpeciesIds, speciesId)
			table.insert(data.pets, {
				uid = string.format("starter_%d_%d", userId, nowSec),
				speciesId = speciesId,
				mutation = "gold",
				star = 0,
				sizeTier = "L",
				feedExp = 0,
				isEquipped = false,
				equipSlotIndex = nil,
				obtainedAt = nowSec,
			})
		end
		-- Grant 10-minute portable_beam trial voucher
		local prevExpiry = data.trialVouchers.portable_beam or 0
		data.trialVouchers.portable_beam = math.max(prevExpiry, nowSec + 600)
		return true, false, nil
	end

	if grantKind == "server_event" then
		local bonusCoins = if typeof(param) == "table" then (param.bonusCoins or 0) else 0
		grantFallbackCoins(data, bonusCoins)
		return true, false, nil
	end

	if grantKind == "wish_star" then
		local levels = if typeof(param) == "table" then (param.treeLevels or 2) else 2
		data.treeLevel += levels
		return true, false, nil
	end

	if grantKind == "feast_meal" then
		local exp = if typeof(param) == "table" then (param.feastExp or 600) else 600
		data.feastExpBonus += exp
		return true, false, nil
	end

	if grantKind == "yard_level_min" then
		local minLevel = if typeof(param) == "number" then math.floor(param) else 1
		local targetLevel = math.min(SaveCompat.MAX_YARD_LEVEL, minLevel)
		if data.yardShowcaseLevel < targetLevel then
			data.yardShowcaseLevel = targetLevel
			return true, false, nil
		end
		-- Already at or above target level -> deterministic fallback compensation (coins + exp + spin tickets)
		local compCoins = math.max(5000, priceRobux * 100)
		grantFallbackCoins(data, compCoins)
		data.feastExpBonus += math.max(200, priceRobux * 5)
		data.spinTickets += if priceRobux >= 149 then 2 else 1
		return true, true, "yard_level_already_reached_compensated"
	end

	if grantKind == "sky_island_next" then
		local unlockedNew = false
		for _, islandId in ipairs(ShopConfig.SKY_ISLAND_ORDER) do
			if appendUniqueString(data.unlockedSkyIslands, islandId) then
				unlockedNew = true
				break
			end
		end
		if unlockedNew then
			local targetLevel = math.min(SaveCompat.MAX_YARD_LEVEL, 6 + #data.unlockedSkyIslands)
			if data.yardShowcaseLevel < targetLevel then
				data.yardShowcaseLevel = targetLevel
			end
			return true, false, nil
		end
		-- All 4 sky islands already unlocked -> deterministic fallback compensation
		local compCoins = math.max(5000, priceRobux * 150)
		grantFallbackCoins(data, compCoins)
		data.spinTickets += 2
		data.feastExpBonus += 600
		return true, true, "sky_islands_maxed_compensated"
	end

	if grantKind == "sky_island_all" then
		local alreadyOwnedCount = #data.unlockedSkyIslands
		local newlyUnlockedCount = 0
		for _, islandId in ipairs(ShopConfig.SKY_ISLAND_ORDER) do
			if appendUniqueString(data.unlockedSkyIslands, islandId) then
				newlyUnlockedCount += 1
			end
		end
		local wasBelowMax = data.yardShowcaseLevel < SaveCompat.MAX_YARD_LEVEL
		data.yardShowcaseLevel = SaveCompat.MAX_YARD_LEVEL
		if newlyUnlockedCount == 0 and not wasBelowMax then
			-- Already owned all 4 sky islands at Lv.10 -> full fallback compensation
			local compCoins = math.max(10000, priceRobux * 150)
			grantFallbackCoins(data, compCoins)
			data.spinTickets += 3
			data.feastExpBonus += 1000
			return true, true, "sky_chain_maxed_compensated"
		end
		if alreadyOwnedCount > 0 then
			-- Pro-rata tiered compensation for already-unlocked islands (prevents 3-island overpay)
			local totalIslands = math.max(1, #ShopConfig.SKY_ISLAND_ORDER)
			local ratio = math.min(1, alreadyOwnedCount / totalIslands)
			local compCoins = math.max(2500, math.floor(priceRobux * 120 * ratio))
			grantFallbackCoins(data, compCoins)
			data.spinTickets += math.max(1, math.min(3, alreadyOwnedCount))
			data.feastExpBonus += alreadyOwnedCount * 200
			return true, true, "sky_chain_partial_compensated"
		end
		return true, false, nil
	end

	if grantKind == "yard_skin" then
		if typeof(param) == "string" then
			local added = appendUniqueString(data.ownedYardSkins, param)
			data.activeYardSkin = param
			if added then
				return true, false, nil
			end
			-- Already owned skin -> equip & grant deterministic fallback compensation
			local compCoins = math.max(2000, priceRobux * 100)
			grantFallbackCoins(data, compCoins)
			data.spinTickets += 1
			return true, true, "duplicate_yard_skin_compensated"
		end
		return false, false, nil
	end

	if grantKind == "wheel_spin" then
		local spins = if typeof(param) == "number" then math.max(1, math.floor(param)) else 1
		if not PolicyGate.CanUsePaidRandom(userId) then
			-- Policy-restricted fallback: NEVER grant paid random spins; grant deterministic coins + feast exp
			local compCoins = math.max(1000, priceRobux * 120)
			grantFallbackCoins(data, compCoins)
			data.feastExpBonus += math.max(100, priceRobux * 5)
			return true, true, "paid_random_restricted_compensated"
		end
		data.spinTickets += spins
		return true, false, nil
	end

	if grantKind == "potion" then
		if typeof(param) == "table" and typeof(param.potionId) == "string" then
			local potionId = param.potionId :: string
			local count = if typeof(param.count) == "number"
				then math.max(1, math.floor(param.count))
				else 1
			data.potionInventory[potionId] = (data.potionInventory[potionId] or 0) + count
			return true, false, nil
		end
		return false, false, nil
	end

	return false, false, nil
end

function ReceiptProcessor.Init(options: ReceiptProcessorOptions?): ()
	local opts: ReceiptProcessorOptions = options or ({} :: ReceiptProcessorOptions)
	_clockFn = opts.clockFn or os.time
	if opts.sleepFn ~= nil then
		_sleepFn = opts.sleepFn
	end
	_ownsPassFn = opts.ownsPassFn
	_onServerEventFn = opts.onServerEventFn
	_maxPassRetries = opts.maxPassRetries or 3
	_initialized = true
end

function ReceiptProcessor.HandleReceipt(receiptInfo: ReceiptInfo): any
	-- Stage 0: Validate receipt payload and verify active loaded player session
	if typeof(receiptInfo) ~= "table" then
		return RETRY_DECISION
	end

	local userId = receiptInfo.PlayerId
	local purchaseId = receiptInfo.PurchaseId
	local productId = receiptInfo.ProductId

	if
		typeof(userId) ~= "number"
		or typeof(purchaseId) ~= "string"
		or #purchaseId == 0
		or typeof(productId) ~= "number"
	then
		return RETRY_DECISION
	end

	local productDef = ShopConfig.DEV_PRODUCT_BY_ID[productId]
	if productDef == nil then
		return RETRY_DECISION
	end

	if not DataService.IsSessionActive(userId) then
		return RETRY_DECISION
	end

	local data = DataService.GetData(userId)
	if data == nil then
		return RETRY_DECISION
	end

	-- Stage 1: Re-entrancy guard & persistent 200-ID idempotency check
	if _inFlightPurchases[purchaseId] then
		return RETRY_DECISION
	end

	if SaveCompat.hasProcessedPurchaseId(data, purchaseId) then
		return GRANT_DECISION
	end

	-- Stage 2: Deep snapshot for atomic rollback + deterministic SKU grant + audit log
	_inFlightPurchases[purchaseId] = true
	local rollbackSnapshot = SaveCompat.deepClone(data)
	local nowSec = math.floor(_clockFn())

	local granted, wasCompensated, compensationReason =
		grantDevProduct(data, productDef, userId, nowSec)
	if not granted then
		restoreTableInPlace(data :: any, rollbackSnapshot :: any)
		_inFlightPurchases[purchaseId] = nil
		return RETRY_DECISION
	end

	data.totalRobuxSpent += productDef.priceRobux
	SaveCompat.appendProcessedPurchaseId(data, purchaseId)
	SaveCompat.appendAuditEntry(data, {
		purchaseId = purchaseId,
		productId = productId,
		skuId = productDef.id,
		priceRobux = productDef.priceRobux,
		grantedAt = nowSec,
	})

	-- Stage 3: Active DataService.SaveNow flush; rollback on ANY persistence failure!
	local saveOk = DataService.SaveNow(userId)
	_inFlightPurchases[purchaseId] = nil

	if not saveOk then
		restoreTableInPlace(data :: any, rollbackSnapshot :: any)
		return RETRY_DECISION
	end

	-- Fire post-durable-save signal for MonetizationService / NetRouter snapshot push
	ReceiptProcessor.OnPurchaseGranted:Fire(
		userId,
		productDef,
		data,
		wasCompensated,
		compensationReason
	)

	-- Trigger non-transactional visual/server-wide side effects ONLY after durable save succeeds
	if
		productDef.isServerWide
		and _onServerEventFn ~= nil
		and typeof(productDef.grantParam) == "table"
	then
		local eventId = productDef.grantParam.eventId
		local durationSec = productDef.grantParam.durationSec or 60
		if typeof(eventId) == "string" then
			pcall(_onServerEventFn, userId, eventId, durationSec)
		end
	end

	return GRANT_DECISION
end

local function checkGamePassWithRetry(userId: number, gamePassId: number): (boolean, boolean)
	local queryFn = _ownsPassFn
	if queryFn == nil and isRoblox then
		local MarketplaceService = game:GetService("MarketplaceService")
		queryFn = function(uid: number, gpId: number): (boolean, string?)
			local ok, result = pcall(function()
				return MarketplaceService:UserOwnsGamePassAsync(uid, gpId)
			end)
			if not ok then
				return false, tostring(result)
			end
			return result == true, nil
		end
	end

	if queryFn == nil then
		return false, false
	end

	local backoff = 0.25
	for attempt = 1, _maxPassRetries do
		local ok, ownsOrErr, errStr = pcall(queryFn, userId, gamePassId)
		if ok and errStr == nil then
			return true, ownsOrErr == true
		end
		if attempt < _maxPassRetries then
			_sleepFn(backoff)
			backoff *= 2
		end
	end

	-- Transient API failure: signal failure so caller NEVER revokes owned pass
	return false, false
end

-- Monotonic Union GamePass Sync:
-- Merges web/in-game purchases into save.ownedPasses.
-- NEVER removes an already-owned pass on transient MarketplaceService failure or timeout!
function ReceiptProcessor.SyncGamePasses(
	playerOrUserId: DataService.PlayerLike | number
): (boolean, { string })
	local userId = if typeof(playerOrUserId) == "number"
		then math.floor(playerOrUserId)
		else math.floor(playerOrUserId.UserId)

	if not DataService.IsSessionActive(userId) then
		return false, {}
	end

	local data = DataService.GetData(userId)
	if data == nil then
		return false, {}
	end

	local newlyAdded: { string } = {}
	local anyApiSucceeded = false

	for _, passDef in pairs(ShopConfig.PASSES) do
		local apiOk, owns = checkGamePassWithRetry(userId, passDef.gamePassId)
		if apiOk then
			anyApiSucceeded = true
			if owns then
				if appendUniqueString(data.ownedPasses, passDef.id) then
					data.totalRobuxSpent += passDef.priceRobux
					table.insert(newlyAdded, passDef.id)
				end
			end
		end
	end

	if #newlyAdded > 0 then
		DataService.SaveNow(userId)
		for _, passId in ipairs(newlyAdded) do
			local passDef = ShopConfig.PASSES[passId]
			if passDef ~= nil then
				ReceiptProcessor.OnPassGranted:Fire(userId, passDef, data)
			end
		end
	end

	return anyApiSucceeded, newlyAdded
end

function ReceiptProcessor.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		ReceiptProcessor.Init()
	end
	_started = true

	if not isRoblox then
		return
	end

	local MarketplaceService = game:GetService("MarketplaceService")

	-- THE SOLE ProcessReceipt ASSIGNMENT IN THE ENTIRE CODEBASE
	MarketplaceService.ProcessReceipt = function(receiptInfo: ReceiptInfo)
		return ReceiptProcessor.HandleReceipt(receiptInfo)
	end

	MarketplaceService.PromptGamePassPurchaseFinished:Connect(
		function(player: Player, gamePassId: number, wasPurchased: boolean)
			if not wasPurchased then
				return
			end
			local passDef = ShopConfig.PASS_BY_ID[gamePassId]
			if passDef == nil then
				return
			end
			local data = DataService.GetData(player :: any)
			if data == nil then
				return
			end
			if appendUniqueString(data.ownedPasses, passDef.id) then
				data.totalRobuxSpent += passDef.priceRobux
				DataService.SaveNow(player :: any)
				ReceiptProcessor.OnPassGranted:Fire(player.UserId, passDef, data)
			end
		end
	)

	-- Eliminates PlayerAdded race: sync GamePasses strictly after DataService profile session is active
	DataService.OnPlayerLoaded:Connect(function(player: any)
		task.spawn(function()
			ReceiptProcessor.SyncGamePasses(player)
		end)
	end)
end

function ReceiptProcessor.ResetForTests(): ()
	_inFlightPurchases = {}
	_ownsPassFn = nil
	_onServerEventFn = nil
	_initialized = false
	_started = false
	_maxPassRetries = 3
	_clockFn = os.time
	_sleepFn = defaultSleepFn
	ReceiptProcessor.OnPurchaseGranted:DisconnectAll()
	ReceiptProcessor.OnPassGranted:DisconnectAll()
end

return ReceiptProcessor
