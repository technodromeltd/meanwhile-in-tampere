// Inside the market hall (Kauppahalli, Hämeenkatu 19): one room with baked light, far below the ground under its real place. Loaded by hallgate.js when somebody comes near.
import { prices, euros } from './wallet.js'
import * as THREE from 'three'
import { photo, prime } from './texgpu.js'
import { pause } from './gpuq.js'
import { warm } from './warm.js'
import { build, LEN, FX, LX, LB, LT, NB, BAY, K as KIND } from './hallgeo.js'
import { CABL } from './people3d.js'
import { U } from './shared.js'
import { FROST } from './frost.js'
import { key } from './keyname.js'

export const Y0 = -260,
  ROT = 0.1496 // depth, and the direction of the real building
const DIR = import.meta.env.BASE_URL + 'photo/hall/',
  V3 = (x, y, z) => new THREE.Vector3(x, y, z),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  ss = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  }

// ---- light of a point that shines: what a glossy thing sees of the room. Not a picture of it, but its lamps, its strip of sky and its colours stand where they are
const ENV = `
uniform vec3 uDay,uLamp,uSky;
vec3 room(vec3 p, vec3 r, float w){
  vec3 warm=uLamp*vec3(1.,.80,.56), c=warm*.16+uDay*.10;
  if(r.y>.02){ float t=(9.9-p.y)/r.y; vec2 q=p.xz+r.xz*t; float in_=step(0.,q.y)*step(q.y,${LEN.toFixed(2)}); float a=abs(abs(q.x)-${(LX + 0.2).toFixed(2)}); c=mix(c,uDay*.26+warm*.05,smoothstep(.02,.35,r.y)); c+=uSky*1.7*in_*(1.-smoothstep(.45,.75+w*4.,a))/(1.+w*3.);
    t=(4.5-p.y)/r.y; if(t>0.){ q=p.xz+r.xz*t; float z=(fract((q.y-3.3)/8.3+.5)-.5)*8.3; float d=length(vec2(q.x,z)),s=.13+w*t*.9; c+=uLamp*vec3(1.,.78,.5)*7.*(.03/(s*s))*exp(-d*d/(s*s)*.7)*.35; } }
  else c=mix(c,(warm*.55+uDay*.45)*vec3(.40,.31,.22),smoothstep(.0,.3,-r.y));
  return c; }`
