"""Run with the bake's own Python:  .geo/venv-world/bin/python -m unittest discover -s tools/bake -p 'test_*.py'"""
import os, sys, unittest
import numpy as np, shapely
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import forms
from fetch_heights import tiles_over

class Mesh:
    def __init__(s): s.p, s.a, s.i, s.n = [], [], [], 0
    def add(s, v, base, sty, r, idx, top, ox, on, tint=0):
        q = np.column_stack([v[:, 0], v[:, 2], -v[:, 1], v[:, 2] - base]); s.p.append(np.round(q * 16)); s.a.append(np.tile([sty, int(r * 255), round(top - base), tint], (len(v), 1))); s.i.append(np.asarray(idx).ravel() + s.n); s.n += len(v)

def make(p, h, r=.3, level=2, toward=(0., -40.), name='', cls='', z0=500.):
    c = np.asarray(shapely.geometry.polygon.orient(shapely.minimum_rotated_rectangle(p)).exterior.coords)[:4, :2]
    B, P = Mesh(), forms.Parts(); a, b = np.hypot(*(c[1] - c[0])), np.hypot(*(c[2] - c[1]))
    forms.build(B, P, p, (c, a, b, a * b), z0, h, forms.pick_style(h, p.area, cls, '', r), r, level, 20., np.array(toward), name, cls, 0, 0); P.flush(B, 0, 0)
    v, i, a = np.concatenate(B.p) / 16, np.concatenate(B.i), np.concatenate(B.a); return v, i.reshape(-1, 3), a
def highest_over(v, t, x, n):
    """Top of the solid above a point, from the triangles themselves."""
    A, B, C = (v[t[:, k]] for k in range(3)); d = (B[:, 2] - C[:, 2]) * (A[:, 0] - C[:, 0]) + (C[:, 0] - B[:, 0]) * (A[:, 2] - C[:, 2]); ok = np.abs(d) > 1e-6; d = np.where(ok, d, 1)
    p = ((B[:, 2] - C[:, 2]) * (x - C[:, 0]) + (C[:, 0] - B[:, 0]) * (-n - C[:, 2])) / d; q = ((C[:, 2] - A[:, 2]) * (x - C[:, 0]) + (A[:, 0] - C[:, 0]) * (-n - C[:, 2])) / d
    y = (p * A[:, 1] + q * B[:, 1] + (1 - p - q) * C[:, 1])[ok & (p >= -1e-6) & (q >= -1e-6) & (p + q <= 1 + 1e-6)]; return y.max() if len(y) else None

HOUSE, SHED, L = shapely.box(-8, -11, 8, 11), shapely.box(0, 0, 5, 5), shapely.Polygon([(0, 0), (40, 0), (40, 15), (15, 15), (15, 40), (0, 40)])
YARD = shapely.Polygon(shapely.box(0, 0, 50, 50).exterior.coords, [shapely.box(15, 15, 35, 35).exterior.coords])

class Forms(unittest.TestCase):
    def test_every_shape_is_sound(self):
        for p in (HOUSE, SHED, L, YARD, shapely.box(0, 0, 60, 3), shapely.Point(0, 0).buffer(14)):
            for h in (3., 7., 13., 45.):
                for r in (.05, .35, .6, .95):
                    for level in (0, 1, 2):
                        v, t, a = make(p, h, r, level)
                        self.assertTrue(np.isfinite(v).all()); self.assertLess(t.max(), len(v)); self.assertGreaterEqual(t.min(), 0)
                        self.assertLess(v[:, 1].max(), 500 + h + 8); self.assertLess(len(v), 2500)
    def test_roof_sits_at_the_height_and_the_parapet_above_it(self):
        v, t, _ = make(L, 7.); self.assertAlmostEqual(highest_over(v, t, 38, 13), 507, delta=.1); self.assertAlmostEqual(highest_over(v, t, 39.9, 7), 507.7, delta=.1)
    def test_no_pitched_roofs(self):
        v, t, _ = make(HOUSE, 7.); n = np.cross(v[t[:, 1], :3] - v[t[:, 0], :3], v[t[:, 2], :3] - v[t[:, 0], :3]); k = np.linalg.norm(n, axis=1); up = np.abs(n[k > 1e-6, 1] / k[k > 1e-6])
        self.assertFalse(((up > .1) & (up < .99)).any())
    def test_a_courtyard_stays_open(self):
        v, t, _ = make(YARD, 7., level=0); self.assertIsNone(highest_over(v, t, 25, 25))
    def test_the_porch_is_on_the_street_side(self):
        for toward, axis, sign in (((0., -40.), 2, 1), ((0., 40.), 2, -1), ((40., 0.), 0, 1)):
            v, _, _ = make(HOUSE, 7., toward=toward); reach = 11 if axis == 2 else 8; self.assertGreater((sign * v[:, axis]).max(), reach + 2); self.assertLess((-sign * v[:, axis]).max(), reach + 1)
    def test_same_place_same_house_and_neighbours_differ(self):
        self.assertTrue((make(HOUSE, 7.)[0] == make(HOUSE, 7.)[0]).all()); self.assertGreater(len({make(HOUSE, 7., r)[0].tobytes() for r in np.linspace(.02, .98, 20)}), 12)
    def test_crowded_tiles_get_fewer_corners(self):
        n = [len(make(HOUSE, 7., level=k)[0]) for k in (0, 1, 2)]; self.assertTrue(n[0] < n[1] < n[2]); self.assertEqual([forms.detail(k) for k in (500, 3000, 9000)], [2, 1, 0])
    def test_only_a_mosque_gets_a_dome(self):
        dome = lambda **k: (make(shapely.box(0, 0, 24, 24), 7., **k)[2][:, 3] == forms.DOME).any()
        self.assertTrue(dome(name='Jamia Masjid Ashrafia')); self.assertTrue(dome(cls='mosque')); self.assertFalse(dome(name='Masjid Road School')); self.assertFalse(dome(name='Parc Flats'))

class Heights(unittest.TestCase):
    def test_only_pictures_that_touch_the_place(self):
        pic = lambda x, u: {'uris': [u], 'affineTransform': {'scaleX': .5, 'scaleY': -.5, 'translateX': x, 'translateY': 1000}, 'dimensions': {'width': 2000, 'height': 2000}}
        self.assertEqual([t[0] for t in tiles_over({'uriPrefix': 'gs://b/3', 'tilesets': [{'sources': [pic(0, 'a'), pic(5000, 'z')]}]}, (100, 100, 900, 900))], ['gs://b/3a'])

if __name__ == '__main__': unittest.main()
