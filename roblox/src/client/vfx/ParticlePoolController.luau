--!strict
-- Client ParticlePoolController for Roll A Snowball For Pets! (V6.6)
-- Strictly enforces Roblox 2GB RAM mobile VFX envelope caps from AssetContract:
--   - ParticleEmitter count <= 28 (pre-allocated fixed 28-slot ring buffer)
--   - Estimated active particles < 260 (auto 50% downsampling under load + hard cap)
--   - Consumes local cues from SnowballController AND NetContract.S2C.VfxSfxCue (if present)

local VfxUtil = require("./VfxUtil")

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local AssetContract: any
local NetContract: any
if isRoblox then
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	local sharedFolder = ReplicatedStorage:WaitForChild("Shared")
	AssetContract = dynamicRequire(sharedFolder:WaitForChild("AssetContract"))
	NetContract = dynamicRequire(sharedFolder:WaitForChild("NetContract"))
else
	AssetContract = require("../../shared/AssetContract")
	NetContract = require("../../shared/NetContract")
end

export type ParticlesQuality = "low" | "medium" | "high"

export type EasterEggId =
	"egg_do_not_press"
	| "egg_dj_yeti"
	| "egg_giant_duck"
	| "egg_chimney_cannon"
	| "egg_banana_slip"
	| "egg_ufo_abduct"
	| "egg_fortune_gong"
	| "egg_developer_bench"

export type VfxCuePayload = {
	cueId: string?,
	position: any?,
	colorHex: string?,
	count: number?,
	intensity: number?,
	eggId: string?,
	comboCount: number?,
	petIndex: number?,
	worldId: string?,
}

type JanitorLike = VfxUtil.JanitorLike

type EmitterSlot = {
	attachment: Attachment?,
	emitter: ParticleEmitter?,
	activeCount: number,
	expiresAt: number,
	isContinuous: boolean,
	continuousRate: number,
	continuousLifetime: number,
}

type BurstPreset = {
	defaultCount: number,
	colorHex: string,
	minSpeed: number,
	maxSpeed: number,
	minLifetime: number,
	maxLifetime: number,
	sizeStart: number,
	sizeEnd: number,
	spreadDeg: number,
	accelerationY: number,
}

local function newJanitor(): JanitorLike
	return VfxUtil.NewJanitor()
end

local MAX_EMITTERS: number = AssetContract.ENVELOPE_CAPS.MAX_PARTICLE_EMITTERS or 28
local MAX_ACTIVE_PARTICLES: number = AssetContract.ENVELOPE_CAPS.MAX_ACTIVE_PARTICLES or 260
local STRICT_ACTIVE_CAP = MAX_ACTIVE_PARTICLES - 1 -- Strictly < 260
local DOWNSAMPLE_TRIGGER = math.floor(STRICT_ACTIVE_CAP * 0.7)
local TRAIL_SLOT_INDEX = 1
local FIRST_BURST_SLOT_INDEX = 2

local QUALITY_SCALE: { [ParticlesQuality]: number } = table.freeze({
	low = 0.35,
	medium = 0.68,
	high = 1.0,
})

