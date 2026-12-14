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

local HUB_FOLDER_NAME = "Hub"
local BOSS_ZONE_FOLDER_NAME = "BossZone"
local ARMS_FOLDER_NAME = "ArmsFolder"
local CLOUD_SEA_FOLDER_NAME = "CloudSea"
local ACTIVE_POOLS_FOLDER_NAME = "ActivePools"
local ASSET_KIT_FOLDER_NAME = "AssetKit"
local TRACK_THEMES_FOLDER_NAME = "TrackThemes"
local YARD_STAGE_MODELS_FOLDER_NAME = "YardStageModels"
local MANIFESTS_FOLDER_NAME = "SceneManifests"
local DEFAULT_W1_THEME_NAME = "W1"
local DEFAULT_STUD_VARIANT = "ToyBoxStud2D"

local PERSISTENT_ASSET_IDS: { [string]: boolean } = {
	PROP_HUB_01_candy_fountain = true,
	PROP_BOSS_03_candy_ice_dragon = true,
	PROP_YARD_16_universal_star_start_arch = true,
	PROP_W1_01_candy_cane_mid_arch = true,
	PROP_W1_03_ferris_wheel = true,
	PROP_W1_04_gingerbread_clock_tower = true,
	PROP_W1_07_next_world_portal = true,
}

local ATOMIC_ASSET_IDS: { [string]: boolean } = {
	PROP_HUB_02_limited_chest_stall = true,
	PROP_HUB_03_lucky_wheel_stall = true,
	PROP_HUB_04_passes_arcade_stall = true,
	PROP_HUB_05_starter_49r_cart = true,
	PROP_HUB_06_party_cup_stall = true,
	PROP_HUB_07_campfire_hearth = true,
	PROP_HUB_08_top3_podium_stall = true,
	PROP_HUB_11_egg_red_button = true,
	PROP_HUB_12_egg_dj_yeti = true,
	PROP_HUB_13_egg_dev_bench = true,
	PROP_BOSS_01_countdown_arch = true,
	PROP_YARD_02_titan_altar_pedestal = true,
	PROP_YARD_03_universal_wish_tree = true,
	PROP_YARD_04_aurora_pillar = true,
	PROP_YARD_08_cart_snowball_upgrade = true,
	PROP_YARD_09_cart_49r_potions = true,
	PROP_YARD_10_cart_bluegreen_crates = true,
	PROP_YARD_11_signpost_worlds = true,
	PROP_YARD_12_cart_cashout_gold = true,
	PROP_YARD_13_cart_treadmill_train = true,
	PROP_YARD_14_easel_vip_passes = true,
	PROP_W1_02_fragile_ice_wall = true,
	PROP_W1_05_giant_sunglasses_duck = true,
	PROP_W1_06_chimney_cannon = true,
	PROP_W1_08_snow_toy_train = true,
}

local STALL_SIGN_WORDS: { [string]: string } = {
	PROP_HUB_02_limited_chest_stall = "LIMITED",
	PROP_HUB_03_lucky_wheel_stall = "WHEEL",
	PROP_HUB_04_passes_arcade_stall = "PASSES",
	PROP_HUB_05_starter_49r_cart = "49 R$!",
	PROP_HUB_06_party_cup_stall = "PARTY",
	PROP_HUB_07_campfire_hearth = "CAMPFIRE",
	PROP_HUB_08_top3_podium_stall = "TOP 3",
	PROP_HUB_09_top_gifter_statue = "TOP #1",
	PROP_YARD_08_cart_snowball_upgrade = "UPGRADE",
	PROP_YARD_09_cart_49r_potions = "49 R$!",
	PROP_YARD_10_cart_bluegreen_crates = "CRATES",
	PROP_YARD_11_signpost_worlds = "WORLDS",
	PROP_YARD_12_cart_cashout_gold = "SELL",
	PROP_YARD_13_cart_treadmill_train = "TRAIN",
	PROP_YARD_14_easel_vip_passes = "VIP",
}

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
	if
		typeof(posArr) ~= "table"
		or typeof(posArr[1]) ~= "number"
		or typeof(posArr[2]) ~= "number"
		or typeof(posArr[3]) ~= "number"
	then
		error(
			string.format(
				"[SceneReconstructor] Invalid position_studs for '%s': expected { number, number, number }",
				contextId or "unknown"
			)
		)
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

local function applyStudVariantIfAvailable(part: BasePart, variantName: string)
	if part.MaterialVariant ~= "" then
		return
	end
	if part.Material ~= Enum.Material.SmoothPlastic then
		return
	end
	local variant = MaterialService:FindFirstChild(variantName, true)
	if variant and variant:IsA("MaterialVariant") then
		part.MaterialVariant = variant.Name
	end
end

local function applyToyBoxMaterial(
	part: BasePart,
	variantName: string,
	fallbackMaterial: Enum.Material
)
	-- Only apply full-albedo MaterialVariants whose texture enhances Toy-Box saturation (Grass & Carpet).
	-- Light-surface marble/sandstone/snow keep crisp bright SmoothPlastic so Part.Color stays true & luminous.
	if
		variantName == "ToyBoxCreamTile"
		or variantName == "ToyBoxSandstoneTile"
		or variantName == "ToyBoxSnowStud"
	then
		part.Material = fallbackMaterial
		part.MaterialVariant = ""
		return
	end
	local mv = MaterialService:FindFirstChild(variantName, true)
	if mv and mv:IsA("MaterialVariant") then
		pcall(function()
			if mv.MetalnessMap ~= "" then
				mv.MetalnessMap = ""
			end
			mv.StudsPerTile = 6
		end)
		part.Material = mv.BaseMaterial
		part.MaterialVariant = mv.Name
	else
		part.Material = fallbackMaterial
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

local function wantsStud2D(
	entry: PlacementEntry,
	catalogEntry: PropCatalogEntry?,
	materialName: string?
): boolean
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

local function clearChildren(parent: Instance)
	for _, child in parent:GetChildren() do
		child:Destroy()
	end
end

local function isYardZone(zone: string): boolean
	local z = string.lower(zone)
	return string.sub(z, 1, 5) == "yard_"
		or z == "zone_a"
		or z == "zone_b"
		or z == "divider"
		or z == "apron"
		or z == "sky_island"
end

local function isLongRangeBillboardTarget(
	entry: PlacementEntry,
	catalogEntry: PropCatalogEntry?,
	streamingMode: Enum.ModelStreamingMode
): boolean
	if streamingMode == Enum.ModelStreamingMode.Persistent then
		return true
	end
	if
		hasTag(entry.tags, "FragileWall")
		or (catalogEntry ~= nil and hasTag(catalogEntry.tags, "FragileWall"))
	then
		return true
	end
	if
		hasTag(entry.tags, "JingleBoostArch")
		or hasTag(entry.tags, "TeleportPortal")
		or hasTag(entry.tags, "AnimatedFerrisWheel")
		or hasTag(entry.tags, "ClockTowerCandyRain")
	then
		return true
	end
	if entry.zone == "w1_end_landmarks" or entry.zone == "w1_landmark" then
		return true
	end
	if
		string.find(entry.instance_id, "FRAGILE", 1, true) ~= nil
		or string.find(entry.instance_id, "LANDMARK", 1, true) ~= nil
	then
		return true
	end
	return false
end

local function streamingRank(mode: Enum.ModelStreamingMode): number
	if mode == Enum.ModelStreamingMode.Persistent then
		return 3
	elseif mode == Enum.ModelStreamingMode.Atomic then
		return 2
	elseif mode == Enum.ModelStreamingMode.Nonatomic then
		return 1
	end
	return 0
end

local function resolveStreamingMode(
	assetId: string,
	entryStreaming: string?,
	catalogEntry: PropCatalogEntry?
): Enum.ModelStreamingMode
	local best = parseStreamingMode(entryStreaming)
	if catalogEntry and catalogEntry.streaming_mode then
		local catMode = parseStreamingMode(catalogEntry.streaming_mode)
		if streamingRank(catMode) > streamingRank(best) then
			best = catMode
		end
	end
	if PERSISTENT_ASSET_IDS[assetId] then
		return Enum.ModelStreamingMode.Persistent
	end
	if ATOMIC_ASSET_IDS[assetId] and streamingRank(best) < 2 then
		return Enum.ModelStreamingMode.Atomic
	end
	if
		string.find(assetId, "PROP_YARD_", 1, true) == 1
		and assetId ~= "PROP_YARD_01_pet_pedestal"
		and assetId ~= "PROP_YARD_05_terrace_railing"
		and assetId ~= "PROP_YARD_06_divider_lamp_post"
		and assetId ~= "PROP_YARD_07_divider_low_curb"
		and assetId ~= "PROP_YARD_15_neutral_vendor_npc"
		and streamingRank(best) < 2
	then
		return Enum.ModelStreamingMode.Atomic
	end
	return best
end

local function resolveCollisionGroup(
	assetId: string,
	canCollide: boolean,
	zone: string?,
	explicitGroup: string?
): string?
	if explicitGroup and explicitGroup ~= "" then
		return explicitGroup
	end
	if
		assetId == "PROP_YARD_16_universal_star_start_arch"
		or (not canCollide and string.find(string.lower(assetId), "arch", 1, true) ~= nil)
	then
		return "StartArchVisual"
	elseif
		assetId == "PROP_W1_15_dopamine_candy_marker"
		or assetId == "PROP_W1_16_starter_pet_pedestal"
	then
		return "PetsAndCandies"
	elseif zone == "cloud_sea" then
		return "CloudSeaWall"
	end
	return nil
end

local function applyV67RuntimeAttributes(instance: Instance, entry: PlacementEntry)
	local signWord = STALL_SIGN_WORDS[entry.asset_id]
	if signWord then
		instance:SetAttribute("SignWord", signWord)
	end
	if entry.asset_id == "PROP_HUB_02_limited_chest_stall" then
		instance:SetAttribute("PolicyZone", "NW-A")
	elseif entry.asset_id == "PROP_HUB_03_lucky_wheel_stall" then
		instance:SetAttribute("PolicyZone", "NW-B")
	elseif entry.asset_id == "PROP_YARD_16_universal_star_start_arch" then
		instance:SetAttribute("IsStartArch", true)
	end
	if hasTag(entry.tags, "FragileWall") then
		local isMid = string.find(entry.instance_id, "MID", 1, true) ~= nil
		instance:SetAttribute("ThresholdStuds", if isMid then 18 else 44)
		instance:SetAttribute("RequiredDiameter", if isMid then 4.5 else 11.0)
		instance:SetAttribute("LocalForward", if isMid then 118 else 170)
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

	local fidelityName = entry.collision_fidelity
		or (if catalogEntry then catalogEntry.collision_fidelity else nil)
	local collisionFidelity = parseCollisionFidelity(fidelityName)

	local streamingMode = resolveStreamingMode(entry.asset_id, entry.streaming_mode, catalogEntry)

	local materialName = entry.material or (if catalogEntry then catalogEntry.material else nil)
	local wantsStudVariant = wantsStud2D(entry, catalogEntry, materialName)

	local collisionGroup =
		resolveCollisionGroup(entry.asset_id, canCollide, entry.zone, entry.collision_group)

	if instance:IsA("Model") then
		instance.ModelStreamingMode = streamingMode
		local enforceLongRange = isLongRangeBillboardTarget(entry, catalogEntry, streamingMode)
		for _, desc in instance:GetDescendants() do
			if desc:IsA("BasePart") then
				desc.Anchored = true
				desc.CanCollide = if desc:GetAttribute("ForceNoCollide") == true
					then false
					else canCollide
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
			elseif enforceLongRange and desc:IsA("BillboardGui") then
				desc.MaxDistance = math.max(desc.MaxDistance, 400)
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
function SceneReconstructor.EnsureStudMaterialVariant(
	colorMapAssetId: string?,
	variantName: string?
): MaterialVariant?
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
	pcall(function()
		Lighting.Technology = Enum.Technology.Future
	end)
	Lighting.ClockTime = 14.2
	Lighting.GeographicLatitude = 32
	Lighting.Brightness = 2.55
	Lighting.Ambient = Color3.fromHex("#84A2CE")
	Lighting.OutdoorAmbient = Color3.fromHex("#9DBCE4")
	Lighting.ColorShift_Top = Color3.fromHex("#FFF7E6")
	Lighting.ExposureCompensation = -0.04
	pcall(function()
		Lighting.EnvironmentDiffuseScale = 0.65
		Lighting.EnvironmentSpecularScale = 0.55
	end)
	Lighting.GlobalShadows = true
	pcall(function()
		Lighting.ShadowSoftness = 0.24
	end)

	local colorGrading = Lighting:FindFirstChild("ColorGrading")
	if colorGrading and colorGrading:IsA("ColorGradingEffect") then
		pcall(function()
			colorGrading.TonemapperPreset = Enum.TonemapperPreset.Default
		end)
	end

	local sky = Lighting:FindFirstChildOfClass("Sky") or Instance.new("Sky")
	sky.Name = "ToyBoxDaylightSky"
	sky.SunAngularSize = 14
	sky.MoonAngularSize = 6
	sky.Parent = Lighting

	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere") or Instance.new("Atmosphere")
	atmosphere.Name = "ToyBoxAtmosphere"
	atmosphere.Density = 0.24
	atmosphere.Offset = 0.25
	atmosphere.Haze = 1.45
	atmosphere.Glare = 0.12
	atmosphere.Color = Color3.fromHex("#70BAFF")
	atmosphere.Decay = Color3.fromHex("#BAE2FF")
	atmosphere.Parent = Lighting

	local bloom = Lighting:FindFirstChildOfClass("BloomEffect") or Instance.new("BloomEffect")
	bloom.Name = "ToyBoxBloom"
	bloom.Intensity = 0.20
	bloom.Threshold = 1.45
	bloom.Size = 18
	bloom.Parent = Lighting

	local cc = Lighting:FindFirstChildOfClass("ColorCorrectionEffect")
		or Instance.new("ColorCorrectionEffect")
	cc.Name = "ToyBoxColorCorrection"
	cc.Brightness = 0
	cc.Contrast = 0.07
	cc.Saturation = 0.14
	cc.TintColor = Color3.fromRGB(255, 255, 255)
	cc.Parent = Lighting

	local sunRays = Lighting:FindFirstChildOfClass("SunRaysEffect") or Instance.new("SunRaysEffect")
	sunRays.Name = "ToyBoxSunRays"
	sunRays.Intensity = 0.05
	sunRays.Spread = 0.55
	sunRays.Parent = Lighting

	local terrain = Workspace:FindFirstChildOfClass("Terrain")
	if terrain then
		local existingClouds = terrain:FindFirstChild("ToyBoxSkyClouds")
			or terrain:FindFirstChildOfClass("Clouds")
		local clouds = if existingClouds and existingClouds:IsA("Clouds")
			then existingClouds
			else Instance.new("Clouds")
		clouds.Name = "ToyBoxSkyClouds"
		clouds.Cover = 0.55
		clouds.Density = 0.68
		clouds.Color = Color3.fromRGB(255, 255, 255)
		clouds.Enabled = true
		clouds.Parent = terrain
	end

	pcall(function()
		Workspace.StreamingEnabled = true
		Workspace.StreamingMinRadius = 160
		Workspace.StreamingTargetRadius = 768
	end)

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
		error(
			string.format(
				"[SceneReconstructor] Missing ServerStorage/%s folder",
				MANIFESTS_FOLDER_NAME
			)
		)
	end
	local node = folder:FindFirstChild(manifestName)
	if not node then
		error(
			string.format(
				"[SceneReconstructor] Missing ServerStorage/%s/%s",
				MANIFESTS_FOLDER_NAME,
				manifestName
			)
		)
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
		error(
			string.format(
				"[SceneReconstructor] Unsupported manifest node type %s for %s",
				node.ClassName,
				manifestName
			)
		)
	end
	return raw
end

local function stripAssetKitName(rawName: string): string
	local trimmed = string.gsub(rawName, "^%s*(.-)%s*$", "%1")
	local withoutExt = string.gsub(trimmed, "%.([gG][lL][bB])$", "")
	return (string.gsub(withoutExt, "^%s*(.-)%s*$", "%1"))
end

function SceneReconstructor.FindAssetKitTemplate(assetKitFolder: Folder, assetId: string): Instance?
	local exact = assetKitFolder:FindFirstChild(assetId)
	if exact then
		return exact
	end

	local exactGlb = assetKitFolder:FindFirstChild(assetId .. ".glb")
	if exactGlb then
		return exactGlb
	end

	local targetLower = string.lower(stripAssetKitName(assetId))
	local caseInsensitiveMatch: Instance? = nil
	for _, child in assetKitFolder:GetChildren() do
		local stripped = stripAssetKitName(child.Name)
		if stripped == assetId then
			return child
		end
		if not caseInsensitiveMatch and string.lower(stripped) == targetLower then
			caseInsensitiveMatch = child
		end
	end
	return caseInsensitiveMatch
end

local function computeProportionalScaleRatio(curSize: Vector3, targetSize: Vector3): number
	local targetHoriz = math.max(targetSize.X, targetSize.Z)
	local curHoriz = math.max(curSize.X, curSize.Z)
	if curHoriz > 1e-4 then
		return math.min(targetHoriz / curHoriz, targetSize.Y / curSize.Y)
	end
	return targetSize.Y / curSize.Y
end

--[[
	Auto-normalize every template inside ServerStorage/AssetKit to its proportional size_studs
	bounding box, bottom-center WorldPivot, stripped of Humanoids/scripts, and V6.6
	CollisionGroup / ModelStreamingMode defaults.
]]
function SceneReconstructor.NormalizeAssetKit(
	sizeByAssetId: { [string]: Vector3 },
	catalogById: { [string]: PropCatalogEntry }?
)
	local assetKit = ensureFolder(ServerStorage, ASSET_KIT_FOLDER_NAME)
	local canonicalKeyByLower: { [string]: string } = {}
	for assetId, _ in sizeByAssetId do
		canonicalKeyByLower[string.lower(stripAssetKitName(assetId))] = assetId
	end
	local normalizedCount = 0

	for _, template in assetKit:GetChildren() do
		local matchedAssetId: string? = nil
		if sizeByAssetId[template.Name] then
			matchedAssetId = template.Name
		else
			local stripped = stripAssetKitName(template.Name)
			if sizeByAssetId[stripped] then
				matchedAssetId = stripped
			else
				matchedAssetId = canonicalKeyByLower[string.lower(stripped)]
			end
		end

		local targetSize = if matchedAssetId then sizeByAssetId[matchedAssetId] else nil
		if matchedAssetId and targetSize then
			local catalogEntry = if catalogById then catalogById[matchedAssetId] else nil
			local canCollide = if catalogEntry and catalogEntry.can_collide ~= nil
				then catalogEntry.can_collide
				else true
			local collisionFidelity = parseCollisionFidelity(
				if catalogEntry then catalogEntry.collision_fidelity else nil
			)
			local streamingMode = resolveStreamingMode(matchedAssetId, nil, catalogEntry)
			local collisionGroup = resolveCollisionGroup(matchedAssetId, canCollide, nil, nil)
				or "Default"

			-- Strip forbidden Humanoids and runtime scripts from all imported templates
			for _, desc in template:GetDescendants() do
				if desc:IsA("Humanoid") or desc:IsA("LuaSourceContainer") then
					desc:Destroy()
				end
			end

			if template:IsA("MeshPart") then
				template.Anchored = true
				template.CanCollide = canCollide
				pcall(function()
					template.CollisionGroup = collisionGroup
				end)
				pcall(function()
					(template :: any).CollisionFidelity = collisionFidelity
				end)

				local curSize = template.Size
				if curSize.Y > 1e-4 then
					local scaleRatio = computeProportionalScaleRatio(curSize, targetSize)
					if math.abs(scaleRatio - 1) > 1e-3 then
						template.Size = curSize * scaleRatio
					end
				else
					template.Size = targetSize
				end
				template.PivotOffset = CFrame.new(0, -template.Size.Y * 0.5, 0)
				normalizedCount += 1
			elseif template:IsA("Model") then
				template.ModelStreamingMode = streamingMode
				for _, desc in template:GetDescendants() do
					if desc:IsA("BasePart") then
						desc.Anchored = true
						desc.CanCollide = canCollide
						pcall(function()
							desc.CollisionGroup = collisionGroup
						end)
						if desc:IsA("MeshPart") then
							pcall(function()
								(desc :: any).CollisionFidelity = collisionFidelity
							end)
						end
					end
				end

				local _, curSize = template:GetBoundingBox()
				if curSize.Y > 1e-4 then
					local scaleRatio = computeProportionalScaleRatio(curSize, targetSize)
					if math.abs(scaleRatio - 1) > 1e-3 then
						template:ScaleTo(template:GetScale() * scaleRatio)
					end
				end

				local finalCFrame, finalSize = template:GetBoundingBox()
				local bottomCenter = finalCFrame.Position - Vector3.new(0, finalSize.Y * 0.5, 0)
				local bottomCenterCF = CFrame.new(bottomCenter)
				if template.PrimaryPart then
					template.PrimaryPart.PivotOffset =
						template.PrimaryPart.CFrame:ToObjectSpace(bottomCenterCF)
				end
				template.WorldPivot = bottomCenterCF

				local drift = (finalSize - targetSize).Magnitude
				if drift > 0.5 then
					warn(
						string.format(
							"[SceneReconstructor] AssetKit '%s' bounding box (%.2f, %.2f, %.2f) differs from spec (%.2f, %.2f, %.2f)",
							template.Name,
							finalSize.X,
							finalSize.Y,
							finalSize.Z,
							targetSize.X,
							targetSize.Y,
							targetSize.Z
						)
					)
				end
				normalizedCount += 1
			end
		end
	end

	print(
		string.format(
			"[SceneReconstructor] Normalized %d templates in ServerStorage/%s",
			normalizedCount,
			ASSET_KIT_FOLDER_NAME
		)
	)
