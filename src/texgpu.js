import * as THREE from 'three'
import SRC from './tex.worker.js?raw'
import WASM from './blocks.wasm.js'
import { Lane, GQ } from './gpuq.js'
import { small } from './lo.js'
import { QUAL } from './quality.js'
// Textures packed on the player's own device: 1 byte a pixel instead of 4. Phones, tablets and Macs read ASTC 4x4, other computers BC7; where neither
// is there (or no SIMD) the same workers give plain pixels. Decoding, resizing, the smaller sizes and the packing all happen in the workers.
const bytes = Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0)),
  OFF = (() => {
    try {
      return typeof Worker !== 'undefined' && !!new OffscreenCanvas(1, 1).getContext('2d')
    } catch {
      return false
    }
  })(),
  Q = new URLSearchParams(location.search)
const simd = (() => {
  try {
    return Q.get('tex') !== 'plain' && WebAssembly.validate(bytes)
  } catch {
    return false
  }
})()
let F = null
// which packing this graphics card reads
export const form = (r) => {
  if (F) return F
  const gl = r.getContext(),
    a = gl.getExtension('WEBGL_compressed_texture_astc'),
    b = gl.getExtension('EXT_texture_compression_bptc')
  return (F =
    simd && a
      ? { fmt: 0, lin: 0x93b0, srgb: 0x93d0, name: 'astc' }
      : simd && b
        ? { fmt: 1, lin: 0x8e8c, srgb: 0x8e8d, name: 'bc7' }
        : { fmt: -1, lin: gl.RGBA8, srgb: gl.SRGB8_ALPHA8, name: 'plain' })
}

// ---- workers: at most two, nearest things first
const line = [],
  done = new Map(),
  ws = []
let id = 0,
  own = null
const local = async (j) => {
  own ||= (async () => {
    const f = new Function(SRC + '\nreturn { start, work }')()
    if (simd) await f.start(await WebAssembly.compile(bytes)).catch(() => {})
    return f
  })()
  const f = await own
  return f.work(j)
} // no drawing in workers: on the page
let addr = null
const boot = () => {
  clearTimeout(idle)
  const u = (addr ||= URL.createObjectURL(new Blob([SRC], { type: 'text/javascript' }))),
    n = Math.min(
      QUAL.low ? 2 : GQ.on ? 3 : 6 /* the start waits for them; those over three go when the game runs */,
      Math.max(1, (navigator.hardwareConcurrency || 4) - 2)
    ),
    mod = simd ? WebAssembly.compile(bytes).catch(() => null) : Promise.resolve(null)
  for (let i = 0; i < n; i++) {
    const w = new Worker(u)
    w.n = 0
    ws.push(w)
    mod.then((m) => w.postMessage({ mod: m }))
    w.onmessage = (e) => {
      const p = done.get(e.data.id)
      done.delete(e.data.id)
      w.n--
      if (p) e.data.err ? p[1](new Error(e.data.err)) : p[0](e.data)
      if (GQ.on && !w.n && ws.length > 3) {
        w.terminate()
        ws.splice(ws.indexOf(w), 1)
      }
      feed()
      rest()
    }
    // a worker that broke takes only its own pictures with it; the others go on with the line
    w.onerror = (e) => {
      for (const [k, p] of done)
        if (p[2] === w) {
          done.delete(k)
          p[1](new Error('worker: ' + e.message))
        }
      w.terminate()
      if (ws.includes(w)) ws.splice(ws.indexOf(w), 1)
      if (!ws.length) for (const l of line.splice(0)) l.rej(new Error('worker: ' + e.message))
      feed()
    }
  }
}
export const grab = async (s) =>
  typeof s !== 'string'
    ? s
    : small(s, async (u) => {
        const r = await fetch(u)
        if (!r.ok || !/image/.test(r.headers.get('content-type') || '')) throw new Error(u + ' ' + r.status)
        return r.blob()
      })
