import { storefronts, signScale } from './storefronts.js'
import { fetchPacked } from './packed.js'
import * as THREE from 'three'
import { patch } from './shared.js'
import { patina } from './patina.js'
import { PH, getJSON, buildPost } from './materials.js'
import { DISTANCE, QUAL } from './quality.js'
import { GONE } from './places.js'
import { Tex, pack, prime } from './texgpu.js'
import { Lane, pause } from './gpuq.js'
import { warm } from './warm.js'
import { merge, boxg } from './models.js'
import { LAMPS } from './lamps.js'
import { moulding, nosing } from './moulding.js'
import { houseParts } from './houseparts.js'
import { Handholds } from './handholds.js'
import { applyHouses, balcStays, trade2 } from './housetable.js'
import { WALLS2, SKYPANE, LUMINARY } from './walls2.js'
// Photographed walls. Every straight wall of the map (walls.bin, written by tools/build_world.py) is drawn with
//  1. the rectified photograph of that very house, where there is one (72 fronts, large copy streamed near the player), or
//  2. repeating storeys, ground floors and cornices cut from photographs of Tampere houses, whole bays and whole storeys.
// Until everything is loaded - and for good when a file is missing - the painted walls of world.bin stay on screen.
const DATA =
  import.meta.env.BASE_URL + ((import.meta.env.DEV && new URLSearchParams(location.search).get('data')) || 'data') + '/'
const DIR = import.meta.env.BASE_URL + 'photo/facades/',
  LOW = QUAL.low,
  ROW = 85
const MW = LOW ? 512 : 1024,
  MH = LOW ? 256 : 512,
  SW = LOW ? 256 : 512,
  SH = LOW ? 128 : 256,
  BW = LOW ? 1024 : 2048,
  BH = LOW ? 512 : 1024,
  NB = LOW ? 4 : 14,
  REACH = LOW ? 70 : 210 * DISTANCE.facades

// ---------------------------------------------------------------- picture + mask -> one array layer with all its smaller sizes (texgpu.js)
const layers = (r, w, h, n) => new Tex(r, w, h, n, { srgb: true, wrap: true, an: LOW ? 4 : 8 })
// a front brings its window mask along; a module carries it under its picture: two thirds colour, below on the left the mask at half scale
const both = (L, blob, mask, p) =>
  pack({
    src: [blob, mask || blob],
    crop: mask
      ? undefined
      : [
          [0, 0, 1, 2 / 3],
          [0, 2 / 3, 0.5, 1 / 3]
        ],
    lift: mask ? 0 : 64,
    w: L.w,
    h: L.h,
    fmt: L.fmt,
    mix: 0x4210,
    p
  })

