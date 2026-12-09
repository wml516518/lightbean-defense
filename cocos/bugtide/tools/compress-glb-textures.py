"""Resize embedded GLB textures without touching geometry.

Normal maps stay lossless PNG; other opaque maps become optimized JPEG.
Usage: python3 compress-glb-textures.py input.glb output.glb 512
"""

import io
import json
import struct
import sys

from PIL import Image


def read_glb(path):
    data = open(path, "rb").read()
    magic, version, length = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67 and version == 2 and length == len(data)
    offset = 12
    doc = None
    binary = b""
    while offset < length:
        size, kind = struct.unpack_from("<II", data, offset)
        payload = data[offset + 8:offset + 8 + size]
        if kind == 0x4E4F534A:
            doc = json.loads(payload)
        elif kind == 0x004E4942:
            binary = payload
        offset += 8 + size
    return doc, binary


def write_glb(path, doc, binary):
    json_bytes = json.dumps(doc, separators=(",", ":")).encode()
    json_bytes += b" " * (-len(json_bytes) % 4)
    binary += b"\0" * (-len(binary) % 4)
    total = 12 + 8 + len(json_bytes) + 8 + len(binary)
    with open(path, "wb") as handle:
        handle.write(struct.pack("<III", 0x46546C67, 2, total))
        handle.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        handle.write(json_bytes)
        handle.write(struct.pack("<II", len(binary), 0x004E4942))
        handle.write(binary)


def main():
    source, destination = sys.argv[1:3]
    limit = int(sys.argv[3]) if len(sys.argv) > 3 else 512
    doc, binary = read_glb(source)
    image_views = {}
    for index, image in enumerate(doc.get("images", [])):
        if "bufferView" in image:
            image_views[image["bufferView"]] = (index, image)

    rebuilt = bytearray()
    for view_index, view in enumerate(doc["bufferViews"]):
        start = view.get("byteOffset", 0)
        payload = binary[start:start + view["byteLength"]]
        if view_index in image_views:
            image_index, image = image_views[view_index]
            decoded = Image.open(io.BytesIO(payload))
            decoded.load()
            scale = min(1, limit / max(decoded.size))
            if scale < 1:
                decoded = decoded.resize(
                    (max(1, round(decoded.width * scale)), max(1, round(decoded.height * scale))),
                    Image.Resampling.LANCZOS,
                )
                has_alpha = decoded.mode in ("RGBA", "LA") and "A" in decoded.getbands()
                if has_alpha:
                    has_alpha = decoded.getchannel("A").getextrema()[0] < 250
                if has_alpha:
                    encoded = io.BytesIO()
                    decoded.save(encoded, "PNG", optimize=True)
                    image["mimeType"] = "image/png"
                else:
                    encoded = io.BytesIO()
                    decoded.convert("RGB").save(encoded, "JPEG", quality=90, optimize=True)
                    image["mimeType"] = "image/jpeg"
                payload = encoded.getvalue()
                print(f"{image.get('name', image_index)}: {view['byteLength']} -> {len(payload)}")
        while len(rebuilt) % 4:
            rebuilt.append(0)
        view["byteOffset"] = len(rebuilt)
        view["byteLength"] = len(payload)
        rebuilt.extend(payload)
    doc["buffers"][0]["byteLength"] = len(rebuilt)
    write_glb(destination, doc, bytes(rebuilt))
    print(f"Wrote {destination} ({len(rebuilt)} binary bytes)")


if __name__ == "__main__":
    main()
