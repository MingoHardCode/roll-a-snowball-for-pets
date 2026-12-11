# PROP_YARD_07_divider_low_curb — Divider Band Low Stone Curb (No Overhead Beam)

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_YARD_07_divider_low_curb` |
| **Zone** | `player_yard` (`lobby_yard/`, 2 instances at `(±44.5, 0, -180)`, rot `[0, 0, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P2` (Zone A/B Divider Low Curb) |
| **Exact Size (`size_studs`)** | `[38, 3.2, 4]` studs (`9.5m W × 0.8m H × 1.0m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact) |
| **Front Axis** | `-Z` (`38-stud` wide front face along X, `4-stud` depth along Z) |
| **Target Tri Budget** | `<= 1,100 tris` (single `MeshPart`) |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Default` |
| **Tags** | `["DividerCurb"]` |

## Theme & Spatial Policy (V6.6)
- **Zero Overhead Beam**: Strictly a low `3.2-stud` ground curb flanking the `40-stud` open red carpet (never spanning over the carpet).
- **100% Universal Toy-Box Neutral**: ZERO snow, ZERO Christmas motifs, ZERO Roblox characters/avatars.

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Wide, low `38-stud` dual-tone Cream Marble (`#FFFDF7` / `#E2E8F0`) & Royal Gold (`#FACC15`) segmented stone divider curb (`3.2` studs tall, `4` studs deep) with chamfered stone blocks, gold top coping strip, low square end piers with gold pyramid caps, and faceted gold diamond reliefs along the front and back faces.
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains 8 distinct azimuth views (`000°..315°` in 4×2 grid) showing the wide `38-stud` front/back at `000°`/`180°` and the narrow `4×3.2` end profile at `090°`/`270°` + diagonal 3/4 views, on pure `#FFFFFF` with flat shadowless lighting, ZERO text, and ZERO Roblox avatars.
  - `concept_r15_scale.png` shows the `38-stud` wide low curb in 3/4 view with one `5.5-stud` R15 scale reference figure standing cleanly off to the right side (~knee/hip height relative to R15).
