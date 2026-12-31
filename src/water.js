import * as THREE from 'three'
import { U } from './shared.js'
import { QUAL } from './quality.js'
import { PH, ArrayTarget, getJSON, getBitmap, bmpTex } from './materials.js'
import { ssrFD, ssrSoftFD, ssrPost } from './reflect.js'
import { skyFD } from './sky.js'
import { lampFD } from './lamps.js'
import { swellBands, swellStrength } from './swell.js'

// The lake mesh is too coarse to displace at these wavelengths. Add the
// analytic slope of the buoyancy field to the existing nearby reflections.
export const lakeSwell = {
  get value() {
    return swellStrength(U.uWind.value, U.uRain.value, U.uNight.value, U.uSnow.value)
  }
}
U.uSwell = lakeSwell
const bandVec = (key) => 'vec4(' + swellBands.map((band) => band[key].toFixed(9)).join(',') + ')'
const swellFD = `
uniform float uSwell;
vec2 swellSlope(vec2 p,float t,float dist){
  if(dist>=130. || uSwell<=0.) return vec2(0.);
  const vec4 kx=${bandVec('kx')},kz=${bandVec('kz')};
  vec4 slope=${bandVec('amplitude')}*cos(kx*p.x+kz*p.y-${bandVec('omega')}*t+${bandVec('phase')});
  return vec2(dot(kx,slope),dot(kz,slope))*uSwell*(1.-smoothstep(70.,130.,dist));
}
`
// Loops in texture arrays, one frame per layer. tFo: foam cover, filmed. tWv: slopes of wind waves, a sum of some hundred small waves with the
// lengths, directions and speeds of real ones, all fitting the tile and the loop. rg = ripples (5 to 46 to a tile), ba = chop (2 to 22 to a tile); they run towards -v
Object.assign(U, {
  uRain: { value: 0 },
  tWv: { value: null },
  tFo: { value: null },
  tBank: { value: null },
  uBk: { value: new THREE.Vector4(0, 0, 1, 1) }
}) // tBank: nearness of the river bank, 1 at the edge to 0 at 16 m (riverwinter.js)
export const WAT = { on: false }
// kx, ky: waves to a tile, turns: how often one passes in a loop, phase
function waves(n, lo, hi, tile, T, spread, seed) {
  let s = seed
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647,
    D = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const k = lo * (hi / lo) ** ((i + r()) / n),
      a = (r() + r() + r() - 1.5) * spread * 1.4,
      x = Math.round(k * Math.sin(a)),
      y = Math.max(1, Math.round(k * Math.cos(a))),
      q = (Math.hypot(x, y) * 6.2832) / tile,
      w = Math.sqrt(9.81 * q + 7.3e-5 * q ** 3)
    D.set([x, y, Math.max(1, Math.min(6, Math.round((w * T) / 6.2832))), r() * 6.2832], i * 4)
  }
  return D
}
export async function loadWater(renderer) {
  const J = (await getJSON(PH.base + 'reference/index.json'))?.water
  if (!J) return false
  try {
    const k = QUAL.low ? 'atlas_256' : 'atlas_512',
      s = QUAL.low ? 256 : 512,
      skip = QUAL.low ? 2 : 1,
      n = 32 / skip,
      f = await getBitmap(PH.base + 'reference/' + J.foam_mask[k]),
      tf = bmpTex(f),
      nw = QUAL.low ? 90 : 170,
      wt = new Float32Array(nw * 8)
    wt.set(waves(nw, 5, 46, 4.3, 2.6, 0.62, 77))
    wt.set(waves(nw, 2, 22, 13, 3.2, 0.5, 4242), nw * 4)
    const tw = new THREE.DataTexture(wt, nw, 2, THREE.RGBAFormat, THREE.FloatType)
    tw.needsUpdate = true
    const A = new ArrayTarget(renderer, s, s, n, { aniso: 8 }),
      F = new ArrayTarget(renderer, s, s, n, { aniso: 4, format: THREE.RedFormat }),
      mk = (g) =>
        new THREE.ShaderMaterial({
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
          uniforms: { a: { value: tw }, f: { value: tf }, i: { value: 0 } },
          vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
          fragmentShader: `uniform highp sampler2D a; uniform sampler2D f; uniform float i; varying highp vec2 v; highp vec2 wv(int r){ highp vec2 s=vec2(0.); for(int k=0;k<${nw};k++){ highp vec4 w=texelFetch(a,ivec2(k,r),0); highp float th=6.2831853*(dot(w.xy,v)+w.z*i/32.)+w.w; s+=normalize(w.xy)*(cos(th)+.15*cos(2.*th))*(r==0?pow(length(w.xy)/12.,-.3):1.); } return s*${(0.5 / Math.sqrt(nw)).toFixed(5)}+.5; } void main(){ vec2 p=(vec2(mod(i,8.),floor(i/8.))+vec2(v.x,1.-v.y))/vec2(8.,4.); gl_FragColor=${g}; }`
        }),
      mA = mk('vec4(wv(0),wv(1))'),
      mF = mk('vec4(texture2D(f,p).r)')
    for (let i = 0; i < n; i++) {
      mA.uniforms.i.value = mF.uniforms.i.value = i * skip
      A.draw(mA, i)
      F.draw(mF, i)
    }
    U.tWv.value = A.done()
    U.tFo.value = F.done()
    for (const t of [tw, tf, mA, mF]) t.dispose()
    f.close()
    WAT.on = true
    WAT.def = `#define WLOOPS ${n}.\n`
    return true
  } catch (e) {
    console.warn('water loops not available', e.message)
    return false
  }
}
const oldFM = (SNOW) =>
  SNOW +
  `
     float fo=vF.y<0.?0.:max(vF.x,0.),riv=max(0.,vF.y); vec2 p=vW.xz; float t=uTime; float dist=length(vW-cameraPosition); vec2 fl=mix(vec2(.22,.12),normalize(vec2(.35,1.)),riv)*(riv>.5?1.9+fo*3.2:.5);
     vec3 a=texture2D(tW,(p-fl*t)*.055).xyz,b=texture2D(tW,(p*vec2(1.,-1.)-fl.yx*t*.6)*.13).xyz,c=texture2D(tW,(p-fl*t*1.3)*.41).xyz,d=texture2D(tW,p*.009+t*.002).xyz; vec2 n=((a.xy-.5)*1.1+(b.xy-.5)*.7+(c.xy-.5)*.45*smoothstep(140.,10.,dist)+(d.xy-.5)*.6)*mix(.32,1.5,max(fo,riv*.13))/(1.+dist*.0022);
     if(riv<.5) n-=swellSlope(p,t,dist);
     vec3 bodyC=mix(vec3(.010,.019,.021),vec3(.030,.030,.018),riv); diffuseColor.rgb=bodyC; gN=normalize(normalize(vWN)+vec3(n.x,0.,n.y)); gR=.05+min(.16,dist*.00012);
     float fn=texture2D(tW,(p-fl*t)*.09).a*.55+texture2D(tW,(p-fl*t*1.25)*.27).b*.6; float foam=smoothstep(1.02-fo*.34,1.32-fo*.20,fn+fo*.30)*step(.02,fo); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.60,.65,.66)*(.62+.6*texture2D(tW,(p-fl*t*1.1)*.6).b),foam*.9); gR=mix(gR,.8,foam);
     float ice=smoothstep(.3,1.,uSnow)*(1.-riv); vec3 iceC=mix(vec3(.28,.40,.47),snowC,smoothstep(.22,.5,sn+.1)); diffuseColor.rgb=mix(diffuseColor.rgb,iceC,ice); gN=normalize(mix(gN,vec3((sn-.5)*.12,1.,(d.x-.5)*.12),ice)); gR=mix(gR,mix(.22,.8,smoothstep(.22,.5,sn+.1)),ice); 
     diffuseColor.a=mix(.93,1.,max(foam,ice)); gE=diffuseColor.rgb*lampL(vW,0.)*.5;`
