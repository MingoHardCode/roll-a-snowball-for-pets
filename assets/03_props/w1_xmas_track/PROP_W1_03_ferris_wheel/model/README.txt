PROP_W1_03_ferris_wheel — Tripo3D / Meshy & Roblox Studio Import Guide
==========================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Total <= 22,000 tris across sub-MeshParts, 1024x1024 Albedo PNG.

2. BLENDER NORMALIZATION & SUB-MESH SPLIT (CRITICAL):
   - Orient wheel face normal toward -Z (+Y up, +X wheel diameter).
   - Set origin/pivot to Bottom-Center of base plinth: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale total assembly bounding box to exact Roblox dimensions: 140.0 x 192.0 x 48.0 studs.
   - Split mesh into <= 10,000 tris per object inside a single Model hierarchy:
     * Base_AFrameSupport    (<= 4,500 tris)
     * Wheel_Spokes_HubStar  (<= 8,500 tris)
     * Gondolas_Set          (<= 9,000 tris, or 8 individual gondola MeshParts)
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_03_ferris_wheel.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_03_ferris_wheel.glb
   - Import as a single Model container holding the sub-MeshParts (WorldPivot = bottom-center).
   - Scale Unit: Studs
   - Expected Model Bounding Box: Vector3.new(140, 192, 48)
   - CollisionFidelity: Enum.CollisionFidelity.Hull
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Persistent
   - Store normalized Model template at: ServerStorage/AssetKit/PROP_W1_03_ferris_wheel
   - SceneReconstructor.luau places W1_LANDMARK_FERRIS_WHEEL at (-118, 0, -882) via PivotTo().
