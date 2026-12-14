--!strict
-- V6.6 60 FPS Fake-Physics Snowball Controller
-- Features:
--   - 1m = 4 studs scale invariant with ArmCoordinateUtil O(1) Zero-GC 3-step math
--   - 59/62/65/68m directional hysteresis (cashout / start arch / roll / no-spawn)
--   - cloud_sea_oob axial slide & soft inward guard
--   - Cross-product quaternion rolling spin (UP x dir) + smooth visual diameter lerp
--   - 0-Humanoid 25-pet Fibonacci sphere attachment + Sticky Fever (5 combo in 4s -> 8s burst)
--   - Active-arm <=28 candies + <=28 wild pets pool strictly in [68m, 228m]
--   - GoodSignal hooks for vfx/ (ParticlePoolController, SoundController, JuiceController) and gui/

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local dynamicRequire: (any) -> any = require

local Packages = ReplicatedStorage:WaitForChild("Packages")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local ConfigFolder = ReplicatedStorage:WaitForChild("Config")

local JanitorModule = dynamicRequire(Packages:WaitForChild("Janitor"))
local GoodSignal = dynamicRequire(Packages:WaitForChild("GoodSignal"))
local ArmCoordinateUtil = dynamicRequire(Shared:WaitForChild("ArmCoordinateUtil"))
local AssetContract = dynamicRequire(Shared:WaitForChild("AssetContract"))
local NetContract = dynamicRequire(Shared:WaitForChild("NetContract"))
local WorldConfig = dynamicRequire(ConfigFolder:WaitForChild("WorldConfig"))

local AssetResolver = require("./AssetResolver")
local CameraController = require("./CameraController")
local InputController = require("./InputController")
local JuiceController = require("../vfx/JuiceController")
local ParticlePoolController = require("../vfx/ParticlePoolController")
local PetAnimator = require("./PetAnimator")

export type LocomotionMode = "walking" | "rolling"
export type PlayableWorldId = "w1" | "w2" | "w3" | "w4"

export type StuckPetRecord = {
	speciesId: string,
	mutation: string,
	baseCoinsPerSec: number,
	model: Model?,
	normal: Vector3,
	localSurfaceCFrame: CFrame,
}

export type RecallPopPayload = {
	stuckPets: { { speciesId: string, mutation: string } },
	stuckFoodCount: number,
	diameter: number,
	popWorldPosStuds: Vector3,
	armIndex: number,
	worldId: PlayableWorldId,
	feverActive: boolean,
}

export type SnowballState = {
	diameter: number,
	radius: number,
	stuckPetCount: number,
	maxStickCapacity: number,
	stuckFoodCount: number,
	boostRemainingSec: number,
	sprintCooldownSec: number,
	isAutoRolling: boolean,
	locomotionMode: LocomotionMode,
	activeArmIndex: number,
	activeWorldId: PlayableWorldId,
	feverActive: boolean,
	feverComboCount: number,
	feverRemainingSec: number,
}

type PetSpeciesFallback = {
	id: string,
	worldId: string,
	zoneTier: number,
	minBallDiameter: number,
	ballGrowthGain: number,
	baseCoinsPerSec: number,
	spawnWeight: number,
	colorHex: string,
}

type FieldCandyEntity = {
	id: number,
	serverEntityId: string?,
	isLocalFallback: boolean?,
	worldId: PlayableWorldId,
	armIndex: number,
	posX: number,
	posZ: number,
	groundYStuds: number,
	isGolden: boolean,
	diameterGain: number,
	beingPulled: boolean,
	phase: number,
	model: Model?,
}

type FieldPetEntity = {
	id: number,
	serverEntityId: string?,
	isLocalFallback: boolean?,
	worldId: PlayableWorldId,
	armIndex: number,
	species: PetSpeciesFallback,
	mutation: string,
	posX: number,
	posZ: number,
	groundYStuds: number,
	originX: number,
	originZ: number,
	heading: number,
	wanderTimer: number,
	stunnedUntil: number,
	beingPulled: boolean,
	model: Model?,
}

local STUDS_PER_METER = ArmCoordinateUtil.STUDS_PER_METER
local UP_AXIS = Vector3.new(0, 1, 0)
local MAX_BALL_DIAMETER = 45.0
local MAX_VISUAL_ATTACHMENTS = AssetContract.ENVELOPE_CAPS.MAX_VISUAL_BALL_ATTACHMENTS
local MAX_CANDIES_PER_ARM = AssetContract.ENVELOPE_CAPS.MAX_CANDIES_PER_ACTIVE_ARM
local MAX_PETS_PER_ARM = AssetContract.ENVELOPE_CAPS.MAX_WILD_PETS_PER_ACTIVE_ARM
local TARGET_CANDIES_PER_ARM = 22
local TARGET_PETS_PER_ARM = 24

local FEVER_TRIGGER_COMBO = 5
local FEVER_COMBO_WINDOW_SEC = 4.0
local FEVER_DURATION_SEC = 8.0
local SPRINT_DURATION_SEC = 1.6

-- Precomputed 25-slot Fibonacci sphere unit normals (Zero-GC)
local FIBONACCI_NORMALS: { Vector3 } = (function()
	local list: { Vector3 } = table.create(MAX_VISUAL_ATTACHMENTS)
	local goldenAngle = math.pi * (3.0 - math.sqrt(5.0))
	for i = 0, MAX_VISUAL_ATTACHMENTS - 1 do
		local y = 1.0 - ((i + 0.5) / MAX_VISUAL_ATTACHMENTS) * 2.0
		local r = math.sqrt(math.max(0.0, 1.0 - y * y))
		local theta = goldenAngle * i
		list[i + 1] = Vector3.new(math.cos(theta) * r, y, math.sin(theta)).Unit
	end
	return table.freeze(list)
end)()

-- Greybox fallback species per world (overridden automatically when Config.PetConfig exists)
local FALLBACK_SPECIES_BY_WORLD: { [string]: { PetSpeciesFallback } } = table.freeze({
	w1 = table.freeze({
		{
			id = "w1_candy_bunny",
			worldId = "w1",
			zoneTier = 0,
			minBallDiameter = 1.0,
			ballGrowthGain = 0.42,
			baseCoinsPerSec = 4,
			spawnWeight = 45,
			colorHex = "#38BDF8",
		},
		{
			id = "w1_frost_penguin",
			worldId = "w1",
			zoneTier = 0,
			minBallDiameter = 1.5,
			ballGrowthGain = 0.55,
			baseCoinsPerSec = 9,
			spawnWeight = 35,
			colorHex = "#60A5FA",
		},
		{
			id = "w1_cocoa_shiba",
			worldId = "w1",
			zoneTier = 1,
			minBallDiameter = 4.0,
			ballGrowthGain = 0.85,
			baseCoinsPerSec = 26,
			spawnWeight = 22,
			colorHex = "#F59E0B",
		},
		{
			id = "w1_frost_dragon",
			worldId = "w1",
			zoneTier = 2,
			minBallDiameter = 10.5,
			ballGrowthGain = 1.45,
			baseCoinsPerSec = 110,
			spawnWeight = 8,
			colorHex = "#A855F7",
		},
	}),
	w2 = table.freeze({
		{
			id = "w2_coral_crab",
			worldId = "w2",
			zoneTier = 0,
			minBallDiameter = 1.8,
			ballGrowthGain = 0.48,
			baseCoinsPerSec = 24,
			spawnWeight = 45,
			colorHex = "#FB7185",
		},
		{
			id = "w2_coconut_turtle",
			worldId = "w2",
			zoneTier = 1,
			minBallDiameter = 5.5,
			ballGrowthGain = 0.9,
			baseCoinsPerSec = 140,
			spawnWeight = 24,
			colorHex = "#2DD4BF",
		},
		{
			id = "w2_reef_leviathan",
			worldId = "w2",
			zoneTier = 2,
			minBallDiameter = 12.5,
			ballGrowthGain = 1.55,
			baseCoinsPerSec = 650,
			spawnWeight = 8,
			colorHex = "#FACC15",
		},
	}),
	w3 = table.freeze({
		{
			id = "w3_pixel_cat",
			worldId = "w3",
			zoneTier = 0,
			minBallDiameter = 2.5,
			ballGrowthGain = 0.52,
			baseCoinsPerSec = 180,
			spawnWeight = 45,
			colorHex = "#22D3EE",
		},
		{
			id = "w3_holo_fox",
			worldId = "w3",
			zoneTier = 1,
			minBallDiameter = 6.0,
			ballGrowthGain = 0.95,
			baseCoinsPerSec = 980,
			spawnWeight = 24,
			colorHex = "#E879F9",
		},
		{
			id = "w3_cyber_phoenix",
			worldId = "w3",
			zoneTier = 2,
			minBallDiameter = 13.0,
			ballGrowthGain = 1.6,
			baseCoinsPerSec = 4200,
			spawnWeight = 8,
			colorHex = "#F472B6",
		},
	}),
	w4 = table.freeze({
		{
			id = "w4_lantern_pup",
			worldId = "w4",
			zoneTier = 0,
			minBallDiameter = 3.2,
			ballGrowthGain = 0.58,
			baseCoinsPerSec = 1100,
			spawnWeight = 45,
			colorHex = "#FACC15",
		},
		{
			id = "w4_jade_lion",
			worldId = "w4",
			zoneTier = 1,
			minBallDiameter = 6.5,
			ballGrowthGain = 1.0,
			baseCoinsPerSec = 5800,
			spawnWeight = 24,
			colorHex = "#FB7185",
		},
		{
			id = "w4_imperial_dragon",
			worldId = "w4",
			zoneTier = 2,
			minBallDiameter = 13.5,
			ballGrowthGain = 1.7,
			baseCoinsPerSec = 26000,
			spawnWeight = 8,
			colorHex = "#F59E0B",
		},
	}),
})

local SnowballController = {}
SnowballController.Name = "SnowballController"

-- Signals for vfx/ and gui/ decoupling
SnowballController.OnStickPet = GoodSignal.new()
SnowballController.OnEatCandy = GoodSignal.new()
SnowballController.OnFeverTriggered = GoodSignal.new()
SnowballController.OnSprintStarted = GoodSignal.new()
SnowballController.OnLocomotionModeChanged = GoodSignal.new()
SnowballController.OnRecallPop = GoodSignal.new()
SnowballController.OnFullStickBump = GoodSignal.new()
SnowballController.OnPetTooBigReject = GoodSignal.new()
SnowballController.OnSmartReplacePet = GoodSignal.new()
SnowballController.OnBreakFragileWall = GoodSignal.new()
SnowballController.OnRejectObstacle = GoodSignal.new()
SnowballController.OnBoostTriggered = GoodSignal.new()
SnowballController.OnTrailEmit = GoodSignal.new()
SnowballController.OnWorldTrackSwapped = GoodSignal.new()

local _janitor: any = nil
local _initialized = false
local _started = false

-- Optional dynamically discovered configs (populated once @game-designer adds them)
local _petConfigMod: any = nil
local _upgradeConfigMod: any = nil
local _shopConfigMod: any = nil

-- Simulation state (meters)
local _posX = 0.0
local _posZ = -WorldConfig.SPAWN_LOCAL_FORWARD
local _velX = 0.0
local _velZ = 0.0
local _verticalOffset = 0.0
local _verticalVelocity = 0.0

local _diameter = 1.2
local _visualDiameter = 1.2
local _spinQuat = CFrame.identity

local _activeArmIndex = 0
local _activeWorldId: PlayableWorldId = "w1"
local _locomotionMode: LocomotionMode = "walking"
local _isAutoRolling = false

local _elapsedTime = 0.0
local _boostRemainingSec = 0.0
local _boostMultiplier = 1.0
local _sprintActiveSec = 0.0
local _sprintCooldownSec = 0.0
local _stickComboCount = 0
local _stickComboResetTimer = 0.0
local _feverRemainingSec = 0.0
local _trailEmitTimer = 0.0
local _fullBumpCooldownSec = 0.0
local _petRejectCooldownSec = 0.0
local _obstacleRejectCooldownSec = 0.0

local _initialRadiusLevel = 1
local _rollGrowthLevel = 1
local _moveSpeedLevel = 1
local _staminaBootsLevel = 1
local _maxStickCapacity = 12

local _brokenWallIds: { [string]: boolean } = {}
local _hiddenWallParts: { { part: BasePart, transparency: number, canCollide: boolean } } = {}
local _stuckPets: { StuckPetRecord } = {}
local _stuckFoodCount = 0

-- Field pools (strictly <= 28 candies + <= 28 wild pets on active arm)
local _fieldCandies: { FieldCandyEntity } = {}
local _fieldPets: { FieldPetEntity } = {}
local _serverCandyById: { [string]: FieldCandyEntity } = {}
local _serverPetById: { [string]: FieldPetEntity } = {}
local _serverPoolBound = false
local _serverPoolWaitStart = 0.0
local _poolWatchJanitor: any = nil
local _flyHomeRemainingSec = 0.0
local _lastClientCashoutClock = 0.0
local _fieldSeed = 0
local _rng = Random.new()

-- Cached HUD attributes to avoid redundant SetAttribute calls
local _lastPubDiam = -1.0
local _lastPubStuck = -1
local _lastPubCap = -1
local _lastPubMode = ""
local _lastPubFeverActive: boolean? = nil
local _lastPubFeverRem = -1.0