// the workers keep the room of their largest picture (100 MB); after half a minute without work they go, the next picture starts new ones
let idle = 0
const rest = () => {
  clearTimeout(idle)
  idle = setTimeout(() => {
    if (line.length || ws.some((w) => w.n)) return
    for (const w of ws) w.terminate()
    ws.length = 0
  }, 30000)
}
const feed = () => {
  while (line.length) {
    const w = ws.reduce((a, b) => (b.n < a.n ? b : a))
    if (w.n > 1) return
    let k = 0
    for (let i = 1; i < line.length; i++) if (line[i].p < line[k].p) k = i
    const [o] = line.splice(k, 1)
    w.n++
    done.set(o.j.id, [o.res, o.rej, w])
    w.postMessage(
      o.j,
      o.j.src.filter((s) => typeof ImageBitmap !== 'undefined' && s instanceof ImageBitmap)
    )
  }
}
// job: { src: [address | Blob | ImageData], w, h, fmt, cover, mix, crop, last, p } -> { lv: [bytes of every size] }
export async function pack(o) {
  const { p = 5, ...j } = o
  j.src = await Promise.all(o.src.map(grab))
  j.id = id++
  if (!OFF) return local(j)
  if (!ws.length) boot()
  return new Promise((res, rej) => {
    line.push({ j, p, res, rej })
    feed()
  })
}

// ---- a texture on the card that is filled piece by piece: n layers, or one plain picture (n = 0)
const STORE = (gl) => [
    [gl.UNPACK_FLIP_Y_WEBGL, false],
    [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false],
    [gl.UNPACK_ALIGNMENT, 4],
    [gl.UNPACK_ROW_LENGTH, 0],
    [gl.UNPACK_IMAGE_HEIGHT, 0],
    [gl.UNPACK_SKIP_ROWS, 0],
    [gl.UNPACK_SKIP_PIXELS, 0],
    [gl.UNPACK_SKIP_IMAGES, 0],
    [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE]
  ],
  PART = 262144
