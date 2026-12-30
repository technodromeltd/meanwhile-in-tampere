import * as THREE from 'three'
import * as F3 from '../far3d.js'
import { patch } from '../shared.js'
import { QUAL } from '../quality.js'
import { PH } from '../materials.js'
import { impostorMaterial } from '../foliage.js'
import { nearHouse } from '../facades3d.js'
import { photo } from '../texgpu.js'
import { Lane } from '../gpuq.js'
// The distant land of the whole city, always round the player (files outer/far/, made by tools/acquire/outer/far_*.py). The looks (shaders of land, houses,
// wood rows, water) are those of far3d.js; new is where everything comes from: five windows of colour, mask and shore that move with the player and are
// filled cell by cell, and nets of land, houses, rows and single trees that a worker makes again after every 200 m. Without the files the old land stays.
const { PARTS, FAR, Far3D } = F3,
  LOW = QUAL.low,
  DIR = new URL(import.meta.env.BASE_URL + 'outer/far/', document.baseURI).href,
  SZ = [1, 2, 4, 10, 25],
  NC = 20,
  PX = LOW ? 64 : 128,
  N = NC * PX,
  X0 = -1856,
  Z0 = -1632,
  STEP = 200
const RT = LOW ? 700 : 1300 // single trees as far as this from the player
const WIN = {
  uPl: { value: new THREE.Vector2() },
  uVal: { value: [0, 0, 0, 0, 1e6] },
  uRk: { value: new THREE.Vector4(LOW ? 420 : 900, RT, 0, 0) }
} // uRk: where the closed roof of leaves begins, counted from the player; z: how far the ring round the centre has closed
const BED = [0.0212, 0.0248, 0.0285] // the lake bed of the near tiles, linear
const RINGK =
  'uniform vec4 uRk; uniform vec3 uRing; float ringK(vec2 p){ vec2 a=abs(p-vec2(64.,-96.))-vec2(1920.,1536.); return min(smoothstep(uRing.x,uRing.y,max(a.x,a.y)+uRk.z),smoothstep(uRk.x,uRk.y,length(p-uPl))); }\n'
const MAP = `uniform highp sampler2DArray tLand,tMask,tShore; uniform vec2 uPl; uniform float uVal[5]; vec3 fU; vec2 fA,fB; float fS;
void farUV(vec2 p){ vec2 d_=abs(p-uPl); float m_=max(d_.x,d_.y)*(1.+.07*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))); float l_=4.; fS=25.; if(m_<uVal[0]){ l_=0.; fS=1.; } else if(m_<uVal[1]){ l_=1.; fS=2.; } else if(m_<uVal[2]){ l_=2.; fS=4.; } else if(m_<uVal[3]){ l_=3.; fS=10.; }
 float k_=1./(fS*${(NC * 128).toFixed(1)}); fU=vec3((p-vec2(${X0}.,${Z0}.))*k_,l_); fA=dFdx(p)*k_; fB=dFdy(p)*k_; }
vec3 farC(){ vec3 c=textureGrad(tLand,fU,fA,fB).rgb; return .3*c/(1.3-c); }`
// the shaders of far3d.js with other places to read from. A text that is not found any more is an error at once, not a wrong picture
const swap = (s, L) => {
  for (const [a, b, n = 1] of L) {
    const p = s.split(a)
    if (p.length - 1 !== n) throw new Error('distant land: shader text ' + (p.length - 1) + 'x: ' + a.slice(0, 60))
    s = p.join(b)
  }
  return s
}
const own = (m, key, V, F) => {
  const f = m.onBeforeCompile,
    k = m.customProgramCacheKey
  m.onBeforeCompile = (s, r) => {
    f(s, r)
    Object.assign(s.uniforms, WIN)
    s.vertexShader = swap(s.vertexShader, V)
    s.fragmentShader = swap(s.fragmentShader, F)
  }
  m.customProgramCacheKey = () => k() + key
  return m
}
const WOODF = [
  [PARTS.MAP, MAP],
  ['uniform vec3 uRing; float farW', RINGK + 'float farW'],
  ['/mix(1.6,20.,fU.y)', '/(fS*2.)']
]
const BEGIN = '#include <begin_vertex>'
const landMat = () =>
  own(
    PARTS.landMaterial(),
    'R',
    [
      ['#include <common>', '#include <common>\nattribute vec4 aL; uniform vec2 uPl; ' + RINGK],
      [BEGIN, BEGIN + '\ntransformed=vec3(aL.x*8.,aL.y*.05,aL.z*8.); transformed.y+=aL.w*.2*ringK(transformed.xz);\n']
    ],
    [
      WOODF[0],
      WOODF[1],
      WOODF[2],
      ['*smoothstep(uRing.x,uRing.y,max(a.x,a.y));', '*ringK(p);'],
      ['smoothstep(uRing.x,uRing.y,rg)', 'ringK(p)', 2],
      [
        'smoothstep(.10,.42,l_)),1.-wd); }',
        'smoothstep(.10,.42,l_)),1.-wd); l_=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(l_)*vec3(.98,1.,1.03),.7*mk.b*(1.-wd)); }'
      ] /* asphalt and yards as grey as those of the near tiles */,
      [
        'float sd_=textureGrad(tShore,fU,fA,fB).r-.5,aw_=clamp(fwidth(sd_)*.7,.004,.25);',
        'float sd_=(textureGrad(tShore,fU,fA,fB).r-.5)*fS,aw_=clamp(fwidth(sd_)*.7,.004*fS,.25*fS);'
      ],
      ['smoothstep(0.,800.,max(e_.x,e_.y))', 'smoothstep(0.,800.,min(max(e_.x,e_.y),length(vW.xz-uPl)-640.))']
    ]
  )