-- Visual instances & Ground Raycast Cache (Zero-GC)
local _ballRoot: Model? = nil
local _ballShell: Part? = nil
local _spinContainer: Model? = nil
local _clientPoolFolder: Folder? = nil
local _groundYStuds = 0.0
local _hasPhysicalTrackFloor = false
local _groundRayParams: RaycastParams? = nil
local _lastRayCharacter: Model? = nil
local _lastRayBall: Model? = nil
local _lastRayPool: Folder? = nil
local _lastSetHrpPos: Vector3? = nil

local function getUpgradeValues(): (number, number, number, number)
	if _upgradeConfigMod ~= nil and typeof(_upgradeConfigMod.getUpgradeValue) == "function" then
		local ok, initD, growthM, moveSpd, sprintCd = pcall(function()
			return _upgradeConfigMod.getUpgradeValue("initial_radius", _initialRadiusLevel),
				_upgradeConfigMod.getUpgradeValue("roll_growth", _rollGrowthLevel),
				_upgradeConfigMod.getUpgradeValue("move_speed", _moveSpeedLevel),
				_upgradeConfigMod.getSprintCooldownSec(_staminaBootsLevel)
		end)
		if ok and typeof(initD) == "number" then
			return initD, growthM, moveSpd, sprintCd
		end
	end

	local initDiameter = 1.0 + 0.25 * (_initialRadiusLevel - 1)
	local growthMult = 1.0 + 0.15 * (_rollGrowthLevel - 1)
	local moveSpeed = 18.0 + 1.2 * (_moveSpeedLevel - 1)
	local sprintCd = math.max(1.8, 3.2 - 0.1 * (_staminaBootsLevel - 1))
	return initDiameter, growthMult, moveSpeed, sprintCd
end

local function getFloorDiameter(worldId: PlayableWorldId): number
	local initD = getUpgradeValues()
	local worldDef = WorldConfig.WORLDS[worldId]
	local floorD = if worldDef ~= nil then worldDef.entryFloorDiameter else 1.2
	return math.max(initD, floorD)
end

local function getWorldSpeciesPool(worldId: PlayableWorldId): { PetSpeciesFallback }
	if _petConfigMod ~= nil and typeof(_petConfigMod.getSpeciesByWorld) == "function" then
		local ok, list = pcall(_petConfigMod.getSpeciesByWorld, worldId, false)
		if ok and typeof(list) == "table" and #list > 0 then
			return list
		end
	end
	return FALLBACK_SPECIES_BY_WORLD[worldId] or FALLBACK_SPECIES_BY_WORLD["w1"]
end

local function resolveSpeciesDef(speciesId: string, worldId: PlayableWorldId): PetSpeciesFallback
	if _petConfigMod ~= nil and typeof(_petConfigMod.tryGetPetSpecies) == "function" then
		local ok, sp = pcall(_petConfigMod.tryGetPetSpecies, speciesId)
		if ok and typeof(sp) == "table" then
			return sp
		end
	end
	local pool = getWorldSpeciesPool(worldId)
	for i = 1, #pool do
		if pool[i].id == speciesId then
			return pool[i]
		end
	end
	return pool[1]
end

local function resolvePetModelOptions(sp: any, mutation: string?): { [string]: any }
	local petColors = sp.colors
	local resolvedHex = if typeof(petColors) == "table"
			and typeof(petColors.primary) == "string"
		then petColors.primary
		else (sp.colorHex or "#38BDF8")
	return {
		colorHex = resolvedHex,
		secondaryColorHex = if typeof(petColors) == "table" then petColors.secondary else nil,
		accentColorHex = if typeof(petColors) == "table" then petColors.accent else nil,
		emissiveColorHex = if typeof(petColors) == "table" then petColors.emissive else nil,
		skeleton = sp.skeleton,
		mutation = mutation or "normal",
	}
end

local function resolveCandyAssetId(
	entityId: string,
	worldId: PlayableWorldId,
	isGolden: boolean
): string
	if isGolden then
		return "golden_star_candy"
	end
	local tailByte = if #entityId > 0 then string.byte(entityId, #entityId) else 0
	if tailByte % 2 == 0 then
		return "lollipop_" .. worldId
	end
	return "wrapped_candy_" .. worldId
end

local function publishHudAttributes(): ()
	local localPlayer = Players.LocalPlayer
	if localPlayer == nil then
		return
	end
	local roundedDiam = math.floor(_diameter * 10 + 0.5) / 10
	if roundedDiam ~= _lastPubDiam then
		_lastPubDiam = roundedDiam
		localPlayer:SetAttribute("SnowballDiameterMeters", roundedDiam)
		localPlayer:SetAttribute("SnowballDiameterStuds", roundedDiam * STUDS_PER_METER)
	end
	local stuckCount = #_stuckPets
	if stuckCount ~= _lastPubStuck then
		_lastPubStuck = stuckCount
		localPlayer:SetAttribute("SnowballStuckCount", stuckCount)
	end
	if _maxStickCapacity ~= _lastPubCap then
		_lastPubCap = _maxStickCapacity
		localPlayer:SetAttribute("SnowballMaxCapacity", _maxStickCapacity)
	end
	if _locomotionMode ~= _lastPubMode then
		_lastPubMode = _locomotionMode
		localPlayer:SetAttribute("LocomotionMode", _locomotionMode)
	end
	local feverActive = _feverRemainingSec > 0
	if feverActive ~= _lastPubFeverActive then
		_lastPubFeverActive = feverActive
		localPlayer:SetAttribute("FeverActive", feverActive)
	end
	local roundedFever = math.floor(_feverRemainingSec * 10 + 0.5) / 10
	if roundedFever ~= _lastPubFeverRem then
		_lastPubFeverRem = roundedFever
		localPlayer:SetAttribute("FeverRemainingSec", roundedFever)
	end
end

local function getOrCreatePoolFolder(): Folder
	if _clientPoolFolder ~= nil and _clientPoolFolder.Parent ~= nil then
		return _clientPoolFolder
	end
	local activePools = workspace:FindFirstChild("ActivePools")
	local parentInst: Instance = if activePools ~= nil then activePools else workspace
	local existing = parentInst:FindFirstChild("ClientSnowballPool")
	if existing ~= nil and existing:IsA("Folder") then
		_clientPoolFolder = existing
		return existing
	end
	local folder = Instance.new("Folder")
	folder.Name = "ClientSnowballPool"
	folder.Parent = parentInst
	if _janitor ~= nil then
		_janitor:Add(folder, "Destroy")
	end
	_clientPoolFolder = folder
	return folder
end

local function ensureGroundRayParams(): RaycastParams
	local params: RaycastParams
	if _groundRayParams == nil then
		local created = RaycastParams.new()
		created.FilterType = Enum.RaycastFilterType.Exclude
		created.RespectCanCollide = true
		created.IgnoreWater = true
		created.CollisionGroup = AssetContract.COLLISION_GROUPS.SNOWBALLS
		_groundRayParams = created
		params = created
	else
		params = _groundRayParams
	end

	local localPlayer = Players.LocalPlayer
	local char = if localPlayer ~= nil then localPlayer.Character else nil
	if
		char ~= _lastRayCharacter
		or _ballRoot ~= _lastRayBall
		or _clientPoolFolder ~= _lastRayPool
	then
		_lastRayCharacter = char
		_lastRayBall = _ballRoot
		_lastRayPool = _clientPoolFolder
		local excludes: { Instance } = {}
		if _ballRoot ~= nil then
			table.insert(excludes, _ballRoot)
		end
		if _clientPoolFolder ~= nil then
			table.insert(excludes, _clientPoolFolder)
		end
		if char ~= nil then
			table.insert(excludes, char)
		end
		local cloudSea = workspace:FindFirstChild("CloudSea")
		if cloudSea ~= nil then
			table.insert(excludes, cloudSea)
		end
		params.FilterDescendantsInstances = excludes
	end
	return params :: RaycastParams
end

local function isGroundNonFloorInstance(inst: Instance): boolean
	local cur: Instance? = inst
	while cur ~= nil and cur ~= workspace do
		if
			CollectionService:HasTag(cur, AssetContract.TAGS.FRAGILE_WALL)
			or CollectionService:HasTag(cur, "CloudSeaWall")
			or CollectionService:HasTag(cur, AssetContract.TAGS.EASTER_EGG_TRIGGER)
			or CollectionService:HasTag(cur, AssetContract.TAGS.WILD_PET)
			or CollectionService:HasTag(cur, AssetContract.TAGS.CANDY_PICKUP)
			or CollectionService:HasTag(
				cur,
				AssetContract.TAGS.START_ARCH_VISUAL or "StartArchVisual"
			)
		then
			return true
		end
		cur = cur.Parent
	end
	return false
end

-- Exact V6.7 W1 -5.102 deg downhill slope fallback (fwd 84..140m drops 0 -> -20 studs)
local function getAnalyticalFallbackGroundYStuds(
	worldId: PlayableWorldId,
	localForward: number
): number
	if worldId == "w1" then
		if localForward <= 84.0 then
			return 0.0
		elseif localForward >= 140.0 then
			return -20.0
		end
		return -20.0 * ((localForward - 84.0) / 56.0)
	end
	return 0.0
end

local function sampleGroundYStuds(
	worldXStuds: number,
	worldZStuds: number,
	localForward: number,
	referenceYStuds: number?
): (number, boolean)
	local params = ensureGroundRayParams()
	local analyticalY = getAnalyticalFallbackGroundYStuds(_activeWorldId, localForward)
	local originY = math.max((referenceYStuds or analyticalY) + 18.0, 24.0)

	for _ = 1, 6 do
		local hit = workspace:Raycast(
			Vector3.new(worldXStuds, originY, worldZStuds),
			Vector3.new(0, -160, 0),
			params
		)
		if hit == nil then
			break
		end
		if isGroundNonFloorInstance(hit.Instance) or hit.Position.Y > analyticalY + 8.0 then
			originY = hit.Position.Y - 0.1
		else
			return hit.Position.Y, true
		end
	end

	return analyticalY, false
end

local function probePhysicalTrackFloor(): ()
	local wx, wz = ArmCoordinateUtil.armLocalToWorld(_activeArmIndex, 90.0, 0.0)
	local _, didHit = sampleGroundYStuds(wx * STUDS_PER_METER, wz * STUDS_PER_METER, 90.0, 0.0)
	_hasPhysicalTrackFloor = didHit
end

local function ensureSnowballVisual(): ()
	if _ballRoot ~= nil and _ballRoot.Parent ~= nil then
		return
	end

	local root = Instance.new("Model")
	root.Name = "LocalPlayerSnowball"

	local shell = Instance.new("Part")
	shell.Name = "SnowballShell"
	shell.Shape = Enum.PartType.Ball
	shell.Material = Enum.Material.SmoothPlastic
	shell.Color = Color3.fromHex("#FFFFFF")
	shell.TopSurface = Enum.SurfaceType.Smooth
	shell.BottomSurface = Enum.SurfaceType.Smooth
	shell.Anchored = true
	shell.CanCollide = false
	shell.CanQuery = false
	shell.CanTouch = false
	shell.CastShadow = true
	shell.CollisionGroup = AssetContract.COLLISION_GROUPS.SNOWBALLS
	shell.Size = Vector3.one * (_visualDiameter * STUDS_PER_METER)
	shell.PivotOffset = CFrame.identity
	shell.Parent = root

	local spinModel = Instance.new("Model")
	spinModel.Name = "AttachedPets"
	spinModel.Parent = root

	root.PrimaryPart = shell
	root.WorldPivot = CFrame.new(0, 0, 0)
	root.Parent = workspace

	if _janitor ~= nil then
		_janitor:Add(root, "Destroy")
	end

	_ballRoot = root
	_ballShell = shell
	_spinContainer = spinModel
end

local function getCharacterParts(): (Model?, Humanoid?, BasePart?)
	local localPlayer = Players.LocalPlayer
	if localPlayer == nil then
		return nil, nil, nil
	end
	local character = localPlayer.Character
	if character == nil then
		return nil, nil, nil
	end
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	local rootPart = character:FindFirstChild("HumanoidRootPart")
	local hrp: BasePart? = if rootPart ~= nil and rootPart:IsA("BasePart") then rootPart else nil
	return character, humanoid, hrp
end

local function syncCharacterToSnowball(worldCenterStuds: Vector3, visualRadiusStuds: number): ()
	local _, humanoid, hrp = getCharacterParts()
	if hrp == nil or humanoid == nil then
		return
	end

	if _locomotionMode == "rolling" then
		humanoid.AutoRotate = false
		local c = ArmCoordinateUtil.ARM_COS[_activeArmIndex] or 1
		local s = ArmCoordinateUtil.ARM_SIN[_activeArmIndex] or 0
		local backX = s * (visualRadiusStuds + 2.8)
		local backZ = c * (visualRadiusStuds + 2.8)
		local targetPos =
			Vector3.new(worldCenterStuds.X + backX, _groundYStuds + 3.0, worldCenterStuds.Z + backZ)
		local forwardPos = Vector3.new(worldCenterStuds.X, targetPos.Y, worldCenterStuds.Z)
		hrp.AssemblyLinearVelocity = Vector3.zero
		hrp.CFrame = CFrame.lookAt(targetPos, forwardPos)
		_lastSetHrpPos = targetPos
	else
		humanoid.AutoRotate = true
		if not _isAutoRolling then
			_lastSetHrpPos = nil
		end
	end
