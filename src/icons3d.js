import { LUMINARY } from './walls2.js'
import * as THREE from 'three'
import { patch } from './shared.js'
import { QUAL } from './quality.js'
// The houses a Tampere viewer looks at first, built from numbers read off photographs: outline and heights from the laser scan, storeys, bays and
// window bars counted in the pictures. Same vertex format and material as the hand-built models of landmarks.js, so a house is one draw call and needs no file.
const LOW = QUAL.low,
  H1 = (n) => {
    const v = Math.sin(n * 12.9898) * 43758.5453
    return v - Math.floor(v)
  }
// ---- surfaces: colour (over the scanned texture), roughness, texture, metres a tile; k 5 = pale mill glass, 2 = room behind a pane, 3 = shop glass
const M = {
  mill: { c: [0.62, 0.8, 0.96], t: 'brick_red', m: 2.1, g: 1 },
  milld: { c: [0.52, 0.68, 0.82], t: 'brick_red', m: 2.1, g: 1 },
  fren: { c: [0.82, 0.9, 0.98], t: 'brick_red', m: 2.1, g: 1.2 },
  hood: { c: [0.42, 0.36, 0.38], t: 'brick_red', m: 2.1, g: 1 },
  tako: { c: [0.62, 0.69, 0.88], t: 'brick_red', m: 2.1, g: 1 },
  roof: { c: [0.1, 0.105, 0.11], t: 'seam', m: 3.6, r: 0.8 },
  tin: { c: [0.3, 0.31, 0.325], t: 'seam', m: 3.6, r: 0.62 },
  cap: { c: [0.14, 0.145, 0.15], r: 0.6 },
  conc: { c: [0.55, 0.53, 0.49], t: 'concrete', m: 5 },
  stone: { c: [0.5, 0.48, 0.45], t: 'granite', m: 2.4, g: 1 },
  white: { c: [0.9, 0.845, 0.72], t: 'plaster', m: 3, r: 0.85, g: 0.5 },
  whitem: { c: [0.7, 0.72, 0.73], r: 0.55 },
  brown: { c: [0.055, 0.035, 0.028], r: 0.45 },
  silo: { c: [0.32, 0.034, 0.056], r: 0.5 },
  silo2: { c: [0.22, 0.024, 0.032], r: 0.5 },
  fgreen: { c: [0.035, 0.062, 0.055], r: 0.5 },
  fred: { c: [0.15, 0.045, 0.045], r: 0.5 },
  fwhite: { c: [0.66, 0.65, 0.6], r: 0.55 },
  fdark: { c: [0.045, 0.048, 0.055], r: 0.45 },
  fbrown: { c: [0.09, 0.055, 0.04], r: 0.5 },
  steel: { c: [0.32, 0.33, 0.34], r: 0.5 },
  black: { c: [0.02, 0.02, 0.022], r: 0.5 },
  pg0: { c: [0.47, 0.55, 0.44], k: 5, r: 0.12 },
  pg1: { c: [0.38, 0.47, 0.38], k: 5, r: 0.1 },
  pg2: { c: [0.28, 0.37, 0.31], k: 5, r: 0.08 },
  pg3: { c: [0.05, 0.085, 0.075], k: 5, r: 0.06 },
  pw0: { c: [0.42, 0.44, 0.44], k: 5, r: 0.12 },
  pw1: { c: [0.32, 0.345, 0.35], k: 5, r: 0.1 },
  pw2: { c: [0.17, 0.19, 0.2], k: 5, r: 0.08 },
  pw3: { c: [0.03, 0.036, 0.042], k: 5, r: 0.06 },
  pb0: { c: [0.3, 0.32, 0.31], k: 5, r: 0.1 },
  pb1: { c: [0.1, 0.115, 0.125], k: 5, r: 0.07 },
  pb2: { c: [0.035, 0.042, 0.05], k: 5, r: 0.06 },
  pb3: { c: [0.022, 0.028, 0.034], k: 5, r: 0.06 },
  gst: { c: [0.29, 0.24, 0.2], t: 'concrete', m: 2.2, r: 0.8, g: 0.8 },
  gsd: { c: [0.24, 0.21, 0.19], t: 'granite', m: 2.4, r: 0.45, g: 0.4 },
  rib: { c: [0.25, 0.172, 0.135], r: 0.62 },
  ribd: { c: [0.062, 0.04, 0.031], r: 0.6 },
  gold: { c: [0.155, 0.103, 0.052], r: 0.45 },
  panel: { c: [0.68, 0.665, 0.61], t: 'concrete', m: 6, r: 0.7, g: 0.3 },
  grille: { c: [0.18, 0.19, 0.2], r: 0.5 },
  blue0: { c: [0.042, 0.092, 0.145], k: 5, r: 0.06 },
  blue1: { c: [0.025, 0.058, 0.095], k: 5, r: 0.06 },
  slb: { c: [0.014, 0.017, 0.028], k: 4, r: 0.1, e: 1.3 },
  slw: { c: [0.032, 0.037, 0.052], k: 4, r: 0.1, e: 1.1 },
  lampw: { c: [0.8, 0.62, 0.36], k: 4, r: 0.5, e: 5 },
  clock: { c: [0.42, 0.55, 0.53], r: 0.5 },
  green: { c: [0.056, 0.062, 0.048], r: 0.6 },
  mag: { c: [0.42, 0.04, 0.17], r: 0.4 },
  post: { c: [0.52, 0.05, 0.03], r: 0.4 },
  yel: { c: [0.75, 0.52, 0.03], r: 0.4 },
  tbr: { c: [0.8, 1.32, 1.58], t: 'brick_red', m: 2.1, g: 1 },
  gbr: { c: [0.27, 0.165, 0.13], t: 'concrete', m: 2.2, r: 0.5, g: 0.4 },
  gbd: { c: [0.23, 0.075, 0.055], r: 0.5 },
  gcor: { c: [0.065, 0.12, 0.055], k: 4, r: 0.6, e: 0.34 },
  pale: { c: [0.86, 0.92, 0.78], t: 'plaster', m: 3, r: 0.85, g: 0.6 },
  gtin: { c: [0.44, 0.66, 0.4], t: 'seam', m: 3.6, r: 0.55 },
  grn: { c: [0.02, 0.24, 0.07], r: 0.45 },
  ypo: { c: [0.86, 0.47, 0.02], r: 0.5 },
  kpy: { c: [1.02, 0.76, 0.52], t: 'plaster', m: 3, r: 0.86, g: 0.7 },
  kpp: { c: [0.3, 0.115, 0.07], r: 0.6 },
  kpg: { c: [0.6, 0.5, 0.4], t: 'concrete', m: 2.4, r: 0.75, g: 0.5 },
  dorm: { c: [0.8, 0.81, 0.82], r: 0.6 },
  kpl: { c: [0.73, 0.59, 0.525], t: 'plaster', m: 3, r: 0.86, g: 0.7 },
  kpb: { c: [0.58, 0.44, 0.375], t: 'plaster', m: 3, r: 0.86, g: 0.8 },
  kpd: { c: [0.34, 0.25, 0.21], r: 0.9 },
  kpt: { c: [0.78, 0.71, 0.62], t: 'plaster', m: 3, r: 0.8, g: 0.6 },
  kps: { c: [0.27, 0.215, 0.17], t: 'concrete', m: 2.4, r: 0.55, g: 0.7 },
  fmar: { c: [0.1, 0.032, 0.026], r: 0.5 },
  room: { c: [1, 1, 1], k: 2, r: 0.07 },
  rooms: { c: [1, 1, 1], k: 2, r: 0.07, e: 0.9 },
  lumw: { c: [0.86, 0.87, 0.88], t: 'plaster', m: 3, r: 0.8, g: 0.35 },
  lumb: { c: [0.032, 0.034, 0.037], r: 0.55 },
  lumd: { c: [0.05, 0.053, 0.057], r: 0.5 },
  lumg: { c: [0.15, 0.175, 0.18], k: 5, r: 0.08 },
  teal: { c: [0.1, 0.32, 0.3], k: 5, r: 0.12 },
  shop: { c: [0.02, 0.026, 0.03], k: 3, r: 0.06, e: 1.1 },
  slit: { c: [0.02, 0.03, 0.05], k: 5, r: 0.06 },
  brass: { c: [0.9, 0.62, 0.3], k: 4, e: 0.5 }
}
const NAMES = Object.keys(M)
// ---- a house being put together
class House {
  constructor(o, lod, SETS) {
    Object.assign(this, { o, lod, SETS })
    this.F = []
    this.N = []
    this.K = []
    this.Q = []
    this.I = []
    this.sets = new Set()
    this.n = 0
    this.seed = o[0]
  }
  rnd() {
    return H1(++this.seed * 1.37)
  }
  v(p, n, u, w, m, ao = 1, g = 0) {
    this.F.push(p[0] - this.o[0], p[1] - this.o[1], p[2] - this.o[2], u, w)
    this.N.push(n[0] * 127, n[1] * 127, n[2] * 127, 0)
    this.K.push(ao * 255, g * 255)
    this.Q.push(m)
    return this.n++
  }
  quad(p, n, uv, m, ao, g) {
    const k = p.map((q, i) =>
      this.v(q, n[0].length ? n[i] : n, uv[i][0], uv[i][1], m, Array.isArray(ao) ? ao[i] : ao, g)
    )
    this.I.push(k[0], k[1], k[2], k[0], k[2], k[3])
  }
  // a wall: a -> b seen from outside is left to right
  frame(a, b) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      L = Math.hypot(dx, dz),
      d = [dx / L, dz / L]
    return {
      a,
      d,
      L,
      n: [-d[1], 0, d[0]],
      p: (s, y, o = 0) => [a[0] + d[0] * s - d[1] * o, y, a[1] + d[1] * s + d[0] * o]
    }
  }
  rect(f, s0, s1, y0, y1, o, m, ao, g, uv) {
    if (s1 - s0 < 0.004 || y1 - y0 < 0.004) return
    const nn = (s) => {
      const t = s / f.L
      return f.n0.map((v, i) => v + (f.n1[i] - v) * t)
    }
    this.quad(
      [f.p(s0, y0, o), f.p(s1, y0, o), f.p(s1, y1, o), f.p(s0, y1, o)],
      f.n0 ? [nn(s0), nn(s1), nn(s1), nn(s0)] : f.n,
      uv || [
        [s0, y0],
        [s1, y0],
        [s1, y1],
        [s0, y1]
      ],
      m,
      ao,
      g
    )
  }
  // a bar or a box standing out of the wall between o0 and o1
  bar(f, s0, s1, y0, y1, o0, o1, m, ao) {
    this.rect(f, s0, s1, y0, y1, o1, m, ao)
    if (this.lod && o1 - o0 < 0.3) return
    const e = f.d,
      up = [0, 1, 0],
      r = (p, n, u) =>
        this.quad(
          p,
          n,
          [
            [0, 0],
            [u, 0],
            [u, y1 - y0],
            [0, y1 - y0]
          ],
          m,
          ao
        )
    r([f.p(s0, y0, o0), f.p(s0, y0, o1), f.p(s0, y1, o1), f.p(s0, y1, o0)], [-e[0], 0, -e[1]], o1 - o0)
    r([f.p(s1, y0, o1), f.p(s1, y0, o0), f.p(s1, y1, o0), f.p(s1, y1, o1)], [e[0], 0, e[1]], o1 - o0)
    this.quad(
      [f.p(s0, y1, o1), f.p(s1, y1, o1), f.p(s1, y1, o0), f.p(s0, y1, o0)],
      up,
      [
        [s0, 0],
        [s1, 0],
        [s1, o1 - o0],
        [s0, o1 - o0]
      ],
      m,
      ao
    )
    this.quad(
      [f.p(s0, y0, o0), f.p(s1, y0, o0), f.p(s1, y0, o1), f.p(s0, y0, o1)],
      [0, -1, 0],
      [
        [s0, 0],
        [s1, 0],
        [s1, o1 - o0],
        [s0, o1 - o0]
      ],
      m,
      0.5
    )
  }
  // rows: { y sill, h, arch (rise in half widths), st style, skip(i) }; cols: [centre, width]
  wall(f, y0, y1, m, cols = [], rows = []) {
    let s = 0
    const N = this.lod ? 4 : 8
    for (let i = 0; i < cols.length; i++) {
      const [c, w] = cols[i],
        x0 = c - w / 2,
        x1 = c + w / 2
      this.rect(f, s, x0, y0, y1, 0, m, 1)
      s = x1
      let yb = y0,
        prev = null
      const flush = (yt) => {
        if (!prev) return this.rect(f, x0, x1, yb, yt, 0, m, 1)
        const { arch = 0 } = prev,
          R = (arch * w) / 2
        if (!R) return this.rect(f, x0, x1, yb, yt, 0, m, 1)
        for (let k = 0; k < N; k++) {
          const a = -1 + (2 * k) / N,
            b = a + 2 / N,
            ya = yb - R + R * Math.sqrt(Math.max(0, 1 - a * a)),
            yc = yb - R + R * Math.sqrt(Math.max(0, 1 - b * b)),
            sa = c + (a * w) / 2,
            sb = c + (b * w) / 2
          this.quad(
            [f.p(sa, ya), f.p(sb, yc), f.p(sb, yt), f.p(sa, yt)],
            f.n,
            [
              [sa, ya],
              [sb, yc],
              [sb, yt],
              [sa, yt]
            ],
            m,
            1
          )
        }
      }
      for (const r of rows) {
        if (r.skip && r.skip(i)) continue
        flush(r.y)
        this.window(f, c, w, r)
        yb = r.y + r.h
        prev = r
      }
      flush(y1)
    }
    this.rect(f, s, f.L, y0, y1, 0, m, 1)
  }
  window(f, c, w, r) {
    const S = r.st,
      { y, h, arch = 0 } = r,
      R = (arch * w) / 2,
      dp = S.d ?? 0.24,
      lod = this.lod,
      x0 = c - w / 2,
      x1 = c + w / 2,
      top = (s) => y + h - R + (R ? R * Math.sqrt(Math.max(0, 1 - ((s - c) / (w / 2)) ** 2)) : 0),
      N = R ? (lod ? 4 : 8) : 1,
      e = f.d,
      m = S.jamb || r.m || 'mill',
      B = S.b ?? 0.07
    if (!lod) {
      const jr = (p, n, u) =>
        this.quad(
          p,
          n,
          [
            [0, 0],
            [u, 0],
            [u, h],
            [0, h]
          ],
          m,
          [0.8, 0.55, 0.55, 0.8]
        )
      jr([f.p(x0, y, 0), f.p(x0, y, -dp), f.p(x0, y + h - R, -dp), f.p(x0, y + h - R, 0)], [e[0], 0, e[1]], dp)
      jr([f.p(x1, y, -dp), f.p(x1, y, 0), f.p(x1, y + h - R, 0), f.p(x1, y + h - R, -dp)], [-e[0], 0, -e[1]], dp)
      for (let k = 0; k < N; k++) {
        const a = x0 + (w * k) / N,
          b = x0 + (w * (k + 1)) / N
        this.quad(
          [f.p(a, top(a), -dp), f.p(b, top(b), -dp), f.p(b, top(b), 0), f.p(a, top(a), 0)],
          [0, -1, 0],
          [
            [a, 0],
            [b, 0],
            [b, dp],
            [a, dp]
          ],
          m,
          0.45
        )
      }
    }
    if (S.sill) this.bar(f, x0 - 0.12, x1 + 0.12, y - 0.13, y, -dp, 0.08, S.sill, 1)
    if (r.hood && !lod)
      for (let k = 0; k < N; k++) {
        const an = (q) => Math.PI * (1 - q / N),
          hp = (q, d) => {
            const a = an(q)
            return [c + Math.cos(a) * (w / 2 + d), y + h - R + Math.sin(a) * (R + d)]
          },
          a0 = hp(k, 0.22),
          b0 = hp(k + 1, 0.22),
          a1 = hp(k, 0.46),
          b1 = hp(k + 1, 0.46)
        this.quad(
          [f.p(...a0, 0.1), f.p(...b0, 0.1), f.p(...b1, 0.1), f.p(...a1, 0.1)],
          f.n,
          [a0, b0, b1, a1],
          r.hm || 'hood',
          1
        )
        this.quad(
          [f.p(...a1, 0.1), f.p(...b1, 0.1), f.p(...b1, 0), f.p(...a1, 0)],
          [0, 1, 0],
          [a1, b1, b1, a1],
          r.hm || 'hood',
          1
        )
      }
    // glass: every pane its own shade, lit rooms at night
    const o = -dp,
      lit = this.rnd() < (S.lit ?? 0.3) ? 0.3 + 0.6 * this.rnd() : 0,
      P = S.p,
      nx = S.nx || 1,
      ny = S.ny || 1,
      mood = this.rnd(),
      pick = () =>
        P.length < 2
          ? P[0]
          : P[Math.min(P.length - 1, Math.floor(Math.max(0, mood * 0.62 + this.rnd() * 0.5 - 0.08) * P.length))]
    if (P[0] === 'room') {
      const u = Math.floor(this.rnd() * (S.shop ? 3 : 6)),
        br = 0.55 + 0.45 * this.rnd(),
        l = lit ? 0.6 + 0.4 * this.rnd() : 0.2
      for (let k = 0; k < N; k++) {
        const a = x0 + (w * k) / N,
          b = x0 + (w * (k + 1)) / N,
          U = (s) => u + 0.04 + (0.92 * (s - x0)) / w
        this.quad(
          [f.p(a, y, o), f.p(b, y, o), f.p(b, top(b), o), f.p(a, top(a), o)],
          f.n,
          [
            [U(a), 0],
            [U(b), 0],
            [U(b), (top(b) - y) / h],
            [U(a), (top(a) - y) / h]
          ],
          S.shop ? 'rooms' : 'room',
          br,
          l
        )
      }
    } else {
      const Y = y + h - R
      if (lod) this.rect(f, x0, x1, y, Y, o, pick(), 1, lit)
      else
        for (let i = 0; i < nx; i++)
          for (let j = 0; j < ny; j++)
            this.rect(
              f,
              x0 + (w * i) / nx,
              x0 + (w * (i + 1)) / nx,
              y + ((Y - y) * j) / ny,
              y + ((Y - y) * (j + 1)) / ny,
              o,
              pick(),
              1,
              lit * (0.75 + 0.5 * this.rnd()) > 1 ? 1 : lit
            )
      if (R)
        for (let k = 0; k < N; k++) {
          const a = x0 + (w * k) / N,
            b = x0 + (w * (k + 1)) / N
          this.quad(
            [f.p(a, Y, o), f.p(b, Y, o), f.p(b, top(b), o), f.p(a, top(a), o)],
            f.n,
            [
              [a, 0],
              [b, 0],
              [b, 1],
              [a, 1]
            ],
            pick(),
            1,
            lit
          )
        }
    }
    // frame and bars
    const q = S.f,
      t = B * 0.55,
      bo = o + 0.05,
      V = S.vx || Array.from({ length: nx - 1 }, (_, i) => (i + 1) / nx),
      W = S.vy || Array.from({ length: ny - 1 }, (_, i) => (i + 1) / ny)
    const ln = (a, b, c0, d) => this.rect(f, a, b, c0, d, bo, q, 1)
    ln(x0, x0 + B, y, y + h - R)
    ln(x1 - B, x1, y, y + h - R)
    ln(x0, x1, y, y + B)
    if (!R) ln(x0, x1, y + h - B, y + h)
    else
      for (let k = 0; k < N; k++) {
        const a = x0 + (w * k) / N,
          b = x0 + (w * (k + 1)) / N
        this.quad(
          [
            f.p(a, Math.max(y, top(a) - B * 1.4), bo),
            f.p(b, Math.max(y, top(b) - B * 1.4), bo),
            f.p(b, top(b), bo),
            f.p(a, top(a), bo)
          ],
          f.n,
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1]
          ],
          q,
          1
        )
      }
    V.forEach((k, i) => {
      const s = x0 + w * k,
        z = S.mid !== undefined && Math.abs(k - S.mid) < 0.01 ? B * 0.8 : t / 2 + 0.012
      ln(s - z, s + z, y, top(s))
    })
    W.forEach((k) => {
      const yy = y + (h - (S.full ? 0 : R)) * k,
        half = R && yy > y + h - R ? (w / 2) * Math.sqrt(Math.max(0, 1 - ((yy - y - h + R) / R) ** 2)) : w / 2
      ln(c - half, c + half, yy - t / 2 - 0.012, yy + t / 2 + 0.012)
    })
  }
  // frames around a curved corner: lines a -> c and c -> b meet at c, k chords
  curve(a, c, b, R, k = 3) {
    const u = this.frame(a, c),
      w = this.frame(c, b),
      P = [],
      n = []
    const p0 = [c[0] - u.d[0] * R, c[1] - u.d[1] * R],
      q = [p0[0] - u.n[0] * R, p0[1] - u.n[2] * R]
    for (let i = 0; i <= k; i++) {
      const t = ((i / k) * Math.PI) / 2,
        m = [u.n[0] * Math.cos(t) + w.n[0] * Math.sin(t), 0, u.n[2] * Math.cos(t) + w.n[2] * Math.sin(t)]
      n.push(m)
      P.push([q[0] + m[0] * R, q[1] + m[2] * R])
    }
    return { P, F: P.slice(1).map((p, i) => Object.assign(this.frame(P[i], p), { n0: n[i], n1: n[i + 1] })) }
  }
  disc(f, s, y, R, o, m, n = 24) {
    const c = this.v(f.p(s, y, o), f.n, 0, 0, m),
      k = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2
        return this.v(f.p(s + Math.cos(a) * R, y + Math.sin(a) * R, o), f.n, 0, 0, m)
      })
    for (let i = 0; i < n; i++) this.I.push(c, k[i], k[(i + 1) % n])
  }
  poly(ring, y, m, ao = 1) {
    const c = ring.map((p) => new THREE.Vector2(p[0], p[1])),
      Y = typeof y === 'function' ? y : () => y,
      k = ring.map((p) => this.v([p[0], Y(p[0], p[1]), p[1]], [0, 1, 0], p[0], p[1], m, ao))
    for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(c, [])) {
      const A = c[a],
        B = c[b],
        D = c[d],
        up = (B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x) < 0
      up ? this.I.push(k[a], k[b], k[d]) : this.I.push(k[a], k[d], k[b])
    }
  }
  box(ring, y0, y1, m, top = m) {
    ring.forEach((a, i) => {
      const f = this.frame(a, ring[(i + 1) % ring.length])
      this.rect(f, 0, f.L, y0, y1, 0, m, 1)
    })
    this.poly(ring, y1, top)
  }
  // flat top with a sheet metal edge
  edge(ring, y, m = 'cap', w = 0.5, h = 0.28, o = 0.08) {
    ring.forEach((a, i) => {
      const f = this.frame(a, ring[(i + 1) % ring.length])
      this.bar(f, -o, f.L + o, y - h, y + 0.04, -w, o, m, 1)
    })
  }
  // roof over four corners: A B is one short end, C D the other; inset 0 = gable
  hip([A, B, C, D], y, yr, inset, m = 'tin', over = 0.45, gm = 'fren') {
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
      a = mid(A, B),
      b = mid(C, D),
      L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
      cx = mid(a, b),
      ex = (p) => {
        const l = Math.hypot(p[0] - cx[0], p[1] - cx[1]),
          k = 1 + (over * 1.4) / l
        return [cx[0] + (p[0] - cx[0]) * k, cx[1] + (p[1] - cx[1]) * k]
      },
      [A1, B1, C1, D1] = [A, B, C, D].map(ex),
      R0 = [a[0] + u[0] * (inset - (inset ? 0 : over)), a[1] + u[1] * (inset - (inset ? 0 : over))],
      R1 = [b[0] - u[0] * (inset - (inset ? 0 : over)), b[1] - u[1] * (inset - (inset ? 0 : over))]
    const face = (P, Y) => {
      const V3 = P.map((p, i) => new THREE.Vector3(p[0], Y[i], p[1])),
        n = new THREE.Vector3()
          .subVectors(V3[1], V3[0])
          .cross(new THREE.Vector3().subVectors(V3[2], V3[0]))
          .normalize(),
        fl = n.y < 0
      if (fl) n.negate()
      const e = [V3[1].x - V3[0].x, V3[1].z - V3[0].z],
        l = Math.hypot(...e),
        k = P.map((p, i) => {
          const s = ((p[0] - P[0][0]) * e[0] + (p[1] - P[0][1]) * e[1]) / l,
            t = Math.abs((p[0] - P[0][0]) * e[1] - (p[1] - P[0][1]) * e[0]) / l
          return this.v([p[0], Y[i], p[1]], n.toArray(), s, t * 1.15, m, 1)
        })
      for (let i = 2; i < k.length; i++) fl ? this.I.push(k[0], k[i], k[i - 1]) : this.I.push(k[0], k[i - 1], k[i])
    }
    face([B1, C1, R1, R0], [y, y, yr, yr])
    face([D1, A1, R0, R1], [y, y, yr, yr])
    if (inset) {
      face([A1, B1, R0], [y, y, yr])
      face([C1, D1, R1], [y, y, yr])
    } else
      for (const [p, q, r] of [
        [A, B, a],
        [C, D, b]
      ]) {
        const f = this.frame(p, q),
          k = [f.p(0, y), f.p(f.L, y), [r[0], yr - 0.1, r[1]]].map((t, i) =>
            this.v(t, f.n, [0, f.L, f.L / 2][i], t[1], gm)
          )
        this.I.push(...k)
      }
    for (const [p, q] of [
      [A1, B1],
      [B1, C1],
      [C1, D1],
      [D1, A1]
    ]) {
      const f = this.frame(p, q)
      this.rect(f, 0, f.L, y - 0.22, y + 0.02, 0, 'cap', 1)
    }
  }
  // roof plane through points [x, z] at heights Y, first two = the eave
  slope(P, Y, m = 'roof') {
    const V3 = P.map((p, i) => new THREE.Vector3(p[0], Y[i], p[1])),
      n = new THREE.Vector3().subVectors(V3[1], V3[0]).cross(new THREE.Vector3().subVectors(V3[2], V3[0])).normalize(),
      fl = n.y < 0
    if (fl) n.negate()
    const e = [P[1][0] - P[0][0], P[1][1] - P[0][1]],
      l = Math.hypot(...e),
      k = P.map((p, i) =>
        this.v(
          [p[0], Y[i], p[1]],
          n.toArray(),
          ((p[0] - P[0][0]) * e[0] + (p[1] - P[0][1]) * e[1]) / l,
          (Math.abs((p[0] - P[0][0]) * e[1] - (p[1] - P[0][1]) * e[0]) / l) * 1.1,
          m,
          1
        )
      )
    for (let i = 2; i < k.length; i++) fl ? this.I.push(k[0], k[i], k[i - 1]) : this.I.push(k[0], k[i - 1], k[i])
  }
  // a small gable over a window or a bay: c middle, w width, y foot, h height, o how far it stands out
  ped(f, c, w, y, h, o, m, t = 0.16) {
    const a = [c - w / 2, y],
      b = [c + w / 2, y],
      p = [c, y + h],
      q = (u, d) => f.p(u[0], u[1], d),
      k = [q(a, o * 0.6), q(b, o * 0.6), q(p, o * 0.6)].map((v, i) => this.v(v, f.n, [0, w, w / 2][i], [0, 0, h][i], m))
    this.I.push(...k)
    this.bar(f, a[0], b[0], y - t, y, 0, o, m, 1)
    for (const [u, v] of [
      [a, p],
      [p, b]
    ]) {
      const U = [u[0], u[1] + t],
        W = [v[0], v[1] + t],
        g = u === a ? -1 : 1
      this.quad(
        [q(u, o), q(v, o), q(W, o), q(U, o)],
        f.n,
        [
          [0, 0],
          [w / 2, 0],
          [w / 2, t],
          [0, t]
        ],
        m,
        1
      )
      this.quad(
        [q(U, o), q(W, o), q(W, 0), q(U, 0)],
        [f.n[0] * 0 + ((f.d[0] * g * h * 2) / w) * 0.7, 0.9, ((f.d[1] * g * h * 2) / w) * 0.7],
        [
          [0, 0],
          [w / 2, 0],
          [w / 2, o],
          [0, o]
        ],
        m,
        1
      )
    }
  }
  cyl(x, z, r0, r1, y0, y1, m, n = this.lod ? 16 : 28, top = m, off = [0, 0]) {
    const k = []
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a),
        nl = Math.hypot(1, (r0 - r1) / (y1 - y0)),
        nn = [c / nl, (r0 - r1) / (y1 - y0) / nl, s / nl],
        u = (i / n) * Math.round(Math.PI * 2 * r0)
      k.push(
        this.v([x + c * r0, y0, z + s * r0], nn, u, y0, m),
        this.v([x + off[0] + c * r1, y1, z + off[1] + s * r1], nn, u, y1, m)
      )
    }
    for (let i = 0; i < n; i++) {
      const a = i * 2
      this.I.push(k[a], k[a + 1], k[a + 2], k[a + 2], k[a + 1], k[a + 3])
    }
    if (top)
      this.poly(
        Array.from({ length: n }, (_, i) => [
          x + off[0] + Math.cos((-i / n) * Math.PI * 2) * r1,
          z + off[1] + Math.sin((-i / n) * Math.PI * 2) * r1
        ]),
        y1,
        top
      )
  }
  geo(flood, extra) {
    const palette = extra ? { ...M, ...extra } : M
    const { n, SETS } = this,
      F = new Float32Array(this.F),
      B = new Uint8Array(n * 12),
      I8 = new Int8Array(this.N),
      INT = SETS.length,
      C = {}
    for (const k of extra ? Object.keys(palette) : NAMES) {
      const d = palette[k],
        kind = d.k || (d.t ? 0 : 1)
      C[k] = [
        ...d.c.map((c) => Math.round(Math.sqrt(Math.min(1, c * 0.5)) * 255)),
        Math.round((d.r ?? 1) * 255),
        kind === 2 ? INT : kind ? 0 : SETS.indexOf(d.t),
        Math.min(255, Math.round((d.m || 1) * 25)),
        kind + 8 * Math.round((d.met || 0) * 15),
        d.tag ??
          (kind > 2
            ? Math.min(255, (d.e || 0) * 50)
            : Math.round((kind ? (kind === 2 && d.e) || 0.4 : (d.g ?? 1)) * 100))
      ]
    }
    for (let i = 0; i < n; i++) {
      const b = i * 12,
        k = this.Q[i],
        A = C[k]
      B[b] = this.K[i * 2]
      B[b + 1] = this.K[i * 2 + 1]
      B[b + 2] = flood ? ((255 / flood[1]) * 20) / 20 : 0
      B[b + 3] = flood ? flood[0] * 255 : 0
      for (let j = 0; j < 8; j++) B[b + 4 + j] = A[j]
      if (palette[k].t) this.sets.add(palette[k].t)
      if (palette[k].k === 2) this.sets.add('interior')
    }
    const geo = new THREE.BufferGeometry(),
      ff = new THREE.InterleavedBuffer(F, 5),
      u8 = new THREE.InterleavedBuffer(B, 12)
    geo.setAttribute('position', new THREE.InterleavedBufferAttribute(ff, 3, 0))
    geo.setAttribute('uv', new THREE.InterleavedBufferAttribute(ff, 2, 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(I8, 4, true))
    geo.setAttribute('aK', new THREE.InterleavedBufferAttribute(u8, 4, 0, true))
    geo.setAttribute('aA', new THREE.InterleavedBufferAttribute(u8, 4, 4, true))
    geo.setAttribute('aB', new THREE.InterleavedBufferAttribute(u8, 4, 8))
    geo.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.I) : new Uint16Array(this.I), 1))
    geo.computeBoundingSphere()
    return geo
  }
}
const cols = (n, first, step, w) => Array.from({ length: n }, (_, i) => [first + i * step, w]),
  rowsOf = (ys, h, st, o = {}) => ys.map((y) => ({ y, h, st, ...o }))
