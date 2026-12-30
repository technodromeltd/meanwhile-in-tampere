import * as THREE from 'three'
import { U } from './shared.js'
import { QUAL } from './quality.js'
import { Pool, warm } from './crowdgpu.js'
import { gripClips } from './gripclips.js'
import { REAR, RU } from './rearview.js'
import { passing } from './nightlight.js'
import { body, material, glass, EX, mat4 } from './vehicles3d.js'
// The player's car from the driver's seat, and the people who sit in cars and buses.
// The seat view draws the full model of the car once more with a lining on the inside of its panels, light that comes in through the panes, a wheel that turns,
// instruments and a screen that work, and glass with a trace of dust. Everything is in the space of the car: -z ahead, +x right.
const LOW = QUAL.low,
  V3 = (...a) => new THREE.Vector3(...a),
  BASE = 'suv_mid',
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const DEF = { box: [-1.16, 0.89, 1.04, 1.52], roof: [-0.42, 1.75, 0.6] } // from the windscreen back, half width, belt line, inside of the roof | roof: front and rear edge, half width
const FM = `
 gIn=step(uBox.x,vO.z)*step(abs(vO.x),uBox.y)*step(.22,vO.y); gLit=1.; gMi=0.;
 { vec3 V=normalize(cameraPosition-vW); if(!gl_FrontFacing) ; if(dot(N,V)<0.) N=-N; vec3 Nc=N*mat3(uCar); // normal in the space of the car
 if((vO.z<-.2&&abs(vO.x)>.8&&vO.y>uBox.z-.12&&Nc.z>.8&&k>.5)||(gIn>.5&&abs(vO.x)<.17&&vO.y>uBox.z+.22&&vO.z<-.2&&Nc.z>.72)){ gMi=1.; gIn=abs(vO.x)<.3?2.:1.; }
 if(gIn>.5){
  float up=smoothstep(uBox.z+.10,uBox.z+.17,vO.y); vec3 a=abs(Nc); vec2 q=a.y>max(a.x,a.z)?vO.xz:a.x>a.z?vO.zy:vO.xy; float g=texture2D(tW,q*31.).a*.5+texture2D(tW,q*57.+.3).a*.5;
  if(k<.5||(k>1.5&&k<3.5)) col=mix(uInA,vec3(.27,.262,.245)*mix(vec3(1.),uInC,.5*step(.01,uInC.x)),up); else if(k<8.5){ col=min(col*1.4+.022,vec3(.30)); float dk=1.-smoothstep(.06,.12,max(col.r,col.b)); col=mix(col,uInB*(.75+.5*dot(col,vec3(6.))),dk*uInC.x*(1.-up)*smoothstep(uBox.z-.03,uBox.z-.07,vO.y)*(1.-step(abs(vO.x+.4),.32)*step(vO.z,-.2))); } col*=.92+.16*g; em*=0.;
  if(k<1.5&&up<.5&&vO.y>uBox.z-.33&&vO.y<uBox.z-.27&&vO.z<-.45) col=mix(col,uInT*(.8+.4*texture2D(tW,vO.xy*vec2(1.5,40.)).a),.8); // a line of trim along the dashboard
  float hi=smoothstep(.25,uBox.z,vO.y); vec3 w=vec3(max(dot(Nc,vec3(0.,.53,-.85)),0.),max(dot(Nc,vec3(0.,.35,.94)),0.),abs(Nc.x));
  float o=(.20+.22*up+.62*w.x*smoothstep(.5,-.7,vO.z)+.22*w.y+.30*w.z*smoothstep(.2,.8,abs(vO.x)+.3)+.10*max(Nc.y,0.))*mix(.4,1.,hi)*mix(.45,1.,ao);
  float nv=max(dot(N,V),0.); gE=col*uAmb*o*1.5+uAmb*(.004+.055*pow(1.-nv,4.))*hi*w.x+col*uLamp*(.4+.6*max(Nc.y,0.));
  if(uSun.y>.02){ vec3 h=vO+uSun*((uBox.w-vO.y)/uSun.y); float r=smoothstep(uRoof.x-.03,uRoof.x+.03,h.z)*smoothstep(uRoof.y+.03,uRoof.y-.03,h.z)*smoothstep(uRoof.z+.03,uRoof.z-.03,abs(h.x));
   float tx=(sign(uSun.x)*uBox.y-vO.x)/(abs(uSun.x)<1e-3?1e-3:uSun.x); vec3 s=vO+uSun*tx; float sill=smoothstep(uBox.z-.06,uBox.z-.02,s.y),post=smoothstep(.05,.08,abs(s.z-.13));
   float tz=(uBox.x-vO.z)/min(uSun.z,-1e-3); float fr=uSun.z<0.&&tz<tx?smoothstep(uBox.z-.05,uBox.z,vO.y+uSun.y*tz):1.;
   gLit=(1.-r)*mix(1.,sill*post,step(s.y,uBox.w))*fr*.82; if(uPass.x>0.){ gE+=(col+.004)*uPass*gLit*(.12+.88*max(dot(Nc,uSun),0.)); gLit=0.; } } else gLit=0.;
  if(uDash.x>0.){ vec3 l=uSwC+vec3(0.,.06,-.20)-vO,m=vec3(0.,uSwC.y+.12,uSwC.z-.10)-vO; float p=dot(l,l)+.012,q=dot(m,m)+.015; gE+=(col+.006)*uDash*(.020*(.25+.75*max(dot(Nc,l)/sqrt(p),0.))/p*step(.05,l.z*-1.+.12)+.012*(.25+.75*max(dot(Nc,m)/sqrt(q),0.))/q); }
  gR=.62; gM=0.; gC=0.; diffuseColor.rgb=col; gN=N;
  if(gMi>.5){ float sd=sign(vO.x),ox=abs(vO.x)-.90; gE=rearV(normalize(gIn>1.5?vec3(vO.x*1.7,(vO.y-uBox.z-.37)*1.4,1.):vec3(sd*(.03+ox*1.7),(vO.y-uBox.z-.115)*1.25,1.)),uHzC*1.2,sd)*.8; if(gIn<1.5) gE=mix(uAmb*.05,gE,smoothstep(.012,.022,ox+(vO.y-uBox.z)*.10)); diffuseColor.rgb=vec3(0.); }
 } }`
