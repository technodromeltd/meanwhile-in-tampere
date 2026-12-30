import { controls } from './motion.js'
import { key } from './keyname.js'
import { QUAL } from './quality.js'
import { LEN, KEYS, BACK } from './tramway.js'
import {
  CARS,
  FLOOR,
  DOOR_T,
  JOIN,
  EYE_SIT,
  EYE_STAND,
  toWorld,
  toLocal,
  yawOf,
  floorAt,
  nextCar
} from './cabinlayout.js'
// The trams as they run in Tampere: line 1 across the map, line 3 to Sorin aukio and back. They follow their way edge to edge, stop at every
// platform, keep their distance, take turns at the junctions and give the cars no chance to be touched. And the player as a passenger:
// waiting, getting in through an open door, walking about, sitting down, getting off.
const H = QUAL.low ? 240 : 150,
  B = 1,
  AMAX = 1.1,
  HALF = 1.33,
  cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
  wrap = (a) => a - Math.round(a / 6.283185307) * 6.283185307
const brakeV = (s) => (s <= 0 ? 0 : s < 0.592 ? 1.3 * s : Math.sqrt(2 * B * (s - 0.296))) // the speed from which a tram still stops smoothly within s metres
const HOURS = [6, 6, 0, 0, 0, 12, 30, 62, 70, 48, 40, 42, 46, 48, 52, 66, 78, 72, 52, 38, 30, 24, 16, 10] // how full they are, in percent, hour by hour
const S0 = { x: 0, y: 0, z: 0 }
export const TRAMS = Math.ceil(4100 / H) + Math.ceil(3420 / H) + 1 // both lines there and back, seconds

export class Ride {
  // o: W, S, K, input, traffic, crowd, people, sound, toast, scene, spot(x, z, y, a) finds room for a towed car
  constructor(o) {
    Object.assign(this, o)
    const T = (this.T = o.traffic),
      way = (this.way = o.W.tramway)
    this.ways = KEYS.map((k) => way.ways[k])
    this.clock = 0
    this.n = 0
    this.o = {}
    this.q = {}
    this.ev = []
    this.on = null
    this.me = {
      i: 0,
      x: 0,
      z: 0,
      seat: null,
      eye: EYE_STAND,
      sx: 0,
      sz: 0,
      vx: 0,
      vz: 0,
      wx: 0,
      bob: 0,
      gx: 0,
      gz: 0,
      turn: 0,
      ta: 0
    }
    this.stats = { stops: 0, served: 0, bells: 0, freed: 0 }
    let s = 20261
    this.r = () => {
      s = (s * 16807) % 2147483647
      return s / 2147483647
    }
    T.ride = this
    T.tnet.at = (e, d, o) => e.at(d, o) // vehicles3d.js asks this for places along t.path
    for (const w of this.ways) {
      w.tr = []
      w.e = w
      const t = (w.T = new Float32Array(w.n))
      for (let i = 1; i < w.n; i++) t[i] = t[i - 1] + 1 / Math.max(2.5, (w.V[i] + w.V[i - 1]) / 2)
      w.knots = this.knots(w)
    }
    this.trams = T.trams
    this.trams.forEach((t, i) => {
      Object.assign(t, {
        id: i,
        w: null,
        d: 0,
        a: 0,
        acc: 0,
        door: [0, 0],
        load: 0.3,
        held: [],
        ys: new Float64Array(6),
        path: null,
        trail: null,
        st: 'idle',
        wait: 0
      })
    })
    this.streets()
    this.next = {}
    for (const k of ['1W', '1E', '3W']) this.next[k] = 0
    this.begin()
  }
  // junctions of a way in groups: a tram asks for a whole group at once, because it cannot wait between them without standing in the way
  knots(w) {
    const g = []
    for (const c of w.cross) {
      const l = g.at(-1)
      if (l && c.a - l.b < LEN + 6) {
        l.b = Math.max(l.b, c.b)
        l.z.push(c)
      } else g.push({ a: c.a, b: c.b, z: [c] })
    }
    return g
  }
  begin() {
    // trams spread over the lines by the timetable; one that would stand too close to another waits outside the map
    const at = (w, T) => {
      let t = 0,
        d = LEN + 1
      for (const s of w.stop) {
        const e = w.T[s.d | 0] - w.T[d | 0] + 8
        if (t + e > T) break
        t += e
        d = s.d
        if (t + 22 > T) return d
        t += 22
      }
      let i = d | 0
      while (i < w.n - 1 && w.T[i] - w.T[d | 0] < T - t) i++
      return i
    }
    for (const [k, off] of [
      ['1W', 0],
      ['1E', 30],
      ['3WB', H / 2],
      ['3EB', H / 2 + 22]
    ]) {
      const w = this.way.ways[k],
        i0 = k[0] === '1' ? 'W' : ''
      void i0
      for (let n = 0; n < 40; n++) {
        const T = off + n * H,
          d = at(w, T),
          end = w.open[1] ? w.L - 60 : w.stop.at(-1).d - 160
        if (d >= end) break
        if (k === '3EB' && d < 420) continue
        const t = this.trams.find((q) => !q.w)
        if (!t) break
        this.enter(t, w, d)
      }
      this.next[k.slice(0, 2)] = H - off
    }
  }
  enter(t, w, d) {
    for (const u of this.trams)
      if (u.w && u !== t) {
        const e = this.lead(w, d, u)
        if (e !== null && Math.abs(e - d) < LEN + 12) return false
      }
    const z = w.cross.filter((c) => d > c.a - 14 && d - LEN < c.b + 2)
    if (z.some((c) => c.c.by.some((h) => h.w !== w))) return false
    t.w = w
    t.d = d
    t.v = 0
    t.a = t.acc = 0
    t.k = w.stop.findIndex((s) => s.d > d - 0.3)
    if (t.k < 0) t.k = w.stop.length
    t.st = 'run'
    t.door[0] = t.door[1] = 0
    t.path = [w]
    t.trail = true
    t.still = 0
    t.wait = 0
    t.req = 0
    t.fast = 0
    t.told = -1
    t.stopReq = false
    t.held.length = 0
    for (const c of z) this.take(t, c)
    t.load = (HOURS[Math.floor(this.S.hour) % 24] / 100) * (0.6 + 0.8 * this.r())
    if (d > 60 && w.stop[t.k] && w.stop[t.k].d - d > 25) t.v = w.v(d) * 0.8
    w.tr.push(t)
    t.info = null
    this.place(t, true)
    return true
  }
  leave(t) {
    t.w.tr.splice(t.w.tr.indexOf(t), 1)
    for (const c of t.held.slice()) this.drop(t, c)
    t.w = null
    t.trail = null
    t.path = null
    t.st = 'idle'
    t.v = 0
    for (const m of t.m) m.visible = false
    for (const m of t.j) m.visible = false
  }
  take(t, z) {
    z.c.by.push({ t, w: t.w })
    t.held.push(z)
  }
  drop(t, z) {
    const b = z.c.by,
      i = b.findIndex((h) => h.t === t)
    if (i >= 0) b.splice(i, 1)
    t.held.splice(t.held.indexOf(z), 1)
  }
  // where tram u is on way w, as a distance of its nose; null when it is not on the same rails
  lead(w, d, u) {
    if (u.w === w) return u.d
    for (const s of this.way.same[u.w.i][w.i]) if (u.d - LEN < s.b && u.d > s.a) return u.d + s.o
    return null
  }