// ---- window styles
const FIN4 = { nx: 4, ny: 2, p: ['pg0', 'pg0', 'pg1', 'pg2', 'pg3'], f: 'fgreen', b: 0.1, d: 0.2, lit: 0.3 },
  FIN3 = { nx: 3, ny: 2, p: ['pg1', 'pg1', 'pg2', 'pg2', 'pg3'], f: 'fgreen', b: 0.1, d: 0.2, lit: 0.3 }
const FINN = {
    nx: 4,
    ny: 4,
    p: ['pw0', 'pw1', 'pw1', 'pw2', 'pw3'],
    f: 'fred',
    b: 0.1,
    d: 0.3,
    mid: 0.5,
    sill: 'conc',
    lit: 0.28,
    jamb: 'milld'
  },
  FREN = { nx: 3, ny: 5, p: ['room'], f: 'fwhite', b: 0.11, d: 0.22, sill: 'fwhite', full: 1, lit: 0.35, jamb: 'fren' }
const TEMPO = {
    vx: [0.3],
    vy: [],
    p: ['pb0', 'pb1', 'pb2', 'pb3'],
    f: 'fdark',
    b: 0.09,
    d: 0.16,
    sill: 'brown',
    lit: 0.3,
    jamb: 'white'
  },
  TAKO = {
    vx: [0.25, 0.5, 0.75],
    vy: [],
    mid: 0.5,
    p: ['pb1', 'pb1', 'pb2', 'pb3', 'pb3'],
    f: 'fbrown',
    b: 0.1,
    d: 0.2,
    sill: 'brown',
    lit: 0.4,
    jamb: 'tako'
  }
