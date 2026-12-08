"""Convert a GLB exported for the web game into a Cocos-compatible GLB.

The existing Bug Tide models use Draco mesh compression and WebP textures.
Cocos Creator 3.8.8 imports the geometry but rejects the embedded WebP images,
so this script re-saves the textures as JPEG/PNG and disables Draco on export.

Usage:
  Blender -b --python convert-for-cocos.py -- input.glb output.glb 1024
"""

import os
import sys

import bpy


def main() -> None:
    args = sys.argv[sys.argv.index("--") + 1:]
    source, destination = args[0], args[1]
    max_dimension = int(args[2]) if len(args) > 2 else 1024

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=source)

    texture_dir = os.path.join(
        os.path.dirname(destination),
        f"textures_{os.path.splitext(os.path.basename(destination))[0]}",
    )
    os.makedirs(texture_dir, exist_ok=True)

    for index, image in enumerate(list(bpy.data.images)):
        if image.type == "RENDER_RESULT":
            continue

        width, height = image.size
        if max(width, height) > max_dimension:
            scale = max_dimension / max(width, height)
            image.scale(max(1, int(width * scale)), max(1, int(height * scale)))

        is_normal = "normal" in image.name.lower()
        extension = "PNG" if is_normal else "JPEG"
        path = os.path.join(texture_dir, f"{index:02d}.{extension.lower()}")
        image.filepath_raw = path
        image.file_format = extension
        if extension == "JPEG":
            try:
                image.quality = 88
            except AttributeError:
                pass
        image.save()

        replacement = bpy.data.images.load(path, check_existing=False)
        replacement.name = f"{image.name}_cocos"
        for material in bpy.data.materials:
            if not material.use_nodes:
                continue
            for node in material.node_tree.nodes:
                if node.type == "TEX_IMAGE" and node.image == image:
                    node.image = replacement

    bpy.ops.export_scene.gltf(
        filepath=destination,
        export_format="GLB",
        export_image_format="AUTO",
        export_draco_mesh_compression_enable=False,
        export_apply=True,
    )
    print(f"Converted {source} -> {destination} ({os.path.getsize(destination)} bytes)")


if __name__ == "__main__":
    main()
