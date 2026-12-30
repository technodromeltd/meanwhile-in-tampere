// The tramway outside the centre: rails in the ground, what lies between them (setts, asphalt, concrete, ballast with sleepers, grass), masts, contact wires,
// platforms with their furniture. By square from photo/trams/net.json (tools/acquire/outer/trams.py: map, street register, heights of the finished squares).
// Two parts of the outer world: Tracks (early, before the ground: what other parts have to know) and Rails (what is drawn, with the materials of tramway.js).
import { fetchPacked } from '../packed.js'
import * as THREE from 'three'
import { patch } from '../shared.js'
import { QUAL } from '../quality.js'
import { Crossings } from './crossings.js'
const { hypot, atan2, abs, min, max, floor } = Math,
  TOP = 0.38,
  EDGE = 1.42,
  RISE = 0.09,
  SLOPE = 4,
  HEAD = 0.036,
  E0 = (w) => w > 1.74 && (w < 1.76 || abs(w * 5 - Math.round(w * 5) - 0.25) < 0.04) // no other track beside this edge (trams.py: 1.75, or a multiple of 0.2 and 0.05)
export const near2 = (t, p) => hypot(max(t.x0 - p.x, p.x - t.x0 - 256, 0), max(t.z0 - p.z, p.z - t.z0 - 256, 0))
let net = null
export const trams = () =>
  (net ||= fetchPacked(new URL(import.meta.env.BASE_URL + 'photo/trams/net.json', document.baseURI).href)
    .then((r) => {
      if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(r.status)
      return r.json()
    })
    .catch((e) => {
      console.info('trams outside:', e.message)
      return {}
    }))

