PROP_YARD_07_divider_low_curb — Tripo3D / Meshy & Roblox Studio Import Guide
==============================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 1,100 tris, Single 512x512 Albedo PNG.

2. BLENDER NORMALIZATION:
   - Orient 38-stud wide curb face toward -Z (+Y up, +X width).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 38.0 x 3.2 x 4.0 studs.
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_YARD_07_divider_low_curb.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_YARD_07_divider_low_curb.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(38, 3.2, 4)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Default
   - Store normalized template at: ServerStorage/AssetKit/PROP_YARD_07_divider_low_curb
   - SceneReconstructor.luau places 2 instances at (-44.5, 0, -180) and (44.5, 0, -180) via PivotTo().
