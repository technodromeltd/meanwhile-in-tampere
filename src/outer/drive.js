// How every car of the traffic drives as soon as the nets of the outer world are up: one rule book for the centre and for the outer squares, so nothing changes hands at the border.
// actors.js Traffic.update gives the whole step to Drive.run. The player's own car is a car of the nets like any other (`me`): the others follow it, let it in and drive round it, and the assistant asks the same questions as they do.
//   lane     lat()     metres to the right of the street's line; lanes run into each other where streets change their width or split
//   ahead    lead()    whoever is in front on the way, over any number of short pieces, by place and width and not by the name of the lane
//   crossing junction()signals, who goes first, no stopping on a crossing whose way out is full
//   space    guard()   whatever else stands or moves across the way: the last safety, by the outlines of the vehicles
//   round    pass()    buses at a stop, broken down or waiting cars: only when nobody comes the other way
import { Lines } from './lines.js'
import { Kerb } from './kerbside.js'
const { atan2, sin, cos, abs, min, max, sqrt, sign } = Math,
  hypot = (x, y) => sqrt(x * x + y * y),
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  wrap = (a) => a - Math.round(a / 6.283185307) * 6.283185307,
  ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
export const front = (c) => c.kt?.fr ?? (c.bus ? 2.75 : (c.kt?.L || 4.4) / 2),
  back = (c) => c.tb ?? c.kt?.bk ?? (c.bus ? 11.25 : (c.kt?.L || 4.4) / 2),
  half = (c) => (c.kt?.W || 1.84) / 2
// the speed that still lets one stop s metres on, or behind somebody who does vl: b braking, t time to think
export const safe = (s, vl = 0, b = 3.2, t = 0.9, s0 = 2) =>
  s <= s0 ? vl * max(0, s / s0) * 0.9 : max(0, -b * t + sqrt(b * b * t * t + vl * vl + 2 * b * (s - s0)))
const BLEND = 30,
  BIKE = { L: 1.8, W: 0.7, name: 'bike' },
  two = (e) => e.q.two || (!e.q.ln && e.q.o && e.q.w > 6.5)
