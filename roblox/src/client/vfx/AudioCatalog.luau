--!strict
-- Canonical Audio Catalog for Roll A Snowball For Pets! (V6.6)
-- Contains 5 World/Plaza BGM tracks, 15 Core SFX, and 8 Easter Egg SFX.
--
-- HOT-SWAP GUIDE FOR PRODUCER / AUDIO IMPORT:
--   Replace any "rbxassetid://0" string below with a valid Roblox Sound AssetId
--   (e.g., "rbxassetid://1234567890"). Zero code changes required in SoundController.
--   Entries left at "rbxassetid://0" are safely skipped at runtime with zero errors.

export type WorldId = "w1" | "w2" | "w3" | "w4" | "plaza"

export type EasterEggId =
	"egg_do_not_press"
	| "egg_dj_yeti"
	| "egg_giant_duck"
	| "egg_chimney_cannon"
	| "egg_banana_slip"
	| "egg_ufo_abduct"
	| "egg_fortune_gong"
	| "egg_developer_bench"

export type SoundKind = "bgm" | "sfx"

export type SoundEntry = {
	id: string,
	assetId: string,
	kind: SoundKind,
	defaultVolume: number,
	basePitch: number,
	looped: boolean,
	pitchStep: number?,
	maxPitch: number?,
	description: string,
}

local AudioCatalog = {}

-- Pentatonic semitone offsets for musical stick-pop combo escalation (matches src/vfx/SoundEngine.ts)
AudioCatalog.PENTATONIC_SEMITONES = table.freeze({ 0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24 })

-- 5 World + Central Plaza BGM Tracks
local bgmEntries: { [string]: SoundEntry } = {
	w1 = table.freeze({
		id = "bgm_w1",
		-- TODO_CREATOR_HUB_AUDIO: W1 Arctic Candy Slopes cheerful music-box loop
		assetId = "rbxassetid://0",
		kind = "bgm" :: SoundKind,
		defaultVolume = 0.55,
		basePitch = 1.0,
		looped = true,
		description = "W1 Arctic Candy Slopes — C major festive music-box BGM",
	}),
	w2 = table.freeze({
		id = "bgm_w2",
		-- TODO_CREATOR_HUB_AUDIO: W2 Tropical Resort marimba & steel-drum loop
		assetId = "rbxassetid://0",
		kind = "bgm" :: SoundKind,
		defaultVolume = 0.55,
		basePitch = 1.0,
		looped = true,
		description = "W2 Sunny Candy Island — F major marimba & steel-drum BGM",
	}),
	w3 = table.freeze({
		id = "bgm_w3",
		-- TODO_CREATOR_HUB_AUDIO: W3 Cyber Cosmos sparkly synth arpeggio loop
		assetId = "rbxassetid://0",
		kind = "bgm" :: SoundKind,
		defaultVolume = 0.52,
		basePitch = 1.0,
		looped = true,
		description = "W3 Cyber Candy Cosmos — sparkling synth arpeggio BGM",
	}),
	w4 = table.freeze({
		id = "bgm_w4",
		-- TODO_CREATOR_HUB_AUDIO: W4 New Year Firework City celebratory pentatonic loop
		assetId = "rbxassetid://0",
		kind = "bgm" :: SoundKind,
		defaultVolume = 0.58,
		basePitch = 1.0,
		looped = true,
		description = "W4 New Year Firework City — G major celebration BGM",
	}),
	plaza = table.freeze({
		id = "bgm_plaza",
		-- TODO_CREATOR_HUB_AUDIO: Central Hub warm campfire chime loop
		assetId = "rbxassetid://0",
		kind = "bgm" :: SoundKind,
		defaultVolume = 0.48,
		basePitch = 1.0,
		looped = true,
		description = "Central Hub Plaza — warm bell & cozy market BGM",
	}),
}
AudioCatalog.BGM = table.freeze(bgmEntries)

