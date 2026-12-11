--!strict
--[[
	SceneReconstructor.luau
	Roblox Studio 1:1 Scene Reconstructor for Roll A Snowball For Pets! (V6.6)
	Scale: 1 meter = 4 studs | R15 = 5.5 studs | Canonical Arm_0 = North (-Z)

	Usage (Roblox Studio Command Bar):
		local Reconstructor = require(game.ServerScriptService.Tools.SceneReconstructor)
		Reconstructor.RebuildAll({
			replicateFourArms = true,
			mountW1OnArm0 = true,
			applyLightingV66 = true,
			createMissingAssetPlaceholders = true,
		})
]]

local CollectionService = game:GetService("CollectionService")
local HttpService = game:GetService("HttpService")
local Lighting = game:GetService("Lighting")
local MaterialService = game:GetService("MaterialService")
local PhysicsService = game:GetService("PhysicsService")
local Players = game:GetService("Players")
local ServerStorage = game:GetService("ServerStorage")
local Workspace = game:GetService("Workspace")

export type BuildType = "mesh_tripo_meshy" | "native_part" | "roblox_native_rig"

export type PlacementEntry = {
	instance_id: string,
	asset_id: string,
	build_type: BuildType,
	zone: string,
	position_studs: { number }, -- [x, y, z] bottom-center world/canonical-Arm_0 coordinates
	rotation_deg: { number }, -- [rx, ry, rz] Euler YXZ degrees
	size_studs: { number }, -- [sx, sy, sz]
	pivot: string?, -- "bottom_center"
	front_axis: string?, -- "-Z"
	can_collide: boolean?,
	collision_fidelity: string?, -- "Default" | "Box" | "Hull" | "PreciseConvexDecomposition"
	streaming_mode: string?, -- "Default" | "Atomic" | "Persistent" | "Nonatomic"
	collision_group: string?,
	tags: { string }?,
	color_hex: string?,
	material: string?,
	shape: string?, -- "Block" | "Cylinder" | "Wedge"
	notes: string?,
}

export type ArmPivotEntry = {
	arm_id: string,
	world_id: string?,
	cardinal: string?,
	forward_axis: string?,
	yaw_deg: number,
	pivot_origin_studs: { number }?,
}

export type PlacementManifest = {
	version: string?,
	schema_version: string?,
	scale_studs_per_meter: number?,
	coordinate_system: { [string]: any }?,
	spawn_studs: { number }?,
	spawn_facing_axis: string?,
	track_bounds_studs: { [string]: any }?,
	placements: { PlacementEntry },
	arm_pivots: { ArmPivotEntry }?,
}

export type PropCatalogEntry = {
	asset_id: string,
	build_type: BuildType,
	size_studs: { number },
	collision_fidelity: string?,
	can_collide: boolean?,
	streaming_mode: string?,
	tags: { string }?,
	color_hex: string?,
	material: string?,
	shape: string?,
}

export type PropCatalog = {
	props: { PropCatalogEntry },
}

export type RebuildOptions = {
	lobbyManifest: PlacementManifest?,
	w1Manifest: PlacementManifest?,
	propCatalog: PropCatalog?,
	replicateFourArms: boolean?,
	mountW1OnArm0: boolean?,
	applyLightingV66: boolean?,
	createMissingAssetPlaceholders: boolean?,
	studMaterialVariantName: string?,
	studColorMapAssetId: string?,
}

local SceneReconstructor = {}

local ROOT_CONTAINER_NAME = "UnifiedContinent"
local ASSET_KIT_FOLDER_NAME = "AssetKit"
local TRACK_THEMES_FOLDER_NAME = "TrackThemes"
local MANIFESTS_FOLDER_NAME = "SceneManifests"
local DEFAULT_STUD_VARIANT = "ToyBoxStud2D"

-- Canonical Arm_0 faces North (-Z). Rotating clockwise around +Y maps to East (+X), South (+Z), West (-X).
local ARM_ORIGIN_CFRAMES: { [number]: CFrame } = {
	[0] = CFrame.new(0, 0, 0), -- North (-Z)
	[1] = CFrame.Angles(0, math.rad(-90), 0), -- East (+X)
	[2] = CFrame.Angles(0, math.rad(180), 0), -- South (+Z)
	[3] = CFrame.Angles(0, math.rad(90), 0), -- West (-X)
}

local ZONE_PLACEHOLDER_COLORS: { [string]: Color3 } = {
	hub = Color3.fromHex("#38BDF8"),
	market = Color3.fromHex("#FACC15"),
	speed_ring = Color3.fromHex("#2DD4BF"),
	alcove = Color3.fromHex("#F472B6"),
	boss_bridge = Color3.fromHex("#FB7185"),
	boss_arena = Color3.fromHex("#60A5FA"),
	yard_zone_a = Color3.fromHex("#7ED957"),
	yard_divider = Color3.fromHex("#FDE68A"),
	yard_zone_b = Color3.fromHex("#F59E0B"),
	yard_apron = Color3.fromHex("#FFFDF7"),
	w1_track = Color3.fromHex("#A5F3FC"),
	w1_landmark = Color3.fromHex("#EF4444"),
	cloud_sea = Color3.fromHex("#E0F2FE"),
}

local function parseColorHex(hex: string?, fallback: Color3): Color3
	if typeof(hex) ~= "string" or hex == "" then
		return fallback
	end
	local ok, result = pcall(Color3.fromHex, hex)
	if ok and typeof(result) == "Color3" then
		return result
	end
	return fallback
end

local function parseMaterial(matName: string?, fallback: Enum.Material): (Enum.Material, boolean)
	if typeof(matName) ~= "string" or matName == "" then
		return fallback, false
	end
	if matName == "SmoothPlastic_Stud2D" then
		return Enum.Material.SmoothPlastic, true
	end
	local enumItem = (Enum.Material :: any)[matName]
	if typeof(enumItem) == "EnumItem" then
		return enumItem :: Enum.Material, false
	end
	return fallback, false
