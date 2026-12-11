--!strict
-- V6.6 O(1) Zero-GC 3-Step Arm Coordinate Math
-- Step 1: Central Hub circle (r^2 <= 676; subzones r<=7 / 7<r<=16 / 16<r<=26)
-- Step 2: NE 45-deg Boss Bridge (r in [25, 50.5], |perp| <= 3) & Arena ((x-52)^2 + (z+52)^2 <= 24^2)
-- Step 3: Quadrant Arm 0..3 via precomputed COS/SIN + trackHalfWidth + cloud_sea_oob

local Types = require("./Types")

export type ArmIndex = Types.ArmIndex
export type HubSubzone = Types.HubSubzone
export type ZoneType = Types.ZoneType
export type LocomotionMode = Types.LocomotionMode
export type ArmLocalResult = Types.ArmLocalResult

local ArmCoordinateUtil = {}

ArmCoordinateUtil.STUDS_PER_METER = 4

-- Hub radii (meters)
ArmCoordinateUtil.HUB_CENTER_RADIUS = 7.0
ArmCoordinateUtil.HUB_MARKET_RADIUS = 16.0
ArmCoordinateUtil.HUB_OUTER_RADIUS = 26.0
ArmCoordinateUtil.HUB_OUTER_RADIUS_SQ = 676.0 -- 26 * 26

-- NE 45-deg Boss Bridge & Arena (meters)
ArmCoordinateUtil.BOSS_BRIDGE_MIN_R = 25.0
ArmCoordinateUtil.BOSS_BRIDGE_MAX_R = 50.5
ArmCoordinateUtil.BOSS_BRIDGE_HALF_WIDTH = 3.0
ArmCoordinateUtil.BOSS_ARENA_CENTER_X = 52.0
ArmCoordinateUtil.BOSS_ARENA_CENTER_Z = -52.0
ArmCoordinateUtil.BOSS_ARENA_RADIUS = 24.0
ArmCoordinateUtil.BOSS_ARENA_RADIUS_SQ = 576.0 -- 24 * 24

-- Yard & Track longitudinal bounds (meters)
ArmCoordinateUtil.YARD_ZONE_A_MIN = 26.0
ArmCoordinateUtil.YARD_ZONE_A_MAX = 44.0
ArmCoordinateUtil.YARD_DIVIDER_MAX = 46.0
ArmCoordinateUtil.YARD_ZONE_B_MAX = 58.0
ArmCoordinateUtil.YARD_HALF_WIDTH = 16.0
ArmCoordinateUtil.APRON_HALF_WIDTH = 14.0
ArmCoordinateUtil.TRACK_START_FORWARD = 62.0
ArmCoordinateUtil.TRACK_NECK_END_FORWARD = 84.0
ArmCoordinateUtil.TRACK_SHOULDER_END_FORWARD = 140.0
ArmCoordinateUtil.TRACK_BELLY_END_FORWARD = 196.0
ArmCoordinateUtil.TRACK_END_FORWARD = 228.0
ArmCoordinateUtil.TRACK_NECK_HALF_WIDTH = 17.0
ArmCoordinateUtil.TRACK_BELLY_HALF_WIDTH = 68.0

-- Directional hysteresis boundaries (meters)
ArmCoordinateUtil.HYSTERESIS = table.freeze({
	ROLL_TO_WALK_CASHOUT_FORWARD = 59.0,
	START_ARCH_FORWARD = 62.0,
	WALK_TO_ROLL_FORWARD = 65.0,
	NO_SPAWN_MIN_FORWARD = 68.0,
})

-- Canonical rotation angles (radians around Y) from Arm 0 (-Z North)
-- Arm 0: North (-Z) = 0
-- Arm 1: East (+X)  = -pi/2
-- Arm 2: South (+Z) = pi
-- Arm 3: West (-X)  = +pi/2
ArmCoordinateUtil.ARM_ORIGIN_ANGLES = table.freeze({
	[0] = 0,
	[1] = -math.pi * 0.5,
	[2] = math.pi,
	[3] = math.pi * 0.5,
})

-- Precomputed exact COS / SIN tables to avoid trig calls and floating-point drift in hot loops
local ARM_COS: { [number]: number } = table.freeze({
	[0] = 1,
	[1] = 0,
	[2] = -1,
	[3] = 0,
})

local ARM_SIN: { [number]: number } = table.freeze({
	[0] = 0,
	[1] = -1,
	[2] = 0,
	[3] = 1,
})

ArmCoordinateUtil.ARM_COS = ARM_COS
ArmCoordinateUtil.ARM_SIN = ARM_SIN

local SQRT1_2 = math.sqrt(0.5)