local BURST_PRESETS: { [string]: BurstPreset } = table.freeze({
	pet_stick = table.freeze({
		defaultCount = 14,
		colorHex = "#FFE066",
		minSpeed = 6,
		maxSpeed = 14,
		minLifetime = 0.35,
		maxLifetime = 0.65,
		sizeStart = 0.65,
		sizeEnd = 0.05,
		spreadDeg = 180,
		accelerationY = -12,
	}),
	food_pickup = table.freeze({
		defaultCount = 8,
		colorHex = "#38BDF8",
		minSpeed = 5,
		maxSpeed = 10,
		minLifetime = 0.25,
		maxLifetime = 0.45,
		sizeStart = 0.45,
		sizeEnd = 0.05,
		spreadDeg = 120,
		accelerationY = -10,
	}),
	ice_break = table.freeze({
		defaultCount = 24,
		colorHex = "#7DD3FC",
		minSpeed = 10,
		maxSpeed = 24,
		minLifetime = 0.45,
		maxLifetime = 0.85,
		sizeStart = 0.9,
		sizeEnd = 0.1,
		spreadDeg = 160,
		accelerationY = -28,
	}),
	crystal_shatter = table.freeze({
		defaultCount = 28,
		colorHex = "#38BDF8",
		minSpeed = 12,
		maxSpeed = 28,
		minLifetime = 0.5,
		maxLifetime = 0.95,
		sizeStart = 1.0,
		sizeEnd = 0.1,
		spreadDeg = 175,
		accelerationY = -24,
	}),
	fever_burst = table.freeze({
		defaultCount = 30,
		colorHex = "#F472B6",
		minSpeed = 12,
		maxSpeed = 26,
		minLifetime = 0.45,
		maxLifetime = 0.85,
		sizeStart = 0.95,
		sizeEnd = 0.08,
		spreadDeg = 180,
		accelerationY = -8,
	}),
	pinata_pop = table.freeze({
		defaultCount = 32,
		colorHex = "#FFBE0B",
		minSpeed = 14,
		maxSpeed = 30,
		minLifetime = 0.55,
		maxLifetime = 1.0,
		sizeStart = 0.95,
		sizeEnd = 0.1,
		spreadDeg = 180,
		accelerationY = -22,
	}),
	coin_fountain = table.freeze({
		defaultCount = 18,
		colorHex = "#FACC15",
		minSpeed = 10,
		maxSpeed = 22,
		minLifetime = 0.5,
		maxLifetime = 0.9,
		sizeStart = 0.7,
		sizeEnd = 0.15,
		spreadDeg = 65,
		accelerationY = -32,
	}),
	firework_burst = table.freeze({
		defaultCount = 34,
		colorHex = "#FB7185",
		minSpeed = 16,
		maxSpeed = 34,
		minLifetime = 0.6,
		maxLifetime = 1.1,
		sizeStart = 1.0,
		sizeEnd = 0.05,
		spreadDeg = 180,
		accelerationY = -14,
	}),
	boss_hit = table.freeze({
		defaultCount = 18,
		colorHex = "#FB923C",
		minSpeed = 10,
		maxSpeed = 22,
		minLifetime = 0.35,
		maxLifetime = 0.7,
		sizeStart = 0.85,
		sizeEnd = 0.1,
		spreadDeg = 160,
		accelerationY = -20,
	}),
	boss_explode = table.freeze({
		defaultCount = 42,
		colorHex = "#FACC15",
		minSpeed = 18,
		maxSpeed = 38,
		minLifetime = 0.65,
		maxLifetime = 1.2,
		sizeStart = 1.25,
		sizeEnd = 0.08,
		spreadDeg = 180,
		accelerationY = -18,
	}),
	upgrade_sparkle = table.freeze({
		defaultCount = 18,
		colorHex = "#34D399",
		minSpeed = 6,
		maxSpeed = 15,
		minLifetime = 0.45,
		maxLifetime = 0.8,
		sizeStart = 0.65,
		sizeEnd = 0.05,
		spreadDeg = 140,
		accelerationY = 6,
	}),
	confetti = table.freeze({
		defaultCount = 26,
		colorHex = "#A855F7",
		minSpeed = 10,
		maxSpeed = 24,
		minLifetime = 0.6,
		maxLifetime = 1.15,
		sizeStart = 0.75,
		sizeEnd = 0.15,
		spreadDeg = 175,
		accelerationY = -16,
	}),
	water_splash = table.freeze({
		defaultCount = 22,
		colorHex = "#22D3EE",
		minSpeed = 9,
		maxSpeed = 20,
		minLifetime = 0.4,
		maxLifetime = 0.75,
		sizeStart = 0.8,
		sizeEnd = 0.1,
		spreadDeg = 130,
		accelerationY = -28,
	}),
})

