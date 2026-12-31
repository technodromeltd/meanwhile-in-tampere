// Furniture, signs, paint, kerbs, fences, stones and dead wood of the outer tiles, and what one bumps into (t.life). Everything goes into the pools, lists and
// draw calls of the centre (props3d.js, marks.js, kerbs.js, solids.js): a tile brings rows, not meshes. Own meshes: fences, name plates, power lines, only when near.
import * as THREE from 'three'
import { U } from '../shared.js'
import { DISTANCE, QUAL } from '../quality.js'
import { pause } from '../gpuq.js'
import { prime } from '../texgpu.js'
import { until, view, ns, rnd, green } from './trees.js'
import { LAMPS } from '../lamps.js'
import { MODEL, FACES, shape, faces, faceOf } from './models.js'
import { natural } from './nature.mat.js'
const LOW = QUAL.low,
  KF = LOW ? 0.55 : 1,
  { sin, cos, floor, min, max, abs, hypot, atan2, round, PI, ceil } = Math,
  DEAD = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1e9, 0, 1, 1, 1],
  WARM = /^(boat|parasol|terrace|scooter|sqp|sun_|tent|van|pot$|lines$|tramp$|carpet$)/
// names of yards.json that are not the name of a model (yards.js)
const NAMES = {
    grill: () => ['bbq', {}],
    bin4: (v) => ['bin4_' + [0, 1, 2, 3, 4, 5, 5, 5][v[3] | 0], {}],
    bin6: (v) => ['bin6_' + ({ 2: 0, 3: 1, 4: 2 }[v[3]] ?? 3), {}],
    rock: (v, i) => [i & 1 ? 'rock_b' : 'rock', { s: v[3] || 1 }],
    grit: (v, i) => [i % 3 ? 'grit' : 'grit_b', {}],
    flaga: () => ['flag', {}],
    flagb: () => ['flag', {}]
  },
  JOIN = ['bike', 'rack', 'bench', 'bin', 'scooter']
