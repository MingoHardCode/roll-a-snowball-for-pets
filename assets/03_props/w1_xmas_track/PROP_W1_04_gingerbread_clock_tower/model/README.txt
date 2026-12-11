PROP_W1_04_gingerbread_clock_tower — Tripo3D / Meshy & Roblox Studio Import Guide
===================================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Total <= 24,000 tris across sub-MeshParts, 1024x1024 Albedo PNG.

2. BLENDER NORMALIZATION & SUB-MESH SPLIT (CRITICAL):
   - Orient clock face & golden entrance doors toward -Z (+Y up, +X width).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale total assembly bounding box to exact Roblox dimensions: 96.0 x 200.0 x 84.0 studs.
   - Split mesh into <= 10,000 tris per object inside a single Model hierarchy:
     * Base_GingerbreadBody    (<= 8,500 tris)
     * Roof_IcingSnowTrim      (<= 6,500 tris)
     * ClockFace_And_Hands     (<= 5,000 tris)
     * Windows_Doors_Emissive  (<= 4,000 tris)
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_W1_04_gingerbread_clock_tower.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_W1_04_gingerbread_clock_tower.glb
   - Import as a single Model container holding the 4 sub-MeshParts (WorldPivot = bottom-center).
   - Scale Unit: Studs
   - Expected Model Bounding Box: Vector3.new(96, 200, 84)
   - CollisionFidelity: Enum.CollisionFidelity.Box (or Hull)
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Persistent
   - Store normalized Model template at: ServerStorage/AssetKit/PROP_W1_04_gingerbread_clock_tower
   - SceneReconstructor.luau places W1_LANDMARK_CLOCK_TOWER at (112, 0, -870) via PivotTo().
