import { packedModels } from './packed.js'
import { parkedMotorcycle } from './motorcycle.js'
import { opened } from './later.js'
import * as THREE from 'three'
import { repack, lazyPictures } from './texgpu.js'
import { small } from './lo.js'
import { warm } from './warm.js'
import { Lane, pause, GQ } from './gpuq.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { U, SUN, lampGLSL } from './shared.js'
import { QUAL, DISTANCE } from './quality.js'
import { amend, build, cables, cut, bus, poster } from './places.js'
import { patina } from './patina.js'
import { shipPaint } from './shippaint.js'
import { TOWN, TSPOT, settle } from './town.js'
import { yard, furnish } from './yards.js'
import { oneShadow } from './shadowjoin.js'
// Street furniture from scanned and built models, placed by tools/build_trees.py (props.json): lamps, tram masts and wires, stops, signals,
// signs, benches, bins, bicycles, terraces, market stalls, boats. It loads after the game is playable, one model after the other.
// The simple lamps, benches, stops and signals of models.js give way only when their replacement is complete.
const B = import.meta.env.BASE_URL,
  MOD = B + 'photo/models/',
  LOW = QUAL.low,
  KF = LOW ? 0.55 : 1,
  SH2 = (LOW ? 75 : 130) ** 2,
  G1 = [],
  G2 = []
const get = async (u) => {
  const r = await fetch(u)
  if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(u)
  return r.json()
}
const COL = [
    [1, 1, 1],
    [0.5, 0.58, 0.75],
    [0.8, 0.42, 0.38],
    [0.48, 0.6, 0.5],
    [0.95, 0.88, 0.7],
    [0.42, 0.42, 0.45],
    [1, 1, 1],
    [0.6, 0.75, 0.85],
    [0.1, 0.3, 0.85]
  ],
  WHITE = [2, 2, 2]
// file, node, levels [name, from metres], gone at, options. All 'props/*.glb' use nodes LOD0..2, the kit uses <name>_LOD0/1.
const L3 = [
    ['LOD0', 0],
    ['LOD1', 15],
    ['LOD2', 45]
  ],
  L2 = [
    ['LOD0', 0],
    ['LOD1', 15]
  ],
  LB = [
    ['LOD0', 0],
    ['LOD1', 7],
    ['LOD2', 30]
  ],
  kit = (n, far, o = {}) => ({
    f: 'street_kit',
    lv: [
      [n + '_LOD0', 0],
      [n + '_LOD1', 30]
    ],
    far,
    ...o
  }),
  prop = (n, lv, far, o = {}) => ({ f: n, lv, far, px: 512, ...o })
const T = {
  mast: kit('mast_lattice', 900, { sh: 1 }),
  cpole: kit('catenary_pole', 700, { sh: 1 }),
  lamp_street: kit('lamp_street', 800, { sh: 1, farGeo: ['lamp8', 95] }),
  lamp_park: kit('lamp_park', 420, { sh: 1, farGeo: ['lamp4', 80] }),
  shelter: kit('shelter', 460, { sh: 1 }),
  signal0: kit('traffic_light', 320, { sh: 1, lens: 0 }),
  signal1: kit('traffic_light', 320, { sh: 1, lens: 1 }),
  stall_o: kit('stall_orange', 420, { sh: 1, when: 1 }),
  stall_s: kit('stall_striped', 420, { sh: 1, when: 1 }),
  parasol_b: kit('parasol_beige', 260, { sh: 1, warm: 1 }),
  parasol_c: kit('parasol_charcoal', 260, { sh: 1, warm: 1 }),
  bollard: kit('bollard', 90),
  bench0: prop('bench_modern', L3, 170, { px: 1024 }),
  bench1: prop('bench_classic', L3, 170, { px: 1024 }),
  bench2: prop('bench_park', L3, 150),
  bin0: prop('bin_steel', L2, 88),
  bin1: prop('bin_concrete', L2, 88),
  lamp_heritage: prop('lamp_heritage', L3, 330, { sh: 1, glow: 1 }),
  bike0: prop('bike_city', LB, 120, { px: 1024 }),
  bike1: prop('bike_basket', LB, 120, { px: 1024 }),
  bike2: prop('bike_old', LB, 120),
  scooter: prop('escooter', LB, 110, { warm: 1 }),
  planter1: prop('planter_hex', L3, 150),
  planter2: prop('planter_box', L2, 68),
  planter3: prop('planter_box_b', L2, 68),
  planter_low: prop('planter_low', L2, 110),
  terrace: prop('terrace_set', L3, 130, { warm: 1 }),
  crate: prop('crate_market', L2, 68, { when: 1 }),
  bus: prop(
    '../vehicles/bus',
    [
      ['LOD0', 0],
      ['LOD1', 26],
      ['LOD2', 80]
    ],
    700,
    { px: 1024, lpx: 512, sh: 1 }
  ),
  boat0: prop('boat_row_white', L3, 420, { warm: 1 }),
  boat1: prop('boat_row_wood', L3, 420, { warm: 1 }),
  boat2: prop('boat_cabin', L3, 600, { warm: 1 })
}
// models.js groups in the order of main.js, and what replaces them
const OLD = [
  ['lamp_street', 'lamp_park', 'lamp_heritage', 'lamp_globe'],
  ['bench0', 'bench1', 'bench2'],
  ['shelter'],
  ['signal0', 'signal1']
]
const IGN = 'float ign_(vec2 p){ return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715)))); }'
// stock material plus snow, rain, lamp light from the baked map, and the dither between levels. o: paint, glow (lantern panes), aE (own light per vertex)
const one1 = (r, g, b) => {
    const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1)
    t.needsUpdate = true
    return t
  },
  WHT = one1(255, 255, 255),
  FLAT = one1(128, 128, 255)
