// Worker of outer/far.js. It stays alive: it keeps the unpacked parts of the distant land and makes, for the place where the player is,
//  - cells of the picture windows, squeezed into blocks that the graphics card reads directly (4 bits a pixel),
//  - one net of the land, one of the houses, the wood rows and the list of single trees, everything finer near the player.
// Files: outer/far/ (tools/acquire/outer/far_*.py).
import '../steady.js'
import { gone } from './lmskip.js'
let DIR = '',
  IDX = null
const get = async (f) => {
  const r = await fetch(DIR + f + '?v=' + IDX.v)
  if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(f + ' ' + r.status)
  return r
}
const gunzip = async (f) => {
  const r = await get(f)
  return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
const R = [-1856, -1632, 1984, 1440],
  AX = -12096,
  AZ = -5216,
  X0 = -1856,
  Z0 = -1632
// how far a square is from the player, or from the centre plus k: the ring round the centre stays as fine as it was while the player is there
const away = (x0, z0, s, P) => {
  const a = Math.hypot(Math.max(x0 - P.x, P.x - x0 - s, 0), Math.max(z0 - P.z, P.z - z0 - s, 0)),
    b = Math.max(R[0] - x0 - s, x0 - R[2], R[1] - z0 - s, z0 - R[3], 0) + P.k
  return Math.min(a, b)
}
const sector = (dx, dz) => Math.floor(((Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI)) * 16) & 15,
  CLOSE = 700 // group 0: near the player, groups 1..16: the directions
const group = (x, z, P, r) => (Math.hypot(x - P.x, z - P.z) < CLOSE + r ? 0 : 1 + sector(x - P.x, z - P.z))
// ---------------------------------------------------------------- pictures to blocks (as in farwork.js)
const LIN = new Float32Array(256).map((_, i) => {
    const v = i / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }),
  SR = new Uint8Array(4097).map((_, i) => {
    const v = i / 4096
    return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))
  })
