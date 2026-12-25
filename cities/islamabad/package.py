"""Lay the baked city beside the built page as plain files, and check them against the free hosting limits."""
from pathlib import Path
import gzip, json, re
root = Path('dist')
src = Path('web/public/city')
dest = root / 'city'
# Cloudflare does not compress application/octet-stream. The geometry stays gzipped on disk and the page opens it
# (web/src/engine/codec.ts, unzip), so any static host sends the small file.
for p in src.rglob('*'):
    if p.is_file():
        out = dest / p.relative_to(src)
        out.parent.mkdir(exist_ok=True, parents=True)
        if p.suffix == '.gz' and p.with_suffix('').exists(): continue  # meta.json.gz beside meta.json: the plain one is served
        if p.suffix == '.gz':
            data = p.read_bytes()
            assert gzip.decompress(data), p
            out.with_suffix('').write_bytes(data)
        else:
            out.write_bytes(p.read_bytes())
(dest / 'shore.bin').unlink(missing_ok=True)  # sea depth, for a city with no sea
meta = json.loads((dest / 'meta.json').read_text())
assert meta['city'] == 'islamabad' and meta['tiles']['b'] and meta['tiles']['g']
for layer, tiles in meta['tiles'].items():
    print(layer, len(tiles))
    for x, y, *rest in tiles:
        assert (dest / layer / f'{x}_{y}.bin').read_bytes()[:2] == b'\x1f\x8b', (layer, x, y)
assert (dest / 'height.bin').stat().st_size
assert meta['heights'] and 'house' in meta['styles'], 'baked without the satellite heights'
heavy = max((dest / 'b').iterdir(), key=lambda p: p.stat().st_size)
print('heaviest building tile', heavy.name, heavy.stat().st_size)
assert heavy.stat().st_size < 700_000  # a view asks for up to about twenty of these
page = (root / 'index.html').read_text()
assert '%PUBLIC_URL%' not in page
image = re.search(r'property="og:image" content="https://[^/"]+/([^"]+)"', page)
assert image and (root / image[1]).stat().st_size, 'the shared-link picture is missing'
# Geometry is asked for with the bake's content hash (?v=) and scripts carry theirs in the name, so both can be kept.
tiles = ''.join(f'/city/{k}/*\n  Cache-Control: public, max-age=604800\n' for k in meta['tiles'])
(root / '_headers').write_text(
    '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n'
    + tiles + '/city/height.bin\n  Cache-Control: public, max-age=604800\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n')
(root / '404.html').write_text('<title>Living Islamabad</title><a href="/">Return to the map</a>')
files = [p for p in root.rglob('*') if p.is_file()]
largest = max(files, key=lambda p: p.stat().st_size)
print(len(files), sum(p.stat().st_size for p in files), largest, largest.stat().st_size)
assert len(files) < 18000 and largest.stat().st_size < 20 * 1024**2
