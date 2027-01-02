import { first } from './warm.js'
import * as THREE from 'three'
import { U, SUN, patch } from './shared.js'
import { LAMPS } from './lamps.js'
import { DISTANCE, QUAL } from './quality.js'
import { GLB, Layers, Pool, View, MODELS, getJSON, slice, warm, lin } from './crowdgpu.js'
import { startY } from './crowdlevels.js'
import { Cockpit, Riders } from './cockpit.js'
import { Extras } from './carextras.js'
import { Boarding } from './boarding.js'
import { BUSES } from './buses.js'
import { rounded } from './carround.js'
import { patina } from './patina.js'
import { NSHOW, lineSheet } from './outer/lines.js'
// Real cars, bus and tram. The traffic itself still lives in actors.js; this module only decides how it looks:
// steering, wheels, body movement, lamps, level of detail, contact shadows. Anything missing leaves the simple models.
const MX = { value: 9 } // brightest reflection: more would bloom over the whole picture
const TYPES = [
  'hatch',
  'sedan',
  'wagon',
  'van',
  'suv',
  'estate_sport',
  'hatch_old',
  'estate_old',
  'truck',
  'suv_mid',
  'suv_large',
  'crossover',
  'suv_compact'
]
const TEX = { hatch: 0, sedan: 1, estate_sport: 2, hatch_old: 3, estate_old: 4, truck: 5 } // the others share one palette, layer 6
const PALL = 6,
  LOWSET = ['hatch', 'sedan', 'wagon', 'van', 'estate_old', 'suv_mid', 'truck']
// Finnish car park: grey, black and white with some blue and red
export const PAINT = [
  [0x0b0c0e, 17],
  [0x25282c, 14],
  [0x4d5256, 9],
  [0x7e8386, 12],
  [0xb0b4b5, 10],
  [0xe6e7e4, 19],
  [0x10203c, 8],
  [0x2b5284, 3],
  [0x7f1115, 5],
  [0x4a0e14, 2],
  [0x20382b, 1.4],
  [0x6f604d, 2],
  [0x9c8a6d, 1],
  [0xb5651d, 0.6]
].map(([h, w]) => ({ c: lin(h), w }))
const WHITE = 5,
  pick = (l, r, f = (o) => o.w) => {
    let q = r * l.reduce((s, o) => s + f(o), 0)
    for (let i = 0; i < l.length; i++) if ((q -= f(l[i])) <= 0) return i
    return 0
  }
// seen from far away: rear to front along the model, [belt line, then z, roof height, widths at sill, belt and roof] * 10
export const FAR = {
  hatch: [
    0.9, -2, 0.87, 0.67, 0.57, 0.47, -1.72, 1.4, 0.84, 0.75, 0.6, -1.45, 1.46, 0.85, 0.8, 0.6, -1.09, 1.5, 0.84, 0.8,
    0.6, -0.36, 1.51, 0.81, 0.79, 0.59, 0, 1.49, 0.81, 0.8, 0.6, 0.27, 1.43, 0.81, 0.79, 0.63, 1.18, 1.01, 0.86, 0.79,
    0.76, 1.63, 0.92, 0.81, 0.76, 0.73, 2, 0.77, 0.48, 0.47, 0.38
  ],
  sedan: [
    0.92, -2.2, 0.66, 0.58, 0.58, 0.56, -2.1, 1.08, 0.69, 0.52, 0.5, -1.8, 1.13, 0.78, 0.75, 0.75, -1, 1.42, 0.82, 0.82,
    0.62, -0.2, 1.47, 0.8, 0.8, 0.58, 0.4, 1.39, 0.8, 0.79, 0.61, 1.3, 0.98, 0.82, 0.77, 0.73, 1.9, 0.82, 0.81, 0.73,
    0.69, 2.1, 0.71, 0.71, 0.69, 0.64, 2.2, 0.51, 0.55, 0.59, 0.59
  ],
  wagon: [
    0.92, -2.36, 0.9, 0.69, 0.6, 0.49, -2.26, 1.11, 0.77, 0.61, 0.62, -2.04, 1.39, 0.82, 0.8, 0.61, -1.93, 1.44, 0.84,
    0.81, 0.61, 0, 1.47, 0.9, 0.89, 0.66, 0.43, 1.39, 0.89, 0.86, 0.69, 1.5, 0.96, 0.89, 0.85, 0.81, 2.04, 0.85, 0.79,
    0.76, 0.72, 2.26, 0.76, 0.68, 0.67, 0.59, 2.36, 0.62, 0.55, 0.55, 0.55
  ],
  van: [
    1.25, -2.67, 0.8, 1, 0.99, 0.92, -2.55, 2.41, 1, 1.11, 1.01, -2.42, 2.43, 1, 1.11, 1.01, 0.13, 2.41, 1.1, 1.11,
    1.01, 0.98, 2.35, 1.1, 1.1, 1.01, 1.22, 2.23, 1.11, 1.1, 1.01, 2.08, 1.48, 0.98, 1.06, 1.03, 2.44, 1.3, 0.94, 0.87,
    0.8, 2.56, 1.15, 0.87, 0.75, 0.62, 2.68, 0.93, 0.8, 0.8, 0.6
  ],
  suv: [
    1.02, -2.14, 0.95, 0.68, 0.59, 0.55, -2.04, 1.1, 0.76, 0.65, 0.55, -1.95, 1.1, 0.8, 0.73, 0.72, -1.85, 1.5, 0.83,
    0.76, 0.58, -0.1, 1.53, 0.84, 0.78, 0.64, 0.39, 1.46, 0.84, 0.77, 0.65, 1.26, 1.08, 0.87, 0.83, 0.79, 1.95, 0.97,
    0.81, 0.75, 0.73, 2.04, 0.93, 0.74, 0.68, 0.64, 2.14, 0.79, 0.62, 0.62, 0.55
  ],
  estate_sport: [
    0.92, -2.2, 0.83, 0.78, 0.76, 0.72, -2.1, 0.99, 0.82, 0.71, 0.57, -1.8, 1.32, 0.9, 0.82, 0.66, -1.1, 1.38, 0.96,
    0.86, 0.64, -0.1, 1.39, 0.88, 0.86, 0.66, 0.6, 1.27, 0.88, 0.85, 0.7, 1.3, 0.98, 0.94, 0.84, 0.76, 1.9, 0.86, 0.84,
    0.81, 0.75, 2.1, 0.78, 0.72, 0.62, 0.53, 2.2, 0.69, 0.57, 0.56, 0.4
  ],
  hatch_old: [
    0.88, -1.86, 0.63, 0.62, 0.62, 0.62, -1.77, 0.91, 0.69, 0.6, 0.58, -1.69, 1.05, 0.74, 0.63, 0.62, -1.44, 1.31, 0.79,
    0.71, 0.6, -0.51, 1.4, 0.78, 0.75, 0.56, 0.17, 1.35, 0.79, 0.75, 0.59, 0.93, 0.96, 0.79, 0.73, 0.71, 1.52, 0.82,
    0.76, 0.74, 0.71, 1.78, 0.72, 0.65, 0.65, 0.55, 1.86, 0.64, 0.56, 0.56, 0.56
  ],
  estate_old: [
    0.92, -2.25, 0.93, 0.69, 0.59, 0.49, -2.05, 1.17, 0.81, 0.77, 0.73, -1.84, 1.36, 0.86, 0.81, 0.63, -1.74, 1.41,
    0.89, 0.82, 0.6, 0, 1.42, 0.89, 0.83, 0.61, 0.41, 1.35, 0.89, 0.82, 0.65, 1.12, 1, 0.88, 0.81, 0.74, 1.94, 0.85,
    0.84, 0.78, 0.75, 2.14, 0.78, 0.73, 0.63, 0.54, 2.24, 0.57, 0.61, 0.61, 0.61
  ],
  truck: [
    1.45, -3.28, 2.92, 0.8, 1.12, 1.12, 1.27, 2.92, 0.8, 1.21, 1.21, 1.56, 2.89, 0.8, 1.1, 1.12, 2, 2.77, 0.8, 1.11,
    1.07, 2.15, 2.72, 0.8, 1.11, 1.06, 2.3, 2.64, 0.8, 1.1, 1.05, 2.59, 2.5, 1.14, 1.09, 0.97, 2.88, 2.26, 1.1, 1.09,
    1.02, 3.03, 2.11, 1.1, 1.11, 1.04, 3.18, 1.59, 1.1, 1.1, 1.1
  ],
  suv_mid: [
    1.05, -2.22, 1.2, 0.66, 0.6, 0.6, -1.92, 1.41, 0.88, 0.85, 0.73, -1.82, 1.54, 0.89, 0.87, 0.67, -0.71, 1.62, 0.88,
    0.87, 0.72, -0.01, 1.6, 0.88, 0.88, 0.72, 0.3, 1.56, 0.88, 0.89, 0.74, 0.7, 1.38, 0.89, 0.89, 0.97, 1.5, 1.12, 0.9,
    0.88, 0.85, 2.01, 1.02, 0.81, 0.73, 0.72, 2.21, 0.91, 0.63, 0.54, 0.46
  ],
  suv_large: [
    1.15, -2.5, 1.06, 0.75, 0.64, 0.53, -2.39, 1.23, 0.86, 0.75, 0.71, -2.16, 1.43, 0.93, 0.87, 0.75, -2.05, 1.63, 0.96,
    0.9, 0.62, -1.59, 1.75, 0.83, 0.93, 0.67, -0.23, 1.74, 0.97, 0.93, 0.7, 0.45, 1.64, 0.96, 0.92, 0.74, 1.24, 1.22,
    0.99, 0.93, 0.89, 2.04, 1.12, 0.97, 0.91, 0.88, 2.49, 0.96, 0.68, 0.63, 0.55
  ],
  crossover: [
    1, -2.13, 0.61, 0.68, 0.68, 0.68, -2.03, 1.11, 0.77, 0.68, 0.65, -1.94, 1.23, 0.81, 0.76, 0.74, -1.84, 1.46, 0.83,
    0.81, 0.5, -0.39, 1.58, 0.87, 0.87, 0.65, 0.48, 1.52, 0.87, 0.85, 0.63, 1.06, 1.12, 0.86, 0.85, 0.82, 1.74, 1.01,
    0.85, 0.84, 0.82, 2.03, 0.9, 0.78, 0.69, 0.66, 2.13, 0.62, 0.66, 0.66, 0.66
  ],
  suv_compact: [
    1.07, -2.13, 1.1, 0.67, 0.59, 0.55, -1.94, 1.4, 0.85, 0.76, 0.71, -1.75, 1.58, 0.9, 0.79, 0.64, -1.07, 1.62, 0.9,
    0.83, 0.66, -0.19, 1.61, 0.85, 0.82, 0.67, 0.29, 1.54, 0.85, 0.81, 0.68, 1.26, 1.14, 0.8, 0.85, 0.8, 1.94, 1.02,
    0.84, 0.74, 0.73, 2.04, 0.98, 0.76, 0.65, 0.6, 2.13, 0.85, 0.6, 0.57, 0.46
  ]
}
const LOD = QUAL.low ? [11, 36, 80] : [24, 64, 130].map((d) => d * DISTANCE.vehicles),
  FARR = QUAL.low ? 520 : 1500,
  TAU = Math.PI * 2