end

local TOYBOX_CREAM = Color3.fromHex("#FFFDF7")
local TOYBOX_MARBLE = Color3.fromHex("#F5ECDC")
local TOYBOX_MARBLE_WARM = Color3.fromHex("#E4DAC9")
local TOYBOX_STONE_LIGHT = Color3.fromHex("#C8D4E3")
local TOYBOX_STONE_DARK = Color3.fromHex("#94A3B8")
local TOYBOX_GOLD_TRIM = Color3.fromHex("#F5B82E")
local TOYBOX_GRASS_TOY = Color3.fromHex("#66C947")
local TOYBOX_SANDSTONE_TOY = Color3.fromHex("#F8E5B8")
local TOYBOX_CRIMSON = Color3.fromHex("#DC2626")
local TOYBOX_SKY = Color3.fromHex("#38BDF8")
local TOYBOX_GOLD = Color3.fromHex("#FACC15")
local TOYBOX_AMBER = Color3.fromHex("#F59E0B")
local TOYBOX_WOOD = Color3.fromHex("#D97706")
local TOYBOX_WOOD_DARK = Color3.fromHex("#B45309")
local TOYBOX_RED = Color3.fromHex("#EF4444")
local TOYBOX_ROSE = Color3.fromHex("#FB7185")
local TOYBOX_PINK = Color3.fromHex("#F472B6")
local TOYBOX_MINT = Color3.fromHex("#34D399")
local TOYBOX_GREEN = Color3.fromHex("#10B981")
local TOYBOX_PURPLE = Color3.fromHex("#A855F7")
local TOYBOX_ICE = Color3.fromHex("#BAE6FD")
local TOYBOX_ICE_LIGHT = Color3.fromHex("#E0F2FE")
local TOYBOX_DARK = Color3.fromHex("#1E293B")
local TOYBOX_STONE = Color3.fromHex("#CBD5E1")

local function createPrimitive(
	parent: Instance,
	name: string,
	shape: Enum.PartType?,
	size: Vector3,
	cf: CFrame,
	color: Color3,
	material: Enum.Material?,
	role: string?,
	forceNoCollide: boolean?
): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	if shape then
		p.Shape = shape
	end
	if shape == Enum.PartType.Cylinder then
		p.Size = Vector3.new(size.Y, size.X, size.Z)
		p.CFrame = cf * CFrame.Angles(0, 0, math.rad(90))
	else
		p.Size = size
		p.CFrame = cf
	end
	if role then
		p:SetAttribute("ToyBoxRole", role)
	end
	if forceNoCollide then
		p:SetAttribute("ForceNoCollide", true)
		p.CanCollide = false
	end
	p.Parent = parent
	return p
end

local function makeBox(
	parent: Instance,
	name: string,
	size: Vector3,
	cf: CFrame,
	color: Color3,
	material: Enum.Material?,
	role: string?,
	forceNoCollide: boolean?
): Part
	return createPrimitive(
		parent,
		name,
		Enum.PartType.Block,
		size,
		cf,
		color,
		material,
		role,
		forceNoCollide
	)
end

local function makeCyl(
	parent: Instance,
	name: string,
	radius: number,
	height: number,
	cf: CFrame,
	color: Color3,
	material: Enum.Material?,
	role: string?,
	forceNoCollide: boolean?
): Part
	return createPrimitive(
		parent,
		name,
		Enum.PartType.Cylinder,
		Vector3.new(radius * 2, height, radius * 2),
		cf,
		color,
		material,
		role,
		forceNoCollide
	)
end

local function makeBall(
	parent: Instance,
	name: string,
	size: Vector3,
	cf: CFrame,
	color: Color3,
	material: Enum.Material?,
	role: string?,
	forceNoCollide: boolean?
): Part
	local isUniform = math.abs(size.X - size.Y) < 0.05 and math.abs(size.Z - size.Y) < 0.05
	if isUniform then
		return createPrimitive(
			parent,
			name,
			Enum.PartType.Ball,
			size,
			cf,
			color,
			material,
			role,
			forceNoCollide
		)
	end
	local p = createPrimitive(
		parent,
		name,
		Enum.PartType.Block,
		size,
		cf,
		color,
		material,
		role,
		forceNoCollide
	)
	local mesh = Instance.new("SpecialMesh")
	mesh.MeshType = Enum.MeshType.Sphere
	mesh.Parent = p
	return p
end

local function makeWedge(
	parent: Instance,
	name: string,
	size: Vector3,
	cf: CFrame,
	color: Color3,
	material: Enum.Material?,
	role: string?,
	forceNoCollide: boolean?
): WedgePart
	local w = Instance.new("WedgePart")
	w.Name = name
	w.Anchored = true
	w.TopSurface = Enum.SurfaceType.Smooth
	w.BottomSurface = Enum.SurfaceType.Smooth
	w.Size = size
	w.CFrame = cf
	w.Color = color
	w.Material = material or Enum.Material.SmoothPlastic
	if role then
		w:SetAttribute("ToyBoxRole", role)
	end
	if forceNoCollide then
		w:SetAttribute("ForceNoCollide", true)
		w.CanCollide = false
	end
	w.Parent = parent
	return w
end

local function finalizeModelBottomCenterPivot(model: Model)
	if model.PrimaryPart then
		model.PrimaryPart.PivotOffset = model.PrimaryPart.CFrame:ToObjectSpace(CFrame.new(0, 0, 0))
	end
	model.WorldPivot = CFrame.new(0, 0, 0)
end

local function addBushCluster(model: Model, centerPos: Vector3, scale: number, addFlower: boolean?)
	local b1 = makeBall(
		model,
		"BushMain",
		Vector3.new(4.2, 3.2, 4.2) * scale,
		CFrame.new(centerPos + Vector3.new(0, 1.4 * scale, 0)),
		Color3.fromHex("#43A835"),
		Enum.Material.SmoothPlastic,
		"foliage",
		true
	)
	b1.CastShadow = true
	makeBall(
		model,
		"BushSide",
		Vector3.new(2.9, 2.4, 2.9) * scale,
		CFrame.new(centerPos + Vector3.new(1.8 * scale, 1.0 * scale, 0.8 * scale)),
		Color3.fromHex("#5AC244"),
		Enum.Material.SmoothPlastic,
		"foliage",
		true
	)
	if addFlower then
		makeCyl(
			model,
			"DaisyPetals",
			0.65 * scale,
			0.22 * scale,
			CFrame.new(centerPos + Vector3.new(-1.8 * scale, 0.14 * scale, 1.4 * scale)),
			TOYBOX_CREAM,
			Enum.Material.SmoothPlastic,
			"cream",
			true
		)
		makeCyl(
			model,
			"DaisyCenter",
			0.28 * scale,
			0.28 * scale,
			CFrame.new(centerPos + Vector3.new(-1.8 * scale, 0.2 * scale, 1.4 * scale)),
			TOYBOX_GOLD,
			Enum.Material.SmoothPlastic,
			"gold",
			true
		)
	end
end

local function addYardFoundationSkirt(model: Model, sx: number, sz: number, depth: number)
	local upperH = 4.2
	local beltH = 1.6
	local lowerH = math.max(4, depth - upperH - beltH)
	makeBox(
		model,
		"FoundationUpperFascia",
		Vector3.new(sx + 1.6, upperH, sz + 0.4),
		CFrame.new(0, -upperH * 0.5, 0),
		TOYBOX_MARBLE_WARM,
		Enum.Material.SmoothPlastic,
		"foundation",
		true
	)
	makeBox(
		model,
		"FoundationGoldBelt",
		Vector3.new(sx + 2.4, beltH, sz + 0.8),
		CFrame.new(0, -upperH - beltH * 0.5, 0),
		TOYBOX_GOLD_TRIM,
		Enum.Material.Metal,
		"gold",
		true
	)
	makeBox(
		model,
		"FoundationLowerStone",
		Vector3.new(sx - 6, lowerH, sz - 2),
		CFrame.new(0, -upperH - beltH - lowerH * 0.5, 0),
		TOYBOX_STONE_LIGHT,
		Enum.Material.SmoothPlastic,
		"foundation_deep",
		true
	)
	local pilasterCount = math.max(2, math.floor(sz / 22))
	for i = 1, pilasterCount do
		local zFrac = (i - 0.5) / pilasterCount - 0.5
		local zPos = zFrac * (sz - 8)
		for _, side in { -1, 1 } do
			makeBox(
				model,
				"FoundationPilaster",
				Vector3.new(2.4, upperH + beltH + lowerH * 0.75, 4.2),
				CFrame.new(side * (sx * 0.5 - 0.6), -(upperH + beltH + lowerH * 0.35) * 0.5, zPos),
				TOYBOX_MARBLE,
				Enum.Material.SmoothPlastic,
				"foundation",
				true
			)
		end
	end
end

local function addW1GlacierUnderbelly(model: Model, sx: number, sz: number)
	local upperH = 5.0
	local midH = 12.0
	local deepH = 15.0
	makeBox(
		model,
		"GlacierUpperRim",
		Vector3.new(sx + 3.0, upperH, sz + 1.5),
		CFrame.new(0, -upperH * 0.5, 0),
		Color3.fromHex("#B8DEFA"),
		Enum.Material.SmoothPlastic,
		"glacier_upper",
		true
	)
	makeBox(
		model,
		"GlacierMidCliff",
		Vector3.new(sx - 10, midH, sz - 4),
		CFrame.new(0, -upperH - midH * 0.5, 0),
		Color3.fromHex("#86C0F0"),
		Enum.Material.SmoothPlastic,
		"glacier_mid",
		true
	)
	makeBox(
		model,
		"GlacierDeepBase",
		Vector3.new(sx - 28, deepH, sz - 12),
		CFrame.new(0, -upperH - midH - deepH * 0.5, 0),
		Color3.fromHex("#6698C4"),
		Enum.Material.SmoothPlastic,
		"glacier_deep",
		true
	)
	local ribCount = math.max(2, math.floor(sz / 38))
	for i = 1, ribCount do
		local zPos = ((i - 0.5) / ribCount - 0.5) * (sz - 16)
		for _, side in { -1, 1 } do
			local facetH = 18 + (i % 2) * 5
			makeBox(
				model,
				"GlacierFacetRib",
				Vector3.new(10, facetH, 16),
				CFrame.new(side * (sx * 0.5 - 5), -upperH - facetH * 0.42, zPos)
					* CFrame.Angles(0, math.rad(side * 14), math.rad(side * 8)),
				Color3.fromHex("#9BD0F8"),
				Enum.Material.SmoothPlastic,
				"glacier_mid",
				true
			)
		end
	end
	for _, side in { -1, 1 } do
		makeBox(
			model,
			"SnowBankCurb",
			Vector3.new(4.2, 1.3, sz),
			CFrame.new(side * (sx * 0.5 - 2.1), 2.65, 0),
			Color3.fromHex("#F5FAFF"),
			Enum.Material.SmoothPlastic,
			"snow_curb",
			true
		)
	end
end

