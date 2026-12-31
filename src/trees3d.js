import { packedModels } from './packed.js'
import { finer } from './lids.js'
import { viewOf, falls } from './shadowview.js'
import * as THREE from 'three'
import { U } from './shared.js'
import { prune } from './places.js'
import { QUAL, DISTANCE } from './quality.js'
import { Tex, photo, repack, pack, lazyPictures } from './texgpu.js'
import { small } from './lo.js'
import { Lane, pause } from './gpuq.js'
import {
  F,
  YOUNG,
  THIN,
  NEARER,
  leafMaterial,
  barkMaterial,
  meshDepth,
  impostorMaterial,
  impostorDepth
} from './foliage.js'
// The town's own trees: 40,000 of them measured from laser scans (tools/build_trees.py). Real models near the camera, flat pictures of
// the same models further off. Everything loads after the game is playable; until then, and if a file is missing, the old simple trees stay.
const B = import.meta.env.BASE_URL,
  DIR = B + 'photo/trees/',
  MOD = B + 'photo/models/',
  LOW = QUAL.low,
  SHADOW_LAYER = 1
// kinds of trees.bin -> models. The first ten have pictures for the distance (order = picture set); 'as' lends a set to a model without its own.
const KINDS = [
    ['linden', 'ABCDEF'],
    ['maple', 'ABCD'],
    ['birch', 'ABCD'],
    ['pine', 'AB'],
    ['spruce', 'ABC'],
    ['shrub', 'AB'],
    ['hedge', 'A']
  ],
  AS = {
    linden_D: 'linden_A',
    linden_E: 'linden_A',
    linden_F: 'linden_C',
    maple_D: 'maple_A',
    birch_D: 'birch_A',
    linden_C: 'linden_B',
    maple_C: 'maple_B',
    birch_C: 'birch_A',
    spruce_C: 'spruce_B',
    shrub_A: 'linden_C',
    shrub_B: 'linden_C'
  },
  OWN = ['linden', 'maple', 'birch', 'pine', 'spruce'],
  LO = LOW ? '_lo' : ''