const wrap = (a) => a - Math.round(a / TAU) * TAU,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const mat4 = (m, x, y, z, a, p, r) => {
  // rotation order yaw, pitch, roll
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cp = Math.cos(p),
    sp = Math.sin(p),
    cr = Math.cos(r),
    sr = Math.sin(r)
  m[0] = ca * cr + sa * sp * sr
  m[1] = cp * sr
  m[2] = -sa * cr + ca * sp * sr
  m[4] = -ca * sr + sa * sp * cr
  m[5] = cp * cr
  m[6] = sa * sr + ca * sp * cr
  m[8] = sa * cp
  m[9] = -sp
  m[10] = ca * cp
  m[12] = x
  m[13] = y
  m[14] = z
  m[15] = 1
  return m
}
// ---- surfaces. aK = shade, kind of surface, wheel, packed model and texture layer. iC = paint + seed (1..2: parked), iS = steer, distance rolled, tail light, head light
// One set of four poses shared by the exterior, damaged body and cockpit.
// The driven instance uses -1 in iS.w (the headlight still decodes to 1).
// Traffic keeps its packed lean, with no extra per-instance attributes.
const uTyrePose = { value: new Float32Array(12) }
function playerWheels(wheels, radius) {
  if (!radius || wheels?.length !== 4) return 1
  for (let i = 0; i < 4; i++) {
    const w = wheels[i]
    if (!Number.isFinite(w.distance + w.steer + w.travel)) return 1
    // Reduce in double precision before sending long trips to the GPU.
    uTyrePose.value[i * 3] = wrap(-w.distance / radius)
    uTyrePose.value[i * 3 + 1] = w.steer
    uTyrePose.value[i * 3 + 2] = w.travel
  }
  return -1
}
// Wheel IDs 1–52 are the passenger cars and trucks, 53–58 the bus.
// The tag axle follows its own side of the rear suspension.
// vL.zw = front and rear axle positions, vI.zw = wheel ID and tyre radius.
// Reuse the wheel table and the spare bits of the layer byte at every detail level.
const VARY = `varying vec2 vU; varying vec3 vO; flat varying vec4 vC,vL,vI; varying float vAO; flat varying vec2 vHd;`
const VD = `attribute vec4 aK,iC,iS; uniform vec4 uWh[58]; uniform vec3 uTyrePose[4];` + VARY
const VN = `mat3 wR=mat3(1.); vec3 wC=vec3(0.); int wi=int(aK.z+.5); float travel=0.;
 if(wi>0&&wi<=58){
   vec4 w=uWh[wi-1]; wC=w.xyz; float a=-iS.y/w.w,s=wC.z<0.?iS.x:0.;
   if(iS.w<0.){ vec3 pose=uTyrePose[(wi>56?wi-3:wi-1)%4]; a=pose.x; s=pose.y; travel=pose.z; }
   wR=mat3(cos(s),0.,-sin(s),0.,1.,0.,sin(s),0.,cos(s))*mat3(1.,0.,0.,0.,cos(a),sin(a),0.,-sin(a),cos(a));
 } objectNormal=wR*objectNormal;`
export const lean = (h, p, r) =>
  h + 2 * (1 + Math.round(clamp(p * 640 + 64, 0, 127)) * 128 + Math.round(clamp(r * 640 + 64, 0, 127)))
const VB = `float lq=floor(iS.w*.5); if(wi>59){ float o=position.x>0.?iS.y:iS.x; transformed.x+=sign(position.x)*.075*smoothstep(0.,.22,o); transformed.z+=(wi%2==1?1.:-1.)*(wi>61?.94:.69)*smoothstep(.14,1.,o); } else if(wi>0) { transformed=wR*(transformed-wC)+wC; transformed.y+=travel; if(lq>.5){ float P=floor((lq-1.)/128.); transformed.y+=(P-64.)/640.*wC.z-(lq-1.-P*128.-64.)/640.*wC.x; } } vU=uv; vO=transformed; vC=iC; vAO=aK.x/255.;
 int lid=int(aK.w+.5),axle=(lid/8-1)*4;
 vL=vec4(iS.z,iS.w-2.*lq,0.,0.); vI=vec4(floor(aK.y+.5),float(lid%8),float(wi),0.);
 if(axle>=0){ vL.zw=vec2(uWh[axle].z,uWh[axle+2].z); vI.w=uWh[axle].w; }
#ifdef USE_INSTANCING
 vHd=normalize(instanceMatrix[2].xz+1e-6);
#else
 vHd=vec2(0.,1.);
#endif
`
// what a shining surface sees of a street in direction r (o = place on the car, vHd = its axis): road below, two rows of houses with windows, sky above; e = light of the horizon
const CITY = `
 vec4 cityR(vec3 r,vec3 o,vec3 e){ vec3 d=vec3(r.x*vHd.y-r.z*vHd.x,r.y,dot(r.xz,vHd)); float s=sign(d.x+1e-6),t=(s*9.-o.x)/(abs(d.x)<1e-3?s*1e-3:d.x),y=o.y+d.y*t,z=o.z+d.z*t,i=floor(z/15.),q=h1(i*3.+s*11.+floor(vHd.x*9.)),H=9.+7.*q;
  vec3 sky=e*mix(vec3(1.05),vec3(.66,.84,1.12),smoothstep(.1,.8,r.y)); if(d.y<0.&&y<0.) return vec4(e*mix(vec3(.20,.20,.205),vec3(.34),smoothstep(.9,1.,1.-abs(d.y))),0.);
  vec2 w=fract(vec2(z/2.7,y/3.3)); float far=smoothstep(15.,110.,abs(z-o.z)); vec3 c=mix(vec3(.62,.52,.38),vec3(.44,.33,.28),q)*(.7+.5*h1(i+5.))*(s>0.?.72:1.); c*=1.-.68*step(.3,w.x)*step(w.x,.7)*step(.25,w.y)*step(w.y,.8)*(1.-far); if(y<3.4) c*=.6; c=e*mix(c*.8,vec3(.75),far*.8);
  float b_=.4+.045*abs(z-o.z); float k=smoothstep(H-b_,H+b_,y+(far>.5?5.:0.)); return vec4(mix(c,sky,k),k); }`
const FD = VARY + `float gC,gS; uniform float uMx; uniform vec3 uHzC;` + CITY
// Snow on parked roofs, a little on moving ones.
const COVER = `float pk=step(1.,vC.a),sd=fract(vC.a*7.31); float n1=texture2D(tW,vO.xz*.23+sd).a;
 float sn=uSnow*smoothstep(.55,.86,vWN.y+(n1-.5)*.35)*mix(.12,step(.18,sd)*(.55+.45*sd)+.1,pk)*smoothstep(.6,.95,vO.y);`
// Keep the first line as the damage insertion point in wreck.js. The plate's
// fractional seed stays with the car even when it switches from parked to driven.
// Use the coarse and fine channels of the same sample. Tilt the grain towards
// the back, where spray is thrown up behind the wheel arches.
const FILM = `
 float dirt=smoothstep(-.75,-.15,-vO.y-(grain.y-.5)*.5);
 float coatWear=0.;
 if(uLit>.5){ // trams and buses are washed often
   dirt*=(.10+.30*sd)*(1.+uSnow)*step(gM,.6)*.22;
   col=mix(col,vec3(.16,.145,.125)*(.6+.8*uSnow),dirt*.75); gC*=1.-dirt; gR=mix(gR,.8,dirt*.6);
 } else {
   float wear=age(fract(fract(vC.a)*53.+.17)),dry=1.-.55*uWet;
   if(k<.5||abs(k-2.)<.5){
     float r=vI.w, dz=vO.z-(vO.z<0.?vL.z:vL.w);
     float spray=smoothstep(.45,.78,abs(vO.x))*smoothstep(.15,.26,r)*(1.-smoothstep(.08,.58,abs(dz-r)));
     // Fine grains break up the softer dust line. The gradient channels
     // are already filtered by the noise texture's mip chain.
     float speck=smoothstep(.57,.72,grime.r+.45*(grime.g-.5));
     float h=vO.y+.20*(grain.y-.5)+.13*(grain.x-.5)-.27*spray;
     float dust=1.-smoothstep(.15,.80,h);
     float sprayDots=(1.-smoothstep(.35,.91,h))*speck;
     float film=(dust*(.47+.64*grain.x+.42*grain.y)+.94*sprayDots)*(.23+.77*wear);
     film=min(1.55,film*dry*(1.+.45*uSnow));
     col=roadDust(col*(1.-.13*film),.235*film);
     coatWear=.032*wear*dry+.13*film;
     gC*=1.-.06*wear*dry-.26*film; gR=mix(gR,.72,.065*wear*dry+.28*film);
   } else if(vI.z>0.&&vI.z<=58.&&(abs(k-1.)<.5||abs(k-10.)<.5)){
     // Dust the rubber uniformly so a spinning sidewall cannot slide through a stationary pattern.
     float rubber=(1.-smoothstep(.02,.07,dot(col,vec3(.333))))*(1.-smoothstep(.18,.5,gM));
     col=roadDust(col,rubber*(.016+.064*wear)*dry);
   }
 }`
