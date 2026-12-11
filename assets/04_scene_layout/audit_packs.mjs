#!/usr/bin/env node
/**
 * audit_packs.mjs
 * Audits completeness & PNG health across all 43 active Tripo/Meshy prop packs
 * (516 files), 3 deferred Boss Arena props, 3 roblox_native_rig exclusions,
 * and all 6 canonical scene renders.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ASSETS_DIR = path.resolve(__dirname, '..');

const CATALOG_PATH = path.join(ASSETS_DIR, '02_prop_catalog', 'prop_catalog.json');
const PROPS_DIR = path.join(ASSETS_DIR, '03_props');
const RENDERS_DIR = path.join(ASSETS_DIR, '01_scene_renders');

const ZONE_TO_FOLDER = {
  lobby_hub: 'lobby_hub',
  player_yard: 'lobby_yard',
  w1_xmas_track: 'w1_xmas_track',
  boss_arena: 'boss_arena',
};

const DEFERRED_PREFIXES = ['PROP_BOSS_01', 'PROP_BOSS_02', 'PROP_BOSS_04'];

const VIEW_8DIR_FILES = [
  'views_8dir/000_front.png',
  'views_8dir/045_front_right.png',
  'views_8dir/090_right.png',
  'views_8dir/135_back_right.png',
  'views_8dir/180_back.png',
  'views_8dir/225_back_left.png',
  'views_8dir/270_left.png',
  'views_8dir/315_front_left.png',
];

const REQUIRED_PACK_FILES = [
  'spec.md',
  'concept_r15_scale.png',
  'views_8dir_sheet.png',
  'model/README.txt',
  ...VIEW_8DIR_FILES,
];

const REQUIRED_SCENE_RENDERS = [
  'lobby/01_lobby_hub_roblox_pov.png',
  'lobby/02_lobby_aerial_true_scale.png',
  'w1_xmas_track/01_w1_start_gate_roblox_pov.png',
  'w1_xmas_track/02_w1_track_endzone_roblox_pov.png',
  'w1_xmas_track/03_w1_full_track_aerial_true_scale.png',
  'w1_xmas_track/04_w1_initial_rolling_runway_pov.png',
];

function isDeferredProp(assetId) {
  return DEFERRED_PREFIXES.some((prefix) => assetId === prefix || assetId.startsWith(`${prefix}_`));
}

/**
 * Validates PNG magic bytes (89 50 4E 47) and IHDR chunk width/height > 0.
 */
function validatePngFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return { ok: false, reason: 'missing' };
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size === 0) {
    return { ok: false, reason: 'empty (0 bytes)' };
  }
  if (stat.size < 24) {
    return { ok: false, reason: `too small for PNG header (${stat.size} bytes)` };
  }

  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(24);
    const bytesRead = fs.readSync(fd, buf, 0, 24, 0);
    if (bytesRead < 24) {
      return { ok: false, reason: 'truncated PNG header' };
    }
    // Check PNG signature: 89 50 4E 47 (0D 0A 1A 0A)
    if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
      return { ok: false, reason: 'invalid PNG magic bytes' };
    }
    const ihdrTag = buf.toString('ascii', 12, 16);
    if (ihdrTag !== 'IHDR') {
      return { ok: false, reason: `expected IHDR chunk, got '${ihdrTag}'` };
    }
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width <= 0 || height <= 0) {
      return { ok: false, reason: `invalid IHDR dimensions ${width}x${height}` };
    }
    return { ok: true, width, height, bytes: stat.size };
  } finally {
    fs.closeSync(fd);
  }
}

function validateNonEmptyFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return { ok: false, reason: 'missing' };
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size === 0) {
    return { ok: false, reason: 'empty (0 bytes)' };
  }
  return { ok: true, bytes: stat.size };
}