const VERT = `attribute vec4 col; attribute vec2 lm; varying vec3 vP,vN; varying vec2 vU,vL; varying vec3 vC; varying float vK; varying vec4 vM; uniform mat4 uMM;
void main(){ vP=position; vN=normal; vU=uv; vL=lm; vC=col.rgb*col.rgb; vK=floor(col.a*255./16.+.5); vec4 w=modelMatrix*vec4(position,1.); vM=uMM*w; gl_Position=projectionMatrix*viewMatrix*w; }`
const HEAD = `varying vec3 vP,vN; varying vec2 vU,vL; varying vec3 vC; varying float vK; varying vec4 vM; uniform sampler2D tD,tL,tN,tA,tM; uniform vec3 uEye,uSunD,uSunC,uSc; uniform float uMir,uT;
${ENV}
vec3 baked(){ if(vL.x<0.) return uDay*.35+uLamp*vec3(1.,.8,.58)*.35; vec3 d=texture2D(tD,vL).rgb,l=texture2D(tL,vL).rgb; return d*d*uSc.x*uDay+l*l*uSc.y*uLamp; }
// the sun through the side panes of the lantern
float sunny(vec3 p){ if(uSunC.r<=0.||uSunD.y<.03) return 0.; float s=sign(uSunD.x), X=${LX.toFixed(2)}*s, t=(X-p.x)/uSunD.x; if(t<=.05) return 0.; float y=p.y+uSunD.y*t, z=p.z+uSunD.z*t, w=.05+t*.012;
  float a=smoothstep(${(LB + 0.16).toFixed(2)}-w,${(LB + 0.16).toFixed(2)}+w,y)*(1.-smoothstep(${(LT - 0.14).toFixed(2)}-w,${(LT - 0.14).toFixed(2)}+w,y))*step(0.,z)*step(z,${LEN.toFixed(2)}); if(a<=0.) return 0.;
  float b=abs(fract(z/.435+.5)-.5)*.435; a*=mix(.94,smoothstep(.014-w*.3,.014+w*.6,b),.8); float tr=abs(fract(z/4.35+.5)-.5)*4.35; a*=.25+.75*smoothstep(.02,.16+w,tr);
  float tf=(${FX.toFixed(2)}*s-p.x)/uSunD.x; if(abs(p.x)<${(FX - 0.02).toFixed(2)}){ if(p.y+uSunD.y*tf<3.25) return 0.; } else if(p.y<2.76) return 0.; return a; }
`
const SOLID = `${HEAD}
float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float line(float x,float w){ float f=fwidth(x); return 1.-smoothstep(w,w+f*1.4,abs(fract(x+.5)-.5)); }
void main(){ vec3 N=normalize(vN), V=normalize(uEye-vP), c=vC; vec2 u=vU; float g=.10, rough=.35, ao=1.; vec3 L=baked(); vec3 n3=texture2D(tN,u*.37).rgb, n1=texture2D(tN,u*2.3).rgb;
#ifdef PHOTO
  c=texture2D(tA,u).rgb; c=pow(c,vec3(2.2)); c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.88)*.92+.004; g=.05; rough=.3; n1=texture2D(tN,vP.xz*2.+vP.y).rgb;
#else
  int k=int(vK+.5);
  if(k==0){ c*=.80+.34*n3.b; vec3 w2=texture2D(tN,vP.zy*.9+vP.x).rgb; float ch=smoothstep(.70,.76,n1.b*.55+w2.r*.62)*smoothstep(.35,.6,n3.b); c=mix(c,vec3(.12,.075,.05)+c*.3,ch*.38); c*=.93+.12*w2.b; g=.17; rough=.3+.2*n3.r; }
  else if(k==1){ float x=u.x/.066,f=fwidth(x),d=abs(fract(x)-.5); ao=mix(mix(.42,1.,smoothstep(.0,.13,.5-d)),.86,clamp(f*1.6-.3,0.,1.)); c*=.82+.30*n3.b; N=normalize(N+cross(N,vec3(0.,1.,0.))*(fract(x)-.5)*.25*(1.-clamp(f*2.,0.,1.))); g=.14; }
  else if(k==2){ float x=u.y/.052,f=clamp(fwidth(x)*1.5-.2,0.,1.),q=fract(x); ao=mix(.45+.62*smoothstep(0.,.35,q)*(1.-.35*q),.86,f); N.y+=(.5-q)*.7*(1.-f); N=normalize(N); g=.26; rough=.25; }
  else if(k==3){ float x=u.x/.145,f=clamp(fwidth(x)*2.-.2,0.,1.); ao=mix(1.-.34*line(x,.03),.96,f); c*=.92+.12*h1(vec2(floor(x),3.))+.06*n3.b; g=.03; }
  else if(k==4){ c*=.82+.3*n1.g; g=.62; rough=.18+.25*n3.b; }
  else if(k==5){ float w=texture2D(tN,vec2(u.x*.16,u.y*3.1)).g+texture2D(tN,vec2(u.x*.45,u.y*9.)).g*.6; c*=.45+.70*w; g=.22; rough=.25+.2*n3.r; }
  else if(k==6){ c*=.80+.30*n3.b; c*=.96+.08*n1.r; g=.02; }
  else if(k==7){ vec2 q=vec2(u.x/.034,u.y/.017); float r=floor(q.y),s=abs(sin((q.x+r)*1.5708)),f=clamp(fwidth(q.y)*1.4-.3,0.,1.); ao=mix((.30+.80*s)*(.45+.75*smoothstep(0.,.4,.5-abs(fract(q.y)-.5))),.68,f); c*=.75+.55*h1(vec2(r,floor((q.x+r)*.5)))*(1.-f)+.22*f; g=.06; }
  else if(k==8){ ao=(.36+.64*smoothstep(-.7,.75,N.y))*1.32; float l8=dot(c,vec3(.35,.5,.15)); c=mix(vec3(l8),c,.86)*(.74+.24*n1.r); c=mix(c,c*vec3(1.1,.84,.7),n3.b*.6); L*=mix(vec3(1.),vec3(1.05,.92,.8),1.-smoothstep(-.4,.5,N.y)); g=.22; rough=.18; }
  else if(k==11){ ao=(.30+.70*smoothstep(-.6,.8,N.y))*1.35; vec3 q=texture2D(tN,vU*vec2(1.7,2.6)+floor(vP.xz*9.)*.37).rgb; c*=.34+1.0*q.r*q.b+.16*q.b; N=normalize(N+(q.brb-.5)*.16); g=.95; rough=.10+.2*q.b; }
  else if(k==9){ vec2 s=abs(N.y)>.5?vec2(.200,.200):vec2(.15,.15),q=(abs(N.y)>.5?vP.xz:u)/s,i=floor(q),f2=fwidth(q); vec2 e=abs(fract(q)-.5); float w=abs(N.y)>.5?.016:.010, gr=max(smoothstep(.5-w-f2.x,.5-w*.4,e.x)*min(1.,w*3./f2.x),smoothstep(.5-w-f2.y,.5-w*.4,e.y)*min(1.,w*3./f2.y)); float t=h1(i);
    if(abs(N.y)>.5){ c*=.86+.22*t+.10*(n1.r-.5); c=mix(c,c*vec3(.95,.90,.84),t*t); float worn=texture2D(tN,vP.xz*.11).b; c*=.70+.44*worn+.10*n1.b; g=.95*(1.-gr*.8)*(.5+.7*worn); rough=.10+.20*n3.r; N=normalize(N+vec3(h1(i+7.)-.5,0.,h1(i+3.)-.5)*.012); c=mix(c,vec3(.15,.112,.078),gr*.45); }
    else { c*=.95+.07*t; g=.45*(1.-gr); rough=.1; c=mix(c,c*.55,gr); } }
  else if(k==10){ c*=.75+.5*n1.r; g=.05; }
#endif
  L=min(L,vec3(1.1))+max(L-1.1,0.)/(1.+max(L-1.1,0.)*.9); float sv=dot(N,uSunD)>0.?sunny(vP):0.; L*=ao; L+=uSunC*sv*max(dot(N,uSunD),0.);
  vec3 o=c*L; float nv=max(dot(N,V),0.), F=(.04+.96*pow(1.-nv,5.))*(1.-rough*.6); vec3 R=reflect(-V,N); float occ=clamp(dot(L,vec3(.6)),.12,1.2);
#ifndef PHOTO
  if(int(vK+.5)==4){ o=c*L*.45; vec3 e=room(vP,R,rough); o+=c*1.7*e*min(1.,occ)*g; }
  else if(int(vK+.5)==9&&vN.y>.5){ vec3 e;
    if(uMir>.5){ vec2 m=vM.xy/vM.w; m+=(texture2D(tN,vP.xz*1.7).rb-.5)*vec2(.006,.012)+N.xz*.35; float ld=1.2+rough*7.; e=textureLod(tM,m,ld).rgb*.5+textureLod(tM,m+vec2(0.,.012),ld+1.).rgb*.28+textureLod(tM,m-vec2(0.,.02),ld+1.5).rgb*.22; } else e=room(vP,R,rough);
    o+=e*(.045+.80*pow(1.-nv,3.2))*g; }
  else
#endif
  o+=room(vP,R,rough)*F*g*2.6*occ;
  gl_FragColor=vec4(o,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const GLOW = `${HEAD}