export const body = (T) => ({
  uniforms: { ...T, uWh: { value: null }, uTyrePose, uMx: MX },
  vd: VD,
  vn: VN,
  vb: VB,
  fd: 'uniform highp sampler2DArray tVC,tVA,tVN,tVE; uniform float uLit;' + FD + patina,
  fm: `${COVER}
 vec4 grime=texture2D(tW,uLit<.5?vec2(vO.z+.67*vO.x,vO.y-.14*vO.z)*vec2(.89,1.36)+fract(vC.a)*3.:vO.zy*.31+sd*3.); vec2 grain=grime.ba;
 float sL=floor(vL.x*.25+.01),tL=vL.x-4.*sL; if(sL>.5&&(sL>1.5)==(vO.x>0.)) tL=2.; float am=step(1.5,tL);
 float k=vI.x,ao=vAO; vec3 col=vC.rgb,em=vec3(0.),N=gN; gC=0.; gS=1.;
 float bL=floor(fract(vC.a)*192.); bool bus=uLit>.92;
 if(k<.5){ gR=.34; gM=.35; gC=1.; }
 else if(k<8.5){ vec3 q=vec3(vU,vI.y); if(bus&&vO.z>6.6&&abs(vU.x-.3027)<.026&&abs(vU.y-.8793)<.013) q.x=.6054-q.x; // the name at the back was mirrored
  vec3 t=texture(tVC,q).rgb,o=texture(tVA,q).rgb,e=texture(tVE,q).rgb;
  if(uLit<.5&&abs(k-2.)>.5){ float ax=abs(vO.x),l=dot(t,vec3(.33)); // two older models have lamps without a glow map
   if(vI.y<.5){ if(vO.z>1.5&&ax>.42&&abs(vO.y-.86)<.17) e=max(e,vec3(.2+t.r,.01,.01)); else if(vO.z<-1.35&&ax>.38&&abs(vO.y-.72)<.16) e=max(e,vec3(l*1.5)); }
   else if(abs(vI.y-4.)<.5){ if(vO.z>1.7&&t.r>2.6*t.g) e=vec3(1.2*t.r+.3,.03,.02); else if(vO.z<-1.8&&ax>.42&&abs(vO.y-.68)<.12) e=max(e,vec3(l*1.2)); } }
  { vec2 nn=texture(tVN,q).xy*2.-1.; if(dot(nn,nn)>.0004){ vec3 p0=dFdx(vW),p1=dFdy(vW); vec2 s0=dFdx(vU),s1=dFdy(vU); vec3 a1=cross(p1,N),a0=cross(N,p0),T=a1*s0.x+a0*s1.x,B=a1*s0.y+a0*s1.y; float dt=max(dot(T,T),dot(B,B)); if(dt>0.) N=normalize(N+(T*nn.x-B*nn.y)*inversesqrt(dt)); } }
  if(k>1.5&&k<2.5){ col=vC.rgb*mix(vec3(1.),t,.9); gR=.36; gM=.3; gC=1.; }
  else { if(uLit<.5&&vI.y>5.5&&abs(vO.z)<1.55&&t.r>2.2*t.b&&t.r>.12) t=vec3(dot(t,vec3(.06))); col=t; gR=o.g; gM=o.b; ao*=o.r; if(k>2.5&&k<3.5) gC=1.; }
  if(bus){ vec2 d=vec2(-1.); if(k>3.5&&k<4.5) d=vU.x<.633?vec2((vU.x-.407)/.224*.5,(vU.y-.765)/.059):vec2(.5+(vU.x-.635)/.112*.17,(vU.y-.765)/.059);
   else if(k<3.5&&abs(vO.x)>1.15&&vO.y>2.2){ vec2 s=vec2(vU.x-(vO.x>0.?.7246:.7266),vU.y-(vO.x>0.?.0540:.3478))*vec2(1024.,700.); if(s.x>-1.5&&s.x<97.&&s.y>-.5&&s.y<9.){ d=vec2(clamp((vO.x>0.?s.x:95.5-s.x)/95.5,0.,1.)*.5,clamp(s.y/8.5,0.,1.)); e=vec3(0.); } }
   if(d.x>-.5){ float cl=floor(bL/3.); vec3 m=step(abs(vec3(0.,1.,2.)-mod(bL,3.)),vec3(.5)),c=mix(vec3(.004,.0038,.003),vec3(1.,.445,.045),dot(texture(tVC,vec3(d.x*.5+floor(cl/21.)*.3359375,(mod(cl,21.)+clamp(d.y,.02,.98))*64./1400.,1.)).rgb,m)); col=c*.6; em=c*mix(2.2,1.3,uNight); gR=.4; }
   else if(k<3.5){ if(mod(bL,2.)>.5&&vO.y<1.16&&abs(vO.x)>1.1&&min(t.r,t.b)>.3) col=vec3(.034,.18,.26)*min(1.,t.g*1.4); em=e*uNight*vec3(1.,.86,.66)*uLit; } }
  if(bus&&k<4.5){} else if(uLit<.5){ float r=max(step(1.7*t.g+.02,t.r),step(1.7*e.g+.02,e.r)); em=e*(vO.z<0.?mix(vec3(1.,.95,.84)*vL.y*mix(2.6,11.,uNight),vec3(1.,.3,.01)*5.,am*step(.5,abs(vO.x))):mix(vec3(1.,.035,.02),vec3(1.,.3,.01),step(1.5,tL))*r*tL*mix(1.5,2.4,uNight)); }
  else if(k<3.5) em=e*uNight*vec3(1.,.86,.66)*uLit; else if(k<4.5) em=e*mix(1.2,.9,uNight);
  else if(k<5.5) em=vec3(1.,.95,.86)*vL.y*mix(2.2,9.,uNight); else if(k<6.5){ col*=vec3(.5,.03,.03); em=mix(vec3(1.,.03,.02),vec3(1.,.3,.01),step(1.5,tL))*tL*mix(.9,1.8,uNight); } else if(k<7.5){ col*=vec3(.7,.22,.02); em=vec3(1.,.3,.01)*step(1.5,tL)*4.; }
 } else if(k<9.5){ col=vec3(.012,.015,.017); gR=.08; } else if(k<10.5){ col=vec3(.012); gR=.8; if(uLit>.5&&!bus){ float f=fract(vO.z/.088),h=1.-abs(f*2.-1.),w=fwidth(vO.z/.088); h=mix(h,.5,smoothstep(.35,1.,w)); col=mix(vec3(.006),vec3(.060,.061,.063),h*h); ao*=.35+.65*h; N=normalize(N+vec3(vHd.x,0.,vHd.y)*sign(f-.5)*.75*(1.-smoothstep(.35,1.,w))); gR=.62; } }
 else if(k<11.5){ col=vec3(.5); gR=.2; em=vec3(1.,.95,.84)*vL.y*mix(1.6,11.,uNight); } else if(k<12.5){ col=vec3(.2,.01,.008); gR=.25; em=mix(vec3(1.,.035,.02),vec3(1.,.3,.01),step(1.5,tL))*tL*mix(.6,1.6,uNight); }
 else if(k<13.5){ float s=fract(vC.a*13.7); col=s<.55?vec3(.42,.43,.44):s<.82?vec3(.16,.165,.17):vec3(.03); gR=.3; gM=.75; } // rims: silver, grey or black, whatever the paint
 else if(k<14.5){ float cn=floor(fract(vC.a)*4096.),i=vU.x<.575?mod(cn,64.):floor(cn/64.); col=texture(tVC,vec3((vec2(mod(i,4.),floor(i/4.))+vU)/vec2(4.,16.),7.)).rgb*.86; gR=.42; em=col*tL*uNight*step(0.,vO.z)*.35; }
 else { vec3 q=vec3(vU,vI.y),o=texture(tVA,q).rgb; col=texture(tVC,q).rgb; float l=dot(col,vec3(.33)); gR=o.g; gM=o.b; ao*=o.r;
  if(k<15.5) em=mix(vec3(1.,.95,.84)*vL.y*mix(.10+.5*l,2.2+13.*smoothstep(.04,.5,l),uNight),vec3(1.,.3,.01)*(1.+4.*l),am*step(.52,abs(vO.x))); else { col=mix(col,col*vec3(1.3,.25,.22)+vec3(.05,0.,0.),.6); em=mix(vec3(1.,.035,.02),vec3(1.,.3,.01),step(1.5,tL))*tL*(.35+l)*mix(1.2,2.6,uNight); } }
 if(k>3.5&&k<4.5&&!gl_FrontFacing){ em=vec3(0.); col=vec3(.01); } // a display from behind
 ${FILM}
 col=mix(col,vec3(.86,.9,.96),sn); gR=mix(gR,.75,sn); gM*=1.-sn; gC*=1.-sn; em*=1.-sn; N=normalize(mix(N,vWN*(gl_FrontFacing?1.:-1.),sn));
 gC*=mix(.35,1.,ao); gS=mix(.25,1.,ao); col*=mix(.3,1.,ao); diffuseColor.rgb=col; gN=N; gE=em+col*lampL(vW+vWN*1.5,vO.y)*(.35+.65*smoothstep(-.3,.9,N.y))*ao;`,
  post: `outgoingLight-=totalSpecular*(1.-gS);
 if(gC>.01){ vec3 v_=normalize(cameraPosition-vW); vec4 cr=cityR(reflect(-v_,gN),vO,uHzC*1.35); float f_=.04+.96*pow(1.-abs(dot(v_,gN)),5.); // the coat of the paint shows the street, not only the sky
 #ifdef USE_CLEARCOAT
  outgoingLight+=gC*(1.-cr.a)*(cr.rgb*f_-clearcoatSpecularIndirect);
 #else
  outgoingLight+=gC*(cr.rgb*f_*.85-(1.-cr.a)*totalSpecular*.35);
 #endif
 } outgoingLight=min(outgoingLight,vec3(uMx)+totalEmissiveRadiance);`
})
export const glass = {
  // tinted pane: the reflection is added at full strength, the tint covers the inside
  uniforms: { uWh: { value: null }, uTyrePose, uMx: MX },
  vd: VD,
  vn: VN,
  vb: VB,
  fd: FD,
  f0: true,
  fm: `${COVER} float n2=texture2D(tW,vO.zy*.31+sd*3.).a; sn=max(sn,uSnow*pk*.35*smoothstep(.2,.7,n1+n2-.6)); diffuseColor.rgb=mix(vec3(.004,.006,.006),vec3(.8,.84,.9),sn); gR=mix(.03,.7,sn); gM=0.; gF=mix(.05,.02,sn); gC=0.; gS=sn; gE=vec3(0.);`,
  post: 'float fr=pow(1.-abs(dot(normal,geometryViewDir)),4.); { vec3 v_=normalize(cameraPosition-vW); vec4 cr=cityR(reflect(-v_,gN),vO,uHzC*1.35); float f_=.045+.955*pow(1.-abs(dot(v_,gN)),5.); outgoingLight=mix(outgoingLight*.3+cr.rgb*f_,outgoingLight,max(cr.a,gS)); } diffuseColor.a=max(mix(mix(.64,.52,uNight),.96,fr),gS*.95); outgoingLight=min(outgoingLight,vec3(uMx));'
}
export const material = (def, key, o = {}) => {
  const high = !QUAL.low && !o.glass,
    m = patch(
      new (high ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
        roughness: 0.4,
        side: o.glass ? THREE.FrontSide : THREE.DoubleSide,
        ...(high ? { clearcoat: 1, clearcoatRoughness: 0.04 } : {})
      }),
      def,
      key
    ),
    f = m.onBeforeCompile
  if (high)
    m.onBeforeCompile = (s, r) => {
      f(s, r)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\nmaterial.clearcoat=gC; material.clearcoatRoughness=min(1.,material.clearcoatRoughness+coatWear);'
      )
    } // paint has a coat, rubber and plastic do not
  if (o.glass)
    Object.assign(m, {
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor
    })
  m.shadowSide = THREE.DoubleSide
  return m
}
// flat marks on the road: the soft shade under a vehicle or a person, and the light of dipped beams
const decal = () =>
  new THREE.ShaderMaterial({
    // shade takes away, light multiplies the paving that is already drawn (its joints and rails stay visible) instead of lying on it like fog
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -6,
    vertexShader:
      'attribute vec4 iD; varying vec2 v; flat varying vec4 vD; void main(){ v=position.xz; vD=iD; vec3 s=vec3(iD.y,1.,iD.z); vec4 q=viewMatrix*instanceMatrix*vec4(position*s,1.); gl_Position=projectionMatrix*q; float b=iD.x>.5&&iD.x<1.5?.55:.1; vec4 n=projectionMatrix*vec4(q.xyz*(1.-min(.3,b/length(q.xyz))),1.); gl_Position.z=n.z/n.w*gl_Position.w; v*=vec2(iD.y,iD.z); }',
    fragmentShader: `varying vec2 v; flat varying vec4 vD; void main(){
   if(vD.x<.5){ vec2 h=vD.yz-.42,q=abs(v)-h+.5; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.5; float a=smoothstep(.40,-.55,d); gl_FragColor=vec4(0.,0.,0.,a*a*vD.w); }
   else if(vD.x<1.5){ float t=.5-v.y/vD.z*.5; vec2 p=vec2(abs(v.x),t*vD.z*2.); float w=.55+p.y*.17; float b=exp(-pow((p.x-.55)/w,2.))*smoothstep(0.,1.6,p.y)*exp(-p.y*.10)*smoothstep(1.,.62,t); gl_FragColor=vec4(vec3(1.,.95,.88)*b*vD.w*11.,0.); }
   else if(vD.x>4.5){ float r=length(v/vD.yz); r=(1.-r)*(1.-r)*step(r,1.); gl_FragColor=vec4(vec3(1.,.05,.03)*r*vD.w*9.,0.); } // the red of the tail lights on the road behind
   else if(vD.x>2.5){ float x=(vD.x<3.5?v.x:-v.x)+vD.y,z=abs(v.y); float w=smoothstep(.0,.35,x)*exp(-x*x*.16)*smoothstep(vD.z,vD.z-1.6-x*.4,z); w*=.72+.28*smoothstep(.12,.3+x*.2,abs(fract(v.y/2.1)-.5)); gl_FragColor=vec4(vec3(1.,.93,.80)*w*vD.w*6.,0.); } // the lit windows of a tram or a bus on the street beside it
   else { float r=length(v/vD.yz); float a=smoothstep(1.,.1,r); gl_FragColor=vec4(0.,0.,0.,a*vD.w); } }`
  })
