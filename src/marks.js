import { fetchPacked } from './packed.js'
import * as THREE from 'three'
import { U, patch } from './shared.js'
import { PH, getJSON } from './materials.js'
import { QUAL, DISTANCE } from './quality.js'
import { grit } from './streetwear.js'
import { fitPaint } from './markfit.js'
import { PLATE } from './outer/plate.js'
// Paint on the streets (stop lines, solid lines, arrows, BUS, bicycles, parking bays), drain grates beside the kerbs and the name plates on the corners.
// tools/marks.py makes the list from OpenStreetMap and from the places where cars stood in the aerial pictures; one batch for terrain paint and one for instanced details.
const LOW = QUAL.low,
  FAR = DISTANCE.paint,
  MAX = DISTANCE.paintBudget,
  C = 32
// one picture for the shapes: 1 through 2 left 3 right 4 through + left 5 through + right 6 BUS 7 bicycle; seen from above, driving direction to the right (+u), right hand down
const shapes = () => {
  const c = document.createElement('canvas'),
    n = 256
  c.width = n * 4
  c.height = n * 2
  const g = c.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, n * 4, n * 2)
  g.fillStyle = g.strokeStyle = '#fff'
  const cell = (k, f) => {
      g.save()
      g.translate((k % 4) * n, (k >> 2) * n)
      g.beginPath()
      g.rect(0, 0, n, n)
      g.clip()
      f()
      g.restore()
    },
    poly = (p) => {
      g.beginPath()
      p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.fill()
    }
  const up = () => {
      g.fillRect(6, 116, 150, 24)
      poly([
        [146, 70],
        [250, 128],
        [146, 186]
      ])
    },
    turn = (s) => {
      const y = (v) => 128 + s * v
      poly([
        [6, y(-12)],
        [120, y(-12)],
        [172, y(52)],
        [172, y(64)],
        [140, y(64)],
        [104, y(12)],
        [6, y(12)]
      ])
      poly([
        [122, y(58)],
        [200, y(58)],
        [162, y(122)]
      ])
    }
  cell(1, () => {
    g.fillRect(6, 100, 150, 56)
    poly([
      [146, 10],
      [250, 128],
      [146, 246]
    ])
  })
  cell(2, () => turn(-1))
  cell(3, () => turn(1))
  cell(4, () => {
    up()
    turn(-1)
  })
  cell(5, () => {
    up()
    turn(1)
  })
  cell(6, () => {
    g.translate(128, 128)
    g.rotate(Math.PI / 2)
    g.scale(0.62, 1.32)
    g.font = 'bold 170px Arial,Helvetica,sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('BUS', 0, 10)
  })
  cell(7, () => {
    g.translate(128, 128)
    g.rotate(Math.PI / 2)
    g.scale(1, 1.1)
    g.lineWidth = 13
    const o = (x) => {
      g.beginPath()
      g.arc(x, 42, 44, 0, 7)
      g.stroke()
    }
    o(-66)
    o(66)
    g.beginPath()
    g.moveTo(-66, 42)
    g.lineTo(-28, -32)
    g.lineTo(38, -32)
    g.lineTo(-2, 42)
    g.closePath()
    g.moveTo(-2, 42)
    g.lineTo(-36, -52)
    g.moveTo(-54, -54)
    g.lineTo(-18, -54)
    g.moveTo(66, 42)
    g.lineTo(32, -62)
    g.lineTo(58, -66)
    g.stroke()
  })
  const t = new THREE.CanvasTexture(c)
  t.flipY = false
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.anisotropy = 8
  return t
}
// caps: benches [x, y, z, width, height, depth] by kind; roofs of parked cars: height, length, shift along the car, width
const LINE = [
    [-1, 0],
    [-1 / 3, 0],
    [1 / 3, 0],
    [1, 0]
  ],
  QUAD = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ] // where the ground is measured: along a line, at the corners of a sign
