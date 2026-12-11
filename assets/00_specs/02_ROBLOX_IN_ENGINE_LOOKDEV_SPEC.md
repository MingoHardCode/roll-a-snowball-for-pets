# 02 · Roblox In-Engine LookDev & Scene Art Direction Specification

> **Project**: *Roll A Snowball For Pets!* (`d:\RobloxGameDev`)  
> **Document ID**: `RBS-LOOKDEV-V6.6`  
> **Companion Specs**: `01_ROBLOX_REAL_SCALE_STANDARD.md` (`@level-architect`) · `03_TRIPO_MESHY_8VIEW_PIPELINE.md` (`@asset-pipeline`)  
> **Authority**: `docs/ROBLOX_REAL_MAP_DESIGN_BIBLE.md` (`APPROVED V6.6`)  
> **Owner**: `@art-director`

---

## 1. Purpose & De-Conceptualization Mandate

The V6.6 architectural plates (`docs/images/roblox_map_v6/01..11`) established the spatial topology, color palette, and commercial layout of *Roll A Snowball For Pets!*, but as 2D conceptual illustrations they exhibit **toy-diorama compression**: avatars appear oversized relative to arches and stalls, cameras sit in stylized isometric cutaway frames, and Chinese callout labels/arrows overlay the scene.

This specification locks the **Real In-Engine Roblox Studio Visual Standard** for all production 3D assets, LookDev scene renders, and Studio Viewport validation:

1. **True R15 Human-to-Architecture Scale (`1m = 4 studs`, `R15 = 5.5 studs`)**: Every structure, doorway, stall counter, and horizon landmark is rendered at exact Roblox Studio stud ratios—never miniaturized to fit a cute diorama.
2. **Authentic Roblox Studio Engine Aesthetics**: Crisp `SmoothPlastic` faceted low-poly meshes + flat `256x256` 2D Stud `MaterialVariant` tiles lit by `Enum.Technology.Future` at `ClockTime = 14.5`. Zero realistic PBR dirt/noise, zero painterly/watercolor softness, zero floating diorama plinth edges.
3. **Genuine Roblox Blocky R15 Characters**: Standard blocky R15 avatars (`5.5 studs` tall, `2.0 studs` shoulder width, segmented limbs, classic Roblox face decals, simple blocky accessories)—never stylized chibi dolls or non-Roblox proportions.
4. **Zero Visual Clutter in Scene Captures**: LookDev scene renders represent raw engine viewport captures: **ZERO text labels, ZERO callout boxes, ZERO directional arrows, ZERO HUD/UI overlays**.

---

## 2. Global Lighting, Sky & Post-Processing Pipeline

All Lobby, Yard, Boss Arena, and W1–W4 Track zones share one unified daylight `Lighting` pipeline (`ClockTime = 14.5`) so cross-arm sightlines remain bright, crisp, and readable without dark shadows or atmosphere switching.

| Service / Instance | Property | Locked Value | Visual Purpose |
| :--- | :--- | :--- | :--- |
| `Lighting` | `Technology` | `Enum.Technology.Future` | Sharp sunlit specular highlights on `SmoothPlastic`, accurate soft contact shadows |
| `Lighting` | `ClockTime` | `14.5` | Afternoon oblique sun casting readable short diagonal shadows across track edges |
| `Lighting` | `Brightness` | `2.85` | High-key toy-box daylight contrast without crushed darks |
| `Lighting` | `Ambient` | `#CDE0F8` | Cool sky-blue shadow fill keeping snow & cream marble luminous |
| `Lighting` | `OutdoorAmbient` | `#DAEAFF` | Bright outdoor fill preventing muddy grey backfaces on low-poly meshes |
| `Lighting` | `GlobalShadows` | `true` | Enabled across all static architecture, stalls, and landmarks |
| `Lighting` | `ShadowSoftness` | `0.28` | Clean slightly softened toy-block shadow edges |
| `Sky` | 3-Stop Sky Dome | Zenith `#3B82F6` → Mid `#93C5FD` → Horizon `#E0F2FE` | Clean gradient sky framing `180–200 stud` horizon silhouettes |
| `Atmosphere` | `Density / Offset / Haze` | `0.18 / 0.35 / 0.65` | Subtle aerial perspective separating foreground (`60 st`) from horizon landmarks (`900 st`) |
| `BloomEffect` | `Intensity / Threshold` | `0.38 / 1.15` | Controlled glow strictly on `Neon` STEP rings, portal cores, and inner arch trim; snow never clips |
| `ColorCorrectionEffect` | `Contrast / Saturation` | `0.08 / 0.18` | Punchy front-page Roblox toy saturation without artificial oversharpening |