// leaf colours against July photos of Tampere: the scans are lit from above, real crowns read darker and more olive
const TONE = {
  linden: [0.425, 0.435, 0.9],
  maple: [0.42, 0.425, 0.9],
  birch: [0.455, 0.475, 0.9],
  pine: [0.8, 0.93, 0.86],
  spruce: [0.62, 0.77, 0.9],
  shrub: [0.46, 0.43, 0.88],
  hedge: [0.46, 0.43, 0.88]
}
const get = async (u, k) => {
  const r = await fetch(u)
  if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(u)
  return r[k]()
}
export const ROOM = LOW ? 90 : 154 // rows of 1024 trees for the tiles round the centre
export class Trees3D {
  constructor(renderer, scene, W, sun, old) {
    Object.assign(this, {
      r: renderer,
      scene,
      W,
      sun,
      old,
      state: 'waiting',
      jobs: new Lane(3),
      err: [],
      season: '',
      again: 0,
      tries: 0,
      last: new THREE.Vector3(1e9, 0, 0),
      dir: new THREE.Vector3(),
      box: new THREE.Vector4(),
      sd: new THREE.Vector3(),
      dirS: new THREE.Vector3(),
      fovS: 0,
      lastS: new THREE.Vector3(1e9, 0, 0),
      n: 0,
      cnt: {}
    })
  }
  get F() {
    return F
  }
  get idle() {
    return this.state === 'none' || (this.state === 'ready' && !this.jobs.length && !this.busy)
  }
  stats() {
    return { state: this.state, season: this.season, n: this.n, ...this.cnt, err: this.err.slice(0, 4) }
  }
  job(fn) {
    return new Promise((res, rej) =>
      this.jobs.push(() => {
        try {
          res(fn())
        } catch (e) {
          rej(e)
        }
      })
    )
  }
  want() {
    return (window.G?.S?.frost || new URLSearchParams(location.search).has('autumn')) && U.uSnow.value < 0.5
      ? 'autumn'
      : (this.snow ?? U.uSnow.value) > 0.5
        ? 'winter'
        : 'summer'
  }
  async start(pos, snow) {
    if (this.state !== 'waiting') return
    this.state = 'loading'
    this.snow = snow
    try {
      const [bin, J, T] = await Promise.all([
        get(DIR + 'trees.bin', 'arrayBuffer'),
        get(MOD + 'models.json', 'json'),
        get(DIR + 'trees.json', 'json')
      ])
      this.items = Object.fromEntries(
        (J.items || J).filter((i) => i.file?.startsWith('trees/')).map((i) => [i.name, i])
      )
      for (const [k, v] of Object.entries(T)) {
        const s = k.split('_')[0]
        if (OWN.includes(s))
          this.items[k] = {
            ...this.items[s + '_A'],
            name: k,
            ...v,
            impostor: v.meta && { meta: v.meta, all: /pine|spruce/.test(s) }
          }
      }
      this.sets = Object.values(this.items)
        .filter((i) => i.impostor)
        .map((i) => i.name)
        .sort((a, b) => /_[C-F]$/.test(a) - /_[C-F]$/.test(b))
        .slice(0, Math.floor(this.r.getContext().getParameter(0x88ff) / 24))
      /* 24 layers a set */ await this.place(prune(this.W.bushes ? await this.W.bushes(bin) : bin, this.W.meta))
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/libs/meshopt_decoder.module.js')
      ])
      await MeshoptDecoder.ready
      const L = lazyPictures(packedModels(new GLTFLoader()))
      L.setMeshoptDecoder(MeshoptDecoder)
      this.group = new THREE.Group()
      this.group.name = 'trees3d'
      this.group.visible = false
      this.arrays()
      this.pictures()
      const s = this.want()
      await Promise.all([this.skins(s, true), ...KINDS.map(([k, v]) => this.model(L, k, v))])
      this.season = s
      F.uBare.value = s === 'winter' ? 1 : 0
      F.uAut.value = s === 'autumn' ? 1 : 0
      this.dress(s)
      this.soften()
      this.sun.shadow.camera.layers.enable(SHADOW_LAYER)
      await this.compile()
      this.scene.add(this.group)
      await this.job(() => {
        this.group.visible = true
        this.state = 'ready'
        this.hideOld()
        this.force = true
      })
    } catch (e) {
      this.state = 'none'
      this.err.push(e.message)
      this.group?.removeFromParent()
      console.warn('trees: the simple ones stay,', e.message)
    }
  }
  hideOld() {
    const o = this.old
    if (!o) return
    for (const k of o.kinds || []) {
      for (const m of [k.wm, k.lm]) {
        m.visible = false
        m.count = 0
        m.removeFromParent()
        m.geometry.dispose()
        m.dispose()
      }
      k.tex?.dispose()
    }
    if (o.fm) {
      o.fm.visible = false
      o.fm.removeFromParent()
      o.fm.geometry.dispose()
    }
    o.rt?.dispose()
    o.update = () => {}
  } // and their memory is free again
  // ---- where every tree stands
  async place(buf) {
    // this.sub: called for one tile of the outer world (outer/trees.js)
    const D = new DataView(buf),
      u8 = new Uint8Array(buf)
    if (D.getUint32(0, false) !== 0x54524531) throw new Error('trees.bin')
    const n = D.getUint32(4, true),
      M = this.W.meta,
      rows = Math.ceil(n / 1024) + (this.sub ? 0 : ROOM),
      A = (this.A = new Float32Array(rows * 8192)),
      P = (this.P = new Float32Array(rows * 8192)),
      V = (this.V = new Uint8Array(rows * 1024))
    this.n = n
    this.variants = KINDS.flatMap(([k, v]) => [...v].map((c) => k + '_' + c))
    this.H = new Float32Array(rows * 1024)
    const size = this.variants.map((v) => {
        const i = this.items[v]
        return [i.height_m, (i.dims_m[0] + i.dims_m[2]) / 4]
      }),
      first = []
    {
      let q = 0
      for (const [, v] of KINDS) {
        first.push(q)
        q += v.length
      }
    }
    const cells = []
    let key = -1,
      c = null,
      t0 = performance.now()
    for (let i = 0; i < n; i++) {
      const o = 8 + i * 10,
        at = this.sub ? null : this.dry(D.getUint16(o, true) / 16 + M.x0, D.getUint16(o + 2, true) / 16 + M.z0),
        x = at ? at[0] : D.getUint16(o, true) / 16 + M.x0,
        z = at ? at[1] : D.getUint16(o + 2, true) / 16 + M.z0,
        h0 = u8[o + 4] / 7,
        r = u8[o + 5] / 25,
        k = u8[o + 6],
        turn = (u8[o + 7] / 256) * Math.PI * 2,
        tint = u8[o + 8] & 7,
        sd = u8[o + 9],
        y0 = (this.fw ||= finer(this.W, 2.3)).height(x, z),
        up = this.W.ground(x, z, y0 + 4.2 - 1.7) - y0,
        on =
          up > 0.2 && h0 - up > 2.4 /* on a yard deck or a raised square: the scan measured from the ground below it */,
        gone = (up > 0.2 && k < 5) || (at && !at[2]),
        y = on ? y0 + up : gone ? y0 - 60 : y0,
        h = on ? h0 - up : h0,
        q = ((sd * 37) & 255) / 255
      let v = first[k]
      const bush = k === 5 && h > 2.1
      if (bush) v = 5 /* a lilac: a small shrub made this large looks like a wig */
      else if (k < 3)
        v +=
          h < 8.4 && r / h < 0.4 && k < 2
            ? q < 0.86
              ? 2
              : 1
            : this.shape(k, h, r, this.sub ? 0 : u8[o + 8] >> 3 /* in a tile: how closely it stands */, q, v, size)
      else if (k === 4) v += h < 8 ? 2 : h > 15 ? (q < 0.75 ? 0 : 1) : q < 0.4 ? 0 : 1
      else if (k < 6) v += h > size[first[k]][0] * 0.95 ? (q < 0.7 ? 0 : 1) : q < 0.35 ? 0 : 1
      const [H, R] = size[v],
        sy = h / H,
        fit = (R0) => Math.min(1.45, Math.max(k < 3 && h > 10 ? 0.62 : 0.78, r / R0 / sy)) * sy,
        nm = this.variants[v],
        as = this.sets.includes(nm) ? this.sets.indexOf(nm) : this.sets.indexOf(AS[nm]),
        j = i * 8
      V[i] = v
      this.H[i] = h
      A[j] = x
      A[j + 1] = y - 0.06 - (on ? 0 : this.sink(x, z, y0, k > 4 ? r * 0.5 : 0.04 + h * 0.0135))
      A[j + 2] = z
      A[j + 3] = turn
      A[j + 4] = k === 6 ? 1 : k === 5 ? (bush ? Math.min(1.5, Math.max(0.8, r / R / sy)) * sy : r / R) : fit(R)
      A[j + 5] = sy
      A[j + 6] = tint
      A[j + 7] = sd
      P.set(A.subarray(j, j + 8), j)
      if (as >= 0) {
        const [H2, R2] = [
          this.items[this.sets[as]].height_m,
          (this.items[this.sets[as]].dims_m[0] + this.items[this.sets[as]].dims_m[2]) / 4
        ]
        P[j + 5] = h / H2
        P[j + 4] = Math.min(1.8, Math.max(0.6, (A[j + 4] * R) / R2 / P[j + 5])) * P[j + 5]
      }
      P[j + 6] = tint + 8 * (as < 0 ? 31 : as)
      const kk = Math.floor((z - M.z0) / 128) * 64 + Math.floor((x - M.x0) / 128)
      if (kk !== key) {
        key = kk
        cells.push((c = { a: i, b: i, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, y0: 1e9, y1: -1e9 }))
      }
      c.b = i + 1
      c.x0 = Math.min(c.x0, x - r)
      c.x1 = Math.max(c.x1, x + r)
      c.z0 = Math.min(c.z0, z - r)
      c.z1 = Math.max(c.z1, z + r)
      c.y0 = Math.min(c.y0, y0)
      c.y1 = Math.max(c.y1, y + h)
      if (!(i & 255) && performance.now() - t0 > 5) {
        await pause()
        t0 = performance.now()
      }
    }
    if (this.sub) {
      this.cells = cells
      return
    }
    // how closely each tree is surrounded: crowns inside a wood are dark below
    const g = new Map(),
      G = 8,
      id = (a, b) => a * 4096 + b
    for (let i = 0; i < n; i++) {
      const q = id(((A[i * 8] - M.x0) / G) | 0, ((A[i * 8 + 2] - M.z0) / G) | 0)
      g.has(q) ? g.get(q).push(i) : g.set(q, [i])
      if (!(i & 511) && performance.now() - t0 > 4) {
        await pause()
        t0 = performance.now()
      }
    }
    await pause()
    t0 = performance.now()
    for (let i = 0; i < n; i++) {
      const x = A[i * 8],
        z = A[i * 8 + 2],
        a = ((x - M.x0) / G) | 0,
        b = ((z - M.z0) / G) | 0
      let s = 0
      for (let p = a - 1; p <= a + 1; p++)
        for (let q = b - 1; q <= b + 1; q++)
          for (const j of g.get(id(p, q)) || [])
            if (j !== i) {
              const d = Math.hypot(A[j * 8] - x, A[j * 8 + 2] - z)
              if (d < 9) s += (1 - d / 9) * Math.min(1.3, this.H[j] / this.H[i])
            }
      const w = Math.min(0.96, s / 4)
      A[i * 8 + 7] += w
      P[i * 8 + 7] = A[i * 8 + 7]
      if (this.V[i] < first[3]) {
        A[i * 8 + 4] *= 1 + w * 0.1
        P[i * 8 + 4] *= 1 + w * 0.1
      }
      /* crowns in a wood touch */ if (!(i & 255) && performance.now() - t0 > 5) {
        await pause()
        t0 = performance.now()
      }
    }
    for (const c of cells) {
      if (performance.now() - t0 > 4) {
        await pause()
        t0 = performance.now()
      }
      c.x = (c.x0 + c.x1) / 2
      c.y = (c.y0 + c.y1) / 2
      c.z = (c.z0 + c.z1) / 2
      c.r = Math.hypot(c.x1 - c.x0, c.y1 - c.y0, c.z1 - c.z0) / 2
      const ids = Array.from({ length: c.b - c.a }, (_, k) => c.a + k)
      c.ox = Uint32Array.from(ids.sort((p, q) => A[p * 8] - A[q * 8]))
      c.oz = Uint32Array.from(ids.sort((p, q) => A[p * 8 + 2] - A[q * 8 + 2]))
    }
    this.cells = cells
    const t = new THREE.DataTexture(P, 2048, P.length / 8192, THREE.RGBAFormat, THREE.FloatType)
    t.needsUpdate = true
    F.tTree.value = t
    await this.job(() => this.r.initTexture(t))
  }
  // on a slope the foot of a stem goes as deep into the ground as its lower side needs: r, half as wide as the foot
  sink(x, z, y0, r) {
    const W = this.fw,
      g = Math.hypot(W.height(x + 0.5, z) - y0, W.height(x, z + 0.5) - y0) * 2
    return g > 0.1 ? Math.min(0.6, Math.max(0, g * r - 0.03)) : 0
  }
  // the centre: a tree that the scan put into the water at a shore steps to the nearest dry place within 4 m, [x, z, true]; false: it has none, or stands in a house
  dry(x, z) {
    const W = this.W,
      ok = (x, z) => !(W.water(x, z) > W.height(x, z) + 0.12) && !W.house(x, z)
    if (!(W.water(x, z) > W.height(x, z) + 0.22)) return W.house(x, z) ? [x, z, false] : null
    for (let r = 1; r < 5; r++)
      for (let i = 0; i < 12; i++) {
        const u = x + Math.cos(i * 0.5236) * r,
          v = z + Math.sin(i * 0.5236) * r
        if (ok(u, v)) return [u, v, true]
      }
    return [x, z, false]
  }
  // the model whose crown is nearest to the measured one in width for its height; families of trees.bin: 1 poplar, 2 willow, 3 elm, oak, ash, 4 columnar. Now and then the second best, so that rows do not repeat
  shape(k, h, r, fam, q, v, size) {
    const L = k === 0 ? [0, 1, 3, 4] : k === 1 ? [0, 1, 3] : [0, 1, 2, 3]
    let a = 0,
      b = 0,
      x = 9,
      y = 9
    for (const i of L) {
      const [H, R] = size[v + i],
        big = Math.abs(Math.log(h / H)),
        c =
          Math.abs(Math.log(r / h / (R / H))) +
          0.34 * big +
          (fam === 1 || fam === 3 ? (i === 4 ? -0.35 : 0) : 0) +
          (k === 2 && i === 3 ? (fam === 2 ? -0.6 : 0.12) : 0)
      if (c < x) {
        b = a
        y = x
        a = i
        x = c
      } else if (c < y) {
        b = i
        y = c
      }
    }
    return q > 0.62 && y - x < 0.28 ? b : a
  }
  // ---- pictures for the distance: one layer of an array texture per view, so that small mips never bleed into the next view
  arrays() {
    const n = this.sets.length * 24
    this.pc = new Tex(this.r, LOW ? 128 : 256, LOW ? 128 : 256, n, { srgb: true })
    this.pn = new Tex(this.r, LOW ? 64 : 128, LOW ? 64 : 128, n)
    F.tIC.value = this.pc.tex
    F.tIN.value = this.pn.tex
    F.uIR.value = this.sets.map((s) => {
      const m = this.items[s].impostor.meta
      return new THREE.Vector4(m.R, m.C[1], this.items[s].height_m, /pine|spruce/.test(s) ? 1 : 0)
    })
    F.uIH.value = this.sets.map((s) => new THREE.Vector3(...this.items[s].impostor.meta.rows.map((r) => r.h)))
  }
  // the sheet of one set: 8 sides x 3 heights, cut, made smaller and packed in the workers
  sheet(dst, file, cover) {
    return pack({ src: [`${DIR}imp/${file}${LO}.webp`], w: dst.w, h: dst.h, fmt: dst.fmt, grid: [8, 3], cover, p: 4 })
  }
  // season of the pictures and of the leaf textures; evergreens keep theirs
  async skins(s, first) {
    const list = this.sets.map((n, i) => [this.items[n].impostor, i]).filter(([p]) => first || !p.all),
      kinds = ['linden', 'maple', 'birch', 'hedge'],
      one = async ([p, i]) => {
        const f = this.sets[i] + '_',
          [c, n] = await Promise.all([
            this.sheet(this.pc, f + (p.all ? 'all' : s), true),
            this.sheet(this.pn, f + (s === 'winter' && !p.all ? 'wn' : 'n'))
          ])
        return [() => this.pc.now(i * 24, c.lv, 24), () => this.pn.now(i * 24, n.lv, 24)]
      }
    const up = (await Promise.all(list.map(one))).flat(),
      tx = {}
    if (s !== 'summer')
      await Promise.all(
        kinds
          .filter((k) => k !== 'hedge' || s !== 'winter')
          .map(async (k) => {
            const it = OWN.includes(k)
                ? {
                    [s]: `${DIR}${k}_leaves_${s}${LO}.webp`,
                    ...(s === 'winter' && { winter_n: `${DIR}${k}_leaves_winter_n.webp` })
                  }
                : Object.fromEntries(Object.entries(this.items[k + '_A'].season_leaves).map(([a, b]) => [a, MOD + b])),
              mk = (f, sr) =>
                photo(this.r, f, 0, 0, { srgb: sr, light: sr, cover: sr, wrap: true, an: 4, p: 4 }, this.jobs)
            tx[k] = [await mk(it[s], true), !LOW && it[s + '_n'] ? await mk(it[s + '_n']) : null]
          })
      )
    this.next = tx
    const go = () => up.shift()?.()
    if (first) {
      const all = up.length
      for (let i = 0; i < all; i++) await this.job(go)
    } else
      await this.job(() => {
        this.swap = up
      })
  }
  dress(s) {
    F.tTw.value = s === 'winter' ? this.next?.linden?.[0] || F.tTw.value : null
    for (const p of this.leaves || []) {
      const t =
          this.next?.[
            /shrub|hedge/.test(p.kind) ? (s === 'winter' ? 'linden' : 'hedge') : p.kind
          ] /* the winter picture of hedges still has its brown leaves */,
        map = t?.[0] || p.map,
        n = t?.[1] || p.nmap
      for (const m of p.mats) {
        m.map = map
        if (m.userData.u?.tNm) m.userData.u.tNm.value = n
      }
    }
    for (const t of this.worn || []) t.dispose()
    this.worn = Object.values(this.next || {})
      .flat()
      .filter(Boolean)
    this.next = null
  }
  async turn(s) {
    // summer to winter while playing
    this.busy = true
    try {
      await this.skins(s)
      const up = this.swap
      this.swap = null
      while (up?.length)
        await this.job(() => {
          up.shift()()
          up.shift()?.()
        })
      await this.job(() => {
        this.dress(s)
        this.season = s
        this.tries = 0
        F.uBare.value = s === 'winter' ? 1 : 0
        F.uAut.value = s === 'autumn' ? 1 : 0
        this.soften()
      })
    } catch (e) {
      this.err.push(s + ': ' + e.message)
      this.again = performance.now() + 3e4 * ++this.tries // the trees keep the old season until then
    }
    this.busy = false
  }
  // ---- models near the camera
  async model(L, kind, vs) {
    const g = OWN.includes(kind)
      ? await L.loadAsync(`${DIR}${kind}${LO}.glb`)
      : await small(MOD + 'trees/' + kind + '.glb', (u) => L.loadAsync(u))
    g.scene.updateMatrixWorld(true)
    const con = kind === 'pine' || kind === 'spruce',
      end = kind === 'hedge' ? 150 : 0,
      mats = {}
    this.near ||= []
    this.leaves ||= []
    let src = {}
    g.scene.traverse((o) => {
      if (o.isMesh) src[o.material.name === 'bark' ? 'bark' : 'leaves'] = o.material
    })
    for (const m of Object.values(src))
      for (const k of ['map', 'normalMap']) {
        const t = m[k]
        if (!t) continue
        if (LOW && k === 'normalMap') {
          t.image?.close?.()
          continue
        }
        t.anisotropy = LOW ? 2 : 4
        m[k] = await repack(this.r, t, { p: 4, cover: k === 'map' && m.name !== 'bark' }, this.jobs)
      } // the light models of phones have no relief
    const H = this.items[kind + '_A'].height_m,
      stem = /linden|maple|birch/.test(kind),
      o = {
        tone: TONE[kind].map((v, i) => v * [1.34, 1.3, 1.12][i]),
        conifer: con,
        end,
        height: H,
        stem,
        cell: con ? null : kind === 'birch' ? [4, 2] : [2, 2],
        rep: kind === 'shrub' ? 3 : 2 /* a wide shrub is a small one made larger: its leaves are not */
      },
      rec = { kind, map: src.leaves.map, nmap: src.leaves.normalMap, mats: [] }
    this.leaves.push(rec)
    for (const lod of LOW ? [1] : [0, 1]) {
      mats['l' + lod] = leafMaterial(src.leaves, { ...o, lod })
      if (src.bark)
        mats['b' + lod] = barkMaterial(src.bark, {
          lod,
          end,
          height: H,
          stem,
          pine: kind === 'pine',
          fir: kind === 'spruce',
          bark: kind === 'pine' ? [0.5, 0.56, 0.6] : kind === 'birch' ? 0.85 : 0.6
        })
      rec.mats.push(mats['l' + lod])
    }
    const dl = meshDepth(src.leaves.map, 0.4, stem, H),
      db = meshDepth(null, 0, stem, H)
    rec.mats.push(dl)
    for (const v of vs) {
      const e = { v: this.variants.indexOf(kind + '_' + v), hedge: kind === 'hedge', lod: [] }
      for (const lod of LOW ? [1] : [0, 1])
        for (const shadow of lod ? [false, true] : [false]) {
          const cap = lod ? (kind === 'hedge' ? 1200 : 1400) : 160,
            ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 8), 8)
          ib.setUsage(THREE.DynamicDrawUsage)
          const at = [new THREE.InterleavedBufferAttribute(ib, 4, 0), new THREE.InterleavedBufferAttribute(ib, 4, 4)],
            ms = []
          let tris = 0
          g.scene.getObjectByName(v + '_LOD' + lod).traverse((q) => {
            if (!q.isMesh) return
            const G = new THREE.InstancedBufferGeometry()
            G.index = q.geometry.index
            for (const k of ['position', 'normal', 'uv', 'uv1', 'color'])
              if (q.geometry.attributes[k]) G.setAttribute(k, q.geometry.attributes[k])
            G.setAttribute('iA', at[0])
            G.setAttribute('iB', at[1])
            G.instanceCount = 0
            tris += G.index.count / 3
            const leaf = q.material.name !== 'bark',
              add = (mat, order) => {
                const m = new THREE.Mesh(G, mat)
                m.matrixAutoUpdate = false
                m.matrix.copy(q.matrixWorld)
                m.matrixWorldNeedsUpdate = true
                m.frustumCulled = false
                m.visible = false
                m.renderOrder = order
                this.group.add(m)
                ms.push(m)
                return m
              }
            if (shadow) {
              const m = add(mats[(leaf ? 'l' : 'b') + lod], 0)
              m.layers.set(SHADOW_LAYER)
              m.castShadow = true
              m.customDepthMaterial = leaf ? dl : db
            } else {
              add(mats[(leaf ? 'l' : 'b') + lod], leaf ? -1 : -2).receiveShadow = true
            }
          })
          e.lod[shadow ? 2 : lod] = { ib, ms, cap, n: 0, tris }
        }
      this.near.push(e)
    }
    this.near.sort((a, b) => a.v - b.v)
  }
  pictures() {
    const mk = (mat, order) => {
      const g = new THREE.InstancedBufferGeometry()
      g.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
      )
      g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
      g.setIndex([0, 1, 2, 0, 2, 3])
      const ib = new THREE.InstancedBufferAttribute(new Float32Array(this.V.length), 1)
      ib.setUsage(THREE.DynamicDrawUsage)
      g.setAttribute('iI', ib)
      g.instanceCount = 0
      const m = new THREE.Mesh(g, mat)
      m.frustumCulled = false
      m.renderOrder = order
      this.group.add(m)
      return m
    }
    const N = this.sets.length,
      px = LOW ? 128 : 256,
      tone = {
        value: this.sets.map((s) =>
          new THREE.Vector3(...TONE[s.split('_')[0]]).multiplyScalar(s.startsWith('spruce') ? 0.78 : 1)
        )
      } /* as bright as the model at the change */,
      mat = (o) => impostorMaterial(N, { px, single: LOW, tone, ...o })
    this.tone = tone
    this.im = mk(mat({ soft: true }), 1)
    this.im.userData.treatAsOpaque = true
    this.im.receiveShadow = true
    this.is = mk(this.im.material, 0)
    this.is.layers.set(SHADOW_LAYER)
    this.is.castShadow = true
    this.is.customDepthMaterial = impostorDepth(N)
  }
  // bare crowns: real cover, blended over what stands behind them, so they come after ground, houses and water; in summer hard cut and early as before
  soften() {
    const b = F.uBare.value > 0.5
    for (const e of this.near)
      for (const l of e.lod.slice(0, 2))
        for (const m of l?.ms || [])
          if (m.material.blendSrc === THREE.SrcAlphaFactor && m.material.blendSrcAlpha === THREE.ZeroFactor) {
            Object.assign(m.material, {
              transparent: b,
              depthWrite: !b,
              blending: b ? THREE.CustomBlending : THREE.NoBlending
            })
            m.renderOrder = b ? 2.6 : -1
            m.userData.treatAsOpaque = true
          }
    Object.assign(this.im.material, { transparent: b, blending: b ? THREE.CustomBlending : THREE.NoBlending })
    this.im.renderOrder = b ? 2.5 : 1
    this.force = true
  }
  // the visible materials for the picture's kind of target, the shadow ones without fog as the shadow pass uses them
  async compile() {
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }),
      o = this.r.getRenderTarget(),
      vis = [],
      dep = [],
      cam = this.cam || new THREE.PerspectiveCamera(),
      ps = []
    this.group.traverse((m) => {
      vis.push([m, m.visible, m.material])
      m.visible = !m.customDepthMaterial
      if (m.customDepthMaterial) dep.push(m)
    })
    try {
      this.r.setRenderTarget(rt)
      ps.push(this.r.compileAsync(this.group, cam, this.scene))
      const g = new THREE.Group(),
        fog = this.scene.fog
      g.children = dep
      for (const m of dep) {
        const d = m.customDepthMaterial,
          a = m.material
        d.side =
          a.side === THREE.DoubleSide ? THREE.DoubleSide : a.side === THREE.BackSide ? THREE.FrontSide : THREE.BackSide
        d.map = a.map
        d.alphaMap = a.alphaMap
        d.alphaTest = a.alphaTest
        m.material = d
        m.visible = true
      }
      this.scene.fog = null
      try {
        ps.push(this.r.compileAsync(g, cam, this.scene))
      } finally {
        this.scene.fog = fog
        g.children = []
      }
    } finally {
      this.r.setRenderTarget(o)
      for (const [m, v, a] of vis) {
        m.visible = v
        if (a) m.material = a
      }
    }
    await Promise.race([Promise.all(ps), new Promise((r) => setTimeout(r, 9000))])
    rt.dispose()
  }
  // ---- every frame
  update(cam, snow) {
    this.snow = snow
    this.cam = cam
    if (this.state !== 'ready') return
    F.uAmb.value = 1.75 + 0.75 * (1 - Math.min(1, this.sun.intensity / 3)) * (1 - 0.75 * U.uNight.value)
    const p = cam.position
    F.uCam.value.copy(p)
    F.uSun.value.copy(this.sun.position).sub(this.sun.target.position).normalize()
    const lo = (F.uLow.value =
      Math.min(1, Math.max(0, (0.3 - F.uSun.value.y) / 0.22)) *
      Math.min(1, this.sun.intensity / 3) *
      (1 - 0.7 * U.uSnow.value))
    F.uAmb.value *= 1 - 0.2 * lo
    const s = this.want()
    if (s !== this.season && !this.busy && performance.now() > this.again) this.turn(s)
    const e = cam.matrixWorld.elements,
      c = this.sun.shadow.camera,
      q = this.sun.target.position
    cam.updateMatrixWorld()
    // Rebuild the budget and candidate lists once at each cut, even when
    // the camera has not moved yet.
    if (this.focus !== DISTANCE.focus) {
      this.focus = DISTANCE.focus
      this.force = true
    }
    const mv = p.distanceToSquared(this.last) > 1,
      tn =
        this.dir.x * -e[8] + this.dir.y * -e[9] + this.dir.z * -e[10] < 0.9988 ||
        this.fov !== cam.projectionMatrix.elements[5] + cam.projectionMatrix.elements[0]
    if (mv || tn || this.force) {
      const centre = DISTANCE.focus ?? p
      if (this.force || centre.distanceToSquared(this.lastR || this.last) > 6) this.ranges(centre)
      this.last.copy(p)
      this.dir.set(-e[8], -e[9], -e[10])
      this.fov = cam.projectionMatrix.elements[5] + cam.projectionMatrix.elements[0]
      this.view(cam)
    }
    if (
      this.force ||
      Math.abs(q.x - this.box.x) + Math.abs(q.z - this.box.z) > 12 ||
      c.right !== this.box.w ||
      F.uSun.value.dot(this.sd) < 0.9995 ||
      (mv && p.distanceToSquared(this.lastS) > 6) ||
      this.dirS.x * -e[8] + this.dirS.y * -e[9] + this.dirS.z * -e[10] < 0.9976 ||
      Math.abs(this.fovS - this.fov) > 0.04
    ) {
      viewOf(cam, this.sun)
      this.dirS.set(-e[8], -e[9], -e[10])
      this.fovS = this.fov
      this.box.set(q.x, 0, q.z, c.right)
      this.sd.copy(F.uSun.value)
      this.lastS.copy(p)
      this.shade(q, c.right, p)
    }
    this.force = false
  }
  // near limits follow a triangle budget, so that a dense wood costs no more than a street
  ranges(p) {
    this.lastR = p.clone()
    const A = this.A,
      a = [],
      R = LOW ? 45 : 80 * DISTANCE.trees
    for (const c of this.cells)
      if (
        Math.hypot(
          Math.max(c.x0 - p.x, 0, p.x - c.x1),
          Math.max(c.y0 - p.y, 0, p.y - c.y1),
          Math.max(c.z0 - p.z, 0, p.z - c.z1)
        ) < R
      )
        for (let i = c.a; i < c.b; i++) {
          const d = Math.hypot(A[i * 8] - p.x, A[i * 8 + 1] - p.y, A[i * 8 + 2] - p.z)
          if (d < R) a.push(A[i * 8 + 6] >= THIN ? [d / NEARER.z, this.V[i], d / NEARER.x] : [d, this.V[i], d])
        }
    a.sort((x, y) => x[0] - y[0])
    let t0 = 0,
      t1 = 0,
      bare = F.uBare.value > 0.5,
      d0 = LOW ? -100 : (bare ? 24 : 54) * DISTANCE.trees,
      d1 = LOW ? (bare ? 20 : 40) : (bare ? 34 : 64) * DISTANCE.trees
    for (const [d, v, e] of a) {
      const l = this.near[v].lod
      if (!LOW && e < d0) {
        t0 += l[0].tris
        if (t0 > 6e5 * DISTANCE.trees) d0 = Math.max(9, d)
      }
      t1 += l[1].tris
      if (t1 > (LOW ? 2.5e5 : 1.1e6 * DISTANCE.trees)) {
        d1 = Math.max(LOW ? 14 : 30, Math.min(d1, d))
        break
      }
    }
    const f = F.uFade.value,
      k = this.force ? 1 : 0.35
    f.x += (d0 - f.x) * k
    f.z += (d1 - f.z) * k
    f.y = 7
    f.w = LOW ? 12 : 16
    F.uFadeS.value.set(LOW ? 14 : Math.min(44, f.z - 8), 6)
  }
  view(cam) {
    const fr = (this.fru ||= new THREE.Frustum()).setFromProjectionMatrix(
        (this.pm ||= new THREE.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      ),
      P = fr.planes,
      p = cam.position,
      A = this.A,
      V = this.V,
      H = this.H,
      f = F.uFade.value,
      r0 = f.x + f.y / 2 + 2,
      r1a = f.x - f.y / 2 - 2,
      r1 = f.z + f.w / 2 + 2,
      ra = f.z - f.w / 2 - 2,
      list = this.im.geometry.attributes.iI.array,
      seen = (x, y, z, r) => {
        for (let i = 0; i < 4; i++) {
          const q = P[i]
          if (q.normal.x * x + q.normal.y * y + q.normal.z * z + q.constant < -r) return false
        }
        return true
      }
    const near = this.near
    for (const e of near) for (const l of e.lod) if (l && l !== e.lod[2]) l.n = 0
    let n = 0,
      tr = 0
    const vis = (this.vis ||= [])
    vis.length = 0
    const lim =
      this.W.core?.(p.x, p.z) === false ? 2400 : 1e9 /* from outside, the wood of the centre is in the far picture */
    for (const c of this.cells) {
      const d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z)
      if (d < lim && seen(c.x, c.y, c.z, c.r + 2 + d * 0.05)) {
        c.d = d
        vis.push(c)
      }
    }
    vis.sort((a, b) => a.d - b.d)
    const dx = this.dir.x,
      dz = this.dir.z,
      ord = Math.abs(dx) > Math.abs(dz),
      rev = ord ? dx < 0 : dz < 0
    const put = (l, i) => {
      if (l.n < l.cap) {
        l.ib.array.set(A.subarray(i * 8, i * 8 + 8), l.n * 8)
        l.n++
      }
    }
    for (const c of vis) {
      const o = ord ? c.ox : c.oz,
        m = o.length
      if (c.d - c.r > Math.max(r1, 172)) {
        if (rev) for (let k = m - 1; k >= 0; k--) list[n++] = o[k]
        else for (let k = 0; k < m; k++) list[n++] = o[k]
        continue
      }
      for (let k = 0; k < m; k++) {
        const i = o[rev ? m - 1 - k : k],
          j = i * 8,
          x = A[j],
          y = A[j + 1],
          z = A[j + 2],
          d = Math.hypot(x - p.x, y - p.y, z - p.z),
          h = H[i],
          e = near[V[i]]
        if (!seen(x, y + h / 2, z, h * 0.75 + 2 + d * 0.05)) continue
        const thin = A[j + 6] >= THIN,
          s = thin ? f.x * (1 - NEARER.x) : 0,
          t = thin ? f.z * (1 - NEARER.z) : 0
        if (!LOW && d < r0 - s) put(e.lod[0], i)
        if (d > r1a - s && d < (e.hedge ? 164 : r1 - t)) put(e.lod[1], i)
        if (d > ra - t && !e.hedge) list[n++] = i
      }
    }
    for (const e of near)
      for (const k of [0, 1]) {
        const l = e.lod[k]
        if (l) {
          this.send(l)
          tr += l.n * l.tris
        }
      }
    if (F.uBare.value > 0.5) list.subarray(0, n).reverse()
    const g = this.im.geometry
    g.instanceCount = n
    this.part(g.attributes.iI, n)
    this.im.visible = n > 0
    this.cnt.pictures = n
    this.cnt.nearTris = tr
    this.cnt.fade = [f.x.toFixed(0), f.z.toFixed(0)].join('/')
  }
  part(b, n) {
    b.clearUpdateRanges()
    b.addUpdateRange(0, n * b.itemSize)
    b.needsUpdate = true
  }
  send(l) {
    l.ib.clearUpdateRanges()
    l.ib.addUpdateRange(0, l.n * 8)
    l.ib.needsUpdate = l.n > 0
    for (const m of l.ms) {
      m.geometry.instanceCount = l.n
      m.visible = l.n > 0
    }
  }
  // what throws shadows into the lit box around the camera
  shade(q, ext, p) {
    const s = F.uSun.value,
      rt = new THREE.Vector3(s.z, 0, -s.x).normalize(),
      up = new THREE.Vector3().crossVectors(s, rt),
      A = this.A,
      V = this.V,
      H = this.H,
      a = this.is.geometry.attributes.iI,
      f = F.uFadeS.value,
      r1 = f.x + f.y / 2 + 3,
      ra = f.x - f.y / 2 - 3
    let n = 0
    for (const e of this.near) e.lod[2].n = 0
    const hit = (x, y, z, r) => {
      x -= q.x
      y -= q.y
      z -= q.z
      return Math.abs(x * rt.x + z * rt.z) < ext + r && Math.abs(x * up.x + y * up.y + z * up.z) < ext + r
    }
    const reach = (x, y, z, r) =>
      falls(x, y, z, r + 4 + Math.hypot(x - p.x, z - p.z) * 0.09) /* until the next turn of four degrees */
    for (const c of this.cells)
      if (hit(c.x, c.y, c.z, c.r + 12) && reach(c.x, c.y, c.z, c.r + 12))
        for (let i = c.a; i < c.b; i++) {
          const j = i * 8,
            h = H[i]
          if (!hit(A[j], A[j + 1] + h / 2, A[j + 2], h * 0.7 + 12) || !reach(A[j], A[j + 1] + h / 2, A[j + 2], h * 0.7))
            continue
          const d = Math.hypot(A[j] - p.x, A[j + 1] - p.y, A[j + 2] - p.z),
            e = this.near[V[i]],
            l = e.lod[2]
          if (d < r1 && l.n < l.cap) {
            l.ib.array.set(A.subarray(j, j + 8), l.n * 8)
            l.n++
          }
          if (d > ra && !e.hedge && (d < ra + 24 || A[j + 6] < YOUNG)) a.array[n++] = i
        }
    for (const e of this.near) this.send(e.lod[2])
    this.is.geometry.instanceCount = n
    this.is.visible = n > 0
    this.part(a, n)
    this.cnt.shadowPictures = n
  }
}