const half = (s, w, h, srgb) => {
  const W = w >> 1,
    H = h >> 1,
    d = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const a = (y * 2 * w + x * 2) * 4,
        b = a + w * 4,
        o = (y * W + x) * 4
      for (let c = 0; c < 3; c++)
        d[o + c] = srgb
          ? SR[((LIN[s[a + c]] + LIN[s[a + 4 + c]] + LIN[s[b + c]] + LIN[s[b + 4 + c]]) * 1024 + 0.5) | 0]
          : (s[a + c] + s[a + 4 + c] + s[b + c] + s[b + 4 + c] + 2) >> 2
    }
  return d
}
function bc1(s, w, h) {
  const bw = Math.max(1, w >> 2),
    bh = Math.max(1, h >> 2),
    out = new Uint8Array(bw * bh * 8),
    D = new DataView(out.buffer),
    R = new Float32Array(16),
    G = new Float32Array(16),
    B = new Float32Array(16)
  for (let j = 0, o = 0; j < bh; j++)
    for (let i = 0; i < bw; i++, o += 8) {
      let mr = 0,
        mg = 0,
        mb = 0
      for (let k = 0; k < 16; k++) {
        const q = (Math.min(h - 1, j * 4 + (k >> 2)) * w + Math.min(w - 1, i * 4 + (k & 3))) * 4
        mr += R[k] = s[q]
        mg += G[k] = s[q + 1]
        mb += B[k] = s[q + 2]
      }
      mr /= 16
      mg /= 16
      mb /= 16
      let rr = 0,
        rg = 0,
        rb = 0,
        gg = 0,
        gb = 0,
        bb = 0
      for (let k = 0; k < 16; k++) {
        const r = R[k] - mr,
          g = G[k] - mg,
          b = B[k] - mb
        rr += r * r
        rg += r * g
        rb += r * b
        gg += g * g
        gb += g * b
        bb += b * b
      }
      let x = 0.5,
        y = 0.75,
        z = 0.4
      for (let k = 0; k < 4; k++) {
        const a = rr * x + rg * y + rb * z,
          b = rg * x + gg * y + gb * z,
          c = rb * x + gb * y + bb * z,
          l = Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) || 1
        x = a / l
        y = b / l
        z = c / l
      }
      const l = Math.hypot(x, y, z) || 1
      x /= l
      y /= l
      z /= l
      let lo = 1e9,
        hi = -1e9
      for (let k = 0; k < 16; k++) {
        const t = (R[k] - mr) * x + (G[k] - mg) * y + (B[k] - mb) * z
        if (t < lo) lo = t
        if (t > hi) hi = t
      }
      const cut = (hi - lo) / 20
      lo += cut
      hi -= cut
      const q = (t) => {
        const c = (v, m) => Math.max(0, Math.min(m, Math.round((v / 255) * m)))
        return (c(mr + x * t, 31) << 11) | (c(mg + y * t, 63) << 5) | c(mb + z * t, 31)
      }
      let a = q(hi),
        b = q(lo)
      if (a < b) {
        const t = a
        a = b
        b = t
      }
      D.setUint16(o, a, true)
      D.setUint16(o + 2, b, true)
      if (a === b) continue
      const e = (c) => [((c >> 11) * 255) / 31, (((c >> 5) & 63) * 255) / 63, ((c & 31) * 255) / 31],
        [ar, ag, ab] = e(a),
        [br, bg, bb2] = e(b),
        dx = br - ar,
        dy = bg - ag,
        dz = bb2 - ab,
        f = 3 / (dx * dx + dy * dy + dz * dz)
      let bits = 0
      for (let k = 15; k >= 0; k--) {
        const t = ((R[k] - ar) * dx + (G[k] - ag) * dy + (B[k] - ab) * dz) * f,
          n = t < 0.5 ? 0 : t < 1.5 ? 2 : t < 2.5 ? 3 : 1
        bits = (bits << 2) | n
      }
      D.setUint32(o + 4, bits >>> 0, true)
    }
  return out
}
const TB = [
  [2, 8],
  [5, 17],
  [9, 29],
  [13, 42],
  [18, 60],
  [24, 80],
  [33, 106],
  [47, 183]
]
function etc1(s, w, h) {
  const bw = Math.max(1, w >> 2),
    bh = Math.max(1, h >> 2),
    out = new Uint8Array(bw * bh * 8),
    P = new Int16Array(48),
    best = { e: 0, hi: 0, a: 0, b: 0 },
    sel = [new Uint8Array(16), new Uint8Array(16)]
  const S = [
      [0, 1, 4, 5, 8, 9, 12, 13],
      [2, 3, 6, 7, 10, 11, 14, 15],
      [0, 1, 2, 3, 4, 5, 6, 7],
      [8, 9, 10, 11, 12, 13, 14, 15]
    ],
    av = new Float32Array(12),
    df = new Float32Array(8)
  const fit = (g, r, gg, b, sl) => {
    let be = 1e9,
      bt = 0
    for (let k = 0; k < 8; k++) {
      const q = S[g][k] * 3
      df[k] = (P[q] - r + P[q + 1] - gg + P[q + 2] - b) / 3
    }
    for (let t = 0; t < 8; t++) {
      const [u, v] = TB[t]
      let e = 0
      for (let k = 0; k < 8 && e < be; k++) {
        const d = Math.abs(df[k]),
          x = Math.min(Math.abs(d - u), Math.abs(d - v))
        e += x * x
      }
      if (e < be) {
        be = e
        bt = t
      }
    }
    const [u, v] = TB[bt]
    for (let k = 0; k < 8; k++) {
      const d = df[k],
        m = Math.abs(d),
        far = Math.abs(m - v) < Math.abs(m - u) ? 1 : 0
      sl[S[g][k]] = (d < 0 ? 2 : 0) | far
    }
    best.e = be
    return bt
  }
  for (let j = 0, o = 0; j < bh; j++)
    for (let i = 0; i < bw; i++, o += 8) {
      for (let k = 0; k < 16; k++) {
        const q = (Math.min(h - 1, j * 4 + (k >> 2)) * w + Math.min(w - 1, i * 4 + (k & 3))) * 4
        P[k * 3] = s[q]
        P[k * 3 + 1] = s[q + 1]
        P[k * 3 + 2] = s[q + 2]
      }
      av.fill(0)
      for (let g = 0; g < 4; g++)
        for (let k = 0; k < 8; k++) {
          const q = S[g][k] * 3
          av[g * 3] += P[q] / 8
          av[g * 3 + 1] += P[q + 1] / 8
          av[g * 3 + 2] += P[q + 2] / 8
        }
      let E = 1e18,
        W0 = 0,
        W1 = 0,
        W2 = 0,
        W3 = 0,
        fl = 0,
        use = 0
      for (let f = 0; f < 2; f++) {
        const a = f * 6,
          b = a + 3,
          c5 = (v) => Math.max(0, Math.min(31, Math.round((v * 31) / 255))),
          A = [c5(av[a]), c5(av[a + 1]), c5(av[a + 2])],
          C = [c5(av[b]), c5(av[b + 1]), c5(av[b + 2])],
          D = C.map((v, k) => v - A[k])
        let d = D.every((v) => v > -5 && v < 4),
          h0,
          h1,
          h2,
          ca,
          cb
        if (d) {
          const x = (v) => (v << 3) | (v >> 2)
          ca = A.map(x)
          cb = C.map(x)
          ;[h0, h1, h2] = A.map((v, k) => (v << 3) | (D[k] & 7))
        } else {
          const c4 = (v) => Math.max(0, Math.min(15, Math.round((v * 15) / 255))),
            p = [0, 1, 2].map((k) => c4(av[a + k])),
            q = [0, 1, 2].map((k) => c4(av[b + k]))
          ca = p.map((v) => v * 17)
          cb = q.map((v) => v * 17)
          ;[h0, h1, h2] = p.map((v, k) => (v << 4) | q[k])
        }
        const sl = sel[f],
          t0 = fit(f * 2, ...ca, sl),
          e0 = best.e,
          t1 = fit(f * 2 + 1, ...cb, sl),
          e = e0 + best.e
        if (e < E) {
          E = e
          W0 = h0
          W1 = h1
          W2 = h2
          W3 = (t0 << 5) | (t1 << 2) | (d ? 2 : 0) | f
          use = f
        }
      }
      out[o] = W0
      out[o + 1] = W1
      out[o + 2] = W2
      out[o + 3] = W3
      let hi = 0,
        lo = 0
      const sl = sel[use]
      for (let k = 0; k < 16; k++) {
        const n = (k & 3) * 4 + (k >> 2)
        hi |= (sl[k] >> 1) << n
        lo |= (sl[k] & 1) << n
      }
      out[o + 4] = hi >> 8
      out[o + 5] = hi & 255
      out[o + 6] = lo >> 8
      out[o + 7] = lo & 255
    }
  return out
}
// ---------------------------------------------------------------- windows of colour, mask and shore
const SZ = [1, 2, 4, 10, 25],
  kept = new Map()
