# PROP_W1_06_chimney_cannon — Snow-Topped Brick Chimney Cannon (W1 Xmas Pilot)

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_06_chimney_cannon` |
| **Zone** | `w1_xmas_track` (Mid-Track Easter Egg `egg_chimney_cannon`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` (Wave C W1 Viral Easter Egg Hero) |
| **Exact Size (`size_studs`)** | `[14, 18, 14]` studs (`3.5m W × 4.5m H × 3.5m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Cannon barrel aims forward along `-Z` at ~45° upward elevation) |
| **Target Tri Budget** | `<= 5,500 tris` |
| **CollisionFidelity** | `Hull` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["EasterEggTrigger", "ChimneyCannon", "W1Prop"]` |

## Gameplay & Spatial Note (V6.6 / R-08)
- Launches players along a **same-track forward rainbow stunt arc** (`fwd = 480 -> 740 studs`) cleanly clearing the `170m (680 studs)` fragile ice wall without ever throwing backwards or crossing tracks.

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Chunky square faceted red-brick chimney base (`#EF4444` / `#DC2626` bricks with `#FEF3C7` cream mortar & cream stone collar trim), crowned with a thick sculpted puffy white snow cap (`#F8FAFC` / `#E0F2FE`), and a bold angled dark-slate faceted iron cannon barrel (`#475569` / `#334155` with `#94A3B8` muzzle ring) pointing forward-upward (`-Z / +Y`).
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains ONLY the chimney cannon prop on pure `#FFFFFF` with flat shadowless lighting (NO floating snowball projectile in mid-air, NO sparkles, NO R15 avatar).
  - `concept_r15_scale.png` verifies the `18-stud` chimney cannon height (~3.27× taller than the `5.5-stud` R15 avatar standing beside it).
