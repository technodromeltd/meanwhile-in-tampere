import { fetchPacked } from './packed.js'
import { fleckFD, groundPost } from './flecks.js'
import { patina } from './patina.js'
import * as THREE from 'three'
import { U, patch } from './shared.js'
import './ortho.js'
import { ssrFD, ssrWet } from './reflect.js'
import { pondVertex, pondUniforms } from './drainage.js'
import { waterPatch } from './water.js'
import { takeLamps, lampFD, lampWet } from './lamps.js'
import { PH, getJSON, groundGLSL, wallGLSL, buildGLSL, deckGLSL, buildPost } from './materials.js'
import { DISTANCE, QUAL } from './quality.js'
import { photo, Tex, pack } from './texgpu.js'
import { work, lampMap, GroundMaps } from './worldbuild.js'
import { Lane } from './gpuq.js'
import { splitLids, joinLids, tameDeck } from './lids.js'
// ?data=<folder> picks another world build (dev server only)
const DATA =
  import.meta.env.BASE_URL + ((import.meta.env.DEV && new URLSearchParams(location.search).get('data')) || 'data') + '/'
const bin = (p) =>
  fetchPacked(DATA + p).then((r) => {
    if (!r.ok) throw new Error(p + ' ' + r.status)
    return r.arrayBuffer()
  })

// ground classes in rgb and the soft shade beside buildings in alpha: one texture instead of two
const miscAO = (r) =>
  photo(
    r,
    ['misc.webp', 'ao.webp'].map((p) => DATA + p),
    1920,
    1536,
    { mix: 0x4210, an: 8, p: 0, plain: !QUAL.low, wrap: true /* outer tiles share this picture (outer/ground.js) */ }
  )
export const coreMisc = (fmt) =>
  pack({
    src: ['misc.webp', 'ao.webp'].map((p) => DATA + p),
    w: 1920,
    h: 1536,
    mix: 0x4210,
    fmt: QUAL.low ? fmt : -1,
    p: 4
  }).then((q) => q.lv)

const SNOW = `
 float sn=texture2D(tW,vW.xz*.021).a; vec3 snowC=vec3(.86,.9,.96)*(.93+.1*texture2D(tW,vW.xz*.4).b);`