const INT = [
  [
    [0.03, 0.031, 0.033],
    [0.03, 0.03, 0.03],
    [0, 0, 0],
    [0.16, 0.165, 0.17]
  ],
  [
    [0.045, 0.036, 0.028],
    [0.2, 0.14, 0.088],
    [1, 0.93, 0.82],
    [0.17, 0.085, 0.035]
  ],
  [
    [0.05, 0.054, 0.06],
    [0.15, 0.155, 0.165],
    [0.95, 0.97, 1],
    [0.05, 0.05, 0.055]
  ],
  [
    [0.022, 0.02, 0.02],
    [0.075, 0.03, 0.018],
    [0.9, 0.86, 0.84],
    [0.2, 0.2, 0.2]
  ]
] // black cloth; beige leather and wood; grey; dark with brown leather
const FD =
  ' uniform vec3 uInA,uInB,uInC,uInT; uniform vec4 uBox; uniform vec3 uRoof,uSun,uAmb,uLamp,uSwC,uSwA,uPass,uDash; uniform mat4 uCar; float gIn,gLit,gMi;'
const VD = ' uniform vec3 uSwC,uSwA; uniform float uSw;',
  VN =
    ' if(wi==59){ wC=uSwC; float c=cos(uSw),s=sin(uSw); vec3 a=uSwA; wR=mat3(c)+(1.-c)*mat3(a*a.x,a*a.y,a*a.z)+s*mat3(0.,a.z,-a.y,-a.z,0.,a.x,a.y,-a.x,0.); objectNormal=wR*objectNormal; }'
