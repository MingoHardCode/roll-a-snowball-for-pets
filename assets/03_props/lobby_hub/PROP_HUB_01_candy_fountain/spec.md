# PROP_HUB_01_candy_fountain — Candy Tiered Fountain (Lobby Hero Pilot)

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_HUB_01_candy_fountain` |
| **Zone** | `lobby_hub` (Center `(0, 0, 0)`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` (Wave A Hero Centerpiece) |
| **Exact Size (`size_studs`)** | `[18, 12, 18]` studs (`4.5m W × 3.0m H × 4.5m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at world `(0, 0, 0)`) |
| **Front Axis** | `-Z` |
| **Target Tri Budget** | `<= 6,500 tris` (single `MeshPart` or base + translucent water sub-part) |
| **CollisionFidelity** | `Hull` (`CanCollide = true`) |
| **StreamingMode** | `Persistent` (keeps Hub centerpiece anchored in distant QCTR views) |
| **Tags** | `["Landmark", "CenterFountain", "PartyAnchor"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Symmetric 3-tier circular/octagonal stepped marble fountain (`12 studs` tall, strictly `<= 12.8 studs / 3.2m` so cross-hub sightlines to all 4 Yards remain unobstructed).
- **Color Palette**:
  - Stonework Basins & Pedestals: Cream Marble `#FFFDF7` / Light Stone `#E2E8F0` (`SmoothPlastic`)
  - Rim & Finial Accents: Royal Gold `#FACC15` faceted diamond studs around outer rim & top crown finial
  - Water Basin & Cascading Arcs: Bright Sky Cyan `#38BDF8` & Ice Foam `#BAE6FD` (`SmoothPlastic` / low-alpha `Glass` in Studio)
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains 8 orthogonal/telephoto views (`000..315` deg) on pure `#FFFFFF` with flat shadowless lighting and zero water/foam floating detached outside the basin rim.
  - `concept_r15_scale.png` verifies the `12-stud` fountain height (~2.18× taller than the `5.5-stud` R15 avatar) and `18-stud` outer basin width.