  // ---------------------------------------------------------------- streets that cross the rails
  streets() {
    const N = this.T.net,
      W = this.W,
      T = this.T,
      o = this.o,
      cell = 8,
      G = new Map(),
      key = (x, z) => Math.floor(x / cell) * 4096 + Math.floor(z / cell)
    for (const w of this.ways)
      for (let i = w.i0; i <= w.i1; i++) {
        const q = key(w.X[i], w.Z[i])
        ;(G.get(q) || G.set(q, []).get(q)).push(w.i, i)
      }
    const shut = (e) => e.q.n === 'Hämeenkatu' && !e.q.t
    N.e = N.e.filter((e) => !shut(e))
    for (const [k, l] of N.out)
      N.out.set(
        k,
        l.filter((e) => !shut(e))
      ) // on Hämeenkatu the lanes are the rails: buses and trams only
    const near = new Map(),
      best = (x, z) => {
        near.clear()
        const u = Math.floor(x / cell),
          v = Math.floor(z / cell)
        for (let p = u - 1; p < u + 2; p++)
          for (let q = v - 1; q < v + 2; q++) {
            const l = G.get(p * 4096 + q)
            if (l)
              for (let i = 0; i < l.length; i += 2) {
                const w = this.ways[l[i]],
                  j = l[i + 1],
                  e = (w.X[j] - x) ** 2 + (w.Z[j] - z) ** 2,
                  b = near.get(l[i])
                if (e < 16 && (!b || e < b.e))
                  near.set(l[i], { e, j, off: -(x - w.X[j]) * w.DZ[j] + (z - w.Z[j]) * w.DX[j] })
              }
          }
        return near
      }
    // one-way streets that end on the rails (their last piece leads nowhere): a car would stand there for good
    let D = N.e.filter((e) => !e.q.t && !(N.out.get(e.b) || []).length && best(...e.p.at(-1)).size)
    while (D.length) {
      const k = new Set(D),
        at = new Set(D.map((e) => e.a))
      N.e = N.e.filter((e) => !k.has(e))
      for (const n of at)
        N.out.set(
          n,
          (N.out.get(n) || []).filter((e) => !k.has(e))
        )
      D = N.e.filter((e) => !e.q.t && at.has(e.b) && !N.out.get(e.b).length)
    }
    const sp = T.spawn
    T.spawn = (c, p, first) => {
      for (let k = 0; k < 8; k++) {
        sp.call(T, c, p, first)
        if (!c.e?.foul || !c.e.foul.some((f) => c.d > f.a - 8 && c.d < f.b + 6)) return
      }
    } // a car never appears on the rails or right before them
    for (const c of T.cars) if (c.e && !N.e.includes(c.e)) T.spawn(c, this.S.p, true)
    this.foul = []
    for (const w of this.ways) w.foul = []
    for (const e of N.e) {
      if (e.q.t) continue
      const two = e.q.o && e.q.w > 6.5,
        n = Math.ceil(e.L / 1.5) + 1
      for (const lane of two ? [0, 1] : [0]) {
        const L = T.lane(e.q, lane),
          rows = []
        let any = false
        for (let i = 0; i < n; i++) {
          const d = Math.min(e.L, i * 1.5)
          N.at(e, d, o)
          const m = best(o.x - o.dz * L, o.z + o.dx * L),
            r = []
          for (const [wi, b] of m) {
            const w = this.ways[wi]
            r.push({
              wi,
              j: b.j,
              off: b.off * (w.DX[b.j] * o.dx + w.DZ[b.j] * o.dz > 0 ? 1 : -1),
              dir: w.DX[b.j] * o.dx + w.DZ[b.j] * o.dz
            })
            any = true
          }
          rows.push(r)
        }
        if (!any) continue
        // beside the rails for a while: the lane moves over by up to a metre; off > 0: the car is on the right of the track
        const sh = new Float32Array(n)
        let some = false
        for (let i = 0; i < n; i++)
          for (const r of rows[i]) {
            const a = Math.abs(r.off)
            if (Math.abs(r.dir) > 0.97 && a > 1.55 && a < 2.8) {
              const s = Math.sign(r.off) * (2.8 - a)
              if (Math.abs(s) > Math.abs(sh[i])) sh[i] = s
              some = true
            }
          }
        if (some) {
          const a = Array.from(sh)
          for (let i = 0; i < n; i++) {
            let m = 0
            for (let j = Math.max(0, i - 4); j <= Math.min(n - 1, i + 4); j++)
              if (Math.abs(a[j]) > Math.abs(m)) m = a[j]
            sh[i] = m
          }
          for (let k = 0; k < 6; k++) {
            let p = sh[0]
            for (let i = 1; i < n - 1; i++) {
              const c = sh[i]
              sh[i] = (p + c * 2 + sh[i + 1]) / 4
              p = c
            }
          }
          ;(e.sh ||= [null, null])[lane] = sh
        }
        let c = null
        const end = () => {
          if (!c) return
          const y = N.y(W, e, (c.a + c.b) / 2)
          c.w = c.w.filter((q) => Math.abs(this.ways[q.wi].Y[(q.p + q.r) >> 1] - y) < 3)
          if (c.w.length) {
            ;(e.foul ||= []).push(c)
            this.foul.push(c)
            for (const q of c.w)
              this.ways[q.wi].foul.push({
                f: c,
                lo: Math.min(q.p, q.r) - 1.5,
                hi: Math.max(q.p, q.r) + 1.5,
                p: q.p,
                r: q.r,
                same: c.b - c.a > 14 && q.r > q.p,
                opp: c.b - c.a > 14 && q.r < q.p
              })
          }
          c = null
        }
        for (let i = 0; i < n; i++) {
          const hit = rows[i].filter((r) => {
            const o1 = r.off + (some ? sh[i] : 0)
            return Math.abs(o1) < (Math.abs(r.dir) > 0.97 ? 2.35 : 2.7)
          })
          if (!hit.length) {
            end()
            continue
          }
          const d = Math.min(e.L, i * 1.5)
          if (!c)
            c = {
              e,
              lane,
              two: !!two,
              a: d,
              b: d,
              w: [],
              n: 0,
              tick: -1,
              at: new Float32Array(8),
              who: Array(8).fill(null)
            }
          c.b = d
          for (const r of hit) {
            const q = c.w.find((k) => k.wi === r.wi)
            q ? (q.r = r.j) : c.w.push({ wi: r.wi, p: r.j, r: r.j })
          }
        }
        end()
      }
    }
    // streets come in short pieces: what lies on the next ones straight on is known in advance; and the pieces behind the rails, where there has to be room
    const on = (e) => {
      const p = e.p,
        k = p.length - 1,
        x = p[k][0] - p[k - 1][0],
        z = p[k][1] - p[k - 1][1],
        l = Math.hypot(x, z) || 1
      return (N.out.get(e.b) || []).filter((n) => {
        if (n.q === e.q && n.b === e.a) return false
        const u = n.p[1][0] - n.p[0][0],
          v = n.p[1][1] - n.p[0][1]
        return (u * x + v * z) / l / (Math.hypot(u, v) || 1) > 0.55
      })
    }
    const turn = (e) =>
      e.L < 12 ? (N.out.get(e.b) || []).filter((n) => !(n.q === e.q && n.b === e.a) && n.foul?.[0]?.a < 8) : [] // a car on so short a piece would learn of the rails round the corner too late
    for (const f of this.foul) f.nx = on(f.e)
    for (let k = 0; k < 4; k++)
      for (const e of N.e)
        if (!e.q.t)
          for (const n of new Set([...on(e), ...turn(e)]))
            for (const f of n.foul || []) {
              const s = f.src || f
              if (f.a > 45 || (e.foul ||= []).some((g) => g.src === s || g === s) || (s.two && !(e.q.o && e.q.w > 6.5)))
                continue
              e.foul.push({ src: s, a: f.a + e.L, b: f.b + e.L, two: s.two, lane: s.lane, w: s.w })
            }
    for (const e of N.e)
      if (e.foul) {
        if (!e.foul.length) e.foul = undefined
        else e.foul.sort((a, b) => a.a - b.a)
      }
    for (const w of this.ways) w.foul.sort((a, b) => a.lo - b.lo)
    // cars parked where a lane has moved to, or on the rails, are gone
    let gone = 0
    for (const c of T.parked) {
      if (c.hide) continue
      const s = Math.abs(Math.sin(c.a)),
        m = best(c.x, c.z)
      void s
      let bad = false
      for (const [wi, b] of m) {
        const w = this.ways[wi],
          al = Math.abs(-Math.sin(c.a) * w.DX[b.j] - Math.cos(c.a) * w.DZ[b.j]),
          half = 0.92 * al + 2.25 * Math.sqrt(Math.max(0, 1 - al * al))
        if (Math.abs(b.off) < HALF + half + 0.15 && Math.abs(w.Y[b.j] - c.y) < 2.5) bad = true
      }
      if (!bad && this.way.on(c.x, c.z, 0.9)) bad = true
      if (bad) {
        c.hide = true
        gone++
      }
    }
    this.gone = gone
    T.dirty = true
  }
  side(c) {
    const s = c.e.sh?.[c.e.q.o && c.e.q.w > 6.5 && c.t === 1 ? 1 : 0]
    return s ? s[Math.min(s.length - 1, Math.round(c.d / 1.5))] : 0
  } // how far the lane has moved over here
  // called by actors.js for a car on a street that crosses the rails: the free distance ahead of it, 7.5 m more than where it has to stop
  yield(c, e, gap) {
    this.cA = this.cB = -1e9
    if (e.foul) gap = this.rails(c, e.foul, c.d, gap)
    if (c.nx?.foul && e.L - c.d < 45) gap = this.rails(c, c.nx.foul, c.d - e.L, gap)
    return gap
  }
  rails(c, l, d, gap) {
    for (const f of l) {
      if (f.two && f.lane !== (c.t === 1 ? 1 : 0)) continue
      const s = f.a - d
      if (s > 45) break
      if (d > f.b + 3) continue
      if (s - this.cB > 7.2) this.cA = s
      this.cB = Math.max(this.cB, f.b - d) // tracks side by side are one crossing: wait before the first of them, never between them
      if (c.init && s < 6 && l === c.e.foul) {
        c.d = Math.min(c.e.L - 0.1, f.b + 4)
        continue
      } // just appeared, and on the rails: a little further on
      if (s < 0.6 && f.src) continue
      if (s < 0.6) {
        if (f.tick !== this.n) {
          f.tick = this.n
          f.n = 0
        }
        if (f.n < 8) {
          f.at[f.n] = d
          f.who[f.n++] = c
        } // on the rails: the tram sees it; behind a tram in the same lane it keeps its distance
        for (const q of f.w) {
          const w = this.ways[q.wi]
          if (q.r <= q.p || f.b - f.a < 14) continue
          const k = (f.b - f.a) / (q.r - q.p)
          for (const t of w.tr) {
            const g = f.a + (t.d - LEN - q.p) * k - d
            if (g > -6 && g < 40) gap = Math.min(gap, Math.max(0, g + 3))
          }
        }
        continue
      }
      if (this.cA < 0.6) {
        // already on the first track: on it goes, unless a tram is right there
        let hold = false
        for (const q of f.w) {
          const w = this.ways[q.wi],
            lo = Math.min(q.p, q.r) - 2,
            hi = Math.max(q.p, q.r) + 2,
            long = f.b - f.a > 14
          for (const t of w.tr) {
            const r = lo - t.d
            if (
              r < 0
                ? t.d - LEN < (q.r > q.p && long ? lo + 9 : hi)
                : t.v > 0.4
                  ? r < 4 + t.v * (long ? 6.5 : 3.5)
                  : long && r < 6 && t.st === 'run'
            )
              hold = true
          }
        }
        if (hold) gap = Math.min(gap, s + 2.6)
        else if (s < 4) {
          const g = f.src || f
          if (g.tick !== this.n) {
            g.tick = this.n
            g.n = 0
          }
          if (g.n < 8) {
            g.at[g.n] = g.a
            g.who[g.n++] = c
          }
        }
        continue
      }
      let shut = f.b - f.a < 30 && this.full(c, f.src || f) // no room behind the rails
      let room = 99
      if (!shut)
        for (const q of f.w) {
          const w = this.ways[q.wi],
            lo = Math.min(q.p, q.r) - 2,
            hi = Math.max(q.p, q.r) + 2,
            same = q.r > q.p && f.b - f.a > 14
          for (const t of w.tr) {
            const r = lo - t.d
            if (r < 0) {
              if (same ? t.d - LEN < lo + 9 : t.d - LEN < hi) {
                shut = true
                room = 0
                break
              }
              continue
            }
            if (t.st !== 'run' && t.st !== 'shut') {
              if (r < 1) {
                shut = true
                break
              }
              continue
            }
            const n = w.stop[t.k]
            if (n && n.d < lo - 1 && t.d < n.d - 3) continue
            if (r < 5 + Math.max(t.v, 2.5) * 6.5) {
              shut = true
              room = Math.min(room, r)
            }
          }
          if (!room) break
        }
      const S = this.cA
      if (shut && (S > 2.3 + (c.v * c.v) / 14 || room < 18 || (room > 98 && c.v < 1))) gap = Math.min(gap, S + 2.6)
    }
    return gap
  }
  // a car that wants to drive round somebody: not onto the rails while a tram stands there or comes
  beside(c) {
    if (Math.abs(c.off || 0) > 0.5) return false // under way already: on past him, the tram waits (see block)
    const x = c.lx - c.hz * c.sw,
      z = c.lz + c.hx * c.sw
    for (const t of this.trams) {
      if (!t.w || Math.abs(t.hx - x) > 90 || Math.abs(t.hz - z) > 90) continue
      const w = t.w,
        k = w.find(x, z, t.d - LEN - 46, t.d + 60, 3),
        same = c.hx * w.DX[k | 0] + c.hz * w.DZ[k | 0] > 0.7
      if (
        Math.abs(w.off) < HALF + 1.25 &&
        k > t.d - LEN - (same ? 45 : 13) &&
        k < t.d + 59 &&
        Math.abs(w.y(k) - c.y) < 3
      )
        return true
    }
    return false
  }
  full(c, f) {
    for (const n of f.e.cars)
      if (n !== c && n.v < 1.5 && n.d > f.a - 1 && n.d < f.b + 7.5 && (!f.two || (n.t === 1) === (c.t === 1)))
        return true
    const r = f.b + 7.5 - f.e.L
    if (r > 0) for (const e of f.nx) for (const n of e.cars) if (n !== c && n.v < 1.5 && n.d < r) return true
    return false
  }

