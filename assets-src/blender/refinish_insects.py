import argparse
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Color


SIZE = 1024
PALETTES = {
    "worker": ("354632", "789052", "B69F63", "A7D979"),
    "swift": ("582D22", "AB633C", "D6A670", "FFC269"),
    "armor": ("302833", "6D596E", "B78362", "F5AA40"),
}


def pigment(hex_color):
    rgb = bytes.fromhex(hex_color)
    return (*Color(tuple(channel / 255 for channel in rgb)).from_srgb_to_scene_linear(), 1)


class Graph:
    def __init__(self, material):
        material.use_nodes = True
        self.tree = material.node_tree
        self.tree.nodes.clear()

    def node(self, kind):
        return self.tree.nodes.new(kind)

    def feed(self, target, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, target)
        else:
            target.default_value = value

    def math(self, operation, left, right):
        node = self.node("ShaderNodeMath")
        node.operation = operation
        self.feed(node.inputs[0], left)
        self.feed(node.inputs[1], right)
        return node.outputs[0]

    def ramp(self, field, low, high, start=0, end=1):
        node = self.node("ShaderNodeMapRange")
        node.interpolation_type = "SMOOTHERSTEP"
        for socket, value in zip(node.inputs[:5], (field, low, high, start, end)):
            self.feed(socket, value)
        return node.outputs[0]

    def mix(self, amount, left, right):
        node = self.node("ShaderNodeMixRGB")
        for socket, value in zip(node.inputs, (amount, left, right)):
            self.feed(socket, value)
        return node.outputs[0]

    def noise(self, coordinates, scale, detail=2):
        node = self.node("ShaderNodeTexNoise")
        self.feed(node.inputs["Vector"], coordinates)
        node.inputs["Scale"].default_value = scale
        node.inputs["Detail"].default_value = detail
        return node.outputs["Fac"]

    def stretch(self, coordinates, scale):
        node = self.node("ShaderNodeVectorMath")
        node.operation = "MULTIPLY"
        self.feed(node.inputs[0], coordinates)
        node.inputs[1].default_value = scale
        return node.outputs["Vector"]

    def cells(self, coordinates, scale, feature):
        node = self.node("ShaderNodeTexVoronoi")
        node.feature = feature
        self.feed(node.inputs["Vector"], coordinates)
        node.inputs["Scale"].default_value = scale
        return node.outputs["Distance"]

    def bump(self, height, distance, strength=1):
        node = self.node("ShaderNodeBump")
        self.feed(node.inputs["Height"], height)
        node.inputs["Strength"].default_value = strength
        node.inputs["Distance"].default_value = distance
        return node.outputs["Normal"]

    def texture(self, image):
        node = self.node("ShaderNodeTexImage")
        node.image = image
        return node


