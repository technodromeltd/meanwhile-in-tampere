// Borders and small buildings of the gardens (public/photo/yards/{ti}_{tj}.json, made by tools/yards/yards.py from the plot lines): hedges join the trees of the
// tile; fences, gates, greenhouses, play houses, sheds, covered boats, caravans, wood stores, arbours and raised beds are one mesh a tile in the shader of the houses.
import * as THREE from 'three'
import { QUAL } from '../quality.js'
import { pause } from '../gpuq.js'
import { prime } from '../texgpu.js'
import { until } from './trees.js'
const LOW = QUAL.low,
  { floor, max, min, ceil, hypot, atan2, sin, cos, PI, round } = Math,
  URL_ = new URL(import.meta.env.BASE_URL + 'photo/yards/', document.baseURI).href
const rnd = (a, b) => {
  const s = sin(a * 12.9898 + b * 78.233) * 43758.5453
  return s - floor(s)
}
const RED = [122, 48, 36],
  BROWN = [96, 72, 52],
  GREY = [142, 138, 130],
  WHITE = [218, 216, 208],
  GREEN = [58, 84, 62],
  DARK = [54, 56, 58],
  TAR = [44, 45, 48],
  OCHRE = [178, 142, 86],
  PINE = [176, 142, 100],
  ZINC = [160, 164, 166],
  WOODS = [RED, BROWN, GREY, WHITE, BROWN, OCHRE, GREY, RED]
const PLANK = [160, 225, 4],
  PLAIN = [160, 225, 5],
  LEAF = [160, 225, 8],
  ROOF = [0, 0, 21],
  TIN = [0, 0, 20],
  BARS = [0, 0, 9]
