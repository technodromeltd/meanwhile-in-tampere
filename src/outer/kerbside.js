// Cars that park beside the street and drive off again. A parked car (traffic.parked) and a car of the traffic change places: the one that drives off keeps its looks,
// the place it leaves is free for the next one that wants to stop. The number of cars on the road stays the same.
const { hypot, sin, cos, abs, max, min, sign } = Math,
  wrap = (a) => a - Math.round(a / 6.283185307) * 6.283185307
const HOUR = [
  0.15, 0.1, 0.1, 0.1, 0.15, 0.4, 0.9, 1.2, 1, 0.8, 0.8, 0.9, 1, 1, 1, 1.2, 1.4, 1.3, 1, 0.8, 0.6, 0.45, 0.3, 0.2
]
export class Kerb {
  constructor(D) {
    Object.assign(this, { D, T: D.T, t: 5, i: 0, open: [], go: [], stat: { out: 0, in: 0 } })
  }
  // where a parked car stands beside a street, parallel to it: [street, metres along it, metres right of the line]
  spot(c) {
    const N = this.D.N,
      fx = -sin(c.a),
      fz = -cos(c.a)
    let b = null,
      bs = 6.5
    for (const e of N.e) {
      if (
        e.q.t ||
        e.L < 25 ||
        /[mnv]/.test(e.q.k || '') ||
        abs(e.p[0][0] - c.x) > e.L + 6 ||
        abs(e.p[0][1] - c.z) > e.L + 6
      )
        continue
      for (let i = 1; i < e.p.length; i++) {
        const [ax, az] = e.p[i - 1],
          l = e.s[i] - e.s[i - 1] || 1,
          dx = (e.p[i][0] - ax) / l,
          dz = (e.p[i][1] - az) / l
        if (fx * dx + fz * dz < 0.97) continue
        const t = (c.x - ax) * dx + (c.z - az) * dz
        if (t < 0 || t > l) continue
        const r = -(c.x - ax) * dz + (c.z - az) * dx
        if (r > 0.5 && r < bs) {
          bs = r
          b = [e, e.s[i - 1] + t, r]
        }
      }
    }
    if (!b) return null
    const [e, d, r] = b,
      off = r - this.D.side(e, d, 1)
    return off > 1.5 &&
      off < 4.2 &&
      d > 14 &&
      d < e.L - 14 &&
      r < e.q.w / 2 + 2.2 &&
      abs(N.y(this.D.W, e, d) - c.y) < 0.8
      ? b
      : null
  }
  tick(p, dt) {
    if (!this.T.v3 || (this.t -= dt) > 0) return
    const h = this.D.F.O.G.S?.hour ?? 12
    this.t = 5 / (HOUR[h | 0] + 0.05)
    if (this.D.dt > 0.06) return
    for (const c of this.T.cars)
      if (c.why === 'end' && c.idle > 8 && !this.D.F.seen(c.x, c.y, c.z)) {
        this.D.F.off(c)
        break
      }
    this.open = this.open.filter(
      (s) =>
        s.p.hide &&
        this.D.N.out.get(s.e.a)?.includes(s.e) &&
        (hypot(s.p.x - p.x, s.p.z - p.z) < 500 || (this.back(s), false))
    )
    for (const s of this.open) if (s.for && s.for.wish !== s) s.for = null
    if (this.open.length < 7) this.leave_(p)
  }
  // room to drive out of the row to the front (k = 1), or into it from behind (-1): no other parked car close by there
  gap_(c, k) {
    const s = -sin(c.a) * k,
      q = -cos(c.a) * k,
      D = (c.kt?.L || 4.4) / 2 + (k > 0 ? 5 : 11)
    for (const o of this.T.parked) {
      const x = o.x - c.x,
        z = o.z - c.z
      if (o === c || o.hide || x > 20 || x < -20 || z > 20 || z < -20) continue
      const f = x * s + z * q - (o.kt?.L || 4.4) / 2
      if (f > -4 && f < D && abs(z * s - x * q) < 1.9) return false
    }
    return true
  }
  back(s) {
    if (!s.p.ot || this.T.parked.includes(s.p)) {
      s.p.hide = false
      this.T.dirty = true
    }
  } // far away: as if nothing had happened
  // a parked car starts
  leave_(p) {
    const T = this.T,
      P = T.parked,
      n = P.length,
      F = this.D.F
    if (!n) return
    let q = null,
      b = null,
      m = 0
    for (let k = 0; k < 600 && !b && m < 14; k++) {
      const c = P[(this.i = (this.i + 7) % n)]
      if (c.hide || c.taxi || c.bd || !c.kt || c.kt.bus || c.kt.name === 'truck' || c.d?.w || c.borrowed) continue
      const D = hypot(c.x - p.x, c.z - p.z)
      if (D < 14 || D > 190) continue
      m++
      if (!this.gap_(c, 1)) continue
      q = c
      b = this.spot(c)
    }
    if (!b) return
    const [e, d, r] = b
    let c = null
    for (const k of T.cars)
      if (
        !k.bus &&
        !k.taxi &&
        !k.hit &&
        !k.park &&
        !k.kt?.haul &&
        !k.isTow &&
        !k.tl &&
        !k.xh &&
        (!k.e || (hypot(k.x - p.x, k.z - p.z) > 220 && !F.seen(k.x, k.y, k.z)))
      ) {
        c = k
        if (k.e) break
      }
    if (!c) return
    if (e.cars.some((k) => abs(k.d - d) < 14)) return
    F.off(c)
    c.k = q.k
    c.kt = q.kt
    c.no = q.no
    c.e_ = [q.e_[0].slice(), new Float32Array(4)]
    c.e_[0][3] %= 1
    c.m = q.m.slice()
    c.D = null
    const t = q.kt
    Object.assign(c, {
      e,
      d,
      nx: null,
      n2: null,
      t: 1,
      lf: 1,
      off: r - this.D.side(e, d, 1),
      v: 0,
      x: q.x,
      y: q.y,
      z: q.z,
      a: q.a,
      p: 0,
      init: false,
      ln: null,
      idle: 0,
      stop: 0,
      wish: null,
      mx: q.x,
      my: q.y,
      mz: q.z,
      park: { go: 1.6 + T.r() * 2 },
      st: {
        ok: true,
        a: q.a,
        x: q.x + sin(q.a) * t.ro,
        z: q.z + cos(q.a) * t.ro,
        yf: q.y,
        yr: q.y,
        steer: 0,
        spin: 0,
        r: q.r || 0,
        tail: 0,
        sq: 0,
        v: 0
      }
    })
    c.sw = c.off
    e.cars.push(c)
    q.hide = true
    T.dirty = true
    this.open.push({ p: q, e, d, r, in: this.gap_(q, -1) })
    this.stat.out++
  }
  // it blinks and waits for a gap; true = stands still
  hold(c, dt, D0) {
    const k = c.park,
      D = this.D
    if (!c.e) {
      c.park = null
      return false
    }
    k.go -= dt
    c.v = 0
    c.idle = 0
    c.bt = (c.bt || 0) + dt
    c.bl = 1
    c.lit = c.bt % 0.72 < 0.38 ? 1 : 0
    c.why = 'park'
    c.la = c.lb = D.mid(c, c.e, c.d) + c.off
    if (k.go < 0 && ((D.n + c.id2) % 5 || !this.gap(c))) return true
    if (k.go >= 0) return true
    c.park = null
    c.sw = 0
    c.pas = null
    c.nx = null
    void D0
    return false
  }
  gap(c) {
    const e = c.e,
      N = this.D.N
    for (const q of e.cars)
      if (q !== c) {
        const g = q.d - c.d
        if (g > 0 ? g < 9 : -g < 9 + q.v * 4.5) return false
      }
    for (const f of N.inn?.get(e.a) || []) for (const q of f.cars) if (c.d + f.L - q.d < 9 + q.v * 4.5) return false
    return !this.D.list.some((q) => q !== c && hypot((q.mx ?? q.x) - c.x, (q.mz ?? q.z) - c.z) < 7 && q.v > 0.5)
  }
  // somebody passes a free place: some want it. Called for each car now and then; then how fast it may go on its way there
  want(c, e) {
    for (const s of this.open)
      if (s.e === e && s.in && !s.for && s.d - c.d > 26 && s.d - c.d < 70 && this.T.r() < 0.4) {
        s.for = c
        c.wish = s
        return
      }
  }
  pull(c, e, dt) {
    const s = c.wish,
      T = this.T,
      g = s.d - c.d
    if (s.e !== e || !s.p.hide || g < -1.5 || (c.idle > 6 && g > 0.5)) {
      c.wish = null
      s.for = null
      c.pull = 0
      if (c.sw) c.sw = 0
      return 99
    }
    const D = this.D,
      off = s.r - D.side(e, s.d, 1)
    if (g < 45) c.bl = 2
    if (g < 13 && !c.pull) {
      c.pull = 1
      c.sw = off
    }
    if (g < 0.35 && c.v < 0.5) {
      if (abs((c.off || 0) - off) > 0.9 || abs(wrap(c.a - Math.atan2(-c.hx, -c.hz))) > 0.25) {
        c.wish = null
        s.for = null
        c.pull = 0
        c.sw = 0
        return 99
      }
      this.stand(c, s)
      return 0
    }
    void dt
    void T
    return min(99, 0.35 + max(0, g) * 0.42)
  }
  stand(c, s) {
    const q = s.p,
      T = this.T,
      V = T.v3
    Object.assign(q, {
      k: c.k,
      kt: c.kt,
      no: c.no,
      x: c.mx,
      y: c.my,
      z: c.mz,
      a: c.a,
      paint: q.paint,
      hide: false,
      s: 0
    })
    q.e_ = [c.e_[0].slice(), new Float32Array(4)]
    q.e_[0][3] = (q.e_[0][3] % 1) + 1
    q.m = c.m.slice()
    q.d = { m: q.m, e: q.e_ }
    const W = this.D.W.solid
    if (q.parkId !== undefined && W?.move) {
      W.move(q.parkId, q.x, q.z, q.a, q.y - 0.3, q.y + 1.45)
      W.fit(q.parkId, q.kt)
    }
    T.dirty = true
    this.stat.in++
    this.open.splice(this.open.indexOf(s), 1)
    c.wish = null
    c.pull = 0
    this.D.F.off(c)
    c.no = undefined
    c.D = null
    V.dress?.(c)
  }
  leave() {}
}
void sign
