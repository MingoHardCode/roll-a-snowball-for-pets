# PROP_W1_03_ferris_wheel — W1 End Landmark Left: Giant Candy Ferris Wheel

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_03_ferris_wheel` |
| **Zone** | `w1_xmas_track` (`w1_end_landmarks` at `(-118, 0, -882)`, rot `[0, 0, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Modular Roblox `Model`) |
| **Priority** | `P0` (W1 End-Zone Skyline Hero Landmark Left) |
| **Exact Size (`size_studs`)** | `[140, 192, 48]` studs (`35.0m W × 48.0m H × 12.0m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at world `(-118, 0, -882)`) |
| **Front Axis** | `-Z` (Wheel broad face & central gold star face forward along `-Z`) |
| **Target Tri Budget** | `<= 22,000 tris` total `Model` (split into `<= 10,000 tris` sub-`MeshPart`s) |
| **CollisionFidelity** | `Hull` (`CanCollide = true`) |
| **StreamingMode** | `Persistent` |
| **Tags** | `["Landmark", "W1EndLandmark"]` |

## Sub-MeshPart Split Requirement (Roblox 20k Tri Cap)
- Because Roblox Studio enforces a hard **20,000-triangle** ceiling per single `MeshPart` (and `< 10,000 tris` per `MeshPart` for mobile 2GB RAM performance), split the Blender export into **3 modular sub-`MeshPart`s** inside one `Model` container (`ServerStorage/AssetKit/PROP_W1_03_ferris_wheel`) with `PrimaryPart` anchored at `bottom_center`:
  1. `Base_AFrameSupport` (`<= 4,500 tris`): Stepped cream-white snow & gold foundation plinth + dual candy-pink A-frame legs (`#FB7185` / `#EC4899`) + central axle bracket.
  2. `Wheel_Spokes_HubStar` (`<= 8,500 tris`): Dual circular candy-pink wheel rims, 8 pairs of radial spokes, and the giant central faceted Royal Gold (`#FACC15`) 5-pointed star hub (separable pivot for slow continuous wheel rotation).
  3. `Gondolas_Set` (`<= 9,000 tris`, or 8 child sub-parts for upright counterweight swing): 8 chunky low-poly faceted passenger gondolas alternating Sunny Yellow (`#FACC15`), Sky Cyan (`#38BDF8`), and Candy Pink (`#F472B6`) with cream/gold canopy roofs.

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Towering `192-stud` (`~35×` R15 height) festive Candy Ferris Wheel framing the left end-zone skyline across from the Gingerbread Clock Tower, matching `06_w1_arctic_track_multi_angle.jpg` and `02_w1_track_endzone_roblox_pov.png`.
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains 8 orthogonal/telephoto azimuth views (`000°..315°` in 4×2 grid) on pure `#FFFFFF` with flat shadowless lighting, ZERO text/labels, and ZERO Roblox characters.
  - `concept_r15_scale.png` shows the towering `192-stud` Ferris Wheel with one tiny `5.5-stud` R15 reference figure standing off to the right side on the ground to verify true colossal landmark scale.
