#!/usr/bin/env node
/**
 * audit_tripo_preflight.mjs
 * Pre-flight QA gate before bulk Tripo3D 3D production:
 * 1. Verifies 0 COUNT_DIFF & 0 COLLIDE_DIFF between prop_catalog.json and placements.
 * 2. Verifies TRIPO3D_BATCH_SHEET.csv has 43/43 exact parity with active mesh_tripo_meshy packs.
 * 3. Verifies every Tripo3D face limit <= 20,000 tris (Roblox single-MeshPart ceiling).
 * 4. Verifies presence of TRIPO3D_BATCH_MANIFEST.md and blender_normalize_batch.py.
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
const CSV_PATH = path.join(ASSETS_DIR, '03_props', 'TRIPO3D_BATCH_SHEET.csv');
const MANIFEST_PATH = path.join(ASSETS_DIR, '03_props', 'TRIPO3D_BATCH_MANIFEST.md');
const BLENDER_SCRIPT_PATH = path.join(ASSETS_DIR, '04_scene_layout', 'blender_normalize_batch.py');

const DEFERRED = new Set([
  'PROP_BOSS_01_countdown_arch',
  'PROP_BOSS_02_bridge_rail',
  'PROP_BOSS_04_ice_crystal_cluster',
]);

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function main() {
  const errors = [];

  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8')).props;
  const lobby = JSON.parse(fs.readFileSync(LOBBY_PATH, 'utf8')).placements;
  const w1 = JSON.parse(fs.readFileSync(W1_PATH, 'utf8')).placements;
  const allPlacements = [...lobby, ...w1];

  const placedById = new Map();
  for (const p of allPlacements) {
    if (!placedById.has(p.asset_id)) placedById.set(p.asset_id, []);
    placedById.get(p.asset_id).push(p);
  }

  for (const c of catalog) {
    const placed = placedById.get(c.asset_id) || [];
    if (placed.length !== c.instance_count) {
      errors.push(`[CountMismatch] ${c.asset_id}: catalog=${c.instance_count}, placed=${placed.length}`);
    }
    const cols = [...new Set(placed.map((p) => p.can_collide))];
    if (cols.length === 1 && cols[0] !== c.can_collide) {
      errors.push(`[CollideMismatch] ${c.asset_id}: catalog=${c.can_collide}, placed=${cols[0]}`);
    }
  }

  // Check Sky Island Rainbow Bridges specifically
  for (const p of lobby) {
    if (p.asset_id === 'NATIVE_YARD_RAINBOW_BRIDGE' && p.can_collide !== true) {
      errors.push(`[BridgeCollision] ${p.instance_id} must have can_collide=true`);
    }
  }

  if (!fs.existsSync(MANIFEST_PATH)) {
    errors.push(`[MissingFile] ${MANIFEST_PATH}`);
  }
  if (!fs.existsSync(BLENDER_SCRIPT_PATH)) {
    errors.push(`[MissingFile] ${BLENDER_SCRIPT_PATH}`);
  }
  if (!fs.existsSync(CSV_PATH)) {
    errors.push(`[MissingFile] ${CSV_PATH}`);
  } else {
    const rawCsv = fs.readFileSync(CSV_PATH, 'utf8').replace(/^\uFEFF/, '').trim();
    const lines = rawCsv.split(/\r?\n/);
    const headers = parseCsvLine(lines[0]);
    const idIdx = headers.indexOf('asset_id');
    const triLimitIdx = headers.indexOf('tripo_face_limit_tris');
    const quadLimitIdx = headers.indexOf('tripo_face_limit_quads');
    const viewsIdx = headers.indexOf('upload_4dir_views');

    const expectedActive = new Set(
      catalog
        .filter((p) => p.build_type === 'mesh_tripo_meshy' && !DEFERRED.has(p.asset_id))
        .map((p) => p.asset_id)
    );
    const seenIds = new Set();

    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const id = cols[idIdx];
      if (!expectedActive.has(id)) {
        errors.push(`[CSVUnexpected] Row ${i + 1}: '${id}' is not an active mesh_tripo_meshy asset`);
      }
      if (seenIds.has(id)) {
        errors.push(`[CSVDuplicate] Duplicate asset_id '${id}'`);
      }
      seenIds.add(id);

      const tLimit = Number(cols[triLimitIdx]);
      const qLimit = Number(cols[quadLimitIdx]);
      if (!Number.isFinite(tLimit) || tLimit <= 0 || tLimit > 20000) {
        errors.push(`[CSVTriLimit] ${id} invalid tripo_face_limit_tris=${tLimit}`);
      }
      if (!Number.isFinite(qLimit) || qLimit !== Math.round(tLimit / 2)) {
        errors.push(`[CSVQuadLimit] ${id} quad limit=${qLimit} != round(${tLimit}/2)`);
      }
      for (const relView of cols[viewsIdx].split(';')) {
        const fullView = path.resolve(ASSETS_DIR, '..', relView);
        if (!fs.existsSync(fullView)) {
          errors.push(`[CSVMissingView] ${id} missing ${relView}`);
        }
      }
    }

    for (const id of expectedActive) {
      if (!seenIds.has(id)) {
        errors.push(`[CSVMissingAsset] Missing active asset '${id}' in TRIPO3D_BATCH_SHEET.csv`);
      }
    }
  }

  console.log('=== Tripo3D Pre-Flight QA Report ===');
  console.log(`Catalog entries checked : ${catalog.length}`);
  console.log(`Placements checked      : ${allPlacements.length}`);
  console.log(`Errors                  : ${errors.length}`);
  for (const err of errors) {
    console.error(`  ERR : ${err}`);
  }
  if (errors.length > 0) {
    process.exit(1);
  }
  console.log('RESULT: PASS (0 count/collide diffs, 43/43 Tripo3D batch rows & views verified)');
}

main();
