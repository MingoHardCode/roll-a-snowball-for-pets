PROP_BOSS_03_candy_ice_dragon — Tripo3D / Meshy & Roblox Studio Import Guide
===========================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Total <= 18,000 tris across sub-MeshParts, 1024x1024 Albedo PNG.

2. BLENDER NORMALIZATION & SUB-MESH SPLIT (CRITICAL):
   - Orient dragon front (-Z) facing forward (+Y up, +X right).
   - Set origin/pivot to Bottom-Center of the circular base: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale total assembly bounding box to exact Roblox dimensions: 48.0 x 80.0 x 52.0 studs.
   - Split mesh into <= 10,000 tris per object inside a single Model hierarchy:
     * Base_IceGoldPedestal (<= 3,000 tris)
     * Body_Torso_Head      (<= 7,500 tris)
     * Wings_LeftRight      (<= 4,500 tris)
     * Tail_SpineCrystals   (<= 3,000 tris)
   - Apply All Transforms (Ctrl+A) and export as:
     PROP_BOSS_03_candy_ice_dragon.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_BOSS_03_candy_ice_dragon.glb
   - Import as a single Model container holding the 4 sub-MeshParts (WorldPivot = bottom-center).
   - Scale Unit: Studs
   - Expected Model Bounding Box: Vector3.new(48, 80, 52)
   - CollisionFidelity: Enum.CollisionFidelity.Hull
   - CanCollide: true, Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Persistent
   - Store normalized Model template at: ServerStorage/AssetKit/PROP_BOSS_03_candy_ice_dragon
   - SceneReconstructor.luau places BOSS_CANDY_ICE_DRAGON at (208, 0, -208) rot (0, 135, 0) via PivotTo().
