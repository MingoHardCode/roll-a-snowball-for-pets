--!strict
-- V6.6 4-Player Arm Slot Allocator (Arm_0..3) with Janitor Lifecycle Cleanup
-- Maps each player deterministically to one quadrant Arm (0=North, 1=East, 2=South, 3=West).

local DataService = require("./DataService")

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local ArmCoordinateUtil: any
local WorldConfig: any
if isRoblox then
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	ArmCoordinateUtil =
		dynamicRequire(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("ArmCoordinateUtil"))
	WorldConfig =
		dynamicRequire(ReplicatedStorage:WaitForChild("Config"):WaitForChild("WorldConfig"))
else
	ArmCoordinateUtil = require("../../shared/ArmCoordinateUtil")
	WorldConfig = require("../../config/WorldConfig")
end

export type PlayerLike = DataService.PlayerLike

export type JanitorLike = {
	Add: (self: JanitorLike, object: any, methodName: (boolean | string)?, index: any?) -> any,
	Cleanup: (self: JanitorLike) -> (),
	Destroy: (self: JanitorLike) -> (),
	LinkToInstance: ((self: JanitorLike, obj: Instance, allowMultiple: boolean?) -> any)?,
}

local function createJanitor(): JanitorLike
	if isRoblox then
		local ReplicatedStorage = game:GetService("ReplicatedStorage")
		local packages = ReplicatedStorage:FindFirstChild("Packages")
		local janitorMod = if packages ~= nil then packages:FindFirstChild("Janitor") else nil
		if janitorMod ~= nil and janitorMod:IsA("ModuleScript") then
			local Janitor = dynamicRequire(janitorMod)
			return Janitor.new() :: JanitorLike
		end
	end

	local tasks: { { obj: any, methodName: (boolean | string)? } } = {}
	local j = {} :: any
	function j:Add(object: any, methodName: (boolean | string)?): any
		table.insert(tasks, { obj = object, methodName = methodName })
		return object
	end
	function j:Cleanup(): ()
		for i = #tasks, 1, -1 do
			local item = tasks[i]
			tasks[i] = nil
			local obj = item.obj
			local m = item.methodName
			if typeof(obj) == "function" then
				pcall(obj)
			elseif
				typeof(obj) == "table"
				and typeof(m) == "string"
				and typeof(obj[m]) == "function"
			then
				pcall(obj[m], obj)
			end
		end
	end
	function j:Destroy(): ()
		self:Cleanup()
	end
	return j :: JanitorLike
end

local function createSignal(): DataService.SimpleSignal
	if isRoblox then
		local ReplicatedStorage = game:GetService("ReplicatedStorage")
		local packages = ReplicatedStorage:FindFirstChild("Packages")
		local goodSignalMod = if packages ~= nil then packages:FindFirstChild("GoodSignal") else nil
		if goodSignalMod ~= nil and goodSignalMod:IsA("ModuleScript") then
			local GoodSignal = dynamicRequire(goodSignalMod)
			return GoodSignal.new() :: DataService.SimpleSignal
		end
	end
	local listeners: { (...any) -> () } = {}
	local sig = {} :: any
	function sig:Connect(fn: (...any) -> ()): DataService.SignalConnection
		table.insert(listeners, fn)
		return {
			Disconnect = function()
				local idx = table.find(listeners, fn)
				if idx ~= nil then
					table.remove(listeners, idx)
				end
			end,
		}
	end
	function sig:Fire(...: any): ()
		for _, fn in ipairs(table.clone(listeners)) do
			fn(...)
		end
	end
	function sig:DisconnectAll(): ()
		table.clear(listeners)
	end
	return sig :: DataService.SimpleSignal
end

local ArmAllocator = {}

ArmAllocator.MAX_ARMS = 4

ArmAllocator.OnArmAllocated = createSignal()
ArmAllocator.OnArmReleased = createSignal()