const F180 = new THREE.Matrix4().makeRotationY(Math.PI) // the models look along +Z, the game drives along -Z
// joins mesh parts into one buffer: position, uv, normal, aK. list = [{ part, m, kind, wheel, layer }]
async function join(list, step, model = -1) {
  let nv = 0,
    ni = 0
  for (const { part: p } of list) {
    nv += p.p.n
    ni += p.i.n
  }
  const buf = new ArrayBuffer(nv * 32),
    F = new Float32Array(buf),
    H = new Int16Array(buf),
    B = new Uint8Array(buf),
    I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)
  let v = 0,
    q = 0
  for (const { part: r, m, kind, wheel = 0, layer = 0, fix } of list) {
    const e = m.elements,
      { p, n, t, c } = r,
      N = p.n,
      sc = 32767 / Math.hypot(e[0], e[1], e[2])
    for (let i = 0; i < N; i++) {
      const o = (v + i) * 8,
        a = p.o + i * p.s,
        x = p.a[a] * p.k,
        y = p.a[a + 1] * p.k,
        z = p.a[a + 2] * p.k,
        b = n.o + i * n.s,
        X = n.a[b] * n.k,
        Y = n.a[b + 1] * n.k,
        Z = n.a[b + 2] * n.k
      F[o] = e[0] * x + e[4] * y + e[8] * z + e[12]
      F[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
      F[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
      if (t) {
        const d = t.o + i * t.s
        F[o + 3] = t.a[d] * t.k
        F[o + 4] = t.a[d + 1] * t.k
      }
      H[o * 2 + 10] = (e[0] * X + e[4] * Y + e[8] * Z) * sc
      H[o * 2 + 11] = (e[1] * X + e[5] * Y + e[9] * Z) * sc
      H[o * 2 + 12] = (e[2] * X + e[6] * Y + e[10] * Z) * sc
      const k = o * 4 + 28
      B[k] = c ? c.a[c.o + i * c.s] * c.k * 255 : 255
      B[k + 1] = fix ? fix(F[o], F[o + 1], F[o + 2], kind, r, i) : kind
      B[k + 2] = wheel
      B[k + 3] = layer | ((model + 1) << 3)
      if (!(i & 1023)) await step()
    }
    const ia = r.i.a,
      io = r.i.o
    for (let i = 0; i < r.i.n; i++) I[q + i] = ia[io + i] + v
    v += N
    q += r.i.n
    await step()
  }
  return geom(F, H, B, I)
}
export function geom(F, H, B, I) {
  // a buffer for each kind of number: three views of the same bytes would all be uploaded whole (96 bytes a corner, not 32)
  const n = F.length >> 3,
    P = new Float32Array(n * 5),
    N = new Int16Array(n * 4),
    K = new Uint32Array(n),
    W = new Uint32Array(B.buffer, B.byteOffset, n * 8)
  for (let i = 0; i < n; i++) {
    const o = i * 8
    P[i * 5] = F[o]
    P[i * 5 + 1] = F[o + 1]
    P[i * 5 + 2] = F[o + 2]
    P[i * 5 + 3] = F[o + 3]
    P[i * 5 + 4] = F[o + 4]
    N[i * 4] = H[o * 2 + 10]
    N[i * 4 + 1] = H[o * 2 + 11]
    N[i * 4 + 2] = H[o * 2 + 12]
    K[i] = W[o + 7]
  }
  const g = new THREE.BufferGeometry(),
    f = new THREE.InterleavedBuffer(P, 5)
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(f, 3, 0))
  g.setAttribute('uv', new THREE.InterleavedBufferAttribute(f, 2, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true))
  g.setAttribute('aK', new THREE.BufferAttribute(new Uint8Array(K.buffer), 4))
  g.setIndex(new THREE.BufferAttribute(I, 1))
  return g
}
// The bus has all six wheels baked into the trim mesh. Identify the isolated
// tyre shells in model space once, preserving the interleaved draw buffers.
const BUS_RADIUS = 0.49,
  BUS_AXLES = [-4.25, 2.55, 3.95]
