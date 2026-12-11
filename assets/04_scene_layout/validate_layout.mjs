#!/usr/bin/env node
/**
 * validate_layout.mjs
 * Validates prop_catalog.json, lobby_placements.json, and w1_xmas_placements.json
 * against referential integrity, size_studs parity, and V6.6 spatial redlines.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ASSETS_DIR = path.resolve(__dirname, '..');

const CATALOG_PATH = path.join(ASSETS_DIR, '02_prop_catalog', 'prop_catalog.json');
const LOBBY_PATH = path.join(ASSETS_DIR, '04_scene_layout', 'lobby_placements.json');
const W1_PATH = path.join(ASSETS_DIR, '04_scene_layout', 'w1_xmas_placements.json');

const EPS = 1e-3;
const OVERLAP_EPS = 0.15; // allow tiny contact tolerance (0.15 studs) for flush-mounted parts

const VALID_BUILD_TYPES = new Set(['native_part', 'mesh_tripo_meshy', 'roblox_native_rig']);
const EXPECTED_NATIVE_RIG_IDS = new Set([
  'PROP_HUB_09_top_gifter_statue',
  'PROP_HUB_10_vendor_npc',
  'PROP_YARD_15_neutral_vendor_npc',
]);
const EXPECTED_CATALOG_COUNTS = {
  native_part: 30,
  roblox_native_rig: 3,
  mesh_tripo_meshy: 46,
  total: 79,
};

function isFiniteVec3(arr) {
  return (
    Array.isArray(arr) &&
    arr.length === 3 &&
    arr.every((v) => typeof v === 'number' && Number.isFinite(v))
  );
}

function loadJson(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${filePath}`);
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function getPlacementsArray(doc, label) {
  if (Array.isArray(doc)) return doc;
  if (doc && Array.isArray(doc.placements)) return doc.placements;
  throw new Error(`${label} must contain a top-level "placements" array`);
}

function getCatalogMap(catalogDoc) {
  const map = new Map();
  const list = Array.isArray(catalogDoc)
    ? catalogDoc
    : Array.isArray(catalogDoc?.props)
      ? catalogDoc.props
      : null;
  if (!list) {
    throw new Error('prop_catalog.json must contain a "props" array');
  }
  for (const item of list) {
    if (!item.asset_id) {
      throw new Error('Catalog entry missing asset_id');
    }
    if (map.has(item.asset_id)) {
      throw new Error(`Duplicate asset_id in prop_catalog.json: ${item.asset_id}`);
    }
    map.set(item.asset_id, item);
  }
  return map;
}

/**
 * Extract 2D XZ geometry (OBB or Circle) + vertical Y range [minY, maxY] from bottom-center placement.
 * Right-handed Y-up rotation by ry around +Y:
 *   worldX = cx + lx * cos(ry) + lz * sin(ry)
 *   worldZ = cz - lx * sin(ry) + lz * cos(ry)
 */
