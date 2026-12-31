// Ground of the outer tiles: heights, the drawn mesh, classes, aerial picture, water, bridges and walls. First part of every tile.
// The classes lie in ONE picture of 8 x 8 tiles that wraps round (.5 m a pixel, low 1 m), the aerial pictures in one array with a table for the whole area: one material for the ground of all outer tiles, nothing to change between two tiles.
// Paving, gravel, forest floor, shade (tMisc) and streets and lamp light (tLamp) lie in the centre's own pictures, which wrap round every 15 x 12 tiles: U.tMisc and U.tLamp answer at every place.
import * as THREE from 'three'
import { U, patch } from '../shared.js'
import { QUAL } from '../quality.js'
import { Tex, pack, prime } from '../texgpu.js'
import { terrainF, buildF, coreMisc, TerrainLOD } from '../world.js'
import { index } from './tile.work.js'
const NX = 83,
  NZ = 54,
  TX0 = -12096,
  TZ0 = -5216,
  X0 = -1856,
  Z0 = -1632,
  mod = (a, n) => ((a % n) + n) % n
export const flat = (ti, tj) => (tj + 14) * NX + ti + 40
export const tiles = new Array(NX * NZ).fill(null) // shown tiles
const find = (x, z) => {
  const i = Math.floor((x - TX0) / 256),
    j = Math.floor((z - TZ0) / 256)
  return i < 0 || j < 0 || i >= NX || j >= NZ ? null : tiles[j * NX + i]
}
const tri = (H, n, u, v) => {
  const i = Math.min(n - 2, u | 0),
    j = Math.min(n - 2, v | 0),
    a = u - i,
    b = v - j,
    k = j * n + i
  return (
    (a + b <= 1
      ? H[k] + (H[k + 1] - H[k]) * a + (H[k + n] - H[k]) * b
      : H[k + n + 1] + (H[k + n] - H[k + n + 1]) * (1 - a) + (H[k + 1] - H[k + n + 1]) * (1 - b)) / 100
  )
}
const node = (t, x, z) =>
  Math.min(64, Math.max(0, Math.round((z - t.z0) / 4))) * 65 + Math.min(64, Math.max(0, Math.round((x - t.x0) / 4)))
