// The inside of Nokia Arena as numbers: rink, boards, two rings of seats, corridor, roof and the cube. Everything follows the edge of the ice: a place is s (metres along the edge)
// and d (metres outwards from it). x runs along the ice, z across, y = 0 on the ice. After photographs of the first match there (Commons, 3 December 2021).
export const HX = 30,
  HZ = 14,
  RC = 8.5,
  AX = HX - RC,
  AZ = HZ - RC,
  QC = (RC * Math.PI) / 2,
  LEN = 4 * (AX + AZ) + 4 * QC
export const ROW = { d0: 2.7, n: 21, dep: 0.84, y0: 0.75, up: 0.385 },
  TOP = { d: 20.34, y: 8.835 },
  WALL = 22,
  HALL = { d0: 22.35, d1: 31.4, y: 8.835, h: 3.75 },
  UP = { d0: 21.2, n: 13, dep: 0.82, y0: 16.7, up: 0.5 }
export const K = {
  plain: 0,
  floor: 1,
  board: 2,
  steel: 3,
  tile: 4,
  wall: 5,
  seat: 6,
  step: 7,
  white: 8,
  net: 9,
  sign: 10,
  dark: 11
}
const SEG = [
    [0, 2 * AX],
    [1, QC],
    [2, 2 * AZ],
    [3, QC],
    [4, 2 * AX],
    [5, QC],
    [6, 2 * AZ],
    [7, QC]
  ],
  START = []
{
  let a = 0
  for (const [, l] of SEG) {
    START.push(a)
    a += l
  }
}
export const at = (s, d, o = {}) => {
  s = ((s % LEN) + LEN) % LEN
  let k = 7
  while (k && START[k] > s) k--
  const t = s - START[k]
  let x, z, nx, nz
  if (!(k & 1)) {
    ;[x, z, nx, nz] =
      k === 0
        ? [AX - t, HZ, 0, 1]
        : k === 2
          ? [-HX, AZ - t, -1, 0]
          : k === 4
            ? [-AX + t, -HZ, 0, -1]
            : [HX, -AZ + t, 1, 0]
  } else {
    const a = [Math.PI / 2, Math.PI, 1.5 * Math.PI, 0][k >> 1] + t / RC
    nx = Math.cos(a)
    nz = Math.sin(a)
    x = (k === 1 || k === 3 ? -AX : AX) + nx * RC
    z = (k === 1 || k === 7 ? AZ : -AZ) + nz * RC
  }
  o.x = x + nx * d
  o.z = z + nz * d
  o.nx = nx
  o.nz = nz
  return o
}
export const where = (x, z) => {
  const qx = Math.abs(x) - AX,
    qz = Math.abs(z) - AZ
  let d, s
  if (qx > 0 && qz > 0) {
    d = Math.hypot(qx, qz) - RC
    const a = Math.atan2(z - Math.sign(z) * AZ, x - Math.sign(x) * AX)
    const k = x > 0 ? (z > 0 ? 7 : 5) : z > 0 ? 1 : 3,
      a0 = [Math.PI / 2, Math.PI, 1.5 * Math.PI, 0][k >> 1]
    let t = a - a0
    t -= Math.floor(t / (2 * Math.PI)) * 2 * Math.PI
    if (t > 4) t = 0
    s = START[k] + t * RC
  } else if (Math.abs(z) - HZ > Math.abs(x) - HX) {
    d = Math.abs(z) - HZ
    const c = Math.max(-AX, Math.min(AX, x))
    s = z > 0 ? START[0] + AX - c : START[4] + AX + c
  } else {
    d = Math.abs(x) - HX
    const c = Math.max(-AZ, Math.min(AZ, z))
    s = x < 0 ? START[2] + AZ - c : START[6] + AZ + c
  }
  return { s, d }
}
// the stairs between the blocks of seats
export const AISLE = [0, 14.33, 28.67, 43, 43 + QC / 3, 43 + (2 * QC) / 3, 43 + QC]
    .flatMap((s) => [s, s + LEN / 2])
    .concat([
      START[2] + 2 * AZ,
      START[6] + 2 * AZ,
      START[3] + QC / 3,
      START[3] + (2 * QC) / 3,
      START[7] + QC / 3,
      START[7] + (2 * QC) / 3
    ])
    .map((s) => +(s % LEN).toFixed(3))
    .sort((a, b) => a - b)
    .filter((s, i, l) => !i || s - l[i - 1] > 0.1),
  AW = 0.62
export const GATE = AISLE.filter((_, i) => i % 2 === 0) // openings between the corridor and the stand
export const rowY = (i) => ROW.y0 + i * ROW.up,
  rowD = (i) => ROW.d0 + i * ROW.dep,
  upY = (i) => UP.y0 + i * UP.up,
  upD = (i) => UP.d0 + i * UP.dep
