// The drive assistant: car, van, truck, bus, motorcycle, bicycle and e-scooter follow the street by themselves, on the right side, slower in bends,
// waiting at red lights and behind others. A and D choose the next turn, the brake or O gives the wheel back. During a city walk it heads for the next sight.
import { controls, clamp, wrap } from './motion.js'
const { hypot, atan2, sin, cos, abs, min, max, sqrt } = Math
export class Assist {
  constructor(o) {
    Object.assign(this, o)
    this.on = false
    this.o = {}
    this.goal = null
    this.wish = 0
    this.no = 0
  } // { S, K, input, traffic, crowd, toast, tour }
  get me() {
    const S = this.S
    return S.mode === 'drive' ? S.car : S.mount?.land ? S.mount : null
  }
  can() {
    return !!this.me
  }
  toggle() {
    if (this.on) return this.stop('You have the wheel.')
    const b = this.me
    if (!b)
      return this.toast(
        'Drive assistant',
        'It works in a car, van, truck or bus and on a motorcycle, bicycle or e-scooter.',
        3600
      )
    if (!this.find(b)) return this.toast('Drive assistant', 'No street here. Drive to one and try again.', 3600)
    this.on = true
    this.toast(
      'Drive assistant on',
      this.goal
        ? 'It follows the streets to the next sight of your walk. Brake or press O to take over.'
        : 'It follows the street. A or D chooses the next turn, brake or press O to take over.',
      5200
    )
  }
  stop(t) {
    if (!this.on) return
    this.on = false
    this.traffic.rules?.leave(this.c)
    this.traffic.drive?.set(this.c, null, 0)
    this.path = null
    this.uturn = null
    if (t) this.toast('Drive assistant off', t, 2400)
  }
  // the street under the wheels that runs the way the vehicle points
  find(b) {
    const T = this.traffic,
      N = T.net,
      D = T.drive,
      fx = -sin(b.a),
      fz = -cos(b.a),
      L = []
    let own = null
    if (!D) return false
    const bike = !!this.S.mount && !this.S.mount.fit?.peg
    for (const e of N.e) {
      if (e.q.t || abs(e.p[0][0] - b.x) > e.L + 24 || abs(e.p[0][1] - b.z) > e.L + 24) continue
      for (let i = 1; i < e.p.length; i++) {
        const [ax, az] = e.p[i - 1],
          l = e.s[i] - e.s[i - 1] || 1,
          dx = (e.p[i][0] - ax) / l,
          dz = (e.p[i][1] - az) / l,
          t = clamp((b.x - ax) * dx + (b.z - az) * dz, 0, l)
        if (
          e.q.o &&
          !bike &&
          fx * dx + fz * dz < -0.5 &&
          hypot(b.x - ax - dx * t, b.z - az - dz * t) < e.q.w / 2 + 0.5 &&
          abs(N.y(T.W, e, e.s[i - 1] + t) - b.y) < 2
        )
          own = [e, e.s[i - 1] + t, atan2(-dx, -dz)]
        const lane = bike ? max(0.2, e.q.w / 2 - 1) : D.side(e, e.s[i - 1] + t, 1),
          d = hypot(b.x - ax - dx * t + dz * lane, b.z - az - dz * t - dx * lane) + (1 - fx * dx - fz * dz) * 6
        if (d < 24) L.push([d, e, e.s[i - 1] + t])
      }
    }
    L.sort((p, q) => p[0] - q[0])
    let best = null
    for (const q of L)
      if (abs(N.y(T.W, q[1], q[2]) - b.y) < 3.5) {
        best = q
        break
      }
    if (own && !(best?.[0] < 6)) best = [0, ...own]
    else own = null
    if (!best) return false
    best = best.slice(1)
    const c = (this.c = D.self())
    T.rules?.leave(c)
    Object.assign(c, {
      nx: null,
      n2: null,
      sw: 0,
      stop: 0,
      idle: 0,
      lf: 1,
      t: 1,
      off: 0,
      pas: null,
      free: 0,
      v: 0,
      bk: bike,
      x: b.x,
      y: b.y,
      z: b.z,
      a: b.a,
      mx: b.x,
      my: b.y,
      mz: b.z
    })
    D.set(c, best[0], best[1])
    this.goal = this.aim || (this.tour?.()?.next ? this.place(this.tour().next) : null)
    this.far = this.goal && this.cost(this.goal)
    this.path = {
      raw: [],
      e: [],
      cx: [],
      cz: [],
      nx: [],
      nz: [],
      l0: [],
      l1: [],
      u0: [],
      u1: [],
      y: [],
      shut: [],
      end: false
    }
    this.i = 0
    this.add(best[0], Math.max(0, best[1] - 3))
    this.wish = 0
    this.no = this.back = this.pause = this.still = 0
    this.uturn = null
    this.by = null
    if (own) {
      const P = this.path
      P.raw = []
      P.e = []
      this.add(best[0], Math.max(0, best[1] - 15))
      P.raw.length = min(P.raw.length, 30)
      P.end = P.goal = true
      this.grow(0)
      this.uturn = { a: own[2], s: 1, t: 0, n: 0, l: P.cx.length - 1 }
    } // against the traffic on a carriageway: turn round here, not over the strip of grass
    return true
  }
  place(n) {
    const s = this.sights?.find((q) => q[0] === n)
    return s ? [s[1], s[2]] : null
  }
  // how far every piece of street is from the goal
  cost([x, z]) {
    const N = this.traffic.net,
      D = new Map(),
      inn = new Map()
    let g = null,
      bd = 1e9
    for (const e of N.e) {
      if (e.q.t) continue
      ;(inn.get(e.b) || inn.set(e.b, []).get(e.b)).push(e)
      const p = e.p[e.p.length >> 1],
        d = hypot(p[0] - x, p[1] - z)
      if (d < bd) {
        bd = d
        g = e
      }
    }
    if (!g) return null
    const q = [[0, g]]
    D.set(g, 0)
    while (q.length) {
      let k = 0
      for (let i = 1; i < q.length; i++) if (q[i][0] < q[k][0]) k = i
      const [d, e] = q[k]
      q[k] = q[q.length - 1]
      q.pop()
      if (d > D.get(e)) continue
      for (const f of inn.get(e.a) || []) {
        if (f.a === e.b && f.q === e.q) continue
        const c = d + f.L * (f.q.w < 5 ? 1.6 : 1) + abs(wrap((e.in ?? 0) - (f.out ?? 0))) * 12
        if (c < (D.get(f) ?? 1e9)) {
          D.set(f, c)
          q.push([c, f])
        }
      }
    }
    D.goal = g
    return D
  }
  // does it lead anywhere: a quarter of a kilometre without turning back
  leads(n, from, far = 250, k = 0) {
    if (n.L >= far) return true
    if (k > 9) return false
    for (const m of this.traffic.net.out.get(n.b) || [])
      if (!m.q.t && !(m.b === n.a && m.q === n.q) && this.leads(m, n, far - n.L, k + 1)) return true
    return false
  }
  next(e) {
    const N = this.traffic.net,
      l = (N.out.get(e.b) || []).filter((n) => !n.q.t && !(n.b === e.a && n.q === e.q))
    if (!l.length) return null
    if (l.length === 1) return l[0]
    const turn = (n) => wrap(n.in - e.out)
    if (this.far && !this.wish) {
      const D = this.far,
        r = l.map((n) => [D.get(n) ?? 1e8, n]).sort((a, b) => a[0] - b[0])
      if (r[0][0] < 1e8) return r[0][1]
    }
    const w = this.wish,
      s = l
        .map((n) => {
          const a = turn(n)
          return [
            (w > 0 ? (a > 0.5 ? 0 : 9) : w < 0 ? (a < -0.5 ? 0 : 9) : abs(a)) +
              (this.leads(n, e) ? 0 : 4) +
              (n.q.n && n.q.n === e.q.n ? -0.4 : 0) +
              (n.q.w < 4.5 ? 0.6 : 0) +
              (e.q.k === 'm' && n.q.k === 'n' && !w ? 1 : 0),
            n
          ]
        })
        .sort((a, b) => a[0] - b[0])
    return s[0][1]
  }
  // the middle of the coming streets as points a metre apart, rounded at the corners, and beside it the two lanes
  add(e, from = 0) {
    const P = this.path,
      N = this.traffic.net,
      o = this.o
    P.e.push({ e, at: P.raw.length - from })
    for (let d = from; d < e.L; d += 1) {
      N.at(e, d, o)
      P.raw.push([o.x, o.z, e, d])
    }
    P.last = e
  }
  grow(want) {
    const P = this.path,
      R = P.raw,
      D = this.traffic.drive
    let n = 0
    if (P.end && !P.goal && (P.t = (P.t || 0) + 1) % 20 === 0 && this.next(P.last)) P.end = false // the next square has come
    while (R.length - this.i < want && !P.end && n++ < 40) {
      const e = this.next(P.last)
      if (!e) {
        P.end = true
        break
      }
      this.add(e)
      if (this.far?.goal === e && this.goal) P.end = P.goal = true
    }
    if (P.cx.length === R.length) return
    const M = R.length - 1,
      S = (i, k) => {
        let s = 0,
          w = 0
        for (let j = -5; j <= 5; j++) {
          const q = R[clamp(i + j, 0, M)],
            f = 6 - abs(j)
          s += q[k] * f
          w += f
        }
        return s / w
      },
      W = (i, t) => {
        let s = 0
        for (let j = -6; j <= 6; j += 2) {
          const q = R[clamp(i + j, 0, M)]
          s += this.c.bk ? max(0.2, q[2].q.w / 2 - 1) : D.side(q[2], q[3], t)
        }
        return s / 7
      }
    const from = max(0, P.cx.length - 14)
    for (let i = from; i <= M; i++) {
      P.cx[i] = S(i, 0)
      P.cz[i] = S(i, 1)
      const a = max(0, i - 1),
        b = min(M, i + 1),
        dx = S(b, 0) - S(a, 0),
        dz = S(b, 1) - S(a, 1),
        l = hypot(dx, dz) || 1
      P.nx[i] = -dz / l
      P.nz[i] = dx / l
      P.l0[i] = W(i, 0)
      P.l1[i] = W(i, 1)
      P.y[i] = this.traffic.W.ground(P.cx[i], P.cz[i], P.y[i - 1] ?? this.c.y)
      P.shut[i] = false
      P.u1[i] = this.room(i, P.l1[i])
      P.u0[i] = R[i][2].q.two ? this.room(i, P.l0[i]) : P.u1[i]
    }
    // the way bends round posts, kerbside cars and corners of houses some metres before and after them
    for (let i = from; i <= M; i++)
      for (const [u, l] of [
        [P.u0, P.l0],
        [P.u1, P.l1]
      ]) {
        let a = 0
        for (let j = -7; j <= 7; j++) {
          const w = (u[i + j] || 0) * (1 - abs(j) / 8)
          if (abs(w) > abs(a)) a = w
        }
        l[i] += a
      }
  }
  // metres sideways, + to the right, from l beside the middle to where the vehicle touches nothing that stands there
  room(i, l) {
    const P = this.path,
      G = this.traffic.crash?.solids
    if (!G) return 0
    const x = P.cx[i] + P.nx[i] * l,
      z = P.cz[i] + P.nz[i] * l,
      y = P.y[i],
      kt = this.c.bk ? null : this.crowd.cars.me?.kt,
      r = this.c.bk ? 0.5 : (kt?.W || 1.84) / 2 + (kt?.bus ? 0.4 : 0.28)
    if (this.fits(G, x, z, y, r)) return 0
    for (let u = 0.2; u < 1.9; u += 0.2)
      for (const v of l > 0.6 ? [-u, u] : [u, -u]) if (this.fits(G, x + P.nx[i] * v, z + P.nz[i] * v, y, r)) return v
    // too narrow for comfort: the best there is, or no way through at all
    const q = r - (this.c.bk ? 0.15 : 0.4)
    for (let u = 0; u < 1.9; u += 0.2)
      for (const v of l > 0.6 ? [-u, u] : [u, -u]) if (this.fits(G, x + P.nx[i] * v, z + P.nz[i] * v, y, q)) return v
    P.shut[i] = true
    return 0
  }
  fits(G, x, z, y, r) {
    for (let n = G.near(x, z, r), j = 0; j < n; j++) {
      const k = G.buf[j]
      if (!G.ref[k]?.hide && G.touch(G.D, k * 11, x, z, r, y, 1.6, 0.3) > 0) return false
    }
    for (const s of this.traffic.W.segs(x, z)) {
      if (s[4] < y + 0.5) continue
      const dx = s[2] - s[0],
        dz = s[3] - s[1],
        t = clamp(((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      if (hypot(x - s[0] - dx * t, z - s[1] - dz * t) < r) return false
    }
    return true
  }
  at(i, o, u = 0) {
    const P = this.path,
      c = this.c,
      l = P.l0[i] * (1 - c.lf) + P.l1[i] * c.lf + (c.off || 0) + (c.mt || 0) + u
    o.x = P.cx[i] + P.nx[i] * l
    o.z = P.cz[i] + P.nz[i] * l
    return o
  }
  // instead of the keys, asked by driving.js and riding.js
  keys(dt) {
    const S = this.S,
      b = this.me,
      by = controls(this.K, this.input),
      v = S.mount ? b?.v : S.v,
      T = this.traffic,
      D = T.drive,
      N = T.net,
      c = this.c
    if (!b || !D) {
      this.stop()
      return by
    }
    if (by.brake || by.throttle < -0.3) {
      this.stop('You have the wheel.')
      return by
    }
    const w = by.steer > 0.5 ? 1 : by.steer < -0.5 ? -1 : 0,
      P = this.path
    if (w && w !== this.wish) {
      this.wish = w
      this.cut()
    } // the choice counts for the next crossing
    const bike = !!S.mount,
      kt = bike ? null : this.crowd.cars.me?.kt,
      hl = bike ? 0.9 : (kt?.L || 4.4) / 2,
      WB = bike ? b.fit.front - b.fit.rear : kt?.wb || 2.65,
      big = kt?.bus || kt?.name === 'truck',
      none = { steer: 0, throttle: 0, brake: false }
    if (this.uturn) return this.round(dt, b, v, hl)
    const reach0 = 14 + Math.ceil(v * 1.6 + (v * v) / 4.2)
    this.grow(max(90, reach0 + 40))
    const A = (this.p1 ||= {}),
      B = (this.p2 ||= {}),
      G = (this.p3 ||= {})
    let k = this.i,
      bd = 1e9
    const M = P.cx.length - 1
    for (let i = this.i; i < min(M + 1, this.i + 16); i++) {
      this.at(i, A)
      const d = (A.x - b.x) ** 2 + (A.z - b.z) ** 2
      if (d < bd) {
        bd = d
        k = i
      }
    }
    this.i = k
    let ci = 0
    for (let i = 0; i < P.e.length; i++) if (P.e[i].at <= k + 0.5) ci = i
    const cur = P.e[ci],
      e = cur.e
    if (bd > 15 * 15 || ((this.tick = (this.tick || 0) + 1) % 30 === 0 && !N.out.get(e.a)?.includes(e))) {
      if (!this.find(b)) this.stop('It lost the street.')
      return none
    }
    if (c.e !== e) {
      const q = P.e[ci - 1]
      if (this.wish && q && abs(wrap(e.in - q.e.out)) > 0.4) this.wish = 0
    }
    D.set(c, e, min(e.L, max(0, k - cur.at)))
    c.v = max(0, v)
    c.kt = bike ? c.kt : kt
    c.a = b.a
    c.x = c.mx = b.x
    c.z = c.mz = b.z
    c.y = c.my = b.y
    c.nx = P.e[ci + 1]?.e || null
    c.n2 = P.e[ci + 2]?.e || null
    c.n2f = null
    if (P.e.length === ci + 2) c.n2 = null
    // how fast: the sign, whoever is in front, who has the way, red lights (outer/drive.js, the same rules as for all the others); the bends of the way itself; people, wrecks and trams on it
    let vt = min(
        D.think(c, e, dt, b, true, 0, 230) ?? 0,
        bike ? (b.fit.peg ? 13 : S.mount.kind === 'scooter' ? 6.2 : 5.6) : 99
      ),
      why = c.why
    const n2 = P.e[ci + 2]?.e || null
    if (c.n2 !== n2) c.n2 = n2
    D.shift(c, dt)
    const reach = min(M - k - 3, reach0),
      hold = (d, u = 0, y) => {
        const q = sqrt(u * u + 2 * 2.1 * max(0, d))
        if (q < vt) {
          vt = q
          why = y
        }
      }
    if (P.end) hold(M - k - hl - 1.5, 0, 'end')
    for (let i = 0; i < reach; i++)
      if (P.shut[k + i] && i > hl) {
        hold(i - hl - 1.2, 0, 'shut')
        break
      }
    for (let i = 2; i < reach; i += 2) {
      const j = k + i
      this.at(max(0, j - 3), A)
      this.at(j, B)
      this.at(min(j + 3, M), G)
      const t = abs(wrap(atan2(G.x - B.x, G.z - B.z) - atan2(B.x - A.x || 1e-6, B.z - A.z))) / 3
      if (t > 0.012) hold(i - 2, sqrt((bike ? 1.9 : 2.3) / t), 'bend')
    }
    this.face = false
    this.wreck = null
    const aside = c.sw ? c.sw - (c.off || 0) : 0 // on the way round something that stands in the lane
    const seen = (x, z, r, far, u, o, y) => {
      if (abs(x - b.x) > 60 || abs(z - b.z) > 60) return
      for (let i = 0; i < min(reach, 62) + 6; i++) {
        const j = k + i
        if (j > M) return
        this.at(j, A, clamp(aside, -i * 0.45, i * 0.45))
        if ((A.x - x) ** 2 + (A.z - z) ** 2 < r * r) {
          if (i > hl - 0.5) hold(i - hl - far, max(0, u), y)
          if (y === 'wreck' && v < 0.3 && i > hl - 0.5 && i < hl + 9) {
            const l = (x - A.x) * P.nx[j] + (z - A.z) * P.nz[j] + (c.off || 0),
              q = (this.wreck ||= { on: true, v: 0, x, z, lo: l, hi: l })
            q.lo = min(q.lo, l)
            q.hi = max(q.hi, l)
          }
          return
        }
      }
    }
    if (c.gw && c.gw.v < 0.4 && cos(c.gw.a - b.a) < 0.75) this.face = true
    const body = (x, z, a, L, y) => {
      const h = L / 2 - 0.8,
        s = sin(a),
        q = cos(a)
      for (const f of [-h, 0, h]) seen(x + s * f, z + q * f, bike ? 1.3 : 1.75, 3.6, 0, null, y)
    }
    for (const o of T.cars) if (o.hit) body(o.mx ?? o.x, o.mz ?? o.z, o.a, o.kt?.L || 4.4, 'wreck')
    for (const o of T.left || []) if (!o.hide && abs(o.y - b.y) < 3) body(o.x, o.z, o.a, o.kt?.L || 4.4, 'wreck')
    for (const s of T.crash?.sets || [])
      for (const q of s)
        if (q.o !== S.car && !q.o?.hide && !q.o?.hit && abs(q.y - b.y) < 3)
          body(q.x, q.z, q.a ?? atan2(q.s, q.c), 2 * (q.hl || 2.2), 'wreck')
    for (const t of T.trams)
      if (t.trail)
        for (const m of t.m)
          for (const f of [-3, 0, 3])
            seen(
              m.position.x + sin(m.rotation.y) * f,
              m.position.z + cos(m.rotation.y) * f,
              bike ? 1.9 : 2.3,
              4,
              t.v * 0.9,
              null,
              'tram'
            )
    const folk = this.crowd.folk
    if (folk?.on)
      for (const l of [folk.live, folk.act])
        for (const p of l || []) if (abs(p.y - b.y) < 2) seen(p.x, p.z, bike ? 0.85 : 1.35, 2.2, 0, null, 'people')
    c.why = why
    if (c.free > 0) c.free -= dt
    if (this.wreck && !bike && !c.sw) this.past(c, e, dt, kt)
    this.stay = v < 0.2 && (why === 'way' || why === 'guard') ? (this.stay || 0) + dt : 0
    if (this.stay > 9 && !(c.free > 0) && this.tick % 15 === 0) {
      c.idle = this.stay
      if (why === 'guard' || D.quiet(c)) {
        c.free = 2.6
        T.rules?.leave(c)
      }
    } // everybody else keeps coming: into the next gap
    this.by = {
      why,
      car: why === 'car' ? D.u.c && [D.u.c.why, D.u.c.v] : why === 'guard' ? c.gw && [c.gw.why, c.gw.v] : null
    }
    if (P.end && !P.goal && !bike && M - k < hl + 4 && v < 0.4) {
      if (big) {
        this.stop('The street ends here. You have the wheel.')
        return by
      }
      this.uturn = { a: b.a + Math.PI, s: 1, t: 0, n: 0, l: P.cx.length - 1 }
      T.rules?.leave(c)
      return none
    }
    if (P.end && P.goal && M - k < hl + 4 && v < 0.4) {
      const to = this.tour?.()?.next
      if (!to || this.aim || this.place(to)?.[0] === this.goal?.[0] || !this.find(b))
        this.stop('This is the end of the way. You have the wheel.')
      return none
    }
    // it does not wait for ever: a red light or a queue passes, whatever stands here after a minute does not
    this.still = v < 0.3 && vt < 0.5 && !(this.back > 0) ? (this.still || 0) + dt : v > 1.5 ? 0 : this.still || 0
    if (this.still > (why === 'shut' ? 4 : why === 'wreck' || why === 'people' ? 30 : 75)) {
      this.still = 0
      this.stop('Something is in the way. You have the wheel.')
      return by
    }
    if (abs(aside) > 0.5) vt = min(vt, 1.7)
    // steering towards a point ahead on the way
    const Ld = clamp(bike ? 2 + v * 0.45 : 3.4 + v * 0.55 + (kt?.bus ? 3 : 0), 2.2, 22),
      j = min(M, k + Math.round(Ld))
    this.at(j, A, clamp(aside, -(j - k) * 0.6, (j - k) * 0.6)) // round something: the wheel turns before the car moves over
    const X = A.x - b.x,
      Z = A.z - b.z,
      fx = -sin(b.a),
      fz = -cos(b.a),
      u = X * cos(b.a) - Z * sin(b.a),
      f = X * fx + Z * fz,
      l = max(1.5, hypot(X, Z)),
      al = atan2(-u, max(0.4, f)),
      de = Math.atan((2 * WB * sin(al)) / l)
    const lim = bike
        ? min(b.fit.peg ? 0.575 : 0.73, Math.atan(((b.fit.peg ? 6.85 : 5) * WB) / (v * v + 0.01)))
        : min(kt?.bus ? 0.76 : 0.61, Math.atan((WB * 7) / (v * v + 0.1)) + 0.09),
      steer = clamp(de / lim, -1, 1),
      dv = vt - v
    // nose to nose with somebody who cannot go on either: a few metres back, if nobody stands behind, so that the other one gets through
    this.jam = v < 0.3 && this.face && vt < 0.5 ? (this.jam || 0) + dt : 0
    if (this.jam > 4 && !(this.back > 0) && !bike) {
      this.back = 3.2
      this.jam = 0
      T.rules?.leave(c)
    }
    this.no = v < 0.3 && vt > 2 ? this.no + dt : 0
    if (this.no > 3 && !(this.back > 0) && !bike && (this.tries = (this.tries || 0) + 1) < 3) {
      this.back = 3
      this.no = 0
    }
    if (v > 4) this.tries = 0 // stuck on something: once more with a run
    if (this.back > 0) {
      this.back -= dt
      const bx = b.x + sin(b.a) * (hl + 2.4),
        bz = b.z + cos(b.a) * (hl + 2.4)
      if (T.cars.some((o) => o.e && (o.x - bx) ** 2 + (o.z - bz) ** 2 < 9)) this.back = 0
      else {
        this.pause = 5
        return { steer: 0, throttle: this.back > 0.7 ? -0.45 : 0, brake: this.back <= 0.7 }
      }
    }
    if (this.pause > 0) {
      this.pause -= dt
      if (this.face) return { steer: 0, throttle: 0, brake: true }
    }
    this.vt = vt
    if (this.no > 9) {
      this.stop('Something is in the way. You have the wheel.')
      return by
    }
    let throttle = dv > 0 ? clamp(dv * 0.45 + 0.12, 0, 0.8) : dv < -0.5 ? -clamp(-dv * 0.22, 0.05, 1) : 0,
      brake = false
    if (vt < 0.5) {
      throttle = 0
      if (v < 1.3) brake = true
      else throttle = -clamp(v * 0.2, 0.2, 1)
    } else if (throttle < 0 && v < 0.6) throttle = 0
    return { steer, throttle, brake }
  }
  // past a wreck or the car the player has left in the lane, on the side with less to go, when nobody comes
  past(c, e, dt, kt) {
    const D = this.traffic.drive,
      q = this.wreck
    this.held = this.lastw && hypot(this.lastw.x - q.x, this.lastw.z - q.z) < 1 ? (this.held || 0) + dt : 0
    this.lastw = q
    if (this.held < 3 || this.tick % 15) return
    const w = max(1.85, 1.2 + (kt?.W || 1.84) / 2),
      at = D.mid(c, e, c.d)
    for (const u of q.lo + q.hi < -0.8 ? [q.hi + w, q.lo - w] : [q.lo - w, q.hi + w])
      if (D.free(c, at + u, 30)) {
        c.sw = u
        c.pas = q
        this.held = 0
        return
      }
  }
  // the street ends: turn round in as many moves as its width asks for
  round(dt, b, v, hl) {
    const U = this.uturn,
      P = this.path,
      W = this.traffic.W,
      left = wrap(U.a - b.a),
      i = P.cx.length - 1
    U.t += dt
    U.w = (U.w || 0) + dt
    this.by = { why: 'turning' }
    if (abs(left) < 0.6 && v >= -0.1) {
      this.uturn = null
      if (!this.find(b)) this.stop('It lost the street.')
      return { steer: 0, throttle: 0, brake: false }
    }
    if (U.t > 45) {
      this.stop('No room to turn here. You have the wheel.')
      return { steer: 0, throttle: 0, brake: true }
    }
    const h = U.s * (hl + 0.5),
      x = b.x - sin(b.a) * h,
      z = b.z - cos(b.a) * h,
      half = (P.raw[i][2].q.w || 5) / 2 + 1
    let d = 1e9
    for (let k = max(0, i - 30); k <= i; k++) d = min(d, hypot(P.cx[k] - x, P.cz[k] - z))
    const far =
      d > half + (i - 30 < 0 ? 1 : 0) ||
      W.inside?.(x, z, b.y + 0.5) ||
      this.traffic.cars.some((o) => o.e && hypot(o.x - x, o.z - z) < 3)
    if ((far && U.w > 0.9) || (U.w > 1.2 && abs(v) < 0.08 && U.go > 1)) {
      U.s = -U.s
      U.w = 0
      U.go = 0
      U.n++
    }
    if (v * U.s < -0.25) return { steer: 0, throttle: 0, brake: true }
    U.go = (U.go || 0) + dt
    return { steer: U.s, throttle: abs(v) < 1.4 ? 0.35 * U.s : 0, brake: false }
  }
  // a new wish: what is planned beyond the crossing ahead is thought over
  cut() {
    const P = this.path
    let n = P.e.findIndex((q) => q.at > this.i + 7)
    if (n < 0) return
    while (n < P.e.length && P.e[n].at < this.i + 7) n++
    const keep = P.e[n]
    if (!keep) return
    P.raw.length = max(0, Math.round(keep.at))
    for (const l of [P.cx, P.cz, P.nx, P.nz, P.l0, P.l1, P.u0, P.u1, P.y, P.shut])
      l.length = min(l.length, max(0, P.raw.length - 8))
    P.e.length = n
    P.last = P.e[n - 1].e
    P.end = false
  }
}
