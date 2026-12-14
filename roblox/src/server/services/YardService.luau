--!strict
-- V6.6 Authoritative Yard Showcase (Lv.1-10), Biome Skins, Sky Islands & Visit Bonus Service
-- Manages Arm_0..3 Yard mounting, deterministic Lv.1-10 progression, and anti-abuse visit rewards.

local DataService = require("../core/DataService")
local ArmAllocator = require("../core/ArmAllocator")
local NetRouter = require("../core/NetRouter")
local EconomyService = require("./EconomyService")

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local NetContract: any
local ArmCoordinateUtil: any
local ShopConfig: any
local WorldConfig: any

if isRoblox then
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	local sharedFolder = ReplicatedStorage:WaitForChild("Shared")
	local configFolder = ReplicatedStorage:WaitForChild("Config")
	NetContract = dynamicRequire(sharedFolder:WaitForChild("NetContract"))
	ArmCoordinateUtil = dynamicRequire(sharedFolder:WaitForChild("ArmCoordinateUtil"))
	ShopConfig = dynamicRequire(configFolder:WaitForChild("ShopConfig"))
	WorldConfig = dynamicRequire(configFolder:WaitForChild("WorldConfig"))
else
	NetContract = require("../../shared/NetContract")
	ArmCoordinateUtil = require("../../shared/ArmCoordinateUtil")
	ShopConfig = require("../../config/ShopConfig")
	WorldConfig = require("../../config/WorldConfig")
end

local YardService = {}

local _initialized = false
local _started = false
local _clockFn: () -> number = os.time

-- Anti-abuse visit bonus trackers
local _lastGlobalVisitAt: { [number]: number } = {}
local _lastPairVisitAt: { [number]: { [number]: number } } = {}
local _recentVisitTimestamps: { [number]: { number } } = {}

local function extractUserId(playerOrId: EconomyService.PlayerLike | number): number
	if typeof(playerOrId) == "number" then
		return math.floor(playerOrId)
	end
	return math.floor((playerOrId :: EconomyService.PlayerLike).UserId)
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

local function hasOwnedSkin(data: DataService.PlayerSaveData, skinId: string): boolean
	for _, id in ipairs(data.ownedYardSkins) do
		if id == skinId then
			return true
		end
	end
	return false
end

local function getYardContainer(armIndex: number): Instance?
	if not isRoblox then
		return nil
	end
	local Workspace = game:GetService("Workspace")
	local armsFolder = Workspace:FindFirstChild("ArmsFolder")
	if armsFolder == nil then
		return nil
	end
	local armFolder = armsFolder:FindFirstChild("Arm_" .. tostring(armIndex))
	if armFolder == nil then
		return nil
	end
	local yardContainer = armFolder:FindFirstChild("Yard_" .. tostring(armIndex))
	if yardContainer ~= nil and (yardContainer:IsA("Folder") or yardContainer:IsA("Model")) then
		return yardContainer
	end
	return nil
end

local function clearMountedYardChildren(yardContainer: Instance): ()
	for _, child in ipairs(yardContainer:GetChildren()) do
		if child:GetAttribute("ManagedByYardService") == true then
			child:Destroy()
		end
	end
end

local function mountTemplateIfPresent(
	yardContainer: Instance,
	template: Instance?,
	armCFrame: CFrame,
	mountName: string
): ()
	if template == nil then
		return
	end
	local clone = template:Clone()
	clone.Name = mountName
	clone:SetAttribute("ManagedByYardService", true)
	if clone:IsA("Model") then
		clone:PivotTo(armCFrame)
	elseif clone:IsA("BasePart") then
		clone.CFrame = armCFrame
	end
	clone.Parent = yardContainer
end

