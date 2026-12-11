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

local function grantDevProduct(
	data: SaveCompat.PlayerSaveData,
	productDef: any,
	userId: number,
	nowSec: number
): boolean
	local grantKind = productDef.grantKind
	local param = productDef.grantParam

	if grantKind == "starter_pack" then
		data.starterPackPurchased = true
		local bonusCoins = if typeof(param) == "table" then (param.bonusCoins or 0) else 0
		if bonusCoins > 0 then
			data.coins += bonusCoins
			data.totalCoinsEarned += bonusCoins
		end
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
		return true
	end

	if grantKind == "server_event" then
		local bonusCoins = if typeof(param) == "table" then (param.bonusCoins or 0) else 0
		if bonusCoins > 0 then
			data.coins += bonusCoins
			data.totalCoinsEarned += bonusCoins
		end
		return true
	end

	if grantKind == "wish_star" then
		local levels = if typeof(param) == "table" then (param.treeLevels or 2) else 2
		data.treeLevel += levels
		return true
	end

	if grantKind == "feast_meal" then
		local exp = if typeof(param) == "table" then (param.feastExp or 600) else 600
		data.feastExpBonus += exp
		return true
	end

	if grantKind == "yard_level_min" then
		local minLevel = if typeof(param) == "number" then math.floor(param) else 1
		if data.yardShowcaseLevel < minLevel then
			data.yardShowcaseLevel = math.min(SaveCompat.MAX_YARD_LEVEL, minLevel)
		end
		return true
	end

	if grantKind == "sky_island_next" then
		for _, islandId in ipairs(ShopConfig.SKY_ISLAND_ORDER) do
			if appendUniqueString(data.unlockedSkyIslands, islandId) then
				break
			end
		end
		local targetLevel = math.min(SaveCompat.MAX_YARD_LEVEL, 6 + #data.unlockedSkyIslands)
		if data.yardShowcaseLevel < targetLevel then
			data.yardShowcaseLevel = targetLevel
		end
		return true
	end

	if grantKind == "sky_island_all" then
		for _, islandId in ipairs(ShopConfig.SKY_ISLAND_ORDER) do
			appendUniqueString(data.unlockedSkyIslands, islandId)
		end
		data.yardShowcaseLevel = SaveCompat.MAX_YARD_LEVEL
		return true
	end

	if grantKind == "yard_skin" then
		if typeof(param) == "string" then
			appendUniqueString(data.ownedYardSkins, param)
			data.activeYardSkin = param
			return true
		end
		return false
	end

	return false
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

	local granted = grantDevProduct(data, productDef, userId, nowSec)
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
					table.insert(newlyAdded, passDef.id)
				end
			end
		end
	end

	if #newlyAdded > 0 then
		DataService.SaveNow(userId)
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
	local Players = game:GetService("Players")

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
			end
		end
	)

	Players.PlayerAdded:Connect(function(player: Player)
		task.defer(function()
			ReceiptProcessor.SyncGamePasses(player :: any)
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
end

return ReceiptProcessor