function getShape2D3D(entry) {
  const [px, py, pz] = entry.position_studs;
  const [sx, sy, sz] = entry.size_studs;
  const [, ry = 0] = entry.rotation_deg || [0, 0, 0];
  const rad = (ry * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  const isCylinder = entry.shape === 'Cylinder' && Math.abs(sx - sz) <= EPS;
  const hx = sx / 2;
  const hz = sz / 2;

  // Local axes in world XZ: uAxis = (c, -s), vAxis = (s, c)
  const uAxis = [c, -s];
  const vAxis = [s, c];
  const corners = [
    [px - hx * c - hz * s, pz + hx * s - hz * c],
    [px + hx * c - hz * s, pz - hx * s - hz * c],
    [px + hx * c + hz * s, pz - hx * s + hz * c],
    [px - hx * c + hz * s, pz + hx * s + hz * c],
  ];

  return {
    entry,
    kind: isCylinder ? 'circle' : 'obb',
    cx: px,
    cz: pz,
    radius: isCylinder ? sx / 2 : Math.hypot(hx, hz),
    hx,
    hz,
    uAxis,
    vAxis,
    corners,
    minY: py,
    maxY: py + sy,
  };
}

function projectVerts(verts, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const [x, z] of verts) {
    const p = x * axis[0] + z * axis[1];
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return [min, max];
}

function xzPenetration(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') {
    const dist = Math.hypot(a.cx - b.cx, a.cz - b.cz);
    return a.radius + b.radius - dist;
  }
  if (a.kind === 'circle' || b.kind === 'circle') {
    const circ = a.kind === 'circle' ? a : b;
    const obb = a.kind === 'circle' ? b : a;
    // Transform circle center into OBB local coords
    const dx = circ.cx - obb.cx;
    const dz = circ.cz - obb.cz;
    const lu = dx * obb.uAxis[0] + dz * obb.uAxis[1];
    const lv = dx * obb.vAxis[0] + dz * obb.vAxis[1];
    const clampedU = Math.max(-obb.hx, Math.min(obb.hx, lu));
    const clampedV = Math.max(-obb.hz, Math.min(obb.hz, lv));
    const dist = Math.hypot(lu - clampedU, lv - clampedV);
    return circ.radius - dist;
  }

  // OBB vs OBB via 2D SAT (4 axes)
  const axes = [a.uAxis, a.vAxis, b.uAxis, b.vAxis];
  let minOverlap = Infinity;
  for (const axis of axes) {
    const [aMin, aMax] = projectVerts(a.corners, axis);
    const [bMin, bMax] = projectVerts(b.corners, axis);
    const ov = Math.min(aMax, bMax) - Math.max(aMin, bMin);
    if (ov <= 0) return 0;
    if (ov < minOverlap) minOverlap = ov;
  }
  return minOverlap;
}

function shapesOverlap3D(a, b, eps = OVERLAP_EPS) {
  const oy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  if (oy <= eps) return null;
  const oxz = xzPenetration(a, b);
  if (oxz <= eps) return null;
  return { oxz, oy };
}

function pointToRectDist2D(px, pz, minX, maxX, minZ, maxZ) {
  const dx = Math.max(minX - px, 0, px - maxX);
  const dz = Math.max(minZ - pz, 0, pz - maxZ);
  return Math.hypot(dx, dz);
}

function distPointSeg(ax, az, bx, bz, cx, cz) {
  const abx = cx - bx;
  const abz = cz - bz;
  const len2 = abx * abx + abz * abz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((ax - bx) * abx + (az - bz) * abz) / len2)) : 0;
  const qx = bx + t * abx;
  const qz = bz + t * abz;
  return Math.hypot(ax - qx, az - qz);
}

/**
 * Shortest 2D distance from a placement shape (OBB or Circle) to the NE 45-deg Boss Bridge corridor.
 * Uses actual BOSS_BRIDGE_DECK if present, otherwise Bible corridor r in [100, 202], halfWidth = 12 studs.
 */
function distanceToNEBossBridge2D(shape, bridgeSpec) {
  const invSqrt2 = Math.SQRT1_2;
  const bridgeMinU = bridgeSpec.minU;
  const bridgeMaxU = bridgeSpec.maxU;
  const bridgeHalfV = bridgeSpec.halfV;

  if (shape.kind === 'circle') {
    const u = (shape.cx - shape.cz) * invSqrt2;
    const v = (shape.cx + shape.cz) * invSqrt2;
    const d = pointToRectDist2D(u, v, bridgeMinU, bridgeMaxU, -bridgeHalfV, bridgeHalfV);
    return Math.max(0, d - shape.radius);
  }

  const toWorld = (u, v) => [(u + v) * invSqrt2, (-u + v) * invSqrt2];
  const bridgeVerts = [
    toWorld(bridgeMinU, -bridgeHalfV),
    toWorld(bridgeMaxU, -bridgeHalfV),
    toWorld(bridgeMaxU, bridgeHalfV),
    toWorld(bridgeMinU, bridgeHalfV),
  ];

  let minD = Infinity;
  for (const [vx, vz] of shape.corners) {
    const u = (vx - vz) * invSqrt2;
    const v = (vx + vz) * invSqrt2;
    const d = pointToRectDist2D(u, v, bridgeMinU, bridgeMaxU, -bridgeHalfV, bridgeHalfV);
    if (d < minD) minD = d;
  }
  for (const [bvx, bvz] of bridgeVerts) {
    for (let i = 0; i < 4; i++) {
      const [x1, z1] = shape.corners[i];
      const [x2, z2] = shape.corners[(i + 1) % 4];
      const d = distPointSeg(bvx, bvz, x1, z1, x2, z2);
      if (d < minD) minD = d;
    }
  }
  return minD;
}

