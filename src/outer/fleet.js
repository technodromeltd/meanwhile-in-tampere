// Heavy traffic of the big roads: lorries, tractors with a semitrailer, gravel lorries with a full trailer, and small trailers behind cars.
// Nothing is loaded: the shapes are built here from boxes, a rounded cab and round wheels, for the material and the layout of vehicles3d.js, so there is no new shader.
// Every lorry is a car of the traffic (kt.haul); what it pulls is a second body in T.cars with `tow`: the others see it and bump into it, drive.js does not steer it.
import * as THREE from 'three'
import { QUAL } from '../quality.js'
import { Pool, lin } from '../crowdgpu.js'
import { EX, geom, mat4, material } from '../vehicles3d.js'
const LOW = QUAL.low,
  { hypot, atan2, sin, cos, abs, min, max, PI } = Math,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  wrap = (a) => a - Math.round(a / (2 * PI)) * 2 * PI
export const HAUL = LOW ? 3 : 10,
  TOWS = LOW ? 4 : 14
// lorries on one kilometre of one direction, and how the day treats them: they drive at night too
export const LORRY = { m: 1.5, p: 0.7, s: 0.25, n: 0.2 },
  HOURS = [
    0.4, 0.35, 0.35, 0.4, 0.55, 0.85, 1.05, 1.1, 1.1, 1.1, 1.1, 1.1, 1.05, 1.05, 1.05, 1, 0.9, 0.8, 0.65, 0.55, 0.5,
    0.5, 0.45, 0.4
  ]
const PLAIN = 0,
  GLASS = 9,
  BLACK = 10,
  HEAD = 11,
  TAIL = 12,
  RIM = 13,
  PLATE = 14,
  R = 0.51
const CAB = [
    [0xe8e9e6, 34],
    [0x1f3f7a, 13],
    [0x8f1a1c, 11],
    [0x9a9da0, 10],
    [0x1d4a35, 7],
    [0xd9a514, 6],
    [0x23262a, 9],
    [0xc8541b, 5],
    [0x5c88ad, 5]
  ].map(([h, w]) => ({ c: lin(h), w })),
  BOX = [
    [0xe9eae8, 48],
    [0xc9ccce, 14],
    [0x244a86, 10],
    [0x8c2023, 7],
    [0x24553c, 6],
    [0xd8b23a, 5],
    [0x4a4f55, 6]
  ].map(([h, w]) => ({ c: lin(h), w })),
  TIP = [
    [0xc9621c, 24],
    [0xd6a21a, 22],
    [0x8d9296, 20],
    [0x2a5a8a, 12],
    [0x2c6a45, 12],
    [0x9d2a22, 10]
  ].map(([h, w]) => ({ c: lin(h), w }))
const pick = (l, r) => {
  let s = 0
  for (const o of l) s += o.w
  r *= s
  for (const o of l) if ((r -= o.w) <= 0) return o
  return l[0]
}

