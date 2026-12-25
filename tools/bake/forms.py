"""Shapes for a city of flat concrete roofs: parapets, set-back upper floors, porches, stair-heads, water tanks, floor
slabs, and domes on mosques. A city asks for them with "forms": "flat-roof" in bake.json; others keep the bake's own.

Footprints and heights are data. Which house has a terrace or where its tank stands is not known from any open source:
those are chosen by a fixed hash of the building's place, so they are illustrative and never move between bakes.
Every part shares its corners, because the renderer takes each face's direction from the face itself."""
import math, re
import numpy as np, shapely, mapbox_earcut as earcut
from shapely.geometry import Polygon

HOUSE, PLAZA, FITTING = 10, 11, 12          # styles in web/src/engine/buildings.ts
SLAB, WHITE_TANK, BLACK_TANK, BLUE_TANK, DOME = 10, 11, 12, 13, 14   # tints of a fitting
MOSQUE = re.compile(r'\b(masjid|mosque|jamia|imambargah)\b(?!.*\b(school|college|university|madrass?a|road|market)\b)', re.I)
STOREY = 3.3
BOX = np.array([0,1,4, 1,5,4, 1,2,5, 2,6,5, 2,3,6, 3,7,6, 3,0,7, 0,4,7, 4,5,6, 4,6,7, 0,2,1, 0,3,2])
SHELL = np.array([k for a in range(4) for b in [(a + 1) % 4] for k in (a, b, 4+a, b, 4+b, 4+a,  4+a, 4+b, 8+a, 4+b, 8+b, 8+a,  8+a, 8+b, 12+a, 8+b, 12+b, 12+a)] + [12,13,14, 12,14,15])

def chance(r, k): return (math.sin((r + k * .37) * 91.7 + k * 12.9898) * 43758.5453) % 1.0

def detail(n):
    """How much one tile's houses can carry: 2 everything, 1 parapets and stair-heads, 0 parapets. Keeps a crowded square kilometre drawable."""
    return 2 if n <= 1700 else 1 if n <= 3600 else 0

def pick_style(h, area, cls, sub, r):
    if cls in ('industrial', 'warehouse', 'factory', 'hangar', 'farm_auxiliary', 'barn', 'cowshed', 'shed') or sub in ('industrial', 'agricultural'): return 6
    if h >= 26: return 5 if r < .3 else 9 if r < .55 else PLAZA
    if cls in ('commercial', 'retail', 'office', 'hotel', 'supermarket', 'apartments', 'hospital', 'university', 'college', 'government', 'public', 'civic') or h >= 12 or (area > 520 and h > 5): return PLAZA
    return 6 if area > 1100 and h <= 6 and r < .5 else HOUSE

class Parts:
    """One tile's boxes and shells, gathered as plain numbers and turned into vertices together."""
    def __init__(s): s.box, s.shell = [], []
    def add_box(s, c, z0, z1, base, sty, r, top, tint=0): s.box.append((c, z0, z1, base, sty, r, top, tint))
    def add_shell(s, c, inner, z0, rim, roof, base, sty, r, top, tint=0): s.shell.append((c, inner, z0, rim, roof, base, sty, r, top, tint))
    def flush(s, B, ox, on, Q=16.0):
        def put(xy, z, base, sty, r, top, tint, tri, m):
            n = len(xy); q = np.empty((n * m, 4)); q[:, 0] = (xy[..., 0].ravel() - ox) * Q; q[:, 1] = z.ravel() * Q; q[:, 2] = -(xy[..., 1].ravel() - on) * Q; q[:, 3] = (z - base[:, None]).ravel() * 8
            a = np.empty((n * m, 4), 'u1'); a[:, 0] = np.repeat(sty, m); a[:, 1] = np.repeat((r * 255).astype(int), m); a[:, 2] = np.repeat(np.clip(np.round(top - base), 0, 255), m); a[:, 3] = np.repeat(tint, m)
            B.p.append(np.clip(np.round(q), -32767, 32767).astype('i2')); B.a.append(a); B.i.append((tri[None] + (np.arange(n) * m)[:, None]).ravel() + B.n); B.n += n * m
        if s.box:
            c, z0, z1, base, sty, r, top, tint = (np.array(v) for v in zip(*s.box)); z = np.repeat(np.column_stack([z0, z1]), 4, axis=1); put(np.concatenate([c, c], 1), z, base, sty, r, top, tint, BOX, 8)
        if s.shell:
            c, i, z0, rim, roof, base, sty, r, top, tint = (np.array(v) for v in zip(*s.shell)); z = np.repeat(np.column_stack([z0, rim, rim, roof]), 4, axis=1); put(np.concatenate([c, c, i, i], 1), z, base, sty, r, top, tint, SHELL, 16)