uniform sampler2D tV;
// what stands across the street, seen through the panes of the two ends: a photographed front on a wall 24 m away
vec3 over(vec3 t){ float z=vP.z<9.?-24.:${(LEN + 24).toFixed(2)},s=vP.z<9.?1.:-1.; vec3 r=vP-uEye; vec3 q=vP+r*((z-vP.z)/(abs(r.z)<.001?.001:r.z)); vec2 v=vec2(q.x*s/37.17+.5,q.y/26.05); vec3 c=pow(texture2D(tV,vec2(v.x,clamp(v.y,.004,.985)),s>0.?.6:3.6).rgb,vec3(2.2))*1.25; if(v.x<0.||v.x>1.) c=pow(texture2D(tV,vec2(abs(fract(v.x*.5)*2.-1.),clamp(v.y,.004,.985)),2.).rgb,vec3(2.2))*1.1; c=mix(c,vec3(.80,.87,.95),smoothstep(.97,1.,v.y)); if(v.y<.002){ float a=-vP.y/min(r.y,-.001); vec3 g=vP+r*a; float d=abs(g.z-vP.z); c=d<5.5?vec3(.125,.095,.075)*(.9+.2*step(.5,fract(g.x*.8+floor(d*1.6)*.5))):d<19.?vec3(.085,.078,.07):vec3(.12,.095,.08); c*=.75+.5*texture2D(tN,g.xz*.13).b; if(d>8.&&d<16.) c*=1.-.45*smoothstep(.12,.05,abs(fract(d/1.75)-.5)*1.75); c*=1.-.5*smoothstep(.16,.0,abs(d-5.5)); } return mix(vec3(.05,.065,.07),c*.94+.03,smoothstep(.16,.24,t.g)); }
void main(){ vec3 c=vec3(0.); int k=int(vK+.5); if(k==1){ vec3 t=vU.x+vU.y>.0001?pow(texture2D(tA,vU).rgb,vec3(2.2)):vec3(.86,.90,.94); if(abs(vN.z)>.5&&vU.x+vU.y>.0001) t=over(t); c=t*uSky*1.55; }
  else if(k==2) c=vC*uLamp*2.6; else if(k==3) c=vC*uLamp*(3.4+2.*max(0.,dot(normalize(vN),normalize(uEye-vP)))); else if(k==5) c=vC*uLamp*1.25; else c=pow(texture2D(tA,vU).rgb,vec3(2.2))*uLamp*1.15;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const GLASS = `${HEAD}
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP); if(dot(N,V)<0.) N=-N; float nv=dot(N,V),F=.045+.955*pow(1.-nv,5.); vec3 e=room(vP,reflect(-V,N),.05+.04*texture2D(tN,vU*.6).b); float a=min(.85,F*1.5+.012+.02*texture2D(tN,vU*.9).b); gl_FragColor=vec4(e*F*1.5+(uLamp*vec3(1.,.85,.65)+uDay)*.006,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const WARES = {
  // what is sold at a counter: line of the prompt, heading, text, price
  sausage: [
    'buy mustamakkara',
    'Mustamakkara',
    'Two hot black sausages with lingonberry jam on a paper plate, 3,50 €. Best eaten standing, with cold milk.'
  ],
  meat: ['ask for minced meat', 'Lihatiski', 'Half a kilo of minced beef, wrapped in paper, 5,45 €.'],
  fish: ['buy fish', 'Kalatiski', 'A bag of small vendace from Näsijärvi, 4,50 €. Fry them in butter and rye flour.'],
  cheese: ['taste some cheese', 'Juustotiski', 'A slice of leipäjuusto to taste. It squeaks between the teeth.'],
  choc: ['buy chocolates', 'Suklaapuoti', 'A small bag of handmade chocolates, 6,90 €.'],
  bun: ['buy a bun', 'Korvapuusti', 'A cinnamon bun, still warm, 3,20 €.'],
  coffee: [
    'have a coffee',
    'Kahvi',
    'A cup of light roast coffee, 2,80 €. Nobody in the world drinks more of it than the Finns.'
  ],
  veg: ['buy vegetables', 'Vihannekset', 'New potatoes and a bunch of dill, 3,80 €.'],
  berry: ['buy berries', 'Mustikat', 'A litre of blueberries picked in the woods, 6,00 €.'],
  tea: ['look at the shelves', 'Vitanella', 'Teas, oils and soaps up to the ceiling.'],
  flower: ['buy flowers', 'Kukkia', 'A small bunch for somebody, 8,00 €.'],
  soup: ['sit down for soup', 'Lohikeitto', 'Salmon soup with rye bread, 12,90 €.'],
  spice: ['buy spices', 'Mausteita', 'A bag of cardamom, 3,50 €. The smell stays in the pocket all winter.']
}

export class Hall {
  constructor(o) {
    Object.assign(this, o)
    this.g = new THREE.Group()
    this.g.name = 'hall'
    this.g.rotation.y = ROT
    this.g.position.copy(this.org).setY(Y0)
    this.g.visible = false
    this.g.updateMatrixWorld(true)
    this.im = this.g.matrixWorld.clone().invert()
    this.lp = { x: 0, z: 2 }
    this.t = 0
    this.scene.add(this.g)
  }
  async load() {
    const L = new THREE.TextureLoader(),
      low = this.low,
      r = this.renderer,
      tx = async (n, o = {}) => {
        if (!o.flip) return photo(r, DIR + n, 0, 0, o.mip ? { an: low ? 2 : 8 } : { plain: true, lv: 1 })
        const t = await L.loadAsync(DIR + n)
        t.flipY = true
        t.colorSpace = THREE.NoColorSpace
        t.anisotropy = low ? 2 : 8
        return t
      }
    const [AT, J, tD, tL, tA, tV] = await Promise.all([
      fetch(DIR + 'atlas.json').then((q) => q.json()),
      fetch(DIR + 'light.json').then((q) => q.json()),
      tx('day.webp'),
      tx('lamp.webp'),
      tx('goods.webp', { mip: 1 }),
      tx('../facades/f_tammerontalo_s.webp', { mip: 1, flip: 1 })
    ])
    await pause()
    const H = (this.H = await build(AT, pause))
    await pause()
    // noise: r fine, g streaks along u, b blotches
    const n = 256,
      d = new Uint8Array(n * n * 4),
      f = (s, ax, ay) => {
        const a = new Float32Array(n * n),
          R = (() => {
            let q = s
            return () => (q = (q * 16807) % 2147483647) / 2147483647
          })()
        for (let o = 0, A = 1; o < 5; o++, A *= 0.55) {
          const px = Math.max(1, ax >> o),
            py = Math.max(1, ay >> o),
            w = n / px,
            h = n / py,
            v = Array.from({ length: w * h }, R)
          for (let y = 0; y < n; y++)
            for (let x = 0; x < n; x++) {
              const X = x / px,
                Y = y / py,
                i = X | 0,
                j = Y | 0,
                u = X - i,
                q = Y - j,
                U_ = u * u * (3 - 2 * u),
                Q = q * q * (3 - 2 * q),
                g = (a, b) => v[(b % h) * w + (a % w)]
              a[y * n + x] +=
                A *
                ((g(i, j) * (1 - U_) + g(i + 1, j) * U_) * (1 - Q) +
                  (g(i, j + 1) * (1 - U_) + g(i + 1, j + 1) * U_) * Q)
            }
        }
        let lo = 9,
          hi = -9
        for (const v of a) {
          lo = Math.min(lo, v)
          hi = Math.max(hi, v)
        }
        return a.map((v) => (v - lo) / (hi - lo))
      }
    const A = f(7, 8, 8)
    await pause()
    const B = f(11, 128, 4)
    await pause()
    const C = f(23, 64, 64)
    await pause()
    for (let i = 0; i < n * n; i++) {
      d[i * 4] = A[i] * 255
      d[i * 4 + 1] = B[i] * 255
      d[i * 4 + 2] = C[i] * 255
      d[i * 4 + 3] = 255
    }
    const tN = new THREE.DataTexture(d, n, n)
    tN.wrapS = tN.wrapT = THREE.RepeatWrapping
    tN.generateMipmaps = true
    tN.minFilter = THREE.LinearMipmapLinearFilter
    tN.magFilter = THREE.LinearFilter
    tN.anisotropy = 4
    tN.needsUpdate = true
    this.rt = low
      ? null
      : new THREE.WebGLRenderTarget(960, 540, {
          type: THREE.HalfFloatType,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
          magFilter: THREE.LinearFilter
        })
    this.mc = new THREE.PerspectiveCamera()
    this.flr = J.lamp_floor
    const u = (this.u = {
      tD: { value: tD },
      tL: { value: tL },
      tN: { value: tN },
      tA: { value: tA },
      tV: { value: tV },
      tM: { value: this.rt?.texture || tN },
      uMM: { value: new THREE.Matrix4() },
      uEye: { value: V3(0, 0, 0) },
      uSunD: { value: V3(0, 1, 0) },
      uSunC: { value: V3(0, 0, 0) },
      uDay: { value: V3(1, 1, 1) },
      uLamp: { value: V3(1, 1, 1) },
      uSky: { value: V3(1, 1, 1) },
      uSc: { value: V3(J.day, J.lamp, 1) },
      uMir: { value: low ? 0 : 1 },
      uT: { value: 0 }
    })
    const mat = (fragmentShader, o = {}) =>
        new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader, ...o }),
      geo = (m) => {
        const g = new THREE.BufferGeometry(),
          c = new Uint8Array(m.nv * 4),
          nn = new Int8Array(m.nv * 4)
        for (let i = 0; i < m.nv; i++) {
          for (let k = 0; k < 3; k++) {
            c[i * 4 + k] = Math.min(255, Math.round(Math.sqrt(m.c[i * 4 + k]) * 255))
            nn[i * 4 + k] = Math.round(m.n[i * 3 + k] * 127)
          }
          c[i * 4 + 3] = m.c[i * 4 + 3] * 16
        }
        g.setAttribute('position', new THREE.BufferAttribute(m.p, 3))
        g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true))
        g.setAttribute('uv', new THREE.BufferAttribute(m.t, 2))
        g.setAttribute('lm', new THREE.BufferAttribute(m.q, 2))
        g.setAttribute('col', new THREE.BufferAttribute(c, 4, true))
        g.setIndex(new THREE.BufferAttribute(m.i, 1))
        g.boundingSphere = new THREE.Sphere(V3(0, 5, LEN / 2), 60)
        return g
      }
    const add = (n, m) => {
      const o = new THREE.Mesh(geo(H.M[n]), m)
      o.frustumCulled = false
      o.name = 'hall ' + n
      this.g.add(o)
      return o
    }
    await pause()
    add('paint', mat(SOLID))
    await pause()
    add('photo', mat(SOLID, { defines: { PHOTO: 1 } }))
    add('glow', mat(GLOW))
    await pause()
    const gl = add('glass', mat(GLASS, { transparent: true, depthWrite: false, side: THREE.DoubleSide }))
    gl.renderOrder = 5
    r.initTexture(tN)
    await prime(r, this.g.children)
    await warm(r, this.scene, this.camera, this.g)
    H.M = null
    return this
  }
  world(x, z, o = V3(0, 0, 0)) {
    return o.set(x, 0, z).applyMatrix4(this.g.matrixWorld)
  }
  // ---- somebody comes in: end 0 from Hämeenkatu, 1 from Hallituskatu
  enter(end) {
    const S = this.S,
      sc = this.scene
    this.lp = { x: 0.2, z: end ? LEN - 1.5 : 1.5 }
    S.yaw = end ? ROT : ROT + Math.PI
    S.pitch = 0.02
    S.speed = 0
    S.vy = 0
    S.on = true
    this.hide = []
    const keep = new Set([this.g, this.crowd.folk.g, this.sky.sun, this.rig, this.sky.sun.target, this.camera])
    for (const o of sc.children)
      if (!keep.has(o) && !o.isLight && !o.isCamera) {
        this.hide.push([o, o.visible])
        o.visible = false
      }
    this.g.visible = true
    const a = this.ao?.configuration,
      F = this.crowd.folk
    this.was = {
      ao: a && [a.aoRadius, a.intensity],
      fog: sc.fog?.density,
      live: F.live,
      act: F.act,
      wb: U.uWB.value.clone(),
      bl: [this.bloom.enabled, this.bloom.strength, this.bloom.threshold],
      k: this.grade.uniforms.k?.value
    }
    if (a) {
      a.aoRadius = 0.7
      a.intensity = 2.2
    }
    if (sc.fog) sc.fog.density = 0
    this.people()
    this.day(0, true)
    this.on = true
    this.move(0)
    {
      const b = document.querySelector('#tram')
      if (b) b.style.visibility = 'hidden'
    }
  }
  leave() {
    const s = this.was,
      a = this.ao?.configuration,
      F = this.crowd.folk
    for (const [o, v] of this.hide) o.visible = v
    this.g.visible = false
    if (a) {
      a.aoRadius = s.ao[0]
      a.intensity = s.ao[1]
    }
    if (this.scene.fog) this.scene.fog.density = s.fog
    F.live = s.live
    F.act = s.act
    F.st = 0
    U.uWB.value.copy(s.wb)
    this.bloom.enabled = s.bl[0]
    this.bloom.strength = s.bl[1]
    this.bloom.threshold = s.bl[2]
    if (this.grade.uniforms.k) this.grade.uniforms.k.value = s.k
    this.on = false
    {
      const b = document.querySelector('#tram')
      if (b) b.style.visibility = ''
    }
    this.sound.x && this.sound.loop('hallbed', 'road_traffic', 0, {})
  }
  // ---- sellers, customers and people who walk through
  people() {
    const F = this.crowd.folk
    if (!F.on) {
      this.P = null
      return
    }
    if (this.P) {
      F.act = this.P.act
      F.live = this.P.live
      for (const c of [...F.act, ...F.live]) c.e_[1][3] = 1
      return
    }
    const act = [],
      live = [],
      near = [],
      T = V3(0, 0, 0),
      mk = (x, z, dir, y, clip) => {
        this.world(x, z, T)
        const c = {
          x: T.x,
          z: T.z,
          y: Y0 + y,
          a: dir + ROT,
          clip,
          ph0: Math.random(),
          still: true,
          bench: true,
          lx: x,
          lz: z
        }
        F.look(c, near.slice(-10))
        for (let k = 0; k < 8 && c.kid && !c.guest; k++) F.look(c, near.slice(-10))
        near.push(c)
        c.e_[1][3] = 1
        c.w = c.s
        return c
      }
    this.H.folk.forEach((f, i) => {
      if (this.low && i % 2) return
      const dir = f.dir !== undefined ? f.dir + Math.PI : f.a > 0 ? Math.PI / 2 : -Math.PI / 2
      const c = mk(f.x, f.z, dir + (f.sit ? 0 : (Math.random() - 0.5) * 0.7), f.y, f.clip)
      act.push(c)
      if (!f.seller && !f.sit) this.H.walls.push([f.x - 0.2, f.z - 0.2, f.x + 0.2, f.z + 0.2])
    })
    for (let i = 0; i < (this.low ? 5 : 11); i++) {
      const d = i % 2 ? 1 : -1,
        c = mk(d * (0.35 + Math.random() * 0.75), 3 + Math.random() * (LEN - 6), 0, 0, 'walk')
      c.d = d
      c.v = 0.75 + Math.random() * 0.45
      c.ox = c.lx
      c.ph = Math.random()
      c.mv = 1
      const K = F.clip[c.av.g]
      c.k = K.stroll || K.walk
      c.stop = 0
      live.push(c)
    }
    this.P = { act, live }
    F.act = act
    F.live = live
  }
  crowdMove(dt) {
    const F = this.crowd.folk,
      P = this.P
    if (!P) {
      if (F.on) {
        this.was.live = F.live
        this.was.act = F.act
        this.people()
      }
      return
    }
    F.st = 1
    const T = (this.T ||= V3(0, 0, 0)),
      me = this.lp
    for (const c of P.live) {
      const dx = me.x - c.lx,
        dz = (me.z - c.lz) * c.d,
        block = dz > 0 && dz < 1.1 && Math.abs(dx) < 0.5
      let sx = 0
      for (const o of P.live)
        if (o !== c && o.d !== c.d) {
          const q = (o.lz - c.lz) * c.d,
            w = o.lx - c.lx
          if (q > 0 && q < 2.2 && Math.abs(w) < 0.6) sx -= Math.sign(w || c.d) * 0.5
        }
      if (dz > 0 && dz < 2.6 && Math.abs(dx) < 0.7) sx -= Math.sign(dx || 1) * 0.6
      sx += (c.ox - c.lx) * 0.4
      const v = block ? 0 : c.v
      c.mv += ((v ? 1 : 0) - c.mv) * Math.min(1, dt * 5)
      c.lz += c.d * v * dt
      c.lx = clamp(c.lx + sx * dt * (v ? 1 : 0), -1.35, 1.35)
      if (c.lz > LEN - 1.2 || c.lz < 1.2) c.d = c.lz < 1.2 ? 1 : -1
      const to = Math.atan2(-sx * 0.5 * (v ? 1 : 0), -c.d)
      c.lf ??= to
      let e = to - c.lf
      e -= Math.round(e / 6.2832) * 6.2832
      c.lf += e * Math.min(1, dt * 3)
      c.a = c.lf + ROT
      this.world(c.lx, c.lz, T)
      c.x = T.x
      c.z = T.z
      c.y = Y0
      c.ph += (v * dt) / (c.k.speed * c.k.dur)
      c.ph -= Math.floor(c.ph)
    }
  }
  // ---- hour, weather and season
  day(dt, now) {
    if (now || (this.st = (this.st || 0) - dt) < 0) {
      this.st = 0.25
      this.sky.goal = [0.32, 0.72, 0.97][this.S.weather]
      this.cloud =
        this.cloud === undefined ? this.sky.goal : this.cloud + (this.sky.goal - this.cloud) * (now ? 1 : 0.2)
      this.sky.update(this.S.snow ? 45 : this.S.frost ? FROST.doy : 196, this.S.hour, this.cloud)
    }
    this.sky.sun.intensity = 0
    const d = this.sky.dir,
      el = d.y,
      S = this.S,
      c = this.cloud,
      dull = ss(0.4, 0.9, c),
      up = ss(-0.13, 0.08, el) * 0.52 + ss(0.0, 0.75, el) * 0.95,
      u = this.u,
      lvl = up * (1 - 0.42 * dull) * (S.snow ? 1.12 : 1) + 0.006,
      blue = (1 - ss(-0.02, 0.3, el)) * (1 - dull * 0.35),
      sky = [0.8 - 0.34 * blue + 0.13 * dull, 0.93 - 0.18 * blue + 0.03 * dull, 1.12 + 0.1 * blue - 0.1 * dull]
    const D = lvl * 1.15,
      Lm = 1.0,
      E = 1 / (0.5 + 0.46 * D + 0.46 * Lm),
      q = (this.E = this.E === undefined || now ? E : this.E + (E - this.E) * Math.min(1, dt * 1.5))
    u.uDay.value.set(sky[0], sky[1], sky[2]).multiplyScalar(D * q)
    u.uLamp.value.set(1, 1, 1).multiplyScalar(Lm * q)
    u.uSky.value.set(sky[0], sky[1], sky[2]).multiplyScalar((0.05 + lvl * 1.75) * q)
    const s = this.sd || (this.sd = V3(0, 0, 0))
    s.copy(d)
      .applyAxisAngle(V3(0, 1, 0), -ROT)
      .normalize()
    if (Math.abs(s.x) < 0.02) s.x = 0.02
    u.uSunD.value.copy(s)
    const k = (1 - ss(0.35, 0.68, c)) * ss(0.04, 0.22, el) * 5.5 * q,
      w = ss(0.05, 0.5, el)
    u.uSunC.value.set(1, 0.74 + 0.2 * w, 0.46 + 0.4 * w).multiplyScalar(k)
    const A = u.uDay.value,
      B = u.uLamp.value,
      F = this.flr || [1.1, 1, 0.8]
    CABL.uInA.value.set(A.x * 0.62 + B.x * F[0] * 0.62, A.y * 0.62 + B.y * F[1] * 0.62, A.z * 0.62 + B.z * F[2] * 0.62)
    for (const n of ['uInN', 'uInP']) CABL[n].value.set(B.x * F[0], B.y * F[1], B.z * F[2]).multiplyScalar(0.55)
    CABL.uInX.value.set(Math.cos(ROT), 0, -Math.sin(ROT))
    U.uWB.value.set(0, 0, 0)
  }
  // ---- the player
  hit(p, r) {
    const W = this.H.walls
    for (let k = 0; k < 2; k++)
      for (const w of W) {
        if (p.x < w[0] - r || p.x > w[2] + r || p.z < w[1] - r || p.z > w[3] + r) continue
        const qx = clamp(p.x, w[0], w[2]),
          qz = clamp(p.z, w[1], w[3]),
          dx = p.x - qx,
          dz = p.z - qz,
          d = Math.hypot(dx, dz)
        if (d >= r) continue
        if (d > 1e-4) {
          p.x = qx + (dx / d) * r
          p.z = qz + (dz / d) * r
        } else {
          const a = p.x - w[0],
            b = w[2] - p.x,
            c = p.z - w[1],
            e = w[3] - p.z,
            m = Math.min(a, b, c, e)
          if (m === a) p.x = w[0] - r
          else if (m === b) p.x = w[2] + r
          else if (m === c) p.z = w[1] - r
          else p.z = w[3] + r
        }
      }
    p.x = clamp(p.x, -2.6, 2.6)
    p.z = clamp(p.z, 0.35, LEN - 0.35)
  }
  // photo mode: a camera of its own, in the aisle and over the counters, not through walls and people
  roam(q, x, y, z, c0, range) {
    const c = Math.cos(ROT),
      s = Math.sin(ROT),
      l = q.clone().applyMatrix4(this.im),
      n = { x: clamp(l.x + x * c - z * s, -2.6, 2.6), z: clamp(l.z + x * s + z * c, 0.35, LEN - 0.35) },
      h = clamp(q.y + y, Y0 + 0.3, Y0 + 6.2)
    if (h < Y0 + 2.2) this.hit(n, 0.2)
    const w = this.world(n.x, n.z)
    if (Math.hypot(w.x - c0.x, w.z - c0.z) < range) q.set(w.x, h, w.z)
  }
  move(dt) {
    if (this.S.photo?.on) {
      this.S.photo.cam()
      this.camera.updateMatrixWorld(true)
      return
    }
    const S = this.S,
      K = this.K,
      I = this.input,
      p = this.lp,
      an = Math.hypot(I.x, I.y),
      pad = an > 0.2,
      f = pad ? -I.y : (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0),
      s = pad ? I.x : (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0),
      l = Math.hypot(f, s) || 1,
      on = (f || s) && S.play,
      top = K.ShiftLeft || K.ShiftRight ? 3.6 : pad ? 0.6 + 1.5 * Math.min(1, an) : 1.75
    S.speed += ((on ? top : 0) - S.speed) * Math.min(1, dt * (on ? 5.5 : 8))
    const y = S.yaw - ROT
    if (on) {
      this.mx = (-Math.sin(y) * f + Math.cos(y) * s) / l
      this.mz = (-Math.cos(y) * f - Math.sin(y) * s) / l
      S.face = Math.atan2(-this.mx, -this.mz) + ROT
    }
    const ox = p.x,
      oz = p.z
    p.x += (this.mx || 0) * S.speed * dt
    p.z += (this.mz || 0) * S.speed * dt
    this.hit(p, 0.27)
    for (const c of this.P?.live || []) {
      const dx = p.x - c.lx,
        dz = p.z - c.lz,
        d = Math.hypot(dx, dz)
      if (d < 0.5 && d > 1e-3) {
        p.x += (dx / d) * (0.5 - d)
        p.z += (dz / d) * (0.5 - d)
      }
    }
    const pp = S.ph,
      m = Math.hypot(p.x - ox, p.z - oz)
    S.ph += (Math.min(S.speed * dt, m) * Math.PI) / (0.72 + 0.16 * S.speed)
    if (Math.floor(S.ph / Math.PI) !== Math.floor(pp / Math.PI) && S.speed > 0.5) this.step()
    this.world(p.x, p.z, S.p)
    S.on = true
    S.vy = 0
    const C = this.camera,
      b = Math.min(1, S.speed / 5),
      cp = Math.cos(S.pitch)
    if (!S.cam) C.position.set(S.p.x, Y0 + 1.66 + Math.abs(Math.sin(S.ph)) * 0.03 * b, S.p.z)
    else {
      let d = 2.7
      const sx = Math.cos(y) * 0.35,
        sz = -Math.sin(y) * 0.35,
        dx = Math.sin(y) * cp,
        dz = Math.cos(y) * cp
      if (dx > 0) d = Math.min(d, (2.1 - p.x - sx) / dx)
      if (dx < 0) d = Math.min(d, (-2.1 - p.x - sx) / dx)
      if (dz > 0) d = Math.min(d, (LEN - 0.3 - p.z - sz) / dz)
      if (dz < 0) d = Math.min(d, (0.3 - p.z - sz) / dz)
      d = Math.max(0.4, d)
      const q = this.world(p.x + sx + dx * d, p.z + sz + dz * d)
      C.position.set(q.x, Y0 + Math.max(0.3, 1.62 - Math.sin(S.pitch) * d), q.z)
    }
    C.rotation.set(S.pitch, S.yaw, 0, 'YXZ')
    if (Math.abs(C.fov - 62) > 0.05) {
      C.fov = 62
      C.updateProjectionMatrix()
    }
    C.updateMatrixWorld(true)
  }
  step() {
    const s = this.sound,
      run = this.S.speed > 2.6 ? 'run' : 'walk',
      b = s.idx?.footsteps?.takes?.stone?.[run]
    if (!s.x) return
    if (b?.length && s.buf('footsteps')) {
      const [off, dur] = b[(Math.random() * b.length) | 0]
      s.shot('footsteps', 0.3 + Math.random() * 0.06, { off, dur, rate: 0.95 + Math.random() * 0.1 })
    } else s.step(0)
  }
  // murmur of a big room from what is already there: a low bed, now and then a cup, a knife on a board, a till
  noise(dt) {
    const s = this.sound
    if (!s.x) return
    const at = this.S.p,
      g = (this.gy ||= this.W.ground(at.x, at.z) + 1.6)
    s.update({
      high: 0,
      wind: 0,
      water: 0,
      rain: this.S.weather === 2 && !this.S.snow ? 0.22 : 0,
      drive: false,
      v: 0,
      thr: 0,
      S: this.S,
      dt,
      pos: { x: at.x, y: g, z: at.z },
      yaw: this.S.yaw,
      pitch: this.S.pitch,
      hour: 12,
      snow: 1,
      mode: 'walk',
      W: this.W,
      traffic: (this.quiet ||= { cars: [], trams: [], parked: [], ride: { deaf: 0.1 }, near: [] })
    })
    s.loop('hallbed', 'road_traffic', 0.16, { cut: 420, fade: 1.2, rate: 0.7 })
    if ((this.nt = (this.nt ?? 1) - dt) < 0) {
      this.nt = 0.5 + Math.random() * 2.2
      const r = Math.random(),
        v = 0.35 + Math.random() * 0.65
      if (r < 0.45) s.bell(0.0035 * v, [2100 + Math.random() * 1900, 4300 + Math.random() * 900])
      else if (r < 0.85) s.thump(0.05 * v, 180 + Math.random() * 500, 0.07 + Math.random() * 0.06)
      else s.bell(0.0025, [1560, 2340])
    }
  }
  // ---- offers
  offer() {
    const p = this.lp,
      S = this.S,
      y = S.yaw - ROT,
      fx = -Math.sin(y),
      to = Math.cos(y),
      door = Math.abs(p.x) < 1.9
    if (door && to > 0.6 && p.z < 2.0) return { t: 'hall', out: 0, s: 'go out to Hämeenkatu' }
    if (door && to < -0.6 && p.z > LEN - 2.4) return { t: 'hall', out: 1, s: 'go out to Hallituskatu' }
    let b = null,
      bd = 2.1
    for (const o of this.H.spots) {
      const d = Math.hypot((o.x - p.x) * 0.7, o.z - p.z)
      if (d < bd && fx * o.s > 0.25) {
        bd = d
        b = o
      }
    }
    if (!b) return null
    const w = WARES[b.id]
    return {
      t: 'hall',
      o: b,
      s:
        b.id === 'sausage' && (this.job.st === 1 || (this.fed && !this.job.st))
          ? 'take a hot one along for delivery'
          : w[0] + (prices[b.id] ? ' · ' + euros(prices[b.id]) : '')
    }
  }
  use(n) {
    if (n.out !== undefined) return this.exit(n.out)
    const w = WARES[n.o.id],
      s = this.sound
    if (n.o.id === 'sausage') {
      if (this.job.st === 1 || (this.fed && !this.job.st)) {
        this.fed = false
        this.job.n = 0
        this.job.next()
        this.toast(
          'Mustamakkara run',
          `A hot packet for ${this.job.name}. The clock starts when you step outside.`,
          7000
        )
        s.x && s.bell(0.06, [880, 1320])
        return
      }
      if (!this.money.buy(n.o.id)) return
      this.fed = !this.job.st
      this.toast(w[1], w[2] + (this.fed ? ` Press ${key('E')} again to take one along for a delivery.` : ''), 7000)
    } else if (this.money.buy(n.o.id)) this.toast(w[1], w[2], 5200)
    else return
    if (s.x) {
      s.thump(0.12, 420, 0.09)
      s.bell(0.03, [1318, 1760])
    }
  }
  // ---- one frame
  frame(dt) {
    const r = this.renderer,
      u = this.u,
      C = this.camera,
      S = this.S
    this.t += dt
    this.move(dt)
    this.day(dt, S.photo?.on)
    this.crowdMove(dt)
    u.uEye.value.copy(C.position).applyMatrix4(this.im)
    r.toneMappingExposure = this.exp ?? 1
    U.uTn.value = 0
    this.bloom.enabled = true
    this.bloom.threshold = 1.5
    this.bloom.strength = 0.22
    if (this.grade.uniforms.k) this.grade.uniforms.k.value = 0.24
    const g = this.grade.uniforms
    if (g.t) g.t.value = S.time % 10
    if (g.sun) g.sun.value.w = 0
    const cars = this.crowd.cars
    cars.begin()
    if (this.crowd.folk.on) this.crowd.folk.draw(dt)
    if (cars.on) cars.flush(0)
    this.noise(dt)
    r.info.reset()
    r.shadowMap.needsUpdate = false
    if (this.rt) {
      const m = this.mc
      m.copy(C, false)
      m.position.y = 2 * Y0 - C.position.y
      m.rotation.set(-C.rotation.x, C.rotation.y, -C.rotation.z, 'YXZ')
      m.updateMatrixWorld(true)
      u.uMM.value
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(m.projectionMatrix)
        .multiply(m.matrixWorldInverse)
      u.tM.value = u.tN.value
      u.uMir.value = 0
      const tm = r.toneMapping
      r.toneMapping = THREE.NoToneMapping
      r.setRenderTarget(this.rt)
      r.clear()
      r.render(this.scene, m)
      r.setRenderTarget(null)
      r.toneMapping = tm
      u.tM.value = this.rt.texture
      u.uMir.value = 1
    }
    this.comp.render(dt)
  }
}
;(void KIND, NB, BAY)