end

local function parseCollisionFidelity(name: string?): Enum.CollisionFidelity
	if name == "Box" then
		return Enum.CollisionFidelity.Box
	elseif name == "Hull" then
		return Enum.CollisionFidelity.Hull
	elseif name == "PreciseConvexDecomposition" then
		return Enum.CollisionFidelity.PreciseConvexDecomposition
	end
	return Enum.CollisionFidelity.Default
end

local function parseStreamingMode(name: string?): Enum.ModelStreamingMode
	if name == "Atomic" then
		return Enum.ModelStreamingMode.Atomic
	elseif name == "Persistent" then
		return Enum.ModelStreamingMode.Persistent
	elseif name == "Nonatomic" then
		return Enum.ModelStreamingMode.Nonatomic
	end
	return Enum.ModelStreamingMode.Default
end

local function vec3FromArray(arr: { number }?, fallback: Vector3): Vector3
	if typeof(arr) ~= "table" or #arr < 3 then
		return fallback
	end
	return Vector3.new(arr[1], arr[2], arr[3])
end

local function placementCFrame(posArr: { number }, rotArr: { number }?, contextId: string?): CFrame
	if typeof(posArr) ~= "table" or typeof(posArr[1]) ~= "number" or typeof(posArr[2]) ~= "number" or typeof(posArr[3]) ~= "number" then
		error(string.format("[SceneReconstructor] Invalid position_studs for '%s': expected { number, number, number }", contextId or "unknown"))
	end
	local pos = Vector3.new(posArr[1], posArr[2], posArr[3])
	local rx = if rotArr and typeof(rotArr[1]) == "number" then math.rad(rotArr[1]) else 0
	local ry = if rotArr and typeof(rotArr[2]) == "number" then math.rad(rotArr[2]) else 0
	local rz = if rotArr and typeof(rotArr[3]) == "number" then math.rad(rotArr[3]) else 0
	return CFrame.new(pos) * CFrame.fromEulerAnglesYXZ(rx, ry, rz)
end

local function ensureFolder(parent: Instance, name: string): Folder
	local existing = parent:FindFirstChild(name)
	if existing and existing:IsA("Folder") then
		return existing
	end
	if existing then
		existing:Destroy()
	end
	local folder = Instance.new("Folder")
	folder.Name = name
	folder.Parent = parent
	return folder
end

local function ensureModel(parent: Instance, name: string): Model
	local existing = parent:FindFirstChild(name)
	if existing and existing:IsA("Model") then
		return existing
	end
	if existing then
		existing:Destroy()
	end
	local model = Instance.new("Model")
	model.Name = name
	model.WorldPivot = CFrame.new(0, 0, 0)
	model.Parent = parent
	return model
end

local function applyStudVariantIfAvailable(part: BasePart, variantName: string)
	if part.Material ~= Enum.Material.SmoothPlastic then
		return
	end
	local variant = MaterialService:FindFirstChild(variantName)
	if variant and variant:IsA("MaterialVariant") then
		part.MaterialVariant = variantName
	end
end

local function hasTag(tags: { string }?, target: string): boolean
	if not tags then
		return false
	end
	for _, t in tags do
		if t == target then
			return true
		end
	end
	return false
end

local function wantsStud2D(entry: PlacementEntry, catalogEntry: PropCatalogEntry?, materialName: string?): boolean
	if materialName == "SmoothPlastic_Stud2D" then
		return true
	end
	if hasTag(entry.tags, "Stud2D") then
		return true
	end
	if catalogEntry and hasTag(catalogEntry.tags, "Stud2D") then
		return true
	end
	return false
end

local function isYardZone(zone: string): boolean
	local z = string.lower(zone)
	return string.sub(z, 1, 5) == "yard_" or z == "zone_a" or z == "zone_b" or z == "divider" or z == "apron" or z == "sky_island"
end

local function isTrackZone(zone: string): boolean
	local z = string.lower(zone)
	return string.sub(z, 1, 3) == "w1_" or z == "track"
end

local function applyV67RuntimeAttributes(instance: Instance, entry: PlacementEntry)
	if hasTag(entry.tags, "FragileWall") then
		local isMid = string.find(entry.instance_id, "MID", 1, true) ~= nil
		instance:SetAttribute("ThresholdStuds", if isMid then 12 else 24)
		instance:SetAttribute("BonusGoldCandies", 6)
		instance:SetAttribute("HitstopMs", 80)
	end
	if hasTag(entry.tags, "FlyHomeExpress") then
		instance:SetAttribute("BounceMode", "FlyHome")
		instance:SetAttribute("TargetForwardStuds", 236)
		instance:SetAttribute("FlightDurationSec", 2.5)
	end
	if hasTag(entry.tags, "ReturnExpressLane") then
		instance:SetAttribute("BoostDirection", "South")
		instance:SetAttribute("SpeedMultiplier", 1.5)
	end
	if hasTag(entry.tags, "DownhillBoost") then
		instance:SetAttribute("BoostDirection", "North")
		instance:SetAttribute("SpeedMultiplier", 1.5)
		instance:SetAttribute("DownhillBonusPct", 0.25)
	end
	if hasTag(entry.tags, "JingleBoostArch") then
		instance:SetAttribute("SpeedMultiplier", 1.35)
		instance:SetAttribute("BoostDurationSec", 1.5)
		instance:SetAttribute("PlayJingleSfx", true)
	end
	if hasTag(entry.tags, "AnimatedToyTrain") then
		instance:SetAttribute("PatrolMinX", -80)
		instance:SetAttribute("PatrolMaxX", 80)
		instance:SetAttribute("CandyDropIntervalSec", 15)
		instance:SetAttribute("CandyDropCount", 4)
	end
	if hasTag(entry.tags, "ClockTowerCandyRain") then
		instance:SetAttribute("ChimeIntervalSec", 60)
		instance:SetAttribute("RainDurationSec", 10)
	end
	if hasTag(entry.tags, "AnimatedFerrisWheel") then
		instance:SetAttribute("SpinDegPerSec", 12)
	end
	if entry.instance_id == "W1_EGG_CHIMNEY_CANNON" then
		instance:SetAttribute("ArcStartStuds", Vector3.new(76, -14.64, -500))
		instance:SetAttribute("ArcLandStuds", Vector3.new(40, -20, -736))
		instance:SetAttribute("ArcPeakYStuds", 55)
		instance:SetAttribute("LandStunRadiusStuds", 40)
	elseif entry.instance_id == "W1_EGG_GIANT_DUCK" then
		instance:SetAttribute("MagnetGatherRadiusStuds", 30)
		instance:SetAttribute("PlayQuackSfx", true)
	end