// Only fixed street furniture. The base is the instance origin in metres,
// and the same location seeds every level of detail. Share the snow sample.
const furniture = /^(mast|cpole|pole|lamp_\w+|shelter|signal[01]|bollard|bench[012]|bin[01]|rack|terrace)$/
const scuff = `
 if(uKd.z>.5){
   float height_=vW3.y-vFd.w;
   float wear_=age(vFd.z);
   float splash_=(1.-smoothstep(.025,.19+.26*noise_.a,height_))*(.44+.80*noise_.b);
   float film_=splash_*wear_*(1.-.55*uWet);
   float sun_=wear_*smoothstep(.38,.93,n3_.y)*(.22+.78*noise_.a);
   diffuseColor.rgb=roadDust(diffuseColor.rgb*(1.-.10*film_),.16*film_);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.30,.27),.06*sun_);
   roughnessFactor=mix(roughnessFactor,.8,.32*film_+.09*sun_);
   metalnessFactor*=1.-.15*film_;
 }`
export function dress(m, lv, o = {}) {
  // one shader for all scanned pieces: missing pictures are one white (or flat) dot, lantern panes and leaves are numbers and not shaders of their own (plaindepth.js says why)
  const kd = !o.aE && !o.pane && !o.pad
  if (!LOW && kd && m.map) {
    m.normalMap ||= FLAT
    m.roughnessMap ||= WHT
    m.metalnessMap ||= WHT
    m.emissiveMap ||= WHT
  }
  m.customProgramCacheKey = () =>
    'prop3d' +
    (kd ? 'k' : '') +
    (o.glow && !kd ? 'g' : '') +
    (o.aE ? 'e' : '') +
    (o.tint ? 't' : '') +
    (o.pane ? 'p' : '') +
    (o.leaf && !kd ? 'l' : '') +
    (o.pad ? 'd' : '')
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uSnow: U.uSnow,
      uWet: U.uWet,
      uNight: U.uNight,
      tW: U.tW,
      tLamp: U.tLamp,
      uW: U.uW,
      uMk: U.uMk,
      uCam: U.uDetail,
      uLv: { value: lv },
      uTime: U.uTime,
      uKd: { value: new THREE.Vector3(o.glow ? 1 : 0, o.leaf ? 1 : 0, o.wear ? 1 : 0) }
    })
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform vec3 uCam; uniform vec4 uLv; uniform float uTime; varying vec3 vW3,vN3; varying float vLy,vPt; flat varying vec4 vFd; ${o.aE ? 'attribute float aE; varying float vE;' : ''}`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>${o.aE ? '\nif(aE<0.){ vec3 o_=instanceMatrix[3].xyz; float t_=uTime*1.7+o_.x*.7+o_.z*.9, g_=.65+.35*sin(uTime*.43+o_.x*.1); transformed.z-=aE*g_*(sin(t_+position.x*2.1+position.y*.8)+.45*sin(t_*2.3+position.x*4.7)); transformed.y+=aE*g_*.12*sin(t_*1.6+position.x*3.); }' : ''}`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\n{ mat4 I_=modelMatrix*instanceMatrix; vec4 w_=I_*vec4(transformed,1.); vW3=w_.xyz; vN3=normalize(mat3(I_)*objectNormal); vLy=position.y; vPt=${o.tint ? 'step(1.5,instanceColor.r)' : '0.'}; float d_=distance(uCam,I_[3].xyz); vFd.zw=vec2(fract(dot(I_[3].xz,vec2(.371,.293))),I_[3].y); vFd.xy=vec2(clamp((d_-uLv.x)/uLv.z+.5,0.,1.),clamp((d_-uLv.y)/uLv.w+.5,0.,1.)); if(uLv.x<=0.) vFd.x=1.; if(vFd.x<=0.||vFd.y>=1.) gl_Position=vec4(0.,0.,2.,1.); ${o.aE ? 'vE=max(aE,0.);' : ''} }`
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform sampler2D tW,tLamp; uniform float uSnow,uWet,uNight; uniform vec4 uW; uniform vec3 uKd; varying vec3 vW3,vN3; varying float vLy,vPt; flat varying vec4 vFd; ${o.aE ? 'varying float vE;' : ''} ${IGN}
 ${patina}
 ${lampGLSL()}`
      )
      .replace(
        '#include <map_fragment>',
        '{ float n_=ign_(gl_FragCoord.xy); if(n_>=vFd.x||n_<vFd.y) discard; }\n#include <map_fragment>'
      )
      .replace(
        '#include <lights_physical_fragment>',
        `${o.tint ? 'if(vPt>.5) diffuseColor.rgb=vec3(.60,.61,.59)*clamp(vColor.g*.5,0.,1.);' : ''} ${kd || o.leaf ? 'diffuseColor.rgb*=1.+uKd.y*vec3(1.5,1.9,.9)*smoothstep(.0,.03,diffuseColor.g-max(diffuseColor.b,diffuseColor.r*.92));' : ''}
 { vec3 n3_=normalize(vN3); vec4 noise_=texture2D(tW,vW3.xz*.31);
 ${scuff}
 float sn_=uSnow*smoothstep(.45,.8,n3_.y+(noise_.b-.5)*.5)*.95${o.aE ? '*step(vE,.25)' : ''}; diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.25*uWet*(1.-uSnow)),vec3(.80,.84,.90),sn_); roughnessFactor=mix(mix(roughnessFactor,min(roughnessFactor,.35),uWet*.6*max(n3_.y,0.)),.85,sn_); metalnessFactor*=1.-sn_; totalEmissiveRadiance+=diffuseColor.rgb*(1.-metalnessFactor)*lampL(vW3+n3_,1.5); ${kd || o.glow ? 'totalEmissiveRadiance+=uKd.x*vec3(1.,.74,.44)*uNight*4.*smoothstep(.70,.74,vLy)*(1.-smoothstep(.90,.93,vLy))*(1.-metalnessFactor);' : ''} ${o.aE ? 'totalEmissiveRadiance+=diffuseColor.rgb*vE*uNight*4.5;' : ''} }
#include <lights_physical_fragment>`
      )
    if (o.pane)
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <opaque_fragment>',
          'gl_FragColor=vec4(totalDiffuse*opacity+totalSpecular+totalEmissiveRadiance*opacity,opacity);'
        )
        .replace('#include <fog_fragment>', '')
    if (o.pad)
      s.fragmentShader = s.fragmentShader
        .replace('#include <opaque_fragment>', 'gl_FragColor=vec4(vColor.rgb*vE*uNight,1.);')
        .replace('#include <fog_fragment>', '')
  }
  if (o.pad) m.blending = THREE.AdditiveBlending
  if (o.pane)
    Object.assign(m, {
      forceSinglePass: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor
    })
  return m
}
// ---------------------------------------------------------------- plain shapes: far lamps, tram poles with one arm, globe lamps of Keskustori, bicycle racks (the kit's is a closed steel sheet)
const col = (g, c, e = 0) => {
  g = g.index ? g.toNonIndexed() : g
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set(c, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n).fill(e), 1))
  g.deleteAttribute('uv')
  return g
}
const cyl = (r0, r1, h, n, x, y, z, c, e) =>
    col(new THREE.CylinderGeometry(r1, r0, h, n, 1).translate(x, y + h / 2, z), c, e),
  box = (w, h, d, x, y, z, c, e) => col(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, e),
  ball = (r, x, y, z, c, e) => col(new THREE.SphereGeometry(r, LOW ? 8 : 12, LOW ? 6 : 9).translate(x, y, z), c, e)
