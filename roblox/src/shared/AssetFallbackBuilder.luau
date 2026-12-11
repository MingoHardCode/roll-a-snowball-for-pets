--!strict
-- Deterministic greybox fallback Model builder for pets, candies, stalls, props, and track mounts.
-- Hard invariants:
--   1. Decoupled Hitbox vs Visual (Model.PrimaryPart = Hitbox)
--   2. StickAttachment created on Hitbox for stickable entities (pet/candy)
--   3. ZERO Humanoids ever created (mobile 2GB RAM law)
--   4. ZERO embedded scripts (Script / LocalScript / ModuleScript)

local AssetContract = require("./AssetContract")

local isRoblox = typeof(game) == "Instance"

export type FallbackAssetKind = "pet" | "candy" | "stall" | "prop" | "track_mount"

export type FallbackOptions = {
	sizeStuds: { number }?,
	colorHex: string?,
	collisionGroup: string?,
	tag: string?,
}

export type FallbackSpec = {
	name: string,
	kind: FallbackAssetKind,
	sizeStuds: { number },
	colorHex: string,
	collisionGroup: string,
	tag: string?,
	hasStickAttachment: boolean,
	hasHumanoid: boolean,
	scriptCount: number,
}

local DEFAULT_SIZES: { [FallbackAssetKind]: { number } } = table.freeze({
	pet = table.freeze({ 3.2, 3.2, 3.6 }),
	candy = table.freeze({ 2.2, 2.2, 2.2 }),
	stall = table.freeze({ 8.0, 6.0, 6.0 }),
	prop = table.freeze({ 4.0, 4.0, 4.0 }),
	track_mount = table.freeze({ 16.0, 1.0, 16.0 }),
})

local DEFAULT_COLORS: { [FallbackAssetKind]: string } = table.freeze({
	pet = "#38BDF8",
	candy = "#FB7185",
	stall = "#FACC15",
	prop = "#7ED957",
	track_mount = "#FFFDF7",
})

local DEFAULT_COLLISION_GROUPS: { [FallbackAssetKind]: string } = table.freeze({
	pet = AssetContract.COLLISION_GROUPS.PETS_AND_CANDIES,
	candy = AssetContract.COLLISION_GROUPS.PETS_AND_CANDIES,
	stall = "Default",
	prop = "Default",
	track_mount = "Default",
})

local DEFAULT_TAGS: { [FallbackAssetKind]: string? } = table.freeze({
	pet = AssetContract.TAGS.WILD_PET,
	candy = AssetContract.TAGS.CANDY_PICKUP,
	stall = AssetContract.TAGS.STREET_STALL,
	prop = nil,
	track_mount = nil,
})

local AssetFallbackBuilder = {}

-- Pure deterministic spec builder (runs identically in Roblox Studio and headless Lune)
function AssetFallbackBuilder.buildSpec(
	kind: FallbackAssetKind,
	assetId: string,
	options: FallbackOptions?
): FallbackSpec
	local opts: FallbackOptions = options or ({} :: FallbackOptions)
	local sizeStuds = opts.sizeStuds or DEFAULT_SIZES[kind] or { 4, 4, 4 }
	local colorHex = opts.colorHex or DEFAULT_COLORS[kind] or "#FFFDF7"
	local collisionGroup = opts.collisionGroup or DEFAULT_COLLISION_GROUPS[kind] or "Default"
	local tag = if opts.tag ~= nil then opts.tag else DEFAULT_TAGS[kind]
	local hasStickAttachment = (kind == "pet" or kind == "candy")

	return table.freeze({
		name = string.format("Fallback_%s_%s", kind, assetId),
		kind = kind,
		sizeStuds = sizeStuds,
		colorHex = colorHex,
		collisionGroup = collisionGroup,
		tag = tag,
		hasStickAttachment = hasStickAttachment,
		hasHumanoid = false,
		scriptCount = 0,
	})
end

-- Builds a real Roblox Model when running inside Roblox Engine
function AssetFallbackBuilder.buildModel(
	kind: FallbackAssetKind,
	assetId: string,
	options: FallbackOptions?
): Model
	assert(
		isRoblox,
		"AssetFallbackBuilder.buildModel requires Roblox Instance runtime; use buildSpec in headless tests"
	)

	local spec = AssetFallbackBuilder.buildSpec(kind, assetId, options)
	local sz = spec.sizeStuds
	local dimensions = Vector3.new(sz[1] or 4, sz[2] or 4, sz[3] or 4)

	local model = Instance.new("Model")
	model.Name = spec.name
	model:SetAttribute("FallbackKind", spec.kind)
	model:SetAttribute("AssetId", assetId)
	model:SetAttribute("IsFallbackGreybox", true)

	-- Decoupled Hitbox (PrimaryPart)
	local hitbox = Instance.new("Part")
	hitbox.Name = "Hitbox"
	hitbox.Size = dimensions
	hitbox.Transparency = 1
	hitbox.Anchored = true
	hitbox.CanCollide = (kind == "stall" or kind == "prop" or kind == "track_mount")
	hitbox.CanQuery = (kind ~= "pet" and kind ~= "candy")
	hitbox.CanTouch = false
	hitbox.CastShadow = false
	hitbox.Massless = true
	hitbox.CollisionGroup = spec.collisionGroup
	hitbox.Parent = model

	if spec.hasStickAttachment then
		local stickAttachment = Instance.new("Attachment")
		stickAttachment.Name = "StickAttachment"
		stickAttachment.Position = Vector3.new(0, -dimensions.Y * 0.5, 0)
		stickAttachment.Parent = hitbox
	end

	-- Decoupled Visual (SmoothPlastic low-poly placeholder; zero physics overhead)
	local visual = Instance.new("Part")
	visual.Name = "Visual"
	visual.Size = dimensions
	visual.Shape = if kind == "candy" then Enum.PartType.Ball else Enum.PartType.Block
	visual.Material = Enum.Material.SmoothPlastic
	visual.Color = Color3.fromHex(spec.colorHex)
	visual.Anchored = true
	visual.CanCollide = false
	visual.CanQuery = false
	visual.CanTouch = false
	visual.Massless = true
	visual.CollisionGroup = spec.collisionGroup
	visual.CFrame = hitbox.CFrame
	visual.Parent = model

	model.PrimaryPart = hitbox

	if spec.tag ~= nil then
		local CollectionService = game:GetService("CollectionService")
		CollectionService:AddTag(model, spec.tag)
	end

	return model
end

return table.freeze(AssetFallbackBuilder)
