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
})

-- Server -> Client broadcast / state snapshot channels
NetContract.S2C = table.freeze({
	StateSnapshot = "StateSnapshot",
	PolicySnapshot = "PolicySnapshot",
	PurchaseResult = "PurchaseResult",
	IntentRejected = "IntentRejected",
	ServerEventBanner = "ServerEventBanner",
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

	if channelName == NetContract.C2S.RequestStateSync then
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

	return false, "unhandled_channel"
end

return table.freeze(NetContract)