local _initialized = false
local _started = false
local _userToArm: { [number]: number } = {}
local _armToUser: { [number]: number } = {}
local _userJanitors: { [number]: JanitorLike } = {}

local function extractUserId(playerOrId: { UserId: number } | number): number
	if typeof(playerOrId) == "number" then
		return math.floor(playerOrId)
	end
	return math.floor((playerOrId :: { UserId: number }).UserId)
end

local function teleportCharacterToArm(character: Model, armIndex: number): ()
	local spawnCF = ArmAllocator.GetSpawnCFrame(armIndex)
	if spawnCF == nil then
		return
	end
	local hrp = character:FindFirstChild("HumanoidRootPart")
	if hrp == nil then
		hrp = character:WaitForChild("HumanoidRootPart", 5)
	end
	if character.Parent == nil then
		return
	end
	character:PivotTo(spawnCF)
	if hrp ~= nil and hrp:IsA("BasePart") then
		hrp.AssemblyLinearVelocity = Vector3.zero
	end
	task.defer(function()
		local charParent: Instance? = character.Parent
		if charParent ~= nil then
			character:PivotTo(spawnCF)
			local root = character:FindFirstChild("HumanoidRootPart")
			if root ~= nil and root:IsA("BasePart") then
				root.AssemblyLinearVelocity = Vector3.zero
			end
		end
	end)
end

local function bindPlayerSpawn(playerInst: Instance, userId: number, janitor: JanitorLike): ()
	if not playerInst:IsA("Player") then
		return
	end
	local player = playerInst :: Player
	local function handleCharacter(character: Model): ()
		task.spawn(function()
			if character.Parent == nil then
				character.AncestryChanged:Wait()
			end
			local currentArm = _userToArm[userId]
			if currentArm ~= nil then
				teleportCharacterToArm(character, currentArm)
			end
		end)
	end

	janitor:Add(player.CharacterAdded:Connect(handleCharacter), "Disconnect")
	if player.Character ~= nil then
		handleCharacter(player.Character)
	end
end

function ArmAllocator.SyncPlayerAttributes(
	playerOrId: { UserId: number } | number,
	worldIdOverride: string?
): ()
	if not isRoblox then
		return
	end
	local playerInst: Instance? = nil
	if typeof(playerOrId) == "Instance" then
		playerInst = playerOrId :: Instance
	else
		local userId = extractUserId(playerOrId)
		local Players = game:GetService("Players")
		local found = Players:GetPlayerByUserId(userId)
		if found ~= nil then
			playerInst = found
		end
	end
	if playerInst == nil then
		return
	end

	local userId = extractUserId(playerInst :: any)
	local armIndex = _userToArm[userId]
	if armIndex ~= nil then
		playerInst:SetAttribute("AssignedArm", armIndex)
	end

	local worldId = worldIdOverride
	if worldId == nil then
		local data = DataService.GetData(userId)
		worldId = if data ~= nil and typeof(data.currentWorld) == "string"
			then data.currentWorld
			else "w1"
	end
	playerInst:SetAttribute("ActiveWorldId", worldId)
end

function ArmAllocator.Init(): ()
	_initialized = true
end

