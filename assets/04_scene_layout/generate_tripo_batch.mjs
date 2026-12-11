#!/usr/bin/env node
/**
 * generate_tripo_batch.mjs
 * Deterministically generates assets/03_props/TRIPO3D_BATCH_SHEET.csv (UTF-8 BOM)
 * and assets/03_props/TRIPO3D_BATCH_MANIFEST.md from prop_catalog.json.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ASSETS_DIR = path.resolve(__dirname, '..');

const CATALOG_PATH = path.join(ASSETS_DIR, '02_prop_catalog', 'prop_catalog.json');
const CSV_OUT_PATH = path.join(ASSETS_DIR, '03_props', 'TRIPO3D_BATCH_SHEET.csv');
const MD_OUT_PATH = path.join(ASSETS_DIR, '03_props', 'TRIPO3D_BATCH_MANIFEST.md');

const DEFERRED = new Set([
  'PROP_BOSS_01_countdown_arch',
  'PROP_BOSS_02_bridge_rail',
  'PROP_BOSS_04_ice_crystal_cluster',
]);

const ZONE_TO_FOLDER = {
  lobby_hub: 'lobby_hub',
  player_yard: 'lobby_yard',
  w1_xmas_track: 'w1_xmas_track',
  boss_arena: 'boss_arena',
};

const WAVE_A_IDS = new Set([
  'PROP_HUB_01_candy_fountain',
  'PROP_W1_06_chimney_cannon',
  'PROP_HUB_02_limited_chest_stall',
  'PROP_HUB_03_lucky_wheel_stall',
  'PROP_HUB_04_passes_arcade_stall',
  'PROP_HUB_05_starter_49r_cart',
  'PROP_HUB_06_party_cup_stall',
  'PROP_HUB_08_top3_podium_stall',
  'PROP_YARD_16_universal_star_start_arch',
  'PROP_BOSS_03_candy_ice_dragon',
]);

const SPLIT_RULES = {
  PROP_W1_03_ferris_wheel: 'YES (3 parts: Base + Wheel + Gondolas <= 10k each)',
  PROP_W1_04_gingerbread_clock_tower: 'YES (4 parts: Base + Mid + Clock + Roof <= 10k each)',
  PROP_BOSS_03_candy_ice_dragon: 'YES (4 parts: Body + Head + Wings + Tail <= 10k each)',
  PROP_W1_08_snow_toy_train: 'OPTIONAL (Single <= 5.2k or Loco + 2 Cars)',
};

function getWave(prop) {
  if (WAVE_A_IDS.has(prop.asset_id)) return 'Wave_A_Hero_P0';
  if (prop.zone === 'w1_xmas_track') return 'Wave_C_W1_Track';
  return 'Wave_B_Lobby_Yard';
}

function csvEscape(v) {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function main() {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8')).props;
  const active = catalog.filter(
    (p) => p.build_type === 'mesh_tripo_meshy' && !DEFERRED.has(p.asset_id)
  );

  const waveOrder = { Wave_A_Hero_P0: 1, Wave_B_Lobby_Yard: 2, Wave_C_W1_Track: 3 };
  active.sort(
    (a, b) =>
      waveOrder[getWave(a)] - waveOrder[getWave(b)] ||
      a.asset_id.localeCompare(b.asset_id)
  );

  const headers = [
    'wave',
    'priority',
    'asset_id',
    'name',
    'zone_folder',
    'size_w_h_d_studs',
    'roblox_tri_budget',
    'tripo_face_limit_tris',
    'tripo_face_limit_quads',
    'albedo_px',
    'submesh_split',
    'collision_fidelity',
    'can_collide',
    'instance_count',
    'upload_4dir_views',
    'upload_diag_views',
    'raw_input_path',
    'normalized_glb_path',
  ];

  const rows = active.map((p) => {
    const wave = getWave(p);
    const zf = ZONE_TO_FOLDER[p.zone];
    const triBudget = p.tri_budget;
    const faceTris = Math.min(20000, triBudget);
    const faceQuads = Math.round(faceTris / 2);
    const albedo = p.priority === 'P0' || triBudget >= 4000 ? 1024 : 512;
    const split = SPLIT_RULES[p.asset_id] || 'NO (Single MeshPart)';
    const baseViews = `assets/03_props/${zf}/${p.asset_id}/views_8dir`;
    return {
      wave,
      priority: p.priority,
      asset_id: p.asset_id,
      name: p.name,
      zone_folder: zf,
      size_w_h_d_studs: p.size_studs.join('x'),
      roblox_tri_budget: triBudget,
      tripo_face_limit_tris: faceTris,
      tripo_face_limit_quads: faceQuads,
      albedo_px: albedo,
      submesh_split: split,
      collision_fidelity: p.collision_fidelity,
      can_collide: p.can_collide,
      instance_count: p.instance_count,
      upload_4dir_views: `${baseViews}/000_front.png;${baseViews}/090_right.png;${baseViews}/180_back.png;${baseViews}/270_left.png`,
      upload_diag_views: `${baseViews}/045_front_right.png;${baseViews}/315_front_left.png`,
      raw_input_path: `assets/03_props/${zf}/${p.asset_id}/model/${p.asset_id}_raw.glb`,
      normalized_glb_path: `assets/03_props/${zf}/${p.asset_id}/model/${p.asset_id}.glb`,
    };
  });

  const csvLines = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(',')),
  ];
  fs.writeFileSync(CSV_OUT_PATH, `\uFEFF${csvLines.join('\r\n')}\r\n`, 'utf8');

  const waveGroups = [
    { key: 'Wave_A_Hero_P0', title: 'Wave A · 核心地标与 Hub 首屏（10 个，优先投入生模）' },
    { key: 'Wave_B_Lobby_Yard', title: 'Wave B · 大厅彩蛋与个人院子（18 个）' },
    { key: 'Wave_C_W1_Track', title: 'Wave C · W1 圣诞雪道地标与模块化套件（15 个）' },
  ];

  const lines = [
    '# Tripo3D 批量生模参数总表与流水线手册（V6.7 · 43 个活跃包）',
    '',
    '> **机器可读表**：[TRIPO3D_BATCH_SHEET.csv](file:///d:/RobloxGameDev/assets/03_props/TRIPO3D_BATCH_SHEET.csv)（UTF-8 BOM，可直接用 Excel 打开）  ',
    '> **Blender 自动批处理脚本**：[blender_normalize_batch.py](file:///d:/RobloxGameDev/assets/04_scene_layout/blender_normalize_batch.py)  ',
    '> **上线前预检门禁**：`node assets/04_scene_layout/audit_tripo_preflight.mjs`',
    '',
    '## 1. 千万别丢进 Tripo3D 的清单（省时省钱红线）',
    '',
    '- **30 个原生零件（`NATIVE_*`）**：地面、斜坡、空气墙、霓虹圈全由 [SceneReconstructor.luau](file:///d:/RobloxGameDev/assets/04_scene_layout/SceneReconstructor.luau) 原生生成。',
    '- **3 个原生 R15 角色（`roblox_native_rig`）**：`PROP_HUB_09_top_gifter_statue`、`PROP_HUB_10_vendor_npc`、`PROP_YARD_15_neutral_vendor_npc` 由 Roblox 原生生成。',
    '- **3 个 Phase-2 延后 Boss 件**：`PROP_BOSS_01_countdown_arch`、`PROP_BOSS_02_bridge_rail`、`PROP_BOSS_04_ice_crystal_cluster` 圣诞首发不建。',
    '',
    '## 2. Tripo3D 统一生模设置（4 步标准流）',
    '',
    '1. **上传视图**：优先使用 Multi-View 4 向主视图 `000_front.png` / `090_right.png` / `180_back.png` / `270_left.png`；对称/复杂地标可加传 `045_front_right.png` 与 `315_front_left.png`。',
    '2. **拓扑与面数锁死**：开启 **Smart Low-Poly / Retopology**，严格按下方 **`Tripo Tris / Quads`** 填写——注意 **Tri（三角面）按 `Tris` 填，Quad（四边面）必须按 `Quads`（减半）填**！',
    '3. **导出格式与命名**：统一导成 `.glb`，保存为各包 `model/<asset_id>_raw.glb`。',
    '4. **一键 Blender 批处理归一化**：',
    '   ```powershell',
    '   blender --background --python assets/04_scene_layout/blender_normalize_batch.py -- --yaw 180',
    '   ```',
    '   脚本会自动：转正朝向 `-Z` → 锚点对齐 `bottom_center (0,0,0)` → 按 `size_studs` 1:1 缩放 → 超预算自动 Decimate → 剥离 Normal/Roughness/Metallic 重贴图仅留干净 ColorMap → 导出 `model/<asset_id>.glb`。',
    '',
  ];

  for (const g of waveGroups) {
    const list = rows.filter((r) => r.wave === g.key);
    lines.push(`## ${g.title}`, '');
    lines.push('| `asset_id` | 尺寸 `[W×H×D]` (st) | Roblox 三角面预算 | Tripo `Tris` / `Quads` | 贴图 | 拆件 | 实例数 |');
    lines.push('| :--- | :---: | :---: | :---: | :---: | :--- | :---: |');
    for (const r of list) {
      lines.push(
        `| \`${r.asset_id}\` | \`${r.size_w_h_d_studs}\` | \`${r.roblox_tri_budget}\` | \`${r.tripo_face_limit_tris}\` / \`${r.tripo_face_limit_quads}\` | \`${r.albedo_px}px\` | ${r.submesh_split} | ${r.instance_count} |`
      );
    }
    lines.push('');
  }

  fs.writeFileSync(MD_OUT_PATH, lines.join('\n'), 'utf8');
  console.log(`Generated TRIPO3D_BATCH_SHEET.csv & TRIPO3D_BATCH_MANIFEST.md (${rows.length} active assets).`);
}

main();
