"""Building heights seen from space, laid on the city's local frame: Google Open Buildings 2.5D Temporal (CC BY 4.0).

    fetch_heights.py <G/ras>      writes bheight.npy, metres * 2 as uint8, 4 m cells, row 0 = south; 0 = nothing seen

Heights are a model's estimate from Sentinel-2 pictures of 2023, about 4 m fine and 1.5 m off on average, for Africa,
South and South-East Asia, Latin America and the Caribbean. The files are public and need no key. A city asks for them
with "heights": "open-buildings-2.5d" in bake.json. Only this one address is read, and every size is checked."""
import sys, os, json, time, urllib.request, urllib.parse, concurrent.futures as cf
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import S, W, N, E, X0, N0, X1, N1, inv
CELL_H, YEAR = 4, 2023
HOST = 'https://storage.googleapis.com/'; BUCKET = 'open-buildings-temporal-data'

def get(url, most):
    for k in range(5):
        try:
            with urllib.request.urlopen(url, timeout=60) as r: b = r.read(most + 1)
            assert len(b) <= most, f'{url} is larger than expected'
            return b
        except (OSError, TimeoutError) as e:
            if k == 4: raise
            print('retry', url[-60:], repr(e)[:120], flush=True); time.sleep(3 * 2 ** k)

def tiles_over(manifest, box):
    """The pictures of one manifest that touch a box (west, south, east, north) in its own metres."""
    west, south, east, north = box; out = []
    for ts in manifest['tilesets']:
        for s in ts['sources']:
            a, d = s['affineTransform'], s['dimensions']
            x0, y0 = a['translateX'], a['translateY']; x1, y1 = x0 + a['scaleX'] * d['width'], y0 + a['scaleY'] * d['height']
            if x0 < east and x1 > west and y1 < north and y0 > south: out.append((manifest['uriPrefix'] + s['uris'][0], x0, y0, x1, y1))
    return out

def main(out):
    import rasterio, rasterio.warp
    from rasterio.enums import Resampling
    epsg = 32600 + int((W + E) / 2 // 6) + 31 if (S + N) / 2 >= 0 else 32700 + int((W + E) / 2 // 6) + 31
    q = json.loads(get(f'{HOST}storage/v1/b/{BUCKET}/o?' + urllib.parse.urlencode({'matchGlob': f'v1/manifests/*_EPSG_{epsg}_{YEAR}_*.json', 'fields': 'items(name)', 'maxResults': 200}), 1 << 20))
    px, py = rasterio.warp.transform('EPSG:4326', f'EPSG:{epsg}', [W, E, W, E], [S, S, N, N]); box = (min(px), min(py), max(px), max(py))
    want = {}
    for it in q.get('items', []):
        for t in tiles_over(json.loads(get(f'{HOST}{BUCKET}/' + urllib.parse.quote(it['name']), 32 << 20)), box): want[t[0]] = t
    want = list(want.values()); print(len(want), 'height pictures', flush=True)
    assert 0 < len(want) < 200, 'no building heights cover this place: take "heights" out of bake.json'
    nw, nh = int((X1 - X0) // CELL_H) + 1, int((N1 - N0) // CELL_H) + 1; G = np.zeros((nh, nw), 'u1')
    # where the local frame falls in the pictures' metres: exact on a coarse lattice, straight lines between
    K = 128; gi, gj = np.arange(0, nw + K, K), np.arange(0, nh + K, K); II, JJ = np.meshgrid(gi, gj)
    lon, lat = inv(X0 + (II.ravel() + .5) * CELL_H, N0 + (JJ.ravel() + .5) * CELL_H)
    LX, LY = (np.asarray(v).reshape(II.shape) for v in rasterio.warp.transform('EPSG:4326', f'EPSG:{epsg}', lon, lat))

    def read(t):
        uri, x0, y0, x1, y1 = t; assert uri.startswith(f'gs://{BUCKET}/v1/geotiffs/') and '..' not in uri, uri
        for k in range(5):
            try:
                with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='60', GDAL_HTTP_MAX_RETRY='3', GDAL_HTTP_RETRY_DELAY='2', VSI_CACHE='TRUE'):
                    with rasterio.open('/vsicurl/' + HOST + uri[5:]) as r:
                        assert r.count == 3 and max(r.shape) <= 40000 and r.crs.to_epsg() == epsg, uri
                        f = round(CELL_H / r.res[0]); return t, r.read(2, out_shape=(r.height // f, r.width // f), resampling=Resampling.average)
            except rasterio.errors.RasterioError as e:
                if k == 4: raise
                print('retry', uri[-40:], repr(e)[:120], flush=True); time.sleep(3 * 2 ** k)
    with cf.ThreadPoolExecutor(4) as pool:
        for (uri, x0, y0, x1, y1), a in pool.map(read, want):
            near = (LX > x0 - 900) & (LX < x1 + 900) & (LY > y1 - 900) & (LY < y0 + 900)
            for bj, bi in zip(*np.nonzero(near[:-1, :-1])):
                j0, i0 = bj * K, bi * K; n, m = min(K, nh - j0), min(K, nw - i0)
                if n <= 0 or m <= 0: continue
                fj, fi = np.arange(n)[:, None] / K, np.arange(m)[None] / K
                mix = lambda Z: (Z[bj, bi] * (1 - fi) + Z[bj, bi + 1] * fi) * (1 - fj) + (Z[bj + 1, bi] * (1 - fi) + Z[bj + 1, bi + 1] * fi) * fj
                c = np.floor((mix(LX) - x0) / (x1 - x0) * a.shape[1]).astype(int); r = np.floor((mix(LY) - y0) / (y1 - y0) * a.shape[0]).astype(int)
                ok = (c >= 0) & (r >= 0) & (c < a.shape[1]) & (r < a.shape[0]); v = np.zeros(ok.shape, 'f4'); v[ok] = a[r[ok], c[ok]]
                v = np.clip(np.round(np.nan_to_num(np.maximum(v, 0)) * 2), 0, 255).astype('u1'); G[j0:j0 + n, i0:i0 + m] = np.maximum(G[j0:j0 + n, i0:i0 + m], v)
    built = float((G > 4).mean()); print(f'heights on {G.shape}, {built:.1%} of cells above 2 m, tallest {G.max() / 2} m', flush=True)
    assert built > .001, 'the height pictures hold no buildings here'
    np.save(out + '/bheight.part.npy', G); os.replace(out + '/bheight.part.npy', out + '/bheight.npy')

if __name__ == '__main__': main(sys.argv[1])