end

local function applyInstanceProperties(
	instance: Instance,
	entry: PlacementEntry,
	catalogEntry: PropCatalogEntry?,
	studVariantName: string
)
	local canCollide = if entry.can_collide ~= nil
		then entry.can_collide
		elseif catalogEntry and catalogEntry.can_collide ~= nil then catalogEntry.can_collide
		else true

	local fidelityName = entry.collision_fidelity or (if catalogEntry then catalogEntry.collision_fidelity else nil)
	local collisionFidelity = parseCollisionFidelity(fidelityName)

	local streamingName = entry.streaming_mode or (if catalogEntry then catalogEntry.streaming_mode else nil)
	local streamingMode = parseStreamingMode(streamingName)

	local materialName = entry.material or (if catalogEntry then catalogEntry.material else nil)
	local wantsStudVariant = wantsStud2D(entry, catalogEntry, materialName)

	local collisionGroup = entry.collision_group
	if not collisionGroup then
		if entry.asset_id == "PROP_YARD_16_universal_star_start_arch" or (canCollide == false and string.find(string.lower(entry.asset_id), "arch", 1, true)) then
			collisionGroup = "StartArchVisual"
		elseif entry.zone == "cloud_sea" then
			collisionGroup = "CloudSeaWall"
		end
	end

	if instance:IsA("Model") then
		instance.ModelStreamingMode = streamingMode
		for _, desc in instance:GetDescendants() do
			if desc:IsA("BasePart") then
				desc.Anchored = true
				desc.CanCollide = canCollide
				if collisionGroup then
					pcall(function()
						desc.CollisionGroup = collisionGroup
					end)
				end
				if desc:IsA("MeshPart") then
					pcall(function()
						(desc :: any).CollisionFidelity = collisionFidelity
					end)
				end
				if wantsStudVariant then
					applyStudVariantIfAvailable(desc, studVariantName)
				end
			end
		end
	elseif instance:IsA("BasePart") then
		instance.Anchored = true
		instance.CanCollide = canCollide
		if collisionGroup then
			pcall(function()
				instance.CollisionGroup = collisionGroup
			end)
		end
		if instance:IsA("MeshPart") then
			pcall(function()
				(instance :: any).CollisionFidelity = collisionFidelity
			end)
		end
		if wantsStudVariant then
			applyStudVariantIfAvailable(instance, studVariantName)
		end
	end

	-- Apply CollectionService tags from both catalog and placement override
	if catalogEntry and catalogEntry.tags then
		for _, tag in catalogEntry.tags do
			CollectionService:AddTag(instance, tag)
		end
	end
	if entry.tags then
		for _, tag in entry.tags do
			CollectionService:AddTag(instance, tag)
		end
	end

	applyV67RuntimeAttributes(instance, entry)
end

--[[
	Ensure a 256x256 Stud MaterialVariant exists when an uploaded Roblox texture ID is provided.
	If no texture ID is given and none exists yet, logs a soft reminder and falls back to SmoothPlastic.
]]
function SceneReconstructor.EnsureStudMaterialVariant(colorMapAssetId: string?, variantName: string?): MaterialVariant?
	local targetName = variantName or DEFAULT_STUD_VARIANT
	local existing = MaterialService:FindFirstChild(targetName)
	if existing and existing:IsA("MaterialVariant") then
		return existing
	end
	if typeof(colorMapAssetId) ~= "string" or colorMapAssetId == "" then
		return nil
	end

	local mv = Instance.new("MaterialVariant")
	mv.Name = targetName
	mv.BaseMaterial = Enum.Material.SmoothPlastic
	mv.ColorMap = colorMapAssetId
	mv.StudsPerTile = 4 -- 256x256 texture tiled at 1 stud cell resolution (2x2 or 4x4 studs per tile)
	mv.Parent = MaterialService
	return mv
end

