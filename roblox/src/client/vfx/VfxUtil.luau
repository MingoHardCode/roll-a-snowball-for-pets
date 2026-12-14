--!strict
-- Internal shared helpers for roblox/src/client/vfx/*
-- Provides dual-runtime Janitor creation (real Packages/Janitor in Roblox, lightweight shim in headless Lune).

export type JanitorLike = {
	Add: <T>(self: JanitorLike, object: T, methodName: (string | boolean)?, index: any?) -> T,
	Cleanup: (self: JanitorLike) -> (),
	Destroy: (self: JanitorLike) -> (),
}

type CleanupEntry = {
	object: any,
	methodName: (string | boolean)?,
}

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local VfxUtil = {}

function VfxUtil.CreateFallbackJanitor(): JanitorLike
	local items: { CleanupEntry } = {}
	local janitor = {}

	janitor.Add = function<T>(_self: any, object: T, methodName: (string | boolean)?, _index: any?): T
		table.insert(items, { object = object :: any, methodName = methodName })
		return object
	end

	janitor.Cleanup = function(_self: any): ()
		for i = #items, 1, -1 do
			local entry = items[i]
			items[i] = nil
			local obj = entry.object
			local methodName = entry.methodName
			if typeof(obj) == "function" then
				pcall(obj)
			elseif typeof(methodName) == "string" and typeof(obj) == "table" then
				local fn = obj[methodName]
				if typeof(fn) == "function" then
					pcall(fn, obj)
				end
			elseif typeof(obj) == "Instance" then
				pcall(function()
					obj:Destroy()
				end)
			end
		end
	end

	janitor.Destroy = function(_self: any): ()
		janitor:Cleanup()
	end

	return (janitor :: any) :: JanitorLike
end

function VfxUtil.NewJanitor(): JanitorLike
	if isRoblox then
		local ReplicatedStorage = game:GetService("ReplicatedStorage")
		local packages = ReplicatedStorage:FindFirstChild("Packages")
		if packages ~= nil then
			local janitorMod = packages:FindFirstChild("Janitor")
			if janitorMod ~= nil then
				local ok, janitorLib = pcall(dynamicRequire, janitorMod)
				if
					ok
					and typeof(janitorLib) == "table"
					and typeof(janitorLib.new) == "function"
				then
					return janitorLib.new()
				end
			end
		end
	end
	return VfxUtil.CreateFallbackJanitor()
end

return table.freeze(VfxUtil)
