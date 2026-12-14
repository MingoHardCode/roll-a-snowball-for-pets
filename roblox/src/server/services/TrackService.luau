--!strict
-- V6.6 Authoritative Racetrack Mounting (<4ms PivotTo), ActivePools (<=28/arm),
-- Pickup Verification, Fragile Wall Breaks & Authoritative CashoutPop Service

local DataService = require("../core/DataService")
local ArmAllocator = require("../core/ArmAllocator")
local NetRouter = require("../core/NetRouter")
local WorldBootstrap = require("../core/WorldBootstrap")
local EconomyService = require("./EconomyService")
local PetService = require("./PetService")

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local NetContract: any
local ArmCoordinateUtil: any
local AssetContract: any
local WorldConfig: any
local PetConfig: any
local ShopConfig: any

if isRoblox then
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	local sharedFolder = ReplicatedStorage:WaitForChild("Shared")
	local configFolder = ReplicatedStorage:WaitForChild("Config")
	NetContract = dynamicRequire(sharedFolder:WaitForChild("NetContract"))
	ArmCoordinateUtil = dynamicRequire(sharedFolder:WaitForChild("ArmCoordinateUtil"))
	AssetContract = dynamicRequire(sharedFolder:WaitForChild("AssetContract"))
	WorldConfig = dynamicRequire(configFolder:WaitForChild("WorldConfig"))
	PetConfig = dynamicRequire(configFolder:WaitForChild("PetConfig"))
	ShopConfig = dynamicRequire(configFolder:WaitForChild("ShopConfig"))
else
	NetContract = require("../../shared/NetContract")
	ArmCoordinateUtil = require("../../shared/ArmCoordinateUtil")
	AssetContract = require("../../shared/AssetContract")
	WorldConfig = require("../../config/WorldConfig")
	PetConfig = require("../../config/PetConfig")
	ShopConfig = require("../../config/ShopConfig")
end

export type PlayableWorldId = "w1" | "w2" | "w3" | "w4"

export type SnowballState = {
	mode: "walking" | "rolling",
	diameter: number,
	attachedCount: number,
	feverRemainingSec: number,
	armIndex: number?,
}

export type CandyEntity = {
	id: string,
	localForward: number,
	localLateral: number,
	isGolden: boolean?,
}

export type WildPetEntity = {
	id: string,
	speciesId: string,
	mutation: string,
	localForward: number,
	localLateral: number,
}

export type PlayerTrackState = {
	userId: number,
	armIndex: number,
	worldId: PlayableWorldId,
	diameter: number,
	attachedPets: { PetService.CaptureItem },
	candies: { [string]: CandyEntity },
	candyCount: number,
	wildPets: { [string]: WildPetEntity },
	wildPetCount: number,
	brokenWalls: { [string]: boolean },
	feverRemainingSec: number,
	firstCashoutLogged: boolean,
}

local MAX_CANDIES = AssetContract.ENVELOPE_CAPS.MAX_CANDIES_PER_ACTIVE_ARM or 28
local MAX_WILD_PETS = AssetContract.ENVELOPE_CAPS.MAX_WILD_PETS_PER_ACTIVE_ARM or 28
local MAX_BALL_DIAMETER = 120.0
local PICKUP_MAX_DIST_METERS = 30.0
local SPAWN_MIN_FORWARD = ArmCoordinateUtil.HYSTERESIS.NO_SPAWN_MIN_FORWARD or 68.0
local SPAWN_MAX_FORWARD = 222.0

local TrackService = {}

local _initialized = false
local _started = false
local _clockFn: () -> number = os.time
local _rngFn: () -> number = math.random
local _entitySeq = 0
local _states: { [number]: PlayerTrackState } = {}

local function nextEntityId(prefix: string): string
	_entitySeq += 1
	return string.format("%s_%d", prefix, _entitySeq)
end

local function normalizePlayableWorld(worldId: string?): PlayableWorldId
	if worldId == "w2" then
		return "w2" :: PlayableWorldId
	elseif worldId == "w3" then
		return "w3" :: PlayableWorldId
	elseif worldId == "w4" then
		return "w4" :: PlayableWorldId
	end
	return "w1" :: PlayableWorldId
