# 03 · Tripo3D / Meshy 8-View 3D Modeling & Roblox MeshPart Pipeline

> **Pipeline Goal**: Convert every unique `PROP_*` asset into a clean, watertight, Low-Poly Faceted `SmoothPlastic` Roblox `MeshPart` with exact `stud` bounding dimensions, bottom-center pivot, `-Z` forward axis, and zero baked shadow artifacts.

---

## 1. Multi-View Studio Capture Rules (`views_8dir_sheet.png` & `views_8dir/`)

Both **Tripo3D (Multi-View v2.5+)** and **Meshy AI (Multi-View Image-to-3D)** reconstruct geometry far more reliably when fed consistent orthographic/telephoto views without perspective warp or cast shadows.

### 1.1 Required 8 Azimuth Angles (4×2 Sheet Layout)

Every prop pack MUST include a **4×2 grid** `views_8dir_sheet.png` (`2048 × 1024` px recommended, i.e., `512 × 512` px per cell) and 8 cleanly cropped `1:1` square PNGs inside `views_8dir/`:

| Row / Col | Azimuth | Filename | Camera Direction Relative to Prop (`-Z` Front) |
| :---: | :---: | :--- | :--- |
| Top · Col 1 | `000°` | `000_front.png` | Looking straight at prop Front (`-Z` face) |
| Top · Col 2 | `045°` | `045_front_right.png` | 3/4 Front-Right (`-Z / +X`) |
| Top · Col 3 | `090°` | `090_right.png` | Pure Right Profile (`+X` face) |
| Top · Col 4 | `135°` | `135_back_right.png` | 3/4 Back-Right (`+Z / +X`) |
| Bottom · Col 1 | `180°` | `180_back.png` | Pure Back (`+Z` face) |
| Bottom · Col 2 | `225°` | `225_back_left.png` | 3/4 Back-Left (`+Z / -X`) |
| Bottom · Col 3 | `270°` | `270_left.png` | Pure Left Profile (`-X` face) |
| Bottom · Col 4 | `315°` | `315_front_left.png` | 3/4 Front-Left (`-Z / -X`) |

### 1.2 Camera, Backdrop & Lighting Mandates

| Parameter | Strict Requirement | Why It Matters for Tripo / Meshy |
| :--- | :--- | :--- |
| **Backdrop** | Pure solid **`#FFFFFF` (`255, 255, 255`)** | Allows clean alpha keying & prevents studio floor planes from fusing into the prop base |
| **Lighting** | **Flat, shadowless, even diffuse studio light** | Prevents dark cast ground shadows or harsh directional shadows from baking into the UV albedo texture |
| **Lens / FOV** | **Orthographic or ultra-long telephoto** (`<= 10°` FOV, `0–8°` elevation) | Prevents perspective keystoning so opposing edges align cleanly across `0° / 90° / 180° / 270°` |
| **Framing** | Prop centered in each square cell, **75%–82%** fill | Maximizes voxel/mesh resolution while ensuring zero edge clipping on tall/wide tips |
| **Grid Purity** | **ZERO grid lines, borders, text, degree labels, watermarks, or R15 avatars** | Any text/character/border inside the 8 cells gets extruded as floating 3D garbage geometry by Tripo/Meshy |
| **Surface Style** | Crisp **Low-Poly Faceted `SmoothPlastic`** (Toy-Box bright colors) | Matches `10_lowpoly_style_guide_kit.jpg`; avoids noisy PBR grunge or muddiness |

