--!strict
-- Client JuiceController for Roll A Snowball For Pets! (V6.6)
-- Pure math port of src/vfx/JuiceEffects.ts:
--   - Volume-preserving Squash & Stretch curves (ball + independent Models/BaseParts)
--   - Pop-elastic & bounce-arc pure evaluators
--   - 13 ShakePresets with trauma decay + roll tilt
--   - Sprint / boost dynamic FOV stretch
--   - Local micro-pulse hitstop substitute (never freezes multiplayer physics or server state)

local VfxUtil = require("./VfxUtil")

export type ShakePreset =
	"ice_break"
	| "crystal_shatter"
	| "pinata_pop"
	| "boss_hit"
	| "boss_explode"
	| "bounce_land"
	| "firework_launch"
	| "fever_trigger"
	| "colossus_arrival"
	| "cannon_launch"
	| "gong_boom"
	| "disco_drop"
	| "stick_rare"

type JanitorLike = VfxUtil.JanitorLike

type ActiveSquash = {
	target: BasePart | Model,
	isModel: boolean,
	elapsed: number,
	duration: number,
	intensity: number,
	baseScale: number,
	baseSize: Vector3?,
}

local isRoblox = typeof(game) == "Instance"

local function newJanitor(): JanitorLike
	return VfxUtil.NewJanitor()
end

local function makeVec3(x: number, y: number, z: number): Vector3
	if isRoblox then
		return Vector3.new(x, y, z)
	end
	return ({ X = x, Y = y, Z = z, x = x, y = y, z = z } :: any) :: Vector3
end

local SHAKE_PRESET_TRAUMA: { [ShakePreset]: number } = table.freeze({
	stick_rare = 0.22,
	bounce_land = 0.34,
	disco_drop = 0.36,
	fever_trigger = 0.38,
	firework_launch = 0.44,
	ice_break = 0.48,
	cannon_launch = 0.54,
	colossus_arrival = 0.55,
	gong_boom = 0.62,
	crystal_shatter = 0.64,
	boss_hit = 0.38,
	pinata_pop = 0.58,
	boss_explode = 0.92,
})

local JuiceController = {}
JuiceController.Name = "JuiceController"
JuiceController.SHAKE_PRESET_TRAUMA = SHAKE_PRESET_TRAUMA

local _initialized = false
local _started = false
local _janitor: JanitorLike? = nil

-- Trauma screen shake state
local _trauma = 0
local _shakeTime = 0
local _shakeDecayPerSec = 1.85
local _maxOffsetStuds = 2.4 -- 0.85m * ~2.8 studs scaling for comfortable Roblox camera shake
local _maxRollRad = 0.024
local _shakeX = 0
local _shakeY = 0
local _shakeZ = 0
local _shakeRoll = 0

-- Dynamic FOV stretch state
local _targetFovOffset = 0
local _currentFovOffset = 0

-- Snowball squash pulse channel
local _ballSquashElapsed = 1
local _ballSquashDuration = 0.32
local _ballSquashIntensity = 0

-- Local micro-pulse substitute for 80ms Hitstop (cosmetic-only; zero physics/server freeze)
local _hitPulseRemaining = 0

-- Active per-object squash list
local _activeSquashes: { ActiveSquash } = {}

-- Pure function: volume-preserving Squash & Stretch scale vector
function JuiceController.EvaluateSquashStretch(
	elapsed: number,
	duration: number?,
	intensity: number?
): Vector3
	local dur = duration or 0.36
	local amp = intensity or 0.32
	if elapsed <= 0 or elapsed >= dur or dur <= 0 then
		return makeVec3(1, 1, 1)
	end
	local t = elapsed / dur
	local damping = math.exp(-5.5 * t)
	local osc = math.cos(t * math.pi * 3.5)
	local sy = math.max(0.45, 1 - amp * damping * osc)
	local sxz = 1 / math.sqrt(sy)
	return makeVec3(sxz, sy, sxz)
end

-- Pure function: elastic pop-in curve (0 -> ~1.22 -> 0.95 -> 1.0)
function JuiceController.EvaluatePopElastic(t: number): number
	if t <= 0 then
		return 0
	end
	if t >= 1 then
		return 1
	end
	local c4 = (2 * math.pi) / 3
	return (2 ^ (-9 * t)) * math.sin((t * 10 - 0.75) * c4) + 1
end

-- Pure function: parabolic bounce arc [0, 1] -> [0, 1, 0]
function JuiceController.EvaluateBounceArc(t: number): number
	local clamped = math.clamp(t, 0, 1)
	return 4 * clamped * (1 - clamped)