export const BENCH = [
    [-13.2, -2.6],
    [2.6, 13.2]
  ],
  BOX = [
    [-9.5, -3.6],
    [3.6, 9.5]
  ] // players at z > 0, penalty boxes at z < 0
export const DOOR_S = START[6] + AZ,
  CUBE = { y0: 11.2, y1: 16.2, w: 4.6, r: 1.5 }
export class Part {
  constructor() {
    this.p = []
    this.n = []
    this.u = []
    this.c = []
    this.i = []
    this.v = 0
  }
  quad(a, b, c, d, n, col, k, uv) {
    const o = this.v
    for (const q of [a, b, c, d]) {
      this.p.push(q[0], q[1], q[2])
      this.n.push(n[0], n[1], n[2])
      this.c.push(col[0], col[1], col[2], k)
    }
    for (const q of uv || [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ])
      this.u.push(q[0], q[1])
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3)
    this.v += 4
  }
  // a box: middle, half sizes, turn about y; faces that are never seen are left out with skip ('b' below, 't' above)
  box(x, y, z, hx, hy, hz, col, k, a = 0, skip = '') {
    const c = Math.cos(a),
      s = Math.sin(a),
      P = (u, v, w) => [x + u * hx * c + w * hz * s, y + v * hy, z - u * hx * s + w * hz * c],
      N = (u, v, w) => [u * c + w * s, v, -u * s + w * c],
      f = (A, B, C, D, n, w, h) =>
        this.quad(P(...A), P(...B), P(...C), P(...D), N(...n), col, k, [
          [0, 0],
          [w, 0],
          [w, h],
          [0, h]
        ])
    f([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1], hx * 2, hy * 2)
    f([1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], [0, 0, -1], hx * 2, hy * 2)
    f([1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, 0, 0], hz * 2, hy * 2)
    f([-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, 0, 0], hz * 2, hy * 2)
    if (!skip.includes('t')) f([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1], [0, 1, 0], hx * 2, hz * 2)
    if (!skip.includes('b')) f([-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, -1, 0], hx * 2, hz * 2)
  }
  // a bar between two points
  bar(a, b, r, col, k) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      l = Math.hypot(...d),
      t = d.map((v) => v / l),
      h = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    let u = [t[1] * h[2] - t[2] * h[1], t[2] * h[0] - t[0] * h[2], t[0] * h[1] - t[1] * h[0]]
    const m = Math.hypot(...u)
    u = u.map((v) => v / m)
    const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]
    for (const [p, q] of [
      [u, w],
      [w, u.map((v) => -v)],
      [u.map((v) => -v), w.map((v) => -v)],
      [w.map((v) => -v), u]
    ]) {
      const P = (e, g) => e.map((v, i) => v + (p[i] + q[i] * g) * r)
      this.quad(P(a, 1), P(a, -1), P(b, -1), P(b, 1), p, col, k, [
        [0, 0],
        [r * 2, 0],
        [r * 2, l],
        [0, l]
      ])
    }
  }
  // a strip along the edge of the ice from s0 to s1 between (dA, yA) and (dB, yB); it faces to the side on which the ice lies when up = 1 or yB > yA
  ring(S, dA, yA, dB, yB, col, k, flip = 0, uk = 1) {
    const l = Math.hypot(dB - dA, yB - yA),
      nd = (-(yB - yA) / l) * (flip ? -1 : 1),
      ny = ((dB - dA) / l) * (flip ? -1 : 1)
    for (let i = 0; i + 1 < S.length; i++) {
      const a = at(S[i], dA),
        b = at(S[i + 1], dA),
        c = at(S[i + 1], dB),
        d = at(S[i], dB),
        m = at((S[i] + S[i + 1]) / 2, 0),
        o = this.v
      for (const [q, y] of [
        [a, yA],
        [b, yA],
        [c, yB],
        [d, yB]
      ]) {
        this.p.push(q.x, y, q.z)
        this.n.push(q.nx * nd, ny, q.nz * nd)
        this.c.push(...col, k)
      }
      this.u.push(S[i] * uk, 0, S[i + 1] * uk, 0, S[i + 1] * uk, l, S[i] * uk, l)
      void m
      flip ? this.i.push(o, o + 1, o + 2, o, o + 2, o + 3) : this.i.push(o, o + 2, o + 1, o, o + 3, o + 2)
      this.v += 4
    }
  }
}
// places along the edge: ends of the straights, twelve steps in a corner, and whatever has to be hit exactly
export const steps = (s0, s1, more = []) => {
  const a = [s0, s1, ...more]
  for (let k = 0; k < 8; k++)
    for (let w = -1; w <= 1; w++) {
      const b = START[k] + w * LEN,
        n = k & 1 ? 14 : 1
      for (let i = 0; i < n; i++) a.push(b + (SEG[k][1] * i) / n)
    }
  return a
    .filter((s) => s >= s0 - 1e-6 && s <= s1 + 1e-6)
    .sort((x, y) => x - y)
    .filter((s, i, l) => !i || s - l[i - 1] > 1e-4)
}

