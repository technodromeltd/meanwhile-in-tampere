import { RAIL, WALL, POST, LIGHT, CAR, tall } from './solids.js'
import { haulage } from './motion.js'
import { mat4 } from './vehicles3d.js'
import { Falls } from './falls.js'
// What happens when things meet. A vehicle is a rigid box in the plan with a speed, a turn, a mass and an inertia; it
// meets walls, the pieces of solids.js, other vehicles and people. Each contact is one impulse: little bounce, friction
// along the surface, and a turn when it does not point at the middle. The tyres then bring the car back to rolling.
// The driven vehicle shares its linear and angular velocity with the four tyre contacts in chassis.js.
const N = 11,
  G = 9.81,
  MAX = 8,
  FREE = 0.35,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  wrap = (a) => a - Math.round(a / 6.283185307) * 6.283185307
const KG = {
    hatch: 1250,
    hatch_old: 1050,
    sedan: 1400,
    wagon: 1550,
    estate_sport: 1600,
    estate_old: 1400,
    suv: 1600,
    suv_mid: 1700,
    suv_large: 2100,
    suv_compact: 1450,
    crossover: 1450,
    van: 2200,
    truck: 3200,
    bus: 12000
  },
  TRAM = 56000
const THING = {
  bin0: 25,
  bin1: 25,
  bike0: 15,
  bike1: 15,
  bike2: 15,
  motorcycle: 176,
  scooter: 14,
  pole_s: 12,
  parasol_b: 10,
  parasol_c: 10,
  terrace: 18
}
let nx = 0,
  nz = 0,
  px = 0,
  pz = 0,
  pen = 0 // the contact found last: way out of the thing hit, place, depth

// the part of an edge that lies under a surface: depth d at a, e at b. Returns where along the surface its weight is.
const clip = (a, d, b, e, T) => {
  const k = (e - d) / (Math.abs(b - a) < 1e-6 ? 1e-6 : b - a)
  let l = Math.max(-T, Math.min(a, b)),
    h = Math.min(T, Math.max(a, b))
  if (h <= l) return clamp((a + b) / 2, -T, T)
  let p = d + (l - a) * k,
    q = d + (h - a) * k
  if (p <= 0 && q <= 0) return p > q ? l : h
  if (p < 0) {
    l -= p / k
    p = 0
  } else if (q < 0) {
    h -= q / k
    q = 0
  }
  return l + ((h - l) * (p + 2 * q)) / (3 * (p + q))
}
// Two boxes in the plan: a vehicle A and a box with its middle at (x, z), width axis (c, -s), half sizes hx, hz, round
// edge r. A thin wall is left through its side unless it is met end on, so a car slides over the joints of a long one.
const sat = (A, x, z, c, s, hx, hz, r, line) => {
  const dx = A.x - x,
    dz = A.z - z,
    C = A.c * c + A.s * s,
    D = A.s * c - A.c * s,
    aC = Math.abs(C),
    aD = Math.abs(D),
    u = dx * c - dz * s,
    v = dx * s + dz * c,
    pu = aC * A.hw + aD * A.hl + hx + r - Math.abs(u)
  if (pu <= 0) return false
  const pv = aD * A.hw + aC * A.hl + hz + r - Math.abs(v)
  if (pv <= 0) return false
  const p = dx * A.c - dz * A.s,
    q = dx * A.s + dz * A.c,
    pp = A.hw + aC * hx + aD * hz + r - Math.abs(p)
  if (pp <= 0) return false
  const pq = A.hl + aD * hx + aC * hz + r - Math.abs(q)
  if (pq <= 0) return false
  const m = line && pv < 0.45 ? pv : pp < 0.14 ? pp + 0.01 : Math.min(pu, pv, pp + 0.01, pq + 0.01)
  let tx, tz, T, f // the face the contact lies on: direction along it, half its length, distance from the middle of its owner
  if (m === pv || m === pu) {
    if (m === pv) {
      const g = v < 0 ? -1 : 1
      nx = s * g
      nz = c * g
      tx = c
      tz = -s
      T = hx + r
      f = hz + r
    } else {
      const g = u < 0 ? -1 : 1
      nx = c * g
      nz = -s * g
      tx = s
      tz = c
      T = hz + r
      f = hx + r
    }
    pen = m
    const nr = nx * A.c - nz * A.s,
      nb = nx * A.s + nz * A.c
    let ex, ez, gx, gz // the side of the car that faces the surface
    if (Math.abs(nr) > Math.abs(nb)) {
      const g = nr > 0 ? -A.hw : A.hw
      ex = dx + A.c * g
      ez = dz - A.s * g
      gx = A.s * A.hl
      gz = A.c * A.hl
    } else {
      const g = nb > 0 ? -A.hl : A.hl
      ex = dx + A.s * g
      ez = dz + A.c * g
      gx = A.c * A.hw
      gz = -A.s * A.hw
    }
    const t = clip(
        (ex + gx) * tx + (ez + gz) * tz,
        f - (ex + gx) * nx - (ez + gz) * nz,
        (ex - gx) * tx + (ez - gz) * tz,
        f - (ex - gx) * nx - (ez - gz) * nz,
        T
      ),
      w = f - pen / 2
    px = x + tx * t + nx * w
    pz = z + tz * t + nz * w
    return true
  }
  if (m === pp + 0.01) {
    const g = p < 0 ? -1 : 1
    nx = A.c * g
    nz = -A.s * g
    tx = A.s
    tz = A.c
    T = A.hl
    f = A.hw
    pen = pp
  } else {
    const g = q < 0 ? -1 : 1
    nx = A.s * g
    nz = A.c * g
    tx = A.c
    tz = -A.s
    T = A.hw
    f = A.hl
    pen = pq
  }
  const nu = nx * c - nz * s,
    nv = nx * s + nz * c,
    HX = hx + r,
    HZ = hz + r
  let ex, ez, gx, gz // the side of the box that faces the car
  if (Math.abs(nu) > Math.abs(nv)) {
    const g = nu > 0 ? HX : -HX
    ex = c * g - dx
    ez = -s * g - dz
    gx = s * HZ
    gz = c * HZ
  } else {
    const g = nv > 0 ? HZ : -HZ
    ex = s * g - dx
    ez = c * g - dz
    gx = c * HX
    gz = -s * HX
  }
  const t = clip(
      (ex + gx) * tx + (ez + gz) * tz,
      f + (ex + gx) * nx + (ez + gz) * nz,
      (ex - gx) * tx + (ez - gz) * tz,
      f + (ex - gx) * nx + (ez - gz) * nz,
      T
    ),
    w = f - pen / 2
  px = A.x + tx * t - nx * w
  pz = A.z + tz * t - nz * w
  return true
}
// A vehicle and a round post. The corners of a car are round, and one that only catches the edge of it is brushed aside.
const post = (A, x, z, r) => {
  const dx = x - A.x,
    dz = z - A.z,
    p = dx * A.c - dz * A.s,
    q = dx * A.s + dz * A.c,
    a = Math.abs(p) - A.hw,
    b = Math.abs(q) - A.hl
  if (a >= r || b >= r) return false
  let l = 0,
    m = 0
  const u = a + 0.25,
    v = b + 0.25
  if (r - a < 0.14) {
    pen = r - a
    l = p > 0 ? -1 : 1
  } else if (u > 0 && v > 0) {
    const d = Math.sqrt(u * u + v * v)
    if (d >= r + 0.25) return false
    pen = r + 0.25 - d
    l = (p > 0 ? -u : u) / d
    m = (q > 0 ? -v : v) / d
  } else if (a > b) {
    pen = r - a
    l = p > 0 ? -1 : 1
  } else {
    pen = r - b
    m = q > 0 ? -1 : 1
  }
  nx = l * A.c + m * A.s
  nz = m * A.c - l * A.s
  px = x + nx * r
  pz = z + nz * r
  return true
}

