// Houses of the outer tiles, worker part. one tile in the format HS01 (docs/ARCHITECTURE.md) -> build mesh, facade mesh, rows of the facade table,
// outlines for collisions, balconies, and the small parts of the houses as boxes (gutters, porches, chimneys, ladders ...).
import { fronts, without } from './fronts.js'
const tri = (H, x, z) => {
  const u = Math.min(65.99, Math.max(0, x / 4 + 1)),
    v = Math.min(65.99, Math.max(0, z / 4 + 1)),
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
import { gone } from './lmskip.js'
import { Room, clear, trim as prune } from './room.js'
// The walls and what stands before them (steps, porches, terraces) as shapes, and from them the places of the things of the square.
// life: { Q: things (room.js clear), fence, trees, nt }; G(x, z): height of the ground
export function roomy(r, life, G, spots) {
  const R = new Room(),
    m = r.big.M
  for (const w of r.coll) R.add(w.slice(1))
  for (const w of r.pads) R.add(w.slice(1))
  for (let i = 0; i < r.big.n; i++) {
    const o = i * 16
    if (Math.abs(m[o + 1]) > 0.01 * Math.hypot(m[o], m[o + 2])) continue // a slope, a rail
    const x = r.ox + m[o + 12],
      z = r.oz + m[o + 14],
      low = m[o + 13] - G(x, z),
      up = low + m[o + 5],
      [a, b, c, d] = [m[o] / 2, m[o + 2] / 2, m[o + 8] / 2, m[o + 10] / 2]
    if (low > 1.9 || up < 0.12) continue
    R.add([x - a - c, z - b - d, x + a - c, z + b - d, x + a + c, z + b + d, x - a + c, z - b + d], low, up, true)
  }
  const ways = spots.filter((v) => v.length > 4),
    way = (x, z) =>
      ways.some(([a, b, c, d, w]) => {
        const u = c - a,
          v = d - b,
          f = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)))
        return Math.hypot(x - a - u * f, z - b - v * f) < w
      }),
    fence = life.fence?.map((f) => R.fence(f))
  return {
    moved: clear(R, life.Q, way),
    fence: fence?.some(Boolean) ? life.fence.flatMap((f, i) => fence[i] || [f]) : null,
    ...(life.nt ? prune(R, life.trees, life.nt, r.ox - 128, r.oz - 128) : {})
  }
}
// H: 67 x 67 heights of the tile (GRND)
export function build(buf, H, paint, sg, spots, life = null) {
  if (sg?.x) buf = without(buf, sg.x)
  const dv = new DataView(buf),
    x0 = -1856 + dv.getInt16(4, true) * 256,
    z0 = -1632 + dv.getInt16(6, true) * 256
  const r = houses(buf, { height: (x, z) => tri(H, x - x0, z - z0), paint, spots })
  if (sg?.f && !paint) fronts(r, sg.f, (x, z) => tri(H, x - x0, z - z0))
  const s = (A, n) => {
    let lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9]
    for (let i = 0; i < A.length; i += n)
      for (let k = 0; k < 3; k++) {
        const v = A[i + k]
        if (v < lo[k]) lo[k] = v
        if (v > hi[k]) hi[k] = v
      }
    const c = lo.map((v, k) => (v + hi[k]) / 2)
    return [...c, Math.hypot(...hi.map((v, k) => v - c[k]))]
  }
  r.sb = s(r.P, 3)
  r.sf = s(r.V, 7)
  r.rows = r.F.length / 60
  for (const q of [r.big, r.small]) {
    const o = new Float32Array(q.n * 3)
    for (let i = 0; i < q.n; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = q.M[i * 16 + 12 + k]
    q.s = s(o, 3)
    q.s[3] += 6
  }
  delete r.doors
  if (life) r.room = roomy(r, life, (x, z) => tri(H, x - x0, z - z0), spots)
  return r
}
// Houses that lie wholly inside another one in the data: their walls and roofs only flicker through it
const INSIDE = [1361798385, 2040099643, 284998518, 640160465, 2562755701, 3577919023, 1569845293, 2247438210]
const GONE = [
  [-3484, 1566, 21],
  [-3426, 1559, 21],
  [-457, -2125, 9]
] // houses that stand as shapes of their own: the dance pavilion and the restaurant of Viikinsaari and the lighthouse Siilinkari (lakekit.js)
export function houses(buf, opt = {}) {
  const dv = new DataView(buf),
    u16 = (o) => dv.getUint16(o, true),
    i16 = (o) => dv.getInt16(o, true),
    u32 = (o) => dv.getUint32(o, true)
  if (u32(0) !== 0x31305348) throw new Error('not HS01')
  const ti = i16(4),
    tj = i16(6),
    nh = u16(8),
    no = u16(10),
    nv = u32(12),
    nt = u32(16),
    ox = -1856 + ti * 256 + 128,
    oz = -1632 + tj * 256 + 128
  const HO = 24,
    OO = HO + nh * 48,
    VO = OO + no * 8,
    TO = VO + nv * 6,
    NT = 15,
    lin = (v) => {
      v /= 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    },
    r24 = (o) => dv.getUint8(o) + dv.getUint8(o + 1) * 256 + dv.getUint8(o + 2) * 65536
  const PINCH = 1 // two loops that touch at a corner: which way to go on
  const SGN = -1 // sign of the shoelace sum of an outer ring in x, z
  const h1 = (n) => {
    const x = Math.sin(n * 12.9898) * 43758.5453
    return x - Math.floor(x)
  }
  // build mesh, 32 bytes a vertex when interleaved: P T N D C as split() of world.worker.js gives them
  const P = [],
    T = [],
    N = [],
    D = [],
    C = [],
    I = [],
    V = [],
    VN = [],
    VI = [],
    F = [],
    coll = [],
    pads = [],
    stay = [],
    balc = [],
    doors = [],
    glow = [],
    stat = { runs: 0, quads: 0, roofTris: 0 }
  const push = (ps, n, uv, d, c, ix) => {
    const b = P.length / 3
    ps.forEach((p, k) => {
      P.push(p[0], p[1], p[2])
      N.push(...n.map((v) => Math.trunc(Math.max(-1, Math.min(1, v)) * 127)), 0)
      T.push(uv[k][0], uv[k][1])
      D.push(...d)
      C.push(...c)
    })
    for (const k of ix) I.push(b + k)
  }
  const nrm = (a, b, c) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      l = Math.hypot(...n) || 1
    return n.map((q) => q / l)
  }
  const wall = (a, b, ya, yb, ta, tb, u0, u1, fh, gy, d, c) => {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05) return
    const p = [
      [a[0], ya, a[1]],
      [b[0], yb, b[1]],
      [b[0], tb, b[1]],
      [a[0], ta, a[1]]
    ]
    push(
      p,
      nrm(p[0], p[1], p[2]),
      [
        [u0, (ya - gy) / fh],
        [u1, (yb - gy) / fh],
        [u1, (tb - gy) / fh],
        [u0, (ta - gy) / fh]
      ],
      d,
      c,
      [0, 1, 2, 0, 2, 3]
    )
  }
  const box = (x, z, w, d, a, y0, y1, c) => {
    const s = Math.sin(a),
      k = Math.cos(a),
      q = [
        [-1, -1],
        [-1, 1],
        [1, 1],
        [1, -1]
      ].map(([u, v]) => [x + (u * w * k - v * d * s) / 2, z + (u * w * s + v * d * k) / 2])
    q.forEach((p, i) => wall(p, q[(i + 1) % 4], y0, y0, y1, y1, 0, 0.02, 3, y0, [80, 75, 5, 1], c))
    push(
      q.map((p) => [p[0], y1, p[1]]),
      [0, 1, 0],
      q,
      [0, 0, 21, 1],
      c,
      [0, 1, 2, 0, 2, 3]
    )
  }
  // ---------------------------------------------------------------- the small parts of a house, as boxes for one list a tile (material of roofs.js). BIG: seen from far, SMALL: only near by
  const BIG = { M: [], C: [], T: [] },
    SMALL = { M: [], C: [], T: [] },
    ln3 = (c, k = 1) => c.map((v) => Math.min(1, lin(v) * k)),
    KIND = {
      detached: 0,
      semi: 1,
      terrace: 2,
      lowblock: 3,
      block: 4,
      cottage: 5,
      shop: 6,
      office: 7,
      public: 8,
      industrial: 9,
      shed: 10,
      parking: 11
    }
  // u: direction of the length on the ground; l, h, w; the wide side (+Z) looks to the right hand of u, which is the outside of a wall that runs along u
  const put = (L, x, y, z, ux, uz, l, h, w, c, t = 3) => {
    L.M.push(ux * l, 0, uz * l, 0, 0, h, 0, 0, -uz * w, 0, ux * w, 0, x, y, z, 1)
    L.C.push(...c)
    L.T.push(t)
  }
  const beam = (L, p, q, h, w, c, t = 3) => {
    const dx = q[0] - p[0],
      dy = q[1] - p[1],
      dz = q[2] - p[2],
      l = Math.hypot(dx, dy, dz),
      hl = Math.hypot(dx, dz)
    if (l < 0.02) return
    const zx = hl > 1e-4 ? -dz / hl : 0,
      zz = hl > 1e-4 ? dx / hl : 1,
      yx = (-zz * dy) / l,
      yy = (zz * dx - zx * dz) / l,
      yz = (zx * dy) / l
    L.M.push(
      dx,
      dy,
      dz,
      0,
      yx * h,
      yy * h,
      yz * h,
      0,
      zx * w,
      0,
      zz * w,
      0,
      (p[0] + q[0]) / 2,
      (p[1] + q[1]) / 2,
      (p[2] + q[2]) / 2,
      1
    )
    L.C.push(...c)
    L.T.push(t)
  }
  // a box with a real wall surface in the build mesh (st 0 plaster, 1 brick, 4 wood), no underside
  const solid = (x, z, ux, uz, l, w, y0, y1, st, c, top = c, ts = 5) => {
    const q = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ].map(([a, b]) => [x + (ux * a * l - uz * b * w) / 2, z + (uz * a * l + ux * b * w) / 2])
    for (let i = 0; i < 4; i++) {
      const a = q[(i + 1) % 4],
        b = q[i],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2
      const p = [
          [a[0], y0, a[1]],
          [b[0], y0, b[1]],
          [b[0], y1, b[1]],
          [a[0], y1, a[1]]
        ],
        H = (y1 - y0) / 3
      push(
        p,
        nrm(p[0], p[1], p[2]),
        [
          [0, 1],
          [L, 1],
          [L, 1 + H],
          [0, 1 + H]
        ],
        [80, 75, st, 7],
        [...c, 0],
        [0, 1, 2, 0, 2, 3]
      )
    }
    push(
      q.map((p) => [p[0], y1, p[1]]),
      [0, 1, 0],
      ts === 5 ? q : q.map((p, i) => [[0, l, l, 0][i], 9 + [0, 0, w, w][i] / 3]),
      ts === 5 ? [0, 0, 5, 1] : [80, 75, ts, 7],
      [...top, 0],
      [0, 2, 1, 0, 3, 2]
    )
  }
  const gen = (s) => () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const WHITE = [0.6, 0.59, 0.56],
    DARK = [0.035, 0.036, 0.04],
    ZINC = [0.27, 0.28, 0.285],
    CONC = [0.33, 0.325, 0.31],
    DECK = [0.185, 0.15, 0.115],
    LAMP = [1, 0.8, 0.55]
  const parts = (h, TV) => {
    const { kind, year: Yr, seed, S, X, Y, Z, use, mt, gy } = h,
      y_ = Yr || 1975,
      R = gen((u32(h.o) ^ 0x5bd1e995) | 0),
      q1 = h1(seed * 1.7 + 0.3),
      q2 = h1(seed * 3.1 + 0.7),
      q3 = h1(seed * 5.3 + 0.1),
      small = kind <= 2 || kind === 5,
      flats = kind === 3 || kind === 4,
      shed = kind === 10,
      G = (x, z) => (opt.height ? opt.height(ox + x, oz + z) : gy)
    const FR = h.rgb(32),
      WA = h.rgb(26),
      C2 = h.rgb(38),
      RO = h.rgb(35),
      lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255,
      fr = ln3(FR, 0.9),
      wa = ln3(WA, 0.8),
      c2 = ln3(C2, 0.8),
      light = lum(FR) > 0.5,
      seventies = y_ >= 1962 && y_ < 1988
    const trim = mt === 2 && !seventies ? fr : seventies && small ? (q1 < 0.55 ? c2 : fr) : fr,
      gut = light && q2 < 0.55 ? WHITE : q2 < 0.8 ? ln3(RO, 0.55) : DARK,
      tileRoof = h.rst === 22,
      rs = h.rst === 21 ? 20 : h.rst
    // ---- the edges of the roof: a board under the tiles, gutters and pipes on the level ones
    const E2 = []
    for (const e of h.eaves) {
      const l = E2.at(-1)
      if (
        l &&
        l[3] === e[3] &&
        l[2][0] * e[2][0] + l[2][1] * e[2][1] > 0.9995 &&
        Math.hypot(l[1][0] - e[0][0], l[1][2] - e[0][2]) < 0.05
      ) {
        l[1] = e[1]
        l[5] = e[5]
      } else E2.push([...e])
    }
    const bh = shed ? 0.13 : 0.19,
      level = []
    for (const [p, q, d, t, a, b] of E2) {
      const l = Math.hypot(q[0] - p[0], q[2] - p[2])
      if (l < 0.4) continue
      const nx = -d[1],
        nz = d[0],
        o = 0.016,
        flat = Math.abs(q[1] - p[1]) < 0.06 * l,
        drop = flat ? 0.17 : 0.15
      beam(
        BIG,
        [p[0] + nx * o, p[1] - drop, p[2] + nz * o],
        [q[0] + nx * o, q[1] - drop, q[2] + nz * o],
        bh,
        0.03,
        trim
      )
      if (!flat) {
        beam(
          SMALL,
          [p[0] + nx * 0.02, p[1] + 0.02, p[2] + nz * 0.02],
          [q[0] + nx * 0.02, q[1] + 0.02, q[2] + nz * 0.02],
          0.035,
          0.11,
          ln3(RO, 0.5)
        )
        continue
      }
      if (l < 2.2 || (shed && h.area_ < 30)) continue
      level.push([p, q, d, t, a, b, l])
      const gy_ = p[1] - 0.11,
        gx = 0.085
      beam(SMALL, [p[0] + nx * gx, gy_, p[2] + nz * gx], [q[0] + nx * gx, gy_, q[2] + nz * gx], 0.085, 0.115, gut)
      for (const e of l > 13 ? [0, 1] : [seed & 1]) {
        const w = e ? b : a,
          s = e ? -1 : 1,
          k = 0.14 * s,
          g0 = e ? q : p,
          wx = w[0] + d[0] * k + nx * 0.05,
          wz = w[2] + d[1] * k + nz * 0.05,
          sx = g0[0] + d[0] * (k + (w[0] - g0[0]) * d[0] + (w[2] - g0[2]) * d[1]) + nx * gx,
          sz = g0[2] + d[1] * (k + (w[0] - g0[0]) * d[0] + (w[2] - g0[2]) * d[1]) + nz * gx,
          y1 = gy_ - 0.42,
          g = G(ox * 0 + wx + nx * 0.2, wz + nz * 0.2)
        if (y1 - g < 1) continue
        put(SMALL, wx, g + 0.12, wz, d[0], d[1], 0.075, y1 - g - 0.12, 0.075, gut)
        beam(SMALL, [sx, gy_, sz], [wx, y1 - 0.02, wz], 0.07, 0.07, gut)
        beam(SMALL, [wx, g + 0.16, wz], [wx + nx * 0.22, g + 0.05, wz + nz * 0.22], 0.07, 0.07, gut)
      }
    }
    // ---- the ridge: chimneys, ladder, aerial
    let best = null
    for (const [k, e] of h.E) {
      const r = h.E.get(h.K[e[2]] + '|' + h.K[e[1]])
      if (!r || S[e[0]][3] < 0.15 || S[r[0]][3] < 0.15) continue
      const q = Math.min(Y[e[1]], Y[e[2]]) + 0.02 * Math.hypot(X[e[1]] - X[e[2]], Z[e[1]] - Z[e[2]])
      if (!best || q > best[0]) best = [q, e]
    }
    if (best && !shed) {
      const e = best[1],
        A = [X[e[1]], Y[e[1]], Z[e[1]]],
        Q = [X[e[2]], Y[e[2]], Z[e[2]]],
        L = Math.hypot(Q[0] - A[0], Q[2] - A[2]) || 1,
        ux = (Q[0] - A[0]) / L,
        uz = (Q[2] - A[2]) / L,
        n = Math.min(h.nchim, 8),
        s = S[e[0]],
        sl = Math.hypot(s[0], s[1]) || 1,
        dx = -s[0] / sl,
        dz = -s[1] / sl
      let c0 = null
      for (let c = 0; c < n; c++) {
        const t = n > 1 ? 0.22 + (0.56 * c) / (n - 1) : 0.33 + 0.34 * R(),
          off = flats ? 0 : 0.35 + 0.5 * q2,
          x = A[0] + (Q[0] - A[0]) * t + dx * off,
          z = A[2] + (Q[2] - A[2]) * t + dz * off,
          yr = A[1] + (Q[1] - A[1]) * t,
          y0 = yr - off * s[3] - 0.35,
          y1 = yr + 0.75 + 0.3 * q3
        c0 ||= [x, z, yr]
        if ((c > 0 && small) || (y_ >= 1995 && small && q1 < 0.5)) {
          const m = q3 < 0.75 ? DARK : ZINC
          put(BIG, x, y0, z, ux, uz, 0.32, y1 - y0 - 0.12, 0.32, m)
          put(BIG, x, y1 - 0.06, z, ux, uz, 0.42, 0.04, 0.42, m)
        } // steel flue
        else {
          const l = flats ? 1.5 : c ? 0.6 : 0.62 + 0.45 * q2,
            w = flats ? 0.75 : 0.52,
            br = (mt === 1 && q1 < 0.8) || q3 < 0.5,
            cc = br ? (mt === 1 ? WA : [138, 80, 62]) : q3 < 0.8 ? [196, 192, 184] : [92, 92, 92]
          solid(x, z, ux, uz, l, w, y0, y1, br ? 1 : 0, cc)
          put(BIG, x, y1, z, ux, uz, l + 0.12, 0.07, w + 0.12, DARK)
          if (q2 < 0.4) put(BIG, x, y1 + 0.2, z, ux, uz, l + 0.06, 0.03, w + 0.06, DARK)
        }
      }
      for (let c = 0, m = small ? 1 + (y_ > 1985) : 3; c < m; c++) {
        const t = 0.12 + 0.76 * R(),
          o = 0.7 + 0.9 * R()
        put(
          SMALL,
          A[0] + (Q[0] - A[0]) * t + dx * o,
          A[1] + (Q[1] - A[1]) * t - o * s[3] - 0.1,
          A[2] + (Q[2] - A[2]) * t + dz * o,
          ux,
          uz,
          0.17,
          0.75,
          0.17,
          ln3(RO, 0.6)
        )
      } // air pipes of kitchen and drain
      const dy = (A[1] + Q[1]) / 2 - h.yLow,
        run = dy / Math.max(s[3], 0.1)
      if (small && c0 && run > 1.6 && run < 9 && y_ > 1935) {
        const we0 = run + 0.52,
          bad = (v) => {
            const px = c0[0] + dx * (we0 - 0.4) + ux * v,
              pz = c0[1] + dz * (we0 - 0.4) + uz * v
            for (const r of h.runs) {
              if (r.nx * dx + r.nz * dz < 0.94) continue
              const s = (px - r.a[0]) * r.tx + (pz - r.a[1]) * r.tz,
                d = (px - r.a[0]) * r.nx + (pz - r.a[1]) * r.nz
              if (s < 0.35 || s > r.l - 0.35 || Math.abs(d) > 1.2) continue
              let m = 0
              for (const g of r.sg) {
                const q = s - g.s
                if (q < -0.6 || q > g.l + 0.6) continue
                if (g.d >= 0 && Math.abs(q - g.d) < 1.7) m = 1
                if (g.w)
                  for (let i = 0; i < g.nb; i++) if (Math.abs(q - ((i + 0.5) * g.l) / g.nb) < g.w / 2 + 0.36) m = 1
              }
              return m
            }
            return 1
          }
        let lv = 0.75,
          clear = false
        for (const v of [0.75, -0.75, 1.1, -1.1, 1.5, -1.5, 2, -2, 2.6, -2.6, 3.2, -3.2])
          if (!bad(v)) {
            lv = v
            clear = true
            break
          }
        const lx = c0[0] - dx * 0.4 + ux * lv,
          lz = c0[1] - dz * 0.4 + uz * lv,
          yy = (o) => c0[2] - o * s[3] + 0.09,
          lc = q2 < 0.6 ? ln3(RO, 0.45) : ZINC,
          P = (o, v) => [lx + dx * o + ux * v, yy(o), lz + dz * o + uz * v]
        if (Math.min(L * 0.5, 9) > 1.2) {
          for (const v of [-0.2, 0.2]) beam(SMALL, P(0.3, v), P(run + 0.25, v), 0.03, 0.045, lc)
          for (let o = 0.5; o < run; o += 0.38) beam(SMALL, P(o, -0.2), P(o, 0.2), 0.03, 0.035, lc) // to the chimney
          const we = run + 0.52,
            wx = lx + dx * we,
            wz = lz + dz * we,
            g = G(wx + dx * 0.3, wz + dz * 0.3),
            hy = h.yLow - 0.15
          if (
            clear &&
            hy - g > 1.8 &&
            hy - g < 7.5 &&
            !h.doors.some((d) => Math.hypot(d.d[0] - wx, d.d[2] - wz) < 2.4)
          ) {
            for (const v of [-0.2, 0.2])
              beam(
                SMALL,
                [wx + ux * v, g + 0.7, wz + uz * v],
                [wx + ux * v + 1e-3 * dx, hy + 0.1, wz + uz * v + 1e-3 * dz],
                0.035,
                0.035,
                lc
              )
            for (let y = g + 0.9; y < hy; y += 0.33)
              beam(SMALL, [wx - ux * 0.2, y, wz - uz * 0.2], [wx + ux * 0.2, y, wz + uz * 0.2], 0.026, 0.026, lc)
          }
        }
      }
      if (small && R() < 0.42) {
        const t = R() < 0.5 ? 0.06 : 0.94,
          x = A[0] + (Q[0] - A[0]) * t,
          z = A[2] + (Q[2] - A[2]) * t,
          y = A[1] + (Q[1] - A[1]) * t
        put(SMALL, x, y - 0.1, z, ux, uz, 0.045, 2.1, 0.045, ZINC)
        put(SMALL, x, y + 1.72, z, uz, -ux, 1.15, 0.022, 0.022, ZINC)
        for (let i = 0; i < 6; i++)
          put(
            SMALL,
            x + uz * (i * 0.2 - 0.5),
            y + 1.735,
            z - ux * (i * 0.2 - 0.5),
            ux,
            uz,
            0.62 - i * 0.05,
            0.014,
            0.014,
            ZINC
          )
        put(SMALL, x, y + 1.25, z, ux, uz, 0.75, 0.02, 0.02, ZINC)
      }
    }
    if (small && y_ > 1978)
      for (const [p, q, d, t, a, b, l] of level) {
        const s = S[t],
          g = Math.hypot(s[0], s[1]) || 1,
          ux = s[0] / g,
          uz = s[1] / g,
          o = 0.55,
          up = (w) => [w[0] + ux * o, w[1] + o * s[3] + 0.13, w[2] + uz * o]
        if (l > 4) {
          const A = up(a),
            B = up(b)
          beam(SMALL, A, B, 0.035, 0.035, ln3(RO, 0.5))
          beam(SMALL, [A[0], A[1] - 0.07, A[2]], [B[0], B[1] - 0.07, B[2]], 0.03, 0.03, ln3(RO, 0.5))
        }
      } // bars that hold the snow
    if (h.port)
      for (const r of h.runs)
        if (r.open) {
          const n = Math.max(1, Math.round(r.l / 5.2)),
            y1 = gy + r.E - 0.24,
            c = q1 < 0.5 ? fr : wa
          for (let i = 0; i <= n; i++) {
            const s = Math.min(r.l - 0.07, Math.max(0.07, (i * r.l) / n)),
              x = r.a[0] + r.tx * s - r.nx * 0.07,
              z = r.a[1] + r.tz * s - r.nz * 0.07,
              g = G(x, z) - 0.1
            put(BIG, x, g, z, r.tx, r.tz, 0.13, y1 - g, 0.13, c)
          }
          put(
            BIG,
            (r.a[0] + r.b[0]) / 2 - r.nx * 0.07,
            y1 - 0.14,
            (r.a[1] + r.b[1]) / 2 - r.nz * 0.07,
            r.tx,
            r.tz,
            r.l,
            0.2,
            0.12,
            c
          )
        }
    // ---- entrances
    const inside = (x, z) => {
      let c = false
      for (const r of h.runs) {
        const a = r.a,
          b = r.b
        if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c
      }
      return c
    }
    const roofP = (ps, c, a = [0, 1, 2, 0, 2, 3]) => {
        const n = nrm(ps[0], ps[1], ps[2]),
          up = n[1] > 0,
          ix = up ? a : a.flatMap((_, i) => (i % 3 ? [] : [a[i], a[i + 2], a[i + 1]])),
          un = a.flatMap((_, i) => (i % 3 ? [] : up ? [a[i], a[i + 2], a[i + 1]] : [a[i], a[i + 1], a[i + 2]]))
        push(
          ps,
          up ? n : n.map((v) => -v),
          ps.map((p) => [p[0] + ox, p[2] + oz]),
          [0, 0, rs, seed],
          [...c, 253],
          ix
        )
        push(
          ps.map((p) => [p[0], p[1] - 0.1, p[2]]),
          up ? n.map((v) => -v) : n,
          ps.map((p) => [p[0] + ox, p[2] + oz]),
          [0, 0, 5, seed],
          [...SOFT, 0],
          un
        )
      },
      SOFT = FR.map((v) => Math.round(v * 0.8 + 20))
    let nd = 0
    for (const D of h.doors) {
      const [x0, y0, z0, , k] = D.d
      if (k > 3) {
        if (kind !== 9 && k === 4 && !shed)
          put(BIG, x0 + D.nx * 1.2, y0 - 0.1, z0 + D.nz * 1.2, D.tx, D.tz, 3, 0.13, 2.4, ln3([92, 92, 92], 0.8))
        continue
      }
      const at = (s, d, y = 0) => [x0 + D.tx * s + D.nx * d, y0 + y, z0 + D.tz * s + D.nz * d],
        g = G(x0 + D.nx * 0.9, z0 + D.nz * 0.9)
      if (Math.abs(g - y0) > 1.1) continue
      const bx_ = (L, s, d, y, l, hh, w, c, t) => {
          const p = at(s, d, y)
          put(L, p[0], p[1], p[2], D.tx, D.tz, l, hh, w, c, t)
        },
        low = Math.min(g, G(x0 + D.nx * 1.8, z0 + D.nz * 1.8), y0) - y0,
        room = D.E - D.gb,
        free = !inside(at(1.3, 1.9)[0], at(1.3, 1.9)[2]) && !inside(at(-1.3, 1.9)[0], at(-1.3, 1.9)[2]),
        v = h1(seed * 7.7 + 0.2)
      if (shed) {
        bx_(SMALL, 0, 0.35, low - 0.15, 1.2, 0.2 - low, 0.7, CONC)
        continue
      }
      const li = D.up || 0
      bx_(SMALL, 0.95, 0.06, li + 1.85, 0.13, 0.22, 0.12, LAMP, 4)
      bx_(SMALL, 0.95, 0.07, li + 2.07, 0.17, 0.03, 0.16, DARK) // lamp beside the door
      if (flats || !small) {
        const dp = kind === 8 || kind === 6 ? 1.9 : 1.35,
          wd = kind === 8 || kind === 6 ? 3.6 : 2.4,
          slab = y_ < 1992
        bx_(SMALL, 0, dp / 2, low - 0.1, wd * 0.85, 0.12 - low + 0.02, dp, CONC)
        if (room < 2.9) continue
        bx_(BIG, 0, dp / 2, 2.62, wd, slab ? 0.16 : 0.09, dp, slab ? CONC : DARK)
        bx_(BIG, 0, dp / 2 + 0.01, slab ? 2.78 : 2.71, wd + 0.06, 0.035, dp + 0.05, DARK)
        bx_(SMALL, 0, dp * 0.55, 2.575, 0.5, 0.045, 0.2, LAMP, 4)
        if (slab && flats && v < 0.5)
          bx_(BIG, v < 0.25 ? -wd / 2 + 0.06 : wd / 2 - 0.06, dp / 2, low, 0.12, 2.62 - low, dp, wa)
        else if (!slab || !flats)
          for (const s of [-1, 1]) bx_(BIG, s * (wd / 2 - 0.08), dp - 0.08, low, 0.09, 2.62 - low, 0.09, DARK)
        bx_(SMALL, -1.05, 0.05, 1.2, 0.4, 0.32, 0.09, [0.1, 0.105, 0.11])
        if (kind === 6 && h.area_ > 300 && D.l > 8) {
          const wg = Math.min(h.area_ > 1500 ? 15 : 6.4, D.l - 2, Math.max(2.4, 2 * Math.min(D.s, D.l - D.s) - 0.6)),
            ng = Math.max(3, Math.round(wg / 1.28))
          bx_(BIG, 0, 0.08, low, wg, 2.6 - low, 0.16, [0.028, 0.036, 0.04])
          for (let i = 0; i <= ng; i++)
            bx_(SMALL, (i / ng - 0.5) * wg, 0.09, low, 0.07, 2.6 - low, 0.2, [0.4, 0.41, 0.41])
          bx_(SMALL, 0, 0.09, 2.12, wg, 0.07, 0.2, [0.4, 0.41, 0.41])
        } // glass doors of a shop (its sign: signs.work.js)
        continue
      }
      const deck = y_ > 1988 || (y_ < 1962 && v < 0.4) ? DECK : CONC,
        dk = Math.max(li, 0.14)
      if (kind === 2) nd++
      const oldy = y_ < 1962,
        pc_ = oldy || (y_ >= 1988 && light) ? fr : c2,
        wd = oldy ? 2.1 + 0.5 * v : seventies ? 2.2 : 2.5,
        dp = !free ? 1.0 : oldy ? 1.5 : seventies ? 1.35 : 1.7,
        hr = Math.min(li + 2.42, room - 0.45)
      bx_(BIG, 0, dp / 2, low - 0.1, wd, dk - low + 0.02, dp, deck)
      {
        const n = Math.max(0, Math.ceil((dk - low) / 0.185) - 1),
          hh = (dk - low) / (n + 1),
          sw = Math.min(wd - 0.2, 1.4)
        for (let i = 1; i <= n; i++)
          bx_(i < 3 ? BIG : SMALL, 0, dp + i * 0.28 - 0.14, low - 0.1, sw, dk - i * hh - low + 0.1, 0.28, deck)
        if (n > 2 && free)
          for (const s of [-1, 1]) {
            const o = s * (sw / 2 + 0.03),
              A = at(o, dp - 0.05, dk + 0.88),
              B = at(o, dp + n * 0.28, dk - n * hh + 0.88)
            beam(SMALL, A, B, 0.05, 0.05, deck === CONC ? DARK : pc_)
            bx_(SMALL, o, dp + n * 0.28 - 0.03, low, 0.05, dk - n * hh + 0.86 - low, 0.05, deck === CONC ? DARK : pc_)
          }
      } // steps
      if (li && free) {
        const q = [at(-wd / 2, 0), at(wd / 2, 0), at(wd / 2, dp), at(-wd / 2, dp)]
        coll.push([
          Math.round((y0 + dk) * 100) / 100,
          ...q.flatMap((p) => [Math.round((p[0] + ox) * 100) / 100, Math.round((p[2] + oz) * 100) / 100])
        ])
      }
      if (y_ >= 1988 || v < 0.5) bx_(SMALL, 0, 0.42, dk - 0.08, 0.8, 0.075, 0.48, [0.05, 0.05, 0.052])
      if (hr - li < 2.0) {
        if (free && v < 0.6)
          for (const s of [-1, 1]) bx_(BIG, s * (wd / 2 - 0.07), dp - 0.1, low, 0.1, room - 0.2 - low, 0.1, trim)
        continue
      }
      const pc = oldy || (y_ >= 1988 && light) ? fr : c2,
        ph = 0.1
      const ver = oldy && free && v > 0.55 && hr - li > 2.2,
        dcol = [
          [0.13, 0.06, 0.03],
          [0.05, 0.09, 0.07],
          [0.45, 0.44, 0.41],
          [0.13, 0.04, 0.035]
        ][seed & 3]
      if (free && !ver)
        for (const s of [-1, 1]) bx_(BIG, s * (wd / 2 - 0.07), dp - 0.08, low, ph, hr - low + 0.02, ph, pc)
      if (ver) {
        const c = at(0, dp / 2 - 0.02),
          gl = [0.03, 0.036, 0.04],
          y1 = dk + 0.92,
          T = hr - y1
        solid(c[0], c[2], D.tx, D.tz, wd - 0.06, dp - 0.08, y0 + low - 0.1, y0 + y1, 4, WA)
        bx_(BIG, 0, dp / 2 - 0.05, y1, wd - 0.16, T, dp - 0.18, gl) // a glazed porch: boards below, small panes above
        for (const s of [-1, 1]) {
          bx_(BIG, s * (wd / 2 - 0.08), dp - 0.11, dk, 0.12, hr - dk, 0.12, fr)
          bx_(SMALL, s * (wd / 2 - 0.08), dp * 0.5, y1, 0.06, T, 0.06, fr)
          bx_(SMALL, s * (wd / 2 - 0.08), dp / 2, y1 - 0.04, 0.08, 0.08, dp - 0.12, fr)
          bx_(SMALL, s * (wd / 2 - 0.08), dp / 2, y1 + T * 0.62, 0.05, 0.04, dp - 0.12, fr)
          const w = (wd - 1.1) / 2
          bx_(SMALL, s * (0.55 + w / 2), dp - 0.09, y1 - 0.04, w, 0.08, 0.09, fr)
          bx_(SMALL, s * (0.55 + w / 2), dp - 0.11, y1 + T * 0.62, w, 0.04, 0.08, fr)
          bx_(SMALL, s * 0.52, dp - 0.09, dk, 0.1, hr - dk, 0.12, fr)
        }
        bx_(BIG, 0, dp - 0.09, dk, 0.96, 2.02, 0.07, dcol)
        bx_(SMALL, 0, dp - 0.085, dk + 1.2, 0.5, 0.6, 0.075, gl)
        bx_(SMALL, 0, dp - 0.09, dk + 2.02, 0.96, 0.08, 0.1, fr)
        bx_(SMALL, 0.38, dp - 0.03, dk + 0.98, 0.1, 0.03, 0.05, ZINC)
        bx_(SMALL, 0.78, dp - 0.02, dk + 1.75, 0.13, 0.2, 0.12, LAMP, 4)
      }
      const gab = free && !seventies && (oldy ? v < 0.42 || ver : y_ < 2006 && v < 0.6) && room > hr + 0.75
      if (gab) {
        const w2 = wd / 2 + 0.18,
          d2 = dp + 0.18,
          rise = Math.min(0.5 + 0.35 * v, room - hr - 0.3),
          P = (s, d, y) => at(s, d, y),
          T = hr + 0.08
        roofP([P(-w2, 0, T - 0.07), P(-w2, d2, T - 0.07), P(0, d2, T + rise), P(0, 0, T + rise)], RO)
        roofP([P(w2, 0, T - 0.07), P(w2, d2, T - 0.07), P(0, d2, T + rise), P(0, 0, T + rise)], RO)
        const f = [P(wd / 2, dp - 0.04, hr), P(-wd / 2, dp - 0.04, hr), P(0, dp - 0.04, T + rise - 0.08)]
        push(
          f,
          [D.nx, 0, D.nz],
          [
            [0, 1],
            [wd / 2, 1],
            [wd / 4, 1.2]
          ],
          [80, 75, 4, 7],
          [...WA, 0],
          nrm(...f)[0] * D.nx + nrm(...f)[2] * D.nz > 0 ? [0, 1, 2] : [0, 2, 1]
        )
        for (const s of [-1, 1]) {
          beam(BIG, P(s * w2, d2 + 0.01, T - 0.13), P(0, d2 + 0.01, T + rise - 0.06), 0.13, 0.03, fr)
          bx_(BIG, s * (wd / 2 - 0.05), dp / 2, hr - 0.02, 0.09, 0.12, dp, fr)
        }
        bx_(BIG, 0, dp - 0.08, hr - 0.02, wd, 0.12, 0.09, fr)
      } else {
        const t = seventies ? 0.16 : 0.1,
          sl = 0.12
        const p = at(0, 0.02, hr + sl + 0.05),
          q = at(0, dp + 0.12, hr + 0.03)
        {
          const l = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
            n = Math.hypot(...l)
          const M = BIG.M,
            up = [D.nx * (sl / n), dp / n, D.nz * (sl / n)]
          M.push(
            D.tx * (wd + 0.2),
            0,
            D.tz * (wd + 0.2),
            0,
            up[0] * t,
            up[1] * t,
            up[2] * t,
            0,
            l[0],
            l[1],
            l[2],
            0,
            (p[0] + q[0]) / 2,
            (p[1] + q[1]) / 2,
            (p[2] + q[2]) / 2,
            1
          )
          BIG.C.push(...(seventies ? trim : y_ >= 1988 ? DARK : ln3(RO, 0.6)))
          BIG.T.push(3)
        }
      }
      if (ver);
      else if (free && oldy && v < 0.8)
        for (const s of [-1, 1]) {
          bx_(SMALL, s * (wd / 2 - 0.07), dp / 2, dk + 0.86, 0.05, 0.06, dp - 0.1, pc)
          bx_(SMALL, s * (wd / 2 - 0.07), dp / 2, dk + 0.1, 0.04, 0.05, dp - 0.1, pc)
          for (let i = 1; i < 8; i++) bx_(SMALL, s * (wd / 2 - 0.07), (i * dp) / 8, dk + 0.12, 0.022, 0.76, 0.035, pc)
        }
      else if (free && li > 0.4)
        for (const s of [-1, 1]) {
          const m = seventies ? DARK : pc
          for (const y of [0.45, 0.88]) bx_(SMALL, s * (wd / 2 - 0.05), dp / 2, dk + y, 0.04, 0.04, dp - 0.1, m)
          bx_(SMALL, s * (wd / 2 - 0.05), dp - 0.05, dk, 0.045, 0.9, 0.045, m)
        }
      if (free && seventies && v < 0.6)
        bx_(BIG, (v < 0.3 ? 1 : -1) * (wd / 2 + 0.03), dp / 2, low, 0.05, hr - low, dp, c2)
    } // a wall of boards against the wind
    // ---- behind a row of houses: a screen between two flats, a wooden floor
    if (kind === 2 && nd > 1) {
      const f = h.doors.find((d) => d.d[4] < 4),
        r = h.runs
          .filter((q) => f && q.nx * f.nx + q.nz * f.nz < -0.98 && q.l > 9 && !q.door !== undefined)
          .sort((a, b) => b.l - a.l)[0]
      if (r) {
        const n = Math.max(2, Math.round((nd * r.l) / Math.max(f.l, r.l))),
          u = r.l / n,
          sc = seventies ? (q1 < 0.5 ? C2 : q1 < 0.8 ? FR : mt === 1 ? C2 : WA) : mt === 1 ? FR : q1 < 0.6 ? WA : FR,
          DK = q2 < 0.5 ? [128, 108, 86] : [112, 106, 98]
        for (let i = 0; i <= n; i++) {
          const s = Math.min(r.l - 0.05, Math.max(0.05, i * u)),
            P = (s, d) => [r.a[0] + r.tx * s + r.nx * d, r.a[1] + r.tz * s + r.nz * d],
            c = P(s, 1.15),
            g = G(...c)
          if (Math.abs(g - gy - r.gb) > 0.8 || inside(...c)) continue
          solid(c[0], c[1], r.nx, r.nz, 2.0, 0.06, g - 0.1, g + 1.75, 4, sc)
          put(BIG, c[0], g + 1.75, c[1], r.nx, r.nz, 2.08, 0.05, 0.1, ln3(sc, 0.8))
          {
            const e = P(s, 2.16)
            put(SMALL, e[0], G(...e) - 0.1, e[1], r.tx, r.tz, 0.1, g + 1.8 - G(...e) + 0.1, 0.1, ln3(sc, 0.8))
          }
          if (i < n) {
            const m = P(s + u * 0.5, 1.2),
              y = G(...m)
            if (!inside(...m) && Math.abs(y - g) < 0.5)
              solid(m[0], m[1], r.tx, r.tz, Math.min(u - 0.5, 4.6), 2.2, y - 0.2, Math.max(y, g) + 0.1, 4, DK, DK, 4)
          }
        }
      }
    }
    // ---- heat pump on the wall
    if (small && kind !== 5 && R() < 0.5) {
      const r = h.runs.filter((q) => q.door < 0 && !q.gar && q.l > 4).sort((a, b) => b.l - a.l)[R() < 0.6 ? 0 : 1]
      if (r) {
        const s = r.l * (R() < 0.5 ? 0.12 : 0.88),
          x = r.a[0] + r.tx * s + r.nx * 0.2,
          z = r.a[1] + r.tz * s + r.nz * 0.2,
          g = G(x, z)
        if (Math.abs(g - gy - r.gb) < 1) {
          put(SMALL, x, g + 0.55, z, r.tx, r.tz, 0.8, 0.56, 0.3, [0.52, 0.52, 0.5])
          put(
            SMALL,
            x + r.nx * 0.15 - r.tx * 0.1,
            g + 0.61,
            z + r.nz * 0.15 - r.tz * 0.1,
            r.tx,
            r.tz,
            0.46,
            0.44,
            0.02,
            [0.09, 0.09, 0.095]
          )
          put(SMALL, x + r.tx * 0.3, g + 0.4, z + r.tz * 0.3, r.tx, r.tz, 0.05, 0.16, 0.3, DARK)
          put(SMALL, x - r.tx * 0.3, g + 0.4, z - r.tz * 0.3, r.tx, r.tz, 0.05, 0.16, 0.3, DARK)
        }
      }
    }
    // ---- stacks of balconies: walls of concrete from the ground to the top, or thin posts on the newer houses
    {
      const M = new Map()
      for (const b of h.balc) {
        const k = Math.round(b[0] * 10) + ',' + Math.round(b[2] * 10)
        ;(M.get(k) || M.set(k, []).get(k)).push(b)
      }
      const bk = h.bal >> 4
      for (const L of M.values()) {
        const b = L[0],
          t = L.at(-1),
          [x, , z, nx, nz, tx, tz, w] = b,
          g = Math.min(b[11], G(x + nx * 1.2, z + nz * 1.2)) - 0.2,
          y1 = Math.min(t[1] + t[10] - 0.05, t[12] + 0.25)
        const p = (s, d) => [x + tx * s + nx * d, z + tz * s + nz * d]
        if (bk === 0 && y_ < 1996) {
          for (const s of [-1, 1]) {
            const q = p(s * (w / 2 + 0.07), 0.74)
            put(BIG, q[0], g, q[1], tx, tz, 0.14, y1 - g, 1.48, ln3(WA, 0.72))
          }
          const q = p(0, 0.76)
          put(BIG, q[0], y1, q[1], tx, tz, w + 0.34, 0.12, 1.56, CONC)
        } else if (bk !== 1) {
          const c = y_ < 2002 ? WHITE : DARK
          for (const s of [-1, 1]) {
            const q = p(s * (w / 2 - 0.05), 1.34)
            put(BIG, q[0], g, q[1], tx, tz, 0.11, y1 - g, 0.11, c)
          }
          const q = p(0, 0.72)
          put(BIG, q[0], y1, q[1], tx, tz, w + 0.1, 0.09, 1.5, c)
        }
      }
    }
    // ---- flat roofs: tin on the edge, lift house, boxes of the ventilation, pipes
    const F = []
    let A = 0
    TV.forEach((v, i) => {
      if (S[i][3] < 0.1) {
        const a = Math.abs((X[v[1]] - X[v[0]]) * (Z[v[2]] - Z[v[0]]) - (X[v[2]] - X[v[0]]) * (Z[v[1]] - Z[v[0]])) / 2
        A += a
        F.push([v, a])
      }
    })
    if ((A > 40 && !shed) || A > 90) {
      const pa = use & 8 ? 0.4 : 0,
        tin = ln3(
          [
            [86, 88, 90],
            [120, 56, 44],
            [176, 178, 178],
            [62, 98, 82],
            [52, 50, 49]
          ][h.re] || [86, 88, 90],
          0.8
        ),
        ED = []
      for (const r of h.outer.values()) {
        const [t, a, b] = r
        if (S[t][3] >= 0.1) continue
        const l = Math.hypot(X[b] - X[a], Z[b] - Z[a])
        ED.push([X[a], Z[a], X[b], Z[b]])
        if (l > 0.5) {
          const nx = -(Z[b] - Z[a]) / l,
            nz = (X[b] - X[a]) / l
          beam(
            BIG,
            [X[a] - nx * 0.1, Y[a] + pa - 0.07, Z[a] - nz * 0.1],
            [X[b] - nx * 0.1, Y[b] + pa - 0.07, Z[b] - nz * 0.1],
            0.13,
            0.32,
            tin
          )
        }
      }
      const edge = (x, z) => {
          let m = 1e9
          for (const [a, b, c, d] of ED) {
            const dx = c - a,
              dz = d - b,
              t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))),
              q = (x - a - dx * t) ** 2 + (z - b - dz * t) ** 2
            if (q < m) m = q
          }
          return Math.sqrt(m)
        },
        used = [],
        spot = (rad, n = 10) => {
          for (let i = 0; i < n; i++) {
            let s = R() * A,
              f = F[0]
            for (const q of F) {
              s -= q[1]
              if (s <= 0) {
                f = q
                break
              }
            }
            let u = R(),
              v = R()
            if (u + v > 1) {
              u = 1 - u
              v = 1 - v
            }
            const [a, b, c] = f[0],
              g = (K) => K[a] + (K[b] - K[a]) * u + (K[c] - K[a]) * v,
              x = g(X),
              y = g(Y),
              z = g(Z)
            if (edge(x, z) < rad + 0.5 || used.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + rad)) continue
            used.push([x, z, rad])
            return [x, y, z]
          }
          return null
        }
      let M = 0,
        ux = 1,
        uz = 0
      for (const r of h.runs)
        if (r.l > M) {
          M = r.l
          ux = r.tx
          uz = r.tz
        }
      h.spot = spot
      h.ux = ux
      h.uz = uz
      const many = (n, m) => Math.min(m, Math.floor(n + R())),
        MET = [
          [0.3, 0.31, 0.32],
          [0.2, 0.21, 0.22],
          [0.42, 0.42, 0.41],
          [0.12, 0.125, 0.13]
        ],
        pick = (l) => l[(R() * l.length) | 0],
        hgt = h.top - gy
      if (flats && h.nf >= 4)
        for (let i = many(0.4 + A / 420, 4); i > 0; i--) {
          const p = spot(2.2, 18)
          if (p) put(BIG, p[0], p[1] - 0.05, p[2], ux, uz, 3.4 + R(), 2.3 + R() * 0.6, 2.8, wa, 0)
        }
      if (A > 500)
        for (let i = many(A / 1100, 6); i > 0; i--) {
          const p = spot(2.6, 14)
          if (p) put(BIG, p[0], p[1] + 0.2, p[2], ux, uz, 3 + R() * 3, 1.3 + R() * 0.8, 1.7 + R() * 0.6, pick(MET), 0)
        }
      if (hgt > 4) {
        for (let i = many(A / 110, 18); i > 0; i--) {
          const p = spot(0.7)
          if (p)
            put(
              R() < 0.5 ? BIG : SMALL,
              p[0],
              p[1],
              p[2],
              ux,
              uz,
              0.7 + R() * 0.8,
              0.6 + R() * 0.6,
              0.7 + R() * 0.4,
              pick(MET),
              0
            )
        }
        for (let i = many(A / 50, 26); i > 0; i--) {
          const p = spot(0.25, 4)
          if (p) put(SMALL, p[0], p[1], p[2], ux, uz, 0.28, 0.45 + R() * 0.5, 0.28, MET[1], 0)
        }
      }
    }
  }

  // ---------------------------------------------------------------- the plan of the bays: which window stands where, by kind of house and decade. The same for all storeys, mirrored about the stairs
  // 0 window, 1 wide (living room), 2 narrow, 3 small and high (bath), 4 none, 5 French window with a rail, 6 terrace door, 7 glazed balcony inside the wall
  const SEQ = [
    [
      [0, 0],
      [0, 2, 0],
      [0, 0, 2]
    ],
    [
      [0, 2, 1],
      [2, 1],
      [0, 1, 0]
    ],
    [
      [0, 1],
      [1, 0, 1],
      [0, 1, 1]
    ],
    [
      [0, 2, 1],
      [1, 0],
      [2, 1, 0]
    ],
    [
      [2, 1, 0],
      [0, 1],
      [2, 0, 1]
    ],
    [
      [2, 1, 5],
      [5, 2, 1],
      [0, 1, 2],
      [1, 2]
    ]
  ]
  const ACC = [
    [
      [196, 178, 142],
      [168, 146, 108],
      [150, 158, 160]
    ],
    [
      [176, 74, 52],
      [208, 142, 60],
      [92, 118, 134],
      [150, 156, 150],
      [120, 92, 72]
    ],
    [
      [214, 212, 206],
      [214, 212, 206],
      [150, 58, 44],
      [206, 160, 70],
      [84, 112, 128],
      [96, 120, 92]
    ],
    [
      [226, 224, 218],
      [190, 78, 48],
      [216, 168, 60],
      [70, 108, 130],
      [118, 138, 74],
      [96, 98, 100],
      [58, 60, 64]
    ]
  ]
  const style = (h) => {
    if (h.sty) return h.sty
    const y = h.year || 1975,
      q = (i) => h1(h.seed * 1.37 + i * 7.31 + 0.3),
      era = y < 1946 ? 0 : y < 1962 ? 1 : y < 1977 ? 2 : y < 1992 ? 3 : y < 2006 ? 4 : 5,
      pick = (l, i) => l[Math.floor(q(i) * l.length * 0.9999)]
    let f = null,
      area = 0,
      best = 0
    for (const o_ of h.op) {
      if (o_[2] > 3 || f) continue
      let d0 = 1
      for (const [, a, b] of h.outer.values()) {
        const dx = h.X[b] - h.X[a],
          dz = h.Z[b] - h.Z[a],
          l = Math.hypot(dx, dz)
        if (l < 0.8) continue
        const s = ((o_[0] - h.X[a]) * dx + (o_[1] - h.Z[a]) * dz) / l,
          d = Math.abs((o_[0] - h.X[a]) * -dz + (o_[1] - h.Z[a]) * dx) / l
        if (s > -0.3 && s < l + 0.3 && d < d0) {
          d0 = d
          f = [-dz / l, dx / l]
        }
      }
    }
    if (!f)
      for (const [, a, b] of h.outer.values()) {
        const dx = h.X[b] - h.X[a],
          dz = h.Z[b] - h.Z[a],
          l = Math.hypot(dx, dz)
        if (l > best) {
          best = l
          f = [-dz / l, dx / l]
        }
      }
    const acc = pick(ACC[era < 2 ? 0 : era === 2 ? 1 : era < 5 ? 2 : 3], 11)
    return (h.sty = {
      era,
      y,
      q,
      f: f || [0, 1],
      seq: pick(SEQ[era], 1),
      glass: q(2) < [0.2, 0.4, 0.8, 0.75, 0.65, 0.5][era],
      gw: [0.42, 0.46, 0.72, 0.66, 0.78, 0.85][era],
      logg: h.nf > 2 && q(3) < [0, 0, 0.42, 0.34, 0.4, 0.42][era],
      fren: q(4) < [0.12, 0.5, 0, 0, 0.12, 0.6][era],
      blankG: q(5) < [0.05, 0.05, 0.14, 0.1, 0.05, 0.03][era],
      stag: era === 5 && q(6) < 0.45,
      doorB: q(7) < 0.4,
      acc: acc[0] * 1 + acc[1] * 256 + acc[2] * 65536,
      panel:
        (h.kind < 3 && era > 1 && era < 4 && (h.mt === 1 || h.mt === 0) && q(8) < 0.42) ||
        (h.kind === 2 && era === 2 && q(8) < 0.7)
    })
  }
  // g: piece of a wall (l, d: door), nb bays, k storeys, w: width of a window; gives texels 3 and 4
  let pl3 = [0, 0, 0, 0],
    pl4 = [0, 0, 0, 0]
  const plan = (h, g, r, nb, k, w, rib) => {
    pl3 = [0, 0, 0, 0]
    pl4 = [0, 0, 0, 0]
    g.bt = null
    g.bal = null
    if (!k || opt.paint || h.kind > 9) return
    const S = style(h),
      { era, q } = S,
      flats = h.kind === 3 || h.kind === 4,
      small = h.kind < 3 || h.kind === 5,
      side = r.nx * S.f[0] + r.nz * S.f[1],
      bw = g.l / nb,
      bt = new Array(Math.min(nb, 24)).fill(0),
      n = bt.length,
      di = g.d >= 0 ? Math.min(n - 1, Math.floor(g.d / bw)) : -1
    let bits = 0
    if (rib) {
      if (g.l > 12) for (let i = 0; i < n; i++) if ((i + h.seed) % (4 + (h.seed % 3)) === 0) bt[i] = 4
    } else if (flats) {
      const s = S.seq,
        m = s.length,
        main = Math.abs(side) > 0.7 || g.l > 17
      if (!main && g.l < 15 && di < 0) {
        const v = q(9)
        for (let i = 0; i < n; i++)
          bt[i] =
            S.blankG && n < 5
              ? 4
              : n === 1
                ? v < 0.5
                  ? 2
                  : 0
                : n === 2
                  ? v < 0.4
                    ? [4, 0][i]
                    : v < 0.7
                      ? 0
                      : 2
                  : i === n >> 1
                    ? v < 0.5
                      ? 2
                      : 4
                    : v < 0.3
                      ? [2, 0][i & 1]
                      : 0
        if (era === 5 && S.fren && n > 1) bt[n - 1] = 5
      } else {
        const P = 2 * m + 1
        for (let i = 0; i < n; i++) {
          let e
          if (di >= 0) e = i === di ? 2 : s[(Math.abs(i - di) - 1) % m]
          else {
            const j = (((i - ((n - P) >> 1)) % P) + P) % P
            e = j === m ? (n > 3 ? 2 : 0) : s[Math.abs(j - m) - 1]
          }
          if (e === 5 && !S.fren) e = era === 5 ? 1 : 0
          bt[i] = e
        }
        if (n < 3 && di < 0) for (let i = 0; i < n; i++) bt[i] = bt[i] === 2 ? 0 : bt[i]
        if (era === 1 && S.fren && side < -0.3) {
          const i = bt.indexOf(0)
          if (i >= 0) bt[i] = 5
        }
        const want = side < 0.3 || S.doorB
        if (want && k > 2 && g.l > 8) {
          if (S.logg && bw > 2.6)
            bt.forEach((e, i) => {
              if (e === 1 && i !== di) bt[i] = 7
            })
          else if (h.bal & 15) {
            g.bal = new Set()
            let c = 0
            const step = era === 1 ? 2 : 1
            bt.forEach((e, i) => {
              if (e === 1 && i !== di && c++ % step === 0) g.bal.add(i)
            })
          }
        }
      }
      if (di >= 0 && k > 1 && S.glass) {
        pl4[1] = g.d
        pl4[2] = Math.min(S.gw, bw * 0.45)
        if ((era === 2 || era === 3) && q(10) < 0.55) bits |= 8
      }
      if (S.stag && !g.bal && !bt.includes(7) && di < 0) bits |= 1
      if (era === 5 && q(12) < 0.6) bits |= 2
      else if (q(12) > 0.75) bits |= 4
      if (h.mt !== 1 && h.mt !== 2 && q(13) < [0, 0, 0.16, 0.12, 0.2, 0.55][era]) bits |= bt.includes(5) ? 16 : 32
    } else if (small) {
      const v = h1(h.seed * 0.71 + r.nx * 3.3 + r.nz * 7.9 + g.s * 0.13),
        v2 = h1(v * 91.7 + 0.2),
        back = side < -0.7,
        T6 = r.hi > 1.6 ? 5 : 6,
        front = side > 0.7,
        terr = h.kind === 2
      if (h.kind === 5) {
        if (n > 1) bt[0] = v < 0.4 ? 3 : 0
      } else if (era < 2) {
        if (n > 2 && !front) bt[(v * n) | 0] = v2 < 0.5 ? 2 : 3
        if (n > 1 && di >= 0 && v < 0.5) bt[di ? 0 : n - 1] = 2
      } else if (terr) {
        for (let i = 0; i < n; i++)
          bt[i] =
            di >= 0
              ? i === di
                ? 0
                : (i + h.seed) % 3 === 0
                  ? 3
                  : 0
              : back
                ? i & 1
                  ? T6
                  : 1
                : n > 1 && !i
                  ? 4
                  : v < 0.5
                    ? 2
                    : 0
      } else if (back) {
        for (let i = 0; i < n; i++) bt[i] = v2 < 0.35 ? 0 : i % 3 === 2 ? 2 : 0
        const i = Math.min(n - 1, (v * n) | 0)
        bt[i] = 1
        if (n > 1) bt[i ? i - 1 : 1] = T6
      } else if (front) {
        for (let i = 0; i < n; i++)
          bt[i] = i === di ? 0 : (i * 3 + ((v * 9) | 0)) % 5 === 0 ? 3 : (i * 7 + ((v2 * 9) | 0)) % 5 === 1 ? 1 : 0
      } else
        for (let i = 0; i < n; i++)
          bt[i] =
            n === 1
              ? v < 0.3
                ? 3
                : v < 0.6
                  ? 2
                  : 0
              : (i + ((v * 7) | 0)) % 3 === 0
                ? v2 < 0.5
                  ? 4
                  : 3
                : v2 < 0.3
                  ? 2
                  : 0
      if (era === 5 && k > 1 && q(12) < 0.5) bits |= 2
    } else if (h.kind === 9) {
      if (n > 3) for (let i = 0; i < n; i++) if ((i + h.seed) % 4 === 0) bt[i] = 4
    } else {
      const v = h.seed % 3
      for (let i = 0; i < n; i++) bt[i] = n > 2 && (i + v) % 5 === 0 ? 1 : n > 4 && (i + v) % 5 === 3 ? 2 : 0
      if (di >= 0 && k > 1 && q(2) < 0.7) {
        pl4[1] = g.d
        pl4[2] = Math.min(1.1, bw * 0.45)
      }
    }
    pl3 = [1, 0, 0, 0]
    bt.forEach((e, i) => (pl3[1 + (i >> 3)] += e * 8 ** (i & 7)))
    pl4[0] = S.acc
    pl4[3] = bits
    g.bt = bt
  }
  // ---------------------------------------------------------------- more on and beside a house: solar panels and roof windows, hatches and aerials, terraces, what hangs on the walls of halls
  // a plate: c middle of its underside, u unit vector along, v unit vector up the slope
  const plate = (L, c, u, lu, v, lv, th, col, t) => {
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    if (n[1] > 0) {
      n = n.map((q) => -q)
      u = u.map((q) => -q)
    }
    n = n.map((q) => -q)
    const w = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]]
    L.M.push(
      u[0] * lu,
      u[1] * lu,
      u[2] * lu,
      0,
      n[0] * th,
      n[1] * th,
      n[2] * th,
      0,
      w[0] * lv,
      w[1] * lv,
      w[2] * lv,
      0,
      c[0],
      c[1],
      c[2],
      1
    )
    L.C.push(...col)
    L.T.push(t)
  }
  const PVC = [0.055, 0.06, 0.075],
    YEL = [0.62, 0.42, 0.03]
  // a corner of a long hall holds offices: the end piece of the wall, without doors, gets storeys of windows
  const office = (h, sg, f, l, gb, n, i) => {
    if (opt.paint || (h.kind !== 9 && h.kind !== 6) || l < 34 || h.area_ < 900 || f.E_ - gb < 4.4 || Math.abs(gb) > 0.8)
      return
    const v = h1(h.seed * 2.13 + 0.7),
      F = style(h).f,
      side = n.nx * F[0] + n.nz * F[1]
    if (h1(h.seed * 0.57 + i * 5.9) > (h.kind === 9 ? 0.62 : side < 0.4 ? 0.5 : 0.25)) return
    const k = f.E_ - gb > 7.6 ? 2 : 1,
      w = Math.round(Math.min(l * 0.3, 9 + 12 * v)),
      end = h1(h.seed * 1.9 + i) < 0.5,
      g = end ? sg[0] : sg.at(-1),
      busy = Math.max(g.d, g.g ? g.g[0] : -1)
    if (end ? busy >= 0 && busy - g.s < w + 3 : busy >= 0 && g.s + g.l - busy < w + 3) return
    if (g.l < w + 4) return
    const e = { s: end ? g.s : g.s + g.l - w, l: w, d: -1, g: null, of: k }
    g.l -= w
    if (end) {
      g.s += w
      sg.unshift(e)
    } else sg.push(e)
  }
  // is a place free of streets and footways, m metres from their edge
  const ways = (opt.spots || []).filter((v) => v.length > 4),
    clear = (x, z, m) => {
      x += ox
      z += oz
      for (const [a, b, c, d, w] of ways) {
        const dx = c - a,
          dz = d - b,
          t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)))
        if (Math.hypot(x - a - dx * t, z - b - dz * t) < w + m) return false
      }
      return true
    }
  const more = (h, TV) => {
    const { S, X, Y, Z, kind, gy, seed } = h,
      st = style(h),
      { era, q, y: yr } = st,
      G = (x, z) => (opt.height ? opt.height(ox + x, oz + z) : gy),
      fr = ln3(h.rgb(32), 0.9),
      wa = ln3(h.rgb(26), 0.8),
      RO = h.rgb(35),
      small = kind < 3,
      flats = kind === 3 || kind === 4,
      hall = kind === 9 || (kind === 6 && h.area_ > 500),
      Q = (i) => h1(((u32(h.o) % 9973) * 0.173 + i * 3.91) % 97.3)
    const inside = (x, z) => {
      let c = false
      for (const r of h.runs) {
        const a = r.a,
          b = r.b
        if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c
      }
      return c
    }
    // ---- planes of the roof: triangles of one slope
    const want = small && yr > 1955 ? (Q(1) < (era === 5 ? 0.2 : 0.09) ? 1 : 0) + (Q(2) < 0.1 ? 2 : 0) : 0
    if (want) {
      const pl = new Map()
      TV.forEach((v, i) => {
        const s = S[i]
        if (s[3] < 0.15 || s[3] > 1.4) return
        const k = Math.round(s[0] * 30) + ',' + Math.round(s[1] * 30) + ',' + Math.round((s[2] % 4000) * 3)
        ;(pl.get(k) || pl.set(k, { s, t: [], a: 0 }).get(k)).t.push(v)
      })
      for (const p of pl.values()) {
        let cx = 0,
          cz = 0
        for (const v of p.t) {
          const a = Math.abs((X[v[1]] - X[v[0]]) * (Z[v[2]] - Z[v[0]]) - (X[v[2]] - X[v[0]]) * (Z[v[1]] - Z[v[0]])) / 2
          p.a += a
          cx += (a * (X[v[0]] + X[v[1]] + X[v[2]])) / 3
          cz += (a * (Z[v[0]] + Z[v[1]] + Z[v[2]])) / 3
        }
        p.c = [cx / p.a, cz / p.a]
        const g = Math.hypot(p.s[0], p.s[1])
        p.up = [p.s[0] / g, p.s[1] / g]
        p.south = -p.up[1]
      }
      const has = (p, x, z) =>
          p.t.some((v) => {
            let m = 0,
              n = 0
            for (let k = 0; k < 3; k++) {
              const a = v[k],
                b = v[(k + 1) % 3],
                d = (X[b] - X[a]) * (z - Z[a]) - (Z[b] - Z[a]) * (x - X[a])
              if (d > 0) m++
              else n++
            }
            return !m || !n
          }),
        L = [...pl.values()].filter((p) => p.a > 18).sort((a, b) => b.south * 20 + b.a * 0.1 - a.south * 20 - a.a * 0.1)
      const lay = (p, along, down, lu, lv, t, c, th, L_) => {
        const [ax, az] = p.up,
          ux = -az,
          uz = ax,
          sl = p.s[3],
          k = Math.hypot(1, sl),
          x = p.c[0] + ux * along - ax * down,
          z = p.c[1] + uz * along - az * down
        for (const [i, j] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1]
        ])
          if (
            !has(
              p,
              x + ux * i * (lu / 2 + 0.25) + (ax * j * (lv / 2 + 0.25)) / k,
              z + uz * i * (lu / 2 + 0.25) + (az * j * (lv / 2 + 0.25)) / k
            )
          )
            return false
        plate(
          L_,
          [x, p.s[0] * x + p.s[1] * z + p.s[2] + 0.07, z],
          [ux, 0, uz],
          lu,
          [ax / k, sl / k, az / k],
          lv,
          th,
          c,
          t
        )
        return true
      }
      const p = L[0]
      if (p && want & 1 && p.south > 0.25) {
        for (const [n, m] of [
          [10, 2],
          [8, 2],
          [6, 2],
          [8, 1],
          [5, 1],
          [4, 1]
        ])
          if (lay(p, 0, 0, n * 1.05, m * 1.6, 1, PVC, 0.05, BIG)) break
      } else if (p && want & 2) {
        const w = L[(Q(3) * L.length) | 0]
        for (const a of [-1.4, 1.4]) {
          if (lay(w, a, -0.2, 0.86, 1.25, 3, DARK, 0.05, BIG))
            lay(w, a, -0.2, 0.7, 1.09, 2, [0.1, 0.12, 0.14], 0.07, BIG)
        }
      }
    }
    // ---- flat roofs
    if (h.spot) {
      const { spot, ux, uz } = h,
        tall = h.nf >= 6
      if (flats || kind > 5)
        for (let i = flats ? Math.max(1, Math.min(3, Math.round(h.area_ / 420))) : h.area_ > 700 ? 2 : 1; i > 0; i--) {
          const p = spot(1.0, 12)
          if (p) {
            put(BIG, p[0], p[1], p[2], ux, uz, 1.05, 0.42, 1.05, ZINC)
            put(BIG, p[0], p[1] + 0.42, p[2], ux, uz, 1.2, 0.1, 1.2, Q(20 + i) < 0.5 ? [0.42, 0.44, 0.45] : DARK, 0)
          }
        } // roof hatch, smoke vent
      if (flats && Q(4) < 0.55) {
        const p = spot(1.2, 12)
        if (p) {
          put(BIG, p[0], p[1], p[2], ux, uz, 0.06, 3.6, 0.06, ZINC)
          for (const [y, l, n] of [
            [3.35, 1.3, 7],
            [2.7, 0.9, 5],
            [2.2, 0.7, 3]
          ]) {
            put(SMALL, p[0], p[1] + y, p[2], uz, -ux, l, 0.028, 0.028, ZINC)
            for (let i = 0; i < n; i++)
              put(
                SMALL,
                p[0] + uz * ((i / (n - 1) - 0.5) * l),
                p[1] + y + 0.015,
                p[2] - ux * ((i / (n - 1) - 0.5) * l),
                ux,
                uz,
                0.65 - i * 0.05,
                0.016,
                0.016,
                ZINC
              )
          }
        }
      }
      if (tall && Q(5) < 0.3)
        for (let i = 0; i < 3; i++) {
          const p = spot(1.0, 14)
          if (!p) continue
          const a = i * 2.09 + q(3) * 6,
            c = Math.cos(a),
            s = Math.sin(a)
          put(BIG, p[0], p[1], p[2], c, s, 0.11, 3.2, 0.11, ZINC)
          put(BIG, p[0] - s * 0.2, p[1] + 1.7, p[2] + c * 0.2, c, s, 0.32, 1.6, 0.14, [0.55, 0.55, 0.54])
          put(BIG, p[0], p[1], p[2], c, s, 1.6, 0.18, 1.6, CONC)
          if (!i) put(BIG, p[0] + c * 1.7, p[1], p[2] + s * 1.7, c, s, 0.8, 1.3, 0.6, [0.4, 0.41, 0.41], 0)
        }
      const pv =
        h.area_ > 250 && Q(6) < (era === 5 ? 0.24 : hall ? 0.1 : 0.06) ? Math.min(6, 1 + ((h.area_ / 260) | 0)) : 0
      for (let i = 0; i < pv; i++) {
        const p = spot(4.6, 16)
        if (!p) continue
        const ay = Math.abs(ux) > Math.abs(uz),
          vx = ay ? -uz * Math.sign(ux) : ux * Math.sign(uz),
          vz = ay ? ux * Math.sign(ux) : uz * Math.sign(uz),
          wx = ay ? ux : -uz,
          wz = ay ? uz : ux
        for (let j = -1; j < 2; j++) {
          const x = p[0] + vx * j * 2.3,
            z = p[2] + vz * j * 2.3
          plate(BIG, [x, p[1] + 0.32, z], [wx, 0, wz], 7.35, [-vx * 0.974, 0.225, -vz * 0.974], 1.6, 0.05, PVC, 1)
          put(BIG, x - vx * 0.72, p[1], z - vz * 0.72, wx, wz, 7.2, 0.46, 0.05, ZINC)
        }
      }
    }
    // ---- cars that stay under the roof of an open carport; the rest is empty
    if (h.port)
      for (const r of h.runs) {
        if (!r.open || r.l < 2.5) continue
        const n = Math.min(4, Math.floor(r.l / 2.65))
        for (let i = 0; i < n; i++) {
          const e = h1(seed * 0.53 + i * 7.7 + r.l),
            s = ((i + 0.5) * r.l) / n,
            p = [r.a[0] + r.tx * s - r.nx * 2.55, r.a[1] + r.tz * s - r.nz * 2.55],
            b = [p[0] - r.nx * 2.2, p[1] - r.nz * 2.2]
          if (e > 0.6 || !inside(...p) || !inside(...b)) continue
          stay.push([
            p[0] + ox,
            p[1] + oz,
            Math.atan2(r.nx, r.nz) + (e < 0.42 ? Math.PI : 0),
            ((e * 131) % 8) | 0,
            2 + (((e * 977) % 6) | 0)
          ])
        }
      }
    // ---- the front doors of blocks: door phone, grate to wipe the shoes, a pot or a bin, a rail where the ground falls
    if (flats || kind === 7 || kind === 8) {
      let n = 0
      for (const D of h.doors) {
        if (D.d[4] > 3 || n++ > 12) continue
        const [x0, y0, z0] = D.d,
          at = (s, d) => [x0 + D.tx * s + D.nx * d, z0 + D.tz * s + D.nz * d],
          b_ = (L, s, d, y, l, hy, e, c, t) => {
            const p = at(s, d)
            put(L, p[0], y0 + y, p[1], D.tx, D.tz, l, hy, e, c, t)
          },
          v = h1(seed * 0.31 + D.s * 0.77),
          g1 = G(...at(0, 1.6)) - y0
        b_(SMALL, 0.74, 0.02, 1.32, 0.13, 0.26, 0.035, [0.42, 0.42, 0.41])
        b_(SMALL, 0.74, 0.04, 1.36, 0.08, 0.05, 0.01, [0.03, 0.03, 0.03])
        if (g1 < 0.35 && g1 > -0.5) b_(SMALL, 0, 0.55, 0.135, 1.05, 0.02, 0.62, [0.1, 0.105, 0.11])
        const e = v < 0.5 ? -1 : 1,
          q_ = at(e * 1.5, 0.75),
          gy_ = G(...q_),
          put_ = (y, l, hy, c, t) => put(BIG, q_[0], gy_ + y, q_[1], D.tx, D.tz, l, hy, l, c, t)
        if (Math.abs(gy_ - y0) < 0.35 && D.s + e * 1.5 > 0.6 && D.s + e * 1.5 < D.l - 0.6) {
          if (v < 0.36 || v > 0.86) {
            put_(-0.05, 0.55, 0.5, era > 2 ? [0.16, 0.165, 0.17] : [0.34, 0.33, 0.31])
            put_(
              0.45,
              0.42,
              0.28,
              [
                [0.05, 0.1, 0.03],
                [0.07, 0.12, 0.04],
                [0.2, 0.05, 0.07]
              ][((v * 97) % 3) | 0]
            )
          } else if (v > 0.62) {
            put_(-0.05, 0.3, 0.86, [0.055, 0.06, 0.065])
            put_(0.81, 0.34, 0.04, ZINC)
          }
        }
        const dp = 1.5,
          lo = Math.min(G(...at(-1.2, dp)), G(...at(1.2, dp)), G(...at(0, dp))) - y0,
          li = D.up || 0
        if (lo > -0.3 || lo < -2.6 || inside(...at(1.3, dp)) || inside(...at(-1.3, dp))) continue
        b_(BIG, 0, dp / 2, lo - 0.3, 2.5, 0.12 - lo + 0.3, dp, CONC)
        const top = [
          Math.round((y0 + 0.12) * 100) / 100,
          ...[
            [-1.25, 0],
            [1.25, 0],
            [1.25, dp],
            [-1.25, dp]
          ].flatMap(([u, w]) => {
            const p = at(u, w)
            return [Math.round((p[0] + ox) * 100) / 100, Math.round((p[1] + oz) * 100) / 100]
          })
        ]
        coll.push(top)
        let m = Math.ceil((0.12 - lo) / 0.17) - 1,
          end = G(...at(0, dp + m * 0.3)) - y0
        m = Math.min(14, Math.max(1, Math.ceil((0.12 - end) / 0.17) - 1))
        const go = !inside(...at(0, dp + m * 0.3)) && end < 0 && end > -3,
          hs = (0.12 - end) / (m + 1),
          rail = (a, ya, b, yb) => {
            beam(SMALL, [a[0], ya + 0.95, a[1]], [b[0], yb + 0.95, b[1]], 0.045, 0.045, DARK)
            beam(SMALL, [a[0], ya + 0.5, a[1]], [b[0], yb + 0.5, b[1]], 0.03, 0.03, DARK)
            for (const [p, y] of [
              [a, ya],
              [b, yb]
            ])
              put(SMALL, p[0], y - 0.03, p[1], D.tx, D.tz, 0.045, 0.98, 0.045, DARK)
          },
          Y1 = y0 + 0.12
        for (const s of [-1.2, 1.2]) rail(at(s, 0.08), Y1, at(s, dp - 0.05), Y1)
        if (go) {
          for (let j = 1; j <= m; j++)
            b_(BIG, 0, dp + j * 0.3 - 0.15, end - 0.3, 1.7, 0.12 - j * hs - end + 0.3, 0.3, CONC)
          for (const s of [-0.88, 0.88]) rail(at(s, dp), Y1, at(s, dp + m * 0.3), Y1 - m * hs)
          for (const s of [-1, 1]) rail(at(s * 0.88, dp - 0.05), Y1, at(s * 1.2, dp - 0.05), Y1)
        } else rail(at(-1.2, dp - 0.05), Y1, at(1.2, dp - 0.05), Y1)
      }
    }
    // ---- halls and big shops: a frame round the loading doors, lamps, posts, a ladder to the roof, ducts, cooling units
    if (hall) {
      for (const D of h.doors) {
        const [x0, y0, z0, , k, w, hh] = D.d
        if (k !== 4) continue
        const at = (s, d) => [x0 + D.tx * s + D.nx * d, z0 + D.tz * s + D.nz * d],
          b_ = (L, s, d, y, l, hy, e, c, t) => {
            const p = at(s, d)
            put(L, p[0], y0 + y, p[1], D.tx, D.tz, l, hy, e, c, t)
          },
          dock = (kind === 9 ? Q(7) < 0.35 || D.made === 2 : D.made > 0 && Q(7) < 0.7) && w > 2.6
        if (dock) {
          b_(BIG, 0, 0.22, hh, w + 0.7, 0.5, 0.45, [0.03, 0.03, 0.032])
          for (const s of [-1, 1]) b_(BIG, s * (w / 2 + 0.17), 0.22, 0.05, 0.36, hh, 0.45, [0.03, 0.03, 0.032])
        } else if (Q(8) < 0.6) {
          b_(BIG, 0, 0.55, hh + 0.35, w + 0.8, 0.12, 1.1, DARK)
          for (const s of [-1, 1]) b_(SMALL, s * (w / 2 + 0.2), 0.5, hh + 0.47, 0.05, 0.05, 1.0, ZINC)
        }
        b_(SMALL, 0, 0.12, hh + (dock ? 0.75 : 0.62), 0.4, 0.16, 0.22, LAMP, 4)
        for (const s of [-1, 1]) {
          const p = at(s * (w / 2 + 0.35), dock ? 0.75 : 0.5),
            g = G(...p)
          if (Math.abs(g - y0) > 0.6) continue
          put(BIG, p[0], g - 0.1, p[1], D.tx, D.tz, 0.13, 1.05, 0.13, YEL)
          put(SMALL, p[0], g + 0.55, p[1], D.tx, D.tz, 0.14, 0.12, 0.14, [0.03, 0.03, 0.03])
        }
      }
      // beside the loading doors: piles of pallets, a container for cardboard, wire cages
      for (const r of h.runs) {
        const O = h.doors.filter((D) => D.a === r.a && D.d[4] === 4 && D.made).sort((p, q) => p.s - q.s)
        if (!O.length || r.l < 18) continue
        const lo_ = O[0].s - 3.4,
          hi_ = O.at(-1).s + 3.2,
          w_ = (s, d) => [r.a[0] + r.tx * s + r.nx * d, r.a[1] + r.tz * s + r.nz * d],
          ok = (s, d, m) => {
            if (s < m || s > r.l - m) return null
            const p = w_(s, d),
              g = G(...p)
            return Math.abs(g - gy - r.gb) > 0.6 ||
              inside(...p) ||
              inside(...w_(s, d + 1.6)) ||
              !clear(...w_(s, d + 0.6), 0.5)
              ? null
              : [p[0], g, p[1]]
          }
        const pal = (s, d, n) => {
          const p = ok(s, d, 0.8)
          if (!p) return
          for (let i = 0; i < n; i++) {
            const y = p[1] + i * 0.144,
              c = [0.34, 0.26, 0.17].map((v) => v * (0.75 + 0.5 * h1(seed + i * 3.1 + s)))
            for (const e of [-0.52, 0, 0.52])
              put(SMALL, p[0] + r.tx * e, y - 0.02, p[2] + r.tz * e, r.tx, r.tz, 0.1, 0.12, 0.78, c)
            put(SMALL, p[0], y + 0.1, p[2], r.tx, r.tz, 1.2, 0.035, 0.8, c)
          }
        }
        const m = 3 + ((Q(21) * 9) | 0)
        pal(lo_, 0.65, m)
        if (Q(22) < 0.6) pal(lo_ - 1.35, 0.65, 2 + ((Q(23) * 6) | 0))
        if (Q(24) < 0.4) pal(hi_, 0.65, 4)
        if (h.area_ > 1200 && Q(25) < 0.7) {
          const s = hi_ + 4.2,
            p = ok(s, 1.75, 3.4),
            e = ok(s - 2.6, 3, 0),
            f = ok(s + 2.6, 3, 0)
          if (p && e && f && Math.abs(e[1] - f[1]) < 0.35) {
            const c = [
                [0.05, 0.11, 0.07],
                [0.07, 0.1, 0.17],
                [0.24, 0.25, 0.25],
                [0.2, 0.07, 0.04]
              ][(Q(26) * 3.99) | 0],
              y = Math.min(e[1], f[1])
            put(BIG, p[0], y + 0.16, p[2], r.tx, r.tz, 5.4, 2.2, 2.3, c, 0)
            for (let i = 0; i < 10; i++)
              for (const k of [-1, 1]) {
                const q = w_(s + (i / 9 - 0.5) * 5.2, 1.75 + k * 1.17)
                put(
                  SMALL,
                  q[0],
                  y + 0.2,
                  q[1],
                  r.tx,
                  r.tz,
                  0.1,
                  2.1,
                  0.07,
                  c.map((v) => v * 0.8)
                )
              }
            for (const k of [-0.7, 0.7]) {
              const q = w_(s, 1.75 + k)
              put(SMALL, q[0], y - 0.05, q[1], r.tx, r.tz, 5.2, 0.22, 0.16, DARK)
            }
            coll.push([
              Math.round((y + 2.4) * 100) / 100,
              ...[
                [s - 2.7, 0.6],
                [s + 2.7, 0.6],
                [s + 2.7, 2.9],
                [s - 2.7, 2.9]
              ].flatMap(([u, v]) => {
                const q = w_(u, v)
                return [Math.round((q[0] + ox) * 100) / 100, Math.round((q[1] + oz) * 100) / 100]
              })
            ])
          }
        }
        if (kind === 6)
          for (let i = 0; i < 3; i++) {
            const p = ok(lo_ - 3.2 - i * 0.85, 0.55, 0.6)
            if (!p || Q(27) > 0.65) continue
            for (const [u, v] of [
              [-0.35, -0.38],
              [0.35, -0.38],
              [-0.35, 0.38],
              [0.35, 0.38]
            ])
              put(
                SMALL,
                p[0] + r.tx * u + r.nx * v,
                p[1] + 0.05,
                p[2] + r.tz * u + r.nz * v,
                r.tx,
                r.tz,
                0.03,
                1.65,
                0.03,
                ZINC
              )
            for (const y of [0.18, 0.7, 1.2, 1.66])
              for (const v of [-0.38, 0.38])
                put(SMALL, p[0] + r.nx * v, p[1] + y, p[2] + r.nz * v, r.tx, r.tz, 0.72, 0.025, 0.02, ZINC)
          }
      }
      const L = h.runs.filter((r) => r.l > 9 && r.E - r.gb > 3.4).sort((a, b) => b.l - a.l),
        free = (r, s, w) =>
          !r.sg.some(
            (g) =>
              (g.of && s > g.s - w && s < g.s + g.l + w) ||
              (g.d >= 0 && Math.abs(g.s + g.d - s) < w + 1) ||
              (g.g && g.g[1] > 0 && Math.abs(g.s + g.g[0] - s) < w + g.g[1] / 2 + 0.4)
          ),
        Pt = (r, s, d) => [r.a[0] + r.tx * s + r.nx * d, r.a[1] + r.tz * s + r.nz * d]
      const r = L[1] || L[0]
      if (r) {
        const s = Q(9) < 0.5 ? 1.3 : r.l - 1.3,
          y1 = gy + r.E,
          p = Pt(r, s, 0.22),
          g = G(...p)
        if (free(r, s, 0.6) && !r.gable) {
          for (const e of [-0.24, 0.24])
            put(BIG, p[0] + r.tx * e, g + 0.4, p[1] + r.tz * e, r.tx, r.tz, 0.05, y1 - g + 0.7, 0.05, ZINC)
          for (let y = g + 0.6; y < y1; y += 0.3) put(SMALL, p[0], y, p[1], r.tx, r.tz, 0.46, 0.03, 0.03, ZINC)
          for (let y = g + 2.5; y < y1 + 1; y += 0.95) {
            const o = Pt(r, s, 0.92)
            put(SMALL, o[0], y, o[1], r.tx, r.tz, 0.68, 0.05, 0.02, ZINC)
            for (const e of [-0.34, 0.34]) {
              const m = Pt(r, s + e, 0.57)
              put(SMALL, m[0], y, m[1], r.nx, r.nz, 0.7, 0.05, 0.02, ZINC)
            }
          }
          if (y1 - g > 3)
            for (const e of [-0.34, 0, 0.34]) {
              const m = Pt(r, s + e, e ? 0.75 : 0.92)
              put(SMALL, m[0], g + 2.5, m[1], r.tx, r.tz, 0.03, y1 - g - 1.6, 0.03, ZINC)
            }
        }
      }
      for (const [i, r] of L.entries()) {
        if (i > 5) break
        const n = Math.min(4, (r.l / 16) | 0)
        for (let j = 0; j <= n; j++) {
          const e = h1(seed * 0.7 + i * 5.3 + j * 11.9),
            s = r.l * ((j + 0.3 + 0.4 * h1(e * 57)) / (n + 1))
          if (s < 1.5 || s > r.l - 1.5 || !free(r, s, 0.9)) continue
          const p = Pt(r, s, 0.35),
            g = G(...p),
            y1 = gy + r.E
          if (Math.abs(g - gy - r.gb) > 0.7) continue
          if (e < 0.14 && kind === 9 && y1 - g > 4.5) {
            put(BIG, p[0], g + 2.4, p[1], r.tx, r.tz, 0.6, y1 - g - 1.4, 0.6, [0.42, 0.43, 0.43])
            put(BIG, p[0], y1 + 1.05, p[1], r.tx, r.tz, 0.85, 0.12, 0.85, ZINC)
          } // duct
          else if (e < 0.4) {
            const hy = 1.1,
              m = Pt(r, s, 0.45)
            for (let u = 0; u < (e < 0.25 ? 2 : 1); u++) {
              const c = [m[0] + r.tx * u * 1.25, m[1] + r.tz * u * 1.25]
              put(BIG, c[0], g - 0.05, c[1], r.tx, r.tz, 1.05, hy, 0.5, [0.5, 0.5, 0.48], 0)
              put(
                SMALL,
                c[0] + r.nx * 0.255,
                g + 0.2,
                c[1] + r.nz * 0.255,
                r.tx,
                r.tz,
                0.72,
                0.72,
                0.02,
                [0.05, 0.052, 0.055]
              )
            }
          } // cooling
          else if (e < 0.62)
            put(
              SMALL,
              p[0] - r.nx * 0.2,
              g + Math.min(4.2, r.E - r.gb - 0.6),
              p[1] - r.nz * 0.2,
              r.tx,
              r.tz,
              0.34,
              0.2,
              0.3,
              LAMP,
              4
            )
        }
      }
    }
    // ---- terraces: wood before the door to the garden, with a rail when it stands high, under a light roof on some; a floor of slabs where chairs stand already
    if (small && kind < 2 && (yr > 1930 || Q(10) < 0.5))
      for (const r of h.runs) {
        const g = r.sg.find((e) => e.bt?.includes(6))
        if (!g) continue
        const i = g.bt.indexOf(6),
          s0 = g.s + ((i + 0.5) * g.l) / g.nb,
          wd = Math.min(r.l - 0.3, 3.4 + 2.8 * Q(11)),
          dp = 2.5 + 1.3 * Q(12),
          s = Math.min(r.l - wd / 2 - 0.1, Math.max(wd / 2 + 0.1, s0)),
          P_ = (a, d) => [r.a[0] + r.tx * a + r.nx * d, r.a[1] + r.tz * a + r.nz * d],
          cs = [P_(s - wd / 2, dp), P_(s + wd / 2, dp)],
          c = P_(s, dp / 2 + 0.02),
          fl = gy + r.gh - 0.1,
          gs = [...cs, P_(s, 0.3), c].map((p) => G(...p)),
          lo = Math.min(...gs),
          hi = Math.max(...gs)
        if (cs.some((p) => inside(...p)) || inside(...P_(s, dp + 0.4)) || hi > fl + 0.25 || fl - lo > 1.7) break
        const busy = (opt.spots || []).some(([x, z, , , w5]) => {
            if (w5) return false
            const u = (x - ox - c[0]) * r.tx + (z - oz - c[1]) * r.tz,
              v = (x - ox - c[0]) * r.nx + (z - oz - c[1]) * r.nz
            return Math.abs(u) < wd / 2 + 0.5 && Math.abs(v) < dp / 2 + 0.5
          }),
          DK = [
            [112, 88, 64],
            [128, 122, 112],
            [94, 74, 58],
            [120, 110, 96]
          ][seed & 3]
        if (busy) {
          if (hi - lo < 0.35)
            solid(c[0], c[1], r.tx, r.tz, wd, dp, lo - 0.3, hi + 0.05, 5, [132, 129, 122], [128, 125, 119])
          break
        }
        const top_ = fl - hi > 0.35 ? fl : Math.max(hi + 0.12, Math.min(fl, hi + 0.2)),
          high = top_ - lo > 0.55,
          pc = era === 5 ? (Q(13) < 0.5 ? DARK : fr) : Q(13) < 0.4 ? fr : ln3(DK, 0.8)
        solid(c[0], c[1], r.tx, r.tz, wd, dp, lo - 0.3, top_, 4, DK, DK, 4)
        const pad = [
          Math.round(top_ * 100) / 100,
          ...[P_(s - wd / 2, 0), P_(s + wd / 2, 0), cs[1], cs[0]].flatMap((p) => [
            Math.round((p[0] + ox) * 100) / 100,
            Math.round((p[1] + oz) * 100) / 100
          ])
        ]
        pads.push(pad)
        if (high) {
          coll.push(pad)
          for (const [a, b, n] of [
            [P_(s - wd / 2 + 0.04, 0.1), P_(s - wd / 2 + 0.04, dp - 0.04), 2],
            [P_(s - wd / 2 + 0.04, dp - 0.04), P_(s + wd / 2 - 1.1, dp - 0.04), 3]
          ]) {
            beam(BIG, [a[0], top_ + 0.92, a[1]], [b[0], top_ + 0.92, b[1]], 0.05, 0.1, pc)
            beam(SMALL, [a[0], top_ + 0.12, a[1]], [b[0], top_ + 0.12, b[1]], 0.05, 0.04, pc)
            const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
              m = Math.round(l / 0.13)
            for (let j = 1; j < m; j++)
              put(
                SMALL,
                a[0] + ((b[0] - a[0]) * j) / m,
                top_ + 0.12,
                a[1] + ((b[1] - a[1]) * j) / m,
                r.tx,
                r.tz,
                0.035,
                0.8,
                0.035,
                pc
              )
            for (let j = 0; j <= n; j++)
              put(
                BIG,
                a[0] + ((b[0] - a[0]) * j) / n,
                top_,
                a[1] + ((b[1] - a[1]) * j) / n,
                r.tx,
                r.tz,
                0.09,
                0.95,
                0.09,
                pc
              )
          }
          const nst = Math.max(1, Math.ceil((top_ - lo) / 0.19) - 1)
          for (let j = 1; j <= nst; j++) {
            const p = P_(s + wd / 2 - 0.6, dp + j * 0.28 - 0.14),
              y = top_ - (j * (top_ - lo)) / (nst + 1)
            put(BIG, p[0], lo - 0.2, p[1], r.tx, r.tz, 1.0, y - lo + 0.2, 0.28, ln3(DK, 0.75))
          }
        }
        if (Q(14) < 0.4) {
          const e = Q(15) < 0.5 ? -1 : 1,
            m = P_(s + e * (wd / 2 - 0.05), dp * 0.5)
          if (!high)
            solid(m[0], m[1], r.nx, r.nz, dp - 0.1, 0.06, top_, top_ + 1.75, 4, era === 5 ? h.rgb(38) : h.rgb(26))
        } // boards against the wind and the neighbours
        if (Q(16) < 0.42 && r.E > r.gh + 2.35) {
          const y1 = Math.min(gy + r.E - 0.45, fl + 2.65),
            y0 = y1 - 0.09 * dp,
            k = Math.hypot(dp + 0.2, y1 - y0),
            a = P_(s, (dp + 0.2) / 2)
          plate(
            BIG,
            [a[0], (y0 + y1) / 2, a[1]],
            [r.tx, 0, r.tz],
            wd,
            [(-r.nx * (dp + 0.2)) / k, (y1 - y0) / k, (-r.nz * (dp + 0.2)) / k],
            k,
            0.04,
            Q(17) < 0.6 ? [0.3, 0.33, 0.34] : ln3(RO, 0.6),
            Q(17) < 0.6 ? 2 : 3
          )
          const n = wd > 4 ? 3 : 2
          for (let j = 0; j < n; j++) {
            const p = P_(s + (j / (n - 1) - 0.5) * (wd - 0.12), dp - 0.06)
            put(BIG, p[0], top_, p[1], r.tx, r.tz, 0.1, y0 - top_ - 0.05, 0.1, pc)
          }
          const b = P_(s, dp - 0.06)
          put(BIG, b[0], y0 - 0.12, b[1], r.tx, r.tz, wd, 0.14, 0.06, pc)
        } // light roof on posts
        break
      }
  }
  let vo = VO,
    to = TO,
    oo = OO
  const ground = opt.height
  for (let h = 0; h < nh; h++) {
    const o = HO + h * 48,
      B = (k) => dv.getUint8(o + k),
      n = u16(o + 4),
      m = u16(o + 6),
      nop = B(8),
      mt = B(10),
      rst = B(11),
      gy = u16(o + 12) / 100 + 40,
      yb = u16(o + 14) / 100 + 40,
      nf = B(16),
      re = B(17),
      fl0 = u16(o + 18),
      use = B(43),
      seed = B(41),
      hung = yb > gy - 0.01, // a bridge between two houses: its foot hangs over the street, so the ground is nothing to it
      rgb = (k) => [B(k), B(k + 1), B(k + 2)],
      C0 = rgb(26),
      RC = [...rgb(35), 253]
    opt.height = hung ? null : ground
    const X = new Float64Array(n),
      Y = new Float64Array(n),
      Z = new Float64Array(n),
      K = new Array(n)
    for (let i = 0; i < n; i++, vo += 6) {
      X[i] = i16(vo) / 100
      Z[i] = i16(vo + 2) / 100
      Y[i] = u16(vo + 4) / 100 + 40
      K[i] = i16(vo) * 65536 + i16(vo + 2)
    } // key of a place: whole centimetres
    {
      let a = 0,
        b = 0
      for (let i = 0; i < n; i++) {
        a += X[i] / n
        b += Z[i] / n
      }
      if (gone(a + ox, b + oz) || INSIDE.includes(u32(o))) {
        to += m * 6
        oo += nop * 8
        continue
      }
    } // a landmark stands here (landmarks.js)
    if (GONE.some(([x, z, r]) => Math.hypot(X[0] + ox - x, Z[0] + oz - z) < r)) {
      to += m * 6
      oo += nop * 8
      continue
    }
    const st = [0, 1, 4, 6, 2][mt],
      blank = [80, 75, 5, seed],
      small = use & 4,
      ovh = use & 4 ? 0.45 : use & 64 ? 0.3 : (B(9) < 3 || B(9) === 5) && B(45) < 208 ? 0.32 : 0
    // roof: planes as triangles; every edge that has no partner is an outside wall, a pair at two heights a step
    const E = new Map(),
      S = [],
      TV = []
    let top = 0,
      lim_ = 0.1
    {
      let A = 0,
        B_ = 0
      for (let t = 0, o_ = to; t < m; t++, o_ += 6) {
        const [a, b, c] = [u16(o_), u16(o_ + 2), u16(o_ + 4)],
          n = nrm([X[a], Y[a], Z[a]], [X[b], Y[b], Z[b]], [X[c], Y[c], Z[c]]),
          w = Math.abs((X[b] - X[a]) * (Z[c] - Z[a]) - (X[c] - X[a]) * (Z[b] - Z[a]))
        A += w
        if (Math.hypot(n[0], n[2]) <= 0.1 * Math.max(Math.abs(n[1]), 1e-6)) B_ += w
      }
      if (B_ > 0.6 * A) lim_ = 0.2
    }
    for (let t = 0; t < m; t++, to += 6) {
      const v = [u16(to), u16(to + 2), u16(to + 4)],
        p = v.map((k) => [X[k], Y[k], Z[k]]),
        q = nrm(...p),
        sl = Math.hypot(q[0], q[2]) / Math.max(q[1], 1e-6)
      const flat = sl <= lim_
      TV.push(v)
      S.push([
        -q[0] / q[1],
        -q[2] / q[1],
        p[0][1] + (q[0] * p[0][0] + q[2] * p[0][2]) / q[1],
        flat ? Math.min(sl, 0.099) : sl
      ])
      push(
        p,
        flat && lim_ > 0.1 ? [q[0] * 0.35, q[1], q[2] * 0.35] : q,
        p.map((e) => [e[0] + ox, e[2] + oz]),
        [0, 0, flat ? 21 : rst === 21 ? 20 : rst, seed],
        flat && rst !== 21 ? [...RC.slice(0, 3).map((c) => (c * 0.5 + 45) | 0), 253] : RC,
        [0, 1, 2]
      )
      stat.roofTris++
      for (let k = 0; k < 3; k++) {
        const a = v[k],
          b = v[(k + 1) % 3]
        top = Math.max(top, Y[a])
        E.set(K[a] + '|' + K[b], [t, a, b])
      }
    }
    const SOF = [...rgb(32).map((v) => Math.round(v * 0.86 + 14)), 0],
      outer = new Map(),
      next = new Map(),
      steps = []
    for (const [k, e] of E) {
      const r = E.get(K[e[2]] + '|' + K[e[1]])
      if (!r) {
        outer.set(k, e)
        const s = K[e[1]]
        next.has(s) ? next.get(s).push(k) : next.set(s, [k])
      } else {
        const a = Y[e[1]] - Y[r[2]],
          b = Y[e[2]] - Y[r[1]]
        if (Math.max(a, b) >= 0.2 && Math.min(a, b) >= -0.01) steps.push([e, Y[r[2]], Y[r[1]]])
      }
    }
    const HS = {
      o,
      nf,
      mt,
      gy,
      yb,
      use,
      seed,
      rgb,
      clad: B(46),
      year: B(45) ? 1800 + B(45) : 0,
      kind: B(9),
      rst,
      re,
      nchim: B(44),
      bal: B(42),
      win: B(20),
      pn: B(25),
      runs: [],
      eaves: [],
      balc: [],
      doors: [],
      S,
      E,
      X,
      Y,
      Z,
      K,
      outer,
      top,
      area_: 0,
      yLow: 1e9
    }
    for (const [, e] of outer) HS.yLow = Math.min(HS.yLow, Y[e[1]])
    for (const v of TV)
      HS.area_ += Math.abs((X[v[1]] - X[v[0]]) * (Z[v[2]] - Z[v[0]]) - (X[v[2]] - X[v[0]]) * (Z[v[1]] - Z[v[0]])) / 2
    const op = []
    for (let k = 0; k < nop; k++, oo += 8)
      op.push([
        i16(oo) / 100,
        i16(oo + 2) / 100,
        dv.getUint8(oo + 4),
        dv.getUint8(oo + 5) / 10,
        dv.getUint8(oo + 6) / 10,
        dv.getUint8(oo + 7)
      ])
    HS.op = op
    const port = (HS.port =
        B(9) === 10 &&
        nf <= 1 &&
        HS.area_ > 14 &&
        HS.area_ < 80 &&
        !opt.paint &&
        op.some((q) => q[2] === 4) &&
        h1((u32(o) % 997) * 0.37) < 0.36),
      clad = B(46),
      split = clad < 8 ? 0 : B(47)
    let gar = [0, 0, 0, 0],
      dl = 0,
      ends = [0, 0] /* the ground at both ends of the wall: no window opens into it */,
      wv = [B(21) / 20, B(22) / 50]
    let HL = false
    const HF = (L) =>
        (HL ? L > 2 : L > 6) && B(9) > 5 && B(9) !== 10
          ? 524288 | (HL ? 1048576 : 0) | (B(9) === 9 || B(9) === 6 ? 128 : 0)
          : 0,
      row = (L, E_, gh, n_, fh, ch, b0, gb, blank_, door, fl, nb, w, flags) => {
        const r = F.length / 60
        if (blank_) {
          blank_ = 0
          n_ = 0
          fh = 99
          fl = (fl & (64 | 16)) | HF(L)
          w = 0.6
        } else if (B(9) === 9) fl |= 524288
        else if (HS.sty?.panel) fl |= 262144 // no windows, but drawn by house_: cladding, garage door
        F.push(
          L,
          gy,
          E_,
          gh,
          n_,
          fh,
          ch,
          b0,
          -1,
          0,
          1,
          0,
          ...pl3,
          ...pl4,
          -1,
          0,
          1,
          0,
          lin(C0[0]),
          lin(C0[1]),
          lin(C0[2]),
          (seed + 0.5) / 256,
          blank_,
          mt,
          door,
          flags,
          -1,
          ...ends,
          0,
          clad || 64,
          !clad ? 0 : split === 255 ? E_ : split / 10,
          r24(o + 38),
          use & 128 ? 0.12 : 0,
          ...gar,
          gb,
          dl,
          0,
          0,
          70,
          4,
          0,
          0,
          1 + fl,
          nb,
          r24(o + 29),
          r24(o + 32),
          w,
          ...wv,
          B(25) + 8 * re
        )
        return r
      }
    const quad = (r, a, b, y0, y1, ta, tb, s0, s1, E_, sf) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (l < 0.02 || Math.max(ta - y0, tb - y1) < 0.02) return
      const nx = Math.round((-(b[1] - a[1]) / l) * 127),
        nz = Math.round(((b[0] - a[0]) / l) * 127),
        sl = sf ?? Math.abs(ta - tb) >= 0.35
      let t = Math.min(ta, tb) - gy
      if (!sl && Math.abs(t - E_) < 0.45) t = E_
      const t0 = sl ? 1000 + ta - gy : t,
        t1 = sl ? 1000 + tb - gy : t,
        v = V.length / 7
      V.push(
        a[0],
        y0,
        a[1],
        0,
        s0,
        t0,
        r,
        b[0],
        y1,
        b[1],
        0,
        s1,
        t1,
        r,
        b[0],
        tb,
        b[1],
        0,
        s1,
        t1,
        r,
        a[0],
        ta,
        a[1],
        0,
        s0,
        t0,
        r
      )
      for (let i = 0; i < 4; i++) VN.push(nx, 0, nz, 0)
      VI.push(v, v + 1, v + 2, v, v + 2, v + 3)
      stat.quads++
    }
    const facade = (L, tops, b0, gb, step) => {
      // storeys and bays of one straight wall, as tools/acquire/facades/walls_out.py lays them out
      const fa = tops
          .filter((q) => Math.abs(q[1] - q[2]) < 0.35)
          .map((q) => [Math.min(q[1], q[2]) - gy, q[0]])
          .sort((a, b) => a[0] - b[0]),
        sum = fa.reduce((s, q) => s + q[1], 0)
      let E_ = Math.min(...tops.map((q) => Math.min(q[1], q[2]))) - gy
      if (sum > 0.35 * L) {
        let t = 0
        E_ = fa.at(-1)[0]
        for (const [y, l] of fa) {
          t += l
          if (t >= 0.55 * sum) {
            E_ = y
            break
          }
        }
      }
      E_ = Math.max(E_, b0 + 0.3)
      const free = E_ - b0
      let bl = L < 1.3 || free < 2.1 || (step && free < 2.5) || use & 32 ? 1 : 0,
        fl = fl0,
        gable = !step && tops.some((q) => Math.abs(q[1] - q[2]) >= 0.35)
      let gh = b0 + (step ? 0.05 : E_ > 6 && mt !== 2 && use & 1 ? 0.95 : mt === 2 ? 0.5 : 0.35),
        ch = fl & 4 ? 0.75 : 0.42,
        room = E_ - gh - ch
      if (room < 1.9) {
        ch = 0.12
        gh = b0 + 0.2
        room = E_ - gh - ch
      }
      const want = B(24) / 50
      let k = room > 1.9 ? Math.max(1, Math.round(room / want)) : 0
      if (!step && nf && room / nf > 2.4 && room / nf < want * 1.5) k = nf
      while (k > 1 && room / k < 2.45) k--
      const fh = k ? room / k : Math.max(room, 0.5)
      if (!k) bl = 1
      const bay = B(23) / 20
      let nb = L > 2 ? Math.max(1, Math.round(L / bay)) : 1,
        w = B(25) === 6 ? L / nb : Math.min(B(20) / 20, L / nb - 0.55)
      if (w < 0.55) bl = 1
      if (gable && B(25) !== 6 && (nb > 3 || B(9) > 5 || B(9) === 3 || B(9) === 4)) fl |= 512
      if (L < 7) fl &= ~2
      if (E_ < 5) fl &= ~(2 | 4 | 256)
      return { E_, gh, ch, k, fh, bl, nb, w, fl }
    }
    // loops -> straight runs
    let up0 = 0,
      need = 0
    if (opt.height) {
      for (const [, a, b] of outer.values()) {
        const dx = X[b] - X[a],
          dz = Z[b] - Z[a],
          l = Math.hypot(dx, dz)
        if (l > 2.5)
          up0 = Math.max(
            up0,
            opt.height(ox + (X[a] + X[b]) / 2 - (dz / l) * 1.5, oz + (Z[a] + Z[b]) / 2 + (dx / l) * 1.5) - gy
          )
      }
      need = up0
      up0 = Math.max(0, Math.min(up0, 1.6, HS.yLow - gy - Math.max(nf, 1) * 2.5 - 0.75))
    }
    const seen = new Set(),
      dir = (e) => {
        const dx = X[e[2]] - X[e[1]],
          dz = Z[e[2]] - Z[e[1]],
          l = Math.hypot(dx, dz) || 1
        return [dx / l, dz / l]
      }
    for (const k0 of outer.keys()) {
      if (seen.has(k0)) continue
      let L = [],
        c = k0
      while (c && !seen.has(c)) {
        seen.add(c)
        const e = outer.get(c)
        L.push(e)
        const go = (next.get(K[e[2]]) || []).filter((q) => !seen.has(q))
        if (go.length > 1) {
          const d = dir(e),
            an = (q) => {
              const g = dir(outer.get(q))
              return Math.atan2(d[0] * g[1] - d[1] * g[0], d[0] * g[0] + d[1] * g[1])
            }
          go.sort((p, q) => PINCH * (an(p) - an(q)))
        }
        c = go[0]
      }
      if (Math.abs(L.reduce((s, e) => s + X[e[1]] * Z[e[2]] - X[e[2]] * Z[e[1]], 0)) < 1) continue // a slit between two planes that do not quite meet: no wall
      let dr = L.map(dir)
      const ne = L.length,
        closed = K[L[0][1]] === K[L[ne - 1][2]],
        turn = (i, j) => dr[i][0] * dr[j][0] + dr[i][1] * dr[j][1] < 0.9986
      if (closed) {
        let s = 0
        while (s < ne && !turn(s, (s + ne - 1) % ne)) s++
        if (s === ne) s = 0
        L = L.slice(s).concat(L.slice(0, s))
        dr = dr.slice(s).concat(dr.slice(0, s))
      }
      let area = 0
      const ring = []
      for (let i = 0; i < ne;) {
        let j = i + 1
        while (j < ne && !turn(j, i) && Math.abs(Y[L[j][1]] - Y[L[j - 1][2]]) < 2.2) j++
        const run = L.slice(i, j),
          ln = run.map((e) => Math.hypot(X[e[2]] - X[e[1]], Z[e[2]] - Z[e[1]])),
          l = ln.reduce((a, b) => a + b, 0),
          a = [X[run[0][1]], Z[run[0][1]]],
          b = [X[run.at(-1)[2]], Z[run.at(-1)[2]]],
          tx = dr[i][0],
          tz = dr[i][1],
          nx = -tz,
          nz = tx
        ring.push(a)
        area += a[0] * b[1] - b[0] * a[1]
        const ph = use & 8 && S[run[0][0]][3] < 0.1 ? 0.4 : 0,
          tops = run.map((e, q) => [ln[q], Y[e[1]] + ph, Y[e[2]] + ph]),
          gb = opt.height ? opt.height(ox + (a[0] + b[0]) / 2 + nx * 1.5, oz + (a[1] + b[1]) / 2 + nz * 1.5) - gy : 0,
          f = facade(l, tops, up0, gb, false),
          // the ground before one place of the wall: a door stands on it, not on that of the middle
          foot = (s, d = 0.9) =>
            opt.height ? opt.height(ox + a[0] + tx * s + nx * d, oz + a[1] + tz * s + nz * d) - gy : 0,
          sole = (s, h) => Math.min(foot(s), Math.max(gb, f.E_ - h - 0.25))
        if (B(9) < 6 && need > up0 + 0.5 && f.k) {
          const lo = f.E_ - f.ch - gb
          if (lo > 1.95) {
            const hi_ = f.E_ - f.ch - up0 - 0.3,
              nf_ = hi_ > Math.max(nf, 1) * 3.7 ? Math.round(hi_ / 2.95) : Math.max(nf, 1),
              q = Math.max(2.45, Math.min(2.95, hi_ / nf_)),
              k = Math.max(1, Math.min(nf_, Math.floor((lo - 0.05) / q)))
            f.k = k
            f.gh = Math.max(f.E_ - f.ch - k * q, gb + 0.05)
            f.fh = (f.E_ - f.ch - f.gh) / k
          }
        }
        let door = -1
        const ol = []
        gar = [0, 0, 0, 0]
        for (const q of op) {
          const s = (q[0] - a[0]) * tx + (q[1] - a[1]) * tz,
            d = (q[0] - a[0]) * nx + (q[1] - a[1]) * nz
          if (s > 0.6 && s < l - 0.6 && Math.abs(d) < 0.6) {
            if (q[2] < 4 && door < 0) door = s
            ol.push([s, q[2], null])
            if (q[2] === 4 || q[2] === 5)
              gar = ol.at(-1)[2] = [
                s,
                q[3],
                q[4] + (q[2] === 5 ? 10 : 0),
                [r24(o + 38), r24(o + 32), r24(o + 26), 0x2e2b2a][q[5] & 3]
              ]
            const g_ = sole(s, q[4]),
              dr_ = [a[0] + tx * s, gy + g_, a[1] + tz * s, Math.atan2(nx, nz), ...q.slice(2)]
            doors.push(dr_)
            HS.doors.push({ d: dr_, s, l, nx, nz, tx, tz, E: f.E_, gb: g_, gh: f.gh, a, b })
          }
        }
        const shop_ = B(9) === 6 && HS.area_ > 700,
          far_ = shop_ ? nx * style(HS).f[0] + nz * style(HS).f[1] : -1
        if (
          (B(9) === 9 || (shop_ && far_ < 0.4)) &&
          l > 15 &&
          !ol.length &&
          HS.area_ > 350 &&
          Math.abs(gb) < 0.8 &&
          f.E_ - gb > 3.7 &&
          h1(seed * 0.93 + i * 3.7) < (l > 60 ? 1 : l > 32 ? 0.88 : shop_ && far_ < -0.6 ? 0.8 : 0.55)
        ) {
          const hh = Math.min(4.2, Math.floor((f.E_ - gb - 0.6) * 5) / 5),
            wd = hh > 3.3 ? 3.6 : 3,
            e_ = h1(seed * 1.7 + i),
            grp = l > 26 && (shop_ || HS.area_ > 2200),
            n = grp
              ? shop_
                ? 2 + ((e_ * 2.99) | 0)
                : Math.min(9, 2 + Math.floor((l / 22) * (0.6 + 0.8 * e_)))
              : Math.min(4, Math.floor(l / (10 + 9 * e_))),
            st_ = grp ? 4.7 : l / n,
            s0_ = grp ? ((e_ * 7.3) % 1) * Math.max(0, l - 30 - n * st_) + 9 : 0,
            col = [r24(o + 38), r24(o + 32), r24(o + 26), 0x2e2b2a][seed & 3]
          for (let e = 0; e < n; e++) {
            const s = Math.round((s0_ + (e + 0.5) * st_) * 10) / 10,
              x_ = a[0] + tx * s,
              z_ = a[1] + tz * s
            if (s > l - 3 || (opt.height && Math.abs(opt.height(ox + x_ + nx * 6, oz + z_ + nz * 6) - gy - gb) > 0.7))
              continue
            ol.push([s, 4, [s, wd, hh, col]])
            HS.doors.push({
              d: [x_, gy + gb, z_, Math.atan2(nx, nz), 4, wd, hh, 0],
              s,
              l,
              nx,
              nz,
              tx,
              tz,
              E: f.E_,
              gb,
              gh: f.gh,
              a,
              b,
              made: grp ? 2 : 1
            })
          }
        }
        const open = port && gar[1] > 0 && gar[2] < 10
        wv = [B(21) / 20, B(22) / 50]
        if (f.k && wv[0] + wv[1] > f.fh - 0.1) {
          wv[1] = Math.max(Math.min(wv[1], 0.6), f.fh - 0.1 - wv[0])
          wv[0] = Math.max(0.5, Math.min(wv[0], f.fh - 0.1 - wv[1]))
        }
        const up_ = (gb) => {
          const u =
            (B(9) < 2 || B(9) === 5) && !f.bl && (HS.year < 1988 || f.gh - gb > 0.75) && f.E_ - f.gh > 2.35
              ? Math.max(0, Math.min(1.36, Math.round((f.gh - gb - 0.04) / 0.17) * 0.17))
              : 0
          return u > 0.3 ? u : 0
        }
        HS.doors.forEach((d) => {
          if (d.a === a) d.up = up_(d.gb)
        })
        const sg = []
        {
          ol.sort((p, q) => p[0] - q[0])
          let c = { s: 0, d: -1, g: null }
          const end = (e) => {
            c.l = e - c.s
            sg.push(c)
            c = { s: e, d: -1, g: null }
          }
          let last = null
          for (const o of ol) {
            if (last && (o[1] < 4 ? c.d >= 0 : c.g)) {
              if (o[0] - last[0] < 1.9) continue
              end((o[0] + last[0]) / 2)
            }
            if (o[1] < 4) c.d = o[0]
            else c.g = o[2]
            last = o
          }
          end(l)
          office(HS, sg, f, l, gb, { nx, nz }, i)
          for (const g of sg) {
            const gd = g.d >= 0 ? sole(g.d, 2.1) : g.g ? sole(g.g[0], g.g[2] % 10) : gb
            ends = [foot(g.s + Math.min(0.4, g.l / 2), 0.3), foot(g.s + g.l - Math.min(0.4, g.l / 2), 0.3)]
            if (g.d >= 0) g.d -= g.s
            if (g.g) g.g[0] -= g.s
            const pn = B(25),
              bay = B(23) / 20,
              W0 = B(20) / 20,
              ww = (n) => (pn === 6 ? g.l / n : Math.min(W0, g.l / n - 0.55))
            let nb = sg.length > 1 ? (g.l > 2 ? Math.max(1, Math.round(g.l / bay)) : 1) : f.nb
            if (g.d >= 0 && pn !== 6 && !f.bl && !(f.fl & 2)) {
              const seen_ = (n) => {
                let k = 0
                const w = ww(n)
                if (w < 0.7) return -1
                for (let i = 0; i < n; i++) if (Math.abs(((i + 0.5) * g.l) / n - g.d) >= w / 2 + 0.95) k++
                return k
              }
              let m = seen_(nb)
              for (const n of [nb + 1, nb - 1])
                if (n > 0 && g.l / n > 1.9 && seen_(n) > m) {
                  m = seen_(n)
                  nb = n
                }
            } // the number of bays that leaves most windows beside the door
            if (g.of) {
              const wo = wv,
                n = Math.max(2, Math.round(g.l / 3))
              wv = [0.95, 1.45]
              gar = [0, 0, 0, 0]
              dl = 0
              g.nb = n
              g.w = 2
              g.r = opt.paint
                ? 0
                : row(
                    g.l,
                    f.E_,
                    gb + 0.35,
                    g.of,
                    3.3,
                    f.E_ - gb - 0.35 - g.of * 3.3,
                    0,
                    gb,
                    0,
                    -1,
                    f.fl & (64 | 16),
                    n,
                    2,
                    (use & 2) | (use & 1 ? 4 : 0)
                  )
              wv = wo
              continue
            }
            HL = sg.length > 1 && l > 9
            const w = ww(nb),
              bl = f.bl || w < 0.55 ? 1 : 0
            gar = open || !g.g ? [0, 0, 0, 0] : g.g
            g.nb = nb
            g.w = bl ? 0 : w
            plan(HS, g, { nx, nz, hi: f.gh - gb }, nb, bl ? 0 : f.k, w, pn === 6)
            if (g.bt && !(f.fl & 2 && g.d < 0 && g.bt.length > 9)) f.fl &= ~2
            dl = g.d >= 0 ? up_(gd) : 0
            g.r = opt.paint
              ? 0
              : row(g.l, f.E_, f.gh, f.k, f.fh, f.ch, 0, gd, bl, g.d, f.fl, nb, w, (use & 2) | (use & 1 ? 4 : 0))
          }
          HL = false
          pl3 = [0, 0, 0, 0]
          pl4 = [0, 0, 0, 0]
        }
        stat.runs++
        HS.runs.push({
          sg,
          open,
          loop: L,
          a,
          b,
          l,
          tx,
          tz,
          nx,
          nz,
          E: f.E_,
          gb,
          gh: f.gh,
          fh: f.fh,
          k: f.bl ? 0 : f.k,
          nb: f.nb,
          fl: f.fl,
          door,
          gar: ol.some((q) => q[1] > 3) ? 1 : 0,
          ti: run[0][0],
          gable: tops.some((q) => Math.abs(q[1] - q[2]) >= 0.35)
        })
        let s = 0,
          pc = null
        const flush = () => {
          if (!pc) return
          const [e0, e1, s0, s1, y0, y1] = pc,
            A = [X[e0], Z[e0]],
            Q = [X[e1], Z[e1]]
          if (opt.paint)
            wall(
              A,
              Q,
              yb,
              yb,
              y0,
              y1,
              (s0 / l) * f.nb,
              (s1 / l) * f.nb,
              f.fh,
              gy + f.gh,
              [Math.round(Math.min(6.3, l / f.nb) * 40), Math.min(255, Math.round(f.fh * 25)), st, seed],
              [...C0, f.bl ? 0 : f.k]
            )
          else {
            const y2 = open ? Math.min(y0, y1, gy + f.E_) - 0.26 : yb
            {
              const sl = Math.abs(y0 - y1) >= 0.35
              for (const g of sg) {
                const a0 = Math.max(s0, g.s),
                  a1 = Math.min(s1, g.s + g.l)
                if (a1 - a0 < 0.02) continue
                const u0 = (a0 - s0) / (s1 - s0),
                  u1 = (a1 - s0) / (s1 - s0),
                  at = (u) => [A[0] + (Q[0] - A[0]) * u, A[1] + (Q[1] - A[1]) * u]
                quad(
                  g.r,
                  at(u0),
                  at(u1),
                  y2,
                  y2,
                  y0 + (y1 - y0) * u0,
                  y0 + (y1 - y0) * u1,
                  a0 - g.s,
                  a1 - g.s,
                  f.E_,
                  sl
                )
              }
            }
            if (port)
              wall(
                [Q[0] - nx * 0.05, Q[1] - nz * 0.05],
                [A[0] - nx * 0.05, A[1] - nz * 0.05],
                y2,
                y2,
                y1,
                y0,
                0,
                (s1 - s0) / 2,
                3,
                gy - 6,
                [80, 75, 4, seed],
                [...C0.map((v) => (v * 0.9) | 0), 0]
              )
          }
          if (ph) wall(Q, A, y1 - ph, y0 - ph, y1, y0, 0, 0.02, 3, gy, blank, [...C0, 0])
          pc = null
        }
        run.forEach((e, q) => {
          const y0 = Y[e[1]] + ph,
            y1 = Y[e[2]] + ph,
            w = ln[q]
          if (
            pc &&
            w > 0.05 &&
            Math.abs((pc[5] - pc[4]) / (pc[3] - pc[2]) - (y1 - y0) / w) < 0.012 &&
            Math.abs(pc[5] - y0) < 0.03
          ) {
            pc[1] = e[2]
            pc[3] += w
            pc[5] = y1
          } else {
            flush()
            pc = [e[1], e[2], s, s + w, y0, y1]
          }
          s += w
        })
        flush()
        const bk = B(42) & 15
        if (bk && !f.bl && l > 9 && f.k > 2)
          for (const g of sg)
            for (let i2 = g.bt || sg.length > 1 ? 0 : 1; i2 < g.nb - (g.bt || sg.length > 1 ? 0 : 1); i2++)
              if (
                !(g.d >= 0 && Math.abs(((i2 + 0.5) * g.l) / g.nb - g.d) < 1.8) &&
                (g.bt ? g.bal?.has(i2) : i2 % bk === seed % bk) &&
                !(f.fl & 2 && (i2 + Math.floor(((seed + 0.5) / 256) * 5)) % 5 === 0)
              )
                for (let q = 1; q < f.k; q++) {
                  const d = g.s + ((i2 + 0.5) * g.l) / g.nb
                  HS.balc.push([
                    a[0] + tx * d,
                    gy + f.gh + q * f.fh,
                    a[1] + tz * d,
                    nx,
                    nz,
                    tx,
                    tz,
                    Math.min(g.l / g.nb - 0.25, 3.2),
                    q,
                    f.k,
                    f.fh,
                    gy + gb,
                    gy + f.E_,
                    i2
                  ])
                  balc.push([
                    a[0] + tx * d + ox,
                    gy + f.gh + q * f.fh,
                    a[1] + tz * d + oz,
                    Math.atan2(nx, nz),
                    Math.min(g.l / g.nb - 0.25, 3.2),
                    9 * (i2 + q) + 3 * (B(42) >> 4)
                  ])
                }
        i = j
      }
      if (ring.length < 3) {
        const e = L[ne - 1]
        ring.push([X[e[2]], Z[e[2]]])
      }
      if (port) {
        for (const q of HS.runs)
          if (q.loop === L && !q.open)
            coll.push([
              Math.round(top * 10) / 10,
              ...[
                q.a,
                q.b,
                [q.b[0] - q.nx * 0.16, q.b[1] - q.nz * 0.16],
                [q.a[0] - q.nx * 0.16, q.a[1] - q.nz * 0.16]
              ].flatMap((p) => [Math.round((p[0] + ox) * 100) / 100, Math.round((p[1] + oz) * 100) / 100])
            ])
      } else if (!(use & 16) && (area * SGN > 4 || ring.length < 4))
        coll.push([
          Math.round(top * 10) / 10,
          ...ring.flatMap((p) => [Math.round((p[0] + ox) * 100) / 100, Math.round((p[1] + oz) * 100) / 100])
        ])
      if (ovh)
        for (let i = 0; i < ne; i++) {
          const [t, a, b] = L[i],
            s = S[t]
          if (s[3] < 0.12 || s[3] > 1.7 || Math.hypot(X[b] - X[a], Z[b] - Z[a]) < 0.45) continue
          const out = [
              [a, dr[closed || i ? (i + ne - 1) % ne : i], dr[i]],
              [b, dr[i], dr[closed || i < ne - 1 ? (i + 1) % ne : i]]
            ].map(([v, p, q]) => {
              const x = -p[1] - q[1],
                z = p[0] + q[0],
                k = Math.max(0.55, 1 + p[0] * q[0] + p[1] * q[1])
              return [X[v] + (x / k) * ovh, Z[v] + (z / k) * ovh]
            }),
            y = (p) => s[0] * p[0] + s[1] * p[1] + s[2],
            T4 = [
              [X[a], Y[a], Z[a]],
              [X[b], Y[b], Z[b]],
              [out[1][0], y(out[1]), out[1][1]],
              [out[0][0], y(out[0]), out[0][1]]
            ],
            n = nrm(T4[0], T4[1], T4[2]),
            up = n[1] > 0
          if (Math.abs(n[1]) < 0.2) continue
          HS.eaves.push([T4[3], T4[2], dr[i], t, T4[0], T4[1]])
          push(
            T4,
            up ? n : n.map((v) => -v),
            T4.map((p) => [p[0] + ox, p[2] + oz]),
            [0, 0, rst === 21 ? 20 : rst, seed],
            RC,
            up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
          )
          const U = [[X[a], Y[a] - 0.32, Z[a]], [X[b], Y[b] - 0.32, Z[b]], T4[2], T4[3]],
            m2 = nrm(U[0], U[1], U[2]),
            dn = m2[1] < 0
          push(
            U,
            dn ? m2 : m2.map((v) => -v),
            U.map((p) => [p[0] + ox, p[2] + oz]),
            [0, 0, 5, seed],
            SOF,
            dn ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
          )
        }
    }
    gar = [0, 0, 0, 0]
    dl = 0
    wv = [B(21) / 20, B(22) / 50]
    for (const [e, z0, z1] of steps) {
      const a = [X[e[1]], Z[e[1]]],
        b = [X[e[2]], Z[e[2]]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (l < 0.05) continue
      const b0 = Math.max(z0, z1) - gy,
        f = facade(l, [[l, Y[e[1]], Y[e[2]]]], b0, b0, true)
      ends = [b0, b0]
      if (opt.paint)
        wall(
          a,
          b,
          z0,
          z1,
          Y[e[1]],
          Y[e[2]],
          0,
          f.nb,
          f.fh,
          gy + f.gh,
          [Math.round(Math.min(6.3, l / f.nb) * 40), Math.min(255, Math.round(f.fh * 25)), st, seed],
          [...C0, f.bl ? 0 : f.k]
        )
      else
        quad(
          row(l, f.E_, f.gh, f.k, f.fh, f.ch, b0, b0, f.bl, -1, f.fl & ~2, f.nb, f.w, use & 1 ? 4 : 0),
          a,
          b,
          z0,
          z1,
          Y[e[1]],
          Y[e[2]],
          0,
          l,
          f.E_
        )
      stat.runs++
    }
    if (port || hung)
      for (const v of TV) {
        const p = v.map((k) => [X[k], port ? Y[k] - 0.14 : yb, Z[k]]),
          q = nrm(...p)
        push(
          p,
          q.map((e) => -e),
          p.map((e) => [e[0] + ox, e[2] + oz]),
          [0, 0, 5, seed],
          SOF,
          [0, 2, 1]
        )
      }
    if (hung) continue
    parts(HS, TV)
    more(HS, TV)
    for (const D of HS.doors) {
      const [x, , z, , k] = D.d
      if (k > 3 || HS.kind === 10 || HS.kind === 11) continue
      const q = h1(seed * 9.1 + x * 0.7),
        big = HS.kind === 6 && HS.area_ > 300 && D.l > 8 // light on the ground before a door: [x, z, colour 0 warm 1 white, strength, reach]
      if (big)
        for (const s of [-2.2, 0, 2.2])
          glow.push([ox + x + D.tx * s + D.nx * 1.7, oz + z + D.tz * s + D.nz * 1.7, 1, 0.34, 2.7])
      else if (HS.kind > 2 && HS.kind !== 5)
        glow.push([ox + x + D.nx * 1.2, oz + z + D.nz * 1.2, q > 0.5 ? 1 : 0, 0.3, 2.3])
      else if (q < 0.6) glow.push([ox + x + D.tx * 0.7 + D.nx, oz + z + D.tz * 0.7 + D.nz, 0, 0.2, 1.9])
    }
  }
  const nq = P.length / 3,
    bx = (q) => ({ M: new Float32Array(q.M), C: new Float32Array(q.C), T: new Uint8Array(q.T), n: q.T.length }),
    ix = (a, n) => (n > 65535 ? new Uint32Array(a) : new Uint16Array(a))
  return {
    ti,
    tj,
    ox,
    oz,
    P: new Float32Array(P),
    T: new Float32Array(T),
    N: new Int8Array(N),
    D: new Uint8Array(D),
    C: new Uint8Array(C),
    I: ix(I, nq),
    V: new Float32Array(V),
    VN: new Int8Array(VN),
    VI: ix(VI, V.length / 7),
    F: new Float32Array(F),
    coll,
    pads,
    stay,
    balc,
    doors,
    glow,
    big: bx(BIG),
    small: bx(SMALL),
    stat: { ...stat, houses: nh, buildVerts: nq, buildTris: I.length / 3, facadeTris: VI.length / 3 }
  }
}