const houseMat = () => {
  const m = PARTS.houseMaterial()
  nearHouse(m)
  return own(
    m,
    'R',
    [
      [
        'attribute vec4 aH;',
        'attribute vec4 aP_,aQ_; vec4 aH; flat varying vec3 vCw_,vCr_; vec3 c565(float v){ float r=floor(v/2048.),g=floor((v-r*2048.)/32.),b=v-r*2048.-g*32.; return v<.5?vec3(0.):pow(vec3(r/31.,g/63.,b/31.),vec3(2.2))+1e-4; }'
      ],
      [
        BEGIN,
        BEGIN +
          '\n{ float j_=floor(aQ_.y/256.); aH=vec4(aP_.w,aQ_.x,aQ_.y-j_*256.,j_); transformed=vec3((aH.z-65.)*256.-1856.+aP_.x/64.,(aP_.y-4000.)/20.,(aH.w-65.)*256.-1632.+aP_.z/64.); vCw_=c565(aQ_.z); vCr_=c565(aQ_.w); }\n'
      ],
      ['vO_=position.xz;', 'vO_=transformed.xz;']
    ],
    [
      WOODF[0],
      WOODF[1],
      WOODF[2],
      ['*smoothstep(uRing.x,uRing.y,max(a.x,a.y));', '*ringK(p);'],
      ['flat varying vec2 vO_;', 'flat varying vec2 vO_; flat varying vec3 vCw_,vCr_;'],
      ['vec3 c=PL[int(k)]*(1.05+.45*fract(s*7.3))', 'vec3 c=vCw_.g>0.?vCw_*.95:PL[int(k)]*(1.05+.45*fract(s*7.3))'],
      [
        'c=mix(rf_*clamp(l_/.13,.6,1.7),vec3(l_)*.7+c*.2,.35);',
        'if(vCr_.g>0.) c=vCr_*.85*clamp(mix(1.,l_/max(dot(vCr_,vec3(.3,.59,.11)),.02),.35),.7,1.3); else c=mix(rf_*clamp(l_/.13,.6,1.7),vec3(l_)*.7+c*.2,.35);'
      ]
    ]
  ) /* houses that p3 has finished bring the colours of their near walls and roofs */
}
const stripMat = () =>
  own(
    PARTS.stripMaterial(),
    'R',
    [['(iQ.x-128.)*.5*dot(r_,t_)', 'dot((iQ.xw-128.)*.5,r_)']],
    [
      [
        'diffuseColor.rgb=c; gN=normalize(vec3(vK.z,0.,vK.w)',
        'c*=mix(vec3(.80,.83,.95),vec3(1.),max(row_,uSnow)); diffuseColor.rgb=c; gN=normalize(vec3(vK.z,0.,vK.w)'
      ]
    ] /* leaf trees as dark as the single ones in front of them */
  )