def rings(p):
    p = shapely.geometry.polygon.orient(p); return [np.asarray(r.coords)[:-1, :2] for r in (p.exterior, *p.interiors)]
def cap(rs):
    v = np.concatenate(rs); return v, earcut.triangulate_float64(v, np.cumsum([len(r) for r in rs]).astype('u4')).astype('i8')
def walls(rs, lo, hi):
    out, n = [], 0
    for r in rs:
        a = n + np.arange(len(r)); j = np.roll(a, -1); out.append(np.column_stack([lo + a, lo + j, hi + a, lo + j, hi + j, hi + a]).ravel()); n += len(r)
    return np.concatenate(out)
def prism(p, z0, z1):
    """A solid with one ring of corners at each end."""
    rs = rings(p); v, t = cap(rs); k = len(v)
    return np.concatenate([np.column_stack([v, np.full(k, z0)]), np.column_stack([v, np.full(k, z1)])]), np.concatenate([walls(rs, 0, k), t, t + k])
def parapet(p, z0, roof, rim, thick=.35):
    """Outer walls up to the rim, and the roof sunk behind them. None when the footprint is too narrow for it."""
    q = p.buffer(-thick, join_style='mitre')
    if q.geom_type != 'Polygon' or q.area < p.area * .55: return None
    A, B = rings(p), rings(q); a, b = np.concatenate(A), np.concatenate(B); n, m = len(a), len(b)
    lip = [A[0], B[0]]; vl, tl = cap(lip); at = np.concatenate([n + np.arange(len(A[0])), 2 * n + np.arange(len(B[0]))]); tri = [walls(A, 0, n), at[tl], walls(B, 2 * n, 2 * n + m), cap(B)[1] + 2 * n + m]
    if len(B) == len(A):   # a courtyard's rim, laid the same way; a yard swallowed by its own walls is left open at the top
        na, nb = len(A[0]), len(B[0])
        for x, y in zip(A[1:], B[1:]):
            big, small = (y, x); k = np.concatenate([2 * n + nb + np.arange(len(big)), n + na + np.arange(len(small))]); tri.append(k[cap([big, small])[1]]); na += len(x); nb += len(y)
    v = np.concatenate([np.column_stack([a, np.full(n, z0)]), np.column_stack([a, np.full(n, rim)]), np.column_stack([b, np.full(m, rim)]), np.column_stack([b, np.full(m, roof)])])
    return v, np.concatenate(tri)
def dome(x, n, z, rad, k=12):
    lat = [(1.0, 0.), (1.06, .30), (.86, .72), (.48, 1.02)]; an = np.arange(k) / k * 2 * math.pi
    v = np.concatenate([np.column_stack([x + rad * r * np.cos(an), n + rad * r * np.sin(an), np.full(k, z + rad * h)]) for r, h in lat] + [np.array([[x, n, z + rad * 1.22]])]); t = []
    for l in range(len(lat) - 1):
        for a in range(k): b = (a + 1) % k; t += [l*k+a, l*k+b, l*k+k+a, l*k+b, l*k+k+b, l*k+k+a]
    top = (len(lat) - 1) * k
    for a in range(k): t += [top + a, top + (a + 1) % k, len(v) - 1]
    return v, np.array(t)
def shaft(x, n, z0, z1, r0, r1, k=8):
    an = np.arange(k) / k * 2 * math.pi; ring = np.column_stack([np.cos(an), np.sin(an)]); a = np.arange(k); j = (a + 1) % k
    v = np.concatenate([np.column_stack([[x, n] + ring * r0, np.full(k, z0)]), np.column_stack([[x, n] + ring * r1, np.full(k, z1)])]); return v, np.concatenate([np.column_stack([a, j, k + a, j, k + j, k + a]).ravel(), np.column_stack([np.full(k - 2, k), k + a[1:-1], k + a[2:]]).ravel()])