const near2 = (t, p) => hypot(max(t.x0 - p.x, p.x - t.x0 - 256, 0), max(t.z0 - p.z, p.z - t.z0 - 256, 0))
// pools of props3d.js with free places
export class Pools {
  constructor(P) {
    this.P = P
    this.free = {}
    this.base = {}
    this.wait = {}
  }
  async need(k) {
    const P = this.P
    if (P.pools[k]) return true
    return (this.wait[k] ||= this.make(k).catch((e) => {
      console.warn('outer model', k, e)
      return false
    }))
  }
  async make(k) {
    const P = this.P,
      I = new THREE.Matrix4()
    let lv,
      o = {}
    if (k.startsWith('sign_')) {
      const c = k.slice(5),
        f = FACES.indexOf(c),
        src = P.pools.sign_C32_40?.lv[0]
      if (f < 0 || !src) return false
      const F = src.parts.find((q) => q.m.map) || src.parts[0],
        m = (this.fm ||= Object.assign(F.m.clone(), { map: faces(), name: 'sign' })),
        wide = c[0] === 'E',
        g = faceOf(F.g, f, wide),
        back = src.parts.filter((q) => q !== F)
      let mx = src.mx
      if (wide) mx = I
      lv = [
        {
          a: 0,
          b: 190 * KF,
          last: true,
          parts: [
            { g, m },
            ...(wide
              ? [{ g: new THREE.PlaneGeometry(1.2, 0.42).rotateY(PI).translate(0, 0, 0.05), m: back[0]?.m || m }]
              : back)
          ],
          mx,
          tris: 40
        }
      ]
    } else {
      const M = MODEL[k]
      if (!M) {
        ;(this.miss ||= new Set()).add(k)
        return false
      }
      const g = shape(k)
      o = { sh: M.sh }
      let m = P.plain
      if (/^(rock|log|stump|snag|deck|pole$)/.test(k))
        m = this.rough ||= Object.assign(P.plain.clone(), { roughness: 0.93, metalness: 0 })
      lv = [{ a: 0, b: M.far * KF, last: true, parts: [{ g, m }], mx: I, tris: g.attributes.position.count / 3 }]
    }
    P.items[k] = [DEAD.slice()]
    const p = P.pool(k, lv, o)
    for (const l of p.lv) for (const q of l.ms) natural(q.material, k)
    await P.show(k, p)
    return true
  }
  grow(p, cap) {
    const up = (a, w) => {
      const b = new Float32Array(cap * w)
      b.set(a)
      return b
    }
    p.M = up(p.M, 12)
    p.C = up(p.C, 3)
    for (const l of p.lv) {
      l.cap = cap
      l.im = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16).setUsage(THREE.DynamicDrawUsage)
      if (l.ic) l.ic = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage)
      for (const m of l.ms) {
        m.instanceMatrix = l.im
        if (l.ic) m.instanceColor = l.ic
      }
      if (l.sh) l.sh.instanceMatrix = l.im
      l.sum = null
    }
  }
  // rows of one kind: gives their places
  put(k, rows) {
    const P = this.P,
      p = P.pools[k],
      it = P.items[k],
      own = [],
      fr = (this.free[k] ||= []),
      need = p.n + max(0, rows.length - fr.length)
    if (need * 12 > p.M.length) this.grow(p, ceil(need * 1.3) + 32)
    const big = (v) => max(hypot(v[0], v[1], v[2]), hypot(v[6], v[7], v[8])),
      b = (this.base[k] ??=
        p.R /
        max(
          1,
          it.reduce((s, v) => (v[10] > 1e8 ? s : max(s, big(v))), 1)
        ))
    for (const v of rows) {
      const i = fr.length ? fr.pop() : p.n++
      for (let c = 0; c < 12; c++) p.M[i * 12 + c] = v[c]
      for (let c = 0; c < 3; c++) p.C[i * 3 + c] = v[12 + c]
      it[i] = v
      own.push(i)
      if (p.R < 9e3) p.R = max(p.R, b * big(v))
    }
    return own
  }
  drop(k, own) {
    const P = this.P,
      p = P.pools[k],
      fr = (this.free[k] ||= [])
    for (const i of own) {
      p.M[i * 12 + 10] = 1e9
      if (P.items[k][i]) P.items[k][i] = DEAD.slice()
      fr.push(i)
    }
  }
}
// ---- walls and fences of a tile as one mesh in the shader of the houses
const INK = {
  red: [122, 58, 44],
  brown: [104, 78, 58],
  grey: [150, 146, 138],
  white: [214, 212, 204],
  green: [58, 84, 62],
  dark: [62, 66, 68],
  zinc: [168, 172, 174],
  stone: [176, 170, 162]
}
class Walls {
  constructor() {
    this.P = []
    this.T = []
    this.N = []
    this.D = []
    this.C = []
    this.I = []
  }
  quad(a, b, ha, hb, y0, y1, n, u, v, d, c) {
    const o = this.P.length / 3
    this.P.push(a[0], ha + y0, a[1], b[0], hb + y0, b[1], b[0], hb + y1, b[1], a[0], ha + y1, a[1])
    this.T.push(u[0], v[0], u[1], v[0], u[1], v[1], u[0], v[1])
    for (let i = 0; i < 4; i++) {
      this.N.push(n[0] * 127, n[1] * 127, n[2] * 127, 0)
      this.D.push(...d)
      this.C.push(...c, 0)
    }
    this.I.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  flat(p, y, d, c) {
    const o = this.P.length / 3
    p.forEach(([x, z], i) => {
      this.P.push(x, y[i], z)
      this.T.push(i & 1, i >> 1)
      this.N.push(0, 127, 0, 0)
      this.D.push(...d)
      this.C.push(...c, 0)
    })
    this.I.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  // both faces of a thin fence between two points
  leaf(a, b, ha, hb, y0, y1, u, v, d, c) {
    const l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
      n = [-(b[1] - a[1]) / l, 0, (b[0] - a[0]) / l]
    this.quad(a, b, ha, hb, y0, y1, n, u, v, d, c)
    this.quad(b, a, hb, ha, y0, y1, [-n[0], 0, -n[2]], [u[1], u[0]], v, d, c)
  }
  box(x, z, a, hw, hd, y0, y1, d, c) {
    const s = sin(a),
      k = cos(a),
      q = [
        [-hw, hd],
        [hw, hd],
        [hw, -hd],
        [-hw, -hd]
      ].map(([u, v]) => [x + k * u + s * v, z - s * u + k * v])
    for (let i = 0; i < 4; i++) {
      const A = q[i],
        B = q[(i + 1) % 4],
        l = hypot(B[0] - A[0], B[1] - A[1])
      this.quad(A, B, 0, 0, y0, y1, [-(B[1] - A[1]) / l, 0, (B[0] - A[0]) / l], [0, l / 4], [0, (y1 - y0) / 9], d, c)
    }
    this.flat(q, [y1, y1, y1, y1], d, c)
  }
  mesh(mat) {
    if (!this.I.length) return null
    const g = new THREE.BufferGeometry(),
      nv = this.P.length / 3
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.P), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.T), 2))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.N), 4, true))
    g.setAttribute('aD', new THREE.BufferAttribute(new Uint8Array(this.D), 4))
    g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(this.C), 4, true))
    g.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(this.I) : new Uint32Array(this.I), 1))
    g.computeBoundingSphere()
    const m = new THREE.Mesh(g, mat)
    m.castShadow = m.receiveShadow = true
    m.matrixAutoUpdate = false
    m.visible = false
    m.name = 'outer fences'
    return m
  }
}
// ribbons for wires, as in props3d.js wires(): [from, to, half thickness]
const ribbons = (L) => {
  const n = L.length,
    kc = new Float32Array(n * 16),
    p = new Float32Array(n * 12),
    q = new Float32Array(n * 12),
    s = new Float32Array(n * 12),
    I = new Uint32Array(n * 6)
  L.forEach(([a, b, r], i) => {
    for (let k = 0; k < 4; k++) {
      p.set(a, (i * 4 + k) * 3)
      q.set(b, (i * 4 + k) * 3)
      s.set([k & 1 ? 1 : -1, k >> 1, r], (i * 4 + k) * 3)
    }
    I.set(
      [0, 1, 2, 2, 1, 3].map((v) => v + i * 4),
      i * 6
    )
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3))
  g.setAttribute('q', new THREE.BufferAttribute(q, 3))
  g.setAttribute('s', new THREE.BufferAttribute(s, 3))
  g.setAttribute('k', new THREE.BufferAttribute(kc, 4))
  g.setIndex(new THREE.BufferAttribute(I, 1))
  return g
}
export class Things {
  name = 'things'
  constructor(O) {
    this.O = O
    this.t = 0
    this.focus = null
  }
  async wait() {
    const G = this.O.G
    await until(
      () =>
        ['ready', 'none'].includes(G.props3d.state) && G.solids.placed && ['ready', 'none'].includes(G.trees3d.state)
    )
    await until(() => G.marks.mesh, 8000)
    await until(() => this.O.parts.find((p) => p.name === 'houses')?.up, 30000) /* it moves what stands in its walls */
    this.on = true
    this.pools = G.props3d.state === 'ready' ? new Pools(G.props3d) : null
  }
  // level of the water beside a place of a tile that is not shown yet
  water(t, x, z) {
    const g = t.g,
      i = round((x - t.x0) / 4),
      j = round((z - t.z0) / 4)
    if (!g?.wl) return -99
    for (const r of [0, 1, 2, 3])
      for (let b = -r; b <= r; b++)
        for (let a = -r; a <= r; a++) {
          const u = i + a,
            v = j + b
          if (max(abs(a), abs(b)) !== r || u < 0 || v < 0 || u > 64 || v > 64) continue
          const q = g.wl[v * 65 + u]
          if (q) return g.wy[q & 127]
        }
    return -99
  }
  // ---- streets and paths: where kerbs are low, seams and lids (kerbs.js, streetwear.js)
  ways(t) {
    const K = this.O.G.kerbs,
      L = t.life,
      keys = new Set(),
      put = (x0, x1, z0, z1, s) => {
        s.t = t
        for (let u = floor(x0 / 16); u <= floor(x1 / 16); u++)
          for (let v = floor(z0 / 16); v <= floor(z1 / 16); v++) {
            const k = u * 4096 + v
            ;(K.g.get(k) || K.g.set(k, []).get(k)).push(s)
            keys.add(k)
          }
      }
    for (const w of L.walk || [])
      for (let i = 0; i + 3 < w.p.length; i += 2) {
        const s = w.p.slice(i, i + 4)
        put(min(s[0], s[2]) - 2, max(s[0], s[2]) + 2, min(s[1], s[3]) - 2, max(s[1], s[3]) + 2, s)
      }
    for (const [x, z] of L.drives || []) put(x - 6, x + 6, z - 6, z + 6, [x, z])
    t.kk = keys
    if (K.wear && L.roads?.length) {
      if (!K.wear.c) K.wear.all()
      K.wear.all(L.roads, (t.n * 37) % 4001, (i, j) => i >> 2 === t.ti && j >> 2 === t.tj)
    }
  }
  // ---- stones, fallen trunks and stumps on the floor of the woods: the same ones every time
  woods(t, add) {
    if (!t.fl) return
    const F = (x, z) => (green(t, x, z) ? t.fl[floor((z - t.z0) / 2 + 16) * 160 + floor((x - t.x0) / 2 + 16)] : 0),
      K = this.O.G.kerbs,
      way = (x, z, r) => {
        for (const s of K.g.get(floor(x / 16) * 4096 + floor(z / 16)) || []) {
          if (s.length < 3) continue
          const dx = s[2] - s[0],
            dz = s[3] - s[1],
            l = dx * dx + dz * dz || 1,
            e = min(1, max(0, ((x - s[0]) * dx + (z - s[1]) * dz) / l))
          if (hypot(x - s[0] - dx * e, z - s[1] - dz * e) < r) return true
        }
        return false
      }
    const n = LOW ? 14 : 20,
      g = 256 / n
    for (let v = 0; v < n; v++)
      for (let u = 0; u < n; u++) {
        const a = rnd(t.ti * 41 + u, t.tj * 23 + v),
          b = rnd(t.tj * 37 + v * 3, t.ti * 11 + u),
          x = t.x0 + (u + a) * g,
          z = t.z0 + (v + b) * g
        if (F(x, z) < 215) continue
        const c = ns(x * 0.021 + 9, z * 0.021),
          w = rnd(a * 77, b * 31),
          h = rnd(b * 53, a * 19),
          d = w * 6.283
        if (c > 0.46 && w < 0.62) {
          const m = 1 + floor(h * 3.4)
          for (let i = 0; i < m; i++) {
            const e = rnd(h * 9 + i, w * 7),
              f = rnd(w * 5 + i, h * 3),
              s = (0.45 + 1.0 * e * e) * (i ? 0.6 : 1) + (i || e < 0.93 ? 0 : 1.7),
              X = x + (i ? (e - 0.5) * 4 : 0),
              Z = z + (i ? (f - 0.5) * 4 : 0)
            if (F(X, Z) < 215 || way(X, Z, 0.8 + s * 0.6)) continue
            add('rock' + (1 + floor(f * 2.99)), X, Z, f * 6.28, {
              s: s * (0.85 + 0.4 * f),
              sz: s * (0.9 + 0.5 * e),
              sy: s * (0.6 + 0.45 * f),
              up: -0.1 * s
            })
          }
        } else if (w > 0.8 && h < 0.75 && !way(x, z, 4.6))
          add(h < 0.34 ? 'log1' : h < 0.5 ? 'log2' : 'log3', x, z, d * 3, {
            s: 0.8 + 0.4 * a,
            up: -0.04,
            lean: this.tilt(t, x, z, d * 3)
          })
        else if (w > 0.66 && w < 0.78 && !way(x, z, 1)) add('stump', x, z, d, { s: 0.7 + 0.6 * h })
        else if (w > 0.782 && w < 0.8 && !way(x, z, 1.2))
          add('snag', x, z, d, { s: 0.8 + 0.5 * h, lean: 0.06 * (h - 0.5) })
      }
  }
  tilt(t, x, z, a) {
    const c = cos(a) * 3,
      s = -sin(a) * 3
    return atan2(t.height(x + c, z + s) - t.height(x - c, z - s), 6)
  }
  // ---- everything a tile has, as rows for the pools
  async rows(t) {
    const P = this.O.G.props3d,
      W = view(t, this.O.W)
    W.water = (x, z) => this.water(t, x, z)
    const q = Object.create(P)
    q.sub = 1
    q.W = W
    const L = t.life,
      D = { ...(L.props || {}) },
      Y = L.yards || {},
      M = L.more || {}
    for (const k of JOIN) if (Y[k]) D[k] = [...(D[k] || []), ...Y[k]]
    D.sign = [...(D.sign || []), ...(L.sign || []), ...(M.sign || [])]
    for (const k in D) if (!Array.isArray(D[k])) delete D[k]
    await P.lists.call(q, D)
    const add = q.add,
      T = this
    let i = 0,
      t0 = performance.now()
    const rest = async () => {
      if (!(++i & 63) && performance.now() - t0 > 3) {
        await pause()
        t0 = performance.now()
      }
    }
    for (const k in Y) {
      if (k === 'kids' || JOIN.includes(k)) continue
      for (let n = 0; n < Y[k].length; n++) {
        const v = Y[k][n],
          [m, o] = NAMES[k]?.(v, n) || [k, {}]
        if (LOW && n % 2 && /^(pot|cab|rock|heat|grit)/.test(m)) continue
        add(m, v[0], v[1], v[2], o)
        await rest()
      }
    }
    if (M.flood)
      (t.lamps_ ||= []).push(
        ...M.flood.map(([x, z, a]) => [x + sin(a) * 9, z + cos(a) * 9, 14, [1, 0.95, 0.84], 1.6, 20])
      ) /* lights.js */
    for (const v of M.goal || []) add(v[3] ? 'goal1' : 'goal0', v[0], v[1], v[2])
    for (const k of ['flood', 'playset', 'hoop', 'trolleys', ...(this.O.signs?.on ? [] : ['mast'])])
      for (const v of M[k] || []) add(k, v[0], v[1], v[2])
    for (const v of M.net || []) add(v[3] === 2 ? 'net2' : 'net0', v[0], v[1], v[2])
    for (const [n, v] of (M.container || []).entries())
      add('container', v[0], v[1], v[2], {
        c: [
          [0.55, 0.12, 0.08],
          [0.06, 0.16, 0.34],
          [0.1, 0.26, 0.16],
          [0.62, 0.62, 0.6]
        ][(n * 7 + floor(abs(v[0]))) & 3]
      })
    for (const [x, z, a, l, w] of M.jetty || []) {
      const y = this.water(t, x, z),
        s = sin(a),
        c = cos(a),
        n = max(1, round(l / 2.6)),
        g = l / n
      if (y < -90) continue
      const q = max(1, round((w || 1.6) / 2)),
        h = (w || 1.6) / q
      for (let k = 0; k < n; k++)
        for (let i = 0; i < q; i++) {
          const e = (k + 0.5) * g - l / 2,
            f = (i + 0.5) * h - (q * h) / 2
          add('deck', x + s * e + c * f, z + c * e - s * f, a, { y, s: h, sz: g, sy: 1 })
        }
      const u = l / 2,
        v = (w || 1.6) / 2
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
    for (const [x, z, a, l, w] of M.rink || []) {
      const s = sin(a),
        c = cos(a),
        side = (u, v, b, m, f) => {
          for (let k = 0; k < m; k++) {
            const e = (k + 0.5) * 2 - m
            if (f && k === m >> 1) continue
            const U = u + sin(b) * e,
              V = v + cos(b) * e
            add('board', x + c * U + s * V, z - s * U + c * V, a + b + PI / 2)
          }
        },
        m = round(l / 2),
        n = round(w / 2)
      side(w / 2, 0, 0, m, 0)
      side(-w / 2, 0, 0, m, 1)
      side(0, l / 2, PI / 2, n, 0)
      side(0, -l / 2, PI / 2, n, 0)
    }
    for (const v of L.poles || []) {
      const h = v.kind === 'pylon'
      add(
        h ? (v.h > 27 ? 'tower' : 'pylon') : 'pole',
        v.at[0],
        v.at[1],
        v.turn || 0,
        v.h ? { s: 1, sy: v.h / (h ? (v.h > 27 ? 31 : 19) : 9.2) } : {}
      )
    }
    this.O.nature?.things(t, add)
    this.woods(t, add)
    return q.items
  }
  // ---- the railings of bridges, underpasses and stairs are drawn with the ground (ground.js): here they become solid
  bars(t, own) {
    const B = t.bars,
      S = this.O.G.solids
    if (!B?.length) return null
    S.log = own
    for (let i = 0; i < B.length; i += 7)
      S.line(
        0,
        B[i],
        B[i + 1],
        B[i + 3],
        B[i + 4],
        B[i + 2] - 0.3,
        B[i + 5] - 0.3,
        B[i + 2] + B[i + 6],
        B[i + 5] + B[i + 6],
        0.05
      )
    S.log = null
    return null
  }
  // ---- fences, stone walls, guard rails. Solid as well
  async fences(t, own) {
    const L = t.life.fence
    if (!L?.length) return null
    const W = new Walls(),
      S = this.O.G.solids
    let t0 = performance.now()
    S.log = own
    for (const [n, [k, h, ...p]] of L.entries()) {
      if (performance.now() - t0 > 3) {
        S.log = null
        await pause()
        if (t.dead) return null
        S.log = own
        t0 = performance.now()
      }
      const r = rnd(n * 3.1 + t.n, p[0]),
        r2 = rnd(p[1], n)
      let run = 0,
        post = 0
      const plank = k === 1 && r < 0.6,
        d =
          k === 0
            ? [0, 0, 9, 0]
            : k === 1
              ? plank
                ? [160, 225, 4, floor(r2 * 200)]
                : [0, 0, 9, 0]
              : k === 2
                ? [160, 225, 6, floor(r2 * 200)]
                : [160, 225, 5, 0],
        c =
          k === 0
            ? r2 < 0.5
              ? INK.dark
              : INK.zinc
            : k === 1
              ? plank
                ? [INK.red, INK.brown, INK.grey, INK.white, INK.brown, INK.grey][floor(r2 * 5.99)]
                : r2 < 0.6
                  ? INK.green
                  : INK.dark
              : k === 2
                ? INK.stone
                : INK.zinc
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i],
          dz = p[i + 3] - p[i + 1],
          l = hypot(dx, dz)
        if (l < 0.1) continue
        const m = max(1, ceil(l / 4)),
          a = atan2(dx, dz)
        for (let j = 0; j < m; j++) {
          const A = [p[i] + (dx * j) / m, p[i + 1] + (dz * j) / m],
            B = [p[i] + (dx * (j + 1)) / m, p[i + 1] + (dz * (j + 1)) / m],
            ha = t.ground(...A),
            hb = t.ground(...B),
            g = l / m
          if (k === 3) {
            const s = 0.035,
              nx = (-dz / l) * s,
              nz = (dx / l) * s
            for (const [y0, y1, e0, e1] of [
              [0.44, 0.52, 0, 1],
              [0.52, 0.58, 1, -1],
              [0.58, 0.64, -1, 1],
              [0.64, 0.75, 1, 0]
            ]) {
              const o = W.P.length / 3
              W.leaf(
                [A[0] + nx * e0, A[1] + nz * e0],
                [B[0] + nx * e0, B[1] + nz * e0],
                ha,
                hb,
                y0,
                y1,
                [run / 4, (run + g) / 4],
                [y0 / 9, y1 / 9],
                d,
                c
              )
              for (const q of [o + 2, o + 3, o + 6, o + 7]) {
                W.P[q * 3] += nx * (e1 - e0)
                W.P[q * 3 + 2] += nz * (e1 - e0)
              }
            }
            W.box(A[0], A[1], a, 0.05, 0.05, ha - 0.3, ha + 0.68, d, c)
          } else if (k === 2) {
            const e = [(-dz / l) * 0.22, (dx / l) * 0.22],
              q = (P, s) => [P[0] + e[0] * s, P[1] + e[1] * s]
            W.quad(
              q(A, 1),
              q(B, 1),
              ha,
              hb,
              -0.4,
              h,
              [e[0] / 0.22, 0, e[1] / 0.22],
              [run / 4, (run + g) / 4],
              [0, (h + 0.4) / 9],
              d,
              c
            )
            W.quad(
              q(B, -1),
              q(A, -1),
              hb,
              ha,
              -0.4,
              h,
              [-e[0] / 0.22, 0, -e[1] / 0.22],
              [(run + g) / 4, run / 4],
              [0, (h + 0.4) / 9],
              d,
              c
            )
            W.flat([q(A, 1), q(B, 1), q(B, -1), q(A, -1)], [ha + h, hb + h, hb + h, ha + h], d, c)
          } else if (plank) {
            W.leaf(A, B, ha, hb, 0.06, h, [run / 4, (run + g) / 4], [0, h / 9], d, c)
            if ((post += g) >= 1.9) {
              post = 0
              W.box(A[0], A[1], a, 0.05, 0.05, ha - 0.2, ha + h + 0.05, d, c)
            }
          } else {
            const u = k === 1 ? 2.2 : 1
            W.leaf(A, B, ha, hb, -0.05, h, [run * u, (run + g) * u], [0, 1], d, c)
          }
          run += g
          S.line(
            k === 0 || k === 3 ? 0 : 1,
            A[0],
            A[1],
            B[0],
            B[1],
            ha - 0.4,
            hb - 0.4,
            ha + h,
            hb + h,
            k === 2 ? 0.22 : 0.05
          )
        }
      }
    }
    S.log = null
    return W.mesh(this.O.buildMat)
  }
  // ---- boards with names on two posts, white on blue
  boards(t) {
    const L = t.life.more?.dirsign
    if (!L?.length || this.O.signs?.on) return null
    const px = 44,
      w = 440,
      n = L.reduce((s, v) => s + max(1, v[3]?.length || 0), 0) + 1,
      c = document.createElement('canvas')
    c.width = w
    c.height = n * px
    const g = c.getContext('2d')
    g.fillStyle = '#0a3f92'
    g.fillRect(0, 0, w, c.height)
    g.fillStyle = '#8b8e90'
    g.fillRect(0, 0, w, px)
    g.fillStyle = '#f4f6f6'
    g.textBaseline = 'middle'
    g.font = `600 ${px * 0.6}px "Helvetica Neue",Arial,sans-serif`
    const P = [],
      N = [],
      T = [],
      I = [],
      quad = (a, b, y0, y1, nx, nz, u0, u1, v0, v1) => {
        const o = P.length / 3
        P.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1])
        for (let i = 0; i < 4; i++) N.push(nx, 0, nz)
        T.push(u0, v1, u1, v1, u1, v0, u0, v0)
        I.push(o, o + 1, o + 2, o, o + 2, o + 3)
      }
    let row = 1,
      own = (t.own.solids ||= [])
    const S = this.O.G.solids
    for (const [x, z, a, names = []] of L) {
      const m = max(1, names.length),
        W = 2.9,
        H = 0.42 * m + 0.12,
        y = t.ground(x, z) + 2.2,
        s = sin(a),
        k = cos(a),
        at = (u, v) => [x + k * u + s * v, z - s * u + k * v]
      names.forEach((q, i) => g.fillText(String(q), 18, (row + i + 0.53) * px, w - 60))
      quad(at(-W / 2, 0.05), at(W / 2, 0.05), y, y + H, s, k, 0, 1, (row + 0.02) / n, (row + m - 0.02) / n)
      quad(at(W / 2, 0.03), at(-W / 2, 0.03), y, y + H, -s, -k, 0.02, 0.04, 0.3 / n, 0.6 / n)
      for (const u of [-1, 1])
        for (const [e, f, p, q] of [
          [-0.05, 0.05, 1, 1],
          [0.05, -0.05, -1, -1]
        ])
          quad(
            at(u + e, f * 0 + (p > 0 ? 0.02 : -0.05)),
            at(u + f, p > 0 ? 0.02 : -0.05),
            y - 2.4,
            y + H - 0.05,
            s * p,
            k * q,
            0.02,
            0.04,
            0.3 / n,
            0.6 / n
          )
      for (const u of [-1, 1]) own.push(S.add(4, ...at(u, 0), 0, 0, 0, 0.06, y - 2.7, y))
      row += m
    }
    const m0 = this.O.G.marks.pl?.material
    if (!m0) return null
    const tx = new THREE.CanvasTexture(c)
    tx.colorSpace = THREE.SRGBColorSpace
    tx.flipY = false
    tx.anisotropy = 8
    const m = m0.clone()
    m.onBeforeCompile = m0.onBeforeCompile
    m.customProgramCacheKey = m0.customProgramCacheKey
    m.map = tx
    const G = new THREE.BufferGeometry()
    for (const [k, v, q] of [
      ['position', P, 3],
      ['normal', N, 3],
      ['uv', T, 2]
    ])
      G.setAttribute(k, new THREE.Float32BufferAttribute(v, q))
    G.setIndex(I)
    const o = new THREE.Mesh(G, m)
    o.matrixAutoUpdate = false
    o.receiveShadow = true
    o.visible = false
    o.name = 'outer boards'
    return o
  }
  plates(t) {
    const L = t.life.plate,
      M = this.O.G.marks
    if (!L?.length || !M.pl) return null
    const names = [],
      id = (n) => {
        let i = names.indexOf(n)
        if (i < 0) i = names.push(n) - 1
        return i
      },
      q = Object.create(M)
    q.W = view(t, this.O.W)
    q.W.house = () => false
    q.scene = { add() {} }
    q.pl = null
    q.plates({ names, plate: L.map(([x, z, a, n, b, m]) => [x, z, a, id(String(n)), b, id(String(m))]) })
    if (q.pl) {
      q.pl.visible = false
      q.pl.name = 'outer name plates'
    }
    return q.pl
  }
  // power lines and tram wires: rows [x, y, z, x, y, z, sag, half thickness] made by lines()
  wires(t) {
    const w = t.life.wires || t.life.wire,
      m = this.O.G.props3d.wire?.material,
      o = []
    if (!w || !m) return null
    const hang = (a, b, sag, r) => {
      const l = hypot(b[0] - a[0], b[2] - a[2]),
        n = max(2, min(9, ceil(l / 12)))
      let p = a
      for (let i = 1; i <= n; i++) {
        const f = i / n,
          q = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - sag * 4 * f * (1 - f), a[2] + (b[2] - a[2]) * f]
        o.push([p, q, r])
        p = q
      }
    }
    if (Array.isArray(w))
      for (const v of w) {
        const a = v.p ? v.p[0] : v.slice(0, 3),
          b = v.p ? v.p[1] : v.slice(3, 6)
        if (!Number.isFinite(a[2]) || !Number.isFinite(b[2])) continue
        const n = v.n || v[6] || 3,
          high = (v.kind || v[7]) === 'high' || v[7] === 1,
          l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
          nx = -(b[1] - a[1]) / l,
          nz = (b[0] - a[0]) / l,
          g = high ? 4.2 : 0.75
        for (let i = 0; i < n; i++) {
          const e = (i - (n - 1) / 2) * g
          hang(
            [a[0] + nx * e, a[2], a[1] + nz * e],
            [b[0] + nx * e, b[2], b[1] + nz * e],
            v.sag ?? l * l * (high ? 9e-5 : 1.6e-4),
            high ? 0.016 : 0.009
          )
        }
      }
    else {
      const y = (x, z) => t.ground(x, z)
      for (const l of w.track || [])
        for (let i = 0; i + 3 < l.length; i += 2)
          hang([l[i], y(l[i], l[i + 1]) + 5.65, l[i + 1]], [l[i + 2], y(l[i + 2], l[i + 3]) + 5.65, l[i + 3]], 0, 0.012)
      for (const [x, z, u, v] of w.span || []) hang([x, y(x, z) + 7.35, z], [u, y(u, v) + 7.35, v], 0.25, 0.009)
    }
    if (!o.length) return null
    const q = new THREE.Mesh(ribbons(o), m)
    q.geometry.computeBoundingSphere()
    q.geometry.boundingSphere.radius += 40
    q.renderOrder = 5
    q.userData.treatAsOpaque = true
    q.matrixAutoUpdate = false
    q.visible = false
    q.name = 'outer wires'
    return q
  }
  // A borrowed vehicle becomes persistent. Its slot and collision record
  // must not be returned to the free lists when its original tile unloads.
  keep(ref) {
    const { owner, k, i, id, source } = ref
    const slots = owner.pools.find(([key]) => key === k)[1]
    slots.splice(slots.indexOf(i), 1)
    owner.solids.splice(owner.solids.indexOf(id), 1)
    owner.refs.splice(owner.refs.indexOf(ref), 1)
    ;(this.moved ||= new Set()).add(source)
    delete ref.owner
    delete ref.source
    delete ref.tile
  }
  async add(t) {
    if (!this.on || !t.life) return
    const { O } = this,
      G = O.G,
      S = G.solids,
      L = t.life,
      own = (t.own = { pools: [], solids: [], meshes: [] })
    if (!L.nt && !L.roads && !L.walk && !L.props && !L.yards && !t.fl) {
      t.kb = true
      return
    }
    this.ways(t)
    if (L.marks?.length) G.marks.tile(t.k, L.marks)
    await pause()
    if (t.dead) return
    if (this.pools) {
      const R = await this.rows(t)
      if (t.dead) return
      let t0 = performance.now()
      for (const k in R) {
        if (!(await this.pools.need(k))) continue
        if (t.dead) return
        const l = this.moved ? R[k].filter((v) => !this.moved.has(k + '/' + v[9] + '/' + v[11])) : R[k]
        if (!l.length) continue
        const fit = l[0].length === 15 ? l : l.map((v) => [...v.slice(0, 12), 1, 1, 1]),
          at = this.pools.put(k, fit)
        own.pools.push([k, at])
        if (k === 'shelter' && G.props3d.pools.poster) own.pools.push(['poster', this.poster(fit)])
        const M = MODEL[k],
          furn = S.has(k)
        if (furn || M?.r || k === 'shelter' || /^rock\d/.test(k)) {
          S.log = own.solids
          for (const [n, v] of fit.entries()) {
            const a = atan2(-v[2], v[0]),
              s = hypot(v[0], v[1], v[2]),
              x = v[9],
              y = v[10],
              z = v[11],
              ref = { P: G.props3d, k, i: at[n] }
            if (furn) {
              S.furn(k, x, y, z, a, ref)
              if (ref.id !== undefined) Object.assign(ref, { tile: this, owner: own, source: k + '/' + x + '/' + z })
              ;(own.refs ||= []).push(ref)
            } else if (k === 'shelter') S.shelter(x, y, z, a)
            else if (M.r)
              S.add(
                M.r[0],
                x + sin(a) * M.r[5] * s,
                z + cos(a) * M.r[5] * s,
                a,
                M.r[1] * s,
                M.r[2] * s,
                M.r[3],
                y - 0.5,
                y + M.r[4],
                0,
                ref
              )
            else if (v[4] > 0.45) S.add(2, x, z, 0, 0, 0, 0.5 * s, y - 0.5, y + 0.62 * v[4])
          }
          S.log = null
        }
        if (performance.now() - t0 > 3) {
          await pause()
          if (t.dead) return
          t0 = performance.now()
        }
      }
      if (U.uSnow.value > 0.5) S.cold = null
    }
    for (const f of [
      () => this.bars(t, own.solids),
      () => this.fences(t, own.solids),
      () => this.plates(t),
      () => this.boards(t),
      () => this.wires(t)
    ]) {
      const m = await f()
      if (t.dead) return
      if (m) {
        own.meshes.push(m)
        await prime(O.r, [m.geometry], O.lane)
      }
      await pause()
      if (t.dead) return
    }
  }
  // the pictures in the shelters lie in a pool of their own, with the rows of the shelters
  poster(rows) {
    const { P, free } = this.pools,
      p = P.pools.poster,
      fr = (free.poster ||= []),
      own = []
    if ((p.n + rows.length) * 12 > p.M.length) this.pools.grow(p, ceil((p.n + rows.length) * 1.3) + 16)
    for (const v of rows) {
      const i = fr.length ? fr.pop() : p.n++
      for (let c = 0; c < 12; c++) p.M[i * 12 + c] = v[c]
      p.C.fill(1, i * 3, i * 3 + 3)
      own.push(i)
    }
    return own
  }
  show(t) {
    t.kb = true
    if (t.life.signals?.length)
      t.glow = t.life.signals.map(([x, z, a]) => {
        const l = [x + sin(a) * 0.3, z + cos(a) * 0.3, 0, abs(sin(a)) > abs(cos(a)), 5],
          k = floor(l[0] / 64) * 4096 + floor(l[1] / 64),
          g = LAMPS.glow.get(k)
        g ? g.push(l) : LAMPS.glow.set(k, [l])
        return [k, l]
      })
    if (!t.own) return
    for (const m of t.own.meshes) this.O.group.add(m)
    this.O.G.props3d.force = true
    this.t = 0 // Check the new meshes on the next update.
  }
  hide(t) {
    const G = this.O.G,
      S = G.solids,
      K = G.kerbs,
      own = t.own
    t.kb = false
    for (const [k, l] of t.glow || []) {
      const g = LAMPS.glow.get(k),
        i = g ? g.indexOf(l) : -1
      if (i >= 0) g.splice(i, 1)
    }
    t.glow = null
    if (t.kk) {
      for (const k of t.kk) {
        const l = K.g.get(k)?.filter((s) => s.t !== t)
        if (l?.length) K.g.set(k, l)
        else K.g.delete(k)
      }
      t.kk = null
      if (K.wear?.c)
        for (let j = 0; j < 4; j++)
          for (let i = 0; i < 4; i++) K.wear.c.delete((t.tj * 4 + j + 4096) * 8192 + t.ti * 4 + i + 4096)
    }
    t.cls?.then((b) => b.close()).catch(() => {})
    t.cls = null
    G.marks.gone(t.k)
    if (!own) return
    const gone = new Set(own.refs)
    if (gone.size && S.rides) S.rides = S.rides.filter((r) => !gone.has(r))
    for (const i of own.solids) S.drop(i)
    for (const [k, at] of own.pools) {
      if (k === 'poster') {
        const p = this.pools.P.pools.poster
        for (const i of at) {
          p.M[i * 12 + 10] = 1e9
          this.pools.free.poster.push(i)
        }
      } else this.pools.drop(k, at)
    }
    for (const m of own.meshes) {
      m.removeFromParent()
      m.geometry.dispose()
      if (/plates|boards/.test(m.name)) {
        m.material.map?.dispose()
        m.material.dispose()
      }
    }
    G.props3d.force = true
    t.own = null
  }
  update() {
    if (--this.t > 0 && this.focus === DISTANCE.focus) return
    this.t = 15
    this.focus = DISTANCE.focus
    const c = this.focus ?? this.O.cam.position,
      h = c.y - (this.O.W.ground(c.x, c.z) || 0)
    for (const t of this.O.tiles.values())
      if (t.own && t.state === 'shown') {
        const d = near2(t, c)
        for (const m of t.own.meshes)
          m.visible =
            m.name === 'outer wires'
              ? d < 900
              : m.name === 'outer fences'
                ? d < (LOW ? 150 : 260 * DISTANCE.props) && h < 200 * DISTANCE.props
                : d < (LOW ? 60 : 120 * DISTANCE.props) && h < DISTANCE.plates
      }
  }
}