function YardService.RefreshPlayerYard(playerOrId: EconomyService.PlayerLike | number): boolean
	local userId = extractUserId(playerOrId)
	local armIndex = ArmAllocator.GetArm(userId)
	local data = DataService.GetData(userId)
	if armIndex == nil or data == nil then
		return false
	end

	local yardContainer = getYardContainer(armIndex)
	if yardContainer == nil then
		return true
	end

	local levelDef = ShopConfig.YARD_LEVELS[math.clamp(math.floor(data.yardShowcaseLevel), 1, 10)]
	local stage = if levelDef ~= nil then levelDef.stage else 1

	local equippedPets: { EconomyService.OwnedPet } = {}
	for _, pet in ipairs(data.pets) do
		if pet.isEquipped then
			table.insert(equippedPets, pet :: any)
		end
	end
	table.sort(equippedPets, function(a, b)
		return (a.equipSlotIndex or 999) < (b.equipSlotIndex or 999)
	end)
	local equippedSpeciesIds: { string } = {}
	local equippedMutations: { string } = {}
	for _, pet in ipairs(equippedPets) do
		table.insert(equippedSpeciesIds, pet.speciesId)
		table.insert(equippedMutations, pet.mutation)
	end

	yardContainer:SetAttribute("OwnerUserId", userId)
	yardContainer:SetAttribute("YardLevel", data.yardShowcaseLevel)
	yardContainer:SetAttribute("YardStage", stage)
	yardContainer:SetAttribute("ActiveYardSkin", data.activeYardSkin)
	yardContainer:SetAttribute("UnlockedSkyIslands", table.concat(data.unlockedSkyIslands, ","))
	yardContainer:SetAttribute("EquippedPetIds", table.concat(equippedSpeciesIds, ","))
	yardContainer:SetAttribute("EquippedPetMutations", table.concat(equippedMutations, ","))
	yardContainer:SetAttribute("EquippedPetCount", #equippedSpeciesIds)

	clearMountedYardChildren(yardContainer)

	local ServerStorage = game:GetService("ServerStorage")
	local yardModelsRoot = ServerStorage:FindFirstChild("YardStageModels")
	if yardModelsRoot == nil then
		return true
	end

	local yaw = ArmCoordinateUtil.ARM_ORIGIN_ANGLES[armIndex] or 0
	local armCFrame = CFrame.Angles(0, yaw, 0)

	local stage1Folder = yardModelsRoot:FindFirstChild("Stage1_Plots")
	if stage1Folder ~= nil then
		local plotName = "Lv" .. tostring(math.min(3, data.yardShowcaseLevel))
		mountTemplateIfPresent(
			yardContainer,
			stage1Folder:FindFirstChild(plotName),
			armCFrame,
			"MountedStage1Plot"
		)
	end

	if stage >= 2 then
		local stage2Folder = yardModelsRoot:FindFirstChild("Stage2_Terraces")
		if stage2Folder ~= nil then
			local terraceName = "Lv" .. tostring(math.clamp(data.yardShowcaseLevel, 4, 6))
			mountTemplateIfPresent(
				yardContainer,
				stage2Folder:FindFirstChild(terraceName),
				armCFrame,
				"MountedStage2Terrace"
			)
		end

		if data.activeYardSkin ~= "default" then
			local skinsFolder = yardModelsRoot:FindFirstChild("Stage2_Skins")
			if skinsFolder ~= nil then
				local skinModelMap: { [string]: string } = {
					arctic_xmas = "Skin_ArcticXmas",
					tropical_resort = "Skin_TropicalResort",
					pastel_cyber = "Skin_PastelCyber",
					festive_newyear = "Skin_FestiveNewYear",
				}
				local modelName = skinModelMap[data.activeYardSkin]
				if modelName ~= nil then
					mountTemplateIfPresent(
						yardContainer,
						skinsFolder:FindFirstChild(modelName),
						armCFrame,
						"MountedYardSkin"
					)
				end
			end
		end
	end

	if #data.unlockedSkyIslands > 0 then
		local skyFolder = yardModelsRoot:FindFirstChild("Stage3_SkyIslands")
		if skyFolder ~= nil then
			for _, islandId in ipairs(data.unlockedSkyIslands) do
				mountTemplateIfPresent(
					yardContainer,
					skyFolder:FindFirstChild("Island_" .. islandId),
					armCFrame,
					"MountedSkyIsland_" .. islandId
				)
			end
		end
	end

	return true
end

local function clearArmYard(armIndex: number): ()
	local yardContainer = getYardContainer(armIndex)
	if yardContainer == nil then
		return
	end
	yardContainer:SetAttribute("OwnerUserId", nil)
	yardContainer:SetAttribute("YardLevel", nil)
	yardContainer:SetAttribute("YardStage", nil)
	yardContainer:SetAttribute("ActiveYardSkin", nil)
	yardContainer:SetAttribute("UnlockedSkyIslands", nil)
	yardContainer:SetAttribute("EquippedPetIds", nil)
	yardContainer:SetAttribute("EquippedPetMutations", nil)
	yardContainer:SetAttribute("EquippedPetCount", nil)
	clearMountedYardChildren(yardContainer)
end

local function handleRequestUpgradeYard(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local targetLevel = math.floor(payload.targetLevel :: number)
	if targetLevel <= data.yardShowcaseLevel then
		return false, "already_unlocked"
	end
	if targetLevel ~= data.yardShowcaseLevel + 1 then
		return false, "must_upgrade_sequentially"
	end

	local levelDef = ShopConfig.YARD_LEVELS[targetLevel]
	if levelDef == nil then
		return false, "unknown_yard_level"
	end

	if data.rebirthCount < levelDef.requiredRebirths then
		return false, "rebirth_required"
	end

	if not EconomyService.SpendCoins(data, levelDef.coinsCost) then
		return false, "insufficient_coins"
	end

	data.yardShowcaseLevel = targetLevel
	if levelDef.unlocksSkyIsland ~= nil then
		appendUniqueString(data.unlockedSkyIslands, levelDef.unlocksSkyIsland)
	end

	YardService.RefreshPlayerYard(player)
	EconomyService.PushStateSnapshot(player)
	NetRouter.SendToClient(player, NetContract.S2C.VfxSfxCue, {
		cueId = "yard_upgrade",
		intensity = 1.0,
		shakePreset = "medium",
		sourceUserId = player.UserId,
	})
	return true, nil
end

local function handleRequestEquipYardSkin(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local data = DataService.GetData(player.UserId)
	if data == nil then
		return false, "session_not_active"
	end

	local skinId = payload.skinId :: string
	if not hasOwnedSkin(data, skinId) then
		return false, "skin_not_owned"
	end

	data.activeYardSkin = skinId
	YardService.RefreshPlayerYard(player)
	EconomyService.PushStateSnapshot(player)
	return true, nil
end

local function handleRequestVisitBonus(
	player: NetRouter.PlayerLike,
	payload: any
): (boolean, string?)
	local visitorId = math.floor(player.UserId)
	local hostId = math.floor(payload.hostUserId :: number)
	if visitorId == hostId then
		return false, "cannot_visit_self"
	end

	local visitorData = DataService.GetData(visitorId)
	if visitorData == nil then
		return false, "session_not_active"
	end

	if not DataService.IsSessionActive(hostId) or ArmAllocator.GetArm(hostId) == nil then
		return false, "host_not_in_server"
	end

	local hostData = DataService.GetData(hostId)
	if hostData == nil then
		return false, "host_data_unavailable"
	end

	local now = _clockFn()
	local cfg = WorldConfig.VISIT_BONUS

	local lastGlobal = _lastGlobalVisitAt[visitorId] or 0
	if now - lastGlobal < cfg.globalCooldownSec then
		return false, "visit_global_cooldown"
	end

	local pairMap = _lastPairVisitAt[visitorId]
	if pairMap == nil then
		pairMap = {}
		_lastPairVisitAt[visitorId] = pairMap
	end
	local lastPair = pairMap[hostId] or 0
	if now - lastPair < cfg.targetYardCooldownSec then
		return false, "visit_target_cooldown"
	end

	local recentList = _recentVisitTimestamps[visitorId]
	if recentList == nil then
		recentList = {}
		_recentVisitTimestamps[visitorId] = recentList
	end
	local pruned: { number } = {}
	for _, ts in ipairs(recentList) do
		if now - ts < 600 then
			table.insert(pruned, ts)
		end
	end
	_recentVisitTimestamps[visitorId] = pruned
	if #pruned >= cfg.maxRewardsPer10Min then
		return false, "visit_rate_cap_reached"
	end

	_lastGlobalVisitAt[visitorId] = now
	pairMap[hostId] = now
	table.insert(pruned, now)

	local cps = EconomyService.GetTotalCoinsPerSec(visitorData, now)
	local yardScale = 1 + cfg.perYardLevelBonus * hostData.yardShowcaseLevel
	local rawReward = cps * cfg.durationMultiplierSec * yardScale
	local reward = math.max(cfg.minCoins, math.floor(rawReward + 0.5))

	EconomyService.AddCoins(visitorData, reward)
	EconomyService.PushStateSnapshot(player)
	NetRouter.SendToClient(player, NetContract.S2C.VfxSfxCue, {
		cueId = "candy_pickup",
		intensity = 0.8,
		sourceUserId = visitorId,
	})
	return true, nil
end

function YardService.Init(options: { clockFn: (() -> number)? }?): ()
	if _initialized then
		return
	end
	if options ~= nil and options.clockFn ~= nil then
		_clockFn = options.clockFn
	end
	_initialized = true
end

function YardService.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		YardService.Init()
	end
	_started = true

	NetRouter.RegisterHandler(NetContract.C2S.RequestUpgradeYard, handleRequestUpgradeYard)
	NetRouter.RegisterHandler(NetContract.C2S.RequestEquipYardSkin, handleRequestEquipYardSkin)
	NetRouter.RegisterHandler(NetContract.C2S.RequestVisitBonus, handleRequestVisitBonus)

	ArmAllocator.OnArmAllocated:Connect(function(userId: number, armIndex: number)
		local janitor = ArmAllocator.GetPlayerJanitor(userId)
		if janitor ~= nil then
			janitor:Add(function()
				clearArmYard(armIndex)
			end, true)
		end
		YardService.RefreshPlayerYard(userId)
	end)

	ArmAllocator.OnArmReleased:Connect(function(userId: number, armIndex: number)
		clearArmYard(armIndex)
		_lastGlobalVisitAt[userId] = nil
		_lastPairVisitAt[userId] = nil
		_recentVisitTimestamps[userId] = nil
	end)

	EconomyService.OnEquippedPetsChanged:Connect(function(player: any)
		if player ~= nil then
			YardService.RefreshPlayerYard(player)
		end
	end)
end

function YardService.ResetForTests(): ()
	_lastGlobalVisitAt = {}
	_lastPairVisitAt = {}
	_recentVisitTimestamps = {}
	_clockFn = os.time
	_initialized = false
	_started = false
end

return YardService