export class Crash {
  constructor(o) {
    // { W, S, solids, traffic, people, crowd, sound, solid, toast }
    Object.assign(this, o, {
      on_: [],
      act: [],
      out: [],
      moved: [],
      way: [],
      near: [],
      sg: [],
      L: new Int32Array(512),
      nL: 0,
      tick: 0,
      wreck: null,
      wet: null,
      fed: false,
      byCar: false,
      jx: 0,
      jz: 0,
      jA: 0,
      jt: 1,
      honk: 0,
      sets: []
    })
    this.T = o.traffic
    this.sets = [this.out, this.moved]
    this.e = { x: 0, y: 0, z: 0, nx: 0, nz: 0, v: 0, slide: 0, J: 0, dt: 0, a: null, b: null, i: -1, what: '', mat: '' }
    const me = (this.me = this.body(o.S.car, 0))
    me.lat = me.sp = 0
    me.drv = false
    this.falls = new Falls(this)
    this.streets()
  }
  on(fn) {
    this.on_.push(fn)
  }
  say(A, B, y, v, slide, J, dt, i, what, mat) {
    const e = this.e
    e.x = px
    e.y = y
    e.z = pz
    e.nx = nx
    e.nz = nz
    e.v = v
    e.slide = slide
    e.J = J
    e.dt = dt
    e.a = A
    e.b = B
    e.i = i
    e.what = what
    e.mat = mat
    for (const f of this.on_) f(e)
  }

  // ---------------------------------------------------------------- vehicles as bodies. kind 0 the player's, 1 in traffic, 2 parked
  body(o, kind) {
    let b = o.bd
    if (!b) {
      b = o.bd = {
        o,
        kind,
        kt: null,
        x: 0,
        y: 0,
        z: 0,
        a: 0,
        c: 1,
        s: 0,
        vx: 0,
        vz: 0,
        vy: 0,
        w: 0,
        m: 1400,
        i: 2400,
        hw: 0.83,
        hl: 2.17,
        R: 2.4,
        tall: 1.4,
        what: 'car',
        p: 0,
        r: 0,
        on: false,
        si: -1,
        rest: 0,
        age: 0,
        t: 0,
        hard: 0,
        wet: 0,
        sx: 0,
        sz: 0,
        sa: 0,
        lk: null
      }
      this.size(b, o.kt)
    }
    return b
  }
  size(b, t) {
    if (b.kt === t) return
    b.kt = t
    const n = t?.name,
      W = t?.W || 1.8,
      L = t?.L || 4.4
    b.m = t?.haul ? haulage(t) : KG[n] || 1400
    b.hw = W / 2 - 0.07
    b.hl = L / 2 - 0.03
    b.i = (b.m * (W * W + L * L)) / 12
    b.R = Math.hypot(b.hw, b.hl)
    b.what = n === 'bus' ? 'bus' : n === 'van' || n === 'truck' || (t?.haul && L > 4) ? 'van' : 'car'
    b.tall = b.what === 'car' ? 1.4 : 2.4
  }
  turn(b) {
    b.c = Math.cos(b.a)
    b.s = Math.sin(b.a)
  }
  // a vehicle that follows its lane or stands: where it is now
  sync(b) {
    const o = b.o
    this.size(b, b.kind ? o.kt : this.crowd.cars.me?.kt)
    b.x = o.mx ?? o.x
    b.z = o.mz ?? o.z
    b.y = o.my ?? o.y
    b.a = o.a
    this.turn(b)
    const v = b.kind === 1 ? o.v : 0
    b.vx = -b.s * v
    b.vz = -b.c * v
    b.w = 0
  }
  // it is hit hard enough to move: from now on it is a body of its own until it lies still
  wake(b) {
    if (b.on) return true
    if (this.act.length >= MAX) return false
    b.on = true
    b.rest = b.age = b.wet = 0
    b.vy = 0
    b.sx = b.x
    b.sz = b.z
    b.sa = b.a
    this.act.push(b)
    const o = b.o
    if (b.kind === 1 && !o.hit) {
      o.hit = b
      b.hard = 0
      const l = o.e?.cars,
        i = l ? l.indexOf(o) : -1
      if (i >= 0) l.splice(i, 1)
      // as it was drawn (vehicles3d.js pose, outer/fleet.js pull): on a slope it does not jump up or down
      const s = o.st
      b.p = s?.ok && o.kt?.wb && !o.isTow ? Math.atan2(s.yf - s.yr, o.kt.wb) : o.p
      b.r = s?.ok && !o.isTow ? s.r : o.roll || 0
      this.out.push(b)
    }
    if (b.kind === 2) {
      b.p = o.p
      b.r = o.r || 0
      if (b.si >= 0) {
        const D = this.solids.D,
          q = b.si * N
        D[q + 7] = D[q + 8] = -1e4
      }
      if (!this.moved.includes(b)) {
        b.hard = 0
        b.home = [o.x, o.y, o.z, o.a, o.p, o.r || 0]
        this.moved.push(b)
      }
    }
    if (b.kind === 0) {
      b.p = o.p
      b.r = o.r
    }
    return true
  }
  sleep(b) {
    b.on = false
    b.vx = b.vz = b.w = b.vy = 0
    b.t = 0
    const i = this.act.indexOf(b)
    if (i >= 0) {
      this.act[i] = this.act[this.act.length - 1]
      this.act.pop()
    }
    if (b.kind === 2 && b.si >= 0 && !b.o.hide) this.solids.move(b.si, b.x, b.z, b.a, b.y - 0.3, b.y + tall(b.o.kt))
    if (b.kind === 1) b.o.v = 0
    b.lk = null
  }
  place(b) {
    // the picture follows the body
    const o = b.o
    if (b.kind === 1) {
      o.x = b.x
      o.y = b.y
      o.z = b.z
      o.a = b.a
      o.p = b.p
      return
    }
    o.x = b.x
    o.y = b.y
    o.z = b.z
    o.a = b.a
    o.p = b.p
    o.r = b.r
    if (b.kind === 2) {
      if (o.m) mat4(o.m, b.x, b.y, b.z, b.a, b.p, b.r)
      else this.T.dirty = true
    }
  }
  // called by vehicles3d.js instead of following the lane. Its warning lights blink while it stands.
  pose(c) {
    const b = c.hit,
      t = c.kt,
      s = (c.st ||= { ok: true, steer: 0, spin: 0, yf: 0, yr: 0, r: 0, tail: 0, sq: 0 }),
      rf = t.rf || t.ro,
      e = c.e_[1],
      blink = !b.on && b.t % 0.75 < 0.4
    s.ok = true
    s.a = b.a
    s.x = b.x + b.s * t.ro
    s.z = b.z + b.c * t.ro
    s.v = 0
    s.sq = 0
    s.r = b.r
    const h = Math.tan(b.p)
    s.yr = b.y - h * t.ro
    s.yf = b.y + h * (t.wb - t.ro)
    c.x = s.x - b.s * rf
    c.z = s.z - b.c * rf
    c.a = b.a
    c.y = c.my = b.y
    c.mx = b.x
    c.mz = b.z
    mat4(c.m, b.x, b.y, b.z, b.a, b.p, b.r)
    e[0] = s.steer
    e[1] = s.spin
    e[2] = b.on ? 1 : blink ? 2 : 0.1
    e[3] = 1 // above 1.5 the lamps glow amber
  }