---

## 3. Material Language & Palette Lock

### 3.1 Surface Rules (`SmoothPlastic` + `256x256` 2D Stud `MaterialVariant`)

- **Primary Architectural & Prop Material**: `Enum.Material.SmoothPlastic` with crisp faceted planar geometry and clean chamfered edges.
- **2D Stud Surface Tiling**: Ground decks (Hub grass disc, cream crosswalks, speed ring, red carpets, Zone A terraces, Zone B sandstone, W1 snow runway) use a **flat `256x256` 2D Stud `MaterialVariant` normal/albedo tile** (`StudsPerTile = 4`). **3D protruding stud parts are strictly prohibited** to preserve `< 500 MB` memory on 2 GB mobile devices.
- **Prohibited Materials**: `Slate`, `Concrete`, `Mud`, `Pebble`, `Cobblestone`, photorealistic normal maps, or heavy PBR grime/rust.
- **Restrained Accent Materials**:
  - `Neon`: Strictly limited to ground `STEP` trigger rings, thin inner trim on Start Arch / Next-World Portal, speed chevrons, and distant Tier 3 aurora pillars (`y >= 48 studs`).
  - `Glass` / `Ice` (low transparency): Candy Fountain water surface, Fragile Ice Walls, Boss Arena ice crystals.
  - `WoodPlanks` / stylized `SmoothPlastic` wood grain: Zone B cart bodies and NE Boss Bridge planks.

### 3.2 Zone Color Palettes (Exact Hex)

| Zone | Primary Colors | Accent Colors | Style & Neutrality Redlines |
| :--- | :--- | :--- | :--- |
| **Central Hub & Ring Road** | Grass `#7ED957`, Cream Marble `#FFFDF7` | Coral Red Carpet `#FB7185`, Sky Cyan `#38BDF8`, Royal Gold `#FACC15`, Honey Wood `#D97706` | Open 4-post striped canopies (`<= 12.8 st` tall, no back walls); `40 st` N/S/E/W axial walkways 100% clear |
| **Player Yard (Universal Neutral)** | Cream Marble `#FFFDF7`, Zone B Warm Sandstone `#FEF9C3` / `#FDE68A` | Coral Red Carpet `#FB7185`, Royal Gold `#FACC15`, Emerald `#10B981`, Cyan `#38BDF8` | **Zero seasonal/Xmas bias** in default Yard (no candy canes, no snow, no Santa hats on Zone B NPCs, zero roofs over pets) |
| **W1 Arctic Xmas Track** | Polar Snow `#F8FAFC` | Ice Cyan `#38BDF8`, Candy Red `#EF4444`, Mint Green `#34D399`, Gingerbread `#B45309` | High-value bright snow track surrounded by `#38BDF8` / `#E0F2FE` Cloud Sea; pure white snowballs |
| **NE Boss Bridge & Arena** | Honey Wood `#D97706`, Cream Marble `#FFFDF7` | Ice Cyan `#38BDF8`, Royal Gold `#FACC15` | `24 st` wide bridge (`>= 16 st` clearance from Yard corners); `96 st` radius arena; bright Candy Ice Dragon (`80 st`) |

---

## 4. True R15 (`5.5 studs`) Scale Ratios & Visual Calibration

All scene renders and in-engine cameras MUST enforce the exact proportions locked in `01_ROBLOX_REAL_SCALE_STANDARD.md` (`1m = 4 studs`, `R15 = 5.5H × 2.0W studs`):

