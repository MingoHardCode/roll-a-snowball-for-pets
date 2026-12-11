PROP_HUB_06_party_cup_stall — Tripo3D / Meshy & Roblox Studio Import Guide
===========================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 5,500 tris, Single 1024x1024 Albedo PNG.
   - NOTE: Stall is modeled 100% EMPTY of Roblox NPCs/avatars (native R15 NPCs spawn in Studio).

2. BLENDER NORMALIZATION:
   - Orient front counter face to -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 12.0 x 12.4 x 10.0 studs (1 Blender unit = 1 stud).
   - Verify canopy valance bottom >= Y = 9.6 studs.
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_HUB_06_party_cup_stall.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_HUB_06_party_cup_stall.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(12, 12.4, 10)
   - DoubleSided: true (for thin canopy awning valance if single-walled)
   - CollisionFidelity: Enum.CollisionFidelity.Box (or Hull per placement override)
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Atomic
   - Store normalized template at: ServerStorage/AssetKit/PROP_HUB_06_party_cup_stall
   - SceneReconstructor.luau places HUB_STALL_SE_A at (31, 0, 42) via PivotTo().
