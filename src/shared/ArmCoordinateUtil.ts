import type {
  ArmIndex,
  ArmLocalResult,
  HubSubzone,
  PlayerLocomotionMode,
  ZoneType,
} from './types';

/**
 * V6.6 O(1) Zero-GC 3-Step Arm Coordinate Math (1:1 port of roblox/src/shared/ArmCoordinateUtil.luau)
 * - Step 1: Central Hub circle (r^2 <= 676; subzones r<=7 / 7<r<=16 / 16<r<=26)
 * - Step 2: NE 45-deg Boss Bridge (r in [25, 50.5], |perp| <= 3) & Arena ((x-52)^2 + (z+52)^2 <= 24^2)
 * - Step 3: Quadrant Arm 0..3 via precomputed COS/SIN + trackHalfWidth + cloud_sea_oob
 */

export const STUDS_PER_METER = 4;

// Hub radii (meters)
export const HUB_CENTER_RADIUS = 7.0;
export const HUB_MARKET_RADIUS = 16.0;
export const HUB_OUTER_RADIUS = 26.0;
export const HUB_OUTER_RADIUS_SQ = 676.0; // 26 * 26

// NE 45-deg Boss Bridge & Arena (meters)
export const BOSS_BRIDGE_MIN_R = 25.0;
export const BOSS_BRIDGE_MAX_R = 50.5;
export const BOSS_BRIDGE_HALF_WIDTH = 3.0;
export const BOSS_ARENA_CENTER_X = 52.0;
export const BOSS_ARENA_CENTER_Z = -52.0;
export const BOSS_ARENA_RADIUS = 24.0;
export const BOSS_ARENA_RADIUS_SQ = 576.0; // 24 * 24

// Yard & Track longitudinal bounds (meters)
export const YARD_ZONE_A_MIN = 26.0;
export const YARD_ZONE_A_MAX = 44.0;
export const YARD_DIVIDER_MAX = 46.0;
export const YARD_ZONE_B_MAX = 58.0;
export const YARD_HALF_WIDTH = 16.0;
export const APRON_HALF_WIDTH = 14.0;
export const TRACK_START_FORWARD = 62.0;
export const TRACK_NECK_END_FORWARD = 84.0;
export const TRACK_SHOULDER_END_FORWARD = 140.0;
export const TRACK_BELLY_END_FORWARD = 196.0;
export const TRACK_END_FORWARD = 228.0;
export const TRACK_NECK_HALF_WIDTH = 17.0;
export const TRACK_BELLY_HALF_WIDTH = 68.0;

// Directional hysteresis boundaries (meters)
export const HYSTERESIS = {
  ROLL_TO_WALK_CASHOUT_FORWARD: 59.0,
  START_ARCH_FORWARD: 62.0,
  WALK_TO_ROLL_FORWARD: 65.0,
  NO_SPAWN_MIN_FORWARD: 68.0,
} as const;

// Canonical rotation angles (radians around Y) from Arm 0 (-Z North)
// Arm 0: North (-Z) = 0
// Arm 1: East (+X)  = -pi/2
// Arm 2: South (+Z) = pi
// Arm 3: West (-X)  = +pi/2
export const ARM_ORIGIN_ANGLES: readonly [number, number, number, number] = [
  0,
  -Math.PI * 0.5,
  Math.PI,
  Math.PI * 0.5,
] as const;

export const ARM_COS: readonly [number, number, number, number] = [1, 0, -1, 0] as const;
export const ARM_SIN: readonly [number, number, number, number] = [0, -1, 0, 1] as const;

const SQRT1_2 = Math.SQRT1_2;

export function trackHalfWidth(localForward: number): number {
  if (localForward < 26.0 || localForward > 228.0) {
    return 0;
  }
  if (localForward < 58.0) {
    return 16.0;
  }
  if (localForward < 62.0) {
    return 14.0;
  }
  if (localForward <= 84.0) {
    return 17.0;
  }
  if (localForward <= 140.0) {
    const t = (localForward - 84.0) / 56.0;
    return 17.0 + 51.0 * t;
  }
  if (localForward <= 196.0) {
    return 68.0;
  }
  const u = (localForward - 196.0) / 32.0;
  const inside = 1.0 - u * u;
  if (inside <= 0) {
    return 0;
  }
  return 68.0 * Math.sqrt(inside);
}

/**
 * Zero-GC variant writing into a caller-supplied result object for hot 60fps loops.
 */
