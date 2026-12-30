import { cloudProjection } from './cloudshade.js'
import * as THREE from 'three'
import { U, SUN } from './shared.js'
import { QUAL } from './quality.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { PH, getJSON, getBitmap, bmpTex } from './materials.js'
import { photo } from './texgpu.js'
import { GQ } from './gpuq.js'
import { LAMPS, pickLamps } from './lamps.js'
import { EYE } from './eye.js'
import { glide, stepMid } from './sunmath.js'
const C = (h) => new THREE.Color(h)
// alt, zenith, horizon, glow, sun colour, sun power, ambient, exposure
const K = [
  [-18, C('#03050c'), C('#0a0f1c'), C('#0c1220'), C('#8fa6d8'), 0.14, 0.16, 1.5],
  [-9, C('#070b17'), C('#171e33'), C('#3a3050'), C('#8fa6d8'), 0.1, 0.24, 1.5],
  [-4, C('#14264f'), C('#46587f'), C('#c0705a'), C('#ff8a5a'), 0.0, 0.6, 1.5],
  [0, C('#3a5c90'), C('#98a0b4'), C('#ff9a55'), C('#ff8b4a'), 0.8, 0.85, 1.25],
  [5, C('#4676ae'), C('#b9c5d1'), C('#ffc185'), C('#ffbd86'), 2.7, 1.0, 1.1],
  [15, C('#4a80c0'), C('#c0d3e3'), C('#ffe3bf'), C('#ffe2c2'), 4.2, 1.05, 0.98],
  [52, C('#4079bf'), C('#bdd4e8'), C('#fff4e0'), C('#fff3e2'), 5.2, 1.05, 0.88]
]
const frag = `
uniform vec3 uZ,uH,uG,uSD,uSC; uniform float uCloud,uT,uStars,uSunP,uEnv; uniform sampler2D tW; varying vec3 vD;
float fb(vec2 p){ return texture2D(tW,p).a*.6+texture2D(tW,p*2.7+.3).a*.28+texture2D(tW,p*7.3+.7).b*.12; }
float hash(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); float mu=dot(d,uSD);
 vec3 c=mix(uH,uZ,pow(1.-exp(-y*3.6),.8));
 float hz=exp(-y*5.5); float az=max(0.,.5+.5*dot(normalize(d.xz+1e-5),normalize(uSD.xz+1e-5)));
 c=mix(c,uG,hz*pow(az,3.5)*.55*smoothstep(.75,.0,uSD.y)); c+=uG*pow(max(mu,0.),9.)*.13+uG*pow(max(mu,0.),90.)*.35*min(1.,uSunP);
 if(uStars>.01&&d.y>0.){ vec3 g=floor(d*220.); float s=hash(g); vec3 f=fract(d*220.)-.5; c+=step(.9975,s)*smoothstep(.45,.05,length(f))*uStars*(.4+hash(g+3.)*1.2); }
 float disc=smoothstep(.99992,.99997,mu); 
 float cl=0.;
 if(d.y>.012){ vec2 p=d.xz/(d.y+.09)*.15+uT*.0006; float n=fb(p); float th=mix(.64,.26,uCloud); cl=smoothstep(th,th+.24,n); float th2=fb(p+normalize(uSD.xz+1e-4)*.02); float lit=clamp((n-th2)*2.2+.55,0.,1.);
  vec3 cs=mix(uZ*.55+uH*.42,uH*.55+uSC*(.09*uSunP)+uG*.1,lit); cs=mix(cs,mix(uH,uZ,.35)*.8,smoothstep(.75,1.,uCloud)); cs+=uSC*pow(max(mu,0.),14.)*.25*uSunP*.3*(1.-cl*.7); cl*=smoothstep(.012,.14,d.y); c=mix(c,cs,cl*.95); }
 c+=uSC*disc*(1.-cl)*30.*min(1.,uSunP)*(1.-uEnv);
 if(d.y<0.) c=mix(uH,uH*vec3(.34,.36,.33),smoothstep(0.,-.12,d.y));
 if(uEnv>.5){ float l=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(l)*vec3(1.04,1.,.94),.72); }
 gl_FragColor=vec4(clamp(c,0.,60.),1.); }`