// ---------------------------------------------------------------- shader
const FD = (nf, mod, NT) => `
#define OPP
uniform vec3 uDetail;
${patina}
uniform highp sampler2DArray tFm,tFl,tFh; uniform highp usampler2DArray tFi; uniform highp sampler2D tFt; uniform vec4 uFr[${nf}];
varying vec2 vS; flat varying float vR; float gSh=0.,gCl=1.; vec3 gL=vec3(0.,1.,0.); float gG=0.; vec3 gT=vec3(1.,0.,0.),gQ=vec3(0.); vec4 gO=vec4(0.);
vec3 rgb_(float c){ return pow(vec3(mod(c,256.),mod(floor(c/256.),256.),floor(c/65536.))/255.,vec3(2.2)); }
const int WD[20]=int[20](23861,11245,23533,23402,9362, 23402,31599,9362,24557,11245, 23402,9362,18727,18727,11245, 23861,23407,24557,9362,29842); // letters of 3 x 5 dots: KAHVI, VOIMA, VILLA, KUMIT
#define MOD ${mod}
vec4 ft(int r,int k){ return texelFetch(tFt,ivec2((r%${ROW})*${NT}+k,r/${ROW}),0); }
float lum_(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
// Use the wall's two existing noise scales. Vertical grain catches runoff,
// broader patches lose pigment. Height above the paving limits road dust.
vec3 weatherWall(vec3 c,int material,float wear,float bottom,float top,vec2 grain,vec2 broad){
 float wash=smoothstep(.43,.77,grain.x)*(1.-smoothstep(.15,2.+7.*broad.y,top));
 float fade=wear*smoothstep(.28,.74,broad.x)*(material==1?.04:.09);
 c=mix(c,vec3(lum_(c)),fade)*(1.-wash*(material==1?.09+.07*wear:.035+.20*wear));
 if(bottom<1.){
  float spray=(1.-smoothstep(.04,.31+.66*broad.y,bottom))*(.32+.68*grain.y);
  float dust=wear*spray*.15;
  c=roadDust(c*(1.-dust*.45),dust);
 }
 return c;
}
float bx(vec2 p,vec2 h,vec2 w){ vec2 d=smoothstep(h+w,h-w,abs(p)); return d.x*d.y; }
// colour of the room behind a pane, hit by the view ray; u_ = height in the room, z_ = depth
vec3 room(vec2 q,vec3 bs,vec2 pr,float r,float r2,float r3,out float u_,out float z_){
 vec3 rd=normalize(vec3(-pr,-1.)),ro=vec3(clamp(q,-bs.xy*.98,bs.xy*.98),0.),t1=(sign(rd)*bs-ro)/rd; float tz=-bs.z/rd.z,tt=min(min(t1.x,t1.y),tz); vec3 hp=ro+rd*tt;
 vec3 rc=(r3<.4?vec3(.66,.63,.57):r3<.6?vec3(.60,.52,.40):r3<.8?vec3(.47,.55,.55):vec3(.56,.40,.34))*.95; u_=clamp(hp.y/bs.y*.5+.5,0.,1.); z_=clamp(-hp.z/bs.z,0.,1.);
 if(tt==t1.y) rc=rd.y<0.?mix(vec3(.27,.17,.10),vec3(.33,.32,.30),step(.6,r2)):vec3(.76);
 else if(tt==tz){ float pic=bx(hp.xy-vec2((r-.5)*2.,.25),vec2(.28+.4*r2,.22+.25*r3),vec2(.02)); rc=mix(rc,vec3(r,r2,.4)*.55,pic*step(.35,r2)); float fu=step(hp.y,-bs.y+.7+r2*1.3)*step(abs(hp.x-(r2-.5)*2.4),.5+r3*.7); rc=mix(rc,mix(vec3(.14,.10,.08),vec3(.45,.40,.33),step(.6,r)),fu); }
 return rc*(1.-.5*z_); }
// bars of a window: q from its middle, h half size; k: 1 = mill window with many small panes
float bars(vec2 q,vec2 h,vec2 aw,float k);
// a shop front drawn from numbers (a: height of the pavement, bays, bays to a shop, seed; the same sums place the signs in walls_out.py): pillars, plinth, frames, door, sign band,
// and behind the glass one room for the whole shop with lamps, shelves, goods in the window. s along the wall, h above the pavement, H height of the storey
// a house drawn from numbers (texels 13 and 14, walls_out.py): windows of real size with frame, panes, reveal and sill, cellar windows, joints, pipes. g: share of glass, q_: place in the window, h_: its half size
float cl_(float d,float w,float a){ return min(clamp((w-abs(d))/a+.5,0.,1.),min(1.,2.*w/a)); }
vec3 tin_(float k){ return k<.5?vec3(.085,.088,.092):k<1.5?vec3(.27,.050,.036):k<2.5?vec3(.40,.41,.41):k<3.5?vec3(.07,.17,.12):vec3(.035,.032,.03); }
vec4 X9_=vec4(0.),X10_=vec4(0.),X3_=vec4(0.),X4_=vec4(0.); float SG_=0.,BG_=0.; float GS_=0.,DL_=0.; vec2 GE_=vec2(0.); bool O_=false; float nz_(float a,float b){ return textureLod(tW,vec2(a,b),2.).b; }
vec3 house_(vec2 S_,float gh,float gb,float fh,float nl,float L,float tp,vec4 A,vec4 B,vec4 C,vec3 col,float door,float sd,int mt,bool ev,vec2 pr,vec2 aw,float px,float dist,out float g,out vec2 q_,out vec2 h_,out float id,out float ro,out vec3 wn){
 float s=S_.x,y=S_.y; int fl=int(A.x+.5); float nb=max(A.y,1.),bw=L/nb,bi=clamp(floor(s/bw),0.,nb-1.),x=s-(bi+.5)*bw,pt=mod(B.w,8.),re=floor(B.w/8.),hc=h1(bi*5.31+sd*47.3); vec3 fr=rgb_(A.w),bc=rgb_(A.z);
 float dp0=mt==4?mix(.06,.12,h1(sd*29.)):mt==2?.05:mix(.10,.19,h1(sd*29.)); vec2 sl_=gL.xy/max(gL.z,.03); bool rib=pt>5.5,st=(fl&2)!=0&&nb>3.5&&mod(bi+floor(sd*5.),5.)<.5,gr=y<gh,ba; float H_=gh-gb,bh=H_>3.3?1.:H_,far_=smoothstep(.45,1.1,px); ba=y<gb+bh&&H_>.2;
 bool tl_=(fl&2048)!=0,gz_=false,cr_=false,gn_=false; vec3 c2_=C.y>.5?rgb_(C.y):vec3(0.); int cm_=int(C.w+.5); if((fl&24576)!=0&&((cm_>>int(mod(bi,max(C.z,1.))+.5))&1)==1){ if((fl&8192)!=0){ if(!gr){ col=c2_; gn_=rib; } } else gz_=!gr; } if(tl_&&gr&&!ba) col=c2_;
 // wall
 float wo_=age(h1(sd*97.3+.7)); bool rw_=h1(sd*53.1+.2)<.22; int l=ba?((fl&64)!=0?L_GRANITE_ASHLAR:rw_?L_CONCRETE:L_PLASTER):mt==1?(col.g>col.r*.50?L_YELLOW_BRICK:L_RED_BRICK):mt==2?L_PAINTED_WOOD:mt==4&&rw_?L_CONCRETE:L_PLASTER; float dh_=0.,dp_=0.; int ck=0; bool cb_=false; vec2 m_=vec2(s,y); if(O_){ dh_=mod(X10_.z,10.); dp_=X10_.z>9.5?(bi+.5)*bw:X10_.x; ck=int(X9_.x+.5); if(X9_.y>0.&&y>X9_.y){ ck/=8; col=rgb_(X9_.z); mt=ck==0?0:ck<4?2:4; if(ck==0) l=L_PLASTER; ba=false; } else ck-=ck/8*8; cb_=X9_.w>0.&&!ba&&min(s,L-s)<X9_.w; if(cb_) col=fr; if(ck>0&&!ba){ l=ck<4?L_PAINTED_WOOD:ck==4?L_METAL_ROOF:ck==5?L_RED_CLINKER:L_GRAVEL; if(ck<3) m_=vec2(y,s); } } vec4 d=pd(m_,l),n_=pn(m_,l); vec3 t_=d.rgb/LM[l],w0=ba?mix(bc,vec3(lum_(col)),.18):col; t_=mix(vec3(lum_(t_)),t_,mt==1&&!ba?.4:.5); vec3 c=w0*mix(vec3(1.),t_,mt==1?1.:ba?((fl&64)!=0?1.:.55):.6)*mix(1.,n_.w,mt==1||(fl&64)!=0&&ba?.75:.45); ro=d.a; wn=vec3(n_.xy*(mt==1?.9:.6),0.); g=0.; if(tl_&&gr) c=w0*mix(1.,n_.w,.45); q_=vec2(0.); h_=vec2(.6); id=0.;
 if(O_){ if(ck>0&&!ba&&!cb_){ float fd_=1.-smoothstep(.3,.9,px/(ck==4?.1:.05)),e_; // boards, ribs, tiles
  if(ck==1){ e_=(fract(s/.12)-.5)*.12; c=w0*mix(1.,lum_(t_),.3)*(.94+.12*h1(floor(s/.12)*3.3+sd)); c*=1.-.45*fd_*(1.-smoothstep(.0,.006+aw.x,.06-abs(e_))); wn=vec3(0.); }
  else if(ck==2){ e_=(fract(s/.2)-.5)*.2; c=w0*mix(1.,lum_(t_),.3); float b_=cl_(e_,.024,aw.x)*fd_; c*=1.+.05*b_; if(gL.z>0.) gSh=max(gSh,fd_*step(.024,e_*-sign(gL.x))*step(e_*-sign(gL.x),.024+.022*min(2.,abs(sl_.x)))*.8); wn=vec3(sign(e_)*.5*fd_*(1.-smoothstep(.0,.008,abs(abs(e_)-.024))),0.,0.); }
  else if(ck==3){ e_=fract(y/.14); c=w0*mix(1.,lum_(t_),.3)*(.95+.10*h1(floor(y/.14)*5.1+floor(s/3.1+h1(floor(y/.14)))*2.3+sd)); c*=1.-.50*fd_*(1.-smoothstep(.0,.10+aw.y/.14,e_)); wn=vec3(0.,-.12*fd_,0.); }
  else if(ck==4){ e_=s*31.416; c=w0*(.97+.06*nz_(s*.05,sd)); c*=1.-.16*fd_*(.5-.5*cos(e_)); wn=vec3(sin(e_)*.45*fd_,0.,0.); ro=.45; } }
 if(cb_){ c=fr*.95; wn=vec3(0.); } }
 float k2=floor((y-gh)/fh),v_=y-gh-k2*fh,yc=B.z+.5*B.y,te=tp-y; vec2 h=.5*B.xy; vec3 lt=min(col*1.35+.06,vec3(.72)); if(mt==1||(fl&65536)!=0) lt=fr;
 if(!ba){ if((fl&16)!=0){ float jx=max(cl_(abs(x)-bw*.5,.014,aw.x),cl_(min(v_,fh-v_),.014,aw.y)),pv=h1(bi*3.7+k2*9.1+sd*31.); c*=1.-.62*jx; wn*=1.-jx; c*=mix(vec3(.94,.94,.95),vec3(1.05,1.045,1.03),pv); c*=1.-.10*smoothstep(.55,.0,fh-v_)*texture2D(tW,vec2(s*.61+sd,k2*.37)).a; } // panels of an element house
  if((fl&32)!=0&&!gr&&k2<nl-.5&&abs(v_-yc)<h.y+.02){ float e=h1(sd*7.7); vec3 p_=C.y>.5&&(fl&30720)==0?c2_:e<.3?vec3(.13,.095,.07):e<.5?vec3(.10,.12,.14):e<.7?col*.5:e<.85?vec3(.33,.15,.075):vec3(.30,.30,.29); c=mix(c,p_*(.85+.3*lum_(t_)),1.-smoothstep(h.y-.02,h.y+.02,abs(v_-yc))); }
  if((fl&256)!=0&&y>gh-.03&&y<gh+.17){ c=lt*(y>gh+.12?1.1:.9)*mix(1.,n_.w,.5); wn*=.3; } else if((fl&256)!=0&&y>gh-.11&&y<gh) c*=.62; }
 else { c*=1.-.35*cl_(y-gb-bh+.03,.02,aw.y); }
 if(tl_&&!ba&&!gr){ // panels of brick tile between white bands (Kullervonkatu): grooves, a white strip at every floor, white above and below the windows
  bool wc_=abs(x)<h.x+.24&&!((fl&512)!=0&&nb>1.5&&mod(bi+floor(sd*7.),2.)>.5); float eb=min(min(v_,fh-v_)-.17,te-.45); float wb=wc_?1.:clamp(.5-eb/aw.y,0.,1.); c*=1.-.42*cl_((fract(s/.36)-.5)*.36,.013,aw.x)*(1.-wb); c=mix(c,c2_*(1.-.05*lum_(t_))*(1.-.35*cl_(eb,.012,aw.y)*(wc_?0.:1.)-.30*cl_(abs(x)-h.x-.24,.012,aw.x)-(wc_?.25*cl_(abs(v_-yc)-h.y-.06,.008,aw.y):0.)),wb); wn*=1.-wb; }
 int bt_=0,b4_=int(X4_.w+.5); if(X3_.x>.5&&!gr){ float j_=mod(bi+((b4_&1)!=0?mod(k2,2.):0.),24.); bt_=(int((j_<7.5?X3_.y:j_<15.5?X3_.z:X3_.w)+.5)>>(3*int(mod(j_,8.)+.5)))&7; if(bt_==6&&k2>.5) bt_=2; if(bt_==7){ gz_=true; c2_=rgb_(X4_.x); }
  if((b4_&48)!=0&&bt_==((b4_&16)!=0?5:2)) c*=mix(vec3(1.),rgb_(X4_.x)*1.05/max(col,vec3(.03)),.92); } // a coloured strip from the first storey to the roof
 // Outer tiles record the ground at both ends of a run of wall.
 float paving=O_&&X9_.x>.5?mix(GE_.x,GE_.y,clamp(s/max(L,.001),0.,1.)):gb;
 vec4 nw_=texture2D(tW,vec2(s*.31+sd*7.,y*.017+sd)),nb_=texture2D(tW,vec2(s*.043+sd*3.,y*.051));
 c=weatherWall(c,mt,wo_,y-paving,ba?10.:te,nw_.ab,nb_.ab);
 if((fl&524288)!=0&&!ba){ // halls and long walls without windows: joints of the elements, doors of steel, grilles, lamps
  float cw_=mt==4&&ck==4?5.4:6.,jx_=cl_((fract(s/cw_)-.5)*cw_,.012,aw.x),hy_=ck==4?99.:mt==1?99.:mt==0?3.3:(sd<.5?1.2:3.0),yy_=y-gb,jy_=hy_>50.?0.:cl_((fract(yy_/hy_)-.5)*hy_,.010,aw.y),ci_=floor(s/cw_+.5),e1_=h1(ci_*7.13+sd*151.),x9_=s-ci_*cw_; if(mt!=1&&mt!=2){ c*=1.-(mt==0?.30:.45)*max(jx_,jy_)*(1.-smoothstep(.25,1.2,px)); c*=mix(.94,1.04,h2(vec2(floor(s/cw_),hy_>50.?0.:floor(yy_/hy_))+sd*61.)); }
  if(ci_>.5&&s<L-2.&&nl<.5){ if(e1_<.17&&yy_<2.22&&yy_>.02&&abs(x9_-1.6)<.56&&abs(s-dp_)>X10_.y*.5+1.4&&abs(s-door)>1.8){ vec2 q9=vec2(x9_-1.6,yy_-1.09); float f9=max(abs(q9.x)-.49,abs(q9.y)-1.06); vec3 d9=e1_<.05?vec3(.33,.34,.35):e1_<.10?mix(col*.45,vec3(.12),.4):vec3(.07,.085,.10); c=f9>0.?vec3(.42,.42,.41):d9*(1.-.35*bx(q9-vec2(0.,-.78),vec2(.32,.16),aw+.004)*step(.5,fract(yy_*26.))); if(length(q9-vec2(.38,-.02))<.05) c=vec3(.5); wn*=0.; ro=.5; }
   else if(e1_>.17&&e1_<.42){ vec2 h9=e1_<.30?vec2(.45,.30):vec2(.75,.55),q9=vec2(x9_+1.2,yy_-(tp-gb>6.?3.9:2.5)); float f9=max(abs(q9.x)-h9.x,abs(q9.y)-h9.y); if(f9<.05){ c=f9>0.?col*.8+.04:vec3(.05,.053,.056)+.16*smoothstep(.2,.9,fract(q9.y*9.5))*(1.-smoothstep(.06,.2,px)); wn*=0.; ro=.5; } }
   if(e1_<.17&&abs(x9_-1.6)<.11&&abs(yy_-2.55)<.08){ c=vec3(.62,.60,.54); wn*=0.; } }
  if(nl<.5&&(L>9.||L>5.&&tp-gb>7.||(fl&1048576)!=0)&&tp-gb>4.&&!gr&&mt!=2){ // a large wall without windows gets one of the usual pictures: a row of windows under the roof, darker fields, a dark foot, slits of glass
   float q8=h1(sd*317.+.4),ht_=tp-gb,m8=s/cw_,i8=floor(m8),x8=(fract(m8)-.5)*cw_,e8=h1(i8*3.71+sd*83.); vec3 dk_=mix(col*.42,vec3(lum_(col))*.36,.5); if(lum_(col)<.12) dk_=col*2.4+.04; float n8_=floor(L/cw_);
   if(q8<.36){ float hw8=.82,y8=te-min(1.5,ht_*.28),sh8=mod(i8,3.)<1.5||L<20.?1.:0.; vec2 p8=vec2(x8,y8),b8=vec2(cw_*.5-.34,.42); if(sh8>.5&&i8<n8_){ vec2 a8=abs(p8)-b8; float f8=max(a8.x,a8.y); if(f8<.07){ float mu_=min(abs(fract((p8.x+b8.x)/1.32+.5)-.5)*1.32,9.); c=(f8>-.035||mu_<.03)?(sd<.5?vec3(.07,.075,.08):vec3(.62)):mix(vec3(.030,.036,.042),vec3(.17,.21,.25),smoothstep(-.4,.45,-p8.y)*.55+.25*h1(floor((p8.x+b8.x)/1.32)*5.3+i8)); wn*=0.; ro=f8>-.035?.5:.14; } } }
   else if(q8<.62){ if(e8<.36&&ck!=4&&yy_>.0) c*=dk_/max(col,vec3(.02)); }
   else if(q8<.82){ if(yy_<(ht_>7.?3.2:1.25)){ c*=dk_/max(col,vec3(.02)); } else if(te<.75) c*=mix(vec3(1.),dk_/max(col,vec3(.02)),.75); }
   else if(ht_>4.6&&e8<.5&&i8<n8_){ vec2 p8=vec2(x8,yy_-ht_*.52),b8=vec2(.30,ht_*.30),a8=abs(p8)-b8; float f8=max(a8.x,a8.y); if(f8<.06){ c=(f8>-.03||abs(fract(p8.y/1.5)-.5)>.485)?vec3(.09,.095,.10):mix(vec3(.030,.036,.042),vec3(.20,.24,.28),smoothstep(-ht_*.3,ht_*.4,p8.y)); wn*=0.; ro=f8>-.03?.5:.14; } } }
  if(nl<.5&&!gr&&mt!=2&&tp-gb>11.&&(L>5.||(fl&1048576)!=0)){ float q8=h1(sd*317.+.4); if(q8<.62||q8>=.82){ vec3 dk_=lum_(col)<.12?col*2.4+.04:mix(col*.42,vec3(lum_(col))*.36,.5); if(yy_<3.4||h1(sd*37.7)<.6&&te<(tp-gb)*.16) c*=dk_/max(col,vec3(.02)); } } // very high halls: a dark foot and a band under the roof
  c*=1.-.16*smoothstep(1.8,.0,te)*texture2D(tW,vec2(s*.43+sd*3.,.3)).a-.10*smoothstep(.9,.0,yy_)*nz_(s*.21,sd); }
 if(!ba){ c*=mix(vec3(.95,.947,.94),vec3(1.04,1.037,1.03),smoothstep(.25,.75,nb_.a*.6+nb_.b*.4));
  c*=1.-mix(.05,.18,wo_)*(1.-smoothstep(.0,1.4,y-gb-bh))*smoothstep(.3,.7,nw_.b);
  if(mt!=2&&mt!=1){ vec2 pc=floor(vec2(s/3.7+sd*5.,y/2.3)),pq=(fract(vec2(s/3.7+sd*5.,y/2.3))-.5)*vec2(3.7,2.3); float pe_=h2(pc+sd*77.); vec2 ph_=vec2(.25+.8*h1(pe_*91.),.2+.5*h1(pe_*47.)); if(pe_<.05) c*=mix(1.,mix(.90,1.09,step(.025,pe_)),bx(pq,ph_,max(aw,vec2(.02)))); } }
 if(bw>1.) if((fl&128)!=0){ float ib=floor(s/bw+.5),xp=s-ib*bw,k_=xp/.055; if(mod(ib+floor(sd*7.),4.)<.5&&ib>.5&&ib<nb-.5&&!(abs(s-door)<1.)&&gL.z>.0) gSh=max(gSh,step(.05,abs(xp+.09*sl_.x))<.5?1.-smoothstep(.2,.6,px*3.):0.); if(mod(ib+floor(sd*7.),4.)<.5&&ib>.5&&ib<nb-.5&&!(abs(s-door)<1.)){ if(xp>0.&&xp<.2) c*=mix(.72,1.,smoothstep(.06,.2,xp)); float kk=min(1.,.11/aw.x); if(abs(k_)<1.) { c=mix(c,(re<.5||re>3.5?mix(col*.7,vec3(.25),.3):tin_(re)*1.15)*(.35+.65*sqrt(1.-k_*k_)),kk); wn=vec3(k_*.6,0.,0.)*kk; ro=.45; } } } // downpipe
 // which window is here
 bool at_=O_&&X9_.x>.5&&abs(GS_)>.3&&mt!=4&&nl>.5&&k2>nl-.5&&k2<nl+.5&&L>5.&&L<14.; if(at_){ bw=L; bi=0.; x=s-L*.5; hc=1.; st=false; } // the window of the attic, in the middle of the gable
 bool w_=k2>-.5&&k2<nl-(at_?-.5:.5)&&te>.3; if((fl&1024)==0&&!rib&&!st&&hc<.13&&B.x>1.2&&X3_.x<.5) h.x*=.62;
 if(bt_>0&&!st&&!at_){ float t9=yc+h.y; if(rib){ if(bt_>1) w_=false; } else { if(bt_==1) h.x=min(h.x*1.42,bw*.5-.20); else if(bt_==2) h.x=max(.30,h.x*.60); else if(bt_==3) h=vec2(max(.28,h.x*.40),min(h.y,.32)); else if(bt_==4) w_=false; else if(bt_==5||bt_==6){ float f0=.10; h=vec2(bt_==5?min(.82,bw*.5-.25):.48,.5*(max(t9,2.12)-f0)); } yc=(bt_==5||bt_==6?max(t9,2.12):t9)-h.y; } }
 if((fl&512)!=0&&!rib&&nb>1.5&&!at_&&X3_.x<.5) w_=w_&&mod(bi+floor(sd*7.),2.)<.5;
 if(st){ h=vec2(min(h.x,.55),min(h.y*1.15,1.)); float y2=y-gh-fh*.5; k2=floor(y2/fh); v_=y2-k2*fh; w_=k2>-.5&&k2<nl-1.5; yc=fh*.5; }
 if((fl&4096)!=0&&!gr&&!st&&w_){ bool a_=(cm_&1)==1&&s<max(bw,C.z+.15),b_=(cm_&2)==2&&s>L-max(bw,C.z+.15); if(a_||b_){ cr_=true; h.x=C.z*.5; x=a_?s-h.x:s-L+h.x; } } // a window round the corner of the house
 if(gr){ w_=false; if(H_>2.15&&!st){ w_=true; v_=y-gb; h=vec2(rib?bw*.4:h.x,min(.65,H_*.22)); yc=clamp(H_*.56,1.4,2.2); rib=false; k2=-1.; } else if(H_>.70&&!rib&&mt!=2){ w_=mod(bi,2.)<.5; v_=y-gb; h=vec2(.40,.16); yc=min(H_,1.1)-.30; k2=-1.; pt=5.; } }
 if(door>0.&&k2<.5&&abs((bi+.5)*bw-door)<h.x+.95) w_=w_&&y-v_+yc-h.y>gb+DL_+2.55;
 bool sw_=X4_.z>.01&&nl>1.5; if(sw_&&!rib&&abs((bi+.5)*bw-X4_.y)<(gz_?bw*.5:h.x)+X4_.z+.12){ w_=false; gz_=false; }
 if(gz_&&k2>-.5&&k2<nl-.5&&te>.2){ // a stack of glazed balconies: parapet, sliding panes, edge of the slab above
  w_=false; float pb=1.02,hi=min(fh,te+v_)-.20,ux=bw*.5-abs(x),np_=max(2.,floor(bw/.82+.5)),pw=bw/np_,mx=(fract((x+bw*.5)/pw+.5)-.5)*pw; wn*=.3; ro=.6;
  if(ux<.07) c=c2_*.8; else if(v_<pb) c=c2_*(v_<.13?.62:1.)*(1.-.18*cl_((fract(v_/.15)-.5)*.15,.02,aw.y))*mix(.86,1.,smoothstep(.0,.12,ux)); else if(v_>hi) c=c2_*(v_>hi+.08?.92:.5); else { float m=max(cl_(mx,.020,aw.x),max(cl_(v_-pb,.045,aw.y),cl_(v_-hi,.03,aw.y))); g=1.-m; c=vec3(.40,.41,.42); q_=vec2(x,v_-.5*(pb+hi)); h_=vec2(bw*.5,.5*(hi-pb)); id=h1(bi*3.17+k2*13.7+sd*91.); if(g>.5&&X9_.x>.5) BG_=1.; } }
 if(O_){ if(!ev&&X9_.x>.5) w_=w_&&tp+GS_*((bi+.5)*bw-s)-abs(GS_)*h.x>y-v_+yc+h.y+.25; // no window that the slope of the gable would cut
 if(X9_.x>.5&&y-v_+yc-h.y<mix(GE_.x,GE_.y,(bi+.5)*bw/L)+.1) w_=false; // nor one in the ground
 if(X10_.x>0.&&abs((bi+.5)*bw-dp_)<X10_.y*.5+(rib?bw*.5:h.x)+.1&&y-v_+yc-h.y<gb+dh_+.3) w_=false; }
 if((fl&262144)!=0&&w_&&!gr&&!st&&bt_!=5&&bt_!=3&&bt_!=6&&v_<yc-h.y&&abs(x)<h.x+.07){ c=rgb_(X9_.z)*(.88+.20*h1(floor(x/.12)*3.1+sd))*(1.-.42*cl_((fract(x/.12)-.5)*.12,.008,aw.x)*(1.-smoothstep(.02,.05,px))); wn=vec3(0.); }
 if(w_&&!rib){ float ud=yc-h.y-v_,ax=abs(x),nz=texture2D(tW,vec2(s*1.7+sd*5.,k2*.31+.1*ud)).b;
  if(ud>0.){
   // Rain drips from both ends of the sill. Keep a softer patch under
   // its middle and let thin trails disappear as they become subpixel.
   float drip=(1.-smoothstep(.0,.08+.09*nz,abs(ax-h.x-.04)))*(1.-smoothstep(.0,.5+1.7*nz,ud));
   float damp=step(ax,h.x)*(1.-smoothstep(.05,1.2,ud))*.55*nz;
   float exposure=.4+1.2*h1(bi*7.7+k2*3.1+sd*19.);
   c*=1.-(mt==2?.04+.045*wo_:(.05+.19*wo_)*exposure)*max(drip*(1.-smoothstep(.07,.31,px)),damp);
  }
  if(!gr&&mt!=2&&(fl&12)==0){ vec2 vq=vec2(x-(h1(sd*83.)<.5?-1.:1.)*(h.x+.28),v_-yc-h.y+.10); float vg=bx(vq,vec2(.07,.07),aw*.5+.004)*step(h.x+.45,bw*.5); c=mix(c,mix(c*.45,vec3(.30),.3)*(.75+.25*step(.5,fract(vq.y*42.))),vg); } } // the little grille of the ventilation
 if((fl&131072)!=0&&!gr){ float c_=bw/max(2.,floor(bw/1.25+.5)); c=mix(c,fr*.95,cl_((fract((x+bw*.5)/c_+.5)-.5)*c_,.13,aw.x)); } if(gn_) w_=false; // upright fins before the whole front (Hämeenkatu 16)
 if(w_){ vec2 q=vec2(x,v_-yc),e=h-abs(q); float ed=rib?1.:clamp(e.x/aw.x+.5,0.,1.),cv=ed*clamp(e.y/aw.y+.5,0.,1.); cv=mix(cv,min(1.,4.*h.x*h.y/(bw*fh)),gr?0.:far_);
  if(cv<.999){ if((fl&8)!=0&&!gr&&!st){ float o=mt==2?.10:.13; if(-e.x<o&&-e.y<o+(q.y>0.&&mt!=2?.08:0.)){ c=mix(c,lt=mt==2?fr*.95:lt,1.-far_)*(q.y>h.y+.15?1.08:1.); wn*=.4; } else if(-e.x<o&&q.y<0.&&-e.y<o+.05) c*=.75; }
   if(e.x>-.06&&q.y<-h.y&&q.y>-h.y-.13&&!gr) { if(q.y>-h.y-.055) c=mix(c,vec3(.34,.34,.33),1.-far_); else { c*=.82; if(gL.z>0.) gSh=max(gSh,1.-far_); } } } // tin sill and its shadow
  if(cv>.001){ float dp=dp0*(cr_?.3:1.)*(1.-smoothstep(60.,110.,dist)),gg=0.; vec2 p=q-pr*dp,b=h-abs(p); vec3 f_; if((b.x<0.&&!rib)||b.y<0.){ f_=p.y<-h.y?vec3(.42,.42,.41):(ba?bc:(fl&65536)!=0||tl_?fr*.9:mt==1?mix(col,vec3(.35),.2):col)*(p.y>h.y?.42:.78); gSh=p.y>h.y?1.:p.y<-h.y?0.:(gL.x*p.x>0.?1.:.2); }
   else { vec2 so=p+dp0*min(abs(sl_),vec2(4.))*sign(sl_),sb=smoothstep(-aw-.004,aw+.004,h-abs(so)); gSh=gL.z>0.?1.-(rib?sb.y:sb.x*sb.y):gSh; float w=h.x,o=rib?1.:cl_(b.x,.06,aw.x),m=0.,mo=9.; o=max(o*(rib?0.:1.),cl_(b.y,.06,aw.y)); float sg=h1(sd*61.)<.5?-1.:1.;
    if(rib){ float np=max(2.,floor(bw/1.25+.5)),c_=bw/np; m=cl_((fract((p.x+bw*.5)/c_+.5)-.5)*c_,(fl&131072)!=0?.13:.030,aw.x); m=max(m,cl_(p.y-h.y*.45,.02,aw.y)*step(.5,h1(sd*5.))); }
    else if(w>.36){ if(pt<.5||pt>4.5){ float mx=sg*(w-min(.52,w*.62)); mo=sg*(p.x-mx); m=cl_(p.x-mx,pt>4.5?.035:.055,aw.x); if(pt<.5&&w>.6&&sg*(p.x-mx)>0.) m=max(m,max(cl_(sg*(p.x-mx)-.085,.018,aw.x),max(cl_(b.x-.085,.018,aw.x),cl_(b.y-.085,.018,aw.y)))*.75); }
     else if(pt<1.5) m=w>.6?cl_((fract(p.x/w*1.5)-.5)*0.+abs(p.x)-w/3.,.048,aw.x):cl_(p.x,.045,aw.x);
     else if(pt<2.5) m=max(cl_(p.x,.045,aw.x),cl_(p.y-h.y*.36,.04,aw.y));
     else if(pt<3.5) m=max(cl_(p.x,.050,aw.x),cl_(p.y+h.y*.46,.030,aw.y));
     else m=max(cl_(p.x,.050,aw.x),max(cl_(p.y-h.y*.40,.032,aw.y),cl_(p.y+h.y*.27,.018,aw.y))); }
    float fm=max(o,m); fm=mix(fm,.26,far_); gg=1.-fm; f_=min(fr*1.12,vec3(.92))*(.78+.22*smoothstep(-.02,.16,b.y+(p.y<0.?1.:0.)))*(.94+.06*step(.045,min(b.x,b.y))); if(!gr&&pt<.5&&w>.6&&mo>.05&&mo<8.&&o<.5&&far_<.5&&h1(bi*9.1+k2*5.3+sd*77.)<.08){ gg=0.; float e_=w-abs(p.x); f_=e_<.20&&e_>.06?fr*(e_<.10||abs(p.y)>h.y-.12?.72:.20):vec3(.020,.022,.025)*(.7+.6*smoothstep(-h.y,h.y,-p.y)); } /* here and there the narrow sash stands open */  q_=p; h_=h; id=h1(bi*3.17+k2*13.7+sd*91.); }
   // The inner bevel turns into the window. Fade its narrow highlight
   // before a pixel is wide enough to cross both the bead and the gasket.
   vec2 bevel=vec2(0.);
   if(px<.045 && gg<1.){
    vec2 inset=vec2(rib?1.:b.x,b.y);
    float edge=min(inset.x,inset.y),fade=1.-smoothstep(.012,.045,px);
    bevel=(inset.x<inset.y?vec2(-sign(p.x),0.):vec2(0.,-sign(p.y)))*cl_(edge-.045,.010,px)*.66*fade;
    f_*=1.-.52*cl_(edge-.058,.006,px)*fade;
   }
   g=cv*gg; c=(c*(1.-cv)+f_*cv*(1.-gg))/max(1.-g,.002); wn=wn*(1.-cv)+vec3(bevel,0.)*cv; ro=mix(ro,.35,cv); } }
 if(bt_==5&&w_&&!gr&&v_>.02&&v_<1.13&&abs(x)<h.x+.12){ bool gl9=(b4_&2)!=0; float rb=max(cl_(v_-1.08,.028,aw.y),gl9?0.:max(cl_(v_-.12,.018,aw.y),cl_((fract(x/.11)-.5)*.11,.010,aw.x))); vec3 rc=(b4_&4)!=0?vec3(.55,.55,.53):vec3(.045,.047,.05); if(gl9&&v_>.1&&rb<.5){ rb=max(rb,.42); rc=vec3(.20,.235,.235); } if(gL.z>0.&&!gl9) gSh=max(gSh,cl_((fract((x-.12*sl_.x)/.11)-.5)*.11,.012,aw.x)*.5); float g9=g*(1.-rb); c=(c*(1.-g)*(1.-rb)+rc*rb)/max(1.-g9,.002); g=g9; }
 if(sw_&&!gr||sw_&&y>gb+DL_+2.9){ float x9=s-X4_.y,w9=X4_.z,y9=y-gb-DL_-2.95,t9=te-.55; if(abs(x9)<w9&&y9>0.&&t9>0.){ float p9=x9-pr.x*dp0*.8,b9=w9-abs(p9); if(b9<0.){ c=col*.7; g=0.; gSh=gL.x*p9>0.?1.:.2; } else { float hh=fh*.5,v9=(fract((y-gh)/hh)-.5)*hh; bool sp9=(b4_&8)!=0&&fract((y-gh)/fh)<.30; float m9=max(max(cl_(b9,.07,aw.x),cl_(p9,.026,aw.x)*step(.62,w9)),max(cl_(v9,.030,aw.y),max(cl_(y9,.06,aw.y),cl_(t9,.06,aw.y)))); m9=mix(m9,.22,far_); c=fr*.95; g=1.-m9; if(sp9&&m9<.5){ g=0.; c=rgb_(X4_.x)*.8; } float k9=floor((y-gh)/fh); q_=vec2(p9,y-gh-(k9+.5)*fh); h_=vec2(w9,.5*fh); id=h1(k9*13.7+sd*91.+4.1); if(g>.5) SG_=1.; } wn*=0.; ro=.4; } }
 if(O_&&X10_.x>0.&&abs(s-dp_)<X10_.y*.5+.07&&y>gb&&y<gb+dh_+.07){ float dx_=abs(s-dp_)-X10_.y*.5,dy_=y-gb; g=0.; ro=.5; wn=vec3(0.); gSh=0.; vec3 dc_=rgb_(X10_.w);
  if(dx_>-aw.x||dy_>dh_) c=mix(fr,vec3(lum_(fr)),.2)*.95; else { c=dc_*(1.-.35*cl_((fract(dy_/.5)-.5)*.5,.010,aw.y)); if(dh_>2.6&&abs(dy_-1.65)<.17) c=mix(c,vec3(.05,.06,.07),bx(vec2((fract((s-dp_)/.9)-.5)*.9,dy_-1.65),vec2(.32,.15),aw+.01)); if(gL.z>0.&&dh_-dy_<.12*max(sl_.y,0.)) gSh=1.; } } // garage and loading doors
 // eaves: tin edge, shadow line; a profiled cornice on the older houses
 if(ev&&gL.z>0.&&mt!=4){ float ed_=((fl&4)!=0?.5:.36)*max(sl_.y,0.)+.08; gSh=max(gSh,smoothstep(min(ed_,3.)+aw.y+.02,min(ed_,3.)-aw.y-.02,te)); }
 if(ev&&te<.95){ vec3 tn=tin_(re); if((fl&4)!=0){ if(te<.68&&te>=.10){ g=0.; c=(mt==1?fr:lt)*(te<.34?1.:te<.40?.45:te<.54?.92:te<.58?.5:.85); wn=vec3(0.); } else if(te>=.68) c*=mix(.60,1.,smoothstep(.68,.95,te)); } else if(te>=.10) c*=mix(.42,1.,smoothstep(.13,.42,te)); if(te<.10){ g=0.; c=tn; ro=.45; wn=vec3(0.); } }
 return c; }
vec2 rel(float a,float b,float c){ vec2 d=vec2(a-b,a-c); return clamp(sign(d)*max(abs(d)-.03,0.)*1.1,-.4,.4); }
vec3 ware(float e){ float b=.75+.5*fract(e*37.); return b*(e<.20?vec3(.52,.51,.48):e<.36?vec3(.045,.045,.05):e<.50?vec3(.27,.18,.11):e<.59?vec3(.36,.035,.03):e<.67?vec3(.48,.33,.07):e<.76?vec3(.04,.09,.24):e<.83?vec3(.05,.15,.07):e<.95?vec3(.21,.21,.22):vec3(.42,.15,.04)); } // colours of goods
float ln_(float d,float w,float a){ return 1.-smoothstep(w-a*.5,w+a*.5+.002,abs(d)); }
float bars(vec2 q,vec2 h,vec2 aw,float k){ float b=0.; if(h.x>.42) b=ln_(h.x>1.1?(fract(q.x/h.x*1.5+.5)-.5)*h.x/1.5:q.x,k>.5?.02:.03,aw.x); if(k>.5) b=max(b,ln_((fract(q.y/.58)-.5)*.58,.018,aw.y)); else if(h.y>.62) b=max(b,ln_(q.y-h.y*.38,.028,aw.y)); return max(b,1.-smoothstep(.035,.055+aw.x,min(h.x-abs(q.x),h.y-abs(q.y)))); }
// goods of the trades of housetable.js: 9 carpets, 10 flowers, 11 bicycles, 12 furniture, 13 jewellery, 14 electronics
vec3 rug_(vec2 m,vec2 h,float e){ vec3 a=ware(fract(e*7.))+.02,b=ware(fract(e*13.+.3))*1.2+.05,k=ware(fract(e*29.+.6))*1.1+.02; vec2 q=h-abs(m); float d=min(q.x,q.y); vec3 c=d<.05?k:d<.09?b:d<.16?a*.6:a; if(d>.16){ c=mix(c,b,step(.55,fract((abs(m.x)*2.4+abs(m.y)*1.7)*1.6))*.8); c=mix(c,k,step(length(m*vec2(1.,.6)),.17)); } return c; }
float bike_(vec2 m){ vec2 a=vec2(abs(m.x)-.52,m.y-.34); float r=length(a),o=max(ln_(r-.32,.022,.012),ln_(r,.04,.01)); vec2 p=m; float f=max(ln_((p.y-.34)-(p.x+.52)*1.05,.022,.012)*step(-.52,p.x)*step(p.x,-.16),max(ln_(p.y-.76,.02,.012)*step(abs(p.x+.0),.36),max(ln_(p.x+.10+(p.y-.34)*.22,.02,.012)*step(.30,p.y)*step(p.y,.92),ln_((p.y-.34)-(p.x+.10)*.92,.02,.012)*step(-.10,p.x)*step(p.x,.36)))); f=max(f,max(ln_((p.x-.52)+(p.y-.34)*.30,.02,.012)*step(.34,p.y)*step(p.y,.98),max(ln_(p.y-.98,.02,.01)*step(abs(p.x-.36),.12),ln_(p.y-.93,.03,.01)*step(abs(p.x+.24),.13)))); return max(o,f); }
vec3 wallk_(int kd,vec2 p,float ss,float fa,vec3 ac){ vec3 c=ac;
 if(kd==9){ vec2 m=vec2((fract(p.x/1.5)-.5)*1.5,p.y-1.35),h=vec2(.64,1.12); float e=h1(floor(p.x/1.5)*3.7+ss*11.); if(abs(m.x)<h.x&&abs(m.y)<h.y) c=mix(rug_(m,h,e),ware(fract(e*7.))*.8+.05,fa); }
 else if(kd==10&&p.y<2.1){ vec2 q=vec2(p.x/.30,p.y/.52),i=floor(q),f=fract(q); float e=h2(i+ss*9.),lf=h2(floor(p*45.)),b=length((f-vec2(.5,.58))/vec2(.44,.36)); vec3 fl_=e<.3?vec3(.55,.05,.10):e<.5?vec3(.62,.42,.05):e<.7?vec3(.60,.55,.56):e<.85?vec3(.42,.10,.35):vec3(.07,.15,.03); c=ac*.45; if(b<.8+.3*lf) c=mix(vec3(.03,.08,.015)*(.6+.9*lf),fl_,step(.60,lf)*step(.42,f.y)); if(f.y<.28&&abs(f.x-.5)<.24) c=vec3(.30,.14,.08)*(.7+.5*fract(e*9.)); if(f.y>.94) c=vec3(.42,.36,.27); }
 else if(kd==11){ vec2 i=floor(vec2(p.x/1.9,p.y/1.15)),m=vec2((fract(p.x/1.9)-.5)*1.9,(fract(p.y/1.15))*1.15-.06); c=mix(ac,ware(h1(i.x*3.3+i.y*7.1+ss))*1.1,step(p.y,2.3)*bike_(m)*(1.-fa)); }
 else if(kd==13&&p.y<2.2&&p.y>.7){ vec2 q=vec2(p.x/.62,(p.y-.7)/.5),f=fract(q); c=bx(f-.5,vec2(.46,.44),vec2(.01))*vec3(.045,.05,.085)+.02; vec2 g_=fract(f*vec2(6.,4.))-.5; c=mix(c,vec3(.62,.48,.20),step(length(g_),.22)*step(.35,h2(floor(q*vec2(6.,4.))+ss))*(1.-fa)); if(f.y<.06||f.x<.04) c=vec3(.40,.36,.30); }
 else if(kd==14&&p.y<2.3&&p.y>.6){ vec2 q=vec2(p.x/1.15,(p.y-.6)/.85),f=fract(q); float e=h2(floor(q)+ss*5.); c=ac*.5; if(abs(f.x-.5)<.44&&abs(f.y-.5)<.40) c=abs(f.x-.5)<.42&&abs(f.y-.5)<.375?mix(vec3(.05,.16,.42),e<.5?vec3(.55,.30,.12):vec3(.12,.40,.20),smoothstep(.2,.8,f.y+.3*sin(f.x*6.+e*20.)))*1.2:vec3(.01); }
 return c; }
vec3 front_(float s,float h,float H,float L,float tr3,float tr4,vec4 a,vec3 col,vec3 gw,vec2 pr,vec2 aw,float px,float far,out float g,out vec3 pe,out float ro,out vec3 wn){
 int st=int(a.w),ma=st>>2; a.w=fract(a.w); bool arch=(st&1)==1,thick=(st&2)==2,band=!arch&&!thick;
 float nb=a.y,bw=L/nb,bi=clamp(floor(s/bw),0.,nb-1.),si=floor(bi/a.z),ss=h1(a.w*91.3+si*7.13),q1=h1(ss*31.7+.1),q2=h1(ss*57.1+.3),q3=h1(ss*83.9+.7),q4=h1(ss*23.3+.9),hs=h1(a.w*17.3+.2),h2_=h1(a.w*41.7+.4);
 float b0=si*a.z,b1=min(nb,b0+a.z),x=s-(bi+.5)*bw,pw=arch?max(.35,bw*.5-1.25):thick?bw*mix(.17,.22,hs):mix(.13,.36,hs)+(ma==2?.22:0.),gt=clamp(H-1.,2.4,thick?5.6:H>5.?4.5:3.3),pl=thick?(H>6.5?1.9:.85):q1<.35?.10:q1<.75?.42:.66,hw=bw*.5-pw,dw=1.06; bool db=bi==b0+floor(q2*(b1-b0)*.999); float dx=(hw-dw*.5-.04)*(q3<.5?-1.:1.),tr=arch?gt-hw:q4<.6||gt>3.4?2.28:9.,ah=arch?gt-hw+sqrt(max(0.,hw*hw-x*x)):gt;
 vec3 fr=q4<.34?vec3(.035,.037,.04):q4<.52?vec3(.62,.61,.58):q4<.68?vec3(.11,.065,.035):q4<.8?vec3(.23,.11,.045):q4<.9?vec3(.03,.075,.055):vec3(.33,.34,.35);
 float q5=h2_<.7?fract(hs*7.13):q3; vec3 fs_=q5>.45&&q5<.62?vec3(.045,.045,.05):q5>.62&&q5<.76?vec3(.12,.035,.03):q5<.3?fr*1.1+.01:q5<.55?col*.9:q5<.84?vec3(.60,.59,.56):q5<.88?vec3(.24,.03,.03):q5<.93?vec3(.03,.07,.16):q5<.97?vec3(.05,.13,.08):vec3(.05);
 int wl=h2_<.42?L_PLASTER:h2_<.72?L_GRANITE_ASHLAR:L_CONCRETE; vec3 wc=h2_<.42?col:h2_<.57?vec3(.34,.33,.32):h2_<.72?vec3(.13,.115,.11):h2_<.86?col*.62:vec3(.075,.078,.08); if(gw.x>=0.){ wc=gw; wl=ma==1?L_PLASTER:ma==2?L_GRANITE_ASHLAR:ma==3?L_RED_BRICK:L_CONCRETE; } vec2 m_=vec2(s,h); vec4 d=pd(m_,wl),n_=pn(m_,wl); vec3 wall=wc*mix(vec3(1.),d.rgb/LM[wl],h2_>.57&&h2_<.72?.5:.85)*mix(1.,n_.w,.7); ro=h2_>.57&&h2_<.72?.32:d.a; wn=vec3(n_.xy*.7,0.); g=0.; pe=vec3(0.);
 bool dz=db&&abs(x-dx)<dw*.5; float bo=dz?.03:pl; vec3 c=wall; float W=(b1-b0)*bw*.5,open_=step(.13,h1(ss*11.9))*uNight; vec3 lc=q2<.45?vec3(1.,.80,.56):q2<.8?vec3(1.,.90,.74):vec3(1.,.96,.89);
 if(h<(dz?.03:pl)){ vec4 e=pd(m_*1.3,L_CONCRETE); c=mix(wc*.55,vec3(.10,.095,.09),.6)*(.7+.6*lum_(e.rgb)/lum_(LM[L_CONCRETE])*.5); ro=.6; wn*=.4; if(abs(x)<hw) c=mix(c,vec3(.33,.33,.32),ln_(h-pl,.05,aw.y)); }
 if(band&&h>gt&&h<gt+.86&&abs(s-(b0+b1)*.5*bw)<W-pw*.5){ float t_=(h-gt)/.86; c=fs_*(1.+.12*smoothstep(.9,1.,t_)); c*=1.-.55*ln_(h-gt-.03,.03,aw.y); c=mix(c,fs_*1.5+.02,ln_(h-gt-.84,.02,aw.y)); ro=.45; wn=vec3(0.); }
 if(band&&h>gt+.86) c*=1.-.35*smoothstep(.10,.0,h-gt-.86);
 if(arch){ vec2 e=vec2(x,h-gt+hw); float r_=length(e)-hw; if(e.y>0.&&r_>0.&&r_<.36){ c=wall*(1.02+.16*h1(floor(atan(e.x,e.y)*4.6+.5)+a.w*7.)); c*=1.-.45*max(ln_((fract(atan(e.x,e.y)*4.6)-.5)*.3,.012,aw.x),ln_(r_-.36,.014,aw.y)); } }
 if(gw.x>=0.&&H-h<.34&&H>3.9){ float e=H-h; c=wall*(e<.20?1.12:.62+.38*smoothstep(.20,.34,e)); c*=1.-.4*ln_(e-.10,.012,aw.y); wn*=.4; }
 if(h>gt+.9&&gw.x<0.){ vec4 e=pd(m_,L_PLASTER),f=pn(m_,L_PLASTER); c=mix(col*mix(vec3(1.),e.rgb/LM[L_PLASTER],.8)*mix(1.,f.w,.7),c,ln_(h-gt-.9,.12,aw.y)*.6); wn=vec3(f.xy*.6,0.); ro=e.a; }
 if(abs(x)<hw&&h>bo&&h<ah){ wn=vec3(0.); ro=.4; vec2 p=vec2(x,h)-pr*.15; float pb=db&&abs(p.x-dx)<dw*.5?.03:pl;
  float ap=arch?gt-hw+sqrt(max(0.,hw*hw-p.x*p.x)):gt; if(abs(p.x)>hw||p.y>ap||p.y<pb){ c=p.y>ap?wall*.30:p.y<pb?vec3(.36,.355,.34):wall*.62; g=0.; }
  else { bool dp=db&&abs(p.x-dx)<dw*.5; float fm=max(max(ln_(hw-abs(p.x),.055,aw.x),ln_(ap-p.y,.06,aw.y)),ln_(p.y-pb,.06,aw.y)),np=max(1.,floor(2.*hw/(1.5+q1)+.5)),pc=2.*hw/np; fm=max(fm,ln_(p.y-tr,.03,aw.y));
   if(!db) fm=max(fm,ln_((fract((p.x+hw)/pc+.5)-.5)*pc,.028,aw.x)*step(1.5,np)); else fm=max(fm,ln_(abs(p.x-dx)-dw*.5,.045,aw.x)); float hd=0.;
   if(dp){ vec2 e=vec2(dw*.5-abs(p.x-dx),min(p.y,2.12)); fm=max(fm,max(ln_(e.x-.05,.075,aw.x),max(step(p.y,.24)*.9,ln_(p.y-2.16,.08,aw.y)))); float hx=p.x-dx-(q3<.5?1.:-1.)*(dw*.5-.17); hd=ln_(hx,.016,aw.x)*step(.85,p.y)*step(p.y,1.5); }
   // the room
   float sc=(b0+b1)*.5*bw,RH=gt+.3,D=4.5+4.*q1; vec3 ro_=vec3(p.x+(bi+.5)*bw-sc,p.y,0.),rd=normalize(vec3(-pr,-1.)); ro_.x=clamp(ro_.x,-W+.01,W-.01); vec3 bx_=vec3(rd.x>0.?W:-W,rd.y>0.?RH:.02,-D),t3=(bx_-ro_)/rd; float tt=min(min(t3.x,t3.y),t3.z); vec3 hp=ro_+rd*tt,rc,le=vec3(0.); float fd=-hp.z/D,fa=smoothstep(.08,.5,px);
   vec3 ac=q3<.25?vec3(.50,.47,.42):q3<.45?vec3(.62,.60,.56):q3<.6?vec3(.20,.27,.27):q3<.75?vec3(.42,.24,.16):q3<.88?vec3(.30,.33,.22):vec3(.13,.13,.14); int kd=int(q2*4.99); { int kc=si<7.5?(int(tr3+.5)>>(3*int(si+.5)))&7:0; if(kc>0) kd=kc==1?0:kc==2?1:kc==3?3:kc+1; if(si<7.5){ kc=(int(tr4+.5)>>(3*int(si+.5)))&7; if(kc>0) kd=8+kc; } } bool caf=kd==3||kd==4; if(kd==6||kd==7) ac=mix(ac,vec3(.62,.62,.60),.7); if(caf) ac=mix(ac*vec3(1.,.86,.72),vec3(.26,.18,.12),.55);
   if(tt==t3.y&&rd.y>0.){ rc=q4<.6?vec3(.42):vec3(.07); vec2 lp=vec2(hp.x/1.3+.5,hp.z/1.5+.3); vec2 lq=(fract(lp)-.5)*vec2(1.3,1.5); float lm=q1<.6?smoothstep(.12,.08,length(lq)):step(abs(lq.x),.05)*step(abs(lq.y),.6); le=vec3(mix(lm,q1<.6?.02:.06,fa))*5.; }
   else if(tt==t3.y){ rc=q4<.5?vec3(.27,.18,.11)*(.8+.4*h1(floor(hp.x*7.)+ss)):vec3(.36,.35,.33)*(.88+.12*step(.03,min(fract(hp.x/.6),fract(hp.z/.6)))); }
   else { float u=tt==t3.x?hp.z:hp.x; rc=ac; if(kd<3&&hp.y<2.25){ float cw_=kd==0?.17:.105; vec2 ce=vec2(floor(u/cw_),floor(hp.y/.40)),f_=vec2(fract(u/cw_),fract(hp.y/.40)); float e=h2(ce+ss*9.),bh=.45+.45*h2(ce.yx+ss*3.); vec3 pc_=ware(h1(floor(ce.x/(2.+floor(4.*h1(ce.y+ss))))*3.7+ce.y*11.3+ss*5.)); pc_*=.72+.4*sin(f_.x*3.1); pc_=mix(pc_,mix(vec3(.62,.60,.55),pc_.brg*1.4,step(.6,fract(e*13.))),.75*step(.3*bh,f_.y)*step(f_.y,.68*bh)*step(.35,fract(e*7.)));  vec3 sh=mix(ac*.35,pc_,step(f_.y,bh)*step(.08,f_.x)*step(.12,e)); sh=mix(sh,vec3(.5,.45,.38),step(.93,f_.y)); rc=mix(sh,ac*.6+.05,fa); } else if(kd==5&&hp.y<2.3){ float mq=(fract(u/1.5)-.5)*1.5; rc=mix(rc,vec3(.30,.34,.37)*(.6+.8*fract(hp.y*.7+u*.3)),bx(vec2(mq,hp.y-1.45),vec2(.36,.52),vec2(.015))); le+=vec3(1.,.95,.88)*2.2*bx(vec2(abs(mq)-.44,hp.y-1.45),vec2(.025,.46),vec2(.01))*(1.-fa); rc=mix(rc,vec3(.09,.07,.06),bx(vec2(mq,hp.y-.84),vec2(.52,.03),vec2(.01))); }
    else if(kd==6&&hp.y<1.78){ vec2 mq=vec2((fract(u/.74)-.5)*.74,(fract(hp.y/.89)-.5)*.89); float r_=length(mq-vec2(0.,-.03)); rc=vec3(.66,.67,.68)*(1.-.75*max(ln_(abs(mq.x)-.37,.012,.006),ln_(abs(mq.y)-.445,.012,.006))); rc=mix(rc,vec3(.30,.31,.32),step(r_,.25)); rc=mix(rc,mix(vec3(.05,.06,.075),ware(h2(floor(vec2(u/.74,hp.y/.89))+ss)),.45*step(mq.y,-.05)),step(r_,.195)); rc=mix(rc,vec3(.16,.17,.19),bx(mq-vec2(0.,.36),vec2(.33,.045),vec2(.006))); rc=mix(rc,vec3(.62)*.8,fa*.6); }
    else if(kd==7&&hp.y<2.15&&hp.y>.75){ vec2 mq=vec2((fract(u/.21)-.5)*.21,(fract(hp.y/.17)-.5)*.17); rc=vec3(.60,.60,.585)*(fract(hp.y/.17)<.10?.6:1.)*step(.02,abs(fract(u/1.26)-.5)*1.26+.0); float gz=max(ln_(length(vec2(abs(mq.x)-.037,mq.y)*vec2(1.,1.25))-.026,.007,.004),ln_(mq.y-.012,.005,.003)*step(abs(mq.x),.014)); rc=mix(rc,vec3(.05,.04,.04),gz*(1.-fa)); le+=vec3(.9)*.35*step(.86,fract((hp.y-.75)/.70)); }
    else if(kd>8&&kd!=12) rc=wallk_(kd,vec2(u,hp.y),ss,fa,ac);
    else if(tt!=t3.x&&kd>2){ float pq=bx(vec2((fract(hp.x/2.1)-.5)*2.1,hp.y-1.6),vec2(.45,.36),vec2(.02)); rc=mix(rc,ware(h1(floor(hp.x/2.1)*7.1+ss)),pq); if(hp.y<1.05&&caf) rc=mix(vec3(.20,.12,.07),ac*.5,q4); if(caf&&hp.y>1.25&&hp.y<2.2&&hp.x<0.){ vec2 b_=vec2(fract(hp.x/.095)-.5,fract(hp.y/.42)); float bt=step(abs(b_.x),b_.y<.5?.36:.14)*step(b_.y,.78)*step(.2,h2(floor(vec2(hp.x/.095,hp.y/.42)))); rc=mix(vec3(.10,.075,.055),mix(vec3(.05,.10,.04),vec3(.34,.20,.07),h1(floor(hp.x/.095)*3.3+ss)),bt*(1.-fa)); rc=mix(rc,vec3(.30,.20,.12),step(.93,b_.y)); } } }
   rc*=mix(1.1,.62,fd)*(.72+.4*smoothstep(0.,RH,hp.y));
   for(int k=1;k>=0;k--){ float zz=k==1?1.9+1.2*q3:.42; if(zz>D-.5) continue; vec3 q=ro_+rd*(zz/-rd.z); if(abs(q.x)>W-.12||q.y<0.||q.y>RH) continue; float cw=k==1?(kd==0?1.3:kd<3?1.7:kd==8?2.3:kd==11?1.95:kd==12?2.2:1.5):kd==8?1.7:kd==11?2.3:kd==12?1.4:kd==7?.9:.62+.25*q4,cx=q.x/cw+ss*5.,ci=floor(cx),e=h1(ci*3.17+ss*37.+float(k)*5.),e2=h1(e*53.+.3); float lx=(cx-ci-.5)*cw; vec3 oc=ware(h1(e*7.1)); float on=0.;
    if(k==1){ if(e<.18) continue; if(kd==0){ float st_=floor(lx/.075); on=step(abs(lx),.52)*step(.5+.25*h1(st_+e),q.y)*step(q.y,1.45); oc=ware(h1(floor(st_/3.)*3.3+e*9.))*(.7+.3*sin(lx*84.)); on=max(on,step(abs(lx),.56)*ln_(q.y-1.5,.02,.01)); }
     else if(kd<3){ float lv=floor(q.y/.36),st_=floor(lx/.14); on=step(abs(lx),.7)*step(q.y,1.42); oc=ware(h1(floor(st_/2.)+lv*3.3+e*9.))*(fract(q.y/.36)>.88?1.5:1.)*(fract(lx/.14)<.08?.5:1.); }
     else if(kd==5){ on=max(step(abs(lx),.27)*step(.42,q.y)*step(q.y,.60),max(step(abs(lx),.24)*step(.60,q.y)*step(q.y,1.12),step(abs(lx),.035)*step(q.y,.42))); oc=vec3(.045,.042,.042); }
     else if(kd==6) on=0.;
     else if(kd==7){ on=step(abs(lx),.60)*step(q.y,.95); oc=mix(vec3(.60,.60,.585),vec3(.36,.24,.14),step(.5,q4))*(q.y>.90?1.2:1.); }
     else if(kd==9){ float st_=floor(lx/.17); on=step(abs(lx),.60)*step(q.y,1.25+.7*h1(st_*3.1+e*9.)); oc=(ware(h1(st_*5.3+e*17.))+.03)*(.5+.5*cos((fract(lx/.17)-.5)*2.9)); }
     else if(kd==10){ float lf=h2(floor(q.xy*38.)+ci); on=max(step(abs(lx),.62)*step(q.y,.74),step(length(vec2((fract(lx/.42+.5)-.5)*.42,q.y-1.02)/vec2(.21,.27)),.75+.35*lf)*step(abs(lx),.62)); vec3 fl_=ware(h1(floor(lx/.42+.5)*3.3+e*7.)); oc=q.y<.74?vec3(.36,.26,.16):mix(vec3(.03,.075,.015),fl_*1.5+vec3(.10,.02,.05),step(.55,lf)*step(.95,q.y)); }
     else if(kd==11) { on=bike_(vec2(lx,q.y-.02)); oc=ware(e2)*1.1+.01; }
     else if(kd==12){ if(e2<.6){ on=max(step(abs(lx),.90)*step(.12,q.y)*step(q.y,.46),max(step(abs(lx),.90)*step(.46,q.y)*step(q.y,.86),step(abs(abs(lx)-.86),.10)*step(.10,q.y)*step(q.y,.64))); oc=(ware(h1(e*13.))*.8+.05)*(q.y<.46?1.15:.85)*(abs(fract(lx/.6+.5)-.5)<.02?.5:1.); } else { float pd_=length((vec2(lx-.5,q.y-1.5))/vec2(.24,.17)); on=max(step(abs(lx-.5),.015)*step(q.y,1.5),max(step(pd_,1.),max(step(abs(lx+.2),.5)*ln_(q.y-.74,.03,.01),step(abs(abs(lx+.2)-.44),.025)*step(q.y,.74)))); oc=pd_<1.?vec3(.62,.55,.42):vec3(.24,.14,.07); le=max(le,lc*1.6*step(pd_,1.)*(1.-fa)); } }
     else if(kd==13){ on=step(abs(lx),.66)*step(q.y,1.02); oc=q.y>.72?vec3(.10,.12,.14)+vec3(.5,.42,.22)*step(.8,h2(floor(vec2(lx,q.y)*30.))):vec3(.20,.12,.07); }
     else if(kd==14){ on=max(step(abs(lx),.62)*step(q.y,.82),step(abs(lx),.5)*step(.82,q.y)*step(q.y,1.02)*step(.3,h1(floor(lx/.16)+e*7.))*step(abs(fract(lx/.16)-.5),.36)); oc=q.y<.82?vec3(.55,.55,.54):vec3(.03,.05,.08); }
     else if(kd==8){ on=max(step(abs(lx),.75)*ln_(q.y-.73,.02,.01),max(step(abs(abs(lx)-.7),.02)*step(q.y,.73),max(step(abs(lx+.2),.27)*step(.86,q.y)*step(q.y,1.20),step(abs(lx+.2),.03)*step(.73,q.y)*step(q.y,.87)))); on=max(on,step(abs(lx-.35),.23)*step(.45,q.y)*step(q.y,1.05)); oc=lx>.1?vec3(.10,.11,.13):q.y>.8?vec3(.03):vec3(.42,.38,.32); }
     else { on=step(abs(lx),.42)*ln_(q.y-.74,.02,.01)+step(abs(lx),.03)*step(q.y,.74)+step(abs(abs(lx)-.55),.17)*step(.42,q.y)*step(q.y,.85); on=min(on,1.); oc=vec3(.13,.08,.05); float pd_=length((q.xy-vec2(q.x-lx,1.95))/vec2(.17,.13)); le=max(le,lc*4.*smoothstep(1.1,.8,pd_)*(1.-fa)); on=max(on,ln_(lx,.006,.01)*step(2.08,q.y)); } }
    else if(kd==9){ float y0=pl+.08,bh=.16+.5*e2; on=step(abs(lx),.29)*step(q.y,y0+bh); oc=ware(h1(floor((q.y-y0)/.065)*3.7+e*11.))*(.7+.4*step(.18,fract((q.y-y0)/.065)))+.02; if(e>.7){ vec2 m=vec2(lx,q.y-1.25); if(abs(m.x)<.29&&abs(m.y)<.55){ on=1.; oc=rug_(m*1.6,vec2(.46,.88),e); } } }
    else if(kd==11){ on=step(.35,e)*bike_(vec2(lx,q.y-pl-.05)); oc=ware(h1(e*31.))*1.2+.01; }
    else if(kd==7){ float yy=q.y-pl-.06; on=step(yy,0.); oc=vec3(.55,.54,.52); vec2 m=vec2(lx,q.y-1.45); if(e>.45&&abs(m.x)<.30&&abs(m.y)<.42){ on=1.; vec2 k_=vec2(abs(m.x)-.115,m.y-.02); float gz=max(ln_(length(k_*vec2(1.,1.2))-.082,.020,.006),max(ln_(m.y-.045,.014,.006)*step(abs(m.x),.035),ln_(m.y-.05,.014,.006)*step(.19,abs(m.x))*step(abs(m.x),.26))); oc=mix(e2<.5?vec3(.62,.61,.58):vec3(.10,.22,.42),e2<.5?vec3(.03):vec3(.7),gz); if(m.y<-.30&&m.y>-.36&&abs(m.x)<.2) oc=e2<.5?vec3(.35,.05,.05):vec3(.7); } else if(yy>0.&&yy<.42&&e<.45){ vec2 k_=vec2(abs(lx)-.075,fract(yy/.14)*.14-.07); on=max(ln_(length(k_*vec2(1.,1.25))-.05,.010,.005),step(abs(lx),.012)); oc=vec3(.04,.035,.035); } }
    else if(kd==8||kd==5||kd==10||kd==13){ float yy=q.y-pl-.06; if(kd==8||kd==10){ float lf=h2(floor(vec2(lx,yy)*vec2(26.,22.))+ci); on=max(step(abs(lx),.13)*step(yy,.26)*step(0.,yy),step(length((vec2(lx,yy-.62))/vec2(.30,.42)),.75+.35*lf)*step(.25,lf)); oc=yy<.26?vec3(.40,.39,.37):kd==10&&lf>.62&&yy>.55?vec3(.60,.10,.18):mix(vec3(.02,.05,.012),vec3(.08,.15,.035),lf); on*=step(kd==10?.12:.45,e); } else { on=step(yy,.0)+step(abs(lx),kd==5?.035+.05*e2:.05)*step(0.,yy)*step(yy,.12+.16*e2)*step(.25,e); on=min(on,1.); oc=yy<0.?vec3(.55,.54,.52):oc; } }
    else { if(q.y<pl+.1&&kd<3){ on=1.; oc=vec3(.42,.40,.37); } else if(kd<3&&e>.28){ float y0=pl+.1; if(kd==0&&e>.45){ float yy=q.y-y0; on=max(step(length((vec2(lx,yy-1.52))/vec2(.085,.12)),1.),max(step(abs(lx),mix(.12,.21,smoothstep(.8,1.3,yy)))*step(.62,yy)*step(yy,1.36),step(abs(lx),.11+.16*(1.-yy/.7)*e2)*step(.12,yy)*step(yy,.66))); vec3 cl=e2<.3?vec3(.035):e2<.5?vec3(.42,.36,.28):e2<.65?vec3(.05,.07,.14):e2<.8?vec3(.52,.51,.49):oc; oc=yy>1.38?vec3(.40,.37,.33):yy<.64?mix(vec3(.05,.055,.08),vec3(.20,.17,.13),step(.6,oc.r*1.6)):cl; } else { float bh=.18+.5*e2; on=step(abs(lx),.12+.13*oc.g)*step(q.y,y0+bh); if(q.y>y0+bh*.6) oc*=1.5; else oc=mix(oc,vec3(.62,.60,.55),step(abs(lx),.09)*step(abs(q.y-y0-bh*.34),.035+.05*e2)*.85); } } }
    oc*=.75+.5*smoothstep(.45,-.35,lx/cw)*(.6+.4*sin(q.y*9.+e*6.)); on*=1.-fa*.8; rc=mix(rc,oc*(1.05-.3*zz/D)*(k==0?1.+1.5*(1.-uNight):1.),on); le*=1.-on; }
   rc=mix(vec3(lum_(rc)),rc,.68); rc*=.55+.55*rc; vec3 E=rc*mix(mix(vec3(1.),lc,.5),lc,uNight)*mix(caf?.85:.62,(caf?1.15:1.45)*(.75+.5*q3),uNight)*mix(1.,mix(.05,1.,open_),uNight)+le*lc*mix(.35,1.,uNight)*mix(1.,open_,uNight);
   E=mix(E,vec3(.36)*lc*mix(.42,1.3*max(open_,.05),uNight),far); g=(1.-fm)*(1.-hd); c=mix(fr,vec3(.55),hd);
   // Sealed glass against the frame, with the reveal darkening the first few
   // centimetres. The material of the rail follows the existing frame colour.
   if(px<.08){
    float fade=1.-smoothstep(.025,.08,px),side=hw-abs(p.x),base=min(ap-p.y,p.y-pb),edge=min(side,base);
    float rubber=cl_(edge-.060,.009,px)*fade;
    float bead=cl_(edge-.042,.011,px)*fade;
    E*=1.-.44*(1.-smoothstep(.05,.18,edge))*fade;
    vec2 slope=side<base?vec2(-sign(p.x),0.):vec2(0.,p.y-pb<ap-p.y?1.:-1.);
    wn.xy+=slope*bead*.72;
    bool wood=q4>=.52&&q4<.8;
    c*=1.+(wood?.26:.10)*(d.a-.5)+.20*bead;
    c=mix(c,vec3(.014,.015,.016),rubber);
    ro=mix(wood?.54:.32,.66,rubber);
    g*=1.-rubber;
   }
   // paper on the glass
   float pi_=floor((p.x+hw)/pc),e_=h1(ss*19.+bi*3.3+pi_*7.7); if(!dp&&e_>.62&&(kd<9||e_<.80)){ vec2 pq=vec2(p.x+hw-(pi_+.5)*pc+(e_-.83)*1.2,p.y-1.45); if(e_<.80){ vec2 t_=vec2(pq.x+.17,.24-pq.y); float rw=floor(t_.y/.058),cl=floor(t_.x/.017),in_=step(0.,t_.x)*step(t_.x,.34)*step(0.,t_.y)*step(rw,6.5),wr=rw<.5?step(t_.x,.26):step(t_.x,.09+.03*h1(rw+ss))+step(.19,t_.x),ink=mix(step(.38,h2(vec2(cl,rw)+floor(e_*900.)))*step(.22,fract(t_.y/.058))*step(fract(t_.y/.058),.78),.40,smoothstep(.006,.02,px)); float po=in_*wr*ink; c=mix(c,vec3(.74),po); pe+=vec3(.74)*.05*po*uNight; g*=1.-po; }
    else { vec2 hp_=vec2(.27+.10*fract(e_*57.),.40); float po=bx(pq,hp_,aw); vec2 n_2=pq/hp_; vec3 k1_=min(ware(fract(e_*91.))*1.7+.03,vec3(.75)),k2_=ware(fract(e_*173.))*1.5+.06; vec3 pc2=mix(k1_*(.85+.25*n_2.y),k2_,smoothstep(.02,.0,length(pq-vec2(.07*sin(e_*70.),-.05))-.17)); pc2=mix(pc2,vec3(.78),step(.62,n_2.y)*step(n_2.y,.80)*step(abs(n_2.x),.72)*mix(step(.3,h1(floor(pq.x/.035)+floor(e_*700.))),.6,smoothstep(.01,.03,px))); pc2=mix(pc2,vec3(.70,.68,.62),step(n_2.y,-.70)); c=mix(c,pc2,po); pe+=pc2*.14*po*uNight; g*=1.-po; } }
   if(q1>.86) { float fb=step(.75,p.y)*step(p.y,1.25)*g*.75; E=mix(E,E*.4+vec3(.10)*lc*max(uNight*open_,.5),fb); }
   pe+=E*g; } }
 return c; }
`
const FM = `
 int r_=int(vR+.5); vec4 a0=ft(r_,0),a1=ft(r_,1),a6=ft(r_,6),a7=ft(r_,7),a8=ft(r_,8); float s=vS.x,y=vW.y-a0.y,L=a0.x,tp=vS.y,sd=a6.w,dist=length(vW-uDetail)/${DISTANCE.facades.toFixed(2)},gh=a0.w,E=a0.z,gb=ft(r_,11).x,n=a1.x,fh=a1.y,ch=a1.z;
 bool gable=tp>500.; if(gable) tp-=1000.;
 vec2 gx_=dFdx(vec2(tp,s)),gy_=dFdy(vec2(tp,s)); vec3 N=gN,T=vec3(N.z,0.,-N.x),col=a6.rgb; vec2 sx=dFdx(vec2(s,vW.y)),sy=dFdy(vec2(s,vW.y)),aw=abs(sx)+abs(sy)+1e-4; float px=max(aw.x,aw.y),near=smoothstep(40.,8.,dist);
 { vec3 L_=(vec4(directionalLights[0].direction,0.)*viewMatrix).xyz; gL=vec3(dot(L_,T),L_.y,dot(L_,N)); }
 vec3 V=cameraPosition-vW,vt=vec3(dot(V,T),V.y,max(dot(V,N),.02*length(V))); vec2 pr=vt.xy/vt.z; float dirt=texture2D(tW,vec2(dot(vW.xz,vec2(.021,.019)),vW.y*.012)).a;
 vec3 snowA=vec3(.80,.835,.87)*(.94+.12*texture2D(tW,vW.xz*.13).a); bool blank=a7.x>.5,up=false,plain=false,shop=false,win=false,pf=false; vec3 pe=vec3(0.); vec4 a11=ft(r_,11),a13=ft(r_,13); bool dh=a13.x>.5&&!blank; int mt=int(a7.y+.5),fg=int(a7.w+.5);
 vec3 c=vec3(0.),wn=vec3(0.); float gl=0.,fk=0.,ro=.88,wid=0.,cv=0.,fx=0.,fy=0.; vec2 wq=vec2(0.),wh=vec2(.6,.9); int fi=-1; bool front=false;
#if defined(SURFACE_GRAIN) && !defined(REPLACE_SURFACES)
 float brickContrast = 0.;
#endif
 // 1. the photograph of this house
 if(a8.x>-.5){ vec4 a9=ft(r_,9),b0=ft(r_,10); fi=int(a8.x+.5); vec4 u=uFr[fi]; fx=a8.y*s+a8.z; fy=(y-a9.x)/a9.y;
  if(fx>.0015&&fx<.9985&&y>a9.z&&u.w>0.){
   if(y<a9.w){ vec2 uv=vec2(fx,clamp(1.-fy,.002,.998)),gx=vec2(sx.x*a8.y,-sx.y/a9.y),gy=vec2(sy.x*a8.y,-sy.y/a9.y); vec4 q=vec4(0.); if(u.z<1.) q=textureGrad(tFl,vec3(uv,u.x),gx,gy); if(u.z>0.){ vec4 h=textureGrad(tFh,vec3(uv,u.y),gx,gy); q=mix(q,h,u.z);
     if(near>0.){ vec2 e=vec2(2.5/${BW}.,2.5/${BH}.); float l0=lum_(textureLod(tFh,vec3(uv,u.y),1.5).rgb),l1=lum_(textureLod(tFh,vec3(uv+vec2(e.x,0.),u.y),1.5).rgb),l2=lum_(textureLod(tFh,vec3(uv-vec2(0.,e.y),u.y),1.5).rgb); wn.xy=rel(l0,l1,l2)*near*u.z;
#if defined(SURFACE_GRAIN) && !defined(REPLACE_SURFACES)
       brickContrast = (lum_(h.rgb)-l0) / (.06+l0) * u.z;
#endif
     } }
    fk=u.w*smoothstep(.05,.2,q.a); front=true; c=q.rgb; gl=clamp((q.a-.27)/.70,0.,1.); if(mt==1){ float l_=lum_(c); c=mix(c,vec3(1.42,.88,.68)*l_*.88,.40*(1.-gl)*smoothstep(.10,.42,(c.r-c.b)/(l_+.02))); } } // brick bleached by the camera keeps its red
   else if(b0.y>0.){ up=true; gh=b0.x; n=b0.y; fh=b0.z; ch=.25; } } }
 vec3 em_=vec3(0.); // 2. storeys, ground floor and top cut from photographs
 if(fk<.999){ vec4 a2=ft(r_,2),S=ft(r_,3); vec3 cc; float v,dv,u,du,g=0.; em_=vec3(0.); bool ev=abs(tp-E)<.5; float nl=ev?n:floor((tp-gh-.15)/fh+.04),k=floor((y-gh)/fh),f=(y-gh)/fh-k; int z=0; // 0 plain, 1 storey, 2 ground floor, 3 top, 4 footing
  if(y<gh&&!up){ if(a2.x>-.5&&(!blank||a11.y>.5)&&tp>gh-.4&&(y>gb||a11.y>.5&&y>gb-2.)){ S=a2; z=2; pf=a11.y>.5&&fk<.5; } else if(gh-a1.w>.15&&y<gb+(blank?.38:.85)) z=4; }
  else if(!blank&&k<nl){ z=1; if(ev&&nl>2.5&&k>nl-1.5) S=ft(r_,4); }
  else if(!blank&&ev&&!up&&y<tp+.03){ vec4 a5=ft(r_,5); if(a5.x>-.5){ S=a5; z=3; } }
  if(pf){ shop=true; z=5; cc=front_(s,y-gb,gh-gb,L,a2.w,a2.z,a11,col,a8.w>.5?rgb_(a8.w):vec3(-1.),pr,aw,px,smoothstep(.35,1.2,px),g,pe,ro,wn); wn*=near; } else if(dh&&!up){ plain=true; z=1; if(a8.x<-.5){ O_=true; GE_=a8.yz; X9_=ft(r_,9); X10_=ft(r_,10); if(X9_.x>.5){ X3_=ft(r_,3); X4_=ft(r_,4); } GS_=!gable?0.:abs(gx_.y)>1e-5?gx_.x/gx_.y:abs(gy_.y)>1e-5?gy_.x/gy_.y:0.; DL_=ft(r_,11).y; } cc=house_(vec2(s,y),gh,gb,fh,nl,L,tp,a13,ft(r_,14),a13.x>2048.5||(int(a13.x-.5)&32)!=0?ft(r_,5):vec4(0.),col,a7.z,sd,mt,ev&&!gable,pr,aw,px,dist,g,wq,wh,wid,ro,wn); win=g>.01; }
  else if(!blank&&!up&&!gable&&int(S.x+.5)==GLS_){ plain=dh=win=true; z=1; cc=curt_(vec2(s,y),gh,gb,fh,nl,L,tp,col,sd,pr,aw,px,g,wq,wh,wid,ro,wn); win=wid>0.; }
  else if(!blank&&!up&&!gable&&int(S.x+.5)==PRK_){ plain=dh=true; cc=park_(vec2(s,y),gb,L,tp,col,sd,pr,aw,px,ro,wn,em_); } else {
  dh=false; plain=(z==0||z==4)&&fk<.5; int mi=int(S.x+.5); vec4 m0=ft(MOD+mi,0),m1=ft(MOD+mi,1),m2=ft(MOD+mi,2);
  if(z==0||z==4){ float w=(m2.y-m2.x)*m0.x,t=s/w+sd*9.; u=mix(m2.x,m2.y,abs(fract(t*.5)*2.-1.)); du=1./m0.x; dv=1./(fh*m0.z); v=1.-(mod(k,m0.z)+f)/m0.z; if(m2.w>m2.z){ float hh=(m2.w-m2.z)*m0.y; v=mix(m2.z,m2.w,abs(fract(y/hh*.5)*2.-1.)); dv=1./m0.y; } }
  else { u=S.y+s/L*S.z; du=S.z/L; if(z==1){ v=1.-(mod(k,m0.z)+f)/m0.z; dv=1./(fh*m0.z); if(S.w>.5) u+=floor(h1(sd*71.+k*3.7)*S.w)/S.w; } else if(z==2){ v=1.-(y-gb)/(gh-gb); dv=1./(gh-gb); } else { float y0_=tp-ch; v=1.-(y-y0_)/ch; dv=1./ch; } }
  vec2 uv=vec2(u,clamp(v,.003,.997)),gx=vec2(sx.x*du,-sx.y*dv),gy=vec2(sy.x*du,-sy.y*dv); float rev=0.; int cnt=int(m0.w+.5); shop=z==2&&(fg&1)==1;
  if(z>0&&z<4&&cnt>0&&px<.6){ float fu=fract(u),iu=floor(u); for(int j=0;j<cnt;j++){ vec4 R=ft(MOD+mi,3+j); float ar=floor(R.x)*.01; R.x=fract(R.x); if(fu<=R.x||fu>=R.z||v<=R.y||v>=R.w) continue; vec2 h=.5*(R.zw-R.xy),ce=.5*(R.xy+R.zw); float at=ar*(R.w-R.y),x_=(fu-ce.x)/h.x; if(ar>0.&&v<R.y+at*(1.-sqrt(max(0.,1.-x_*x_)))) break;
    win=true; wid=h1(iu*3.17+float(j)*7.3+k*13.7+sd*91.+float(r_%997)*.37); wq=(vec2(fu,v)-ce)/vec2(du,-dv); wh=h/vec2(du,dv); float dp=(z==2?.14:mt==4?.07:mt==2?.05:.13)*(1.-smoothstep(45.,80.,dist)); vec2 p=vec2(fu,v)+vec2(-pr.x*du,pr.y*dv)*dp; float x2=(p.x-ce.x)/h.x,yt=R.y+(ar>0.?at*(1.-sqrt(max(0.,1.-min(1.,x2*x2)))):0.);
    if(p.x>R.x&&p.x<R.z&&p.y>yt&&p.y<R.w){ uv=vec2(iu+p.x,p.y); wq=(p-ce)/vec2(du,-dv); } else { rev=p.y<=yt?.45:p.y>=R.w?1.:.68; win=false; uv=vec2(iu+(p.x<=R.x?R.x-.004:p.x>=R.z?R.z+.004:p.x),clamp(p.y<=yt?min(v,yt)-.012:p.y>=R.w?R.w+.012:p.y,.003,.997)); } break; } }
  float sg=shop&&win?smoothstep(40.,15.,dist):0.; vec4 q=textureGrad(tFm,vec3(uv,float(mi)),gx,gy); if(sg>0.) q.rgb=mix(q.rgb,mix(textureGrad(tFm,vec3(uv,float(mi)),gx*9.,gy*9.).rgb,q.rgb,.35),sg*smoothstep(.8,1.,q.a)*(1.-smoothstep(.2,.5,lum_(q.rgb)))); cc=q.rgb; g=clamp((q.a-.27)/.70,0.,1.); if(z==0||z==4) g=0.;
  if(near>0.){ vec2 e=vec2(2.5/${MW}.,2.5/${MH}.); float l0=lum_(textureLod(tFm,vec3(uv,float(mi)),1.5).rgb),l1=lum_(textureLod(tFm,vec3(uv+vec2(e.x,0.),float(mi)),1.5).rgb),l2=lum_(textureLod(tFm,vec3(uv-vec2(0.,e.y),float(mi)),1.5).rgb); wn.xy=mix(rel(l0,l1,l2)*near*(1.-g),wn.xy,fk); }
  // the colour of this house on the wall, not on frames, glass and trim of another hue
  vec3 wc=m1.rgb,tn=col/wc; tn=min(tn*max(1.,.40/max(tn.r,max(tn.g,tn.b))),vec3(2.1)); float kd=distance(cc/(dot(cc,vec3(1.))+.03),wc/(dot(wc,vec3(1.))+.03)),kt=(1.-smoothstep(.07,.20,kd))*(1.-g)*(shop?.45:z==2?.8:1.); vec3 cn=cc/(dot(cc,vec3(1.))+.03),r_c=col*lum_(cc)/lum_(wc); float far_=smoothstep(.05,.14,distance(col/(dot(col,vec3(1.))+.03),wc/(dot(wc,vec3(1.))+.03)))*smoothstep(.05,.13,distance(cn,vec3(.32)))*(1.-g)*(z==1||z==3?.9:0.);
  cc=mix(mix(cc,r_c,far_),cc*tn,kt); // a house painted in another colour than the photographed one: its second colour goes along
  if(rev>0.){ cc*=rev; g=0.; }
  if(z==0&&mt!=3){ int l=mt==1?(col.g>col.r*.62&&col.g>col.b*1.18?L_YELLOW_BRICK:L_RED_BRICK):mt==2?L_PAINTED_WOOD:mt==4||h1(sd*13.)>.7?L_CONCRETE:L_PLASTER; vec2 m_=vec2(s,y); vec4 d=pd(m_,l),n_=pn(m_,l); vec3 r3_=d.rgb/LM[l]; cc=mix(col*mix(vec3(lum_(r3_)),r3_,.6),d.rgb*lum_(col)/lum_(LM[l]),.1)*mix(1.,n_.w,.8); ro=d.a; wn=vec3(n_.xy*.9,0.)*(1.-fk); } // plain wall: scanned surface in the colour of the house
  if(z==4){ vec2 m_=vec2(s,y); vec4 d=pd(m_,L_GRANITE_ASHLAR),n_=pn(m_,L_GRANITE_ASHLAR); cc=mix(d.rgb,vec3(lum_(d.rgb)),.5)*1.05*mix(1.,n_.w,.8)*(mt==2?.8:1.)*(.85+.3*sd); wn=vec3(n_.xy*.8,0.); ro=d.a; g=0.; float le=min(gh,gb+(blank?.38:.85))-y; if(blank){ d=pd(m_,L_CONCRETE); cc=mix(col*.55,vec3(.16),.5)*mix(vec3(1.),d.rgb/LM[L_CONCRETE],.7); wn*=.3; } cc*=.72+.28*smoothstep(0.,.035,abs(le-.02)); }
  if(blank&&a7.x<1.5&&L>9.&&!up){ // fire wall: a window bricked up here and there, a faded painted advertisement, rain pipes, soot
   float nc=max(1.,floor(L/5.2)),cw=L/nc; vec2 ci=vec2(floor(s/cw),floor((y-gb-1.)/3.2)),q=vec2((fract(s/cw)-.5)*cw,(fract((y-gb-1.)/3.2)-.5)*3.2),bh=vec2(.52+.2*h1(sd*7.),.78); float e_=h2(ci+floor(sd*977.)); if(mt!=4&&e_<.03+.10*step(.6,h1(ci.x*3.3+sd*61.))&&ci.y>-.5&&y<tp-2.6){ vec2 o_=abs(q)-bh; if(max(o_.x,o_.y)<0.){ vec4 d=pd(vec2(s,y),mt==1?L_YELLOW_BRICK:L_RED_BRICK); float k=h1(e_*991.); cc=mix(d.rgb*(mt==1?.7:1.),col*lum_(d.rgb)/.16*.8,k<.45?.15:.8)*(1.-.5*smoothstep(.12,.0,bh.y-q.y))*(1.-.3*smoothstep(.06,.0,-o_.x)); } else if(o_.x<.08&&q.y<-bh.y&&q.y>-bh.y-.09) cc=vec3(.34,.33,.31); }
   float aw_=min(L*.72,11.),ah_=aw_*.30,ay=tp-1.6-ah_*.5; if(fract(sd*71.3)<.30&&L>11.&&tp-gb>8.){ vec2 u=vec2((s-L*.5)/aw_,(y-ay)/ah_)+.5; if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ vec2 g_=vec2((u.x-.06)/.88*5.,(u.y-.18)/.64*5.); float fd=texture2D(tW,vec2(s,y)*.09+sd).a*texture2D(tW,vec2(s*.6,y*.05)+sd*3.).b,on=0.; if(g_.x>0.&&g_.x<5.&&g_.y>0.&&g_.y<5.){ int w_=int(fract(sd*133.)*3.99)*5+int(g_.x); vec2 b_=vec2(fract(g_.x)*3.5,g_.y); if(b_.x<3.) on=float((WD[w_]>>(int(b_.y)*3+2-int(b_.x)))&1); }
     vec3 pb_=fract(sd*17.7)<.4?vec3(.42,.37,.27):fract(sd*17.7)<.7?vec3(.10,.17,.24):vec3(.34,.10,.07),pf_=pb_.r>.4?vec3(.20,.07,.05):vec3(.50,.47,.38); cc=mix(cc,mix(pb_,pf_,on)*(.7+.6*lum_(cc)/max(lum_(col),.03)*.6),clamp(.18+fd*1.5,0.,.62)); } }
   float q_=(fract(s/12.+sd)-.5)*12.,k_=q_/.055; vec2 st_=texture2D(tW,vec2(s*.21+sd,y*.013)).ab; cc*=1.-.30*smoothstep(.45,.75,st_.x)*smoothstep(9.,0.,tp-y)-.12*smoothstep(.5,.8,st_.y); cc*=1.-.35*smoothstep(.17,.06,q_)*step(.0,q_); if(abs(k_)<1.){ cc=mix(col,vec3(.30),.6)*(.30+.55*sqrt(1.-k_*k_)); wn=vec3(k_*.6,0.,0.); ro=.5; } }
  if(a7.x>1.5&&fk<.5&&!up){ // power house: plain brick with tall slits between a concrete foot and a light cornice
   float n_=max(1.,floor(L/4.6+.5)),bw=L/n_,x_=(fract(s/bw)-.5)*bw,b_=max(gb,0.)+3.4,t_=E-2.4,te_=E-y; vec2 h=vec2(.52,.5*(t_-b_)),q_=vec2(x_,y-.5*(t_+b_)); if(L>4.&&h.y>1.&&abs(q_.x)<h.x&&abs(q_.y)<h.y){ vec2 p=q_-pr*.32; if(abs(p.x)<h.x&&abs(p.y)<h.y){ float fm=max(max(ln_(h.x-abs(p.x),.05,aw.x),ln_(p.x,.022,aw.x)),ln_((fract(p.y/.9)-.5)*.9,.025,aw.y)); cc=vec3(.05); g=1.-fm; pf=true; pe=vec3(1.,.80,.52)*uNight*.32*g*(.6+.5*(p.y/h.y)); } else { cc*=p.y<-h.y?.9:.45; g=0.; } wn=vec3(0.); }
   if(te_<.62&&te_>.1) { cc=vec3(.42,.40,.36)*(te_>.52?.45:1.); wn=vec3(0.); } if(y<gb+1.7||E<1.){ vec4 d=pd(vec2(s,y),L_CONCRETE); cc=vec3(.17,.165,.155)*d.rgb/LM[L_CONCRETE]*(1.-.5*ln_(y-gb-1.7,.05,aw.y)); } }
  }
  // entrance of a dwelling house, set back in the wall
  if(!pf){ bool o_=a8.x<-.5; float gd=gb+DL_; if(a7.z>0.&&y>gd-.4&&y<gd+2.75&&abs(s-a7.z)<1.1&&!up){ vec2 h=vec2(.60,1.13),q_=vec2(s-a7.z,y-gd-1.17); float sr=max(abs(q_.x)-h.x,abs(q_.y)-h.y); if(sr<.11){ if(sr>0.){ cc=o_?rgb_(a13.w)*.9:mix(col*.6,vec3(.30),.6)*(.9+.2*dirt); g=0.; } else { vec2 p=q_-pr*.20; vec3 dc=h1(sd*31.)<.45?vec3(.16,.075,.035):h1(sd*31.)<.7?vec3(.05,.06,.055):vec3(.20,.13,.08); if(o_){ float k_=h1(sd*131.+3.); dc=k_<.30?dc:k_<.45?vec3(.50,.49,.46):k_<.60?vec3(.10,.115,.125):k_<.72?vec3(.045,.10,.07):k_<.84?vec3(.15,.035,.03):vec3(.05,.085,.14); }
     if(abs(p.x)<h.x&&abs(p.y)<h.y){ float pn_=bx(p-vec2(.05,.33),vec2(.30,.52),aw); vec4 wd=pd(p.yx*1.3,L_PAINTED_WOOD); cc=dc*(.6+.9*lum_(wd.rgb)/max(lum_(LM[L_PAINTED_WOOD]),.02)*.5); cc*=1.-.5*bx(p-vec2(.05,-.6),vec2(.32,.26),aw)*(1.-bx(p-vec2(.05,-.6),vec2(.29,.23),aw)); cc=mix(cc,vec3(.02),pn_); g=pn_*.8; win=pn_>.5; wid=h1(sd*77.+5.); wq=p; wh=vec2(.5); ro=.5;
       // Brushed kick plate and a short lever on the existing lock.
       float kick=bx(p-vec2(0.,-.993),vec2(.55,.088),aw);
       float handle=max(cl_(length(p-vec2(-.46,-.05)),.045,px),bx(p-vec2(-.39,-.05),vec2(.075,.018),aw));
       cc=mix(cc,vec3(.25,.25,.24)*(.8+.4*wd.a),kick);
       cc=mix(cc,vec3(.51,.48,.42)*(.68+.32*smoothstep(-.067,-.04,p.y)),handle);
       ro=mix(ro,.27,max(kick,handle)); }
     else { cc=col*(p.y>h.y?.4:.62); g=0.; } wn=vec3(0.); } } }
  // edge of the roof
  float te=tp-y; if(ev&&!up&&!gable&&!dh){ if(te<.14&&z!=3){ cc=mix(cc,mix(vec3(.13,.135,.14),col*.55,.35),smoothstep(.14,.12,te)); g=0.; } }
  }
  // the same storey never looks quite the same twice: slow stains, water marks under sills
  if(!shop){
   vec3 ma=macro(vec2(s+sd*50.,y)*.031),mb=macro(vec2((s+sd*90.)*.19,y*.014));
   cc*=mix(1.,1.+(ma.g+mb.r-1.)*(dh?.16:.32),1.-g);
   // Repeated storeys and footings only. Skip dedicated photographs,
   // curtain walls, display windows, doors and painted fire walls.
   if(!dh&&a8.x<-.5&&!blank&&mt!=3&&(z==1||z==4)&&!win&&wid==0.&&g<.01)
    cc=weatherWall(cc,mt,age(h1(sd*97.3+.7)),y-gb,tp-y,mb.rg,ma.gr);
  }
  c=mix(cc,c,fk); gl=mix(g,gl,fk);
  if(!shop&&(fg&3)==0&&mt<2&&fk<.01&&!gable&&uSnow<.99&&h1(sd*43.7+.2)<(blank?.34:.13)){ float ci=floor(s/13.),e=h1(ci*3.31+sd*71.),e2=h1(e*37.+.1),e3=h1(e2*53.),yb=y-gb,nz=texture2D(tW,vec2(s,y)*.055+sd).a+.5*texture2D(tW,vec2(s,y)*.21+sd).b-.75,x_=(fract(s/13.)-.5)*13.-(e2-.5)*5.+nz*2.6,w_=1.4+2.4*e3,top=min(tp-gb-.8,(2.6+min((tp-gb)*.62,11.)*e2)); // climbing plants on some of the older houses
   if(e<.62&&abs(a7.z-s)>1.15){ float m=clamp((top*sqrt(max(0.,1.-pow(abs(x_)/w_,2.)))+nz*4.5-yb)*.38,0.,1.)*step(abs(x_),w_)*step(-.6,yb)*(1.-uSnow*.9); if(m>.01){ vec2 vn; vec4 v=ivy_(vec2(s,y)-pr*.05,m,sd,px,vn); v.a*=1.-step(1e-5,wid); c=mix(c,v.rgb,v.a); gl*=1.-v.a; wn.xy=mix(wn.xy,vn,v.a); ro=mix(ro,.55,v.a); c*=1.-.28*(1.-v.a)*smoothstep(.0,.5,m)*(1.-step(1e-5,wid)); } } } }
 if(front&&fk>.5){ uint id=texelFetch(tFi,ivec3(int(fx*256.),int((1.-fy)*128.),fi),0).r; win=id>0u; wid=h1(float(id)*1.37+float(fi)*3.1); float hs_=fy*ft(r_,9).y; shop=ft(r_,9).z<gb+.6&&(hs_<4.2&&(fg&1)==1||hs_<3.6&&gl>.3); wq=vec2((fract(s/2.7+.21*float(fi))-.5)*2.7,(fract(y/3.3)-.5)*3.0); wh=vec2(1.1,1.2); if(!win) gl*=.35; }
 // eaves shade, splash and dust at the foot of the wall
 if(!gable) c*=mix(1.,.74+.26*smoothstep(0.,.7,tp-y),1.-gl*.5); c*=mix(1.,mix(.92,1.03,smoothstep(.25,.7,dirt)),1.-gl); c*=.87+.13*smoothstep(-.25,1.1,y-gb+dirt*.9);
 // Splash and salt collect just above the paving, broken by the surface
 // grain. Leave the surveyed photo fronts and the glass untouched.
 if(near>0.&&!front&&gl<.5&&y-gb<.65){
   vec2 uv=vec2(s+sd*53.,y-gb);
   vec2 marks=texture2D(tW,uv*vec2(.67,1.35)).ba;
   float wet=uWet*(1.-uSnow),foot=(1.-smoothstep(.015,.18+.39*marks.y,uv.y))*near*(1.-gl);
   c*=1.-foot*(.12+.27*marks.x+.19*wet);
   c+=vec3(.025,.022,.018)*foot*smoothstep(.57,.84,marks.x)*(1.-wet);
   ro=mix(ro,.73-.32*wet,foot);
 }
 if(near>0.&&!shop&&!plain&&gl<.5&&mt!=3){ int l=mt==1?L_RED_BRICK:mt==2?L_PAINTED_WOOD:L_PLASTER; if(mt!=1){ vec4 d=pd(vec2(s,y)*1.7,l); vec4 n_=pn(vec2(s,y)*1.7,l); c*=mix(1.,clamp(lum_(d.rgb)/lum_(LM[l]),.6,1.5),.45*near*(1.-gl)); wn.xy+=n_.xy*.35*near*(1.-gl); } }
#ifdef REPLACE_SURFACES
 // Keep the building's color and window mask. Form the courses, joints
 // and relief in wall space, independent of the photograph's resolution.
 if(mt==1 && front && !shop && gl<.5){
   vec4 brickD,brickN;
   clayBrick(vec2(s,y-gb),sx,sy,brickD,brickN);
   float solid = fk*(1.-smoothstep(.03,.5,gl))*smoothstep(.015,.07,lum_(c));
   vec3 tint = c * vec3(.90,.77,.69);
   vec3 clay = tint * brickD.rgb/LM[L_RED_BRICK] * brickN.w;
   c=mix(c,clay,solid);
   wn.xy=mix(wn.xy,brickN.xy,solid);
   ro=mix(ro,brickD.a,solid);
 }
#elif defined(SURFACE_GRAIN)
 // Keep the photographed courses and mortar. The clay tile contains pores
 // and firing marks only, with no second brick pattern to align.
 // Use the photograph's glass mask. The lower-resolution window IDs
 // extend past the frame and would cut a rectangular hole in the brick.
 if(mt==1 && front && !shop && gl<.5){
   float weight = grainWeight(dist,sx,sy) * fk * (1.-smoothstep(.03,.5,gl)) * smoothstep(.015,.07,lum_(c));
   if(weight>.001){
     vec4 gr = grainAt(vec2(s,y),sx,sy,0.,.224);
     // Reuse the blur sample from the relief calculation. A narrow, broken
     // shadow accentuates dark joints without treating every pore as a seam.
     float joint = 1.-smoothstep(-.16,-.055,brickContrast+.055*gr.b);
     c *= 1. + weight*(.57*gr.b + clamp(brickContrast,-.13,.14)*.72 - .27*joint);
     wn.xy += .85 * weight * gr.xy;
     ro = clamp(ro + weight*(.24*gr.a + .055*joint),.04,1.);
   }
 }
#endif
 vec3 em=em_; float far=smoothstep(.30,.95,px),mr_=1.;
 if(pf){ c=mix(c,vec3(.012,.014,.015),gl); em=pe; float r=h1(floor(s/1.7)*3.1+sd*9.); wn=mix(wn,vec3((vec2(r,h1(r*7.))-.5)*.012,0.),gl); }
 else if(gl>.01){ if(win&&!front&&!shop&&!dh&&wh.x>.2){ // the photographed pane keeps a trace of its picture; dark glass and painted bars stand over it
   float in_=smoothstep(.02,.07,min(wh.x-abs(wq.x),wh.y-abs(wq.y)))*(1.-smoothstep(.5,1.,px)),l_=lum_(c),mill=step(.5,float(mt==1))*step(3.9,fh),ba=bars(wq,wh,aw,mill)*(1.-smoothstep(.10,.30,px)),hf=h1(sd*23.1+.3); vec3 bc=mt==4?vec3(.10,.105,.11):mill>.5?vec3(.09,.085,.08):hf<.86?vec3(.72,.71,.67):hf<.93?vec3(.15,.085,.045):vec3(.10,.12,.11);
   c=mix(c,c*(.09/(.09+l_)),in_*(1.-fk)); gl=max(gl,in_*.96); c=mix(c,bc,ba); gl*=1.-ba; }
  float r=wid,r2=h1(r*91.7+1.3),r3=h1(r2*57.3+r*1.7); float fr_=dh?0.:smoothstep(.36,.62,lum_(c)); gl*=1.-.6*fr_; vec3 g0=mix(vec3(lum_(c)),c,.55)*(front?.62:.62); if(!front) g0/=1.+lum_(g0)*2.6; if(dh) g0=vec3(.024,.027,.030); vec3 cA=r2<.4?vec3(.70,.68,.63):r2<.6?vec3(.52,.44,.34):r2<.8?vec3(.33,.38,.42):vec3(.46,.28,.22); float tr=.28; if(front){ gl*=1.-.7*smoothstep(.20,.42,lum_(c))*(1.-fr_); g0*=mix(.42,1.2,smoothstep(.03,.28,lum_(c)))*(.8+.45*r2); mr_=.35+.8*r2; } if(dh&&!shop) mr_=mix(.42,1.45,r2*r2*.6+.4*h1(r*17.)); bool off=mt==4&&!shop&&(fg&4)==0; vec3 cc=cA;
  // curtains and blinds over the ones in the photograph, so that copies of one window differ
  if(win&&!front&&!shop&&far<1.){ float fold=.5+.5*sin(wq.x*(44.+20.*r)+sin(wq.y*3.+r*9.)*.6); if(r3<.30){ float w_=wh.x*(.45+r2*.35); cv=smoothstep(w_,w_+.03,abs(wq.x+(r-.5)*.1)); cc=cA*(.62+.38*fold); } else if(r3<.56){ float l_=wh.y*(1.-2.*mix(.12,.85,r*r2+.2*r2)); cv=smoothstep(l_-aw.y,l_+aw.y,wq.y); cc=mix(vec3(.66,.64,.58),cA,.35)*(wq.y<l_+.03?.6:1.); tr=.22; } else if(r3<.66){ cv=.6; cc=vec3(.55,.55,.52)*(.8+.2*fold); tr=.6; } if(dh){ float t0=wh.y*(1.-2.*r2*.8); vec3 wh_=mix(vec3(.64,.63,.595),cA,step(.86,r)*.7); if(r3<.36){ float w_=wh.x*(.40+r2*.35); cv=smoothstep(w_-.02,w_+.02,abs(wq.x+(r-.5)*.2)); cc=wh_*(.66+.34*fold); } else if(r3<.60){ cv=smoothstep(t0-.01,t0+.01,wq.y); cc=wh_*(.86+.14*step(.3,fract(wq.y*22.))); } else if(r3<.67){ cv=1.; cc=wh_*(.62+.12*smoothstep(.2,.4,abs(fract(wq.y*20.)-.5)+px*3.)); } else if(r3<.80){ cv=step(wq.y,-wh.y*.1)*.7; cc=wh_*(.75+.25*fold); } else cv=0.; tr=.45; cc*=mix(.42,.66,r); if(h1(r*71.)<.24&&r3>.36){ float lf=texture2D(tW,wq*vec2(1.3,.9)+r*5.).a,ox=(r2-.5)*wh.x; if(wq.y<-wh.y+.10+.75*lf*smoothstep(.42,.12,abs(wq.x-ox))){ cv=1.; cc=mix(vec3(.035,.065,.022),vec3(.10,.15,.05),lf*lf*1.6); if(wq.y<-wh.y+.13) cc=vec3(.22,.10,.06); } } } cv*=.85*(1.-far)*(1.-fr_); }
  float occ=shop?.88:off?.42:.40,lm_=.22+1.1*h1(r*53.)*h1(r*19.+1.); bool grp=!shop&&(off||mt==1&&a1.y>3.9); float rg=h1(floor(s/(5.+6.*sd))*3.17+floor((y-gh)/fh)*7.7+sd*51.),lit=step(1.-occ,grp?rg:h1(r*37.+floor(uTime*.004+r*9.)))*uNight; vec3 lc=shop?mix(vec3(1.,.86,.66),vec3(.95,.97,1.),step(.45,r2)):grp?(rg>.8?vec3(1.,.93,.80):vec3(.96,.97,.95)):r2<.42?vec3(1.,.66,.34):r2<.74?vec3(1.,.79,.53):r2<.92?vec3(1.,.93,.82):r2<.96?vec3(1.,.44,.24):vec3(.50,.66,1.); if(grp) lm_=.45+.35*rg; if(shop) lm_=.45+.4*r3; if(SG_>.5){ lit=step(.32,h1(sd*71.3+.17))*uNight; lc=vec3(1.,.90,.70); lm_=.50; } vec3 dm_=vec3(1.); if(mt==1&&(a1.y>3.9||front&&blank)) dm_=(front?1.:1.6)*mix(vec3(1.,.70,.36),vec3(1.,.84,.56),r2)*(.20+.22*r3+.20*h2(vec2(floor(s/.62),floor(y/.95))+r*31.)); // offices behind the great mill windows: warm, every pane a little different
  vec3 inE=vec3(0.); float ph=.55+.9*clamp(lum_(c)*2.2,0.,1.); // what the photograph shows in the pane keeps its pattern in the light
  if(shop&&win&&!front&&far<1.&&dist<110.){ // behind a shop window: a deep room and goods near the glass, by day dim, at night lit
   float u_,z_,k_=smoothstep(110.,75.,dist); vec2 wp=wq+vec2(0.,.2); vec3 bs=vec3(max(wh.x+.4,1.8),max(wh.y+.35,1.5),6.),rc=room(wp,bs,pr,r,r2,r3,u_,z_); rc*=.35+.75*u_; vec2 dq=wp-pr*.5; float gx_=dq.x*2.4+r*7.,cell=floor(gx_),hg=-bs.y+.5+.8*h1(cell*3.1+r*40.),gd=step(dq.y,hg)*step(.30,h1(cell*1.7+r*11.))*smoothstep(.5,.40,abs(fract(gx_)-.5))*(1.-smoothstep(.0,.8,px*3.)); rc=mix(rc,mix(vec3(.50,.46,.41),vec3(h1(cell*5.+r),h1(cell*7.+r),h1(cell*9.+r)),.22)*(.30+.35*smoothstep(-bs.y,hg,dq.y)),gd*.9);
   inE=rc*lc*(lit*lm_*.62*mix(1.,.40+.62*u_,uNight)+.17*(1.-uNight))*k_; g0*=1.-.3*k_; far=max(far,0.); }
  else if(uNight>.01&&far<1.&&lit>0.){ float u_,z_; vec3 rc=room(wq+vec2(0.,shop?.2:.1),vec3(max(wh.x+.55,1.5),max(wh.y+.35,1.35),shop?6.5:3.4+1.6*r3),pr,r,r2,r3,u_,z_); inE=rc*lc*lit*lm_*(.62+1.15*u_)*1.1*mix(ph,1.,.4);
   vec3 rd=normalize(vec3(-pr,-1.)); if(grp){ float hy=max(wh.y+.35,1.35),t_=(hy-wq.y)/max(rd.y,1e-3); vec2 cp=vec2(wq.x+rd.x*t_+r*3.,rd.z*t_); if(rd.y>.01&&cp.y>-6.) inE+=lc*lit*3.*step(abs(fract(cp.y/1.7)-.5)*1.7,.09)*step(abs(fract(cp.x/1.9)-.5)*1.9,.62)*(1.-smoothstep(.06,.3,px)); } else if(r3>.35){ float dl=length(cross(rd,vec3((r-.5)*.7,wh.y*.42,-1.3-r2)-vec3(wq,0.))); inE+=lc*lit*(2.6*smoothstep(.17,.13,dl)+.35*lm_*exp(-dl*3.))*(1.-smoothstep(.06,.3,px)); }
   inE=mix(inE,cc*lc*lit*lm_*tr*1.5*(.7+.6*u_),cv);  }
  if(shop&&uNight<1.) inE+=g0*lc*.35*(1.-uNight);
 if(dh&&win&&dist<55.&&uNight<.9){ float u_,z_; vec3 rc=room(wq+vec2(0.,.1),vec3(max(wh.x+.55,1.5),max(wh.y+.35,1.35),3.4+1.6*r3),pr,r,r2,r3,u_,z_); rc=mix(vec3(lum_(rc)),rc,.45); g0=mix(g0,rc*mix(.17,.05,z_)*(1.-uNight),smoothstep(55.,35.,dist)); }
 if(BG_>.5&&far<1.&&dist<90.){ vec2 b9=wq-pr*1.4,f9=wq-pr*.55; float w9=wh.x-.06,t9=(r-.5)*w9*.9,sd9=r2<.5?-1.:1.; vec3 a9=mix(vec3(.60,.57,.50),vec3(.66,.67,.66),step(.5,r3));
  if(b9.y>wh.y+.12) a9=vec3(.70)*.75; else if(abs(b9.x)>w9) a9*=.62; else { vec2 d9=vec2(b9.x-t9,b9.y-(wh.y-.42)); if(abs(d9.x)<.47&&d9.y<.10) a9=abs(d9.x)>.38||d9.y>.02?vec3(.72):vec3(.10,.11,.12); else if(abs(d9.x-sd9*1.25)<.62&&d9.y<.10&&b9.y>-wh.y*.7) a9=abs(d9.x-sd9*1.25)>.54||d9.y>.02?vec3(.72):vec3(.12,.13,.14); a9*=.80+.20*smoothstep(-wh.y,wh.y,b9.y); }
  float e9=fract(r*17.3+r3*5.1); vec2 p9=vec2(f9.x+sd9*w9*.55,f9.y+wh.y);
  if(e9<.30){ float q9=length(vec2(p9.x*1.5,p9.y-.18)); if(q9<.42*(.75+.35*nz_(p9.x*9.+r*40.,p9.y*9.))) a9=mix(vec3(.05,.12,.03),vec3(.14,.26,.07),nz_(p9.x*21.,p9.y*17.+r*9.)); }
  else if(e9<.48){ float n9=floor(f9.x/.34+r*7.),x9=(fract(f9.x/.34+r*7.)-.5)*.34; if(abs(x9)<.145&&abs(f9.x)<w9*.6&&f9.y<wh.y*.30&&f9.y>wh.y*.30-.45-.35*h1(n9+r*31.)) a9=mix(vec3(.75),vec3(h1(n9*3.1+r),h1(n9*5.7+r),h1(n9*7.9+r)),.55)*.8; }
  else if(e9<.66){ if(abs(p9.x)<.42&&p9.y<.72){ vec2 s9=vec2(p9.x+.42,p9.y+.30); float c9=floor(s9.x/.11)+floor(s9.y/.34)*9.; a9=fract(s9.y/.34)<.09||abs(p9.x)>.39?vec3(.40,.30,.20):fract(s9.y/.34)<.3+.5*h1(c9+r*77.)?mix(vec3(.10+.45*h1(c9*1.3+r)),vec3(h1(c9*1.3+r),h1(c9*2.1+r),h1(c9*3.3+r))*.6,.35):a9*.6; } }
  if(e9>.40&&e9<.85&&length(f9-vec2(-sd9*w9*.4,wh.y-.42))<.13) a9=vec3(.86,.82,.72);
  g0=mix(g0,a9*.31,(1.-far)*smoothstep(90.,60.,dist)); }
  g0=mix(g0,cc*(dh?1.:.32),cv); if(dh) g0=mix(g0,vec3(.12,.123,.128),far); g0*=mix(1.,.22,uNight); vec3 ae=vec3(0.); if(uNight>.01&&far>0.){ // windows too small for a room: each still has its own lamp and colour; only a few pixels to a house are left: their mean
   vec2 wc_=vec2(floor(s/2.7),floor((y-gh)/max(fh,2.4))); float w1=h2(wc_+sd*91.),w2=h1(w1*61.+.7),w3=h1(w2*47.+.3),g1_=h1(wc_.y*7.7+floor(s/(9.+12.*sd))*3.1+sd*57.); bool of_=off||mt==1&&a1.y>3.9; float on_=of_?step(.62,g1_):step(.62,w1); 
   vec3 lk=of_?(g1_>.86?vec3(1.,.90,.74):g1_>.74?vec3(.93,.97,1.):vec3(.98,.98,.93)):w2<.34?vec3(1.,.52,.18):w2<.68?vec3(1.,.68,.36):w2<.87?vec3(1.,.86,.64):w2<.92?vec3(1.,.28,.12):w2<.965?vec3(.36,.55,1.):vec3(.72,1.,.72);
   vec3 mean_=(of_?vec3(.97,.96,.90)*mix(.05,.62,step(.62,g1_)):mix(vec3(1.,.55,.22),vec3(1.,.80,.55),h1(sd*29.))*(.10+.22*h1(sd*43.+wc_.y)))*.55; ae=mix(lk*on_*(of_?.34+.2*w3:(.12+.75*w3*w3)),mean_,smoothstep(1.3,3.2,px))*uNight*mix(1.,1.45,step(lk.b,.7)); if(shop) ae=vec3(1.,.88,.70)*uNight*.3; ae*=1.+2.6*step(250.,vW.z)*smoothstep(180.,380.,dist); } inE=mix(inE*dm_,ae*mix(vec3(1.),dm_*2.,step(dm_.b,.99)),far); if(!win&&far<.5) inE*=.0;
  c=mix(c,g0,gl); em=inE*gl*(shop?mix(1.,.46+.40*clamp(wq.y/max(wh.y,.1)*.5+.5,0.,1.),uNight):1.); float sp_=dh&&wh.x>.36?step(0.,wq.x-(h1(sd*61.)<.5?-1.:1.)*(wh.x-min(.52,wh.x*.62)))*(h1(r*13.)-.5):0.; wn=mix(wn,vec3((vec2(r2,r3)-.5)*vec2(.07,.05)+vec2(sp_*.08,sp_*.03)+(textureLod(tW,vec2(s,y)*.05+r,3.).rg-.5)*(mt==4?.022:.034),0.),gl); }
 { float k_=smoothstep(120.,1100.,dist)*(1.-gl)*(1.-uSnow*.5),l_=dot(c,vec3(.3,.59,.11)),r_=max(0.,c.r-max(c.g,c.b)*1.1); { float g_=uGold*smoothstep(.012,.075,c.r-max(c.g,c.b)*1.12); c=mix(c,c*vec3(1.12,.95,.87),g_); k_*=1.-.75*g_; } c=mix(c,mix(vec3(l_),c,.70)*vec3(.97,1.,1.05)*mix(1.,.54,smoothstep(.14,.50,l_))*(1.-.9*r_),k_); } // as in materials.js: calmer with distance
 if(gl<.99){ float r_c=max(max(c.r,c.g),max(c.b,.001)),l_c=dot(c,vec3(.3,.59,.11)),s_c=1.-min(c.r,min(c.g,c.b))/r_c; vec3 d_c=c+(l_c-c)*.29*smoothstep(.35,.95,s_c); float y_=smoothstep(.40,.85,1.-c.b/r_c)*smoothstep(.40,.55,c.g/r_c)*smoothstep(1.02,.92,c.g/r_c); d_c*=mix(vec3(1.),vec3(.93,.85,.93),y_); d_c*=mix(1.,.86,smoothstep(.50,.80,lum_(d_c))); c=mix(d_c,c,gl); } // the picture's tone curve makes strong colours stronger and bright ochre lemon: a little greyer and deeper before it
 diffuseColor.rgb=c; gR=mix(ro,.05,gl); gM=0.; if(gl>.01) gF=mix(.04,(pf?.17:mt==4?.17:.14)*mr_,gl); float nk=1./(1.+dist*.01);
 N=normalize(N+(T*wn.x+vec3(0.,1.,0.)*wn.y)*mix(nk,1.-far*.5,gl)); gG=gl; gT=T; gQ=vec3(s,y,h1(sd*17.+float(r_%331)*.13)); if(gl>.01) gO=ft(r_,12);
 diffuseColor.rgb*=1.-.22*uWet*(1.-gl)*(1.-uSnow); gE=em+diffuseColor.rgb*(1.-gl)*lampL(vW+N*2.,y); gN=N;`