export function worldToArmLocalInto(x: number, z: number, out: ArmLocalResult): ArmLocalResult {
  // Step 1: Central Hub fast circle test (r^2 <= 676)
  const r2 = x * x + z * z;
  if (r2 <= HUB_OUTER_RADIUS_SQ) {
    const r = Math.sqrt(r2);
    let hubSubzone: HubSubzone;
    if (r <= HUB_CENTER_RADIUS) {
      hubSubzone = 'center_fountain';
    } else if (r <= HUB_MARKET_RADIUS) {
      hubSubzone = 'inner_market';
    } else {
      hubSubzone = 'boost_avenue';
    }
    out.zone = 'hub';
    out.hubSubzone = hubSubzone;
    out.armIndex = null;
    out.localForward = r;
    out.localLateral = 0;
    out.radialDistance = r;
    out.halfWidth = HUB_OUTER_RADIUS;
    return out;
  }

  // Step 2: NE 45-deg Boss Bridge OBB & Boss Arena circle (x > 0 and z < 0)
  if (x > 0 && z < 0) {
    const projAlong = (x - z) * SQRT1_2;
    const projPerp = (x + z) * SQRT1_2;
    if (
      projAlong >= BOSS_BRIDGE_MIN_R &&
      projAlong <= BOSS_BRIDGE_MAX_R &&
      Math.abs(projPerp) <= BOSS_BRIDGE_HALF_WIDTH
    ) {
      out.zone = 'boss_bridge';
      out.hubSubzone = null;
      out.armIndex = null;
      out.localForward = projAlong;
      out.localLateral = projPerp;
      out.radialDistance = Math.sqrt(r2);
      out.halfWidth = BOSS_BRIDGE_HALF_WIDTH;
      return out;
    }

    const dx = x - BOSS_ARENA_CENTER_X;
    const dz = z - BOSS_ARENA_CENTER_Z;
    const arenaDistSq = dx * dx + dz * dz;
    if (arenaDistSq <= BOSS_ARENA_RADIUS_SQ) {
      out.zone = 'boss_arena';
      out.hubSubzone = null;
      out.armIndex = null;
      out.localForward = projAlong;
      out.localLateral = projPerp;
      out.radialDistance = Math.sqrt(arenaDistSq);
      out.halfWidth = BOSS_ARENA_RADIUS;
      return out;
    }
  }

  // Step 3: Quadrant arm selection + precomputed COS/SIN projection + cloud_sea_oob guard
  let armIndex: ArmIndex;
  if (Math.abs(z) >= Math.abs(x)) {
    armIndex = z <= 0 ? 0 : 2;
  } else {
    armIndex = x >= 0 ? 1 : 3;
  }

  const c = ARM_COS[armIndex];
  const s = ARM_SIN[armIndex];
  const localForward = -x * s - z * c;
  const localLateral = x * c - z * s;
  const halfWidth = trackHalfWidth(localForward);
  const radialDistance = Math.sqrt(r2);

  if (
    localForward < YARD_ZONE_A_MIN ||
    localForward > TRACK_END_FORWARD ||
    Math.abs(localLateral) > halfWidth
  ) {
    out.zone = 'cloud_sea_oob';
    out.hubSubzone = null;
    out.armIndex = armIndex;
    out.localForward = localForward;
    out.localLateral = localLateral;
    out.radialDistance = radialDistance;
    out.halfWidth = halfWidth;
    return out;
  }

  let zone: ZoneType;
  if (localForward < YARD_ZONE_A_MAX) {
    zone = 'yard_zone_a';
  } else if (localForward < YARD_DIVIDER_MAX) {
    zone = 'yard_divider';
  } else if (localForward < YARD_ZONE_B_MAX) {
    zone = 'yard_zone_b';
  } else if (localForward < TRACK_START_FORWARD) {
    zone = 'apron';
  } else {
    zone = 'track';
  }

  out.zone = zone;
  out.hubSubzone = null;
  out.armIndex = armIndex;
  out.localForward = localForward;
  out.localLateral = localLateral;
  out.radialDistance = radialDistance;
  out.halfWidth = halfWidth;
  return out;
}

export function worldToArmLocal(x: number, z: number): ArmLocalResult {
  return worldToArmLocalInto(x, z, {
    zone: 'hub',
    hubSubzone: null,
    armIndex: null,
    localForward: 0,
    localLateral: 0,
    radialDistance: 0,
    halfWidth: 0,
  });
}

export function armLocalToWorld(
  armIndex: ArmIndex,
  localForward: number,
  localLateral: number
): { x: number; z: number } {
  const c = ARM_COS[armIndex];
  const s = ARM_SIN[armIndex];
  if (c === undefined || s === undefined) {
    throw new Error(`Invalid armIndex (expected 0..3): ${String(armIndex)}`);
  }
  const x = -localForward * s + localLateral * c;
  const z = -localForward * c - localLateral * s;
  return { x, z };
}

/**
 * Directional hysteresis resolver:
 * rolling -> walking (+ cashout) ONLY when crossing <= 59.0m
 * walking -> rolling ONLY when crossing >= 65.0m
 */
export function resolveLocomotionTransition(
  currentMode: PlayerLocomotionMode,
  localForward: number
): { mode: PlayerLocomotionMode; shouldCashout: boolean } {
  if (currentMode === 'rolling' && localForward <= HYSTERESIS.ROLL_TO_WALK_CASHOUT_FORWARD) {
    return { mode: 'walking', shouldCashout: true };
  }
  if (currentMode === 'walking' && localForward >= HYSTERESIS.WALK_TO_ROLL_FORWARD) {
    return { mode: 'rolling', shouldCashout: false };
  }
  return { mode: currentMode, shouldCashout: false };
}

export function isSpawnAllowed(localForward: number): boolean {
  return (
    localForward >= HYSTERESIS.NO_SPAWN_MIN_FORWARD && localForward <= TRACK_END_FORWARD
  );
}
