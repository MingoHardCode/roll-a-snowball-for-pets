# PROP_W1_02_fragile_ice_wall — W1 Staggered Breakable Ice Brick Wall

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_02_fragile_ice_wall` |
| **Zone** | `w1_xmas_track` (5 instances: 2 Mid at `(±50, -12.14, -472)` & 3 Deep at `(-100/0/+100, -20, -680)`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` (W1 Core Breakable Progression Obstacle) |
| **Exact Size (`size_studs`)** | `[96, 28, 12]` studs (`24.0m W × 7.0m H × 3.0m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Broad wall face points toward approaching player along `-Z/+Z`) |
| **Target Tri Budget** | `<= 3,200 tris` (single `MeshPart`) |
| **CollisionFidelity** | `Box` (`CanCollide = true` until shattered by threshold snowball) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["FragileWall"]` |

## Gameplay & Spatial Note (V6.7)
- Placed across the slimmed track throats (87.3% Mid blockade, 96.0% Deep Vault blockade) so upgraded snowballs (`>= 12st` at `472st`, `>= 24st` at `680st`) smash straight through for 6 bonus gold candies + 80ms hitstop.

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Wide rectangular masonry wall (`96st W × 28st H × 12st D`) composed of 3 staggered courses of chunky low-poly beveled icy-cyan (`#38BDF8` / `#7DD3FC` / `#BAE6FD`) ice bricks with crisp crystalline facets and subtle frost seams, anchored onto a thin sculpted white snow strip base (`#F8FAFC`) with light frost caps on the top bricks.
- **Roblox Material Note**: Import albedo on `SmoothPlastic` or apply `Ice`/`Glass` transparency (`Transparency = 0.25`) at runtime for translucent sparkle.
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains ONLY the intact ice brick wall on pure `#FFFFFF` with flat shadowless lighting (ZERO shattered debris, ZERO text, ZERO R15 avatars).
  - `concept_r15_scale.png` shows the `28-stud` tall, `96-stud` wide wall (~5.1× taller than R15) with one `5.5-stud` R15 avatar standing off to the right side for scale.
