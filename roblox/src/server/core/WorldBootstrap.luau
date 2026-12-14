--!strict
-- V6.6 World Bootstrapper:
--   1. Registers 5 PhysicsService CollisionGroups & collision matrix
--   2. Locks Workspace StreamingEnabled = true (160 / 768 studs)
--   3. Ensures canonical V6.6 Workspace & ServerStorage folders (Hub, ArmsFolder/Arm_0..3, CloudSea, ActivePools)
--   4. Provides safe AnalyticsService telemetry helper

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local AssetContract: any
if isRoblox then
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	AssetContract =
		dynamicRequire(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("AssetContract"))
else
	AssetContract = require("../../shared/AssetContract")
end

local WorldBootstrap = {}

local _initialized = false
local _started = false

-- Non-destructive container ensure: preserves existing Folder OR Model prebuilt by SceneReconstructor
local function ensureContainerIfMissing(parent: Instance, name: string): Instance
	local existing = parent:FindFirstChild(name)
	if existing ~= nil then
		return existing
	end
	local folder = Instance.new("Folder")
	folder.Name = name
	folder.Parent = parent
	return folder
end

local function setupCollisionGroups(): ()
	local PhysicsService = game:GetService("PhysicsService")
	for _, groupName in pairs(AssetContract.COLLISION_GROUPS) do
		pcall(function()
			PhysicsService:RegisterCollisionGroup(groupName)
		end)
	end
	for _, rule in ipairs(AssetContract.COLLISION_MATRIX) do
		pcall(function()
			PhysicsService:CollisionGroupSetCollidable(rule.groupA, rule.groupB, rule.collidable)
		end)
	end
end

local function setupWorkspaceTree(): ()
	local Workspace = game:GetService("Workspace")
	local ServerStorage = game:GetService("ServerStorage")

	pcall(function()
		Workspace.StreamingEnabled = true
		Workspace.StreamingMinRadius = AssetContract.ENVELOPE_CAPS.STREAMING_MIN_RADIUS_STUDS
		Workspace.StreamingTargetRadius = AssetContract.ENVELOPE_CAPS.STREAMING_TARGET_RADIUS_STUDS
	end)

	ensureContainerIfMissing(Workspace, "Hub")
	local armsFolder = ensureContainerIfMissing(Workspace, "ArmsFolder")
	for armIndex = 0, 3 do
		local armFolder = ensureContainerIfMissing(armsFolder, "Arm_" .. tostring(armIndex))
		ensureContainerIfMissing(armFolder, "Yard_" .. tostring(armIndex))
		ensureContainerIfMissing(armFolder, "TrackMount_" .. tostring(armIndex))
	end
	ensureContainerIfMissing(Workspace, "CloudSea")
	ensureContainerIfMissing(Workspace, "ActivePools")

	ensureContainerIfMissing(ServerStorage, "TrackThemes")
	ensureContainerIfMissing(ServerStorage, "YardStageModels")
end

local function matchesAnyName(instanceName: string, patterns: { string }): boolean
	for _, pat in ipairs(patterns) do
		if string.find(instanceName, pat, 1, true) ~= nil then
			return true
		end
	end
	return false
end

function WorldBootstrap.MarkModelPersistent(model: Model): ()
	if not isRoblox then
		return
	end
	pcall(function()
		model.ModelStreamingMode = Enum.ModelStreamingMode.Persistent
	end)
end

-- Marks Hub Center Fountain & 4 Arm-End Landmarks as ModelStreamingMode.Persistent under StreamingEnabled
function WorldBootstrap.ConfigurePersistentLandmarks(): number
	if not isRoblox then
		return 0
	end
	local Workspace = game:GetService("Workspace")
	local CollectionService = game:GetService("CollectionService")
	local count = 0
	local marked: { [Model]: boolean } = {}

	local function markIfModel(inst: Instance): ()
		if inst:IsA("Model") and not marked[inst] then
			marked[inst] = true
			WorldBootstrap.MarkModelPersistent(inst)
			count += 1
		end
	end

	-- 1. Tagged PersistentLandmark / TeleportPortal models
	for _, tag in ipairs({
		AssetContract.TAGS.PERSISTENT_LANDMARK,
		AssetContract.TAGS.TELEPORT_PORTAL,
	}) do
		for _, inst in ipairs(CollectionService:GetTagged(tag)) do
			markIfModel(inst)
		end
	end

	-- 2. Hub center fountain models
	local hub = Workspace:FindFirstChild("Hub")
	if hub ~= nil then
		for _, desc in ipairs(hub:GetDescendants()) do
			if
				desc:IsA("Model")
				and matchesAnyName(desc.Name, AssetContract.PERSISTENT_LANDMARKS.HUB_FOUNTAIN_NAMES)
			then
				markIfModel(desc)
			end
		end
	end

	-- 3. 4 Arm-end landmarks inside ArmsFolder/Arm_0..3
	local extraArmLandmarkNames = {
		"w1_landmark",
		"w1_end_landmarks",
		"AnimatedFerrisWheel",
		"ClockTowerCandyRain",
	}
	local armsFolder = Workspace:FindFirstChild("ArmsFolder")
	if armsFolder ~= nil then
		for armIndex = 0, 3 do
			local armFolder = armsFolder:FindFirstChild("Arm_" .. tostring(armIndex))
			if armFolder ~= nil then
				for _, desc in ipairs(armFolder:GetDescendants()) do
					if
						desc:IsA("Model")
						and (
							matchesAnyName(
								desc.Name,
								AssetContract.PERSISTENT_LANDMARKS.ARM_LANDMARK_NAMES
							) or matchesAnyName(desc.Name, extraArmLandmarkNames)
						)
					then
						markIfModel(desc)
					end
				end
			end
		end
	end

	return count
end

function WorldBootstrap.LogFunnelStep(
	player: any,
	funnelName: string,
	stepNumber: number,
	stepName: string
): boolean
	if not isRoblox then
		return true
	end
	local AnalyticsService = game:GetService("AnalyticsService")
	local ok = pcall(function()
		AnalyticsService:LogOnboardingFunnelStepEvent(player, stepNumber, stepName)
	end)
	if not ok then
		pcall(function()
			AnalyticsService:LogFunnelStepEvent(player, funnelName, nil, stepNumber, stepName)
		end)
	end
	return ok
end

function WorldBootstrap.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	if not isRoblox then
		return
	end
	setupCollisionGroups()
	setupWorkspaceTree()
	WorldBootstrap.ConfigurePersistentLandmarks()
end

function WorldBootstrap.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		WorldBootstrap.Init()
	end
	_started = true
	if isRoblox then
		WorldBootstrap.ConfigurePersistentLandmarks()
	end
end

return WorldBootstrap
