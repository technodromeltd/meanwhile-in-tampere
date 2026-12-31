"""Refit outer road bumps to the one-metre terrain product used to build the tiles.

    python3 tools/road_profiles.py /path/to/tools/raw2/outer/mid/terrain [--write]

Needs NumPy and Pillow with WebP. Source heights include the road survey fit.
This measures agreement with that product, not absolute survey accuracy.
"""
import argparse
import gzip
import io
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'public'
OUT = ROOT / 'outer'
# Offsets in metres. Only six triangles meet each interior vertex. Their
# barycentric weight falls to zero on the edge opposite the vertex.
DZ, DX = np.mgrid[-3:4, -3:4]
WEIGHT = np.maximum(0, 4 - np.maximum.reduce([abs(DX), abs(DZ), abs(DX + DZ)])) / 4


def sections(path):
    data = path.read_bytes()
    if data[:4] != b'OTL1':
        raise ValueError(f'Bad tile {path}')
    out = {}
    for i in range(struct.unpack_from('<I', data, 4)[0]):
        tag, start, size, raw = struct.unpack_from('<4sIII', data, 8 + 16 * i)
        if tag in (b'GRND', b'CLAS', b'META'):
            chunk = data[start:start + size]
            out[tag] = gzip.decompress(chunk) if raw else chunk
    return out


def surface(h):
    """4 m mesh sampled every metre, in cm, on the same triangles as tile.work.js."""
    u = np.arange(257) / 4
    i = np.minimum(u.astype(int), 63)
    a = u - i
    b = a[:, None]
    j = i[:, None]
    return (h[j, i] * np.maximum(0, 1 - a - b) + h[j, i + 1] * np.minimum(a, 1 - b)
            + h[j + 1, i] * np.minimum(b, 1 - a) + h[j + 1, i + 1] * np.maximum(0, a + b - 1))


def rougher(err, road, z, x, delta):
    """Compare slope changes against the reference along all crossing road lines.

    A node can be the first, middle or last of the three 4 m samples.
    On a hillside a large change in height can be quite correct.
    """
    offsets = np.arange(-8, 9, 4)
    for dz, dx in ((0, 1), (1, 0), (1, -1), (1, 1)):
        line = (z + dz * offsets, x + dx * offsets)
        lane = road[line]
        triplets = lane[:-2] & lane[1:-1] & lane[2:]
        old = np.diff(err[line], n=2)
        new = old + np.array([delta, -2 * delta, delta])
        if np.any(triplets & (abs(new) > abs(old) + 4)):
            return True
    return False


def refit(h, goal, road, protected):
    # Leave the seam and the next row (also used for the neighbour's normals)
    # alone. Never invent heights in a hole or flatten a genuine hill.
    diff = goal[::4, ::4] - h
    candidates = road[::4, ::4] & (abs(diff) >= 5) & (abs(diff) <= 25)
    candidates[:2] = candidates[-2:] = False
    candidates[:, :2] = candidates[:, -2:] = False
    if not candidates.any():
        return [], [], []
    before = surface(h) - goal
    err = before.copy()
    changes = []
    for j, i in zip(*np.nonzero(candidates)):
        z, x = j * 4, i * 4
        area = np.s_[z-3:z+4, x-3:x+4]
        # Check the whole footprint for buildings, water and unexpected
        # vertical separation (a cutting may belong to a neighbouring tile).
        if protected[z-4:z+5, x-4:x+5].any() or abs(before[area]).max() > 40:
            continue
        lane = road[area] & (WEIGHT > 0)
        if lane.sum() < 12:
            continue
        # Least-squares correction in whole centimetres, limited to 15 cm
        # and never past the reference height. Use the already refitted
        # neighbours to reject changes that would create a new bump.
        w, e = WEIGHT[lane], err[area][lane]
        d = round(-np.dot(w, e) / np.dot(w, w))
        delta = int(np.sign(d) * min(abs(d), abs(diff[j, i]), 15))
        if abs(delta) < 3 or delta * diff[j, i] <= 0:
            continue
        new = e + delta * w
        if new @ new > 0.8 * (e @ e) or abs(new).max() > abs(e).max():
            continue
        # Protect the entire footprint, including the verge and footway.
        off = ~road[area]
        changed = abs(err[area] + delta * WEIGHT)
        if np.any(abs(new) > np.maximum(abs(e), 5)) or np.any(changed[off] > abs(before[area][off]) + 3):
            continue
        if rougher(err, road, z, x, delta):
            continue
        err[area] += delta * WEIGHT
        # GRND has a one-node halo on all sides. Store the expected old
        # value too, so regenerated tiles ignore stale corrections.
        changes.extend([int((j + 1) * 67 + i + 1), int(h[j, i]), int(h[j, i] + delta)])
    changed = road & (before != err)
    return changes, before[changed].tolist(), err[changed].tolist()


def generate(directory):
    repairs = json.loads((OUT / 'mend.json').read_text())
    beds = json.loads((ROOT / 'photo/lakes/bed.json').read_text())
    corrections, old, new = {}, [], []
    tiles = 0
    for path in sorted((OUT / 't').glob('*.tile')):
        key = path.stem.replace('_', ',')
        if key in repairs or key in beds:
            continue
        sec = sections(path)
        if b'CLAS' not in sec or json.loads(sec.get(b'META', b'{}')).get('decks'):
            continue
        grnd = sec[b'GRND']
        h = np.frombuffer(grnd, '<u2', 67 * 67).reshape(67, 67)[1:-1, 1:-1]
        # CLAS is a half-metre picture with a 4 m apron. Require all
        # four pixels touching each sample to be carriageway.
        rgba = np.asarray(Image.open(io.BytesIO(sec[b'CLAS'])).convert('RGBA'))
        pixels = rgba[7:521, 7:521].reshape(257, 2, 257, 2, 4)
        road = pixels[..., 0].min(axis=(1, 3)) > 160
        if not road.any():
            continue
        with np.load(directory / (path.stem + '.npz')) as src:
            goal = src['h'].astype(float) / 2
            block = (src['wl'] > 0) | (pixels[..., 3].min(axis=(1, 3)) < 240)
        wl = np.frombuffer(grnd, 'u1', 65 * 65, 8982 + 4 * grnd[8978])
        block[::4, ::4] |= wl.reshape(65, 65) != 0
        updates, a, b = refit(h, goal, road, block)
        tiles += 1
        if updates:
            corrections[key] = updates
            old.extend(a)
            new.extend(b)
    if not corrections:
        raise ValueError('No matching road profiles found')
    print(f'{tiles} tiles checked. {len(corrections)} tiles with {sum(map(len, corrections.values())) // 3} adjustments.')
    print(f'{len(old)} changed 1 m road samples')
    for title, values in [('before', old), ('after', new)]:
        a = np.abs(values)
        print(f'{title} RMS {np.sqrt(np.mean(a**2)):.2f} cm, above 5 cm {sum(a > 5)}, above 10 cm {sum(a > 10)}')
    return corrections


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('terrain', type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    result = generate(args.terrain)
    if args.write:
        data = json.dumps(result, separators=(',', ':'))
        (OUT / 'road-profiles.json').write_text(data + '\n')