| Asset / Feature | Canonical Studs (`[W, H, D]` or Span) | Ratio vs. `5.5-stud` R15 Avatar | Visual Reading in 3rd-Person POV |
| :--- | :--- | :--- | :--- |
| **R15 Player / Vendor NPC** | `2.0–2.4 W × 5.5 H × 1.4 D` | `1.0x` baseline | Blocky R15 proportions; eye height ~`4.7 studs` |
| **Zone B Cart Counter / Top** | Counter `~3.4 H`, Max Top `6.0–6.4 H` | `0.62x` waist / `1.16x` max height | Open-top wooden carts reach chest/head height (`<= 6.4 st`); never block view toward Start Arch |
| **Central Hub Candy Fountain** | `18 W × 12 H × 18 D` | `2.18x` R15 height | Tiered centerpiece rises clearly above players without blocking N/S cross-hub sightlines |
| **Hub Market Canopy Stalls** | `10–14 W × 12.0–12.4 H × 9–10 D` | `2.25x` R15 height (`>= 9.6 st` underside) | Open 4-post striped canopies tower comfortably above standing players & overhead nametags |
| **SW-B Top Gifter Gold Statue** | `6 W × 18 H × 6 D` | `3.27x` R15 height | Towering golden monument on `2 st` pedestal, clearly taller than neighboring `12.4 st` stalls |
| **Axial Red Carpet / Ring Road** | `40 studs` wide (`10m`) | `20x` R15 shoulder width | Broad ceremonial boulevard; fits multiple giant snowballs side-by-side |
| **NE Boss Bridge** | `24 W × 94 L` (`6m` wide) | `12x` R15 width | Wide timber plank bridge with `4 st` side rails; `>= 16 st` gap from Yard corners |
| **Candy Ice Dragon Boss** | `48 W × 80 H × 52 D` | `14.5x` R15 height | Monumental bright ice-blue & gold dragon dominating the `192 st` diameter Boss Arena |
| **Universal Cream-Gold Start Arch** | `108 W × 72 H × 12 D` (`88 st` clear arch) | `13.1x` R15 height / `44x` R15 width | Massive airport-gate landmark framing the entire 3s snow runway; player looks tiny underneath |
| **W1 Candy Cane Mid-Arch** | `76 W × 48 H × 10 D` | `8.7x` R15 height | Distinct mid-track portal clearly smaller than the `72 H` Start Arch yet huge vs. R15 |
| **W1 Fragile Ice Wall (×2)** | `96 W × 28 H × 12 D` | `5.1x` R15 height | Thick translucent ice-brick barrier spanning 55% of local track width |
| **W1 Giant Sunglasses Duck** | `24 W × 24 H × 26 D` | `4.36x` R15 height | Comedic monumental duck towering over passing players & starter snowballs |
| **W1 Brick Chimney Cannon** | `14 W × 18 H × 14 D` | `3.27x` R15 height | Snow-capped brick chimney mortar over 3x player height |
| **W1 Snowball Progression** | `4.8 st` (start) → `16–36 st` (mid) → `52 st` (max) | `0.87x` → `9.45x` R15 height | Mid/end track R15 avatar pushes behind a massive white pet-covered snowball `3–6x` taller than themselves |
| **W1 Candy Ferris Wheel** | `140 W × 192 H × 48 D` | `34.9x` R15 height | Colossal skyline anchor visible all the way from `Spawn (186 st)` |
| **W1 Gingerbread Clock Tower** | `96 W × 200 H × 84 D` | `36.4x` R15 height | Paired colossal skyline tower anchoring the right side of the W1 end plaza |

---

## 5. Camera & Composition Standard