  // ---------------------------------------------------------------- running
  step(dt, p) {
    this.dt = dt
    this.clock += dt
    this.n++
    const S = this.S
    if (this.on && S.mode !== 'tram') {
      this.on.riding = false
      this.on = null
    }
    this.gate(dt, p)
    for (const c of this.T.cars) if (c.sw && c.e && this.beside(c)) c.sw = c.stop = 0
    for (const t of this.trams) if (t.w) this.run(t, dt, p)
    this.passenger(dt)
    for (const t of this.trams) if (t.w && t.v > 3) this.warn(t, dt)
    for (const t of this.trams)
      if (t.bell) {
        t.bell = false
        this.tell('bell', t, null)
      }
    this.crew?.frame()
    if ((this.t2 = (this.t2 || 0) - dt) < 0) {
      this.t2 = 0.5
      this.boards()
    }
  }
  // the bell before a crossing where somebody is: a car on its way to the rails, or a person beside them
  warn(t, dt) {
    t.rg = (t.rg || 0) - dt
    if (t.rg > 0) return
    const w = t.w,
      P = this.S.p
    if (Math.abs(t.hx - P.x) > 130 || Math.abs(t.hz - P.z) > 130) return
    t.rg = 0.4
    for (const f of w.foul) {
      const s = f.lo - t.d
      if (s < 6) continue
      if (s > 12 + t.v * 2.6) break
      if (f.same || f.opp || t.rf === f) continue
      w.at(f.lo, this.o)
      const x = this.o.x,
        z = this.o.z,
        near = (o) => Math.abs(o.x - x) < 11 && Math.abs(o.z - z) < 11
      let who = this.S.mode !== 'tram' && near(P)
      if (!who)
        for (const c of f.f.e.cars)
          if (near(c)) {
            who = true
            break
          }
      if (!who && this.T.folk?.on)
        for (const c of this.T.folk.live || [])
          if (near(c)) {
            who = true
            break
          }
      if (who) {
        t.rf = f
        t.rg = 9
        t.bell = true
        this.stats.bells++
        return
      }
    }
  }
  // departures from the ends of the map, when nobody can see a tram appear
  gate(dt, p) {
    for (const [k, key] of [
      ['1W', '1W'],
      ['1E', '1E'],
      ['3W', '3WB']
    ]) {
      if (!this.way.ways[key].open[0] || (this.next[k] -= dt) > 0) continue
      const w = this.way.ways[key],
        d = LEN + 1
      let far = 1e9
      for (const u of w.tr) far = Math.min(far, u.d - LEN - d)
      for (const u of this.way.ways['3WA'].tr) if (key === '3WB') far = Math.min(far, u.d - LEN - d)
      if (far < 25) continue
      const t = this.trams.find((q) => !q.w)
      if (!t) continue
      if (!this.unseen(w, d)) {
        this.next[k] = 0.5
        continue
      }
      if (this.enter(t, w, d)) {
        t.v = w.v(d) * 0.9
        t.no = w.no
        this.next[k] = Math.max(H * 0.55, H + Math.min(0, this.next[k])) + (this.r() - 0.5) * 14
      }
    }
  }
  unseen(w, d) {
    const c = this.crowd.camera.position,
      W = this.W
    for (const s of [0, LEN / 2, LEN]) {
      const o = w.at(d - s, this.o),
        x = o.x,
        z = o.z,
        y = w.y(d - s) + 3,
        D = Math.hypot(x - c.x, z - c.z)
      if (D > 700) continue
      if (D < 60) return false
      if (!this.crowd.cars.view.has(x, y, z, 12)) continue
      let hid = false
      for (let k = 6; k < D - 5 && !hid; k += 6) {
        const f = k / D,
          X = c.x + (x - c.x) * f,
          Z = c.z + (z - c.z) * f,
          Y = c.y + (y - c.y) * f
        hid = W.height(X, Z) > Y || W.inside(X, Z, Y)
      }
      if (!hid) return false
    }
    return true // behind houses or a hill
  }
  want(t, k, d, front) {
    for (const z of k.z) if ((front ? z.a > d : z.b > d - LEN) && !t.held.includes(z)) return z
    return null
  }
  run(t, dt, p) {
    if (t.st !== 'run') this.stand(t, dt)
    const w = t.w,
      d = t.d,
      v = t.v
    let vt = w.v(d + v * 0.45),
      hard = 0
    if (t.st !== 'run') vt = 0
    else {
      const s = w.stop[t.k]
      if (s) {
        const g = s.d - d
        vt = Math.min(vt, brakeV(g - v * 0.22))
        if (v < 0.02 && g < 0.45) {
          t.v = t.a = 0
          this.arrive(t, s)
          vt = 0
        }
      }
      // the tram in front, also one of the other line on the same rails
      let g = 1e9,
        lv = 0
      if ((this.n + t.id) % 5 && t.lw === w) {
        const u = t.ldr,
          e = u?.w ? this.lead(w, d, u) : null
        if (e !== null && e > d) {
          g = e - LEN - d
          lv = u.v
        }
      } else {
        t.ldr = null
        t.lw = w
        for (const u of this.trams)
          if (u !== t && u.w) {
            const e = this.lead(w, d, u)
            if (e !== null && e > d && e - LEN - d < g) {
              g = e - LEN - d
              lv = u.v
              t.ldr = u
            }
          }
      }
      t.gap = g
      if (g < 250) vt = Math.min(vt, brakeV(g - 5 + (lv * lv) / 2.6 - v * 0.6))
      // junctions
      for (const z of t.held)
        if (d - LEN > z.b + 1) {
          this.drop(t, z)
          break
        }
      for (const k of w.knots) {
        if (k.b < d - LEN) continue
        if (k.a - d > 90) break
        if (!this.want(t, k, d)) continue
        const a = Math.max(k.a, d > k.a ? (this.want(t, k, d, true)?.a ?? k.a) : k.a),
          stop = w.stop[t.k]
        if (stop && stop.d < a - 1) break
        t.ask = (t.ask || 0) - dt
        if (t.ask < 0) {
          t.ask = 0.2
          if (this.grant(t, k, a, g, lv)) continue
        }
        vt = Math.min(vt, brakeV(a - 7 - d - v * 0.6))
        break
      }
      // whoever is on the rails: cars at crossings, the player on foot or in his car
      const ob = this.block(t, p),
        need = (v * v) / (2 * Math.max(0.3, ob))
      if (ob < 60) {
        vt = Math.min(vt, brakeV(ob - v * 0.3))
        if (need > 1) hard = need
      }
      const X = this.T.crash
      if (X) {
        w.at(d, this.o)
        const q = X.track(t, dt, t.hx, t.hz, this.o.dx, this.o.dz)
        if (q < vt) {
          vt = q
          if (q < v - 0.8) hard = Math.max(hard, 1.5)
        }
      }
      if ((need > 0.9 || (t.still > 3 && ob < 12)) && ob < 40 && t.why && !(t.ring > 0)) {
        t.bell = true
        t.ring = v < 0.5 ? 9 : 3.2
        this.stats.bells++
      }
      t.ring = (t.ring || 0) - dt
      if (!w.open[1] ? false : d > w.L - 1.5 && (t.ask = (t.ask || 0) - dt) < 0 && ((t.ask = 0.5), this.unseen(w, d))) {
        this.leave(t)
        return
      }
      if (w.open[1]) vt = Math.min(vt, brakeV(w.L - d)) // the far end lies well outside the map
    }
    // The automatic speed limit remains a ceiling on the driver's power
    // request. Red signals, closed crossings and station stops still apply.
    const manual = this.S.cab && t === this.on && t.st === 'run'
    const b = hard ? Math.min(3.2, hard * 1.25) : 1.35,
      max = Math.min(AMAX, (AMAX * 8) / Math.max(1, v))
    let j = hard ? 9 : 1.35,
      want = cl((vt - v) / 0.32, -b, max)
    if (manual) {
      const { throttle, brake } = controls(this.K, this.input)
      const request = brake
        ? -3.1
        : throttle < 0
          ? throttle * 1.65
          : throttle > 0
            ? throttle * max
            : -0.07 - v * v * 0.0007
      if (brake) j = 10
      want = Math.min(want, request)
      if (v < 0.05 && throttle <= 0) vt = 0
    }
    t.a += cl(want - t.a, -j * dt, j * dt)
    if (vt < v && t.a > 0) t.a = Math.max(0, t.a - 3 * dt)
    let v1 = v + t.a * dt
    if (v1 < 0.012 && vt < 0.05) {
      v1 = 0
      if (t.a < 0) t.a = 0
    }
    if (v1 < 0) {
      v1 = 0
      t.a = 0
    }
    if (!vt && v < 0.15 && t.st !== 'run') v1 = 0
    t.acc += ((dt ? (v1 - v) / dt : 0) - t.acc) * Math.min(1, dt * 8)
    t.d = d + ((v + v1) / 2) * dt
    t.v = v1
    t.still = v1 < 0.05 ? t.still + dt : 0
    if (!manual && t.still > 45 && t.st === 'run') this.free(t)
    this.place(t, false, p)
  }
  // a junction is given to the tram that asked first, if nobody of another way is in it and the tram can leave it again
  grant(t, k, a, g, lv) {
    const w = t.w
    let to = null
    if (w.last && k === w.knots.at(-1)) {
      const B_ = this.way.ways['3WB'],
        A_ = this.way.ways['3WA'],
        open = (x) => x.knots.at(-1).z.every((z) => !z.c.by.length)
      const b = open(B_),
        a_ = open(A_)
      to = b && a_ ? (this.side_ === 'B' ? A_ : B_) : b ? B_ : a_ ? A_ : null
      if (to) this.side_ = to.last
      if (!to) {
        t.req = 0
        return false
      }
      if (to !== w) {
        w.tr.splice(w.tr.indexOf(t), 1)
        to.tr.push(t)
        t.w = to
        t.path[0] = to
      }
      k = to.knots.at(-1)
    } else if (k === w.knots.at(-1) && t.k >= w.stop.length - 1) {
      if (k.z.some((z) => z.c.by.some((h) => h.t !== t))) {
        t.req = 0
        return false
      }
    } // the end of the line: one tram at a time
    else if (g < 1e8 && t.d + g + (lv * lv) / 2.6 < k.b + LEN + 5) {
      t.req = 0
      return false
    }
    if (!t.req) t.req = this.clock
    for (const z of k.z) {
      if (z.b < t.d - LEN || t.held.includes(z)) continue
      for (const h of z.c.by) if (h.w !== t.w) return false
      for (const u of this.trams)
        if (
          u !== t &&
          u.w &&
          u.w !== t.w &&
          u.req &&
          u.req < t.req &&
          (z.c.i === u.w.i || z.c.j === u.w.i) &&
          this.clock - u.req < 60 &&
          u.w.knots.some((q) => q.z.some((y) => y.c === z.c) && q.a - u.d < 95 && q.b > u.d)
        )
          return false
    }
    for (const z of k.z) if (!t.held.includes(z) && z.b >= t.d - LEN) this.take(t, z)
    t.req = 0
    return true
  }
  // free metres in front of the nose
  block(t, p) {
    const w = t.w,
      d = t.d,
      S = this.S
    let ob = 1e9
    t.why = ''
    for (const f of w.foul) {
      if (f.hi < d + 0.5) continue
      if (f.lo - d > 60) break
      const c = f.f
      if (c.tick < this.n - 1 || !c.n) continue
      const k = (f.r - f.p) / Math.max(1, c.b - c.a)
      for (let i = 0; i < c.n; i++) {
        if (f.same || f.opp) {
          const x = f.p + (c.at[i] - c.a) * k - 4.2
          if (x > d - 1.5) ob = Math.min(ob, Math.max(0, x - d))
        } else {
          const x = f.lo - 1.8 - d
          if (x > -1.8) {
            if (c.who[i].v < 2.5 || x < 25) ob = Math.min(ob, Math.max(0, x))
          }
        }
      }
      if (ob < 60) t.why = 'car'
    }
    const me = Math.abs(t.hx - p.x) < 95 && Math.abs(t.hz - p.z) < 95,
      own = Math.abs(t.hx - S.car.x) < 95 && Math.abs(t.hz - S.car.z) < 95 // his car stands there also when he has gone away
    if (me || own) {
      const see = (x, z, y, half, len) => {
        if (Math.abs(y - w.y(d + 8)) > 3) return
        const k = w.find(x, z, d - 3, d + 90, 3)
        if (Math.abs(w.off) > HALF + half || k < d - 2) return
        const e = k - d - len
        if (e > -4 && e < ob) {
          ob = Math.max(0, e)
          t.why = 'me'
        }
      }
      if (me)
        for (const c of this.T.cars)
          if (Math.abs(c.off || 0) > 0.3 && c.e && Math.abs(c.x - t.hx) < 90 && Math.abs(c.z - t.hz) < 90) {
            const i = w.find(c.x, c.z, d - 3, d + 90, 4) | 0,
              al = Math.abs(Math.sin(c.a) * w.DX[i] + Math.cos(c.a) * w.DZ[i]),
              was = ob
            see(c.x, c.z, c.y, 0.95 * al + 2.2 * Math.sqrt(Math.max(0, 1 - al * al)) + 0.1, 3.4)
            if (ob < was) t.why = 'car'
          } // one that drives round somebody
      if (me && (S.mode === 'walk' || S.mode === 'cycle')) see(S.p.x, S.p.z, S.p.y, 0.42, 1.6)
      const X = this.T.crash,
        c = S.car,
        i = w.find(c.x, c.z, d - 3, d + 90, 4) | 0,
        al = Math.abs(Math.sin(c.a) * w.DX[i] + Math.cos(c.a) * w.DZ[i]),
        si = Math.sqrt(Math.max(0, 1 - al * al))
      if (own && Math.abs(w.off) < 6) {
        const was = ob
        see(c.x, c.z, c.y, 0.95 * al + 2.2 * si + 0.1, 2.3 * al + si + 1.2)
        if (
          ob < was &&
          (!X || X.unseen(X.me)) &&
          S.mode !== 'drive' &&
          ob < 6 &&
          t.v < 0.1 &&
          (this.tow = (this.tow || 0) + this.dt) > 12
        ) {
          this.tow = 0
          const q = this.spot?.(c.x, c.z, c.y)
          if (q) {
            if (X) {
              X.sleep(X.me)
              X.me.held = 0
            }
            Object.assign(c, q, { p: 0, r: 0 }) // with crash.js: only what nobody sees, the rest it pushes aside itself
            this.toast('Your car stood on the tram track', 'It has been moved to the nearest street.', 5200)
          }
        }
      }
    }
    return ob
  }
  // nobody waits for ever: a car that blocks the rails for long is sent somewhere else
  free(t) {
    t.still = 0
    if (t.why === 'car')
      for (const f of t.w.foul)
        if (f.hi > t.d && f.lo - t.d < 50 && f.f.tick >= this.n - 1)
          for (let i = 0; i < f.f.n; i++) {
            const c = f.f.who[i]
            if (!this.crowd.cars.view.has(c.x, c.y + 1, c.z, 4) || t.lost > 1) {
              this.T.spawn(c, this.S.p)
              this.stats.freed++
            }
          }
    t.lost = (t.lost || 0) + 1
  }
  place(t, first, p) {
    // heights along the tram, its nose, and the five boxes the rest of the game knows it by
    const w = t.w,
      d = t.d,
      o = w.at(d, this.o)
    t.hx = o.x
    t.hz = o.z
    for (let i = 0; i < 6; i++) t.ys[i] = w.y(d - i * 7.55)
    const far = p && !first && Math.abs(o.x - p.x) + Math.abs(o.z - p.z) > 420
    if (far && (this.n + t.id) % 8) return
    let x = o.x,
      z = o.z
    for (let i = 0; i < 5; i++) {
      w.at(d - (i + 1) * 7.4, o)
      const m = t.m[i],
        ya = t.ys[i],
        yb = t.ys[i + 1]
      m.position.set((x + o.x) / 2, (ya + yb) / 2 + 0.05, (z + o.z) / 2)
      m.rotation.set(Math.atan2(ya - yb, 7.4), Math.atan2(o.x - x, o.z - z), 0, 'YXZ')
      m.visible = !this.crowd.cars.tram3 && t.trail && !far
      if (i < 4) {
        t.j[i].position.set(o.x, yb + 0.1, o.z)
        t.j[i].rotation.y = m.rotation.y
        t.j[i].visible = m.visible
      }
      x = o.x
      z = o.z
    }
  }