local DEFAULT_PRESET: BurstPreset = BURST_PRESETS.pet_stick

local ParticlePoolController = {}
ParticlePoolController.Name = "ParticlePoolController"
ParticlePoolController.MAX_EMITTERS = MAX_EMITTERS
ParticlePoolController.MAX_ACTIVE_PARTICLES = MAX_ACTIVE_PARTICLES

local _initialized = false
local _started = false
local _janitor: JanitorLike? = nil
local _clockFn: () -> number = os.clock
local _quality: ParticlesQuality = "high"

local _slots: { EmitterSlot } = {}
local _burstCursor = FIRST_BURST_SLOT_INDEX - 1
local _downsampledCount = 0
local _totalEmitted = 0

local function parseColor(hex: string): Color3
	if isRoblox then
		local ok, c = pcall(Color3.fromHex, hex)
		if ok then
			return c
		end
		return Color3.fromRGB(255, 255, 255)
	end
	return ({} :: any) :: Color3
end

local function parseWorldPosition(pos: any): Vector3
	if typeof(pos) == "Vector3" then
		return pos
	end
	if typeof(pos) == "table" then
		local x = tonumber(pos.x or pos.X or pos[1]) or 0
		local y = tonumber(pos.y or pos.Y or pos[2]) or 0
		local z = tonumber(pos.z or pos.Z or pos[3]) or 0
		if isRoblox then
			return Vector3.new(x, y, z)
		end
		return ({ x = x, y = y, z = z } :: any) :: Vector3
	end
	if isRoblox then
		return Vector3.new(0, 0, 0)
	end
	return ({ x = 0, y = 0, z = 0 } :: any) :: Vector3
end

local function pruneExpiredSlots(now: number): number
	local totalActive = 0
	for _, slot in ipairs(_slots) do
		if slot.isContinuous then
			totalActive += slot.activeCount
		elseif slot.activeCount > 0 then
			if now >= slot.expiresAt then
				slot.activeCount = 0
				slot.expiresAt = 0
			else
				totalActive += slot.activeCount
			end
		end
	end
	return totalActive
end

local function ensurePoolAllocated(): ()
	if #_slots > 0 then
		return
	end
	local janitor = _janitor
	if janitor == nil then
		janitor = newJanitor()
		_janitor = janitor
	end

	local WorkspaceService: Workspace? = if isRoblox then game:GetService("Workspace") else nil
	local terrain: Terrain? = if WorkspaceService ~= nil then WorkspaceService.Terrain else nil

	for i = 1, MAX_EMITTERS do
		local attachment: Attachment? = nil
		local emitter: ParticleEmitter? = nil
		if isRoblox and terrain ~= nil then
			local att = Instance.new("Attachment")
			att.Name = string.format("ToyBoxVfxSlot_%02d", i)
			att.Parent = terrain;
			(janitor :: JanitorLike):Add(att, "Destroy")

			local pe = Instance.new("ParticleEmitter")
			pe.Name = string.format("ToyBoxEmitter_%02d", i)
			pe.Enabled = false
			pe.Rate = 0
			pe.LockedToPart = false
			pe.LightEmission = 0.25
			pe.Parent = att;
			(janitor :: JanitorLike):Add(pe, "Destroy")

			attachment = att
			emitter = pe
		end

		table.insert(_slots, {
			attachment = attachment,
			emitter = emitter,
			activeCount = 0,
			expiresAt = 0,
			isContinuous = (i == TRAIL_SLOT_INDEX),
			continuousRate = 0,
			continuousLifetime = 0.45,
		})
	end
end

local function nextBurstSlot(): EmitterSlot
	local burstPoolSize = math.max(1, MAX_EMITTERS - FIRST_BURST_SLOT_INDEX + 1)
	local offset = (_burstCursor - FIRST_BURST_SLOT_INDEX + 1) % burstPoolSize
	_burstCursor = FIRST_BURST_SLOT_INDEX + offset
	return _slots[_burstCursor]
