# Roll A Snowball For Pets! — Roblox Studio 1:1 Assets & 3D Modeling Pipeline (`V6.7`)

> **Scale Truth**: `1 meter = 4 studs` · **R15 Avatar**: `5.5 studs` tall × `2.0 studs` wide · **Canonical Arm**: `Arm_0` (North `-Z`), replicated 90° around `(0, 0, 0)`  
> **Source Design Bible**: [ROBLOX_REAL_MAP_DESIGN_BIBLE.md](file:///d:/RobloxGameDev/docs/ROBLOX_REAL_MAP_DESIGN_BIBLE.md) (`RBS-MAP-V6.6-BIBLE`)

This directory contains the complete, production-ready Roblox Studio 1:1 asset pipeline for **Lobby Hub + Player Yard (`Arm_0` canonical) + NE Boss Bridge & Arena + W1 Arctic Xmas Track**, structured into a clean 6-stage workflow from spatial specifications to Roblox Luau scene reconstruction.

---

## 6-Stage Folder Hierarchy

```text
assets/
├── README.md                                        # This overview & workflow guide
├── 00_specs/                                        # Stage 1: Engineering, scale, art & pipeline specs
│   ├── 00_MEETING_MINUTES_AND_PRODUCTION_ROADMAP.md # Final audit summary & phased Wave A/B/C roadmap
│   ├── 01_ROBLOX_REAL_SCALE_STANDARD.md             # V6.6 R15 real-scale stud dimensions & ergonomics
│   ├── 02_ROBLOX_IN_ENGINE_LOOKDEV_SPEC.md          # Modern Toy-Box / SmoothPlastic / 2D Stud LookDev spec
│   ├── 03_TRIPO_MESHY_8VIEW_PIPELINE.md             # 8-view studio sheet, Tripo/Meshy & Blender/Studio norms
│   └── 04_ROBLOX_1TO1_RECONSTRUCTION_SPEC.md        # AssetKit, PivotTo & StreamingEnabled reconstruction spec
│
├── 01_scene_renders/                                # Stage 2: R15-proportioned Roblox Studio scene renders
│   ├── lobby/
│   │   ├── 01_lobby_hub_roblox_pov.png              # South->North 3rd-person R15 chase-cam Hub POV
│   │   └── 02_lobby_aerial_true_scale.png           # 45-deg aerial true-scale Hub + Boss + Yard overview
│   └── w1_xmas_track/
│       ├── 01_w1_start_gate_roblox_pov.png          # Spawn (186st) POV through Zone B & 88st Start Arch
│       ├── 02_w1_track_endzone_roblox_pov.png       # W1 track push-POV: snowball, duck, cannon, end landmarks
│       ├── 03_w1_full_track_aerial_true_scale.png   # Full W1 track aerial overview (248..912 studs)
│       └── 04_w1_initial_rolling_runway_pov.png     # Initial rolling starter snowball POV past Start Arch
│
├── 02_prop_catalog/                                 # Stage 3: Deduplicated Native Parts vs 3D MeshParts
│   ├── PROP_BREAKDOWN_LOBBY_W1.md                   # Human-readable prop breakdown & priority schedule
│   └── prop_catalog.json                            # Machine-readable catalog (IDs, sizes, tri budgets, tags)
│
├── 03_props/                                        # Stage 4: Per-prop Tripo/Meshy 8-view modeling packs
│   ├── lobby_hub/
│   │   └── PROP_HUB_01_candy_fountain/              # Pilot #1: Central Candy Tiered Fountain (18x12x18 studs)
│   │       ├── spec.md                              # Exact dimensions, materials, colors, pivot & tri budget
│   │       ├── concept_r15_scale.png                # Prop beside 5.5-stud R15 avatar for scale check
│   │       ├── views_8dir_sheet.png                 # Clean 4x2 grid (000..315 deg), #FFFFFF flat shadowless
│   │       ├── views_8dir/                          # Sliced 1:1 views for Tripo3D / Meshy Multi-View
│   │       │   ├── 000_front.png
│   │       │   ├── 045_front_right.png
│   │       │   ├── 090_right.png
│   │       │   ├── 135_back_right.png
│   │       │   ├── 180_back.png
│   │       │   ├── 225_back_left.png
│   │       │   ├── 270_left.png
│   │       │   └── 315_front_left.png
│   │       └── model/
│   │           └── README.txt                       # Tripo/Meshy export & Roblox MeshPart import instructions
│   ├── boss_arena/                                  # PROP_BOSS_03 complete; PROP_BOSS_01/02/04 DEFERRED (Phase 2)
│   ├── lobby_yard/                                  # Universal Yard props (PROP_YARD_01..14, 16)
│   └── w1_xmas_track/
│       └── PROP_W1_06_chimney_cannon/               # Pilot #2: Snow-Topped Chimney Cannon (14x18x14 studs)
│           ├── spec.md
│           ├── concept_r15_scale.png
│           ├── views_8dir_sheet.png
│           ├── views_8dir/{000..315}.png
│           └── model/README.txt
│
└── 04_scene_layout/                                 # Stage 5 & 6: 1:1 Layout Manifests & Studio Luau Tooling
    ├── scale_calibration.json                       # Canonical stud metrics & V6.6 spatial invariants
    ├── lobby_placements.json                        # Hub + Boss Bridge/Arena + Arm_0 Yard + 4-arm pivots
    ├── w1_xmas_placements.json                      # Canonical Arm_0 W1 Arctic Track placements
    ├── SceneReconstructor.luau                      # --!strict Roblox Studio 1:1 builder & AssetKit loader
    └── validate_layout.mjs                          # Node.js referential & spatial redline validator
```

---

## Core Engineering & Art Principles

1. **3-Way Asset Split (`30` Native Parts + `3` Roblox Native R15 Rigs + `46` Tripo/Meshy 3D MeshParts = `79`)**:
   - **Native Roblox `Part` / `WedgePart` / `Cylinder`** (`NATIVE_*`, 30 entries): Large floors, circular hub & speed ring, 40-stud red carpets, Zone A terraces, Divider band, Zone B sandstone ground, sloped W1 snow track slabs, NE bridge deck, Cloud Sea plane, 15 continuous invisible `NATIVE_W1_CLOUD_SEA_WALL` barriers, and glowing `Neon` `STEP` trigger pads are built natively in Roblox Studio using `SmoothPlastic` + a single tiled `256×256` 2D Stud `MaterialVariant` (zero 3D stud meshes!).
   - **Roblox Native R15 Rigs** (`roblox_native_rig`, 3 entries): `PROP_HUB_09_top_gifter_statue`, `PROP_HUB_10_vendor_npc`, and `PROP_YARD_15_neutral_vendor_npc` use Roblox's native R15 rig (`Players:CreateHumanoidModelFromDescription()`) — **NEVER** modeled in Tripo/Meshy.
   - **Tripo3D / Meshy AI `MeshPart`** (`PROP_*`, 46 entries = 43 active + 3 `DEFERRED (Phase 2)` Boss Arena props `PROP_BOSS_01/02/04`): Unique architectural landmarks, empty open canopy stalls, Zone B wooden pushcarts, Easter eggs, arches, railings, trees, lamps, and toys are generated as clean Low-Poly Faceted `SmoothPlastic` 3D meshes from 8-direction studio sheets (**strictly ZERO Roblox human/R15 avatars** inside any 8-view sheet or stall/podium/bench model).
2. **Canonical Orientation & Pivot**:
   - Every 3D asset faces **`-Z` (Front)**, with **`+Y` Up** and **`+X` Right**.
   - Every asset pivot is **`bottom_center`** (`(0, minY, 0)`), matching `size_studs: [W, H, D]` in `prop_catalog.json`.
3. **V6.6 Hard Spatial Redlines**:
   - Zero roofs/ceilings above pets in Zone A (`fwd = 104..176 studs`) and no overhead beam across the Divider Band (`176..184 studs`).
   - Zone B spawn at `(0, 0, -186) studs` facing North (`-Z`); zero triggers inside `|lat| < 20 studs` red carpet corridor; all Zone B carts `<= 6.4 studs` tall.
   - `62m (248 studs)` Universal Cream-Gold Star Start Arch has `88 studs` clear inner width and `CanCollide = false`.
   - NE Boss Bridge (`24 studs` wide) maintains `>= 16 studs` clearance from Arm 0/1 Yard corners and Stage 3 Sky Islands.
4. **Validation**:
   ```powershell
   node assets/04_scene_layout/validate_layout.mjs
   ```
   Verifies 100% `asset_id` referential integrity, `size_studs` consistency, and V6.6 spatial invariants across `prop_catalog.json`, `lobby_placements.json`, and `w1_xmas_placements.json`.
