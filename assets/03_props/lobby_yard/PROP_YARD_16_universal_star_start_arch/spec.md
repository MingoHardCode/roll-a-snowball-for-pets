# PROP_YARD_16_universal_star_start_arch — 62m Universal Cream-Gold Star Start Arch

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_YARD_16_universal_star_start_arch` |
| **Zone** | `lobby_yard` (`yard_apron` at `(0, 0, -248)` on canonical `Arm_0`, rot `[0, 0, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` (Wave A Cross-Zone Anchor Hero) |
| **Exact Size (`size_studs`)** | `[108, 72, 12]` studs (`27.0m W × 18.0m H × 3.0m D`) |
| **Inner Clear Opening** | `88 studs` wide (`x ∈ [-44, +44]`), `~56 studs` inner crown height (`> 52st` snowball) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at world `(0, 0, -248)`) |
| **Front Axis** | `-Z` |
| **Target Tri Budget** | `<= 7,500 tris` (single `MeshPart` + optional native `Neon` inner cyan arc trim) |
| **CollisionFidelity** | `Box` (`CanCollide = false` strictly enforced on all arch geometry) |
| **StreamingMode** | `Persistent` |
| **Tags** | `["StartArchVisual"]` |

## Gameplay & Visual Policy (V6.6)
- **100% Universal Toy-Box Neutral**: Zero Christmas candy stripes, zero red/green holiday motifs, so the identical Start Arch seamlessly bridges `Arm_0..3` into any future world theme (Xmas, Candy, Lava, Galaxy).
- **Non-Collidable Passage**: `CanCollide = false` on all visual parts so `52-stud` giant snowballs pass smoothly through the `88-stud` inner span without physics snagging.

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Monumental wide-span ceremonial arch (`108st W × 72st H × 12st D`) resting on two sturdy stepped Cream Marble piers (`10st` wide each, leaving `88st` clear walk-through gap), bridged by a thick sweeping semicircular cream marble arch ring, crowned at apex by a massive faceted 3D Royal Gold 5-pointed star flanked by angled golden wing crests.
- **Color Palette**:
  - Stone Piers & Arch Ring: Cream Marble (`#FFFDF7`) & Light Platinum (`#E2E8F0`) stepped blocks (`SmoothPlastic`)
  - Royal Trim, Star & Wings: Faceted Royal Gold (`#FACC15`) base moldings, pier bands, diamond insets, crown star, and swept wing crests (`SmoothPlastic`)
  - Inner Rim & Pier Finials: Glowing Sky Cyan (`#38BDF8`) smooth neon inner arch strip and faceted cyan crystal pier finials (`Neon` / `SmoothPlastic`)
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains 8 orthogonal/telephoto azimuth views (`000°..315°` in 4×2 grid) on pure `#FFFFFF` with flat shadowless lighting, ZERO text/labels, and ZERO Roblox characters.
  - `concept_r15_scale.png` shows the monumental `72-stud` tall arch (`108-stud` wide) with one tiny `5.5-stud` R15 reference figure standing off to the right side (~13× taller than R15) to verify true colossal scale.