export const terrainF = {
  vd: pondUniforms,
  vp: pondVertex,
  post: (QUAL.ao ? ssrWet : '') + lampWet + (QUAL.low ? '' : groundPost),
  fd:
    patina +
    (QUAL.ao ? ssrFD : '') +
    lampFD +
    (QUAL.low ? '' : fleckFD) +
    'varying float vRetention; uniform float uRain; uniform sampler2D tS; uniform vec3 uO; uniform float uEd; vec4 td(vec2 p,float l){vec4 c=texture(tD,vec3(p,l)); c.rgb*=c.rgb*1.25; return c;} vec3 tn(vec2 p,float l){return texture(tN,vec3(p,l)).xyz;}',
  fm:
    '\n#ifdef PHOTO\n' +
    groundGLSL +
    '\n#else\n' +
    SNOW +
    `
 vec2 p=vW.xz; vec3 s=texture2D(tS,(p-uO.xy)/uO.z).rgb; vec3 mi=texture2D(tMisc,wuv(p)).rgb; float ao=texture2D(tMisc,wuv(p)).a;
 float dist=length(vW-cameraPosition); float big=texture2D(tW,p*.0043).a, mid=texture2D(tW,p*.031+.4).a; float nk=1./(1.+dist*.012);
 float e=.12+dist*.0007; float R=smoothstep(.5-e,.5+e,s.r),G=smoothstep(.5-e,.5+e,s.g)*(1.-R),B=smoothstep(.5-e*1.6,.5+e*1.6,s.b+(mid-.5)*.25)*(1.-R)*(1.-G);
 vec4 as=td(p*.83,0.); vec4 as2=td(p*.11+.37,0.); vec3 asn=mix(vec3(.5,.5,1.),tn(p*.83,0.),.6);
 vec3 asph=as.rgb*(.95+as2.r*2.2)*mix(.72,1.12,big); float cr=smoothstep(.012,.0,abs(mid-.5))*.22; asph*=1.-cr; 
 vec4 sl=td(p*.32,1.); vec4 gv=td(p*1.1,3.); vec4 g1=td(p*.52,2.),g2=td(p*.093+.21,2.); vec4 ff=td(p*.4,7.);
 vec3 grass=mix(g1.rgb,g2.rgb,.42)*mix(vec3(.82,.92,.8),vec3(1.22,1.1,.95),big); grass*=vec3(.98,.86,1.05); grass=mix(grass,ff.rgb*1.6,clamp(mi.r*1.15-mid*.35,0.,.9));
 float gk=smoothstep(.3,.7,mi.b+(mid-.5)*.4); vec3 yard=mix(asph*1.5+.012,gv.rgb*vec3(1.12,1.04,.92),gk);
 vec3 side=mix(asph*1.55+.02,sl.rgb*1.02,smoothstep(.35,.65,mi.g));
 vec3 c=yard; vec3 n=mix(asn,mix(vec3(.5,.5,1.),tn(p*1.1,3.),.55),gk); float ro=.95;
 c=mix(c,grass,B); n=mix(n,tn(p*.52,2.),B); c=mix(c,side,G); n=mix(n,mix(asn,tn(p*.32,1.),mi.g),G); ro=mix(ro,.86,G); c=mix(c,asph,R); n=mix(n,asn,R); ro=mix(ro,.84,R);
 // granite kerb along carriageways
 float k=smoothstep(.17,.03,abs(s.r-.43))*smoothstep(.16,.3,s.r)*step(.08,s.g)*smoothstep(70.,20.,dist); c=mix(c,vec3(.40,.395,.385)*(.8+as.r*.7),k*.9); c*=1.-.45*smoothstep(.09,.02,abs(s.r-.57))*step(.08,s.g)*smoothstep(60.,15.,dist);
 // steep banks turn to rock
 float st=smoothstep(.80,.66,vWN.y)*(1.-R); vec4 rk=texture(tD,vec3(vec2(p.x+p.y,vW.y*1.4)*.16,5.)); c=mix(c,rk.rgb*.36,st*.85);

 { vec4 o=ortho(p); vec3 lo=vec3(R*.115+G*.20+(1.-R-G-B)*.17+B*.10); float lc=max(dot(c,vec3(.3,.59,.11)),.004); vec3 bs=mix(mix(vec3(.115),vec3(.20),G),vec3(.10),B);
   float near=smoothstep(60.,6.,dist); vec3 hi=clamp(c/max(vec3(mix(lc,dot(bs,vec3(.333)),.65)),.004),.35,2.2); float hl=dot(hi,vec3(.3,.59,.11)); c=mix(c,o.rgb*mix(1.,hl,near*uOk.z),min(o.w,1.)); }
 c*=.62+.38*ao; diffuseColor.rgb=c; 
 float wet=uWet*(1.-st)*(1.-uSnow); float pud=smoothstep(.56,.66,texture2D(tW,p*.013+.2).a+vRetention)*max(R,G*.8)*wet; diffuseColor.rgb*=1.-.42*wet*(1.-B*.6); ro=mix(ro,.42,wet*max(R,G)); ro=mix(ro,.04,pud); 
 vec3 nn=(n*2.-1.); gN=normalize(gN+vec3(nn.x,0.,nn.y)*mix(.9,.03,pud)*nk);
 float sa=uSnow*mix(1.,mix(.16,.5,sn),R)*mix(1.,mix(.55,.85,sn),G)*(1.-st*.7); float tr=smoothstep(.35,.65,sn+(as.r-.08)*1.5); sa=mix(sa,sa*(.5+tr),max(R,G)); sa=clamp(sa,0.,1.); diffuseColor.rgb=mix(diffuseColor.rgb,snowC*mix(1.,.72,R)*(.5+.5*ao),sa); ro=mix(ro,.72,sa); gN=normalize(mix(gN,normalize(vWN)+vec3(sn-.5,0.,mid-.5)*.25*nk,sa));
 gR=ro; gE=diffuseColor.rgb*lampL(vW,0.);
#endif
`
}
export const buildF = {
  vd: 'attribute vec4 aD; attribute vec4 aC; varying vec2 vU; flat varying vec4 vS; flat varying vec4 vC;',
  vb: 'vU=uv; vS=aD; vC=aC;',
  vp: 'if(aD.z>9.5&&aD.z<10.5&&aD.w>2.5&&aD.w<3.5&&aC.r<.53) gl_Position=vec4(2.,2.,2.,1.); else if(aD.z>9.5&&aD.z<10.5){ float kk=aD.w>2.5?.9965:.998; gl_Position=projectionMatrix*vec4(mvPosition.xyz*kk,1.); }',
  f0: true,
  post: '\n#ifdef PHOTO\n' + buildPost + '\n#endif\n',
  fd:
    `float gG=0.; vec3 gT=vec3(1.,0.,0.),gQ=vec3(0.); varying vec2 vU; flat varying vec4 vS; flat varying vec4 vC; vec4 td(vec2 p,float l){return texture(tD,vec3(p,l));} vec3 tn(vec2 p,float l){return texture(tN,vec3(p,l)).xyz*2.-1.;}
  float bx(vec2 p,vec2 h,vec2 w){ vec2 d=smoothstep(h+w,h-w,abs(p)); return d.x*d.y; }
#ifdef PHOTO
` +
    wallGLSL +
    '\n#endif\n',
  fm:
    '\n#ifdef PHOTO\n' +
    buildGLSL +
    deckGLSL +
    '\n#else\n' +
    SNOW +
    `
 float st=floor(vS.z+.5),sd=vS.w; vec3 col=vC.rgb*vC.rgb*(.35+.65*vC.rgb); { float l_=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l_),col,.70)*1.08; } vec3 N=gN; float dist=length(vW-cameraPosition); float nk=1./(1.+dist*.02); float dirt=texture2D(tW,vec2(dot(vW.xz,vec2(.021,.019)),vW.y*.012)).a;
 if(st<7.5){
  float fl=floor(vC.a*255.+.5); float shop=step(127.5,fl); float nf=fl-shop*128.; vec2 sz=vec2(vS.x/40.,vS.y/25.); vec2 m=vU*sz; vec3 T=normalize(cross(vec3(0.,1.,0.),N)+1e-5);
  vec3 V=cameraPosition-vW; vec3 vt=vec3(dot(V,T),V.y,max(dot(V,N),.02*dist)); vec2 pr=vt.xy/vt.z;
  vec2 fw=fwidth(vU); float far=smoothstep(.22,.75,max(fw.x,fw.y)); vec2 aw=fwidth(m)*.75+.001;
  vec2 ce=floor(vU); vec2 f=(fract(vU)-.5)*sz; float r=h2(ce+sd*3.1+dot(N,vec3(3.,0.,7.))),r2=h1(r*91.7+ce.x);
  vec2 hs=vec2(0.); float dp=.16,lay=6.,ts=.5,oy=0.; vec3 fr=vec3(.82,.81,.78); float mull=1.;
  if(st<.5){ hs=vec2(.56,.98); dp=.2; } else if(st<1.5){ hs=vec2(.72,1.28); lay=4.; ts=.96; dp=.28; fr=vec3(.5,.52,.5); mull=2.; if(sz.y<4.)hs=vec2(.6,.88); }
  else if(st<2.5){ hs=mix(vec2(1.15,.68),vec2(.72,.7),step(.5,h1(sd))); if(h1(sd+4.)>.6){ lay=4.; ts=.96; } fr=mix(vec3(.75),vec3(.2,.19,.18),step(.5,h1(sd+1.))); }
  else if(st<3.5){ hs=sz*.5-vec2(.045,.05); dp=.05; fr=col*.7; mull=0.; if(h1(sd+2.)>.55) hs.y=sz.y*.5-.45; }
  else if(st<4.5){ hs=vec2(.48,.62); dp=.07; fr=vec3(.85); } else if(st>5.5&&st<6.5){ lay=5.; ts=.36; if(sz.y>8.){ hs=vec2(.62,2.7); dp=.5; fr=vec3(.2); mull=2.; } }
  hs=min(hs,sz*.5-.05); if(ce.y>=nf||vU.y<0.||sz.x<.5) hs=vec2(0.); if(st>4.5&&st<5.5||st>6.5) hs=vec2(0.);
  bool g0=ce.y<.5&&vU.y>=0.; bool isShop=shop>.5&&g0; if(isShop){ hs=vec2(sz.x*.5-.16,sz.y*.5-.42); oy=-.22; dp=.1; fr=vec3(.09,.09,.1); mull=0.; }
  bool door=!isShop&&g0&&st<4.5&&st!=3.&&h1(ce.x*7.3+sd)>.86; if(door){ hs=vec2(.62,1.12); oy=-sz.y*.5+1.12; dp=.25; }
  vec2 q=f-vec2(0.,oy);
  // wall surface
  vec4 tx=td(m*ts,lay); vec3 wall=col*tx.rgb*1.12; vec3 wn=tn(m*ts,lay); float wr=.9;
  if(st>1.5&&st<2.5&&lay>5.){ vec2 jj=abs(fract(vec2(vU.x*.5,vU.y))-.5); float jn=1.-smoothstep(.0,.012,.5-jj.y)*smoothstep(.0,.006,.5-jj.x); wall*=1.-.28*jn*(1.-far); }
  if(st>3.5&&st<4.5){ float b=fract(m.y*6.6); wall*=.80+.2*smoothstep(0.,.12,b); wn.y+=(b-.5)*.7; }
  if(st>4.5&&st<5.5){ wall=col*(.9+.2*(tx.r-.86)*2.); }
  if(st>6.5){ float b=fract(m.x*1.6); wall=col*(.86+.14*smoothstep(0.,.08,b))*(.94+.12*tx.r); }
  if(st<.5){ float bd=smoothstep(.07,.03,abs(fract(vU.y)-.03)*sz.y-.02)*step(.5,vU.y)*step(ce.y,1.5); wall=mix(wall,col*1.18,bd*.8); vec2 a=abs(q)-hs; float su=max(a.x,a.y); wall=mix(wall,min(col*1.3+.05,vec3(.86)),(1.-smoothstep(.13,.15,su))*step(.01,hs.x)*(1.-far)); if(g0&&h1(sd+9.)>.4){ float ru=smoothstep(.0,.03,abs(fract(m.y*2.)-.5)-.45); wall*=1.-.3*ru; } }
  if(vU.y<0.||(st<2.5&&m.y<.55)){ vec4 pl=td(m*.3,5.); wall=vec3(.33,.325,.315)*pl.rgb*1.15; wn=tn(m*.3,5.); }
  wall*=mix(.72,1.06,smoothstep(.25,.7,dirt)); wall*=.62+.38*smoothstep(-.2,2.2,m.y);
  float wa=0.; vec3 gc=vec3(0.),em=vec3(0.); float gl=0.;
  if(hs.x>.01){
   float arch=0.; if(st>.5&&st<1.5&&!isShop&&!door){ arch=q.x*q.x*.42; } if(st>5.5&&!door) arch=abs(q.x)*abs(q.x)*2.2;
   vec2 qh=q; qh.y+=arch*step(0.,q.y); wa=bx(qh,hs,aw);
   vec2 g=q-pr*dp; vec2 gh=g; gh.y+=((st>.5&&st<1.5)?g.x*g.x*.42:0.)*step(0.,g.y); float ins=bx(gh,hs,aw);
   vec3 rev=wall*(q.y>hs.y-.02?.45:.7)*(g.y<-hs.y?1.15:.75);
   // window frame and glazing bars
   vec2 a=hs-abs(g); float fm=1.-smoothstep(.055,.055+aw.x,min(a.x,a.y)); if(mull>.5&&!door) fm=max(fm,1.-smoothstep(.028,.028+aw.x,abs(g.x))); if(mull>.5&&st<4.5&&st!=2.) fm=max(fm,1.-smoothstep(.024,.024+aw.y,abs(g.y-hs.y*.38))); if(mull>1.5){ fm=max(fm,1.-smoothstep(.02,.02+aw.y,abs(fract(g.y/.55)-.5)*.55)); fm=max(fm,1.-smoothstep(.02,.02+aw.x,abs(abs(g.x)-hs.x*.5))); } if(isShop) fm=max(fm,1.-smoothstep(.03,.03+aw.x,abs(abs(g.x)-hs.x*.33)));
   // interior mapping: a real room behind each pane
   vec3 rd=normalize(vec3(-pr,-1.)); vec3 ro_=vec3(g+vec2(0.,oy),0.); vec3 bs=vec3(sz*.5,isShop?7.:4.2); vec3 t1=(sign(rd)*vec3(bs.xy,bs.z)-ro_)/rd; float tz=(-bs.z)/rd.z; float tt=min(min(t1.x,t1.y),tz); vec3 hp=ro_+rd*tt; vec3 rc=mix(vec3(.62,.56,.48),vec3(.5,.54,.56),r2)*.62; if(tt==t1.y) rc=rd.y<0.?vec3(.26,.18,.12):vec3(.72); else if(tt==tz){ float pic=bx(hp.xy-vec2((r-.5)*2.,.2),vec2(.5,.35),vec2(.02)); rc=mix(rc,vec3(r,r2,.4)*.5,pic); float fu=step(hp.y,-bs.y+.9+r2*.8)*step(abs(hp.x-(r2-.5)*2.),1.); rc=mix(rc,vec3(.16,.12,.1)*(1.+r),fu); }
   float dep=clamp(-hp.z/bs.z,0.,1.); rc*=1.-.5*dep; float cu=step(.45,r)*step(hs.x*(.55+r2*.3),abs(g.x))*(isShop?0.:1.); float bl=step(.8,r2)*step(hs.y*(.8-r*1.3),g.y)*(isShop?0.:1.); vec3 cuC=mix(vec3(.75,.72,.66),vec3(.5,.42,.38),h1(r+3.))*(.8+.2*sin(g.x*60.)); rc=mix(rc,cuC,max(cu,bl)*.9);
   float occ=isShop?.85:(st==3.?.42:.40); float lit=step(1.-occ,h1(r*37.+floor(uTime*.004+r*9.)))*uNight; vec3 lc=mix(vec3(1.,.66,.34),vec3(.92,.95,1.),step(st==3.||isShop?.35:.86,r2)); 
   gc=mix(rc*.13+vec3(.006,.009,.011),vec3(.02),door?1.:0.); em=rc*lc*lit*(isShop?.62:.7)*(.45+.75*h1(r*53.)); if(st==3.) gc=gc*.5+vec3(.008,.013,.016); if(door){ gc=mix(vec3(.13,.07,.04),vec3(.08,.1,.09),r2); em=vec3(0.); fm=max(fm,0.); }
   vec3 inC=mix(gc,fr*.8,fm); em*=1.-fm; gl=(1.-fm)*ins*wa*(door?0.:1.); vec3 wc=mix(rev,inC,ins); em*=ins*wa; wall=mix(wall,wc,wa);
   if(st<2.5&&!isShop&&!door){ float sil=bx(q-vec2(0.,-hs.y-.05),vec2(hs.x+.08,.045),aw); wall=mix(wall,vec3(.42,.42,.41),sil*(1.-far)); }
   float cov=4.*hs.x*hs.y/(sz.x*sz.y); vec3 av=mix(col*1.*(.7+.3*tx.r),vec3(.022,.028,.033),cov); vec3 ae=vec3(1.,.7,.4)*uNight*cov*occ*.2; wall=mix(wall,av,far); em=mix(em,ae,far); gl=mix(gl,cov*.8,far);
  }
  if(isShop&&vU.y>0.&&f.y>hs.y+oy+.04&&f.y<hs.y+oy+.5){ wall=mix(vec3(.05,.055,.06),vec3(h1(sd+5.),h1(sd+6.),h1(sd+7.))*.16,.6); }
  diffuseColor.rgb=wall; gR=mix(wr,.05,gl); gM=mix(0.,st==3.?.55:.22,gl); if(gl>.01) diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb+vec3(.11,.14,.16)*(st==3.?.8:.25),gl*gM);
  N=normalize(N+(T*wn.x+vec3(0.,1.,0.)*wn.y)*.75*nk*(1.-wa)); if(gl>.3){ N=normalize(N+(T*(h2(ce+sd)-.5)+vec3(0.,1.,0.)*(h2(ce+sd+5.)-.5))*.018); }
  gE=em; if(N.y>.55) diffuseColor.rgb=mix(diffuseColor.rgb,snowC,uSnow*smoothstep(.55,.8,N.y));
  gE+=diffuseColor.rgb*(1.-gl)*lampL(vW+N*2.,m.y);
 } else if(st<8.5){ vec3 lf=td(vW.xz*.7+vW.y*.7,2.).rgb; lf*=lf*2.4; diffuseColor.rgb=lf*.8*(.55+.9*h2(floor(vW.xz*14.)+floor(vW.y*14.))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.07,.055),uSnow*.7); N=normalize(N+(vec3(h2(floor(vW.xz*18.+vW.y*18.)),.5,h2(floor(vW.zx*18.+vW.y*9.)))-.5)*1.1); if(N.y>.5)diffuseColor.rgb=mix(diffuseColor.rgb,snowC,uSnow*.8); gE=diffuseColor.rgb*lampL(vW,0.);
 } else if(st<9.5){ float x=vU.x/.13; float w=fwidth(x); float bar=step(abs(fract(x)-.5),.09); float rail=step(.93,vU.y)+step(vU.y,.12)*step(.07,vU.y); float post=step(fract(vU.x/2.),.03); float a=max(max(bar,rail),post); if(w>.5) a=max(rail,step(.8,h2(floor(gl_FragCoord.xy)))); if(a<.5) discard; diffuseColor.rgb=col; gR=.5; gM=.4;
 } else if(st<10.5){ gR=.85;
  if(sd<.5){ vec4 a=td(vW.xz*.83,0.); diffuseColor.rgb=a.rgb*a.rgb*(1.3+.9*dirt); gN=normalize(gN+.5*vec3(tn(vW.xz*.83,0.).xy,0.).xzy*nk); N=gN; diffuseColor.rgb=mix(diffuseColor.rgb,snowC*.8,uSnow*mix(.15,.5,sn)); diffuseColor.rgb*=1.-.4*uWet; gR=mix(.86,.35,uWet*(1.-uSnow)); }
  else if(sd<1.5){ vec4 g=td(vW.xz*.8,3.); diffuseColor.rgb=g.rgb*g.rgb*vec3(.95,.86,.77); float sl=step(fract(vU.x/.61),.42)*step(abs(vU.y-.5),.40)*step(vU.x,1e5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.29,.275)*(.8+.4*g.r),sl*step(.001,fwidth(vU.y))); N=normalize(N+vec3(tn(vW.xz*.8,3.).xy,0.).xzy*nk*(1.-sl)); diffuseColor.rgb=mix(diffuseColor.rgb,snowC,uSnow*.75); }
  else if(sd<3.5){ diffuseColor.rgb=vec3(.30,.29,.28); gM=.85; gR=.32; }
  else if(sd<4.5){ float wear=smoothstep(.25,.6,td(vW.xz*.9,0.).r+texture2D(tW,vW.xz*.06).a*.5); diffuseColor.rgb=mix(vec3(.17),col*.78,wear*.86); gR=.7; diffuseColor.rgb=mix(diffuseColor.rgb,snowC*.72,uSnow*mix(.35,.8,sn)); }
  else if(sd>5.5) diffuseColor.rgb=mix(vec3(.050,.075,.030),vec3(.58),clamp(1.5/(fwidth(vU.y)+.5),0.,1.));
  else { float q_=vU.y,aw_=max(fwidth(q_),1e-4),ln_=step(4000.,vU.x)*step(-.4,q_)*step(q_,8.4)*clamp((.028-abs(q_-floor(q_+.5)))/aw_+.5,0.,min(1.,.056/aw_)); diffuseColor.rgb=mix(vec3(.150,.054,.047)*(.8+.5*td(vW.xz,0.).r),vec3(.56),ln_*.88); diffuseColor.rgb=mix(diffuseColor.rgb,snowC,uSnow); }
  gE=diffuseColor.rgb*lampL(vW,0.);
 } else { vec2 sl=N.xz; float fl=length(sl); vec2 dr=fl>.02?sl/fl:vec2(1.,0.); float a=dot(vW.xz,vec2(-dr.y,dr.x)),b=dot(vW.xz,dr)/max(N.y,.3); vec3 c=col; gR=.8;
  if(st<20.5){ float s=abs(fract(a/.55)-.5); float w=fwidth(a/.55); float seam=smoothstep(.46,.485,s)*(1.-smoothstep(.2,.5,w)); c*=(.86+.25*dirt)*(1.+seam*.5); gR=.48; gM=.35; N=normalize(N+vec3(-dr.y,0.,dr.x)*sign(fract(a/.55)-.5)*seam*.35); }
  else if(st<21.5){ vec4 g=td(vW.xz*.35,0.); c*=(.72+g.r*.95)*(.75+.5*texture2D(tW,vW.xz*.017).a); gR=.95; }
  else { float w=max(fwidth(a),fwidth(b)); float k=1.-smoothstep(.1,.35,w); float ro=fract(b/.36),wv=sin(a*22.); c*=(1.-.45*k*smoothstep(.82,1.,ro))*(.85+.3*h2(floor(vec2(a/.285,b/.36)))*k)*(.8+.4*dirt); N=normalize(N+vec3(-dr.y,0.,dr.x)*wv*.35*k); }
  if(uOk.x>.5&&N.y>.25&&abs(vC.a*255.-253.)>.5){ vec4 o4=ortho(vW.xz); vec3 o=mix(c,o4.rgb,min(o4.w,1.)); float lc=max(dot(c,vec3(.3,.59,.11)),.004), l0=max(dot(col,vec3(.3,.59,.11)),.01); c=o*mix(1.,clamp(lc/l0,.5,1.6),.6*smoothstep(90.,10.,dist)); }
  diffuseColor.rgb=mix(c,snowC,uSnow*smoothstep(.35,.62,N.y)*(st<20.5?.93:1.)); gR=mix(mix(gR,.4,uWet*.6),.75,uSnow); gM*=1.-uSnow; }
 gN=N;
#endif
`
}
// Both sides of the centre boundary use the same terrain distances. Three.js
// selects the level again on each render pass. During a locked shot only
// that selection uses the fixed point, never the projection or frustum.
const terrainLevels = [0, 520, 1100]
const terrainEye = DISTANCE.cinematic ? new THREE.PerspectiveCamera() : null
export class TerrainLOD extends THREE.LOD {
  addTerrain(mesh, level) {
    this.addLevel(mesh, terrainLevels[level] * DISTANCE.terrain, QUAL.low ? 0 : 0.06)
  }
  update(camera) {
    if (!terrainEye || !DISTANCE.focus) return super.update(camera)
    terrainEye.matrixWorld.setPosition(DISTANCE.focus)
    super.update(terrainEye)
  }
}