const SHOP = { shop: 1, nx: 3, vy: [0.72], ny: 1, p: ['room'], f: 'fdark', b: 0.09, d: 0.25, jamb: 'brown', lit: 0.8 },
  SMALL = { nx: 2, ny: 3, p: ['pb0', 'pb1', 'pb2'], f: 'fwhite', b: 0.08, d: 0.2, lit: 0.3, jamb: 'tako' }
const area = (r) => r.map((p) => p),
  bounds = (rs, y0, y1) => {
    const X = rs.flat().map((p) => p[0]),
      Z = rs.flat().map((p) => p[1])
    return { min: [Math.min(...X), y0, Math.min(...Z)], max: [Math.max(...X), y1, Math.max(...Z)] }
  }
const icon = (name, y0, y1, rings, make, o = {}) => {
  const b = rings.length ? bounds(rings, y0, y1) : o,
    or = [(b.min[0] + b.max[0]) / 2, y0, (b.min[2] + b.max[2]) / 2]
  return {
    name,
    make,
    origin: or,
    footprint: rings,
    ground: y0,
    radius: Math.hypot(b.max[0] - b.min[0], b.max[2] - b.min[2]) / 2,
    icon: true,
    ...b,
    ...o
  }
}

// ---------------------------------------------------------------- 1. Finlayson
const MS = [
    [-117.8, -264.7],
    [-52.6, -275.5],
    [-62.4, -325.6],
    [-82.9, -327.4],
    [-88.1, -316.9],
    [-120.2, -309],
    [-124.5, -306]
  ],
  FR = [115.9, 111.3, 106.7, 102.1, 97.5, 92.9]
const millS = icon('finlayson_s', 86, 118, [MS], (h) => {
  const T = 117.7
  MS.forEach((a, i) => {
    const f = h.frame(a, MS[(i + 1) % MS.length])
    if (i === 0)
      h.wall(
        f,
        88,
        T,
        'mill',
        cols(10, 4.05, 6.44, 4.5),
        rowsOf(
          FR.slice(0, 5)
            .map((y) => y - 3.45)
            .reverse(),
          3.45,
          FIN4
        )
      )
    else if (i === 1)
      h.wall(f, 86, T, 'mill', cols(8, 4.0, 6.15, 3.75), rowsOf(FR.map((y) => y - 3.45).reverse(), 3.45, FIN3))
    else h.rect(f, 0, f.L, 86, T, 0, 'mill', 1)
    if (i < 2 && !h.lod)
      for (const [c, w] of i ? cols(8, 4, 6.15, 3.75) : cols(10, 4.05, 6.44, 4.5))
        for (const e of [-1, 1]) h.rect(f, c + (e * w) / 2 - 0.03, c + (e * w) / 2 + 0.03, 88, T, 0.012, 'milld', 0.6)
  })
  h.poly(MS, T - 0.05, 'roof')
  h.edge(MS, T)
  const Q = (x, z, a, b, y) =>
    h.box(
      [
        [x, z + b],
        [x + a, z + b],
        [x + a, z],
        [x, z]
      ],
      T,
      T + y,
      'whitem',
      'cap'
    )
  Q(-96, -298, 9, 6, 2.2)
  Q(-78, -312, 6, 5, 1.8)
})
const MN = [
  [-107.6, -389.6],
  [-86.5, -333.7],
  [-82.9, -327.4],
  [-62.4, -325.6],
  [-65.1, -337.4],
  [-88.1, -398.3],
  [-89.5, -399.4],
  [-103.6, -394.5]
]
const millN = icon('finlayson_n', 84, 117, [MN], (h) => {
  const T = 115.3,
    r4 = [89.4, 94.3, 99.2, 104.1]
  MN.forEach((a, i) => {
    const f = h.frame(a, MN[(i + 1) % MN.length]),
      n = { 0: [9, 3.8, 6.4], 4: [11, 3.9, 5.75] }[i],
      full = [...rowsOf(r4, 3.7, { ...FINN }), { y: 109, h: 3.3, arch: 1, st: { ...FINN, ny: 2, vy: [0.42] } }]
    if (n) h.wall(f, 84, T, 'milld', cols(n[0], n[1], n[2], 3.9), full)
    else if (i === 3) h.wall(f, 84, T, 'milld', cols(2, 3.6, 5, 2.6), rowsOf([89, 93.6, 98.2, 102.8, 107.4], 3.4, FIN3))
    else h.rect(f, 0, f.L, 84, T, 0, 'milld', 1)
    if (n) {
      h.bar(f, 0, f.L, T - 0.9, T - 0.55, 0, 0.18, 'hood', 1)
      h.bar(f, 0, f.L, 88.2, 88.6, 0, 0.12, 'conc', 1)
    }
  })
  h.poly(MN, T, 'roof')
  h.edge(MN, T + 0.1, 'cap', 0.6, 0.3, 0.35)
})
// ---------------------------------------------------------------- Frenckell: theatre, tower, the long low houses by the water
const TA = [
    [-131.1, -251.8],
    [-128.9, -234],
    [-63.4, -244.6],
    [-65.5, -261.8]
  ],
  TB = [
    [-117.6, -162.7],
    [-100.9, -165.5],
    [-111.4, -236.5],
    [-128.9, -234]
  ],
  TC = [
    [-15, -142.5],
    [-4.5, -149.2],
    [-40.6, -206.2],
    [-51, -199.7]
  ],
  TD = [
    [-54.6, -196.2],
    [-42.2, -204.4],
    [-67.2, -243.9],
    [-81, -236]
  ],
  TE = [
    [-103.3, -183.1],
    [-100.9, -165.5],
    [-50.6, -197],
    [-60, -214]
  ]
const arch3 = (f, n, pitch, w, d) => {
  const c = [],
    m = (f.L - (n - 1) * pitch) / 2
  for (let i = 0; i < n; i++) for (const k of [-1, 0, 1]) c.push([m + i * pitch + k * d, w])
  return c
}
const frenckell = icon(
  'frenckell',
  83,
  121,
  [
    TA,
    TB,
    TC,
    TD,
    TE,
    [
      [-95, -243],
      [-95, -229],
      [-81, -229],
      [-81, -243]
    ]
  ],
  (h) => {
    const W = (R, i, y0, y1, c, r) => h.wall(h.frame(R[i], R[(i + 1) % 4]), y0, y1, 'fren', c, r),
      A = (y, hh, o = {}) => ({ y, h: hh, arch: 1, hood: 1, st: FREN, ...o }),
      S = (y, hh) => ({ y, h: hh, arch: 0.45, st: { ...FREN, ny: 3 } })
    // theatre: gable end to the rapids with two and two windows
    const e = 104.4
    W(
      TA,
      2,
      84,
      e,
      [
        [3.6, 1.75],
        [6.7, 1.75],
        [10.9, 1.75],
        [14, 1.75]
      ],
      [S(87.2, 2.1), A(92.1, 4.2), A(98.6, 3.5)]
    )
    W(
      TA,
      1,
      84,
      e,
      [
        [48.5, 1.6],
        [58.6, 1.6],
        [61.6, 1.6]
      ],
      [S(87.4, 2.1), A(92.1, 4.2), A(98.6, 3.5)]
    )
    W(TA, 0, 88, e, [], [])
    W(TA, 3, 88, e, cols(15, 2.6, 4.36, 1.7), [A(92.6, 3.6), A(98.6, 3.5)])
    h.hip(TA, e, 109.4, 8)
    const g = h.frame(TA[2], TA[3])
    h.bar(g, 0.25, 0.45, 84, e, 0, 0.14, 'steel', 1)
    h.bar(g, g.L - 0.45, g.L - 0.25, 84, e, 0, 0.14, 'steel', 1)
    h.bar(g, 0, g.L, e - 0.45, e - 0.1, 0, 0.25, 'hood', 1)
    {
      const n = 10,
        c = g.L / 2,
        w = 3.6,
        H = 2
      for (let k = 0; k < n; k++) {
        const a = -1 + (2 * k) / n,
          b = a + 2 / n,
          q = (t) => e + H * Math.cos((t * Math.PI) / 2) ** 0.8,
          A0 = c + a * w,
          B0 = c + b * w
        h.quad(
          [g.p(A0, e - 0.3, 0.04), g.p(B0, e - 0.3, 0.04), g.p(B0, q(b), 0.04), g.p(A0, q(a), 0.04)],
          g.n,
          [
            [A0, e],
            [B0, e],
            [B0, q(b)],
            [A0, q(a)]
          ],
          'fren',
          1
        )
        h.quad(
          [g.p(A0, q(a), 0.35), g.p(B0, q(b), 0.35), g.p(B0, q(b) + 0.2, -7), g.p(A0, q(a) + 0.2, -7)],
          [0, 1, 0],
          [
            [A0, 0],
            [B0, 0],
            [B0, 7],
            [A0, 7]
          ],
          'tin',
          1
        )
        h.quad(
          [g.p(A0, q(a) - 0.32, 0.36), g.p(B0, q(b) - 0.32, 0.36), g.p(B0, q(b), 0.36), g.p(A0, q(a), 0.36)],
          g.n,
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1]
          ],
          'cap',
          1
        )
      }
      h.window(g, c, 2.6, {
        y: 104.2,
        h: 0.95,
        arch: 0.7,
        st: { nx: 4, ny: 1, vy: [], p: ['pb2'], f: 'fbrown', b: 0.09, d: -0.06 }
      })
    }
    // west wing and the courtyard houses
    for (const i of [0, 1, 2, 3]) {
      const f = h.frame(TB[i], TB[(i + 1) % 4]),
        n = Math.floor((f.L - 2) / 4.2)
      h.wall(
        f,
        86,
        e,
        'fren',
        i === 2 ? [] : cols(n, (f.L - (n - 1) * 4.2) / 2, 4.2, 1.6),
        i === 2 ? [] : [S(92.6, 2.4), A(96.6, 3.2), A(101.0, 2.6, { hood: 0 })]
      )
    }
    h.hip(TB, e, 109, 7)
    const low = (R, y0, ev, rid, ys, sk, ins, pit = 9.6) => {
      for (const i of [0, 1, 2, 3]) {
        const f = h.frame(R[i], R[(i + 1) % 4]),
          short = f.L < 20
        h.wall(
          f,
          y0,
          ev,
          'fren',
          sk === i ? [] : short ? cols(3, f.L / 2 - 3.4, 3.4, 1.5) : arch3(f, Math.floor(f.L / pit), pit, 1.55, 2.4),
          sk === i ? [] : [S(ys[0], 2.3), A(ys[1], 3)]
        )
        h.bar(f, 0, f.L, ev - 0.5, ev - 0.12, 0, 0.2, 'hood', 1)
        if (!short)
          for (let s = pit; s < f.L - 3; s += pit * 2) h.bar(f, s - 0.07, s + 0.07, y0, ev, 0, 0.13, 'steel', 1)
      }
      h.hip(R, ev, rid, ins)
    }
    low(TC, 83, 96.4, 100.2, [85.6, 90.8], 2, 5)
    low(TD, 83, 97.4, 101.5, [86, 91.4], -1, 0)
    low(TE, 84, 100.4, 104, [88, 93.4], -1, 5)
    const br = (x, z, y, a, m = 'fren') =>
      h.box(
        [
          [x - a, z + a],
          [x + a, z + a],
          [x + a, z - a],
          [x - a, z - a]
        ],
        y,
        y + 2.6,
        m,
        'cap'
      )
    br(-60, -222, 99.4, 0.8, 'cap')
    br(-55, -214, 99.4, 0.8, 'cap')
    br(-33, -182, 98.5, 0.5)
    br(-20, -160, 98.5, 0.5)
    // the round tower with its slanted metal cap
    const tx = -88.2,
      tz = -235.8,
      r = 4.35
    h.cyl(tx, tz, r, r, 86, 111.4, 'fren', undefined, null)
    h.cyl(tx, tz, r + 0.15, r + 0.15, 109.7, 110, 'hood', undefined, 'hood')
    h.cyl(tx, tz, r, r + 0.3, 111.4, 112, 'hood', undefined, null)
    h.cyl(tx, tz, r + 0.3, r + 0.3, 112, 113.2, 'fren', undefined, 'cap')
    {
      const n = h.lod ? 16 : 32,
        B0 = [],
        T0 = [],
        sx = 0.12,
        sz = -0.99
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a),
          al = c * sx + s * sz,
          ac = c * -sz + s * sx,
          t = Math.max(-1, Math.min(1, al * 1.25)),
          u = 2.35 + 1.55 * t,
          w = Math.max(-0.55, Math.min(0.55, ac * 1.6)) * 1.6
        B0.push([tx + c * (r + 0.5), 113.1, tz + s * (r + 0.5)])
        T0.push([tx + sx * u - sz * w, 119.4 + 0.75 * t, tz + sz * u + sx * w])
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          p = [B0[j], B0[i], T0[i], T0[j]],
          a = new THREE.Vector3(...p[0]),
          nn = new THREE.Vector3(...p[1])
            .sub(a)
            .cross(new THREE.Vector3(...p[2]).sub(a))
            .normalize()
            .toArray()
        h.quad(
          p,
          nn,
          [
            [j || n, 0],
            [i, 0],
            [i, 6],
            [j || n, 6]
          ],
          i % 4 === 0 ? 'cap' : 'tin',
          1
        )
      }
      h.poly(T0.map((p) => [p[0], p[2]]).reverse(), 119.6, 'cap')
      h.cyl(tx + sx * 3.6, tz + sz * 3.6, 0.09, 0.03, 119, 127.5, 'cap', 6)
      for (const a of [0.2, 1.5, 2.9]) {
        const f = h.frame(
          [tx + Math.cos(a) * (r + 0.02) + Math.sin(a), tz + Math.sin(a) * (r + 0.02) - Math.cos(a)],
          [tx + Math.cos(a) * (r + 0.02) - Math.sin(a), tz + Math.sin(a) * (r + 0.02) + Math.cos(a)]
        )
        for (const y of [100, 105.4]) {
          h.window(
            h.frame(
              f.p(f.L, 0).filter((_, i) => i !== 1),
              f.p(0, 0).filter((_, i) => i !== 1)
            ),
            f.L / 2,
            0.95,
            { y, h: 1.9, arch: 1, st: { nx: 2, ny: 3, p: ['pb3'], f: 'fbrown', b: 0.08, d: -0.05, lit: 0 } }
          )
        }
      }
    }
  }
)

// ---------------------------------------------------------------- 2. the two brick houses at the foot of the tall chimney
const CF = [
    [-3.3, -101.3],
    [-2.9, -92.9],
    [5.5, -93.2],
    [5.2, -101.7]
  ],
  BH = [
    [-22.7, -114.7],
    [-19.4, -91.6],
    [-4.4, -93.7],
    [-7.7, -116.9]
  ]