// ---------------------------------------------------------------- photographed skies (CC0, public/photo/materials/sky)
// Two pictures at a time: the current one and the next one fading in. Azimuth is turned so the glow sits at the game sun,
// height is bent a little for the same reason. Radiance L = y/(1-y); all pictures share one scale (median sky 0.35).
const V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w)
Object.assign(U, {
  uMist: { value: 0 },
  uWB: { value: new THREE.Vector3() },
  uTn: { value: 0 } /* 1: the daylight film, 0: the film for the night and for rooms */,
  tSkA: { value: null },
  tSkB: { value: null },
  pSkA: { value: V4() },
  pSkB: { value: V4() },
  uSkM: { value: 0 },
  uSkOn: { value: 0 },
  uHzC: { value: C(0) },
  uHzG: { value: C(0) },
  uHzS: { value: V4(1, 0, 2, 0) }
})
export const skyFD = `
uniform sampler2D tSkA,tSkB; uniform vec4 pSkA,pSkB,uHzS; uniform float uSkM; uniform vec3 uHzC,uHzG;
vec3 blu(vec3 c,float k){ float t=clamp((c.b-c.r)/max(c.b,1e-4)*1.8,0.,1.)*(k>.59&&k<.76?0.:k); return c*mix(vec3(1.),vec3(.80,1.22,1.34),t); } // open blue between the clouds towards the northern summer sky; clouds stay white
float skA(vec3 d,float x){ float a=atan(d.z,d.x); return x>50.?x-100.-a:a+x; } // over 100: mirrored
vec3 tame(vec3 c,vec4 k){ float l=dot(c,vec3(.25,.6,.15))/max(k.z,1e-5); if(abs(k.w-.5)<.02) c*=mix(vec3(1.),vec3(1.06,.90,.62),smoothstep(.8,3.,l))/(1.+.42*l); else if(abs(k.w-.2)<.02) c*=.42/max(l,.42); else if(abs(k.w-.35)<.02) c*=vec3(.97,.84,1.); else if(abs(k.w-.15)<.02) c*=1.3; else if(k.w>.59&&k.w<.76) c*=mix(vec3(1.),vec3(.40,1.30,2.50),(k.w-.6)/.15); return c; } // sunset: the film keeps the orange; snow: no sun behind the cloud; clear: less turquoise
// blue hour over snow: light and pale where the sun went down, deep blue on the other side (measured in a photo from Haemeensilta; more than this burns out to a neon green). e: degrees above the horizon
vec3 bhM(vec3 d,float e,float w){ if(w<.6||w>.76) return vec3(1.); float a=max(.5+.5*dot(normalize(d.xz+1e-5),uHzS.xy),0.); vec3 m=vec3(.20,.32,.42)*(1.-.35*smoothstep(6.,24.,e))+vec3(1.1,1.7,1.05)*pow(vec3(a),vec3(3.,2.6,2.2))*exp(-e*vec3(.090,.055,.040)); return mix(vec3(1.),m,(w-.6)/.15); }
vec3 skT(sampler2D t,vec4 k,vec3 d,float l){ float e=degrees(asin(clamp(d.y,-1.,1.))),a=skA(d,k.x); e+=k.y*max(e,0.)*(90.-max(e,0.)); vec3 y=min(textureLod(t,vec2(a*.15915494+.5,clamp((90.-e)/101.25,.0,.985)),l).rgb,vec3(.985)); vec3 q_=tame(blu(y/(1.-y),k.w)*k.z,k); q_*=bhM(d,max(e,0.),k.w); float an_=smoothstep(.55,-.75,dot(normalize(d.xz+1e-5),uHzS.xy))*(k.w>.45&&k.w<.55?1.:0.); // the side away from a setting sun is light too
 if(k.w>.001&&k.w<.101) q_*=mix(vec3(1.),mix(vec3(.64),vec3(.56,.52,.54),smoothstep(0.,12.,e)),k.w*10.); // a cloudless sky under a high sun is no lighter than the street: measured on four photographs of the city
 if(k.w>.9){ float s_=clamp((q_.b-q_.r)/max(q_.b,1e-4)*1.5-.15,0.,1.); q_=mix(q_,vec3(dot(q_,vec3(.25,.6,.15))),.16*s_)*(1.+.85*s_); } return q_*(1.+an_*vec3(1.95,2.05,1.95)*exp(-max(d.y,0.)*1.6)); }
vec3 hazeL(vec3 d){ float a=max(.5+.5*dot(normalize(d.xz+1e-5),uHzS.xy),0.); return (uHzC+uHzG*pow(a,uHzS.z))*bhM(d,degrees(asin(clamp(d.y,0.,1.))),uSkM>.5?pSkB.w:pSkA.w); }
vec3 skyL(vec3 d,float l){ vec3 u=vec3(d.x,max(d.y,.004),d.z); vec3 c=uSkM<.999?skT(tSkA,pSkA,u,l):vec3(0.); if(uSkM>.001) c=mix(c,skT(tSkB,pSkB,u,l),uSkM); return c; }`
// haze: a = 1-exp(-beta*d) towards the horizon colour of that direction. Shared by every material through the stock fog chunks.
const FS = { x: 1, y: 0, z: 2, w: 0 },
  FG = { x: 0, y: 0, z: 0 },
  FM = { x: 0, y: 0.2, z: 0, w: 0 }
{
  const H = THREE.ShaderChunk
  H.fog_pars_vertex = H.fog_pars_vertex.replace(
    'varying float vFogDepth;',
    'varying float vFogDepth; varying vec3 vFogW;'
  )
  H.fog_vertex = H.fog_vertex.replace(
    'vFogDepth = - mvPosition.z;',
    'vFogDepth = - mvPosition.z; vFogW = ( vec4( mvPosition.xyz, 0. ) * viewMatrix ).xyz;'
  )
  H.fog_pars_fragment = H.fog_pars_fragment.replace(
    'varying float vFogDepth;',
    `varying float vFogDepth; varying vec3 vFogW; uniform vec4 fogSun,fogMist; uniform vec3 fogGlow;
// mist that lies on a lake on a cold morning, thickest at the water (fogMist: height of the eye over the lake, 1/thickness, density, time): what of it lies on the way to w
float mistL(vec3 w){ if(fogMist.z<1e-6) return 0.; float q=clamp(w.y*fogMist.y,-60.,60.); vec2 p=cameraPosition.xz+w.xz; return fogMist.z*length(w)*exp(-clamp(fogMist.x*fogMist.y,-.5,60.))*(abs(q)<1e-3?1.:(1.-exp(-q))/q)*max(.15,.75+.45*sin(p.x*.011+fogMist.w)*sin(p.y*.014-fogMist.w*.7)+.3*sin(p.x*.031+p.y*.023)); }`
  )
  H.fog_fragment = `#ifdef USE_FOG\n vec3 fogC_=fogColor;\n #ifdef FOG_EXP2\n float fogFactor=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth); if(fogSun.w>.5){ fogFactor=1.-exp(-fogDensity*length(vFogW)-mistL(vFogW)); fogC_+=fogGlow*pow(max(.5+.5*dot(normalize(vFogW.xz+1e-5),fogSun.xy),0.),fogSun.z); }\n #else\n float fogFactor=smoothstep(fogNear,fogFar,vFogDepth);\n #endif\n gl_FragColor.rgb=mix(gl_FragColor.rgb,fogC_,fogFactor);\n#endif\n`
  for (const l of Object.values(THREE.ShaderLib))
    if (l.uniforms?.fogColor) {
      l.uniforms.fogSun = { value: FS }
      l.uniforms.fogMist = { value: FM }
      l.uniforms.fogGlow = { value: FG }
    } // plain objects are shared, not copied, when materials are built
  // film curve for the photographic light: shoulder like a camera, no crushed shadows
  H.tonemapping_pars_fragment = H.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    `uniform vec3 uWB; uniform float uTn; vec3 CustomToneMapping( vec3 c ) { c*=toneMappingExposure*(1.+uWB); c=max(c,vec3(0.)); float l=dot(c,vec3(.2126,.7152,.0722)); vec3 a=1.-exp(-c*1.25*(c+.016)/(c+.072)); float m=1.-exp(-l*1.25*(l+.016)/(l+.072)); vec3 b=c*(m/max(l,1e-5)); a=saturate(mix(a,min(b,vec3(1.)),.6)); if(uTn<.001) return a;
 // daylight: a curve fitted to 40 photographs of the city beside the same views. Deep darks without a crushed end, and white walls in the sun still lie on a slope, so they keep their texture
 l=dot(c,vec3(.2126,.7152,.0722)); vec4 x=log2(max(vec4(c,l),vec4(1e-5))),y=min((exp2(x*2.1495)+vec4(c,l)*.013)/(exp2(x*1.9592)*1.2341+.1546),vec4(1.)); b=c*(y.a/max(l,1e-5)); return mix(a,mix(y.rgb,min(b,vec3(1.)),.4),uTn); }`
  )
}
const lerpT = (T, x, k = 1) => {
  let i = 0
  while (i < T.length - 2 && x > T[i + 1][0]) i++
  const a = T[i],
    b = T[i + 1],
    t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])))
  return a[k] + (b[k] - a[k]) * t
}
const FT = [
    [-10, 0.05],
    [-6, 0.08],
    [-3, 0.11],
    [0, 0.14],
    [4, 0.17],
    [20, 0.18]
  ],
  ST = [
    [-10, 0.08],
    [-6, 0.15],
    [-3, 0.24],
    [0, 0.36],
    [4, 0.5],
    [20, 0.75]
  ]
