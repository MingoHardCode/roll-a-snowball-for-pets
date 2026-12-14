--!strict
-- Typed network channel registry & strict runtime validators
-- Designed to back directly onto ByteNet (Wally) or fallback RemoteEvent.
-- ZERO RemoteFunction / InvokeClient channels permitted.

local NetContract = {}

export type ChannelDirection = "C2S" | "S2C"

export type ChannelSpec = {
	name: string,
	direction: ChannelDirection,
	reliability: "reliable" | "unreliable",
	maxRatePerSec: number,
	burstCapacity: number,
}

NetContract.MAX_STRING_LENGTH = 64
NetContract.MAX_ID_LENGTH = 48

-- Client -> Server intent channels (all strictly validated server-side)
NetContract.C2S = table.freeze({
	RequestUpgrade = "RequestUpgrade",
	RequestSwitchWorld = "RequestSwitchWorld",
	RequestUnlockWorld = "RequestUnlockWorld",
	RequestUpgradeYard = "RequestUpgradeYard",
	RequestEquipYardSkin = "RequestEquipYardSkin",
	RequestCashoutPop = "RequestCashoutPop",
	RequestPaidSpin = "RequestPaidSpin",
	RequestFreeSpin = "RequestFreeSpin",
	RequestVisitBonus = "RequestVisitBonus",
	RequestStateSync = "RequestStateSync",
	-- Sprint 1 Gameplay / Pet / Tree / Track / Boss channels
	RequestEquipPet = "RequestEquipPet",
	RequestUnequipPet = "RequestUnequipPet",
	RequestEquipBestPets = "RequestEquipBestPets",
	RequestMergePets = "RequestMergePets",
	RequestFeedPet = "RequestFeedPet",
	RequestMeltPets = "RequestMeltPets",
	RequestUpgradeTree = "RequestUpgradeTree",
	RequestRebirth = "RequestRebirth",
	RequestTrackPickup = "RequestTrackPickup",
	RequestBreakFragileWall = "RequestBreakFragileWall",
	RequestBossHit = "RequestBossHit",
	RequestToggleAutoRoll = "RequestToggleAutoRoll",
	RequestToggleAutoMelt = "RequestToggleAutoMelt",
})

-- Server -> Client broadcast / state snapshot channels
NetContract.S2C = table.freeze({
	StateSnapshot = "StateSnapshot",
	PolicySnapshot = "PolicySnapshot",
	PurchaseResult = "PurchaseResult",
	IntentRejected = "IntentRejected",
	ServerEventBanner = "ServerEventBanner",
	PetsUpdate = "PetsUpdate",
	BossStateUpdate = "BossStateUpdate",
	VfxSfxCue = "VfxSfxCue",
})

NetContract.S2C_SPECS = table.freeze({
	[NetContract.S2C.StateSnapshot] = table.freeze({
		name = NetContract.S2C.StateSnapshot,
		direction = "S2C",
		reliability = "reliable",
		maxRatePerSec = 10,
		burstCapacity = 15,
	}),
	[NetContract.S2C.PolicySnapshot] = table.freeze({
		name = NetContract.S2C.PolicySnapshot,
		direction = "S2C",
		reliability = "reliable",
		maxRatePerSec = 2,
		burstCapacity = 4,
	}),
	[NetContract.S2C.PurchaseResult] = table.freeze({
		name = NetContract.S2C.PurchaseResult,
		direction = "S2C",
		reliability = "reliable",
		maxRatePerSec = 5,
		burstCapacity = 10,
	}),
	[NetContract.S2C.IntentRejected] = table.freeze({
		name = NetContract.S2C.IntentRejected,
		direction = "S2C",
		reliability = "reliable",
		maxRatePerSec = 10,
		burstCapacity = 15,
	}),
	[NetContract.S2C.ServerEventBanner] = table.freeze({
		name = NetContract.S2C.ServerEventBanner,
		direction = "S2C",
		reliability = "reliable",
		maxRatePerSec = 2,
		burstCapacity = 5,
	}),
	[NetContract.S2C.PetsUpdate] = table.freeze({
		name = NetContract.S2C.PetsUpdate,
		direction = "S2C",
		reliability = "reliable",
		maxRatePerSec = 10,
		burstCapacity = 15,
	}),
	[NetContract.S2C.BossStateUpdate] = table.freeze({
		name = NetContract.S2C.BossStateUpdate,
		direction = "S2C",
		reliability = "reliable",
		maxRatePerSec = 10,
		burstCapacity = 15,
	}),
	[NetContract.S2C.VfxSfxCue] = table.freeze({
		name = NetContract.S2C.VfxSfxCue,
		direction = "S2C",
		reliability = "unreliable",
		maxRatePerSec = 30,
		burstCapacity = 60,
	}),
})