function rigBusWheels(geo, wh) {
  const { position: p, aK } = geo.attributes,
    indices = geo.index.array
  const candidate = new Uint8Array(p.count),
    tag = new Uint8Array(p.count)
  for (let i = 0; i < p.count; i++) {
    if (aK.getY(i) !== 1 || p.getY(i) > 1 || Math.abs(p.getX(i)) < 0.79) continue
    const z = p.getZ(i),
      axle = z < 0 ? 0 : z < 3.25 ? 1 : 2
    if (Math.hypot(p.getY(i) - BUS_RADIUS, z - BUS_AXLES[axle]) < BUS_RADIUS + 0.005)
      candidate[i] = 53 + axle * 2 + (p.getX(i) > 0 ? 1 : 0)
  }
  // Nearby seat corners also intersect the tyres. Only accept complete
  // triangles, then reject a changed model if it would split any face.
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2],
      k = candidate[a]
    if (k && k === candidate[b] && k === candidate[c]) tag[a] = tag[b] = tag[c] = k
  }
  for (let i = 0; i < indices.length; i += 3) {
    const k = tag[indices[i]]
    if (tag[indices[i + 1]] !== k || tag[indices[i + 2]] !== k) return
  }
  for (let i = 0; i < tag.length; i++) if (tag[i]) aK.setZ(i, tag[i])
  for (let i = 0; i < 6; i++) {
    const side = i & 1 ? 1 : -1
    wh[52 + i].set(side * (i < 2 ? 1.02 : 0.99), BUS_RADIUS, BUS_AXLES[i >> 1], BUS_RADIUS)
  }
}
// the distant version: about 150 triangles lofted through the stations, painted sides, dark glass, dark wheels, lamps
function farGeo(name, wheels, rad) {
  const d = FAR[name],
    tag = (TYPES.indexOf(name) + 1) << 3,
    belt = d[0],
    P = [],
    K = [],
    tri = (a, b, c, k) => {
      P.push(...a, ...b, ...c)
      K.push(k, k, k)
    },
    quad = (a, b, c, e, k) => {
      tri(a, b, c, k)
      tri(a, c, e, k)
    },
    big = name === 'van' || name === 'truck',
    S = []
  for (let i = 0; i < 10; i++) {
    const [z, h, w0, w1, w2] = d.slice(1 + i * 5, 6 + i * 5),
      hi = h > belt + 0.12
    S.push({ z: -z, h, w0: Math.max(w0, big ? 1 : 0), w1: hi ? w1 : Math.min(w1, w0), w2, b: hi ? belt : h - 0.04 })
  }
  for (let i = 0; i < 9; i++) {
    const a = S[i],
      b = S[i + 1],
      cab = !big || (name === 'van' ? b.z < -0.95 : b.z < -1.5),
      roof = Math.abs(a.h - b.h) / Math.abs(a.z - b.z) > 0.28 && Math.max(a.h, b.h) > belt + 0.2 && cab,
      side = Math.min(a.h, b.h) > belt + 0.1 && cab
    for (const s of [1, -1]) {
      const q = (A, B, C, D, k) => (s > 0 ? quad(A, B, C, D, k) : quad(A, D, C, B, k)),
        p = (o, w, y) => [w * s, y, o.z]
      q(p(a, a.w0 * 0.97, 0.2), p(a, a.w0, 0.4), p(b, b.w0, 0.4), p(b, b.w0 * 0.97, 0.2), 10)
      q(p(a, a.w0, 0.4), p(a, a.w1, a.b), p(b, b.w1, b.b), p(b, b.w0, 0.4), 0)
      q(p(a, a.w1, a.b), p(a, a.w2, a.h), p(b, b.w2, b.h), p(b, b.w1, b.b), side ? 9 : 0)
    }
    quad([-a.w2, a.h, a.z], [-b.w2, b.h, b.z], [b.w2, b.h, b.z], [a.w2, a.h, a.z], roof ? 9 : 0)
  }
  for (const [o, s, k] of [
    [S[0], 1, 12],
    [S[9], -1, 11]
  ]) {
    const f = (w, y, e = 0) => [w * s, y, o.z + e * s]
    quad(f(-o.w0, 0.25), f(o.w0, 0.25), f(o.w2, o.h), f(-o.w2, o.h), 0)
    const y = Math.min(o.h, belt) - 0.16
    for (const c of [-1, 1])
      quad(
        f(c * o.w0 * 0.72 - 0.15, y - 0.07, 0.03),
        f(c * o.w0 * 0.72 + 0.15, y - 0.07, 0.03),
        f(c * o.w0 * 0.72 + 0.15, y + 0.07, 0.03),
        f(c * o.w0 * 0.72 - 0.15, y + 0.07, 0.03),
        k
      )
  }
  for (const w of Object.values(wheels)) {
    const x = -w[0] + Math.sign(-w[0]) * 0.13,
      s = Math.sign(x),
      c = [x, rad, -w[2]]
    for (let i = 0; i < 6; i++) {
      const p = (j) => [x, rad + Math.sin((j * TAU) / 6) * rad, -w[2] + Math.cos((j * TAU) / 6) * rad * -s]
      tri(c, p(i), p(i + 1), 10)
    }
  }
  const n = K.length,
    buf = new ArrayBuffer(n * 32),
    F = new Float32Array(buf),
    H = new Int16Array(buf),
    B = new Uint8Array(buf),
    A = new THREE.Vector3(),
    C = new THREE.Vector3(),
    D = new THREE.Vector3()
  for (let i = 0; i < n; i += 3) {
    A.fromArray(P, i * 3)
    C.fromArray(P, i * 3 + 3).sub(A)
    D.fromArray(P, i * 3 + 6).sub(A)
    C.cross(D).normalize()
    for (let j = 0; j < 3; j++) {
      const o = (i + j) * 8
      F.set(P.slice((i + j) * 3, (i + j) * 3 + 3), o)
      H.set([C.x * 32767, C.y * 32767, C.z * 32767], o * 2 + 10)
      B.set([K[i] === 10 ? 120 : 255, K[i], 0, tag], o * 4 + 28)
    }
  }
  return geom(
    F,
    H,
    B,
    Uint16Array.from({ length: n }, (_, i) => i)
  )
}
// lamps that have no picture of their own light, as boxes on the front and on the back: from the middle, to the side, bottom, top. Number plates: x, height, front and rear
const HEAD = {
  wagon: [0.38, 0.78, 0.59, 0.76],
  suv: [0.44, 0.68, 0.7, 0.89],
  sedan: [0.42, 0.74, 0.56, 0.75],
  van: [0.45, 0.98, 1.05, 1.35],
  suv_mid: [0.42, 0.85, 0.81, 1],
  suv_large: [0.5, 0.92, 0.81, 0.99],
  crossover: [0.47, 0.83, 0.7, 0.98],
  suv_compact: [0.47, 0.75, 0.72, 0.93]
}
const TAIL = {
  sedan: [0.4, 0.76, 0.71, 0.95],
  van: [0.9, 1.1, 0.88, 1.45],
  suv: [0.52, 0.72, 0.8, 1.15],
  suv_mid: [0.33, 0.85, 1, 1.2],
  suv_large: [0.38, 0.88, 0.96, 1.15],
  crossover: [0.58, 0.8, 0.76, 1.09],
  suv_compact: [0.58, 0.76, 0.87, 1.2]
}
const PLATE = {
  hatch: [0, 0.5, 0, 0.79],
  sedan: [0, 0.443, 0, 0.785],
  wagon: [0, 0.47, 0, 0.755],
  van: [0, 0.55, -0.47, 0.955],
  suv: [0, 0.45, 0, 0.82],
  estate_sport: [0, 0.415, 0, 0.727],
  hatch_old: [0, 0.4, 0, 0.75],
  estate_old: [0, 0.45, 0, 0.778],
  truck: [0, 0.42, 0, 0.65],
  suv_mid: [0, 0.443, 0, 0.74],
  suv_large: [0, 0.54, 0, 0.89],
  crossover: [0, 0.517, 0, 0.91],
  suv_compact: [0, 0.48, 0, 0.875]
}
// where the bumper is behind each plate: rays through the triangles along the car
function plates(list, P) {
  if (!P) return []
  const T = [],
    hit = (x, y, s) => {
      let z = null
      for (let i = 0; i < T.length; i += 9) {
        const ax = T[i],
          ay = T[i + 1],
          bx = T[i + 3],
          by = T[i + 4],
          cx = T[i + 6],
          cy = T[i + 7],
          d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if (Math.abs(d) < 1e-9) continue
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d,
          v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d
        if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue
        const q = u * T[i + 2] + v * T[i + 5] + (1 - u - v) * T[i + 8]
        if (z === null || q * s > z * s) z = q
      }
      return z
    }
  const v = new THREE.Vector3()
  for (const {
    part: { p, i: ix },
    m
  } of list)
    for (let i = 0; i < ix.n; i += 3) {
      const c = []
      for (let k = 0; k < 3; k++) {
        const o = p.o + ix.a[ix.o + i + k] * p.s
        v.set(p.a[o] * p.k, p.a[o + 1] * p.k, p.a[o + 2] * p.k).applyMatrix4(m)
        c.push(v.x, v.y, v.z)
      }
      if (Math.min(c[1], c[4], c[7]) < 1.1 && Math.max(c[1], c[4], c[7]) > 0.3 && Math.abs(c[0]) < 1.2) T.push(...c)
    }
  const out = [],
    W2 = 0.221,
    H2 = 0.059
  for (const [s, x, y] of [
    [-1, P[0], P[1]],
    [1, P[2], P[3]]
  ]) {
    const far = (dy) => {
      let z = null
      for (const dx of [-0.2, -0.1, 0, 0.1, 0.2]) {
        const q = hit(x + dx, y + dy, s)
        if (q !== null && (z === null || q * s > z * s)) z = q
      }
      return z
    }
    let a = far(H2 - 0.008),
      b = far(-H2 + 0.008)
    a ??= b
    b ??= a
    if (a === null) continue
    const mx = s > 0 ? Math.max(a, b) : Math.min(a, b)
    if (Math.abs(a - b) > 0.03) a = b = mx
    a += s * 0.014
    b += s * 0.014
    const l = -s * W2,
      ny = ((b - a) * s) / (2 * H2),
      n = Math.hypot(1, ny),
      e = [
        [x + l, y + H2, a, 0, 0],
        [x + l, y - H2, b, 0, 1],
        [x - l, y - H2, b, 1, 1],
        [x - l, y + H2, a, 1, 0]
      ],
      f = (k, w) => ({ a: new Float32Array(e.flatMap(k)), o: 0, s: w, n: 4, k: 1 })
    out.push({
      part: {
        p: f((q) => q.slice(0, 3), 3),
        n: f(() => [0, ny / n, s / n], 3),
        t: f((q) => q.slice(3), 2),
        c: null,
        i: { a: new Uint16Array(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2, 0, 2, 3]), o: 0, n: 6 }
      },
      m: new THREE.Matrix4(),
      kind: 14,
      layer: 0
    })
  }
  return out
}
// 64 made-up Finnish plates on one sheet
async function plateSheet(w) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d'),
    W = w / 4,
    H = w / 16,
    L = 'ABCEFGHIJKLMNORSTUVXYZ'
  let s = 4711
  const r = (n) => {
    s = (s * 1664525 + 1013904223) >>> 0
    return Math.floor((s / 4294967296) * n)
  }
  c.width = c.height = w
  g.textBaseline = 'middle'
  for (let i = 0; i < 64; i++) {
    const x = (i % 4) * W,
      y = (i >> 2) * H
    g.fillStyle = '#17181a'
    g.fillRect(x, y, W, H)
    g.fillStyle = '#f1f1ed'
    g.beginPath()
    g.roundRect(x + W * 0.008, y + H * 0.035, W * 0.984, H * 0.93, H * 0.12)
    g.fill()
    g.strokeStyle = '#1a1a1a'
    g.lineWidth = W * 0.007
    g.beginPath()
    g.roundRect(x + W * 0.02, y + H * 0.08, W * 0.96, H * 0.84, H * 0.1)
    g.stroke()
    g.fillStyle = '#1140a0'
    g.fillRect(x + W * 0.024, y + H * 0.1, W * 0.085, H * 0.8)
    g.fillStyle = '#f5d327'
    for (let k = 0; k < 12; k++)
      g.fillRect(
        x + W * 0.066 + Math.cos((k * TAU) / 12) * W * 0.026,
        y + H * 0.36 + Math.sin((k * TAU) / 12) * W * 0.026,
        W * 0.006,
        W * 0.006
      )
    g.fillStyle = '#fff'
    g.textAlign = 'center'
    g.font = `700 ${H * 0.2}px Arial`
    g.fillText('FIN', x + W * 0.067, y + H * 0.76)
    g.fillStyle = '#121212'
    g.font = `700 ${H * 0.8}px "DIN Alternate","Arial Narrow",Arial,sans-serif`
    g.fillText(`${L[r(22)]}${L[r(22)]}${L[r(22)]}`, x + W * 0.318, y + H * 0.54, W * 0.36)
    g.fillText('-', x + W * 0.54, y + H * 0.52, W * 0.06)
    g.fillText(`${100 + r(900)}`, x + W * 0.768, y + H * 0.54, W * 0.36)
  }
  return new Promise((ok) => c.toBlob(ok, 'image/png'))
}
export const EX = [
  ['iC', 4],
  ['iS', 4]
]
export class Vehicles3D {
  constructor(renderer, scene, camera, W, traffic, jobs, S) {
    Object.assign(this, {
      r: renderer,
      scene,
      camera,
      W,
      T: traffic,
      jobs,
      S,
      on: false,
      state: 'waiting',
      near: [],
      view: new View(),
      o: {},
      o2: {},
      types: [],
      fail: []
    })
    this.g = new THREE.Group()
    this.g.name = 'vehicles'
    scene.add(this.g)
    this.D = []
    this.lp = { x: 1e9, z: 0 }
  }
  async load() {
    this.state = 'loading'
    const list = (await getJSON(MODELS + 'models.json')).items,
      step = slice(3),
      hw = QUAL.low ? 512 : 1024,
      r = this.r,
      want = QUAL.low ? LOWSET : TYPES,
      wh = Array.from({ length: 58 }, () => new THREE.Vector4(0, 0, 0, 1))
    glass.uniforms.uWh.value = wh
    let L
    await this.jobs.add(() => {
      L = {
        c: new Layers(r, hw, hw, 8, 'srgb', 4),
        a: new Layers(r, 512, 512, 7, 'rgba', 2),
        n: new Layers(r, hw, hw, 7, 'rg', 2),
        e: new Layers(r, 256, 256, 7, 'rgba', 2)
      }
    })
    const T = (l, lit) => ({
      tVC: { value: l.c.t },
      tVA: { value: l.a.t },
      tVN: { value: l.n.t },
      tVE: { value: l.e.t },
      uLit: { value: lit }
    })
    await L.c.put(7, await plateSheet(hw), [230, 230, 226], this.jobs)
    const def = (this.def = body(T(L, 0)))
    def.uniforms.uWh.value = wh
    this.mat = material(def, 'vehicle')
    this.gmat = material(glass, 'vehicleglass', { glass: true })
    this.dmat = decal()
    const mats = [this.mat]
    const fill = async (g, l, i) => {
      await l.c.put(i, g.image('color') || g.image('tc'), [128, 128, 128], this.jobs)
      await l.a.put(i, g.image('orm') || g.image('tm'), [255, 200, 0], this.jobs)
      await l.n.put(i, g.image('normal') || g.image('tn'), [128, 128, 255], this.jobs)
      await l.e.put(i, g.image('emissive') || g.image('te'), [0, 0, 0], this.jobs)
    }
    const pool = async (geo, mat, cap, o) => {
      const p = new Pool(this.g, geo, mat, cap, EX, o)
      await first(r, this.scene, this.camera, p.m)
      p.m.visible = true
      p.m.count = 0
      this.pools.push(p)
      await this.jobs.add(() => {})
      return p
    }
    this.pools = []
    let pal = false
    const KIND = {
        paint: 0,
        trim: 1,
        body: 3,
        display: 4,
        strip_front: 5,
        lamps_front: 5,
        strip_rear: 6,
        lamps_rear: 6,
        lamps_amber: 7,
        lamps_off: 8,
        lamps_front_off: 8,
        lamps_rear_off: 8
      },
      split = (P, o = {}) => ({
        solid: P.filter((p) => p.mat !== 'glass').map((part) => ({
          part,
          m: new THREE.Matrix4().multiplyMatrices(o.m || F180, part.m),
          kind: o.wheel && part.mat === 'paint' ? 13 : o.map && part.mat === 'paint' ? 2 : (KIND[part.mat] ?? 1),
          layer: o.layer || 0,
          wheel: o.wheel || 0,
          fix: o.fix
        })),
        glass: P.filter((p) => p.mat === 'glass').map((part) => ({
          part,
          m: new THREE.Matrix4().multiplyMatrices(o.m || F180, part.m),
          kind: 0
        }))
      })
    const add = async (name) => {
      const k = TYPES.indexOf(name),
        q = list.find((i) => i.name === name),
        g = await GLB.load(MODELS + q.file),
        layer = TEX[name] ?? PALL,
        w = q.wheels,
        t = {
          k,
          name,
          q,
          P: [],
          wb: w.fl[2] - w.rl[2],
          ro: -w.rl[2],
          L: q.dims_m[2],
          W: Math.min(q.dims_m[0], q.dims_m[2] * 0.42)
        }
      ;['fl', 'fr', 'rl', 'rr'].forEach((c, i) => wh[k * 4 + i].set(-w[c][0], w[c][1], -w[c][2], q.wheel_radius))
      if (layer !== PALL || !pal) {
        if (layer === PALL) pal = true
        await fill(g, L, layer)
      }
      const L2 = q.dims_m[2] / 2,
        hl = HEAD[name],
        tl = TAIL[name],
        ws = Object.values(w),
        rr = (q.wheel_radius * 0.86) ** 2,
        in_ = (b, x, y) => {
          x = Math.abs(x)
          return x > b[0] && x < b[1] && y > b[2] && y < b[3]
        }
      const odd = name === 'suv',
        fixW = (x, y, z, k, r, i) => [k, 10, 13][r.dark?.[i] || 0],
        tyre = (P) => {
          if (odd)
            for (const r of P) {
              const v = new THREE.Vector3(),
                at = (i) => {
                  const o = r.p.o + i * r.p.s
                  v.set(r.p.a[o] * r.p.k, r.p.a[o + 1] * r.p.k, r.p.a[o + 2] * r.p.k).applyMatrix4(r.m)
                  return Math.hypot(v.y, v.z)
                }
              r.dark = new Uint8Array(r.p.n)
              let hw = 0
              for (let i = 0; i < r.p.n; i++) {
                at(i)
                hw = Math.max(hw, Math.abs(v.x))
              }
              for (let i = 0; i < r.i.n; i += 3) {
                const t = [0, 1, 2].map((k) => r.i.a[r.i.o + i + k]),
                  d = []
                let x = 9
                for (const j of t) {
                  d.push(at(j))
                  x = Math.min(x, Math.abs(v.x))
                }
                const o = Math.max(...d) / q.wheel_radius,
                  c = o > 0.8 ? 1 : o < 0.7 && x > hw * 0.4 ? 2 : 0
                if (c) for (const j of t) r.dark[j] = c
              }
            }
          return P
        } // one model has white tyres
      const fix = (x, y, z, k) =>
          odd &&
          Math.abs(x) > 0.45 &&
          ws.some((c) => {
            const d = Math.hypot(y - c[1], z + c[2]) / q.wheel_radius
            return d > 0.66 && d < 1.04
          })
            ? 10
            : k === 1
              ? odd && z > L2 - 1.3 && y > 0.95 && Math.abs(x) < 0.66 && !(z > L2 - 0.35 && in_(tl, x, y))
                ? 10
                : hl && z < -L2 + (odd ? 0.45 : 0.8) && in_(hl, x, y)
                  ? 15
                  : tl &&
                      z > L2 - (odd ? 0.35 : 0.75) &&
                      in_(tl, x, y) &&
                      !(name === 'sedan' && y > 0.9 && Math.abs(x) < 0.53) /* the white edge of the lid is no lamp */
                    ? 16
                    : k
              : (k === 0 || k === 2) && Math.abs(x) > 0.5 && ws.some((c) => (y - c[1]) ** 2 + (z + c[2]) ** 2 < rr)
                ? 13
                : k,
        p0 = split(await g.parts(g.find('LOD0'))).solid,
        pl = plates(p0, PLATE[name])
      for (const l of [2, 1, 0]) {
        const B = await g.parts(g.find('LOD' + l))
        if (!l && !QUAL.low)
          for (let i = 0; i < B.length; i++)
            if (B[i].mat === 'paint') B[i] = await rounded(B[i], step, B[i].m.getMaxScaleOnAxis())
        const s = split(B, { layer, map: name === 'hatch', fix })
        if (l < 2) s.solid.push(...pl)
        if (l === 0)
          for (const [i, c] of ['fl', 'fr', 'rl', 'rr'].entries()) {
            const nd = (i > 1 && g.find('wheel_rear')) || g.find('wheel'),
              m = F180.clone().multiply(new THREE.Matrix4().makeTranslation(...w[c]))
            if (w[c][0] < 0) m.multiply(F180)
            s.solid.push(...split(tyre(await g.parts(nd, nd)), { m, layer, wheel: k * 4 + i + 1, fix: fixW }).solid)
          }
        const geo = await join(s.solid, step, k)
        t.P[l] = await pool(geo, this.mat, l ? 48 : 10, { cast: l === 2 })
        if (s.glass.length && l === 0)
          t.G = await pool(await join(s.glass, step), this.gmat, 10, { recv: false, order: 3, opaqueAO: true })
        await step()
      }
      t.P[3] = await pool(farGeo(name, w, q.wheel_radius), this.mat, 256, { cast: false })
      this.types[k] = t
    }
    await this.jobs.add(() => {
      const p = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
      this.dec = new Pool(this.g, p, this.dmat, 256, [['iD', 4]], { recv: false, order: 1, opaqueAO: true })
    })
    const todo = want.slice(),
      run = async () => {
        while (todo.length) {
          const n = todo.shift()
          try {
            await add(n)
          } catch (e) {
            this.fail.push(n + ': ' + e.message)
          }
        }
      }
    await Promise.all([run(), run()])
    if (this.types.filter(Boolean).length < 3) throw new Error('too few cars: ' + this.fail.join(', '))
    const own = async (file, tex, lit, nc = 1) => {
      const g = await GLB.load(MODELS + 'vehicles/' + file),
        l = await this.jobs.add(() => ({
          c: new Layers(r, ...tex, nc, 'srgb', 8),
          a: new Layers(r, tex[0] / 2, tex[1] / 2, 1, 'rgba', 4),
          n: new Layers(r, tex[0] / 2, tex[1] / 2, 1, 'rg', 4),
          e: new Layers(r, tex[0] / 2, tex[1] / 2, 1, 'rgba', 4)
        }))
      await fill(g, l, 0)
      if (nc > 1) await l.c.put(1, await lineSheet(...tex), [5, 5, 5], this.jobs)
      const d = body(T(l, lit))
      d.uniforms.uWh.value = wh
      const mat = material(d, 'vehicle')
      mats.push(mat)
      return { g, mat, def: d }
    }
    const big = QUAL.low ? 1024 : 2048
    try {
      // tram: two end cars, a middle car with the pantograph, two bellows
      const { g, mat } = await own('tram.glb', [big, big], 0.9),
        t = { P: [] }
      for (const l of [2, 1, 0]) {
        const n = (x) => g.find(`LOD${l}_${x}`),
          at = async (x, y) => {
            const s = split(await g.parts(n(x), n(x)))
            if (y) {
              const e = split(await g.parts(n(y), n(x)))
              s.solid.push(...e.solid)
            }
            return s
          },
          fr = await at('carA', 'lights_front'),
          mi = await at('carB', 'pantograph')
        const C = n('carC'),
          cl = await g.parts(C, C),
          ll = await g.parts(n('lights_rear'), C),
          re = split([...cl, ...ll]),
          bl = await at('bellows1'),
          o = { cast: true }
        for (const s of bl.solid) s.kind = 10
        t.P[l] = []
        for (const s of [fr, mi, re, bl]) t.P[l].push(await pool(await join(s.solid, step), mat, 6, o))
        if (l === 0) {
          t.IN = [fr, mi, re].map((s) => {
            let a = 0,
              k = 0
            for (const { part: p } of s.solid) {
              if (p.mat === 'trim' && k++ === 1) return [a, p.i.n]
              a += p.i.n
            }
          })
          t.G = []
          for (const s of [fr, mi, re])
            t.G.push(await pool(await join(s.glass, step), this.gmat, 6, { recv: false, order: 3, opaqueAO: true }))
        }
      }
      this.tram3 = t
      {
        const q = t.P[0][0].m.geometry,
          P = q.attributes.position,
          I = q.index.array,
          l = [],
          in_ = (i) => {
            const x = P.getX(i),
              y = P.getY(i),
              z = P.getZ(i)
            return x > -0.18 && x < 0.92 && y > 1.24 && y < 2.36 && z < -12.4 && z > -13.02
          }
        for (let i = 0; i < I.length; i += 3) if (in_(I[i]) && in_(I[i + 1]) && in_(I[i + 2])) l.push(i)
        this.wiper = { l, was: l.map((i) => [I[i + 1], I[i + 2]]), off: false }
      }
    } catch (e) {
      this.fail.push('tram: ' + e.message)
    }
    try {
      const { g, mat, def } = await own('bus.glb', [big, (big / 2048) * 1400], 0.95, 2),
        t = { k: 13, def, name: 'bus', P: [], wb: 6.8, ro: 2.55, rf: 6.8, L: 14, W: 2.55, bus: true }
      for (const l of [2, 1, 0]) {
        const s = split(await g.parts(g.find('LOD' + l))),
          geo = await join(s.solid, step)
        if (l === 0) rigBusWheels(geo, wh)
        t.P[l] = await pool(geo, mat, BUSES, { cast: l === 2 })
        if (l === 0)
          t.G = await pool(await join(s.glass, step), this.gmat, BUSES, { recv: false, order: 3, opaqueAO: true })
      }
      this.bus = t
    } catch (e) {
      this.fail.push('bus: ' + e.message)
    }
    const one = (m, geo, ex) => {
        const p = new Pool(new THREE.Group(), geo, m, 1, ex)
        p.m.visible = true
        p.m.castShadow = true
        return p.m
      },
      any = this.types.find(Boolean)
    await warm(r, this.scene, this.camera, [
      ...mats.map((m) => one(m, any.P[2].geo, EX)),
      one(this.gmat, any.P[2].geo, EX),
      one(this.dmat, this.dec.geo, [['iD', 4]])
    ])
    await this.jobs.add(() => this.swap())
    this.state = 'ready'
    this.extras = new Extras(this)
    this.boarding = new Boarding(this)
    this.cockpit = new Cockpit(this)
    this.riders = new Riders(this)
    {
      const R = this.riders,
        crew = R.crew
      R.crew = function (F, t, me) {
        const l = crew.call(this, F, t, me)
        return t.bus ? l.filter((r) => r.clip !== 'sit' || r.z > -3.2) : l
      }
    }
    /* the first row of a bus stays empty: the legs came out in the front wheel arch */ this.cockpit
      .load()
      .catch((e) => console.warn('no cockpit:', e.message))
  }
  // from here on the simple models rest
  swap() {
    const T = this.T,
      have = this.types.filter(Boolean)
    this.r_ = T.r
    const cars = have.filter((t) => t.name !== 'truck')
    this.have = have
    for (const m of [...T.near, ...T.farM]) m.visible = false
    if (this.tram3) for (const t of T.trams) for (const m of [...t.m, ...t.j]) m.visible = false
    const share = (o) => o.q.traffic_share || 0.05,
      dress = (c, k, paint) => {
        const t = k !== undefined && this.types[k] ? this.types[k] : have[pick(have, T.r(), share)],
          w = t.name === 'van' || t.name === 'truck'
        c.k = t.k
        c.kt = t
        const p = PAINT[paint ?? (w && T.r() < 0.72 ? WHITE : pick(PAINT, T.r()))],
          v = 0.88 + T.r() * 0.24
        c.e_ = [
          new Float32Array([p.c[0] * v, p.c[1] * v, p.c[2] * v, ((c.no ??= this.plate(c)) + 0.5) / 4096]),
          new Float32Array(4)
        ]
        c.m = new Float32Array(16)
      }
    this.dress = dress
    this.no = 0
    this.used = []
    for (const c of T.cars) dress(c)
    this.still = true
    for (const c of T.parked) {
      dress(c, c.k0, c.paint)
      c.e_[0][3] += 1
      this.stand(c)
      mat4(c.m, c.x, c.y, c.z, c.a, c.p, c.r || 0)
      c.d = { m: c.m, e: c.e_ }
      c.s = 0
    }
    if (this.bus) {
      const n = BUSES
      for (let i = 0; i < n && i < T.cars.length; i++) {
        const c = T.cars[(i * 7) % T.cars.length]
        if (c.bus) continue
        c.bus = true
        c.len = 9.6
        c.kt = this.bus
        c.k = 13
        c.e_[0][3] = (((i * 11 + 1) % 100) + 0.5) / NSHOW
        if (c.e) {
          c.e.cars.splice(c.e.cars.indexOf(c), 1)
          c.e = null
        }
      }
    }
    const S = this.S
    this.me = { x: 0 }
    dress(this.me, TYPES.indexOf('suv_mid'), 8)
    this.me.v = 0
    this.on = true
    T.v3 = this
    T.dirty = true
  }
  // 4096 plates for more cars than that: the same one comes back only 600 m away, and never on a car in the traffic
  plate(c) {
    const U = this.used
    for (let k = 0; ; k++) {
      const n = (this.no++ * 1597) % 4096,
        l = U[n]
      if (l && k < 4096 && l.some((o) => !o.st || Math.hypot(o.x - c.x, o.z - c.z) < 600)) continue
      ;(U[n] ||= []).push({ x: c.x, z: c.z, st: this.still })
      return n
    }
  }
  // A parked car stands on its four wheels: tilted with the ground under them, not sunk into it. One that would hang between two levels is left out.
  stand(c, t = c.kt, ground = this.W.ground) {
    const W = this.W,
      s = Math.sin(c.a),
      q = Math.cos(c.a),
      f = t.wb - t.ro,
      u = t.W / 2 - 0.17,
      g0 = ground(c.x, c.z, c.y + 0.6),
      at = (z, x) => {
        const X = c.x - s * z + q * x,
          Z = c.z - q * z - s * x,
          h = ground(X, Z, g0 + 0.5),
          lift = c.autoPark && h < W.height(X, Z) + 0.35 ? W.lift(X, Z) : 0
        return clamp(h + lift, g0 - 0.7, g0 + 0.7)
      },
      a = at(f, -u),
      b = at(f, u),
      d = at(-t.ro, -u),
      e = at(-t.ro, u),
      wb = t.wb
    const p = Math.atan2((a + b - d - e) / 2, wb),
      r = Math.atan2((b + e - a - d) / 2, 2 * u),
      tw = Math.abs(a + e - b - d) / 4
    if (tw > 0.16 || Math.abs(p) > 0.3 || Math.abs(r) > 0.24) {
      if (!c.autoPark) c.hide = true
      return
    }
    c.p = p
    c.r = r
    c.y = ((a + b) * (t.ro / wb)) / 2 + ((d + e) * (f / wb)) / 2 + Math.max(0, tw - 0.012) // the lowest wheel no more than 12 mm in
  }
  borrow(c) {
    this.wr?.swap(c)
    if (this.on && c.kt) {
      this.me.k = c.k
      this.me.kt = c.kt
      this.me.taxi = !!c.taxi
      this.me.s = 0
      this.me.sp = this.me.v = this.me.tl = 0
      this.me.e_[0].set(c.e_[0])
      if (this.me.e_[0][3] >= 1) this.me.e_[0][3] -= 1
    }
  } // the player takes a parked car
  // ---- a car follows its lane like a real one: the front wheels steer for a point ahead, the rear wheels trail behind
  pose(c, dt, D) {
    if (c.hit) {
      this.T.crash.pose(c)
      return
    }
    const N = this.T.net,
      t = c.kt,
      W = this.W,
      rf = t.rf || t.ro,
      s = (c.st ||= { ok: false, steer: 0, spin: 0, yf: 0, yr: 0, r: 0, tail: 0, sq: 0 }),
      lane = (d, o) => {
        if (this.T.drive) return this.T.drive.curve(c, d, o)
        let e = c.e
        if (d > e.L && c.nx) {
          d -= e.L
          e = c.nx
        }
        N.at(e, Math.min(d, e.L), o)
        const q = e.q,
          l =
            (q.ln
              ? (c.la ?? q.ln[c.t === 1 ? 1 : 0])
              : q.o
                ? Math.max(0, q.w / 4 - 0.5) * (c.t === 1 ? 1 : -1) * (q.w > 6.5 ? 1 : 0)
                : Math.min(q.w / 4, 1.9)) + (c.off || 0)
        o.X = o.x - o.dz * l
        o.Z = o.z + o.dx * l
        return o
      }
    const p = lane(c.d, this.o)
    let sa = Math.sin(s.a),
      ca = Math.cos(s.a),
      cx = s.x - sa * rf,
      cz = s.z - ca * rf
    if (!s.ok || Math.hypot(p.X - cx, p.Z - cz) > (t.bus ? 11 : 8) || D > 240) {
      s.a = Math.atan2(-p.dx, -p.dz)
      s.x = p.X - p.dx * rf
      s.z = p.Z - p.dz * rf
      s.ok = D <= 240
      s.steer = 0
      s.yf = s.yr = c.y
      s.v = c.v
    } else if (dt > 0) {
      const along = (p.X - cx) * -sa + (p.Z - cz) * -ca,
        re = c.v < 0, // backwards it steers for a point behind
        q = lane(
          re
            ? Math.max(0.1, c.d - rf - 4)
            : c.d + clamp(2.4 + c.v * 0.5 + Math.max(0, c.v - 12) * 0.5, 3, 26) + (t.bus ? 1.5 : 0),
          this.o2
        ),
        dx = q.X - s.x,
        dz = q.Z - s.z,
        al = re ? Math.atan2(-dx, -dz) - s.a : clamp(wrap(Math.atan2(-dx, -dz) - s.a), -1.5, 1.5),
        want = clamp(Math.atan((2 * t.wb * Math.sin(al)) / Math.max(1, Math.hypot(dx, dz))), -0.64, 0.64)
      s.steer += clamp(want - s.steer, -1.5 * dt, 1.5 * dt)
      const v = re ? c.v : c.v < 0.05 ? 0 : Math.max(0, c.v + clamp(along * 0.9, -0.4 * c.v, 0.4 * c.v + 0.4))
      s.a += (v / t.wb) * Math.tan(s.steer) * dt
      s.x -= Math.sin(s.a) * v * dt
      s.z -= Math.cos(s.a) * v * dt
      s.spin += v * dt
      const acc = (c.v - s.v) / dt
      s.v = c.v
      s.sq += (clamp(acc, -6, 3) * 0.0052 - s.sq) * Math.min(1, dt * 5)
      s.lr =
        (s.lr || 0) +
        (clamp(-((v * v) / t.wb) * Math.tan(s.steer) * 0.006, -0.05, 0.05) - (s.lr || 0)) * Math.min(1, dt * 4)
      s.tail = acc < -0.7 || c.v < 0.25 ? Math.min(1, s.tail + dt * 9) : Math.max(0, s.tail - dt * 7)
    }
    sa = Math.sin(s.a)
    ca = Math.cos(s.a)
    const fx = s.x - sa * t.wb,
      fz = s.z - ca * t.wb,
      k = Math.min(1, dt * 14),
      G = (x, z, y) => {
        const h = W.ground(x, z, y)
        return h < y - 1.6 && c.y > h + 1.6 ? y : h
      } // a wheel beside the deck does not pull the car down
    if (D < 240) {
      const a = G(fx, fz, s.yf),
        b = G(s.x, s.z, s.yr)
      s.yf += (a - s.yf) * (Math.abs(a - s.yf) > 1.2 ? 1 : k)
      s.yr += (b - s.yr) * (Math.abs(b - s.yr) > 1.2 ? 1 : k)
      if (D < 45) {
        const l = W.ground(s.x - ca * 0.75, s.z + sa * 0.75, s.yr),
          r = W.ground(s.x + ca * 0.75, s.z - sa * 0.75, s.yr)
        s.r += (clamp(Math.atan2(r - l, 1.5), -0.12, 0.12) - s.r) * Math.min(1, dt * 7)
      }
    }
    c.x = s.x - sa * rf
    c.z = s.z - ca * rf
    c.a = s.a
    const mx = s.x - sa * t.ro,
      mz = s.z - ca * t.ro,
      y = D < 240 ? s.yr + ((s.yf - s.yr) * t.ro) / t.wb : c.y,
      pt = D < 240 ? Math.atan2(s.yf - s.yr, t.wb) : c.p
    c.mx = mx
    c.mz = mz
    c.my = y
    mat4(c.m, mx, y, mz, s.a, pt + s.sq, s.r + (s.lr || 0))
    const e = c.e_[1]
    e[0] = s.steer
    e[1] = s.spin
    e[2] = Math.min(1, 0.1 + 0.25 * U.uNight.value + s.tail) + (D < 200 ? 4 * (c.lit || 0) : 0)
    e[3] = t.wb && !t.bus && D < 60 ? lean(1, s.sq, s.lr || 0) : 1
  }
  rebuild(P) {
    // parked cars near the camera, and the far crowd of them, only change when the camera moves
    const T = this.T,
      far = this.types.map(() => []),
      np = [[], [], []],
      R = LOD[2] + 14,
      F = (this.F = clamp(420 + Math.max(0, P.y - this.W.height(P.x, P.z)) * 14, 420, FARR)),
      se = (this.se = 1.42 * clamp(130 + Math.max(0, P.y - this.W.height(P.x, P.z)) * 2.2, 150, 700)),
      out = this.types.map(() => [])
    this.near.length = 0 // from the street a car 400 m away is three pixels high
    for (const c of T.parked) {
      if (c.hide || !c.m) continue
      const d = Math.hypot(c.x - P.x, c.z - P.z)
      if (d < R || (c.kt.bus && d < F)) {
        this.near.push(c)
        if (d < 75) np[0].push(c)
      } else if (d < F) (d < se ? far : out)[c.k].push(c.d)
    }
    T.np = np
    T.dirty = false
    this.fl = far.map((l, k) => [l, out[k]])
    this.sort(P) // only the first `sn` lie inside the shadow map (sky.js follow)
    this.lp = { x: P.x, z: P.z, y: P.y }
  }
  // of the far crowd only the cars in front of the camera are drawn: sorted out again after a turn of 7 degrees, with 17 degrees to spare at both sides
  sort(P) {
    const C = this.camera,
      e = C.matrixWorld.elements,
      k = Math.sqrt(1 - Math.min(0.99, e[9] * e[9])),
      all = (this.al = Math.abs(e[9]) > 0.56 || C.fov > 80),
      ch = Math.cos(Math.min(1.5, Math.atan((Math.tan((C.fov + 6) * 0.008727) * C.aspect) / k) + 0.3)),
      fx = -e[8] / k,
      fz = -e[10] / k,
      see = ({ m }) => {
        const x = m[12] - P.x,
          z = m[14] - P.z
        return x * fx + z * fz > ch * Math.hypot(x, z)
      }
    this.ya = Math.atan2(e[8], e[10])
    this.types.forEach((t, i) => {
      if (!t) return
      let [a, b] = this.fl[i]
      if (!all) {
        a = a.filter(see)
        b = b.filter(see)
      }
      t.P[3].sn = a.length
      t.P[3].fixed(a.concat(b))
    })
  }
  show(c, t, d, x, y, z, rad, cast) {
    // c = { d: { m, e }, s: level }
    // Only the nearest mesh has separate wheels. Keep long vehicles on that mesh from the chase camera.
    const close = c === this.me && this.S.mode === 'drive' ? Math.max(LOD[0], 18) : LOD[0]
    let l = c.s ?? 3
    const h = 1.06
    l =
      d < close * (l > 0 ? 1 : h)
        ? 0
        : d < LOD[1] * (l > 1 ? 1 : h)
          ? 1
          : d < LOD[2] * (l > 2 ? 1 : h) || !t.P[3]
            ? 2
            : 3
    c.s = l
    const P = t.P[l],
      vis = this.view.has(x, y + 1, z, rad),
      near = vis || this.view.has(x, y + 1, z, rad + 1 + SUN.cot * (rad > 5 ? 4.5 : 2.8)) // near: its shadow may lie in the picture
    if (c.d.w && c.d.w.show(c.d, d, vis, cast)) {
      if (vis) this.shade(c, t, 0.86)
      return
    } // a damaged car has a body of its own (wreck.js)
    if (vis) {
      P.vis.push(c.d)
      if (l === 0) t.G?.vis.push(c.d)
    }
    if (cast && near && l < 3 && (l < 2 || !vis))
      t.P[2].shd.push(c.d) // the plainest shape is enough for the shadow
    else if (near && l === 3 && this.hi && d < this.se) t.P[2].shd.push(c.d)
    if (vis && d < 130) this.shade(c, t, 0.86 * Math.min(1, (130 - d) / 40))
  }
  // Use the tyre contact plane for the player's soft shadow. The chassis can
  // pitch, roll and heave independently without dragging a decal off the road.
  shade(c, t, opacity) {
    const w = c === this.me && this.S.mode === 'drive' && this.S.wheels
    const hw = t.W / 2 + 0.3,
      hl = t.L / 2 + 0.3
    if (w?.length !== 4) return this.mark(c.d.m, 0, 0, hw, hl, opacity)
    const car = this.S.car,
      m = (this.shadowPlane ||= new Float32Array(16))
    const load = w[0].load + w[1].load + w[2].load + w[3].load
    if (!(load > 0)) return
    let p = car.p,
      r = car.r,
      y = car.y
    // At a drop, an unloaded wheel's ground sample may be many metres below.
    if (Math.min(w[0].load, w[1].load, w[2].load, w[3].load) > 0) {
      const front = (w[0].y + w[1].y) * 0.5,
        rear = (w[2].y + w[3].y) * 0.5
      const track = Math.hypot(w[1].x - w[0].x, w[1].z - w[0].z)
      p = Math.atan2(front - rear, t.wb)
      r = Math.atan2(w[1].y - w[0].y + w[3].y - w[2].y, 2 * track)
      y = rear + ((front - rear) * t.ro) / t.wb
    }
    this.mark(mat4(m, car.x, y, car.z, car.a, p, r), 0, 0, hw, hl, opacity * 0.89)
    const radius = t.q?.wheel_radius || BUS_RADIUS
    for (let i = 0; i < 4; i++) {
      const q = w[i]
      if (q.load <= 0) continue
      const strength = Math.min(1, Math.sqrt((4 * q.load) / load))
      mat4(m, q.x, q.y - 0.012, q.z, car.a + q.steer, p, r)
      this.mark(m, 2, 0, radius * 0.72, radius * 1.15, opacity * strength)
      if (t.bus && i >= 2)
        this.mark(m, 2, BUS_AXLES[2] - BUS_AXLES[1], radius * 0.72, radius * 1.15, opacity * strength)
    }
  }
  // decal under or in front of a vehicle: dz metres ahead, half sizes
  mark(m, kind, dz, hx, hz, a) {
    let o = this.D[this.dn]
    if (!o) o = this.D[this.dn] = { m: new Float32Array(16), e: [new Float32Array(4)] }
    this.dn++
    o.m.set(m)
    o.m[12] += m[8] * dz + m[4] * 0.02
    o.m[13] += m[9] * dz + 0.02
    o.m[14] += m[10] * dz + m[6] * 0.02
    const e = o.e[0]
    e[0] = kind
    e[1] = hx
    e[2] = hz
    e[3] = a
    this.dec.vis.push(o)
  }
  // light from the windows, on the street or the platform to the right and to the left
  panes(m, dz, l, a) {
    for (const s of [1, -1]) {
      const n = this.dn
      this.mark(m, s > 0 ? 3 : 4, dz, 2.1, l, a)
      const q = this.D[n].m,
        x = s * 3.3
      q[12] += m[0] * x
      q[14] += m[2] * x
      const y = this.W.ground(q[12], q[14], m[13] + 0.5)
      q[13] = Math.abs(y - m[13] - m[9] * dz) < 0.7 ? y + 0.03 : q[13]
    }
  }
  beam(m, l, a) {
    // the light of the lamps lies on the road ahead, whatever its slope
    const n = this.dn,
      W = this.W,
      k = 1 / Math.hypot(m[8], m[10]),
      fx = -m[8] * k,
      fz = -m[10] * k,
      X = m[12] + fx * l,
      Z = m[14] + fz * l,
      y0 = W.ground(X, Z, m[13]),
      y1 = W.ground(X + fx * 13, Z + fz * 13, y0),
      dy = Math.abs(y1 - y0) < 2 ? y1 - y0 : 0,
      lit = (LAMPS.mean?.(X, Z) ?? 0) * 9,
      // the mark multiplies the paving: where no lamp stands the same light weighs more, under bright lamps and on snow less, or the road burns out
      dark = (lit < 1 ? 4.2 - 3.2 * lit : 1 / lit) * (1 - 0.35 * U.uSnow.value)
    this.mark(m, 1, 0, 6, 11, a * dark)
    mat4(this.D[n].m, X + fx * 11, y0 + (dy * 11) / 13 + 0.03, Z + fz * 11, Math.atan2(-fx, -fz), Math.atan2(dy, 13), 0)
  }
  begin() {
    this.dn = 0
    MX.value = 3.2 / this.r.toneMappingExposure
    this.view.set(this.camera)
  }
  update(dt) {
    if (!this.on) return
    const T = this.T,
      P = this.camera.position,
      night = U.uNight.value,
      me = this.me,
      S = this.S,
      sh = 120
    this.t = (this.t || 0) - dt
    if (T.dirty || (this.t < 0 && Math.hypot(P.x - this.lp.x, P.z - this.lp.z, (P.y - this.lp.y) * 0.5) > 7)) {
      this.rebuild(P)
      this.t = 0.35
    } else if (this.fl) {
      const e = this.camera.matrixWorld.elements,
        all = Math.abs(e[9]) > 0.56 || this.camera.fov > 80
      if (all !== this.al || (!all && Math.abs(wrap(Math.atan2(e[8], e[10]) - this.ya)) > 0.12)) this.sort(P)
    }
    for (const c of this.near) {
      if (c.hide) continue
      const d = Math.hypot(c.x - P.x, c.z - P.z, c.y - P.y)
      this.show(c, c.kt, d, c.x, c.y, c.z, c.kt.bus ? 8 : 3, d < sh)
    }
    for (const c of T.cars) {
      if (!c.e) continue
      if (c.isTow || c.kt.haul) {
        T.flow?.fleet.draw(c, dt, P, sh, night)
        continue
      }
      const D = Math.hypot(c.x - P.x, c.z - P.z)
      if (!c.D || c.D.d.m !== c.m)
        c.D = { d: { m: c.m, e: c.e_ }, s: 3 } /* taxis get new arrays when they are dressed (carextras.js) */
      this.pose(c, dt, D)
      const d = Math.hypot(c.mx - P.x, c.mz - P.z, c.my - P.y)
      if (d > this.F) continue
      this.show(c.D, c.kt, d, c.mx, c.my, c.mz, c.bus ? 8 : 3, d < sh)
      if (night > 0.05 && d < 170) {
        this.beam(c.m, c.kt.L / 2, 0.3 * night * (c.D.d.w ? c.D.d.w.lit : 1))
        if (d < 90) this.mark(c.m, 5, c.kt.L / 2 + 1.5, 1.5, 2, (0.2 + 0.5 * Math.min(1, c.e_[1][2])) * night)
        if (c.bus) this.panes(c.m, 0, 7, 0.22 * night)
      }
    }
    {
      const c = S.car,
        t = me.kt,
        dv = S.mode === 'drive',
        e = me.e_[1]
      // Kerbs stream in after parking, even while the camera stands still.
      if (c.autoPark && !dv && !c.bd?.on && Math.hypot(c.x - P.x, c.z - P.z) < 80) this.stand(c, t)
      mat4(me.m, c.x, c.y, c.z, c.a, c.p, c.r)
      if (dt > 0) {
        const acc = (Math.abs(S.v) - Math.abs(me.v)) / dt
        me.v = S.v
        me.sp = (me.sp || 0) + S.v * dt
        me.tl = clamp((me.tl || 0) + (dv && (acc < -2 || this.brake?.()) ? 9 : -7) * dt, 0, 1)
      }
      e[0] = S.steer * 1
      e[1] = me.sp || 0
      e[2] = dv ? Math.min(1, 0.1 + 0.25 * night + me.tl) : 0
      e[3] = dv ? playerWheels(S.wheels, t.bus ? BUS_RADIUS : t.q?.wheel_radius) : 0
      me.d ||= { m: me.m, e: me.e_ }
      if (!dv || S.cam || (t.bus && !S.room)) {
        const d = Math.hypot(c.x - P.x, c.z - P.z, c.y - P.y)
        if (d < this.F) this.show(me, t, d, c.x, c.y, c.z, t.bus ? 8 : 3, d < sh)
      }
      this.cockpit?.update(dt, me)
    }
    const wi = this.wiper,
      off = S.mode === 'tram' && !S.cam
    if (wi && off !== wi.off) {
      wi.off = off
      const ix = this.tram3.P[0][0].m.geometry.index,
        I = ix.array
      wi.l.forEach((i, k) => {
        I[i + 1] = off ? I[i] : wi.was[k][0]
        I[i + 2] = off ? I[i] : wi.was[k][1]
      })
      ix.needsUpdate = true
    } // no windscreen wiper across the view of the passenger
    if (this.tram3) for (const t of T.trams) if (t.trail) this.tram(t, P, sh)
    this.extras?.update(P, night)
    this.boarding?.update(P, dt)
  }
  // ---- 37 m, three rigid parts. The middle one stands on its two bogies, each end hangs on its joint and rests on its own bogie
  parts(t) {
    const N = this.T.tnet,
      o = this.o,
      at = (s) => {
        let d = Math.max(0, t.d - s)
        for (const e of t.path) {
          if (d <= e.L) {
            N.at(e, d, o)
            break
          }
          d -= e.L
        }
        const f = clamp(s / 7.55, 0, 4.999),
          i = f | 0,
          y = t.ys[i] + (t.ys[i + 1] - t.ys[i]) * (f - i)
        return [o.x, y, o.z]
      }
    const b1 = at(5.33),
      b2 = at(15.49),
      b3 = at(21.51),
      b4 = at(31.67),
      dir = (a, b) => [
        Math.atan2(b[0] - a[0], b[2] - a[2]),
        Math.atan2(a[1] - b[1], Math.hypot(a[0] - b[0], a[2] - b[2]))
      ],
      mid = b2.map((v, i) => (v + b3[i]) / 2),
      [yaw, pit] = dir(b2, b3),
      J = (s) => [
        mid[0] - Math.sin(yaw) * Math.cos(pit) * s,
        mid[1] + Math.sin(pit) * s,
        mid[2] - Math.cos(yaw) * Math.cos(pit) * s
      ],
      j1 = J(5.39),
      j2 = J(-5.39),
      [ya, pa] = dir(b1, j1),
      [yc, pc] = dir(j2, b4)
    const R = (t.r3 ||= [0, 1, 2, 3, 4].map(() => ({
        d: { m: new Float32Array(16), e: [new Float32Array([1, 1, 1, 0.4]), new Float32Array(4)] }
      }))),
      Y = 0.04
    mat4(R[0].d.m, j1[0], j1[1] + Y, j1[2], ya, pa, 0)
    mat4(R[1].d.m, mid[0], mid[1] + Y, mid[2], yaw, pit, 0)
    mat4(R[2].d.m, j2[0], j2[1] + Y, j2[2], yc, pc, 0)
    mat4(R[3].d.m, j1[0], j1[1] + Y, j1[2], yaw + wrap(ya - yaw) / 2, (pa + pit) / 2, 0)
    mat4(R[4].d.m, j2[0], j2[1] + Y, j2[2], yaw + wrap(yc - yaw) / 2, (pc + pit) / 2, 0)
    return [b1, mid, b4, j1, j2]
  }
  // where the passenger behind the windscreen sits, on the front part as it is drawn
  seat(t, v) {
    this.parts(t)
    const m = t.r3[0].d.m,
      x = 0.55,
      y = 2.25,
      z = -12.24
    return v.set(
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14]
    )
  }
  tram(t, P, sh) {
    if (Math.hypot(t.hx - P.x, t.hz - P.z) > 2600) return
    const [b1, mid, b4, j1, j2] = this.parts(t),
      R = t.r3,
      brake = t.v < 0.2 || t.v < (t.pv ?? t.v) - 1e-4 ? 1 : 0.35
    t.pv = t.v
    for (const q of R) {
      q.d.e[1][0] = t.door ? t.door[0] : 0
      q.d.e[1][1] = t.door ? t.door[1] : 0
      q.d.e[1][2] = brake
      q.d.e[1][3] = 1
    }
    const d = Math.min(...[b1, mid, b4].map((q) => Math.hypot(q[0] - P.x, q[1] - P.y, q[2] - P.z))),
      // Keep the glazed body through small changes of distance at a stop.
      k = DISTANCE.tram,
      near = 65 * k * (!QUAL.low && t.bodyLevel === 0 ? 1.08 : 1),
      far = 170 * k * (!QUAL.low && t.bodyLevel < 2 ? 1.08 : 1),
      l = d < near ? 0 : d < far ? 1 : 2
    t.bodyLevel = l
    ;[
      [0, 0, b1],
      [1, 1, mid],
      [2, 2, b4],
      [3, 3, j1],
      [4, 3, j2]
    ].forEach(([i, p, c]) => {
      const vis = this.view.has(c[0], c[1] + 2, c[2], p === 3 ? 3 : 8.5)
      if (vis) {
        this.tram3.P[l][p].vis.push(R[i].d)
        if (l === 0 && p < 3) this.tram3.G[p].vis.push(R[i].d)
        if (p < 3 && d < 130) this.mark(R[i].d.m, 0, p === 0 ? -6.5 : p === 2 ? 6.5 : 0, 1.55, p === 1 ? 5.6 : 6.9, 0.8)
      } else if (d < sh && this.view.has(c[0], c[1] + 2, c[2], 9.5 + SUN.cot * 4.5)) this.tram3.P[l][p].shd.push(R[i].d)
    })
    if (U.uNight.value > 0.05 && d < 170) {
      this.beam(R[0].d.m, 13, 0.28 * U.uNight.value)
      for (const i of [0, 1, 2])
        this.panes(R[i].d.m, i === 0 ? -6.5 : i === 2 ? 6.5 : 0, i === 1 ? 5.4 : 6.6, 0.3 * U.uNight.value)
    }
    this.cabin?.near(t, d, l, b1, mid, b4, j1, j2)
  }
  flush(high) {
    this.hi = high > 25
    if (!this.on) return
    this.wr?.flush()
    for (const t of this.types)
      if (t) {
        for (const p of t.P) p.flush()
        t.P[3].m.castShadow = high > 25
        t.G.flush()
      }
    if (this.bus) {
      this.bus.P.forEach((p) => p.flush())
      this.bus.G.flush()
    }
    if (this.tram3) {
      this.tram3.P.flat().forEach((p) => p.flush())
      this.tram3.G.forEach((p) => p.flush())
    }
    this.dec.flush()
  }
}
