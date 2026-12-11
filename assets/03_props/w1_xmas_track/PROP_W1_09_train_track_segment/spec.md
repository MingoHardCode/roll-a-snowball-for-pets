# PROP_W1_09_train_track_segment — W1 Modular Toy Train Track Segment

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_W1_09_train_track_segment` |
| **Zone** | `w1_xmas_track` (W1 End-Zone Toy Train Loop) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P2` (Modular Track Prop) |
| **Exact Size (`size_studs`)** | `[14, 1.5, 32]` studs (`3.5m W × 0.375m H × 8.0m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at ground contact `y = 0`) |
| **Front Axis** | `-Z` (Track rails run forward along `-Z` with gentle curve) |
| **Target Tri Budget** | `<= 900 tris` |
| **CollisionFidelity** | `Box` (`CanCollide = false`) |
| **StreamingMode** | `Default` |
| **Instance Count** | `6` |
| **Tags** | `["W1TrainTrack"]` |

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Modular curved toy train track segment (`14` studs wide × `1.5` studs tall × `32` studs long) resting on a thin sculpted low-poly white snow bed (`#F8FAFC` / `#E0F2FE`), topped with evenly spaced chunky faceted honey-wood sleepers (`#D97706` / `#B45309`) and twin raised silver metallic-look SmoothPlastic toy rails (`#CBD5E1` / `#94A3B8`) with subtle gold rail-clip accents (`#FACC15`).
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains ONLY the single modular track segment on pure `#FFFFFF` with flat shadowless lighting (NO train, NO trees, NO R15 avatar, NO text).
  - `concept_r15_scale.png` verifies the low `1.5-stud` track height and `14-stud` width beside a `5.5-stud` blocky R15 avatar standing cleanly on the right side.
