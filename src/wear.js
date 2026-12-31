import * as THREE from 'three'
import { U, patch } from './shared.js'
import { QUAL } from './quality.js'
import { Pool, getJSON, lin } from './crowdgpu.js'
import { HEADT } from './peoplelook.js'
// Winter clothes and things to carry. One mesh per sex holds every piece; a bit per piece says what a person wears, the rest is
// folded away. The meshes are made for the rest pose (tools/people/wear.mjs) and move with the same bones as the avatars.
const DIR = import.meta.env.BASE_URL + 'photo/people/',
  v = (a) => `vec3(${a.map((q) => (+q).toFixed(4)).join()})`
export const HEM = [0.86, 0.76, 0.64, 0.5],
  EXW = [
    ['iA', 4],
    ['iB', 4],
    ['iU', 3],
    ['iL', 3],
    ['iW', 4],
    ['iT', 4]
  ]
const TAU = Math.PI * 2
export let DIM = null
const GRIP = { f: [0.561, 0.982, 0.063], m: [0.6305, 0.9645, 0.108] } // middle of the closed left hand in the rest pose
// capR: height above the edge of a cap, e from the eyes. The others: where the arm, the collar and the edge of the hat are, in the rest pose; both sexes, chosen by fem
export const places = () => {
  const { f, m } = DIM,
    s = (g) => `fem?${v(g(f))}:${v(g(m))}`,
    n = (g) => `(fem?${g(f).toFixed(4)}:${g(m).toFixed(4)})`
  return `
 float capR(vec3 e){ return e.y-.026-(e.z+.1)*.27; }
 float pArm(vec3 p,bool fem){ vec3 s=${s((d) => d.arm.slice(0, 3))}; return dot(vec3(abs(p.x),p.yz)-s,${s((d) => d.dir).replace(/^/, '(') + ')'}); }
 bool isArm(vec3 p,bool fem){ vec3 s=${s((d) => d.arm.slice(0, 3))}; return abs(p.x)>s.x-.005+max(0.,s.y-.1-p.y)*.3; }
 float pRim(vec3 p,bool fem){ vec3 h=${s((d) => d.hat)}; return p.y-(h.y-.004+(p.z-h.z)*.26); }
 float pCol(vec3 p,bool fem){ vec3 k=${s((d) => d.neck)}; return p.y-(k.y+.07-(p.z-k.z)*.36); }
 vec3 pElb(bool fem){ return fem?vec3(.359,1.210,-.063):vec3(.416,1.230,-.019); } vec3 pHnd(bool fem){ return ${s((d) => d.hand)}; }
 float armX(bool fem){ return ${n((d) => d.arm[0])}; } float armY(bool fem){ return ${n((d) => d.arm[1])}; } float armL(bool fem){ return ${n((d) => d.arm[3])}; } vec3 pHat(bool fem){ return ${s((d) => d.hat)}; } vec3 pNeck(bool fem){ return ${s((d) => d.neck)}; }
 `
}
const vert =
  () => `attribute float aP; attribute vec4 iW,iT; attribute vec3 iU,iL; vec3 wN; varying vec3 vP; flat varying float vId; flat varying vec3 vC,vD; flat varying vec4 vWr; varying float vH; flat varying float vIn;
 ${places()}${HEADT} uniform vec3 uCap[34],uCapS[34];
 float dogS(float q){ q=fract(q*7.31); return q<.3?.56+q*.3:.86+.2*q; }
 vec3 wear(out mat4 M,bool fem){ wN=normal; int id=int(aP+.5),mk=int(iW.x+.5); M=mat4(1.); if(((mk>>id)&1)==0) return vec3(0.); M=crowdM(); vec3 p=position,k=pNeck(fem); bool onH=id>=3&&id<=5||id==16||id==22; if(onH){ vec3 h=pHat(fem); if(id==3) p=h+(p-h)*vec3(.98,.95,.98); if(id==16){ int a_=int(iB.y+.5); vec3 m_=fem?${v(DIM.f.eye || [0, 0, 0])}:${v(DIM.m.eye || [0, 0, 0])},c_=uCap[a_],s_=uCapS[a_]; float C_=cos(c_.z),S_=sin(c_.z); p-=m_; p=vec3(p.x*s_.x,(p.y-.026)*s_.y+.026,(p.z+.1)*s_.z); if(((mk>>23)&1)==1){ float r_=length(vec2(p.x/(.0995*s_.x),p.z/(.1185*s_.z))); if(r_>1.) p.xz/=r_; p.y=(p.y-.026)*1.12+.033-.022*smoothstep(.02,-.11,p.z); p.xz*=vec2(1.13,1.15); } p=vec3(p.x*C_+p.z*S_+c_.x,p.y+m_.y+uEye[a_].y,-p.x*S_+p.z*C_+c_.y); } else p+=eyeO(iB.y); } if(((mk>>17)&1)==1&&id>=3&&id<=5||(id==16||id==22)&&((mk>>17)&1)==1) p=k+(p-k)*vec3(1.24,1.2,1.24); if(onH) turnH(p,wN,k,iT.xy);
  if((mk&1)==1){ if(id==10) p.z-=.012; else if(id==11||id==13) p+=normal*.002; else if(id==12) p.x+=.03; } else if(id>=10&&id<14){ vec3 c=vec3(0.,p.y,fem?-.02:0.); p=c+(p-c)*vec3(id==12?.93:1.,1.,1.)-(id==11||id==13?normal*(id==13?.018:.026):vec3(0.)); if(id==10) p.z+=.026; else if(id==12) p=vec3(.212,.915,0.)+(p-vec3(.235,.95,0.))*vec3(.5,1.25,1.); else{ float y0=k.y-.2; if(p.y>y0) p.y=y0+(p.y-y0)*(id==11?.6:.8); if(p.z>0.) p.z*=.88; } }
  if(id==12&&iW.z>.05){ float kz=(one(3,int(iA.x+.5))*vec4(.1,.5,0.,1.)).z,lo_=smoothstep(1.02,.80,p.y)*iW.z; p.z+=lo_*(.16*kz); p.x+=lo_*(.012+.05*max(0.,kz)); } else if(id==10&&iW.z>.05){ float kz=(one(3,int(iA.x+.5))*vec4(.1,.5,0.,1.)).z; p.y+=.012*abs(kz)*iW.z; p.x+=.02*kz*iW.z*smoothstep(k.y-.05,k.y-.5,p.y); }
  if(id==19) return position; if(id==20||id==21){ float bs=dogS(iW.w); vec3 o=vec3(-.42,0.,.8); if(id==21){ float t=smoothstep(.15,.8,p.z); return mix(p,o+(p-o)*bs,t); } vec3 q=p-vec3(o.x,0.,.62); float lg=smoothstep(.43,.33,q.y)*smoothstep(.02,.045,abs(q.x));
   if(lg>0.){ bool fr=q.z>-.02; float ph=uTime*7.2/sqrt(bs)+(fr?0.:.5)+((q.x>0.)==fr?3.1416:0.),u=(.43-q.y)/.43,a=sin(ph)*.34*iW.z,li=max(0.,cos(ph))*iW.z; q.z+=lg*(sin(a)*.43*u-(fr?-.03:.035)*li*smoothstep(.3,.0,q.y)); q.y+=lg*(li*.045*smoothstep(.3,.05,q.y)+(1.-cos(a))*.3*u); }
   // The item mesh has no coat hem, so that component carries the dog's greeting.
   float happy=clamp(iW.y-2.,0.,1.);
   if(happy>0.){
     float hop=max(0.,sin(uTime*9.));
     q.y+=happy*(hop*hop*.135+.075*smoothstep(.04,.44,q.z));
     q.x+=happy*(.13*sin(uTime*17.)*(1.-smoothstep(-.52,-.30,q.z))+.045*sin(uTime*5.)*smoothstep(.2,.48,q.z));
   }
   if(q.z<-.3&&q.y>.45) q.x+=sin(uTime*(iW.w<.5?9.:3.))*.16*(-.3-q.z); if(q.z>.2) q.y+=sin(uTime*7.2/sqrt(bs)*2.)*.006*iW.z*smoothstep(.2,.4,q.z);
   if(bs<.75) q.y=q.y<.33?q.y*.8:q.y-.066; return o+(q+vec3(0.,0.,-.18))*bs; } if(id==9){ vec3 h=(M*vec4(${`fem?${v(DIM.f.gripR)}:${v(DIM.m.gripR)}`},1.)).xyz; return h+position; }
  if(id==14){ vec3 h=(M*vec4(${`fem?${v(DIM.f.grip)}:${v(DIM.m.grip)}`},1.)).xyz; vec3 q=position*vec3(1.,1.,iW.w<.3?1.:.92); float mv=iW.z,an=clamp((h.z-.05)*-.55,-.3,.3)*mv+.03*sin(uTime*2.1+iW.w*40.),tw=.16*sin(uTime*1.7+iW.w*60.)*(.35+.65*mv)+.5*(h.z-.05)*mv,ro=clamp((abs(h.x)-.24)*.5,-.1,.1); float c=cos(tw),s=sin(tw); vec3 u=q; q.xz=vec2(c*u.x+s*u.z,-s*u.x+c*u.z); c=cos(an); s=sin(an); u=q; q.yz=vec2(c*u.y-s*u.z,s*u.y+c*u.z); q.x+=ro*q.y; wN=vec3(cos(tw)*wN.x+sin(tw)*wN.z,wN.y,-sin(tw)*wN.x+cos(tw)*wN.z); return h+q; } return (M*vec4(p,1.)).xyz; }`
