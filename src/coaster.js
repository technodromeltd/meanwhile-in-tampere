import * as THREE from 'three'
import { Geo, mesh, COL, sm } from './parkkit.js'
import { course, step, at, ST, HANG, CARS, GAP } from './tornadocourse.js'
import { key } from './keyname.js'
import { bed } from './fairmore.js'
import { fill, dry } from './parkground.js'
// Tornado in Särkänniemi: an inverted coaster. The seats hang below the rails with the feet free; lift hill, loop, cobra roll and a way back under the square.
const { sin, cos, hypot, min, max, abs, floor, ceil, round, PI, exp } = Math,
  V3 = THREE.Vector3,
  cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const O = [-940, 105, -735],
  FLOOR = ST.y - HANG - 0.06,
  side = { x: ST.dz, z: -ST.dx } /* left of the train: towards the park road */,
  loc = (s, l) => [ST.x + ST.dx * s + side.x * l, ST.z + ST.dz * s + side.z * l]
export const FILM = [
  [-935, -700, 9],
  [-985, -775, 8],
  [-925, -792, 6],
  [-890, -700, 5],
  [-960, -735, 9]
] // from where the train is seen when V shows it from the ground
const DRY = [-960.5, -935.5, -744.5, -711.5]
const half = ((CARS - 1) * GAP) / 2,
  HALL = { w: 2.45, up: 1.15, dn: [HANG + 0.75, HANG + 0.42] } // inside of the tunnels, seen from the rails
