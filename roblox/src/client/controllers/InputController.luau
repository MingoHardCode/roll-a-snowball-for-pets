--!strict
-- V6.6 Unified Client Input Controller
-- Supports PC (WASD/Arrows, Space/LeftShift sprint, Q/E + Right-Drag camera orbit, Wheel zoom),
-- Mobile (virtual joystick injection + touch camera orbit + TriggerSprint button hook),
-- and Gamepad (Thumbstick1 + ButtonX sprint).

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local dynamicRequire: (any) -> any = require
local Packages = ReplicatedStorage:WaitForChild("Packages")
local JanitorModule = dynamicRequire(Packages:WaitForChild("Janitor"))

local InputController = {}
InputController.Name = "InputController"

local MIN_PITCH = 0.22
local MAX_PITCH = 1.18
local MIN_DISTANCE_METERS = 12.0
local MAX_DISTANCE_METERS = 62.0
local DEFAULT_PITCH = 0.36
local DEFAULT_DISTANCE_METERS = 26.0

local _janitor: any = nil
local _initialized = false
local _started = false
local _enabled = true

local _keysDown: { [Enum.KeyCode]: boolean } = {}
local _virtualX = 0.0
local _virtualY = 0.0
local _gamepadX = 0.0
local _gamepadY = 0.0
local _sprintQueued = false
local _recallQueued = false
local _autoRollToggleQueued = false

local _cameraYaw = 0.0
local _targetCameraYaw = 0.0
local _cameraPitch = DEFAULT_PITCH
local _targetCameraPitch = DEFAULT_PITCH
local _cameraDistance = DEFAULT_DISTANCE_METERS
local _targetCameraDistance = DEFAULT_DISTANCE_METERS

local _isOrbitDragging = false
local _activeDragInput: InputObject? = nil

local function onInputBegan(input: InputObject, gameProcessed: boolean): ()
	if gameProcessed then
		return
	end

	if input.UserInputType == Enum.UserInputType.Keyboard then
		local keyCode = input.KeyCode
		_keysDown[keyCode] = true
		if keyCode == Enum.KeyCode.Space or keyCode == Enum.KeyCode.LeftShift then
			_sprintQueued = true
		elseif keyCode == Enum.KeyCode.R then
			_recallQueued = true
		elseif keyCode == Enum.KeyCode.F then
			_autoRollToggleQueued = true
		end
	elseif input.UserInputType == Enum.UserInputType.Gamepad1 then
		if input.KeyCode == Enum.KeyCode.ButtonX then
			_sprintQueued = true
		end
	elseif input.UserInputType == Enum.UserInputType.MouseButton2 then
		_isOrbitDragging = true
		_activeDragInput = input
	elseif input.UserInputType == Enum.UserInputType.Touch then
		-- Right-half viewport touch drags camera orbit cleanly alongside left-side virtual joystick
		local camera = workspace.CurrentCamera
		local viewportW = if camera ~= nil then camera.ViewportSize.X else 1280
		if input.Position.X >= viewportW * 0.35 and _activeDragInput == nil then
			_isOrbitDragging = true
			_activeDragInput = input
		end
	end
end

local function onInputEnded(input: InputObject, _gameProcessed: boolean): ()
	if input.UserInputType == Enum.UserInputType.Keyboard then
		_keysDown[input.KeyCode] = nil
	elseif
		input.UserInputType == Enum.UserInputType.MouseButton2
		or input.UserInputType == Enum.UserInputType.Touch
	then
		if _activeDragInput == input then
			_isOrbitDragging = false
			_activeDragInput = nil
		end
	end
end

local function onInputChanged(input: InputObject, gameProcessed: boolean): ()
	if input.UserInputType == Enum.UserInputType.Gamepad1 then
		if input.KeyCode == Enum.KeyCode.Thumbstick1 then
			local pos = input.Position
			if math.abs(pos.X) > 0.12 or math.abs(pos.Y) > 0.12 then
				_gamepadX = pos.X
				_gamepadY = pos.Y
			else
				_gamepadX = 0
				_gamepadY = 0
			end
		end
		return
	end

	if gameProcessed then
		return
	end

	if input.UserInputType == Enum.UserInputType.MouseWheel then
		_targetCameraDistance = math.clamp(
			_targetCameraDistance - input.Position.Z * 3.0,
			MIN_DISTANCE_METERS,
			MAX_DISTANCE_METERS
		)
	elseif
		(input.UserInputType == Enum.UserInputType.MouseMovement and _isOrbitDragging)
		or (input.UserInputType == Enum.UserInputType.Touch and _activeDragInput == input)
	then
		local delta = input.Delta
		_targetCameraYaw -= delta.X * 0.0055
		_targetCameraPitch = math.clamp(_targetCameraPitch + delta.Y * 0.0042, MIN_PITCH, MAX_PITCH)
	end
end

