// Trees and bushes of the outer tiles (t.life.trees), in the same pictures, models and draw calls as those of the centre: a tile gets two spare rows of
// the tree picture (trees3d.js, ROOM). A tile holds 2,048 trees at most, a third to a half of what stands in a real wood; the lower stems that found no room
// are counted for every square of 16 m in public/photo/woods (stems.py). Round the player they are planted again, with what the laser cannot see from
// above: young spruces, rowans, shrubs.
import { U } from '../shared.js'
import { QUAL } from '../quality.js'
import { pause } from '../gpuq.js'
import { plant, rnd } from './stems.js'
import { YOUNG, THIN } from '../foliage.js'
const LOW = QUAL.low,
  WOODS = import.meta.env.BASE_URL + 'photo/woods/',
  ROW = 1024,
  FR = LOW ? 14 : 28 /* rows for the filling */,
  CN = 256 /* places of a square of the filling, */,
  STEMS = LOW ? 90 : 160 /* so many of them for stems */,
  C = 32,
  NEAR = LOW ? 74 : 148 /* before they are seen: foliage.js lets them come up between 124 and 98 m (62 and 49) */,
  { floor, min, max, hypot, round, abs } = Math
export { rnd }
export const ns = (x, z) => {
  const i = floor(x),
    j = floor(z),
    a = x - i,
    b = z - j,
    u = a * a * (3 - 2 * a),
    v = b * b * (3 - 2 * b)
  return (rnd(i, j) * (1 - u) + rnd(i + 1, j) * u) * (1 - v) + (rnd(i, j + 1) * (1 - u) + rnd(i + 1, j + 1) * u) * v
}
export const until = async (f, ms = 90000) => {
  const t0 = performance.now()
  while (!f()) {
    if (performance.now() - t0 > ms) return false
    await new Promise((r) => setTimeout(r, 120))
  }
  return true
}
// the ground of a tile as the outer files give it: only used while a tile is being built, when nobody else may ask it yet
export const view = (t, W) =>
  (t.W_ ||= Object.assign(Object.create(W), {
    base: null,
    meta: { x0: t.x0, z0: t.z0 },
    height: t.height,
    ground: (x, z, y) => t.ground(x, z, y),
    lift: () => 0
  }))
