# PROP_HUB_11_egg_red_button — NW Alcove Do-Not-Press Red Button Pedestal

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_HUB_11_egg_red_button` |
| **Zone** | `lobby_hub` (NW Outer Alcove `egg_do_not_press`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P1` (Wave B Batch B-1) |
| **Exact Size (`size_studs`)** | `[12, 8, 12]` studs (`3.0m W × 2.0m H × 3.0m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Front hazard bevel & control bezel face `-Z`) |
| **Target Tri Budget** | `<= 2,800 tris` |
| **CollisionFidelity** | `Hull` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["EasterEggTrigger", "egg_do_not_press"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Strict Zero-Avatar & Zero-Text Rule**: Modeled **100% EMPTY of Roblox characters** and **STRICTLY ZERO text** (`"DO NOT PRESS"` is handled via Studio `BillboardGui`, NEVER baked onto the 3D mesh).
- **Silhouette**: Chunky stepped octagonal cream-marble and royal-gold (`#FFFDF7` / `#FACC15`) pedestal base trimmed with bold diagonal yellow-and-charcoal (`#FACC15` / `#334155`) hazard stripes around the beveled collar, topped with an oversized glossy faceted candy-red dome button (`#EF4444` / `#DC2626`) inside a protective gold octagonal rim.
- **8-View Modeling Notes**: Pure `#FFFFFF` studio backdrop, flat shadowless diffuse lighting, ZERO text/labels/watermarks, ZERO Roblox avatars in `views_8dir_sheet.png` and `views_8dir/*.png`.