class Frame:
    """A building's own axes: u along the front, v from the front to the back, both in metres."""
    def __init__(s, c, toward=None):
        mid = c.mean(0)
        if toward is not None:   # the front is the side that looks at the nearest street
            e = (c + np.roll(c, -1, axis=0)) / 2 - mid; e /= np.maximum(np.hypot(e[:, 0], e[:, 1]), 1e-6)[:, None]; c = np.roll(c, -int(np.argmax(e @ (np.asarray(toward) - mid))), axis=0)
        s.o = c[0]; s.w = float(np.hypot(*(c[1] - c[0]))); s.d = float(np.hypot(*(c[3] - c[0]))); s.u = (c[1] - c[0]) / max(s.w, 1e-6); s.v = (c[3] - c[0]) / max(s.d, 1e-6)
    def rect(s, u0, v0, u1, v1):
        o, u, v = s.o, s.u, s.v; a, b, c, d = u * u0, u * u1, v * v0, v * v1; return (o + a + c, o + b + c, o + b + d, o + a + d)

def roof_things(P, f, z, r, level, u0, v0, u1, v1, wall=HOUSE):
    """Stair-head and water tank, inside a rectangle of roof."""
    w, d = u1 - u0, v1 - v0
    if level < 1 or w < 5 or d < 5: return
    mw, md = min(3.0, w * .42), min(4.2, d * .45); left = chance(r, 5) < .5; a = u0 + .5 if left else u1 - .5 - mw; b = v1 - .5 - md
    P.add_box(f.rect(a, b, a + mw, b + md), z - .1, z + 2.5, z, wall, r, z + 2.5)
    if level < 2: return
    P.add_box(f.rect(a - .25, b - .25, a + mw + .25, b + md + .25), z + 2.5, z + 2.68, z, FITTING, r, z + 2.6, SLAB)
    c = chance(r, 6); t = 1.25; up = chance(r, 7) < .45; tz = z + 2.68 if up else z; x = a + .5 if up else (u1 - t - .8 if left else u0 + .8); y = b + .6 if up else v1 - t - .9
    P.add_box(f.rect(x, y, x + t, y + t), tz + .35, tz + 1.65, tz, FITTING, r, tz + 1.6, BLUE_TANK if c < .3 else BLACK_TANK if c < .55 else WHITE_TANK)

def house(P, f, z0, h, r, level, room, below=4.0):
    """A plot house of one to three floors. `room` is how far the street is from its front."""
    n = max(1, round(h / STOREY)); fl = h / n; w, d = f.w, f.d; k = .3; roof = z0 + h; rim = .55 + .5 * chance(r, 1)
    def shell(u0, v0, u1, v1, zb, zt, lip, top): P.add_shell(f.rect(u0, v0, u1, v1), f.rect(u0 + k, v0 + k, u1 - k, v1 - k), zb, zt + lip, zt, z0, HOUSE, r, z0 + top)
    front = side = 0.
    if n > 1 and w > 7.5 and d > 8.5:   # upper floors step back behind a terrace on most houses, and along one side on some
        c = chance(r, 2); front = min(3.4, d * .24) if c < .62 else 0.; side = min(3.0, w * .26) if .4 < c < .85 and w > 10 else 0.
    a, b = (side, w) if chance(r, 3) < .5 else (0., w - side)
    if front or side:
        shell(0, 0, w, d, z0 - below, z0 + fl, .85, fl); shell(a, front, b, d, z0 + fl - .1, roof, rim, h)
    else: shell(0, 0, w, d, z0 - below, roof, rim, h)
    if level == 2 and w > 6 and d > 6:
        if n > 1:   # the slab between floors stands proud of the wall and shades the windows under it
            e = .5
            for q in range(1, n): P.add_box(f.rect(a - e if a else -.35, front - e, b + e if b < w else w + .35, d + .12), z0 + q * fl - .12, z0 + q * fl + .1, z0, FITTING, r, z0 + h, SLAB)
        P.add_box(f.rect(a - .28, front - .4, b + .28, d + .12), roof - .1, roof + .12, z0, FITTING, r, z0 + h, SLAB)
        out = min(4.2, room - 1.5)
        if out > 1.8 and w > 7:   # car porch
            pw = min(5.4, w * .5); at = .2 if chance(r, 4) < .5 else w - pw - .2; pz = z0 + min(fl, 3.2) - .35
            P.add_box(f.rect(at, -out, at + pw, .1), pz, pz + .3, z0, FITTING, r, pz, SLAB)
            for x in (at + .1, at + pw - .45): P.add_box(f.rect(x, -out + .15, x + .35, -out + .5), z0 - 2, pz, z0, FITTING, r, pz, SLAB)
    roof_things(P, f, roof, r, level, a, front, b, d)

