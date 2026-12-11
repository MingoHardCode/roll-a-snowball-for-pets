# 00 · Meeting Minutes, Overnight QA Sign-Off & Production Status (`V6.6`)

> **Project**: *Roll A Snowball For Pets!* (`d:\RobloxGameDev`)  
> **Authority**: [ROBLOX_REAL_MAP_DESIGN_BIBLE.md](file:///d:/RobloxGameDev/docs/ROBLOX_REAL_MAP_DESIGN_BIBLE.md) (`RBS-MAP-V6.6-BIBLE`)  
> **Final QA Sign-Off**: `@verifier` + `@visual-auditor` (**ALL CHECKS PASS — `43/43` Active 3D Packs, `6/6` Scene Renders, `0` Errors, `0` Warnings**)  
> **Swarm Contributors**: `@level-architect` · `@art-director` · `@asset-pipeline` · `@asset-wave-a2` · `@asset-yard-carts` · `@asset-w1-heroes` · `@asset-w1-modular` · `@luau-assembler` · `@visual-auditor` · `@verifier`

---

## 1. Overnight Production Executive Sign-Off

All active Lobby Hub, Canonical `Arm_0` Player Yard, Boss Dragon (`PROP_BOSS_03`), and W1 Arctic Xmas Track deliverables are **100% complete and Tripo3D / Meshy Multi-View ready**, while the 3 remaining Boss Bridge/Arena props (`PROP_BOSS_01`, `PROP_BOSS_02`, `PROP_BOSS_04`) are cleanly deferred to Phase 2 per user direction:

| Verification Gate | Command / Scope | Result | Verified Counts & Evidence |
| :--- | :--- | :---: | :--- |
| **Layout & Redline Validator** | `node assets/04_scene_layout/validate_layout.mjs` | **PASS (Exit `0`)** | `79` catalog assets (`30` `native_part` + `3` `roblox_native_rig` + `46` `mesh_tripo_meshy`); `143` Lobby + `83` W1 = `226` placements; `0` Errors, `0` Warnings |
| **Pack & PNG Health Auditor** | `node assets/04_scene_layout/audit_packs.mjs` | **PASS (Exit `0`)** | **`43/43` active packs (`516/516` valid files)**, **`6/6` scene renders**, **`3` `roblox_native_rig` (`0` folders)**, **`3` Boss props `DEFERRED`** |
| **Lobby + Yard Visual QA (18 New + 10 Earlier)** | `@verifier` `read_file` audit across all `views_8dir_sheet.png`, `concept_r15_scale.png`, & sliced `views_8dir/*.png` | **PASS (`28/28`)** | True 8-azimuth turnaround, `#FFFFFF` flat shadowless lighting, **ZERO** avatars in 8-views, **ZERO** Xmas leakage in Yard, **ZERO** purple in `PROP_YARD_10` |
| **W1 Renders & Visual QA (2 New Renders + 15 New W1 Packs)** | `@visual-auditor` + `@verifier` `read_file` audit | **PASS (`15/15` + `2/2`)** | `03_w1_full_track_aerial_true_scale.png` & `04_w1_initial_rolling_runway_pov.png` + all 15 Hero & Modular W1 packs (`PROP_W1_16` empty top) |
| **Web Prototype Integrity** | `npm.cmd run typecheck` & `git status --short src/ index.html package.json tests/ docs/` | **PASS (Exit `0`)** | `tsc --noEmit` clean; existing Web codebase & Design Bible completely untouched |

---

## 2. Deliverable Mapping (10 Core Engineering & Art Workstreams)

| # | Requirement / Workstream | Owner(s) | Verified Deliverable(s) |
| :-: | :--- | :--- | :--- |
| **1** | **Real-Scale Roblox Studio Standard (`1m = 4 studs`, R15 `5.5st`)** | `@level-architect` | [01_ROBLOX_REAL_SCALE_STANDARD.md](file:///d:/RobloxGameDev/assets/00_specs/01_ROBLOX_REAL_SCALE_STANDARD.md) · [scale_calibration.json](file:///d:/RobloxGameDev/assets/04_scene_layout/scale_calibration.json) |
| **2** | **In-Engine LookDev & Lighting Spec (`Future`, `ClockTime=14.5`)** | `@art-director` | [02_ROBLOX_IN_ENGINE_LOOKDEV_SPEC.md](file:///d:/RobloxGameDev/assets/00_specs/02_ROBLOX_IN_ENGINE_LOOKDEV_SPEC.md) |
| **3** | **Real-Scale Lobby Scene Renders (3rd-Person POV + 45° Aerial)** | `@art-director` | [01_lobby_hub_roblox_pov.png](file:///d:/RobloxGameDev/assets/01_scene_renders/lobby/01_lobby_hub_roblox_pov.png) · [02_lobby_aerial_true_scale.png](file:///d:/RobloxGameDev/assets/01_scene_renders/lobby/02_lobby_aerial_true_scale.png) |
| **4** | **Real-Scale W1 Xmas Track Renders (4/4: Start Gate, Endzone, Full Aerial, Initial Runway)** | `@art-director` | [01_w1_start_gate_roblox_pov.png](file:///d:/RobloxGameDev/assets/01_scene_renders/w1_xmas_track/01_w1_start_gate_roblox_pov.png) · [02_w1_track_endzone_roblox_pov.png](file:///d:/RobloxGameDev/assets/01_scene_renders/w1_xmas_track/02_w1_track_endzone_roblox_pov.png) · [03_w1_full_track_aerial_true_scale.png](file:///d:/RobloxGameDev/assets/01_scene_renders/w1_xmas_track/03_w1_full_track_aerial_true_scale.png) · [04_w1_initial_rolling_runway_pov.png](file:///d:/RobloxGameDev/assets/01_scene_renders/w1_xmas_track/04_w1_initial_rolling_runway_pov.png) |
| **5** | **6-Stage Asset Workspace & Folder Hierarchy** | `@asset-pipeline` | [assets/README.md](file:///d:/RobloxGameDev/assets/README.md) |
| **6** | **Tripo3D / Meshy 8-View Modeling & Zero-Avatar Spec** | `@asset-pipeline` | [03_TRIPO_MESHY_8VIEW_PIPELINE.md](file:///d:/RobloxGameDev/assets/00_specs/03_TRIPO_MESHY_8VIEW_PIPELINE.md) |
| **7** | **3-Way Catalog (`native_part` / `roblox_native_rig` / `mesh_tripo_meshy`)** | `@asset-pipeline` | [PROP_BREAKDOWN_LOBBY_W1.md](file:///d:/RobloxGameDev/assets/02_prop_catalog/PROP_BREAKDOWN_LOBBY_W1.md) · [prop_catalog.json](file:///d:/RobloxGameDev/assets/02_prop_catalog/prop_catalog.json) |
| **8** | **43/43 Active Tripo/Meshy 8-View Prop Packs (516 Files)** | `@asset-pipeline`, `@asset-wave-a2`, `@asset-yard-carts`, `@asset-w1-heroes`, `@asset-w1-modular` | See **Section 4** Complete QA Sign-Off Inventory |
| **9** | **1:1 Placement Manifests (`Lobby + Arm_0 Yard + Boss + W1 Track`)** | `@level-architect` | [lobby_placements.json](file:///d:/RobloxGameDev/assets/04_scene_layout/lobby_placements.json) · [w1_xmas_placements.json](file:///d:/RobloxGameDev/assets/04_scene_layout/w1_xmas_placements.json) |
| **10** | **Roblox Studio 1:1 Reconstructor (`--!strict`) & CI Auditors** | `@luau-assembler` | [04_ROBLOX_1TO1_RECONSTRUCTION_SPEC.md](file:///d:/RobloxGameDev/assets/00_specs/04_ROBLOX_1TO1_RECONSTRUCTION_SPEC.md) · [SceneReconstructor.luau](file:///d:/RobloxGameDev/assets/04_scene_layout/SceneReconstructor.luau) · [validate_layout.mjs](file:///d:/RobloxGameDev/assets/04_scene_layout/validate_layout.mjs) · [audit_packs.mjs](file:///d:/RobloxGameDev/assets/04_scene_layout/audit_packs.mjs) |

---

## 3. Real-Scale Calibration, `roblox_native_rig` & Deferred Scope Decisions

1. **R15 Scale & Sightline Lock (`1m = 4 studs`)**:
   - R15 Avatar = `5.5 studs` tall × `2.0 studs` wide (`16 st/s` walk, `21.6 st/s` Hub Speed Ring, `14–22 st` chase-cam at `FOV 70°`); Snowball = `4.8 st` starter → `18 st` / `44 st` Fragile Ice Walls → `52.0 st` giant endgame.
   - Hub canopies underside `>= 9.6 studs` (`12.0–12.4 st` peak, counter `3.2–3.6 st`); Zone A `104..176 st` strictly roofless above pets; Divider `176..184 st` has zero overhead beam; Zone B `184..232 st` open carts `<= 6.4 st` tall with zero triggers in `|lat| < 20 st` around Spawn `(0, 0, -186)`; Universal Cream-Gold Star Start Arch (`248 st`) has `88 st` clear width & `can_collide = false`.
2. **`roblox_native_rig` Policy (`3` IDs / `12` Instances — Excluded from Tripo/Meshy)**:
   - `PROP_HUB_09_top_gifter_statue` (`1`), `PROP_HUB_10_vendor_npc` (`4`), and `PROP_YARD_15_neutral_vendor_npc` (`7`) spawn native Roblox R15 rigs via `Players:CreateHumanoidModelFromDescription` (`SceneReconstructor.luau`).
   - All 43 active Tripo/Meshy 8-view sheets & cropped views contain **ZERO** human/R15 figures (`PROP_HUB_08`, `PROP_HUB_12`, `PROP_HUB_13`, `PROP_YARD_01/02`, `PROP_YARD_08..14`, `PROP_W1_16` all modeled empty).
3. **Boss Arena Deferral (`3` Deferred Phase-2 Props)**:
   - `PROP_BOSS_03_candy_ice_dragon` (`[48, 80, 52]`) is **complete** (`Wave A-2`).
   - Remaining 3 Boss Bridge/Arena props (`PROP_BOSS_01_countdown_arch`, `PROP_BOSS_02_bridge_rail`, `PROP_BOSS_04_ice_crystal_cluster`) remain in `prop_catalog.json` / `lobby_placements.json` for 100% layout parity and are marked **`DEFERRED (Phase 2)`** in `audit_packs.mjs` and `PROP_BREAKDOWN_LOBBY_W1.md`.

---

## 4. Complete QA Sign-Off Inventory (`43 / 43` Active 3D Packs Ready for Tripo / Meshy)

Each verified active pack contains `12` valid files (`spec.md`, `concept_r15_scale.png`, `views_8dir_sheet.png`, `8×` `512×512` `views_8dir/{000..315}.png`, `model/README.txt`):

### 4.1 Lobby Hub (`PROP_HUB_*`: `11 / 11` Active Tripo/Meshy Complete · `2` `roblox_native_rig`)
| `asset_id` | `size_studs [W,H,D]` | Batch / Owner | QA Result |
| :--- | :---: | :--- | :---: |
| `PROP_HUB_01_candy_fountain` | `[18, 12, 18]` | Pilot #1 (`@asset-pipeline`) | **PASS** |
| `PROP_HUB_02_limited_chest_stall` | `[10, 12.4, 9]` | Wave A-1 (`@asset-pipeline`) | **PASS** |
| `PROP_HUB_03_lucky_wheel_stall` | `[12, 12.4, 10]` | Wave A-1 (`@asset-pipeline`) | **PASS** |
| `PROP_HUB_04_passes_arcade_stall` | `[14, 12.0, 10]` | Wave A-1 (`@asset-pipeline`) | **PASS** |
| `PROP_HUB_05_starter_49r_cart` | `[10, 10.8, 8]` | Wave A-1 (`@asset-pipeline`) | **PASS** |
| `PROP_HUB_06_party_cup_stall` | `[12, 12.4, 10]` | Wave A-2 (`@asset-wave-a2`) | **PASS** |
| `PROP_HUB_07_campfire_hearth` | `[10, 7.2, 10]` | Batch B-1 (`@asset-pipeline`) | **PASS** |
| `PROP_HUB_08_top3_podium_stall` | `[14, 12.4, 10]` | Wave A-2 (`@asset-wave-a2`) — empty podium | **PASS** |
| `PROP_HUB_11_egg_red_button` | `[12, 8, 12]` | Batch B-1 (`@asset-pipeline`) — zero text | **PASS** |
| `PROP_HUB_12_egg_dj_yeti` | `[16, 10, 12]` | Batch B-1 (`@asset-pipeline`) — empty booth | **PASS** |
| `PROP_HUB_13_egg_dev_bench` | `[14, 6, 8]` | Batch B-1 (`@asset-pipeline`) — empty bench | **PASS** |

### 4.2 Canonical `Arm_0` Player Yard (`PROP_YARD_*`: `15 / 15` Active Tripo/Meshy Complete · `1` `roblox_native_rig`)
| `asset_id` | `size_studs [W,H,D]` | Batch / Owner | QA Result |
| :--- | :---: | :--- | :---: |
| `PROP_YARD_01_pet_pedestal` | `[5.6, 0.8, 5.6]` | Batch B-1 (`@asset-pipeline`) — empty pad | **PASS** |
| `PROP_YARD_02_titan_altar_pedestal` | `[12, 4, 12]` | Batch B-1 (`@asset-pipeline`) — empty shrine | **PASS** |
| `PROP_YARD_03_universal_wish_tree` | `[14, 18, 14]` | Batch B-2 (`@asset-wave-a2`) — zero Xmas | **PASS** |
| `PROP_YARD_04_aurora_pillar` | `[6, 48, 6]` | Batch B-2 (`@asset-wave-a2`) | **PASS** |
| `PROP_YARD_05_terrace_railing` | `[2, 4, 14]` | Batch B-2 (`@asset-wave-a2`) | **PASS** |
| `PROP_YARD_06_divider_lamp_post` | `[3.2, 7.2, 3.2]` | Batch B-2 (`@asset-wave-a2`) | **PASS** |
| `PROP_YARD_07_divider_low_curb` | `[38, 3.2, 4]` | Batch B-2 (`@asset-wave-a2`) | **PASS** |
| `PROP_YARD_08_cart_snowball_upgrade` | `[8.4, 6.2, 6.4]` | Zone B (`@asset-yard-carts`) | **PASS** |
| `PROP_YARD_09_cart_49r_potions` | `[8.8, 6.4, 6.8]` | Zone B (`@asset-yard-carts`) | **PASS** |
| `PROP_YARD_10_cart_bluegreen_crates` | `[8.4, 6.2, 6.4]` | Zone B (`@asset-yard-carts`) — emerald/sky-blue only | **PASS** |
| `PROP_YARD_11_signpost_worlds` | `[8.0, 6.4, 6.0]` | Zone B (`@asset-yard-carts`) — zero text | **PASS** |
| `PROP_YARD_12_cart_cashout_gold` | `[9.6, 6.2, 7.0]` | Zone B (`@asset-yard-carts`) — zero Xmas sleigh | **PASS** |
| `PROP_YARD_13_cart_treadmill_train` | `[8.4, 6.0, 6.4]` | Zone B (`@asset-yard-carts`) | **PASS** |
| `PROP_YARD_14_easel_vip_passes` | `[8.4, 6.3, 6.4]` | Zone B (`@asset-yard-carts`) | **PASS** |
| `PROP_YARD_16_universal_star_start_arch` | `[108, 72, 12]` | Wave A-2 (`@asset-wave-a2`) — universal | **PASS** |

### 4.3 Boss Arena (`PROP_BOSS_*`: `1 / 4` Complete · `3` Deferred to Phase 2)
| `asset_id` | `size_studs [W,H,D]` | Status |
| :--- | :---: | :--- |
| `PROP_BOSS_03_candy_ice_dragon` | `[48, 80, 52]` | **PASS** — Wave A-2 (`@asset-wave-a2`), 4 sub-MeshPart split |
| `PROP_BOSS_01_countdown_arch` | `[28, 22, 6]` | **DEFERRED (Phase 2)** |
| `PROP_BOSS_02_bridge_rail` | `[2, 4, 16]` | **DEFERRED (Phase 2)** |
| `PROP_BOSS_04_ice_crystal_cluster` | `[10, 14, 10]` | **DEFERRED (Phase 2)** |

### 4.4 W1 Arctic Xmas Track (`PROP_W1_*`: `16 / 16` Complete — Verified by `@visual-auditor`)
| `asset_id` | `size_studs [W,H,D]` | Batch / Owner | QA Result |
| :--- | :---: | :--- | :---: |
| `PROP_W1_01_candy_cane_mid_arch` | `[76, 48, 10]` | W1 Heroes (`@asset-w1-heroes`) | **PASS** |
| `PROP_W1_02_fragile_ice_wall` | `[96, 28, 12]` | W1 Heroes (`@asset-w1-heroes`) | **PASS** |
| `PROP_W1_03_ferris_wheel` | `[140, 192, 48]` | W1 Heroes (`@asset-w1-heroes`) — 3-part split | **PASS** |
| `PROP_W1_04_gingerbread_clock_tower` | `[96, 200, 84]` | W1 Heroes (`@asset-w1-heroes`) — 4-part split | **PASS** |
| `PROP_W1_05_giant_sunglasses_duck` | `[24, 24, 26]` | W1 Heroes (`@asset-w1-heroes`) | **PASS** |
| `PROP_W1_06_chimney_cannon` | `[14, 18, 14]` | Pilot #2 (`@asset-pipeline`) | **PASS** |
| `PROP_W1_07_next_world_portal` | `[36, 36, 12]` | W1 Heroes (`@asset-w1-heroes`) | **PASS** |
| `PROP_W1_08_snow_toy_train` | `[16, 14, 52]` | W1 Heroes (`@asset-w1-heroes`) | **PASS** |
| `PROP_W1_09_train_track_segment` | `[14, 1.5, 32]` | W1 Modular (`@asset-w1-modular`) | **PASS** |
| `PROP_W1_10_bounce_pad` | `[18, 3, 18]` | W1 Modular (`@asset-w1-modular`) | **PASS** |
| `PROP_W1_11_snow_pine_sm` | `[14, 22, 14]` | W1 Modular (`@asset-w1-modular`) | **PASS** |
| `PROP_W1_12_snow_pine_lg` | `[20, 34, 20]` | W1 Modular (`@asset-w1-modular`) | **PASS** |
| `PROP_W1_13_candy_fence` | `[20, 6, 3]` | W1 Modular (`@asset-w1-modular`) | **PASS** |
| `PROP_W1_14_candy_lamp_post` | `[4, 14, 4]` | W1 Modular (`@asset-w1-modular`) | **PASS** |
| `PROP_W1_15_dopamine_candy_marker` | `[5, 5, 5]` | W1 Modular (`@asset-w1-modular`) | **PASS** |
| `PROP_W1_16_starter_pet_pedestal` | `[6, 4, 6]` | W1 Modular (`@asset-w1-modular`) — empty top | **PASS** |

---

## 5. Next Execution Steps (Tripo3D / Meshy -> Roblox Studio)

1. **Batch 3D Mesh Generation (`TRIPO3D_BATCH_SHEET.csv`)**: Follow [TRIPO3D_BATCH_MANIFEST.md](file:///d:/RobloxGameDev/assets/03_props/TRIPO3D_BATCH_MANIFEST.md) & [TRIPO3D_BATCH_SHEET.csv](file:///d:/RobloxGameDev/assets/03_props/TRIPO3D_BATCH_SHEET.csv) (Wave A -> B -> C, `43/43` active packs), uploading `views_8dir/{000,090,180,270}.png` (plus diagonals `045/315`) into **Tripo3D / Meshy Multi-View** with the exact `tripo_face_limit_tris` / `tripo_face_limit_quads` and `albedo_px` caps, saving raw exports as `model/<asset_id>_raw.glb`.
2. **One-Command Blender Normalization & Studio Drop-In**: Run `blender --background --python assets/04_scene_layout/blender_normalize_batch.py -- --yaw 180` to batch-orient `-Z`, snap `bottom_center` `(0,0,0)`, scale `1 unit = 1 stud`, auto-decimate over-budget single meshes, strip heavy PBR maps, and output `<asset_id>.glb` (splitting `PROP_W1_03`, `PROP_W1_04`, `PROP_BOSS_03` into `<= 10k` sub-MeshParts). Bulk-import into `ServerStorage/AssetKit/<asset_id>` and execute `SceneReconstructor.RebuildAll()` in Roblox Studio Command Bar.
3. **Pre-Flight QA & Phase 2**: Run `node assets/04_scene_layout/audit_tripo_preflight.mjs` before and after batch modeling; after Christmas launch, produce the 3 deferred Phase-2 packs (`PROP_BOSS_01`, `PROP_BOSS_02`, `PROP_BOSS_04`).

---

## 6. V6.7 Christmas Launch-Ready Pre-Modeling Fix Log

Following the V6.6 full-team W1 Christmas track review (locked 1-player-1-track + Christmas launch + 0 new 3D packs), the following **P0 + P1 pre-modeling overhaul** was executed and verified:

1. **Fixed 15 Crashing Coordinates & Hardened Reconstructor**: Unwrapped all 15 malformed `[idx, [x, y, z]]` `position_studs` entries in `w1_xmas_placements.json`, added strict `number` vector validation in `SceneReconstructor.luau` + `validate_layout.mjs`, and added automatic `Transparency = 1` / `CastShadow = false` handling for `InvisibleBoundary` (`CloudSeaWall`) parts.
2. **Eliminated Physical Stuck Traps & Cliff Drops**: Widened `YARD_ARM0_APRON_PAD` (`112 -> 136 st`) flush with W1 Neck; moved all 8 candy street lamps to perimeter edges with `can_collide = false`; centered 6 train track segments & animated train with `can_collide = false`; relocated Bounce Pads from `3 st` in front of the Clock Tower to open `"FLY HOME!"` return launchers at `(±78, -20, -786)`; added `15` continuous invisible `NATIVE_W1_CLOUD_SEA_WALL` barriers (including `45°` corner deflectors and `z = -826` landmark terrace seal).
3. **Downhill Ski Track & True-Blockade Gates**: Slimmed W1 Shoulder/Belly (`180 / 220 / 300 st`), introduced a `-5.102°` downhill slope (`-20 st` drop into the `#BAE6FD` Aurora Ice Valley), narrowed start candies to `x = ±2..±5 st` for 100% magnet pickup, upgraded Fragile Ice Walls to `87.3%` (`12 st` Mid) and `96.0%` (`24 st` Deep) blockades, rotated side belly boost pads `180°` into South Return Express Lanes, and re-calibrated ball progression (`4.8 -> 12 -> 24 -> 32 st`, cap `40 st`) and roll speeds (`32 -> 52 -> 78 st/s`).
4. **Web Prototype Gameplay & Camera Fixes (`src/core/`)**: Fixed `onUnstuckToHub` to cash out stuck pets/coins before teleporting; added zoned `[8, 8, 8]` hard-quota pet spawning with guaranteed Zone-2 mythic spawn; preserved full-capacity magnet smart-swap without `0.6x` growth penalty; enabled W1 bounce pads & forward Chimney Cannon landing with safety clamp + pet stun; added Auto-cruise fragile-wall sidestep; and added diameter-scaled chase camera lift/pullback.