export class Drive {
  constructor(F) {
    // Flow
    const T = F.T
    Object.assign(this, { F, T, N: T.net, W: T.W, n: 0, me: null, list: [], o: {}, o2: {}, u: {} })
    T.drive = this
    this.lines = new Lines(this)
    this.kerb = new Kerb(this)
  }
  // ---- where the lanes run
  // lane 0 left, 1 right, at distance d; the ends o0, o1 are set by joints() of nets.js
  side(e, d, t) {
    const q = e.q
    if (!q.ln) return this.T.lane(q, t)
    const a = q.ln[t],
      B = min(q.k === 'm' || q.k === 'n' ? 60 : BLEND, e.L / 2)
    if (e.o0 && d < B) return e.o0[t] + (a - e.o0[t]) * ease(d / B)
    if (e.o1 && d > e.L - B) return e.o1[t] + (a - e.o1[t]) * ease((e.L - d) / B)
    return a
  }
  mid(c, e, d) {
    if (c.bk) return max(0.2, e.q.w / 2 - 1)
    const f = c.lf ?? (c.t === 1 ? 1 : 0),
      q = e.q
    if (c.bus || c.kt?.haul)
      if (!q.o && !q.two) {
        const a = this.side(e, d, 0)
        return a + clamp(q.w / 2 - 1.5 - a, 0, 0.35) + (c.mt || 0)
      }
    if (c.mt) return this.side(e, d, 0) + c.mt
    return f <= 0
      ? this.side(e, d, 0)
      : f >= 1
        ? this.side(e, d, 1)
        : this.side(e, d, 0) * (1 - f) + this.side(e, d, 1) * f
  }
  // also asked by vehicles3d.js for the wheels: everything together
  lat(c, e, d) {
    return this.mid(c, e, d) + (c.off || 0) + (e.sh && e === c.e ? this.T.ride.side(c) : 0)
  }
  // the place of c at d metres of its street (or beyond its end) with everything: X, Z and the direction. Round a corner it is a curve that keeps to its own side
  curve(c, d, o, x = c.off || 0) {
    let e = c.e,
      pe = c.pe,
      nx = c.nx
    if (d > e.L && nx) {
      d -= e.L
      pe = e
      e = nx
      nx = c.n2 && c.n2.a === e.b ? c.n2 : null
    }
    return this.on(c, pe, e, nx, d, o, x)
  }
  on(c, pe, e, nx, d, o, x) {
    const R = c.bus || c.kt?.haul ? 15 : 7 // long vehicles need a wide bend, or they swing over the other half of the street
    if (d > e.L) d = e.L
    if (pe && d < R && pe.b === e.a && abs(wrap(e.in - pe.out)) > 0.35) {
      const r = min(R, e.L / 2, pe.L / 2)
      if (d < r) return this.bend(c, pe, e, r, 0.5 + d / (2 * r), o, x)
    }
    if (nx && e.L - d < R && abs(wrap(nx.in - e.out)) > 0.35) {
      const r = min(R, e.L / 2, nx.L / 2)
      if (e.L - d < r) return this.bend(c, e, nx, r, 0.5 - (e.L - d) / (2 * r), o, x)
    }
    this.N.at(e, d, o)
    const l = this.mid(c, e, d) + x + (e.sh && e === c.e ? this.T.ride.side(c) : 0)
    o.X = o.x - o.dz * l
    o.Z = o.z + o.dx * l
    return o
  }
  bend(c, e, n, r, t, o, x) {
    const N = this.N,
      la = this.mid(c, e, e.L - r) + x,
      lb = this.mid(c, n, r) + x
    N.at(e, e.L - r, o)
    const ax = o.x - o.dz * la,
      az = o.z + o.dx * la,
      ux = o.dx,
      uz = o.dz
    N.at(n, r, o)
    const bx = o.x - o.dz * lb,
      bz = o.z + o.dx * lb,
      k = ux * o.dz - uz * o.dx,
      s = ((bx - ax) * o.dz - (bz - az) * o.dx) / k,
      v = ((bx - ax) * uz - (bz - az) * ux) / k,
      g = abs(k) > 0.2 && s > 0 && v < 0 ? 1 : 0,
      mx = g ? ax + ux * min(s, 2.4 * r) : (ax + bx) / 2,
      mz = g ? az + uz * min(s, 2.4 * r) : (az + bz) / 2,
      q = 1 - t
    o.X = q * q * ax + 2 * q * t * mx + t * t * bx
    o.Z = q * q * az + 2 * q * t * mz + t * t * bz
    const dx = q * (mx - ax) + t * (bx - mx),
      dz = q * (mz - az) + t * (bz - mz),
      l = hypot(dx, dz) || 1
    o.dx = dx / l
    o.dz = dz / l
    return o
  }
  next(e) {
    return e.st === undefined || e.stn !== this.F.ver ? this.straight(e) : e.st
  }
  straight(e) {
    let b = null,
      s = 0.9
    for (const n of this.N.out.get(e.b) || []) {
      if (n.q.t || (n.b === e.a && n.q === e.q)) continue
      const a =
        abs(wrap((n.in ?? 0) - (e.out ?? 0))) - (n.q.n && n.q.n === e.q.n ? 0.3 : 0) - (n.q.k === e.q.k ? 0.1 : 0)
      if (a < s) {
        s = a
        b = n
      }
    }
    e.stn = this.F.ver
    return (e.st = b)
  }
  // the i-th piece of the way of c
  way(c, i, e) {
    return i === 0 ? c.e : i === 1 ? c.nx : i === 2 && c.n2 && c.n2.a === c.nx.b ? c.n2 : e && this.next(e)
  }
  // ---- one picture
  run(dt, p, veh, time) {
    const { T, F } = this,
      X = T.crash,
      fine = 230
    this.n++
    this.p = p
    this.dt = dt
    T.phase = Math.floor(time / 14) % 2
    T.time = time
    F.tick(p, dt)
    X?.step(dt, p, veh)
    this.player(p, veh, dt)
    this.lines.tick(p, dt)
    this.kerb.tick(p, dt)
    const L = this.list
    L.length = 0
    for (const c of T.cars) if (c.e && !c.hit && abs(c.x - p.x) < 430 && abs(c.z - p.z) < 430) L.push(c)
    if (this.me?.on) L.push(this.me)
    const mine = X ? X.inWay(veh)?.filter((m) => !(veh && T.mine?.lk?.l.includes(m))) : veh ? null : T.inLane(T.mine),
      folk = T.folk?.on && T.folk.live
    this.mine = mine
    this.folk = folk
    for (const c of T.cars) if (!c.isTow) this.car(c, dt, p, veh, fine)
    if (T.v3) {
      for (const t of T.trams) T.tram(t, dt, p)
      return true
    }
    return false
  }
  // ---- the player's car as a member of the nets. While the assistant drives, it says itself where it is (assist.js)
  self() {
    return (this.me ||= {
      me: true,
      id2: -1,
      v: 0,
      on: false,
      e: null,
      d: 0,
      t: 1,
      lf: 1,
      off: 0,
      sw: 0,
      kt: null,
      idle: 0,
      e_: [[0, 0, 0, 0.5], []]
    })
  }
  set(m, e, d) {
    if (e !== m.e) {
      out(m.e?.cars, m)
      if (e) e.cars.push(m)
      m.e = e
    }
    m.d = d
  }
  player(p, veh, dt) {
    const S = this.F.O.G.S,
      A = S?.assist,
      m = this.self(),
      as = !!(A?.on && A.c === m && m.e),
      car = as ? A.me : veh && S?.mode === 'drive' ? S.car : null
    if (!car) {
      if (m.e) {
        this.T.rules?.leave(m)
        this.set(m, null, 0)
      }
      m.on = m.as = false
      return
    }
    const c = car,
      v = c === S.car ? S.v : c.v
    m.on = true
    m.as = as
    m.kt = c === S.car ? this.F.O.G.crowd?.cars?.me?.kt || m.kt : BIKE
    m.bus = false
    m.x = m.mx = c.x
    m.z = m.mz = c.z
    m.y = m.my = c.y
    m.a = c.a
    m.v = max(0, v)
    m.idle = abs(v) < 0.4 ? m.idle + dt : 0
    if (!as) {
      m.nx = m.n2 = m.jn = null
      m.sw = m.off = 0
      const k = this.find(c, m.e)
      k ? this.set(m, k[0], k[1]) : this.set(m, null, 0)
    }
    const e = m.e
    if (!e) return
    const o = this.N.at(e, clamp(m.d, 0, e.L), this.o),
      l = -(c.x - o.x) * o.dz + (c.z - o.z) * o.dx
    m.la = m.lb = l
    if (!as) {
      m.t = two(e) && abs(l - this.side(e, m.d, 0)) < abs(l - this.side(e, m.d, 1)) ? 0 : 1
      m.lf = m.t
    }
  }
  // the piece of street under a car that points along it: the last one and those behind it first, all of them twice a second
  find(c, last) {
    let b = null,
      s = 1e9
    const fx = -sin(c.a),
      fz = -cos(c.a),
      look = (e) => {
        if (e.q.t || abs(e.p[0][0] - c.x) > e.L + 9 || abs(e.p[0][1] - c.z) > e.L + 9) return
        for (let i = 1; i < e.p.length; i++) {
          const [ax, az] = e.p[i - 1],
            l = e.s[i] - e.s[i - 1] || 1,
            dx = (e.p[i][0] - ax) / l,
            dz = (e.p[i][1] - az) / l,
            t = clamp((c.x - ax) * dx + (c.z - az) * dz, 0, l),
            X = c.x - ax - dx * t,
            Z = c.z - az - dz * t,
            k = fx * dx + fz * dz,
            u = -X * dz + Z * dx
          if (k < 0.6 || hypot(X, Z) > e.q.w / 2 + 1.5) continue
          const w =
            abs(u - this.side(e, e.s[i - 1] + t, u > this.side(e, 0, 0) + 1 ? 1 : 0)) +
            (1 - k) * 6 +
            abs(hypot(X, Z) - abs(u)) * 3
          if (w < s) {
            s = w
            b = [e, e.s[i - 1] + t]
          }
        }
      }
    if (last) {
      look(last)
      for (const n of this.N.out.get(last.b) || []) look(n)
    }
    if (b && s < 3) return b
    if ((this.ft = (this.ft || 0) - 1) > 0) return b
    this.ft = 24
    for (const e of this.N.e) look(e)
    if (b && b[0] !== last && abs(this.N.y(this.W, b[0], b[1]) - c.y) > 3) return null
    return b
  }
  // ---- whoever is in front: { s: metres from bumper to bumper, v, c } of the one that asks for the lowest speed
  lead(c, reach) {
    const u = this.u
    u.vt = 99
    u.c = null
    u.s = 1e9
    const hw = half(c),
      fr = front(c),
      sw = c.sw || 0,
      off = c.off || 0
    let at = -c.d,
      e = c.e,
      f = null,
      drop = -1
    for (let i = 0; e && at < reach && i < 14; i++) {
      const nx = this.way(c, i + 1, e)
      for (const n of e.cars) {
        const g = at + n.d
        if (n === c || g < 0 || (g === 0 && (n.id2 ?? 0) >= (c.id2 ?? 0)) || g - back(n) > reach) continue
        let s = g - back(n) - fr
        const nl = n.la ?? this.side(e, n.d, n.t === 1 ? 1 : 0),
          nb = n.lb ?? nl,
          m = this.mid(c, e, n.d),
          tg = this.side(e, n.d, c.t === 1 ? 1 : 0) + sw,
          now = m + off,
          w = hw + half(n) + 0.3,
          one = !two(e) && abs(off) < 1 && !sw && abs(n.off || 0) < 1,
          k = max(0, s) * 1.1,
          th = sw || abs(off) > 0.5 ? now + clamp(tg - now, -k, k) : now,
          a0 = sw ? th : min(now, tg),
          a1 = sw ? th : max(now, tg),
          b0 = min(nl, nb),
          b1 = max(nl, nb)
        if (!one && (a0 - w > b1 || a1 + w < b0)) {
          // beside. Only where the lanes become one further on does one go behind the other
          const D = two(e) && nx && !two(nx) ? at + e.L : -1
          if (D < 0 || D > 90 || abs(n.off || 0) > 1) continue
          s += max(0, D - 12) * 0.55
          if (s < 2.2) s = 2.2 + (s - 2.2) * 0.2
        }
        const v = safe(s, n.v, 3.2, c.tau || 0.9, n.halt_ || n.park || (n.me && n.idle > 3) ? 3.8 : n.me ? 2.6 : 2)
        if (v < u.vt || (v === u.vt && s < u.s)) {
          u.vt = v
          u.c = n
          u.s = s
          u.v = n.v
        }
      }
      at += e.L
      f = e
      e = nx
    }
    return u
  }
  // nobody stops on a zebra: whoever would have to, because of the one ahead (s metres), waits in front of it
  keep(c, s, fr) {
    const N = this.F.N,
      len = fr + back(c)
    let v = 99
    for (let e = c.e, at = -c.d - fr, i = 0; e && i < 2 && at < s; i++) {
      for (const z of N.zebra(e)) {
        const g = at + z - 2.2
        if (g > -0.6 && g < s - 2 && s - 2 < g + 4 + len) v = min(v, safe(g, 0, 3, 0.5, 0.4))
      }
      at += e.L
      e = c.nx
    }
    return v
  }
  // two streams become one: whoever is nearer to the joint goes first, the other one falls in behind him
  zip(c, e, on = 0) {
    const rem = on ? on + e.L : e.L - c.d
    let v = 99
    if (rem > 170 || (e.q.k === 'm' && c.t !== 1)) return v
    for (const [f, at] of this.stream(e))
      for (const q of f.cars) {
        if (q === c || (f.q.k === 'm' && q.t !== 1)) continue
        const r = at + f.L - q.d
        if (r > rem + 0.01 || (abs(r - rem) < 0.02 && (q.id2 ?? 0) > (c.id2 ?? 0))) continue
        const s = rem - r - back(q) - front(c) + max(0, rem - 55) * 0.5
        v = min(v, max(safe(s, q.v), rem > 20 ? 3 : 0))
      }
    return v
  }
  // the other ways into the joint at the end of e, and what comes before them if they are short: [street, metres from its end to the joint]
  stream(e) {
    if (e.zs && e.zn === this.F.ver) return e.zs
    const L = []
    for (const f of e.zip) {
      let g = f,
        at = 0
      for (let i = 0; g && i < 5 && at < 130; i++) {
        L.push([g, at])
        at += g.L
        let b = null,
          s = 0.6
        for (const h of this.N.inn?.get(g.a) || []) {
          const a = abs(wrap(h.out - g.in))
          if (a < s && h !== e) {
            s = a
            b = h
          }
        }
        g = b
      }
    }
    e.zn = this.F.ver
    return (e.zs = L)
  }
  // ---- crossings. Returns the highest speed; R = trafficrules.js Rules
  junction(c, e, dt, D0) {
    const T = this.T,
      R = T.rules,
      v = c.v,
      n = c.nx,
      fr = front(c),
      rem = e.L - c.d
    let vt = 99
    c.wj = ''
    if (n && !c.n2) {
      c.n2 = (c.ln && this.lines.next(c, n, 1)) || this.choose(n, c)
      c.n2f = e
    }
    if (n) {
      // turns
      const a = abs(wrap(n.in - e.out))
      if (a > 0.35) vt = min(vt, sqrt((a > 1 ? 11 : 26) + 3.4 * max(0, rem - 3)))
      if (c.n2) {
        const b = abs(wrap(c.n2.in - n.out))
        if (b > 0.35) vt = min(vt, sqrt((b > 1 ? 11 : 26) + 3.4 * max(0, rem + n.L - 3)))
      }
    }
    // the crossing in front may lie behind a short piece without one of its own: E leads into it, M out of it
    const on = !e.x && n?.x && c.n2 && n.L < (n.stop || 5) + fr + 3 && !this.inner(n),
      E = on ? n : e,
      M = on ? c.n2 : n,
      st = (E.stop || 5) + fr,
      go = rem + (on ? n.L : 0) - st,
      stop = (g, w) => {
        const q = safe(g, 0, 3, 0.5, 0.3)
        if (q < vt) {
          vt = q
          c.wj = w
        }
      }
    for (let f = e, at = -c.d - fr, i = 0; f && at < 75 && i < 4; i++) {
      if (f.sl?.length)
        for (const [d, ew] of this.F.N.lines(f))
          if (at + d > -2 && at + d < 90 && R.red(ew, T, at + d, v)) stop(at + d, 'red')
      at += f.L
      f = i ? (i === 1 ? c.n2 : null) : n
    }
    if (E.x && M) {
      if (c.free > 0 || this.inner(E)) {
        if (go < (v * v) / 5 + v + 4) R.force(c, E, M, E.x)
      } else if (go < (v * v) / 5 + v * 0.5 + 2) {
        // no way out behind the crossing: wait in front of it, the others can pass
        let full = false
        if (go > -1.5 && !(c.jn?.x === E.x) && (c.box || 0) < 14) {
          const w = (E.x.w || 6) / 2 + back(c) + fr + 1.5,
            r0 = go + st
          let at = r0,
            g = M
          for (let i = 0; i < 3 && g && !full; i++) {
            for (const q of g.cars)
              if (
                q !== c &&
                q.v < 1 &&
                abs((q.la ?? 0) - this.side(g, q.d, c.t === 1 ? 1 : 0)) < half(q) + half(c) &&
                at + q.d - back(q) - r0 < w &&
                !(q.off > 1)
              ) {
                full = true
                break
              }
            // into a narrow street only when whoever comes out of it is out
            if (!i && !g.q.o && g.q.w < 5.8 && this.opp(g)?.cars.some((q) => !q.park && g.L - q.d < 9)) full = true
            at += g.L
            if (at - r0 > w) break
            g = i || on ? this.next(g) : c.n2
          }
        }
        c.box = full ? (c.box || 0) + dt : 0
        if (full) {
          R.leave(c)
          stop(go, 'full')
        } else if (go > -3) {
          let ok = R.ask(c, E, M, E.x, dt)
          if (ok && !on && n.x && c.n2 && this.inner(n) && !(c.jk?.e === n)) {
            if (R.busy(c, n, c.n2, n.x) || (n.x.inn && !n.x.sig && this.F.give(c, n, c.n2, n.x))) {
              R.leave(c)
              ok = false
            } else n.x.l.push((c.jk = { c, x: n.x, e: n, n: c.n2, t: 0 }))
          }
          if (!ok) stop(max(0, go), 'way')
        }
      }
    }
    const j = c.jn
    if (j && ((j.e !== e && j.e !== n) || rem > 95)) {
      const on = e === j.n || e.a === j.n.b
      if (
        !on ||
        (e === j.n && c.d > back(c) + 1.5 + (j.x.w || 6) / 2) ||
        (e !== j.n && c.d + j.n.L > back(c) + 1.5 + (j.x.w || 6) / 2)
      )
        R.leave(c)
    }
    return vt
  }
  // a short piece between two joints of the same big crossing: nobody stops there
  inner(e) {
    return (e.in_ ??= e.L < 15 && !e.sg && !!(this.N.inn?.get(e.a) || []).some((f) => f.x) ? 1 : 0)
  }
  // does this street lead nowhere? Whoever drives in there would stand at its end for ever. Far away the net only ends because the next tile is not there
  dead(e, deep = 0) {
    if (e.de !== undefined && e.den === this.F.plans) return e.de
    if (deep > 12) return false
    e.den = this.F.plans
    e.de = false
    const l = (this.N.out.get(e.b) || []).filter((n) => !n.q.t && !(n.b === e.a && n.q === e.q)),
      p = e.p[e.p.length - 1],
      q = this.F.lp
    return (e.de = l.length ? l.every((n) => this.dead(n, deep + 1)) : hypot(p[0] - q.x, p[1] - q.z) < 640)
  }
  // which way on: signposts are followed from the right lane, whoever overtakes stays on the road
  choose(e, c) {
    const T = this.T,
      a = (this.N.out.get(e.b) || []).filter((n) => !n.q.t && !(n.b === e.a && n.q === e.q)),
      o = a.filter((n) => !this.dead(n)),
      l = o.length ? o : a
    if (!l.length) return c.bus || c.kt?.haul || c.tl ? null : this.opp(e) // the end of the street: it turns round
    if (l.length === 1) return l[0]
    if (
      /[mn]/.test(e.q.k || '') &&
      l.some((n) => n.q.k === 'n') &&
      l.some((n) => n.q.k !== 'n') &&
      (c.t !== 1 || c.kt?.haul)
    )
      return l.find((n) => n.q.k !== 'n' && abs(wrap(n.in - e.out)) < 0.5) || this.next(e) || l[0]
    if (c.kt?.haul) {
      const s = l.filter((n) => abs(wrap(n.in - e.out)) < 1.2 && (n.rk ?? 2) >= 2)
      if (s.length) {
        const w = s.map((n) => (n.f ?? 0.6) * (n.rk ?? 2)),
          k = w.reduce((a, b) => a + b, 0)
        let q = T.r() * k
        for (let i = 0; i < s.length; i++) if ((q -= w[i]) <= 0) return s[i]
        return s[0]
      }
    }
    for (let i = 0; i < 4; i++) {
      const n = this.N.next(e, T.r)
      if (l.includes(n)) return n
    }
    return l[(T.r() * l.length) | 0]
  }
  // ---- other vehicles across the way, by their outlines. Whoever saw the other one first gives way; the other goes on unless it would touch
  guard(c, dt, p) {
    // who has waited too long (free) goes before the others, but not through them: only what stands in its way right now counts
    const go = c.free > 0,
      reach = go ? 3 + c.v : 5 + c.v * 1.1 + (c.v * c.v) / 6,
      x0 = c.mx ?? c.x,
      z0 = c.mz ?? c.z,
      h0 = half(c),
      fr = front(c),
      R = reach + 16,
      sa = sin(c.a),
      ca = cos(c.a)
    let vt = 99,
      P = null
    c.gw = null
    for (const q of this.list) {
      const X = (q.mx ?? q.x) - x0
      if (X > R || X < -R) continue
      const Z = (q.mz ?? q.z) - z0
      if (
        Z > R ||
        Z < -R ||
        q === c ||
        (q.tow && q.tow === c) ||
        (q.e === c.e && !q.me && cos(q.a - c.a) > 0.9) ||
        abs((q.my ?? q.y) - c.y) > 2.6
      )
        continue
      const L = (q.kt?.L || 4.4) / 2,
        w = half(q)
      if (X * sa + Z * ca > L + 3) continue // behind
      if (q.v > c.v - 1 && q.v > 1 && cos(q.a - c.a) > 0.85) continue // drives on ahead, lead() keeps the distance
      if (!P) {
        P = this.pts(c, fr, reach)
      }
      // where it is now and where it will be when we are there
      const now = go || (q.gw === c && c.id2 > (q.id2 ?? -1) && c.idle > 2), // he waits for us: the same
        hw = h0 + (now ? 0.05 : 0.22),
        mv = q.v > 0.6,
        G = mv && q.e && !q.isTow && !q.me ? this.fut(q) : null,
        qx = q.mx ?? q.x,
        qz = q.mz ?? q.z
      let s = sin(q.a),
        k = cos(q.a),
        f = -1
      for (let i = 0; i < P.n && f < 0; i++) {
        const a = P.p[i],
          ta = min(2.4, a.s / max(3, c.v))
        const m = now ? 1 : q.v > 5 && c.v < 7 && a.s <= 12 ? 4 : 2
        for (let j = now || (mv && a.s <= 12) ? 0 : 1; j < m; j++) {
          const t = mv && j ? ta + (j - 1) * 0.8 : 0
          if (t > 2.5) break
          const h = G ? Math.round(t * 2.5) * 3 : 0,
            A = G && h ? G[h + 2] : q.a
          if (G) {
            s = sin(A)
            k = cos(A)
          }
          const dx = a.x - (G && h ? G[h] : qx - s * q.v * t),
            dz = a.z - (G && h ? G[h + 1] : qz - k * q.v * t)
          if (
            abs(dx * s + dz * k) < L + (now ? 0.1 : 0.35) + hw * abs(sin(A - a.a)) &&
            abs(dx * k - dz * s) < w + hw * abs(cos(A - a.a)) + (q.me ? 0.1 : 0)
          ) {
            f = a.s
            break
          }
        }
      }
      if (f < 0) continue
      if (q.gw === c && f > 1.2 && !now) continue
      c.gw = q
      const v = safe(f, 0, 4, 0.4, now ? 0.5 : 1)
      if (v < vt) vt = v
    }
    return vt
  }
  // where a car will be on its way in 0.4, 0.8 ... 2.4 seconds: worked out once a picture, for whoever asks
  fut(q) {
    const F = (q.fp ||= new Float32Array(21))
    if (q.fn === this.n) return F
    q.fn = this.n
    const o = this.o,
      off = (q.kt?.L || 4.4) / 2 - front(q),
      l0 = q.off || 0
    let e = q.e,
      pe = q.pe,
      d = q.d,
      i = 0
    for (let j = 1; j < 7; j++) {
      d += q.v * 0.4
      while (d > e.L) {
        const n = this.way(q, ++i, e)
        if (!n || i > 6) {
          d = e.L
          break
        }
        d -= e.L
        pe = e
        e = n
      }
      this.on(q, pe, e, this.way(q, i + 1, e), d, o, l0)
      const a = atan2(-o.dx, -o.dz)
      F[j * 3] = o.X - o.dx * off
      F[j * 3 + 1] = o.Z - o.dz * off
      F[j * 3 + 2] = a
    }
    return F
  }
  // points of the way ahead of the front bumper, for the outline of c
  pts(c, fr, reach) {
    const P = (this.P ||= { n: 0, p: Array.from({ length: 12 }, () => ({ s: 0, x: 0, z: 0, a: 0 })) }),
      o = this.o2,
      sw = (c.sw || 0) - (c.off || 0)
    P.n = 0
    for (const s of [0.4, 2, 3.8, 6, 8.5, 11.5, 15, 19, 24, 30, 38]) {
      if (s > reach && P.n) break
      let d = c.d + fr + s,
        e = c.e,
        pe = c.pe,
        i = 1
      while (d > e.L) {
        const n = this.way(c, i++, e)
        if (!n) {
          d = e.L
          break
        }
        d -= e.L
        pe = e
        e = n
        if (i > 7) break
      }
      this.on(c, pe, e, this.way(c, i, e), d, o, (c.off || 0) + clamp(sw, -s * 0.9, s * 0.9))
      const a = P.p[P.n++]
      a.s = s
      a.x = o.X
      a.z = o.Z
      a.a = atan2(-o.dx, -o.dz)
    }
    return P
  }
  // ---- is there room to go round something: the car's middle at `to` metres right of the line for the next D metres
  opp(e) {
    if (e.op === undefined || e.opn !== this.F.ver) {
      e.op = (this.N.out.get(e.b) || []).find((n) => n.q === e.q && n.b === e.a && n !== e) || null
      e.opn = this.F.ver
    }
    return e.op
  }
  free(c, to, D, T = 0) {
    const e = c.e,
      q = e.q,
      hw = half(c)
    if (abs(to) + hw > q.w / 2 + 0.35) return false
    const rem = e.L - c.d
    T ||= D / 5 + 1.2
    if (q.o) return true // nobody comes
    const o = this.opp(e),
      lane = -this.side(e, c.d, 0),
      hits = to - hw < lane + 1.15
    if (!hits) return true
    if (!o) return true
    if (D > rem + 6 && (this.N.out.get(e.b) || []).length > 2) return false // not over a crossing
    for (const n of o.cars) {
      const g = rem - n.d + 0
      if (g > -8 && g < D + 10 + n.v * T) return false
    } // n.d counts from the far end
    let at = rem
    for (const f of this.N.inn?.get(o.a) || [])
      if (f !== e)
        for (const n of f.cars) {
          const g = at + f.L - n.d
          if (g < D + 8 + n.v * T) return false
        }
    return true
  }
  // a narrow street with two directions: metres to the next one who comes the other way. Both keep to the edge then
  meet(c, e, rem) {
    if (this.side(e, c.d, 0) > 1.44 || e.q.two) return 0
    const R = 14 + c.v * 3.2
    let g = 1e9
    const o = this.opp(e),
      n = c.nx
    if (o)
      for (const q of o.cars) {
        const s = rem - q.d + 0
        if (s > -8 && s < R) g = min(g, max(0.1, s))
      }
    if (n && rem < R && !n.q.o) {
      const f = this.opp(n)
      if (f)
        for (const q of f.cars) {
          const s = rem + f.L - q.d
          if (s < R) g = min(g, s)
        }
    }
    return g < 1e8 ? g : 0
  }
  // ---- which lane of two
  // where a road forks: 0 only the left lane leads to n, 1 only the right one, -1 both
  // nobody comes fast towards the place in front of c: only then the one who has waited long takes his turn
  quiet(c) {
    const X = c.x - sin(c.a) * 9,
      Z = c.z - cos(c.a) * 9,
      k = c.idle > 26 ? 0.55 : 1
    return !this.list.some(
      (q) =>
        q !== c &&
        q.v > 2.5 &&
        q.e !== c.e &&
        hypot(q.x - X, q.z - Z) < k * (9 + q.v * 1.7) &&
        (X - q.x) * -sin(q.a) + (Z - q.z) * -cos(q.a) > -4 - back(q)
    )
  }
  need(e, n) {
    if (!e.fk || e.fkn !== this.F.ver) {
      e.fkn = this.F.ver
      e.fk = new Map()
      const l = (this.N.out.get(e.b) || []).filter(
        (m) => !m.q.t && !(m.b === e.a && m.q === e.q) && abs(wrap(m.in - e.out)) < 0.75
      )
      if (l.length > 1) {
        const p = e.p[e.p.length - 1],
          dx = sin(e.out),
          dz = cos(e.out),
          o = {},
          s = l
            .map((m) => {
              this.N.at(m, min(25, m.L), o)
              return [m, -(o.x - p[0]) * dz + (o.z - p[1]) * dx]
            })
            .sort((a, b) => a[1] - b[1])
        s.forEach(([m], i) => {
          if (!(two(m) && l.every((k) => k === m || !two(k)))) e.fk.set(m, i === 0 ? 0 : i === s.length - 1 ? 1 : -1)
        })
      }
    }
    return e.fk.get(n) ?? -1
  }
  wrong(c, e, n) {
    const f = c.lf ?? (c.t === 1 ? 1 : 0),
      a = wrap(n.in - e.out),
      k = this.need(e, n)
    if (k >= 0 && abs(f - k) > 0.6) return true
    return f < 0.6 ? a < -0.5 || (n.q.k === 'n' && e.q.k === 'm' && a < 0.5) : f > 0.4 && a > 0.6
  }
  lanes(c, e, v0, dt) {
    if (!two(e) || c.pull || abs(c.off || 0) > 0.6) return
    if (c.kn % 5 || c.v < 3 || c.jn) return
    const rem = e.L - c.d,
      n = c.nx,
      k = e.q.k
    let want = c.t === 1 ? 1 : 0,
      must = false
    const turn = n ? wrap(n.in - e.out) : 0
    if (c.hs) {
      want = 1
      must = true
    } else if (n && rem < 45 + c.v * 7 && this.need(e, n) >= 0) {
      want = this.need(e, n)
      must = true
    } else if (n && rem < 45 + c.v * 7 && (abs(turn) > 0.5 || (n.q.k === 'n' && k === 'm'))) {
      want = turn > 0.5 ? 0 : 1
      must = true
    } else if (n && rem + n.L < 45 + c.v * 6 && c.n2 && abs(wrap(c.n2.in - n.out)) > 0.5) {
      want = wrap(c.n2.in - n.out) > 0 ? 0 : 1
      must = true
    } else {
      const u = this.lead(c, 30 + c.v * 3),
        slow = u.c && u.v < v0 * 0.93 && u.s < 14 + c.v * 2.2
      if (want === 1) {
        if (
          (slow && !(c.kt?.haul && u.v > 17)) ||
          (e.zip && k === 'm' && rem < 160 && e.zip.some((f) => f.cars.some((q) => abs(f.L - q.d - rem) < 35)))
        )
          want = 0
      } else {
        c.t = 1
        const lf = c.lf
        c.lf = 1
        const r = this.lead(c, 45 + c.v * 3.5)
        const ok = !r.c || r.v > v0 * 0.97 || r.s > 26 + c.v * 2.4
        c.lf = lf
        c.t = 0
        if (ok) want = 1
      }
    }
    if (want === (c.t === 1 ? 1 : 0)) return
    if (this.gap(c, e, want, must)) {
      c.t = want
      c.lct = 0
    }
  }
  // is the other lane free beside us
  gap(c, e, t, must) {
    const y = this.side(e, c.d, t),
      hw = half(c),
      k = must ? 0.6 : 1,
      bad = (n, g, f, d) => {
        const l = n.la ?? this.side(f, n.d, n.t === 1 ? 1 : 0),
          m = f === e ? y : this.side(f, clamp(d, 0, f.L), t)
        if (min(abs(l - m), abs((n.lb ?? l) - m)) > hw + half(n) + 0.3) return false
        return g > 0
          ? g - back(n) - front(c) < (3 + max(0, c.v - n.v) * 2.2 + c.v * 0.35) * k
          : -g - back(c) - front(n) < (3 + max(0, n.v - c.v) * 2.6 + n.v * 0.5) * k
      }
    for (const n of e.cars) if (n !== c && bad(n, n.d - c.d, e, n.d)) return false
    if (c.nx) for (const n of c.nx.cars) if (e.L - c.d + n.d < 60 && bad(n, e.L - c.d + n.d, c.nx, n.d)) return false
    if (c.d < 90)
      for (const f of this.N.inn?.get(e.a) || [])
        if (abs(wrap(f.out - e.in)) < 0.6)
          for (const n of f.cars) if (c.d + f.L - n.d < 90 && bad(n, -(c.d + f.L - n.d), f, n.d)) return false
    return true
  }
  // ---- one car
  car(c, dt, p, veh, fine) {
    const { T, F } = this,
      D0 = hypot(c.x - p.x, c.z - p.z)
    if (!c.e || D0 > 700) {
      T.spawn(c, p, !c.e)
      if (!c.e) return
    }
    if (c.hit) return
    c.id2 ??= T.cars.indexOf(c)
    if (c.park && this.kerb.hold(c, dt, D0)) return
    if (D0 > 300 && !c.init) {
      c.wt = (c.wt || 0) + dt
      if ((this.n + c.id2) & 1) return
      dt = c.wt
    }
    c.wt = 0 // far away every second picture
    const e = c.e
    if (!c.nx) {
      c.nx =
        (c.ln && this.lines.next(c, e, 0)) ||
        (c.bus && !c.ln && T.routes?.next(c, e)) ||
        (c.n2 && c.n2.a === e.b && c.n2f !== e ? c.n2 : null) ||
        this.choose(e, c)
      c.n2 = null
    } else if (two(e) && !c.ln && e.L - c.d < 30 && this.wrong(c, e, c.nx)) {
      const s = [this.next(e), ...(this.N.out.get(e.b) || [])].find(
        (s) => s && s !== c.nx && !s.q.t && !(s.b === e.a && s.q === e.q) && !this.wrong(c, e, s)
      )
      if (s) {
        c.nx = s
        c.n2 = null
        if (c.jn?.e === e) T.rules.leave(c)
      }
    } // too late for this turn
    // it looks around ten to thirty times a second, by distance, and holds its aim in between
    c.tt = (c.tt ?? T.r() * 0.08) + dt
    if (
      c.vk === undefined ||
      c.ve !== e ||
      c.tt > (D0 < 60 || (D0 < 260 && (c.jn || c.gw)) ? 0.026 : D0 < 150 ? 0.058 : 0.092)
    ) {
      const h = min(c.tt, 0.2)
      c.tt = 0
      c.ve = e
      const v = this.think(c, e, h, p, veh, D0, fine)
      if (v === null) {
        c.vk = undefined
        return
      }
      c.vk = v
    }
    const vt = c.bak > 0 ? this.reverse(c, dt) : c.vk
    const kt = c.kt,
      acc = kt?.haul
        ? max(0.25, 0.95 - c.v * 0.03)
        : c.bus
          ? max(0.3, 1.25 - c.v * 0.035)
          : max(0.35, 2.4 - c.v * 0.055),
      dv = vt - c.v
    c.v += dv > 0 ? min(acc * dt, dv) : max(-(dv < -4 || (dv < -1 && c.why === 'guard') ? 7.5 : 3.8) * dt, dv)
    if (c.v < 0.02 && !(c.bak > 0)) c.v = 0
    if (c.free > 0 && (c.free -= dt) <= 0) c.thru = false
    if (c.v === 0) {
      c.idle = (c.idle || 0) + dt
      if (c.idle > 45 && D0 > 90 && (D0 > 300 || !F.seen(c.x, c.y, c.z))) {
        T.spawn(c, p)
        c.idle = 0
        if (!c.e) return
      }
      if (c.why === 'guard' && c.idle > 5 && (this.n + c.id2) % 20 === 0 && this.stuck(c)) {
        c.bak = 4.5
        c.idle = 0
        c.gw.free = 5
        T.rules.leave(c)
      } else if (
        c.idle > (c.why === 'guard' ? 7 : 11) &&
        FREE[c.why] &&
        !(c.free > 0) &&
        (this.n + c.id2) % 30 === 0 &&
        T.r() < 0.3 &&
        (c.why !== 'way' || this.quiet(c))
      ) {
        c.free = 2.6
        c.thru = c.idle > 18 // nothing else has helped
        T.rules.leave(c)
      }
    } else c.idle = 0
    c.d += c.v * dt * (c.lag > 0.4 && D0 < 240 && T.v3 ? max(c.lag > 4 ? 0 : 0.15, 1 - (c.lag - 0.4) * 0.45) : 1)
    if (c.d < 0) {
      // backed out of its street
      const e = c.e,
        q = c.pe
      if (q?.b === e.a) {
        out(e.cars, c)
        q.cars.push(c)
        c.e = q
        c.d = max(0, c.d + q.L)
        c.nx = e
        c.pe = c.n2 = null
      } else c.d = 0
    }
    /* in a left turn the way is longer than the line: the line waits for the car */ while (c.d >= c.e.L) {
      if (!c.nx) {
        if (D0 > 260 || !F.seen(c.x, c.y, c.z)) T.spawn(c, p)
        else {
          c.d = c.e.L - 0.01
          c.v = 0
          this.kerb.leave(c)
        }
        if (!c.e) return
        break
      }
      out(c.e.cars, c)
      c.d -= c.e.L
      const was = c.e
      c.pe = was
      c.e = c.nx
      c.e.cars.push(c)
      if (c.ln) this.lines.on(c, was)
      c.nx = c.n2 && c.n2.a === c.e.b ? c.n2 : null
      c.n2 = null
      if (!c.nx) break
    }
    this.place(c, dt, D0)
  }
  // two that stand in front of each other: one of them has to back up, like people do. Is it c, and has it the room?
  stuck(c) {
    const q = c.gw,
      room = (c) =>
        !c.me && !c.bus && !c.tl && !c.isTow && !c.kt?.haul && !(c.bak > 0) && !c.park && !c.wish && this.behind(c) > 5
    return !!q && !q.me && q.v < 0.1 && !(q.bak > 0) && q.e && room(c) && (q.gw !== c || c.id2 > q.id2 || !room(q))
  }
  // free metres behind c on its street and on the one it came from
  behind(c) {
    const pe = c.pe?.b === c.e.a ? c.pe : null
    let g = c.d - back(c) + (pe ? pe.L : 0)
    for (const q of c.e.cars) if (q !== c && q.d < c.d) g = min(g, c.d - q.d - back(c) - front(q))
    if (pe) for (const q of pe.cars) g = min(g, c.d + pe.L - q.d - back(c) - front(q))
    const s = sin(c.a),
      k = cos(c.a),
      x = c.mx ?? c.x,
      z = c.mz ?? c.z,
      l = (c.kt?.L || 4.4) / 2,
      see = (q, r) => {
        const f = (q.x - x) * s + (q.z - z) * k - l - r
        if (f > -l && f < g && abs((q.x - x) * k - (q.z - z) * s) < half(c) + r + 0.2) g = max(0, f)
      }
    for (const q of this.list) if (q !== c && q.e !== c.e && q.e !== pe) see(q, 1.5)
    if (this.folk) for (const w of this.folk) see(w, 0.4)
    return g
  }
  reverse(c, dt) {
    c.bak += min(0, c.v) * dt
    c.why = 'back'
    if (c.bak > 0 && c.bak < 4.45 && this.behind(c) < 0.8) c.bak = 0
    if (c.bak > 0) return -1.3
    c.bak = 0
    c.vk = undefined
    return 0
  }
  shift(c, dt) {
    // from lane to lane and out of the lane, never sideways on the spot
    const tl = c.t === 1 ? 1 : 0,
      sp = min(1, c.v / 5)
    c.lf ??= tl
    if (c.init) c.lf = tl
    else c.lf += clamp(tl - c.lf, -dt * sp * 0.36, dt * sp * 0.36)
    const r = (c.sw ? 1.7 : 1.3) * dt * min(1, c.v / 1.5)
    c.off = (c.off || 0) + clamp((c.sw || 0) - (c.off || 0), -r, r)
  }
  place(c, dt, D0) {
    const { T, W, N, o } = this,
      E = c.e
    this.shift(c, dt)
    N.at(E, min(c.d, E.L), o)
    const lane = this.lat(c, E, min(c.d, E.L))
    c.la = lane
    c.lb = this.side(E, c.d, c.t === 1 ? 1 : 0) + (c.sw || 0)
    if (T.v3 && D0 < 240 && !c.init) {
      // the others look at where its body is, not at where it wants to be; a bus in a turn takes more than its lane
      c.la = (c.z - o.z) * o.dx - (c.x - o.x) * o.dz
      if (c.bus) {
        const X = c.x + sin(c.a) * 11,
          Z = c.z + cos(c.a) * 11
        let r = c.la
        if (c.d > 11) {
          const u = N.at(E, c.d - 11, this.o2)
          r = (Z - u.z) * u.dx - (X - u.x) * u.dz
        } else if (abs(wrap(c.a - atan2(-o.dx, -o.dz))) > 0.3) r = (Z - o.z) * o.dx - (X - o.x) * o.dz
        if (abs(r - lane) > 0.6) c.lb = r
      }
    }
    const u = this.curve(c, min(c.d, E.L), this.o2),
      tx = u.X,
      tz = u.Z,
      l0 = lane - (c.off || 0),
      k = 1 - Math.exp(-dt * 7),
      ta = atan2(-o.dx, -o.dz)
    c.lag = c.init ? 0 : (tx - c.x) * u.dx + (tz - c.z) * u.dz
    c.lx = o.x - o.dz * l0
    c.lz = o.z + o.dx * l0
    c.hx = o.dx
    c.hz = o.dz
    if (c.init) {
      c.x = tx
      c.z = tz
      c.a = ta
      c.init = false
      if (c.st) c.st.ok = false
      c.mx = tx
      c.mz = tz
      c.my = c.y
    } else if (T.v3 && D0 < 240) {
      /* the wheels of vehicles3d.js say where it is */
    } else {
      c.x += (tx - c.x) * k + o.dx * c.v * dt * (1 - k)
      c.z += (tz - c.z) * k + o.dz * c.v * dt * (1 - k)
      c.a += wrap(ta - c.a) * (1 - Math.exp(-dt * 5))
    }
    const h = W.ground(c.x, c.z, c.y)
    c.y += (h - c.y) * min(1, dt * 14)
    if (abs(h - c.y) > 3) c.y = h
  }
  // how fast it may go now, and c.why. The assistant asks the same for the player's car
  think(c, e, dt, p, veh, D0, fine) {
    const { T, F } = this,
      X = T.crash,
      R = T.rules,
      me = c.me,
      kt = c.kt,
      own = me ? 1 : (c.vf ??= 0.93 + ((c.id2 * 0.618) % 1) * 0.14),
      rem = e.L - c.d,
      fast = e.q.v >= 60,
      bus = c.bus || kt?.bus
    c.why = ''
    c.kn = (c.kn ?? c.id2 ?? 0) + 1
    let v0 = me
      ? min(((e.q.v || 40) / 3.6) * 0.98, bus || kt?.name === 'truck' ? 22.2 : 99)
      : min(
          kt?.haul ? 23.4 : bus ? 24.5 : 99,
          e.vm ? e.vm * (fast ? own * (c.t !== 1 && e.q.two ? 1.04 : 1) : 1) : (min(e.q.v, 50) / 3.6) * 0.86
        )
    if (T.ice) v0 *= 0.85
    let vt = !me && (e.vm || c.nx?.vm) ? F.bend(c, e, v0) : v0
    if (kt?.haul && vt < v0) vt *= 0.85
    const low = (v, w) => {
      if (v < vt) {
        vt = v
        c.why = w
      }
    }
    if (c.nx) {
      const w = c.nx.vm || (min(c.nx.q.v || 40, 50) / 3.6) * 0.9
      if (w < c.v) low(sqrt(w * w + 3 * max(0, rem)), 'sign')
    } else if (!me && (!e.ot || rem < 1)) low(rem * 0.4, 'end')
    const u = this.lead(c, 24 + c.v * 2 + (c.v * c.v) / 5),
      L = u.c,
      ls = u.s,
      lv = u.v
    if (L) low(u.vt, 'car')
    if (L && lv < 1 && ls < 26 && D0 < 75 && this.folk) low(this.keep(c, ls, front(c)), 'car')
    if (e.zip) low(this.zip(c, e), 'zip')
    if (c.nx?.zip && rem < 130) low(this.zip(c, c.nx, rem), 'zip')
    low(this.junction(c, e, dt, D0), c.wj || 'turn')
    const dx = sin(c.a),
      dz = cos(c.a),
      fr = front(c)
    if (!me) {
      const g = this.people(c, dt, D0, dx, dz, fr)
      if (g < 60) low(g < 1.5 && c.idle > 9 && g > 0.9 ? 0.8 : safe(g, 0, 4, 0.3, 0.6), 'people')
    }
    // who stands in the way beside the nets: the player on foot, the car he has left in the street, wrecks, trams
    let hold = false,
      side = 0,
      hw = 0,
      g2 = 1e9
    if (!me) {
      if (!veh && c.lx !== undefined && D0 < 40) {
        const px = p.x - c.lx,
          pz = p.z - c.lz,
          f = px * c.hx + pz * c.hz,
          l = pz * c.hx - px * c.hz
        if (f > (c.sw ? -4 : 0) && f < 30 && abs(p.y - c.y) < 4) {
          if (f > 0 && abs(l - (c.off || 0) - clamp((c.sw || 0) - (c.off || 0), -f, f)) < 1.6)
            g2 = min(g2, f - fr - 0.7)
          if (abs(l) < 1.6) {
            hold = true
            side = l
            hw = 0.65
          }
        }
      }
      if (this.mine)
        for (const m of this.mine) {
          if (m.t !== undefined && m.t !== (c.t === 1)) continue
          const f = m.e === e ? m.d - c.d : m.e === c.nx ? rem + m.d : -99
          if (f < -6 || f > 45) continue
          if (f > 0 && abs(m.l - (c.off || 0) - clamp((c.sw || 0) - (c.off || 0), -f, f)) < m.h)
            g2 = min(g2, f - m.r - fr)
          if (f < 26) {
            hold = true
            side = m.l
            hw = m.h - 0.6
          }
        }
      if (X) {
        const g = X.ahead(c, D0 < fine) - 5.5
        if (g < g2) {
          g2 = g
          if (!hold && X.half) {
            hold = true
            side = X.side
            hw = X.half - 0.9
          }
        }
      }
      if (g2 < 90) low(safe(g2, 0, 4, 0.4, c.sw ? 0.8 : 3.4), 'block')
    }
    {
      const m = !e.q.o && D0 < 420 ? this.meet(c, e, rem) : 0
      if (m > 0) low(m < 30 ? 6.5 : 9, 'meet')
      if (m || c.mt) {
        const w = m ? max(0, 1.45 - this.side(e, c.d, 0)) : 0,
          r = dt * 1.2 * min(1, c.v / 2)
        c.mt = (c.mt || 0) + clamp(w - (c.mt || 0), -r, r)
        if (abs(c.mt) < 0.01) c.mt = 0
      }
    }
    // round a bus at its stop, a car that has broken down, the player's car that stands: when nobody comes
    const calm =
      !hold &&
      L &&
      L.v < 0.3 &&
      ls < 22 &&
      (L.halt_ || L.park || (L.me && L.idle > 5 && !(L.as && WAIT[L.why])) || (me && L.idle > 25))
    if (calm) {
      hold = true
      side = (L.la ?? 0) - this.mid(c, c.e, c.d)
      hw = half(L) + 0.35
    }
    // a bus needs its length to get out beside the one in front
    if (hold && (calm ? ls < 16 && (!c.bus || ls > 7) : g2 < 12) && c.v < 0.6 && !c.sw) {
      c.stop = (c.stop || 0) + dt
      if (c.stop > (calm ? 1.2 : 3) + ((c.id2 + 5) % 5) * 0.3) {
        const w = hw + half(c) + 0.35,
          at = this.mid(c, e, c.d),
          D = 24 + (L && calm ? L.kt?.L || 4.4 : 5) + fr,
          l = side - w,
          r = side + w
        if (this.free(c, at + l, D)) c.sw = l
        else if (abs(side) > 0.4 && side < 0 && this.free(c, at + r, D)) c.sw = r
        else if (c.stop > 25 && !calm && D0 < 120) c.jam = (c.jam || 0) + dt
      }
      if (c.sw) c.pas = calm ? L : null
    } else if (!hold && c.sw && !c.pull) {
      const l = c.pas
      if (!(l && (l.e || l.on) && !clear(c, l))) {
        c.stop = 0
        c.sw = 0
        c.pas = null
      }
    } else if (!hold) c.stop = 0
    if (c.sw && !c.pull) low(abs(c.sw - (c.off || 0)) > 0.4 ? 2.4 : 5.5, 'round')
    if (!me && c.jam > 12) {
      const b = this.opp(e),
        d = e.L - c.d
      if (b && !bus && !kt?.haul && b.cars.every((n) => abs(n.d - d) > 9)) {
        out(e.cars, c)
        b.cars.push(c)
        c.e = b
        c.pe = null
        c.d = d
        c.nx = c.n2 = null
        c.jam = c.sw = c.off = c.stop = 0
        R.leave(c)
        return null
      }
      c.jam = 0
      if (D0 > 60) {
        T.spawn(c, p)
        return null
      }
    }
    if (c.bus) low(this.lines.halt(c, e, dt), 'stop')
    if (c.wish) low(this.kerb.pull(c, e, dt), 'kerb')
    else if (this.kerb.open.length && !bus && !me && !c.taxi && !c.tl && !kt?.haul && c.kn % 14 === 0)
      this.kerb.want(c, e)
    if (!c.e) return null
    if (D0 < 320 && !c.thru) low(this.guard(c, dt, p), 'guard')
    else c.gw = null
    if (e.foul || c.nx?.foul) {
      const g = T.ride.yield(c, e, 1e9)
      if (g < 60) low(max(0, g - 7.5) * 0.6, 'rails')
    }
    this.lanes(c, e, v0, dt)
    R.blink(c, e, c.nx, rem, dt)
    if (two(e) && c.lct < 3.4) {
      c.lct += dt
      c.bl = c.t === 1 ? 2 : 1
      c.bt = c.lct
      c.lit = c.lct % 0.72 < 0.38 ? c.bl : 0
    }
    return max(0, vt)
  }
  // people on the carriageway or about to step on it: free metres. After six seconds the car has its turn, the stream of walkers never ends
  people(c, dt, D0, dx, dz, fr) {
    let gap = 1e9
    const folk = this.folk
    if (!folk || D0 > 75) return gap
    const x = c.x,
      z = c.z,
      wait = c.fw || 0
    let near = false
    for (const w of folk) {
      const X = w.x - x,
        Z = w.z - z
      if (X > 34 || X < -34 || Z > 34 || Z < -34 || abs(w.y - c.y) > 2.5) continue
      const f = -(X * dx + Z * dz) - fr,
        l = X * dz - Z * dx,
        al = abs(l)
      if (f < 0 || f > 28) continue
      if (al < 1.35) {
        gap = min(gap, f - 1.2)
        continue
      }
      if (al > 4.4 || wait > 6 || c.v > 15 || !(w.v > 0.3) || (w.mv ?? 1) < 0.3) continue
      if ((-sin(w.a) * dz + cos(w.a) * dx) * -sign(l) < 0.75) continue
      if (f > (c.v * c.v) / 7) {
        gap = min(gap, max(0.3, f - 2.6))
        near = true
      }
    }
    c.fw = wait > 6 ? (wait + dt > 9 ? 0 : wait + dt) : near ? wait + (c.v < 1 ? dt : 0) : 0
    return gap
  }
}
const FREE = { guard: 1, way: 1, full: 1, car: 0 },
  WAIT = { red: 1, way: 1, full: 1, car: 1, people: 1, guard: 1, rails: 1, zip: 1 }
const out = (l, m) => {
  const i = l ? l.indexOf(m) : -1
  if (i >= 0) l.splice(i, 1)
}
// is c past the one it drives round
const clear = (c, l) => {
  if (l.v > 1.5) return true
  const X = (l.mx ?? l.x) - (c.mx ?? c.x),
    Z = (l.mz ?? l.z) - (c.mz ?? c.z),
    f = -(X * sin(c.a) + Z * cos(c.a))
  return f < -((l.kt?.L || 4.4) / 2 + (c.kt?.L || 4.4) / 2 + 1) || f > 40
}
