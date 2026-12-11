# PROP_W1_07_next_world_portal — W1 Pre-Landmark Next World Teleport Portal Gate

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_07_next_world_portal` |
| **Zone** | `w1_xmas_track` (`w1_end_landmarks` at `(0, 0, -816)`, rot `[0, 0, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart` + `Neon` Core) |
| **Priority** | `P0` (W1 -> W2 Progression Gate) |
| **Exact Size (`size_studs`)** | `[36, 36, 12]` studs (`9.0m W × 9.0m H × 3.0m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at world `(0, 0, -816)`) |
| **Front Axis** | `-Z` (Portal ring face & swirling vortex disc face forward along `-Z`) |
| **Target Tri Budget** | `<= 4,800 tris` (outer ring `MeshPart` + optional native `Neon` energy vortex disc) |
| **CollisionFidelity** | `Box` (`CanCollide = false` for seamless walk-in teleport trigger) |
| **StreamingMode** | `Persistent` (placement) / `Atomic` (catalog template) |
| **Tags** | `["TeleportPortal"]` |

## Gameplay & Spatial Note (V6.6)
- Positioned at `fwd = 816 studs (204m)` directly ahead of the W1 end-zone landmarks (`870..882st`) so players rolling to the end of W1 can enter the `TeleportPortal` to advance to World 2 (or unlock preview). `CanCollide = false` prevents collision bounce.

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Circular low-poly magic teleport ring (`36st W × 36st H × 12st D`) crafted from faceted icy-cyan crystal segments (`#38BDF8` / `#BAE6FD`) framed by sculpted royal-gold (`#FACC15`) outer collar ribs, resting on two stepped cream-white & gold anchor pedestals (`#FFFDF7` / `#FACC15`) with top golden star/crystal crest, surrounding a luminous swirling sky-cyan magic energy vortex core (`#38BDF8` / `#7DD3FC` `Neon`).
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains ONLY the portal arch & swirling cyan disc core on pure `#FFFFFF` with flat shadowless lighting (ZERO floating particles outside the ring, ZERO text, ZERO R15 avatars).
  - `concept_r15_scale.png` shows the `36-stud` tall portal (~6.5× taller than R15) with one `5.5-stud` R15 avatar standing off to the right side for scale.