const foot = icon(
  'kattilahuone',
  84,
  100,
  [
    BH,
    [
      [-4.4, -102.6],
      [-4.1, -91.6],
      [6.6, -91.9],
      [6.4, -103]
    ]
  ],
  (h) => {
    h.box([CF[0], CF[1], CF[2], CF[3]], 84, 91.6, 'fren', 'cap')
    CF.forEach((a, i) => {
      const f = h.frame(a, CF[(i + 1) % 4])
      h.bar(f, -0.2, f.L + 0.2, 91, 91.7, 0, 0.3, 'hood', 1)
      h.bar(f, -0.15, f.L + 0.15, 84, 86.4, 0, 0.22, 'stone', 1)
      h.window(f, f.L / 2, 2.4, { y: 87.2, h: 2.6, arch: 1, hood: 1, st: { ...FREN, d: -0.05, p: ['pb3'] } })
    })
    {
      const c = [1.1, -97.3],
        q = CF.map(([x, z]) => [c[0] + (x - c[0]) * 0.8, c[1] + (z - c[1]) * 0.8])
      h.box(q, 91.6, 95.4, 'fren', 'cap')
      q.forEach((a, i) => {
        const f = h.frame(a, q[(i + 1) % 4])
        h.bar(f, -0.2, f.L + 0.2, 94.9, 95.5, 0, 0.26, 'hood', 1)
      })
    }
    for (let i = 0; i < 4; i++) {
      const f = h.frame(BH[i], BH[(i + 1) % 4]),
        S = { ...FREN, ny: 4 }
      h.wall(
        f,
        83.5,
        95.6,
        'fren',
        cols(Math.floor(f.L / 4.6), (f.L - (Math.floor(f.L / 4.6) - 1) * 4.6) / 2, 4.6, 1.9),
        [{ y: 90.4, h: 3.6, arch: 1, hood: 1, st: S }]
      )
      if (f.L < 20) {
        const n = 14,
          c = f.L / 2,
          q = (t) => 95.6 + 3.4 * Math.sqrt(Math.max(0, 1 - t * t))
        for (let k = 0; k < n; k++) {
          const a = -1 + (2 * k) / n,
            b = a + 2 / n,
            A = c + a * (c + 0.1),
            B0 = c + b * (c + 0.1),
            D = 23.5
          h.quad(
            [f.p(A, 95.5, 0), f.p(B0, 95.5, 0), f.p(B0, q(b), 0), f.p(A, q(a), 0)],
            f.n,
            [
              [A, 95.5],
              [B0, 95.5],
              [B0, q(b)],
              [A, q(a)]
            ],
            'fren',
            1
          )
          if (i === 1)
            h.quad(
              [f.p(A, q(a) + 0.12, 0.4), f.p(B0, q(b) + 0.12, 0.4), f.p(B0, q(b) + 0.12, -D), f.p(A, q(a) + 0.12, -D)],
              [f.d[0] * a * 0.7, 1 - 0.5 * a * a, f.d[1] * a * 0.7],
              [
                [A, 0],
                [B0, 0],
                [B0, D],
                [A, D]
              ],
              'tin',
              1
            )
          h.quad(
            [
              f.p(A, q(a) - 0.25, 0.12),
              f.p(B0, q(b) - 0.25, 0.12),
              f.p(B0, q(b) + 0.12, 0.4),
              f.p(A, q(a) + 0.12, 0.4)
            ],
            f.n,
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1]
            ],
            'cap',
            1
          )
        }
      }
    }
  }
)
// ---------------------------------------------------------------- 3. Tempo at Hameensilta
const TP = {
  sw: [3.6, 124.4],
  se: [30.3, 119.9],
  t0: [26.8, 97.1],
  ne: [24.75, 82.95],
  nw: [-5.7, 87.65],
  w1: [-4.9, 95.8],
  w2: [-0.9, 95.1],
  w3: [-0.3, 99.2],
  w4: [15.2, 98.8],
  w5: [16.7, 107.7],
  w6: [9.2, 109],
  w7: [10.9, 120.4],
  w8: [3.2, 121.8]
}
const tempo = icon(
  'tempo',
  84,
  122,
  [
    [
      TP.sw,
      TP.se,
      TP.t0,
      [28, 97],
      [26.8, 88.6],
      [25.6, 88.8],
      TP.ne,
      TP.nw,
      TP.w1,
      TP.w2,
      TP.w3,
      TP.w4,
      TP.w5,
      TP.w6,
      TP.w7
    ]
  ],
  (h) => {
    // white dormers on the tin roof of the red-brown and ochre house at Keskustori: no draw call of their own
    for (const [a, b, y, S] of [
      [[-136.7, 139.1], [-140.8, 112], 111.2, [6.2, 9.2, 12.2, 15.2, 18.2, 21.2]],
      [[-145, 108.8], [-175.2, 113.3], 111.5, [4, 7.4, 10.8, 14.2, 17.6, 21, 24.4]]
    ]) {
      const f = h.frame(a, b)
      for (const s of S) {
        h.bar(f, s - 0.8, s + 0.8, y, y + 1.75, -4.4, -1.3, 'dorm', 1)
        h.bar(f, s - 0.95, s + 0.95, y + 1.75, y + 1.88, -4.5, -1.1, 'dorm', 1)
        h.rect(f, s - 0.5, s + 0.5, y + 0.55, y + 1.55, -1.28, 'pb1', 1, 0.8)
      }
    }
    const T = 110.9,
      ys = [94.45, 97.75, 101.05, 104.35, 107.65],
      R = rowsOf(ys, 1.62, TEMPO),
      C1 = h.curve(TP.sw, TP.se, TP.t0, 4.2, 3),
      C2 = h.curve(TP.t0, TP.ne, TP.nw, 4.2, 3),
      e0 = C1.P[3],
      s1 = C1.P[0],
      n0 = C2.P[3],
      t1 = [25.75, 89.4]
    const up = (f, c, r = R, m = 'white') => h.wall(f, 93.95, T, m, c, r),
      base = (f, sh = 1) => {
        const n = Math.max(1, Math.round(f.L / 3.3)),
          w = f.L / n
        h.wall(
          f,
          89.75,
          93.1,
          'brown',
          sh ? cols(n, w / 2, w, w - 0.16) : [],
          sh ? [{ y: 89.95, h: 3.0, st: { ...SHOP, nx: 2, vy: [] } }] : []
        )
        if (sh)
          for (let i = 0; i < n; i++)
            if (h.rnd() < 0.7) h.rect(f, i * w + 0.12, (i + 1) * w - 0.12, 92.0, 92.95, -0.15, 'teal', 1)
        h.bar(f, -0.05, f.L + 0.05, 93.1, 93.95, -0.3, 0.12, 'brown', 1)
        h.bar(f, -0.1, f.L + 0.1, 89.3, 89.75, -0.3, 1.5, 'brown', 1)
        if (!h.lod) {
          h.bar(f, -0.1, f.L + 0.1, 90.72, 90.78, 1.4, 1.46, 'black', 1)
          for (let s = 0.1; s < f.L; s += 1.2) h.bar(f, s, s + 0.04, 89.75, 90.75, 1.41, 1.45, 'black', 1)
        }
        h.wall(
          f,
          84,
          89.3,
          'brown',
          sh ? cols(n, w / 2, w, w - 0.5) : [],
          sh ? [{ y: 86.6, h: 2.3, st: { ...SHOP, nx: 2, vy: [] } }] : []
        )
      }
    const balc = (f, s, r = ys, w = 2.5) =>
      r.forEach((y) => {
        if (y < 95) return
        h.bar(f, s - w / 2, s + w / 2, y - 0.75, y + 0.28, 0, 1.15, 'white', 1)
      })
    const S = h.frame(TP.sw, s1),
      E = h.frame(e0, TP.t0),
      Tw = h.frame([28, 96.95], [26.75, 88.9]),
      G = h.frame(t1, C2.P[0]),
      No = h.frame(n0, TP.nw)
    up(S, [
      [4, 1.3],
      [8.5, 1.3],
      [13.5, 1.3],
      [18.5, 1.3]
    ])
    base(S)
    up(E, cols(5, 2.1, 3.35, 2.15))
    base(E)
    balc(E, 2.1)
    C1.F.forEach((f, i) => {
      up(f, i === 1 ? [[f.L / 2, 1.75]] : [])
      base(f)
    })
    // stair tower with its tall slit and the clock
    h.wall(
      Tw,
      89.7,
      113.9,
      'white',
      [
        [2.7, 1.25],
        [6.3, 2.2]
      ],
      [
        {
          y: 94.6,
          h: 16.2,
          skip: (i) => i === 1,
          st: {
            nx: 2,
            ny: 26,
            p: ['pb3', 'pb3', 'blue1', 'pb3'],
            f: 'fdark',
            b: 0.07,
            d: 0.15,
            lit: 0.6,
            jamb: 'white'
          }
        },
        ...R.map((r) => ({ ...r, skip: (i) => i === 0 }))
      ]
    )
    h.rect(Tw, 0, Tw.L, 84, 89.7, 0, 'brown', 1)
    h.rect(Tw, 0.6, Tw.L - 0.3, 89.9, 93, 0.02, 'shop', 1)
    for (const [a, b] of [
      [
        [26.8, 97.1],
        [28, 96.95]
      ],
      [
        [26.75, 88.9],
        [25.6, 89.1]
      ]
    ]) {
      const f = h.frame(a, b)
      h.rect(f, 0, f.L, 84, 113.9, 0, 'white', 1)
    }
    h.disc(Tw, 6.3, 111.3, 0.98, 0.14, 'fdark')
    h.disc(Tw, 6.3, 111.3, 0.86, 0.16, 'clock')
    h.bar(Tw, 6.27, 6.33, 111.3, 111.95, 0.17, 0.19, 'black', 1)
    h.bar(Tw, 6.27, 6.7, 111.27, 111.33, 0.17, 0.19, 'black', 1)
    h.rect(G, 0, G.L, 84, T, 0, 'white', 1)
    C2.F.forEach((f, i) => {
      up(f, i === 1 ? [[f.L / 2, 1.9]] : [[f.L / 2, 1.5]], R, 'tbr')
      base(f)
    })
    up(No, cols(6, 2.3, 3.75, 1.95), R, 'tbr')
    base(No)
    for (const y of ys.slice(1)) {
      h.bar(No, 1.5, 4.0, y - 0.72, y + 0.24, 0, 1.12, 'white', 1)
      for (const s of [1.5, 4.0]) {
        const q = No.p(s, 0, 0.02)
        h.cyl(q[0], q[2], 1.1, 1.1, y - 0.72, y + 0.24, 'white', h.lod ? 10 : 18, 'white')
      }
    } // round balconies
    const back = [TP.nw, TP.w1, TP.w2, TP.w3, TP.w4, TP.w5, TP.w6, TP.w7, TP.w8, TP.sw]
    for (let i = 0; i < back.length - 1; i++) {
      const f = h.frame(back[i], back[i + 1]),
        n = Math.floor((f.L - 1) / 3.4)
      h.wall(f, 84, T, 'white', n > 1 ? cols(n, (f.L - (n - 1) * 3.4) / 2, 3.4, 1.4) : [], n > 1 ? R : [])
    }
    const ring = [TP.sw, ...C1.P, TP.t0, t1, ...C2.P, ...back.slice(0, -1)]
    h.poly(ring, T, 'roof')
    h.edge(ring, T, 'cap', 0.35, 0.16, 0.1)
    const A = [
        [11.5, 119.8],
        [24.6, 117.6],
        [27, 115.2],
        [24.4, 98],
        [24, 90],
        [14, 91.5]
      ],
      AT = 113.8
    A.forEach((a, i) => {
      const f = h.frame(a, A[(i + 1) % 6])
      h.wall(
        f,
        T,
        AT,
        'white',
        i < 4 ? cols(Math.max(1, Math.floor(f.L / 2.4)), Math.min(1.6, f.L / 2), 2.4, 1) : [],
        i < 4 ? [{ y: T + 0.9, h: 1.05, st: { ...TEMPO, vx: [0.5] } }] : []
      )
    })
    h.poly(A, AT, 'roof')
    h.edge(A, AT, 'cap', 0.3, 0.14, 0.2)
    const TB_ = [
      [28, 96.95],
      [26.75, 88.9],
      [20, 90],
      [21.2, 98]
    ]
    TB_.forEach((a, i) => {
      if (i) {
        const f = h.frame(a, TB_[(i + 1) % 4])
        h.rect(f, 0, f.L, T, 113.9, 0, 'white', 1)
      }
    })
    h.poly(TB_, 113.9, 'roof')
    h.edge(TB_, 113.95, 'cap', 0.3, 0.14, 0.08)
    h.cyl(26.4, 89.7, 0.07, 0.04, 113.9, 122.5, 'whitem', 6)
    for (const s of [0.8, 2.6, 4.4, 6.2]) h.bar(Tw, s, s + 0.06, 113.9, 115.1, -0.5, -0.44, 'black', 1)
  }
)
// ---------------------------------------------------------------- 4. Tako and Kehrasaari at Laukontori
const KE = [
  [35.9, 336.1],
  [38.7, 353.4],
  [103.9, 343],
  [100.5, 321.5],
  [94.8, 322.4],
  [83.6, 328.5]
]
const kehra = icon('kehrasaari', 76, 106, [KE], (h) => {
  const T = 100.8,
    R = [{ y: 79.6, h: 3, st: TAKO }, ...rowsOf([84.4, 88.5, 92.7, 96.9], 2.15, TAKO)]
  KE.forEach((a, i) => {
    const f = h.frame(a, KE[(i + 1) % KE.length]),
      c =
        i === 1
          ? cols(10, 6.9, 6.05, 4.9)
          : i === 0
            ? cols(4, 3.6, 3.7, 2.5)
            : i === 2
              ? cols(3, 4, 6.4, 4.6)
              : i === 5
                ? cols(7, 4, 6.2, 4.6)
                : []
    h.wall(f, 76, T, 'tako', c, c.length ? R : [])
    if (i === 1)
      for (let k = 0; k < 5; k++) {
        const s = 9.9 + k * 12.1
        h.bar(f, s - 0.05, s + 0.05, 80, 97.6, 0, 0.1, 'cap', 1)
        h.cyl(...[f.p(s, 98, 0.4)].flatMap((p) => [p[0], p[2]]), 0.42, 0.42, 97.6, 98.4, 'fwhite', 10)
      }
  })
  h.poly(KE, T, 'roof')
  h.edge(KE, T, 'cap', 0.5, 0.25, 0.1)
  const f = h.frame(KE[1], KE[2]),
    q = (a, b, o0, o1) => [f.p(a, 0, o0), f.p(b, 0, o0), f.p(b, 0, o1), f.p(a, 0, o1)].map((p) => [p[0], p[2]])
  h.box(q(12.5, 32, -3, -11), T, 103.2, 'silo2', 'roof')
  h.box(q(52, 60, -8, -13), T, 102.6, 'whitem', 'cap')
})
const TK = [
    [-52.6, 252],
    [-44, 308.7],
    [-10.6, 304.1],
    [-18.2, 247.5]
  ],
  TS = [
    [-14.6, 281.5],
    [-11.3, 304.6],
    [17.4, 300.8],
    [15.2, 286],
    [15, 278]
  ]