--[[
	Configure V6.6 Global Daylight Lighting, Sky, Atmosphere, Bloom & ColorCorrection,
	StreamingEnabled, and CollisionGroups.
]]
function SceneReconstructor.ApplyEnvironmentV66()
	Lighting.Technology = Enum.Technology.Future
	Lighting.ClockTime = 14.5
	Lighting.Brightness = 2.85
	Lighting.Ambient = Color3.fromHex("#CDE0F8")
	Lighting.OutdoorAmbient = Color3.fromHex("#DAEAFF")
	Lighting.GlobalShadows = true
	Lighting.ShadowSoftness = 0.28

	local sky = Lighting:FindFirstChildOfClass("Sky") or Instance.new("Sky")
	sky.Name = "ToyBoxDaylightSky"
	sky.SunAngularSize = 14
	sky.MoonAngularSize = 6
	sky.Parent = Lighting

	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere") or Instance.new("Atmosphere")
	atmosphere.Name = "ToyBoxAtmosphere"
	atmosphere.Density = 0.18
	atmosphere.Offset = 0.35
	atmosphere.Haze = 0.65
	atmosphere.Color = Color3.fromHex("#93C5FD")
	atmosphere.Decay = Color3.fromHex("#E0F2FE")
	atmosphere.Parent = Lighting

	local bloom = Lighting:FindFirstChildOfClass("BloomEffect") or Instance.new("BloomEffect")
	bloom.Name = "ToyBoxBloom"
	bloom.Intensity = 0.38
	bloom.Threshold = 1.15
	bloom.Size = 18
	bloom.Parent = Lighting

	local cc = Lighting:FindFirstChildOfClass("ColorCorrectionEffect") or Instance.new("ColorCorrectionEffect")
	cc.Name = "ToyBoxColorCorrection"
	cc.Contrast = 0.08
	cc.Saturation = 0.18
	cc.Parent = Lighting

	Workspace.StreamingEnabled = true
	Workspace.StreamingMinRadius = 160
	Workspace.StreamingTargetRadius = 768

	local groups = { "Players", "Snowballs", "PetsAndCandies", "StartArchVisual", "CloudSeaWall" }
	for _, groupName in groups do
		pcall(function()
			PhysicsService:RegisterCollisionGroup(groupName)
		end)
	end

	pcall(function()
		PhysicsService:CollisionGroupSetCollidable("Players", "Players", false)
		PhysicsService:CollisionGroupSetCollidable("Players", "PetsAndCandies", false)
		PhysicsService:CollisionGroupSetCollidable("Players", "StartArchVisual", false)
		PhysicsService:CollisionGroupSetCollidable("Snowballs", "StartArchVisual", false)
		PhysicsService:CollisionGroupSetCollidable("Snowballs", "PetsAndCandies", false)
		PhysicsService:CollisionGroupSetCollidable("PetsAndCandies", "PetsAndCandies", false)
		PhysicsService:CollisionGroupSetCollidable("Players", "CloudSeaWall", true)
		PhysicsService:CollisionGroupSetCollidable("Snowballs", "CloudSeaWall", true)
	end)
end

--[[
	Load a JSON manifest or catalog from ServerStorage/SceneManifests/<name> (StringValue or ModuleScript).
]]
function SceneReconstructor.LoadJsonFromServerStorage(manifestName: string): any
	local folder = ServerStorage:FindFirstChild(MANIFESTS_FOLDER_NAME)
	if not folder then
		error(string.format("[SceneReconstructor] Missing ServerStorage/%s folder", MANIFESTS_FOLDER_NAME))
	end
	local node = folder:FindFirstChild(manifestName)
	if not node then
		error(string.format("[SceneReconstructor] Missing ServerStorage/%s/%s", MANIFESTS_FOLDER_NAME, manifestName))
	end

	local raw: any
	if node:IsA("StringValue") then
		raw = HttpService:JSONDecode(node.Value)
	elseif node:IsA("ModuleScript") then
		local exported = require(node) :: any
		if typeof(exported) == "string" then
			raw = HttpService:JSONDecode(exported)
		else
			raw = exported
		end
	else
		error(string.format("[SceneReconstructor] Unsupported manifest node type %s for %s", node.ClassName, manifestName))
	end
	return raw
end

--[[
	Auto-normalize every template inside ServerStorage/AssetKit to its exact size_studs bounding box
	and bottom-center WorldPivot.
]]
function SceneReconstructor.NormalizeAssetKit(sizeByAssetId: { [string]: Vector3 })
	local assetKit = ensureFolder(ServerStorage, ASSET_KIT_FOLDER_NAME)
	local normalizedCount = 0

	for _, template in assetKit:GetChildren() do
		local targetSize = sizeByAssetId[template.Name]
		if targetSize then
			if template:IsA("MeshPart") then
				template.Anchored = true
				template.Size = targetSize
				template.PivotOffset = CFrame.new(0, -targetSize.Y * 0.5, 0)
				normalizedCount += 1
			elseif template:IsA("Model") then
				-- Strip forbidden Humanoids / runtime scripts from static prop templates
				for _, desc in template:GetDescendants() do
					if desc:IsA("Humanoid") then
						desc:Destroy()
					elseif desc:IsA("BasePart") then
						desc.Anchored = true
					end
				end

				local _, curSize = template:GetBoundingBox()
				if curSize.Y > 1e-4 then
					local scaleRatio = targetSize.Y / curSize.Y
					if math.abs(scaleRatio - 1) > 1e-3 then
						template:ScaleTo(template:GetScale() * scaleRatio)
					end
				end

				local finalCFrame, finalSize = template:GetBoundingBox()
				local bottomCenter = finalCFrame.Position - Vector3.new(0, finalSize.Y * 0.5, 0)
				template.WorldPivot = CFrame.new(bottomCenter)

				local drift = (finalSize - targetSize).Magnitude
				if drift > 0.5 then
					warn(string.format(
						"[SceneReconstructor] AssetKit '%s' bounding box (%.2f, %.2f, %.2f) differs from spec (%.2f, %.2f, %.2f)",
						template.Name,
						finalSize.X,
						finalSize.Y,
						finalSize.Z,
						targetSize.X,
						targetSize.Y,
						targetSize.Z
					))
				end
				normalizedCount += 1
			end
		end
	end

	print(string.format("[SceneReconstructor] Normalized %d templates in ServerStorage/%s", normalizedCount, ASSET_KIT_FOLDER_NAME))
end

