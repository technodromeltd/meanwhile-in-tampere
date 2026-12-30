// How many cars drive where outside the centre, and what they do on the wide roads. The centre keeps the number of cars it always had, those out here come on top;
// far from the centre its cars wait, too. Everything follows from the streets near the player: length, class and hour.
import { QUAL } from '../quality.js'
import { BUSES } from '../buses.js'
import { Drive, back } from './drive.js'
import { Fleet, HAUL, LORRY, HOURS } from './fleet.js'
import { NSHOW } from './lines.js'
const LOW = QUAL.low,
  MORE = LOW ? 16 : 64,
  MOREB = LOW ? 1 : 6,
  { abs, max } = Math,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
// m motorway or road with separate carriageways, n ramp, p s t u r l streets, v yards
export const kind = (q) =>
  q.mw && q.o
    ? q.w > 9.8 && (q.n || q.v >= 70)
      ? 'm'
      : 'n'
    : q.c === 's' && (q.v <= 20 || q.w < 5)
      ? 'v'
      : 'psturl'.includes(q.c)
        ? q.c
        : 'u'
export const RANK = { m: 7, n: 6, p: 5, s: 4, t: 3, u: 2, r: 1, l: 0, v: 0 }
export const WAY = { m: 1, n: 0.4, p: 1, s: 1, t: 0.7, u: 0.35, r: 0.16, l: 0.07, v: 0.04 } // how willingly somebody turns in there
const CARS = { m: 18, n: 6, p: 9.5, s: 7.5, t: 4, u: 1.8, r: 1.1, l: 0.5, v: 0.12 } // cars on one kilometre of one direction by day
const HOUR = [
  0.14, 0.1, 0.08, 0.08, 0.12, 0.3, 0.7, 1.15, 1.2, 0.95, 0.85, 0.9, 0.95, 0.95, 1, 1.15, 1.35, 1.25, 1, 0.8, 0.65, 0.5,
  0.35, 0.22
]
export const speed = (q) => (q.v > 50 ? (Math.min(q.v, 120) / 3.6) * 0.97 : (q.v / 3.6) * 0.86)
// city buses: hardly any after one, the first ones at five
const BUS = [0.45, 0.15, 0.08, 0.08, 0.15, 0.6, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.85, 0.75, 0.7, 0.65, 0.55]
const NEAR = 620,
  K = Object.keys(CARS)
