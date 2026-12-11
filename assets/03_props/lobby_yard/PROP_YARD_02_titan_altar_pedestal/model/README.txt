PROP_YARD_02_titan_altar_pedestal — Tripo3D / Meshy & Roblox Studio Import Guide
================================================================================

1. MULTI-VIEW UPLOAD (Tripo3D v2.5+ or Meshy Multi-View):
   - Primary 4 Cardinal Views (inside ../views_8dir/):
     * Front (-Z): 000_front.png
     * Right (+X): 090_right.png
     * Back  (+Z): 180_back.png
     * Left  (-X): 270_left.png
   - Optional Diagonal Views:
     * 045_front_right.png, 135_back_right.png, 225_back_left.png, 315_front_left.png
   - Topology: Low-Poly Stylized, Target <= 3,800 tris, Single 1024x1024 Albedo PNG.
   - STRICTLY EMPTY ON TOP: Zero dragon/pet/avatar on the pedestal; equipped Titan pet spawns at runtime.

2. BLENDER NORMALIZATION:
   - Orient front grand step / rune face to -Z (+Y up, +X right).
   - Set origin/pivot to Bottom-Center: (centerX, minY, centerZ) -> (0, 0, 0).
   - Scale bounding box to exact Roblox dimensions: 12.0 x 4.0 x 12.0 studs (1 Blender unit = 1 stud).
   - Apply All Transforms (Ctrl+A) and export as: PROP_YARD_02_titan_altar_pedestal.glb

3. ROBLOX STUDIO IMPORT:
   - Asset Manager -> Bulk Import -> Select PROP_YARD_02_titan_altar_pedestal.glb
   - Scale Unit: Studs | Expected MeshPart.Size: Vector3.new(12, 4, 12)
   - CollisionFidelity: Enum.CollisionFidelity.Hull | CanCollide: true | Anchored: true
   - ModelStreamingMode: Enum.ModelStreamingMode.Atomic
   - Store at: ServerStorage/AssetKit/PROP_YARD_02_titan_altar_pedestal