function ArmAllocator.AllocateArm(playerOrId: PlayerLike | number): (number?, string?)
	if not _initialized then
		ArmAllocator.Init()
	end

	local userId = extractUserId(playerOrId)
	local existing = _userToArm[userId]
	if existing ~= nil then
		ArmAllocator.SyncPlayerAttributes(playerOrId)
		return existing, nil
	end

	local freeArm: number? = nil
	for armIndex = 0, ArmAllocator.MAX_ARMS - 1 do
		if _armToUser[armIndex] == nil then
			freeArm = armIndex
			break
		end
	end

	if freeArm == nil then
		return nil, "NO_FREE_ARM"
	end

	local assignedArm = freeArm :: number
	_userToArm[userId] = assignedArm
	_armToUser[assignedArm] = userId

	local janitor = createJanitor()
	janitor:Add(function()
		if _userToArm[userId] == assignedArm then
			_userToArm[userId] = nil
		end
		if _armToUser[assignedArm] == userId then
			_armToUser[assignedArm] = nil
		end
	end, true)

	local linkFn = janitor.LinkToInstance
	if isRoblox and typeof(playerOrId) == "Instance" and linkFn ~= nil then
		linkFn(janitor, playerOrId :: Instance, true)
	end

	_userJanitors[userId] = janitor
	ArmAllocator.SyncPlayerAttributes(playerOrId)
	if isRoblox and typeof(playerOrId) == "Instance" then
		bindPlayerSpawn(playerOrId :: Instance, userId, janitor)
	end

	ArmAllocator.OnArmAllocated:Fire(userId, assignedArm, playerOrId)
	return assignedArm, nil
end

function ArmAllocator.GetArm(playerOrId: PlayerLike | number): number?
	local userId = extractUserId(playerOrId)
	return _userToArm[userId]
end

function ArmAllocator.GetOccupant(armIndex: number): number?
	return _armToUser[armIndex]
end

function ArmAllocator.GetPlayerJanitor(playerOrId: PlayerLike | number): JanitorLike?
	local userId = extractUserId(playerOrId)
	return _userJanitors[userId]
end

function ArmAllocator.GetAllAssignments(): { [number]: number }
	return table.clone(_armToUser)
end

-- Returns canonical Zone B spawn coordinates in studs (xStuds, yStuds, zStuds, yawRadians)
function ArmAllocator.GetSpawnCoordinates(armIndex: number): (number, number, number, number)
	local spawnForwardM = WorldConfig.SPAWN_LOCAL_FORWARD or 46.5
	local wxM, wzM = ArmCoordinateUtil.armLocalToWorld(armIndex, spawnForwardM, 0)
	local studsPerMeter = ArmCoordinateUtil.STUDS_PER_METER or 4
	local yaw = ArmCoordinateUtil.ARM_ORIGIN_ANGLES[armIndex] or 0
	return wxM * studsPerMeter, 4.0, wzM * studsPerMeter, yaw
end

function ArmAllocator.GetSpawnCFrame(armIndex: number): CFrame?
	if not isRoblox then
		return nil
	end
	local x, y, z, yaw = ArmAllocator.GetSpawnCoordinates(armIndex)
	return CFrame.new(x, y, z) * CFrame.Angles(0, yaw, 0)
end

function ArmAllocator.ReleaseArm(playerOrId: PlayerLike | number): boolean
	local userId = extractUserId(playerOrId)
	local armIndex = _userToArm[userId]
	local janitor = _userJanitors[userId]
	_userJanitors[userId] = nil

	if janitor ~= nil then
		pcall(function()
			janitor:Destroy()
		end)
	end

	_userToArm[userId] = nil
	if armIndex ~= nil and _armToUser[armIndex] == userId then
		_armToUser[armIndex] = nil
	end

	if armIndex ~= nil then
		ArmAllocator.OnArmReleased:Fire(userId, armIndex)
		return true
	end
	return false
end

function ArmAllocator.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		ArmAllocator.Init()
	end
	_started = true

	DataService.OnPlayerLoaded:Connect(function(player: any)
		ArmAllocator.AllocateArm(player)
	end)
	DataService.OnPlayerRemoving:Connect(function(player: any)
		ArmAllocator.ReleaseArm(player)
	end)
end

function ArmAllocator.ResetForTests(): ()
	for userId in pairs(_userJanitors) do
		ArmAllocator.ReleaseArm(userId)
	end
	_userToArm = {}
	_armToUser = {}
	_userJanitors = {}
	_initialized = false
	_started = false
	ArmAllocator.OnArmAllocated:DisconnectAll()
	ArmAllocator.OnArmReleased:DisconnectAll()
end

return ArmAllocator
