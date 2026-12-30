// The lakes as a place to be: sea marks, boats at the berths of the marinas, small piers with a rowing boat, bathing places, boats out on the water, saunas that smoke,
// and in winter openings in the ice, tracks and people on it. Where things stand comes from photo/lakes/lakes.json (tools/lakes.py makes it from the maps).
// A part of the outer world (outer/index.js): shapes stand in the pools of props3d.js from the beginning, decks and hard bodies come and go with the squares.
import * as THREE from 'three'
import { KIT, MOVE, TOWER, mergeKit } from './lakekit.js'
import { Pools } from './outer/things.js'
import { dress } from './props3d.js'
import { U } from './shared.js'
import { QUAL } from './quality.js'
const LOW = QUAL.low,
  { sin, cos, min, max, abs, hypot, atan2, round, floor, PI, sqrt } = Math,
  TAU = PI * 2,
  cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
  wrap = (a) => a - round(a / TAU) * TAU
const h1 = (i, s = 0) => {
    const v = sin(i * 127.1 + s * 311.7) * 43758.5453
    return v - floor(v)
  },
  until = async (f, t = 6e4) => {
    for (; !f() && t > 0; t -= 100) await new Promise((r) => setTimeout(r, 100))
  }
import { WIND } from './motion.js'
import { ahead } from './berth.js'
const HULLS = [
    [1, 1, 1],
    [1, 0.98, 0.93],
    [0.93, 0.97, 1],
    [1, 1, 1],
    [0.9, 0.9, 0.92],
    [1, 0.95, 0.86],
    [0.82, 0.88, 0.96],
    [0.97, 1, 0.97]
  ],
  KIND = ['boat0', 'boat1', 'boat2', 'lk_yacht', 'lk_yacht2', 'lk_open', 'lk_day']
