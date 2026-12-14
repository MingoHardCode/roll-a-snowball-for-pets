--!strict
-- Deterministic Toy-Box multi-part fallback Model builder for pets, candies, stalls, props, and track mounts.
-- Hard invariants:
--   1. Decoupled Hitbox vs Visual (Model.PrimaryPart = Hitbox, main body named "Visual")
--   2. StickAttachment created on Hitbox for stickable entities (pet/candy)
--   3. ZERO Humanoids ever created (mobile 2GB RAM law)
--   4. ZERO embedded scripts (Script / LocalScript / ModuleScript)

local AssetContract = require("./AssetContract")

local isRoblox = typeof(game) == "Instance"

export type FallbackAssetKind = "pet" | "candy" | "stall" | "prop" | "track_mount"

export type FallbackOptions = {
	sizeStuds: { number }?,
	colorHex: string?,
	secondaryColorHex: string?,
	accentColorHex: string?,
	emissiveColorHex: string?,
	skeleton: string?,
	mutation: string?,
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

type PetPalette = {
	primary: string,
	secondary: string,
	accent: string,
	emissive: string?,
}

local DEFAULT_SIZES: { [FallbackAssetKind]: { number } } = table.freeze({
	pet = table.freeze({ 3.2, 3.2, 3.6 }),
	candy = table.freeze({ 2.4, 2.4, 2.4 }),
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

local WORLD_CANDY_PALETTES: { [string]: { string } } = table.freeze({
	w1 = table.freeze({ "#FB7185", "#38BDF8", "#F472B6", "#34D399" }),
	w2 = table.freeze({ "#2DD4BF", "#FB923C", "#FACC15", "#FB7185" }),
	w3 = table.freeze({ "#22D3EE", "#E879F9", "#A855F7", "#4ADE80" }),
	w4 = table.freeze({ "#EF4444", "#FACC15", "#FB923C", "#EC4899" }),
})

local function makePalette(
	primary: string,
	secondary: string,
	accent: string,
	emissive: string?
): PetPalette
	return table.freeze({
		primary = primary,
		secondary = secondary,
		accent = accent,
		emissive = emissive,
	})
end

local PET_PALETTES_BY_SKELETON: { [string]: PetPalette } = table.freeze({
	bunny = makePalette("#FFF1F2", "#F9A8D4", "#FB7185", nil),
	penguin = makePalette("#1E293B", "#F8FAFC", "#F97316", nil),
	duck = makePalette("#FACC15", "#FEF08A", "#F97316", "#FBBF24"),
	shiba = makePalette("#D97706", "#FEF3C7", "#EF4444", nil),
	snowfox = makePalette("#E0F2FE", "#FFFFFF", "#38BDF8", "#38BDF8"),
	reindeer = makePalette("#92400E", "#FDE68A", "#EF4444", "#EF4444"),
	polarbear = makePalette("#F1F5F9", "#FFFFFF", "#38BDF8", nil),
	sheep = makePalette("#FFFDF7", "#E2E8F0", "#FACC15", nil),
	monkey = makePalette("#78350F", "#FDE68A", "#EF4444", nil),
	dino = makePalette("#06B6D4", "#A5F3FC", "#FACC15", "#22D3EE"),
	yeti = makePalette("#BAE6FD", "#F0F9FF", "#0284C7", "#38BDF8"),
	dragon = makePalette("#2563EB", "#67E8F9", "#FACC15", "#38BDF8"),
	crab = makePalette("#FB7185", "#FECDD3", "#FACC15", nil),
	turtle = makePalette("#2DD4BF", "#FEF08A", "#10B981", nil),
	cat = makePalette("#22D3EE", "#E0F2FE", "#E879F9", "#22D3EE"),
})

local AssetFallbackBuilder = {}

local function safeColor3(hex: string, fallback: Color3): Color3
	local ok, col = pcall(Color3.fromHex, hex)
	if ok then
		return col
	end
	return fallback
end

local function hashString(str: string): number
	local h = 5381
	for i = 1, #str do
		h = (h * 33 + string.byte(str, i)) % 2147483647
	end
	return h
end

local function inferPetArchetype(assetId: string, explicitSkeleton: string?): string
	if explicitSkeleton ~= nil and explicitSkeleton ~= "" then
		return explicitSkeleton
	end
	local lower = string.lower(assetId)
	if string.find(lower, "duck", 1, true) ~= nil then
		return "duck"
	elseif
		string.find(lower, "bunny", 1, true) ~= nil
		or string.find(lower, "rabbit", 1, true) ~= nil
	then
		return "bunny"
	elseif string.find(lower, "penguin", 1, true) ~= nil then
		return "penguin"
	elseif
		string.find(lower, "shiba", 1, true) ~= nil or string.find(lower, "pup", 1, true) ~= nil
	then
		return "shiba"
	elseif string.find(lower, "fox", 1, true) ~= nil then
		return "snowfox"
	elseif string.find(lower, "reindeer", 1, true) ~= nil then
		return "reindeer"
	elseif
		string.find(lower, "polarbear", 1, true) ~= nil
		or string.find(lower, "bear", 1, true) ~= nil
	then
		return "polarbear"
	elseif string.find(lower, "sheep", 1, true) ~= nil then
		return "sheep"
	elseif string.find(lower, "monkey", 1, true) ~= nil then
		return "monkey"
	elseif
		string.find(lower, "dragon", 1, true) ~= nil
		or string.find(lower, "leviathan", 1, true) ~= nil
		or string.find(lower, "phoenix", 1, true) ~= nil
	then
		return "dragon"
	elseif string.find(lower, "dino", 1, true) ~= nil then
		return "dino"
	elseif string.find(lower, "yeti", 1, true) ~= nil then
		return "yeti"
	elseif string.find(lower, "crab", 1, true) ~= nil then
		return "crab"
	elseif string.find(lower, "turtle", 1, true) ~= nil then
		return "turtle"
	elseif
		string.find(lower, "cat", 1, true) ~= nil or string.find(lower, "lion", 1, true) ~= nil
	then
		return "cat"
	end
	return "shiba"
end

local function makeDecoPart(
	parent: Model,
	name: string,
	size: Vector3,
	cframe: CFrame,
	color: Color3,
	collisionGroup: string,
	shape: Enum.PartType?,
	material: Enum.Material?,
	castShadow: boolean?
): Part
	local part = Instance.new("Part")
	part.Name = name
	part.Size = size
	part.Shape = shape or Enum.PartType.Block
	part.Material = material or Enum.Material.SmoothPlastic
	part.Color = color
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.CastShadow = if castShadow ~= nil then castShadow else false
	part.Massless = true
	part.CollisionGroup = collisionGroup
	part.CFrame = cframe
	part.Parent = parent
	return part
end

local function addCuteEyes(
	model: Model,
	baseCF: CFrame,
	eyeX: number,
	eyeY: number,
	eyeZ: number,
	eyeSize: number,
	collisionGroup: string,
	glowColor: Color3?
): ()
	local eyeColor = glowColor or Color3.fromHex("#0F172A")
	local eyeMat = if glowColor ~= nil then Enum.Material.Neon else Enum.Material.SmoothPlastic
	makeDecoPart(
		model,
		"LeftEye",
		Vector3.new(eyeSize, eyeSize * 1.15, eyeSize * 0.7),
		baseCF * CFrame.new(-eyeX, eyeY, eyeZ),
		eyeColor,
		collisionGroup,
		Enum.PartType.Ball,
		eyeMat,
		false
	)
	makeDecoPart(
		model,
		"RightEye",
		Vector3.new(eyeSize, eyeSize * 1.15, eyeSize * 0.7),
		baseCF * CFrame.new(eyeX, eyeY, eyeZ),
		eyeColor,
		collisionGroup,
		Enum.PartType.Ball,
		eyeMat,
		false
	)
end

local function buildToyBoxPetVisuals(
	model: Model,
	hitbox: Part,
	assetId: string,
	spec: FallbackSpec,
	options: FallbackOptions
): ()
	local archetype = inferPetArchetype(assetId, options.skeleton)
	local palette = PET_PALETTES_BY_SKELETON[archetype] or PET_PALETTES_BY_SKELETON.shiba
	local baseCF = hitbox.CFrame
	local cg = spec.collisionGroup

	local primaryHex = if options.colorHex ~= nil then options.colorHex else palette.primary
	local secondaryHex = if options.secondaryColorHex ~= nil
		then options.secondaryColorHex
		else palette.secondary
	local accentHex = if options.accentColorHex ~= nil
		then options.accentColorHex
		else palette.accent
	local emissiveHex = if options.emissiveColorHex ~= nil
		then options.emissiveColorHex
		else palette.emissive

	local mutation = options.mutation or "normal"
	if mutation == "gold" then
		primaryHex = "#FACC15"
		secondaryHex = "#FEF08A"
		accentHex = "#F59E0B"
		emissiveHex = "#FDE047"
	elseif mutation == "aurora" then
		secondaryHex = "#67E8F9"
		accentHex = "#C084FC"
		emissiveHex = "#22D3EE"
	elseif mutation == "mega_rgb" then
		primaryHex = "#EC4899"
		secondaryHex = "#22D3EE"
		accentHex = "#FACC15"
		emissiveHex = "#E879F9"
	end

	local colPrimary = safeColor3(primaryHex, Color3.fromHex("#38BDF8"))
	local colSecondary = safeColor3(secondaryHex, Color3.fromHex("#F8FAFC"))
	local colAccent = safeColor3(accentHex, Color3.fromHex("#FACC15"))
	local colEmissive = if emissiveHex ~= nil then safeColor3(emissiveHex, colAccent) else colAccent
	local hasGlow = emissiveHex ~= nil or mutation ~= "normal"
	local glowMat = if hasGlow then Enum.Material.Neon else Enum.Material.SmoothPlastic

	-- Main torso part MUST be named "Visual" for PetAnimator/SnowballController compatibility
	if archetype == "penguin" or archetype == "duck" then
		makeDecoPart(
			model,
			"Visual",
			Vector3.new(2.2, 2.35, 2.0),
			baseCF * CFrame.new(0, -0.25, 0),
			colPrimary,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			true
		)
		makeDecoPart(
			model,
			"Belly",
			Vector3.new(1.55, 1.7, 1.3),
			baseCF * CFrame.new(0, -0.35, -0.52),
			colSecondary,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"Head",
			Vector3.new(1.85, 1.55, 1.75),
			baseCF * CFrame.new(0, 0.85, -0.1),
			colPrimary,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"Beak",
			Vector3.new(0.75, 0.36, 0.65),
			baseCF * CFrame.new(0, 0.68, -1.05),
			colAccent,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"LeftWing",
			Vector3.new(0.42, 1.15, 0.78),
			baseCF * CFrame.new(-1.18, -0.15, 0) * CFrame.Angles(0, 0, math.rad(22)),
			colPrimary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"RightWing",
			Vector3.new(0.42, 1.15, 0.78),
			baseCF * CFrame.new(1.18, -0.15, 0) * CFrame.Angles(0, 0, math.rad(-22)),
			colPrimary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		if
			archetype == "duck"
			or string.find(string.lower(assetId), "sunglasses", 1, true) ~= nil
		then
			makeDecoPart(
				model,
				"Sunglasses",
				Vector3.new(1.65, 0.42, 0.48),
				baseCF * CFrame.new(0, 0.98, -0.88),
				Color3.fromHex("#0F172A"),
				cg,
				Enum.PartType.Block,
				Enum.Material.SmoothPlastic,
				false
			)
		else
			addCuteEyes(model, baseCF, 0.44, 0.98, -0.84, 0.34, cg, nil)
		end
		makeDecoPart(
			model,
			"ScarfAccent",
			Vector3.new(1.65, 0.32, 1.55),
			baseCF * CFrame.new(0, 0.25, -0.05),
			colEmissive,
			cg,
			Enum.PartType.Cylinder,
			glowMat,
			false
		)
	elseif archetype == "bunny" then
		makeDecoPart(
			model,
			"Visual",
			Vector3.new(1.9, 1.65, 2.2),
			baseCF * CFrame.new(0, -0.4, 0.15),
			colPrimary,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			true
		)
		makeDecoPart(
			model,
			"Head",
			Vector3.new(1.75, 1.55, 1.65),
			baseCF * CFrame.new(0, 0.65, -0.45),
			colPrimary,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"LeftEar",
			Vector3.new(0.45, 1.45, 0.42),
			baseCF * CFrame.new(-0.48, 1.82, -0.35) * CFrame.Angles(math.rad(-10), 0, math.rad(12)),
			colPrimary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"RightEar",
			Vector3.new(0.45, 1.45, 0.42),
			baseCF * CFrame.new(0.48, 1.82, -0.35) * CFrame.Angles(math.rad(-10), 0, math.rad(-12)),
			colPrimary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"InnerEarL",
			Vector3.new(0.22, 0.95, 0.18),
			baseCF * CFrame.new(-0.48, 1.8, -0.48) * CFrame.Angles(math.rad(-10), 0, math.rad(12)),
			colSecondary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"InnerEarR",
			Vector3.new(0.22, 0.95, 0.18),
			baseCF * CFrame.new(0.48, 1.8, -0.48) * CFrame.Angles(math.rad(-10), 0, math.rad(-12)),
			colSecondary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"FluffyTail",
			Vector3.new(0.75, 0.75, 0.75),
			baseCF * CFrame.new(0, -0.35, 1.32),
			Color3.fromHex("#FFFFFF"),
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"Nose",
			Vector3.new(0.32, 0.24, 0.25),
			baseCF * CFrame.new(0, 0.56, -1.28),
			colEmissive,
			cg,
			Enum.PartType.Ball,
			glowMat,
			false
		)
		addCuteEyes(model, baseCF, 0.42, 0.78, -1.16, 0.3, cg, nil)
	elseif archetype == "dragon" or archetype == "dino" then
		makeDecoPart(
			model,
			"Visual",
			Vector3.new(2.1, 1.75, 2.45),
			baseCF * CFrame.new(0, -0.32, 0.1),
			colPrimary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			true
		)
		makeDecoPart(
			model,
			"Head",
			Vector3.new(1.85, 1.5, 1.85),
			baseCF * CFrame.new(0, 0.78, -0.65),
			colPrimary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"Snout",
			Vector3.new(1.2, 0.85, 0.9),
			baseCF * CFrame.new(0, 0.55, -1.65),
			colSecondary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"LeftHorn",
			Vector3.new(0.34, 0.95, 0.34),
			baseCF * CFrame.new(-0.58, 1.75, -0.35) * CFrame.Angles(math.rad(-25), 0, math.rad(15)),
			colEmissive,
			cg,
			Enum.PartType.Block,
			glowMat,
			false
		)
		makeDecoPart(
			model,
			"RightHorn",
			Vector3.new(0.34, 0.95, 0.34),
			baseCF * CFrame.new(0.58, 1.75, -0.35) * CFrame.Angles(math.rad(-25), 0, math.rad(-15)),
			colEmissive,
			cg,
			Enum.PartType.Block,
			glowMat,
			false
		)
		makeDecoPart(
			model,
			"LeftWing",
			Vector3.new(1.65, 0.24, 1.25),
			baseCF * CFrame.new(-1.55, 0.45, 0.25) * CFrame.Angles(0, math.rad(12), math.rad(28)),
			colSecondary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"RightWing",
			Vector3.new(1.65, 0.24, 1.25),
			baseCF * CFrame.new(1.55, 0.45, 0.25) * CFrame.Angles(0, math.rad(-12), math.rad(-28)),
			colSecondary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"Tail",
			Vector3.new(0.72, 0.68, 1.65),
			baseCF * CFrame.new(0, -0.35, 1.75) * CFrame.Angles(math.rad(14), 0, 0),
			colPrimary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"SpineCrest",
			Vector3.new(0.32, 0.55, 1.35),
			baseCF * CFrame.new(0, 0.72, 0.55),
			colEmissive,
			cg,
			Enum.PartType.Block,
			glowMat,
			false
		)
		addCuteEyes(model, baseCF, 0.5, 0.98, -1.5, 0.32, cg, colEmissive)
	elseif archetype == "crab" or archetype == "turtle" then
		local isCrab = archetype == "crab"
		makeDecoPart(
			model,
			"Visual",
			Vector3.new(2.45, 1.25, 2.05),
			baseCF * CFrame.new(0, -0.45, 0),
			colPrimary,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			true
		)
		makeDecoPart(
			model,
			"ShellHighlight",
			Vector3.new(1.7, 0.85, 1.45),
			baseCF * CFrame.new(0, 0.05, 0.08),
			colSecondary,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			false
		)
		if isCrab then
			makeDecoPart(
				model,
				"LeftClaw",
				Vector3.new(0.85, 0.78, 0.95),
				baseCF * CFrame.new(-1.45, -0.1, -0.95) * CFrame.Angles(0, math.rad(25), 0),
				colAccent,
				cg,
				Enum.PartType.Ball,
				Enum.Material.SmoothPlastic,
				false
			)
			makeDecoPart(
				model,
				"RightClaw",
				Vector3.new(0.85, 0.78, 0.95),
				baseCF * CFrame.new(1.45, -0.1, -0.95) * CFrame.Angles(0, math.rad(-25), 0),
				colAccent,
				cg,
				Enum.PartType.Ball,
				Enum.Material.SmoothPlastic,
				false
			)
			addCuteEyes(model, baseCF, 0.52, 0.55, -0.78, 0.36, cg, nil)
		else
			makeDecoPart(
				model,
				"Head",
				Vector3.new(1.15, 0.95, 1.15),
				baseCF * CFrame.new(0, -0.15, -1.28),
				colAccent,
				cg,
				Enum.PartType.Ball,
				Enum.Material.SmoothPlastic,
				false
			)
			addCuteEyes(model, baseCF, 0.34, 0.05, -1.78, 0.28, cg, nil)
		end
	elseif archetype == "reindeer" then
		makeDecoPart(
			model,
			"Visual",
			Vector3.new(1.85, 1.65, 2.3),
			baseCF * CFrame.new(0, -0.4, 0.1),
			colPrimary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			true
		)
		makeDecoPart(
			model,
			"Head",
			Vector3.new(1.65, 1.45, 1.65),
			baseCF * CFrame.new(0, 0.68, -0.6),
			colPrimary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"LeftAntler",
			Vector3.new(0.24, 1.1, 0.24),
			baseCF * CFrame.new(-0.55, 1.78, -0.45) * CFrame.Angles(0, 0, math.rad(20)),
			colSecondary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"RightAntler",
			Vector3.new(0.24, 1.1, 0.24),
			baseCF * CFrame.new(0.55, 1.78, -0.45) * CFrame.Angles(0, 0, math.rad(-20)),
			colSecondary,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"GlowingNose",
			Vector3.new(0.48, 0.44, 0.44),
			baseCF * CFrame.new(0, 0.58, -1.48),
			colAccent,
			cg,
			Enum.PartType.Ball,
			Enum.Material.Neon,
			false
		)
		makeDecoPart(
			model,
			"BellCollar",
			Vector3.new(0.5, 0.5, 0.5),
			baseCF * CFrame.new(0, -0.05, -1.05),
			Color3.fromHex("#FACC15"),
			cg,
			Enum.PartType.Ball,
			glowMat,
			false
		)
		makeDecoPart(
			model,
			"Tail",
			Vector3.new(0.55, 0.55, 0.65),
			baseCF * CFrame.new(0, 0.0, 1.38),
			colSecondary,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			false
		)
		addCuteEyes(model, baseCF, 0.44, 0.85, -1.38, 0.3, cg, nil)
	else
		-- Shiba / Snowfox / Cat / Sheep / PolarBear / Yeti / Monkey: Cute Chibi Quadruped
		local isFluffy = archetype == "sheep" or archetype == "yeti"
		local bodyShape = if isFluffy then Enum.PartType.Ball else Enum.PartType.Block
		makeDecoPart(
			model,
			"Visual",
			Vector3.new(1.95, 1.65, 2.25),
			baseCF * CFrame.new(0, -0.42, 0.12),
			colPrimary,
			cg,
			bodyShape,
			Enum.Material.SmoothPlastic,
			true
		)
		makeDecoPart(
			model,
			"Belly",
			Vector3.new(1.35, 1.1, 1.45),
			baseCF * CFrame.new(0, -0.58, -0.2),
			colSecondary,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"Head",
			Vector3.new(1.85, 1.55, 1.75),
			baseCF * CFrame.new(0, 0.66, -0.52),
			colPrimary,
			cg,
			if isFluffy then Enum.PartType.Ball else Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"Muzzle",
			Vector3.new(0.95, 0.62, 0.65),
			baseCF * CFrame.new(0, 0.42, -1.38),
			colSecondary,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			false
		)
		local earSize = if archetype == "polarbear" or archetype == "monkey"
			then Vector3.new(0.58, 0.58, 0.34)
			else Vector3.new(0.46, 0.72, 0.34)
		local earShape = if archetype == "polarbear" or archetype == "monkey"
			then Enum.PartType.Ball
			else Enum.PartType.Block
		makeDecoPart(
			model,
			"LeftEar",
			earSize,
			baseCF * CFrame.new(-0.68, 1.55, -0.45) * CFrame.Angles(0, 0, math.rad(14)),
			colPrimary,
			cg,
			earShape,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"RightEar",
			earSize,
			baseCF * CFrame.new(0.68, 1.55, -0.45) * CFrame.Angles(0, 0, math.rad(-14)),
			colPrimary,
			cg,
			earShape,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"Tail",
			Vector3.new(0.68, 0.72, 1.15),
			baseCF * CFrame.new(0, -0.05, 1.45) * CFrame.Angles(math.rad(35), 0, 0),
			colSecondary,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"AccentCollar",
			Vector3.new(1.55, 0.28, 1.35),
			baseCF * CFrame.new(0, 0.05, -0.4),
			colEmissive,
			cg,
			Enum.PartType.Block,
			glowMat,
			false
		)
		addCuteEyes(model, baseCF, 0.46, 0.82, -1.36, 0.3, cg, if hasGlow then colEmissive else nil)
	end
end

local function buildToyBoxCandyVisuals(
	model: Model,
	hitbox: Part,
	assetId: string,
	spec: FallbackSpec
): ()
	local lower = string.lower(assetId)
	local baseCF = hitbox.CFrame
	local cg = spec.collisionGroup
	local isGolden = string.find(lower, "gold", 1, true) ~= nil
		or string.find(lower, "star", 1, true) ~= nil

	if isGolden then
		local goldMain = Color3.fromHex("#FACC15")
		local goldBright = Color3.fromHex("#FEF08A")
		makeDecoPart(
			model,
			"Visual",
			Vector3.new(1.75, 1.75, 0.65),
			baseCF * CFrame.Angles(0, 0, math.rad(45)),
			goldMain,
			cg,
			Enum.PartType.Block,
			Enum.Material.Neon,
			true
		)
		makeDecoPart(
			model,
			"StarCross",
			Vector3.new(1.75, 1.75, 0.65),
			baseCF,
			goldBright,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"StarCore",
			Vector3.new(0.95, 0.95, 0.95),
			baseCF,
			Color3.fromHex("#FFFFFF"),
			cg,
			Enum.PartType.Ball,
			Enum.Material.Neon,
			false
		)
		return
	end

	-- Determine world palette & lollipop vs wrapped candy
	local worldKey = "w1"
	if string.find(lower, "w2", 1, true) ~= nil then
		worldKey = "w2"
	elseif string.find(lower, "w3", 1, true) ~= nil then
		worldKey = "w3"
	elseif string.find(lower, "w4", 1, true) ~= nil then
		worldKey = "w4"
	end
	local palette = WORLD_CANDY_PALETTES[worldKey] or WORLD_CANDY_PALETTES.w1
	local h = hashString(assetId)
	local candyHex = palette[(h % #palette) + 1]
	local colMain = safeColor3(candyHex, safeColor3(spec.colorHex, Color3.fromHex("#FB7185")))
	local colCream = Color3.fromHex("#FFFDF7")

	local isLollipop = string.find(lower, "lollipop", 1, true) ~= nil
		or (string.find(lower, "wrapped", 1, true) == nil and (h % 2 == 0))

	if isLollipop then
		makeDecoPart(
			model,
			"Visual",
			Vector3.new(1.9, 1.9, 0.62),
			baseCF * CFrame.new(0, 0.35, 0),
			colMain,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			true
		)
		makeDecoPart(
			model,
			"SwirlBand",
			Vector3.new(1.15, 1.15, 0.72),
			baseCF * CFrame.new(0, 0.35, 0),
			colCream,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"LollipopStick",
			Vector3.new(0.28, 1.45, 0.28),
			baseCF * CFrame.new(0, -0.75, 0),
			colCream,
			cg,
			Enum.PartType.Cylinder,
			Enum.Material.SmoothPlastic,
			false
		)
	else
		makeDecoPart(
			model,
			"Visual",
			Vector3.new(1.75, 1.25, 1.25),
			baseCF * CFrame.Angles(0, 0, math.rad(12)),
			colMain,
			cg,
			Enum.PartType.Ball,
			Enum.Material.SmoothPlastic,
			true
		)
		makeDecoPart(
			model,
			"CandyStripe",
			Vector3.new(0.45, 1.32, 1.32),
			baseCF * CFrame.Angles(0, 0, math.rad(12)),
			colCream,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"WrapperLeft",
			Vector3.new(0.65, 0.9, 0.75),
			baseCF * CFrame.Angles(0, 0, math.rad(12)) * CFrame.new(-1.12, 0, 0),
			colCream,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
		makeDecoPart(
			model,
			"WrapperRight",
			Vector3.new(0.65, 0.9, 0.75),
			baseCF * CFrame.Angles(0, 0, math.rad(12)) * CFrame.new(1.12, 0, 0),
			colCream,
			cg,
			Enum.PartType.Block,
			Enum.Material.SmoothPlastic,
			false
		)
	end
end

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

	local opts: FallbackOptions = options or ({} :: FallbackOptions)
	local spec = AssetFallbackBuilder.buildSpec(kind, assetId, opts)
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
	hitbox.CFrame = CFrame.identity
	hitbox.PivotOffset = CFrame.identity
	hitbox.Parent = model

	if spec.hasStickAttachment then
		local stickAttachment = Instance.new("Attachment")
		stickAttachment.Name = "StickAttachment"
		stickAttachment.Position = Vector3.new(0, -dimensions.Y * 0.5, 0)
		stickAttachment.Parent = hitbox
	end

	if kind == "pet" then
		buildToyBoxPetVisuals(model, hitbox, assetId, spec, opts)
	elseif kind == "candy" then
		buildToyBoxCandyVisuals(model, hitbox, assetId, spec)
	else
		local visual = Instance.new("Part")
		visual.Name = "Visual"
		visual.Size = dimensions
		visual.Shape = Enum.PartType.Block
		visual.Material = Enum.Material.SmoothPlastic
		visual.Color = safeColor3(spec.colorHex, Color3.fromHex("#FFFDF7"))
		visual.Anchored = true
		visual.CanCollide = false
		visual.CanQuery = false
		visual.CanTouch = false
		visual.Massless = true
		visual.CollisionGroup = spec.collisionGroup
		visual.CFrame = hitbox.CFrame
		visual.Parent = model
	end

	model.PrimaryPart = hitbox
	model.WorldPivot = CFrame.new(0, 0, 0)

	if spec.tag ~= nil then
		local CollectionService = game:GetService("CollectionService")
		CollectionService:AddTag(model, spec.tag)
	end

	return model
end

return table.freeze(AssetFallbackBuilder)