// the paint of vehicles3d.js mirrors a row of houses with windows: on a wall 13 m long that looks like a pattern. Its sides look down a little, then they mirror the road
const dip = (x, y, z) => {
  y -= 0.26
  const l = hypot(x, y, z)
  return [x / l, y / l, z / l]
}
// ---- a little workbench. Faces are turned so that they look along `out`
export class Shape {
  constructor() {
    this.P = []
    this.N = []
    this.T = []
    this.K = []
    this.wh = []
  }
  tri(a, b, c, k, o, { ao = 255, n = null, w = 0, uv = null, layer = 0 } = {}) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2]
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    const l = hypot(nx, ny, nz)
    if (l < 1e-9) return
    nx /= l
    ny /= l
    nz /= l
    const f = nx * o[0] + ny * o[1] + nz * o[2] < 0,
      L = f ? [a, c, b] : [a, b, c],
      q = f ? [0, 2, 1] : [0, 1, 2]
    if (f) {
      nx = -nx
      ny = -ny
      nz = -nz
    }
    if (this.flat && k === PLAIN && abs(nx) > 0.9) {
      if (n) n = n.map((m) => dip(...m))
      else [nx, ny, nz] = dip(nx, ny, nz)
    }
    for (let i = 0; i < 3; i++) {
      this.P.push(...L[i])
      const m = n ? n[q[i]] : null
      m ? this.N.push(...m) : this.N.push(nx, ny, nz)
      this.T.push(...(uv ? uv[q[i]] : [0, 0]))
      this.K.push(Array.isArray(ao) ? ao[q[i]] : ao, k, w, layer)
    }
  }
  quad(a, b, c, d, k, o, x = {}) {
    const s = (l, i) => l && [l[i[0]], l[i[1]], l[i[2]]],
      A = [0, 1, 2],
      B = [0, 2, 3],
      y = (i) => ({ ...x, n: s(x.n, i), uv: s(x.uv, i), ao: Array.isArray(x.ao) ? s(x.ao, i) : x.ao })
    this.tri(a, b, c, k, o, y(A))
    this.tri(a, c, d, k, o, y(B))
    return this
  }
  // not: which faces are left out, a string of l r b t f k (left right bottom top front back)
  box(k, x0, x1, y0, y1, z0, z1, not = '', x = {}) {
    const p = (a, b, c) => [a, b, c],
      f = (n, ...q) => {
        if (!not.includes(n)) this.quad(...q, x)
      }
    f('l', p(x0, y0, z0), p(x0, y1, z0), p(x0, y1, z1), p(x0, y0, z1), k, [-1, 0, 0])
    f('r', p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1), k, [1, 0, 0])
    f('b', p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), k, [0, -1, 0])
    f('t', p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1), k, [0, 1, 0])
    f('f', p(x0, y0, z0), p(x1, y0, z0), p(x1, y1, z0), p(x0, y1, z0), k, [0, 0, -1])
    f('k', p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), k, [0, 0, 1])
    return this
  }
  // both sides alike
  pair(k, x0, x1, ...q) {
    this.box(k, x0, x1, ...q)
    return this.box(k, -x1, -x0, ...q)
  }
  // a wall along the car made of upright strips: [z, shade, tilt] from front to back; the shade of a strip holds up to the next one
  wall(s, x, y0, y1, l) {
    for (let i = 0; i + 1 < l.length; i++) {
      const [z0, a, t0 = 0] = l[i],
        [z1, , t1 = 0] = l[i + 1],
        n = (t) => {
          const m = hypot(1, t)
          return [s / m, 0, t / m]
        }
      if (z1 - z0 < 1e-4) continue
      this.quad([s * x, y0, z0], [s * x, y1, z0], [s * x, y1, z1], [s * x, y0, z1], PLAIN, [s, 0, 0], {
        ao: a,
        n: [n(t0), n(t0), n(t1), n(t1)]
      })
    }
    return this
  }
  // a wheel that turns: x of its outer face, its slot in uWh. Front rims bulge, rear rims are hollow
  wheel(x, z, r = R, wide = 0.3, bulge = false, n = 18) {
    const s = Math.sign(x),
      i = this.wh.push([x - (s * wide) / 2, r, z, r]),
      w = Shape.slot + i,
      o = [s, 0, 0],
      ring = (R0, x0, R1, x1, k, f, ao) => {
        for (let j = 0; j < n; j++) {
          const a = (j * 2 * PI) / n,
            b = ((j + 1) * 2 * PI) / n,
            p = (R_, X, t) => [X, r + sin(t) * R_, z + cos(t) * R_]
          this.quad(
            p(R0, x0, a),
            p(R1, x1, a),
            p(R1, x1, b),
            p(R0, x0, b),
            k,
            f || [0, sin((a + b) / 2), cos((a + b) / 2)],
            {
              w,
              ao: ao ? ao(j) : 255,
              n: f
                ? null
                : [
                    [0, sin(a), cos(a)],
                    [0, sin(a), cos(a)],
                    [0, sin(b), cos(b)],
                    [0, sin(b), cos(b)]
                  ]
            }
          )
        }
      }
    ring(r, x - s * wide, r, x, BLACK, null, (j) => (j & 1 ? 255 : 150))
    ring(r, x, r * 0.62, x, BLACK, o, () => 255)
    const d = bulge ? 0.05 : -0.16
    ring(r * 0.62, x, r * 0.54, x + s * d * 0.4, RIM, o, () => 200)
    ring(r * 0.54, x + s * d * 0.4, r * 0.3, x + s * d, RIM, o, (j) => (j % 3 ? 255 : 70))
    ring(r * 0.3, x + s * d, 0.001, x + s * (d + 0.06), RIM, o, () => 235)
    return this
  }
  axle(z, r = R, bulge = false, hw = 1.24, wide = bulge ? 0.32 : 0.58) {
    this.wheel(hw, z, r, wide, bulge)
    return this.wheel(-hw, z, r, wide, bulge)
  }
  plate(y, z, s) {
    const l = -s * 0.221
    return this.quad([l, y + 0.058, z], [l, y - 0.058, z], [-l, y - 0.058, z], [-l, y + 0.058, z], PLATE, [0, 0, s], {
      uv: [
        [0, 0],
        [0, 1],
        [1, 1],
        [1, 0]
      ],
      layer: 0
    })
  }
  done() {
    const n = this.P.length / 3,
      b = new ArrayBuffer(n * 32),
      F = new Float32Array(b),
      H = new Int16Array(b),
      B = new Uint8Array(b)
    for (let i = 0; i < n; i++) {
      const o = i * 8
      for (let k = 0; k < 3; k++) {
        F[o + k] = this.P[i * 3 + k]
        H[o * 2 + 10 + k] = this.N[i * 3 + k] * 32767
      }
      F[o + 3] = this.T[i * 2]
      F[o + 4] = this.T[i * 2 + 1]
      for (let k = 0; k < 4; k++) B[o * 4 + 28 + k] = this.K[i * 4 + k]
    }
    Shape.slot += this.wh.length
    this.tris = n / 3
    return geom(
      F,
      H,
      B,
      n > 65535 ? Uint32Array.from({ length: n }, (_, i) => i) : Uint16Array.from({ length: n }, (_, i) => i)
    )
  }
}
Shape.slot = 0
// ---- the cab: outlines seen from above, one over the other, with a round front. zf = its front, zb = its back
function cab(S, zf, zb, high) {
  const fz = zf + 1.35
  const w = 1.24,
    at = (dz, wx) => [
      [-wx, zb],
      [-wx, zf + dz + 0.42],
      [-wx + 0.05, zf + dz + 0.2],
      [-wx + 0.2, zf + dz + 0.05],
      [-wx + 0.52, zf + dz],
      [wx - 0.52, zf + dz],
      [wx - 0.2, zf + dz + 0.05],
      [wx - 0.05, zf + dz + 0.2],
      [wx, zf + dz + 0.42],
      [wx, zb]
    ],
    nor = [
      [-1, 0],
      [-0.97, -0.24],
      [-0.85, -0.53],
      [-0.4, -0.92],
      [-0.08, -1],
      [0.08, -1],
      [0.4, -0.92],
      [0.85, -0.53],
      [0.97, -0.24],
      [1, 0]
    ]
  const L = [
    [0.3, 0.12, w - 0.03],
    [0.42, 0, w],
    [0.98, 0, w],
    [1.06, 0.03, w],
    [1.98, 0.05, w],
    [2.9, 0.24, w - 0.02],
    [3.12, 0.4, w - 0.05],
    [3.2, 0.62, w - 0.14]
  ]
  for (let b = 0; b + 1 < L.length; b++) {
    const [y0, d0, w0] = L[b],
      [y1, d1, w1] = L[b + 1],
      A = at(d0, w0),
      C = at(d1, w1),
      up = b > 4 ? 0.45 : b === 4 ? 0.2 : 0
    for (let i = 0; i < 9; i++) {
      const o = [(A[i][0] + A[i + 1][0]) / 2, 0.2 * up, i > 0 && i < 8 ? -1 : 0],
        n = (j) => {
          const [x, z] = nor[j],
            m = hypot(1, up)
          return [x / m, up / m, z / m]
        },
        side = i === 0 || i === 8,
        arch = side && b < 3
      if (arch) {
        const j = i ? 9 : 0,
          m = i ? 8 : 1,
          X0 = A[j][0],
          X1 = C[j][0],
          f0 = A[m][1],
          f1 = C[m][1],
          v = (z0, z1, z2, z3) =>
            S.quad([X0, y0, z0], [X0, y0, z1], [X1, y1, z2], [X1, y1, z3], b === 0 ? BLACK : PLAIN, [i ? 1 : -1, 0, 0])
        v(f0, fz - 0.6, fz - 0.6, f1)
        if (zb > fz + 0.62) v(fz + 0.6, zb, zb, fz + 0.6)
        continue
      }
      const k = b === 4 && i > 1 && i < 7 ? GLASS : b === 3 && i > 2 && i < 6 ? BLACK : b === 0 ? BLACK : PLAIN
      S.quad(
        [A[i][0], y0, A[i][1]],
        [A[i + 1][0], y0, A[i + 1][1]],
        [C[i + 1][0], y1, C[i + 1][1]],
        [C[i][0], y1, C[i][1]],
        k,
        side ? [i ? 1 : -1, 0, 0] : o,
        { n: side ? null : [n(i), n(i + 1), n(i + 1), n(i)] }
      )
    }
  }
  const top = at(0.62, w - 0.14)
  for (let i = 1; i < 9; i++)
    S.tri(
      [0, 3.24, zb],
      [top[i][0], 3.2, top[i][1]],
      [top[i + 1 > 9 ? 9 : i + 1][0], 3.2, top[i + 1 > 9 ? 9 : i + 1][1]],
      PLAIN,
      [0, 1, 0]
    )
  S.tri([0, 3.24, zb], [-w + 0.14, 3.2, zb], [-w + 0.14, 3.2, zf + 1.04], PLAIN, [0, 1, 0])
  S.tri([0, 3.24, zb], [w - 0.14, 3.2, zb], [w - 0.14, 3.2, zf + 1.04], PLAIN, [0, 1, 0])
  S.quad([-w, 0.9, zb], [w, 0.9, zb], [w - 0.1, 3.2, zb], [-w + 0.1, 3.2, zb], BLACK, [0, 0, 1])
  if (high) {
    const x = w - 0.16,
      z = zf + 0.95
    S.quad([-x, 3.18, z], [x, 3.18, z], [x - 0.05, high, zb - 0.1], [-x + 0.05, high, zb - 0.1], PLAIN, [0, 0.6, -1])
    for (const s of [1, -1])
      S.quad(
        [s * x, 3.16, z],
        [s * (x - 0.05), high, zb - 0.1],
        [s * (x - 0.03), high, zb + 0.12],
        [s * x, 3.16, zb + 0.12],
        PLAIN,
        [s, 0, 0]
      )
  }
  for (const s of [1, -1]) {
    const X = s * (w + 0.006),
      q = (z0, z1, y0, y1, k, e = 0, ao) =>
        S.quad(
          [X + s * e, y0, z0],
          [X + s * e, y0, z1],
          [X + s * e, y1, z1],
          [X + s * e, y1, z0],
          k,
          [s, 0, 0],
          ao ? { ao } : {}
        )
    S.quad(
      [X, 1.93, zf + 0.5],
      [X, 1.93, zf + 1.5],
      [X - s * 0.02, 2.82, zf + 1.5],
      [X - s * 0.02, 2.82, zf + 0.66],
      GLASS,
      [s, 0, 0]
    )
    q(zf + 1.56, zf + 1.58, 0.95, 2.95, BLACK)
    q(zf + 0.46, zf + 0.48, 0.95, 1.9, BLACK)
    q(zf + 1.36, zf + 1.52, 1.68, 1.73, BLACK, 0.012)
    if (zb - zf > 2.1) q(zf + 1.75, zb - 0.12, 1.95, 2.6, GLASS)
    S.box(BLACK, min(s * 1.3, s * 1.42), max(s * 1.3, s * 1.42), 2.05, 2.75, zf + 0.12, zf + 0.32).box(
      BLACK,
      min(s * 1.18, s * 1.32),
      max(s * 1.18, s * 1.32),
      2.68,
      2.73,
      zf + 0.2,
      zf + 0.26
    ) // mirror
    S.quad(
      [s * 0.72, 0.6, zf - 0.012],
      [s * 1.02, 0.6, zf + 0.03],
      [s * 1.02, 0.84, zf + 0.03],
      [s * 0.72, 0.84, zf - 0.012],
      HEAD,
      [0, 0, -1]
    )
    S.box(BLACK, min(s * 0.9, s * 1.23), max(s * 0.9, s * 1.23), 0.36, 0.42, zf + 0.75, zf + 1.45)
  }
  for (let y = 1.16; y < 1.8; y += 0.15) S.box(PLAIN, -0.7, 0.7, y, y + 0.045, zf - 0.005, zf + 0.05, 'k', { ao: 215 })
  S.box(BLACK, -0.55, 0.55, 0.46, 0.62, zf - 0.008, zf + 0.02, 'k').box(
    BLACK,
    -1.02,
    1.02,
    2.86,
    2.93,
    zf + 0.02,
    zf + 0.3
  )
  S.plate(0.76, zf - 0.02, -1)
  return S
}
// frame, tank, wheels and mudguards behind the cab. ax = the rear axles
const frame = (S, z0, z1, fz, ax, end) => {
  S.pair(BLACK, 0.36, 0.48, 0.72, 1.0, z0, z1).box(BLACK, -0.36, 0.36, 0.74, 0.92, z0, z0 + 1.4)
  S.axle(fz, R, true)
  for (const z of ax) S.axle(z).pair(BLACK, 0.68, 1.25, 1.09, 1.13, z - 0.6, z + 0.6)
  S.pair(BLACK, 0.7, 1.25, 1.1, 1.14, fz - 0.62, fz + 0.62)
  if (end) {
    S.box(BLACK, -1.2, 1.2, 0.48, 0.62, z1 - 0.12, z1)
    for (const s of [1, -1])
      S.quad(
        [s * 0.72, 0.66, z1 + 0.01],
        [s * 1.12, 0.66, z1 + 0.01],
        [s * 1.12, 0.8, z1 + 0.01],
        [s * 0.72, 0.8, z1 + 0.01],
        TAIL,
        [0, 0, 1]
      ).box(BLACK, min(s * 0.68, s * 1.16), max(s * 0.68, s * 1.16), 0.62, 0.84, z1 - 0.1, z1)
    S.plate(0.74, z1 + 0.012, 1)
  }
  return S
}
// box of a lorry or a trailer. kind 0 smooth with narrow joints, 1 curtain with straps
function boxed(S, z0, z1, y0, y1, curtain) {
  S.flat = true
  const w = 1.27,
    l = []
  if (curtain) {
    l.push([z0, 150], [z0 + 0.12, 255, 0])
    const n = Math.round((z1 - z0 - 0.3) / 0.62),
      d = (z1 - z0 - 0.3) / n
    for (let i = 0; i < n; i++) {
      const a = z0 + 0.12 + i * d
      l.push([a + 0.001, 238, 0.16], [a + d * 0.45, 255, -0.1], [a + d * 0.9, 120, 0.02], [a + d - 0.001, 245, 0.1])
    }
    l.push([z1 - 0.13, 150], [z1, 0])
  } else {
    l.push([z0, 200], [z0 + 0.07, 255])
    for (let a = z0 + 1.25; a < z1 - 0.6; a += 1.25) l.push([a, 175], [a + 0.035, 255])
    l.push([z1 - 0.07, 200], [z1, 0])
  }
  for (const s of [1, -1]) {
    S.wall(s, w, y0 + 0.14, y1 - 0.1, l)
    S.wall(s, w + 0.012, y0, y0 + 0.14, [
      [z0, 175],
      [z1, 0]
    ]).wall(s, w + 0.012, y1 - 0.1, y1, [
      [z0, 205],
      [z1, 0]
    ])
  }
  S.quad([-w, y1, z0], [w, y1, z0], [w, y1, z1], [-w, y1, z1], PLAIN, [0, 1, 0])
    .quad([-w, y0, z0], [w, y0, z0], [w, y0, z1], [-w, y0, z1], BLACK, [0, -1, 0])
    .quad([-w, y0, z0], [w, y0, z0], [w, y1, z0], [-w, y1, z0], PLAIN, [0, 0, -1], { ao: 235 })
  for (const s of [1, -1]) {
    const x = (a, b) => [min(s * a, s * b), max(s * a, s * b)]
    S.quad([s * 0.012, y0, z1], [s * w, y0, z1], [s * w, y1, z1], [s * 0.012, y1, z1], PLAIN, [0, 0, 1], { ao: 240 })
    for (const a of [0.3, 0.86]) S.box(RIM, ...x(a, a + 0.035), y0 + 0.05, y1 - 0.06, z1, z1 + 0.035, 'f')
    for (const h of [0.2, 0.5, 0.8])
      S.box(BLACK, ...x(1.15, w), y0 + (y1 - y0) * h, y0 + (y1 - y0) * h + 0.06, z1, z1 + 0.025, 'f')
  }
  S.box(BLACK, -0.012, 0.012, y0, y1, z1 - 0.02, z1 + 0.004, 'f')
  return S
}
// open body for gravel, with ribs and a dark cover over the load
function tipper(S, z0, z1, y0, y1) {
  S.flat = true
  const w = 1.25
  S.box(PLAIN, -w, w, y0, y1, z0, z1, 't').box(
    BLACK,
    -w + 0.06,
    w - 0.06,
    y1 - 0.1,
    y1 - 0.06,
    z0 + 0.05,
    z1 - 0.05,
    'lrbfk'
  )
  for (let z = z0 + 0.1; z < z1 - 0.05; z += 0.78)
    S.pair(PLAIN, w, w + 0.05, y0 + 0.05, y1 - 0.08, z, z + 0.1, 'b', { ao: 225 })
  S.pair(PLAIN, w - 0.02, w + 0.06, y1 - 0.1, y1, z0, z1, '', { ao: 240 })
    .box(PLAIN, -w, w, y1 - 0.02, y1 + 0.16, z0, z0 + 0.08)
    .pair(PLAIN, 0.5, 0.6, y0 + 0.05, y1 - 0.05, z1, z1 + 0.05, 'f', { ao: 220 })
  return S
}
const rear = (S, z) => {
  S.box(BLACK, -1.2, 1.2, 0.5, 0.62, z - 0.12, z)
  for (const s of [1, -1])
    S.box(BLACK, min(s * 0.68, s * 1.2), max(s * 0.68, s * 1.2), 0.62, 0.86, z - 0.1, z).quad(
      [s * 0.72, 0.66, z + 0.01],
      [s * 1.16, 0.66, z + 0.01],
      [s * 1.16, 0.81, z + 0.01],
      [s * 0.72, 0.81, z + 0.01],
      TAIL,
      [0, 0, 1]
    )
  return S.plate(0.74, z + 0.012, 1)
}
const guards = (S, z0, z1) => S.pair(RIM, 1.18, 1.21, 0.5, 0.6, z0, z1).pair(RIM, 1.18, 1.21, 0.74, 0.84, z0, z1)
// ---- the types. All lengths in metres, the front looks along -z, z = 0 is the middle. hk = where the next one is hung on, l: from the hook to the middle of its axles
export const DRAW = {
  tractor: (S) => {
    cab(S, -3.4, -1.15, 3.85)
    frame(S, -1.2, 3.4, -2.05, [1.55, 2.85], true)
    return S.box(BLACK, -0.55, 0.55, 1.0, 1.16, 1.1, 2.1)
      .pair(PLAIN, 0.75, 1.23, 0.45, 1.04, -1.05, 0.85, '', { ao: 240 })
      .box(BLACK, -1.0, 1.0, 1.15, 1.6, -1.12, -1.0)
  },
  rigid: (S) => {
    cab(S, -5.2, -3.1, 0)
    frame(S, -3.1, 5.2, -3.85, [1.55, 2.85], true)
    return guards(S.pair(RIM, 0.7, 1.22, 0.45, 1.02, -2.9, -1.6), -1.4, 0.8)
  },
  rbox: (S) => boxed(S, -2.95, 5.12, 1.15, 3.9, false),
  rtip: (S) => tipper(S, -2.85, 5.0, 1.16, 2.45),
  semi: (S) => {
    boxed(S, -6.8, 6.8, 1.24, 4.0, false)
    return tail(S)
  },
  curtain: (S) => {
    boxed(S, -6.8, 6.8, 1.24, 4.0, true)
    return tail(S)
  },
  dbox: (S) => {
    boxed(S, -5.4, 5.6, 1.2, 3.9, false)
    return dolly(S, 5.6)
  },
  dtip: (S) => {
    tipper(S, -5.4, 5.5, 1.2, 2.5)
    return dolly(S, 5.6)
  },
  small: (S) => {
    S.box(PLAIN, -0.78, 0.78, 0.48, 0.52, -1.0, 1.45)
      .pair(PLAIN, 0.75, 0.78, 0.5, 0.92, -1.0, 1.45)
      .box(PLAIN, -0.78, 0.78, 0.5, 0.92, -1.0, -0.97)
      .box(PLAIN, -0.78, 0.78, 0.5, 0.92, 1.42, 1.45)
      .box(BLACK, -0.75, 0.75, 0.86, 0.9, -0.97, 1.42, 'lrbfk')
      .box(BLACK, -0.05, 0.05, 0.4, 0.48, -2.1, -0.9)
      .pair(BLACK, 0.8, 1.0, 0.62, 0.66, 0.05, 0.75)
      .wheel(1.0, 0.4, 0.29, 0.18, false, 12)
      .wheel(-1.0, 0.4, 0.29, 0.18, false, 12)
    for (const s of [1, -1])
      S.quad(
        [s * 0.5, 0.38, 1.47],
        [s * 0.76, 0.38, 1.47],
        [s * 0.76, 0.48, 1.47],
        [s * 0.5, 0.48, 1.47],
        TAIL,
        [0, 0, 1]
      )
    return S.plate(0.42, 1.475, 1)
  }
}
const tail = (S) => {
  S.pair(BLACK, 0.4, 0.52, 0.86, 1.24, -3.3, 6.7).box(BLACK, -0.7, 0.7, 1.16, 1.24, -6.6, -5)
  for (const z of [2.5, 3.81, 5.12]) S.axle(z)
  S.pair(BLACK, 0.5, 0.62, 0.25, 1.2, -3.1, -2.95)
  guards(S, -2.5, 1.7)
  return rear(S, 6.8)
}
const dolly = (S, z) => {
  S.pair(BLACK, 0.4, 0.52, 0.82, 1.2, -5.3, z)
    .box(BLACK, -0.07, 0.07, 0.62, 0.74, -7.5, -5)
    .box(BLACK, -0.8, 0.8, 0.78, 0.9, -5.2, -2.9)
  for (const a of [-4.7, -3.4, 2.7, 4.0]) S.axle(a)
  guards(S, -2.4, 1.9)
  return rear(S, z)
}
// kt: L W of the body itself, fr bk from the reference point (the front axle) to the ends of the whole train
const TYPE = {
    tractor: { L: 6.8, fz: -2.05, az: 1.55, hk: [1.12, 1.6] },
    rigid: { L: 10.4, fz: -3.85, az: 1.9, hk: [0.68, 5.25] }
  },
  PULL = {
    semi: { L: 13.6, hz: -5.2, az: 3.81 },
    curtain: { L: 13.6, hz: -5.2, az: 3.81 },
    dbox: { L: 11.2, hz: -7.5, az: 0.6 },
    dtip: { L: 11.2, hz: -7.5, az: 0.6 },
    small: { L: 2.6, W: 1.9, hz: -2.1, az: 0.4 }
  }