-- 15 Core Gameplay & UI SFX
local coreSfxEntries: { [string]: SoundEntry } = {
	-- 1. Pet stick pop (scaled by pentatonic combo step)
	stick_pop = table.freeze({
		id = "stick_pop",
		-- TODO_CREATOR_HUB_AUDIO: Crisp bubbly pop for sticking a pet onto the snowball
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.72,
		basePitch = 1.0,
		looped = false,
		description = "Pet stick pop (pentatonic pitch escalation)",
	}),
	-- 2. Pet stick combo milestone chime
	stick_combo = table.freeze({
		id = "stick_combo",
		-- TODO_CREATOR_HUB_AUDIO: Sparkly combo milestone sparkle
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.78,
		basePitch = 1.0,
		looped = false,
		description = "Combo milestone sparkle chime",
	}),
	-- 3. Candy / food pickup crunch-pop
	food_pickup = table.freeze({
		id = "food_pickup",
		-- TODO_CREATOR_HUB_AUDIO: Light candy pickup chime
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.62,
		basePitch = 1.0,
		looped = false,
		description = "Candy / food pickup chime",
	}),
	-- 4. Home cashout pinata pet launch (+0.05 pitch per pet across 59m line)
	cashout_pet = table.freeze({
		id = "cashout_pet",
		-- TODO_CREATOR_HUB_AUDIO: Ascending plucky chime for each pet arcing to R-1 cashout pad
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.75,
		basePitch = 1.0,
		looped = false,
		pitchStep = 0.05,
		maxPitch = 2.0,
		description = "Cashout pet arc chime (Pitch += 0.05 per pet)",
	}),
	-- 5. Fragile ice wall break (118m)
	ice_crack = table.freeze({
		id = "ice_crack",
		-- TODO_CREATOR_HUB_AUDIO: Crisp ice barrier crack & shatter
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.85,
		basePitch = 1.0,
		looped = false,
		description = "118m fragile ice wall break",
	}),
	-- 6. Crystal barrier shatter (170m)
	crystal_shatter = table.freeze({
		id = "crystal_shatter",
		-- TODO_CREATOR_HUB_AUDIO: Heavy crystalline explosion shatter
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.90,
		basePitch = 1.0,
		looped = false,
		description = "170m crystal wall shatter",
	}),
	-- 7. Sticky Fever activation fanfare
	fever_trigger = table.freeze({
		id = "fever_trigger",
		-- TODO_CREATOR_HUB_AUDIO: Energetic rainbow fever rush trigger
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.85,
		basePitch = 1.0,
		looped = false,
		description = "Sticky Fever activation burst",
	}),
	-- 8. Pinata cashout explosion boom
	pinata_boom = table.freeze({
		id = "pinata_boom",
		-- TODO_CREATOR_HUB_AUDIO: Toy-box confetti pinata pop boom
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.85,
		basePitch = 1.0,
		looped = false,
		description = "Home cashout pinata explosion",
	}),
	-- 9. Coin fountain jingle
	coin_jingle = table.freeze({
		id = "coin_jingle",
		-- TODO_CREATOR_HUB_AUDIO: Bright metallic coin cascade jingle
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.72,
		basePitch = 1.0,
		looped = false,
		description = "Coin fountain reward jingle",
	}),
	-- 10. Firework launcher / W4 celebration launch
	firework_launch = table.freeze({
		id = "firework_launch",
		-- TODO_CREATOR_HUB_AUDIO: Whistle + firework pop burst
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.80,
		basePitch = 1.0,
		looped = false,
		description = "Firework launch & sky burst",
	}),
	-- 11. Upgrade / Christmas tree / Rebirth holy chord
	upgrade_holy_chord = table.freeze({
		id = "upgrade_holy_chord",
		-- TODO_CREATOR_HUB_AUDIO: Uplifting major triad upgrade chime
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.78,
		basePitch = 1.0,
		looped = false,
		description = "Upgrade / Rebirth progression chord",
	}),
	-- 12. Boss hit / arena impact
	boss_hit = table.freeze({
		id = "boss_hit",
		-- TODO_CREATOR_HUB_AUDIO: Punchy snowball-vs-boss impact thud
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.85,
		basePitch = 1.0,
		looped = false,
		description = "NE Boss arena collision impact",
	}),
	-- 13. Spin wheel tick
	wheel_tick = table.freeze({
		id = "wheel_tick",
		-- TODO_CREATOR_HUB_AUDIO: Crisp wooden/plastic prize wheel peg tick
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.65,
		basePitch = 1.0,
		looped = false,
		description = "Lucky wheel peg tick",
	}),
	-- 14. Spin wheel jackpot / rare pet fanfare
	wheel_jackpot = table.freeze({
		id = "wheel_jackpot",
		-- TODO_CREATOR_HUB_AUDIO: Jackpot / rare pet discovery fanfare
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.88,
		basePitch = 1.0,
		looped = false,
		description = "Wheel jackpot & rare discovery fanfare",
	}),
	-- 15. Toy-box UI click
	ui_click = table.freeze({
		id = "ui_click",
		-- TODO_CREATOR_HUB_AUDIO: Soft tactile toy button click
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.60,
		basePitch = 1.0,
		looped = false,
		description = "Toy-Box UI button click",
	}),
}
AudioCatalog.CORE_SFX = table.freeze(coreSfxEntries)

