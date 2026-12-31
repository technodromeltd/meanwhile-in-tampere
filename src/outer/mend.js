// Repairs of bridges, underpasses and paths of the outer tiles (public/outer/mend.json, by square), done in the worker before anything is built from a tile.
// h: nodes of the ground [number, centimetres, ...]
// s: strips of ground that carry a way over the open cut beside an underpass: { w: width, p: [x, z, y, bottom on the left, bottom on the right, flags, ...] }
//    flags: 1 = somebody walks or drives below (a slab of TH, no walls), 2 / 4 = railing on the left / right, up to the next point
// c: gaps in railings where a way goes through: [x, z, y, direction x, direction z, half width, ...]
// r: the bed of a railway that had sunk into the cut: [x, z, y of the ballast, ...]
// p: pillars that stood on a carriageway: [x, z, radius, ...]
// x: ramps that lay over another way: the four corners of the piece as in the list of decks [x, z, x, z, x, z, x, z, ...]
// f: railings [x, z, y, x, z, y, ...]
// w: walls that would stop everybody on a way: four corners as in the list of walls [x, z, x, z, x, z, x, z, ...]
export const TH = 0.35
const { hypot, abs, min, max } = Math
const CONC = [138, 135, 130, 0],
  UNDER = [120, 118, 114, 0],
  PLAIN = [80, 75, 5, 1],
  GROUND = [0, 1, 21, 0],
  RAIL = [40, 28, 9, 2],
  STEEL = [62, 66, 70, 0]
