import { GONE, CUT } from './places.js'
import { openGround } from './parkpaths.js'
// The amusement park Särkänniemi. This small part is always there: it watches for the player and fetches the rides (coaster.js, fair.js) when they can be seen well.
// The long roof over the low track of Tornado was a house in the city model: its walls and windows go, coaster.js builds the open roof.
const SHED = [
  [-952, -759.2],
  [-916, -760.6],
  [-916, -766.4],
  [-952, -765]
]
GONE.push({ name: 'shed of Tornado', footprint: [SHED], min: [-952, 0, -767], max: [-916, 0, -759] })
CUT.push({ ring: SHED })
// and so does the hall of Hype: hype.js builds the black one with the launch track inside
const HALL = [
  [-805.6, -857.3],
  [-804.6, -868.6],
  [-844.5, -871.9],
  [-845, -865.6],
  [-839, -865.1],
  [-839.4, -860.1]
]
GONE.push({ name: 'hall of Hype', footprint: [HALL], min: [-845, 0, -872], max: [-804.6, 0, -857.3] })
CUT.push({ ring: HALL })
const C = [-920, -790],
  { hypot, min, max, abs } = Math,
  pause = () => new Promise((r) => setTimeout(r, 0))
export class Park {
  // o: S, W, K, input, scene, sound, toast, props3d, trees3d, river, folk()
  constructor(o) {
    Object.assign(this, o)
    this.on = null
    this.L = []
    this.t = 0
    const W = this.W,
      b = W.bushes
    if (b)
      W.bushes = async (f) => {
        const r = await b(f)
        try {
          const { shrubs } = await import('./parkground.js')
          return shrubs(W, r)
        } catch (e) {
          console.warn('park shrubs', e.message)
          return r
        }
      }
  }
  get near() {
    const p = this.eyeAt || this.S.p
    return hypot(p.x - C[0], p.z - C[1])
  }
  async load() {
    if (this.state) return
    this.state = 'loading'
    try {
      const o = {
        S: this.S,
        W: this.W,
        K: this.K,
        scene: this.scene,
        sound: this.sound,
        toast: this.toast,
        P: this.props3d,
        river: this.river,
        folk: this.folk,
        park: this
      }
      await this.free()
      const { Coaster } = await import('./coaster.js'),
        c = (this.tornado = new Coaster(o))
      await c.build(pause)
      await this.clear(c)
      openGround(this, c)
      await this.settle(c)
      this.L.push(c)
      const { Own } = await import('./ridekit.js')
      this.own = new Own(this.props3d, this.scene)
      await pause()
      const { Fair } = await import('./fair.js'),
        f = (this.fair = new Fair(o))
      await f.build(pause)
      this.L.push(f, f.ride)
      const { Hype } = await import('./hype.js'),
        h = (this.hype = new Hype(o))
      this.open(HALL)
      await h.build(pause)
      await this.clearHype(h)
      this.L.push(h)
      this.state = 'ready'
    } catch (e) {
      this.state = 'failed'
      console.error('park', e)
    }
  }
  // old fences and masts of the city model that stand where something new is built; Z: [x, z, radius] or [x0, x1, z0, z1]
  async free() {
    const Z = [
        [-874, -849, -763, -754.5],
        [-809.4, -843.4, 7.2],
        [-813.5, -805.3, -837.4, -833.4],
        [-882.5, -789, 8.6],
        [-911.5, -793.8, 6.9],
        [-920.2, -829.7, 6.8],
        [-974.4, -904.7, 7.9],
        [-894.5, -876.5, -753, -735.4],
        [-877, -857, -806, -800.5],
        [-779.2, -860.9, 11.6],
        [-791.5, -885.2, 7.6],
        [-848, -801, -874, -851],
        [-880, -857.5, -891, -865.5]
      ],
      S = this.W.solid,
      hit = (x, z) =>
        Z.some((q) =>
          q.length === 3 ? hypot(x - q[0], z - q[1]) < q[2] : x > q[0] && x < q[1] && z > q[2] && z < q[3]
        )
    for (let i = 0; i < S.n; i++)
      if (S.K[i] < 2 && hit(S.D[i * 11], S.D[i * 11 + 1])) S.D[i * 11 + 7] = S.D[i * 11 + 8] = -1e4
    for (const m of this.W.chunks || []) {
      const g = m.geometry,
        b = g.boundingSphere
      if (!b || hypot(b.center.x + 880, b.center.z + 815) > b.radius + 155) continue
      const D = g.attributes.aD.array,
        P = g.attributes.position.array,
        I = g.index.array
      let n = 0
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i] * 3,
          c = I[i + 1] * 3,
          d = I[i + 2] * 3,
          k = D[I[i] * 4 + 2],
          x = (P[a] + P[c] + P[d]) / 3,
          z = (P[a + 2] + P[c + 2] + P[d + 2]) / 3
        if (
          (k === 9 && hit(x, z)) ||
          (hypot(x + 809.4, z + 843.4) < 4.5 && max(P[a + 1], P[c + 1], P[d + 1]) > 99.2) ||
          (max(...[a, c, d].map((q) => hypot(P[q] + 974.4, P[q + 2] + 904.7))) < 10.5 &&
            max(P[a + 1], P[c + 1], P[d + 1]) > 101.2) /* the rough roof over the carousel at the lake */
        ) {
          I[i + 1] = I[i + 2] = I[i]
          n++
        }
      }
      if (n) g.index.needsUpdate = true
      await pause()
    }
  }
  // the rough rails and posts of the city model go, and trees that would stand in the way of the train
  async clear(c) {
    for (const m of this.W.chunks || []) {
      const g = m.geometry,
        b = g.boundingSphere
      if (!b || hypot(b.center.x + 940, b.center.z + 732) > b.radius + 110) continue
      const D = g.attributes.aD.array,
        K = g.attributes.aC.array,
        P = g.attributes.position.array,
        I = g.index.array
      let hit = false
      for (let i = 0; i < I.length; i += 3) {
        const v = I[i],
          k = v * 4
        if (D[k] !== 80 || D[k + 1] !== 75) continue
        const r = K[k],
          rail = r === 190 && K[k + 1] === 60 && K[k + 2] === 44,
          post = r === 225 && K[k + 1] === 226 && K[k + 2] === 226
        if (!rail && !post) continue
        const x = P[v * 3],
          z = P[v * 3 + 2]
        if (x < -1021 || x > -858 || z < -792 || z > -668) continue
        I[i + 1] = I[i + 2] = v
        hit = true
      }
      if (hit) g.index.needsUpdate = true
      await pause()
    }
    const T = this.trees3d,
      A = T?.A
    if (!A || !T.items) return
    const E = []
    for (let i = 0; i < c.c.n; i += 2) {
      const s = i * c.c.ds
      if (c.c.under.some(([a, b]) => s > a + 1 && s < b - 1)) continue
      const p = c.c.P[i],
        u = c.c.U[i]
      E.push([p.x, p.y, p.z], [p.x - u.x * 2, p.y - u.y * 2, p.z - u.z * 2])
    }
    let n = 0
    const { FILM } = await import('./coaster.js')
    for (let j = 0; j < A.length; j += 8) {
      const x = A[j],
        z = A[j + 2]
      if (x < -1026 || x > -852 || z < -798 || z > -664) continue
      const it = T.items[T.variants[T.V[j / 8]]],
        h = T.H[j / 8],
        R = ((it.dims_m[0] + it.dims_m[2]) / 4) * A[j + 4],
        y = A[j + 1]
      if (FILM.some((e) => hypot(e[0] - x, e[1] - z) < min(7, R + 1.5))) {
        A[j + 1] -= 500
        T.P[j + 1] -= 500
        n++
        continue
      }
      for (const e of E) {
        const d = hypot(e[0] - x, e[2] - z),
          q = (e[1] - y) / h
        if (q < 1.12 && (d < 1.7 || (q > 0.22 && d < R * 0.72 * min(1, max(0.25, 1.35 - q)) + 1.1))) {
          A[j + 1] -= 500
          T.P[j + 1] -= 500
          n++
          break
        }
      }
    }
    if (n) {
      const { F } = await import('./foliage.js')
      if (F?.tTree?.value) F.tTree.value.needsUpdate = true
    }
    this.felled = n
  }
  // the hall was a house: nobody bumps into its walls any more
  open(ring) {
    const W = this.W
    let x = 0,
      z = 0
    for (const p of ring) {
      x += p[0] / ring.length
      z += p[1] / ring.length
    }
    const near = (a, b) => ring.some((p) => hypot(p[0] - a, p[1] - b) < 0.35)
    for (let k = 0; k < 3; k++) {
      const p = W.house(x, z, -1e3)
      if (!p) break
      p[0] = -1e4
    }
    for (const p of ring)
      for (const q of ring)
        for (const t of [0, 0.25, 0.5, 0.75, 1])
          for (const s of W.segs(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
            if (near(s[0], s[1]) && near(s[2], s[3])) s[4] = -1e4
  }
  // trees and shrubs stand on the ground as it is now
  async settle(c) {
    const T = this.trees3d,
      A = T?.A
    if (!A || !c.shift) return
    let n = 0
    for (let j = 0; j < A.length; j += 8) {
      const x = A[j],
        z = A[j + 2]
      if (x < -1030 || x > -850 || z < -930 || z > -655 || A[j + 1] < 0) continue
      const d = c.shift(x, z)
      if (abs(d) > 0.05) {
        A[j + 1] += d
        T.P[j + 1] += d
        n++
      }
    }
    if (n) {
      const { F } = await import('./foliage.js')
      if (F?.tTree?.value) F.tTree.value.needsUpdate = true
    }
    this.moved = n
  }
  async clearHype(h) {
    const { sl } = await import('./hype.js'),
      { OVAL } = await import('./worm.js')
    for (const m of this.W.chunks || []) {
      const g = m.geometry,
        b = g.boundingSphere
      if (!b || hypot(b.center.x + 826, b.center.z + 865) > b.radius + 62) continue
      const D = g.attributes.aD.array,
        K = g.attributes.aC.array,
        P = g.attributes.position.array,
        I = g.index.array
      let hit = false
      for (let i = 0; i < I.length; i += 3) {
        const v = I[i],
          k = v * 4
        if (D[k] !== 80 || D[k + 1] !== 75 || I[i + 1] === v) continue
        const r = K[k],
          rail = r === 190 && K[k + 1] === 60 && K[k + 2] === 44,
          post = r === 225 && K[k + 1] === 226 && K[k + 2] === 226,
          trim = r === 236 && K[k + 1] === 232 && K[k + 2] === 224 /* edge of the roof of the hall */
        if (!rail && !post && !trim) continue
        const x = P[v * 3],
          z = P[v * 3 + 2],
          [s, l] = sl(x, z)
        if (trim && !(x > -846 && x < -803 && z > -873 && z < -856 && P[v * 3 + 1] > 103)) continue
        if ((s < -41 || s > 38 || abs(l) > 14) && !(x > -881 && x < -856 && z > -892 && z < -864)) continue
        I[i + 1] = I[i + 2] = v
        hit = true
      }
      if (hit) g.index.needsUpdate = true
      await pause()
    }
    const T = this.trees3d,
      A = T?.A
    if (!A || !T.items) return
    const E = []
    for (let i = 0; i < h.c.n; i += 2) {
      const p = h.c.P[i],
        u = h.c.U[i]
      E.push([p.x, p.y, p.z], [p.x + u.x * 1.6, p.y + u.y * 1.6, p.z + u.z * 1.6])
    }
    for (const [x, z, y] of OVAL) E.push([x, y, z], [x, y + 1.3, z])
    {
      const Q = OVAL.length
      for (let i = 0; i < Q; i++) {
        const a = OVAL[i],
          b = OVAL[(i + 1) % Q]
        E.push([(a[0] + b[0]) / 2, (a[2] + b[2]) / 2 + 0.6, (a[1] + b[1]) / 2])
      }
    }
    let n = 0
    for (let j = 0; j < A.length; j += 8) {
      const x = A[j],
        z = A[j + 2]
      if (x < -882 || x > -768 || z < -905 || z > -838 || A[j + 1] < 0) continue
      const [s, l] = sl(x, z),
        it = T.items[T.variants[T.V[j / 8]]],
        H = T.H[j / 8],
        R = ((it.dims_m[0] + it.dims_m[2]) / 4) * A[j + 4],
        y = A[j + 1]
      let bad =
        (abs(s) < 20.5 && l > -6.4 && l < 9.5) ||
        hypot(x + 779.2, z + 860.9) < 11 + min(3, R * 0.5) ||
        (hypot(x + 791.5, z + 885.2) < 10 && H > 3) ||
        (hypot((x + 791.5) * 0.56 + (z + 885.2) * 0.828) < 5 + R * 0.6 && hypot(x + 791.5, z + 885.2) < 17)
      for (const e of E) {
        if (bad) break
        const d = hypot(e[0] - x, e[2] - z),
          q = (e[1] - y) / H
        bad = q < 1.1 && (d < 1.8 || (q > 0.2 && d < R * 0.75 * min(1, max(0.25, 1.35 - q)) + 1.2))
      }
      if (bad) {
        A[j + 1] -= 500
        T.P[j + 1] -= 500
        n++
      }
    }
    if (n) {
      const { F } = await import('./foliage.js')
      if (F?.tTree?.value) F.tTree.value.needsUpdate = true
    }
    this.felled2 = n
  }
  offer() {
    if (this.S.mode === 'park') return this.on?.offer() || null
    for (const r of this.L) {
      const o = r.offer?.()
      if (o) return o
    }
    return null
  }
  use(n) {
    n.r.use(n)
  }
  cycle() {
    this.on?.cycle()
  }
  drop() {
    this.on?.drop()
  }
  eye(cp, dt) {
    this.on?.eye(cp, dt)
  }
  aim(camera, dt) {
    this.on?.aim(camera, dt)
  }
  update(dt, cam) {
    if (cam) this.eyeAt = cam
    const d = this.near
    if (
      d < 620 &&
      this.props3d.state === 'ready' &&
      this.trees3d.state !== 'loading' &&
      this.W.solid?.state === 'ready' &&
      !this.state
    )
      this.load()
    if (this.S.mode === 'park' && !this.on) this.S.mode = 'walk'
    for (const r of this.L) {
      r.show?.(d)
      if (d < 700) r.update?.(dt)
    }
  }
}
void abs