const tako = icon('tako', 76, 118, [TK, TS, KE], (h) => {
  kehra.make(h) // both houses in one mesh
  const G1 = {
    nx: 16,
    ny: 7,
    p: ['pb1', 'pb1', 'pb2', 'pb1'],
    f: 'fwhite',
    b: 0.1,
    d: 0.25,
    lit: 0.6,
    jamb: 'tako',
    sill: 'conc'
  }
  TK.forEach((a, i) => {
    const f = h.frame(a, TK[(i + 1) % 4])
    if (i === 1) {
      h.wall(
        f,
        80,
        99.4,
        'tako',
        [
          [10.6, 14.6],
          [22.4, 1.7],
          [24.9, 1.7],
          [27.4, 1.7],
          [29.9, 1.7]
        ],
        [
          { y: 88.6, h: 8, skip: (k) => k > 0, st: G1 },
          { y: 93.4, h: 2.5, skip: (k) => !k, st: SMALL }
        ]
      )
      h.rect(f, 15, f.L, 99.4, 103.3, 0, 'tako', 1)
      h.bar(f, 0, 15, 99.1, 99.5, 0, 0.12, 'cap', 1)
    } else
      h.wall(
        f,
        80,
        i ? 103.3 : 99.4,
        'tako',
        i ? [] : cols(8, 5, 6.4, 2.6),
        i ? [] : rowsOf([84.5, 90, 95], 2.6, SMALL)
      )
  })
  {
    const f = h.frame(TK[1], TK[2]),
      P = (s, o) => {
        const q = f.p(s, 0, o)
        return [q[0], q[2]]
      },
      D = 34,
      g = h.frame(P(15, -D), P(15, 0)),
      w = h.frame(TK[0], TK[1])
    h.poly([P(15, 0), TK[2], TK[3], TK[0], P(0, -D), P(15, -D)], 103.2, 'roof')
    h.poly([P(0, 0), P(15, 0), P(15, -D), P(0, -D)], 99.4, 'conc')
    h.rect(g, 0, g.L, 99.4, 103.3, 0, 'tako', 1)
    h.rect(w, 0, w.L - D, 99.4, 103.3, 0, 'tako', 1)
    h.rect(f, 0, 15, 99.4, 103.3, -D, 'tako', 1)
    for (const [s, o, r, y] of [
      [12.6, -5, 0.7, 102.8],
      [14, -7, 0.6, 103.2]
    ])
      h.cyl(...P(s, o), r, r, 99.4, y, 'steel', 12)
    h.box([P(12, -9), P(14.6, -9), P(14.6, -12.5), P(12, -12.5)], 99.4, 101.8, 'whitem', 'cap')
    for (const s of [5.2, 6.6, 8, 9.4, 10.8]) h.bar(f, s, s + 0.06, 99.4, 100.1, -0.4, -0.34, 'steel', 1)
  }
  const wall = h.frame([-14, 282.5], [15.4, 278.6])
  h.wall(wall, 80, 112, 'tako', cols(5, 4, 5.4, 1.8), rowsOf([88, 93, 98, 103, 107.5], 2.4, SMALL))
  h.poly(
    [
      [-14, 282.5],
      [15.4, 278.6],
      [14, 268],
      [-15.5, 272]
    ],
    112,
    'roof'
  )
  const wb = h.frame([-31, 283.5], [5, 278.4]),
    W0 = [wb.p(0, 0), wb.p(wb.L, 0), wb.p(wb.L, 0, -11), wb.p(0, 0, -11)].map((p) => [p[0], p[2]])
  h.box(W0, 103, 114.6, 'whitem', 'roof')
  for (let k = 0; k < 22; k++) h.rect(wb, 1 + k * 1.58, 1 + k * 1.58 + 1.25, 110.8, 112.2, 0.03, 'pb1', 1, 0.5)
  h.box(
    [
      [-24, 282],
      [-15, 280.8],
      [-15.6, 276],
      [-24.6, 277.2]
    ],
    114.6,
    117.6,
    'whitem',
    'cap'
  )
  for (const [x, z, r, t] of [
    [-15.4, 299.6, 2.5, 107.4],
    [-8.6, 294.5, 4.5, 108.2],
    [2.3, 293.6, 4.6, 108.2],
    [12.6, 291.8, 4.6, 108.4]
  ]) {
    h.cyl(x, z, r, r, 82, t, x > 10 ? 'silo2' : 'silo', undefined, 'silo2')
    for (const y of [t - 0.15, 101, 95]) h.cyl(x, z, r + 0.07, r + 0.07, y - 0.12, y, 'silo2', undefined, 'silo2')
    if (!h.lod) h.cyl(x, z, r - 0.15, r - 0.15, t, t + 0.9, 'grille', 20, null)
  }
  h.cyl(17.9, 291, 0.5, 0.5, 84, 107.5, 'silo2', 10)
  h.box(
    [
      [-14, 302.6],
      [-4, 301.2],
      [-4.4, 298.4],
      [-14.4, 299.8]
    ],
    81,
    90,
    'silo'
  )
  h.box(
    [
      [-3, 300.6],
      [16, 298],
      [15.5, 295],
      [-3.5, 297.6]
    ],
    81,
    84.4,
    'silo2'
  )
  h.cyl(0, 275, 2.6, 2.6, 112, 116.5, 'silo2', undefined, 'silo2')
  h.cyl(0, 275, 1.2, 1.2, 116.5, 118, 'silo2')
})
// ---------------------------------------------------------------- 6. power station at the dam
const PS = [
  [9.7, -214.6],
  [25.9, -185.5],
  [62, -205.6],
  [45.8, -234.7]
]
const power = icon('voimalaitos', 78, 104, [PS], (h) => {
  const F = h.frame(PS[1], PS[2]),
    P = (s, o) => {
      const p = F.p(s, 0, o)
      return [p[0], p[2]]
    },
    T = 98.6,
    L = F.L,
    front = [P(0, -2.1), P(L, -2.1), P(L, -13), P(0, -13)],
    bk = [P(0, -13), P(L, -13), P(L, -33.3), P(0, -33.3)],
    SL = { nx: 2, ny: 9, p: ['slb', 'slb', 'slw'], f: 'fdark', b: 0.09, d: 0.35, jamb: 'mill', lit: 1 }
  h.wall(F, 78, 83.7, 'conc')
  h.poly([P(0, 0), P(L, 0), P(L, -2.2), P(0, -2.2)], 83.7, 'conc')
  for (let s = 0; s <= L; s += 2.06) h.bar(F, s - 0.02, s + 0.02, 83.7, 84.7, -0.2, -0.16, 'black', 1)
  h.bar(F, 0, L, 84.66, 84.72, -0.2, -0.15, 'black', 1)
  const f0 = h.frame(front[0], front[1])
  h.wall(
    f0,
    83.7,
    T,
    'mill',
    [0.13, 0.227, 0.328, 0.435, 0.552, 0.667, 0.788].map((k) => [k * L, 1.05]),
    [{ y: 85.5, h: 10.2, st: SL }]
  )
  h.bar(f0, 0, L, T - 0.55, T + 0.05, 0, 0.3, 'gcor', 1)
  for (const k of [0.055, 0.9]) h.bar(f0, k * L - 0.16, k * L + 0.16, 89.6, 90.1, 0, 0.28, 'lampw', 1)
  for (const k of [0.13, 0.895]) h.rect(f0, k * L - 2.9, k * L - 1.7, 83.7, 86.2, 0.02, 'brown', 1)
  for (const [R, t] of [
    [front, T],
    [bk, 101.8]
  ]) {
    R.forEach((a, i) => {
      if (R === front && i === 0) return
      const f = h.frame(a, R[(i + 1) % 4])
      h.wall(
        f,
        80,
        t,
        i === 0 ? 'green' : 'mill',
        R === bk && i === 2 ? cols(7, 4, 5.5, 1.1) : [],
        R === bk && i === 2 ? [{ y: 92, h: 7, st: { ...SL, p: ['pb2', 'pb3'] } }] : []
      )
    })
    h.poly(R, t, 'roof')
    h.edge(R, t + 0.06, 'cap', 0.4, 0.2, 0.12)
  }
  h.cyl(...P(8, -15), 0.45, 0.45, 101.8, 103.8, 'silo2', 10)
})
// ---------------------------------------------------------------- 7. Alexandria and Stockmann
const AX = [
  [185.8, 58.3],
  [193.3, 106.4],
  [217.3, 102.9],
  [209.9, 54.9]
]
const alex = icon('alexandria', 87, 116, [AX], (h) => {
  const T = 110.2,
    ST = {
      nx: 2,
      vy: [0.22],
      vx: [],
      p: ['pb0', 'pb1', 'pb2', 'pb3'],
      f: 'fdark',
      b: 0.1,
      d: 0.22,
      lit: 0.35,
      jamb: 'gst'
    },
    R = rowsOf([94.7, 97.95, 101.2, 104.4, 107.3], 2.15, ST)
  AX.forEach((a, i) => {
    const f = h.frame(a, AX[(i + 1) % 4]),
      st = i === 0 || i === 3,
      c =
        i === 0 ? cols(19, 7.2, 2.16, 1.12) : i === 3 ? cols(13, 1.5, 1.72, 0.98) : cols(Math.floor(f.L / 3), 2, 3, 1.2)
    h.wall(f, 93.9, T, 'gst', c, R)
    if (st) {
      const n = Math.round(f.L / 4.4),
        w = f.L / n
      h.wall(f, 86.5, 92.95, 'gbr', cols(n, w / 2, w, w - 0.42), [
        { y: 89.75, h: 2.95, st: { ...SHOP, jamb: 'gbr', nx: 2, vy: [0.78], lit: 1 } }
      ])
      for (let k = 0; k < n; k++) {
        const q = h.rnd(),
          a = k * w + 0.4 + q * (w - 2.2)
        if (q > 0.8)
          h.rect(
            f,
            a,
            a + 0.7 + q * 0.5,
            90.05,
            91.5,
            -0.19,
            ['mag', 'post', 'fwhite', 'yel', 'silo'][Math.floor(h.rnd() * 5)],
            1
          )
        if (q < 0.5) h.rect(f, k * w + 0.35, (k + 1) * w - 0.35, 92.1, 92.6, -0.19, q < 0.25 ? 'post' : 'fwhite', 1)
      }
      h.bar(f, 0, f.L, 92.95, 93.9, 0, 0.3, 'gbd', 1)
      h.bar(f, 0, f.L, 93.84, 93.94, 0, 0.8, 'cap', 1)
    } else h.rect(f, 0, f.L, 86.5, 93.9, 0, 'gst', 1)
    h.bar(f, 0, f.L, T - 0.2, T, 0, 0.14, 'gst', 1)
  })
  h.poly(AX, T, 'roof')
  const c0 = [(AX[0][0] + AX[2][0]) / 2, (AX[0][1] + AX[2][1]) / 2],
    In = AX.map(([x, z]) => {
      const l = Math.hypot(x - c0[0], z - c0[1]),
        k = (l - 1.1) / l
      return [c0[0] + (x - c0[0]) * k, c0[1] + (z - c0[1]) * k]
    })
  In.forEach((a, i) => {
    const f = h.frame(a, In[(i + 1) % 4]),
      n = Math.round(f.L / 1.75),
      w = f.L / n
    for (let k = 0; k < n; k++)
      h.rect(f, k * w, (k + 1) * w, T, 113.4, 0, h.rnd() < 0.55 ? 'blue0' : 'blue1', 1, h.rnd() < 0.4 ? 0.5 : 0)
    for (let k = 0; k <= n; k++) h.rect(f, k * w - 0.04, k * w + 0.04, T, 113.4, 0.04, 'fdark', 1)
  })
  h.poly(AX, 114.05, 'roof')
  AX.forEach((a, i) => {
    const f = h.frame(a, AX[(i + 1) % 4])
    h.bar(f, -0.1, f.L + 0.1, 113.4, 114.1, -1.6, 0.1, 'cap', 1)
  })
  h.cyl(186.9, 59.3, 0.09, 0.05, 110, 125, 'whitem', 6)
  h.cyl(188, 66, 0.09, 0.05, 110, 122, 'whitem', 6)
})
// ---------------------------------------------------------------- the stone plaster house of 1899 at Hämeenkatu and Rautatienkatu, opposite the station (part of the Stockmann mesh)
const KW = [
  [446.78, -10.81],
  [478.64, -15.59],
  [480.0, -17.5],
  [472.9, -66.6],
  [458, -64.4],
  [463, -29.5],
  [444.4, -26.8]
]
const KPW = {
    nx: 2,
    vy: [0.64],
    p: ['pb1', 'pb2', 'pb2', 'pb3'],
    f: 'fmar',
    b: 0.1,
    d: 0.2,
    sill: 'kpt',
    lit: 0.3,
    jamb: 'kpt'
  },
  KPS = { ...SHOP, nx: 2, vy: [0.7], jamb: 'kps', f: 'fmar', b: 0.08, d: 0.22 }
const kulma = (h) => {
  const Y = { a: 93.05, b: 96.95, c: 97.85, d: 102.25, e: 105.5, t: 106.7 },
    S = h.frame(KW[0], KW[1]),
    C = h.frame(KW[1], KW[2]),
    E = h.frame(KW[2], KW[3]),
    lod = h.lod
  // bays: [middle, 1 = one window, 3 = three]; pavilions: [from, to, gable]
  const side = (f, bays, pav, shops) => {
    const c3 = (w, d, m = w) =>
      bays.flatMap(([c, n]) =>
        n < 3
          ? [[c, w === 0.62 ? 1.2 : 1.1]]
          : [
              [c - d, w],
              [c, m],
              [c + d, w]
            ]
      )
    h.wall(f, 87.5, Y.a, 'kps', shops, [{ y: 90.75, h: 1.95, st: KPS }])
    h.bar(f, 0, f.L, 92.95, 93.12, 0, 0.7, 'cap', 1)
    h.bar(f, 0, f.L, 92.72, 92.95, 0, 0.12, 'black', 1)
    h.wall(f, Y.a, Y.b, 'kpb', c3(0.72, 1.2), [{ y: 94.15, h: 2.15, arch: 0.35, st: KPW }])
    h.bar(f, 0, f.L, Y.b, Y.c - 0.2, 0, 0.1, 'kpt', 1)
    h.bar(f, 0, f.L, Y.c - 0.2, Y.c, 0, 0.38, 'kpt', 1)
    h.bar(f, 0, f.L, 93.95, 94.13, 0, 0.1, 'kpt', 1)
    h.wall(f, Y.c, Y.d, 'kpl', c3(0.62, 1.32, 1.15), [{ y: 98.85, h: 2.15, st: KPW }])
    h.bar(f, 0, f.L, Y.d, Y.d + 0.42, 0, 0.12, 'kpt', 1)
    h.bar(f, 0, f.L, Y.d + 0.34, Y.d + 0.48, 0, 0.24, 'kpt', 1)
    h.wall(f, Y.d, Y.e, 'kpl', c3(0.72, 1.15), [{ y: 102.85, h: 2.05, arch: 1, hood: 1, hm: 'kpt', st: KPW }])
    h.bar(f, 0, f.L, Y.e - 0.12, Y.e + 0.1, 0, 0.2, 'kpt', 1)
    h.bar(f, 0, f.L, Y.e + 0.1, Y.e + 0.24, 0, 0.42, 'kpt', 1)
    h.wall(
      f,
      Y.e,
      Y.t,
      'kpl',
      bays.map(([c]) => [c, 0.85]),
      [{ y: 105.95, h: 0.45, st: { ...KPW, vy: [], nx: 1, sill: 0 } }]
    )
    h.bar(f, -0.1, f.L + 0.1, Y.t - 0.12, Y.t + 0.06, -0.3, 0.35, 'cap', 1)
    for (const [c, n] of bays) {
      // frames of the main storey
      if (n < 3) {
        for (const e of [-1, 1]) h.bar(f, c + e * 0.72 - 0.11, c + e * 0.72 + 0.11, 98.3, 101.1, 0, 0.07, 'kpt', 1)
        h.bar(f, c - 0.95, c + 0.95, 101.1, 101.36, 0, 0.14, 'kpt', 1)
        h.bar(f, c - 1.05, c + 1.05, 101.36, 101.5, 0, 0.3, 'kpt', 1)
      } else {
        for (const e of [-1, 1]) {
          h.bar(f, c + e * 0.8 - 0.15, c + e * 0.8 + 0.15, 98.6, 101.1, 0, 0.22, 'kpt', 1)
          h.bar(f, c + e * 1.82 - 0.13, c + e * 1.82 + 0.13, 98.6, 101.1, 0, 0.12, 'kpt', 1)
        }
        h.bar(f, c - 2.05, c + 2.05, 101.1, 101.42, 0, 0.26, 'kpt', 1)
        h.ped(f, c, 2.5, 101.55, 0.55, 0.32, 'kpt', 0.12)
        h.bar(f, c - 1.95, c + 1.95, 98.3, 98.6, 0, 0.26, 'kpt', 1)
      }
    }
    for (const [a, b, g] of pav) {
      for (const s of [a, b]) {
        h.bar(f, s - 0.42, s + 0.42, Y.a, Y.b, 0, 0.14, 'kpb', 1)
        h.bar(f, s - 0.36, s + 0.36, Y.c, Y.e, 0, 0.14, 'kpl', 1)
        for (const [p, q] of [
          [Y.d - 0.4, Y.d],
          [Y.c, Y.c + 0.45],
          [Y.e - 0.4, Y.e - 0.1]
        ])
          h.bar(f, s - 0.45, s + 0.45, p, q, 0, 0.2, 'kpt', 1)
      }
      if (g) {
        h.ped(f, (a + b) / 2, b - a + 1.2, Y.e + 0.3, 1.75, 0.5, 'kpt', 0.24)
        const m = (a + b) / 2,
          w = (b - a) / 2 + 0.6,
          R = [f.p(m, 0, 0.5), f.p(m, 0, -5.4)].map((p) => [p[0], p[2]])
        for (const e of [-1, 1]) {
          const u = f.p(m + e * w, 0, 0.5),
            v = f.p(m + e * w, 0, -1)
          h.slope([[u[0], u[2]], R[0], R[1], [v[0], v[2]]], [Y.e + 0.55, Y.e + 2.3, Y.e + 2.3, Y.e + 0.95], 'roof')
        }
      }
    }
    if (!lod) {
      for (let y = Y.a + 0.45; y < Y.b - 0.2; y += 0.44) {
        let s = 0
        for (const [c, w] of y > 94 && y < 96.4 ? c3(0.72, 1.2) : []) {
          h.rect(f, s, c - w / 2 - 0.02, y, y + 0.045, 0.006, 'kpd', 1)
          s = c + w / 2 + 0.02
        }
        h.rect(f, s, f.L, y, y + 0.045, 0.006, 'kpd', 1)
      }
      for (let s = 0.2; s < f.L - 0.2; s += 0.55) h.bar(f, s, s + 0.26, Y.c - 0.42, Y.c - 0.2, 0.1, 0.3, 'kpt', 1)
    } // squared stone, dentils
    for (const s of pav.flatMap(([a, b]) => [a - 0.55, b + 0.55]))
      if (s > 0.4 && s < f.L - 0.4) h.bar(f, s - 0.06, s + 0.06, Y.a, Y.e, 0.02, 0.15, 'cap', 1)
  }
  side(
    S,
    [
      [2.4, 3],
      [5.6, 1],
      [8.1, 1],
      [10.6, 1],
      [13.6, 1],
      [16.6, 3],
      [19.6, 1],
      [22.4, 1],
      [24.8, 1],
      [27.0, 1],
      [29.6, 3]
    ],
    [
      [12.2, 21.0, 1],
      [27.95, 31.9]
    ],
    cols(8, 2.2, 3.98, 2.9)
  )
  side(
    E,
    [
      [2.7, 3],
      [6.6, 1],
      [9.9, 1],
      [13.2, 1],
      [18.6, 3],
      [23.6, 1],
      [26.6, 1],
      [29.6, 1],
      [32.6, 1],
      [37.4, 3],
      [42.0, 1],
      [44.9, 1],
      [47.8, 1]
    ],
    [
      [0.3, 4.9],
      [16, 21.2, 1],
      [34.8, 40, 1]
    ],
    cols(12, 2.4, 4.07, 2.9)
  )
  // the cut corner: door, round window, balcony with balusters
  {
    const m = C.L / 2
    h.wall(C, 87.5, Y.a, 'kps', [[m, 1.7]], [{ y: 90.05, h: 2.6, st: { ...KPS, vy: [0.8] } }])
    h.bar(C, -0.1, C.L + 0.1, 92.95, 93.12, 0, 0.7, 'cap', 1)
    h.wall(C, Y.a, Y.b, 'kpb', [[m, 1.35]], [{ y: 94.55, h: 1.85, arch: 0.4, st: KPW }])
    h.wall(C, Y.b, Y.d, 'kpl', [[m, 1.25]], [{ y: 98.05, h: 2.85, st: { ...KPW, sill: 0 } }])
    h.wall(C, Y.d, Y.t, 'kpl', [[m, 1.1]], [{ y: 102.85, h: 2.05, arch: 1, hood: 1, hm: 'kpt', st: KPW }])
    h.bar(C, m - 1.0, m + 1.0, 101.05, 101.4, 0, 0.16, 'kpt', 1)
    h.bar(C, m - 1.1, m + 1.1, 101.4, 101.55, 0, 0.32, 'kpt', 1)
    h.bar(C, 0, C.L, Y.d, Y.d + 0.48, 0, 0.2, 'kpt', 1)
    h.bar(C, 0, C.L, Y.e - 0.12, Y.e + 0.24, 0, 0.4, 'kpt', 1)
    h.bar(C, -0.1, C.L + 0.1, Y.t - 0.12, Y.t + 0.06, -0.3, 0.35, 'cap', 1)
    h.bar(C, 0.05, C.L - 0.05, 96.9, 97.35, 0, 0.6, 'whitem', 0.8)
    h.bar(C, -0.25, C.L + 0.25, 97.35, 97.8, 0, 1.0, 'whitem', 0.9)
    h.bar(C, -0.42, C.L + 0.42, 97.8, 97.98, 0, 1.2, 'whitem', 1)
    h.bar(C, -0.42, C.L + 0.42, 98.82, 98.96, 0.98, 1.2, 'whitem', 1)
    for (const s of [-0.42, C.L + 0.2]) {
      h.bar(C, s, s + 0.22, 97.98, 98.82, 0.98, 1.2, 'whitem', 1)
      h.bar(C, s, s + 0.2, 98.82, 98.96, 0, 0.98, 'whitem', 1)
      if (!lod)
        for (let o = 0.15; o < 0.9; o += 0.24) h.bar(C, s + 0.05, s + 0.16, 97.98, 98.82, o, o + 0.11, 'whitem', 0.9)
    }
    for (let s = -0.08; s < C.L + 0.15; s += lod ? 0.44 : 0.22)
      h.bar(C, s, s + 0.11, 97.98, 98.82, 1.04, 1.15, 'whitem', 0.9)
  }
  // tin roof around the corner, ridge, courtyard side
  const A = [447.9, -18.6],
    P = [471.6, -22.2],
    D = [465.5, -65.5],
    r = Y.t + 3.0,
    e = Y.t - 0.02,
    ct = Y.t - 0.9
  h.slope([KW[0], KW[1], P, A], [e, e, r, r])
  h.slope([KW[1], KW[2], P], [e, e, r])
  h.slope([KW[2], KW[3], D, P], [e, e, r, r])
  h.slope([KW[5], KW[6], A, P], [ct, ct, r, r])
  h.slope([KW[4], KW[5], P, D], [ct, ct, r, r])
  for (const [a, b] of [
    [4, 5],
    [5, 6]
  ])
    h.rect(h.frame(KW[a], KW[b]), 0, h.frame(KW[a], KW[b]).L, 88, ct, 0, 'kpl', 1)
  {
    const f = h.frame(KW[3], KW[4])
    h.rect(f, 0, f.L, 88, ct, 0, 'kpl', 1)
    h.ped(f, f.L / 2, f.L, ct, r - ct, 0.05, 'kpl', 0.05)
  }
  {
    const f = h.frame(KW[6], KW[0])
    h.rect(f, 0, f.L, 88, ct, 0, 'kpl', 1)
  }
  h.cyl(479, -17, 0.07, 0.04, Y.t, 116, 'whitem', 6)
  for (const [x, z] of [
    [455, -20.6],
    [463.5, -21.8],
    [470, -33],
    [468.4, -45],
    [466.8, -57]
  ])
    h.box(
      [
        [x - 0.5, z + 0.7],
        [x + 0.5, z + 0.7],
        [x + 0.5, z - 0.7],
        [x - 0.5, z - 0.7]
      ],
      r - 0.9,
      r + 0.8,
      'fren',
      'cap'
    )
}
const K1 = [
    [404.6, -40],
    [409.8, -5.4],
    [446.8, -10.8],
    [442.4, -40.5]
  ],
  K2 = [
    [360.3, -12.1],
    [362.3, 1.4],
    [397.9, -3.9],
    [395.9, -17.5]
  ]