const KIND = [
  ['linden_A', 'linden_B'],
  ['maple_A', 'maple_B'],
  ['birch_A', 'birch_A', 'birch_B'],
  ['pine_A', 'pine_B'],
  ['spruce_A', 'spruce_B'],
  ['linden_B']
] // as in trees_ of far3d.js
export class FarRound extends Far3D {
  constructor(...a) {
    super(...a)
    Object.assign(this, {
      lane: new Lane(6),
      p: { x: 0, z: 0, k: 0, ring: 460, low: LOW },
      kind: {},
      tick: 0,
      val: [0, 0, 0, 0, 1e6],
      stat: { builds: 0, cells: 0, ms: 0 }
    })
  }
  ask(job, ...a) {
    const id = (this.oid = (this.oid || 0) + 1)
    return new Promise((res, rej) => {
      ;(this.owait ||= new Map()).set(id, [res, rej])
      this.o.postMessage({ id, job, a })
    })
  }
  async start() {
    if (this.state !== 'waiting') return
    const idx = await fetch(DIR + 'index.json', { cache: 'no-cache' })
        .then((r) => (r.ok && !/html/.test(r.headers.get('content-type') || '') ? r.json() : null))
        .catch(() => null),
      gl = this.r.getContext(),
      bc = gl.getExtension('WEBGL_compressed_texture_s3tc'),
      bs = gl.getExtension('WEBGL_compressed_texture_s3tc_srgb'),
      et = gl.getExtension('WEBGL_compressed_texture_etc')
    if (!idx || !F3.NEAR || PH.off || !((bc && bs) || et)) return super.start()
    this.state = 'loading'
    this.fmt = bc && bs ? 'bc1' : 'etc1'
    try {
      this.o = new Worker(new URL('./farland.js', import.meta.url), { type: 'module' })
      this.o.onmessage = ({ data: { id, r, e } }) => {
        const q = this.owait.get(id)
        this.owait.delete(id)
        e ? q[1](new Error(e)) : q[0](r)
      }
      this.o.onerror = (e) => {
        for (const q of this.owait.values()) q[1](new Error(e.message || 'worker'))
        this.owait.clear()
      }
      this.w = new Worker(new URL('../farwork.js', import.meta.url), { type: 'module' })
      this.w.onmessage = ({ data: { id, r, e } }) => {
        const q = this.wait.get(id)
        this.wait.delete(id)
        e ? q[1](new Error(e)) : q[0](r)
      }
      this.w.onerror = () => {
        for (const q of this.wait.values()) q[1](new Error('worker'))
        this.wait.clear()
      }
      this.place()
      await this.ask('init', DIR, idx)
      const f =
        bc && bs
          ? [bs.COMPRESSED_SRGB_S3TC_DXT1_EXT, bc.COMPRESSED_RGB_S3TC_DXT1_EXT]
          : [et.COMPRESSED_SRGB8_ETC2, et.COMPRESSED_RGB8_ETC2]
      this.tex = [
        await this.lane.add(() => this.make(N, f[0], LOW ? 4 : 8)),
        await this.lane.add(() => this.make(N / 2, f[1], 1)),
        await this.lane.add(() => this.make(N / 2, gl.R8, 1))
      ]
      ;[FAR.tLand.value, FAR.tMask.value, FAR.tShore.value] = this.tex.map((t) => t.t)
      this.slots = SZ.map(() => new Array(NC * NC).fill(null))
      this.lo = SZ.map(() => [1e9, 1e9])
      while (await this.fill1(3)); // the two coarse windows before anything is shown
      this.group = new THREE.Group()
      this.group.name = 'far3d'
      this.wedge = []
      const H = await this.ask('openHouses')
      this.solid = this.W.outer
        ? H.solid.filter((p) => {
            let a = 0,
              b = 0
            const n = (p.length - 1) / 2
            for (let i = 1; i < p.length; i += 2) {
              a += p[i] / n
              b += p[i + 1] / n
            }
            return !(this.W.outer.kind?.(...this.W.outer.tileOf(a, b)) === 't')
          })
        : H.solid
      this.mat = { land: landMat(), houses: houseMat(), cards: stripMat() }
      PARTS.tStrip.value = await photo(this.r, PARTS.DIR + `wood_${LOW ? 'low' : 'high'}.webp`, 0, 0, {
        plain: true,
        srgb: true,
        light: true,
        wrapS: true,
        flip: true,
        an: 2
      })
      await this.build()
      this.rails(await this.work('rails', PARTS.DIR + 'rail.bin').catch(() => null))
      await this.ready()
      this.seen()
      this.work('trees', PARTS.DIR + `fill_${LOW ? 'low' : 'high'}.bin`)
        .catch(() => null)
        .then((d) => {
          this.w?.terminate()
          this.w = null
          return this.woods(d)
        })
        .catch((e) => this.err.push(e.message))
    } catch (e) {
      this.state = 'none'
      this.err.push(e.message)
      this.group?.removeFromParent()
      this.o?.terminate()
      this.w?.terminate()
      this.w = null
      console.warn('distant land round the player: not there,', e.message)
    }
  }
  // ---- windows
  make(n, f, an) {
    const gl = this.r.getContext(),
      G = gl.TEXTURE_2D_ARRAY,
      h = gl.createTexture(),
      lv = Math.log2(n / NC) - 1,
      t = new THREE.DataArrayTexture(null, n, n, 5)
    t.source.dataReady = false
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    gl.bindTexture(G, h)
    gl.texStorage3D(G, lv, f, n, n, 5)
    for (const [a, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.REPEAT],
      [gl.TEXTURE_WRAP_T, gl.REPEAT]
    ])
      gl.texParameteri(G, a, v)
    const e = gl.getExtension('EXT_texture_filter_anisotropic')
    if (e && an > 1) gl.texParameterf(G, e.TEXTURE_MAX_ANISOTROPY_EXT, an)
    const q = this.r.properties.get(t)
    q.__webglTexture = h
    q.__webglInit = true
    q.__version = t.version
    this.r.state.reset()
    let b = 0
    for (let k = 0, w = n; k < lv; k++, w >>= 1) b += (f === gl.R8 ? w * w : (w * w) / 2) * 5
    this.bytes += b
    return { t, h, f, lv }
  }
  put(l, i, j, c) {
    // one cell with all its sizes in the three pictures
    const gl = this.r.getContext(),
      G = gl.TEXTURE_2D_ARRAY,
      m = (v) => ((v % NC) + NC) % NC
    for (const [a, v] of [
      [gl.UNPACK_FLIP_Y_WEBGL, false],
      [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false],
      [gl.UNPACK_ALIGNMENT, 1],
      [gl.UNPACK_ROW_LENGTH, 0],
      [gl.UNPACK_SKIP_ROWS, 0],
      [gl.UNPACK_SKIP_PIXELS, 0],
      [gl.UNPACK_IMAGE_HEIGHT, 0],
      [gl.UNPACK_SKIP_IMAGES, 0]
    ])
      this.r.state.pixelStorei(a, v)
    this.tex.forEach(({ h, f }, k) => {
      this.r.state.bindTexture(G, h)
      c[k].forEach((d, q) => {
        const n = (k ? PX / 2 : PX) >> q
        if (k === 2) gl.texSubImage3D(G, q, m(i) * n, m(j) * n, l, n, n, 1, gl.RED, gl.UNSIGNED_BYTE, d)
        else gl.compressedTexSubImage3D(G, q, m(i) * n, m(j) * n, l, n, n, 1, f, d)
      })
    })
  }
  // cells of window l that are missing now, the nearest first, and how far the window reaches: [cells, metres]
  gaps(l) {
    const { x, z } = this.eye,
      M = 128 * SZ[l],
      S = this.slots[l],
      a = Math.round((x - X0) / M) - NC / 2,
      b = Math.round((z - Z0) / M) - NC / 2,
      L = []
    let r = Math.min(x - X0 - a * M, X0 + (a + NC) * M - x, z - Z0 - b * M, Z0 + (b + NC) * M - z)
    for (let j = b; j < b + NC; j++)
      for (let i = a; i < a + NC; i++) {
        const q = S[(((j % NC) + NC) % NC) * NC + (((i % NC) + NC) % NC)]
        if (q && q[0] === i && q[1] === j) continue
        const u = X0 + i * M,
          v = Z0 + j * M
        if (
          (u >= X0 + M && u + M <= 1984 - M && v >= Z0 + M && v + M <= 1440 - M) ||
          Math.hypot(Math.max(u, -u - M, 0), Math.max(v, -v - M, 0)) > 27000
        )
          continue // inside the centre or behind the horizon: nothing there is drawn with it
        const d = Math.max(u - x, x - u - M, v - z, z - v - M, 0)
        L.push([d, i, j])
        if (d < r) r = d
      }
    return [L.sort((p, q) => p[0] - q[0]), Math.max(0, r - 24 * SZ[l])]
  }
  // the next piece of the windows, coarse before fine. false: nothing is missing down to window `min`
  async fill1(min) {
    for (let l = 4; l >= min; l--) {
      const [L] = this.gaps(l)
      if (!L.length) continue
      const bi = L[0][1] >> 3,
        bj = L[0][2] >> 3,
        C = L.filter((c) => c[1] >> 3 === bi && c[2] >> 3 === bj).slice(0, min > 2 ? 64 : 16),
        r = await this.ask(
          'cells',
          l,
          bi,
          bj,
          C.map((c) => [c[1] & 7, c[2] & 7]),
          PX,
          this.fmt
        ),
        S = this.slots[l],
        key = (i, j) => (((j % NC) + NC) % NC) * NC + (((i % NC) + NC) % NC)
      if (!r) {
        for (const [, i, j] of C) S[key(i, j)] = [i, j]
        return true
      }
      const n = LOW ? 8 : 4
      for (let q = 0; q < C.length; q += n)
        await this.lane.add(
          () => {
            for (let k = q; k < Math.min(q + n, C.length); k++) {
              const [, i, j] = C[k]
              this.put(l, i, j, r[k])
              S[key(i, j)] = [i, j]
            }
            this.newCells = true
          },
          24000 * n * (PX / 128) ** 2
        )
      this.stat.cells += C.length
      return true
    }
    return false
  }
  async stream() {
    if (this.streaming) return
    this.streaming = true
    try {
      while (await this.fill1(0));
    } catch (e) {
      this.err.length < 20 && this.err.push(e.message)
      await new Promise((r) => setTimeout(r, 3000))
    } finally {
      this.streaming = false
    }
  }
  // ---- nets
  place() {
    const e = this.cam.position
    this.eye = { x: e.x, z: e.z }
    const d = Math.max(X0 - e.x, e.x - 1984, Z0 - e.z, e.z - 1440, 0),
      P = this.p
    WIN.uPl.value.set(e.x, e.z)
    P.x = e.x
    P.z = e.z
    P.k = d > 900 ? 1e5 : d < 700 ? 0 : P.k
    this.off = Math.min(1, Math.max(0, (d - 600) / 800)) * (LOW ? 300 : 680)
    this.dc = d
  }
  async buf(d, ix) {
    // a buffer of its own, sent in pieces of a megabyte at most. ix: numbers of corners, they need the other kind of buffer, bound while no vertex array is
    const gl = this.r.getContext(),
      T = ix ? gl.ELEMENT_ARRAY_BUFFER : gl.COPY_WRITE_BUFFER,
      on = (b, f) => {
        const v = ix ? gl.getParameter(gl.VERTEX_ARRAY_BINDING) : null
        if (ix) gl.bindVertexArray(null)
        gl.bindBuffer(T, b)
        f()
        gl.bindBuffer(T, null)
        if (ix) gl.bindVertexArray(v)
      }
    const b = await this.lane.add(() => {
        const b = gl.createBuffer()
        on(b, () => gl.bufferData(T, Math.max(4, d.byteLength), gl.STATIC_DRAW))
        return b
      }),
      n = Math.floor(786432 / d.BYTES_PER_ELEMENT)
    for (let o = 0; o < d.length; o += n) {
      const m = Math.min(n, d.length - o)
      await this.lane.add(
        () => on(b, () => gl.bufferSubData(T, o * d.BYTES_PER_ELEMENT, d, o, m)),
        m * d.BYTES_PER_ELEMENT
      )
    }
    return b
  }
  async attr(d, size, norm, inst, ix) {
    const gl = this.r.getContext(),
      t = {
        Int16Array: gl.SHORT,
        Uint16Array: gl.UNSIGNED_SHORT,
        Int8Array: gl.BYTE,
        Uint8Array: gl.UNSIGNED_BYTE,
        Uint32Array: gl.UNSIGNED_INT,
        Float32Array: gl.FLOAT
      }[d.constructor.name],
      a = new THREE.GLBufferAttribute(await this.buf(d, ix), t, size, d.BYTES_PER_ELEMENT, d.length / size, !!norm)
    if (inst) {
      a.isInstancedBufferAttribute = true
      a.meshPerAttribute = 1
    }
    return a
  }
  // three meshes at most: near the player, and one or two runs of directions; which parts of the net they draw is set in `seen`
  net(name, G, at, order) {
    const M = [0, 1, 2].map(() => {
      const g = new THREE.BufferGeometry()
      for (const k in G.a) g.setAttribute(k, G.a[k])
      g.setIndex(G.i)
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(this.bp.x, 0, this.bp.z), 3e4)
      g.setDrawRange(0, 0)
      const o = new THREE.Mesh(g, this.mat[name])
      o.name = 'far ' + name
      o.frustumCulled = false
      o.matrixAutoUpdate = false
      if (order) o.renderOrder = order
      return o
    })
    this.swap(name, { M, at, x: this.bp.x, z: this.bp.z, bytes: G.bytes, tris: at[17] / 3 })
  }
  swap(name, k) {
    const old = this.kind[name]
    this.kind[name] = k
    for (const o of k.M) if (o) this.group.add(o)
    if (old) {
      for (const o of old.M)
        if (o) {
          o.removeFromParent()
          o.geometry.dispose()
        }
      this.bytes -= old.bytes
      this.tris -= old.tris
      old.free?.()
    }
    this.bytes += k.bytes
    this.tris += k.tris
  }
  async build() {
    const t0 = performance.now(),
      P = (this.bp = { ...this.p })
    {
      const r = await this.ask('land', P),
        v = await this.attr(r.V, 4),
        a = { position: v, aL: v, normal: await this.attr(r.N, 4, true) },
        i = await this.attr(r.I, 1, false, false, true)
      await this.lane.add(() =>
        this.net('land', { a, i, bytes: r.V.byteLength + r.N.byteLength + r.I.byteLength }, r.at, 1)
      )
      this.stat.land = [...r.cnt]
    }
    {
      const r = await this.ask('houses', P),
        v = await this.attr(r.A, 4),
        a = { position: v, normal: v, aP_: v, aQ_: await this.attr(r.B, 4) },
        i = await this.attr(r.I, 1, false, false, true)
      await this.lane.add(() =>
        this.net('houses', { a, i, bytes: r.A.byteLength + r.B.byteLength + r.I.byteLength }, r.at)
      )
    }
    {
      const r = await this.ask('cards', P),
        M = []
      let bytes = 0,
        tris = 0
      this.quad ||= {
        p: new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3),
        n: new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)
      }
      for (const { A, Q } of r) {
        const n = A.length / 4
        if (!n) {
          M.push(null)
          continue
        }
        const g = new THREE.InstancedBufferGeometry()
        g.setAttribute('position', this.quad.p)
        g.setAttribute('normal', this.quad.n)
        g.setIndex([0, 1, 2, 0, 2, 3])
        g.setAttribute('iP', await this.attr(A, 4, false, true))
        g.setAttribute('iQ', await this.attr(Q, 4, false, true))
        g.instanceCount = n
        const o = new THREE.Mesh(g, this.mat.cards)
        o.name = 'wood rows'
        o.frustumCulled = false
        o.matrixAutoUpdate = false
        o.renderOrder = 0.5
        M.push(o)
        bytes += A.byteLength + Q.byteLength
        tris += n * 2
      }
      await this.lane.add(() => this.swap('cards', { M, x: P.x, z: P.z, bytes, tris }))
    }
    if (this.tmat) await this.trees2(P)
    this.stat.builds++
    this.stat.ms = performance.now() - t0
  }
  // ---- single trees: the pictures of trees3d.js. K: the numbers of all pictures, once
  async trees2(P, K) {
    const r = await this.ask('trees', { ...P, k: this.off }, RT, K),
      gl = this.r.getContext(),
      M = []
    this.toff = this.off
    const h = r.h,
      t = await this.lane.add(() => {
        const t = new THREE.DataTexture(null, 2048, h, THREE.RGBAFormat, THREE.FloatType),
          x = gl.createTexture()
        this.r.state.activeTexture(gl.TEXTURE0)
        this.r.state.bindTexture(gl.TEXTURE_2D, x)
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 2048, h)
        for (const a of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, a, gl.NEAREST)
        for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, a, gl.CLAMP_TO_EDGE)
        t.source.dataReady = false
        const q = this.r.properties.get(t)
        q.__webglTexture = x
        q.__webglInit = true
        q.__version = t.version
        t.dispose = () => gl.deleteTexture(x)
        t.x = x
        return t
      })
    for (let y = 0; y < h; y += 16) {
      const n = Math.min(16, h - y)
      await this.lane.add(() => {
        this.r.state.activeTexture(gl.TEXTURE0)
        this.r.state.bindTexture(gl.TEXTURE_2D, t.x)
        for (const [a, v] of [
          [gl.UNPACK_FLIP_Y_WEBGL, false],
          [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false],
          [gl.UNPACK_ALIGNMENT, 4],
          [gl.UNPACK_ROW_LENGTH, 0],
          [gl.UNPACK_SKIP_ROWS, 0],
          [gl.UNPACK_SKIP_PIXELS, 0]
        ])
          this.r.state.pixelStorei(a, v)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, 2048, n, gl.RGBA, gl.FLOAT, r.F, y * 8192)
      }, n * 32768)
    }
    const g0 = this.trees.im.geometry,
      L = []
    for (let s = 0; s < 9; s++) {
      const a = s ? r.at[s * 2 - 1] : r.at[0],
        b = s ? r.at[s * 2 + 1] : r.at[1]
      if (a === b) {
        M.push(null)
        continue
      }
      const l = new Float32Array(b - a).map((_, i) => a + i),
        g = new THREE.InstancedBufferGeometry()
      g.index = g0.index
      for (const k of ['position', 'normal']) g.setAttribute(k, g0.attributes[k])
      g.setAttribute('iI', new THREE.InstancedBufferAttribute(l.slice(), 1))
      g.instanceCount = l.length
      const o = new THREE.Mesh(g, this.tmat)
      o.name = 'far trees'
      o.receiveShadow = true
      o.renderOrder = 1
      o.frustumCulled = false
      o.matrixAutoUpdate = false
      o.all = l
      o.tix = r.tix.subarray(a, b)
      L.push(o)
      M.push(o)
    }
    await this.lane.add(() => {
      this.tmat.userData.u.tTree.value = t
      this.swap('trees', { M, x: P.x, z: P.z, bytes: r.F.byteLength + r.n * 4, tris: r.n * 2, free: () => t.dispose() })
      this.lists = L
      this.nt = r.n
      this.nk = null
      if (this.nS) this.near(...this.nS)
    })
  }
  near(S, x, z) {
    this.nS = [S, x, z]
    super.near?.(S, x, z)
    this.sill(S)
  }
  // The near lakes are clear and their bed ends at the last near tile: past its edge one looked under the far water into the sky (a light line on the lake).
  // A wall from the surface to the bed along every such edge closes it. It faces the near side and is lit like the bed (normal up).
  sill(S) {
    let key = ''
    for (const [k, f] of S) if (f >= 1) key += k + ' '
    if (key === this.sk || !this.group) return
    this.sk = key
    const N = new Set(key.split(' ')),
      on = (i, j) => (i >= 0 && i < 15 && j >= 0 && j < 12) || N.has(i + ',' + j),
      P = [],
      I = [],
      W = this.W
    const edge = (i, j) => {
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ]) {
        if (on(i + dx, j + dz)) continue
        const x0 = X0 + i * 256 + (dx > 0 ? 256 : 0),
          z0 = Z0 + j * 256 + (dz > 0 ? 256 : 0),
          ux = dz ? 16 : 0,
          uz = dx ? 16 : 0
        for (let s = 0; s < 16; s++) {
          const u = x0 + ux * (s + 0.5) - dx * 1.5,
            v = z0 + uz * (s + 0.5) - dz * 1.5,
            l = W.water(u, v),
            g = W.height(u, v)
          if (!(l > -50 && g < l - 0.15)) continue
          const n = P.length / 3
          for (const [t, y] of [
            [s, l - 0.06],
            [s + 1, l - 0.06],
            [s, g - 0.6],
            [s + 1, g - 0.6]
          ])
            P.push(x0 + ux * t, y, z0 + uz * t)
          dx > 0 || dz < 0 ? I.push(n, n + 2, n + 1, n + 1, n + 2, n + 3) : I.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
        }
      }
    }
    for (const k of N) if (k) edge(...k.split(',').map(Number))
    for (let i = 0; i < 15; i++) for (let j = 0; j < 12; j++) if (!i || !j || i === 14 || j === 11) edge(i, j)
    if (!this.wall) {
      this.wall = new THREE.Mesh(
        new THREE.BufferGeometry(),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(...BED), roughness: 1 })
      )
      this.wall.name = 'lake edge'
      this.wall.frustumCulled = false
      this.wall.matrixAutoUpdate = false
      this.group.add(this.wall)
    }
    const g = new THREE.BufferGeometry(),
      Y = new Float32Array(P.length)
    for (let i = 1; i < Y.length; i += 3) Y[i] = 1
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(Y, 3))
    g.setIndex(I)
    this.wall.geometry.dispose()
    this.wall.geometry = g
    this.wall.visible = I.length > 0
  }
  async woods(fill) {
    const t = this.trees,
      none = () => {
        WIN.uRk.value.set(0, 40, 0, 0)
        PARTS.RING.uRing.value.x = 0
        PARTS.RING.uRing.value.y = 40
      }
    if (!t) return none()
    for (let i = 0; i < 120 && t.state !== 'ready' && t.state !== 'none'; i++)
      await new Promise((r) => setTimeout(r, 500))
    if (t.state !== 'ready') return none()
    const K = KIND.map((b) =>
        b.map((set) => {
          const it = t.items[set]
          return [t.sets.indexOf(set), it.height_m, (it.dims_m[0] + it.dims_m[2]) / 4]
        })
      ),
      m = impostorMaterial(t.sets.length, { px: LOW ? 128 : 256, single: LOW, tone: t.tone })
    Object.assign(m.userData.u, { tTree: { value: null }, uFade: { value: new THREE.Vector4(0, 1, -100, 1) } })
    while (this.busy) await new Promise((r) => setTimeout(r, 100))
    this.busy = true
    try {
      this.tmat = m
      await this.trees2(this.bp, K)
    } finally {
      this.busy = false
    }
    // closed canopy inside the centre, as in far3d.js
    if (fill) {
      const m2 = await this.trees_(fill, new THREE.Vector4(0, 1, LOW ? 150 : 190, 50)),
        C = new Map(),
        R = fill.r,
        W = (this.fillG = new THREE.Group()),
        g0 = t.im.geometry
      for (let i = 0; i < fill.n; i++) {
        const k = (R[i * 10] > 64) * 2 + (R[i * 10 + 2] > -96)
        C.has(k) ? C.get(k).push(i) : C.set(k, [i])
      }
      for (const l of C.values()) {
        const b = new THREE.Box3(),
          v = new THREE.Vector3(),
          g = new THREE.InstancedBufferGeometry()
        for (const i of l) b.expandByPoint(v.set(R[i * 10], R[i * 10 + 1] + 8, R[i * 10 + 2]))
        g.index = g0.index
        for (const a of ['position', 'normal']) g.setAttribute(a, g0.attributes[a])
        g.setAttribute('iI', new THREE.InstancedBufferAttribute(new Float32Array(l), 1))
        g.instanceCount = l.length
        g.boundingSphere = b.getBoundingSphere(new THREE.Sphere())
        g.boundingSphere.radius += 14
        const o = new THREE.Mesh(g, m2)
        o.receiveShadow = true
        o.renderOrder = 1
        o.name = 'filled canopy'
        W.add(o)
      }
      await this.job(() => this.group.add(W))
    }
  }
  // ---- once a frame
  dirs(x, z) {
    // which of the 16 directions from a place are in the picture
    const k = (this.dk ||= new Map()),
      F = this.fr.planes,
      key = Math.round(x) + '_' + Math.round(z)
    let q = k.get(key)
    if (!q) {
      q = []
      for (let s = 0; s < 16; s++) {
        const p = []
        for (const [r, w] of [
          [450, 0.45],
          [2600, 0.2],
          [26000, 0.08]
        ])
          for (const a of [
            (s / 16) * Math.PI * 2 - Math.PI - w,
            ((s + 0.5) / 16) * Math.PI * 2 - Math.PI,
            ((s + 1) / 16) * Math.PI * 2 - Math.PI + w
          ])
            for (const y of [20, 260])
              p.push(new THREE.Vector3(x + Math.cos(a) * r * 1.02, y - (r > 9999 ? 60 : 0), z + Math.sin(a) * r * 1.02))
        q.push(p)
      }
      if (k.size > 8) k.clear()
      k.set(key, q)
    }
    return q.map((p) => F.every((f, i) => i > 3 || p.some((v) => f.distanceToPoint(v) > 0)))
  }
  seen() {
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse))
    let lx, lz, D
    for (const n in this.kind) {
      const k = this.kind[n]
      if (!D || k.x !== lx || k.z !== lz) {
        D = this.dirs(k.x, k.z)
        lx = k.x
        lz = k.z
      }
      if (n === 'cards' || n === 'trees') {
        k.M.forEach((o, s) => {
          if (o) o.visible = !s || D[s * 2 - 2] || D[s * 2 - 1]
        })
        continue
      }
      const R = [[k.at[0], k.at[1]]]
      for (let s = 0; s < 16; s++)
        if (D[s]) {
          const a = k.at[s + 1],
            b = k.at[s + 2],
            l = R[R.length - 1]
          if (l[1] === a || R.length === 3) l[1] = b
          else if (b > a) R.push([a, b])
        }
      k.M.forEach((o, i) => {
        const r = R[i]
        o.visible = !!r && r[1] > r[0]
        if (r) o.geometry.setDrawRange(r[0], r[1] - r[0])
      })
    }
  }
  update() {
    if (!this.o) return super.update()
    this.jobs.shift()?.()
    if (this.state !== 'ready') return
    const e = this.cam.position
    PARTS.uEye.value.copy(e)
    this.place()
    WIN.uRk.value.z = this.off
    {
      const up = e.y > 125 || e.y - this.W.height(e.x, e.z) > 12
      for (const n of ['far wagons', 'far rails']) {
        const o = ((this.flat ||= {})[n] ??= this.group.getObjectByName(n) || 0)
        if (o) o.visible = up
      }
      if (this.fillG) this.fillG.visible = this.dc < 2500
    }
    const L = this.last_ || { x: 1e9, z: 1e9 }
    if (this.newCells || Math.abs(e.x - L.x) + Math.abs(e.z - L.z) > 6) {
      this.newCells = false
      this.last_ = { x: e.x, z: e.z }
      let miss = 0
      const q = SZ.map((_, l) => {
        const [g, r] = this.gaps(l)
        miss += g.length
        return r
      })
      q[4] = 1e6
      this.goal = q
      this.miss = miss
      if (miss) this.stream()
    }
    for (let l = 0; l < 5; l++) {
      const g = this.goal[l],
        v = this.val[l]
      this.val[l] = g < v ? g : Math.min(g, v + Math.max(4, g * 0.012))
      WIN.uVal.value[l] = this.val[l]
    }
    if (
      !this.busy &&
      this.bp &&
      (Math.hypot(e.x - this.bp.x, e.z - this.bp.z) > STEP ||
        this.p.k !== this.bp.k ||
        (this.tmat && Math.abs(this.off - (this.toff ?? this.off)) > 120))
    ) {
      this.busy = true
      this.build()
        .catch((x) => {
          if (this.err.length < 20) this.err.push(x.message)
          console.warn('distant land:', x.message)
        })
        .finally(() => {
          this.busy = false
        })
    }
    this.seen()
  }
}