const fem = 'bool fem=((int(iW.x+.5)>>18)&1)==1; '
const surface = (T, bones) => ({
  uniforms: T,
  vd: bones(4, true) + vert(),
  vn:
    fem +
    'mat4 cM; vec3 wP=wear(cM,fem); int iq=int(aP+.5); if(iq!=14&&iq!=9&&(iq<19||iq==22)) objectNormal=mat3(cM)*wN; else if(iq==14) objectNormal=wN;',
  vb: 'transformed=wP; vP=position; vId=aP; vC=iU; vD=iL; vWr=iW; vH=transformed.y; vIn=iB.w;',
  fd: `varying vec3 vP; flat varying float vId;  flat varying vec3 vC,vD; flat varying vec4 vWr; varying float vH; flat varying float vIn; uniform vec3 uInA,uInN,uInP,uInX; float gA; vec3 gE0; ${places()} vec3 eyG(bool fem){ return fem?${v(DIM.f.eye)}:${v(DIM.m.eye)}; }
 vec3 bumpN(vec3 N,float h){ vec3 a=dFdx(vW),b=dFdy(vW),r=cross(b,N),s=cross(N,a); float d=dot(a,r),u=length(a)*.8,v=length(b)*.8; return normalize(abs(d)*N-sign(d)*(clamp(dFdx(h),-u,u)*r+clamp(dFdy(h),-v,v)*s)); }`,
  fm: `int id=int(vId+.5),mk=int(vWr.x+.5); bool fem=((mk>>18)&1)==1; vec3 P=vP,N=gN,col=vC; float H=0.,ro=.85,ao=1.,hem=vWr.y,st=vWr.z,sd=vWr.w,al=pArm(P,fem); bool arm=isArm(P,fem); gE0=vec3(0.);
 // Match the rider's first-person mask. Keep sleeves and shoes, hide the pack and headwear.
 if(vIn<-.5&&(id>2||(id==0&&(!arm||al<.14))||(id==1&&P.y>.885))) discard;
 vec2 q=arm?vec2(al,atan(P.z,P.y-1.2)*.1):vec2(P.y,P.x+P.z*.6); float w1=texture2D(tW,q*vec2(1.7,.9)+sd*7.).a, w2=texture2D(tW,q*vec2(3.1,5.3)+sd*3.).a;
 if(id==0){ float L=armL(fem); float ed=abs(abs(P.x)-(armX(fem)-.005+max(0.,armY(fem)-.1-P.y)*.3)),ef=smoothstep(0.,.022,ed); if(arm?al>L+.004:(P.y<hem||pCol(P,fem)>0.)) discard;
  if(st<.5){ float k=abs(sin(q.x*3.14159/(arm?.075:.088))); H=.013*pow(k,.55)+.006*w2; ao=mix(.55,1.,smoothstep(0.,.35,k)); ro=.52; } else if(st<1.5){ H=.02*w1+.007*w2; ro=.78; } else { H=.012*w1; ro=.95; col*=.86+.3*texture2D(tW,q*11.).a; }
  if(!arm){ float f=step(0.,P.z),x=abs(P.x-.006); ao*=mix(1.,smoothstep(.002,.007,x),f*.8); if(st>.5) ao*=mix(1.,.45+.55*smoothstep(.0,.004,abs(P.x-.045)),f); float px=abs(abs(P.x)-.115-(P.y-.95)*-.25); if(P.y>.9&&P.y<1.03) ao*=mix(1.,.4+.6*smoothstep(.001,.005,px),f); H-=st>.5&&st<1.5?.006*(1.-smoothstep(0.,.02,abs(P.y-1.06))):0.; ao*=smoothstep(-.012,.02,P.y-hem)*.4+.6; }
  else { H*=smoothstep(L-.035,L-.05,al); if(al>L-.035) col*=.6; } H*=ef; ao*=.6+.4*ef; }
 else if(id==1){ col=sd<.7?vec3(.012):vD*.8; H=.004*w2; } else if(id==2){ col=sd<.45?vec3(.014,.013,.013):sd<.7?vec3(.075,.036,.017):sd<.85?vec3(.23,.13,.06):vec3(.04); ro=.6; H=.006*w2; if(P.y<.024) col=vec3(.03); }
 else if(id==3){ float r=pRim(P,fem); if(r<0.) discard; vec3 h=pHat(fem); float a=atan(P.z-h.z,P.x),c=smoothstep(.052,.046,r); col=vD; float rb=sin(a*46.)*clamp(1.4-fwidth(P.y)*220.,0.,1.); H=.0035*rb*smoothstep(.15,.09,r)+.007*c; ao=.72+.28*smoothstep(-1.,.2,rb); ao*=mix(1.,.6,smoothstep(.006,0.,abs(r-.053))); if(c>.5&&sd>.8) col=mix(vD,vec3(.7),.7); }
 else if(id==4){ col=mix(vD,vec3(.75),.35); H=.02*texture2D(tW,P.xy*9.+P.z*7.).a; }
 else if(id==5){ vec3 h=pHat(fem); vec2 e=(P.xy-vec2(0.,h.y-.012))/vec2(.074,.112); if(P.z>h.z+.01&&dot(e,e)<1.||pCol(P,fem)<-.06) discard; if(dot(e,e)<1.55&&P.z>h.z+.02&&sd>.5){ col=mix(vec3(.2,.15,.1),vec3(.42,.36,.28),w2); H=.03*texture2D(tW,P.xy*12.).a; } else H=.012*w1+.006*w2; }
 else if(id==6){ H=.012*w1+.008*w2; if(sd>.75) col=mix(vec3(.2,.15,.1),vec3(.42,.36,.28),w2); }
 else if(id<9){ col=sd<.4?vD:sd<.6?vec3(.22,.2,.17):sd<.8?vec3(.02):vec3(.3,.05,.05); float s=id==7?atan(P.z,P.x)*.1:P.y; if(sd>.4&&sd<.6) col*=mix(1.,.35,step(.5,fract(s*18.))*.8); H=.0025*sin((id==7?P.y:P.x)*700.)*clamp(1.4-fwidth(P.y)*400.,0.,1.)+.006*w2; ro=.95; if(id==8&&P.y<pNeck(fem).y-.24&&fract(P.x*90.)<.35) discard; }
 else if(id==10){ float y=P.y-pNeck(fem).y+.27; H=.006*w2+.004*w1; float z=min(abs(y-.03),abs(y-.115)); ao=mix(.35,1.,smoothstep(.002,.006,z)); if(y<-.13) col*=.55; ro=.75; } else if(id==11){ col=mix(vC*.4,vec3(.015),.5); ro=.9; }
 else if(id==12||id==13){ col=vD; ro=.5; if(id==12){ ao=mix(.6,1.,smoothstep(.001,.004,abs(P.y-1.005))); float fl_=.905+.018*cos(P.z*22.),dy=P.y-fl_,sx=abs(P.z); ao*=mix(.45,1.,smoothstep(-.012,.0,dy)+step(dy,-.012)*smoothstep(-.012,-.03,dy))*mix(1.,.7,smoothstep(.0016,.0004,abs(dy-.007))*step(.35,fract(P.z*140.)))*mix(.7,1.,smoothstep(.0,.012,.128-sx)); H=.006*w1+.0025*w2+.004*smoothstep(-.002,.003,dy); if(sx<.011&&abs(dy)<.02){ col=sd<.6?vec3(.32,.26,.14):vec3(.25); ro=.35; } else if(sd>.45){ ro=.9; col*=.82+.3*texture2D(tW,vec2(P.z,P.y)*14.).a; } } }
 else if(id==14){ float bd=smoothstep(.0,.006,min(abs(P.y+.115),abs(P.y+.455))),kr=step(.3,sd)*step(sd,.62); col=sd<.3?vec3(.55,.55,.53):kr>.5?vec3(.33,.225,.135):sd<.72?vec3(.5,.36,.05):sd<.86?vec3(.03,.07,.16):vec3(.025); float w3=texture2D(tW,P.zy*vec2(2.6,.8)+sd*5.).a,w4=texture2D(tW,vec2(P.z*5.+P.y*3.,P.y*4.-P.z*2.)+sd).a; H=mix(.016,.008,kr)*w3+mix(.008,.003,kr)*w4; ao=mix(.88,1.,smoothstep(.2,.6,w3*.6+w4*.4))*mix(.7,1.,bd); ro=mix(.42,.85,kr);
  if(kr<.5&&P.y<-.115){ float y=P.y+.27,x=P.z; vec3 ink=sd<.15?vec3(.4,.03,.04):sd<.3?vec3(.03,.12,.3):vec3(.55,.54,.5); float d=sd<.15||sd>.86?abs(y+.005)-.038:sd<.3?length(vec2(x,y))-.05:min(abs(y-.012)-.012,abs(y+.025)-.004); if(sd>.62&&sd<.72) d=length(vec2(x,y-.01))-.045; if(abs(x)<.2) col=mix(col,ink,smoothstep(.002,-.002,d)*.85); } }
 else if(id==9){ vec2 c=P.xz-vec2(.05,-.06); float r=length(c),a=atan(c.y,c.x)*8./6.2832; col=r<.02&&P.y<.84?vec3(.3):sd<.5?vec3(.012):sd<.6?mix(vec3(.55),vec3(.02),step(.5,fract(a*.5))):vD; ao=mix(.72,1.,smoothstep(0.,.06,abs(fract(a+.5)-.5)*r*2.)); ro=.5; if(!gl_FrontFacing) ao*=1.6; }
 else if(id==19){ float wh=step(P.y,.25); col=wh>.5?vec3(.02):P.y<.5||abs(P.x)>.185?vec3(.09):P.y>.95&&P.z<.35?vec3(.05,.03,.02):sd<.5?vec3(.02,.022,.027):sd<.7?vec3(.14,.14,.15):vC; H=.006*w2; ao=mix(.45,1.,smoothstep(.0,.008,abs(P.y-.7)));  }
 else if(id==20){ vec3 q=P-vec3(-.42,0.,.62); float br=fract(sd*7.31),k=fract(sd*3.7),x=abs(q.x),fz=clamp(1.5-length(fwidth(q))*160.,0.,1.); vec2 fu=q.y<.36&&x>.03?vec2(q.z*3.+q.x*3.,q.y*.9):vec2(q.y*3.2+q.x*2.,q.z*.8); float f1=texture2D(tW,fu*3.1+sd).a,f2=texture2D(tW,fu*9.7).a,f3=texture2D(tW,q.zy*1.4+sd*5.).a;
  float sad=smoothstep(.0,.05,q.y-(.43+.05*(f3-.5)-.12*smoothstep(.3,.45,q.z)))*smoothstep(.52,.44,q.z),tan_=1.-sad; vec3 a=k<.24?vec3(.013,.012,.012):k<.46?vec3(.3,.185,.09):k<.62?vec3(.06,.03,.016):k<.82?vec3(.016,.014,.013):vec3(.5,.45,.38),b2=k<.24?a*1.2:k<.46?vec3(.42,.3,.17):k<.62?a*1.4:k<.82?vec3(.23,.115,.045):vec3(.16,.07,.03);
  col=mix(b2,a,k<.62?smoothstep(.3,.5,q.y+.06*f3):k<.82?sad:smoothstep(.46,.54,f3+.12*smoothstep(.55,.65,q.y))); if(k<.82&&k>.46&&fract(sd*13.)<.5) col=mix(col,vec3(.5,.47,.42),max(smoothstep(.07,.05,q.y+.02*f2),smoothstep(.03,.0,length(vec2(q.x*.9,q.y-.41))-.05+.02*f1)*step(.24,q.z)));
  col*=mix(1.,.45+.65*f1+.45*f2,.55+.45*fz)*(.8+.4*f3); H=(.009*f1+.003*f2)*fz; ro=.9; ao=mix(.55,1.,smoothstep(-.8,.35,N.y))*mix(.75,1.,smoothstep(.0,.05,q.y));
  float e=length(vec3(x,q.y,q.z)-vec3(.034,.7025,.446)); if(q.z>.36){ col*=mix(.45,1.,smoothstep(.0125,.021,e)); if(e<.0135){ col=vec3(.012,.006,.003); ro=.05; H=0.; ao=1.; gE0=vec3(.5,.55,.6)*smoothstep(.965,.985,dot(N,normalize(normalize(cameraPosition-vW)+vec3(.25,.75,.1)))); } float no=length((vec3(x,q.y,q.z)-vec3(0.,.691,.556))/vec3(.0165,.0125,.0125)); if(no<1.){ col=vec3(.014); ro=.35; H=.001*f2; } else col*=mix(1.,.3,smoothstep(.0045,.001,abs(q.y-.6665+.004*smoothstep(.5,.44,q.z)))*step(.462,q.z)*step(.008,x)); }
  float ea=smoothstep(.0045,.0,abs(length((q.yz-vec2(.683,.382))/vec2(.05,.031))-1.)*.03)*step(.05,x)*step(.6,q.y); col*=1.-.45*ea; if(q.y<.03&&q.y<.02+x*.0&&abs(fract((x-.069)/.011)-.5)>.42&&(q.z>.2||(q.z<-.22&&q.z>-.3))) col*=.4;
  float ck=abs(dot(q.yz-vec2(.585,.30),vec2(.76,.65))); if(ck<.0105&&q.y>.45&&q.z>.2&&q.z<.42){ col=sd<.5?vec3(.35,.02,.025):sd<.75?vec3(.02,.05,.2):vec3(.05,.03,.02); H=0.; ro=.6; } else { float nv=abs(dot(N,normalize(cameraPosition-vW))); if(e>.02&&nv<.30*f1*fz+.10*f2*fz) discard; } } else if(id==21) col=vec3(.03);
 else if(id==15){ col=vec3(.008); ro=.15; } else if(id==22){ vec3 g=eyG(fem); bool dk=((mk>>2)&1)==1,fr=abs(P.x)<.0604; vec2 e=vec2(abs(P.x)-.0335,P.y-g.y+.002); float r=pow(pow(abs(e.x)/.0252,2.7)+pow(abs(e.y)/(sd<.5?.0185:.0215),2.7),.37); float pw=fwidth(r)*1.25; bool ln=fr&&r<1.-max(dk?.1:.07,pw); if(fr&&r>1.&&!(abs(P.x)<.012&&abs(e.y-.008)<max(.0022,fwidth(P.y)*.7))) discard; col=sd<.35?vec3(.012):sd<.5?vec3(.05,.022,.01):vec3(.02); ro=.3; if(ln){ if(!dk) discard; float gy=e.y/.02; col=mix(vec3(.03,.022,.016),vec3(.007,.007,.008),smoothstep(-1.1,.5,gy)); ro=.08; vec3 vd=normalize(vW-cameraPosition),rf=reflect(vd,N); float fr2=.05+.6*pow(1.-abs(dot(vd,N)),4.); gE0=mix(vec3(.10,.095,.09),vec3(.34,.46,.62),smoothstep(-.05,.45,rf.y+.12*w1))*fr2*1.6; } } else if(((mk>>23)&1)==1){ vec3 e=P-eyG(fem); float b=capR(e),k=fract(sd*9.7),s=abs(fract(e.x/.036+.5)-.5)*.036,l=fract((e.z+.1)/.092+.35),v=smoothstep(.0085,.0065,s)*smoothstep(.03,.045,b)*smoothstep(.0,.06,l)*smoothstep(.72,.62,l); col=k<.34?vec3(.60,.60,.58):k<.68?vec3(.018):k<.8?vec3(.30,.02,.025):k<.9?vec3(.03,.10,.28):vec3(.42,.52,.05); if(b<.012) col=vec3(.02); ro=.32; ao=mix(1.,.25,v); col=mix(col,vec3(.012),v); H=-.004*v; } else { vec3 e=P-eyG(fem); float a=atan(e.x,e.z+.1),r=length(vec2(e.x,(e.z+.1)*.84)),b=capR(e),sm=abs(fract(a/1.0472+.5)-.5)*1.0472*r; bool br=r>.1035; col=vD*(.9+.2*w2); if(sd>.72&&br) col=mix(vD,vec3(.02,.022,.028),.85); H=.0016*w2; if(!br){ ao=mix(.55,1.,smoothstep(.0008,.003,sm))*mix(.6,1.,smoothstep(.001,.004,abs(b-.018))); H-=.0014*exp(-sm*sm/1.6e-5); if(sd<.45&&length(vec2(e.x,b-.056)/vec2(.026,.017))<1.&&e.z>-.06) col=mix(col,dot(vD,vec3(.33))>.2?vec3(.03,.04,.07):vec3(.5),.8); } else ao=.7+.3*smoothstep(.0,.006,abs(fract((r-.1035)/.0125)-.5)*.0125); }
 if(!gl_FrontFacing) ao*=.35; N=bumpN(N,H); gA=ao; col*=mix(.6,1.,ao); gR=ro; gM=0.; float sn=(1.-vIn)*uSnow*.25*smoothstep(.78,.99,vWN.y+(w2-.5)*.5); col=mix(col,vec3(.86,.9,.96),sn); col*=1.-.25*(1.-vIn)*uWet*smoothstep(.2,.8,vWN.y);
 diffuseColor.rgb=col; diffuseColor.a=1.; gN=N; gE=col*lampL(vW+vWN*.6,max(vH,1.)); gE+=gE0*(1.-.85*uNight); if(id==15) gE+=vec3(.1,.13,.18)*step(.5,-vWN.y)*(.2+uNight);`,
  post: 'outgoingLight-=totalSpecular*(1.-gA)*.7; if(vIn>.5){ float s=dot(gN,uInX); outgoingLight=reflectedLight.directDiffuse+diffuseColor.rgb*(uInA*(.66+.34*gN.y)+uInN*(.25+max(-s,0.))+uInP*(.25+max(s,0.))); }'
})
const TOPW = [
    0x101113, 0x14161a, 0x17181b, 0x1a2230, 0x1b2436, 0x26292d, 0x2b2f2a, 0x33363a, 0x4a4d50, 0x3b2f27, 0x2c3a30,
    0x4b1a22, 0x1c8a92, 0xd2561c, 0xa3222b, 0xb98a3a, 0xc2ad8c, 0xe3ded2, 0x2f5f8f, 0xa9788a, 0x4f6b4a
  ].map(lin),
  DARK = 11,
  HAT = [0x141518, 0x3a3d42, 0x7b7e82, 0x6e2a30, 0xa07c3c, 0xd2cec4, 0x1f2a40, 0x33504f, 0x9a7078, 0x5a2630].map(lin),
  BAG = [
    0x141518, 0x17181b, 0x1e2736, 0x2b2d30, 0x4b4a3a, 0x55585c, 0x2c4048, 0x6e4c30, 0x3a2a22, 0xa39579, 0x5e2c30
  ].map(lin)