const stock = icon(
  'stockmann',
  88,
  119,
  [
    K1,
    KW,
    [
      [360.3, -12.1],
      [362.3, 1.4],
      [397.9, -3.9],
      [395.9, -17.5]
    ]
  ],
  (h) => {
    kulma(h)
    stock2.make(h)
    const T = 117.2
    K1.forEach((a, i) => {
      const f = h.frame(a, K1[(i + 1) % 4])
      h.rect(f, 0, f.L, 95.6, T, -0.45, 'ribd', 1)
      if (i === 3) return h.rect(f, 0, f.L, 88, 95.6, 0, 'ribd', 1)
      const n = Math.round(f.L / 2.35),
        w = f.L / n
      for (let k = 0; k < n; k++) {
        const s = k * w
        h.bar(f, s + 0.42, s + w - 0.1, 95.6, T - 2.9, -0.45, 0, 'rib', 1)
        h.bar(f, s + 0.95, s + w - 0.62, 95.6, T - 2.9, -0.45, 0.4, 'rib', 1)
        if (!h.lod)
          for (let y = 98.6; y < 113; y += 3.1) {
            h.rect(f, s + 0.42, s + w - 0.1, y, y + 0.05, 0.02, 'ribd', 1)
            if ((k * 7 + Math.round(y)) % 3) h.rect(f, s - 0.1, s + 0.42, y + 0.4, y + 2.4, -0.4, 'pb3', 1, 0.2)
          }
      }
      h.bar(f, 0, f.L, T - 2.9, T, -0.45, 0.12, 'ribd', 1)
      const m = Math.round(f.L / 4.7),
        q = f.L / m
      h.wall(f, 88, 94.4, 'ribd', cols(m, q / 2, q, q - 0.5), [
        { y: 90.2, h: 3.9, st: { ...SHOP, nx: 2, vy: [], jamb: 'ribd' } }
      ])
      h.bar(f, 0, f.L, 94.4, 95.6, -0.4, i === 1 ? 1.7 : 0.3, 'ribd', 1)
    })
    h.poly(K1, T, 'roof')
    h.edge(K1, T + 0.05, 'cap', 0.4, 0.2, 0.1)
  }
)
const stock2 = icon('hameenkatu6', 88, 117, [K2], (h) => {
  const T = 113.4
  K2.forEach((a, i) => {
    const f = h.frame(a, K2[(i + 1) % 4])
    if (i === 1) {
      h.rect(f, 0, f.L, 94.5, T, -0.4, 'ribd', 1)
      for (let y = 95.2; y < T - 1; y += 2.62) {
        h.rect(f, 0.5, f.L - 0.5, y, y + 1.15, -0.3, 'pb3', 1, 0.25)
        const n = Math.round((f.L - 1) / 0.62),
          w = (f.L - 1) / n
        for (let k = 0; k < n; k++)
          h.bar(f, 0.5 + k * w, 0.5 + k * w + w * 0.72, y + 0.95, y + 2.5, -0.35, 0.02 + 0.09 * (k % 2), 'gold', 1)
      }
      h.bar(f, 0, 0.5, 94.5, T, -0.4, 0.2, 'panel', 1)
      h.bar(f, f.L - 0.5, f.L, 94.5, T, -0.4, 0.2, 'panel', 1)
      h.bar(f, 0, f.L, T - 0.7, T, -0.4, 0.2, 'panel', 1)
      h.bar(f, 0, f.L, 93.9, 94.5, -0.4, 0.3, 'cap', 1)
      h.wall(f, 88, 93.9, 'gsd', cols(8, 2.25, 4.5, 4), [
        { y: 90, h: 3.6, st: { ...SHOP, nx: 2, vy: [], jamb: 'gsd' } }
      ])
    } else h.rect(f, 0, f.L, 88, T, 0, 'panel', 1)
  })
  h.poly(K2, T, 'roof')
  h.edge(K2, T, 'panel', 0.4, 0.2, 0.05)
})
// ---------------------------------------------------------------- 5. railway station: light shop windows, posters, the sign on the tower (the hall itself is a model of landmarks.js)
// ---------------------------------------------------------------- Luminary at Itsenäisyydenkatu 3 (2018): white slabs with tall dark strips of windows and glazed balconies, black foot, 22 storeys (part of the station mesh: no draw call of its own)
const LB = [
    [737.8, -86.7],
    [741.7, -60.2],
    [800.3, -61.8],
    [799.8, -76.1],
    [755.5, -74.9],
    [751.5, -97.9]
  ],
  LT = [
    [727.0, -120.6],
    [727.9, -88.5],
    [739.4, -88.8],
    [739.3, -93.0],
    [747.0, -93.2],
    [751.5, -97.9],
    [747.4, -121.2]
  ],
  LP = [
    [728.0, -88.5],
    [728.4, -73.5],
    [737.0, -73.8],
    [738, -88.5]
  ]
