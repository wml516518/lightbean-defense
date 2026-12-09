"""Prepare a CC0 Poly Haven glTF asset for the Cocos WebGL build.

The source scans are far too dense for a mobile H5 game. This script imports
the glTF in Blender, reduces the triangle count, caps texture resolution, and
exports a self-contained GLB with tangents for normal-mapped materials.

Usage:
  Blender -b --python prepare-polyhaven-asset.py -- input.gltf output.glb 40000 512 [strip-material-prefix]
"""

import os
import shutil
import sys

import bmesh
import bpy


def main() -> None:
    args = sys.argv[sys.argv.index("--") + 1:]
    source, destination = args[0], args[1]
    target_triangles = int(args[2]) if len(args) > 2 else 40000
    texture_limit = int(args[3]) if len(args) > 3 else 512
    strip_material = args[4] if len(args) > 4 else ""

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=source)

    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if strip_material:
        for obj in meshes:
            slots = [index for index, material in enumerate(obj.data.materials)
                     if material and material.name == strip_material]
            if not slots:
                continue
            edit_mesh = bmesh.new()
            edit_mesh.from_mesh(obj.data)
            # Poly Haven tree scans share a trunk material with a flat capture
            # base. Remove only faces that sit entirely against the ground.
            faces = [
                face for face in edit_mesh.faces
                if face.material_index in slots
                and max(vertex.co.z for vertex in face.verts) < 0.18
            ]
            bmesh.ops.delete(edit_mesh, geom=faces, context="FACES")
            edit_mesh.to_mesh(obj.data)
            edit_mesh.free()

    triangles = 0
    for obj in meshes:
        obj.data.calc_loop_triangles()
        triangles += len(obj.data.loop_triangles)

    if target_triangles > 0 and triangles > target_triangles:
        ratio = target_triangles / triangles
        for obj in meshes:
            modifier = obj.modifiers.new(name="CocosLOD", type="DECIMATE")
            modifier.decimate_type = "COLLAPSE"
            modifier.ratio = ratio
            modifier.use_collapse_triangulate = True
            bpy.context.view_layer.objects.active = obj
            obj.select_set(True)
            bpy.ops.object.modifier_apply(modifier=modifier.name)
            obj.select_set(False)

    for material in bpy.data.materials:
        if not material.use_nodes:
            continue
        for node in material.node_tree.nodes:
            if node.type != "BSDF_PRINCIPLED":
                continue
            node.inputs["Roughness"].default_value = 0.88
            node.inputs["Metallic"].default_value = 0.0
            for socket_name in ("Roughness", "Metallic"):
                socket = node.inputs.get(socket_name)
                if socket and socket.is_linked:
                    for link in list(socket.links):
                        material.node_tree.links.remove(link)

    texture_dir = os.path.join(os.path.dirname(destination), ".polyhaven-textures")
    os.makedirs(texture_dir, exist_ok=True)
    for index, image in enumerate(list(bpy.data.images)):
        if image.type == "RENDER_RESULT" or not image.has_data:
            continue
        width, height = image.size
        if max(width, height) > texture_limit:
            scale = texture_limit / max(width, height)
            image.scale(max(1, round(width * scale)), max(1, round(height * scale)))
        name = image.name.lower()
        extension = "PNG" if "normal" in name or "nor_" in name or image.channels == 4 else "JPEG"
        path = os.path.join(texture_dir, f"{index:02d}.{extension.lower()}")
        image.filepath_raw = path
        image.file_format = extension
        image.save()
        replacement = bpy.data.images.load(path, check_existing=False)
        replacement.name = image.name
        for material in bpy.data.materials:
            if not material.use_nodes:
                continue
            for node in material.node_tree.nodes:
                if node.type == "TEX_IMAGE" and node.image == image:
                    node.image = replacement

    os.makedirs(os.path.dirname(destination), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=destination,
        export_format="GLB",
        export_image_format="AUTO",
        export_draco_mesh_compression_enable=False,
        export_tangents=True,
        export_apply=True,
    )
    shutil.rmtree(texture_dir, ignore_errors=True)

    final_triangles = 0
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        obj.data.calc_loop_triangles()
        final_triangles += len(obj.data.loop_triangles)
    print(
        f"Prepared {source} -> {destination}: "
        f"{triangles} -> {final_triangles} triangles, "
        f"textures <= {texture_limit}px, {os.path.getsize(destination)} bytes"
    )


if __name__ == "__main__":
    main()