const SUNH = [0xd9d6cc, 0x1e2024, 0x263044, 0xb0a283, 0x585c4a, 0x85888b, 0x6b332f].map(lin) // caps against the sun
// a carrier bag, measured from the hand: two thin sides, folded ends, two loops of the same stuff
function carrier(p, n, t) {
  const quad = (fn, nu, nv) => {
    const g = new THREE.PlaneGeometry(1, 1, nu, nv),
      P = g.attributes.position
    for (let i = 0; i < P.count; i++) P.setXYZ(i, ...fn(P.getX(i) + 0.5, P.getY(i) + 0.5))
    g.computeVertexNormals()
    const b = p.length / 3,
      N = g.attributes.normal
    for (let i = 0; i < P.count; i++) {
      p.push(P.getX(i), P.getY(i), P.getZ(i))
      n.push(N.getX(i), N.getY(i), N.getZ(i))
    }
    for (const i of g.index.array) t.push(b + i)
  }
  const T = -0.115,
    B = -0.455,
    W = (v) => 0.118 + 0.026 * (1 - v) ** 0.6,
    D = (v) => 0.006 + 0.044 * Math.min(1, (1 - v) * 2.1) ** 0.8,
    wob = (u, v, s) => 0.0035 * Math.sin(u * 17 + s * 3 + v * 7) * Math.sin(v * 11 + u * 5 + s),
    y = (v) => B + (T - B) * v
  for (const s of [1, -1]) {
    quad(
      (u, v) => {
        const z = (0.5 - u) * 2 * s
        return [s * (D(v) * (0.72 + 0.28 * (1 - z * z)) + wob(u, v, s)), y(v) + 0.004 * Math.sin(u * 9 + s), z * W(v)]
      },
      8,
      9
    )
    for (const e of [1, -1])
      quad(
        (u, v) => {
          const k = e * s > 0 ? u : 1 - u
          return [
            s * (1 - k) * D(v) * 0.72 + s * wob(e * s > 0 ? 0 : 1, v, s) * (1 - k),
            y(v),
            e * (W(v) - k * 0.03 * Math.min(1, v * 1.6) + k * 0.004)
          ]
        },
        1,
        7
      )
  }
  quad((u, v) => [(u - 0.5) * 2 * D(0) * 0.8, B - 0.002, (0.5 - v) * 2 * W(0)], 1, 1)
  const H = [
      [0.012, T - 0.012, 0.056],
      [0.01, -0.075, 0.05],
      [0.006, -0.03, 0.036],
      [0.002, -0.004, 0.02],
      [0, 0.003, 0]
    ],
    h = [
      ...H,
      ...H.slice(0, 4)
        .reverse()
        .map(([x, a, z]) => [x, a, -z])
    ]
  for (const s of [1, -1])
    quad(
      (u, v) => {
        const i = Math.round(v * 8),
          q = h[i],
          a = h[Math.max(0, i - 1)],
          b = h[Math.min(8, i + 1)],
          dy = b[1] - a[1],
          dz = b[2] - a[2],
          l = Math.hypot(dy, dz),
          k = (u - 0.5) * 0.017
        return [s * q[0] + s * 0.0012, q[1] - (dz / l) * k, q[2] + (dy / l) * k]
      },
      1,
      8
    )
  for (const s of [1, -1])
    quad(
      (u, v) => {
        const q = h[Math.round(v * 8)]
        return [s * q[0] + (u - 0.5) * 0.007, q[1], q[2]]
      },
      1,
      8
    )
}
async function dogs() {
  const b = await (await fetch(DIR + 'dog.bin')).arrayBuffer(),
    h = new Uint32Array(b, 0, 4),
    D = new DataView(b),
    L = []
  let o = 16
  for (let l = 0; l < 2; l++) {
    const n = h[l * 2],
      m = h[l * 2 + 1],
      P = [],
      N = []
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        P.push(D.getInt16(o + i * 10 + k * 2, true) / 16384)
        N.push(D.getInt8(o + i * 10 + 6 + k) / 127)
      }
    o += n * 10
    const I = []
    for (let i = 0; i < m; i++) I.push(D.getUint16(o + i * 2, true))
    o += m * 2
    L.push({ P, N, I })
  }
  return L
}
// glasses: a bent front and two temples in front of the eyes, moved with the head; and the pieces sorted so that few triangles lie between those worn together
function extras(o, e, bone, hand, dog) {
  const p = [],
    n = [],
    t = [],
    ids = [],
    fz = (x) => e[2] + 0.0165 - x * x * 3.1,
    add = (x, y, z, a, b, c) => p.push(x, y, z) && n.push(a, b, c) && p.length / 3 - 1
  {
    const w = 12
    for (let i = 0; i <= w; i++)
      for (const y of [-0.0245, 0.0215]) {
        const x = -0.0603 + (0.1206 * i) / w
        add(x, e[1] + y, fz(x), x * 6.2, y < 0 ? -0.12 : 0.12, 1)
      }
    for (let i = 0; i < w; i++) {
      const a = i * 2
      t.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  for (const s of [-1, 1]) {
    const b = p.length / 3
    for (const [x, z] of [
      [0.0606, fz(0.0606)],
      [0.0735, e[2] - 0.055],
      [0.0745, e[2] - 0.095]
    ])
      for (const y of [0.0035, 0.0095]) add(s * x, e[1] + y, z, s, 0, 0.15)
    for (let i = 0; i < 2; i++) {
      const a = b + i * 2
      t.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  ids.length = p.length / 3
  ids.fill(22)
  {
    // a cap: a dome that stands up a little at the front, and a thin bent peak
    const g = new THREE.BufferGeometry(),
      P = [],
      I = [],
      W = 24,
      V = 7,
      at = (a, r, y) => {
        const x = Math.sin(a) * 0.0995 * r,
          z = -0.1 + Math.cos(a) * 0.1185 * r
        P.push(e[0] + x, e[1] + 0.026 + (z + 0.1) * 0.27 + y(z), e[2] + z)
      }
    for (let i = 0; i <= V; i++)
      for (let k = 0; k < W; k++) {
        const f = ((i / V) * Math.PI) / 2,
          a = (k / W) * TAU,
          u = Math.cos(a)
        at(
          a,
          Math.cos(f) ** 0.72 * (1 - 0.02 * Math.sin(2 * f) * (u < 0 ? 0 : -u)),
          (z) => Math.sin(f) ** 1.05 * 0.116 - z * 0.27 * (i / V) ** 1.5 - 0.027 * (i / V) ** 1.5 - 0.012 * (1 - i / V)
        )
      }
    for (let i = 0; i < V; i++)
      for (let k = 0; k < W; k++) {
        const a = i * W + k,
          b = i * W + ((k + 1) % W)
        I.push(a, b, a + W, b, b + W, a + W)
      }
    const w = 14,
      h = 3,
      b0 = P.length / 3
    for (let j = 0; j <= h; j++)
      for (let i = 0; i <= w; i++) {
        const u = (i / w) * 2 - 1,
          v = j / h,
          a = u * 1.12,
          c = Math.cos((u * Math.PI) / 2) ** 0.62,
          x = Math.sin(a) * 0.0985 * (1 - 0.05 * v),
          z = -0.1 + Math.cos(a) * 0.117 + v * 0.07 * c
        P.push(e[0] + x, e[1] + 0.026 + (z + 0.1) * 0.27 + 0.003 - v * 0.027 - u * u * (0.006 + 0.012 * v), e[2] + z)
      }
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const a = b0 + j * (w + 1) + i
        I.push(a, a + w + 1, a + 1, a + 1, a + w + 1, a + w + 2)
      }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3))
    g.setIndex(I)
    g.computeVertexNormals()
    const b = p.length / 3,
      G = g.attributes.normal.array
    for (let i = 0; i < P.length; i++) {
      p.push(P[i])
      n.push(G[i])
    }
    for (const i of I) t.push(b + i)
    while (ids.length < p.length / 3) ids.push(16)
  }
  carrier(p, n, t)
  while (ids.length < p.length / 3) ids.push(14)
  if (dog) {
    const b = p.length / 3
    for (let i = 0; i < dog.P.length; i += 3) p.push(dog.P[i] - 0.42, dog.P[i + 1], dog.P[i + 2] + 0.62)
    for (const v of dog.N) n.push(v)
    for (const i of dog.I) t.push(b + i)
    while (ids.length < p.length / 3) ids.push(20)
  }
  const A = o.attributes,
    N0 = A.position.count,
    m = p.length / 3,
    N = N0 + m,
    ext = (k, T, w, f) => {
      const a = new T(N * w)
      a.set(A[k].array.subarray(0, N0 * w))
      f(a, N0 * w)
      o.setAttribute(k, new THREE.BufferAttribute(a, w, A[k].normalized))
    }
  ext('position', Float32Array, 3, (a, s) => a.set(p, s))
  ext('normal', Int8Array, 4, (a, s) => {
    for (let i = 0; i < m; i++) {
      const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2])
      for (let k = 0; k < 3; k++) a[s + i * 4 + k] = (n[i * 3 + k] / l) * 127
    }
  })
  ext('aBone', Uint8Array, 4, (a, s) => {
    for (let i = 0; i < m; i++) a[s + i * 4] = ids[i] === 14 ? hand : bone
  })
  ext('aWgt', Uint8Array, 4, (a, s) => {
    for (let i = 0; i < m; i++) a[s + i * 4] = 255
  })
  ext('aP', Uint8Array, 1, (a, s) => a.set(ids, s))
  const id = o.attributes.aP.array,
    I = [
      ...Array.from(o.index.array).filter((v, i, a) => {
        const k = id[a[i - (i % 3)]]
        return k !== 16 && k !== 14 && !(dog && k === 20)
      }),
      ...t.map((i) => i + N0)
    ],
    rank = [19, 20, 21, 9, 13, 11, 10, 12, 14, 15, 16, 22],
    B = new Map()
  for (let i = 0; i < I.length; i += 3) {
    const k = id[I[i]]
    B.has(k) || B.set(k, [])
    B.get(k).push(I[i], I[i + 1], I[i + 2])
  }
  const out = []
  for (const k of [...new Set([...rank, ...B.keys()])]) for (const i of B.get(k) || []) out.push(i)
  o.setIndex(new THREE.BufferAttribute(new Uint16Array(out), 1))
}
const F_IN = (c) => c.in_ || c.e_[1][3] === 1 // indoors, in the tram
export class Wear {
  constructor(F, T, bones) {
    this.F = F
    this.T = T
    this.bones = bones
    this.P = {}
    this.all = []
    this.on = false
  }
  static async dims() {
    const j = await getJSON(DIR + 'wear.json')
    for (const g of ['f', 'm']) {
      const d = j[g]
      d.grip = d.hand.map((q, i) => q + d.dir[i] * 0.085)
      d.gripR = [-d.grip[0], d.grip[1], d.grip[2] + 0.02]
      d.grip = GRIP[g]
    }
    DIM = j
    return j
  }
  async load(first, step) {
    const J = DIM,
      F = this.F,
      mk = () => {
        const m = patch(
          new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }),
          surface(this.T, this.bones),
          'wear'
        )
        m.shadowSide = THREE.DoubleSide
        return m
      },
      m = mk(),
      dm = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
    let dog = null
    try {
      dog = await dogs()
    } catch (e) {
      console.warn('no dog', e.message)
    }

    dm.onBeforeCompile = (s) => {
      s.uniforms.uAnim = this.T.uAnim
      s.uniforms.uTime = U.uTime
      s.uniforms.uEye = this.T.uEye
      s.uniforms.uCap = this.T.uCap
      s.uniforms.uCapS = this.T.uCapS
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uTime; varying vec3 vPd; varying float vHd;\n' +
            this.bones(2, false) +
            vert()
        )
        .replace(
          '#include <begin_vertex>',
          fem +
            'mat4 cM; vec3 transformed=wear(cM,fem); vPd=position; vHd=aP<.5?iW.y:-9.; vP=position; vId=aP; vC=iU; vD=iL; vWr=iW; vH=0.; vIn=0.;'
        )
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPd; varying float vHd;')
        .replace('#include <map_fragment>', 'if(vPd.y<vHd&&abs(vPd.x)<.3) discard;')
    }
    dm.customProgramCacheKey = () => 'weardepth'
    for (const k in J.mesh) {
      const [set, q] = k.split('_'),
        l = +q[1]
      if (QUAL.low && l === 0) continue
      const [n, ni] = J.mesh[k],
        b = await (await fetch(DIR + k + '.bin')).arrayBuffer()
      if (b.byteLength !== n * 24 + ni * 2) throw new Error('clothes file ' + k)
      await step()
      const a = new Int16Array(b, 0, n * 12),
        c = new Int8Array(b, 0, n * 24),
        u = new Uint8Array(b, 0, n * 24),
        p = new Float32Array(n * 3),
        N = new Int8Array(n * 4),
        j = new Uint8Array(n * 4),
        w = new Uint8Array(n * 4),
        id = new Uint8Array(n)
      for (let i = 0; i < n; i++) {
        for (let e = 0; e < 3; e++) {
          p[i * 3 + e] = (a[i * 12 + e] / 32767) * 2
          N[i * 4 + e] = c[i * 24 + 8 + e]
        }
        id[i] = a[i * 12 + 3]
        for (let e = 0; e < 4; e++) {
          j[i * 4 + e] = u[i * 24 + 12 + e]
          w[i * 4 + e] = u[i * 24 + 16 + e]
        }
      }
      const o = new THREE.BufferGeometry(),
        A = (x, s, z) => new THREE.BufferAttribute(x, s, z)
      o.setIndex(A(new Uint16Array(b, n * 24, ni), 1))
      o.setAttribute('position', A(p, 3))
      o.setAttribute('normal', A(N, 4, true))
      o.setAttribute('aBone', A(j, 4))
      o.setAttribute('aWgt', A(w, 4, true))
      o.setAttribute('aP', A(id, 1))
      if (set === 'item' && DIM[q[0]].eye)
        extras(o, DIM[q[0]].eye, F.an.bones.indexOf('Bip01_Head'), F.an.bones.indexOf('Bip01_L_Hand'), dog?.[l])
      const P = new Pool(F.g, o, m, 16, EXW, { cast: true, depth: dm })
      if (!this.all.length) await first(P.m)
      P.m.visible = false
      P.m.castShadow = set === 'coat' && l === 2
      ;(this.P[set] ||= {})[q] = P
      this.all.push(P)
      if (set === 'item' && l === 1) {
        const f = o.clone(),
          I = o.index.array
        f.setIndex(
          A(
            Uint16Array.from(
              I.filter((v, i) => {
                const e = o.attributes.aP.array[I[i - (i % 3)]]
                return e === 9 || (e > 18 && e < 22)
              })
            ),
            1
          )
        )
        const F2 = new Pool(F.g, f, m, 16, EXW, { cast: true, depth: dm })
        ;(this.P.far ||= {})[q[0]] = F2
        this.all.push(F2)
      }
    } // umbrellas, prams and the like: all that is seen from afar and throws a shadow
    this.on = true
  }
  // what somebody has on: called when he is made and when the season changes
  dress(c, key, sit) {
    const snow = key === 1,
      rain = key === 2,
      F = this.F,
      r = F.rnd,
      f = c.av.f ? 1 : 0,
      sd = r(),
      pick = (l) => l[(r() * l.length) | 0],
      W = (c.w4 ||= [new Float32Array(4), new Float32Array(4)]),
      kid = c.kid ? 1 : 0
    let a = (f << 18) | (kid << 17),
      b = a,
      fl = (f ? 32 : 0) + (kid ? 64 : 0),
      hem = 0
    const U = (c.u4 ||= [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0]
    ])
    U[0] = r() < 0.66 ? TOPW[(r() * DARK) | 0] : TOPW[DARK + ((r() * (TOPW.length - DARK)) | 0)]
    U[1] = pick(HAT)
    U[2] = pick(BAG)
    U[3] = pick(BAG)
    if (snow) {
      const st = r(),
        k = r()
      hem = f ? (k < 0.25 ? 0 : k < 0.65 ? 1 : k < 0.9 ? 2 : 3) : k < 0.45 ? 0 : k < 0.85 ? 1 : 2
      W[0][2] = st < 0.45 ? 0 : st < 0.8 ? 1 : 2
      a |= 1 | (r() < (sit ? 0.35 : 0.8) ? 2 : 0) | 4
      b |= 1
      fl += 2 + 128 + 256 * hem
      const h = sit && r() < 0.5 ? 0.9 : r()
      if (h < 0.14 && !sit && W[0][2] < 2) {
        a |= 32
        fl += 4
      } else {
        if (h < 0.86) {
          a |= 8 | (r() < 0.3 ? 16 : 0)
          fl += 4
        }
        if (W[0][2] < 2) a |= 64
      }
      if (r() < 0.5) {
        a |= 128
        if (r() < 0.4) a |= 256
      }
    } else if (!/f0[4568]|f1|f[bs]|m0[26]|md1/.test(c.av.name) && r() < (key ? 0.2 : f ? 0.12 : 0.22)) {
      b |= 65536
      fl += 4
      if (!key) U[3] = pick(SUNH)
    }
    const it = r()
    if (!sit) {
      if (it < 0.24) {
        b |= snow ? 3072 : 1024
        if (!snow) fl |= 2048
      } else if (it < (f ? 0.46 : 0.31) && !kid) {
        b |= snow ? 12288 : 4096
        if (!snow) fl |= 4096
      }
      if (r() < 0.07 && !kid && c.clip !== 'sit' && c.clip !== 'table') b |= 16384
    }
    if ((c.clip === 'text' && r() < 0.8) || c.clip === 'call') b |= 32768
    c.dk = 0
    if (!snow) {
      const q = r()
      if (q < (kid ? 0.02 : 0.085)) {
        b |= (1 << 22) | 4
        c.dk = 1
      } else if (q > (kid ? 0.93 : c.old ? 0.62 : 0.88)) b |= 1 << 22
    } // dark glasses come off without sun: add()
    const go = !!c.k || c.clip === undefined,
      me = c === F.me
    if (rain && !sit && c.clip !== 'talk' && r() < 0.62) {
      b = (b | 512) & ~32768
      fl += 1024
    } else if (go && !sit && !me && r() < 0.07) {
      b |= 32768
      fl += 1024
    } // umbrella, or a telephone in the hand on the way
    if (go && !sit && !me && !kid) {
      const q = r()
      if (q < 0.05) {
        b = (b | (1 << 19)) & ~(4096 | 8192 | 16384)
        fl &= ~4096
      } else if (q < 0.05 + 0.045 * (F.P.dogs ?? 1)) b = (b | (1 << 20) | (1 << 21)) & ~16384
    }
    if (c.ride) {
      b &= 5 | (3 << 17) | 1024 | 2048 | 65536 | (1 << 22)
      fl &= ~(1024 | 4096)
      if (!snow && !/f0[4568]|f1|f[bs]|m0[26]|md1/.test(c.av.name) && r() < (c.kind === 'scooter' ? 0.15 : 0.62)) {
        b |= 65536 | (1 << 23)
        fl |= 4
      }
    }
    if (me) {
      b &= 1 | (1 << 18) | 1024 | 2048 | (snow ? 65536 : 0)
      fl &= ~(4096 | 4)
    }
    if (b & 16384) fl += 32768
    c.fl = fl
    W[0][0] = a
    W[0][1] = HEM[hem]
    W[0][3] = sd
    W[1][0] = b
    W[1][1] = HEM[hem]
    W[1][3] = r()
    W[1][2] = go ? 1 : 0
    c.X = [
      { m: c.m, e: [c.e_[0], c.e_[1], U[0], U[1], W[0], (c.t2 ||= new Float32Array(4))] },
      { m: c.m, e: [c.e_[0], c.e_[1], U[2], U[3], W[1], c.t2] }
    ]
    c.coat = !!snow
    c.items = (b & 0x79fe00) !== 0
  }
  add(c, l, vis) {
    const g = c.av.g
    if (c.w4) {
      const w = c.w4[1],
        sun = c.dk && !F_IN(c) && this.F.S.weather === 0 && this.F.S.hour > 7 && this.F.S.hour < 20.5
      if (c.dk) {
        w[0] = sun ? w[0] | (1 << 22) | 4 : w[0] & ~((1 << 22) | 4)
        c.items = (w[0] & 0x79fe00) !== 0
      }
      if (w[0] & (1 << 20)) {
        const h = c.hello
        w[1] = h?.dog ? 2 + Math.max(0, Math.min(1, (this.F.S.time - h.start) * 3, (h.end - this.F.S.time) * 3)) : 0
      }
      if (c.k) w[2] = Math.min(1, c.mv ?? 1)
    }
    if (c.coat) {
      const p = this.P.coat[g + (QUAL.low ? Math.max(1, l) : l)]
      ;(vis ? p.vis : p.shd).push(c.X[0])
    }
    if (!c.items) return
    const far = c.w4[1][0] & 0x180200
    if ((l === 2 && !far) || (c.cr && far) || (!vis && c.dd_ > 45)) return
    const p = l === 2 ? this.P.far[g] : this.P.item[g + (l || QUAL.low ? 1 : 0)]
    ;(vis ? p.vis : p.shd).push(c.X[1])
  }
  // only the pieces somebody in the pool wears are sent to the graphics card: first to last of them in the index (the pieces lie one after the other in it)
  range(p) {
    const I = p.geo.index.array,
      id = p.geo.attributes.aP.array,
      R = (p.rg = [])
    for (let i = 0; i < I.length; i += 3) {
      const r = (R[id[I[i]]] ||= [i, i])
      r[1] = i + 3
    }
    const at = (k) => {
        let a = 1e9,
          b = 0
        for (let i = 0; i < R.length; i++)
          if (R[i] && (k >> i) & 1) {
            a = Math.min(a, R[i][0])
            b = Math.max(b, R[i][1])
          }
        p.geo.setDrawRange(b ? a : 0, b ? b - a : 0)
      },
      s = p.m.onBeforeShadow,
      v = p.m.onBeforeRender
    p.m.onBeforeShadow = () => {
      s()
      at(p.ka | p.kb)
    }
    p.m.onBeforeRender = () => {
      v()
      at(p.ka)
    }
  }
  flush() {
    for (const p of this.all) {
      if (!p.rg) this.range(p)
      let a = 0,
        b = 0
      for (const o of p.vis) a |= o.e[4][0]
      for (const o of p.shd) b |= o.e[4][0]
      p.ka = a
      p.kb = b
      p.flush()
    }
  }
}