end

local function configureAndEmitSlot(
	slot: EmitterSlot,
	preset: BurstPreset,
	worldPos: Vector3,
	colorHex: string,
	emitCount: number,
	now: number
): ()
	-- Recycle previous burst count cleanly if slot is overwritten in ring buffer
	slot.activeCount = emitCount
	slot.expiresAt = now + preset.maxLifetime
	slot.isContinuous = false

	if not isRoblox then
		return
	end

	if slot.attachment ~= nil then
		slot.attachment.WorldPosition = worldPos
	end
	local emitter = slot.emitter
	if emitter ~= nil then
		emitter.Enabled = false
		emitter.Rate = 0
		emitter.Color = ColorSequence.new(parseColor(colorHex))
		emitter.Speed = NumberRange.new(preset.minSpeed, preset.maxSpeed)
		emitter.Lifetime = NumberRange.new(preset.minLifetime, preset.maxLifetime)
		emitter.Size = NumberSequence.new({
			NumberSequenceKeypoint.new(0, preset.sizeStart),
			NumberSequenceKeypoint.new(1, preset.sizeEnd),
		})
		emitter.SpreadAngle = Vector2.new(preset.spreadDeg, preset.spreadDeg)
		emitter.Acceleration = Vector3.new(0, preset.accelerationY, 0)
		emitter.Drag = 1.5
		emitter:Emit(emitCount)
	end
end

local function connectRemoteIfReady(remote: Instance): ()
	if not remote:IsA("RemoteEvent") and not remote:IsA("UnreliableRemoteEvent") then
		return
	end
	local janitor = _janitor
	if janitor == nil then
		return
	end
	local conn = (remote :: any).OnClientEvent:Connect(function(payload: any)
		if typeof(payload) == "table" then
			ParticlePoolController.HandleNetworkCue(payload)
		end
	end)
	janitor:Add(conn, "Disconnect")
end

local function bindNetworkCues(): ()
	if not isRoblox or _janitor == nil then
		return
	end
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	local remotesFolder = ReplicatedStorage:FindFirstChild("Remotes")
	if remotesFolder == nil then
		return
	end
	local cueChannelName: string = (NetContract.S2C :: any).VfxSfxCue or "VfxSfxCue"
	local existing = remotesFolder:FindFirstChild(cueChannelName)
	if existing ~= nil then
		connectRemoteIfReady(existing)
	else
		local childConn = remotesFolder.ChildAdded:Connect(function(child: Instance)
			if child.Name == cueChannelName then
				connectRemoteIfReady(child)
			end
		end);
		(_janitor :: JanitorLike):Add(childConn, "Disconnect")
	end
end

function ParticlePoolController.Init(clockFn: (() -> number)?): ()
	if _initialized then
		return
	end
	_initialized = true
	_clockFn = clockFn or os.clock
	_janitor = newJanitor()
	ensurePoolAllocated()
end

function ParticlePoolController.Start(): ()
	if not _initialized then
		ParticlePoolController.Init()
	end
	if _started then
		return
	end
	_started = true

	if isRoblox then
		bindNetworkCues()
		local RunService = game:GetService("RunService")
		local hbConn = RunService.Heartbeat:Connect(function(dt: number)
			ParticlePoolController.Step(dt)
		end)
		if _janitor ~= nil then
			_janitor:Add(hbConn, "Disconnect")
		end
	end
end

function ParticlePoolController.SetQuality(quality: ParticlesQuality): ()
	if QUALITY_SCALE[quality] ~= nil then
		_quality = quality
	end
end

function ParticlePoolController.GetQuality(): ParticlesQuality
	return _quality
end

