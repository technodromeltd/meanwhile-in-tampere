// Tampere Cathedral (Lars Sonck, 1907) from inside, as plain numbers: no three.js here, because the same code also gives Blender the walls for the light
// (tools/church/dump.mjs, bake.py). Local metres: z from the main door in the west (0) to the altar, x to the north (left when one looks at the altar), y up.
// Measured from photographs of the room (Wikimedia Commons) and from the windows of the model that stands in the city.
import { pewDetails } from './churchpews.js'
import { chancel, stairDetails } from './churchchancel.js'
import { fittings } from './churchfittings.js'
import { vaultDetails } from './churchvault.js'

export const LM = 2048,
  LMH = 1024 // size of the light map
export const HX = 8.2,
  ZP = 19.4,
  ZC = 35.8,
  WX = 14.6,
  ZR = 5.0,
  GY = 3.75,
  SWX = -14.6,
  PZ = 34.9,
  PY = 0.5 // line of the piers, piers, wall of the chancel, side walls, west wall, floor of the gallery, wall of the south arm, platform of the chancel
const TOP = 4.45,
  SPR = 2.4,
  R_ = 9.35 // upper edge of the frieze, where the low arches start, curve of the gallery in the west
export const front = (x) => {
  const a = Math.min(7.6, Math.abs(x))
  return 15.4 + R_ - Math.sqrt(R_ * R_ - a * a)
}
export const WIN = {
  // round and pointed windows: wall, centre along the wall, height, radius or half width; colour of the light that comes in
  alt: { n: 'w_alt', p: [0, 8.55, 40.2], d: [0, 0, -1], r: 2.55 },
  org: { n: 'w_org', p: [0, 9.35, 4.6], d: [0, 0, 1], r: 3.25 },
  dove: { n: 'w_dove', p: [SWX, 8.45, 27.6], d: [1, 0, 0], r: 3.0 },
  pel: { n: 'w_pel', p: [WX, 7.75, 13.7], d: [-1, 0, 0], r: 2.3 },
  n1: { n: 'w_n1', p: [WX, 6.95, 23.73], d: [-1, 0, 0], r: 1.45, h: 1.6 },
  n2: { n: 'w_n2', p: [WX, 6.95, 31.47], d: [-1, 0, 0], r: 1.45, h: 1.6 },
  s: { n: 'w_s', p: [-WX, 6.95, 13.7], d: [1, 0, 0], r: 1.45, h: 1.6 }
}
// how the surface is drawn (church.js): 0 plaster, 1 granite, 2 dressed granite with joints, 3 wall under the gallery in two colours, 4 metal, 5 varnished wood, 6 vertical panelling, 9 floor tiles, 10 cloth
export const K = {
  PLASTER: 0,
  GRANITE: 1,
  ASHLAR: 2,
  WAINS: 3,
  METAL: 4,
  WOOD: 5,
  PANELS: 6,
  TILE: 9,
  CLOTH: 10,
  TREAD: 12
}
const CREAM = [0.315, 0.262, 0.172],
  LOW = [0.4, 0.305, 0.145],
  GREY = [0.15, 0.125, 0.097],
  DUSK = [0.1, 0.078, 0.057],
  OCHRE = [0.31, 0.185, 0.05],
  STONE = [0.215, 0.205, 0.185],
  BLUE = [0.15, 0.15, 0.152],
  PEW = [0.094, 0.052, 0.023],
  END = [0.105, 0.061, 0.027],
  DARK = [0.035, 0.018, 0.011],
  COPPER = [0.13, 0.055, 0.032],
  CASE = [0.27, 0.088, 0.034],
  PIPE = [0.36, 0.35, 0.345],
  RED = [0.125, 0.0075, 0.0125],
  IRON = [0.02, 0.018, 0.017],
  RAIL = [0.075, 0.052, 0.042]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len = (a) => Math.hypot(...a),
  norm = (a) => {
    const l = len(a) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  },
  mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  PI = Math.PI
