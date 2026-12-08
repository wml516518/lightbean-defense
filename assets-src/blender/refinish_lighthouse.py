"""Add surface relief and lantern emission to the approved textured lighthouse GLB."""

import argparse
from io import BytesIO
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def read_glb(source):
    data = source.read_bytes()
    json_length, json_type = struct.unpack_from("<I4s", data, 12)
    bin_length, bin_type = struct.unpack_from("<I4s", data, 20 + json_length)
    if data[:4] != b"glTF" or json_type != b"JSON" or bin_type != b"BIN\x00":
        raise ValueError("Expected a glTF 2.0 binary asset")
    binary_start = 28 + json_length
    return json.loads(data[20:20 + json_length]), bytearray(data[binary_start:binary_start + bin_length])


def buffer_view(document, binary, index):
    view = document["bufferViews"][index]
    start = view.get("byteOffset", 0)
    return binary[start:start + view["byteLength"]]


def read_image(document, binary, texture_index):
    image = document["images"][document["textures"][texture_index]["source"]]
    return Image.open(BytesIO(buffer_view(document, binary, image["bufferView"]))).convert("RGB")


def read_accessor(document, binary, index, width):
    accessor = document["accessors"][index]
    data = buffer_view(document, binary, accessor["bufferView"])
    dtype = {5123: "<u2", 5126: "<f4"}[accessor["componentType"]]
    return np.frombuffer(data, dtype, accessor["count"] * width, accessor.get("byteOffset", 0)).reshape(-1, width)


def append_texture(document, binary, image, name, quality):
    stream = BytesIO()
    image.save(stream, format="JPEG", quality=quality, subsampling=0, optimize=True)
    payload = stream.getvalue()
    binary.extend(b"\x00" * (-len(binary) % 4))
    view_index = len(document["bufferViews"])
    image_index = len(document["images"])
    texture_index = len(document["textures"])
    document["bufferViews"].append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(payload)})
    document["images"].append({"bufferView": view_index, "mimeType": "image/jpeg", "name": name})
    document["textures"].append({"sampler": 0, "source": image_index})
    binary.extend(payload)
    return texture_index


def lighthouse_mesh(document, binary):
    primitive = document["meshes"][0]["primitives"][0]
    attributes = primitive["attributes"]
    positions = read_accessor(document, binary, attributes["POSITION"], 3)
    uv = read_accessor(document, binary, attributes["TEXCOORD_0"], 2)
    faces = read_accessor(document, binary, primitive["indices"], 1).reshape(-1, 3)
    return positions, uv, faces, attributes["NORMAL"]


def smooth_normals(document, binary, positions, faces, normal_index):
    accessor = document["accessors"][normal_index]
    view = document["bufferViews"][accessor["bufferView"]]
    raw = read_accessor(document, binary, normal_index, 3)
    _, vertex_groups = np.unique(np.round(positions, 5), axis=0, return_inverse=True)
    areas = np.linalg.norm(np.cross(positions[faces[:, 1]] - positions[faces[:, 0]], positions[faces[:, 2]] - positions[faces[:, 0]]), axis=1)
    weight = np.zeros(len(positions), dtype=np.float32)
    np.add.at(weight, faces.ravel(), np.repeat(np.maximum(areas, 1e-7) ** 0.52, 3))
    neighbors = [[] for _ in range(int(vertex_groups.max()) + 1)]
    for index, group in enumerate(vertex_groups):
        neighbors[group].append(index)
    smoothed = raw.copy()
    for group in neighbors:
        if len(group) < 2:
            continue
        candidates = raw[group]
        alignment = candidates @ candidates.T
        influence = np.clip((alignment - 0.44) / 0.56, 0, 1) * weight[group][None, :]
        average = influence @ candidates
        lengths = np.linalg.norm(average, axis=1)
        valid = lengths > 0
        smoothed[np.asarray(group)[valid]] = average[valid] / lengths[valid, None]
    start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    binary[start:start + smoothed.nbytes] = smoothed.astype("<f4").tobytes()


def lantern_mask(positions, uv, faces, size):
    centers = positions[faces].mean(axis=1)
    height = centers[:, 1]
    radius = np.hypot(centers[:, 0], centers[:, 2])
    glass = faces[(height > 7.24) & (height < 7.87) & (radius < 0.94)]
    mask = Image.new("L", size)
    draw = ImageDraw.Draw(mask)
    for triangle in uv[glass] * np.asarray(size):
        draw.polygon([tuple(vertex) for vertex in triangle], fill=255)
    return np.asarray(mask.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.7)), dtype=np.float32) / 255


def surface_normal(albedo, mask):
    luminance = albedo.convert("L")
    fine = np.asarray(luminance.filter(ImageFilter.GaussianBlur(1.0)), dtype=np.float32) / 255
    broad = np.asarray(luminance.filter(ImageFilter.GaussianBlur(6.0)), dtype=np.float32) / 255
    noise = np.random.default_rng(216).integers(0, 256, (albedo.height, albedo.width), dtype=np.uint8)
    grit = np.asarray(Image.fromarray(noise).filter(ImageFilter.GaussianBlur(0.7)), dtype=np.float32) / 255
    height = (np.clip(fine - broad, -0.085, 0.085) * 3.2 + (grit - 0.5) * 0.42) * (1 - 0.85 * mask)
    gradient_y, gradient_x = np.gradient(height)
    normals = np.stack((-gradient_x, gradient_y, np.ones_like(height)), axis=-1)
    normals /= np.linalg.norm(normals, axis=-1, keepdims=True)
    return Image.fromarray(np.rint((normals * 0.5 + 0.5) * 255).astype(np.uint8))


def refinish(source, destination):
    document, binary = read_glb(source)
    material = document["materials"][0]
    if "normalTexture" in material:
        raise ValueError("Use the original textured lighthouse as input")
    material["name"] = "Salt-worn lighthouse"
    albedo = read_image(document, binary, material["pbrMetallicRoughness"]["baseColorTexture"]["index"])
    positions, uv, faces, normal_index = lighthouse_mesh(document, binary)
    smooth_normals(document, binary, positions, faces, normal_index)
    mask = lantern_mask(positions, uv, faces, albedo.size)
    normal = surface_normal(albedo, mask)
    source_color = np.asarray(albedo, dtype=np.float32) / 255
    warm_highlight = np.clip((source_color[:, :, 0] - 0.26) / 0.59, 0, 1) ** 1.55 * mask
    emission = Image.fromarray(np.rint(warm_highlight[:, :, None] * np.array([255, 170, 88])).astype(np.uint8))
    material["normalTexture"] = {"index": append_texture(document, binary, normal, "Salt and plaster relief", 91), "scale": 0.7}
    material["emissiveTexture"] = {"index": append_texture(document, binary, emission, "Lantern glazing", 91)}
    material["emissiveFactor"] = [1, 1, 1]
    binary.extend(b"\x00" * (-len(binary) % 4))
    document["buffers"][0]["byteLength"] = len(binary)
    encoded = json.dumps(document, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    header = struct.pack("<4sII", b"glTF", 2, 28 + len(encoded) + len(binary))
    result = header + struct.pack("<I4s", len(encoded), b"JSON") + encoded
    result += struct.pack("<I4s", len(binary), b"BIN\x00") + binary
    destination.write_bytes(result)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    refinish(args.source, args.destination)
