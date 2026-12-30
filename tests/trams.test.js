// The tramway outside the centre: rails on the ground or on a bridge, houses over the street, no railing inside a car
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import zlib from 'node:zlib'
import { build } from '../src/outer/houses.work.js'

const file = (f) => fs.readFileSync(new URL('../public/' + f, import.meta.url)),
  tile = (k) => {
    const b = file(`outer/t/${k}.tile`),
      S = {}
    for (let i = 0; i < b.readUInt32LE(4); i++) {
      const o = 8 + i * 16,
        at = b.readUInt32LE(o + 4),
        d = b.subarray(at, at + b.readUInt32LE(o + 8))
      S[b.toString('latin1', o, o + 4)] = b.readUInt32LE(o + 12) ? zlib.gunzipSync(d) : d
    }
    return S
  },
  u16 = (b, n) => new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + n * 2)),
  pip = (p, x, z) => {
    let c = false
    for (let i = 3, j = p.length - 2; i < p.length; j = i, i += 2)
      if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c
    return c
  },
  high = (H, x, z) => {
    const u = x / 4 + 1,
      v = z / 4 + 1,
      i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      k = j * 67 + i
    return (
      (a + b <= 1
        ? H[k] + (H[k + 1] - H[k]) * a + (H[k + 67] - H[k]) * b
        : H[k + 68] + (H[k + 67] - H[k + 68]) * (1 - a) + (H[k + 1] - H[k + 68]) * (1 - b)) / 100
    )
  }

test('the rails outside the centre lie on the ground or on a bridge', () => {
  const net = JSON.parse(file('photo/trams/net.json'))
  let n = 0,
    off = 0,
    deep = 0
  for (const [key, q] of Object.entries(net)) {
    const [ti, tj] = key.split(',').map(Number)
    if (!q.t || (ti >= 0 && ti < 15 && tj >= 0 && tj < 12)) continue
    const S = tile(key.replace(',', '_')),
      H = u16(S.GRND, 67 * 67),
      D = JSON.parse(S.META).decks || []
    for (const [p] of q.t)
      for (let i = 0, x = 0, z = 0, y = 0; i < p.length; i += 3) {
        x += p[i]
        z += p[i + 1]
        y += p[i + 2]
        const a = x / 100,
          b = z / 100
        if (a < 0 || b < 0 || a > 256 || b > 256) continue
        const wx = a - 1856 + ti * 256,
          wz = b - 1632 + tj * 256,
          g = high(H, a, b)
        let e = y / 100 - g
        for (const d of D)
          if (pip(d, wx, wz)) {
            const f = y / 100 - (d[0] * wx + d[1] * wz + d[2])
            if (Math.abs(f) < Math.abs(e)) e = f
          }
        n++
        if (Math.abs(e) > 0.8) off++
        if (e < -0.4) deep++
      }
  }
  assert.ok(n > 5000, `only ${n} points`)
  assert.ok(off < n * 0.012, `${off} of ${n} points float or are buried`)
  assert.ok(deep < n * 0.001, `${deep} of ${n} points under the ground or a bridge`)
})

test('the skybridge over Kuntokatu in Kauppi leaves the street and the trams free', () => {
  const S = tile('17_3'),
    H = u16(S.GRND, 67 * 67),
    b = S.HOUS,
    r = build(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), H)
  for (const [x, z] of [
    [2545, -702.8],
    [2548, -704],
    [2551, -705]
  ]) {
    for (const p of r.coll) assert.ok(!pip([0, 0, ...p], x, z), `wall in the street at ${x}, ${z}`)
    let low = 1e9
    for (let i = 0; i < r.I.length; i += 3) {
      const q = [0, 1, 2].map((k) => r.I[i + k] * 3),
        [a, c, d] = q.map((o) => [r.P[o] + r.ox, r.P[o + 1], r.P[o + 2] + r.oz])
      const t = [0, 0, 0, a[0], a[2], c[0], c[2], d[0], d[2]]
      if (pip(t, x, z)) low = Math.min(low, a[1], c[1], d[1])
    }
    assert.ok(low > 116 && low < 118, `underside at ${low}`)
    for (let i = 0; i < r.V.length; i += 7)
      if (Math.hypot(r.V[i] + r.ox - x, r.V[i + 2] + r.oz - z) < 2)
        assert.ok(r.V[i + 1] > 116, 'a wall down to the street')
  }
})