// corners of a strip: [x, z, y, left x, z, right x, z, ...]
export function sides(s) {
  const p = s.p,
    n = p.length / 6,
    out = []
  for (let i = 0; i < n; i++) {
    const a = max(0, i - 1) * 6,
      b = min(n - 1, i + 1) * 6,
      dx = p[b] - p[a],
      dz = p[b + 1] - p[a + 1],
      l = hypot(dx, dz) || 1,
      nx = ((-dz / l) * s.w) / 2,
      nz = ((dx / l) * s.w) / 2,
      o = i * 6
    out.push([p[o] - nx, p[o + 1] - nz, p[o] + nx, p[o + 1] + nz, p[o + 2], p[o + 3], p[o + 4], p[o + 5]])
  }
  return out
}
// what one stands on and bumps into. The pieces of a deck overlap a little: a car would fall through a gap of a centimetre
export function solid(s, decks, walls) {
  const S = sides(s)
  for (let i = 0; i + 1 < S.length; i++) {
    const a = S[i],
      b = S[i + 1],
      ax = (a[0] + a[2]) / 2,
      az = (a[1] + a[3]) / 2,
      dx = (b[0] + b[2]) / 2 - ax,
      dz = (b[1] + b[3]) / 2 - az,
      l = hypot(dx, dz) || 1,
      m = (b[4] - a[4]) / l,
      ux = dx / l,
      uz = dz / l,
      e = 0.12,
      r = (x, z, k) => [+(x + ux * e * k).toFixed(2), +(z + uz * e * k).toFixed(2)]
    decks.push([
      m * ux,
      m * uz,
      a[4] - m * (ux * ax + uz * az),
      ...r(a[0], a[1], -1),
      ...r(b[0], b[1], 1),
      ...r(b[2], b[3], 1),
      ...r(a[2], a[3], -1)
    ])
    if (a[7] & 1) continue
    for (const [k, c] of [
      [0, 5],
      [2, 6]
    ])
      if (min(a[4] - a[c], b[4] - b[c]) > 1.2) {
        const w = 0.3 / s.w,
          j = 2 - k,
          q = (g) => [g[k] + (g[j] - g[k]) * w, g[k + 1] + (g[j + 1] - g[k + 1]) * w]
        walls.push([min(a[4], b[4]) - 0.3, a[k], a[k + 1], b[k], b[k + 1], ...q(b), ...q(a)])
      }
  }
}
// quads [four corners x, y, z; uv; aD; aC] with the records of world.bin (32 bytes)
class Quads {
  constructor(ox, oz) {
    this.o = [ox, 0, oz]
    this.q = []
  }
  add(p, uv, d, c, n) {
    const u = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]],
      v = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]],
      w = [p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]],
      x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      a = x(u, v),
      b = x(v, w),
      e = a.map((k, i) => k + b[i]),
      l = hypot(...e)
    if (l < 1e-6) return
    const f = n && e[0] * n[0] + e[1] * n[1] + e[2] * n[2] < 0
    this.q.push([p, uv, d, c, e.map((k) => ((f ? -k : k) / l) * 126), f])
  }
  wall(a, b, ya, yb, ta, tb, n) {
    if (hypot(a[0] - b[0], a[1] - b[1]) > 0.02 && max(ta - ya, tb - yb) > 0.02)
      this.add([[a[0], ya, a[1]], [b[0], yb, b[1]], [b[0], tb, b[1]], [a[0], ta, a[1]]], BIT, PLAIN, CONC, n) // prettier-ignore
  }
  rail(a, b, ya, yb) {
    for (const [u, v, y, z] of [
      [a, b, ya, yb],
      [b, a, yb, ya]
    ]) {
      const l = hypot(u[0] - v[0], u[1] - v[1])
      if (l > 0.05)
        this.add([[u[0], y, u[1]], [v[0], z, v[1]], [v[0], z + 1.05, v[1]], [u[0], y + 1.05, u[1]]], [[0, 0], [l, 0], [l, 1], [0, 1]], RAIL, STEEL) // prettier-ignore
    }
  }
  // the old buffer with these behind it
  join(b) {
    if (!this.q.length) return b
    const D = b && new DataView(b),
      nv = b ? D.getUint32(0, true) : 0,
      ni = b ? D.getUint32(4, true) : 0,
      m = this.q.length,
      n = nv + m * 4,
      wide = n >= 65536,
      at = 8 + n * 32,
      out = new ArrayBuffer(at + (ni + m * 6) * (wide ? 4 : 2)),
      E = new DataView(out),
      I = wide ? new Uint32Array(out, at) : new Uint16Array(out, at)
    E.setUint32(0, n, true)
    E.setUint32(4, ni + m * 6, true)
    if (b) {
      new Uint8Array(out).set(new Uint8Array(b, 8, nv * 32), 8)
      const o = 8 + nv * 32
      I.set(nv < 65536 ? new Uint16Array(b.slice(o, o + ni * 2)) : new Uint32Array(b.slice(o, o + ni * 4)))
    }
    this.q.forEach(([p, uv, d, c, N, f], i) => {
      for (let k = 0; k < 4; k++) {
        const o = 8 + (nv + i * 4 + k) * 32
        for (let e = 0; e < 3; e++) {
          E.setFloat32(o + e * 4, p[k][e] - this.o[e], true)
          E.setInt8(o + 12 + e, N[e])
        }
        E.setFloat32(o + 16, uv[k][0], true)
        E.setFloat32(o + 20, uv[k][1], true)
        for (let e = 0; e < 4; e++) {
          E.setUint8(o + 24 + e, d[e])
          E.setUint8(o + 28 + e, c[e])
        }
      }
      const v = nv + i * 4
      I.set(f ? [v, v + 2, v + 1, v, v + 3, v + 2] : [v, v + 1, v + 2, v, v + 2, v + 3], ni + i * 6)
    })
    return out
  }
}
const BIT = [
  [0, 0],
  [0.02, 0],
  [0.02, 1],
  [0, 1]
]
function draw(s, Q) {
  const S = sides(s)
  for (let i = 0; i + 1 < S.length; i++) {
    const a = S[i],
      b = S[i + 1],
      A = [a[0], a[1]],
      B = [b[0], b[1]],
      C = [b[2], b[3]],
      D = [a[2], a[3]],
      f = a[7],
      at = (p, y) => [p[0], y, p[1]],
      out = [a[0] - a[2], 0, a[1] - a[3]],
      l = hypot(...out) || 1,
      nx = out[0] / l,
      nz = out[2] / l
    Q.add([at(A, a[4]), at(B, b[4]), at(C, b[4]), at(D, a[4])], [A, B, C, D], GROUND, CONC, [0, 1, 0])
    const y = (g, c) => (f & 1 ? g[4] - TH : g[c])
    Q.wall(A, B, y(a, 5), y(b, 5), a[4], b[4], [nx, 0, nz])
    Q.wall(D, C, y(a, 6), y(b, 6), a[4], b[4], [-nx, 0, -nz])
    if (f & 1)
      Q.add([at(A, a[4] - TH), at(B, b[4] - TH), at(C, b[4] - TH), at(D, a[4] - TH)], BIT, PLAIN, UNDER, [0, -1, 0])
    if (i && (S[i - 1][7] ^ f) & 1) {
      // where the opening begins and ends
      const n = [(b[0] - a[0]) * (f & 1 ? 1 : -1), 0, (b[1] - a[1]) * (f & 1 ? 1 : -1)]
      Q.wall(A, D, a[5], a[6], a[4], a[4], n)
    }
    const r = (p, k) => [p[0] - nx * 0.14 * k, p[1] - nz * 0.14 * k]
    if (f & 2) Q.rail(r(A, 1), r(B, 1), a[4] - 0.02, b[4] - 0.02)
    if (f & 4) Q.rail(r(D, -1), r(C, -1), a[4] - 0.02, b[4] - 0.02)
  }
}
// gaps in the railings of a square; what is left on the far side of a gap goes to Q
function gaps(b, c, ox, oz, Q) {
  const D = new DataView(b),
    nv = D.getUint32(0, true),
    F = new Float32Array(b, 8, nv * 8),
    A = new Uint8Array(b, 8, nv * 32)
  for (let v = 0; v + 3 < nv; v++) {
    if (A[v * 32 + 26] !== 9) continue
    const o = v * 8,
      x0 = F[o] + ox,
      z0 = F[o + 2] + oz,
      y0 = F[o + 1],
      x1 = F[o + 8] + ox,
      z1 = F[o + 10] + oz,
      y1 = F[o + 9]
    v += 3
    let K = [[0, 1]]
    const L = hypot(x1 - x0, z1 - z0)
    if (L < 0.05) continue
    for (let i = 0; i < c.length; i += 6) {
      const [x, z, y, dx, dz, w] = [c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4], c[i + 5]]
      if (abs((x0 + x1) / 2 - x) > L / 2 + w + 2 || abs((z0 + z1) / 2 - z) > L / 2 + w + 2) continue
      // the part of the railing in the rectangle 2 w across the way, 2 x 1.4 m along it
      let t0 = 0,
        t1 = 1
      for (const [ux, uz, h] of [
        [dx, dz, 1.4],
        [-dz, dx, w]
      ]) {
        const p = (x0 - x) * ux + (z0 - z) * uz,
          d = (x1 - x0) * ux + (z1 - z0) * uz
        if (abs(d) < 1e-6) {
          if (abs(p) > h) t1 = -1
        } else {
          const a = (-h - p) / d,
            e = (h - p) / d
          t0 = max(t0, min(a, e))
          t1 = min(t1, max(a, e))
        }
      }
      if (t1 <= t0 || abs(y0 + ((y1 - y0) * (t0 + t1)) / 2 - y) > 0.9) continue
      K = K.flatMap(([p, q]) =>
        [
          [p, min(q, t0)],
          [max(p, t1), q]
        ].filter(([p, q]) => q > p)
      )
    }
    if (K.length === 1 && K[0][0] === 0 && K[0][1] === 1) continue
    const P = [0, 1, 2, 3].map((k) => [F[o + k * 8], F[o + k * 8 + 1], F[o + k * 8 + 2]]),
      mix = (a, e, t) => a.map((k, i) => k + (e[i] - k) * t)
    K = K.filter(([p, q]) => (q - p) * L > 0.15)
    const at = ([p, q]) => [mix(P[0], P[1], p), mix(P[0], P[1], q), mix(P[3], P[2], q), mix(P[3], P[2], p)]
    const R = K.length ? at(K[0]) : [P[0], P[0], P[0], P[0]]
    R.forEach((r, k) => F.set(r, o + k * 8))
    F[o + 12] = F[o + 20] = K.length ? (K[0][1] - K[0][0]) * L : 0
    for (const k of K.slice(1)) {
      const l = (k[1] - k[0]) * L,
        i = o * 4 + 24
      Q.add(
        at(k).map((p) => [p[0] + ox, p[1], p[2] + oz]),
        [[0, 0], [l, 0], [l, 1], [0, 1]], // prettier-ignore
        A.slice(i, i + 4),
        A.slice(i + 4, i + 8)
      )
    }
  }
}
// tracks that lie lower than their bed go up to it; the rails 0.2 m over the ballast
function lift(b, r, ox, oz) {
  const nv = new DataView(b).getUint32(0, true),
    F = new Float32Array(b, 8, nv * 8),
    A = new Uint8Array(b, 8, nv * 32)
  for (let v = 0; v < nv; v++) {
    const a = v * 32 + 24
    if (A[a + 2] !== 10 || (A[a + 3] !== 1 && A[a + 3] !== 3)) continue
    const x = F[v * 8] + ox,
      z = F[v * 8 + 2] + oz
    let d = 2.1,
      y = 0
    for (let i = 0; i < r.length; i += 3) {
      const e = hypot(x - r[i], z - r[i + 1])
      if (e < d) {
        d = e
        y = r[i + 2] + (A[a + 3] === 3 ? 0.2 : 0)
      }
    }
    if (d < 2.1 && F[v * 8 + 1] < y - 0.1) F[v * 8 + 1] = y
  }
}
export function nodes(m, H) {
  // At-grade road adjustments from the 1 m terrain. Skip the whole set
  // if any source vertex changed when the tile was rebuilt.
  const p = m?.profile
  if (p) {
    for (let i = 0; i < p.length; i += 3) if (H[p[i]] !== p[i + 1]) return
    for (let i = 0; i < p.length; i += 3) H[p[i]] = p[i + 2]
  }
  for (let i = 0; i < (m?.h?.length || 0); i += 2) H[m.h[i]] = m.h[i + 1]
}
// all other repairs of one square. b: its BULD section or undefined; ox, oz: its middle. Gives the new section back
export function mend(m, meta, b, ox, oz) {
  if (!m || m.profile) return b
  const Q = new Quads(ox, oz),
    less = (L, o, X = []) => {
      for (let i = 0; i < X.length; i += 8)
        L = L?.filter((d) => d.length !== o + 8 || X.slice(i, i + 8).some((v, k) => abs(v - d[k + o]) > 0.015))
      return L
    }
  if (m.x) meta.decks = less(meta.decks, 3, m.x)
  if (m.w) meta.walls = less(meta.walls, 1, m.w)
  const f = m.f || []
  for (let i = 0; i < f.length; i += 6) Q.rail([f[i], f[i + 1]], [f[i + 3], f[i + 4]], f[i + 2], f[i + 5])
  for (const s of m.s || []) {
    solid(s, (meta.decks ||= []), (meta.walls ||= []))
    draw(s, Q)
  }
  if (b && m.r) lift(b, m.r, ox, oz)
  if (b && m.c) gaps(b, m.c, ox, oz, Q)
  return Q.join(b)
}
// does a triangle belong to a pillar or a ramp that is left out? P: places from the middle of the square; null if nothing goes
export function gone(m, ox, oz) {
  const p = m?.p || [],
    x = m?.x || []
  if (!p.length && !x.length) return null
  return (P, a, b, c, kind) => {
    const T = [a, b, c].map((i) => [P[i * 3] + ox, P[i * 3 + 2] + oz])
    if (kind === 5)
      for (let i = 0; i < p.length; i += 3)
        if (T.every((q) => hypot(q[0] - p[i], q[1] - p[i + 1]) < p[i + 2])) return true
    if (kind === 5 || kind === 9 || kind === 10)
      for (let i = 0; i < x.length; i += 8) {
        // along the ramp and across it, 0.3 m wider: its walls and railings
        const l = hypot(x[i + 2] - x[i], x[i + 3] - x[i + 1]),
          w = hypot(x[i + 6] - x[i], x[i + 7] - x[i + 1]),
          u = T.map((q) => ((q[0] - x[i]) * (x[i + 2] - x[i]) + (q[1] - x[i + 1]) * (x[i + 3] - x[i + 1])) / l),
          v = T.map((q) => ((q[0] - x[i]) * (x[i + 6] - x[i]) + (q[1] - x[i + 1]) * (x[i + 7] - x[i + 1])) / w)
        if (
          min(...u) > -0.15 &&
          max(...u) < l + 0.15 &&
          max(...u) - min(...u) > 0.4 &&
          min(...v) > -0.3 &&
          max(...v) < w + 0.3
        )
          return true
      }
    return false
  }
}
// is a triangle part of the street over an underpass? Its roof lies 1.5 cm over the plane one walks on (compile_build.py)
export function roof(decks, x, y, z) {
  const cx = (x[0] + x[1] + x[2]) / 3,
    cz = (z[0] + z[1] + z[2]) / 3
  for (const p of decks) {
    let ok = true
    for (let k = 0; ok && k < 3; k++) ok = abs(y[k] - p[0] * x[k] - p[1] * z[k] - p[2] - 0.015) < 0.007
    if (!ok) continue
    let c = false
    for (let i = 3, j = p.length - 2; i < p.length; j = i, i += 2)
      if (p[i + 1] > cz !== p[j + 1] > cz && cx < ((p[j] - p[i]) * (cz - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i])
        c = !c
    if (c) return true
  }
  return false
}
