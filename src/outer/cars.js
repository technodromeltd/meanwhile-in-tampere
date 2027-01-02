// Parked cars of the outer tiles (t.life.cars, rows [x, z, turn, type, paint]): they join the parked cars of the centre in traffic.parked and are drawn, borrowed and bumped into like those.
import { CAR, tall } from '../solids.js'
const abs = Math.abs,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const mat = (m, x, y, z, a, p, r) => {
  const c1 = Math.cos(p),
    s1 = Math.sin(p),
    c2 = Math.cos(a),
    s2 = Math.sin(a),
    c3 = Math.cos(r),
    s3 = Math.sin(r)
  m[0] = c2 * c3 + s2 * s3 * s1
  m[1] = c1 * s3
  m[2] = c2 * s1 * s3 - c3 * s2
  m[3] = 0
  m[4] = c3 * s1 * s2 - c2 * s3
  m[5] = c1 * c3
  m[6] = s2 * s3 + c2 * c3 * s1
  m[7] = 0
  m[8] = c1 * s2
  m[9] = -s1
  m[10] = c1 * c2
  m[11] = 0
  m[12] = x
  m[13] = y
  m[14] = z
  m[15] = 1
}
export class Cars {
  name = 'cars'
  constructor(O) {
    this.O = O
    this.q = []
    O.parked = this
    this.stat = { put: 0, gone: 0, moved: 0 }
  }
  async wait() {
    const { traffic, crowd } = this.O.G
    this.T = traffic
    this.V = crowd.cars
    while (!this.V.on || !this.O.nets?.on) await new Promise((r) => setTimeout(r, 300))
  }
  show(t) {
    if (t.life.cars?.length) {
      t.cars = []
      this.q.push({ t, l: t.life.cars, i: 0 })
    }
  }
  update(p, v, dt) {
    // a few at a time, the nearest tile first
    if (!this.q.length) return
    const t0 = performance.now()
    if (this.q.length > 1) {
      const d = (j) => abs(j.t.x0 + 128 - p.x) + abs(j.t.z0 + 128 - p.z)
      let b = 0
      for (let i = 1; i < this.q.length; i++) if (d(this.q[i]) < d(this.q[b])) b = i
      if (b) [this.q[0], this.q[b]] = [this.q[b], this.q[0]]
    }
    const j = this.q[0]
    let n = 0
    while (j.i < j.l.length && (n < 2 || performance.now() - t0 < 0.35)) {
      this.put(j.t, j.l[j.i++])
      n++
    }
    if (j.i >= j.l.length) {
      this.q.shift()
      this.T.dirty = true
    }
  }
  // A car that stands in a lane goes, one that reaches into it moves to the kerb (actors.js Traffic.kerb does the same in the centre).
  fit(r) {
    let [x, z, a] = r
    const fx = -Math.sin(a),
      fz = -Math.cos(a),
      T = this.T
    let mv = false
    for (let k = 0; k < 2; k++)
      for (const [ax, az, bx, bz, , q] of this.O.G.crowd.folk.rg.get(Math.floor(x / 40) + ',' + Math.floor(z / 40)) ||
        []) {
        const l = Math.hypot(bx - ax, bz - az)
        if (l < 0.1) continue
        const dx = (bx - ax) / l,
          dz = (bz - az) / l,
          t = (x - ax) * dx + (z - az) * dz
        if (t < -1 || t > l + 1) continue
        const al = abs(fx * dx + fz * dz),
          half = 0.9 * al + 2.2 * Math.sqrt(Math.max(0, 1 - al * al)),
          o = -(x - ax) * dz + (z - az) * dx
        for (const L of !q
          ? [0]
          : q.o
            ? q.ln || q.w > 6.5
              ? [T.lane(q, 0), T.lane(q, 1)]
              : [0]
            : [T.lane(q, 0), -T.lane(q, 0), T.lane(q, 1), -T.lane(q, 1)]) {
          const e = o - L,
            want = half + (q && /[rlv]/.test(q.k) ? 0.92 : 1.05)
          if (abs(e) >= want) continue
          if (abs(e) < (q && /[rlutv]/.test(q.k) ? 0.35 : half * 0.9) || k) return null
          const m = Math.sign(e) * (want + 0.03) - e
          x -= dz * m
          z += dx * m
          mv = true
        }
      }
    return mv ? [x, z, a, r[3], r[4], 1] : r
  }
  put(t, r) {
    const V = this.V,
      W = this.O.W,
      st = this.stat,
      f = this.fit(r)
    if (!f) {
      st.gone++
      return
    }
    // A wheel can cross into a tile that hasn't loaded yet. Use this tile's
    // 4 m terrain border there before the parked pose is saved.
    const ground = (x, z, y) => (W.out.has(x, z) ? W.ground(x, z, y) : t.ground(x, z, y))
    const [x, z, a, k, paint] = f,
      y = ground(x, z, 1e4)
    if (y < W.water(x, z) + 0.1) {
      st.gone++
      return
    }
    if (f[5]) st.moved++
    for (const s of [-1.6, 0, 1.6])
      if (W.inside(x - Math.sin(a) * s, z - Math.cos(a) * s, y + 0.5)) {
        st.gone++
        return
      }
    const c = {
      t: k % 2,
      c: this.T.cars[0].c,
      x,
      y,
      z,
      a,
      p: 0,
      r: 0,
      hide: false,
      k0: k,
      paint: paint ?? undefined,
      ot: t.k
    }
    V.still = true
    V.dress(c, k, paint ?? undefined)
    c.e_[0][3] += 1
    V.stand(c, c.kt, ground)
    if (c.hide) {
      st.gone++
      return
    }
    mat(c.m, c.x, c.y, c.z, c.a, c.p, c.r || 0)
    c.d = { m: c.m, e: c.e_ }
    c.s = 0
    const S = W.solid
    if (S?.drop) {
      const t = c.kt
      c.parkId = S.add(CAR, c.x, c.z, c.a, t.W / 2 - 0.12, t.L / 2 - 0.12, 0.1, c.y - 0.3, c.y + tall(t), 0, c)
    }
    this.T.parked.push(c)
    t.cars.push(c)
    st.put++
  }
  hide(t) {
    this.q = this.q.filter((j) => j.t !== t)
    const L = t.cars
    t.cars = null
    if (!L?.length) return
    const G = new Set(L),
      P = this.T.parked,
      U = this.V.used,
      S = this.O.W.solid
    let n = 0
    for (const c of P) if (!G.has(c)) P[n++] = c
    P.length = n
    this.T.dirty = true
    for (const c of L) {
      if (c.parkId !== undefined && S?.drop) {
        S.drop(c.parkId)
        c.parkId = undefined
      }
      const l = U[c.no]
      if (l) {
        const i = l.findIndex((o) => abs(o.x - c.x) < 3 && abs(o.z - c.z) < 3)
        if (i >= 0) l.splice(i, 1)
      }
      if (c.bd) this.T.crash?.forget?.(c)
    }
    this.V.near = this.V.near.filter((c) => !G.has(c))
    void clamp
  }
}
