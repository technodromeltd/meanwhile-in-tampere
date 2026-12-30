#!/usr/bin/env python3
"""Makes the model of the loading screen (src/intro): public/data/intro.bin and public/data/intro.webp.

Run it again after a change of the houses, streets, trees or the aerial photo of the centre:
    python3 tools/build_intro.py          (needs numpy, scipy, shapely and Pillow)

What the camera of the start page does not see is left out. All numbers are metres in the axes of the game.
intro.bin: length of the JSON head (u32), the head, then the arrays that the head lists, each starting at a multiple of 4.
"""
import json, math, struct
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.spatial import Delaunay
from shapely.geometry import Polygon, Point
from shapely.prepared import prep

D = Path(__file__).resolve().parent.parent / 'public'
M = json.loads((D / 'data/meta.json').read_text())
X0, Z0, NX, NZ, CELL = (M[k] for k in ('x0', 'z0', 'nx', 'nz', 'cell'))
W, H = (NX - 1) * CELL, (NZ - 1) * CELL
# the camera of the start page (src/main.js)
CAM = np.array([40 + math.sin(-0.75) * 330, 60 + math.cos(-0.75) * 420])
AIM = np.array([-20, -190]) - CAM
AIM /= np.hypot(*AIM)


def seen(x, z, near=260, half=62):
    d = np.stack([np.asarray(x) - CAM[0], np.asarray(z) - CAM[1]], -1)
    r = np.hypot(d[..., 0], d[..., 1])
    return (r < near) | (d @ AIM > r * math.cos(math.radians(half)))


