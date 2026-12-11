# Roblox Real-Scale Standard & Ergonomic Audit (`RBS-SCALE-V6.7`)

> **Project**: *Roll A Snowball For Pets!* (`d:\RobloxGameDev`)  
> **Source Authority**: [ROBLOX_REAL_MAP_DESIGN_BIBLE.md](file:///d:/RobloxGameDev/docs/ROBLOX_REAL_MAP_DESIGN_BIBLE.md) (V6.6 Approved + V6.7 W1 Launch Overhaul)  
> **Base Conversion**: `1 meter (m) = 4.0 studs` (`0.25 m / stud`)  
> **Coordinate System**: Roblox Right-Handed Y-Up Studs — Origin `(0, 0, 0)` at Central Hub Fountain center; Canonical `Arm_0` = North (`-Z`), Right = `+X`, Up = `+Y` (`y = 0` is primary walkable deck surface).

---

## 1. Roblox R15 Human Scale & Gameplay Envelope

Every architectural prop, clearance, counter height, and camera corridor is audited against real Roblox Studio R15 human proportions rather than miniature diorama aesthetics:

| Reference Metric | Real Roblox Value | Metric Equivalent | Architectural / Gameplay Implication |
| :--- | :---: | :---: | :--- |
| **R15 Avatar Height** | **`5.5 studs`** | `1.375 m` | Waist/hip at `~2.6–2.8 studs`, chest/counter reach at `3.2–3.6 studs`, overhead `BillboardGui` / nametag zone spans `6.0–8.5 studs` above ground. |
| **R15 Shoulder Width** | **`2.0 studs`** | `0.50 m` | Minimum comfortable single-file doorway `>= 6 studs`; two-way market lane `>= 14 studs`; Hub cardinal avenues `40 studs` (`20×` R15 width). |
| **Base WalkSpeed / Roll Envelope** | **`16.0 st/s` walk · `32→52 st/s` roll (`78 st/s` cap)** | `4.0 m/s` walk · `8→13 m/s` roll | Spawn `(0, 0, -186)` to Start Arch (`-248`) = `3.88 s`; rolling speed locks single-pass W1 dive to `16–22 s`. |
| **Speed Ring (`1.35×`)** | **`21.6 studs/s`** | `5.4 m/s` | Crosses adjacent arms (`~120 studs` along `r = 84` arc) in `5.5 s`, fulfilling the `4–6 s` cross-visit target. |
| **3rd-Person Camera** | **`14–22 studs` behind, `FOV 70°` (+ ball-scaled lift)** | `3.5–5.5 m` | Requires high canopy undersides (`>= 9.6 studs`), open-sky Zone A & Zone B (`<= 6.4 studs`), plus dynamic pitch/distance lift as snowball grows. |
| **Starter Snowball** | **`Ø 4.8 studs`** | `1.2 m` | Rolls easily past `34m (136 studs)` track neck and `22m (88 studs)` Start Arch; dwarfs `1.2m` starter candies cleanly. |
| **Mid-Game Snowball** | **`Ø 12–24 studs`** | `3.0–6.0 m` | Breaks `W1_FW_MID` (`fwd = 472 studs`, threshold `12 studs`) and `W1_FW_DEEP` (`fwd = 680 studs`, threshold `24 studs`); easily clears `88-stud` Start Arch. |
| **Endgame Giant Snowball** | **`Ø 32.0–40.0 studs` (hard cap)** | `8.0–10.0 m` | Captures W1 Frost Dragon (`32 studs`) and caps at `40.0 studs`, staying strictly below `48-stud` Mid-Arch height and `56-stud` Start Arch crown. |
| **Total Map Span** | **`~1,824 studs`** | `456 m` | Spans `-912` (`Arm_0` North W1 tip) to `+912` (`Arm_2` South W4 tip), `StreamingMinRadius = 160`, `StreamingTargetRadius = 768`. |

---

## 2. Ergonomic Audits & Clearance Lock

### 2.1 Hub Market Stalls (`r = 28..64 studs`)
- **Counter Surface Height**: **`3.2–3.6 studs`** (`0.8–0.9 m`) — true waist/lower-chest height for a `5.5-stud` R15 avatar standing behind or browsing in front of the stall.
- **Overflow 3D Merchandise**: Stacked crates, chests, potion bottles, and trophies reach **`6.4–7.5 studs`** (`1.6–1.875 m`), clearly visible above the counter from the `14–22 stud` 3rd-person camera without cluttering eye level.
- **Canopy Underside Clearance**: **`>= 9.6 studs`** (`2.4 m`) on all 4-post striped canopies (`PROP_HUB_02`, `03`, `04`, `06`, `08`), ensuring a `5.5-stud` R15 avatar + `~2.5-stud` overhead nametag (`8.0 studs` total) plus jump margin never clips into the fabric valance. Total stall roof peak capped at **`12.0–12.4 studs`** (`<= 3.2 m / 12.8 studs` Bible cap).
- **4-Post Slim Footprint**: Corner posts `0.8 × 0.8 studs` with **zero back walls**, keeping cross-hub sightlines unobstructed.
- **Exception (`SW-B` Top Gifter Statue & Native R15 Rigs)**: `PROP_HUB_09_top_gifter_statue` is an open-air canopy-free golden R15 monument (`[6, 18, 6]` studs = `1.5m × 4.5m × 1.5m`) positioned off-axis at `(-46, 0, +28)` (`>= 26 studs` from the `40-stud` cardinal walkways). Because Roblox provides native R15 character rigs, `PROP_HUB_09_top_gifter_statue`, `PROP_HUB_10_vendor_npc`, and `PROP_YARD_15_neutral_vendor_npc` use `build_type = "roblox_native_rig"` (`Players:CreateHumanoidModelFromDescription` + native pedestal for `PROP_HUB_09`) rather than Tripo/Meshy `.glb` models. Likewise, `PROP_HUB_08_top3_podium_stall`, `PROP_HUB_13_egg_dev_bench`, and all stalls/carts MUST be modeled **EMPTY of Roblox characters/avatars**.

### 2.2 Zone A Open-Air Terraces & Sky Islands (`fwd = 104..176 studs`)
- **Zero Ceiling Redline**: `0` roofs, `0` upper balconies, `0` overhead arches above any pet pedestal or the `40-stud` (`10 m`) center red carpet.
- **Stage 2 Stepped Terraces** (`fwd = 106..154 studs`, Tier 3 starts at `110` studs for Boss Bridge chamfer):
  - **Tier 1** (`|lat| = 22..36`): `14 studs` tread width × `48 studs` long, elevation `y = +1.6 studs` (`+0.4 m`).
  - **Tier 2** (`|lat| = 36..50`): `14 studs` tread width × `48 studs` long, elevation `y = +7.2 studs` (`+1.8 m`).
  - **Tier 3** (`|lat| = 50..64`): `14 studs` tread width × `44 studs` long, elevation `y = +14.4 studs` (`+3.6 m`).
  - **Aurora Background Pillars**: Placed strictly outside Tier 3 at `[±68, 0, -148]` (`48 studs` tall), serving as perimeter backdrop without overhanging any pet slot.
- **Stage 3 Sky Island Chains**:
  - `Island_L1 / R1` (`[±84, 15.2, -146]`, top `y = +19.2 studs`, `Ø 28 studs`), connected only to own Tier 3 via `Bridge_1` (`8 × 1 × 6 studs`).
  - `Island_L2 / R2` (`[±84, 20.8, -180]`, top `y = +24.8 studs`, `Ø 28 studs`), connected only to `Island_1` via `Bridge_2` (`8 × 1 × 6 studs`).
- **Welcome Shrines (`fwd = 166 studs` / `41.5 m`)**: Left `45°` Titan Altar `(-46, 0, -166)` and Right `45°` Universal Golden Wish Tree `(+46, 0, -166)` lock cleanly in front of the Divider Band.

### 2.3 Divider Band (`fwd = 176..184 studs`) & Zone B Forecourt (`fwd = 184..232 studs`)
- **Divider Band**: Dual-tone cream/gold stone strip (`128 × 2 × 8 studs` at `[0, -2, -180]`), flanked by two `7.2-stud` (`1.8 m`) stone-gold lantern posts at `[±22.4, 0, -180]` and `3.2-stud` (`0.8 m`) low curbs outside the carpet. **Zero overhead beams** span the `40-stud` carpet.
- **Zone B Open-Top Carts**: All 7 stalls (`L-1..L-4`, `R-1..R-3`) are **100% roofless wooden carts/easels** strictly **`<= 6.4 studs`** (`1.6 m`) tall (`6.0–6.4 studs`), counter beds at `3.2–3.5 studs` with overflow 3D icons (`<= 6.4 studs`), ensuring clear sightlines from Spawn `(0, 0, -186)` straight through the `62m` Start Arch into the `3s` dopamine runway.
- **Zero-Trigger Red Carpet Buffer**: Spawn at `[0, 0, -186]` faces North (`-Z`). All 7 carts sit in `|lat| ∈ [37.4, 51.4]` (strictly inside `[26, 62]`); all 7 exterior neon `STEP` pads sit in `|lat| ∈ [26.4, 41.6]`, keeping `|lat| < 20 studs` (`10 m` carpet) 100% trigger-free (`26.71 studs` minimum Euclidean clearance from Spawn to nearest `L-1` pad edge).

### 2.4 Apron & Universal Start Arch (`fwd = 232..272 studs`)
- **Directional Hysteresis**:
  - `59.0 m (236 studs)`: `rollToWalkCashoutForward` — auto pet-cashout & return-to-walk line (`9.6 studs` clear ahead of `L-4` at `226.4`).
  - `62.0 m (248 studs)`: **Universal Cream-Gold Star Start Arch** (`PROP_YARD_16_universal_star_start_arch`, `[108, 72, 12]` studs). Inner clear opening = **`88 studs`** (`x ∈ [-44, +44]`), arch inner crown height `~56 studs` (`> 52-stud` giant snowball), **`can_collide = false`** on all visual geometry so snowballs never jam.
  - `65.0 m (260 studs)`: `walkToRollForward` — auto-switch into rolling state.
  - `68.0 m (272 studs)`: `noSpawnMinForward` — candy/pet spawn safety buffer.

### 2.5 NE Boss Bridge & Arena (`45°` NE Quadrant)
- **Bridge Span**: Along `45°` NE axis (`x = +r/√2, z = -r/√2`) from `r = 104` to `r = 198.16` studs (`94-stud` deck length, `24 studs` = `6.0 m` deck width, center `[+106.83, -2, -106.83]`).
- **Yard Corner Clearance Proof**:
  - Nearest unchamfered Arm_0 Zone A corner `(64, -104)` to `45°` centerline `x + z = 0`: `|64 - 104| / √2 = 28.28 studs`; minus `12 studs` bridge half-width = **`16.28 studs`** (`4.071 m`, exceeds `>= 16 studs` redline). With Tier 3 setback at `fwd = 110` (`(64, -110)`), clearance increases to **`20.53 studs`** (`5.13 m`).
  - Nearest Stage 3 Sky Island `Island_R1` (`(+84, -146)`, `R = 14`): Euclidean distance to bridge edge is **`17.84 studs`** (`4.46 m`), and `Island_R2` (`(+84, -180)`, `R = 14`) to Arena (`(+208, -208)`, `R = 96`) is **`17.12 studs`** (`4.28 m`).
- **Boss Arena**: Centered at `[+208, 0, -208]`, radius **`96 studs`** (`Ø 192 studs` / `48 m`).
- **Candy Ice Dragon Boss (`PROP_BOSS_03_candy_ice_dragon`)**: **`[48, 80, 52]` studs** (`80 studs` = `20 m` tall, right in the `72–88 studs` lock), leaving `96 - 26 = 70 studs` (`17.5 m`) clear battle ring around the dragon.

### 2.6 W1 Arctic Xmas Track (`fwd = 248..912 studs` — V6.7 Downhill & Anti-Stuck Overhaul)
- **Slimmed Racquet Width & `-20 stud` Downhill Profile**:
  - Neck (`248..336`, `y = 0`, `#F8FAFC`): `136 studs` wide (`±68`), hosting the **`3s` Dopamine Runway** (`272..336`: narrowed `x = ±2..±5` candy stream guaranteed inside `8.4st` starter magnet + 3 starter wild pet pedestals). Flush with widened `136-stud` `YARD_ARM0_APRON_PAD`.
  - Shoulders (`336..560`, `-5.102°` slope from `y = 0` to `y = -20`, `#E0F2FE`): slimmed `180` (`336..448`) -> `220` (`448..560`).
  - Aurora Ice Valley Belly (`560..784`, `y = -20`, `#BAE6FD`): slimmed **`300 studs`** (`75 m`) wide (eliminating empty dead space and cliff notches), with `180°` South-facing Return Express Lanes on `x = ±104`.
  - Landmark Terrace (`784..912`, `y = -20`, `#BAE6FD`): flush **`300 studs`** wide, sealed at `fwd = 826` (`z = -826`) by `W1_WALL_END_SEAL` behind the train track.
  - **100% Continuous `CloudSeaWall` Perimeter**: `15` invisible `NATIVE_W1_CLOUD_SEA_WALL` barriers (including `45°` angled corner deflectors at `347/458/580`) wrap all track edges; all 8 candy street lamps (`x = ±63/±104/±144`) and 6 train track beds (`can_collide = false`) are collision-safe.
- **True-Blockade Fragile Ice Walls**:
  - `W1_FW_MID_L/R` (`fwd = 472`, `x = ±50`, `2× [96, 28, 12]`, threshold **`12 studs`**): **87.3% blockade** across the `220st` throat.
  - `W1_FW_DEEP_L/C/R` (`fwd = 680`, `x = -100/0/+100`, `3× [96, 28, 12]`, threshold **`24 studs`**): **96.0% full-width blockade** across the `300st` valley.
- **Candy Cane Mid-Arch (`fwd = 544`, `x = 0`, `y = -18.57`)**: `[76, 48, 10]` studs, `can_collide = false` (`JingleBoostArch`).
- **W1 Easter Eggs**:
  - **Left**: Giant Sunglasses Duck (`[-64, -4.29, -384]`, `[24, 24, 26]` studs).
  - **Right**: Brick Chimney Cannon (`[+76, -14.64, -500]`, `[14, 18, 14]` studs, clear past Mid Wall) — fires players on a high rainbow arc (`500 -> 736 studs`) clearing `W1_FW_DEEP` (`680`).
- **Pre-Positioned Next-World Portal (`fwd = 792`, `x = 0`, `y = -20`)**: `[36, 36, 12]` studs, flanked at `(±78, -20, -786)` by two South-facing `"FLY HOME!"` return bounce pads (`can_collide = false`).
- **End Landmarks (`818..912 studs`, `y = -20`)**:
  - **Snow Toy Train + Track** (`fwd = 818`, `x = -80..+80`): centered non-colliding patrolling train dropping golden candies ahead of the `z = -826` barrier.
  - **Left Candy Ferris Wheel** (`[-78, -20, -882]`): `[140, 192, 48]` studs (`48 m` tall, `Persistent`).
  - **Right Gingerbread Clock Tower** (`[+98, -20, -870]`): `[96, 200, 84]` studs (`50 m` tall, `Persistent`).

---

## 3. 4-Arm 90° Replication Pivot Contract

All 4 player arms share identical canonical `Arm_0` (`North / -Z`) local coordinates and replicate via `Model:PivotTo(CFrame.Angles(0, math.rad(yawDeg), 0))` around World Origin `(0, 0, 0)`:

| Arm ID | World Theme | Cardinal Axis | `yawDeg` (`rotation_deg[1]`) | Local `(fwd, lat)` -> World `(X, Z)` |
| :--- | :--- | :--- | :---: | :--- |
| **`Arm_0`** | **W1** Arctic Xmas (Canonical) | North (`-Z`) | `0°` | `X = +lat`, `Z = -fwd` |
| **`Arm_1`** | **W2** Tropical Beach | East (`+X`) | `-90°` | `X = +fwd`, `Z = +lat` |
| **`Arm_2`** | **W4** Festive New Year | South (`+Z`) | `180°` | `X = -lat`, `Z = +fwd` |
| **`Arm_3`** | **W3** Pastel Cyber | West (`-X`) | `+90°` | `X = -fwd`, `Z = -lat` |

---

## 4. Canonical Asset ID & Immutable `size_studs` Registry (79 Entries)

Every `asset_id` in [prop_catalog.json](file:///d:/RobloxGameDev/assets/02_prop_catalog/prop_catalog.json) maps 1:1 with [lobby_placements.json](file:///d:/RobloxGameDev/assets/04_scene_layout/lobby_placements.json) and [w1_xmas_placements.json](file:///d:/RobloxGameDev/assets/04_scene_layout/w1_xmas_placements.json) using `pivot = "bottom_center"` and `front_axis = "-Z"`. Floor/deck `native_part` slabs are anchored at `y = y_top - size_studs[1]` so props standing at `y = y_top` exhibit **zero 3D AABB overlap**.

### 4.1 Native Roblox Parts (`NATIVE_*`, 30 IDs)

| `asset_id` | `size_studs [W, H, D]` | `shape` | `material` | Role |
| :--- | :---: | :---: | :--- | :--- |
| `NATIVE_HUB_GRASS_DISC` | `[128, 0.12, 128]` | Cylinder | SmoothPlastic (`Stud2D`) | Hub grass plaza (`r = 0..64`) |
| `NATIVE_HUB_SPEED_RING` | `[208, 2, 208]` | Cylinder | SmoothPlastic | Outer `1.35×` Speed Ring (`r = 64..104`) |
| `NATIVE_HUB_CROSSWALK` | `[40, 0.03, 36]` | Block | SmoothPlastic | 4 cardinal Hub crosswalk strips (`r = 28..64`) |
| `NATIVE_HUB_CENTER_PLAZA` | `[40, 0.03, 40]` | Block | SmoothPlastic | Central fountain plaza pad |
| `NATIVE_HUB_ALCOVE_PAD` | `[35, 2, 35]` | Cylinder | SmoothPlastic (`Stud2D`) | 3 diagonal Easter Egg alcove pads (`r = 121.6`) |
| `NATIVE_BOSS_BRIDGE_DECK` | `[24, 2, 94]` | Block | WoodPlanks | NE `45°` Boss Bridge deck (`r = 104..198`) |
| `NATIVE_BOSS_ARENA_DECK` | `[192, 2, 192]` | Cylinder | SmoothPlastic | NE Boss Arena circular deck (`R = 96`) |
| `NATIVE_YARD_ZONEA_BASE` | `[128, 2, 72]` | Block | SmoothPlastic (`Stud2D`) | Yard Zone A grass base (`fwd = 104..176`) |
| `NATIVE_YARD_RED_CARPET` | `[40, 0.1, 128]` | Block | SmoothPlastic (`Stud2D`) | Yard center `10m` coral red carpet |
| `NATIVE_YARD_TERRACE_T1` | `[14, 1.6, 48]` | Block | SmoothPlastic | Stage 2 Tier 1 open terrace (`+1.6st`) |
| `NATIVE_YARD_TERRACE_T2` | `[14, 7.2, 48]` | Block | SmoothPlastic | Stage 2 Tier 2 open terrace (`+7.2st`) |
| `NATIVE_YARD_TERRACE_T3` | `[14, 14.4, 44]` | Block | SmoothPlastic | Stage 2 Tier 3 open terrace (`+14.4st`) |
| `NATIVE_YARD_DIVIDER_BAND` | `[128, 2, 8]` | Block | SmoothPlastic | Zone A/B Divider stone band (`fwd = 176..184`) |
| `NATIVE_YARD_ZONEB_SANDSTONE` | `[128, 2, 48]` | Block | SmoothPlastic (`Stud2D`) | Zone B warm sandstone deck (`fwd = 184..232`) |
| `NATIVE_YARD_APRON_PAD` | `[136, 2, 16]` | Block | SmoothPlastic | Transition apron (`fwd = 232..248`, flush with W1 neck) |
| `NATIVE_YARD_SKY_ISLAND` | `[28, 4, 28]` | Cylinder | SmoothPlastic | Stage 3 floating cloud island (`R = 14`) |
| `NATIVE_YARD_RAINBOW_BRIDGE` | `[8, 1, 6]` | Block | SmoothPlastic | Stage 3 short rainbow connector bridge |
| `NATIVE_STEP_PAD_SM` | `[6.8, 0.25, 6.8]` | Cylinder | Neon | Small `STEP` circle (`NE-A` 5-Pass pads) |
| `NATIVE_STEP_PAD_MD` | `[8.8, 0.25, 8.8]` | Cylinder | Neon | Standard `STEP` circle (Hub & Zone B carts) |
| `NATIVE_STEP_PAD_LG` | `[10.8, 0.25, 10.8]` | Cylinder | Neon | Large `STEP` circle (`R-1` Gold Sell pad) |
| `NATIVE_CASHOUT_LINE` | `[40, 0.12, 4]` | Block | Neon | `59m (236st)` Cashout hysteresis trigger strip |
| `NATIVE_W1_TRACK_NECK` | `[136, 2, 88]` | Block | SmoothPlastic (`Stud2D`) | W1 Neck floor (`fwd = 248..336`, `y = 0`) |
| `NATIVE_W1_TRACK_SHOULDER_1` | `[180, 2, 113]` | Block | SmoothPlastic (`Stud2D`) | W1 Shoulder 1 `-5.102°` downhill (`fwd = 336..448`) |
| `NATIVE_W1_TRACK_SHOULDER_2` | `[220, 2, 113]` | Block | SmoothPlastic (`Stud2D`) | W1 Shoulder 2 `-5.102°` downhill (`fwd = 448..560`) |
| `NATIVE_W1_TRACK_BELLY` | `[300, 2, 224]` | Block | SmoothPlastic (`Stud2D`) | W1 Aurora Ice Valley floor (`fwd = 560..784`, `y = -20`) |
| `NATIVE_W1_TRACK_ENDCAP` | `[300, 2, 128]` | Block | SmoothPlastic (`Stud2D`) | W1 Endcap floor (`fwd = 784..912`, `y = -20`) |
| `NATIVE_W1_RUNWAY_CARPET` | `[36, 0.08, 64]` | Block | SmoothPlastic | W1 `3s` dopamine runway guide (`272..336`) |
| `NATIVE_W1_BOOST_SLOPE` | `[88, 1.2, 64]` | Block | Neon | W1 `1.5×` snow speed boost / return express zone |
| `NATIVE_CLOUD_SEA_PLANE` | `[2400, 2, 2400]` | Block | SmoothPlastic | Distant Cloud Sea visual boundary (`y = -18`) |
| `NATIVE_W1_CLOUD_SEA_WALL` | `[4, 64, 64]` (var) | Block | SmoothPlastic | Continuous invisible W1 `CloudSeaWall` perimeter |

### 4.2 Native Roblox R15 Rigs (`roblox_native_rig`, 3 IDs)

> **Policy**: Roblox characters, vendor NPCs, and the golden Top Gifter statue are NEVER modeled in Tripo/Meshy `.glb` files. They use native Roblox R15 rigs driven by `Players:CreateHumanoidModelFromDescription` at runtime (plus a native pedestal base for `PROP_HUB_09`).

- `PROP_HUB_09_top_gifter_statue [6, 18, 6]` (`roblox_native_rig` — 18-stud golden R15 statue on pedestal)
- `PROP_HUB_10_vendor_npc [2.4, 5.5, 1.4]` (`roblox_native_rig` — Hub waving R15 vendor rig)
- `PROP_YARD_15_neutral_vendor_npc [2.4, 5.5, 1.4]` (`roblox_native_rig` — Zone B neutral Toy-Box R15 vendor rig)

### 4.3 Tripo / Meshy 3D Assets (`mesh_tripo_meshy`, 46 IDs)

> **Character-Free Rule**: All 46 Tripo/Meshy assets — explicitly including `PROP_HUB_08_top3_podium_stall` (empty #1/#2/#3 tiers), `PROP_HUB_13_egg_dev_bench` (empty bench), all Hub market stalls, and all Zone B carts — MUST be modeled completely empty of Roblox characters/avatars.

- **Hub (`PROP_HUB_*`, 11)**: `PROP_HUB_01_candy_fountain [18, 12, 18]` (**Pilot 1**), `PROP_HUB_02_limited_chest_stall [10, 12.4, 9]`, `PROP_HUB_03_lucky_wheel_stall [12, 12.4, 10]`, `PROP_HUB_04_passes_arcade_stall [14, 12.0, 10]`, `PROP_HUB_05_starter_49r_cart [10, 10.8, 8]`, `PROP_HUB_06_party_cup_stall [12, 12.4, 10]`, `PROP_HUB_07_campfire_hearth [10, 7.2, 10]`, `PROP_HUB_08_top3_podium_stall [14, 12.4, 10]` (empty podium), `PROP_HUB_11_egg_red_button [12, 8, 12]`, `PROP_HUB_12_egg_dj_yeti [16, 10, 12]`, `PROP_HUB_13_egg_dev_bench [14, 6, 8]` (empty bench).
- **Boss (`PROP_BOSS_*`, 4)**: `PROP_BOSS_01_countdown_arch [28, 22, 6]`, `PROP_BOSS_02_bridge_rail [2, 4, 16]`, `PROP_BOSS_03_candy_ice_dragon [48, 80, 52]`, `PROP_BOSS_04_ice_crystal_cluster [10, 14, 10]`.
- **Yard (`PROP_YARD_*`, 15)**: `PROP_YARD_01_pet_pedestal [5.6, 0.8, 5.6]`, `PROP_YARD_02_titan_altar_pedestal [12, 4, 12]`, `PROP_YARD_03_universal_wish_tree [14, 18, 14]`, `PROP_YARD_04_aurora_pillar [6, 48, 6]`, `PROP_YARD_05_terrace_railing [2, 4, 14]`, `PROP_YARD_06_divider_lamp_post [3.2, 7.2, 3.2]`, `PROP_YARD_07_divider_low_curb [38, 3.2, 4]`, `PROP_YARD_08_cart_snowball_upgrade [8.4, 6.2, 6.4]`, `PROP_YARD_09_cart_49r_potions [8.8, 6.4, 6.8]`, `PROP_YARD_10_cart_bluegreen_crates [8.4, 6.2, 6.4]`, `PROP_YARD_11_signpost_worlds [8.0, 6.4, 6.0]`, `PROP_YARD_12_cart_cashout_gold [9.6, 6.2, 7.0]`, `PROP_YARD_13_cart_treadmill_train [8.4, 6.0, 6.4]`, `PROP_YARD_14_easel_vip_passes [8.4, 6.3, 6.4]`, `PROP_YARD_16_universal_star_start_arch [108, 72, 12]`.
- **W1 Track (`PROP_W1_*`, 16)**: `PROP_W1_01_candy_cane_mid_arch [76, 48, 10]`, `PROP_W1_02_fragile_ice_wall [96, 28, 12]`, `PROP_W1_03_ferris_wheel [140, 192, 48]`, `PROP_W1_04_gingerbread_clock_tower [96, 200, 84]`, `PROP_W1_05_giant_sunglasses_duck [24, 24, 26]`, `PROP_W1_06_chimney_cannon [14, 18, 14]` (**Pilot 2**), `PROP_W1_07_next_world_portal [36, 36, 12]`, `PROP_W1_08_snow_toy_train [16, 14, 52]`, `PROP_W1_09_train_track_segment [14, 1.5, 32]`, `PROP_W1_10_bounce_pad [18, 3, 18]`, `PROP_W1_11_snow_pine_sm [14, 22, 14]`, `PROP_W1_12_snow_pine_lg [20, 34, 20]`, `PROP_W1_13_candy_fence [20, 6, 3]`, `PROP_W1_14_candy_lamp_post [4, 14, 4]`, `PROP_W1_15_dopamine_candy_marker [5, 5, 5]`, `PROP_W1_16_starter_pet_pedestal [6, 4, 6]`.
