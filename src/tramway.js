import * as THREE from 'three'
import { short } from './plaindepth.js'
import { TRACKS, PLATFORMS } from './tramlines.js'
import { NET, STOPS, PLATFORMS2, SHAPE2 } from './tramnet.js'
import { patch } from './shared.js'
// The fixed part of the tramway: the six ways a tram can take through the map as tables with one entry per metre (place, height,
// direction, speed limit), the platforms people stand on, and the furniture of the stops. The trams themselves run in tramride.js.
export const LEN = 37,
  FRONT = 4,
  EDGE = 1.42,
  TOP = 0.38 // length of a tram, how far before the end of the platform it stops, platform edge from the middle of the track, height above the rail
export const JOINT = 13.11,
  MID = 18.5 // from the nose to the joint of the front car and to the middle car
export const LINE = {
  // what the front of the tram says, and the stops in the order of travel
  '1W': {
    no: 1,
    to: 'Lentävänniemi',
    end: 'Pyhällönpuisto',
    p: 'A',
    stops: [
      'Kalevan kirkko',
      'Sammonaukio',
      'Tulli',
      'Rautatieasema',
      'Koskipuisto',
      'Keskustori',
      'Tuulensuu',
      'Pyynikintori',
      'Särkänniemi'
    ]
  },
  '1E': {
    no: 1,
    to: 'TAYS',
    end: 'Kaupin kampus',
    p: 'B',
    stops: [
      'Särkänniemi',
      'Pyynikintori',
      'Tuulensuu',
      'Keskustori',
      'Koskipuisto',
      'Rautatieasema',
      'Tulli',
      'Sammonaukio',
      'Kalevan kirkko'
    ]
  },
  '3WB': {
    no: 3,
    to: 'Sorin aukio',
    end: 'Sorin aukio',
    p: 'A',
    stops: ['Kaleva', 'Sammonaukio', 'Tulli', 'Rautatieasema', 'Koskipuisto', 'Sorin aukio'],
    last: 'B'
  },
  '3WA': {
    no: 3,
    to: 'Sorin aukio',
    end: 'Sorin aukio',
    p: 'A',
    stops: ['Kaleva', 'Sammonaukio', 'Tulli', 'Rautatieasema', 'Koskipuisto', 'Sorin aukio'],
    last: 'A'
  },
  '3EA': {
    no: 3,
    to: 'Hervanta',
    end: 'Hervantajärvi',
    p: 'B',
    stops: ['Sorin aukio', 'Koskipuisto', 'Rautatieasema', 'Tulli', 'Sammonaukio', 'Kaleva'],
    first: 'A'
  },
  '3EB': {
    no: 3,
    to: 'Hervanta',
    end: 'Hervantajärvi',
    p: 'B',
    stops: ['Sorin aukio', 'Koskipuisto', 'Rautatieasema', 'Tulli', 'Sammonaukio', 'Kaleva'],
    first: 'B'
  }
}
export const KEYS = Object.keys(LINE)
// outside the centre the lines go on to their real ends (tramnet.js); there the tram turns round at the platform and comes back on the way BACK
for (const k of KEYS) {
  const l = LINE[k],
    s = STOPS[k.slice(0, 2)]
  l.stops = s.stops
  l.az = [l.first || s.az[0], l.last || s.az[1]]
}
export const BACK = { '1W': '1E', '1E': '1W', '3WB': '3EB', '3WA': '3EA', '3EA': '3WA', '3EB': '3WB' }
const letter = (w, name) => (name === w.stops[0] ? w.az[0] : name === w.stops.at(-1) ? w.az[1] : w.p)
// platform: way its track is on, side seen in the direction of travel, flat width from the middle of the track, width of the slope behind it (0: a kerb),
// from and to along the track, counted from the stopping mark. Sammonaukio is one platform between the two tracks.
const D = [-48.3, 0.3],
  SHAPE = {
    'Kaleva A': ['3WB', 1, 4.3, 0],
    'Kaleva B': ['3EB', 1, 4.3, 0],
    'Keskustori A': ['1W', 1, 5.1, 2.6],
    'Keskustori B': ['1E', 1, 5.1, 2.6],
    'Pyynikintori A': ['1W', 1, 4.25, 0],
    'Pyynikintori B': ['1E', 1, 4.3, 0],
    'Sammonaukio A': ['1W', -1, 3.72, 0, [-48.8, 7.2]],
    'Sammonaukio B': ['1E', -1, 3.72, 0, [-47.2, 8.6]],
    'Rautatieasema A': ['1W', 1, 5.1, 2.6],
    'Rautatieasema B': ['1E', 1, 5.1, 2.6],
    'Sorin aukio A': ['3EA', 1, 4.2, 0],
    'Sorin aukio B': ['3WB', 1, 3.6, 0],
    'Särkänniemi A': ['1W', 1, 4.6, 2.2],
    'Särkänniemi B': ['1E', 1, 4.3, 0],
    'Kalevan kirkko A': ['1W', 1, 4.15, 0],
    'Kalevan kirkko B': ['1E', 1, 4.15, 0],
    'Tulli A': ['1W', 1, 4.3, 0],
    'Tulli B': ['1E', 1, 4.9, 2.4],
    'Koskipuisto A': ['1W', 1, 5.1, 2.6],
    'Koskipuisto B': ['1E', 1, 5.1, 2.6, [-41, 0.3]],
    'Tuulensuu A': ['1W', 1, 5.1, 2.6],
    'Tuulensuu B': ['1E', 1, 5.1, 2.6]
  },
  RAMP = 4.6,
  X0 = -1856,
  X1 = 1984,
  OUT = 280