// ---------------------------------------------------------------- balconies: slab, parapet open on top, door and window in the wall behind; k: 0 concrete parapet, 1 steel bars, 2 glass
// (the length is stretched by 2.3 to 3.7, so thin parts are given for a scale of 3)
// k 3: glazed, as most balconies of Finnish blocks of flats: panes that slide on the parapet, blinds behind some, one pane pushed open here and there
const front1 = (v) =>
  rnd(Math.round(v[3] * 20) * 7.7 + Math.round((v[0] * Math.sin(v[3]) + v[2] * Math.cos(v[3])) / 1.5) * 3.1) // one number for all balconies of a front
export const balcKind = (v) => {
  const k = Math.floor(v[5] / 3) % 3
  return k !== 1 && front1(v) < (k ? 0.52 : 0.45) && rnd(v[0] * 3.1 + v[1] * 7.7 + v[2]) < 0.9 ? 3 : k
}
export const balcTint = (v) => {
  const q = rnd(front1(v) * 91.7),
    k = Math.floor(v[5] / 3) % 3
  return k
    ? [1, 1, 1]
    : q < 0.5
      ? [1, 1, 1]
      : q < 0.6
        ? [0.95, 0.8, 0.58]
        : q < 0.68
          ? [0.62, 0.3, 0.22]
          : q < 0.77
            ? [0.52, 0.62, 0.68]
            : q < 0.85
              ? [0.6, 0.68, 0.55]
              : q < 0.92
                ? [0.92, 0.7, 0.34]
                : [0.55, 0.55, 0.55]
}
const glazed = (b, far) => {
  const C = [0.5, 0.49, 0.47],
    W = [0.74, 0.73, 0.7],
    A = [0.4, 0.41, 0.42],
    G = [0.23, 0.26, 0.28],
    B = [0.46, 0.45, 0.42],
    D = 1.4,
    t = 0.05 / 3
  b(1, 0.13, D + 0.6, 0, -0.04, D / 2 - 0.3, C)
  b(1.02, 0.06, D + 0.04, 0, 2.71, D / 2, C)
  b(1, 1.02, 0.08, 0, 0.38, D - 0.03, W)
  for (const s of [-1, 1]) {
    b(t, 0.98, D - 0.1, s * (0.5 - t / 2), 0.4, D / 2, W)
    b(0.012, 1.62, D - 0.1, s * 0.492, 1.84, D / 2, G, -1)
  }
  if (far) {
    b(0.97, 1.62, 0.02, 0, 1.84, D - 0.05, G, -1)
    for (let i = 1; i < 4; i++) b(0.05 / 3, 1.62, 0.03, -0.49 + i * 0.245, 1.84, D - 0.03, A)
    b(0.37, 1.1, 0.012, 0.24, 2.08, D - 0.034, B, -2.45)
    return
  }
  for (let i = 0; i < 5; i++)
    b(0.19, 1.6, 0.014, (i - 2) * 0.196, 1.84, D - 0.05, G, i === 1 ? -7.62 : i === 4 ? -8.8 : -1)
  for (let i = 0; i < 6; i++) b(0.022 / 3, 1.64, 0.035, -0.49 + i * 0.196, 1.84, D - 0.045, A)
  for (const y of [1.02, 2.65]) b(1, 0.055, 0.07, 0, y, D - 0.045, A)
  b(0.38, 1.05, 0.008, 0.196, 2.1, D - 0.036, B, -2.45)
  b(0.19, 1.55, 0.008, -0.392, 1.84, D - 0.036, [0.5, 0.47, 0.41], -3.35)
  b(0.19, 0.8, 0.008, 0.392, 2.22, D - 0.036, B, -4.4)
  b(0.62, 2.12, 0.04, 0, 1.1, 0.03, [0.62, 0.61, 0.58])
  b(0.5, 1.6, 0.02, 0, 1.3, 0.05, [0.022, 0.026, 0.03])
}
export const balcGeo = (k, far) => {
  if (k === 3) {
    const a = []
    glazed((w, h, d, x, y, z, c, e) => a.push(boxg(w, h, d, x, y, z, c, e)), far)
    return merge(a)
  }
  const a = [],
    b = (w, h, d, x, y, z, c, e) => a.push(boxg(w, h, d, x, y, z, c, e)),
    C = [0.5, 0.49, 0.47],
    M = [
      [0.74, 0.73, 0.7],
      [0.05, 0.055, 0.06],
      [0.42, 0.44, 0.45]
    ][k],
    t = 0.05 / 3,
    D = 1.4
  if (far) {
    // from the next block on: the same outline with a tenth of the triangles
    b(1, 0.13, D + 0.6, 0, -0.04, D / 2 - 0.3, C)
    b(0.62, 2.12, 0.04, 0, 1.1, 0.03, [0.62, 0.61, 0.58])
    b(0.53, 1.6, 0.02, 0, 1.25, 0.05, [0.03, 0.034, 0.038])
    if (k === 1) {
      for (let i = 0; i < 9; i++) b(0.044 / 3, 0.95, 0.02, -0.49 + i * 0.1225, 0.53, D - 0.03, M)
      for (const s of [-1, 1]) for (let i = 1; i < 4; i++) b(0.03 / 3, 0.95, 0.05, s * 0.495, 0.53, (i * D) / 4, M)
    } else {
      const c = k ? [0.13, 0.155, 0.158] : M
      b(1, 0.8, 0.05, 0, k ? 0.54 : 0.44, D - 0.03, c)
      for (const s of [-1, 1]) b(t, 0.8, D - 0.1, s * (0.5 - t / 2), k ? 0.54 : 0.44, D / 2, c)
    }
    b(1, 0.04, 0.055, 0, 1.03, D - 0.03, k ? M : [0.12, 0.12, 0.125])
    return merge(a)
  }
  a.push(nosing(1, 0.13, D + 0.6, 0, -0.04, D / 2 - 0.3, C, 0.015))
  b(0.98, 0.015, D - 0.04, 0, 0.032, D / 2, [0.3, 0.295, 0.285])
  if (k === 0) {
    b(1, 1.02, 0.08, 0, 0.38, D - 0.03, M)
    for (const s of [-1, 1]) b(t, 0.98, D - 0.1, s * (0.5 - t / 2), 0.4, D / 2, M)
    b(1, 0.035, 0.05, 0, 1.03, D - 0.03, [0.12, 0.12, 0.125])
    for (let i = -2; i < 3; i++) b(0.03 / 3, 0.2, 0.03, i * 0.24, 0.93, D - 0.03, [0.12, 0.12, 0.125])
  } else if (k === 1) {
    const n = LOW ? 13 : 25
    for (let i = 0; i <= n; i++) b(0.016 / 3, 0.95, 0.016, -0.495 + (0.99 * i) / n, 0.53, D - 0.03, M)
    for (const s of [-1, 1]) {
      for (let i = 1; i < (LOW ? 6 : 12); i++) b(0.016 / 3, 0.95, 0.016, s * 0.495, 0.53, (i * D) / (LOW ? 6 : 12), M)
      b(0.04 / 3, 0.04, D, s * 0.495, 1.02, D / 2, M)
    }
    b(1, 0.04, 0.05, 0, 1.02, D - 0.03, M)
    b(1, 0.03, 0.03, 0, 0.09, D - 0.03, M)
  } else {
    for (let i = 0; i < 3; i++) b(0.318, 0.8, 0.02, (i - 1) * 0.333, 0.54, D - 0.03, [0.13, 0.155, 0.158])
    for (const s of [-1, 1]) b(0.02 / 3, 0.8, D - 0.12, s * 0.495, 0.54, D / 2, [0.13, 0.155, 0.158])
    for (let i = 0; i < 4; i++) b(0.045 / 3, 0.98, 0.045, -0.49 + i * 0.3267, 0.5, D - 0.03, M)
    b(1, 0.045, 0.06, 0, 1.03, D - 0.03, M)
    for (const s of [-1, 1]) b(0.04 / 3, 0.045, D, s * 0.495, 1.03, D / 2, M)
  }
  b(0.62, 2.12, 0.04, 0, 1.1, 0.03, [0.62, 0.61, 0.58])
  b(0.255, 1.94, 0.02, -0.155, 1.12, 0.05, [0.022, 0.026, 0.03])
  b(0.255, 1.28, 0.02, 0.155, 1.45, 0.05, [0.022, 0.026, 0.03])
  b(0.02 / 3, 0.12, 0.05, -0.045, 1.05, 0.07, [0.5, 0.5, 0.5])
  if (k !== 1) {
    b(0.13, 0.04, 0.4, 0.27, 0.46, 0.75, [0.3, 0.18, 0.09])
    b(0.13, 0.45, 0.04, 0.27, 0.68, 0.53, [0.3, 0.18, 0.09])
    for (const x of [0.215, 0.325]) b(0.01, 0.42, 0.38, x, 0.24, 0.74, [0.25, 0.15, 0.08])
  } else {
    b(0.26, 0.16, 0.18, -0.2, 0.98, D - 0.1, [0.16, 0.1, 0.07])
    b(0.24, 0.13, 0.2, -0.2, 1.11, D - 0.1, [0.07, 0.14, 0.04])
  }
  // what people have out there, not the same on every one: flowers over the rail, a mat of straw behind the bars, washing, a plant, a parasol
  {
    const g = [0.05, 0.085, 0.025],
      F = [
        [0.42, 0.04, 0.07],
        [0.5, 0.42, 0.08],
        [0.42, 0.4, 0.42]
      ]
    b(0.24, 0.13, 0.17, 0.18, 0.96, D + 0.06, [0.16, 0.09, 0.055], -2.3)
    for (let i = 0; i < 7; i++)
      b(
        0.045,
        0.11 + 0.04 * (i % 3),
        0.12,
        0.075 + i * 0.035,
        1.07 + 0.02 * (i % 2),
        D + 0.03 + 0.05 * (i % 3),
        i % 2 ? g : F[i % 3],
        -2.3
      )
    if (k) b(0.93, 0.8, 0.012, 0, 0.54, D - 0.06, [0.33, 0.25, 0.14], -3.22)
    for (let i = 0; i < 4; i++)
      b(
        0.055,
        0.55 - 0.1 * (i % 2),
        0.02,
        -0.4 + i * 0.062,
        1.2,
        0.55,
        [
          [0.5, 0.5, 0.48],
          [0.08, 0.12, 0.25],
          [0.4, 0.08, 0.08],
          [0.45, 0.42, 0.3]
        ][i],
        -4.2
      )
    b(0.05, 0.3, 0.16, 0.41, 0.18, 1.1, [0.26, 0.12, 0.07], -5.35)
    for (let i = 0; i < 6; i++)
      b(
        0.03 + 0.012 * (i % 3),
        0.42,
        0.1,
        0.41 + 0.028 * ((i % 3) - 1),
        0.62 + 0.13 * (i % 4),
        1.1 + 0.07 * ((i % 2) - 0.5),
        g,
        -5.35
      )
  }
  return merge(a)
}
// ---------------------------------------------------------------- signs: boards, loose letters, flag signs and awnings over the drawn shop fronts; the words are drawn on the page
const FONT = [
  '700 46px "Helvetica Neue",Arial,sans-serif',
  '400 46px Georgia,"Times New Roman",serif',
  '800 46px Futura,"Trebuchet MS",Arial,sans-serif',
  'italic 700 46px Georgia,serif',
  '900 44px "Arial Black",Arial,sans-serif',
  '300 46px "Helvetica Neue",Arial,sans-serif',
  '700 44px "American Typewriter","Courier New",monospace',
  '700 50px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif',
  'italic 600 50px "Snell Roundhand","Brush Script MT",cursive',
  '700 46px Verdana,sans-serif',
  '600 46px "Gill Sans",Optima,Arial,sans-serif',
  '700 46px Palatino,Georgia,serif'
]
const BG = [
    [0.6, 0.59, 0.56],
    [0.03, 0.03, 0.033],
    [0.45, 0.02, 0.025],
    [0.02, 0.07, 0.28],
    [0.02, 0.17, 0.08],
    [0.62, 0.4, 0.03],
    [0.09, 0.05, 0.03],
    [0.16, 0.17, 0.18],
    [0.04, 0.2, 0.24],
    [0.28, 0.05, 0.16]
  ],
  FG = [
    [0.02, 0.03, 0.05],
    [0.8, 0.79, 0.74],
    [0.85, 0.84, 0.8],
    [0.85, 0.85, 0.85],
    [0.85, 0.85, 0.8],
    [0.03, 0.03, 0.03],
    [0.75, 0.58, 0.28],
    [0.85, 0.85, 0.85],
    [0.85, 0.85, 0.8],
    [0.85, 0.8, 0.75]
  ]
