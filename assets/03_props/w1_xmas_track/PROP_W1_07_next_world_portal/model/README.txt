PROP_W1_07_next_world_portal — Tripo3D / Meshy & Roblox Studio Import Guide
================================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 4,800 tris, Single 1024x1024 Albedo PNG.

2. BLENDER NORMALIZATION:
   - Orient portal ring face toward -Z (+Y up, +X width).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 36.0 x 36.0 x 12.0 studs (1 Blender unit = 1 stud).
   - Optional: Separate inner vortex disc as child MeshPart for Roblox Neon / Transparency animation.
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_07_next_world_portal.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_07_next_world_portal.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(36, 36, 12)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: false, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Persistent
   - Store normalized template at: ServerStorage/AssetKit/PROP_W1_07_next_world_portal
   - SceneReconstructor.luau places W1_NEXT_WORLD_PORTAL at (0, 0, -816) via PivotTo().
