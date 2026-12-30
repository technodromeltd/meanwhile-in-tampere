import * as THREE from 'three'
import { mesh, Geo, COL, sm } from './parkkit.js'
// Vauhtimato, the children's roller coaster: its course is read from the city model (centre line of the rough rails there), the train is a green worm that runs three rounds and stands at the platform.
const { sin, cos, PI, hypot, min, max, floor, ceil, sqrt, abs, atan2 } = Math,
  V3 = THREE.Vector3,
  M4 = THREE.Matrix4
export function worm(f, G, P, o) {
  const C = new THREE.CatmullRomCurve3(
      P.map((p) => new V3(...p)),
      true,
      'centripetal'
    ),
    L = C.getLength(),
    N = ceil(L / 0.4),
    Q = C.getSpacedPoints(N),
    n = N,
    up = new V3(0, 1, 0),
    at = (s, p, t) => {
      const q = ((((s % L) + L) % L) / L) * n,
        i = floor(q) % n,
        j = (i + 1) % n,
        k = q - floor(q),
        h = Q[(i + n - 1) % n],
        g = Q[(j + 1) % n]
      p.lerpVectors(Q[i], Q[j], k)
      t.set(
        lerp3(Q[j].x - h.x, g.x - Q[i].x, k),
        lerp3(Q[j].y - h.y, g.y - Q[i].y, k),
        lerp3(Q[j].z - h.z, g.z - Q[i].z, k)
      ).normalize()
    }
  const rail = [0.1, 0.32, 0.12],
    post = [0.62, 0.64, 0.6],
    p = new V3(),
    t = new V3(),
    r = new V3(),
    A = [],
    B = [],
    S = []
  for (let i = 0; i <= n; i++) {
    at((i * L) / n, p, t)
    r.crossVectors(t, up).normalize()
    A.push([p.x + r.x * 0.34, p.y, p.z + r.z * 0.34])
    B.push([p.x - r.x * 0.34, p.y, p.z - r.z * 0.34])
    S.push([p.x, p.y - 0.24, p.z])
  }
  G.tube(A, 0.04, 8, rail)
  G.tube(B, 0.04, 8, rail)
  G.tube(S, 0.085, 9, rail)
  for (let i = 0; i < n; i += 2) G.rod(A[i], B[i], 0.022, 5, rail)
  for (let i = 0; i < n; i += 2) {
    G.rod(A[i], S[i], 0.02, 4, rail)
    G.rod(B[i], S[i], 0.02, 4, rail)
  }
  for (let s = 0; s < L; s += 4.2) {
    at(s, p, t)
    r.crossVectors(t, up).normalize()
    const y = f.W.height(p.x, p.z)
    if (p.y - y < 0.7) continue
    G.rod([p.x, y - 0.2, p.z], [p.x, p.y - 0.28, p.z], 0.07, 9, post)
    G.lathe(
      [
        [0.22, 0],
        [0.22, 0.08],
        [0, 0.1]
      ],
      10,
      p.x,
      y,
      p.z,
      COL.concrete
    )
  }
  // cars: a rounded segment, light belly, seat; the head with its eyes in front
  const g = new Geo(),
    gr = [0.2, 0.5, 0.06],
    be = [0.72, 0.62, 0.12],
    X = 0.44,
    prof = [
      [-0.62, 0.1, 0.5],
      [-0.5, 0.05, 0.72],
      [-0.1, 0.02, 0.6],
      [0.35, 0.02, 0.56],
      [0.6, 0.06, 0.66],
      [0.68, 0.12, 0.52]
    ]
  for (let i = 0; i + 1 < prof.length; i++) {
    const [z0, a0, b0] = prof[i],
      [z1, a1, b1] = prof[i + 1],
      m0 = a0 + (b0 - a0) * 0.45,
      m1 = a1 + (b1 - a1) * 0.45
    for (const s of [-1, 1]) {
      g.quad([s * X * 0.86, a0, z0], [s * X * 0.86, a1, z1], [s * X, m1, z1], [s * X, m0, z0], be, 0, true)
      g.quad([s * X, m0, z0], [s * X, m1, z1], [s * X * 0.96, b1, z1], [s * X * 0.96, b0, z0], gr, 0, true)
    }
    g.quad([X * 0.86, a0, z0], [-X * 0.86, a0, z0], [-X * 0.86, a1, z1], [X * 0.86, a1, z1], [0.1, 0.1, 0.1], 0, true)
  }
  for (const [z0, a, b] of [prof[0], prof[5]])
    g.quad([-X * 0.9, a, z0], [X * 0.9, a, z0], [X * 0.96, b, z0], [-X * 0.96, b, z0], gr, 0, true)
  g.box(0.78, 0.2, 0.4, 0, 0.24, -0.26, [0.4, 0.05, 0.03])
  g.box(0.78, 0.42, 0.08, 0, 0.5, -0.47, [0.4, 0.05, 0.03])
  g.rod([-0.42, 0.62, 0.12], [0.42, 0.62, 0.12], 0.02, 7, COL.steel)
  for (const s of [-1, 1])
    for (const z of [-0.36, 0.42]) {
      const k = g.k
      g.lathe(
        [
          [0, -0.03],
          [0.09, -0.03],
          [0.09, 0.03],
          [0, 0.03]
        ],
        10,
        0,
        0,
        0,
        [0.06, 0.06, 0.06]
      )
      for (let i = k; i < g.k; i++) {
        const q = i * 3,
          y = g.p[q + 1],
          x = g.p[q]
        g.p[q] = y + s * 0.34
        g.p[q + 1] = x + 0.06
        g.p[q + 2] += z
        const a = g.n[q]
        g.n[q] = g.n[q + 1]
        g.n[q + 1] = a
      }
    }
  const h = new Geo(),
    ball = (x, y, z, R, c, e = 0, sy = 1) => {
      const P = []
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * PI
        P.push([sin(a) * R, -cos(a) * R * sy])
      }
      h.lathe(P, 16, x, y, z, c, e)
    }
  ball(0, 0.62, 0.1, 0.56, gr, 0, 0.92)
  ball(0, 0.42, 0.42, 0.34, be, 0, 0.7)
  for (const s of [-1, 1]) {
    ball(s * 0.23, 0.98, 0.42, 0.17, [0.85, 0.85, 0.83])
    ball(s * 0.235, 0.99, 0.55, 0.075, [0.01, 0.01, 0.012])
    h.tube(
      [
        [s * 0.16, 1.1, 0],
        [s * 0.24, 1.38, -0.04],
        [s * 0.33, 1.5, 0.02]
      ],
      [0.03, 0.022, 0.018],
      7,
      [0.12, 0.1, 0.02]
    )
    ball(s * 0.34, 1.53, 0.03, 0.07, [0.65, 0.04, 0.03])
  }
  h.tube(
    [
      [-0.27, 0.5, 0.6],
      [-0.14, 0.4, 0.72],
      [0, 0.37, 0.76],
      [0.14, 0.4, 0.72],
      [0.27, 0.5, 0.6]
    ],
    0.022,
    7,
    [0.35, 0.02, 0.02]
  )
  const cars = 6,
    gap = 1.52,
    mc = mesh(f.P, g.build(), cars, null, { far: 300 }),
    mh = mesh(f.P, h.build(), 1, null, { far: 300 }),
    F = Array.from({ length: cars }, () => new M4()),
    H = new M4(),
    Z = new V3(),
    Xa = new V3(),
    Y = new V3(),
    sit = []
  for (let i = 0; i < cars; i++)
    for (const u of [-0.2, 0.2])
      if (!(i === 0 && u > 0) && (i * 3 + (u > 0 ? 1 : 0)) % 5 !== 2)
        sit.push([F[i], u, -0.12, -0.24, 0, { child: true }])
  const frame = (s, m) => {
    at(s, p, Z)
    Xa.crossVectors(up, Z).normalize()
    Y.crossVectors(Z, Xa)
    m.makeBasis(Xa, Y, Z).setPosition(p.x + Y.x * 0.07, p.y + Y.y * 0.07, p.z + Y.z * 0.07)
  }
  let top = -1e9,
    s = o.s0,
    v = 0,
    st = 'load',
    w = 9,
    gone = 0
  for (const q of Q) top = max(top, q.y)
  const D = 3 * L,
    time = o.time || 45
  const put = (dt, shut) => {
    if (st === 'load') {
      if (!shut) w -= dt
      if (w <= 0 && !shut) {
        st = 'go'
        gone = 0
        v = 0.3
      }
    } else {
      at(s - 2, p, t)
      const left = o.s0 + D - s,
        free = sqrt(max(1, 9 + 2 * 9.81 * 0.62 * (top - p.y))),
        goal = min(free, 6.4, sqrt(max(0.02, 2 * 1.1 * left)))
      v += (goal - v) * min(1, dt * 1.7)
      v = max(v, 0.12)
      s += v * dt
      gone += dt
      if (left < 0.03) {
        s = o.s0
        v = 0
        st = 'load'
        w = 16
      }
    }
    for (let i = 0; i < cars; i++) {
      frame(s - i * gap, F[i])
      mc.setMatrixAt(i, F[i])
    }
    frame(s + 1.32, H)
    mh.setMatrixAt(0, H)
  }
  put(0.001, false)
  return {
    ms: [mc, mh],
    put,
    sit,
    F: F[0],
    L,
    open: () => st === 'load',
    wait: () => (st === 'load' ? 1 : max(1, time - gone)),
    go: () => {
      w = min(max(w, 3.2), 4)
    },
    at,
    get v() {
      return v
    }
  }
}
const lerp3 = (a, b, t) => a + (b - a) * t
// The oval between the trees: outline from the city model and the aerial photograph; the heights are mine, for the model has none that could be believed.
export const OVAL = [
  [-874.7, -880.2, 99.72],
  [-871.7, -883.9, 99.72],
  [-868.6, -887.1, 100.5],
  [-864.8, -888.5, 102],
  [-861.1, -886.8, 103.2],
  [-858.9, -883.3, 103.8],
  [-859.3, -879.8, 103.2],
  [-862, -876.4, 101.3],
  [-866.1, -872.2, 102.2],
  [-870.2, -868.2, 102.9],
  [-873, -867.9, 102.3],
  [-876.1, -869.5, 101.2],
  [-877.5, -873.2, 100.9],
  [-877, -876.7, 100]
]
export function vauhtimato(f, G, S) {
  const w = worm(
      f,
      G,
      OVAL.map(([x, z, y]) => [x, y, z]),
      { s0: 6.2, time: 37 }
    ),
    W = f.W,
    d = [0.63, -0.777],
    o = [-0.777, -0.63],
    m = [-873.2, -882.05],
    Y = 99.5,
    at = (s, l) => [m[0] + d[0] * s + o[0] * l, m[1] + d[1] * s + o[1] * l],
    a = atan2(-d[1], d[0]),
    B = (sw, h, lw, s, l, y, c, e = 0) => {
      const p = at(s, l)
      G.box(sw, h, lw, p[0], y, p[1], c, e, a)
    },
    gr = [0.1, 0.32, 0.12]
  // platform of planks at the outer side, with steps, a railing towards the train that is open where one gets in, and a striped roof
  for (let i = 0; i < 16; i++) {
    const p = at(-3.75 + i * 0.5, 1.75)
    B(0.47, 0.07, 2.1, -3.75 + i * 0.5, 1.75, Y - 0.035, i % 2 ? COL.wood : [0.3, 0.2, 0.12])
    void p
  }
  B(8, 0.16, 0.1, 0, 2.78, Y - 0.15, gr)
  B(8, 0.16, 0.1, 0, 0.72, Y - 0.15, gr)
  for (const s of [-3.9, 0, 3.9])
    for (const l of [0.8, 2.7]) {
      const p = at(s, l),
        g = W.height(p[0], p[1])
      G.rod([p[0], g - 0.3, p[1]], [p[0], Y - 0.07, p[1]], 0.07, 8, [0.3, 0.3, 0.29])
    }
  for (const s of [-3.9, 3.9]) {
    const p = at(s, 2.7)
    G.rod([p[0], Y, p[1]], [p[0], Y + 2.7, p[1]], 0.06, 9, COL.white)
    const q = at(s, 0.8)
    G.rod([q[0], Y, q[1]], [q[0], Y + 2.9, q[1]], 0.06, 9, COL.white)
  }
  for (let i = 0; i < 18; i++) {
    const s0 = -4.3 + (i / 18) * 8.6,
      s1 = s0 + 8.6 / 18,
      c = i % 2 ? COL.yellow : gr,
      P = (s, l, y) => {
        const p = at(s, l)
        return [p[0], y, p[1]]
      }
    G.quad(P(s0, 3.1, Y + 2.55), P(s1, 3.1, Y + 2.55), P(s1, -1.2, Y + 3.15), P(s0, -1.2, Y + 3.15), c, 0, true)
  }
  for (let i = 0; i < 15; i++) B(0.09, 0.09, 0.09, -4.2 + i * 0.6, 3.1, Y + 2.48, COL.lamp, 2)
  const rail = (s0, l0, s1, l1) => {
    const p = at(s0, l0),
      q = at(s1, l1)
    for (const h of [0.5, 0.95]) G.rod([p[0], Y + h, p[1]], [q[0], Y + h, q[1]], 0.024, 6, COL.yellow)
    W.solid?.line?.(0, ...p, ...q, Y - 0.3, Y - 0.3, Y + 1, Y + 1, 0.05)
  }
  rail(-3.95, 2.75, 1.4, 2.75)
  rail(3.2, 2.75, 3.95, 2.75)
  rail(3.95, 0.8, 3.95, 2.75)
  rail(-3.95, 0.8, -3.95, 2.75)
  const dk = (s0, s1, l0, l1, y0, y1) => {
      const P = [at(s0, l0), at(s1, l0), at(s1, l1), at(s0, l1)],
        [x, z] = P[0],
        [X, Z] = P[1],
        [u, v] = P[3],
        D = (X - x) * (v - z) - (u - x) * (Z - z),
        e = y1 - y0,
        A = (-e * (Z - z)) / D,
        C = (e * (X - x)) / D
      W.addDeck?.([A, C, y0 - A * x - C * z, ...P.flat()])
    },
    st = at(2.3, 4.6),
    gy = W.height(st[0], st[1]),
    n = max(2, Math.round((Y - gy) / 0.17))
  dk(-4, 4, 0.7, 2.8, Y, Y)
  dk(1.5, 3.1, 2.78, 2.8 + n * 0.32, Y, gy)
  for (let i = 1; i < n; i++)
    B(1.6, 0.3, 0.34, 2.3, 2.8 + i * 0.32 - 0.16, Y - (i * (Y - gy)) / n - 0.15, [0.42, 0.42, 0.4])
  {
    const p = at(-1.6, 3.14)
    S.add('vauhti', 3.6, 0.52, p[0], Y + 2.86, p[1], atan2(o[0], o[1]), 0.7)
    G.box(3.76, 0.64, 0.05, p[0] - o[0] * 0.04, Y + 2.86, p[1] - o[1] * 0.04, COL.dark, 0, a)
  }
  const c = at(0, 1.75),
    e = at(2.3, 5.2)
  return { ...w, x: -868, z: -878, far: 420, c, y: Y, out: [e[0], e[1], atan2(o[0], o[1]) + PI], m }
}
void hypot
void sm