const rnd = (n) => {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}
async function signs(J) {
  if (!J.signs?.length) return null
  const S = LOW ? 1024 : 2048,
    k = S / 2048,
    RH = 52,
    KF = 0.8,
    rows = 78,
    cv = document.createElement('canvas')
  cv.width = S
  cv.height = S * 2
  const g = cv.getContext('2d', {
      willReadFrequently: true
    }),
    at = []
  g.fillStyle = '#000'
  g.fillRect(0, 0, S, S * 2)
  g.fillStyle = '#fff'
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  g.scale(k, k)
  let x = 0,
    y = 0,
    t0 = performance.now()
  const labels = []
  for (const [i, w0] of J.texts.entries()) {
    const f = (i * 7) % FONT.length,
      w = f === 0 || f === 4 || f === 7 ? w0.toUpperCase() : w0
    g.font = FONT[f]
    const m = Math.min(1000, g.measureText(w).width) * KF,
      c = Math.ceil(m + 36)
    labels.push({ f, w, width: c })
    if (performance.now() - t0 > 5) {
      await pause()
      t0 = performance.now()
    }
  }
  const scale = signScale(
    labels.map((l) => l.width),
    rows
  )
  for (const [i, { f, w, width }] of labels.entries()) {
    g.font = FONT[f]
    const c = Math.ceil(width * scale)
    if (x + c > 2048) {
      x = 0
      y++
    }
    g.save()
    g.scale(KF * scale, KF)
    g.fillText(w, (x + c / 2) / (KF * scale), (y * RH + 27.6) / KF, 1000)
    g.restore()
    at[i] = [x / 2048, (y * RH) / 4096, (x + c) / 2048, ((y + 1) * RH) / 4096, width / RH]
    x += c
    if (performance.now() - t0 > 5) {
      await pause()
      t0 = performance.now()
    }
  }
  const R = new Uint8Array(S * S * 2)
  for (let q = 0; q < S * 2; q += 256) {
    const d = g.getImageData(0, q, S, 256).data
    for (let i = 0, o = q * S; i < d.length; i += 4) R[o++] = d[i]
    await pause()
  }
  const T = new THREE.DataTexture(R, S, S * 2, THREE.RedFormat)
  T.minFilter = THREE.LinearMipmapLinearFilter
  T.magFilter = THREE.LinearFilter
  T.generateMipmaps = true
  T.anisotropy = LOW ? 2 : 8
  T.unpackAlignment = 1
  T.needsUpdate = true
  const glow = [],
    P = [],
    N = [],
    B = [],
    F = [],
    UV = [],
    I = [],
    quad = (a, b, c, d, bg, fg, uv, l) => {
      const o = P.length / 3
      P.push(...a, ...b, ...c, ...d)
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]],
        n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
        q = Math.hypot(...n) || 1
      const [u0, v0, u1, v1] = uv || [-1, -1, -1, -1]
      UV.push(u0, v1, u1, v1, u1, v0, u0, v0)
      for (let i = 0; i < 4; i++) {
        N.push(n[0] / q, n[1] / q, n[2] / q)
        B.push(...bg, l)
        F.push(...fg)
      }
      I.push(o, o + 1, o + 2, o, o + 2, o + 3)
    }
  for (const [x, y, z, nx, nz, w, ti, sd] of J.signs) {
    const A = at[ti]
    if (!A) continue
    const r = rnd(sd + 0.5),
      r2 = rnd(sd * 1.7 + 0.2),
      r3 = rnd(sd * 2.3 + 0.9),
      r4 = rnd(sd * 3.1 + 0.4),
      tx = nz,
      tz = -nx,
      at_ = (a, h, d) => [x + tx * a + nx * d, y + h, z + tz * a + nz * d],
      c = Math.floor(r * BG.length),
      bg = BG[c],
      fg = FG[c],
      lit = r2 < 0.8 ? 1 : 0
    const box = (a0, a1, h0, h1, d0, d1, bg, fg, uv, l, sides) => {
      // Fold the unlit returns over the face. The whole name still fits
      // between the folds even on a narrow board.
      const cut = sides && !LOW ? Math.max(0, Math.min(0.016, (h1 - h0) * 0.07)) : 0
      const corners = (inset, d) => [
        at_(a0 + inset, h0 + inset, d),
        at_(a1 - inset, h0 + inset, d),
        at_(a1 - inset, h1 - inset, d),
        at_(a0 + inset, h1 - inset, d)
      ]
      const face = corners(cut, d1)
      quad(...face, bg, fg, uv, l)
      if (!sides) return
      const e = bg.map((v) => v * 0.6)
      if (cut) {
        d1 -= cut
        const edge = corners(0, d1),
          rim = e.map((v) => v + 0.048)
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4
          quad(edge[i], edge[j], face[j], face[i], rim, rim, 0, 0)
        }
      }
      quad(at_(a0, h0, d0), at_(a0, h0, d1), at_(a0, h1, d1), at_(a0, h1, d0), e, e, 0, 0)
      quad(at_(a1, h0, d1), at_(a1, h0, d0), at_(a1, h1, d0), at_(a1, h1, d1), e, e, 0, 0)
      quad(at_(a0, h1, d1), at_(a1, h1, d1), at_(a1, h1, d0), at_(a0, h1, d0), e, e, 0, 0)
      quad(at_(a0, h0, d0), at_(a1, h0, d0), at_(a1, h0, d1), at_(a0, h0, d1), e, e, 0, 0)
    }
    let hh = 0.42 + 0.26 * r3,
      ww = hh * A[4]
    const mw = Math.min(w - 0.9, 6.5)
    if (ww > mw) {
      hh *= mw / ww
      ww = mw
    }
    const off = r4 < 0.6 ? 0 : (w * 0.5 - ww * 0.5 - 0.5) * (r4 < 0.8 ? -1 : 1),
      y0 = -0.04 - hh / 2
    if (r2 < 0.62)
      box(off - ww / 2, off + ww / 2, y0, y0 + hh, 0, 0.13, bg, fg, A, lit ? 1 : 0, 1) // light box or painted board
    else {
      const f =
        r3 < 0.5 ? [0.85, 0.82, 0.74] : r3 < 0.7 ? [0.8, 0.05, 0.04] : r3 < 0.85 ? [0.75, 0.55, 0.2] : [0.1, 0.35, 0.8]
      box(off - ww / 2, off + ww / 2, y0, y0 + hh, 0, 0.07, [0, 0, 0], f, A, 2)
    } // loose letters
    if (lit || r2 >= 0.62) {
      const q =
          r2 < 0.62
            ? Math.max(...bg) > 0.15
              ? bg
              : fg
            : r3 < 0.5
              ? [0.85, 0.82, 0.74]
              : r3 < 0.7
                ? [0.8, 0.05, 0.04]
                : r3 < 0.85
                  ? [0.75, 0.55, 0.2]
                  : [0.1, 0.35, 0.8],
        e = Math.max(...q)
      glow.push([
        x + tx * off + nx * 0.4,
        z + tz * off + nz * 0.4,
        3.2,
        q.map((v) => v / e),
        r2 < 0.62 ? 3 + 2.2 * Math.min(2, ww * hh) : 2.6,
        y + y0 + hh / 2
      ])
    }
    if (r < 0.42 && w > 3) {
      const s = (w / 2 - 0.25) * (r4 < 0.5 ? -1 : 1),
        fh = 0.3,
        fw = Math.min(1.15, fh * A[4]),
        q = fw / A[4],
        h0 = -0.62 - q,
        d0 = 0.22,
        c2 = (c + 3) % BG.length,
        b2 = BG[c2],
        f2 = FG[c2]
      quad(
        at_(s - 0.05, h0, d0 + fw),
        at_(s - 0.05, h0, d0),
        at_(s - 0.05, h0 + q, d0),
        at_(s - 0.05, h0 + q, d0 + fw),
        b2,
        f2,
        [A[0], A[1], A[2], A[3]],
        lit
      )
      quad(
        at_(s + 0.05, h0, d0),
        at_(s + 0.05, h0, d0 + fw),
        at_(s + 0.05, h0 + q, d0 + fw),
        at_(s + 0.05, h0 + q, d0),
        b2,
        f2,
        A,
        lit
      )
      const e = b2.map((v) => v * 0.6)
      quad(
        at_(s - 0.05, h0, d0 + fw),
        at_(s + 0.05, h0, d0 + fw),
        at_(s + 0.05, h0 + q, d0 + fw),
        at_(s - 0.05, h0 + q, d0 + fw),
        e,
        e,
        0,
        0
      )
      quad(
        at_(s - 0.05, h0, d0),
        at_(s + 0.05, h0, d0),
        at_(s + 0.05, h0, d0 + fw),
        at_(s - 0.05, h0, d0 + fw),
        e,
        e,
        0,
        0
      )
      quad(
        at_(s - 0.015, h0 + q, 0),
        at_(s - 0.015, h0 + q + 0.03, 0),
        at_(s - 0.015, h0 + q + 0.03, d0 + fw),
        at_(s - 0.015, h0 + q, d0 + fw),
        DARK,
        DARK,
        0,
        0
      )
    } // flag sign
    else if (r > 0.8) {
      const a = w / 2 - 0.35,
        c3 = Math.floor(r3 * 6),
        ab = [
          [0.3, 0.03, 0.03],
          [0.04, 0.1, 0.06],
          [0.05, 0.05, 0.055],
          [0.5, 0.46, 0.38],
          [0.04, 0.07, 0.17],
          [0.42, 0.14, 0.03]
        ][c3],
        h1 = -0.4,
        h0 = -0.88,
        d = 1.15
      quad(at_(-a, h0, d), at_(a, h0, d), at_(a, h1, 0.03), at_(-a, h1, 0.03), ab, ab, 0, 0)
      quad(
        at_(-a, h0 - 0.2, d),
        at_(a, h0 - 0.2, d),
        at_(a, h0, d),
        at_(-a, h0, d),
        ab.map((v) => v * 0.9),
        ab,
        0,
        0
      )
      quad(
        at_(a, h0, d),
        at_(-a, h0, d),
        at_(-a, h1, 0.03),
        at_(a, h1, 0.03),
        ab.map((v) => v * 0.5),
        ab,
        0,
        0
      )
      for (const e of [-a, a])
        for (const q of [0, 1]) {
          const u = [at_(e, h0, d), at_(e, h1, 0.03), at_(e, h0, 0.03), at_(e, h0, 0.03)]
          quad(
            ...(q ? [u[0], u[2], u[1], u[1]] : u),
            ab.map((v) => v * 0.7),
            ab,
            0,
            0
          )
        }
    } // awning
    if (performance.now() - t0 > 5) {
      await pause()
      t0 = performance.now()
    }
  }
  const G = new THREE.BufferGeometry()
  G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  G.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4))
  G.setAttribute('aF', new THREE.Float32BufferAttribute(F, 3))
  G.setAttribute('aU', new THREE.Float32BufferAttribute(UV, 2))
  G.setIndex(I)
  G.computeBoundingSphere()
  const m = new THREE.Mesh(
    G,
    patch(
      new THREE.MeshStandardMaterial({ roughness: 0.45 }),
      {
        vd: 'attribute vec4 aB; attribute vec3 aF; attribute vec2 aU; varying vec4 vB; varying vec3 vF; varying vec2 vT;',
        vb: 'vB=aB; vF=aF; vT=aU;',
        fd: 'uniform sampler2D tT; varying vec4 vB; varying vec3 vF; varying vec2 vT;',
        uniforms: { tT: { value: T } },
        // Treat the ink and the backing separately. A backlit white letter
        // should stay legible on a coloured panel even under a street lamp.
        fm: `float ink=vT.x<0.?0.:smoothstep(.19,.68,texture2D(tT,vT).r);
          if(vB.w>1.5&&ink<.5) discard;
          vec3 board=mix(vB.rgb,vF,ink);
          float snow=smoothstep(.55,.8,gN.y)*uSnow;
          diffuseColor.rgb=mix(board,vec3(.8,.84,.88),snow);
          gR=vT.x<0.?.52:.39;
          vec3 glow=vB.w>1.5?vF*.80:vB.w>.5?mix(vB.rgb*.22,vF*.58,ink):vec3(0.);
          gE=glow*uNight*(1.-snow)+diffuseColor.rgb*min(lampL(vW,2.5)*.52, vec3(vB.w>.5?.14:.45));`
      },
      'signs'
    )
  )
  m.castShadow = false
  m.receiveShadow = true
  m.matrixAutoUpdate = false
  m.renderOrder = 6
  m.bytes = R.byteLength * 1.33 + P.length * 4 * 5.3
  m.glow = glow
  return m
}
const DARK = [0.04, 0.04, 0.045]