  // ---------------------------------------------------------------- at a platform
  tell(e, t, x) {
    if (this.ev.length > 40) this.ev.shift()
    this.ev.push({ e, t, x, at: this.clock })
    this.hear?.(e, t, x)
  } // arrive, open, warn, shut, go, next, turn, last: for sounds, people and tests
  arrive(t, s) {
    t.st = 'open'
    t.tm = 0
    t.at = s
    t.told = -1
    this.stats.stops++
    t.last = t.w.open[1] && t.k === t.w.stop.length - 1
    t.turn = !t.last && t.k === t.w.stop.length - 1
    t.mid = false
    const end = t.last || t.turn
    t.go = end ? 15 : 8 + 5 * this.r() + 4 * t.load
    this.tell('arrive', t, s)
  }
  stand(t, dt) {
    const s = t.at,
      i = s.side > 0 ? 1 : 0
    t.tm += dt
    const near =
      this.S.mode === 'walk' &&
      this.S.p &&
      Math.hypot(t.m[2].position.x - this.S.p.x, t.m[2].position.z - this.S.p.z) < 26
    if (t.st === 'open') {
      if (t.tm > 0.5) {
        if (!t.door[i]) this.tell('open', t, s)
        t.door[i] = Math.min(1, t.door[i] + dt / DOOR_T)
      }
      if (t.door[i] >= 1) {
        t.st = 'dwell'
        t.tm = 0
        t.hold = 0
        t.free = true
      }
    } else if (t.st === 'dwell') {
      const aim =
        t.turn && !t.mid
          ? 0
          : t.last
            ? 0.1
            : cl(
                (HOURS[Math.floor(this.S.hour) % 24] / 100) * (0.7 + 0.6 * Math.abs(Math.sin(t.id * 7.7 + t.k * 2.3))),
                0.02,
                0.95
              )
      t.load += cl(aim - t.load, -0.09 * dt, 0.05 * dt)
      if (t.turn && !t.mid && t.tm > 9) {
        t.mid = true
        this.reverse(t)
        return
      }
      let go = t.tm > t.go + t.hold
      if (this.S.cab && t === this.on && !t.last && !t.turn)
        go = t.tm > 1.6 && controls(this.K, this.input).throttle > 0.05 && !this.K.Space
      if (go && t.hold < 12 && near && this.coming(t)) {
        t.hold += 1
        go = false
      }
      if (go && t.mid && this.clock - ((this.outs ||= {})[t.w.k.slice(0, 2)] ?? -1e9) < H * 0.6) go = false
      if (go && this.on === t && t.last) this.out('This tram leaves the map here.') // the driver waits for somebody who is on his way to the door
      if (go) {
        t.st = 'warn'
        t.tm = 0
        this.tell('warn', t, s)
      }
    } else if (t.st === 'warn') {
      if (t.tm > 2) {
        t.st = 'shut'
        t.free = false
        this.tell('shut', t, s)
      }
    } else if (t.st === 'shut') {
      if (this.inDoor(t)) {
        t.st = 'open'
        t.tm = 0.5
        return
      }
      if ((t.door[i] = Math.max(0, t.door[i] - dt / DOOR_T)) === 0) {
        t.st = 'ready'
        t.tm = 0
        if (this.on === t && t.last) this.out('')
      }
    } else if (t.st === 'ready' && t.tm > 0.7) {
      if (t.mid) {
        ;(this.outs ||= {})[t.w.k.slice(0, 2)] = this.clock
        t.mid = false
      }
      t.st = 'run'
      t.k++
      t.stopReq = false
      t.at = null
      t.ask = 0
      this.stats.served++
      this.tell('go', t, s)
    }
  }
  reverse(t) {
    // at the end of the line the driver walks to the other end; every part of the tram stays where it is
    const a = t.w,
      b = this.way.ways[BACK[a.k]],
      x = a.at(t.d - LEN, this.o).x,
      z = this.o.z
    a.tr.splice(a.tr.indexOf(t), 1)
    b.tr.push(t)
    for (const h of t.held) for (const q of h.c.by) if (q.t === t) q.w = b
    for (const h of t.held.slice()) if (!b.cross.some((q) => q.c === h.c)) this.drop(t, h)
    t.held = t.held.map((h) => b.cross.find((q) => q.c === h.c))
    t.w = b
    t.path[0] = b
    t.d = b.find(x, z, 0, 400, 2)
    for (const c of b.cross) if (t.d > c.a - 14 && t.d - LEN < c.b + 2 && !t.held.includes(c)) this.take(t, c)
    t.k = 0
    t.at = b.stop[0]
    t.turn = false
    t.door.reverse()
    t.go = 8 + 5 * this.r()
    t.tm = 0
    t.info = null
    if (this.on === t) {
      const m = this.me
      if (m.i !== 1) m.i = 2 - m.i
      m.x = -m.x
      m.z = -m.z
      m.gx = m.gz = m.turn = 0
      if (m.seat)
        m.seat = CARS[m.i].seats.reduce((p, q) =>
          Math.hypot(q.x - m.x, q.z - m.z) < Math.hypot(p.x - m.x, p.z - m.z) ? q : p
        )
      m.yaw = null
    }
    this.place(t, true)
    if (this.S.cab && this.on === t) this.look(1)
    this.tell('turn', t, t.at)
  }
  coming(t) {
    const S = this.S,
      p = S.p,
      pl = t.at?.p
    if (!pl || S.speed < 0.5) return false
    const w = pl.way,
      k = w.find(p.x, p.z, pl.a - 12, pl.b + 12),
      u = w.off * pl.side
    return (
      u > 0 &&
      u < 9 &&
      k > pl.a - 11 &&
      k < pl.b + 11 &&
      (S.mx || 0) * (t.m[2].position.x - p.x) + (S.mz || 0) * (t.m[2].position.z - p.z) > 0
    )
  }
  inDoor(t) {
    if (this.on === t) return Math.abs(this.me.x) > 0.98 && !this.me.seat
    if (this.S.mode !== 'walk') return false
    const g = this.local(t, this.S.p)
    return g && Math.abs(g.x) < 1.72 && this.gap(t, g)
  }