NetContract.CHANNELS = table.freeze({
	[NetContract.C2S.RequestUpgrade] = table.freeze({
		name = NetContract.C2S.RequestUpgrade,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 5,
		burstCapacity = 8,
	}),
	[NetContract.C2S.RequestSwitchWorld] = table.freeze({
		name = NetContract.C2S.RequestSwitchWorld,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 2,
		burstCapacity = 4,
	}),
	[NetContract.C2S.RequestUnlockWorld] = table.freeze({
		name = NetContract.C2S.RequestUnlockWorld,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 2,
		burstCapacity = 3,
	}),
	[NetContract.C2S.RequestUpgradeYard] = table.freeze({
		name = NetContract.C2S.RequestUpgradeYard,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 2,
		burstCapacity = 3,
	}),
	[NetContract.C2S.RequestEquipYardSkin] = table.freeze({
		name = NetContract.C2S.RequestEquipYardSkin,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 3,
		burstCapacity = 5,
	}),
	[NetContract.C2S.RequestCashoutPop] = table.freeze({
		name = NetContract.C2S.RequestCashoutPop,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 2,
		burstCapacity = 4,
	}),
	[NetContract.C2S.RequestPaidSpin] = table.freeze({
		name = NetContract.C2S.RequestPaidSpin,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 2,
		burstCapacity = 3,
	}),
	[NetContract.C2S.RequestFreeSpin] = table.freeze({
		name = NetContract.C2S.RequestFreeSpin,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 2,
		burstCapacity = 3,
	}),
	[NetContract.C2S.RequestVisitBonus] = table.freeze({
		name = NetContract.C2S.RequestVisitBonus,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 1,
		burstCapacity = 2,
	}),
	[NetContract.C2S.RequestStateSync] = table.freeze({
		name = NetContract.C2S.RequestStateSync,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 1,
		burstCapacity = 2,
	}),
	[NetContract.C2S.RequestEquipPet] = table.freeze({
		name = NetContract.C2S.RequestEquipPet,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 6,
		burstCapacity = 10,
	}),
	[NetContract.C2S.RequestUnequipPet] = table.freeze({
		name = NetContract.C2S.RequestUnequipPet,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 6,
		burstCapacity = 10,
	}),
	[NetContract.C2S.RequestEquipBestPets] = table.freeze({
		name = NetContract.C2S.RequestEquipBestPets,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 2,
		burstCapacity = 4,
	}),
	[NetContract.C2S.RequestMergePets] = table.freeze({
		name = NetContract.C2S.RequestMergePets,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 3,
		burstCapacity = 6,
	}),
	[NetContract.C2S.RequestFeedPet] = table.freeze({
		name = NetContract.C2S.RequestFeedPet,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 5,
		burstCapacity = 8,
	}),
	[NetContract.C2S.RequestMeltPets] = table.freeze({
		name = NetContract.C2S.RequestMeltPets,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 3,
		burstCapacity = 6,
	}),
	[NetContract.C2S.RequestUpgradeTree] = table.freeze({
		name = NetContract.C2S.RequestUpgradeTree,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 4,
		burstCapacity = 8,
	}),
	[NetContract.C2S.RequestRebirth] = table.freeze({
		name = NetContract.C2S.RequestRebirth,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 1,
		burstCapacity = 2,
	}),
	[NetContract.C2S.RequestTrackPickup] = table.freeze({
		name = NetContract.C2S.RequestTrackPickup,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 20,
		burstCapacity = 30,
	}),
	[NetContract.C2S.RequestBreakFragileWall] = table.freeze({
		name = NetContract.C2S.RequestBreakFragileWall,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 4,
		burstCapacity = 6,
	}),
	[NetContract.C2S.RequestBossHit] = table.freeze({
		name = NetContract.C2S.RequestBossHit,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 6,
		burstCapacity = 10,
	}),
	[NetContract.C2S.RequestToggleAutoRoll] = table.freeze({
		name = NetContract.C2S.RequestToggleAutoRoll,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 3,
		burstCapacity = 5,
	}),
	[NetContract.C2S.RequestToggleAutoMelt] = table.freeze({
		name = NetContract.C2S.RequestToggleAutoMelt,
		direction = "C2S",
		reliability = "reliable",
		maxRatePerSec = 3,
		burstCapacity = 5,
	}),
})

