# PROP_W1_15_dopamine_candy_marker — W1 Low-Poly Wrapped Candy Pickup

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_15_dopamine_candy_marker` |
| **Zone** | `w1_xmas_track` (W1 First-3s Dopamine Runway Collectible) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P2` (Collectible Pickup) |
| **Exact Size (`size_studs`)** | `[5, 5, 5]` studs (`1.25m W × 1.25m H × 1.25m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Broad striped candy barrel faces `-Z`; twisted wrapper tails extend along `±X`) |
| **Target Tri Budget** | `<= 650 tris` |
| **CollisionFidelity** | `Box` (`CanCollide = false`) |
| **StreamingMode** | `Default` |
| **Instance Count** | `8` |
| **Tags** | `["CandyPickup"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Chunky, oversized stylized low-poly wrapped Christmas bonbon candy (`5 × 5 × 5` studs): faceted pill/barrel-shaped hard candy center painted in bright glossy Toy-Box coral-red, pure white, and mint-green diagonal swirl stripes (`#FB7185` / `#EF4444` / `#FFFFFF` / `#34D399`), pinched at both left and right ends with faceted flared triangular crinkle-wrapper tails and subtle golden wrapper bands (`#FACC15`).
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains ONLY the single wrapped candy prop resting cleanly on pure `#FFFFFF` with flat shadowless lighting (NO floating stars/sparkles, NO pedestal, NO text, NO R15 avatar).
  - `concept_r15_scale.png` verifies the oversized `5-stud` collectible scale (nearly waist-to-head height beside the `5.5-stud` blocky R15 avatar standing cleanly on the right side).
