"""Verify exports from tests/production.cjs independently of the browser."""
from base64 import b64decode
from io import BytesIO
import json
from pathlib import Path
import re
from xml.etree import ElementTree as XML
from zipfile import ZipFile

from PIL import Image

folder = Path('proof/lab')
with ZipFile(folder / 'artwork.zip') as archive:
    assert archive.testzip() is None
    assert len(set(archive.namelist())) == len(archive.namelist()) == 14
    manifest = json.loads(archive.read('manifest.json'))
    assert len(manifest) == 4
    for theme, rgb in [('light', (34, 30, 52)), ('dark', (244, 241, 255))]:
        rows = [r for r in manifest if r['theme'] == theme]
        sprite = XML.fromstring(archive.read(f'{theme}/sprite.svg'))
        ids = [e.get('id') for e in sprite.iter() if e.get('id')]
        assert len(ids) == len(set(ids))
        assert {s.get('id') for s in sprite.findall('{*}symbol')} == {r['id'] for r in rows}
        jsx = archive.read(f'{theme}/Icons.jsx').decode()
        assert len(set(re.findall(r'export function (\w+)\(', jsx))) == len(rows) == 2
        for entry in rows:
            assert 'export function ' + entry['component'] + '(' in jsx
            assert '"#' + entry['id'] + '"' in jsx
            svg = XML.fromstring(archive.read(entry['svg']))
            assert svg.get('viewBox') == '0 0 24 24'
            path = svg.find('.//{*}path')
            assert path.get('stroke-width') == '2'
            assert path.get('vector-effect') == 'non-scaling-stroke'
            png = Image.open(BytesIO(archive.read(entry['png']))).convert('RGBA')
            assert png.size == (24, 24)
            assert png.getpixel((12, 12)) == rgb + (255,)
            assert png.getpixel((0, 0))[3] == 0
            x, y, x2, y2 = png.getbbox()
            assert abs(x + x2 - 24) <= 1 and abs(y + y2 - 24) <= 1
            assert 1 <= x <= 4 and 1 <= y <= 4

svg = XML.parse(folder / 'editable.svg')
payload = json.loads(b64decode(svg.find('.//{*}metadata[@id="lukis-editable"]').text))
assert payload['format'] == 'lukis-editable-1'
assert all(not item.get('hidden') and 'original' not in item for item in payload['scene']['layers'])
with Image.open(folder / 'editable.png') as image:
    image.verify()
with Image.open(folder / 'editable.png') as image:
    assert image.convert('RGBA').tobytes() == Image.open(folder / 'plain.png').convert('RGBA').tobytes()
for name in ['plain.png','editable.png']:
    raw = (folder / name).read_bytes()
    if name == 'plain.png':
        assert b'luKS' not in raw
    else:
        i = raw.index(b'luKS')
        assert json.loads(raw[i+4:i+4+int.from_bytes(raw[i-4:i], 'big')]) == payload
print('Asset names, sprite IDs, colour, centring, transparency, React references and recovery files passed')