def block(B, P, p, f, z0, h, sty, r, level, ox, on, below=4.0):
    """Anything that is not a plot house: the true outline, a parapet, floor slabs on taller ones and plant on the roof."""
    s = p.simplify(.4); s = s if s.geom_type == 'Polygon' and s.is_valid else p; roof = z0 + h; made = parapet(s, z0 - below, roof, roof + (1.1 if h > 9 else .7))
    v, t = made if made else prism(s, z0 - below, roof); B.add(v, z0, sty, r, t, roof, ox, on, 0)
    n = max(1, round(h / STOREY))
    if sty == PLAZA and level and h >= 9 and len(s.exterior.coords) < 40 and chance(r, 8) < .75:
        e = .45 + .75 * (chance(r, 9) < .4); q = Polygon(s.exterior).buffer(e, join_style='mitre')
        for k in range(1, n + 1): v, t = prism(q, z0 + h * k / n - .16, z0 + h * k / n + .12); B.add(v, z0, FITTING, r, t, roof, ox, on, SLAB)
    if not made or sty == 6: return
    at = shapely.point_on_surface(s); near = np.array([at.x, at.y]); space = at.distance(s.exterior)
    if space < 3: return
    size = min(space * .62, 7. if h > 18 else 3.4); c = [near + f.u * a * size + f.v * b * size * .7 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; up = 4.2 if h > 18 else 2.7
    P.add_box(c, roof - .1, roof + up, roof, sty if sty != 5 else 9, r, roof + up)
    if level and space > 5:
        for k in range(3):
            q = near + f.u * (size + 1.2) * (1 if k % 2 else -1) + f.v * (k - 1) * 2.2; g = .75; P.add_box([q + f.u * a * g + f.v * b * g for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], roof, roof + 1.5, roof, FITTING, r, roof + 1.5, WHITE_TANK if k else SLAB)

def mosque(B, P, p, f, z0, h, r, ox, on, below=4.0):
    """A prayer hall under a dome, with a minaret at the front. The pattern is common; no particular mosque is copied."""
    block(B, Parts(), p, f, z0, h, HOUSE, r, 0, ox, on, below); s = shapely.point_on_surface(p); space = s.distance(p.exterior); roof = z0 + h
    if space < 2.2: return
    rad = min(space * .62, 9.); v, t = shaft(s.x, s.y, roof - .1, roof + rad * .45, rad * 1.02, rad * 1.02, 12); B.add(v, z0, FITTING, r, t, roof, ox, on, SLAB)
    v, t = dome(s.x, s.y, roof + rad * .45, rad); B.add(v, z0, FITTING, r, t, roof, ox, on, DOME)
    for u in ((.9, f.w - .9) if p.area > 420 else (.9,)):
        x, n = f.o + f.u * u + f.v * .9; tall = h + max(7., rad * 2.4); a = .85
        for lo, hi, w0, w1 in ((-below, tall, a, a * .8), (tall, tall + .5, a * 1.5, a * 1.5), (tall + .5, tall + 2.4, a * .7, a * .7), (tall + 2.4, tall + 4.4, a * .85, .05)): v, t = shaft(x, n, z0 + lo, z0 + hi, w0, w1); B.add(v, z0, FITTING, r, t, roof, ox, on, SLAB)

def build(B, P, p, o, z0, h, sty, r, level, room, toward, name, cls, ox, on):
    """One footprint, whichever of the shapes above it calls for."""
    area = p.area; f = Frame(o[0], toward)
    if (cls == 'mosque' or MOSQUE.search(name or '')) and area > 60: return mosque(B, P, p, f, z0, h, r, ox, on)
    if sty == HOUSE and area / max(o[3], 1) > .78 and area < 700:
        if area < 45 or min(f.w, f.d) < 4: return P.add_box(f.rect(0, 0, f.w, f.d), z0 - 4, z0 + h, z0, HOUSE, r, z0 + h)
        return house(P, f, z0, h, r, level, room)
    block(B, P, p, f, z0, h, sty, r, level, ox, on)
