// Streets and paths of the outer tiles join the nets of the centre (actors.js Net) and leave them again.
// A joint is known by its place, so pieces of different tiles and of the centre meet by themselves. What depends on the nets goes along in small steps:
// the rules at junctions, the bus routes and stops, the grids of the walkers and riders, the list of carriageways nobody stands on, the kerbs that wheels knock on.
import { Rules } from '../trafficrules.js'
import { busRoute } from '../buses.js'
import { cycle } from '../crowdride.js'
import { GATES } from './gates.js'
import { Flow, kind, speed, RANK, WAY } from './flow.js'
const abs = Math.abs,
  floor = Math.floor,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  wrap = (a) => a - Math.round(a / 6.283185307) * 6.283185307
export const pid = (x, z) => Math.round((x + 12096) * 10) * 262144 + Math.round((z + 5216) * 10)
const NONE = []
const put = (m, k, v) => {
    const l = m.get(k)
    l ? l.push(v) : m.set(k, [v])
  },
  out = (m, k, f) => {
    const l = m.get(k)
    if (!l) return
    const n = l.filter(f)
    n.length ? m.set(k, n) : m.delete(k)
  }
const cell = (e) => floor(e.p[0][0] / 80) + ',' + floor(e.p[0][1] / 80)
export class Nets {
  name = 'nets'
  constructor(O) {
    this.O = O
    this.W = O.W
    this.on = false
    this.cut = new Set()
    O.nets = this
    O.W.street = (x, z, m) => this.on && !O.W.core(x, z) && this.road(x, z, m)
    O.W.under = (x, z) => this.under(x, z)
    // the ground uses up the picture with gravel and paving stones: kept until the surfaces for the steps are read from it
    const g = O.ground,
      a = g.add
    g.add = function (t) {
      t.msc = t.sec.MISC
      return a.call(this, t)
    }
  }
  async wait() {
    if (!(await this.O.came)) return new Promise(() => {})
    const { traffic: T, people: P, crowd, crash } = this.O.G
    Object.assign(this, { T, P, F: crowd.folk, crash })
    for (const N of [T.net, P.net]) {
      // the numbers of the centre's joints become places
      const E = N.e
      N.out.clear()
      N.inn = new Map()
      N.no = 1e6
      for (const e of E) {
        e.a = pid(...e.p[0])
        e.b = pid(...e.p[e.p.length - 1])
        put(N.out, e.a, e)
        put(N.inn, e.b, e)
      }
      N.lv?.clear()
      N.adj = null
    }
    for (const c of T.cars) {
      T.rules?.leave(c)
      c.n2 = null
      if (c.nx && !c.e) c.nx = null
    }
    T.rules = new Rules(T, this.W)
    T.routes ||= busRoute(T)
    T.rules.serve({}, {}, 0, 0)
    this.F.roadsAt(0, 0)
    this.lost = []
    T.flow = this.flow = new Flow(this)
    this.W.sigs = (x, z) => this.lights(x, z)
    const g = { k: 'gate', life: { ...GATES, gate: GATES.cut }, sec: {}, x0: 1e7, z0: 1e7, ti: 1e4, tj: 1e4 }
    for (const e of T.net.e) if (!e.q.t) this.signs(e)
    for (const [n, x] of T.rules.cross) {
      x.inn = T.net.inn.get(n)
      x.sig = x.inn?.some((e) => e.sg)
    }
    await this.add(g)
    this.show(g) // the way from the old net of the centre to its border: always there
    this.on = true
  }
  // ---- one tile
  // edges of actors.js Net without joining them to anything
  edges(N, L, k) {
    const q0 = Object.create(Object.getPrototypeOf(N))
    q0.e = []
    q0.out = new Map()
    for (const q of L) {
      const p = []
      for (let i = 0; i + 1 < q.p.length; i += 2) p.push([q.p[i], q.p[i + 1]])
      if (p.length < 2 || q.t) continue
      const [a, b] = q.j || [pid(...p[0]), pid(...p[p.length - 1])]
      if (!(q.o < 0)) q0.add(q, p, a, b)
      if (!(q.o > 0)) q0.add(q, p.slice().reverse(), b, a)
    }
    for (const e of q0.e) e.ot = k
    return q0.e
  }
  async add(t) {
    const { T, P, O } = this,
      L = t.life,
      R = this.trim('roads', L.roads)
    for (const q of R) {
      q.k = kind(q)
      this.lanes(q)
    }
    const r = this.edges(T.net, R, t.k),
      w = this.edges(P.net, [...this.trim('walk', L.walk), ...this.verges(R, L.walk || [])], t.k)
    for (const e of r) {
      const p = e.p,
        n = p.length - 1
      e.out = Math.atan2(p[n][0] - p[n - 1][0], p[n][1] - p[n - 1][1])
      e.in = Math.atan2(p[1][0] - p[0][0], p[1][1] - p[0][1])
      e.rk = RANK[e.q.k]
      e.f = e.f0 = WAY[e.q.k]
      e.vm = speed(e.q)
      this.bends(T.net, e)
    }
    await O.pause()
    const rows = [],
      knock = []
    for (const q of [...R, ...(L.tram || [])])
      for (let i = 0; i + 3 < q.p.length; i += 2) {
        const [a, b, c, d] = [q.p[i], q.p[i + 1], q.p[i + 2], q.p[i + 3]]
        rows.push([a, b, c, d, q.w ? q.w / 2 + 0.8 : 2.3, q.w ? q : null])
        if (q.w) knock.push([a, b, c - a, d - b, (c - a) ** 2 + (d - b) ** 2 || 1, q.w / 2])
      }
    t.nets = { r, w, rows, knock, keys: [], kk: [] }
    if (t.sec.CLAS) {
      const M = t.msc
      t.nets.surf = await O.work('nets.surface', t.sec.CLAS, M || null)
    }
    t.msc = null
  }
  // The centre has its own ways up to its last joint before the border; what a tile brings of the same way again is cut off there, or cars would drive in each other.
  trim(k, L) {
    const M = this.W.meta,
      x0 = -1856,
      z0 = -1632,
      x1 = 1984,
      z1 = 1440,
      out = []
    this.rim ||= {}
    const E = (this.rim[k] ||= M[k]
      .filter((q) => {
        for (let i = 0; i + 1 < q.p.length; i += 2)
          if (Math.min(q.p[i] - x0, x1 - q.p[i], q.p[i + 1] - z0, z1 - q.p[i + 1]) < 500) return true
        return false
      })
      .map((q) => {
        let a = 1e9,
          b = -1e9,
          c = 1e9,
          d = -1e9
        for (let i = 0; i + 1 < q.p.length; i += 2) {
          a = Math.min(a, q.p[i])
          b = Math.max(b, q.p[i])
          c = Math.min(c, q.p[i + 1])
          d = Math.max(d, q.p[i + 1])
        }
        return [q.p, a - 1, b + 1, c - 1, d + 1]
      }))
    const on = (x, z) => {
      const l = []
      for (const e of E) {
        if (x < e[1] || x > e[2] || z < e[3] || z > e[4]) continue
        const p = e[0]
        for (let i = 0; i + 3 < p.length; i += 2) {
          const dx = p[i + 2] - p[i],
            dz = p[i + 3] - p[i + 1],
            f = clamp(((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1)
          if (Math.hypot(x - p[i] - dx * f, z - p[i + 1] - dz * f) < 0.8) {
            l.push(p)
            break
          }
        }
      }
      return l
    }
    const head = (p) => {
      // the points from the start on that lie on one way after the other of the centre
      let l = on(...p[0]),
        k = 0
      if (!l.length) return p
      for (; k + 1 < p.length; k++) {
        const [a, b] = p[k],
          [c, d] = p[k + 1],
          n = Math.ceil(Math.hypot(c - a, d - b) / 6),
          h = on(c, d)
        let ok = h.length > 0
        for (let i = 1; ok && i < n; i++) ok = on(a + ((c - a) * i) / n, b + ((d - b) * i) / n).length > 0
        if (!ok) break
        l = h
      }
      if (k + 1 >= p.length) return null
      const [a, b] = p[k],
        [c, d] = p[k + 1],
        L = Math.hypot(c - a, d - b) || 1
      let best = null,
        bs = -0.5
      for (const q of l)
        for (const i of [0, q.length - 2]) {
          const x = q[i] - a,
            z = q[i + 1] - b,
            u = (x * (c - a) + z * (d - b)) / L
          if (u > bs && u < L + 0.5 && abs(x * (d - b) - z * (c - a)) / L < 0.8) {
            bs = u
            best = [q[i], q[i + 1]]
          }
        }
      if (!best || (!k && bs < 1)) return p
      const r = p.slice(k + 1)
      if (Math.hypot(r[0][0] - best[0], r[0][1] - best[1]) < 0.5) r.shift()
      return r.length ? [best, ...r] : null
    }
    for (const q of L || []) {
      const n = q.p.length
      let hit = false
      for (let i = 0; i + 1 < n && !hit; i += 2) hit = q.p[i] > x0 && q.p[i] < x1 && q.p[i + 1] > z0 && q.p[i + 1] < z1
      if (!hit || q.t) {
        out.push({ ...q })
        continue
      }
      const p = []
      for (let i = 0; i + 1 < n; i += 2) p.push([q.p[i], q.p[i + 1]])
      let r = head(p)
      if (r) {
        r.reverse()
        r = head(r)
        r?.reverse()
      }
      if (r && r.length > 1)
        out.push(
          r.length === p.length && r[0] === p[0] && r[r.length - 1] === p[p.length - 1]
            ? { ...q }
            : { ...q, p: r.flat() }
        )
    }
    return out
  }
  // Quiet streets without a pavement or path beside them: people walk along their edge. The joints are those of the street.
  verges(R, W) {
    const C = new Set(),
      key = (x, z) => floor(x / 9) * 65536 + floor(z / 9),
      near = (x, z) => {
        for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (C.has(key(x + i * 9, z + j * 9))) return true
        return false
      },
      out = []
    for (const q of W)
      for (let i = 0; i + 3 < q.p.length; i += 2) {
        const [a, b, c, d] = [q.p[i], q.p[i + 1], q.p[i + 2], q.p[i + 3]],
          n = Math.ceil(Math.hypot(c - a, d - b) / 7) || 1
        for (let k = 0; k <= n; k++) C.add(key(a + ((c - a) * k) / n, b + ((d - b) * k) / n))
      }
    for (const q of R) {
      if (!/[rl]/.test(q.k) || q.o || q.p.length < 4) continue
      const p = q.p,
        n = p.length / 2
      let hit = 0,
        all = 0
      for (let i = 0; i + 1 < n; i++) {
        const m = Math.max(1, Math.round(Math.hypot(p[i * 2 + 2] - p[i * 2], p[i * 2 + 3] - p[i * 2 + 1]) / 12))
        for (let k = 0; k < m; k++) {
          all++
          const f = (k + 0.5) / m
          if (near(p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * f, p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * f)) hit++
        }
      }
      if (hit > all * 0.4) continue
      const s = abs(Math.round(p[0] + p[1])) & 1 ? 1 : -1,
        d = Math.max(q.w / 2 + 0.3, clamp(q.w / 4 - 0.4, 0.9, 1.8) + 1.25) * s,
        P = []
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1),
          b = Math.min(n - 1, i + 1),
          dx = p[b * 2] - p[a * 2],
          dz = p[b * 2 + 1] - p[a * 2 + 1],
          l = Math.hypot(dx, dz) || 1
        P.push(+(p[i * 2] - (dz / l) * d).toFixed(2), +(p[i * 2 + 1] + (dx / l) * d).toFixed(2))
      }
      out.push({ w: 0.8, n: '', ver: 1, p: P, j: [pid(p[0], p[1]), pid(p[n * 2 - 2], p[n * 2 - 1])] })
    }
    return out
  }
  // where the cars drive, metres to the right of the line: [left lane, right lane]
  lanes(q) {
    const w = q.w,
      k = q.k
    q.two = 0
    if (k === 'm') {
      q.ln = w > 13.5 ? [0, 3.6] : [-1.8, 1.8]
      q.two = 1
    } else if (k === 'n') {
      q.ln = w > 9.8 ? [-1.8, 1.8] : [0, 0]
      q.two = w > 9.8 ? 1 : 0
    } else if (q.o) {
      if (w > 6.9 && /[pst]/.test(k)) {
        const l = Math.min(1.8, w / 4 - 0.15)
        q.ln = [-l, l]
        q.two = 1
      } else q.ln = [0, 0]
    } else if (w > 12.8 && /[ps]/.test(k)) {
      q.ln = [1.9, Math.min(5.6, w / 2 - 1.9)]
      q.two = 1
    } else {
      const l = /[psn]/.test(k)
        ? clamp(w / 4 + 0.05, 1.3, 1.9)
        : /[tu]/.test(k) && w > 6.4
          ? clamp(w / 4 - 0.12, 1.4, 1.85)
          : clamp(w / 4 - 0.4, 0.9, 1.8)
      q.ln = [l, l]
    } // in quiet streets they keep nearer to the middle, past the parked cars
    if (!q.two) q.ln[1] = q.ln[0]
  }
  // how fast one can go through the bends of a street: [metres along it, m/s], and whether it is part of a roundabout
  bends(N, e) {
    const a = {},
      v0 = e.q.v / 3.6,
      L = []
    let sum = 0
    const dir = (d) => {
      N.at(e, clamp(d, 0, e.L), a)
      return Math.atan2(a.dx, a.dz)
    }
    for (let i = 2; i < e.p.length; i++)
      sum += wrap(
        Math.atan2(e.p[i][0] - e.p[i - 1][0], e.p[i][1] - e.p[i - 1][1]) -
          Math.atan2(e.p[i - 1][0] - e.p[i - 2][0], e.p[i - 1][1] - e.p[i - 2][1])
      )
    if (e.q.o && e.L < 90 && !/[mn]/.test(e.q.k) && sum / e.L > 0.016 && sum > 0.12) {
      e.rb = 1
      e.rk = 9
    }
    if (e.L > 14)
      for (let s = 6; s < e.L - 4; s += 6) {
        const t = abs(wrap(dir(s + 8) - dir(s - 8))),
          g = Math.min(e.L, s + 8) - Math.max(0, s - 8),
          v = Math.sqrt((2.4 * g) / Math.max(t, 1e-4))
        if (v < v0) L.push([s, Math.max(2.6, v)])
      }
    else if (e.rb) L.push([0, 6])
    if (L.length) e.lim = L
  }
  show(t) {
    const { T, P, F, W } = this,
      q = t.nets
    if (!q) return
    q.shown = true
    const N = T.net
    this.join(N, q.r)
    this.join(P.net, q.w)
    for (const g of t.life.gate || [])
      try {
        this.split(g)
      } catch (e) {
        this.O.bad('nets.gate', t, e)
      }
    for (const e of q.w) {
      put(P.gr, cell(e), e)
      if (F.ride && cycle(e) && e.L > 5) put(F.ride.gr, cell(e), e)
    }
    const at = new Set()
    for (const e of q.r) {
      at.add(e.a)
      at.add(e.b)
    }
    for (const n of at) this.node(n)
    for (const s of q.rows) {
      const x0 = Math.min(s[0], s[2]) - 8,
        x1 = Math.max(s[0], s[2]) + 8,
        z0 = Math.min(s[1], s[3]) - 8,
        z1 = Math.max(s[1], s[3]) + 8
      for (let u = floor(x0 / 40); u <= floor(x1 / 40); u++)
        for (let v = floor(z0 / 40); v <= floor(z1 / 40); v++) {
          const k = u + ',' + v
          put(F.rg, k, s)
          s.t = t.k
          q.keys.push(k)
        }
    }
    // streets of a tile that begin in the centre: what stands in their lanes there makes way (solids.js does it once for its own streets)
    const G = this.O.G?.solids
    if (G?.state === 'ready')
      for (const e of q.r) if (W.core(...e.p[0]) || W.core(...e.p[e.p.length - 1])) G.lanes(e, N)
    if (this.crash.rg)
      for (const s of q.knock) {
        const R = s[5] + 4
        s.t = t.k
        for (
          let u = floor((Math.min(s[0], s[0] + s[2]) - R) / 16);
          u <= floor((Math.max(s[0], s[0] + s[2]) + R) / 16);
          u++
        )
          for (
            let v = floor((Math.min(s[1], s[1] + s[3]) - R) / 16);
            v <= floor((Math.max(s[1], s[1] + s[3]) + R) / 16);
            v++
          ) {
            const k = (u + 512) * 4096 + v + 512
            put(this.crash.rg, k, s)
            q.kk.push(k)
          }
      }
    for (const o of this.round(t)) if (o !== t && o.nets) for (const e of o.nets.w) e.xr = undefined // their crossings may lead over the new streets
    // buses: the main streets, and every street with a stop
    const B = T.routes
    for (const e of q.r)
      if (e.q.w > 5.5 && /[pst]/.test(e.q.k) && e.q.v < 65) {
        B.ok.add(e)
        if (e.L > 25) B.list.push(e)
      }
    q.stops = (t.life.stops || []).map((s) => ({ s, k: t.k }))
    this.lost = this.lost.filter((s) => !this.stop(s))
    for (const s of q.stops) if (!this.stop(s)) this.lost.push(s)
    const b = window.G?.birds
    if (b)
      for (const [k, v] of b.cells)
        if (v === 2) {
          const [i, j] = k.split(',')
          if (floor((i * 70 + 35 - t.x0) / 256) === 0 && floor((j * 70 + 35 - t.z0) / 256) === 0) b.cells.delete(k)
        }
    this.flow.dirty = true
    this.flow.ver++
    void W
  }
  // paths that lead through a house: nobody walks there
  shut(E) {
    const { P, F } = this,
      H = new Set(E)
    this.part(P.net, H)
    for (const e of E) {
      out(P.gr, cell(e), (o) => o !== e)
      if (F.ride) out(F.ride.gr, cell(e), (o) => o !== e)
    }
    for (const l of [P.p, F.ride?.l || []])
      for (const c of l) {
        if (H.has(c.e)) c.e = null
        if (H.has(c.nx)) c.nx = null
      }
  }
  hide(t) {
    const { T, P, F } = this,
      q = t.nets
    t.nets = null
    if (!q?.shown) return
    const G = new Set(q.r),
      H = new Set(q.w)
    for (const c of T.cars) {
      if (c.e && G.has(c.e)) this.flow.off(c)
      if (c.nx && G.has(c.nx)) c.nx = null
      if (c.n2 && G.has(c.n2)) c.n2 = null
      if (c.jn && (G.has(c.jn.n) || G.has(c.jn.e))) T.rules.leave(c)
      if (c.atS && G.has(c.atS[0])) c.atS = null
    }
    this.part(T.net, G)
    this.part(P.net, H)
    const at = new Set()
    for (const e of q.r) {
      at.add(e.a)
      at.add(e.b)
      e.cars.length = 0
      T.routes.ok.delete(e)
      T.routes.at.delete(e)
      T.rules.stops.delete(e)
    }
    for (const n of at) this.node(n)
    T.routes.list = T.routes.list.filter((e) => !G.has(e))
    this.lost = this.lost.filter((s) => s.k !== t.k)
    for (const o of this.round(t))
      for (const s of o.nets?.stops || [])
        if (s.e && G.has(s.e)) {
          s.e = null
          this.lost.push(s)
        }
    for (const e of q.w) {
      out(P.gr, cell(e), (o) => o !== e)
      if (F.ride) out(F.ride.gr, cell(e), (o) => o !== e)
    }
    for (const l of [P.p, F.ride?.l || []])
      for (const c of l) {
        if (c.e && H.has(c.e)) c.e = null
        if (c.nx && H.has(c.nx)) c.nx = null
      }
    const no = (s) => s.t !== t.k
    for (const k of new Set(q.keys)) out(F.rg, k, no)
    for (const k of new Set(q.kk)) out(this.crash.rg, k, no)
    this.flow.dirty = true
    this.flow.ver++
  }
  round(t) {
    const L = []
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++) {
        const o = this.O.tiles.get(t.ti + i + ',' + (t.tj + j))
        if (o && o.state === 'shown') L.push(o)
      }
    return L
  }
  // ---- the graph
  join(N, E) {
    N.e = N.e.concat(E)
    const seen = new Set()
    for (const e of E) {
      e.id = N.no++
      put(N.out, e.a, e)
      put(N.inn, e.b, e)
      N.lv?.delete(e.a)
      N.lv?.delete(e.b)
      if (N.adj && !seen.has(e.q)) {
        seen.add(e.q)
        put(N.adj, e.b, { e, rev: false })
        put(N.adj, e.a, { e, rev: true })
      }
    }
  }
  part(N, G) {
    N.e = N.e.filter((e) => !G.has(e))
    for (const e of G) {
      for (const [m, k] of [
        [N.out, e.a],
        [N.inn, e.b]
      ])
        out(m, k, (o) => o !== e)
      if (N.adj) {
        out(N.adj, e.a, (o) => o.e !== e)
        out(N.adj, e.b, (o) => o.e !== e)
      }
      N.lv?.delete(e.a)
      N.lv?.delete(e.b)
    }
  }
  // what happens at one joint: junction, merging lanes of a motorway, end of a street (trafficrules.js Rules)
  node(n) {
    const { T } = this,
      R = T.rules,
      N = T.net,
      l = N.inn.get(n) || [],
      o = N.out.get(n) || [],
      q = new Set()
    for (const e of l) q.add(e.q)
    for (const e of o) q.add(e.q)
    let x = R.cross.get(n) || null
    if (q.size > 2 || l.length > 2) {
      x ||= { l: [], w: 6 }
      x.w = Math.max(...[...q].map((k) => k.w))
      x.inn = l
      R.cross.set(n, x)
    } else if (x) {
      for (const j of x.l) j.c.jn = null
      R.cross.delete(n)
      x = null
    }
    for (const e of [...l, ...o]) if (!e.q.t) this.signs(e)
    if (x) x.sig = l.some((e) => e.sg)
    const mw = !!x && [...q].every((k) => k.k === 'm' || k.k === 'n')
    for (const e of [...l, ...o]) e.in_ = undefined
    for (const e of l) {
      e.x = mw ? null : x
      {
        const z =
          l.length > 1 &&
          l.filter((f) => f !== e && f.q !== e.q && (mw || ((f.ot || e.ot) && abs(wrap(f.out - e.out)) < 0.6)))
        e.zip = z && z.length ? z : null
      }
      if (e.x) {
        let w = 0
        for (const f of [...l, ...o]) if (f.q !== e.q && abs(Math.sin(f.in - e.out)) > 0.5) w = Math.max(w, f.q.w)
        e.stop = clamp(w / 2 + 3.2, 5, 11.5)
      }
      if (e.sg) e.stop = Math.max(e.x ? e.stop : 3, e.sg)
      if (e.ot) e.f = o.some((f) => f.q !== e.q) || !o.length ? e.f0 : e.f0 * 0.1
    } // a dead end draws few cars
    this.joint(l, o)
  }
  // Where the lanes of one piece run on in the next: e.o0 and e.o1 are the places of the lanes at its start and end (drive.js side()).
  // A street of its own carriageway gives way to one with two directions, a wide one to a narrow one, a ramp comes from and goes to the right lane.
  joint(l, o) {
    const T = this.T,
      at = (e) => [T.lane(e.q, 0), T.lane(e.q, 1)],
      pick = (e, L, end) => {
        let b = null,
          s = 0.75
        for (const f of L) {
          if (f.q.t || (f.q === e.q && (end ? f.b === e.a : f.a === e.b))) continue
          const a =
            abs(end ? wrap(f.in - e.out) : wrap(e.in - f.out)) -
            (f.q.n && f.q.n === e.q.n ? 0.25 : 0) -
            (f.q.k === e.q.k ? 0.15 : 0)
          if (a < s) {
            s = a
            b = f
          }
        }
        return b
      }
    const meet = (a, b, end) => {
      if (!b) return null
      const B = at(b),
        A = at(a),
        oa = !!a.q.o,
        ob = !!b.q.o
      if (!b.ot) return B
      if (!oa && ob) return null
      if (oa && !ob) return B
      const same = pick(b, end ? l : o, !end) === a
      if (same)
        return oa && a.q.two && !b.q.two ? B : oa && !a.q.two && b.q.two ? null : [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]
      if (!oa || !b.q.two) return oa ? B : null
      const r = end ? wrap(a.out - b.in) : wrap(b.out - a.in),
        k = r > -0.05 ? B[1] : B[0]
      return [k, k]
    }
    const x = T.rules.cross.get(l[0]?.b ?? o[0]?.a),
      wide = (e, r) => (x && r && e.q.two && abs(r[1] - r[0]) < 2.6 ? null : r) // at a crossing two lanes stay two lanes
    for (const e of l) if (e.ot) e.o1 = wide(e, meet(e, pick(e, o, true), true))
    for (const e of o) if (e.ot) e.o0 = wide(e, meet(e, pick(e, l, false), false))
  }
  // sl: its signals; sg: metres from its end back to the one that belongs to the crossing there, 0 = none
  signs(e) {
    const l = (e.sl = this.posts(e)),
      b = l.length ? e.L - l[l.length - 1][0] : 99
    e.sg = b < 28 ? b : 0
    e.sw = false
    e.zb = null
    if (e.sg) e.stop = Math.max(e.stop || 3, e.sg)
  }
  // A path of the walkers that crosses the street just before the signal: one stops in front of it, not on it. Asked when the first car comes, the paths are there by then
  lines(e) {
    if (e.sl === NONE || e.sw) return e.sl
    e.sw = true
    for (const s of e.sl) {
      const z = this.zebra(e).find((z) => z > s[0] - 9 && z < s[0] + 2.4)
      if (z) s[0] = Math.max(1, Math.min(s[0], z - 2.4))
    }
    if (e.sg) {
      e.sg = e.L - e.sl[e.sl.length - 1][0]
      e.stop = Math.max(e.stop || 3, e.sg)
    }
    return e.sl
  }
  // where the paths of the walkers cross a street, in metres from its start
  zebra(e) {
    if (e.zb) return e.zb
    const l = (e.zb = []),
      q = e.p
    let a0 = 1e9,
      a1 = -1e9,
      b0 = 1e9,
      b1 = -1e9
    for (const [x, z] of q) {
      a0 = Math.min(a0, x)
      a1 = Math.max(a1, x)
      b0 = Math.min(b0, z)
      b1 = Math.max(b1, z)
    }
    for (const { p, L } of this.O.G.people?.net.e || []) {
      const [x, z] = p[0]
      if (x < a0 - L || x > a1 + L || z < b0 - L || z > b1 + L) continue
      for (let i = 1; i < p.length; i++)
        for (let j = 1; j < q.length; j++) {
          const ax = q[j - 1][0],
            az = q[j - 1][1],
            ux = q[j][0] - ax,
            uz = q[j][1] - az,
            vx = p[i][0] - p[i - 1][0],
            vz = p[i][1] - p[i - 1][1],
            k = ux * vz - uz * vx,
            m = Math.hypot(ux, uz)
          if (abs(k) < 0.7 * m * Math.hypot(vx, vz) || !k) continue // along the street, not over it
          const X = p[i - 1][0] - ax,
            Z = p[i - 1][1] - az,
            t = (X * vz - Z * vx) / k,
            s = (X * uz - Z * ux) / k
          if (t >= 0 && t <= 1 && s >= 0 && s <= 1) l.push(e.s[j - 1] + t * m)
        }
    }
    return l.sort((a, b) => a - b)
  }
  // The signals on the way along a street: [metres from its start to the line where one stops, the signal belongs to the east-west streets].
  // They are those one sees: the posts on the right hand, turned to whoever comes. The ones just behind a crossing belong to those who leave it.
  posts(e) {
    const M = this.W.meta,
      p = e.p,
      r = e.q.w / 2 + 5,
      L = [],
      G = (this.sig ||= M.signals.reduce(
        (m, s) => (put(m, floor(s[0] / 64) + ',' + floor(s[1] / 64), s), m),
        new Map()
      )),
      seen = new Set(),
      look = (s, i) => {
        const [ax, az] = p[i - 1],
          l = e.s[i] - e.s[i - 1] || 1,
          dx = (p[i][0] - ax) / l,
          dz = (p[i][1] - az) / l,
          t = (s[0] - ax) * dx + (s[1] - az) * dz,
          o = (s[1] - az) * dx - (s[0] - ax) * dz
        if (t < 0 || t > l || o < 0.5 || o > r || Math.sin(s[2]) * dx + Math.cos(s[2]) * dz < 0.85) return
        L.push([e.s[i - 1] + t - 0.5, abs(Math.sin(s[2])) > abs(Math.cos(s[2]))])
      }
    for (let i = 1; i < p.length; i++) {
      const x0 = Math.min(p[i][0], p[i - 1][0]) - r,
        x1 = Math.max(p[i][0], p[i - 1][0]) + r,
        z0 = Math.min(p[i][1], p[i - 1][1]) - r,
        z1 = Math.max(p[i][1], p[i - 1][1]) + r
      for (let u = floor(x0 / 64); u <= floor(x1 / 64); u++)
        for (let v = floor(z0 / 64); v <= floor(z1 / 64); v++) for (const s of G.get(u + ',' + v) || []) look(s, i)
      seen.clear()
      for (const x of [x0, x1])
        for (const z of [z0, z1]) {
          const t = this.O.at(x, z)
          if (!t || seen.has(t)) continue
          seen.add(t)
          for (const s of t.life?.signals || []) look(s, i)
        }
    }
    if (!L.length) return NONE
    const from = this.T.rules.cross.has(e.a)
    if (from && e.L < 24) return NONE // between the two carriageways of one big crossing nobody waits
    return L.sort((a, b) => a[0] - b[0])
      .filter(([d]) => d > 1 && (!from || d > 15 || d > e.L / 2))
      .filter(([d], i, l) => !i || d - l[i - 1][0] > 16) // several at one place: the line is before the first
  }
  // a street of a tile ends inside an edge of the centre: that edge becomes two
  split([k, x, z, i]) {
    const id = k + i + ',' + x + ',' + z
    if (this.cut.has(id)) return
    this.cut.add(id)
    const road = k === 'roads',
      N = road ? this.T.net : this.P.net,
      q = this.W.meta[k][i],
      { T, P, F } = this,
      n = pid(x, z)
    if (!q) return
    const old = N.e.filter((e) => e.q === q && !e.ot && e.a !== n && e.b !== n),
      at = new Set([n])
    for (const e of old) {
      if (e.foul || e.sh) continue
      let b = 4,
        s = 0,
        j = 0
      for (let m = 1; m < e.p.length; m++) {
        const [ax, az] = e.p[m - 1],
          dx = e.p[m][0] - ax,
          dz = e.p[m][1] - az,
          t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1),
          d = Math.hypot(x - ax - dx * t, z - az - dz * t)
        if (d < b) {
          b = d
          j = m
          s = e.s[m - 1] + t * (e.s[m] - e.s[m - 1])
        }
      }
      if (!j || s < 1 || s > e.L - 1) continue
      const t0 = Object.create(Object.getPrototypeOf(N))
      t0.e = []
      t0.out = new Map()
      t0.add(q, [...e.p.slice(0, j), [x, z]], e.a, n)
      t0.add(q, [[x, z], ...e.p.slice(j)], n, e.b)
      const [A, B] = t0.e
      if (!B) continue
      this.part(N, new Set([e]))
      this.join(N, [A, B])
      at.add(e.a)
      at.add(e.b)
      const move = (c) => {
        if (c.e === e) {
          if (c.d < A.L) c.e = A
          else {
            c.e = B
            c.d -= A.L
          }
          c.nx = null
        } else if (c.nx === e) c.nx = A
      }
      for (const f of [A, B]) {
        const p = f.p,
          m = p.length - 1
        f.out = Math.atan2(p[m][0] - p[m - 1][0], p[m][1] - p[m - 1][1])
        f.in = Math.atan2(p[1][0] - p[0][0], p[1][1] - p[0][1])
        f.hot = e.hot
      }
      if (road) {
        for (const c of T.cars) {
          if (c.n2 === e) c.n2 = null
          if (c.jn && (c.jn.e === e || c.jn.n === e)) T.rules.leave(c)
          if (c.e === e || c.nx === e) {
            move(c)
            if (c.e === A || c.e === B) c.e.cars.push(c)
          }
        }
        const G = T.routes
        for (const m of [G.at, T.rules.stops]) {
          const l = m.get(e)
          if (l) {
            m.delete(e)
            for (const d of l) d < A.L ? put(m, A, d) : put(m, B, d - A.L)
          }
        }
        if (G.ok.delete(e)) {
          G.ok.add(A)
          G.ok.add(B)
        }
        if (G.list.includes(e)) {
          G.list = G.list.filter((f) => f !== e)
          for (const f of [A, B]) if (f.L > 25) G.list.push(f)
        }
      } else {
        for (const g of [P.gr, F.ride && cycle(e) ? F.ride.gr : null])
          if (g) {
            out(g, cell(e), (o) => o !== e)
            put(g, cell(A), A)
            put(g, cell(B), B)
          }
        for (const c of P.p) move(c)
        for (const c of F.ride?.l || []) move(c)
      }
    }
    if (road) for (const m of at) this.node(m)
  }
  // which lane passes a bus stop
  stop(s) {
    const [x, z] = s.s,
      T = this.T
    let b = null,
      bd = 13
    for (const e of T.net.e) {
      if (!e.ot || e.L < 20 || abs(e.p[0][0] - x) > e.L + 14 || abs(e.p[0][1] - z) > e.L + 14 || /[mnv]/.test(e.q.k))
        continue
      for (let i = 1; i < e.p.length; i++) {
        const [ax, az] = e.p[i - 1],
          l = e.s[i] - e.s[i - 1] || 1,
          dx = (e.p[i][0] - ax) / l,
          dz = (e.p[i][1] - az) / l,
          t = (x - ax) * dx + (z - az) * dz
        if (t < 0 || t > l) continue
        const r = -(x - ax) * dz + (z - az) * dx
        if (r > 0 && r < bd) {
          bd = r
          b = [e, e.s[i - 1] + t]
        }
      }
    }
    if (!b) return false
    const [e, d] = b
    s.e = e
    put(T.routes.at, e, d)
    if (!T.routes.ok.has(e)) {
      T.routes.ok.add(e)
      if (e.L > 25) T.routes.list.push(e)
    }
    if (d > 16 && d < e.L - 14) put(T.rules.stops, e, d)
    return true
  }
  // ---- answers for others
  road(x, z, m = 0) {
    return this.on && this.F.roadsAt(x, z, m - 0.8).some(Boolean)
  } // on a carriageway (or on rails), m metres to spare
  lights(x, z) {
    for (let i = -1; i < 2; i += 2)
      for (let j = -1; j < 2; j += 2) {
        const t = this.O.at(x + i * 13, z + j * 13)
        if (t?.life.signals?.some((s) => abs(s[0] - x) < 13 && abs(s[1] - z) < 13)) return true
      }
    return false
  }
  // what lies under the feet: 1 street, 2 pavement, 3 paving stones, 4 lawn, 5 gravel, 6 floor of the wood
  under(x, z) {
    const t = this.O.at(x, z),
      S = t?.nets?.surf
    if (!S) return t ? 'grass' : 'hard'
    const k = S[clamp(floor((z - t.z0) / 2), 0, 127) * 128 + clamp(floor((x - t.x0) / 2), 0, 127)]
    return ['hard', 'road', 'hard', 'stone', 'grass', 'gravel', 'grass'][k]
  }
}