local function stepInput(dt: number): ()
	local clampedDt = math.min(0.05, dt)
	if _keysDown[Enum.KeyCode.Q] then
		_targetCameraYaw += 1.95 * clampedDt
	end
	if _keysDown[Enum.KeyCode.E] then
		_targetCameraYaw -= 1.95 * clampedDt
	end

	local smooth = 1.0 - math.exp(-15.0 * clampedDt)
	_cameraYaw += (_targetCameraYaw - _cameraYaw) * smooth
	_cameraPitch += (_targetCameraPitch - _cameraPitch) * smooth
	_cameraDistance += (_targetCameraDistance - _cameraDistance) * smooth
end

function InputController.SetVirtualJoystick(x: number, y: number): ()
	_virtualX = math.clamp(x, -1.0, 1.0)
	_virtualY = math.clamp(y, -1.0, 1.0)
end

function InputController.TriggerSprint(): ()
	if _enabled then
		_sprintQueued = true
	end
end

function InputController.ConsumeSprintPressed(): boolean
	if not _enabled then
		_sprintQueued = false
		return false
	end
	if not _sprintQueued then
		return false
	end
	_sprintQueued = false
	return true
end

function InputController.ConsumeRecallPressed(): boolean
	if not _enabled then
		_recallQueued = false
		return false
	end
	if not _recallQueued then
		return false
	end
	_recallQueued = false
	return true
end

function InputController.ConsumeAutoRollPressed(): boolean
	if not _enabled then
		_autoRollToggleQueued = false
		return false
	end
	if not _autoRollToggleQueued then
		return false
	end
	_autoRollToggleQueued = false
	return true
end

function InputController.SetEnabled(enabled: boolean): ()
	_enabled = enabled
	if not enabled then
		table.clear(_keysDown)
		_sprintQueued = false
		_recallQueued = false
		_autoRollToggleQueued = false
		_virtualX = 0
		_virtualY = 0
		_gamepadX = 0
		_gamepadY = 0
	end
end

function InputController.IsEnabled(): boolean
	return _enabled
end

function InputController.ResetCameraOrientation(yaw: number?, pitch: number?): ()
	local nextYaw = if yaw ~= nil then yaw else 0.0
	local nextPitch =
		math.clamp(if pitch ~= nil then pitch else DEFAULT_PITCH, MIN_PITCH, MAX_PITCH)
	_cameraYaw = nextYaw
	_targetCameraYaw = nextYaw
	_cameraPitch = nextPitch
	_targetCameraPitch = nextPitch
end

function InputController.GetCameraAngles(): (number, number, number)
	return _cameraYaw, _cameraPitch, _cameraDistance
end

-- Zero-GC tuple return: (worldX, worldZ, rawX, rawY, hasInput)
function InputController.GetMoveInput(): (number, number, number, number, boolean)
	if not _enabled then
		return 0, 0, 0, 0, false
	end

	local kbX = 0.0
	local kbY = 0.0
	if _keysDown[Enum.KeyCode.A] or _keysDown[Enum.KeyCode.Left] then
		kbX -= 1.0
	end
	if _keysDown[Enum.KeyCode.D] or _keysDown[Enum.KeyCode.Right] then
		kbX += 1.0
	end
	if _keysDown[Enum.KeyCode.W] or _keysDown[Enum.KeyCode.Up] then
		kbY += 1.0
	end
	if _keysDown[Enum.KeyCode.S] or _keysDown[Enum.KeyCode.Down] then
		kbY -= 1.0
	end

	local rawX = kbX
	local rawY = kbY
	if math.abs(_virtualX) > 0.05 or math.abs(_virtualY) > 0.05 then
		rawX = _virtualX
		rawY = _virtualY
	elseif math.abs(_gamepadX) > 0.12 or math.abs(_gamepadY) > 0.12 then
		rawX = _gamepadX
		rawY = _gamepadY
	end

	local len = math.sqrt(rawX * rawX + rawY * rawY)
	if len < 0.02 then
		return 0, 0, 0, 0, false
	end
	if len > 1.0 then
		rawX /= len
		rawY /= len
	end

	local c = math.cos(_cameraYaw)
	local s = math.sin(_cameraYaw)
	local forwardX = -s
	local forwardZ = -c
	local rightX = c
	local rightZ = -s

	local worldX = rightX * rawX + forwardX * rawY
	local worldZ = rightZ * rawX + forwardZ * rawY
	return worldX, worldZ, rawX, rawY, true
end

function InputController.IsTouchDevice(): boolean
	return UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled
end

function InputController.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	_janitor = JanitorModule.new()
end

function InputController.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		InputController.Init()
	end
	_started = true

	if _janitor ~= nil then
		_janitor:Add(UserInputService.InputBegan:Connect(onInputBegan), "Disconnect")
		_janitor:Add(UserInputService.InputEnded:Connect(onInputEnded), "Disconnect")
		_janitor:Add(UserInputService.InputChanged:Connect(onInputChanged), "Disconnect")
		_janitor:Add(RunService.RenderStepped:Connect(stepInput), "Disconnect")
	end
end

function InputController.Destroy(): ()
	if _janitor ~= nil then
		_janitor:Cleanup()
		_janitor = nil
	end
	table.clear(_keysDown)
	_activeDragInput = nil
	_isOrbitDragging = false
	_initialized = false
	_started = false
end

return InputController
