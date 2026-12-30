// Worker of far3d.js: unpacks the net of the distant land and squeezes the pictures into blocks the graphics card reads directly (4 bits a pixel).
import './steady.js'
const gunzip = async (u) => {
  const r = await fetch(u)
  if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(u + ' ' + r.status)
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
const RECT = [-1856, -1632, 1984, 1440]
async function land(u) {
  const b = await gunzip(u),
    H = new DataView(b),
    n = H.getUint32(4, true),
    t = H.getUint32(8, true),
    cell = H.getUint32(12, true),
    o = H.getInt32(16, true),
    ns = H.getUint32(20, true),
    cnt = Array.from({ length: ns }, (_, i) => H.getUint32(24 + i * 4, true)),
    B = new Uint8Array(b, 24 + ns * 4)
  const P = [],
    v = new Float32Array(n * 3)
  for (let c = 0; c < 3; c++) {
    let s = 0
    const at = c * n * 2,
      k = [0, 2, 1][c],
      f = c < 2 ? cell : 0.1,
      z = c < 2 ? o : 0
    for (let i = 0; i < n; i++) {
      const q = B[at + i] | (B[at + n + i] << 8)
      s += q & 1 ? -((q + 1) >> 1) : q >> 1
      v[i * 3 + k] = s * f + z
    }
  }
  const I = new Uint32Array(t * 3),
    a = n * 6,
    m = t * 3
  let hi = -1
  for (let i = 0; i < m; i++) {
    const x = hi + 1 - (B[a + i] | (B[a + m + i] << 8) | (B[a + 2 * m + i] << 16))
    I[i] = x
    if (x > hi) hi = x
  }
  // normals, then a skirt down the edge of the game's ground
  const N = new Float32Array(n * 3)
  for (let i = 0; i < m; i += 3) {
    const p = I[i] * 3,
      q = I[i + 1] * 3,
      r = I[i + 2] * 3,
      ax = v[q] - v[p],
      ay = v[q + 1] - v[p + 1],
      az = v[q + 2] - v[p + 2],
      bx = v[r] - v[p],
      by = v[r + 1] - v[p + 1],
      bz = v[r + 2] - v[p + 2]
    let x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx
    if (y < 0) {
      const w = I[i + 1]
      I[i + 1] = I[i + 2]
      I[i + 2] = w
      x = -x
      y = -y
      z = -z
    }
    for (const k of [p, q, r]) {
      N[k] += x
      N[k + 1] += y
      N[k + 2] += z
    }
  }
  const X = [],
    S = []
  let at = 0
  const side = (k) => {
    const x = v[k * 3],
      z = v[k * 3 + 2]
    if (x < RECT[0] || x > RECT[2] || z < RECT[1] || z > RECT[3]) return 0
    return (x === RECT[0]) | ((x === RECT[2]) << 1) | ((z === RECT[1]) << 2) | ((z === RECT[3]) << 3)
  }
  cnt.forEach((c) => {
    const add = []
    for (let i = at * 3; i < (at + c) * 3; i += 3)
      for (let e = 0; e < 3; e++) {
        const p = I[i + e],
          q = I[i + ((e + 1) % 3)]
        if (side(p) & side(q)) {
          const w = n + X.length / 4
          X.push(p, -8, q, -8)
          add.push(p, w, q, q, w, w + 1)
          S.push(p, q)
        }
      }
    P.push([at * 3, c * 3, add])
    at += c
  })
  const all = n + S.length,
    V = new Float32Array(all * 3),
    M = new Int8Array(all * 4)
  V.set(v)
  S.forEach((p, k) => {
    V[(n + k) * 3] = v[p * 3]
    V[(n + k) * 3 + 1] = v[p * 3 + 1] - 8
    V[(n + k) * 3 + 2] = v[p * 3 + 2]
  })
  for (let i = 0; i < all; i++) {
    const p = (i < n ? i : S[i - n]) * 3,
      l = 127 / (Math.hypot(N[p], N[p + 1], N[p + 2]) || 1)
    M[i * 4] = N[p] * l
    M[i * 4 + 1] = N[p + 1] * l
    M[i * 4 + 2] = N[p + 2] * l
  }
  // skirt vertices were counted two for each edge, in the order of S
  let k = 0
  const idx = P.map(([s, c, add]) => {
    const r = new Uint32Array(c + add.length)
    r.set(I.subarray(s, s + c))
    for (let i = 0; i < add.length; i += 6, k += 2) {
      const w = n + k
      r.set([add[i], w, add[i + 2], add[i + 2], w, w + 1], c + i)
    }
    return r
  })
  return [{ V, M, idx }, [V.buffer, M.buffer, ...idx.map((i) => i.buffer)]]
}
// ---------------------------------------------------------------- pictures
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
async function picture(u, layers, srgb, fmt) {
  // the layers lie below each other in the file
  const r = await fetch(u)
  if (!r.ok || !/image/.test(r.headers.get('content-type') || '')) throw new Error(u + ' ' + r.status)
  const bm = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }),
    w = bm.width,
    h = bm.height / layers,
    out = [],
    buf = [],
    cv = new OffscreenCanvas(w, h),
    g = cv.getContext('2d', { willReadFrequently: true })
  for (let l = 0; l < layers; l++) {
    g.drawImage(bm, 0, -l * h)
    let s = g.getImageData(0, 0, w, h).data,
      W = w,
      H = h
    const lv = []
    if (fmt === 'r8') {
      let q = new Uint8Array(W * H)
      for (let i = 0; i < q.length; i++) q[i] = s[i * 4]
      for (;;) {
        lv.push([W, H, q])
        if (H < 2) break
        const a = q,
          w0 = W
        W >>= 1
        H >>= 1
        q = new Uint8Array(W * H)
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++)
            q[y * W + x] =
              (a[y * 2 * w0 + x * 2] +
                a[y * 2 * w0 + x * 2 + 1] +
                a[(y * 2 + 1) * w0 + x * 2] +
                a[(y * 2 + 1) * w0 + x * 2 + 1] +
                2) >>
              2
      }
    } else
      for (;;) {
        lv.push([W, H, fmt === 'bc1' ? bc1(s, W, H) : etc1(s, W, H)])
        if (H <= 4) break
        s = half(s, W, H, srgb)
        W >>= 1
        H >>= 1
      }
    out.push(lv)
    buf.push(...lv.map((q) => q[2].buffer))
  }
  bm.close()
  return [{ w, h, lv: out }, buf]
}
// ---------------------------------------------------------------- houses: outlines and heights to walls and roofs, one mesh for each wedge, near and far
async function houses(u) {
  const b = new Uint8Array(await gunzip(u))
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
    cnt = Array.from({ length: 32 }, g),
    V = [],
    A = [],
    out = [],
    solid = [],
    cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  let px = 0,
    py = 0,
    pz = 0,
    n = 0
  for (const c of cnt) {
    const I = []
    for (let k = 0; k < c; k++) {
      const m = g(),
        wall = g(),
        y = (py += g()),
        h1 = g(),
        h2 = g(),
        P = [],
        seed = (Math.imul(n++, 73) ^ (y * 31)) & 255
      for (let i = 0; i < m; i++) {
        px += g()
        pz += g()
        P.push([px, pz])
      }
      let mx = 0,
        mz = 0
      for (const [x, z] of P) {
        mx += x / m
        mz += z / m
      }
      const ti = Math.max(0, Math.floor((mx / 5 + 1856) / 256) + 64),
        tj = Math.max(0, Math.floor((mz / 5 + 1632) / 256) + 64) // the tile of the middle of the corners: the whole house goes when that tile is built near by
      if (P.some(([x, z]) => x > RECT[0] * 5 && x < RECT[2] * 5 && z > RECT[1] * 5 && z < RECT[3] * 5))
        solid.push([(y + h1) / 5, ...P.flat().map((q) => q / 5)]) // half inside the world: the player walks into these
      const o = V.length / 3,
        fit =
          wall < 8
            ? 7 + 15 * Math.max(1, Math.round((h1 - 7) / 15)) - h1
            : 0 /* whole storeys: the roof never cuts a row of windows */,
        put = (x, z, h, a = h && h + fit) => {
          V.push(x / 5, (y + h) / 5, z / 5)
          A.push(Math.min(65535, a * 13), wall * 256 + seed, ti, tj)
        }
      for (const q of P) {
        put(q[0], q[1], 0)
        put(q[0], q[1], h1)
      }
      for (let i = 0; i < m; i++) {
        const a = o + i * 2,
          b = o + ((i + 1) % m) * 2
        I.push(a, a + 1, b, b, a + 1, b + 1)
      }
      if (h2) {
        const mid = (a, b) => put((P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2, h1 + h2),
          r = o + m * 2
        mid(1, 2)
        mid(3, 0)
        const t = (i) => o + i * 2 + 1
        I.push(t(0), r + 1, t(1), t(1), r + 1, r, t(2), r, t(3), t(3), r, r + 1, t(1), r, t(2), t(3), r + 1, t(0))
      } else {
        const L = P.map((_, i) => i)
        let guard = 200
        while (L.length > 2 && guard--) {
          let done = false
          for (let i = 0; i < L.length; i++) {
            const a = L[(i + L.length - 1) % L.length],
              b = L[i],
              c = L[(i + 1) % L.length]
            if (
              L.length > 3 &&
              (cross(P[a], P[b], P[c]) <= 0 ||
                L.some(
                  (q) =>
                    q !== a &&
                    q !== b &&
                    q !== c &&
                    cross(P[a], P[b], P[q]) >= 0 &&
                    cross(P[b], P[c], P[q]) >= 0 &&
                    cross(P[c], P[a], P[q]) >= 0
                ))
            )
              continue
            I.push(o + a * 2 + 1, o + c * 2 + 1, o + b * 2 + 1)
            L.splice(i, 1)
            done = true
            break
          }
          if (!done) L.splice(0, 1)
        }
      }
    }
    out.push(new Uint32Array(I))
  }
  const P = new Float32Array(V),
    Q = new Uint16Array(A)
  return [{ P, Q, idx: out, total, solid }, [P.buffer, Q.buffer, ...out.map((q) => q.buffer)]]
}
async function trees(u) {
  // columns of bytes: x, z, y in two bytes, then height, crown, kind, turn, tint + wood, seed
  const b = await gunzip(u),
    H = new DataView(b),
    n = H.getUint32(4, true),
    a = H.getInt32(8, true),
    c = H.getInt32(12, true),
    B = new Uint8Array(b, 16),
    w = (k, i) => B[k * 2 * n + i] | (B[(k * 2 + 1) * n + i] << 8),
    r = new Float32Array(n * 10),
    sec = (i) => Math.floor(((Math.atan2(r[i * 10 + 2] + 96, r[i * 10] - 64) + Math.PI) / (2 * Math.PI)) * 16) & 15
  for (let i = 0; i < n; i++) {
    const q = (k) => B[(6 + k) * n + i]
    r.set(
      [
        w(0, i) / 11 + a,
        w(2, i) / 20,
        w(1, i) / 11 + c,
        q(0) / 7,
        q(1) / 25,
        q(2),
        (q(3) / 256) * Math.PI * 2,
        q(4) & 7,
        (q(4) >> 3) / 32,
        q(5)
      ],
      i * 10
    )
  }
  const L = Array.from({ length: 16 }, () => [])
  for (let i = 0; i < n; i++) L[sec(i)].push(i)
  return [{ r, n, L: L.map((l) => new Float32Array(l)) }, [r.buffer]]
}
// rows of tree tops (tools/acquire/far/cards.py): middle of the upper edge and width, then rise along the row, share of evergreens, seed
async function cards(u) {
  const b = await gunzip(u),
    n = new DataView(b).getUint32(4, true),
    cnt = Array.from(new Uint32Array(b.slice(8, 72))),
    B = new Uint8Array(b, 72),
    w = (k, i) => B[k * 2 * n + i] | (B[(k * 2 + 1) * n + i] << 8),
    P = new Float32Array(n * 4),
    Q = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    P[i * 4] = w(0, i) / 2 - 16384
    P[i * 4 + 1] = w(2, i) / 20
    P[i * 4 + 2] = w(1, i) / 2 - 16384
    P[i * 4 + 3] = B[6 * n + i] * 2
    Q[i * 4] = B[7 * n + i]
    Q[i * 4 + 1] = B[8 * n + i]
    Q[i * 4 + 2] = B[9 * n + i]
  }
  return [{ P, Q, cnt, n }, [P.buffer, Q.buffer]]
}
// tracks outside the game as ribbons, with their length and the distance from the middle, and standing wagons (tools/acquire/far/rails.py)
async function rails(u) {
  const { t, w } = JSON.parse(new TextDecoder().decode(await gunzip(u))),
    P = [],
    A = [],
    I = []
  for (const q of t) {
    const n = q.length / 3
    let l = 0
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3,
        b = Math.min(n - 1, i + 1) * 3,
        dx = q[b] - q[a],
        dz = q[b + 1] - q[a + 1],
        L = Math.hypot(dx, dz) || 1,
        x = q[i * 3] / 4,
        z = q[i * 3 + 1] / 4,
        y = q[i * 3 + 2] / 20 + 0.35
      if (i) l += Math.hypot(q[i * 3] - q[i * 3 - 3], q[i * 3 + 1] - q[i * 3 - 2]) / 4
      for (const s of [-2.7, 2.7]) {
        P.push(x - (dz / L) * s, y, z + (dx / L) * s)
        A.push(l, s)
      }
      if (i) {
        const o = P.length / 3 - 4
        I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3)
      }
    }
  }
  const p = new Float32Array(P),
    a = new Float32Array(A),
    i = new Uint32Array(I),
    o = new Float32Array(w)
  return [{ P: p, A: a, I: i, W: o }, [p.buffer, a.buffer, i.buffer, o.buffer]]
}
onmessage = async ({ data: { id, job, a } }) => {
  try {
    const [r, t] = await { land, picture, houses, trees, cards, rails }[job](...a)
    postMessage({ id, r }, t)
  } catch (e) {
    postMessage({ id, e: String(e.message || e) })
  }
}