-- 8 Viral Comedy Easter Egg SFX (1:1 aligned with EasterEggId)
local easterEggSfxEntries: { [string]: SoundEntry } = {
	egg_do_not_press = table.freeze({
		id = "egg_do_not_press",
		-- TODO_CREATOR_HUB_AUDIO: Comedic red-button klaxon alarm
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.85,
		basePitch = 1.0,
		looped = false,
		description = "Easter Egg 1: Do Not Press comedic alarm",
	}),
	egg_dj_yeti = table.freeze({
		id = "egg_dj_yeti",
		-- TODO_CREATOR_HUB_AUDIO: EDM bass drop & disco scratch
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.85,
		basePitch = 1.0,
		looped = false,
		description = "Easter Egg 2: DJ Yeti disco drop",
	}),
	egg_developer_bench = table.freeze({
		id = "egg_developer_bench",
		-- TODO_CREATOR_HUB_AUDIO: Secret quest / hush-money chime
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.80,
		basePitch = 1.0,
		looped = false,
		description = "Easter Egg 3: Developer bench discovery chime",
	}),
	egg_giant_duck = table.freeze({
		id = "egg_giant_duck",
		-- TODO_CREATOR_HUB_AUDIO: Giant rubber duck deep quack
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.88,
		basePitch = 0.9,
		looped = false,
		description = "Easter Egg 4: Giant Duck Emperor quack",
	}),
	egg_chimney_cannon = table.freeze({
		id = "egg_chimney_cannon",
		-- TODO_CREATOR_HUB_AUDIO: Cartoon cannon boom + ascending whistle
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.88,
		basePitch = 1.0,
		looped = false,
		description = "Easter Egg 5: Chimney cannon launch whistle",
	}),
	egg_banana_slip = table.freeze({
		id = "egg_banana_slip",
		-- TODO_CREATOR_HUB_AUDIO: Cartoon slide whistle + spring boing
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.82,
		basePitch = 1.0,
		looped = false,
		description = "Easter Egg 6: Banana 720-spin boing",
	}),
	egg_ufo_abduct = table.freeze({
		id = "egg_ufo_abduct",
		-- TODO_CREATOR_HUB_AUDIO: Sci-fi wobbly UFO tractor beam
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.82,
		basePitch = 1.0,
		looped = false,
		description = "Easter Egg 7: UFO abduction beam",
	}),
	egg_fortune_gong = table.freeze({
		id = "egg_fortune_gong",
		-- TODO_CREATOR_HUB_AUDIO: Resonant golden gong boom
		assetId = "rbxassetid://0",
		kind = "sfx" :: SoundKind,
		defaultVolume = 0.92,
		basePitch = 1.0,
		looped = false,
		description = "Easter Egg 8: Golden Fortune Gong boom",
	}),
}
AudioCatalog.EASTER_EGG_SFX = table.freeze(easterEggSfxEntries)

-- Merged SFX lookup table (Core SFX + Easter Egg SFX)
local allSfx: { [string]: SoundEntry } = table.clone(coreSfxEntries)
for k, entry in pairs(easterEggSfxEntries) do
	allSfx[k] = entry
end
AudioCatalog.SFX = table.freeze(allSfx)

function AudioCatalog.IsValidAssetId(assetId: string?): boolean
	if typeof(assetId) ~= "string" then
		return false
	end
	if assetId == "" or assetId == "0" or assetId == "rbxassetid://0" then
		return false
	end
	local numericPart = string.match(assetId, "^rbxassetid://(%d+)$")
	if numericPart ~= nil then
		return (tonumber(numericPart) or 0) > 0
	end
	local rawNum = tonumber(assetId)
	if rawNum ~= nil then
		return rawNum > 0
	end
	return false
end

function AudioCatalog.GetBgm(worldId: string): SoundEntry?
	return AudioCatalog.BGM[worldId]
end

function AudioCatalog.GetSfx(sfxId: string): SoundEntry?
	return AudioCatalog.SFX[sfxId]
end

function AudioCatalog.GetPentatonicPitch(comboStep: number): number
	local scale = AudioCatalog.PENTATONIC_SEMITONES
	local count = #scale
	local clamped = math.clamp(math.floor(comboStep), 0, count - 1)
	local semitones = scale[clamped + 1] or 0
	return 2 ^ (semitones / 12)
end

function AudioCatalog.GetCashoutStepPitch(
	petIndex: number,
	basePitch: number?,
	pitchStep: number?,
	maxPitch: number?
): number
	local startPitch = basePitch or 1.0
	local step = pitchStep or 0.05
	local cap = maxPitch or 2.0
	local safeIndex = math.max(0, math.floor(petIndex))
	return math.min(cap, startPitch + safeIndex * step)
end

return table.freeze(AudioCatalog)