function findMatchingPropFolders(assetId) {
  const matches = [];
  if (!fs.existsSync(PROPS_DIR)) return matches;
  for (const entry of fs.readdirSync(PROPS_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const directCandidate = path.join(PROPS_DIR, entry.name);
    if (entry.name === assetId) {
      matches.push(directCandidate);
    }
    const nestedCandidate = path.join(directCandidate, assetId);
    if (fs.existsSync(nestedCandidate)) {
      matches.push(nestedCandidate);
    }
  }
  return matches;
}

function main() {
  if (!fs.existsSync(CATALOG_PATH)) {
    console.error(`ERR: Missing prop_catalog.json at ${CATALOG_PATH}`);
    process.exit(1);
  }
  const catalogDoc = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  const props = Array.isArray(catalogDoc?.props) ? catalogDoc.props : [];
  if (props.length === 0) {
    console.error('ERR: prop_catalog.json has no props');
    process.exit(1);
  }

  const rigProps = props.filter((p) => p.build_type === 'roblox_native_rig');
  const meshProps = props.filter((p) => p.build_type === 'mesh_tripo_meshy');

  const deferredProps = [];
  const activeProps = [];
  for (const p of meshProps) {
    if (isDeferredProp(p.asset_id)) {
      deferredProps.push(p);
    } else {
      activeProps.push(p);
    }
  }

  // 1. Verify roblox_native_rig assets have ZERO folders under assets/03_props/
  const rigViolations = [];
  for (const rig of rigProps) {
    const folders = findMatchingPropFolders(rig.asset_id);
    if (folders.length > 0) {
      rigViolations.push({ asset_id: rig.asset_id, folders });
    }
  }

  // 2. Audit 43 active mesh_tripo_meshy packs (12 files each = 516 files)
  let passedPacks = 0;
  let passedFiles = 0;
  const totalExpectedFiles = activeProps.length * REQUIRED_PACK_FILES.length;
  const pendingOrBrokenPacks = [];

  for (const prop of activeProps) {
    const zoneFolder = ZONE_TO_FOLDER[prop.zone];
    if (!zoneFolder) {
      pendingOrBrokenPacks.push({
        asset_id: prop.asset_id,
        zone: prop.zone,
        issues: [`Unknown zone mapping '${prop.zone}'`],
      });
      continue;
    }

    const packDir = path.join(PROPS_DIR, zoneFolder, prop.asset_id);
    const issues = [];

    for (const relFile of REQUIRED_PACK_FILES) {
      const fullPath = path.join(packDir, relFile);
      const check = relFile.endsWith('.png')
        ? validatePngFile(fullPath)
        : validateNonEmptyFile(fullPath);

      if (check.ok) {
        passedFiles += 1;
      } else {
        issues.push(`${relFile} (${check.reason})`);
      }
    }

    if (issues.length === 0) {
      passedPacks += 1;
    } else {
      pendingOrBrokenPacks.push({
        asset_id: prop.asset_id,
        zoneFolder,
        issues,
      });
    }
  }

  // 3. Audit all 6 canonical scene renders
  let passedRenders = 0;
  const renderIssues = [];
  const renderDetails = [];

  for (const relRender of REQUIRED_SCENE_RENDERS) {
    const fullPath = path.join(RENDERS_DIR, relRender);
    const check = validatePngFile(fullPath);
    if (check.ok) {
      passedRenders += 1;
      renderDetails.push(`  OK  : ${relRender} (${check.width}x${check.height}, ${check.bytes} bytes)`);
    } else {
      renderIssues.push(`${relRender} (${check.reason})`);
      renderDetails.push(`  FAIL: ${relRender} (${check.reason})`);
    }
  }

  // Report
  console.log('=== Asset Pipeline Pack & Render Audit ===');
  console.log(`Catalog total       : ${props.length}`);
  console.log(`roblox_native_rig   : ${rigProps.length} (03_props folders: ${rigViolations.length})`);
  console.log(`DEFERRED            : ${deferredProps.length} (${deferredProps.map((p) => p.asset_id).join(', ')})`);
  console.log(`Active 3D packs     : ${passedPacks}/${activeProps.length} complete (${passedFiles}/${totalExpectedFiles} files valid)`);
  console.log(`Scene renders       : ${passedRenders}/${REQUIRED_SCENE_RENDERS.length} valid PNGs`);

  console.log('\n--- Scene Renders ---');
  for (const line of renderDetails) {
    console.log(line);
  }

  if (rigViolations.length > 0) {
    console.log('\n--- Native Rig Violations (must have ZERO 03_props folders) ---');
    for (const v of rigViolations) {
      console.error(`  ERR : ${v.asset_id} found at ${v.folders.join(', ')}`);
    }
  }

  if (pendingOrBrokenPacks.length > 0) {
    console.log(`\n--- Pending / Incomplete Active Packs (${pendingOrBrokenPacks.length}) ---`);
    for (const p of pendingOrBrokenPacks) {
      const missingCount = p.issues.length;
      const preview = p.issues.slice(0, 4).join(', ');
      const suffix = missingCount > 4 ? `, ... (+${missingCount - 4} more)` : '';
      console.log(`  PENDING: ${p.zoneFolder}/${p.asset_id} -> ${missingCount} missing/invalid: ${preview}${suffix}`);
    }
  }

  const allPassed =
    rigViolations.length === 0 &&
    passedPacks === activeProps.length &&
    passedFiles === totalExpectedFiles &&
    passedRenders === REQUIRED_SCENE_RENDERS.length;

  if (!allPassed) {
    console.log(
      `\nRESULT: INCOMPLETE (${passedPacks}/${activeProps.length} active packs, ${passedRenders}/${REQUIRED_SCENE_RENDERS.length} renders, ${rigViolations.length} rig violations)`
    );
    process.exit(1);
  }

  console.log(
    `\nRESULT: PASS (${passedPacks}/${activeProps.length} active packs [${passedFiles} files], ${passedRenders}/${REQUIRED_SCENE_RENDERS.length} renders, ${deferredProps.length} deferred, 0 rig violations)`
  );
}

main();