  // ---------------------------------------------------------------- the player outside: walls and doors of a tram
  parts(t) {
    if (t.pn !== this.n) {
      t.pn = this.n
      this.crowd.cars.parts(t)
    }
    return t.r3
  }
  // the part of the tram beside a point, and the point in its space
  local(t, p) {
    const R = this.parts(t),
      g = (this.g ||= {})
    for (let i = 0; i < 3; i++) {
      toLocal(R[i].d.m, p.x, p.y, p.z, g)
      if (i === 0 ? g.z <= 0.02 && g.z > -13.6 : i === 2 ? g.z >= -0.02 && g.z < 13.6 : Math.abs(g.z) < JOIN.z) {
        g.i = i
        return Math.abs(g.x) < 4 ? g : null
      }
    }
    return null
  }
  gap(t, g) {
    for (const d of CARS[g.i].doors)
      if (d.side * g.x > 0 && t.door[d.side > 0 ? 1 : 0] > 0.75 && Math.abs(g.z - d.z) < d.w / 2 - 0.12) return d
    return null
  }
  // called while walking: a tram is a wall, except at an open door
  body(p) {
    for (const t of this.trams) {
      if (
        !t.w ||
        Math.abs(t.m[2].position.x - p.x) > 32 ||
        Math.abs(t.m[2].position.z - p.z) > 32 ||
        Math.abs(t.m[2].position.y - p.y) > 4
      )
        continue
      const g = this.local(t, p)
      if (!g || g.y > 3.4 || g.y < -1.2) continue
      const a = Math.abs(g.x),
        nose = g.i === 0 ? g.z + 13.05 : g.i === 2 ? 13.05 - g.z : 9
      if (a > 1.62 || nose < -0.28) continue
      const d = this.gap(t, g),
        m = t.r3[g.i].d.m
      if (d && g.y > -0.3) {
        if (a < 1.46) {
          this.board(t, g, d)
          return true
        }
        continue
      }
      if (nose < 0.5 && nose < 1.62 - a) g.z += (g.i ? 1 : -1) * (nose + 0.28)
      else g.x = Math.sign(g.x || 1) * 1.62
      toWorld(m, g.x, g.y, g.z, this.q)
      p.x = this.q.x
      p.z = this.q.z
    }
    return false
  }
  board(t, g, d) {
    const S = this.S,
      m = this.me
    this.on = t
    t.riding = true
    S.ride = t
    S.mode = 'tram'
    if (S.cam) S.cam = 0
    this.front = false
    m.i = g.i
    m.x = cl(g.x, -1.3, 1.3)
    m.z = d ? cl(g.z, d.z - d.w / 2 + 0.21, d.z + d.w / 2 - 0.21) : g.z
    m.seat = null
    m.eye = EYE_STAND
    m.y0 = 0
    m.sx = m.sz = m.vx = m.vz = 0
    m.yaw = null
    m.gx = m.gz = m.turn = 0
    m.in = this.clock
    this.tell('board', t, null)
    if (!this.told) {
      this.told = true
      this.toast(
        `Raitiovaunu ${t.w.no}, ${t.w.to}`,
        'Walk about, sit down or stand at the front window. The tram stops everywhere.',
        6500
      )
    }
  }
  // the nearest open door of a tram seen from outside or inside
  doorNear(t, i, x, z, r) {
    let b = null,
      bd = r
    for (const d of CARS[i].doors)
      if (t.door[d.side > 0 ? 1 : 0] > 0.75) {
        const e = Math.hypot(d.x - x, d.z - z)
        if (e < bd) {
          bd = e
          b = d
        }
      }
    return b
  }
  // out to the platform beside door d, or beside the nearest one
  out(why) {
    const t = this.on,
      S = this.S,
      m = this.me
    if (!t) return
    const at = t.at,
      side = at ? at.side : 1
    let b = null,
      bd = 1e9
    toWorld(this.parts(t)[m.i].d.m, m.x, 0, m.z, this.q)
    const X = this.q.x,
      Z = this.q.z
    CARS.forEach((c, i) =>
      c.doors.forEach((d) => {
        if (d.side !== side) return
        toWorld(t.r3[i].d.m, d.side * 1.95, FLOOR, d.z, this.q)
        const e = Math.hypot(this.q.x - X, this.q.z - Z)
        if (e < bd) {
          bd = e
          b = [this.q.x, this.q.y, this.q.z, i, d]
        }
      })
    )
    this.exit(t, b[0], b[1], b[2], yawOf(t.r3[b[3]].d.m) - (side * Math.PI) / 2)
    if (why) this.toast(`${at ? at.name : t.w.to}`, why, 5200)
  }
  exit(t, x, y, z, yaw, why0 = true) {
    const S = this.S
    S.mode = 'walk'
    S.cam = 0
    S.cab = false
    S.ride = null
    t.riding = false
    this.on = null
    const g = this.W.ground(x, z, y)
    S.p.set(x, Math.abs(g - y) < 0.6 ? g : y, z)
    if (why0) S.speed = 0
    S.vy = 0
    S.on = true
    S.wet = 0
    S.climb = null
    S.speed = Math.min(S.speed, 2.3)
    if (yaw !== undefined) S.yaw = yaw
    this.tell('off', t, t.at)
  }

