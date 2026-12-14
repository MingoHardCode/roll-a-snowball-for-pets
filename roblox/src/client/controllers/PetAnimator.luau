--!strict
-- V6.6 Zero-Humanoid Procedural Pet Animator
-- Drives wild pets ("run"), snowball-stuck pets ("stuck"), and showcase pets ("idle")
-- via batched CFrame transforms on a single RunService.Heartbeat connection.
-- Supports multi-part Toy-Box fallback models and multi-mesh imported models seamlessly.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local dynamicRequire: (any) -> any = require
local Packages = ReplicatedStorage:WaitForChild("Packages")
local JanitorModule = dynamicRequire(Packages:WaitForChild("Janitor"))

export type PetAnimMode = "idle" | "run" | "stuck"

type PartOffset = {
	part: BasePart,
	offset: CFrame,
}

type AnimatedEntry = {
	model: Model,
	partOffsets: { PartOffset },
	mode: PetAnimMode,
	phase: number,
	isAttachedToBall: boolean,
	worldOrigin: CFrame,
}

local PetAnimator = {}
PetAnimator.Name = "PetAnimator"

local _janitor: any = nil
local _initialized = false
local _started = false
local _elapsed = 0
local _phaseCounter = 0

local _entries: { AnimatedEntry } = {}
local _indexByModel: { [Model]: number } = {}

local function collectPartOffsets(model: Model): { PartOffset }
	local primary = model.PrimaryPart
	local offsets: { PartOffset } = {}
	if primary == nil then
		return offsets
	end

	local primaryCF = primary.CFrame
	local descendants = model:GetDescendants()
	for i = 1, #descendants do
		local desc = descendants[i]
		if desc:IsA("BasePart") and desc ~= primary then
			table.insert(offsets, {
				part = desc,
				offset = primaryCF:ToObjectSpace(desc.CFrame),
			})
		end
	end
	return offsets
end

function PetAnimator.Register(model: Model, mode: PetAnimMode, isAttachedToBall: boolean?): ()
	local existingIdx = _indexByModel[model]
	if existingIdx ~= nil then
		local entry = _entries[existingIdx]
		if entry ~= nil then
			entry.mode = mode
			entry.isAttachedToBall = isAttachedToBall == true
			entry.worldOrigin = model:GetPivot()
			if #entry.partOffsets == 0 then
				entry.partOffsets = collectPartOffsets(model)
			end
		end
		return
	end

	_phaseCounter += 1
	local entry: AnimatedEntry = {
		model = model,
		partOffsets = collectPartOffsets(model),
		mode = mode,
		phase = (_phaseCounter * 1.37) % (math.pi * 2),
		isAttachedToBall = isAttachedToBall == true,
		worldOrigin = model:GetPivot(),
	}

	local idx = #_entries + 1
	_entries[idx] = entry
	_indexByModel[model] = idx
end

function PetAnimator.SetWorldOrigin(model: Model, cframe: CFrame): ()
	local idx = _indexByModel[model]
	if idx == nil then
		return
	end
	local entry = _entries[idx]
	if entry ~= nil then
		entry.worldOrigin = cframe
	end
end

function PetAnimator.SetMode(model: Model, mode: PetAnimMode): ()
	local idx = _indexByModel[model]
	if idx == nil then
		return
	end
	local entry = _entries[idx]
	if entry ~= nil then
		entry.mode = mode
	end
end

function PetAnimator.Unregister(model: Model): ()
	local idx = _indexByModel[model]
	if idx == nil then
		return
	end

	local lastIdx = #_entries
	if idx ~= lastIdx then
		local moved = _entries[lastIdx]
		_entries[idx] = moved
		_indexByModel[moved.model] = idx
	end
	_entries[lastIdx] = nil
	_indexByModel[model] = nil
end

function PetAnimator.GetActiveCount(): number
	return #_entries
end

function PetAnimator.Step(dt: number): ()
	_elapsed += dt
	local count = #_entries
	if count == 0 then
		return
	end

	for i = count, 1, -1 do
		local entry = _entries[i]
		local model = entry.model
		if model.Parent == nil then
			PetAnimator.Unregister(model)
			continue
		end

		local t = _elapsed + entry.phase
		local animOffset: CFrame

		if entry.mode == "stuck" then
			-- Cute leg-kick & squirm on snowball surface
			local kickYaw = math.sin(t * 15.0) * 0.22
			local kickPitch = math.cos(t * 12.0) * 0.14
			local hop = math.abs(math.sin(t * 10.0)) * 0.18
			animOffset = CFrame.new(0, hop, 0) * CFrame.Angles(kickPitch, kickYaw, 0)
		elseif entry.mode == "run" then
			local hop = math.abs(math.sin(t * 9.0)) * 0.48
			local waddle = math.sin(t * 9.0) * 0.14
			animOffset = CFrame.new(0, hop, 0) * CFrame.Angles(0, 0, waddle)
		else
			local bob = math.sin(t * 2.8) * 0.22
			local sway = math.sin(t * 1.4) * 0.08
			animOffset = CFrame.new(0, bob, 0) * CFrame.Angles(0, sway, 0)
		end

		local partOffsets = entry.partOffsets
		local primary = model.PrimaryPart
		if #partOffsets > 0 and primary ~= nil then
			local baseCF = if entry.isAttachedToBall then primary.CFrame else entry.worldOrigin
			local animatedRootCF = baseCF * animOffset
			for pIdx = 1, #partOffsets do
				local item = partOffsets[pIdx]
				if item.part.Parent ~= nil then
					item.part.CFrame = animatedRootCF * item.offset
				end
			end
		elseif not entry.isAttachedToBall then
			model:PivotTo(entry.worldOrigin * animOffset)
		end
	end
end

function PetAnimator.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	_janitor = JanitorModule.new()
end

function PetAnimator.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		PetAnimator.Init()
	end
	_started = true

	if _janitor ~= nil then
		_janitor:Add(
			RunService.Heartbeat:Connect(function(dt: number)
				PetAnimator.Step(math.min(0.05, dt))
			end),
			"Disconnect"
		)
	end
end

function PetAnimator.Destroy(): ()
	if _janitor ~= nil then
		_janitor:Cleanup()
		_janitor = nil
	end
	table.clear(_entries)
	table.clear(_indexByModel)
	_initialized = false
	_started = false
end

return PetAnimator