const GREY = [0.36, 0.37, 0.38],
  DARK = [0.045, 0.05, 0.052],
  GLOW = [1, 0.88, 0.67],
  MILK = [0.86, 0.84, 0.78]
const SHAPE = {
  lamp8: () => [
    cyl(0.085, 0.05, 8.1, 5, 0, 0, 0, GREY),
    box(0.07, 0.07, 1.1, 0, 8.18, 0.55, GREY),
    box(0.26, 0.08, 0.62, 0, 8.24, 1.35, DARK),
    box(0.2, 0.03, 0.5, 0, 8.19, 1.35, GLOW, 1)
  ],
  lamp4: () => [
    cyl(0.06, 0.045, 4.1, 5, 0, 0, 0, DARK),
    cyl(0.12, 0.2, 0.32, 6, 0, 4.1, 0, GLOW, 0.8),
    cyl(0.3, 0.28, 0.05, 6, 0, 4.42, 0, DARK)
  ],
  pole: () => [
    cyl(0.15, 0.1, 7.3, 10, 0, -0.1, 0, DARK),
    cyl(0.24, 0.24, 0.12, 10, 0, -0.02, 0, DARK),
    ball(0.12, 0, 7.22, 0, DARK)
  ],
  arm: () => [
    box(0.07, 0.07, 1, 0, 6.32, 0.5, DARK),
    col(
      new THREE.BoxGeometry(0.03, 0.03, 1)
        .translate(0, 0, 0.5)
        .applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, -0.75, 7.08, 0, 0, 1, 0, 0, 0, 0, 1)),
      DARK
    )
  ],
  rack: () => [
    box(2.56, 0.04, 0.05, 0, 0.03, -0.04, GREY),
    box(2.56, 0.04, 0.05, 0, 0.03, 0.36, GREY),
    ...[0, 1, 2, 3, 4, 5].flatMap((i) => {
      const x = -1.05 + i * 0.42,
        h = i & 1 ? 0.5 : 0.72
      return [
        cyl(0.013, 0.013, h, 5, x, 0.04, -0.04, GREY),
        cyl(0.013, 0.013, h, 5, x, 0.04, 0.36, GREY),
        box(0.026, 0.026, 0.42, x, h + 0.04, 0.16, GREY)
      ]
    })
  ],
  globe: () => [
    cyl(0.2, 0.17, 0.9, 12, 0, 0, 0, [0.05, 0.075, 0.062]),
    cyl(0.09, 0.065, 4.3, 10, 0, 0.8, 0, [0.05, 0.075, 0.062]),
    ...[0, 1, 2, 3].flatMap((k) => {
      const a = (k * Math.PI) / 2,
        x = Math.cos(a) * 0.55,
        z = Math.sin(a) * 0.55
      return [
        col(new THREE.BoxGeometry(0.55, 0.05, 0.05).translate(0.275, 4.55, 0).rotateY(-a), [0.05, 0.075, 0.062]),
        cyl(0.04, 0.04, 0.12, 6, x, 4.55, z, [0.05, 0.075, 0.062]),
        ball(0.19, x, 4.84, z, MILK, 0.8)
      ]
    }),
    ball(0.21, 0, 5.28, 0, MILK, 0.8)
  ]
}
// the awnings of the market stalls hang at 1.65 m, across the face of everybody who walks by: posts and cloth above the table grow by 40 cm
const raise = (o) => {
  const a = o.geometry.attributes.position,
    n = a.count,
    P = new Float32Array(n * 3),
    v = new THREE.Vector3(),
    I = o.matrixWorld.clone().invert()
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld)
    if (v.y > 1.4) v.y += 0.4
    v.applyMatrix4(I).toArray(P, i * 3)
  }
  o.geometry.setAttribute('position', new THREE.BufferAttribute(P, 3))
  o.geometry.boundingSphere = o.geometry.boundingBox = null
}
export class Props3D {
  constructor(renderer, scene, W, old, sg) {
    Object.assign(this, {
      r: renderer,
      scene,
      W,
      sg,
      state: 'waiting',
      jobs: new Lane(5),
      err: [],
      pools: {},
      last: new THREE.Vector3(1e9, 0, 0),
      lens: [],
      tex: 0
    })
    const g = [...new Set(old.map((o) => o.geometry))]
    this.old = g.slice(0, 4).map((q) => old.filter((o) => o.geometry === q))
  }
  get idle() {
    return this.state === 'none' || (this.state === 'ready' && !this.jobs.length)
  }
  stats() {
    return {
      state: this.state,
      drawn: this.drawn,
      tris: this.tris,
      types: Object.keys(this.pools).length,
      err: this.err.slice(0, 5)
    }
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
  async start(pos) {
    if (this.state !== 'waiting') return
    this.state = 'loading'
    try {
      const D = await get(B + 'photo/trees/props.json')
      this.W.tramway?.dress(D)
      this.group = new THREE.Group()
      this.group.name = 'props3d'
      this.scene.add(this.group)
      amend(D)
      settle(D, this.W)
      await furnish(D, this.W)
      await this.lists(D)
      await this.shapes()
      await this.wires(D.wire)
      await this.places()
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/libs/meshopt_decoder.module.js')
      ])
      await MeshoptDecoder.ready
      const L = lazyPictures(packedModels(new GLTFLoader()))
      L.setMeshoptDecoder(MeshoptDecoder)
      const files = {}
      for (const k in T) if (this.items[k]?.length) (files[T[k].f] ||= []).push(k)
      const q = [
        'street_kit',
        ...['stall_o', 'stall_s', 'crate']
          .map((k) => T[k].f)
          .filter((f) => files[f]) /* the start waits for the market */,
        'bench_modern',
        'bench_classic',
        'bench_park',
        'signs',
        ...Object.keys(files)
      ].filter((f, i, a) => a.indexOf(f) === i)
      const first = q.indexOf('signs') + 1 // these are at the start point; bicycles, boats and the like follow
      let i = 0
      const run = async () => {
        while (i < q.length) {
          const n = i++, // taken before the wait: several of these run side by side
            f = q[n]
          if (n >= first) await opened
          try {
            await this.model(L, f, files[f] || [])
          } catch (e) {
            this.err.push(f + ': ' + e.message)
          }
          this.retire()
        }
      }
      // The parking places are in the collision grid from lists(). Build
      // their single instanced mesh only once the player can enter the city.
      const bikes = async () => {
        await opened
        this.geo.motorcycle = parkedMotorcycle()
        await this.show('motorcycle', this.pool('motorcycle', [this.one('motorcycle', 0, 85 * KF)]))
      }
      await Promise.all([bikes(), run(), run(), ...(GQ.on ? [] : [run(), run()])])
      this.state = 'ready'
    } catch (e) {
      this.state = 'none'
      this.err.push(e.message)
      console.warn('street furniture: the simple one stays,', e.message)
    }
  }
  retire() {
    OLD.forEach((n, k) => {
      if (this.old[k] && n.every((t) => this.pools[t] || !this.items[t]?.length)) {
        for (const o of this.old[k]) o.userData.d = -1e9
        this.old[k] = null
        if (k === 3 && this.sg) this.sg.visible = false
      }
    })
  }
  // ---- positions: a 3 x 4 matrix and a tint for each piece
  async lists(D) {
    const I = (this.items = {}),
      W = this.W
    let t0 = performance.now(),
      n = 0
    const add = (k, x, z, a, o = {}) => {
      const s = o.s || 1,
        c = Math.cos(a),
        q = Math.sin(a),
        l = o.lean || 0,
        cl = Math.cos(l),
        sl = Math.sin(l),
        y = (o.y ?? W.ground(x, z)) + (o.up || 0),
        sz = o.sz || s,
        sy = o.sy || s
      ;(I[k] ||= []).push([
        c * cl * s,
        sl * s,
        -q * cl * s,
        -c * sl * sy,
        cl * sy,
        q * sl * sy,
        q * sz,
        0,
        c * sz,
        x,
        y,
        z,
        ...(o.c || COL[0])
      ])
    }
    const each = async (k, f) => {
      for (const v of D[k] || []) {
        f(v)
        if (!(++n & 127) && performance.now() - t0 > 4) {
          await pause()
          t0 = performance.now()
        }
      }
    }
    for (const k of ['mast', 'cpole', 'lamp_street', 'lamp_park', 'lamp_heritage', 'lamp_globe', 'rack', 'bollard'])
      await each(k, ([x, z, a]) => add(k, x, z, a))
    await each('pole', ([x, z, a, l]) => {
      add('pole', x, z, a)
      if (l) add('arm', x, z, a, { sz: l })
    })
    for (const k of ['shelter', 'tshelter']) await each(k, ([x, z, a]) => add('shelter', x, z, a))
    await each('signal', ([x, z, a, ew]) => add('signal' + ew, x, z, a))
    await each('bench', ([x, z, a, k, w]) => add('bench' + k, x, z, a, { c: w ? WHITE : COL[0] }))
    await each('bin', ([x, z, a, k]) => add('bin' + k, x, z, a))
    await each('bike', ([x, z, a, k, c, l]) => add('bike' + k, x, z, a, { lean: l, c: COL[c] }))
    // Motorcycle stands beside the existing cycle parking, facing out.
    for (const [x, z, a] of [
      [-145.52, -51.22, 0],
      [-50.34, 281.86, 0],
      [163.5, -188.5, 0.79],
      [-380.59, 254.97, 0],
      [-516, -179.58, 0],
      [352.04, 178.01, 0],
      [-227.22, 570.89, 0],
      [-364.81, -474.46, 0],
      [180.36, 523.37, 0],
      [158.91, -507.58, 0.79],
      [-771.19, 94.96, 0],
      [525.15, -223.78, 1.18]
    ])
      add('motorcycle', x, z, a, { lean: -0.085 })
    await each('scooter', ([x, z, a]) => add('scooter', x, z, a, { lean: 0.1 }))
    await each('planter', ([x, z, a, k]) => add('planter' + k, x, z, a))
    await each('planter_low', ([x, z, a, s]) => add('planter_low', x, z, a, { s: s * 0.92, sy: 0.62, up: -0.1 }))
    await each('terrace', ([x, z, a, c]) => add('terrace', x, z, a, { c: [COL[0], COL[5], COL[4], COL[0]][c] }))
    await each('parasol', ([x, z, a, k]) => add(k ? 'parasol_c' : 'parasol_b', x, z, a))
    await each('stall', ([x, z, a, k]) => add(k ? 'stall_s' : 'stall_o', x, z, a))
    await each('crate', ([x, z, a, k]) => {
      for (let i = 0; i <= k; i++) add('crate', x, z, a + i * 0.2, { up: i * 0.25 })
    })
    await each('boat', ([x, z, a, k, c]) => {
      const w = W.water(x, z)
      if (w > -90)
        add('boat' + k, x, z, a, {
          y: w - (k === 2 ? 0.42 : 0.12),
          c: k === 1 ? COL[0] : [COL[0], COL[0], COL[7], COL[4]][c & 3]
        })
    })
    this.add = add
    if (!this.sub) I.bus = bus(W)
    if (this.W.outer && !this.sub)
      for (const c of [
        'A25',
        'B1',
        'B5',
        'B6',
        'C1',
        'C2',
        'C17',
        'C32_30',
        'C32_40',
        'C37',
        'C38',
        'D2',
        'D3_1',
        'D4',
        'D5',
        'D6',
        'E1',
        'E2',
        'E6',
        'E7',
        'E8',
        'E24',
        'E26'
      ])
        add('sign_' + c, 0, 0, 0, { y: -9000 })
    await each('sign', ([x, z, a, c]) => {
      add('pole_s', x, z, a)
      add('sign_' + c, x, z, a, { up: 2.45 })
    })
  }
  pool(k, levels, o = {}) {
    const it = this.items[k]
    if (!it?.length) return
    const n = it.length,
      M = new Float32Array(n * 12),
      C = new Float32Array(n * 3)
    it.forEach((v, i) => {
      M.set(v.slice(0, 12), i * 12)
      C.set(v.slice(12), i * 3)
    })
    const tint = !LOW || it.some((v) => v[12] !== 1)
    const p = { n, M, C, warm: o.warm, when: o.when, lv: levels.map((l) => ({ ...l, cap: n })), R: 0 }
    for (const l of levels)
      for (const { g } of l.parts) {
        if (!g.boundingSphere) g.computeBoundingSphere()
        const b = g.boundingSphere
        p.R = Math.max(
          p.R,
          (b.center.length() + b.radius) *
            l.mx.getMaxScaleOnAxis() *
            it.reduce((s, v) => Math.max(s, Math.hypot(v[0], v[1], v[2]), Math.hypot(v[6], v[7], v[8])), 1)
        )
      }
    if (!(p.R > 0)) p.R = 1e4
    for (const l of p.lv) {
      const im = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16),
        ic = tint ? new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3) : null
      im.setUsage(THREE.DynamicDrawUsage)
      ic?.setUsage(THREE.DynamicDrawUsage)
      l.im = im
      l.ic = ic
      l.nv = l.ns = l.nt = l.nn = 0
      // CPU candidates and shader fades must use the same LOD boundaries.
      // Rowing boats meet the fixed far-boat layer in roofs.js at 420 m.
      if (!k.startsWith('boat')) {
        l.a *= DISTANCE.props
        l.b *= DISTANCE.props
      }
      const lv = new THREE.Vector4(
        l.a,
        l.b,
        Math.max(1, Math.min(4, l.a * 0.08)),
        Math.max(1, l.last ? l.b * 0.14 : Math.min(4, l.b * 0.08))
      )
      l.lv = lv
      l.ms = l.parts.map(({ g, m, cloth }) => {
        const mat = dress(m.clone(), lv, {
          glow: o.glow,
          wear: furniture.test(k) && !m.transparent && !g.attributes.aE && !m.name.startsWith('tl_'),
          aE: !!g.attributes.aE,
          tint,
          pane: m.userData.pane,
          pad: m.userData.pad,
          leaf: k.startsWith('planter')
        })
        if (!LOW && k.startsWith('ship_')) shipPaint(mat, k)
        if (m.name === 'lamp') this.lamp.push(mat)
        if (m.name.startsWith('tl_')) this.lens.push([mat, m.name.slice(3), o.lens])
        const q = new THREE.InstancedMesh(g, mat, 1)
        q.instanceMatrix = im
        q.matrixAutoUpdate = false
        if (ic) q.instanceColor = ic
        q.count = 0
        q.visible = false
        q.frustumCulled = false
        q.receiveShadow = !mat.transparent
        q.castShadow = !mat.transparent && (l.a < 40 || !!o.sh) && !(l.a > 90)
        q.onBeforeShadow = () => {
          q.count = l.nn > l.nt ? l.nn : l.ns
        }
        q.onBeforeRender = () => {
          q.count = l.nn > l.nt ? l.nn : l.nv
        }
        /* nn: with the loose parts of wreckloose.js */ if (q.castShadow) l.cast = true
        if (mat.transparent) {
          q.userData.treatAsOpaque = true
          q.renderOrder = 3
          mat.depthWrite = false
        }
        return q
      })
      oneShadow(l)
    }
    return p
  }
  // A cycle borrowed from a stopped rider becomes a regular parked instance.
  addCycle(k, x, y, z, a, tint) {
    const i = this.items[k].length,
      pool = this.pools[k]
    this.add(k, x, z, a, { y, c: tint })
    const v = this.items[k][i]
    if (i * 12 >= pool.M.length) {
      const grow = (old, width) => {
        const data = new Float32Array((i + 32) * width)
        data.set(old)
        return data
      }
      pool.M = grow(pool.M, 12)
      pool.C = grow(pool.C, 3)
      // Only a fraction of the city is visible, but even a full pool must fit.
      for (const l of pool.lv) {
        l.cap = i + 32
        l.im = new THREE.InstancedBufferAttribute(new Float32Array(l.cap * 16), 16).setUsage(THREE.DynamicDrawUsage)
        if (l.ic)
          l.ic = new THREE.InstancedBufferAttribute(new Float32Array(l.cap * 3), 3).setUsage(THREE.DynamicDrawUsage)
        for (const mesh of l.ms) {
          mesh.instanceMatrix = l.im
          if (l.ic) mesh.instanceColor = l.ic
        }
      }
    }
    pool.M.set(v.slice(0, 12), i * 12)
    pool.C.set(tint, i * 3)
    pool.n++
    this.force = true
    return { P: this, k, i }
  }
  lamp = []
  parts(root) {
    const ps = []
    let mx = null,
      tris = 0
    root.updateWorldMatrix(true, true)
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
    root.traverse((q) => {
      if (!q.isMesh) return
      const m = new THREE.Matrix4().multiplyMatrices(inv, q.matrixWorld)
      if (!mx) mx = m
      ps.push({ g: q.geometry, m: q.material, same: m.equals(mx), mx: m })
      tris += (q.geometry.index?.count || q.geometry.attributes.position.count) / 3
    })
    return { ps, mx, tris }
  }
  // levels whose parts sit in different frames (a signal and its lenses) are split, each with its own instance matrices
  levels(names, scene, far, f = 1) {
    const out = []
    names.forEach(([n, a], i) => {
      if (LOW && i === 0 && names.length > 1) return
      const b = i + 1 < names.length ? names[i + 1][1] : far * KF,
        from = LOW && i === 1 ? 0 : a
      if (from >= b) return
      const node = scene.getObjectByName(n)
      if (!node) throw new Error('no ' + n)
      const roots = [node, scene.getObjectByName(n + '_lens')].filter(Boolean)
      for (const r of roots) {
        const { ps, tris } = this.parts(r),
          by = new Map()
        for (const p of ps) {
          const k = p.mx.elements.map((v) => v.toFixed(4)).join()
          by.has(k) ? by.get(k).push(p) : by.set(k, [p])
        }
        for (const g of by.values())
          out.push({ a: from, b, last: i === names.length - 1, parts: g, mx: g[0].mx, tris: tris / by.size })
      }
    })
    return out
  }
  async shapes() {
    const m = (this.plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 }))
    m.name = 'plain'
    this.geo = {}
    for (const k in SHAPE) {
      this.geo[k] = mergeGeometries(SHAPE[k]())
      await pause()
    }
    const one = (g, a, b, last = true) => ({
      a,
      b,
      last,
      parts: [{ g: this.geo[g], m }],
      mx: new THREE.Matrix4(),
      tris: this.geo[g].attributes.position.count / 3
    })
    this.one = one
    for (const [k, g, far] of [
      ['pole', 'pole', 600],
      ['arm', 'arm', 450],
      ['lamp_globe', 'globe', 400],
      ['rack', 'rack', 90]
    ]) {
      const p = this.pool(k, [one(g, 0, far * KF)], { sh: far > 100 })
      if (p) await this.show(k, p)
    }
  }
  // the squares and bridges of places.js, and what they replace in the plain world
  async places() {
    try {
      if (this.items.shelter) {
        this.items.poster = this.items.shelter
        const p = this.pool('poster', [
          {
            a: 0,
            b: 90,
            last: true,
            parts: poster([
              ['time', 0.93, 1.3, 1.72, 1.38, -0.672, 0, 0.12],
              ['ad', 0.93, 1.3, 1.72, 1.38, -0.758, Math.PI, 0.12]
            ]),
            mx: new THREE.Matrix4(),
            tris: 4
          }
        ])
        await this.show('poster', p)
      }
      const one = async (k, parts, o, far) => {
        const lv = (a, b, last, parts) => ({
            a,
            b,
            last,
            parts,
            mx: new THREE.Matrix4(),
            tris: parts.reduce((s, q) => s + q.g.attributes.position.count / 3, 0)
          }),
          p = this.pool(
            k,
            far
              ? [lv(0, o.near || (LOW ? 22 : 38), false, parts), lv(o.near || (LOW ? 22 : 38), o.far * KF, true, far)]
              : [lv(0, o.far * KF, true, parts)],
            o
          )
        if (p) await this.show(k, p)
      }
      await build(this.W, this.add, one)
      await build(this.W, this.add, one, TOWN, TSPOT)
      await yard(this.W, this.add, one, this.r)
      this.cutN = await cut(this.W, pause)
    } catch (e) {
      this.err.push('places: ' + e.message)
      console.warn('places', e)
    }
  }
  async show(k, p) {
    const ms = p.lv.flatMap((l) => (l.sh ? [...l.ms, l.sh] : l.ms))
    await this.compile(ms)
    await this.job(() => {
      for (const m of ms) this.group.add(m)
      this.pools[k] = p
      this.force = true
    })
  }
  compile(ms) {
    return warm(this.r, this.scene, this.cam || new THREE.PerspectiveCamera(), { traverse: (f) => ms.forEach(f) }, 8000)
  }
  async model(L, f, kinds) {
    const g = await small(MOD + 'props/' + f + '.glb', (u) => L.loadAsync(u)),
      px = f === 'street_kit' || f === 'signs' ? (LOW ? 512 : 1024) : LOW ? T[kinds[0]].lpx || 256 : T[kinds[0]].px,
      seen = new Map(),
      mats = new Set()
    g.scene.updateMatrixWorld(true)
    g.scene.traverse((o) => o.isMesh && mats.add(o.material))
    const pk = (m, q) => {
        const t = m[q]
        if (!t || seen.has(t)) return
        t.anisotropy = LOW ? 1 : 4
        seen.set(
          t,
          repack(
            this.r,
            t,
            { max: q === 'map' ? px : px / 2, p: 5, cover: q === 'map' && (m.alphaTest > 0 || m.transparent) },
            this.jobs
          )
        )
        this.tex++
      },
      MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']
    if (!LOW) for (const m of mats) for (const q of MAPS) if (m.name !== 'glass') pk(m, q) // all at once: they are packed side by side
    for (const m of mats) {
      if (LOW) {
        m.normalMap = m.roughnessMap = m.metalnessMap = null
        m.metalness = Math.min(m.metalness, 0.2)
        m.roughness = 0.65
      }
      if (m.name === 'lamp') {
        m.emissive.set(1, 0.88, 0.69)
        m.emissiveIntensity = 0
      }
      if (m.name === 'glass') {
        m.opacity = Math.min(m.opacity, 0.35)
        m.transparent = true
        if (f === 'street_kit') {
          m.color.setRGB(0.02, 0.035, 0.032)
          m.opacity = 0.09
          m.roughness = 0.05
          m.userData.pane = 1
        }
      }
      for (const q of MAPS) {
        const t = m[q]
        if (!t) continue
        pk(m, q)
        m[q] = await seen.get(t)
      }
    }
    if (f === 'street_kit')
      g.scene.traverse((o) => {
        if (o.isMesh && /^stall/.test(o.parent.name)) raise(o)
      })
    if (f === 'signs') {
      for (const k in this.items)
        if (k.startsWith('sign_') || k === 'pole_s') {
          const n = k === 'pole_s' ? 'sign_pole' : k
          if (!g.scene.getObjectByName(n)) continue
          const p = this.pool(k, this.levels([[n, 0]], g.scene, 170), {})
          if (p) await this.show(k, p)
        }
      return
    }
    for (const k of kinds) {
      const t = T[k],
        fg = t.farGeo,
        lv = this.levels(t.lv, g.scene, fg ? (fg[1] / KF) * (LOW ? 0.5 : 1) : t.far)
      if (fg) {
        const l = lv.at(-1)
        for (const q of lv) if (q.last) q.last = false
        lv.push(this.one(fg[0], l.b, t.far * KF))
      }
      await this.show(k, this.pool(k, lv, t))
    }
  }
  // ---- overhead wires: ribbons that never get thinner than a pixel on screen, they fade instead
  async wires(w) {
    const P = [],
      Y = (x, z) => this.W.ground(x, z),
      seg = (a, b, r, c) => P.push([a, b, r, c]),
      none = [0, 0, 0, 0],
      ty = (x, z) => Y(x, z) + 5.65
    for (const l of w.track) {
      const pts = []
      for (let i = 0; i + 3 < l.length; i += 2) {
        const d = Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]),
          n = Math.max(1, Math.ceil(d / 14))
        for (let k = i ? 1 : 0; k <= n; k++) {
          const x = l[i] + ((l[i + 2] - l[i]) * k) / n,
            z = l[i + 1] + ((l[i + 3] - l[i + 1]) * k) / n
          pts.push([x, ty(x, z), z])
        }
      }
      const y = pts.map((p) => p[1])
      pts.forEach((p, i) => {
        let s = 0,
          c = 0
        for (let k = -2; k <= 2; k++)
          if (y[i + k] !== undefined) {
            s += y[i + k]
            c++
          }
        p[1] = s / c
      })
      for (let i = 0; i + 1 < pts.length; i++) seg(pts[i], pts[i + 1], 0.012)
    }
    for (const [x, z, u, v, ...t] of w.span) {
      let a = [x, Y(x, z) + 7.35, z]
      const e = [u, Y(u, v) + 7.35, v]
      for (const k of t) {
        const X = x + (u - x) * k,
          Z = z + (v - z) * k,
          b = [X, ty(X, Z) + 0.32, Z]
        seg(a, b, 0.009)
        seg(b, [X, ty(X, Z), Z], 0.008)
        a = b
      }
      seg(a, e, 0.009)
    }
    for (const [a, b, r, c] of cables(this.W)) seg(a, b, r, c)
    const n = P.length,
      kc = new Float32Array(n * 16),
      p = new Float32Array(n * 12),
      q = new Float32Array(n * 12),
      s = new Float32Array(n * 12),
      I = new Uint32Array(n * 6)
    P.forEach(([a, b, r, c = none], i) => {
      for (let k = 0; k < 4; k++) {
        kc.set(c, (i * 4 + k) * 4)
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
    this.uV = { value: new THREE.Vector2(1, 1) }
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uC: { value: new THREE.Color(0.018, 0.019, 0.021) }, uNt: { value: 0 } }
      ]),
      vertexShader: `attribute vec3 q,s; attribute vec4 k; uniform vec2 uV; uniform float uNt; varying float vA; varying vec4 vK; varying vec2 vQ;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){ vK=k; vQ=vec2(0.); vec4 a=viewMatrix*vec4(position,1.),b=viewMatrix*vec4(q,1.); float nz=-.25; if(a.z>nz&&b.z>nz){ gl_Position=vec4(0.,0.,2.,1.); return; } if(a.z>nz) a=mix(b,a,(nz-b.z)/(a.z-b.z)); else if(b.z>nz) b=mix(a,b,(nz-a.z)/(b.z-a.z));
 vec4 A=projectionMatrix*a,B=projectionMatrix*b; vec2 d=(B.xy/B.w-A.xy/A.w)*uV; d=length(d)>1e-4?normalize(d):vec2(1.,0.); vec4 mvPosition=s.y<.5?a:b; gl_Position=s.y<.5?A:B; float w=s.z*2.*projectionMatrix[1][1]*uV.y*.5/-mvPosition.z,W=max(w,1.15); vA=min(1.,w/W)*(1.-smoothstep(420.,620.,-mvPosition.z*(k.w>0.?.4:1.))); vA=pow(vA,.8); if(s.z>.28){ W=max(w,uV.y*.0085); vQ=vec2(s.x,s.y*2.-1.); gl_Position.z+=projectionMatrix[3][2]*2./-mvPosition.z; vA=uNt*smoothstep(55.,140.,-mvPosition.z)*(1.-smoothstep(900.,1500.,-mvPosition.z)); gl_Position.xy+=d*(s.y<.5?-W:W)/uV*gl_Position.w; vK.w=-k.w; } gl_Position.xy+=vec2(-d.y,d.x)*s.x*W/uV*gl_Position.w;\n#include <fog_vertex>\n}`,
      fragmentShader: `uniform vec3 uC; uniform float uNt; varying float vA; varying vec4 vK; varying vec2 vQ;\n#include <common>\n#include <fog_pars_fragment>\nvoid main(){ gl_FragColor=vec4(vK.w<0.?-vK.rgb*vK.w*uNt:vK.w>0.?vK.rgb*mix(1.,.02,uNt)+vec3(1.,.80,.46)*vK.w*uNt:uC,vA*exp(-3.2*dot(vQ,vQ)));\n#include <fog_fragment>\n}`
    })
    m.uniforms.uV = this.uV
    for (const k of ['fogSun', 'fogGlow'])
      if (THREE.UniformsLib.fog[k] || THREE.ShaderLib.standard.uniforms[k])
        m.uniforms[k] = THREE.UniformsLib.fog[k] || THREE.ShaderLib.standard.uniforms[k]
    const o = new THREE.Mesh(g, m)
    o.frustumCulled = false
    o.renderOrder = 5
    o.userData.treatAsOpaque = true
    await this.compile([o])
    o.visible = true
    this.group.add(o)
    this.wire = o
    this.nt = -1
  }
  // ---- every frame
  update(cam, phase, snow, hour = 12) {
    // the market is open from 7 to 20
    this.cam = cam
    if (!this.group) return
    // Rebuild the budget and candidate lists once at each cut, even when
    // the camera has not moved yet.
    if (this.focus !== DISTANCE.focus) {
      this.focus = DISTANCE.focus
      this.force = true
    }
    const p = DISTANCE.focus ?? cam.position
    if (this.uV) this.r.getDrawingBufferSize(this.uV.value)
    const nt = U.uNight.value
    if (nt !== this.nt || this.lamp.length !== this.lN) {
      this.nt = nt
      this.lN = this.lamp.length
      for (const m of this.lamp) m.emissiveIntensity = nt * 8
      if (this.wire)
        (this.wire.material.uniforms.uC.value.setRGB(0.018, 0.019, 0.021).multiplyScalar(1 - nt * 0.9),
          (this.wire.material.uniforms.uNt.value = nt))
    }
    if (phase !== this.ph || this.lens.length !== this.ln || nt !== this.ltn) {
      this.ph = phase
      this.ltn = nt
      this.ln = this.lens.length
      for (const [m, c, ew] of this.lens) {
        const red = !!ew === !!phase,
          on = c === 'red' ? red : c === 'green' ? !red : false
        m.color.setRGB(
          ...(c === 'red' ? [0.022, 0.006, 0.005] : c === 'green' ? [0.005, 0.017, 0.011] : [0.021, 0.014, 0.005])
        )
        m.emissive.setRGB(...(c === 'red' ? [1, 0.05, 0.02] : [0.05, 1, 0.42]))
        m.emissiveIntensity = on ? 9 - 4 * nt : 0
      }
    }
    if (Math.abs(SUN.cot - (this.cot ?? -1)) > 0.02 + 0.08 * SUN.cot) {
      this.cot = SUN.cot
      this.force = true
    }
    const w = (snow > 0.5 ? 1 : 0) + (nt > 0.5 || hour < 7 || hour >= 20 ? 2 : 0),
      yaw = cam.rotation.y,
      all = Math.abs(cam.rotation.x) > 0.6 || cam.fov > 80,
      turn = Math.abs(((((yaw - this.yaw) % 6.2832) + 9.4248) % 6.2832) - 3.1416)
    if (
      !DISTANCE.focus &&
      !this.force &&
      w === this.w &&
      all === this.wide &&
      (all || turn < 0.12) &&
      p.distanceToSquared(this.last) < 9
    )
      return
    const far = this.force || w !== this.w || p.distanceToSquared(this.last) >= 9
    this.force = false
    this.w = w
    this.yaw = yaw
    this.wide = all
    const hf = Math.min(
        1.5,
        Math.atan((Math.tan((cam.fov + 6) * 0.008727) * cam.aspect) / Math.cos(cam.rotation.x)) + 0.16
      ),
      sy = Math.sin(yaw),
      cy = Math.cos(yaw),
      sh = Math.sin(hf),
      ch = Math.cos(hf),
      ax = -sy * sh - cy * ch,
      az = -cy * sh + sy * ch,
      bx = -sy * sh + cy * ch,
      bz = -cy * sh - sy * ch /* the two sides of the view, looking in */
    if (far) this.last.copy(p)
    this.drawn = this.tris = 0
    // which pieces belong to a level is only looked up after a few metres; a turn sorts those again. Order: seen and near enough to throw a shadow, only seen, only a shadow.
    // The picture takes the first two groups, the shadow map all of them or only the first
    for (const k in this.pools) {
      const q = this.pools[k],
        M = q.M,
        off = q.when ? !((q.when >> w) & 1) : w & 1 && q.warm,
        lim = -q.R * 1.05 - 4,
        lis = lim - q.R * this.cot * 1.35 - 2
      for (const l of q.lv) {
        if (far) {
          const r1 = (l.b + l.lv.w / 2 + 3.2) ** 2 + 60,
            r0 = l.a > 0 ? Math.max(0, l.a - l.lv.z / 2 - 3.2 - 5) ** 2 : 0,
            L = (l.cd ||= [])
          let c = 0
          if (!off)
            for (let i = 0; i < q.n; i++) {
              const o = i * 12,
                dx = M[o + 9] - p.x,
                dy = M[o + 10] - p.y,
                dz = M[o + 11] - p.z,
                d = dx * dx + dy * dy + dz * dz
              if (d <= r1 && d >= r0) L[c++] = d < SH2 && l.cast ? i : -i - 1
            }
          L.length = c
        }
        const L = l.cd,
          e = l.mx.elements,
          s = e[0],
          tx = e[12],
          ty = e[13],
          tz = e[14],
          A = l.im.array
        let n = 0,
          sum = 0
        G1.length = G2.length = 0
        const put = (i) => {
          const o = i * 12,
            j = n * 16
          for (let c = 0; c < 3; c++) {
            A[j + c * 4] = M[o + c * 3] * s
            A[j + c * 4 + 1] = M[o + c * 3 + 1] * s
            A[j + c * 4 + 2] = M[o + c * 3 + 2] * s
            A[j + c * 4 + 3] = 0
          }
          A[j + 12] = M[o] * tx + M[o + 3] * ty + M[o + 6] * tz + M[o + 9]
          A[j + 13] = M[o + 1] * tx + M[o + 4] * ty + M[o + 7] * tz + M[o + 10]
          A[j + 14] = M[o + 2] * tx + M[o + 5] * ty + M[o + 8] * tz + M[o + 11]
          A[j + 15] = 1
          if (l.ic) {
            const u = i * 3,
              v = n * 3,
              I = l.ic.array
            I[v] = q.C[u]
            I[v + 1] = q.C[u + 1]
            I[v + 2] = q.C[u + 2]
          }
          n++
          sum = (sum * 31 + i + 1) | 0
        }
        for (let c = 0; c < L.length; c++) {
          const v = L[c],
            i = v < 0 ? -v - 1 : v,
            dx = M[i * 12 + 9] - cam.position.x,
            dz = M[i * 12 + 11] - cam.position.z,
            see = all || (dx * ax + dz * az > lim && dx * bx + dz * bz > lim)
          if (see) v < 0 ? G1.push(i) : put(i)
          else if (v >= 0 && dx * ax + dz * az > lis && dx * bx + dz * bz > lis) G2.push(i)
        }
        const ns = n
        for (let c = 0; c < G1.length; c++) put(G1[c])
        const nv = n
        for (let c = 0; c < G2.length; c++) put(G2[c])
        if (n && (far || sum !== l.sum)) {
          l.im.clearUpdateRanges()
          l.im.addUpdateRange(0, n * 16)
          l.im.needsUpdate = true
          if (l.ic) {
            l.ic.clearUpdateRanges()
            l.ic.addUpdateRange(0, n * 3)
            l.ic.needsUpdate = true
          }
        }
        l.sum = sum
        l.nt = l.nn = n
        l.nv = nv
        l.ns = n > nv ? n : ns
        for (const m of l.ms) {
          m.count = nv
          m.visible = n > 0
          m.layers.mask = nv ? 1 : 2 /* only the light looks at layer 1 (trees3d.js) */
        }
        if (l.sh) l.sh.visible = n > 0
        this.drawn += nv
        this.tris += nv * l.tris
      }
    }
  }
}
