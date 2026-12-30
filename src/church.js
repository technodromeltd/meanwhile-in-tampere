// Inside Tampere Cathedral (Tuomiokirkko, Lars Sonck 1907): one room with baked light, far below the ground under its real place. Loaded by hallgate.js when somebody comes near.
import * as THREE from 'three'
import { photo, prime } from './texgpu.js'
import { pause } from './gpuq.js'
import { warm } from './warm.js'
import { build, front, WIN, HX, GY, SWX, WX } from './churchgeo.js'
import { CABL } from './people3d.js'
import { U } from './shared.js'
import { FROST } from './frost.js'

const Y0 = -260,
  ROT = Math.PI / 2 + 0.15033,
  DIR = import.meta.env.BASE_URL + 'photo/church/' // depth, direction of the real building: the altar stands in the east
const V3 = (x, y, z) => new THREE.Vector3(x, y, z),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  ss = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  },
  f2 = (v) => v.toFixed(3),
  v3 = (a) => `vec3(${a.map(f2).join(',')})`
const WL = Object.values(WIN)
// ---- what a glossy thing sees of the room: its windows and lamps stand where they are
const ENV = (AT) => `
uniform vec3 uDay,uLamp,uSky;
vec3 win(vec3 p,vec3 r,vec3 c,vec3 d,float R,vec3 k,float w){ float q=dot(r,d); if(q>-.02) return vec3(0.); float t=dot(c-p,d)/q; if(t<0.) return vec3(0.); float l=length(p+r*t-c),s=R+w*t*.55; return k*(1.-smoothstep(R*.8,R*.8+w*t*1.1+.12,l))*R*R/(s*s); }
vec3 room(vec3 p, vec3 r, float w){
  vec3 warm=uLamp*vec3(1.,.78,.52), c=mix(warm*.06+uDay*.05,warm*.10+uDay*.16,smoothstep(-.1,.6,r.y)), s=vec3(0.);
  ${WL.map((q) => {
    const a = AT[q.n].slice(4, 7),
      g = (a[0] + a[1] + a[2]) / 3
    return `s+=win(p,r,${v3(q.p)},${v3(q.d)},${f2(q.r)},${v3(a.map((v) => (v / g) * 0.5 + 0.5))},w);`
  }).join('\n  ')}
  if(abs(r.x)>.02){ float X=${f2(WX)}*sign(r.x), t=(X-p.x)/r.x; vec3 q=p+r*t; float b=.06+w*t*.3; s+=.55*smoothstep(1.35-b,1.35+b,q.y)*(1.-smoothstep(2.6-b,2.6+b,q.y))*smoothstep(11.5,12.5,q.z)*(1.-smoothstep(30.,31.,q.z))*(.35+.65*smoothstep(.2,.4+b,abs(fract(q.z/1.6)-.5)))/(1.+w*t*.5); }
  c+=s*uSky*3.;
  if(r.y>.03){ float t=(7.1-p.y)/r.y; if(t>0.){ vec2 q=p.xz+r.xz*t-vec2(0.,27.6); float e=.16+w*t*.5; c+=warm*3.*exp(-pow((length(q)-1.35)/e,2.))*.2/(e); } }
  if(abs(p.y-1.95)<2.5){ float e=exp(-pow((p.y+r.y*3.5-1.95)/(.25+w*2.),2.)); c+=warm*.22*e; }
  return c; }`
const VERT = `attribute vec4 col; attribute vec2 lm; varying vec3 vP,vN; varying vec2 vU,vL; varying vec3 vC; varying float vK;
void main(){ vP=position; vN=normal; vU=uv; vL=lm; vC=col.rgb*col.rgb; vK=floor(col.a*255./16.+.5); vec4 m=modelViewMatrix*vec4(position,1.);
#ifdef PHOTO
 m.xyz*=1.-min(.5,.05/length(m.xyz)); // paintings and painted bands lie on a wall: five centimetres nearer to the eye, so the wall never shows through
#endif
 gl_Position=projectionMatrix*m; }`
