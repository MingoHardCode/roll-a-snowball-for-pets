PROP_W1_01_candy_cane_mid_arch — Tripo3D / Meshy & Roblox Studio Import Guide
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
   - Orient arch face normal toward -Z (+Y up, +X span).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 76.0 x 48.0 x 10.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_01_candy_cane_mid_arch.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_01_candy_cane_mid_arch.glb
   - Scale Unit: Studs
   - Expected MeshPart.Size: Vector3.new(76, 48, 10)
   - CollisionFidelity: Enum.CollisionFidelity.Box
   - CanCollide: false, Anchored: true (snowballs must roll freely underneath)
   - ModelStreamingMode: Enum.ModelStreamingMode.Persistent (or Atomic)
   - Store normalized template at: ServerStorage/AssetKit/PROP_W1_01_candy_cane_mid_arch
   - SceneReconstructor.luau places W1_CANDY_CANE_MID_ARCH at (0, 0, -544) via PivotTo().