class Mesh {
  constructor() {
    this.p = []
    this.n = []
    this.t = []
    this.q = []
    this.c = []
    this.i = []
    this.nv = 0
  }
}
// in pieces: `rest` is waited for between the parts of the room
export const build = async (AT, rest) => {
  const g = steps(AT)
  let q
  while (!(q = g.next()).done) await rest()
  return q.value
}
function* steps(AT) {
  const M = { paint: new Mesh(), photo: new Mesh(), glow: new Mesh() },
    rects = [],
    lights = [],
    folk = [],
    W0 = [],
    W1 = [],
    spots = [],
    lamps = [],
    A = (n) => AT[n] || [0, 0, 0.01, 0.01, 0.3, 0.3, 0.3],
    AC = (n) => A(n).slice(4, 7)
  let baking = true
  const patch = (w, h, d) => {
    if (!baking) return null
    const r = {
      w: Math.max(2, Math.min(700, Math.round(w * d) + 1)),
      h: Math.max(2, Math.min(700, Math.round(h * d) + 1))
    }
    rects.push(r)
    return r
  }
  const vert = (g, p, n, t, q, c, k) => {
    g.p.push(p[0], p[1], p[2])
    g.n.push(n[0], n[1], n[2])
    g.t.push(t[0], t[1])
    g.q.push(q)
    g.c.push(c[0], c[1], c[2], k)
    return g.nv++
  }
  // a bent surface: rows of points; the normals look towards 'ref' (a point, or a function that gives the direction)
  const surf = (P, c, k = 0, { m = 'paint', d = 9, ref = [0, 5, 27], uv = null, lit = null } = {}) => {
    const g = M[m],
      a = P.length,
      b = P[0].length,
      base = g.nv
    let U = 0,
      V = 0
    const cu = new Float32Array(a * b),
      cv = new Float32Array(a * b)
    for (let i = 0; i < a; i++) {
      let s = 0
      for (let j = 1; j < b; j++) {
        s += len(sub(P[i][j], P[i][j - 1]))
        cv[i * b + j] = s
      }
      V = Math.max(V, s)
    }
    for (let j = 0; j < b; j++) {
      let s = 0
      for (let i = 1; i < a; i++) {
        s += len(sub(P[i][j], P[i - 1][j]))
        cu[i * b + j] = s
      }
      U = Math.max(U, s)
    }
    const r = m === 'glow' ? null : (lit ?? patch(U, V, d))
    for (let i = 0; i < a; i++)
      for (let j = 0; j < b; j++) {
        const p = P[i][j],
          i0 = Math.max(0, i - 1),
          i1 = Math.min(a - 1, i + 1),
          j0 = Math.max(0, j - 1),
          j1 = Math.min(b - 1, j + 1)
        let e = sub(P[i1][j], P[i0][j]),
          f = sub(P[i][j1], P[i][j0])
        if (len(e) < 1e-5) e = sub(P[i1][Math.min(b - 1, j + 1)], P[i0][Math.min(b - 1, j + 1)])
        if (len(e) < 1e-5) e = sub(P[i1][Math.max(0, j - 1)], P[i0][Math.max(0, j - 1)])
        let N = norm(cross(e, f))
        const w = typeof ref === 'function' ? ref(p) : sub(ref, p)
        if (dot(N, w) < 0) N = [-N[0], -N[1], -N[2]]
        vert(
          g,
          p,
          N,
          uv ? uv(i / (a - 1), j / (b - 1), i, j) : [cu[i * b + j], cv[i * b + j]],
          r ? { r, s: i / (a - 1), t: j / (b - 1) } : null,
          typeof c === 'function' ? c(p, i, j) : c,
          k
        )
      }
    for (let i = 0; i < a - 1; i++)
      for (let j = 0; j < b - 1; j++) {
        const o = base + i * b + j
        g.i.push(o, o + b, o + b + 1, o, o + b + 1, o + 1)
      }
    return r
  }
  const at = (n, fx = 0) => {
    const q = A(n)
    return (s, t) => [q[0] + (q[2] - q[0]) * (fx ? 1 - s : s), q[1] + (q[3] - q[1]) * t]
  }
  const quad = (o, u, v, c, k = 0, o_ = {}) => {
    const N = o_.n || norm(cross(u, v))
    return surf(
      [
        [o, add(o, v)],
        [add(o, u), add(add(o, u), v)]
      ],
      c,
      k,
      { ref: () => N, ...o_ }
    )
  }
  const pic = (o, u, v, n, k = 0, o_ = {}) => {
    const q = A(n)
    return quad(o, u, v, AC(n), k, {
      m: 'photo',
      d: 14,
      uv: (s, t) => [q[0] + (q[2] - q[0]) * s, q[3] + (q[1] - q[3]) * t],
      ...o_
    })
  }
  const box = (x0, y0, z0, x1, y1, z1, c, k = 0, skip = '', o = {}) => {
    if (x0 > x1) [x0, x1] = [x1, x0]
    if (z0 > z1) [z0, z1] = [z1, z0]
    const X = x1 - x0,
      Y = y1 - y0,
      Z = z1 - z0,
      h = (f) => !skip.includes(f)
    if (h('x')) quad([x0, y0, z0], [0, 0, Z], [0, Y, 0], c, k, o)
    if (h('X')) quad([x1, y0, z1], [0, 0, -Z], [0, Y, 0], c, k, o)
    if (h('z')) quad([x1, y0, z0], [-X, 0, 0], [0, Y, 0], c, k, o)
    if (h('Z')) quad([x0, y0, z1], [X, 0, 0], [0, Y, 0], c, k, o)
    if (h('Y')) quad([x0, y1, z1], [X, 0, 0], [0, 0, -Z], c, k, o)
    if (h('y')) quad([x0, y0, z0], [X, 0, 0], [0, 0, Z], c, k, o)
  }
  // a turned thing; sq: 0 round, up to 1 square with soft corners
  const lathe = (x, z, prof, c, k = 0, { n = 16, d = 12, sq = 0, ph = 0, m = 'paint', uv = null, lit = null } = {}) => {
    const P = []
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 2 * PI + ph,
        C = Math.cos(a),
        S = Math.sin(a),
        f = sq
          ? 1 / Math.pow(Math.pow(Math.abs(C), 2 + sq * 8) + Math.pow(Math.abs(S), 2 + sq * 8), 1 / (2 + sq * 8))
          : 1
      P.push(prof.map(([r, y]) => [x + C * r * f, y, z + S * r * f]))
    }
    return surf(P, c, k, { d, m, uv, lit, ref: (p) => [p[0] - x + 1e-6, 0, p[2] - z + 1e-6] })
  }
  // half an arch or a rib: from a (where it starts, height y0) to b (height y1); pointed when it is higher than wide
  const half = (a, b, y0, y1, n = 12) => {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]),
      h = y1 - y0,
      o = []
    if (h >= w) {
      const R = (h * h + w * w) / (2 * w),
        f = Math.acos(1 - w / R)
      for (let i = 0; i <= n; i++) {
        const q = (f * i) / n,
          u = (R * (1 - Math.cos(q))) / w
        o.push([a[0] + (b[0] - a[0]) * u, y0 + R * Math.sin(q), a[1] + (b[1] - a[1]) * u])
      }
    } else
      for (let i = 0; i <= n; i++) {
        const q = (PI / 2) * (i / n),
          u = 1 - Math.cos(q)
        o.push([a[0] + (b[0] - a[0]) * u, y0 + h * Math.sin(q), a[1] + (b[1] - a[1]) * u])
      }
    return o
  }
  const arch = (a, b, y0, y1, n = 12) => {
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      l = half(a, m, y0, y1, n),
      r = half(b, m, y0, y1, n)
    return [...l, ...r.slice(0, -1).reverse()]
  }
  const loft = (a, b, ns, c, k = 0, o = {}) => {
    const P = [],
      bl = o.bulge || 0,
      N = a.length - 1
    for (let s = 0; s <= ns; s++)
      P.push(
        a.map((p, j) => {
          const q = mix(p, b[j], s / ns)
          q[1] += bl * Math.sin((PI * s) / ns) * Math.sin((PI * 0.5 * j) / N)
          return q
        })
      )
    return surf(P, c, k, o)
  }
  // a moulded rib that hangs under the vault
  const rib = (P, c, ref, w = 0.24, h = 0.15, n = 0) => {
    const T = (j) => norm(sub(P[Math.min(P.length - 1, j + 1)], P[Math.max(0, j - 1)])),
      Q = [[], [], [], []]
    P.forEach((p, j) => {
      const t = T(j)
      let v = sub(ref, p)
      v = norm(add(v, t, -dot(v, t)))
      const s = cross(t, v)
      ;[
        [-w / 2, -0.03],
        [-w * 0.28, h],
        [w * 0.28, h],
        [w / 2, -0.03]
      ].forEach(([a, b], i) => Q[i].push(add(add(p, s, a), v, b)))
    })
    void n
    surf(Q, c, 0, { d: 7, ref: (p) => sub(ref, p) })
  }
  // points along a line at equal steps, so that an ornament of length L repeats
  const even = (P, L) => {
    const S = [0]
    for (let i = 1; i < P.length; i++) S.push(S[i - 1] + len(sub(P[i], P[i - 1])))
    const T = S[S.length - 1],
      n = Math.max(1, Math.round(T / L)) * 2,
      o = []
    for (let i = 0; i <= n; i++) {
      const s = (T * i) / n
      let j = 1
      while (j < S.length - 1 && S[j] < s) j++
      o.push(mix(P[j - 1], P[j], S[j] > S[j - 1] ? (s - S[j - 1]) / (S[j] - S[j - 1]) : 0))
    }
    return o
  }
  // ornament between two lines with the same number of points: every pair of steps shows the whole piece
  const band = (a, b, L, n, o = {}) => {
    const S = [0]
    for (let i = 1; i < a.length; i++) S.push(S[i - 1] + len(sub(a[i], a[i - 1])))
    const T = S[S.length - 1],
      N = Math.max(1, Math.round(T / L)) * 2,
      ea = [],
      eb = []
    for (let i = 0; i <= N; i++) {
      const s = (T * i) / N
      let j = 1
      while (j < S.length - 1 && S[j] < s) j++
      const f = S[j] > S[j - 1] ? (s - S[j - 1]) / (S[j] - S[j - 1]) : 0
      ea.push(mix(a[j - 1], a[j], f))
      eb.push(mix(b[j - 1], b[j], f))
    }
    if (o.grow)
      for (let i = 0; i <= N; i++) {
        const e = norm(sub(ea[i], eb[i]))
        ea[i] = add(ea[i], e, o.grow)
        eb[i] = add(eb[i], e, -o.grow)
      }
    const q = A(n),
      r = patch(len(sub(a[0], b[0])), T, 7)
    for (let i = 0; i < N; i++) {
      const g = M.photo,
        h = i % 2,
        c = AC(n),
        e = sub(ea[i + 1], ea[i]),
        f = sub(eb[i], ea[i])
      let Z = norm(cross(e, f))
      const w = typeof o.ref === 'function' ? o.ref(ea[i]) : sub(o.ref || [0, 5, 27], ea[i])
      if (dot(Z, w) < 0) Z = [-Z[0], -Z[1], -Z[2]]
      const u = [q[0] + ((q[2] - q[0]) * h) / 2, q[0] + ((q[2] - q[0]) * (h + 1)) / 2],
        b0 = g.nv
      vert(g, ea[i], Z, [u[0], q[1]], { r, s: 0, t: i / N }, c, 0)
      vert(g, eb[i], Z, [u[0], q[3]], { r, s: 1, t: i / N }, c, 0)
      vert(g, eb[i + 1], Z, [u[1], q[3]], { r, s: 1, t: (i + 1) / N }, c, 0)
      vert(g, ea[i + 1], Z, [u[1], q[1]], { r, s: 0, t: (i + 1) / N }, c, 0)
      g.i.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3)
    }
  }
  // ---- a wall with one opening: outline B and opening H in the plane of the wall, F puts a point of the plane into the room, N looks into the room
  const ray = (Q, o, a) => {
    const C = Math.cos(a),
      S = Math.sin(a)
    let best = 1e9
    for (let i = 0; i < Q.length; i++) {
      const p = Q[i],
        q = Q[(i + 1) % Q.length],
        ex = q[0] - p[0],
        ey = q[1] - p[1],
        D = C * ey - S * ex
      if (Math.abs(D) < 1e-9) continue
      const t = ((p[0] - o[0]) * ey - (p[1] - o[1]) * ex) / D,
        u = ((p[0] - o[0]) * S - (p[1] - o[1]) * C) / D
      if (t > 1e-6 && u > -1e-6 && u < 1 + 1e-6) best = Math.min(best, t)
    }
    return [o[0] + C * best, o[1] + S * best]
  }
  const holed = (B, H, F, N, c, k = 0, { d = 9, deep = 0.45, win = null, pane = null, rc = c } = {}) => {
    const o = [H.reduce((s, p) => s + p[0], 0) / H.length, H.reduce((s, p) => s + p[1], 0) / H.length],
      an = [...B, ...H].map((p) => Math.atan2(p[1] - o[1], p[0] - o[0]))
    for (let i = 0; i < 40; i++) an.push(-PI + ((i + 0.5) / 40) * 2 * PI)
    an.sort((a, b) => a - b)
    const L = an.filter((a, i) => !i || a - an[i - 1] > 1e-3)
    L.push(L[0] + 2 * PI)
    const xs = B.map((p) => p[0]),
      ys = B.map((p) => p[1]),
      x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys),
      r = patch(x1 - x0, y1 - y0, d),
      g = M.paint,
      b = g.nv
    for (const a of L)
      for (const Q of [B, H]) {
        const p = ray(Q, o, a)
        vert(g, F(p[0], p[1], 0), N, [p[0], p[1]], { r, s: (p[0] - x0) / (x1 - x0), t: (p[1] - y0) / (y1 - y0) }, c, k)
      }
    for (let i = 0; i < L.length - 1; i++) {
      const q = b + i * 2
      g.i.push(q, q + 2, q + 3, q, q + 3, q + 1)
    }
    const O = F(o[0], o[1], deep / 2)
    surf(
      L.map((a) => {
        const p = ray(H, o, a)
        return [F(p[0], p[1], 0), F(p[0], p[1], deep)]
      }),
      rc,
      k === 3 ? 0 : k,
      { d: 9, ref: (p) => sub(O, p) }
    )
    if (win)
      glass(
        L.map((a) => ray(H, o, a)),
        o,
        F,
        N,
        deep,
        win,
        pane ?? 1
      )
  }
  const glass = (R, o, F, N, deep, n, kind = 1) => {
    const g = M.glow,
      q = A(n),
      xs = R.map((p) => p[0]),
      ys = R.map((p) => p[1]),
      x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys),
      fl = dot(cross(sub(F(1, 0, 0), F(0, 0, 0)), [0, 1, 0]), N) < 0,
      T = (p) => {
        const s = (p[0] - x0) / (x1 - x0)
        return [q[0] + (q[2] - q[0]) * (fl ? 1 - s : s), q[3] + (q[1] - q[3]) * ((p[1] - y0) / (y1 - y0))]
      },
      b = vert(g, F(o[0], o[1], deep), N, T(o), null, [1, 1, 1], kind)
    for (const p of R) vert(g, F(p[0], p[1], deep), N, T(p), null, [1, 1, 1], kind)
    for (let i = 1; i < R.length; i++) g.i.push(b, b + i, b + i + 1)
  }
  const rect = (x0, y0, x1, y1) => [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1]
    ],
    circle = (x, y, r, n = 40) =>
      Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 2 * PI) * r, y + Math.sin((i / n) * 2 * PI) * r]),
    lancet = (x, y0, w, h, s = 0.42) => {
      const o = [
          [x - w, y0],
          [x + w, y0]
        ],
        n = 8
      for (let i = 0; i <= n; i++) {
        const t = i / n
        o.push([x + w * Math.cos((t * PI) / 2) ** 0.8, y0 + h * s + h * (1 - s) * Math.sin((t * PI) / 2)])
      }
      for (let i = n - 1; i >= 0; i--) {
        const t = i / n
        o.push([x - w * Math.cos((t * PI) / 2) ** 0.8, y0 + h * s + h * (1 - s) * Math.sin((t * PI) / 2)])
      }
      return o
    }
  const onX = (x, s) => [(u, v, e) => [x + s * e, v, u], [-s, 0, 0]],
    onZ = (z, s) => [(u, v, e) => [u, v, z + s * e], [0, 0, -s]] // wall across x or z; s: the way out

  yield
  // ================= the high vaults
  const YS = 6.4,
    IN = 0.72,
    SO = 0.3,
    N_ = 14,
    C0 = [0, 8, 27.6]
  // the big arches between the bays: plain underside, a band of roses on both slopes
  const great = (a, b, crown, ax, o = {}) => {
    const s = ax === 'x' ? [1, 0] : [0, 1],
      L = (w, dy) => arch([a[0] + s[0] * w, a[1] + s[1] * w], [b[0] + s[0] * w, b[1] + s[1] * w], YS, crown + dy, N_),
      m = [(a[0] + b[0]) / 2, 6, (a[1] + b[1]) / 2]
    loft(L(-SO, 0), L(SO, 0), 1, CREAM, 0, { ref: m })
    for (const w of [1, -1])
      loft(L(w * SO, 0.02), L(w * (IN + 0.02), 0.27), 1, CREAM, 0, {
        ref: [m[0] + w * s[0] * 9, 4, m[2] + w * s[1] * 9]
      })
    if (o.p !== 0) band(L(SO, 0), L(IN, 0.25), 1.0, 'rose', { ref: [m[0] + s[0] * 9, 4, m[2] + s[1] * 9] })
    if (o.n !== 0) band(L(-SO, 0), L(-IN, 0.25), 1.0, 'rose', { ref: [m[0] - s[0] * 9, 4, m[2] - s[1] * 9] })
  }
  const zp = ZP + IN,
    zc = ZC - IN,
    xp = HX - IN,
    CR = 14.2,
    FO = CR + 0.25
  great([HX, zp], [HX, zc], CR, 'x')
  great([-HX, zp], [-HX, zc], CR, 'x')
  great([-xp, ZP], [xp, ZP], CR, 'z')
  const zb = 8.0,
    zb1 = zb + IN,
    zp1 = ZP - IN
  great([HX, zp1], [HX, zb1], 11.5, 'x')
  great([-HX, zp1], [-HX, zb1], 11.5, 'x')
  for (const s of [1, -1]) great([s * (HX + IN), ZP], [s * WX, ZP], 9.9, 'z')
  // star vault: round ring in the middle, from every corner two wings to it, plain fields to the walls. crowns: heights at the four sides (x-, x+, z-, z+)
  const star = (x0, x1, z0, z1, crowns, yr, R, c) => {
    const cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2,
      ref = [cx, 6, cz],
      q = A('wing')
    const M_ = {
      '-1,0': [x0, cz, crowns[0]],
      '1,0': [x1, cz, crowns[1]],
      '0,-1': [cx, z0, crowns[2]],
      '0,1': [cx, z1, crowns[3]]
    }
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const C = [sx < 0 ? x0 : x1, sz < 0 ? z0 : z1],
          nd = (a, b, y = yr) => half(C, [cx + a * R, cz + b * R], YS, y, N_),
          D = nd(sx * 0.7071, sz * 0.7071),
          a = nd(sx, 0),
          b = nd(0, sz),
          w = (f) => ({
            m: 'photo',
            d: 8,
            ref,
            bulge: 0.1,
            uv: (s, t) => [q[0] + (q[2] - q[0]) * (0.02 + 0.97 * t), q[1] + (q[3] - q[1]) * (f ? 1 - s : s)]
          })
        loft(D, a, 4, AC('wing'), 0, w(0))
        loft(D, b, 4, AC('wing'), 0, w(0))
        const ma = M_[`${sx},0`],
          mb = M_[`0,${sz}`]
        loft(a, half(C, [ma[0], ma[1]], YS, ma[2], N_), 5, c, 0, { ref, bulge: 0.16, d: 8 })
        loft(b, half(C, [mb[0], mb[1]], YS, mb[2], N_), 5, c, 0, { ref, bulge: 0.16, d: 8 })
        for (const r of [D, a, b]) rib(r, CREAM, ref)
      }
    for (const [k, m] of Object.entries(M_)) {
      const [a, b] = k.split(',').map(Number),
        P = []
      for (let i = 0; i <= 8; i++) P.push(mix([cx + a * R, yr, cz + b * R], [m[0], m[2], m[1]], i / 8))
      rib(P, CREAM, ref, 0.2, 0.12)
    }
    const P = []
    for (let i = 0; i <= 32; i++) {
      const t = (i / 32) * 2 * PI
      P.push(
        [
          [R - 0.13, 0],
          [R - 0.08, -0.14],
          [R + 0.08, -0.14],
          [R + 0.13, 0.02]
        ].map(([r, y]) => [cx + Math.cos(t) * r, yr + y, cz + Math.sin(t) * r])
      )
    }
    surf(P, CREAM, 0, { ref: [cx, 0, cz] })
    for (let i = 0; i < 8; i++)
      lathe(
        cx + Math.cos((i * PI) / 4) * R,
        cz + Math.sin((i * PI) / 4) * R,
        [
          [0.24, yr],
          [0.22, yr - 0.2],
          [0.08, yr - 0.25],
          [0, yr - 0.25]
        ],
        [0.34, 0.288, 0.202],
        0,
        { n: 8, d: 6 }
      )
    return { cx, cz, yr, R }
  }
  const S1 = star(-xp, xp, zp, zc, [FO, FO, FO, FO], 17.1, 3.4, CREAM),
    S2 = star(-xp, xp, zb1, zp1, [11.75, 11.75, 14.2, FO], 16.1, 1.3, CREAM)
  {
    const q = A('ring'),
      P = [],
      n = 32
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * 2 * PI
      P.push(
        [0, 0.35, 0.7, 1].map((r) => [
          S1.cx + Math.cos(t) * r * S1.R,
          S1.yr + 0.55 * (1 - r * r),
          S1.cz + Math.sin(t) * r * S1.R
        ])
      )
    }
    surf(P, AC('ring'), 0, {
      m: 'photo',
      d: 14,
      ref: [0, 0, S1.cz],
      uv: (s, t, i, j) => {
        const r = [0, 0.35, 0.7, 1][j] * 0.485,
          a = s * 2 * PI
        return [
          (q[0] + q[2]) / 2 - Math.cos(a) * r * (q[2] - q[0]),
          (q[1] + q[3]) / 2 - Math.sin(a) * r * (q[3] - q[1])
        ]
      }
    })
    const p2 = []
    for (let i = 0; i <= 24; i++) {
      const t = (i / 24) * 2 * PI
      p2.push(
        [0, 0.5, 1].map((r) => [Math.cos(t) * r * S2.R, S2.yr + 0.2 * (1 - r * r), S2.cz + Math.sin(t) * r * S2.R])
      )
    }
    surf(p2, [0.29, 0.235, 0.14], 0, { ref: [0, 0, S2.cz] })
  }
  // plain ribbed vault over any four corners; E: the four sides as lines from corner i to corner i+1
  const vault = (E, B, y0, c, { ribs = 1, ns = 4, ref, d = 8, rc = CREAM, rw = 0.2 } = {}) => {
    const h = (E[0].length - 1) / 2
    ref = ref || [B[0], y0 - 3, B[2]]
    for (let i = 0; i < 4; i++) {
      const e = E[i],
        p = E[(i + 3) % 4],
        C = e[0],
        r = half([C[0], C[2]], [B[0], B[2]], C[1], B[1], h)
      loft(r, e.slice(0, h + 1), ns, c, 0, { ref, d, bulge: 0.05 })
      loft(r, p.slice(h).reverse(), ns, c, 0, { ref, d, bulge: 0.05 })
      if (ribs) rib(r, rc, ref, rw, 0.12)
    }
    if (ribs)
      for (const e of E) {
        const P = []
        for (let i = 0; i <= 5; i++) P.push(mix(B, e[h], i / 5))
        rib(P, rc, ref, rw, 0.1)
      }
  }
  for (const s of [1, -1]) {
    const x0 = s * (HX + IN),
      x1 = s * WX,
      cz = (zb1 + zp1) / 2,
      cx = (x0 + x1) / 2
    vault(
      [
        arch([x0, zb1], [x1, zb1], YS, 10.1),
        arch([x1, zb1], [x1, zp1], YS, 10.75),
        arch([x1, zp1], [x0, zp1], YS, 10.15),
        arch([x0, zp1], [x0, zb1], YS, 11.75)
      ],
      [cx, 12.1, cz],
      YS,
      s > 0 ? [0.44, 0.36, 0.2] : CREAM
    )
    lathe(
      cx,
      cz,
      [
        [0.2, 12.1],
        [0.18, 11.9],
        [0, 11.86]
      ],
      [0.2, 0.18, 0.15],
      0,
      { n: 8 }
    )
  }
  // north arm: ribs like a fan from the middle of the wall
  {
    const x0 = HX + IN,
      x1 = WX - 0.02,
      R = [x1 - 0.1, 27.6],
      YR = 6.2,
      K0 = half([x0, zp], [x0, 27.6], YS, FO, N_),
      ref = [10, 5, 27.6],
      fan = [],
      T = 6
    for (const s of [-1, 1]) {
      const zz = (z) => 27.6 + s * (z - 27.6),
        m = (P) => P.map((p) => [p[0], p[1], zz(p[2])]),
        J = 8,
        Q = K0[J]
      const P = []
      for (let i = J; i <= N_; i++) P.push(m(half(R, [K0[i][0], K0[i][2]], YR, K0[i][1], N_)))
      surf(P, AC('flame'), 0, {
        m: 'photo',
        d: 8,
        ref,
        uv: (a, b) => {
          const q = A('flame')
          return [q[0] + (q[2] - q[0]) * (s < 0 ? a : 1 - a), q[1] + (q[3] - q[1]) * (1 - b)]
        }
      })
      fan.push(P[0], P[Math.floor(P.length / 2)])
      if (s < 0) fan.push(P[P.length - 1])
      const B = [11.9, 11.9, 23.73],
        RB = half(R, [B[0], B[2]], YR, B[1], N_),
        RQ = half(R, [Q[0], Q[2]], YR, Q[1], N_),
        CB = half([x0, zp], [B[0], B[2]], YS, B[1], N_),
        WB = half([x1, zp], [B[0], B[2]], YS, B[1], N_),
        L0 = half([x1, 27.35], [x1, 23.73], YR, 10.7, N_),
        L1 = half([x1, zp], [x1, 23.73], YR, 10.7, N_),
        s0 = half([x0, zp], [(x0 + x1) / 2, zp], YS, 10.15, N_),
        s1 = half([x1, zp], [(x0 + x1) / 2, zp], YS, 10.15, N_),
        mq = even(K0.slice(0, J + 1), 0.4).length,
        seg = K0.slice(0, J + 1),
        S_ = []
      void mq
      for (let i = 0; i <= N_; i++) {
        const u = (i / N_) * J,
          a = Math.floor(Math.min(u, J - 1e-6))
        S_.push(mix(seg[a], seg[Math.min(J, a + 1)], u - a))
      }
      const f = { ref, d: 8, bulge: 0.05 }
      loft(m(RQ), m(RB), 3, OCHRE, 0, f)
      loft(m(RB), m(L0), 4, OCHRE, 0, f)
      loft(m(WB), m(L1), 4, OCHRE, 0, f)
      loft(m(CB), m(S_), 3, OCHRE, 0, f)
      loft(m(CB), m(s0), 3, OCHRE, 0, f)
      loft(m(WB), m(s1), 3, OCHRE, 0, f)
      for (const r of [RB, CB, WB]) rib(m(r), CREAM, ref, 0.22, 0.13)
      for (const e of [Q, [x1, 10.7, 23.73], [(x0 + x1) / 2, 10.15, zp]])
        rib(m([0, 1, 2, 3, 4].map((i) => mix(B, e, i / 4))), CREAM, ref, 0.2, 0.1)
      lathe(
        B[0],
        zz(B[2]),
        [
          [0.2, 11.9],
          [0.18, 11.7],
          [0, 11.66]
        ],
        [0.2, 0.18, 0.15],
        0,
        { n: 8 }
      )
    }
    for (const r of fan) rib(r, CREAM, ref, 0.24, 0.14)
    void T
    box(R[0] - 0.42, 5.3, R[1] - 0.36, WX, 6.25, R[1] + 0.36, BLUE, K.GRANITE, 'X')
  }
  // south arm: one deep arch to the wall with the round window
  {
    const x0 = -HX - IN,
      x1 = SWX + 0.02,
      b = arch([x1 + 0.03, 21.6], [x1 + 0.03, 33.6], 4.0, 12.2, N_)
    vault(
      [
        arch([x0, zp], [x1, zp], YS, 10.15, N_),
        arch([x1, zp], [x1, zc], YS, 12.7, N_),
        arch([x1, zc], [x0, zc], YS, 10.15, N_),
        arch([x0, zc], [x0, zp], YS, FO, N_)
      ],
      [(x0 + x1) / 2, 13.75, 27.6],
      YS,
      CREAM,
      { ref: [-10.5, 6, 27.6] }
    )
    band(
      b,
      b.map((p) => [
        p[0],
        p[1] > 4.05 ? p[1] - 0.34 : p[1],
        p[2] + (p[2] < 27.6 ? 1 : -1) * 0.34 * Math.min(1, Math.abs(p[2] - 27.6) / 4)
      ]),
      0.9,
      'scr_r',
      { ref: () => [1, 0, 0] }
    )
  }
  for (const s of [1, -1]) box(s * (WX - 0.3), GY, ZP - IN, s * WX, YS + 0.1, ZP + IN, GREY, 0, s > 0 ? 'X' : 'x')
  yield
  // ================= upper walls and windows
  const hole = (w, B, F, c) => {
    const f = F,
      r = w.r,
      u0 = w.d[0] ? w.p[2] : w.p[0]
    holed(B, w.h ? lancet(u0, w.p[1] - w.h, r, w.h * 2, 0.3) : circle(u0, w.p[1], r), f[0], f[1], c, 0, { win: w.n })
  }
  hole(WIN.n1, rect(19.4, GY, 27.6, 11), onX(WX, 1), DUSK)
  hole(WIN.n2, rect(27.6, GY, 35.7, 11), onX(WX, 1), DUSK)
  hole(WIN.pel, rect(8, GY, 19.4, 11), onX(WX, 1), DUSK)
  hole(WIN.s, rect(8, GY, 19.4, 11), onX(-WX, -1), DUSK)
  hole(WIN.dove, rect(19.4, GY, 35.7, 12.9), onX(SWX, -1), DUSK)
  const small = (x, s, z, n) => {
    const y0 = 5.45,
      q = A(n)
    void q
    box(x - s * 0.02, y0 - 0.07, z - 0.28, x + s * 0.02, y0 + 0.87, z + 0.28, DARK, 5, s > 0 ? 'X' : 'x')
    const g = M.glow,
      f = s > 0 ? 1 : -1,
      b = g.nv
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1]
    ])
      vert(
        g,
        [x - s * 0.03, y0 + v * 0.8, z + f * u * 0.21],
        [-s, 0, 0],
        [q[0] + ((q[2] - q[0]) * (u + 1)) / 2, q[3] + (q[1] - q[3]) * v],
        null,
        [1, 1, 1],
        1
      )
    g.i.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  small(WX, 1, 21.2, 'w_r1')
  small(WX, 1, 26.2, 'w_r2')
  small(WX, 1, 29.0, 'w_r1')
  small(-WX, -1, 11.2, 'w_a')
  small(-WX, -1, 16.2, 'w_o')
  // end walls of the galleries with Simberg's two paintings; west ends
  for (const s of [1, -1]) {
    const X = (a) => s * a
    quad([X(HX), GY, 35.65], [X(6.4), 0, 0], [0, 7, 0], GREY, 0, { n: [0, 0, -1] })
    quad([X(HX), GY, zb], [X(6.4), 0, 0], [0, 7, 0], GREY, 0, { n: [0, 0, 1] })
  }
  const paint = (cx, y, w, h, n) => {
    pic([cx + w / 2, y, 35.62], [-w, 0, 0], [0, h, 0], n, 0, { d: 24 })
    for (const [a, b, c, d] of [
      [-w / 2 - 0.05, y - 0.05, w / 2 + 0.05, y],
      [-w / 2 - 0.05, y + h, w / 2 + 0.05, y + h + 0.05],
      [-w / 2 - 0.05, y, -w / 2, y + h],
      [w / 2, y, w / 2 + 0.05, y + h]
    ])
      box(cx + a, b, 35.59, cx + c, d, 35.65, [0.26, 0.23, 0.18], 0, 'Z')
  }
  paint(-10.35, 5.0, 2.16, 1.84, 'angel')
  // Kuoleman puutarha is below the north gallery, beside the pulpit.
  paint(10.35, 0.89, 2.36, 1.84, 'garden')
  // chancel: wall with the tall opening, the niche, the altar wall with the window and Enckell's fresco
  {
    const o = [[-5.45, 0], ...arch([-5.45, 0], [5.45, 0], 5.4, 12.9, N_).map((p) => [p[0], p[1]]), [5.45, 0]],
      w = [
        [-HX - 0.1, 0],
        ...arch([-xp, 0], [xp, 0], YS, FO, N_).map((p, i, a) => [
          i === 0 ? -HX - 0.1 : i === a.length - 1 ? HX + 0.1 : p[0],
          p[1]
        ]),
        [HX + 0.1, 0]
      ],
      zz = 35.45,
      P = (q, z, dx = 0) => q.map((p) => [p[0] * (1 + dx), p[1], z])
    loft(P(w, zz), P(o, zz), 3, CREAM, 0, { ref: () => [0, 0, -1] })
    loft(arch([-xp, zc], [xp, zc], YS, FO, N_), P(w, zz).slice(1, -1), 1, CREAM, 0, { ref: C0 })
    loft(P(o, zz), P(o, 40.2), 4, GREY, 0, { ref: [0, 4, 37] })
    const oo = o.slice(1, -1),
      out = oo.map((p) => {
        const k = 1 + 0.34 / 5.45
        return [p[0] * k, p[1] > 5.4 ? p[1] + 0.3 * ((p[1] - 5.4) / 7.5) : p[1], zz - 0.015]
      })
    band(
      oo.map((p) => [p[0], p[1], zz - 0.015]),
      out,
      0.7,
      'rose',
      { ref: () => [0, 0, -1] }
    )
    hole(WIN.alt, rect(-5.6, 0, 5.6, 13), onZ(40.2, 1), GREY)
    pic([5.0, 1.72, 40.14], [-10, 0, 0], [0, 3.74, 0], 'altar', 7, { d: 22 })
    const G = [0.42, 0.26, 0.075]
    for (const [a, b, c, d] of [
      [-5.1, 1.62, 5.1, 1.72],
      [-5.1, 5.46, 5.1, 5.56],
      [-5.1, 1.72, -5.0, 5.46],
      [5.0, 1.72, 5.1, 5.46]
    ])
      box(a, b, 40.09, c, d, 40.18, G, K.METAL, 'Z')
  }
  // west end behind the organ
  {
    const o = [[-6.0, GY], ...arch([-6.0, 0], [6.0, 0], 5.6, 13.4, N_).map((p) => [p[0], p[1]]), [6.0, GY]],
      w = [
        [-HX - 0.1, GY],
        ...arch([-xp, 0], [xp, 0], YS, 14.2, N_).map((p, i, a) => [
          i === 0 ? -HX - 0.1 : i === a.length - 1 ? HX + 0.1 : p[0],
          p[1]
        ]),
        [HX + 0.1, GY]
      ],
      P = (q, z) => q.map((p) => [p[0], p[1], z])
    loft(P(w, zb + 0.3), P(o, zb + 0.3), 3, CREAM, 0, { ref: () => [0, 0, 1] })
    loft(arch([-xp, zb1], [xp, zb1], YS, 14.2, N_), P(w, zb + 0.3).slice(1, -1), 1, CREAM, 0, { ref: [0, 8, 13] })
    loft(P(o, zb + 0.3), P(o, 4.6), 3, GREY, 0, { ref: [0, 6, 6] })
    const oo = o.slice(1, -1).map((p) => [p[0], p[1], zb + 0.315])
    band(
      oo,
      oo.map((p) => [p[0] * 1.06, p[1] > 5.6 ? p[1] + 0.32 * ((p[1] - 5.6) / 7.8) : p[1], p[2]]),
      0.7,
      'rose',
      { ref: () => [0, 0, 1] }
    )
    hole(WIN.org, rect(-6.1, GY, 6.1, 13.5), onZ(4.6, -1), GREY)
  }
  yield
  // ================= piers
  const S0 = [0.245, 0.23, 0.198]
  for (const s of [1, -1]) {
    lathe(
      s * HX,
      ZP,
      [
        [1.08, 0],
        [1.0, 1.05],
        [0.9, 1.12],
        [0.96, 1.2],
        [0.95, 1.62],
        [0.84, 1.72],
        [0.86, 2.3],
        [0.84, 3.5],
        [0.77, 3.62],
        [0.75, 4.3],
        [0.7, 4.4],
        [0.68, 5.35]
      ],
      S0,
      K.ASHLAR,
      { n: 16, sq: 0.12, d: 16 }
    )
    {
      const q = A('carve'),
        c = AC('carve')
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 2 * PI,
          b = ((i + 1) / 8) * 2 * PI,
          r = 0.985,
          p = (t, y) => [s * HX + Math.cos(t) * r, y, ZP + Math.sin(t) * r]
        surf(
          [0, 1, 2].map((j) => {
            const t = a + ((b - a) * j) / 2
            return [p(t, 1.58), p(t, 1.24)]
          }),
          c,
          1,
          {
            m: 'photo',
            d: 14,
            ref: (p_) => [p_[0] - s * HX, 0, p_[2] - ZP],
            uv: (u, v) => [q[0] + ((q[2] - q[0]) * u) / 2, q[1] + (q[3] - q[1]) * v]
          }
        )
      }
    }
    box(s * HX - 0.62, 5.35, ZP - 0.62, s * HX + 0.62, 6.95, ZP + 0.62, BLUE, K.GRANITE, '', { d: 12 })
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ]) {
      const w = a ? 0.28 : 0.36,
        v = a ? 0.36 : 0.28,
        x = s * HX + a * 0.62,
        z = ZP + b * 0.62
      box(x - w, 5.22, z - v, x + w, 7.0, z + v, STONE, K.GRANITE, '', { d: 12 })
      box(x - w - 0.02, 5.28, z - v - 0.02, x + w + 0.02, 5.36, z + v + 0.02, BLUE, K.GRANITE, '', { d: 8 })
    }
    for (const [z, d] of [
      [35.45, -1],
      [zb + 0.3, 1]
    ]) {
      box(s * (HX - 1.0), 5.3, z, s * (HX + 1.0), 7.0, z + d * 0.62, BLUE, K.GRANITE, d < 0 ? 'Z' : 'z', { d: 12 })
      box(s * HX - 0.36, 5.12, z, s * HX + 0.36, 7.05, z + d * 0.84, STONE, K.GRANITE, d < 0 ? 'Z' : 'z', { d: 12 })
      if (d < 0) {
        for (const q of [-1, 1])
          lathe(
            s * HX + q * 0.75,
            z - 0.35,
            [
              [0.16, 5.3],
              [0.13, 5.05],
              [0, 4.95]
            ],
            STONE,
            1,
            { n: 8 }
          )
      }
    }
  }
  yield
  // ================= gallery: frieze, arches, rail, floor
  const SUP = [
      [20.05, 24.4],
      [25.1, 30.55],
      [31.25, 35.75]
    ],
    CSUP = [
      [-7.6, -3.75],
      [-3.05, 3.05],
      [3.75, 7.6]
    ]
  const aY = (u, S) => {
      for (const [a, b] of S)
        if (u > a && u < b) {
          const t = ((u - a) / (b - a)) * 2 - 1
          return SPR + 0.75 * Math.sqrt(Math.max(0, 1 - t * t)) ** 0.9
        }
      return SPR
    },
    samp = (u0, u1, S) => {
      const o = [u0, u1]
      for (const [a, b] of S) for (let i = 0; i <= 16; i++) o.push(a + ((b - a) * (1 - Math.cos((i / 16) * PI))) / 2)
      return o
        .filter((v) => v >= u0 && v <= u1)
        .sort((a, b) => a - b)
        .filter((v, i, l) => !i || v - l[i - 1] > 1e-3)
    }
  const FX = 7.95,
    frieze = (us, S, pos, inn, n, U0, U1, ref) => {
      const q = A(n),
        r = 0.55
      surf(
        us.map((u) => {
          const y = aY(u, S),
            p = pos(u)
          return [0, 0.5, 1].map((t) => [p[0], TOP + (y - TOP) * t, p[1]])
        }),
        AC(n),
        0,
        {
          m: 'photo',
          d: 14,
          ref,
          uv: (s, t, i) => [
            q[0] + ((q[2] - q[0]) * (us[i] - U0)) / (U1 - U0),
            q[1] + ((q[3] - q[1]) * (TOP - (TOP + (aY(us[i], S) - TOP) * t))) / 2.05
          ]
        }
      )
      for (const [a, b] of S) {
        const L = us.filter((u) => u > a - 1e-3 && u < b + 1e-3)
        if (L.length < 3) continue
        const e = L.map((u) => {
            const p = pos(u)
            return [p[0], aY(u, S), p[1]]
          }),
          f = L.map((u) => {
            const p = inn(u)
            return [p[0], aY(u, S), p[1]]
          }),
          e2 = L.map((u, i) => {
            const p = pos(u),
              o = ref(e[i])
            return [p[0] + o[0] * 0.03, aY(u, S) + 0.09, p[1] + o[2] * 0.03]
          }),
          e1 = L.map((u, i) => {
            const p = pos(u),
              o = ref(e[i])
            return [p[0] + o[0] * 0.03, aY(u, S) - 0.02, p[1] + o[2] * 0.03]
          })
        loft(e1, e2, 1, [0.33, 0.27, 0.17], 0, { ref, d: 7 })
        band(e1, f, 1.05, 'scr_r', { ref: (p) => [0, -1, 0], grow: 0.04 })
      }
      void r
    }
  for (const s of [1, -1]) {
    const us = samp(20.0, 35.65, SUP)
    frieze(
      us,
      SUP,
      (u) => [s * FX, u],
      (u) => [s * (FX + 0.6), u],
      s > 0 ? 'fr_n' : 'fr_s',
      20.15,
      35.65,
      () => [-s, 0, 0]
    )
  }
  {
    const us = samp(-7.6, 7.6, CSUP)
    for (let x = -7; x <= 7; x += 1) if (!us.some((u) => Math.abs(u - x) < 0.2)) us.push(x)
    us.sort((a, b) => a - b)
    frieze(
      us,
      CSUP,
      (u) => [u, front(u)],
      (u) => [u, front(u) - 0.6],
      'fr_c',
      -7.45,
      7.45,
      () => [0, 0, 1]
    )
  }
  // cornice and rail: a moulded profile along the front, (out, height)
  {
    const pr = [
        [0.0, TOP - 0.02],
        [0.1, TOP],
        [0.1, TOP + 0.1],
        [0.17, TOP + 0.13],
        [0.17, TOP + 0.27],
        [0.12, TOP + 0.37],
        [-0.2, TOP + 0.37],
        [-0.24, TOP + 0.25],
        [-0.24, GY]
      ],
      run = (P, D) => {
        for (let k = 0; k < pr.length - 1; k++)
          loft(
            P.map((p, i) => [p[0] + D[i][0] * pr[k][0], pr[k][1], p[1] + D[i][1] * pr[k][0]]),
            P.map((p, i) => [p[0] + D[i][0] * pr[k + 1][0], pr[k + 1][1], p[1] + D[i][1] * pr[k + 1][0]]),
            1,
            k === 7 ? [0.2, 0.17, 0.13] : RAIL,
            0,
            {
              d: k === 7 ? 8 : 6,
              ref:
                k === 5
                  ? () => [0, 1, 0]
                  : k < 5
                    ? (p) => {
                        const i = P.reduce(
                          (m, q, j) =>
                            Math.hypot(q[0] - p[0], q[1] - p[2]) < Math.hypot(P[m][0] - p[0], P[m][1] - p[2]) ? j : m,
                          0
                        )
                        return [D[i][0], k === 0 ? -1 : 0, D[i][1]]
                      }
                    : (p) => {
                        const i = P.reduce(
                          (m, q, j) =>
                            Math.hypot(q[0] - p[0], q[1] - p[2]) < Math.hypot(P[m][0] - p[0], P[m][1] - p[2]) ? j : m,
                          0
                        )
                        return [-D[i][0], 0, -D[i][1]]
                      }
            }
          )
      }
    for (const s of [1, -1])
      run(
        [
          [s * FX, 20.05],
          [s * FX, 25],
          [s * FX, 30],
          [s * FX, 35.65]
        ],
        Array(4).fill([-s, 0])
      )
    const P = [],
      D = []
    for (let i = 0; i <= 20; i++) {
      const x = -7.6 + (15.2 * i) / 20,
        z = front(x),
        nx = -x / R_,
        nz = Math.sqrt(1 - nx * nx)
      P.push([x, z])
      D.push([nx, nz])
    }
    run(P, D)
  }
  {
    const F = [0.2, 0.155, 0.11],
      b = (x0, z0, x1, z1) => quad([x0, GY, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], F, K.WOOD, { d: 7 })
    b(FX, 19.0, WX, 35.65)
    b(-WX, 19.0, -FX, 35.65)
    b(7.5, zb, WX, 19.0)
    b(-WX, zb, -7.5, 19.0)
    const us = []
    for (let i = 0; i <= 14; i++) us.push(-7.5 + (15 * i) / 14)
    surf(
      us.map((x) => [
        [x, GY, 4.6],
        [x, GY, front(x) - 0.2]
      ]),
      F,
      K.WOOD,
      { ref: () => [0, 1, 0], d: 7 }
    )
  }
  yield
  // ================= under the gallery: low vaults
  const lowA = (a, b, y = 3.12, n = 8) => arch(a, b, SPR, y, n),
    XS = [
      [-WX, -8.55],
      [-7.85, -3.75],
      [-3.05, 3.05],
      [3.75, 7.85],
      [8.55, WX]
    ],
    up = (p) => [0, -1, 0]
  const lowV = (E, B) => vault(E, B, SPR, LOW, { ribs: 0, ns: 4, d: 11, ref: [B[0], 0, B[2]] }),
    res = (f, a, b, n = 8) => {
      const o = []
      for (let i = 0; i <= 2 * n; i++) {
        const t = i / (2 * n),
          u =
            a +
            (b - a) *
              (i <= n
                ? ((1 - Math.cos((PI * i) / (2 * n))) / 1) * 0.5
                : 1 - (1 - Math.cos((PI * (2 * n - i)) / (2 * n))) * 0.5)
        void t
        o.push(f(u))
      }
      return o
    }
  for (const s of [1, -1]) {
    const x0 = s * (FX + 0.6),
      x1 = s * WX
    for (const [a, b] of [
      [20.05, 24.4],
      [25.1, 30.55],
      [31.25, 35.65]
    ]) {
      const S = [[a, b === 35.65 ? 35.75 : b]]
      lowV(
        [
          lowA([x1, a], [x0, a], 3.05),
          res((u) => [x0, aY(u, S), u], a, b),
          lowA([x0, b], [x1, b], 3.05),
          lowA([x1, b], [x1, a])
        ],
        [(x0 + x1) / 2, 3.5, (a + b) / 2]
      )
    }
    for (const z of [24.4, 30.55])
      band(lowA([x0, z], [x1, z], 3.05), lowA([x0, z + 0.7], [x1, z + 0.7], 3.05), 0.95, 'scr_g', {
        ref: up,
        grow: 0.05
      })
    band(lowA([x0, 19.05], [x1, 19.05], 3.05), lowA([x0, 20.05], [x1, 20.05], 3.05), 1.1, 'scr_g', {
      ref: up,
      grow: 0.05
    })
  }
  XS.forEach(([a, b], i) => {
    const out = i === 0 || i === 4,
      z1 = (x) => (out ? 19.05 : front(x) - 0.6),
      S = i === 1 ? [[-7.6, -3.75]] : i === 3 ? [[3.75, 7.6]] : [[a, b]]
    const m = (a + b) / 2,
      fr = out ? lowA([b, 19.05], [a, 19.05], 3.05) : res((u) => [u, aY(u, S), z1(u)], b, a)
    lowV(
      [lowA([a, 10.95], [b, 10.95], 3.05), lowA([b, 10.95], [b, z1(b)], 3.1), fr, lowA([a, z1(a)], [a, 10.95], 3.1)],
      [m, i === 2 ? 3.62 : 3.5, (10.95 + z1(m)) / 2]
    )
    lowV(
      [
        lowA([a, ZR], [b, ZR], i === 2 ? 3.25 : 3.1),
        lowA([b, ZR], [b, 10.25], 3.05),
        lowA([b, 10.25], [a, 10.25], 3.05),
        lowA([a, 10.25], [a, ZR], 3.05)
      ],
      [m, 3.5, 7.6]
    )
    band(lowA([a, 10.25], [b, 10.25], 3.05), lowA([a, 10.95], [b, 10.95], 3.05), 0.95, 'scr_g', { ref: up, grow: 0.05 })
  })
  for (const [x, w] of [
    [-8.2, 0.35],
    [-3.4, 0.35],
    [3.4, 0.35],
    [8.2, 0.35]
  ]) {
    const e = (x_) => (Math.abs(x) > 5 ? 18.45 : front(x_) - 0.6)
    band(lowA([x - w, 10.95], [x - w, e(x - w)], 3.1), lowA([x + w, 10.95], [x + w, e(x + w)], 3.1), 1.0, 'scr_g', {
      ref: up,
      grow: 0.05
    })
    band(lowA([x - w, ZR], [x - w, 10.25], 3.05), lowA([x + w, ZR], [x + w, 10.25], 3.05), 1.0, 'scr_g', {
      ref: up,
      grow: 0.05
    })
    quad([x - w, SPR, 10.95], [2 * w, 0, 0], [0, 0, -0.7], STONE, 1, { n: [0, -1, 0] })
  }
  // walls under the gallery, windows with clear panes and a row of stars
  const wall = (F, a, b, ws, z = 0) => {
    void z
    const L = ws.length ? ws : null
    if (!L) {
      const p = F[0](a, 0, 0),
        q = F[0](b, 0, 0)
      quad(p, sub(q, p), [0, 3.3, 0], [1, 1, 1], K.WAINS, { n: F[1], d: 10 })
      return
    }
    let u = a
    L.forEach(([c, w, y, h, sh], i) => {
      const e = i < L.length - 1 ? (c + w + L[i + 1][0] - L[i + 1][1]) / 2 : b
      holed(rect(u, 0, e, 3.3), lancet(c, y, w, h, sh), F[0], F[1], [1, 1, 1], K.WAINS, {
        d: 10,
        win: 'w_low',
        pane: w > 0.6 ? 0 : 2,
        deep: 0.5,
        rc: [0.3, 0.27, 0.2]
      })
      u = e
    })
  }
  wall(onX(WX, 1), ZR, 19.6, [
    [12.6, 0.42, 1.35, 1.42, 0.45],
    [14.2, 0.42, 1.35, 1.42, 0.45],
    [15.8, 0.42, 1.35, 1.42, 0.45]
  ])
  wall(onX(WX, 1), 19.6, 35.65, [
    [22.4, 0.85, 1.35, 1.3, 0.62],
    [28.0, 0.85, 1.35, 1.3, 0.62]
  ])
  wall(onX(-WX, -1), ZR, 19.6, [
    [12.6, 0.42, 1.35, 1.42, 0.45],
    [14.2, 0.42, 1.35, 1.42, 0.45],
    [15.8, 0.42, 1.35, 1.42, 0.45]
  ])
  wall(onX(-WX, -1), 19.6, 35.65, [
    [22.4, 0.85, 1.35, 1.3, 0.62],
    [26.6, 0.42, 1.35, 1.42, 0.45],
    [28.1, 0.42, 1.35, 1.42, 0.45],
    [29.6, 0.42, 1.35, 1.42, 0.45]
  ])
  wall(onZ(ZR, -1), -WX, -3.5, [])
  wall(onZ(ZR, -1), 3.5, WX, [])
  for (const s of [1, -1])
    quad([s * 7.4, 0, 35.65], [s * 7.2, 0, 0], [0, 3.3, 0], [1, 1, 1], K.WAINS, { n: [0, 0, -1], d: 10 })
  pic([-3.5, 0, ZR + 0.02], [7, 0, 0], [0, 3.3, 0], 'doors', 1, { d: 14 })
  for (const s of [-1, 1]) box(s * 3.4, 0, ZR, s * 3.95, 2.4, ZR + 0.3, STONE, K.GRANITE, 'z')
  // small dark doors: to the stairs of the gallery, above and below
  const door = (x, y, z, d) => {
    box(x - 0.62, y, z, x + 0.62, y + 2.1, z + d * 0.1, [0.1, 0.045, 0.022], K.WOOD, 'y' + (d > 0 ? 'z' : 'Z'))
    for (const q of [-0.62, 0.55]) box(x + q, y, z, x + q + 0.07, y + 2.1, z + d * 0.14, DARK, K.WOOD, 'y')
    box(x - 0.62, y + 2.03, z, x + 0.62, y + 2.12, z + d * 0.14, DARK, K.WOOD, '')
    box(x + 0.32, y + 0.95, z, x + 0.42, y + 1.2, z + d * 0.15, [0.4, 0.27, 0.1], K.METAL, '')
  }
  for (const s of [1, -1]) {
    door(s * 11.6, 0, ZR, 1)
    door(s * 11.6, GY, zb, 1)
    door(s * 13.0, 0, 35.65, -1)
    door(s * 12.9, GY, 35.65, -1)
    spots.push({ x: s * 11.6, z: ZR + 0.7, id: 'up', s }, { x: s * 11.6, z: zb + 0.7, id: 'down', s, l: 1 })
  }
  yield
  // ================= pillars of the gallery with their crowns of lamps
  const bulbs = (x, y, z, r = 0.05, k = 3) =>
    lathe(
      x,
      z,
      [
        [0, y - r],
        [r * 0.7, y - r * 0.7],
        [r, y],
        [r * 0.7, y + r * 0.7],
        [0.02, y + r * 1.5]
      ],
      [1, 0.8, 0.52],
      k,
      { n: r > 0.055 ? 9 : 6, m: 'glow' }
    )
  const pillar = (x, z, r = 0.37, half_ = 0) => {
    lathe(
      x,
      z,
      [
        [r * 1.16, 0],
        [r * 1.1, 0.5],
        [r, 1.62],
        [r * 0.99, 1.95]
      ],
      S0,
      K.GRANITE,
      { n: 16, sq: 0.55, d: 14, ph: PI / 16 }
    )
    const q = A('carve')
    for (let i = 0; i < 4; i++) {
      const a = [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1]
        ][i],
        t = [-a[1], a[0]],
        w = r * 0.86,
        e = r * 1.0
      pic(
        [x + a[0] * e + t[0] * w, 1.62, z + a[1] * e + t[1] * w],
        [-2 * w * t[0], 0, -2 * w * t[1]],
        [0, 0.32, 0],
        'carve',
        1,
        { n: [a[0], 0, a[1]] }
      )
    }
    void q
    box(x - r - 0.07, 1.97, z - r - 0.07, x + r + 0.07, 2.02, z + r + 0.07, COPPER, K.METAL)
    box(x - r + 0.02, 2.02, z - r + 0.02, x + r - 0.02, 2.22, z + r - 0.02, [0.085, 0.035, 0.022], K.WOOD, 'yY')
    box(x - r - 0.01, 2.22, z - r - 0.01, x + r + 0.01, SPR + 0.02, z + r + 0.01, STONE, K.GRANITE, '')
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ])
      for (const u of [-0.17, 0, 0.17]) bulbs(x + a * (r + 0.05) + b * u, 1.92, z + b * (r + 0.05) + a * u)
    for (const [a, b] of [
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1]
    ])
      lights.push({ t: 'bulb', p: [x + a * (r + 0.16), 1.88, z + b * (r + 0.16)], e: 2.6, c: [1, 0.62, 0.27], r: 0.08 })
    void half_
  }
  const cols = []
  for (const s of [1, -1]) {
    for (const z of [24.75, 30.9]) cols.push([s * (FX + 0.3), z, 0.36])
    cols.push([s * 3.4, front(3.4) - 0.3, 0.38], [s * 3.4, 10.6, 0.33], [s * 8.2, 10.6, 0.36])
  }
  for (const c of cols) {
    pillar(...c)
    W0.push([c[0] - c[2] - 0.03, c[1] - c[2] - 0.03, c[0] + c[2] + 0.03, c[1] + c[2] + 0.03])
  }
  // half pillars at the walls: wooden box with bulbs
  for (const s of [1, -1])
    for (const z of [10.6, 24.75, 30.9]) {
      box(s * (WX - 0.26), 0, z - 0.3, s * WX, SPR, z + 0.3, [0.24, 0.225, 0.19], K.GRANITE, s > 0 ? 'X' : 'x')
      box(s * (WX - 0.46), 2.0, z - 0.34, s * WX, 2.2, z + 0.34, COPPER, K.METAL, '')
      for (const u of [-0.17, 0, 0.17]) bulbs(s * (WX - 0.4), 1.95, z + u)
      lights.push({ t: 'bulb', p: [s * (WX - 0.62), 1.86, z], e: 3.6, c: [1, 0.62, 0.27], r: 0.08 })
    }
  for (const s of [1, -1]) {
    box(s * 8.0, 0, 35.3, s * 8.62, SPR, 35.65, S0, K.GRANITE, 'Z')
    box(s * 7.93, 2.0, 35.1, s * 8.7, 2.2, 35.65, COPPER, K.METAL, '')
    for (const u of [-0.17, 0, 0.17]) bulbs(s * 8.31 + u, 1.94, 35.2)
    lights.push({ t: 'bulb', p: [s * 8.31, 1.86, 35.0], e: 3.6, c: [1, 0.62, 0.27], r: 0.08 })
  }
  yield
  // ================= floor, carpet, pews
  const TILE = [0.176, 0.158, 0.136]
  quad([-WX, 0, 35.65], [2 * WX, 0, 0], [0, 0, ZR - 35.65], TILE, K.TILE, { d: 14 })
  const rug = (x0, z0, x1, z1, y = 0.012) =>
    quad([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], RED, K.CLOTH, { d: 12 })
  quad([-0.68, 0.012, 34.19], [1.36, 0, 0], [0, 0, 5.3 - 34.19], RED, K.CLOTH, { lit: patch(1.36, 33.7 - 5.3, 12) })
  for (const s of [1, -1]) rug(s > 0 ? 7.0 : -7.55, 20.6, s > 0 ? 7.55 : -7.0, 33.2)
  // a pew: f turns (along, height, forward) into the room; people look forward
  const benches = []
  const pew = (f, l0, l1, dir, ends = 3, screen = false) => {
    benches.push([f, l0, l1, dir, ends, screen])
    const q = (a, b, c, d, col, k, o = {}) =>
        surf(
          [
            [f(...a), f(...b)],
            [f(...d), f(...c)]
          ],
          col,
          k,
          { d: 6, ...o }
        ),
      F = (x, y, z) => {
        const a = f(0, 0, 0),
          b = f(x, y, z)
        return () => sub(b, a)
      }
    q([l0, 0.1, -0.02], [l0, 0.9, -0.1], [l1, 0.9, -0.1], [l1, 0.1, -0.02], PEW, K.PANELS, { ref: F(0, 0.1, 1) })
    q([l0, 0.1, -0.07], [l0, 0.9, -0.14], [l1, 0.9, -0.14], [l1, 0.1, -0.07], PEW, K.PANELS, { ref: F(0, -0.1, -1) })
    q([l0, 0.86, -0.07], [l0, 0.918, -0.07], [l1, 0.918, -0.07], [l1, 0.86, -0.07], PEW, K.WOOD, { ref: F(0, 0, 1) })
    q([l0, 0.93, -0.081], [l0, 0.93, -0.189], [l1, 0.93, -0.189], [l1, 0.93, -0.081], PEW, K.WOOD, { ref: F(0, 1, 0) })
    q([l0, 0.86, -0.2], [l0, 0.918, -0.2], [l1, 0.918, -0.2], [l1, 0.86, -0.2], PEW, K.WOOD, { ref: F(0, 0, -1) })
    if (screen) {
      // The first row is a modesty screen. Keep the two seat slots in the bake.
      patch(l1 - l0, 0.42, 6)
      patch(l1 - l0, 0.05, 6)
    } else {
      q([l0, 0.45, -0.057], [l0, 0.44, 0.38], [l1, 0.44, 0.38], [l1, 0.45, -0.057], PEW, K.WOOD, { ref: F(0, 1, 0) })
      q([l0, 0.38, 0.39], [l0, 0.43, 0.39], [l1, 0.43, 0.39], [l1, 0.38, 0.39], PEW, K.WOOD, { ref: F(0, 0, 1) })
    }
    for (const [l, s, on] of [
      [l0, -1, ends & 1],
      [l1, 1, ends & 2]
    ]) {
      if (!on) continue
      const t = 0.07 * s,
        O = [
          [-0.26, 0],
          [-0.24, 0.98],
          [-0.05, 1.16],
          [0.14, 0.98],
          [0.14, 0.54],
          [0.42, 0.48],
          [0.42, 0]
        ],
        g = M.photo,
        mk = (off, sg) => {
          const n = F(sg, 0, 0)(),
            r = patch(0.7, 1.16, 10),
            b = vert(g, f(l + off, 0.5, -0.02), norm(n), [-0.02, 0.5], { r, s: 0.35, t: 0.43 }, END, 11)
          for (const [z, y] of [...O, O[0]])
            vert(g, f(l + off, y, z), norm(n), [z, y], { r, s: (z + 0.27) / 0.7, t: y / 1.17 }, END, 11)
          for (let i = 1; i <= O.length; i++) g.i.push(b, b + i, b + i + 1)
        }
      mk(t, s)
      mk(0, -s)
      // Close the exposed back edges of the carved ends.
      q([l, 0, -0.26], [l + t, 0, -0.26], [l + t, 0.98, -0.24], [l, 0.98, -0.24], END, K.WOOD, {
        ref: F(0, 0, -1),
        lit: false
      })
      for (let i = 1; i < O.length - 1; i++) {
        const [a, b] = [O[i], O[i + 1]]
        q([l, a[1], a[0]], [l + t, a[1], a[0]], [l + t, b[1], b[0]], [l, b[1], b[0]], END, K.WOOD, {
          d: i === 3 ? 5 : 6,
          ref: F(0, i < 3 ? 1 : i === 4 ? 1 : 0, i === 1 ? -0.4 : i === 3 || i === 5 ? 1 : 0.4)
        })
      }
    }
  }
  const rows = [],
    main = (z, a, b) => {
      const screen = a < 2 && z > 32
      for (const s of [1, -1]) {
        pew((l, y, d) => [s * l, y, z + (screen ? -d : d)], a, b, 1, 3, screen)
        if (!screen) rows.push([s, z, a, b])
      }
      const rear = z - (screen ? 0.431 : 0.26),
        front = z + (screen ? 0.26 : 0.431)
      W0.push([a - 0.07, rear, b + 0.07, front], [-b - 0.07, rear, -a + 0.07, front])
    }
  for (let z = 7.2; z < 32.9; z += 0.93) {
    const c = Math.abs(z - 10.6) < 0.75 || Math.abs(z - front(3.4) + 0.3) < 0.75
    if (c) {
      main(z, 1.2, 2.85)
      main(z, 3.95, 6.75)
    } else main(z, 1.2, 6.75)
  }
  for (let z = 7.2; z < 34; z += 0.93) if (z > 20.6 || z < 18.4) main(z, 9.05, 13.35)
  // pews on the gallery: two rising rows in the arms, turned to the middle
  for (const s of [1, -1])
    for (let i = 0; i < (s > 0 ? 4 : 3); i++) {
      const x = 10.2 + i * 1.0,
        y0 = GY + i * 0.2
      if (i)
        box(
          s * (x - 0.35),
          GY,
          20.6,
          s * (x + 0.65),
          y0,
          s > 0 ? 31.6 : 34.4,
          [0.16, 0.12, 0.085],
          K.WOOD,
          s > 0 ? 'yX' : 'yx',
          { d: 5 }
        )
      pew((l, y, d) => [s * (x + 0.45 - d), y0 + y, l], 20.7, s > 0 ? 27.0 : 27.2, 1)
      pew((l, y, d) => [s * (x + 0.45 - d), y0 + y, l], 28.0, s > 0 ? 31.5 : 34.2, 1)
    }
  W1.push([9.95, 20.5, 14.6, 31.7], [-14.6, 20.5, -9.95, 34.5])
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const z = 11.2 + i * 1.6
      pew((l, y, d) => [s * l, GY + y, z + d], 9.4, 13.4, 1)
      W1.push(s > 0 ? [9.4, z - 0.26, 13.45, z + 0.42] : [-13.45, z - 0.26, -9.4, z + 0.42])
    }
  }
  yield
  // ================= chancel
  const step = (y0, y1, z, x) => {
      quad([-x, y0, z], [2 * x, 0, 0], [0, y1 - y0, 0], STONE, K.TREAD, { n: [0, 0, -1], d: 9 })
      for (const s of [1, -1])
        quad([s * x, y0, z], [0, 0, 35.65 - z], [0, y1 - y0, 0], STONE, K.GRANITE, { n: [s, 0, 0], d: 9 })
    },
    flat = (y, z0, z1, x, c = [0.3, 0.285, 0.26], k = K.TILE) =>
      quad([-x, y, z1], [2 * x, 0, 0], [0, 0, z0 - z1], c, k, { d: 10 })
  step(0, 0.17, 34.2, 7.2)
  flat(0.17, 34.2, 34.55, 7.2, STONE, K.TREAD)
  step(0.17, 0.34, 34.55, 7.2)
  flat(0.34, 34.55, 34.9, 7.2, STONE, K.TREAD)
  step(0.34, 0.5, 34.9, 7.2)
  flat(0.5, 34.9, 40.2, 7.2)
  // The runner stays the width of the one in the nave. The original
  // two-metre patches are reserved to keep the packed lightmaps stable.
  for (const [z0, z1, y] of [
    [34.19, 34.55, 0.182],
    [34.54, 34.9, 0.352],
    [34.89, 37.99, 0.512]
  ])
    quad([-0.68, y, z1], [1.36, 0, 0], [0, 0, z0 - z1], RED, K.CLOTH, { lit: patch(2, z1 - z0, 12) })
  for (const [y, z, h] of [
    [0.0, 34.19, 0.17],
    [0.17, 34.54, 0.17],
    [0.34, 34.89, 0.16]
  ])
    quad([-0.68, y + 0.012, z], [1.36, 0, 0], [0, h, 0], RED, K.CLOTH, { n: [0, 0, -1], lit: patch(2, h, 9) })
  // rail of the altar with small arches, a cushion before it
  for (const s of [1, -1]) {
    box(s * 1.05, 0.5, 35.75, s * 5.2, 1.18, 35.9, [0.55, 0.53, 0.48], 0, 'yY')
    box(s * 1.0, 1.18, 35.68, s * 5.25, 1.26, 35.97, [0.42, 0.4, 0.36], K.GRANITE, '')
    for (let i = 0; i < 14; i++) {
      const x = s * (1.22 + i * 0.285)
      box(x - 0.075, 0.62, 35.735, x + 0.075, 1.06, 35.76, [0.26, 0.25, 0.23], 0, 'yZ', { d: 5 })
    }
    box(s * 1.05, 0.5, 35.4, s * 5.2, 0.66, 35.7, [0.019, 0.029, 0.01], K.CLOTH, 'y')
  }
  {
    box(-2.6, 0.5, 38.3, 2.6, 0.66, 40.2, STONE, K.GRANITE, 'yZ')
    box(-1.75, 0.66, 38.75, 1.75, 1.52, 39.6, STONE, K.GRANITE, 'yZ')
    box(-1.95, 1.52, 38.65, 1.95, 1.66, 39.7, BLUE, K.GRANITE, 'Z')
    box(-2.55, 0.66, 39.6, 2.55, 1.72, 40.1, STONE, K.GRANITE, 'yZ')
    for (const s of [1, -1])
      for (const x of [2.25, 1.98])
        lathe(
          s * x,
          39.3 + 0.55,
          [
            [0.16, 0.66],
            [0.13, 0.75],
            [0.12, 1.5],
            [0.17, 1.6]
          ],
          STONE,
          1,
          { n: 10 }
        )
    quad([-0.85, 0.72, 38.64], [1.7, 0, 0], [0, 0.95, 0], [0.12, 0.008, 0.014], K.CLOTH, { n: [0, 0, -1], d: 12 })
    quad([-0.85, 1.672, 39.6], [1.7, 0, 0], [0, 0, -0.96], [0.62, 0.6, 0.55], K.CLOTH, { d: 12 })
    for (const s of [1, -1])
      for (const x of [1.25, 1.55]) {
        lathe(
          s * x,
          39.1,
          [
            [0.07, 1.66],
            [0.03, 1.7],
            [0.025, 1.8],
            [0.045, 1.82]
          ],
          [0.3, 0.22, 0.1],
          4,
          { n: 8 }
        )
        lathe(
          s * x,
          39.1,
          [
            [0.021, 1.82],
            [0.021, 2.22],
            [0, 2.225]
          ],
          [0.78, 0.74, 0.62],
          0,
          { n: 8 }
        )
      }
    // Reserve the baked faces of the former tabletop cross.
    for (const [w, h] of [
      [0.04, 0.59],
      [0.32, 0.04]
    ]) {
      for (const size of [0.04, w]) for (let i = 0; i < 2; i++) patch(size, h, 9)
      for (let i = 0; i < 2; i++) patch(w, 0.04, 9)
    }
  }
  // pulpit: a granite foot, a drum with carved wings and thorns, a carved wall to the stairs behind it
  {
    const x = 4.95,
      z = 34.5,
      c = AC('pulpit'),
      q = A('pulpit')
    lathe(
      x,
      z,
      [
        [0.52, 0],
        [0.5, 0.3],
        [0.36, 0.42],
        [0.34, 1.35],
        [0.4, 1.5],
        [0.42, 1.8],
        [0.62, 2.1],
        [0.79, 2.16]
      ],
      S0,
      K.GRANITE,
      { n: 20, d: 18 }
    )
    for (let i = 0; i < 5; i++) {
      const P = []
      for (let j = 0; j <= 5; j++) {
        const t = ((i + j / 5) / 5) * 2 * PI - 0.6
        P.push([
          [x + Math.cos(t) * 0.8, 3.58, z + Math.sin(t) * 0.8],
          [x + Math.cos(t) * 0.8, 2.2, z + Math.sin(t) * 0.8]
        ])
      }
      surf(P, c, 1, {
        m: 'photo',
        d: 18,
        ref: (p) => [p[0] - x, 0, p[2] - z],
        uv: (u, v) => [q[2] - (q[2] - q[0]) * u, q[1] + (q[3] - q[1]) * v]
      })
    }
    lathe(
      x,
      z,
      [
        [0.78, 2.14],
        [0.85, 2.15],
        [0.85, 2.21],
        [0.8, 2.22]
      ],
      S0,
      1,
      { n: 20 }
    )
    lathe(
      x,
      z,
      [
        [0.8, 3.55],
        [0.86, 3.57],
        [0.86, 3.66],
        [0.7, 3.67],
        [0.7, 2.5]
      ],
      S0,
      1,
      { n: 20 }
    )
    pic([7.1, 2.2, z + 0.1], [-1.36, 0, 0], [0, 1.4, 0], 'pulpit', 1, { n: [0, 0, -1] })
    box(5.72, 2.2, z + 0.1, 7.1, 3.6, 35.45, S0, K.GRANITE, 'zZ')
    box(x - 0.24, 3.67, z - 0.64, x + 0.24, 3.76, z - 0.28, [0.12, 0.008, 0.014], K.CLOTH, '')
    quad([x + 0.2, 3.02, z - 0.87], [-0.4, 0, 0], [0, 0.7, 0], [0.12, 0.008, 0.014], K.CLOTH, { n: [0, 0, -1], d: 14 })
  }
  // big candle holder: iron globe by the pulpit; hymn boards; loudspeaker posts are left out
  {
    const x = 3.65,
      z = 35.13
    lathe(
      x,
      z,
      [
        [0.2, PY],
        [0.18, PY + 0.05],
        [0.03, PY + 0.09],
        [0.03, PY + 0.95]
      ],
      IRON,
      4,
      { n: 8 }
    )
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * PI,
        P = []
      for (let j = 0; j <= 16; j++) {
        const a = (j / 16) * 2 * PI
        P.push([
          x + Math.cos(t) * Math.cos(a) * 0.36,
          PY + 1.05 + Math.sin(a) * 0.36,
          z + Math.sin(t) * Math.cos(a) * 0.36
        ])
      }
      rib(P, IRON, [x + 0.01, PY + 1.05, z + 0.01], 0.018, 0.014)
    }
    lathe(
      x,
      z,
      [
        [0.05, PY + 0.95],
        [0.05, PY + 1.15],
        [0, PY + 1.15]
      ],
      [0.8, 0.76, 0.66],
      0,
      { n: 8 }
    )
    bulbs(x, PY + 1.18, z, 0.02)
    W0.push([x - 0.3, z - 0.3, x + 0.3, z + 0.3])
  }
  for (const s of [1, -1]) {
    if (s < 0) pic([s * 6.7 + 0.24, 2.0, 35.42], [-0.48, 0, 0], [0, 0.8, 0], 'board', 5, { n: [0, 0, -1] })
    else patch(0.48, 0.8, 14) // keep the baked slot of the old board behind the pulpit
    pic([s * 7.95 - s * 0.0 + 0.24, 4.55 + 0.3, 34.6], [-0.44, 0, 0], [0, 0.72, 0], 'board', 5, { n: [0, 0, -1] })
  }
  yield
  // ================= organs
  const pipes = []
  const pipe = (x, y0, y1, z, r) => {
    pipes.push([x, y0, y1, z, r])
    lathe(
      x,
      z,
      [
        [r * 0.35, y0],
        [r, y0 + 0.32],
        [r, y1]
      ],
      PIPE,
      K.METAL,
      { n: 8, d: 5 }
    )
    lathe(
      x,
      z,
      [
        [r, y1],
        [0.01, y1 - 0.02]
      ],
      [0.02, 0.02, 0.02],
      0,
      { n: 6, d: 2 }
    )
  }
  {
    const z = 8.55,
      w = 5.75
    box(-w, GY, 7.2, w, 5.05, z, CASE, K.WOOD, 'yz', { d: 8 })
    box(-w - 0.05, 5.05, 7.15, w + 0.05, 5.17, z + 0.08, [0.2, 0.062, 0.025], K.WOOD, 'yz')
    for (const s of [1, -1]) {
      box(s * 1.9, 5.17, 7.3, s * 3.95, 6.05, z - 0.06, CASE, K.WOOD, 'yz', { d: 8 })
      const P = [
        [s * 1.85, 6.05],
        [s * 2.92, 6.5],
        [s * 4.0, 6.05]
      ]
      surf([P.map((p) => [p[0], p[1], z + 0.02]), P.map((p) => [p[0], 6.03, z + 0.02])], CASE, K.WOOD, {
        ref: () => [0, 0, 1]
      })
      surf(
        [P.map((p) => [p[0], p[1] + 0.03, z + 0.05]), P.map((p) => [p[0], p[1] + 0.03, 7.4])],
        [0.2, 0.062, 0.025],
        K.WOOD,
        { ref: () => [0, 1, 0] }
      )
      for (let i = 0; i < 9; i++) {
        const x = s * (2.14 + i * 0.2)
        pipe(x, 5.32, 5.85 + (i % 2) * 0.03, z + 0.02, 0.075)
      }
    }
    for (const s of [1, -1]) {
      for (let i = 0; i < 17; i++) {
        const x = s * (1.98 + i * 0.232),
          a = i < 9 ? i : 16 - i,
          hi = i < 9 ? 8.0 + i * 0.42 : 11.35 - (i - 8) * 0.47
        void a
        pipe(x, i > 8 ? 5.25 : 6.15, hi, z - 0.42 - (i % 2) * 0.2, 0.092)
      }
      box(s * 1.85, 8.05, z - 0.36, s * 5.85, 8.22, z - 0.24, [0.2, 0.062, 0.025], K.WOOD, '', { d: 5 })
    }
    for (let i = -12; i <= 12; i++) pipe(i * 0.142, 5.75, 6.75 + (1 - Math.abs(i) / 12) ** 1.3 * 1.55, z - 0.35, 0.055)
    box(-1.85, 5.17, 7.4, 1.85, 5.8, z - 0.1, CASE, K.WOOD, 'yz', { d: 8 })
    for (let i = -14; i <= 14; i++) pipe(i * 0.12, 5.25, 5.68, z - 0.02, 0.045)
    box(-0.95, GY, z + 0.75, 0.95, 4.75, z + 1.45, CASE, K.WOOD, 'y', { d: 9 })
    box(-0.8, 4.75, z + 0.75, 0.8, 5.05, z + 1.1, [0.05, 0.025, 0.02], K.WOOD, 'y')
    quad([-0.7, 4.62, z + 1.75], [1.4, 0, 0], [0, 0, -0.3], [0.6, 0.58, 0.52], 0, { d: 6 })
    box(-0.7, 4.3, z + 1.95, 0.7, 4.38, z + 2.25, DARK, K.WOOD, '')
  }
  {
    const x0 = 12.0,
      zz = 33.0,
      W_ = [0.085, 0.024, 0.0095],
      w = K.WOOD
    box(x0 + 0.12, GY, zz + 0.12, 14.45, 7.55, zz + 2.35, W_, w, 'yX', { d: 8 })
    box(x0 - 0.05, 5.62, zz - 0.05, 14.4, 5.74, zz + 2.4, W_, w, 'X')
    box(x0, GY, zz, 14.4, 5.62, zz + 2.3, W_, w, 'yYX') // the organ of the gallery: three towers of pipes in a case of red-brown wood
    for (const [a, b, h0, h1] of [
      [0.08, 0.68, 7.35, 7.85],
      [0.8, 1.52, 8.05, 8.7],
      [1.64, 2.22, 8.4, 7.8]
    ]) {
      const n = Math.round((b - a) / 0.092)
      for (let k = 0; k < n; k++)
        pipe(
          x0 + 0.02,
          5.74 + (a > 0.7 && a < 1 ? 0.35 : 0),
          h0 + (h1 - h0) * (k / (n - 1)),
          zz + a + (k + 0.5) * ((b - a) / n),
          0.041
        )
    }
    box(x0 - 0.02, 5.74, zz + 0.78, x0 + 0.1, 6.09, zz + 1.54, W_, w, 'yX')
    for (const [z, h] of [
      [0.02, 7.5],
      [0.74, 8.15],
      [1.58, 8.75],
      [2.28, 7.9]
    ])
      box(x0 - 0.1, GY, zz + z - 0.045, x0 + 0.14, h, zz + z + 0.045, W_, w, 'y')
    for (let k = 0; k < 18; k++)
      pipe(x0 + 0.28 + k * 0.118, 5.74, 7.3 + 0.7 * Math.sin((k / 17) * PI), zz + 0.02, 0.052)
    W1.push([x0 - 0.1, zz - 0.1, 14.6, zz + 2.4])
  }
  yield
  // ================= hanging lamps: a copper pan under chains, seven bulbs
  const lamp = (x, y, z, top, e = 1) => {
    const c = [0.1, 0.048, 0.03],
      n = 12
    lathe(
      x,
      z,
      [
        [0.0, y + 0.02],
        [0.3, y + 0.01],
        [0.38, y + 0.05],
        [0.4, y + 0.12],
        [0.36, y + 0.13],
        [0.0, y + 0.14]
      ],
      c,
      K.METAL,
      { n, d: 7 }
    )
    for (let i = 0; i < 4; i++) {
      const t = (i / 4) * 2 * PI + 0.4,
        a = [x + Math.cos(t) * 0.36, y + 0.12, z + Math.sin(t) * 0.36],
        b = [x, y + 0.62, z]
      rib([a, mix(a, b, 0.5), b], [0.32, 0.2, 0.08], [x + 3, y - 3, z + 2], 0.018, 0.012)
    }
    lathe(
      x,
      z,
      [
        [0.018, y + 0.6],
        [0.018, top]
      ],
      IRON,
      4,
      { n: 3, d: 1 }
    )
    lamps.push([x, y, z])
    lights.push({ t: 'bulb', p: [x, y - 0.22, z], e: 26 * e, c: [1, 0.66, 0.36], r: 0.2 })
  }
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * 2 * PI + PI / 8
    lamp(Math.cos(t) * 1.35, 7.0 + (i % 2) * 0.25, 27.6 + Math.sin(t) * 1.35, 17.56)
  }
  for (let i = 0; i < 4; i++) {
    const t = (i / 4) * 2 * PI + PI / 4
    lamp(Math.cos(t) * S2.R, 7.7, S2.cz + Math.sin(t) * S2.R, S2.yr - 0.21)
  }
  lamp(11.9, 7.2, 23.73, 11.7)
  lamp(11.9, 7.2, 31.47, 11.7)
  for (const s of [1, -1]) lamp(s * 11.76, 7.2, 13.7, 11.9)
  for (const [a, b] of [
    [-0.6, -0.6],
    [-0.6, 0.6],
    [0.6, 0.6],
    [0.6, -0.6]
  ])
    lamp(-10.6 + a, 7.8, 27.6 + b, 13.4, 0.6)
  yield
  // ================= light of the windows for the baker
  for (const w of Object.values(WIN)) {
    const c = AC(w.n),
      g = (c[0] + c[1] + c[2]) / 3 + 1e-3,
      k = 0.55,
      s = w.r * 1.65,
      h = w.h ? w.h * 1.5 : s
    lights.push({ t: 'day', p: add(w.p, w.d, -0.38), n: w.d, w: s, h, e: 1, c: c.map((v) => (v / g) * k + 1 - k) })
  }
  for (const s of [1, -1]) {
    for (const z of [12.6, 14.2, 15.8, ...(s > 0 ? [] : [26.6, 28.1, 29.6])])
      lights.push({ t: 'day', p: [s * (WX + 0.42), 2.0, z], n: [-s, 0, 0], w: 0.75, h: 1.2, e: 1, c: [1, 1, 1.02] })
    for (const z of s > 0 ? [22.4, 28.0] : [22.4])
      lights.push({ t: 'day', p: [s * (WX + 0.42), 2.0, z], n: [-s, 0, 0], w: 1.55, h: 1.15, e: 1, c: [1, 1, 1.02] })
  }
  yield
  // The atlas is packed by patch size. Fine relief must not displace
  // a single baked patch. Keep it in the same three material batches.
  baking = false
  const rod = (a, b, r, c, k = K.METAL, n = 6) => {
    const axis = norm(sub(b, a)),
      u = norm(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
      v = cross(axis, u)
    const points = Array.from({ length: n + 1 }, (_, i) => {
      const t = (2 * PI * i) / n
      return [a, b].map((p) => add(add(p, u, r * Math.cos(t)), v, r * Math.sin(t)))
    })
    surf(points, c, k, {
      ref: (p) => {
        const w = sub(p, a)
        return add(w, axis, -dot(w, axis))
      }
    })
  }
  const geo = { box, lathe, quad, surf, rod, K }
  for (let i = 0; i < benches.length; i++) {
    pewDetails(geo, ...benches[i])
    if (i % 32 === 31) yield
  }
  chancel(geo)
  stairDetails(geo)
  W0.push([1.12, 32.78, 3.32, 34.15], [3.23, 33.13, 3.64, 33.8]) // grand piano and bench
  yield
  fittings({ ...geo, lamps, cols, pipes })
  yield
  vaultDetails({ ...geo, S1, S2 })
  yield
  // ================= where one can walk, people, places with a text
  for (const s of [1, -1]) W0.push([s * HX - 0.92, ZP - 0.92, s * HX + 0.92, ZP + 0.92])
  W0.push(
    [-7.3, 35.6, -1.0, 41],
    [1.0, 35.6, 7.3, 41],
    [4.3, 33.9, 7.4, 35.7],
    [-1.1, 38.2, 1.1, 41],
    [-14.7, 35.3, -7.3, 41],
    [7.3, 35.3, 14.7, 41]
  )
  for (const s of [1, -1]) W1.push([s * HX - 0.8, ZP - 0.8, s * HX + 0.8, ZP + 0.8])
  W1.push([-6, 4, 6, 8.9], [-1.1, 9.2, 1.1, 10.9])
  spots.push(
    { x: 0, z: 35.4, id: 'altar', r: 3.4 },
    { x: -10.35, z: 34.9, id: 'angel', l: 1, r: 2.6 },
    { x: 10.35, z: 34.4, id: 'garden', l: 0, r: 2.6 },
    { x: 0, z: 24.5, id: 'snake', r: 1.7 },
    { x: 0, z: 18.6, id: 'boys', r: 1.8 },
    { x: 4.6, z: 33.4, id: 'pulpit', r: 1.5 },
    { x: 0, z: 12.2, id: 'organ', l: 1, r: 1.8 },
    { x: 12.3, z: 14.6, id: 'pelican', l: 1, r: 2.2 },
    { x: -9.3, z: 27.6, id: 'dove', l: 1, r: 1.8 }
  )
  // place the light map rectangles: shelves of falling height
  const pad = 2,
    W = LM,
    order = rects.slice().sort((a, b) => b.h - a.h || b.w - a.w)
  let x = pad,
    y = pad,
    hh = 0
  for (const r of order) {
    if (x + r.w + pad > W) {
      x = pad
      y += hh + pad
      hh = 0
    }
    if (!hh) hh = r.h
    r.x = x
    r.y = y
    x += r.w + pad
  }
  const used = y + hh + pad
  for (const g of Object.values(M))
    for (let i = 0; i < g.i.length; i += 3) {
      const [a, b, c] = [g.i[i] * 3, g.i[i + 1] * 3, g.i[i + 2] * 3],
        P = g.p,
        ux = P[b] - P[a],
        uy = P[b + 1] - P[a + 1],
        uz = P[b + 2] - P[a + 2],
        vx = P[c] - P[a],
        vy = P[c + 1] - P[a + 1],
        vz = P[c + 2] - P[a + 2],
        N = g.n
      if (
        (uy * vz - uz * vy) * (N[a] + N[b] + N[c]) +
          (uz * vx - ux * vz) * (N[a + 1] + N[b + 1] + N[c + 1]) +
          (ux * vy - uy * vx) * (N[a + 2] + N[b + 2] + N[c + 2]) <
        0
      ) {
        const t = g.i[i + 1]
        g.i[i + 1] = g.i[i + 2]
        g.i[i + 2] = t
      }
    }
  for (const g of Object.values(M)) {
    const o = new Float32Array(g.nv * 2)
    g.q.forEach((q, i) => {
      const r = q && q.r
      if (r) {
        o[i * 2] = (r.x + 0.5 + q.s * (r.w - 1)) / W
        o[i * 2 + 1] = (r.y + 0.5 + q.t * (r.h - 1)) / LMH
      } else o[i * 2] = o[i * 2 + 1] = -1
    })
    g.q = o
    g.p = new Float32Array(g.p)
    g.n = new Float32Array(g.n)
    g.t = new Float32Array(g.t)
    g.c = new Float32Array(g.c)
    g.i = new Uint32Array(g.i)
  }
  return { M, W0, W1, spots, lights, folk, rows, lamps, used, rects }
}
