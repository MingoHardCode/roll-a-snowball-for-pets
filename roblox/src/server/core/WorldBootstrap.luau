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

local function ensureFolder(parent: Instance, name: string): Folder
	local existing = parent:FindFirstChild(name)
	if existing ~= nil and existing:IsA("Folder") then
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

	ensureFolder(Workspace, "Hub")
	local armsFolder = ensureFolder(Workspace, "ArmsFolder")
	for armIndex = 0, 3 do
		local armFolder = ensureFolder(armsFolder, "Arm_" .. tostring(armIndex))
		ensureFolder(armFolder, "Yard_" .. tostring(armIndex))
		ensureFolder(armFolder, "TrackMount_" .. tostring(armIndex))
	end
	ensureFolder(Workspace, "CloudSea")
	ensureFolder(Workspace, "ActivePools")

	ensureFolder(ServerStorage, "TrackThemes")
	ensureFolder(ServerStorage, "YardStageModels")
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
end

function WorldBootstrap.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		WorldBootstrap.Init()
	end
	_started = true
end

return WorldBootstrap
