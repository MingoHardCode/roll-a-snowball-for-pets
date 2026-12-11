# PROP_W1_11_snow_pine_sm — W1 Modular Snow-Capped Pine Tree (Small)

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_11_snow_pine_sm` |
| **Zone** | `w1_xmas_track` (W1 Trackside Foliage) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P1` (Modular Trackside Foliage) |
| **Exact Size (`size_studs`)** | `[14, 22, 14]` studs (`3.5m W × 5.5m H × 3.5m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Primary asymmetrical snow-draped branch silhouette faces `-Z`) |
| **Target Tri Budget** | `<= 1,600 tris` |
| **CollisionFidelity** | `Hull` (`CanCollide = true`) |
| **StreamingMode** | `Default` |
| **Instance Count** | `4` |
| **Tags** | `["W1Foliage"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Stylized Toy-Box faceted low-poly pine tree (`14` studs wide × `22` studs tall) matching the `10_lowpoly_style_guide_kit.jpg` W1 pine aesthetic: chunky brown faceted trunk (`#92400E` / `#78350F`), 3–4 stacked asymmetric faceted mint-green foliage cones (`#34D399` / `#10B981`), and thick sculpted white-to-ice-blue low-poly snow caps (`#FFFFFF` / `#E0F2FE`) blanketing each tier.
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains ONLY the small snow pine tree on pure `#FFFFFF` with flat shadowless lighting (ZERO ground plate, ZERO ornaments/text, ZERO R15 avatar).
  - `concept_r15_scale.png` verifies the `22-stud` height (`4.0×` taller than the `5.5-stud` blocky R15 avatar standing cleanly on the right side).
