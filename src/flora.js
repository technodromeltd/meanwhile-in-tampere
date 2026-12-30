import * as THREE from 'three'
import { U, patch } from './shared.js'
import { AUT } from './nature.glsl.js'
import { QUAL } from './quality.js'
import { photo } from './texgpu.js'
import { SPOT } from './places.js'
import { sq } from './streetwear.js'
import { fleckFD, floraPost } from './flecks.js'
// What grows where nobody mows, in July: tall grass with its panicles, willowherb, cow parsley, daisies, tansy and lupines on banks, along the
// railway and at the shore (wild.png, tools/yard_green.py), and in the lawns white clover, yellow hawkbit, plantain and the tufts that hang over
// the edge of a path. Crossed cards from one sheet (flora.webp, tools/flora_sheet.py), only round the eye, one draw call.
const DIR = import.meta.env.BASE_URL + 'photo/trees/',
  S = 64,
  M = 10,
  N = S + 2 * M,
  CAP = 9000,
  CORE = 5200,
  FAR = 44,
  NEAR = 15,
  GF = 0.62,
  GN = 0.36
const rnd = (x, z) => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return s - Math.floor(s)
}
const ns = (x, z) => {
  const i = Math.floor(x),
    j = Math.floor(z),
    a = x - i,
    b = z - j,
    u = a * a * (3 - 2 * a),
    v = b * b * (3 - 2 * b)
  return (rnd(i, j) * (1 - u) + rnd(i + 1, j) * u) * (1 - v) + (rnd(i, j + 1) * (1 - u) + rnd(i + 1, j + 1) * u) * v
}
export class Flora {
  constructor(W, scene, kerbs, renderer) {
    Object.assign(this, {
      W,
      scene,
      kerbs,
      r: renderer,
      state: 'waiting',
      p: new THREE.Vector3(1e9, 0, 0),
      job: null,
      kn: 0
    })
  }
  async load(cam) {
    this.state = 'loading'
    try {
      const [tex, b] = await Promise.all([
        photo(
          this.r,
          DIR +
            (this.W.outer
              ? '../nature/flora3.webp' /* the same plants above, those of the woods, bogs, fields and shores below */
              : 'flora.webp'),
          0,
          0,
          { plain: true, srgb: true, light: true, flip: true, an: 4 }
        ),
        fetch(DIR + 'wild.png')
          .then((r) => {
            if (!r.ok) throw new Error('wild.png')
            return r.blob()
          })
          .then((b) => createImageBitmap(b, { colorSpaceConversion: 'none' }))
      ])
      const c = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height }),
        x = c.getContext('2d', { willReadFrequently: true })
      x.drawImage(b, 0, 0)
      const d = x.getImageData(0, 0, b.width, b.height).data
      this.w = new Uint8Array(b.width * b.height)
      for (let i = 0; i < this.w.length; i++) this.w[i] = d[i * 4]
      this.ww = b.width
      this.wh = b.height
      b.close()
      const G = new THREE.InstancedBufferGeometry(),
        P = [],
        I = []
      for (const a of [0, 1])
        for (const [u, v] of [
          [-0.5, 0],
          [0.5, 0],
          [0.5, 1],
          [-0.5, 1]
        ])
          P.push(u, v, a)
      for (const o of [0, 4]) I.push(o, o + 1, o + 2, o, o + 2, o + 3)
      G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      G.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(
          P.map((_, i) => (i % 3 === 1 ? 1 : 0)),
          3
        )
      )
      G.setIndex(I)
      this.ib = new THREE.InstancedInterleavedBuffer(new Float32Array(CAP * 8), 8)
      this.ib.setUsage(THREE.DynamicDrawUsage)
      G.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.ib, 4, 0))
      G.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.ib, 4, 4))
      G.instanceCount = 0
      const mat = patch(
        new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }),
        {
          uniforms: { tFl: { value: tex }, uFh: { value: this.W.outer ? 1 / 3 : 1 } },
          vd: 'uniform float uFh; attribute vec4 iA,iB; varying vec4 vF; varying float vT,vLo;', // iA: place, height; iB: field of the sheet, turn, tint, reach; vLo: a low weed or tuft in the lawn, as bright as the grass round it (it stood there as a black dash)
          vb: `{ float dc_=distance(iA.xz,cameraPosition.xz),f_=smoothstep(iB.w,iB.w*.8,dc_),a_=iB.y+position.z*1.45,h_=iA.w*(.25+.75*f_); vec2 uv_=vec2(position.z>.5?.5-position.x:position.x+.5,position.y); if(fract(iB.z*17.)>.5) uv_.x=1.-uv_.x; transformed=vec3(cos(a_)*position.x,0.,sin(a_)*position.x)*iA.w*(iB.x<1.5?.95:iB.x<7.?.66:iB.x>10.5?1.05:.72); transformed.y=position.y*h_; transformed.xz+=vec2(.10,.06)*(.4+uWind)*iA.w*position.y*position.y*sin(uTime*1.6+iA.x*.8+iA.z*.5); transformed+=iA.xyz-vec3(0.,iB.x>8.5?.02+.18*iA.w:.02,0.);
         float k_=iB.x; vec4 c_=k_<6.5?vec4(mod(k_,4.)*.25,floor(k_*.25)*.5,.25,.5):vec4(.75+mod(k_-7.,2.)*.125,.5+floor((k_-7.)*.5)*.25,.125,.25); if(k_>10.5){ float n_=k_-11.; c_=vec4(mod(n_,4.)*.25,1.+floor(n_*.25)*.25,.25,.25); } c_.yw*=uFh; vF=vec4(c_.x+(.01+.98*uv_.x)*c_.z,1.-c_.y-(1.-(.004+.99*uv_.y))*c_.w,position.y*(k_>10.5?2.4:1.),iA.w>.3?smoothstep(.9,2.1,distance(iA.xyz+vec3(0.,iA.w*.6,0.),cameraPosition)):1.); vT=iB.z; vLo=(1.-smoothstep(.16,.30,iA.w))*step(7.5,iB.x)*step(iB.x,10.5); if(iB.x>41.5){ vec2 l_=vec2(position.x,position.y-.5); transformed=iA.xyz+iA.w*vec3(cos(iB.y)*l_.x-sin(iB.y)*l_.y,0.,sin(iB.y)*l_.x+cos(iB.y)*l_.y); vF.z=1.; vF.w=1.; if(position.z>.5||uSnow>.5) f_=0.; } if(f_<=0.) transformed=vec3(0.,-1e4,0.); }`,
          fd: 'uniform float uFh; uniform sampler2D tFl; varying vec4 vF; varying float vT,vLo;' + fleckFD,
          post: floraPost,
          fm: `vec2 q_=vec2(1024.,1024./uFh),da_=dFdx(vF.xy)*q_,db_=dFdy(vF.xy)*q_; float up_=1.-(1.-vF.y)/uFh; float mp_=max(0.,.5*log2(max(dot(da_,da_),dot(db_,db_)))); vec4 t_=texture2D(tFl,vF.xy,-.7); if(t_.a*(1.+mp_*.40)<.36||vF.w<.995&&vF.w<=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))) discard; gN=vec3(0.,1.,0.); vec3 c=t_.rgb; float gr_=smoothstep(.0,.06,c.g-max(c.r,c.b)*.94),l_=dot(c,vec3(.3,.59,.11)); c=mix(mix(vec3(l_),c,.80)*.86,c*mix(vec3(1.42,1.36,1.2),vec3(1.12,1.28,1.2),vT),gr_)*(.80+.4*fract(vT*7.3)); if(vT>1.) c=mix(vT>3.?c:l_*(vT>2.?vec3(1.40,.36,.70):vec3(1.35,.10,.10)),c*vec3(.50,.52,.50),gr_); c*=mix(mix(1.,.62,step(.14,c.r-c.b)*step(.75,vF.x)*step(0.,up_)),1.,gr_)*mix(.50,1.,max(vLo*.85,smoothstep(0.,.40,vF.z)))*(1.+1.2*vLo*gr_); c*=1.+.5*step(.75,vF.x)*step(up_,.5)*step(0.,up_)+.4*step(up_,0.); ${AUT ? 'c=mix(c,l_*vec3(1.75,1.12,.34),gr_*.62*step(up_,.5));' : ''} c=mix(c,l_*vec3(2.1,1.80,1.25),uSnow); /* reeds stand in the snow as straw */ diffuseColor.rgb=c*(1.-.2*uWet); gR=1.; gE=diffuseColor.rgb*lampL(vW,.4);`
        },
        'flora'
      )
      const m = (this.m = new THREE.Mesh(G, mat))
      m.frustumCulled = false
      m.receiveShadow = true
      m.castShadow = false
      m.matrixAutoUpdate = false
      m.name = 'flora'
      const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }),
        o = this.r.getRenderTarget()
      let q
      try {
        this.r.setRenderTarget(rt)
        q = this.r.compileAsync(m, cam, this.scene)
      } finally {
        this.r.setRenderTarget(o)
      }
      await Promise.race([q, new Promise((f) => setTimeout(f, 6000))])
      rt.dispose()
      m.visible = false
      this.scene.add(m)
      this.state = 'ready'
    } catch (e) {
      this.state = 'none'
      console.warn('flora:', e.message)
    }
  }
  wild(x, z) {
    const m = this.W.meta,
      a = (x - m.x0) / 4 - 0.5,
      b = (z - m.z0) / 4 - 0.5,
      i = Math.floor(a),
      j = Math.floor(b),
      w = this.w,
      L = this.ww
    if (i < 0 || j < 0 || i + 1 >= L || j + 1 >= this.wh) {
      const f = this.soil(x, z)
      return f > 0.2 && f < 0.45 ? 0.8 : f > 0.45 && f < 0.8 ? 0.6 : 0
    }
    const f = a - i,
      g = b - j,
      k = j * L + i
    return ((w[k] * (1 - f) + w[k + 1] * f) * (1 - g) + (w[k + L] * (1 - f) + w[k + L + 1] * f) * g) / 255
  }
  // the ground outside the centre: 1 wood, .6 bog, .3 meadow, 0 the rest (outer/trees.js)
  soil(x, z) {
    const O = this.W.outer,
      t = O?.tiles.size ? O.at(x, z) : null
    if (
      !t?.fl ||
      t.gr[
        Math.max(0, Math.min(263, Math.floor(z - t.z0 + 4))) * 264 +
          Math.max(0, Math.min(263, Math.floor(x - t.x0 + 4)))
      ] < 150
    )
      return 0
    return (
      t.fl[
        Math.max(0, Math.min(159, Math.floor((z - t.z0) / 2 + 16))) * 160 +
          Math.max(0, Math.min(159, Math.floor((x - t.x0) / 2 + 16)))
      ] / 255
    )
  }
  // under the trees: carpets of blueberry and lingonberry, ferns where it is damp, hair-grass in the light, moss with twigs, seedlings
  under(J, x, z, q, r, s, d, t) {
    if (q > (d < 13 ? 0.93 : d < 24 ? 0.38 : 0.13)) return
    for (const s of this.kerbs.g.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)) || []) {
      if (s.length < 3) continue
      const dx = s[2] - s[0],
        dz = s[3] - s[1],
        l = dx * dx + dz * dz || 1,
        e = Math.min(1, Math.max(0, ((x - s[0]) * dx + (z - s[1]) * dz) / l))
      if (Math.hypot(x - s[0] - dx * e, z - s[1] - dz * e) < 1.15) return
    } // paths stay bare
    const a = ns(x * 0.07 + 3, z * 0.07),
      b = ns(x * 0.05 + 60, z * 0.05 + 21),
      c = ns(x * 0.31, z * 0.31 + 8),
      v = r < 0.34 ? 0 : r < 0.67 ? 1 : 2,
      h = 0.8 + 0.5 * r
    let k, H
    if (s < 0.8) {
      k = t < 0.55 ? 18 : t < 0.8 ? 11 + v : 21
      H = k === 18 ? 0.6 : k === 21 ? 0.45 : 0.6
    } // bog (H is the whole picture: most of these plants fill a third to a half of it)
    else if (b > 0.6 && c > 0.4 && t < 0.6) {
      k = r < 0.5 ? 16 : 17
      H = 0.62
    } else if (a > 0.44) {
      if (c < 0.26 && t < 0.7) return
      k = 11 + v
      H = 0.58
    } else if (a < 0.26 && t < 0.75) {
      k = 18
      H = 0.48
    } else if (c > 0.52) {
      k = r < 0.5 ? 14 : 15
      H = 0.42
    } else if (t < 0.34) {
      k = r < 0.5 ? 19 : 20
      H = 0.36
    } else if (t < 0.6) {
      k = 21
      H = 0.42
    } else if (t < 0.7) {
      k = 22
      H = 0.42
    } else {
      k = 11 + v
      H = 0.5
    }
    if (t > 0.985) {
      k = r < 0.5 ? 23 : 24
      H = 0.55
    } else if (t > 0.965 && b > 0.5) {
      k = 25
      H = 0.75
    }
    this.put(J, x, z, H * h, k, r, FAR)
  }
  lawn(x, z) {
    const m = this.W.meta,
      i = Math.floor((x - m.x0) / S),
      j = Math.floor((z - m.z0) / S),
      g = this.kerbs.c.get(sq(i, j))?.g
    if (!g) return -1
    const a = x - m.x0 - i * S + M - 0.5,
      b = z - m.z0 - j * S + M - 0.5,
      u = Math.floor(a),
      v = Math.floor(b),
      f = a - u,
      h = b - v,
      k = v * N + u
    return ((g[k] * (1 - f) + g[k + 1] * f) * (1 - h) + (g[k + N] * (1 - f) + g[k + N + 1] * f) * h) / 255
  }
  // crowns over a place (4 m squares, made once from the measured trees): no meadow flowers in deep shade
  shade(x, z) {
    if (!this.sh) {
      const T = window.G?.trees3d,
        m = this.W.meta
      if (T?.state !== 'ready') return 0
      const w = (this.sw = Math.ceil((m.nx * m.cell) / 4) + 2),
        h = Math.ceil((m.nz * m.cell) / 4) + 2,
        g = (this.sh = new Uint8Array(w * h)),
        A = T.A
      for (let i = 0; i < T.n; i++) {
        const H = T.H[i]
        if (H < 7) continue
        const X = (A[i * 8] - m.x0) / 4,
          Z = (A[i * 8 + 2] - m.z0) / 4,
          r = Math.min(1.4, H * 0.075)
        for (let b = Math.floor(Z - r); b <= Z + r; b++)
          for (let a = Math.floor(X - r); a <= X + r; a++)
            if (a >= 0 && b >= 0 && a < w && b < h && Math.hypot(a + 0.5 - X, b + 0.5 - Z) < r + 0.3) g[b * w + a]++
      }
    }
    const m = this.W.meta
    if (this.W.core?.(x, z) === false) {
      const t = this.W.outer?.at(x, z)
      return t?.sh ? t.sh[Math.floor((z - t.z0) / 4) * 64 + Math.floor((x - t.x0) / 4)] : 0
    }
    return this.sh[Math.floor((z - m.z0) / 4) * this.sw + Math.floor((x - m.x0) / 4)] || 0
  }
  put(J, x, z, h, k, r, reach) {
    if (k > 1 && k < 9 && window.G?.S?.frost) k = 10 // no flowers in October
    if (J.n >= J.cap) return
    const W = this.W.base || this.W
    let y = W.height(x, z)
    const g = W.ground(x, z)
    if (g > y + 1.2 || this.W.bare?.(x, z)) return
    y = Math.max(y, g)
    if (W.house?.(x, z)) return
    this.b.set(
      [x, y, z, h, k, r * 6.283, rnd(z * 3.1, x), reach === FAR ? FAR * (0.55 + 0.45 * rnd(x * 1.3, z)) : reach],
      J.n++ * 8
    )
  }
  // the round tubs of the squares: geraniums over round leaves, daisies and lupines in the middle, green between them
  tubs(J, p) {
    for (const [x, z] of SPOT.tub) {
      if (Math.hypot(x - p.x, z - p.z) > FAR) continue
      const y = this.W.ground(x, z) + 0.47,
        s = rnd(x, z),
        n = 76
      for (let i = 0; i < n && J.n < J.cap; i++) {
        const a = i * 2.39996 + s * 6,
          r = 0.655 * Math.sqrt((i + 0.4) / n),
          q = rnd(i * 1.7 + x, z),
          k = r < 0.24 ? (q < 0.5 ? 6 : q < 0.8 ? 4 : 10) : q < 0.16 ? 10 : 7,
          h = k === 7 ? 0.25 + 0.05 * q : k === 10 ? 0.24 : 0.36
        this.b.set(
          [
            x + Math.cos(a) * r,
            y + 0.05 - 0.04 * r,
            z + Math.sin(a) * r,
            h * (1.05 - 0.25 * r),
            k,
            q * 6.283,
            rnd(i, x) * 0.98 +
              (k === 7
                ? (s + r * 0.7 + Math.floor(a / 2.1) * 0.37) % 1 < 0.4
                  ? 1.01
                  : (s * 3 + r + i * 0.11) % 1 < 0.6
                    ? 2.01
                    : 3.01
                : 0),
            FAR * 1.1
          ],
          J.n++ * 8
        )
      }
    }
  }
  // the mower leaves a ring of grass round the foot of a tree
  feet(J, p) {
    const T = window.G?.trees3d
    if (T?.state !== 'ready') return
    const A = T.A,
      R = NEAR + 9
    for (const c of T.cells) {
      if (c.x0 > p.x + R || c.x1 < p.x - R || c.z0 > p.z + R || c.z1 < p.z - R) continue
      for (let i = c.a; i < c.b; i++) {
        const x = A[i * 8],
          z = A[i * 8 + 2],
          H = T.H[i]
        if (H < 5 || Math.hypot(x - p.x, z - p.z) > R || this.lawn(x, z) < 0.5) continue
        const t = 0.07 + H * 0.0125,
          n = 9 + Math.floor(H * 0.35)
        for (let k = 0; k < n; k++) {
          const q = rnd(x + k, z),
            a = (k + 0.7 * q) * (6.283 / n),
            d = t * (0.95 + 0.55 * rnd(z, x + k * 1.3))
          this.put(J, x + Math.cos(a) * d, z + Math.sin(a) * d, 0.12 + 0.18 * q * q, q > 0.93 ? 9 : 10, rnd(k, x), R)
        }
      }
    }
  }
  // trees in a pavement or yard stand in an opening filled with soil (marks.js, kind 17)
  pits(p) {
    const T = window.G?.trees3d,
      W = this.W,
      M = W.marks,
      m = W.meta
    if (T?.state !== 'ready' || !M) return
    let q = 0
    for (const o of this.kerbs.c.values()) if (o.done) q++
    if (this.pp && Math.hypot(p.x - this.pp.x, p.z - this.pp.z) < 18 && this.pk === q) return
    ;(this.pp ||= p.clone()).copy(p)
    this.pk = q
    const A = T.A,
      R = 60,
      o = []
    for (const c of T.cells) {
      if (c.x0 > p.x + R || c.x1 < p.x - R || c.z0 > p.z + R || c.z1 < p.z - R) continue
      for (let i = c.a; i < c.b; i++) {
        const x = A[i * 8],
          z = A[i * 8 + 2]
        if (
          T.H[i] < 3.5 ||
          T.V[i] >= (T.low ||= T.variants.findIndex((v) => /shrub|hedge/.test(v))) ||
          Math.abs(x - p.x) > R ||
          Math.abs(z - p.z) > R ||
          !this.kerbs.c.get(sq(Math.floor((x - m.x0) / S), Math.floor((z - m.z0) / S)))?.done ||
          this.lawn(x, z) > 0.3
        )
          continue
        const s = 1.15 + 0.012 * T.H[i]
        o.push(x, z, 0, 17, s, s, NaN, 0, 0, 0)
      }
    }
    M.put('pits', new Float32Array(o))
  }
  // reeds and long grass at the edge of the pond in Sorsapuisto
  bank(x, z) {
    if (x < 1030 || x > 1290 || z < 20 || z > 330) return 0
    const W = this.W.base || this.W,
      wet = (a, b) => W.water(a, b) > W.height(a, b) + 0.02
    if (wet(x, z)) return 0
    for (const [a, b] of [
      [1.1, 0],
      [-1.1, 0],
      [0, 1.1],
      [0, -1.1]
    ])
      if (wet(x + a, z + b)) return ns(x * 0.16 + 5, z * 0.16) > 0.36 ? 1 : 0.35
    return 0
  }
  update(p, cam, idle) {
    if (QUAL.low) return
    if (!(this.pt = ((this.pt | 0) + 1) % 40)) this.pits(p)
    if (this.state === 'waiting') {
      if (idle) this.load(cam)
      return
    }
    if (this.state !== 'ready') return
    const on = U.uSnow.value < 0.5 && p.y - this.W.height(p.x, p.z) < 30
    this.m.visible = on && this.m.geometry.instanceCount > 0
    if (!on) return
    const kn = this.kerbs.c.size
    let J = this.job
    if (!J) {
      if (Math.hypot(p.x - this.p.x, p.z - this.p.z) < 2.5 && kn === this.kn) return
      this.p.copy(p)
      this.kn = kn
      this.b ||= new Float32Array(CAP * 8)
      J = this.job = { n: 0, v: 0, near: true, out: !!this.W.outer?.tiles.size && this.W.core?.(p.x, p.z) === false }
      J.cap = J.out ? CAP : CORE
      this.tubs(J, p)
      this.feet(J, p)
    }
    p = this.p
    const g = J.near ? GN : GF,
      R = J.near ? NEAR : FAR,
      u0 = Math.floor((p.x - R) / g),
      v0 = Math.floor((p.z - R) / g),
      k = Math.ceil((2 * R) / g)
    for (let e = Math.min(k, J.v + 6); J.v <= e; J.v++)
      for (let u = u0; u <= u0 + k; u++) {
        const v = v0 + J.v,
          q = rnd(u * 1.7, v * 2.3),
          r = rnd(v * 1.3 + 7, u * 3.1),
          x = (u + rnd(u, v)) * g,
          z = (v + rnd(v, u + 5)) * g,
          d = Math.hypot(x - p.x, z - p.z)
        if (d > R) continue
        if (J.near) {
          // in the lawn
          const l = this.lawn(x, z)
          if (l < 0.54 || (J.out && this.W.outer.nature?.rough(x, z))) continue
          if (l < 0.68) {
            if (q < 0.5) this.put(J, x, z, 0.07 + 0.09 * r, q < 0.05 ? 9 : 10, r, NEAR)
            continue
          } // its ragged edge
          if (ns(x * 0.42, z * 0.42) > 0.66 && ns(x * 0.05 + 9, z * 0.05) > 0.52 && q < 0.62)
            this.put(J, x, z, 0.04 + 0.025 * r, 7, r, NEAR)
          else if (ns(x * 0.12 + 70, z * 0.12) > 0.58 && ns(x * 0.8, z * 0.8 + 30) > 0.52 && q < 0.2)
            this.put(J, x, z, 0.045 + 0.065 * r * r, 8, r, NEAR)
          else if (q > 0.985) this.put(J, x, z, 0.1 + 0.08 * r, 9, r, NEAR)
          else if (q > 0.94) this.put(J, x, z, 0.06 + 0.05 * r, 10, r, NEAR)
          continue
        }
        if (J.out) {
          const s = this.soil(x, z)
          if (this.W.outer.nature?.grows(this, J, x, z, q, r, d, rnd(u + 11, v * 5.3), s)) continue
          if (s > 0.55) {
            this.under(J, x, z, q, r, s, d, rnd(u + 11, v * 5.3))
            continue
          }
        }
        const bk = this.bank(x, z),
          w = Math.max(bk, this.wild(x, z))
        if (w < 0.2 || q > w * (d < 20 ? 0.95 : 0.6)) continue
        {
          const l = this.lawn(x, z)
          if (!bk && l >= 0 && l < 0.45) continue
        }
        const a = ns(x * 0.075, z * 0.075),
          b = ns(x * 0.055 + 40, z * 0.055 + 9),
          t = rnd(u + 11, v * 5.3),
          dk = this.shade(x, z)
        if (dk && (dk > 1 || t < 0.8)) {
          if (t > 0.45) this.put(J, x, z, 0.16 + 0.22 * r, 10, r, FAR)
          continue
        }
        if (a > 0.66 && t < 0.34) this.put(J, x, z, 0.95 + 0.4 * r, 2, r, FAR)
        else if (b > 0.64 && t < 0.2) this.put(J, x, z, 0.8 + 0.35 * r, 3, r, FAR)
        else if (b < 0.18 && t < 0.2) this.put(J, x, z, 0.65 + 0.25 * r, 6, r, FAR)
        else if (a < 0.28 && t < 0.26) this.put(J, x, z, 0.5 + 0.2 * r, 4, r, FAR)
        else if (t > 0.93) this.put(J, x, z, 0.7 + 0.3 * r, 5, r, FAR)
        else this.put(J, x, z, t > 0.72 ? 0.62 + 0.3 * r : 0.26 + 0.34 * r, t > 0.72 ? (r < 0.5 ? 0 : 1) : 10, r, FAR)
      }
    if (J.v <= k) return
    if (J.near) {
      J.near = false
      J.v = 0
      return
    }
    this.job = null
    this.ib.array.set(this.b.subarray(0, J.n * 8))
    this.ib.clearUpdateRanges()
    this.ib.addUpdateRange(0, J.n * 8)
    this.ib.needsUpdate = true
    this.m.geometry.instanceCount = J.n
    this.m.visible = J.n > 0
    this.n = J.n
  }
}