// parts of a mesh that hang together: number of the part for each corner, and the boxes around them
function shells(g) {
  const P = g.attributes.position,
    K = g.attributes.aK,
    I = g.index.array,
    n = P.count,
    w = new Map(),
    id = new Int32Array(n),
    up = []
  for (let i = 0; i < n; i++) {
    const k =
      ((Math.round(P.getX(i) * 500) + 3000) * 6000 + Math.round(P.getY(i) * 500)) * 9000 +
      Math.round(P.getZ(i) * 500) +
      4500
    let j = w.get(k)
    if (j === undefined) {
      j = up.length
      up.push(j)
      w.set(k, j)
    }
    id[i] = j
  }
  const root = (k) => {
    while (up[k] !== k) k = up[k] = up[up[k]]
    return k
  }
  for (let i = 0; i < I.length; i += 3) {
    const a = root(id[I[i]]),
      b = root(id[I[i + 1]]),
      c = root(id[I[i + 2]])
    up[b] = a
    up[root(c)] = a
  }
  const S = new Map()
  for (let i = 0; i < n; i++) {
    const r = (id[i] = root(id[i]))
    if (K.getZ(i)) continue
    let s = S.get(r)
    if (!s) S.set(r, (s = { r, n: 0, lo: [9, 9, 9], hi: [-9, -9, -9] }))
    s.n++
    for (let k = 0; k < 3; k++) {
      const v = k ? (k > 1 ? P.getZ(i) : P.getY(i)) : P.getX(i)
      if (v < s.lo[k]) s.lo[k] = v
      if (v > s.hi[k]) s.hi[k] = v
    }
  }
  return { id, list: [...S.values()] }
}
export class Cockpit {
  constructor(cars) {
    this.cars = cars
    this.on = false
    this.t = null
    this.cv = null
    this.sp = -1
    this.tk = 0
    this.e = V3()
    this.m = new THREE.Matrix4()
    this.sw = 0
    this.nt = 0
  }
  build(t) {
    // the wheel is found by its shape: a ring of the right size in front of the left seat
    const src = t.P[0].geo,
      { id, list } = shells(src),
      hit = list.filter((s) => {
        const x = (s.lo[0] + s.hi[0]) / 2,
          y = (s.lo[1] + s.hi[1]) / 2,
          z = (s.lo[2] + s.hi[2]) / 2,
          w = s.hi[0] - s.lo[0]
        return (
          Math.abs(x + 0.4) < 0.12 &&
          y > 0.75 &&
          y < 1.4 &&
          z > -1.2 &&
          z < -0.15 &&
          w > 0.29 &&
          w < 0.42 &&
          s.hi[1] - s.lo[1] > 0.22 &&
          s.hi[2] - s.lo[2] < 0.24
        )
      })[0]
    if (!hit) return null
    const g = new THREE.BufferGeometry(),
      K = src.attributes.aK,
      k2 = new Uint8Array(K.array),
      n = K.count,
      c = hit.lo.map((v, i) => (v + hit.hi[i]) / 2),
      ids = new Set(
        list
          .filter(
            (s) =>
              s.lo.every((v, i) => v > hit.lo[i] - 0.03) && s.hi.every((v, i) => v < hit.hi[i] + (i > 1 ? 0.05 : 0.03))
          )
          .map((s) => s.r)
      )
    for (let i = 0; i < n; i++) if (ids.has(id[i]) && !k2[i * 4 + 2]) k2[i * 4 + 2] = 59
    for (const k of ['position', 'uv', 'normal']) g.setAttribute(k, src.attributes[k])
    g.setAttribute('aK', new THREE.BufferAttribute(k2, 4))
    g.setIndex(src.index)
    const th = Math.atan2(Math.max(0.02, hit.hi[2] - hit.lo[2] - 0.05), hit.hi[1] - hit.lo[1])
    return {
      t,
      g,
      c: V3(...c),
      ax: V3(0, Math.sin(th), Math.cos(th)),
      eye: [c[0], Math.min(c[1] + 0.285, 1.36), c[2] + 0.4],
      R: (hit.hi[0] - hit.lo[0]) / 2
    }
  }
  async load() {
    const C = this.cars,
      t = C.types.find((q) => q && q.name === BASE) || C.have[0],
      b = this.build(t)
    if (!b) return
    this.b = b
    const d = body(C.def.uniforms),
      r = C.r
    this.u = {
      uInA: { value: V3() },
      uInB: { value: V3() },
      uInC: { value: V3() },
      uInT: { value: V3() },
      uBox: { value: new THREE.Vector4(...DEF.box) },
      uRoof: { value: V3(...DEF.roof) },
      uSun: { value: V3(0, 1, 0) },
      uAmb: { value: V3() },
      uLamp: { value: V3() },
      uPass: { value: V3() },
      uDash: { value: V3() },
      uSwC: { value: b.c },
      uSwA: { value: b.ax },
      uSw: { value: 0 },
      uCar: { value: this.m },
      uHzC: U.uHzC
    }
    d.uniforms = { ...C.def.uniforms, ...this.u }
    Object.assign(d.uniforms, RU)
    d.vd += VD
    d.vn += VN
    d.fd += FD + REAR
    d.fm += FM
    d.post =
      'if(gIn>.5) outgoingLight=(reflectedLight.directDiffuse+reflectedLight.directSpecular*.5)*gLit+totalEmissiveRadiance; else { ' +
      d.post +
      ' }'
    this.g = new THREE.Group()
    this.g.name = 'cockpit'
    this.g.visible = false
    C.scene.add(this.g)
    this.p = new Pool(this.g, b.g, material(d, 'cockpit'), 1, EX, {})
    this.p.m.castShadow = false
    // instruments and screen: one picture, two panes
    const W = LOW ? 512 : 1024,
      H = W / 2,
      cv = document.createElement('canvas')
    cv.width = W
    cv.height = H
    this.cv = cv.getContext('2d')
    const tx = (this.tx = new THREE.CanvasTexture(cv))
    tx.colorSpace = THREE.SRGBColorSpace
    tx.generateMipmaps = false
    tx.minFilter = THREE.LinearFilter
    this.W = W
    this.sm = new THREE.ShaderMaterial({
      uniforms: { t: { value: tx }, k: { value: 1 }, uAmb: this.u.uAmb },
      vertexShader:
        'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:
        'uniform sampler2D t; uniform float k; uniform vec3 uAmb; varying vec2 v; void main(){ gl_FragColor=vec4(texture2D(t,v).rgb*k+uAmb*(.006+.01*v.y),1.); }'
    })
    const pane = (w, h, x, y, z, rx, ry, u0, u1, v0, v1) => {
      const g = new THREE.PlaneGeometry(w, h),
        q = g.attributes.uv
      for (let i = 0; i < 4; i++) q.setXY(i, u0 + (u1 - u0) * q.getX(i), v0 + (v1 - v0) * q.getY(i))
      const m = new THREE.Mesh(g, this.sm)
      m.position.set(x, y, z)
      m.rotation.set(rx, ry, 0, 'YXZ')
      this.car.add(m)
      const e = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.014, h + 0.014, 0.016),
        new THREE.MeshBasicMaterial({ color: 0x050506 })
      )
      e.position.set(0, 0, -0.0095)
      m.add(e)
      return m
    }
    this.car = new THREE.Group()
    this.car.matrixAutoUpdate = false
    this.g.add(this.car)
    this.clu = pane(0.27, 0.108, b.c.x, b.c.y + 0.045, b.c.z - 0.225, -0.3, 0, 0, 1, 0.5, 0.9)
    this.scr = pane(0.225, 0.127, 0.0, b.c.y + 0.11, b.c.z - 0.125, -0.16, -0.3, 0, 0.5, 0, 0.5)
    // the panes from inside: a little dust in the sun, the dashboard mirrored in the windscreen, a tinted strip at the top
    if (t.G) {
      this.gl = new THREE.ShaderMaterial({
        uniforms: { ...this.u, tW: U.tW, uWet: U.uWet, uSnow: U.uSnow, uTime: U.uTime, uV: { value: 0 } },
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader:
          'varying vec3 vO; void main(){ vO=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform sampler2D tW; uniform vec4 uBox; uniform vec3 uAmb,uSun; uniform float uWet,uSnow,uTime,uV; varying vec3 vO; float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
       void main(){ float f=step(vO.z,-.3)*step(abs(vO.x),.8),y=(vO.y-uBox.z)/(uBox.w-uBox.z),n=texture2D(tW,vO.xy*1.3).a,m=texture2D(tW,vO.xy*vec2(9.,.7)+.4).b; float a=.05+.03*n; vec3 c=uAmb*(.012+.012*n*m);
       c+=f*uAmb*vec3(.9,.95,1.)*.05*smoothstep(.75,.0,y)*(.6+.4*smoothstep(.5,.2,abs(vO.x+.1))); float s=f*smoothstep(.86,1.0,y); a=max(a,s*.55); c+=uAmb*vec3(.02,.03,.035)*s;
       float rain=uWet*(1.-uSnow); if(rain>.05){ vec2 u=f>.5?vO.xy*vec2(1.,1.35):vO.zy; float w=f>.5?.45+.55*fract(uTime*.55-abs(vO.x+.45)*.35):1.; for(int i=0;i<2;i++){ float k=i==0?48.:22.; vec2 g=u*k; g.y+=f<.5?uTime*.3:0.; vec2 e=floor(g),q=fract(g)-.5; float r=h2(e+float(i)*7.),z=mix(.12,.34,h2(e+3.))*step(r,.5*rain*w); vec2 o=q-(vec2(h2(e+1.),h2(e+2.))-.5)*.4; float d=length(o),b=smoothstep(z,z*.7,d); c+=uAmb*b*(.35*smoothstep(.1,-.9,o.y/max(z,.01))-.01); a=max(a,b*.4); } }
       gl_FragColor=vec4(max(c,0.),a); }`
      })
      const q = new THREE.Mesh(t.G.geo, this.gl),
        gg = new THREE.BufferGeometry()
      gg.setAttribute('position', t.G.geo.attributes.position)
      gg.setIndex(t.G.geo.index)
      gg.boundingSphere = new THREE.Sphere(V3(), 9)
      q.geometry = gg
      q.frustumCulled = false
      q.renderOrder = 4
      q.userData.treatAsOpaque = true
      this.car.add(q)
    }
    this.g.traverse((o) => {
      if (o.isMesh) o.frustumCulled = false
    })
    this.draw(0, 12)
    await C.jobs.add(() => r.initTexture(tx))
    const o = new Pool(new THREE.Group(), b.g, this.p.m.material, 1, EX)
    o.m.visible = true
    await warm(r, C.scene, C.camera, [
      o.m,
      ...[this.sm, this.gl, new THREE.MeshBasicMaterial({ color: 0x050506 })]
        .filter(Boolean)
        .map((m) => new THREE.Mesh(this.clu.geometry, m))
    ])
    this.on = true
    this.at = performance.now()
  }
  // called when the camera is placed: head behind the wheel, moving with the car
  view(cam) {
    const { S } = this.cars,
      c = S.car,
      f = this.b?.eye
    this.use =
      this.on &&
      !this.cars.me?.kt?.bus &&
      this.cars.me?.kt?.name !== 'truck' &&
      S.mode === 'drive' &&
      !S.cam &&
      !(S.car.p > 1.2 || S.car.p < -1.2)
    if (!this.use) return
    mat4(this.m.elements, c.x, c.y, c.z, c.a, c.p, c.r)
    const j = S.shake > 0.001 ? (Math.random() - 0.5) * S.shake * 0.1 : 0
    this.e.set(f[0], f[1] + j, f[2]).applyMatrix4(this.m)
    cam.position.copy(this.e)
    const k = Math.cos(S.yaw - c.a),
      s = Math.sin(S.yaw - c.a)
    cam.rotation.set(S.pitch + c.p * k - c.r * s, S.yaw, c.r * k + c.p * s)
  }
  update(dt, me) {
    const C = this.cars,
      S = C.S
    if (this.g) this.g.visible = !!this.use
    const ao = window.G?.ao?.configuration
    if (!this.use !== !this.was && this.on) {
      this.was = this.use
      C.cabin?.room(!!this.use)
    }
    void ao
    if (!this.use) return
    const u = this.u,
      ex = C.r.toneMappingExposure || 1,
      n = U.uNight.value,
      sky = window.G?.sky,
      sun = sky?.sun,
      H = U.uHzC.value,
      Eh = sky?.ph?.Eh || [H.r * 3, H.g * 3, H.b * 3],
      d = sky?.u?.uSD?.value
    if (d) u.uSun.value.set(d.x, d.y, d.z).applyMatrix3(new THREE.Matrix3().setFromMatrix4(this.m).transpose())
    if (!sun || sun.intensity < 0.01) u.uSun.value.y = -1
    const pw = sun ? sun.intensity : 0,
      su = sun ? sun.color : H,
      f = (h, e, p) => Math.min(2.4 / ex, 1.25 * h + 0.7 * (e * 0.3183 * 0.5 + p * 0.03)) + (0.012 * n) / ex
    u.uAmb.value.set(f(H.r, Eh[0], su.r * pw) * 1.05, f(H.g, Eh[1], su.g * pw), f(H.b, Eh[2], su.b * pw) * 0.9)
    u.uLamp.value.setScalar((0.05 * n) / ex)
    u.uDash.value.set(0.62, 0.8, 1).multiplyScalar(n > 0.05 ? (1.8 * n) / ex : 0)
    if (n > 0.5) passing(this.m, 1.1, n, ex, u.uSun.value, u.uPass.value)
    else u.uPass.value.set(0, 0, 0)
    this.sm.uniforms.k.value = (0.95 - 0.35 * n) / ex
    this.sw += (S.steer * 7.5 - this.sw) * Math.min(1, dt * 10)
    u.uSw.value = this.sw
    {
      const q = INT[me.kt?.name === 'van' ? 2 : Math.floor((((me.e_[0][3] % 1) + 1) % 1) * 53.7) % 4]
      ;['uInA', 'uInB', 'uInC', 'uInT'].forEach((n, i) => u[n].value.set(...q[i]))
    }
    me.e_[1][0] = S.steer
    const p = this.p
    p.vis.push({ m: this.m.elements, e: me.e_ })
    p.flush()
    this.car.matrix.copy(this.m)
    this.car.matrixWorldNeedsUpdate = true
    C.shade(me, me.kt, 0.86)
    const v = Math.abs(S.v) * 3.6
    this.tk -= dt
    if (
      this.tk < 0 &&
      (Math.abs(v - this.sp) > 0.3 || Math.abs((S.rpm || 0) - this.rp) > 60 || (this.nt -= 0.05) < 0)
    ) {
      this.tk = 0.05
      this.rp = S.rpm || 0
      this.nt = 1
      this.sp = v
      this.draw(v, S.hour)
      this.tx.needsUpdate = true
    }
  }
  draw(v, hr) {
    const g = this.cv,
      k = this.W / 1024,
      X = (q) => q * k,
      F = '"Avenir Next","Segoe UI",Roboto,Arial,sans-serif',
      T = (s, x, y, z, w = 600, c = '#fff', al = 'center') => {
        g.font = `${w} ${z * k}px ${F}`
        g.textAlign = al
        g.fillStyle = c
        g.fillText(s, X(x), X(y))
      },
      S = this.cars.S
    g.fillStyle = '#050608'
    g.fillRect(0, 0, this.W, X(256))
    const dial = (cx, val, max, step, lab, unit) => {
      const cy = 162,
        R = 120,
        A = (q) => (0.78 + 1.44 * q) * Math.PI
      g.lineWidth = X(5)
      g.strokeStyle = '#1d2632'
      g.beginPath()
      g.arc(X(cx), X(cy), X(R + 7), A(0), A(1))
      g.stroke()
      g.strokeStyle = '#4aa3ff'
      g.beginPath()
      g.arc(X(cx), X(cy), X(R + 7), A(0), A(clamp(val / max, 0.002, 1)))
      g.stroke()
      for (let i = 0; i <= max + 1e-6; i += step / 2) {
        const a = A(i / max),
          big = Math.abs(i / step - Math.round(i / step)) < 1e-6,
          c = Math.cos(a),
          s = Math.sin(a)
        g.strokeStyle = '#e8edf2'
        g.lineWidth = X(big ? 4 : 2)
        g.beginPath()
        g.moveTo(X(cx + c * R), X(cy + s * R))
        g.lineTo(X(cx + c * (R - (big ? 15 : 8))), X(cy + s * (R - (big ? 15 : 8))))
        g.stroke()
        if (big) T(String(lab(i)), cx + c * (R - 33), cy + s * (R - 33) + 7, 20, 600)
      }
      const a = A(clamp(val / max, 0, 1))
      g.strokeStyle = '#ff4a30'
      g.lineWidth = X(6)
      g.beginPath()
      g.moveTo(X(cx + Math.cos(a) * 26), X(cy + Math.sin(a) * 26))
      g.lineTo(X(cx + Math.cos(a) * (R - 12)), X(cy + Math.sin(a) * (R - 12)))
      g.stroke()
      g.fillStyle = '#10151b'
      g.beginPath()
      g.arc(X(cx), X(cy), X(28), 0, 7)
      g.fill()
      T(unit, cx, cy + 62, 17, 500, '#9fb0c0')
    }
    const rpm = clamp((S.rpm || 820) / 1000, 0.7, 6.9)
    dial(190, rpm, 7, 1, (i) => i, 'x1000/min')
    dial(834, v, 220, 20, (i) => i, 'km/h')
    T(String(Math.round(v)), 512, 150, 92, 700)
    T('km/h', 512, 186, 24, 500, '#9fb0c0')
    const kmh = S.gear === -1 ? 'R' : 'D' + (S.gear || 1)
    T(kmh, 512, 232, 34, 700, '#7fd0ff')
    const hh = String(Math.floor(hr)).padStart(2, '0') + ':' + String(Math.floor((hr % 1) * 60)).padStart(2, '0')
    this.km =
      (this.km ?? 38214) + (this.k0 ? Math.min(0.05, Math.hypot(S.p.x - this.k0[0], S.p.z - this.k0[1]) / 1000) : 0)
    this.k0 = [S.p.x, S.p.z]
    T(Math.floor(this.km) + ' km', 400, 60, 22, 600, '#cfd8e0')
    T(S.snow ? '-6 °C' : '19 °C', 624, 60, 24, 600, '#cfd8e0')
    // the way ahead on the screen in the middle, streets of the real map
    const y0 = 256,
      W = this.cars.W,
      c = S.car,
      ca = Math.cos(c.a),
      sa = Math.sin(c.a),
      Z = 1.15
    g.save()
    g.beginPath()
    g.rect(0, X(y0), X(512), X(256))
    g.clip()
    g.fillStyle = '#1b2430'
    g.fillRect(0, X(y0), X(512), X(256))
    g.lineCap = g.lineJoin = 'round'
    const put = (l, w, col) => {
      g.strokeStyle = col
      g.lineWidth = X(w)
      g.beginPath()
      for (const q of l) {
        const p = q.p
        let on = false
        if (Math.abs(p[0] - c.x) > 420 || Math.abs(p[1] - c.z) > 420) continue
        for (let i = 0; i + 1 < p.length; i += 2) {
          const x = p[i] - c.x,
            z = p[i + 1] - c.z,
            u = x * ca - z * sa,
            w = x * sa + z * ca
          g[on ? 'lineTo' : 'moveTo'](X(256 + u * Z), X(y0 + 170 + w * Z * 0.8))
          on = true
        }
      }
      g.stroke()
    }
    const M = W.meta
    if (M?.roads) {
      put(M.roads, 15, '#3a4757')
      put(M.roads, 10, '#c9d2da')
      if (M.tram) put(M.tram, 3, '#d8434a')
    }
    g.fillStyle = '#2f8bff'
    g.strokeStyle = '#fff'
    g.lineWidth = X(4)
    g.beginPath()
    g.moveTo(X(256), X(y0 + 148))
    g.lineTo(X(272), X(y0 + 186))
    g.lineTo(X(256), X(y0 + 177))
    g.lineTo(X(240), X(y0 + 186))
    g.closePath()
    g.fill()
    g.stroke()
    g.fillStyle = 'rgba(12,16,22,.88)'
    g.fillRect(0, X(y0), X(512), X(38))
    T(hh, 60, y0 + 27, 24, 600)
    T('Tampere', 256, y0 + 27, 22, 500, '#cfd8e0')
    T(S.snow ? '-6°' : '19°', 460, y0 + 27, 24, 600)
    g.restore()
  }
}
// ---------------------------------------------------------------- people in moving cars and buses
// Steering wheel of each type (centre), from which the place of the driver follows. The bus has rows of two seats: x, distance from the front, height of the floor.
export const WHEEL = {
  hatch: [-0.365, 0.965, -0.395],
  sedan: [-0.43, 0.97, -0.56],
  wagon: [-0.4, 0.95, -0.4],
  van: [-0.55, 1.42, -1.25],
  suv: [-0.415, 1.02, -0.64],
  estate_sport: [-0.33, 0.92, -0.62],
  hatch_old: [-0.32, 0.815, -0.26],
  estate_old: [-0.4, 0.87, -0.42],
  suv_mid: [-0.45, 1.055, -0.445],
  suv_large: [-0.47, 1.12, -0.48],
  crossover: [-0.42, 0.995, -0.42],
  suv_compact: [-0.375, 1.045, -0.45]
}
const ROWS = [
    [-0.76, 3.6, 0.2],
    [-0.76, 4.4, 0],
    [-0.76, 5.2, 0],
    [0.76, 3.6, 0],
    [0.76, 4.4, 0],
    [0.76, 5.2, 0],
    ...[7.3, 8.1, 8.9, 9.7, 10.5, 11.3].flatMap((d) => [-0.76, 0.76].map((x) => [x, d, d > 8.5 ? 0.28 : 0]))
  ],
  HIP = 0.6,
  MAXC = LOW ? 2 : 7,
  NBUS = LOW ? 4 : 11
export class Riders {
  constructor(cars) {
    this.cars = cars
    this.l = []
    this.A = new THREE.Matrix4()
    this.B = new THREE.Matrix4()
    this.C = new THREE.Matrix4()
    this.s = 7
  }
  rnd() {
    this.s = (this.s * 1664525 + 1013904223) >>> 0
    return this.s / 4294967296
  }
  who(F, near, x, y, z, lean, clip) {
    // Choose seated clothing before the weather pass can give a driver an
    // umbrella. The animation clip (wheel or passenger) lives on the seat.
    const c = F.look({ x: 0, z: 0, clip: 'sit', seatd: clip === 'wheel' }, near)
    near.push(c)
    c.x = near.length * 3
    c.s = Math.min(c.s, 1.02)
    c.e_[1][3] = 0.45
    c.ph0 = this.rnd()
    return { c, x, y, z, lean, clip, a: Math.PI + (this.rnd() - 0.5) * 0.1 }
  }
  crew(F, t, me) {
    // who sits in this car: always a driver, sometimes somebody beside him
    const near = [],
      l = []
    if (t.bus) {
      l.push(this.who(F, near, -0.62, 0.36, -5.3, 0.1, 'wheel'))
      const free = ROWS.flatMap(([x, d, y]) => [-0.21, 0.21].map((o) => [x + o, 0.36 + y, d - 7]))
      for (let i = 0; i < NBUS; i++) {
        const [x, y, z] = free.splice((this.rnd() * free.length * (i < 4 ? 0.35 : 1)) | 0, 1)[0]
        l.push(this.who(F, near, x, y, z - 0.03, 0.05, this.rnd() < 0.3 ? 'sit' : 'sit'))
      }
      return l
    }
    const w = WHEEL[t.name]
    if (!w) return l
    const y = w[1] + 0.21 - 1.17
    const d = this.who(F, near, w[0], y, w[2] + 0.37, 0.26, 'wheel')
    l.push(d)
    if (me && F.me) {
      Object.assign(d.c, { av: F.me.av, s: 1 })
      d.c.e_[1][1] = F.me.av.i
      d.c.e_[2].set([-1, 0, 0])
      d.c.e_[3].set([-1, 0, 0])
    }
    if (!me && this.rnd() < 0.4) l.push(this.who(F, near, -w[0], y, w[2] + 0.42, 0.3, 'sit'))
    return l
  }
  put(F, r, m, dd) {
    const c = r.c,
      K = F.clip[c.av.g],
      k = K[r.clip] || K.sit,
      s = c.s
    F.frame(c, k, this.cars.S.time / k.dur + c.ph0 * 7)
    c.l = dd < (LOW ? 0 : 4.5) ? 0 : dd < (LOW ? 6 : 11) ? 1 : 2
    this.A.fromArray(m)
      .multiply(this.B.makeTranslation(r.x, r.y + HIP, r.z))
      .multiply(this.B.makeRotationY(r.a))
      .multiply(this.B.makeRotationX(-r.lean))
      .multiply(this.B.makeScale(s, s, s))
      .multiply(this.B.makeTranslation(0, -HIP, 0))
    c.m.set(this.A.elements)
    c.av.P[c.l].vis.push(c.D)
  }
  update(F) {
    const C = this.cars,
      S = C.S,
      P = C.camera.position,
      l = this.l
    if (!C.on || !F.on) return
    if (!this.gp) {
      this.gp = true
      ;(F.gp ||= gripClips(F, C.r, C.jobs)).then(
        () => (this.ok = true),
        () => {}
      )
    }
    if (!this.ok) return
    l.length = 0
    for (const c of C.T.cars)
      if (c.e && c.D && c.kt && c.D.s === 0) {
        c.dd = Math.hypot(c.mx - P.x, c.mz - P.z, c.my + 1 - P.y)
        if (c.dd < 26 && C.view.has(c.mx, c.my + 1, c.mz, c.bus ? 7.5 : 2.5)) l.push(c)
      }
    l.sort((a, b) => a.dd - b.dd)
    let n = 0,
      b = 0
    for (const c of l) {
      if (n >= MAXC) break
      if (c.bus && b++ > 0) continue
      n++
      if (!c.rd || c.rk !== c.kt) {
        c.rd = this.crew(F, c.kt)
        c.rk = c.kt
      }
      for (const r of c.rd) this.put(F, r, c.m, c.dd)
    }
    const me = C.me
    if (S.mode === 'drive' && S.cam && me.kt && me.s === 0) {
      if (!me.rd || me.rk !== me.kt) {
        me.rd = this.crew(F, me.kt, true)
        me.rk = me.kt
      }
      for (const r of me.rd) this.put(F, r, me.m, Math.hypot(S.car.x - P.x, S.car.z - P.z))
    }
  }
}