end

local function getMaxStickCapacity(data: DataService.PlayerSaveData): number
	local baseCap = ShopConfig.FREE_BASELINE.freeMaxStickCapacity or 12
	local mult = if EconomyService.HasPass(data, "pass_c")
		then (1 + (ShopConfig.PASSES.pass_c.effects.ballPetCapacityBonusPct or 0.5))
		else 1.0
	local hardMax = AssetContract.ENVELOPE_CAPS.MAX_VISUAL_BALL_ATTACHMENTS or 25
	return math.min(hardMax, math.floor(baseCap * mult + 0.5))
end

local function getInitialRunDiameter(
	data: DataService.PlayerSaveData,
	worldId: PlayableWorldId,
	useHotStart: boolean
): number
	local worldDef = WorldConfig.WORLDS[worldId]
	local floorDiam = if worldDef ~= nil then worldDef.entryFloorDiameter else 1.2
	local initDiam = math.max(floorDiam, EconomyService.GetEffectiveInitialDiameter(data))
	if useHotStart then
		local hotPct = ShopConfig.PASSES.pass_e.effects.hotStartDiameterPct or 0.3
		return math.max(initDiam, math.floor(initDiam * (1 + hotPct) * 100 + 0.5) / 100)
	end
	return initDiam
end

local function hasPortableBeamAccess(data: DataService.PlayerSaveData, nowSec: number): boolean
	if EconomyService.HasPass(data, "pass_e") then
		return true
	end
	local exp = data.trialVouchers.portable_beam or 0
	return exp > nowSec
end

local function pickTrackPosition(): (number, number)
	local forward = SPAWN_MIN_FORWARD + _rngFn() * (SPAWN_MAX_FORWARD - SPAWN_MIN_FORWARD)
	local halfW = ArmCoordinateUtil.trackHalfWidth(forward)
	local lateral = (_rngFn() * 2 - 1) * (halfW * 0.82)
	return math.floor(forward * 100 + 0.5) / 100, math.floor(lateral * 100 + 0.5) / 100
end