const wrap = (a) => a - Math.round(a / 6.283185307) * 6.283185307,
  soft = (a, n, k = 1) => {
    for (; n > 0; n--) {
      let p = a[0]
      for (let i = 1; i < a.length - 1; i++) {
        const c = a[i]
        a[i] = c + (p + a[i + 1] - 2 * c) * 0.25 * k
        p = c
      }
    }
    return a
  }

// One way through the map. d counts metres from its start and is where the nose of the tram is.
class Way {
  constructor(W, k) {
    this.k = k
    this.i = KEYS.indexOf(k)
    Object.assign(this, LINE[k])
    const { p, v } = TRACKS[k],
      P = [],
      E = NET[k.slice(0, 2)]
    let x = 0,
      z = 0
    for (let i = 0; i < p.length; i += 2) {
      x += p[i] / 100
      z += p[i + 1] / 100
      P.push([x, z])
    }
    const lim = P.map(() => 0)
    v.forEach(([a, s], j) => {
      for (let i = a; i < (v[j + 1]?.[0] ?? P.length); i++) lim[i] = s / 3.6
    })
    const c0 = P[0],
      c1 = P.at(-1)
    for (const [e, f] of [
      [E.head, 'unshift'],
      [E.tail, 'push']
    ])
      if (e) {
        const q = [],
          l = []
        let a = 0,
          b = 0,
          j = 0
        for (let i = 0; i < e.p.length; i += 2) {
          a += e.p[i] / 100
          b += e.p[i + 1] / 100
          if (e.v[j + 1]?.[0] <= i / 2) j++
          q.push([a, b])
          l.push(e.v[j][1] / 3.6)
        }
        P[f](...q)
        lim[f](...l)
      }
    // the ends run on in a straight line outside the map
    const out = (a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        dx = (b[0] - a[0]) / l,
        m = Math.max(5, OUT - (b[0] > 0 ? b[0] - X1 : X0 - b[0]) / Math.abs(dx))
      return [b[0] + dx * m, b[1] + ((b[1] - a[1]) / l) * m]
    }
    this.open = [!E.head && (P[0][0] < X0 || P[0][0] > X1), !E.tail && (P.at(-1)[0] < X0 || P.at(-1)[0] > X1)]
    if (this.open[0]) {
      P.unshift(out(P[1], P[0]))
      lim.unshift(lim[0])
    }
    if (this.open[1]) {
      P.push(out(P.at(-2), P.at(-1)))
      lim.push(lim.at(-1))
    }
    // a smooth curve through the points (centripetal, so that it does not swing out), then one entry per metre
    const X = [],
      Z = [],
      L = []
    let s = 0,
      nx = 0,
      px = P[0][0],
      pz = P[0][1]
    for (let i = 0; i + 1 < P.length; i++) {
      const b = P[i],
        c = P[i + 1],
        a = P[i - 1] || [2 * b[0] - c[0], 2 * b[1] - c[1]],
        d = P[i + 2] || [2 * c[0] - b[0], 2 * c[1] - b[1]],
        l = Math.hypot(c[0] - b[0], c[1] - b[1]),
        n = Math.max(2, Math.ceil(l / 0.2)),
        t1 = Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-3,
        t2 = t1 + Math.sqrt(l),
        t3 = t2 + (Math.sqrt(Math.hypot(d[0] - c[0], d[1] - c[1])) || 1e-3)
      for (let j = i ? 1 : 0; j <= n; j++) {
        const t = t1 + ((t2 - t1) * j) / n,
          f = (q) => {
            const A = (q[0] * (t1 - t) + q[1] * t) / t1,
              B = (q[1] * (t2 - t) + q[2] * (t - t1)) / (t2 - t1),
              C = (q[2] * (t3 - t) + q[3] * (t - t2)) / (t3 - t2),
              E = (A * (t2 - t) + B * t) / t2,
              F = (B * (t3 - t) + C * (t - t1)) / (t3 - t1)
            return (E * (t2 - t) + F * (t - t1)) / (t2 - t1)
          },
          x = f([a[0], b[0], c[0], d[0]]),
          z = f([a[1], b[1], c[1], d[1]]),
          q = Math.hypot(x - px, z - pz)
        while (s + q >= nx) {
          const u = q ? (nx - s) / q : 0
          X.push(px + (x - px) * u)
          Z.push(pz + (z - pz) * u)
          L.push(lim[i])
          nx++
        }
        s += q
        px = x
        pz = z
      }
    }
    soft(X, 3)
    soft(Z, 3)
    const n = (this.n = X.length),
      F = () => new Float32Array(n)
    this.L = n - 1
    this.X = Float32Array.from(X)
    this.Z = Float32Array.from(Z)
    this.DX = F()
    this.DZ = F()
    this.Y = F()
    this.K = F()
    this.V = F()
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1),
        b = Math.min(n - 1, i + 1),
        l = Math.hypot(X[b] - X[a], Z[b] - Z[a])
      this.DX[i] = (X[b] - X[a]) / l
      this.DZ[i] = (Z[b] - Z[a]) / l
    }
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 3),
        b = Math.min(n - 1, i + 3)
      this.K[i] = wrap(Math.atan2(this.DZ[b], this.DX[b]) - Math.atan2(this.DZ[a], this.DX[a])) / (b - a)
    }
    soft(this.K, 6)
    // height: from a place in the open the ground is followed, so a track under a bridge stays under it; holes between deck pieces are stepped over
    const Y = this.Y,
      in_ = (i) => X[i] > X0 + 0.1 && X[i] < X1 - 0.1,
      i0 = this.open[0] || E.head ? X.findIndex((_, i) => in_(i)) : 0
    let i1 = n - 1
    while (!in_(i1)) i1--
    let y = W.height(X[i0], Z[i0]),
      gap = 0
    for (let i = i0; i <= i1; i++) {
      const h = W.ground(X[i], Z[i], y)
      if (Math.abs(h - y) > 1.2 && gap < 7) gap++
      else {
        y = h
        gap = 0
      }
      Y[i] = y
    }
    for (let i = i0 - 1; i >= 0; i--) Y[i] = Y[i0] - 2.1 * Math.min(1, (i0 - i) / 60)
    for (let i = i1 + 1; i < n; i++) Y[i] = Y[i1] - 2.1 * Math.min(1, (i - i1) / 60)
    for (const [e, c, i, s] of [
      [E.head, c0, i0, -1],
      [E.tail, c1, i1, 1]
    ])
      if (e) {
        const y = []
        let q = 0
        for (const h of e.y) y.push((q += h) / 100)
        const o = s > 0 ? e.at - this.find(...c) : 0,
          at = (j) => {
            const u = Math.max(0, Math.min(y.length - 1.001, (j + o) / 4)),
              a = u | 0
            return y[a] + (y[a + 1] - y[a]) * (u - a)
          },
          d = Y[i] - at(i)
        for (let j = i + s; j >= 0 && j < n; j += s) Y[j] = at(j) + d * Math.max(0, 1 - Math.abs(j - i) / 40)
      } // outside: the heights made with the squares
    soft(Y, 14)
    this.i0 = i0
    this.i1 = i1 // the country around the map lies a little lower
    // speed: the limit of the track, and in curves no more than 0.75 m/s2 to the side; it counts for the whole length of the tram, and braking for it starts early
    const v0 = F()
    for (let i = 0; i < n; i++)
      v0[i] = Math.min(L[i] || 5.5, Math.max(3.2, Math.sqrt(0.75 / Math.max(1e-5, Math.abs(this.K[i])))))
    for (let i = 0; i < n; i++) {
      let m = v0[i]
      for (let j = Math.max(0, i - LEN); j < i; j++) if (v0[j] < m) m = v0[j]
      this.V[i] = m
    }
    for (let i = n - 2; i >= 0; i--) this.V[i] = Math.min(this.V[i], Math.sqrt(this.V[i + 1] ** 2 + 2 * 0.8))
  }
  at(d, o) {
    d = d < 0 ? 0 : d > this.L ? this.L : d
    const i = Math.min(this.n - 2, d | 0),
      f = d - i,
      { X, Z, DX, DZ } = this
    o.x = X[i] + (X[i + 1] - X[i]) * f
    o.z = Z[i] + (Z[i + 1] - Z[i]) * f
    o.dx = DX[i] + (DX[i + 1] - DX[i]) * f
    o.dz = DZ[i] + (DZ[i + 1] - DZ[i]) * f
    return o
  }
  y(d) {
    d = d < 0 ? 0 : d > this.L ? this.L : d
    const i = Math.min(this.n - 2, d | 0)
    return this.Y[i] + (this.Y[i + 1] - this.Y[i]) * (d - i)
  }
  v(d) {
    d = d < 0 ? 0 : d > this.L ? this.L : d
    const i = Math.min(this.n - 2, d | 0)
    return this.V[i] + (this.V[i + 1] - this.V[i]) * (d - i)
  }
  // the nearest place of the track between a and b: distance along it; this.off is the side offset, positive to the right
  find(x, z, a = 0, b = this.L, st = 4) {
    const { X, Z } = this
    let q = 1e18,
      k = a | 0
    a = Math.max(0, Math.floor(a))
    b = Math.min(this.n - 1, Math.ceil(b))
    for (let i = a; i <= b; i += st) {
      const e = (X[i] - x) ** 2 + (Z[i] - z) ** 2
      if (e < q) {
        q = e
        k = i
      }
    }
    for (let i = Math.max(a, k - st + 1); i < Math.min(b + 1, k + st); i++) {
      const e = (X[i] - x) ** 2 + (Z[i] - z) ** 2
      if (e < q) {
        q = e
        k = i
      }
    }
    const t = (x - X[k]) * this.DX[k] + (z - Z[k]) * this.DZ[k]
    this.off = -(x - X[k]) * this.DZ[k] + (z - Z[k]) * this.DX[k]
    return k + Math.max(-1, Math.min(1, t))
  }
}

