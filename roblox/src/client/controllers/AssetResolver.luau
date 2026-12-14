--!strict
-- V6.6 Client Asset Hot-Swap Resolver
-- Lookup order:
--   1. ReplicatedStorage/Assets/{Pets|Candies|Stalls|Props}/<assetId>
--   2. Fallback to AssetFallbackBuilder.buildModel(...) (0 Humanoid, 0 embedded scripts)

local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local dynamicRequire: (any) -> any = require

local Packages = ReplicatedStorage:WaitForChild("Packages")
local Shared = ReplicatedStorage:WaitForChild("Shared")

local JanitorModule = dynamicRequire(Packages:WaitForChild("Janitor"))
local AssetContract = dynamicRequire(Shared:WaitForChild("AssetContract"))
local AssetFallbackBuilder = dynamicRequire(Shared:WaitForChild("AssetFallbackBuilder"))

export type FallbackAssetKind = "pet" | "candy" | "stall" | "prop" | "track_mount"
export type FallbackOptions = {
	sizeStuds: { number }?,
	colorHex: string?,
	collisionGroup: string?,
	tag: string?,
}

local KIND_TO_SUBFOLDER: { [FallbackAssetKind]: string } = table.freeze({
	pet = "Pets",
	candy = "Candies",
	stall = "Stalls",
	prop = "Props",
	track_mount = "Props",
})

local KIND_TO_COLLISION_GROUP: { [FallbackAssetKind]: string } = table.freeze({
	pet = AssetContract.COLLISION_GROUPS.PETS_AND_CANDIES,
	candy = AssetContract.COLLISION_GROUPS.PETS_AND_CANDIES,
	stall = "Default",
	prop = "Default",
	track_mount = "Default",
})

local KIND_TO_TAG: { [FallbackAssetKind]: string? } = table.freeze({
	pet = AssetContract.TAGS.WILD_PET,
	candy = AssetContract.TAGS.CANDY_PICKUP,
	stall = AssetContract.TAGS.STREET_STALL,
	prop = nil,
	track_mount = nil,
})

local AssetResolver = {}
AssetResolver.Name = "AssetResolver"

local _janitor: any = nil
local _initialized = false
local _started = false
local _assetsRoot: Instance? = nil
local _templateCache: { [string]: Model } = {}

local function getAssetsRoot(): Instance?
	if _assetsRoot ~= nil and _assetsRoot.Parent ~= nil then
		return _assetsRoot
	end
	local found = ReplicatedStorage:FindFirstChild("Assets")
	_assetsRoot = found
	return found
end

local function sanitizeModelTemplate(
	template: Model,
	kind: FallbackAssetKind,
	assetId: string
): Model
	-- Enforce 0-Humanoid mobile RAM law & strip any stray embedded scripts
	local descendants = template:GetDescendants()
	for i = 1, #descendants do
		local desc = descendants[i]
		if desc:IsA("Humanoid") or desc:IsA("LuaSourceContainer") then
			desc:Destroy()
		elseif desc:IsA("BasePart") then
			desc.Anchored = true
			desc.Massless = true
			if kind == "pet" or kind == "candy" then
				desc.CanCollide = false
				desc.CanQuery = false
				desc.CanTouch = false
				desc.CollisionGroup = KIND_TO_COLLISION_GROUP[kind]
			end
		end
	end

	-- Ensure PrimaryPart exists and preserve model pivot via PivotOffset
	local origPivot = template:GetPivot()
	if template.PrimaryPart == nil then
		local hitbox = template:FindFirstChild("Hitbox")
		if hitbox ~= nil and hitbox:IsA("BasePart") then
			template.PrimaryPart = hitbox
		else
			local firstPart = template:FindFirstChildWhichIsA("BasePart", true)
			if firstPart ~= nil then
				template.PrimaryPart = firstPart
			end
		end
	end
	if template.PrimaryPart ~= nil then
		template.PrimaryPart.PivotOffset = template.PrimaryPart.CFrame:ToObjectSpace(origPivot)
	end

	-- Ensure StickAttachment exists for stickable entities
	if (kind == "pet" or kind == "candy") and template.PrimaryPart ~= nil then
		local primary = template.PrimaryPart
		if primary:FindFirstChild("StickAttachment") == nil then
			local att = Instance.new("Attachment")
			att.Name = "StickAttachment"
			att.Position = Vector3.new(0, -primary.Size.Y * 0.5, 0)
			att.Parent = primary
		end
	end

	template:SetAttribute("AssetId", assetId)
	template:SetAttribute("FallbackKind", kind)
	template:SetAttribute("IsFallbackGreybox", false)

	local tag = KIND_TO_TAG[kind]
	if tag ~= nil and not CollectionService:HasTag(template, tag) then
		CollectionService:AddTag(template, tag)
	end

	return template
end

local function findTemplate(kind: FallbackAssetKind, assetId: string): Model?
	local cacheKey = kind .. ":" .. assetId
	local cached: Model? = _templateCache[cacheKey]
	if cached ~= nil then
		return cached
	end

	local root = getAssetsRoot()
	if root == nil then
		return nil
	end

	local subfolderName = KIND_TO_SUBFOLDER[kind]
	local folder = root:FindFirstChild(subfolderName)
	if folder == nil then
		return nil
	end

	local direct = folder:FindFirstChild(assetId)
	if direct ~= nil and direct:IsA("Model") then
		_templateCache[cacheKey] = direct
		return direct
	end

	local children = folder:GetChildren()
	for i = 1, #children do
		local child = children[i]
		if child:IsA("Model") and child:GetAttribute("AssetId") == assetId then
			_templateCache[cacheKey] = child
			return child
		end
	end

	return nil
end

function AssetResolver.HasRealAsset(kind: FallbackAssetKind, assetId: string): boolean
	return findTemplate(kind, assetId) ~= nil
end

function AssetResolver.ResolveModel(
	kind: FallbackAssetKind,
	assetId: string,
	options: FallbackOptions?
): Model
	local template = findTemplate(kind, assetId)
	if template ~= nil then
		local clone = template:Clone()
		return sanitizeModelTemplate(clone, kind, assetId)
	end

	return AssetFallbackBuilder.buildModel(kind, assetId, options)
end

function AssetResolver.ClearCache(): ()
	table.clear(_templateCache)
end

function AssetResolver.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	_janitor = JanitorModule.new()
	_assetsRoot = ReplicatedStorage:FindFirstChild("Assets")

	local root = _assetsRoot
	if root ~= nil and _janitor ~= nil then
		_janitor:Add(
			root.DescendantAdded:Connect(function()
				table.clear(_templateCache)
			end),
			"Disconnect"
		)
	end
end

function AssetResolver.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		AssetResolver.Init()
	end
	_started = true
end

function AssetResolver.Destroy(): ()
	if _janitor ~= nil then
		_janitor:Cleanup()
		_janitor = nil
	end
	table.clear(_templateCache)
	_initialized = false
	_started = false
end

return AssetResolver
