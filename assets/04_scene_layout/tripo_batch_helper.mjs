#!/usr/bin/env node
/**
 * tripo_batch_helper.mjs
 * Helper for staging Tripo Studio 4-view PNGs, tracking 43-prop completion,
 * and archiving + validating downloaded .glb models via inspect_glb.mjs.
 *
 * Commands:
 *   node assets/04_scene_layout/tripo_batch_helper.mjs status
 *   node assets/04_scene_layout/tripo_batch_helper.mjs stage <uploadsDir> <asset_id1> [asset_id2 ...]
 *   node assets/04_scene_layout/tripo_batch_helper.mjs archive <downloadsDir>
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');
const CSV_PATH = path.join(ASSETS_DIR, '03_props', 'TRIPO3D_BATCH_SHEET.csv');
const INSPECT_SCRIPT = path.join(__dirname, 'inspect_glb.mjs');

const VIEW_FILES = [
  { slot: 'front', filename: '000_front.png' },
  { slot: 'left', filename: '270_left.png' },
  { slot: 'right', filename: '090_right.png' },
  { slot: 'back', filename: '180_back.png' },
];

function parseCsvLine(line) {
  const fields = [];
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
      fields.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

function loadBatchRows() {
  const raw = fs.readFileSync(CSV_PATH, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    obj.tripo_face_limit_tris = Number(obj.tripo_face_limit_tris);
    obj.albedo_px = Number(obj.albedo_px);
    return obj;
  });
}

function getTargetGlbPath(row) {
  return path.join(
    ASSETS_DIR,
    '03_props',
    row.zone_folder,
    row.asset_id,
    'model',
    `${row.asset_id}.glb`
  );
}

function cmdStatus(rows) {
  const done = [];
  const remainingByWave = new Map();

  for (const row of rows) {
    const glbPath = getTargetGlbPath(row);
    if (fs.existsSync(glbPath) && fs.statSync(glbPath).size > 0) {
      done.push({ row, bytes: fs.statSync(glbPath).size, glbPath });
    } else {
      if (!remainingByWave.has(row.wave)) remainingByWave.set(row.wave, []);
      remainingByWave.get(row.wave).push(row);
    }
  }

  console.log(`DONE (${done.length}/${rows.length})`);
  for (const item of done) {
    console.log(
      `  [DONE] ${item.row.asset_id} (${item.bytes} bytes)`
    );
  }
  console.log(`\nREMAINING (${rows.length - done.length}/${rows.length})`);
  for (const [wave, list] of remainingByWave.entries()) {
    console.log(`\n${wave} (${list.length}):`);
    for (const r of list) {
      const clampedFaces = Math.min(r.tripo_face_limit_tris, 19500);
      console.log(
        `  - ${r.asset_id} | faces=${clampedFaces} | albedo=${r.albedo_px} | zone=${r.zone_folder}`
      );
    }
  }
}

function cmdStage(rows, uploadsDirArg, assetIds) {
  if (!uploadsDirArg || assetIds.length === 0) {
    console.error('Usage: node tripo_batch_helper.mjs stage <uploadsDir> <asset_id1> [asset_id2 ...]');
    process.exit(1);
  }
  const uploadsDir = path.resolve(uploadsDirArg);
  fs.mkdirSync(uploadsDir, { recursive: true });

  // Clear stale PNGs in uploadsDir
  for (const entry of fs.readdirSync(uploadsDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.png')) {
      fs.unlinkSync(path.join(uploadsDir, entry.name));
    }
  }

  const byId = new Map(rows.map((r) => [r.asset_id, r]));
  for (const assetId of assetIds) {
    const row = byId.get(assetId);
    if (!row) {
      console.error(`Unknown asset_id in TRIPO3D_BATCH_SHEET.csv: ${assetId}`);
      process.exit(1);
    }
    const viewsDir = path.join(ASSETS_DIR, '03_props', row.zone_folder, row.asset_id, 'views_8dir');
    const stagedFiles = {};
    for (const { slot, filename } of VIEW_FILES) {
      const src = path.join(viewsDir, filename);
      if (!fs.existsSync(src)) {
        console.error(`Missing view file: ${src}`);
        process.exit(1);
      }
      const bareName = `${row.asset_id}__${filename}`;
      const dst = path.join(uploadsDir, bareName);
      fs.copyFileSync(src, dst);
      stagedFiles[slot] = bareName;
    }
    const clampedFaces = Math.min(row.tripo_face_limit_tris, 19500);
    console.log(
      `${row.asset_id} | face_limit=${clampedFaces} | albedo=${row.albedo_px} | front=${stagedFiles.front} | left=${stagedFiles.left} | right=${stagedFiles.right} | back=${stagedFiles.back}`
    );
  }
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cmdArchive(rows, downloadsDirArg) {
  if (!downloadsDirArg) {
    console.error('Usage: node tripo_batch_helper.mjs archive <downloadsDir>');
    process.exit(1);
  }
  const downloadsDir = path.resolve(downloadsDirArg);
  if (!fs.existsSync(downloadsDir)) {
    console.error(`Downloads directory not found: ${downloadsDir}`);
    process.exit(1);
  }

  const files = fs
    .readdirSync(downloadsDir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.toLowerCase().endsWith('.glb'))
    .map((d) => {
      const fullPath = path.join(downloadsDir, d.name);
      const stat = fs.statSync(fullPath);
      return { name: d.name, fullPath, mtimeMs: stat.mtimeMs, size: stat.size };
    })
    .filter((f) => f.size > 0);

  let archivedCount = 0;
  let failedCount = 0;

  for (const row of rows) {
    const pattern = new RegExp(`^${escapeRegExp(row.asset_id)}(?: \\(\\d+\\))?\\.glb$`, 'i');
    const matches = files
      .filter((f) => pattern.test(f.name))
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    if (matches.length === 0) continue;

    const latest = matches[0];
    const targetPath = getTargetGlbPath(row);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.copyFileSync(latest.fullPath, targetPath);

    let out = '';
    try {
      out = execFileSync(process.execPath, [INSPECT_SCRIPT, targetPath], {
        encoding: 'utf8',
      });
    } catch (err) {
      out = `${err.stdout ?? ''}\n${err.stderr ?? ''}`;
      failedCount += 1;
      console.log(`\n[FAIL] ${row.asset_id} <- ${latest.name}`);
      console.log(out.trim());
      continue;
    }

    const triMatch = out.match(/Triangles\s*:\s*(\d+)/);
    const vertMatch = out.match(/Vertices\s*:\s*(\d+)/);
    const sizeMatch = out.match(/Size\s*:\s*\d+ bytes \(([\d.]+) MB\)/);
    const texMatch = out.match(/Textures\s*:\s*(\d+)/);
    const texDetail = out.match(/-\s*\[0\]\s*(.+)/);
    const resultMatch = out.match(/RESULT:\s*(\w+)/);

    const texCount = texMatch ? Number(texMatch[1]) : 0;
    const tris = triMatch ? Number(triMatch[1]) : 0;
    const verts = vertMatch ? Number(vertMatch[1]) : 0;
    const mb = sizeMatch ? sizeMatch[1] : '?';
    const result = resultMatch ? resultMatch[1] : 'UNKNOWN';

    if (result !== 'PASS' || texCount === 0 || tris > 20000) {
      failedCount += 1;
      console.log(
        `\n[FAIL] ${row.asset_id} <- ${latest.name} (result=${result}, tris=${tris}, textures=${texCount})`
      );
      console.log(out.trim());
    } else {
      archivedCount += 1;
      console.log(
        `[PASS] ${row.asset_id} <- ${latest.name} | tris=${tris} | verts=${verts} | size=${mb} MB | textures=${texCount} (${texDetail ? texDetail[1] : 'ok'})`
      );
    }
  }

  console.log(`\nArchive summary: ${archivedCount} PASS, ${failedCount} FAIL`);
  if (archivedCount === 0 && failedCount === 0) {
    console.log('No matching <asset_id>.glb files found in downloadsDir.');
  }
  if (failedCount > 0) process.exit(1);
}

const [, , cmd, ...rest] = process.argv;
const rows = loadBatchRows();

if (cmd === 'status') {
  cmdStatus(rows);
} else if (cmd === 'stage') {
  cmdStage(rows, rest[0], rest.slice(1));
} else if (cmd === 'archive') {
  cmdArchive(rows, rest[0]);
} else {
  console.error('Unknown command. Use: status | stage | archive');
  process.exit(1);
}