export async function build(pause = async () => {}) {
  const M = { solid: new Part(), glow: new Part(), glass: new Part(), seat: new Part(), boards: new Part() },
    A = M.solid,
    all = steps(0, LEN),
    CON = [0.03, 0.031, 0.034],
    DK = [0.01, 0.011, 0.013],
    ST = [0.16, 0.165, 0.175],
    BL = [0.012, 0.045, 0.24],
    q = {}
  // ---- steps under the seats, both rings
  A.ring(all, 0.16, 0.0, ROW.d0, 0.0, [0.05, 0.05, 0.055], K.floor)
  A.ring(all, ROW.d0, 0, ROW.d0, ROW.y0, [0.02, 0.022, 0.03], K.wall)
  for (let i = 0; i < ROW.n; i++) {
    const d = rowD(i),
      y = rowY(i)
    A.ring(all, d, y, d + ROW.dep, y, CON, K.floor)
    A.ring(all, d + ROW.dep, y, d + ROW.dep, y + ROW.up, DK, K.wall)
  }
  A.ring(all, TOP.d, TOP.y, WALL, TOP.y, CON, K.floor)
  await pause()
  for (let i = 0; i < UP.n; i++) {
    const d = upD(i),
      y = upY(i)
    A.ring(all, d, y, d + UP.dep, y, CON, K.floor)
    A.ring(all, d + UP.dep, y, d + UP.dep, y + UP.up, DK, K.wall)
  }
  {
    const d = upD(UP.n),
      y = upY(UP.n)
    A.ring(all, d, y, d + 2.2, y, CON, K.floor)
    A.ring(all, d + 2.2, y, d + 2.2, 30, [0.014, 0.014, 0.016], K.wall)
  }
  // stairs in the blocks: a step half way up, light edges
  for (const s of AISLE)
    for (let r = 0; r < 2; r++) {
      const n = r ? UP.n : ROW.n,
        D = r ? upD : rowD,
        Y = r ? upY : rowY,
        dep = r ? UP.dep : ROW.dep,
        up = r ? UP.up : ROW.up
      for (let i = 0; i < n; i++) {
        at(s, D(i) + dep - 0.17, q)
        const a = Math.atan2(q.nx, q.nz)
        A.box(q.x, Y(i) + up / 4, q.z, AW, up / 4, 0.17, [0.13, 0.13, 0.135], K.step, a, 'b')
        at(s, D(i) + dep - 0.335, q)
        A.box(q.x, Y(i) + up / 2 - 0.018, q.z, AW, 0.02, 0.008, [0.36, 0.35, 0.32], K.plain, a)
        at(s, D(i) + dep - 0.004, q)
        A.box(q.x, Y(i) + up - 0.018, q.z, AW, 0.02, 0.008, [0.36, 0.35, 0.32], K.plain, a)
      }
    }
  await pause()
  // ---- the edge of the ice: boards 1.07 m high, yellow at the foot, blue on top; glass on it, lower along the sides
  const B = M.boards,
    bs = steps(0, LEN),
    gl = M.glass
  B.ring(bs, 0, 0.0, 0, 0.2, [0.62, 0.4, 0.02], K.white, 0)
  B.ring(bs, 0, 0.2, 0, 1.03, [0.8, 0.82, 0.84], K.board)
  B.ring(bs, 0, 1.03, 0, 1.09, BL, K.steel)
  B.ring(bs, 0, 1.09, 0.17, 1.09, BL, K.steel)
  B.ring(bs, 0.17, 0, 0.17, 1.09, BL, K.steel, 1)
  const open = (x, z) => (z > 0 ? BENCH : BOX).some(([a, b]) => x > a - 0.05 && x < b + 0.05 && Math.abs(z) > 13),
    end = (s) => {
      at(s, 0, q)
      return Math.abs(q.x) > AX + 2.5
    },
    PN = Math.round(LEN / 1.22)
  for (let i = 0; i < PN; i++) {
    const s = (i * LEN) / PN,
      t = ((i + 1) * LEN) / PN,
      m = at((s + t) / 2, 0, {})
    if (open(m.x, m.z) && m.z > 0) continue
    const h = end((s + t) / 2) ? 2.44 : 1.85,
      y0 = 1.09
    const a = at(s, 0.085, {}),
      b = at(t, 0.085, {})
    A.box(a.x, y0 + h / 2, a.z, 0.028, h / 2, 0.022, [0.42, 0.43, 0.45], K.steel, Math.atan2(a.nx, a.nz), 'b')
    gl.quad([a.x, y0, a.z], [b.x, y0, b.z], [b.x, y0 + h, b.z], [a.x, y0 + h, a.z], [-m.nx, 0, -m.nz], [1, 1, 1], 0, [
      [0, 0],
      [1.22, 0],
      [1.22, h],
      [0, h]
    ])
  }
  for (const e of [-1, 1])
    for (let i = 0; i < 26; i++) {
      const c = e > 0 ? START[5] + 2 : START[1] + 2,
        l = 2 * QC + 2 * AZ - 4,
        s = c + (l * i) / 26,
        t = c + (l * (i + 1)) / 26,
        a = at(s, 0.085, {}),
        b = at(t, 0.085, {})
      gl.quad([a.x, 3.53, a.z], [b.x, 3.53, b.z], [b.x, 13, b.z], [a.x, 13, a.z], [-a.nx, 0, -a.nz], [0, 0, 0], 1, [
        [s, 0],
        [t, 0],
        [t, 9.5],
        [s, 9.5]
      ])
    }
  // players' benches and penalty boxes
  for (const [a, b] of BENCH) {
    const m = (a + b) / 2,
      h = (b - a) / 2
    B.box(m, 0.16, HZ + 1.35, h, 0.16, 1.15, [0.03, 0.03, 0.035], K.floor, 0, 'b')
    B.box(m, 0.72, HZ + 1.55, h - 0.1, 0.035, 0.17, [0.2, 0.13, 0.07], K.plain)
    for (let x = a + 0.6; x < b; x += 1.9) B.box(x, 0.5, HZ + 1.55, 0.03, 0.19, 0.14, ST, K.steel)
    B.box(m, 0.9, HZ + 2.5, h, 0.9, 0.04, [0.02, 0.05, 0.2], K.wall, 0, 'b')
    for (const x of [a, b]) {
      B.box(x, 0.9, HZ + 1.35, 0.03, 0.9, 1.15, [0.02, 0.05, 0.2], K.wall, 0, 'b')
    }
  }
  for (const [a, b] of BOX) {
    const m = (a + b) / 2,
      h = (b - a) / 2
    B.box(m, 0.16, -HZ - 1.2, h, 0.16, 1.0, [0.03, 0.03, 0.035], K.floor, 0, 'b')
    B.box(m, 0.72, -HZ - 1.6, h - 0.1, 0.035, 0.17, [0.2, 0.13, 0.07], K.plain)
    for (const x of [a, b]) {
      B.box(x, 0.9, -HZ - 1.2, 0.03, 0.9, 1.0, [0.02, 0.05, 0.2], K.wall, 0, 'b')
    }
  }
  B.box(0, 0.45, -HZ - 1.3, 3.3, 0.38, 0.35, [0.5, 0.52, 0.55], K.plain, 0, 'b') // the table of the time keepers
  // goals: red pipes 1.83 x 1.22 m, white frame behind
  for (const e of [-1, 1]) {
    const G = 26 * e,
      RD = [0.55, 0.012, 0.018],
      W = [0.75, 0.76, 0.78]
    for (const z of [-0.915, 0.915]) B.bar([G, 0, z], [G, 1.25, z], 0.032, RD, K.white)
    B.bar([G, 1.22, -0.93], [G, 1.22, 0.93], 0.032, RD, K.white)
    const bk = G + e * 1.05,
      tp = G + e * 0.55,
      P = [
        [bk, 0.03, -0.82],
        [bk, 0.03, 0.82]
      ]
    B.bar(P[0], P[1], 0.028, W, K.white)
    for (const z of [-1, 1]) {
      B.bar([G, 0.03, z * 0.915], [bk, 0.03, z * 0.82], 0.028, W, K.white)
      B.bar([G, 1.22, z * 0.915], [tp, 1.19, z * 0.8], 0.02, W, K.white)
      B.bar([tp, 1.19, z * 0.8], [bk, 0.03, z * 0.82], 0.02, W, K.white)
    }
    B.bar([tp, 1.19, -0.8], [tp, 1.19, 0.8], 0.02, W, K.white)
    B.bar([G + e * 0.8, 0.6, 0], [bk, 0.03, 0], 0.018, W, K.white)
    const nt = (a, b, c, d, n, w, h) =>
      gl.quad(a, b, c, d, n, [1, 1, 1], 2, [
        [0, 0],
        [w, 0],
        [w, h],
        [0, h]
      ])
    nt([bk, 0.03, -0.82], [bk, 0.03, 0.82], [tp, 1.19, 0.8], [tp, 1.19, -0.8], [e, 0.4, 0], 1.64, 1.3)
    nt([tp, 1.19, -0.8], [tp, 1.19, 0.8], [G, 1.22, 0.915], [G, 1.22, -0.915], [0, 1, 0], 1.7, 0.55)
    for (const z of [-1, 1])
      nt([G, 0.03, z * 0.915], [bk, 0.03, z * 0.82], [tp, 1.19, z * 0.8], [G, 1.22, z * 0.915], [0, 0, z], 1, 1.2)
    const by = [0.5, 0.36, 0.02]
    void by
  }
  await pause()
  // ---- the ring above the lower stand: wall with openings, a band of light, boxes behind glass, a second band
  const gates = (d, y0, y1, col, k, flip) => {
    let p = GATE[0] + 1.35
    for (let i = 0; i < GATE.length; i++) {
      const n = i + 1 < GATE.length ? GATE[i + 1] : GATE[0] + LEN
      A.ring(steps(p, n - 1.35), d, y0, d, y1, col, k, flip)
      p = n + 1.35
    }
  }
  gates(WALL, TOP.y, TOP.y + 2.45, [0.018, 0.019, 0.024], K.wall, 0)
  gates(HALL.d0, HALL.y, TOP.y + 2.45, [0.045, 0.046, 0.05], K.wall, 1)
  A.ring(all, WALL, TOP.y + 2.45, WALL, TOP.y + 3.6, [0.018, 0.019, 0.024], K.wall)
  A.ring(all, HALL.d0, TOP.y + 2.45, HALL.d0, HALL.y + HALL.h, [0.045, 0.046, 0.05], K.wall, 1)
  for (const g of GATE)
    for (const e of [-1.35, 1.35]) {
      const a = at(g + e, WALL, {}),
        b = at(g + e, HALL.d0, {}),
        n = [e > 0 ? -1 : 1, 0]
      A.quad(
        [a.x, HALL.y, a.z],
        [b.x, HALL.y, b.z],
        [b.x, HALL.y + 2.45, b.z],
        [a.x, HALL.y + 2.45, a.z],
        [a.nz * n[0] * -1, 0, a.nx * n[0]],
        [0.1, 0.1, 0.105],
        K.wall
      )
    }
  for (const g of GATE) {
    const S = steps(g - 1.35, g + 1.35)
    A.ring(S, WALL, HALL.y, HALL.d0, HALL.y, CON, K.floor)
    A.ring(S, WALL, HALL.y + 2.45, HALL.d0, HALL.y + 2.45, DK, K.wall, 1)
  }
  const F1 = 19.9
  A.ring(all, F1, 11.75, WALL, 11.75, DK, K.wall, 1)
  M.glow.ring(all, F1, 11.75, F1, 12.75, [1, 1, 1], 1)
  A.ring(all, F1, 12.75, F1 + 1.5, 12.75, CON, K.floor)
  A.ring(all, F1 + 1.5, 12.75, F1 + 1.5, 15.3, [0.012, 0.013, 0.016], K.wall)
  A.ring(all, F1 + 0.2, 15.3, F1 + 1.5, 15.3, DK, K.wall, 1)
  M.glow.ring(all, F1 + 0.2, 15.3, F1 + 0.2, 16.2, [1, 1, 1], 2)
  A.ring(all, F1 + 0.2, 16.2, UP.d0, UP.y0 - 0.02, CON, K.floor)
  {
    let r = 7
    const R = () => (r = (r * 16807) % 2147483647) / 2147483647
    for (let s = 1; s < LEN - 2.4; s += 2.7) {
      const w = 1.5 + R() * 0.8,
        a = at(s, F1 + 1.47, {}),
        b = at(s + w, F1 + 1.47, {})
      M.glow.quad(
        [a.x, 13.0, a.z],
        [b.x, 13.0, b.z],
        [b.x, 14.9, b.z],
        [a.x, 14.9, a.z],
        [-a.nx, 0, -a.nz],
        [0.9 + R() * 0.2, 0.5 + R() * 0.2, 0.25 + R() * 0.15],
        4,
        [
          [R(), 0],
          [R() + 1, 0],
          [1, 1],
          [0, 1]
        ]
      )
    }
  } // boxes with warm light
  for (const [d, y] of [
    [ROW.d0 + 0.03, ROW.y0],
    [UP.d0 + 0.02, UP.y0 - 0.02]
  ]) {
    A.ring(all, d, y + 0.78, d + 0.04, y + 0.78, ST, K.steel)
    A.ring(all, d, y + 0.72, d, y + 0.78, ST, K.steel)
    for (let s = 0; s < LEN; s += 1.6) {
      at(s, d + 0.02, q)
      A.box(q.x, y + 0.38, q.z, 0.018, 0.38, 0.018, ST, K.steel, 0, 'tb')
    }
  }
  await pause()
  // ---- roof: black ceiling, trusses across, bars along, lamps, sound columns
  A.quad([-66, 30, -50], [-66, 30, 50], [66, 30, 50], [66, 30, -50], [0, -1, 0], [0.008, 0.008, 0.009], K.dark)
  const TR = [0.02, 0.021, 0.024]
  for (let x = -56; x <= 56; x += 8) {
    const w = 47
    for (const [y, z] of [
      [29, 0],
      [25.6, -0.0]
    ])
      (A.bar([x, y, -w], [x, y, w], 0.14, TR, K.steel), void z)
    for (let z = -w; z < w - 1; z += 4.7) {
      A.bar([x, 25.6, z], [x, 29, z + 2.35], 0.075, TR, K.steel)
      A.bar([x, 29, z + 2.35], [x, 25.6, z + 4.7], 0.075, TR, K.steel)
    }
  }
  for (let z = -42; z <= 42; z += 7) A.bar([-60, 29.1, z], [60, 29.1, z], 0.09, TR, K.steel)
  for (const z of [-21, 21, -10.5, 10.5]) {
    A.box(0, 24.7, z, 37, 0.05, 0.5, [0.03, 0.03, 0.034], K.steel)
    for (const e of [-0.5, 0.5]) A.bar([-37, 25.6, z + e], [37, 25.6, z + e], 0.03, TR, K.steel)
  }
  for (const x of [-37, 37]) A.box(x, 24.7, 0, 0.5, 0.05, 21, [0.03, 0.03, 0.034], K.steel)
  for (const z of [-31, 31]) {
    A.bar([-50, 27.6, z], [50, 27.6, z], 0.55, [0.05, 0.052, 0.056], K.steel)
  }
  const lamps = []
  for (const z of [-21, 21])
    for (let x = -34; x <= 34; x += 3.4) for (const e of [-0.32, 0.32]) lamps.push([x + e, 24.35, z])
  for (const x of [-37, 37]) for (let z = -17; z <= 17; z += 3.4) lamps.push([x, 24.35, z])
  for (const z of [-10.5, 10.5]) for (let x = -30; x <= 30; x += 7.5) lamps.push([x, 24.35, z])
  for (const [x, y, z] of lamps) {
    const l = Math.hypot(x, y, z),
      n = [-x / l, -y / l, -z / l],
      r = 0.19,
      u = [n[2], 0, -n[0]],
      m = Math.hypot(u[0], u[2]) || 1
    u[0] /= m
    u[2] /= m
    const w = [n[1] * u[2], n[2] * u[0] - n[0] * u[2], -n[1] * u[0]],
      P = (a, b) => [x + (u[0] * a + w[0] * b) * r, y + w[1] * b * r, z + (u[2] * a + w[2] * b) * r]
    M.glow.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), n, [1, 1, 1], 3)
    A.box(x - n[0] * 0.14, y - n[1] * 0.14, z - n[2] * 0.14, 0.17, 0.12, 0.17, TR, K.steel)
  }
  for (const [x, z] of [
    [-13, -9],
    [13, -9],
    [-13, 9],
    [13, 9],
    [-26, 0],
    [26, 0]
  ])
    for (let i = 0; i < 9; i++) {
      const a = i * 0.075,
        l = Math.hypot(x, z)
      A.box(
        x + (x / l) * a * a * 1.2 * -1,
        24.2 - i * 0.36,
        z + (z / l) * a * a * -1.2,
        0.55,
        0.17,
        0.32,
        [0.012, 0.012, 0.013],
        K.plain,
        Math.atan2(x, z)
      )
    }
  await pause()
  // ---- the cube: four bent screens, a dark frame, a narrow band of light below
  {
    const { y0, y1, w, r } = CUBE,
      n = 6,
      rim = []
    for (let k = 0; k < 4; k++)
      for (let i = 0; i <= n; i++) {
        const a = (k * Math.PI) / 2 + (i / n) * (Math.PI / 2),
          cx = [1, -1, -1, 1][k] * (w - r),
          cz = [1, 1, -1, -1][k] * (w - r)
        rim.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)])
      }
    const per = []
    {
      let l = 0
      rim.forEach((p, i) => {
        per.push(l)
        const b = rim[(i + 1) % rim.length]
        l += Math.hypot(b[0] - p[0], b[1] - p[1])
      })
      per.push(l)
    }
    const T = per[rim.length],
      off = per[n / 2] // a side begins in the middle of a corner
    rim.forEach((p, i) => {
      const b = rim[(i + 1) % rim.length],
        u0 = ((per[i] - off + T) % T) / (T / 4),
        u1 = u0 + (per[i + 1] - per[i]) / (T / 4),
        nn = [p[2] + b[2], 0, p[3] + b[3]],
        l = Math.hypot(nn[0], nn[2])
      nn[0] /= l
      nn[2] /= l
      const band = (P, ya, yb, e, col, k) =>
        P.quad(
          [p[0] + p[2] * e, ya, p[1] + p[3] * e],
          [b[0] + b[2] * e, ya, b[1] + b[3] * e],
          [b[0] + b[2] * e, yb, b[1] + b[3] * e],
          [p[0] + p[2] * e, yb, p[1] + p[3] * e],
          nn,
          col,
          k,
          [
            [-u0, 0],
            [-u1, 0],
            [-u1, 1],
            [-u0, 1]
          ]
        )
      band(M.glow, y0, y1, 0, [1, 1, 1], 5)
      band(M.glow, y0 - 0.95, y0 - 0.2, -0.25, [1, 1, 1], 6)
      band(A, y0 - 0.2, y0, 0.03, [0.02, 0.02, 0.022], K.steel)
      band(A, y1, y1 + 0.3, 0.03, [0.02, 0.02, 0.022], K.steel)
      for (const [y, s] of [
        [y0 - 0.95, -1],
        [y1 + 0.3, 1],
        [y0 - 0.2, -1]
      ])
        A.quad(
          [p[0], y, p[1]],
          [b[0], y, b[1]],
          [b[0] * 0.05, y, b[1] * 0.05],
          [p[0] * 0.05, y, p[1] * 0.05],
          [0, s, 0],
          [0.012, 0.012, 0.013],
          K.plain
        )
    })
    for (const [x, z] of [
      [-3, -3],
      [3, -3],
      [3, 3],
      [-3, 3]
    ])
      A.bar([x, y1, z], [x * 0.8, 29, z * 0.8], 0.05, TR, K.steel)
    A.box(0, 18.6, 0, 1.3, 1.6, 1.3, TR, K.steel)
  }
  // ---- the corridor round the hall at the height of the door
  {
    const D0 = HALL.d0,
      D1 = HALL.d1,
      y = HALL.y,
      c = y + HALL.h,
      m = DOOR_S
    A.ring(all, D0, y, D1, y, [0.2, 0.2, 0.205], K.tile)
    A.ring(all, D0, c, D1, c, [0.01, 0.01, 0.012], K.dark, 1)
    A.ring(steps(m + 4.4, m - 4.4 + LEN), D1, y, D1, c, [0.05, 0.052, 0.058], K.wall)
    A.ring(steps(m - 4.4, m + 4.4), D1, y + 2.6, D1, c, [0.03, 0.03, 0.034], K.wall)
    // the glass doors: dark frames and the day behind them
    for (let i = 0; i <= 8; i++) {
      at(m - 4.4 + i * 1.1, D1 - 0.03, q)
      A.box(q.x, y + 1.3, q.z, i % 2 ? 0.035 : 0.06, 1.3, 0.05, [0.015, 0.015, 0.017], K.steel, Math.atan2(q.nx, q.nz))
    }
    M.glow.ring(steps(m - 4.4, m + 4.4), D1 + 0.02, y, D1 + 0.02, y + 2.6, [1, 1, 1], 7)
    const cols = [],
      num = (g) => GATE.indexOf(g) + 1
    for (let s = 4.6; s < LEN; s += 8.08) {
      at(s, 27.4, q)
      if (Math.abs(s - m) < 3) continue
      cols.push([q.x, q.z, 0.5])
      A.box(q.x, (y + c) / 2, q.z, 0.45, HALL.h / 2, 0.45, [0.12, 0.122, 0.13], K.wall, Math.atan2(q.nx, q.nz), 'tb')
    }
    M.cols = cols
    for (const g of GATE) {
      const a = at(g - 1.25, D0 + 0.12, {}),
        b = at(g + 1.25, D0 + 0.12, {}),
        k = num(g),
        v = (k - 1) / 16
      M.glow.quad(
        [b.x, y + 2.5, b.z],
        [a.x, y + 2.5, a.z],
        [a.x, y + 3.0, a.z],
        [b.x, y + 3.0, b.z],
        [a.nx, 0, a.nz],
        [1, 1, 1],
        8,
        [
          [0, v],
          [1, v],
          [1, v + 1 / 16],
          [0, v + 1 / 16]
        ]
      )
    }
    // light frames under the black ceiling, grids inside them
    for (let s = 2, i = 0; s < LEN; s += 7.1, i++) {
      const e = at(s, 25 + (i % 3) * 2.1, {}),
        a = Math.atan2(e.nx, e.nz) + (i % 4) * 0.35,
        w = 1.7,
        h = 1.15,
        C = Math.cos(a),
        S_ = Math.sin(a),
        yy = c - 0.62 - (i % 2) * 0.12,
        P = (u, v) => [e.x + u * C + v * S_, yy, e.z - u * S_ + v * C]
      A.quad(P(-w, h), P(w, h), P(w, -h), P(-w, -h), [0, -1, 0], [0.05, 0.05, 0.055], K.net)
      const L = (p, r_) => {
        const X = [p[0], r_[0]],
          Z = [p[2], r_[2]],
          l = Math.hypot(X[1] - X[0], Z[1] - Z[0]),
          dx = ((X[1] - X[0]) / l) * 0.05,
          dz = ((Z[1] - Z[0]) / l) * 0.05
        M.glow.quad(
          [X[0] - dz, yy - 0.02, Z[0] + dx],
          [X[1] - dz, yy - 0.02, Z[1] + dx],
          [X[1] + dz, yy - 0.02, Z[1] - dx],
          [X[0] + dz, yy - 0.02, Z[0] - dx],
          [0, -1, 0],
          [1, 1, 1],
          9
        )
      }
      L(P(-w, -h), P(w, -h))
      if (i % 3) L(P(w, -h), P(w, h))
    }
    // counters in the inner wall between the openings
    const kiosk = []
    GATE.forEach((g, i) => {
      const n = GATE[(i + 1) % GATE.length] + (i + 1 === GATE.length ? LEN : 0),
        mid = (g + n) / 2
      if (n - g < 5.5) return
      const w = Math.min(3, (n - g) / 2 - 2.2),
        S = steps(mid - w, mid + w),
        k = i % 4
      M.glow.ring(S, D0 + 0.03, y + 1.12, D0 + 0.03, y + 2.45, [1, 1, 1], 10, 1)
      {
        const a = at(mid - w, D0 + 0.05, {}),
          b = at(mid + w, D0 + 0.05, {})
        M.glow.quad(
          [b.x, y + 2.5, b.z],
          [a.x, y + 2.5, a.z],
          [a.x, y + 2.95, a.z],
          [b.x, y + 2.95, b.z],
          [a.nx, 0, a.nz],
          [1, 1, 1],
          8,
          [
            [0, 0.75 + k / 16],
            [1, 0.75 + k / 16],
            [1, 0.75 + (k + 1) / 16],
            [0, 0.75 + (k + 1) / 16]
          ]
        )
      }
      A.ring(S, D0 + 0.7, y, D0 + 0.7, y + 1.08, [0.06, 0.045, 0.035], K.plain, 1)
      A.ring(S, D0, y + 1.08, D0 + 0.74, y + 1.08, [0.3, 0.29, 0.27], K.steel)
      kiosk.push([mid, w])
    })
    M.kiosk = kiosk
  }
  // ---- one seat, folded: a back and the seat tipped up before it
  {
    const s = M.seat,
      c = [0.013, 0.017, 0.034]
    s.box(0, 0.6, -0.02, 0.225, 0.24, 0.022, c, K.seat, 0, 'b')
    s.box(0, 0.52, 0.05, 0.205, 0.2, 0.03, [0.01, 0.013, 0.026], K.seat, 0, 'b')
    s.box(0, 0.18, -0.01, 0.02, 0.18, 0.02, [0.02, 0.02, 0.022], K.steel, 0, 'tb')
  }
  // ---- places to sit: x, y, z, direction, ring, row
  const seats = [],
    put = (n, D, Y, r) => {
      for (let i = 0; i < n; i++)
        for (let k = 0; k < AISLE.length; k++) {
          const a = AISLE[k],
            b = k + 1 < AISLE.length ? AISLE[k + 1] : AISLE[0] + LEN,
            d = D(i) + 0.24,
            p = at((a + b) / 2, 0, {}),
            round = Math.abs(p.nx) > 0.01 && Math.abs(p.nz) > 0.01,
            sc = round ? (RC + d) / RC : 1,
            len = (b - a) * sc - 2 * AW - 0.12,
            m = Math.floor(len / 0.53)
          for (let j = 0; j < m; j++) {
            const s = a + (AW + 0.06 + (j + 0.5) * (len / m)) / sc
            at(s, d, q)
            seats.push([q.x, Y(i), q.z, Math.atan2(-q.nx, -q.nz), r, i, Math.min(j, m - 1 - j), s])
          }
        }
    }
  put(ROW.n, rowD, rowY, 0)
  await pause()
  put(UP.n, upD, upY, 1)
  return { M, seats, lamps }
}