export async function loadWorld(scene, progress, renderer, spawn) {
  const mr = await fetchPacked(DATA + 'meta.json')
  if (!mr.ok) throw new Error('meta.json ' + mr.status)
  const meta = await mr.json()
  progress(0.12)
  const wires = !PH.off,
    props = getJSON(PH.base + 'trees/props.json'),
    gm = new GroundMaps(
      renderer,
      Array.from({ length: 20 }, (_, i) => {
        const n = `${i % 5}_${(i / 5) | 0}.webp`
        return QUAL.low ? [DATA + 'l' + n, DATA + 's' + n] : [DATA + 's' + n]
      }),
      {
        x0: meta.x0,
        z0: meta.z0,
        px: QUAL.low ? 768 : 1536,
        far: QUAL.low ? 420 : DISTANCE.cinematic ? 1200 : 900,
        an: QUAL.low ? 8 : 16
      }
    )
  // without paving and soft shade the city stands all the same; they are asked for again later
  const misc = () =>
    miscAO(renderer)
      .then((q) => {
        U.tMisc.value = U.tAO.value = q
      })
      .catch((e) => {
        console.warn('paving and shade are missing for now:', e.message)
        setTimeout(misc, 20000)
      })
  const wait = [misc(), gm.load(spawn)],
    [tb, wb, fb, wv, wi, trees] = await Promise.all([
      bin('terrain.bin'),
      bin('world.bin'),
      bin('far.bin'),
      bin('water_v.bin'),
      bin('water_i.bin'),
      bin('trees.bin')
    ])
  progress(0.5)
  const { x0, z0, nx, nz, cell } = meta,
    T = new Uint16Array(tb),
    H = new Float32Array(T.length)
  for (let i = 0; i < H.length; i++) H[i] = T[i] / 100
  U.uW.value.set(x0, z0, (nx - 1) * cell, (nz - 1) * cell)
  const W = { meta, H, wait, trees: new Float32Array(trees), maps: gm },
    gw = work('ground', [H, nx, nz, cell, meta.cx, meta.cz]),
    sw = work('split', [wb, meta.chunks, H, nx, nz, cell, x0, z0], [wb])
  sw.catch(() => {})
  const lamp = async (w) =>
      lampMap(
        meta,
        w,
        [
          ...(await sw).flatMap((c) => c?.shops || []),
          ...((await getJSON(DATA + 'walls.json'))?.signs || []).map(([x, , z, nx, nz, w]) => [
            x - (nz * w) / 2,
            z + (nx * w) / 2,
            x + (nz * w) / 2,
            z - (nx * w) / 2,
            nx,
            nz
          ])
        ],
        await props
      ),
    lm = lamp(wires)
  lm.catch(() => {})
  W.height = (x, z) => {
    let fx = (x - x0) / cell,
      fz = (z - z0) / cell
    if (W.out && (fx < 0 || fz < 0 || fx > nx - 1 || fz > nz - 1)) {
      const h = W.out.height(x, z)
      if (h === h) return h
    }
    fx = Math.min(Math.max(fx, 0), nx - 1.001)
    fz = Math.min(Math.max(fz, 0), nz - 1.001)
    const i = fx | 0,
      j = fz | 0,
      a = fx - i,
      b = fz - j,
      k = j * nx + i,
      h00 = H[k],
      h10 = H[k + 1],
      h01 = H[k + nx],
      h11 = H[k + nx + 1]
    return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b)
  }
  // --- terrain, 3 levels of detail with skirts
  const ground = (e) =>
      gm.u.map((tS, i) =>
        patch(
          new THREE.MeshStandardMaterial({ roughness: 0.95 }),
          {
            ...terrainF,
            uniforms: {
              tS,
              uEd: { value: e },
              uO: { value: new THREE.Vector3(x0 + (i % 5) * 768, z0 + ((i / 5) | 0) * 768, 768) }
            }
          },
          'terrain'
        )
      ),
    mats = ground(0)
  ground(1).forEach((m, i) => (mats[i].userData.edge = m)) // edge: the strip behind the kerb stones, never carriageway
  W.lods = []
  scene.matrixAutoUpdate = false // the scene, the ground and the houses never move: a scene that renews its matrix makes all 2000 objects do so in every picture
  const { index, out } = await gw,
    ix = index.map((I) => new THREE.BufferAttribute(I, 1))
  for (let cz = 0, k = 0; cz < meta.cz; cz++)
    for (let cx = 0; cx < meta.cx; cx++) {
      const lod = new TerrainLOD()
      for (let l = 0; l < terrainLevels.length; l++) {
        const [P, N, lo, hi] = out[k++],
          g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(P, 3))
        g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true))
        g.setIndex(ix[l])
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (lo + hi) / 2, 0), Math.hypot(181.1, (hi - lo) / 2))
        const m = new THREE.Mesh(g, mats[((cz / 3) | 0) * 5 + ((cx / 3) | 0)])
        m.receiveShadow = true
        lod.addTerrain(m, l)
      }
      lod.position.set(x0 + cx * 256 + 128, 0, z0 + cz * 256 + 128)
      lod.traverse((o) => {
        o.updateMatrix()
        o.matrixAutoUpdate = false
      })
      scene.add(lod)
    }
  progress(0.62)
  // --- surrounding countryside (lake beds lie deep, or they would flicker through the far water)
  {
    const [n, s] = meta.far,
      F = new Uint16Array(fb),
      P = [],
      C = [],
      I = [],
      inb = (x, z) => x > x0 + 20 && x < x0 + 3820 && z > z0 + 20 && z < z0 + 3052
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = i * s - 12000,
          z = j * s - 12000,
          k = (j * n + i) * 2,
          w = F[k + 1],
          open = w && [1, -1, n, -n, n + 1, n - 1, 1 - n, -1 - n].every((o) => F[k + o * 2 + 1] !== 0)
        let h = F[k] / 100 - (open ? 70 : w ? 3 : 2)
        if (inb(x, z)) h -= 26
        P.push(x, h, z)
        C.push(w ? 1 : 0, 0, 0)
      }
    for (let j = 0; j < n - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i
        I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    g.setAttribute('aw', new THREE.Float32BufferAttribute(C, 3))
    g.setIndex(I)
    g.computeVertexNormals()
    const m = new THREE.Mesh(
      g,
      patch(
        new THREE.MeshStandardMaterial({ roughness: 1 }),
        {
          vd: 'attribute vec3 aw; varying float vA;',
          vb: 'vA=aw.x;',
          fd: 'varying float vA;',
          fm: `float a=texture2D(tW,vW.xz*.004).a,b=texture2D(tW,vW.xz*.0006).a,c=texture2D(tW,vW.xz*.03).b; vec3 f=mix(vec3(.018,.036,.014),vec3(.045,.072,.022),a*c*1.8); float op=smoothstep(.60,.70,b); f=mix(f,mix(vec3(.075,.085,.036),vec3(.11,.105,.08),smoothstep(.5,.7,c)),op*.6); f=mix(f,mix(vec3(.10,.12,.12),vec3(.75,.8,.86),.35+op*.5),uSnow*.75); float w=smoothstep(.4,.6,vA); diffuseColor.rgb=mix(f,mix(vec3(.012,.022,.028),vec3(.8,.85,.92),uSnow),w); gR=mix(1.,mix(.12,.8,uSnow),w); gN=normalize(gN+vec3(a-.5,0.,c-.5)*.8*(1.-w)); gE=vec3(1.,.7,.4)*uNight*step(.86,c)*op*(1.-w)*.12;`
        },
        'far'
      )
    )
    m.receiveShadow = false
    scene.add(m)
    W.oldFar = [m]
  }
  // --- buildings, bridges, rails, paint (one mesh per 256 m chunk, taken apart in world.worker.js)
  const bm = patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), buildF, 'build')
  W.buildMat = bm
  bm.shadowSide = THREE.DoubleSide
  W.chunks = []
  for (const c of await sw) {
    if (!c) continue
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(c.P, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(c.T, 2))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(c.N), 4, true))
    g.setAttribute('aD', new THREE.BufferAttribute(new Uint8Array(c.D), 4))
    g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(c.C), 4, true))
    g.setIndex(new THREE.BufferAttribute(c.I, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...c.c), c.r)
    splitLids(g, mats, W, scene)
    const m = new THREE.Mesh(g, bm)
    m.castShadow = m.receiveShadow = true
    m.matrixAutoUpdate = false
    scene.add(m)
    W.chunks.push(m)
  }
  joinLids(mats, W, scene)
  // --- water
  {
    const V = new Float32Array(wv),
      I = new Uint32Array(wi),
      g = new THREE.BufferGeometry(),
      b = new THREE.InterleavedBuffer(V, 5)
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0))
    g.setAttribute('aF', new THREE.InterleavedBufferAttribute(b, 2, 3))
    g.setAttribute(
      'normal',
      new THREE.BufferAttribute(
        new Float32Array((V.length / 5) * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3
      )
    )
    g.setIndex(new THREE.BufferAttribute(I, 1))
    for (let a = 0; a < V.length; a += 5)
      if (V[a] > -900 && V[a] < -815 && V[a + 2] > -905 && V[a + 2] < -845 && Math.abs(V[a + 1] - 98.42) < 0.03) {
        V[a] = Math.max(V[a], -865)
        V[a + 2] = Math.max(-884, Math.min(-860, V[a + 2]))
        V[a + 1] = 97.9
      } // the basin under the coaster Tornado stays between its banks
    const lvl = new Float32Array(nx * nz).fill(-99),
      rv = new Uint8Array(nx * nz)
    for (let q = 0; q < I.length; q += 6) {
      const a = I[q] * 5,
        d = I[q + 5] * 5
      const i0 = Math.max(0, Math.floor((V[a] - x0) / cell)),
        i1 = Math.min(nx - 1, Math.ceil((V[d] - x0) / cell)),
        j0 = Math.max(0, Math.floor((V[a + 2] - z0) / cell)),
        j1 = Math.min(nz - 1, Math.ceil((V[d + 2] - z0) / cell))
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const k = j * nx + i
          lvl[k] = Math.max(lvl[k], V[a + 1])
          if (V[a + 4] > 0.5) rv[k] = 1
        }
    }
    W.river = (x, z) => {
      const i = Math.round((x - x0) / cell),
        j = Math.round((z - z0) / cell)
      return i >= 0 && j >= 0 && i < nx && j < nz ? rv[j * nx + i] === 1 : W.out ? W.out.river(x, z) : false
    }
    W.water = (x, z) => {
      const i = Math.round((x - x0) / cell),
        j = Math.round((z - z0) / cell)
      return i < 0 || j < 0 || i >= nx || j >= nz ? (W.out ? W.out.water(x, z) : -99) : lvl[j * nx + i]
    }
    // Keep the centimetre grid for the water material. Its 8 and 32 m sheets
    // are too coarse for vertex depths to follow a 4 m terrain triangle.
    const bed = new THREE.DataTexture(T, nx, nz, THREE.RedIntegerFormat, THREE.UnsignedShortType)
    bed.needsUpdate = true
    const mat = patch(
      new THREE.MeshStandardMaterial({ roughness: 0.06, metalness: 0, transparent: true }),
      waterPatch(SNOW, { tBed: { value: bed } }),
      'water'
    )
    mat.userData.once = true // cheap.js: not a second time over the shaded corners
    const m = new THREE.Mesh(g, mat)
    m.receiveShadow = true
    m.renderOrder = 2
    scene.add(m)
    W.waterMat = mat
    W.waterMesh = m
    // lakes continue to the horizon
    for (const [y, zc] of [
      [meta.levels?.['Näsijärvi'] ?? 95.2, z0 - 5985],
      [meta.levels?.['Pyhäjärvi'] ?? 77.2, z0 + 3072 + 5985]
    ]) {
      const pg = new THREE.PlaneGeometry(24000, 12000, 1, 1).rotateX(-Math.PI / 2),
        n = pg.attributes.position.count
      pg.setAttribute('aF', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
      const q = new THREE.Mesh(pg, mat)
      q.position.set(0, y - 0.05, zc)
      if (y > 90) {
        scene.add(q)
        W.oldFar.push(q)
      }
    }
    // and west, east and south of the map, where the wide height model has open water
    {
      const [n, s] = meta.far,
        F = new Uint16Array(fb),
        P = [],
        I = [],
        X1 = x0 + 3840,
        Z1 = z0 + 3072,
        add = (a, b, c, d, y) => {
          if (b <= a || d <= c) return
          const k = P.length / 3
          P.push(a, y, c, a, y, d, b, y, c, b, y, d)
          I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
        }
      for (let j = 0; j < n - 1; j++) {
        const z = j * s - 12000
        if (z + s <= z0) continue
        let a = 0,
          h = 0
        const c = Math.max(z, z0 + 15),
          run = (b) => {
            if (!h) return
            if (z + s > Z1) {
              add(a, b, Math.max(c, Z1), z + s, h)
            }
            if (z < Z1) {
              add(a, Math.min(b, x0), c, Math.min(z + s, Z1), h)
              add(Math.max(a, X1), b, c, Math.min(z + s, Z1), h)
            }
            h = 0
          }
        for (let i = 0; i < n - 1; i++) {
          const x = i * s - 12000
          let v = 0
          for (const o of [0, 1, n, n + 1]) {
            const q = (j * n + i + o) * 2
            if (F[q + 1]) v = Math.max(v, F[q] / 100)
          }
          if (v)
            v =
              (Math.abs(v - 95) < 2
                ? (meta.levels?.['Näsijärvi'] ?? 95.2)
                : Math.abs(v - 76) < 3
                  ? (meta.levels?.['Pyhäjärvi'] ?? 77.2)
                  : v) - 0.05
          if (v !== h) {
            run(x)
            a = x
            h = v
          }
        }
        run(12000)
      }
      const g2 = new THREE.BufferGeometry(),
        k = P.length / 3
      g2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      g2.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(
          P.map((_, i) => (i % 3 === 1 ? 1 : 0)),
          3
        )
      )
      g2.setAttribute('aF', new THREE.Float32BufferAttribute(new Float32Array(k * 2), 2))
      g2.setIndex(I)
      const q = new THREE.Mesh(g2, mat)
      scene.add(q)
      W.oldFar.push(q)
    }
  }
  progress(0.8)
  // --- street lamp irradiance baked to a world map
  await PH.ready
  wait.push(
    (async () => {
      const t = new Tex(renderer, 1920, 3072, 0, { plain: true, lv: 1, wrapS: true }),
        r = await (PH.on === wires ? lm : lamp(PH.on))
      takeLamps(W, r)
      W.lampD = r.d
      await t.put(0, [r.d], new Lane(0))
      U.tLamp.value = t.tex
    })()
  ) // made in world.worker.js: upper half streets and tram beds, lower half lamp light
  // --- collision + bridge deck lookup
  let log = null
  const G = new Map(),
    key = (i, j) => i * 4096 + j,
    ins = (g, k, v) => {
      const a = g.get(k)
      a ? a.push(v) : g.set(k, [v])
      log && log.push(g, k, v)
    },
    DG = new Map(),
    PG = new Map(),
    cs = 16
  W.addWall = (p) => {
    const n = (p.length - 1) / 2
    let a0 = 1e9,
      a1 = -1e9,
      b0 = 1e9,
      b1 = -1e9
    for (let i = 0; i < n; i++) {
      const x = p[1 + i * 2],
        z = p[2 + i * 2],
        k = (i + 1) % n,
        X = p[1 + k * 2],
        Z = p[2 + k * 2]
      a0 = Math.min(a0, x)
      a1 = Math.max(a1, x)
      b0 = Math.min(b0, z)
      b1 = Math.max(b1, z)
      const s = [x, z, X, Z, p[0]]
      for (let u = Math.floor((Math.min(x, X) - 2) / cs); u <= Math.floor((Math.max(x, X) + 2) / cs); u++)
        for (let v = Math.floor((Math.min(z, Z) - 2) / cs); v <= Math.floor((Math.max(z, Z) + 2) / cs); v++)
          ins(G, key(u + 512, v + 512), s)
    }
    for (let u = Math.floor(a0 / cs); u <= Math.floor(a1 / cs); u++)
      for (let v = Math.floor(b0 / cs); v <= Math.floor(b1 / cs); v++) ins(PG, key(u + 512, v + 512), p)
  }
  meta.coll.forEach(W.addWall)
  // bushes of the steep banks (tools/ground_patch.py) go among the trees of photo/trees/trees.bin, in the order of the 128 m squares: records of 10 bytes behind a head of 8
  const bb = bin('bushes.bin').catch(() => null)
  W.bushes = async (buf) => {
    const e = await bb
    if (!e || e.byteLength % 10 || !e.byteLength) return buf
    const a = new DataView(buf),
      b = new DataView(e),
      n = a.getUint32(4, true),
      m = e.byteLength / 10,
      o = new Uint8Array(buf.byteLength + e.byteLength),
      A = new Uint8Array(buf),
      B = new Uint8Array(e),
      k = (v, p) => (v.getUint16(p + 2, true) >> 11) * 64 + (v.getUint16(p, true) >> 11)
    let i = 0,
      j = 0,
      q = 8
    o.set(A.subarray(0, 8))
    while (i < n || j < m) {
      if (j < m && (i >= n || k(b, j * 10) < k(a, 8 + i * 10))) o.set(B.subarray(j * 10, ++j * 10), q)
      else {
        o.set(A.subarray(8 + i * 10, 18 + i * 10), q)
        i++
      }
      q += 10
    }
    new DataView(o.buffer).setUint32(4, n + m, true)
    return o.buffer.slice(0, q)
  }
  W.addDeck = (p) => {
    let a0 = 1e9,
      a1 = -1e9,
      b0 = 1e9,
      b1 = -1e9
    for (let i = 3; i < p.length; i += 2) {
      a0 = Math.min(a0, p[i])
      a1 = Math.max(a1, p[i])
      b0 = Math.min(b0, p[i + 1])
      b1 = Math.max(b1, p[i + 1])
    }
    for (let u = Math.floor(a0 / cs); u <= Math.floor(a1 / cs); u++)
      for (let v = Math.floor(b0 / cs); v <= Math.floor(b1 / cs); v++) ins(DG, key(u + 512, v + 512), p)
  }
  meta.decks.forEach((p) => W.addDeck(tameDeck(p)))
  // walls and decks of an outer tile; the answer takes them out again
  W.patchIn = (walls, decks) => {
    const l = (log = [])
    walls.forEach((p) => W.addWall(p))
    decks.forEach((p) => W.addDeck(p))
    log = null
    return () => {
      for (let i = 0; i < l.length; i += 3) {
        const a = l[i].get(l[i + 1]),
          n = a ? a.indexOf(l[i + 2]) : -1
        if (n >= 0) a.splice(n, 1)
        if (a && !a.length) l[i].delete(l[i + 1])
      }
      l.length = 0
    }
  }
  const pip = (p, o, x, z) => {
    let c = false
    for (let i = o, j = p.length - 2; i < p.length; j = i, i += 2)
      if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c
    return c
  }
  const at = (g, x, z) => g.get(key(Math.floor(x / cs) + 512, Math.floor(z / cs) + 512)) || []
  W.ground = (x, z, y = 1e9) => {
    let h = W.height(x, z)
    for (const p of at(DG, x, z))
      if (pip(p, 3, x, z)) {
        const d = p[0] * x + p[1] * z + p[2]
        if (d > h && d <= y + 1.7) h = d
      }
    return h
  }
  W.house = (x, z, y = -1e9) => {
    for (const p of at(PG, x, z)) if (p[0] > y && pip(p, 1, x, z)) return p
    return null
  }
  W.inside = (x, z, y) => {
    const p = W.house(x, z, y)
    return p && W.door?.(x, z) ? null : p
  } // passages through a building are outside
  W.segs = (x, z) => at(G, x, z)
  W.decks = (x, z) => at(DG, x, z)
  W.collide = (p, r, y) => {
    let hit = false
    for (let it = 0; it < 3; it++)
      for (const s of at(G, p.x, p.z)) {
        if (s[4] < y + 0.4) continue
        const dx = s[2] - s[0],
          dz = s[3] - s[1],
          l = dx * dx + dz * dz || 1,
          t = Math.max(0, Math.min(1, ((p.x - s[0]) * dx + (p.z - s[1]) * dz) / l)),
          qx = p.x - s[0] - dx * t,
          qz = p.z - s[1] - dz * t,
          d = Math.hypot(qx, qz)
        if (d < r && d > 1e-5 && !W.door?.(s[0] + dx * t, s[1] + dz * t)) {
          p.x += (qx / d) * (r - d)
          p.z += (qz / d) * (r - d)
          hit = true
        }
      }
    return hit
  }
  progress(0.88)
  return W
}
