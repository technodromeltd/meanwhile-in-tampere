// How the traffic behaves at junctions: signals with amber and a moment when everybody waits, one car after the other where ways cross,
// room to the car ahead over several short pieces of street, people who are about to cross, buses at their stops, indicators.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  wrap = (a) => a - Math.round(a / 6.283185307) * 6.283185307,
  GREEN = 14,
  AMBER = 2.6,
  CLEAR = 2.2
export class Rules {
  constructor(T, W) {
    this.T = T
    this.W = W
    this.N = T.net
    this.t = 0
    this.cross = new Map()
    this.o = {}
    const N = this.N,
      inn = new Map()
    for (const e of N.e) if (!e.q.t) (inn.get(e.b) || inn.set(e.b, []).get(e.b)).push(e)
    // a junction is a node where more than one street comes in; how far before it one waits depends on the width of the others
    for (const [n, l] of inn) {
      const q = new Set(l.map((e) => e.q))
      for (const e of N.out.get(n) || []) q.add(e.q)
      if (q.size > 2 || l.length > 2) this.cross.set(n, { l: [], w: Math.max(...[...q].map((k) => k.w)) })
    }
    for (const e of N.e) {
      const p = e.p,
        k = p.length - 1
      e.out = Math.atan2(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])
      e.in = Math.atan2(p[1][0] - p[0][0], p[1][1] - p[0][1])
      e.x = this.cross.get(e.b) || null
    }
    for (const e of N.e)
      if (e.x) {
        let w = 0
        for (const f of [...(inn.get(e.b) || []), ...(N.out.get(e.b) || [])])
          if (f.q !== e.q && Math.abs(Math.sin(f.in - e.out)) > 0.5) w = Math.max(w, f.q.w)
        e.stop = clamp(w / 2 + 2.2, 4.5, 11)
      }
    // zebra crossings: where a footpath goes over a street
    this.zeb = 0
  }
  // the piece after the next one is chosen early, so the indicator knows and the eyes reach further
  next(c, e) {
    const n = c.n2 && c.n2.a === e.b && c.n2f === e ? c.n2 : null
    c.n2 = null
    return n
  }
  // does the signal rem metres on stop a car that drives v: red, or amber with room to stop? ew = the signal belongs to the street that runs east-west (nets.js posts)
  red(ew, T, rem, v) {
    const ph = (T.time || 0) % GREEN
    if (ew === !!T.phase || ph < CLEAR) return (v * v) / 9 < rem + 2.5
    return ph > GREEN - AMBER && rem > (v * v) / 5 + 3
  }
  // called for every car: returns the free distance ahead; this.vt = no faster than this
  look(c, e, dt, p, folk, D0) {
    const T = this.T,
      o = this.o,
      v = c.v,
      rem = e.L - c.d,
      n = c.nx,
      hl = (c.kt?.L || 4.4) / 2,
      big = c.bus ? 4 : 0
    let gap = 1e9
    this.vt = 99
    if (n && !c.n2) {
      c.n2 = T.net.next(n, T.r)
      c.n2f = n
    }
    const reach = 9 + v * 2.6
    // cars two and three pieces on
    if (n && rem + n.L < reach + 8)
      for (const f of T.net.out.get(n.b) || [])
        for (const q of f.cars)
          if (q !== c && q.d < reach && (f === c.n2 || q.d < 5) && !(f.q.two && T.flow.beside(c, q)))
            gap = Math.min(gap, rem + n.L + q.d - (q.len || 0))
    // a turn of the street ahead: slow down in time; the bend after the next one too
    if (n) {
      const a = Math.abs(wrap(n.in - e.out))
      if (a > 0.35) this.vt = Math.min(this.vt, Math.sqrt((a > 1 ? 11 : 26) + 2 * 1.7 * Math.max(0, rem - 3)))
      if (c.n2) {
        const b = Math.abs(wrap(c.n2.in - n.out))
        if (b > 0.35) this.vt = Math.min(this.vt, Math.sqrt((b > 1 ? 11 : 26) + 2 * 1.7 * Math.max(0, rem + n.L - 3)))
      }
    }
    // signal
    const st = (e.stop || 5) + hl + big * 0.5
    if (e.q.s && rem < 48 && rem > st - 2.5 && this.red(Math.abs(Math.sin(e.out)) > 0.7071, T, rem - st, v))
      gap = Math.min(gap, rem - st + 7.5)
    // one after the other over a crossing
    if (e.x && n && rem < Math.max(st + 1.5, st + (v * v) / 5 + v * 0.35)) {
      if (!this.ask(c, e, n, e.x, dt) && rem > st - 3) gap = Math.min(gap, Math.max(0, rem - st) + 7.5)
    }
    if (c.jn && (c.jn.e !== e || rem > 60)) {
      const j = c.jn
      if (
        (e !== j.e && c.d > hl + 3.5 + (j.x.w || 6) / 2 && e !== j.e) ||
        (e === j.n && c.d > Math.min(e.L - 0.5, hl + 4 + j.x.w / 2)) ||
        (e !== j.e && e !== j.n)
      )
        this.leave(c)
    }
    // people beside the lane who walk towards it: the car waits before the crossing and lets them over
    if (folk && D0 < 75 && v < 16) {
      const s = Math.sin(c.a),
        k = Math.cos(c.a),
        x = c.mx ?? c.x,
        z = c.mz ?? c.z
      for (const w of folk) {
        const X = w.x - x,
          Z = w.z - z,
          f = -(X * s + Z * k) - hl
        if (f < 0.5 || f > 24) continue
        const l = X * k - Z * s,
          al = Math.abs(l)
        if (al < 1.3 || al > 4.6 || Math.abs(w.y - c.y) > 2 || !(w.v > 0.3) || (w.mv ?? 1) < 0.3) continue
        const to = (-Math.sin(w.a) * k + Math.cos(w.a) * s) * -Math.sign(l)
        if (to < 0.75) continue
        if (f > (v * v) / 9) gap = Math.min(gap, f + hl + 4.6)
      }
    }
    if (c.bus) gap = this.serve(c, e, dt, gap)
    if (c.tx) gap = gap // a taxi drives like the others
    this.blink(c, e, n, rem, dt)
    return gap
  }
  // first come, first served; those whose ways do not cross go together
  ask(c, e, n, x, dt) {
    if (c.jn) {
      if (c.jn.x === x && c.jn.e === e) {
        c.jn.t += c.v < 0.2 ? dt : 0
        if (c.jn.t > 7 && c.v < 0.2) {
          this.leave(c)
          c.jw = 2.5
          return false
        }
        return true
      }
      this.leave(c)
    }
    if (c.jw > 0) {
      c.jw -= dt
      return false
    }
    if (x.inn && !x.sig && this.T.flow?.give(c, e, n, x)) {
      if (c.jp?.x !== x) c.jp = { x, t: 0 }
      c.jp.t += dt
      return false
    }
    if (this.busy(c, e, n, x)) return false
    x.l.push((c.jn = { c, x, e, n, t: 0 }))
    return true
  }
  // is somebody on the crossing whose way touches the one from e to n
  busy(c, e, n, x) {
    const my = wrap(n.in - e.out)
    for (let i = x.l.length - 1; i >= 0; i--) {
      const j = x.l[i],
        q = j.c
      if (q === c) continue
      if ((q.jn !== j && q.jk !== j) || !q.e || q.hit) {
        x.l.splice(i, 1)
        continue
      }
      if (j.e === e || e.zip?.includes(j.e)) continue
      const a = wrap(j.e.out - e.out),
        opp = Math.abs(a) > 2.5,
        left = my > 0.4,
        ql = wrap(j.n.in - j.e.out) > 0.4
      if (opp && !left && !ql) continue
      if (opp && left && ql) continue
      if (j.n !== n && my < -0.4 && !ql && wrap(j.n.in - j.e.out) < -0.4) continue
      return true
    }
    return false
  }
  // somebody who has waited long enough, or is in the middle already: the others let him
  force(c, e, n, x) {
    if (c.jn?.x === x) return
    this.leave(c)
    x.l.push((c.jn = { c, x, e, n, t: 0 }))
  }
  leave(c) {
    const k = c.jk
    if (k) {
      const i = k.x.l.indexOf(k)
      if (i >= 0) k.x.l.splice(i, 1)
      c.jk = null
    }
    const j = c.jn
    if (!j) return
    const i = j.x.l.indexOf(j)
    if (i >= 0) j.x.l.splice(i, 1)
    c.jn = null
  }
  // buses stop at the stops of their street for a while, with the indicator on
  serve(c, e, dt, gap) {
    if (!this.stops) {
      this.stops = new Map()
      const o = this.o
      for (const [x, z] of this.W.meta.stops) {
        let b = null,
          bd = 9
        for (const e of this.N.e) {
          if (e.q.t || e.L < 30 || Math.abs(e.p[0][0] - x) > e.L + 9 || Math.abs(e.p[0][1] - z) > e.L + 9) continue
          for (let i = 1; i < e.p.length; i++) {
            const [ax, az] = e.p[i - 1],
              l = e.s[i] - e.s[i - 1] || 1,
              dx = (e.p[i][0] - ax) / l,
              dz = (e.p[i][1] - az) / l,
              t = clamp((x - ax) * dx + (z - az) * dz, 0, l),
              X = x - ax - dx * t,
              Z = z - az - dz * t,
              d = Math.hypot(X, Z),
              side = -X * dz + Z * dx
            if (side > 0 && d < bd) {
              bd = d
              b = [e, e.s[i - 1] + t]
            }
          }
        }
        if (b && b[1] > 16 && b[1] < b[0].L - 14)
          (this.stops.get(b[0]) || this.stops.set(b[0], []).get(b[0])).push(b[1])
      }
    }
    c.halt = Math.max(0, c.halt || 0)
    const l = this.stops.get(e)
    if (c.atS && c.atS[0] !== e) c.atS = null
    if (!l) return gap
    for (const d of l) {
      if (c.atS && c.atS[1] === d && c.atS[2]) continue
      const f = d - c.d
      if (f < -2 || f > 40) continue
      if (!c.atS || c.atS[1] !== d) {
        c.atS = [e, d, false]
        c.halt = 7 + T_(c) * 6
      }
      c.pull = 1
      if (f < 1.6 && c.v < 0.5) {
        c.halt -= dt
        if (c.halt <= 0) c.atS[2] = true
      } else gap = Math.min(gap, f + 7.4)
      if (!c.atS[2]) return Math.min(gap, Math.max(0, f) + 7.4)
    }
    c.pull = 0
    return gap
  }
  // 1 left, 2 right, 0 none
  blink(c, e, n, rem, dt) {
    let s = 0
    if (n && rem < 34) {
      const a = wrap(n.in - e.out)
      if (e.x && a > 0.5) s = 1
      else if (e.x && a < -0.5) s = 2
      else if (c.n2 && n.L < 18) {
        const b = wrap(c.n2.in - n.out)
        if (Math.abs(b) > 0.5 && n.x) s = b > 0 ? 1 : 2
      }
    }
    if (!s && c.lastB && c.d < 8 && c.lastE !== e) s = c.lastB
    else {
      c.lastB = s
      c.lastE = e
    }
    if (c.sw && Math.abs((c.off || 0) - c.sw) > 0.3) s = c.sw > (c.off || 0) ? 2 : 1
    else if (!c.sw && Math.abs(c.off || 0) > 0.4) s = c.off > 0 ? 1 : 2
    if (c.bus && c.atS && !c.atS[2]) s = 2
    else if (c.bus && c.atS && c.atS[2] && c.v < 5 && c.d - c.atS[1] < 14) s = 1
    if (s !== c.bl) {
      c.hb = (c.hb || 0) - dt
      if (c.hb <= 0) {
        c.bl = s
        c.hb = 0.5
        c.bt = 0
      }
    } else c.hb = 0.12
    c.bt = (c.bt || 0) + dt
    c.lit = c.bl && c.bt % 0.72 < 0.38 ? c.bl : 0
  }
}
const T_ = (c) => (c.e_ ? (c.e_[0][3] * 7.7) % 1 : 0.5)