const GAIN = [
  [-18, 0.0016],
  [-9, 0.0022],
  [-6.5, 0.007],
  [-4, 0.065],
  [-1.5, 0.17],
  [1.5, 0.32],
  [6, 0.5],
  [12, 0.72],
  [22, 0.95],
  [40, 1]
] // sky brightness against midday
export const EXP = { k: 3.45, p: 0.62, dusk: 6.5, night: 2.4, sun: 10 } // auto exposure: k*E^-p, held down when street lamps take over
const photoSky = `${skyFD}
uniform float uBeta,uCity,uTime,uWnd,uSkE; uniform vec3 uSD,uSun; uniform vec4 uCty,uMoo,uFM; uniform float uStar; uniform sampler2D tW; varying vec3 vD;
float hs_(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
// stars where they are few and bright, as a camera shows them over a town: none in the light above the horizon; the disc of the moon with its dark seas (uMoo: direction, light) and its ring in thin haze
vec3 night_(vec3 d,vec3 c){ float px=max(fwidth(d.x)+fwidth(d.y)+fwidth(d.z),1e-5)*.6; if(uStar>.01&&d.y>.04){ vec3 q=d*70.,g=floor(q); float h=hs_(g); if(h>.984){ vec3 o=normalize(g+.3+.4*vec3(hs_(g+7.),hs_(g+13.),hs_(g+29.))); float a=length(o-d),b=pow(hs_(g+3.),7.),w=max(px*.8,.00055),t=.8+.2*sin(uTime*(3.+4.*h)+h*900.); c+=mix(vec3(1.,.86,.70),vec3(.78,.88,1.),hs_(g+5.))*(.10+2.6*b)*t*exp(-a*a/(w*w))*uStar*smoothstep(.05,.45,d.y); } }
 if(uMoo.w>.001){ vec3 m=uMoo.xyz; float a=length(d-m),R=.0062,k=smoothstep(R+px,R-px,a); vec3 X=normalize(cross(m,vec3(0.,1.,0.))),Y=cross(X,m); vec2 u=vec2(dot(d-m,X),dot(d-m,Y))/R; float s=texture2D(tW,u*.055+.37).a*.6+texture2D(tW,u*.16+.11).a*.4; c=mix(c,vec3(1.,.97,.90)*mix(.50,1.,smoothstep(.30,.58,s))*.55*uMoo.w,k); c+=vec3(.75,.86,1.)*uMoo.w*(.020*exp(-a*28.)+.05*exp(-a*150.))*(1.-k); } return c; }
// clouds move: the picture lies on a flat ceiling and slides with the wind, two copies that take turns every 22 seconds
vec3 cel(vec2 p){ float r=dot(p,p),y=(-.12*r+sqrt(1.+r*.9856))/(1.+r); return vec3(p.x*(y+.12),y,p.y*(y+.12)); }
vec3 slide(vec3 d,float mu){ if(uWnd<.01||d.y<.015) return skyL(d,0.); vec2 p=d.xz/(d.y+.12),w=vec2(.83,.55)*.17*uWnd*smoothstep(.9990,.93,mu)*smoothstep(.015,.10,d.y); float t=uTime/44.,a=fract(t),b=fract(t+.5),m=abs(a*2.-1.); m=smoothstep(.15,.85,m); return mix(skyL(cel(p-w*(a-.5)),0.),skyL(cel(p-w*(b-.5)),0.),m); }
void main(){ vec3 d=normalize(vD); float mu=max(dot(d,uSD),0.); vec3 c=slide(d,mu); float y=max(d.y,0.); vec3 h=hazeL(d); c=mix(c,h,1.-exp(-uBeta*900./(y+.012)-(uFM.z>1e-6?uFM.z*exp(-clamp(uFM.x*uFM.y,-.5,60.))/(uFM.y*(y+.004)):0.))); c=night_(d,c); { // the light of the town lies on the haze above it and on the clouds over it: strongest towards the centre (uCty: direction, how far outside, cloud)
  float a_=dot(normalize(d.xz+1e-5),uCty.xy),g_=mix(1.,.35+1.9*pow(max(.5+.5*a_,0.),3.),uCty.z),f_=exp(-y*mix(4.,1.5,uCty.w)); float n_=uCty.w>.01?mix(1.,.25+1.5*smoothstep(.25,.62,texture2D(tW,d.xz/(d.y+.16)*.07+uTime*.0004).a),uCty.w):1.; c+=vec3(1.,.74,.50)*uCity*g_*f_*n_*(1.+2.2*uCty.w); } if(d.y<0.) c=h; else c+=uSun*(smoothstep(.999984,.999991,mu)*9.+pow(mu,9000.)*1.6+pow(mu,700.)*.22); gl_FragColor=vec4(c*uSkE,1.); }`
const envMix = `${skyFD}
uniform sampler2D eA,eB; uniform vec3 uGr,uFl,uFs; uniform float uSat,uCity; varying vec2 v;
vec3 eT(sampler2D t,vec4 k,vec3 d){ float e=degrees(asin(clamp(d.y,-1.,1.))),a=skA(d,k.x); e+=k.y*max(e,0.)*(90.-max(e,0.)); vec3 q=blu(min(texture2D(t,vec2(a*.15915494+.5,.5-e/180.)).rgb,vec3(60.)),k.w)*k.z; return abs(k.w-.2)<.02||k.w>.59&&k.w<.76?tame(q,k):q; }
void main(){ float ph=(v.x-.5)*6.2831853,e=(v.y-.5)*3.14159265; vec3 d=vec3(cos(e)*cos(ph),sin(e),cos(e)*sin(ph)),u=vec3(d.x,max(d.y,.01),d.z); vec3 c=mix(eT(eA,pSkA,u),eT(eB,pSkB,u),uSkM); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l)*vec3(1.02,1.,.97),c,uSat); c+=vec3(1.,.62,.36)*uCity*1.1*exp(-max(d.y,0.)*2.5); float fk=.6*smoothstep(.66,.22,d.y); c=mix(c,mix(uFs,uFl,smoothstep(-.25,.85,dot(normalize(d.xz+1e-5),-uHzS.xy))),fk); c=mix(c,uGr,smoothstep(.01,-.09,d.y)); gl_FragColor=vec4(c,1.); }`
// Finnish summer night: the sun is just under the northern horizon. Pale straw and turquoise there, deep blue overhead. Painted for the sun's depth
// a (0 at -1.5, 1 at -10 degrees) around the glow of the dusk picture, which gives its cloud detail. The same numbers in twiJS feed haze and light.
const TW = [
  [-18, 0.0012],
  [-9, 0.0018],
  [-7, 0.0042],
  [-5.8, 0.014],
  [-4.4, 0.05],
  [-3, 0.11],
  [-1.5, 0.17],
  [1, 0.25]
]
const twiPaint = `uniform sampler2D tS_,tW; uniform vec2 uS; uniform float uA,uEnv; varying vec2 v;
vec3 twi(float e,float g,float a){ vec3 c=mix(mix(vec3(.36,.42,.58),vec3(.07,.19,.62),a),mix(vec3(.07,.205,.68),vec3(.04,.19,.84),a),1.-exp(-e/17.)); float k=pow(g,2.+3.*a),w=pow(1.-a,2.5); c*=mix(vec3(1.),vec3(1.10,.80,.38),k*w*exp(-e/26.)); c+=mix(vec3(.30,.62,.90),vec3(.48,.36,.25),w)*mix(.45,.55,w)*exp(-e/15.)*k+vec3(1.,.47,.19)*mix(1.2,2.7,w)*exp(-e/7.)*pow(k,1.4)+vec3(1.,.31,.07)*mix(2.2,1.5,a)*exp(-e/3.4)*pow(g,6.+8.*a); return c+vec3(.17,.06,.09)*(1.-a)*smoothstep(.55,0.,g)*exp(-pow((e-9.)/6.,2.)); }
void main(){ float ph=(v.x-.5)*6.2831853,e=uEnv>.5?(.5-v.y)*180.:90.-v.y*101.25,g=.5+.5*dot(vec2(cos(ph),sin(ph)),uS),E=max(e,0.); vec3 c=twi(E,g,uA); vec2 u=vec2(v.x,clamp((90.-E)/101.25,0.,.985)); vec3 L=vec3(.3,.5,.2);
 float r=clamp(dot(textureLod(tS_,u,uEnv*3.).rgb,L)/max(dot(textureLod(tS_,u,6.).rgb,L),.02),.45,1.7); c*=mix(vec3(1.),vec3(r,mix(1.,r,.92),mix(1.,r,.84)),.8*smoothstep(0.,3.,E));
 float y=sin(radians(E)); vec2 p=vec2(cos(ph),sin(ph))*cos(radians(E))/(y+.10); float n=texture2D(tW,p*vec2(.05,.16)).a*.55+texture2D(tW,p*vec2(.13,.42)+.3).a*.3+texture2D(tW,p*vec2(.5,1.1)).a*.15,cl=smoothstep(.29,.48,n)*smoothstep(1.,8.,E)*smoothstep(70.,25.,E); c=mix(c,c*mix(vec3(1.05,1.,1.),vec3(.72,.70,.74),pow(1.-uA,3.))+vec3(1.9,.42,.26)*g*g*pow(1.-uA,4.)*exp(-abs(E-12.)/15.)*smoothstep(1.,.35,cl),cl*.85);
 gl_FragColor=vec4(uEnv>.5?c:c/(1.+c),1.); }`