NetContract.VALID_PICKUP_KINDS = table.freeze({
	candy = true,
	pet = true,
})

NetContract.VALID_UPGRADE_IDS = table.freeze({
	initial_radius = true,
	roll_growth = true,
	move_speed = true,
	stamina_boots = true,
})

NetContract.VALID_PLAYABLE_WORLDS = table.freeze({
	w1 = true,
	w2 = true,
	w3 = true,
	w4 = true,
})

NetContract.VALID_YARD_SKINS = table.freeze({
	default = true,
	arctic_xmas = true,
	tropical_resort = true,
	pastel_cyber = true,
	festive_newyear = true,
})

function NetContract.isFiniteNumber(value: any): boolean
	if typeof(value) ~= "number" then
		return false
	end
	if value ~= value then
		return false
	end
	if value == math.huge or value == -math.huge then
		return false
	end
	return true
end

function NetContract.isBoundedInteger(value: any, minVal: number, maxVal: number): boolean
	if not NetContract.isFiniteNumber(value) then
		return false
	end
	local num = value :: number
	return math.floor(num) == num and num >= minVal and num <= maxVal
end

function NetContract.isValidString(value: any, maxLen: number?): boolean
	if typeof(value) ~= "string" then
		return false
	end
	local limit = maxLen or NetContract.MAX_STRING_LENGTH
	local str = value :: string
	local len = #str
	if len == 0 or len > limit then
		return false
	end
	-- Reject ASCII control characters
	if string.find(str, "[%z\1-\31]") ~= nil then
		return false
	end
	return true
end

function NetContract.isValidId(value: any, allowlist: { [string]: any }?, maxLen: number?): boolean
	local limit = maxLen or NetContract.MAX_ID_LENGTH
	if not NetContract.isValidString(value, limit) then
		return false
	end
	local id = value :: string
	if string.match(id, "^[A-Za-z0-9_%-]+$") == nil then
		return false
	end
	if allowlist ~= nil and allowlist[id] == nil then
		return false
	end
	return true
end