const HEAD = (AT) => {
  const uv = (n) => {
    const q = AT[n]
    return `vec4(${q
      .slice(0, 4)
      .map((v) => v.toFixed(5))
      .join(',')})`
  }
  return `varying vec3 vP,vN; varying vec2 vU,vL; varying vec3 vC; varying float vK; uniform sampler2D tD,tL,tN,tA; uniform vec3 uEye,uSunD,uSunC,uSc; uniform vec4 uP[8];
${ENV(AT)}
vec3 baked(){ if(vL.x<0.) return uDay*.35+uLamp*vec3(1.,.7,.42)*.35; vec3 d=texture2D(tD,vL).rgb,l=texture2D(tL,vL).rgb; l*=l; l=mix(vec3(dot(l,vec3(.3,.6,.1))),l,.86); return d*d*uSc.x*uDay+l*uSc.y*uLamp; }
// the sun through a coloured window: its picture on whatever stands in the way
vec3 beam(vec3 p,vec3 c,vec3 d,float R,float H,vec4 q){ float k=dot(uSunD,d); if(k>-.05) return vec3(0.); float t=dot(c-p,d)/k; if(t<.05) return vec3(0.); vec3 h=p+uSunD*t-c; vec2 u=vec2(d.x!=0.?h.z*d.x:-h.x*d.z,h.y)*vec2(1.,1.); float w=.05+t*.010, m=1.-smoothstep(R-w,R+w,H>0.?max(abs(u.x),max(-u.y,length(vec2(u.x*1.05,max(u.y+.6,0.)*.86)))):length(u)); if(m<=0.) return vec3(0.);
  if(p.y<${f2(GY + 0.1)}){ vec3 g=p+uSunD*((${f2(GY + 0.1)}-p.y)/uSunD.y); if(abs(g.x)>7.9||g.z>35.3||g.z<24.75-sqrt(87.4-min(57.8,g.x*g.x))) return vec3(0.); }
  if(d.x!=0.&&abs(p.x)<${f2(HX)}){ float s=sign(c.x),a=(${f2(HX)}*s-p.x)/uSunD.x; vec3 g=p+uSunD*a; if(g.y<4.85||g.z<${f2(20.1)}&&c.z>20.||g.z>35.1) return vec3(0.); float zz=abs(g.z-27.6); if(c.z>20.&&g.y>6.4+7.8*sqrt(max(0.,1.-zz*zz/56.))) return vec3(0.); if(c.z<20.&&(g.z<8.7||g.y>11.3)) return vec3(0.); }
  for(int i=0;i<2;i++){ vec2 b=vec2(i==0?${f2(HX)}:-${f2(HX)},19.4)-p.xz,e=normalize(uSunD.xz); float a=dot(b,e); if(a>.9) m*=smoothstep(.72,.80+a*.008,abs(b.x*e.y-b.y*e.x)); }
  vec2 x=q.xy+(vec2(u.x,-u.y)/(H>0.?vec2(R*2.,H*2.):vec2(R*2.))+.5)*(q.zw-q.xy); vec3 g=pow(textureLod(tA,x,2.4+t*.10).rgb,vec3(2.)); return (g*1.5+.06)*m; }
vec3 sunny(vec3 p){ if(uSunC.r<=0.||uSunD.y<.03) return vec3(0.); vec3 s=vec3(0.); ${['alt', 'org', 'dove', 's']
    .map((k) => {
      const w = WIN[k]
      return `s+=beam(p,${v3(w.p)},${v3(w.d)},${f2(w.r)},${f2(w.h || 0)},${uv(w.n)});`
    })
    .join(' ')} return s; }
`
}
const SOLID = (AT) => `${HEAD(AT)}
float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){ vec3 N=normalize(vN), V=normalize(uEye-vP), c=vC; vec2 u=vU; float g=.06, rough=.5, ao=1.; vec3 L=baked(); vec2 w2=abs(N.y)>.6?vP.xz:abs(N.x)>abs(N.z)?vec2(vP.z,vP.y):vec2(vP.x+7.3,vP.y); vec3 n3=texture2D(tN,w2*.23).rgb, n1=texture2D(tN,w2*2.1).rgb; int k=int(vK+.5);
if(N.y>.7) for(int i=0;i<8;i++){ if(abs(uP[i].y-vP.y)<.3){ vec2 q=vP.xz-uP[i].xz; float e=dot(q,q); ao*=1.-uP[i].w*(.50*exp(-e*14.)+.28*exp(-e*3.2)); } } // people stand on the floor: the light under and round them
#ifdef PHOTO
  c=pow(texture2D(tA,u).rgb,vec3(2.2)); c*=.90+.2*n1.r; if(k==5){ c*=vec3(.50,.40,.29); g=.34; rough=.2; } else if(k==1) c*=.75+.5*texture2D(tN,w2*5.).r; else c*=.94+.12*n3.b;
#else
  if(k==0){ float b=texture2D(tN,w2*.09+.3).b; c*=.72+.34*n3.b+.22*b; c*=.90+.20*n1.r; c=mix(c,c*vec3(.92,.94,1.0),b); N=normalize(N+(texture2D(tN,w2*3.7).rbr-.5)*.09); g=.03; }
  else if(k==1||k==2){ vec3 s=texture2D(tN,w2*5.3).rgb,s2=texture2D(tN,w2.yx*9.1+.37).rgb; float q=s.r*.6+s2.r*.4; c*=.60+.42*smoothstep(.18,.80,q); c=mix(c,c*vec3(1.10,.97,.86),.35+n3.b*.6); c*=.86+.2*n3.r; g=.05; rough=.6; N=normalize(N+(s.rbr-.5)*.10);
    if(k==2){ float y=u.y/.92,r=floor(y),f=fwidth(y),e=abs(fract(y)-.5); float j=smoothstep(.5-.012-f,.5-.004,e); float x=u.x/1.9+r*.5,fx=fwidth(x); j=max(j,smoothstep(.5-.006-fx,.5-.002,abs(fract(x)-.5))*step(fx,.2)); c*=.92+.14*h1(vec2(r,floor(x+.5))); c*=1.-j*.55; } }
  else if(k==3){ float y=vP.y,h=vP.x+vP.z,z=abs(fract(h*5.)-.5); vec3 lo=vec3(.046,.046,.0185),hi=vec3(.150,.112,.066); c=mix(lo,hi,smoothstep(1.74,1.75,y)); float bd=smoothstep(1.70,1.71,y)*(1.-smoothstep(1.80,1.81,y)); c=mix(c,vec3(.034,.031,.013),bd*step(.2+(y-1.70)*1.5,z)); c*=.78+.30*n3.b+.14*n1.r; g=.05; }
  else if(k==4){ c*=.80+.25*texture2D(tN,w2.yx*1.1).g; g=.7; rough=.16+.2*n3.b; }
  else if(k==5){ float w=texture2D(tN,vec2(u.y*3.3,u.x*.21).yx).g+texture2D(tN,vec2(u.x*.6,u.y*9.)).g*.5; c*=.52+.62*w; c*=.85+.3*n3.r; g=.62; rough=.10+.10*n3.r+.05*n1.b; N=normalize(N+(n3.rbr-.5)*.03); }
  else if(k==9){ vec2 q=vP.xz/.33,i=floor(q),f=fwidth(q),e=abs(fract(q)-.5); float gr=max(smoothstep(.5-.012-f.x,.5-.006,e.x)*min(1.,.04/f.x),smoothstep(.5-.012-f.y,.5-.006,e.y)*min(1.,.04/f.y)),t=h1(i); c*=.84+.26*t; c*=.8+.4*n3.b; c=mix(c,c*.66,gr); g=1.1*(1.-gr*.7); rough=.09+.035*n3.r; N=normalize(N+vec3(t-.5,0.,h1(i+3.)-.5)*.007); }
  else if(k==10){ float s=texture2D(tN,vP.xz*11.).r; c*=.62+.7*s; c*=.85+.3*n3.b; g=0.; }
#endif
  { float y=dot(L,vec3(.3,.55,.15)); L*=.36+1.25*y/(y+.45); L*=mix(1.,.58,smoothstep(6.5,14.,vP.y)); } L=min(L,vec3(.8))+max(L-.8,0.)/(1.+max(L-.8,0.)*.7); float sd=max(dot(N,uSunD),0.); vec3 sv=sd>0.?sunny(vP+vN*.02):vec3(0.); L*=ao; L+=uSunC*sv*sd;
  vec3 o=c*L; float nv=max(dot(N,V),0.), F=(.04+.96*pow(1.-nv,5.))*(1.-rough*.6); vec3 R=reflect(-V,N); float occ=clamp(dot(L,vec3(.6)),.18,1.1); if(k==9||k==5) occ=occ*.7+.30;
  if(k==4){ o=c*L*.4+c*1.9*room(vP,R,rough)*g*clamp(occ,.4,1.); }
  else if(g>0.) o+=room(vP,R,rough)*F*g*3.4*occ;
  gl_FragColor=vec4(o,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const GLOW = (AT) => `${HEAD(AT)}
