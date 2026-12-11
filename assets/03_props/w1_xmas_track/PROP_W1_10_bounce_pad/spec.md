# PROP_W1_10_bounce_pad — W1 End-Zone Anti-Stuck Snow Bounce Pad

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_10_bounce_pad` |
| **Zone** | `w1_xmas_track` (W1 End-Zone Anti-Stuck Recovery) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P1` (Gameplay Utility Prop) |
| **Exact Size (`size_studs`)** | `[18, 3, 18]` studs (`4.5m W × 0.75m H × 4.5m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Glowing center chevron aims forward along `-Z`) |
| **Target Tri Budget** | `<= 1,400 tris` |
| **CollisionFidelity** | `Hull` (`CanCollide = false`) |
| **StreamingMode** | `Default` |
| **Instance Count** | `2` |
| **Tags** | `["BouncePad"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Chunky circular/octagonal faceted snow-ringed spring bounce pad (`18` studs diameter × `3` studs tall) with a crisp white snow rim (`#F8FAFC`), warm royal-gold octagonal trim ring (`#FACC15` / `#F59E0B`), mint-emerald & ice-cyan spring cushion base (`#34D399` / `#38BDF8`), and a raised glowing cyan-white directional chevron (`#22D3EE` / `#E0F2FE`) inlaid on top pointing toward `-Z`.
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains ONLY the bounce pad on pure `#FFFFFF` with flat shadowless lighting (NO floating upward particles, NO arrows in air, NO R15 avatar).
  - `concept_r15_scale.png` verifies the wide `18-stud` diameter and `3-stud` height beside a `5.5-stud` blocky R15 avatar standing cleanly on the right side.
