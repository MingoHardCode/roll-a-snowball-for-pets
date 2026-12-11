# PROP_HUB_08_top3_podium_stall — SW-A Top-3 Honor Podium Canopy Stall

| Property | Value |
| :--- | :--- |
| **Asset ID** | `PROP_HUB_08_top3_podium_stall` |
| **Zone** | `lobby_hub` (`hub_market_sw` at `(-32, 0, 42)`, rot `[0, 155, 0]`) |
| **Build Type** | `mesh_tripo_meshy` (Tripo3D / Meshy Multi-View `.glb` -> Roblox `MeshPart`) |
| **Priority** | `P0` (Wave A Hub Market Stall) |
| **Exact Size (`size_studs`)** | `[14, 12.4, 10]` studs (`3.5m W × 3.1m H × 2.5m D`) |
| **Pivot** | `bottom_center` (`(0, minY, 0)` at world ground contact) |
| **Front Axis** | `-Z` |
| **Target Tri Budget** | `<= 5,500 tris` (single `MeshPart`) |
| **CollisionFidelity** | `Box` (`CanCollide = true`) |
| **StreamingMode** | `Atomic` |
| **Tags** | `["StreetStall", "LeaderboardPodium"]` |

## Spatial & Character Policy (V6.6)
- **STRICTLY ZERO Roblox Avatars**: All 3 podium tiers (`#1` center, `#2` left, `#3` right) are modeled **100% EMPTY**. Live Top-3 leaderboard players are spawned dynamically in Roblox Studio using native `Players:CreateHumanoidModelFromDescription`.
- **Canopy Underside Clearance**: `>= 9.6 studs` (`2.4m`) so standing/podium R15 avatars + overhead leaderboard nametags fit cleanly under the canopy.
- **Peak Height Cap**: `12.4 studs` (`<= 12.8 studs / 3.2m` Hub sightline cap).

## Visual & Material Specification (V6.6 Toy-Box Standard)
- **Silhouette**: Open 4-post market canopy stall (`14` studs wide) housing an **EMPTY** 3-tier stepped honor podium (`#1` center tallest at `~2.8 st`, `#2` left at `~2.0 st`, `#3` right at `~1.4 st`) plus a giant faceted Royal Gold champion trophy cup displayed beside/behind the podium steps under the open striped awning.
- **Color Palette**:
  - Striped Canopy Awning: Bright Sky Cyan (`#38BDF8`) & Cream White (`#FFFDF7`) alternating tent stripes with Royal Gold peak finial (`SmoothPlastic`)
  - Timber Frame: Warm Honey Wood (`#D97706`) 4 corner posts and roof trim beams (`SmoothPlastic`)
  - 3-Tier Honor Podium: Cream Marble (`#FFFDF7`) stepped blocks with Royal Gold (`#FACC15`) trim molding and gold/silver/bronze faceted star plaques (`SmoothPlastic`)
  - Giant Champion Trophy: Royal Gold (`#FACC15`) faceted cup with cyan diamond gem inset
- **8-View Modeling Notes**:
  - `views_8dir_sheet.png` contains 8 orthogonal/telephoto azimuth views (`000°..315°` in 4×2 grid) on pure `#FFFFFF` with flat shadowless lighting, ZERO text/labels, and **STRICTLY ZERO Roblox characters/avatars** on the podium or around the stall.
  - `concept_r15_scale.png` shows the empty podium stall with one `5.5-stud` blocky R15 reference figure standing clearly off to the right side on the floor for height scale verification.