const loopFD = `uniform highp sampler2DArray tWv,tFo; uniform sampler2D tBank; uniform vec4 uBk; uniform float uRain; float gW=0.,gRv=0.,gFar=0.,gIce=0.,gSh=0.;
vec2 h22(vec2 p);
// rings of rain drops: every cell lets one go, at its own time and place
vec2 drops(vec2 p,float c,float t){ p/=c; vec2 g=floor(p); float a=t+h2(g+.7)*7.,k=floor(a); a-=k; vec2 r=p-g-.28-.44*h22(g+k*1.7); float l=length(r),w=(l-a*.30)*34.; return r/max(l,.02)*sin(w)*exp(-w*w*.09)*(1.-a)*smoothstep(0.,.08,a); }
vec2 h22(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
// long straight cracks in lake ice: edges of irregular cells, a share k of them is open. x: metres to the nearest crack, y: its own number
vec2 crackD(vec2 p,float cell,float k){ vec2 x=p/cell,g=floor(x),f=x-g,mr=vec2(0.),mg=mr,ma=mr; float md=9.; for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 b=vec2(i,j),r=b+h22(g+b)-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=b; ma=g+b; } }
 vec2 o=vec2(9.,0.); for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 b=mg+vec2(i,j),r=b+h22(g+b)-f,q=r-mr; if(dot(q,q)<1e-5) continue; float e=h2(ma+g+b+.37); if(e>k) continue; float d=dot(.5*(mr+r),normalize(q)); if(d<o.x) o=vec2(d,e/k); } return vec2(o.x*cell,o.y); }
vec4 wvL(vec2 u,float f){ float i=floor(f); return mix(texture(tWv,vec3(u,mod(i,WLOOPS))),texture(tWv,vec3(u,mod(i+1.,WLOOPS))),f-i); }
float foG(vec2 u,float f,vec2 dx,vec2 dy){ float i=floor(f); return mix(textureGrad(tFo,vec3(u,mod(i,WLOOPS)),dx,dy).r,textureGrad(tFo,vec3(u,mod(i+1.,WLOOPS)),dx,dy).r,f-i); }
// ripples running along f (unit vector); returns slope in world x and z
vec2 rip(vec2 p,vec2 f,float tile,float sp,float t,float fps,bool rv){ vec2 v=-f,u=vec2(v.y,-v.x); vec4 s=wvL(vec2(dot(p,u),dot(p,v)+sp*t)/tile,t*fps)*2.-1.; vec2 n=rv?s.zw:s.xy; return u*n.x+v*n.y; }
// mirror images of the lamps: bright only where a ripple stands at just the right angle, so a lamp makes a narrow column of points and no haze. n: slopes, s: spread of the slopes too small to see
vec3 lampW(vec3 p,vec3 V,vec2 n,float s){ vec3 o=vec3(0.); float nv=max(-V.y,.05),q2=1./(s*s); for(int i=0;i<${QUAL.low ? 8 : 18};i++){ vec4 q=uLp[i]; if(q.w<=0.) continue; vec3 l=q.xyz-p; float d2=dot(l,l); l*=inversesqrt(d2); if(l.y<=0.) continue; vec3 H=normalize(l-V); vec2 e=H.xz/max(H.y,.05)+n; float x=dot(e,e)*q2; if(x>7.) continue; o+=uLc[i]*min(min(q.w/d2,.035)*(.02+.98*pow(1.-max(dot(l,H),0.),5.))*exp(-x)*q2*.085/nv,1.3); } return o/(1.+max(o.r,max(o.g,o.b))*.35)*uNight; }`
const loopFM = `
     float fo=vF.y<0.?0.:max(vF.x,0.),riv=max(0.,vF.y),t=uTime,dist=length(vW-cameraPosition),lf=WLOOPS/32.; vec2 p=vW.xz; vec2 F=normalize(vec2(.35,1.)),wd=normalize(vec2(.62,.45)); vec3 d=texture2D(tW,p*.009+t*.002).xyz; float pond=(1.-riv)*smoothstep(190.,150.,distance(p,vec2(1130.,170.))),gust=texture2D(tW,p*.0031-wd*t*.004).a,calm=smoothstep(.30,.62,gust);
     vec2 n; if(riv>.5){ float sp=.55,ln_=texture2D(tW,vec2(dot(p,vec2(F.y,-F.x))*.045,dot(p,F)*.0055-t*.004)).a,sl_=mix(.55,1.12,smoothstep(.33,.66,ln_)); // long lines of smooth and ruffled water along the stream. One speed everywhere: a speed that changes from place to place, times the time, winds the waves up into whirls
      float cz_=max(smoothstep(66.,96.,p.y),uNight*(1.-uWet)*.92); sl_*=mix(1.,.55,cz_); sl_*=mix(.50,1.12,calm); n=rip(p,F,13.,sp,t,10.*lf,true)*(mix(.052,.030,cz_)+1.3*fo)+rip(p,normalize(vec2(-.30,1.)),4.3,sp*.8,t,12.*lf,false)*.165*sl_+rip(p,normalize(vec2(.82,.57)),2.7,.3,t,10.*lf,false)*mix(.16,.10,smoothstep(20.,90.,dist))*sl_; }
     else { n=rip(p,wd,3.7,.2,t,12.*lf,false)*.17*mix(.35,1.,calm)+rip(p,normalize(vec2(.25,.97)),17.,.5,t,9.*lf,true)*.15*mix(.45,1.1,calm)+rip(p,normalize(vec2(.93,.36)),47.,1.4,t,6.*lf,true)*.10; } n=n*mix(.86,1.25,uWet)*mix(1.,.52,uNight*(1.-uWet)*riv*smoothstep(.25,.05,fo))*mix(1.,.55,max(uNight*(1.-uWet)*(1.-riv),smoothstep(.01,.14,uNight)*smoothstep(.72,.40,uNight)))*(1.-.80*pond)*mix(mix(.60,1.,smoothstep(5.,50.,dist)),1.,riv)+(d.xy-.5)*.02*(1.-.7*pond); /* nights are calm */ if(uRain>.02&&dist<70.) n+=(drops(p,.42,t*1.5)+drops(p+vec2(.21,.17),.31,t*1.8+3.)*.8+drops(p*.96+5.,.66,t*1.2)*.9)*uRain*.75*smoothstep(70.,12.,dist);
     if(riv<.5) n-=swellSlope(p,t,dist)*(1.-.80*pond);
     gFar=smoothstep(15.,420.,dist); diffuseColor.rgb=mix(vec3(.006,.010,.013),vec3(.0062,.0088,.0125),riv);
     vec3 gn=normalize(cross(dFdx(vW),dFdy(vW))); float steep=riv*smoothstep(.10,.35,1.-abs(gn.y));
     vec2 v=-F,u=vec2(v.y,-v.x); float sp=2.3; vec4 wp=texture2D(tW,(p-F*t*.9)*.021); vec2 q=vec2(dot(p,u),dot(p,v)+sp*t)+(wp.xy-.5)*3.5; vec2 qx=dFdx(q),qy=dFdy(q),h=vec2(dot(p,u),vW.y),hx=dFdx(h),hy=dFdy(h); float fm=0.; if(fo>.02) fm=foG(q/5.,t*12.5*lf,qx/5.,qy/5.)*.62+foG(q.yx/11.+.37,t*7.*lf,qx.yx/11.,qy.yx/11.)*.38+(wp.a-.5)*.24;
     float fz=clamp(max(smoothstep(.52,1.,fo)*.95,steep),0.,1.),foam=smoothstep(.98-fz*.74,1.12-fz*.52,fm)*smoothstep(.03,.12,fo);
     if(steep>.01){ vec2 k1=vec2(1./2.3,1./9.),k2=vec2(1./.83,1./6.); float s1=foG(h*k1+vec2(0.,t*.55),t*12.5*lf,hx*k1,hy*k1),s2=foG(h*k2+vec2(.3,t*.8),t*12.5*lf,hx*k2,hy*k2); foam=mix(foam,smoothstep(.34,.78,s1*.55+s2*.55),steep); n*=1.-steep*.7; }
     // Broken flecks drift downstream slowly at the banks. Leave weirs,
     // existing white water and the winter ice shelf to their own passes.
     vec2 bankUV=(p-uBk.xy)*uBk.zw;
     if(riv>.5 && dist<90. && uSnow<.3 && fo<.3 && all(greaterThan(bankUV,vec2(0.))) && all(lessThan(bankUV,vec2(1.)))){
       float bank=(1.-texture2D(tBank,bankUV).r)*16.;
       if(bank<1.6){
         vec2 drift=(q-vec2(0.,t*1.92))*vec2(.72,.33);
         float flecks=foG(drift,t*4.5*lf,qx*vec2(.72,.33),qy*vec2(.72,.33));
         float edge=(1.-smoothstep(.1,1.6,bank))*(1.-smoothstep(42.,90.,dist));
         foam=max(foam,.36*smoothstep(.60,.84,flecks+(wp.a-.5)*.24)*edge*(1.-smoothstep(.0,.3,uSnow)));
       }
     }
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.78,.79)*(.55+.55*fm),foam*.95); gN=normalize(normalize(vWN)+vec3(n.x,0.,n.y)); gR=mix(.05,.75,foam); gRv=riv;
     // clear shallow water along the banks: stones on the bottom and light green weed combed by the stream, seen under the mirror. Broad beds south of Hameensilta
     if(riv>.5&&uSnow<.5&&dist<150.&&fo<.3){ float bk=(1.-texture2D(tBank,(p-uBk.xy)*uBk.zw).r)*16.,cz=smoothstep(76.,100.,p.y)*smoothstep(262.,238.,p.y),n0=texture2D(tW,p*.0127+.3).a,dep=max(.4,.7+bk*mix(.55,.20,cz)+(n0-.5)*mix(1.2,5.,cz)*smoothstep(0.,5.,bk));
      if(dep<3.6&&bk<15.5){ vec3 V1=normalize(vW-cameraPosition); vec2 pb=p+V1.xz/max(.4,-V1.y)*dep*.5+n*dep*.45,gx=dFdx(p),gy=dFdy(p); float n1=texture2D(tW,pb*.043+.1).a*.62+texture2D(tW,pb*.19).a*.38,fil=texture2D(tW,vec2(dot(pb,vec2(F.y,-F.x))*1.15,dot(pb,F)*.36-t*.01)).b*.6+texture2D(tW,pb*.83).b*.4;
#ifdef PHOTO
       vec3 bt=pdg(pb*.40,L_GRAVEL,gx*.40,gy*.40).rgb;
#else
       vec3 bt=vec3(.32,.28,.2)*(.5+texture2D(tW,pb*.6).b);
#endif
       bt*=vec3(.42,.38,.22)*(.35+1.1*n1*n1*1.6); vec3 bc=bt*exp(-dep*vec3(1.0,.95,1.25)); float wm=cz*smoothstep(1.2,3.5,bk)*smoothstep(.505,.60,n1+(fil-.5)*.34)*smoothstep(3.6,1.6,dep); bc=mix(bc,mix(vec3(.022,.034,.008),vec3(.190,.230,.063),smoothstep(.25,.72,fil))*mix(1.,.28,smoothstep(.9,3.2,dep)),wm); diffuseColor.rgb+=bc*(1.-foam)*smoothstep(150.,70.,dist)*smoothstep(15.5,11.,bk)*smoothstep(3.6,2.,dep)*(1.-pow(1.-max(-V1.y,0.),5.)); gSh=wm; } }
     float ice=smoothstep(.3,1.,uSnow)*(1.-riv),rim=1.; if(uSnow*riv>.01){ // (none in front of the dam) ice shelf along the banks of the river: one plate under snow, its last two metres dark and wet
       float bk=(1.-texture2D(tBank,(p-uBk.xy)*uBk.zw).r)*16.,n1=texture2D(tW,p*.0105).a,n2=texture2D(tW,p*.052).a,dm=dot(p-vec2(-16.1,-191.1),vec2(-.4776,-.8786)),ds=dot(p-vec2(-16.1,-191.1),vec2(.8786,-.4776)),w=(6.5+5.5*smoothstep(.30,.66,n1))*(1.-.85*smoothstep(.06,.30,fo))*(1.-smoothstep(42.,30.,dm)*step(-1.,dm)*smoothstep(-9.,0.,ds)),e=w-bk-6.*smoothstep(10.5,15.5,bk)+(n2-.5)*4.6+(texture2D(tW,p*.31).b-.5)*.5; rim=smoothstep(-.1,2.1,e); ice=smoothstep(.3,1.,uSnow)*smoothstep(-.45,.55+dist*.004,e); }
#ifdef PHOTO
     if(ice>.01){ vec2 gx=dFdx(p),gy=dFdy(p); vec3 ma=macrog(p,gx,gy,.011),mb=macrog(p.yx,gx.yx,gy.yx,.031); vec4 i1=pdg(p,L_ICE,gx,gy),i2=png(p,L_ICE,gx,gy),s1,s2; lay2(p,L_SNOW,gx,gy,s1,s2); float fk=smoothstep(50.,240.,dist),w1=texture2D(tW,p*.0011+.2).a,w2=texture2D(tW,vec2(p.x*.8+p.y*.6,p.y*.8-p.x*.6)*.0043).a,w3=texture2D(tW,vec2(p.x*.5-p.y*.87,p.y*.5+p.x*.87)*.0019).b; float dr=texture2D(tW,vec2(dot(p,wd)*.0016,dot(p,vec2(-wd.y,wd.x))*.0085)).a*.6+texture2D(tW,vec2(dot(p,wd)*.013,dot(p,vec2(-wd.y,wd.x))*.071)+w3*.3).a*.4; float sc=mix(smoothstep(.27,.47,dr+(w1-.5)*.35+((ma.g*.6+mb.g*.4-.5)*.5+(i2.z-.5)*.2)*(1.-fk)),1.,.6*(1.-riv)); vec3 tint=vec3(.90,.92,.95)*(.86+.22*dr); float crk=0.;
      if(riv<.5){ vec2 pw=p+vec2(sin(p.y*.019+2.*sin(p.x*.011)),sin(p.x*.023+2.*sin(p.y*.013)))*5.+vec2(sin(p.y*.083+1.6*sin(p.x*.05)),sin(p.x*.077+1.6*sin(p.y*.061)))*2.2+vec2(sin(p.y*.31+p.x*.12),sin(p.x*.27-p.y*.15))*.7+(texture2D(tW,p*.017).xy-.5)*.9,c1=crackD(pw*mat2(.96,.28,-.28,.96)*vec2(1.,.62),330.,.85),c2=crackD(pw*mat2(.8,.6,-.6,.8)*vec2(1.,.7)+71.,120.,.42); float px=dist*.0011+dist*dist*2.2e-6; float l1=(1.-smoothstep(.0,px*.7+.16,c1.x-(.04+.42*c1.y*c1.y)))*min(1.,(1.2+3.6*c1.y)/px+.35),l2=(1.-smoothstep(0.,px+.12,c2.x-.06-.25*c2.y))*min(1.,1./px+.1); float lead=smoothstep(.62,.80,w1*.5+texture2D(tW,p*.0052).a*.5+(w3-.5)*.12)*.55; sc*=1.-lead; crk=max(l1*.92,l2*.6); }
      else sc=mix(.96,sc,.12)*rim; vec3 ic=mix(vec3(.62,.66,.70),vec3(1.),max(rim,1.-riv))*mix(i1.rgb,LM[L_ICE],fk)*vec3(.80,.80,.82)*(.7+.6*mix(mb.r,w2,fk)); diffuseColor.rgb=mix(diffuseColor.rgb,mix(mix(ic,s1.rgb*tint,sc),vec3(.075,.095,.115),crk),ice); gN=normalize(mix(gN,normalize(vec3(mix(i2.x,s2.x,sc),1.4,mix(i2.y,s2.y,sc))),ice)); gR=mix(gR,mix(max(i1.a,.22),.8,sc),ice); }
#else
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.66,.7),ice); gR=mix(gR,.7,ice);
#endif
     gIce=ice; gW=(1.-foam)*(1.-ice); diffuseColor.a=mix(.95,1.,max(foam,ice)); gE=diffuseColor.rgb*lampL(vW,0.)*.5;`