> [!IMPORTANT]
> **Strict Zero-Avatar / Zero-Character Rule Across ALL Tripo/Meshy 8-Views**:  
> Do **NOT** model Roblox human/R15 characters or avatars in Tripo/Meshy (Roblox provides native R15 rigs via `Players:CreateHumanoidModelFromDescription()`, reclassified as `build_type: "roblox_native_rig"` for `PROP_HUB_09_top_gifter_statue`, `PROP_HUB_10_vendor_npc`, and `PROP_YARD_15_neutral_vendor_npc`).  
> - **All stalls, carts, benches, and podiums** (`PROP_HUB_02..08`, `PROP_HUB_13_egg_dev_bench`, Zone B carts) MUST be modeled **100% EMPTY of Roblox characters**.
> - **R15 Scale Verification belongs ONLY in `concept_r15_scale.png`**: Place one standard blocky **5.5-stud Roblox R15 avatar** standing clearly off to the right side on the floor next to the prop in `concept_r15_scale.png` for human-to-prop scale comparison. **NEVER** include the R15 avatar inside `views_8dir_sheet.png` or `views_8dir/*.png`.

---

## 2. Automated Sheet Slicing & QA Verification

After generating `views_8dir_sheet.png` (e.g., `2048×1024` or `1536×1024` — note: ensure 4×2 equal cell grid), slice cleanly into `views_8dir/000_front.png` .. `315_front_left.png` using PowerShell `System.Drawing`:

```powershell
Add-Type -AssemblyName System.Drawing
$sheet = [System.Drawing.Bitmap]::FromFile("views_8dir_sheet.png")
$cols = 4; $rows = 2
$cw = [int]($sheet.Width / $cols); $ch = [int]($sheet.Height / $rows)
$names = @(
  "000_front", "045_front_right", "090_right", "135_back_right",
  "180_back", "225_back_left", "270_left", "315_front_left"
)
New-Item -ItemType Directory -Force -Path "views_8dir" | Out-Null
for ($i = 0; $i -lt 8; $i++) {
  $col = $i % 4; $row = [math]::Floor($i / 4)
  $rect = New-Object System.Drawing.Rectangle(($col * $cw), ($row * $ch), $cw, $ch)
  $crop = $sheet.Clone($rect, $sheet.PixelFormat)
  $crop.Save("views_8dir\$($names[$i]).png", [System.Drawing.Imaging.ImageFormat]::Png)
  $crop.Dispose()
}
$sheet.Dispose()
```

### Pre-Upload QA Gate (Check All 8 Crops Before Uploading)
1. **Corner Background Check**: All 4 corners of every sliced view are `#FFFFFF` (no grey gradient or border frame).
2. **Zero Clipping**: Top spire, wheel rims, cannon barrel, or roof eaves have >= 5% white margin inside their cell.
3. **Geometric Consistency**: Feature counts (e.g., 3 fountain tiers, 4 canopy posts, brick pattern, cannon angle) match across `000°`, `090°`, `180°`, `270°`.
4. **Zero Artifacts**: Zero labels, arrows, or R15 figures in any of the 8 crops.

---

## 3. Tripo3D & Meshy AI Generation Settings

### 3.1 Upload Strategy
- **Tripo3D Multi-View**: Upload `000_front.png` (Front), `090_right.png` (Right), `180_back.png` (Back), `270_left.png` (Left) as the 4 primary orthogonal slots; supply `045_front_right.png` & `315_front_left.png` if using 6/8-view mode.
- **Meshy AI Multi-View**: Upload `000_front.png`, `090_right.png`, `180_back.png`, `270_left.png` (plus diagonals if enabled). Enable **Low-Poly / Stylized** topology mode when available.

### 3.2 Target Triangle Budgets & Roblox MeshPart Limit

> [!WARNING]
> **Roblox Studio Single `MeshPart` Triangle Limit**: Roblox Studio enforces a hard **20,000-triangle** ceiling per single `MeshPart` (with optimal mobile performance `< 10,000 tris` per `MeshPart`). Hero landmarks exceeding `10,000 tris` MUST be split into modular sub-`MeshPart`s inside one `Model` container in `ServerStorage/AssetKit/<asset_id>`.