const twiJS = (e, g, a) => {
  const m = (x, y) => x + (y - x) * a,
    X = Math.exp,
    k = g ** (2 + 3 * a),
    w = (1 - a) ** 2.5,
    n = (x, y) => x + (y - x) * w,
    q = 1 - X(-e / 17),
    bv = 0.17 * (1 - a) * Math.min(1, Math.max(0, (0.55 - g) / 0.55)) * X(-(((e - 9) / 6) ** 2))
  return [0, 1, 2].map((i) => {
    const h = m([0.36, 0.42, 0.58][i], [0.07, 0.19, 0.62][i])
    return (
      (h + (m([0.07, 0.205, 0.68][i], [0.04, 0.19, 0.84][i]) - h) * q) *
        (1 + ([1.1, 0.8, 0.38][i] - 1) * k * w * X(-e / 26)) +
      n([0.3, 0.62, 0.9][i], [0.48, 0.36, 0.25][i]) * n(0.45, 0.55) * X(-e / 15) * k +
      [1, 0.47, 0.19][i] * n(1.2, 2.7) * X(-e / 7) * k ** 1.4 +
      [1, 0.31, 0.07][i] * m(2.2, 1.5) * X(-e / 3.4) * g ** (6 + 8 * a) +
      bv * [1, 0.35, 0.53][i]
    )
  })
}
// clear summer weather: until which hour which sky
const LV = {
  overcast: 0.54,
  rain: 0.56,
  cumulus: 0.8,
  cirrus: 1.05,
  clear: 1.05,
  altocumulus: 1.1,
  golden: 1,
  sunset: 2,
  afterglow: 1.1
} // light of each picture
const DAY = [
  [7.6, 'altocumulus'],
  [11.05, 'clear'],
  [12.7, 'cirrus'],
  [14.1, 'cumulus'],
  [15.3, 'cumulus2'],
  [16.9, 'cirrus'],
  [18.4, 'cumulus'],
  [19.6, 'altocumulus'],
  [24, 'clear']
]
class PhotoSky {
  constructor(sky, J) {
    this.s = sky
    this.J = Object.fromEntries(J.skies.map((q) => [q.name, q]))
    this.c = new Map()
    this.mix = 1
    this.t = 0
    this.sat = 0.34
    const r = sky.r
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        ...Object.fromEntries(['tSkA', 'tSkB', 'pSkA', 'pSkB', 'uSkM', 'uHzC', 'uHzG', 'uHzS'].map((k) => [k, U[k]])),
        uBeta: { value: 2e-5 },
        uCity: { value: 0 },
        uTime: U.uTime,
        uWnd: { value: 1 },
        uSkE: U.uSkE,
        uCty: { value: V4(1) },
        uFM: { value: FM },
        uMoo: { value: V4(0, 1) },
        uStar: { value: 0 },
        tW: U.tW,
        uSD: sky.u.uSD,
        uSun: { value: C(0) }
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      vertexShader: sky.mesh.material.vertexShader,
      fragmentShader: photoSky
    })
    this.rt = new THREE.WebGLRenderTarget(512, 256, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false
    })
    this.rt.texture.mapping = THREE.EquirectangularReflectionMapping
    this.em = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        ...this.mat.uniforms,
        eA: { value: null },
        eB: { value: null },
        uGr: { value: C(0) },
        uFl: { value: C(0) },
        uFs: { value: C(0) },
        uSat: { value: 0.55 }
      },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: envMix
    })
    this.q = new FullScreenQuad(this.em)
  }
  // the painted twilight takes the place of the dusk picture; drawn again when the sun has moved an eighth of a degree
  twilight(e, alt) {
    const t = (this.tw ||= (() => {
      const mk = (w, h, mip) =>
          new THREE.WebGLRenderTarget(w, h, {
            type: THREE.HalfFloatType,
            wrapS: THREE.RepeatWrapping,
            minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            generateMipmaps: mip,
            depthBuffer: false
          }),
        w = QUAL.low ? 1024 : 2048
      return {
        bg: mk(w, w * 0.28125, true),
        env: mk(256, 128, false),
        m: new THREE.ShaderMaterial({
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
          uniforms: {
            tS_: { value: null },
            tW: U.tW,
            uS: { value: new THREE.Vector2() },
            uA: { value: 0 },
            uEnv: { value: 0 }
          },
          vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
          fragmentShader: twiPaint
        })
      }
    })())
    if (Math.abs(alt - (e.alt ?? 99)) < 0.125) return
    e.alt = alt
    const a = Math.min(1, Math.max(0, (-1.5 - alt) / 8.5)),
      u = t.m.uniforms,
      r = this.s.r,
      o = r.getRenderTarget(),
      q = this.q.material
    e.src ||= e.bg
    e.bg = t.bg.texture
    e.env = t.env.texture
    u.tS_.value = e.src
    u.uS.value.set(Math.cos(e.q.sun_phi), Math.sin(e.q.sun_phi))
    u.uA.value = a
    this.q.material = t.m
    for (const k of ['bg', 'env']) {
      u.uEnv.value = k === 'env' ? 1 : 0
      r.setRenderTarget(t[k])
      this.q.render(r)
    }
    r.setRenderTarget(o)
    this.q.material = q
    const far = twiJS(1.2, 0.12, a),
      sun = twiJS(1.2, 1, a),
      s1 = twiJS(1.2, 0.8536, a),
      g = sun.map((x, i) => Math.max(0, x - far[i])),
      sum = (x) => x[0] + x[1] + x[2],
      E = [0, 0, 0]
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 8; j++) {
        const el = 5 + i * 10,
          w = Math.sin((el * Math.PI) / 180) * Math.cos((el * Math.PI) / 180) * (Math.PI / 18) * (Math.PI / 4)
        twiJS(el, 0.5 + 0.5 * Math.cos(((j + 0.5) * Math.PI) / 4), a).forEach((x, c) => (E[c] += x * w))
      }
    e.far = far
    e.glow = g
    e.k = Math.min(16, Math.max(1, Math.log((sum(s1) - sum(far)) / sum(g)) / Math.log(0.8536)))
    e.q = { ...e.q, E_sky_horizontal: E }
  }
  // sky for a sun height and cloud cover
  pick(alt, cloud, snow) {
    if (cloud > 0.5) {
      if (alt < -7) return 'night'
      return snow && (cloud > 0.85 || alt < 6) ? 'snow' : cloud > 0.85 ? 'rain' : 'overcast'
    }
    const h = this.s.hour,
      T = [
        [-11, 'night'],
        [-3.1, 'dusk'],
        [0.4, 'afterglow'],
        [4.4, 'sunset'],
        [snow ? 5.6 : 11.5, 'golden'] /* a clear winter day has a low sun and a blue sky */,
        [90, snow ? (h < 14 ? 'clear' : 'cirrus') : (DAY.find((q) => h < q[0]) || DAY[0])[1]]
      ],
      now = this.b?.n
    for (const [h, n] of T) if (alt < h + (n === now ? 0.5 : -0.0)) return n
    return 'cumulus'
  }
  async load(n) {
    if (this.c.has(n)) return this.c.get(n)
    const q = this.J[n],
      b = PH.base + 'materials/sky/',
      big = !QUAL.low && this.s.r.capabilities.maxTextureSize >= 6144,
      w = QUAL.low ? 2048 : 4096,
      e = { n, q, ok: false }
    this.c.set(n, e)
    try {
      const [bm, hdr] = await Promise.all([
        q.v === 2
          ? getBitmap(b + (big ? q.files.bg : q.files.lo))
          : getBitmap(b + q.files.bg, w === 4096 ? 0 : w, (w / 4096) * 1152),
        new HDRLoader().loadAsync(b + q.files.env)
      ])
      const t = GQ.on
        ? await photo(this.s.r, bm, bm.width, bm.height, {
            plain: true,
            srgb: true,
            light: true,
            wrapS: true,
            p: 3
          }) /* 42 MB: in pieces while the game runs */
        : bmpTex(bm, true)
      if (t.generateMipmaps === false && t.source.dataReady !== false) {
        t.wrapS = THREE.RepeatWrapping
        t.minFilter = THREE.LinearMipmapLinearFilter
        t.generateMipmaps = true
        this.s.r.initTexture(t)
        bm.close()
      }
      hdr.wrapS = THREE.RepeatWrapping
      hdr.flipY = false
      hdr.needsUpdate = true
      e.bg = t
      e.env = hdr
      const H = q.horizon_8_from_sun,
        m = (f) => [0, 1, 2].map(f),
        far = m((c) => (H[2][c] + H[3][c] + H[4][c] + H[5][c] + H[6][c]) / 5),
        s1 = m((c) => (H[1][c] + H[7][c]) / 2),
        g = m((c) => Math.max(0, Math.max(H[0][c], s1[c]) - far[c])),
        sum = (a) => a[0] + a[1] + a[2]
      e.far = far
      e.glow = g
      e.k =
        sum(g) > 0.02
          ? Math.min(16, Math.max(1, Math.log(Math.max(0.02, (sum(s1) - sum(far)) / sum(g))) / Math.log(0.8536)))
          : 2
      e.ok = true
    } catch (x) {
      console.warn('sky', n, x.message)
      e.bad = true
      setTimeout(() => this.c.delete(n), 9000)
    }
    return e
  }
  par(e, alt, phi, cloud) {
    const q = e.q,
      vis = q.sun !== 'none',
      el = q.sun_elevation_deg,
      night = e.n === 'night',
      a = night ? el : alt
    let c = 0
    if (vis && a > 1.5 && e.n !== 'dusk') c = Math.max(-0.0085, Math.min(0.0085, (el - a) / (a * (90 - a))))
    const g = e.n === 'dusk' ? lerpT(TW, alt + 3.4 * U.uSnow.value) : lerpT(GAIN, alt) * (LV[e.n] || 1)
    const o = window.G?.S?.p,
      h = this.s.hour,
      tn = /cumulus|broken/.test(e.n)
        ? 0.55 * Math.sin((o?.x || 0) / 610 + h * 0.9) + 0.4 * Math.sin((o?.z || 0) / 530 + h * 0.5)
        : vis
          ? 0
          : (o?.x || 0) / 900 + (o?.z || 0) / 700 + h * 0.4
    return [
      vis
        ? (e.n === 'cumulus' && this.s.hour > 15.2 ? 100 + q.sun_phi + phi : q.sun_phi - (night ? this.moonPhi : phi)) +
          tn
        : 0.6 + tn,
      c,
      g,
      { night: 0.8, snow: 0.2 }[e.n] ||
        (e.n === 'clear' ? 0.1 * THREE.MathUtils.smoothstep(alt, 10, 20) * (1 - 0.5 * U.uSnow.value) : 0) ||
        (e.n === 'dusk' && this.blue > 0 ? 0.6 + 0.15 * this.blue : 0)
    ]
  }
  start(a) {
    this.b = this.a = a
    this.mix = 1
    if (a.n === 'dusk') this.twilight(a, this.alt0 ?? -4)
    this.bind()
  }
  bind() {
    U.tSkA.value = this.a.bg
    U.tSkB.value = this.b.bg
    this.em.uniforms.eA.value = this.a.env
    this.em.uniforms.eB.value = this.b.env
  }
  update(dt, alt, dir, cloud, snow, force) {
    const n = this.pick(this.s.goalAlt ?? alt, this.s.goal ?? cloud, snow)
    if (n !== this.b.n && this.mix >= 1) {
      const e = this.c.get(n)
      if (!e) this.load(n)
      else if (e.ok) {
        this.a = this.b
        this.b = e
        this.mix = 0
        this.bind()
        for (const [k, v] of this.c)
          if (this.c.size > 3 && v.ok && k !== 'dusk' && v !== this.a && v !== this.b) {
            v.bg.dispose()
            v.env.dispose()
            this.c.delete(k)
          }
      }
    }
    for (const e of [this.a, this.b])
      if (e.n === 'dusk') {
        this.twilight(e, alt)
        this.bind()
      }
    if (this.mix < 1) this.mix = Math.min(1, this.mix + dt / 3.5)
    if (force && n === this.b.n) this.mix = 1
    const m = this.mix * this.mix * (3 - 2 * this.mix)
    U.uSkM.value = m
    this.blue =
      U.uSnow.value *
      Math.min(1, Math.max(0, (-4 - alt) / 2)) *
      Math.min(1, Math.max(0, (11 + alt) / 2)) /* blue hour over snow: a deep pure blue */
    const bh = (p, i) => (p[3] > 0.59 && p[3] < 0.76 ? 1 + (([0.4, 1.3, 2.5][i] - 1) * (p[3] - 0.6)) / 0.15 : 1)
    this.moonPhi = 2.18
    const phi = Math.atan2(dir.z, dir.x),
      A = this.par(this.a, alt, phi, cloud),
      B = this.par(this.b, alt, phi, cloud)
    U.pSkA.value.set(...A)
    U.pSkB.value.set(...B)
    const lp = (f) => [0, 1, 2].map((c) => f(this.a, A)[c] * (1 - m) + f(this.b, B)[c] * m),
      dk = (p) => (p[3] > 0 && p[3] < 0.101 ? 1 - 3.6 * p[3] : 1),
      h = lp((e, p) => e.far.map((x, i) => x * p[2] * bh(p, i) * dk(p))),
      g = lp((e, p) => e.glow.map((x, i) => x * p[2] * bh(p, i) * dk(p)))
    U.uHzC.value.setRGB(...h)
    U.uHzG.value.setRGB(...g)
    const k = this.a.k + (this.b.k - this.a.k) * m,
      ps = this.b.n === 'night' ? this.moonPhi : phi
    U.uHzS.value.set(Math.cos(ps), Math.sin(ps), k, 1)
    Object.assign(FS, { x: Math.cos(ps), y: Math.sin(ps), z: k, w: 1 })
    Object.assign(FG, { x: g[0], y: g[1], z: g[2] })
    this.Eh = lp((e, p) => e.q.E_sky_horizontal.map((x, i) => x * p[2] * bh(p, i)))
    this.busy = n !== this.b.n || this.mix < 1
    return m
  }
  env(gr, fl, fs) {
    this.em.uniforms.uFl.value.setRGB(...fl)
    this.em.uniforms.uFs.value.setRGB(...fs)
    const e = this.em.uniforms,
      r = this.s.r,
      o = r.getRenderTarget()
    e.uGr.value.setRGB(...gr)
    e.uSat.value = this.sat
    r.setRenderTarget(this.rt)
    this.q.render(r)
    r.setRenderTarget(o)
    const p = this.s.pm.fromEquirectangular(this.rt.texture, this.prt || null)
    this.prt = p
    return p
  }
}
export class Sky {
  constructor(renderer, scene, tW) {
    this.u = {
      uZ: { value: C(0) },
      uH: { value: C(0) },
      uG: { value: C(0) },
      uSD: { value: new THREE.Vector3(0, 1, 0) },
      uSC: { value: C(0) },
      uCloud: { value: 0.35 },
      uT: U.uTime,
      uStars: { value: 0 },
      uSunP: { value: 1 },
      uEnv: { value: 0 },
      tW: { value: tW }
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
      toneMapped: false,
      vertexShader:
        'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); gl_Position=p.xyww; gl_Position.z*=.99999; }',
      fragmentShader: frag
    })
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -10
    scene.add(this.mesh)
    this.es = new THREE.Scene()
    this.em = new THREE.Mesh(this.mesh.geometry, mat)
    this.em.frustumCulled = false
    this.es.add(this.em)
    this.pm = new THREE.PMREMGenerator(renderer)
    this.scene = scene
    this.r = renderer
    this.sun = new THREE.DirectionalLight(0xffffff, 3)
    const s = this.sun.shadow
    this.sun.castShadow = true
    s.mapSize.set(QUAL.shadow, QUAL.shadow)
    s.camera.near = 1
    s.camera.far = 1600
    s.bias = -0.00007 /* 11 cm along the light: more, and shadows let go of the feet */
    s.normalBias = 0.12
    scene.add(this.sun, this.sun.target)
    scene.fog = new THREE.FogExp2(0xffffff, 0.00012)
    this.last = -99
    this.dir = new THREE.Vector3()
  }
  // pictures of real skies, if they are there
  async photo(doy, hour, cloud, snow) {
    this.hour = hour
    const J = await getJSON(PH.base + 'materials/sky/sky.json')
    if (!J) return false
    const p = new PhotoSky(this, J),
      a = await p.load(p.pick(this.solar(doy, hour), cloud, snow))
    if (!a.ok) return false
    p.start(a)
    this.ph = p
    this.mesh.material = p.mat
    U.uSkOn.value = 1
    this.r.toneMapping = THREE.CustomToneMapping
    return true
  }
  photoUpdate(alt, cloud, force) {
    const T = U.uTime.value,
      dt = Math.min(10, Math.max(0, T - (this.t0 ?? T)))
    this.t0 = T
    const p = this.ph,
      snow = U.uSnow.value > 0.5,
      wet = Math.max(0, (cloud - 0.72) / 0.25),
      sn = U.uSnow.value
    p.update(dt, alt, this.dir, cloud, snow, force)
    // sunlight through the air: longer path, dimmer and redder
    const lowS =
        Math.exp(-(((alt - 3.4) / 2.4) ** 2)) *
        (1 - 0.6 * sn) /* a sun just over the roofs: gold on the walls, blue in the shade */,
      am =
        1 /
        (Math.sin((Math.max(alt, -0.8) * Math.PI) / 180) + 0.50572 * Math.pow(Math.max(alt, -0.8) + 6.07995, -1.6364)),
      up = Math.min(1, Math.max(0, (alt + 1) / 2.2)),
      veil = 1 - Math.min(1, Math.max(0, (cloud - 0.42) / 0.26)) * (snow ? 1 : 0.985),
      E = [0.065 - 0.005 * sn, 0.105 - 0.015 * sn, 0.2 - 0.045 * sn].map(
        (t, i) =>
          EXP.sun *
          (1 + 0.25 * Math.exp(-(((alt - 8) / 9) ** 2)) + 0.35 * lowS) *
          Math.exp(-0.1 * (am > 6 ? 6 + (am - 6) * 0.3 : am) - (t - 0.1) * Math.min(am, 10.5)) *
          up *
          veil *
          [1 + 0.02 * lowS, 1 - 0.04 * lowS, 1 - 0.12 * lowS][i]
      ),
      m = Math.max(...E, 1e-4),
      moon = alt < -4.5,
      hi = THREE.MathUtils.smoothstep(
        alt,
        6,
        20
      ) /* 1: a high sun. The sky then gives a sixth to a quarter of the light, not half */
    p.sat = 0.34 + (0.13 * hi * (1 - sn) + 0.1 * lowS) * veil
    U.uGold.value = lowS * up * veil
    this.night = Math.max(0, Math.min(1, (1.5 - alt) / 7))
    U.uNight.value = this.night
    U.uTn.value = (1 - this.night) * (0.5 + 0.5 * Math.max(sn, THREE.MathUtils.smoothstep(alt, 3, 15)))
    const uSD = this.u.uSD.value
    if (moon) {
      const e = (17 * Math.PI) / 180,
        a = p.moonPhi
      uSD.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a))
      this.sun.color.setRGB(0.62, 0.78, 1)
      this.sun.intensity = 0.05 * veil * Math.min(1, (-4.5 - alt) / 2)
    } else {
      uSD.copy(this.dir)
      this.sun.color.setRGB(E[0] / m, E[1] / m, E[2] / m)
      this.sun.intensity = m
    }
    const Ey = Math.max(
        p.Eh[1] * 0.85 + (moon ? 0 : E[1] * (0.62 * Math.max(0, uSD.y) + 0.24)),
        moon ? 0 : 0.62 * (p.Eh[1] * 0.45 + E[1] * Math.sqrt(1 - uSD.y * uSD.y))
      ) /* ground, or a wall that faces the sun */,
      al = 0.11 + 0.52 * sn,
      gr = [0, 1, 2].map(
        (c) => (((p.Eh[c] * 0.8 + E[c] * Math.max(0, this.dir.y) * 0.55) * al) / Math.PI) * [1.04, 1, 0.94][c]
      )
    this.Ey = Ey
    // the town around a street: walls in the sun opposite it, shaded walls on its own side
    const wall = (f) =>
      [0, 1, 2].map(
        (c) => (((p.Eh[c] * 0.45 + E[c] * f * (moon ? 0 : 1)) * (0.36 + 0.1 * sn)) / Math.PI) * [1.12, 1, 0.84][c]
      )
    const gray = Math.min(1, Math.max(0, (cloud - 0.5) * 3))
    const eye =
      1 +
      this.night *
        this.night *
        (Math.min(
          1.75,
          Math.max(
            0.8,
            Math.pow(
              0.3 /
                ((this.eyeS =
                  (this.eyeS ?? this.eye ?? 0.3) +
                  ((this.eye ?? 0.3) - (this.eyeS ?? this.eye ?? 0.3)) * Math.min(1, dt * 0.8)) *
                  (1 + 1.5 * sn) +
                  0.04),
              0.45
            )
          )
        ) -
          1)
    this.exposure =
      Math.min(
        EXP.k * (1 + (0.1 - 0.12 * Math.exp(-(((alt - 9) / 6) ** 2))) * up * veil * (1 - sn)) * Math.pow(Ey, -EXP.p),
        (EXP.night +
          (EXP.dusk + 2.5 * gray - EXP.night) * Math.exp(-(((alt + 0.5) / 4.2) ** 2)) +
          0.6 * Math.min(1, Math.max(0, (alt - 3.7) / 3))) *
          eye +
          0.35 * Math.min(1, Math.max(0, (alt - 3) / 8)) +
          gray * (1 - sn) * (1 - this.night) * (0.5 + 1.6 * Math.exp(-(((alt - 5) / 8) ** 2)))
      ) *
      (1 + sn * (0.9 * gray * (1 - this.night) - 0.05) + 0.2 * gray * (1 - sn) * (1 - this.night))
    {
      const q = window.G?.camera?.position
      if (this.wood > 1 && q && window.G.W?.core?.(q.x, q.z)) this.wood = Math.max(1, this.wood - dt)
    } // outer/trees.js opens the eye in a wood and rests in the centre: who jumped there kept it open
    this.exposure *=
      (this.wood || 1) *
      (this.open = this.meter(alt, cloud, dt)) *
      (1 - (0.12 + 0.08 * Math.exp(-(((alt - 13) / 6) ** 2))) * up * veil * (1 - sn)) // a phone keeps the sky and white walls: a little under
    this.dull = gray * sn
    this.film(alt, gray * (1 - sn), sn, dt)
    p.mat.uniforms.uCity.value =
      (1 - 0.85 * (p.blue || 0)) *
      0.01 *
      this.night *
      this.night *
      Math.min(1, Math.max(0.1, (-4 - alt) / 3)) *
      (1 + 1.5 * Math.max(0, cloud - 0.5))
    this.beta =
      1.9e-5 +
      Math.max(0, cloud - 0.4) ** 2 * 1.6e-4 +
      wet * (0.0003 + 0.0016 * sn) +
      0.00012 *
        (this.mist =
          (1 - sn) *
          veil *
          Math.max(0, Math.min(1, (window.G?.S?.frost ? 11 : 9.5) - this.hour)) * // gone within an hour, not at the stroke of the clock
          Math.max(0, Math.min(1, (alt + 1) / 3)) *
          Math.max(0, Math.min(1, (17 - alt) / 8)))
    U.uMist.value = Math.max(sn, this.mist)
    /* mist over the river on a summer morning */ p.mat.uniforms.uBeta.value = this.beta + sn * veil * 1.7e-4
    {
      const u = p.mat.uniforms,
        q = window.G?.camera?.position,
        d = q ? Math.hypot(q.x, q.z) : 0,
        S = THREE.MathUtils.smoothstep,
        clr = 1 - S(cloud, 0.36, 0.6),
        e = (17 * Math.PI) / 180,
        a = p.moonPhi,
        dk = S(-alt, 5.5, 11)
      if (d > 1) u.uCty.value.set(-q.x / d, -q.z / d, S(d, 700, 3500), S(cloud, 0.45, 0.75))
      u.uStar.value = clr * dk
      u.uMoo.value.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a), clr * S(-alt, 2, 6))
    }
    {
      // the lake mist: over Näsijärvi north of the ridge, over Pyhäjärvi south of it
      const q = window.G?.camera?.position,
        S = THREE.MathUtils.smoothstep
      FM.z = 0
      if (q && this.mist > 0.001) {
        const n = q.z < -450
        FM.x = q.y - (n ? 95.2 : 77.2)
        FM.y = 1 / 4.2
        FM.z = 0.0105 * this.mist * S(Math.abs(q.z + 450), 0, 260)
        FM.w = U.uTime.value * 0.02
      }
    }
    // the camera's white balance goes part of the way to the colour of the sunlight, further on snow; a sun near the horizon keeps its gold
    {
      const k =
          (0.2 + 0.3 * sn + 0.06 * (1 - sn) * Math.exp(-(((alt - 11) / 6) ** 2))) *
            up *
            veil *
            Math.min(1, Math.max(0, (alt - 1) / 8)) +
          0.03 *
            Math.min(1, Math.max(0, alt / 1.5)) *
            Math.min(1, Math.max(0, (9 - alt) / 4)) *
            veil *
            (1 - (this.gk || 0) * (this.gm?.[0] ?? 0)),
        s = gray * (1 - this.night) * (0.1 * sn + 0.6 * this.night) + (0.05 * sn + 0.06) * this.night
      U.uWB.value.set(
        Math.pow(E[1] / Math.max(E[0], 1e-4), k) * 0.985 - s - 0.985,
        0,
        Math.pow(E[1] / Math.max(E[2], 1e-4), k) + s - 1
      )
    }
    {
      const k = moon ? 0 : (veil * up * Math.min(1, Math.max(0, (9 - alt) / 4))) / m
      p.mat.uniforms.uSun.value.setRGB(E[0] * k, Math.max(E[1], E[0] * 0.55) * k, Math.max(E[2], E[0] * 0.2) * k)
    }
    {
      // a low sun lights the air in front of it: the far shore and the end of a street stand in golden haze, and the sky over them glows
      const q = (moon ? 0 : 1) * veil * up * Math.exp(-(((alt - 4) / 5.5) ** 2)) * (1 - 0.35 * sn)
      this.gold = q
      if (q > 0.01) {
        const c = U.uHzG.value,
          d = [0.075, 0.05, 0.024].map((v, i) => v * E[i] * q)
        c.setRGB(c.r + d[0], c.g + d[1], c.b + d[2])
        FG.x += d[0]
        FG.y += d[1]
        FG.z += d[2]
        U.uHzS.value.z = FS.z += (6 - FS.z) * q
        this.beta *= 1 + 1.9 * q
        p.mat.uniforms.uBeta.value += this.beta * 0.6 * q
      }
    }
    this.scene.fog.color.copy(U.uHzC.value).multiplyScalar(U.uSkE.value)
    for (const c in FG) FG[c] *= U.uSkE.value
    this.scene.fog.density = this.beta
    this.scene.environmentIntensity =
      (1 - 0.34 * lowS * up * veil) * (1 + (0.8 - 0.55 * hi - (0.44 - 0.55 * hi) * sn) * up * veil) +
      (1 - 0.7 * lowS * up * veil) *
        Math.max(
          (alt > -1.2 ? 0.75 : 1.05) * Math.exp(-(((alt + 1.2) / (alt > -1.2 ? 7 : 4)) ** 2)) * (1 - 0.5 * sn),
          0.75 * gray * up * (1 - sn)
        ) + // a phone camera opens up the shade
      2.2 * THREE.MathUtils.smoothstep(-alt, 5 - 2 * gray, 9 - 2 * gray) // the glow of the town and the moon: ground without a lamp is dark at night, not black
    const az = Math.atan2(this.dir.z, this.dir.x),
      key = [alt / 1.2, az * 22, U.uSkM.value * 8, cloud * 8, sn * 4]
    if (force || !this.key || key.some((v, i) => Math.abs(v - this.key[i]) > 1) || (this.wasBusy && !p.busy)) {
      this.key = key
      this.scene.environment = p.env(gr, wall(0.66 - 0.42 * lowS), wall(0.1 - 0.06 * lowS)).texture
    }
    this.wasBusy = p.busy
    this.air = 0.35 * lerpT(GAIN, alt)
  }
  // What eye.js measured. With a low sun, at dusk and dawn the camera is set for the things that stand in the shade, most of the way; the sky is held back to where a phone shows it (uSkE).
  // Under a high sun nothing changes: the curve there is fitted to photographs. FT, ST: how light the things and the sky are to be in the picture, by the height of the sun
  film(alt, gray, sn, dt) {
    const S = THREE.MathUtils.smoothstep,
      w = (1 - S(alt, 9, 21)) * S(alt, -8.5, -4) * (1 - 0.35 * gray),
      a = this.exposure / Math.min(1, this.open || 1),
      M = (this.M = EYE),
      p = window.G?.camera?.position,
      j = p && this.pe && p.distanceTo(this.pe) > 60
    if (p) (this.pe ||= p.clone()).copy(p)
    let e = 0,
      g = 1
    if (w > 0.001) {
      const T = lerpT(FT, alt) * (1 + 1.1 * sn),
        L = M.ground ? Math.min(3.2, Math.max(0.6, (T / Math.max(M.ground * a, 1e-5)) ** 0.65)) : 1,
        E = (a * L) / Math.sqrt(1 + ((a * L * M.high) / 3.4) ** 2)
      e = w * (Math.log(E / this.exposure) - 0.32 * (this.dull || 0)) /* a grey winter afternoon stays dim */
      g =
        Math.min(1, Math.max(0.16, lerpT(ST, alt) / ((M.sky || U.uHzC.value.g) * this.exposure * Math.exp(e)))) **
        (0.92 * w)
    }
    if (w < 0.999 && M.ground)
      e +=
        (1 - w) *
        (1 - this.night) *
        Math.log(Math.min(1.8, Math.max(1, (0.075 / Math.max(M.ground * this.exposure, 1e-5)) ** 0.7))) // nothing but shade in the picture, as under spruces: open for it at any hour
    if (alt < -4 && M.ground)
      e +=
        (1 - w) *
        Math.max(
          0,
          Math.log(
            Math.min(2.4, Math.max(1, (0.034 / Math.max(M.ground * this.exposure, 1e-5)) ** 0.7)) /
              Math.sqrt(1 + ((this.exposure * M.high) / 3.4) ** 2)
          )
        ) // where no lamp stands, on a lake or in a wood at night, the eye opens; lamps in the view hold it down
    const k = this.fe === undefined || j || M.n < 3 ? 1 : Math.min(1, dt * 1.6)
    this.fe = (this.fe ?? e) + (e - (this.fe ?? e)) * k
    this.fg = (this.fg ?? g) + (g - (this.fg ?? g)) * k
    this.exposure *= Math.exp(this.fe)
    U.uSkE.value = this.fg
  }
  // the camera meters what it sees: it closes down for the glow of a low sun, as far as sky is really in view, and opens up in a street that lies in shade (rays past the houses, 4 times a second)
  meter(alt, cloud, dt) {
    const g = window.G,
      z = g?.camera?.matrixWorld.elements,
      S = THREE.MathUtils.smoothstep
    this.gk = 0
    if (!z?.[15] || !g.W?.house) return 1
    const W = g.W
    const x = -z[8],
      y = -z[10],
      o = (x * this.dir.x + y * this.dir.z) / ((Math.hypot(x, y) || 1) * (Math.hypot(this.dir.x, this.dir.z) || 1)),
      clear = 1 - S(cloud, 0.45, 0.65),
      k = (this.gk =
        S(o, 0.2, 0.95) *
        (1 - S(alt, 3, 11)) *
        (S(alt, -1.6, 0.4) + 0.62 * S(alt, -8, -3) * (1 - S(alt, -1.6, 0.4))) *
        clear),
      q = 0.85 * S(alt, 0.5, 4) * (1 - 0.6 * S(alt, 25, 45)) * clear
    if (k < 0.01 && q < 0.01) {
      this.gT = 0
      this.gm = null
      return 1
    }
    if ((this.gT = (this.gT ?? 0) - dt) <= 0) {
      this.gT = 0.25
      const X = z[12],
        Y = z[13],
        Z = z[14],
        as = Math.atan2(this.dir.z, this.dir.x),
        el = Math.max(0.03, Math.asin(this.dir.y)),
        free = (X, Y, Z, a, e) => {
          const c = Math.cos(a),
            s = Math.sin(a),
            t = Math.tan(e)
          for (let d = 4; d < 750 && d * t < 140; d *= 1.17) {
            const px = X + c * d,
              pz = Z + s * d,
              h = Y + t * d
            if (W.house(px, pz, h) || W.height(px, pz) > h) return 0
          }
          return 1
        }
      const a0 = Math.atan2(y, x),
        G = [0, 0, 0]
      let w = 0
      if (k >= 0.01) {
        for (let i = -3; i < 4; i++)
          for (const e of [0.06, 0.24]) {
            const a = a0 + i * 0.16,
              v = (0.5 + 0.5 * Math.cos(a - as)) ** 5 * (e > 0.1 ? 0.6 : 1)
            w += v
            G[0] += v * free(X, Y, Z, a, e)
          }
        G[0] /= Math.max(w, 1e-6)
        G[1] = 1 - free(X, Y, Z, as, el)
      }
      if (q >= 0.01) {
        let n = 0
        w = 0
        for (const d of [7, 18, 40, 80])
          for (const i of [-0.4, 0, 0.4]) {
            const px = X + Math.cos(a0 + i) * d,
              pz = Z + Math.sin(a0 + i) * d,
              h = Math.max(W.height(px, pz) + 1.5, Y - 1 + z[9] * -d)
            if (W.house(px, pz, h)) continue
            w++
            n += free(px, h, pz, as, el)
          }
        G[2] = w ? 1 - Math.min(1, (n / w) * 1.6) : 1
      }
      this.gG = G
    }
    const f = this.gm ? Math.min(1, dt * 3) : 1,
      m = (this.gm ||= [0, 0, 0])
    for (let i = 0; i < 3; i++) m[i] += (this.gG[i] - m[i]) * f
    return Math.max(1 - 0.7 * k * m[0], 0.8 * m[1]) * (1 + q * m[2])
  }
  // true solar position for Tampere. With dt the sun travels to a new hour or season in about a second instead of jumping there
  solar(doy, hour, dt = 0) {
    const lat = (61.4985 * Math.PI) / 180,
      now = [
        ((hour - 12 - (doy > 85 && doy < 300 ? 1.4 : 0.42)) * Math.PI) / 12,
        ((-23.44 * Math.PI) / 180) * Math.cos((2 * Math.PI * (doy + 10)) / 365)
      ]
    const [H, dec] = (this.at = this.at && dt > 0 ? glide(this.at, now, dt) : now),
      alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)),
      e = -Math.cos(dec) * Math.sin(H),
      n = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H)
    this.dir.set(e, Math.sin(alt), -n).normalize()
    return (alt * 180) / Math.PI
  }
  update(doy, hour, cloud, force, dt = 0) {
    const was = this.at
    this.goalAlt = this.solar(doy, hour)
    if (was && dt > 0 && !force) this.at = was
    const alt = was && dt > 0 && !force ? this.solar(doy, hour, dt) : this.goalAlt
    this.alt = alt
    this.hour = hour
    cloudProjection(U.uCloudShade.value, this.dir, cloud, hour)
    if (this.ph) return this.photoUpdate(alt, cloud, force)
    let i = 0
    while (i < K.length - 2 && alt > K[i + 1][0]) i++
    const a = K[i],
      b = K[i + 1],
      t = Math.min(1, Math.max(0, (alt - a[0]) / (b[0] - a[0]))),
      u = this.u,
      gray = Math.max(0, (cloud - 0.6) / 0.4)
    const cm = (o, k) => o.copy(a[k]).lerp(b[k], t),
      nm = (k) => a[k] + (b[k] - a[k]) * t,
      g = new THREE.Color()
    cm(u.uZ.value, 1)
    cm(u.uH.value, 2)
    cm(u.uG.value, 3)
    cm(u.uSC.value, 4)
    const lum = u.uH.value.r * 0.3 + u.uH.value.g * 0.6 + u.uH.value.b * 0.1
    g.setRGB(lum * 0.86, lum * 0.9, lum * 0.95)
    u.uZ.value.lerp(g, gray * 0.8)
    u.uH.value.lerp(g, gray * 0.6)
    u.uG.value.lerp(g, gray * 0.85)
    u.uCloud.value = cloud
    u.uStars.value = Math.max(0, Math.min(1, (-alt - 5) / 8)) * (1 - gray)
    u.uSunP.value = Math.min(1, nm(5) / 2.5) * (1 - gray)
    const moon = alt < -4
    if (moon) u.uSD.value.set(-0.45, 0.62, 0.64).normalize()
    else u.uSD.value.copy(this.dir)
    this.sun.color.copy(u.uSC.value)
    this.sun.intensity = nm(5) * (1 - gray * 0.93)
    this.exposure = nm(7)
    this.night = Math.max(0, Math.min(1, (3 - alt) / 7))
    U.uNight.value = this.night
    this.scene.fog.color.copy(u.uH.value).lerp(u.uG.value, 0.12)
    this.scene.environmentIntensity = 1.0 * nm(6) + 0.12
    if (force || Math.abs(alt - this.last) > 0.6 || Math.abs(cloud - this.lc) > 0.05) {
      this.last = alt
      this.lc = cloud
      u.uEnv.value = 1
      const rt = this.pm.fromScene(this.es, 0, 0.1, 200)
      u.uEnv.value = 0
      this.scene.environment = rt.texture
      this.rt?.dispose()
      this.rt = rt
    }
  }
  follow(p, h) {
    pickLamps(p)
    this.eye = LAMPS.mean?.(p.x, p.z) ?? 0
    const ext = Math.min(700, Math.max(150, 130 + h * 2.2)),
      s = this.sun.shadow,
      c = s.camera
    if (Math.abs(c.right - ext) > ext * 0.12) {
      c.left = c.bottom = -ext
      c.right = c.top = ext
      c.updateProjectionMatrix()
      s.normalBias = 0.05 + ext * 0.0006
    }
    const d = this.u.uSD.value,
      dy = Math.max(d.y, 0.06),
      dd = new THREE.Vector3(d.x, dy, d.z).normalize(),
      tx = ((c.right * 2) / QUAL.shadow) * 8
    SUN.cot = Math.hypot(d.x, d.z) / dy
    const q = stepMid((this.mid ||= new THREE.Vector3(p.x, p.y, p.z)), p, dd, tx)
    this.sun.target.position.copy(q)
    this.sun.position.copy(q).addScaledVector(dd, 800)
  }
}