let bed_
export const beds = () =>
  (bed_ ||= fetch('photo/lakes/bed.json')
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))) // ground that must lie under water, by square; boats: berths of the squares that were wrong, [x, z, right x, z, direction] or [x, z] of a boat without room
class LakePools extends Pools {
  async make(k) {
    const D = KIT[k]
    if (!D) return super.make(k)
    const P = this.P,
      I = new THREE.Matrix4(),
      lv = [],
      f = LOW ? 0.55 : 1,
      one = (g, a, b, last) =>
        lv.push({ a, b, last, parts: [{ g, m: P.plain }], mx: I, tris: g.attributes.position.count / 3 })
    if (D.b) {
      one(mergeKit(k), 0, D.b, false)
      one(mergeKit(k, 1), D.b, D.far * f, true)
    } else one(mergeKit(k), 0, D.far * f, true)
    P.items[k] = [[1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1e9, 0, 1, 1, 1]]
    const p = P.pool(k, lv, { sh: D.sh, warm: D.warm, when: D.cold ? 0b1010 : 0 })
    await P.show(k, p)
    return true
  }
}
const at = (x, y, z, a, s = 1, t = [1, 1, 1]) => {
  const c = cos(a) * s,
    q = sin(a) * s
  return [c, 0, -q, 0, s, 0, q, 0, c, x, y, z, ...t]
}
// a closed way through points, evenly divided: its length and place and direction after d metres
class Loop {
  constructor(P, closed = true) {
    const C = new THREE.CatmullRomCurve3(
        P.map(([x, z]) => new THREE.Vector3(x, 0, z)),
        closed,
        'centripetal'
      ),
      n = max(24, round(C.getLength() / 9))
    C.arcLengthDivisions = n * 2
    C.updateArcLengths()
    this.L = C.getLength()
    this.n = n
    this.q = new Float32Array((n + 1) * 2)
    C.getSpacedPoints(n).forEach((p, i) => {
      this.q[i * 2] = p.x
      this.q[i * 2 + 1] = p.z
    })
    this.closed = closed
  }
  at(d, o) {
    const { n, q } = this
    if (this.closed) d = ((d % this.L) + this.L) % this.L
    else {
      const m = this.L * 2
      d = ((d % m) + m) % m
      o.back = d > this.L
      if (o.back) d = m - d
    }
    const f = (d / this.L) * n,
      i = min(n - 1, floor(f)),
      t = f - i,
      x = q[i * 2],
      z = q[i * 2 + 1],
      X = q[i * 2 + 2],
      Z = q[i * 2 + 3],
      j = this.closed ? (i + 1) % n : min(n - 1, i + 1),
      a0 = atan2(X - x, Z - z),
      a1 = atan2(q[j * 2 + 2] - q[j * 2], q[j * 2 + 3] - q[j * 2 + 1])
    o.x = x + (X - x) * t
    o.z = z + (Z - z) * t
    o.a = a0 + wrap(a1 - a0) * t + (o.back ? PI : 0)
    return o
  }
}
// a band laid on the ice along a way: strips [from, to, height at from, at to, colour, how solid at from, at to] across it
const band = (ways, strips) => {
  const P = [],
    C = [],
    N = [],
    I = []
  for (const w of ways) {
    const n = w.length / 2 - 1
    for (const [a, b, ya, yb, c, sa = 1, sb = 1] of strips) {
      const o = P.length / 3,
        m = hypot(b - a, yb - ya),
        nu = (ya - yb) / m,
        ny = (b - a) / m
      for (let i = 0; i <= n; i++) {
        const j = max(0, i - 1),
          k = min(n, i + 1),
          dx = w[k * 2] - w[j * 2],
          dz = w[k * 2 + 1] - w[j * 2 + 1],
          l = hypot(dx, dz) || 1,
          X = dz / l,
          Z = -dx / l,
          y = w.y
        for (const [u, h, s] of [
          [a, ya, sa],
          [b, yb, sb]
        ]) {
          P.push(
            w[i * 2] + X * u,
            y + (h > 0.1 ? 0.05 + (h - 0.05) * (0.35 + 0.95 * h1(i, u > 0 ? 3 : 8)) : h),
            w[i * 2 + 1] + Z * u
          )
          C.push(...c, s)
          N.push(X * nu, ny, Z * nu)
        }
      }
      for (let i = 0; i < n; i++) {
        const q = o + i * 2
        I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  g.setIndex(I)
  return g
}
const iceMat = () => {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    roughness: 0.62,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -6
  })
  m.customProgramCacheKey = () => 'iceway'
  m.onBeforeCompile = (s) => {
    s.uniforms.tW = U.tW
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vI;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvI=(modelMatrix*vec4(position,1.)).xz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tW; varying vec2 vI;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n{ float n_=texture2D(tW,vI*.045).b*.5+texture2D(tW,vI*.23).b*.3+texture2D(tW,vI*1.1).b*.2; diffuseColor.rgb*=.72+.56*n_; diffuseColor.a=clamp(diffuseColor.a*(1.15+(n_-.5)*1.6),0.,1.)*step(.001,diffuseColor.a); }'
      )
  }
  return m
}
export class Lakes {
  name = 'lakes'
  constructor(O) {
    this.O = O
    this.T = new Map()
    this.t = 0
    this.own = []
  }
  async wait() {
    const G = this.O.G
    G.S.lakes = this
    await until(() => ['ready', 'none'].includes(G.props3d.state) && G.solids.placed)
    const data = await fetch('photo/lakes/lakes.json')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
    if (!data || G.props3d.state !== 'ready') {
      console.warn('no lakes')
      this.J = null
      return
    }
    const J = (this.J = data),
      key = (x, z) => floor((x + 1856) / 256) + ',' + floor((z + 1632) / 256),
      T = this.T,
      put = (k, v) => {
        const c = key(v[0], v[1])
        ;(T.get(c) || T.set(c, { jetty: [], slabs: [], beach: [] }).get(c))[k].push(v)
      }
    for (const v of J.jetty) put('jetty', v)
    J.slabs.push([
      77.15, 0, -3321.5, 1567.5, -3320.2, 1567.7, -3320.4, 1569.1, -3321.7, 1568.9
    ]) /* the gangway of the ferry at Viikinsaari */
    for (const v of J.slabs) {
      let x = 0,
        z = 0,
        n = 0
      for (let i = 2; i < v.length; i += 2) {
        x += v[i]
        z += v[i + 1]
        n++
      }
      put('slabs', [x / n, z / n, v])
    }
    for (const b of J.beach) put('beach', [...b.at, b])
    // piers of the centre: it is no square that comes and goes, its decks are there for good
    for (const c of T.keys()) {
      const [ti, tj] = c.split(',').map(Number),
        t = { ti, tj, decks: [] }
      if (ti < 0 || tj < 0 || ti > 14 || tj > 11) continue
      this.add(t)
      this.O.W.patchIn([], t.decks)
      if (t.lk) this.O.scene.add(t.lk)
    }
    this.pools = new LakePools(G.props3d)
    this.stand().catch((e) => {
      this.failed = true
      console.warn('lakes', e)
    })
  }
  // everything that stands still: one row per thing in its pool
  async stand() {
    const { J, O } = this,
      R = {},
      add = (k, r) => (R[k] ||= []).push(r)
    for (const [x, z, k, n, y] of J.marks) add('lk_m' + (k === 10 && n === 'green' ? 15 : k), at(x, y, z, h1(x) * 0.6))
    J.boats.forEach((v) => {
      const [x, z, a, k, c, y] = v
      add(
        KIND[k],
        (v.r = at(
          x,
          y - (k === 2 ? 0.42 : k < 2 ? 0.12 : 0),
          z,
          k === 1 ? a + PI : a,
          1,
          k < 2 ? [1, 1, 1] : HULLS[c & 7]
        ))
      )
    })
    for (const [x, z, a, y] of J.booms) add('lk_boom', at(x, y, z, a))
    for (const [x, z, a, l, w, y] of J.jetty) {
      const s = sin(a),
        c = cos(a),
        n = max(1, round(l / 2.6)),
        g = l / n,
        q = max(1, round(w / 2)),
        h = w / q
      for (let k = 0; k < n; k++)
        for (let i = 0; i < q; i++) {
          const e = (k + 0.5) * g - l / 2,
            f = (i + 0.5) * h - (q * h) / 2
          add('deck', [c * h, 0, -s * h, 0, 1, 0, s * g, 0, c * g, x + s * e + c * f, y, z + c * e - s * f, 1, 1, 1])
        }
    }
    this.B = J.beach.map((b, i) => {
      const [x, z] = b.at,
        s = sin(b.a),
        c = cos(b.a),
        P = (f, u) => [x + s * f + c * u, z + c * f - s * u]
      if (b.hut) add(i % 3 ? 'lk_hut' : 'lk_hut2', at(b.hut[0], b.hut[3], b.hut[1], b.hut[2]))
      if (b.lad) add('lk_lad', at(b.lad[0], b.lad[3], b.lad[1], b.lad[2]))
      if (b.tower) add('lk_tower', at(b.tower[0], b.lv, b.tower[1], b.tower[2]))
      // rg: place of the ring where the usual one is wet or in a house, 0: none; f: how far out the buoys lie, no: buoys that would lie on land; nf: too shallow for the raft
      if (b.rg !== 0) {
        const [rx, rz] = b.rg || P(-3.5, b.w * 0.34)
        add('lk_ring', at(rx, this.O.W.height(rx, rz) || b.lv + 0.4, rz, b.a + PI, 1))
        b.ring = [rx, rz, R.lk_ring.at(-1)]
      }
      for (let k = -4; k <= 4; k++) {
        if (b.no?.includes(k)) continue
        const [u, v] = P(b.f || 30, (k / 4) * b.w * 0.62)
        add('lk_buoy', at(u, b.lv, v, 0))
      }
      if (b.w > 26 && !b.tower && !b.nf) {
        const [u, v] = P((b.f || 30) - 6, b.w * 0.2)
        add('lk_float', at(u, b.lv, v, b.a))
      }
      return { b, P, i }
    })
    for (const [x, z, a, y] of J.hole) add('lk_hole', at(x, y, z, a))
    for (const [x, z, n, y] of J.fish)
      for (let i = 0; i < n; i++) {
        const [u, v, a] = this.spot(x, z, i)
        add('lk_fish', at(u, y + 0.02, v, a))
      }
    J.sauna.forEach((s) => add('lk_chim', at(s[0], 1e9, s[1], 0)))
    const pv = J.pavil
    if (pv) add('lk_pavil', at(pv[0], pv[3], pv[1], pv[2]))
    if (J.resto) add('lk_resto', at(J.resto[0], J.resto[3], J.resto[1], J.resto[2]))
    this.rows = R
    this.at = {}
    const G = O.G
    for (const k in R) {
      if (!(await this.pools.need(k))) {
        console.warn('lakes: no', k)
        continue
      }
      this.at[k] = this.pools.put(k, R[k])
      R[k].forEach((r, i) => (r.i = this.at[k][i]))
      G.props3d.force = true
      await O.pause?.()
    }
    // The hulls live in global pools. Keep their interaction and collision
    // records alive too, even when the berth streams out during a voyage.
    for (const v of J.boats) if (v.r.i !== undefined) this.register(KIND[v[3]], v.r, v.r.i)
    await this.fleet()
    this.up1 = true
  }
  spot(x, z, i) {
    const a = i * 2.4 + h1(x),
      d = 5 + i * 3.4
    return [x + cos(a) * d, z + sin(a) * d, h1(x, i) * TAU]
  }
  // ---- squares
  add(t) {
    const Q = this.T.get(t.ti + ',' + t.tj)
    if (!Q || !this.J) return
    const deck = (x, z, a, l, w, y) => {
      const s = sin(a),
        c = cos(a),
        u = l / 2,
        v = w / 2
      t.decks.push([
        0,
        0,
        y + 0.645,
        x + c * v + s * u,
        z - s * v + c * u,
        x - c * v + s * u,
        z + s * v + c * u,
        x - c * v - s * u,
        z + s * v - c * u,
        x + c * v - s * u,
        z - s * v - c * u
      ])
    }
    for (const [x, z, a, l, w, y] of Q.jetty) deck(x, z, a, l, w, y)
    for (const [, , v] of Q.slabs) t.decks.push([0, 0, v[0] + 0.7, ...v.slice(2)])
    for (const [, , b] of Q.beach)
      if (b.tower) {
        const [x, z, a] = b.tower,
          s = sin(a),
          c = cos(a),
          w = TOWER.w / 2,
          ring = (z0, z1, W) =>
            [
              [W, z1],
              [-W, z1],
              [-W, z0],
              [W, z0]
            ].flatMap(([u, v]) => [x + c * u + s * v, z - s * u + c * v])
        t.decks.push(
          [0, 0, b.lv + 0.62, ...ring(-4.95, 2.1, 1.6)],
          [0, 0, b.lv + TOWER.top[2], ...ring(TOWER.top[0], TOWER.top[1], w)]
        )
        {
          const [z0, z1, y0, y1] = TOWER.stair,
            k = (y1 - y0) / (z1 - z0)
          t.decks.push([s * k, c * k, b.lv + y0 - k * z0 - s * k * x - c * k * z, ...ring(z0, z1 + 0.05, w)])
        }
      }
    const pv = this.J.pavil
    if (pv && floor((pv[0] + 1856) / 256) === t.ti && floor((pv[1] + 1632) / 256) === t.tj) {
      const [x, z, a, y] = pv,
        s = sin(a),
        c = cos(a),
        R = (u0, u1, v0, v1) =>
          [
            [u1, v1],
            [u0, v1],
            [u0, v0],
            [u1, v0]
          ].flatMap(([u, v]) => [x + c * u + s * v, z - s * u + c * v])
      t.decks.push(
        [0, 0, y + 0.395, ...R(-13.2, 13.2, -9.4, 9.4)],
        [0, 0, y + 0.2, ...R(-3.2, 3.2, -10, -9.4)],
        [0, 0, y + 0.05, ...R(-3.2, 3.2, -10.6, -10)],
        [0, 0, y + 0.87, ...R(-3.2, 3.2, 5.5, 8.9)]
      )
    }
    if (Q.slabs.length) {
      const g = this.slab(Q.slabs)
      t.lk = new THREE.Mesh(g, (this.sm ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })))
      t.lk.receiveShadow = t.lk.castShadow = true
    }
  }
  slab(L) {
    const P = [],
      C = []
    for (const [, , v] of L) {
      const p = []
      for (let i = 2; i < v.length; i += 2) p.push(new THREE.Vector2(v[i], v[i + 1]))
      if (THREE.ShapeUtils.area(p) < 0) p.reverse()
      const y = v[0] + 0.69,
        c = v[1] ? [0.2, 0.196, 0.186] : [0.2, 0.185, 0.165]
      for (const t of THREE.ShapeUtils.triangulateShape(p, []))
        for (const i of [t[0], t[2], t[1]]) {
          P.push(p[i].x, y, p[i].y)
          C.push(...c)
        }
      p.forEach((a, i) => {
        const b = p[(i + 1) % p.length]
        for (const [q, h] of [
          [a, y],
          [b, y - 1.4],
          [b, y],
          [a, y],
          [a, y - 1.4],
          [b, y - 1.4]
        ]) {
          P.push(q.x, h, q.y)
          C.push(c[0] * 0.7, c[1] * 0.7, c[2] * 0.7)
        }
        for (const [q, h] of [
          [a, y],
          [b, y],
          [b, y - 1.4],
          [a, y],
          [b, y - 1.4],
          [a, y - 1.4]
        ]) {
          P.push(q.x, h, q.y)
          C.push(c[0] * 0.7, c[1] * 0.7, c[2] * 0.7)
        }
      })
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3))
    g.computeVertexNormals()
    return g
  }
  show(t) {
    const Q = this.T.get(t.ti + ',' + t.tj)
    if (!Q || !this.J) return
    if (t.lk) this.O.scene.add(t.lk)
    const S = this.O.G.solids,
      ids = (t.lkS = [])
    S.log = ids
    for (const [, , b] of Q.beach) {
      if (b.hut) {
        const w = b.hutw || 1.1
        S.add(3, b.hut[0], b.hut[1], b.hut[2], w, 0.85, 0.05, b.hut[3] - 0.5, b.hut[3] + 2.3, 0)
      }
      if (b.ring) {
        const y = this.O.W.height(b.ring[0], b.ring[1])
        if (y > 0) {
          b.ring[2][10] = y
          const p = this.O.G.props3d.pools.lk_ring,
            i = b.ring[2].i
          if (p && i !== undefined) p.M[i * 12 + 10] = y
        }
      }
    }
    const rs = this.J.resto
    if (rs && floor((rs[0] + 1856) / 256) === t.ti && floor((rs[1] + 1632) / 256) === t.tj)
      for (const [x0, x1, z0, z1, h] of [
        [-8.4, 7, -9.5, 11, 11],
        [4, 10.4, -18.6, -1.7, 4],
        [-11.6, 9.4, 10.7, 14.8, 4]
      ])
        S.add(
          3,
          rs[0] + (x0 + x1) / 2,
          rs[1] + (z0 + z1) / 2,
          0,
          (x1 - x0) / 2,
          (z1 - z0) / 2,
          0.05,
          rs[3] - 2,
          rs[3] + h,
          0
        )
    S.log = null
  }
  register(k, e, i) {
    const { props3d: P, solids, S } = this.O.G
    const ref = { P, k, i, hide: !!S.snow }
    solids.furn(k, e[9], e[10], e[11], Math.atan2(e[6], e[8]), ref)
    return ref
  }
  // Promote the moving hull to a persistent slot only after a successful launch.
  take(f) {
    f.taken = true
    f.D = 1e9
    const e = at(f.x, f.y - (f.model === 'boat0' ? 0.12 : 0), f.z, f.a)
    return this.register(f.model, e, this.pools.put(f.model, [e])[0])
  }
  hide(t) {
    t.lk?.removeFromParent()
    t.lk?.geometry.dispose()
    t.lk = null
    for (const i of t.lkS || []) this.O.G.solids.drop(i)
    t.lkS = null
  }
  // ---- what moves: boats on their rounds, bathers
  async fleet() {
    const J = this.J,
      W = this.O.W,
      mk = (k, n) => {
        const g = k.startsWith('lk_') ? mergeKit(k) : MOVE[k](),
          m = new THREE.InstancedMesh(
            g,
            dress(this.O.G.props3d.plain.clone(), new THREE.Vector4(0, 2400, 1, 60), { aE: true, tint: true }),
            max(1, n)
          )
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max(1, n) * 3).fill(1), 3)
        m.frustumCulled = false
        m.castShadow = true
        m.receiveShadow = true
        m.count = 0
        m.visible = false
        m.matrixAutoUpdate = false
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        this.O.scene.add(m)
        return m
      }
    const F = [] // known to the others (transport.js) when it is complete
    const put = async (L, kinds, v0, v1, len, beam) => {
      for (const [i, P] of L.entries()) {
        if (i % 4 === 3) await this.O.pause?.()
        const w = new Loop(P)
        F.push({
          w,
          k: kinds,
          v: v0 + (v1 - v0) * h1(i, 3),
          d0: h1(i, 7) * w.L,
          y: W.water(P[0][0], P[0][1]),
          len,
          beam,
          id: F.length,
          x: 0,
          z: 0,
          a: 0,
          D: 1e9
        })
      }
    }
    await put(
      J.sail.filter((_, i) => i % 3),
      ['sail0', 'sail1'],
      2,
      3.2,
      9.2,
      3
    )
    await put(
      J.sail.filter((_, i) => i % 3 === 0),
      ['day0', 'day1'],
      1.7,
      2.6,
      7.4,
      2.5
    )
    await put(J.motor, ['motor'], 6, 9.5, 5.2, 2.05)
    await put(J.row, ['row'], 0.8, 1.2, 4.5, 1.5)
    for (const f of F) if (!(f.y > 0)) f.y = f.w.q[1] < -560 ? 95.4 : 77.15
    const models = { sail0: 'lk_yacht', day0: 'lk_yacht2', motor: 'lk_open', row: 'boat0' }
    for (const f of F) f.model = models[f.k[0]]
    this.M = {}
    const n = {}
    for (const f of F) for (const k of f.k) n[k] = (n[k] || 0) + 1
    for (const k in n) {
      this.M[k] = mk(k, n[k])
      await this.O.pause?.()
    }
    for (const k of ['lk_sw0', 'lk_sw1', 'lk_sw2']) this.M[k] = mk(k, 24)
    const NB = (this.nb = LOW ? 4 : 10),
      NS = (this.ns = 18),
      g = new THREE.BufferGeometry(),
      I = []
    this.wp = new Float32Array(NB * (NS + 1) * 9)
    this.wa = new Float32Array(NB * (NS + 1) * 9)
    for (let b = 0; b < NB; b++)
      for (let i = 0; i < NS; i++)
        for (let k = 0; k < 2; k++) {
          const a = (b * (NS + 1) + i) * 3 + k
          I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4)
        }
    g.setAttribute('position', new THREE.BufferAttribute(this.wp, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('q', new THREE.BufferAttribute(this.wa, 3).setUsage(THREE.DynamicDrawUsage))
    g.setIndex(I)
    const bt = this.O.G.S.boat
    this.wm = bt.wm.clone()
    this.wk = new THREE.Mesh(g, this.wm)
    this.wk.frustumCulled = false
    this.wk.renderOrder = 3
    this.wk.visible = false
    this.O.scene.add(this.wk)
    this.F = F
  }
  held(f, S) {
    const w = f.len * 0.33,
      b = S.mount,
      gap = 4 + f.len * 0.5
    if (b && !b.land && ahead(f, b, f.len, w, b.L, b.W) < gap) return true
    for (const o of [S.ferry, S.boat])
      if (o?.ready && !o.manual && ahead(f, o, f.len, w, 27, 5.6) < gap + 6) return true
    for (const o of this.F)
      if (o.id < f.id && o.D < 900 && !o.taken && ahead(f, o, f.len, w, o.len, o.len * 0.33) < gap) return true
    return false
  }
  folk(on, D) {
    // crews and bathers: standing people whose places are renewed each picture
    const F = this.O.G.crowd.folk
    if (!F?.still) return
    const near = this.F.filter((f) => f.D < 190 && f.k[0] !== 'x').slice(0, 6)
    if (this.gl !== F.still) {
      this.gl = F.still
      for (const f of this.F) f.crew = null
    }
    for (const f of this.F) {
      const want = on && near.includes(f)
      if (want && !f.crew) {
        const P =
          f.k[0] === 'row'
            ? [[0, -0.07, 0.35, PI]]
            : f.k[0] === 'motor'
              ? [
                  [0.42, 0.18, -0.2, 0],
                  [-0.42, 0.18, -0.2, 0]
                ]
              : [
                  [-0.62, (0.62 * f.len) / 9.2, -f.len * 0.3, 0.5],
                  [0.62, (0.62 * f.len) / 9.2, -f.len * 0.2, -0.6]
                ]
        f.crew = P.map(([u, h, v, b], i) => ({
          x: 0,
          y: 0,
          z: 0,
          a: 0,
          clip: 'sit',
          bench: true,
          still: true,
          terr: true,
          ph0: h1(f.id, i) * 0.6,
          u,
          h,
          v,
          b
        }))
        F.still.push(...f.crew)
      } else if (!want && f.crew) {
        for (const c of f.crew) c.dup = true
        const gone = new Set(f.crew),
          S = F.still
        let n = 0
        for (const c of S) if (!gone.has(c)) S[n++] = c
        S.length = n
        f.crew = null
      }
      if (f.crew)
        for (const c of f.crew) {
          const s = sin(f.a),
            q = cos(f.a)
          c.x = f.x + q * c.u + s * c.v
          c.z = f.z - s * c.u + q * c.v
          c.y = f.y + c.h
          c.a = f.a + PI + c.b
        }
    }
    void D
  }
  update(p, v, dt) {
    if (!this.up1) return
    const S = this.O.G.S,
      cam = this.O.cam.position,
      T = S.time,
      snow = S.snow > 0.5,
      bad = S.weather === 2,
      n = {},
      m = (this.mx ||= new THREE.Matrix4()),
      e = (this.e ||= new THREE.Euler(0, 0, 0, 'YXZ')),
      q = (this.q ||= new THREE.Quaternion()),
      pos = (this.ps ||= new THREE.Vector3()),
      one = (this.one ||= new THREE.Vector3(1, 1, 1)),
      near = []
    const put = (k, x, y, z, a, px, r, sc) => {
      const M = this.M[k],
        i = n[k] || 0
      if (i >= M.instanceMatrix.count) return
      n[k] = i + 1
      M.setMatrixAt(i, m.compose(pos.set(x, y, z), q.setFromEuler(e.set(px, a, r)), sc || one))
    }
    const night = S.hour < 6 || S.hour > 22.5
    if (!snow && !night)
      for (const f of this.F) {
        const sail = f.k.length > 1
        if (f.taken || (bad && !sail && f.id % 2)) {
          f.D = 1e9
          continue
        }
        f.w.at(f.d0 + T * f.v, f)
        f.D = hypot(f.x - cam.x, f.z - cam.z)
        if (f.D > 2400) continue
        // waits while the player's boat, the ferry, the cruise or another boat is before its bow
        if (f.D < 900 && this.held(f, S)) {
          f.d0 -= f.v * dt
          f.w.at(f.d0 + T * f.v, f)
        }
        const wx = sin(WIND) * cos(f.a) - cos(WIND) * sin(f.a),
          bob = sin(T * 1.1 + f.id) * 0.04,
          side = wx > 0 ? 1 : 0
        put(
          f.k[sail ? side : 0],
          f.x,
          f.y + bob + (f.k[0] === 'motor' ? 0.1 : 0),
          f.z,
          f.a,
          f.k[0] === 'motor' ? -0.07 + 0.015 * sin(T * 3 + f.id) : 0.012 * sin(T * 0.9 + f.id),
          sail ? -wx * (0.2 + 0.04 * sin(T * 0.5 + f.id)) : 0.03 * sin(T * 1.3 + f.id)
        )
        if (f.D < 700 && f.k[0] !== 'row') near.push(f)
      }
    else for (const f of this.F) f.D = 1e9
    this.wake(
      near.sort((a, b) => a.D - b.D),
      T
    )
    this.folk(!snow && !night, 0)
    // bathers in the water on a summer's day
    if (!snow && !bad && S.hour > 8.5 && S.hour < 21.5)
      for (const { b, P, i } of this.B) {
        const d = hypot(b.at[0] - cam.x, b.at[1] - cam.z)
        if (d > 190) continue
        const N = 3 + floor(h1(i, 1) * 5) + (b.n ? 2 : 0)
        for (let k = 0; k < N; k++) {
          const r = 1.5 + 4 * h1(i, k + 9),
            w = ((0.35 + 0.2 * h1(k, i)) / r) * (k & 1 ? 1 : -1),
            u = T * w + k * 2,
            [x, z] = P(11 + 15 * h1(i, k + 30), (h1(i, k + 60) - 0.5) * b.w),
            X = x + cos(u) * r,
            Z = z + sin(u) * r
          if (this.O.W.height(X, Z) < b.lv - 0.75)
            put('lk_sw' + (k % 3), X, b.lv - 0.05 + 0.035 * sin(T * 2 + k), Z, atan2(-sin(u) * w, cos(u) * w), -0.12, 0)
        }
      }
    for (const k in this.M) {
      const M = this.M[k],
        c = n[k] || 0
      M.count = c
      M.visible = c > 0
      if (c) {
        M.instanceMatrix.clearUpdateRanges()
        M.instanceMatrix.addUpdateRange(0, c * 16)
        M.instanceMatrix.needsUpdate = true
      }
    }
    if (!snow) {
      // who stands on the piers and on the diving tower
      const L = []
      if (!bad && S.hour > 9 && S.hour < 21)
        for (const { b, i } of this.B) {
          if (!b.lad || hypot(b.at[0] - cam.x, b.at[1] - cam.z) > 170) continue
          const on = (q, u, v, h, a, c, k) => {
              const s = sin(q[2]),
                o = cos(q[2])
              L.push(['p' + i + '_' + k, q[0] + o * u + s * v, h, q[1] - s * u + o * v, q[2] + a, c])
            },
            y = b.lad[3] + 0.645
          on(b.lad, 0.6, -1.4, y, PI + 0.3, 'idle2', 0)
          if (h1(i, 2) < 0.6) on(b.lad, -0.55, -3.1, y, 0.8, 'chat', 1)
          if (h1(i, 2) < 0.6) on(b.lad, 0.1, -3.9, y, 0.8 + PI, 'chat', 2)
          if (b.tower) {
            on(b.tower, 0.05, 0.9, b.lv + 3.2, PI, 'hip', 3)
            on(b.tower, -0.9, -3.4, b.lv + 0.62, PI * 0.6, 'wait', 4)
          }
        }
      const pv = this.J.pavil
      if (pv && S.hour > 13 && S.hour < 23.5 && hypot(pv[0] - cam.x, pv[1] - cam.z) < 170) {
        // couples turn round the floor, four play on the stage
        for (let i = 0; i < (LOW ? 4 : 9); i++) {
          const u = -T * (0.13 + 0.03 * h1(i)) + (i / 9) * TAU,
            r = i % 3 ? 1 : 0.55,
            X = pv[0] + cos(u) * 8.6 * r,
            Z = pv[1] - 2 + sin(u) * 4.6 * r,
            w = T * 0.9 * (i & 1 ? 1 : -1) + i
          for (const s of [0, 1])
            L.push([
              'd' + i + s,
              X + sin(w + s * PI) * 0.27,
              pv[3] + 0.395,
              Z + cos(w + s * PI) * 0.27,
              w + s * PI,
              s ? 'walk2' : 'walk'
            ])
        }
        for (let i = 0; i < 4; i++)
          L.push([
            'm' + i,
            pv[0] - 2.2 + i * 1.45,
            pv[3] + 0.87,
            pv[1] + 7.4 - 0.5 * (i & 1),
            0.15 * (1.5 - i),
            i === 1 ? 'chat' : i === 2 ? 'hip' : 'idle2'
          ])
      }
      this.people(L)
    }
    this.smoke(cam, dt)
    this.winter(snow, cam, T)
  }
  wake(L, T) {
    const { nb, ns, wp, wa } = this
    this.wk.visible = L.length > 0
    if (!L.length) return
    this.wm.uniforms.t.value = T
    this.wm.uniforms.k.value = 0.05 + 0.9 * (1 - min(1, abs(this.O.G.S.hour - 13) / 9))
    const o = (this.oo ||= {})
    for (let b = 0; b < nb; b++) {
      const f = L[b],
        st = f ? (f.k[0] === 'motor' ? 0.7 : 0.9) : 0
      for (let i = 0; i <= ns; i++) {
        const j = (b * (ns + 1) + i) * 9
        if (!f) {
          for (let c = 0; c < 9; c++) {
            wp[j + c] = c % 3 === 1 ? -99 : 0
            wa[j + c] = 0
          }
          continue
        }
        const age = i * st
        f.w.at(f.d0 + (T - age) * f.v - f.len * 0.42, o)
        const w = f.beam * 0.4 + age * min(0.62, f.beam * 0.24),
          X = cos(o.a),
          Z = -sin(o.a),
          ev = i === ns ? 0 : cl(f.v / 5) * (f.k.length > 1 ? 0.75 : 1)
        for (let c = 0; c < 3; c++) {
          const s = c - 1,
            h = j + c * 3
          wp[h] = o.x + X * w * s
          wp[h + 1] = f.y + 0.05
          wp[h + 2] = o.z + Z * w * s
          wa[h] = s
          wa[h + 1] = age / (ns * st)
          wa[h + 2] = ev
        }
      }
    }
    const A = this.wk.geometry.attributes
    A.position.needsUpdate = A.q.needsUpdate = true
  }
  // ---- saunas: smoke from the chimney, all day long in winter, from noon on in summer
  smoke(cam, dt) {
    const G = this.O.G,
      S = G.S,
      w = G.wreck
    if (w?.state !== 'ready' || !w.puffs || !(S.snow || (S.hour > 11 && S.hour < 23))) return
    let k = 0
    for (const s of this.J.sauna) {
      if (hypot(s[0] - cam.x, s[1] - cam.z) > 320 || k++ > 3) continue
      if ((s.t = (s.t || 0) - dt) > 0) continue
      s.t = 0.42
      if (s.y === undefined) {
        const h = this.O.W.house(s[0], s[1], s[3] + 1.5)
        if (!h) continue
        s.y = h[0]
        const i = this.at.lk_chim?.[this.J.sauna.indexOf(s)],
          p = G.props3d.pools.lk_chim
        if (p && i !== undefined) {
          p.M[i * 12 + 10] = s.y
          G.props3d.force = true
        }
      }
      const y = s.y + 1.15,
        T = w.T,
        E = T + 6 + 3 * Math.random(),
        c = S.snow ? 0.62 : 0.8
      w.puffs.add(
        s[0],
        y,
        s[1],
        T,
        sin(WIND) * 2.2 + (Math.random() - 0.5) * 0.6,
        2 + Math.random() * 0.8,
        cos(WIND) * 2.2 + (Math.random() - 0.5) * 0.6,
        E,
        c,
        c,
        c * 1.02,
        S.snow ? 0.7 : 0.5,
        0.4,
        2.6 + Math.random() * 1.2,
        y - 30,
        3 + Math.random() * 0.99,
        E
      )
    }
  }
  // ---- winter: tracks on the ice, who fishes, skis and skates
  winter(snow, cam, T) {
    if (!snow) {
      if (this.ice) this.ice.visible = false
      return
    }
    const J = this.J,
      W = this.O.W
    if (!this.ice) {
      const lev = (w) => {
          w.y = w[1] < -560 && w[0] > -9000 && w.lv === undefined ? 95.4 : 77.15
          return w
        },
        ski = J.ski.map(lev),
        road = J.iceway.map(lev),
        sk = J.skate.map((w) => {
          const v = w.slice(1)
          v.y = w[0]
          v.push(v[0], v[1])
          return v
        })
      this.sw = {
        ski: ski.map((w) => new Loop(pairs(w), false)),
        sk: sk.map((w) => new Loop(pairs(w.slice(0, -2)), true))
      }
      this.sw.ski.forEach((l, i) => (l.y = ski[i].y))
      this.sw.sk.forEach((l, i) => (l.y = sk[i].y))
      for (const l of [...this.sw.ski, ...this.sw.sk]) l.y += 0.03
      const SN = [0.72, 0.77, 0.84],
        GR = [0.36, 0.42, 0.52],
        IC = [0.3, 0.38, 0.44],
        geo = [
          band(ski, [
            [-3.4, -2.6, 0.045, 0.05, SN, 0, 0.75],
            [-2.6, 3.2, 0.05, 0.05, SN, 0.75, 0.75],
            [3.2, 3.9, 0.05, 0.045, SN, 0.75, 0],
            ...[1.5, 1.74, 2.7, 2.94].map((x) => [x, x + 0.09, 0.055, 0.055, GR, 0.8, 0.8])
          ]),
          band(road, [
            [-3.6, 3.6, 0.05, 0.05, IC, 0.75, 0.75],
            [-6.4, -5, 0.02, 0.3, SN, 0, 1],
            [-5, -4.5, 0.3, 0.3, SN],
            [-4.5, -3.5, 0.3, 0.05, SN, 1, 0.3],
            [3.5, 4.5, 0.05, 0.3, SN, 0.3, 1],
            [4.5, 5, 0.3, 0.3, SN],
            [5, 6.4, 0.3, 0.02, SN, 1, 0],
            ...[-1.7, 0.8].map((x) => [x, x + 0.9, 0.055, 0.055, SN, 0.35, 0.35])
          ]),
          band(sk, [
            [-2.8, 2.8, 0.05, 0.05, [0.13, 0.19, 0.23], 0.78, 0.78],
            [-4.2, -3.3, 0.03, 0.2, SN, 0, 1],
            [-3.3, -2.6, 0.2, 0.05, SN, 1, 0.2],
            [2.6, 3.3, 0.05, 0.2, SN, 0.2, 1],
            [3.3, 4.2, 0.2, 0.03, SN, 1, 0]
          ])
        ]
      this.ice = new THREE.Group()
      const m = iceMat()
      for (const g of geo) {
        const o = new THREE.Mesh(g, m)
        o.receiveShadow = true
        o.renderOrder = 3
        o.frustumCulled = false
        this.ice.add(o)
      }
      this.O.scene.add(this.ice)
    }
    this.ice.visible = true
    const L = [],
      o = {}
    J.fish.forEach(([x, z, n, y], j) => {
      if (hypot(x - cam.x, z - cam.z) < 190)
        for (let i = 0; i < n; i++) {
          const [u, v, a] = this.spot(x, z, i)
          L.push(['f' + j + i, u - sin(a) * 0.02, y + 0.04, v - cos(a) * 0.02, a + PI, 'sit'])
        }
    })
    for (const [k, V, clip, gap] of [
      ['ski', 2.9, 'walk2', 260],
      ['sk', 4.6, 'pocket', 170]
    ])
      this.sw[k].forEach((l, j) => {
        const N = min(16, max(2, floor((l.L * (k === 'ski' ? 2 : 1)) / gap))),
          len = l.L * (k === 'ski' ? 2 : 1)
        for (let i = 0; i < N; i++) {
          const v = V * (0.8 + 0.4 * h1(i, j + 5))
          o.back = false
          l.at((i / N) * len + v * T, o)
          const f = o.back ? -1 : 1,
            off = k === 'ski' ? 2.2 * (o.back ? 0.3 : 1) : -1 + 2 * h1(i, j),
            sw = k === 'sk' ? 0.35 * sin(T * 2.2 + i) : 0,
            a = o.a - (o.back ? PI : 0),
            x = o.x + cos(a) * (off + sw),
            z = o.z - sin(a) * (off + sw)
          if (hypot(x - cam.x, z - cam.z) < 200)
            L.push([k + j + '_' + i, x, l.y + 0.05, z, a + (f < 0 ? 0 : PI) + sw * 0.8, clip])
        }
      })
    this.people(L)
  }
  people(L) {
    const F = this.O.G.crowd.folk
    if (!F?.still) return
    const W = (this.wf ||= new Map())
    if (this.wl !== F.still) {
      this.wl = F.still
      W.clear()
    }
    const on = new Set()
    for (const [k, x, y, z, a, clip] of L.slice(0, LOW ? 12 : 40)) {
      on.add(k)
      let c = W.get(k)
      if (!c) {
        c = { still: true, clip, bench: clip === 'sit', ph0: h1(W.size, 4) * 0.6 }
        W.set(k, c)
        F.still.push(c)
      }
      c.x = x
      c.y = y
      c.z = z
      c.a = a
    }
    let gone = null
    for (const [k, c] of W)
      if (!on.has(k)) {
        c.dup = true
        ;(gone ||= new Set()).add(c)
        W.delete(k)
      }
    if (gone) {
      const S = F.still
      let n = 0
      for (const c of S) if (!gone.has(c)) S[n++] = c
      S.length = n
    }
  }
}
const pairs = (w) => {
  const o = []
  for (let i = 0; i + 1 < w.length; i += 2) o.push([w[i], w[i + 1]])
  return o
}
void U
void sqrt
