import * as THREE from 'three'
import { carGeo, carFar, CAR, boxVehicle, propMat, personGeo, personMat, seeded } from './models.js'
import { startY } from './crowdlevels.js'
import { parkedCars, stays } from './crowdparked.js'
import { Rules } from './trafficrules.js'
import { busRoute } from './buses.js'
const PAL = [
    0xe8e8e6, 0xd5d6d8, 0x8d9094, 0x4a4d52, 0x1a1b1e, 0x18191c, 0x223a5e, 0x6b1a1c, 0x2e4a3a, 0x9aa7b2, 0x5a4a3c,
    0xb8babd
  ].map((c) => new THREE.Color(c)),
  up = new THREE.Vector3(0, 1, 0)
class Net {
  // directed graph over polylines
  constructor(ed) {
    this.e = []
    this.out = new Map()
    ed.forEach((q) => {
      const p = []
      for (let i = 0; i < q.p.length; i += 2) p.push([q.p[i], q.p[i + 1]])
      if (p.length < 2) return
      if (!(q.o < 0)) this.add(q, p, q.a, q.b)
      if (!(q.o > 0)) this.add(q, p.slice().reverse(), q.b, q.a)
    })
  }
  add(q, p, a, b) {
    const s = [0]
    for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
    if (s[s.length - 1] < 0.5) return
    const e = { q, p, s, L: s[s.length - 1], a, b, id: this.e.length, cars: [] }
    this.e.push(e)
    this.out.has(a) ? this.out.get(a).push(e) : this.out.set(a, [e])
  }
  at(e, d, o) {
    let i = 0
    while (i < e.s.length - 2 && d > e.s[i + 1]) i++
    const a = e.p[i],
      b = e.p[i + 1],
      l = e.s[i + 1] - e.s[i] || 1,
      t = (d - e.s[i]) / l
    o.x = a[0] + (b[0] - a[0]) * t
    o.z = a[1] + (b[1] - a[1]) * t
    o.dx = (b[0] - a[0]) / l
    o.dz = (b[1] - a[1]) / l
    return o
  }
  // ground height at distance d, followed from the start of the edge: a street under a bridge stays under it
  y(W, e, d) {
    const o = {}
    let y = startY(this, W, e)
    for (let s = 1.5; s < d; s += 1.5) {
      this.at(e, s, o)
      y = W.ground(o.x, o.z, y)
    }
    this.at(e, d, o)
    return W.ground(o.x, o.z, y)
  }
  next(e, r, straight) {
    const c = (this.out.get(e.b) || []).filter((n) => n.b !== e.a || n.q !== e.q)
    if (!c.length) return null
    const p = e.p,
      k = p.length - 1,
      dx = p[k][0] - p[k - 1][0],
      dz = p[k][1] - p[k - 1][1],
      l = Math.hypot(dx, dz) || 1
    const sc = c.map((n) => {
      const a = n.p[0],
        b = n.p[1],
        m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return ((b[0] - a[0]) * dx + (b[1] - a[1]) * dz) / l / m
    })
    let w = sc
        .map((s) => (straight ? (s > 0.6 ? 1 : 0) : s < -0.5 ? 0.02 : 0.3 + Math.max(0, s) * 1.8))
        .map((v, i) => v * (c[i].f ?? 1)),
      t = w.reduce((a, b) => a + b, 0)
    if (t <= 0) return null
    let q = r() * t
    for (let i = 0; i < c.length; i++) if ((q -= w[i]) <= 0) return c[i]
    return c[0]
  }
}
export class Traffic {
  constructor(scene, W, cfg) {
    this.W = W
    this.scene = scene
    this.r = seeded(4242)
    this.net = new Net(W.meta.roads.filter((q) => q.p.length > 3))
    this.mat = propMat({ r: 0.22, m: 0.3 })
    this.geo = [0, 1, 2].map(carGeo)
    this.fgeo = [0, 1, 2].map(carFar)
    this.near = this.geo.map((g) => this.inst(g, 420, true))
    this.farM = this.fgeo.map((g) => this.inst(g, 3400, false))
    this.o = {}
    this.light = 0
    this.cars = []
    for (let i = 0; i < cfg.cars; i++)
      this.cars.push({
        t: this.r() < 0.45 ? 0 : this.r() < 0.8 ? 1 : 2,
        c: PAL[(this.r() * PAL.length) | 0],
        v: 0,
        x: 1e6,
        y: 0,
        z: 0,
        a: 0,
        p: 0,
        e: null,
        far: 1
      })
    this.parked = this.kerb(parkedCars(W))
      .filter(stays)
      .map(([x, z, a, k0, paint], i) => {
        const e = 1,
          y = W.ground(x, z, 1e9),
          s = Math.sin(a),
          c = Math.cos(a),
          y1 = W.ground(x - s * e, z - c * e),
          y0 = W.ground(x + s * e, z + c * e)
        return {
          t: i % 13 === 0 ? 2 : i % 2,
          c: PAL[(this.r() * PAL.length) | 0],
          x,
          y: (y0 + y1) / 2,
          z,
          a,
          p: Math.atan2(y1 - y0, 2 * e),
          hide: false,
          k0,
          paint
        }
      })
    this.tnet = new Net(W.meta.tram)
    const red = [0.52, 0.025, 0.03],
      bn = [0.022, 0.026, 0.03]
    this.tm = propMat({ r: 0.25, m: 0.2 })
    const mod = (n) => {
        const m = new THREE.Mesh(n, this.tm)
        m.castShadow = m.receiveShadow = true
        scene.add(m)
        return m
      },
      gA = boxVehicle(7.2, 2.65, 3.1, red, bn, [-1], []),
      gB = boxVehicle(7.2, 2.65, 3.1, red, bn, [1], []),
      gM = boxVehicle(7.2, 2.6, 3.1, red, bn, [], []),
      gJ = boxVehicle(1.1, 2.2, 2.8, [0.03, 0.03, 0.03], [0.03, 0.03, 0.03], [], [])
    this.trams = []
    for (let i = 0; i < (cfg.trams || 6); i++)
      this.trams.push({
        m: [gA, gM, gM, gM, gB].map(mod),
        j: [0, 1, 2, 3].map(() => mod(gJ)),
        v: 0,
        trail: null,
        wait: 0
      })
    this.dt = 0
    this.m4 = new THREE.Matrix4()
    this.q = new THREE.Quaternion()
    this.eu = new THREE.Euler(0, 0, 0, 'YXZ')
    this.one = new THREE.Vector3(1, 1, 1)
    this.vv = new THREE.Vector3()
    this.pt = 0
  }
  // side offset of traffic from the middle of a street
  lane(q, t, c, dt) {
    if (q.ln) return c ? this.flow.lane(q, c, dt) : q.ln[t === 1 ? 1 : 0]
    if (c) c.la = undefined
    return q.o ? Math.max(0, q.w / 4 - 0.5) * (t === 1 ? 1 : -1) * (q.w > 6.5 ? 1 : 0) : Math.min(q.w / 4, 1.9)
  }
  // Parked cars stay out of the way of moving traffic: one that stands in a lane goes (it was waiting at a light when the
  // photograph was taken), one that reaches into a lane moves to the kerb.
  kerb(rows) {
    const C = 24,
      g = new Map(),
      out = [],
      n = (this.kerbed = { gone: 0, moved: 0 }),
      key = (x, z) => Math.floor(x / C) * 4096 + Math.floor(z / C)
    for (const { p, q } of this.net.e)
      if (!q.t)
        for (let i = 1; i < p.length; i++) {
          const [ax, az] = p[i - 1],
            [bx, bz] = p[i],
            l = Math.hypot(bx - ax, bz - az)
          if (l < 0.1) continue
          const dx = (bx - ax) / l,
            dz = (bz - az) / l,
            s = [ax, az, dx, dz, l, q],
            seen = new Set()
          for (let d = 0; ; d = Math.min(l, d + 6)) {
            for (let u = -1; u < 2; u++)
              for (let v = -1; v < 2; v++) seen.add(key(ax + dx * d + u * 6, az + dz * d + v * 6))
            if (d >= l) break
          }
          for (const k of seen) g.has(k) ? g.get(k).push(s) : g.set(k, [s])
        }
    for (const r of rows) {
      let [x, z] = r,
        bad = x > 374 && x < 394 && z > 811 && z < 829 // a play field: cars stood there in one photograph
      const near = g.get(key(x, z)) || [],
        fx = -Math.sin(r[2]),
        fz = -Math.cos(r[2])
      let mv = false
      for (let k = 0; k < 2 && !bad; k++)
        for (const [ax, az, dx, dz, l, q] of near) {
          const t = (x - ax) * dx + (z - az) * dz
          if (t < -1 || t > l + 1) continue
          const al = Math.abs(fx * dx + fz * dz),
            half = 0.9 * al + 2.2 * Math.sqrt(Math.max(0, 1 - al * al)),
            o = -(x - ax) * dz + (z - az) * dx
          for (const L of q.o && q.w > 6.5 ? [this.lane(q, 0), this.lane(q, 1)] : [this.lane(q, 0)]) {
            const e = o - L,
              want = half + 1.05
            if (Math.abs(e) >= want) continue
            if (Math.abs(e) < half || k) {
              bad = true
              break
            }
            const m = Math.sign(e) * (want + 0.03) - e
            x -= dz * m
            z += dx * m
            mv = true
          }
          if (bad) break
        }
      if (bad || (mv && this.W.inside(x, z))) n.gone++
      else {
        if (mv) {
          n.moved++
          out.push([x, z, ...r.slice(2)])
        } else out.push(r)
      }
    }
    return out
  }
  // where the player's own car stands in the way of traffic: edge, distance along it, side offset from the lane, room needed
  inLane(m) {
    if (!m) return null
    const k = m.lk
    if (k && k.x === m.x && k.z === m.z && k.a === m.a) return k.l
    const hw = m.hw || (m.kt?.W || 1.8) / 2,
      hl = m.hl || (m.kt?.L || 4.4) / 2
    const l = [],
      fx = -Math.sin(m.a),
      fz = -Math.cos(m.a)
    m.lk = { x: m.x, z: m.z, a: m.a, l }
    for (const e of this.net.e) {
      if (e.q.t || Math.abs(e.p[0][0] - m.x) > e.L + 6 || Math.abs(e.p[0][1] - m.z) > e.L + 6) continue
      for (let i = 1; i < e.p.length; i++) {
        const [ax, az] = e.p[i - 1],
          n = e.s[i] - e.s[i - 1] || 1,
          dx = (e.p[i][0] - ax) / n,
          dz = (e.p[i][1] - az) / n,
          t = (m.x - ax) * dx + (m.z - az) * dz
        if (t < 0 || t > n) continue
        const al = Math.min(1, Math.abs(fx * dx + fz * dz)),
          si = Math.sqrt(1 - al * al),
          h = hw * al + hl * si + 0.98,
          u = -(m.x - ax) * dz + (m.z - az) * dx,
          two = e.q.o && e.q.w > 6.5
        for (const w of two ? [0, 1] : [0]) {
          const s = u - this.lane(e.q, w)
          if (Math.abs(s) < h && Math.abs(this.net.y(this.W, e, e.s[i - 1] + t) - m.y) < 3)
            l.push({ e, d: e.s[i - 1] + t, l: s, h, r: hl * al + hw * si + 0.6, t: two ? !!w : undefined })
        }
      }
    }
    return l
  }
  inst(g, n, sh) {
    const m = new THREE.InstancedMesh(g, this.mat, n)
    m.setColorAt(0, PAL[0])
    m.count = 0
    m.castShadow = sh
    m.receiveShadow = true
    m.frustumCulled = false
    this.scene.add(m)
    return m
  }
  spawn(c, p, first) {
    if (this.flow) return this.flow.put(c, p, first)
    this.crash?.drop(c)
    this.rules?.leave(c)
    c.n2 = null
    for (let k = 0; k < 30; k++) {
      const e = c.bus ? (this.routes ||= busRoute(this)).first() : this.net.e[(this.r() * this.net.e.length) | 0]
      if (e.q.t || e.L < 12) continue
      const d = this.r() * e.L
      this.net.at(e, d, this.o)
      const D = Math.hypot(this.o.x - p.x, this.o.z - p.z)
      if (D > 620 || D < (first ? 20 : 170) || e.cars.some((q) => q !== c && Math.abs(q.d - d) < 16)) continue
      c.e && c.e.cars.splice(c.e.cars.indexOf(c), 1)
      c.e = e
      c.d = d
      c.nx = null
      e.cars.push(c)
      c.v = 6
      c.y = this.net.y(this.W, e, d)
      c.init = true
      return
    }
  }
  update(dt, p, veh, time) {
    if (this.flow && this.v3) return void this.flow.run(dt, p, veh, time) // outer/drive.js: one rule book for the centre and the world around it
    const W = this.W,
      o = this.o,
      fine = 230,
      X = this.crash
    this.flow?.tick(p, dt)
    X?.step(dt, p, veh)
    this.phase = Math.floor(time / 14) % 2
    this.time = time
    this.rules ||= new Rules(this, W)
    const mine = X ? X.inWay(veh) : veh ? null : this.inLane(this.mine),
      folk = this.folk?.on && this.folk.live
    for (const c of this.cars) {
      const D0 = Math.hypot(c.x - p.x, c.z - p.z)
      if (!c.e || D0 > 700) {
        this.spawn(c, p, !c.e)
        if (!c.e) continue
      }
      if (c.hit) continue
      const e = c.e
      if (!c.nx)
        c.nx =
          (c.bus && this.routes?.next(c, e)) ||
          this.rules.next(c, e) ||
          this.net.next(e, this.r) ||
          (this.net.out.get(e.b) || [])[0] ||
          null
      let vt = e.vm
          ? this.flow.bend(c, e, e.vm * (e.q.k === 'm' ? (c.t === 1 ? 0.91 : 1.05) : 1))
          : (Math.min(e.q.v, 50) / 3.6) * 0.86,
        rem = e.L - c.d
      if (c.nx) {
        const a = e.p[e.p.length - 2],
          b = e.p[e.p.length - 1],
          n = c.nx.p[1],
          f = c.nx.p[0],
          d1 = Math.atan2(b[0] - a[0], b[1] - a[1]),
          d2 = Math.atan2(n[0] - f[0], n[1] - f[1])
        let q = Math.abs(((d2 - d1 + 9.42478) % 6.28318) - 3.14159)
        if (q > 0.35) vt = Math.min(vt, 3.4 + rem * 0.32)
      } else if (!e.ot || e.L - c.d < 1) vt = Math.min(vt, rem * 0.4)
      let gap = 1e9
      const two = e.q.two
      for (const n of e.cars)
        if (n !== c && n.d > c.d && !(two && this.flow.beside(c, n))) gap = Math.min(gap, n.d - c.d - (n.len || 0))
      if (e.zip) gap = this.flow.zip(c, e, gap)
      if (c.nx)
        for (const n of c.nx.cars)
          if (n !== c && !(two && this.flow.beside(c, n))) gap = Math.min(gap, rem + n.d - (n.len || 0))
      gap = Math.min(gap, this.rules.look(c, e, dt, p, folk, D0))
      vt = Math.min(vt, this.rules.vt)
      if (c.bus && this.routes) vt = Math.min(vt, this.routes.speed(c, dt))
      const dx = Math.sin(c.a),
        dz = Math.cos(c.a),
        big = c.bus ? 4 : 0
      let hold = false,
        side = 0,
        half = 0 // who stands in the way: the player, the car he has left in the street, people on the carriageway
      if (c.lx !== undefined) {
        const w = veh ? 2.1 : 1.6,
          px = p.x - c.lx,
          pz = p.z - c.lz,
          f = px * c.hx + pz * c.hz,
          u = pz * c.hx - px * c.hz
        if (f > (c.sw ? -4 : 0) && f < 30 && Math.abs(p.y - c.y) < 4) {
          if (f > 0 && Math.abs(u - (c.sw || 0)) < w) gap = Math.min(gap, f - big)
          if (Math.abs(u) < w) {
            hold = true
            side = u
            half = w + 0.3
          }
        }
      }
      if (mine)
        for (const m of mine) {
          if (m.t !== undefined && m.t !== (c.t === 1)) continue
          const f = m.e === e ? m.d - c.d : m.e === c.nx ? rem + m.d : -99
          if (f < -6 || f > 40) continue
          if (f > 0 && Math.abs(m.l - (c.sw || 0)) < m.h) gap = Math.min(gap, f - m.r - big)
          if (f < 24) {
            hold = true
            side = m.l
            half = m.h + 0.4
            const n = m.h + 0.12 - Math.abs(m.l)
            if (X && f > 4 && n > 0 && n < 1.3 && !c.sw) c.sw = m.l < 0 ? n : -n
          }
        }
      if (folk && D0 < 60 && !(c.idle > 6))
        for (const w of folk) {
          const px = w.x - c.x,
            pz = w.z - c.z,
            f = -(px * dx + pz * dz)
          if (f > 0 && f < 26 && Math.abs(px * dz - pz * dx) < 1.35 && Math.abs(w.y - c.y) < 3)
            gap = Math.min(gap, f + 1.5 - big)
        }
      if (X) {
        const g = X.ahead(c, D0 < fine)
        if (g < gap) {
          gap = g
          if (!hold && X.half) {
            hold = true
            side = X.side
            half = X.half
          }
        }
      }
      if (hold && gap < 14 && c.v < 0.3 && !c.sw) {
        c.stop = (c.stop || 0) + dt
        if (c.stop > 3.5) {
          const w = half + (c.kt ? Math.max(0, c.kt.W / 2 - 0.92) * 1.6 : 0) + big * 0.15
          c.sw = side < -0.5 ? side + w : side - w
        }
      } else if (!hold) {
        c.stop = 0
        c.sw = 0
      }
      c.off = (c.off || 0) + Math.max(-1.6 * dt, Math.min(1.6 * dt, (c.sw || 0) - (c.off || 0))) * (c.v > 0.2 ? 1 : 0)
      if (c.sw) vt = Math.min(vt, 3.2) // after a moment they drive round him
      c.jam = hold && c.v < 0.3 ? (c.jam || 0) + dt : 0
      if (c.jam > (c.bus ? 20 : 10)) {
        const b = (this.net.out.get(e.b) || []).find((n) => n.q === e.q && n.b === e.a && n !== e),
          d = e.L - c.d
        if (b && b.cars.every((n) => Math.abs(n.d - d) > 8)) {
          e.cars.splice(e.cars.indexOf(c), 1)
          b.cars.push(c)
          c.e = b
          c.d = d
          c.nx = null
          c.jam = c.sw = c.off = c.stop = 0
          continue
        }
        if (b || c.jam > 20) c.jam = 0
        if (!b && !c.jam) {
          this.spawn(c, p)
          continue
        }
      } // no way round: turn back, or in a one-way street go
      if (e.foul || c.nx?.foul) gap = this.ride.yield(c, e, gap)
      if (gap < 40 || gap < c.v * 2.4) vt = Math.min(vt, Math.max(0, gap - 7.5) * 0.6)
      c.v += Math.max(-8 * dt, Math.min(2.4 * dt, vt - c.v))
      if (c.v < 0.02) c.v = 0
      if (c.v === 0) {
        c.idle = (c.idle || 0) + dt
        if (c.idle > 45 && D0 > 90) {
          this.spawn(c, p)
          c.idle = 0
          if (!c.e) continue
        }
      } else c.idle = 0
      c.d += c.v * dt
      if (c.d >= e.L) {
        if (!c.nx) {
          this.spawn(c, p)
          continue
        }
        e.cars.splice(e.cars.indexOf(c), 1)
        c.d -= e.L
        c.e = c.nx
        c.e.cars.push(c)
        c.nx = null
      }
      this.net.at(c.e, Math.min(c.d, c.e.L), o)
      const lane = this.lane(c.e.q, c.t, c, dt) + (c.off || 0) + (c.e.sh ? this.ride.side(c) : 0),
        tx = o.x - o.dz * lane,
        tz = o.z + o.dx * lane,
        l0 = lane - (c.off || 0),
        k = c.init ? 1 : 1 - Math.exp(-dt * 7),
        ta = Math.atan2(-o.dx, -o.dz)
      c.lx = o.x - o.dz * l0
      c.lz = o.z + o.dx * l0
      c.hx = o.dx
      c.hz = o.dz
      const ox = c.x,
        oz = c.z
      if (c.init) {
        c.x = tx
        c.z = tz
        c.a = ta
        c.init = false
      } else {
        c.x += (tx - c.x) * k + o.dx * c.v * dt * (1 - k)
        c.z += (tz - c.z) * k + o.dz * c.v * dt * (1 - k)
        let da = ((ta - c.a + 9.42478) % 6.28318) - 3.14159
        c.a += da * (1 - Math.exp(-dt * 5))
      }
      const h = W.ground(c.x, c.z, c.y)
      c.y += (h - c.y) * Math.min(1, dt * 14)
      if (Math.abs(h - c.y) > 3) c.y = h
      if (D0 < fine) {
        const s = Math.sin(c.a) * 1.3,
          q = Math.cos(c.a) * 1.3,
          a = W.ground(c.x - s, c.z - q, c.y),
          b = W.ground(c.x + s, c.z + q, c.y),
          tp = Math.atan2(a - b, 2.6)
        c.p += (Math.max(-0.2, Math.min(0.2, tp)) - c.p) * Math.min(1, dt * 8)
      }
    }
    if (this.v3) {
      for (const t of this.trams) this.tram(t, dt, p)
      return
    } // drawn by vehicles3d.js
    const n = [0, 0, 0],
      put = (m, i, c) => {
        this.eu.set(c.p, c.a, 0)
        this.q.setFromEuler(this.eu)
        this.m4.compose(this.vv.set(c.x, c.y + 0.02, c.z), this.q, this.one)
        m.setMatrixAt(i, this.m4)
        m.setColorAt(i, c.c)
      }
    // parked cars only change when the player moves
    this.pt -= dt
    if (this.pt < 0 || this.dirty) {
      this.pt = 0.7
      this.dirty = false
      this.np = [[], [], []]
      const f = [0, 0, 0]
      for (const c of this.parked) {
        if (c.hide) continue
        const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2
        if (d < 75 * 75 && this.np[c.t].length < 200) this.np[c.t].push(c)
        else if (d < 1300 * 1300 && f[c.t] < 3300) put(this.farM[c.t], f[c.t]++, c)
      }
      this.pf = f
    }
    for (let t = 0; t < 3; t++) for (const c of this.np[t]) put(this.near[t], n[t]++, c)
    const f = this.pf.slice()
    for (const c of this.cars) {
      if (!c.e) continue
      const d = Math.hypot(c.x - p.x, c.z - p.z)
      if (d < fine && n[c.t] < 419) put(this.near[c.t], n[c.t]++, c)
      else if (f[c.t] < 3399) put(this.farM[c.t], f[c.t]++, c)
    }
    for (let t = 0; t < 3; t++) {
      this.near[t].count = n[t]
      this.farM[t].count = f[t]
      for (const m of [this.near[t], this.farM[t]]) {
        m.instanceMatrix.needsUpdate = true
        m.instanceColor.needsUpdate = true
      }
    }
    for (const t of this.trams) this.tram(t, dt, p)
  }
  tram(t, dt, p) {
    if (this.ride) return t === this.trams[0] && this.ride.step(dt, p)
    const N = this.tnet,
      o = this.o,
      W = this.W
    if (!t.trail) {
      for (let k = 0; k < 40; k++) {
        const e = N.e[(this.r() * N.e.length) | 0]
        if (e.L < 25) continue
        let path = [e],
          L = e.L
        let c = e
        while (L < 60) {
          c = N.next(c, this.r, true)
          if (!c) break
          path.push(c)
          L += c.L
        }
        if (L < 60) continue
        if (this.trams.some((u) => u !== t && u.path?.some((q) => path.includes(q) || path.some((w) => w.q === q.q))))
          continue
        t.path = path
        t.d = 40
        t.trail = true
        t.L = L
        t.v = 5
        t.ys = null
        break
      }
      if (!t.trail) return
    }
    while (t.L - t.d < 30) {
      const n = N.next(t.path[t.path.length - 1], this.r, true)
      if (!n) break
      t.path.push(n)
      t.L += n.L
    }
    while (t.d - 45 > t.path[0].L) {
      t.d -= t.path[0].L
      t.L -= t.path[0].L
      t.path.shift()
    }
    const get = (d) => {
      for (const e of t.path) {
        if (d <= e.L) return N.at(e, Math.max(0, d), o)
        d -= e.L
      }
      const e = t.path[t.path.length - 1]
      return N.at(e, e.L, o)
    }
    let vt = t.wait > 0 ? 0 : 11
    t.wait -= dt
    const h = get(t.d)
    const hx = h.x,
      hz = h.z,
      hdx = h.dx,
      hdz = h.dz
    t.hx = hx
    t.hz = hz
    const near = W.meta.tstops.find((s) => Math.hypot(s[0] - hx, s[1] - hz) < 26 && s !== t.stop)
    if (near && !(Math.hypot(hx - t.sx, hz - t.sz) < 60)) {
      const ds = (near[0] - hx) * hdx + (near[1] - hz) * hdz
      if (ds < 2 && ds > -20) {
        t.stop = near
        t.sx = hx
        t.sz = hz
        t.wait = 7
        t.bell = true
      } else if (ds > 0) vt = Math.min(vt, 2 + ds * 0.4)
    }
    for (const u of this.trams)
      if (u !== t && u.trail) {
        const f = (u.hx - hx) * hdx + (u.hz - hz) * hdz,
          l = Math.abs((u.hx - hx) * hdz - (u.hz - hz) * hdx)
        if (f > 0 && f < 75 && l < 2) vt = Math.min(vt, Math.max(0, f - 48) * 0.4)
      }
    {
      const f = (p.x - hx) * hdx + (p.z - hz) * hdz,
        l = Math.abs((p.x - hx) * hdz - (p.z - hz) * hdx)
      if (f > 0 && f < 22 && l < 1.9 && !t.riding) {
        vt = 0
        if (!t.rang) {
          t.bell = true
          t.rang = true
        }
      } else if (f < 0) t.rang = false
    }
    if (t.L - t.d < 6) {
      t.trail = null
      t.path = null
      return
    }
    if (this.crash) vt = Math.min(vt, this.crash.track(t, dt, hx, hz, hdx, hdz))
    t.v += Math.max(-2.2 * dt, Math.min(1.1 * dt, vt - t.v))
    if (t.v < 0) t.v = 0
    t.d += t.v * dt
    const pts = []
    for (let i = 0; i <= 5; i++) {
      const q = get(t.d - i * 7.55)
      pts.push([q.x, q.z])
    }
    if (!t.ys) {
      let y = startY(N, W, t.path[0]),
        n = 5
      t.ys = []
      for (let d = 0; n >= 0; d += 0.5) {
        const q = get(d)
        y = W.ground(q.x, q.z, y)
        if (d >= t.d - n * 7.55) t.ys[n--] = y
      }
    }
    pts.forEach((q, i) => {
      const g = W.ground(q[0], q[1], t.ys[i])
      t.ys[i] += (g - t.ys[i]) * Math.min(1, dt * 6 + 0.02)
      if (Math.abs(g - t.ys[i]) > 2.5) t.ys[i] = g
    })
    const vis = !this.v3?.tram3 && Math.hypot(hx - p.x, hz - p.z) < 2600
    t.m.forEach((m, i) => {
      const a = pts[i],
        b = pts[i + 1],
        ya = t.ys[i],
        yb = t.ys[i + 1]
      m.position.set((a[0] + b[0]) / 2, (ya + yb) / 2 + 0.05, (a[1] + b[1]) / 2)
      m.rotation.set(Math.atan2(ya - yb, 7.5), Math.atan2(b[0] - a[0], b[1] - a[1]), 0, 'YXZ')
      m.visible = vis
    })
    t.j.forEach((m, i) => {
      m.position.set(pts[i + 1][0], t.ys[i + 1] + 0.1, pts[i + 1][1])
      m.rotation.y = t.m[i].rotation.y
      m.visible = vis
    })
  }
}
export class People {
  constructor(scene, W, n) {
    this.W = W
    this.r = seeded(777)
    this.net = new Net(W.meta.walk)
    this.g = personGeo()
    this.n = n
    this.aw = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2)
    this.aw.setUsage(THREE.DynamicDrawUsage)
    this.g.setAttribute('aW', this.aw)
    this.m = new THREE.InstancedMesh(this.g, personMat(), n)
    this.m.frustumCulled = false
    this.m.castShadow = this.m.receiveShadow = true
    scene.add(this.m)
    const C = [0x27324a, 0x3b3b40, 0x6e2a2a, 0x8a8172, 0x2f4a3a, 0xb0a48e, 0x1c1c20, 0x4b5e78, 0xa85a34, 0xc9c4ba],
      c = new THREE.Color()
    this.p = Array.from({ length: n }, (_, i) => {
      this.m.setColorAt(i, c.set(C[(this.r() * C.length) | 0]))
      return {
        x: 1e6,
        z: 0,
        y: 0,
        a: 0,
        e: null,
        ph: this.r() * 6,
        v: 1.1 + this.r() * 0.6,
        s: 0.93 + this.r() * 0.13,
        off: this.r() - 0.5
      }
    })
    this.o = {}
    this.mt = new THREE.Matrix4()
    this.q = new THREE.Quaternion()
    this.a = new THREE.Vector3()
    this.b = new THREE.Vector3()
    // spatial index of edges near the player
    this.gr = new Map()
    for (const e of this.net.e) {
      const k = Math.floor(e.p[0][0] / 80) + ',' + Math.floor(e.p[0][1] / 80)
      this.gr.has(k) ? this.gr.get(k).push(e) : this.gr.set(k, [e])
    }
  }
  spawn(c, p, first) {
    for (let k = 0; k < 12; k++) {
      const u = Math.floor(p.x / 80) + ((this.r() * 5) | 0) - 2,
        v = Math.floor(p.z / 80) + ((this.r() * 5) | 0) - 2,
        l = this.gr.get(u + ',' + v)
      if (!l) continue
      const e = l[(this.r() * l.length) | 0],
        d = this.r() * e.L
      this.net.at(e, d, this.o)
      const D = Math.hypot(this.o.x - p.x, this.o.z - p.z)
      if (D > 190 || D < (first ? 6 : 60) || this.W.inside(this.o.x, this.o.z)) continue
      c.e = e
      c.d = d
      c.x = this.o.x
      c.z = this.o.z
      c.y = this.net.y(this.W, e, d)
      return
    }
  }
  update(dt, p, cam) {
    if (this.v3) return this.v3.walk(dt, p)
    this.m.count = this.n
    for (let i = 0; i < this.n; i++) {
      const c = this.p[i]
      const D = Math.hypot(c.x - p.x, c.z - p.z)
      if (!c.e || D > 210) this.spawn(c, p, !c.e)
      if (!c.e) {
        this.mt.makeScale(0, 0, 0)
        this.m.setMatrixAt(i, this.mt)
        continue
      }
      const far = D > 38 || window.G?.crowd?.folk?.state === 'none',
        block = D < 1.1 ? 0.15 : 1
      c.d += c.v * dt * block
      if (c.d >= c.e.L) {
        const n = this.net.next(c.e, this.r) || this.net.out.get(c.e.b)?.[0]
        c.d = 0
        if (n) c.e = n
        else {
          c.e = null
          continue
        }
      }
      this.net.at(c.e, c.d, this.o)
      const w = c.off * Math.min(1.8, c.e.q.w * 0.6),
        tx = this.o.x - this.o.dz * w,
        tz = this.o.z + this.o.dx * w,
        k = 1 - Math.exp(-dt * 4)
      c.x += (tx - c.x) * k
      c.z += (tz - c.z) * k
      const ta = Math.atan2(-this.o.dx, -this.o.dz)
      c.a += (((ta - c.a + 9.42478) % 6.28318) - 3.14159) * k
      const h = this.W.ground(c.x, c.z, c.y)
      c.y += (h - c.y) * Math.min(1, dt * 10)
      c.ph += c.v * dt * 4.1 * block
      this.mt.compose(this.a.set(c.x, c.y, c.z), this.q.setFromAxisAngle(up, c.a), this.b.setScalar(far ? c.s : 0))
      /* these plain figures are only for the distance while the real people load */ this.m.setMatrixAt(i, this.mt)
      this.aw.setXY(i, c.ph, block)
    }
    this.m.instanceMatrix.needsUpdate = true
    this.aw.needsUpdate = true
  }
}
