# PROP_HUB_06_party_cup_stall — SE-A Global Party Gold Chalice Canopy Stall

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_HUB_06_party_cup_stall` |
| **Zone** | `lobby_hub` (`hub_market_se` at `(31, 0, 42)`, rot `[0, -155, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` (Wave A Hub Market Stall) |
| **Exact Size (`size_studs`)** | `[12, 12.4, 10]` studs (`3.0m W × 3.1m H × 2.5m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at world ground contact) |
| **Front Axis** | `-Z` |
| **Target Tri Budget** | `<= 5,500 tris` (single `MeshPart` or stall + separate `Neon` chalice gem trim) |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["StreetStall", "PartyAltar"]` |

## Spatial & Clearance Standard (V6.6)
- **Canopy Underside Clearance**: `>= 9.6 studs` (`2.4m`) from ground `Y = 0` to lowest scalloped awning valance so `5.5-stud` R15 players + `2.5-stud` overhead nametags never clip.
- **Peak Height Cap**: `12.4 studs` (`<= 12.8 studs / 3.2m` Hub sightline cap).
- **Front Counter Height**: `3.4 studs` (`0.85m`, R15 waist/chest height) with open 4-post layout (NO back walls).

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Open 4-post market canopy stall with a pyramidal scalloped awning, honey-wood corner posts and front service counter, and an oversized faceted Royal Gold Global Party Chalice / Trophy Cup prominently displayed on the stall platform/counter.
- **Color Palette**:
  - Striped Canopy Awning: Bright Coral-Red (`#EF4444`) & Cream White (`#FFFDF7`) alternating tent stripes with a golden finial ball at the roof peak (`SmoothPlastic`)
  - Timber Frame & Counter: Warm Honey Wood (`#D97706`) chamfered posts, trim beams, and front counter (`SmoothPlastic`)
  - Hero Party Chalice: Gleaming Amber-Gold / Royal Gold (`#F59E0B` / `#FACC15`) faceted two-handled trophy chalice with bright Sky Cyan (`#38BDF8`) faceted gem inset
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains 8 orthogonal/telephoto azimuth views (`000°..315°` in 4×2 grid) on pure `#FFFFFF` with flat shadowless lighting, ZERO text/labels, and **STRICTLY ZERO Roblox characters/avatars**.
  - `concept_r15_scale.png` shows the stall with one `5.5-stud` blocky R15 reference figure standing clearly off to the right side on the floor to verify the `12.4-stud` peak (~2.25× R15) and `>= 9.6-stud` canopy clearance.
