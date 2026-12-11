PROP_W1_09_train_track_segment — Tripo3D / Meshy & Roblox Studio Import Guide
==================================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png  (looking down the track rails along -Z)
     * Right (+X): 090_right.png  (32-stud full side profile showing sleepers & snow bed)
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 900 tris, Single 512x512 Albedo PNG.

2. BLENDER NORMALIZATION:
   - Orient track travel direction along -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 14.0 x 1.5 x 32.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_09_train_track_segment.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_09_train_track_segment.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(14, 1.5, 32)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: false, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Default
   - Store normalized template at: ServerStorage/AssetKit/PROP_W1_09_train_track_segment
   - SceneReconstructor.luau mounts all 6 instances inside W1 Track via PivotTo().