def sculpted_finish(graph, kind, is_eye):
    dark, broad, edge, eye = map(pigment, PALETTES[kind])
    position = graph.node("ShaderNodeTexCoord").outputs["Object"]
    multiply = lambda left, right: graph.math("MULTIPLY", left, right)
    add = lambda left, right: graph.math("ADD", left, right)
    if is_eye:
        facets = graph.cells(position, 195, "DISTANCE_TO_EDGE")
        facets = graph.ramp(facets, 0.025, 0.25, 0.37, 0.79)
        lens_color = graph.mix(facets, pigment("352718"), eye)
        rough = graph.ramp(facets, 0, 1, 0.27, 0.16)
        return lens_color, 1, rough, graph.bump(facets, 0.00028, 0.32)

    geometry = graph.node("ShaderNodeNewGeometry")
    normal_axes = graph.node("ShaderNodeSeparateXYZ")
    graph.feed(normal_axes.inputs[0], geometry.outputs["Normal"])
    upper = graph.ramp(normal_axes.outputs["Z"], -0.28, 0.72, 0.13, 0.95)
    clouds = graph.noise(position, 6, 4)
    grain = graph.noise(position, 96, 2)
    pigment_mix = graph.ramp(clouds, 0.24, 0.72, 0.18, 0.94)
    base = graph.mix(multiply(pigment_mix, upper), dark, broad)

    pointiness = geometry.outputs["Pointiness"]
    rim = graph.ramp(pointiness, 0.516, 0.58)
    recessed = graph.ramp(pointiness, 0.41, 0.492)
    weathering = graph.noise(position, 31, 3)
    flaking = graph.ramp(weathering, 0.41, 0.69, 0.04, 0.95)
    worn = multiply(rim, flaking)
    stretched = graph.stretch(position, (2.0, 0.35, 3.1))
    cuts = graph.cells(stretched, 32, "DISTANCE_TO_EDGE")
    cuts = graph.ramp(cuts, 0.008, 0.063, 1, 0)
    cuts = multiply(cuts, graph.ramp(graph.noise(position, 14), 0.53, 0.68))
    base = graph.mix(add(worn, multiply(cuts, 0.28)), base, edge)

    cavities = graph.node("ShaderNodeAmbientOcclusion")
    cavities.samples = 12
    cavities.only_local = True
    cavities.inputs["Distance"].default_value = 0.16
    occlusion = graph.ramp(cavities.outputs["AO"], 0, 1, 0.31, 1)
    trapped = multiply(graph.ramp(pointiness, 0.503, 0.552), upper)
    salt = multiply(trapped, graph.ramp(weathering, 0.60, 0.76, 0, 0.79))
    base = graph.mix(salt, base, pigment("C5C0A7"))

    pores = graph.cells(position, 122, "F1")
    pits = graph.ramp(pores, 0.11, 0.37, 1, 0)
    base = graph.mix(multiply(pits, 0.27), base, dark)
    base = graph.mix(graph.ramp(recessed, 0, 1, 0.42, 0), base, pigment("211C1B"))
    if kind == "swift":
        position_axes = graph.node("ShaderNodeSeparateXYZ")
        graph.feed(position_axes.inputs[0], position)
        width = graph.math("ABSOLUTE", position_axes.outputs["X"], 0)
        stripe = graph.math("ABSOLUTE", graph.math("SUBTRACT", width, 0.16), 0)
        stripe = graph.ramp(stripe, 0.015, 0.065, 0.57, 0)
        flank = multiply(upper, graph.ramp(position_axes.outputs["Y"], -0.3, 0.37))
        base = graph.mix(multiply(stripe, multiply(flank, flaking)), base, edge)

    rough = add(graph.ramp(clouds, 0, 1, 0.37, 0.66), multiply(salt, 0.32))
    rough = graph.math("SUBTRACT", rough, multiply(worn, 0.13))
    relief = add(multiply(grain, 0.45), multiply(weathering, 0.37))
    relief = add(relief, multiply(salt, 0.31))
    relief = graph.math("SUBTRACT", relief, add(multiply(pits, 0.32), multiply(cuts, 0.19)))
    return base, occlusion, rough, graph.bump(relief, 0.010, 0.72)


def create_image(name, color_space):
    image = bpy.data.images.new(name, SIZE, SIZE, alpha=False)
    image.colorspace_settings.name = color_space
    return image


def bake_atlas(body, kind, directory):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 8
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.use_clear = True
    images = {
        "albedo": create_image(f"{kind}-albedo", "sRGB"),
        "orm": create_image(f"{kind}-orm", "Non-Color"),
        "normal": create_image(f"{kind}-normal", "Non-Color"),
    }
    materials = []
    for material in body.data.materials:
        is_eye = material.name.endswith("eyes")
        graph = Graph(material)
        albedo, occlusion, roughness, normal = sculpted_finish(graph, kind, is_eye)
        packed = graph.node("ShaderNodeCombineColor")
        graph.feed(packed.inputs["Red"], occlusion)
        graph.feed(packed.inputs["Green"], roughness)
        packed.inputs["Blue"].default_value = 0
        principled = graph.node("ShaderNodeBsdfPrincipled")
        graph.feed(principled.inputs["Normal"], normal)
        emission = graph.node("ShaderNodeEmission")
        output = graph.node("ShaderNodeOutputMaterial")
        materials.append((graph, {"albedo": albedo, "orm": packed.outputs[0]}, principled, emission, output))

    for name, image in images.items():
        for graph, channels, principled, emission, output in materials:
            graph.tree.nodes.active = graph.texture(image)
            if name == "normal":
                graph.feed(output.inputs["Surface"], principled.outputs[0])
            else:
                graph.feed(emission.inputs["Color"], channels[name])
                graph.feed(output.inputs["Surface"], emission.outputs[0])
        bpy.ops.object.bake(type="NORMAL" if name == "normal" else "EMIT")
        extension = "jpg" if name == "albedo" else "png"
        image.filepath_raw = str(directory / f"{kind}-{name}.{extension}")
        image.file_format = "JPEG" if name == "albedo" else "PNG"
        image.save(quality=88)
    return images