def raster(tri, cell, out, water=False):
    """Highest surface of triangles (n, 3, 3) on a grid of `cell` metres."""
    lo = np.ceil((tri[:, :, [0, 2]].min(1) - [X0, Z0]) / cell - 0.5).astype(int)
    hi = np.floor((tri[:, :, [0, 2]].max(1) - [X0, Z0]) / cell - 0.5).astype(int)
    n = (hi - lo).max(1) + 1
    a, b, c = tri[:, 0], tri[:, 1], tri[:, 2]
    det = (b[:, 2] - c[:, 2]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 2] - c[:, 2])
    k0 = 0
    for k in (1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024):
        s = np.where((n > k0) & (n <= k) & (np.abs(det) > 1e-6))[0]
        k0 = k
        step = max(1, 4_000_000 // (k * k))
        for q in range(0, len(s), step):
            t = s[q : q + step]
            gx, gz = np.meshgrid(np.arange(k), np.arange(k))
            i = lo[t, 0][:, None] + gx.ravel()
            j = lo[t, 1][:, None] + gz.ravel()
            x, z = X0 + (i + 0.5) * cell, Z0 + (j + 0.5) * cell
            A, B, C, d = a[t], b[t], c[t], det[t][:, None]
            u = ((B[:, 2] - C[:, 2])[:, None] * (x - C[:, 0:1]) + (C[:, 0] - B[:, 0])[:, None] * (z - C[:, 2:3])) / d
            v = ((C[:, 2] - A[:, 2])[:, None] * (x - C[:, 0:1]) + (A[:, 0] - C[:, 0])[:, None] * (z - C[:, 2:3])) / d
            ok = (u >= -1e-4) & (v >= -1e-4) & (u + v <= 1.0001) & (i >= 0) & (j >= 0) & (i < out.shape[1]) & (j < out.shape[0])
            y = u * A[:, 1:2] + v * B[:, 1:2] + (1 - u - v) * C[:, 1:2]
            np.maximum.at(out, (j[ok], i[ok]), y[ok])
    return out


# ---- ground and water
ground = np.fromfile(D / 'data/terrain.bin', np.uint16).reshape(NZ, NX) / 100
V = np.fromfile(D / 'data/water_v.bin', np.float32).reshape(-1, 5)
I = np.fromfile(D / 'data/water_i.bin', np.uint32).reshape(-1, 3)
water = raster(V[I][:, :, :3].astype(float), 2, np.full((H // 2, W // 2), -99.0, np.float32))
at = lambda n: (np.arange(n) + 0.5) / 2
fine = np.array([np.interp(at(W // 2), np.arange(NX), row) for row in ground])
bed = np.array([np.interp(at(H // 2), np.arange(NZ), col) for col in fine.T]).T
wet = water > bed + 0.05  # the water surface goes on under its banks
STEP = 4  # of the grid of 4 m
G = ground[::STEP, ::STEP].copy()
for j in range(G.shape[0]):
    for i in range(G.shape[1]):
        a, b = min(j * STEP * 2, wet.shape[0] - 1), min(i * STEP * 2, wet.shape[1] - 1)
        if wet[a, b]:
            G[j, i] = water[a, b]


def level(x, z):
    fx, fz = np.clip((x - X0) / 16, 0, G.shape[1] - 1.001), np.clip((z - Z0) / 16, 0, G.shape[0] - 1.001)
    i, j = int(fx), int(fz)
    a, b = fx - i, fz - j
    return (G[j, i] * (1 - a) + G[j, i + 1] * a) * (1 - b) + (G[j + 1, i] * (1 - a) + G[j + 1, i + 1] * a) * b


# ---- roofs: the upper surfaces of the houses
raw = b''.join((D / f'data/world.{k}.bin').read_bytes() for k in (0, 1))
roof = np.full((H, W), -99.0, np.float32)
walls = []  # x, z a metre inside the wall, area, colour
for off, nv, ni, *_ in M['chunks']:
    if not ni:
        continue
    p = np.frombuffer(raw, np.float32, nv * 8, off).reshape(-1, 8)[:, :3]
    t = p[np.frombuffer(raw, np.uint32, ni, off + nv * 32).reshape(-1, 3)].astype(float)
    m = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    l = np.linalg.norm(m, axis=1)
    s = (np.abs(m[:, 1]) < 0.2 * l) & (l > 1)
    look = np.frombuffer(raw, np.uint8, nv * 32, off).reshape(-1, 32)
    first = np.frombuffer(raw, np.uint32, ni, off + nv * 32)[::3][s]
    mid = t[s].mean(1)[:, [0, 2]] - look[first][:, [12, 14]].view(np.int8) / 127
    walls.append(np.c_[mid, l[s], look[first][:, 28:31]])
    raster(t[np.abs(m[:, 1]) > 0.25 * np.linalg.norm(m, axis=1)], 1, roof)


def top(x, z):
    i, j = int(x - X0), int(z - Z0)
    return float(roof[j, i]) if 0 <= i < W and 0 <= j < H else -99.0


walls = np.concatenate(walls)
walls = walls[np.argsort(walls[:, 0])]


def colour(P):
    """Mean colour of the walls inside an outline."""
    x0, z0, x1, z1 = P.bounds
    a, b = np.searchsorted(walls[:, 0], [x0, x1])
    q = walls[a:b]
    q = q[(q[:, 1] > z0) & (q[:, 1] < z1)]
    q = q[[P.contains(Point(*p)) for p in q[:, :2]]] if len(q) else q
    return (q[:, 3:] * q[:, 2:3]).sum(0) / q[:, 2].sum() if len(q) else np.array([190, 180, 164])


vert, tris, count, paint = [], [], [], []
for c in M['coll']:
    ring = np.array(c[1:]).reshape(-1, 2)
    P = Polygon(ring)
    if not P.is_valid or P.area < 25:
        continue
    P = P.simplify(0.6)
    if P.geom_type != 'Polygon' or P.is_empty:
        continue
    m = P.centroid
    if not seen(m.x, m.y):
        continue
    far = math.hypot(m.x - CAM[0], m.y - CAM[1])
    if P.area < far / 25:
        continue
    base = min(level(*q) for q in P.exterior.coords) - 1.5
    R = P.exterior.segmentize(14 + far / 60) if far < 900 else P.exterior
    B = np.array(R.coords)[:-1]
    if len(B) > 250:
        continue
    Q = P.buffer(-1.2)
    pin = prep(Q if not Q.is_empty else P)
    x0, z0, x1, z1 = P.bounds
    s = max(1.0, math.sqrt(P.area) / 22)
    grid = [(x, z) for x in np.arange(x0 + s / 2, x1, s) for z in np.arange(z0 + s / 2, z1, s) if pin.contains(Point(x, z))]
    S = np.array([(x, z, top(x, z)) for x, z in grid]).reshape(-1, 3)
    S = S[S[:, 2] > base + 2.5]
    if not len(S):
        S = np.array([[m.x, m.y, max(c[0], base + 4)]])
    med = np.median(S[:, 2])
    S = S[S[:, 2] > base + 0.35 * (med - base)]  # yards inside a block
    if far > 350:
        S = S[S[:, 2] < med + 14]
    lo, hi = np.percentile(S[:, 2], [12, 88])
    # a flat roof, or a big one without a tower: chimneys, fans and skylights would only make it lumpy
    if hi - lo < 2.2 or (P.area > 700 and S[:, 2].max() - np.median(S[:, 2]) < 16):
        S[:, 2] = np.median(S[:, 2])
    near = np.argsort(((B[:, None] - S[None, :, :2]) ** 2).sum(-1), 1)[:, :5]
    pts = np.c_[B, np.median(S[near, 2], 1)]
    # add the points that the roof misses most, until it is close enough
    lim, most = 1.3 + far / 600, 90 if far < 480 else 24 if far < 1000 else 6
    try:
        for _ in range(most):
            T = Delaunay(pts[:, :2])
            k = T.find_simplex(S[:, :2])
            ok = k >= 0
            tr = T.transform[k]
            b2 = np.einsum('ijk,ik->ij', tr[:, :2], S[:, :2] - tr[:, 2])
            w = np.c_[b2, 1 - b2.sum(1)]
            e = np.where(ok, np.abs((pts[T.simplices[k], 2] * w).sum(1) - S[:, 2]), 0)
            e = np.nan_to_num(e)
            n = int(e.argmax())
            if e[n] < lim:
                break
            pts = np.r_[pts, S[n : n + 1]]
        T = Delaunay(pts[:, :2]).simplices
    except Exception:
        continue
    whole = prep(P.buffer(0.3))
    T = [t for t in T if whole.contains(Point(*pts[t, :2].mean(0)))]
    if not T:
        continue
    count.append((len(B), len(pts), len(T), base))
    vert.append(pts)
    tris.append(np.array(T))
    paint.append(colour(P))

order = sorted(range(len(count)), key=lambda i: math.hypot(*(vert[i][:, :2].mean(0) - CAM)))
vert, tris, count, paint = ([L[i] for i in order] for L in (vert, tris, count, paint))
V = np.concatenate(vert)

# ---- streets, tram tracks and trees
roads = []
for r in [dict(r, k=0) for r in M['roads']] + [dict(r, k=1, w=2.6) for r in M['tram']]:
    p = np.array(r['p']).reshape(-1, 2)
    if seen(p[:, 0], p[:, 1]).any():
        roads.append((r['k'], r['w'], p))
T = np.fromfile(D / 'data/trees.bin', np.float32).reshape(-1, 4)
T = T[seen(T[:, 0], T[:, 1], 200)]
r = np.hypot(T[:, 0] - CAM[0], T[:, 1] - CAM[1])
T = T[r.argsort()]

delta = lambda a: np.diff(a, prepend=0)
dm = lambda a: np.round(np.asarray(a) * 10).astype(np.int16)
arrays = {
    'ground': delta(np.round(G.ravel() * 20).astype(np.int16)).astype(np.int16),
    'water': np.packbits(wet.ravel()),
    'ring': np.array([c[0] for c in count], np.uint8),
    'points': np.array([c[1] for c in count], np.uint16),
    'tris': np.array([c[2] for c in count], np.uint16),
    'base': dm([c[3] for c in count]),
    'paint': np.round(np.array(paint)).astype(np.uint8).ravel(),
    'x': delta(dm(V[:, 0])).astype(np.int16),
    'z': delta(dm(V[:, 1])).astype(np.int16),
    'y': delta(dm(V[:, 2])).astype(np.int16),
    'index': np.concatenate(tris).astype(np.uint16).ravel(),
    'roadKind': np.array([q[0] for q in roads], np.uint8),
    'roadWidth': np.array([round(q[1] * 10) for q in roads], np.uint8),
    'roadPoints': np.array([len(q[2]) for q in roads], np.uint8),
    'roadX': delta(dm(np.concatenate([q[2][:, 0] for q in roads]))).astype(np.int16),
    'roadZ': delta(dm(np.concatenate([q[2][:, 1] for q in roads]))).astype(np.int16),
    'treeX': np.round(T[:, 0] * 2).astype(np.int16),
    'treeZ': np.round(T[:, 1] * 2).astype(np.int16),
    'treeKind': (T[:, 2] * 64 + np.clip(T[:, 3] * 20, 1, 63)).astype(np.uint8),
}
head = {'x0': X0, 'z0': Z0, 'gx': G.shape[1], 'gz': G.shape[0], 'step': 16, 'wx': W // 2, 'wz': H // 2, 'arrays': {}}
body = b''
for k, a in arrays.items():
    body += b'\0' * (-len(body) % 4)
    head['arrays'][k] = [type(a[0]).__name__, len(body), len(a)]
    body += a.tobytes()
h = json.dumps(head, separators=(',', ':')).encode()
h += b' ' * (-len(h) % 4)
(D / 'data/intro.bin').write_bytes(struct.pack('<I', len(h)) + h + body)
im = Image.open(D / 'photo/aerial/overview.webp').convert('RGB').resize((1280, 1024), Image.LANCZOS)
im.save(D / 'data/intro.webp', quality=52, method=6)
import gzip
print(len(count), 'houses', len(V), 'points', sum(len(t) for t in tris), 'triangles', len(roads), 'streets', len(T), 'trees')
print({k: len(gzip.compress(a.tobytes())) // 1000 for k, a in arrays.items()}, 'kB packed')
print('intro.bin', len(gzip.compress((D / 'data/intro.bin').read_bytes(), 9)) // 1000, 'kB, intro.webp', (D / 'data/intro.webp').stat().st_size // 1000, 'kB')