export class Tracks {
  name = 'tracks'
  early = true
  constructor(O) {
    this.O = O
    O.tracks = this
    this.J = trams()
    this.g = new Map()
  }
  async add(t) {
    const q = (await this.J)[t.k]
    if (!q || !t.life) return
    const L = (t.life.props ||= {}),
      T = (t.rails = { t: [], p: [] }),
      set = (t.railset = new Map())
    // points of the tracks, metres: x, z, y and [bed, left, right] of the piece that begins there
    for (const [d, run] of q.t || []) {
      const n = d.length / 3,
        P = []
      let x = 0,
        z = 0,
        y = 0,
        r = 0
      for (let i = 0; i < n; i++) {
        x += d[i * 3]
        z += d[i * 3 + 1]
        y += d[i * 3 + 2]
        while (run[r * 4 + 4] <= i) r++
        P.push([t.x0 + x / 100, t.z0 + z / 100, y / 100, run[r * 4 + 1], run[r * 4 + 2] / 20, run[r * 4 + 3] / 20])
      }
      T.t.push(P)
      for (let i = 0; i + 1 < n; i++) {
        const a = P[i],
          b = P[i + 1],
          l = hypot(b[0] - a[0], b[1] - a[1]),
          m = max(1, Math.ceil(l))
        for (let j = 0; j <= m; j++) {
          const u = a[0] + ((b[0] - a[0]) * j) / m,
            v = a[1] + ((b[1] - a[1]) * j) / m,
            k = floor(u / 2) * 16384 + floor(v / 2),
            s = set.get(k)
          s ? s.push(u, v, a[2]) : set.set(k, [u, v, a[2]])
        }
      }
    }
    if (q.s) t.life.setts = q.s
    for (const p of q.p || []) T.p.push(this.platform(t, p))
    this.clear(t, L)
    await this.huts(t)
    // masts: x, z, height of the track, then direction and length of one or two arms
    const M = (L.pole = [...(L.pole || [])])
    for (const m of q.m || [])
      for (let i = 3; i + 1 < m.length; i += 2)
        M.push([t.x0 + m[0] / 100, t.z0 + m[1] / 100, m[i] / 1000, m[i + 1] / 100])
    const w = q.w || [],
      R = (t.life.wires = Array.isArray(t.life.wires) ? [...t.life.wires] : [])
    for (let i = 0; i < w.length; i += 6)
      R.push({
        p: [
          [t.x0 + w[i] / 100, t.z0 + w[i + 1] / 100, w[i + 2] / 100],
          [t.x0 + w[i + 3] / 100, t.z0 + w[i + 4] / 100, w[i + 5] / 100]
        ],
        n: 1,
        sag: 0.03
      })
    if (!R.length) delete t.life.wires
    this.old(t)
  }
  // is a place on the rails (m metres from the middle of a track)
  on(t, x, z, m = 1.6, y = null) {
    const s = t.railset
    if (!s) return false
    const a = floor(x / 2),
      b = floor(z / 2),
      r = Math.ceil(m / 2)
    for (let i = a - r; i <= a + r; i++)
      for (let j = b - r; j <= b + r; j++) {
        const l = s.get(i * 16384 + j)
        if (l)
          for (let k = 0; k < l.length; k += 3)
            if ((l[k] - x) ** 2 + (l[k + 1] - z) ** 2 < m * m && (y === null || abs(l[k + 2] - y) < 1.6)) return true
      }
    return false
  }
  rail(x, z) {
    const t = this.O.tiles.get(floor((x + 1856) / 256) + ',' + floor((z + 1632) / 256))
    return !!t && this.on(t, x, z, 1.7)
  }
  // a platform: nine places along its track, the stopping mark, and its stations with heights; its top becomes solid ground
  platform(t, p) {
    const c = p.q,
      Q = []
    for (let i = 0; i < 9; i++)
      Q.push([
        t.x0 + c[i * 5] / 100,
        t.z0 + c[i * 5 + 1] / 100,
        c[i * 5 + 2] / 100,
        c[i * 5 + 3] / 1000,
        c[i * 5 + 4] / 1000
      ])
    const L = p.e[1] - p.e[0],
      w = p.w / 100,
      s = p.s
    const at = (d, u = 0) => {
      const f = min(7.999, max(0, (d / L) * 8)),
        i = f | 0,
        k = f - i,
        a = Q[i],
        b = Q[i + 1],
        m = (j) => a[j] + (b[j] - a[j]) * k,
        dx = m(3),
        dz = m(4),
        o = d - min(L, max(0, d))
      return [m(0) + dx * o - dz * u * s, m(1) + dz * o + dx * u * s, m(2), dx, dz]
    }
    const S = [0, SLOPE]
    for (let i = 1; i < 8; i++) {
      const d = (L * i) / 8
      if (d > SLOPE + 1 && d < L - SLOPE - 1) S.push(d)
    }
    S.push(L - SLOPE, L)
    const o = { n: p.n, l: p.l, s, d: p.d, w, L, at, S, sh: p.sh, m: p.d > 0 ? L - SLOPE : SLOPE },
      y = (d, u) => {
        const [x, z, h] = at(d, u)
        return d === 0 || d === L ? max(t.height(x, z) - 0.03, h - 0.6) : h + TOP
      }
    o.y = y
    const D = (t.meta.decks ||= [])
    t.meta.decks = D.filter((k) => {
      if (k[0] || k[1]) return true
      let a = 0,
        b = 0,
        n = 0
      for (let i = 3; i < k.length; i += 2) {
        a += k[i]
        b += k[i + 1]
        n++
      }
      a /= n
      b /= n
      const e = Q[4],
        u = (a - e[0]) * e[3] + (b - e[1]) * e[4],
        v = -(a - e[0]) * e[4] + (b - e[1]) * e[3]
      return abs(u) > L * 0.5 || v * s < -1 || v * s > 9
    }) // the plain slab that stood here
    const tri = (a, b, e) => {
      const f = (b[0] - a[0]) * (e[1] - a[1]) - (e[0] - a[0]) * (b[1] - a[1])
      if (abs(f) < 0.02) return
      const A = ((b[2] - a[2]) * (e[1] - a[1]) - (e[2] - a[2]) * (b[1] - a[1])) / f,
        B = ((e[2] - a[2]) * (b[0] - a[0]) - (b[2] - a[2]) * (e[0] - a[0])) / f
      t.meta.decks.push([A, B, a[2] - A * a[0] - B * a[1], a[0], a[1], b[0], b[1], e[0], e[1]])
    }
    for (let i = 0; i + 1 < S.length; i++) {
      const c4 = [
        [S[i], EDGE],
        [S[i + 1], EDGE],
        [S[i + 1], w],
        [S[i], w]
      ].map(([d, u]) => {
        const [x, z] = at(d, u)
        return [x, z, y(d, u)]
      })
      tri(c4[0], c4[1], c4[2])
      tri(c4[0], c4[2], c4[3])
    }
    // shelter, sign and bin as at the stops of the centre: counted back from the stopping mark
    const P = t.life.props,
      a = (d) => {
        const [, , , dx, dz] = at(d)
        return atan2(dz * s, -dx * s)
      },
      put = (k, back, u, turn, ...r) => {
        const d = o.m - p.d * back,
          [x, z] = at(d, u)
        ;(P[k] = [...(P[k] || [])]).push([x, z, turn ?? a(d), ...r])
      }
    if (p.sh) put('tshelter', 13, w - 0.72)
    {
      const e = at(o.m)
      put('sign', 1.4, w - 0.45, atan2(e[3] * p.d, e[4] * p.d) + Math.PI, 'E7')
    }
    put('bin', 9.4, w - 0.5, undefined, 0)
    o.sq = Q
    return o
  }
  // what stood where rails and platforms are now: trees, furniture, parked cars
  clear(t, L) {
    const plat = (x, z, m) =>
        t.rails.p.some((p) => {
          const e = p.sq[4],
            u = (x - e[0]) * e[3] + (z - e[1]) * e[4]
          if (abs(u) > p.L / 2 + m) return false
          const c = p.at(p.L / 2 + u),
            v = (-(x - c[0]) * c[4] + (z - c[1]) * c[3]) * p.s
          return v > 0.5 && v < p.w + m
        }),
      free = (x, z, m) => !this.on(t, x, z, 1.55 + m) && !plat(x, z, m)
    const own = new Set(t.rails.p.length ? ['tshelter'] : [])
    for (const G of [L, t.life.yards || {}, t.life.more || {}])
      for (const k in G)
        if (Array.isArray(G[k]) && k !== 'kids' && !own.has(k))
          G[k] = G[k].filter(
            (v) =>
              !Array.isArray(v) ||
              v[3] === 'E7' ||
              (k === 'bin' && v[3] === 0 && plat(v[0], v[1], 0)) ||
              free(v[0], v[1], k === 'shelter' ? 1.5 : 0.25)
          )
    // fences and railings of bridge ends that would stand across a track
    if (t.life.fence?.length)
      t.life.fence = t.life.fence.flatMap(([k, h, ...p]) => {
        const out = []
        let run = [p[0], p[1]],
          cut = false
        const end = () => {
          if (run.length > 3) out.push([k, h, ...run])
          run = []
        }
        for (let i = 0; i + 3 < p.length; i += 2) {
          const dx = p[i + 2] - p[i],
            dz = p[i + 3] - p[i + 1],
            m = Math.ceil(hypot(dx, dz)) || 1,
            hit = (j) => {
              const x = p[i] + (dx * j) / m,
                z = p[i + 1] + (dz * j) / m
              return this.on(t, x, z, 1.35) && this.on(t, x, z, 1.35, t.ground(x, z))
            }
          let any = false
          for (let j = 0; j <= m && !any; j++) any = hit(j)
          if (!any) {
            if (!run.length) run.push(p[i], p[i + 1])
            run.push(p[i + 2], p[i + 3])
            continue
          }
          cut = true
          for (let j = 0; j <= m; j++) {
            if (hit(j)) end()
            else run.push(p[i] + (dx * j) / m, p[i + 1] + (dz * j) / m)
          }
        }
        if (!cut) return [[k, h, ...p]]
        end()
        return out
      })
    if (t.life.cars) t.life.cars = t.life.cars.filter(([x, z]) => free(x, z, 0.9))
    const T = t.life.trees
    if (T?.length && t.life.nt) {
      const D = new DataView(T.buffer, T.byteOffset, T.length),
        out = new Uint8Array(T.length)
      let o = 0,
        cut = false
      for (let i = 0; i < t.life.nt; i++) {
        const x = t.x0 + D.getUint16(i * 10, true) / 16,
          z = t.z0 + D.getUint16(i * 10 + 2, true) / 16
        if (!free(x, z, 0.5)) continue
        out.set(T.subarray(i * 10, i * 10 + 10), o)
        // branches are cut back so that they stay out of the cars
        const r0 = T[i * 10 + 5]
        let r = r0
        while (r > r0 / 2 && this.on(t, x, z, 1.7 + r / 25)) r -= 5
        out[o + 5] = r
        cut ||= r < r0
        o += 10
      }
      if (cut || o < T.length) {
        t.life.trees = out.subarray(0, o)
        t.life.nt = o / 10
      }
    }
  }
  // The register has the roofs over the platforms as houses, and a few outlines lie across the rails: such houses are left out of the section HOUS (docs/houses.md 6)
  // before anybody builds them. this.cut: what went, for tests.
  async huts(t) {
    const B = t.sec.HOUS,
      J = await this.J,
      Q = []
    if (!B || B.byteLength < 24) return
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (const p of J[t.ti + i + ',' + (t.tj + j)]?.p || []) {
          const c = p.q,
            q = []
          for (let k = 0; k < 9; k++)
            q.push([
              t.x0 + i * 256 + c[k * 5] / 100,
              t.z0 + j * 256 + c[k * 5 + 1] / 100,
              c[k * 5 + 3] / 1000,
              c[k * 5 + 4] / 1000
            ])
          Q.push({ q, w: p.w / 100, s: p.s, h: (p.e[1] - p.e[0]) / 16 + 0.5 })
        }
    const plat = (x, z) =>
      Q.some((p) =>
        p.q.some((e) => {
          const u = (x - e[0]) * e[2] + (z - e[1]) * e[3],
            v = (-(x - e[0]) * e[3] + (z - e[1]) * e[2]) * p.s
          return abs(u) < p.h && v > 0.6 && v < p.w + 0.4
        })
      )
    const D = new DataView(B),
      nh = D.getUint16(8, true),
      no = D.getUint16(10, true),
      nv = D.getUint32(12, true),
      nt = D.getUint32(16, true),
      OO = 24 + nh * 48,
      VO = OO + no * 8,
      TO = VO + nv * 6,
      out = []
    let v0 = 0,
      t0 = 0,
      o0 = 0
    const parts = [[], [], [], []],
      cut = []
    for (let i = 0; i < nh; i++) {
      const o = 24 + i * 48,
        n = D.getUint16(o + 4, true),
        k = D.getUint16(o + 6, true),
        m = D.getUint8(o + 8),
        X = (a) => t.ox + D.getInt16(VO + (v0 + a) * 6, true) / 100,
        Z = (a) => t.oz + D.getInt16(VO + (v0 + a) * 6 + 2, true) / 100
      let near = false
      for (let a = 0; a < n && !near; a++) {
        const x = X(a),
          z = Z(a)
        near = Q.some((p) => p.q.some((e) => abs(e[0] - x) < 24 && abs(e[1] - z) < 24)) || this.on(t, x, z, 14)
      }
      let go = false
      if (near) {
        let A = 0,
          P = 0,
          R = 0,
          len = 0,
          top = 0
        for (let a = 0; a < n; a++) {
          top = max(top, D.getUint16(VO + (v0 + a) * 6 + 4, true) / 100 + 40)
          for (let b = a + 1; b < n && n < 90; b++) len = max(len, hypot(X(a) - X(b), Z(a) - Z(b)))
        }
        for (let a = 0; a < k; a++) {
          const g = [0, 1, 2].map((c) => D.getUint16(TO + (t0 + a) * 6 + c * 2, true)),
            x = g.map(X),
            z = g.map(Z),
            S = abs((x[1] - x[0]) * (z[2] - z[0]) - (x[2] - x[0]) * (z[1] - z[0])) / 2,
            N = min(14, max(2, Math.ceil(Math.sqrt(S))))
          let q = 0,
            c = 0,
            e = 0
          for (let u = 0.5; u < N; u++)
            for (let v = 0.5; u + v <= N; v++) {
              const f = u / N,
                h = v / N,
                w = 1 - f - h,
                a1 = x[0] * w + x[1] * f + x[2] * h,
                b1 = z[0] * w + z[1] * f + z[2] * h
              q++
              if (plat(a1, b1)) c++
              if (this.on(t, a1, b1, 1.35)) e++
            }
          A += S
          if (q) {
            P += (S * c) / q
            R += (S * e) / q
          }
        }
        const y = D.getUint16(o + 12, true) / 100 + 40,
          W = A / (len || 1)
        go = (P > 0.25 * A && W < 5.5) || (P > 0.3 * A && W < 7.5 && D.getUint8(o + 16) < 2)
        if (P > 0.05 * A || R > 0)
          cut.push([
            go,
            X(0).toFixed(0) + ',' + Z(0).toFixed(0),
            'area ' + A.toFixed(0),
            'width ' + W.toFixed(1),
            'on platform ' + (P / A).toFixed(2),
            'on rails m2 ' + R.toFixed(1),
            `y ${y.toFixed(1)}..${top.toFixed(1)}`,
            'storeys ' + D.getUint8(o + 16),
            'kind ' + D.getUint8(o + 9)
          ])
      }
      if (go) out.push(i)
      else {
        parts[0].push([o, 48])
        if (m) parts[1].push([OO + o0 * 8, m * 8])
        parts[2].push([VO + v0 * 6, n * 6])
        parts[3].push([TO + t0 * 6, k * 6])
      }
      v0 += n
      t0 += k
      o0 += m
    }
    if (cut.length) (this.cut ||= {})[t.k] = cut
    if (!out.length) return
    const l = parts.flat(),
      size = 24 + l.reduce((a, b) => a + b[1], 0),
      U = new Uint8Array(B),
      N = new Uint8Array(size),
      E = new DataView(N.buffer),
      sum = (a, w) => a.reduce((c, b) => c + b[1], 0) / w
    N.set(U.subarray(0, 24))
    let at = 24
    for (const [o, n] of l) {
      N.set(U.subarray(o, o + n), at)
      at += n
    }
    E.setUint16(8, nh - out.length, true)
    E.setUint16(10, sum(parts[1], 8), true)
    E.setUint32(12, sum(parts[2], 6), true)
    E.setUint32(16, sum(parts[3], 6), true)
    t.sec.HOUS = N.buffer
  }
  // the compiler had put thin ribbons for the rails and plain slabs for the platforms among the houses: out
  old(t) {
    const b = t.b
    if (!b?.I) return
    const D = new Uint8Array(b.D),
      C = new Uint8Array(b.C),
      I = b.I,
      P = b.P
    let n = 0
    for (let i = 0; i < I.length; i += 3) {
      const v = I[i] * 4,
        s =
          D[v + 2] === 10 &&
          D[v + 3] === 3 &&
          !D[v] &&
          ((C[v] === 120 && C[v + 1] === 118) || (C[v] === 150 && C[v + 1] === 140)),
        f = !s && D[v] === 80 && D[v + 1] === 75 && D[v + 2] === 5 && C[v] === 150 && C[v + 1] === 148
      const c = D[v + 2] === 9 && D[v] < 60,
        g =
          !s &&
          !f &&
          C[v] === 120 &&
          C[v + 1] === 118 &&
          C[v + 2] === 114 &&
          t.rails.p.length &&
          (abs(P[I[i] * 3 + 1] - P[I[i + 1] * 3 + 1]) > 0.05 || abs(P[I[i] * 3 + 1] - P[I[i + 2] * 3 + 1]) > 0.05)
      if (c) {
        let hit = false
        for (let e = 0; e < 3 && !hit; e++) {
          const a = I[i + e] * 3,
            q = I[i + ((e + 1) % 3)] * 3,
            m = Math.ceil(hypot(P[q] - P[a], P[q + 2] - P[a + 2]) / 0.7)
          for (let j = 0; j <= m && !hit; j++) {
            const u = m ? j / m : 0
            hit = this.on(
              t,
              t.ox + P[a] + (P[q] - P[a]) * u,
              t.oz + P[a + 2] + (P[q + 2] - P[a + 2]) * u,
              0.8,
              P[a + 1] - 0.5
            )
          }
        }
        if (hit) continue
      } else if (g) {
        const x = t.ox + (P[I[i] * 3] + P[I[i + 1] * 3] + P[I[i + 2] * 3]) / 3,
          z = t.oz + (P[I[i] * 3 + 2] + P[I[i + 1] * 3 + 2] + P[I[i + 2] * 3 + 2]) / 3,
          y = max(P[I[i] * 3 + 1], P[I[i + 1] * 3 + 1], P[I[i + 2] * 3 + 1])
        if (
          t.rails.p.some((p) => {
            const e = p.sq[4],
              u = (x - e[0]) * e[3] + (z - e[1]) * e[4],
              o = (-(x - e[0]) * e[4] + (z - e[1]) * e[3]) * p.s
            return abs(u) < p.L / 2 + 14 && o > -0.5 && o < p.w + 6 && abs(y - e[2]) < 4
          })
        )
          continue
      }
      if (s || f) {
        const x = t.ox + P[I[i] * 3],
          z = t.oz + P[I[i] * 3 + 2]
        if (s ? this.on(t, x, z, 1.6) : t.rails.p.some((p) => p.sq.some((q) => hypot(q[0] - x, q[1] - z) < 11)))
          continue
      }
      I[n++] = I[i]
      I[n++] = I[i + 1]
      I[n++] = I[i + 2]
    }
    if (n < I.length) b.I = I.slice(0, n)
  }
}

