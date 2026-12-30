// Shapes for the lakes (lakes.js): boats, sea marks, bathing places, things on the ice. Vertex colours only, drawn in the shader of the plain poles of props3d.js.
// Boats look along +z, their origin lies in the water line. aE of a corner: above 0 it shines at night, below 0 it moves in the wind.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { kit } from './places.js'
import { QUAL } from './quality.js'
const LOW = QUAL.low,
  { sin, cos, min, max, abs, PI, hypot } = Math,
  { bare, box, cyl, rod, quads } = kit
const WHITE = [0.8, 0.8, 0.77],
  CREAM = [0.74, 0.7, 0.6],
  NAVY = [0.02, 0.045, 0.13],
  DARK = [0.03, 0.033, 0.036],
  GREY = [0.42, 0.43, 0.43],
  STEEL = [0.5, 0.52, 0.53],
  TEAK = [0.36, 0.23, 0.12],
  WOOD = [0.3, 0.21, 0.13],
  OLD = [0.27, 0.25, 0.22],
  RED = [0.55, 0.03, 0.025],
  GREEN = [0.02, 0.3, 0.09],
  YEL = [0.86, 0.56, 0.02],
  BLACK = [0.018, 0.018, 0.02],
  GLASS = [0.025, 0.04, 0.05],
  ORANGE = [0.85, 0.2, 0.02],
  SKIN = [0.62, 0.38, 0.27],
  SAIL = [0.82, 0.82, 0.79],
  GLOW = [1, 0.8, 0.52],
  ICE = [0.012, 0.03, 0.04]
const ball = (r, x, y, z, c, e, n = 10) =>
  bare(new THREE.SphereGeometry(r, n, max(4, (n * 0.6) | 0)).translate(x, y, z), c, e)
