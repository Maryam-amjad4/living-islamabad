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
python3 cities/islamabad/package.py

printf '%s\n' '{"version":1,"include":["/api/weather","/api/buses"],"exclude":[]}' > dist/_routes.json