// Only the near water material gets the terrain sampler. The distant landscape
// also uses loopFM but already uses all 16 texture units on mobile.
const shoreFD = `
uniform highp usampler2D tBed;
float shoreLight=1.;
float bedHeight(ivec2 ij){ return float(texelFetch(tBed,ij,0).r)*.01; }
// Use the same NE-SW diagonal as W.height, including the last row and column.
float lakeDepth(vec2 p){
  if(vF.y<0.) return vF.x;
  vec2 uv=wuv(p);
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))) return 3.;
  ivec2 endCell=textureSize(tBed,0)-1;
  vec2 grid=uv*vec2(endCell);
  ivec2 ij=min(ivec2(grid),endCell-1);
  vec2 f=grid-vec2(ij);
  float a=1.-f.x-f.y;
  float corner=bedHeight(ij+(a>=0.?ivec2(0):ivec2(1)));
  float ne=bedHeight(ij+ivec2(1,0)),sw=bedHeight(ij+ivec2(0,1));
  return vW.y-(abs(a)*corner+min(f.x,1.-f.y)*ne+min(f.y,1.-f.x)*sw);
}
// A few centimetres of run-up in phase with the long waves that tilt the surface.
float waveHeight(vec2 p,float t){
  vec4 phase=${bandVec('kx')}*p.x+${bandVec('kz')}*p.y-${bandVec('omega')}*t+${bandVec('phase')};
  return dot(${bandVec('amplitude')},sin(phase))*uSwell;
}
`
const shoreFM = `
  vec2 shoreX=dFdx(p),shoreY=dFdy(p);
  if(riv<.5 && ice<1. && dist<125.){
    float depth=lakeDepth(p);
    if(depth<3.){
      float nearBank=(1.-smoothstep(70.,125.,dist))*(1.-ice);
      float wash=waveHeight(p,t)*(1.-smoothstep(.15,.55,depth));
#ifdef WLOOPS
      wash*=1.-pond*.85;
#endif
      float water=max(0.,depth+wash);
      float edge=smoothstep(.0,.046+dist*.0005,water);
      vec3 eyeRay=normalize(vW-cameraPosition);
      float down=max(.0,-eyeRay.y),through=.98*(1.-pow(1.-down,5.));
      float shallow=nearBank*(1.-smoothstep(1.6,3.,water))*through;
      float transmission=exp(-water*(.72+.35/max(.3,down)))*shallow;
      // Refraction shifts the gravel slightly with the waves. The terrain itself
      // remains visible through the top layer, especially at the waterline.
      vec2 bottom=p+(eyeRay.xz*.48+n*.54)*water;
      float patchiness=textureGrad(tW,bottom*.18,shoreX*.18,shoreY*.18).a;
#ifdef PHOTO
      vec3 gravel=pdg(bottom*.52,L_GRAVEL,shoreX*.52,shoreY*.52).rgb;
#else
      vec3 gravel=vec3(.25,.22,.16)*(.5+textureGrad(tW,bottom*.72,shoreX*.72,shoreY*.72).b);
#endif
      vec3 bedColour=gravel*vec3(.34,.32,.21)*(.48+patchiness);
      float cover=shallow*edge*(1.-exp(-water*5.));
      diffuseColor.rgb+=cover*(bedColour*exp(-water*vec3(1.5,1.3,1.8))+vec3(.018,.021,.011));
      float froth=0.;
      if(water<.33){
        float chop=textureGrad(tW,p*.48-t*.013,shoreX*.48,shoreY*.48).b;
        float crest=water-.105-(chop-.5)*.11;
        float reach=1.-smoothstep(.028,.12,abs(crest));
#ifdef WLOOPS
        float film=foG((p-wd*t*.06)/2.4,t*5.*lf,shoreX/2.4,shoreY/2.4);
        float breeze=mix(.43,1.,calm)*(1.-pond*.9);
#else
        float film=chop,breeze=.55;
#endif
        froth=reach*edge*smoothstep(.39,.75,film+(patchiness-.5)*.28)*nearBank*(1.-smoothstep(28.,78.,dist))
             *(.26+.53*uSwell)*breeze;
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.57,.53),froth);
      gR=mix(gR,.68,froth);
#ifdef WLOOPS
      gW*=1.-froth;
#endif
      float alpha=mix(diffuseColor.a-transmission*.86,1.,froth);
      diffuseColor.a=alpha*mix(1.,edge,nearBank);
      // The sky and banks are reflected at the surface, before absorption.
      shoreLight=.95/clamp(alpha,.06,.95);
      gE=diffuseColor.rgb*lampL(vW,0.)*.5;
    }
  }`