end

local function clearStuckPetVisuals(): ()
	for i = 1, #_stuckPets do
		local rec = _stuckPets[i]
		if rec.model ~= nil then
			PetAnimator.Unregister(rec.model)
			rec.model:Destroy()
			rec.model = nil
		end
	end
	table.clear(_stuckPets)
end

local function rebuildStuckPetAttachments(): ()
	local container = _spinContainer
	if container == nil then
		return
	end

	local visualLimit = math.min(#_stuckPets, MAX_VISUAL_ATTACHMENTS)
	for i = 1, visualLimit do
		local rec = _stuckPets[i]
		local normal = FIBONACCI_NORMALS[i]
		rec.normal = normal
		rec.localSurfaceCFrame = CFrame.lookAt(Vector3.zero, normal)
			* CFrame.Angles(math.pi * 0.5, 0, 0)

		if rec.model == nil then
			local sp = resolveSpeciesDef(rec.speciesId, _activeWorldId)
			local petModel = AssetResolver.ResolveModel(
				"pet",
				rec.speciesId,
				resolvePetModelOptions(sp, rec.mutation)
			)
			petModel.Name = string.format("StuckPet_%d_%s", i, rec.speciesId)
			petModel.Parent = container
			PetAnimator.Register(petModel, "stuck", true)
			rec.model = petModel
		end
	end
end

local function syncBallTransform(): ()
	ensureSnowballVisual()
	local shell = _ballShell
	local root = _ballRoot
	if shell == nil or root == nil then
		return
	end

	local isWalking = _locomotionMode == "walking"
	shell.Transparency = if isWalking then 1.0 else 0.0
	shell.CastShadow = not isWalking

	local visualDiamStuds = _visualDiameter * STUDS_PER_METER
	local visualRadiusStuds = visualDiamStuds * 0.5
	local squashScale = JuiceController.GetBallSquashScale()
	shell.Size = Vector3.new(
		visualDiamStuds * squashScale.X,
		visualDiamStuds * squashScale.Y,
		visualDiamStuds * squashScale.Z
	)

	local centerStuds = Vector3.new(
		_posX * STUDS_PER_METER,
		_groundYStuds + visualRadiusStuds + _verticalOffset * STUDS_PER_METER,
		_posZ * STUDS_PER_METER
	)
	local ballPivotCF = CFrame.new(centerStuds) * _spinQuat
	shell.CFrame = ballPivotCF

	local attachRadiusStuds = visualRadiusStuds * 0.98
		+ math.clamp(visualRadiusStuds * 0.14, 0.8, 3.0)
	local visualLimit = math.min(#_stuckPets, MAX_VISUAL_ATTACHMENTS)
	for i = 1, visualLimit do
		local rec = _stuckPets[i]
		local petModel = rec.model
		if petModel ~= nil and petModel.Parent ~= nil then
			local targetCF = ballPivotCF
				* CFrame.new(rec.normal * attachRadiusStuds)
				* rec.localSurfaceCFrame
			local primary = petModel.PrimaryPart
			local hasVisual = petModel:FindFirstChild("Visual") ~= nil
			if primary ~= nil and hasVisual then
				primary.CFrame = targetCF
			else
				petModel:PivotTo(targetCF)
			end
		end
	end

	syncCharacterToSnowball(centerStuds, visualRadiusStuds)
end

local function clearFieldPools(): ()
	for i = #_fieldCandies, 1, -1 do
		local c = _fieldCandies[i]
		if c.model ~= nil then
			c.model:Destroy()
		end
		_fieldCandies[i] = nil
	end
	for i = #_fieldPets, 1, -1 do
		local p = _fieldPets[i]
		if p.model ~= nil then
			PetAnimator.Unregister(p.model)
			p.model:Destroy()
		end
		_fieldPets[i] = nil
	end
	table.clear(_serverCandyById)
	table.clear(_serverPetById)
end

local function clearLocalFallbackPools(): ()
	for i = #_fieldCandies, 1, -1 do
		local c = _fieldCandies[i]
		if c.isLocalFallback then
			if c.model ~= nil then
				c.model:Destroy()
			end
			local lastIdx = #_fieldCandies
			_fieldCandies[i] = _fieldCandies[lastIdx]
			_fieldCandies[lastIdx] = nil
		end
	end
	for i = #_fieldPets, 1, -1 do
		local p = _fieldPets[i]
		if p.isLocalFallback then
			if p.model ~= nil then
				PetAnimator.Unregister(p.model)
				p.model:Destroy()
			end
			local lastIdx = #_fieldPets
			_fieldPets[i] = _fieldPets[lastIdx]
			_fieldPets[lastIdx] = nil
		end
	end
end

local function pickSpawnPositionMeters(armIndex: number, zoneTier: number): (number, number, number)
	-- Strictly inside [68m, 224m] (NO_SPAWN_MIN_FORWARD = 68.0) and safe lateral margin
	local minF: number
	local maxF: number
	if zoneTier == 0 then
		minF = 68.5
		maxF = 114.0
	elseif zoneTier == 1 then
		minF = 116.0
		maxF = 168.0
	else
		minF = 170.0
		maxF = 220.0
	end

	for attempt = 1, 4 do
		local localForward = minF + _rng:NextNumber() * (maxF - minF)
		local rawHalfW = math.max(4.0, ArmCoordinateUtil.trackHalfWidth(localForward) - 3.0)
		local safeHalfW = if _hasPhysicalTrackFloor and attempt > 1
			then math.min(rawHalfW, 34.0)
			else rawHalfW
		local localLateral = (_rng:NextNumber() * 2.0 - 1.0) * safeHalfW
		local wx, wz = ArmCoordinateUtil.armLocalToWorld(armIndex, localForward, localLateral)
		local gy, didHit =
			sampleGroundYStuds(wx * STUDS_PER_METER, wz * STUDS_PER_METER, localForward, 0.0)
		if not _hasPhysicalTrackFloor or didHit or attempt == 4 then
			return wx, wz, gy
		end
	end

	local wx, wz = ArmCoordinateUtil.armLocalToWorld(armIndex, (minF + maxF) * 0.5, 0.0)
	local gy =
		sampleGroundYStuds(wx * STUDS_PER_METER, wz * STUDS_PER_METER, (minF + maxF) * 0.5, 0.0)
	return wx, wz, gy
end

local function pickWeightedSpecies(
	pool: { PetSpeciesFallback },
	zoneTier: number
): PetSpeciesFallback
	local totalWeight = 0
	for i = 1, #pool do
		local sp = pool[i]
		if sp.zoneTier == zoneTier then
			totalWeight += sp.spawnWeight
		end
	end
	if totalWeight <= 0 then
		for i = 1, #pool do
			totalWeight += pool[i].spawnWeight
		end
		local roll = _rng:NextNumber() * totalWeight
		for i = 1, #pool do
			roll -= pool[i].spawnWeight
			if roll <= 0 then
				return pool[i]
			end
		end
		return pool[1]
	end

	local roll = _rng:NextNumber() * totalWeight
	for i = 1, #pool do
		local sp = pool[i]
		if sp.zoneTier == zoneTier then
			roll -= sp.spawnWeight
			if roll <= 0 then
				return sp
			end
		end
	end
	return pool[1]
end

local function onServerAnchorRemoved(anchor: Instance): ()
	local entityIdAttr = anchor:GetAttribute("EntityId")
	local entityId = if typeof(entityIdAttr) == "string" and entityIdAttr ~= ""
		then entityIdAttr
		else anchor.Name

	local candy = _serverCandyById[entityId]
	if candy ~= nil then
		_serverCandyById[entityId] = nil
		if candy.model ~= nil then
			candy.model:Destroy()
			candy.model = nil
		end
		local idx = table.find(_fieldCandies, candy)
		if idx ~= nil then
			local lastIdx = #_fieldCandies
			_fieldCandies[idx] = _fieldCandies[lastIdx]
			_fieldCandies[lastIdx] = nil
		end
	end

	local pet = _serverPetById[entityId]
	if pet ~= nil then
		_serverPetById[entityId] = nil
		if pet.model ~= nil then
			PetAnimator.Unregister(pet.model)
			pet.model:Destroy()
			pet.model = nil
		end
		local idx = table.find(_fieldPets, pet)
		if idx ~= nil then
			local lastIdx = #_fieldPets
			_fieldPets[idx] = _fieldPets[lastIdx]
			_fieldPets[lastIdx] = nil
		end
	end
end

local function onServerAnchorAdded(anchor: Instance): ()
	if not anchor:IsA("BasePart") then
		return
	end
	local pickupKind = anchor:GetAttribute("PickupKind")
	if pickupKind ~= "candy" and pickupKind ~= "pet" then
		return
	end

	local worldAttr = anchor:GetAttribute("WorldId")
	local anchorWorld: PlayableWorldId = if worldAttr == "w1"
			or worldAttr == "w2"
			or worldAttr == "w3"
			or worldAttr == "w4"
		then worldAttr :: PlayableWorldId
		else _activeWorldId
	if anchorWorld ~= _activeWorldId then
		return
	end

	if not _serverPoolBound then
		_serverPoolBound = true
		clearLocalFallbackPools()
	end

	local entityIdAttr = anchor:GetAttribute("EntityId")
	local entityId = if typeof(entityIdAttr) == "string" and entityIdAttr ~= ""
		then entityIdAttr
		else anchor.Name

	local fwdAttr = anchor:GetAttribute("LocalForward")
	local latAttr = anchor:GetAttribute("LocalLateral")
	local localForward: number
	local localLateral: number
	if typeof(fwdAttr) == "number" and typeof(latAttr) == "number" then
		localForward = fwdAttr
		localLateral = latAttr
	else
		local _, _, _, f, l = ArmCoordinateUtil.worldToArmLocalTuple(
			anchor.Position.X / STUDS_PER_METER,
			anchor.Position.Z / STUDS_PER_METER
		)
		localForward = f
		localLateral = l
	end

	local wx, wz = ArmCoordinateUtil.armLocalToWorld(_activeArmIndex, localForward, localLateral)
	local gy = sampleGroundYStuds(wx * STUDS_PER_METER, wz * STUDS_PER_METER, localForward, 0.0)
	local poolFolder = getOrCreatePoolFolder()
	local worldDef = WorldConfig.WORLDS[_activeWorldId]

	if pickupKind == "candy" then
		if _serverCandyById[entityId] ~= nil or #_fieldCandies >= MAX_CANDIES_PER_ARM then
			return
		end
		_fieldSeed += 1
		local isGoldenAttr = anchor:GetAttribute("IsGolden")
		local isGolden = if typeof(isGoldenAttr) == "boolean"
			then isGoldenAttr
			else string.find(string.lower(entityId), "gold", 1, true) ~= nil
		local baseFoodGain = if worldDef ~= nil
				and typeof((worldDef :: any).foodDiameterGain) == "number"
			then (worldDef :: any).foodDiameterGain :: number
			else 0.45
		local accentHex = if worldDef ~= nil then worldDef.accentColorHex else "#FB7185"
		local candyAssetId = resolveCandyAssetId(entityId, _activeWorldId, isGolden)
		local candyModel = AssetResolver.ResolveModel("candy", candyAssetId, {
			colorHex = if isGolden then "#FACC15" else accentHex,
		})
		candyModel.Name = "Candy_" .. entityId
		candyModel:PivotTo(CFrame.new(wx * STUDS_PER_METER, gy + 2.2, wz * STUDS_PER_METER))
		candyModel.Parent = poolFolder

		local entity: FieldCandyEntity = {
			id = _fieldSeed,
			serverEntityId = entityId,
			isLocalFallback = false,
			worldId = _activeWorldId,
			armIndex = _activeArmIndex,
			posX = wx,
			posZ = wz,
			groundYStuds = gy,
			isGolden = isGolden,
			diameterGain = baseFoodGain * (if isGolden then 3.0 else 1.0),
			beingPulled = false,
			phase = _rng:NextNumber() * math.pi * 2.0,
			model = candyModel,
		}
		_serverCandyById[entityId] = entity
		table.insert(_fieldCandies, entity)
	else
		if _serverPetById[entityId] ~= nil or #_fieldPets >= MAX_PETS_PER_ARM then
			return
		end
		_fieldSeed += 1
		local speciesAttr = anchor:GetAttribute("SpeciesId")
		local speciesId = if typeof(speciesAttr) == "string" and speciesAttr ~= ""
			then speciesAttr
			else "w1_penguin"
		local mutationAttr = anchor:GetAttribute("Mutation")
		local mutation = if typeof(mutationAttr) == "string" and mutationAttr ~= ""
			then mutationAttr
			else "normal"

		local sp = resolveSpeciesDef(speciesId, _activeWorldId)
		local petModel =
			AssetResolver.ResolveModel("pet", sp.id, resolvePetModelOptions(sp, mutation))
		petModel.Name = string.format("WildPet_%s_%s", entityId, sp.id)
		local heading = _rng:NextNumber() * math.pi * 2.0
		local cf = CFrame.new(wx * STUDS_PER_METER, gy + 1.6, wz * STUDS_PER_METER)
			* CFrame.Angles(0, heading, 0)
		petModel:PivotTo(cf)
		petModel.Parent = poolFolder
		PetAnimator.Register(petModel, "run", false)
		PetAnimator.SetWorldOrigin(petModel, cf)

		local entity: FieldPetEntity = {
			id = _fieldSeed,
			serverEntityId = entityId,
			isLocalFallback = false,
			worldId = _activeWorldId,
			armIndex = _activeArmIndex,
			species = sp,
			mutation = mutation,
			posX = wx,
			posZ = wz,
			groundYStuds = gy,
			originX = wx,
			originZ = wz,
			heading = heading,
			wanderTimer = 1.0 + _rng:NextNumber() * 2.0,
			stunnedUntil = 0.0,
			beingPulled = false,
			model = petModel,
		}
		_serverPetById[entityId] = entity
		table.insert(_fieldPets, entity)
	end
end

local function bindServerPool(armIndex: number): ()
	if _poolWatchJanitor ~= nil then
		_poolWatchJanitor:Cleanup()
	else
		_poolWatchJanitor = JanitorModule.new()
	end
	_serverPoolBound = false
	_serverPoolWaitStart = _elapsedTime

	local armFolderName = "Arm_" .. tostring(armIndex)

	local function attachToArmFolder(armFolder: Instance): ()
		if _poolWatchJanitor == nil then
			return
		end
		_poolWatchJanitor:Add(armFolder.ChildAdded:Connect(onServerAnchorAdded), "Disconnect")
		_poolWatchJanitor:Add(armFolder.ChildRemoved:Connect(onServerAnchorRemoved), "Disconnect")
		local children = armFolder:GetChildren()
		for i = 1, #children do
			onServerAnchorAdded(children[i])
		end
	end

	local function attachToActivePools(pools: Instance): ()
		if _poolWatchJanitor == nil then
			return
		end
		local existingArm = pools:FindFirstChild(armFolderName)
		if existingArm ~= nil then
			attachToArmFolder(existingArm)
		else
			_poolWatchJanitor:Add(
				pools.ChildAdded:Connect(function(child: Instance)
					if child.Name == armFolderName then
						attachToArmFolder(child)
					end
				end),
				"Disconnect"
			)
		end
	end

	local activePools = workspace:FindFirstChild("ActivePools")
	if activePools ~= nil then
		attachToActivePools(activePools)
	else
		_poolWatchJanitor:Add(
			workspace.ChildAdded:Connect(function(child: Instance)
				if child.Name == "ActivePools" then
					attachToActivePools(child)
				end
			end),
			"Disconnect"
		)
	end
end

local function ensureFieldPopulation(): ()
	if _serverPoolBound then
		return
	end
	-- Wait briefly for server Workspace/ActivePools/Arm_<idx> anchors before spawning local fallback
	if _elapsedTime - _serverPoolWaitStart < 2.0 then
		return
	end

	local poolFolder = getOrCreatePoolFolder()
	local worldDef = WorldConfig.WORLDS[_activeWorldId]
	local accentHex = if worldDef ~= nil then worldDef.accentColorHex else "#FB7185"

	-- 1. Local fallback candies (only when server pool is absent)
	local baseFoodGain = if worldDef ~= nil
			and typeof((worldDef :: any).foodDiameterGain) == "number"
		then (worldDef :: any).foodDiameterGain :: number
		else 0.45
	local candyGoal = math.min(TARGET_CANDIES_PER_ARM, MAX_CANDIES_PER_ARM)
	while #_fieldCandies < candyGoal do
		_fieldSeed += 1
		local tier = (_fieldSeed - 1) % 3
		local wx, wz, gy = pickSpawnPositionMeters(_activeArmIndex, tier)
		local isGolden = _rng:NextNumber() < 0.14
		local candyAssetId = resolveCandyAssetId(tostring(_fieldSeed), _activeWorldId, isGolden)
		local candyModel = AssetResolver.ResolveModel("candy", candyAssetId, {
			colorHex = if isGolden then "#FACC15" else accentHex,
		})
		candyModel.Name = string.format("Candy_%d", _fieldSeed)
		candyModel:PivotTo(CFrame.new(wx * STUDS_PER_METER, gy + 2.2, wz * STUDS_PER_METER))
		candyModel.Parent = poolFolder

		table.insert(_fieldCandies, {
			id = _fieldSeed,
			serverEntityId = nil,
			isLocalFallback = true,
			worldId = _activeWorldId,
			armIndex = _activeArmIndex,
			posX = wx,
			posZ = wz,
			groundYStuds = gy,
			isGolden = isGolden,
			diameterGain = baseFoodGain * (if isGolden then 3.0 else 1.0),
			beingPulled = false,
			phase = _rng:NextNumber() * math.pi * 2.0,
			model = candyModel,
		})
	end

	-- 2. Local fallback wild pets (only when server pool is absent)
	local petGoal = math.min(TARGET_PETS_PER_ARM, MAX_PETS_PER_ARM)
	if #_fieldPets < petGoal then
		local speciesPool = getWorldSpeciesPool(_activeWorldId)
		while #_fieldPets < petGoal do
			_fieldSeed += 1
			local tier = #_fieldPets % 3
			local sp = pickWeightedSpecies(speciesPool, tier)
			local wx, wz, gy = pickSpawnPositionMeters(_activeArmIndex, sp.zoneTier)
			local petModel =
				AssetResolver.ResolveModel("pet", sp.id, resolvePetModelOptions(sp, "normal"))
			petModel.Name = string.format("WildPet_%d_%s", _fieldSeed, sp.id)
			local heading = _rng:NextNumber() * math.pi * 2.0
			local cf = CFrame.new(wx * STUDS_PER_METER, gy + 1.6, wz * STUDS_PER_METER)
				* CFrame.Angles(0, heading, 0)
			petModel:PivotTo(cf)
			petModel.Parent = poolFolder
			PetAnimator.Register(petModel, "run", false)
			PetAnimator.SetWorldOrigin(petModel, cf)

			table.insert(_fieldPets, {
				id = _fieldSeed,
				serverEntityId = nil,
				isLocalFallback = true,
				worldId = _activeWorldId,
				armIndex = _activeArmIndex,
				species = sp,
				mutation = "normal",
				posX = wx,
				posZ = wz,
				groundYStuds = gy,
				originX = wx,
				originZ = wz,
				heading = heading,
				wanderTimer = 1.0 + _rng:NextNumber() * 2.0,
				stunnedUntil = 0.0,
				beingPulled = false,
				model = petModel,
			})
		end
	end
end

local function getCachedRemote(channelName: string): RemoteEvent?
	local remotes = ReplicatedStorage:FindFirstChild("Remotes")
	if remotes == nil then
		return nil
	end
	local remote = remotes:FindFirstChild(channelName)
	if remote ~= nil and remote:IsA("RemoteEvent") then
		return remote
	end
	return nil
end

local function sendTrackPickupRemote(
	pickupKind: "candy" | "pet",
	entityId: string,
	posX: number,
	posZ: number
): ()
	local remote = getCachedRemote(NetContract.C2S.RequestTrackPickup)
	if remote == nil then
		return
	end
	local _, _, _, rawFwd, rawLat = ArmCoordinateUtil.worldToArmLocalTuple(posX, posZ)
	local clampedFwd = math.clamp(rawFwd, 58.0, 232.0)
	local clampedLat = math.clamp(rawLat, -80.0, 80.0)
	remote:FireServer({
		pickupKind = pickupKind,
		worldId = _activeWorldId,
		localForward = clampedFwd,
		localLateral = clampedLat,
		entityId = entityId,
	})
end

local function resolveCanonicalWallId(wallInst: Instance, wallForward: number): (string, number?)
	local attrId = wallInst:GetAttribute("WallId")
	local worldDef = WorldConfig.WORLDS[_activeWorldId]
	if
		worldDef ~= nil
		and typeof(worldDef.fragileWalls) == "table"
		and #worldDef.fragileWalls > 0
	then
		if typeof(attrId) == "string" and attrId ~= "" then
			for i = 1, #worldDef.fragileWalls do
				local w = worldDef.fragileWalls[i]
				if w.id == attrId then
					return w.id, w.requiredDiameter
				end
			end
			return attrId, nil
		end
		local bestWall = worldDef.fragileWalls[1]
		local bestDist = math.huge
		for i = 1, #worldDef.fragileWalls do
			local w = worldDef.fragileWalls[i]
			local d = math.abs(w.localForward - wallForward)
			if d < bestDist then
				bestDist = d
				bestWall = w
			end
		end
		return bestWall.id, bestWall.requiredDiameter
	end
	if typeof(attrId) == "string" and attrId ~= "" then
		return attrId, nil
	end
	return wallInst.Name, nil
end

local function sendBreakWallRemote(wallId: string, localForward: number): ()
	local breakChannel = (NetContract.C2S :: any).RequestBreakFragileWall
	if typeof(breakChannel) ~= "string" then
		return
	end
	local remote = getCachedRemote(breakChannel)
	if remote == nil then
		return
	end
	remote:FireServer({
		wallId = wallId,
		localForward = math.clamp(localForward, 60.0, 230.0),
	})
end

local function hideBrokenWallInstance(wallInst: Instance): ()
	if wallInst:IsA("BasePart") then
		table.insert(_hiddenWallParts, {
			part = wallInst,
			transparency = wallInst.Transparency,
			canCollide = wallInst.CanCollide,
		})
		wallInst.Transparency = 1
		wallInst.CanCollide = false
	end
	local descendants = wallInst:GetDescendants()
	for i = 1, #descendants do
		local desc = descendants[i]
		if desc:IsA("BasePart") then
			table.insert(_hiddenWallParts, {
				part = desc,
				transparency = desc.Transparency,
				canCollide = desc.CanCollide,
			})
			desc.Transparency = 1
			desc.CanCollide = false
		elseif desc:IsA("LayerCollector") then
			desc.Enabled = false
		end
	end
end

local function restoreBrokenWallInstances(): ()
	for i = #_hiddenWallParts, 1, -1 do
		local item = _hiddenWallParts[i]
		local parentModel = item.part.Parent
		if parentModel ~= nil then
			item.part.Transparency = item.transparency
			item.part.CanCollide = item.canCollide
			for _, child in ipairs(parentModel:GetDescendants()) do
				if child:IsA("LayerCollector") then
					child.Enabled = true
				end
			end
		end
		_hiddenWallParts[i] = nil
	end
end

local function canOccupyRollingPosition(
	tryX: number,
	tryZ: number,
	radiusMeters: number
): (boolean, number?)
	local zone, _hubSub, armIndex, localForward, localLateral, _radDist, halfWidth =
		ArmCoordinateUtil.worldToArmLocalTuple(tryX, tryZ)

	if zone == "cloud_sea_oob" then
		return false, localLateral
	end

	if armIndex ~= nil and armIndex ~= _activeArmIndex then
		return false, localLateral
	end

	if armIndex ~= nil then
		if halfWidth > 0 and math.abs(localLateral) + radiusMeters * 0.65 > halfWidth then
			return false, localLateral
		end
		if localForward + radiusMeters > ArmCoordinateUtil.TRACK_END_FORWARD then
			return false, localLateral
		end
	end

	-- Physical CloudSeaWall spherecast guard & V6.7 slimmed floor edge check
	local stepDxStuds = (tryX - _posX) * STUDS_PER_METER
	local stepDzStuds = (tryZ - _posZ) * STUDS_PER_METER
	local stepLenStuds = math.sqrt(stepDxStuds * stepDxStuds + stepDzStuds * stepDzStuds)
	if stepLenStuds > 1e-3 then
		local params = ensureGroundRayParams()
		local castRadius = math.clamp(radiusMeters * STUDS_PER_METER * 0.55, 1.5, 4.5)
		local originStuds = Vector3.new(
			_posX * STUDS_PER_METER,
			_groundYStuds + castRadius + 2.0,
			_posZ * STUDS_PER_METER
		)
		local hit = workspace:Spherecast(
			originStuds,
			castRadius,
			Vector3.new(stepDxStuds, 0, stepDzStuds),
			params
		)
		if hit ~= nil then
			local inst = hit.Instance
			local isWall = inst.CollisionGroup == AssetContract.COLLISION_GROUPS.CLOUD_SEA_WALL
				or CollectionService:HasTag(inst, "CloudSeaWall")
				or (inst.Parent ~= nil and CollectionService:HasTag(inst.Parent, "CloudSeaWall"))
			if isWall then
				return false, localLateral
			end
		end
	end

	if _hasPhysicalTrackFloor and zone == "track" then
		local _, didHitFloor = sampleGroundYStuds(
			tryX * STUDS_PER_METER,
			tryZ * STUDS_PER_METER,
			localForward,
			_groundYStuds
		)
		if not didHitFloor then
			return false, localLateral
		end
	end

	-- Fragile wall blocking check when rolling on active arm (airborne FlyHome arcs >= 3.0m clear overhead)
	-- Prefer live V6.7 FragileWall instances (with ThresholdStuds attribute), fallback to WorldConfig
	if zone == "track" and armIndex == _activeArmIndex and _verticalOffset < 3.0 then
		local taggedWalls = CollectionService:GetTagged(AssetContract.TAGS.FRAGILE_WALL)
		local usedLiveWalls = false
		local tryXStuds = tryX * STUDS_PER_METER
		local tryZStuds = tryZ * STUDS_PER_METER
		local radiusStuds = radiusMeters * STUDS_PER_METER

		for wIdx = 1, #taggedWalls do
			local wallInst = taggedWalls[wIdx]
			if wallInst:IsDescendantOf(workspace) then
				local wallCF: CFrame
				local wallSize: Vector3
				if wallInst:IsA("Model") then
					wallCF, wallSize = wallInst:GetBoundingBox()
				elseif wallInst:IsA("BasePart") then
					wallCF = wallInst.CFrame
					wallSize = wallInst.Size
				else
					continue
				end

				local _, _, wallArm, wallFwd = ArmCoordinateUtil.worldToArmLocalTuple(
					wallCF.Position.X / STUDS_PER_METER,
					wallCF.Position.Z / STUDS_PER_METER
				)
				if wallArm == _activeArmIndex then
					usedLiveWalls = true
					local wallKey = wallInst:GetFullName()
					local canonicalWallId, configReqDiam = resolveCanonicalWallId(wallInst, wallFwd)
					if _brokenWallIds[canonicalWallId] then
						if not _brokenWallIds[wallKey] then
							_brokenWallIds[wallKey] = true
							hideBrokenWallInstance(wallInst)
						end
					elseif not _brokenWallIds[wallKey] then
						local localPos = wallCF:PointToObjectSpace(
							Vector3.new(tryXStuds, wallCF.Position.Y, tryZStuds)
						)
						local halfW = wallSize.X * 0.5 + radiusStuds * 0.75
						local halfD = wallSize.Z * 0.5 + radiusStuds * 0.75
						if math.abs(localPos.X) < halfW and math.abs(localPos.Z) < halfD then
							local threshAttr = wallInst:GetAttribute("ThresholdStuds")
							local attrReqDiam = if typeof(threshAttr) == "number"
								then threshAttr / STUDS_PER_METER
								else 3.0
							local reqDiameter = if configReqDiam ~= nil
								then math.max(attrReqDiam, configReqDiam)
								else attrReqDiam
							if _diameter >= reqDiameter then
								_brokenWallIds[wallKey] = true
								_brokenWallIds[canonicalWallId] = true
								hideBrokenWallInstance(wallInst)
								_boostMultiplier = math.max(_boostMultiplier, 1.45)
								_boostRemainingSec = math.max(_boostRemainingSec, 2.5)
								sendBreakWallRemote(canonicalWallId, wallFwd)
								SnowballController.OnBreakFragileWall:Fire(
									canonicalWallId,
									wallCF.Position
								)
							else
								if _obstacleRejectCooldownSec <= 0 then
									_obstacleRejectCooldownSec = 0.75
									SnowballController.OnRejectObstacle:Fire(
										reqDiameter,
										_diameter,
										wallCF.Position
									)
								end
								return false, nil
							end
						end
					end
				end
			end
		end

		if not usedLiveWalls then
			local worldDef = WorldConfig.WORLDS[_activeWorldId]
			if worldDef ~= nil then
				local walls = worldDef.fragileWalls
				for i = 1, #walls do
					local wall = walls[i]
					if not _brokenWallIds[wall.id] then
						local wallCenterLat = wall.lateralOffsetRatio * halfWidth
						local wallHalfW = halfWidth * wall.widthCoverageRatio
						local halfDepth = 2.0 + radiusMeters
						if
							math.abs(localForward - wall.localForward) < halfDepth
							and math.abs(localLateral - wallCenterLat)
								< (wallHalfW + radiusMeters * 0.7)
						then
							if _diameter >= wall.requiredDiameter then
								_brokenWallIds[wall.id] = true
								_boostMultiplier = math.max(_boostMultiplier, wall.boostMultiplier)
								_boostRemainingSec =
									math.max(_boostRemainingSec, wall.boostDurationSec)
								local wx, wz = ArmCoordinateUtil.armLocalToWorld(
									_activeArmIndex,
									wall.localForward,
									wallCenterLat
								)
								sendBreakWallRemote(wall.id, wall.localForward)
								SnowballController.OnBreakFragileWall:Fire(
									wall.id,
									Vector3.new(
										wx * STUDS_PER_METER,
										_groundYStuds + 10.0,
										wz * STUDS_PER_METER
									)
								)
							else
								if _obstacleRejectCooldownSec <= 0 then
									_obstacleRejectCooldownSec = 0.75
									local wx, wz = ArmCoordinateUtil.armLocalToWorld(
										_activeArmIndex,
										wall.localForward,
										wallCenterLat
									)
									SnowballController.OnRejectObstacle:Fire(
										wall.requiredDiameter,
										_diameter,
										Vector3.new(
											wx * STUDS_PER_METER,
											_groundYStuds + 10.0,
											wz * STUDS_PER_METER
										)
									)
								end
								return false, nil
							end
						end
					end
				end
			end
		end
	end

	return true, nil
end

local function sendCashoutRemote(localForward: number): ()
	local remotes = ReplicatedStorage:FindFirstChild("Remotes")
	if remotes == nil then
		return
	end
	local remote = remotes:FindFirstChild(NetContract.C2S.RequestCashoutPop)
	if remote ~= nil and remote:IsA("RemoteEvent") then
		remote:FireServer({
			clientForward = localForward,
		})
	end
end

function SnowballController.CashoutAtArmPad(localForward: number?): RecallPopPayload?
	if #_stuckPets == 0 and _stuckFoodCount == 0 then
		return nil
	end

	local petsCopy: { { speciesId: string, mutation: string } } = table.create(#_stuckPets)
	for i = 1, #_stuckPets do
		local rec = _stuckPets[i]
		petsCopy[i] = {
			speciesId = rec.speciesId,
			mutation = rec.mutation,
		}
	end

	local payload: RecallPopPayload = {
		stuckPets = petsCopy,
		stuckFoodCount = _stuckFoodCount,
		diameter = _diameter,
		popWorldPosStuds = Vector3.new(
			_posX * STUDS_PER_METER,
			_visualDiameter * STUDS_PER_METER * 0.5,
			_posZ * STUDS_PER_METER
		),
		armIndex = _activeArmIndex,
		worldId = _activeWorldId,
		feverActive = _feverRemainingSec > 0,
	}

	clearStuckPetVisuals()
	_stuckFoodCount = 0
	_stickComboCount = 0
	_stickComboResetTimer = 0
	_flyHomeRemainingSec = 0
	table.clear(_brokenWallIds)
	restoreBrokenWallInstances()

	_diameter = getFloorDiameter(_activeWorldId)
	_visualDiameter = _diameter * 0.72
	_lastClientCashoutClock = os.clock()

	-- Sync character HRP inside cashout zone before firing RequestCashoutPop (prevents high-speed FlyHome latency mismatch)
	local _, _, hrp = getCharacterParts()
	if hrp ~= nil then
		hrp.AssemblyLinearVelocity = Vector3.zero
		hrp.CFrame =
			CFrame.new(_posX * STUDS_PER_METER, _groundYStuds + 3.0, _posZ * STUDS_PER_METER)
	end

	sendCashoutRemote(localForward or ArmCoordinateUtil.HYSTERESIS.ROLL_TO_WALK_CASHOUT_FORWARD)
	SnowballController.OnRecallPop:Fire(payload)
	syncBallTransform()
	publishHudAttributes()

	return payload
end

function SnowballController.SetLocomotionMode(mode: LocomotionMode, silent: boolean?): ()
	if _locomotionMode == mode then
		return
	end
	_locomotionMode = mode
	if mode == "rolling" then
		local floorD = getFloorDiameter(_activeWorldId)
		if _diameter < floorD then
			_diameter = floorD
		end
		_visualDiameter = _diameter
	else
		_flyHomeRemainingSec = 0.0
		local _, _, hrp = getCharacterParts()
		if hrp ~= nil then
			hrp.AssemblyLinearVelocity = Vector3.zero
		end
	end
	syncBallTransform()
	publishHudAttributes()
	if silent ~= true then
		SnowballController.OnLocomotionModeChanged:Fire(mode)
	end
end

function SnowballController.SetAssignedArm(armIndex: number, worldId: PlayableWorldId?): ()
	local clampedArm = math.clamp(math.floor(armIndex), 0, 3)
	local nextWorld: PlayableWorldId = if worldId ~= nil then worldId else _activeWorldId
	local changed = clampedArm ~= _activeArmIndex or nextWorld ~= _activeWorldId
	_activeArmIndex = clampedArm
	_activeWorldId = nextWorld

	if changed or _poolWatchJanitor == nil then
		probePhysicalTrackFloor()
		clearFieldPools()
		table.clear(_brokenWallIds)
		restoreBrokenWallInstances()
		bindServerPool(_activeArmIndex)
		ensureFieldPopulation()
		if changed then
			SnowballController.OnWorldTrackSwapped:Fire(_activeArmIndex, _activeWorldId)
		end
	end
end

function SnowballController.SnapToArmSpawn(armIndex: number?, worldId: PlayableWorldId?): ()
	local targetArm = if armIndex ~= nil
		then math.clamp(math.floor(armIndex), 0, 3)
		else _activeArmIndex
	local targetWorld: PlayableWorldId = if worldId ~= nil then worldId else _activeWorldId
	SnowballController.SetAssignedArm(targetArm, targetWorld)
	probePhysicalTrackFloor()

	local wx, wz =
		ArmCoordinateUtil.armLocalToWorld(targetArm, WorldConfig.SPAWN_LOCAL_FORWARD, 0.0)
	_posX = wx
	_posZ = wz
	_velX = 0.0
	_velZ = 0.0
	_verticalOffset = 0.0
	_verticalVelocity = 0.0
	_groundYStuds = sampleGroundYStuds(
		wx * STUDS_PER_METER,
		wz * STUDS_PER_METER,
		WorldConfig.SPAWN_LOCAL_FORWARD,
		0.0
	)
	_diameter = getFloorDiameter(targetWorld)
	_visualDiameter = _diameter
	_lastSetHrpPos = nil
	SnowballController.SetLocomotionMode("walking", true)

	local _, _, hrp = getCharacterParts()
	if hrp ~= nil then
		local lookX, lookZ = ArmCoordinateUtil.armLocalToWorld(targetArm, 62.0, 0.0)
		local spawnStuds =
			Vector3.new(wx * STUDS_PER_METER, _groundYStuds + 4.0, wz * STUDS_PER_METER)
		local lookStuds =
			Vector3.new(lookX * STUDS_PER_METER, _groundYStuds + 4.0, lookZ * STUDS_PER_METER)
		hrp.AssemblyLinearVelocity = Vector3.zero
		hrp.CFrame = CFrame.lookAt(spawnStuds, lookStuds)
	end

	local originAngle = ArmCoordinateUtil.ARM_ORIGIN_ANGLES[targetArm] or 0.0
	CameraController.SnapImmediate(originAngle, 0.36)
	syncBallTransform()
end

function SnowballController.SetAutoRolling(enabled: boolean): ()
	_isAutoRolling = enabled
end

function SnowballController.SetMaxStickCapacity(capacity: number): ()
	_maxStickCapacity = math.max(1, math.floor(capacity))
end

function SnowballController.SetUpgradeLevels(
	initialRadiusLv: number,
	rollGrowthLv: number,
	moveSpeedLv: number,
	staminaBootsLv: number
): ()
	_initialRadiusLevel = math.max(1, math.floor(initialRadiusLv))
	_rollGrowthLevel = math.max(1, math.floor(rollGrowthLv))
	_moveSpeedLevel = math.max(1, math.floor(moveSpeedLv))
	_staminaBootsLevel = math.max(1, math.floor(staminaBootsLv))
end

function SnowballController.TriggerSprint(): boolean
	if _sprintCooldownSec > 0 then
		return false
	end
	local _, _, _, sprintCd = getUpgradeValues()
	_sprintActiveSec = SPRINT_DURATION_SEC
	_sprintCooldownSec = sprintCd
	SnowballController.OnSprintStarted:Fire(
		Vector3.new(_posX * STUDS_PER_METER, 2.0, _posZ * STUDS_PER_METER)
	)
	return true
end

function SnowballController.GetState(): SnowballState
	return {
		diameter = _diameter,
		radius = _diameter * 0.5,
		stuckPetCount = #_stuckPets,
		maxStickCapacity = _maxStickCapacity,
		stuckFoodCount = _stuckFoodCount,
		boostRemainingSec = math.max(_boostRemainingSec, _sprintActiveSec),
		sprintCooldownSec = _sprintCooldownSec,
		isAutoRolling = _isAutoRolling,
		locomotionMode = _locomotionMode,
		activeArmIndex = _activeArmIndex,
		activeWorldId = _activeWorldId,
		feverActive = _feverRemainingSec > 0,
		feverComboCount = _stickComboCount,
		feverRemainingSec = _feverRemainingSec,
	}
end

function SnowballController.GetCameraTarget(): (Vector3, number, string)
	local visualRadiusStuds = _visualDiameter * STUDS_PER_METER * 0.5
	local centerY = if _locomotionMode == "walking"
		then _groundYStuds + 3.0
		else _groundYStuds + visualRadiusStuds + _verticalOffset * STUDS_PER_METER
	return Vector3.new(_posX * STUDS_PER_METER, centerY, _posZ * STUDS_PER_METER),
		_visualDiameter,
		_locomotionMode
end

local function updateFieldEntities(dt: number): ()
	local isWalking = _locomotionMode == "walking"
	local radius = _diameter * 0.5
	local worldDef = WorldConfig.WORLDS[_activeWorldId]
	local gravMagnet = if worldDef ~= nil then worldDef.gravityMagnetBonus else 0.0
	local feverMagnet = if _feverRemainingSec > 0 then 0.45 else 0.0
	local magnetRadius = if isWalking
		then 0.0
		else (radius + 1.5) * (1.0 + gravMagnet + feverMagnet)
	local pickupRadius = if isWalking then 0.0 else radius + 0.95

	local _, baseGrowthMult = getUpgradeValues()
	local growthMult = baseGrowthMult * (if _feverRemainingSec > 0 then 1.6 else 1.0)

	-- 1. Candies
	for i = #_fieldCandies, 1, -1 do
		local candy = _fieldCandies[i]
		local dx = _posX - candy.posX
		local dz = _posZ - candy.posZ
		local dist = math.sqrt(dx * dx + dz * dz)

		if not isWalking and (dist <= magnetRadius or candy.beingPulled) then
			candy.beingPulled = true
			local pullSpeed = math.max(18.0, radius * 4.0)
			if dist > 0.01 then
				candy.posX += (dx / dist) * pullSpeed * dt
				candy.posZ += (dz / dist) * pullSpeed * dt
				local _, _, _, cFwd = ArmCoordinateUtil.worldToArmLocalTuple(candy.posX, candy.posZ)
				candy.groundYStuds = sampleGroundYStuds(
					candy.posX * STUDS_PER_METER,
					candy.posZ * STUDS_PER_METER,
					cFwd,
					candy.groundYStuds
				)
			end
		end

		if candy.model ~= nil and candy.model.Parent ~= nil then
			local bobY = candy.groundYStuds
				+ 2.2
				+ math.sin(_elapsedTime * 3.5 + candy.phase) * 0.65
			local yaw = _elapsedTime * 2.2 + candy.phase
			candy.model:PivotTo(
				CFrame.new(candy.posX * STUDS_PER_METER, bobY, candy.posZ * STUDS_PER_METER)
					* CFrame.Angles(0, yaw, 0)
			)
		end

		if not isWalking and dist <= pickupRadius then
			local gain = candy.diameterGain * growthMult
			_diameter = math.min(MAX_BALL_DIAMETER, _diameter + gain)
			_stuckFoodCount += 1
			if _stickComboCount > 0 then
				_stickComboResetTimer = FEVER_COMBO_WINDOW_SEC
			end
			if candy.serverEntityId ~= nil then
				_serverCandyById[candy.serverEntityId] = nil
				sendTrackPickupRemote("candy", candy.serverEntityId, _posX, _posZ)
			end
			SnowballController.OnEatCandy:Fire(
				candy.isGolden,
				Vector3.new(
					candy.posX * STUDS_PER_METER,
					candy.groundYStuds + 2.5,
					candy.posZ * STUDS_PER_METER
				),
				gain
			)
			if candy.model ~= nil then
				candy.model:Destroy()
			end
			local lastIdx = #_fieldCandies
			_fieldCandies[i] = _fieldCandies[lastIdx]
			_fieldCandies[lastIdx] = nil
		end
	end

	-- 2. Wild Pets (with smart replace on full capacity)
	local weakestCoins = math.huge
	local weakestIdx = -1
	if #_stuckPets >= _maxStickCapacity then
		for s = 1, #_stuckPets do
			local rec = _stuckPets[s]
			if rec.baseCoinsPerSec < weakestCoins then
				weakestCoins = rec.baseCoinsPerSec
				weakestIdx = s
			end
		end
	end

	for i = #_fieldPets, 1, -1 do
		local pet = _fieldPets[i]
		local dx = _posX - pet.posX
		local dz = _posZ - pet.posZ
		local dist = math.sqrt(dx * dx + dz * dz)

		local canFit = #_stuckPets < _maxStickCapacity
		local canUpgrade = not canFit and pet.species.baseCoinsPerSec > weakestCoins
		local meetsDiameter = _diameter >= pet.species.minBallDiameter
		local canPull = not isWalking and meetsDiameter and (canFit or canUpgrade)

		if canPull and (dist <= magnetRadius or pet.beingPulled) then
			pet.beingPulled = true
			local pullSpeed = math.max(22.0, radius * 4.5)
			if dist > 0.01 then
				pet.posX += (dx / dist) * pullSpeed * dt
				pet.posZ += (dz / dist) * pullSpeed * dt
				local _, _, _, pFwd = ArmCoordinateUtil.worldToArmLocalTuple(pet.posX, pet.posZ)
				pet.groundYStuds = sampleGroundYStuds(
					pet.posX * STUDS_PER_METER,
					pet.posZ * STUDS_PER_METER,
					pFwd,
					pet.groundYStuds
				)
			end
		elseif _elapsedTime >= pet.stunnedUntil then
			pet.wanderTimer -= dt
			if pet.wanderTimer <= 0 then
				pet.wanderTimer = 1.6 + _rng:NextNumber() * 2.4
				local toOriginX = pet.originX - pet.posX
				local toOriginZ = pet.originZ - pet.posZ
				if math.sqrt(toOriginX * toOriginX + toOriginZ * toOriginZ) > 10.0 then
					pet.heading = math.atan2(toOriginX, toOriginZ)
				else
					pet.heading += (_rng:NextNumber() - 0.5) * 2.2
				end
			end
			local walkSpeed = 2.6
			local nextPX = pet.posX + math.sin(pet.heading) * walkSpeed * dt
			local nextPZ = pet.posZ + math.cos(pet.heading) * walkSpeed * dt
			local pZone, _, pArm, pFwd = ArmCoordinateUtil.worldToArmLocalTuple(nextPX, nextPZ)
			if
				pZone == "track"
				and pArm == _activeArmIndex
				and ArmCoordinateUtil.isSpawnAllowed(pFwd)
			then
				local gy, didHitFloor = sampleGroundYStuds(
					nextPX * STUDS_PER_METER,
					nextPZ * STUDS_PER_METER,
					pFwd,
					pet.groundYStuds
				)
				if not _hasPhysicalTrackFloor or didHitFloor then
					pet.posX = nextPX
					pet.posZ = nextPZ
					pet.groundYStuds = gy
				else
					pet.heading += math.pi * 0.75
				end
			else
				pet.heading += math.pi * 0.75
			end
		end

		if pet.model ~= nil and pet.model.Parent ~= nil then
			local worldCF = CFrame.new(
				pet.posX * STUDS_PER_METER,
				pet.groundYStuds + 1.6,
				pet.posZ * STUDS_PER_METER
			) * CFrame.Angles(0, pet.heading, 0)
			local primary = pet.model.PrimaryPart
			local hasVisual = pet.model:FindFirstChild("Visual") ~= nil
			if primary ~= nil and hasVisual then
				primary.CFrame = worldCF
			else
				pet.model:PivotTo(worldCF)
			end
			PetAnimator.SetWorldOrigin(pet.model, worldCF)
		end

		if not isWalking and meetsDiameter and dist <= pickupRadius then
			if canFit then
				table.insert(_stuckPets, {
					speciesId = pet.species.id,
					mutation = pet.mutation,
					baseCoinsPerSec = pet.species.baseCoinsPerSec,
					model = nil,
					normal = Vector3.yAxis,
					localSurfaceCFrame = CFrame.identity,
				})
				_stickComboCount += 1
				_stickComboResetTimer = FEVER_COMBO_WINDOW_SEC
				if _stickComboCount >= FEVER_TRIGGER_COMBO then
					local wasActive = _feverRemainingSec > 0
					_feverRemainingSec = FEVER_DURATION_SEC
					if not wasActive then
						SnowballController.OnFeverTriggered:Fire(
							Vector3.new(
								_posX * STUDS_PER_METER,
								_groundYStuds + 3.0,
								_posZ * STUDS_PER_METER
							)
						)
					end
				end
				_diameter =
					math.min(MAX_BALL_DIAMETER, _diameter + pet.species.ballGrowthGain * growthMult)
				rebuildStuckPetAttachments()
				if pet.serverEntityId ~= nil then
					_serverPetById[pet.serverEntityId] = nil
					sendTrackPickupRemote("pet", pet.serverEntityId, _posX, _posZ)
				end
				SnowballController.OnStickPet:Fire(
					pet.species.id,
					pet.mutation,
					Vector3.new(
						pet.posX * STUDS_PER_METER,
						pet.groundYStuds + 2.5,
						pet.posZ * STUDS_PER_METER
					),
					_stickComboCount
				)
				if pet.model ~= nil then
					PetAnimator.Unregister(pet.model)
					pet.model:Destroy()
				end
				local lastIdx = #_fieldPets
				_fieldPets[i] = _fieldPets[lastIdx]
				_fieldPets[lastIdx] = nil
			elseif canUpgrade and weakestIdx >= 1 then
				local replacedId = _stuckPets[weakestIdx].speciesId
				local oldModel = _stuckPets[weakestIdx].model
				if oldModel ~= nil then
					PetAnimator.Unregister(oldModel)
					oldModel:Destroy()
				end
				_stuckPets[weakestIdx] = {
					speciesId = pet.species.id,
					mutation = pet.mutation,
					baseCoinsPerSec = pet.species.baseCoinsPerSec,
					model = nil,
					normal = Vector3.yAxis,
					localSurfaceCFrame = CFrame.identity,
				}
				_stickComboCount += 1
				_stickComboResetTimer = FEVER_COMBO_WINDOW_SEC
				_diameter =
					math.min(MAX_BALL_DIAMETER, _diameter + pet.species.ballGrowthGain * growthMult)
				rebuildStuckPetAttachments()
				if pet.serverEntityId ~= nil then
					_serverPetById[pet.serverEntityId] = nil
					sendTrackPickupRemote("pet", pet.serverEntityId, _posX, _posZ)
				end
				SnowballController.OnSmartReplacePet:Fire(
					replacedId,
					pet.species.id,
					Vector3.new(
						pet.posX * STUDS_PER_METER,
						pet.groundYStuds + 2.5,
						pet.posZ * STUDS_PER_METER
					)
				)
				if pet.model ~= nil then
					PetAnimator.Unregister(pet.model)
					pet.model:Destroy()
				end
				local lastIdx = #_fieldPets
				_fieldPets[i] = _fieldPets[lastIdx]
				_fieldPets[lastIdx] = nil

				weakestCoins = math.huge
				weakestIdx = -1
				for s = 1, #_stuckPets do
					local rec = _stuckPets[s]
					if rec.baseCoinsPerSec < weakestCoins then
						weakestCoins = rec.baseCoinsPerSec
						weakestIdx = s
					end
				end
			elseif _fullBumpCooldownSec <= 0 then
				_fullBumpCooldownSec = 2.5
				SnowballController.OnFullStickBump:Fire(
					Vector3.new(
						_posX * STUDS_PER_METER,
						_groundYStuds + 3.0,
						_posZ * STUDS_PER_METER
					)
				)
			end
		elseif not isWalking and not meetsDiameter and dist <= pickupRadius then
			-- Soft repel when ball diameter < pet minBallDiameter
			local nx = if dist > 0.01 then dx / dist else 0.0
			local nz = if dist > 0.01 then dz / dist else 1.0
			_velX = nx * math.max(7.5, math.abs(_velX) * 0.55)
			_velZ = nz * math.max(7.5, math.abs(_velZ) * 0.55)
			if _petRejectCooldownSec <= 0 then
				_petRejectCooldownSec = 0.65
				SnowballController.OnPetTooBigReject:Fire(
					pet.species.id,
					pet.species.minBallDiameter,
					_diameter,
					Vector3.new(
						pet.posX * STUDS_PER_METER,
						pet.groundYStuds + 2.5,
						pet.posZ * STUDS_PER_METER
					)
				)
			end
		end
	end
end

local function computeAutoRollDir(): (number, number)
	if _locomotionMode == "walking" then
		local tx, tz = ArmCoordinateUtil.armLocalToWorld(_activeArmIndex, 68.0, 0.0)
		local dx = tx - _posX
		local dz = tz - _posZ
		local len = math.sqrt(dx * dx + dz * dz)
		if len < 0.5 then
			return 0, 0
		end
		return dx / len, dz / len
	end

	if #_stuckPets >= _maxStickCapacity then
		local hx, hz = ArmCoordinateUtil.armLocalToWorld(_activeArmIndex, 56.0, 0.0)
		local dx = hx - _posX
		local dz = hz - _posZ
		local len = math.sqrt(dx * dx + dz * dz)
		if len < 0.5 then
			return 0, 0
		end
		return dx / len, dz / len
	end

	local bestScore = -1.0
	local targetX = _posX
	local targetZ = _posZ
	local found = false

	for i = 1, #_fieldPets do
		local pet = _fieldPets[i]
		if _diameter >= pet.species.minBallDiameter then
			local dx = pet.posX - _posX
			local dz = pet.posZ - _posZ
			local dist = math.sqrt(dx * dx + dz * dz)
			local score = pet.species.baseCoinsPerSec / (1.0 + dist * 0.04)
			if score > bestScore then
				bestScore = score
				targetX = pet.posX
				targetZ = pet.posZ
				found = true
			end
		end
	end

	if not found then
		local bestDistSq = math.huge
		for i = 1, #_fieldCandies do
			local candy = _fieldCandies[i]
			local dx = candy.posX - _posX
			local dz = candy.posZ - _posZ
			local dSq = (dx * dx + dz * dz) * (if candy.isGolden then 0.65 else 1.0)
			if dSq < bestDistSq then
				bestDistSq = dSq
				targetX = candy.posX
				targetZ = candy.posZ
				found = true
			end
		end
	end

	if not found then
		return 0, 0
	end

	local dx = targetX - _posX
	local dz = targetZ - _posZ
	local len = math.sqrt(dx * dx + dz * dz)
	if len < 0.4 then
		return 0, 0
	end
	return dx / len, dz / len
end

local function onHeartbeat(rawDt: number): ()
	local dt = math.min(0.05, rawDt)
	_elapsedTime += dt

	_boostRemainingSec = math.max(0.0, _boostRemainingSec - dt)
	_sprintActiveSec = math.max(0.0, _sprintActiveSec - dt)
	_sprintCooldownSec = math.max(0.0, _sprintCooldownSec - dt)
	_fullBumpCooldownSec = math.max(0.0, _fullBumpCooldownSec - dt)
	_petRejectCooldownSec = math.max(0.0, _petRejectCooldownSec - dt)
	_obstacleRejectCooldownSec = math.max(0.0, _obstacleRejectCooldownSec - dt)
	_flyHomeRemainingSec = math.max(0.0, _flyHomeRemainingSec - dt)

	if _feverRemainingSec > 0 then
		_feverRemainingSec = math.max(0.0, _feverRemainingSec - dt)
	end
	if _stickComboResetTimer > 0 then
		_stickComboResetTimer -= dt
		if _stickComboResetTimer <= 0 then
			_stickComboCount = 0
		end
	end

	if InputController.ConsumeSprintPressed() then
		SnowballController.TriggerSprint()
	end

	if InputController.ConsumeAutoRollPressed() then
		local nextAuto = not _isAutoRolling
		SnowballController.SetAutoRolling(nextAuto)
		local lp = Players.LocalPlayer
		if lp ~= nil then
			lp:SetAttribute("UiAutoRollToggle", nextAuto)
		end
		local toggleRemote = getCachedRemote(NetContract.C2S.RequestToggleAutoRoll)
		if toggleRemote ~= nil then
			toggleRemote:FireServer({ enabled = nextAuto })
		end
	end

	if InputController.ConsumeRecallPressed() then
		local _, _, recallArm, recallFwd = ArmCoordinateUtil.worldToArmLocalTuple(_posX, _posZ)
		if _locomotionMode == "rolling" or #_stuckPets > 0 or _stuckFoodCount > 0 then
			if recallArm == _activeArmIndex and recallFwd <= 74.0 then
				SnowballController.CashoutAtArmPad(recallFwd)
				SnowballController.SnapToArmSpawn(_activeArmIndex, _activeWorldId)
			else
				sendCashoutRemote(recallFwd)
			end
		else
			SnowballController.SnapToArmSpawn(_activeArmIndex, _activeWorldId)
		end
	end

	-- Detect external teleports (e.g., portals, admin/test teleports) while rolling/auto-rolling
	local _, _, hrpEarly = getCharacterParts()
	if
		hrpEarly ~= nil
		and _lastSetHrpPos ~= nil
		and (hrpEarly.Position - _lastSetHrpPos).Magnitude > 12.0
	then
		_posX = hrpEarly.Position.X / STUDS_PER_METER
		_posZ = hrpEarly.Position.Z / STUDS_PER_METER
		_velX = 0.0
		_velZ = 0.0
		_verticalOffset = 0.0
		_verticalVelocity = 0.0
		_flyHomeRemainingSec = 0.0
		local _, _, _, teleFwd = ArmCoordinateUtil.worldToArmLocalTuple(_posX, _posZ)
		_groundYStuds = sampleGroundYStuds(
			hrpEarly.Position.X,
			hrpEarly.Position.Z,
			teleFwd,
			hrpEarly.Position.Y - 3.0
		)
		_lastSetHrpPos = hrpEarly.Position
	end

	-- Sync walking position from Roblox HumanoidRootPart when manually walking
	if _locomotionMode == "walking" and not _isAutoRolling then
		if hrpEarly ~= nil then
			_posX = hrpEarly.Position.X / STUDS_PER_METER
			_posZ = hrpEarly.Position.Z / STUDS_PER_METER
		end
	end

	-- 1. O(1) Zero-GC 3-step arm coordinate classification & 59/62/65/68m directional hysteresis
	local zone, hubSubzone, armIndex, localForward =
		ArmCoordinateUtil.worldToArmLocalTuple(_posX, _posZ)
	if zone == "boss_arena" then
		if _locomotionMode ~= "rolling" then
			SnowballController.SetLocomotionMode("rolling")
		end
	elseif armIndex == _activeArmIndex then
		local nextMode, shouldCashout =
			ArmCoordinateUtil.resolveLocomotionTransition(_locomotionMode, localForward)
		if shouldCashout then
			SnowballController.CashoutAtArmPad(localForward)
		end
		if nextMode ~= _locomotionMode then
			SnowballController.SetLocomotionMode(nextMode)
		end
	elseif (zone == "hub" or armIndex ~= nil) and _locomotionMode == "rolling" then
		SnowballController.CashoutAtArmPad(localForward)
		SnowballController.SetLocomotionMode("walking")
	end

	-- 2. Replenish active arm field entities (strictly >= 68m, <= 28/28 cap)
	ensureFieldPopulation()

	-- 3. Drive 60 FPS fake-physics when rolling (or when auto-rolling from walking)
	if _locomotionMode == "rolling" or _isAutoRolling then
		local dirX, dirZ, _, _, hasInput = InputController.GetMoveInput()
		local isMoving = hasInput
		if not hasInput and _isAutoRolling then
			dirX, dirZ = computeAutoRollDir()
			isMoving = (dirX * dirX + dirZ * dirZ) > 0.01
		end

		local _, _, upgradeSpeed = getUpgradeValues()
		local worldDef = WorldConfig.WORLDS[_activeWorldId]
		local worldMult = if worldDef ~= nil then worldDef.baseMoveSpeed else 1.0
		local speed = if _locomotionMode == "walking"
			then math.max(20.0, upgradeSpeed * 1.1)
			else upgradeSpeed * worldMult

		if zone == "hub" and hubSubzone == "boost_avenue" then
			speed *= 1.35
		end
		if _boostRemainingSec > 0 then
			speed *= _boostMultiplier
		end
		if _sprintActiveSec > 0 then
			speed *= 1.55
		end
		if _feverRemainingSec > 0 then
			speed *= 1.35
		end

		local targetVx = if isMoving then dirX * speed else 0.0
		local targetVz = if isMoving then dirZ * speed else 0.0
		if _flyHomeRemainingSec > 0 and _locomotionMode == "rolling" then
			local armCos = ArmCoordinateUtil.ARM_COS[_activeArmIndex] or 1
			local armSin = ArmCoordinateUtil.ARM_SIN[_activeArmIndex] or 0
			targetVx = armSin * 76.0 + (if isMoving then dirX * 16.0 else 0.0)
			targetVz = armCos * 76.0 + (if isMoving then dirZ * 16.0 else 0.0)
		end
		local accel = if _flyHomeRemainingSec > 0 then 14.0 elseif isMoving then 11.0 else 9.0
		local blend = 1.0 - math.exp(-accel * dt)
		_velX += (targetVx - _velX) * blend
		_velZ += (targetVz - _velZ) * blend

		local prevX = _posX
		local prevZ = _posZ
		local radius = if _locomotionMode == "walking" then 0.5 else math.max(0.5, _diameter * 0.5)

		if _locomotionMode == "rolling" then
			local stepX = _velX * dt
			if math.abs(stepX) > 1e-5 then
				local tryX = _posX + stepX
				local okX = canOccupyRollingPosition(tryX, _posZ, radius)
				if okX then
					_posX = tryX
				else
					_velX = 0.0
				end
			end

			local stepZ = _velZ * dt
			if math.abs(stepZ) > 1e-5 then
				local tryZ = _posZ + stepZ
				local okZ = canOccupyRollingPosition(_posX, tryZ, radius)
				if okZ then
					_posZ = tryZ
				else
					_velZ = 0.0
				end
			end

			-- Soft inward recovery if ball diameter grew near curved edge
			local curZone, _, curArm, curFwd, curLat, _, curHalfW =
				ArmCoordinateUtil.worldToArmLocalTuple(_posX, _posZ)
			if curArm == _activeArmIndex and curHalfW > 0 then
				local maxLat = math.max(0.0, curHalfW - radius * 0.65)
				if math.abs(curLat) > maxLat then
					local clampedLat = math.clamp(curLat, -maxLat, maxLat)
					_posX, _posZ =
						ArmCoordinateUtil.armLocalToWorld(_activeArmIndex, curFwd, clampedLat)
					curLat = clampedLat
				end

				-- Check Arm-local boostZones, bouncePads & fireworkLaunchers
				if curZone == "track" and worldDef ~= nil then
					local boostZones = (worldDef :: any).boostZones
					if typeof(boostZones) == "table" then
						for bzIdx = 1, #boostZones do
							local bz = boostZones[bzIdx]
							local halfW = bz.sizeLateral * 0.5 + radius * 0.5
							local halfD = bz.sizeForward * 0.5 + radius * 0.5
							if
								math.abs(curLat - bz.localLateral) < halfW
								and math.abs(curFwd - bz.localForward) < halfD
							then
								local wasBoosted = _boostRemainingSec > 0.5
								_boostRemainingSec = bz.durationSec
								_boostMultiplier = math.max(_boostMultiplier, bz.speedMultiplier)
								if not wasBoosted then
									SnowballController.OnBoostTriggered:Fire(
										Vector3.new(
											_posX * STUDS_PER_METER,
											2.0,
											_posZ * STUDS_PER_METER
										),
										bz.speedMultiplier
									)
								end
							end
						end
					end

					if _verticalOffset <= 0.05 and _verticalVelocity <= 0 then
						local bouncePads = (worldDef :: any).bouncePads
						if typeof(bouncePads) == "table" then
							for bpIdx = 1, #bouncePads do
								local pad = bouncePads[bpIdx]
								local dFwd = curFwd - pad.localForward
								local dLat = curLat - pad.localLateral
								local hitR = pad.radius + radius * 0.45
								if dFwd * dFwd + dLat * dLat <= hitR * hitR then
									_verticalVelocity = math.sqrt(2.0 * 34.0 * pad.launchHeight)
									_verticalOffset = 0.1
									-- V6.7 FlyHomeExpress: South-facing return launch toward 59m cashout line
									if _activeWorldId == "w1" or #_stuckPets > 0 then
										local armCos = ArmCoordinateUtil.ARM_COS[_activeArmIndex]
											or 1
										local armSin = ArmCoordinateUtil.ARM_SIN[_activeArmIndex]
											or 0
										_velX = armSin * 76.0
										_velZ = armCos * 76.0
										_flyHomeRemainingSec = 1.75
										_boostMultiplier = math.max(_boostMultiplier, 1.65)
										_boostRemainingSec = math.max(_boostRemainingSec, 2.5)
									end
									SnowballController.OnBoostTriggered:Fire(
										Vector3.new(
											_posX * STUDS_PER_METER,
											_groundYStuds + 2.0,
											_posZ * STUDS_PER_METER
										),
										1.65
									)
									break
								end
							end
						end

						local fwLaunchers = (worldDef :: any).fireworkLaunchers
						if typeof(fwLaunchers) == "table" then
							for fwIdx = 1, #fwLaunchers do
								local fw = fwLaunchers[fwIdx]
								local dFwd = curFwd - fw.localForward
								local dLat = curLat - fw.localLateral
								local hitR = fw.radius + radius * 0.45
								if dFwd * dFwd + dLat * dLat <= hitR * hitR then
									_verticalVelocity = math.sqrt(2.0 * 34.0 * fw.launchHeight)
									_verticalOffset = 0.14
									_boostRemainingSec =
										math.max(_boostRemainingSec, fw.boostDurationSec)
									_boostMultiplier =
										math.max(_boostMultiplier, fw.speedBoostMultiplier)
									_diameter = math.min(
										MAX_BALL_DIAMETER,
										_diameter + fw.bonusDiameterGain
									)
									break
								end
							end
						end
					end
				end
			end
		else
			-- Auto-roll walking step
			_posX += _velX * dt
			_posZ += _velZ * dt
			local _, _, hrp = getCharacterParts()
			if hrp ~= nil then
				hrp.CFrame =
					CFrame.new(_posX * STUDS_PER_METER, hrp.Position.Y, _posZ * STUDS_PER_METER)
				_lastSetHrpPos = hrp.Position
			end
		end

		-- Vertical bounce parabola
		if _verticalOffset > 0 or _verticalVelocity ~= 0 then
			_verticalOffset += _verticalVelocity * dt
			_verticalVelocity -= 34.0 * dt
			if _verticalOffset <= 0 then
				_verticalOffset = 0.0
				_verticalVelocity = 0.0
			end
		end

		-- Cross-product rolling quaternion (UP x dir)
		local movedDx = _posX - prevX
		local movedDz = _posZ - prevZ
		local movedDist = math.sqrt(movedDx * movedDx + movedDz * movedDz)
		local visualRadius = math.max(0.4, _visualDiameter * 0.5)

		if _locomotionMode == "rolling" and movedDist > 0.0002 and _verticalOffset < 0.25 then
			local moveDir = Vector3.new(movedDx / movedDist, 0, movedDz / movedDist)
			local spinAxis = UP_AXIS:Cross(moveDir)
			if spinAxis.Magnitude > 1e-4 then
				local angle = movedDist / visualRadius
				_spinQuat = CFrame.fromAxisAngle(spinAxis.Unit, angle) * _spinQuat
			end
		end

		local speedMag = movedDist / math.max(0.001, dt)
		local isRollingFast = _locomotionMode == "rolling"
			and speedMag > 4.0
			and _verticalOffset < 0.3
		local trailPos =
			Vector3.new(_posX * STUDS_PER_METER, _groundYStuds + 1.0, _posZ * STUDS_PER_METER)
		ParticlePoolController.SetContinuousTrail(isRollingFast, trailPos, _feverRemainingSec > 0)
		JuiceController.SetSprintFov(
			_locomotionMode == "rolling"
				and (_sprintActiveSec > 0 or _boostRemainingSec > 0 or _feverRemainingSec > 0)
		)

		_trailEmitTimer += dt
		if isRollingFast and _trailEmitTimer >= 0.055 then
			_trailEmitTimer = 0.0
			SnowballController.OnTrailEmit:Fire(trailPos, speedMag)
		end
	else
		ParticlePoolController.SetContinuousTrail(false)
		JuiceController.SetSprintFov(false)
	end

	-- 4. Track sloped ground Y (e.g. V6.7 W1 -5.102 deg downhill y=0 -> -20 studs) with smooth damping
	local _, _, curArmNow, curFwdNow = ArmCoordinateUtil.worldToArmLocalTuple(_posX, _posZ)
	local targetGroundY, didHitFloorNow = sampleGroundYStuds(
		_posX * STUDS_PER_METER,
		_posZ * STUDS_PER_METER,
		curFwdNow,
		_groundYStuds
	)
	if curArmNow == _activeArmIndex and didHitFloorNow then
		_hasPhysicalTrackFloor = true
	end
	_groundYStuds += (targetGroundY - _groundYStuds) * (1.0 - math.exp(-18.0 * dt))

	-- 5. Smooth visual diameter lerp
	_visualDiameter += (_diameter - _visualDiameter) * (1.0 - math.exp(-10.0 * dt))

	-- 6. Field candy/pet physics & attachment
	updateFieldEntities(dt)

	-- 7. Sync Roblox ball visual + 25 stuck pet transforms + character push pose
	syncBallTransform()

	-- 8. Publish HUD & signage attributes onto LocalPlayer
	publishHudAttributes()
end

local function applyStateSnapshot(payload: any): ()
	if typeof(payload) ~= "table" then
		return
	end

	if typeof(payload.upgrades) == "table" then
		local upg = payload.upgrades
		SnowballController.SetUpgradeLevels(
			if typeof(upg.initialRadiusLevel) == "number"
				then upg.initialRadiusLevel
				else _initialRadiusLevel,
			if typeof(upg.rollGrowthLevel) == "number"
				then upg.rollGrowthLevel
				else _rollGrowthLevel,
			if typeof(upg.moveSpeedLevel) == "number" then upg.moveSpeedLevel else _moveSpeedLevel,
			if typeof(upg.staminaBootsLevel) == "number"
				then upg.staminaBootsLevel
				else _staminaBootsLevel
		)
	end

	if typeof(payload.maxStickCapacity) == "number" then
		SnowballController.SetMaxStickCapacity(payload.maxStickCapacity)
	elseif typeof(payload.ownedPasses) == "table" then
		local hasPassC = table.find(payload.ownedPasses :: { any }, "pass_c") ~= nil
		local baseCap = if _shopConfigMod ~= nil
				and typeof(_shopConfigMod.FREE_BASELINE) == "table"
				and typeof(_shopConfigMod.FREE_BASELINE.freeMaxStickCapacity) == "number"
			then _shopConfigMod.FREE_BASELINE.freeMaxStickCapacity
			else 12
		local mult = if hasPassC then 1.5 else 1.0
		SnowballController.SetMaxStickCapacity(
			math.min(MAX_VISUAL_ATTACHMENTS, math.floor(baseCap * mult + 0.5))
		)
	end

	if typeof(payload.autoRollEnabled) == "boolean" then
		SnowballController.SetAutoRolling(payload.autoRollEnabled)
		local lp = Players.LocalPlayer
		if lp ~= nil then
			lp:SetAttribute("UiAutoRollToggle", payload.autoRollEnabled)
		end
	end

	local nextArm = if typeof(payload.armIndex) == "number"
		then math.clamp(math.floor(payload.armIndex), 0, 3)
		else _activeArmIndex
	local nextWorld: PlayableWorldId = if payload.currentWorld == "w1"
			or payload.currentWorld == "w2"
			or payload.currentWorld == "w3"
			or payload.currentWorld == "w4"
		then payload.currentWorld :: PlayableWorldId
		else _activeWorldId

	local worldChanged = nextWorld ~= _activeWorldId
	local armChanged = nextArm ~= _activeArmIndex
	if worldChanged or armChanged then
		if worldChanged then
			clearStuckPetVisuals()
			_stuckFoodCount = 0
			_stickComboCount = 0
			_stickComboResetTimer = 0
			SnowballController.SnapToArmSpawn(nextArm, nextWorld)
		else
			SnowballController.SetAssignedArm(nextArm, nextWorld)
		end
	elseif _locomotionMode == "walking" then
		local floorD = getFloorDiameter(_activeWorldId)
		if _diameter < floorD then
			_diameter = floorD
			_visualDiameter = floorD
		end
	end

	publishHudAttributes()
end

local function bindRemotes(): ()
	task.spawn(function()
		local remotes = ReplicatedStorage:WaitForChild("Remotes", 15)
		if remotes == nil or _janitor == nil then
			return
		end

		local stateRemote = remotes:WaitForChild(NetContract.S2C.StateSnapshot, 15)
		if stateRemote ~= nil and stateRemote:IsA("RemoteEvent") then
			_janitor:Add(stateRemote.OnClientEvent:Connect(applyStateSnapshot), "Disconnect")
		end

		local cueRemote = remotes:WaitForChild(NetContract.S2C.VfxSfxCue, 15)
		if
			cueRemote ~= nil
			and (cueRemote:IsA("RemoteEvent") or cueRemote:IsA("UnreliableRemoteEvent"))
		then
			_janitor:Add(
				(cueRemote :: any).OnClientEvent:Connect(function(payload: any)
					if typeof(payload) ~= "table" then
						return
					end
					local lp = Players.LocalPlayer
					if lp ~= nil and payload.sourceUserId ~= lp.UserId then
						return
					end
					if payload.cueId == "cashout_pop" then
						-- Server approved cashout (e.g. Recall button or Pass E beam)
						if os.clock() - _lastClientCashoutClock > 0.45 then
							if
								#_stuckPets > 0
								or _stuckFoodCount > 0
								or _locomotionMode == "rolling"
							then
								local petsCopy: { { speciesId: string, mutation: string } } =
									table.create(#_stuckPets)
								for idx = 1, #_stuckPets do
									local rec = _stuckPets[idx]
									petsCopy[idx] = {
										speciesId = rec.speciesId,
										mutation = rec.mutation,
									}
								end
								local recallPayload: RecallPopPayload = {
									stuckPets = petsCopy,
									stuckFoodCount = _stuckFoodCount,
									diameter = _diameter,
									popWorldPosStuds = Vector3.new(
										_posX * STUDS_PER_METER,
										_visualDiameter * STUDS_PER_METER * 0.5,
										_posZ * STUDS_PER_METER
									),
									armIndex = _activeArmIndex,
									worldId = _activeWorldId,
									feverActive = _feverRemainingSec > 0,
								}
								clearStuckPetVisuals()
								_stuckFoodCount = 0
								_stickComboCount = 0
								_stickComboResetTimer = 0
								_flyHomeRemainingSec = 0
								table.clear(_brokenWallIds)
								restoreBrokenWallInstances()
								SnowballController.OnRecallPop:Fire(recallPayload)
								SnowballController.SnapToArmSpawn(_activeArmIndex, _activeWorldId)
							end
						end
					end
				end),
				"Disconnect"
			)
		end

		local syncRemote = remotes:WaitForChild(NetContract.C2S.RequestStateSync, 15)
		if syncRemote ~= nil and syncRemote:IsA("RemoteEvent") then
			syncRemote:FireServer({})
		end
	end)
end

local function bindPlayerAttributes(): ()
	local localPlayer = Players.LocalPlayer
	if localPlayer == nil or _janitor == nil then
		return
	end

	local function syncFromAttributes(): ()
		local armAttr = localPlayer:GetAttribute("AssignedArm")
		local worldAttr = localPlayer:GetAttribute("ActiveWorldId")
		local nextArm = if typeof(armAttr) == "number" then armAttr else _activeArmIndex
		local nextWorld: PlayableWorldId = if worldAttr == "w1"
				or worldAttr == "w2"
				or worldAttr == "w3"
				or worldAttr == "w4"
			then worldAttr :: PlayableWorldId
			else _activeWorldId
		if nextArm ~= _activeArmIndex or nextWorld ~= _activeWorldId then
			SnowballController.SetAssignedArm(nextArm, nextWorld)
		end
	end

	_janitor:Add(
		localPlayer:GetAttributeChangedSignal("AssignedArm"):Connect(syncFromAttributes),
		"Disconnect"
	)
	_janitor:Add(
		localPlayer:GetAttributeChangedSignal("ActiveWorldId"):Connect(syncFromAttributes),
		"Disconnect"
	)
	_janitor:Add(
		localPlayer:GetAttributeChangedSignal("UiSprintTrigger"):Connect(function()
			SnowballController.TriggerSprint()
		end),
		"Disconnect"
	)
	_janitor:Add(
		localPlayer:GetAttributeChangedSignal("UiAutoRollToggle"):Connect(function()
			local val = localPlayer:GetAttribute("UiAutoRollToggle")
			SnowballController.SetAutoRolling(val == true)
		end),
		"Disconnect"
	)
	_janitor:Add(
		localPlayer.CharacterAdded:Connect(function()
			task.defer(function()
				SnowballController.SnapToArmSpawn(_activeArmIndex, _activeWorldId)
			end)
		end),
		"Disconnect"
	)

	syncFromAttributes()
end

function SnowballController.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	_janitor = JanitorModule.new()

	local petCfg = ConfigFolder:FindFirstChild("PetConfig")
	if petCfg ~= nil then
		local ok, mod = pcall(dynamicRequire, petCfg)
		if ok then
			_petConfigMod = mod
		end
	end

	local upgCfg = ConfigFolder:FindFirstChild("UpgradeConfig")
	if upgCfg ~= nil then
		local ok, mod = pcall(dynamicRequire, upgCfg)
		if ok then
			_upgradeConfigMod = mod
		end
	end

	local shopCfg = ConfigFolder:FindFirstChild("ShopConfig")
	if shopCfg ~= nil then
		local ok, mod = pcall(dynamicRequire, shopCfg)
		if ok and typeof(mod) == "table" then
			_shopConfigMod = mod
			if typeof(mod.FREE_BASELINE) == "table" then
				local cap = mod.FREE_BASELINE.freeMaxStickCapacity
				if typeof(cap) == "number" and cap >= 1 then
					_maxStickCapacity = math.floor(cap)
				end
			end
		end
	end

	CameraController.SetTargetProvider(SnowballController.GetCameraTarget)
end

function SnowballController.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		SnowballController.Init()
	end
	_started = true

	ensureSnowballVisual()
	bindPlayerAttributes()
	bindRemotes()
	SnowballController.SnapToArmSpawn(_activeArmIndex, _activeWorldId)
	ensureFieldPopulation()
	publishHudAttributes()

	if _janitor ~= nil then
		_janitor:Add(RunService.Heartbeat:Connect(onHeartbeat), "Disconnect")
	end
end

function SnowballController.Destroy(): ()
	clearFieldPools()
	clearStuckPetVisuals()
	restoreBrokenWallInstances()
	if _poolWatchJanitor ~= nil then
		_poolWatchJanitor:Cleanup()
		_poolWatchJanitor = nil
	end
	if _janitor ~= nil then
		_janitor:Cleanup()
		_janitor = nil
	end
	_ballRoot = nil
	_ballShell = nil
	_spinContainer = nil
	_clientPoolFolder = nil
	_groundRayParams = nil
	_lastRayCharacter = nil
	_lastRayBall = nil
	_lastRayPool = nil
	_lastSetHrpPos = nil
	_serverPoolBound = false
	_flyHomeRemainingSec = 0.0
	_groundYStuds = 0.0
	_hasPhysicalTrackFloor = false
	_initialized = false
	_started = false
end

return SnowballController