  // ---------------------------------------------------------------- the player inside
  // Moves in the space of the part he is in, so the tram carries him along whatever it does.
  cab(on) {
    if (!this.on) return
    this.S.cab = on
    if (on) {
      if (this.me.seat) this.rise()
      this.me.x = cl(this.me.x, -0.6, 0.6)
      this.S.speed = 0
      this.S.idle = 5
      this.look(1)
    } else {
      this.look(0)
      // in place of how to drive, which would be left standing
      this.toast('Passenger', `Walk to a door and press ${key('E')} to get off at a stop.`, 5200)
    }
  }
  walk(dt) {
    if (this.S.cab && this.on) return
    const S = this.S,
      K = this.K,
      I = this.input,
      t = this.on,
      m = this.me
    if (!t) {
      S.mode = 'walk'
      return
    }
    const an = Math.hypot(I.x, I.y),
      f = an > 0.2 ? -I.y : (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0),
      s = an > 0.2 ? I.x : (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0),
      l = Math.hypot(f, s),
      inside = !S.cam && !this.front
    if (this.front || S.cam) {
      if (this.front && l > 0.5 && (m.push = (m.push || 0) + dt) > 0.25) {
        this.front = false
        m.push = 0
      } else if (l < 0.3) m.push = 0
      S.speed = 0
      return
    }
    if (m.seat) {
      S.speed = 0
      if (l > 0.5) {
        if ((m.push = (m.push || 0) + dt) > 0.25) this.rise()
      } else m.push = 0
      return
    }
    const top = K.ShiftLeft || K.ShiftRight ? 2.6 : an > 0.2 ? 0.5 + 1.1 * an : 1.45
    S.speed += ((l ? top : 0) - S.speed) * Math.min(1, dt * 9)
    if (S.speed < 0.02 || !inside) {
      S.speed = Math.max(0, S.speed)
      if (S.speed < 0.02) return
    }
    const a = S.yaw - yawOf(this.parts(t)[m.i].d.m)
    if (l) {
      m.dx = (-Math.sin(a) * f + Math.cos(a) * s) / l
      m.dz = (-Math.cos(a) * f - Math.sin(a) * s) / l
      S.mx = (-Math.sin(S.yaw) * f + Math.cos(S.yaw) * s) / l
      S.mz = (-Math.cos(S.yaw) * f - Math.sin(S.yaw) * s) / l
      S.face = Math.atan2(-S.mx, -S.mz)
    }
    const x0 = m.x,
      z0 = m.z
    let r = S.speed * dt
    const n = Math.max(1, Math.ceil(r / 0.06))
    r /= n
    for (let k = 0; k < n; k++) if (this.move(t, m.dx * r, m.dz * r, r)) return
    const go = Math.hypot(m.x - x0, m.z - z0)
    if (go < S.speed * dt * 0.3 && Math.abs(m.z) < 14) S.speed *= 1 - Math.min(1, dt * 4)
    const pp = m.bob
    m.bob += go * 3.9
    if (Math.floor(m.bob / Math.PI) !== Math.floor(pp / Math.PI)) this.hear?.('step', t, S.speed)
  }
  ok(t, x, z) {
    return floorAt(this.me.i, x, z, t.door) !== null
  }
  move(t, dx, dz, r) {
    const m = this.me,
      S = this.S,
      j = nextCar(m.i, m.z + dz)
    if (j >= 0 && Math.abs(m.x) <= JOIN.half) {
      const R = this.parts(t),
        q = this.q
      toWorld(R[m.i].d.m, m.x, FLOOR, m.z + dz, q)
      toLocal(R[j].d.m, q.x, q.y, q.z, q)
      const z = j === 1 ? cl(q.z, -JOIN.z, JOIN.z) : j === 0 ? Math.min(0, q.z) : Math.max(0, q.z),
        x = cl(q.x, -JOIN.half + 0.01, JOIN.half - 0.01),
        y0 = yawOf(R[m.i].d.m)
      m.i = j
      m.x = x
      m.z = z
      m.yaw = yawOf(R[j].d.m)
      void y0
      const a = S.yaw - m.yaw
      void a
      return false
    }
    if (this.ok(t, m.x + dx, m.z + dz)) {
      m.x += dx
      m.z += dz
    } else {
      const h = Math.abs(dx) > Math.abs(dz) * 0.25,
        k = Math.abs(dz) > Math.abs(dx) * 0.25
      if (Math.abs(dx) > 1e-5 && this.ok(t, m.x + dx, m.z)) m.x += dx
      else if (h && Math.abs(dx) >= Math.abs(dz)) {
        for (const e of [0.08, 0.18, 0.3, 0.42]) {
          const s = this.ok(t, m.x + dx, m.z + e) ? 1 : this.ok(t, m.x + dx, m.z - e) ? -1 : 0
          if (s && this.ok(t, m.x, m.z + s * r)) {
            m.z += s * r * 0.8
            break
          }
        }
      } // round the corner of a seat or a door post
      if (Math.abs(dz) > 1e-5 && this.ok(t, m.x, m.z + dz)) m.z += dz
      else if (k && Math.abs(dz) > Math.abs(dx))
        for (const e of [0.08, 0.18, 0.3, 0.45, 0.6]) {
          const s = this.ok(t, m.x + e, m.z + dz) ? 1 : this.ok(t, m.x - e, m.z + dz) ? -1 : 0
          if (s && this.ok(t, m.x + s * r, m.z)) {
            m.x += s * r * 0.8
            break
          }
        }
    }
    if (Math.abs(m.x) > 1.68) {
      const R = this.parts(t)
      toWorld(R[m.i].d.m, m.x, FLOOR, m.z, this.q)
      this.exit(t, this.q.x, this.q.y, this.q.z, undefined, false)
      return true
    }
    return false
  }
  rise() {
    const m = this.me,
      x0 = m.x
    m.seat = null
    m.push = m.turn = 0
    const z = m.z
    m.x = cl(m.x, -0.14, 0.14)
    if (!floorAt(m.i, m.x, z))
      for (const e of [0.2, -0.2, 0.4, -0.4])
        if (floorAt(m.i, m.x, z + e) !== null) {
          m.z = z + e
          break
        }
    m.gx = x0 - m.x
    m.gz = z - m.z
  }
  taken(t, i, s) {
    return !!this.crowd.cabin?.taken?.(t, i, s)
  } // a passenger sits there
  seat() {
    const S = this.S,
      m = this.me,
      t = this.on,
      a = S.yaw - yawOf(this.parts(t)[m.i].d.m),
      fx = -Math.sin(a),
      fz = -Math.cos(a)
    let b = null,
      bd = 1.05
    for (const s of CARS[m.i].seats) {
      const x = s.x - m.x,
        z = s.z - m.z,
        d = Math.hypot(x, z)
      if (d > 1.15 || this.taken(t, m.i, s)) continue
      const e = d - 0.45 * ((x * fx + z * fz) / (d || 1))
      if ((x * fx + z * fz) / (d || 1) > 0.25 && e < bd) {
        bd = e
        b = s
      }
    }
    return b
  }
  // what the use button does now
  offer() {
    const S = this.S,
      t = this.on,
      m = this.me
    if (S.mode === 'tram') {
      if (!t) return null
      const at = t.at,
        open = t.door[0] > 0.75 || t.door[1] > 0.75
      if (S.cab) {
        if (at && open && t.st !== 'shut') return { t: 'ride', do: 'platform', s: 'get off at ' + at.name }
        return { t: 'ride', do: 'release', s: 'return to passenger mode' }
      }
      if (this.front) return { t: 'ride', do: 'back', s: 'step back from the window' }
      if (S.cam) return { t: 'ride', do: 'view', s: 'look from inside' }
      if (m.seat) return { t: 'ride', do: 'rise', s: 'stand up' }
      const d = open && t.st !== 'shut' && this.doorNear(t, m.i, m.x, m.z, 1.75),
        b = S.yaw - yawOf(this.parts(t)[m.i].d.m)
      if (d && ((d.x - m.x) * -Math.sin(b) + (d.z - m.z) * -Math.cos(b) > 0.1 || Math.abs(m.x) > 0.6))
        return { t: 'ride', do: 'off', s: `get off at ${at?.name || ''}` }
      const q = this.seat()
      if (q) return { t: 'ride', do: 'sit', seat: q, s: 'sit down' }
      if (m.i === 0 && m.z < -9.6) return { t: 'ride', do: 'front', s: 'look out of the front window' }
      const n = t.w.stop[t.k]
      if (
        n &&
        t.st === 'run' &&
        !t.stopReq &&
        Math.abs(m.x) + Math.min(...CARS[m.i].doors.map((e) => Math.abs(e.z - m.z))) < 1.6
      )
        return { t: 'ride', do: 'stop', s: `press the stop button for ${n.name}` }
      return null
    }
    if (S.mode !== 'walk') return null
    for (const u of this.trams)
      if (
        u.w &&
        u.at &&
        !u.last &&
        Math.abs(u.m[2].position.x - S.p.x) < 30 &&
        Math.abs(u.m[2].position.z - S.p.z) < 30
      ) {
        const g = this.local(u, S.p)
        if (g && g.y > -0.35 && g.y < 2) {
          const d = this.doorNear(u, g.i, g.x, g.z, 2.6)
          if (d) return { t: 'ride', do: 'in', o: u, d, i: g.i, s: `board line ${u.w.no} to ${u.w.to}` }
        }
      }
    return null
  }
  use(n) {
    const S = this.S,
      t = this.on,
      m = this.me
    if (n.do === 'platform') return this.out()
    if (n.do === 'release') return this.cab(false)
    if (n.do === 'in') {
      this.g.i = n.i
      this.board(n.o, { i: n.i, x: n.d.side * 0.3, z: n.d.z }, n.d)
      return
    }
    if (n.do === 'off') {
      const d = this.doorNear(t, m.i, m.x, m.z, 1.9)
      if (d) {
        toWorld(this.parts(t)[m.i].d.m, d.side * 1.95, FLOOR, d.z, this.q)
        this.exit(t, this.q.x, this.q.y, this.q.z, yawOf(t.r3[m.i].d.m) - (d.side * Math.PI) / 2)
      }
    }
    if (n.do === 'sit') {
      m.seat = n.seat
      m.gx = m.x - n.seat.x
      m.gz = m.z - n.seat.z
      m.x = n.seat.x
      m.z = n.seat.z
      m.turn = 0.8
      m.ta = n.seat.a
      S.speed = 0
    } // gx, gz: the eyes follow in half a second
    if (n.do === 'rise') this.rise()
    if (n.do === 'front') this.look(1)
    if (n.do === 'back') this.look(0)
    if (n.do === 'view') this.look(0)
    if (n.do === 'stop') {
      t.stopReq = true
      this.tell('press', t, t.w.stop[t.k])
    }
  }
  look(k) {
    const a = this.on && yawOf(this.parts(this.on)[this.me.i].d.m),
      m = this.me
    if (this.on && k && !this.front && !this.S.cam) m.back = [this.S.yaw - a, this.S.pitch]
    if (this.on && k === 2) {
      this.S.yaw = a - 0.42
      this.S.pitch = -0.1
      m.yi = -1
    }
    if (this.on && !k && m.back) {
      this.S.yaw = a + m.back[0]
      this.S.pitch = m.back[1]
      m.back = null
      m.yi = -1
    }
    this.front = k === 1
    this.S.cam = k === 2 ? 1 : 0
    if (k === 1 && this.on) {
      this.S.yaw = yawOf(this.parts(this.on)[0].d.m)
      this.S.pitch = -0.08
    }
  } // 0 where he stands, 1 the front window, 2 from outside
  cycle() {
    this.look(this.S.cab ? (this.front ? 2 : 1) : this.front ? 2 : this.S.cam ? 0 : 1)
    if (this.S.cab && this.S.cam) {
      this.S.pitch = -0.24
      this.S.td = null
    }
  }
  // after the trams have moved: the passenger goes with them, his view turns with the part he is in
  passenger(dt) {
    const S = this.S,
      t = this.on,
      m = this.me
    if (S.mode !== 'tram' || !t) return
    if (!t.w) {
      this.out('')
      return
    }
    const i = this.front || S.cab ? 0 : m.i,
      M = this.parts(t)[i].d.m,
      y = yawOf(M)
    if (m.yaw !== null && m.yi === i) S.yaw += wrap(y - m.yaw)
    m.yaw = y
    m.yi = i
    if (m.turn > 0) {
      m.turn -= dt
      const k = 1 - Math.exp(-dt * 6)
      if (!this.front && !S.cam) {
        S.yaw += wrap(y + m.ta - S.yaw) * k
        S.pitch += (-0.04 - S.pitch) * k
      }
    }
    toWorld(M, m.x, FLOOR, m.z, this.q)
    if (!this.front && !S.cab) S.p.set(this.q.x, this.q.y, this.q.z)
    else {
      toWorld(M, 0.3, FLOOR, -9.8, this.q)
      S.p.set(this.q.x, this.q.y, this.q.z)
    }
    if (S.cab && (S.idle += dt) > 1.25) {
      const f = -Math.expm1(-3.2 * dt)
      S.yaw += wrap(y - (S.cam ? 0.52 : 0) - S.yaw) * f
      S.pitch += ((S.cam ? -0.24 : -0.075) - S.pitch) * f
    }
    // bodies give way a little: a soft spring pulled by braking, starting and curves
    const w = t.w,
      lat = t.v * t.v * w.K[cl(Math.round(t.d - 6 - m.i * 12), 0, w.n - 1)],
      ax = cl(-lat, -1.2, 1.2),
      az = cl(t.acc, -2, 2)
    if (dt) {
      const k = 55,
        c = 11,
        h = Math.min(dt, 0.04)
      m.vx += (ax * 1.6 - m.sx * k - m.vx * c) * h
      m.vz += (az * 1.6 - m.sz * k - m.vz * c) * h
      m.sx = cl(m.sx + m.vx * h, -0.06, 0.06)
      m.sz = cl(m.sz + m.vz * h, -0.07, 0.07)
    }
    S.lastT = y
  }
  // where the eyes are. third(d, h, side) is the view from outside of main.js
  eye(cp, dt, third) {
    const S = this.S,
      t = this.on,
      m = this.me
    if (!t) return
    if (S.cam) {
      this.roll = 0
      third(S.cab ? 24 : 16, S.cab ? 3.8 : 3.1, 0)
      return
    }
    const q = this.q,
      R = t.r3,
      k = m.seat ? 0.35 : this.front ? 0.5 : 1,
      amp = Math.min(1, t.v / 9) * 0.004,
      gk = Math.exp(-dt * 6.5),
      T = S.time,
      n = Math.sin(T * 7.1) * 0.6 + Math.sin(T * 11.3 + 1) * 0.4
    m.eye += ((m.seat ? EYE_SIT : EYE_STAND) - m.eye) * Math.min(1, dt * 6)
    if (this.front) {
      const f = CARS[0].front
      toWorld(R[0].d.m, f.x + m.sx * k, f.y + n * amp * 0.6, f.z, q)
    } else
      toWorld(
        R[m.i].d.m,
        m.x + m.gx + m.sx * k,
        m.eye + n * amp * k + (m.seat ? 0 : Math.abs(Math.sin(m.bob)) * 0.028 * Math.min(1, S.speed)),
        m.z + m.gz + m.sz * k,
        q
      )
    cp.set(q.x, q.y, q.z)
    m.gx *= gk
    m.gz *= gk
    this.roll = -m.sx * 0.22 * k + Math.sin(T * 1.7) * amp * 0.35
  }