function ParticlePoolController.EmitBurst(
	cueId: string,
	worldPos: Vector3,
	colorHex: string?,
	countOverride: number?,
	intensity: number?
): number
	if not _initialized then
		ParticlePoolController.Init()
	end

	local now = _clockFn()
	local currentActive = pruneExpiredSlots(now)
	local preset = BURST_PRESETS[cueId] or DEFAULT_PRESET

	local mult = QUALITY_SCALE[_quality] or 1.0
	local scaleIntensity = if typeof(intensity) == "number" and intensity > 0
		then math.clamp(intensity, 0.25, 2.5)
		else 1.0
	local rawDesired = if typeof(countOverride) == "number" and countOverride > 0
		then countOverride
		else preset.defaultCount
	local desired = math.max(1, math.round(rawDesired * mult * scaleIntensity))

	-- Auto 50% downsampling when approaching or exceeding mobile active-particle ceiling
	local slot = nextBurstSlot()
	local availableWithOverwrite = STRICT_ACTIVE_CAP - (currentActive - slot.activeCount)
	if currentActive >= DOWNSAMPLE_TRIGGER or desired > availableWithOverwrite then
		desired = math.max(1, math.floor(desired * 0.5))
		_downsampledCount += 1
	end

	local finalCount = math.min(desired, math.max(0, availableWithOverwrite))
	if finalCount <= 0 then
		return 0
	end

	local chosenHex = if typeof(colorHex) == "string" and colorHex ~= ""
		then colorHex
		else preset.colorHex

	configureAndEmitSlot(slot, preset, worldPos, chosenHex, finalCount, now)
	_totalEmitted += finalCount
	return finalCount
end

function ParticlePoolController.SetContinuousTrail(
	active: boolean,
	worldPos: Vector3?,
	isFever: boolean?,
	colorHex: string?
): ()
	if not _initialized then
		ParticlePoolController.Init()
	end

	local slot = _slots[TRAIL_SLOT_INDEX]
	if slot == nil then
		return
	end

	local now = _clockFn()
	local currentActive = pruneExpiredSlots(now)
	local otherActive = currentActive - slot.activeCount

	if not active then
		slot.activeCount = 0
		slot.continuousRate = 0
		if isRoblox and slot.emitter ~= nil then
			slot.emitter.Enabled = false
			slot.emitter.Rate = 0
		end
		return
	end

	local qualMult = QUALITY_SCALE[_quality] or 1.0
	local desiredRate = math.round((if isFever == true then 28 else 14) * qualMult)
	local lifetime = if isFever == true then 0.5 else 0.38
	local estimatedParticles = math.ceil(desiredRate * lifetime)
	local available = math.max(0, STRICT_ACTIVE_CAP - otherActive)

	if estimatedParticles > available then
		desiredRate = math.max(0, math.floor((available * 0.5) / lifetime))
		estimatedParticles = math.min(available, math.ceil(desiredRate * lifetime))
		_downsampledCount += 1
	end

	slot.isContinuous = true
	slot.continuousRate = desiredRate
	slot.continuousLifetime = lifetime
	slot.activeCount = estimatedParticles

	if isRoblox then
		if slot.attachment ~= nil and worldPos ~= nil then
			slot.attachment.WorldPosition = worldPos
		end
		if slot.emitter ~= nil then
			local chosenHex = if typeof(colorHex) == "string" and colorHex ~= ""
				then colorHex
				elseif isFever == true then "#F472B6"
				else "#F8FAFC"
			slot.emitter.Color = ColorSequence.new(parseColor(chosenHex))
			slot.emitter.Speed = NumberRange.new(2, 6)
			slot.emitter.Lifetime = NumberRange.new(lifetime * 0.75, lifetime)
			slot.emitter.Size = NumberSequence.new({
				NumberSequenceKeypoint.new(0, if isFever == true then 0.85 else 0.5),
				NumberSequenceKeypoint.new(1, 0.05),
			})
			slot.emitter.SpreadAngle = Vector2.new(85, 85)
			slot.emitter.Acceleration = Vector3.new(0, 2, 0)
			slot.emitter.Rate = desiredRate
			slot.emitter.Enabled = desiredRate > 0
		end
	end
