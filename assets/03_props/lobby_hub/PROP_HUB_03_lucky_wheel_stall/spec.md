# PROP_HUB_03_lucky_wheel_stall — NW-B 8-Sector Lucky Wheel Canopy Stall

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_HUB_03_lucky_wheel_stall` |
| **Zone** | `lobby_hub` (NW-B Quadrant) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` (Wave A Batch 1) |
| **Exact Size (`size_studs`)** | `[12, 12.4, 10]` studs (`3.0m W × 3.1m H × 2.5m D`, canopy underside `>= 9.6 studs`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Customer counter & upright 8-sector rainbow wheel face `-Z`) |
| **Target Tri Budget** | `<= 6,000 tris` |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["StreetStall", "PolicyServiceGate"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Strict Zero-Avatar Rule**: Modeled **100% EMPTY of Roblox characters/NPCs** (`PROP_HUB_10_vendor_npc` is spawned separately at runtime using a native R15 rig).
- **Silhouette**: Open 4-post wooden stall frame (`>= 9.6 studs` underside clearance, zero back walls), topped with a sky-cyan-and-cream-white (`#38BDF8` / `#FFFDF7`) striped scalloped canopy, honey-wood counter (`~3.4 studs` waist height) holding glowing 2x potion bottles & ticket crate, paired with an upright `8-stud` tall 8-sector candy rainbow Lucky Wheel (`#EF4444`, `#FACC15`, `#34D399`, `#38BDF8`, `#A855F7`, `#FB7185`, `#F97316`, `#22D3EE`) mounted on a royal-gold (`#FACC15`) stand.
- **8-View Modeling Notes**: Pure `#FFFFFF` studio backdrop, flat shadowless diffuse lighting, ZERO text/labels/numbers/watermarks, ZERO Roblox R15 avatars in `views_8dir_sheet.png` and `views_8dir/*.png`.