| Priority | Asset Class | Size Range (Studs) | Target Tri Budget | Sub-Mesh Split Rule |
| :---: | :--- | :---: | :---: | :--- |
| **P0** | Hero Landmarks & Boss (`PROP_W1_03/04`, `PROP_BOSS_03`) | `> 40` studs | `12,000 – 25,000 tris` (total Model) | Split into `<= 10,000 tris` sub-MeshParts (e.g. Base + Wheel + Gondolas) |
| **P0/P1** | Centerpieces, Stalls, Arches, Eggs (`10–40` studs) | `10 – 40` studs | `2,500 – 8,000 tris` | Single `MeshPart` (or 2 parts if animated/non-collide) |
| **P1/P2** | Zone B Carts, Foliage, Lamps, Fences, Pickups | `< 10` studs | `800 – 2,500 tris` | Strictly single `MeshPart`, aggressive decimation |

### 3.3 Material & Texture Export Rules
- **Albedo Texture**: `1024×1024` PNG for P0/Hero props; `512×512` PNG for P1/P2 modular props.
- **Surface Appearance**: Use crisp Toy-Box flat color fills (`SmoothPlastic` vibe). Set Roughness `0.5`, Metallic `0.0` (avoid heavy normal/metallic maps on mobile to keep 2GB RAM `< 500 MB`).
- **Emissive Parts**: Glowing elements (lantern cores, portal rings, neon trims) should either use an emissive mask or be separated as native Roblox `Neon` child parts inside the asset `Model` so `BloomEffect` (`Intensity = 0.38, Threshold = 1.15`) catches them cleanly.

---

## 4. Pivot, Axis & `.glb / .fbx` Normalization (Blender Pre-Flight)

Before importing any Tripo3D / Meshy output into Roblox Studio, run a 30-second normalization pass in Blender:

1. **Axis Orientation**:
   - Rotate mesh so the prop's **Front** (`000_front.png` face) points down **`-Z`** (`+Y` Up, `+X` Right).
2. **Origin / Pivot Placement**:
   - Compute bounding box `minY` and horizontal center `(centerX, centerZ)`.
   - Translate geometry so `(centerX, minY, centerZ)` sits exactly at world `(0, 0, 0)`.
   - Apply Transforms (`Ctrl+A` → All Transforms) so `Location = (0,0,0)`, `Rotation = (0,0,0)`, `Scale = (1,1,1)`.
