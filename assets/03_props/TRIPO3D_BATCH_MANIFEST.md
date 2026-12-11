# Tripo3D 批量生模参数总表与流水线手册（V6.7 · 43 个活跃包）

> **机器可读表**：[TRIPO3D_BATCH_SHEET.csv](file:///d:/RobloxGameDev/assets/03_props/TRIPO3D_BATCH_SHEET.csv)（UTF-8 BOM，可直接用 Excel 打开）  
> **Blender 自动批处理脚本**：[blender_normalize_batch.py](file:///d:/RobloxGameDev/assets/04_scene_layout/blender_normalize_batch.py)  
> **上线前预检门禁**：`node assets/04_scene_layout/audit_tripo_preflight.mjs`

## 1. 千万别丢进 Tripo3D 的清单（省时省钱红线）

- **30 个原生零件（`NATIVE_*`）**：地面、斜坡、空气墙、霓虹圈全由 [SceneReconstructor.luau](file:///d:/RobloxGameDev/assets/04_scene_layout/SceneReconstructor.luau) 原生生成。
- **3 个原生 R15 角色（`roblox_native_rig`）**：`PROP_HUB_09_top_gifter_statue`、`PROP_HUB_10_vendor_npc`、`PROP_YARD_15_neutral_vendor_npc` 由 Roblox 原生生成。
- **3 个 Phase-2 延后 Boss 件**：`PROP_BOSS_01_countdown_arch`、`PROP_BOSS_02_bridge_rail`、`PROP_BOSS_04_ice_crystal_cluster` 圣诞首发不建。

## 2. Tripo3D 统一生模设置（4 步标准流）

1. **上传视图**：优先使用 Multi-View 4 向主视图 `000_front.png` / `090_right.png` / `180_back.png` / `270_left.png`；对称/复杂地标可加传 `045_front_right.png` 与 `315_front_left.png`。
2. **拓扑与面数锁死**：开启 **Smart Low-Poly / Retopology**，严格按下方 **`Tripo Tris / Quads`** 填写——注意 **Tri（三角面）按 `Tris` 填，Quad（四边面）必须按 `Quads`（减半）填**！
3. **导出格式与命名**：统一导成 `.glb`，保存为各包 `model/<asset_id>_raw.glb`。
4. **一键 Blender 批处理归一化**：
   ```powershell
   blender --background --python assets/04_scene_layout/blender_normalize_batch.py -- --yaw 180
   ```
   脚本会自动：转正朝向 `-Z` → 锚点对齐 `bottom_center (0,0,0)` → 按 `size_studs` 1:1 缩放 → 超预算自动 Decimate → 剥离 Normal/Roughness/Metallic 重贴图仅留干净 ColorMap → 导出 `model/<asset_id>.glb`。

## Wave A · 核心地标与 Hub 首屏（10 个，优先投入生模）

| `asset_id` | 尺寸 `[W×H×D]` (st) | Roblox 三角面预算 | Tripo `Tris` / `Quads` | 贴图 | 拆件 | 实例数 |
| :--- | :---: | :---: | :---: | :---: | :--- | :---: |
| `PROP_BOSS_03_candy_ice_dragon` | `48x80x52` | `18000` | `18000` / `9000` | `1024px` | YES (4 parts: Body + Head + Wings + Tail <= 10k each) | 1 |
| `PROP_HUB_01_candy_fountain` | `18x12x18` | `6500` | `6500` / `3250` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_HUB_02_limited_chest_stall` | `10x12.4x9` | `5500` | `5500` / `2750` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_HUB_03_lucky_wheel_stall` | `12x12.4x10` | `6000` | `6000` / `3000` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_HUB_04_passes_arcade_stall` | `14x12x10` | `6500` | `6500` / `3250` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_HUB_05_starter_49r_cart` | `10x10.8x8` | `4500` | `4500` / `2250` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_HUB_06_party_cup_stall` | `12x12.4x10` | `5500` | `5500` / `2750` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_HUB_08_top3_podium_stall` | `14x12.4x10` | `5500` | `5500` / `2750` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_W1_06_chimney_cannon` | `14x18x14` | `5500` | `5500` / `2750` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_YARD_16_universal_star_start_arch` | `108x72x12` | `7500` | `7500` / `3750` | `1024px` | NO (Single MeshPart) | 1 |

## Wave B · 大厅彩蛋与个人院子（18 个）

| `asset_id` | 尺寸 `[W×H×D]` (st) | Roblox 三角面预算 | Tripo `Tris` / `Quads` | 贴图 | 拆件 | 实例数 |
| :--- | :---: | :---: | :---: | :---: | :--- | :---: |
| `PROP_HUB_07_campfire_hearth` | `10x7.2x10` | `3500` | `3500` / `1750` | `512px` | NO (Single MeshPart) | 1 |
| `PROP_HUB_11_egg_red_button` | `12x8x12` | `2800` | `2800` / `1400` | `512px` | NO (Single MeshPart) | 1 |
| `PROP_HUB_12_egg_dj_yeti` | `16x10x12` | `4800` | `4800` / `2400` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_HUB_13_egg_dev_bench` | `14x6x8` | `2600` | `2600` / `1300` | `512px` | NO (Single MeshPart) | 1 |
| `PROP_YARD_01_pet_pedestal` | `5.6x0.8x5.6` | `900` | `900` / `450` | `512px` | NO (Single MeshPart) | 30 |
| `PROP_YARD_02_titan_altar_pedestal` | `12x4x12` | `3800` | `3800` / `1900` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_YARD_03_universal_wish_tree` | `14x18x14` | `4200` | `4200` / `2100` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_YARD_04_aurora_pillar` | `6x48x6` | `2400` | `2400` / `1200` | `512px` | NO (Single MeshPart) | 2 |
| `PROP_YARD_05_terrace_railing` | `2x4x14` | `1100` | `1100` / `550` | `512px` | NO (Single MeshPart) | 4 |
| `PROP_YARD_06_divider_lamp_post` | `3.2x7.2x3.2` | `1400` | `1400` / `700` | `512px` | NO (Single MeshPart) | 2 |
| `PROP_YARD_07_divider_low_curb` | `38x3.2x4` | `1100` | `1100` / `550` | `512px` | NO (Single MeshPart) | 2 |
| `PROP_YARD_08_cart_snowball_upgrade` | `8.4x6.2x6.4` | `2400` | `2400` / `1200` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_YARD_09_cart_49r_potions` | `8.8x6.4x6.8` | `2800` | `2800` / `1400` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_YARD_10_cart_bluegreen_crates` | `8.4x6.2x6.4` | `2400` | `2400` / `1200` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_YARD_11_signpost_worlds` | `8x6.4x6` | `2100` | `2100` / `1050` | `512px` | NO (Single MeshPart) | 1 |
| `PROP_YARD_12_cart_cashout_gold` | `9.6x6.2x7` | `2800` | `2800` / `1400` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_YARD_13_cart_treadmill_train` | `8.4x6x6.4` | `2500` | `2500` / `1250` | `512px` | NO (Single MeshPart) | 1 |
| `PROP_YARD_14_easel_vip_passes` | `8.4x6.3x6.4` | `2200` | `2200` / `1100` | `512px` | NO (Single MeshPart) | 1 |

## Wave C · W1 圣诞雪道地标与模块化套件（15 个）

| `asset_id` | 尺寸 `[W×H×D]` (st) | Roblox 三角面预算 | Tripo `Tris` / `Quads` | 贴图 | 拆件 | 实例数 |
| :--- | :---: | :---: | :---: | :---: | :--- | :---: |
| `PROP_W1_01_candy_cane_mid_arch` | `76x48x10` | `4800` | `4800` / `2400` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_W1_02_fragile_ice_wall` | `96x28x12` | `3200` | `3200` / `1600` | `1024px` | NO (Single MeshPart) | 5 |
| `PROP_W1_03_ferris_wheel` | `140x192x48` | `22000` | `20000` / `10000` | `1024px` | YES (3 parts: Base + Wheel + Gondolas <= 10k each) | 1 |
| `PROP_W1_04_gingerbread_clock_tower` | `96x200x84` | `24000` | `20000` / `10000` | `1024px` | YES (4 parts: Base + Mid + Clock + Roof <= 10k each) | 1 |
| `PROP_W1_05_giant_sunglasses_duck` | `24x24x26` | `4200` | `4200` / `2100` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_W1_07_next_world_portal` | `36x36x12` | `4800` | `4800` / `2400` | `1024px` | NO (Single MeshPart) | 1 |
| `PROP_W1_08_snow_toy_train` | `16x14x52` | `5200` | `5200` / `2600` | `1024px` | OPTIONAL (Single <= 5.2k or Loco + 2 Cars) | 1 |
| `PROP_W1_09_train_track_segment` | `14x1.5x32` | `900` | `900` / `450` | `512px` | NO (Single MeshPart) | 6 |
| `PROP_W1_10_bounce_pad` | `18x3x18` | `1400` | `1400` / `700` | `512px` | NO (Single MeshPart) | 2 |
| `PROP_W1_11_snow_pine_sm` | `14x22x14` | `1600` | `1600` / `800` | `512px` | NO (Single MeshPart) | 4 |
| `PROP_W1_12_snow_pine_lg` | `20x34x20` | `2100` | `2100` / `1050` | `512px` | NO (Single MeshPart) | 7 |
| `PROP_W1_13_candy_fence` | `20x6x3` | `850` | `850` / `425` | `512px` | NO (Single MeshPart) | 8 |
| `PROP_W1_14_candy_lamp_post` | `4x14x4` | `1100` | `1100` / `550` | `512px` | NO (Single MeshPart) | 8 |
| `PROP_W1_15_dopamine_candy_marker` | `5x5x5` | `650` | `650` / `325` | `512px` | NO (Single MeshPart) | 8 |
| `PROP_W1_16_starter_pet_pedestal` | `6x4x6` | `750` | `750` / `375` | `512px` | NO (Single MeshPart) | 3 |
