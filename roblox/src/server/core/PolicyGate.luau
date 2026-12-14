--!strict
-- Server-side PolicyService Cache & Paid-Random Compliance Gate
-- Hard invariant: Fail-safe restricted if PolicyService errors; NEVER trust client policy flags.
-- Deterministic Yard Lv.1-10 / Skins / Sky Islands / GamePasses remain 100% allowed even in restricted regions.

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

export type PolicySnapshot = {
	arePaidRandomItemsRestricted: boolean,
	isSubjectToChinaPolicies: boolean,
	allowedExternalLinkReferences: { string },
	fetchedAt: number,
	isFallbackRestricted: boolean,
}

export type PlayerLike = {
	UserId: number,
}

export type PolicyGateOptions = {
	getPolicyFn: ((player: PlayerLike) -> (any?, string?))?,
	clockFn: (() -> number)?,
}

local PolicyGate = {}

PolicyGate.OnPolicyFetched = (function()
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
end)()

local _cache: { [number]: PolicySnapshot } = {}
local _getPolicyFn: ((player: PlayerLike) -> (any?, string?))? = nil
local _clockFn: () -> number = os.time
local _started = false

local function makeFallbackSnapshot(nowSec: number): PolicySnapshot
	return table.freeze({
		arePaidRandomItemsRestricted = true,
		isSubjectToChinaPolicies = false,
		allowedExternalLinkReferences = table.freeze({}),
		fetchedAt = nowSec,
		isFallbackRestricted = true,
	})
end

local function extractUserId(playerOrId: PlayerLike | number): number
	if typeof(playerOrId) == "number" then
		return math.floor(playerOrId)
	end
	return math.floor((playerOrId :: PlayerLike).UserId)
end

function PolicyGate.Init(options: PolicyGateOptions?): ()
	local opts: PolicyGateOptions = options or ({} :: PolicyGateOptions)
	_getPolicyFn = opts.getPolicyFn
	_clockFn = opts.clockFn or os.time
end

function PolicyGate.FetchPolicyForPlayer(player: PlayerLike): PolicySnapshot
	local userId = extractUserId(player)
	local nowSec = math.floor(_clockFn())

	local fetchFn = _getPolicyFn
	if fetchFn == nil and isRoblox then
		local PolicyService = game:GetService("PolicyService")
		fetchFn = function(p: PlayerLike): (any?, string?)
			local ok, info = pcall(function()
				return PolicyService:GetPolicyInfoForPlayerAsync(p :: any)
			end)
			if not ok then
				return nil, tostring(info)
			end
			return info, nil
		end
	end

	if fetchFn == nil then
		local fallback = makeFallbackSnapshot(nowSec)
		_cache[userId] = fallback
		return fallback
	end

	local callOk, rawInfo, errStr = pcall(fetchFn, player)
	if not callOk or typeof(rawInfo) ~= "table" or errStr ~= nil then
		local fallback = makeFallbackSnapshot(nowSec)
		_cache[userId] = fallback
		return fallback
	end

	local links: { string } = {}
	if typeof(rawInfo.AllowedExternalLinkReferences) == "table" then
		for _, link in ipairs(rawInfo.AllowedExternalLinkReferences :: { any }) do
			if typeof(link) == "string" then
				table.insert(links, link)
			end
		end
	end

	local snapshot: PolicySnapshot = table.freeze({
		arePaidRandomItemsRestricted = rawInfo.ArePaidRandomItemsRestricted == true,
		isSubjectToChinaPolicies = rawInfo.IsSubjectToChinaPolicies == true,
		allowedExternalLinkReferences = table.freeze(links),
		fetchedAt = nowSec,
		isFallbackRestricted = false,
	})

	_cache[userId] = snapshot
	PolicyGate.OnPolicyFetched:Fire(player, snapshot)
	return snapshot
end

function PolicyGate.GetPolicySnapshot(playerOrId: PlayerLike | number): PolicySnapshot
	local userId = extractUserId(playerOrId)
	local cached = _cache[userId]
	if cached ~= nil then
		return cached
	end
	return makeFallbackSnapshot(math.floor(_clockFn()))
end

function PolicyGate.CanUsePaidRandom(playerOrId: PlayerLike | number): boolean
	local snapshot = PolicyGate.GetPolicySnapshot(playerOrId)
	return not snapshot.arePaidRandomItemsRestricted
end

function PolicyGate.CanPurchaseSku(
	playerOrId: PlayerLike | number,
	skuId: string
): (boolean, string?)
	local devProduct = ShopConfig.DEV_PRODUCTS[skuId]
	if devProduct ~= nil then
		if devProduct.isPaidRandom and not PolicyGate.CanUsePaidRandom(playerOrId) then
			return false, "paid_random_restricted"
		end
		return true, nil
	end

	local passDef = ShopConfig.PASSES[skuId]
	if passDef ~= nil then
		return true, nil
	end

	return false, "unknown_sku"
end

function PolicyGate.ClearPlayer(playerOrId: PlayerLike | number): ()
	local userId = extractUserId(playerOrId)
	_cache[userId] = nil
end

function PolicyGate.Start(): ()
	if _started then
		return
	end
	_started = true
	if not isRoblox then
		return
	end

	-- Drive PolicyService fetch deterministically when DataService completes profile load
	DataService.OnPlayerLoaded:Connect(function(player: any)
		task.spawn(function()
			PolicyGate.FetchPolicyForPlayer(player)
		end)
	end)
	DataService.OnPlayerRemoving:Connect(function(player: any)
		PolicyGate.ClearPlayer(player)
	end)
end

function PolicyGate.ResetForTests(): ()
	_cache = {}
	_getPolicyFn = nil
	_clockFn = os.time
	_started = false
	PolicyGate.OnPolicyFetched:DisconnectAll()
end

return PolicyGate
