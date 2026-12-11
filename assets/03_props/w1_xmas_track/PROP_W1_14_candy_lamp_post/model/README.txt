PROP_W1_14_candy_lamp_post — Tripo3D / Meshy & Roblox Studio Import Guide
=============================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png  (curved lantern arm hanging toward viewer)
     * Right (+X): 090_right.png  (clear side profile of curved crook & hanging lantern)
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 1,100 tris, Single 512x512 Albedo PNG.

2. BLENDER NORMALIZATION:
   - Orient curved lantern overhang toward -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 4.0 x 14.0 x 4.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_14_candy_lamp_post.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_14_candy_lamp_post.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(4, 14, 4)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: false, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Default
   - Store normalized template at: ServerStorage/AssetKit/PROP_W1_14_candy_lamp_post
   - SceneReconstructor.luau mounts all 8 instances inside W1 Track via PivotTo().