end

function ParticlePoolController.TriggerEasterEggVfx(eggId: EasterEggId, worldPos: Vector3): number
	if eggId == "egg_do_not_press" then
		return ParticlePoolController.EmitBurst("confetti", worldPos, "#EF4444", nil, 1.2)
	elseif eggId == "egg_dj_yeti" then
		return ParticlePoolController.EmitBurst("fever_burst", worldPos, "#C084FC", nil, 1.15)
	elseif eggId == "egg_giant_duck" then
		local a = ParticlePoolController.EmitBurst("water_splash", worldPos, "#22D3EE", nil, 1.1)
		local b = ParticlePoolController.EmitBurst("coin_fountain", worldPos, "#FACC15", 14, 1.0)
		return a + b
	elseif eggId == "egg_chimney_cannon" then
		return ParticlePoolController.EmitBurst("firework_burst", worldPos, "#FB923C", nil, 1.1)
	elseif eggId == "egg_banana_slip" then
		return ParticlePoolController.EmitBurst("confetti", worldPos, "#FACC15", nil, 1.1)
	elseif eggId == "egg_ufo_abduct" then
		return ParticlePoolController.EmitBurst("fever_burst", worldPos, "#22D3EE", nil, 1.15)
	elseif eggId == "egg_fortune_gong" then
		local a = ParticlePoolController.EmitBurst("firework_burst", worldPos, "#FBBF24", nil, 1.25)
		local b = ParticlePoolController.EmitBurst("coin_fountain", worldPos, "#FACC15", 20, 1.2)
		return a + b
	elseif eggId == "egg_developer_bench" then
		return ParticlePoolController.EmitBurst("coin_fountain", worldPos, "#34D399", 18, 1.0)
	end
	return ParticlePoolController.EmitBurst("confetti", worldPos)
end

function ParticlePoolController.HandleNetworkCue(payload: VfxCuePayload): number
	local pos = parseWorldPosition(payload.position)
	if typeof(payload.eggId) == "string" and payload.eggId ~= "" then
		return ParticlePoolController.TriggerEasterEggVfx(payload.eggId :: EasterEggId, pos)
	end
	local cueId = if typeof(payload.cueId) == "string" and payload.cueId ~= ""
		then payload.cueId
		else "pet_stick"
	return ParticlePoolController.EmitBurst(
		cueId,
		pos,
		payload.colorHex,
		payload.count,
		payload.intensity
	)
end

function ParticlePoolController.Step(_dt: number): ()
	if not _initialized then
		return
	end
	pruneExpiredSlots(_clockFn())
end

function ParticlePoolController.GetBudgetStats(): {
	activeEmitters: number,
	maxEmitters: number,
	estimatedActiveParticles: number,
	maxActiveParticles: number,
	downsampledCount: number,
	totalEmitted: number,
}
	local now = _clockFn()
	local estimated = pruneExpiredSlots(now)
	local activeEmitters = 0
	for _, slot in ipairs(_slots) do
		if slot.activeCount > 0 then
			activeEmitters += 1
		end
	end
	return {
		activeEmitters = activeEmitters,
		maxEmitters = MAX_EMITTERS,
		estimatedActiveParticles = estimated,
		maxActiveParticles = MAX_ACTIVE_PARTICLES,
		downsampledCount = _downsampledCount,
		totalEmitted = _totalEmitted,
	}
end

function ParticlePoolController.Destroy(): ()
	if _janitor ~= nil then
		_janitor:Destroy()
		_janitor = nil
	end
	table.clear(_slots)
	_burstCursor = FIRST_BURST_SLOT_INDEX - 1
	_initialized = false
	_started = false
end

function ParticlePoolController.ResetForTests(): ()
	ParticlePoolController.Destroy()
	_clockFn = os.clock
	_quality = "high"
	_downsampledCount = 0
	_totalEmitted = 0
end

return ParticlePoolController