// ---- what is drawn
const bedMat = () =>
  patch(
    new THREE.MeshStandardMaterial({ roughness: 0.9, transparent: true, depthWrite: false }),
    {
      vd: 'attribute vec4 aB; varying vec4 vB;',
      vb: 'vB=aB;',
      vp: 'gl_Position=projectionMatrix*vec4(mvPosition.xyz*(aB.z>5.5?.9935:.9955),1.);',
      fd: 'varying vec4 vB;',
      fm: `vec2 p=vW.xz,gx=dFdx(p),gy=dFdy(p); int k=int(vB.z+.5); float px=sqrt(length(gx)*length(gy))+1e-4,dist=length(vW-cameraPosition),fine=texture2D(tW,p*1.3).b,sq=texture2D(tW,p*3.7).b,mid=texture2D(tW,p*.031+.4).a,bg=texture2D(tW,p*.05).a,a=1.,ro=.9; vec3 c=vec3(.13); vec4 d,n=vec4(0.,0.,.5,1.);
 #ifdef PHOTO
 vec3 ma=macrog(p,gx,gy,.02703),mb=macrog(p.yx+vec2(3.3,9.1),gx.yx,gy.yx,.0885);
 if(k==1){ lay1(p,L_SETT,gx,gy,d,n); c=d.rgb*vec3(.86,.85,.84); ro=max(d.a,.74); }
 else if(k==2){ lay2(p,L_ASPHALT,gx,gy,d,n); c=d.rgb*.80; ro=d.a; }
 else if(k==3){ lay2(p*1.7,L_ASPHALT,gx*1.7,gy*1.7,d,n); c=mix(LM[L_ASPHALT],d.rgb,.45)*vec3(1.62,1.58,1.50); n.xy*=.35; ro=.85; float j=abs(fract(vB.y/4.)-.5)*4.; c*=1.-.45*min(1.,.02/px)*(1.-smoothstep(.01,.01+px,j)); }
 else if(k==4){ lay2(p,L_BALLAST,gx,gy,d,n); c=d.rgb*.92; ro=.95; }
 else if(k==5){ lay2(p,L_LAWN,gx,gy,d,n); c=vec3(.046,.072,.019)*lawnv_(p)*vec3(.92,.96,.86)*clamp(mix(vec3(dot(d.rgb,vec3(.3,.59,.11))/dot(LM[L_LAWN],vec3(.3,.59,.11))),d.rgb/LM[L_LAWN],.6),.3,2.2); ro=.95; }
 c*=mix(1.,n.w,.75)*max(.4,1.+(ma.r+mb.r-1.)*.6);
 #else
 c=k==1?vec3(.15):k==2?vec3(.075):k==3?vec3(.17):k==4?vec3(.17,.15,.13):vec3(.07,.10,.03); c*=.8+.4*fine;
 #endif
 if(k<6){ float rr=(fine-.5)*.30+(mid-.5)*.4; a=k>3?smoothstep(.02,.20,vB.w+rr*.5):smoothstep(0.,.02+px,vB.w); 
  if(k==4){ float s=abs(fract(vB.y/.65)-.5)*.65,u=abs(vB.x),w=max(px,.004),sl=(1.-smoothstep(.115,.115+w,s))*(1.-smoothstep(1.14,1.14+w,u)),fade=smoothstep(60.,25.,dist); sl*=mix(.0,1.,smoothstep(.30,.52,fine*.55+sq*.25+.35*(1.-smoothstep(.0,.09,abs(u-.746)-.12))+.12)); c=mix(c,vec3(.205,.198,.186)*(.72+.45*sq),sl*mix(.55,1.,fade)); n.xy*=1.-sl; c*=1.-.30*(1.-smoothstep(.02,.10,abs(u-.746))); c=mix(c,c*vec3(1.05,.84,.70),.45*(1.-smoothstep(.05,.45,abs(u-.746)))); }
  else if(k!=5) c*=1.-.18*(1.-smoothstep(.05,.30,abs(abs(vB.x)-.746)));
  gN=normalize(gN+vec3(n.x,0.,n.y)*(k==2?.5:.85)/(1.+dist*.012)); }
 else if(k==6){ c=vec3(.30,.29,.275)*(.8+.35*sq); ro=.32; gM=.65; } // the head of a rail, worn bright
 else { c=mix(vec3(.050,.040,.034),vec3(.078,.060,.048),fine)*(.75+.4*sq); c*=1.-.55*smoothstep(.22,.34,vB.w)*(1.-smoothstep(.62,.72,vB.w)); c=mix(c,vec3(.16,.155,.15),smoothstep(.84,.96,vB.w)*.7); ro=.8; } // its rusty side
 float wt=uWet*(1.-uSnow); if(k<6){ c*=1.-mix(.35,.5,uNight)*wt*(k==5?.4:1.); ro=mix(ro,k==5?.6:.34,wt); }
 if(uSnow>.01){ float sn=smoothstep(.25,.75,mid*.6+fine*.5),x=abs(abs(vB.x)-.746); vec3 br=mix(vec3(.070,.055,.044),vec3(.24,.21,.18),fine); if(k<6){ vec3 w=mix(br,vec3(.80,.84,.90)*(.85+.15*mid),k==2||k==1?smoothstep(.1,.45,x-.05+(sn-.5)*.3)*.75:smoothstep(.04,.16,x+(sn-.5)*.1)); c=mix(c,w,uSnow*(k>3?.93:.82)); ro=mix(ro,.75,uSnow); } else if(k==7) c=mix(c,vec3(.55,.56,.58),uSnow*.4*fine); }
 gR=ro; diffuseColor.rgb=c; diffuseColor.a=a*smoothstep(460.,340.,dist); gE=c*lampL(vW,0.);`
    },
    'trambed'
  )