### 5.1 Third-Person Gameplay POV (`01_lobby_hub_roblox_pov`, `01_w1_start_gate_roblox_pov`, `02_w1_track_endzone_roblox_pov`, `04_w1_initial_rolling_runway_pov`)
- **Field of View**: `70°` vertical FOV (Roblox default `Workspace.CurrentCamera.FieldOfView = 70`).
- **Chase-Cam Offset**: `14–22 studs` behind the active R15 avatar along the camera look vector, `6–9 studs` above ground (`2–4 studs` above the avatar's head) with a slight downward pitch (`-8° to -12°`) to capture both foreground stud ground tiling and towering horizon silhouettes.
- **Depth & Framing**: Player avatar occupies the lower-center / lower-left third (`~15–22%` frame height) so architectural clearances (`12.4 st` stalls, `72 st` Start Arch, `192–200 st` end landmarks) read with true engine grandeur.

### 5.2 Studio Viewport Elevated Overview (`02_lobby_aerial_true_scale`, `03_w1_full_track_aerial_true_scale`)
- **Camera**: Roblox Studio Viewport elevated `~42°–48°` oblique perspective (`FOV = 60°`) showing either the Crossroad Hub + canonical North Yard + NE Boss Bridge/Arena (`02_lobby_aerial_true_scale`), or the full-length W1 Arctic Xmas Snow Track (`248..912 studs`, `03_w1_full_track_aerial_true_scale`), surrounded by clean `#38BDF8`/`#E0F2FE` Cloud Sea.

---

## 6. Canonical Scene Render Shot List (6 Deliverables)

All 6 PNGs MUST contain **ZERO text, ZERO callout boxes, ZERO arrows, ZERO UI/HUD overlays**:

1. **`assets/01_scene_renders/lobby/01_lobby_hub_roblox_pov.png`**
   - **Camera**: Real Roblox 3rd-person chase-cam behind a `5.5-stud` R15 player standing on the South axial cream-marble walkway (`~z = +48 studs`), looking North (`-Z`).
   - **Must Show**: Foreground stud-tiled walkway & `40-stud` speed ring; `12-stud` tall Candy Fountain at `(0,0,0)`; `NW` (purple/white striped canopy with vault & wheel) and `NE` (yellow/white striped canopy with 5 pass pedestals & red-gold `49` cart) open stalls at `12.4 studs` tall (`>2x` R15 height); glowing neon `STEP` rings; R15 vendor NPCs; background view through the `40-stud` red carpet across Arm_0 Yard (Zone A 3-tier terraces, Titan altar left, Wish Tree right, Divider, Zone B open carts) up to the massive `108×72 stud` Cream-Gold Star Start Arch.
2. **`assets/01_scene_renders/lobby/02_lobby_aerial_true_scale.png`**
   - **Camera**: Roblox Studio Viewport `45°` elevated overview from SSW looking NNE.
   - **Must Show**: Full `128-stud` grass Hub + `40-stud` Ring Road (`r = 64..104 st`) + 8 open-canopy stalls + 3 outer circular egg alcoves (NW red button, SE DJ Yeti booth, SW dev bench) + NE `24-stud` timber Boss Bridge (`>= 16 st` clear of Yard corners) leading to the `192-stud` diameter circular Boss Arena with the `80-stud` tall Candy Ice Dragon + canonical North `Arm_0` Yard (3-tier straight parallel platinum/cream terraces, Stage 3 floating sky islands on short rainbow bridges connected only to Tier 3, `44-46m` Divider Band without overhead beam, Zone B warm sandstone with 7 open-top carts, `108×72 st` Start Arch).
3. **`assets/01_scene_renders/w1_xmas_track/01_w1_start_gate_roblox_pov.png`**
   - **Camera**: Real Roblox 3rd-person chase-cam behind a `5.5-stud` R15 player at `Spawn (0, 0, -186 studs)` facing North (`-Z`).
   - **Must Show**: Warm sandstone Zone B forecourt with `40-stud` wide red carpet clear down the center (`|lat| < 20 st` free of triggers), 7 low open-top wooden carts (`<= 6.4 st` tall, waist-high counters, zero roofs, neutral Toy-Box NPCs, neon `STEP` rings outside carpet) flanking left & right; towering ahead at `248 studs` is the `108×72 stud` (`88 st` inner arch) Cream-Gold Star Start Arch (`CanCollide=false` visual gate) framing W1's snow runway (`272–336 studs`) lined with colorful candies & starter low-poly pets (`penguin`, `husky`, `golden dragon`), the `48-stud` Candy Cane Mid-Arch beyond, and the colossal `192–200 stud` Candy Ferris Wheel (left) + Gingerbread Clock Tower (right) rising on the bright horizon.
4. **`assets/01_scene_renders/w1_xmas_track/02_w1_track_endzone_roblox_pov.png`**
   - **Camera**: Real Roblox 3rd-person chase-cam behind a `5.5-stud` R15 player mid-to-end W1 snow track (`~fwd = 600–650 studs`), looking North (`-Z`) toward the end plaza.
   - **Must Show**: The `5.5-stud` R15 player leaning forward pushing a massive pure-white snowball (`~24–32 studs` diameter, `4–6x` taller than the player!) covered in stuck blocky low-poly pets (penguin, husky, reindeer, yellow duck, green dragon); staggered translucent `28-stud` tall Fragile Ice Wall on one side; `24-stud` Giant Sunglasses Duck on the left shoulder; `18-stud` Snow-Topped Brick Chimney Cannon on the right; glowing blue Next-World Portal (`36×36 studs`) ahead of the end plaza; Toy Train & snow loop track in the end plaza; colossal `192-stud` Candy Ferris Wheel (left) and `200-stud` Gingerbread Clock Tower (right) framed by faceted snow pine trees under crisp `ClockTime = 14.5` daylight.
5. **`assets/01_scene_renders/w1_xmas_track/03_w1_full_track_aerial_true_scale.png`**
   - **Camera**: Roblox Studio Viewport `45°` elevated full-length aerial overview looking North (`-Z`) across the entire W1 Arctic Xmas Snow Track (`248..912 studs`) surrounded by `#38BDF8`/`#E0F2FE` Cloud Sea.
   - **Must Show**: `108×72 stud` Cream-Gold Star Start Arch (`248 st`) → `136-stud` wide Initial 3s Dopamine Runway (`272..336 st`) → widening snowy slopes (`272→408→544 st`) lined with snow pines, candy fences, and candy lamps → Left Giant Sunglasses Duck (`384 st`), staggered Left Fragile Ice Wall (`472 st`), Right Snow Brick Chimney Cannon (`480 st`), Candy Cane Mid-Arch (`544 st`), staggered Right Fragile Ice Wall (`680 st`) → glowing Next-World Portal (`816 st`) → Snow Toy Train loop (`844 st`), Left Candy Ferris Wheel (`192 H`), and Right Gingerbread Clock Tower (`200 H`).
6. **`assets/01_scene_renders/w1_xmas_track/04_w1_initial_rolling_runway_pov.png`**
   - **Camera**: Real Roblox 3rd-person chase-cam (`FOV = 70°`) right past the Start Arch on the Initial Rolling Christmas Snow Runway (`fwd = 260..360 studs`), looking North (`-Z`).
   - **Must Show**: A `5.5-stud` blocky R15 player pushing a **small starter white faceted snowball (`~7 studs` diameter, slightly taller than the avatar)** down the sparkling 2D-Stud snow runway with red central carpet, glowing cyan boost chevrons, wrapped low-poly red-white-mint candies, and 3 cute starter pets (`penguin`, `husky`, `golden dragon`) on low pedestals ready to stick, flanked by candy-stripe lamps, low candy fences & snow pines, looking toward the mid-track Candy Cane Arch and distant Left Candy Ferris Wheel + Right Gingerbread Clock Tower.

---

## 7. LookDev QA Acceptance Checklist

Before any scene render is signed off:
- [ ] **Scale Fidelity**: R15 avatars are visibly `~5.5 studs` (`1/2.2` of Hub canopies, `1/13` of Start Arch height, `1/35` of W1 end towers).
- [ ] **Roblox Engine Authenticity**: Blocky R15 joints/heads, `SmoothPlastic` faceted low-poly geometry, flat `256x256` 2D Stud floor tiles, crisp afternoon `Future` shadows (`ClockTime = 14.5`).
- [ ] **V6.6 Spatial Invariants**: Zero roofs over Zone A pets, zero overhead beam on Divider Band, Zone B carts open-top `<= 6.4 st` with zero triggers on the `40-stud` red carpet, `W1` end plaza has Ferris Wheel on Left & Clock Tower on Right, Giant Duck Left & Chimney Cannon Right.
- [ ] **Clean Viewport Rule**: Zero text, zero letters/numbers on signs if illegible or cluttered (prefer zero text overlays altogether), zero arrows, zero UI frames.
