# PROP_W1_13_candy_fence — W1 Modular Candy-Trim Track Perimeter Fence

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_13_candy_fence` |
| **Zone** | `w1_xmas_track` (W1 Track Perimeter Barrier) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P2` (Modular Perimeter Fence) |
| **Exact Size (`size_studs`)** | `[20, 6, 3]` studs (`5.0m W × 1.5m H × 0.75m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Wide 20-stud fence panel faces `-Z` / `+Z`; narrow 3-stud end profile along `±X`) |
| **Target Tri Budget** | `<= 850 tris` |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Default` |
| **Instance Count** | `8` |
| **Tags** | `["W1Fence"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Clean modular Toy-Box perimeter fence segment (`20` studs wide × `6` studs tall × `3` studs deep): twin vertical square/octagonal red-and-white spiral candy-striped end posts (`#EF4444` / `#FFFFFF`) topped with chunky golden sphere/cap finials (`#FACC15`) and subtle white snow puffs on top, connected by two horizontal warm cream-white wooden rails (`#FFFDF7` / `#FEF3C7`) with vertical cream pickets and tiny festive red/mint trim details.
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains ONLY the single fence segment on pure `#FFFFFF` with flat shadowless lighting (ZERO ground slab, ZERO text, ZERO R15 avatar).
  - `concept_r15_scale.png` verifies the `6-stud` fence height (slightly taller than the `5.5-stud` blocky R15 avatar standing cleanly on the right side).
