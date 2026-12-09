"""Restore baked insect surface textures while preserving the lightweight Cocos meshes."""

import io
import json
import struct
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[3]


def read_glb(path):
    data = path.read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20 + size]), bytearray(data[28 + size:])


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
            pixels = Image.open(io.BytesIO(source_bin[start:start + view['byteLength']])).convert('RGB')
            pixels.thumbnail((512, 512), Image.Resampling.LANCZOS)
            output = io.BytesIO()
            pixels.save(output, format='PNG', optimize=True)
            encoded = output.getvalue()
            binary.extend(b'\0' * (-len(binary) % 4))
            view_index = len(model['bufferViews'])
            model['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(encoded)})
            binary.extend(encoded)
            image_index = len(model['images'])
            model['images'].append({'name': image.get('name', ''), 'mimeType': 'image/png', 'bufferView': view_index})
            converted[index] = len(model['textures'])
            model['textures'].append({'source': image_index, 'sampler': 0})
        return {**info, 'index': converted[index]}

    for material in model['materials']:
        original = materials.get(material['name'])
        if not original or 'normalTexture' not in original or 'normalTexture' in material:
            continue
        material['normalTexture'] = copy_texture(original['normalTexture'])
        material['occlusionTexture'] = copy_texture(original['occlusionTexture'])
        pbr = material['pbrMetallicRoughness']
        pbr['metallicRoughnessTexture'] = copy_texture(original['pbrMetallicRoughness']['metallicRoughnessTexture'])
        pbr['metallicFactor'] = original['pbrMetallicRoughness'].get('metallicFactor', 1)
        pbr['roughnessFactor'] = original['pbrMetallicRoughness'].get('roughnessFactor', 1)

    binary.extend(b'\0' * (-len(binary) % 4))
    model['buffers'][0]['byteLength'] = len(binary)
    metadata = json.dumps(model, separators=(',', ':')).encode()
    metadata += b' ' * (-len(metadata) % 4)
    destination.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(metadata) + len(binary))
                            + struct.pack('<I4s', len(metadata), b'JSON') + metadata
                            + struct.pack('<I4s', len(binary), b'BIN\0') + binary)


if __name__ == '__main__':
    for insect in ('worker', 'swift', 'armor', 'boss'):
        restore(insect)