// a small hull: length, beam, freeboard. o: st beam of the stern, low colour under water, hull, trim, bow sharpness, sh rise of the sheer, n stations
function hull(L, B, F, o = {}) {
  const S = [],
    n = o.n || 14,
    st = o.st ?? 0.72,
    bw = o.bow || 2.1,
    sh = o.sh ?? 0.3,
    half = (t) => ((t > 0 ? max(0, 1 - t ** bw) ** 0.8 : 1 - (1 - st) * t * t) * B) / 2,
    top = (t) => F + sh * max(0, t) ** 2 + 0.05 * t * t
  const at = (t, k) => {
    const D = top(t),
      y = [-0.42, 0.03, 0.03 + (D - 0.03) * 0.55, D][k],
      f = [0.5, 0.8, 0.94, 1][k],
      u = t > 0 ? t : t,
      rake = (3 - k) * (o.rake ?? 0.028) * L * max(0, t) ** 4
    return [half(u) * f, y, (t * L) / 2 - rake]
  }
  const C = [o.low || [0.24, 0.03, 0.025], o.hull || WHITE, o.up || o.hull || WHITE]
  for (let k = 0; k < 3; k++)
    for (const s of [1, -1]) {
      const P = [],
        I = []
      for (let i = 0; i <= n; i++)
        for (const j of [k, k + 1]) {
          const [w, y, z] = at(-1 + (2 * i) / n, j)
          P.push(s * w, y, z)
        }
      for (let i = 0; i < n; i++) {
        const a = i * 2,
          q = [a, a + 1, a + 3, a, a + 3, a + 2]
        I.push(...(s > 0 ? q : q.reverse()))
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      g.setIndex(I)
      g.computeVertexNormals()
      S.push(bare(g, C[k]))
    }
  {
    const T = []
    for (let k = 0; k < 3; k++) {
      const a = at(-1, k),
        b = at(-1, k + 1)
      T.push([
        [-a[0], a[1], a[2]],
        [-b[0], b[1], b[2]],
        [b[0], b[1], b[2]],
        [a[0], a[1], a[2]]
      ])
    }
    S.push(quads(T, o.hull || WHITE, 0, true))
  }
  if (o.trim)
    for (let i = 0; i < n; i++)
      for (const s of [-1, 1]) {
        const a = at(-1 + (2 * i) / n, 3),
          b = at(-1 + (2 * (i + 1)) / n, 3)
        S.push(rod([s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], o.tr || 0.03, o.trim, 4))
      }
  // deck from t0 to t1, d under the sheer, k of the full width
  const deck = (t0, t1, c, d = 0.02, k = 1, m = 8) => {
    const Q = []
    for (let i = 0; i < m; i++) {
      const a = at(t0 + ((t1 - t0) * i) / m, 3),
        b = at(t0 + ((t1 - t0) * (i + 1)) / m, 3)
      Q.push([
        [a[0] * k, a[1] - d, a[2]],
        [-a[0] * k, a[1] - d, a[2]],
        [-b[0] * k, b[1] - d, b[2]],
        [b[0] * k, b[1] - d, b[2]]
      ])
    }
    return quads(Q, c, 0, true)
  }
  return { S, at, top, half, deck }
}
// a rounded box as cabin: width below and above, from z0 to z1, raked front
const cabin = (w0, w1, y0, y1, z0, z1, rf, rb, c) => {
  const p = (x, y, z) => [x, y, z],
    a = w0 / 2,
    b = w1 / 2
  return quads(
    [
      [p(-a, y0, z1), p(a, y0, z1), p(b, y1, z1 - rf), p(-b, y1, z1 - rf)],
      [p(a, y0, z0), p(-a, y0, z0), p(-b, y1, z0 + rb), p(b, y1, z0 + rb)],
      [p(a, y0, z1), p(a, y0, z0), p(b, y1, z0 + rb), p(b, y1, z1 - rf)],
      [p(-a, y0, z0), p(-a, y0, z1), p(-b, y1, z1 - rf), p(-b, y1, z0 + rb)],
      [p(-b, y1, z1 - rf), p(b, y1, z1 - rf), p(b, y1, z0 + rb), p(-b, y1, z0 + rb)]
    ],
    c,
    0,
    true
  )
}
const pane = (P, c = GLASS, e = 0) => quads([P], c, e, true)
const outboard = (z, y = 0.55) => [
  box(0.28, 0.42, 0.4, 0, y + 0.42, z - 0.18, DARK),
  box(0.16, 0.7, 0.2, 0, y - 0.1, z - 0.2, GREY),
  box(0.3, 0.05, 0.42, 0, y + 0.18, z - 0.16, [0.6, 0.6, 0.6])
]
const fender = (x, y, z) => cyl(0.09, 0.09, 0.42, 7, x, y, z, NAVY)
function yacht(L, B, o) {
  // o: hull, cover colour of the sail cover, up: sails set, side of the sails
  const F = L * 0.1,
    H = hull(L, B, F, {
      st: 0.62,
      low: o.low || NAVY,
      hull: o.hull,
      bow: 1.8,
      sh: 0.18,
      rake: 0.05,
      trim: TEAK,
      n: LOW ? 8 : 16
    }),
    S = H.S,
    zm = L * 0.1,
    h = L * 1.22,
    y = F + 0.02,
    yc = y + 0.38,
    boom = L * 0.36
  S.push(
    H.deck(-1, 1, o.deck || [0.62, 0.6, 0.54], 0.02, 1, 12),
    cabin(B * 0.56, B * 0.46, y, yc, -L * 0.1, L * 0.24, 0.6, 0.05, WHITE),
    box(B * 0.44, 0.03, L * 0.27, 0, y + 0.01, -L * 0.27, TEAK),
    box(B * 0.5, 0.2, 0.06, 0, y + 0.1, -L * 0.42, WHITE)
  )
  for (const s of [-1, 1])
    S.push(
      pane(
        [
          [s * B * 0.262, y + 0.12, -L * 0.07],
          [s * B * 0.247, y + 0.28, -L * 0.07],
          [s * B * 0.247, y + 0.28, L * 0.15],
          [s * B * 0.262, y + 0.12, L * 0.17]
        ],
        GLASS
      ),
      box(0.09, 0.22, L * 0.27, s * B * 0.25, y + 0.1, -L * 0.27, WHITE),
      rod([s * B * 0.46, y + 0.02, zm - 0.1], [0, y + h * 0.93, zm], 0.009, STEEL, 3),
      rod([s * 0.5, yc, zm], [s * 0.42, y + h * 0.62, zm], 0.008, STEEL, 3),
      rod([-0.42 * s, y + h * 0.62, zm], [0, y + h * 0.62, zm], 0.016, STEEL, 4)
    )
  S.push(
    rod([0, y, zm], [0, y + h, zm - 0.05], 0.055, STEEL, 8, 0, 0.04),
    rod([0, y + h * 0.94, zm], [0, H.top(1) + 0.05, L * 0.485], 0.009, STEEL, 3),
    rod([0, y + h, zm], [0, y + 0.1, -L * 0.49], 0.007, STEEL, 3),
    rod([0, y + 0.05, -L * 0.4], [0.02, y + 0.42, -L * 0.24], 0.025, TEAK, 5),
    box(0.05, 0.62, 0.34, 0, 0.05, -L * 0.5 - 0.12, o.hull || WHITE),
    box(0.3, 0.02, 0.03, 0, y + h + 0.12, zm, DARK)
  )
  for (const s of [-1, 1]) {
    const P = [
      [0.9, 0.02],
      [0.72, 0],
      [0.2, 0],
      [-0.3, 0],
      [-0.8, 0],
      [-0.97, 0]
    ].map(([t]) => {
      const [w, yy, z] = H.at(t, 3)
      return [s * w * 0.94, yy, z]
    })
    P.forEach((p) => S.push(rod(p, [p[0], p[1] + 0.52, p[2]], 0.012, STEEL, 4)))
    if (!LOW)
      for (let i = 0; i + 1 < P.length; i++)
        for (const q of [0.27, 0.52])
          S.push(
            rod(
              [P[i][0], P[i][1] + q, P[i][2]],
              [P[i + 1][0], P[i + 1][1] + q, P[i + 1][2]],
              q > 0.3 ? 0.009 : 0.006,
              STEEL,
              3
            )
          )
  }
  if (o.rigged) {
    // Aft helm bench below the skipper. The player supplies the moving boom and sails.
    S.push(
      box(B * 0.43, 0.25, 0.44, 0, y + 0.13, -L * 0.35, WHITE),
      box(B * 0.45, 0.055, 0.48, 0, y + 0.28, -L * 0.35, TEAK)
    )
    return S
  }
  const yb = yc + 0.55
  if (!o.up) {
    S.push(
      rod([0, yb, zm], [0, yb - 0.02, zm - boom], 0.05, STEEL, 6),
      bare(
        new THREE.CapsuleGeometry(0.13, boom * 0.88, 3, 8)
          .rotateX(PI / 2)
          .scale(0.8, 1.25, 1)
          .translate(0, yb + 0.14, zm - boom * 0.52),
        o.cover || NAVY
      ),
      rod([0, H.top(1) + 0.3, L * 0.478], [0, y + h * 0.88, zm + L * 0.03], 0.05, o.cover2 || WHITE, 6, 0, 0.03),
      cabin(B * 0.5, B * 0.42, yc - 0.02, yc + 0.5, -L * 0.13, L * 0.01, 0.5, 0.02, o.cover || NAVY),
      fender(B * 0.47, 0.18, -L * 0.1),
      fender(-B * 0.47, 0.18, -L * 0.1),
      fender(B * 0.45, 0.18, L * 0.12),
      fender(-B * 0.45, 0.18, L * 0.12)
    )
  } else {
    // main sail and jib, both bellied to the side s
    const s = o.up,
      a = 0.42 * s,
      bx = sin(a) * boom,
      bz = cos(a) * boom,
      sail = (A, Bp, Cc, d, m = 7) => {
        const Q = [],
          f = (i, j) => {
            const u = i / m,
              v = j / m,
              w = u * (1 - v),
              p = [0, 1, 2].map((k) => A[k] + (Cc[k] - A[k]) * v + (Bp[k] - A[k]) * w)
            p[0] += d * sin(PI * min(1, u ** 0.8)) * sin(PI * min(1, v * 0.85 + 0.12)) * (1 - v * 0.55)
            return p
          }
        for (let j = 0; j < m; j++)
          for (let i = 0; i < m; i++) Q.push([f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)])
        return quads(Q, SAIL, 0, true)
      }
    S.push(
      rod([0, yb, zm], [bx, yb - 0.02, zm - bz], 0.05, STEEL, 6),
      sail([0.02 * s, yb + 0.1, zm - 0.08], [bx, yb + 0.08, zm - bz], [0.02 * s, y + h * 0.97, zm - 0.07], 0.42 * s),
      sail(
        [0, H.top(1) + 0.25, L * 0.47],
        [s * B * 0.42, yc + 0.25, zm - L * 0.06],
        [0.03 * s, y + h * 0.86, zm + L * 0.03],
        0.55 * s
      )
    )
  }
  return S
}
const SPAR = (bands) => {
  const S = []
  let y = -0.6
  for (const [h, c, e] of bands) {
    S.push(cyl(0.105, 0.105, h, 10, 0, y, 0, c, e))
    y += h
  }
  S.push(
    cyl(0.105, 0.03, 0.1, 10, 0, y, 0, bands.at(-1)[1]),
    cyl(0.112, 0.112, 0.12, 10, 0, y - 0.42, 0, [0.7, 0.72, 0.7])
  )
  return S
}
const seg = (d, x, y, z, h, c, t = 0.05) => {
  const w = h * 0.55,
    M = {
      a: [0, 1, 1, 0],
      b: [1, 0.5, 0, 1],
      c: [1, -0.5, 0, 1],
      d: [0, -1, 1, 0],
      e: [-1, -0.5, 0, 1],
      f: [-1, 0.5, 0, 1],
      g: [0, 0, 1, 0]
    },
    D = {
      1: 'bc',
      2: 'abged',
      3: 'abgcd',
      4: 'fgbc',
      5: 'afgcd',
      6: 'afgedc',
      7: 'abc',
      8: 'abcdefg',
      9: 'abcdfg',
      0: 'abcdef'
    }
  return [...D[d]].map((s) => {
    const [u, v, hh] = M[s]
    return hh
      ? box(w, t, 0.012, x, y + (v * h) / 2, z, c)
      : box(t, h / 2, 0.012, x + (u * w) / 2, y + (v * h) / 2, z, c)
  })
}
const board = (extra) => [
  cyl(0.05, 0.05, 2.5, 7, -0.35, -0.7, 0, STEEL),
  cyl(0.05, 0.05, 2.5, 7, 0.35, -0.7, 0, STEEL),
  box(1.24, 1.24, 0.04, 0, 1.95, 0.02, RED),
  box(1.02, 1.02, 0.05, 0, 1.95, 0.022, WHITE),
  ...extra
]
const hut = (c, d, two) => {
  // changing hut on the shore: board walls, two doorways to the side of the land, a mono pitch roof
  const S = [],
    w = two ? 3.4 : 2.2,
    dp = 1.7,
    h = 2.05,
    B_ = (x0, z0, x1, z1) => {
      const l = hypot(x1 - x0, z1 - z0),
        n = Math.round(l / 0.145)
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n,
          a = Math.atan2(x1 - x0, z1 - z0),
          q = ((i * 7919) % 13) / 13
        S.push(
          box(
            0.022,
            h - 0.12,
            l / n - 0.012,
            0,
            0,
            0,
            c.map((v) => v * (0.88 + 0.2 * q))
          )
            .rotateY(a)
            .translate(x0 + (x1 - x0) * t, 0.12 + h / 2, z0 + (z1 - z0) * t)
        )
      }
    }
  for (const x of [-w / 2, w / 2]) {
    B_(x, -dp / 2, x, dp / 2)
    for (const z of [-dp / 2, dp / 2]) S.push(box(0.09, h + 0.35, 0.09, x, h / 2 + 0.1, z, d))
  }
  B_(-w / 2, dp / 2, w / 2, dp / 2)
  B_(0, -dp / 2, 0, dp / 2)
  if (two) {
    B_(-w / 4, -dp / 2, w / 4, -dp / 2)
  } else B_(-w / 4, -dp / 2, w / 4, -dp / 2)
  for (const s of [-1, 1]) S.push(box(w / 2 - 0.16, 0.05, 0.3, (s * w) / 4, 0.48, dp / 2 - 0.2, WOOD))
  S.push(
    box(w - 0.1, 0.06, dp - 0.1, 0, 0.09, 0, OLD),
    box(w + 0.5, 0.05, dp + 0.55, 0, 0, 0, [0.11, 0.11, 0.115])
      .rotateX(-0.1)
      .translate(0, h + 0.28, 0),
    box(w + 0.52, 0.12, 0.03, 0, h + 0.17, dp / 2 + 0.27, d)
  )
  for (const s of [-1, 1]) S.push(box(0.22, 0.22, 0.012, s * w * 0.36, 1.65, -dp / 2 - 0.02, [0.03, 0.12, 0.4]))
  return S
}
const ladder = (h0, h1, w = 0.56) => {
  const S = []
  for (const s of [-1, 1])
    S.push(
      rod([(s * w) / 2, h0, 0.16], [(s * w) / 2, h1, 0.16], 0.021, STEEL, 6),
      rod([(s * w) / 2, h1, 0.16], [(s * w) / 2, h1 + 0.1, -0.05], 0.021, STEEL, 6),
      rod([(s * w) / 2, h1 + 0.1, -0.05], [(s * w) / 2, h1, -0.42], 0.021, STEEL, 6),
      rod([(s * w) / 2, h1, -0.42], [(s * w) / 2, 0.64, -0.46], 0.021, STEEL, 6)
    )
  for (let y = h0 + 0.2; y < 0.7; y += 0.28) S.push(rod([-w / 2, y, 0.16], [w / 2, y, 0.16], 0.018, STEEL, 5))
  return S
}
export const TOWER = { stair: [-4.4, -0.9, 0.62, 3.2], top: [-0.9, 1.9, 3.2], w: 1.05 } // diving tower: from z, to z, heights; the player walks on it (lakes.js)
const tower = () => {
  // a timber and steel tower on a landing stage in deep water: a steep stair up to three metres, a low board beside it
  const S = [],
    T = TOWER,
    P = [0.62, 0.64, 0.6],
    ST = [0.16, 0.3, 0.42]
  for (let z = -4.9; z < 2.1; z += 0.2) S.push(box(3.2, 0.04, 0.18, 0, 0.6, z, OLD))
  S.push(box(3.2, 0.16, 0.05, 0, 0.5, 2.1, OLD), box(3.2, 0.16, 0.05, 0, 0.5, -5, OLD))
  for (const x of [-1.4, 1.4]) for (const z of [-4.6, -2.2, 0, 1.9]) S.push(cyl(0.09, 0.09, 4.4, 8, x, -3.8, z, OLD))
  for (const x of [-0.6, 0.6]) {
    for (const z of [-0.8, 1.3]) S.push(rod([x, 0.55, z], [x, T.top[2], z], 0.055, ST, 8))
    S.push(
      rod([x, 0.6, -0.8], [x, T.top[2] - 0.1, 1.3], 0.03, ST, 6),
      rod([x, T.stair[2], T.stair[0]], [x, T.stair[3], T.stair[1]], 0.05, ST, 6),
      rod([x, T.stair[2] + 0.95, T.stair[0]], [x, T.stair[3] + 0.95, T.stair[1]], 0.024, P, 6),
      rod([x, T.stair[2], T.stair[0]], [x, T.stair[2] + 0.95, T.stair[0]], 0.024, P, 6)
    )
    for (const z of [-0.9, 0.1, 1.05]) S.push(rod([x, 3.2, z], [x, 4.18, z], 0.024, P, 6))
    for (const h of [3.68, 4.18]) S.push(rod([x, h, -0.9], [x, h, 1.05], 0.022, P, 6))
  }
  for (let i = 0; i < 13; i++) {
    const t = (i + 0.5) / 13
    S.push(box(1.16, 0.035, 0.24, 0, 0.62 + 2.58 * t, T.stair[0] + (T.stair[1] - T.stair[0]) * t, OLD))
  }
  for (let z = -0.8; z < 1.9; z += 0.16) S.push(box(1.2, 0.04, 0.145, 0, 3.18, z, OLD))
  S.push(
    box(0.5, 0.05, 2.9, 1.25, 1.5, 1.3, [0.5, 0.62, 0.68]),
    box(0.4, 0.86, 0.1, 1.25, 1.05, 0.1, ST),
    box(0.4, 0.7, 0.1, 1.25, 1.1, 1.0, ST)
  )
  S.push(...ladder(-1.2, 1.4).map((g) => g.translate(-1.1, 0, 2.1)))
  return S
}
const swim = (hair, cap) => [
  ball(0.105, 0, 0.17, 0, SKIN),
  bare(
    new THREE.SphereGeometry(0.115, 10, 6, 0, 2 * PI, 0, PI * 0.55).rotateX(-0.35).translate(0, 0.19, -0.012),
    cap || hair
  ),
  bare(
    new THREE.CapsuleGeometry(0.095, 0.24, 3, 8)
      .rotateZ(PI / 2)
      .scale(1, 0.75, 1)
      .translate(0, 0.0, -0.04),
    SKIN
  )
]
const pavil = () => {
  // dance pavilion: an open hall of timber, 28 by 20 m, raised floor, railing, tent roof with a lantern on top, strings of lamps inside
  const S = [],
    hx = 13.2,
    hz = 9.4,
    W1 = [0.72, 0.7, 0.62],
    R = [0.16, 0.05, 0.04],
    H = 3.1,
    n = 8
  S.push(
    box(2 * hx - 0.3, 2.1, 2 * hz - 0.3, 0, -0.95, 0, [0.3, 0.27, 0.22]),
    box(2 * hx, 0.36, 2 * hz, 0, 0.18, 0, [0.36, 0.3, 0.22]),
    box(2 * hx + 0.06, 0.05, 2 * hz + 0.06, 0, 0.37, 0, [0.4, 0.27, 0.15])
  )
  const ring = [],
    N = 8
  for (let i = 0; i < N; i++) ring.push([-hx + (2 * hx * i) / N, -hz])
  for (let i = 0; i < 6; i++) ring.push([hx, -hz + (2 * hz * i) / 6])
  for (let i = 0; i < N; i++) ring.push([hx - (2 * hx * i) / N, hz])
  for (let i = 0; i < 6; i++) ring.push([-hx, hz - (2 * hz * i) / 6])
  void n
  ring.forEach(([x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length],
      open = abs(x) < 3.4 && abs(u) < 3.4 && z < 0 && v < 0
    S.push(
      box(0.17, H, 0.17, x, 0.38 + H / 2, z, W1),
      rod([x, H - 0.5, z], [x + (u - x) * 0.18, H + 0.36, z + (v - z) * 0.18], 0.05, W1, 4),
      rod([u, H - 0.5, v], [u + (x - u) * 0.18, H + 0.36, v + (z - v) * 0.18], 0.05, W1, 4)
    )
    if (!open) {
      S.push(rod([x, 1.36, z], [u, 1.36, v], 0.05, W1, 4), rod([x, 0.56, z], [u, 0.56, v], 0.035, W1, 4))
      const m = 9
      for (let k = 1; k < m; k++) S.push(box(0.05, 0.8, 0.05, x + ((u - x) * k) / m, 0.96, z + ((v - z) * k) / m, W1))
    }
  })
  const e = 1.1,
    y0 = H + 0.36,
    y1 = y0 + 3.5,
    lx = 5.4,
    lz = 2,
    A = [
      [-hx - e, y0, -hz - e],
      [hx + e, y0, -hz - e],
      [hx + e, y0, hz + e],
      [-hx - e, y0, hz + e]
    ],
    C = [
      [-lx, y1, -lz],
      [lx, y1, -lz],
      [lx, y1, lz],
      [-lx, y1, lz]
    ]
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    S.push(
      quads([[A[i], A[j], C[j], C[i]]], R, 0, true),
      quads([[C[i], C[j], [C[j][0], y1 + 0.8, C[j][2]], [C[i][0], y1 + 0.8, C[i][2]]]], GLOW, 0.35, true),
      rod(A[i], A[j], 0.1, W1, 4)
    )
  }
  const D = C.map(([x, , z]) => [x * 1.12, y1 + 0.8, z * 1.35])
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    S.push(
      quads(
        [[D[i], D[j], [Math.sign(D[j][0]) * 3.6, y1 + 1.7, 0], [Math.sign(D[i][0]) * 3.6, y1 + 1.7, 0]]],
        R,
        0,
        true
      )
    )
  }
  for (const z of [-5, 0, 5]) {
    let p = null
    for (let i = 0; i <= 16; i++) {
      const x = -hx + (2 * hx * i) / 16,
        y = 3.5 - 0.35 * sin((i / 16) * PI * 4) ** 2
      if (p) S.push(rod(p, [x, y, z], 0.008, DARK, 3))
      p = [x, y, z]
      S.push(ball(0.06, x, y - 0.06, z, GLOW, 1.6, 6))
    }
  }
  S.push(
    box(6.4, 0.5, 3.4, 0, 0.62, hz - 2.2, [0.33, 0.24, 0.15]),
    box(6.4, 2.2, 0.1, 0, 1.95, hz - 0.5, [0.2, 0.06, 0.05])
  )
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      S.push(
        box(0.4, 0.05, 2.2, s * (hx - 0.8), 0.86, -6.6 + i * 3.6, TEAK),
        box(0.34, 0.44, 0.08, s * (hx - 0.8), 0.62, -7.3 + i * 3.6, TEAK),
        box(0.34, 0.44, 0.08, s * (hx - 0.8), 0.62, -5.9 + i * 3.6, TEAK)
      )
  S.push(box(6.4, 0.3, 0.6, 0, 0.06, -hz - 0.3, OLD), box(6.4, 0.3, 0.6, 0, -0.1, -hz - 0.9, OLD))
  return S
}
const resto = () => {
  // the restaurant of Viikinsaari on the outline of the map: main house with two storeys and rooms under the roof, glazed verandas on the north side and in the south. Pale yellow boards; how it looks in detail is a guess
  const S = [],
    Y = [0.74, 0.6, 0.3],
    T = [0.8, 0.79, 0.74],
    R = [0.06, 0.055, 0.055],
    ST = [0.27, 0.26, 0.25]
  // a wall from a to b (seen from outside a is left): stone foot, boards, windows w wide at the heights v of [lower edge, height]
  const wall = (ax, az, bx, bz, h, rows, w = 1.15, gap = 1.35, door = -1) => {
    const l = hypot(bx - ax, bz - az),
      ux = (bx - ax) / l,
      uz = (bz - az) / l,
      nx = uz,
      nz = -ux,
      n = max(1, Math.round(l / (w + gap))),
      P = (t, y, e) => [ax + ux * t + nx * e, y, az + uz * t + nz * e],
      Q = (t0, t1, y0, y1, e, c, g) =>
        S.push(quads([[P(t0, y0, e), P(t0, y1, e), P(t1, y1, e), P(t1, y0, e)]], c, g || 0, true))
    Q(0, l, -1.6, 0.5, 0.05, ST)
    Q(0, l, 0.5, h, 0, Y)
    for (let t = 0.3; t < l; t += 0.3)
      Q(
        t - 0.012,
        t + 0.012,
        0.5,
        h,
        0.012,
        Y.map((v) => v * 0.62)
      )
    for (const t of [0.09, l - 0.09]) Q(t - 0.1, t + 0.1, 0.5, h, 0.03, T)
    for (const y of [0.56, h - 0.12, ...(h > 5 ? [3.95] : [])]) Q(0, l, y - 0.09, y + 0.09, 0.03, T)
    for (let i = 0; i < n; i++) {
      const c = ((i + 0.5) * l) / n
      rows.forEach(([y, hh], r) => {
        if (i === door && !r) {
          Q(c - 0.6, c + 0.6, 0.5, 2.65, 0.05, T)
          Q(c - 0.48, c + 0.48, 0.55, 2.5, 0.07, [0.1, 0.2, 0.16])
          Q(c - 0.34, c + 0.34, 1.35, 2.35, 0.08, GLASS, 0.5)
          return
        }
        Q(c - w / 2 - 0.12, c + w / 2 + 0.12, y - 0.14, y + hh + 0.16, 0.035, T)
        Q(c - w / 2, c + w / 2, y, y + hh, 0.05, [0.03, 0.045, 0.055], 0)
        Q(c - w / 2, c + w / 2, y, y + hh, 0.052, [0.05, 0.05, 0.05], (i * 7 + r * 3) % 4 ? 1.1 : 0)
        Q(c - 0.03, c + 0.03, y, y + hh, 0.065, T)
        Q(c - w / 2, c + w / 2, y + hh * 0.66, y + hh * 0.66 + 0.05, 0.065, T)
      })
    }
  }
  const block = (x0, x1, z0, z1, h, rows, w, gap, doors = {}) => {
    wall(x0, z0, x1, z0, h, rows, w, gap, doors.n)
    wall(x1, z0, x1, z1, h, rows, w, gap, doors.e)
    wall(x1, z1, x0, z1, h, rows, w, gap, doors.s)
    wall(x0, z1, x0, z0, h, rows, w, gap, doors.w)
  }
  const hip = (x0, x1, z0, z1, y, k, o = 0.7, cut = 1e9) => {
    x0 -= o
    x1 += o
    z0 -= o
    z1 += o
    y -= o * k * 0.4
    const m = min((x1 - x0) / 2, (z1 - z0) / 2, cut),
      t = y + m * k,
      a = [x0, y, z0],
      b = [x1, y, z0],
      c = [x1, y, z1],
      d = [x0, y, z1],
      A = [x0 + m, t, z0 + m],
      B = [x1 - m, t, z0 + m],
      C = [x1 - m, t, z1 - m],
      D = [x0 + m, t, z1 - m]
    S.push(
      quads(
        [
          [a, A, B, b],
          [b, B, C, c],
          [c, C, D, d],
          [d, D, A, a],
          [A, D, C, B]
        ],
        R,
        0,
        true
      )
    )
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, d],
      [d, a]
    ])
      S.push(rod(p, q, 0.09, T, 4))
    return t
  }
  const two = [
      [1.35, 1.6],
      [4.6, 1.5]
    ],
    ver = [[1.0, 1.9]]
  block(-8.4, 7, -9.5, 11, 7.1, two, 1.15, 1.5, { w: 3 })
  const top = hip(-8.4, 7, -9.5, 11, 7.1, 0.82, 0.8, 5.2)
  void top
  block(4, 10.4, -18.6, -1.7, 3.6, ver, 1.55, 0.35, { n: 1, e: 4 })
  hip(4, 10.4, -18.6, -1.7, 3.6, 0.5, 0.45)
  block(-11.6, 9.4, 10.7, 14.8, 3.5, ver, 1.55, 0.35, { s: 5 })
  hip(-11.6, 9.4, 10.7, 14.8, 3.5, 0.5, 0.45)
  for (const [z, s] of [
    [-4.6, -1],
    [0.7, -1],
    [6, -1],
    [-4.6, 1],
    [0.7, 1],
    [6, 1]
  ]) {
    const x = s > 0 ? 7 : -8.4,
      X = x - s * 1.1,
      f = x - s * 3.6
    S.push(
      quads(
        [
          [
            [X, 7.6, z - 1.1],
            [X, 9.3, z - 1.1],
            [X, 10.2, z],
            [X, 9.3, z + 1.1],
            [X, 7.6, z + 1.1]
          ].slice(0, 4),
          [
            [X, 7.6, z - 1.1],
            [X, 9.3, z + 1.1],
            [X, 7.6, z + 1.1]
          ]
        ],
        Y,
        0,
        true
      ),
      quads(
        [
          [
            [X + s * 0.03, 8.1, z - 0.5],
            [X + s * 0.03, 9.2, z - 0.5],
            [X + s * 0.03, 9.2, z + 0.5],
            [X + s * 0.03, 8.1, z + 0.5]
          ]
        ],
        [0.06, 0.06, 0.06],
        1.1,
        true
      ),
      quads(
        [
          [
            [X, 7.4, z - 1.1],
            [X, 9.3, z - 1.1],
            [f, 9.3, z - 1.1]
          ],
          [
            [X, 7.4, z + 1.1],
            [X, 9.3, z + 1.1],
            [f, 9.3, z + 1.1]
          ]
        ],
        Y,
        0,
        true
      ),
      quads(
        [
          [
            [X + s * 0.35, 9.05, z - 1.4],
            [X + s * 0.35, 10.28, z],
            [f, 10.28, z],
            [f, 9.05, z - 1.4]
          ],
          [
            [X + s * 0.35, 9.05, z + 1.4],
            [X + s * 0.35, 10.28, z],
            [f, 10.28, z],
            [f, 9.05, z + 1.4]
          ]
        ],
        R,
        0,
        true
      )
    )
  }
  for (const z of [-3.2, 4.4])
    S.push(box(0.9, 2.2, 0.7, -0.7, 11.8, z, [0.3, 0.1, 0.07]), box(1, 0.14, 0.8, -0.7, 12.9, z, DARK))
  for (const x of [-9.4]) S.push(box(2.2, 0.24, 2.6, x, 0.3, -0.8, ST), box(3, 0.24, 3.2, x - 0.2, 0.08, -0.8, ST))
  return S
}
const hole = () => {
  // winter swimming: an opening kept free of ice, a stage with ladder and railing, a mat, a lamp and a pump that keeps the water moving
  const S = [
    box(4.6, 0.02, 3.4, 0, 0.055, 2.2, ICE, 0.3),
    ...[
      [-2.35, 0.24, 3.5],
      [2.35, 0.24, 3.5]
    ].map(([x, w, l]) => box(w, 0.1, l, x, 0.08, 2.2, [0.6, 0.72, 0.78])),
    box(4.9, 0.1, 0.24, 0, 0.08, 3.95, [0.6, 0.72, 0.78]),
    box(1.1, 0.025, 7, 0, 0.665, -3.2, [0.12, 0.2, 0.12]),
    ...ladder(-1, 1.7, 0.9)
  ]
  for (const s of [-1, 1]) {
    S.push(
      rod([s * 0.75, 0.6, 0.1], [s * 0.75, 1.7, 0.1], 0.03, STEEL, 6),
      rod([s * 0.75, 1.7, 0.1], [s * 0.75, 1.7, -3], 0.028, STEEL, 6),
      rod([s * 0.75, 0.6, -3], [s * 0.75, 1.7, -3], 0.028, STEEL, 6)
    )
  }
  S.push(rod([1.05, 0.5, -0.4], [1.05, 3.4, -0.4], 0.04, DARK, 6), box(0.22, 0.1, 0.34, 1.05, 3.4, -0.25, GLOW, 1.8))
  return S
}
const fishbox = () => [
  cyl(0.11, 0.11, 0.02, 12, 0, 0.012, 0.62, ICE, 0.3),
  bare(new THREE.TorusGeometry(0.16, 0.05, 5, 12).rotateX(PI / 2).translate(0, 0.04, 0.62), [0.8, 0.84, 0.88]),
  box(0.42, 0.34, 0.32, 0, 0.25, 0, [0.05, 0.14, 0.3]),
  box(0.44, 0.05, 0.34, 0, 0.44, 0, DARK),
  rod([0.12, 0.75, 0.32], [0.02, 0.62, 0.62], 0.008, ORANGE, 4),
  rod([0.02, 0.62, 0.62], [0, 0.03, 0.62], 0.003, DARK, 3),
  rod([0.75, 0.05, 0.2], [0.75, 1.15, 0.05], 0.02, [0.7, 0.2, 0.05], 6),
  box(0.5, 0.06, 1.1, -0.95, 0.06, 0.1, [0.05, 0.05, 0.06]),
  box(0.46, 0.22, 0.6, -0.95, 0.18, -0.05, RED)
]
const near = (n, f) => (LOW ? 0.6 : 1) * n
// kind: far limit, make shape, low shape from b metres on, warm: not in winter, cold: only in winter, sh shadow far off
export const KIT = {
  lk_yacht: {
    far: 1200,
    sh: 1,
    b: near(110),
    warm: 1,
    make: () => yacht(9.2, 3, {}),
    low: () => yachtLow(9.2, 3, WHITE, NAVY)
  },
  lk_yacht2: {
    far: 1200,
    sh: 1,
    b: near(110),
    warm: 1,
    make: () => yacht(7.4, 2.5, { hull: NAVY, low: RED, cover: [0.4, 0.05, 0.04] }),
    low: () => yachtLow(7.4, 2.5, NAVY, [0.4, 0.05, 0.04])
  },
  lk_open: {
    far: 700,
    sh: 1,
    b: near(80),
    warm: 1,
    make: () => {
      const H = hull(5.2, 2.05, 0.62, {
          st: 0.86,
          hull: WHITE,
          low: [0.1, 0.12, 0.14],
          bow: 2.3,
          sh: 0.22,
          trim: DARK,
          tr: 0.035
        }),
        S = H.S
      S.push(
        H.deck(-1, 1, [0.5, 0.5, 0.48], 0.34, 0.9, 8),
        H.deck(0.42, 0.99, WHITE, 0.0, 1, 5),
        box(0.86, 0.66, 0.46, 0, 0.6, 0.74, WHITE),
        pane(
          [
            [-0.5, 0.92, 0.98],
            [0.5, 0.92, 0.98],
            [0.42, 1.1, 0.86],
            [-0.42, 1.1, 0.86]
          ],
          [0.3, 0.38, 0.42]
        ),
        rod([-0.42, 1.1, 0.86], [0.42, 1.1, 0.86], 0.012, STEEL, 5),
        bare(new THREE.TorusGeometry(0.17, 0.02, 5, 12).rotateX(-0.5).translate(0, 0.98, 0.44), DARK),
        box(1.5, 0.36, 0.44, 0, 0.46, -1.55, [0.5, 0.42, 0.33]),
        box(1.5, 0.4, 0.09, 0, 0.72, -1.78, [0.5, 0.42, 0.33]),
        ...[0].flatMap((x) => [
          box(0.7, 0.34, 0.44, x, 0.45, -0.1, [0.5, 0.42, 0.33]),
          box(0.7, 0.42, 0.08, x, 0.78, -0.36, [0.5, 0.42, 0.33])
        ]),
        ...outboard(-2.6),
        rod([-0.5, 0.95, 1.9], [0.5, 0.95, 1.9], 0.016, STEEL, 5)
      )
      return S
    },
    low: () => {
      const H = hull(5.2, 2.05, 0.62, { st: 0.86, bow: 2.3, n: 6 })
      H.S.push(
        H.deck(-1, 1, [0.5, 0.5, 0.48], 0.2, 0.9, 4),
        box(1.3, 0.4, 0.4, 0, 0.8, 0.7, GREY),
        box(0.3, 0.6, 0.4, 0, 0.8, -2.8, DARK)
      )
      return H.S
    }
  },
  lk_day: {
    far: 700,
    sh: 1,
    b: near(80),
    warm: 1,
    make: () => {
      const H = hull(6.3, 2.35, 0.78, { st: 0.86, hull: WHITE, up: NAVY, low: DARK, bow: 2.2, sh: 0.26, trim: STEEL }),
        S = H.S
      S.push(
        H.deck(0.3, 1, WHITE, 0.0, 1, 6),
        cabin(2.1, 1.7, 0.75, 1.5, -2.5, 1.35, 1.0, 0.5, [0.05, 0.085, 0.14]),
        cabin(2.16, 2.16, 0.7, 0.82, -3, 1.4, 0.1, 0.02, [0.05, 0.085, 0.14]),
        ...outboard(-3.15, 0.65),
        fender(1.16, 0.2, -0.8),
        fender(-1.16, 0.2, -0.8)
      )
      for (const s of [-1, 1])
        S.push(
          rod([s * 0.75, 0.86, 1.3], [s * 0.4, 1.32, 2.4], 0.016, STEEL, 5),
          rod([s * 0.4, 1.32, 2.4], [0, 1.36, 2.9], 0.016, STEEL, 5)
        )
      return S
    },
    low: () => {
      const H = hull(6.3, 2.35, 0.78, { st: 0.86, up: NAVY, low: DARK, n: 6 })
      H.S.push(H.deck(0.2, 1, WHITE, 0, 1, 3), cabin(2.1, 1.7, 0.75, 1.5, -2.9, 1.35, 1.0, 0.5, [0.05, 0.085, 0.14]))
      return H.S
    }
  },
  lk_boom: {
    far: 260,
    warm: 1,
    make: () => [
      cyl(0.07, 0.07, 6, 7, 0, -3, 0, STEEL)
        .rotateX(PI / 2)
        .translate(0, 0.16, 0),
      rod([0, 0.16, -3], [0, 0.6, -3.1], 0.05, STEEL, 6),
      bare(new THREE.CapsuleGeometry(0.17, 0.5, 3, 8).rotateX(PI / 2).translate(0, 0.07, 2.5), [0.05, 0.1, 0.18])
    ]
  },
  lk_m0: { far: 1500, make: () => SPAR([[3.3, RED]]) },
  lk_m1: { far: 1500, make: () => SPAR([[3.3, GREEN]]) },
  lk_m2: {
    far: 1500,
    make: () =>
      SPAR([
        [2, YEL],
        [1.3, BLACK]
      ])
  },
  lk_m3: {
    far: 1500,
    make: () =>
      SPAR([
        [2, BLACK],
        [1.3, YEL]
      ])
  },
  lk_m4: {
    far: 1500,
    make: () =>
      SPAR([
        [1.6, BLACK],
        [0.8, YEL],
        [0.9, BLACK]
      ])
  },
  lk_m5: {
    far: 1500,
    make: () =>
      SPAR([
        [1.6, YEL],
        [0.8, BLACK],
        [0.9, YEL]
      ])
  },
  lk_m6: {
    far: 1500,
    sh: 1,
    make: () => [
      cyl(1.25, 0.95, 0.8, 9, 0, -0.5, 0, [0.42, 0.41, 0.38]),
      cyl(0.95, 0.62, 0.8, 9, 0, 0.3, 0, WHITE),
      cyl(0.62, 0.36, 0.8, 9, 0, 1.1, 0, WHITE),
      cyl(0.36, 0.2, 0.35, 8, 0, 1.9, 0, WHITE)
    ]
  },
  lk_m7: { far: 1200, make: () => SPAR([[2.9, YEL]]) },
  lk_m8: {
    far: 1500,
    make: () => [
      cyl(0.55, 0.55, 0.7, 14, 0, -0.35, 0, RED),
      ...[0, 1, 2, 3].map((i) =>
        rod(
          [cos(i * 1.571) * 0.36, 0.3, sin(i * 1.571) * 0.36],
          [cos(i * 1.571) * 0.14, 2.2, sin(i * 1.571) * 0.14],
          0.05,
          i & 1 ? WHITE : RED,
          6
        )
      ),
      cyl(0.3, 0.2, 0.9, 10, 0, 0.9, 0, WHITE),
      ball(0.2, 0, 2.45, 0, RED)
    ]
  },
  lk_m9: {
    far: 1500,
    make: () => [
      ...SPAR([
        [1.5, BLACK],
        [0.8, RED],
        [1, BLACK]
      ]),
      ball(0.16, 0, 2.95, 0, BLACK),
      ball(0.16, 0, 3.32, 0, BLACK)
    ]
  },
  lk_m10: {
    far: 1800,
    sh: 1,
    make: () => [
      cyl(1.1, 1.1, 0.7, 12, 0, -0.4, 0, [0.4, 0.4, 0.38]),
      cyl(0.5, 0.34, 3.4, 12, 0, 0.3, 0, WHITE),
      cyl(0.43, 0.4, 0.8, 12, 0, 2, 0, RED),
      cyl(0.55, 0.55, 0.07, 12, 0, 3.7, 0, STEEL),
      cyl(0.16, 0.16, 0.34, 10, 0, 3.78, 0, [1, 0.12, 0.05], 2.2),
      cyl(0.2, 0.03, 0.14, 10, 0, 4.12, 0, DARK),
      ...[0, 1, 2, 3, 4, 5].map((i) =>
        rod([cos(i) * 0.52, 3.72, sin(i) * 0.52], [cos(i) * 0.52, 4.3, sin(i) * 0.52], 0.015, WHITE, 4)
      )
    ]
  },
  lk_m15: {
    far: 1800,
    sh: 1,
    make: () => [
      cyl(1.1, 1.1, 0.7, 12, 0, -0.4, 0, [0.4, 0.4, 0.38]),
      cyl(0.5, 0.34, 3.4, 12, 0, 0.3, 0, WHITE),
      cyl(0.43, 0.4, 0.8, 12, 0, 2, 0, GREEN),
      cyl(0.55, 0.55, 0.07, 12, 0, 3.7, 0, STEEL),
      cyl(0.16, 0.16, 0.34, 10, 0, 3.78, 0, [0.1, 1, 0.35], 2.2),
      cyl(0.2, 0.03, 0.14, 10, 0, 4.12, 0, DARK)
    ]
  },
  lk_m11: {
    far: 500,
    make: () => [
      cyl(0.08, 0.08, 3.2, 7, -0.6, -0.6, 0, WOOD),
      cyl(0.08, 0.08, 3.2, 7, 0.6, -0.6, 0, WOOD),
      box(1.7, 1.1, 0.05, 0, 2.1, 0.05, YEL),
      box(1.5, 0.12, 0.06, 0, 2.1, 0.052, BLACK),
      box(0.12, 0.5, 0.06, 0, 2.3, 0.052, BLACK)
    ]
  },
  lk_m12: { far: 500, make: () => board(seg(9, 0, 1.95, 0.055, 0.6, BLACK, 0.09)) },
  lk_m13: {
    far: 500,
    make: () =>
      board([
        quads(
          [
            [
              [-0.28, 2.4, 0.052],
              [0.28, 2.4, 0.052],
              [0, 2.1, 0.052]
            ],
            [
              [-0.28, 1.5, 0.052],
              [0, 1.8, 0.052],
              [0.28, 1.5, 0.052]
            ]
          ],
          BLACK,
          0,
          true
        )
      ])
  },
  lk_m14: {
    far: 4000,
    sh: 1,
    make: () => [
      cyl(3.2, 2.7, 1.6, 14, 0, -1, 0, [0.38, 0.37, 0.35]),
      cyl(1.75, 1.35, 8, 18, 0, 0.6, 0, WHITE),
      cyl(1.75, 1.75, 0.18, 18, 0, 8.6, 0, [0.5, 0.5, 0.5]),
      cyl(1.0, 1.0, 1.35, 12, 0, 8.78, 0, GLASS),
      cyl(0.3, 0.3, 0.6, 10, 0, 9.1, 0, GLOW, 3),
      cyl(1.25, 0.1, 0.9, 14, 0, 10.13, 0, [0.4, 0.04, 0.03]),
      box(0.8, 1.8, 0.1, 0, 1.6, 1.72, [0.3, 0.05, 0.03]),
      ...[3.6, 6].map((y) => box(0.5, 0.8, 0.1, 0, y, y < 5 ? 1.55 : 1.44, GLASS)),
      ...Array.from({ length: 14 }, (_, i) =>
        rod(
          [cos(i * 0.449) * 1.7, 8.7, sin(i * 0.449) * 1.7],
          [cos(i * 0.449) * 1.7, 9.6, sin(i * 0.449) * 1.7],
          0.02,
          DARK,
          4
        )
      ),
      bare(new THREE.TorusGeometry(1.7, 0.025, 4, 28).rotateX(PI / 2).translate(0, 9.6, 0), DARK)
    ]
  },
  lk_hut: { far: 420, sh: 1, make: () => hut([0.62, 0.6, 0.52], [0.1, 0.17, 0.26]) },
  lk_hut2: { far: 420, sh: 1, make: () => hut([0.36, 0.09, 0.055], WHITE, 1) },
  lk_lad: { far: 260, make: () => ladder(-1.3, 1.62) },
  lk_tower: { far: 900, sh: 1, make: tower },
  lk_ring: {
    far: 220,
    sh: 0,
    make: () => [
      box(0.09, 1.7, 0.09, 0, 0.85, 0, WOOD),
      box(0.62, 0.72, 0.05, 0, 1.35, 0.06, WHITE),
      bare(new THREE.TorusGeometry(0.26, 0.065, 6, 18).translate(0, 1.36, 0.13), ORANGE),
      ...[0, 1, 2, 3].map((i) =>
        box(0.1, 0.16, 0.145, cos(i * 1.571 + 0.78) * 0.26, 1.36 + sin(i * 1.571 + 0.78) * 0.26, 0.13, WHITE)
      ),
      box(0.7, 0.05, 0.3, 0, 1.76, 0.08, RED)
    ]
  },
  lk_float: {
    far: 420,
    warm: 1,
    make: () => [
      box(3, 0.12, 3, 0, 0.36, 0, OLD),
      box(2.6, 0.4, 0.6, 0, 0.1, -1, [0.05, 0.12, 0.3]),
      box(2.6, 0.4, 0.6, 0, 0.1, 1, [0.05, 0.12, 0.3]),
      ...ladder(-0.9, 1.1).map((g) => g.translate(0, -0.22, 1.5))
    ]
  },
  lk_buoy: { far: 300, warm: 1, make: () => [ball(0.2, 0, 0.04, 0, ORANGE, 0, 10)] },
  lk_sw0: { far: 170, warm: 1, make: () => swim([0.09, 0.05, 0.03]) },
  lk_sw1: { far: 170, warm: 1, make: () => swim([0.3, 0.2, 0.09]) },
  lk_sw2: { far: 170, warm: 1, make: () => swim(0, [0.6, 0.08, 0.1]) },
  lk_chim: {
    far: 420,
    sh: 1,
    make: () => [
      box(0.62, 1.5, 0.62, 0, 0.25, 0, [0.3, 0.1, 0.065]),
      box(0.72, 0.12, 0.72, 0, 1.04, 0, [0.2, 0.2, 0.2])
    ]
  },
  lk_resto: { far: 1500, sh: 1, make: resto },
  lk_pavil: { far: 1500, sh: 1, make: pavil },
  lk_hole: { far: 420, cold: 1, make: hole },
  lk_fish: { far: 260, cold: 1, make: fishbox }
}
function yachtLow(L, B, h, c) {
  const F = L * 0.1,
    H = hull(L, B, F, { st: 0.62, hull: h, low: NAVY, bow: 1.8, sh: 0.18, n: 6 }),
    S = H.S,
    zm = L * 0.1,
    y = F
  S.push(
    H.deck(-1, 1, [0.62, 0.6, 0.54], 0.02, 1, 5),
    cabin(B * 0.56, B * 0.46, y, y + 0.4, -L * 0.1, L * 0.24, 0.6, 0.05, WHITE),
    rod([0, y, zm], [0, y + L * 1.22, zm], 0.06, STEEL, 4),
    rod([0, y + 0.9, zm], [0, y + 0.9, zm - L * 0.34], 0.15, c, 4),
    rod([0, H.top(1) + 0.3, L * 0.478], [0, y + L * 1.07, zm + L * 0.03], 0.05, WHITE, 3)
  )
  return S
}
export const sailingHull = (L, B) => geo(yacht(L, B, { rigged: true, ...(L < 8 ? { hull: NAVY, low: RED } : {}) }))
export const geo = (S) =>
  mergeGeometries(
    S.map((g) => {
      g = g.index ? g.toNonIndexed() : g
      g.deleteAttribute('uv')
      return g
    })
  )
