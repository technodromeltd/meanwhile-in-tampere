// Runs in the workers of the outer world (work.js): one tile file -> everything the page needs, ready for the graphics card.
// Container 'OTL1': u32 n, n x {tag, offset, bytes, bytes unpacked or 0 = stored plainly}; the sections are listed in v20/CONTRACT.md
import { gone, mend, nodes, roof } from './mend.js'
const unz = async (b) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
export async function sections(buf) {
  const D = new DataView(buf),
    n = D.getUint32(4, true),
    S = {}
  if (D.getUint32(0) !== 0x4f544c31) throw new Error('not a tile file')
  await Promise.all(
    Array.from({ length: n }, async (_, i) => {
      const o = 8 + i * 16,
        tag = String.fromCharCode(D.getUint8(o), D.getUint8(o + 1), D.getUint8(o + 2), D.getUint8(o + 3)),
        at = D.getUint32(o + 4, true),
        b = buf.slice(at, at + D.getUint32(o + 8, true))
      S[tag] = D.getUint32(o + 12, true) ? await unz(b) : b
    })
  )
  return S
}
const IX = {}
// triangles of the ground mesh, as in world.worker.js: every cell is cut from (i+1,j) to (i,j+1); skirts of 6 m
export function index(st) {
  if (IX[st]) return IX[st]
  const n = 64 / st,
    I = new Uint16Array(n * n * 6 + n * 24)
  let q = 0
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i
      I[q++] = a
      I[q++] = a + n + 1
      I[q++] = a + 1
      I[q++] = a + 1
      I[q++] = a + n + 1
      I[q++] = a + n + 2
    }
  let r = (n + 1) * (n + 1)
  for (const f of [(k) => k, (k) => n * (n + 1) + k, (k) => k * (n + 1), (k) => k * (n + 1) + n])
    for (let k = 0; k < n; k++) {
      const a = f(k),
        b = f(k + 1),
        s = r + 1
      I[q++] = a
      I[q++] = b
      I[q++] = r
      I[q++] = b
      I[q++] = s
      I[q++] = r
      I[q++] = a
      I[q++] = r
      I[q++] = b
      I[q++] = b
      I[q++] = r
      I[q++] = s
      r += 2
    }
  return (IX[st] = I)
}
// side: [west, east, north, south] the centre lies there: its own normals at its border come from its own slope alone (world.worker.js), so here the same slope is taken and the light has no step
function mesh(H, st, side = []) {
  // H: 67 x 67 nodes every 4 m from -1, metres * 100
  const h = (i, j) => H[(j + 1) * 67 + i + 1] / 100,
    n = 64 / st,
    m = (n + 1) * (n + 1) + n * 8,
    P = new Float32Array(m * 3),
    N = new Int16Array(m * 4)
  let v = 0,
    lo = 1e9,
    hi = -1e9
  const add = (i, j, d) => {
    const a = i * st,
      b = j * st,
      y = h(a, b) - d,
      X =
        side[0] && !a
          ? 2 * (h(a - 1, b) - h(a, b))
          : side[1] && a === 64
            ? 2 * (h(a, b) - h(a + 1, b))
            : h(a - 1, b) - h(a + 1, b),
      Z =
        side[2] && !b
          ? 2 * (h(a, b - 1) - h(a, b))
          : side[3] && b === 64
            ? 2 * (h(a, b) - h(a, b + 1))
            : h(a, b - 1) - h(a, b + 1),
      l = 32767 / Math.sqrt(X * X + 64 + Z * Z)
    P[v * 3] = a * 4 - 128
    P[v * 3 + 1] = y
    P[v * 3 + 2] = b * 4 - 128
    N[v * 4] = X * l
    N[v * 4 + 1] = 8 * l
    N[v * 4 + 2] = Z * l
    v++
    if (y < lo) lo = y
    if (y > hi) hi = y
  }
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) add(i, j, 0)
  for (const f of [(k) => [k, 0], (k) => [k, n], (k) => [0, k], (k) => [n, k]])
    for (let k = 0; k < n; k++) {
      add(...f(k), 6)
      add(...f(k + 1), 6)
    }
  return { P, N, lo, hi }
}
function ground(b, ti = 99, tj = 99, bed = null, m = null) {
  const D = new DataView(b),
    H = new Uint16Array(b.slice(0, 8978)),
    nl = D.getUint8(8978)
  let o = 8982
  const wy = []
  for (let i = 0; i < nl; i++, o += 4) wy.push(D.getFloat32(o, true))
  wy.unshift(-99)
  const wl = new Uint8Array(b.slice(o, o + 4225))
  o += 4225
  const nq = D.getUint32(o, true)
  o += 4
  const Q = []
  for (let q = 0; q < nq; q++, o += 14)
    Q.push([
      D.getInt16(o, true) / 10,
      D.getInt16(o + 2, true) / 10,
      D.getInt16(o + 4, true) / 10,
      D.getInt16(o + 6, true) / 10,
      wy[D.getUint8(o + 8) & 127] ?? 0,
      D.getUint8(o + 9),
      D.getUint8(o + 10) / 255,
      D.getUint8(o + 11) / 255,
      D.getUint8(o + 12) / 255,
      D.getUint8(o + 13) / 255,
      D.getUint8(o + 8) & 127
    ])
  if (bed && nl)
    for (let q = 0; q < bed.length; q += 2) {
      // humps of the laser points of jetties and moored boats go below the water (photo/lakes/bed.json); cells there that have no sheet of a lake get one
      const n = bed[q],
        y = bed[q + 1],
        i = (n % 67) - 1,
        j = Math.floor(n / 67) - 1
      if (H[n] > y) H[n] = y
      let k = 0,
        d = 9
      wy.forEach((v, u) => {
        const e = Math.abs(v - y / 100 - 0.6)
        if (u && e < d) {
          d = e
          k = u
        }
      })
      if (!k || d > 2) continue
      if (i >= 0 && j >= 0 && i < 65 && j < 65) wl[j * 65 + i] = k
      for (const [u, v] of [
        [i - 1, j - 1],
        [i, j - 1],
        [i - 1, j],
        [i, j]
      ])
        if (
          u >= 0 &&
          v >= 0 &&
          u < 64 &&
          v < 64 &&
          !Q.some((r) => !r[5] && r[0] <= u * 4 && r[2] >= u * 4 + 4 && r[1] <= v * 4 && r[3] >= v * 4 + 4)
        )
          Q.push([u * 4, v * 4, u * 4 + 4, v * 4 + 4, wy[k], 0, 0, 0, 0, 0, k])
    }
  nodes(m, H)
  return {
    H,
    wy,
    wl: nl ? wl : null,
    L: [1, 2].map((st) =>
      mesh(H, st, [
        ti === 15 && tj >= 0 && tj < 12,
        ti === -1 && tj >= 0 && tj < 12,
        tj === 12 && ti >= 0 && ti < 15,
        tj === -1 && ti >= 0 && ti < 15
      ])
    ),
    W: sheets(H, apart(Q, wl))
  }
}
// Lake sheets that lie on each other or do not end on the 4 m grid. Of several sheets over one place only that of the lake which the nodes name stays (two sheets a few centimetres apart are a dark, flickering
// strip), and a sheet that ends between two nodes is cut at the grid: sheets() gives a depth only to whole cells, and the rest was a hard-edged patch of deep water in a shallow pond.
export function apart(Q, wl) {
  const L = Q.filter((q) => !q[5] && !(q[6] + q[7] + q[8] + q[9])),
    N = 128,
    own = new Uint16Array(N * N),
    at = (v) => Math.max(0, Math.min(N, Math.round(v / 2))),
    says = (i, j, k) => (wl[(j >> 1) * 65 + (i >> 1)] === k) + (wl[((j + 1) >> 1) * 65 + ((i + 1) >> 1)] === k)
  let odd = L.some((q) => q[0] % 4 || q[1] % 4 || q[2] % 4 || q[3] % 4)
  L.forEach((q, n) => {
    for (let j = at(q[1]); j < at(q[3]); j++)
      for (let i = at(q[0]); i < at(q[2]); i++) {
        const o = own[j * N + i]
        if (o) odd = true
        if (!o || says(i, j, q[10]) > says(i, j, L[o - 1][10])) own[j * N + i] = n + 1
      }
  })
  if (!odd) return Q
  const R = Q.filter((q) => !L.includes(q))
  L.forEach((q, n) => {
    const a = at(q[0]),
      b = at(q[1]),
      c = at(q[2]),
      d = at(q[3]),
      mine = (i0, j0, i1, j1) => {
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (own[j * N + i] !== n + 1) return false
        return true
      },
      put = (i0, j0, i1, j1) => R.push([i0 * 2, j0 * 2, i1 * 2, j1 * 2, q[4], 0, 0, 0, 0, 0, q[10]])
    // the whole cells in the middle stay one sheet where nobody else is
    const A = a + (a & 1),
      B = b + (b & 1),
      C = c - (c & 1),
      D = d - (d & 1),
      all = C > A && D > B && mine(A, B, C, D)
    if (all) put(A, B, C, D)
    for (let j = b & ~1; j < d; j += 2)
      for (let i = a & ~1; i < c; i += 2) {
        if (all && i >= A && i < C && j >= B && j < D) continue
        const i0 = Math.max(a, i),
          j0 = Math.max(b, j),
          i1 = Math.min(c, i + 2),
          j1 = Math.min(d, j + 2)
        if (mine(i0, j0, i1, j1)) put(i0, j0, i1, j1)
        else
          for (let v = j0; v < j1; v++)
            for (let u = i0; u < i1; u++) if (mine(u, v, u + 1, v + 1)) put(u, v, u + 1, v + 1)
      }
  })
  return R
}
// Water sheets [x0, z0, x1, z1 (metres from the corner), level, river, foam NW NE SW SE]. A lake becomes cells of 4 m where it is less than 3 m deep; there aF.x = (depth - 3) / 3, below 0: water.js lets the bed through. The cells are cut like the ground, so the depth is exact everywhere
function sheets(H, Q) {
  const h = (i, j) => H[(j + 1) * 67 + i + 1] / 100,
    R = []
  if (!Q.length) return null
  for (const q of Q) {
    const [x0, z0, x1, z1, y, r] = q
    if (r || q[6] + q[7] + q[8] + q[9] > 0) {
      R.push(q)
      continue
    }
    if (x0 % 4 || z0 % 4 || x1 % 4 || z1 % 4) {
      // a piece of a cell, from apart()
      const e = [
        y - high(H, x0 - 128, z0 - 128),
        y - high(H, x1 - 128, z0 - 128),
        y - high(H, x0 - 128, z1 - 128),
        y - high(H, x1 - 128, z1 - 128)
      ]
      if (Math.max(...e) >= -0.4)
        R.push([x0, z0, x1, z1, y, 0, ...e.map((v) => Math.max(-1.6, Math.min(0, (v - 3) / 3)))])
      continue
    }
    const a = x0 / 4,
      b = z0 / 4,
      c = x1 / 4,
      d = z1 / 4,
      w = c - a,
      S = new Uint8Array(w * (d - b))
    let any = 0
    for (let j = b; j < d; j++)
      for (let i = a; i < c; i++) {
        const e = [y - h(i, j), y - h(i + 1, j), y - h(i, j + 1), y - h(i + 1, j + 1)],
          lo = Math.min(...e),
          hi = Math.max(...e)
        if (hi < -0.4) {
          S[(j - b) * w + i - a] = 2
          any = 1
        } else if (lo < 3) {
          S[(j - b) * w + i - a] = 1
          any = 1
          const f = (v) => Math.max(-1.6, Math.min(0, (v - 3) / 3))
          R.push([i * 4, j * 4, i * 4 + 4, j * 4 + 4, y, 0, ...e.map(f)])
        }
      } // 2: all of it lies under dry ground
    if (!any) {
      R.push(q)
      continue
    }
    for (let j = 0; j < d - b; j++)
      for (let i = 0; i < w; i++) {
        if (S[j * w + i]) continue
        let e = i
        while (e < w && !S[j * w + e]) e++
        let f = j + 1
        for (; f < d - b; f++) {
          let ok = true
          for (let k = i; k < e; k++)
            if (S[f * w + k]) {
              ok = false
              break
            }
          if (!ok) break
        }
        for (let v = j; v < f; v++) S.fill(3, v * w + i, v * w + e)
        R.push([(a + i) * 4, (b + j) * 4, (a + e) * 4, (b + f) * 4, y, 0, 0, 0, 0, 0])
      }
  }
  const n = R.length
  if (!n) return null
  const V = new Float32Array(n * 20),
    N = new Float32Array(n * 12),
    I = new (n > 16383 ? Uint32Array : Uint16Array)(n * 6)
  let lo = 1e9,
    hi = -1e9
  R.forEach(([x0, z0, x1, z1, y, r, f0, f1, f2, f3], q) => {
    const a = q * 4
    lo = Math.min(lo, y)
    hi = Math.max(hi, y)
    V.set(
      [
        x0 - 128,
        y,
        z0 - 128,
        f0,
        r,
        x1 - 128,
        y,
        z0 - 128,
        f1,
        r,
        x0 - 128,
        y,
        z1 - 128,
        f2,
        r,
        x1 - 128,
        y,
        z1 - 128,
        f3,
        r
      ],
      q * 20
    )
    for (let k = 0; k < 4; k++) N[(a + k) * 3 + 1] = 1
    I.set([a, a + 2, a + 1, a + 1, a + 2, a + 3], q * 6)
  }) // corners NW NE SW SE; order NW SW NE, NE SW SE
  return { V, N, I, lo, hi }
}
// records of world.bin (32 bytes: position, normal, uv, aD, aC) with x, z from the middle of the tile -> one buffer for each attribute; pieces of ground (kind 21, aD.y = 1) go apart and get the ground's own material
// decks: the planes of the square; out(P, a, b, c, kind): does a triangle stay out (mend.js)
function build(b, H, decks = [], out = null) {
  const D = new DataView(b),
    nv = D.getUint32(0, true),
    ni = D.getUint32(4, true)
  if (!ni) return null
  const at = 8 + nv * 32,
    f = new Float32Array(b, 8, nv * 8),
    w = new Uint32Array(b, 8, nv * 8),
    I0 = nv < 65536 ? new Uint16Array(b, at, ni) : new Uint32Array(b.slice(at, at + ni * 4))
  const P = new Float32Array(nv * 3),
    T = new Float32Array(nv * 2),
    N = new Uint32Array(nv),
    A = new Uint32Array(nv),
    C = new Uint32Array(nv),
    A8 = new Uint8Array(A.buffer),
    N8 = new Int8Array(N.buffer)
  for (let v = 0, i = 0; v < nv; v++, i += 8) {
    P[v * 3] = f[i]
    P[v * 3 + 1] = f[i + 1]
    P[v * 3 + 2] = f[i + 2]
    N[v] = w[i + 3]
    T[v * 2] = f[i + 4]
    T[v * 2 + 1] = f[i + 5]
    A[v] = w[i + 6]
    C[v] = w[i + 7]
    if (A8[v * 4 + 2] === 21)
      A8[v * 4] = Math.max(0, Math.min(255, Math.round((f[i + 1] - high(H, f[i], f[i + 2])) * 10)))
  }
  const I = [],
    J = [],
    C8 = new Uint8Array(C.buffer),
    // the street, paving and grass over an underpass look like the ground beside them
    top = (q, v) => {
      if (decks.length === 0 || N8[v + 1] < 60) return false
      const c = C8[v]
      if (!(A8[v + 2] === 10 && !A8[v + 3] && c === 104) && !(A8[v + 2] === 5 && (c === 126 || c === 78))) return false
      const e = [0, 1, 2].map((k) => I0[q + k] * 3)
      return roof(
        decks,
        e.map((o) => P[o]),
        e.map((o) => P[o + 1]),
        e.map((o) => P[o + 2])
      )
    }
  for (let q = 0; q < ni; q += 3) {
    const v = I0[q] * 4
    if (out?.(P, I0[q], I0[q + 1], I0[q + 2], A8[v + 2])) continue
    ;((A8[v + 2] === 21 && A8[v + 1] === 1) || top(q, v) ? J : I).push(I0[q], I0[q + 1], I0[q + 2])
  }
  const ball = (Q) => {
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9]
    for (let i = 0; i < Q.length; i++) {
      const c = i % 3
      if (Q[i] < lo[c]) lo[c] = Q[i]
      if (Q[i] > hi[c]) hi[c] = Q[i]
    }
    return { c: lo.map((a, k) => (a + hi[k]) / 2), r: Math.hypot(...lo.map((a, k) => (hi[k] - a) / 2)) }
  }
  let lids = null
  if (J.length) {
    const m = new Map(),
      p = [],
      n = [],
      ix = J.map((k) => {
        let q = m.get(k)
        if (q === undefined) {
          m.set(k, (q = m.size))
          p.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2])
          n.push(N8[k * 4] * 258, N8[k * 4 + 1] * 258, N8[k * 4 + 2] * 258, 0)
        }
        return q
      })
    lids = {
      P: new Float32Array(p),
      N: new Int16Array(n),
      I: m.size < 65536 ? new Uint16Array(ix) : new Uint32Array(ix)
    }
    Object.assign(lids, ball(lids.P))
  }
  return {
    P,
    T,
    N: N.buffer,
    D: A.buffer,
    C: C.buffer,
    I: nv < 65536 ? new Uint16Array(I) : new Uint32Array(I),
    ...ball(P),
    lids
  }
}
// height in metres at a place from the tile's middle; reaches one node over the edge
export function high(H, x, z) {
  const u = Math.min(65.999, Math.max(0, x / 4 + 33)),
    v = Math.min(65.999, Math.max(0, z / 4 + 33)),
    i = u | 0,
    j = v | 0,
    a = u - i,
    b = v - j,
    k = j * 67 + i
  return (
    (a + b <= 1
      ? H[k] + (H[k + 1] - H[k]) * a + (H[k + 67] - H[k]) * b
      : H[k + 68] + (H[k + 67] - H[k + 68]) * (1 - a) + (H[k + 1] - H[k + 68]) * (1 - b)) / 100
  )
}
// 'TLF1' (life.md 14): trees, marks and parked cars as records, the rest as JSON
export function lifeTile(buf) {
  const D = new DataView(buf)
  if (D.getUint32(0) !== 0x544c4631) throw new Error('TLF1')
  const ti = D.getInt16(4, true),
    tj = D.getInt16(6, true),
    nt = D.getUint32(8, true),
    nm = D.getUint32(12, true),
    nc = D.getUint32(16, true),
    nj = D.getUint32(20, true),
    x0 = -1856 + ti * 256,
    z0 = -1632 + tj * 256,
    m0 = 24 + nt * 10,
    c0 = m0 + nm * 10,
    j0 = c0 + nc * 7
  const trees = new Uint8Array(buf.slice(24, 24 + nt * 10)),
    marks = new Float32Array(nm * 10)
  for (let i = 0, o = m0; i < nm; i++, o += 10)
    marks.set(
      [
        x0 + D.getUint16(o, true) / 100,
        z0 + D.getUint16(o + 2, true) / 100,
        D.getInt16(o + 4, true) / 1e4,
        D.getUint8(o + 9),
        D.getUint16(o + 6, true) / 100,
        D.getUint8(o + 8) / 100,
        NaN
      ],
      i * 10
    )
  const cars = []
  for (let i = 0, o = c0; i < nc; i++, o += 7) {
    const q = D.getUint16(o + 4, true)
    cars.push([
      x0 + D.getUint16(o, true) / 100,
      z0 + D.getUint16(o + 2, true) / 100,
      ((q >> 4) / 4096) * Math.PI * 2,
      D.getUint8(o + 6),
      q & 15
    ])
  }
  return {
    ti,
    tj,
    x0,
    z0,
    nt,
    trees,
    marks,
    cars,
    ...JSON.parse(new TextDecoder().decode(new Uint8Array(buf, j0, nj)))
  }
}
// Floating piers which the squares hold as bridges, with railings and ramps down to the bed of the lake: [reach in metres, x, z, x, z, ...]. They go; the piers themselves come from lakes.js and from the jetties of the square
const FLOAT = [
  [3.2, -3296, 1571, -3321, 1567.7, -3343.4, 1565.3],
  [3.2, -3327.3, 1597, -3324.3, 1567.3, -3324, 1564.4, -3329.3, 1559.1, -3325, 1526],
  [3, -3364.5, 1491.3, -3349, 1496.9],
  [3, -3350.4, 1500.8, -3335.2, 1458],
  [3, -3402.9, 1501, -3399.7, 1492, -3385.5, 1457]
]
const onFloat = (x, z) =>
  FLOAT.some((f) => {
    for (let i = 1; i + 3 < f.length; i += 2) {
      const a = f[i],
        b = f[i + 1],
        u = f[i + 2] - a,
        v = f[i + 3] - b,
        t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v)))
      if (Math.hypot(x - a - u * t, z - b - v * t) < f[0]) return true
    }
    return false
  })
