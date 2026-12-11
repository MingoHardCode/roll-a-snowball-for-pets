"""
blender_normalize_batch.py
Headless Blender 3.6+ / 4.x batch normalizer for Tripo3D / Meshy raw exports.

Reads assets/02_prop_catalog/prop_catalog.json, scans each active prop's model/
directory for `<asset_id>_raw.glb` / `<asset_id>_raw.fbx` (or `raw.glb`/`raw.fbx`),
and outputs a Roblox-ready `model/<asset_id>.glb` with:
  - Front aligned to -Z (+Y Up, +X Right)
  - Origin snapped to bottom_center (centerX, minY, centerZ) == (0, 0, 0)
  - Bounding box scaled 1 unit = 1 stud to prop_catalog.json size_studs
  - Automatic Decimate pass when tris > tri_budget on single-MeshPart assets
  - Clean Toy-Box SmoothPlastic BSDF (strips Normal/Roughness/Metallic maps)

Usage (Windows PowerShell):
  blender --background --python assets/04_scene_layout/blender_normalize_batch.py -- --yaw 180
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
from pathlib import Path
from typing import Dict, List, Tuple

import bpy
from mathutils import Vector

ZONE_TO_FOLDER: Dict[str, str] = {
    "lobby_hub": "lobby_hub",
    "player_yard": "lobby_yard",
    "w1_xmas_track": "w1_xmas_track",
    "boss_arena": "boss_arena",
}

MULTI_PART_SPLIT_IDS = {
    "PROP_W1_03_ferris_wheel",
    "PROP_W1_04_gingerbread_clock_tower",
    "PROP_BOSS_03_candy_ice_dragon",
}

DEFERRED_IDS = {
    "PROP_BOSS_01_countdown_arch",
    "PROP_BOSS_02_bridge_rail",
    "PROP_BOSS_04_ice_crystal_cluster",
}


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    user_args = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser(description="Normalize Tripo3D raw models for Roblox Studio.")
    parser.add_argument("--yaw", type=float, default=180.0, help="Z-up yaw degrees to align front to -Z (default: 180)")
    parser.add_argument("--fit-exact", action="store_true", help="Non-uniformly fit exact [W,H,D] instead of uniform height-fit")
    parser.add_argument("--no-decimate", action="store_true", help="Skip automatic Decimate modifier when over tri_budget")
    parser.add_argument("--overwrite", action="store_true", help="Re-export even if <asset_id>.glb already exists")
    parser.add_argument("--only", type=str, default="", help="Process only one matching asset_id")
    return parser.parse_args(user_args)


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_raw(file_path: Path) -> None:
    ext = file_path.suffix.lower()
    if ext in {".glb", ".gltf"}:
        bpy.ops.import_scene.gltf(filepath=str(file_path))
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=str(file_path))
    else:
        raise ValueError(f"Unsupported input extension: {ext}")


def remove_non_meshes() -> List[bpy.types.Object]:
    meshes: List[bpy.types.Object] = []
    for obj in list(bpy.context.scene.objects):
        if obj.type == "MESH":
            meshes.append(obj)
        else:
            bpy.data.objects.remove(obj, do_unlink=True)
    return meshes


def join_meshes(meshes: List[bpy.types.Object], name: str) -> List[bpy.types.Object]:
    if len(meshes) <= 1:
        if meshes:
            meshes[0].name = name
        return meshes
    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    meshes[0].name = name
    return [meshes[0]]


def apply_all_transforms(objs: List[bpy.types.Object]) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def compute_world_bounds(objs: List[bpy.types.Object]) -> Tuple[Vector, Vector]:
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_v = Vector((math.inf, math.inf, math.inf))
    max_v = Vector((-math.inf, -math.inf, -math.inf))
    for obj in objs:
        eval_obj = obj.evaluated_get(depsgraph)
        for corner in eval_obj.bound_box:
            wc = eval_obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)
    return min_v, max_v


def count_tris(objs: List[bpy.types.Object]) -> int:
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in objs:
        eval_obj = obj.evaluated_get(depsgraph)
        mesh = eval_obj.to_mesh()
        mesh.calc_loop_triangles()
        total += len(mesh.loop_triangles)
        eval_obj.to_mesh_clear()
    return total


def strip_heavy_pbr_maps(objs: List[bpy.types.Object]) -> None:
    for obj in objs:
        for mat in obj.data.materials:
            if not mat or not mat.use_nodes or not mat.node_tree:
                continue
            nodes = mat.node_tree.nodes
            links = mat.node_tree.links
            bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
            if not bsdf:
                continue
            for sock_name in ("Normal", "Roughness", "Metallic", "Specular IOR Level", "Coat Weight"):
                sock = bsdf.inputs.get(sock_name)
                if sock and sock.is_linked:
                    for link in list(sock.links):
                        links.remove(link)
            if "Roughness" in bsdf.inputs:
                bsdf.inputs["Roughness"].default_value = 0.5
            if "Metallic" in bsdf.inputs:
                bsdf.inputs["Metallic"].default_value = 0.0


def normalize_prop(raw_path: Path, out_path: Path, prop: dict, args: argparse.Namespace) -> str:
    clear_scene()
    import_raw(raw_path)
    meshes = remove_non_meshes()
    if not meshes:
        return "ERR: no mesh objects found"

    asset_id = prop["asset_id"]
    if asset_id not in MULTI_PART_SPLIT_IDS:
        meshes = join_meshes(meshes, asset_id)

    # Rotate around Blender Z-up axis if needed so prop front faces -Y in Blender (exports as -Z in glTF)
    if abs(args.yaw) > 1e-4:
        rad = math.radians(args.yaw)
        for m in meshes:
            m.rotation_euler[2] += rad
        apply_all_transforms(meshes)

    # Note: In Blender Z-up before glTF Y-up export:
    #   Blender +X -> glTF +X, Blender +Z -> glTF +Y (up), Blender +Y -> glTF -Z (front)
    # Snap bottom-center in Blender coords: (centerX, centerY, minZ) -> (0, 0, 0)
    min_v, max_v = compute_world_bounds(meshes)
    cur_size = max_v - min_v
    if cur_size.z <= 1e-5:
        return "ERR: degenerate Z height"

    cx = (min_v.x + max_v.x) * 0.5
    cy = (min_v.y + max_v.y) * 0.5
    for m in meshes:
        m.location.x -= cx
        m.location.y -= cy
        m.location.z -= min_v.z
    apply_all_transforms(meshes)

    # Scale to exact size_studs [W (X), H (glTF Y = Blender Z), D (glTF Z = Blender Y)]
    tw, th, td = prop["size_studs"]
    if args.fit_exact and cur_size.x > 1e-5 and cur_size.y > 1e-5:
        sx, sy, sz = tw / cur_size.x, td / cur_size.y, th / cur_size.z
        for m in meshes:
            m.scale = (sx, sy, sz)
    else:
        uni = th / cur_size.z
        for m in meshes:
            m.scale = (uni, uni, uni)
    apply_all_transforms(meshes)

    # Re-snap minZ == 0
    min_v2, max_v2 = compute_world_bounds(meshes)
    for m in meshes:
        m.location.z -= min_v2.z
    apply_all_transforms(meshes)

    budget = int(prop.get("tri_budget", 5000))
    tris = count_tris(meshes)
    if not args.no_decimate and asset_id not in MULTI_PART_SPLIT_IDS and tris > budget and tris > 0:
        ratio = max(0.05, min(1.0, (budget * 0.96) / tris))
        for m in meshes:
            mod = m.modifiers.new(name="BudgetDecimate", type="DECIMATE")
            mod.ratio = ratio
            bpy.context.view_layer.objects.active = m
            bpy.ops.object.modifier_apply(modifier=mod.name)
        tris = count_tris(meshes)

    strip_heavy_pbr_maps(meshes)
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
    )

    final_w = max_v2.x - min_v2.x
    final_h = max_v2.z - min_v2.z
    final_d = max_v2.y - min_v2.y
    warn_tag = " [WARN: >10k/part]" if (asset_id not in MULTI_PART_SPLIT_IDS and tris > 10000) else ""
    return f"OK size=({final_w:.1f},{final_h:.1f},{final_d:.1f}) tris={tris}/{budget}{warn_tag}"


def find_raw_file(model_dir: Path, asset_id: str) -> Path | None:
    candidates = [
        model_dir / f"{asset_id}_raw.glb",
        model_dir / f"{asset_id}_raw.fbx",
        model_dir / "raw.glb",
        model_dir / "raw.fbx",
    ]
    for c in candidates:
        if c.is_file():
            return c
    return None


def main() -> None:
    args = parse_args()
    script_dir = Path(__file__).resolve().parent
    assets_dir = script_dir.parent
    catalog_path = assets_dir / "02_prop_catalog" / "prop_catalog.json"

    props = json.loads(catalog_path.read_text(encoding="utf-8"))["props"]
    active = [
        p
        for p in props
        if p.get("build_type") == "mesh_tripo_meshy" and p["asset_id"] not in DEFERRED_IDS
    ]
    if args.only:
        active = [p for p in active if args.only in p["asset_id"]]

    processed = 0
    skipped = 0
    for prop in active:
        asset_id = prop["asset_id"]
        zf = ZONE_TO_FOLDER[prop["zone"]]
        model_dir = assets_dir / "03_props" / zf / asset_id / "model"
        raw_path = find_raw_file(model_dir, asset_id)
        out_path = model_dir / f"{asset_id}.glb"
        if raw_path is None:
            skipped += 1
            continue
        if out_path.is_file() and not args.overwrite:
            print(f"SKIP (exists): {asset_id}")
            skipped += 1
            continue
        status = normalize_prop(raw_path, out_path, prop, args)
        print(f"{asset_id}: {status}")
        processed += 1

    print(f"\nBatch normalize complete: processed={processed}, skipped={skipped}, active_total={len(active)}")


if __name__ == "__main__":
    main()