end

function JuiceController.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	_janitor = newJanitor()
end

function JuiceController.Start(): ()
	if not _initialized then
		JuiceController.Init()
	end
	if _started then
		return
	end
	_started = true

	if isRoblox and _janitor ~= nil then
		local RunService = game:GetService("RunService")
		local conn = RunService.RenderStepped:Connect(function(dt: number)
			JuiceController.Step(dt)
		end)
		_janitor:Add(conn, "Disconnect")
	end
end

function JuiceController.TriggerShake(presetOrAmount: ShakePreset | number): ()
	local amount: number
	if typeof(presetOrAmount) == "number" then
		amount = presetOrAmount
	else
		amount = SHAKE_PRESET_TRAUMA[presetOrAmount :: ShakePreset] or 0.35
	end
	if amount ~= amount or amount == math.huge or amount == -math.huge then
		return
	end
	_trauma = math.min(1, math.max(_trauma, amount))
end

function JuiceController.AddTrauma(amount: number): ()
	if amount ~= amount or amount <= 0 then
		return
	end
	_trauma = math.min(1, _trauma + amount)
end

function JuiceController.SetSprintFov(active: boolean, extraFov: number?): ()
	local bonus = extraFov or 11
	_targetFovOffset = if active then math.max(0, bonus) else 0
end

function JuiceController.TriggerBallSquash(intensity: number?, duration: number?): ()
	local amp = intensity or 0.24
	local dur = duration or 0.30
	_ballSquashElapsed = 0
	_ballSquashDuration = math.max(0.1, dur)
	_ballSquashIntensity = math.min(0.55, math.max(_ballSquashIntensity * 0.5, amp))
end

function JuiceController.GetBallSquashScale(): Vector3
	if _ballSquashElapsed >= _ballSquashDuration then
		return makeVec3(1, 1, 1)
	end
	return JuiceController.EvaluateSquashStretch(
		_ballSquashElapsed,
		_ballSquashDuration,
		_ballSquashIntensity
	)
end

-- Local multiplayer-safe substitute for Web 80ms Hitstop:
-- applies a crisp cosmetic ball squash + micro camera punch + local VFX dt slowdown
function JuiceController.TriggerLocalHitPulse(
	durationSec: number?,
	squashIntensity: number?,
	shakePreset: ShakePreset?
): ()
	local dur = math.clamp(durationSec or 0.08, 0.02, 0.14)
	_hitPulseRemaining = math.max(_hitPulseRemaining, dur)
	JuiceController.TriggerBallSquash(squashIntensity or 0.34, 0.28)
	if shakePreset ~= nil then
		JuiceController.TriggerShake(shakePreset)
	end
end

-- Cosmetic-only dt modulation (never pass this to physics or gameplay state!)
function JuiceController.ConsumeEffectiveDt(rawDt: number): number
	local safeDt = math.clamp(rawDt, 0, 0.05)
	if _hitPulseRemaining > 0 then
		_hitPulseRemaining = math.max(0, _hitPulseRemaining - safeDt)
		return safeDt * 0.12
	end
	return safeDt
end

function JuiceController.TriggerModelSquash(
	target: Model | BasePart,
	intensity: number?,
	duration: number?
): ()
	if not isRoblox then
		return
	end
	local amp = intensity or 0.32
	local dur = math.max(0.08, duration or 0.36)

	for _, item in ipairs(_activeSquashes) do
		if (item.target :: Instance) == (target :: Instance) then
			item.elapsed = 0
			item.duration = dur
			item.intensity = amp
			return
		end
	end

	local isModel = target:IsA("Model")
	local baseScale = if isModel then (target :: Model):GetScale() else 1
	local baseSize: Vector3? = if not isModel then (target :: BasePart).Size else nil

	table.insert(_activeSquashes, {
		target = target,
		isModel = isModel,
		elapsed = 0,
		duration = dur,
		intensity = amp,
		baseScale = baseScale,
		baseSize = baseSize,
	})
end

