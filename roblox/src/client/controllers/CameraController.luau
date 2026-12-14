--!strict
-- V6.6 Diameter-Adaptive Smooth Camera Controller
-- Ports Web GameEngine.ts camera feel:
--   - Dynamic extra distance, look-Y offset, and pitch scaling with snowball diameter
--   - Portrait viewport distance bonus (< 0.85 aspect ratio)
--   - SnapImmediate() for 0-second world-switch teleport without camera fly-through
--   - Additive shake + FOV offset hook for JuiceController

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local dynamicRequire: (any) -> any = require
local Packages = ReplicatedStorage:WaitForChild("Packages")
local Shared = ReplicatedStorage:WaitForChild("Shared")

local JanitorModule = dynamicRequire(Packages:WaitForChild("Janitor"))
local ArmCoordinateUtil = dynamicRequire(Shared:WaitForChild("ArmCoordinateUtil"))
local InputController = require("./InputController")
local JuiceController = require("../vfx/JuiceController")

export type CameraTargetProvider = () -> (Vector3, number, string)

local CameraController = {}
CameraController.Name = "CameraController"

local BASE_FOV = 62.0
local RENDER_STEP_NAME = "SnowballCameraStep"
local STUDS_PER_METER = ArmCoordinateUtil.STUDS_PER_METER

local _janitor: any = nil
local _initialized = false
local _started = false
local _enabled = true

local _targetProvider: CameraTargetProvider? = nil
local _camLookTarget = Vector3.zero
local _hasInitializedTarget = false

local _shakeOffsetStuds = Vector3.zero
local _fovDelta = 0.0

local function computeCameraCFrame(
	centerStuds: Vector3,
	diameterMeters: number,
	locomotionMode: string,
	aspect: number,
	snap: boolean,
	dt: number
): CFrame
	local yaw, pitch, baseDistanceMeters = InputController.GetCameraAngles()

	local isWalking = locomotionMode == "walking"
	local extraLookYMeters = if isWalking then 0 else math.max(0, (diameterMeters - 4.0) * 0.35)
	local extraDistMeters = if isWalking then 0 else math.max(0, (diameterMeters - 4.0) * 1.15)
	local extraPitch = if isWalking
		then 0
		else math.min(0.22, math.max(0, (diameterMeters - 6.0) * 0.012))

	local lookUpOffsetMeters = (if isWalking then 2.2 else 0.8) + extraLookYMeters
	local portraitBonusMeters = if aspect < 0.85 then 11.0 else 0.0
	local totalDistStuds = (baseDistanceMeters + portraitBonusMeters + extraDistMeters)
		* STUDS_PER_METER
	local effectivePitch = math.min(1.15, pitch + extraPitch)

	local desiredLook = Vector3.new(
		centerStuds.X,
		centerStuds.Y + lookUpOffsetMeters * STUDS_PER_METER,
		centerStuds.Z
	)

	if snap or not _hasInitializedTarget then
		_camLookTarget = desiredLook
		_hasInitializedTarget = true
	else
		local alpha = 1.0 - math.exp(-12.0 * math.min(0.05, dt))
		_camLookTarget = _camLookTarget:Lerp(desiredLook, alpha)
	end

	local cosPitch = math.cos(effectivePitch)
	local sinPitch = math.sin(effectivePitch)
	local offsetStuds = Vector3.new(
		math.sin(yaw) * cosPitch * totalDistStuds,
		sinPitch * totalDistStuds,
		math.cos(yaw) * cosPitch * totalDistStuds
	)

	local camPos = _camLookTarget + offsetStuds + _shakeOffsetStuds
	return CFrame.lookAt(camPos, _camLookTarget + _shakeOffsetStuds * 0.35)
end

local function onRenderStep(dt: number): ()
	if not _enabled or _targetProvider == nil then
		return
	end
	local camera = workspace.CurrentCamera
	if camera == nil then
		return
	end

	local centerStuds, diameterMeters, locomotionMode = _targetProvider()
	local viewport = camera.ViewportSize
	local aspect = if viewport.Y > 0 then viewport.X / viewport.Y else 1.77

	camera.CameraType = Enum.CameraType.Scriptable
	camera.CFrame = computeCameraCFrame(
		centerStuds,
		diameterMeters,
		locomotionMode,
		aspect,
		false,
		dt
	) * JuiceController.GetShakeCFrameOffset()
	camera.FieldOfView =
		math.clamp(BASE_FOV + _fovDelta + JuiceController.GetFovOffset(), 50.0, 92.0)
end

function CameraController.SetTargetProvider(provider: CameraTargetProvider): ()
	_targetProvider = provider
end

function CameraController.SetEnabled(enabled: boolean): ()
	_enabled = enabled
	local camera = workspace.CurrentCamera
	if camera ~= nil and not enabled then
		camera.CameraType = Enum.CameraType.Custom
	end
end

function CameraController.SetJuiceOffsets(shakeOffsetStuds: Vector3, fovDelta: number): ()
	_shakeOffsetStuds = shakeOffsetStuds
	_fovDelta = fovDelta
end

function CameraController.SnapImmediate(yaw: number?, pitch: number?): ()
	if yaw ~= nil or pitch ~= nil then
		InputController.ResetCameraOrientation(yaw, pitch)
	end
	_hasInitializedTarget = false

	if _targetProvider == nil then
		return
	end
	local camera = workspace.CurrentCamera
	if camera == nil then
		return
	end

	local centerStuds, diameterMeters, locomotionMode = _targetProvider()
	local viewport = camera.ViewportSize
	local aspect = if viewport.Y > 0 then viewport.X / viewport.Y else 1.77

	camera.CameraType = Enum.CameraType.Scriptable
	camera.CFrame = computeCameraCFrame(
		centerStuds,
		diameterMeters,
		locomotionMode,
		aspect,
		true,
		0.016
	) * JuiceController.GetShakeCFrameOffset()
	camera.FieldOfView =
		math.clamp(BASE_FOV + _fovDelta + JuiceController.GetFovOffset(), 50.0, 92.0)
end

function CameraController.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	_janitor = JanitorModule.new()
end

function CameraController.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		CameraController.Init()
	end
	_started = true

	RunService:BindToRenderStep(
		RENDER_STEP_NAME,
		Enum.RenderPriority.Camera.Value + 1,
		onRenderStep
	)
	if _janitor ~= nil then
		_janitor:Add(function()
			pcall(function()
				RunService:UnbindFromRenderStep(RENDER_STEP_NAME)
			end)
		end, true)
	end
end

function CameraController.Destroy(): ()
	if _janitor ~= nil then
		_janitor:Cleanup()
		_janitor = nil
	end
	_targetProvider = nil
	_hasInitializedTarget = false
	_initialized = false
	_started = false
end

return CameraController