--[[
	Create a deterministic native Roblox Part wrapped in a bottom-center Model.
	Note: Roblox Cylinder parts align their circular faces along local X, so Cylinder geometry
	maps (X = heightY, Y = widthX, Z = depthZ) rotated by 90 deg around Z.
]]
function SceneReconstructor.CreateNativePartInstance(
	entry: PlacementEntry,
	catalogEntry: PropCatalogEntry?,
	studVariantName: string
): Model
	local sizeVec = vec3FromArray(entry.size_studs, Vector3.new(4, 1, 4))
	local shapeName = entry.shape or (if catalogEntry then catalogEntry.shape else nil) or "Block"
	local colorHex = entry.color_hex or (if catalogEntry then catalogEntry.color_hex else nil)
	local materialName = entry.material or (if catalogEntry then catalogEntry.material else nil)
	local baseMaterial, _ = parseMaterial(materialName, Enum.Material.SmoothPlastic)
	local wantsStudVariant = wantsStud2D(entry, catalogEntry, materialName)

	local fallbackColor = ZONE_PLACEHOLDER_COLORS[entry.zone] or Color3.fromHex("#FFFDF7")
	local model = Instance.new("Model")
	model.Name = entry.instance_id

	local part: BasePart
	if shapeName == "Wedge" then
		local wedge = Instance.new("WedgePart")
		wedge.Size = sizeVec
		part = wedge
	else
		local block = Instance.new("Part")
		if shapeName == "Cylinder" then
			block.Shape = Enum.PartType.Cylinder
			block.Size = Vector3.new(sizeVec.Y, sizeVec.X, sizeVec.Z)
			block.CFrame = CFrame.new(0, sizeVec.Y * 0.5, 0) * CFrame.Angles(0, 0, math.rad(90))
		else
			block.Shape = Enum.PartType.Block
			block.Size = sizeVec
			block.CFrame = CFrame.new(0, sizeVec.Y * 0.5, 0)
		end
		part = block
	end

	if shapeName == "Wedge" then
		part.CFrame = CFrame.new(0, sizeVec.Y * 0.5, 0)
	end

	part.Name = entry.asset_id
	part.Anchored = true
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.Color = parseColorHex(colorHex, fallbackColor)
	part.Material = baseMaterial
	if hasTag(entry.tags, "InvisibleBoundary") or entry.collision_group == "CloudSeaWall" then
		part.Transparency = 1
		part.CastShadow = false
	end
	if wantsStudVariant then
		applyStudVariantIfAvailable(part, studVariantName)
	end
	part.Parent = model

	model.PrimaryPart = part
	model.WorldPivot = CFrame.new(0, 0, 0)

	applyInstanceProperties(model, entry, catalogEntry, studVariantName)
	return model
end

--[[
	Create a color-coded exact-size whitebox PlaceholderBox with Toy-Box BillboardGui
	when ServerStorage/AssetKit/<asset_id> is not yet imported.
]]
function SceneReconstructor.CreatePlaceholderBox(
	entry: PlacementEntry,
	catalogEntry: PropCatalogEntry?,
	studVariantName: string
): Model
	local sizeVec = vec3FromArray(entry.size_studs, Vector3.new(4, 4, 4))
	local model = Instance.new("Model")
	model.Name = entry.instance_id

	local box = Instance.new("Part")
	box.Name = "PlaceholderBox"
	box.Anchored = true
	box.Size = sizeVec
	box.CFrame = CFrame.new(0, sizeVec.Y * 0.5, 0)
	box.Material = Enum.Material.SmoothPlastic
	box.Transparency = 0.15
	box.Color = parseColorHex(
		entry.color_hex or (if catalogEntry then catalogEntry.color_hex else nil),
		ZONE_PLACEHOLDER_COLORS[entry.zone] or Color3.fromHex("#38BDF8")
	)
	box.Parent = model

	local bb = Instance.new("BillboardGui")
	bb.Name = "WhiteboxLabel"
	bb.Adornee = box
	bb.Size = UDim2.fromOffset(180, 44)
	bb.StudsOffset = Vector3.new(0, sizeVec.Y * 0.5 + 2.5, 0)
	bb.MaxDistance = 160
	bb.AlwaysOnTop = false
	bb.Parent = box

	local bg = Instance.new("Frame")
	bg.Size = UDim2.fromScale(1, 1)
	bg.BackgroundColor3 = Color3.fromHex("#FFFDF7")
	bg.BorderSizePixel = 0
	bg.Parent = bb

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 8)
	corner.Parent = bg

	local stroke = Instance.new("UIStroke")
	stroke.Thickness = 2
	stroke.Color = box.Color
	stroke.Parent = bg

	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Font = Enum.Font.GothamBold
	label.TextScaled = true
	label.TextColor3 = Color3.fromHex("#1E293B")
	label.Text = string.format("%s\n%.1fx%.1fx%.1f st", entry.asset_id, sizeVec.X, sizeVec.Y, sizeVec.Z)
	label.Parent = bg

	model.PrimaryPart = box
	model.WorldPivot = CFrame.new(0, 0, 0)

	applyInstanceProperties(model, entry, catalogEntry, studVariantName)
	return model
end