// balconies under the drawn windows (walls_out.py writes them to walls.json); [x, y, z, angle, width, seed, colour]
// the plain houses beyond the walls of walls.bin (far3d.js): white frames and blinds where one walks close by
export function nearHouse(m) {
  const f = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    f(s, r)
    s.fragmentShader = s.fragmentShader.replace(
      ' float h=9.+9.*texture2D(tW,vW.xz*.021).r;',
      (q) =>
        ` if(n.y<=.25&&px<.5&&k<7.5){ vec2 t=normalize(vec2(-n.z,n.x)),g=vec2((dot(vW.xz-vO_,t)+1.1)/2.9,(vH_-1.4)/3.),q=(fract(g)-vec2(.5,.54))*vec2(2.9,3.),b=vec2(.76,.78)-abs(q); float w=px*.75+.004,e=min(b.x,b.y),nr=smoothstep(.5,.25,px)*step(0.,g.y); c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),.22*nr); if(e>-w){ float r=h2(floor(g)+vec2(vS_,vO_.x*.37)),in_=smoothstep(-w,w,e),fr=max(smoothstep(.09+w,.09-w,e),smoothstep(.05+w,.05-w,abs(q.x-.25))); vec3 p=r<.3?vec3(.50,.49,.46):r<.6?mix(vec3(.07,.08,.09),vec3(.50,.49,.46),step(.1,q.y)):vec3(.07,.08,.09); c=mix(c,mix(p,vec3(.70,.69,.66),fr),in_*nr); } }\n` +
        q
    )
  }
  return m
}
const LUMI = (x, z) => LUMINARY && x > 724.5 && x < 800.15 && z > -124 && z < -57 // icons3d.js builds this house: no drawn balconies, eaves and doors on it
export const balcList = async (old) => {
  const L = (await getJSON(DATA + 'walls.json').catch(() => null))?.balc || old
  return L?.filter ? L.filter((q) => !LUMI(q[0], q[2]) && balcStays(q)) : L
}
// four squares of the town (256 m) in one mesh: a quarter of the draw calls, three times a frame
const squares = (C) => {
  const M = new Map()
  for (const c of C) {
    const k = Math.floor((c[1] - 64) / 512) * 64 + Math.floor((c[2] + 1504) / 512)
    M.has(k) ? M.get(k).push(c) : M.set(k, [c])
  }
  return [...M.values()]
}
const TRADE = [
  [
    4,
    /parturi|kampaamo|hius|hair|beauty|kauneu|nails|ink$|tattoo|karisma|barber|ilme|groom|meikki|head|piercing|hieronta|massage|kosmet|tukka|kinezio|cleopatra|platinum|m room|dick johnson|visagi|fade|unisex|tikkabaari/i
  ],
  [5, /pesula/i],
  [
    6,
    /opti|silmä|specsavers|synsam|näkö|kello|kulta|koru|oculus|timant|hifi|puhelin|akku|paristo|dna|gt-pc|\bdata|\batk|radio|valokuva|photo|lukko/i
  ],
  [
    8 - 1,
    /pankki|bank|aktia|tilitoimisto|kiinteist|matkatoimisto|lomalinja|autokoulu|hammas|dent|lääkäri|klinikka|galleria|taide|studio|konttori oy|toimisto|kehys|art mart|liikunta|body|takkitalo|kaihdin|showroom|cityvarasto/i
  ],
  [
    3,
    /ravint|ristorante|restaurant|trattoria|grill|pizz|kahvi|caf|cof|\bbar(\b|\d)|baari|pub|olut|bistro|sushi|bbq|bap|burger|kebab|lounas|thai|ramen|noodle|kitchen|nepal|everest|everst|food$|greek|konditoria|leipomo|jäätelö|mestari|terassi|hesburger|subway|mcdonald|kievari|krouvi|tapas|house$|poke|wok|curry|salon?ki$|tillikka|tuoppi|harald|amarillo|rosso|pancho|gringo|sticky|boneless|umami|shanghai|bianco|rioni|tbilisi|nanda|durbar|mij|kaisla|falafel|jalla|gyros|izakaya|pho\b|phở|biáng|lion|nono|loft|nox|spotlight|teerenpeli|maukaste|makeup|cuisine|kattila|sitko|salsa|palmas|masu|fujimi|umashi|coussicca|juunappa|friends/i
  ],
  [
    2,
    /market|kauppa|kioski|alko|lidl|sale$|prisma|apteekki|kirja|lelu|kukka|kemikaali|ruoka|tee &|lemmikki|peli|levy|musiikki|music|soitin|piano|urheilu|sport|pyör|fillari|like your|rauta|kodinkone|huonekalu|sisustus|pentik|tokmanni|normal|ruohonjuuri|tiimari|askartelu|lanka|nappi|lahja|kirppu|kirppis|antik|second|vape|tuku|candy|suklaa|hyvän|värisilmä|keikyän|airsoft|varaosa|puoti|matto|pilleri|save file|fantasia|divari|viikko|tarot|kalakokit|kalaherkut/i
  ],
  [
    1,
    /vaate|kengä|kenkä|suutari|räätäli|puku|housu|turkis|shoe|clothing|fashion|vero moda|jack|lindex|kappahl|bik bok|marimekko|nanso|stadium|tomato|liivi|sukka|morsius|vintage|moda|putiikki|store|wear|ompelimo|kangas|brander|uff|henriks|partioaitta|design|butik|boutique|palmroth|jalkine/i
  ]
]
const trade = (w) => TRADE.find(([, r]) => r.test(w))?.[0] || 0
export class Facades {
  handholds = new Handholds(() => this.group.visible && this.state === 'on')
  constructor(renderer, scene, camera, W) {
    Object.assign(this, { r: renderer, scene, camera, W })
    this.jobs = new Lane(2)
    this.state = 'waiting'
    this.big = []
    this.fr = []
    this.forward = new THREE.Vector3()
    this.group = new THREE.Group()
    this.group.matrixAutoUpdate = false
    this.group.visible = false
    this.cuts = new Set()
    this.loads = 0
    this.bytes = 0
    this.gpu = 0
  }
  job(fn) {
    return new Promise((a, b) =>
      this.jobs.push(() => {
        try {
          a(fn())
        } catch (e) {
          b(e)
        }
      })
    )
  }
  async start(pos) {
    if (new URLSearchParams(location.search).get('facades') === '0') {
      this.state = 'off'
      return
    }
    try {
      this.state = 'loading'
      const t = performance.now()
      await this.load(pos)
      this.state = 'on'
      this.ms = Math.round(performance.now() - t)
    } catch (e) {
      this.state = 'failed'
      this.error = e.message
      this.group.visible = false
      console.info('photographed walls not available, painted ones stay:', e.message)
    }
  }
  async bin(u, get = fetch) {
    const r = await get(u)
    if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(u + ' ' + r.status)
    const b = await r.arrayBuffer()
    this.bytes += b.byteLength
    return b
  }
  async load(pos) {
    await PH.ready
    if (!PH.on) throw new Error('needs the scanned surfaces')
    const ch = this.W.meta.chunks
    if (!ch.some((c) => c && c[5] !== undefined && c[5] < c[2])) throw new Error('world data without separate walls')
    const J = await getJSON(DATA + 'walls.json'),
      NT = J?.nt,
      P = J && (await getJSON(DIR + 'pack/pack.json'))
    if (!P) throw new Error('walls.json or pack.json')
    if (J.v !== 1 || P.v !== 1) throw new Error('version')
    if (NT < 15) throw new Error('older walls.bin')
    const [wb, mb, fb, additions] = await Promise.all([
      this.bin(DATA + 'walls.bin', fetchPacked),
      this.bin(DIR + (LOW ? 'pack/mods_lo.bin' : 'pack/mods.bin')),
      this.bin(DIR + 'pack/fronts.bin'),
      getJSON(DATA + 'storefronts.json')
    ])
    this.J = J
    const shops = additions?.shops || [],
      nf = J.fronts.length,
      nm = J.modules.length
    // tables
    const row0 = Math.ceil((J.runs + nm + shops.filter((s) => s.r !== undefined).length) / ROW),
      rows = row0 + (LOW ? 160 : 480) /* lines for the walls of the outer tiles (outer/houses.js) */,
      F = new Float32Array(rows * ROW * NT * 4),
      q = new THREE.Color()
    F.set(new Float32Array(wb, J.qbytes, J.runs * NT * 4))
    this.fixed = applyHouses(J, wb, F, NT)
    const shopsFor = storefronts(shops, J, F, this.W.height)
    {
      // which shop has which sign: the middle of every unit is worked out as in walls_out.py, the nearest sign names the trade; three bits a shop go into a free number of the row
      const sg = new Map(),
        key = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8)
      for (const s of J.signs) {
        const k = key(s[0], s[2])
        ;(sg.get(k) || sg.set(k, []).get(k)).push(s)
      }
      const S16 = new Int16Array(wb, 0, J.qbytes / 2),
        U32 = new Uint32Array(wb, 0, J.qbytes / 4),
        U16 = new Uint16Array(wb, 0, J.qbytes / 2),
        done = new Map()
      for (const [, ox, oz, q0, n1] of J.chunks)
        for (let q = q0; q < q0 + n1; q++) {
          const h = q * 14,
            r = U32[(h >> 1) + 6],
            o = r * NT * 4,
            nb = F[o + 45]
          if (nb < 0.5) continue
          const ax = ox + S16[h] / 100,
            az = oz + S16[h + 1] / 100,
            bx = ox + S16[h + 2] / 100,
            bz = oz + S16[h + 3] / 100,
            s0 = U16[h + 8] / 100,
            s1 = U16[h + 9] / 100,
            l = s1 - s0
          if (Math.abs(l) < 0.3) continue
          const per = F[o + 46],
            bw = F[o] / nb
          for (let si = 0; si < Math.min(8, Math.ceil(nb / per)); si++) {
            const s = ((si * per + Math.min(nb, si * per + per)) / 2) * bw,
              t = (s - s0) / l
            if (t < -0.02 || t > 1.02) continue
            const x = ax + (bx - ax) * t,
              z = az + (bz - az) * t
            let b = null,
              bd = 1.2
            for (const u of [-1, 0, 1])
              for (const v of [-1, 0, 1])
                for (const g of sg.get(key(x + u * 8, z + v * 8)) || []) {
                  const d = Math.hypot(g[0] - x, g[2] - z)
                  if (d < bd) {
                    bd = d
                    b = g
                  }
                }
            if (b && (F[o + 8] < -0.5 || F[o + 3] - F[o + 44] < 2.2)) b.no = 1
            const c = b ? (b.trade?.[0] ?? trade(J.texts[b[6]])) : 0,
              e = b ? (b.trade?.[1] ?? trade2(J.texts[b[6]])) : 0
            if (c || e) {
              const m = done.get(r) || done.set(r, []).get(r)
              m[si] = c
              m[si + 8] = e
            }
          }
        }
      for (const [r, m] of done) {
        let v = 0
        for (let i = 7; i >= 0; i--) v = v * 8 + (m[i] || 0)
        F[r * NT * 4 + 11] = v
        v = 0
        for (let i = 15; i > 7; i--) v = v * 8 + (m[i] || 0)
        F[r * NT * 4 + 10] = v
      }
      J.signs = J.signs.filter((s) => !s.no)
    } // no sign where no shop is drawn
    {
      const A = J.modules.findIndex((m) => m.n === 'mill_steam_floor'),
        Z = J.modules.findIndex((m) => m.n === 'mill_office_floor')
      if (A >= 0 && Z >= 0)
        for (let o = 0; o < F.length; o += NT * 4)
          for (const k of [8, 12, 16])
            if (F[o + k] === A) {
              F[o + k] = Z
              F[o + k + 2] *= 2
            }
    } // that photograph is smeared: the sharp brick of the mill office, half as wide
    J.modules.forEach((m, k) => {
      const o = (J.runs + k) * NT * 4,
        w = m.q
      F.set([m.w, m.h, m.f, w.length], o)
      q.set(m.c)
      F.set([q.r, q.g, q.b, 0], o + 4)
      let bv = [0, 0],
        b = m.b
      if (w.length && w.some((r) => r[2] - r[0] > 0.9)) {
        const e = [0, ...w.flatMap((r) => [r[1], r[3]]).sort((x, y) => x - y), 1]
        for (let i = 0; i < e.length - 1; i += 2)
          if (e[i + 1] - e[i] > bv[1] - bv[0]) bv = [e[i] + 0.02, e[i + 1] - 0.02]
        b = [0.02, 0.98]
      } // ribbon windows: plain wall is a band, not a column
      F.set([b[0], b[1], bv[0], bv[1]], o + 8)
      w.forEach((r, i) => F.set([Math.min(0.999, r[0]) + Math.round(r[4] * 100), r[1], r[2], r[3]], o + 12 + i * 4))
    })
    const tt = new THREE.DataTexture(F, ROW * NT, rows, THREE.RGBAFormat, THREE.FloatType)
    tt.needsUpdate = true
    this.tt = tt
    this.row0 = row0
    const by = new Map(P.fronts.map((f) => [f.n, f])),
      ids = new Uint8Array(256 * 128 * nf)
    this.fr = J.fronts.map((f, k) => {
      const p = by.get(f.n)
      if (!p) return { ...f, miss: true }
      p.box.forEach(([x0, y0, x1, y1], i) => {
        const v = 1 + ((i * 97 + k * 31) % 255)
        for (let y = Math.max(0, Math.floor(y0 * 0.128) - 1); y <= Math.min(127, Math.ceil(y1 * 0.128)); y++)
          ids.fill(
            v,
            k * 32768 + y * 256 + Math.max(0, Math.floor(x0 * 0.256) - 1),
            k * 32768 + y * 256 + Math.min(255, Math.ceil(x1 * 0.256)) + 1
          )
      })
      return { ...f, p, mask: new Blob([new Uint8Array(fb, ...p.m)], { type: 'image/webp' }), layer: -1, a: 0 }
    })
    const ti = new THREE.DataArrayTexture(ids, 256, 128, nf)
    ti.format = THREE.RedIntegerFormat
    ti.type = THREE.UnsignedByteType
    ti.internalFormat = 'R8UI'
    ti.minFilter = ti.magFilter = THREE.NearestFilter
    ti.unpackAlignment = 1
    ti.needsUpdate = true
    this.uF = this.fr.map((f, k) => new THREE.Vector4(k, 0, 0, 0))
    this.M = layers(this.r, MW, MH, nm)
    this.S = layers(this.r, SW, SH, nf)
    this.B = layers(this.r, BW, BH, NB)
    this.slot = new Array(NB).fill(null)
    this.mat = patch(
      new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      {
        vd: 'attribute vec2 aS; attribute float aR; varying vec2 vS; flat varying float vR;',
        vb: 'vS=aS; vR=aR;',
        f0: true,
        post:
          '\n' +
          SKYPANE +
          buildPost +
          '\n' +
          'outgoingLight-=(reflectedLight.directDiffuse+reflectedLight.directSpecular)*clamp(gSh,0.,1.);\n',
        fd:
          FD(nf, J.runs, NT) +
          `const int GLS_=${J.modules.findIndex((m) => m.n === 'glass00_floor')},PRK_=${J.modules.findIndex((m) => m.n === 'park75_floor')};` +
          WALLS2,
        fm: FM,
        uniforms: {
          tFm: { value: this.M.tex },
          tFl: { value: this.S.tex },
          tFh: { value: this.B.tex },
          tFi: { value: ti },
          tFt: { value: tt },
          uFr: { value: this.uF }
        }
      },
      'facade'
    )
    this.mat.shadowSide = THREE.DoubleSide
    this.gpu = this.M.bytes + this.S.bytes + this.B.bytes + F.byteLength + ids.byteLength
    this.meshes = []
    const zm = new THREE.MeshBasicMaterial({
      colorWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 2
    })
    this.zm = zm // walls first as plain depth: nothing behind a house is shaded, and every wall pixel is shaded once
    this.handholds.balconies(this.W.meta.balc || [], balcKind)
    let tq = performance.now()
    for (const L of squares(J.chunks)) {
      const batch = shopsFor(L),
        nq = L.reduce((s, c) => s + c[4], 0) + batch.count,
        I16 = new Int16Array(wb, 0, J.qbytes / 2),
        U16 = new Uint16Array(wb, 0, J.qbytes / 2),
        U32 = new Uint32Array(wb, 0, J.qbytes / 4),
        V = new Float32Array(nq * 28),
        N8 = new Int8Array(nq * 16),
        I = nq * 4 > 65535 ? new Uint32Array(nq * 6) : new Uint16Array(nq * 6)
      let i = -1
      for (const [, ox, oz, q0, n1] of L)
        for (let j1 = 0; j1 < n1; j1++) {
          const h = (q0 + j1) * 14,
            ax = ox + I16[h] / 100,
            az = oz + I16[h + 1] / 100,
            bx = ox + I16[h + 2] / 100,
            bz = oz + I16[h + 3] / 100,
            l = Math.hypot(bx - ax, bz - az) || 1,
            nx = -(bz - az) / l,
            nz = (bx - ax) / l,
            r = U32[(h >> 1) + 6],
            v = ++i * 4,
            t = I16[h + 10] / 100 + (Math.abs(U16[h + 6] - U16[h + 7]) >= 35 ? 1000 : 0) // + 1000: the top slopes (gable)
          for (let j = 0; j < 4; j++) {
            const o = (i * 4 + j) * 7,
              e = j === 1 || j === 2
            V[o] = e ? bx : ax
            V[o + 1] = 40 + U16[h + 4 + [0, 1, 3, 2][j]] / 100
            V[o + 2] = e ? bz : az
            N8[(i * 4 + j) * 4] = Math.round(nx * 127)
            N8[(i * 4 + j) * 4 + 2] = Math.round(nz * 127)
            V[o + 4] = U16[h + (e ? 9 : 8)] / 100
            V[o + 5] = t
            V[o + 6] = r
          }
          I.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6)
        }
      batch.append(V, N8, I, i + 1)
      this.handholds.mesh(V, I, F, NT, { modules: J.modules, fronts: this.fr, skip: LUMI, shops: batch.openings })
      const g = new THREE.BufferGeometry(),
        ib = new THREE.InterleavedBuffer(V, 7)
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0))
      g.setAttribute('normal', new THREE.BufferAttribute(N8, 4, true))
      g.setAttribute('aS', new THREE.InterleavedBufferAttribute(ib, 2, 4))
      g.setAttribute('aR', new THREE.InterleavedBufferAttribute(ib, 1, 6))
      g.setIndex(new THREE.BufferAttribute(I, 1))
      g.computeBoundingSphere()
      const m = new THREE.Mesh(g, this.mat)
      m.castShadow = m.receiveShadow = true
      m.matrixAutoUpdate = false
      m.renderOrder = 5
      const z = new THREE.Mesh(g, zm)
      z.matrixAutoUpdate = false
      z.renderOrder = -12
      this.group.add(z, m)
      this.meshes.push(m)
      this.gpu += V.byteLength + N8.byteLength + I.byteLength
      if (performance.now() - tq > 5) {
        await pause()
        tq = performance.now()
      }
    }
    await this.eaves(J, wb, F, NT)
    this.addTrim(pos)
    houseParts(J, wb, F, NT, this.W, DATA, LUMI, this.handholds)
      .then((g) => {
        this.parts = g
        this.group.add(g)
        this.gpu += g.stats.bytes
      })
      .catch((e) => {
        this.partsError = e.message
        console.warn('house parts', e.message)
      })
    const sg = await signs(J).catch((e) => console.info('signs', e.message))
    if (sg) {
      this.signs = sg
      this.group.add(sg)
      const G_ = LAMPS.glow
      for (const [k, l] of G_)
        G_.set(
          k,
          l.filter((q) => q[2] !== 3.4)
        )
      for (const l of sg.glow) {
        const k = Math.floor(l[0] / 64) * 4096 + Math.floor(l[1] / 64)
        G_.has(k) ? G_.get(k).push(l) : G_.set(k, [l])
      } // the streak on the wet street has the colour of the sign above it, not an invented one
      this.gpu += sg.bytes
    }
    // pictures: all modules and the small copy of every front, before the switch
    const ix = new Map(P.mods.map((m, k) => [m[0], LOW ? P.mods_lo[k] : m.slice(1)])),
      one = async (L, k, blob, mask) => {
        await L.put(k, (await both(L, blob, mask, L === this.M ? 2.5 : 3)).lv, this.jobs)
      }
    await Promise.all([
      ...J.modules.map((m, k) => {
        const p = ix.get(m.n)
        if (!p) throw new Error('module ' + m.n)
        return one(this.M, k, new Blob([new Uint8Array(mb, ...p)], { type: 'image/webp' }))
      }),
      ...this.fr.map((f, k) =>
        f.miss ? 0 : one(this.S, k, new Blob([new Uint8Array(fb, ...f.p.lo)], { type: 'image/webp' }), f.mask)
      )
    ])
    this.fr.forEach((f, k) => {
      if (!f.miss) this.uF[k].w = 1
    })
    await Promise.all([warm(this.r, this.scene, this.camera, this.group), prime(this.r, this.meshes, this.jobs)])
    let t1 = performance.now()
    for (const l of [...(this.land?.items || [])]) {
      this.cuts.add(l.name)
      this.cut(l)
      if (performance.now() - t1 > 3) {
        await pause()
        t1 = performance.now()
      }
    }
    await this.job(() => {
      this.scene.add(this.group)
      this.group.visible = true
      this.old(true)
    })
  }
  // Detail near the camera only. All newly projecting sills and lintels fit
  // in one draw, including those from streamed tiles outside the centre.
  addTrim(pos) {
    const mat = patch(
      new THREE.MeshStandardMaterial({ roughness: 0.66 }),
      {
        // patch() multiplies world normals by the instance matrix. Correct
        // for its non-uniform scale so a chamfer catches light at its true angle.
        vd: 'varying vec3 vEdge;',
        vn: `vec3 scale2=vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),
          dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz));
          objectNormal/=scale2;`,
        vb: 'vEdge=vec3(position.zy+.5,step(scale2.y,.0082));',
        fd: 'varying vec3 vEdge;',
        fm: `float wear=texture2D(tW,vec2(vW.x+vW.z,vW.y)*.87).a-.5;
          float roll=smoothstep(.92,.99,vEdge.x);
          float lip=1.-smoothstep(.02,.08+fwidth(vEdge.y),abs(vEdge.y-.25));
          float edgeShade=(.64+.36*smoothstep(.10,.62,vEdge.x))*(1.-.33*lip*roll);
          float wet=uWet*(1.-uSnow);
          diffuseColor.rgb*=edgeShade*(1.+wear*.19-.13*wet);
          gR=clamp(mix(.71,.39,vEdge.z)+wear*.12-.17*wet,.16,.9);
          gM=.24*vEdge.z;
          float snow=smoothstep(.35,.8,gN.y)*uSnow;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.88)/max(vColor.rgb,vec3(.025)),snow);
          gE=diffuseColor.rgb*vColor.rgb*lampL(vW,9.);`
      },
      'window trim'
    )
    const shape = LOW ? new THREE.BoxGeometry() : moulding(1, 1, 1, 0.12, 0.06)
    const m = (this.trim = new THREE.InstancedMesh(shape, mat, LOW ? 1024 : DISTANCE.cinematic ? 6144 : 3072))
    m.name = 'Window sills and headers'
    m.frustumCulled = m.matrixAutoUpdate = false
    m.receiveShadow = true
    m.castShadow = !LOW
    m.renderOrder = 5
    m.setColorAt(0, new THREE.Color())
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.instanceColor.setUsage(THREE.DynamicDrawUsage)
    this.gpu += m.instanceMatrix.count * 76
    this.group.add(m)
    this.updateTrim(pos)
  }
  updateTrim(pos) {
    const m = this.trim,
      H = this.handholds,
      last = this.trimAt
    if (last && this.trimVersion === H.version && last.distanceToSquared(pos) < 6.25) return
    this.trimAt = new THREE.Vector3().copy(pos)
    this.trimVersion = H.version
    const radius = LOW ? 23 : 35 * DISTANCE.facades,
      decorative = 24 * DISTANCE.facades,
      pieces = []
    H.visit(
      pos.x,
      pos.z,
      radius,
      (p) => {
        if (p.decorative && LOW) return
        const x = pos.x - p.x,
          z = pos.z - p.z,
          along = Math.max(0, Math.abs(x * p.tx + z * p.tz) - p.width / 2)
        const d = along ** 2 + (x * p.tz - z * p.tx) ** 2 + (pos.y - p.y) ** 2
        if (d < (p.decorative ? decorative : radius) ** 2) pieces.push({ p, d })
      },
      true
    )
    if (pieces.length > m.instanceMatrix.count) pieces.sort((a, b) => a.d - b.d)
    m.count = Math.min(m.instanceMatrix.count, pieces.length)
    const matrix = new THREE.Matrix4(),
      tint = new THREE.Color()
    for (let i = 0; i < m.count; i++) {
      const { x, y, z, tx, tz, width, thickness, depth, kind, material, frame, seed, decorative } = pieces[i].p
      const upright = kind === 'jamb'
      // Turn the same extrusion upright for both sides of a doorway.
      const along = upright ? 0 : width,
        across = upright ? -width : 0
      const d = depth + 0.02,
        mid = depth - d / 2 // 2 cm into the wall
      matrix.set(
        tx * along,
        tx * across,
        -tz * d,
        x - tz * mid,
        upright ? thickness : 0,
        upright ? 0 : thickness,
        0,
        y - thickness / 2,
        tz * along,
        tz * across,
        tx * d,
        z + tx * mid,
        0,
        0,
        0,
        1
      )
      m.setMatrixAt(i, matrix)
      const c = kind === 'sill' ? 0.33 : material === 1 ? 0.43 : material === 2 ? 0.59 : material === 4 ? 0.35 : 0.49
      const k = 0.8 + 0.32 * rnd(seed * 51.7)
      if (decorative && frame > 0)
        tint.setRGB((frame & 255) / 255, ((frame >> 8) & 255) / 255, ((frame >> 16) & 255) / 255, THREE.SRGBColorSpace)
      else if (decorative) tint.setRGB(0.1, 0.095, 0.085)
      else if (kind === 'sill') tint.setRGB(c * 0.88, c * 0.93, c * 0.98)
      else tint.setRGB(c, c * 0.98, c * 0.93)
      m.setColorAt(i, tint.multiplyScalar(k))
    }
    m.visible = m.count > 0
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true
  }
  // eaves of the drawn houses: a tin edge that really stands out from the wall and throws its shadow on it
  async eaves(J, wb, F, NT) {
    const I16 = new Int16Array(wb, 0, J.qbytes / 2),
      U16 = new Uint16Array(wb, 0, J.qbytes / 2),
      U32 = new Uint32Array(wb, 0, J.qbytes / 4),
      TIN = [
        [0.085, 0.088, 0.092],
        [0.27, 0.05, 0.036],
        [0.4, 0.41, 0.41],
        [0.07, 0.17, 0.12],
        [0.035, 0.032, 0.03]
      ]
    const mat = patch(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
      {
        fm: 'if(gN.y>.5) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.88),uSnow*.95); gE=diffuseColor.rgb*lampL(vW,9.);'
      },
      'eaves'
    )
    let tq = performance.now(),
      P,
      N,
      C,
      I
    const cells = new Map()
    this.eave = []
    for (const [, ox, oz, q0, nq] of J.chunks) {
      const quad = (a, b, c, d, n, k) => {
        const o = P.length / 3
        P.push(...a, ...b, ...c, ...d)
        for (let i = 0; i < 4; i++) {
          N.push(...n)
          C.push(...k)
        }
        I.push(o, o + 1, o + 2, o, o + 2, o + 3)
      }
      for (let i = 0; i < nq; i++) {
        const h = (q0 + i) * 14,
          r = U32[(h >> 1) + 6] * NT * 4
        if (F[r + 52] < 0.5 || F[r + 28] > 0.5 || F[r + 2] < 3 || F[r + 2] - F[r + 7] < 2.4) continue
        const ya = 40 + U16[h + 6] / 100,
          yz = 40 + U16[h + 7] / 100
        if (Math.abs(ya - yz) > 0.06 || Math.abs(ya - F[r + 1] - F[r + 2]) > 0.4) continue
        const ax = ox + I16[h] / 100,
          az = oz + I16[h + 1] / 100,
          bx = ox + I16[h + 2] / 100,
          bz = oz + I16[h + 3] / 100,
          l = Math.hypot(bx - ax, bz - az)
        if (l < 1.2 || LUMI((ax + bx) / 2, (az + bz) / 2)) continue
        const ck = Math.floor(ax / 200) * 64 + Math.floor(az / 200),
          tx = (bx - ax) / l,
          tz = (bz - az) / l,
          nx = -tz,
          nz = tx,
          fl = Math.round(F[r + 52]),
          mt = F[r + 29],
          d = mt === 4 ? 0.09 : fl & 4 ? 0.5 : 0.36,
          t = mt === 4 ? 0.2 : 0.11,
          e = Math.min(d, 0.36),
          k = TIN[Math.floor(F[r + 59] / 8)] || TIN[0],
          u = [0.34, 0.33, 0.31],
          y = ya + 0.05,
          s = mt === 4 ? 0 : 0.09
        this.handholds.edge('eave', (ax + bx) / 2, y - s, (az + bz) / 2, tx, tz, l + 2 * e, d)
        if (!cells.has(ck)) cells.set(ck, [[], [], [], []])
        ;[P, N, C, I] = cells.get(ck)
        const p = (a, o, q) => [ax + tx * a + nx * o, q, az + tz * a + nz * o],
          A = -e,
          B = l + e
        quad(p(A, d, y - s - t), p(B, d, y - s - t), p(B, d, y - s), p(A, d, y - s), [nx, 0, nz], k)
        quad(p(A, d, y - s), p(B, d, y - s), p(B, -0.05, y), p(A, -0.05, y), [nx * 0.2, 0.98, nz * 0.2], k)
        quad(p(A, -0.05, y - s - t), p(B, -0.05, y - s - t), p(B, d, y - s - t), p(A, d, y - s - t), [0, -1, 0], u)
        quad(p(A, -0.05, y - s - t), p(A, d, y - s - t), p(A, d, y - s), p(A, -0.05, y), [-tx, 0, -tz], k)
        quad(p(B, d, y - s - t), p(B, -0.05, y - s - t), p(B, -0.05, y), p(B, d, y - s), [tx, 0, tz], k)
      }
      if (performance.now() - tq > 5) {
        await pause()
        tq = performance.now()
      }
    }
    for (const [P, N, C, I] of cells.values()) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3))
      g.setIndex(I)
      g.computeBoundingSphere()
      const m = new THREE.Mesh(g, mat)
      m.castShadow = false
      m.receiveShadow = true
      m.matrixAutoUpdate = false
      m.renderOrder = 5
      this.group.add(m)
      this.eave.push(m)
      this.gpu += P.length * 14
      if (performance.now() - tq > 5) {
        await pause()
        tq = performance.now()
      }
    }
  }
  // painted walls: last part of every chunk's index
  old(hide) {
    let j = 0
    for (const c of this.W.meta.chunks) {
      if (!c[2]) continue
      const m = this.W.chunks[j++]
      if (m && c[5] !== undefined) m.geometry.setDrawRange(0, hide ? c[5] : Infinity)
    }
  }
  show(on) {
    this.group.visible = on && this.state === 'on'
    this.old(this.group.visible)
  }
  // a surveyed building model took the place of the plain one: its walls go here too
  cut(l) {
    const inR = (r, x, z) => {
      let c = false
      for (let i = 0, j = r.length - 1; i < r.length; j = i++)
        if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0])
          c = !c
      return c
    }
    let n = 0
    for (const m of this.meshes) {
      const g = m.geometry,
        b = g.boundingSphere
      if (
        b.center.x + b.radius < l.min[0] ||
        b.center.x - b.radius > l.max[0] ||
        b.center.z + b.radius < l.min[2] ||
        b.center.z - b.radius > l.max[2]
      )
        continue
      const V = g.attributes.position.data.array,
        I = g.index.array
      let hit = 0
      for (let i = 0; i < I.length; i += 6) {
        const a = I[i] * 7,
          d = I[i + 1] * 7,
          ex = V[d] - V[a],
          ez = V[d + 2] - V[a + 2],
          L = Math.hypot(ex, ez) || 1,
          x = (V[a] + V[d]) / 2 + (ez / L) * 0.3,
          z = (V[a + 2] + V[d + 2]) / 2 - (ex / L) * 0.3
        if (I[i] !== I[i + 1] && l.footprint.some((r) => inR(r, x, z))) {
          I.fill(I[i], i, i + 6)
          hit++
        }
      }
      if (hit) {
        g.index.needsUpdate = true
        n += hit
      }
    }
    if (n) this.trimAt = null
    return n
  }
  // once per frame: which large pictures are wanted
  update(pos, dt = 0.016, land) {
    this.land = land
    if (this.state !== 'on') return
    // A locked shot uses one detail origin and lens. The actual eye still
    // controls parallax and reflections, even while the detail stays put.
    const c = this.camera,
      focus = DISTANCE.focus,
      origin = focus ?? c.position,
      lens = focus ? 1 : c.projectionMatrix.elements[5] / 1.6
    for (const m of this.eave || []) {
      const s = m.geometry.boundingSphere,
        d = (s.center.distanceTo(origin) - s.radius) / lens
      m.visible = d < (LOW ? 260 : 520 * DISTANCE.facades * (m.visible && !focus ? 1.06 : 1))
      m.castShadow = !LOW && d < 60 * DISTANCE.facades
    }
    this.parts?.tick(origin, lens)
    this.partsReady = !!this.parts || this.partsError !== undefined
    for (const l of GONE)
      if (!this.cuts.has(l.name)) {
        this.cuts.add(l.name)
        this.cut(l)
      }
    if (land?.items)
      for (const l of land.items)
        if (!this.cuts.has(l.name)) {
          this.cuts.add(l.name)
          this.cut(l)
          break
        }
    pos = focus ?? pos
    this.updateTrim(pos)
    // Keep the large texture array the same size. Prefer the visible side of
    // the street on foot, but never reshuffle the cache during a locked pan.
    const want = [],
      view = LOW || focus ? null : c.getWorldDirection(this.forward),
      now = performance.now()
    this.fr.forEach((f, k) => {
      if (f.miss || f.bad > now) return
      const dx = pos.x - f.x,
        dz = pos.z - f.z,
        t = Math.max(-f.w / 2, Math.min(f.w / 2, dx * f.nz - dz * f.nx)),
        side = dx * f.nx + dz * f.nz,
        d = Math.hypot(dx - f.nz * t, dz + f.nx * t, Math.max(0, pos.y - 130))
      if (side <= -2 || d >= REACH * (f.layer >= 0 ? 1.15 : 1)) return
      const behind = view && dx * view.x + dz * view.z > f.w / 2
      want.push([d * (f.layer >= 0 ? 0.88 : 1) * (behind ? 1.5 : 1), k])
    })
    want.sort((a, b) => a[0] - b[0])
    want.length = Math.min(want.length, NB)
    const ws = new Set(want.map((w) => w[1]))
    this.want = want.length
    for (const [, k] of want) {
      const f = this.fr[k]
      if (f.layer >= 0 || f.busy || this.loads >= 2) continue
      let s = this.slot.indexOf(null)
      // An upload owns its slot through its last mip and uniform update.
      if (s < 0) s = this.slot.findIndex((q) => !ws.has(q) && !this.fr[q].busy && this.fr[q].a <= 0)
      if (s < 0) continue
      if (this.slot[s] !== null) this.fr[this.slot[s]].layer = -1
      this.slot[s] = k
      this.fetch(f, k, s)
    }
    const spare = this.slot.includes(null)
    this.settled = true
    this.fr.forEach((f, k) => {
      if (!f.ok || f.layer < 0) {
        if (ws.has(k)) this.settled = false
        return
      }
      const target = ws.has(k) || spare ? 1 : 0
      f.a = Math.max(0, Math.min(1, f.a + (target ? dt * 1.6 : -dt * 2.5)))
      if (f.a !== target) this.settled = false
      this.uF[k].z = f.a
    })
  }
  async fetch(f, k, s) {
    f.busy = true
    f.ok = false
    this.loads++
    try {
      const b = await this.bin(DIR + `f_${f.n}.webp`),
        { lv } = await both(this.B, new Blob([b], { type: 'image/webp' }), f.mask, 2)
      await this.B.put(s, lv, this.jobs)
      await this.job(() => {
        f.layer = s
        f.a = 0
        f.ok = true
        this.uF[k].y = s
        this.uF[k].z = 0
      })
    } catch {
      f.bad = performance.now() + 30000
      if (this.slot[s] === k) this.slot[s] = null
    }
    f.busy = false
    this.loads--
  }
  get idle() {
    return (
      this.state === 'off' ||
      this.state === 'failed' ||
      (this.state === 'on' &&
        !this.jobs.length &&
        !this.loads &&
        this.partsReady === true &&
        this.settled === true &&
        !this.land?.items?.some((l) => !this.cuts.has(l.name)))
    )
  }
  stats() {
    return {
      state: this.state,
      error: this.error,
      ms: this.ms,
      dxt: this.M?.packed,
      gpuMB: Math.round(this.gpu / 1e5) / 10,
      downloadMB: Math.round(this.bytes / 1e5) / 10,
      big: this.fr.filter((f) => f.ok && f.layer >= 0).map((f) => f.n),
      want: this.want,
      partsError: this.partsError,
      unavailable: this.fr.filter((f) => f.miss || f.bad > performance.now()).map((f) => f.n)
    }
  }
}