// what drives together: cab, body on its own frame, trailer, how often
const TRAIN = [
  ['tractor', null, 'semi', 30],
  ['tractor', null, 'curtain', 26],
  ['rigid', 'rbox', null, 20],
  ['rigid', 'rtip', 'dtip', 10],
  ['rigid', 'rtip', null, 6],
  ['rigid', 'rbox', 'dbox', 8]
].map(([a, b, t, w]) => ({ a, b, t, w }))
const CARGO = ['wagon', 'estate_old', 'suv_mid', 'suv_large', 'van', 'suv'],
  NEARL = LOW ? 60 : 135
export class Fleet {
  constructor(F) {
    Object.assign(this, { F, T: F.T, on: false, state: 0, tows: [], P: {}, X: {}, stat: { made: 0 } })
  }
  // the shapes one after the other between two pictures, once the cars are there
  start(V) {
    if (this.state) return
    this.state = 1
    this.V = V
    const wh = Array.from({ length: 58 } /* as long as uWh in vehicles3d.js */, () => new THREE.Vector4(0, 0, 0, 1)),
      u = { ...V.def.uniforms, uWh: { value: wh } }
    this.mat = material({ ...V.def, uniforms: u }, 'vehicle')
    this.g = V.g
    Shape.slot = 0
    const jobs = Object.keys(DRAW).map((k) => () => {
      const S = new Shape(),
        s0 = Shape.slot
      DRAW[k](S)
      S.wh.forEach((w, i) => wh[s0 + i].set(...w))
      this.P[k] = new Pool(this.g, S.done(), this.mat, k === 'small' ? 4 : 8, EX, { cast: true })
      this.P[k].tris = S.tris
    })
    jobs.push(
      () => {
        const S = new Shape()
        S.box(PLAIN, -0.5, 0.5, 0.28, 1, -0.5, 0.5, 'b').box(BLACK, -0.46, 0.46, 0.05, 0.28, -0.48, 0.48, 't')
        for (const s of [1, -1])
          S.quad(
            [s * 0.28, 0.14, 0.503],
            [s * 0.46, 0.14, 0.503],
            [s * 0.46, 0.2, 0.503],
            [s * 0.28, 0.2, 0.503],
            TAIL,
            [0, 0, 1]
          )
        this.P.farB = new Pool(this.g, S.done(), this.mat, 16, EX, { recv: false })
      },
      () => {
        const S = new Shape()
        S.box(PLAIN, -1.2, 1.2, 0.4, 3.3, 0, 2.2)
          .box(GLASS, -1.12, 1.12, 1.98, 2.9, -0.03, 0.02, 'k')
          .box(BLACK, -1.1, 1.1, 0.1, 0.4, 0.1, 6.5)
          .box(BLACK, -0.7, 0.7, 1.1, 1.8, -0.03, 0.02, 'k')
        for (const s of [1, -1])
          S.quad(
            [s * 0.7, 0.6, -0.04],
            [s * 1.05, 0.6, -0.04],
            [s * 1.05, 0.85, -0.04],
            [s * 0.7, 0.85, -0.04],
            HEAD,
            [0, 0, -1]
          )
        this.P.farC = new Pool(this.g, S.done(), this.mat, 12, EX, { recv: false })
      }
    )
    const next = async () => {
      for (const j of jobs) await V.jobs.add(j)
      this.types()
      const f = V.flush,
        me = this
      V.flush = function (h) {
        f.call(this, h)
        for (const k in me.P) me.P[k].flush()
      }
      this.on = true
      this.F.dirty = true
    }
    next().catch((e) => console.warn('no lorries:', e.message))
  }
  types() {
    const q = (n, L) => ({ name: 'truck', kind: n, traffic_share: 0, dims_m: [2.55, 3.9, L], wheel_radius: R })
    for (const t of TRAIN) {
      const a = TYPE[t.a],
        p = t.t && PULL[t.t],
        ro = a.az,
        wb = a.az - a.fz,
        end = p ? a.hk[1] - p.hz + p.L / 2 : a.L / 2
      t.kt = {
        k: 13,
        name: 'truck',
        haul: true,
        q: q('Lorry', a.L),
        P: Array(4).fill(this.P[t.a]),
        wb,
        ro,
        rf: wb,
        L: a.L,
        W: 2.55,
        fr: a.L / 2 + a.fz,
        bk: end - a.fz,
        hk: a.hk,
        tr: t
      }
    }
    for (const k in PULL) {
      const p = PULL[k]
      p.kt = {
        k: 13,
        name: 'trailer',
        haul: true,
        q: q('Trailer', p.L),
        P: Array(4).fill(this.P[k]),
        L: p.L,
        W: p.W || 2.55,
        wb: p.az - p.hz,
        ro: p.az,
        key: k,
        ...p
      }
    }
    const T = this.T
    for (let i = 0; i < TOWS; i++) {
      const c = {
        tow: null,
        isTow: true,
        t: 1,
        v: 0,
        x: 1e6,
        y: 0,
        z: 0,
        a: 0,
        p: 0,
        e: null,
        far: 1,
        c: T.cars[0].c,
        m: new Float32Array(16),
        e_: [new Float32Array(4), new Float32Array(4)]
      }
      this.tows.push(c)
      T.cars.push(c)
    }
  }
  col(e, l, no, r) {
    const p = pick(l, r()).c,
      v = (l === CAB ? 0.9 : 1.02) + r() * 0.2
    e[0] = p[0] * v
    e[1] = p[1] * v
    e[2] = p[2] * v
    e[3] = (no + 0.5) / 4096
  }
  hang(c, key, colour) {
    const t = this.tows.find((o) => !o.tow)
    if (!t) return false
    const r = this.T.r
    t.kt = PULL[key].kt
    t.tow = c
    t.ok = false
    t.hit = null
    t.e = c.e
    t.rec = null
    t.bd = null
    const no = (t.no ??= this.V.plate(c))
    if (colour) t.e_[0].set([colour[0], colour[1], colour[2], (no + 0.5) / 4096])
    else if (key === 'small') {
      const g = 0.18 + r() * 0.2
      t.e_[0].set([g, g * 1.01, g * 1.03, (no + 0.5) / 4096])
    } else this.col(t.e_[0], BOX, no, r)
    c.tl = t
    c.tb = c.kt.haul ? undefined : (c.kt.L || 4.4) / 2 + 3.6
    return true
  }
  // a lorry takes its place on the street: which one it is now. False: no trailer is free
  dress(c, k) {
    this.drop(c)
    const r = this.T.r
    if (k !== 'H') {
      if (this.on && k !== 'c' && !c.taxi && CARGO.includes(c.kt?.name) && r() < 0.07) this.hang(c, 'small')
      return true
    }
    const free = this.tows.some((o) => !o.tow)
    let t = TRAIN[this.force] || pick(TRAIN, r())
    if (t.t && !free) t = TRAIN[2]
    c.kt = t.kt
    c.k = 13
    c.taxi = false
    c.D = null
    c.st = null
    if (!c.own) {
      c.own = true
      c.e_ = [new Float32Array(4), new Float32Array(4)]
      c.m = new Float32Array(16)
    }
    const e = c.e_[0],
      b = (c.e2 ||= new Float32Array(4))
    this.col(e, CAB, (c.no ??= this.V.plate(c)), r)
    if (t.b) this.col(b, t.b === 'rtip' ? TIP : BOX, 0, r)
    if (t.b === 'rbox' && r() < 0.35) b.set(e)
    if (t.t) this.hang(c, t.t, t.b ? [...b] : null)
    this.stat.made++
    return true
  }
  drop(c) {
    const t = c.tl
    if (!t) return
    this.free(t)
    t.tow = null
    t.e = null
    t.x = 1e6
    c.tl = null
    c.tb = undefined
  }
  free(t) {
    if (!t.hit) return
    const X = this.T.crash
    X?.free(t.hit)
    t.hit = null
    t.ok = false
  }
  // ---- the picture. Called by vehicles3d.js for lorries and for everything that is pulled
  draw(c, dt, C, sh, night) {
    const V = this.V
    if (!this.on) return
    if (c.isTow) {
      if (!c.tow) return
      if (!c.tow.e || c.tow.tl !== c) {
        this.free(c)
        c.tow = null
        c.e = null
        return
      }
      this.pull(c, dt, C)
    } else V.pose(c, dt, hypot(c.x - C.x, c.z - C.z))
    const kt = c.kt,
      x = c.mx ?? c.x,
      y = c.my ?? c.y,
      z = c.mz ?? c.z,
      d = hypot(x - C.x, z - C.z, y - C.y)
    if (d > V.F) return
    const rad = kt.L / 2 + 1.5,
      vis = V.view.has(x, y + 1.6, z, rad),
      st = c.e_[1],
      r = (c.rec ||= {
        d: { m: c.m, e: c.e_ },
        b: { m: c.m, e: [c.e2, st] },
        f: { m: new Float32Array(16), e: c.e_ },
        g: { m: new Float32Array(16), e: [c.e2, st] }
      })
    r.b.e[0] = c.e2 || c.e_[0]
    r.g.e[0] = r.b.e[0]
    if (d < NEARL * (c.lod ? 1 : 1.06)) {
      c.lod = 0
      const P = [this.P[c.isTow ? kt.key : kt.tr.a], c.isTow ? null : this.P[kt.tr.b]],
        cast = d < sh
      for (let i = 0; i < 2; i++)
        if (P[i]) {
          const q = i ? r.b : r.d
          if (vis) P[i].vis.push(q)
          else if (cast && V.view.has(x, y + 1.6, z, rad + 14)) P[i].shd.push(q)
        }
      if (vis && d < 130) V.mark(c.m, 0, 0, kt.W / 2 + 0.3, kt.L / 2 + 0.3, 0.86 * min(1, (130 - d) / 40))
    } else {
      c.lod = 1
      if (!vis) return
      const far = (q, h, z0, z1, w) => {
        const m = q.m,
          s = c.m
        m.set(s)
        for (let i = 0; i < 3; i++) {
          m[i] = s[i] * w
          m[4 + i] = s[4 + i] * h
          m[8 + i] = s[8 + i] * (z1 - z0)
          m[12 + i] = s[12 + i] + (s[8 + i] * (z0 + z1)) / 2
        }
        this.P.farB.vis.push(q)
      }
      if (c.isTow) far(r.f, kt.key === 'small' ? 0.92 : kt.key === 'dtip' ? 2.5 : 4, -kt.L / 2, kt.L / 2, kt.W)
      else {
        const m = r.f.m
        m.set(c.m)
        for (let i = 0; i < 3; i++) m[12 + i] -= c.m[8 + i] * (kt.L / 2)
        this.P.farC.vis.push(r.f)
        if (kt.tr.b) far(r.g, kt.tr.b === 'rtip' ? 2.45 : 3.9, -2.9, 5.1, 2.5)
      }
    }
    if (!c.isTow && night > 0.05 && d < 170) V.beam(c.m, kt.L / 2, 0.34 * night)
  }
  // the hook leads, the axles follow: no steering of its own
  pull(t, dt, C) {
    const c = t.tow,
      k = t.kt,
      X = this.T.crash
    t.e = c.e
    t.v = c.v
    if (t.hit) {
      const b = t.hit
      if (!c.hit && !t.w8) {
        t.w8 = true
        const q = X.body(c, 1)
        X.sync(q)
        X.wake(q)
        const i = X.out.indexOf(b)
        if (i >= 0) X.out.splice(i, 1)
      } else if (!c.hit) {
        t.w8 = false
        this.free(t)
      }
      if (t.hit) {
        t.x = b.x
        t.y = b.y
        t.z = b.z
        t.a = b.a
        t.p = b.p
        t.ok = false
        mat4(t.m, b.x, b.y, b.z, b.a, b.p, b.r)
        t.e_[1][2] = c.e_[1][2]
        return
      }
    }
    const m = c.m,
      hz = c.kt.hk ? c.kt.hk[1] : (c.kt.L || 4.4) / 2 + 0.08,
      hx = m[12] + m[8] * hz,
      hy = m[13] + m[9] * hz,
      H = m[14] + m[10] * hz,
      l = k.az - k.hz
    if (!t.ok) {
      t.a = c.a
      t.ax = hx + sin(t.a) * l
      t.az = H + cos(t.a) * l
      t.ay = undefined
      t.ok = true
      t.roll = 0
      t.spin = 0
    }
    const D = hypot(hx - C.x, H - C.z)
    let dx = hx - t.ax,
      dz = H - t.az
    const n = hypot(dx, dz) || 1
    if (n > l + 12) {
      t.ok = false
      return this.pull(t, dt, C)
    }
    dx /= n
    dz /= n
    const mv = n - l
    t.ax += dx * mv
    t.az += dz * mv
    t.spin += abs(mv)
    t.a = atan2(-dx, -dz)
    const W = this.V.W,
      g = D < 240 ? W.ground(t.ax, t.az, t.ay ?? hy + 0.4) : hy
    if (t.ay === undefined || abs(g - t.ay) > 1.2) t.ay = g
    else t.ay += (g - t.ay) * min(1, dt * 14)
    if (abs(t.ay - hy) > l * 0.2) t.ay = hy + clamp(t.ay - hy, -l * 0.2, l * 0.2)
    if (D < 45) {
      const q = 0.85,
        a = W.ground(t.ax + dz * q, t.az - dx * q, t.ay),
        b = W.ground(t.ax - dz * q, t.az + dx * q, t.ay)
      t.roll += (clamp(atan2(b - a, 2 * q), -0.12, 0.12) - t.roll) * min(1, dt * 6)
    }
    const f = k.az / l,
      p = atan2(hy - t.ay, l)
    t.x = t.ax + dx * k.az
    t.z = t.az + dz * k.az
    t.y = t.ay + (hy - t.ay) * f
    t.p = p
    mat4(t.m, t.x, t.y, t.z, t.a, p, t.roll)
    const e = t.e_[1]
    e[0] = 0
    e[1] = t.spin
    e[2] = c.e_[1][2]
    e[3] = 1
  }
}
