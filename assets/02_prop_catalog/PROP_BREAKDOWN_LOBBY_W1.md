# Lobby + Canonical Yard + Boss Arena + W1 Xmas Track — Prop Breakdown (`V6.7`)

> **Master Catalog JSON**: [prop_catalog.json](file:///d:/RobloxGameDev/assets/02_prop_catalog/prop_catalog.json)  
> **Total Deduplicated Entries**: **79** (`30` Native Roblox Parts + `3` Roblox Native R15 Rigs + `46` Tripo3D/Meshy 3D MeshParts)  
> **Scale Rule**: `1m = 4 studs` · R15 = `5.5 studs` tall · Pivot = `bottom_center` · Front = `-Z`

---

## 1. Split Philosophy: Native Parts vs. Native R15 Rigs vs. Tripo / Meshy 3D MeshParts

To maintain `< 500 MB` RAM on 2 GB mobile devices, `<= 130` DrawCalls, and `< 300k` single-view triangles:
1. **Native Roblox `Part` / `Cylinder` (`NATIVE_*`, 30 entries)** — **DO NOT** send to Tripo3D/Meshy. All floors, circular plazas, speed rings, red carpets, Zone A open terraces, Divider strips, Zone B sandstone pads, Sky Island discs, glowing `Neon` `STEP` trigger pads, continuous invisible `CloudSeaWall` perimeter barriers, and sloped W1 snow track slabs are generated natively in Roblox Studio by [SceneReconstructor.luau](file:///d:/RobloxGameDev/assets/04_scene_layout/SceneReconstructor.luau) using `SmoothPlastic` + a single tiled `256×256` 2D Stud `MaterialVariant` (`< 0.5 MB` VRAM).
2. **Roblox Native R15 Rigs (`roblox_native_rig`, 3 entries)** — **DO NOT** send to Tripo3D/Meshy. Roblox natively provides R15 avatar rigs via `Players:CreateHumanoidModelFromDescription()`. All Hub/Yard vendor NPCs and the SW-B Top Gifter Golden Statue use native Roblox R15 rigs (with native pedestal for `PROP_HUB_09`).
3. **Tripo3D / Meshy 3D `MeshPart` (`PROP_*`, 46 entries)** — Every unique architectural landmark, canopy market stall, Zone B wooden cart, Easter egg, arch, fence, pine tree, lamp, and modular prop is modeled once via the [8-View Studio Pipeline](file:///d:/RobloxGameDev/assets/00_specs/03_TRIPO_MESHY_8VIEW_PIPELINE.md), stored in `ServerStorage/AssetKit/<asset_id>`, and instanced via `PivotTo()`. **ZERO Roblox human/R15 characters** may appear inside ANY Tripo/Meshy model or `views_8dir*` image (`PROP_HUB_08_top3_podium_stall`, `PROP_HUB_13_egg_dev_bench`, all Hub stalls, and all Zone B carts MUST be modeled empty of avatars).

---

## 2. Native Roblox Parts (`NATIVE_*` — 30 Entries, NOT Modeled in Tripo/Meshy)

| `asset_id` | Zone | Shape | `size_studs [W,H,D]` | Color / Material | Count |
| :--- | :--- | :---: | :---: | :--- | :---: |
| `NATIVE_HUB_GRASS_DISC` | `lobby_hub` | Cylinder | `[128, 0.12, 128]` | `#7ED957` SmoothPlastic | 1 |
| `NATIVE_HUB_SPEED_RING` | `lobby_hub` | Cylinder | `[208, 2, 208]` | `#FFFDF7` SmoothPlastic | 1 |
| `NATIVE_HUB_CROSSWALK` | `lobby_hub` | Block | `[40, 0.03, 36]` | `#FFFDF7` SmoothPlastic | 4 |
| `NATIVE_HUB_CENTER_PLAZA` | `lobby_hub` | Block | `[40, 0.03, 40]` | `#FFFDF7` SmoothPlastic | 1 |
| `NATIVE_HUB_ALCOVE_PAD` | `lobby_hub` | Cylinder | `[35, 2, 35]` | `#7ED957` SmoothPlastic | 3 |
| `NATIVE_BOSS_BRIDGE_DECK` | `boss_arena` | Block | `[24, 2, 94]` | `#D97706` SmoothPlastic | 1 |
| `NATIVE_BOSS_ARENA_DECK` | `boss_arena` | Cylinder | `[192, 2, 192]` | `#F8FAFC` SmoothPlastic | 1 |
| `NATIVE_YARD_ZONEA_BASE` | `player_yard` | Block | `[128, 2, 72]` | `#7ED957` SmoothPlastic | 1 |
| `NATIVE_YARD_RED_CARPET` | `player_yard` | Block | `[40, 0.1, 128]` | `#FB7185` SmoothPlastic | 1 |
| `NATIVE_YARD_TERRACE_T1` | `player_yard` | Block | `[14, 1.6, 48]` | `#FFFDF7` SmoothPlastic | 2 |
| `NATIVE_YARD_TERRACE_T2` | `player_yard` | Block | `[14, 7.2, 48]` | `#FFFDF7` SmoothPlastic | 2 |
| `NATIVE_YARD_TERRACE_T3` | `player_yard` | Block | `[14, 14.4, 44]` | `#FDE68A` SmoothPlastic | 2 |
| `NATIVE_YARD_DIVIDER_BAND` | `player_yard` | Block | `[128, 2, 8]` | `#FACC15` SmoothPlastic | 1 |
| `NATIVE_YARD_ZONEB_SANDSTONE` | `player_yard` | Block | `[128, 2, 48]` | `#FEF9C3` SmoothPlastic | 1 |
| `NATIVE_YARD_APRON_PAD` | `player_yard` | Block | `[136, 2, 16]` | `#FFFDF7` SmoothPlastic | 1 |
| `NATIVE_YARD_SKY_ISLAND` | `player_yard` | Cylinder | `[28, 4, 28]` | `#FFFDF7` SmoothPlastic | 4 |
| `NATIVE_YARD_RAINBOW_BRIDGE` | `player_yard` | Block | `[8, 1, 6]` | `#38BDF8` Neon | 4 |
| `NATIVE_STEP_PAD_SM` | `lobby_hub` | Cylinder | `[6.8, 0.25, 6.8]` | `#38BDF8` Neon | 5 |
| `NATIVE_STEP_PAD_MD` | `player_yard` | Cylinder | `[8.8, 0.25, 8.8]` | `#FACC15` Neon | 13 |
| `NATIVE_STEP_PAD_LG` | `lobby_hub` | Cylinder | `[10.8, 0.25, 10.8]` | `#A855F7` Neon | 1 |
| `NATIVE_CASHOUT_LINE` | `player_yard` | Block | `[40, 0.12, 4]` | `#FACC15` Neon | 1 |
| `NATIVE_W1_TRACK_NECK` | `w1_xmas_track` | Block | `[136, 2, 88]` | `#F8FAFC` SmoothPlastic | 1 |
| `NATIVE_W1_TRACK_SHOULDER_1` | `w1_xmas_track` | Block | `[180, 2, 113]` | `#E0F2FE` SmoothPlastic | 1 |
| `NATIVE_W1_TRACK_SHOULDER_2` | `w1_xmas_track` | Block | `[220, 2, 113]` | `#E0F2FE` SmoothPlastic | 1 |
| `NATIVE_W1_TRACK_BELLY` | `w1_xmas_track` | Block | `[300, 2, 224]` | `#BAE6FD` SmoothPlastic | 1 |
| `NATIVE_W1_TRACK_ENDCAP` | `w1_xmas_track` | Block | `[300, 2, 128]` | `#BAE6FD` SmoothPlastic | 1 |
| `NATIVE_W1_RUNWAY_CARPET` | `w1_xmas_track` | Block | `[36, 0.08, 64]` | `#FB7185` SmoothPlastic | 1 |
| `NATIVE_W1_BOOST_SLOPE` | `w1_xmas_track` | Block | `[88, 1.2, 64]` | `#38BDF8` SmoothPlastic | 4 |
| `NATIVE_CLOUD_SEA_PLANE` | `lobby_hub` | Block | `[2400, 2, 2400]` | `#E0F2FE` SmoothPlastic | 1 |
| `NATIVE_W1_CLOUD_SEA_WALL` | `w1_xmas_track` | Block | `[4, 64, 64]` (var) | `#38BDF8` Invisible (`Transparency=1`) | 15 |

---

## 2.5 Roblox Native R15 Rigs (`roblox_native_rig` — 3 Entries, NOT Modeled in Tripo/Meshy)

| `asset_id` | Zone | `size_studs [W,H,D]` | Runtime Implementation | Count |
| :--- | :--- | :---: | :--- | :---: |
| `PROP_HUB_09_top_gifter_statue` | `lobby_hub` | `[6, 18, 6]` | Native `Part` plinth + `Players:CreateHumanoidModelFromDescription` scaled pure-gold R15 statue | 1 |
| `PROP_HUB_10_vendor_npc` | `lobby_hub` | `[2.4, 5.5, 1.4]` | Native Roblox R15 NPC rig (`cyber_neon`, `gold_vip`, `ginger_chef`, `classic_santa`) | 4 |
| `PROP_YARD_15_neutral_vendor_npc` | `player_yard` | `[2.4, 5.5, 1.4]` | Native Roblox R15 NPC rig (neutral Toy-Box Builder / Courier / Coach / Herald) | 7 |

---

## 3. Tripo3D / Meshy 3D MeshPart Assets (`PROP_*` — 46 Unique Models)

### 3.1 Lobby Hub (`PROP_HUB_*` — 11 Unique Props, Modeled Empty of Characters)

| `asset_id` | Description | `size_studs [W,H,D]` | Tri Budget | Collision | Priority | Count |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `PROP_HUB_01_candy_fountain` | **PILOT #1**: Central Candy Tiered Fountain | `[18, 12, 18]` | `6,500` | `Hull` | `P0` | 1 |
| `PROP_HUB_02_limited_chest_stall` | NW-A Purple-Gold Limited Vault Canopy Stall (Empty of NPC) | `[10, 12.4, 9]` | `5,500` | `Box` | `P0` | 1 |
| `PROP_HUB_03_lucky_wheel_stall` | NW-B 8-Sector Lucky Wheel Canopy Stall (Empty of NPC) | `[12, 12.4, 10]` | `6,000` | `Box` | `P0` | 1 |
| `PROP_HUB_04_passes_arcade_stall` | NE-A 5-Pass Open Display Canopy Stall (Empty of NPC) | `[14, 12.0, 10]` | `6,500` | `Box` | `P0` | 1 |
| `PROP_HUB_05_starter_49r_cart` | NE-B 49 R$ Red-Gold Umbrella Pushcart (Empty of NPC) | `[10, 10.8, 8]` | `4,500` | `Box` | `P0` | 1 |
| `PROP_HUB_06_party_cup_stall` | SE-A Party Gold Chalice Canopy Stall (Empty of NPC) | `[12, 12.4, 10]` | `5,500` | `Box` | `P0` | 1 |
| `PROP_HUB_07_campfire_hearth` | SE-B 5-Min Airdrop Low-Poly Campfire Hearth | `[10, 7.2, 10]` | `3,500` | `Hull` | `P1` | 1 |
| `PROP_HUB_08_top3_podium_stall` | SW-A Top-3 Honor Podium Canopy Stall (Empty of Avatars) | `[14, 12.4, 10]` | `5,500` | `Box` | `P0` | 1 |
| `PROP_HUB_11_egg_red_button` | NW Alcove Do-Not-Press Red Button Pedestal | `[12, 8, 12]` | `2,800` | `Hull` | `P1` | 1 |
| `PROP_HUB_12_egg_dj_yeti` | SE Alcove Sunglasses DJ Yeti Booth | `[16, 10, 12]` | `4,800` | `Hull` | `P1` | 1 |
| `PROP_HUB_13_egg_dev_bench` | SW Alcove Slacking Developer Bench (Empty of Avatars) | `[14, 6, 8]` | `2,600` | `Box` | `P1` | 1 |

### 3.2 NE Boss Bridge & Arena (`PROP_BOSS_*` — 4 Unique Props; `01/02/04` DEFERRED Phase 2)

| `asset_id` | Description | `size_studs [W,H,D]` | Tri Budget | Collision | Priority | Count | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `PROP_BOSS_01_countdown_arch` | NE Boss Bridge Entrance Countdown Arch | `[28, 22, 6]` | `5,200` | `Box` | `P0` | 1 | `DEFERRED (Phase 2)` |
| `PROP_BOSS_02_bridge_rail` | Modular Honey-Wood Bridge Railing Segment | `[2, 4, 16]` | `950` | `Box` | `P2` | 10 | `DEFERRED (Phase 2)` |
| `PROP_BOSS_03_candy_ice_dragon` | Candy Ice Dragon Boss (`Persistent`) | `[48, 80, 52]` | `18,000` | `Hull` | `P0` | 1 | `COMPLETE (Wave A)` |
| `PROP_BOSS_04_ice_crystal_cluster` | Arena Perimeter Faceted Ice Crystal | `[10, 14, 10]` | `1,200` | `Hull` | `P2` | 6 | `DEFERRED (Phase 2)` |

### 3.3 Canonical `Arm_0` Player Yard (`PROP_YARD_*` — 15 Unique Tripo/Meshy Props, 100% Universal Toy-Box Neutral)

| `asset_id` | Description | `size_studs [W,H,D]` | Tri Budget | Collision | Priority | Count |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `PROP_YARD_01_pet_pedestal` | Universal Low-Poly Pet Showcase Pedestal | `[5.6, 0.8, 5.6]` | `900` | `Box` | `P1` | 30 |
| `PROP_YARD_02_titan_altar_pedestal` | Left 45° Universal Dragon Titan Shrine | `[12, 4, 12]` | `3,800` | `Hull` | `P0` | 1 |
| `PROP_YARD_03_universal_wish_tree` | Right 45° Universal Golden Wish Tree | `[14, 18, 14]` | `4,200` | `Hull` | `P0` | 1 |
| `PROP_YARD_04_aurora_pillar` | Stage 2 Rear Gold Crown Aurora Pillar | `[6, 48, 6]` | `2,400` | `Box` | `P1` | 2 |
| `PROP_YARD_05_terrace_railing` | Zone A White-Gold Balustrade Railing | `[2, 4, 14]` | `1,100` | `Box` | `P2` | 4 |
| `PROP_YARD_06_divider_lamp_post` | Divider Band Stone-Gold Lantern Post | `[3.2, 7.2, 3.2]` | `1,400` | `Box` | `P1` | 2 |
| `PROP_YARD_07_divider_low_curb` | Divider Band Low Stone Curb (Zero Beam) | `[38, 3.2, 4]` | `1,100` | `Box` | `P2` | 2 |
| `PROP_YARD_08_cart_snowball_upgrade` | Zone B L-1 Snowball Upgrade Open Pushcart | `[8.4, 6.2, 6.4]` | `2,400` | `Box` | `P0` | 1 |
| `PROP_YARD_09_cart_49r_potions` | Zone B L-2 49 R$ & 2x Potions Mini Cart | `[8.8, 6.4, 6.8]` | `2,800` | `Box` | `P0` | 1 |
| `PROP_YARD_10_cart_bluegreen_crates` | Zone B L-3 Blue-Green Daily Crates Cart | `[8.4, 6.2, 6.4]` | `2,400` | `Box` | `P0` | 1 |
| `PROP_YARD_11_signpost_worlds` | Zone B L-4 4-World Switch & Codex Signpost | `[8.0, 6.4, 6.0]` | `2,100` | `Box` | `P1` | 1 |
| `PROP_YARD_12_cart_cashout_gold` | Zone B R-1 Universal Gold-Haul Pushcart | `[9.6, 6.2, 7.0]` | `2,800` | `Box` | `P0` | 1 |
| `PROP_YARD_13_cart_treadmill_train` | Zone B R-2 Fitness Treadmill & Boots Cart | `[8.4, 6.0, 6.4]` | `2,500` | `Box` | `P1` | 1 |
| `PROP_YARD_14_easel_vip_passes` | Zone B R-3 Open Royal Gold-Wood VIP Easel | `[8.4, 6.3, 6.4]` | `2,200` | `Box` | `P1` | 1 |
| `PROP_YARD_16_universal_star_start_arch` | 62m Universal Cream-Gold Star Start Arch (`CanCollide=false`) | `[108, 72, 12]` | `7,500` | `Box` | `P0` | 1 |

### 3.4 W1 Arctic Xmas Track (`PROP_W1_*` — 16 Unique Props)

| `asset_id` | Description | `size_studs [W,H,D]` | Tri Budget | Collision | Priority | Count |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `PROP_W1_01_candy_cane_mid_arch` | Mid-Track Candy Cane Arch (`CanCollide=false`) | `[76, 48, 10]` | `4,800` | `Box` | `P0` | 1 |
| `PROP_W1_02_fragile_ice_wall` | Staggered Breakable Ice Brick Wall (2 Mid + 3 Deep) | `[96, 28, 12]` | `3,200` | `Box` | `P0` | 5 |
| `PROP_W1_03_ferris_wheel` | Left End Landmark: Candy Ferris Wheel (`Sub-Mesh Split`) | `[140, 192, 48]` | `22,000` | `Hull` | `P0` | 1 |
| `PROP_W1_04_gingerbread_clock_tower` | Right End Landmark: Gingerbread Clock Tower (`Sub-Mesh Split`) | `[96, 200, 84]` | `24,000` | `Box` | `P0` | 1 |
| `PROP_W1_05_giant_sunglasses_duck` | Left Shoulder Giant Sunglasses Duck Egg | `[24, 24, 26]` | `4,200` | `Hull` | `P0` | 1 |
| `PROP_W1_06_chimney_cannon` | **PILOT #2**: Snow-Topped Brick Chimney Cannon | `[14, 18, 14]` | `5,500` | `Hull` | `P0` | 1 |
| `PROP_W1_07_next_world_portal` | Pre-Landmark Next World Teleport Gate | `[36, 36, 12]` | `4,800` | `Box` | `P0` | 1 |
| `PROP_W1_08_snow_toy_train` | End-Zone Snow Toy Train Engine & Cars | `[16, 14, 52]` | `5,200` | `Box` | `P1` | 1 |
| `PROP_W1_09_train_track_segment` | Modular Toy Train Track Segment | `[14, 1.5, 32]` | `900` | `Box` | `P2` | 6 |
| `PROP_W1_10_bounce_pad` | End-Zone Anti-Stuck Snow Bounce Pad | `[18, 3, 18]` | `1,400` | `Hull` | `P1` | 2 |
| `PROP_W1_11_snow_pine_sm` | Modular Snow-Capped Pine Tree (Small) | `[14, 22, 14]` | `1,600` | `Hull` | `P1` | 4 |
| `PROP_W1_12_snow_pine_lg` | Modular Snow-Capped Pine Tree (Large) | `[20, 34, 20]` | `2,100` | `Hull` | `P1` | 7 |
| `PROP_W1_13_candy_fence` | Modular Candy-Trim Track Perimeter Fence | `[20, 6, 3]` | `850` | `Box` | `P2` | 8 |
| `PROP_W1_14_candy_lamp_post` | Modular Candy-Stripe Trackside Lamp Post | `[4, 14, 4]` | `1,100` | `Box` | `P2` | 8 |
| `PROP_W1_15_dopamine_candy_marker` | Low-Poly Wrapped Candy Pickup | `[5, 5, 5]` | `650` | `Box` | `P2` | 8 |
| `PROP_W1_16_starter_pet_pedestal` | First-3s Runway Starter Pet Marker | `[6, 4, 6]` | `750` | `Box` | `P2` | 3 |

---

## 4. Phased Production Batch Summary (46 Tripo/Meshy Props Total; 43 Active + 3 Deferred)

- **Wave A (`P0` Lobby Hub, Start Arch & Dragon Boss — 9 assets, +1 W1 Pilot = 10/46 complete)**: `PROP_HUB_01` (Pilot #1), `PROP_HUB_02..06`, `PROP_HUB_08`, `PROP_YARD_16_universal_star_start_arch`, `PROP_BOSS_03_candy_ice_dragon`.
- **Wave B (Active Lobby & Yard Props — 18 assets)**: `PROP_HUB_07`, `PROP_HUB_11..13`, `PROP_YARD_01..14` (`PROP_HUB_09`, `PROP_HUB_10`, `PROP_YARD_15` are `roblox_native_rig` and excluded from Tripo/Meshy; `PROP_BOSS_01` is `DEFERRED (Phase 2)`).
- **Wave C (Active W1 Track Landmarks & Modular Kit — 16 assets; 1 Pilot done + 15)**: `PROP_W1_06` (Pilot #2), `PROP_W1_01..05`, `PROP_W1_07..16`.
- **Deferred (Phase 2 Boss Arena Polish — 3 assets)**: `PROP_BOSS_01_countdown_arch`, `PROP_BOSS_02_bridge_rail`, `PROP_BOSS_04_ice_crystal_cluster` (retained in `prop_catalog.json` for `lobby_placements.json` & `validate_layout.mjs` 1:1 parity).