// boats that move (lakes.js draws them): sailing with the wind from one side or the other, a rowing boat's oars belong to it
export const MOVE = {
  sail1: () => geo(yacht(9.2, 3, { up: 1 })),
  sail0: () => geo(yacht(9.2, 3, { up: -1 })),
  day1: () => geo(yacht(7.4, 2.5, { hull: CREAM, low: RED, up: 1 })),
  day0: () => geo(yacht(7.4, 2.5, { hull: CREAM, low: RED, up: -1 })),
  motor: () => geo(KIT.lk_open.make()),
  row: () => {
    const H = hull(4.5, 1.5, 0.42, {
      st: 0.62,
      hull: TEAK,
      low: TEAK,
      up: WHITE,
      bow: 1.9,
      sh: 0.2,
      trim: WHITE,
      n: 10
    })
    H.S.push(
      H.deck(-1, 1, WOOD, 0.3, 0.9, 6),
      ...[-1.35, 0, 1.2].map((z) => box(1.25 - abs(z) * 0.2, 0.04, 0.26, 0, 0.36, z, TEAK)),
      ...[-1, 1].map((s) => rod([s * 0.45, 0.62, 0.3], [s * 2.35, 0.03, -0.35], 0.022, TEAK, 5)),
      ...[-1, 1].map((s) => box(0.42, 0.02, 0.13, s * 2.45, 0.03, -0.38, WHITE))
    )
    return geo(H.S)
  }
}
export const mergeKit = (k, low) => geo(low ? KIT[k].low() : KIT[k].make())