const BENCH = [
  [
    [0, 0.45, 0.06, 1.98, 0.12, 0.46],
    [0, 0.865, -0.29, 1.98, 0.07, 0.1]
  ],
  [
    [0, 0.45, 0.06, 1.88, 0.12, 0.48],
    [0, 0.915, -0.36, 1.82, 0.07, 0.1]
  ],
  [[0, 0.46, 0.04, 2.34, 0.12, 0.4]]
]
const ROOF = {
  hatch: [1.51, 1.7, -0.45, 1.12],
  sedan: [1.47, 1.35, -0.25, 1.05],
  wagon: [1.5, 2.3, -0.75, 1.12],
  suv: [1.53, 1.9, -0.5, 1.15],
  estate_sport: [1.39, 1.9, -0.6, 1.05],
  hatch_old: [1.4, 1.5, -0.4, 1.1],
  estate_old: [1.7, 2.1, -0.6, 1.1],
  suv_mid: [1.64, 2, -0.55, 1.12],
  suv_large: [1.75, 2.4, -0.6, 1.25],
  crossover: [1.58, 1.8, -0.5, 1.12],
  suv_compact: [1.68, 1.9, -0.5, 1.12],
  van: [2.43, 3.6, -0.6, 1.55]
}
export class Marks {
  constructor(W, scene) {
    this.W = W
    this.scene = scene
    W.marks = this
    W.signs = []
    this.extra = new Map()
    this.p = new THREE.Vector3(1e9, 0, 0)
    this.t = 0
    this.load().catch((e) => console.warn('no street paint', e.message))
  }
  async load() {
    const [J, r] = await Promise.all([
      getJSON(PH.base + 'streets/marks.json'),
      fetchPacked(PH.base + 'streets/marks.bin')
    ])
    if (!J || !r.ok || /html/.test(r.headers.get('content-type') || '')) return
    this.W.signs = J.sign
    this.J = J
    const b = new DataView(await r.arrayBuffer()),
      n = (this.n = b.byteLength / 16),
      A = (this.A = new Float32Array(n * 10))
    this.g = new Map()
    for (let i = 0; i < n; i++) {
      const o = i * 16,
        x = b.getFloat32(o, true),
        z = b.getFloat32(o + 4, true)
      A.set(
        [
          x,
          z,
          b.getInt16(o + 8, true) / 1e4,
          b.getUint16(o + 14, true),
          b.getUint16(o + 10, true) / 100,
          b.getUint16(o + 12, true) / 100,
          NaN
        ],
        i * 10
      )
      const k = Math.floor(x / C) * 4096 + Math.floor(z / C)
      ;(this.g.get(k) || this.g.set(k, []).get(k)).push(i)
    }
    this.make()
    this.plates(J)
  }
  make() {
    const G = (this.geo = new THREE.InstancedBufferGeometry())
    G.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [0, 1, 2, 3].flatMap((k) => [k / 3 - 0.5, 0, -0.5, k / 3 - 0.5, 0, 0.5]),
        3
      )
    )
    G.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        Array.from({ length: 24 }, (_, k) => +(k % 3 === 1)),
        3
      )
    )
    G.setIndex([0, 2, 4].flatMap((k) => [k, k + 1, k + 2, k + 2, k + 1, k + 3]))
    this.b = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * 10), 10)
    this.b.setUsage(THREE.DynamicDrawUsage)
    for (const [k, n, o] of [
      ['aT', 4, 0],
      ['aS', 2, 4],
      ['aY', 4, 6]
    ])
      G.setAttribute(k, new THREE.InterleavedBufferAttribute(this.b, n, o))
    G.instanceCount = 0
    const shader = {
      uniforms: { tG: { value: shapes() }, tH: { value: LOW ? null : grit() } },
      vd: 'attribute vec4 aT,aY; attribute vec2 aS; varying vec2 vK; flat varying vec4 vI;',
      vb: '{ float c_=cos(aT.z),s_=sin(aT.z); vec2 q_=position.xz*(aS+.03); transformed=vec3(aT.x+c_*q_.x-s_*q_.y,(aT.w<.5||abs(aT.w-9.)<.2||abs(aT.w-14.)<.2?(position.x<-.4?aY.x:position.x<0.?aY.y:position.x<.4?aY.z:aY.w):mix(mix(aY.x,aY.y,position.x+.5),mix(aY.z,aY.w,position.x+.5),position.z+.5))+.008,aT.y+s_*q_.x+c_*q_.y); vK=q_; vI=vec4(aS,aT.w,fract(sin(dot(aT.xy,vec2(12.9,78.2)))*437.5)); }',
      vp: 'gl_Position=projectionMatrix*vec4(mvPosition.xyz*.9972,1.);',
      fd: 'varying vec2 vK; flat varying vec4 vI; uniform sampler2D tG,tH; uniform vec3 uDetail;',
      fm: `float ds=length(vW-cameraPosition),kd=vI.z,n1=texture2D(tW,vW.xz*2.3).b,n2=texture2D(tW,vW.xz*.31+vI.w).a,al; vec3 c; vec2 fw=fwidth(vK)*.7+.0008; gN=normalize(vWN); if(gN.y<0.) gN=-gN;
 #ifdef PHOTO
  vec4 sc=pd(vW.xz,L_ASPHALT),sn_=pn(vW.xz,L_ASPHALT); float hh=mix(.5,sn_.z,smoothstep(30.,8.,ds)),g_=sc.g/LM[L_ASPHALT].g;
 #else
  float hh=n1,g_=1.;
 #endif
 if(kd>8.5){
 #ifdef HITEX
  vec2 a=vI.xy*.5-abs(vK); float h=vI.w,s_=h*97.,grain=mix(1.,g_,.8); al=0.; c=vec3(.03); gR=.85;
  if(kd<9.5||kd>13.5&&kd<14.5){ // a crack wanders but never turns back: its way is a function of the length
   float sm=step(13.5,kd),u=vK.x,w1=texture2D(tW,vec2(u*.037+s_,s_*.37)).a,w2=texture2D(tW,vec2(u*.23+s_,s_*.71)).b,w3=texture2D(tW,vec2(u*1.3+s_,s_*.13)).b;
   if(sm>.5){ u=dot(vW.xz,vec2(.83,.55)); w1=.5; w2=texture2D(tW,vec2(u*.09,.37)).b; w3=texture2D(tW,vec2(u*.7,.71)).b; }
   float d=abs(vK.y-(w1-.5)*vI.y*1.5-(w2-.5)*mix(.16,.05,sm)-(w3-.5)*.05),tar=step(.80,h)*(1.-sm),wd=mix(.0025+.006*w3+.004*sm*w2,.028+.02*w2,tar),q=fw.y+fw.x*.25;
   al=(1.-smoothstep(wd,wd+q*1.5,d))*min(1.,(wd*2.+.006)/q+.05)*mix(.80,.88,tar)*mix(smoothstep(0.,.4,a.x)*smoothstep(.30,.42,w2*.7+h*.35),(.16+.34*smoothstep(.2,.7,w2)*smoothstep(.25,.6,n1+.2*h)),sm); c=vec3(mix(mix(.022,.045,sm),.034,tar)); gR=mix(.9,.5,tar); }
  else if(kd<10.5||kd>14.5&&kd<15.5){ // a patch or trench: another asphalt with a seam of tar round it
   float ed=(kd<10.5?min(a.x,a.y):a.y)+(n1-.5)*.016,q=fw.x+fw.y; if(kd>14.5) h=fract(kd)*2.2; float in_=smoothstep(0.,q,ed),old=step(.74,h),se=1.-smoothstep(.010,.012+q,abs(ed-.016)); se*=min(1.,.03/q+.1)*smoothstep(.25,.5,n2+.2*h); c=mix(vec3(.036,.0355,.035),vec3(.215,.210,.203),old)*grain; al=in_*mix(.34+.26*fract(h*7.3),.38,old); c=mix(c,vec3(.018),se*.9); al=max(al,se*in_*.72); }
  else if(kd<11.5){ // manhole in its repaired square
   float r=length(vK),q=(fw.x+fw.y)*.6,ed=min(a.x,a.y)-.10+(n1-.5)*.02,sq=smoothstep(0.,q*2.,ed)*step(.3,h),se=(1.-smoothstep(.008,.010+q*2.,abs(ed-.014)))*step(.3,h),rim=smoothstep(.40+q,.40-q,r),lid=smoothstep(.315+q,.315-q,r),gp=smoothstep(.014+q,.014-q,abs(r-.322)); al=sq*.42; c=vec3(.040)*grain; c=mix(c,vec3(.018),se*.8); al=max(al,se*.6);
   float ca=cos(s_),sa=sin(s_); vec2 v=mat2(ca,-sa,sa,ca)*vK,k=abs(fract(v/.055)-.5); float st_=smoothstep(.30,.22,max(k.x,k.y))*smoothstep(.03,.006,q),hole=smoothstep(.022+q,.022-q,length(abs(v)-vec2(.17,0.)));
   c=mix(c,vec3(.082,.080,.077)*(.7+.6*n1),rim); c=mix(c,vec3(.100,.091,.083)*(.60+.75*st_)*(.75+.5*n1),lid); c=mix(c,vec3(.008),max(gp*.8,hole*lid)); al=max(al,rim); gR=mix(gR,.48,lid); gM=0.; }
  else if(kd<12.5){ float r=length(vK*vec2(1.,1.+.35*step(.5,h))),q=(fw.x+fw.y)*.6,lid=smoothstep(.088+q,.088-q,r),gp=smoothstep(.007+q,.007-q,abs(r-.092)); al=smoothstep(.15+q,.13,r)*.45; c=vec3(.045)*grain; c=mix(c,vec3(.098,.089,.080)*(.7+.6*n1),lid); c=mix(c,vec3(.008),gp*.85); al=max(al,max(lid,gp)); gR=mix(.85,.45,lid); }
  else if(kd<13.5){ vec2 q=clamp(vK/vI.xy+.5,.004,.996); vec4 t=texture2D(tH,(vec2(0.,floor(h*3.99))+q)*vec2(1.,.25)); c=t.rgb*1.05; al=t.a; gR=.92; }
  else if(kd>16.5){ float r=length(vK),q=(fw.x+fw.y)*.6,so=smoothstep(.50+q,.50-q,r+(n1-.5)*.03),ri=smoothstep(.014+q,.014-q,abs(r-.52)),n5=texture2D(tW,vW.xz*1.7).b; c=mix(vec3(.030,.024,.018),vec3(.078,.063,.047),n5)*(.6+.8*n1); c=mix(c,vec3(.040,.066,.018),smoothstep(.60,.74,n5+(n1-.5)*.3)*.55)*mix(.40,1.,smoothstep(.10,.40,r)); c=mix(c,vec3(.105,.098,.092),ri*.85); al=max(so,ri*min(1.,.03/q+.2))*.97; gR=.95; } // the opening in the paving round a street tree (flora.js)
  else { float r=length(vK/vI.xy*2.)+(texture2D(tW,vK*.31+s_).a-.5)*.9+(n1-.5)*.12; al=smoothstep(.95,.25,r)*(.22+.30*h); c=vec3(.022,.021,.021); gR=.55; }
  #ifdef PHOTO
   gN=normalize(gN+vec3(sn_.x,0.,sn_.y)*.5*(1.-step(10.5,kd)*step(kd,12.5)*al)/(1.+ds*.05));
  #endif
  al*=(1.-uSnow*.97)*smoothstep(62.,40.,ds)*(1.-.75*uWet*(1.-step(10.5,kd)*step(kd,12.5)));
 #endif
 } else if(kd>7.5){ vec2 a=vI.xy*.5-abs(vK); float e=min(a.x,a.y); al=smoothstep(0.,fw.x+fw.y,e); float slot=smoothstep(.013+fw.x,.013,abs(fract(vK.x/.052)-.5)*.052)*smoothstep(.035,.045,e)*smoothstep(.02,.03,abs(vK.y)); slot=mix(slot,.45,smoothstep(.02,.05,fw.x)); c=mix(vec3(.105,.098,.092)*(.8+.4*n1),vec3(.006),slot); gR=.5; gM=.0; al*=1.-uSnow*.8; }
 else { vec2 ch=(vec2(n1,texture2D(tW,vW.zx*2.9).b)-.5)*.022;
  if(kd<.5){ vec2 a=smoothstep(-fw,fw,vI.xy*.5-abs(vK)+ch-.004); al=a.x*a.y; } else { vec2 q=clamp((vK+ch*.6)/vI.xy+.5,.004,.996); float s=texture2D(tG,(vec2(mod(kd,4.),floor(kd*.25+.01))+q)*vec2(.25,.5)).r,w=clamp(fwidth(s)*.7,.04,.5); al=smoothstep(.5-w,.5+w,s); }
  float wear=smoothstep(.40,.78,n2*.62+n1*.22+(1.-hh)*.30+(vI.w-.5)*.22); c=vec3(.60,.59,.555)*mix(1.,g_,.35)*(.84+.22*n2); al*=1.-wear*mix(.60,.86,smoothstep(.45,.6,1.-hh)); gR=.62;
  #ifdef PHOTO
   gN=normalize(gN+vec3(sn_.x,0.,sn_.y)*.5/(1.+ds*.05));
  #endif
  al*=1.-uSnow*(.80+.2*n2); }
 al*=smoothstep(${FAR.toFixed(1)},${(FAR * 0.7).toFixed(1)},distance(vW,uDetail)); if(al<.004) discard; float wt=uWet*(1.-uSnow); c*=1.-.32*wt; gR=mix(gR,.22,wt); diffuseColor=vec4(c,al); gE=c*lampL(vW,0.);`
    }
    const add = (geometry, options, key) => {
      const m = patch(
        new THREE.MeshStandardMaterial({ roughness: 0.7, transparent: true, depthWrite: false }),
        options,
        key
      )
      const q = new THREE.Mesh(geometry, m)
      q.frustumCulled = false
      q.receiveShadow = true
      q.matrixAutoUpdate = false
      q.renderOrder = -2
      q.userData.treatAsOpaque = true
      q.name = key
      this.scene.add(q)
      return q
    }
    this.mesh = add(G, shader, 'streetpaint')
    // Extra triangles only for actual road paint. Retain the cheap instanced
    // path for wear, grates, decks and overflow on unusually busy streets.
    const paint = new THREE.BufferGeometry()
    this.vertices = new THREE.InterleavedBuffer(new Float32Array(MAX * 4 * 10), 10)
    this.vertices.setUsage(THREE.DynamicDrawUsage)
    for (const [k, n, o] of [
      ['position', 3, 0],
      ['aLocal', 2, 3],
      ['aSize', 3, 5],
      ['aCentre', 2, 8]
    ])
      paint.setAttribute(k, new THREE.InterleavedBufferAttribute(this.vertices, n, o))
    paint.setDrawRange(0, 0)
    this.paint = add(
      paint,
      {
        ...shader,
        vd: 'attribute vec2 aLocal,aCentre; attribute vec3 aSize; varying vec2 vK; flat varying vec4 vI;',
        vn: 'objectNormal=vec3(0.,1.,0.);',
        vb: 'transformed.y+=.008; vK=aLocal; vI=vec4(aSize,fract(sin(dot(aCentre,vec2(12.9,78.2)))*437.5));'
      },
      'terrainpaint'
    )
    this.fitted = new Map()
  }
  // blue plates with white letters on a post, one for each street of the corner
  plates(J) {
    const W = this.W,
      px = LOW ? 24 : 40,
      cw = px * 8,
      cols = 4,
      rows = Math.ceil((J.names.length + 1) / cols),
      c = document.createElement('canvas')
    c.width = cw * cols
    c.height = px * rows
    const g = c.getContext('2d')
    g.fillStyle = '#0b3f86'
    g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = '#8b8e90'
    g.fillRect(0, 0, cw, px)
    g.fillStyle = '#f4f6f6'
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    const w = J.names.map((n, i) => {
      const k = i + 1
      g.font = `600 ${px * 0.62}px "Helvetica Neue",Arial,sans-serif`
      const l = Math.min(cw - px * 0.7, g.measureText(n).width)
      g.fillText(n, ((k % cols) + 0.5) * cw, (((k / cols) | 0) + 0.54) * px, l)
      return l + px * 0.6
    })
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.flipY = false
    t.anisotropy = 8
    const P = [],
      N = [],
      T = [],
      I = [],
      H = 0.18,
      quad = (a, b, h0, h1, n, uv) => {
        const o = P.length / 3
        P.push(a[0], h0, a[1], b[0], h0, b[1], b[0], h1, b[1], a[0], h1, a[1])
        for (let i = 0; i < 4; i++) N.push(...n)
        T.push(uv[0], uv[3], uv[2], uv[3], uv[2], uv[1], uv[0], uv[1])
        I.push(o, o + 1, o + 2, o, o + 2, o + 3)
      }
    for (const [x, z, a, n, b, m] of J.plate) {
      if (W.house(x, z) || W.tramway.on(x, z, 1.2)) continue
      const y = W.ground(x, z),
        gr = [0.02, 0.2 / rows, 0.03, 0.4 / rows]
      for (let k = 0; k < 6; k++) {
        const u = (k / 6) * 6.2832,
          v = ((k + 1) / 6) * 6.2832,
          r = 0.03,
          q = [Math.cos((u + v) / 2), 0, Math.sin((u + v) / 2)]
        quad(
          [x + Math.cos(v) * r, z + Math.sin(v) * r],
          [x + Math.cos(u) * r, z + Math.sin(u) * r],
          y - 0.1,
          y + 2.95,
          q,
          gr
        )
      }
      for (const [e, i, h] of [
        [a, n, 2.52],
        [b, m, 2.73]
      ]) {
        const k = i + 1,
          l = (w[i] / px) * H,
          tx = Math.cos(e),
          tz = Math.sin(e),
          u0 = ((k % cols) + 0.5) / cols,
          du = w[i] / 2 / c.width,
          v0 = ((k / cols) | 0) / rows,
          uv = [u0 - du, v0, u0 + du, v0 + 1 / rows],
          A = [x + tx * 0.03, z + tz * 0.03],
          B = [x + tx * (l + 0.03), z + tz * (l + 0.03)],
          s = 0.008,
          sh = (p, q) => [p[0] - tz * q, p[1] + tx * q]
        quad(sh(A, s), sh(B, s), y + h, y + h + H, [-tz, 0, tx], uv)
        quad(sh(B, -s), sh(A, -s), y + h, y + h + H, [tz, 0, -tx], uv)
        quad(sh(B, s), sh(B, -s), y + h, y + h + H, [tx, 0, tz], gr)
      }
    }
    const G = new THREE.BufferGeometry()
    for (const [k, v, n] of [
      ['position', P, 3],
      ['normal', N, 3],
      ['uv', T, 2]
    ])
      G.setAttribute(k, new THREE.Float32BufferAttribute(v, n))
    G.setIndex(I)
    const q = new THREE.Mesh(
      G,
      patch(
        new THREE.MeshStandardMaterial({ map: t, roughness: 0.42, side: THREE.DoubleSide }),
        { fm: PLATE },
        'nameplates'
      )
    )
    q.matrixAutoUpdate = false
    q.receiveShadow = true
    q.name = 'name plates'
    this.scene.add(q)
    this.pl = q
  }
  // rows of grates from kerbs.js for one of its squares
  put(k, rows) {
    this.extra.set(k, rows)
    this.dirty = 1
  }
  drop(k) {
    this.extra.delete(k)
  }
  // paint of a tile of the outer world: all its rows at once, and away again
  tile(k, rows) {
    const G = new Map()
    for (let i = 0; i < rows.length / 10; i++) {
      const q = Math.floor(rows[i * 10] / C) * 4096 + Math.floor(rows[i * 10 + 1] / C),
        l = G.get(q)
      l ? l.push(i) : G.set(q, [i])
    }
    for (const [q, c] of G) (this.tg.get(q) || this.tg.set(q, new Map()).get(q)).set(k, [c, rows])
    ;(this.tk ||= new Map()).set(k, G)
    this.dirty = 1
  }
  gone(k) {
    for (const q of this.tk?.get(k)?.keys() || []) {
      const l = this.tg.get(q)
      l?.delete(k)
      if (l && !l.size) this.tg.delete(q)
    }
    this.tk?.delete(k)
    this.dirty = 1
  }
  tg = new Map()
  // winter: a rounded cap of snow on benches, shelters, bins and the roofs of parked cars
  caps(p, cars) {
    const on = U.uSnow.value > 0.4 && this.W.furn
    if (this.cap) this.cap.visible = on && this.cap.count > 0
    if (!on) return
    if (!this.cap) {
      const G = new THREE.PlaneGeometry(1, 1, 10, 6),
        P = G.attributes.position
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i),
          z = P.getY(i),
          e = (t) => Math.pow(1 - Math.pow(Math.abs(2 * t), 5), 0.5),
          s = 1 - 0.05 * (Math.abs(2 * x) > 0.99 || Math.abs(2 * z) > 0.99)
        P.setXYZ(i, x * s, e(x) * e(z) || 0, -z * s)
      }
      G.computeVertexNormals()
      const m = patch(
        new THREE.MeshStandardMaterial({ roughness: 0.85 }),
        {
          vb: '{ vec3 o_=(instanceMatrix*vec4(position,1.)).xyz; transformed.y*=.72+.34*sin(o_.x*3.1+o_.z*1.7)*sin(o_.z*2.6-o_.x*.9); }',
          fm: 'float a=texture2D(tW,vW.xz*.7+vW.y*.6).b,b=texture2D(tW,vW.xz*2.9+vW.yx).b; diffuseColor.rgb=vec3(.80,.835,.87)*(.90+.14*a); gR=.85; gN=normalize(gN+(vec3(a,b,texture2D(tW,vW.zx*1.3+vW.y).b)-.5)*.30); gE=diffuseColor.rgb*lampL(vW,1.);'
        },
        'snowcap'
      )
      const q = (this.cap = new THREE.InstancedMesh(G, m, LOW ? 160 : 500))
      q.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      q.frustumCulled = false
      q.matrixAutoUpdate = false
      q.receiveShadow = true
      q.name = 'snow caps'
      this.scene.add(q)
      this.m = new THREE.Matrix4()
      this.l = new THREE.Matrix4()
    }
    const q = this.cap,
      D = this.W.furn,
      R = LOW ? 30 : 62,
      { m, l } = this
    let n = 0
    const add = (x, y, z, w, h, d) => {
        if (n >= q.instanceMatrix.count) return
        l.makeScale(w, h, d).setPosition(x, y, z).premultiply(m)
        q.setMatrixAt(n++, l)
      },
      near = (x, z) => Math.abs(x - p.x) < R && Math.abs(z - p.z) < R
    const each = (k, f) => {
      for (const v of D[k] || [])
        if (near(v[0], v[1])) {
          m.makeRotationY(v[2]).setPosition(v[0], (v[5] ??= this.W.ground(v[0], v[1])), v[1])
          f(v)
        }
    }
    each('shelter', () => add(0, 2.59, 0.02, 5.6, 0.22, 2.12))
    each('tshelter', () => add(0, 2.59, 0.02, 5.6, 0.22, 2.12))
    each('bench', (v) => BENCH[v[3] | 0].forEach((b) => add(...b)))
    each('bin', (v) => add(0, v[3] ? 0.88 : 0.97, 0, v[3] ? 0.42 : 0.5, 0.11, v[3] ? 0.42 : 0.5))
    for (const c of cars || []) {
      if (c.hide || !c.m || !c.kt || !near(c.x, c.z)) continue
      const r = ROOF[c.kt.name]
      if (!r) continue
      m.fromArray(c.m)
      add(0, r[0] - 0.075, r[2], r[3], 0.13, r[1])
    }
    q.count = n
    q.visible = n > 0
    q.instanceMatrix.needsUpdate = true
  }
  update(p, high, cars) {
    if (this.t % 30 === 7 && high < 40) this.caps(p, cars)
    else if (this.cap && high >= 40) this.cap.visible = false
    if (!this.mesh) return
    if (this.pl) this.pl.visible = high < DISTANCE.plates
    this.paint.visible = high < DISTANCE.paintHeight && this.paint.geometry.drawRange.count > 0
    this.mesh.visible = high < DISTANCE.paintHeight && this.geo.instanceCount > 0
    if (
      ++this.t % 5 ||
      high >= DISTANCE.paintHeight ||
      (!(this.dirty && (DISTANCE.cinematic || this.t % 30 === 0)) && Math.hypot(p.x - this.p.x, p.z - this.p.z) < 10)
    )
      return
    this.p.copy(p)
    this.dirty = 0
    const { A, W } = this,
      B = this.b.array,
      R = FAR + 8,
      L = []
    let n = 0
    for (let i = Math.floor((p.x - R) / C); i <= (p.x + R) / C; i++)
      for (let j = Math.floor((p.z - R) / C); j <= (p.z + R) / C; j++) {
        const c = this.g.get(i * 4096 + j)
        if (c) {
          const d = Math.hypot(Math.max(i * C - p.x, p.x - (i + 1) * C, 0), Math.max(j * C - p.z, p.z - (j + 1) * C, 0))
          if (d < R) L.push([d, c, A])
        }
        if (this.tg.size)
          for (const [c, F] of this.tg.get(i * 4096 + j)?.values() || []) {
            const d = Math.hypot(
              Math.max(i * C - p.x, p.x - (i + 1) * C, 0),
              Math.max(j * C - p.z, p.z - (j + 1) * C, 0)
            )
            if (d < R) L.push([d, c, F])
          }
      }
    const y4 = (a, o) => {
      const x = a[o],
        z = a[o + 1],
        c = Math.cos(a[o + 2]),
        s = Math.sin(a[o + 2]),
        l = a[o + 4] / 2,
        w = a[o + 5] / 2,
        y = W.ground(x, z)
      let k = 6
      for (const [u, v] of a[o + 3] < 0.5 || a[o + 3] === 9 || a[o + 3] === 14 ? LINE : QUAD) {
        const X = x + c * l * u - s * w * v,
          Z = z + s * l * u + c * w * v
        let h = W.ground(X, Z, y - 1.2)
        if (Math.abs(h - y) > 0.8) h = y
        a[o + k++] = h + (a[o + 3] > 8.5 ? W.lift?.(X, Z) || 0 : 0)
      }
    }
    for (const r of this.extra.values())
      for (let o = 0; o < r.length && n < MAX; o += 10) {
        if (Math.abs(r[o] - p.x) > 60 || Math.abs(r[o + 1] - p.z) > 60) continue
        if (r[o + 6] !== r[o + 6]) y4(r, o)
        B.set(r.subarray(o, o + 10), n++ * 10)
      }
    const cache = new Map(),
      V = this.vertices.array
    let used = 0,
      count = n
    L.sort((a, b) => a[0] - b[0])
    for (const [, c, F] of L)
      for (const i of c) {
        if (count >= MAX) break
        count++
        const o = i * 10
        if (F[o + 3] < 7.5 && used < V.length) {
          const data = this.fitted.get(F)?.get(i) ?? fitPaint(W, F, o)
          if (data && used + data.length <= V.length) {
            if (!cache.has(F)) cache.set(F, new Map())
            cache.get(F).set(i, data)
            V.set(data, used)
            used += data.length
            continue
          }
        }
        if (F[o + 6] !== F[o + 6]) y4(F, o)
        B.set(F.subarray(o, o + 10), n++ * 10)
      }
    this.fitted = cache
    this.paint.geometry.setDrawRange(0, used / 10)
    this.paint.visible = used > 0
    if (used) {
      this.vertices.clearUpdateRanges()
      this.vertices.addUpdateRange(0, used)
      this.vertices.needsUpdate = true
    }
    this.geo.instanceCount = n
    this.b.clearUpdateRanges()
    this.b.addUpdateRange(0, n * 10)
    this.b.needsUpdate = true
    this.mesh.visible = n > 0
  }
}