const LFP = [
  [726.7, -121.3],
  [727.6, -86.5],
  [728.1, -73.2],
  [737.4, -73.4],
  [737.6, -86.2],
  [741.4, -59.9],
  [800.25, -61.5],
  [799.75, -76.4],
  [755.9, -75.2],
  [753.8, -86.8],
  [747.8, -121.5]
]
const lumi = (h) => {
  const G0 = 101.75,
    FH = 2.84,
    GL = ['pb1', 'pw2', 'pb2', 'pb0', 'pb1', 'pb3'],
    pick = () => GL[Math.floor(h.rnd() * 5.99)],
    lit = () => (h.rnd() < 0.3 ? 0.25 + 0.6 * h.rnd() : 0),
    sub = (f, a, b) => {
      const p = f.p(a, 0),
        q = f.p(b, 0)
      return h.frame([p[0], p[2]], [q[0], q[2]])
    }
  // a slab: tall strips, storey by storey a window or a glazed balcony; y0 = foot, m = colour of the wall
  const face = (a, b, y0, T, m = 'lumw', pit = 3.9) => {
    const f = h.frame(a, b),
      k = Math.max(1, Math.round(f.L / pit)),
      w = f.L / k,
      n = Math.floor((T - y0 - 0.45) / FH + 0.01),
      Y = y0 + 0.2,
      C = Array.from({ length: k }, (_, i) => [(i + 0.5) * w, w * (i % 3 === 1 ? 0.76 : 0.52)])
    h.wall(f, y0, T, m, C, [
      { y: Y, h: n * FH, st: { p: ['lumd'], nx: 1, ny: 1, f: 'lumb', b: 0.05, d: 0.3, lit: 0, jamb: m } }
    ])
    C.forEach(([c, v], i) => {
      const x0 = c - v / 2 + 0.07,
        x1 = c + v / 2 - 0.07
      for (let j = 0; j < n; j++) {
        const y = Y + j * FH
        if (i % 3 === 1) {
          h.rect(f, x0, x1, y + 0.2, y + FH - 0.06, -0.25, pick(), 1, lit())
          if (!h.lod) {
            for (let q = 1; q < 5; q++)
              h.rect(
                f,
                x0 + ((x1 - x0) * q) / 5 - 0.012,
                x0 + ((x1 - x0) * q) / 5 + 0.012,
                y + 1.2,
                y + FH - 0.06,
                -0.235,
                'steel',
                0.8
              )
            const q = h.rnd()
            if (q < 0.4)
              h.rect(
                f,
                x0 + (x1 - x0) * 0.2 * Math.floor(q * 10),
                x0 + (x1 - x0) * 0.2 * (Math.floor(q * 10) + 1 + Math.floor(h.rnd() * 1.9)),
                y + 1.3,
                y + FH - 0.1,
                -0.24,
                'pale',
                0.34
              )
          }
          h.rect(f, x0, x1, y + 0.2, y + 1.2, -0.06, 'lumg', 1)
          h.rect(f, x0, x1, y - 0.04, y + 0.2, -0.05, 'whitem', 0.9)
        } else {
          h.rect(f, x0, x1, y + 0.72, y + FH - 0.2, -0.24, pick(), 1, lit())
          if (!h.lod) {
            const q = h.rnd(),
              xm = x0 + (x1 - x0) * 0.34
            if (q < 0.42)
              h.rect(
                f,
                q < 0.2 ? xm : x0,
                q < 0.32 ? x1 : xm,
                y + 0.72 + (q < 0.3 ? h.rnd() * 1.4 : 0),
                y + FH - 0.2,
                -0.232,
                q < 0.12 ? 'fwhite' : 'pale',
                0.26 + 0.22 * h.rnd()
              )
          }
          if (!h.lod)
            h.rect(
              f,
              x0 + (x1 - x0) * 0.34 - 0.035,
              x0 + (x1 - x0) * 0.34 + 0.035,
              y + 0.72,
              y + FH - 0.2,
              -0.22,
              'lumb',
              1
            )
        }
      }
    })
    if (!h.lod && m === 'lumw')
      for (let j = 1; j < n; j += 1) {
        let s = 0
        for (const [c, v] of [...C, [f.L + 1, 2]]) {
          h.rect(f, s, c - v / 2, Y + j * FH, Y + j * FH + 0.03, 0.006, 'fwhite', 0.45)
          s = c + v / 2
        }
      } // joints of the elements
    if (T > G0 + 1) {
      h.bar(f, 0, f.L, T - 0.06, T + 0.1, -0.35, 0.06, 'whitem', 1)
      h.rect(f, 0, f.L, T + 0.85, T + 0.92, -0.25, 'steel', 1)
      if (!h.lod) for (let s = 0.3; s < f.L; s += 2.4) h.rect(f, s, s + 0.05, T, T + 0.9, -0.25, 'steel', 1)
    }
  }
  // black foot with shop windows; g0, g1 = the pavement at its two ends
  const foot_ = (a, b, g0, g1, top = G0, y1 = 100.05) => {
    const f = h.frame(a, b),
      n = Math.max(1, Math.round(f.L / 4.6)),
      w = f.L / n
    for (let i = 0; i < n; i++) {
      const q = sub(f, i * w, (i + 1) * w),
        g = g0 + ((g1 - g0) * (i + 0.5)) / n + 0.32,
        H = y1 - g,
        dr = H > 2 && i % 4 === (n > 2 ? 1 : 0)
      h.wall(
        q,
        92.5,
        top,
        'lumb',
        H > 1.1 ? [[w / 2, w - 0.42]] : [],
        H > 1.1
          ? [
              {
                y: g - (dr ? 0.3 : 0),
                h: H + (dr ? 0.3 : 0),
                st: { ...SHOP, nx: dr ? 1 : 3, vy: H > 3 ? [0.74] : [], jamb: 'lumb' }
              }
            ]
          : []
      )
      if (dr) {
        const c = w / 2,
          z = -0.2,
          d0 = g - 0.3
        for (const [x, b, m] of [
          [-1.0, 0.09, 'fdark'],
          [0, 0.08, 'fdark'],
          [1.0, 0.09, 'fdark'],
          [-0.14, 0.03, 'steel'],
          [0.14, 0.03, 'steel']
        ])
          h.bar(
            q,
            c + x - b / 2,
            c + x + b / 2,
            d0 + (m === 'steel' ? 0.75 : 0),
            d0 + (m === 'steel' ? 1.55 : 2.3),
            z,
            z + 0.07,
            m,
            1
          )
        h.bar(q, c - 1.05, c + 1.05, d0 + 2.24, d0 + 2.36, z, z + 0.08, 'fdark', 1)
        h.bar(q, c - 1.05, c + 1.05, d0, d0 + 0.2, z, z + 0.05, 'fdark', 1)
        h.bar(q, c - 1.35, c + 1.35, d0 + 2.62, d0 + 2.7, 0, 0.9, 'lumb', 1)
        h.rect(q, c - 0.8, c + 0.8, d0 + 2.4, d0 + 2.56, z + 0.02, 'fwhite', 1, 0.6)
      }
    }
  }
  foot_(LB[0], LB[1], 95.6, 95.5)
  foot_(LB[1], LB[2], 95.6, 99.1)
  face(LB[0], LB[1], G0, 116.2)
  face(LB[1], LB[2], G0, 116.2)
  const G1 = 103.65
  for (const i of [3, 4]) {
    face(LB[i], LB[i + 1], G1, 116.2)
    foot_(LB[i], LB[i + 1], 100.4, 100.4, G1, 102.45)
  }
  {
    const f = h.frame(LB[2], LB[3])
    h.rect(f, 0, f.L, 94, 116.2, 0, 'lumw', 1)
  }
  h.poly([...LB, [738, -97.5]], 116.2, 'roof')
  {
    const R = [
      [744.4, -84.5],
      [747.6, -64.4],
      [797, -65.7],
      [796.7, -73],
      [753.6, -71.8],
      [751.2, -84.6]
    ]
    R.forEach((a, i) => {
      const f = h.frame(a, R[(i + 1) % 6]),
        n = Math.max(1, Math.round(f.L / 3.6)),
        w = f.L / n
      h.wall(f, 116.2, 119.4, 'lumb', cols(n, w / 2, w, w - 0.8), [
        {
          y: 116.6,
          h: 2.2,
          st: { nx: 2, vy: [], p: ['pb1', 'pb2', 'pw2'], f: 'fdark', b: 0.07, d: 0.12, lit: 0.4, jamb: 'lumb' }
        }
      ])
    })
    h.poly(R, 119.4, 'roof')
    h.edge(R, 119.45, 'whitem', 0.4, 0.2, 0.25)
  }
  // the tower with its black core
  const T = 164.6
  foot_(LT[0], [728.0, -86.5], 97.8, 95.7)
  foot_([728.0, -86.5], [738.0, -86.6], 95.6, 95.6, G0, 98)
  h.poly(
    [
      [727.9, -89],
      [728.0, -86.5],
      [738.0, -86.6],
      [738.0, -89]
    ],
    G0,
    'roof'
  )
  face(LT[0], LT[1], G0, T)
  face(LT[1], LT[2], G0, T)
  face(LT[2], LT[3], 116.2, T + 1.2, 'lumb')
  face(LT[3], LT[4], 116.2, T + 1.2, 'lumb')
  face(LT[4], LT[5], 116.2, T + 1.2, 'lumb')
  for (const i of [5, 6]) {
    face(LT[i], LT[(i + 1) % 7], G1, T)
    foot_(LT[i], LT[(i + 1) % 7], 100.4, i === 6 ? 98.5 : 100.4, G1, i === 6 ? 101.1 : 102.45)
  }
  h.poly(LT, T, 'roof')
  {
    const K = [
      [739.6, -110],
      [739.3, -93.05],
      [747, -93.25],
      [751.3, -98],
      [749.4, -110]
    ]
    h.box(K, T, T + 1.2, 'lumb', 'roof')
  }
  // the low glass house of the restaurant at the crossing
  foot_(LP[0], LP[1], 95.6, 95.45, 99.5, 98.5)
  foot_(LP[1], LP[2], 95.45, 95.45, 99.5, 98.5)
  {
    const f = h.frame(LP[2], LP[3])
    h.rect(f, 0, f.L, 93, 99.5, 0, 'lumb', 1)
  }
  h.poly(LP, 99.5, 'roof')
  h.edge(LP, 99.55, 'whitem', 0.5, 0.22, 0.35)
}
const station = icon(
  'asema',
  91.59,
  137,
  LUMINARY ? [LFP] : [],
  (h) => {
    if (LUMINARY) lumi(h)
    {
      const E_ = h.frame([572.7, 56.2], [570.46, -70]),
        e = (s) => {
          const q = E_.p(s, 0, 0.14)
          return [q[0], q[2]]
        }
      for (const [a0, b0] of [
        [0.4, 30],
        [86, 125.8]
      ]) {
        const f = h.frame(e(a0), e(b0)),
          a = 0,
          b = f.L
        h.wall(f, 91.6, 98.75, 'pale', cols(Math.floor((b - a) / 3.2), a + 1.8, 3.2, 1.3), [
          { y: 96.75, h: 1.35, st: { nx: 2, p: ['pb1', 'pb2'], f: 'fdark', b: 0.07, d: 0.05, jamb: 'pale' } }
        ])
        h.bar(f, a, b, 98.75, 98.92, 0, 1.6, 'cap', 1)
      }
    }
    const f = h.frame([547.39, -15], [548.11, 26.21]),
      y0 = 91.59
    for (let i = 0; i < 13; i++) {
      const s = 1.6 + 2.923 * (i + 0.5),
        a = s - 1.2
      if (i < 8)
        for (let k = 0; k < 4; k++)
          h.rect(
            f,
            a + k * 0.6 + 0.05,
            a + k * 0.6 + (k % 2 ? 0.3 : 0.46),
            y0 + 0.55,
            y0 + 2.75,
            -0.62,
            k % 2 ? 'pw1' : 'pw0',
            1,
            0.75
          )
      else {
        h.rect(f, a, a + 2.4, y0 + 0.4, y0 + 3.0, -0.64, 'pw1', 1, 0.7)
        h.rect(f, a + 0.45, a + 1.95, y0 + 0.7, y0 + 2.8, -0.6, ['mag', 'silo', 'pb3', 'post', 'fwhite'][i - 8], 1)
        h.rect(f, a + 0.75, a + 1.65, y0 + 1.5, y0 + 2.2, -0.58, ['fwhite', 'yel', 'silo', 'fwhite', 'silo'][i - 8], 1)
      }
    }
    for (const [a, b, y, t, m] of [
      [-12.3, -9.7, 24.4, 27.2, 'yel'],
      [-12.3, -9.5, 31.2, 32.7, 'post']
    ])
      h.bar(f, a, b, y0 + y, y0 + t, -21.3, -21.05, m, 1)
    h.bar(f, -12.3, -9.5, y0 + 32.75, y0 + 33.9, -21.3, -21.05, 'green', 1)
  },
  LUMINARY
    ? { min: [540, 91, -122], max: [801, 167, 57], origin: [672, 91.59, -34], radius: 145 }
    : { min: [540, 91, -72], max: [577, 137, 58], origin: [558, 91.59, -7], radius: 70 }
)
// ---------------------------------------------------------------- shop row at Kalevanrinne: K-Market in front, green tin edge, brick parts (stands around the plain house of the map)
const KA = [
  [1985.7, 190.7],
  [1881.1, 155.1],
  [1877.9, 164.3],
  [1982.4, 199.9]
]
const kaleva = icon('kalevanrinne', 108, 116, [KA], (h) => {
  const f = h.frame(KA[0], KA[1]),
    L = f.L,
    g0 = 107.6,
    s0 = L - 23.4,
    rim = (F, a, b, o, y = 112.7) => {
      h.quad(
        [F.p(a, y, o + 0.55), F.p(b, y, o + 0.55), F.p(b, y + 1.25, o), F.p(a, y + 1.25, o)],
        [F.n[0] * 0.9, 0.42, F.n[2] * 0.9],
        [
          [a, 0],
          [b, 0],
          [b, 1.35],
          [a, 1.35]
        ],
        'gtin',
        1
      )
      h.bar(F, a, b, y - 0.12, y, o - 0.2, o + 0.6, 'gtin', 0.8)
      h.bar(F, a, b, y + 1.22, y + 1.32, o - 0.4, o + 0.05, 'whitem', 1)
      h.quad(
        [F.p(a, y, o), F.p(a, y, o + 0.55), F.p(a, y + 1.25, o), F.p(a, y + 1.25, o)],
        [-F.d[0], 0, -F.d[1]],
        [
          [0, 0],
          [0.5, 0],
          [0, 1],
          [0, 1]
        ],
        'gtin',
        1
      )
      h.quad(
        [F.p(b, y, o + 0.55), F.p(b, y, o), F.p(b, y + 1.25, o), F.p(b, y + 1.25, o)],
        [F.d[0], 0, F.d[1]],
        [
          [0, 0],
          [0.5, 0],
          [0, 1],
          [0, 1]
        ],
        'gtin',
        1
      )
    }
  h.poly(KA, 113.95, 'roof')
  for (const i of [1, 2, 3]) {
    const q = h.frame(KA[i], KA[(i + 1) % 4])
    h.rect(q, 0, q.L, g0, 114, 0, 'fren', 1)
    if (i !== 2) rim(q, 0, q.L, 0)
  }
  // shops: glass between brick piers
  const n = 24,
    w = (s0 - 4) / n
  h.wall(f, g0, 112.7, 'fren', cols(n, w / 2, w, w - 0.5), [
    { y: 110.15, h: 2.1, skip: (i) => i % 6 === 5, st: { ...SHOP, nx: 2, vy: [], jamb: 'fren', lit: 0.8 } }
  ])
  rim(f, 0, s0, 0)
  // K-Market stands a step forward
  const K = [f.p(s0, 0, 2), f.p(L + 0.1, 0, 2), f.p(L + 0.1, 0, -3), f.p(s0, 0, -3)].map((p) => [p[0], p[2]]),
    G = h.frame(K[0], K[1]),
    S1 = h.frame(K[1], K[2]),
    S0 = h.frame(K[3], K[0]),
    y = 110.35,
    H = 1.95
  for (const q of [G, S1, S0]) {
    h.rect(q, 0, q.L, g0, 112.7, 0, 'brown', 1)
    rim(q, 0, q.L, 0)
  }
  h.poly(K, 114, 'roof')
  const post = (q, a, b, m) => {
    h.rect(q, a - 0.06, b + 0.06, y - 0.06, y + H + 0.06, 0.03, 'whitem', 1)
    h.rect(q, a, b, y, y + H, 0.05, m, 1)
  }
  let s = 0.5
  for (const [d, m] of [
    [2.1, 'ypo'],
    [2.1, 'black'],
    [2.3, 'ypo'],
    [2.6, 'black'],
    [2.4, 'ypo']
  ]) {
    post(G, s, s + d, m)
    s += d + 0.1
  }
  const dr = s + 0.5
  h.rect(G, dr - 0.2, dr + 2.0, 109.4, y + H + 0.1, 0.04, 'whitem', 1)
  h.rect(G, dr, dr + 1.8, 109.5, y + H, 0.08, 'grn', 1)
  for (const a of [0.12, 0.98]) h.rect(G, dr + a, dr + a + 0.7, 109.95, y + H - 0.12, 0.1, 'pb2', 1, 0.6)
  h.bar(G, dr - 0.3, dr + 2.1, 109.2, 109.5, 0, 1.1, 'conc', 1)
  s = dr + 2.4
  for (const [d, m] of [
    [2.0, 'black'],
    [2.2, 'ypo'],
    [2.0, 'black']
  ]) {
    post(G, s, s + d, m)
    s += d + 0.1
  }
  post(S1, 0.4, 2.4, 'ypo')
  post(S1, 2.5, 4.6, 'black')
  for (const a of [dr - 0.95, dr + 2.45]) h.bar(G, a, a + 0.55, 109.2, 110.5, 0.5, 1.0, 'grn', 1)
  h.kg = G
})
// ---------------------------------------------------------------- Pyynikintori 8: round corner and the narrow stair tower beside it, in front of the plain cut corner
const PY = [
    [-1034.6, 90.0],
    [-1040.0, 95.7],
    [-1050.2, 127.3]
  ],
  PYR = 1.35
const pyyni = icon(
  'pyynikintori8',
  104.2,
  134,
  [
    [
      [-1034.7, 89.9],
      [-1040.1, 95.7],
      [-1039.6, 95.5],
      [-1034.4, 90.2]
    ]
  ],
  (h) => {
    const a = PY[0],
      b = PY[1],
      c = Math.hypot(b[0] - a[0], b[1] - a[1]),
      r = ((c * c) / 4 + PYR * PYR) / (2 * PYR),
      f0 = h.frame(a, b),
      m = f0.p(c / 2, 0, PYR - r),
      hw = Math.asin(c / 2 / r),
      n = 7,
      at = (i) => {
        const t = -hw + (2 * hw * i) / n
        return [Math.sin(t) * f0.d[0] + Math.cos(t) * f0.n[0], Math.sin(t) * f0.d[1] + Math.cos(t) * f0.n[2]]
      },
      W = {
        nx: 2,
        vy: [0.35],
        p: ['pb0', 'pb1', 'pb2', 'pw1'],
        f: 'fwhite',
        b: 0.1,
        d: 0.14,
        sill: 'conc',
        lit: 0.35,
        jamb: 'kpy'
      }
    const ys = [0, 1, 2, 3, 4].map((k) => 110.9 + 0.85 + k * 3.42)
    for (let i = 0; i < n; i++) {
      const u = at(i),
        v = at(i + 1),
        p = [m[0] + u[0] * r, m[2] + u[1] * r],
        q = [m[0] + v[0] * r, m[2] + v[1] * r],
        f = Object.assign(h.frame(p, q), { n0: [u[0], 0, u[1]], n1: [v[0], 0, v[1]] }),
        win = i % 2 === 1
      h.wall(f, 110.9, 127.8, 'kpy', win ? [[f.L / 2, f.L - 0.08]] : [], win ? rowsOf(ys, 1.55, W) : [])
      h.wall(f, 103.8, 109.95, 'kpg', i < 6 ? [[f.L / 2, f.L - (i % 2 ? 0.12 : 0.3)]] : [], [
        { y: 106.7, h: 2.9, st: { ...SHOP, nx: 1, vy: [0.75], jamb: 'kpg' } }
      ])
      h.bar(f, 0, f.L, 109.95, 110.75, 0, 0.12, 'gbd', 1)
      h.bar(f, 0, f.L, 110.75, 110.9, 0, 0.3, 'cap', 1)
      h.bar(f, 0, f.L, 127.8, 128.05, -0.5, 0.55, 'brown', 1)
      h.poly(
        [a, p, q, b].filter((z, k) => !(k === 0 && i === 0) && !(k === 3 && i === n - 1)),
        128.0,
        'roof'
      )
    }
    // stair tower
    const g = h.frame(PY[1], PY[2]),
      A = -0.45,
      B = 2.65,
      Y = 133.6
    for (const [u, v] of [
      [A, A + 0.62],
      [B - 0.62, B]
    ])
      h.bar(g, u, v, 103.8, Y, -4.2, 1.15, 'kpy', 1)
    const t0 = g.p(A + 0.6, 0, 0.75),
      t1 = g.p(B - 0.6, 0, 0.75),
      t = h.frame([t0[0], t0[2]], [t1[0], t1[2]]),
      Z = { nx: 3, ny: 3, p: ['pw0', 'pw1', 'pw1', 'pw2'], f: 'fwhite', b: 0.08, d: 0.1, lit: 0.7, jamb: 'kpp' }
    h.wall(
      t,
      109.4,
      Y - 0.6,
      'kpp',
      [[t.L / 2, t.L - 0.06]],
      [
        ...[0, 1, 2, 3, 4].map((k) => ({ y: 111.6 + k * 3.5, h: 1.95, st: Z })),
        { y: 129.0, h: 3.4, st: { ...Z, ny: 5 } }
      ]
    )
    if (!h.lod)
      for (let k = 0; k < 6; k++)
        for (const e of [0.27, 0.5, 0.73])
          h.rect(
            t,
            t.L * e - 0.04,
            t.L * e + 0.04,
            113.6 + (k - 1) * 3.5 + 0.02,
            115.05 + (k - 1) * 3.5,
            0.03,
            'kpy',
            1
          )
    h.rect(t, 0, t.L, Y - 0.6, Y, 0, 'kpy', 1)
    h.rect(t, 0, t.L, 103.8, 109.4, 0, 'kpg', 1)
    h.rect(t, 0.3, t.L - 0.3, 106.1, 108.6, 0.03, 'fmar', 1)
    h.rect(t, 0.45, t.L - 0.45, 106.9, 108.4, 0.05, 'pb2', 1, 0.7)
    h.bar(g, A - 0.35, B + 0.35, Y, Y + 0.24, -4.4, 1.6, 'brown', 1)
  }
)
foot.keep = [0.4, -97.2, 3.2] // the old chimney of the power house stands in this footprint: landmarks.js leaves it in the world
export const ICONS = [station, millS, millN, frenckell, foot, tempo, tako, power, alex, stock, kaleva, pyyni]

// ---- signs: one picture with all texts, one draw call
const sg = []
const sign = (a, b, s, y, o, hgt, txt, st = {}) => sg.push({ a, b, s, y, o, h: hgt, txt, ...st })
sign(TA[2], TA[3], 9.2, 97.6, 0.22, 0.6, 'TEATTERI FRENCKELL', {
  font: '700 100px Georgia, "Times New Roman", serif',
  col: '#8d929c',
  em: 0.6
})
const SAN = '900 100px "Helvetica Neue", Arial, sans-serif',
  SER = '700 100px "Times New Roman", Georgia, serif'