local function pickSpeciesForForward(worldId: string, localForward: number): string
	local pool = PetConfig.getSpeciesByWorld(worldId, false)
	if #pool == 0 then
		return "w1_penguin"
	end
	local maxZoneTier = if localForward < 118.0 then 0 elseif localForward < 170.0 then 1 else 2

	local eligible: { any } = {}
	local totalWeight = 0
	for _, sp in ipairs(pool) do
		if sp.zoneTier <= maxZoneTier then
			table.insert(eligible, sp)
			totalWeight += math.max(1, sp.spawnWeight)
		end
	end
	if #eligible == 0 then
		eligible = pool
		for _, sp in ipairs(pool) do
			totalWeight += math.max(1, sp.spawnWeight)
		end
	end

	local roll = _rngFn() * totalWeight
	local acc = 0
	for _, sp in ipairs(eligible) do
		acc += math.max(1, sp.spawnWeight)
		if roll <= acc then
			return sp.id
		end
	end
	return eligible[#eligible].id
end

local function getActivePoolArmFolder(armIndex: number): Folder?
	if not isRoblox then
		return nil
	end
	local Workspace = game:GetService("Workspace")
	local pools = Workspace:FindFirstChild("ActivePools")
	if pools == nil then
		return nil
	end
	local folderName = "Arm_" .. tostring(armIndex)
	local existing = pools:FindFirstChild(folderName)
	if existing ~= nil and existing:IsA("Folder") then
		return existing
	end
	local folder = Instance.new("Folder")
	folder.Name = folderName
	folder.Parent = pools
	return folder
end

local function getTrackGroundYStuds(worldId: string, localForward: number): number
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

local function syncRobloxPoolAnchor(
	armIndex: number,
	entityId: string,
	kind: "candy" | "pet",
	localForward: number,
	localLateral: number,
	speciesId: string?,
	mutation: string?,
	worldId: string,
	isGolden: boolean?
): ()
	if not isRoblox then
		return
	end
	local poolFolder = getActivePoolArmFolder(armIndex)
	if poolFolder == nil then
		return
	end
	local CollectionService = game:GetService("CollectionService")
	local wxM, wzM = ArmCoordinateUtil.armLocalToWorld(armIndex, localForward, localLateral)
	local studs = ArmCoordinateUtil.STUDS_PER_METER or 4
	local groundY = getTrackGroundYStuds(worldId, localForward)
	local size = if kind == "candy" then Vector3.new(2, 2, 2) else Vector3.new(3, 3, 3)

	local part = Instance.new("Part")
	part.Name = entityId
	part.Anchored = true
	part.CanCollide = false
	part.CanTouch = false
	part.CanQuery = true
	part.Transparency = 1
	part.CastShadow = false
	part.Size = size
	part.CFrame = CFrame.new(wxM * studs, groundY + size.Y * 0.5, wzM * studs)
	part.CollisionGroup = AssetContract.COLLISION_GROUPS.PETS_AND_CANDIES
	part:SetAttribute("EntityId", entityId)
	part:SetAttribute("PickupKind", kind)
	part:SetAttribute("WorldId", worldId)
	part:SetAttribute("LocalForward", localForward)
	part:SetAttribute("LocalLateral", localLateral)
	part:SetAttribute("IsGolden", isGolden == true)
	if speciesId ~= nil then
		part:SetAttribute("SpeciesId", speciesId)
	end
	if mutation ~= nil then
		part:SetAttribute("Mutation", mutation)
	end
	CollectionService:AddTag(
		part,
		if kind == "candy" then AssetContract.TAGS.CANDY_PICKUP else AssetContract.TAGS.WILD_PET
	)
	part.Parent = poolFolder
end

local function destroyRobloxPoolAnchor(armIndex: number, entityId: string): ()
	if not isRoblox then
		return
	end
	local poolFolder = getActivePoolArmFolder(armIndex)
	if poolFolder == nil then
		return
	end
	local existing = poolFolder:FindFirstChild(entityId)
	if existing ~= nil then
		existing:Destroy()
	end
end

local function clearRobloxPool(armIndex: number): ()
	if not isRoblox then
		return
	end
	local poolFolder = getActivePoolArmFolder(armIndex)
	if poolFolder ~= nil then
		poolFolder:ClearAllChildren()
	end
end

local function spawnOneCandy(state: PlayerTrackState): ()
	if state.candyCount >= MAX_CANDIES then
		return
	end
	local f, l = pickTrackPosition()
	local isGolden = _rngFn() < 0.14
	local id = nextEntityId("candy")
	state.candies[id] = {
		id = id,
		localForward = f,
		localLateral = l,
		isGolden = isGolden,
	}
	state.candyCount += 1
	syncRobloxPoolAnchor(state.armIndex, id, "candy", f, l, nil, nil, state.worldId, isGolden)
end

local function spawnOneWildPet(state: PlayerTrackState, data: DataService.PlayerSaveData): ()
	if state.wildPetCount >= MAX_WILD_PETS then
		return
	end
	local f, l = pickTrackPosition()
	local speciesId = pickSpeciesForForward(state.worldId, f)
	local luckMult = EconomyService.GetEffectiveMutationLuckMultiplier(data, _clockFn())
	local mutation = PetConfig.rollMutation(luckMult, _rngFn)
	local id = nextEntityId("wpet")
	state.wildPets[id] = {
		id = id,
		speciesId = speciesId,
		mutation = mutation,
		localForward = f,
		localLateral = l,
	}
	state.wildPetCount += 1
	syncRobloxPoolAnchor(state.armIndex, id, "pet", f, l, speciesId, mutation, state.worldId, false)
end

local function ensureTrackMountFolder(armFolder: Instance, armIndex: number): Folder
	local mountName = "TrackMount_" .. tostring(armIndex)
	local existing = armFolder:FindFirstChild(mountName)
	if existing ~= nil then
		if existing:IsA("Folder") then
			return existing
		end
		existing:Destroy()
	end
	local folder = Instance.new("Folder")
	folder.Name = mountName
	folder.Parent = armFolder
	return folder
end

local function resolveThemeTemplate(themesFolder: Instance, themeName: string): Instance?
	local candidate = themesFolder:FindFirstChild(themeName)
	if candidate ~= nil and (not candidate:IsA("Folder") or #candidate:GetChildren() > 0) then
		return candidate
	end
	if themeName ~= "W1" then
		local fallback = themesFolder:FindFirstChild("W1")
		if fallback ~= nil and (not fallback:IsA("Folder") or #fallback:GetChildren() > 0) then
			return fallback
		end
	end
	return nil
end

local function mountTrackModel(armIndex: number, worldId: PlayableWorldId): ()
	if not isRoblox then
		return
	end
	local Workspace = game:GetService("Workspace")
	local ServerStorage = game:GetService("ServerStorage")
	local armsFolder = Workspace:FindFirstChild("ArmsFolder")
	if armsFolder == nil then
		return
	end
	local armFolder = armsFolder:FindFirstChild("Arm_" .. tostring(armIndex))
	if armFolder == nil then
		return
	end

	local trackMount = ensureTrackMountFolder(armFolder, armIndex)
	trackMount:ClearAllChildren()

	trackMount:SetAttribute("ActiveWorldId", worldId)
	trackMount:SetAttribute("ArmIndex", armIndex)

	local worldDef = WorldConfig.WORLDS[worldId]
	local themeName = if worldDef ~= nil then worldDef.themeModelName else "W1"
	local themesFolder = ServerStorage:FindFirstChild("TrackThemes")
	local template = if themesFolder ~= nil
		then resolveThemeTemplate(themesFolder, themeName)
		else nil
	if template ~= nil then
		trackMount:SetAttribute("MountedTheme", template.Name)
		local yaw = ArmCoordinateUtil.ARM_ORIGIN_ANGLES[armIndex] or 0
		local targetCFrame = CFrame.Angles(0, yaw, 0)
		if template:IsA("Folder") then
			local wrapper = Instance.new("Model")
			wrapper.Name = "ActiveTrackModel"
			wrapper.WorldPivot = CFrame.new(0, 0, 0)
			for _, child in ipairs(template:GetChildren()) do
				child:Clone().Parent = wrapper
			end
			wrapper:PivotTo(targetCFrame)
			wrapper.Parent = trackMount
		else
			local clone = template:Clone()
			clone.Name = "ActiveTrackModel"
			if clone:IsA("Model") then
				clone.WorldPivot = CFrame.new(0, 0, 0)
				clone:PivotTo(targetCFrame)
			elseif clone:IsA("BasePart") then
				clone.CFrame = targetCFrame
			end
			clone.Parent = trackMount
		end
	else
		trackMount:SetAttribute("MountedTheme", nil)
	end
end

local function unmountTrackModel(armIndex: number): ()
	if not isRoblox then
		return
	end
	local Workspace = game:GetService("Workspace")
	local armsFolder = Workspace:FindFirstChild("ArmsFolder")
	if armsFolder == nil then
		return
	end
	local armFolder = armsFolder:FindFirstChild("Arm_" .. tostring(armIndex))
	if armFolder == nil then
		return
	end
	local trackMount = armFolder:FindFirstChild("TrackMount_" .. tostring(armIndex))
	if trackMount == nil then
		return
	end
	trackMount:SetAttribute("ActiveWorldId", nil)
	trackMount:SetAttribute("MountedTheme", nil)
	trackMount:ClearAllChildren()
end

local function setupTrackForPlayer(
	userId: number,
	armIndex: number,
	worldId: PlayableWorldId
): PlayerTrackState?
	local data = DataService.GetData(userId)
	if data == nil then
		return nil
	end

	clearRobloxPool(armIndex)
	mountTrackModel(armIndex, worldId)

	local state: PlayerTrackState = {
		userId = userId,
		armIndex = armIndex,
		worldId = worldId,
		diameter = getInitialRunDiameter(data, worldId, false),
		attachedPets = {},
		candies = {},
		candyCount = 0,
		wildPets = {},
		wildPetCount = 0,
		brokenWalls = {},
		feverRemainingSec = 0,
		firstCashoutLogged = false,
	}
	_states[userId] = state

	for _ = 1, MAX_CANDIES do
		spawnOneCandy(state)
	end
	for _ = 1, MAX_WILD_PETS do
		spawnOneWildPet(state, data)
	end

	return state
end

function TrackService.GetTrackState(
	playerOrId: EconomyService.PlayerLike | number
): PlayerTrackState?
	local userId = if typeof(playerOrId) == "number"
		then math.floor(playerOrId)
		else math.floor(playerOrId.UserId)
	return _states[userId]
end

local function buildSnowballSnapshot(userId: number): SnowballState?
	local state = _states[userId]
	if state == nil then
		return nil
	end
	return {
		mode = "walking",
		diameter = state.diameter,
		diameterStuds = state.diameter * 4,
		attachedCount = #state.attachedPets,
		feverRemainingSec = state.feverRemainingSec,
		armIndex = state.armIndex,
	}
end

local function getPlayerCharacterForward(player: NetRouter.PlayerLike, armIndex: number): number?
	if not isRoblox or typeof(player) ~= "Instance" then
		return nil
	end
	local character = (player :: any).Character
	local root = if character ~= nil
		then (character.PrimaryPart or character:FindFirstChild("HumanoidRootPart"))
		else nil
	if root ~= nil and root:IsA("BasePart") then
		local studsPerM = ArmCoordinateUtil.STUDS_PER_METER or 4
		local localRes = ArmCoordinateUtil.worldToArmLocal(
			root.Position.X / studsPerM,
			root.Position.Z / studsPerM
		)
		if localRes.armIndex == armIndex then
			return localRes.localForward
		end
		return localRes.localForward
	end
	return nil
end

local function handleRequestTrackPickup(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local userId = math.floor(player.UserId)
	local data = DataService.GetData(userId)
	local state = _states[userId]
	if data == nil or state == nil then
		return false, "track_state_missing"
	end

	local worldId = payload.worldId :: string
	if worldId ~= state.worldId then
		return false, "world_mismatch"
	end

	local localForward = payload.localForward :: number
	local localLateral = payload.localLateral :: number
	local halfW = ArmCoordinateUtil.trackHalfWidth(localForward)
	if localForward < SPAWN_MIN_FORWARD - 4 or math.abs(localLateral) > halfW + 6.0 then
		return false, "out_of_track_bounds"
	end

	local pickupKind = payload.pickupKind :: string
	local entityId = payload.entityId :: string
	local rollGrowthMult = EconomyService.GetEffectiveRollGrowthMultiplier(data, true, _clockFn())
	local worldDef = WorldConfig.WORLDS[state.worldId]

	if pickupKind == "candy" then
		local candy = state.candies[entityId]
		if candy == nil then
			return false, "candy_not_found"
		end
		local df = candy.localForward - localForward
		local dl = candy.localLateral - localLateral
		if df * df + dl * dl > PICKUP_MAX_DIST_METERS * PICKUP_MAX_DIST_METERS then
			return false, "pickup_too_far"
		end

		state.candies[entityId] = nil
		state.candyCount = math.max(0, state.candyCount - 1)
		destroyRobloxPoolAnchor(state.armIndex, entityId)

		local foodGain = if worldDef ~= nil then worldDef.foodDiameterGain else 0.45
		local goldenMult = if candy.isGolden then 3.0 else 1.0
		local delta = foodGain * goldenMult * rollGrowthMult * 0.35
		state.diameter =
			math.min(MAX_BALL_DIAMETER, math.floor((state.diameter + delta) * 100 + 0.5) / 100)

		spawnOneCandy(state)
		EconomyService.PushStateSnapshot(player)
		NetRouter.SendToClient(player, NetContract.S2C.VfxSfxCue, {
			cueId = "candy_pickup",
			intensity = if candy.isGolden then 1.0 else 0.7,
			sourceUserId = userId,
		})
		return true, nil
	end

	if pickupKind == "pet" then
		local wildPet = state.wildPets[entityId]
		if wildPet == nil then
			return false, "wild_pet_not_found"
		end
		local df = wildPet.localForward - localForward
		local dl = wildPet.localLateral - localLateral
		if df * df + dl * dl > PICKUP_MAX_DIST_METERS * PICKUP_MAX_DIST_METERS then
			return false, "pickup_too_far"
		end

		local species = PetConfig.getPetSpecies(wildPet.speciesId)
		if state.diameter < species.minBallDiameter then
			return false, "diameter_too_small"
		end

		local maxStick = getMaxStickCapacity(data)
		local newPower =
			PetConfig.computePetCoinsPerSec(wildPet.speciesId, wildPet.mutation, 0, "S")

		if #state.attachedPets >= maxStick then
			local weakestIdx: number? = nil
			local weakestPower = math.huge
			for idx, item in ipairs(state.attachedPets) do
				local pw = PetConfig.computePetCoinsPerSec(item.speciesId, item.mutation, 0, "S")
				if pw < weakestPower then
					weakestPower = pw
					weakestIdx = idx
				end
			end
			if weakestIdx == nil or newPower <= weakestPower then
				return false, "ball_capacity_full"
			end
			state.attachedPets[weakestIdx] = {
				speciesId = wildPet.speciesId,
				mutation = wildPet.mutation,
			}
		else
			table.insert(state.attachedPets, {
				speciesId = wildPet.speciesId,
				mutation = wildPet.mutation,
			})
		end

		state.wildPets[entityId] = nil
		state.wildPetCount = math.max(0, state.wildPetCount - 1)
		destroyRobloxPoolAnchor(state.armIndex, entityId)

		local delta = species.ballGrowthGain * rollGrowthMult * 0.25
		state.diameter =
			math.min(MAX_BALL_DIAMETER, math.floor((state.diameter + delta) * 100 + 0.5) / 100)

		spawnOneWildPet(state, data)
		EconomyService.PushStateSnapshot(player)
		NetRouter.SendToClient(player, NetContract.S2C.VfxSfxCue, {
			cueId = "pet_stick",
			intensity = 0.85,
			comboCount = #state.attachedPets,
			sourceUserId = userId,
		})
		return true, nil
	end

	return false, "invalid_pickup_kind"
end

local function handleRequestBreakFragileWall(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local userId = math.floor(player.UserId)
	local state = _states[userId]
	if state == nil then
		return false, "track_state_missing"
	end

	local wallId = payload.wallId :: string
	if state.brokenWalls[wallId] then
		return false, "wall_already_broken"
	end

	local worldDef = WorldConfig.WORLDS[state.worldId]
	if worldDef == nil then
		return false, "unknown_world"
	end

	local foundWall: any = nil
	for _, w in ipairs(worldDef.fragileWalls) do
		if w.id == wallId then
			foundWall = w
			break
		end
	end
	if foundWall == nil then
		return false, "unknown_wall"
	end

	local localForward = payload.localForward :: number
	if math.abs(localForward - foundWall.localForward) > 14.0 then
		return false, "too_far_from_wall"
	end

	if state.diameter < foundWall.requiredDiameter then
		return false, "diameter_too_small"
	end

	state.brokenWalls[wallId] = true
	state.diameter = math.min(MAX_BALL_DIAMETER, state.diameter + 0.5)
	EconomyService.PushStateSnapshot(player)
	NetRouter.SendToClient(player, NetContract.S2C.VfxSfxCue, {
		cueId = "fragile_break",
		intensity = 1.0,
		shakePreset = "fragile_break",
		sourceUserId = userId,
	})
	return true, nil
end

local function handleRequestCashoutPop(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local userId = math.floor(player.UserId)
	local data = DataService.GetData(userId)
	local state = _states[userId]
	if data == nil or state == nil then
		return false, "track_state_missing"
	end

	local now = _clockFn()
	local portableAccess = hasPortableBeamAccess(data, now)
	if not portableAccess then
		local maxReturnForward = (ArmCoordinateUtil.HYSTERESIS.WALK_TO_ROLL_FORWARD or 65.0) + 9.0
		if typeof(payload) == "table" and typeof(payload.clientForward) == "number" then
			if (payload.clientForward :: number) > maxReturnForward then
				return false, "outside_cashout_zone"
			end
		end
		local charForward = getPlayerCharacterForward(player, state.armIndex)
		-- Allow replication lag tolerance for 76 m/s FlyHomeExpress launches while blocking mid-track exploits
		if charForward ~= nil and charForward > maxReturnForward + 30.0 then
			return false, "outside_cashout_zone"
		end
	end

	local worldDef = WorldConfig.WORLDS[state.worldId]
	local floorDiam = if worldDef ~= nil then worldDef.entryFloorDiameter else 1.2
	local worldMult = if worldDef ~= nil then worldDef.economyTierMultiplier else 1

	if #state.attachedPets == 0 and state.diameter <= floorDiam + 0.2 then
		return false, "nothing_to_cashout"
	end

	local petRawSum = 0
	for _, item in ipairs(state.attachedPets) do
		petRawSum += PetConfig.computePetCoinsPerSec(item.speciesId, item.mutation, 0, "S")
	end

	local globalMult = EconomyService.GetGlobalMultiplier(data, now)
	local diameterBonus = math.floor(state.diameter * 25 * worldMult)
	local totalPayout = math.max(50, math.floor((petRawSum * 2 + diameterBonus) * globalMult + 0.5))

	EconomyService.AddCoins(data, totalPayout)
	local capturedList = state.attachedPets
	state.attachedPets = {}
	state.brokenWalls = {}
	state.diameter = getInitialRunDiameter(data, state.worldId, portableAccess)

	if #capturedList > 0 then
		PetService.CaptureBatch(player, capturedList)
	else
		EconomyService.PushStateSnapshot(player)
	end

	if not state.firstCashoutLogged then
		state.firstCashoutLogged = true
		WorldBootstrap.LogFunnelStep(player, "onboarding", 4, "first_cashout_pop")
	end

	NetRouter.SendToClient(player, NetContract.S2C.VfxSfxCue, {
		cueId = "cashout_pop",
		intensity = 1.0,
		comboCount = #capturedList,
		shakePreset = "cashout_pop",
		sourceUserId = userId,
	})
	return true, nil
end

function TrackService.Init(options: { clockFn: (() -> number)?, rngFn: (() -> number)? }?): ()
	if _initialized then
		return
	end
	if options ~= nil then
		if options.clockFn ~= nil then
			_clockFn = options.clockFn
		end
		if options.rngFn ~= nil then
			_rngFn = options.rngFn
		end
	end
	_initialized = true
end

function TrackService.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		TrackService.Init()
	end
	_started = true

	EconomyService.SetSnowballStateProvider(buildSnowballSnapshot)

	NetRouter.RegisterHandler(NetContract.C2S.RequestTrackPickup, handleRequestTrackPickup)
	NetRouter.RegisterHandler(
		NetContract.C2S.RequestBreakFragileWall,
		handleRequestBreakFragileWall
	)
	NetRouter.RegisterHandler(NetContract.C2S.RequestCashoutPop, handleRequestCashoutPop)

	ArmAllocator.OnArmAllocated:Connect(function(userId: number, armIndex: number)
		local data = DataService.GetData(userId)
		local rawWorld = if data ~= nil then data.currentWorld else "w1"
		setupTrackForPlayer(userId, armIndex, normalizePlayableWorld(rawWorld))

		local janitor = ArmAllocator.GetPlayerJanitor(userId)
		if janitor ~= nil then
			janitor:Add(function()
				clearRobloxPool(armIndex)
				unmountTrackModel(armIndex)
			end, true)
		end
	end)

	ArmAllocator.OnArmReleased:Connect(function(userId: number, armIndex: number)
		_states[userId] = nil
		clearRobloxPool(armIndex)
		unmountTrackModel(armIndex)
	end)

	EconomyService.OnWorldSwitched:Connect(function(player: any, newWorldId: string)
		local userId = math.floor(player.UserId)
		local normalizedWorld: PlayableWorldId = normalizePlayableWorld(newWorldId)
		ArmAllocator.SyncPlayerAttributes(player, normalizedWorld)
		local armIndex = ArmAllocator.GetArm(userId)
		if armIndex == nil then
			return
		end
		setupTrackForPlayer(userId, armIndex, normalizedWorld)
		EconomyService.PushStateSnapshot(player)
	end)
end

function TrackService.ResetForTests(): ()
	_states = {}
	_entitySeq = 0
	_clockFn = os.time
	_rngFn = math.random
	_initialized = false
	_started = false
end

return TrackService