def use_atlas(body, images):
    settings = bpy.data.node_groups.get("glTF Material Output")
    if settings is None:
        settings = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        settings.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")

    for material in body.data.materials:
        is_eye = material.name.endswith("eyes")
        graph = Graph(material)
        output = graph.node("ShaderNodeOutputMaterial")
        principled = graph.node("ShaderNodeBsdfPrincipled")
        color = graph.texture(images["albedo"]).outputs["Color"]
        packed = graph.node("ShaderNodeSeparateColor")
        graph.feed(packed.inputs[0], graph.texture(images["orm"]).outputs["Color"])
        normal = graph.node("ShaderNodeNormalMap")
        graph.feed(normal.inputs["Color"], graph.texture(images["normal"]).outputs["Color"])
        graph.feed(principled.inputs["Base Color"], color)
        graph.feed(principled.inputs["Roughness"], packed.outputs["Green"])
        graph.feed(principled.inputs["Metallic"], packed.outputs["Blue"])
        graph.feed(principled.inputs["Normal"], normal.outputs[0])
        occlusion = graph.node("ShaderNodeGroup")
        occlusion.node_tree = settings
        graph.feed(occlusion.inputs["Occlusion"], packed.outputs["Red"])
        if is_eye:
            graph.feed(principled.inputs["Emission Color"], color)
            principled.inputs["Emission Strength"].default_value = 0.27
            principled.inputs["Coat Weight"].default_value = 0.36
            principled.inputs["Coat Roughness"].default_value = 0.16
        graph.feed(output.inputs["Surface"], principled.outputs[0])


def unwrap(body):
    eye_slots = {index for index, material in enumerate(body.data.materials) if material.name.endswith("eyes")}
    if not eye_slots:
        raise ValueError("Expected a separate eye material on the animated beetle")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="FACE")
    for is_eye in (False, True):
        bpy.ops.mesh.select_all(action="DESELECT")
        mesh = bmesh.from_edit_mesh(body.data)
        for face in mesh.faces:
            face.select_set((face.material_index in eye_slots) == is_eye)
        bmesh.update_edit_mesh(body.data)
        bpy.ops.uv.smart_project(angle_limit=math.radians(75 if not is_eye else 85), island_margin=0.015)
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = body.data.uv_layers.active.data
    for face in body.data.polygons:
        is_eye = face.material_index in eye_slots
        for index in face.loop_indices:
            coord = uv[index].uv
            if is_eye:
                coord.x = 0.445 + coord.x * 0.11
                coord.y = 0.881 + coord.y * 0.11
            else:
                coord.y = 0.009 + coord.y * 0.85


def refinish(kind, source, destination):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source), merge_vertices=True)
    body = bpy.data.objects["BugBody"]
    if not body.data.shape_keys or len(body.data.shape_keys.key_blocks) != 5:
        raise ValueError(f"{source} must include the four existing gait shapes")
    directory = destination / f"{kind}-textures"
    directory.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    unwrap(body)
    images = bake_atlas(body, kind, directory)
    use_atlas(body, images)
    bpy.ops.export_scene.gltf(
        filepath=str(destination / f"{kind}.glb"),
        export_format="GLB",
        export_vertex_color="NONE",
        export_morph=True,
        export_morph_normal=True,
        export_morph_tangent=False,
        export_animations=False,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path, help="Directory containing the animated beetle GLBs")
    parser.add_argument("destination", type=Path)
    parser.add_argument("--kind", choices=PALETTES)
    arguments = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if arguments.source.resolve() == arguments.destination.resolve():
        parser.error("Use a separate destination to preserve source models")
    for selected_kind in (arguments.kind,) if arguments.kind else PALETTES:
        refinish(selected_kind, (arguments.source / f"{selected_kind}.glb").resolve(), arguments.destination.resolve())