--[[
	Create a native Roblox R15 rig anchor (skipping ServerStorage/AssetKit entirely).
	- PROP_HUB_09_top_gifter_statue: 2-stud pedestal + 16-stud golden R15 HumanoidDescription rig
	- PROP_HUB_10_vendor_npc / PROP_YARD_15_neutral_vendor_npc: 5.5-stud Toy-Box R15 NPC rig
]]
local function buildFallbackR15Dummy(rigHeight: number, primaryColor: Color3, accentColor: Color3, material: Enum.Material): Model
	local dummy = Instance.new("Model")
	dummy.Name = "R15RigAnchor"
	local s = rigHeight / 5.5

	local function makePart(name: string, size: Vector3, pos: Vector3, color: Color3): Part
		local p = Instance.new("Part")
		p.Name = name
		p.Anchored = true
		p.Size = size * s
		p.CFrame = CFrame.new(pos * s)
		p.Color = color
		p.Material = material
		p.TopSurface = Enum.SurfaceType.Smooth
		p.BottomSurface = Enum.SurfaceType.Smooth
		p.Parent = dummy
		return p
	end

	local hrp = makePart("HumanoidRootPart", Vector3.new(2, 2, 1), Vector3.new(0, 3.0, 0), primaryColor)
	hrp.Transparency = 1
	hrp.CanCollide = false

	makePart("UpperTorso", Vector3.new(2, 1.3, 1), Vector3.new(0, 3.35, 0), primaryColor)
	makePart("LowerTorso", Vector3.new(1.9, 0.7, 1), Vector3.new(0, 2.35, 0), accentColor)
	makePart("Head", Vector3.new(1.2, 1.2, 1.2), Vector3.new(0, 4.6, 0), accentColor)
	makePart("LeftUpperArm", Vector3.new(0.85, 1.9, 0.85), Vector3.new(-1.45, 3.05, 0), primaryColor)
	makePart("RightUpperArm", Vector3.new(0.85, 1.9, 0.85), Vector3.new(1.45, 3.05, 0), primaryColor)
	makePart("LeftLowerLeg", Vector3.new(0.9, 2.0, 0.9), Vector3.new(-0.5, 1.0, 0), accentColor)
	makePart("RightLowerLeg", Vector3.new(0.9, 2.0, 0.9), Vector3.new(0.5, 1.0, 0), accentColor)

	local hum = Instance.new("Humanoid")
	hum.RigType = Enum.HumanoidRigType.R15
	hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	hum.EvaluateStateMachine = false
	hum.Parent = dummy

	dummy.PrimaryPart = hrp
	dummy.WorldPivot = CFrame.new(0, 0, 0)
	return dummy
end

function SceneReconstructor.CreateNativeRigInstance(
	entry: PlacementEntry,
	catalogEntry: PropCatalogEntry?,
	studVariantName: string
): Model
	local sizeVec = vec3FromArray(entry.size_studs, Vector3.new(2.4, 5.5, 1.4))
	local isTopGifter = entry.asset_id == "PROP_HUB_09_top_gifter_statue"
	local pedestalHeight = if isTopGifter then 2.0 else 0.0
	local rigTargetHeight = math.max(1.0, sizeVec.Y - pedestalHeight)

	local model = Instance.new("Model")
	model.Name = entry.instance_id
	model.WorldPivot = CFrame.new(0, 0, 0)

	local primaryColor = parseColorHex(
		entry.color_hex or (if catalogEntry then catalogEntry.color_hex else nil),
		if isTopGifter then Color3.fromHex("#FACC15") else Color3.fromHex("#38BDF8")
	)
	local accentColor = if isTopGifter then Color3.fromHex("#FDE68A") else Color3.fromHex("#FFFDF7")

	if isTopGifter then
		local pedestal = Instance.new("Part")
		pedestal.Name = "StatuePedestal"
		pedestal.Shape = Enum.PartType.Cylinder
		pedestal.Anchored = true
		pedestal.Size = Vector3.new(pedestalHeight, sizeVec.X, sizeVec.Z)
		pedestal.CFrame = CFrame.new(0, pedestalHeight * 0.5, 0) * CFrame.Angles(0, 0, math.rad(90))
		pedestal.Color = Color3.fromHex("#FFFDF7")
		pedestal.Material = Enum.Material.SmoothPlastic
		pedestal.TopSurface = Enum.SurfaceType.Smooth
		pedestal.BottomSurface = Enum.SurfaceType.Smooth
		pedestal.Parent = model

		local trim = Instance.new("Part")
		trim.Name = "StatueGoldTrim"
		trim.Shape = Enum.PartType.Cylinder
		trim.Anchored = true
		trim.Size = Vector3.new(0.4, sizeVec.X * 0.88, sizeVec.Z * 0.88)
		trim.CFrame = CFrame.new(0, pedestalHeight - 0.2, 0) * CFrame.Angles(0, 0, math.rad(90))
		trim.Color = Color3.fromHex("#FACC15")
		trim.Material = Enum.Material.SmoothPlastic
		trim.Parent = model

		model.PrimaryPart = pedestal
	end

	-- Try native Players:CreateHumanoidModelFromDescription; fall back to offline R15 dummy
	local rigModel: Model? = nil
	local ok, created = pcall(function()
		local desc = Instance.new("HumanoidDescription")
		desc.HeadColor = accentColor
		desc.TorsoColor = primaryColor
		desc.LeftArmColor = primaryColor
		desc.RightArmColor = primaryColor
		desc.LeftLegColor = accentColor
		desc.RightLegColor = accentColor
		return Players:CreateHumanoidModelFromDescription(desc, Enum.HumanoidRigType.R15)
	end)

	if ok and created and created:IsA("Model") then
		rigModel = created
		rigModel.Name = "R15RigAnchor"
		local _, bboxSize = rigModel:GetBoundingBox()
		if bboxSize.Y > 1e-3 then
			rigModel:ScaleTo(rigModel:GetScale() * (rigTargetHeight / bboxSize.Y))
		end
		local finalCF, finalSize = rigModel:GetBoundingBox()
		rigModel.WorldPivot = CFrame.new(finalCF.Position - Vector3.new(0, finalSize.Y * 0.5, 0))
		local hum = rigModel:FindFirstChildOfClass("Humanoid")
		if hum then
			hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
			hum.EvaluateStateMachine = false
		end
		if isTopGifter then
			for _, d in rigModel:GetDescendants() do
				if d:IsA("BasePart") then
					d.Color = primaryColor
					d.Material = Enum.Material.SmoothPlastic
				end
			end
		end
	else
		rigModel = buildFallbackR15Dummy(
			rigTargetHeight,
			primaryColor,
			accentColor,
			Enum.Material.SmoothPlastic
		)
	end

	if rigModel then
		rigModel:PivotTo(CFrame.new(0, pedestalHeight, 0))
		rigModel.Parent = model
		if not model.PrimaryPart then
			model.PrimaryPart = rigModel.PrimaryPart
		end
	end

	model:SetAttribute("BuildType", "roblox_native_rig")
	model:SetAttribute("RigHook", if isTopGifter then "TopGifterStatue" else "VendorNPC")
	model:SetAttribute("TargetHeightStuds", sizeVec.Y)
	model:SetAttribute("PedestalHeightStuds", pedestalHeight)
	model:SetAttribute("NeutralToyBox", entry.asset_id == "PROP_YARD_15_neutral_vendor_npc")
	if isTopGifter then
		model:SetAttribute("TOP_GIFTER_STATUE_SCALE", rigTargetHeight / 5.5)
	end

	applyInstanceProperties(model, entry, catalogEntry, studVariantName)
	return model
