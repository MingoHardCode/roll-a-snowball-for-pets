# PROP_W1_04_gingerbread_clock_tower — W1 End Landmark Right: Giant Gingerbread Clock Tower

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_04_gingerbread_clock_tower` |
| **Zone** | `w1_xmas_track` (`w1_end_landmarks` at `(112, 0, -870)`, rot `[0, 0, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Modular Roblox `Model`) |
| **Priority** | `P0` (W1 End-Zone Skyline Hero Landmark Right) |
| **Exact Size (`size_studs`)** | `[96, 200, 84]` studs (`24.0m W × 50.0m H × 21.0m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at world `(112, 0, -870)`) |
| **Front Axis** | `-Z` (Giant gold clock face & arched golden doors face forward along `-Z`) |
| **Target Tri Budget** | `<= 24,000 tris` total `Model` (split into `<= 10,000 tris` sub-`MeshPart`s) |
| **CollisionFidelity** | `Box` (catalog) / `Hull` (placement), `CanCollide = true` |
| **StreamingMode** | `Persistent` |
| **Tags** | `["Landmark", "W1EndLandmark"]` |

## Sub-MeshPart Split Requirement (Roblox 20k Tri Cap)
- Because Roblox Studio enforces a hard **20,000-triangle** ceiling per single `MeshPart` (and `< 10,000 tris` per `MeshPart` for mobile performance), split the Blender export into **4 modular sub-`MeshPart`s** inside one `Model` container (`ServerStorage/AssetKit/PROP_W1_04_gingerbread_clock_tower`) with `PrimaryPart` anchored at `bottom_center`:
  1. `Base_GingerbreadBody` (`<= 8,500 tris`): Main warm gingerbread-brown tower & stepped side wing walls (`#D97706` / `#B45309`), stepped snow-trimmed plinth, and flanking candy columns (`#FFFDF7` / `#FACC15` / `#EF4444`).
  2. `Roof_IcingSnowTrim` (`<= 6,500 tris`): Pitched gable roofs, thick scalloped white royal-icing snow drips (`#FFFDF7` / `#F8FAFC`), icing dot borders, and top spire snow-ball finial.
  3. `ClockFace_And_Hands` (`<= 5,000 tris`): Giant circular Royal Gold (`#FACC15`) clock bezel, cream dial (`#FFFDF7`), hour studs, and separate gold clock hands.
  4. `Windows_Doors_Emissive` (`<= 4,000 tris`): Glowing golden arched main double doorway and side arched windows (`Neon` / `SmoothPlastic` `#FDE047` / `#FACC15`).

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Colossal `200-stud` (`~36×` R15 height) Toy-Box gingerbread cathedral clock tower with symmetrical side chapels, thick wavy frosting eaves, glowing warm amber portals, and oversized circular clock face, matching `06_w1_arctic_track_multi_angle.jpg` and `02_w1_track_endzone_roblox_pov.png`.
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains 8 orthogonal/telephoto azimuth views (`000°..315°` in 4×2 grid) on pure `#FFFFFF` with flat shadowless lighting, ZERO text/labels, and ZERO Roblox characters.
  - `concept_r15_scale.png` shows the towering `200-stud` gingerbread clock tower with one tiny `5.5-stud` R15 reference figure standing off to the right side on the ground to verify colossal scale.
