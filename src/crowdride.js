import * as THREE from 'three'
import { QUAL } from './quality.js'
// Cyclists and electric scooters on the cycle paths. The riders are people of people3d.js with their own movement; the bicycles
// are the parked ones of props3d.js, drawn once more. They keep to the right, slow down for corners and people and stop at red.
const LOW = QUAL.low,
  MAX = LOW ? 5 : 26,
  KIND = ['bike0', 'bike1', 'bike2', 'scooter'],
  TINT = [
    [1, 1, 1],
    [0.5, 0.58, 0.75],
    [0.8, 0.42, 0.38],
    [0.48, 0.6, 0.5],
    [0.42, 0.42, 0.45]
  ],
  TAU = Math.PI * 2,
  wrap = (a) => a - Math.round(a / TAU) * TAU,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const cycle = (e) => e.q.w === 3.4
export class Riders {
  constructor(F) {
    this.F = F
    this.l = []
    this.o = {}
    this.gr = new Map()
    this.sets = {}
    for (const e of F.P.net.e)
      if (cycle(e) && e.L > 5) {
        const k = Math.floor(e.p[0][0] / 80) + ',' + Math.floor(e.p[0][1] / 80)
        this.gr.has(k) ? this.gr.get(k).push(e) : this.gr.set(k, [e])
      }
    for (let i = 0; i < MAX; i++) this.l.push({ x: 1e6, y: 0, z: 0, a: 0, e: null, ride: true, ph: 0, mv: 1, s: 1 })
  }
  set(k) {
    // the levels of a parked bicycle as an instanced mesh of our own
    const G = window.G?.props3d,
      p = G?.pools?.[k]
    if (this.sets[k] || !p) return this.sets[k]
    const l = []
    for (const v of p.lv)
      for (const m of v.ms) {
        const q = new THREE.InstancedMesh(m.geometry, m.material, MAX)
        if (m.instanceColor) q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3)
        q.count = 0
        q.visible = q.frustumCulled = false
        q.castShadow = m.castShadow || !!m.userData.cast
        q.receiveShadow = m.receiveShadow
        q.renderOrder = m.renderOrder
        q.userData.mx = v.mx
        q.userData.a = v.a
        q.userData.b = v.b
        this.F.g.add(q)
        l.push(q)
      }
    return (this.sets[k] = l)
  }
  spawn(c, p, first) {
    const F = this.F,
      r = F.rnd,
      N = F.P.net,
      o = this.o
    c.e = null
    for (let k = 0; k < 6; k++) {
      const l = this.gr.get(
        Math.floor(p.x / 80) + ((r() * 5) | 0) - 2 + ',' + (Math.floor(p.z / 80) + ((r() * 5) | 0) - 2)
      )
      if (!l) continue
      const e = l[(r() * l.length) | 0],
        d = r() * e.L
      N.at(e, d, o)
      const D = Math.hypot(o.x - p.x, o.z - p.z)
      if (
        D > 185 ||
        D < (first ? 12 : 40) ||
        F.W.inside(o.x, o.z) ||
        (!first && D < 130 && F.cars.view.has(o.x, p.y, o.z, 3))
      )
        continue
      c.kind = KIND[!F.S.snow && r() < 0.3 ? 3 : (r() * 3) | 0]
      if (!this.set(c.kind)) return
      c.k = null
      do F.look(c, F.live)
      while (c.kid || /f02|f15|f11|fb3/.test(c.av.name))
      c.w = c.s = clamp(c.s, 0.985, 1.015) // the machines are of one size: hands and feet have to meet them
      c.k = F.clip[c.av.g][{ scooter: 'scoot', bike1: 'bike1', bike2: 'bike2' }[c.kind] || 'bike']
      c.top = (c.kind === 'scooter' ? 5 : 3.7 + r() * 1.5) * (F.S.snow ? 0.7 : 1)
      c.v = c.top
      c.tint = TINT[(r() * TINT.length) | 0]
      c.ph0 = r()
      c.e = e
      c.d = d
      c.nx = null
      c.a = Math.atan2(-o.dx, -o.dz)
      c.off = 0.75
      c.go = 0
      c.x = o.x - o.dz * 0.75
      c.z = o.z + o.dx * 0.75
      c.y = N.y(F.W, e, d)
      c.roll = 0
      return
    }
  }
  next(e, r) {
    let b = null,
      m = -9
    const p = e.p,
      k = p.length - 1,
      a = Math.atan2(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])
    for (const n of this.F.P.net.out.get(e.b) || []) {
      if (n.b === e.a && n.q === e.q) continue
      const t = Math.abs(wrap(Math.atan2(n.p[1][0] - n.p[0][0], n.p[1][1] - n.p[0][1]) - a)),
        s = (cycle(n) ? 1.6 : 0) + (n.q.w < 2 ? -1 : 0) - t + r() * 0.8
      if (t < 2.2 && s > m) {
        m = s
        b = n
      }
    }
    return b
  }
  // the way ends: he turns round and does not vanish
  back(e) {
    return this.F.P.net.out.get(e.b)?.find((n) => n.b === e.a && n.q === e.q)
  }
  step(dt, p, live, share) {
    const F = this.F,
      N = F.P.net,
      W = F.W,
      o = this.o,
      n = Math.round(MAX * Math.min(1, share) * (F.S.snow ? 0.4 : 1)),
      so = W.solid?.n ? W.solid : null
    if (!window.G?.props3d?.pools?.bike0) return
    for (let i = 0; i < MAX; i++) {
      const c = this.l[i],
        D = Math.hypot(c.x - p.x, c.z - p.z)
      if (!c.e || D > 200) {
        c.e = null
        if (i >= n) continue
        this.spawn(c, p, !this.first)
        if (!c.e) continue
      }
      c.D0 = D
      live.push(c)
      if (c.cr) {
        c.v = 0
        continue
      }
      if (!c.nx) c.nx = this.next(c.e, F.rnd) || (D < 150 && this.back(c.e)) || null
      let vt = c.top,
        want = Math.min(0.85, (c.e.q.w || 2.6) * 0.25)
      const at = (d) => {
        let e = c.e
        if (d > e.L && c.nx) {
          d -= e.L
          e = c.nx
        }
        return N.at(e, Math.min(d, e.L), o)
      }
      at(c.d + 1.2 + c.v * 0.9)
      vt = Math.min(vt, Math.max(1.6, c.top - 3.4 * Math.abs(wrap(Math.atan2(-o.dx, -o.dz) - c.a))))
      if (!c.nx) vt = Math.min(vt, (c.e.L - c.d) * 0.6 + 0.5)
      if (F.red(c, 3.2)) vt = 0
      const sa = Math.sin(c.a),
        ca = Math.cos(c.a),
        see = (x, z, y, r) => {
          if (c.still_ > 3) r = 0.35
          const dx = x - c.x,
            dz = z - c.z,
            f = -(dx * sa + dz * ca),
            s = dx * ca - dz * sa
          if (f < 0.2 || f > 9 || Math.abs(s) > r || Math.abs(y - c.y) > 2) return
          if (f < 7) want = Math.min(want, c.off + s - r - 0.1)
          vt = Math.min(vt, f < 1.2 ? 0 : 0.8 + f * 0.45)
        } // somebody in front: slower, and past him on the left
      if (D < 70) {
        for (const q of live) if (q !== c && !(q.ride && Math.cos(q.a - c.a) < 0)) see(q.x, q.z, q.y, 0.7)
        if (F.S.mode === 'walk' || F.S.mode === 'cycle') see(p.x, p.z, p.y, 0.9)
        for (const q of F.nc) {
          const x = (q.mx ?? q.x) - c.x,
            z = (q.mz ?? q.z) - c.z,
            f = -(x * sa + z * ca),
            s = x * ca - z * sa
          if (
            f > 0 &&
            f < 8 &&
            Math.abs(s) < (Math.abs(Math.cos(q.a - c.a)) > 0.75 ? 1.3 : q.v > 0.5 ? 3.2 : 1.6) &&
            Math.abs(q.y - c.y) < 3
          )
            vt = Math.min(vt, Math.max(0, f - 4))
        }
      }
      want = clamp(want, -1.1, 0.9)
      c.off += clamp(want - c.off, -1.1 * dt, 0.8 * dt)
      c.v += clamp(vt - c.v, -3.4 * dt, 1.1 * dt)
      if (c.v < 0.03) {
        c.v = 0
        if ((c.still_ = (c.still_ || 0) + dt) > 20 && D > 40 && !F.cars.view.has(c.x, c.y + 1, c.z, 2)) {
          c.e = null
          c.still_ = 0
          continue
        }
      } else if (c.v > 1.5) c.still_ = 0
      c.d += c.v * dt
      if (c.d >= c.e.L) {
        if (!c.nx) {
          c.e = null
          continue
        }
        c.d -= c.e.L
        c.e = c.nx
        c.nx = null
      }
      N.at(c.e, c.d, o)
      const tx = o.x - o.dz * c.off,
        tz = o.z + o.dx * c.off,
        k = 1 - Math.exp(-dt * 4),
        x0 = c.x,
        z0 = c.z
      c.x += (tx - c.x) * k + o.dx * c.v * dt * (1 - k)
      c.z += (tz - c.z) * k + o.dz * c.v * dt * (1 - k)
      if (D < 45 && so) so.hit(c, 0.25, c.y)
      const mx = c.x - x0,
        mz = c.z - z0,
        da =
          mx * mx + mz * mz > 1e-6 ? clamp(wrap(Math.atan2(-mx, -mz) - c.a) * 6, -1.8, 1.8) * Math.min(1, c.v / 1.5) : 0
      c.a += da * dt
      c.roll += (clamp((-da * c.v) / 9.81, -0.25, 0.25) - c.roll) * Math.min(1, dt * 5)
      if (vt > c.v - 0.35 || c.kind === 'scooter') c.ph += c.kind === 'scooter' ? dt / 4 : (c.v * dt) / 5
      c.ph -= Math.floor(c.ph)
      const h = W.ground(c.x, c.z, c.y)
      if (Math.abs(h - c.y) > 1.4) {
        c.e = null
        continue
      }
      c.y += (h - c.y) * Math.min(1, dt * 12)
    }
    this.first = true
  }
  draw() {
    const M = (this.M ||= new THREE.Matrix4()),
      B = (this.B ||= new THREE.Matrix4()),
      R = (this.R ||= new THREE.Matrix4())
    for (const k in this.sets) for (const q of this.sets[k]) q.count = 0
    const E = this.F.camera.position
    for (const c of this.l) {
      if (!c.e || !this.sets[c.kind] || c.D0 > 150) continue
      const b = c.cr ? (c.lay ||= { x: c.x, y: c.y, z: c.z, a: c.a }) : ((c.lay = null), c),
        dd = Math.hypot(b.x - E.x, b.y - E.y, b.z - E.z)
      M.makeRotationY(b.a + (c.kind === 'scooter' ? FRONT[1] : FRONT[0])).multiply(
        R.makeRotationZ(c.cr ? 1.42 : c.roll * (FRONT[c.kind === 'scooter' ? 1 : 0] ? 1 : -1)) // leans like its rider, People3D.tip()
      )
      M.setPosition(b.x, b.y + (c.cr ? 0.12 : 0), b.z)
      for (const q of this.sets[c.kind]) {
        if (dd < q.userData.a - 4 || dd > q.userData.b + 4) continue
        q.setMatrixAt(q.count, B.multiplyMatrices(M, q.userData.mx))
        if (q.instanceColor) {
          q.instanceColor.setXYZ(q.count, ...c.tint)
          q.instanceColor.needsUpdate = true
        }
        q.count++
      }
    }
    for (const k in this.sets)
      for (const q of this.sets[k]) {
        if (!q.count && (q.userData.warm = (q.userData.warm || 0) + 1) < 90) {
          q.setMatrixAt(0, B.makeTranslation(E.x, E.y - 900, E.z))
          q.count = 1
        }
        /* drawn out of sight at first: its shader is ready before a cyclist comes near */ q.visible = q.count > 0
        q.instanceMatrix.needsUpdate = true
      }
  }
}
const FRONT = [Math.PI, Math.PI] // turn of the models: bicycles, scooter