end

function SceneReconstructor.InstantiateEntry(
	entry: PlacementEntry,
	catalogById: { [string]: PropCatalogEntry },
	assetKitFolder: Folder,
	createPlaceholders: boolean,
	studVariantName: string
): Instance?
	local catalogEntry = catalogById[entry.asset_id]
	local instance: Instance? = nil

	if entry.build_type == "native_part" then
		instance = SceneReconstructor.CreateNativePartInstance(entry, catalogEntry, studVariantName)
	elseif entry.build_type == "roblox_native_rig" then
		instance = SceneReconstructor.CreateNativeRigInstance(entry, catalogEntry, studVariantName)
	else
		local template = assetKitFolder:FindFirstChild(entry.asset_id)
		if template then
			local cloned = template:Clone()
			cloned.Name = entry.instance_id
			applyInstanceProperties(cloned, entry, catalogEntry, studVariantName)
			instance = cloned
		elseif createPlaceholders then
			instance = SceneReconstructor.CreatePlaceholderBox(entry, catalogEntry, studVariantName)
		else
			warn(string.format("[SceneReconstructor] Missing AssetKit template '%s' for %s", entry.asset_id, entry.instance_id))
			return nil
		end
	end

	if not instance then
		return nil
	end

	local targetCF = placementCFrame(entry.position_studs, entry.rotation_deg, entry.instance_id)
	if instance:IsA("Model") then
		instance:PivotTo(targetCF)
	elseif instance:IsA("BasePart") then
		local halfH = instance.Size.Y * 0.5
		instance.CFrame = targetCF * CFrame.new(0, halfH, 0)
	end

	return instance
end

--[[
	Replicate canonical Yard_0 across Arm_0..Arm_3 using 90-deg PivotTo() transforms.
]]
function SceneReconstructor.ReplicateFourArms(yardTemplate: Model, armsFolder: Folder, armPivots: { ArmPivotEntry }?)
	local pivotMap: { [number]: CFrame } = table.clone(ARM_ORIGIN_CFRAMES)
	if armPivots then
		for _, ap in armPivots do
			local idxStr = string.match(ap.arm_id, "^Arm_(%d+)$")
			local idx = if idxStr then tonumber(idxStr) else nil
			if idx ~= nil then
				local origin = vec3FromArray(ap.pivot_origin_studs, Vector3.zero)
				pivotMap[idx] = CFrame.new(origin) * CFrame.Angles(0, math.rad(ap.yaw_deg), 0)
			end
		end
	end

	for armIndex = 0, 3 do
		local armName = string.format("Arm_%d", armIndex)
		local armModel = ensureModel(armsFolder, armName)
		armModel.WorldPivot = pivotMap[armIndex]

		local existingYard = armModel:FindFirstChild(string.format("Yard_%d", armIndex))
		if existingYard then
			existingYard:Destroy()
		end

		local yardClone = yardTemplate:Clone()
		yardClone.Name = string.format("Yard_%d", armIndex)
		yardClone.WorldPivot = CFrame.new(0, 0, 0)
		yardClone.Parent = armModel
		yardClone:PivotTo(pivotMap[armIndex])
	end
end

--[[
	Mount a pre-built TrackTheme (from ServerStorage/TrackThemes) onto Arm_0..Arm_3 via PivotTo().
]]
function SceneReconstructor.MountTrackTheme(armIndex: number, themeName: string): Model
	local root = Workspace:FindFirstChild(ROOT_CONTAINER_NAME)
	assert(root and root:IsA("Model"), "[SceneReconstructor] UnifiedContinent not built yet")
	local armsFolder = root:FindFirstChild("Arms")
	assert(armsFolder and armsFolder:IsA("Folder"), "[SceneReconstructor] UnifiedContinent/Arms missing")

	local armModel = armsFolder:FindFirstChild(string.format("Arm_%d", armIndex))
	assert(armModel and armModel:IsA("Model"), string.format("[SceneReconstructor] Arm_%d missing", armIndex))

	local themesFolder = ServerStorage:FindFirstChild(TRACK_THEMES_FOLDER_NAME)
	assert(themesFolder, "[SceneReconstructor] ServerStorage/TrackThemes missing")
	local themeTemplate = themesFolder:FindFirstChild(themeName)
	assert(themeTemplate and themeTemplate:IsA("Model"), string.format("[SceneReconstructor] TrackTheme '%s' missing", themeName))

	local mountName = string.format("TrackMount_%d", armIndex)
	local oldMount = armModel:FindFirstChild(mountName)
	if oldMount then
		oldMount:Destroy()
	end

	local clonedTrack = themeTemplate:Clone()
	clonedTrack.Name = mountName
	clonedTrack.WorldPivot = CFrame.new(0, 0, 0)
	clonedTrack.Parent = armModel
	clonedTrack:PivotTo(ARM_ORIGIN_CFRAMES[armIndex])
	return clonedTrack
end