sign([2, -366], [24, -366], 11, 115.6, 0, 2.5, 'Tampella', {
  font: '900 100px Georgia, "Times New Roman", serif',
  col: '#e4e3dc',
  em: 0.55
})
sign([28, 96.95], [26.75, 88.9], 4.2, 115.35, -0.42, 1.75, 'TEMPO', {
  font: '500 100px Futura, "Century Gothic", "Helvetica Neue", Arial, sans-serif',
  col: '#f2f1ec',
  em: 0.55
})
sign(KE[0], KE[1], 8.6, 99.75, 0.15, 0.95, 'KEHRÄSAARI', { font: '800 100px Georgia, serif', col: '#e6e4de', em: 0.55 })
sign(KE[1], KE[2], 22, 104.7, -3, 1.9, 'H. Liljeroos Oy', {
  font: 'italic 700 100px "Snell Roundhand", "Brush Script MT", Georgia, cursive',
  col: '#f1f1ee',
  em: 0.55
})
sign(TK[1], TK[2], 9.0, 100.95, -0.3, 1.75, 'Metsä', {
  font: '800 100px "Helvetica Neue", Arial, sans-serif',
  col: '#15191a',
  em: 0.75
})
sign(TK[1], TK[2], 4.1, 101.0, -0.3, 1.9, 'hirvi', {
  w: 200,
  hh: 150,
  em: 0.7,
  draw: (g, x, y) => {
    g.fillStyle = '#58b531'
    g.beginPath()
    g.moveTo(x + 100, y + 146)
    g.bezierCurveTo(x + 78, y + 90, x + 84, y + 70, x + 40, y + 62)
    g.lineTo(x + 6, y + 14)
    g.lineTo(x + 40, y + 34)
    g.lineTo(x + 44, y + 6)
    g.lineTo(x + 66, y + 40)
    g.lineTo(x + 100, y + 62)
    g.lineTo(x + 134, y + 40)
    g.lineTo(x + 156, y + 6)
    g.lineTo(x + 160, y + 34)
    g.lineTo(x + 194, y + 14)
    g.lineTo(x + 160, y + 62)
    g.bezierCurveTo(x + 116, y + 70, x + 122, y + 90, x + 100, y + 146)
    g.fill()
  }
})
sign(AX[3], AX[0], 11, 97.4, 0.22, 0.95, 'ALEXANDRIA', {
  font: '500 100px "Helvetica Neue", Arial, sans-serif',
  col: '#e9dcd6',
  em: 0.6
})
sign(AX[0], AX[1], 33, 97.4, 0.22, 0.95, 'ALEXANDRIA', {
  font: '500 100px "Helvetica Neue", Arial, sans-serif',
  col: '#e9dcd6',
  em: 0.6
})
sign(KW[2], KW[3], 2.75, 93.62, 0.16, 0.62, 'ALE PUPI', {
  font: '900 100px "Arial Black", Futura, Arial, sans-serif',
  col: '#e2b32a',
  em: 0.9
})
sign(K1[1], K1[2], 27, 95.0, 1.78, 1.05, 'STOCKMANN', { col: '#f1f0ea', em: 0.6 })
for (const [a, b, q] of [
  [AX[3], AX[0], 17.5],
  [AX[0], AX[1], 6.5]
])
  sign(a, b, q, 93.45, 0.36, 0.42, 'instrumentarium', {
    font: '700 100px Georgia, "Times New Roman", serif',
    col: '#e4e0d8',
    em: 0.9
  })
sign(AX[3], AX[0], 5, 93.45, 0.36, 0.4, 'PANORAMA', {
  font: '700 100px "Helvetica Neue", Arial, sans-serif',
  col: '#f1efe8',
  em: 0.7
})
sign(AX[0], AX[1], 13, 97.4, 0.22, 0.7, 'SILMÄLASIT', { font: '700 100px Georgia, serif', col: '#1d6b4d', em: 0.6 })
sign(K1[2], K1[3], 9, 115.75, 0.2, 1.6, 'STOCKMANN', { col: '#f1f0ea', em: 0.6 })
sign(K1[0], K1[1], 26, 115.75, 0.2, 1.6, 'STOCKMANN', { col: '#f1f0ea', em: 0.6 })
sign(K2[2], K2[3], 3.6, 105.9, 0.15, 0.8, 'STOCKMANN', { col: '#55544f', em: 0.3 })
sign(K2[2], K2[3], 3.6, 109.2, 0.15, 4.4, 'logo', {
  w: 300,
  hh: 300,
  em: 0.3,
  draw: (g, x, y) => {
    g.strokeStyle = '#8f8d86'
    g.lineWidth = 34
    g.beginPath()
    g.arc(x + 95, y + 165, 55, 0, 7)
    g.stroke()
    g.beginPath()
    g.arc(x + 205, y + 165, 55, 0, 7)
    g.stroke()
    g.fillStyle = '#8f8d86'
    g.fillRect(x + 133, y + 20, 34, 150)
    g.fillRect(x + 133, y + 170, 34, 115)
  }
})
sign(K2[2], K2[3], 3.6, 102.4, 0.15, 4.2, 'heart', {
  w: 300,
  hh: 300,
  em: 0.8,
  draw: (g, x, y) => {
    g.strokeStyle = '#0f7a3a'
    g.lineWidth = 40
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.beginPath()
    g.moveTo(x + 150, y + 262)
    g.bezierCurveTo(x - 60, y + 110, x + 60, y - 20, x + 150, y + 90)
    g.bezierCurveTo(x + 240, y - 20, x + 360, y + 110, x + 150, y + 262)
    g.stroke()
  }
})
sign(MS[1], MS[2], 6.2, 116.4, 0.3, 2.4, 'F|FINLAYSONIN|ALUE', { logo: 1, col: '#ff3a22', em: 1.1 })
sign([547.39, -15], [548.11, 26.21], 5.9, 96.05, 1.28, 0.8, 'vr', {
  w: 760,
  hh: 110,
  q: 1,
  em: 0.7,
  draw: (g, x, y) => {
    g.fillStyle = '#1f9d3c'
    g.font = 'italic 900 104px "Helvetica Neue", Arial, sans-serif'
    g.fillText('VR', x + 6, y + 92, 170)
    g.fillStyle = '#f3f3ee'
    g.font = '700 84px "Helvetica Neue", Arial, sans-serif'
    g.fillText('Rautatieasema', x + 200, y + 88, 550)
  }
})
sign([547.39, -15], [548.11, 26.21], -11, 91.59 + 25.35, -21.0, 0.62, 'LINKOSUO', { col: '#15130f', em: 0.6 })
sign(MS[1], MS[2], 0.95, 107, 0.25, 0.8, 'FINLAYSON', {
  up: 1,
  font: '700 100px Georgia, serif',
  col: '#77736e',
  em: 0.8
})
{
  const a = KA[0],
    b = KA[1],
    L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    S0 = L - 23.4,
    board = (s, y, o, hgt, w, draw) => sign(a, b, s, y, o, hgt, 'k', { w, hh: 150, em: 0.9, draw })
  board(S0 + 13.6, 113.45, 2.62, 1.05, 520, (g, x, y) => {
    g.fillStyle = '#ffd21a'
    g.fillRect(x, y, 520, 150)
    g.fillStyle = '#fff'
    g.fillRect(x, y, 130, 150)
    g.fillStyle = '#1d3f94'
    g.fillRect(x + 8, y + 8, 114, 134)
    g.fillStyle = '#fff'
    g.font = '900 120px "Arial Black", Arial, sans-serif'
    g.fillText('K', x + 18, y + 118, 96)
    g.fillStyle = '#d71920'
    g.font = '900 86px Arial, sans-serif'
    g.fillText('MARKET', x + 146, y + 106, 360)
  })
  const txt = (l, c) => (g, x, y, w, h) => {
      g.fillStyle = c
      g.font = '700 58px "American Typewriter", "Chalkboard SE", Georgia, serif'
      g.textAlign = 'center'
      l.forEach((t, i) => g.fillText(t, x + w / 2, y + 48 + i * 48, w - 10))
      g.textAlign = 'left'
    },
    W_ = '#fffaf0'
  board(S0 + 1.55, 111.4, 2.07, 1.5, 190, txt(['8–23', '8–23', '10–23'], W_))
  board(S0 + 6.05, 111.4, 2.07, 1.5, 200, txt(['Palvelevin', 'LÄHI-', 'kauppa'], W_))
  board(S0 + 11.2, 111.4, 2.07, 1.5, 210, txt(['Helppo', 'ja', 'NOPEA'], W_))
  board(S0 + 18.6, 111.4, 2.07, 1.5, 200, txt(['siellä', 'MISSÄ', 'MINÄKIN'], W_))
  const fr = (q) => (g, x, y) => {
    for (const [u, v, r, c] of q) {
      g.fillStyle = c
      g.beginPath()
      g.arc(x + u, y + v, r, 0, 7)
      g.fill()
    }
  }
  board(
    S0 + 3.75,
    111.4,
    2.07,
    1.6,
    190,
    fr([
      [60, 60, 30, '#e88a1c'],
      [120, 100, 34, '#a9b92f'],
      [122, 62, 20, '#a9b92f'],
      [110, 28, 18, '#6f9a2a']
    ])
  )
  board(
    S0 + 8.6,
    111.4,
    2.07,
    1.6,
    220,
    fr([
      [70, 92, 46, '#b98a52'],
      [70, 92, 16, '#050505'],
      [150, 62, 34, '#d59b52'],
      [96, 26, 20, '#c9853c'],
      [160, 116, 22, '#efe6d2']
    ])
  )
  board(
    S0 + 16.3,
    111.4,
    2.07,
    1.6,
    190,
    fr([
      [50, 60, 26, '#ec8a1a'],
      [96, 40, 22, '#87b23a'],
      [120, 104, 34, '#b3bf33'],
      [122, 66, 20, '#b3bf33']
    ])
  )
  board(
    S0 + 20.7,
    111.4,
    2.07,
    1.6,
    190,
    fr([
      [70, 50, 30, '#d5281e'],
      [140, 90, 26, '#3c2348'],
      [60, 112, 24, '#c98bb0']
    ])
  )
  for (const [s, t, bg, c] of [
    [76, 'APTEEKKI', '#1c7a3c', '#f4f4ee'],
    [66, 'POSTI', '#ef7d10', '#ffffff'],
    [57, 'PIZZERIA', '#a81d1d', '#f7eedd'],
    [40, 'PARTURI', '#24324a', '#f1f1ec']
  ])
    sign(a, b, s, 113.3, 0.62, 0.5, t, { font: '700 100px "Helvetica Neue", Arial, sans-serif', bg, col: c, em: 0.8 })
  {
    const u = PY[0],
      v = PY[1]
    sign(u, v, 3.7, 110.35, 1.5, 0.42, 'KAMERATORI', {
      font: '800 100px "Helvetica Neue", Arial, sans-serif',
      col: '#f2f2ee',
      em: 0.8
    })
  }
}
export class Signs {
  constructor(r, scene) {
    const W = LOW ? 1024 : 2048,
      H = W,
      c = document.createElement('canvas')
    c.width = W
    c.height = H
    const g = c.getContext('2d'),
      k = W / 2048,
      P = [],
      N = [],
      U_ = [],
      E = [],
      I = [],
      seen = new Map()
    let x = 6,
      y = 6,
      row = 0,
      n = 0
    g.textBaseline = 'alphabetic'
    const tall = (s) => (s.up ? 104 * [...s.txt].length : s.hh ? s.hh * (s.q || 0.62) : s.logo ? 200 : 132)
    for (const s of [...sg].sort((a, b) => tall(b) - tall(a))) {
      g.font = s.font || '900 100px "Helvetica Neue", Arial, sans-serif'
      const px = s.px || 100,
        ls = s.up ? [...s.txt] : [s.txt]
      let w, h, draw
      if (s.logo) {
        w = 640
        h = 200
        draw = (X, Y) => {
          g.fillStyle = s.col
          g.fillRect(X + 40, Y + 10, 34, 180)
          g.fillRect(X + 40, Y + 10, 130, 34)
          g.fillRect(X + 95, Y + 82, 75, 32)
          g.fillRect(X + 95, Y + 82, 32, 108)
          g.fillRect(X + 138, Y + 10, 32, 72)
          g.font = '800 58px "Helvetica Neue", Arial, sans-serif'
          g.fillText('FINLAYSONIN', X + 200, Y + 82, 430)
          g.fillText('ALUE', X + 200, Y + 152)
        }
      } else if (s.draw) {
        const q = s.q || 0.62
        w = Math.ceil(s.w * q)
        h = Math.ceil(s.hh * q)
        draw = (X, Y) => {
          g.save()
          g.translate(X, Y)
          g.scale(q, q)
          s.draw(g, 0, 0, s.w, s.hh)
          g.restore()
        }
      } else if (s.up) {
        w = 110
        h = ls.length * 104
        draw = (X, Y) => {
          g.fillStyle = s.col
          g.textAlign = 'center'
          ls.forEach((t, i) => g.fillText(t, X + 55, Y + 84 + i * 104))
          g.textAlign = 'left'
        }
      } else {
        const m = g.measureText(s.txt)
        w = Math.min(2000, Math.ceil(m.width) + (s.pad ?? 12) * 2)
        h = Math.round(px * 1.32)
        draw = (X, Y) => {
          if (s.bg) {
            g.fillStyle = s.bg
            g.fillRect(X, Y, w, h)
          }
          g.fillStyle = s.col
          g.fillText(s.txt, X + (s.pad ?? 12), Y + px * 1.0)
        }
      }
      const key = s.draw ? null : [s.txt, s.font, s.col, s.bg, s.up].join('|'),
        old = seen.get(key),
        x1 = x,
        y1 = y,
        r1 = row
      if (old) [x, y] = old
      if (!old && (x + w) * k > W - 4) {
        x = 6
        y += row + 8
        row = 0
      }
      if ((y + h) * k > H) {
        console.info('icon signs: no room for', s.txt)
        ;[x, y, row] = [x1, y1, r1]
        continue
      }
      g.save()
      g.scale(k, k)
      if (!s.logo && !s.draw) g.font = s.font || '900 100px "Helvetica Neue", Arial, sans-serif'
      if (!old) draw(x, y)
      g.restore()
      if (key && !old) seen.set(key, [x, y])
      const mt = s.up || s.logo || s.draw ? s.h / (s.up ? 104 : h) : s.h / (px * 0.74),
        L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]),
        d = [(s.b[0] - s.a[0]) / L, (s.b[1] - s.a[1]) / L],
        hw = (w * mt) / 2,
        hh = (h * mt) / 2,
        pt = (u, v) => P.push(s.a[0] + d[0] * (s.s + u) - d[1] * s.o, s.y + v, s.a[1] + d[1] * (s.s + u) + d[0] * s.o)
      pt(-hw, -hh)
      pt(hw, -hh)
      pt(hw, hh)
      pt(-hw, hh)
      for (let i = 0; i < 4; i++) {
        N.push(-d[1], 0, d[0])
        E.push(s.em ?? 1)
      }
      U_.push(
        (x * k) / W,
        ((y + h) * k) / H,
        ((x + w) * k) / W,
        ((y + h) * k) / H,
        ((x + w) * k) / W,
        (y * k) / H,
        (x * k) / W,
        (y * k) / H
      )
      I.push(n, n + 1, n + 2, n, n + 2, n + 3)
      n += 4
      if (old) {
        x = x1
        y = y1
        row = r1
      } else {
        x += w + 10
        row = Math.max(row, h)
      }
    }
    const t = new THREE.CanvasTexture(c)
    t.flipY = false
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = LOW ? 2 : 8
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(U_, 2))
    geo.setAttribute('aE', new THREE.Float32BufferAttribute(E, 1))
    geo.setIndex(I)
    const m = patch(
      new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }),
      {
        uniforms: { tS: { value: t } },
        vd: 'attribute float aE; varying vec2 vU; varying float vE;',
        vb: 'vU=uv; vE=aE;',
        fd: 'uniform sampler2D tS; varying vec2 vU; varying float vE;',
        fm: 'vec4 t_=texture2D(tS,vU); if(t_.a<.42) discard; diffuseColor.rgb=t_.rgb/t_.a; gR=.5; gM=0.; gE=diffuseColor.rgb*uNight*vE;'
      },
      'iconsigns'
    )
    this.mesh = new THREE.Mesh(geo, m)
    this.mesh.name = 'icon signs'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    scene.add(this.mesh)
  }
}
export { House }
// sheet metal roofs of the two corner houses at Keskustori: green copper on Commerce, pale zinc on Palander (253 in the last channel: world.js leaves the aerial photograph away)
const ROOFS = [
  [
    [
      [-124.5, 152],
      [-117, 202],
      [-72, 196],
      [-79, 146],
      [-84, 146]
    ],
    [110, 116, 80]
  ],
  [
    [
      [-185.5, 112],
      [-181, 133],
      [-163, 157],
      [-133, 153],
      [-139, 106]
    ],
    [172, 179, 187]
  ]
]
export function recolour(W) {
  const inR = (r, x, z) => {
    let c = false
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0])
        c = !c
    return c
  }
  for (const m of W.chunks || []) {
    const g = m.geometry,
      b = g.boundingSphere,
      P = g.attributes.position,
      N = g.attributes.normal,
      C = g.attributes.aC
    if (!b || !C || !N) continue
    for (const [r, c] of ROOFS) {
      const X = r.map((p) => p[0]),
        Z = r.map((p) => p[1])
      if (
        b.center.x + b.radius < Math.min(...X) ||
        b.center.x - b.radius > Math.max(...X) ||
        b.center.z + b.radius < Math.min(...Z) ||
        b.center.z - b.radius > Math.max(...Z)
      )
        continue
      let hit = false
      for (let i = 0; i < P.count; i++) {
        if (N.getY(i) < 0.12) continue
        const y = P.getY(i)
        if (y < 104) continue
        const x = P.getX(i),
          z = P.getZ(i)
        if (inR(r, x, z)) {
          for (let k = 0; k < 3; k++) C.array[i * 4 + k] = c[k]
          C.array[i * 4 + 3] = 253
          hit = true
        }
      }
      if (hit) C.needsUpdate = true
    }
  }
}
