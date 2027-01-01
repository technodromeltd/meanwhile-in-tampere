// Inside Nokia Arena (Kansikatu 3): a match between Tappara and Ilves. One big room far below the ground under its real place, with its own light; loaded by hallgate.js when somebody comes near.
// arenageo.js: the building in numbers, hockey.js: the match, hockeyman.js: the skaters, arenacrowd.js: the people in the seats, arenasound.js: what one hears.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { photo } from './texgpu.js'
import { pause } from './gpuq.js'
import { warm } from './warm.js'
import {
  build,
  at,
  where,
  LEN,
  AISLE,
  GATE,
  ROW,
  TOP,
  WALL,
  HALL,
  UP,
  HX,
  HZ,
  CUBE,
  DOOR_S,
  BENCH,
  rowY,
  rowD
} from './arenageo.js'
import { Match, SPOTS, GOAL_X } from './hockey.js'
import { loadBodies, pose, glyphs, MAN_V, MAN_F, NB, ROWS } from './hockeyman.js'
import { Stand, CARD_V, CARD_F } from './arenacrowd.js'
import { ArenaSound } from './arenasound.js'
import { key, pad } from './keyname.js'
import { CABL } from './people3d.js'
import { U } from './shared.js'

export const Y0 = -260,
  ROT = -Math.PI / 2 + 0.17,
  DIR = import.meta.env.BASE_URL + 'photo/arena/'
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  cl = (v, a, b) => (v < a ? a : v > b ? b : v),
  ss = (a, b, v) => {
    const t = cl((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  },
  F = '"Avenir Next Condensed","Arial Narrow","Helvetica Neue",Arial,sans-serif',
  NAMES = ['TAPPARA', 'ILVES']
// ---- the light: rows of lamps under the roof aimed at the ice, the bright ice lights the lower seats, the bands of light a little; the corridor has its own
const LIGHT = `uniform vec3 uEye,uLedA,uLedB; uniform float uTime,uK,uMir;
float sq(float x){ return x*x; } float p4(float x){ x=clamp(x,0.,1.); x*=x; return x*x; } float p5(float x){ x=clamp(x,0.,1.); float y=x*x; return y*y*x; }
float rinkD(vec2 p){ vec2 q=abs(p)-vec2(21.5,5.5); return length(max(q,0.))+min(max(q.x,q.y),0.)-8.5; }
vec3 lightAt(vec3 p,vec3 n){ float d=rinkD(p.xz); if(d>22.17&&p.y<12.7) return vec3(1.65,1.72,1.82)*(.42+.36*n.y+.12*abs(n.x))*uK;
 float on=1.-smoothstep(-.6,3.2,d-max(p.y,0.)*.15); float up=max(n.y,0.),dn=max(-n.y,0.); vec3 key=vec3(1.,.985,.955)*(.60+.40*up-.22*dn)*on;
 vec3 o=vec3(p.x*.62,0.,p.z*.32); vec2 k=p.xz-vec2(clamp(p.x,-24.,24.),clamp(p.z,-9.,9.)); vec3 b=normalize(vec3(-k.x,-p.y-1.5,-k.y)+1e-4); float s=1./(1.+d*d*.006+p.y*p.y*.010); vec3 ice=vec3(.90,.96,1.)*.46*(.30+.70*max(dot(n,b),0.))*s*(1.-on*.8);
 vec3 far=vec3(.085,.09,.105)*(.55+.45*n.y)+vec3(.035); float r1=exp(-sq((p.y-12.)/3.2)),r2=exp(-sq((p.y-16.)/4.)); vec3 led=(uLedA*r1+uLedB*r2)*.035*step(0.,d); return (key+ice+far+led)*uK; }
vec3 lampsAt(vec3 p,vec3 r,float w){ vec3 c=vec3(.010); if(r.y>.02){ float t=(24.3-p.y)/r.y; vec2 q=p.xz+r.xz*t; float s=.30+w*t*.6; c+=vec3(1.,.97,.92)*(exp(-sq((abs(q.y)-21.)/s))*(1.-smoothstep(35.-s,36.+s,abs(q.x)))+.7*exp(-sq((abs(q.x)-37.)/s))*(1.-smoothstep(18.,19.+s,abs(q.y))))*4.5/s; c+=(uLedA+uLedB)*.12*exp(-sq((r.y-.35)/.12)); } else if(r.y<-.02){ float t=-p.y/r.y; vec2 q=p.xz+r.xz*t; c+=vec3(.70,.74,.78)*(1.-smoothstep(-1.,1.,rinkD(q))); } return c*uK; }
`
const VERT = `attribute vec4 col; varying vec3 vP,vN,vC; varying vec2 vU; varying float vK,vSd;
#ifdef SEAT
attribute vec4 iS;
#endif
void main(){ vU=uv; vC=col.rgb; vK=floor(col.a+.5); vec3 p=position,n=normal; vSd=0.;
#ifdef SEAT
 float c=cos(iS.w),s=sin(iS.w); p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z)+iS.xyz; n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z); vSd=fract(iS.x*3.7+iS.z*5.3);
#endif
 vP=p; vN=n; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`
const END = `
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
const SOLID = `varying vec3 vP,vN,vC; varying vec2 vU; varying float vK,vSd; uniform sampler2D tN,tBd; ${LIGHT}
float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP),c=vC; int k=int(vK+.5); float g=.05,rough=.5,ao=1.; vec2 w=abs(N.y)>.6?vP.xz:vec2(vU.x,vP.y); vec3 n3=texture2D(tN,w*.21).rgb,n1=texture2D(tN,w*1.9).rgb; vec3 add=vec3(0.);
 if(k==1){ c*=.75+.5*n3.b; c*=.85+.3*n1.r; g=.08; } else if(k==5||k==0||k==11){ c*=.85+.3*n3.b; }
 else if(k==2){ vec3 a=texture2D(tBd,vec2(vU.x*8./161.407,vU.y/.83)).rgb; a*=a; c=mix(vec3(.80,.83,.87),a,.96); add=c*.34; g=.5; rough=.12; c*=.9+.1*n3.b; float dk=n1.g*n3.r; c*=1.-.25*smoothstep(.42,.6,dk)*smoothstep(.5,.1,vU.y); }
 else if(k==3){ c*=.8+.4*n1.r; g=.6; rough=.25; } else if(k==8){ g=.5; rough=.15; c*=.9+.14*n1.r; }
 else if(k==4){ vec2 q=vP.xz/vec2(1.2,.6); q=vec2(q.x+.5*step(1.,mod(q.y,2.)),q.y); vec2 f=fwidth(q),e=abs(fract(q)-.5); float gr=max(smoothstep(.5-.006-f.x,.5-.003,e.x)*min(1.,.02/f.x),smoothstep(.5-.012-f.y,.5-.006,e.y)*min(1.,.03/f.y)); c*=.86+.22*h1(floor(q))+.12*(n3.b-.5); c=mix(c,c*.5,gr); g=.8*(1.-gr); rough=.22; }
 else if(k==6){ c*=.8+.5*vSd; c*=.9+.3*n1.r; g=.35; rough=.4; ao=.55+.45*smoothstep(.15,.75,vP.y-floor(vP.y)); ao=1.; }
 else if(k==7){ c*=.8+.4*n1.r; } else if(k==9){ vec2 q=vP.xz*9.; float f=fwidth(q.x)+fwidth(q.y); if(f<.8&&max(abs(fract(q.x)-.5),abs(fract(q.y)-.5))<.36) discard; }
 vec3 E=lightAt(vP,N); vec3 o=c*E*ao+add*uK; float nv=max(dot(N,V),0.),Fz=.04+.96*p5(1.-nv); if(g>.0&&uMir<.5) o+=lampsAt(vP,reflect(-V,N),rough)*Fz*g*(1.-rough*.5)*clamp(dot(E,vec3(.8)),.05,1.);
 if(rinkD(vP.xz)>22.17&&vP.y<12.7){ float t=(12.-vP.y); if(k==4){ vec3 R=reflect(-V,N); vec2 q=vP.xz+R.xz*(3./max(R.y,.05)); float l=texture2D(tN,q*.06).b; o+=vec3(.8,.88,1.)*Fz*smoothstep(.45,.95,l)*.30; } }
 gl_FragColor=vec4(o,1.);${END}`
// ice: white under paint and lines, milky where many skates went, thin cuts that catch the lamps; what stands on it and hangs above it comes back soft (tR, a small picture from below)
const ICE_V = `varying vec3 vP; varying vec4 vR; uniform mat4 uRM; void main(){ vP=position; vR=uRM*vec4(position,1.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`
const ICE = `varying vec3 vP; varying vec4 vR; uniform sampler2D tN,tAd,tCut,tR; ${LIGHT}
float ln(float x,float w,float f){ return smoothstep(w+f,w-f,abs(x)); }
void main(){ vec3 V=normalize(uEye-vP); vec2 p=vP.xz,a=abs(p); float d=rinkD(p); if(d>.02) discard; float f=max(fwidth(p.x),fwidth(p.y))*.75; vec3 c=vec3(.80,.845,.875);
 vec4 ad=texture2D(tAd,vec2(p.x/60.+.5,.5-p.y/28.)); float ea=fwidth(ad.a)*.7+.02; c=mix(c,ad.rgb*ad.rgb,smoothstep(.5-ea,.5+ea,ad.a)*.72);
 const vec3 RD=vec3(.56,.035,.045),BU=vec3(.025,.085,.42); float r=0.,b=0.; r=max(r,ln(p.x,.15,f)*step(.12,abs(fract(p.y*1.1)-.5)*1.4)); r=max(r,ln(a.x-26.,.025,f)); b=max(b,ln(a.x-7.29,.15,f));
 b=max(b,ln(length(p)-4.5,.025,f)); b=max(b,smoothstep(.15+f,.15-f,length(p))); vec2 q=vec2(a.x-20.,a.y-7.); float L=length(q); r=max(r,ln(L-4.5,.025,f)); r=max(r,smoothstep(.30+f,.30-f,L)*(1.-ln(abs(q.x)-.0,.0,.001))); vec2 h=abs(q); r=max(r,ln(h.x-.85,.025,f)*step(4.5,L)*step(h.y,5.05)*step(3.,h.y)); r=max(r,max(ln(h.y-.45,.025,f)*step(.6,h.x)*step(h.x,1.8),ln(h.x-.6,.025,f)*step(.45,h.y)*step(h.y,1.35)));
 vec2 n=vec2(a.x-5.79,a.y-7.); r=max(r,smoothstep(.30+f,.30-f,length(n))); vec2 g=vec2(26.-a.x,p.y); float G=length(g); if(g.x>0.){ c=mix(c,vec3(.24,.52,.86),smoothstep(1.8+f,1.8-f,G)*.62); r=max(r,ln(G-1.8,.025,f)); } vec2 sp=vec2(p.x*sign(p.y),abs(p.y)); if(p.x*p.y>0.) c=mix(c,vec3(.78,.55,.16),smoothstep(4.46+f,4.46-f,L)*.42);
 c=mix(c,RD,r*.90); c=mix(c,BU,b*.88);
 vec3 n3=texture2D(tN,p*.045).rgb,n1=texture2D(tN,p*.9).rgb; float ct=texture2D(tCut,p*.125).r,c2=texture2D(tCut,mat2(.8,.6,-.6,.8)*p*.071+.37).r,c3=texture2D(tCut,mat2(.28,.96,-.96,.28)*p*.31+.1).r; float wear=clamp(.35+.75*n3.b+.35*(1.-smoothstep(3.,9.,abs(L-3.)))*step(8.,a.x),0.,1.2),cut=max(max(ct,c2*.8),c3*.55)*wear;
 float snow=smoothstep(.50,.95,n3.b*.6+n1.b*.35+cut*.35)*.55; c=mix(c,vec3(.86,.89,.92),clamp(cut*.62+snow*.38,0.,.85)); c*=.95+.08*n3.r;
 vec3 N=normalize(vec3((n1.r-.5)*.02+(ct-c2)*.035,1.,(n1.b-.5)*.02+(c2-c3)*.035)); vec3 E=vec3(1.,.99,.97)*uK*(1.-.18*smoothstep(-2.2,0.,d)); vec3 o=c*E*1.06;
 float nv=max(dot(N,V),0.),Fz=.021+.979*p5(1.-nv); vec2 u=vR.xy/vR.w+N.xz*vec2(.35,.9); float bl=1.4+2.2*wear*.6+cut; vec3 R=vec3(0.); if(uMir<.5){ for(int i=0;i<5;i++){ float w=float(i)-2.; R+=textureLod(tR,u+vec2((n1.g-.5)*.012,w*.011*(1.+wear)),bl).rgb; } R*=.2; R=min(R,vec3(6.)); } else R=vec3(.05);
 vec3 H=reflect(-V,N); o=mix(o,R,Fz*(1.-.35*cut)*.92)+R*.035; o+=lampsAt(vP,H,.10+.10*wear)*Fz*.10; o+=cut*pow(max(1.-abs(H.y),0.),3.)*vec3(.05)*uK;
 gl_FragColor=vec4(o,1.);${END}`
const GLOW = `varying vec3 vP,vN,vC; varying vec2 vU; varying float vK,vSd; uniform sampler2D tL,tS,tSg,tTv,tN,tK; uniform float uGoal,uSky,uTvK; ${LIGHT}
void main(){ int k=int(vK+.5); vec3 c=vC,V=normalize(uEye-vP),N=normalize(vN); float nv=abs(dot(N,V));
 if(k==1||k==2){ float s=vU.x; vec2 u=vec2(s*5./161.407+uTime*(k==1?.004:-.003),(k==1?.5:0.)+.5*vU.y*(k==1?1.:1.11)); c=texture2D(tL,u).rgb; c*=c*1.35; float px=abs(fract(vU.y*40.)-.5); c*=mix(1.,.75+.5*px,clamp(1.-fwidth(vU.y*40.)*2.,0.,1.)); if(uGoal!=0.) c=mix(c,(k==1?uLedA:uLedB)*(.5+.5*sin(s*.6-uTime*9.)),.75); }
 else if(k==3){ c=vec3(1.,.97,.92)*(5.+34.*p5(nv)); }
 else if(k==4){ float t=texture2D(tN,vec2(vP.x+vP.z,vP.y)*.21).b; c*=.05+.42*smoothstep(.35,.8,t)*smoothstep(1.02,.35,vU.y)+.10*step(.86,vU.y); }
 else if(k==5){ float x=fract(vU.x),y=vU.y; if(y>.205){ vec2 u=vec2(x,(y-.205)/.795); c=texture2D(tTv,u).rgb*uTvK; c=c/(1.+c*.22)*1.05; } else c=pow(texture2D(tS,vec2(x,y/.205)).rgb,vec3(2.))*1.3; vec2 q=vec2(x*200.,y*120.); float f=clamp(1.-fwidth(q.x)*1.3,0.,1.); c*=mix(1.,.55+1.1*smoothstep(.5,.2,length(fract(q)-.5)),f); }
 else if(k==6){ c=pow(texture2D(tSg,vec2(fract(vU.x*2.),vU.y*.0625+.3125)).rgb,vec3(2.))*1.4; }
 else if(k==7){ float y=vU.y; c=mix(vec3(.30,.32,.32),vec3(.62,.74,.90),smoothstep(.7,1.6,y))*uSky; c*=.75+.5*texture2D(tN,vec2(vU.x*.08,y*.12)).b; c+=vec3(.05); }
 else if(k==8){ c=pow(texture2D(tSg,vec2(vU.x,1.-(floor(vU.y*16.*.999)+1.-fract(vU.y*16.*.999))/16.)).rgb,vec3(2.))*1.5; }
 else if(k==9) c=vec3(.88,.95,1.)*5.; else if(k==11) c=vec3(1.,.03,.02)*(uGoal*vP.x>0.?8.*(.6+.4*sin(uTime*14.)):.10); else if(k==10){ c=texture2D(tK,vec2(-vU.x*.18,vU.y/1.33)).rgb; c*=c*.95; } 
 gl_FragColor=vec4(c*(k==3||k==9?1.:uK*.95),1.);${END}`
// plexiglass, the nets behind it and on the goals
const GLASS = `varying vec3 vP,vN,vC; varying vec2 vU; varying float vK,vSd; uniform sampler2D tN; ${LIGHT}
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP); if(dot(N,V)<0.) N=-N; int k=int(vK+.5); if(k==0){ float F=.04+.96*p5(1.-max(dot(N,V),0.)); vec3 R=reflect(-V,N); vec3 c=lampsAt(vP,R,.02)*.5; if(R.y<.3&&R.y>-.2) c+=vec3(.10,.11,.13)*.5; float sm=texture2D(tN,vU*.8+vP.xz).b*texture2D(tN,vU*3.).r; float e=smoothstep(.02,.0,min(vU.x,1.22-vU.x)); gl_FragColor=vec4(c*F*2.+vec3(.55,.60,.62)*(sm*.05+e*.25)*uK,F*.55+sm*.08+.02+e*.3); }
 else { vec2 q=k==1?vU*18.:vU*vec2(20.,20.)+vec2(0.,.5*floor(vU.x*20.)); if(k==2) q=vec2(vU.x*18.+vU.y*18.,vU.x*18.-vU.y*18.); vec2 f=fwidth(q),e=abs(fract(q)-.5); float w=k==1?.03:.09; vec2 l=smoothstep(.5-w-f*.7,vec2(.5-w*.3),e); float a=max(l.x,l.y); float fz=clamp(max(f.x,f.y)*1.2-.2,0.,1.); a=mix(a,w*3.,fz); vec3 E=lightAt(vP,vec3(0.,.4,0.)+N*.6); gl_FragColor=vec4((k==1?vec3(.05):vec3(.82))*E,a*(k==1?.30:.85)); }${END}`
const SHADE_V = `attribute vec4 iD; varying vec2 vU; varying float vA; void main(){ vU=position.xz; vA=iD.w; gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x+iD.x,.006,position.z+iD.z,1.); }`
const SHADE = `varying vec2 vU; varying float vA; void main(){ float d=dot(vU,vU),s=.42*exp(-d*5.5)+.16*exp(-d*1.6); vec2 a=abs(vU); for(int i=0;i<4;i++){ vec2 e=i==0?vec2(.35,.94):i==1?vec2(-.35,-.94):i==2?vec2(.94,-.30):vec2(-.94,.30); float l=dot(vU,e),c=vU.x*e.y-vU.y*e.x; s+=.15*smoothstep(-.1,.15,l)*exp(-c*c*16.)*exp(-l*1.35); } gl_FragColor=vec4(.02,.03,.05,s*vA*smoothstep(1.9,1.2,length(vU))); }`

const canvas = (w, h, f) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  f(c.getContext('2d'), w, h)
  return c
}
const texc = (c, o = {}) => {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = o.wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.anisotropy = o.an ?? 8
  t.generateMipmaps = o.mip !== false
  t.minFilter = t.generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  return t
}
const word = (g, t, x, y, h, w, col, al = 'center') => {
  g.font = `800 ${h}px ${F}`
  g.fillStyle = col
  g.textAlign = al
  g.textBaseline = 'middle'
  const m = g.measureText(t).width
  g.save()
  g.translate(x, y)
  if (w) g.scale(Math.min(1.35, w / m), 1)
  g.fillText(t, 0, 0)
  g.restore()
}
const adsOnIce = () =>
  canvas(2560, 1194, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    const k = w / 60,
      X = (x) => (x + 30) * k,
      Z = (z) => (z + 14) * k,
      put = (t, x, z, hh, ww, col, a = 0) => {
        g.save()
        g.translate(X(x), Z(z))
        g.rotate(a)
        word(g, t, 0, 0, hh * k, ww * k, col)
        g.restore()
      }
    const B = '#7aa0c8',
      G = '#9aa2aa',
      Rr = '#d08a86'
    put('NOKIA ARENA', 0, 1.6, 1.25, 7.4, '#5a86bf')
    put('TAMPERE', 0, -1.7, 1.5, 6.4, '#5a86bf')
    put('JÄÄKIEKKO', -13.4, 0, 1.6, 8.5, G, -Math.PI / 2)
    put('JÄÄKIEKKO', 13.4, 0, 1.6, 8.5, G, Math.PI / 2)
    put('TAPPARA', -12.6, 9.6, 1.5, 6.4, Rr)
    put('ILVES', 12.6, -9.6, 1.5, 5, '#8fb98f', Math.PI)
    put('KANSI', 3.6, 10.4, 1.3, 4, G)
    put('KANSI', -3.6, -10.4, 1.3, 4, G, Math.PI)
    put('TAMPERE', 20, 7, 1.7, 6.4, '#8a7440')
    put('TAMPERE', -20, -7, 1.7, 6.4, '#8a7440', Math.PI)
    put('MANSE', 20, -7, 1.8, 5.2, B)
    put('MANSE', -20, 7, 1.8, 5.2, B, Math.PI)
  })
const cuts = () =>
  canvas(1024, 1024, (g, w) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, w)
    g.lineCap = 'round'
    const R = Math.random
    for (let i = 0; i < 1500; i++) {
      const x = R() * w,
        y = R() * w,
        r = 60 + R() * R() * 900,
        a = R() * 6.28,
        l = (30 + R() * 200) / r,
        v = 40 + R() * R() * 170
      g.strokeStyle = `rgba(${v},${v},${v},.9)`
      g.lineWidth = 0.6 + R() * 0.9
      for (const ox of [-w, 0, w])
        for (const oy of [-w, 0, w]) {
          g.beginPath()
          g.arc(x + ox - Math.cos(a) * r, y + oy - Math.sin(a) * r, r, a, a + l)
          g.stroke()
        }
    }
    for (let i = 0; i < 260; i++) {
      const x = R() * w,
        y = R() * w
      g.fillStyle = `rgba(255,255,255,${0.03 + R() * 0.07})`
      g.beginPath()
      g.ellipse(x, y, 8 + R() * 40, 3 + R() * 10, R() * 3, 0, 7)
      g.fill()
    }
  })
const boardAds = () =>
  canvas(2048, 84, (g, w, h) => {
    const A = [
        ['TAMPERE', '#dfe9f6', '#123a86'],
        ['NOKIA ARENA', '#123a86', '#ffffff'],
        ['TAPPARA', '#f3f5f8', '#d8521c'],
        ['MANSE', '#c8202c', '#ffffff'],
        ['ILVES', '#eef4ee', '#0d7a3c'],
        ['TAMMERKOSKI', '#dce8f2', '#38566e'],
        ['PYYNIKKI', '#1c6a43', '#ffffff'],
        ['NÄSINNEULA', '#eef1f5', '#444c55']
      ],
      n = A.length
    A.forEach(([t, b, f], i) => {
      g.fillStyle = b
      g.fillRect((i * w) / n, 0, w / n + 1, h)
      word(g, t, ((i + 0.5) * w) / n, h / 2 + 3, 62, 190, f)
    })
  })
const signs = () =>
  canvas(512, 1024, (g, w, h) => {
    const r = h / 16
    for (let i = 0; i < 16; i++) {
      const y = i * r
      const S =
        i < 10
          ? ['A' + (i + 1), '#0a78c8', '#ffffff']
          : i === 10
            ? ['', '#04204a', '#fff']
            : i === 11
              ? ['', '#000', '#fff']
              : [
                  ['HAMPURILAISET', '#2a1208', '#ffd9a0'],
                  ['KAHVI JA PULLA', '#1a1a1c', '#ffffff'],
                  ['FANIKAUPPA', '#0c1c44', '#ff9a4a'],
                  ['MAKKARA', '#5a0c10', '#ffffff']
                ][i - 12]
      g.fillStyle = S[1]
      g.fillRect(0, y, w, r)
      if (S[0]) word(g, S[0], w * (i < 10 ? 0.86 : 0.5), y + r / 2 + 2, 50, i < 10 ? 60 : 420, S[2])
    }
    g.fillStyle = '#04204a'
    g.fillRect(0, 5 * 0 + 10 * r, w, r)
    word(g, 'NOKIA ARENA', w / 2, 10.5 * r + 2, 44, 300, '#ffffff')
  })

// the back wall of a counter: boards with what there is to eat, shelves, warm lamps
const menu = () =>
  canvas(1024, 256, (g, w, h) => {
    const G = g.createLinearGradient(0, 0, 0, h)
    G.addColorStop(0, '#6b4a2c')
    G.addColorStop(0.45, '#c08a50')
    G.addColorStop(1, '#4a3018')
    g.fillStyle = G
    g.fillRect(0, 0, w, h)
    const M = [
      ['HAMPURILAISET', 'Juustohampurilainen', 'Kanahampurilainen', 'Kasvishampurilainen', 'Ranskalaiset'],
      ['MAKKARAT', 'Grillimakkara', 'Hodari', 'Mustamakkara', 'Lihapiirakka'],
      ['JUOMAT', 'Kahvi', 'Kaakao', 'Limonadi', 'Olut'],
      ['MAKEAT', 'Pulla', 'Munkki', 'Popcorn', 'Karkkipussi']
    ]
    M.forEach(([t, ...l], i) => {
      const x = 14 + i * 254
      g.fillStyle = '#121316'
      g.fillRect(x, 8, 234, 128)
      word(g, t, x + 12, 28, 26, 0, '#ffc23a', 'left')
      l.forEach((q, k) => {
        g.font = `600 19px ${F}`
        g.fillStyle = '#f2f2ee'
        g.textAlign = 'left'
        g.fillText(q, x + 12, 57 + k * 22)
      })
    })
    for (let y = 0; y < 2; y++) {
      g.fillStyle = '#2a1c10'
      g.fillRect(0, 186 + y * 40, w, 5)
      for (let x = 6; x < w; x += 9 + Math.random() * 9) {
        const k = Math.random(),
          a = 14 + Math.random() * 14,
          c = k < 0.3 ? '#e8e4da' : k < 0.5 ? '#b8431c' : k < 0.7 ? '#d9b45a' : k < 0.85 ? '#2c4a70' : '#3a5a34'
        g.fillStyle = c
        g.fillRect(x, 186 + y * 40 - a, 7, a)
      }
    }
    for (let i = 0; i < 6; i++) {
      const x = ((i + 0.5) * w) / 6,
        R = g.createRadialGradient(x, 150, 0, x, 150, 90)
      R.addColorStop(0, 'rgba(255,214,150,.55)')
      R.addColorStop(1, 'rgba(255,200,120,0)')
      g.fillStyle = R
      g.fillRect(x - 90, 60, 180, 180)
    }
  })

export class Arena {
  constructor(o) {
    Object.assign(this, o)
    const g = (this.g = new THREE.Group())
    g.name = 'arena'
    g.rotation.y = ROT
    g.position.copy(this.org).setY(Y0)
    g.visible = false
    g.updateMatrixWorld(true)
    this.im = g.matrixWorld.clone().invert()
    this.lp = { x: 58, z: 0 }
    this.view = 'walk'
    this.scene.add(g)
    this.T = 0
    this.goalT = -99
  }
  async load() {
    const r = this.renderer,
      low = this.low,
      [body, faces, H] = await Promise.all([
        loadBodies(DIR),
        photo(r, DIR + 'faces.webp', 0, 0, { plain: true, an: 4 }),
        build(pause)
      ])
    this.H = H
    this.body = body
    await pause()
    // noise: r fine, g streaks, b blotches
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
    const tAd = texc(adsOnIce(), { an: 16 }),
      tCut = texc(cuts(), { wrap: 1 })
    await pause()
    const tBd = texc(boardAds(), { wrap: 1 }),
      tSg = texc(signs()),
      tK = texc(menu(), { wrap: 1 })
    this.cL = canvas(2048, 128, () => {})
    this.cS = canvas(1024, 124, () => {})
    const tL = (this.tL = texc(this.cL, { wrap: 1 })),
      tS = (this.tS = texc(this.cS))
    await pause()
    this.rtR = new THREE.WebGLRenderTarget(low ? 384 : 768, low ? 216 : 432, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter
    })
    this.rtT = new THREE.WebGLRenderTarget(low ? 384 : 768, low ? 186 : 372, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter
    })
    this.camR = new THREE.PerspectiveCamera()
    this.camT = new THREE.PerspectiveCamera(24, 768 / 372, 0.5, 200)
    this.camT.rotation.order = 'YXZ'
    const tB = (this.tB = new THREE.DataTexture(body.rig.tex, NB * 3, ROWS, THREE.RGBAFormat, THREE.FloatType))
    tB.needsUpdate = true
    const v = (x) => ({ value: x }),
      u = (this.u = {
        uEye: v(V3()),
        uLedA: v(V3(0.05, 0.1, 0.5)),
        uLedB: v(V3(0.6, 0.05, 0.06)),
        uTime: v(0),
        uK: v(1),
        uMir: v(0),
        tN: v(tN),
        tBd: v(tBd),
        tAd: v(tAd),
        tCut: v(tCut),
        tR: v(this.rtR.texture),
        uRM: v(new THREE.Matrix4()),
        tL: v(tL),
        tS: v(tS),
        tSg: v(tSg),
        tK: v(tK),
        tTv: v(
          ((this.dark = new THREE.DataTexture(new Uint8Array([8, 9, 11, 255]), 1, 1)),
          (this.dark.needsUpdate = true),
          this.rtT.texture)
        ),
        uGoal: v(0),
        uSky: v(1),
        uTvK: v(1),
        tB: v(tB),
        tF: v(faces),
        tG: v(glyphs())
      })
    const mat = (vertexShader, fragmentShader, o = {}) =>
        new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, ...o }),
      geo = (p) => {
        const g = new THREE.BufferGeometry(),
          P = new Float32Array(p.p),
          N = new Int8Array(p.v * 4),
          c = new Float32Array(p.c),
          I = new Uint32Array(p.i)
        for (let i = 0; i < p.v; i++) for (let k = 0; k < 3; k++) N[i * 4 + k] = Math.round(p.n[i * 3 + k] * 127)
        const a = V3(),
          b = V3(),
          e = V3(),
          q = V3()
        for (let i = 0; i < I.length; i += 3) {
          const [x, y, z] = [I[i], I[i + 1], I[i + 2]]
          a.fromArray(P, x * 3)
          b.fromArray(P, y * 3).sub(a)
          e.fromArray(P, z * 3).sub(a)
          q.crossVectors(b, e)
          if (q.x * p.n[x * 3] + q.y * p.n[x * 3 + 1] + q.z * p.n[x * 3 + 2] < 0) {
            I[i + 1] = z
            I[i + 2] = y
          }
        }
        g.setAttribute('position', new THREE.BufferAttribute(P, 3))
        g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true))
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.u), 2))
        g.setAttribute('col', new THREE.BufferAttribute(c, 4))
        g.setIndex(new THREE.BufferAttribute(I, 1))
        g.boundingSphere = new THREE.Sphere(V3(), 120)
        return g
      }
    const add = (name, g, m, o = {}) => {
      const q = new THREE.Mesh(g, m)
      q.frustumCulled = false
      q.name = 'arena ' + name
      q.matrixAutoUpdate = false
      Object.assign(q, o)
      this.g.add(q)
      return q
    }
    const solid = mat(VERT, SOLID)
    this.solid = add('solid', geo(H.M.solid), solid)
    await pause()
    this.boards = add('boards', geo(H.M.boards), solid)
    this.glow = add('glow', geo(H.M.glow), mat(VERT, GLOW))
    await pause()
    this.glass = add(
      'glass',
      geo(H.M.glass),
      mat(VERT, GLASS, { transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      { renderOrder: 6 }
    )
    {
      const g = new THREE.PlaneGeometry(60.2, 28.2, 1, 1).rotateX(-Math.PI / 2)
      this.ice = add('ice', g, mat(ICE_V, ICE), { renderOrder: -1 })
    }
    {
      const g = geo(H.M.seat),
        q = new THREE.InstancedBufferGeometry()
      for (const k in g.attributes) q.setAttribute(k, g.attributes[k])
      q.setIndex(g.index)
      const S = new Float32Array(H.seats.length * 4)
      H.seats.forEach((s, i) => S.set([s[0], s[1], s[2], s[3]], i * 4))
      q.setAttribute('iS', new THREE.InstancedBufferAttribute(S, 4))
      q.instanceCount = H.seats.length
      q.boundingSphere = new THREE.Sphere(V3(), 120)
      this.seats = add('seats', q, mat(VERT, SOLID, { defines: { SEAT: 1 } }))
    }
    await pause()
    // the match and its men: skaters in detail near the eye, simple ones further off
    this.sound2 = new ArenaSound(this.sound)
    this.match = new Match(this.events())
    const M = this.match
    this.bench = []
    for (let t = 0; t < 2; t++)
      for (let i = 0; i < (low ? 4 : 9); i++) {
        const [a, b] = BENCH[t]
        this.bench.push({
          t,
          r: 'W',
          sit: 1,
          x: a + 0.8 + ((b - a - 1.4) * i) / 8.4 + Math.random() * 0.15,
          z: HZ + 1.5,
          h: Math.PI + (Math.random() - 0.5) * 0.3,
          no: [3, 8, 11, 19, 22, 28, 36, 71, 84][i] + (t ? 5 : 0),
          hand: i % 3 ? 1 : -1,
          sk: 0.95 + Math.random() * 0.1,
          sy: 0.57,
          vx: 0,
          vz: 0
        })
      }
    this.all = [...M.men, ...M.refs, ...this.bench]
    const mm = mat(MAN_V, LIGHT + MAN_F, { side: THREE.DoubleSide }),
      mv = mat(MAN_V, LIGHT + MAN_F, { defines: { VISOR: 1 }, transparent: true, depthWrite: false })
    this.men = {}
    for (const k of ['skater', 'skater1', 'goal', 'goal1']) {
      const g = body.G[k],
        mk = (ix, m, o) => {
          const q = new THREE.InstancedBufferGeometry()
          for (const a in g.attributes) q.setAttribute(a, g.attributes[a])
          q.setIndex(ix)
          q.setAttribute('iP', A_)
          q.instanceCount = 0
          q.boundingSphere = new THREE.Sphere(V3(), 1e5)
          return add(k, q, m, o)
        },
        A_ = new THREE.InstancedBufferAttribute(new Float32Array(ROWS * 4), 4)
      A_.setUsage(THREE.DynamicDrawUsage)
      this.men[k] = {
        A: A_,
        m: mk(g.userData.solid, mm, {}),
        v: g.userData.visor && k === 'skater' ? mk(g.userData.visor, mv, { renderOrder: 5 }) : null
      }
    }
    await pause()
    {
      const g = new THREE.InstancedBufferGeometry(),
        p = new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2)
      g.setAttribute('position', p.attributes.position)
      g.setIndex(p.index)
      this.sA = new THREE.InstancedBufferAttribute(new Float32Array(24 * 4), 4)
      this.sA.setUsage(THREE.DynamicDrawUsage)
      g.setAttribute('iD', this.sA)
      g.instanceCount = 0
      g.boundingSphere = new THREE.Sphere(V3(), 1e5)
      this.shade = add(
        'shade',
        g,
        mat(SHADE_V, SHADE, {
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        }),
        { renderOrder: 0 }
      )
    }
    {
      const g = new THREE.CylinderGeometry(0.0381, 0.0381, 0.0254, 20),
        q = g.attributes.position.count
      g.setAttribute(
        'col',
        new THREE.BufferAttribute(
          new Float32Array(q * 4).fill(0).map((_, i) => (i % 4 === 3 ? 0 : 0.012)),
          4
        )
      )
      this.puck = add('puck', g, solid, { matrixAutoUpdate: true })
    }
    {
      const L = [-1, 1].map((s) =>
          new THREE.CylinderGeometry(0.13, 0.13, 0.24, 12).translate(s * (HX + 0.18), 3.18, 0)
        ),
        g = mergeGeometries(L),
        n = g.attributes.position.count
      g.setAttribute(
        'col',
        new THREE.BufferAttribute(
          new Float32Array(n * 4).map((_, i) => (i % 4 === 3 ? 11 : 0.5)),
          4
        )
      )
      add('goal lamps', g, this.glow.material)
    }
    this.stand = new Stand(this, H, low)
    try {
      await this.stand.load(DIR, u, mat, add, LIGHT, END)
    } catch (e) {
      console.warn('arena people:', e.message)
      this.stand.off = true
    }
    this.led()
    this.board()
    this.pose(0.016)
    this.g.visible = false
    for (const t of [tN, tAd, tCut, tBd, tSg, tK, tL, tS, tB]) {
      r.initTexture(t)
      await pause()
    }
    await warm(r, this.scene, this.camera, this.g)
    return this
  }
  world(x, z, o = V3()) {
    return o.set(x, 0, z).applyMatrix4(this.g.matrixWorld)
  }
  events() {
    const S = () => this.sound2,
      near = () => {
        const p = this.match.puck,
          e = this.u.uEye.value
        return 1 / (1 + Math.hypot(p.x - e.x, p.z - e.z, e.y) * 0.05)
      }
    return {
      hit: (v) => S().stick(v * near()),
      board: (v, g) => S().board(v * near(), g),
      check: (v) => S().check(v * near()),
      post: () => S().post(near()),
      whistle: () => S().whistle(),
      save: () => S().ooh(0.5),
      shot: () => S().ooh(0.22),
      siren: () => S().horn(1.6),
      drop: () => S().stick(0.4 * near()),
      period: () => this.board(),
      goal: (t, m) => {
        this.goalT = this.T
        this.goalS = this.match.dir(t)
        this.goalBy = this.goalWho = t
        S().horn(3.2)
        S().cheer(1)
        this.led(t)
        this.board()
        if (this.on)
          this.toast(
            'MAALI! Goal for ' + (t ? 'Ilves' : 'Tappara'),
            `Number ${m.no}. Tappara ${this.match.score[0]}, Ilves ${this.match.score[1]}.${m === this.match.me ? ' That was you!' : ''}`,
            5200
          )
      }
    }
  }
  // ---- the bands of light and the board of the cube
  led(t = -1) {
    const g = this.cL.getContext('2d'),
      w = 2048,
      S = this.match.score,
      c = [
        ['#c4141c', '#0c1c5a'],
        ['#0a7a3a', '#0a7a3a']
      ]
    for (const r of [0, 1]) {
      const y = r * 64,
        base = t === 0 ? '#d8521c' : t === 1 ? '#0d8a40' : r ? '#101f66' : '#c4141c'
      g.fillStyle = base
      g.fillRect(0, y, w, 64)
      if (t < 0) {
        g.fillStyle = r ? '#1a2f8a' : '#7a0c18'
        for (let i = 0; i < 26; i++) {
          g.beginPath()
          const x = (i * 331) % w
          g.moveTo(x, y)
          g.lineTo(x + 60, y)
          g.lineTo(x + 24, y + 64)
          g.lineTo(x - 36, y + 64)
          g.fill()
        }
      }
      const T =
        t < 0
          ? r
            ? ['TAMPERE', 'NOKIA ARENA', 'ILVES', 'TAPPARA']
            : ['TAPPARA', 'TAMPERE', 'ILVES', 'TAMPERE']
          : ['MAALI!', NAMES[t], 'MAALI!', NAMES[t]]
      T.forEach((q, i) => {
        word(g, q, (i + 0.28) * 512, y + 34, 46, 0, '#ffffff')
      })
      if (t < 0)
        for (const i of [0, 2]) {
          const x = (i + 0.62) * 512
          g.fillStyle = '#0b1026'
          g.fillRect(x, y + 3, 190, 58)
          word(g, `${S[0]}  ${this.time()}  ${S[1]}`, x + 95, y + 34, 36, 0, '#ffffff')
          g.fillStyle = '#d8521c'
          g.fillRect(x - 10, y + 3, 10, 58)
          g.fillStyle = '#e8b820'
          g.fillRect(x + 190, y + 3, 10, 58)
        }
    }
    this.tL.needsUpdate = true
    const A = this.u.uLedA.value,
      B = this.u.uLedB.value
    if (t === 0) {
      A.set(1, 0.14, 0.02)
      B.set(0.05, 0.08, 0.6)
    } else if (t === 1) {
      A.set(0.02, 0.55, 0.12)
      B.set(0.9, 0.5, 0.02)
    } else {
      A.set(0.62, 0.02, 0.03)
      B.set(0.03, 0.06, 0.42)
    }
    void c
  }
  time() {
    const c = Math.max(0, Math.ceil(this.match.clock))
    return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`
  }
  board() {
    const g = this.cS.getContext('2d'),
      M = this.match
    g.fillStyle = '#070a14'
    g.fillRect(0, 0, 1024, 124)
    g.fillStyle = '#d8521c'
    g.fillRect(0, 0, 18, 124)
    g.fillStyle = '#e8b820'
    g.fillRect(1006, 0, 18, 124)
    word(g, 'TAPPARA', 180, 64, 66, 270, '#fff')
    word(g, 'ILVES', 846, 64, 66, 220, '#fff')
    word(g, String(M.score[0]), 382, 66, 104, 0, '#ffb066')
    word(g, String(M.score[1]), 642, 66, 104, 0, '#ffe680')
    word(g, this.time(), 512, 44, 62, 0, '#fff')
    word(g, `${M.period}. ERÄ`, 512, 96, 34, 0, '#b8c4d8')
    this.tS.needsUpdate = true
  }
  // ---- somebody comes in
  enter() {
    const S = this.S,
      sc = this.scene,
      p = at(DOOR_S, HALL.d1 - 1.3)
    this.lp = { x: p.x, z: p.z }
    this.view = 'walk'
    this.tv = 0
    this.fy = undefined
    S.yaw = this.toYaw(-p.nx, -p.nz)
    S.pitch = 0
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
      a.intensity = 1.6
    }
    if (sc.fog) sc.fog.density = 0
    this.stand.enter()
    this.on = true
    this.move(0)
    this.sound2.start()
    {
      const b = document.querySelector('#tram')
      if (b) b.style.visibility = 'hidden'
    }
  }
  leave() {
    const s = this.was,
      a = this.ao?.configuration,
      F = this.crowd.folk
    if (this.match.me) this.offIce()
    for (const [o, v] of this.hide) o.visible = v
    this.g.visible = false
    if (a) {
      a.aoRadius = s.ao[0]
      a.intensity = s.ao[1]
    }
    if (this.scene.fog) this.scene.fog.density = s.fog
    this.stand.leave()
    F.live = s.live
    F.act = s.act
    F.st = 0
    U.uWB.value.copy(s.wb)
    this.bloom.enabled = s.bl[0]
    this.bloom.strength = s.bl[1]
    this.bloom.threshold = s.bl[2]
    if (this.grade.uniforms.k) this.grade.uniforms.k.value = s.k
    this.on = false
    this.sound2.stop()
    {
      const b = document.querySelector('#tram')
      if (b) b.style.visibility = ''
    }
  }
  toYaw(x, z) {
    const w = V3(x, 0, z).applyAxisAngle(V3(0, 1, 0), ROT)
    return Math.atan2(-w.x, -w.z)
  }
  // ---- where one can walk: corridor, openings, the way above the lower seats, the stairs, round the boards
  zone(x, z) {
    const { s, d } = where(x, z),
      near = (L, w) => {
        for (const a of L) {
          let e = Math.abs(s - a)
          e = Math.min(e, LEN - e)
          if (e < w) return true
        }
        return false
      },
      k = Math.abs(s) >= 0 ? 1 : 1
    void k
    if (d > HALL.d1 - 0.35) return false
    if (d > HALL.d0 + 0.28) {
      if (d < HALL.d0 + 1.0)
        for (const [m, w] of this.H.M.kiosk) {
          let e = Math.abs(s - m)
          e = Math.min(e, LEN - e)
          if (e < w + 0.25) return false
        }
      for (const c of this.H.M.cols) if (Math.abs(x - c[0]) < 0.75 && Math.abs(z - c[1]) < 0.75) return false
      return true
    }
    if (d > WALL - 0.3) return near(GATE, 1.05)
    if (d > TOP.d + 0.2) return true
    if (d > 1.95) {
      const q = this.aisle(s, d)
      return q !== null
    }
    if (d < 0.5) return false
    if (Math.abs(z) > HZ && Math.abs(x) < (z > 0 ? 13.6 : 9.9) && d < 2.75) return false
    return true
  }
  aisle(s, d) {
    const sc = this.round(s) ? (8.5 + d) / 8.5 : 1
    let b = null,
      e = 9
    for (const a of AISLE) {
      let q = Math.abs(s - a)
      q = Math.min(q, LEN - q) * sc
      if (q < e) {
        e = q
        b = a
      }
    }
    return e < 0.44 ? b : null
  }
  round(s) {
    const p = at(s, 0)
    return Math.abs(p.nx) > 1e-3 && Math.abs(p.nz) > 1e-3
  }
  floor(x, z) {
    const { d } = where(x, z)
    if (d > TOP.d) return TOP.y
    if (d < 1.98) return 0
    if (d < ROW.d0) return ((d - 1.98) / 0.72) * ROW.y0
    return ROW.y0 + ((d - ROW.d0) / ROW.dep) * ROW.up
  }
  walk(dx, dz) {
    const p = this.lp
    if (this.zone(p.x + dx, p.z + dz)) {
      p.x += dx
      p.z += dz
      return
    }
    const { s, d } = where(p.x, p.z),
      n = at(s, d, {}),
      r = dx * n.nx + dz * n.nz,
      tx = -n.nz,
      tz = n.nx,
      t = dx * tx + dz * tz
    if (this.zone(p.x + n.nx * r, p.z + n.nz * r)) {
      p.x += n.nx * r
      p.z += n.nz * r
    } else if (this.zone(p.x + tx * t, p.z + tz * t)) {
      p.x += tx * t
      p.z += tz * t
    }
  }
  move(dt) {
    const C = this.camera,
      S = this.S
    if (S.photo?.on) {
      S.photo.cam()
      C.updateMatrixWorld(true)
      return
    }
    if (S.moments?.view(dt)) return // the penalty shots have a camera of their own
    const K = this.K,
      I = this.input,
      p = this.lp,
      an = Math.hypot(I.x, I.y),
      pad = an > 0.2,
      f = pad ? -I.y : (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0),
      s = pad ? I.x : (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0),
      l = Math.hypot(f, s) || 1,
      on = (f || s) && S.play,
      y = S.yaw - ROT
    let fov = 62
    const X = (-Math.sin(y) * f + Math.cos(y) * s) / l,
      Z = (-Math.cos(y) * f - Math.sin(y) * s) / l
    if (this.view === 'play') {
      this.skate(dt, on ? X : 0, on ? Z : 0, Math.min(1, pad ? an : 1))
      const m = this.match.me
      p.x = m.x
      p.z = m.z
      if (this.tv) (this.tele(C, dt, true), (fov = this.telF))
      else {
        const cp = Math.cos(S.pitch - 0.16),
          D = 4.6 + (m.v || 0) * 0.08,
          q = (this.cq ||= V3(m.x, 0, m.z))
        q.x += (m.x - q.x) * Math.min(1, dt * 9 || 1)
        q.z += (m.z - q.z) * Math.min(1, dt * 9 || 1)
        let cx = q.x + Math.sin(y) * cp * D,
          cz = q.z + Math.cos(y) * cp * D
        const w = where(cx, cz)
        if (w.d > -0.35 && !(Math.abs(cx) > 27)) {
          const e = at(w.s, -0.35)
          cx = e.x
          cz = e.z
        }
        this.world(cx, cz, C.position)
        C.position.y = Y0 + Math.max(0.5, 1.75 - Math.sin(S.pitch - 0.16) * D)
        C.rotation.set(S.pitch - 0.1, S.yaw, 0, 'YXZ')
        fov = 64
      }
    } else if (this.tv) {
      this.tele(C, dt, true)
      fov = this.telF
      if (on && this.view === 'walk') this.tv = 0
    } else if (this.view === 'seat') {
      const q = this.at_
      this.world(q[0], q[2], C.position)
      C.position.y =
        Y0 +
        q[1] +
        1.2 +
        (this.stood =
          (this.stood || 0) + ((this.T - this.goalT < 7 ? 0.45 : 0) - (this.stood || 0)) * Math.min(1, dt * 3))
      C.rotation.set(S.pitch, S.yaw, 0, 'YXZ')
      fov = K.ShiftLeft || K.ShiftRight ? 26 : 62
      S.speed = 0
    } else {
      const top = K.ShiftLeft || K.ShiftRight ? 3.6 : pad ? 0.6 + 1.6 * Math.min(1, an) : 1.8
      S.speed += ((on ? top : 0) - S.speed) * Math.min(1, dt * (on ? 5.5 : 8))
      if (on) {
        this.mx = X
        this.mz = Z
        S.face = Math.atan2(-X, -Z) + ROT
      }
      const ox = p.x,
        oz = p.z
      this.walk((this.mx || 0) * S.speed * dt, (this.mz || 0) * S.speed * dt)
      const h = this.floor(p.x, p.z),
        m = Math.hypot(p.x - ox, p.z - oz)
      this.fy =
        this.fy === undefined || !dt || Math.abs(this.fy - h) > 2 ? h : this.fy + (h - this.fy) * Math.min(1, dt * 10)
      const pp = S.ph
      S.ph += (Math.min(S.speed * dt, m) * Math.PI) / (0.72 + 0.16 * S.speed)
      if (Math.floor(S.ph / Math.PI) !== Math.floor(pp / Math.PI) && S.speed > 0.5) this.step()
      const H = Y0 + this.fy,
        b = Math.min(1, S.speed / 5)
      this.world(p.x, p.z, S.p)
      if (!S.cam) C.position.set(S.p.x, H + 1.66 + Math.abs(Math.sin(S.ph)) * 0.03 * b, S.p.z)
      else {
        const cp = Math.cos(S.pitch)
        let d = 0.4
        for (let q = 0.4; q <= 2.6; q += 0.15) {
          const cx = p.x + Math.sin(y) * cp * q + Math.cos(y) * 0.35,
            cz = p.z + Math.cos(y) * cp * q - Math.sin(y) * 0.35,
            w = where(cx, cz)
          if (w.d > HALL.d1 - 0.3 || (w.d > WALL - 0.3 && w.d < HALL.d0 + 0.3 && !this.zone(cx, cz)) || w.d < 0.3) break
          d = q
        }
        this.world(
          p.x + Math.sin(y) * cp * d + Math.cos(y) * 0.35,
          p.z + Math.cos(y) * cp * d - Math.sin(y) * 0.35,
          C.position
        )
        C.position.y = H + Math.max(0.4, 1.62 - Math.sin(S.pitch) * d)
      }
      C.rotation.set(S.pitch, S.yaw, 0, 'YXZ')
    }
    this.world(p.x, p.z, S.p)
    S.p.y = Y0 + (this.view === 'seat' ? this.at_[1] : this.view === 'play' ? 0 : this.fy || 0)
    S.on = true
    S.vy = 0
    if (Math.abs(C.fov - fov) > 0.05) {
      C.fov += (fov - C.fov) * (dt && !this.tv ? Math.min(1, dt * 8) : 1)
      C.updateProjectionMatrix()
    }
    C.updateMatrixWorld(true)
  }
  roam(q, x, y, z, c0, range) {
    const c = Math.cos(ROT),
      s = Math.sin(ROT),
      l = q.clone().applyMatrix4(this.im),
      X = l.x + x * c - z * s,
      Z = l.z + x * s + z * c,
      d = where(X, Z).d,
      h = q.y + y - Y0
    let H
    if (d > WALL - 0.5) {
      if (!this.zone(X, Z) || h > HALL.y + 3.5) return
      H = Math.max(HALL.y + 0.3, h)
    } else H = cl(h, (d < 0.3 ? 0 : this.floor(X, Z)) + 0.35, 22.5)
    if (Math.abs(X) < 5.6 && Math.abs(Z) < 5.6 && H > CUBE.y0 - 1) return
    const w = this.world(X, Z)
    if (Math.hypot(w.x - c0.x, w.z - c0.z) < range) q.set(w.x, Y0 + H, w.z)
  } // the free camera of the photo mode
  step() {
    const s = this.sound,
      run = this.S.speed > 2.6 ? 'run' : 'walk',
      b = s.idx?.footsteps?.takes?.stone?.[run]
    if (!s.x) return
    if (b?.length && s.buf('footsteps')) {
      const [off, dur] = b[(Math.random() * b.length) | 0]
      s.shot('footsteps', 0.16 + Math.random() * 0.05, { off, dur, rate: 0.9 + Math.random() * 0.1 })
    } else s.step(0)
  }
  // ---- the camera of the television: high at the side, it follows the puck a little late; at a goal close to the scorer
  tele(C, dt, world) {
    const M = this.match,
      p = M.puck,
      q = (this.tq ||= { x: 0, z: 0, f: 26 })
    const k = Math.min(1, dt * 2.2)
    let tx = p.x + p.vx * 0.25,
      tz = p.z * 0.7,
      f = 25
    const close = M.state === 'goal' && M.st > 0.8 && M.who,
      wide = M.state === 'break'
    if (close) {
      tx = M.who.x
      tz = M.who.z
      f = 9
    } else if (M.state === 'line') f = 19
    if (wide) f = 38
    q.x += (cl(tx, -25, 25) - q.x) * k
    q.z += (tz - q.z) * k
    q.f += (f - q.f) * Math.min(1, dt * 1.6)
    const e = V3(q.x * 0.22, 14.6, -HZ - 21.5),
      a = V3(q.x, 0.8, q.z).sub(e),
      h = Math.hypot(a.x, a.z)
    const y = Math.atan2(-a.x, -a.z),
      pt = Math.atan2(a.y, h)
    C.position.copy(world ? e.applyMatrix4(this.g.matrixWorld) : e)
    C.rotation.set(pt, y + (world ? ROT : 0), 0, 'YXZ')
    this.telF = q.f
  }
  // ---- playing oneself
  onIce(t) {
    const M = this.match,
      m = M.men.find((q) => q.t === t && q.r === 'C')
    M.me = m
    m.x = 0
    m.z = 12.2
    m.vx = m.vz = 0
    m.hold = 0
    this.view = 'play'
    this.tv = this.S.cam = 0
    this.cq = null
    this.S.yaw = this.toYaw(M.dir(t), -0.35)
    this.S.pitch = -0.02
    const me = this.input.pad
    this.toast(
      `You skate for ${t ? 'Ilves' : 'Tappara'}`,
      me
        ? `Left stick skates, ${pad('R2')} is full speed, ${pad('A')} shoots (hold for a slap shot), ${pad('Y')} passes, ${pad('X')} changes the camera. Come back to the gate between the benches to leave.`
        : 'W A S D skates, Shift is full speed, Space or the mouse button shoots (hold for a slap shot), E passes, V changes the camera. Come back to the gate between the benches to leave.',
      11000
    )
    this.md ||=
      (addEventListener('mousedown', (e) => {
        if (this.on && this.view === 'play' && e.button === 0) this.mb = 1
      }),
      addEventListener('mouseup', () => (this.mb = 0)),
      1)
  }
  offIce() {
    this.match.me = null
    this.view = 'walk'
    this.tv = 0
    const p = at(where(this.lp.x < 0 ? -14.3 : 14.3, 15.25).s, where(this.lp.x < 0 ? -14.3 : 14.3, 15.25).d)
    this.lp = { x: p.x, z: p.z }
    this.fy = undefined
    this.S.yaw = this.toYaw(-p.nx, -p.nz)
  }
  skate(dt, X, Z, k) {
    const M = this.match,
      m = M.me,
      K = this.K,
      on = X || Z,
      run = K.ShiftLeft || K.ShiftRight
    m.look = [m.x - Math.sin(this.S.yaw - ROT) * 8, m.z - Math.cos(this.S.yaw - ROT) * 8]
    if (M.state === 'play') {
      if (on) M.to(m, m.x + X * 6, m.z + Z * 6, (run ? 1.06 : 0.78) * k, 0)
      else M.to(m, m.x + m.vx * 0.9, m.z + m.vz * 0.9, 0.5, 0.9)
    } else if (M.state === 'stop' && on) M.to(m, m.x + X * 6, m.z + Z * 6, 0.5, 0)
    const sh = (K.Space || this.mb) && M.state === 'play'
    if (sh) this.chg = (this.chg || 0) + dt
    else if (this.chg) {
      if (M.puck.own === m && !m.act) {
        const d = M.dir(m.t),
          y = this.S.yaw - ROT,
          vx = -Math.sin(y),
          vz = -Math.cos(y),
          D = d * GOAL_X - M.puck.x
        let tz = vx * d > 0.2 ? M.puck.z + (vz / vx) * D : 0
        tz = cl(tz, -3, 3)
        if (Math.abs(tz) < 1.8) tz = cl(tz, -0.78, 0.78)
        m.aim = [0.12 + cl(this.S.pitch + 0.1, 0, 0.25) * 4 + Math.random() * 0.3, tz]
        m.pow = 0.85 + Math.min(0.3, this.chg * 0.4)
        M.wind(m, this.chg > 0.28 ? 'slap' : 'wrist')
      }
      this.chg = 0
    }
  }
  key(c) {
    if (c === 'KeyV') {
      if (this.view !== 'walk') {
        this.tv = this.tv ? 0 : 1
        return true
      }
      if (this.tv) {
        this.tv = 0
        this.S.cam = 0
        return true
      }
      if (this.S.cam === 1 && this.canSee()) {
        this.tv = 1
        return true
      }
      return false
    }
    if (c === 'KeyE' && this.view === 'play' && !this.offer()) {
      const M = this.match,
        m = M.me,
        y = this.S.yaw - ROT
      if (M.puck.own === m) {
        const q = M.mate(m, M.dir(m.t), [-Math.sin(y), -Math.cos(y)])
        if (q) M.pass(m, q)
      } else if (M.puck.own && M.puck.own.t === m.t && M.puck.own.r !== 'G') M.pass(M.puck.own, m)
      return true
    }
    return false
  }
  canSee() {
    return where(this.lp.x, this.lp.z).d < WALL
  }
  // ---- offers
  offer() {
    const p = this.lp,
      S = this.S,
      y = S.yaw - ROT,
      fx = -Math.sin(y),
      fz = -Math.cos(y),
      T = 'hall'
    if (this.view === 'seat') return { t: T, up: 1, s: 'stand up' }
    if (this.view === 'play') {
      const m = this.match.me
      return m.z > 11.9 && Math.abs(m.x) < 2.4 && this.match.puck.own !== m
        ? { t: T, off: 1, s: 'leave the ice' }
        : null
    }
    const { s, d } = where(p.x, p.z),
      o = at(DOOR_S, HALL.d1)
    if (Math.hypot(p.x - o.x, p.z - o.z) < 3.2 && fx * o.nx + fz * o.nz > 0.1)
      return { t: T, out: 0, s: 'go out to the street' }
    if (d < 2.3 && Math.hypot(p.x - 14.3, p.z - 15.2) < 2.6)
      return { t: T, ice: 0, s: 'put on skates and play for Tappara' }
    if (d < 2.3 && Math.hypot(p.x + 14.3, p.z - 15.2) < 2.6)
      return { t: T, ice: 1, s: 'put on skates and play for Ilves' }
    if (d > ROW.d0 && d < TOP.d) {
      const q = this.stand.free_(p.x, p.z)
      if (q) return { t: T, seat: q, s: 'take a seat' }
    }
    void s
    return null
  }
  use(n) {
    if (n.out !== undefined) return this.exit(n.out)
    if (n.ice !== undefined) return this.fade(() => this.onIce(n.ice))
    if (n.off) return this.fade(() => this.offIce())
    if (n.up) {
      this.view = 'walk'
      this.tv = 0
      const q = this.at_,
        a = at(this.aisleOf(q), rowD(q[5]) + 0.35)
      this.lp = { x: a.x, z: a.z }
      this.fy = undefined
      this.stand.near(true)
      return
    }
    if (n.seat) {
      this.at_ = n.seat
      this.view = 'seat'
      this.S.cam = 0
      this.S.yaw = this.toYaw(-n.seat[0] * 0.8, -n.seat[2])
      this.S.pitch = -0.16
      this.stood = 0
      this.stand.near(true)
      if (!this.told) {
        this.told = 1
        this.toast(
          'Your seat',
          `${key('V')} shows the television picture, ${key('E')} stands up${this.input.pad ? '' : ', hold Shift to look closer'}.`,
          6500
        )
      }
    }
  }
  aisleOf(q) {
    let b = AISLE[0],
      e = 1e9
    for (const a of AISLE) {
      let d = Math.abs(a - q[7])
      d = Math.min(d, LEN - d)
      if (d < e) {
        e = d
        b = a
      }
    }
    return b
  }
  hud() {
    const M = this.match
    return ['Nokia Arena', `Tappara ${M.score[0]}, Ilves ${M.score[1]}, period ${M.period}, ${this.time()} left`]
  }
  // ---- bones and places of the men
  pose(dt) {
    const R = this.body.rig,
      L = this.all,
      M = this.match,
      e = this.u.uEye.value,
      n = { skater: 0, skater1: 0, goal: 0, goal1: 0 }
    let s = 0
    const hid = null
    for (let i = 0; i < L.length; i++) {
      const m = L[i]
      if (m === hid) continue
      if (!m.sit || !((this.fr + i) % 4)) (m.pose || pose)(R, i, m, M.puck, m.sit ? dt * 4 : dt, m.sit ? 0.32 : 0)
      const d = Math.hypot(m.x - e.x, m.z - e.z, e.y),
        G = m.r === 'G',
        k =
          (G ? 'goal' : 'skater') +
          (d > (this.low ? 6 : 17) * (this.camera.fov < 40 && this.on ? 62 / this.camera.fov : 1) ? '1' : '')
      this.men[k].A.setXYZW(n[k]++, i, m.ref ? 2 : m.t, m.no || 0, G ? 1 : 0)
      if (!m.sit) this.sA.setXYZW(s++, m.x, 0, m.z, 1)
    }
    for (const k in n) {
      const q = this.men[k]
      q.A.needsUpdate = true
      q.m.geometry.instanceCount = n[k]
      q.m.visible = n[k] > 0
      if (q.v) {
        q.v.geometry.instanceCount = n[k]
        q.v.visible = n[k] > 0
      }
    }
    this.shade.geometry.instanceCount = s
    this.sA.needsUpdate = true
    this.tB.needsUpdate = true
    const p = M.puck
    this.puck.position.set(p.x, p.y, p.z)
    this.puck.rotation.y += dt * 9
  }
  // ---- pictures inside the picture: the ice from below, the television
  extra() {
    const r = this.renderer,
      u = this.u,
      C = this.camera,
      sc = this.scene,
      old = r.getRenderTarget(),
      hide = (l, f) => {
        const w = l.map((o) => o && o.visible)
        l.forEach((o) => o && (o.visible = false))
        f()
        l.forEach((o, i) => o && (o.visible = w[i]))
      },
      eye = u.uEye.value.clone(),
      cards = this.stand.mesh,
      folk = this.crowd.folk.g
    if (C.position.y > Y0 && where(eye.x, eye.z).d < WALL + 1) {
      const V = this.camR,
        p = C.position,
        q = V3(0, 0, -1).applyQuaternion(C.quaternion),
        up = V3(0, 1, 0).applyQuaternion(C.quaternion)
      V.position.set(p.x, 2 * Y0 - p.y, p.z)
      V.up.set(up.x, -up.y, up.z).negate()
      V.up.set(-up.x, up.y, -up.z)
      V.lookAt(p.x + q.x, 2 * Y0 - (p.y + q.y), p.z + q.z)
      V.projectionMatrix.copy(C.projectionMatrix)
      V.projectionMatrixInverse.copy(C.projectionMatrixInverse)
      V.updateMatrixWorld(true)
      V.matrixWorldInverse.copy(V.matrixWorld).invert()
      u.uRM.value
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(V.projectionMatrix)
        .multiply(V.matrixWorldInverse)
        .multiply(this.g.matrixWorld)
      u.uEye.value.copy(V.position).applyMatrix4(this.im)
      u.uMir.value = 1
      hide([this.ice, this.glass, this.seats, cards, folk, this.shade, this.men.skater.v], () => {
        r.setRenderTarget(this.rtR)
        r.clear()
        r.render(sc, V)
      })
    }
    if (this.fr % (this.low ? 4 : 2) === 0 && !this.tv) {
      const T = this.camT
      this.tele(T, 0.033, true)
      T.fov = this.telF
      T.updateProjectionMatrix()
      T.updateMatrixWorld(true)
      u.uEye.value.copy(T.position).applyMatrix4(this.im)
      u.uMir.value = 1
      u.tTv.value = this.dark
      hide([this.glass, this.seats, folk, this.men.skater.v], () => {
        r.setRenderTarget(this.rtT)
        r.clear()
        r.render(sc, T)
      })
      u.tTv.value = this.rtT.texture
    }
    u.uMir.value = 0
    u.uEye.value.copy(eye)
    r.setRenderTarget(old)
  }
  // ---- one frame
  frame(dt) {
    const r = this.renderer,
      u = this.u,
      C = this.camera,
      S = this.S
    this.T += dt
    this.fr = (this.fr || 0) + 1
    const M = this.match
    for (let t = dt; t > 1e-5; t -= 1 / 60) M.step(Math.min(t, 1 / 60))
    if (this.goalT > 0 && this.T - this.goalT > 7.5 && this.goalBy >= 0) {
      this.goalBy = -1
      this.led()
    }
    const cs = Math.ceil(M.clock)
    if (cs !== this.cs) {
      this.cs = cs
      this.board()
      if (cs % 5 === 0 && !(this.goalBy >= 0)) this.led()
    }
    this.move(dt)
    u.uTime.value = this.T
    u.uGoal.value = this.T - this.goalT < 4 ? this.goalS : 0
    u.uEye.value.copy(C.position).applyMatrix4(this.im)
    this.pose(dt)
    this.stand.update(dt)
    this.day()
    this.extra()
    r.toneMappingExposure = this.exp ?? 1.22
    this.bloom.enabled = true
    this.bloom.threshold = 1.6
    this.bloom.strength = 0.16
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
  day() {
    const e = this.sky.dir?.y ?? 0.5
    this.sky.sun.intensity = 0
    this.u.uSky.value = 0.05 + 1.1 * ss(-0.1, 0.35, e)
    const d = where(this.u.uEye.value.x, this.u.uEye.value.z).d,
      h = d > WALL ? 1 : 0
    const k = h ? 0.62 : 0.26
    CABL.uInA.value.set(k * 1.0, k * 1.04, k * 1.12)
    for (const n of ['uInN', 'uInP']) CABL[n].value.set(0.3, 0.31, 0.33).multiplyScalar(h ? 0.6 : 0.55)
    CABL.uInX.value.set(Math.cos(ROT), 0, -Math.sin(ROT))
    U.uWB.value.set(0, 0, 0)
  }
  noise(dt) {
    const s = this.sound
    if (!s.x) return
    const a = this.S.p,
      g = (this.gy ||= this.W.ground(a.x, a.z) + 1.6),
      d = where(this.u.uEye.value.x, this.u.uEye.value.z).d
    s.update({
      high: 0,
      wind: 0,
      water: 0,
      rain: 0,
      drive: false,
      v: 0,
      thr: 0,
      S: this.S,
      dt,
      pos: { x: a.x, y: g, z: a.z },
      yaw: this.S.yaw,
      pitch: this.S.pitch,
      hour: 12,
      snow: 1,
      mode: 'walk',
      W: this.W,
      traffic: (this.quiet ||= { cars: [], trams: [], parked: [], ride: { deaf: 0.05 }, near: [] })
    })
    this.sound2.update(dt, {
      out: d > WALL,
      near: cl(1 - d / 30, 0, 1),
      M: this.match,
      eye: this.u.uEye.value,
      me: this.match.me
    })
  }
}
export { SPOTS, UP, HX, CUBE, LEN, TOP, CARD_V, CARD_F, rowY, HALL }
