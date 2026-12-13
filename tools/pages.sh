#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export CITY=islamabad
unset TILES_DIR
if ! command -v uv >/dev/null 2>&1; then
  python3 -m venv .pages-tools
  .pages-tools/bin/python -m pip install --disable-pip-version-check uv
  export PATH="$PWD/.pages-tools/bin:$PATH"
fi
npm run bake
npm run build
python3 - <<'PY'
from pathlib import Path
import json,gzip
root=Path('dist')
src=Path('web/public/city')
dest=root/'city'
for p in src.rglob('*'):
    if p.is_file():
        out=dest/p.relative_to(src)
        out.parent.mkdir(exist_ok=True,parents=True)
        if p.suffix=='.gz':
            out.with_suffix('').write_bytes(gzip.decompress(p.read_bytes()))
        else:
            out.write_bytes(p.read_bytes())
meta=json.loads((dest/'meta.json').read_text())
assert meta['city']=='islamabad' and meta['tiles']['b'] and meta['tiles']['g']
for layer,tiles in meta['tiles'].items():
    print(layer,len(tiles))
    for x,y,*rest in tiles:
        assert (dest/layer/f'{x}_{y}.bin').stat().st_size>0
assert (dest/'height.bin').stat().st_size and (root/'index.html').exists()
(root/'_headers').write_text('/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n')
(root/'404.html').write_text('<title>Living Islamabad</title><a href="/">Return to the map</a>')
files=[p for p in root.rglob('*') if p.is_file()]
largest=max(files,key=lambda p:p.stat().st_size)
print(len(files),sum(p.stat().st_size for p in files),largest,largest.stat().st_size)
assert len(files)<18000 and largest.stat().st_size<20*1024**2
PY

printf '%s\n' '{"version":1,"include":["/api/weather"],"exclude":[]}' > dist/_routes.json