export class Coaster {
  constructor(o) {
    Object.assign(this, o)
    this.r = { s: 0, v: 0 }
    this.st = 'load'
    this.t = 6
    this.me = false
    this.view = 0
    this.o = { p: new V3(), t: new V3(), u: new V3(), r: new V3() }
    this.look = { x: 0, y: 0 }
    this.fov = 76
    this.q = new THREE.Quaternion()
    this.group = new THREE.Group()
    this.group.name = 'tornado'
    this.F = []
  }
  async build(pause) {
    const c = (this.c = course()),
      P = this.P
    await pause()
    this.dig()
    await pause()
    const near = new Geo(O),
      far = new Geo(O)
    this.track(near, 1)
    this.track(far, 0)
    await pause()
    this.posts(near, far)
    await pause()
    const t0 = near.i.length
    this.tunnels(near)
    const t1 = near.i.length
    this.shed(near, far)
    await pause()
    const t2 = near.i.length
    this.station(near)
    await pause()
    const A = (this.near = mesh(P, near.build(), 1, O, { far: 330 })),
      B = (this.far = mesh(P, far.build(), 1, O, { from: 330, far: 2600 }))
    B.castShadow = false
    await pause()
    // the shadow comes from the coarse track with the tunnels and the station: the fine one would be drawn again for every part of the shadow
    const sh = new Geo(O),
      n0 = far.k
    for (const q of ['p', 'n', 'c', 'e']) sh[q] = far[q].concat(near[q])
    for (const i of far.i) sh.i.push(i)
    for (const [a, b] of [
      [t0, t1],
      [t2, near.i.length]
    ])
      for (let j = a; j < b; j++) sh.i.push(near.i[j] + n0)
    sh.k = n0 + near.k
    const C = (this.cast = mesh(P, sh.build(), 1, O, { far: 330 }))
    C.layers.set(1)
    C.receiveShadow = false
    A.castShadow = false
    this.group.add(C)
    await pause()
    this.train = mesh(P, this.car(), CARS, null, { far: 900 })
    this.group.add(A, B, this.train)
    this.scene.add(this.group)
    this.place()
    this.solid()
    this.ready = true
    void c
  }
  // ---- ground: a cutting below the train, solid earth over the tunnels, and the mouths of the tunnels open
  dig() {
    const { W, c, scene } = this,
      {
        H,
        meta: { x0, z0, nx, cell }
      } = W,
      T = [],
      old = new Map(),
      put = (i, j, h) => {
        const k = j * nx + i
        if (!old.has(k)) old.set(k, H[k])
        H[k] = h
      },
      M = (this.mouths = []),
      n = c.n,
      box = (p, r, f) => {
        for (let j = ceil((p.z - r - z0) / cell); j <= (p.z + r - z0) / cell; j++)
          for (let i = ceil((p.x - r - x0) / cell); i <= (p.x + r - x0) / cell; i++)
            f(i, j, x0 + i * cell - p.x, z0 + j * cell - p.z)
      },
      tun = (s) => c.under.some(([a, b]) => s > a && s < b)
    for (const [a, b] of c.under)
      for (const [s, d] of [
        [a, -1],
        [b, 1]
      ]) {
        const i = round(s / c.ds),
          t = c.T[i],
          l = hypot(t.x, t.z)
        M.push({
          p: c.P[i],
          x: (t.x / l) * d,
          z: (t.z / l) * d,
          s,
          d,
          dn: HALL.dn[c.under.findIndex((q) => q[0] === a)]
        })
      }
    // the pit where the track comes out of the hill is dry: the scan's pond is taken away there and its bed raised to the banks
    for (let j = ceil((DRY[2] - z0) / cell); j <= (DRY[3] - z0) / cell; j++)
      for (let i = ceil((DRY[0] - x0) / cell); i <= (DRY[1] - x0) / cell; i++) {
        const h = H[j * nx + i]
        if (h > 105.2 && h < 106.85) put(i, j, 106.9)
      }
    fill(W, put)
    this.drain()
    // level ground below the platform
    for (let j = ceil((ST.z - 16 - z0) / cell); j <= (ST.z + 16 - z0) / cell; j++)
      for (let i = ceil((ST.x - 16 - x0) / cell); i <= (ST.x + 16 - x0) / cell; i++) {
        const dx = x0 + i * cell - ST.x,
          dz = z0 + j * cell - ST.z,
          s = dx * ST.dx + dz * ST.dz,
          l = dx * side.x + dz * side.z
        if (abs(s) < 14 && l > -6 && l < 8.6) put(i, j, min(H[j * nx + i], FLOOR - 0.62))
      }
    bed(W, put) // the channel of the log boats lies in the ground
    // earth over the second tunnel
    {
      const [a, b] = c.under[1]
      for (let i = ceil((a + 1.5) / c.ds); i * c.ds < b - 1.5; i++) {
        const p = c.P[i]
        box(p, 5.5, (q, w, X, Z) => {
          if (
            hypot(X, Z) < 5.4 &&
            !M.some(
              (m) =>
                (x0 + q * cell - m.p.x) * m.x + (z0 + w * cell - m.p.z) * m.z > -0.6 &&
                hypot(x0 + q * cell - m.p.x, z0 + w * cell - m.p.z) < 9
            )
          )
            put(q, w, max(H[w * nx + q], p.y + HALL.up + 0.75))
        })
      }
    }
    for (let i = 0; i < n; i++) {
      if (tun(i * c.ds)) continue
      const p = c.P[i],
        u = c.U[i]
      if (u.y < 0.2) continue
      const fy = p.y - u.y * HANG - 0.62,
        fx = -u.x * HANG,
        fz = -u.z * HANG
      for (const [X0, Z0] of [
        [0, 0],
        [fx, fz]
      ]) {
        const q = { x: p.x + X0, z: p.z + Z0 }
        box(q, 7, (a, b, X, Z) => {
          const d = hypot(X, Z),
            k = b * nx + a,
            lim = fy + max(0, d - 4.9) * 1.1
          if (H[k] <= lim) return
          if (
            M.some((m) => {
              const e = (x0 + a * cell - m.p.x) * m.x + (z0 + b * cell - m.p.z) * m.z
              return e < 0.4 && e > -14 && abs(i * c.ds - m.s) < 9
            })
          )
            return
          put(a, b, lim)
        })
      }
    }
    // Järvikaruselli stood on a slope of two metres: level ground below it
    {
      const X = -974.4,
        Z = -904.7,
        Y = H[round((Z - z0) / cell) * nx + round((X - x0) / cell)]
      box({ x: X, z: Z }, 21, (i, j, a, b) => {
        const d = hypot(a, b),
          h = H[j * nx + i],
          t = min(1, max(0, (d - 11) / 10))
        if (d < 21) put(i, j, Y + (h - Y) * t * t * (3 - 2 * t))
      })
    }
    for (const [k] of old) T.push(k % nx, floor(k / nx), H[k])
    this.river.ground(T)
    this.dug = old
    // the finer ground beside walls and streets (lids.js) still has the old height: it goes where the ground was changed
    {
      const at = (h, x, z) => {
          const u = (x - x0) / cell,
            v = (z - z0) / cell,
            i = floor(u),
            j = floor(v),
            a = u - i,
            b = v - j,
            k = j * nx + i
          return a + b <= 1
            ? h(k) + (h(k + 1) - h(k)) * a + (h(k + nx) - h(k)) * b
            : h(k + nx + 1) + (h(k + nx) - h(k + nx + 1)) * (1 - a) + (h(k + 1) - h(k + nx + 1)) * (1 - b)
        },
        was = (k) => old.get(k) ?? H[k],
        now = (k) => H[k]
      for (const m of W.lids || []) {
        const g = m.geometry,
          B = g.boundingSphere,
          A = g.attributes.position,
          D = g.index?.array
        if (!D || (B && hypot(B.center.x + 945, B.center.z + 780) > B.radius + 170)) continue
        let hit = false
        for (let i = 0; i < D.length; i += 3) {
          const p = D[i],
            q = D[i + 1],
            r = D[i + 2]
          if (p === q) continue
          const X = [p, q, r].map((k) => A.getX(k)),
            Z = [p, q, r].map((k) => A.getZ(k))
          if (X[0] < -1030 || X[0] > -850 || Z[0] < -930 || Z[0] > -660) continue
          let bad = false
          for (let s = 0; s <= 6 && !bad; s++)
            for (let t = 0; t <= 6 - s && !bad; t++) {
              const a = s / 6,
                b = t / 6,
                c = 1 - a - b,
                x = X[0] * a + X[1] * b + X[2] * c,
                z = Z[0] * a + Z[1] * b + Z[2] * c
              bad =
                abs(at(was, x, z) - at(now, x, z)) > 0.04 ||
                M.some((m) => {
                  const e = (x - m.p.x) * m.x + (z - m.p.z) * m.z,
                    l = (z - m.p.z) * m.x - (x - m.p.x) * m.z
                  return e > -5 && e < 6.3 && abs(l) < 2.9
                })
            }
          if (bad) {
            D[i + 1] = D[i + 2] = p
            hit = true
          }
        }
        if (hit) g.index.needsUpdate = true
      }
      // and so do the paving stones one stands on
      const seen = new Set()
      this.shift = (x, z) => at(now, x, z) - at(was, x, z)
      for (let x = -1030; x < -845; x += 16)
        for (let z = -930; z < -655; z += 16)
          for (const p of W.decks(x, z)) {
            if (seen.has(p)) continue
            seen.add(p)
            let X = 0,
              Z = 0,
              s = 0,
              n = 0
            for (let i = 3; i < p.length; i += 2) {
              X += p[i]
              Z += p[i + 1]
              n++
              s = max(s, abs(this.shift(p[i], p[i + 1])))
            }
            X /= n
            Z /= n
            s = max(s, abs(this.shift(X, Z)))
            if (s > 0.04 && p[0] * X + p[1] * Z + p[2] < at(was, X, Z) + 1.3) p[2] -= 500
          }
    }
    // the ground is a net of 4 m, too coarse for a mouth: its triangles are cut along the wing walls and what lies between them goes
    const F0 = -5,
      F1 = 6.3,
      L1 = HALL.w + 0.45,
      cut = (p, g) => {
        const A = [],
          B = []
        for (let i = 0; i < p.length; i++) {
          const a = p[i],
            b = p[(i + 1) % p.length],
            u = g(a),
            v = g(b)
          ;(u >= 0 ? A : B).push(a)
          if (u >= 0 !== v >= 0) {
            const t = u / (u - v),
              q = a.map((x, k) => x + (b[k] - x) * t)
            A.push(q)
            B.push(q)
          }
        }
        return [A, B]
      }
    for (const o of scene.children) {
      if (!o.isLOD || o.levels.length !== 3) continue
      const near = M.filter((m) => abs(m.p.x - o.position.x) < 145 && abs(m.p.z - o.position.z) < 145)
      if (!near.length) continue
      const g = o.levels[0].object.geometry,
        Q = g.attributes.position,
        K = g.attributes.normal,
        D = g.index.array,
        n0 = 65 * 65,
        X = [],
        Y = [],
        E = []
      let hit = 0
      const f = (m) => (v) => (v[0] + o.position.x - m.p.x) * m.x + (v[2] + o.position.z - m.p.z) * m.z,
        l = (m) => (v) => (v[2] + o.position.z - m.p.z) * m.x - (v[0] + o.position.x - m.p.x) * m.z,
        R = near.map((m) => [f(m), l(m)])
      for (let i = 0; i < D.length; i += 3) {
        const T = [D[i], D[i + 1], D[i + 2]]
        let L = null
        if (
          T.every((k) => k < n0) &&
          near.some((m) => hypot(Q.getX(T[0]) + o.position.x - m.p.x, Q.getZ(T[0]) + o.position.z - m.p.z) < 14)
        ) {
          L = [T.map((k) => [Q.getX(k), Q.getY(k), Q.getZ(k), K.array[k * 4], K.array[k * 4 + 1], K.array[k * 4 + 2]])]
          let ch = false
          for (const [f, l] of R)
            L = L.flatMap((p) => {
              const a = p.map(f),
                b = p.map(l)
              if (max(...a) <= F0 || min(...a) >= F1 || max(...b) <= -L1 || min(...b) >= L1) return [p]
              const out = []
              let r = p
              for (const h of [(v) => f(v) - F0, (v) => F1 - f(v), (v) => l(v) + L1, (v) => L1 - l(v)]) {
                const [A, B] = cut(r, h)
                if (B.length > 2) out.push(B)
                r = A
                if (r.length < 3) break
              }
              ch = true
              return out
            })
          if (!ch) L = null
        }
        if (!L) {
          E.push(...T)
          continue
        }
        hit++
        for (const p of L) {
          const k = Q.count + X.length / 3
          for (const v of p) {
            X.push(v[0], v[1], v[2])
            Y.push(v[3], v[4], v[5], 0)
          }
          for (let q = 2; q < p.length; q++) E.push(k, k + q - 1, k + q)
        }
      }
      if (hit) {
        const A = new Float32Array(Q.array.length + X.length),
          B = new Int16Array(K.array.length + Y.length)
        A.set(Q.array)
        A.set(X, Q.array.length)
        B.set(K.array)
        B.set(Y, K.array.length)
        g.setAttribute('position', new THREE.BufferAttribute(A, 3))
        g.setAttribute('normal', new THREE.BufferAttribute(B, 4, true))
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(E), 1))
      }
    }
  }
  drain() {
    const { W, scene } = this,
      w = W.water
    W.water = (x, z) => (dry(x, z) || (x > DRY[0] && x < DRY[1] && z > DRY[2] && z < DRY[3]) ? -99 : w(x, z))
    scene.traverse((o) => {
      const g = o.geometry,
        a = g?.attributes?.aF
      if (!a?.isInterleavedBufferAttribute) return
      const P = g.attributes.position,
        I = g.index.array
      let hit = 0
      for (let q = 0; q + 5 < I.length; q += 6) {
        const x = (P.getX(I[q]) + P.getX(I[q + 5])) / 2,
          z = (P.getZ(I[q]) + P.getZ(I[q + 5])) / 2
        if (dry(x, z) || (x > DRY[0] && x < DRY[1] && z > DRY[2] && z < DRY[3])) {
          for (let k = 1; k < 6; k++) I[q + k] = I[q]
          hit++
        }
      }
      if (hit) g.index.needsUpdate = true
    })
  }
  // ---- rails, spine and lacing: a white lattice girder of three tubes
  track(g, fine) {
    const c = this.c,
      w = 0.47,
      h = 0.92,
      S = fine ? 2 : 6,
      col = COL.white,
      pt = (i, r, u) => {
        const k = ((i % c.n) + c.n) % c.n,
          p = c.P[k],
          R = c.R[k],
          U = c.U[k]
        return [p.x + R.x * r + U.x * u, p.y + R.y * r + U.y * u, p.z + R.z * r + U.z * u]
      }
    for (const [r, u, q] of [
      [-w, 0, 0.075],
      [w, 0, 0.075],
      [0, h, 0.11]
    ]) {
      const L = []
      for (let i = 0; i <= c.n + S - 1; i += S) L.push(pt(min(i, c.n), r, u))
      g.tube(L, fine ? q : q * 1.3, fine ? 7 : 4, col)
    }
    const n = fine ? 3 : 8
    for (let i = 0; i < c.n; i += n)
      for (const s of [-1, 1]) {
        const m = i + n / 2
        fine
          ? (g.rod(pt(i, 0, h), pt(floor(m), s * w, 0.02), 0.034, 4, col),
            g.rod(pt(floor(m), s * w, 0.02), pt(i + n, 0, h), 0.034, 4, col))
          : g.rod(pt(i, 0, h), pt(i + n, s * w, 0), 0.05, 3, col)
      }
    if (fine) {
      for (let i = 0; i < c.n; i += 3) g.rod(pt(i + 1, -w, 0.03), pt(i + 1, w, 0.03), 0.045, 5, col)
      // chain of the lift and the steps beside it
      const a = ceil(c.lift0 / c.ds),
        b = floor((c.lift1 - 6) / c.ds),
        L = []
      for (let i = a; i <= b; i += 4) L.push(pt(i, 0, 0.12))
      g.tube(L, 0.05, 4, COL.dark)
      for (let i = a + 4; i < b - 2; i += 1) {
        const p = pt(i, 1.25, 0.1)
        g.box(0.75, 0.05, 0.42, p[0], p[1] - 0.3, p[2], COL.steel, 0, Math.atan2(-c.T[i].x, -c.T[i].z))
      }
      for (const q of [0.95, 1.62]) {
        const L = [],
          K = []
        for (let i = a + 4; i < b; i += 4) {
          const p = pt(i, q, 0.1)
          L.push([p[0], p[1] + 0.75, p[2]])
          K.push([p[0], p[1] + 0.4, p[2]])
          g.rod([p[0], p[1] - 0.3, p[2]], [p[0], p[1] + 0.75, p[2]], 0.02, 4, COL.steel)
        }
        g.tube(L, 0.024, 4, COL.steel)
        g.tube(K, 0.016, 4, COL.steel)
      }
      for (let i = a + 4; i < b; i += 8) {
        const p = pt(i, 0, h),
          q = pt(i, 1.62, 0.1)
        g.rod(p, [q[0], q[1] - 0.33, q[2]], 0.04, 5, col)
      }
    }
  }
  // ---- supports: a tube beside the track with an arm over it, where neither the train nor another part of the track is in the way
  posts(g, f) {
    const { c, W } = this,
      E = (this.feet = []),
      env = []
    for (let i = 0; i < c.n; i += 2)
      for (const h of [-0.9, 0, 0.8, 1.7, 2.6])
        env.push([c.P[i].x - c.U[i].x * h, c.P[i].y - c.U[i].y * h, c.P[i].z - c.U[i].z * h])
    const free = (x, z, top, r) => env.every((e) => e[1] - 1.2 > top || (e[0] - x) ** 2 + (e[2] - z) ** 2 > r * r),
      tun = (s) => c.under.some(([a, b]) => s > a - 1 && s < b + 1),
      col = [0.2, 0.235, 0.215]
    let last = -99,
      miss = 0
    for (let s = 14; s < c.L - 12; s += 1) {
      const up = c.P[floor(s / c.ds)].y
      if (s - last < (up > 112 ? 8.5 : 7.5) || tun(s) || (s > c.shed[0] + 1 && s < c.shed[1] - 1)) continue
      const i = floor(s / c.ds),
        p = c.P[i],
        u = c.U[i],
        t = c.T[i]
      let hx = -t.z,
        hz = t.x
      const hl = hypot(hx, hz)
      if (hl < 0.25) {
        hx = c.R[i].x
        hz = c.R[i].z
      }
      const l = hypot(hx, hz) || 1
      hx /= l
      hz /= l
      const top = [p.x + u.x * 0.92, p.y + u.y * 0.92, p.z + u.z * 0.92]
      let best = null
      for (const d of [2, 2.4, 2.9, 3.5, 4.3, 5.2]) {
        for (const q of u.x * hx + u.z * hz > 0 ? [1, -1] : [-1, 1]) {
          const x = top[0] + hx * q * d,
            z = top[2] + hz * q * d,
            y = W.height(x, z)
          if (
            y > top[1] - 1.5 ||
            W.inside(x, z, y + 1) ||
            !free(x, z, top[1] + 0.3, 1.62) ||
            E.some((e) => hypot(e[0] - x, e[1] - z) < 1)
          )
            continue
          best = [x, y, z, q]
          break
        }
        if (best) break
      }
      if (!best) {
        miss++
        continue
      }
      last = s
      const [x, y, z, q] = best,
        hgt = top[1] - y,
        r = hgt > 18 ? 0.3 : hgt > 8 ? 0.23 : 0.18,
        T = [x, top[1] + 0.28, z]
      E.push([x, z, y, r, hgt])
      for (const [G, k] of [
        [g, 12],
        [f, 5]
      ]) {
        G.rod([x, y - 1, z], T, r, k, col, 0, r, true)
        G.rod([T[0], T[1] - 0.25, T[2]], [top[0] - u.x * 0.02, top[1], top[2]], r * 0.72, k, col, 0, r * 0.6)
        if (hgt > 9)
          G.rod(
            [x, T[1] - 2.2, z],
            [top[0] * 0.55 + x * 0.45, top[1] * 0.98 + (T[1] - 0.3) * 0.02, top[2] * 0.55 + z * 0.45],
            r * 0.45,
            k === 5 ? 3 : 8,
            col
          )
        if (hgt > 12) {
          const w = min(5, hgt * 0.2),
            bx = x + hx * q * w,
            bz = z + hz * q * w,
            by = W.height(bx, bz)
          if (free(bx, bz, T[1] - 3, 1.7) && !W.inside(bx, bz, by + 1)) {
            G.rod([bx, by - 1, bz], [x, T[1] - 2.4, z], r * 0.7, k === 5 ? 4 : 10, col)
            if (G === g) {
              E.push([bx, bz, by, r * 0.7, 3])
              g.lathe(
                [
                  [0.55, 0.25],
                  [0.55, 0.32],
                  [0, 0.32]
                ],
                10,
                bx,
                by - 0.1,
                bz,
                COL.concrete
              )
            }
          }
        }
      }
      g.lathe(
        [
          [0.62, -0.6],
          [0.62, 0.22],
          [0.5, 0.3],
          [0, 0.3]
        ],
        12,
        x,
        y,
        z,
        COL.concrete
      )
      g.lathe(
        [
          [r + 0.14, 0.3],
          [r + 0.14, 0.36],
          [r, 0.36]
        ],
        12,
        x,
        y,
        z,
        col
      )
    }
    this.miss = miss
  }
  // ---- the way under the terrace and the square
  tunnels(g) {
    const { c, W } = this,
      { w, up } = HALL,
      wall = [0.2, 0.2, 0.19],
      flo = [0.13, 0.13, 0.125],
      out = COL.concrete
    c.under.forEach(([a, b], k) => {
      const dn = HALL.dn[k],
        i0 = round(a / c.ds),
        i1 = round(b / c.ds),
        S = []
      for (let i = i0; i <= i1; i += 2) S.push(min(i, i1))
      if (S.at(-1) !== i1) S.push(i1)
      const R = S.map((i) => {
        const p = c.P[i],
          t = c.T[i],
          l = hypot(t.x, t.z),
          x = -t.z / l,
          z = t.x / l
        return [
          [p.x - x * w, p.y - dn, p.z - z * w],
          [p.x + x * w, p.y - dn, p.z + z * w],
          [p.x + x * w, p.y + up, p.z + z * w],
          [p.x - x * w, p.y + up, p.z - z * w]
        ]
      })
      for (let j = 0; j + 1 < R.length; j++) {
        const A = R[j],
          B = R[j + 1]
        g.quad(A[0], A[1], B[1], B[0], flo)
        g.quad(A[1], A[2], B[2], B[1], wall)
        g.quad(A[3], A[0], B[0], B[3], wall)
        g.quad(A[2], A[3], B[3], B[2], [0.15, 0.15, 0.145])
        if (j % 3 === 1) {
          const m = c.P[S[j]],
            t = c.T[S[j]],
            l = hypot(t.x, t.z),
            nx = -t.z / l,
            nz = t.x / l,
            q = j % 2 ? 1 : -1,
            lx = m.x + nx * q * (w - 0.06),
            lz = m.z + nz * q * (w - 0.06),
            an = Math.atan2(nx, nz)
          g.box(0.16, 0.14, 0.1, lx, m.y + 0.35, lz, [3.2, 2.5, 1.5], 1.5, an)
          for (const s of [-1, 1])
            g.rod(
              [m.x + nx * s * 0.2, m.y + 0.9, m.z + nz * s * 0.2],
              [m.x + nx * s * 0.9, m.y + up, m.z + nz * s * 0.9],
              0.05,
              5,
              COL.steel
            )
        }
      }
      void k
    })
    // front walls with the ground resting on them
    for (const m of this.mouths) {
      const nx = -m.z,
        nz = m.x,
        P = (f, l, y) => [m.p.x + m.x * f + nx * l, y, m.p.z + m.z * f + nz * l],
        dn = m.dn,
        y0 = m.p.y - dn,
        y1 = m.p.y + up,
        th = 0.45,
        hgt = (l) => {
          let h = y1 + 0.55
          for (const f of [-0.6, -2.5, -4.5]) {
            const q = P(f, l, 0)
            h = max(h, W.height(q[0], q[2]) + 0.25)
          }
          return min(h, y1 + 3.2)
        },
        slab = (a, b, lo, hi) => {
          const A = (f, l, y) => P(f, l, y)
          g.quad(A(th, a, lo), A(th, b, lo), A(th, b, hi), A(th, a, hi), out, 0, true)
          g.quad(A(-0.1, a, hi), A(-0.1, b, hi), A(th, b, hi), A(th, a, hi), [0.42, 0.41, 0.39], 0, true)
        },
        Wd = 6.4
      let top = 0
      for (const l of [-6, -3, 0, 3, 6]) top = max(top, hgt(l))
      {
        const g_ = [0.17, 0.165, 0.155],
          e = (l) => {
            const q = P(-5.1, l, 0)
            return P(-5.1, l, max(y1 + 0.2, W.height(q[0], q[2]) + 0.06))
          },
          d = (p) => [p[0], y1 + 0.04, p[2]]
        for (let i = 0; i < 8; i++) {
          const l = -6.4 + i * 1.6
          g.quad(P(0.2, l, top - 0.06), P(0.2, l + 1.6, top - 0.06), e(l + 1.6), e(l), g_, 0, true)
          g.quad(e(l), e(l + 1.6), d(e(l + 1.6)), d(e(l)), out, 0, true)
        }
        for (const l of [-6.4, 6.4]) g.quad(P(0.2, l, top - 0.06), e(l), d(e(l)), P(0.2, l, y1 + 0.04), out, 0, true)
      }
      slab(-w, w, y1, top)
      slab(-Wd, -w, y0 - 1.5, top)
      slab(w, Wd, y0 - 1.5, top)
      for (const s of [-1, 1]) {
        g.quad(P(th, s * w, y0), P(-0.2, s * w, y0), P(-0.2, s * w, y1), P(th, s * w, y1), out, 0, true)
        g.quad(
          P(th, s * Wd, y0 - 1.5),
          P(-0.3, s * Wd, y0 - 1.5),
          P(-0.3, s * Wd, top),
          P(th, s * Wd, top),
          out,
          0,
          true
        ) // wing walls hold the slope beside the cutting
        const F = 6,
          lo = max(y0 + 1, m.p.y - 1.6)
        for (const q of [w + 0.35, w + 0.65])
          g.quad(P(th, s * q, y0 - 1.2), P(F, s * q, y0 - 1.2), P(F, s * q, lo), P(th, s * q, top - 0.35), out, 0, true)
        g.quad(
          P(th, s * (w + 0.35), top - 0.35),
          P(F, s * (w + 0.35), lo),
          P(F, s * (w + 0.65), lo),
          P(th, s * (w + 0.65), top - 0.35),
          [0.42, 0.41, 0.39],
          0,
          true
        )
        g.quad(
          P(F, s * (w + 0.35), y0 - 1.2),
          P(F, s * (w + 0.65), y0 - 1.2),
          P(F, s * (w + 0.65), lo),
          P(F, s * (w + 0.35), lo),
          out,
          0,
          true
        )
        g.rod(P(0.2, s * 0.1, top + 1.05), P(0.2, s * Wd, top + 1.05), 0.025, 5, COL.dark)
        g.rod(P(0.2, s * 0.1, top + 0.55), P(0.2, s * Wd, top + 0.55), 0.018, 4, COL.dark)
        for (let l = 0.4; l <= Wd; l += 1.5)
          g.rod(P(0.2, s * l, top - 0.1), P(0.2, s * l, top + 1.05), 0.022, 4, COL.dark)
      }
      {
        const K = [-0.4, 1, 2.4, 3.8, 5.2, 6.6],
          Y = (f) => c.P[round((m.s + m.d * f) / c.ds)].y - dn + 0.02
        for (let i = 0; i < 5; i++)
          g.quad(
            P(K[i], -w - 0.4, Y(K[i])),
            P(K[i], w + 0.4, Y(K[i])),
            P(K[i + 1], w + 0.4, Y(K[i + 1])),
            P(K[i + 1], -w - 0.4, Y(K[i + 1])),
            flo,
            0,
            true
          )
      }
      m.top = top
    }
  }
  // the long roof over the low track between loop and roll
  shed(g, f) {
    {
      const y = 103.8
      for (let x = -978; x < -914; x += 4) {
        g.box(3.96, 5, 0.3, x + 2, y - 2.5, -759.85, COL.concrete)
        g.box(4, 0.1, 0.42, x + 2, y + 0.03, -759.85, [0.42, 0.41, 0.39])
      }
      this.pond = [-978, -914, -759.85, y]
    }
    const { c, W } = this,
      i0 = ceil(c.shed[0] / c.ds),
      i1 = floor(c.shed[1] / c.ds),
      y = 105.75,
      z = (x) => -762.45,
      X0 = c.P[i0].x,
      X1 = c.P[i1].x
    for (const G of [g, f]) {
      G.box(X1 - X0, 0.12, 4.6, (X0 + X1) / 2, y + 0.1, z(), [0.3, 0.31, 0.31])
      G.box(X1 - X0, 0.3, 0.08, (X0 + X1) / 2, y, z() + 2.3, COL.steel)
      G.box(X1 - X0, 0.3, 0.08, (X0 + X1) / 2, y, z() - 2.3, COL.steel)
    }
    for (let x = X0 + 0.6; x <= X1; x += (X1 - X0 - 1.2) / 8) {
      for (const s of [-1, 1]) {
        const Y = W.height(x, z() + s * 2.15)
        g.rod([x, Y - 0.6, z() + s * 2.15], [x, y, z() + s * 2.15], 0.09, 8, COL.steel)
        this.F.push([x, z() + s * 2.15, Y, 0.1])
      }
      g.rod([x, y - 0.12, z() - 2.2], [x, y - 0.12, z() + 2.2], 0.08, 6, COL.steel)
      const k = c.near(x, 104, z()),
        p = c.P[round(k / c.ds)]
      g.rod([x, y - 0.1, p.z], [x, p.y + 0.9, p.z], 0.06, 5, COL.steel)
    }
  }
  // ---- platform, fence, roof and steps
  station(g) {
    const { W } = this,
      A = Math.atan2(ST.dx, ST.dz) - PI / 2,
      a = Math.atan2(-ST.dz, ST.dx),
      L0 = -10.6,
      L1 = 10.6,
      l0 = -2.9,
      l1 = 4.9,
      y = FLOOR,
      B = (w, h, d, s, l, Y, c, e) => {
        const [x, z] = loc(s, l)
        g.box(w, h, d, x, Y, z, c, e, a)
      },
      R = (s, l, Y, s1, l1, Y1, r, n, c, e) => {
        const p = loc(s, l),
          q = loc(s1, l1)
        g.rod([p[0], Y, p[1]], [q[0], Y1, q[1]], r, n, c, e)
      }
    void A
    B(L1 - L0, 0.3, l1 - l0, 0, (l0 + l1) / 2, y - 0.15, [0.33, 0.32, 0.3])
    for (const [s, w, l] of [
      [0, L1 - L0, l1 - 0.06],
      [0, L1 - L0, l0 + 0.06]
    ])
      B(w, 1.7, 0.12, s, l, y - 1.1, COL.concrete)
    for (const s of [L0 + 0.06, L1 - 0.06]) B(0.12, 1.7, l1 - l0, s, (l0 + l1) / 2, y - 1.1, COL.concrete)
    for (const l of [-1.22, 1.22]) B(L1 - L0, 0.012, 0.12, 0, l, y + 0.008, COL.yellow)
    // steps down to the path
    this.gate = 0.6
    const [sx, sz] = loc(this.gate, l1 + 1.9),
      gy = W.height(sx, sz),
      N = max(2, ceil((y - gy) / 0.17))
    for (let i = 1; i < N; i++)
      B(3.2, 0.5, 0.34, this.gate, l1 + i * 0.32 - 0.16, y - (i * (y - gy)) / N - 0.25, [0.4, 0.39, 0.37])
    this.stair = [N * 0.32, gy]
    for (const s of [-1.7, 1.7]) {
      const e = N * 0.32 - 0.1
      R(this.gate + s, l1, y + 1, this.gate + s, l1 + e, gy + 1, 0.025, 6, COL.steel)
      R(this.gate + s, l1, y, this.gate + s, l1, y + 1, 0.025, 6, COL.steel)
      R(this.gate + s, l1 + e, gy, this.gate + s, l1 + e, gy + 1, 0.025, 6, COL.steel)
    }
    // fences: along the train with a gate for each row, and round the platform
    const fence = (s0, s1, l, l2 = l, c = COL.yellow) => {
      const n = max(1, round(hypot(s1 - s0, l2 - l) / GAP))
      for (let i = 0; i <= n; i++) {
        const s = s0 + ((s1 - s0) * i) / n,
          k = l + ((l2 - l) * i) / n
        R(s, k, y, s, k, y + 1.08, 0.03, 6, c)
      }
      for (const h of [1.08, 0.62, 0.2]) R(s0, l, y + h, s1, l2, y + h, h > 1 ? 0.028 : 0.018, 6, c)
    }
    fence(-half - GAP / 2, half + GAP / 2, 1.42)
    fence(-half - GAP / 2, half + GAP / 2, -1.42)
    fence(L0, L1, l0 + 0.1, l0 + 0.1, COL.steel)
    fence(L0 + 0.05, this.gate - 1.7, l1 - 0.1, l1 - 0.1, COL.steel)
    fence(this.gate + 1.7, L1 - 0.05, l1 - 0.1, l1 - 0.1, COL.steel)
    for (const s of [L0 + 0.05, L1 - 0.05]) {
      fence(s, s, 1.42, l1 - 0.1, COL.steel)
      fence(s, s, l0 + 0.1, -1.42, COL.steel)
    }
    // roof on two rows of posts, open to the sky above the rails' ends
    const yr = ST.y + 2.35,
      xs = [-8.6, -4.3, 0, 4.3, 8.6]
    for (const s of xs) {
      for (const l of [l0 + 0.35, l1 - 0.5]) {
        const [x, z] = loc(s, l)
        R(s, l, y - 1, s, l, yr, 0.11, 10, COL.steel)
        this.F.push([x, z, y, 0.12])
      }
      R(s, l0 - 0.4, yr, s, l1 + 0.7, yr + 0.36, 0.09, 8, COL.steel)
      R(s, 0, yr + 0.1, s, 0, ST.y + 0.92, 0.09, 8, COL.steel)
      for (const q of [-0.55, 0.55]) R(s, q * 2.2, yr + 0.12, s, q * 0.3, ST.y + 0.95, 0.05, 6, COL.steel)
    }
    {
      const e = (s, l) => {
          const [x, z] = loc(s, l)
          return [x, yr + 0.12 + ((l - l0 + 0.4) / (l1 - l0 + 1.1)) * 0.36, z]
        },
        q = 20
      for (let i = 0; i < q; i++) {
        const s0 = -10 + i,
          s1 = s0 + 1,
          C = i % 4 < 2 ? [0.62, 0.08, 0.06] : [0.72, 0.7, 0.64],
          a0 = e(s0, l0 - 0.4),
          a1 = e(s1, l0 - 0.4),
          b1 = e(s1, l1 + 0.7),
          b0 = e(s0, l1 + 0.7),
          dn = (p) => [p[0], p[1] - 0.05, p[2]]
        g.quad(b0, b1, a1, a0, C)
        g.quad(dn(a0), dn(a1), dn(b1), dn(b0), [0.6, 0.6, 0.58])
      }
      for (const l of [l0 - 0.4, l1 + 0.7]) {
        const p = e(-10, l),
          r = e(10, l)
        g.box(20, 0.34, 0.06, (p[0] + r[0]) / 2, p[1] - 0.05, (p[2] + r[2]) / 2, COL.red, 0, a)
      }
      this.board = { p: e(0.6, l1 + 0.76), a: a, y: e(0, l1 + 0.7)[1] }
    }
    for (const s of [-6.4, -2.1, 2.1, 6.4])
      for (const l of [l0 + 0.4, 3]) B(1.1, 0.06, 0.12, s, l, yr + (l > 0 ? 0.18 : -0.02), [1.2, 1.1, 0.9], 1.3)
    // the operator's desk
    B(1.5, 1.05, 0.6, 8.6, 3.3, y + 0.52, COL.blue)
    B(1.56, 0.05, 0.7, 8.6, 3.3, y + 1.07, COL.steel)
    B(0.5, 0.05, 0.3, 8.4, 3.3, y + 1.12, COL.dark)
    for (const [s, c] of [
      [8.75, [0.1, 0.6, 0.12]],
      [8.95, [0.7, 0.05, 0.04]]
    ])
      B(0.07, 0.05, 0.07, s, 3.3, y + 1.13, c, 0.6)
  }
  solid() {
    this.W.bare = (x, z) => {
      const a = (x - ST.x) * ST.dx + (z - ST.z) * ST.dz,
        l = (x - ST.x) * side.x + (z - ST.z) * side.z
      return abs(a) < 13 && l > -6 && l < 8.6
    } /* no blades of grass on the platform */
    const { W } = this,
      S = W.solid,
      y = FLOOR,
      dk = (s0, s1, l0, l1, y0, y1) => {
        const P = [loc(s0, l0), loc(s1, l0), loc(s1, l1), loc(s0, l1)]
        const [x, z] = P[0],
          [X, Z] = P[1],
          [u, v] = P[3],
          a = 0,
          d = (X - x) * (v - z) - (u - x) * (Z - z),
          b = y1 - y0,
          A = (a * (v - z) - b * (Z - z)) / d,
          B = (b * (X - x) - a * (u - x)) / d
        W.addDeck([A, B, y0 - A * x - B * z, ...P.flat()])
      }
    dk(-10.6, 10.6, -2.9, 4.9, y, y)
    dk(this.gate - 1.6, this.gate + 1.6, 4.85, 4.9 + this.stair[0], y, this.stair[1])
    if (!S?.line) return
    const ln = (s0, l0, s1, l1, h = 1.1) => {
        const p = loc(s0, l0),
          q = loc(s1, l1)
        S.line(0, ...p, ...q, y - 0.3, y - 0.3, y + h, y + h, 0.05)
      },
      h = half + GAP / 2
    for (const l of [-1.42, 1.42]) ln(-h, l, h, l)
    ln(-10.55, 4.8, this.gate - 1.7, 4.8)
    ln(this.gate + 1.7, 4.8, 10.55, 4.8)
    ln(-10.55, -2.8, 10.55, -2.8)
    for (const s of [-10.55, 10.55]) {
      ln(s, 1.42, s, 4.8)
      ln(s, -2.8, s, -1.42)
    }
    for (const s of [-10.6, 10.6]) {
      const p = loc(s, -1.4),
        q = loc(s, 1.4)
      S.line(1, ...p, ...q, y - 2, y - 2, y + 1, y + 1, 0.06)
    }
    for (const [x, z, Y, r] of this.F) S.add(2, x, z, 0, 0, 0, r, Y - 0.5, Y + 3)
    for (const [x, z, Y, r] of this.feet) S.add(2, x, z, 0, 0, 0, max(r, 0.3), Y - 0.5, Y + 6)
    {
      const p = loc(8.6, 3.3)
      S.add(3, p[0], p[1], Math.atan2(-ST.dz, ST.dx), 0.75, 0.3, 0.02, y - 0.2, y + 1.1)
    }
    {
      const [a, b, z, Y] = this.pond
      S.line(1, a, z, b, z, Y - 5, Y - 5, Y, Y, 0.16)
    }
    for (const m of this.mouths) {
      const nx = -m.z,
        nz = m.x,
        q = (l) => [m.p.x + m.x * 0.2 + nx * l, m.p.z + m.z * 0.2 + nz * l]
      S.line(0, ...q(-6.4), ...q(6.4), m.top - 0.4, m.top - 0.4, m.top + 1.05, m.top + 1.05, 0.05)
      S.line(1, ...q(-2.5), ...q(2.5), m.p.y - 5, m.p.y - 5, m.p.y + 1, m.p.y + 1, 0.2)
    }
  }
  // one row of two seats under its bogie; x to the right, y up, the way ahead is -z, 0 is the middle between the rails
  car() {
    const g = new Geo(),
      y = -HANG,
      red = [0.62, 0.035, 0.03],
      yel = COL.yellow,
      blk = COL.dark
    for (const s of [-1, 1])
      for (const z of [-0.3, 0.3]) {
        g.box(0.12, 0.42, 0.2, s * 0.64, -0.02, z, blk)
        g.lathe(
          [
            [0.02, -0.035],
            [0.11, -0.035],
            [0.11, 0.035],
            [0.02, 0.035]
          ],
          10,
          s * 0.47,
          0.19,
          z,
          [0.1, 0.1, 0.1]
        )
        g.lathe(
          [
            [0.02, -0.03],
            [0.085, -0.03],
            [0.085, 0.03],
            [0.02, 0.03]
          ],
          10,
          s * 0.47,
          -0.17,
          z,
          [0.1, 0.1, 0.1]
        )
      }
    for (const s of [-1, 1]) g.box(0.1, 0.12, 0.84, s * 0.66, -0.2, 0, red)
    g.box(1.36, 0.12, 0.2, 0, -0.24, 0.3, red)
    g.box(1.36, 0.12, 0.2, 0, -0.24, -0.3, red)
    g.box(0.3, 0.14, 1.72, 0, -0.33, 0, red) // the long bar couples the rows
    g.hull([0, -0.62, 0.12], [0.14, 0, 0], [0, 0.26, 0.04], [0, 0, 0.12], red)
    g.box(1.62, 0.16, 0.26, 0, -0.93, 0.22, yel)
    g.box(1.5, 0.34, 0.1, 0, -1.08, 0.36, red)
    for (const s of [-1, 1]) {
      const x = s * 0.44
      g.hull([x, y + 1.02, 0.33], [0.23, 0, 0], [0, 0.6, 0.05], [0, 0, 0.05], yel)
      g.hull([x, y + 1.02, 0.27], [0.2, 0, 0], [0, 0.57, 0.05], [0, 0, 0.03], blk)
      g.hull([x, y + 0.4, 0.05], [0.22, 0, 0], [0, 0.035, 0.0], [0, 0.015, 0.25], yel)
      g.hull([x, y + 0.44, 0.05], [0.2, 0, 0], [0, 0.03, 0], [0, 0.015, 0.23], blk)
      g.box(0.1, 0.36, 0.1, x, y + 0.28, -0.12, blk)
      for (const q of [-1, 1]) g.hull([x + q * 0.225, y + 0.6, 0.12], [0.02, 0, 0], [0, 0.17, 0], [0, 0, 0.2], yel)
      g.box(0.3, 0.2, 0.09, x, y + 1.5, 0.33, blk)
      for (const q of [-1, 1])
        g.tube(
          [
            [x + q * 0.14, y + 1.52, 0.3],
            [x + q * 0.17, y + 1.56, 0.08],
            [x + q * 0.17, y + 1.42, -0.12],
            [x + q * 0.15, y + 1.1, -0.2],
            [x + q * 0.11, y + 0.72, -0.2]
          ],
          0.045,
          7,
          blk
        )
      g.tube(
        [
          [x - 0.15, y + 1.02, -0.21],
          [x + 0.15, y + 1.02, -0.21]
        ],
        0.025,
        6,
        yel
      )
      g.box(0.26, 0.16, 0.08, x, y + 0.78, -0.2, blk)
    }
    return g.build()
  }
  place() {
    const m = this.m_ || (this.m_ = new THREE.Matrix4()),
      o = this.o,
      I = this.train
    for (let k = 0; k < CARS; k++) {
      at(this.c, this.r.s + half - k * GAP, o)
      m.makeBasis(o.r, o.u, o.t.clone().negate()).setPosition(o.p)
      I.setMatrixAt(k, m)
    }
    I.instanceMatrix.needsUpdate = true
  }
  // passengers are people of people3d.js that take their place from the train
  // the town's walkers do not go through the cutting: the paths there are taken out of their net, and who is on one is set down elsewhere
  paths() {
    const P = this.folk?.()?.P,
      N = P?.net
    if (!N || !P.gr || this.shut) return
    const o = {},
      gone = (this.shut = new Set())
    for (const e of N.e) {
      if (e.p[0][0] < -1100 || e.p[0][0] > -780 || e.p[0][1] < -920 || e.p[0][1] > -600) continue
      for (let d = 0; d <= e.L; d += 1.5) {
        N.at(e, d, o)
        if (o.x < -1030 || o.x > -850 || o.z < -800 || o.z > -660) continue
        if (
          this.shift(o.x, o.z) < -0.6 ||
          (abs((o.x - ST.x) * ST.dx + (o.z - ST.z) * ST.dz) < 12 && hypot(o.x - ST.x, o.z - ST.z) < 13)
        ) {
          gone.add(e)
          break
        }
      }
    }
    const F = this.folk()
    for (const M of [N.out, P.gr, F.ride?.gr])
      for (const [k, l] of [...(M || [])])
        if (l.some((e) => gone.has(e))) {
          const q = l.filter((e) => !gone.has(e))
          if (q.length) M.set(k, q)
          else M.delete(k)
        }
    for (const c of [...P.p, ...(F.ride?.l || [])]) {
      if (gone.has(c.e)) c.e = null
      if (gone.has(c.nx)) c.nx = null
    }
  }
  guests() {
    const F = this.folk?.()
    if (!F?.still) return
    if (this.gl !== F.still) {
      this.gl = F.still
      this.gs = []
      for (let k = 0; k < CARS; k++)
        for (const x of [-0.44, 0.44]) {
          if ((k === 5 && x > 0) || (k === 8 && x < 0)) continue
          const c = {
            x: 0,
            y: 0,
            z: 0,
            a: 0,
            k_: k,
            lx: x,
            clip: 'sit',
            ph0: (k * 0.137 + x) % 0.5,
            still: true,
            bench: true,
            terr: true,
            child: k === 3 || (k === 6 && x > 0)
          }
          c.mx = (c, m) => {
            const o = (this.og ||= { p: new V3(), t: new V3(), u: new V3(), r: new V3() }),
              s = c.s,
              w = c.w
            at(this.c, this.r.s + half - k * GAP, o)
            m[0] = -o.r.x * w
            m[1] = -o.r.y * w
            m[2] = -o.r.z * w
            m[4] = o.u.x * s
            m[5] = o.u.y * s
            m[6] = o.u.z * s
            m[8] = o.t.x * w
            m[9] = o.t.y * w
            m[10] = o.t.z * w
            m[12] = o.p.x + o.r.x * x - o.u.x * (HANG - 0.02) + o.t.x * 0.0
            m[13] = o.p.y + o.r.y * x - o.u.y * (HANG - 0.02)
            m[14] = o.p.z + o.r.z * x - o.u.z * (HANG - 0.02)
            m[15] = 1
          }
          this.gs.push(c)
        }
      F.still.push(...this.gs)
    }
    const o = this.o
    for (const c of this.gs) {
      at(this.c, this.r.s + half - c.k_ * GAP, o)
      const mine = this.me && c.k_ === 0 && c.lx < 0
      c.x = o.p.x + o.r.x * c.lx - o.u.x * HANG
      c.y = (mine ? -900 : 0) + o.p.y + o.r.y * c.lx - o.u.y * HANG
      c.z = o.p.z + o.r.z * c.lx - o.u.z * HANG
      c.a = Math.atan2(-o.t.x, -o.t.z)
    }
  }
  get stands() {
    return this.st === 'load'
  }
  // ---- the use button
  offer() {
    const S = this.S,
      p = S.p
    if (this.me)
      return this.st === 'load' && this.done
        ? { t: 'park', r: this, do: 'off', s: 'get off' }
        : this.st === 'load'
          ? { t: 'park', r: this, do: 'off', s: 'get off before the start' }
          : null
    const dx = p.x - ST.x,
      dz = p.z - ST.z,
      s = dx * ST.dx + dz * ST.dz,
      l = dx * side.x + dz * side.z
    if (abs(s) > 10.6 || l < 0.6 || l > 4.9 || abs(p.y - FLOOR) > 1) return null
    if (S.snow) return { t: 'park', r: this, do: 'shut', s: 'ask about Tornado' }
    return this.st === 'load'
      ? { t: 'park', r: this, do: 'in', s: 'ride Tornado' }
      : { t: 'park', r: this, do: 'wait', s: `Tornado comes back in ${max(1, round(this.c.time - this.gone))} seconds` }
  }
  use(n) {
    const S = this.S
    if (n.do === 'shut')
      this.toast(
        'Closed for the season',
        'The rides of Särkänniemi stand still in winter. Press ' + key('N') + ' to change the season.',
        7000
      )
    if (n.do === 'in') {
      S.mode = 'park'
      this.park.on = this
      this.me = true
      this.done = false
      S.cam = 0
      this.view = 0
      S.speed = 0
      S.vy = 0
      S.climb = null
      this.look.x = 0
      this.look.y = -0.12
      this.fresh = true
      this.t = max(this.t, 4.5)
      this.t = min(this.t, 5.5)
      this.toast('Tornado', 'The seats hang under the rails. ' + key('V') + ' shows the train from outside.', 6500)
      this.sound?.bell?.(0.06, [880, 1320])
    }
    if (n.do === 'off') this.leave()
  }
  leave() {
    const S = this.S
    this.park.own?.show(null)
    this.me = false
    this.park.on = null
    S.mode = 'walk'
    S.cam = 0
    this.view = 0
    S.speed = 0
    S.vy = 0
    const [x, z] = loc(this.gate, 2.7)
    S.p.set(x, FLOOR, z)
    S.yaw = Math.atan2(-side.x, -side.z)
    S.pitch = 0
    this.quiet()
    if (this.done) this.t = max(this.t, 5)
  }
  drop() {
    this.park.own?.show(null)
    this.me = false
    this.view = 0
    this.S.cam = 0
    this.park.on = null
    this.quiet()
  } // the player went elsewhere on the map
  cycle() {
    this.view = (this.view + 1) % 3
    const S = this.S
    S.cam = this.view ? 1 : 0
    this.fresh = true
    if (this.view === 1) {
      this.look.x = 0.75
      this.look.y = -0.12
    } else {
      this.look.x = 0
      this.look.y = -0.12
    }
  }
  update(dt) {
    const S = this.S,
      r = this.r,
      shut = S.snow
    if (this.st === 'load') {
      r.v = 0
      if (!shut) this.t -= dt
      if (this.t <= 0 && !shut) {
        this.st = 'go'
        this.gone = 0
        this.done = false
        r.s = 0
        this.sound?.bell?.(this.hear() * 0.05, [660, 990])
      }
    } else {
      this.gone += dt
      let k = min(12, ceil(dt * 120))
      for (let i = 0; i < k; i++) step(this.c, r, dt / k)
      if (r.s >= this.c.L - 0.35) {
        r.s = 0
        r.v = 0
        this.st = 'load'
        this.t = 16
        this.done = true
        if (this.me)
          this.toast('Back at the station', key('E') + ' to get off, or stay seated for another round.', 6000)
      }
    }
    this.place()
    this.guests()
    this.paths()
    this.noise(dt)
  }
  hear() {
    const p = this.S.p
    return this.me ? 1 : cl(1 - hypot(p.x - ST.x, p.z - ST.z) / 120)
  }
  noise(dt) {
    const s = this.sound
    if (!s?.x || !s.lp) return
    const v = this.r.v,
      o = at(this.c, this.r.s, this.o),
      d = o.p.distanceTo(this.S.p),
      go = this.st === 'go',
      pos = [o.p.x, o.p.y, o.p.z],
      k = this.me && !this.view
    s.loop('trn_in', 'tram_roll', go && k ? cl(0.12 + v / 24, 0, 0.8) : 0, {
      rate: cl(0.6 + v / 17, 0.5, 1.9),
      cut: 700 + v * 260,
      fade: 0.2
    })
    s.loop('trn_air', 'wind_trees', go && k ? cl((v / 20) ** 1.6, 0, 1) : 0, {
      rate: 0.8 + v / 30,
      cut: 900 + v * 330,
      fade: 0.25
    })
    s.loop('trn_out', 'tram_roll', go && !k && d < 260 ? 0.95 * cl(0.15 + v / 16) : 0, {
      pos,
      ref: 16,
      roll: 1.1,
      rate: cl(0.6 + v / 16, 0.5, 1.9),
      cut: 6000,
      fade: 0.2
    })
    if (go && this.r.chain && d < 90 && (this.ck = (this.ck || 0) - dt) < 0) {
      this.ck = 0.24
      s.shot?.('steps_hard', k ? 0.16 : 0.22, { pos: k ? undefined : pos, rate: 1.9, dur: 0.07, off: 0.1, ref: 12 })
    }
    // the shouts on the drops: voices of the square, higher and short
    const i = floor((this.r.s / this.c.L) * this.c.n) % this.c.n,
      fall = go && !this.S.snow && (this.c.T[i].y < -0.45 || this.c.U[i].y < 0) && v > 7
    s.loop('trn_cry', 'crowd_square', fall && d < 200 && this.gs?.length ? (k ? 0.5 : 0.9) : 0, {
      pos: k ? undefined : pos,
      ref: 14,
      roll: 1,
      rate: 1.55,
      fade: 0.35
    })
  }
  quiet() {
    const s = this.sound
    if (s?.lp)
      for (const i of ['trn_in', 'trn_air']) s.loop(i, i === 'trn_in' ? 'tram_roll' : 'wind_trees', 0, { fade: 0.3 })
  }
  // ---- camera: the head of the left rider in the first row
  seat(out) {
    at(this.c, this.r.s + half, this.o)
    const o = this.o
    return out
      .copy(o.p)
      .addScaledVector(o.r, -0.44)
      .addScaledVector(o.u, -HANG + 1.36)
      .addScaledVector(o.t, 0.17)
  }
  turn(dt) {
    const S = this.S,
      l = this.look
    if (this.fresh) {
      this.fresh = false
      this.ly = S.yaw
      this.lp = S.pitch
    }
    const a = S.yaw - this.ly
    l.x += a - round(a / (2 * PI)) * 2 * PI
    l.y = cl(l.y + S.pitch - this.lp, -1.2, 1.2)
    if (!this.view) l.x = cl(l.x, -2.3, 2.3)
  }
  eye(cp, dt) {
    this.turn(dt)
    const S = this.S,
      l = this.look
    if (this.view === 0) {
      this.seat(cp)
      S.p.set(cp.x, cp.y - 1.6, cp.z)
    } else if (this.view === 1) {
      const o = at(this.c, this.r.s + 1, this.o),
        y = this.sy === undefined ? Math.atan2(-o.t.x, -o.t.z) : this.sy,
        h = hypot(o.t.x, o.t.z),
        w = Math.atan2(-o.t.x, -o.t.z),
        e = w - y
      this.sy = h > 0.35 ? y + (e - round(e / (2 * PI)) * 2 * PI) * (1 - exp(-dt * 1.6)) : y
      S.p.copy(o.p).addScaledVector(o.u, -1.4)
      const a = this.sy + l.x,
        D = 13,
        c = cos(l.y)
      this.vq_ = [a, l.y]
      cp.set(S.p.x + sin(a) * c * D, S.p.y - sin(l.y) * D, S.p.z + cos(a) * c * D)
      cp.y = max(cp.y, this.W.ground(cp.x, cp.z, cp.y + 2) + 0.6)
    } else {
      const o = at(this.c, this.r.s, this.o)
      S.p.copy(o.p)
      const K = FILM
      let b = K[0],
        bd = 1e9
      for (const k of K) {
        const d = hypot(k[0] - o.p.x, k[1] - o.p.z) + (k === this.kb ? -14 : 0)
        if (d < bd) {
          bd = d
          b = k
        }
      }
      this.kb = b
      cp.set(b[0], this.W.height(b[0], b[1]) + b[2], b[1])
    } // like somebody who films from the ground
  }
  aim(camera, dt) {
    const S = this.S,
      l = this.look,
      o = this.o,
      q = (this.qt ||= new THREE.Quaternion()),
      m = (this.mt ||= new THREE.Matrix4()),
      e = (this.et ||= new THREE.Euler(0, 0, 0, 'YXZ'))
    if (this.view === 0) {
      at(this.c, this.r.s + half, o)
      q.setFromRotationMatrix(m.makeBasis(o.r, o.u, o.t.clone().negate()))
      if (this.was !== 0) this.q.copy(q)
      else this.q.slerp(q, 1 - exp(-dt * 16))
      this.park.own?.show('horns', m.makeRotationFromQuaternion(this.q).setPosition(camera.position))
      camera.quaternion.copy(this.q).multiply(q.setFromEuler(e.set(l.y, l.x, 0)))
    } else if (this.view === 1) camera.rotation.set(l.y, this.sy + l.x, 0)
    else camera.lookAt(at(this.c, this.r.s, o).p)
    if (this.view) this.park.own?.show(null)
    this.was = this.view
    const f = new V3(0, 0, -1).applyQuaternion(camera.quaternion)
    S.yaw = Math.atan2(-f.x, -f.z)
    S.pitch = cl(Math.asin(cl(f.y, -1, 1)), -1.45, 1.45)
    this.ly = S.yaw
    this.lp = S.pitch
  }
  show(d) {
    const n = d < 330
    this.near.visible = this.cast.visible = n
    this.far.visible = !n
    this.train.visible = d < 900
  }
}
void sm
void sin