export class Tramway {
  constructor(W, scene) {
    const t0 = performance.now()
    this.W = W
    this.ways = {}
    for (const k of KEYS) this.ways[k] = new Way(W, k)
    this.stops = []
    this.plat = []
    for (const [name, ab] of Object.entries(PLATFORMS))
      for (const l of 'AB') {
        const [k, side, w, slope, span] = SHAPE[name + ' ' + l],
          way = this.ways[k],
          m = way.find(...ab[l]),
          p = { name, l, way, side, w, slope, a: m + (span || D)[0], b: m + (span || D)[1], m }
        this.plat.push(p)
      }
    this.core = this.plat.length
    for (const [name, ab] of Object.entries(PLATFORMS2))
      for (const l of 'AB') {
        const [k, side, w, slope, span] = SHAPE2[name + ' ' + l],
          way = this.ways[k],
          m = way.find(...ab[l])
        this.plat.push({ name, l, way, side, w, slope, a: m + span[0], b: m + span[1], m, out: true })
      } // drawn with their squares (outer/rails.js)
    for (const k of KEYS) {
      const w = this.ways[k]
      w.stop = w.stops.map((name) => {
        const l = letter(w, name),
          p = this.plat.find((q) => q.name === name && q.l === l),
          m = w.find(...(PLATFORMS[name] || PLATFORMS2[name])[l]),
          same = p.way.DX[p.m | 0] * w.DX[m | 0] + p.way.DZ[p.m | 0] * w.DZ[m | 0] > 0
        return { name, l, p, d: same ? m - FRONT : m + LEN + FRONT, side: same ? p.side : -p.side }
      })
    } // the front of the tram stands at d; towards a buffer stop at the far end of the platform
    this.build(scene)
    this.places()
    this.meet()
    this.rails(scene)
    this.ms = performance.now() - t0
  }
  // a point beside the track of a platform
  pt(p, d, u, o) {
    p.way.at(d, o)
    const X = o.x - o.dz * u * p.side,
      Z = o.z + o.dx * u * p.side
    o.x = X
    o.z = Z
    return o
  }
  build(scene) {
    const W = this.W,
      o = {},
      lods = scene.children.filter((q) => q.isLOD),
      grd = new Map(),
      P = [],
      N = [],
      C = [],
      Q = [],
      I = [],
      add = (a, b, c, d, n, k, e) => {
        const i = P.length / 3
        for (const q of [a, b, c, d]) {
          P.push(...q)
          N.push(...n)
          C.push(k)
          Q.push(...(e ? e.get(q) : [0, 0]))
        }
        I.push(i, i + 1, i + 2, i, i + 2, i + 3)
      }
    this.meshes = []
    const mat = (x, z) => {
        const l = lods.find(
          (q) => x >= q.position.x - 128 && x < q.position.x + 128 && z >= q.position.z - 128 && z < q.position.z + 128
        )
        return l?.levels[0].object.material
      },
      plane = (a, b, c) => {
        const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
        const A = ((b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])) / d,
          B = ((c[1] - a[1]) * (b[0] - a[0]) - (b[1] - a[1]) * (c[0] - a[0])) / d
        return [A, B, a[1] - A * a[0] - B * a[2]]
      }
    for (const p of this.plat) {
      if (p.out) continue
      const { way, side, w, slope } = p,
        h = (d) => way.y(d) + TOP,
        at = (d, u, y) => {
          this.pt(p, d, u, o)
          return [o.x, y, o.z]
        },
        low = (d, u, m = 0.05) => {
          this.pt(p, d, u, o)
          return W.height(o.x, o.z) - m
        },
        st = [p.a - RAMP]
      for (let i = 0; i <= 8; i++) st.push(p.a + ((p.b - p.a) * i) / 8)
      st.push(p.b + RAMP)
      const g = { P: [], I: [] },
        deck = (a, b, c, d) => {
          for (const [i, j, k] of [
            [a, b, c],
            [a, c, d]
          ]) {
            const f = (j[0] - i[0]) * (k[2] - i[2]) - (k[0] - i[0]) * (j[2] - i[2])
            if (Math.abs(f) < 0.02) continue
            W.addDeck([...plane(i, j, k), i[0], i[2], j[0], j[2], k[0], k[2]])
          }
        },
        top = (a, b, c, d) => {
          const n = g.P.length / 3
          g.P.push(...a, ...b, ...c, ...d)
          side > 0 ? g.I.push(n, n + 3, n + 2, n, n + 2, n + 1) : g.I.push(n, n + 1, n + 2, n, n + 2, n + 3)
          deck(a, b, c, d)
        }
      for (let i = 0; i + 1 < st.length; i++) {
        const a = st[i],
          b = st[i + 1],
          r0 = i === 0,
          r1 = i === st.length - 2,
          ya = (u) => (r0 ? low(a, u) : h(a)),
          yb = (u) => (r1 ? low(b, u) : h(b)),
          in_ = EDGE + 0.32
        const T = [at(a, in_, ya(in_)), at(b, in_, yb(in_)), at(b, w, yb(w)), at(a, w, ya(w))],
          E = new Map([
            [T[0], [a, in_]],
            [T[1], [b, in_]],
            [T[2], [b, w]],
            [T[3], [a, w]]
          ])
        deck(...T)
        side > 0 ? add(T[0], T[3], T[2], T[1], [0, 1, 0], 3, E) : add(...T, [0, 1, 0], 3, E)
        deck(at(a, EDGE, ya(EDGE)), at(b, EDGE, yb(EDGE)), at(b, in_, yb(in_)), at(a, in_, ya(in_)))
        const u = way.DZ[a | 0] * side,
          v = -way.DX[a | 0] * side,
          q = (A, B, c, d, n, k) => (side > 0 ? add(A, d, c, B, n, k) : add(A, B, c, d, n, k)),
          e = (d, y) => y // the stone along the edge, its face towards the track, and the ribbed strip behind it
        q(at(a, EDGE, ya(EDGE)), at(b, EDGE, yb(EDGE)), at(b, in_, yb(in_)), at(a, in_, ya(in_)), [0, 1, 0], 1)
        q(
          at(a, EDGE, way.y(a) - 0.12),
          at(b, EDGE, way.y(b) - 0.12),
          at(b, EDGE, yb(EDGE)),
          at(a, EDGE, ya(EDGE)),
          [u, 0, v],
          0
        )
        if (!r0 && !r1)
          q(
            at(a, in_ + 0.28, ya() + 0.006),
            at(b, in_ + 0.28, yb() + 0.006),
            at(b, in_ + 0.58, yb() + 0.006),
            at(a, in_ + 0.58, ya() + 0.006),
            [0, 1, 0],
            2
          )
        void e
        if (slope) {
          const f = (d, end) => (end ? low(d, w + slope) : low(d, w + slope, 0.03))
          top(at(a, w, ya(w)), at(b, w, yb(w)), at(b, w + slope, f(b, r1)), at(a, w + slope, f(a, r0)))
        } else if (p.name !== 'Sammonaukio') {
          q(at(b, w, yb(w)), at(a, w, ya(w)), at(a, w, low(a, w, 0.2)), at(b, w, low(b, w, 0.2)), [-u, 0, -v], 0)
        }
      }
      const G = new THREE.BufferGeometry()
      G.setAttribute('position', new THREE.Float32BufferAttribute(g.P, 3))
      G.setIndex(g.I)
      G.computeVertexNormals()
      short(G)
      G.computeBoundingSphere()
      const c = G.boundingSphere.center,
        m = new THREE.Mesh(G, mat(c.x, c.z) || lods[0].levels[0].object.material)
      m.receiveShadow = true
      m.name = 'platform'
      scene.add(m)
      this.meshes.push(m)
    }
    const G = new THREE.BufferGeometry()
    G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
    G.setAttribute('aP', new THREE.Float32BufferAttribute(C, 1))
    G.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 2))
    G.setIndex(I)
    const m = patch(
      new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      {
        vd: 'attribute float aP; attribute vec2 aQ; varying float vP; varying vec2 vQ;',
        vb: 'vP=aP; vQ=aQ;',
        fd: 'varying float vP; varying vec2 vQ;',
        fm: `float sp=texture2D(tW,vW.xz*.9).b,bg=texture2D(tW,vW.xz*.05).a*.6+.4*texture2D(tW,vW.xz*.31).a,px=sqrt(length(dFdx(vW.xz))*length(dFdy(vW.xz)))+1e-4; vec3 st=mix(vec3(.205,.190,.162),vec3(.285,.265,.228),bg)*(.80+.36*sp); gR=.85;
  if(vP<1.5){ float j=min(1.,.010/px)*(1.-smoothstep(.004,.004+px,abs(fract(dot(vW.xz,vec2(.9882,-.1531)))-.5))); st*=1.-.5*j; if(vP<.5) st*=.80; }
  else if(vP>2.5){ vec3 b=slabs(vQ,vec2(.42,.27),.005,px); float h=mix(.5,b.y,smoothstep(.3,.12,px)); st=mix(mix(vec3(.108,.062,.048),vec3(.165,.100,.077),smoothstep(0.,.6,h)),vec3(.196,.132,.106),smoothstep(.6,1.,h))*(.86+.28*fract(h*17.))*(.56+.34*sp+.26*bg+.42*texture2D(tW,vW.xz*3.7).b); st=mix(st,vec3(.225,.185,.150)*(.8+.4*bg),b.x*.7); if(vP>3.5) st=vec3(dot(st,vec3(.4,.4,.2)))*vec3(1.72,1.68,1.60); gN=normalize(gN+vec3(b.y-.5,0.,fract(b.y*37.)-.5)*.035); }
  else if(vP>1.5){ float w=length(fwidth(vW.xz))*9.3,r=mix(smoothstep(.2,.5,abs(fract(dot(vW.xz,vec2(9.3,9.3)))-.5)*2.),.6,smoothstep(.3,1.,w)); st=vec3(.215,.180,.148)*(.62+.42*r)*(.85+.3*sp); }
  float sn_=uSnow*step(.5,gN.y)*(vP<1.5?.45:.62)*smoothstep(.30,.75,bg*.8+sp*.5); vec3 sc=mix(vec3(.80,.84,.90),vec3(.50,.46,.41),(1.-sn_)*.5); float wt=uWet*(1.-uSnow); diffuseColor.rgb=mix(st*(1.-mix(.35,.55,uNight)*wt)*(1.-.25*uSnow),sc,sn_); gR=mix(mix(gR,.26,wt),.8,sn_); gE=diffuseColor.rgb*lampL(vW,0.);`
      },
      'tramkerb'
    )
    const q = new THREE.Mesh(G, m)
    q.receiveShadow = true
    q.name = 'platform edges'
    q.frustumCulled = false
    scene.add(q)
    this.kerb = q
  }
  // The rails: one strip a rail with its cross-section painted by the shader (steel head, black groove, lip, a band of concrete), laid along the tables above, so without kinks
  rails(scene) {
    const cell = 256,
      C = new Map(),
      H = 0.44,
      W = this.W
    this.rail = []
    const m = patch(
      new THREE.MeshStandardMaterial({ roughness: 0.5, transparent: true, depthWrite: false }),
      {
        vd: 'attribute vec2 aR; varying vec2 vR;',
        vb: 'vR=aR;',
        vp: 'gl_Position=projectionMatrix*vec4(mvPosition.xyz*.9945,1.);',
        fd: 'varying vec2 vR;',
        fm: `vec2 q=vR,p=vW.xz; float w=max(fwidth(q.x),1e-4)*.7,sp=texture2D(tW,p*.9).b,sq=texture2D(tW,p*3.7).b,bg=texture2D(tW,p*.05).a;
 #define BND(a,b) clamp((min(q.x+w,b)-max(q.x-w,a))/(2.*w),0.,1.)
 float hd=BND(-.028,.030),gv=BND(.030,.076),lp=BND(.076,.098),ed=BND(-.040,-.028)+BND(.098,.106),band=clamp((.155-abs(q.x-.03))/(2.*w)+.5,0.,1.);
 float jt=min(1.,.012/max(fwidth(q.y),1e-4))*(1.-smoothstep(.006,.006+fwidth(q.y),abs(fract(q.y/3.)-.5)*3.));
 vec3 c=mix(vec3(.105,.102,.096),vec3(.155,.150,.141),bg)*(.70+.36*sp+.24*sq)*(1.-.55*jt); c=mix(c,vec3(.105,.070,.048),exp(-abs(q.x-.03)*16.)*.5); float a=band,wt=uWet*(1.-uSnow); c*=1.-mix(.4,.6,uNight)*wt; gR=mix(.88,.24,wt); gM=0.;
 if(uSnow>.01){ float n=bg*.5+sp*.35+sq*.25,x=abs(q.x-.03); vec3 br=mix(vec3(.070,.055,.044),vec3(.24,.21,.18),smoothstep(.40,.75,n)); c=mix(c,br,uSnow); a=mix(a,smoothstep(.36,.06,x+(n-.52)*.75)*.92,uSnow); gR=mix(gR,.45,uSnow); }
 c=mix(c,vec3(.016,.015,.014),max(gv,ed*.8)); gR=mix(gR,.9,gv); float st=max(hd,lp*.75); c=mix(c,vec3(.235,.226,.214)*(.80+.35*sq)*mix(1.,.7,uSnow)*(1.-.55*wt*uNight),st); gR=mix(gR,.40,st); gM=mix(0.,mix(.62,.45,uSnow),st); a=max(a,max(st,max(gv,ed)));
 diffuseColor.rgb=c; diffuseColor.a=a*smoothstep(420.,300.,length(vW-cameraPosition)); gE=c*lampL(vW,0.)*(1.-.4*wt);`
      },
      'tramrail'
    )
    for (const k of KEYS) {
      const w = this.ways[k],
        used = (i) => {
          for (let j = 0; j < w.i; j++) for (const s of this.same[w.i][j]) if (i >= s.a && i < s.b) return true
          return false
        },
        o = {}
      for (let i = w.i0; i < w.i1;) {
        if (used(i)) {
          i++
          continue
        }
        let n = 1
        while (n < 4 && i + n < w.i1 && !used(i + n) && Math.abs(w.K[i + n]) < 0.0025 && Math.abs(w.K[i]) < 0.0025) n++
        const mx = w.X[i],
          mz = w.Z[i],
          key = Math.floor(mx / cell) * 4096 + Math.floor(mz / cell)
        let g = C.get(key)
        if (!g) C.set(key, (g = { P: [], N: [], R: [], I: [] }))
        for (const sd of [-1, 1]) {
          const b = g.P.length / 3
          for (const d of [i, i + n])
            for (const u of [-H, H]) {
              w.at(d, o)
              const l = Math.hypot(o.dx, o.dz),
                v = sd * 0.746 - sd * (u + 0.0),
                X = o.x - (o.dz / l) * v,
                Z = o.z + (o.dx / l) * v,
                y = W.ground(X, Z, w.y(d) + 0.6)
              g.P.push(X, (Math.abs(y - w.y(d)) < 0.35 ? y : w.y(d)) + 0.022, Z)
              g.N.push(0, 1, 0)
              g.R.push(u, d)
            }
          sd < 0 ? g.I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3) : g.I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3)
        }
        i += n
      }
    }
    m.forceSinglePass = true
    /* seen from above only: under a bridge they shone through its deck */ for (const g of C.values()) {
      const G = new THREE.BufferGeometry()
      G.setAttribute('position', new THREE.Float32BufferAttribute(g.P, 3))
      G.setAttribute('normal', new THREE.Float32BufferAttribute(g.N, 3))
      G.setAttribute('aR', new THREE.Float32BufferAttribute(g.R, 2))
      G.setIndex(g.I)
      G.computeBoundingSphere()
      const q = new THREE.Mesh(G, m)
      q.receiveShadow = true
      q.renderOrder = -1
      q.name = 'rails'
      q.matrixAutoUpdate = false
      q.userData.treatAsOpaque = true
      /* part of the street: its corners darken with it */ scene.add(q)
      this.rail.push(q)
    }
  }
  // shelters, signs and bins of the stops: they stood at the ends of the platforms, half of them on the carriageway
  places() {
    const o = {},
      M = this.W.meta
    this.old = M.tstops
    const at = (p, d, u, f = 0) => {
      this.pt(p, p.m + d, u, o)
      const a = Math.atan2(o.dz * p.side, -o.dx * p.side) + f
      return [o.x, o.z, a]
    } // looks at the track
    this.shelter = this.plat.map((p) =>
      p.name === 'Sammonaukio'
        ? p.l === 'A'
          ? at(p, -13, 3.1)
          : at(p, -13, 3.1)
        : at(p, p.name === 'Sorin aukio' && p.l === 'A' ? -18 : -13, p.slope ? 4.3 : p.w - 0.72)
    )
    this.board = this.plat.map((p) => {
      const [x, z] = at(p, p.name === 'Sorin aukio' && p.l === 'A' ? -22.4 : -17.6, p.slope ? 3.7 : p.w - 0.55)
      return { p, x, z, a: Math.atan2(o.dx, o.dz), y: 0 }
    })
    M.tstops = this.shelter.slice(0, this.core)
  }
  dress(D) {
    // the lists of props3d.js before they are placed
    this.W.furn = D
    const far = ([x, z]) => !this.old.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 100),
      o = {}
    D.tshelter = this.W.meta.tstops
    D.sign = D.sign
      .filter((s) => s[3] !== 'E7')
      .concat((this.W.signs || []).filter(([x, z]) => !this.W.house(x, z) && !this.on(x, z, 1)))
    D.bin = D.bin.filter(far)
    for (const k of [
      'bench',
      'planter',
      'planter_low',
      'terrace',
      'parasol',
      'rack',
      'bike',
      'scooter',
      'stall',
      'crate'
    ])
      if (D[k]) D[k] = D[k].filter(([x, z]) => !this.on(x, z, 0.6))
    for (const p of this.plat) {
      if (p.out) continue
      this.pt(p, p.m - 1.4, p.slope ? 3.9 : p.w - 0.45, o)
      D.sign.push([o.x, o.z, Math.atan2(o.dx, o.dz) + Math.PI, 'E7'])
      this.pt(p, p.m - 9.4, p.slope ? 4.2 : p.w - 0.5, o)
      D.bin.push([o.x, o.z, Math.atan2(o.dz * p.side, -o.dx * p.side), 0])
    }
  }
  on(x, z, m = 0) {
    for (const p of this.plat) {
      const w = p.way,
        i = p.m | 0
      if (Math.abs(w.X[i] - x) > 70 || Math.abs(w.Z[i] - z) > 70) continue
      const d = w.find(x, z, p.a - 2, p.b + 2),
        u = w.off * p.side
      if (d > p.a - m && d < p.b + m && u > -1.5 && u < p.w + m) return p
    }
    return null
  }
  // Where two ways run on the same rails (from, to, difference of d) and where trams would touch: crossings, forks and joints.
  meet() {
    const ks = KEYS,
      cell = 6,
      H = new Map(),
      key = (x, z) => Math.floor(x / cell) * 4096 + Math.floor(z / cell)
    for (const k of ks) {
      const w = this.ways[k]
      for (let i = 0; i < w.n; i++) {
        const q = key(w.X[i], w.Z[i])
        ;(H.get(q) || H.set(q, []).get(q)).push(w.i, i)
      }
    }
    this.same = ks.map(() => ks.map(() => []))
    this.cross = []
    // how far the track leaves the straight line between two points 10 m before and behind (50 / radius)
    const bend = ({ X, Z, n }, i) =>
      i < 10 || i > n - 11 ? 0 : Math.hypot((X[i - 10] + X[i + 10]) / 2 - X[i], (Z[i - 10] + Z[i + 10]) / 2 - Z[i])
    const N = ks.length,
      best = new Float64Array(N),
      bi = new Int32Array(N),
      sg = ks.map(() => null),
      cr = []
    for (const a of ks) {
      const A = this.ways[a]
      for (let j = 0; j < N; j++) {
        sg[j] = null
        cr[j] = null
      }
      for (let i = 0; i <= A.n; i++) {
        best.fill(1e9)
        const end = i === A.n
        if (!end) {
          const u = Math.floor(A.X[i] / cell),
            v = Math.floor(A.Z[i] / cell)
          for (let p = u - 1; p < u + 2; p++)
            for (let q = v - 1; q < v + 2; q++) {
              const l = H.get(p * 4096 + q)
              if (l)
                for (let e = 0; e < l.length; e += 2) {
                  const j = l[e]
                  if (j === A.i) continue
                  const B = this.ways[ks[j]],
                    n = l[e + 1],
                    s = (B.X[n] - A.X[i]) ** 2 + (B.Z[n] - A.Z[i]) ** 2
                  if (s < best[j]) {
                    best[j] = s
                    bi[j] = n
                  }
                }
            }
        }
        for (let j = 0; j < N; j++) {
          if (j === A.i) continue
          const B = this.ways[ks[j]],
            n = bi[j]
          let lat = 9,
            dot = 0
          if (best[j] < 40) {
            lat = Math.abs(-(B.X[n] - A.X[i]) * A.DZ[i] + (B.Z[n] - A.Z[i]) * A.DX[i])
            lat = Math.min(lat, Math.sqrt(best[j]))
            if (best[j] > 9) lat = Math.sqrt(best[j])
            dot = A.DX[i] * B.DX[n] + A.DZ[i] * B.DZ[n]
          }
          const same = lat < 0.6 && dot > 0.98,
            hit = !same && lat < 2.8 + (lat < 4 ? Math.max(0, 0.6 * Math.max(bend(A, i), bend(B, n)) - 0.14) : 0) // in a tight bend two trams reach over to each other
          if (same) {
            if (!sg[j]) sg[j] = { a: i, b: i, o: n - i }
            sg[j].b = i
          } else if (sg[j]) {
            if (sg[j].b - sg[j].a > 3) this.same[A.i][j].push(sg[j])
            sg[j] = null
          }
          if (hit) {
            if (!cr[j]) cr[j] = { a: i, b: i, c: n, d: n }
            const c = cr[j]
            c.b = i
            c.c = Math.min(c.c, n)
            c.d = Math.max(c.d, n)
          } else if (cr[j]) {
            if (j > A.i) this.cross.push({ i: A.i, j, ...cr[j], by: [] })
            cr[j] = null
          }
        }
      }
    }
    for (const k of ks) {
      const w = this.ways[k]
      w.cross = this.cross
        .filter((c) => c.i === w.i || c.j === w.i)
        .map((c) => (c.i === w.i ? { c, a: c.a, b: c.b } : { c, a: c.c, b: c.d }))
        .sort((p, q) => p.a - q.a)
    }
  }
  update(P, reach = 420) {
    for (const m of this.meshes) {
      const s = m.geometry.boundingSphere
      m.visible = Math.hypot(s.center.x - P.x, s.center.z - P.z) < reach && P.y - s.center.y < 260
    }
    this.kerb.visible = P.y < 330
    for (const m of this.rail) {
      const s = m.geometry.boundingSphere
      m.visible = Math.hypot(s.center.x - P.x, s.center.z - P.z) - s.radius < reach
    }
  }
}
