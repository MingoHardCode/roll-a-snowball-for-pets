# PROP_W1_01_candy_cane_mid_arch — W1 Mid-Track Red-White Candy Cane Arch

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_01_candy_cane_mid_arch` |
| **Zone** | `w1_xmas_track` (`w1_shoulder` at `(0, 0, -544)`, rot `[0, 0, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` (W1 Mid-Track Landmark Arch) |
| **Exact Size (`size_studs`)** | `[76, 48, 10]` studs (`19.0m W × 12.0m H × 2.5m D`) |
| **Inner Clear Opening** | `~56 studs` wide (`> 52-stud` max snowball clearance) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at world `(0, 0, -544)`) |
| **Front Axis** | `-Z` (Arch face normal points along `-Z`) |
| **Target Tri Budget** | `<= 4,800 tris` (single `MeshPart`) |
| **CollisionFidelity** | `Box` (`CanCollide = false` strictly enforced so snowballs never snag) |
| **StreamingMode** | `Persistent` (placement) / `Atomic` (catalog template) |
| **Tags** | `["W1MidArch"]` |

## Gameplay & Spatial Note (V6.6)
- Repositioned from the 62m start boundary to **mid-track (`fwd = 544 studs`)** so `PROP_YARD_16_universal_star_start_arch` remains 100% Toy-Box universal at the yard exit while delivering iconic W1 Arctic Candy Christmas flavor halfway down the slope.
- Strictly `CanCollide = false` so even maximum `52-stud` snowballs pass cleanly underneath the arch span.

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Giant chunky low-poly faceted horseshoe/semicircular candy cane arch (`76st W × 48st H × 10st D`) with bold spiral-striped candy-red (`#EF4444`) and cream-white (`#FFFDF7`) segments, anchored on two stepped cream-white & royal-gold (`#FACC15`) octagonal base plinth collars, crowned with puffy faceted white snow tufts (`#F8FAFC` / `#E0F2FE`) clinging to the upper shoulders and base trims.
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains ONLY the candy cane arch on pure `#FFFFFF` with flat shadowless lighting (ZERO text, ZERO gridlines, ZERO R15 avatars).
  - `concept_r15_scale.png` shows the monumental `48-stud` tall arch (`~8.7×` taller than a `5.5-stud` R15 figure) with one `5.5-stud` R15 avatar standing off to the right side for scale.