  // ---------------------------------------------------------------- when the next ones come
  eta(t, w, k) {
    let s = 0
    if (t.w !== w) return 0
    const d = t.d,
      n = w.stop[k]
    s = w.T[Math.min(w.n - 1, n.d | 0)] - w.T[Math.min(w.n - 1, d | 0)] + 6
    for (let i = t.k; i < k; i++) s += 28
    if (t.at) s += Math.max(0, (t.go || 12) - t.tm)
    return Math.max(0, s)
  }
  // departures from a platform: line, where to, seconds; the first ones
  departures(p, n = 3) {
    const l = [],
      turn = p.name === 'Sorin aukio',
      at = (s) => (turn ? s.name === p.name : s.p === p)
    for (const t of this.trams) {
      const w = t.w
      if (!w) continue
      const k = w.stop.findIndex(at),
        z = w.stop.length - 1,
        b = this.way.ways[BACK[w.k]]
      if (k < 0 || k < t.k) {
        const j = b.stop.findIndex(at)
        if (j > 0)
          l.push({
            no: b.no,
            to: b.to,
            s: this.eta(t, w, z) + 50 + b.T[b.stop[j].d | 0] - b.T[b.stop[0].d | 0] + j * 28,
            t,
            here: false
          })
        continue
      }
      const here = t.k === k && t.st !== 'run'
      if (k === z)
        l.push({ no: b.no, to: b.to, s: here ? Math.max(5, 24 - t.tm) : this.eta(t, w, k) + 34, t, here: false })
      else l.push({ no: w.no, to: w.to, s: here ? 0 : this.eta(t, w, k), t, here })
    }
    for (const [k, key] of [
      ['1W', '1W'],
      ['1E', '1E'],
      ['3W', '3WB']
    ]) {
      const w = this.way.ways[key],
        i = w.stop.findIndex((s) => (turn ? s.name === p.name : s.p === p))
      if (i < 0 || !w.open[0]) continue
      for (let c = 0; c < 2; c++)
        l.push({
          no: w.no,
          to: turn ? 'Hervanta' : w.to,
          s: Math.max(0, this.next[k]) + c * H + w.T[w.stop[i].d | 0] - w.T[LEN + 1] + i * 28 + (turn ? 34 : 0),
          t: null,
          here: false
        })
    }
    l.sort((a, b) => a.s - b.s)
    l.length = Math.min(l.length, n)
    return l
  }
  static time(d) {
    return d.here
      ? 'now'
      : d.s < 90
        ? `${Math.max(5, Math.round(d.s / 5) * 5)}\u00a0s`
        : `${Math.round(d.s / 60)}\u00a0min`
  }
  boards() {
    // twice a second: what the screens in the trams say
    const S = this.S
    for (const t of this.trams) {
      const w = t.w
      if (!w) continue
      const d = Math.hypot(t.hx - S.p.x, t.hz - S.p.z)
      if (d > 120 && t.info) continue
      const k = t.k,
        st = []
      for (let i = k; i < Math.min(w.stop.length, k + 4); i++)
        st.push([w.stop[i].name, t.at && i === k ? '' : `${Math.max(1, Math.round(this.eta(t, w, i) / 60))} min`])
      if (st.length < 4 && w.end !== st.at(-1)?.[0]) st.push([w.end, ''])
      t.info = { line: String(w.no), dest: w.to, stops: st, sign: t.stopReq && !t.at ? 'Pysähtyy' : '' }
    }
    for (const t of this.trams)
      if (t.w && t.st === 'run' && t.told !== t.k && t.w.stop[t.k] && t.d > (t.w.stop[t.k - 1]?.d ?? -99) + 30) {
        t.told = t.k
        this.tell('next', t, t.w.stop[t.k])
      }
    this.show?.()
  }
  above() {
    const p = S0
    p.x = this.S.p.x
    p.y = this.S.p.y + 9
    p.z = this.S.p.z
    return p
  } // for the cars: a passenger is not somebody who stands in the street
  // for the people on foot: trams near the player as long boxes they wait for and do not walk into
  near(l, p) {
    let n = 0
    for (const t of this.trams) {
      if (!t.w || Math.abs(t.m[2].position.x - p.x) > 95 || Math.abs(t.m[2].position.z - p.z) > 95) continue
      for (let i = 0; i < 5; i++) {
        const m = t.m[i],
          b = (this.bx ||= [])[n++] || (this.bx[n - 1] = { kt: { W: 2.75, L: 7.7 } })
        b.x = m.position.x
        b.y = m.position.y
        b.z = m.position.z
        b.a = m.rotation.y
        b.v = t.v
        l.push(b)
      }
    }
    this.crew?.push(this.crowd.folk.live)
  }
}
