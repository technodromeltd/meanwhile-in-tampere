import * as THREE from 'three'
import { Geo, mesh, COL } from './parkkit.js'
// What makes the park alive: queues that move up when somebody is served or a ride lets people in, families on a stroll, and a seller with balloons.
// Everybody here is one of the standing people of people3d.js whose place this file moves; the steps follow the way walked, so no foot slides.
const { sin, cos, hypot, min, max, abs, floor, atan2, PI } = Math,
  frac = (v) => v - floor(v)
class Way {
  constructor(P) {
    this.P = P
    this.S = [0]
    for (let i = 0; i < P.length; i++) {
      const a = P[i],
        b = P[(i + 1) % P.length]
      this.S.push(this.S[i] + hypot(b[0] - a[0], b[1] - a[1]))
    }
    this.L = this.S[P.length]
  }
  // a closed way; the corners are cut a little so that nobody turns on the spot
  raw(d, o) {
    d = ((d % this.L) + this.L) % this.L
    let i = 0
    while (this.S[i + 1] < d) i++
    const a = this.P[i],
      b = this.P[(i + 1) % this.P.length],
      t = (d - this.S[i]) / (this.S[i + 1] - this.S[i] || 1)
    o[0] = a[0] + (b[0] - a[0]) * t
    o[1] = a[1] + (b[1] - a[1]) * t
    return o
  }
  at(d, o) {
    const A = this.raw(d - 0.7, (this.a_ ||= [])),
      B = this.raw(d + 0.7, (this.b_ ||= [])),
      M = this.raw(d, (this.m_ ||= []))
    o.x = (A[0] + B[0] + 2 * M[0]) / 4
    o.z = (A[1] + B[1] + 2 * M[1]) / 4
    const l = hypot(B[0] - A[0], B[1] - A[1]) || 1
    o.dx = (B[0] - A[0]) / l
    o.dz = (B[1] - A[1]) / l
    return o
  }
}
const STAND = ['wait', 'text', 'idle2', 'chat', 'pocket', 'fold', 'hip', 'idle2']
export class Life {
  constructor(f) {
    this.f = f
    this.W = f.W
    this.o = {}
    this.lines = []
    this.fam = []
    this.all = []
    this.h = f.h
  }
  // P: the way, the queue ends at P[head]; every: seconds between two who are served, or ride: a function that says it lets people in, take: how many
  line(P, head, n, o) {
    const w = new Way(P),
      L = { w, d0: w.S[head], gap: 0.82, q: [], t: 2 + n, ...o }
    for (let k = 0; k < n; k++) {
      const c = this.one({ child: o.kids && k % 3 === 1 })
      c.st = STAND[(k * 5 + n) % 8]
      L.q.push({ c, d: L.d0 - k * L.gap, off: ((k * 37) % 10) / 45 - 0.1, go: false })
    }
    this.lines.push(L)
    return L
  }
  family(P, d, dir, M) {
    const w = new Way(P),
      G = { w, d, dir, M: M.map(([u, v, child, balloon]) => ({ u, v, c: this.one({ child }), balloon })) }
    this.fam.push(G)
    return G
  }
  one(o) {
    const c = {
      x: 0,
      y: 0,
      z: 1e6,
      a: 0,
      clip: 'idle2',
      ph0: 0.05 + (this.all.length % 7) * 0.05,
      still: true,
      terr: true,
      wd: this.all.length * 0.37,
      ...o
    }
    this.all.push(c)
    return c
  }
  build() {
    const G = new Geo(),
      n = 16
    {
      const P = [
        [0.012, -0.2],
        [0.035, -0.18],
        [0.02, -0.165],
        [0.09, -0.09],
        [0.145, 0.02],
        [0.155, 0.09],
        [0.13, 0.17],
        [0.07, 0.225],
        [0, 0.24]
      ]
      G.lathe(P, 14, 0, 0, 0, [1, 1, 1])
    }
    this.bal = mesh(this.f.P, G.build(), n + 3, null, { far: 200 })
    const g = new Geo()
    g.rod([0, 0, 0], [0, 1, 0], 0.0035, 3, [0.6, 0.6, 0.6])
    this.str = mesh(this.f.P, g.build(), n + 3, null, { far: 200, shadow: false })
    const C = [
      COL.red,
      COL.yellow,
      [0.03, 0.2, 0.75],
      [0.05, 0.42, 0.12],
      COL.pink,
      [0.8, 0.8, 0.78],
      [0.35, 0.06, 0.5],
      [0.85, 0.25, 0.02]
    ]
    for (let i = 0; i < n + 3; i++) this.bal.instanceColor.setXYZ(i, ...C[(i * 3) % 8])
    this.nb = n
    for (const m of [this.bal, this.str]) {
      m.frustumCulled = false
      this.f.scene.add(m)
    }
    // where the ways would go through a wall or a fence nobody walks
    const S = this.W.solid,
      clear = (w) => {
        let bad = 0
        for (let d = 0; d < w.L; d += 0.5) {
          this.w0(w, d)
          const { x, z } = this.o,
            y = this.h(x, z)
          if (this.W.inside(x, z, y + 1) || (S?.free && !S.free(x, z, y, 0.2))) bad++
        }
        return bad
      }
    this.bad = [...this.lines, ...this.fam].map((l) => clear(l.w))
    this.fam = this.fam.filter((l, i) => this.bad[this.lines.length + i] < 5)
  }
  w0(w, d) {
    return w.at(d, this.o)
  }
  walk(c, d, v, K) {
    const k = this.pick(c, v, K)
    c.clip = k[0]
    if (k[1]) {
      const st = k[1].speed * k[1].dur * (c.s || 1)
      c.ph0 = (frac(d / st + c.wd - this.f.S.time / k[1].dur) / 7) * 0.999 + 0.0002
    }
  }
  pick(c, v, K) {
    if (c.ck && c.cv === v && c.cs === c.s) return c.ck
    const T = K && c.av ? K[c.av.g] : null
    let b = 'walk2',
      bd = 9
    if (T)
      for (const n of ['stroll', 'walk2', 'walk', 'fast'])
        if (T[n]?.speed) {
          const d = abs(T[n].speed * (c.s || 1) - v)
          if (d < bd) {
            bd = d
            b = n
          }
        }
    const r = [b, T?.[b]]
    if (T) {
      c.ck = r
      c.cv = v
      c.cs = c.s
    }
    return r
  }
  update(dt, e, shut) {
    const F = this.f.folk?.()
    if (!F?.still) return
    if (this.gl !== F.still) {
      this.gl = F.still
      F.still.push(...this.all)
    }
    const K = F.clip,
      o = this.o
    dt = min(dt, 0.1)
    const S = this.f.S
    this.gone = shut || S.hour < 10 || S.hour >= 22.5 || S.weather === 2
    if (shut) {
      this.bal.visible = this.str.visible = false
      return
    }
    for (const L of this.lines) {
      this.w0(L.w, L.d0)
      const D = hypot(o.x - e.x, o.z - e.z)
      if (D > 170) {
        for (const p of L.q) p.c.z = 1e6
        continue
      }
      const w = L.w,
        V = 1.05
      // served: one after the other, or a group when the ride lets people in
      L.t -= dt
      if (L.ride) {
        const r = L.ride()
        if (r && !L.was) L.left = L.take || 4
        L.was = r
      }
      if (L.t < 0) {
        const h = L.q[0]
        if (L.ride) {
          L.t = 1.1
          if (L.left > 0 && h && h.d >= L.d0 - 0.05) {
            L.left--
            h.go = true
            L.q.push(L.q.shift())
          }
        } else {
          L.t = L.every * (0.7 + 0.6 * frac(L.t * 91.7 + L.d0))
          if (h && h.d >= L.d0 - 0.05) {
            h.go = true
            L.q.push(L.q.shift())
          }
        }
      }
      let k = 0
      for (const p of L.q) {
        let to = L.d0 - k * L.gap
        if (p.go) {
          to = L.d0 + w.L - k * L.gap
          if (p.d >= w.L) {
            p.d -= w.L
            p.go = false
            to -= w.L
          }
        }
        k++
        const s = to - p.d,
          mv = s > (p.mv ? 0.02 : 0.45)
        p.mv = mv
        if (mv) p.d += min(s, V * dt)
        w.at(p.d, o)
        const c = p.c,
          wide = p.off * (p.go ? 2 : 1)
        c.x = o.x - o.dz * wide
        c.z = o.z + o.dx * wide
        const a = atan2(-o.dx, -o.dz) + (mv ? 0 : ((c.wd % 1) - 0.5) * 0.7),
          q = a - c.a
        c.a += (q - Math.round(q / (2 * PI)) * 2 * PI) * min(1, dt * 6)
        if (mv || !c.yy || c.yy !== c.x) {
          c.y = this.h(c.x, c.z)
          c.yy = c.x
        }
        if (mv) this.walk(c, p.d, V, K)
        else c.clip = c.st
      }
    }
    // steam over the pans and the coffee: puffs of the common system for smoke (wreck.js), a few at a time and only near
    const w = this.puffs?.()
    if (w?.state === 'ready' && w.puffs)
      for (const s of this.steam || []) {
        s[3] -= dt
        if (s[3] > 0) continue
        s[3] = 0.32 + 0.3 * Math.random()
        if (hypot(s[0] - e.x, s[2] - e.z) > 42) continue
        const T = w.T,
          E = T + 1.7 + Math.random()
        w.puffs.add(
          s[0] + (Math.random() - 0.5) * 0.3,
          s[1],
          s[2] + (Math.random() - 0.5) * 0.3,
          T,
          0.18 + Math.random() * 0.2,
          0.5 + Math.random() * 0.3,
          0.1 * (Math.random() - 0.5),
          E,
          0.85,
          0.86,
          0.88,
          0.2,
          0.09,
          0.42 + Math.random() * 0.25,
          s[1] - 1.2,
          3 + Math.random() * 0.99,
          E
        )
      }
    let nb = this.nb
    for (const g of this.fam) {
      const w = g.w
      w.at(g.d, o)
      const D = hypot(o.x - e.x, o.z - e.z),
        V = 1.0
      g.d += dt * V * g.dir
      if (D > 170) {
        for (const m of g.M) m.c.z = 1e6
        continue
      }
      const X = o.x,
        Z = o.z,
        dx = o.dx * g.dir,
        dz = o.dz * g.dir
      for (const m of g.M) {
        const c = m.c
        w.at(g.d + m.v * g.dir, o)
        const ax = o.dx * g.dir,
          az = o.dz * g.dir
        c.x = o.x - az * m.u
        c.z = o.z + ax * m.u
        c.a = atan2(-ax, -az)
        c.y = this.h(c.x, c.z)
        this.walk(c, abs(g.d), V, K)
        if (m.balloon && nb < this.nb + 3) {
          this.air(
            nb++,
            c.x - az * 0.16,
            c.y + (c.child ? 0.72 : 1),
            c.z + ax * 0.16,
            0.95,
            this.f.S.time + m.u,
            0.1,
            -ax * 0.22,
            -az * 0.22
          )
        }
      }
      void X
      void Z
      void dx
      void dz
    }
    const near = !this.gone && this.sell && hypot(this.sell[0] - e.x, this.sell[1] - e.z) < 190
    this.bal.visible = this.str.visible = near
    if (near) {
      const [x, z] = this.sell,
        y = (this.sy ??= this.h(x, z))
      for (let i = 0; i < this.nb; i++) {
        const f = i * 2.4,
          r = 0.17 + 0.46 * Math.sqrt(i / this.nb)
        this.air(
          i,
          x,
          y + 1.15,
          z,
          1.35 + 0.55 * (1 - i / this.nb) + 0.12 * sin(i * 5),
          this.f.S.time + i * 0.7,
          0.07,
          sin(f) * r,
          cos(f) * r
        )
      }
      for (; nb < this.nb + 3; nb++) this.air(nb, 0, -900, 0, 1, 0, 0, 0, 0)
      this.bal.instanceMatrix.needsUpdate = this.str.instanceMatrix.needsUpdate = true
    }
  }
  // a balloon on its string: tied at x, y, z, l long, leaning u, v and swaying in the wind
  air(i, x, y, z, l, t, w, u, v) {
    const M = (this.M ||= new THREE.Matrix4()),
      a = u + w * sin(t * 1.7) + w * 0.6 * sin(t * 0.63),
      b = v + w * cos(t * 1.31),
      h = l
    M.set(1, a, 0, x, 0, h, 0, y, 0, b, 1, z, 0, 0, 0, 1)
    this.str.setMatrixAt(i, M)
    M.makeRotationY(i).setPosition(x + a, y + h + 0.19, z + b)
    this.bal.setMatrixAt(i, M)
  }
}
