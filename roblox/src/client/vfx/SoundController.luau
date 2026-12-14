--!strict
-- Client SoundController for Roll A Snowball For Pets! (V6.6)
-- Mounts SoundService SoundGroups (BGM & SFX), pools SFX Sound instances with Janitor,
-- supports pentatonic stick-pop pitch escalation, +0.05 cashout pet pitch step,
-- and safely skips any placeholder "rbxassetid://0" entry with zero errors/warnings.

local AudioCatalog = require("./AudioCatalog")
local VfxUtil = require("./VfxUtil")

export type WorldId = AudioCatalog.WorldId
export type EasterEggId = AudioCatalog.EasterEggId
type JanitorLike = VfxUtil.JanitorLike

local isRoblox = typeof(game) == "Instance"

local function newJanitor(): JanitorLike
	return VfxUtil.NewJanitor()
end

local SFX_POOL_SIZE = 16

local SoundController = {}
SoundController.Name = "SoundController"

local _initialized = false
local _started = false
local _janitor: JanitorLike? = nil

local _muted = false
local _bgmVolume = 0.65
local _sfxVolume = 0.85
local _currentBgmWorld: string = "plaza"

local _bgmGroup: SoundGroup? = nil
local _sfxGroup: SoundGroup? = nil
local _bgmPlayer: Sound? = nil
local _sfxPool: { Sound } = {}
local _sfxPoolCursor = 0

local _playedCount = 0
local _skippedPlaceholderCount = 0

local function clamp01(value: number): number
	if value ~= value or value == math.huge or value == -math.huge then
		return 0
	end
	return math.clamp(value, 0, 1)
end

local function applyGroupVolumes(): ()
	local effectiveBgm = if _muted then 0 else _bgmVolume
	local effectiveSfx = if _muted then 0 else _sfxVolume
	if _bgmGroup ~= nil then
		_bgmGroup.Volume = effectiveBgm
	end
	if _sfxGroup ~= nil then
		_sfxGroup.Volume = effectiveSfx
	end
end