local NATIVE_PART_BUILDERS: { [string]: (Model, BasePart, Vector3, PlacementEntry) -> () } = {
	NATIVE_CLOUD_SEA_PLANE = function(
		model: Model,
		primary: BasePart,
		_sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Size = Vector3.new(3600, 4, 3600)
		primary.CFrame = CFrame.new(0, 2, 0)
		primary.Color = Color3.fromHex("#4BA3F7")
		primary.Material = Enum.Material.SmoothPlastic
		primary.Transparency = 1
		primary.CastShadow = false
		primary.CanCollide = false

		-- Deterministic 3D wide low-poly cloud banks at world y = -76..-48 (local y = 39..67)
		local rng = Random.new(202612)
		for i = 1, 55 do
			local angle = (i / 55) * math.pi * 2 * 3.1 + rng:NextNumber(-0.22, 0.22)
			local dist = rng:NextNumber(165, 920)
			local cx = math.cos(angle) * dist
			local cz = math.sin(angle) * dist
			if i % 3 == 0 then
				local side = if i % 6 == 0 then -1 else 1
				cx = side * rng:NextNumber(150, 440)
				cz = rng:NextNumber(-960, -170)
			end
			local worldY = if cz < -420 then rng:NextNumber(-76, -54) else rng:NextNumber(-72, -48)
			local localY = worldY + 115
			local width = rng:NextNumber(65, 125)
			local yaw = rng:NextNumber(0, math.pi)

			local puffDefs = {
				{
					name = "CloudBankCore_",
					dx = 0,
					dy = 0,
					dz = 0,
					sx = width * 1.15,
					sy = width * rng:NextNumber(0.28, 0.36),
					sz = width * 0.92,
					color = Color3.fromHex("#FFFFFF"),
				},
				{
					name = "CloudBankEast_",
					dx = width * 0.36,
					dy = -width * 0.03,
					dz = width * 0.14,
					sx = width * 0.92,
					sy = width * rng:NextNumber(0.26, 0.34),
					sz = width * 0.80,
					color = Color3.fromHex("#F6FBFF"),
				},
				{
					name = "CloudBankWest_",
					dx = -width * 0.34,
					dy = -width * 0.04,
					dz = -width * 0.16,
					sx = width * 0.88,
					sy = width * rng:NextNumber(0.26, 0.33),
					sz = width * 0.78,
					color = Color3.fromHex("#FFFFFF"),
				},
				{
					name = "CloudBankUnder_",
					dx = width * 0.06,
					dy = -width * 0.10,
					dz = -width * 0.04,
					sx = width * 1.24,
					sy = width * rng:NextNumber(0.24, 0.30),
					sz = width * 1.05,
					color = Color3.fromHex("#DCEEFF"),
				},
			}
			for _, pd in puffDefs do
				local puff = makeBall(
					model,
					pd.name .. tostring(i),
					Vector3.new(pd.sx, pd.sy, pd.sz),
					CFrame.new(cx, localY, cz)
						* CFrame.Angles(0, yaw, 0)
						* CFrame.new(pd.dx, pd.dy, pd.dz),
					pd.color,
					Enum.Material.SmoothPlastic,
					"cloud_puff",
					true
				)
				puff.CastShadow = false
			end
		end
	end,

	NATIVE_HUB_SPEED_RING = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		local rOuter = sz.X * 0.5
		primary.Color = TOYBOX_MARBLE
		applyToyBoxMaterial(primary, "ToyBoxCreamTile", Enum.Material.SmoothPlastic)

		-- 18-stud deep tiered citadel foundation underneath
		local f1 = makeCyl(
			model,
			"HubFoundationUpper",
			rOuter + 0.8,
			4.0,
			CFrame.new(0, -2.0, 0),
			TOYBOX_MARBLE_WARM,
			Enum.Material.SmoothPlastic,
			"foundation",
			true
		)
		f1.CastShadow = false
		makeCyl(
			model,
			"HubFoundationGoldBelt",
			rOuter + 1.5,
			1.6,
			CFrame.new(0, -4.8, 0),
			TOYBOX_GOLD_TRIM,
			Enum.Material.Metal,
			"gold",
			true
		)
		makeCyl(
			model,
			"HubFoundationMidStone",
			rOuter - 6.0,
			6.0,
			CFrame.new(0, -8.6, 0),
			TOYBOX_STONE_LIGHT,
			Enum.Material.SmoothPlastic,
			"foundation_deep",
			true
		)
		makeCyl(
			model,
			"HubFoundationDeepBase",
			rOuter - 16.0,
			6.0,
			CFrame.new(0, -14.6, 0),
			TOYBOX_STONE_DARK,
			Enum.Material.SmoothPlastic,
			"foundation_deep",
			true
		)

		-- 36-segment outer perimeter curb + gold rim cap
		local outerSegs = 36
		local outerArcW = (2 * math.pi * rOuter / outerSegs) + 0.6
		for i = 1, outerSegs do
			local theta = (i / outerSegs) * math.pi * 2
			local cx = math.cos(theta) * (rOuter - 0.8)
			local cz = math.sin(theta) * (rOuter - 0.8)
			local cf = CFrame.new(cx, 2.32, cz) * CFrame.Angles(0, -theta + math.pi * 0.5, 0)
			makeBox(
				model,
				"RingOuterCurb_" .. tostring(i),
				Vector3.new(outerArcW, 0.65, 2.4),
				cf,
				TOYBOX_CREAM,
				Enum.Material.SmoothPlastic,
				"cream",
				true
			)
			makeBox(
				model,
				"RingOuterGold_" .. tostring(i),
				Vector3.new(outerArcW, 0.22, 1.4),
				cf * CFrame.new(0, 0.42, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end

		-- 28-segment inner grass border curb
		local innerSegs = 28
		local rInner = 64.6
		local innerArcW = (2 * math.pi * rInner / innerSegs) + 0.5
		for i = 1, innerSegs do
			local theta = (i / innerSegs) * math.pi * 2
			local cx = math.cos(theta) * rInner
			local cz = math.sin(theta) * rInner
			local cf = CFrame.new(cx, 2.18, cz) * CFrame.Angles(0, -theta + math.pi * 0.5, 0)
			makeBox(
				model,
				"RingInnerCurb_" .. tostring(i),
				Vector3.new(innerArcW, 0.36, 1.6),
				cf,
				TOYBOX_CREAM,
				Enum.Material.SmoothPlastic,
				"cream",
				true
			)
		end

		-- 8 embedded teal/emerald double-chevron speed arrows along the ring road
		for i = 0, 7 do
			local theta = (i / 8) * math.pi * 2
			local rArrow = 84
			local cx = math.cos(theta) * rArrow
			local cz = math.sin(theta) * rArrow
			local tangentCF = CFrame.new(cx, 2.04, cz) * CFrame.Angles(0, -theta, 0)
			for cIdx = 1, 2 do
				local fwdOff = (cIdx - 1.5) * 3.6
				local arrowColor = if cIdx == 1 then TOYBOX_GREEN else Color3.fromHex("#2DD4BF")
				for _, side in { -1, 1 } do
					makeBox(
						model,
						string.format("RingChevron_%d_%d", i, cIdx),
						Vector3.new(4.2, 0.08, 1.3),
						tangentCF
							* CFrame.new(side * 1.4, 0, fwdOff)
							* CFrame.Angles(0, math.rad(side * 38), 0),
						arrowColor,
						Enum.Material.Neon,
						"glow",
						true
					)
				end
			end
		end
	end,

	NATIVE_HUB_GRASS_DISC = function(
		model: Model,
		primary: BasePart,
		_sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = TOYBOX_GRASS_TOY
		applyToyBoxMaterial(primary, "ToyBoxGrassGrid", Enum.Material.SmoothPlastic)

		-- Decorative bush & daisy flower clusters tucked safely near crosswalk quadrant corners
		local cornerAnglesDeg = { 19, 71, 109, 161, 199, 251, 289, 341 }
		for _, deg in cornerAnglesDeg do
			local rad = math.rad(deg)
			local pos = Vector3.new(math.cos(rad) * 56, 0.12, math.sin(rad) * 56)
			addBushCluster(model, pos, 0.85, true)
		end
	end,

	NATIVE_HUB_CENTER_PLAZA = function(
		model: Model,
		primary: BasePart,
		_sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Transparency = 1
		primary.CastShadow = false

		-- Seamless outer cream-marble disc (r = 29, overlaps all 4 crosswalks cleanly with zero green gap)
		local outerDisc = makeCyl(
			model,
			"CenterPlazaOuterDisc",
			29.0,
			0.08,
			CFrame.new(0, 0.01, 0),
			TOYBOX_MARBLE,
			Enum.Material.SmoothPlastic,
			"cream",
			true
		)
		applyToyBoxMaterial(outerDisc, "ToyBoxCreamTile", Enum.Material.SmoothPlastic)

		-- Raised inner circular fountain deck
		local innerDeck = makeCyl(
			model,
			"CenterPlazaInnerDeck",
			21.5,
			0.16,
			CFrame.new(0, 0.05, 0),
			Color3.fromHex("#FBF7EE"),
			Enum.Material.SmoothPlastic,
			"cream",
			true
		)
		applyToyBoxMaterial(innerDeck, "ToyBoxCreamTile", Enum.Material.SmoothPlastic)

		-- Gold inlay rings
		local segs = 24
		for i = 1, segs do
			local theta = (i / segs) * math.pi * 2
			local segW = (2 * math.pi * 21.5 / segs) + 0.3
			makeBox(
				model,
				"CenterPlazaGoldOuter_" .. tostring(i),
				Vector3.new(segW, 0.20, 0.75),
				CFrame.new(math.cos(theta) * 21.5, 0.08, math.sin(theta) * 21.5)
					* CFrame.Angles(0, -theta + math.pi * 0.5, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
			local innerW = (2 * math.pi * 12.6 / segs) + 0.25
			makeBox(
				model,
				"CenterPlazaGoldInner_" .. tostring(i),
				Vector3.new(innerW, 0.18, 0.65),
				CFrame.new(math.cos(theta) * 12.6, 0.09, math.sin(theta) * 12.6)
					* CFrame.Angles(0, -theta + math.pi * 0.5, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end

		-- 4 corner marble-gold bollards framing the fountain plaza
		for _, sx in { -1, 1 } do
			for _, sz in { -1, 1 } do
				local bx, bz = sx * 19.2, sz * 19.2
				makeBox(
					model,
					"PlazaBollardBase",
					Vector3.new(2.0, 2.2, 2.0),
					CFrame.new(bx, 1.1, bz),
					TOYBOX_MARBLE,
					Enum.Material.SmoothPlastic,
					"cream",
					true
				)
				makeBox(
					model,
					"PlazaBollardCap",
					Vector3.new(2.3, 0.55, 2.3),
					CFrame.new(bx, 2.4, bz),
					TOYBOX_GOLD_TRIM,
					Enum.Material.Metal,
					"gold",
					true
				)
			end
		end
	end,

	NATIVE_HUB_CROSSWALK = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Transparency = 1
		primary.CastShadow = false

		-- Crisp 24-stud marble avenue (40 studs long so it bridges center plaza to speed ring seamlessly)
		local avenue = makeBox(
			model,
			"CrosswalkMarbleAvenue",
			Vector3.new(24.0, 0.08, sz.Z + 4.0),
			CFrame.new(0, 0.01, 0),
			TOYBOX_MARBLE,
			Enum.Material.SmoothPlastic,
			"cream",
			true
		)
		applyToyBoxMaterial(avenue, "ToyBoxCreamTile", Enum.Material.SmoothPlastic)

		for _, side in { -1, 1 } do
			makeBox(
				model,
				"CrosswalkCurb",
				Vector3.new(1.4, 0.34, sz.Z + 2.0),
				CFrame.new(side * 12.6, 0.16, 0),
				TOYBOX_CREAM,
				Enum.Material.SmoothPlastic,
				"cream",
				true
			)
			makeBox(
				model,
				"CrosswalkGoldTrim",
				Vector3.new(0.45, 0.14, sz.Z + 2.0),
				CFrame.new(side * 11.6, 0.06, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end
	end,

	NATIVE_HUB_ALCOVE_PAD = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		local r = sz.X * 0.5
		primary.Color = TOYBOX_GRASS_TOY
		applyToyBoxMaterial(primary, "ToyBoxGrassGrid", Enum.Material.SmoothPlastic)

		-- 14-stud deep tiered underside plinth
		makeCyl(
			model,
			"AlcoveUpperFascia",
			r + 1.0,
			3.2,
			CFrame.new(0, -1.6, 0),
			TOYBOX_MARBLE_WARM,
			Enum.Material.SmoothPlastic,
			"foundation",
			true
		)
		makeCyl(
			model,
			"AlcoveGoldBelt",
			r + 1.5,
			1.2,
			CFrame.new(0, -3.8, 0),
			TOYBOX_GOLD_TRIM,
			Enum.Material.Metal,
			"gold",
			true
		)
		makeCyl(
			model,
			"AlcoveLowerStone",
			r - 2.0,
			8.5,
			CFrame.new(0, -8.6, 0),
			TOYBOX_STONE_LIGHT,
			Enum.Material.SmoothPlastic,
			"foundation_deep",
			true
		)

		-- Cream-marble outer curb ring
		local segs = 20
		local segW = (2 * math.pi * (r + 0.3) / segs) + 0.35
		for i = 1, segs do
			local theta = (i / segs) * math.pi * 2
			makeBox(
				model,
				"AlcoveCurb_" .. tostring(i),
				Vector3.new(segW, 0.5, 1.8),
				CFrame.new(math.cos(theta) * (r + 0.2), 2.15, math.sin(theta) * (r + 0.2))
					* CFrame.Angles(0, -theta + math.pi * 0.5, 0),
				TOYBOX_MARBLE,
				Enum.Material.SmoothPlastic,
				"cream",
				true
			)
		end

		for i = 1, 6 do
			local theta = (i / 6) * math.pi * 2 + 0.35
			addBushCluster(
				model,
				Vector3.new(math.cos(theta) * (r - 3.6), 2.0, math.sin(theta) * (r - 3.6)),
				0.75,
				i % 2 == 0
			)
		end
	end,

	NATIVE_BOSS_BRIDGE_DECK = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = Color3.fromHex("#C97828")
		primary.Material = Enum.Material.WoodPlanks

		for _, side in { -1, 1 } do
			makeBox(
				model,
				"BridgeSideBeam",
				Vector3.new(1.3, 2.5, sz.Z),
				CFrame.new(side * (sz.X * 0.5 + 0.4), 1.0, 0),
				TOYBOX_WOOD_DARK,
				Enum.Material.SmoothPlastic,
				"wood",
				true
			)
			makeBox(
				model,
				"BridgeGoldTrim",
				Vector3.new(0.8, 0.45, sz.Z),
				CFrame.new(side * (sz.X * 0.5 + 0.4), 2.35, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end

		for _, zOff in { -36, -18, 0, 18, 36 } do
			makeBox(
				model,
				"BridgeSupportPier",
				Vector3.new(sz.X - 1.5, 7.5, 3.6),
				CFrame.new(0, -3.75, zOff),
				TOYBOX_MARBLE_WARM,
				Enum.Material.SmoothPlastic,
				"foundation",
				true
			)
			makeBox(
				model,
				"BridgeCrossBeamGold",
				Vector3.new(sz.X + 1.2, 0.9, 4.2),
				CFrame.new(0, -0.45, zOff),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end

		for i = -5, 5 do
			makeBox(
				model,
				"BridgePlankSeam",
				Vector3.new(sz.X - 0.8, 0.06, 0.35),
				CFrame.new(0, 2.02, i * 8),
				Color3.fromHex("#854D0E"),
				Enum.Material.SmoothPlastic,
				"wood",
				true
			)
		end
	end,

	NATIVE_BOSS_ARENA_DECK = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		local r = sz.X * 0.5
		primary.Color = Color3.fromHex("#EAF2FA")
		applyToyBoxMaterial(primary, "ToyBoxCreamTile", Enum.Material.SmoothPlastic)

		-- 26-stud deep sky-fortress foundation
		makeCyl(
			model,
			"ArenaUpperDrum",
			r + 1.2,
			6.0,
			CFrame.new(0, -3.0, 0),
			TOYBOX_MARBLE_WARM,
			Enum.Material.SmoothPlastic,
			"foundation",
			true
		)
		makeCyl(
			model,
			"ArenaGoldBelt",
			r + 2.0,
			2.0,
			CFrame.new(0, -7.0, 0),
			TOYBOX_GOLD_TRIM,
			Enum.Material.Metal,
			"gold",
			true
		)
		makeCyl(
			model,
			"ArenaLowerStoneDrum",
			r - 8.0,
			10.0,
			CFrame.new(0, -13.0, 0),
			TOYBOX_STONE_LIGHT,
			Enum.Material.SmoothPlastic,
			"foundation_deep",
			true
		)
		makeCyl(
			model,
			"ArenaDeepCore",
			r - 26.0,
			8.0,
			CFrame.new(0, -22.0, 0),
			TOYBOX_STONE_DARK,
			Enum.Material.SmoothPlastic,
			"foundation_deep",
			true
		)

		-- 16 underside vertical stone buttress ribs + 8 glowing ice crystal stalactites
		for i = 1, 16 do
			local theta = (i / 16) * math.pi * 2
			local cf = CFrame.new(math.cos(theta) * (r - 2), -8.5, math.sin(theta) * (r - 2))
				* CFrame.Angles(0, -theta + math.pi * 0.5, 0)
			makeBox(
				model,
				"ArenaButtress_" .. tostring(i),
				Vector3.new(4.2, 16.0, 6.0),
				cf,
				TOYBOX_MARBLE,
				Enum.Material.SmoothPlastic,
				"foundation",
				true
			)
			if i % 2 == 0 then
				makeBox(
					model,
					"ArenaStalactite_" .. tostring(i),
					Vector3.new(4.0, 12.0, 4.0),
					CFrame.new(math.cos(theta) * (r - 12), -20.0, math.sin(theta) * (r - 12))
						* CFrame.Angles(math.rad(12), -theta, math.rad(10)),
					TOYBOX_SKY,
					Enum.Material.Ice,
					"ice_crystal",
					true
				)
			end
		end

		-- Perimeter Fortress Parapet (leaving 42-stud SW bridge entrance open at theta = +135 deg)
		local segs = 24
		local wallArcW = (2 * math.pi * (r - 1.8) / segs) + 0.6
		local gateCenterRad = math.rad(135)
		for i = 1, segs do
			local theta = (i / segs) * math.pi * 2
			local diff =
				math.atan2(math.sin(theta - gateCenterRad), math.cos(theta - gateCenterRad))
			if math.abs(diff) > math.rad(14) then
				local wx = math.cos(theta) * (r - 1.8)
				local wz = math.sin(theta) * (r - 1.8)
				local cf = CFrame.new(wx, 4.4, wz) * CFrame.Angles(0, -theta + math.pi * 0.5, 0)
				makeBox(
					model,
					"ArenaParapetWall_" .. tostring(i),
					Vector3.new(wallArcW, 4.8, 3.6),
					cf,
					TOYBOX_MARBLE,
					Enum.Material.SmoothPlastic,
					"cream",
					true
				)
				makeBox(
					model,
					"ArenaParapetGold_" .. tostring(i),
					Vector3.new(wallArcW + 0.3, 0.7, 4.0),
					cf * CFrame.new(0, 2.75, 0),
					TOYBOX_GOLD_TRIM,
					Enum.Material.Metal,
					"gold",
					true
				)
				if i % 2 == 0 then
					makeBox(
						model,
						"ArenaTurretPillar_" .. tostring(i),
						Vector3.new(5.4, 11.0, 5.4),
						CFrame.new(wx, 7.5, wz) * CFrame.Angles(0, -theta + math.pi * 0.5, 0),
						TOYBOX_MARBLE,
						Enum.Material.SmoothPlastic,
						"cream",
						true
					)
					makeBox(
						model,
						"ArenaTurretGoldCap_" .. tostring(i),
						Vector3.new(6.2, 1.4, 6.2),
						CFrame.new(wx, 13.5, wz) * CFrame.Angles(0, -theta + math.pi * 0.5, 0),
						TOYBOX_GOLD_TRIM,
						Enum.Material.Metal,
						"gold",
						true
					)
					local spireBase = makeBox(
						model,
						"ArenaTurretCrystalBase_" .. tostring(i),
						Vector3.new(4.2, 6.0, 4.2),
						CFrame.new(wx, 17.0, wz) * CFrame.Angles(0, -theta + math.rad(45), 0),
						TOYBOX_ICE,
						Enum.Material.Ice,
						"ice",
						true
					)
					spireBase.Transparency = 0.24
					local spire = makeBox(
						model,
						"ArenaTurretCrystal_" .. tostring(i),
						Vector3.new(2.5, 9.6, 2.5),
						CFrame.new(wx, 19.6, wz) * CFrame.Angles(0, -theta + math.rad(90), 0),
						TOYBOX_SKY,
						Enum.Material.Neon,
						"glow",
						true
					)
					spire.Transparency = 0.08
					makeBox(
						model,
						"ArenaTurretCrystalTip_" .. tostring(i),
						Vector3.new(1.3, 3.0, 1.3),
						CFrame.new(wx, 25.0, wz) * CFrame.Angles(0, -theta + math.rad(45), 0),
						TOYBOX_ICE_LIGHT,
						Enum.Material.Neon,
						"glow",
						true
					)
				end
			end
		end

		-- Grand golden entrance towers flanking SW Boss Bridge mouth
		for _, offsetDeg in { -14.5, 14.5 } do
			local theta = gateCenterRad + math.rad(offsetDeg)
			local gx = math.cos(theta) * (r - 2.0)
			local gz = math.sin(theta) * (r - 2.0)
			makeBox(
				model,
				"ArenaGateTower",
				Vector3.new(7.5, 16.0, 7.5),
				CFrame.new(gx, 10.0, gz) * CFrame.Angles(0, -theta + math.pi * 0.5, 0),
				TOYBOX_MARBLE,
				Enum.Material.SmoothPlastic,
				"cream",
				true
			)
			makeBox(
				model,
				"ArenaGateGoldCrown",
				Vector3.new(8.5, 2.2, 8.5),
				CFrame.new(gx, 19.0, gz) * CFrame.Angles(0, -theta + math.pi * 0.5, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
			local gateBase = makeBox(
				model,
				"ArenaGateCrystalBase",
				Vector3.new(5.6, 7.2, 5.6),
				CFrame.new(gx, 23.4, gz) * CFrame.Angles(0, -theta + math.rad(45), 0),
				TOYBOX_ICE,
				Enum.Material.Ice,
				"ice",
				true
			)
			gateBase.Transparency = 0.24
			makeBox(
				model,
				"ArenaGateCrystal",
				Vector3.new(3.2, 11.4, 3.2),
				CFrame.new(gx, 26.8, gz) * CFrame.Angles(0, -theta + math.rad(90), 0),
				TOYBOX_SKY,
				Enum.Material.Neon,
				"glow",
				true
			)
			makeBox(
				model,
				"ArenaGateCrystalTip",
				Vector3.new(1.7, 3.6, 1.7),
				CFrame.new(gx, 33.4, gz) * CFrame.Angles(0, -theta + math.rad(45), 0),
				TOYBOX_ICE_LIGHT,
				Enum.Material.Neon,
				"glow",
				true
			)
		end

		-- Flush central Dragon Dais floor mosaic (does not obstruct dragon at y=0)
		makeCyl(
			model,
			"DragonDaisGoldRing",
			38.0,
			0.08,
			CFrame.new(0, 2.04, 0),
			TOYBOX_GOLD_TRIM,
			Enum.Material.Metal,
			"gold",
			true
		)
		local moat = makeCyl(
			model,
			"DragonDaisIceMoat",
			33.0,
			0.12,
			CFrame.new(0, 2.06, 0),
			TOYBOX_SKY,
			Enum.Material.Ice,
			"ice_crystal",
			true
		)
		moat.Transparency = 0.15
		local centerMed = makeCyl(
			model,
			"DragonDaisCenterMarble",
			25.0,
			0.16,
			CFrame.new(0, 2.08, 0),
			Color3.fromHex("#FBF7EE"),
			Enum.Material.SmoothPlastic,
			"cream",
			true
		)
		applyToyBoxMaterial(centerMed, "ToyBoxCreamTile", Enum.Material.SmoothPlastic)
	end,

	NATIVE_YARD_ZONEA_BASE = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = TOYBOX_GRASS_TOY
		applyToyBoxMaterial(primary, "ToyBoxGrassGrid", Enum.Material.SmoothPlastic)
		addYardFoundationSkirt(model, sz.X, sz.Z, 14)
	end,

	NATIVE_YARD_DIVIDER_BAND = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = TOYBOX_SANDSTONE_TOY
		applyToyBoxMaterial(primary, "ToyBoxSandstoneTile", Enum.Material.SmoothPlastic)
		addYardFoundationSkirt(model, sz.X, sz.Z, 14)
		for _, zOff in { -sz.Z * 0.44, sz.Z * 0.44 } do
			makeBox(
				model,
				"DividerGoldInlay",
				Vector3.new(sz.X - 2, 0.08, 0.75),
				CFrame.new(0, 2.03, zOff),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end
	end,

	NATIVE_YARD_ZONEB_SANDSTONE = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = TOYBOX_SANDSTONE_TOY
		applyToyBoxMaterial(primary, "ToyBoxSandstoneTile", Enum.Material.SmoothPlastic)
		addYardFoundationSkirt(model, sz.X, sz.Z, 14)
		for _, side in { -1, 1 } do
			makeBox(
				model,
				"ZoneBOuterCurb",
				Vector3.new(1.8, 0.5, sz.Z),
				CFrame.new(side * (sz.X * 0.5 - 0.9), 2.25, 0),
				TOYBOX_MARBLE,
				Enum.Material.SmoothPlastic,
				"cream",
				true
			)
		end
	end,

	NATIVE_YARD_APRON_PAD = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = TOYBOX_MARBLE
		applyToyBoxMaterial(primary, "ToyBoxCreamTile", Enum.Material.SmoothPlastic)
		addYardFoundationSkirt(model, sz.X, sz.Z, 14)
		for _, side in { -1, 1 } do
			makeBox(
				model,
				"ApronGoldCurb",
				Vector3.new(2.0, 0.45, sz.Z),
				CFrame.new(side * (sz.X * 0.5 - 1.0), 2.22, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end
	end,

	NATIVE_YARD_RED_CARPET = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = TOYBOX_CRIMSON
		applyToyBoxMaterial(primary, "ToyBoxCarpetWeave", Enum.Material.Fabric)
		for _, side in { -1, 1 } do
			makeBox(
				model,
				"CarpetGoldBorder",
				Vector3.new(1.5, 0.14, sz.Z),
				CFrame.new(side * (sz.X * 0.5 - 0.75), 0.07, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
			makeBox(
				model,
				"CarpetCrimsonTrim",
				Vector3.new(0.5, 0.12, sz.Z),
				CFrame.new(side * (sz.X * 0.5 - 2.1), 0.06, 0),
				Color3.fromHex("#991B1B"),
				Enum.Material.Fabric,
				"primary",
				true
			)
		end
	end,

	NATIVE_CASHOUT_LINE = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = TOYBOX_GOLD_TRIM
		primary.Material = Enum.Material.Metal
		local core = makeBox(
			model,
			"CashoutNeonCore",
			Vector3.new(sz.X - 2.4, 0.16, sz.Z - 1.6),
			CFrame.new(0, 0.08, 0),
			Color3.fromHex("#FEF08A"),
			Enum.Material.Neon,
			"glow",
			true
		)
		core.Transparency = 0.15
	end,

	NATIVE_YARD_TERRACE_T1 = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = TOYBOX_MARBLE
		applyToyBoxMaterial(primary, "ToyBoxCreamTile", Enum.Material.SmoothPlastic)
		makeBox(
			model,
			"TerraceRiser",
			Vector3.new(sz.X - 0.5, sz.Y * 0.72, sz.Z - 0.5),
			CFrame.new(0, sz.Y * 0.36, 0),
			TOYBOX_MARBLE_WARM,
			Enum.Material.SmoothPlastic,
			"foundation",
			true
		)
		makeBox(
			model,
			"TerraceGoldLip",
			Vector3.new(sz.X + 0.6, 0.48, sz.Z + 0.6),
			CFrame.new(0, sz.Y - 0.42, 0),
			TOYBOX_GOLD_TRIM,
			Enum.Material.Metal,
			"gold",
			true
		)
	end,

	NATIVE_YARD_TERRACE_T2 = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = TOYBOX_MARBLE
		applyToyBoxMaterial(primary, "ToyBoxCreamTile", Enum.Material.SmoothPlastic)
		makeBox(
			model,
			"TerraceRiser",
			Vector3.new(sz.X - 0.6, sz.Y * 0.85, sz.Z - 0.6),
			CFrame.new(0, sz.Y * 0.425, 0),
			TOYBOX_MARBLE_WARM,
			Enum.Material.SmoothPlastic,
			"foundation",
			true
		)
		makeBox(
			model,
			"TerraceGoldLip",
			Vector3.new(sz.X + 0.7, 0.48, sz.Z + 0.7),
			CFrame.new(0, sz.Y - 0.42, 0),
			TOYBOX_GOLD_TRIM,
			Enum.Material.Metal,
			"gold",
			true
		)
		for _, zOff in { -12, 0, 12 } do
			makeBox(
				model,
				"TerraceBayDivider",
				Vector3.new(sz.X - 1.2, 0.14, 0.6),
				CFrame.new(0, sz.Y + 0.04, zOff),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end
	end,

	NATIVE_YARD_TERRACE_T3 = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = TOYBOX_MARBLE
		applyToyBoxMaterial(primary, "ToyBoxCreamTile", Enum.Material.SmoothPlastic)
		makeBox(
			model,
			"TerraceRiser",
			Vector3.new(sz.X - 0.8, sz.Y * 0.90, sz.Z - 0.8),
			CFrame.new(0, sz.Y * 0.45, 0),
			TOYBOX_MARBLE_WARM,
			Enum.Material.SmoothPlastic,
			"foundation",
			true
		)
		makeBox(
			model,
			"TerraceGoldLip",
			Vector3.new(sz.X + 0.8, 0.48, sz.Z + 0.8),
			CFrame.new(0, sz.Y - 0.42, 0),
			TOYBOX_GOLD_TRIM,
			Enum.Material.Metal,
			"gold",
			true
		)
		makeBox(
			model,
			"TerraceGoldMidBelt",
			Vector3.new(sz.X + 0.4, 0.8, sz.Z + 0.4),
			CFrame.new(0, sz.Y * 0.52, 0),
			TOYBOX_GOLD_TRIM,
			Enum.Material.Metal,
			"gold",
			true
		)
	end,

	NATIVE_YARD_SKY_ISLAND = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		local r = sz.X * 0.5
		primary.Color = TOYBOX_MARBLE
		applyToyBoxMaterial(primary, "ToyBoxCreamTile", Enum.Material.SmoothPlastic)

		makeCyl(
			model,
			"SkyIslandGoldRim",
			r + 0.6,
			0.72,
			CFrame.new(0, sz.Y - 0.58, 0),
			TOYBOX_GOLD_TRIM,
			Enum.Material.Metal,
			"gold",
			true
		)
		makeCyl(
			model,
			"SkyIslandStoneCup",
			r - 2.4,
			3.2,
			CFrame.new(0, -1.6, 0),
			TOYBOX_STONE_LIGHT,
			Enum.Material.SmoothPlastic,
			"foundation_deep",
			true
		)
		for i = 1, 12 do
			local theta = (i / 12) * math.pi * 2
			makeBox(
				model,
				"SkyIslandKeystone_" .. tostring(i),
				Vector3.new(2.2, 0.85, 1.4),
				CFrame.new(math.cos(theta) * (r + 0.3), sz.Y - 0.56, math.sin(theta) * (r + 0.3))
					* CFrame.Angles(0, -theta + math.pi * 0.5, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end
		for i = 1, 8 do
			local theta = (i / 8) * math.pi * 2 + 0.2
			local puff = makeBall(
				model,
				"SkyIslandCloudPuff_" .. tostring(i),
				Vector3.new(10.5, 5.2, 10.5),
				CFrame.new(math.cos(theta) * (r * 0.68), -2.4, math.sin(theta) * (r * 0.68)),
				Color3.fromHex("#FFFFFF"),
				Enum.Material.SmoothPlastic,
				"cloud_puff",
				true
			)
			puff.CastShadow = false
		end
	end,

	NATIVE_YARD_RAINBOW_BRIDGE = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Transparency = 1
		local stripeColors = {
			Color3.fromHex("#EF4444"),
			Color3.fromHex("#F97316"),
			Color3.fromHex("#FACC15"),
			Color3.fromHex("#22C55E"),
			Color3.fromHex("#38BDF8"),
			Color3.fromHex("#A855F7"),
		}
		local plankW = sz.X / #stripeColors
		for i, col in stripeColors do
			local xPos = -sz.X * 0.5 + plankW * (i - 0.5)
			makeBox(
				model,
				"RainbowStripe_" .. tostring(i),
				Vector3.new(plankW - 0.05, sz.Y, sz.Z),
				CFrame.new(xPos, sz.Y * 0.5, 0),
				col,
				Enum.Material.SmoothPlastic,
				"primary",
				true
			)
		end
		for _, side in { -1, 1 } do
			makeBox(
				model,
				"RainbowGoldRail",
				Vector3.new(0.45, sz.Y + 0.35, sz.Z),
				CFrame.new(side * (sz.X * 0.5 + 0.2), sz.Y * 0.5 + 0.15, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end
	end,

	NATIVE_STEP_PAD_SM = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		entry: PlacementEntry
	)
		local col = parseColorHex(entry.color_hex, TOYBOX_SKY)
		primary.Transparency = 0.80
		primary.Material = Enum.Material.SmoothPlastic
		primary.CastShadow = false

		local rOuter = sz.X * 0.47
		local segs = 16
		local segW = (2 * math.pi * rOuter / segs) + 0.2
		for i = 1, segs do
			local theta = (i / segs) * math.pi * 2
			local cf = CFrame.new(math.cos(theta) * rOuter, 0.16, math.sin(theta) * rOuter)
				* CFrame.Angles(0, -theta + math.pi * 0.5, 0)
			local ring = makeBox(
				model,
				"StepNeonRing_" .. tostring(i),
				Vector3.new(segW, 0.28, 0.62),
				cf,
				col,
				Enum.Material.Neon,
				"glow",
				true
			)
			ring.CastShadow = false
			local inner = makeBox(
				model,
				"StepInnerBevel_" .. tostring(i),
				Vector3.new(segW * 0.88, 0.18, 0.26),
				CFrame.new(
					math.cos(theta) * (rOuter - 0.46),
					0.10,
					math.sin(theta) * (rOuter - 0.46)
				) * CFrame.Angles(0, -theta + math.pi * 0.5, 0),
				TOYBOX_CREAM,
				Enum.Material.SmoothPlastic,
				"cream",
				true
			)
			inner.CastShadow = false
		end
	end,

	NATIVE_W1_TRACK_NECK = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = Color3.fromHex("#EEF6FF")
		primary:SetAttribute("ToyBoxRole", "ground_surface")
		applyToyBoxMaterial(primary, "ToyBoxSnowStud", Enum.Material.SmoothPlastic)
		addW1GlacierUnderbelly(model, sz.X, sz.Z)
	end,

	NATIVE_W1_TRACK_SHOULDER_1 = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = Color3.fromHex("#E3F1FE")
		primary:SetAttribute("ToyBoxRole", "ground_surface")
		applyToyBoxMaterial(primary, "ToyBoxSnowStud", Enum.Material.SmoothPlastic)
		addW1GlacierUnderbelly(model, sz.X, sz.Z)
		local iceChannel = makeBox(
			model,
			"IceRinkChannel",
			Vector3.new(sz.X * 0.48, 0.12, sz.Z - 2),
			CFrame.new(0, 2.04, 0),
			Color3.fromHex("#9ED8FA"),
			Enum.Material.Ice,
			"ice_channel",
			true
		)
		iceChannel.Transparency = 0.18
	end,

	NATIVE_W1_TRACK_SHOULDER_2 = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = Color3.fromHex("#E3F1FE")
		primary:SetAttribute("ToyBoxRole", "ground_surface")
		applyToyBoxMaterial(primary, "ToyBoxSnowStud", Enum.Material.SmoothPlastic)
		addW1GlacierUnderbelly(model, sz.X, sz.Z)
		local iceChannel = makeBox(
			model,
			"IceRinkChannel",
			Vector3.new(sz.X * 0.48, 0.12, sz.Z - 2),
			CFrame.new(0, 2.04, 0),
			Color3.fromHex("#9ED8FA"),
			Enum.Material.Ice,
			"ice_channel",
			true
		)
		iceChannel.Transparency = 0.18
	end,

	NATIVE_W1_TRACK_BELLY = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = Color3.fromHex("#D4EBFE")
		primary:SetAttribute("ToyBoxRole", "ground_surface")
		applyToyBoxMaterial(primary, "ToyBoxSnowStud", Enum.Material.SmoothPlastic)
		addW1GlacierUnderbelly(model, sz.X, sz.Z)
		local iceChannel = makeBox(
			model,
			"IceRinkChannel",
			Vector3.new(sz.X * 0.48, 0.12, sz.Z - 2),
			CFrame.new(0, 2.04, 0),
			Color3.fromHex("#9ED8FA"),
			Enum.Material.Ice,
			"ice_channel",
			true
		)
		iceChannel.Transparency = 0.18
	end,

	NATIVE_W1_TRACK_ENDCAP = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = Color3.fromHex("#D4EBFE")
		primary:SetAttribute("ToyBoxRole", "ground_surface")
		applyToyBoxMaterial(primary, "ToyBoxSnowStud", Enum.Material.SmoothPlastic)
		addW1GlacierUnderbelly(model, sz.X, sz.Z)
	end,

	NATIVE_W1_RUNWAY_CARPET = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		_entry: PlacementEntry
	)
		primary.Color = Color3.fromHex("#E11D48")
		primary:SetAttribute("ToyBoxRole", "runway")
		applyToyBoxMaterial(primary, "ToyBoxCarpetWeave", Enum.Material.Fabric)
		for _, side in { -1, 1 } do
			makeBox(
				model,
				"RunwayGoldEdge",
				Vector3.new(1.2, 0.12, sz.Z),
				CFrame.new(side * (sz.X * 0.5 - 0.6), 0.06, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end
	end,

	NATIVE_W1_BOOST_SLOPE = function(
		model: Model,
		primary: BasePart,
		sz: Vector3,
		entry: PlacementEntry
	)
		local chevColor = parseColorHex(entry.color_hex, TOYBOX_SKY)
		primary.Transparency = 1
		primary.CastShadow = false

		for laneIdx, laneX in { -sz.X * 0.30, 0, sz.X * 0.30 } do
			local frame = makeBox(
				model,
				"BoostLaneFrame_" .. tostring(laneIdx),
				Vector3.new(16.0, 0.22, sz.Z - 4),
				CFrame.new(laneX, 0.11, 0),
				Color3.fromHex("#334155"),
				Enum.Material.SmoothPlastic,
				"boost_frame",
				true
			)
			frame.CastShadow = false
			makeBox(
				model,
				"BoostLaneGoldRim_" .. tostring(laneIdx),
				Vector3.new(16.8, 0.12, sz.Z - 3.2),
				CFrame.new(laneX, 0.06, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
			for cIdx = 1, 5 do
				local zPos = -sz.Z * 0.36 + (cIdx - 1) * (sz.Z * 0.18)
				for _, side in { -1, 1 } do
					local chev = makeBox(
						model,
						string.format("BoostChevron_%d_%d", laneIdx, cIdx),
						Vector3.new(6.2, 0.16, 1.8),
						CFrame.new(laneX + side * 2.1, 0.26, zPos)
							* CFrame.Angles(0, math.rad(-side * 36), 0),
						chevColor,
						Enum.Material.Neon,
						"boost_chevron",
						true
					)
					chev.CastShadow = false
				end
			end
		end
	end,
}

NATIVE_PART_BUILDERS.NATIVE_STEP_PAD_MD = NATIVE_PART_BUILDERS.NATIVE_STEP_PAD_SM
NATIVE_PART_BUILDERS.NATIVE_STEP_PAD_LG = NATIVE_PART_BUILDERS.NATIVE_STEP_PAD_SM

--[[
	Create a deterministic native Roblox Part (with Toy-Box architectural framing) wrapped in a bottom-center Model.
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
	part.Parent = model

	local nativeBuilder = NATIVE_PART_BUILDERS[entry.asset_id]
	if nativeBuilder then
		nativeBuilder(model, part, sizeVec, entry)
	elseif wantsStudVariant then
		applyStudVariantIfAvailable(part, studVariantName)
	end

	model.PrimaryPart = part
	finalizeModelBottomCenterPivot(model)

	applyInstanceProperties(model, entry, catalogEntry, studVariantName)
	return model
end

local function addStarCrown(parent: Instance, centerPos: Vector3, radius: number, color: Color3)
	makeBox(
		parent,
		"StarCrownA",
		Vector3.new(radius * 1.4, radius * 1.4, radius * 0.45),
		CFrame.new(centerPos) * CFrame.Angles(0, 0, math.rad(45)),
		color,
		Enum.Material.Neon,
		"gold",
		true
	)
	makeBox(
		parent,
		"StarCrownB",
		Vector3.new(radius * 1.4, radius * 1.4, radius * 0.45),
		CFrame.new(centerPos),
		color,
		Enum.Material.Neon,
		"gold",
		true
	)
end

local function buildOpenCanopyStall(
	model: Model,
	sz: Vector3,
	accentColor: Color3,
	trimColor: Color3,
	addCounterProps: ((Model, Vector3) -> ())?
)
	local sx = sz.X
	local sy = math.min(sz.Y, 12.6)
	local szD = sz.Z
	local px = sx * 0.43
	local pz = szD * 0.4
	local postH = sy - 2.2
	local postOffsets = {
		Vector3.new(-px, postH * 0.5, -pz),
		Vector3.new(px, postH * 0.5, -pz),
		Vector3.new(-px, postH * 0.5, pz),
		Vector3.new(px, postH * 0.5, pz),
	}
	for i, off in postOffsets do
		makeBox(
			model,
			"CanopyPillar_" .. tostring(i),
			Vector3.new(0.85, postH, 0.85),
			CFrame.new(off),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
	end

	-- Low open counter at rear half so front (-Z) remains welcoming and open
	makeBox(
		model,
		"StallCounter",
		Vector3.new(sx * 0.78, 2.4, szD * 0.36),
		CFrame.new(0, 1.2, szD * 0.16),
		TOYBOX_WOOD,
		nil,
		"wood"
	)
	makeBox(
		model,
		"CounterTop",
		Vector3.new(sx * 0.82, 0.35, szD * 0.4),
		CFrame.new(0, 2.55, szD * 0.16),
		TOYBOX_CREAM,
		nil,
		"cream"
	)

	-- Striped canopy awning roof (<= 12.6 studs high)
	local roofY = sy - 1.3
	local roofAnchor = makeBox(
		model,
		"CanopyRoofCore",
		Vector3.new(sx * 0.94, 1.3, szD * 0.92),
		CFrame.new(0, roofY, 0),
		TOYBOX_CREAM,
		nil,
		"cream"
	)
	local stripeCount = 5
	local stripeW = (sx * 0.96) / stripeCount
	for s = 1, stripeCount do
		local xPos = -sx * 0.48 + stripeW * (s - 0.5)
		local col = if s % 2 == 1 then accentColor else TOYBOX_CREAM
		local role = if s % 2 == 1 then "primary" else "cream"
		makeBox(
			model,
			"CanopyStripe_" .. tostring(s),
			Vector3.new(stripeW - 0.08, 0.55, szD * 0.96),
			CFrame.new(xPos, roofY + 0.75, 0),
			col,
			nil,
			role,
			true
		)
	end
	makeBox(
		model,
		"CanopyFrontTrim",
		Vector3.new(sx * 0.96, 0.65, 0.4),
		CFrame.new(0, roofY - 0.5, -szD * 0.47),
		trimColor,
		nil,
		"secondary",
		true
	)

	if addCounterProps then
		addCounterProps(model, Vector3.new(sx, sy, szD))
	end
	model.PrimaryPart = roofAnchor
end

local function buildOpenPushcart(
	model: Model,
	sz: Vector3,
	bodyColor: Color3,
	accentColor: Color3,
	addCargo: ((Model, Vector3) -> ())?
)
	local sx = sz.X
	local sy = math.min(sz.Y, 6.4)
	local szD = sz.Z
	local bedW = sx * 0.76
	local bedD = szD * 0.76
	local wheelR = 0.95

	local wheelOffsets = {
		Vector3.new(-bedW * 0.36, wheelR, -bedD * 0.44),
		Vector3.new(bedW * 0.36, wheelR, -bedD * 0.44),
		Vector3.new(-bedW * 0.36, wheelR, bedD * 0.44),
		Vector3.new(bedW * 0.36, wheelR, bedD * 0.44),
	}
	for i, wPos in wheelOffsets do
		local wheel = Instance.new("Part")
		wheel.Name = "CartWheel_" .. tostring(i)
		wheel.Shape = Enum.PartType.Cylinder
		wheel.Anchored = true
		wheel.Size = Vector3.new(0.45, wheelR * 2, wheelR * 2)
		wheel.CFrame = CFrame.new(wPos) * CFrame.Angles(0, math.rad(90), 0)
		wheel.Color = TOYBOX_DARK
		wheel.Material = Enum.Material.SmoothPlastic
		wheel:SetAttribute("ToyBoxRole", "dark")
		wheel.Parent = model
	end

	local bed = makeBox(
		model,
		"CartBed",
		Vector3.new(bedW, 1.5, bedD),
		CFrame.new(0, 2.0, 0),
		bodyColor,
		nil,
		"wood"
	)
	makeBox(
		model,
		"CartTrim",
		Vector3.new(bedW + 0.35, 0.35, bedD + 0.35),
		CFrame.new(0, 2.85, 0),
		accentColor,
		nil,
		"primary"
	)
	makeBox(
		model,
		"CartHandle",
		Vector3.new(0.45, 0.45, bedD * 0.68),
		CFrame.new(-bedW * 0.56, 3.05, 0),
		TOYBOX_CREAM,
		nil,
		"cream"
	)

	if addCargo then
		addCargo(model, Vector3.new(sx, sy, szD))
	end
	model.PrimaryPart = bed
end

local function buildCandiesOrPets(model: Model, assetId: string, sz: Vector3)
	if assetId == "PROP_W1_15_dopamine_candy_marker" then
		local core = makeBall(
			model,
			"CandyCore",
			Vector3.new(sz.X * 0.56, sz.Y * 0.56, sz.Z * 0.56),
			CFrame.new(0, sz.Y * 0.5, 0),
			TOYBOX_ROSE,
			nil,
			"primary",
			true
		)
		makeBox(
			model,
			"CandyStripe",
			Vector3.new(sz.X * 0.16, sz.Y * 0.6, sz.Z * 0.6),
			CFrame.new(0, sz.Y * 0.5, 0),
			TOYBOX_CREAM,
			nil,
			"cream",
			true
		)
		for _, side in { -1, 1 } do
			makeWedge(
				model,
				if side < 0 then "WrapperL" else "WrapperR",
				Vector3.new(sz.X * 0.25, sz.Y * 0.38, sz.Z * 0.32),
				CFrame.new(side * sz.X * 0.36, sz.Y * 0.5, 0)
					* CFrame.Angles(0, if side < 0 then math.rad(-90) else math.rad(90), 0),
				TOYBOX_GOLD,
				nil,
				"gold",
				true
			)
		end
		model.PrimaryPart = core
		return
	end

	-- PROP_W1_16_starter_pet_pedestal (0 Humanoids!)
	local base = makeCyl(
		model,
		"StarterDisc",
		sz.X * 0.46,
		0.45,
		CFrame.new(0, 0.25, 0),
		TOYBOX_SKY,
		Enum.Material.Neon,
		"glow",
		true
	)
	local body = makeBall(
		model,
		"MiniPetBody",
		Vector3.new(2.4, 2.2, 2.5),
		CFrame.new(0, 1.55, 0),
		TOYBOX_CREAM,
		nil,
		"cream",
		true
	)
	for _, side in { -1, 1 } do
		makeBox(
			model,
			if side < 0 then "EarL" else "EarR",
			Vector3.new(0.5, 1.1, 0.45),
			CFrame.new(side * 0.65, 2.9, 0.1) * CFrame.Angles(0, 0, side * math.rad(-14)),
			TOYBOX_PINK,
			nil,
			"secondary",
			true
		)
		makeBall(
			model,
			if side < 0 then "EyeL" else "EyeR",
			Vector3.new(0.35, 0.35, 0.35),
			CFrame.new(side * 0.48, 1.85, -1.1),
			TOYBOX_DARK,
			nil,
			"dark",
			true
		)
	end
	model.PrimaryPart = base or body
end

local PROP_FALLBACK_BUILDERS: { [string]: (Model, Vector3, Color3) -> () } = {
	PROP_HUB_01_candy_fountain = function(model: Model, sz: Vector3)
		local tier1 = makeCyl(
			model,
			"BasinTier1",
			sz.X * 0.48,
			2.4,
			CFrame.new(0, 1.2, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeCyl(
			model,
			"WaterTier1",
			sz.X * 0.42,
			0.45,
			CFrame.new(0, 2.35, 0),
			TOYBOX_SKY,
			Enum.Material.Neon,
			"glow",
			true
		)
		makeCyl(
			model,
			"BasinTier2",
			sz.X * 0.31,
			2.4,
			CFrame.new(0, 4.4, 0),
			TOYBOX_PINK,
			nil,
			"secondary"
		)
		makeCyl(
			model,
			"WaterTier2",
			sz.X * 0.25,
			0.45,
			CFrame.new(0, 5.55, 0),
			TOYBOX_SKY,
			Enum.Material.Neon,
			"glow",
			true
		)
		makeCyl(
			model,
			"CenterSpire",
			2.1,
			sz.Y * 0.72,
			CFrame.new(0, sz.Y * 0.44, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeCyl(model, "CandyCollar", 2.5, 1.1, CFrame.new(0, 7.6, 0), TOYBOX_ROSE, nil, "primary")
		addStarCrown(model, Vector3.new(0, sz.Y - 1.2, 0), 2.1, TOYBOX_GOLD)
		model.PrimaryPart = tier1
	end,

	PROP_HUB_02_limited_chest_stall = function(model: Model, sz: Vector3)
		buildOpenCanopyStall(model, sz, TOYBOX_PURPLE, TOYBOX_GOLD, function(m, s)
			makeBox(
				m,
				"ChestBody",
				Vector3.new(3.2, 1.8, 2.2),
				CFrame.new(0, 3.6, s.Z * 0.14),
				TOYBOX_PURPLE,
				nil,
				"primary"
			)
			makeBox(
				m,
				"ChestGoldBand",
				Vector3.new(3.4, 0.4, 2.35),
				CFrame.new(0, 4.1, s.Z * 0.14),
				TOYBOX_GOLD,
				nil,
				"gold"
			)
			makeBox(
				m,
				"ChestGem",
				Vector3.new(0.7, 0.7, 0.7),
				CFrame.new(0, 4.5, s.Z * 0.14 - 1.1) * CFrame.Angles(0, 0, math.rad(45)),
				TOYBOX_SKY,
				Enum.Material.Neon,
				"glow",
				true
			)
		end)
	end,

	PROP_HUB_03_lucky_wheel_stall = function(model: Model, sz: Vector3)
		buildOpenCanopyStall(model, sz, TOYBOX_SKY, TOYBOX_GOLD, function(m, s)
			local wheelCenter = Vector3.new(0, 5.6, s.Z * 0.22)
			local wheel = Instance.new("Part")
			wheel.Name = "LuckyWheelDisc"
			wheel.Shape = Enum.PartType.Cylinder
			wheel.Anchored = true
			wheel.Size = Vector3.new(0.7, 5.2, 5.2)
			wheel.CFrame = CFrame.new(wheelCenter) * CFrame.Angles(0, math.rad(90), 0)
			wheel.Color = TOYBOX_GOLD
			wheel.Material = Enum.Material.SmoothPlastic
			wheel:SetAttribute("ToyBoxRole", "gold")
			wheel.Parent = m

			local sectorColors = { TOYBOX_RED, TOYBOX_SKY, TOYBOX_MINT, TOYBOX_PURPLE }
			for idx, col in sectorColors do
				makeBox(
					m,
					"WheelSpoke_" .. tostring(idx),
					Vector3.new(0.55, 4.9, 0.9),
					CFrame.new(wheelCenter) * CFrame.Angles(0, 0, math.rad((idx - 1) * 45)),
					col,
					nil,
					"secondary",
					true
				)
			end
			makeWedge(
				m,
				"WheelPointer",
				Vector3.new(0.8, 1.1, 0.8),
				CFrame.new(wheelCenter + Vector3.new(0, 2.9, -0.35))
					* CFrame.Angles(math.rad(180), 0, 0),
				TOYBOX_RED,
				Enum.Material.Neon,
				"glow",
				true
			)
		end)
	end,

	PROP_HUB_04_passes_arcade_stall = function(model: Model, sz: Vector3)
		buildOpenCanopyStall(model, sz, TOYBOX_GOLD, TOYBOX_SKY, function(m, s)
			local passColors = { TOYBOX_SKY, TOYBOX_GOLD, TOYBOX_MINT, TOYBOX_PURPLE, TOYBOX_ROSE }
			for i, col in passColors do
				local xOff = -4.0 + (i - 1) * 2.0
				makeBox(
					m,
					"PassPlaque_" .. tostring(i),
					Vector3.new(1.5, 2.2, 0.35),
					CFrame.new(xOff, 4.1, s.Z * 0.18) * CFrame.Angles(math.rad(-14), 0, 0),
					col,
					nil,
					"secondary",
					true
				)
			end
		end)
	end,

	PROP_HUB_05_starter_49r_cart = function(model: Model, sz: Vector3)
		buildOpenPushcart(
			model,
			Vector3.new(sz.X, 6.2, sz.Z),
			TOYBOX_RED,
			TOYBOX_GOLD,
			function(m, s)
				makeBox(
					m,
					"GiftBoxL",
					Vector3.new(1.9, 1.6, 1.9),
					CFrame.new(-1.4, 3.8, 0),
					TOYBOX_GOLD,
					nil,
					"gold"
				)
				makeBox(
					m,
					"GiftBoxR",
					Vector3.new(1.8, 1.4, 1.8),
					CFrame.new(1.4, 3.7, 0.3),
					TOYBOX_SKY,
					nil,
					"secondary"
				)
				makeCyl(
					m,
					"UmbrellaPole",
					0.28,
					sz.Y - 3.0,
					CFrame.new(0, (sz.Y + 2.0) * 0.5, 0),
					TOYBOX_CREAM,
					nil,
					"cream"
				)
				makeCyl(
					m,
					"UmbrellaCap",
					sz.X * 0.44,
					1.3,
					CFrame.new(0, sz.Y - 0.8, 0),
					TOYBOX_RED,
					nil,
					"primary",
					true
				)
				makeCyl(
					m,
					"UmbrellaGoldRim",
					sz.X * 0.46,
					0.35,
					CFrame.new(0, sz.Y - 1.4, 0),
					TOYBOX_GOLD,
					nil,
					"gold",
					true
				)
				local _ = s
			end
		)
	end,

	PROP_HUB_06_party_cup_stall = function(model: Model, sz: Vector3)
		buildOpenCanopyStall(model, sz, TOYBOX_AMBER, TOYBOX_CREAM, function(m, s)
			local zPos = s.Z * 0.16
			makeCyl(m, "ChaliceBase", 1.4, 0.6, CFrame.new(0, 3.0, zPos), TOYBOX_GOLD, nil, "gold")
			makeCyl(m, "ChaliceStem", 0.5, 1.6, CFrame.new(0, 4.1, zPos), TOYBOX_GOLD, nil, "gold")
			makeCyl(
				m,
				"ChaliceBowl",
				1.8,
				2.0,
				CFrame.new(0, 5.8, zPos),
				TOYBOX_GOLD,
				Enum.Material.Neon,
				"gold",
				true
			)
		end)
	end,

	PROP_HUB_07_campfire_hearth = function(model: Model, sz: Vector3)
		local ringBase = makeCyl(
			model,
			"HearthPad",
			sz.X * 0.45,
			0.55,
			CFrame.new(0, 0.28, 0),
			TOYBOX_STONE,
			nil,
			"cream"
		)
		for i = 1, 8 do
			local ang = math.rad((i - 1) * 45)
			makeBox(
				model,
				"Stone_" .. tostring(i),
				Vector3.new(2.1, 1.2, 1.8),
				CFrame.new(math.cos(ang) * 3.9, 0.9, math.sin(ang) * 3.9)
					* CFrame.Angles(0, -ang, 0),
				TOYBOX_STONE,
				nil,
				"cream"
			)
		end
		for i = 1, 3 do
			makeBox(
				model,
				"FireLog_" .. tostring(i),
				Vector3.new(5.2, 0.9, 0.9),
				CFrame.new(0, 1.1, 0) * CFrame.Angles(0, math.rad(i * 60), math.rad(12)),
				TOYBOX_WOOD_DARK,
				nil,
				"wood"
			)
		end
		makeWedge(
			model,
			"FlameOuter",
			Vector3.new(2.8, 4.2, 2.8),
			CFrame.new(0, 3.4, 0),
			TOYBOX_AMBER,
			Enum.Material.Neon,
			"glow",
			true
		)
		makeWedge(
			model,
			"FlameInner",
			Vector3.new(1.7, 3.1, 1.7),
			CFrame.new(0, 3.0, 0) * CFrame.Angles(0, math.rad(90), 0),
			TOYBOX_GOLD,
			Enum.Material.Neon,
			"gold",
			true
		)
		model.PrimaryPart = ringBase
	end,

	PROP_HUB_08_top3_podium_stall = function(model: Model, sz: Vector3)
		buildOpenCanopyStall(model, sz, TOYBOX_SKY, TOYBOX_GOLD, function(m, s)
			local zPos = s.Z * 0.14
			makeBox(
				m,
				"Podium_1",
				Vector3.new(2.8, 2.4, 2.4),
				CFrame.new(0, 3.9, zPos),
				TOYBOX_GOLD,
				nil,
				"gold"
			)
			makeBox(
				m,
				"Podium_2",
				Vector3.new(2.4, 1.7, 2.2),
				CFrame.new(-2.8, 3.55, zPos),
				TOYBOX_STONE,
				nil,
				"cream"
			)
			makeBox(
				m,
				"Podium_3",
				Vector3.new(2.4, 1.2, 2.2),
				CFrame.new(2.8, 3.3, zPos),
				TOYBOX_WOOD,
				nil,
				"wood"
			)
		end)
	end,

	PROP_HUB_11_egg_red_button = function(model: Model, sz: Vector3)
		local ped = makeCyl(
			model,
			"PedestalBase",
			sz.X * 0.45,
			sz.Y * 0.58,
			CFrame.new(0, sz.Y * 0.29, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeCyl(
			model,
			"HazardRing",
			sz.X * 0.47,
			0.75,
			CFrame.new(0, sz.Y * 0.56, 0),
			TOYBOX_GOLD,
			nil,
			"gold"
		)
		makeBall(
			model,
			"RedButtonDome",
			Vector3.new(sz.X * 0.58, sz.Y * 0.48, sz.Z * 0.58),
			CFrame.new(0, sz.Y * 0.68, 0),
			TOYBOX_RED,
			Enum.Material.Neon,
			"glow"
		)
		model.PrimaryPart = ped
	end,

	PROP_HUB_12_egg_dj_yeti = function(model: Model, sz: Vector3)
		local booth = makeBox(
			model,
			"DJBoothCounter",
			Vector3.new(sz.X * 0.88, 3.6, sz.Z * 0.45),
			CFrame.new(0, 1.8, -sz.Z * 0.18),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeBox(
			model,
			"BoothNeonTrim",
			Vector3.new(sz.X * 0.9, 0.55, sz.Z * 0.48),
			CFrame.new(0, 3.4, -sz.Z * 0.18),
			TOYBOX_SKY,
			Enum.Material.Neon,
			"glow"
		)
		for _, side in { -1, 1 } do
			makeCyl(
				model,
				if side < 0 then "TurntableL" else "TurntableR",
				1.7,
				0.35,
				CFrame.new(side * 3.0, 3.85, -sz.Z * 0.18),
				TOYBOX_DARK,
				nil,
				"dark",
				true
			)
			makeBox(
				model,
				if side < 0 then "SpeakerL" else "SpeakerR",
				Vector3.new(2.8, 6.2, 2.8),
				CFrame.new(side * 6.0, 3.1, 0.5),
				TOYBOX_DARK,
				nil,
				"dark"
			)
		end
		-- Cute 0-Humanoid Yeti DJ sculpture behind decks
		makeBox(
			model,
			"YetiTorso",
			Vector3.new(4.2, 4.2, 3.0),
			CFrame.new(0, 5.2, 2.2),
			TOYBOX_ICE_LIGHT,
			nil,
			"cream"
		)
		makeBox(
			model,
			"YetiHead",
			Vector3.new(3.2, 2.8, 2.8),
			CFrame.new(0, 8.2, 2.2),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeBox(
			model,
			"YetiShades",
			Vector3.new(2.9, 0.9, 0.45),
			CFrame.new(0, 8.4, 0.75),
			TOYBOX_DARK,
			nil,
			"dark",
			true
		)
		model.PrimaryPart = booth
	end,

	PROP_HUB_13_egg_dev_bench = function(model: Model, sz: Vector3)
		local seat = makeBox(
			model,
			"BenchSeat",
			Vector3.new(sz.X * 0.88, 0.7, sz.Z * 0.45),
			CFrame.new(0, 2.1, 0),
			TOYBOX_WOOD,
			nil,
			"wood"
		)
		makeBox(
			model,
			"BenchBack",
			Vector3.new(sz.X * 0.88, 2.4, 0.65),
			CFrame.new(0, 3.5, sz.Z * 0.22) * CFrame.Angles(math.rad(-10), 0, 0),
			TOYBOX_WOOD,
			nil,
			"wood"
		)
		for _, side in { -1, 1 } do
			makeBox(
				model,
				if side < 0 then "LegL" else "LegR",
				Vector3.new(0.8, 2.0, sz.Z * 0.48),
				CFrame.new(side * (sz.X * 0.38), 1.0, 0),
				TOYBOX_DARK,
				nil,
				"dark"
			)
		end
		makeBox(
			model,
			"DevLaptopBase",
			Vector3.new(2.0, 0.2, 1.5),
			CFrame.new(-1.8, 2.55, -0.2),
			TOYBOX_STONE,
			nil,
			"cream",
			true
		)
		makeBox(
			model,
			"DevLaptopScreen",
			Vector3.new(2.0, 1.4, 0.18),
			CFrame.new(-1.8, 3.2, 0.5) * CFrame.Angles(math.rad(-15), 0, 0),
			TOYBOX_SKY,
			Enum.Material.Neon,
			"glow",
			true
		)
		makeCyl(
			model,
			"CoffeeMug",
			0.45,
			0.75,
			CFrame.new(2.2, 2.82, -0.2),
			TOYBOX_RED,
			nil,
			"primary",
			true
		)
		model.PrimaryPart = seat
	end,

	PROP_BOSS_01_countdown_arch = function(model: Model, sz: Vector3)
		local spanHalf = sz.X * 0.40
		local pillarH = math.max(8, sz.Y - 8.5)
		for _, side in { -1, 1 } do
			local px = side * spanHalf
			makeBox(
				model,
				if side < 0 then "PillarPlinthL" else "PillarPlinthR",
				Vector3.new(5.8, 2.2, 5.8),
				CFrame.new(px, 1.1, 0),
				TOYBOX_MARBLE_WARM,
				nil,
				"marble_terrace"
			)
			makeBox(
				model,
				if side < 0 then "PillarPlinthGoldL" else "PillarPlinthGoldR",
				Vector3.new(6.2, 0.65, 6.2),
				CFrame.new(px, 2.35, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
			makeBox(
				model,
				if side < 0 then "PillarL" else "PillarR",
				Vector3.new(4.2, pillarH, 4.2),
				CFrame.new(px, 2.2 + pillarH * 0.5, 0),
				TOYBOX_MARBLE,
				nil,
				"cream"
			)
			makeBox(
				model,
				if side < 0 then "PillarCapL" else "PillarCapR",
				Vector3.new(5.4, 1.4, 5.4),
				CFrame.new(px, 2.2 + pillarH + 0.7, 0),
				TOYBOX_GOLD_TRIM,
				Enum.Material.Metal,
				"gold",
				true
			)
		end

		local archBaseY = 2.2 + pillarH + 0.6
		local archRadius = spanHalf
		local segAngles = { -68, -36, 0, 36, 68 }
		local archCenter = nil
		for idx, deg in segAngles do
			local rad = math.rad(deg)
			local sx = math.sin(rad) * archRadius
			local sy = archBaseY + math.cos(rad) * 5.2
			local segW = archRadius * 0.58
			local seg = makeBox(
				model,
				if idx == 3 then "CountdownMarquee" else "ArchSegment_" .. tostring(idx),
				Vector3.new(segW, 3.6, sz.Z * 0.76),
				CFrame.new(sx, sy, 0) * CFrame.Angles(0, 0, -rad * 0.65),
				if idx == 3 then TOYBOX_GOLD else TOYBOX_CREAM,
				if idx == 3 then Enum.Material.Metal else Enum.Material.SmoothPlastic,
				if idx == 3 then "gold" else "cream"
			)
			if idx == 3 then
				archCenter = seg
			end
			makeBox(
				model,
				"ArchInnerNeon_" .. tostring(idx),
				Vector3.new(segW * 0.92, 0.75, sz.Z * 0.80),
				CFrame.new(sx, sy - 1.5, 0) * CFrame.Angles(0, 0, -rad * 0.65),
				TOYBOX_SKY,
				Enum.Material.Neon,
				"glow",
				true
			)
		end

		addStarCrown(model, Vector3.new(0, archBaseY + 7.4, 0), 2.5, TOYBOX_GOLD)
		if archCenter then
			model.PrimaryPart = archCenter
		end
	end,

	PROP_BOSS_02_bridge_rail = function(model: Model, sz: Vector3)
		local rail = makeBox(
			model,
			"TopRail",
			Vector3.new(sz.X * 0.65, 0.55, sz.Z),
			CFrame.new(0, sz.Y - 0.35, 0),
			TOYBOX_WOOD,
			nil,
			"wood"
		)
		makeBox(
			model,
			"MidRail",
			Vector3.new(sz.X * 0.5, 0.4, sz.Z),
			CFrame.new(0, sz.Y * 0.5, 0),
			TOYBOX_WOOD_DARK,
			nil,
			"wood"
		)
		for _, zPos in { -sz.Z * 0.42, 0, sz.Z * 0.42 } do
			makeBox(
				model,
				"RailPost",
				Vector3.new(0.85, sz.Y, 0.85),
				CFrame.new(0, sz.Y * 0.5, zPos),
				TOYBOX_WOOD,
				nil,
				"wood"
			)
		end
		model.PrimaryPart = rail
	end,

	PROP_BOSS_03_candy_ice_dragon = function(model: Model, sz: Vector3)
		local torso = makeBox(
			model,
			"DragonTorso",
			Vector3.new(20, 26, 24),
			CFrame.new(0, 20, 4) * CFrame.Angles(math.rad(16), 0, 0),
			TOYBOX_SKY,
			nil,
			"primary"
		)
		makeBox(
			model,
			"DragonBelly",
			Vector3.new(14, 22, 6),
			CFrame.new(0, 19, -7) * CFrame.Angles(math.rad(16), 0, 0),
			TOYBOX_ICE_LIGHT,
			nil,
			"cream"
		)
		for _, side in { -1, 1 } do
			makeBox(
				model,
				if side < 0 then "LegL" else "LegR",
				Vector3.new(8, 16, 12),
				CFrame.new(side * 12, 8, 2),
				TOYBOX_SKY,
				nil,
				"primary"
			)
			makeBox(
				model,
				if side < 0 then "WingL" else "WingR",
				Vector3.new(18, 28, 3.5),
				CFrame.new(side * 18, 36, 10)
					* CFrame.Angles(0, side * math.rad(18), side * math.rad(-26)),
				TOYBOX_ICE,
				Enum.Material.Neon,
				"glow",
				true
			)
		end
		makeBox(
			model,
			"DragonTail",
			Vector3.new(9, 10, 22),
			CFrame.new(0, 8, 18) * CFrame.Angles(math.rad(-14), 0, 0),
			TOYBOX_SKY,
			nil,
			"primary"
		)
		makeBox(
			model,
			"DragonNeck",
			Vector3.new(11, 24, 12),
			CFrame.new(0, 42, -2) * CFrame.Angles(math.rad(-12), 0, 0),
			TOYBOX_SKY,
			nil,
			"primary"
		)
		makeBox(
			model,
			"DragonHead",
			Vector3.new(15, 13, 18),
			CFrame.new(0, 58, -8),
			TOYBOX_ICE,
			nil,
			"primary"
		)
		makeBox(
			model,
			"DragonSnout",
			Vector3.new(11, 8, 10),
			CFrame.new(0, 56, -19),
			TOYBOX_ICE_LIGHT,
			nil,
			"cream"
		)
		for _, side in { -1, 1 } do
			makeWedge(
				model,
				if side < 0 then "HornL" else "HornR",
				Vector3.new(3.5, 14, 5),
				CFrame.new(side * 6, 69, -4) * CFrame.Angles(math.rad(-20), 0, side * math.rad(-15)),
				TOYBOX_PINK,
				nil,
				"secondary",
				true
			)
			makeBox(
				model,
				if side < 0 then "EyeL" else "EyeR",
				Vector3.new(2.8, 2.2, 1.5),
				CFrame.new(side * 5.2, 60, -17.2),
				TOYBOX_GOLD,
				Enum.Material.Neon,
				"gold",
				true
			)
		end
		local _ = sz
		model.PrimaryPart = torso
	end,

	PROP_BOSS_04_ice_crystal_cluster = function(model: Model, sz: Vector3)
		local main = makeBox(
			model,
			"CrystalCenter",
			Vector3.new(3.8, sz.Y, 3.8),
			CFrame.new(0, sz.Y * 0.5, 0) * CFrame.Angles(math.rad(6), math.rad(15), math.rad(-5)),
			TOYBOX_SKY,
			Enum.Material.Neon,
			"glow"
		)
		local spires = {
			{ x = -2.6, z = 1.4, h = sz.Y * 0.68, rx = 14, rz = 18 },
			{ x = 2.7, z = -1.2, h = sz.Y * 0.74, rx = -12, rz = -16 },
			{ x = 1.5, z = 2.5, h = sz.Y * 0.52, rx = -18, rz = 10 },
			{ x = -1.8, z = -2.2, h = sz.Y * 0.58, rx = 16, rz = -12 },
		}
		for i, sp in spires do
			makeBox(
				model,
				"CrystalSpire_" .. tostring(i),
				Vector3.new(2.4, sp.h, 2.4),
				CFrame.new(sp.x, sp.h * 0.46, sp.z)
					* CFrame.Angles(math.rad(sp.rx), 0, math.rad(sp.rz)),
				TOYBOX_ICE,
				nil,
				"primary"
			)
		end
		model.PrimaryPart = main
	end,

	PROP_YARD_01_pet_pedestal = function(model: Model, sz: Vector3)
		local base = makeCyl(
			model,
			"PedestalDisc",
			sz.X * 0.48,
			sz.Y * 0.68,
			CFrame.new(0, sz.Y * 0.34, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeCyl(
			model,
			"GoldRimPlate",
			sz.X * 0.38,
			sz.Y * 0.32,
			CFrame.new(0, sz.Y * 0.84, 0),
			TOYBOX_GOLD,
			nil,
			"gold"
		)
		model.PrimaryPart = base
	end,

	PROP_YARD_02_titan_altar_pedestal = function(model: Model, sz: Vector3)
		local tier1 = makeCyl(
			model,
			"ShrineStep1",
			sz.X * 0.48,
			1.6,
			CFrame.new(0, 0.8, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeCyl(
			model,
			"ShrineStep2",
			sz.X * 0.36,
			1.6,
			CFrame.new(0, 2.4, 0),
			TOYBOX_GOLD,
			nil,
			"gold"
		)
		makeBox(
			model,
			"ShrineCrystal",
			Vector3.new(2.6, 2.6, 2.6),
			CFrame.new(0, 4.4, 0) * CFrame.Angles(math.rad(45), math.rad(45), 0),
			TOYBOX_SKY,
			Enum.Material.Neon,
			"glow",
			true
		)
		model.PrimaryPart = tier1
	end,

	PROP_YARD_03_universal_wish_tree = function(model: Model, sz: Vector3)
		local trunk = makeCyl(
			model,
			"WishTreeTrunk",
			1.8,
			sz.Y * 0.56,
			CFrame.new(0, sz.Y * 0.28, 0),
			TOYBOX_WOOD_DARK,
			nil,
			"wood"
		)
		makeBall(
			model,
			"WishCrownMain",
			Vector3.new(sz.X * 0.86, 8.2, sz.Z * 0.86),
			CFrame.new(0, sz.Y * 0.66, 0),
			TOYBOX_GOLD,
			nil,
			"gold",
			true
		)
		makeBall(
			model,
			"WishCrownTop",
			Vector3.new(sz.X * 0.58, 6.0, sz.Z * 0.58),
			CFrame.new(0, sz.Y * 0.84, 0),
			TOYBOX_AMBER,
			nil,
			"secondary",
			true
		)
		for i = 1, 4 do
			local ang = math.rad((i - 1) * 90 + 45)
			makeBall(
				model,
				"WishLantern_" .. tostring(i),
				Vector3.new(1.3, 1.5, 1.3),
				CFrame.new(math.cos(ang) * 4.5, sz.Y * 0.52, math.sin(ang) * 4.5),
				TOYBOX_CREAM,
				Enum.Material.Neon,
				"glow",
				true
			)
		end
		model.PrimaryPart = trunk
	end,

	PROP_YARD_04_aurora_pillar = function(model: Model, sz: Vector3)
		local shaft = makeCyl(
			model,
			"PillarShaft",
			sz.X * 0.36,
			sz.Y * 0.82,
			CFrame.new(0, sz.Y * 0.42, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeBox(
			model,
			"PillarBase",
			Vector3.new(sz.X * 0.92, 3.0, sz.Z * 0.92),
			CFrame.new(0, 1.5, 0),
			TOYBOX_GOLD,
			nil,
			"gold"
		)
		makeBox(
			model,
			"PillarCapital",
			Vector3.new(sz.X * 0.92, 2.8, sz.Z * 0.92),
			CFrame.new(0, sz.Y * 0.84, 0),
			TOYBOX_GOLD,
			nil,
			"gold"
		)
		makeBox(
			model,
			"AuroraCrystal",
			Vector3.new(3.2, 6.2, 3.2),
			CFrame.new(0, sz.Y - 3.6, 0) * CFrame.Angles(0, math.rad(45), 0),
			TOYBOX_SKY,
			Enum.Material.Neon,
			"glow",
			true
		)
		model.PrimaryPart = shaft
	end,

	PROP_YARD_05_terrace_railing = function(model: Model, sz: Vector3)
		local topRail = makeBox(
			model,
			"TerraceTopRail",
			Vector3.new(sz.X * 0.65, 0.55, sz.Z),
			CFrame.new(0, sz.Y - 0.5, 0),
			TOYBOX_GOLD,
			nil,
			"gold"
		)
		makeBox(
			model,
			"TerraceBottomRail",
			Vector3.new(sz.X * 0.6, 0.45, sz.Z),
			CFrame.new(0, 0.7, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		for _, zPos in { -sz.Z * 0.42, 0, sz.Z * 0.42 } do
			makeBox(
				model,
				"BalusterPost",
				Vector3.new(0.85, sz.Y - 0.4, 0.85),
				CFrame.new(0, (sz.Y - 0.4) * 0.5, zPos),
				TOYBOX_CREAM,
				nil,
				"cream"
			)
		end
		model.PrimaryPart = topRail
	end,

	PROP_YARD_06_divider_lamp_post = function(model: Model, sz: Vector3)
		local pole = makeCyl(
			model,
			"LampPole",
			0.45,
			sz.Y * 0.75,
			CFrame.new(0, sz.Y * 0.38, 0),
			TOYBOX_GOLD,
			nil,
			"gold"
		)
		makeBox(
			model,
			"LampBase",
			Vector3.new(sz.X * 0.78, 1.1, sz.Z * 0.78),
			CFrame.new(0, 0.55, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeBox(
			model,
			"LampGlobe",
			Vector3.new(1.6, 1.8, 1.6),
			CFrame.new(0, sz.Y - 1.2, 0),
			TOYBOX_GOLD,
			Enum.Material.Neon,
			"glow",
			true
		)
		model.PrimaryPart = pole
	end,

	PROP_YARD_07_divider_low_curb = function(model: Model, sz: Vector3)
		local curb = makeBox(
			model,
			"CurbBody",
			Vector3.new(sz.X, sz.Y * 0.75, sz.Z * 0.88),
			CFrame.new(0, sz.Y * 0.375, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeBox(
			model,
			"CurbGoldCap",
			Vector3.new(sz.X * 0.98, sz.Y * 0.25, sz.Z * 0.94),
			CFrame.new(0, sz.Y * 0.875, 0),
			TOYBOX_GOLD,
			nil,
			"gold"
		)
		model.PrimaryPart = curb
	end,

	PROP_YARD_08_cart_snowball_upgrade = function(model: Model, sz: Vector3)
		buildOpenPushcart(model, sz, TOYBOX_WOOD, TOYBOX_SKY, function(m)
			makeBall(
				m,
				"SnowballDemoL",
				Vector3.new(2.1, 2.1, 2.1),
				CFrame.new(-1.3, 3.9, 0),
				TOYBOX_CREAM,
				nil,
				"cream"
			)
			makeBall(
				m,
				"SnowballDemoR",
				Vector3.new(2.7, 2.7, 2.7),
				CFrame.new(1.3, 4.2, 0),
				TOYBOX_ICE_LIGHT,
				nil,
				"cream"
			)
			makeBox(
				m,
				"UpgradeArrow",
				Vector3.new(1.1, 1.6, 0.35),
				CFrame.new(0, 5.1, -0.8),
				TOYBOX_SKY,
				Enum.Material.Neon,
				"glow",
				true
			)
		end)
	end,

	PROP_YARD_09_cart_49r_potions = function(model: Model, sz: Vector3)
		buildOpenPushcart(model, sz, TOYBOX_RED, TOYBOX_GOLD, function(m)
			local potionCols = { TOYBOX_SKY, TOYBOX_PURPLE, TOYBOX_GOLD }
			for i, col in potionCols do
				makeCyl(
					m,
					"Potion_" .. tostring(i),
					0.65,
					1.9,
					CFrame.new(-1.8 + (i - 1) * 1.8, 3.9, 0),
					col,
					Enum.Material.Neon,
					"glow",
					true
				)
			end
			makeBox(
				m,
				"StarterCrate",
				Vector3.new(2.2, 1.6, 1.8),
				CFrame.new(0, 3.8, 1.3),
				TOYBOX_RED,
				nil,
				"primary"
			)
		end)
	end,

	PROP_YARD_10_cart_bluegreen_crates = function(model: Model, sz: Vector3)
		buildOpenPushcart(model, sz, TOYBOX_WOOD, TOYBOX_GREEN, function(m)
			makeBox(
				m,
				"BlueCrate",
				Vector3.new(2.4, 2.1, 2.4),
				CFrame.new(-1.4, 4.0, 0),
				TOYBOX_SKY,
				nil,
				"secondary"
			)
			makeBox(
				m,
				"GreenCrate",
				Vector3.new(2.4, 2.3, 2.4),
				CFrame.new(1.4, 4.1, 0),
				TOYBOX_GREEN,
				nil,
				"primary"
			)
			makeBox(
				m,
				"GoldClasp",
				Vector3.new(0.6, 0.6, 0.3),
				CFrame.new(1.4, 4.2, -1.25),
				TOYBOX_GOLD,
				nil,
				"gold",
				true
			)
		end)
	end,

	PROP_YARD_11_signpost_worlds = function(model: Model, sz: Vector3)
		local post = makeCyl(
			model,
			"WorldSignPost",
			0.55,
			sz.Y * 0.9,
			CFrame.new(0, sz.Y * 0.45, 0),
			TOYBOX_WOOD,
			nil,
			"wood"
		)
		local boardColors = { TOYBOX_SKY, TOYBOX_MINT, TOYBOX_PURPLE, TOYBOX_GOLD }
		for i, col in boardColors do
			makeBox(
				model,
				"WorldArrow_" .. tostring(i),
				Vector3.new(4.8, 0.9, 0.45),
				CFrame.new(0, 2.4 + (i - 1) * 0.95, 0)
					* CFrame.Angles(0, math.rad((i - 2.5) * 24), 0),
				col,
				nil,
				"secondary"
			)
		end
		makeBall(
			model,
			"PostFinial",
			Vector3.new(1.2, 1.2, 1.2),
			CFrame.new(0, sz.Y - 0.5, 0),
			TOYBOX_GOLD,
			nil,
			"gold",
			true
		)
		model.PrimaryPart = post
	end,

	PROP_YARD_12_cart_cashout_gold = function(model: Model, sz: Vector3)
		buildOpenPushcart(model, sz, TOYBOX_GOLD, TOYBOX_AMBER, function(m)
			for i = 1, 3 do
				makeCyl(
					m,
					"CoinStack_" .. tostring(i),
					0.9,
					1.3 + i * 0.4,
					CFrame.new(-2.0 + (i - 1) * 2.0, 3.8 + i * 0.2, 0),
					TOYBOX_GOLD,
					Enum.Material.Neon,
					"gold",
					true
				)
			end
		end)
	end,

	PROP_YARD_13_cart_treadmill_train = function(model: Model, sz: Vector3)
		buildOpenPushcart(model, sz, TOYBOX_WOOD, TOYBOX_SKY, function(m)
			makeBox(
				m,
				"TreadmillDeck",
				Vector3.new(4.2, 0.55, 2.6),
				CFrame.new(0, 3.3, 0),
				TOYBOX_DARK,
				nil,
				"dark"
			)
			makeBox(
				m,
				"TreadmillConsole",
				Vector3.new(3.0, 2.1, 0.5),
				CFrame.new(0, 4.5, -1.0),
				TOYBOX_SKY,
				nil,
				"primary"
			)
			makeCyl(
				m,
				"DumbbellBar",
				0.25,
				2.2,
				CFrame.new(2.0, 3.6, 1.2),
				TOYBOX_GOLD,
				nil,
				"gold",
				true
			)
		end)
	end,

	PROP_YARD_14_easel_vip_passes = function(model: Model, sz: Vector3)
		local board = makeBox(
			model,
			"VIPEaselBoard",
			Vector3.new(sz.X * 0.72, 3.6, 0.55),
			CFrame.new(0, 3.9, 0) * CFrame.Angles(math.rad(-12), 0, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeBox(
			model,
			"VIPGoldFrame",
			Vector3.new(sz.X * 0.76, 3.9, 0.35),
			CFrame.new(0, 3.9, 0.12) * CFrame.Angles(math.rad(-12), 0, 0),
			TOYBOX_GOLD,
			nil,
			"gold",
			true
		)
		for _, side in { -1, 1 } do
			makeBox(
				model,
				if side < 0 then "EaselLegL" else "EaselLegR",
				Vector3.new(0.55, 5.4, 0.55),
				CFrame.new(side * 2.2, 2.6, 0.4)
					* CFrame.Angles(math.rad(-10), 0, side * math.rad(8)),
				TOYBOX_WOOD,
				nil,
				"wood"
			)
		end
		addStarCrown(model, Vector3.new(0, sz.Y - 0.6, -0.35), 0.75, TOYBOX_GOLD)
		model.PrimaryPart = board
	end,

	PROP_YARD_16_universal_star_start_arch = function(model: Model, sz: Vector3)
		-- 88+ stud clear opening: pillars centered at +-49.5 (width 9 => 90 studs inner clearance)
		local pillarW = 9.0
		local pillarH = sz.Y - 12.0
		local pillarX = (sz.X - pillarW) * 0.5
		for _, side in { -1, 1 } do
			local xPos = side * pillarX
			makeBox(
				model,
				if side < 0 then "ArchBaseL" else "ArchBaseR",
				Vector3.new(pillarW + 2.0, 5.0, sz.Z),
				CFrame.new(xPos, 2.5, 0),
				TOYBOX_GOLD,
				nil,
				"gold",
				true
			)
			makeBox(
				model,
				if side < 0 then "ArchPillarL" else "ArchPillarR",
				Vector3.new(pillarW, pillarH, sz.Z * 0.82),
				CFrame.new(xPos, pillarH * 0.5, 0),
				TOYBOX_CREAM,
				nil,
				"cream",
				true
			)
			makeBox(
				model,
				if side < 0 then "ArchCapL" else "ArchCapR",
				Vector3.new(pillarW + 2.0, 4.0, sz.Z),
				CFrame.new(xPos, pillarH - 2.0, 0),
				TOYBOX_GOLD,
				nil,
				"gold",
				true
			)
		end

		local signBeam = makeBox(
			model,
			"UniversalStartArchSignboard",
			Vector3.new(sz.X - 4.0, 14.0, sz.Z * 0.68),
			CFrame.new(0, sz.Y - 13.0, 0),
			TOYBOX_CREAM,
			nil,
			"cream",
			true
		)
		makeBox(
			model,
			"ArchGoldTrimTop",
			Vector3.new(sz.X - 2.0, 2.2, sz.Z * 0.76),
			CFrame.new(0, sz.Y - 5.5, 0),
			TOYBOX_GOLD,
			nil,
			"gold",
			true
		)
		makeBox(
			model,
			"ArchGoldTrimBottom",
			Vector3.new(sz.X - 2.0, 2.2, sz.Z * 0.76),
			CFrame.new(0, sz.Y - 20.5, 0),
			TOYBOX_GOLD,
			nil,
			"gold",
			true
		)
		addStarCrown(model, Vector3.new(0, sz.Y - 2.5, 0), 5.5, TOYBOX_GOLD)
		model.PrimaryPart = signBeam
	end,

	PROP_W1_01_candy_cane_mid_arch = function(model: Model, sz: Vector3)
		local pillarW = 7.0
		local pillarH = sz.Y - 8.0
		local pillarX = (sz.X - pillarW) * 0.5
		for _, side in { -1, 1 } do
			for seg = 1, 4 do
				local segH = pillarH / 4
				local isRed = seg % 2 == 1
				makeBox(
					model,
					string.format("CandyPillar_%s_%d", if side < 0 then "L" else "R", seg),
					Vector3.new(pillarW, segH, sz.Z * 0.8),
					CFrame.new(side * pillarX, segH * (seg - 0.5), 0),
					if isRed then TOYBOX_RED else TOYBOX_CREAM,
					nil,
					if isRed then "primary" else "cream",
					true
				)
			end
		end
		local beam = makeBox(
			model,
			"MidArchBeam",
			Vector3.new(sz.X - 4.0, 7.5, sz.Z * 0.78),
			CFrame.new(0, sz.Y - 6.0, 0),
			TOYBOX_RED,
			nil,
			"primary",
			true
		)
		makeBox(
			model,
			"MidArchBoostStrip",
			Vector3.new(sz.X - 10.0, 2.2, sz.Z * 0.84),
			CFrame.new(0, sz.Y - 6.0, 0),
			TOYBOX_SKY,
			Enum.Material.Neon,
			"glow",
			true
		)
		addStarCrown(model, Vector3.new(0, sz.Y - 1.5, 0), 3.4, TOYBOX_GOLD)
		model.PrimaryPart = beam
	end,

	PROP_W1_02_fragile_ice_wall = function(model: Model, sz: Vector3)
		local core = makeBox(
			model,
			"IceWallCore",
			Vector3.new(sz.X - 4.0, sz.Y - 2.0, sz.Z * 0.68),
			CFrame.new(0, (sz.Y - 2.0) * 0.5, 0),
			TOYBOX_SKY,
			nil,
			"primary"
		)
		local cols = 4
		local brickW = sz.X / cols
		for r = 0, 2 do
			for c = 1, cols do
				local xPos = -sz.X * 0.5 + brickW * (c - 0.5)
				local yPos = 4.5 + r * 9.0
				local zJitter = if (r + c) % 2 == 0 then 0.8 else -0.8
				local col = if (r + c) % 2 == 0 then TOYBOX_ICE else TOYBOX_SKY
				makeBox(
					model,
					string.format("IceBrick_%d_%d", r, c),
					Vector3.new(brickW - 1.5, 8.2, sz.Z * 0.85),
					CFrame.new(xPos, yPos, zJitter),
					col,
					nil,
					"primary"
				)
			end
		end
		makeBox(
			model,
			"IceCrackGlow",
			Vector3.new(sz.X * 0.84, 1.4, sz.Z * 0.96),
			CFrame.new(0, sz.Y * 0.5, 0) * CFrame.Angles(0, 0, math.rad(4)),
			TOYBOX_ICE_LIGHT,
			Enum.Material.Neon,
			"glow",
			true
		)
		model.PrimaryPart = core
	end,

	PROP_W1_03_ferris_wheel = function(model: Model, sz: Vector3)
		local hubY = sz.Y * 0.58
		local wheelR = math.min(sz.X * 0.44, sz.Y * 0.39)
		for _, side in { -1, 1 } do
			for _, legZ in { -12, 12 } do
				makeBox(
					model,
					string.format("SupportLeg_%d_%d", side, legZ),
					Vector3.new(7.5, hubY * 1.08, 7.5),
					CFrame.new(side * 22, hubY * 0.5, legZ)
						* CFrame.Angles(0, 0, side * math.rad(19)),
					TOYBOX_CREAM,
					nil,
					"cream"
				)
			end
		end
		local hub = Instance.new("Part")
		hub.Name = "FerrisHub"
		hub.Shape = Enum.PartType.Cylinder
		hub.Anchored = true
		hub.Size = Vector3.new(sz.Z * 0.65, 18, 18)
		hub.CFrame = CFrame.new(0, hubY, 0) * CFrame.Angles(0, math.rad(90), 0)
		hub.Color = TOYBOX_GOLD
		hub.Material = Enum.Material.SmoothPlastic
		hub:SetAttribute("ToyBoxRole", "gold")
		hub.Parent = model

		local gondolaColors = { TOYBOX_ROSE, TOYBOX_SKY, TOYBOX_GOLD, TOYBOX_MINT }
		local spokeCount = 8
		for i = 1, spokeCount do
			local ang = math.rad((i - 1) * (360 / spokeCount))
			makeBox(
				model,
				"Spoke_" .. tostring(i),
				Vector3.new(2.8, wheelR * 2, 18),
				CFrame.new(0, hubY, 0) * CFrame.Angles(0, 0, ang),
				TOYBOX_CREAM,
				nil,
				"cream",
				true
			)
			local gx = math.cos(ang) * wheelR
			local gy = hubY + math.sin(ang) * wheelR
			local segAng = ang + math.pi * 0.5
			makeBox(
				model,
				"RimSeg_" .. tostring(i),
				Vector3.new(wheelR * 0.82, 4.5, 22),
				CFrame.new(gx, gy, 0) * CFrame.Angles(0, 0, segAng),
				TOYBOX_ROSE,
				nil,
				"primary",
				true
			)
			makeBox(
				model,
				"Gondola_" .. tostring(i),
				Vector3.new(12, 14, 14),
				CFrame.new(gx, gy - 5.5, 0),
				gondolaColors[((i - 1) % #gondolaColors) + 1],
				nil,
				"secondary",
				true
			)
		end
		model.PrimaryPart = hub
	end,

	PROP_W1_04_gingerbread_clock_tower = function(model: Model, sz: Vector3)
		local base = makeBox(
			model,
			"TowerBase",
			Vector3.new(sz.X * 0.92, 36, sz.Z * 0.92),
			CFrame.new(0, 18, 0),
			TOYBOX_WOOD_DARK,
			nil,
			"wood"
		)
		makeBox(
			model,
			"TowerShaft",
			Vector3.new(sz.X * 0.72, 108, sz.Z * 0.72),
			CFrame.new(0, 90, 0),
			TOYBOX_WOOD,
			nil,
			"wood"
		)
		makeBox(
			model,
			"FrostingEave",
			Vector3.new(sz.X * 0.82, 7, sz.Z * 0.82),
			CFrame.new(0, 145, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		for _, faceZ in { -sz.Z * 0.37, sz.Z * 0.37 } do
			local dial = Instance.new("Part")
			dial.Name = "ClockDial"
			dial.Shape = Enum.PartType.Cylinder
			dial.Anchored = true
			dial.Size = Vector3.new(2.5, 34, 34)
			dial.CFrame = CFrame.new(0, 118, faceZ) * CFrame.Angles(0, math.rad(90), 0)
			dial.Color = TOYBOX_CREAM
			dial.Material = Enum.Material.SmoothPlastic
			dial:SetAttribute("ToyBoxRole", "cream")
			dial.Parent = model

			makeBox(
				model,
				"ClockHandH",
				Vector3.new(2.2, 11, 1.5),
				CFrame.new(0, 122, faceZ + (if faceZ < 0 then -1.5 else 1.5)),
				TOYBOX_DARK,
				nil,
				"dark",
				true
			)
			makeBox(
				model,
				"ClockHandM",
				Vector3.new(13, 2.0, 1.5),
				CFrame.new(5, 118, faceZ + (if faceZ < 0 then -1.5 else 1.5)),
				TOYBOX_RED,
				nil,
				"primary",
				true
			)
		end
		makeWedge(
			model,
			"FrostRoofL",
			Vector3.new(sz.Z * 0.78, 36, sz.X * 0.42),
			CFrame.new(-sz.X * 0.21, 166, 0) * CFrame.Angles(0, math.rad(90), 0),
			TOYBOX_ROSE,
			nil,
			"primary"
		)
		makeWedge(
			model,
			"FrostRoofR",
			Vector3.new(sz.Z * 0.78, 36, sz.X * 0.42),
			CFrame.new(sz.X * 0.21, 166, 0) * CFrame.Angles(0, math.rad(-90), 0),
			TOYBOX_ROSE,
			nil,
			"primary"
		)
		makeCyl(
			model,
			"GoldenSpire",
			3.2,
			22,
			CFrame.new(0, sz.Y - 11, 0),
			TOYBOX_GOLD,
			Enum.Material.Neon,
			"gold",
			true
		)
		model.PrimaryPart = base
	end,

	PROP_W1_05_giant_sunglasses_duck = function(model: Model, sz: Vector3)
		local body = makeBall(
			model,
			"DuckBody",
			Vector3.new(sz.X * 0.85, sz.Y * 0.55, sz.Z * 0.85),
			CFrame.new(0, sz.Y * 0.28, 1.5),
			TOYBOX_GOLD,
			nil,
			"gold"
		)
		makeBall(
			model,
			"DuckHead",
			Vector3.new(12.5, 12.0, 12.5),
			CFrame.new(0, sz.Y * 0.72, -3.5),
			TOYBOX_GOLD,
			nil,
			"gold"
		)
		makeBox(
			model,
			"DuckBeak",
			Vector3.new(7.5, 3.0, 6.2),
			CFrame.new(0, sz.Y * 0.65, -10.5),
			TOYBOX_AMBER,
			nil,
			"secondary"
		)
		makeBox(
			model,
			"CoolSunglasses",
			Vector3.new(12.2, 3.8, 2.2),
			CFrame.new(0, sz.Y * 0.78, -9.2),
			TOYBOX_DARK,
			nil,
			"dark",
			true
		)
		for _, side in { -1, 1 } do
			makeBox(
				model,
				if side < 0 then "ShadesShineL" else "ShadesShineR",
				Vector3.new(3.8, 1.2, 0.4),
				CFrame.new(side * 3.2, sz.Y * 0.8, -10.4),
				TOYBOX_SKY,
				Enum.Material.Neon,
				"glow",
				true
			)
			makeBox(
				model,
				if side < 0 then "DuckWingL" else "DuckWingR",
				Vector3.new(2.8, 7.5, 11.5),
				CFrame.new(side * 10.5, sz.Y * 0.34, 1.5)
					* CFrame.Angles(0, 0, side * math.rad(-14)),
				TOYBOX_GOLD,
				nil,
				"gold"
			)
		end
		model.PrimaryPart = body
	end,

	PROP_W1_06_chimney_cannon = function(model: Model, sz: Vector3)
		local chimney = makeBox(
			model,
			"BrickChimney",
			Vector3.new(sz.X * 0.86, sz.Y * 0.5, sz.Z * 0.86),
			CFrame.new(0, sz.Y * 0.25, 0),
			TOYBOX_RED,
			nil,
			"primary"
		)
		makeBox(
			model,
			"SnowRim",
			Vector3.new(sz.X * 0.96, 2.2, sz.Z * 0.96),
			CFrame.new(0, sz.Y * 0.52, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeCyl(
			model,
			"CannonBarrel",
			3.2,
			11.5,
			CFrame.new(-1.5, sz.Y * 0.68, -1.5) * CFrame.Angles(math.rad(34), math.rad(15), 0),
			TOYBOX_DARK,
			nil,
			"dark"
		)
		makeBall(
			model,
			"FuseSpark",
			Vector3.new(2.4, 2.4, 2.4),
			CFrame.new(2.2, sz.Y * 0.58, 2.2),
			TOYBOX_GOLD,
			Enum.Material.Neon,
			"glow",
			true
		)
		model.PrimaryPart = chimney
	end,

	PROP_W1_07_next_world_portal = function(model: Model, sz: Vector3)
		for _, side in { -1, 1 } do
			makeBox(
				model,
				if side < 0 then "PortalPillarL" else "PortalPillarR",
				Vector3.new(5.5, sz.Y * 0.86, sz.Z * 0.72),
				CFrame.new(side * (sz.X * 0.4), sz.Y * 0.43, 0),
				TOYBOX_CREAM,
				nil,
				"cream",
				true
			)
		end
		local lintel = makeBox(
			model,
			"PortalTopArch",
			Vector3.new(sz.X * 0.96, 6.0, sz.Z * 0.8),
			CFrame.new(0, sz.Y - 4.0, 0),
			TOYBOX_GOLD,
			nil,
			"gold",
			true
		)
		local vortex = makeBox(
			model,
			"PortalVortex",
			Vector3.new(sz.X * 0.62, sz.Y * 0.74, 1.4),
			CFrame.new(0, sz.Y * 0.42, 0),
			TOYBOX_SKY,
			Enum.Material.Neon,
			"glow",
			true
		)
		vortex.Transparency = 0.25
		model.PrimaryPart = lintel
	end,

	PROP_W1_08_snow_toy_train = function(model: Model, sz: Vector3)
		local boiler = makeBox(
			model,
			"TrainBoiler",
			Vector3.new(sz.X * 0.76, 6.2, 22),
			CFrame.new(0, 5.6, -12),
			TOYBOX_RED,
			nil,
			"primary",
			true
		)
		makeBox(
			model,
			"TrainCab",
			Vector3.new(sz.X * 0.86, 10.2, 11),
			CFrame.new(0, 7.6, 2),
			TOYBOX_CREAM,
			nil,
			"cream",
			true
		)
		makeCyl(
			model,
			"TrainSmokestack",
			1.9,
			4.6,
			CFrame.new(0, 10.8, -18),
			TOYBOX_GOLD,
			nil,
			"gold",
			true
		)
		makeBox(
			model,
			"TrainHeadlamp",
			Vector3.new(3.2, 3.2, 1.2),
			CFrame.new(0, 6.5, -23.5),
			TOYBOX_GOLD,
			Enum.Material.Neon,
			"glow",
			true
		)
		makeBox(
			model,
			"GiftCar",
			Vector3.new(sz.X * 0.78, 7.5, 16),
			CFrame.new(0, 6.0, 17),
			TOYBOX_MINT,
			nil,
			"secondary",
			true
		)
		for _, zW in { -18, -8, 2, 14, 21 } do
			for _, side in { -1, 1 } do
				local w = Instance.new("Part")
				w.Name = "TrainWheel"
				w.Shape = Enum.PartType.Cylinder
				w.Anchored = true
				w.CanCollide = false
				w:SetAttribute("ForceNoCollide", true)
				w:SetAttribute("ToyBoxRole", "dark")
				w.Size = Vector3.new(1.2, 4.4, 4.4)
				w.CFrame = CFrame.new(side * (sz.X * 0.42), 2.2, zW)
				w.Color = TOYBOX_DARK
				w.Material = Enum.Material.SmoothPlastic
				w.Parent = model
			end
		end
		model.PrimaryPart = boiler
	end,

	PROP_W1_09_train_track_segment = function(model: Model, sz: Vector3)
		for _, side in { -1, 1 } do
			makeBox(
				model,
				if side < 0 then "RailL" else "RailR",
				Vector3.new(1.1, 0.85, sz.Z),
				CFrame.new(side * 4.5, sz.Y * 0.68, 0),
				TOYBOX_STONE,
				nil,
				"cream",
				true
			)
		end
		local mainTie: Part? = nil
		for i = 1, 4 do
			local zPos = -sz.Z * 0.38 + (i - 1) * (sz.Z * 0.25)
			local tie = makeBox(
				model,
				"Sleeper_" .. tostring(i),
				Vector3.new(sz.X, 0.65, 2.2),
				CFrame.new(0, 0.325, zPos),
				TOYBOX_WOOD,
				nil,
				"wood",
				true
			)
			if not mainTie then
				mainTie = tie
			end
		end
		model.PrimaryPart = mainTie
	end,

	PROP_W1_10_bounce_pad = function(model: Model, sz: Vector3)
		local rim = makeCyl(
			model,
			"BounceRim",
			sz.X * 0.48,
			sz.Y * 0.65,
			CFrame.new(0, sz.Y * 0.325, 0),
			TOYBOX_GOLD,
			nil,
			"gold",
			true
		)
		makeCyl(
			model,
			"BounceCushion",
			sz.X * 0.4,
			sz.Y * 0.55,
			CFrame.new(0, sz.Y * 0.72, 0),
			TOYBOX_MINT,
			Enum.Material.Neon,
			"glow",
			true
		)
		model.PrimaryPart = rim
	end,

	PROP_W1_11_snow_pine_sm = function(model: Model, sz: Vector3)
		local trunk = makeCyl(
			model,
			"PineTrunk",
			1.5,
			sz.Y * 0.28,
			CFrame.new(0, sz.Y * 0.14, 0),
			TOYBOX_WOOD_DARK,
			nil,
			"wood"
		)
		for tier = 1, 3 do
			local frac = (tier - 1) / 3
			local w = sz.X * (1.0 - frac * 0.38)
			local y = sz.Y * (0.3 + frac * 0.56)
			makeBox(
				model,
				"PineFoliage_" .. tostring(tier),
				Vector3.new(w, 4.6, w),
				CFrame.new(0, y, 0) * CFrame.Angles(0, math.rad(tier * 22), 0),
				TOYBOX_GREEN,
				nil,
				"foliage"
			)
			makeBox(
				model,
				"PineSnow_" .. tostring(tier),
				Vector3.new(w * 0.88, 1.3, w * 0.88),
				CFrame.new(0, y + 2.6, 0) * CFrame.Angles(0, math.rad(tier * 22), 0),
				TOYBOX_CREAM,
				nil,
				"snow_cap",
				true
			)
		end
		addStarCrown(model, Vector3.new(0, sz.Y - 1.2, 0), 1.3, TOYBOX_GOLD)
		model.PrimaryPart = trunk
	end,

	PROP_W1_12_snow_pine_lg = function(model: Model, sz: Vector3)
		local trunk = makeCyl(
			model,
			"PineTrunk",
			2.2,
			sz.Y * 0.26,
			CFrame.new(0, sz.Y * 0.13, 0),
			TOYBOX_WOOD_DARK,
			nil,
			"wood"
		)
		for tier = 1, 4 do
			local frac = (tier - 1) / 4
			local w = sz.X * (1.0 - frac * 0.42)
			local y = sz.Y * (0.28 + frac * 0.62)
			makeBox(
				model,
				"PineFoliage_" .. tostring(tier),
				Vector3.new(w, 5.8, w),
				CFrame.new(0, y, 0) * CFrame.Angles(0, math.rad(tier * 18), 0),
				TOYBOX_GREEN,
				nil,
				"foliage"
			)
			makeBox(
				model,
				"PineSnow_" .. tostring(tier),
				Vector3.new(w * 0.88, 1.5, w * 0.88),
				CFrame.new(0, y + 3.2, 0) * CFrame.Angles(0, math.rad(tier * 18), 0),
				TOYBOX_CREAM,
				nil,
				"snow_cap",
				true
			)
		end
		addStarCrown(model, Vector3.new(0, sz.Y - 1.4, 0), 1.7, TOYBOX_GOLD)
		model.PrimaryPart = trunk
	end,

	PROP_W1_13_candy_fence = function(model: Model, sz: Vector3)
		local topRail = makeBox(
			model,
			"FenceTopRail",
			Vector3.new(sz.X, 0.9, 1.1),
			CFrame.new(0, sz.Y * 0.72, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		makeBox(
			model,
			"FenceBottomRail",
			Vector3.new(sz.X, 0.8, 1.0),
			CFrame.new(0, sz.Y * 0.3, 0),
			TOYBOX_RED,
			nil,
			"primary"
		)
		for _, xPos in { -sz.X * 0.44, 0, sz.X * 0.44 } do
			makeBox(
				model,
				"FencePost",
				Vector3.new(1.5, sz.Y, 1.8),
				CFrame.new(xPos, sz.Y * 0.5, 0),
				TOYBOX_CREAM,
				nil,
				"cream"
			)
		end
		model.PrimaryPart = topRail
	end,

	PROP_W1_14_candy_lamp_post = function(model: Model, sz: Vector3)
		local pole = makeCyl(
			model,
			"CandyLampPole",
			0.55,
			sz.Y * 0.82,
			CFrame.new(0, sz.Y * 0.41, 0),
			TOYBOX_RED,
			nil,
			"primary",
			true
		)
		makeCyl(
			model,
			"LampStripe",
			0.62,
			sz.Y * 0.35,
			CFrame.new(0, sz.Y * 0.45, 0),
			TOYBOX_CREAM,
			nil,
			"cream",
			true
		)
		makeBall(
			model,
			"CandyLampGlobe",
			Vector3.new(2.4, 2.4, 2.4),
			CFrame.new(0, sz.Y - 1.4, 0),
			TOYBOX_GOLD,
			Enum.Material.Neon,
			"glow",
			true
		)
		model.PrimaryPart = pole
	end,

	PROP_W1_15_dopamine_candy_marker = function(model: Model, sz: Vector3)
		buildCandiesOrPets(model, "PROP_W1_15_dopamine_candy_marker", sz)
	end,

	PROP_W1_16_starter_pet_pedestal = function(model: Model, sz: Vector3)
		buildCandiesOrPets(model, "PROP_W1_16_starter_pet_pedestal", sz)
	end,
}

--[[
	Create a joyful, cohesive multi-part Low-Poly Toy-Box Model when ServerStorage/AssetKit/<asset_id>
	is not yet imported, while keeping zero debug boxes/labels and 100% zero-code hot-swap.
]]
function SceneReconstructor.CreateToyBoxFallbackModel(
	entry: PlacementEntry,
	catalogEntry: PropCatalogEntry?,
	studVariantName: string
): Model
	local sizeVec = vec3FromArray(entry.size_studs, Vector3.new(4, 4, 4))
	local baseColor = parseColorHex(
		entry.color_hex or (if catalogEntry then catalogEntry.color_hex else nil),
		ZONE_PLACEHOLDER_COLORS[entry.zone] or TOYBOX_SKY
	)

	local model = Instance.new("Model")
	model.Name = entry.instance_id

	local builder = PROP_FALLBACK_BUILDERS[entry.asset_id]
	if builder then
		builder(model, sizeVec, baseColor)
	else
		local base = makeBox(
			model,
			"ToyBoxBody",
			Vector3.new(sizeVec.X, sizeVec.Y * 0.82, sizeVec.Z),
			CFrame.new(0, sizeVec.Y * 0.41, 0),
			baseColor,
			nil,
			"primary"
		)
		makeBox(
			model,
			"ToyBoxCap",
			Vector3.new(sizeVec.X * 0.92, sizeVec.Y * 0.18, sizeVec.Z * 0.92),
			CFrame.new(0, sizeVec.Y * 0.91, 0),
			TOYBOX_CREAM,
			nil,
			"cream"
		)
		model.PrimaryPart = base
	end

	finalizeModelBottomCenterPivot(model)
	applyInstanceProperties(model, entry, catalogEntry, studVariantName)
	return model
end

--[[
	Backwards-compatible alias that delegates to CreateToyBoxFallbackModel (zero debug whiteboxes).
]]
function SceneReconstructor.CreatePlaceholderBox(
	entry: PlacementEntry,
	catalogEntry: PropCatalogEntry?,
	studVariantName: string
): Model
	return SceneReconstructor.CreateToyBoxFallbackModel(entry, catalogEntry, studVariantName)
end

--[[
	Create a native Roblox R15 rig anchor (skipping ServerStorage/AssetKit entirely).
	- PROP_HUB_09_top_gifter_statue: 2-stud pedestal + 16-stud golden R15 HumanoidDescription rig
	- PROP_HUB_10_vendor_npc / PROP_YARD_15_neutral_vendor_npc: 5.5-stud Toy-Box R15 NPC rig
]]
local function buildFallbackR15Dummy(
	rigHeight: number,
	primaryColor: Color3,
	accentColor: Color3,
	material: Enum.Material
): Model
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

	local hrp =
		makePart("HumanoidRootPart", Vector3.new(2, 2, 1), Vector3.new(0, 3.0, 0), primaryColor)
	hrp.Transparency = 1
	hrp.CanCollide = false

	makePart("UpperTorso", Vector3.new(2, 1.3, 1), Vector3.new(0, 3.35, 0), primaryColor)
	makePart("LowerTorso", Vector3.new(1.9, 0.7, 1), Vector3.new(0, 2.35, 0), accentColor)
	makePart("Head", Vector3.new(1.2, 1.2, 1.2), Vector3.new(0, 4.6, 0), accentColor)
	makePart(
		"LeftUpperArm",
		Vector3.new(0.85, 1.9, 0.85),
		Vector3.new(-1.45, 3.05, 0),
		primaryColor
	)
	makePart(
		"RightUpperArm",
		Vector3.new(0.85, 1.9, 0.85),
		Vector3.new(1.45, 3.05, 0),
		primaryColor
	)
	makePart("LeftLowerLeg", Vector3.new(0.9, 2.0, 0.9), Vector3.new(-0.5, 1.0, 0), accentColor)
	makePart("RightLowerLeg", Vector3.new(0.9, 2.0, 0.9), Vector3.new(0.5, 1.0, 0), accentColor)

	local hum = Instance.new("Humanoid")
	hum.RigType = Enum.HumanoidRigType.R15
	hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	hum.EvaluateStateMachine = false
	hum.Parent = dummy

	dummy.PrimaryPart = hrp
	finalizeModelBottomCenterPivot(dummy)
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
		local createdModel: Model = created
		createdModel.Name = "R15RigAnchor"
		local _, bboxSize = createdModel:GetBoundingBox()
		if bboxSize.Y > 1e-3 then
			createdModel:ScaleTo(createdModel:GetScale() * (rigTargetHeight / bboxSize.Y))
		end
		local finalCF, finalSize = createdModel:GetBoundingBox()
		local bottomCenterCF = CFrame.new(finalCF.Position - Vector3.new(0, finalSize.Y * 0.5, 0))
		if createdModel.PrimaryPart then
			createdModel.PrimaryPart.PivotOffset =
				createdModel.PrimaryPart.CFrame:ToObjectSpace(bottomCenterCF)
		end
		createdModel.WorldPivot = bottomCenterCF
		local hum = createdModel:FindFirstChildOfClass("Humanoid")
		if hum then
			hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
			hum.EvaluateStateMachine = false
		end
		if isTopGifter then
			for _, d in createdModel:GetDescendants() do
				if d:IsA("BasePart") then
					d.Color = primaryColor
					d.Material = Enum.Material.SmoothPlastic
				end
			end
		end
		rigModel = createdModel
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

	finalizeModelBottomCenterPivot(model)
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
		local template = SceneReconstructor.FindAssetKitTemplate(assetKitFolder, entry.asset_id)
		if template then
			local cloned = template:Clone()
			cloned.Name = entry.instance_id
			applyInstanceProperties(cloned, entry, catalogEntry, studVariantName)
			instance = cloned
		elseif createPlaceholders then
			instance =
				SceneReconstructor.CreateToyBoxFallbackModel(entry, catalogEntry, studVariantName)
		else
			warn(
				string.format(
					"[SceneReconstructor] Missing AssetKit template '%s' for %s",
					entry.asset_id,
					entry.instance_id
				)
			)
			return nil
		end
	end

	if not instance then
		return nil
	end

	local targetCF = placementCFrame(entry.position_studs, entry.rotation_deg, entry.instance_id)
	if entry.asset_id == "NATIVE_CLOUD_SEA_PLANE" or entry.instance_id == "CLOUD_SEA_PLANE" then
		targetCF = targetCF * CFrame.new(0, -95, 0)
	end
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
function SceneReconstructor.ReplicateFourArms(
	yardTemplate: Model,
	armsFolder: Folder,
	armPivots: { ArmPivotEntry }?
)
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
		local armFolder = ensureFolder(armsFolder, armName)

		local existingYard = armFolder:FindFirstChild(string.format("Yard_%d", armIndex))
		if existingYard then
			existingYard:Destroy()
		end

		local yardClone = yardTemplate:Clone()
		yardClone.Name = string.format("Yard_%d", armIndex)
		yardClone.WorldPivot = CFrame.new(0, 0, 0)
		yardClone.Parent = armFolder
		yardClone:PivotTo(pivotMap[armIndex])
	end
end

type WorldThemePalette = {
	themeName: string,
	worldId: string,
	title: string,
	groundHex: string,
	accentHex: string,
	groundNeck: Color3,
	groundShoulder: Color3,
	groundBelly: Color3,
	runway: Color3,
	boost: Color3,
	primary: Color3,
	secondary: Color3,
	foliage: Color3,
	snowCap: Color3,
	glow: Color3,
	gold: Color3,
}

local WORLD_THEME_PALETTES: { WorldThemePalette } = {
	{
		themeName = "W2",
		worldId = "w2",
		title = "Tropical Candy Beach",
		groundHex = "#FDE68A",
		accentHex = "#2DD4BF",
		groundNeck = Color3.fromHex("#FEF3C7"),
		groundShoulder = Color3.fromHex("#FDE68A"),
		groundBelly = Color3.fromHex("#FCD34D"),
		runway = Color3.fromHex("#FB7185"),
		boost = Color3.fromHex("#2DD4BF"),
		primary = Color3.fromHex("#2DD4BF"),
		secondary = Color3.fromHex("#FB7185"),
		foliage = Color3.fromHex("#22C55E"),
		snowCap = Color3.fromHex("#FEF3C7"),
		glow = Color3.fromHex("#2DD4BF"),
		gold = Color3.fromHex("#FACC15"),
	},
	{
		themeName = "W3",
		worldId = "w3",
		title = "Pastel Cyber Frost",
		groundHex = "#F0FDFA",
		accentHex = "#22D3EE",
		groundNeck = Color3.fromHex("#F0FDFA"),
		groundShoulder = Color3.fromHex("#CFFAFE"),
		groundBelly = Color3.fromHex("#E0E7FF"),
		runway = Color3.fromHex("#E879F9"),
		boost = Color3.fromHex("#22D3EE"),
		primary = Color3.fromHex("#A855F7"),
		secondary = Color3.fromHex("#22D3EE"),
		foliage = Color3.fromHex("#2DD4BF"),
		snowCap = Color3.fromHex("#E0E7FF"),
		glow = Color3.fromHex("#22D3EE"),
		gold = Color3.fromHex("#F472B6"),
	},
	{
		themeName = "W4",
		worldId = "w4",
		title = "Festive Golden New Year",
		groundHex = "#FFFBEB",
		accentHex = "#FACC15",
		groundNeck = Color3.fromHex("#FFFBEB"),
		groundShoulder = Color3.fromHex("#FEF3C7"),
		groundBelly = Color3.fromHex("#FDE68A"),
		runway = Color3.fromHex("#EF4444"),
		boost = Color3.fromHex("#FACC15"),
		primary = Color3.fromHex("#EF4444"),
		secondary = Color3.fromHex("#FACC15"),
		foliage = Color3.fromHex("#10B981"),
		snowCap = Color3.fromHex("#FFFBEB"),
		glow = Color3.fromHex("#FACC15"),
		gold = Color3.fromHex("#FACC15"),
	},
}

local function applyWorldPaletteToTrack(themeModel: Model, palette: WorldThemePalette)
	for _, child in themeModel:GetChildren() do
		local id = child.Name
		if
			id == "W1_FLOOR_NECK"
			or id == "W1_FLOOR_SHOULDER_1"
			or id == "W1_FLOOR_SHOULDER_2"
			or id == "W1_FLOOR_BELLY"
			or id == "W1_FLOOR_ENDCAP"
		then
			local floorColor = if id == "W1_FLOOR_NECK"
				then palette.groundNeck
				elseif
					id == "W1_FLOOR_SHOULDER_1" or id == "W1_FLOOR_SHOULDER_2"
				then palette.groundShoulder
				else palette.groundBelly
			for _, p in child:GetDescendants() do
				if p:IsA("BasePart") then
					local role = p:GetAttribute("ToyBoxRole")
					if role == "ground_surface" or role == nil then
						p.Color = floorColor
					elseif role == "glacier_upper" then
						p.Color = floorColor:Lerp(palette.primary, 0.18)
					elseif role == "glacier_mid" then
						p.Color = floorColor:Lerp(palette.primary, 0.32)
					elseif role == "glacier_deep" then
						p.Color = floorColor:Lerp(Color3.fromHex("#334155"), 0.35)
					elseif role == "snow_curb" then
						p.Color = palette.snowCap
					elseif role == "ice_channel" then
						p.Color = palette.secondary:Lerp(Color3.fromHex("#FFFFFF"), 0.45)
					end
				end
			end
		elseif id == "W1_DOPAMINE_RUNWAY_STRIP" then
			for _, p in child:GetDescendants() do
				if p:IsA("BasePart") then
					local role = p:GetAttribute("ToyBoxRole")
					if role == "gold" then
						p.Color = palette.gold
					else
						p.Color = palette.runway
					end
				end
			end
		elseif string.find(id, "W1_BOOST_", 1, true) == 1 then
			for _, p in child:GetDescendants() do
				if p:IsA("BasePart") then
					local role = p:GetAttribute("ToyBoxRole")
					if role == "boost_chevron" or role == nil then
						p.Color = palette.boost
					elseif role == "gold" then
						p.Color = palette.gold
					end
				end
			end
		else
			if string.find(id, "W1_FRAGILE_WALL_", 1, true) == 1 then
				local isMid = string.find(id, "MID", 1, true) ~= nil
				child:SetAttribute("ThresholdStuds", if isMid then 24 else 52)
				child:SetAttribute("RequiredDiameter", if isMid then 6.0 else 13.0)
			end
			for _, p in child:GetDescendants() do
				if p:IsA("BasePart") then
					local role = p:GetAttribute("ToyBoxRole")
					if role == "primary" then
						p.Color = palette.primary
					elseif role == "secondary" then
						p.Color = palette.secondary
					elseif role == "foliage" then
						p.Color = palette.foliage
					elseif role == "snow_cap" then
						p.Color = palette.snowCap
					elseif role == "glow" then
						p.Color = palette.glow
					elseif role == "gold" then
						p.Color = palette.gold
					elseif role == nil then
						-- Real .glb MeshPart fallback tinting so imported meshes also shift world mood
						p.Color = p.Color:Lerp(palette.primary, 0.35)
					end
				end
			end
		end
	end
end

--[[
	Generate lightweight W2, W3, W4 TrackThemes in ServerStorage/TrackThemes/{W2,W3,W4}
	by cloning W1 and applying each world's Toy-Box palette tint/accents for <4ms PivotTo() switching.
]]
function SceneReconstructor.GenerateWorldTrackThemes(w1Theme: Model, themesFolder: Folder)
	for _, palette in WORLD_THEME_PALETTES do
		local existing = themesFolder:FindFirstChild(palette.themeName)
		if existing then
			existing:Destroy()
		end
		local cloned = w1Theme:Clone()
		cloned.Name = palette.themeName
		cloned.WorldPivot = CFrame.new(0, 0, 0)
		cloned:SetAttribute("WorldId", palette.worldId)
		cloned:SetAttribute("ThemeName", palette.themeName)
		cloned:SetAttribute("WorldTitle", palette.title)
		cloned:SetAttribute("PrimaryGroundHex", palette.groundHex)
		cloned:SetAttribute("AccentColorHex", palette.accentHex)
		applyWorldPaletteToTrack(cloned, palette)
		cloned.Parent = themesFolder
	end
end

--[[
	Mount a pre-built TrackTheme (from ServerStorage/TrackThemes) onto Arm_0..Arm_3 via PivotTo().
	Maintains TrackMount_<armIndex> as a Folder containing ActiveTrackModel (1:1 with TrackService).
]]
function SceneReconstructor.MountTrackTheme(armIndex: number, themeName: string): Model
	local armsFolder = Workspace:FindFirstChild(ARMS_FOLDER_NAME)
	assert(
		armsFolder and armsFolder:IsA("Folder"),
		string.format("[SceneReconstructor] Workspace/%s missing", ARMS_FOLDER_NAME)
	)

	local armContainer = armsFolder:FindFirstChild(string.format("Arm_%d", armIndex))
	assert(
		armContainer ~= nil and (armContainer:IsA("Folder") or armContainer:IsA("Model")),
		string.format(
			"[SceneReconstructor] Workspace/%s/Arm_%d missing",
			ARMS_FOLDER_NAME,
			armIndex
		)
	)

	local themesFolder = ServerStorage:FindFirstChild(TRACK_THEMES_FOLDER_NAME)
	assert(themesFolder, "[SceneReconstructor] ServerStorage/TrackThemes missing")
	local resolvedThemeName = if themeName == "W1_Xmas"
			and not themesFolder:FindFirstChild(themeName)
		then DEFAULT_W1_THEME_NAME
		elseif string.match(themeName, "^w(%d)$") then string.upper(themeName)
		else themeName
	local themeTemplate = themesFolder:FindFirstChild(resolvedThemeName)
	assert(
		themeTemplate and themeTemplate:IsA("Model"),
		string.format("[SceneReconstructor] TrackTheme '%s' missing", resolvedThemeName)
	)

	local mountName = string.format("TrackMount_%d", armIndex)
	local trackMountFolder = ensureFolder(armContainer, mountName)
	clearChildren(trackMountFolder)

	trackMountFolder:SetAttribute("ArmIndex", armIndex)
	trackMountFolder:SetAttribute("ActiveWorldId", string.lower(resolvedThemeName))

	local clonedTrack = themeTemplate:Clone()
	clonedTrack.Name = "ActiveTrackModel"
	clonedTrack.WorldPivot = CFrame.new(0, 0, 0)
	clonedTrack:PivotTo(ARM_ORIGIN_CFRAMES[armIndex])
	clonedTrack.Parent = trackMountFolder
	return clonedTrack
end

function SceneReconstructor.RebuildAll(options: RebuildOptions?): Workspace
	local opts: RebuildOptions = options or {}
	local replicateFourArms = if opts.replicateFourArms == nil then true else opts.replicateFourArms
	local mountW1OnArm0 = if opts.mountW1OnArm0 == nil then true else opts.mountW1OnArm0
	local applyLightingV66 = if opts.applyLightingV66 == nil then true else opts.applyLightingV66
	local createPlaceholders = if opts.createMissingAssetPlaceholders == nil
		then true
		else opts.createMissingAssetPlaceholders
	local studVariantName = opts.studMaterialVariantName or DEFAULT_STUD_VARIANT

	if applyLightingV66 then
		SceneReconstructor.ApplyEnvironmentV66()
	end
	SceneReconstructor.EnsureStudMaterialVariant(opts.studColorMapAssetId, studVariantName)

	local lobbyManifest: PlacementManifest = opts.lobbyManifest
		or SceneReconstructor.LoadJsonFromServerStorage("lobby_placements")
	local w1Manifest: PlacementManifest = opts.w1Manifest
		or SceneReconstructor.LoadJsonFromServerStorage("w1_xmas_placements")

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

	SceneReconstructor.NormalizeAssetKit(sizeByAssetId, catalogById)
	local assetKitFolder = ensureFolder(ServerStorage, ASSET_KIT_FOLDER_NAME)
	local themesFolder = ensureFolder(ServerStorage, TRACK_THEMES_FOLDER_NAME)
	ensureFolder(ServerStorage, YARD_STAGE_MODELS_FOLDER_NAME)

	-- Clean up legacy UnifiedContinent container if present from pre-alignment builds
	local legacyRoot = Workspace:FindFirstChild("UnifiedContinent")
	if legacyRoot then
		legacyRoot:Destroy()
	end

	-- Align Workspace containers 1:1 with WorldBootstrap & default.project.json
	local hubFolder = ensureFolder(Workspace, HUB_FOLDER_NAME)
	clearChildren(hubFolder)
	local bossFolder = ensureFolder(hubFolder, BOSS_ZONE_FOLDER_NAME)

	local cloudSeaFolder = ensureFolder(Workspace, CLOUD_SEA_FOLDER_NAME)
	clearChildren(cloudSeaFolder)

	local armsFolder = ensureFolder(Workspace, ARMS_FOLDER_NAME)
	for armIndex = 0, 3 do
		local armFolder = ensureFolder(armsFolder, string.format("Arm_%d", armIndex))
		local trackMount = ensureFolder(armFolder, string.format("TrackMount_%d", armIndex))
		clearChildren(trackMount)
	end
	ensureFolder(Workspace, ACTIVE_POOLS_FOLDER_NAME)

	-- Build canonical Yard_0 template in memory at Arm_0 North (-Z)
	local canonicalYard = Instance.new("Model")
	canonicalYard.Name = "CanonicalYardTemplate"
	canonicalYard.WorldPivot = CFrame.new(0, 0, 0)

	local placedLobbyCount = 0
	for _, entry in lobbyManifest.placements do
		local inst = SceneReconstructor.InstantiateEntry(
			entry,
			catalogById,
			assetKitFolder,
			createPlaceholders,
			studVariantName
		)
		if inst then
			if isYardZone(entry.zone) then
				inst.Parent = canonicalYard
			elseif entry.zone == "boss_bridge" or entry.zone == "boss_arena" then
				inst.Parent = bossFolder
			elseif entry.zone == "cloud_sea" then
				inst.Parent = cloudSeaFolder
			else
				inst.Parent = hubFolder
			end
			placedLobbyCount += 1
		end
	end

	-- Replicate Yard_0 (and optionally Yard_1..Yard_3 via 90-deg PivotTo)
	if replicateFourArms then
		SceneReconstructor.ReplicateFourArms(canonicalYard, armsFolder, lobbyManifest.arm_pivots)
		canonicalYard:Destroy()
	else
		local arm0 = ensureFolder(armsFolder, "Arm_0")
		local existingYard = arm0:FindFirstChild("Yard_0")
		if existingYard then
			existingYard:Destroy()
		end
		canonicalYard.Name = "Yard_0"
		canonicalYard.Parent = arm0
	end
	if typeof(task) == "table" and task.wait then
		task.wait()
	end

	-- Build canonical W1 TrackTheme in ServerStorage/TrackThemes/W1 (AssetContract.TRACK_THEMES.w1)
	local legacyW1 = themesFolder:FindFirstChild("W1_Xmas")
	if legacyW1 then
		legacyW1:Destroy()
	end
	local oldW1 = themesFolder:FindFirstChild(DEFAULT_W1_THEME_NAME)
	if oldW1 then
		oldW1:Destroy()
	end
	local w1Theme = Instance.new("Model")
	w1Theme.Name = DEFAULT_W1_THEME_NAME
	w1Theme.WorldPivot = CFrame.new(0, 0, 0)
	w1Theme:SetAttribute("WorldId", "w1")
	w1Theme:SetAttribute("ThemeName", "W1")
	w1Theme:SetAttribute("WorldTitle", "Arctic Candy Slopes")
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
		local inst = SceneReconstructor.InstantiateEntry(
			entry,
			catalogById,
			assetKitFolder,
			createPlaceholders,
			studVariantName
		)
		if inst then
			if entry.zone == "cloud_sea" then
				inst.Parent = cloudSeaFolder
			else
				inst.Parent = w1Theme
			end
			placedW1Count += 1
		end
	end
	w1Theme.Parent = themesFolder
	if typeof(task) == "table" and task.wait then
		task.wait()
	end

	-- Generate lightweight W2, W3, W4 TrackThemes for instant <4ms PivotTo() switching
	SceneReconstructor.GenerateWorldTrackThemes(w1Theme, themesFolder)
	if typeof(task) == "table" and task.wait then
		task.wait()
	end

	if mountW1OnArm0 then
		SceneReconstructor.MountTrackTheme(0, DEFAULT_W1_THEME_NAME)
	end

	print(
		string.format(
			"[SceneReconstructor] Complete: %d lobby/yard entries (%s), %d W1 track entries (+ W2/W3/W4 TrackThemes).",
			placedLobbyCount,
			if replicateFourArms then "4 arms replicated via PivotTo" else "Arm_0 only",
			placedW1Count
		)
	)
	return Workspace
end

return SceneReconstructor