function ArmCoordinateUtil.trackHalfWidth(localForward: number): number
	if localForward < 26.0 or localForward > 228.0 then
		return 0
	end
	if localForward < 58.0 then
		return 16.0
	end
	if localForward < 62.0 then
		return 14.0
	end
	if localForward <= 84.0 then
		return 17.0
	end
	if localForward <= 140.0 then
		local t = (localForward - 84.0) / 56.0
		return 17.0 + 51.0 * t
	end
	if localForward <= 196.0 then
		return 68.0
	end
	local u = (localForward - 196.0) / 32.0
	local inside = 1.0 - u * u
	if inside <= 0 then
		return 0
	end
	return 68.0 * math.sqrt(inside)
end

-- Zero-GC tuple variant for hot Heartbeat/Stepped loops (allocates 0 tables)
local function worldToArmLocalTuple(
	x: number,
	z: number
): (
	ZoneType,
	HubSubzone?,
	ArmIndex?,
	number,
	number,
	number,
	number
)
	-- Step 1: Central Hub fast circle test (r^2 <= 676)
	local r2 = x * x + z * z
	if r2 <= 676.0 then
		local r = math.sqrt(r2)
		local subzone: HubSubzone
		if r <= 7.0 then
			subzone = "center_fountain"
		elseif r <= 16.0 then
			subzone = "inner_market"
		else
			subzone = "boost_avenue"
		end
		return "hub", subzone, nil, r, 0, r, 26.0
	end

	-- Step 2: NE 45-deg Boss Bridge OBB & Boss Arena circle (x > 0 and z < 0)
	if x > 0 and z < 0 then
		local projAlong = (x - z) * SQRT1_2
		local projPerp = (x + z) * SQRT1_2
		if projAlong >= 25.0 and projAlong <= 50.5 and math.abs(projPerp) <= 3.0 then
			return "boss_bridge", nil, nil, projAlong, projPerp, math.sqrt(r2), 3.0
		end

		local dx = x - 52.0
		local dz = z + 52.0
		local arenaDistSq = dx * dx + dz * dz
		if arenaDistSq <= 576.0 then
			return "boss_arena", nil, nil, projAlong, projPerp, math.sqrt(arenaDistSq), 24.0
		end
	end

	-- Step 3: Quadrant arm selection + precomputed COS/SIN projection + cloud_sea_oob guard
	local armIndex: ArmIndex
	if math.abs(z) >= math.abs(x) then
		if z <= 0 then
			armIndex = 0
		else
			armIndex = 2
		end
	else
		if x >= 0 then
			armIndex = 1
		else
			armIndex = 3
		end
	end

	local c = ARM_COS[armIndex]
	local s = ARM_SIN[armIndex]
	local localForward = -x * s - z * c
	local localLateral = x * c - z * s
	local halfWidth = ArmCoordinateUtil.trackHalfWidth(localForward)
	local radialDistance = math.sqrt(r2)

	if localForward < 26.0 or localForward > 228.0 or math.abs(localLateral) > halfWidth then
		return "cloud_sea_oob", nil, armIndex, localForward, localLateral, radialDistance, halfWidth
	end

	local zone: ZoneType
	if localForward < 44.0 then
		zone = "yard_zone_a"
	elseif localForward < 46.0 then
		zone = "yard_divider"
	elseif localForward < 58.0 then
		zone = "yard_zone_b"
	elseif localForward < 62.0 then
		zone = "apron"
	else
		zone = "track"
	end

	return zone, nil, armIndex, localForward, localLateral, radialDistance, halfWidth
end

ArmCoordinateUtil.worldToArmLocalTuple = worldToArmLocalTuple

function ArmCoordinateUtil.worldToArmLocal(x: number, z: number): ArmLocalResult
	local zone, hubSubzone, armIndex, localForward, localLateral, radialDistance, halfWidth =
		worldToArmLocalTuple(x, z)
	return {
		zone = zone :: ZoneType,
		hubSubzone = hubSubzone :: HubSubzone?,
		armIndex = armIndex,
		localForward = localForward,
		localLateral = localLateral,
		radialDistance = radialDistance,
		halfWidth = halfWidth,
	}
end

function ArmCoordinateUtil.armLocalToWorld(
	armIndex: ArmIndex,
	localForward: number,
	localLateral: number
): (number, number)
	local c = ARM_COS[armIndex]
	local s = ARM_SIN[armIndex]
	assert(c ~= nil and s ~= nil, "Invalid armIndex (expected 0..3)")
	local x = -localForward * s + localLateral * c
	local z = -localForward * c - localLateral * s
	return x, z
end

-- Directional hysteresis resolver:
-- rolling -> walking (+ cashout) ONLY when crossing <= 59.0m
-- walking -> rolling ONLY when crossing >= 65.0m
function ArmCoordinateUtil.resolveLocomotionTransition(
	currentMode: LocomotionMode,
	localForward: number
): (LocomotionMode, boolean)
	if currentMode == "rolling" and localForward <= 59.0 then
		return "walking", true
	end
	if currentMode == "walking" and localForward >= 65.0 then
		return "rolling", false
	end
	return currentMode, false
end

function ArmCoordinateUtil.isSpawnAllowed(localForward: number): boolean
	return localForward >= 68.0 and localForward <= 228.0
end

return table.freeze(ArmCoordinateUtil)