class Shape {
  constructor(t) {
    this.t = t
    this.P = []
    this.T = []
    this.N = []
    this.D = []
    this.C = []
    this.I = []
  }
  // four corners, the first two below; seen from the side where they run a -> b to the right
  quad(p, uv, d, c, s = 0, a = 0) {
    const [q, r, , w] = p,
      x = r[0] - q[0],
      y = r[1] - q[1],
      z = r[2] - q[2],
      u = w[0] - q[0],
      v = w[1] - q[1],
      k = w[2] - q[2]
    let n = [y * k - z * v, z * u - x * k, x * v - y * u]
    const l = hypot(...n) || 1,
      o = this.P.length / 3
    n = n.map((e) => round((e / l) * 127))
    for (let i = 0; i < 4; i++) {
      this.P.push(...p[i])
      this.T.push(...uv[i])
      this.N.push(...n, 0)
      this.D.push(...d, s)
      this.C.push(...c, a)
    }
    this.I.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  both(p, uv, d, c, s, a) {
    this.quad(p, uv, d, c, s, a)
    this.quad([p[1], p[0], p[3], p[2]], [uv[1], uv[0], uv[3], uv[2]], d, c, s, a)
  }
  // a place in the frame of a thing: u to the right, v to the front
  at(o) {
    const s = sin(o.a),
      k = cos(o.a)
    return (u, y, v) => [o.x + k * u + s * v, o.y + y, o.z - s * u + k * v]
  }
  wall(F, u0, v0, u1, v1, y0, y1, d, c, s, a = 0, y2 = y1) {
    const l = hypot(u1 - u0, v1 - v0),
      g = [l / 4, 1 / 9]
    this.quad(
      [F(u0, y0, v0), F(u1, y0, v1), F(u1, y2, v1), F(u0, y1, v0)],
      [
        [0, y0 * g[1]],
        [g[0], y0 * g[1]],
        [g[0], y2 * g[1]],
        [0, y1 * g[1]]
      ],
      d,
      c,
      s,
      a
    )
  }
  box(F, u0, u1, v0, v1, y0, y1, d, c, s = 0, top = true, a = 0) {
    this.wall(F, u0, v1, u1, v1, y0, y1, d, c, s, a)
    this.wall(F, u1, v1, u1, v0, y0, y1, d, c, s, a)
    this.wall(F, u1, v0, u0, v0, y0, y1, d, c, s, a)
    this.wall(F, u0, v0, u0, v1, y0, y1, d, c, s, a)
    if (top)
      this.quad(
        [F(u0, y1, v1), F(u1, y1, v1), F(u1, y1, v0), F(u0, y1, v0)],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1]
        ],
        d === LEAF ? LEAF : PLAIN,
        c,
        s
      )
  }
  // a sheet of roof with its underside; the corners run round, seen from above to the left
  sheet(q, d, c) {
    const uv = q.map((p) => [p[0], p[2]])
    this.both(q, uv, d, c, 0, 253)
  }
  gable(F, w, l, y0, y1, d, c, o = 0.15) {
    const k = (y1 - y0) / (w / 2),
      e = w / 2 + o,
      y = y0 - o * k,
      f = l / 2 + o
    this.sheet([F(e, y, f), F(e, y, -f), F(0, y1, -f), F(0, y1, f)], d, c)
    this.sheet([F(-e, y, -f), F(-e, y, f), F(0, y1, f), F(0, y1, -f)], d, c)
  }
  tri(F, w, v, y0, y1, d, c, s, a = 0) {
    const f = v > 0 ? 1 : -1
    this.quad(
      [F((-f * w) / 2, y0, v), F((f * w) / 2, y0, v), F(0, y1, v), F(0, y1, v)],
      [
        [0, y0 / 9],
        [w / 4, y0 / 9],
        [w / 8, y1 / 9],
        [w / 8, y1 / 9]
      ],
      d,
      c,
      s,
      a
    )
  }
  mesh(mat) {
    if (!this.I.length) return null
    const g = new THREE.BufferGeometry(),
      b = (T, n, z) => new THREE.BufferAttribute(T, n, z),
      nv = this.P.length / 3
    g.setAttribute('position', b(new Float32Array(this.P), 3))
    g.setAttribute('uv', b(new Float32Array(this.T), 2))
    g.setAttribute('normal', b(new Int8Array(this.N), 4, true))
    g.setAttribute('aD', b(new Uint8Array(this.D), 4))
    g.setAttribute('aC', b(new Uint8Array(this.C), 4, true))
    g.setIndex(b(nv < 65536 ? new Uint16Array(this.I) : new Uint32Array(this.I), 1))
    g.computeBoundingSphere()
    const m = new THREE.Mesh(g, mat)
    m.castShadow = m.receiveShadow = true
    m.matrixAutoUpdate = false
    m.visible = false
    m.name = 'outer yards'
    return m
  }
}
// ---- the things. S: the shape, F: its frame, k: a number 0..1 of its own, q: more of them
const MAKE = [
  // greenhouse
  (S, F, q) => {
    const w = 2.3,
      l = 3 + q(1) * 1.2,
      h = 1.6,
      r = 2.2,
      c = q(2) < 0.5 ? [214, 216, 212] : [70, 84, 76],
      G = [
        [150, 170, 164],
        [138, 158, 150],
        [160, 178, 174]
      ],
      n = round(l / 0.62),
      m = 4
    S.box(F, -w / 2 - 0.05, w / 2 + 0.05, -l / 2 - 0.05, l / 2 + 0.05, -0.4, 0.12, PLAIN, [150, 146, 138], 0, false)
    for (let i = 0; i < n; i++) {
      const v = -l / 2 + (l * i) / n,
        V = v + l / n,
        g = G[floor(q(9 + i) * 3)]
      S.wall(F, w / 2, V, w / 2, v, 0.12, h, PLAIN, g, 0)
      S.wall(F, -w / 2, v, -w / 2, V, 0.12, h, PLAIN, g, 0)
      for (const u of [-1, 1])
        S.box(F, (u * w) / 2 - 0.02, (u * w) / 2 + 0.02, v - 0.02, v + 0.02, 0.1, h, PLAIN, c, 0, false)
    }
    for (const e of [-1, 1]) {
      for (let i = 0; i < m; i++) {
        const u = -w / 2 + (w * i) / m,
          U = u + w / m,
          y = (x) => h + (r - h) * (1 - Math.abs(x) / (w / 2)),
          g = G[floor(q(20 + i + e) * 3)]
        if (e > 0) S.wall(F, u, l / 2, U, l / 2, 0.12, y(u), PLAIN, g, 0, 0, y(U))
        else S.wall(F, U, -l / 2, u, -l / 2, 0.12, y(U), PLAIN, g, 0, 0, y(u))
        S.box(F, u - 0.02, u + 0.02, (e * l) / 2 - 0.02, (e * l) / 2 + 0.02, 0.1, y(u), PLAIN, c, 0, false)
      }
      S.box(F, -w / 2, w / 2, (e * l) / 2 - 0.02, (e * l) / 2 + 0.02, h - 0.02, h + 0.02, PLAIN, c)
    }
    S.gable(F, w, l, h, r, PLAIN, [164, 182, 178], 0.05)
    for (const u of [-1, 1])
      S.box(F, (u * w) / 2 - 0.03, (u * w) / 2 + 0.03, -l / 2 - 0.03, l / 2 + 0.03, h - 0.03, h + 0.03, PLAIN, c)
    S.box(F, -0.03, 0.03, -l / 2 - 0.05, l / 2 + 0.05, r - 0.02, r + 0.04, PLAIN, c)
    return [w / 2, l / 2, 2]
  },
  // play house
  (S, F, q) => {
    const w = 1.9,
      l = 1.7,
      h = 1.3,
      r = 2.05,
      c = [RED, OCHRE, [120, 140, 150], WHITE, RED][floor(q(1) * 5)],
      t = c === WHITE ? GREY : WHITE
    S.box(F, -w / 2, w / 2, -l / 2, l / 2, -0.3, h, PLANK, c, 40, false)
    S.tri(F, w, l / 2, h, r, PLANK, c, 40)
    S.tri(F, w, -l / 2, h, r, PLANK, c, 40)
    S.gable(F, w, l, h, r, ROOF, TAR, 0.18)
    S.box(F, -0.62, -0.06, l / 2, l / 2 + 0.03, 0.08, 1.2, PLANK, t, 9)
    S.box(F, 0.16, 0.72, l / 2, l / 2 + 0.03, 0.55, 1.1, PLAIN, t)
    S.box(F, 0.21, 0.67, l / 2 + 0.03, l / 2 + 0.04, 0.6, 1.05, PLAIN, [42, 48, 54])
    for (const u of [-1, 1])
      S.box(F, (u * w) / 2 - 0.04, (u * w) / 2 + 0.04, l / 2 - 0.04, l / 2 + 0.03, 0, h, PLAIN, t)
    return [w / 2, l / 2, 1.9]
  },
  // shed
  (S, F, q) => {
    const w = 2.4 + q(1) * 0.8,
      l = 1.9,
      h = 2.05,
      r = 2.4,
      c = WOODS[floor(q(2) * 7.99)]
    S.wall(F, -w / 2, l / 2, w / 2, l / 2, -0.3, r, PLANK, c, 80)
    S.wall(F, w / 2, -l / 2, -w / 2, -l / 2, -0.3, h, PLANK, c, 80)
    S.wall(F, w / 2, l / 2, w / 2, -l / 2, -0.3, r, PLANK, c, 80, 0, h)
    S.wall(F, -w / 2, -l / 2, -w / 2, l / 2, -0.3, h, PLANK, c, 80, 0, r)
    const o = 0.2,
      k = (r - h) / l,
      y0 = h - o * k + 0.03,
      y1 = r + o * k + 0.03,
      e = w / 2 + o,
      f = l / 2 + o
    S.sheet([F(-e, y1, f), F(e, y1, f), F(e, y0, -f), F(-e, y0, -f)], ROOF, TAR)
    S.box(F, -e, e, f - 0.02, f + 0.01, y1 - 0.14, y1 + 0.01, PLAIN, c === WHITE ? GREY : WHITE)
    S.box(F, -0.5, 0.42, l / 2, l / 2 + 0.03, 0.05, 1.95, PLANK, q(3) < 0.5 ? DARK : WHITE, 9)
    S.box(F, 0.28, 0.32, l / 2 + 0.03, l / 2 + 0.07, 0.95, 1.08, PLAIN, ZINC)
    return [w / 2, l / 2, 2.3]
  },
  // boat under a cover, on its trailer
  (S, F, q) => {
    const c = [
        [52, 84, 120],
        [70, 92, 78],
        [132, 134, 132],
        [60, 62, 66]
      ][floor(q(1) * 4)],
      L = 2.6 + q(2) * 0.5,
      st = [
        [-L, 0.86, 0.55, 1.45],
        [-L * 0.45, 0.98, 0.5, 1.75],
        [L * 0.2, 0.92, 0.52, 1.85],
        [L * 0.7, 0.55, 0.66, 1.6],
        [L, 0.06, 0.95, 1.25]
      ],
      uv = [
        [0, 0],
        [1, 0],
        [1, 0.3],
        [0, 0.3]
      ]
    for (let i = 0; i < 4; i++) {
      const [v, w, y, r] = st[i],
        [V, W, Y, R] = st[i + 1]
      for (const s of [-1, 1]) {
        const A = [F(s * w, y + 0.32, v), F(s * W, Y + 0.32, V), F(0, R, V), F(0, r, v)],
          B = [F(s * w * 0.55, y - 0.02, v), F(s * W * 0.5, Y - 0.05, V), F(s * W, Y + 0.32, V), F(s * w, y + 0.32, v)]
        const f = (p) => (s < 0 ? p : [p[1], p[0], p[3], p[2]])
        S.quad(f(A), uv, PLAIN, c)
        S.quad(f(B), uv, PLAIN, q(3) < 0.5 ? c : [214, 214, 210])
      }
    }
    S.quad([F(0.86, 0.87, -L), F(0.47, 0.53, -L), F(-0.47, 0.53, -L), F(-0.86, 0.87, -L)], uv, PLAIN, c)
    S.quad([F(-0.86, 0.87, -L), F(0, 1.45, -L), F(0, 1.45, -L), F(0.86, 0.87, -L)], uv, PLAIN, c)
    for (const s of [-1, 1]) S.box(F, s * 0.92 - 0.09, s * 0.92 + 0.09, -0.75, -0.17, 0.02, 0.6, PLAIN, [26, 26, 28])
    S.box(F, -0.95, 0.95, -0.5, -0.42, 0.28, 0.36, PLAIN, ZINC)
    S.box(F, -0.04, 0.04, -L * 0.6, L + 0.7, 0.36, 0.44, PLAIN, ZINC)
    S.box(F, -0.03, 0.03, L + 0.4, L + 0.46, 0, 0.4, PLAIN, ZINC)
    return [0.95, L, 1.6]
  },
  // caravan
  (S, F, q) => {
    const w = 1.1,
      L = 2.5,
      h = 2.5,
      c = [222, 222, 216],
      s = [
        [150, 60, 48],
        [70, 100, 130],
        [120, 122, 122],
        [96, 120, 90]
      ][floor(q(1) * 4)]
    const P = [
        [-L, 0.45],
        [-L, 2.3],
        [-L + 0.25, h],
        [L - 0.7, h],
        [L - 0.12, 1.75],
        [L, 0.45]
      ],
      uv = [
        [0, 0],
        [1, 0],
        [1, 0.3],
        [0, 0.3]
      ]
    for (let i = 0; i < 5; i++) {
      const [v, y] = P[i],
        [V, Y] = P[i + 1]
      S.quad([F(w, y, v), F(-w, y, v), F(-w, Y, V), F(w, Y, V)], uv, PLAIN, c)
    }
    for (const e of [-1, 1]) {
      const p = P.map(([v, y]) => F(e * w, y, v)),
        T = (a, b, d, g) => S.quad(e > 0 ? [p[a], p[b], p[d], p[g]] : [p[g], p[d], p[b], p[a]], uv, PLAIN, c)
      T(0, 1, 2, 3)
      T(0, 3, 4, 5)
      const X = (v0, v1, y0, y1, k) => S.box(F, e * w - 0.015, e * w + 0.015, v0, v1, y0, y1, PLAIN, k)
      X(-L + 0.05, L - 0.1, 0.95, 1.05, s)
      X(-L + 0.05, L - 0.08, 0.82, 0.88, s)
      X(-1.6, -0.5, 1.35, 1.95, [36, 40, 46])
      X(0.7, 1.7, 1.35, 1.9, [36, 40, 46])
      if (e > 0) X(-0.25, 0.35, 0.5, 2.2, [204, 204, 198])
      S.box(F, e * w - 0.1 * e - 0.09, e * w - 0.1 * e + 0.09, -0.35, 0.25, 0.02, 0.62, PLAIN, [26, 26, 28])
    }
    S.box(F, -0.8, 0.8, L - 0.16, L - 0.05, 1.05, 1.62, PLAIN, [36, 40, 46])
    S.box(F, -w + 0.05, w - 0.05, -L + 0.1, L - 0.1, 0.4, 0.5, PLAIN, DARK, 0, false)
    S.box(F, -0.05, 0.05, L - 0.1, L + 1.1, 0.42, 0.5, PLAIN, ZINC)
    S.box(F, -0.03, 0.03, L + 0.8, L + 0.86, 0, 0.45, PLAIN, ZINC)
    return [w, L, 2.4]
  },
  // wood store: a roof on posts, full of split logs
  (S, F, q) => {
    const w = 2.2 + q(1),
      d = 0.85,
      h = 1.7,
      c = WOODS[floor(q(2) * 7.99)]
    S.box(F, -w / 2 + 0.06, w / 2 - 0.06, -d / 2 + 0.05, d / 2 - 0.08, 0.1, 1.15 + q(3) * 0.4, PLANK, PINE, 200)
    for (const u of [-1, 1])
      for (const v of [-1, 1])
        S.box(
          F,
          (u * w) / 2 - 0.045,
          (u * w) / 2 + 0.045,
          (v * d) / 2 - 0.045,
          (v * d) / 2 + 0.045,
          -0.2,
          v > 0 ? h + 0.15 : h,
          PLAIN,
          c
        )
    S.sheet(
      [
        F(-w / 2 - 0.2, h + 0.22, d / 2 + 0.25),
        F(w / 2 + 0.2, h + 0.22, d / 2 + 0.25),
        F(w / 2 + 0.2, h, -d / 2 - 0.15),
        F(-w / 2 - 0.2, h, -d / 2 - 0.15)
      ],
      TIN,
      [70, 72, 74]
    )
    return [w / 2, d / 2, 1.7]
  },
  // arbour with six sides
  (S, F, q) => {
    const R = 1.45,
      c = q(1) < 0.5 ? WHITE : [RED, BROWN, GREY][floor(q(2) * 3)],
      P = Array.from({ length: 6 }, (_, i) => [R * sin(((i + 0.5) * PI) / 3), R * cos(((i + 0.5) * PI) / 3)])
    P.forEach(([u, v], i) => {
      const [a, b] = P[(i + 5) % 6]
      S.box(F, u - 0.05, u + 0.05, v - 0.05, v + 0.05, -0.3, 2.05, PLAIN, c)
      if (i) {
        S.wall(F, a, b, u, v, -0.05, 0.85, PLANK, c, 30)
        S.wall(F, u, v, a, b, -0.05, 0.85, PLANK, c, 30)
      }
      const e = 1.2,
        p = [F(a * e, 1.95, b * e), F(u * e, 1.95, v * e), F(0, 2.85, 0), F(0, 2.85, 0)]
      S.sheet(p, ROOF, TAR)
    })
    S.quad(
      [...P.slice(0, 4)].reverse().map(([u, v]) => F(u, 0.08, v)),
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1]
      ],
      PLANK,
      BROWN
    )
    S.quad(
      [P[3], P[4], P[5], P[0]].reverse().map(([u, v]) => F(u, 0.08, v)),
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1]
      ],
      PLANK,
      BROWN
    )
    return [1.2, 1.2, 2]
  },
  // raised beds
  (S, F, q) => {
    const n = 2 + (q(1) < 0.5 ? 1 : 0)
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 1.3
      S.box(F, u - 0.42, u + 0.42, -0.9, 0.9, -0.15, 0.36, PLANK, q(2) < 0.6 ? BROWN : GREY, 20, false)
      S.box(
        F,
        u - 0.36,
        u + 0.36,
        -0.84,
        0.84,
        0.2,
        0.42 + q(3 + i) * 0.3,
        LEAF,
        [
          [78, 110, 48],
          [96, 124, 60],
          [70, 96, 52]
        ][floor(q(6 + i) * 3)],
        30
      )
    }
    return [n * 0.65, 0.9, 0.5]
  }
]
// the gardens of the outer squares have twice as many things as those of the centre: about half of them go, and two of a kind never stand in one garden
const thin = (L) => {
  L.thin = true
  for (const k of ['table', 'grill', 'wood', 'tramp', 'barrow', 'kids', 'pot', 'lines'])
    if (L.yards[k]) {
      const K = []
      for (const v of L.yards[k])
        if (rnd(v[0], v[1]) > 0.45 && !K.some((q) => hypot(v[0] - q[0], v[1] - q[1]) < 16)) K.push(v)
      L.yards[k] = K
    }
}
// the file of a tile; works before the game has begun, so that the hedges are there when the trees are planted
export class YardFile {
  name = 'yard file'
  early = true
  constructor(O) {
    this.O = O
    this.has = fetch(URL_ + 'index.json')
      .then((r) => (r.ok && !/html/.test(r.headers.get('content-type') || '') ? r.json() : []))
      .then((l) => new Set(l))
      .catch(() => new Set())
  }
  async add(t) {
    if (t.kind === 't' && t.life?.yards && !t.life.thin) thin(t.life)
    const k = `${t.ti}_${t.tj}`
    if (t.kind !== 't' || !t.life || !(await this.has).has(k)) return
    const J = await fetch(URL_ + k + '.json')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
    if (!J || t.dead) return
    t.yard = J
    const h = J.h,
      L = t.life,
      n0 = L.nt || 0,
      n = h ? min(h.length / 5, 2048 - n0) : 0
    if (n <= 0) return
    const b = new Uint8Array((n0 + n) * 10),
      D = new DataView(b.buffer)
    if (n0) b.set(L.trees.subarray(0, n0 * 10))
    for (let i = 0; i < n; i++) {
      const o = (n0 + i) * 10,
        x = min(255.9, h[i * 5] / 10),
        z = min(255.9, h[i * 5 + 1] / 10)
      D.setUint16(o, x * 16, true)
      D.setUint16(o + 2, z * 16, true)
      b[o + 4] = (h[i * 5 + 2] / 10 + 0.12) * 7
      b[o + 5] = 1.1 * 25
      b[o + 6] = 6
      b[o + 7] = h[i * 5 + 3]
      b[o + 8] = h[i * 5 + 4] & 7
      b[o + 9] = (x * 7.3 + z * 3.1) & 255
    }
    L.trees = b
    L.nt = n0 + n
  }
}
export class Yards {
  name = 'yards'
  constructor(O) {
    this.O = O
    this.n = 0
  }
  async wait() {
    await until(() => this.O.G.solids.state === 'ready')
  }
  async add(t) {
    const J = t.yard
    if (!J || (!J.f && !J.o)) return
    const S = new Shape(t),
      K = this.O.G.solids,
      ids = (t.yardIds = [])
    K.log = ids
    let t0 = performance.now()
    const rest = async () => {
      if (performance.now() - t0 > 3) {
        K.log = null
        await pause()
        K.log = ids
        t0 = performance.now()
      }
    }
    for (const f of J.f || []) {
      this.fence(S, t, f, K)
      await rest()
    }
    for (const [k, x, z, a, s] of J.o || []) {
      const q = (i) => rnd(s * 1.7 + i * 3.3, x + i),
        F0 = { x, z, a, y: 0 },
        F = S.at(F0)
      let lo = 1e9
      for (const u of [-1, 0, 1])
        for (const v of [-1, 0, 1]) {
          const p = F(u * 1.1, 0, v * 1.3)
          lo = min(lo, t.ground(p[0], p[2]))
        }
      F0.y = lo + 0.05
      const r = MAKE[k]?.(S, S.at(F0), q)
      if (r) K.add(3, x, z, a, r[0], r[1], 0.02, F0.y - 0.5, F0.y + r[2])
      await rest()
    }
    K.log = null
    const m = S.mesh(this.O.buildMat)
    if (!m || t.dead) return
    t.yardM = m
    await prime(this.O.r, [m.geometry], this.O.lane)
  }
  fence(S, t, [k_, h, ...p], K) {
    const k = k_ % 10,
      ink = floor(k_ / 10),
      r = rnd(p[0], p[1]),
      c = k === 6 ? (ink < 5 ? GREEN : DARK) : WOODS[ink],
      G = (q) => t.ground(q[0], q[1]),
      leaf = (A, B, a, b, y0, y1, d, s, run, g) =>
        S.both(
          [
            [A[0], a + y0, A[1]],
            [B[0], b + y0, B[1]],
            [B[0], b + y1, B[1]],
            [A[0], a + y1, A[1]]
          ],
          d === BARS
            ? [
                [run * 2.2, 0],
                [(run + g) * 2.2, 0],
                [(run + g) * 2.2, 1],
                [run * 2.2, 1]
              ]
            : [
                [run / 4, y0 / 9],
                [(run + g) / 4, y0 / 9],
                [(run + g) / 4, y1 / 9],
                [run / 4, y1 / 9]
              ],
          d,
          c,
          s
        ),
      post = (x, z, a, w, y0, y1) => S.box(S.at({ x, z, a, y: 0 }), -w, w, -w, w, y0, y1, PLAIN, c)
    if (k === 7) {
      const A = [p[0], p[1]],
        B = [p[2], p[3]],
        l = hypot(B[0] - A[0], B[1] - A[1]),
        a = atan2(B[0] - A[0], B[1] - A[1]),
        two = l > 2.2,
        w = (two ? l / 2 : l) - 0.12,
        op = r < 0.3 ? 0 : 1.2 + r * 0.5
      for (const q of [A, B]) {
        post(q[0], q[1], a, 0.07, G(q) - 0.3, G(q) + h + 0.18)
        K.add(2, q[0], q[1], 0, 0, 0, 0.08, G(q) - 0.4, G(q) + h + 0.1)
      }
      for (const [q, b] of two
        ? [
            [A, a + op],
            [B, a + PI - op]
          ]
        : [[A, a + op]]) {
        const E = [q[0] + sin(b) * w, q[1] + cos(b) * w],
          y = G(q) + 0.06
        for (const [e, f] of h > 1.3
          ? [[0, 1]]
          : [
              [0.08, 0.26],
              [0.4, 0.58],
              [0.76, 0.96]
            ])
          leaf(q, E, y, y, e * h, f * h, PLANK, 7, 0, w)
        post(E[0], E[1], b, 0.035, y + 0.02, y + h)
        K.line(0, q[0], q[1], E[0], E[1], y - 0.3, y - 0.3, y + h, y + h, 0.04)
      }
      return
    }
    let run = 0
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i],
        dz = p[i + 3] - p[i + 1],
        l = hypot(dx, dz)
      if (l < 0.1) continue
      const m = max(1, ceil(l / 2.4)),
        a = atan2(dx, dz),
        g = l / m
      for (let j = 0; j < m; j++) {
        const A = [p[i] + (dx * j) / m, p[i + 1] + (dz * j) / m],
          B = [p[i] + (dx * (j + 1)) / m, p[i + 1] + (dz * (j + 1)) / m],
          ha = G(A),
          hb = G(B)
        if (k === 4)
          for (const [e, f] of [
            [0.1, 0.27],
            [0.42, 0.59],
            [0.76, 0.94]
          ])
            leaf(A, B, ha, hb, e * h, f * h, PLANK, 7, run, g)
        else if (k === 5) leaf(A, B, ha, hb, 0.07, h, PLANK, floor(r * 200), run, g)
        else leaf(A, B, ha, hb, -0.05, h, BARS, 0, run, g)
        if (k !== 6) {
          post(A[0], A[1], a, 0.045, ha - 0.25, ha + h + 0.03)
          if (j === m - 1 && i + 5 >= p.length) post(B[0], B[1], a, 0.045, hb - 0.25, hb + h + 0.03)
        }
        K.line(k === 5 ? 1 : 0, A[0], A[1], B[0], B[1], ha - 0.4, hb - 0.4, ha + h, hb + h, 0.05)
        run += g
      }
    }
  }
  show(t) {
    if (t.yardM) {
      this.O.group.add(t.yardM)
      this.n = 14
    }
  }
  hide(t) {
    for (const i of t.yardIds || []) this.O.G.solids.drop(i)
    t.yardIds = null
    if (t.yardM) {
      t.yardM.removeFromParent()
      t.yardM.geometry.dispose()
      t.yardM = null
    }
    t.yard = null
  }
  update() {
    if (++this.n % 15) return
    const c = this.O.cam.position,
      h = c.y - (this.O.W.ground(c.x, c.z) || 0)
    for (const t of this.O.tiles.values())
      if (t.yardM && t.state === 'shown')
        t.yardM.visible =
          hypot(max(t.x0 - c.x, c.x - t.x0 - 256, 0), max(t.z0 - c.z, c.z - t.z0 - 256, 0)) < (LOW ? 130 : 250) &&
          h < 220
  }
}
