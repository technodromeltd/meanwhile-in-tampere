"""The picture under the flight to a far place (src/flight.js): the whole area from above, 5 m a pixel, north up.

It is put together from pictures that the game has already: photo/aerial/overview.webp (centre) and photo/far/land_high_*.webp
(everything round it, in four fields that get coarser with the distance, see farUV in src/far3d.js).

    python3 tools/build_flight.py
"""
import json, struct
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, median_filter

D = Path(__file__).resolve().parent.parent / 'public/photo'
X0, Z0, W, H, M = -12096, -5216, 21248, 13824, 5  # AREA in src/outer/index.js; metres a pixel
w, h = round(W / M), round(H / M)
C, LN = 1200, np.log(1 + 20000 / 1200)
x, z = np.meshgrid(X0 + (np.arange(w) + 0.5) * M - 64, Z0 + (np.arange(h) + 0.5) * M + 96)
ax, az = np.abs(x) - 1920, np.abs(z) - 1536
ns = az > ax
d = np.maximum(np.maximum(ax, az), 0)
s = np.where(ns, x, z) / (np.where(ns, 1920, 1536) + d) * 0.5 + 0.5
t = np.log(1 + d / C) / LN
layer = np.where(ns, np.where(z < 0, 0, 2), np.where(x > 0, 1, 3))
out = np.zeros((h, w, 3), np.float32)


def take(a, u, v):  # u, v: 0..1
    p = [v * a.shape[0] - 0.5, u * a.shape[1] - 0.5]
    return np.stack([map_coordinates(a[..., k], p, order=1, mode='nearest') for k in range(3)], -1)


for i in range(4):
    m = layer == i
    out[m] = take(np.asarray(Image.open(D / f'far/land_high_{i}.webp').convert('RGB'), np.float32), s[m], t[m])
c = np.asarray(Image.open(D / 'aerial/overview.webp').convert('RGB').resize((768, 615), Image.LANCZOS), np.float32)
core = d <= 0
mid = take(c, x[core] / 3840 + 0.5, z[core] / 3072 + 0.5)


def water(a):  # dark and not green
    return (a.max(-1) < 100) & (a[..., 1] - np.maximum(a[..., 0], a[..., 2]) < 7) & (a[..., 2] > a[..., 0] - 1)


rim, land = (d > 0) & (d < 900), ~water(mid)
ring = out[rim]
ring = ring[~water(ring)]
mid *= np.clip(np.median(ring.mean(-1)) / np.median(mid[land].mean(-1)), 0.7, 1.6)  # one brightness for both
wet = np.zeros((h, w), np.float32)
raw = out.copy()
raw[core] = take(c, x[core] / 3840 + 0.5, z[core] / 3072 + 0.5)
wet[median_filter(water(raw).astype(np.uint8), 9) > 0] = 1
# streets are as dark as water: in the centre the map of the loading scene tells (tools/build_intro.py)
f = (D.parent / 'data/intro.bin').read_bytes()
n = struct.unpack('<I', f[:4])[0]
q = json.loads(f[4 : 4 + n])
_, at, size = q['arrays']['water']
m = np.unpackbits(np.frombuffer(f, np.uint8, size, 4 + n + at))[: q['wx'] * q['wz']].reshape(q['wz'], q['wx'])
i = np.clip(((x[core] + 64 - q['x0']) / 3840 * q['wx']).astype(int), 0, q['wx'] - 1)
j = np.clip(((z[core] - 96 - q['z0']) / 3072 * q['wz']).astype(int), 0, q['wz'] - 1)
wet[core] = m[j, i]
out[core] = mid
r, g, b = np.moveaxis(out, -1, 0)  # the floor of the woods, where the game draws the trees itself, is brown
wood = gaussian_filter(((r > b + 14) & (abs(r - g) < 12) & (r < 135)).astype(np.float32), 2)[..., None]
out *= 1 - wood * np.array([0.42, 0.14, 0.22], np.float32)
wet = gaussian_filter(wet, 1.2)[..., None]
out = out * (1 - wet) + np.array([24, 42, 56], np.float32) * wet  # the lakes were taken on several days
out = out * 1.12 + 6
i, j = np.meshgrid(np.arange(w), np.arange(h))
e = np.clip(np.minimum(np.minimum(i, w - 1 - i), np.minimum(j, h - 1 - j)) / 300, 0, 1)[..., None]  # the edge is lost in haze
out = np.array([169, 188, 198]) * (1 - e) + out * e
im = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
im.save(D / 'aerial/flight.webp', quality=50, method=6)
print(im.size, (D / 'aerial/flight.webp').stat().st_size // 1000, 'kB')