// what world.js asks outside the centre (W.out)
export const OUT = {
  has: (x, z) => find(x, z) !== null,
  height(x, z) {
    const t = find(x, z)
    return t ? tri(t.g.H, 67, (x - t.x0) / 4 + 1, (z - t.z0) / 4 + 1) : NaN
  },
  water(x, z) {
    const t = find(x, z),
      q = t && t.g.wl ? t.g.wl[node(t, x, z)] : 0
    return q ? t.g.wy[q & 127] : -99
  },
  river(x, z) {
    const t = find(x, z)
    return !!(t && t.g.wl) && t.g.wl[node(t, x, z)] > 127
  }
}
const pip = (p, x, z) => {
  let c = false
  for (let i = 3, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c
  return c
}
const S8 = 8,
  PX = QUAL.low ? 256 : 512,
  LV = QUAL.low ? 9 : 10,
  LAY = QUAL.low ? 40 : 60,
  AP = 512
export class Ground {
  name = 'ground'
  early = true
  constructor(O) {
    this.O = O
    const r = O.r,
      cap = r.capabilities.getMaxAnisotropy()
    this.lut = new THREE.DataTexture(new Uint8Array(NX * NZ * 4), NX, NZ, THREE.RGBAFormat)
    this.lut.needsUpdate = true
    this.free = Array.from({ length: LAY }, (_, i) => i)
    const one = () => {
        const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat)
        t.needsUpdate = true
        return t
      },
      arr = () => {
        const t = new THREE.DataArrayTexture(new Uint8Array([90, 95, 80, 255]), 1, 1, 1)
        t.needsUpdate = true
        return t
      }
    this.tS = { value: one() }
    // for every material of the outer world that reads the aerial picture with ortho(): patch(..., { ...o, uniforms: { ...O.uni, own } }, key)
    O.uni = {
      tOa: { value: arr() },
      tOaI: { value: this.lut },
      uOa: { value: new THREE.Vector4(TX0, TZ0, 256, 0) },
      uOg: { value: new THREE.Vector3(1, 1, 0) },
      tOv: { value: one() } /* outside: the kinds of floor, nature.js */
    }
    const mk = (e) =>
      patch(
        new THREE.MeshStandardMaterial({ roughness: 0.95 }),
        {
          ...terrainF,
          uniforms: { ...O.uni, tS: this.tS, uEd: { value: e }, uO: { value: new THREE.Vector3(X0, Z0, S8 * 256) } }
        },
        'terrain'
      )
    O.groundMat = mk(0)
    O.groundMat.userData.edge = O.groundEdge = mk(1) // edge: the strip behind kerb stones
    O.buildMat = patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { ...buildF, uniforms: O.uni }, 'build')
    O.buildMat.shadowSide = THREE.DoubleSide
    O.waterMat = O.W.waterMat
    this.ix = [1, 2].map((s) => new THREE.BufferAttribute(index(s), 1))
    this.coreDone = new Map()
  }
  // there is an outer world: room on the card, and the centre's water ends at the border (it reached 32 m over it)
  born() {
    const { O } = this,
      n = S8 * PX
    this.TS = new Tex(O.r, n, n, 0, { plain: true, an: QUAL.low ? 8 : 16, lv: LV, wrap: true })
    this.tS.value = this.TS.tex
    this.TA = new Tex(O.r, AP, AP, LAY, { srgb: true, an: 8 })
    O.uni.tOa.value = this.TA.tex
    const m = O.W.waterMesh
    if (m) {
      const I = m.geometry.index,
        a = I.array,
        V = m.geometry.attributes.position.data.array
      let c = 0
      for (let q = 0; q < a.length; q += 6) {
        const A = a[q] * 5,
          D = a[q + 5] * 5
        if (V[D] <= X0 || V[A] >= X0 + 3840 || V[D + 2] <= Z0 || V[A + 2] >= Z0 + 3072) {
          for (let k = 1; k < 6; k++) a[q + k] = a[q]
          c++
        }
      }
      if (c) I.needsUpdate = true
      this.cut = c
    }
  }
  pool(s) {
    const p = new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.01, 0, 0, 0, 0, 0.01]), 3),
      n4 = new THREE.BufferAttribute(new Int16Array([0, 32767, 0, 0, 0, 32767, 0, 0, 0, 32767, 0, 0]), 4, true),
      g = new THREE.BufferGeometry()
    g.setAttribute('position', p)
    g.setAttribute('normal', n4)
    g.setIndex([0, 1, 2])
    for (const m of [this.O.groundMat, this.O.groundEdge]) {
      const o = new THREE.Mesh(g, m)
      o.receiveShadow = true
      s.add(o)
    }
    const b = new THREE.BufferGeometry()
    b.setAttribute('position', p)
    b.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2))
    b.setAttribute(
      'normal',
      new THREE.BufferAttribute(new Int8Array([0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0]), 4, true)
    )
    b.setAttribute('aD', new THREE.BufferAttribute(new Uint8Array(12), 4))
    b.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(12), 4, true))
    b.setIndex([0, 1, 2])
    const o = new THREE.Mesh(b, this.O.buildMat)
    o.castShadow = o.receiveShadow = true
    s.add(o)
    s.position.set(0, -500, 0)
    s.updateMatrix()
    s.updateMatrixWorld(true)
  }
  // ---- a piece of a plain picture on the card: size k, corner x, y
  rect(T, k, x, y, w, h, d) {
    // T: { tex, packed, f }
    const { r } = this.O,
      gl = r.getContext(),
      S = r.state
    S.activeTexture(gl.TEXTURE0)
    S.bindTexture(gl.TEXTURE_2D, r.properties.get(T.tex).__webglTexture)
    for (const [a, v] of [
      [gl.UNPACK_FLIP_Y_WEBGL, false],
      [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false],
      [gl.UNPACK_ALIGNMENT, 4],
      [gl.UNPACK_ROW_LENGTH, 0],
      [gl.UNPACK_IMAGE_HEIGHT, 0],
      [gl.UNPACK_SKIP_ROWS, 0],
      [gl.UNPACK_SKIP_PIXELS, 0],
      [gl.UNPACK_SKIP_IMAGES, 0],
      [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE]
    ])
      S.pixelStorei(a, v)
    if (T.packed) gl.compressedTexSubImage2D(gl.TEXTURE_2D, k, x, y, w, h, T.f, d)
    else gl.texSubImage2D(gl.TEXTURE_2D, k, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d)
  }
  // all sizes of one square of a big picture through the lane; lv[0] has w x w pixels
  put(t, T, cx, cy, w, lv) {
    const { lane } = this.O,
      u = T.packed ? 4 : 1,
      run = [],
      small = []
    let sb = 0
    lv.forEach((d, k) => {
      const s = w >> k
      if (s < u || !d) return
      if (d.length <= 65536) {
        small.push([k, s, d])
        sb += d.length
        return
      }
      const n = Math.ceil(d.length / 262144),
        h = Math.ceil(s / n / u) * u,
        rb = d.length / (s / u)
      for (let y = 0; y < s; y += h) {
        const m = Math.min(h, s - y)
        run.push(
          lane.add(
            () =>
              t.dead ||
              this.rect(T, k, (cx * w) >> k, ((cy * w) >> k) + y, s, m, d.subarray((y / u) * rb, ((y + m) / u) * rb)),
            (m / u) * rb
          )
        )
      }
    })
    if (small.length)
      run.push(
        lane.add(() => {
          if (!t.dead) for (const [k, s, d] of small) this.rect(T, k, (cx * w) >> k, (cy * w) >> k, s, s, d)
        }, sb)
      )
    return Promise.all(run)
  }

  // streets and lamp light of a tile: two squares of 128 x 128 (2 m a pixel) of the picture tLamp. up: R direction, G distance to the street's middle, B half width, A tram bed (made here from the streets, `streets`); low: rgb = sqrt(light / 4), a = reach in height / 24 m (lights.js). null: that half stays
  async lamp(t, up, low) {
    if (!U.tLamp.value) return
    const T = { tex: U.tLamp.value, packed: false },
      x = mod(t.ti, 15) * 128,
      y = mod(t.tj, 12) * 128
    await this.O.lane.add(
      () => {
        if (t.dead) return
        if (up) this.rect(T, 0, x, y, 128, 128, up)
        if (low) {
          t.lamp = true
          this.rect(T, 0, x, y + 1536, 128, 128, low)
        }
      },
      (up ? 65536 : 0) + (low ? 65536 : 0)
    )
  }
  // the streets in and near a square: those of its own tile and of the neighbours that are here (a piece belongs to the tile of its first point and runs up to 256 m on)
  ways(ti, tj) {
    const X = X0 + ti * 256,
      Z = Z0 + tj * 256,
      R = [],
      M = []
    for (let b = -2; b < 3; b++)
      for (let a = -2; a < 3; a++) {
        const q = this.O.tiles.get(ti + a + ',' + (tj + b))
        if (!q || q.dead || !q.life) continue
        if (!q.box) q.box = this.boxes(q.life)
        for (const [r, x0, z0, x1, z1] of q.box.R)
          if (x1 > X - 14 && x0 < X + 270 && z1 > Z - 14 && z0 < Z + 270) R.push(r)
        for (const [r, x0, z0, x1, z1] of q.box.T)
          if (x1 > X - 6 && x0 < X + 262 && z1 > Z - 6 && z0 < Z + 262) M.push(r)
      }
    return [R, M]
  }
  boxes(L) {
    const f = (p, r) => {
      let a = 1e9,
        b = 1e9,
        c = -1e9,
        d = -1e9
      for (let i = 0; i + 1 < p.length; i += 2) {
        a = Math.min(a, p[i])
        c = Math.max(c, p[i])
        b = Math.min(b, p[i + 1])
        d = Math.max(d, p[i + 1])
      }
      return [r, a, b, c, d]
    }
    return {
      R: (L.roads || []).filter((r) => !r.t && !r.br && r.p?.length > 3).map((r) => f(r.p, [r.w, ...r.p])),
      T: (L.setts || []).map((p) => f(p, p)) /* the setts of a tram bed, only where it has them (rails.js) */
    }
  }
  async streets(ti, tj) {
    const { O } = this,
      t = O.tiles.get(ti + ',' + tj),
      core = !t && ti >= 0 && ti < 15 && tj >= 0 && tj < 12,
      L = O.W.lampD
    if ((!t && !core) || (core && (!L || this.coreDone.has(ti + ',' + tj)))) return
    const [R, M] = this.ways(ti, tj)
    if (!R.length && !M.length) return
    let base = null
    if (core) {
      base = new Uint8Array(65536)
      for (let q = 0; q < 128; q++) {
        const o = ((tj * 128 + q) * 1920 + ti * 128) * 4
        base.set(L.subarray(o, o + 512), q * 512)
      }
    }
    const up = await O.work('tile.streets', X0 + ti * 256, Z0 + tj * 256, R, M, base)
    if (t ? t.dead : this.coreDone.has(ti + ',' + tj)) return
    await this.lamp(t || { ti, tj }, up, null)
  }
  // a tile has come: its own square is right already (add); the squares beside it into which its streets run are drawn again, one after the other
  spill(t) {
    t.box ||= this.boxes(t.life || {})
    this.again ||= new Set()
    for (let b = -1; b < 2; b++)
      for (let a = -1; a < 2; a++) {
        if (!a && !b) continue
        const i = t.ti + a,
          j = t.tj + b,
          X = X0 + i * 256,
          Z = Z0 + j * 256
        if (
          [...t.box.R, ...t.box.T].some(
            ([, x0, z0, x1, z1]) => x1 > X - 12 && x0 < X + 268 && z1 > Z - 12 && z0 < Z + 268
          )
        )
          this.again.add(i + ',' + j)
      }
    this.redo()
  }
  async redo() {
    if (this.doing) return
    this.doing = true
    try {
      await new Promise((r) => setTimeout(r, 600)) /* several tiles come together: each square once */
      while (this.again.size) {
        const k = this.again.values().next().value
        this.again.delete(k)
        const [i, j] = k.split(',').map(Number),
          q = this.O.tiles.get(k)
        if (q && q.state === 'load') continue
        await this.streets(i, j)
        await this.O.pause()
      }
    } catch (e) {
      this.O.bad('ground.streets', null, e)
    } finally {
      this.doing = false
    }
  }
  height(t, x, z) {
    return tri(
      t.g.H,
      67,
      Math.min(65.99, Math.max(0, (x - t.x0) / 4 + 1)),
      Math.min(65.99, Math.max(0, (z - t.z0) / 4 + 1))
    )
  }
  top(t, x, z, y = 1e9) {
    let h = this.height(t, x, z)
    for (const p of t.meta.decks || [])
      if (pip(p, x, z)) {
        const d = p[0] * x + p[1] * z + p[2]
        if (d > h && d <= y + 1.7) h = d
      }
    return h
  }
  async add(t) {
    const { O } = this,
      { lane } = O,
      me = (t.ground_ = { mesh: [], layer: -1 }),
      jobs = [],
      sx = mod(t.ti, S8),
      sz = mod(t.tj, S8),
      blob = (b, k = 'webp') => new Blob([b], { type: 'image/' + k })
    // classes: the square itself, and a rim of 4 m where the neighbour is the centre or nothing
    const TS = { tex: this.TS.tex, packed: false },
      lone = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1]
      ].filter(([a, b]) => O.kind(t.ti + a, t.tj + b) === '.')
    if (t.sec.CLAS)
      jobs.push(
        (async () => {
          const q = await pack({
            src: [blob(t.sec.CLAS)],
            w: 512,
            h: 512,
            crop: [[8 / 528, 8 / 528, 512 / 528, 512 / 528]],
            fmt: -1,
            skip: QUAL.low ? 1 : 0,
            p: 2,
            more: lone.length ? [{ w: 528, h: 528, fmt: -1, last: 3 }] : []
          })
          if (t.dead) return
          await this.put(t, TS, sx, sz, PX, q.lv)
          if (q.more[0])
            await lane.add(() => {
              if (!t.dead) this.rim(TS, t, sx, sz, q.more[0], lone)
            }, 40000)
        })()
      )
    else {
      const z = new Uint8Array(PX * PX * 4)
      for (let i = 3; i < z.length; i += 4) z[i] = 255
      jobs.push(
        this.put(
          t,
          TS,
          sx,
          sz,
          PX,
          Array.from({ length: LV }, (_, k) => z.subarray(0, (PX >> k) ** 2 * 4))
        )
      )
    }
    if (U.tMisc.value) {
      const T = { tex: U.tMisc.value, packed: QUAL.low && this.TA.packed, f: this.linear() },
        mx = mod(t.ti, 15),
        mz = mod(t.tj, 12)
      this.taken(t)
      if (t.sec.MISC)
        jobs.push(
          pack({
            src: [blob(t.sec.MISC)],
            w: 128,
            h: 128,
            crop: [[0.1, 0.1, 0.8, 0.8]],
            fmt: T.packed ? this.TA.fmt : -1,
            p: 2
          }).then(async (q) => {
            const lv = O.nature ? await O.nature.misc(t, q.lv) : q.lv
            return t.dead || this.put(t, T, mx, mz, 128, lv)
          })
        )
    }
    {
      const [R, M] = this.ways(t.ti, t.tj)
      jobs.push(O.work('tile.streets', t.x0, t.z0, R, M).then((up) => t.dead || this.lamp(t, up, null)))
    } // streets; the light of the lamps follows (lights.js), until then it is dark there
    if (!t.lamp) {
      const b = new Uint8Array(65536)
      jobs.push(
        lane.add(() => {
          if (!t.dead && !t.lamp && U.tLamp.value)
            this.rect(
              { tex: U.tLamp.value, packed: false },
              0,
              mod(t.ti, 15) * 128,
              mod(t.tj, 12) * 128 + 1536,
              128,
              128,
              b
            )
        }, 65536)
      )
    }
    if (t.sec.AERI) {
      me.layer = this.free.pop() ?? -1
      if (me.layer >= 0)
        jobs.push(
          pack({ src: [blob(t.sec.AERI)], w: AP, h: AP, fmt: this.TA.fmt, p: 2 }).then(
            (q) => t.dead || this.TA.put(me.layer, q.lv, lane)
          )
        )
    }
    await O.pause()
    // the drawn ground, water, bridges and walls
    const S = (g, c, r) => {
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...c), r)
        return g
      },
      put = (o) => {
        o.position.set(t.ox, 0, t.oz)
        o.traverse((q) => {
          q.updateMatrix()
          q.matrixAutoUpdate = false
        })
        me.mesh.push(o)
        return o
      },
      G = []
    const lod = new TerrainLOD()
    t.g.L.forEach((l, k) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(l.P, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(l.N, 4, true))
      g.setIndex(this.ix[k])
      S(g, [0, (l.lo + l.hi) / 2, 0], Math.hypot(181.1, (l.hi - l.lo) / 2))
      const m = new THREE.Mesh(g, O.groundMat)
      m.receiveShadow = true
      lod.addTerrain(m, k)
      G.push(g)
    })
    lod.name = 'outer ground'
    put(lod)
    const w = t.g.W
    if (w) {
      const g = new THREE.BufferGeometry(),
        b = new THREE.InterleavedBuffer(w.V, 5)
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0))
      g.setAttribute('aF', new THREE.InterleavedBufferAttribute(b, 2, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(w.N, 3))
      g.setIndex(new THREE.BufferAttribute(w.I, 1))
      S(g, [0, (w.lo + w.hi) / 2, 0], Math.hypot(181.1, (w.hi - w.lo) / 2))
      const m = new THREE.Mesh(g, O.waterMat)
      m.receiveShadow = true
      m.renderOrder = 2
      m.name = 'outer water'
      put(m)
      G.push(g)
    }
    const b = t.b
    if (b) {
      if (b.I.length) {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(b.P, 3))
        g.setAttribute('uv', new THREE.BufferAttribute(b.T, 2))
        g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b.N), 4, true))
        g.setAttribute('aD', new THREE.BufferAttribute(new Uint8Array(b.D), 4))
        g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(b.C), 4, true))
        g.setIndex(new THREE.BufferAttribute(b.I, 1))
        S(g, b.c, b.r)
        const m = new THREE.Mesh(g, O.buildMat)
        m.castShadow = m.receiveShadow = true
        m.name = 'outer build'
        put(m)
        G.push(g)
      }
      const l = b.lids
      if (l) {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(l.P, 3))
        g.setAttribute('normal', new THREE.BufferAttribute(l.N, 4, true))
        g.setIndex(new THREE.BufferAttribute(l.I, 1))
        S(g, l.c, l.r)
        const m = new THREE.Mesh(g, O.groundMat)
        m.receiveShadow = true
        m.name = 'outer lids'
        put(m)
        G.push(g)
      }
    }
    me.geo = G
    jobs.push(prime(O.r, G, lane))
    if (t.meta.walls) t.walls.push(...t.meta.walls)
    if (t.meta.decks) t.decks.push(...t.meta.decks)
    await Promise.all(jobs)
    t.b = null
    t.g.L = null
    t.g.W = null
    delete t.sec.AERI
    delete t.sec.MISC // CLAS stays: kerbs, grass and footsteps read it
  }
  linear() {
    return this.TA.packed ? (this.TA.fmt === 0 ? 0x93b0 : 0x8e8c) : 0
  }
  // the rim of the class picture in the squares of neighbours that never come. lv: 528, 264, 132, 66 pixels
  rim(T, t, sx, sz, lv, lone) {
    const k0 = QUAL.low ? 1 : 0,
      n = S8 * PX
    for (let k = k0; k < 4; k++) {
      const w = 528 >> k,
        r = 8 >> k,
        m = 512 >> k,
        d = lv[k],
        N = n >> (k - k0),
        X = sx * m,
        Y = sz * m
      for (const [a, b] of lone) {
        const x = a < 0 ? 0 : a > 0 ? r + m : r,
          y = b < 0 ? 0 : b > 0 ? r + m : r,
          W = a ? r : m,
          H = b ? r : m,
          o = new Uint8Array(W * H * 4)
        for (let j = 0; j < H; j++) o.set(d.subarray(((y + j) * w + x) * 4, ((y + j) * w + x + W) * 4), j * W * 4)
        this.rect(T, k - k0, mod(X + x - r, N), mod(Y + y - r, N), W, H, o)
      }
    }
  }
  // squares of the centre's pictures that an outer tile has written over come back when it goes
  taken(t) {
    this.coreDone.set(mod(t.ti, 15) + ',' + mod(t.tj, 12), t.k)
  }
  async back(t) {
    const i = mod(t.ti, 15),
      j = mod(t.tj, 12),
      key = i + ',' + j
    if (this.coreDone.get(key) !== t.k) return
    this.coreDone.delete(key)
    const { W, lane } = this.O,
      free = () => !this.coreDone.has(key),
      L = W.lampD,
      cut = (d, w, x, y, s, u) => {
        const b = u ? 4 : 1,
          rb = 16 / (u ? 1 : 4),
          o = new Uint8Array((s / b) * (s / b) * rb),
          n = (s / b) * rb
        for (let q = 0; q < s / b; q++)
          o.set(d.subarray(((y / b + q) * (w / b) + x / b) * rb, ((y / b + q) * (w / b) + x / b) * rb + n), q * n)
        return o
      }
    if (L && U.tLamp.value)
      lane.push(() => {
        if (!free()) return
        const T = { tex: U.tLamp.value }
        for (const y of [0, 1536])
          this.rect(T, 0, i * 128, j * 128 + y, 128, 128, cut(L, 1920, i * 128, j * 128 + y, 128))
      }, 131072)
    const lv = await (this.cm ||= coreMisc(this.TA.fmt))
    if (!free()) return
    const u = QUAL.low && this.TA.packed,
      T = { tex: U.tMisc.value, packed: u, f: this.linear() }
    lane.push(() => {
      if (free())
        for (let k = 0; k < 7; k++) {
          const s = 128 >> k
          if (u && s < 4) break
          this.rect(T, k, i * s, j * s, s, s, cut(lv[k], 1920 >> k, i * s, j * s, s, u))
        }
    }, 90000)
    if (!this.coreDone.size) this.cm = null
  }
  show(t) {
    this.spill(t)
    const g = t.ground_
    for (const m of g.mesh) {
      this.O.group.add(m)
      m.updateMatrixWorld(true)
    }
    if (g.layer >= 0) {
      const o = t.n * 4,
        d = this.lut.image.data
      d[o] = g.layer + 1
      d[o + 1] = 255
      this.lut.needsUpdate = true
    }
  }
  hide(t) {
    const g = t.ground_
    if (!g) return
    for (const m of g.mesh) m.removeFromParent()
    for (const q of g.geo || []) {
      if (this.ix.includes(q.index)) q.index = null /* shared by all tiles: stays on the card */
      q.dispose()
    }
    if (g.layer >= 0) {
      const o = t.n * 4,
        d = this.lut.image.data
      if (d[o] === g.layer + 1) {
        d[o] = d[o + 1] = 0
        this.lut.needsUpdate = true
      }
      this.free.push(g.layer)
    }
    t.ground_ = null
    this.back(t).catch((e) => this.O.bad('ground.back', t, e))
  }
}
