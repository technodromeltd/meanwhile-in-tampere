import * as THREE from 'three'
import { Geo, mesh, COL, sm } from './parkkit.js'
// Two big rides that turn by themselves and can be boarded: Troika (three stars of gondolas on arms that rise) and X (a wheel of seats on a swinging arm).
// Places: aerial photograph of 2025 (feet of X, ring of Troika); looks: photographs in Wikimedia Commons.
const { sin, cos, PI, hypot, min, max, abs, floor, atan2 } = Math,
  TAU = PI * 2,
  M4 = THREE.Matrix4
export const TRO = { x: -779.2, z: -860.9 },
  XX = { x: -791.5, z: -885.2, d: [0.91, -0.414], ax: [0.56, 0.828] }
const lerp = (a, b, t) => a + (b - a) * t
export function troika(f, G, S, Clock) {
  const { x, z } = TRO,
    y = f.h(x, z) + 0.1,
    wh = [0.66, 0.67, 0.66],
    yel = COL.yellow
  G.lathe(
    [
      [10.7, -2.2],
      [10.7, 0],
      [10.3, 0.06],
      [0, 0.06]
    ],
    40,
    x,
    y,
    z,
    (i) => (i % 2 ? [0.25, 0.225, 0.235] : [0.28, 0.25, 0.262])
  )
  f.fence(G, x, z, y, 10.4, 46, [0.62, 0.61, 0.63], [0.4, 0.06, 0.32], 2.9)
  for (let i = 0; i < 10; i++) {
    const a = 2.9 + 0.07 + (i / 10) * TAU * 0.96 + 0.2,
      X = x + sin(a) * 11.3,
      Z = z + cos(a) * 11.3
    if (!f.W.inside(X, Z, y + 1)) f.tub(G, X, f.h(X, Z), Z)
  }
  {
    const a = 2.97,
      s = sin(a),
      q = cos(a),
      P = (u, h) => [x + s * 10.55 + q * u, y + h, z + q * 10.55 - s * u]
    for (const u of [-1.7, 1.7]) G.rod(P(u, -2), P(u, 2.95), 0.06, 9, wh)
    const m = P(0, 2.72)
    G.box(3.5, 0.72, 0.06, m[0], m[1], m[2], COL.dark, 0, a)
    S?.add?.('troika', 3.3, 0.62, m[0] + s * 0.045, m[1], m[2] + q * 0.045, a, 0.9)
  }
  // the middle: turning column with the name on three sides
  const c = new Geo(),
    hinge = [0, 1.75, 0.95]
  c.lathe(
    [
      [1.9, 0.06],
      [1.9, 0.5],
      [1.5, 0.62],
      [1.35, 1.4],
      [0.8, 1.9],
      [0.8, 3.4],
      [0.5, 3.7],
      [0, 3.7]
    ],
    18,
    0,
    0,
    0,
    (i) => (i % 6 < 3 ? wh : [0.5, 0.08, 0.36])
  )
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + PI / 3,
      s = sin(a),
      q = cos(a)
    c.hull(
      [s * 1.15, 4.1, q * 1.15],
      [q * 1.15, 0, -s * 1.15],
      [s * 0.16, 0.52, q * 0.16],
      [s * 0.06, 0, q * 0.06],
      [0.75, 0.42, 0.02],
      0.15
    )
    for (let i = -4; i <= 4; i++)
      for (const e of [-0.56, 0.56])
        c.box(
          0.09,
          0.09,
          0.09,
          s * (1.2 + e * 0.2) + q * i * 0.27,
          4.1 + e,
          q * (1.2 + e * 0.2) - s * i * 0.27,
          COL.lamp,
          2
        )
  }
  // an arm: a bent box girder, white with yellow edges and lamps, from the hinge up to the bend and down to the star
  const A = new Geo(),
    P = [
      [0, 0, 0],
      [0, 2.9, 2.0],
      [0, 3.3, 2.7],
      [0, 2.75, 3.3],
      [0, -0.15, 5.4]
    ],
    W = [0.34, 0.3, 0.3, 0.28, 0.22]
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i],
      b = P[i + 1],
      l = hypot(b[1] - a[1], b[2] - a[2]),
      t = [(b[1] - a[1]) / l, (b[2] - a[2]) / l],
      n = [-t[1], t[0]],
      m = [0, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      w = (W[i] + W[i + 1]) / 2
    A.hull(m, [w, 0, 0], [0, n[0] * w, n[1] * w], [0, (t[0] * l) / 2 + t[0] * 0.05, (t[1] * l) / 2 + t[1] * 0.05], wh)
    for (const s of [-1, 1]) {
      A.hull(
        [s * w, m[1] - n[0] * w, m[2] - n[1] * w],
        [0.035, 0, 0],
        [0, n[0] * 0.05, n[1] * 0.05],
        [0, (t[0] * l) / 2, (t[1] * l) / 2],
        yel
      )
      const q = floor(l / 0.42)
      for (let k = 0; k < q; k++) {
        const u = (k + 0.5) / q - 0.5
        A.box(
          0.07,
          0.07,
          0.07,
          s * (w + 0.02),
          m[1] + t[0] * l * u,
          m[2] + t[1] * l * u,
          [
            [1, 0.75, 0.35],
            [1, 0.4, 0.75]
          ][k % 2],
          2.2
        )
      }
    }
  }
  A.rod([0, 0.1, 0.9], [0, 1.9, 1.9], 0.1, 8, COL.steel)
  A.lathe(
    [
      [0.42, -0.5],
      [0.42, 0.35],
      [0.3, 0.5],
      [0, 0.55]
    ],
    12,
    0,
    -0.15,
    5.4,
    wh
  )
  // a star: seven spokes; and a gondola with two seats, coloured by its star
  const R = 2.55,
    st = new Geo()
  st.lathe(
    [
      [0.5, -0.75],
      [0.62, -0.5],
      [0.5, -0.3],
      [0, -0.28]
    ],
    14,
    0,
    0,
    0,
    [0.55, 0.56, 0.56]
  )
  st.lathe(
    [
      [0.2, -0.3],
      [0.2, 0.5],
      [0, 0.55]
    ],
    8,
    0,
    0,
    0,
    wh
  )
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU,
      s = sin(a),
      q = cos(a)
    st.rod([s * 0.5, -0.5, q * 0.5], [s * R, -0.72, q * R], 0.055, 6, wh)
    st.rod([0, 0.42, 0], [s * R * 0.82, -0.66, q * R * 0.82], 0.022, 5, wh)
  }
  const g = new Geo(),
    wh1 = [1, 1, 1],
    ring = [
      [-0.62, 0.32, 0.86],
      [-0.74, 0.55, 0.3],
      [-0.74, 0.78, -0.45],
      [-0.62, 0.92, -0.72]
    ],
    fl = -0.02
  for (let i = 0; i + 1 < ring.length; i++) {
    const [x0, y0, z0] = ring[i],
      [x1, y1, z1] = ring[i + 1]
    for (const s of [-1, 1])
      g.quad([s * x0, fl, z0], [s * x1, fl, z1], [s * x1, y1, z1], [s * x0, y0, z0], wh1, 0, true)
    g.quad([x0, fl, z0], [-x0, fl, z0], [-x1, fl, z1], [x1, fl, z1], [0.4, 0.4, 0.4], 0, true)
  }
  g.quad([-0.62, fl, 0.86], [0.62, fl, 0.86], [0.62, 0.32, 0.86], [-0.62, 0.32, 0.86], wh1, 0, true)
  g.quad([-0.62, fl, -0.72], [0.62, fl, -0.72], [0.62, 0.92, -0.72], [-0.62, 0.92, -0.72], wh1, 0, true)
  g.box(1.3, 0.3, 0.42, 0, 0.18, -0.38, [0.12, 0.12, 0.12])
  g.box(1.3, 0.55, 0.08, 0, 0.62, -0.62, [0.12, 0.12, 0.12])
  g.rod([-0.72, 0.72, 0.05], [0.72, 0.72, 0.05], 0.024, 7, COL.steel)
  for (const s of [-1, 1]) g.box(0.03, 0.05, 1.3, s * 0.755, 0.66, 0.02, [0.85, 0.85, 0.85])
  const N = 21,
    pm = f.P,
    m0 = mesh(pm, c.build(), 1, null),
    ma = mesh(pm, A.build(), 3, null),
    ms = mesh(pm, st.build(), 3, null),
    mg = mesh(pm, g.build(), N, null),
    col = [
      [0.62, 0.03, 0.16],
      [0.02, 0.36, 0.2],
      [0.06, 0.16, 0.5]
    ],
    F = Array.from({ length: N }, () => new M4()),
    ck = new Clock(56, 24, 0.62, 41),
    B = new M4(),
    K = new M4(),
    T = new M4(),
    Q = new M4()
  for (let i = 0; i < N; i++) mg.instanceColor.setXYZ(i, ...col[floor(i / 7)])
  const sit = []
  for (let i = 0; i < N; i++)
    for (const u of [-0.31, 0.31])
      if (i !== 3 && (i * 7 + (u > 0 ? 3 : 0)) % 10 < 6)
        sit.push([F[i], u, -0.1, -0.33, 0, { child: (i + (u > 0 ? 1 : 0)) % 4 === 0 }])
  let b = 0
  const put = (dt, shut) => {
    ck.step(dt, shut)
    const k = ck.k,
      up = 0.56 * sm(k * 1.15 - 0.1) * (0.86 + 0.14 * sin(ck.t * 0.5))
    b += dt * k * 1.75
    B.makeRotationY(ck.a).setPosition(x, y, z)
    m0.setMatrixAt(0, B)
    for (let q = 0; q < 3; q++) {
      K.makeRotationY((q / 3) * TAU)
        .multiply(T.makeTranslation(...hinge))
        .multiply(Q.makeRotationX(-up + 0.015))
        .premultiply(B)
      ma.setMatrixAt(q, K)
      K.multiply(T.makeTranslation(0, -0.15, 5.4))
        .multiply(Q.makeRotationX(0.12 * up))
        .multiply(Q.makeRotationY(-b * (1 + q * 0.03) + q))
      ms.setMatrixAt(q, K)
      for (let i = 0; i < 7; i++) {
        const j = q * 7 + i,
          a = (i / 7) * TAU
        F[j]
          .makeRotationY(a)
          .multiply(T.makeTranslation(0, -0.78, R))
          .multiply(Q.makeRotationY(-PI / 2))
          .multiply(Q.makeRotationZ(0.22 * k))
          .premultiply(K)
        mg.setMatrixAt(j, F[j])
      }
    }
  }
  put(0.01, false)
  return { ms: [m0, ma, ms, mg], put, sit, x, z, far: 620, ck, F: F[3], y }
}
export function xride(f, G, S, Clock) {
  const { x, z, d, ax } = XX,
    y0 = f.h(x, z),
    HT = 14.6,
    L = 11.6,
    blk = [0.03, 0.032, 0.036],
    org = [0.72, 0.17, 0.015],
    blu = [0.02, 0.11, 0.42],
    p3 = (u, h, v) => [x + d[0] * u + ax[0] * v, y0 + h, z + d[1] * u + ax[1] * v],
    an = atan2(-d[1], d[0]) // u: along the swing, v: along the axle
  // four legs with rows of lamps, orange feet, the head with the letter
  for (const u of [-1, 1])
    for (const v of [-1, 1]) {
      const b = p3(u * 8.2, 0, v * 6.8),
        g = f.W.height(b[0], b[2]),
        t = p3(u * 0.7, HT - 0.2, v * 2.3),
        a = [b[0], g + 0.2, b[2]],
        mid = [lerp(a[0], t[0], 0.2), lerp(a[1], t[1], 0.2), lerp(a[2], t[2], 0.2)]
      G.rod(a, mid, 0.36, 12, org, 0, 0.36, true)
      G.rod(mid, t, 0.33, 12, blk, 0, 0.27)
      G.lathe(
        [
          [0.95, -0.9],
          [0.95, 0.1],
          [0.55, 0.24],
          [0, 0.24]
        ],
        12,
        b[0],
        g,
        b[2],
        COL.concrete
      )
      for (let i = 0; i < 24; i++) {
        const k = (i + 1) / 25
        G.box(
          0.09,
          0.09,
          0.09,
          lerp(a[0], t[0], k) + ax[0] * v * 0.33,
          lerp(a[1], t[1], k) + 0.06,
          lerp(a[2], t[2], k) + ax[1] * v * 0.33,
          [
            [1, 0.8, 0.45],
            [0.35, 0.7, 1]
          ][i % 2],
          2.4
        )
      }
      f.W.solid?.add?.(2, b[0], b[2], 0, 0, 0, 0.6, g - 0.5, g + 4)
    }
  G.rod(p3(0, HT, -3), p3(0, HT, 3), 0.42, 14, blk, 0, 0.42, true)
  for (const v of [-2.75, 2.75]) {
    const c = p3(0, HT + 0.2, v)
    G.box(2.7, 2.3, 0.5, ...c, blk, 0, an)
    for (let i = 0; i < 12; i++)
      for (const e of [-1, 1]) {
        const q = p3(-1.25 + (i / 11) * 2.5, HT + 0.2 + e * 1.08, v + Math.sign(v) * 0.28)
        G.box(0.1, 0.1, 0.06, ...q, COL.lamp, 2.2, an)
      }
    {
      const q = p3(0, HT + 0.2, v + Math.sign(v) * 0.27)
      for (const s of [-1, 1])
        G.hull(
          q,
          [d[0] * 0.24, 0, d[1] * 0.24],
          [d[0] * s * 0.62, 0.86, d[1] * s * 0.62],
          [ax[0] * 0.03, 0, ax[1] * 0.03],
          org,
          0.5
        )
    }
  }
  // the round floor below, in eight painted fields, and the fence
  const fy = y0 + 0.05
  G.lathe(
    [
      [5.6, -1],
      [5.6, 0.1],
      [0, 0.1]
    ],
    16,
    x,
    fy,
    z,
    (i) => (i % 4 < 2 ? [0.34, 0.34, 0.33] : [0.16, 0.075, 0.05])
  )
  f.fence(G, x, z, f.h(x + 7, z), 7, 30, [0.1, 0.1, 0.11], org, -0.35)
  // arm with its counterweight, and the wheel with sixteen seats that look outwards
  const g = new Geo()
  g.rod([0, 3.9, 0], [0, 5.1, 0], 0.62, 14, org, 0, 0.62, true)
  g.rod([0, 0, 0], [0, 3.9, 0], 0.46, 14, blu, 0, 0.56)
  g.rod([0, 0.4, 0], [0, -L + 1.3, 0], 0.5, 14, blu, 0, 0.36)
  g.rod([0, -L + 2.6, 0], [0, -L + 0.9, 0], 0.42, 14, org)
  g.rod([0, 0, -1.7], [0, 0, 1.7], 0.72, 16, blk, 0, 0.72, true)
  for (let i = 0; i < 26; i++) {
    const h = 3.6 - i * 0.5,
      r = 0.53
    if (h < -L + 2.7) break
    for (const a of [0.8, 2.35, 3.95, 5.5])
      g.box(
        0.08,
        0.08,
        0.08,
        sin(a) * r,
        h,
        cos(a) * r,
        [
          [1, 0.8, 0.45],
          [0.3, 0.7, 1]
        ][i % 2],
        2.4
      )
  }
  const w = new Geo(),
    N = 16,
    RW = 3.0
  w.lathe(
    [
      [0, -0.75],
      [0.85, -0.65],
      [1, -0.1],
      [0.6, 0.45],
      [0, 0.5]
    ],
    16,
    0,
    0,
    0,
    blk
  )
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU,
      s = sin(a),
      q = cos(a)
    w.rod([s * 0.8, -0.1, q * 0.8], [s * RW, 0.25, q * RW], 0.12, 8, org)
    for (let k = 0; k < 4; k++)
      w.box(0.09, 0.09, 0.09, s * (1.1 + k * 0.5), 0.12 + k * 0.05, q * (1.1 + k * 0.5), COL.lamp, 2.4)
  }
  {
    const O = []
    for (let i = 0; i <= 32; i++) O.push([sin((i / 32) * TAU) * RW, 0.28, cos((i / 32) * TAU) * RW])
    w.tube(O, 0.14, 8, blk)
  }
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU,
      s = sin(a),
      q = cos(a),
      P = (u, h, v) => [q * u + s * (RW + v), h, -s * u + q * (RW + v)],
      X = [q, 0, -s],
      Zz = [s, 0, q],
      H = (u, h, v, hw, hh, hd, c, e = 0) =>
        w.hull(
          P(u, h, v),
          X.map((t) => t * hw),
          [0, hh, 0],
          Zz.map((t) => t * hd),
          c,
          e
        )
    H(0, -0.22, 0.2, 0.25, 0.62, 0.07, i % 2 ? org : blk)
    H(0, -0.78, 0.44, 0.24, 0.06, 0.24, blk)
    H(0, 0.46, 0.2, 0.16, 0.16, 0.07, i % 2 ? blk : org)
    for (const e of [-1, 1])
      w.tube(
        [P(e * 0.17, 0.32, 0.2), P(e * 0.17, 0.36, 0.42), P(e * 0.16, 0.12, 0.62), P(e * 0.13, -0.34, 0.68)],
        0.05,
        7,
        i % 2 ? COL.yellow : org
      )
  }
  const mA = mesh(f.P, g.build(), 1, null),
    mW = mesh(f.P, w.build(), 1, null),
    M = new M4(),
    A = new M4(),
    Q = new M4(),
    base = new M4().makeRotationY(an).setPosition(x, y0 + HT, z),
    ck = new Clock(62, 24, 0.75, 8),
    sit = []
  for (let i = 0; i < N; i++)
    if (i !== 0 && (i * 5) % 7 < 5) {
      const a = (i / N) * TAU
      sit.push([M, sin(a) * (RW + 0.42), -1.27, cos(a) * (RW + 0.42), a, {}])
    }
  // base: x along the swing, z along the axle (or against it); it swings higher and higher and then dies away
  let ph = 0,
    am = 0
  const put = (dt, shut) => {
    ck.step(dt, shut)
    const q = ck.t % 86,
      go = shut || q > 62 ? 0 : sm(q / 22) * sm((58 - q) / 16)
    am += (go - am) * min(1, dt * 1.6)
    if (go === 0 && am < 0.006) am = 0
    const amp = 1.92 * am
    ph += dt * (0.93 - 0.2 * am)
    A.multiplyMatrices(base, Q.makeRotationZ(amp * sin(ph)))
    mA.setMatrixAt(0, A)
    M.copy(A)
      .multiply(Q.makeTranslation(0, -L, 0))
      .multiply(Q.makeRotationY(ck.a))
    mW.setMatrixAt(0, M)
  }
  put(0.01, false)
  return { ms: [mA, mW], put, sit, x, z, far: 900, ck, F: M, y: y0, RW, HT }
}
void max
void abs