export const gunzip = async (r) => {
  const b = new Uint8Array(await r.arrayBuffer())
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b
  return new Uint8Array(
    await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  )
}
let cv, cx
// forest floor of a tile: 160 x 160, 2 m a pixel, 32 m of the neighbours round it. 255 wood or rock, 153 bog, 77 meadow or field
const px = async (b, n, at, w) => {
  const q = await createImageBitmap(new Blob([b]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  cv ||= new OffscreenCanvas(264, 264)
  cx ||= cv.getContext('2d', { willReadFrequently: true })
  cx.clearRect(0, 0, n, n)
  cx.drawImage(q, at, at, w, w)
  q.close()
  return cx.getImageData(0, 0, n, n).data
}
const floorOf = async (t, b) => {
  const c = t.sec.CLAS,
    g = new Uint8Array(264 * 264).fill(255)
  if (c) {
    const d = await px(c, 264, 0, 264)
    for (let i = 0; i < g.length; i++) g[i] = d[i * 4 + 2]
    await pause()
  }
  const n = 160,
    d = await px(b, n, 0, n),
    o = new Uint8Array(n * n)
  for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 1] > 140 ? 0 : d[i * 4]
  t.gr = g
  return o
}
// green ground at a place of a tile: 1 m a pixel, 4 m of the neighbours. Bare ground and paving use the other picture for other things
export const green = (t, x, z) =>
  t.gr[max(0, min(263, floor(z - t.z0 + 4))) * 264 + max(0, min(263, floor(x - t.x0 + 4)))] > 150
// is a line of a grid of 16 m, [x, z, x, z, own half width], nearer than m metres
const near_ = (g, x, z, m) => {
  for (const s of g.get(floor(x / 16) * 4096 + floor(z / 16)) || []) {
    if (s.length < 3) continue
    const dx = s[2] - s[0],
      dz = s[3] - s[1],
      l = dx * dx + dz * dz || 1,
      e = min(1, max(0, ((x - s[0]) * dx + (z - s[1]) * dz) / l))
    if (hypot(x - s[0] - dx * e, z - s[1] - dz * e) < m + (s[4] || 0)) return true
  }
  return false
}
export class Trees {
  name = 'trees'
  constructor(O) {
    this.O = O
    this.c = new Map()
    this.d = new Map()
    this.t = 0
    const g = O.ground,
      add = g.add.bind(g)
    g.add = (t) => {
      t.woodB = t.sec.MISC
      return add(t)
    }
  } // the ground throws its pictures away when they are on the card; the forest floor is needed here. An own name: nets.js keeps the same picture as t.misc and throws it away before the trees come
  async wait() {
    const G = this.O.G
    await until(() => ['ready', 'none'].includes(G.trees3d.state) && G.solids.placed)
    const T = G.trees3d
    if (T.state !== 'ready') return
    const n = T.P.length / 8192,
      rows = n - Math.ceil(T.n / ROW)
    this.b0 = (n - rows) * ROW
    this.slots = Array.from({ length: (rows - FR) >> 1 }, (_, i) => i).reverse()
    this.fb = (n - FR) * ROW
    this.fs = Array.from({ length: (FR * ROW) / CN }, (_, i) => i).reverse()
    this.first = T.variants.findIndex((v) => /shrub|hedge/.test(v))
    this.on = true
  }
  // how many stems a tile lacks: a block of 8 x 8 tiles is one small file, 4 planes of 64 * 256 numbers (count, height * 8, pine and spruce of 15, crown * 50)
  async lack(t) {
    const I = await (this.di ||= fetch(WOODS + 'index.json')
        .then((r) => (r.ok ? r.json() : []))
        .then((l) => new Set(l))
        .catch(() => new Set())),
      k = floor(t.ti / 8) + '_' + floor(t.tj / 8)
    if (!I.has(k)) return
    let b = this.d.get(k)
    if (!b) {
      this.d.set(k, (b = fetch(WOODS + k + '.bin').then((r) => (r.ok ? gunzip(r) : null))))
      b.catch(() => this.d.delete(k))
      if (this.d.size > 9) this.d.delete(this.d.keys().next().value)
    }
    const B = await b,
      s = ((t.tj & 7) * 8 + (t.ti & 7)) * 256
    if (B?.length === 65536) t.lack = [0, 1, 2, 3].map((i) => B.subarray(i * 16384 + s, i * 16384 + s + 256))
  }
  // The woods of the centre (Pyynikki, Kauppi) have no tile and lack even more: squares of 256 m that only this file knows, made when the player comes near one
  centre(x, z) {
    const { W } = this.O,
      ti = floor((x + 1856) / 256),
      tj = floor((z + 1632) / 256)
    if (!W.core(x, z)) return null
    let t = (this.ct ||= new Map()).get(ti * 64 + tj)
    if (!t) {
      t = { core: true, ti, tj, x0: ti * 256 - 1856, z0: tj * 256 - 1632, height: W.height, state: 'shown', lack: null }
      this.ct.set(ti * 64 + tj, t)
      this.lack(t)
        .then(() => t.lack && (t.sh = this.crowns(t, this.O.G.trees3d.cells)))
        .catch(() => {})
      if (!this.rs) {
        // the streets there, in squares of 16 m
        this.rs = new Map()
        for (const r of W.meta.roads)
          for (let i = 0; i + 3 < r.p.length; i += 2) {
            const s = [...r.p.slice(i, i + 4), r.w / 2 + 1],
              m = s[4] + 1
            for (let u = floor((min(s[0], s[2]) - m) / 16); u <= (max(s[0], s[2]) + m) / 16; u++)
              for (let v = floor((min(s[1], s[3]) - m) / 16); v <= (max(s[1], s[3]) + m) / 16; v++) {
                const k = u * 4096 + v
                this.rs.get(k)?.push(s) ?? this.rs.set(k, [s])
              }
          }
      }
    }
    return t.lack && t.lack[0][(floor((z - t.z0) / 16) & 15) * 16 + (floor((x - t.x0) / 16) & 15)] ? t : null
  }
  // is there wood at a place: 0..1 (.3 meadow, .6 bog), -1 not known
  floor(x, z) {
    const t = this.O.at(x, z)
    if (!t?.fl) return -1
    return t.fl[min(159, max(0, floor((z - t.z0) / 2 + 16))) * 160 + min(159, max(0, floor((x - t.x0) / 2 + 16)))] / 255
  }
  // records of 10 bytes -> places in the tree picture from `base` on; gives the squares for trees3d.js. fill: these are of the filling
  async put(t, rec, base, fill) {
    const T = this.O.G.trees3d,
      n = rec.length / 10,
      b = new Uint8Array(8 + rec.length)
    b.set(rec, 8)
    b.set([84, 82, 69, 49])
    new DataView(b.buffer).setUint32(4, n, true)
    const q = Object.create(T)
    q.sub = 1
    q.W = { meta: { x0: t.x0, z0: t.z0 }, height: t.height, ground: t.height }
    q.fw = q.W
    await T.place.call(q, b.buffer)
    if (t.dead) return null
    const { A, P, V, H } = q
    let known = false
    for (let i = 0; i < n && !known; i++) known = rec[i * 10 + 8] > 7
    const g = new Map(),
      G = 9,
      id = (i) => floor((A[i * 8] - t.x0) / G) * 64 + floor((A[i * 8 + 2] - t.z0) / G) + 65
    if (!known)
      for (let i = 0; i < n; i++) {
        const k = id(i),
          l = g.get(k)
        l ? l.push(i) : g.set(k, [i])
      }
    for (let i = 0; i < n; i++) {
      let w = known ? (rec[i * 10 + 8] >> 3) / 32 : 0
      if (!known) {
        const k = id(i),
          x = A[i * 8],
          z = A[i * 8 + 2]
        let s = 0
        for (let a = -64; a <= 64; a += 64)
          for (let c = -1; c <= 1; c++)
            for (const j of g.get(k + a + c) || [])
              if (j !== i) {
                const d = hypot(A[j * 8] - x, A[j * 8 + 2] - z)
                if (d < 9) s += (1 - d / 9) * min(1.3, H[j] / H[i])
              }
        w = min(0.96, s / 4)
      }
      A[i * 8 + 7] += w
      P[i * 8 + 7] = A[i * 8 + 7]
      const thin = fill && V[i] < this.first && H[i] > 4.5,
        c = fill ? (thin ? THIN + YOUNG : YOUNG) : 0,
        s = thin ? 0.82 /* it has no room for a wide crown */ : V[i] < 7 ? 1 + w * 0.32 : 1
      A[i * 8 + 4] *= s
      P[i * 8 + 4] *= s
      A[i * 8 + 6] += c
      P[i * 8 + 6] += c
    }
    T.A.set(A.subarray(0, n * 8), base * 8)
    T.P.set(P.subarray(0, n * 8), base * 8)
    T.V.set(V.subarray(0, n), base)
    T.H.set(H.subarray(0, n), base)
    for (const c of q.cells) {
      c.a += base
      c.b += base
      c.x = (c.x0 + c.x1) / 2
      c.y = (c.y0 + c.y1) / 2
      c.z = (c.z0 + c.z1) / 2
      c.r = hypot(c.x1 - c.x0, c.y1 - c.y0, c.z1 - c.z0) / 2
      const k = Uint32Array.from({ length: c.b - c.a }, (_, i) => c.a + i),
        F = T.A
      c.ox = k.slice().sort((p, q) => F[p * 8] - F[q * 8])
      c.oz = k.sort((p, q) => F[p * 8 + 2] - F[q * 8 + 2])
    }
    const x = T.F.tTree.value
    for (let r = base; r < base + n; r = (floor(r / ROW) + 1) * ROW)
      x.addUpdateRange(r * 8, (min(base + n, (floor(r / ROW) + 1) * ROW) - r) * 8)
    x.needsUpdate = true
    return q.cells
  }
  // the stems are solid
  stems(a, n, h0) {
    const { trees3d: T, solids: S } = this.O.G,
      { A, V, H } = T,
      first = this.first,
      o = []
    for (let i = a; i < a + n; i++)
      if (V[i] < first && H[i] >= h0 && A[i * 8 + 1] > -50) {
        const j = i * 8,
          h = H[i]
        o.push(S.add(2, A[j], A[j + 2], 0, 0, 0, min(0.36, max(0.06, 0.03 + h * 0.0115)), A[j + 1] - 0.5, A[j + 1] + h))
      }
    return o
  }
  async add(t) {
    if (!this.on) {
      t.woodB = null
      return
    }
    if (t.woodB) {
      t.fl = await floorOf(t, t.woodB).catch(() => null)
      t.woodB = null
      await this.O.nature?.floor(t)
    }
    await this.lack(t).catch(() => {})
    const L = this.O.nature ? await this.O.nature.dry(t, 2 * ROW) : t.life,
      n = min(L?.nt || 0, 2 * ROW)
    if (!n || t.dead) return
    const s = this.slots.pop()
    if (s === undefined) {
      console.warn('no room for the trees of', t.k)
      return
    }
    t.tr = { s, n, cells: null, ids: [] }
    const src = L.trees,
      D = new DataView(src.buffer, src.byteOffset, src.length),
      Q = [[], [], [], []],
      rec = new Uint8Array(n * 10)
    let o = 0 // sorted by squares of 128 m, whatever the file does
    for (let i = 0; i < n; i++) Q[(D.getUint16(i * 10 + 2, true) >> 11) * 2 + (D.getUint16(i * 10, true) >> 11)].push(i)
    for (const q of Q)
      for (const i of q) {
        rec.set(src.subarray(i * 10, i * 10 + 10), o)
        o += 10
      }
    const c = await this.put(t, rec, this.b0 + s * 2 * ROW)
    if (!c || t.dead) return
    t.tr.cells = c
    await pause()
    if (t.dead) return
    t.tr.ids = this.stems(this.b0 + s * 2 * ROW, n, 2.5)
    t.sh = this.crowns(t, c) // crowns over each square of 4 m, for flora.js
  }
  crowns(t, cells) {
    const { A, H } = this.O.G.trees3d,
      sh = new Uint8Array(4096)
    for (const c of cells) {
      if (c.x1 < t.x0 || c.x0 > t.x0 + 256 || c.z1 < t.z0 || c.z0 > t.z0 + 256) continue
      for (let i = c.a; i < c.b; i++)
        if (H[i] >= 7) {
          const u = (A[i * 8] - t.x0) / 4,
            v = (A[i * 8 + 2] - t.z0) / 4,
            r = min(1.4, H[i] * 0.075)
          for (let q = max(0, floor(v - r)); q <= min(63, floor(v + r)); q++)
            for (let p = max(0, floor(u - r)); p <= min(63, floor(u + r)); p++) sh[q * 64 + p]++
        }
    }
    if (t.core) for (let i = 0; i < 4096; i++) if (t.lack[0][(i >> 8) * 16 + ((i & 63) >> 2)] > 3) sh[i]++
    return sh
  }
  show(t) {
    const { trees3d: T, flora } = this.O.G,
      c = this.O.cam.position
    if (flora && hypot(max(t.x0 - c.x, c.x - t.x0 - 256, 0), max(t.z0 - c.z, c.z - t.z0 - 256, 0)) < 50)
      flora.kn = -1 /* its floor is known only now: lay the plants again */
    if (t.tr?.cells) {
      T.cells.push(...t.tr.cells)
      T.force = true
    }
  }
  hide(t) {
    const { trees3d: T, solids: S } = this.O.G
    for (const [k, c] of this.c) if (c.t === t) this.clear(k, c)
    if (t.tr) {
      const q = new Set(t.tr.cells || [])
      if (q.size) {
        T.cells = T.cells.filter((c) => !q.has(c))
        T.force = true
      }
      for (const i of t.tr.ids) S.drop(i)
      this.slots.push(t.tr.s)
      t.tr = null
    }
    t.fl = t.sh = t.gr = t.lack = null
  }
  // ---- what stands under the big trees, only near the player: squares of 32 m, always the same trees in the same place
  clear(k, c) {
    this.c.delete(k)
    c.dead = true
    const { trees3d: T, solids: S } = this.O.G
    if (c.cells) {
      const q = new Set(c.cells)
      T.cells = T.cells.filter((e) => !q.has(e))
      T.force = true
    }
    for (const i of c.ids || []) S.drop(i)
    if (c.s !== undefined) this.fs.push(c.s)
  }
  update(p) {
    if (!this.on || ++this.t % 3) return
    if (!(this.t % 9)) this.eye()
    if (!this.O.tiles.size && !this.O.W.core(p.x, p.z)) return
    if (this.rest > 0 && hypot(p.x - this.rx, p.z - this.rz) < 3) return this.rest-- /* nothing to do here */
    for (const [k, c] of this.c) if (hypot(c.x - p.x, c.z - p.z) > NEAR + 28 && !c.busy) this.clear(k, c)
    if (this.busy) return
    let b = null,
      bd = NEAR
    for (let i = floor((p.x - NEAR) / C); i <= (p.x + NEAR) / C; i++)
      for (let j = floor((p.z - NEAR) / C); j <= (p.z + NEAR) / C; j++) {
        const x = (i + 0.5) * C,
          z = (j + 0.5) * C,
          d = hypot(x - p.x, z - p.z)
        if (d < bd && !this.c.has(i * 4096 + j)) {
          const t = this.O.at(x, z) || this.centre(x, z)
          if (t?.fl || t?.core) {
            bd = d
            b = [i, j, t, x, z]
          }
        }
      }
    if (!b || !this.fs.length) {
      this.rest = 10
      this.rx = p.x
      this.rz = p.z
      return
    }
    const [i, j, t, x, z] = b,
      c = { t, x, z, busy: true }
    this.c.set(i * 4096 + j, c)
    this.busy = true
    this.fill(c, i, j, t)
      .catch((e) => this.O.bad('fill', t, e))
      .finally(() => {
        c.busy = this.busy = false
        if (t.state === 'gone' && !c.dead) this.clear(i * 4096 + j, c)
      })
  }
  // under closed crowns it is ten times darker than in the open: the eye opens, as it does in a real wood
  eye() {
    const { G, W, cam } = this.O,
      s = G.sky,
      c = cam.position,
      at = (x, z) => this.O.at(x, z) || this.ct?.get(floor((x + 1856) / 256) * 64 + floor((z + 1632) / 256)),
      t = at(c.x, c.z)
    if (!s) return
    let k = 0
    if (t?.sh) {
      const u = (c.x - t.x0) / 4,
        v = (c.z - t.z0) / 4
      let n = 0
      for (let j = -3; j < 4; j++)
        for (let i = -3; i < 4; i++) {
          const a = floor(u + i),
            b = floor(v + j)
          if (a < 0 || b < 0 || a > 63 || b > 63) continue
          n++
          k += min(1, t.sh[b * 64 + a] / 1.6)
        }
      k = max(0, (k / max(1, n) - 0.45) / 0.5) * max(0, min(1, (13 - c.y + W.ground(c.x, c.z)) / 6))
      if (k > 0) {
        const e = cam.matrixWorld.elements,
          l = hypot(e[8], e[10]) || 1
        let f = 0
        for (const d of [10, 18, 28, 40]) {
          const x = c.x - (e[8] / l) * d,
            z = c.z - (e[10] / l) * d,
            q = at(x, z)
          if (q?.sh?.[floor((z - q.z0) / 4) * 64 + floor((x - q.x0) / 4)]) f += 0.25
        }
        k *= min(1, 0.15 + f)
      } /* at the edge, looking out, it stays as it is */
    }
    const to = 1 + min(1, k) * (U.uSnow.value > 0.5 ? 0.45 : 1.3) * (1 - U.uNight.value)
    this.wd = abs(to - (this.wd ?? 1)) > 0.004 ? (this.wd ?? 1) + (to - (this.wd ?? 1)) * (this.O.goal ? 1 : 0.13) : to
    s.wood = this.wd
  }
  async fill(c, ci, cj, t) {
    const T = this.O.G.trees3d,
      K = this.O.G.kerbs,
      x0 = ci * C,
      z0 = cj * C,
      near = []
    let con = 0,
      all = 0,
      top = 0,
      pine = 0
    const lk = (x, z) => t.lack[0][min(15, floor((z - t.z0) / 16)) * 16 + min(15, floor((x - t.x0) / 16))]
    const F = (x, z) =>
      t.core
        ? lk(x, z) && this.O.W.water(x, z) < t.height(x, z) && !near_(this.rs, x, z, 0)
          ? 255
          : 0
        : green(t, x, z)
          ? t.fl[floor((z - t.z0) / 2 + 16) * 160 + floor((x - t.x0) / 2 + 16)]
          : 0
    for (const q of t.core ? T.cells : t.tr?.cells || [])
      if (q.x1 > x0 - 4 && q.x0 < x0 + 36 && q.z1 > z0 - 4 && q.z0 < z0 + 36)
        for (let i = q.a; i < q.b; i++) {
          const x = T.A[i * 8],
            z = T.A[i * 8 + 2],
            v = T.V[i]
          if (x < x0 - 4 || x > x0 + 36 || z < z0 - 4 || z > z0 + 36 || v > 15) continue
          near.push(x, z, T.H[i])
          all++
          if (v > 8 && v < 14) con++
          if (v === 9 || v === 10) pine++
          top = max(top, T.H[i])
        }
    con = all ? con / all : 0.6
    pine = all ? pine / all : 0.3
    top = min(24, max(9, top))
    const rec = [],
      put = (x, z, h, r, k, tint, w = 20) => {
        const X = round((x - t.x0) * 16),
          Z = round((z - t.z0) * 16),
          s = rnd(x, z * 1.7)
        rec.push(
          X & 255,
          X >> 8,
          Z & 255,
          Z >> 8,
          max(3, min(255, round(h * 7))),
          max(4, min(255, round(r * 25))),
          k,
          floor(s * 256),
          tint | (w << 3),
          floor(rnd(z, x) * 256)
        )
        near.push(x, z, h)
      }
    // a path or street close to a place
    const way = (x, z, m) => near_(K.g, x, z, m)
    const built = (x, z) => this.O.W.house(x, z) || this.O.W.street?.(x, z, 0.8)
    // metres to the nearest trunk; sets `big`, its height
    let big = 0
    const room = (x, z) => {
      let d = 9
      big = 0
      for (let i = 0; i < near.length; i += 3) {
        const e = hypot(near[i] - x, near[i + 1] - z)
        if (e < d) {
          d = e
          big = near[i + 2]
        }
      }
      return d
    }
    // the stems that found no room in the tile, as many as there are in every square of 16 m
    if (t.lack)
      plant(
        t.lack,
        t.x0,
        t.z0,
        (x0 - t.x0) / 16,
        (z0 - t.z0) / 16,
        STEMS,
        (x, z) =>
          F(x, z) >= 130 && !this.O.nature?.drowned(t, x, z, 0) && room(x, z) >= 1 && !way(x, z, 2.1) && !built(x, z),
        (x, z, h, r, k, tint) => put(x, z, h, r, k, tint, 26)
      )
    const g = 2.5,
      m = floor(C / g)
    for (let v = 0; v <= m; v++)
      for (let u = 0; u <= m && rec.length < CN * 10; u++) {
        const a = rnd(ci * 31 + u, cj * 17 + v),
          b = rnd(cj * 29 + v, ci * 13 + u * 3),
          x = x0 + (u + 0.15 + 0.7 * a) * g,
          z = z0 + (v + 0.15 + 0.7 * b) * g
        if (x >= x0 + C || z >= z0 + C) continue
        const f = F(x, z)
        if (f < 130 || this.O.nature?.drowned(t, x, z, 0)) continue
        const w = f > 215 ? 1 : 0.45,
          n1 = ns(x * 0.055, z * 0.055),
          n2 = ns(x * 0.13 + 50, z * 0.13),
          q = rnd(a * 91 + x, b * 57),
          h1 = rnd(z * 1.3, x * 0.7)
        if (q > w * (0.1 + 0.62 * n1 + 0.3 * n2)) continue
        const d = room(x, z)
        if (d < (big > 8 ? 1.1 : 0.9) || way(x, z, 1.9) || built(x, z)) continue
        const y = rnd(x * 2.1, z * 0.9),
          sp = 0.34 + 0.3 * con
        if (f < 215 && this.O.nature) {
          const h = 0.7 + 2.8 * h1 * h1
          put(x, z, h, 0.3 + h * 0.17, y < 0.8 ? 3 : 2, 0) /* dwarf pines on a bog, a birch between them */
        } else if (y > 0.3 && this.O.nature?.at(x, z)?.dry > 0.72) {
          if (y < 0.7) {
            const h = 0.5 + 3.2 * h1 * h1
            put(x, z, h, 0.25 + h * 0.17, 3, 0)
          } /* young pines on a dry heath, no shrubs */
        } else if (y < 0.16 && d > 1.6 && !t.lack) {
          const k = (q * 7) % 1 < pine ? 3 : con > 0.45 ? 4 : 2,
            h = top * (0.45 + 0.4 * h1)
          put(x, z, h, k === 4 ? 0.8 + h * 0.05 : 0.7 + h * 0.055, k, 0) /* a thin stem between the big ones */
        } else if (y < 0.16 + sp) {
          const h = 0.7 + 5.2 * h1 * h1
          put(x, z, h, 0.35 + h * 0.2, 4, h1 > 0.5 ? 2 : 0)
        } else if (y < 0.3 + sp) {
          const h = 1.8 + 5 * h1 * h1
          put(x, z, h, 0.5 + h * 0.13, 2, h1 > 0.6 ? 6 : 0)
        } else {
          const h = 0.5 + 1.3 * h1
          put(x, z, h, 0.45 + 0.55 * h1, 5, h1 > 0.7 ? 6 : 2)
        }
      }
    if (!rec.length || c.dead) return
    c.s = this.fs.pop()
    const n = rec.length / 10,
      base = this.fb + c.s * CN,
      L = await this.put(t, Uint8Array.from(rec), base, true)
    if (!L || c.dead) return
    c.cells = L
    c.ids = this.stems(base, n, 4)
    T.cells.push(...L)
    T.force = true
  }
}