function JuiceController.Step(dt: number): ()
	local safeDt = math.clamp(dt, 0, 0.05)
	if safeDt <= 0 then
		return
	end

	-- 1. Update camera trauma shake
	_shakeTime += safeDt * 34
	if _trauma > 0 then
		local shakePower = _trauma * _trauma
		_shakeX = (math.sin(_shakeTime * 1.13) + math.cos(_shakeTime * 2.31) * 0.5)
			* 0.67
			* _maxOffsetStuds
			* shakePower
		_shakeY = (math.cos(_shakeTime * 1.47) + math.sin(_shakeTime * 2.79) * 0.5)
			* 0.67
			* _maxOffsetStuds
			* shakePower
		_shakeZ = math.sin(_shakeTime * 1.89) * 0.45 * _maxOffsetStuds * shakePower
		_shakeRoll = math.sin(_shakeTime * 1.63) * _maxRollRad * shakePower
		_trauma = math.max(0, _trauma - _shakeDecayPerSec * safeDt)
	else
		_shakeX = 0
		_shakeY = 0
		_shakeZ = 0
		_shakeRoll = 0
	end

	-- 2. Smoothly interpolate dynamic FOV stretch
	local lerpSpeed = if _targetFovOffset > _currentFovOffset then 10 else 6.5
	local alpha = 1 - math.exp(-lerpSpeed * safeDt)
	_currentFovOffset += (_targetFovOffset - _currentFovOffset) * alpha
	if math.abs(_targetFovOffset - _currentFovOffset) < 0.01 then
		_currentFovOffset = _targetFovOffset
	end

	-- 3. Update snowball squash channel
	if _ballSquashElapsed < _ballSquashDuration then
		_ballSquashElapsed += safeDt
		if _ballSquashElapsed >= _ballSquashDuration then
			_ballSquashIntensity = 0
		end
	end

	-- 4. Update independent Model/BasePart squash animations
	if isRoblox then
		for i = #_activeSquashes, 1, -1 do
			local item = _activeSquashes[i]
			if item.target.Parent == nil then
				table.remove(_activeSquashes, i)
				continue
			end
			item.elapsed += safeDt
			if item.elapsed >= item.duration then
				if item.isModel then
					(item.target :: Model):ScaleTo(item.baseScale)
				elseif item.baseSize ~= nil then
					(item.target :: BasePart).Size = item.baseSize
				end
				table.remove(_activeSquashes, i)
				continue
			end

			local s =
				JuiceController.EvaluateSquashStretch(item.elapsed, item.duration, item.intensity)
			if item.isModel then
				-- Uniform model scale approximation using Y bounce envelope
				(item.target :: Model):ScaleTo(item.baseScale * s.Y)
			elseif item.baseSize ~= nil then
				local b = item.baseSize;
				(item.target :: BasePart).Size = Vector3.new(b.X * s.X, b.Y * s.Y, b.Z * s.Z)
			end
		end
	end
end

function JuiceController.GetShakeOffset(): Vector3
	return makeVec3(_shakeX, _shakeY, _shakeZ)
end

function JuiceController.GetShakeCFrameOffset(): CFrame
	if not isRoblox then
		return ({} :: any) :: CFrame
	end
	if _shakeX == 0 and _shakeY == 0 and _shakeZ == 0 and _shakeRoll == 0 then
		return CFrame.identity
	end
	return CFrame.new(_shakeX, _shakeY, _shakeZ) * CFrame.Angles(0, 0, _shakeRoll)
end

function JuiceController.GetFovOffset(): number
	return _currentFovOffset
end

function JuiceController.GetTrauma(): number
	return _trauma
end

function JuiceController.ApplyToCamera(camera: Camera?, baseFov: number?): ()
	if not isRoblox then
		return
	end
	local WorkspaceService = game:GetService("Workspace")
	local targetCam = camera or WorkspaceService.CurrentCamera
	if targetCam == nil then
		return
	end
	local base = baseFov or 70
	local shakeCf = JuiceController.GetShakeCFrameOffset()
	if shakeCf ~= CFrame.identity then
		targetCam.CFrame = targetCam.CFrame * shakeCf
	end
	local desiredFov = base + _currentFovOffset
	if math.abs(desiredFov - targetCam.FieldOfView) > 0.05 then
		targetCam.FieldOfView = desiredFov
	end
end

function JuiceController.Clear(): ()
	_trauma = 0
	_shakeTime = 0
	_shakeX = 0
	_shakeY = 0
	_shakeZ = 0
	_shakeRoll = 0
	_targetFovOffset = 0
	_currentFovOffset = 0
	_ballSquashElapsed = 1
	_ballSquashIntensity = 0
	_hitPulseRemaining = 0
	table.clear(_activeSquashes)
end

function JuiceController.Destroy(): ()
	if _janitor ~= nil then
		_janitor:Destroy()
		_janitor = nil
	end
	JuiceController.Clear()
	_initialized = false
	_started = false
end

function JuiceController.ResetForTests(): ()
	JuiceController.Destroy()
end

return JuiceController