function unfloat(b, meta, ti, tj) {
  if (ti < -8 || ti > -6 || tj !== 12) return
  const X = -1728 + ti * 256,
    Z = -1504 + tj * 256,
    all = (p, o) => {
      for (let i = o; i + 1 < p.length; i += 2) if (!onFloat(p[i], p[i + 1])) return false
      return true
    }
  for (const [k, o] of [
    ['decks', 3],
    ['walls', 1]
  ])
    if (meta[k]) meta[k] = meta[k].filter((p) => !all(p, o))
  if (b) {
    const I = [],
      P = b.P
    for (let q = 0; q < b.I.length; q += 3)
      if (![0, 1, 2].every((k) => onFloat(P[b.I[q + k] * 3] + X, P[b.I[q + k] * 3 + 2] + Z)))
        I.push(b.I[q], b.I[q + 1], b.I[q + 2])
    b.I = new b.I.constructor(I)
  }
}
// the railings of a square, solid once it stands (things.js): [x, z, y, x, z, y, height, ...]; each of them has two leaves
export function bars(b, ox, oz) {
  const D = new Uint8Array(b.D),
    P = b.P,
    seen = new Set(),
    out = []
  for (let q = 0; q < b.I.length; q += 3) {
    const v = b.I[q]
    if (D[v * 4 + 2] !== 9 || v % 4) continue
    const p = [P[v * 3] + ox, P[v * 3 + 2] + oz, P[v * 3 + 1], P[v * 3 + 3] + ox, P[v * 3 + 5] + oz, P[v * 3 + 4]],
      k = ((p[0] + p[3]) * 20) | 0,
      l = ((p[1] + p[4]) * 20) | 0,
      id = k + ',' + l + ',' + ((p[2] + p[5]) | 0)
    if (seen.has(id) || Math.hypot(p[3] - p[0], p[4] - p[1]) < 0.1) continue
    seen.add(id)
    out.push(...p, P[v * 3 + 7] - p[5])
  }
  return new Float32Array(out)
}
export async function open(url, bed = null, fix = null) {
  const r = await fetch(url)
  if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(url + ' ' + r.status)
  const sec = await sections(await r.arrayBuffer()),
    m = /(-?\d+)_(-?\d+)\.tile/.exec(url) || [],
    g = ground(sec.GRND, +(m[1] ?? 99), +(m[2] ?? 99), bed, fix),
    meta = sec.META ? JSON.parse(new TextDecoder().decode(sec.META)) : {},
    life = sec.LIFE ? lifeTile(sec.LIFE) : {},
    ox = -1728 + +(m[1] ?? 99) * 256,
    oz = -1504 + +(m[2] ?? 99) * 256,
    B = mend(fix, meta, sec.BULD, ox, oz),
    b = B
      ? build(
          B,
          g.H,
          (meta.decks || []).map((p) => [
            p[0],
            p[1],
            p[2] + p[0] * ox + p[1] * oz,
            ...p.slice(3).map((v, i) => v - (i & 1 ? oz : ox))
          ]),
          gone(fix, ox, oz)
        )
      : null
  unfloat(b, meta, +(m[1] ?? 99), +(m[2] ?? 99))
  for (const k of ['GRND', 'META', 'LIFE', 'BULD']) delete sec[k]
  return { sec, meta, life, g, b, bars: b && bars(b, ox, oz) }
}
// open water without a file: one level, the bed 5 m below
export function lake(y) {
  const H = new Uint16Array(4489).fill(Math.round((y - 5) * 100)),
    V = new Float32Array([-128, y, -128, 0, 0, 128, y, -128, 0, 0, -128, y, 128, 0, 0, 128, y, 128, 0, 0]),
    N = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0])
  return {
    sec: {},
    meta: {},
    life: {},
    b: null,
    g: {
      H,
      wy: [-99, y],
      wl: new Uint8Array(4225).fill(1),
      L: [mesh(H, 1), mesh(H, 2)],
      W: { V, N, I: new Uint16Array([0, 2, 1, 1, 2, 3]), lo: y, hi: y }
    }
  }
}
// The street half of tLamp for one square (128 x 128, 2 m a pixel, corner x0, z0), as lamps() in world.worker.js makes it for the centre. roads: [w, x, z, x, z, ...], tram: [x, z, ...]; base: the centre's own square, outer streets that reach into the centre are drawn beside what is there
// R direction 20..106 (0 none, a junction), G signed distance to the middle (+-12 m), B half width / 16 m, A tram bed
export function streets(x0, z0, roads, tram = [], base = null) {
  const N = 128,
    n = N * N,
    d = base ? new Uint8Array(base) : new Uint8Array(n * 4),
    best = new Float32Array(n).fill(144),
    hw = new Float32Array(n),
    sg = new Int8Array(n).fill(1),
    tb = new Float32Array(n).fill(81),
    way = new Uint8Array(n),
    hit = new Uint8Array(n)
  if (!base) for (let i = 1; i < n * 4; i += 4) d[i] = 255
  const near = (P, o, R, f) => {
    for (let i = o; i + 3 < P.length; i += 2) {
      const g = Math.atan2(P[i + 3] - P[i + 1], P[i + 2] - P[i]),
        ax = (P[i] - x0) / 2,
        az = (P[i + 1] - z0) / 2,
        bx = (P[i + 2] - x0) / 2,
        bz = (P[i + 3] - z0) / 2,
        dx = bx - ax,
        dz = bz - az,
        l2 = dx * dx + dz * dz || 1e-6,
        r = R / 2,
        k0 = Math.max(0, Math.floor(Math.min(ax, bx) - r)),
        k1 = Math.min(N - 1, Math.ceil(Math.max(ax, bx) + r)),
        j1 = Math.min(N - 1, Math.ceil(Math.max(az, bz) + r))
      for (let j = Math.max(0, Math.floor(Math.min(az, bz) - r)); j <= j1; j++)
        for (let k = k0; k <= k1; k++) {
          const X = k + 0.5 - ax,
            Z = j + 0.5 - az
          let s = (X * dx + Z * dz) / l2
          s = s < 0 ? 0 : s > 1 ? 1 : s
          const u = X - dx * s,
            v = Z - dz * s
          f(j * N + k, (u * u + v * v) * 4, dx * Z - dz * X > 0 ? 1 : -1, g)
        }
    }
  }
  for (const r of roads) {
    const w = r[0] / 2
    near(r, 1, 12, (i, q, s, g) => {
      if (q < best[i]) {
        best[i] = q
        sg[i] = s
        hw[i] = w
        hit[i] = 1
        way[i] = 20 + (Math.round((((g + Math.PI * 2) % Math.PI) / Math.PI) * 87) % 87)
      }
    })
  }
  const E = new Map()
  for (const p of roads)
    for (let i = 1, l = p.length; i < l; i += 2) {
      const k = Math.round(p[i] * 2) + ',' + Math.round(p[i + 1] * 2),
        e = E.get(k) || [p[i], p[i + 1], 0, 0]
      e[2] += i > 1 && i < l - 2 ? 2 : 1
      e[3] = Math.max(e[3], p[0] / 2)
      E.set(k, e)
    }
  for (const [x, z, c, r] of E.values())
    if (c > 2) {
      const R = (r + 5) / 2,
        u = (x - x0) / 2 - 0.5,
        v = (z - z0) / 2 - 0.5
      for (let j = Math.max(0, Math.ceil(v - R)); j <= Math.min(N - 1, v + R); j++)
        for (let i = Math.max(0, Math.ceil(u - R)); i <= Math.min(N - 1, u + R); i++)
          if ((i - u) ** 2 + (j - v) ** 2 < R * R) way[j * N + i] = 0
    }
  for (const p of tram)
    near(p, 0, 5, (i, q) => {
      if (q < tb[i]) tb[i] = q
    })
  for (let i = 0; i < n; i++) {
    const o = i * 4
    if (tb[i] < 81) d[o + 3] = Math.max(d[o + 3], Math.round((1 - Math.sqrt(tb[i]) / 4.4) * 255))
    if (!hit[i] || (base && base[o + 1] < 255)) continue
    d[o] = way[i]
    d[o + 1] = Math.max(0, Math.min(255, Math.round(((Math.sqrt(best[i]) * sg[i]) / 24 + 0.5) * 255)))
    d[o + 2] = Math.min(255, Math.round((hw[i] / 16) * 255))
  }
  return d
}
// The light half of tLamp for one square, as lamps() in world.worker.js. L: [x, z, height, colour, strength, reach]; base: the centre's own square, to which the light is added. -> { d: 128 x 128 RGBA, mean: 8 x 8 (green, for the exposure) }
export function light(x0, z0, L, base = null) {
  const M = 32,
    N = 128 + 2 * M,
    S = 16,
    m = N / S,
    R = new Float32Array(N * N),
    G = new Float32Array(N * N),
    B = new Float32Array(N * N),
    A = new Float32Array(N * N)
  // a street lamp throws its light along the street, not in a circle: the road between two masts is dimmer, not black (EN 13201 asks for .4 of the mean)
  const road = (x, z, H, c, s, r, a) => {
    const S_ = Math.sin(a),
      C_ = Math.cos(a),
      cx = (x + S_ * 1.6 - x0) / 2 + M - 0.5,
      cz = (z + C_ * 1.6 - z0) / 2 + M - 0.5,
      ql = 2 / (r * 2.15),
      qc = 2 / (r * 1.1),
      D = 3.4 / ql
    s *= 0.9
    for (let j = Math.max(0, Math.ceil(cz - D)); j <= Math.min(N - 1, cz + D); j++)
      for (let i = Math.max(0, Math.ceil(cx - D)); i <= Math.min(N - 1, cx + D); i++) {
        const X = i - cx,
          Z = j - cz,
          u = (X * C_ - Z * S_) * ql,
          w = (X * S_ + Z * C_) * (X * S_ + Z * C_ < 0 ? qc * 1.5 : qc),
          e = u * u + w * w
        if (e > 11.5) continue
        const f = 1 - e / 11.5,
          v = (s * f * f) / ((1 + e) * Math.sqrt(1 + e)),
          k = j * N + i
        R[k] += v * c[0]
        G[k] += v * c[1]
        B[k] += v * c[2]
        A[k] += v * c[1] * (H - 2.2)
      }
  }
  for (const [x, z, H, c, s, r, a] of L) {
    if (a !== undefined) {
      road(x, z, H, c, s, r, a)
      continue
    }
    const cx = (x - x0) / 2 + M - 0.5,
      cz = (z - z0) / 2 + M - 0.5,
      q = Math.max(r / 2, 0.8),
      D = 4 * q,
      q2 = 1 / (q * q)
    for (let j = Math.max(0, Math.ceil(cz - D)); j <= Math.min(N - 1, cz + D); j++)
      for (let i = Math.max(0, Math.ceil(cx - D)); i <= Math.min(N - 1, cx + D); i++) {
        const e = ((i - cx) * (i - cx) + (j - cz) * (j - cz)) * q2
        if (e > 16) continue
        const u = 1 + e,
          f = 1 - e / 16,
          v = (s * f * f) / (u * Math.sqrt(u)),
          k = j * N + i
        R[k] += v * c[0]
        G[k] += v * c[1]
        B[k] += v * c[2]
        A[k] += v * c[1] * (H - 2.2)
      }
  }
  // thrown back by streets and walls: mean of 32 m cells, blurred
  const Q = [R, G, B].map((a) => {
    let b = new Float32Array(m * m)
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) b[((j / S) | 0) * m + ((i / S) | 0)] += a[j * N + i] / (S * S)
    for (let t = 0; t < 2; t++) {
      const c = new Float32Array(m * m)
      for (let j = 0; j < m; j++)
        for (let i = 0; i < m; i++) {
          let s = 0,
            w = 0
          for (let v = -1; v < 2; v++)
            for (let u = -1; u < 2; u++) {
              const I = i + u,
                J = j + v
              if (I < 0 || J < 0 || I >= m || J >= m) continue
              const k = (u ? 1 : 2) * (v ? 1 : 2)
              s += b[J * m + I] * k
              w += k
            }
          c[j * m + i] = s / w
        }
      b = c
    }
    return b
  })
  const d = new Uint8Array(65536),
    add = base ? 0 : 0.003
  for (let j = 0, o = 0; j < 128; j++) {
    const v = (j + M + 0.5) / S - 0.5,
      J = v | 0,
      b = v - J
    for (let i = 0; i < 128; i++, o += 4) {
      const u = (i + M + 0.5) / S - 0.5,
        I = u | 0,
        a = u - I,
        q = J * m + I,
        k = (j + M) * N + i + M,
        f = (c) => (c[q] * (1 - a) + c[q + 1] * a) * (1 - b) + (c[q + m] * (1 - a) + c[q + m + 1] * a) * b,
        e = (s, c, w) =>
          Math.min(
            255,
            Math.round(Math.sqrt((s + f(c) * 0.24 + add) / 4 + (base ? (base[o + w] / 255) ** 2 : 0)) * 255)
          )
      d[o] = e(R[k], Q[0], 0)
      d[o + 1] = e(G[k], Q[1], 1)
      d[o + 2] = e(B[k], Q[2], 2)
      const h = Math.min(255, Math.round(((G[k] > 1e-4 ? (A[k] + 0.02 * 6) / (G[k] + 0.02) : 6) / 24) * 255))
      d[o + 3] = base ? Math.max(base[o + 3], G[k] > 0.02 ? h : 0) : h
    }
  }
  const mean = new Float32Array(64)
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) mean[j * 8 + i] = Q[1][(j + 2) * m + i + 2]
  return { d, mean }
}