local function nextPooledSfxSound(): Sound?
	if #_sfxPool == 0 then
		return nil
	end
	_sfxPoolCursor = (_sfxPoolCursor % #_sfxPool) + 1
	return _sfxPool[_sfxPoolCursor]
end

local function ensureAudioRig(): ()
	if not isRoblox or _bgmGroup ~= nil then
		return
	end
	local SoundService = game:GetService("SoundService")
	local janitor = _janitor
	if janitor == nil then
		janitor = newJanitor()
		_janitor = janitor
	end

	local existingBgmGroup = SoundService:FindFirstChild("ToyBox_BGMGroup")
	local bgmGroup: SoundGroup
	if existingBgmGroup ~= nil and existingBgmGroup:IsA("SoundGroup") then
		bgmGroup = existingBgmGroup
	else
		bgmGroup = Instance.new("SoundGroup")
		bgmGroup.Name = "ToyBox_BGMGroup"
		bgmGroup.Parent = SoundService;
		(janitor :: JanitorLike):Add(bgmGroup, "Destroy")
	end
	_bgmGroup = bgmGroup

	local existingSfxGroup = SoundService:FindFirstChild("ToyBox_SFXGroup")
	local sfxGroup: SoundGroup
	if existingSfxGroup ~= nil and existingSfxGroup:IsA("SoundGroup") then
		sfxGroup = existingSfxGroup
	else
		sfxGroup = Instance.new("SoundGroup")
		sfxGroup.Name = "ToyBox_SFXGroup"
		sfxGroup.Parent = SoundService;
		(janitor :: JanitorLike):Add(sfxGroup, "Destroy")
	end
	_sfxGroup = sfxGroup

	local bgmSound = Instance.new("Sound")
	bgmSound.Name = "ToyBox_BGMPlayer"
	bgmSound.Looped = true
	bgmSound.SoundGroup = bgmGroup
	bgmSound.Parent = bgmGroup;
	(janitor :: JanitorLike):Add(bgmSound, "Destroy")
	_bgmPlayer = bgmSound

	table.clear(_sfxPool)
	for i = 1, SFX_POOL_SIZE do
		local sfxSound = Instance.new("Sound")
		sfxSound.Name = string.format("ToyBox_SFX_%02d", i)
		sfxSound.Looped = false
		sfxSound.SoundGroup = sfxGroup
		sfxSound.Parent = sfxGroup;
		(janitor :: JanitorLike):Add(sfxSound, "Destroy")
		table.insert(_sfxPool, sfxSound)
	end

	applyGroupVolumes()
end

function SoundController.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	_janitor = newJanitor()
	if isRoblox then
		ensureAudioRig()
	end
end

function SoundController.Start(): ()
	if not _initialized then
		SoundController.Init()
	end
	if _started then
		return
	end
	_started = true
	SoundController.SetBgmWorld("plaza")
end

function SoundController.SetMuted(muted: boolean): ()
	_muted = muted == true
	applyGroupVolumes()
end

function SoundController.IsMuted(): boolean
	return _muted
end

function SoundController.SetBgmVolume(volume: number): ()
	_bgmVolume = clamp01(volume)
	applyGroupVolumes()
end

function SoundController.GetBgmVolume(): number
	return _bgmVolume
end

function SoundController.SetSfxVolume(volume: number): ()
	_sfxVolume = clamp01(volume)
	applyGroupVolumes()
end

function SoundController.GetSfxVolume(): number
	return _sfxVolume
end

function SoundController.SetBgmWorld(worldId: WorldId): boolean
	_currentBgmWorld = worldId
	local entry = AudioCatalog.GetBgm(worldId)
	if entry == nil then
		return false
	end

	if not AudioCatalog.IsValidAssetId(entry.assetId) then
		_skippedPlaceholderCount += 1
		if _bgmPlayer ~= nil then
			_bgmPlayer:Stop()
		end
		return false
	end

	if isRoblox and _bgmPlayer ~= nil then
		if _bgmPlayer.SoundId ~= entry.assetId then
			_bgmPlayer.SoundId = entry.assetId
		end
		_bgmPlayer.Volume = entry.defaultVolume
		_bgmPlayer.PlaybackSpeed = entry.basePitch
		_bgmPlayer.Looped = entry.looped
		if not _bgmPlayer.IsPlaying then
			_bgmPlayer:Play()
		end
	end

	_playedCount += 1
	return true
end

function SoundController.PlaySfx(
	sfxId: string,
	pitchOverride: number?,
	_worldPosition: Vector3?
): boolean
	local entry = AudioCatalog.GetSfx(sfxId)
	if entry == nil then
		return false
	end

	-- Safe skip for placeholder rbxassetid://0 so Studio Output stays 100% clean
	if not AudioCatalog.IsValidAssetId(entry.assetId) then
		_skippedPlaceholderCount += 1
		return false
	end

	if _muted or _sfxVolume <= 0 then
		return false
	end

	local targetPitch = if pitchOverride ~= nil then pitchOverride else entry.basePitch
	if targetPitch ~= targetPitch or targetPitch <= 0 then
		targetPitch = 1.0
	end

	if isRoblox then
		local sound = nextPooledSfxSound()
		if sound == nil then
			return false
		end
		sound:Stop()
		sound.SoundId = entry.assetId
		sound.Volume = entry.defaultVolume
		sound.PlaybackSpeed = math.clamp(targetPitch, 0.25, 3.0)
		sound.Looped = false
		sound:Play()
	end

	_playedCount += 1
	return true
end

function SoundController.PlayStickPop(comboStep: number): boolean
	local pitch = AudioCatalog.GetPentatonicPitch(comboStep)
	return SoundController.PlaySfx("stick_pop", pitch)
end

function SoundController.PlayCashoutPetStep(petIndex: number): boolean
	local entry = AudioCatalog.GetSfx("cashout_pet")
	local basePitch = if entry ~= nil then entry.basePitch else 1.0
	local step = if entry ~= nil then entry.pitchStep else 0.05
	local maxPitch = if entry ~= nil then entry.maxPitch else 2.0
	local pitch = AudioCatalog.GetCashoutStepPitch(petIndex, basePitch, step, maxPitch)
	return SoundController.PlaySfx("cashout_pet", pitch)
end

function SoundController.PlayEasterEggSfx(eggId: EasterEggId): boolean
	return SoundController.PlaySfx(eggId)
end

function SoundController.HandleCue(cueId: string, payload: { [string]: any }?): boolean
	local data = payload or ({} :: { [string]: any })
	if cueId == "stick_pop" then
		local step = if typeof(data.comboCount) == "number" then data.comboCount else 0
		return SoundController.PlayStickPop(step)
	elseif cueId == "cashout_pet" then
		local idx = if typeof(data.petIndex) == "number" then data.petIndex else 0
		return SoundController.PlayCashoutPetStep(idx)
	elseif cueId == "bgm_world" and typeof(data.worldId) == "string" then
		return SoundController.SetBgmWorld(data.worldId :: WorldId)
	end
	local pitch = if typeof(data.pitch) == "number" then data.pitch else nil
	return SoundController.PlaySfx(cueId, pitch)
end

function SoundController.GetStats(): {
	playedCount: number,
	skippedPlaceholderCount: number,
	currentBgmWorld: string,
	muted: boolean,
	bgmVolume: number,
	sfxVolume: number,
}
	return {
		playedCount = _playedCount,
		skippedPlaceholderCount = _skippedPlaceholderCount,
		currentBgmWorld = _currentBgmWorld,
		muted = _muted,
		bgmVolume = _bgmVolume,
		sfxVolume = _sfxVolume,
	}
end

function SoundController.Destroy(): ()
	if _janitor ~= nil then
		_janitor:Destroy()
		_janitor = nil
	end
	_bgmGroup = nil
	_sfxGroup = nil
	_bgmPlayer = nil
	table.clear(_sfxPool)
	_sfxPoolCursor = 0
	_initialized = false
	_started = false
end

function SoundController.ResetForTests(): ()
	SoundController.Destroy()
	_muted = false
	_bgmVolume = 0.65
	_sfxVolume = 0.85
	_currentBgmWorld = "plaza"
	_playedCount = 0
	_skippedPlaceholderCount = 0
end

return SoundController