const canvas = (n) => new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true })
// a block of 8 x 8 cells as three bitmaps; where the fine sizes have no file, a part of the next coarser block enlarged
async function block(l, bi, bj) {
  const key = l + '_' + bi + '_' + bj
  let q = kept.get(key)
  if (q) {
    kept.delete(key)
    kept.set(key, q)
    return q
  }
  q = (async () => {
    if (IDX.win[l].includes(bi + '_' + bj)) {
      const b = await (await get(`w${key}.bin`)).arrayBuffer(),
        H = new DataView(b),
        n = [0, 4, 8].map((i) => H.getUint32(i, true))
      let o = 12
      const L = n.map((m) => {
        const s = new Blob([new Uint8Array(b, o, m)], { type: 'image/webp' })
        o += m
        return createImageBitmap(s, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
      })
      return Promise.all(L)
    }
    if (l > 3) return null
    const s = SZ[l] * 1024,
      S = SZ[l + 1] * 1024,
      x = bi * s,
      z = bj * s,
      out = [1024, 512, 512].map((n) => canvas(n))
    for (const c of out) {
      c.imageSmoothingQuality = 'high'
    }
    let any = false
    for (let j = Math.floor(z / S); j * S < z + s; j++)
      for (let i = Math.floor(x / S); i * S < x + s; i++) {
        const p = await block(l + 1, i, j)
        if (!p) continue
        any = true
        out.forEach((c, k) => {
          const n = c.canvas.width,
            f = n / s
          c.drawImage(p[k], (i * S - x) * f, (j * S - z) * f, S * f, S * f)
        })
      }
    if (!any) return null
    {
      const c = out[2],
        d = c.getImageData(0, 0, 512, 512),
        k = SZ[l + 1] / SZ[l]
      for (let i = 0; i < d.data.length; i += 4) d.data[i] = 127.5 + (d.data[i] - 127.5) * k
      c.putImageData(d, 0, 0)
    }
    return out.map((c) => c.canvas)
  })()
  kept.set(key, q)
  q.catch(() => kept.delete(key))
  while (kept.size > 10) {
    const k = kept.keys().next().value
    kept.get(k).then(
      (p) => p?.forEach((b) => b.close?.()),
      () => {}
    )
    kept.delete(k)
  }
  return q
}
let CC = null
// cells of one block: [column, row] inside it (0..7). px: 128, or 64 on small devices. All smaller sizes down to 4 pixels
async function cells(l, bi, bj, list, px, fmt) {
  const p = await block(l, bi, bj),
    h = px / 2
  if (!p) return [null, []]
  CC ||= [canvas(px), canvas(h), canvas(h)]
  const out = [],
    buf = [],
    pack = fmt === 'bc1' ? bc1 : etc1
  for (const [i, j] of list) {
    const c = [[], [], []]
    for (let k = 0; k < 3; k++) {
      const n = k ? h : px,
        f = p[k].width / 8,
        g = CC[k]
      g.drawImage(p[k], i * f, j * f, f, f, 0, 0, n, n)
      let s = g.getImageData(0, 0, n, n).data,
        w = n
      if (k < 2)
        for (;;) {
          c[k].push(pack(s, w, w))
          if (w <= 4) break
          s = half(s, w, w, !k)
          w >>= 1
        }
      else {
        let q = new Uint8Array(w * w)
        for (let a = 0; a < q.length; a++) q[a] = s[a * 4]
        for (;;) {
          c[2].push(q)
          if (w <= 4) break
          const o = q,
            W = w
          w >>= 1
          q = new Uint8Array(w * w)
          for (let y = 0; y < w; y++)
            for (let x = 0; x < w; x++)
              q[y * w + x] =
                (o[y * 2 * W + x * 2] +
                  o[y * 2 * W + x * 2 + 1] +
                  o[(y * 2 + 1) * W + x * 2] +
                  o[(y * 2 + 1) * W + x * 2 + 1] +
                  2) >>
                2
        }
      }
    }
    out.push(c)
    for (const a of c) for (const b of a) buf.push(b.buffer)
  }
  return [out, buf]
}
// ---------------------------------------------------------------- land: sheets of 2048 m = 8 x 8 tiles with four grades of net (A finest .. D)
const base = [],
  fine = new Map() // records; fine: 'si_sj' -> record | promise | null
function net(B, at = 0) {
  const H = new DataView(B.buffer, B.byteOffset + at),
    si = H.getInt16(4, true),
    sj = H.getInt16(6, true),
    nv = H.getUint32(8, true),
    nt = H.getUint32(12, true),
    cnt = new Uint16Array(256)
  for (let i = 0; i < 256; i++) cnt[i] = H.getUint16(16 + i * 2, true)
  const D = B.subarray(at + 528),
    w = (k, i, n = nv) => D[k + i] | (D[k + n + i] << 8),
    V = new Int16Array(nv * 4),
    N = new Int8Array(nv * 4),
    ox = (AX + si * 2048) / 8,
    oz = (AZ + sj * 2048) / 8,
    q = nv * 6
  for (let i = 0; i < nv; i++) {
    V[i * 4] = w(0, i) + ox
    V[i * 4 + 2] = w(nv * 2, i) + oz
    V[i * 4 + 1] = w(nv * 4, i)
    V[i * 4 + 3] = D[q + i]
    const a = (D[q + nv + i] << 24) >> 24,
      b = (D[q + nv * 2 + i] << 24) >> 24
    N[i * 4] = a
    N[i * 4 + 2] = b
    N[i * 4 + 1] = Math.sqrt(Math.max(0, 16129 - a * a - b * b))
  }
  const I = new Uint16Array(nt * 3),
    o = q + nv * 3
  for (let i = 0; i < nt * 3; i++) I[i] = w(o, i, nt * 3)
  const off = new Uint32Array(257)
  for (let i = 0; i < 256; i++) off[i + 1] = off[i] + cnt[i]
  const has = [0, 1, 2, 3].map((l) => off[(l + 1) * 64] > off[l * 64])
  return { si, sj, V, N, I, off, has, map: new Int32Array(nv), mark: 0, x: AX + si * 2048, z: AZ + sj * 2048 }
}
const FAR_ = 9000
async function fetchLand(P) {
  // the fine nets of the sheets that are near
  const L = []
  for (const b of base) {
    const k = b.si + '_' + b.sj
    if (!IDX.net.includes(k)) continue
    const d = away(b.x, b.z, 2048, P)
    if (d < P.n[1] + 600) {
      if (!fine.has(k))
        fine.set(
          k,
          gunzip(`n_${k}.bin`)
            .then((B) => {
              const r = net(B)
              fine.set(k, r)
              return r
            })
            .catch(() => {
              fine.delete(k)
              return null
            })
        )
      L.push(fine.get(k))
    } else if (d > P.n[1] + 2600 && fine.has(k) && fine.get(k).V) fine.delete(k)
  }
  await Promise.all(L)
}
function buildLand(P) {
  // the grade of every tile, then every tile next to a finer one is drawn in that grade too: nets of two grades overlap by one tile and no gap opens
  const g = new Map(),
    key = (i, j) => (j + 512) * 1024 + i + 512,
    S = []
  for (const b of base) {
    const f = fine.get(b.si + '_' + b.sj),
      F = f?.V ? f : null,
      d = away(b.x, b.z, 2048, P),
      small = b.has[2] && d < FAR_
    S.push([b, F, small])
    if (!small) continue
    for (let k = 0; k < 64; k++) {
      const x = b.x + (k & 7) * 256,
        z = b.z + (k >> 3) * 256,
        e = away(x, z, 256, P)
      let l = e < P.n[0] ? 0 : e < P.n[1] ? 1 : 2
      while (l < 2 && !F?.has[l]) l++
      g.set(key(b.si * 8 + (k & 7), b.sj * 8 + (k >> 3)), l)
    }
  }
  const jobs = [] // [record, grade, tile, group]
  for (const [b, F, small] of S) {
    if (!small) {
      jobs.push([b, b.has[3] ? 3 : 2, -1, 1 + sector(b.x + 1024 - P.x, b.z + 1024 - P.z)])
      continue
    }
    for (let k = 0; k < 64; k++) {
      const i = b.si * 8 + (k & 7),
        j = b.sj * 8 + (k >> 3),
        l = g.get(key(i, j)),
        G = group(AX + i * 256 + 128, AZ + j * 256 + 128, P, 0)
      let use = 1 << l
      for (let v = -1; v < 2; v++)
        for (let u = -1; u < 2; u++) {
          const m = g.get(key(i + u, j + v))
          if (m < l) use |= 1 << m
        }
      for (let m = 0; m < 3; m++) if (use & (1 << m)) jobs.push([m < 2 ? F : b, m, k, G])
    }
  }
  jobs.sort((a, b) => a[3] - b[3])
  let nt = 0,
    nv = 0
  for (const [r, l, k] of jobs) {
    if (!r) continue
    const a = l * 64 + Math.max(0, k),
      e = k < 0 ? (l + 1) * 64 : a + 1
    nt += r.off[e] - r.off[a]
  }
  const I = new Uint32Array(nt * 3),
    at = new Uint32Array(18),
    cnt = [0, 0, 0, 0]
  let V = new Int16Array(4 * 90000),
    N = new Int8Array(4 * 90000),
    n = 0,
    q = 0,
    G = 0
  for (const b of S) {
    b[0].map.fill(-1)
    b[1]?.map.fill(-1)
  }
  for (const [r, l, k, grp] of jobs) {
    while (G < grp) at[++G] = q
    if (!r) continue
    const a = r.off[l * 64 + Math.max(0, k)],
      e = r.off[k < 0 ? (l + 1) * 64 : l * 64 + k + 1]
    cnt[l] += e - a
    for (let t = a * 3; t < e * 3; t++) {
      const v = r.I[t]
      let m = r.map[v]
      if (m < 0) {
        if (n * 4 >= V.length) {
          const V2 = new Int16Array(V.length * 2),
            N2 = new Int8Array(V.length * 2)
          V2.set(V)
          N2.set(N)
          V = V2
          N = N2
        }
        m = r.map[v] = n++
        for (let c = 0; c < 4; c++) {
          V[m * 4 + c] = r.V[v * 4 + c]
          N[m * 4 + c] = r.N[v * 4 + c]
        }
      }
      I[q++] = m
    }
  }
  while (G < 17) at[++G] = q
  nv = n
  V = V.slice(0, nv * 4)
  N = N.slice(0, nv * 4)
  return { V, N, I, at, cnt }
}
// ---------------------------------------------------------------- houses: outlines and heights to walls and roofs, kept tile by tile, large houses first
let HS = null
const HD = [1e9, 3800, 2300, 1350, 600, 300]
async function openHouses() {
  const b = await gunzip('houses2.bin')
  let at = 0
  const g = () => {
      let v = 0,
        k = 1,
        c
      do {
        c = b[at++]
        v += (c & 127) * k
        k *= 128
      } while (c & 128)
      return v % 2 ? -(v + 1) / 2 : v / 2
    },
    total = g(),
    cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    solid = [],
    T = new Map()
  let V = new Uint16Array(5e6),
    I = new Uint32Array(6e6),
    px = 0,
    py = 0,
    pz = 0,
    n = 0,
    ni = 0,
    last = null
  for (let k = 0; k < total; k++) {
    const m = g(),
      wc = g(),
      wall = wc & 15,
      cl = wc >> 4,
      y = (py += g()),
      h1 = g(),
      h2 = g(),
      cw = g(),
      cr = g(),
      Q = [],
      seed = (Math.imul(k, 73) ^ (y * 31)) & 255
    let mx = 0,
      mz = 0
    for (let i = 0; i < m; i++) {
      px += g()
      pz += g()
      Q.push([px, pz])
      mx += px / m
      mz += pz / m
    }
    if (gone(mx / 5, mz / 5)) continue // a landmark stands here (landmarks.js)
    const ti = Math.floor((mx / 5 - X0) / 256),
      tj = Math.floor((mz / 5 - Z0) / 256),
      ox = X0 + ti * 256 - 256,
      oz = Z0 + tj * 256 - 256,
      key = (tj + 64) * 256 + ti + 64
    if (key !== last) {
      last = key
      T.set(key, { ti, tj, v0: n, i0: ni, v: new Uint32Array(6), i: new Uint32Array(6) })
    }
    const t = T.get(key)
    if (Q.some(([x, z]) => x > R[0] * 5 && x < R[2] * 5 && z > R[1] * 5 && z < R[3] * 5))
      solid.push([(y + h1) / 5, ...Q.flat().map((q) => q / 5)]) // half inside the centre: the player walks into these
    if ((n + m * 2 + 2) * 8 > V.length) {
      const a = new Uint16Array(V.length * 1.5)
      a.set(V)
      V = a
    }
    if (ni + m * 9 + 18 > I.length) {
      const a = new Uint32Array(I.length * 1.5)
      a.set(I)
      I = a
    }
    const o = n - t.v0,
      fit =
        wall < 8
          ? 7 + 15 * Math.max(1, Math.round((h1 - 7) / 15)) - h1
          : 0 /* whole storeys: the roof never cuts a row of windows */,
      u = (v) => Math.max(0, Math.min(65535, Math.round(v))),
      put = (x, z, h, a = h && h + fit) => {
        const p = n++ * 8
        V[p] = u((x / 5 - ox) * 64)
        V[p + 1] = u((y + h) * 4 + 4000)
        V[p + 2] = u((z / 5 - oz) * 64)
        V[p + 3] = Math.min(65535, a * 13)
        V[p + 4] = wall * 256 + seed
        V[p + 5] = (tj + 64) * 256 + ti + 64
        V[p + 6] = cw
        V[p + 7] = cr
      },
      tri = (a, b, c) => {
        I[ni++] = a
        I[ni++] = b
        I[ni++] = c
      }
    for (const q of Q) {
      put(q[0], q[1], 0)
      put(q[0], q[1], h1)
    }
    for (let i = 0; i < m; i++) {
      const a = o + i * 2,
        b = o + ((i + 1) % m) * 2
      tri(a, a + 1, b)
      tri(b, a + 1, b + 1)
    }
    if (h2) {
      const mid = (a, b) => put((Q[a][0] + Q[b][0]) / 2, (Q[a][1] + Q[b][1]) / 2, h1 + h2),
        r = o + m * 2
      mid(1, 2)
      mid(3, 0)
      const s = (i) => o + i * 2 + 1
      tri(s(0), r + 1, s(1))
      tri(s(1), r + 1, r)
      tri(s(2), r, s(3))
      tri(s(3), r, r + 1)
      tri(s(1), r, s(2))
      tri(s(3), r + 1, s(0))
    } else {
      const L = Q.map((_, i) => i)
      let guard = 200
      while (L.length > 2 && guard--) {
        let done = false
        for (let i = 0; i < L.length; i++) {
          const a = L[(i + L.length - 1) % L.length],
            b = L[i],
            c = L[(i + 1) % L.length]
          if (
            L.length > 3 &&
            (cross(Q[a], Q[b], Q[c]) <= 0 ||
              L.some(
                (q) =>
                  q !== a &&
                  q !== b &&
                  q !== c &&
                  cross(Q[a], Q[b], Q[q]) >= 0 &&
                  cross(Q[b], Q[c], Q[q]) >= 0 &&
                  cross(Q[c], Q[a], Q[q]) >= 0
              ))
          )
            continue
          tri(o + a * 2 + 1, o + c * 2 + 1, o + b * 2 + 1)
          L.splice(i, 1)
          done = true
          break
        }
        if (!done) L.splice(0, 1)
      }
    }
    for (let c = cl; c < 6; c++) {
      t.v[c] = n - t.v0
      t.i[c] = ni - t.i0
    }
  }
  HS = { V: V.slice(0, n * 8), I: I.slice(0, ni), T: [...T.values()] }
  return { solid, n: total }
}
// The whole far land stays below the 629,490 triangles of the old one everywhere: rows of woods and single trees take 208,500 at most (cap in buildTrees), the houses get what the land has left.
let LT = 0
const REST = 629000 - 208500
function buildHouses(P) {
  let r,
    q = (P.low ? 0.8 : 1) * (P.k ? 1.1 : 0.74)
  do r = pickHouses(P, q)
  while (r.ni > (REST - LT) * 3 && (q *= 0.94) > 0.2)
  return putHouses(r)
}
function pickHouses(P, q) {
  const L = []
  let nv = 0,
    ni = 0
  for (const t of HS.T) {
    const d = away(X0 + t.ti * 256, Z0 + t.tj * 256, 256, P)
    let c = 0
    while (c < 5 && d < HD[c + 1] * q) c++
    if (!t.i[c]) continue
    L.push([t, c, group(X0 + t.ti * 256 + 128, Z0 + t.tj * 256 + 128, P, 150)])
    nv += t.v[c]
    ni += t.i[c]
  }
  return { L, nv, ni }
}
function putHouses({ L, nv, ni }) {
  L.sort((a, b) => a[2] - b[2])
  const A = new Uint16Array(nv * 4),
    B = new Uint16Array(nv * 4),
    I = new Uint32Array(ni),
    at = new Uint32Array(18)
  let v = 0,
    i = 0,
    G = 0
  for (const [t, c, g] of L) {
    while (G < g) at[++G] = i
    for (let k = 0, o = t.v0 * 8, p = v * 4; k < t.v[c]; k++, o += 8, p += 4) {
      A[p] = HS.V[o]
      A[p + 1] = HS.V[o + 1]
      A[p + 2] = HS.V[o + 2]
      A[p + 3] = HS.V[o + 3]
      B[p] = HS.V[o + 4]
      B[p + 1] = HS.V[o + 5]
      B[p + 2] = HS.V[o + 6]
      B[p + 3] = HS.V[o + 7]
    }
    for (let k = 0; k < t.i[c]; k++) I[i++] = HS.I[t.i0 + k] + v
    v += t.v[c]
  }
  while (G < 17) at[++G] = i
  return { A, B, I, at }
}
// ---------------------------------------------------------------- wood rows in three densities
const CD = [800, 3300],
  CE = 7000,
  CF = 16000 // from CE on half of the cards, wider ones; none behind CF
let CB = null
const CS = new Map()
function openCards(B) {
  const H = new DataView(B.buffer, B.byteOffset),
    n = H.getUint32(4, true),
    nt = H.getUint32(8, true),
    T = []
  let at = 0
  for (let i = 0; i < nt; i++) {
    const o = 12 + i * 8,
      c = H.getUint16(o + 6, true)
    T.push([H.getInt16(o, true), H.getInt16(o + 2, true), H.getUint16(o + 4, true), at, c])
    at += c
  }
  return { n, T, B: B.subarray(12 + nt * 8) }
}
async function fetchCards(P) {
  CB ||= openCards(await gunzip('cards.bin'))
  const L = []
  for (const k of IDX.cards) {
    const [i, j] = k.split('_').map(Number),
      d = away(AX + i * 2048, AZ + j * 2048, 2048, P)
    if (d < CD[0] * 1.75 + 600) {
      if (!CS.has(k))
        CS.set(
          k,
          gunzip(`c_${k}.bin`)
            .then((B) => {
              const r = openCards(B)
              CS.set(k, r)
              return r
            })
            .catch(() => {
              CS.delete(k)
              return null
            })
        )
      L.push(CS.get(k))
    } else if (d > CD[0] * 1.75 + 2600 && CS.get(k)?.T) CS.delete(k)
  }
  await Promise.all(L)
}
function buildCards(P) {
  const m = P.k ? 1.75 : 0.97
  const L = Array.from({ length: 9 }, () => []) /* 0: near the player */,
    num = new Array(9).fill(0),
    have = new Set([...CS].filter(([, r]) => r?.T).map(([k]) => k))
  for (const r of [CB, ...CS.values()]) {
    if (!r?.T) continue
    for (const [i, j, d, at, c] of r.T) {
      const x = X0 + i * 256,
        z = Z0 + j * 256,
        e = away(x, z, 256, P)
      let w = e < CD[0] * m ? 0 : e < CD[1] * m ? 1 : 2
      if (x < AX - 2048 || x >= 11264 + 1216 || z < AZ - 2048 || z >= 9120 + 2048) w = 2
      else if (
        !w &&
        (x >= 9152 || z >= 8608 || !have.has(Math.floor((x - AX) / 2048) + '_' + Math.floor((z - AZ) / 2048)))
      )
        w = 1
      if (w !== d || e > CF) continue
      const s = (group(x + 128, z + 128, P, 0) + 1) >> 1
      const half = e > CE * m ? 2 : 1
      L[s].push([r, at, c, half])
      num[s] += Math.ceil(c / half)
    }
  }
  return L.map((l, s) => {
    const m = num[s],
      A = new Float32Array(m * 4),
      Q = new Uint8Array(m * 4)
    let o = 0
    for (const [r, at, c, half] of l) {
      const B = r.B,
        n = r.n,
        w = (k, i) => B[k * 2 * n + i] | (B[(k * 2 + 1) * n + i] << 8)
      for (let i = at; i < at + c; i += half, o += 4) {
        A[o] = w(0, i) * 0.75 - 24576
        A[o + 1] = w(2, i) / 20
        A[o + 2] = w(1, i) * 0.75 - 24576
        A[o + 3] = B[6 * n + i] * (half > 1 ? 2.8 : 2)
        Q[o] = B[7 * n + i]
        Q[o + 1] = B[8 * n + i]
        Q[o + 2] = B[9 * n + i]
        Q[o + 3] = B[10 * n + i]
      }
    }
    return { A, Q }
  })
}
// ---------------------------------------------------------------- single trees of the middle distance. K: what the pictures of trees3d.js need of each kind: [set, height, radius] lists
const TS = new Map()
let KN = null
async function fetchTrees(P, r) {
  const L = []
  for (const k of IDX.trees) {
    const [i, j] = k.split('_').map(Number),
      d = away(AX + i * 2048, AZ + j * 2048, 2048, { ...P, k: P.k + r - 700 })
    if (d < r + 300) {
      if (!TS.has(k))
        TS.set(
          k,
          gunzip(`t_${k}.bin`)
            .then((B) => {
              const H = new DataView(B.buffer, B.byteOffset),
                at = [0]
              for (let q = 0; q < 64; q++) at.push(at[q] + H.getUint16(4 + q * 2, true))
              const o = { i, j, at, n: at[64], B: B.subarray(132) }
              TS.set(k, o)
              return o
            })
            .catch(() => {
              TS.delete(k)
              return null
            })
        )
      L.push(TS.get(k))
    } else if (d > r + 2300 && TS.get(k)?.B) TS.delete(k)
  }
  await Promise.all(L)
}
const DENS = 460 // trees a tile (7000/km2) close by; fewer further off, where the rows and the leaf roof begin
function buildTrees(P, r) {
  const L = []
  let n = 0
  for (const s of TS.values()) {
    if (!s?.B) continue
    for (let k = 0; k < 64; k++) {
      const c = s.at[k + 1] - s.at[k]
      if (!c) continue
      const ti = s.i * 8 + (k & 7) - 40,
        tj = s.j * 8 + (k >> 3) - 14,
        x = X0 + ti * 256,
        z = Z0 + tj * 256,
        a = Math.hypot(Math.max(x - P.x, P.x - x - 256, 0), Math.max(z - P.z, P.z - z - 256, 0)),
        b = Math.max(R[0] - x - 256, x - R[2], R[1] - z - 256, z - R[3], 0) + P.k
      if (a > r && b > 640) continue
      const m = Math.min(
        c,
        Math.round(
          (P.low ? 0.6 : 1) *
            Math.max(a < r ? DENS * Math.min(1, Math.max(0.35, 1.5 - a / 850)) : 0, b < 640 ? P.ring : 0)
        )
      )
      L.push([s, s.at[k], m, ti, tj, group(x + 128, z + 128, P, 0)])
      n += m
    }
  }
  if (n > 38000) {
    const f = 38000 / n
    n = 0
    for (const l of L) n += l[2] = Math.floor(l[2] * f)
  } // the largest of every tile come first
  L.sort((a, b) => a[5] - b[5])
  const h = Math.max(1, Math.ceil(n / 1024)),
    F = new Float32Array(2048 * h * 4),
    tix = new Int32Array(n),
    at = new Uint32Array(18)
  let o = 0,
    G = 0
  for (const [s, a, m, ti, tj, g] of L) {
    while (G < g) at[++G] = o
    const B = s.B,
      N = s.n,
      w = (k, i) => B[k * 2 * N + i] | (B[(k * 2 + 1) * N + i] << 8),
      q = (k, i) => B[(6 + k) * N + i]
    for (let i = a; i < a + m; i++, o++) {
      const e = o * 8,
        sd = q(5, i),
        v = KN[q(2, i)],
        [set, H, r0] = v[sd % v.length],
        sy = q(0, i) / 7 / H
      F[e] = w(0, i) / 256 + X0 + ti * 256
      F[e + 1] = w(2, i) / 20 - 0.1
      F[e + 2] = w(1, i) / 256 + Z0 + tj * 256
      F[e + 3] = (q(3, i) / 256) * Math.PI * 2
      F[e + 4] = Math.min(1.7, Math.max(0.6, q(1, i) / 25 / r0 / sy)) * sy
      F[e + 5] = sy
      F[e + 6] = (q(4, i) & 7) + 8 * set
      F[e + 7] = sd + ((q(4, i) >> 3) / 32) * 0.96
      tix[o] = (tj + 64) * 128 + ti + 64
    }
  }
  while (G < 17) at[++G] = o
  return { F, h, n, tix, at }
}
const J = {
  async init(dir, idx) {
    DIR = dir
    IDX = idx
    const B = await gunzip('base.bin'),
      H = new DataView(B.buffer, B.byteOffset),
      n = H.getUint32(0, true)
    let o = 4 + n * 4
    for (let i = 0; i < n; i++) {
      base.push(net(B, o))
      o += H.getUint32(4 + i * 4, true)
    }
    return [base.length, []]
  },
  cells: (...a) => cells(...a),
  async land(P) {
    P = {
      ...P,
      n: P.k ? [1650, 4000] : [1300, 3700],
      k: P.k + 1100
    } /* round the centre the finest net is only needed at its edge */
    await fetchLand(P)
    const r = buildLand(P)
    LT = r.I.length / 3
    return [r, [r.V.buffer, r.N.buffer, r.I.buffer]]
  },
  async openHouses() {
    return [await openHouses(), []]
  },
  houses(P) {
    const r = buildHouses(P)
    return [r, [r.A.buffer, r.B.buffer, r.I.buffer]]
  },
  async cards(P) {
    await fetchCards(P)
    const r = buildCards(P)
    return [r, r.flatMap((q) => [q.A.buffer, q.Q.buffer])]
  },
  async trees(P, r, k) {
    if (k) KN = k
    await fetchTrees(P, r)
    const o = buildTrees(P, r)
    return [o, [o.F.buffer, o.tix.buffer]]
  }
}
onmessage = async ({ data: { id, job, a } }) => {
  try {
    const [r, t] = await J[job](...a)
    postMessage({ id, r }, t)
  } catch (e) {
    postMessage({ id, e: String(e?.stack || e) })
  }
}