export class Flow {
  constructor(N) {
    const T = (this.T = N.T)
    this.N = N
    this.O = N.O
    this.W = N.W
    this.dirty = true
    this.t = 0
    this.t2 = 0
    this.fresh = 6
    this.lp = { x: 1e9, z: 0 }
    this.pp = null
    this.o = {}
    this.n = {}
    this.want = {}
    this.L = {}
    this.i = 0
    this.time = 0
    this.no = {}
    this.stat = { put: 0, off: 0, none: 0 }
    this.ver = 1
    for (const e of T.net.e) e.rk = RANK[kind(e.q)]
    this.n0 = T.cars.length
    const P = T.cars[0]
    for (let i = 0; i < MORE + MOREB + HAUL; i++) {
      const c = {
        t: i % 5 < 3 ? 1 : 0,
        c: P.c,
        v: 0,
        x: 1e6,
        y: 0,
        z: 0,
        a: 0,
        p: 0,
        e: null,
        far: 1,
        xb: i >= MORE && i < MORE + MOREB,
        xh: i >= MORE + MOREB
      }
      T.cars.push(c)
      if (T.v3?.dress) T.v3.dress(c)
    }
    this.fleet = new Fleet(this)
  }
  run(dt, p, veh, time) {
    this.drive ||= new Drive(this)
    this.drive.run(dt, p, veh, time)
  }
  class(c) {
    return c.xh ? 'H' : c.bus ? (c.e.ot ? 'B' : 'b') : c.e.ot ? c.e.q.k : 'c'
  }
  // the streets near the player, and how many cars belong on them
  plan(p) {
    this.dirty = false
    this.plans = (this.plans || 0) + 1
    this.t2 = 0.4
    this.lp.x = p.x
    this.lp.z = p.z
    const L = { c: [], b: [], B: [], H: [] },
      km = { B: 0, c: 0, H: 0 },
      R = this.T.routes,
      A = this.drive?.lines.J ? this.drive.lines : null
    for (const k of K) {
      L[k] = []
      km[k] = 0
    }
    for (const e of this.T.net.e) {
      if (e.L < 12 || e.q.t || this.drive?.dead(e)) continue
      if (e.cx === undefined) {
        const m = e.p[e.p.length >> 1]
        e.cx = m[0]
        e.cz = m[1]
        e.cr = 0
        for (const q of e.p) e.cr = Math.max(e.cr, Math.hypot(q[0] - e.cx, q[1] - e.cz))
      }
      const d = Math.hypot(e.cx - p.x, e.cz - p.z) - e.cr
      if (d > NEAR) continue
      const s = Math.min(1, (NEAR - d) / (2 * e.cr)) * e.L * (e.ot ? Math.min(1, e.f / e.f0 + 0.2) : 1),
        k = e.ot ? e.q.k : 'c'
      L[k].push(e)
      km[k] += s / 1000
      if (LORRY[k] && e.L > 45) {
        L.H.push(e)
        km.H += (s / 1000) * LORRY[k]
      }
      if (e.L > 25 && (A ? A.has(e) : R?.ok.has(e))) {
        L[e.ot ? 'B' : 'b'].push(e)
        if (e.ot) km.B += (s / 1000) * (A ? A.many(e) * 0.5 : 1)
      }
    }
    const G = this.O.G,
      h = G.S?.hour ?? 12,
      a = Math.floor(h) % 24,
      f = HOUR[a] + (HOUR[(a + 1) % 24] - HOUR[a]) * (h % 1),
      W = (this.want = {}),
      nb = this.T.v3?.bus ? BUSES : 0,
      inn = this.W.core(p.x, p.z),
      dice = (v) => Math.floor(v + this.T.r())
    let sum = 0
    const quiet = clamp(0.3 + f * 0.9, 0, 1),
      fb = BUS[a] + (BUS[(a + 1) % 24] - BUS[a]) * (h % 1) // by day the centre has the cars it always had, at night fewer
    W.c = Math.round((inn ? this.n0 - nb : Math.min(this.n0 - nb, km.c * 13)) * quiet)
    W.b = Math.round((inn ? nb : Math.min(nb, L.b.length * 0.12)) * fb)
    W.B = Math.min(MOREB + nb - W.b, dice((km.B / 2.4) * fb))
    for (const k of K) sum += W[k] = km[k] * CARS[k] * f * (LOW ? 0.5 : 1)
    const most = this.n0 - nb + MORE - W.c,
      s = sum > most ? most / sum : 1
    for (const k of K) W[k] = dice(W[k] * s)
    W.H = this.fleet.on ? Math.min(HAUL, dice(km.H * (HOURS[a] + (HOURS[(a + 1) % 24] - HOURS[a]) * (h % 1)))) : 0
    for (const k of ['m', 'p', 's'])
      if (W[k] > W.H) {
        W[k] -= W.H
        break
      } // a lorry takes the place of a car
    this.L = L
    this.km = km
    this.count()
  }
  count() {
    const n = (this.n = {})
    for (const k in this.want) n[k] = 0
    for (const c of this.T.cars) if (c.e && !c.isTow) n[this.class(c)]++
  }
  tick(p, dt) {
    if (this.pp && Math.hypot(p.x - this.pp.x, p.z - this.pp.z) > 120) {
      this.fresh = 7
      this.dirty = true
    }
    this.pp = { x: p.x, z: p.z }
    this.fresh -= dt
    this.time += dt
    this.t -= dt
    this.t2 -= dt
    if ((this.dirty && this.t2 < 0) || Math.hypot(p.x - this.lp.x, p.z - this.lp.z) > 90) this.plan(p)
    else if (this.t < 0) this.count()
    if (this.t < 0) {
      this.t = 0.5
      this.O.folk?.crowd(p)
      if (!this.buses && this.T.v3?.bus) this.bus(this.T.v3)
      if (!this.fleet.state && this.T.v3?.extras) this.fleet.start(this.T.v3)
      if (++this.i % 40 === 0) this.dirty = true
      let m = 4
      for (const c of this.T.cars) {
        if (!m) break
        if (!c.e || c.hit || c.isTow) continue
        const k = this.class(c),
          w = this.want[k]
        if (this.n[k] <= w + 1 + (k === 'c' ? w * 0.03 : w * 0.25)) continue
        const D = Math.hypot(c.x - p.x, c.z - p.z)
        if (D < 200 || (D < 520 && this.seen(c.x, c.y, c.z))) continue
        this.off(c)
        m--
      }
    }
  }
  bus(V) {
    this.buses = true
    for (const c of this.T.cars)
      if (c.xb && !c.bus) {
        c.bus = true
        c.len = 9.6
        c.kt = V.bus
        c.k = 13
        if (c.e_) c.e_[0][3] = (((this.T.cars.indexOf(c) * 3) % 100) + 0.5) / NSHOW
        if (c.e) this.off(c)
      }
  }
  seen(x, y, z) {
    const v = this.O.G.crowd?.cars?.view
    return !!v?.has(x, y + 1, z, 4)
  }
  // a car leaves the road
  off(c) {
    const T = this.T
    this.fleet.drop(c)
    T.crash?.drop(c)
    T.rules?.leave(c)
    if (c.e) {
      const k = this.class(c),
        i = c.e.cars.indexOf(c)
      if (i >= 0) c.e.cars.splice(i, 1)
      if (this.n[k]) this.n[k]--
      this.stat.off++
    }
    c.e = c.nx = c.n2 = null
    c.v = 0
    c.pe = null
    c.la = c.lf = undefined
    c.off = c.sw = c.pull = c.dwell = c.out = c.free = c.mt = 0
    c.pas = c.gw = c.wish = c.park = null
  }
  // where one is missing
  room(c) {
    const n = this.n,
      w = this.want,
      q = this.no,
      T = this.time
    if (c.xh) return n.H < w.H && !(q.H > T) ? 'H' : null
    if (c.bus) return n.b < w.b && !(q.b > T) ? 'b' : n.B < w.B && !(q.B > T) ? 'B' : null
    if (n.c < w.c && !(q.c > T)) return 'c'
    let b = null,
      m = 0
    for (const k of K) {
      const d = w[k] - n[k]
      if (d > m && !(q[k] > T)) {
        m = d
        b = k
      }
    }
    return b
  } // this.no: just now there was no free place
  put(c, p, first) {
    if (c.isTow || (!c.e && (this.k = (this.k || 0) + 1) & 3 && !first)) return
    if (!this.L.c) return
    const T = this.T,
      o = this.o
    if (c.e) {
      const k = this.class(c)
      if (this.n[k]) this.n[k]--
      const g = this.room(c)
      if (this.n[k] !== undefined) this.n[k]++
      if (!g) return this.off(c)
    }
    const k = this.room(c)
    const g = k || (c.e && this.class(c))
    if (!g) return
    const l = this.L[g]
    if (!l.length) return c.e ? this.off(c) : undefined
    const out = g !== 'c' && g !== 'b',
      r0 = this.fresh > 0 ? 20 : 170
    for (let i = 0; i < (c.e ? 30 : 6); i++) {
      let e = l[(T.r() * l.length) | 0]
      if (g === 'H') {
        const w = (x) => x.L * LORRY[x.q.k] * (0.2 + T.r())
        for (let k = 0; k < 3; k++) {
          const f = l[(T.r() * l.length) | 0]
          if (w(f) > w(e)) e = f
        }
      } else if (out) {
        const f = l[(T.r() * l.length) | 0]
        if (f.L * f.f > e.L * e.f * (0.5 + T.r())) e = f
      } // longer streets more often
      const big = g === 'H' ? 22 : 0,
        d = big ? e.L - T.r() * max(0, e.L - 30) - 3 : T.r() * e.L
      T.net.at(e, d, o)
      const D = Math.hypot(o.x - p.x, o.z - p.z)
      if (D > NEAR || D < r0) continue
      const t = big || c.bus ? 1 : g === 'm' ? (T.r() < 0.62 ? 1 : 0) : c.t,
        two = e.q.two
      if (
        e.cars.some(
          (q) =>
            q !== c &&
            (!two || (q.t === 1) === (t === 1) || abs(q.d - d) < 9 + big / 2) &&
            (q.d > d ? q.d - d < (g === 'm' ? 26 : 16) + back(q) - 3 : d - q.d < (g === 'm' ? 26 : 16) + big)
        )
      )
        continue
      const y = T.net.y(this.W, e, d)
      if (
        T.cars.some(
          (q) =>
            q !== c && q.e && q.e !== e && abs(q.x - o.x) < 15 + big && abs(q.z - o.z) < 15 + big && abs(q.y - y) < 3
        )
      )
        continue
      if (out && r0 > 20 && D < 430 && this.seen(o.x, y, o.z)) continue
      T.crash?.drop(c)
      T.rules?.leave(c)
      c.n2 = null
      if (c.e) {
        const k = this.class(c)
        if (this.n[k]) this.n[k]--
        const i = c.e.cars.indexOf(c)
        if (i >= 0) c.e.cars.splice(i, 1)
      }
      c.e = e
      c.d = d
      c.nx = c.pe = null
      e.cars.push(c)
      c.t = t
      c.v = out ? e.vm * 0.85 : 6
      c.y = y
      c.init = true
      c.la = undefined
      c.jw = 0
      c.lf = undefined
      c.off = c.sw = c.stop = c.pull = c.dwell = c.out = c.free = c.idle = c.mt = 0
      c.pas = null
      if (c.bus) this.drive?.lines.take(c, e)
      else this.fleet.dress(c, g)
      this.n[g]++
      this.stat.put++
      return
    }
    this.stat.none++
    if (this.fresh < 0) this.no[g] = this.time + (g === 'c' ? 0.12 : 0.5)
    if (c.e && (Math.hypot(c.x - p.x, c.z - p.z) > 700 || !c.nx)) this.off(c)
  }
  // ---- driving
  // metres to the right of the line, changing lanes gently
  lane(q, c, dt) {
    const a = q.ln[c.t === 1 ? 1 : 0]
    if (c.la === undefined || !dt) return c.la ?? a
    return (c.la += clamp(a - c.la, -1.3 * dt, 1.3 * dt))
  }
  // how fast through the bends ahead
  bend(c, e, v) {
    const f = (e, off) => {
      for (const [s, w] of e.lim) {
        const d = off + s - c.d
        if (d > -9 && d < 90) v = Math.min(v, Math.sqrt(w * w + 3.4 * Math.max(0, d - 3)))
      }
    }
    if (e.lim) f(e, 0)
    if (c.nx?.lim && e.L - c.d < 90) f(c.nx, e.L)
    return v
  }
  // cars of the other lane are not in the way
  beside(c, n) {
    return n.e.q.two && c.e.q.two && (n.t === 1) !== (c.t === 1)
  }
  // two lanes become one: whoever is nearer to the end goes first
  zip(c, e, gap) {
    const rem = e.L - c.d
    if (rem > 130 || (e.q.k === 'm' && c.t !== 1)) return gap
    for (const f of e.zip)
      for (const q of f.cars) {
        if (f.q.k === 'm' && q.t !== 1) continue
        const r = f.L - q.d
        if (r < rem || (r === rem && f.id < e.id)) gap = Math.min(gap, rem - r + Math.max(0, rem - 60) * 0.5 + 2)
      }
    return gap
  }
  // somebody on the bigger street is coming: wait, but not for ever
  give(c, e, n, x) {
    const my = e.rk ?? 1
    if (c.jp && c.jp.x === x && c.jp.t > 14) return false
    for (const f of x.inn) {
      if (f === e || !((f.rk ?? 1) > my) || e.zip?.includes(f)) continue
      for (const q of f.cars) {
        const r = f.L - q.d
        if (q === c || q.hit || r > 9 + q.v * 4.2 || (q.v < 0.3 && q.idle > 2)) continue
        if (q.nx && q.nx.q === e.q) continue
        /* turns in here */ return true
      }
    }
    return false
  }
}
