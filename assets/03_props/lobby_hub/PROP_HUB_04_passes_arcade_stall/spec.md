# PROP_HUB_04_passes_arcade_stall — NE-A 5-Pass Open Display Canopy Stall

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_HUB_04_passes_arcade_stall` |
| **Zone** | `lobby_hub` (NE-A Quadrant) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` (Wave A Batch 1) |
| **Exact Size (`size_studs`)** | `[14, 12.0, 10]` studs (`3.5m W × 3.0m H × 2.5m D`, canopy underside `>= 9.6 studs`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (5-Pass stepped pedestal showcase faces `-Z`) |
| **Target Tri Budget** | `<= 6,500 tris` |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["StreetStall", "PassesRack"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Strict Zero-Avatar Rule**: Modeled **100% EMPTY of Roblox characters/NPCs** (`PROP_HUB_10_vendor_npc` is spawned separately at runtime using a native R15 rig).
- **Silhouette**: Wide open 4-post wooden stall frame (`>= 9.6 studs` underside clearance, zero back walls), topped with a royal-gold-and-cream-white (`#FACC15` / `#FFFDF7`) striped scalloped canopy, cream-and-gold stepped display counter/pedestals showcasing 5 oversized Toy-Box 3D pass emblems in a clean arc: ice blizzard orb (`#38BDF8`), aurora titan crown (`#7DD3FC`/`#FACC15`), golden 2x VIP trophy (`#FACC15`), twin halo/drone ring (`#34D399`), and warp diamond crystal (`#A855F7`).
- **8-View Modeling Notes**: Pure `#FFFFFF` studio backdrop, flat shadowless diffuse lighting, ZERO text/labels/watermarks, ZERO Roblox R15 avatars in `views_8dir_sheet.png` and `views_8dir/*.png`.