3. **Dimension Scaling (`1 unit = 1 stud`)**:
   - Scale bounding box to match `size_studs: [W, H, D]` from [prop_catalog.json](file:///d:/RobloxGameDev/assets/02_prop_catalog/prop_catalog.json) (preserving aspect ratio or locking primary height/footprint per `spec.md`).
4. **Export**:
   - Export as **`<asset_id>.glb`** (recommended, self-contained PBR/albedo) or **`<asset_id>.fbx`** (FBX Binary, Path Mode: Copy + Embed Textures, Scale `0.01` if targeting meters or `1.0` with Roblox Importer `Scale = Studs`).
   - Save inside `assets/03_props/<zone>/<prop_id>/model/`.

---

## 5. Roblox Studio Import & `ServerStorage/AssetKit` Normalization

1. Open Roblox Studio → **Asset Manager → Bulk Import** (or **3D Importer**).
2. Import `<asset_id>.glb` / `<asset_id>.fbx` with:
   - **Scale Unit**: `Studs` (or verify `MeshPart.Size` after import).
   - **Pivot**: `Bottom-Center` (`PivotOffset` reset so `WorldPivot` rests on `Y = minY`).
   - **DoubleSided**: `false` (except thin scalloped cloth awnings where `true` prevents backface culling).
   - **CollisionFidelity**: Apply exact value from `prop_catalog.json` (`Box` for crates/stalls/carts, `Hull` for organic statues/trees/fountain, `PreciseConvexDecomposition` only for hollow walk-through arches or concave bridges if `CanCollide = true`).
3. Place the imported `MeshPart` (or `Model` with `PrimaryPart` and `WorldPivot` at bottom-center) into **`ServerStorage/AssetKit/<asset_id>`**.
4. Run [SceneReconstructor.luau](file:///d:/RobloxGameDev/assets/04_scene_layout/SceneReconstructor.luau), which automatically normalizes `Size` / `ScaleTo()`, sets `Anchored = true`, configures `CanCollide`, `CollisionFidelity`, `ModelStreamingMode`, and `CollectionService` tags, and places every instance 1:1 from `lobby_placements.json` and `w1_xmas_placements.json`.

---

## 6. Finalized Production SOP (Verified Direct `.glb` Workflow — No DCC Bridge)

Validated end-to-end on Pilot #1 ([PROP_HUB_01_candy_fountain.glb](file:///d:/RobloxGameDev/assets/03_props/lobby_hub/PROP_HUB_01_candy_fountain/model/PROP_HUB_01_candy_fountain.glb): `0.451 MB`, `6,384 tris`, `1024×1024` albedo texture, `minY = 0` bottom-center):

1. **No DCC Bridge Required**:
   - Do **NOT** use Tripo DCC Bridge (`Tripo3d_Roblox_Bridge`). Direct `.glb` export keeps permanent local backups under `assets/03_props/<zone>/<asset_id>/model/`, avoids OAuth/localhost loopback issues, and supports Roblox Studio **Bulk Import**.
2. **Tripo Studio Multi-View Generation Recipe (`H3.5 预览版`, `65` credits/prop)**:
   - Open `https://studio.tripo3d.ai/zh/workspace/generate`, stay on the **`高精度模型`** tab (**do NOT use `智能网格` SmartMesh P2.0** — it does not generate textures), and choose **多视图 (Multi-View)**.
   - Upload the 4 orthogonal views from `assets/03_props/<zone>/<asset_id>/views_8dir/`:
     - **前 (Front)**: `000_front.png`
     - **左 (Left)**: `270_left.png`
     - **右 (Right)**: `090_right.png`
     - **后 (Back)**: `180_back.png`
   - Generation switches:
     - `超清几何精度`: **ON**
     - `面数控制`: Set to prop target budget (`<= 6,500` for P0/P1 centerpieces, `<= 2,500` for P1/P2 modular props, **hard ceiling `<= 20,000` tris** per Roblox `MeshPart`)
     - `纹理生成`: **ON** (`PBR`: **OFF**, `去光处理`: **OFF**, `8K 贴图`: **OFF**)
     - `分部件生成`: **OFF** for single-`MeshPart` props (turn **ON** only for multi-part animated Hero landmarks)
3. **Export & Local GLB QA Gate**:
   - Click **导出 (Export)** → Format: **`GLB`**, Texture resolution: **`1k` (`1024`)**, Filename: `<asset_id>.glb`.
   - Save to `assets/03_props/<zone>/<asset_id>/model/<asset_id>.glb`.
   - Run the local validator before importing into Studio:
     ```powershell
     node assets/04_scene_layout/inspect_glb.mjs assets/03_props/<zone>/<asset_id>/model/<asset_id>.glb
     ```
     Confirm `RESULT: PASS` (`< 20 MB`, `<= 20,000` tris, valid embedded texture, `minY = 0`).
4. **Roblox Studio 1:1 Bulk Import & One-Click Hot-Swap**:
   - Open [RollASnowball_SceneBuilder.rbxlx](file:///d:/RobloxGameDev/assets/04_scene_layout/RollASnowball_SceneBuilder.rbxlx) in Roblox Studio (pre-wired with `SceneReconstructor`, `SceneManifests`, `AssetKit`, `HttpEnabled = true`).
   - Use **Asset Manager → Bulk Import** (Scale Unit: `Studs`, Rig Type: `None`) to import `.glb` files in batches.
   - Insert imported models into `Workspace`, rename each to its exact `<asset_id>`, select them, and click **`Plugins → RollASnowball V6.7 → Move Selected to AssetKit`**.
   - Click **`Plugins → RollASnowball V6.7 → Rebuild V6.7 Scene`**: [SceneReconstructor.luau](file:///d:/RobloxGameDev/assets/04_scene_layout/SceneReconstructor.luau) automatically scales each asset to catalog `size_studs`, aligns `WorldPivot` to bottom-center, applies `CollisionFidelity` / `ModelStreamingMode`, and hot-swaps every placeholder 1:1.
