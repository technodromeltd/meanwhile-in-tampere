import { fetchPacked } from './packed.js'
import * as THREE from 'three'
import { Tex } from './texgpu.js'
import { Lane, pause, slice } from './gpuq.js'
export { pause, slice }
// Shared tools for the real people and vehicles: a small GLB reader (quantised + meshopt), texture arrays filled one
// picture per frame, instanced draw pools that show fewer instances to the camera than to the shadow map, and shader warm-up.
const CT = {
    5120: Int8Array,
    5121: Uint8Array,
    5122: Int16Array,
    5123: Uint16Array,
    5125: Uint32Array,
    5126: Float32Array
  },
  NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 },
  NK = { 5120: 1 / 127, 5121: 1 / 255, 5122: 1 / 32767, 5123: 1 / 65535 }
export const MODELS = import.meta.env.BASE_URL + 'photo/models/'
let dec = null
const decoder = () =>
  (dec ||= import('three/addons/libs/meshopt_decoder.module.js').then(async ({ MeshoptDecoder: M }) => {
    try {
      M.useWorkers(1)
    } catch {}
    await M.ready
    return M
  }))
export async function getJSON(u) {
  const r = await (/\b(walls|lines|net)\.json$/.test(u) ? fetchPacked(u) : fetch(u))
  if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw new Error('missing ' + u)
  return r.json()
}
export class GLB {
  static async load(url) {
    const r = await fetchPacked(url),
      b = r.ok ? await r.arrayBuffer() : null,
      d = b && b.byteLength > 28 && new DataView(b)
    if (!d || d.getUint32(0, true) !== 0x46546c67) throw new Error('missing ' + url)
    const g = new GLB(),
      n = d.getUint32(12, true)
    g.j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n)))
    g.bin = new Uint8Array(b, 28 + n)
    g.v = []
    g.M = await decoder()
    g.nodes()
    return g
  }
  view(i) {
    return (this.v[i] ||= (async () => {
      const v = this.j.bufferViews[i],
        e = v.extensions?.EXT_meshopt_compression || v.extensions?.KHR_meshopt_compression
      if (!e) return this.bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength).buffer
      const a = await this.M.decodeGltfBufferAsync(
        e.count,
        e.byteStride,
        this.bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength),
        e.mode,
        e.filter
      )
      return a.byteOffset || a.byteLength !== a.buffer.byteLength ? a.slice().buffer : a.buffer
    })())
  }
  async acc(i) {
    // a = numbers, s = stride, o = offset, n = count, k = scale of normalised integers
    if (i === undefined) return null
    const q = this.j.accessors[i],
      T = CT[q.componentType],
      c = NC[q.type],
      bv = this.j.bufferViews[q.bufferView],
      st = bv.byteStride || bv.extensions?.EXT_meshopt_compression?.byteStride || c * T.BYTES_PER_ELEMENT
    return {
      a: new T(await this.view(q.bufferView)),
      s: q.type === 'SCALAR' ? 1 : st / T.BYTES_PER_ELEMENT,
      o: (q.byteOffset || 0) / T.BYTES_PER_ELEMENT,
      n: q.count,
      k: q.normalized ? NK[q.componentType] : 1,
      c
    }
  }
  nodes() {
    this.N = this.j.nodes.map((n) => ({
      ...n,
      m: n.matrix
        ? new THREE.Matrix4().fromArray(n.matrix)
        : new THREE.Matrix4().compose(
            new THREE.Vector3(...(n.translation || [0, 0, 0])),
            new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])),
            new THREE.Vector3(...(n.scale || [1, 1, 1]))
          )
    }))
    const go = (i, p) => {
      const n = this.N[i]
      n.w = p ? p.clone().multiply(n.m) : n.m
      ;(n.children || []).forEach((c) => go(c, n.w))
    }
    this.j.scenes[0].nodes.forEach((i) => go(i))
  }
  find(name) {
    return this.N.find((n) => n.name === name)
  }
  // every mesh part under a node, with its matrix relative to `rel` (a node's own frame) or to the model
  async parts(node, rel) {
    const out = [],
      inv = rel ? rel.w.clone().invert() : null,
      go = async (n) => {
        if (n.mesh !== undefined)
          for (const p of this.j.meshes[n.mesh].primitives) {
            const a = p.attributes
            out.push({
              mat: this.j.materials[p.material].name,
              m: inv ? inv.clone().multiply(n.w) : n.w.clone(),
              i: await this.acc(p.indices),
              p: await this.acc(a.POSITION),
              n: await this.acc(a.NORMAL),
              t: await this.acc(a.TEXCOORD_0),
              c: await this.acc(a.COLOR_0),
              b: await this.acc(a.JOINTS_0),
              w: await this.acc(a.WEIGHTS_0),
              skin: n.skin
            })
          }
        for (const c of n.children || []) await go(this.N[c])
      }
    if (node) await go(node)
    return out
  }
  image(name) {
    const k = (this.j.images || []).findIndex((i) => i.name === name)
    if (k < 0) return null
    const v = this.j.bufferViews[this.j.images[k].bufferView]
    return new Blob([this.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)], {
      type: this.j.images[k].mimeType
    })
  }
}
// ---- texture arrays on the graphics card; `one` colour stands in for a missing picture
export class Layers {
  // kind: srgb, cover (srgb with cut-outs in alpha), rgba, rg (two numbers)
  constructor(renderer, w, h, n, kind, an = 4) {
    this.x = new Tex(renderer, (w + 3) & ~3, (h + 3) & ~3, n, {
      srgb: kind === 'srgb' || kind === 'cover',
      an,
      lv: Math.floor(Math.log2(Math.min(w, h))) + 1
    })
    this.t = this.x.tex
    this.o = { p: 4, cover: kind === 'cover', mix: kind === 'rg' ? 0xdc10 : undefined }
  }
  put(layer, blob, one, jobs) {
    return this.x.fill(layer, blob || new ImageData(new Uint8ClampedArray([...one, 255]), 1, 1), this.o, jobs)
  }
}
// ---- work that has to happen between frames
export class Jobs extends Lane {
  constructor() {
    super(4)
  }
}
// ---- instanced pool. show(o, m) draws for the camera, cast(o, m) only for the shadow map. extra = [[name, size], ...]
export class Pool {
  constructor(group, geo, mat, cap, extra, o = {}) {
    this.geo = new THREE.BufferGeometry()
    for (const k in geo.attributes) this.geo.setAttribute(k, geo.attributes[k])
    this.geo.setIndex(geo.index)
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
    this.extra = extra
    this.cap = 0
    this.m = new THREE.InstancedMesh(this.geo, mat, 1)
    this.m.frustumCulled = false
    this.m.castShadow = !!o.cast
    this.m.receiveShadow = o.recv !== false
    this.m.matrixAutoUpdate = false
    if (o.depth) this.m.customDepthMaterial = o.depth
    if (o.order !== undefined) this.m.renderOrder = o.order
    if (o.opaqueAO) this.m.userData.treatAsOpaque = true
    this.m.visible = false
    group.add(this.m)
    this.size(cap)
    this.vis = []
    this.shd = []
    this.base = 0
    this.nv = 0
    this.nt = 0
    this.m.onBeforeShadow = () => {
      this.m.count = this.sn ?? this.nt
    }
    this.m.onBeforeRender = () => {
      this.m.count = this.nv
    }
  }
  // matrix and extras of an instance lie one after the other in ONE buffer: one upload a frame, not one for each of them
  size(cap) {
    if (cap <= this.cap) return
    const w = (this.w = this.extra.reduce((s, [, n]) => s + n, 16)),
      a = new Float32Array(cap * w)
    if (this.B) a.set(this.B.array)
    const b = (this.B = new THREE.InstancedInterleavedBuffer(a, w))
    b.setUsage(THREE.DynamicDrawUsage)
    this.m.instanceMatrix = new THREE.InterleavedBufferAttribute(b, 16, 0)
    let o = 16
    for (const [k, n] of this.extra) {
      this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(b, n, o))
      o += n
    }
    this.cap = cap
  }
  put(i, m, e) {
    const a = this.B.array,
      x = this.extra
    let o = i * this.w
    a.set(m, o)
    o += 16
    for (let k = 0; k < x.length; k++) {
      a.set(e[k], o)
      o += x[k][1]
    }
  }
  // instances 0..base stay as they are (written with `fixed`), the rest is written anew every frame
  fixed(list) {
    if (list.length > this.cap - 64) this.size(Math.ceil((list.length + 64) * 1.25))
    for (let i = 0; i < list.length; i++) this.put(i, list[i].m, list[i].e)
    this.base = list.length
    this.all = true
  }
  flush() {
    const a = this.vis,
      b = this.shd,
      n0 = this.base,
      n = n0 + a.length + b.length
    if (n > this.cap) {
      this.size(Math.ceil(n * 1.5))
      this.all = true
    }
    let i = n0
    for (const o of a) this.put(i++, o.m, o.e)
    this.nv = i
    for (const o of b) this.put(i++, o.m, o.e)
    this.nt = i
    if (n > (this.all ? 0 : n0)) {
      const t = this.B,
        s = this.all ? 0 : n0
      t.clearUpdateRanges()
      t.addUpdateRange(s * this.w, (n - s) * this.w)
      t.needsUpdate = true
    }
    this.all = false
    this.m.visible = n > 0
    this.m.count = this.nv
    a.length = b.length = 0
  }
}
// ---- compile shaders ahead of time for the render target the picture is drawn to, so nothing waits when models appear
export async function warm(renderer, scene, camera, meshes) {
  const g = new THREE.Group(),
    rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  for (const m of meshes) g.add(m)
  const o = renderer.getRenderTarget()
  let p
  try {
    renderer.setRenderTarget(rt)
    p = renderer.compileAsync(g, camera, scene)
  } finally {
    renderer.setRenderTarget(o)
  }
  await Promise.race([p, new Promise((r) => setTimeout(r, 9000))])
  rt.dispose()
  for (const m of meshes) renderer.first?.ready(m) // their first picture leaves nothing out (firstuse.js)
}
export const lin = (h) => {
  const c = new THREE.Color(h)
  return [c.r, c.g, c.b]
}
// frustum test for spheres; planes are read once per frame
export class View {
  constructor() {
    this.f = new THREE.Frustum()
    this.m = new THREE.Matrix4()
    this.p = new Float32Array(24)
  }
  set(cam) {
    cam.updateMatrixWorld()
    this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert())
    this.f.setFromProjectionMatrix(this.m)
    this.f.planes.forEach((q, i) => {
      this.p[i * 4] = q.normal.x
      this.p[i * 4 + 1] = q.normal.y
      this.p[i * 4 + 2] = q.normal.z
      this.p[i * 4 + 3] = q.constant
    })
  }
  has(x, y, z, r) {
    const p = this.p
    for (let i = 0; i < 24; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false
    return true
  }
}