function SceneReconstructor.RebuildAll(options: RebuildOptions?): Model
	local opts: RebuildOptions = options or {}
	local replicateFourArms = if opts.replicateFourArms == nil then true else opts.replicateFourArms
	local mountW1OnArm0 = if opts.mountW1OnArm0 == nil then true else opts.mountW1OnArm0
	local applyLightingV66 = if opts.applyLightingV66 == nil then true else opts.applyLightingV66
	local createPlaceholders = if opts.createMissingAssetPlaceholders == nil then true else opts.createMissingAssetPlaceholders
	local studVariantName = opts.studMaterialVariantName or DEFAULT_STUD_VARIANT

	if applyLightingV66 then
		SceneReconstructor.ApplyEnvironmentV66()
	end
	SceneReconstructor.EnsureStudMaterialVariant(opts.studColorMapAssetId, studVariantName)

	local lobbyManifest: PlacementManifest = opts.lobbyManifest or SceneReconstructor.LoadJsonFromServerStorage("lobby_placements")
	local w1Manifest: PlacementManifest = opts.w1Manifest or SceneReconstructor.LoadJsonFromServerStorage("w1_xmas_placements")

	local catalogById: { [string]: PropCatalogEntry } = {}
	local sizeByAssetId: { [string]: Vector3 } = {}

	local catalog: PropCatalog? = opts.propCatalog
	if not catalog then
		local ok, loaded = pcall(SceneReconstructor.LoadJsonFromServerStorage, "prop_catalog")
		if ok and typeof(loaded) == "table" then
			catalog = loaded :: PropCatalog
		end
	end

	if catalog and catalog.props then
		for _, prop in catalog.props do
			catalogById[prop.asset_id] = prop
			sizeByAssetId[prop.asset_id] = vec3FromArray(prop.size_studs, Vector3.new(4, 4, 4))
		end
	end

	for _, entry in lobbyManifest.placements do
		if not sizeByAssetId[entry.asset_id] then
			sizeByAssetId[entry.asset_id] = vec3FromArray(entry.size_studs, Vector3.new(4, 4, 4))
		end
	end
	for _, entry in w1Manifest.placements do
		if not sizeByAssetId[entry.asset_id] then
			sizeByAssetId[entry.asset_id] = vec3FromArray(entry.size_studs, Vector3.new(4, 4, 4))
		end
	end

	SceneReconstructor.NormalizeAssetKit(sizeByAssetId)
	local assetKitFolder = ensureFolder(ServerStorage, ASSET_KIT_FOLDER_NAME)
	local themesFolder = ensureFolder(ServerStorage, TRACK_THEMES_FOLDER_NAME)

	-- Clean and recreate UnifiedContinent root
	local oldRoot = Workspace:FindFirstChild(ROOT_CONTAINER_NAME)
	if oldRoot then
		oldRoot:Destroy()
	end

	local root = ensureModel(Workspace, ROOT_CONTAINER_NAME)
	local hubModel = ensureModel(root, "Hub")
	local bossModel = ensureModel(root, "BossZone")
	local cloudSeaModel = ensureModel(root, "CloudSea")
	local armsFolder = ensureFolder(root, "Arms")

	-- Build canonical Yard_0 template in ServerStorage (or temporary model) at Arm_0 North (-Z)
	local canonicalYard = Instance.new("Model")
	canonicalYard.Name = "CanonicalYardTemplate"
	canonicalYard.WorldPivot = CFrame.new(0, 0, 0)

	local placedLobbyCount = 0
	for _, entry in lobbyManifest.placements do
		local inst = SceneReconstructor.InstantiateEntry(entry, catalogById, assetKitFolder, createPlaceholders, studVariantName)
		if inst then
			if isYardZone(entry.zone) then
				inst.Parent = canonicalYard
			elseif entry.zone == "boss_bridge" or entry.zone == "boss_arena" then
				inst.Parent = bossModel
			elseif entry.zone == "cloud_sea" then
				inst.Parent = cloudSeaModel
			else
				inst.Parent = hubModel
			end
			placedLobbyCount += 1
		end
	end

	-- Replicate Yard_0 (and optionally Yard_1..Yard_3 via 90-deg PivotTo)
	if replicateFourArms then
		SceneReconstructor.ReplicateFourArms(canonicalYard, armsFolder, lobbyManifest.arm_pivots)
		canonicalYard:Destroy()
	else
		local arm0 = ensureModel(armsFolder, "Arm_0")
		canonicalYard.Name = "Yard_0"
		canonicalYard.Parent = arm0
	end

	-- Build canonical W1_Xmas TrackTheme in ServerStorage/TrackThemes/W1_Xmas
	local oldW1 = themesFolder:FindFirstChild("W1_Xmas")
	if oldW1 then
		oldW1:Destroy()
	end
	local w1Theme = Instance.new("Model")
	w1Theme.Name = "W1_Xmas"
	w1Theme.WorldPivot = CFrame.new(0, 0, 0)
	w1Theme:SetAttribute("Version", "V6.7")
	w1Theme:SetAttribute("RollSpeedStart", 32)
	w1Theme:SetAttribute("RollSpeedMax", 52)
	w1Theme:SetAttribute("RollSpeedCap", 78)
	w1Theme:SetAttribute("BallCapStuds", 40)
	w1Theme:SetAttribute("ZonePetQuotas", "8,8,8")
	w1Theme:SetAttribute("GuaranteedDeepDragon", true)
	w1Theme:SetAttribute("DownhillDropStuds", 20)

	local placedW1Count = 0
	for _, entry in w1Manifest.placements do
		local inst = SceneReconstructor.InstantiateEntry(entry, catalogById, assetKitFolder, createPlaceholders, studVariantName)
		if inst then
			if entry.zone == "cloud_sea" then
				inst.Parent = cloudSeaModel
			else
				inst.Parent = w1Theme
			end
			placedW1Count += 1
		end
	end
	w1Theme.Parent = themesFolder

	if mountW1OnArm0 then
		SceneReconstructor.MountTrackTheme(0, "W1_Xmas")
	end

	print(string.format(
		"[SceneReconstructor] Complete: %d lobby/yard entries (%s), %d W1 track entries.",
		placedLobbyCount,
		if replicateFourArms then "4 arms replicated via PivotTo" else "Arm_0 only",
		placedW1Count
	))
	return root
end

return SceneReconstructor