// mirror: traced banks first, then the pictured sky; far away the waves lean the mirror up towards higher, darker sky
const loopPost = `
#ifdef WLOOPS
#if NUM_DIR_LIGHTS > 0
if(gIce>.01){ vec3 L_=(vec4(directionalLights[0].direction,0.)*viewMatrix).xyz; float az_=dot(normalize(vW.xz-cameraPosition.xz),normalize(L_.xz+1e-5)); outgoingLight-=reflectedLight.directSpecular*gIce*(1.-exp(-(1.-az_)*1100.)*(.2+.45*smoothstep(.35,.65,texture2D(tW,vW.xz*.6).b))); } // snow and ice: a narrow path under the sun, no wide sheet
#endif
if(gW>.01){ vec3 V_=normalize(vW-cameraPosition),N_=normalize(vec3(gN.x,1.,gN.z)); float nv=max(dot(-V_,N_),.0); vec3 R_=reflect(V_,N_); R_.y=abs(R_.y)+.004+.10*gFar; R_=normalize(R_); float F_=.02+.98*pow(1.-nv,5.)*mix(1.,.62,gFar);
 vec3 sk_=uSkOn>.5?skyL(R_,1.5+2.5*gFar):reflectedLight.indirectSpecular/max(F_,.02); float az_=atan(R_.z,R_.x),hl_=mix(.035,.17,gRv)*(.75+.5*texture2D(tW,vec2(az_*.9,.37)).a); float dk_=smoothstep(.01,.14,uNight)*smoothstep(.72,.40,uNight); sk_*=mix(vec3(.20,.24,.26),vec3(1.),max(smoothstep(hl_*.25,hl_*1.5,R_.y),dk_*.94))*(1.+.9*dk_)*mix(1.,uSkE,.85);
#ifdef USE_FOG
 if(fogMist.z>1e-6) sk_=mix(sk_,hazeL(R_)*uSkE,1.-exp(-fogMist.z/(fogMist.y*(R_.y+.004)))); 
#endif
 // a glowing sky at sunset and dawn lies on the water down to the far bank
 vec3 Q_=reflect(V_,normalize(vec3(gN.x*.8,1.,gN.z*.8))); Q_.y=abs(Q_.y)+.002; sk_*=mix(vec3(.90,1.,1.16),vec3(1.),uNight); float cold_=uSnow*gRv; sk_=mix(sk_,vec3(dot(sk_,vec3(.3,.5,.2)))*vec3(.92,1.,1.1),.55*cold_)*(1.-.5*cold_); float ds_=length(vW-cameraPosition),fd_=(1.-smoothstep(250.,650.,ds_))*(1.-smoothstep(45.,130.,cameraPosition.y-vW.y)); vec4 s_=vec4(0.); if(fd_>0.&&gW>.12) s_=ssrSoft(vW,V_,normalize(Q_),mix(.018,.075,smoothstep(8.,140.,ds_))); s_.a*=fd_; s_.rgb*=1.-.4*cold_; s_.rgb*=mix(vec3(1.),vec3(1.,.74,.40),uNight*(1.-gRv)*smoothstep(.2,1.2,s_.r)); float glo_=dk_*(1.-uSnow)*pow(max(dot(normalize(R_.xz+1e-5),uHzS.xy),0.),5.); F_=mix(F_,sqrt(F_),.75*glo_); sk_=mix(sk_,(mix(vec3(dot(sk_,vec3(.3,.59,.11))),sk_,1.35)*vec3(1.32,.86,.88))*1.45,glo_); outgoingLight+=(mix(sk_,s_.rgb,s_.a)*F_-reflectedLight.indirectSpecular)*gW; if(uNight>.03){ vec2 g1_=(texture(tWv,vec3(vW.xz/2.7+uTime*vec2(.03,.10),mod(floor(uTime*11.),WLOOPS)),-1.2).xy*2.-1.)*.085; outgoingLight+=lampW(vW,V_,-(vec2(gN.x,gN.z)/max(gN.y,.2)*.8+g1_),mix(.035,.06,smoothstep(20.,260.,ds_))*mix(2.,1.,gRv))*mix(vec3(1.6,1.06,.48),vec3(1.),gRv)*gW; } outgoingLight=min(outgoingLight,vec3(2.7,2.55,2.35)); }
#else
${ssrPost}
#endif`
export const waterPatch = (SNOW, uniforms) => ({
  uniforms,
  vd: 'attribute vec2 aF; varying vec2 vF;',
  vb: 'vF=aF; transformed.y+=aF.y<0.?0.:max(aF.x,0.)*.22*sin(position.x*1.7+position.z*2.3-uTime*7.)*sin(position.z*1.1+uTime*5.);',
  get fd() {
    return (
      '\n' +
      (WAT.on ? WAT.def : '') +
      'varying vec2 vF; uniform float uSkOn,uSkE;\n' +
      swellFD +
      ssrFD +
      skyFD +
      lampFD +
      (WAT.on ? ssrSoftFD + loopFD : '') +
      (uniforms.tBed ? shoreFD : '')
    )
  },
  get fm() {
    return (WAT.on ? loopFM : oldFM(SNOW)) + (uniforms.tBed ? shoreFM : '')
  },
  post: loopPost + (uniforms.tBed ? '\noutgoingLight*=shoreLight;' : '')
})