export class Rails {
  name = 'rails'
  constructor(O) {
    this.O = O
    this.t = 0
    this.mat = bedMat()
    this.mat.forceSinglePass = true
    this.cross = new Crossings(O)
  }
  pool(s) {
    const g = new THREE.BufferGeometry()
    for (const [k, n] of [
      ['position', 3],
      ['normal', 3],
      ['aB', 4]
    ])
      g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(3 * n), n))
    g.setIndex([0, 1, 2])
    const m = new THREE.Mesh(g, this.mat)
    m.receiveShadow = true
    s.add(m)
  }
  async add(t) {
    const T = t.rails
    if (!T) return
    const W = this.O.W,
      bed = { P: [], N: [], B: [], I: [], J: [] },
      rl = { P: [], N: [], R: [], I: [] },
      ox = t.ox,
      oz = t.oz,
      D = []
    for (const P of T.t) {
      const n = P.length,
        d = [0]
      for (let i = 1; i < n; i++) d.push(d[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
      for (let i = 0; i < n; i++) {
        const a = P[max(0, i - 1)],
          b = P[min(n - 1, i + 1)],
          l = hypot(b[0] - a[0], b[1] - a[1]) || 1
        D[i] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
      }
      const g = (i, u, h, low) => {
        const q = P[i],
          e = D[i],
          x = q[0] - e[1] * u,
          z = q[1] + e[0] * u,
          y = low ? t.height(x, z) : t.ground(x, z, q[2] - 1.1)
        return [x - ox, low ? y - 0.1 : (y < q[2] + 0.45 ? max(y, q[2] - 0.03) : q[2]) + h, z - oz]
      } // on the ground, or as high as the track where that lies over it
      for (let i = 0; i + 1 < n; i++) {
        const [, , , k, l, r] = P[i]
        if (k) {
          const U = [-l, -0.78, 0.78, r],
            E = [E0(l) ? 0 : 0.6, 0.9, 0.9, E0(r) ? 0 : 0.6],
            o = bed.P.length / 3
          for (const j of [i, i + 1])
            U.forEach((u, c) => {
              bed.P.push(...g(j, u, 0.012))
              bed.N.push(0, 1, 0)
              bed.B.push(u, d[j], k, E[c])
            })
          for (let c = 0; c < 3; c++) bed.I.push(o + c, o + c + 1, o + c + 4, o + c + 1, o + c + 5, o + c + 4)
        }
        // the side of a low bank where the track lies above the ground
        for (const [u, s, w] of [
          [-l, -1, l],
          [r, 1, r]
        ]) {
          if (!E0(w)) continue
          const a = g(i, u, 0.012),
            b = g(i + 1, u, 0.012),
            c = g(i, u + s * 0.25, 0, 1),
            f = g(i + 1, u + s * 0.25, 0, 1)
          if ((a[1] - c[1] < 0.22 && b[1] - f[1] < 0.22) || a[1] - c[1] > 1.6 || b[1] - f[1] > 1.6) continue
          const o = bed.P.length / 3,
            e = D[i]
          for (const [q, y] of s > 0
            ? [
                [a, 0],
                [c, 1],
                [f, 1],
                [b, 0]
              ]
            : [
                [c, 1],
                [a, 0],
                [b, 0],
                [f, 1]
              ]) {
            bed.P.push(...q)
            bed.N.push(-e[1] * s * 0.8, 0.6, e[0] * s * 0.8)
            bed.B.push(u, d[i], k === 4 || k === 5 ? k : 3, 0.6)
          }
          bed.I.push(o, o + 1, o + 2, o, o + 2, o + 3)
        }
        if (k === 4)
          for (const s of [-0.746, 0.746]) {
            const e = D[i],
              R0 = i && P[i - 1][3] !== 4 ? 0.02 : RISE,
              R1 = i + 2 < n && P[i + 1][3] !== 4 ? 0.02 : RISE,
              A = [i, i + 1].map((j) => {
                const c = g(j, s, 0),
                  h = P[j]
                c[1] = max(c[1], h[2] - 0.05)
                return c
              }),
              q = (a, b, ya, yb, nx, ny, nz, m) => {
                const o = bed.P.length / 3
                for (const [j, u, y] of [
                  [0, a, ya],
                  [1, a, ya],
                  [1, b, yb],
                  [0, b, yb]
                ].map(([j, u, y]) => [j, u, y === RISE ? (j ? R1 : R0) : y])) {
                  const f = D[i + j]
                  bed.P.push(A[j][0] - f[1] * u, A[j][1] + y, A[j][2] + f[0] * u)
                  bed.N.push(nx, ny, nz)
                  bed.B.push(s, d[i + j], m, y > 0.019 ? 1 : 0)
                }
                bed.J.push(o, o + 1, o + 2, o, o + 2, o + 3)
              }
            q(-0.07, -0.07, 0, 0.02, 0, 1, 0, 7)
            q(-HEAD, -HEAD, 0, RISE, e[1], 0, -e[0], 7)
            q(HEAD, HEAD, 0, RISE, -e[1], 0, e[0], 7)
            q(-HEAD, HEAD, RISE, RISE, 0, 1, 0, 6)
          }
        else
          for (const s of [-1, 1]) {
            const o = rl.P.length / 3
            for (const j of [i, i + 1])
              for (const u of [-0.44, 0.44]) {
                rl.P.push(...g(j, s * 0.746 - s * u, 0.022))
                rl.N.push(0, 1, 0)
                rl.R.push(u, d[j])
              }
            s < 0 ? rl.I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3) : rl.I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3)
          }
      }
    }
    for (const i of bed.J) bed.I.push(i) // the strip writes no depth: first all beds, then the rails
    await this.O.pause()
    if (t.dead) return
    const own = (t.railm = []),
      mesh = (q, at, mat, name, order) => {
        if (!q.I.length) return
        const G = new THREE.BufferGeometry()
        G.setAttribute('position', new THREE.Float32BufferAttribute(q.P, 3))
        G.setAttribute('normal', new THREE.Float32BufferAttribute(q.N, 3))
        for (const [k, v, n] of at) G.setAttribute(k, new THREE.Float32BufferAttribute(v, n))
        G.setIndex(q.I)
        G.computeBoundingSphere()
        const m = new THREE.Mesh(G, mat)
        m.position.set(ox, 0, oz)
        m.updateMatrix()
        m.matrixAutoUpdate = false
        m.receiveShadow = true
        m.name = name
        if (order) {
          m.renderOrder = order
          m.userData.treatAsOpaque = true
        }
        m.visible = false
        own.push(m)
        return m
      }
    mesh(bed, [['aB', bed.B, 4]], this.mat, 'outer tram bed', -2)
    if (W.tramway?.rail[0]) mesh(rl, [['aR', rl.R, 2]], W.tramway.rail[0].material, 'outer rails', -1)
    const K = { P: [], N: [], C: [], Q: [], I: [] }
    for (const p of T.p) this.platform(t, p, K)
    if (W.tramway?.kerb)
      mesh(
        K,
        [
          ['aP', K.C, 1],
          ['aQ', K.Q, 2]
        ],
        W.tramway.kerb.material,
        'outer platforms',
        0
      )
  }
  // top, edge stone, the ribbed strip behind it, and the kerb at the back
  platform(t, p, K) {
    const { at, S, s, w, y } = p,
      V = (d, u, h) => {
        const [x, z] = at(d, u)
        return [x - t.ox, h, z - t.oz, d, u]
      },
      add = (a, b, c, d, n, k) => {
        const o = K.P.length / 3
        for (const q of [a, b, c, d]) {
          K.P.push(q[0], q[1], q[2])
          K.N.push(...n)
          K.C.push(k)
          K.Q.push(q[3], q[4])
        }
        K.I.push(o, o + 1, o + 2, o, o + 2, o + 3)
      },
      quad = (a, b, c, d, n, k) => (s > 0 ? add(a, d, c, b, n, k) : add(a, b, c, d, n, k)),
      low = (d, u) => {
        const [x, z] = at(d, u)
        return t.height(x, z) - 0.2
      },
      in_ = EDGE + 0.32
    for (let i = 0; i + 1 < S.length; i++) {
      const a = S[i],
        b = S[i + 1],
        r = !i || i === S.length - 2,
        [, , ya, dx, dz] = at(a),
        yb = at(b)[2],
        n = [dz * s, 0, -dx * s],
        T = (u, v, k, h = 0) =>
          quad(V(a, u, y(a, u) + h), V(b, u, y(b, u) + h), V(b, v, y(b, v) + h), V(a, v, y(a, v) + h), [0, 1, 0], k)
      T(in_, w, 4)
      T(EDGE, in_, 1)
      if (!r) T(in_ + 0.28, in_ + 0.58, 2, 0.006)
      quad(
        V(a, EDGE, min(ya - 0.12, y(a, EDGE))),
        V(b, EDGE, min(yb - 0.12, y(b, EDGE))),
        V(b, EDGE, y(b, EDGE)),
        V(a, EDGE, y(a, EDGE)),
        n,
        0
      )
      quad(
        V(b, w, y(b, w)),
        V(a, w, y(a, w)),
        V(a, w, min(low(a, w), y(a, w))),
        V(b, w, min(low(b, w), y(b, w))),
        [-n[0], 0, -n[2]],
        0
      )
    }
  }
  show(t) {
    for (const m of t.railm || []) this.O.group.add(m)
    this.t = 0
  }
  hide(t) {
    for (const m of t.railm || []) {
      m.removeFromParent()
      m.geometry.dispose()
    }
    t.railm = null
  }
  update(p) {
    if (this.t & 1 && this.O.G.traffic?.ride)
      for (const t of this.O.tiles.values()) if (t.nets?.shown && t.crossed !== t.nets && this.cross.show(t)) break
    if (this.t-- > 0) return
    this.t = 10
    const c = this.O.cam.position
    for (const t of this.O.tiles.values())
      if (t.railm && t.state === 'shown') {
        const d = near2(t, c),
          v = d < (QUAL.low ? 320 : 440)
        for (const m of t.railm) m.visible = v
      }
  }
}