function NetContract.validatePayload(channelName: string, payload: any): (boolean, string?)
	if NetContract.CHANNELS[channelName] == nil then
		return false, "unknown_channel"
	end

	if
		channelName == NetContract.C2S.RequestStateSync
		or channelName == NetContract.C2S.RequestEquipBestPets
		or channelName == NetContract.C2S.RequestRebirth
	then
		return true, nil
	end

	if typeof(payload) ~= "table" then
		return false, "payload_must_be_table"
	end

	if channelName == NetContract.C2S.RequestUpgrade then
		if not NetContract.isValidId(payload.upgradeId, NetContract.VALID_UPGRADE_IDS) then
			return false, "invalid_upgrade_id"
		end
		if payload.count ~= nil and not NetContract.isBoundedInteger(payload.count, 1, 10) then
			return false, "invalid_upgrade_count"
		end
		return true, nil
	end

	if
		channelName == NetContract.C2S.RequestSwitchWorld
		or channelName == NetContract.C2S.RequestUnlockWorld
	then
		if not NetContract.isValidId(payload.worldId, NetContract.VALID_PLAYABLE_WORLDS) then
			return false, "invalid_world_id"
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestUpgradeYard then
		if not NetContract.isBoundedInteger(payload.targetLevel, 2, 10) then
			return false, "invalid_yard_level"
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestEquipYardSkin then
		if not NetContract.isValidId(payload.skinId, NetContract.VALID_YARD_SKINS) then
			return false, "invalid_skin_id"
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestCashoutPop then
		if
			payload.clientForward ~= nil
			and not NetContract.isFiniteNumber(payload.clientForward)
		then
			return false, "non_finite_forward"
		end
		return true, nil
	end

	if
		channelName == NetContract.C2S.RequestPaidSpin
		or channelName == NetContract.C2S.RequestFreeSpin
	then
		if payload.rolls ~= nil and not NetContract.isBoundedInteger(payload.rolls, 1, 10) then
			return false, "invalid_roll_count"
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestVisitBonus then
		if not NetContract.isBoundedInteger(payload.hostUserId, 1, 999999999999) then
			return false, "invalid_host_user_id"
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestEquipPet then
		if not NetContract.isValidId(payload.petUid, nil, 64) then
			return false, "invalid_pet_uid"
		end
		if
			payload.slotIndex ~= nil and not NetContract.isBoundedInteger(payload.slotIndex, 1, 20)
		then
			return false, "invalid_slot_index"
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestUnequipPet then
		if not NetContract.isValidId(payload.petUid, nil, 64) then
			return false, "invalid_pet_uid"
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestMergePets then
		if typeof(payload.petUids) ~= "table" or #payload.petUids ~= 3 then
			return false, "invalid_merge_uids"
		end
		local seen: { [string]: boolean } = {}
		for _, uid in ipairs(payload.petUids :: { any }) do
			if not NetContract.isValidId(uid, nil, 64) then
				return false, "invalid_pet_uid"
			end
			if seen[uid :: string] then
				return false, "duplicate_pet_uid"
			end
			seen[uid :: string] = true
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestFeedPet then
		if not NetContract.isValidId(payload.petUid, nil, 64) then
			return false, "invalid_pet_uid"
		end
		if payload.amount ~= nil and not NetContract.isBoundedInteger(payload.amount, 1, 1000) then
			return false, "invalid_feed_amount"
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestMeltPets then
		if typeof(payload.petUids) ~= "table" or #payload.petUids < 1 or #payload.petUids > 50 then
			return false, "invalid_melt_uids"
		end
		local seen: { [string]: boolean } = {}
		for _, uid in ipairs(payload.petUids :: { any }) do
			if not NetContract.isValidId(uid, nil, 64) then
				return false, "invalid_pet_uid"
			end
			if seen[uid :: string] then
				return false, "duplicate_pet_uid"
			end
			seen[uid :: string] = true
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestUpgradeTree then
		if payload.count ~= nil and not NetContract.isBoundedInteger(payload.count, 1, 10) then
			return false, "invalid_tree_upgrade_count"
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestTrackPickup then
		if not NetContract.isValidId(payload.pickupKind, NetContract.VALID_PICKUP_KINDS, 16) then
			return false, "invalid_pickup_kind"
		end
		if not NetContract.isValidId(payload.worldId, NetContract.VALID_PLAYABLE_WORLDS, 16) then
			return false, "invalid_world_id"
		end
		if
			not NetContract.isFiniteNumber(payload.localForward)
			or (payload.localForward :: number) < 58.0
			or (payload.localForward :: number) > 232.0
		then
			return false, "invalid_track_forward"
		end
		if
			not NetContract.isFiniteNumber(payload.localLateral)
			or math.abs(payload.localLateral :: number) > 80.0
		then
			return false, "invalid_track_lateral"
		end
		if not NetContract.isValidId(payload.entityId, nil, 64) then
			return false, "invalid_entity_id"
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestBreakFragileWall then
		if not NetContract.isValidId(payload.wallId, nil, 48) then
			return false, "invalid_wall_id"
		end
		if
			not NetContract.isFiniteNumber(payload.localForward)
			or (payload.localForward :: number) < 60.0
			or (payload.localForward :: number) > 230.0
		then
			return false, "invalid_wall_forward"
		end
		return true, nil
	end

	if channelName == NetContract.C2S.RequestBossHit then
		if
			payload.clientDiameter ~= nil
			and (
				not NetContract.isFiniteNumber(payload.clientDiameter)
				or (payload.clientDiameter :: number) < 0
				or (payload.clientDiameter :: number) > 500
			)
		then
			return false, "invalid_client_diameter"
		end
		return true, nil
	end

	if
		channelName == NetContract.C2S.RequestToggleAutoRoll
		or channelName == NetContract.C2S.RequestToggleAutoMelt
	then
		if typeof(payload.enabled) ~= "boolean" then
			return false, "invalid_enabled_flag"
		end
		return true, nil
	end

	return false, "unhandled_channel"
end

return table.freeze(NetContract)