uniform float uNt;
void main(){ vec3 c; int k=int(vK+.5); if(k==1||k==2){ vec3 t=pow(texture2D(tA,vU).rgb,vec3(2.2)); if(k==1) t=t*.9+t*t*.7; vec3 V=normalize(vP-uEye); float s=max(0.,dot(V,uSunD)); c=t*(uSky*(k==1?2.3:2.9)*mix(.50,1.,smoothstep(4.,17.,distance(uEye,vP)))+uSunC*(.10+1.3*pow(s,24.)))+t*uLamp*.012; }
  else c=vC*vec3(1.,.90,.66)*uLamp*(7.+5.*max(0.,dot(normalize(vN),normalize(uEye-vP))));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const TEXT = {
  // places with a text: line of the prompt, heading, text
  altar: [
    'look at the altar painting',
    'Resurrection (Ylösnousemus)',
    'Magnus Enckell painted the altar fresco in 1907. People of all ages rise from their graves and walk together towards the light.'
  ],
  angel: [
    'look at The Wounded Angel',
    'The Wounded Angel (Haavoittunut enkeli)',
    'Hugo Simberg. Two boys carry an angel with a bandaged forehead and a hurt wing. The first version of 1903 hangs in the Ateneum in Helsinki. Here factory chimneys stand behind the water.'
  ],
  garden: [
    'look at The Garden of Death',
    'The Garden of Death (Kuoleman puutarha)',
    'Hugo Simberg. Skeletons in black cloaks tend their plants with great care. Simberg called it the place where the dead go before they come to heaven.'
  ],
  boys: [
    'look at the garland bearers',
    'The Garland Bearers (Köynnöksenkantajat)',
    'Hugo Simberg. Twelve boys carry a heavy garland of leaves, thorns and roses along the whole front of the gallery: the load of life, which everybody carries in his own way.'
  ],
  snake: [
    'look up into the vault',
    'The snake in the vault',
    'A snake on red ground looks down from the highest point of the church, in the middle of a ring of wings. In 1907 many people thought it did not belong there.'
  ],
  pulpit: [
    'look at the pulpit',
    'Saarnatuoli',
    'The pulpit stands on a foot of granite. Carved birds sit among branches all round it.'
  ],
  organ: [
    'look at the organ',
    'Urut',
    'The pipes stand in front of the great west window, where a yellow sun shines in the glass.'
  ],
  pelican: [
    'look at the window',
    'The pelican',
    'Stained glass after Hugo Simberg. The pelican feeds its young with its own blood, an old picture of sacrifice.'
  ],
  dove: [
    'look at the window',
    'The dove',
    'Stained glass after Hugo Simberg. A white dove in a burning sun, with blue glass all round.'
  ]
}

const LOOK = {
  altar: [0, 1],
  angel: [0, 1],
  garden: [0, 1],
  organ: [0, -1],
  pelican: [1, 0],
  dove: [-1, 0],
  pulpit: [0.3, 0.95]
}
export class Church {
  constructor(o) {
    Object.assign(this, o)
    this.g = new THREE.Group()
    this.g.name = 'church'
    this.g.rotation.y = ROT
    this.g.position.copy(this.org).setY(Y0)
    this.g.visible = false
    this.g.updateMatrixWorld(true)
    this.im = this.g.matrixWorld.clone().invert()
    this.lp = { x: 0, z: 7, l: 0 }
    this.scene.add(this.g)
  }
  async load() {
    const low = this.low,
      r = this.renderer,
      tx = (n, mip) => photo(r, DIR + n, 0, 0, mip ? { an: low ? 2 : 8 } : { plain: true, lv: 1 }),
      js = (n) => fetch(DIR + n).then((q) => q.json())
    const [AT, J, tD, tL, tA] = await Promise.all([
      js('art.json'),
      js('light.json'),
      tx('day.webp'),
      tx('lamp.webp'),
      tx('art.webp', 1)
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
    this.flr = J.lamp_floor
    const u = (this.u = {
      tD: { value: tD },
      tL: { value: tL },
      tN: { value: tN },
      tA: { value: tA },
      uEye: { value: V3(0, 0, 0) },
      uSunD: { value: V3(0, 1, 0) },
      uSunC: { value: V3(0, 0, 0) },
      uDay: { value: V3(1, 1, 1) },
      uLamp: { value: V3(1, 1, 1) },
      uSky: { value: V3(1, 1, 1) },
      uSc: { value: V3(J.day, J.lamp, 1) },
      uNt: { value: 0 },
      uP: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -9, 0, 0)) }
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
        g.boundingSphere = new THREE.Sphere(V3(0, 8, 22), 40)
        return g
      }
    const add = (n, m) => {
      const o = new THREE.Mesh(geo(H.M[n]), m)
      o.frustumCulled = false
      o.name = 'church ' + n
      this.g.add(o)
    }
    await pause()
    add('paint', mat(SOLID(AT)))
    await pause()
    add('photo', mat(SOLID(AT), { defines: { PHOTO: 1 } }))
    add('glow', mat(GLOW(AT)))
    await pause()
    r.initTexture(tN)
    await prime(r, this.g.children)
    await warm(r, this.scene, this.camera, this.g)
    H.M = null
    return this
  }
  world(x, z, o = V3(0, 0, 0)) {
    return o.set(x, 0, z).applyMatrix4(this.g.matrixWorld)
  }
  // ---- somebody comes in through the main door
  enter() {
    const S = this.S,
      sc = this.scene
    this.lp = { x: 0, z: 6.0, l: 0 }
    S.yaw = ROT + Math.PI
    S.pitch = 0.06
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
      a.aoRadius = 0.8
      a.intensity = 2.0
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
  // ---- people: some sit in the pews, some stand before the paintings, a few walk slowly up and down the aisle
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
        const odd = () => c.kid || (c.w4 && (c.w4[1][0] & 4 || (!this.S.snow && c.w4[1][0] & 66048)))
        /* no dark glasses, caps or umbrellas in church */ for (let k = 0; k < 24 && odd(); k++)
          F.look(c, near.slice(-10))
        near.push(c)
        c.e_[1][3] = 1
        c.w = c.s
        return c
      }
    let seed = 1907
    const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      rows = this.H.rows.filter((q) => q[1] > 14),
      seats = [
        [-1, 0.55],
        [-1, 1.25],
        [1, 1.1],
        [1, 3.4],
        [-1, 3.0],
        [1, 0.6],
        [-1, 4.3],
        [1, 2.2],
        [1, 2.9],
        [-1, 0.8],
        [1, 4.4],
        [-1, 2.1],
        [1, 1.5]
      ]
    seats.slice(0, this.low ? 6 : 13).forEach(([s, l], i) => {
      const Q = rows.filter((q) => q[0] === s && q[2] < 2),
        q = Q[Math.floor((((i * 7) % 13) / 13) * Q.length)]
      if (q && q[2] + l < q[3] - 0.3) act.push(mk(s * (q[2] + l), q[1] + 0.15, Math.PI, 0.02, 'sit'))
    })
    for (const [x, z, a, y] of [
      [-2.6, 33.75, Math.PI - 0.1, 0],
      [-3.3, 33.8, Math.PI - 0.2, 0],
      [-9.6, 33.6, Math.PI - 0.25, GY],
      [9.5, 32.7, Math.PI + 0.2, GY],
      [1.5, 6.4, Math.PI * 0.9, 0]
    ].slice(0, this.low ? 2 : 5)) {
      act.push(mk(x, z, a, y, 'wait'))
      ;(y ? this.H.W1 : this.H.W0).push([x - 0.2, z - 0.2, x + 0.2, z + 0.2])
    }
    void R
    for (let i = 0; i < (this.low ? 1 : 2); i++) {
      const d = i % 2 ? 1 : -1,
        c = mk(d * 0.5, 17 + i * 6, 0, 0, 'walk')
      c.d = d
      c.v = 0.62 + i * 0.08
      c.ox = c.lx
      c.ph = Math.random()
      c.mv = 1
      const K = F.clip[c.av.g]
      c.k = K.stroll || K.walk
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
    for (const l of [P.live, P.act]) for (const c of l) if (c.w4 && c.w4[1][0] & 4) c.w4[1][0] &= ~4194308 // no dark glasses, also after a change of season
    for (const c of P.live) {
      const dx = me.x - c.lx,
        dz = (me.z - c.lz) * c.d,
        mine = me.l === 0,
        block = mine && dz > 0 && dz < 1.1 && Math.abs(dx) < 0.45
      let sx = 0
      if (mine && dz > 0 && dz < 2.6 && Math.abs(dx) < 0.6) sx -= Math.sign(dx || 1) * 0.5
      sx += (c.ox - c.lx) * 0.4
      const v = block ? 0 : c.v
      c.mv += ((v ? 1 : 0) - c.mv) * Math.min(1, dt * 5)
      c.lz += c.d * v * dt
      c.lx = clamp(c.lx + sx * dt * (v ? 1 : 0), -0.8, 0.8)
      if (c.lz > 33 || c.lz < 6.5) {
        c.d = c.lz < 6.5 ? 1 : -1
        c.ox = c.d * 0.5
      }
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
      lvl = up * (1 - 0.42 * dull) * (S.snow ? 1.12 : 1) + 0.004,
      blue = (1 - ss(-0.02, 0.3, el)) * (1 - dull * 0.35),
      sky = [0.88 - 0.34 * blue + 0.08 * dull, 0.95 - 0.18 * blue + 0.02 * dull, 1.06 + 0.16 * blue - 0.05 * dull]
    const D = lvl * (this.kD ?? 0.55),
      Lm = this.kL ?? 0.55,
      E = (this.kE ?? 0.5) / (0.42 + 0.55 * D + 0.55 * Lm),
      q = (this.E = this.E === undefined || now ? E : this.E + (E - this.E) * Math.min(1, dt * 1.5))
    u.uDay.value.set(sky[0], sky[1], sky[2]).multiplyScalar(D * q)
    u.uLamp.value.set(1, 1, 1).multiplyScalar(Lm * q)
    u.uSky.value.set(sky[0], sky[1], sky[2]).multiplyScalar((0.01 + lvl * 1.6) * q)
    const s = this.sd || (this.sd = V3(0, 0, 0))
    s.copy(d)
      .applyAxisAngle(V3(0, 1, 0), -ROT)
      .normalize()
    if (Math.abs(s.x) < 0.02) s.x = 0.02
    u.uSunD.value.copy(s)
    const k = (1 - ss(0.35, 0.68, c)) * ss(0.04, 0.22, el) * (this.kS ?? 24) * q,
      w = ss(0.05, 0.5, el)
    u.uSunC.value.set(1, 0.74 + 0.2 * w, 0.46 + 0.4 * w).multiplyScalar(k)
    const A = u.uDay.value,
      B = u.uLamp.value,
      F = this.flr || [1.1, 1, 0.8]
    CABL.uInA.value.set(A.x * 1.0 + B.x * F[0], A.y * 1.0 + B.y * F[1], A.z * 1.0 + B.z * F[2] * 1.15)
    for (const n of ['uInN', 'uInP']) CABL[n].value.set(B.x * F[0], B.y * F[1], B.z * F[2]).multiplyScalar(0.5)
    CABL.uInX.value.set(Math.cos(ROT), 0, -Math.sin(ROT))
    U.uWB.value.set(0, 0, 0)
  }
  // ---- the player
  floor(p) {
    return p.l ? GY : Math.abs(p.x) < 7.2 && p.z > 34.2 ? (p.z > 34.9 ? 0.5 : p.z > 34.55 ? 0.34 : 0.17) : 0
  }
  hit(p, r) {
    for (let k = 0; k < 2; k++)
      for (const w of p.l ? this.H.W1 : this.H.W0) {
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
    if (p.l) {
      const s = Math.sign(p.x) || 1,
        a = Math.abs(p.x),
        f = front(p.x) - 0.5
      if (a < 8.5 && p.z > f) {
        if (p.z > 20.3 || a > 7.9) p.x = s * 8.5
        else p.z = f
      }
      p.x = clamp(p.x, p.z > 21 && p.x < 0 ? SWX + 0.4 : -WX + 0.4, WX - 0.4)
      p.z = clamp(p.z, 8.4, 35.25)
    } else {
      p.x = clamp(p.x, -WX + 0.35, WX - 0.35)
      p.z = clamp(p.z, 5.4, Math.abs(p.x) < 5 ? 39 : 35.3)
    }
  }
  // photo mode: a camera of its own, through the nave, under and over the galleries, not through walls and pews
  roam(q, x, y, z, c0, range) {
    const c = Math.cos(ROT),
      s = Math.sin(ROT),
      l = q.clone().applyMatrix4(this.im),
      g = (u, v) => Math.abs(u) > 7.9 || v < front(u),
      n = { x: clamp(l.x + x * c - z * s, -WX + 0.4, WX - 0.4), z: clamp(l.z + x * s + z * c, 0.5, 35.2), l: 0 }
    let h = q.y + y - Y0
    if (g(n.x, n.z)) {
      const now = q.y - Y0
      if (now < GY - 0.5) h = clamp(h, 0.3, GY - 0.55)
      else if (now > GY + 0.35) {
        h = clamp(h, GY + 0.4, GY + 3)
        n.l = 1
      } else {
        n.x = l.x
        n.z = l.z
      }
    } else h = clamp(h, 0.3, GY + 4.2)
    if (h - (n.l ? GY : 0) < 1.9) this.hit(n, 0.2)
    const w = this.world(n.x, n.z)
    if (Math.hypot(w.x - c0.x, w.z - c0.z) < range) q.set(w.x, Y0 + h, w.z)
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
      top = K.ShiftLeft || K.ShiftRight ? 3.4 : pad ? 0.6 + 1.4 * Math.min(1, an) : 1.6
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
    this.hit(p, 0.24)
    if (!p.l)
      for (const c of this.P?.live || []) {
        const dx = p.x - c.lx,
          dz = p.z - c.lz,
          d = Math.hypot(dx, dz)
        if (d < 0.5 && d > 1e-3) {
          p.x += (dx / d) * (0.5 - d)
          p.z += (dz / d) * (0.5 - d)
        }
      }
    const h = this.floor(p)
    this.fy =
      this.fy === undefined || !dt || Math.abs(this.fy - h) > 1.2 ? h : this.fy + (h - this.fy) * Math.min(1, dt * 9)
    const pp = S.ph,
      m = Math.hypot(p.x - ox, p.z - oz)
    S.ph += (Math.min(S.speed * dt, m) * Math.PI) / (0.72 + 0.16 * S.speed)
    if (Math.floor(S.ph / Math.PI) !== Math.floor(pp / Math.PI) && S.speed > 0.5) this.step()
    this.world(p.x, p.z, S.p)
    S.on = true
    S.vy = 0
    const C = this.camera,
      b = Math.min(1, S.speed / 5),
      cp = Math.cos(S.pitch),
      F = Y0 + this.fy
    if (!S.cam) C.position.set(S.p.x, F + 1.66 + Math.abs(Math.sin(S.ph)) * 0.03 * b, S.p.z)
    else {
      let d = 0.4
      const sx = Math.cos(y) * 0.35,
        sz = -Math.sin(y) * 0.35,
        dx = Math.sin(y) * cp,
        dz = Math.cos(y) * cp,
        H = (q) => 1.62 - Math.sin(S.pitch) * q
      for (let q = 0.4; q <= 2.8; q += 0.1) {
        const X = p.x + sx + dx * q,
          Z = p.z + sz + dz * q,
          Y = H(q)
        if (
          Math.abs(X) > WX - 0.3 ||
          (X < SWX + 0.3 && p.l && Z > 20) ||
          Z < (p.l ? 8.3 : 5.3) ||
          Z > (Math.abs(X) < 5 && !p.l ? 39.8 : 35.2)
        )
          break
        if (!p.l && Y > 2.75 && (Math.abs(X) > 7.8 || Z < front(X) + 0.1)) break
        if (Math.hypot(Math.abs(X) - HX, Z - 19.4) < 1.15) break
        d = q
      }
      const q = this.world(p.x + sx + dx * d, p.z + sz + dz * d)
      C.position.set(q.x, F + Math.max(0.3, H(d)), q.z)
    }
    C.rotation.set(S.pitch, S.yaw, 0, 'YXZ')
    const fov = this.fov ?? 62
    if (Math.abs(C.fov - fov) > 0.05) {
      C.fov = fov
      C.updateProjectionMatrix()
    }
    C.updateMatrixWorld(true)
    S.p.y = F
  }
  step() {
    const s = this.sound,
      run = this.S.speed > 2.6 ? 'run' : 'walk',
      b = s.idx?.footsteps?.takes?.stone?.[run]
    if (!s.x) return
    if (b?.length && s.buf('footsteps')) {
      const [off, dur] = b[(Math.random() * b.length) | 0]
      s.shot('footsteps', 0.24 + Math.random() * 0.05, { off, dur, rate: 0.9 + Math.random() * 0.1 })
    } else s.step(0)
  }
  // a big quiet room: hardly any hum, now and then a pew creaks
  noise(dt) {
    const s = this.sound
    if (!s.x) return
    const at = this.S.p,
      g = (this.gy ||= this.W.ground(at.x, at.z) + 1.6)
    s.update({
      high: 0,
      wind: 0,
      water: 0,
      rain: this.S.weather === 2 && !this.S.snow ? 0.12 : 0,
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
      traffic: (this.quiet ||= { cars: [], trams: [], parked: [], ride: { deaf: 0.05 }, near: [] })
    })
    s.loop('hallbed', 'road_traffic', 0.05, { cut: 220, fade: 1.6, rate: 0.6 })
    if ((this.nt = (this.nt ?? 3) - dt) < 0) {
      this.nt = 4 + Math.random() * 9
      s.thump(0.025 + Math.random() * 0.03, 130 + Math.random() * 260, 0.1 + Math.random() * 0.12)
    }
  }
  // ---- offers
  offer() {
    const p = this.lp,
      S = this.S,
      y = S.yaw - ROT,
      fx = -Math.sin(y),
      fz = -Math.cos(y)
    if (!p.l && Math.abs(p.x) < 3.4 && p.z < 7.0 && fz < 0.35)
      return { t: 'hall', out: 0, s: 'go out to Tuomiokirkonkatu' }
    let b = null,
      bd = 9
    for (const o of this.H.spots) {
      if ((o.l || 0) !== p.l) continue
      const d = Math.hypot(o.x - p.x, o.z - p.z),
        R = o.r || 1.5
      if (d < R && d / R < bd) {
        if ((o.id === 'up' || o.id === 'down') && fz > 0.4) continue
        {
          const w = LOOK[o.id]
          if (w && fx * w[0] + fz * w[1] < 0.25) continue
        }
        /* one has to look at it */ bd = d / R
        b = o
      }
    }
    if (!b) return null
    return {
      t: 'hall',
      o: b,
      s: b.id === 'up' ? 'climb the stairs to the gallery' : b.id === 'down' ? 'go down to the nave' : TEXT[b.id][0]
    }
  }
  use(n) {
    if (n.out !== undefined) return this.exit(n.out)
    const o = n.o,
      s = this.sound
    if (o.id === 'up' || o.id === 'down') {
      if (s.x) s.thump(0.25, 130, 0.22)
      return this.fade(() => {
        const l = o.id === 'up' ? 1 : 0
        this.lp = { x: o.s * (l ? 11.6 : 11.2), z: l ? 9.4 : 6.6, l }
        this.S.yaw = ROT + Math.PI + (l ? o.s * 0.45 : 0)
        this.S.pitch = l ? 0.02 : 0
        this.move(0)
      })
    }
    const w = TEXT[o.id]
    this.toast(w[1], w[2], 9000)
  }
  // where people stand, for their shadow on the floor: the player when he sees himself, the walkers and those who stand
  feet() {
    const a = this.u.uP.value,
      q = this.lp
    let k = 0
    if (this.S.cam) a[k++].set(q.x, this.fy, q.z, 1)
    if (this.P)
      for (const l of [this.P.live, this.P.act])
        for (const c of l) if (k < 8 && c.clip !== 'sit') a[k++].set(c.lx, c.y - Y0, c.lz, 1)
    while (k < 8) a[k++].w = 0
  }
  // ---- one frame
  frame(dt) {
    const r = this.renderer,
      u = this.u,
      C = this.camera,
      S = this.S
    this.move(dt)
    this.day(dt, S.photo?.on)
    this.crowdMove(dt)
    u.uEye.value.copy(C.position).applyMatrix4(this.im)
    this.feet()
    r.toneMappingExposure = this.exp ?? 1
    U.uTn.value = 0
    this.bloom.enabled = true
    this.bloom.threshold = 1.3
    this.bloom.strength = 0.2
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
    this.comp.render(dt)
  }
}