export const lane0 = new Lane(3)
export class Tex {
  // o: srgb, an (anisotropy), wrap (repeat), last (last size that is kept), plain (do not pack)
  constructor(r, w, h, n, o = {}) {
    const gl = (this.gl = r.getContext()),
      f = form(r),
      A = (this.A = n ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D),
      S = r.state
    this.packed = f.fmt >= 0 && !o.plain
    Object.assign(this, {
      r,
      w,
      h,
      n,
      fmt: this.packed ? f.fmt : -1,
      lv: Math.min(o.lv || 99, Math.floor(Math.log2(Math.max(w, h))) + 1),
      f: this.packed ? f[o.srgb ? 'srgb' : 'lin'] : o.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8
    })
    const t = (this.tex = n ? new THREE.DataArrayTexture(null, w, h, n) : new THREE.Texture())
    t.flipY = false
    t.generateMipmaps = false
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.anisotropy = Math.min(o.an || 1, r.capabilities.getMaxAnisotropy())
    if (o.srgb) t.colorSpace = THREE.SRGBColorSpace
    if (o.wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping
    if (o.wrapS) t.wrapS = THREE.RepeatWrapping
    t.source.dataReady = false
    if (!n) t.image = { width: w, height: h }
    this.id = gl.createTexture()
    S.activeTexture(gl.TEXTURE0)
    S.bindTexture(A, this.id)
    if (n) gl.texStorage3D(A, this.lv, this.f, w, h, n)
    else gl.texStorage2D(A, this.lv, this.f, w, h)
    const c = o.wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, o.wrapS ? gl.REPEAT : c],
      [gl.TEXTURE_WRAP_T, c]
    ])
      gl.texParameteri(A, k, v)
    const e = gl.getExtension('EXT_texture_filter_anisotropic')
    if (e && t.anisotropy > 1) gl.texParameterf(A, e.TEXTURE_MAX_ANISOTROPY_EXT, t.anisotropy)
    const p = r.properties.get(t)
    p.__webglTexture = this.id
    p.__webglInit = true
    p.__version = t.version // hand the raw texture to three.js
    this.bytes = 0
    for (let k = 0, W = w, H = h; k < this.lv; k++, W = Math.max(1, W >> 1), H = Math.max(1, H >> 1))
      this.bytes += (this.packed ? ((W + 3) >> 2) * ((H + 3) >> 2) * 16 : W * H * 4) * (n || 1)
    t.dispose = () => {
      if (this.id) {
        gl.deleteTexture(this.id)
        this.id = null
        S.reset()
      }
    }
  }
  bind() {
    const { gl, r } = this
    r.state.activeTexture(gl.TEXTURE0)
    r.state.bindTexture(this.A, this.id)
    for (const [k, v] of STORE(gl)) r.state.pixelStorei(k, v)
  }
  // rows y..y+m of size k of one layer (or of c layers at once)
  part(layer, k, y, m, d, c = 1) {
    const { gl, A, f, n } = this,
      W = Math.max(1, this.w >> k)
    if (n) {
      if (this.packed) gl.compressedTexSubImage3D(A, k, 0, y, layer, W, m, c, f, d)
      else gl.texSubImage3D(A, k, 0, y, layer, W, m, c, gl.RGBA, gl.UNSIGNED_BYTE, d)
    } else if (this.packed) gl.compressedTexSubImage2D(A, k, 0, y, W, m, f, d)
    else gl.texSubImage2D(A, k, 0, y, W, m, gl.RGBA, gl.UNSIGNED_BYTE, d)
  }
  // all sizes of one layer through a lane, in pieces of a quarter megabyte; the small sizes go first, so nothing is ever drawn from an empty size
  put(layer, lv, lane = lane0) {
    const u = this.packed ? 4 : 1,
      big = []
    let small = [],
      sb = 0
    const run = []
    for (let k = Math.min(lv.length, this.lv) - 1; k >= 0; k--) {
      const d = lv[k]
      if (sb + d.length <= PART) {
        small.push([k, d])
        sb += d.length
      } else big.push([k, d])
    }
    if (small.length)
      run.push(
        lane.add(() => {
          if (!this.id) return
          this.bind()
          for (const [k, d] of small) this.part(layer, k, 0, Math.max(1, this.h >> k), d)
        }, sb)
      )
    for (const [k, d] of big) {
      const H = Math.max(1, this.h >> k),
        rows = Math.ceil(H / u),
        rb = d.length / rows,
        st = Math.max(1, Math.floor(PART / rb))
      for (let q = 0; q < rows; q += st) {
        const e = Math.min(rows, q + st)
        run.push(
          lane.add(
            () => {
              if (!this.id) return
              this.bind()
              this.part(layer, k, q * u, Math.min(H, e * u) - q * u, d.subarray(q * rb, e * rb))
            },
            (e - q) * rb
          )
        )
      }
    }
    return Promise.all(run)
  }
  // all sizes of c layers in this very moment
  now(layer, lv, c = 1) {
    this.bind()
    lv.forEach((d, k) => k < this.lv && this.part(layer, k, 0, Math.max(1, this.h >> k), d, c))
  }
  // picture -> layer
  async fill(layer, src, o = {}, lane) {
    const r = await pack({
      src: Array.isArray(src) ? src : [src],
      w: this.w,
      h: this.h,
      fmt: this.fmt,
      last: this.lv - 1,
      ...o
    })
    await this.put(layer, r.lv, lane)
    return r
  }
}
// one picture as a texture of its own; without w and h it keeps its size (o.max: at most so wide)
export async function photo(r, src, w, h, o = {}, lane) {
  const { p, mix, cover, light, use, max, flip } = o,
    q = await pack({
      src: Array.isArray(src) ? src : [src],
      w,
      h,
      fmt: o.plain ? -1 : form(r).fmt,
      p,
      mix,
      cover,
      light,
      use,
      max,
      flip
    }),
    t = new Tex(r, q.w, q.h, 0, o)
  await t.put(0, q.lv, lane)
  return t.tex
}
// model files: the pictures inside stay as they are in the file until `repack` sends them to a worker; those that nobody asks for are never opened
const RAW = new WeakMap()
export const lazyPictures = (L) => {
  L.pluginCallbacks.unshift((P) => ({
    name: 'lazy_pictures',
    loadTexture: (i) => {
      const J = P.json,
        T = J.textures[i],
        D = J.images[T.extensions?.EXT_texture_webp?.source ?? T.source],
        s = J.samplers?.[T.sampler] || {}
      if (!OFF || D?.bufferView === undefined || T.extensions?.KHR_texture_basisu) return null
      return P.getDependency('bufferView', D.bufferView).then((b) => {
        const t = new THREE.Texture(null)
        RAW.set(t.source, new Blob([b], { type: D.mimeType }))
        t.flipY = false
        t.name = T.name || D.name || ''
        const w = (c) =>
          c === 33071 ? THREE.ClampToEdgeWrapping : c === 33648 ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping
        t.wrapS = w(s.wrapS)
        t.wrapT = w(s.wrapT)
        P.associations.set(t, { textures: i })
        return t
      })
    }
  }))
  return L
}
// a texture that a model loader made: packed, and the loader's own picture is dropped
export async function repack(r, t, o = {}, lane) {
  const b = RAW.get(t.source) || t.image
  if (
    !(b instanceof Blob) &&
    (!b || !b.width || b.width < 8 || !(typeof ImageBitmap !== 'undefined' && b instanceof ImageBitmap))
  )
    return t
  const n = await photo(
    r,
    b,
    0,
    0,
    {
      srgb: t.colorSpace === THREE.SRGBColorSpace,
      light: t.colorSpace === THREE.SRGBColorSpace,
      wrap: t.wrapS === THREE.RepeatWrapping,
      an: t.anisotropy,
      ...o
    },
    lane
  )
  n.name = t.name
  n.channel = t.channel
  n.offset.copy(t.offset)
  n.repeat.copy(t.repeat)
  n.rotation = t.rotation
  n.center.copy(t.center)
  n.matrixAutoUpdate = t.matrixAutoUpdate
  n.matrix.copy(t.matrix)
  t.dispose()
  return n
}
// ---- the numbers of meshes go to the card before they are shown, one mesh a job, so that a new street or a turn of the head does not stop the picture
let pr = null
export function prime(r, meshes, lane = lane0) {
  pr ||= {
    rt: new THREE.WebGLRenderTarget(1, 1),
    s: new THREE.Scene(),
    c: new THREE.Camera(),
    m: new THREE.MeshBasicMaterial({ colorWrite: false, depthTest: false, depthWrite: false })
  }
  return Promise.all(
    meshes.map((g) => {
      g = g.geometry || g
      const a = new Set(Object.values(g.attributes).map((q) => (q.isInterleavedBufferAttribute ? q.data : q)))
      let b = g.index ? g.index.array.byteLength : 0
      for (const q of a) b += q.array.byteLength
      return lane.add(() => {
        const o = r.getRenderTarget(),
          { start, count } = g.drawRange,
          m = new THREE.Mesh(g, pr.m)
        m.frustumCulled = false
        pr.s.add(m)
        g.setDrawRange(0, 3)
        try {
          r.setRenderTarget(pr.rt)
          r.render(pr.s, pr.c)
        } finally {
          r.setRenderTarget(o)
          g.setDrawRange(start, count)
          pr.s.remove(m)
        }
      }, b)
    })
  )
}
// ---- the shadow map three.js would make has a colour picture of four bytes a pixel that nobody reads: one byte will do
export function slimShadow(l) {
  const { x, y } = l.shadow.mapSize,
    m = (l.shadow.map = new THREE.WebGLRenderTarget(x, y, { format: THREE.RedFormat })),
    d = (m.depthTexture = new THREE.DepthTexture(x, y, THREE.UnsignedIntType))
  d.format = THREE.DepthFormat
  d.compareFunction = THREE.LessEqualCompare
  d.minFilter = d.magFilter = THREE.LinearFilter
}
