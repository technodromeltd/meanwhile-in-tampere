import * as THREE from 'three'
import { Geo, mesh, COL, sm } from './parkkit.js'
// Two more rides that move by themselves: the swinging ship Viikinkilaiva and the log boats of Tukkijoki. Both lie where OpenStreetMap has them.
const { sin, cos, hypot, min, max, abs, floor, ceil, round, PI, exp, atan2, sqrt } = Math,
  M4 = THREE.Matrix4,
  V3 = THREE.Vector3
// ---- Tukkijoki: the course of the channel, from the lower pond up the lift, through the upper ponds and down two drops
export const LOG = [
  [-977.8, -832.5],
  [-979.5, -832.1],
  [-981.1, -831.2],
  [-982.5, -829.6],
  [-983.4, -827.4],
  [-987, -811.3],
  [-997.8, -766.5],
  [-1001.2, -752],
  [-1002.8, -744.6],
  [-1002.9, -743],
  [-1002.2, -740.6],
  [-1001.1, -739],
  [-999.5, -737.4],
  [-996.6, -735.7],
  [-968.8, -721.6],
  [-955.1, -714.9],
  [-953.4, -714.3],
  [-951.2, -713.9],
  [-949.4, -714.1],
  [-947.6, -714.7],
  [-945.8, -716.1],
  [-944.6, -718],
  [-944, -720.3],
  [-944.2, -722.8],
  [-945, -724.6],
  [-946.2, -726.2],
  [-955.5, -732.1],
  [-957.7, -733.1],
  [-960.1, -733.8],
  [-963, -734.4],
  [-976.3, -737.1],
  [-979.4, -738.1],
  [-983, -739.8],
  [-987, -742.1],
  [-989.5, -744.1],
  [-991, -746.1],
  [-991.8, -747.9],
  [-992.3, -750.1],
  [-992.1, -752.1],
  [-991.3, -754.1],
  [-990.1, -755.4],
  [-988.5, -756.3],
  [-986.4, -756.7],
  [-984, -756.4],
  [-981.1, -755.5],
  [-970.2, -751.2],
  [-967.8, -750.3],
  [-965.9, -749.9],
  [-963.5, -749.7],
  [-961.3, -749.8],
  [-946.7, -751.4],
  [-944.7, -751.3],
  [-943.1, -750.8],
  [-941.8, -750.3],
  [-940.5, -749.4],
  [-930.4, -739.7],
  [-928.6, -738],
  [-926.8, -737.2],
  [-924.9, -736.9],
  [-923.1, -737.1],
  [-921.4, -738],
  [-919.7, -739.1],
  [-918.3, -741],
  [-917.7, -742.6],
  [-917.6, -744.5],
  [-918, -746.6]
]
const LV = [
  [0, 97.94],
  [14, 97.94],
  [17, 98.06],
  [63, 107.25],
  [67, 107.3],
  [73, 106.74],
  [176, 106.74],
  [186, 103.34],
  [283, 103.34],
  [292, 101.42],
  [999, 101.42]
]
export function river(ds = 0.5) {
  const S = [0]
  for (let i = 1; i < LOG.length; i++) S.push(S[i - 1] + hypot(LOG[i][0] - LOG[i - 1][0], LOG[i][1] - LOG[i - 1][1]))
  const L = S.at(-1),
    n = floor(L / ds),
    at = (s) => {
      s = min(L, max(0, s))
      let i = 1
      while (i < S.length - 1 && S[i] < s) i++
      const t = (s - S[i - 1]) / (S[i] - S[i - 1])
      return [LOG[i - 1][0] + (LOG[i][0] - LOG[i - 1][0]) * t, LOG[i - 1][1] + (LOG[i][1] - LOG[i - 1][1]) * t]
    },
    raw = (s) => {
      let i = 1
      while (LV[i][0] < s) i++
      const [a, p] = LV[i - 1],
        [b, q] = LV[i]
      return p + (q - p) * ((s - a) / (b - a))
    },
    y = (s) => (raw(s - 1) + raw(s - 0.5) + raw(s) + raw(s + 0.5) + raw(s + 1)) / 5
  const P = []
  let T = 0,
    v = 1.5
  for (let i = 0; i <= n; i++) {
    const s = i * ds,
      a = at(s - 1.1),
      b = at(s + 1.1),
      c = at(s),
      l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
      g = y(s) - y(s + ds),
      x = (a[0] + b[0] + 2 * c[0]) / 4,
      z = (a[1] + b[1] + 2 * c[1]) / 4
    if (g > 0.004) v = min(7.5, sqrt(v * v + 2 * 9.81 * g * 0.7))
    else v += ((g < -0.02 ? 1.25 : 1.7) - v) * 0.055
    T += ds / v
    P.push({ x, z, y: y(s), tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, g, t: T })
  }
  return { P, L, n, ds, T }
}
// the ground must not stand above the channel: put(column, row, height) for the points of the 4 m net beside it
export function bed(W, put) {
  const {
      H,
      meta: { x0, z0, nx, cell }
    } = W,
    P = river().P,
    m = new Map()
  for (let i = 0; i < P.length; i += 2) {
    const p = P[i]
    for (let b = ceil((p.z - 7.5 - z0) / cell); b <= (p.z + 7.5 - z0) / cell; b++)
      for (let a = ceil((p.x - 7.5 - x0) / cell); a <= (p.x + 7.5 - x0) / cell; a++) {
        const d = hypot(x0 + a * cell - p.x, z0 + b * cell - p.z),
          k = b * nx + a,
          lim = p.y - 0.15 + max(0, d - 5.4) * 1.3
        if (d < 7.4 && (m.get(k) ?? H[k]) > lim) m.set(k, lim)
      }
  }
  for (const [k, y] of m) put(k % nx, floor(k / nx), y)
}
export function logs(f, G) {
  const { W, P: props } = f,
    R = river(),
    P = R.P,
    wall = [0.052, 0.045, 0.04],
    rim = [0.1, 0.085, 0.07],
    wat = [0.045, 0.075, 0.085],
    foam = [0.62, 0.68, 0.7],
    w = 0.98,
    wood = [0.2, 0.1, 0.045],
    bark = [0.13, 0.062, 0.028],
    h = (x, z) => W.ground(x, z, W.height(x, z) + 0.5)
  // where Tornado passes below, the channel is a bridge: no walls down to the ground and no posts there
  const tor = f.park.tornado?.c,
    over = (p) => {
      if (p.br === undefined) p.br = !!tor && tor.P.some((q) => q.y < p.y + 1 && hypot(q.x - p.x, q.z - p.z) < 4.2)
      return p.br
    }
  // channel: two dark walls with a rim and the water between them, white on the drops
  const S = 2,
    q = (p, l, y) => [p.x - p.tz * l, y, p.z + p.tx * l]
  for (let i = 0; i + S < P.length; i += S) {
    const a = P[i],
      b = P[i + S],
      lo = (p, l) => {
        const y = h(p.x - p.tz * l, p.z + p.tx * l) - 0.3
        return y < p.y - 1.4 && over(p) ? p.y - 0.8 : min(p.y - 0.8, y)
      }
    for (const s of [-1, 1]) {
      const u = s * w,
        o = s * (w + 0.09),
        A = a.y + 0.28,
        B = b.y + 0.28
      G.quad(q(a, u, a.y - 0.4), q(b, u, b.y - 0.4), q(b, u, B), q(a, u, A), wall, 0, true)
      G.quad(q(a, o, lo(a, o)), q(b, o, lo(b, o)), q(b, o, B), q(a, o, A), wall, 0, true)
      s > 0
        ? G.quad(q(a, u, A), q(b, u, B), q(b, o, B), q(a, o, A), rim)
        : G.quad(q(a, o, A), q(b, o, B), q(b, u, B), q(a, u, A), rim)
    }
    const d = a.g > 0.02 ? 1 : P[max(0, i - 14)].g > 0.02 ? 0.55 : 0,
      n = 0.5 + 0.5 * sin(i * 1.7),
      c = wat.map((v, j) => v + (foam[j] - v) * d * (0.55 + 0.45 * n))
    const pond = [a, b].every((p) => [-w, 0, w].every((l) => abs(W.water(p.x - p.tz * l, p.z + p.tx * l) - p.y) < 0.14))
    if (!pond || d) {
      const k = G.k,
        C = a.g < -0.02 ? [0.09, 0.075, 0.06] : c,
        W1 = (p, l, j) => {
          const e = q(p, l, p.y),
            u = 0.5 * sin(j * 1.9 + l * 2),
            v = 0.5 * cos(j * 2.7 - l),
            r = hypot(u, v, 1)
          G.v(e[0], e[1], e[2], u / r, 1 / r, v / r, C, 0)
        }
      W1(a, -w, i)
      W1(a, w, i)
      W1(b, w, i + S)
      W1(b, -w, i + S)
      G.i.push(k, k + 1, k + 2, k, k + 2, k + 3)
    }
    if (a.g < -0.02 && i % 4 === 0)
      for (const l of [-0.3, 0.3])
        G.box(0.09, 0.05, 0.9, a.x - a.tz * l, a.y + 0.03, a.z + a.tx * l, COL.dark, 0, atan2(a.tx, a.tz))
  }
  // supports where it runs above the ground
  for (let i = 8; i < P.length - 8; i += 8) {
    const p = P[i],
      y = h(p.x, p.z)
    if (p.y - y < 1.1 || over(p)) continue
    for (const l of [-0.8, 0.8]) {
      const e = q(p, l, 0)
      G.rod([e[0], y - 0.6, e[2]], [e[0], p.y - 0.6, e[2]], 0.09, 6, wood)
    }
  }
  // two plank houses over the channel: the boats come out of the first and go into the second
  house(G, P[7], h, wood)
  house(G, P[P.length - 8], h, wood)
  // a boat like a hollow log: x right, y up, z ahead, 0 on the water line
  const g = new Geo(),
    st = [
      [-1.72, 0.36, 0.3],
      [-1.5, 0.56, 0.5],
      [-0.6, 0.62, 0.52],
      [0.7, 0.62, 0.52],
      [1.45, 0.55, 0.54],
      [1.78, 0.36, 0.42]
    ],
    ring = ([z, r, t]) => {
      const L = []
      for (let i = 0; i <= 8; i++) {
        const a = PI + (i / 8) * PI
        L.push([cos(a) * r, 0.18 + sin(a) * 0.42 + (i === 0 || i === 8 ? t - 0.18 : 0), z])
      }
      return L
    }
  for (let k = 0; k + 1 < st.length; k++) {
    const A = ring(st[k]),
      B = ring(st[k + 1])
    for (let i = 0; i < 8; i++) {
      const c = bark.map((v) => v * (0.8 + (0.5 * ((i * 7 + k * 3) % 3)) / 2))
      G2(g, A[i], A[i + 1], B[i + 1], B[i], c)
    }
  }
  for (const [k, s] of [
    [0, -1],
    [5, 1]
  ]) {
    const A = ring(st[k]),
      m = [0, 0.1, st[k][0] + s * 0.02]
    for (let i = 0; i < 8; i++) G2(g, A[i], A[i + 1], m, m, [0.34, 0.2, 0.09])
  }
  g.box(1.02, 0.04, 2.9, 0, 0.02, -0.02, [0.12, 0.1, 0.08])
  for (const s of [-1, 1])
    g.tube(
      [
        [s * 0.42, 0.52, -1.5],
        [s * 0.57, 0.53, -0.6],
        [s * 0.57, 0.53, 0.7],
        [s * 0.45, 0.55, 1.42]
      ],
      0.05,
      6,
      [0.72, 0.68, 0.58]
    )
  g.box(0.95, 0.07, 0.16, 0, 0.6, 1.36, COL.dark)
  for (const z of [-1.15, -0.2]) {
    g.box(0.8, 0.12, 0.4, 0, 0.16, z, [0.1, 0.08, 0.06])
    g.box(0.8, 0.42, 0.08, 0, 0.42, z - 0.26, [0.1, 0.08, 0.06])
  }
  const N = 6,
    m = mesh(props, g.build(), N, null, { far: 340 }),
    F = Array.from({ length: N }, () => new M4()),
    x = new V3(),
    y = new V3(),
    z = new V3(),
    sit = []
  for (let i = 0; i < N; i++)
    for (const zz of i % 3 === 1 ? [-0.2] : [-1.1, -0.15])
      sit.push([F[i], 0, -0.22, zz, 0, { child: zz > -0.5 && i % 2 === 0 }])
  let T = 0
  const put = (dt, shut) => {
    if (!shut) T += dt
    for (let i = 0; i < N; i++) {
      const t = ((T / R.T + i / N) % 1) * R.T
      let a = 0,
        b = P.length - 1
      while (b - a > 1) {
        const c = (a + b) >> 1
        P[c].t < t ? (a = c) : (b = c)
      }
      const p = P[a],
        e = P[b],
        k = (t - p.t) / (e.t - p.t || 1),
        u = P[max(0, a - 3)],
        v = P[min(P.length - 1, b + 3)]
      z.set(v.x - u.x, v.y - u.y, v.z - u.z).normalize()
      x.set(0, 1, 0).cross(z).normalize()
      y.crossVectors(z, x)
      const bob = shut ? 0 : 0.025 * sin(T * 2.1 + i * 2)
      F[i]
        .makeBasis(x, y, z)
        .setPosition(p.x + (e.x - p.x) * k, p.y + (e.y - p.y) * k + 0.1 + bob, p.z + (e.z - p.z) * k)
      m.setMatrixAt(i, F[i])
    }
  }
  put(0.01, false)
  return { m, put, sit, x: -965, z: -765 }
}
const G2 = (g, a, b, c, d, col) => g.quad(a, b, c, d, col, 0, true)
function house(G, p, h, wood) {
  const a = atan2(p.tx, p.tz),
    c = cos(a),
    s = sin(a),
    at = (u, v) => [p.x + c * u + s * v, p.z - s * u + c * v],
    y = p.y,
    red = [0.28, 0.05, 0.035]
  for (const u of [-1.45, 1.45]) {
    const [x, z] = at(u, 0),
      b = min(y - 0.4, h(x, z) - 0.3)
    G.box(0.12, y + 2 - b, 5, x, (y + 2 + b) / 2, z, red, 0, a)
  }
  for (const v of [-2.45, 2.45]) {
    const [x, z] = at(0, v)
    G.box(3, 0.5, 0.1, x, y + 1.95, z, red, 0, a)
  }
  {
    const [x, z] = at(0, 0)
    G.box(2.7, 0.05, 4.8, x, y + 2.05, z, [0.04, 0.035, 0.03], 0, a)
  }
  for (const u of [-1, 1]) {
    const A = at(u * 1.95, -2.9),
      B = at(u * 1.95, 2.9),
      C = at(0, 2.9),
      D = at(0, -2.9)
    G.quad(
      [A[0], y + 2, A[1]],
      [B[0], y + 2, B[1]],
      [C[0], y + 3, C[1]],
      [D[0], y + 3, D[1]],
      [0.09, 0.085, 0.08],
      0,
      true
    )
  }
  for (const v of [-2.46, 2.46]) {
    const A = at(-1.5, v),
      B = at(1.5, v),
      C = at(0, v)
    G.quad([A[0], y + 2, A[1]], [B[0], y + 2, B[1]], [C[0], y + 2.9, C[1]], [C[0], y + 2.9, C[1]], red, 0, true)
  }
  void wood
}
// ---- Viikinkilaiva: a ship that swings between two pairs of legs; origin of the ship is the axle, z along the ship
export function ship(f, G) {
  const { W, P } = f,
    X = -1019.4,
    Z = -841.2,
    A = atan2(6.8, 15.9),
    HT = 9.2,
    DN = 7.6,
    y0 = W.ground(X, Z, W.height(X, Z) + 1),
    c = cos(A),
    s = sin(A),
    at = (u, v) => [X + c * u + s * v, Z - s * u + c * v],
    red = [0.5, 0.045, 0.035],
    plank = [0.2, 0.095, 0.04],
    gold = COL.yellow
  if (W.inside(X, Z, y0 + 1)) return null
  const p3 = (u, y, v) => {
    const [x, z] = at(u, v)
    return [x, y, z]
  }
  for (const u of [-2.55, 2.55]) {
    for (const v of [-4.6, 4.6]) {
      const g = W.height(...at(u * 1.25, v))
      G.rod(p3(u * 1.25, g - 0.6, v), p3(u, y0 + HT, 0), 0.2, 10, red, 0, 0.17)
      G.lathe(
        [
          [0.45, -0.5],
          [0.45, 0.2],
          [0, 0.2]
        ],
        10,
        ...p3(u * 1.25, g, v),
        COL.concrete
      )
    }
    G.rod(p3(u * 1.12, y0 + HT * 0.5, -2.3), p3(u * 1.12, y0 + HT * 0.5, 2.3), 0.11, 8, red)
  }
  G.rod(p3(-2.9, y0 + HT, 0), p3(2.9, y0 + HT, 0), 0.16, 12, COL.steel, 0, 0.16, true)
  G.box(4.2, 2.4, 11, X, y0 - 1.03, Z, [0.3, 0.3, 0.29], 0, A)
  for (const u of [-4.3, 4.3]) {
    for (let v = -7; v <= 7; v += 1.75) {
      const [x, z] = at(u, v),
        g = W.height(x, z)
      G.rod([x, g, z], [x, g + 1.05, z], 0.03, 6, COL.steel)
      if (v < 7) {
        const [x1, z1] = at(u, v + 1.75),
          g1 = W.height(x1, z1)
        for (const q of [1.05, 0.55]) G.rod([x, g + q, z], [x1, g1 + q, z1], 0.022, 5, COL.steel)
        W.solid?.line?.(0, x, z, x1, z1, g, g1, g + 1.05, g1 + 1.05, 0.04)
      }
    }
  }
  for (const v of [-7, 7])
    for (let i = 0; i < 4; i++) {
      const [x, z] = at(-4.3 + i * 2.15, v),
        [x1, z1] = at(-2.15 + i * 2.15, v),
        g = W.height(x, z),
        g1 = W.height(x1, z1)
      if (i) G.rod([x, g, z], [x, g + 1.05, z], 0.03, 6, COL.steel)
      for (const q of [1.05, 0.55]) G.rod([x, g + q, z], [x1, g1 + q, z1], 0.022, 5, COL.steel)
      W.solid?.line?.(0, x, z, x1, z1, g, g1, g + 1.05, g1 + 1.05, 0.04)
    }
  const g = new Geo(),
    n = 14,
    sec = (i) => {
      const z = -6.2 + (i / n) * 12.4,
        t = abs(z) / 6.2,
        hw = 1.28 * sqrt(max(0.02, 1 - t ** 3.2)),
        k = -DN + 1.5 * t ** 2.4,
        top = k + 1.35 + 0.75 * t ** 3
      return [
        [-hw, top, z],
        [-hw * 0.93, k + 0.65, z],
        [-hw * 0.55, k + 0.12, z],
        [0, k, z],
        [hw * 0.55, k + 0.12, z],
        [hw * 0.93, k + 0.65, z],
        [hw, top, z]
      ]
    }
  for (let i = 0; i < n; i++) {
    const a = sec(i),
      b = sec(i + 1)
    for (let j = 0; j < 6; j++)
      g.quad(a[j], a[j + 1], b[j + 1], b[j], j === 0 || j === 5 ? [0.34, 0.17, 0.07] : plank, 0, true)
    g.rod(a[0], b[0], 0.05, 5, gold)
    g.rod(a[6], b[6], 0.05, 5, gold)
    if (i > 1 && i < n - 2)
      for (const q of [0, 6]) {
        const m = a[q],
          S = q ? 1 : -1
        g.hull(
          [m[0] + S * 0.05, m[1] - 0.32, m[2] + 0.44],
          [0.03, 0, 0],
          [0, 0.27, 0],
          [0, 0, 0.27],
          [red, gold, [0.05, 0.14, 0.32]][i % 3]
        )
      }
  }
  g.box(2.1, 0.06, 9.2, 0, -DN + 0.42, 0, [0.14, 0.1, 0.07])
  for (const q of [-1, 1]) {
    const T = [
      [0, -DN + 2.3, q * 6.0],
      [0, -DN + 3.1, q * 6.75],
      [0, -DN + 4.0, q * 6.95],
      [0, -DN + 4.6, q * 6.7]
    ]
    g.tube(T, [0.2, 0.17, 0.15, 0.17], 8, gold)
    g.hull([0, -DN + 4.78, q * 7.0], [0.16, 0, 0], [0, 0.17, 0.03], [0, -0.07, 0.42], gold)
    for (const e of [-1, 1]) {
      g.box(0.05, 0.07, 0.07, e * 0.16, -DN + 4.88, q * 7.05, red)
      g.rod([e * 0.1, -DN + 4.92, q * 6.75], [e * 0.2, -DN + 5.25, q * 6.5], 0.045, 5, red, 0, 0.01)
    }
  }
  for (const x of [-1.18, 1.18]) for (const z of [-2.7, 2.7]) g.rod([x, -DN + 1.3, z], [x * 1.05, 0, 0], 0.09, 8, red)
  g.rod([-1.5, 0, 0], [1.5, 0, 0], 0.24, 12, red, 0, 0.24, true)
  g.rod([-1.24, -DN * 0.52, -1.35], [-1.24, -DN * 0.52, 1.35], 0.06, 6, red)
  g.rod([1.24, -DN * 0.52, -1.35], [1.24, -DN * 0.52, 1.35], 0.06, 6, red)
  const sit = [],
    M = new M4(),
    k = [1.15, 2.2, 3.25, 4.2]
  for (const q of [-1, 1])
    for (const z of k) {
      const y = -DN + 0.45 + 0.12 * (z / 4.2) ** 2
      g.box(1.9, 0.1, 0.42, 0, y + 0.42, q * z, [0.09, 0.07, 0.06])
      g.box(1.9, 0.6, 0.08, 0, y + 0.72, q * (z + 0.27), [0.09, 0.07, 0.06])
      g.rod([-1.05, y + 0.95, q * (z - 0.42)], [1.05, y + 0.95, q * (z - 0.42)], 0.03, 6, gold)
      for (const x of [-0.5, 0.45])
        if ((z * 10 + x * 7 + q * 3) % 4 > 0.9)
          sit.push([M, x, y + 0.02, q * z, q > 0 ? PI : 0, { child: x > 0 && z > 3 }])
    }
  const m = mesh(P, g.build(), 1, null, { far: 700 }),
    R = new M4().makeRotationY(A).setPosition(X, y0 + HT, Z),
    Q = new M4()
  let t = 20,
    k0 = 0,
    ph = 0
  const put = (dt, shut) => {
    t += dt
    const q = t % 78,
      g = shut ? 0 : sm(q / 16) * sm((58 - q) / 12)
    k0 += (g - k0) * min(1, dt * 1.5)
    if (shut && k0 < 0.004) k0 = 0
    ph += dt * 1.12
    M.multiplyMatrices(R, Q.makeRotationX(k0 * 1.02 * sin(ph)))
    m.setMatrixAt(0, M)
  }
  put(0.01, false)
  return {
    m,
    put,
    sit,
    x: X,
    z: Z,
    y: y0,
    F: M,
    gate: [...at(-6, 0), A + PI / 2],
    open: () => t % 78 > 58 && k0 < 0.02,
    wait: () => (t % 78 < 58 ? 59 - (t % 78) : 1),
    go: () => {
      t += max(0, 74 - (t % 78))
    }
  }
}
void round
void exp
