"""Restore detailed character textures while preserving the lightweight Cocos meshes."""

import io
import json
import struct
import subprocess
from pathlib import Path
import sys

from PIL import Image


ROOT = Path(__file__).resolve().parents[3]
TEXTURE_LIMITS = {'hero': 2048}
DEFAULT_TEXTURE_LIMIT = 1024
JPEG_QUALITY = 92


def read_glb(path):
    data = path.read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20 + size]), bytearray(data[28 + size:])


def encode_texture(pixels, texture_limit):
    pixels.thumbnail((texture_limit, texture_limit), Image.Resampling.LANCZOS)
    has_alpha = pixels.mode in ('RGBA', 'LA') and 'A' in pixels.getbands()
    if has_alpha:
        has_alpha = pixels.getchannel('A').getextrema()[0] < 250
    output = io.BytesIO()
    if has_alpha:
        pixels.save(output, format='PNG', optimize=True)
        return output.getvalue(), 'image/png'
    pixels.convert('RGB').save(output, format='JPEG', quality=JPEG_QUALITY, optimize=True)
    return output.getvalue(), 'image/jpeg'


def restore(kind):
    source, source_bin = read_glb(ROOT / 'public/models' / f'{kind}.glb')
    destination = ROOT / 'cocos/bugtide/assets/resources/models' / f'{kind}.glb'
    model, binary = read_glb(destination)
    materials = {material['name']: material for material in source['materials']}
    converted = {}

    def copy_texture(info):
        texture = source['textures'][info['index']]
        index = texture.get('source')
        if index is None:
            index = texture['extensions']['EXT_texture_webp']['source']
        if index not in converted:
            image = source['images'][index]
            view = source['bufferViews'][image['bufferView']]
            start = view.get('byteOffset', 0)
            pixels = Image.open(io.BytesIO(source_bin[start:start + view['byteLength']]))
            pixels.load()
            encoded, mime_type = encode_texture(pixels, TEXTURE_LIMITS.get(kind, DEFAULT_TEXTURE_LIMIT))
            binary.extend(b'\0' * (-len(binary) % 4))
            view_index = len(model['bufferViews'])
            model['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(encoded)})
            binary.extend(encoded)
            image_index = len(model['images'])
            model['images'].append({'name': image.get('name', ''), 'mimeType': mime_type, 'bufferView': view_index})
            converted[index] = len(model['textures'])
            model['textures'].append({'source': image_index, 'sampler': 0})
        return {**info, 'index': converted[index]}

    for material in model['materials']:
        original = materials.get(material['name'])
        if not original:
            continue
        pbr = material['pbrMetallicRoughness']
        original_pbr = original.get('pbrMetallicRoughness', {})
        for slot in ('baseColorTexture', 'metallicRoughnessTexture'):
            if slot in original_pbr:
                pbr[slot] = copy_texture(original_pbr[slot])
        for slot in ('normalTexture', 'occlusionTexture', 'emissiveTexture'):
            if slot in original:
                material[slot] = copy_texture(original[slot])
        for key in ('baseColorFactor', 'metallicFactor', 'roughnessFactor'):
            if key in original_pbr:
                pbr[key] = original_pbr[key]
        for key in ('emissiveFactor', 'alphaMode', 'doubleSided'):
            if key in original:
                material[key] = original[key]

    binary.extend(b'\0' * (-len(binary) % 4))
    model['buffers'][0]['byteLength'] = len(binary)
    metadata = json.dumps(model, separators=(',', ':')).encode()
    metadata += b' ' * (-len(metadata) % 4)
    destination.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(metadata) + len(binary))
                            + struct.pack('<I4s', len(metadata), b'JSON') + metadata
                            + struct.pack('<I4s', len(binary), b'BIN\0') + binary)
    pruned = destination.with_suffix('.pruned.glb')
    subprocess.run(
        ['npx', '--yes', '@gltf-transform/cli', 'prune', str(destination), str(pruned)],
        check=True,
        stdout=subprocess.DEVNULL,
    )
    pruned.replace(destination)


if __name__ == '__main__':
    kinds = sys.argv[1:] or ['hero', 'worker', 'swift', 'armor', 'boss']
    for kind in kinds:
        restore(kind)
