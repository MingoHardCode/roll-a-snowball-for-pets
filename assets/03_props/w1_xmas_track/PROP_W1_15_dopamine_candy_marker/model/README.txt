PROP_W1_15_dopamine_candy_marker — Tripo3D / Meshy & Roblox Studio Import Guide
===================================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png  (broad candy face with left/right twisted wrapper ends)
     * Right (+X): 090_right.png  (end-on profile looking into right wrapper cone)
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 650 tris, Single 512x512 Albedo PNG.

2. BLENDER NORMALIZATION:
   - Orient twisted wrapper ends along X-axis so broad striped face points toward -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 5.0 x 5.0 x 5.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_15_dopamine_candy_marker.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_15_dopamine_candy_marker.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(5, 5, 5)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: false, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Default
   - Store normalized template at: ServerStorage/AssetKit/PROP_W1_15_dopamine_candy_marker
   - SceneReconstructor.luau mounts all 8 instances inside W1 Track via PivotTo().