function main() {
  const errors = [];
  const warnings = [];

  const catalogDoc = loadJson(CATALOG_PATH);
  const lobbyDoc = loadJson(LOBBY_PATH);
  const w1Doc = loadJson(W1_PATH);

  const catalogMap = getCatalogMap(catalogDoc);
  const lobbyEntries = getPlacementsArray(lobbyDoc, 'lobby_placements.json');
  const w1Entries = getPlacementsArray(w1Doc, 'w1_xmas_placements.json');

  const allEntries = [
    ...lobbyEntries.map((e) => ({ ...e, _source: 'lobby_placements.json' })),
    ...w1Entries.map((e) => ({ ...e, _source: 'w1_xmas_placements.json' })),
  ];

  // 1. Referential Integrity & Schema Fields
  const placedCounts = new Map();
  const instanceIds = new Set();

  for (const entry of allEntries) {
    if (!entry.instance_id) {
      errors.push(`[Schema] Entry missing instance_id in ${entry._source}`);
      continue;
    }
    if (instanceIds.has(entry.instance_id)) {
      errors.push(`[Schema] Duplicate instance_id '${entry.instance_id}'`);
    }
    instanceIds.add(entry.instance_id);

    if (!entry.asset_id) {
      errors.push(`[Schema] ${entry.instance_id} missing asset_id`);
      continue;
    }

    const cat = catalogMap.get(entry.asset_id);
    if (!cat) {
      errors.push(`[RefIntegrity] ${entry.instance_id} references unknown asset_id '${entry.asset_id}'`);
      continue;
    }
    placedCounts.set(entry.asset_id, (placedCounts.get(entry.asset_id) || 0) + 1);

    if (entry.build_type !== cat.build_type) {
      errors.push(
        `[BuildType] ${entry.instance_id} (${entry.asset_id}) has build_type='${entry.build_type}', catalog has '${cat.build_type}'`
      );
    }
    if (entry.pivot !== 'bottom_center') {
      errors.push(`[Pivot] ${entry.instance_id} pivot must be 'bottom_center', got '${entry.pivot}'`);
    }
    if (entry.front_axis !== '-Z') {
      errors.push(`[FrontAxis] ${entry.instance_id} front_axis must be '-Z', got '${entry.front_axis}'`);
    }

    // 1b. Strict numeric 3-tuple validation for position_studs, rotation_deg, size_studs
    if (!isFiniteVec3(entry.position_studs)) {
      errors.push(`[Schema:Vector3] ${entry.instance_id} has invalid position_studs (expected [number, number, number])`);
      continue;
    }
    if (!isFiniteVec3(entry.rotation_deg)) {
      errors.push(`[Schema:Vector3] ${entry.instance_id} has invalid rotation_deg (expected [number, number, number])`);
      continue;
    }
    if (!isFiniteVec3(entry.size_studs) || entry.size_studs.some((v) => v <= 0)) {
      errors.push(`[Schema:Vector3] ${entry.instance_id} has invalid positive size_studs`);
      continue;
    }

    // 2. Exact size_studs consistency (variable-length perimeter barriers checked for positive bounds + can_collide)
    if (entry.asset_id === 'NATIVE_W1_CLOUD_SEA_WALL') {
      if (entry.can_collide !== true) {
        errors.push(`[Redline:CloudSeaWall] ${entry.instance_id} must have can_collide=true`);
      }
    } else if (!isFiniteVec3(cat.size_studs)) {
      errors.push(`[Size] Catalog ${cat.asset_id} invalid size_studs`);
    } else {
      for (let i = 0; i < 3; i++) {
        if (Math.abs(entry.size_studs[i] - cat.size_studs[i]) > EPS) {
          errors.push(
            `[SizeMismatch] ${entry.instance_id} (${entry.asset_id}) size_studs=[${entry.size_studs.join(', ')}] != catalog [${cat.size_studs.join(', ')}]`
          );
          break;
        }
      }
    }
  }

  for (const [assetId] of catalogMap.entries()) {
    if (!placedCounts.has(assetId)) {
      errors.push(`[UnusedCatalog] Catalog asset_id '${assetId}' is never placed in lobby_placements.json or w1_xmas_placements.json`);
    }
  }

  // 2b. build_type validation & exact 29 / 3 / 46 = 78 catalog split parity
  const catalogBuildCounts = { native_part: 0, roblox_native_rig: 0, mesh_tripo_meshy: 0 };
  for (const [assetId, cat] of catalogMap.entries()) {
    if (!VALID_BUILD_TYPES.has(cat.build_type)) {
      errors.push(`[BuildType] Catalog '${assetId}' has invalid build_type='${cat.build_type}'`);
      continue;
    }
    catalogBuildCounts[cat.build_type] += 1;

    if (EXPECTED_NATIVE_RIG_IDS.has(assetId) && cat.build_type !== 'roblox_native_rig') {
      errors.push(
        `[NativeRigPolicy] '${assetId}' MUST have build_type='roblox_native_rig' (never '${cat.build_type}')`
      );
    }
    if (!EXPECTED_NATIVE_RIG_IDS.has(assetId) && cat.build_type === 'roblox_native_rig') {
      errors.push(
        `[NativeRigPolicy] Unexpected asset '${assetId}' marked build_type='roblox_native_rig'`
      );
    }
    if (cat.build_type === 'roblox_native_rig' && cat.tripo_meshy_required === true) {
      errors.push(
        `[NativeRigPolicy] '${assetId}' is roblox_native_rig and must NOT set tripo_meshy_required=true`
      );
    }
  }
  if (
    catalogBuildCounts.native_part !== EXPECTED_CATALOG_COUNTS.native_part ||
    catalogBuildCounts.roblox_native_rig !== EXPECTED_CATALOG_COUNTS.roblox_native_rig ||
    catalogBuildCounts.mesh_tripo_meshy !== EXPECTED_CATALOG_COUNTS.mesh_tripo_meshy ||
    catalogMap.size !== EXPECTED_CATALOG_COUNTS.total
  ) {
    errors.push(
      `[CatalogSplit] Expected ${EXPECTED_CATALOG_COUNTS.native_part} native_part + ${EXPECTED_CATALOG_COUNTS.roblox_native_rig} roblox_native_rig + ${EXPECTED_CATALOG_COUNTS.mesh_tripo_meshy} mesh_tripo_meshy = ${EXPECTED_CATALOG_COUNTS.total}, got ${catalogBuildCounts.native_part} + ${catalogBuildCounts.roblox_native_rig} + ${catalogBuildCounts.mesh_tripo_meshy} = ${catalogMap.size}`
    );
  }

  // 3. V6.6 Spatial Redlines
  // 3a. Zone B zero triggers / stalls in |lat| < 20 studs (fwd in [184, 232] -> z in [-232, -184])
  for (const entry of lobbyEntries) {
    const [x, , z] = entry.position_studs;
    const isZoneB =
      entry.zone === 'yard_zone_b' ||
      entry.zone === 'zone_b' ||
      (z <= -184 + EPS && z >= -232 - EPS && Math.abs(x) <= 70);
    if (!isZoneB) continue;

    const isTriggerOrStall =
      /^NATIVE_STEP_PAD_/i.test(entry.asset_id) ||
      (entry.tags || []).some((t) => /StepOnPad|StreetStall|VendorNPC/i.test(t)) ||
      /cart|easel|signpost|step|stall|npc/i.test(`${entry.asset_id} ${entry.instance_id}`);

    if (isTriggerOrStall) {
      const shape = getShape2D3D(entry);
      const xs = shape.corners.map((c) => c[0]);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minAbsX = minX <= 0 && maxX >= 0 ? 0 : Math.min(Math.abs(minX), Math.abs(maxX));
      if (minAbsX < 20 - EPS) {
        errors.push(
          `[Redline:ZoneB] ${entry.instance_id} (${entry.asset_id}) intrudes into |lat| < 20 studs red-carpet corridor (min |x| = ${minAbsX.toFixed(2)} studs)`
        );
      }
    }
  }

  // 3b. Spawn at (0, 0, -186) studs clear
  if (lobbyDoc.spawn_studs) {
    const [sx, sy, sz] = lobbyDoc.spawn_studs;
    if (Math.abs(sx - 0) > EPS || Math.abs(sy - 0) > EPS || Math.abs(sz - -186) > EPS) {
      errors.push(`[Redline:Spawn] lobby_placements.json spawn_studs=[${sx},${sy},${sz}], expected [0,0,-186]`);
    }
  }
  const spawnShape = getShape2D3D({
    instance_id: '_SPAWN_CLEARANCE_',
    position_studs: [0, 0.2, -186],
    rotation_deg: [0, 0, 0],
    size_studs: [6, 5.8, 6],
    shape: 'Cylinder',
  });
  for (const entry of lobbyEntries) {
    if (!entry.can_collide) continue;
    const shape = getShape2D3D(entry);
    if (shape.maxY <= 0.15) continue; // ignore floor decks underneath spawn
    if (shapesOverlap3D(spawnShape, shape, 0.05)) {
      errors.push(`[Redline:Spawn] Solid object ${entry.instance_id} overlaps player spawn at (0, 0, -186)`);
    }
  }

  // 3c. NE Boss Bridge >= 16 studs clearance from Arm 0 / Arm 1 Yard corners
  const bridgeDeck = lobbyEntries.find((e) => e.asset_id === 'NATIVE_BOSS_BRIDGE_DECK');
  const bridgeSpec = bridgeDeck
    ? {
        minU:
          (bridgeDeck.position_studs[0] - bridgeDeck.position_studs[2]) * Math.SQRT1_2 -
          bridgeDeck.size_studs[2] / 2,
        maxU:
          (bridgeDeck.position_studs[0] - bridgeDeck.position_studs[2]) * Math.SQRT1_2 +
          bridgeDeck.size_studs[2] / 2,
        halfV: bridgeDeck.size_studs[0] / 2,
      }
    : { minU: 100, maxU: 202, halfV: 12 };

  const yardCornerCandidates = lobbyEntries.filter((e) => {
    const zLower = (e.zone || '').toLowerCase();
    const isYard =
      zLower.includes('yard') ||
      zLower.includes('zone_a') ||
      zLower.includes('sky_island') ||
      zLower.includes('divider') ||
      zLower.includes('zone_b');
    return isYard && !/carpet|apron/i.test(e.asset_id);
  });

  for (const entry of yardCornerCandidates) {
    const s0 = getShape2D3D(entry);
    const d0 = distanceToNEBossBridge2D(s0, bridgeSpec);
    if (d0 < 16 - EPS) {
      errors.push(
        `[Redline:BossBridgeClearance] Arm_0 ${entry.instance_id} (${entry.asset_id}) clearance to NE Boss Bridge is ${d0.toFixed(2)} studs (< 16 studs)`
      );
    }

    // Rotate by -90 deg (Arm_1 East +X): (x, y, z) -> (-z, y, x)
    const arm1Entry = {
      ...entry,
      position_studs: [-entry.position_studs[2], entry.position_studs[1], entry.position_studs[0]],
      rotation_deg: [
        entry.rotation_deg?.[0] || 0,
        (entry.rotation_deg?.[1] || 0) - 90,
        entry.rotation_deg?.[2] || 0,
      ],
    };
    const s1 = getShape2D3D(arm1Entry);
    const d1 = distanceToNEBossBridge2D(s1, bridgeSpec);
    if (d1 < 16 - EPS) {
      errors.push(
        `[Redline:BossBridgeClearance] Arm_1 ${entry.instance_id} (${entry.asset_id}) clearance to NE Boss Bridge is ${d1.toFixed(2)} studs (< 16 studs)`
      );
    }
  }

  // 3d. Start Arch CanCollide = false & >= 88 studs clear width
  const startArches = allEntries.filter(
    (e) =>
      e.asset_id === 'PROP_YARD_16_universal_star_start_arch' ||
      /start_arch/i.test(`${e.asset_id} ${e.instance_id}`)
  );
  if (startArches.length === 0) {
    errors.push(`[Redline:StartArch] No Start Arch placement found in manifests`);
  }
  for (const arch of startArches) {
    if (arch.can_collide !== false) {
      errors.push(`[Redline:StartArch] ${arch.instance_id} must have can_collide=false`);
    }
    if (arch.size_studs[0] < 88 - EPS) {
      errors.push(`[Redline:StartArch] ${arch.instance_id} width=${arch.size_studs[0]} studs (< 88 studs)`);
    }
    if (Math.abs(arch.position_studs[2] - -248) > 1.0) {
      warnings.push(`[Redline:StartArch] ${arch.instance_id} z=${arch.position_studs[2]} (expected ~-248 studs)`);
    }
  }

  // 3e. Zero unintended overlapping solid prop bounding boxes (exact 2D OBB/Circle + Y check)
  const checkOverlaps = (entries, scopeName) => {
    const solids = entries
      .filter((e) => {
        if (e.can_collide !== true) return false;
        if (!isFiniteVec3(e.position_studs) || !isFiniteVec3(e.size_studs)) return false;
        const isBaseSlab =
          e.build_type === 'native_part' &&
          /^(NATIVE_HUB_|NATIVE_BOSS_|NATIVE_YARD_|NATIVE_W1_TRACK_|NATIVE_W1_RUNWAY_|NATIVE_CLOUD_SEA_|NATIVE_W1_CLOUD_SEA_WALL)/i.test(
            e.asset_id
          );
        return !isBaseSlab;
      })
      .map(getShape2D3D);

    for (let i = 0; i < solids.length; i++) {
      for (let j = i + 1; j < solids.length; j++) {
        const A = solids[i];
        const B = solids[j];
        const ov = shapesOverlap3D(A, B, OVERLAP_EPS);
        if (ov) {
          errors.push(
            `[SolidOverlap:${scopeName}] '${A.entry.instance_id}' (${A.entry.asset_id}) overlaps '${B.entry.instance_id}' (${B.entry.asset_id}) by (xz=${ov.oxz.toFixed(2)}, y=${ov.oy.toFixed(2)}) studs`
          );
        }
      }
    }
  };

  checkOverlaps(lobbyEntries, 'lobby');
  checkOverlaps(w1Entries, 'w1_xmas');

  // 3f. V6.7 W1 safety redlines: CloudSeaWall perimeter present + Lamps/TrainTracks non-colliding
  const w1Walls = w1Entries.filter((e) => e.asset_id === 'NATIVE_W1_CLOUD_SEA_WALL' && e.can_collide === true);
  if (w1Walls.length === 0) {
    errors.push(`[Redline:CloudSeaWall] w1_xmas_placements.json must contain >= 1 NATIVE_W1_CLOUD_SEA_WALL barrier`);
  }
  for (const e of w1Entries) {
    if (
      (e.asset_id === 'PROP_W1_14_candy_lamp_post' || e.asset_id === 'PROP_W1_09_train_track_segment') &&
      e.can_collide !== false
    ) {
      errors.push(`[Redline:W1NoJam] ${e.instance_id} (${e.asset_id}) must set can_collide=false`);
    }
  }

  // Summary output
  console.log(`=== Roblox 1:1 Layout Validation Report ===`);
  console.log(
    `Catalog assets      : ${catalogMap.size} (${catalogBuildCounts.native_part} native_part + ${catalogBuildCounts.roblox_native_rig} roblox_native_rig + ${catalogBuildCounts.mesh_tripo_meshy} mesh_tripo_meshy)`
  );
  console.log(`Lobby placements    : ${lobbyEntries.length}`);
  console.log(`W1 track placements : ${w1Entries.length}`);
  console.log(`Total placed        : ${allEntries.length}`);
  console.log(`Warnings            : ${warnings.length}`);
  for (const w of warnings) {
    console.warn(`  WARN: ${w}`);
  }
  console.log(`Errors              : ${errors.length}`);
  for (const err of errors) {
    console.error(`  ERR : ${err}`);
  }

  if (errors.length > 0) {
    console.error(`\nRESULT: FAIL (${errors.length} error(s))`);
    process.exit(1);
  }
  console.log(`\nRESULT: PASS (100% referential integrity, size parity, and V6.7 redlines verified)`);
}

main();