  // ---------------------------------------------------------------- finding contacts
  gather(A, reach) {
    // what is close enough to be met in this frame
    const s = this.solids,
      R = A.R + reach,
      n = s.near(A.x, A.z, R),
      D = s.D,
      K = s.K,
      L = this.L,
      y = A.y
    let m = 0
    for (let j = 0; j < n && m < 512; j++) {
      const i = s.buf[j],
        o = i * N,
        dx = D[o] - A.x,
        dz = D[o + 1] - A.z,
        q = R + D[o + 4] + D[o + 5] + D[o + 6]
      if (dx * dx + dz * dz > q * q || D[o + 8] < y - 40 || s.ref[i]?.hide) continue
      if (K[i] === CAR && s.ref[i].bd === A) continue
      L[m++] = i
    }
    this.nL = m
    const g = this.sg
    g.length = 0
    let last = null
    for (let f = -A.hl + 1; ; f += 6) {
      const e = Math.min(f, A.hl - 1),
        l = this.W.segs(A.x + A.s * e, A.z + A.c * e)
      if (l !== last) {
        last = l
        for (let j = 0; j < l.length; j++) {
          const q = l[j]
          if (q[4] < y + 0.4) continue
          const dx = q[2] - q[0],
            dz = q[3] - q[1],
            t = clamp(((A.x - q[0]) * dx + (A.z - q[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1),
            X = A.x - q[0] - dx * t,
            Z = A.z - q[1] - dz * t
          if (X * X + Z * Z < R * R && !g.includes(q)) g.push(q)
        }
      }
      if (f >= A.hl - 1) break
    }
    const c = this.near
    c.length = 0
    for (const o of this.T.cars) {
      if (!o.e) continue
      const x = (o.mx ?? o.x) - A.x,
        z = (o.mz ?? o.z) - A.z
      if (x > 20 || x < -20 || z > 20 || z < -20) continue
      const b = this.body(o, 1)
      if (b === A) continue
      if (!o.hit) this.sync(b)
      if (Math.abs(b.y - y) < 3) c.push(b)
    }
    for (const b of this.act) if (b.kind === 2 && b !== A) c.push(b)
    if (
      A !== this.me &&
      Math.abs(this.me.x - A.x) < 14 &&
      Math.abs(this.me.z - A.z) < 14 &&
      Math.abs(this.me.y - y) < 3
    )
      c.push(this.me)
    this.tr = false
    for (const t of this.T.trams) if (t.trail && Math.abs(t.hx - A.x) < 55 && Math.abs(t.hz - A.z) < 55) this.tr = true
  }
  // one step of h seconds is done: everything A now overlaps pushes it out and gives it an impulse
  touch(A, h) {
    const s = this.solids,
      K = s.K
    let n = 0
    for (let it = 0; it < 2; it++) {
      let m = 0
      for (let j = 0; j < this.nL; j++) {
        const D = s.D,
          i = this.L[j],
          o = i * N,
          k = K[i],
          y = A.y,
          r = D[o + 6],
          hx = D[o + 4],
          hz = D[o + 5]
        if (D[o + 8] < y - 40) continue
        const up = D[o + 9] ? D[o + 9] * clamp((A.x - D[o]) * D[o + 2] - (A.z - D[o + 1]) * D[o + 3], -hx, hx) : 0
        if (D[o + 7] + up > y + A.tall || D[o + 8] + up < y + 0.3) continue
        if (
          hx + hz < 0.01
            ? !post(A, D[o], D[o + 1], r)
            : !sat(A, D[o], D[o + 1], D[o + 2], D[o + 3], hx, hz, r, hz < 0.01)
        )
          continue
        if (k === LIGHT) {
          this.light(A, i, h)
          continue
        }
        m++
        if (k === CAR) {
          const b = this.body(s.ref[i], 2)
          this.sync(b)
          b.si = i
          this.meet(A, b, h)
          continue
        }
        const f = s.ref[i]
        if (k === RAIL) this.solve(A, null, 0, 0, 'rail', 'metal', i, 0.22, h)
        else if (k === POST) this.solve(A, null, 0, 0, 'post', f ? 'metal' : 'wood', i, 0.35, h)
        else
          this.solve(
            A,
            null,
            0,
            0,
            'wall',
            k === WALL
              ? r > 0.045 && r < 0.055
                ? 'metal'
                : 'stone'
              : /bench|stall/.test(f?.k)
                ? 'wood'
                : /rack/.test(f?.k)
                  ? 'metal'
                  : 'stone',
            i,
            0.4,
            h
          )
      }
      for (let j = 0; j < this.sg.length; j++) {
        const q = this.sg[j],
          dx = q[2] - q[0],
          dz = q[3] - q[1],
          l = Math.sqrt(dx * dx + dz * dz)
        if (l < 0.02 || !sat(A, (q[0] + q[2]) / 2, (q[1] + q[3]) / 2, dx / l, -dz / l, l / 2, 0, 0.03, true)) continue
        if (this.W.door && this.door(A, q)) continue
        m++
        this.solve(A, null, 0, 0, 'wall', 'stone', -1, 0.4, h)
      }
      for (let j = 0; j < this.near.length; j++) {
        const b = this.near[j],
          x = b.x - A.x,
          z = b.z - A.z,
          R = A.R + b.R
        if (x * x + z * z > R * R || !sat(A, b.x, b.z, b.c, b.s, b.hw, b.hl, 0, false)) continue
        m++
        this.meet(A, b, h)
      }
      if (this.tr)
        for (const t of this.T.trams)
          if (t.trail)
            for (const q of t.m) {
              const x = q.position.x - A.x,
                z = q.position.z - A.z
              if (x * x + z * z > (A.R + 4.1) ** 2 || Math.abs(q.position.y - A.y) > 3) continue
              const a = q.rotation.y,
                c = Math.cos(a),
                k = Math.sin(a)
              if (!sat(A, q.position.x, q.position.z, c, k, 1.3, 3.76, 0, false)) continue
              m++
              const v = this.solve(A, null, -k * t.v, -c * t.v, 'tram', 'metal', -1, 0.3, h, TRAM)
              if (v > 0.5) {
                t.halt = Math.max(t.halt || 0, 2 + Math.min(5, v))
                t.v = Math.max(0, t.v - Math.max(0, (this.J * (nx * -k + nz * -c)) / TRAM))
              }
            }
      n += m
      if (!m) break
    }
    return n
  }
  // a passage through a building is open: only the walls beside it count
  door(A, q) {
    const W = this.W
    if (
      !W.door(px, pz) &&
      !W.door(A.x, A.z) &&
      !W.door(A.x - A.s * A.hl, A.z - A.c * A.hl) &&
      !W.door(A.x + A.s * A.hl, A.z + A.c * A.hl)
    )
      return false
    const dx = q[2] - q[0],
      dz = q[3] - q[1],
      l = dx * dx + dz * dz
    for (const f of [A.hl - A.hw, 0, A.hw - A.hl]) {
      const x = A.x + A.s * f,
        z = A.z + A.c * f,
        t = clamp(((x - q[0]) * dx + (z - q[1]) * dz) / l, 0, 1),
        X = q[0] + dx * t,
        Z = q[1] + dz * t
      if (Math.hypot(x - X, z - Z) < A.hw && !W.door(X, Z)) return false
    }
    return true
  }
  meet(A, b, h) {
    // two vehicles
    const live = b.on || (b === this.me && b.drv)
    if (!live) {
      const x = px - A.x,
        z = pz - A.z,
        X = px - b.x,
        Z = pz - b.z,
        v = (A.vx + A.w * z - b.vx - b.w * Z) * nx + (A.vz - A.w * x - b.vz + b.w * X) * nz
      if (v < -0.8 && this.wake(b)) return this.solve(A, b, 0, 0, b.what, 'metal', b.kind === 2 ? b.si : -1, 0.35, h)
      if (b.kind === 1 && !b.o.hit) {
        this.byCar = true
        if ((A.x - b.x) * -b.s + (A.z - b.z) * -b.c > 0) b.o.v = 0
      }
      return this.solve(A, null, b.vx, b.vz, b.what, 'metal', b.kind === 2 ? b.si : -1, 0.35, h, 0, b.o)
    }
    return this.solve(A, b, 0, 0, b.what, 'metal', b.kind === 2 ? b.si : -1, 0.35, h)
  }
  // The impulse. B null: something that does not move, or moves on at (ux, uz). Returns the closing speed.
  solve(A, B, ux, uz, what, mat, i, mu, h, M = 0, other = null) {
    const rx = px - A.x,
      rz = pz - A.z,
      sx = B ? px - B.x : 0,
      sz = B ? pz - B.z : 0,
      ra = rz * nx - rx * nz,
      rb = B ? sz * nx - sx * nz : 0,
      im = 1 / A.m,
      ii = 1 / A.i,
      jm = B ? 1 / B.m : M ? 1 / M : 0,
      ji = B ? 1 / B.i : 0,
      kn = im + ra * ra * ii + jm + rb * rb * ji
    let ax = B ? B.vx + B.w * sz : ux,
      az = B ? B.vz - B.w * sx : uz,
      wx = A.vx + A.w * rz - ax,
      wz = A.vz - A.w * rx - az
    const v = -(wx * nx + wz * nz),
      q = Math.min(pen * 0.9, 0.36, Math.max(0, v) * h * 1.3 + 3 * h) / kn // out of each other, the lighter one more; what it did not drive into, but sank or was pushed into, lets it go gently
    A.x += nx * q * im
    A.z += nz * q * im
    A.a += ra * q * ii
    this.turn(A)
    if (B) {
      B.x -= nx * q * jm
      B.z -= nz * q * jm
      B.a -= rb * q * ji
      this.turn(B)
    }
    let J = 0
    if (v > 0) {
      J = ((1 + (v < 0.8 ? 0 : 0.08 + 0.17 * Math.exp(-v / 6))) * v) / kn
      A.vx += nx * J * im
      A.vz += nz * J * im
      A.w += ra * J * ii
      if (B) {
        B.vx -= nx * J * jm
        B.vz -= nz * J * jm
        B.w -= rb * J * ji
      }
    }
    const tx = -nz,
      tz = nx,
      ta = rz * tx - rx * tz,
      tb = B ? sz * tx - sx * tz : 0
    if (B) {
      ax = B.vx + B.w * sz
      az = B.vz - B.w * sx
    }
    wx = A.vx + A.w * rz - ax
    wz = A.vz - A.w * rx - az
    const w = wx * tx + wz * tz
    if (J) {
      const F = clamp(-w / (im + ta * ta * ii + jm + tb * tb * ji), -mu * J, mu * J)
      A.vx += tx * F * im
      A.vz += tz * F * im
      A.w += ta * F * ii
      if (B) {
        B.vx -= tx * F * jm
        B.vz -= tz * F * jm
        B.w -= tb * F * ji
      }
    }
    this.J = J
    const sl = Math.abs(w),
      me = this.me
    if (A === me || B === me) {
      if (J) this.fed = true
      if (me.drv && J) this.jolt(A === me ? nx : -nx, A === me ? nz : -nz, J / me.m)
    }
    const d = J * im
    if (d > A.hard) A.hard = d
    if (B && J * jm > B.hard) B.hard = J * jm
    if (v > 0.3 || (v > -0.2 && sl > 0.5))
      this.say(A.o, B ? B.o : other, A.y + 0.55, Math.max(0, v), sl, J, h, i, what, mat)
    return v
  }
  // bins, signs, bicycles: they fly, and cost the car what their mass takes
  light(A, i, h) {
    const s = this.solids,
      D = s.D,
      k = s.ref[i]?.k,
      m = THING[k] || 15,
      rx = px - A.x,
      rz = pz - A.z,
      ax = A.vx + A.w * rz,
      az = A.vz - A.w * rx,
      v = -(ax * nx + az * nz)
    if (v < 0.25) return
    const J = (1.2 * v) / (1 / A.m + 1 / m),
      ra = rz * nx - rx * nz,
      sl = Math.abs(ax * -nz + az * nx)
    A.vx += (nx * J) / A.m
    A.vz += (nz * J) / A.m
    A.w += (ra * J) / A.i
    if (A === this.me) {
      this.fed = true
      if (v > 2) this.jolt(nx, nz, (J / A.m) * 2 + 0.6)
    }
    const X = -nx * (J / m) + (ax + nx * v) * 0.35,
      Z = -nz * (J / m) + (az + nz * v) * 0.35
    this.say(A.o, null, A.y + 0.5, v, sl, J, h, i, 'light', k === 'terrace' || !k ? 'wood' : 'metal')
    if (this.wreck?.loose)
      this.wreck.loose(i, X, 0.8 + Math.min(4.5, v * (0.16 + (i % 7) * 0.02)), Z, (((i * 37) % 9) - 4) * 0.12 * v)
    else if (s.ref[i]) {
      const l = Math.hypot(X, Z) || 1
      s.lay(i, X / l, Z / l)
    }
    D[i * N + 7] = D[i * N + 8] = -1e4
  }

  // somebody was touched (falls.js): the car feels it a little
  person(b, c, x, z, v, J, dt, X, Z) {
    nx = -x
    nz = -z
    px = X
    pz = Z
    pen = 0
    const k = J / b.m / (Math.hypot(b.vx, b.vz) || 1)
    if (b === this.me && b.drv) {
      this.S.v *= 1 - Math.min(0.2, k)
      this.jolt(nx, nz, 0.7)
    } else if (b.on) {
      b.vx *= 1 - k
      b.vz *= 1 - k
    }
    this.say(b.o, null, b.y + 0.9, v, 0, J, dt, -1, 'person', 'soft')
  }

  // ---------------------------------------------------------------- the player's car
  // The driver steps controls, suspension and tyre forces together at <= 1/120 s.
  // Subdivide again for fast contacts. Re-project velocity after every impact.
  drive(dt, chassis, input) {
    const S = this.S,
      c = S.car,
      b = this.me
    if (!b.drv || Math.abs(c.x - b.x) + Math.abs(c.z - b.z) > 4) {
      b.lat = b.sp = 0
      if (b.on) this.sleep(b)
    }
    b.drv = true
    b.x = c.x
    b.y = c.y
    b.z = c.z
    b.a = c.a
    this.turn(b)
    this.byCar = this.fed = false
    const distance = (Math.abs(S.v) + Math.abs(b.lat)) * dt
    const sub = clamp(Math.ceil(distance / FREE), 1, 9),
      h = dt / sub
    this.gather(b, distance + 4 * dt + 0.4)
    for (let i = 0; i < sub; i++) {
      chassis.forces(S, b, input, h)
      b.w = b.sp
      b.a += b.w * h
      this.turn(b)
      b.vx = -b.s * S.v + b.c * b.lat
      b.vz = -b.c * S.v - b.s * b.lat
      b.x += b.vx * h
      b.z += b.vz * h
      this.touch(b, h) // loose objects can also transfer impulse without blocking the car
      if (this.fed) {
        this.split()
        this.fed = false
      }
    }
    if (this.ledge(b, h) && this.fed) {
      this.split()
      this.fed = false
    }
    c.x = b.x
    c.z = b.z
    c.a = b.a
  }
  land(speed, dt) {
    const S = this.S,
      c = S.car
    px = c.x
    pz = c.z
    nx = nz = 0
    this.say(c, null, c.y, speed, Math.abs(S.v), speed * this.me.m, dt, -1, 'ground', 'stone')
    S.shake = Math.max(S.shake || 0, Math.min(0.5, speed * 0.05))
  }
  // the ground under the middle of the car rose by more than a kerb: it was let through between the corners of ledge()
  step1(g, x, z) {
    const c = this.S.car
    return g - Math.max(this.g0 ?? g, c.y) > 0.42 + 0.8 * Math.hypot(c.x - x, c.z - z) && !(this.road(c.x, c.z) > 0.3)
  }
  // Held from both sides, or on ground it climbs neither forwards nor backwards: after a real try both ways it is pulled out to the street.
  // Braking, turning round in three moves and waiting behind somebody do not count. th: throttle, 0 with the handbrake on.
  pocket(dt, th) {
    const S = this.S,
      c = S.car,
      k = (this.pk ||= { x: 0, z: 0, f: 0, b: 0, h: 0, up: true, X: 0, Z: 0, F: 0, B: 0, px: 1e6, pz: 0 }),
      on = Math.abs(th) > 0.5 && !this.byCar
    if (this.byCar || Math.hypot(c.x - k.x, c.z - k.z) > 3.2) {
      k.x = c.x
      k.z = c.z
      k.f = k.b = k.h = 0
    }
    if (this.byCar || Math.hypot(c.x - k.X, c.z - k.Z) > 1.2) {
      k.X = c.x
      k.Z = c.z
      k.F = k.B = 0
    }
    if (!on) {
      k.h = 0
      return
    }
    if (th > 0) k.F += dt
    else k.B += dt
    k.h = Math.abs(S.v) < 0.4 && k.up === th > 0 ? k.h + dt : 0
    k.up = th > 0
    if (k.h > 0.4) {
      if (th > 0) k.f += dt
      else k.b += dt
    }
    if ((k.f < 0.8 || k.b < 0.8) && (k.F < 2 || k.B < 2 || k.F + k.B < 7)) return
    const q = this.solids.park(this.T, c.x, c.z, c.y, Math.hypot(c.x - k.px, c.z - k.pz) < 25 ? 30 : 5)
    k.x = k.X = 0
    if (!q) return
    const b = this.me
    Object.assign(c, q, { p: 0, r: 0 })
    b.x = k.px = c.x
    b.y = c.y
    b.z = k.pz = c.z
    b.a = c.a
    this.turn(b)
    this.g0 = undefined
    S.v = S.steer = S.cvy = b.vx = b.vz = b.w = b.lat = b.sp = 0
    this.toast('Back on the street', 'Your car was stuck, so somebody pulled it out.', 3600)
  }
  // The edge of a deck, a quay or a bank that is too high for the wheels, met with the leading end of the car: a wall.
  ledge(b, h) {
    const d = b.vx * -b.s + b.vz * -b.c
    if (d < 0.2 && d > -0.2) return false
    const e = d > 0 ? -1 : 1
    let hit = false
    for (let k = -1; k < 2; k += 2) {
      const u = k * (b.hw - 0.1),
        x = b.x + b.s * b.hl * e + b.c * u,
        z = b.z + b.c * b.hl * e - b.s * u,
        g = this.solid(x, z, b.y)
      if (g < b.y + 0.42 || g - this.solid(x - b.s * 0.6 * e, z - b.c * 0.6 * e, b.y) < 0.42 || this.road(x, z) > 0.3)
        continue
      const X = this.solid(x + 0.35, z, b.y) - this.solid(x - 0.35, z, b.y),
        Z = this.solid(x, z + 0.35, b.y) - this.solid(x, z - 0.35, b.y),
        l = Math.hypot(X, Z)
      if (l < 0.2) {
        nx = -b.s * e
        nz = -b.c * e
      } else {
        nx = -X / l
        nz = -Z / l
      }
      if (nx * b.vx + nz * b.vz > 0) continue
      px = x
      pz = z
      pen = 0.12
      this.solve(b, null, 0, 0, 'wall', 'stone', -1, 0.4, h)
      hit = true
    }
    return hit
  }
  // the player takes another car (main.js use): nothing of an accident goes with him
  swap(o) {
    const b = o.bd,
      me = this.me
    me.hard = me.lat = me.sp = me.held = 0
    me.drv = false
    if (me.on) this.sleep(me)
    if (b) {
      if (b.on) this.sleep(b)
      const i = this.moved.indexOf(b)
      if (i >= 0) this.moved.splice(i, 1)
    }
  } // its dents stay on it: vehicles3d.js borrow has moved them already
  // the end of the map: it stands, nothing is hit
  edge(x, z) {
    const { S, W, me } = this,
      c = S.car,
      t = performance.now(),
      d = S.v < 0 ? 30 : -30,
      out = W.outer && !W.outer.built(x + Math.sin(c.a) * d, z + Math.cos(c.a) * d)
    c.x = me.x = x
    c.z = me.z = z
    S.v = me.lat = me.sp = me.vx = me.vz = 0
    if (out && !(t - this.told < 9000)) {
      this.told = t
      this.toast('The map ends here', 'Nothing is built beyond this place. Turn round to go on.', 4200)
    }
  }
  // ground too steep or the inside of a house: back to where it was
  stop(x, z, dt) {
    const S = this.S,
      c = S.car,
      b = this.me,
      v = Math.hypot(b.vx, b.vz)
    if (v > 0.6) {
      nx = -b.vx / v
      nz = -b.vz / v
      px = c.x - nx * b.hl
      pz = c.z - nz * b.hl
      this.say(c, null, c.y + 0.5, v, 0, v * b.m, dt, -1, 'wall', 'stone')
      this.jolt(nx, nz, v)
    }
    c.x = b.x = x
    c.z = b.z = z
    S.v *= -0.12
    b.lat = b.sp = 0
  }
  // Off a quay: it falls, floats for a moment, sinks nose first, and the driver finds himself on the nearest quay. g, w: ground and water under the car.
  sink(dt, g, w) {
    const S = this.S,
      c = S.car,
      b = this.me
    let s = this.wet
    if (s && Math.abs(c.x - s.x) + Math.abs(c.z - s.z) > 6) s = this.wet = null
    if (!s) {
      if (w < -90 || w <= g + 0.7) return false
      s = this.wet = { t: 0, st: 0, x: c.x, z: c.z, vx: b.vx, vz: b.vz, vy: Math.min(0, S.cvy || 0), w: b.w }
      const v = Math.hypot(s.vx, s.vz)
      if (v < 2.5) {
        const k = v > 0.3 ? 2.5 / v : 0,
          d = S.v < 0 ? -2.5 : 2.5
        s.vx = k ? s.vx * k : -b.s * d
        s.vz = k ? s.vz * k : -b.c * d
      }
    } else {
      c.x = s.x
      c.z = s.z
      c.a = b.a
    }
    s.t += dt
    const x = c.x + s.vx * dt,
      z = c.z + s.vz * dt
    if (this.W.ground(x, z, c.y) > c.y + 0.9 || this.W.inside(x, z, c.y + 0.5)) {
      s.vx *= -0.2
      s.vz *= -0.2
    } else {
      c.x = x
      c.z = z
    }
    c.a += s.w * dt
    const line = w > -90 ? (s.line = w - 0.5) : s.line
    if (s.st === 0) {
      s.vy -= G * dt
      c.p = Math.max(-0.55, c.p - dt * 0.5)
      if (c.y + s.vy * dt <= line) {
        px = c.x
        pz = c.z
        nx = nz = 0
        const v = Math.max(1.5, -s.vy)
        this.say(c, null, line + 0.5, v, Math.hypot(s.vx, s.vz), v * b.m, dt, -1, 'water', 'soft')
        S.shake = Math.min(0.4, 0.12 + v * 0.04)
        S.cam = 1
        s.st = 1
        s.t = 0
        s.vy *= 0.45
      }
    } else {
      const k = Math.exp(-dt * 1.7),
        on = s.t < 1.7
      s.vx *= k
      s.vz *= k
      s.w *= k
      if (this.W.river(c.x, c.z)) s.vz += 1.2 * dt
      s.vy += (on ? (line - c.y) * 13 - s.vy * 3.2 : (-1.1 - s.vy) * 1.5) * dt
      c.p += ((on ? -0.1 : -0.42) - c.p) * dt * (on ? 2.5 : 1)
      c.r += (Math.sin(s.t * 2.1) * 0.05 - c.r) * dt * 3
    }
    c.y = Math.max(g, c.y + s.vy * dt)
    s.x = b.x = c.x
    s.z = b.z = c.z
    b.y = c.y
    b.a = c.a
    S.v = -(s.vx * b.s + s.vz * b.c)
    S.cvy = 0
    b.lat = b.sp = 0
    S.p.set(c.x, Math.max(c.y, line - 0.2), c.z)
    if (s.st && s.t > 3.7) this.ashore()
    return true
  }
  ashore() {
    const S = this.S,
      s = this.wet,
      p = S.p
    this.wet = null
    const q = this.solids.shore(this.people.net, s.x, s.z)
    if (S.mode === 'drive' && q) {
      p.set(q[0], q[1], q[2])
      S.mode = 'walk'
      S.cam = 0
      S.v = S.vy = S.speed = 0
      S.on = true
      S.wet = 0
      S.climb = null
      S.pitch = 0
      this.toast('Back on dry land', 'Somebody gave you a hand, and your car is on the street again.', 4200)
    }
    this.me.drv = false
    this.street(p.x, p.z, p.y)
  }
  // speed over the ground back into rolling, slide and spin
  split() {
    const S = this.S,
      b = this.me
    S.v = -(b.vx * b.s + b.vz * b.c)
    b.lat = b.vx * b.c - b.vz * b.s
    b.sp = b.w
  }
  // signed distance to the edge of the carriageway, as the ground is drawn: from the middle of the nearest street. Above 0 on it, 0 far from any.
  streets() {
    const g = (this.rg = new Map())
    for (const r of this.W.meta.roads)
      if (!r.t)
        for (let i = 0; i + 3 < r.p.length; i += 2) {
          const s = [r.p[i], r.p[i + 1], r.p[i + 2] - r.p[i], r.p[i + 3] - r.p[i + 1], 0, r.w / 2],
            R = r.w / 2 + 4
          s[4] = s[2] * s[2] + s[3] * s[3] || 1
          for (
            let u = Math.floor((Math.min(s[0], r.p[i + 2]) - R) / 16);
            u <= Math.floor((Math.max(s[0], r.p[i + 2]) + R) / 16);
            u++
          )
            for (
              let v = Math.floor((Math.min(s[1], r.p[i + 3]) - R) / 16);
              v <= Math.floor((Math.max(s[1], r.p[i + 3]) + R) / 16);
              v++
            ) {
              const k = (u + 512) * 4096 + v + 512
              g.has(k) ? g.get(k).push(s) : g.set(k, [s])
            }
        }
  }
  road(x, z) {
    const l = this.rg.get((Math.floor(x / 16) + 512) * 4096 + Math.floor(z / 16) + 512)
    if (!l) return 0
    let b = 1e9,
      w = 0
    for (let i = 0; i < l.length; i++) {
      const s = l[i],
        X = x - s[0],
        Z = z - s[1],
        t = clamp((X * s[2] + Z * s[3]) / s[4], 0, 1),
        p = X - s[2] * t,
        q = Z - s[3] * t,
        d = p * p + q * q
      if (d < b) {
        b = d
        w = s[5]
      }
    }
    return w - Math.sqrt(b)
  }
  jolt(x, z, dv) {
    const S = this.S
    if (dv < 0.5) return
    S.shake = Math.max(S.shake || 0, Math.min(0.5, dv * 0.05))
    const A = Math.min(0.3, dv * 0.03)
    if (this.jt < 1 && A < this.jA) return
    this.jA = A
    this.jx = -x
    this.jz = -z
    this.jt = 0
    const b = this.me,
      c = S.car,
      f = -(x * b.s + z * b.c),
      r = x * b.c - z * b.s
    c.p += clamp(f * dv * 0.007, -0.06, 0.06)
    c.r += clamp(r * dv * 0.007, -0.06, 0.06)
  }
  // after the camera is placed: the head goes on in the direction it was moving in, and comes back within 0.4 s
  view(cam, dt) {
    this.falls.view(cam)
    if (this.jt >= 1) return
    this.jt = Math.min(1, this.jt + dt / 0.4)
    const t = this.jt,
      a = this.jA * Math.sin(Math.PI * Math.sqrt(t)) * (1 - t * 0.5),
      y = this.S.yaw,
      f = -(this.jx * Math.sin(y) + this.jz * Math.cos(y)),
      r = this.jx * Math.cos(y) - this.jz * Math.sin(y)
    cam.position.x += this.jx * a
    cam.position.z += this.jz * a
    cam.position.y -= a * 0.12
    cam.rotation.x -= f * a * 0.22
    cam.rotation.z -= r * a * 0.22
  }

  // ---------------------------------------------------------------- everybody else, once per frame, called by actors.js before the traffic moves
  step(dt, p, veh) {
    const me = this.me
    this.tick++
    this.P = p
    this.honk -= dt
    if (this.wet && !veh) this.ashore()
    if (!veh) {
      if (me.drv) {
        me.drv = false
        this.sync(me)
        me.lat = me.sp = 0
      } else if (!me.on) this.sync(me)
    }
    this.fed = false
    for (let i = this.act.length - 1; i >= 0; i--) {
      const b = this.act[i]
      if (b) this.move(b, dt)
    }
    const v = this.S.v
    if (me.drv && Math.abs(v) > 0.7) this.falls.danger(me, Math.hypot(me.vx, me.vz) || 1, dt)
    for (const b of this.act) {
      const u = Math.hypot(b.vx, b.vz)
      if (u > 1.5) this.falls.danger(b, u, dt)
    }
    this.falls.step(dt)
    if (this.fed && me.drv) {
      this.S.car.x = me.x
      this.S.car.z = me.z
      this.S.car.a = me.a
      this.split()
      this.fed = false
    }
    for (let i = this.out.length - 1; i >= 0; i--) {
      const b = this.out[i]
      if (!b.on) this.stand(b, dt)
    }
    if (!(this.tick % 60)) for (let i = this.moved.length - 1; i >= 0; i--) this.tow(this.moved[i])
  }
  move(b, dt) {
    const W = this.W,
      S = this.S,
      sp = Math.hypot(b.vx, b.vz),
      sub = clamp(Math.ceil((sp * dt) / FREE), 1, 6),
      h = dt / sub,
      mu = (S.snow ? 0.3 : S.weather === 2 ? 0.45 : 0.58) * G
    b.age += dt
    this.gather(b, sp * dt + 0.6)
    const air = b.y > W.ground(b.x, b.z, b.y) + 0.3
    for (let i = 0; i < sub; i++) {
      if (!air && !b.wet) this.drag(b, mu * h)
      b.x += b.vx * h
      b.z += b.vz * h
      b.a += b.w * h
      this.turn(b)
      this.touch(b, h)
    }
    if (W.inside(b.x, b.z, b.y + 0.5)) {
      b.x = b.sx
      b.z = b.sz
      b.a = b.sa
      b.vx = b.vz = b.w = 0
      this.turn(b)
    } else {
      b.sx = b.x
      b.sz = b.z
      b.sa = b.a
    }
    const g = this.solid(b.x, b.z, b.y),
      w = W.water(b.x, b.z)
    if (b.wet || w > g + 0.7) {
      if (!b.wet && b.y < w - 0.4) {
        b.wet = 0.001
        px = b.x
        pz = b.z
        nx = nz = 0
        this.say(b.o, null, w, Math.max(2, -b.vy), sp, 0, dt, -1, 'water', 'soft')
      }
      if (b.wet) {
        b.wet += dt
        b.vx *= Math.exp(-2 * dt)
        b.vz *= Math.exp(-2 * dt)
        b.w *= Math.exp(-dt)
        b.vy += (b.wet < 1.6 ? (w - 0.5 - b.y) * 12 - b.vy * 3 : -0.9 - b.vy) * dt
        b.y = Math.max(g, b.y + b.vy * dt)
        b.p += (-0.2 - b.p) * dt
        if (b.wet > 5) return this.gone(b)
      } else {
        b.vy -= G * dt
        b.y += b.vy * dt
      }
      this.place(b)
      return
    }
    if (b.y > g + 0.25) {
      b.vy -= G * dt
      b.y = Math.max(g, b.y + b.vy * dt)
    } else {
      if (b.vy < -3) {
        px = b.x
        pz = b.z
        nx = nz = 0
        this.say(b.o, null, b.y, -b.vy, sp, -b.vy * b.m, dt, -1, 'ground', 'stone')
      }
      b.vy = 0
      b.y += (g - b.y) * Math.min(1, dt * 14)
    }
    const f = W.ground(b.x - b.s * 1.35, b.z - b.c * 1.35, b.y),
      k = W.ground(b.x + b.s * 1.35, b.z + b.c * 1.35, b.y),
      l = W.ground(b.x - b.c * 0.8, b.z + b.s * 0.8, b.y),
      r = W.ground(b.x + b.c * 0.8, b.z - b.s * 0.8, b.y)
    b.p += (clamp(Math.atan2(f - k, 2.7), -0.4, 0.4) - b.p) * Math.min(1, dt * 9)
    b.r +=
      (clamp(Math.atan2(r - l, 1.6), -0.3, 0.3) + clamp((b.vx * b.c - b.vz * b.s) * 0.012, -0.06, 0.06) - b.r) *
      Math.min(1, dt * 8)
    if (b.kind === 1) b.o.v = sp
    this.place(b)
    b.rest = sp < 0.12 && Math.abs(b.w) < 0.06 ? b.rest + dt : 0
    if (b.rest > 0.2 || b.age > 9) this.sleep(b)
  }
  // four locked wheels, each holding against its own movement
  drag(b, dv) {
    const e = b.what === 'bus' ? 3.4 : 1.35
    for (let i = 0; i < 4; i++) {
      const f = i < 2 ? -e : e,
        r = i & 1 ? 0.75 : -0.75,
        x = b.s * f + b.c * r,
        z = b.c * f - b.s * r,
        vx = b.vx + b.w * z,
        vz = b.vz - b.w * x,
        v = Math.sqrt(vx * vx + vz * vz)
      if (v < 1e-4) continue
      const J = (Math.min(dv / 4, (v * 0.25) / (1 + ((x * x + z * z) * b.m) / b.i)) * b.m) / v
      b.vx -= (vx * J) / b.m
      b.vz -= (vz * J) / b.m
      b.w -= ((z * vx - x * vz) * J) / b.i
    }
  }
  unseen(b) {
    const P = this.P,
      d = Math.hypot(b.x - P.x, b.z - P.z)
    return d > 180 || (d > 25 && !this.crowd.cars.view?.has(b.x, b.y + 1, b.z, 4))
  }
  // A traffic car after its accident: it stands with its lights blinking, then goes back to its lane. One that is badly hit waits until nobody looks.
  stand(b, dt) {
    const c = b.o,
      bad = b.hard > 8,
      t = (b.t += dt)
    c.v = 0
    if (this.tick % 20) return
    if (b.wet) return this.gone(b)
    if (t > (bad ? 14 : 8) && this.unseen(b) && Math.hypot(b.x - this.P.x, b.z - this.P.z) > 60) {
      this.T.spawn(c, this.P)
      if (!c.hit) return
    }
    if (t > (bad ? 45 : 3.5 + b.hard * 0.7) && this.rejoin(b, t)) return
  }
  rejoin(b, t) {
    const c = b.o,
      T = this.T,
      fx = -b.s,
      fz = -b.c
    let best = null,
      bs = 9,
      bd = 0,
      bl = 0
    for (const e of T.net.e) {
      if (e.q.t || Math.abs(e.p[0][0] - b.x) > e.L + 9 || Math.abs(e.p[0][1] - b.z) > e.L + 9) continue
      const L = T.lane(e.q, c.t)
      for (let i = 1; i < e.p.length; i++) {
        const [ax, az] = e.p[i - 1],
          n = e.s[i] - e.s[i - 1] || 1,
          dx = (e.p[i][0] - ax) / n,
          dz = (e.p[i][1] - az) / n,
          u = clamp((b.x - ax) * dx + (b.z - az) * dz, 0, n),
          l = -(b.x - ax) * dz + (b.z - az) * dx - L,
          along = (b.x - ax) * dx + (b.z - az) * dz - u,
          dot = fx * dx + fz * dz
        if (dot < (t > 25 ? -1 : 0.2)) continue
        const s = Math.abs(l) + Math.abs(along) * 2 + 4 * (1 - dot)
        if (s < bs && Math.abs(T.net.y(this.W, e, e.s[i - 1] + u) - b.y) < 2) {
          bs = s
          best = e
          bd = e.s[i - 1] + u
          bl = l
        }
      }
    }
    if (!best || Math.abs(bl) > 6.5 || (t < 20 && best.cars.some((n) => n.d - bd < 10 && n.d - bd > -14))) return false
    this.free(b)
    c.e = best
    c.d = bd
    c.nx = null
    c.off = bl
    c.sw = c.stop = c.jam = c.idle = c.v = 0
    best.cars.push(c)
    return true
  }
  free(b) {
    const c = b.o
    c.hit = null
    if (b.on) this.sleep(b)
    const i = this.out.indexOf(b)
    if (i >= 0) this.out.splice(i, 1)
    b.lk = null
  }
  // a traffic car is put somewhere else (actors.js spawn): nothing of the accident goes with it
  drop(c) {
    const b = c.bd
    if (!b) return
    if (c.hit) {
      this.free(b)
      if (c.e && !c.e.cars.includes(c)) c.e.cars.push(c)
    }
    if (b.hard) {
      b.hard = 0
      this.wreck?.repair?.(c)
    }
  }
  // a parked car goes with its tile (outer/cars.js): neither the traffic nor a tram waits for it any longer
  forget(c) {
    const b = c.bd,
      i = this.moved.indexOf(b)
    if (b.on) this.sleep(b)
    b.si = -1
    if (i >= 0) this.moved.splice(i, 1)
    this.drop(c)
  }
  gone(b) {
    // at the bottom of the water
    if (b.kind === 1) {
      if (b.on) this.sleep(b)
      this.T.spawn(b.o, this.P)
      return
    }
    if (b.kind === 2) {
      b.o.hide = true
      this.T.dirty = true
    }
    this.sleep(b)
    if (b.kind === 0) this.street(b.x, b.z, b.y)
  }
  street(x, z, y) {
    const c = this.S.car,
      q = this.solids.park(this.T, x, z, y)
    if (q) Object.assign(c, q, { p: 0, r: 0 })
    this.wreck?.repair?.(c)
    this.me.hard = 0
  }
  // a parked car that was pushed into a lane or on the tracks stays until nobody looks, then it is towed home
  tow(b) {
    const o = b.o,
      h = b.home
    if (b.on || o.hide) return
    if (!b.lk) this.T.inLane(b)
    b.t += 1
    if (b.t < 25 || !this.unseen(b) || Math.hypot(b.x - this.P.x, b.z - this.P.z) < 60 || (!b.lk.l.length && !b.held))
      return
    b.x = h[0]
    b.y = h[1]
    b.z = h[2]
    b.a = h[3]
    b.p = h[4]
    b.r = h[5]
    this.turn(b)
    this.place(b)
    this.sleep(b)
    this.T.dirty = true
    this.moved.splice(this.moved.indexOf(b), 1)
    this.wreck?.repair?.(o)
  }

  // ---------------------------------------------------------------- what the traffic sees of it
  inWay(veh) {
    // places in lanes that are taken: the player's car when it stands, cars after an accident
    const T = this.T,
      l = this.way,
      S = this.S
    l.length = 0
    if (T.mine && (!veh || Math.abs(S.v) < 1)) for (const m of T.inLane(T.mine)) l.push(m)
    if (T.left) for (const c of T.left) if (!c.hide) for (const m of T.inLane(c)) l.push(m) // left there by the player, who drives another one now
    for (const a of this.sets)
      for (const b of a) {
        if (b.o.hide) continue
        const k = b.on && b.lk && (this.tick + b.si) % 12 ? b.lk.l : T.inLane(b)
        for (const m of k) l.push(m)
      }
    return l.length ? l : null
  }
  // the nearest wreck or tram straight in front of a traffic car, as a distance like the others in actors.js; wait = its side
  ahead(c, near) {
    let g = 1e9
    this.side = 0
    this.half = 0
    const s = Math.sin(c.a),
      k = Math.cos(c.a),
      x = c.mx ?? c.x,
      z = c.mz ?? c.z,
      hw = (c.kt?.W || 1.8) / 2,
      hl = (c.kt?.L || 4.4) / 2,
      S = this.S
    if (near && c.v > 4.5 && this.honk < 0 && (S.mode === 'walk' || (S.mode === 'drive' && Math.abs(S.v) < 2))) {
      const X = this.P.x - x,
        Z = this.P.z - z,
        f = -(X * s + Z * k) - hl
      if (f > 0 && f < c.v * 1.4 + 2 && Math.abs(X * k - Z * s) < 1.5 && Math.abs(this.P.y - c.y) < 3)
        this.horn(x - s * 2, c.y + 0.7, z - k * 2, c.bus)
    }
    for (const a of this.sets)
      for (const b of a) {
        const X = b.x - x,
          Z = b.z - z
        if (X > 24 || X < -24 || Z > 24 || Z < -24 || Math.abs(b.y - c.y) > 3 || b.o === c) continue
        const C = Math.abs(b.c * k + b.s * s),
          D = Math.abs(b.s * k - b.c * s),
          f = -(X * s + Z * k) - hl - C * b.hl - D * b.hw,
          l = X * k - Z * s,
          w = hw + C * b.hw + D * b.hl
        if (f < -1 || f > 10 || Math.abs(l) > w + 0.1) continue
        if (f < g) {
          g = f
          this.side = l + (c.off || 0)
          this.half = w + 0.3
        }
      }
    for (const t of this.T.trams)
      if (t.trail && Math.abs(t.hx - x) < 60 && Math.abs(t.hz - z) < 60)
        for (const q of t.m) {
          const X = q.position.x - x,
            Z = q.position.z - z
          if (X > 20 || X < -20 || Z > 20 || Z < -20 || Math.abs(q.position.y - c.y) > 3) continue
          const a = q.rotation.y,
            C = Math.abs(Math.cos(a - c.a)),
            D = Math.abs(Math.sin(a - c.a)),
            f = -(X * s + Z * k) - hl - C * 3.8 - D * 1.33,
            l = X * k - Z * s
          if (f < -1 || f > 10 || f > g) continue
          let w = hw + C * 1.33 + D * 3.8 + 0.1
          if (q === t.m[0] && D > 0.5 && f > 0.5) {
            const o = -(t.hdx * k - t.hdz * s) * t.v * 1.8
            if (l * o < 0) w += Math.abs(o)
          }
          /* one that comes from the side has right of way */ if (Math.abs(l) < w) {
            g = f
            this.half = 0
          }
        }
    return g + 5.5
  }
  // two tones, as most cars have them
  horn(x, y, z, low) {
    this.honk = 2.5
    const q = this.sound,
      X = q?.x
    if (X?.state !== 'running' || !q.pan) return
    const t = X.currentTime,
      g = X.createGain(),
      f = X.createBiquadFilter(),
      n = q.pan([x, y, z], 9, 0.8),
      l = 0.35 + (this.tick % 5) * 0.07
    f.type = 'lowpass'
    f.frequency.value = 2300
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.16, t + 0.025)
    g.gain.setValueAtTime(0.16, t + l)
    g.gain.linearRampToValueAtTime(0, t + l + 0.07)
    f.connect(g).connect(n).connect(q.out)
    for (const h of low ? [311, 370] : [415, 523]) {
      const o = X.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = h
      o.connect(f)
      o.start(t)
      o.stop(t + l + 0.1)
      if (h > 360)
        o.onended = () => {
          g.disconnect()
          n.disconnect()
        }
    }
  }
  // how fast a tram may go with what stands on its track. It rings and waits; after a while it creeps on and shoves it aside, and what nobody sees is towed away.
  track(t, dt, hx, hz, dx, dz) {
    let v = 99
    if (t.halt > 0) {
      t.halt -= dt
      v = 0
    }
    for (const a of this.sets) for (const b of a) if (!b.o.hide) v = Math.min(v, this.block(t, b, dt, hx, hz, dx, dz))
    if (this.T.mine && !this.me.drv) v = Math.min(v, this.block(t, this.me, dt, hx, hz, dx, dz))
    let q = 99
    for (const c of this.T.cars) {
      if (!c.e || c.hit) continue
      const X = (c.mx ?? c.x) - hx,
        Z = (c.mz ?? c.z) - hz
      if (X > 40 || X < -40 || Z > 40 || Z < -40) continue
      const s = Math.sin(c.a),
        k = Math.cos(c.a),
        C = Math.abs(s * dx + k * dz),
        D = Math.sqrt(Math.max(0, 1 - C * C)),
        hw = (c.kt?.W || 1.8) / 2,
        hl = (c.kt?.L || 4.4) / 2,
        f = X * dx + Z * dz - C * hl - D * hw
      if (
        f > -1 &&
        f < 34 &&
        Math.abs(X * dz - Z * dx) < 1.35 + C * hw + D * hl &&
        Math.abs(c.y - t.m[0].position.y) < 3
      )
        q = Math.min(q, Math.sqrt(3.6 * Math.max(0, f - 1.5) + c.v * c.v * C))
    }
    t.hdx = dx
    t.hdz = dz
    t.queue = q < 1 && t.v < 0.5 ? (t.queue || 0) + dt : q > 5 ? 0 : t.queue || 0
    if (t.queue < 14) v = Math.min(v, q) // behind the cars in its lane, and for one that stands across the rails, but not for ever
    if (v < 3 && !t.rung) {
      t.bell = t.rung = true
    } else if (v > 20) t.rung = false
    return v
  }
  block(t, b, dt, hx, hz, dx, dz) {
    const X = b.x - hx,
      Z = b.z - hz
    if (X > 60 || X < -60 || Z > 60 || Z < -60 || Math.abs(b.y - t.m[0].position.y) > 3) return 99
    const C = Math.abs(b.s * dx + b.c * dz),
      D = Math.sqrt(Math.max(0, 1 - C * C)),
      f = X * dx + Z * dz - C * b.hl - D * b.hw,
      s = X * dz - Z * dx
    if (f < -4 || f > 42 || Math.abs(s) - C * b.hw - D * b.hl > 1.45) return 99
    if (f < 0.6 && t.v > 0.4 && !b.on && !b.drv) this.wake(b)
    if (t.v < 1) b.held = (b.held || 0) + dt
    if (b.held > 20 && Math.hypot(b.x - this.P.x, b.z - this.P.z) > 25 && this.unseen(b)) {
      b.held = 0
      if (b.kind === 0) this.street(b.x, b.z, b.y)
      else if (b.kind === 1) this.T.spawn(b.o, this.P)
      else {
        b.t = 99
        b.held = 99
        this.tow(b)
      }
    }
    if (b.held > 14 && f < 4 && this.wake(b)) {
      const g = (b.held % 24 < 14 ? 1 : -1) * (s < 0 ? -1 : 1) * 1.1
      b.vx = dz * g
      b.vz = -dx * g
      b.rest = b.age = 0
      return 0.7
    }
    return Math.sqrt(3.6 * Math.max(0, f - 2))
  }
}
