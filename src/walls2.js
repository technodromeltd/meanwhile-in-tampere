// Two kinds of house that a cut-out photograph turns into cardboard, drawn for facades3d.js instead: offices behind a curtain of glass, and parking houses with open decks.
export const WALLS2 = `
// a climbing plant: leaves in three layers, thinner towards its edge; m 0..1 how dense it is here
vec4 ivy_(vec2 S,float m,float sd,float px,out vec2 n){
 n=vec2(0.); float a=0.; vec3 c=vec3(.012,.014,.008)*(.6+.8*sd); a=smoothstep(.35,.9,m)*.9; float fa=smoothstep(.03,.10,px);
 for(int i=0;i<3;i++){ float z=.15+.02*float(i),k=float(i)*17.3+sd*91.; vec2 p=S/z+vec2(k,k*1.7),ce=floor(p),f=fract(p)-.5; float r=h2(ce+k),r2=h1(r*91.7+k),an=(r-.5)*2.2-1.57; f-=(vec2(r2,h1(r2*37.))-.5)*.35; vec2 q=vec2(dot(f,vec2(cos(an),sin(an))),dot(f,vec2(-sin(an),cos(an)))); q.x+=.08; float d=length(q*vec2(1.,1.25+.9*q.x))*2.,on=(1.-smoothstep(.80,.92+px*6.,d))*step(r2*.92,m)*(1.-fa); if(on>0.){ vec3 l=mix(vec3(.024,.046,.013),vec3(.088,.130,.036),r2*.65+.12*float(i))*(.62+.5*(1.-d)+.35*smoothstep(.0,.05,abs(q.y))); c=mix(c,l,on); n=mix(n,(vec2(r,h1(r*7.))-.5)*1.1+vec2(0.,-.25),on); a=max(a,on); } }
 float g=texture2D(tW,S*.55+sd).b; { float g2=texture2D(tW,S*1.9+sd*3.).b; c=mix(c,mix(vec3(.016,.029,.009),vec3(.078,.112,.032),clamp(g*.6+g2*.7-.12,0.,1.)),fa); a=mix(a,smoothstep(.12,.62,m+(g-.5)*.6+(g2-.5)*.5),fa); } return vec4(c,a); }
// storey-high panes in thin bars that stand out a little, a band of opaque glass before every floor
vec3 curt_(vec2 S_,float gh,float gb,float fh,float n,float L,float tp,vec3 col,float sd,vec2 pr,vec2 aw,float px,out float g,out vec2 q_,out vec2 h_,out float id,out float ro,out vec3 wn){
 float s=S_.x,y=S_.y,kh=h1(sd*7.),np=max(1.,floor(L/(1.2+.6*kh)+.5)),pw=L/np,ci=clamp(floor(s/pw),0.,np-1.),x=s-(ci+.5)*pw,k=clamp(floor((y-gh)/fh),0.,max(n-1.,0.)),f=y-gh-k*fh,sp=k<.5?.16:mix(.55,1.05,h1(sd*13.)),e=h2(vec2(ci,k)+floor(sd*97.)),fa=smoothstep(.5,1.6,px);
 g=0.; id=0.; q_=vec2(0.); h_=vec2(.1); ro=.10; wn=vec3(0.); vec3 bar_=h1(sd*19.)<.62?vec3(.33,.34,.35):vec3(.05,.053,.058),ba_=mix(vec3(.085,.115,.125),mix(col,vec3(.30,.33,.34),h1(sd*29.)),.35+.4*h1(sd*31.)),c=ba_*(.88+.24*e);
 if(f>fh){ float t_=tp-y; c=mix(bar_*.9,ba_,step(.16,t_)); c*=1.-.5*ln_(t_-.17,.02,aw.y); ro=.35; return c; } // edge of the roof
 float st=k<.5||fh-sp<2.2?9.:sp+.62*(fh-sp),b=max(ln_(pw*.5-abs(x),.030,aw.x),max(ln_(f,.035,aw.y),max(ln_(f-sp,.025,aw.y),ln_(f-st,.02,aw.y)*step(.5,h1(sd*37.)))));
 float dn=.13*(1.-smoothstep(60.,110.,px*900.)),cov=pr.x>0.?step(pw*.5-x,dn*pr.x):step(pw*.5+x,-dn*pr.x); // the bar towards the viewer hides a strip of the pane
 if(f>sp){ g=1.-b; id=h1(ci*3.17+k*13.7+sd*91.); q_=vec2(x,f-.5*(sp+fh)); h_=vec2(pw*.5,.5*(fh-sp)); c=vec3(.03); g*=1.-cov*(1.-fa); }
 c=mix(c,bar_,b); c=mix(c,bar_*(pr.x>0.?.62:.9),cov*(1.-b)*(1.-fa)); if(b>.5||cov>.5) ro=.38; wn.x=(e-.5)*.02*(1.-b); return c; }
// decks one above the other: a breast of ribbed concrete, the dark deck behind with its beams, posts, lamps and the tops of the cars
vec3 park_(vec2 S_,float gb,float L,float tp,vec3 col,float sd,vec2 pr,vec2 aw,float px,out float ro,out vec3 wn,out vec3 em){
 float s=S_.x,H=tp-gb,n=max(1.,floor((H-1.)/2.9+.5)),fh=(H-1.05)/n,y=S_.y-gb,k=clamp(floor(y/fh),0.,n),f=y-k*fh,nb=max(1.,floor(L/5.2+.5)),bw=L/nb,bi=clamp(floor(s/bw),0.,nb-1.),x=s-(bi+.5)*bw,far=smoothstep(.25,.9,px); em=vec3(0.); wn=vec3(0.); ro=.9;
 float pb=k<.5?1.25:1.08,tb=fh-.34; vec4 d=pd(vec2(s,S_.y),L_CONCRETE),n_=pn(vec2(s,S_.y),L_CONCRETE); vec3 wl=col*mix(vec3(1.),d.rgb/LM[L_CONCRETE],.8)*mix(1.,n_.w,.7); vec2 h=vec2(bw*.5-.21,.5*(tb-pb)),q=vec2(x,f-.5*(tb+pb));
 if(k<n-.5&&abs(q.x)<h.x&&abs(q.y)<h.y){ vec2 p=q-pr*.24; if(abs(p.x)>h.x||p.y<-h.y||p.y>h.y) return wl*(p.y<-h.y?.95:p.y>h.y?.32:.55);
  vec3 o=vec3(s-pr.x*.24,f-pr.y*.24,0.),r=normalize(vec3(-pr,-1.)); float C_=fh-.16,t=min(17./-r.z,abs(r.y)<1e-4?99.:(r.y>0.?C_-o.y:-o.y)/r.y); vec3 a=o+r*t,c; float z=-a.z,li=0.;
  if(r.y>0.&&a.y>C_-.02){ c=vec3(.40)*(.62+.38*step(.09,abs(fract(z/2.6)-.5)))*(.9+.1*step(.5,fract(a.x/.6))); vec2 lp=vec2(fract(a.x/bw)-.5,min(abs(z-3.2),abs(z-9.5))); li=step(abs(lp.x)*bw,.75)*smoothstep(.09+px,.06,lp.y); } else if(a.y<.05) c=vec3(.13); else c=vec3(.33)*step(.3,h1(floor(a.x/bw)+k))+vec3(.05);
  float t5=5.6/-r.z; if(t5<t){ vec3 e=o+r*t5; if(abs(fract(e.x/bw+.5)-.5)*bw<.2){ c=vec3(.42); z=5.6; li=0.; } }
  for(int i=0;i<2;i++){ float zc=i==0?5.2:.95,tc=zc/-r.z; if(tc>t) continue; vec3 e=o+r*tc; float sl=floor(e.x/2.5),u=(fract(e.x/2.5)-.5)*2.5,hh=h1(sl*3.7+k*11.+sd*51.+float(i)*5.); if(hh<.34) continue; float tp_=1.40+.22*fract(hh*9.),wd=mix(.88,.60,smoothstep(.92,tp_,e.y)); if(e.y<tp_&&abs(u)<wd){ vec3 pc=hh<.5?vec3(.05,.052,.06):hh<.62?vec3(.50,.51,.52):hh<.74?vec3(.20,.21,.22):hh<.84?vec3(.10,.14,.24):hh<.92?vec3(.28,.03,.03):vec3(.62,.61,.58); c=e.y>.98&&e.y<tp_-.09&&abs(u)<wd-.09?vec3(.025,.03,.035):pc; z=zc; li=0.; } }
  float sk=exp(-z*.20)*(.55+.45*smoothstep(-1.,2.5,a.y)); em=mix(c*(vec3(.62,.70,.80)*sk+.055)*mix(1.,.55,far)*.62,c*vec3(1.,.90,.72)*(.10+.16*exp(-abs(z-3.2)*.35)),uNight)+li*vec3(1.,.95,.84)*mix(.55,2.2,uNight)*(1.-far); return vec3(.012); }
 // the concrete: ribs in the breast, joints, water marks below the top edge, a light edge of tin
 float br=f<pb&&k<n+.5?1.:0.,rb=abs(fract(s/.16)-.5)*2.,fr_=1.-smoothstep(.03,.10,aw.x); vec3 c=wl; if(br>.5&&f>.12&&f<pb-.12&&abs(x)<h.x) { c*=mix(.93,.80+.24*smoothstep(.25,.5,rb),fr_); wn.x=(fract(s/.16)-.5)*.5*fr_*step(rb,.6); }
 vec2 st=texture2D(tW,vec2(s*.43+sd,S_.y*.021)).ab; c*=1.-.38*smoothstep(.48,.74,st.x)*smoothstep(-.9,.0,f-pb)*br; c*=1.-.6*ln_(bw*.5-abs(x)+.0,.014,aw.x)-.45*ln_(f-pb+.12,.012,aw.y)*br; if(br>.5&&f>pb-.05) c=mix(c,vec3(.30,.31,.32),.7); wn+=vec3(n_.xy*.5,0.); return c; }
`

// behind the shop windows of the houses built by hand (landmarks.js): p in metres from the lower middle of the window, sz its size
export const SHOPROOM = `
vec3 wr_(float r){ r=fract(r); return r<.30?vec3(.58,.56,.51):r<.44?vec3(.05,.055,.07):r<.55?vec3(.42,.07,.06):r<.66?vec3(.07,.14,.30):r<.77?vec3(.52,.35,.11):r<.87?vec3(.13,.25,.15):vec3(.44,.29,.21); }
// spectacles: two rings, a bridge, the ends of the bows; m from the middle, r radius of a glass
float lens_(vec2 m,float r,float w,float a){ vec2 k=vec2(abs(m.x)-r*1.32,m.y); float d=abs(length(k*vec2(1.,1.18))-r); d=min(d,max(abs(m.y-r*.45),abs(m.x)-r*.42)); d=min(d,max(abs(m.y-r*.55),abs(abs(m.x)-r*2.65)-r*.38)); return 1.-smoothstep(w-a,w+a,d); }
// kd: 0 any shop, 3 a place to eat, 7 optician (the signs on these houses are real ones)
vec3 shop_(vec2 p,vec2 sz,vec2 pr,float sd,float px,int kd,out float le){
 le=0.; float D=4.2+2.5*h1(sd*7.3),RH=sz.y+.35,fa=smoothstep(.05,.35,px),kn=h1(sd*3.9); vec3 o=vec3(p,0.),d=normalize(vec3(-pr,-1.)),c; float ty=(d.y>0.?RH-o.y:-.45-o.y)/(abs(d.y)<1e-4?1e-4:d.y),tz=D/-d.z,t=min(ty,tz); vec3 a=o+d*t,ac=kn<.4?vec3(.52,.49,.44):kn<.7?vec3(.40,.42,.41):vec3(.46,.34,.24);
 if(ty<tz&&d.y>0.){ c=vec3(.40); vec2 q=(fract(vec2(a.x/1.3+sd,a.z/1.4))-.5)*vec2(1.3,1.4); le=mix(smoothstep(.13+px,.09,length(q)),.03,fa); } else if(ty<tz) c=kn<.5?vec3(.30,.21,.13):vec3(.34,.33,.31);
 else { vec2 ce=vec2(floor(a.x/.19),floor((a.y+.45)/.42)),f=vec2(fract(a.x/.19),fract((a.y+.45)/.42)); vec3 g=mix(ac*.42,wr_(h1(floor(ce.x/3.)*3.7+ce.y*11.3+sd*5.)),step(f.y,.45+.4*h2(ce+sd))*step(.1,f.x)); c=mix(mix(g,ac,step(.93,f.y)),ac*.75,fa); if(a.y>1.9) c=ac;
  if(kd==7){ c=vec3(.60,.60,.58); vec2 m=vec2((fract(a.x/.27)-.5)*.27,(fract((a.y+.45)/.21)-.5)*.21); float in_=step(abs(a.y-.95),.63)*step(.05,abs(fract(a.x/2.16)-.5)); c=mix(c,vec3(.045,.04,.04),lens_(m,.035,.006,.003)*in_*(1.-fa)); c*=1.-.35*step(.93,fract((a.y+.45)/.21))*in_; le=.10*in_*(1.-fa); }
  else if(kd==3){ c=mix(vec3(.24,.15,.09),ac*.6,step(1.15,a.y)); if(a.y>.95&&a.y<1.75){ vec2 b=vec2(fract(a.x/.10)-.5,fract(a.y/.40)); c=mix(vec3(.09,.06,.045),mix(vec3(.05,.10,.04),vec3(.36,.21,.07),h1(floor(a.x/.10)*3.3+sd)),step(abs(b.x),b.y<.5?.36:.14)*step(b.y,.78)*(1.-fa)); } } }
 c*=1.05-.45*(-a.z/D);
 for(int k=1;k>=0;k--){ float zz=k==1?2.0+.9*h1(sd*5.1):.45; vec3 q=o+d*(zz/-d.z); if(q.y<-.45||q.y>RH) continue; float cw=k==1?1.55:.72,cx=q.x/cw+sd*9.,ci=floor(cx),e=h1(ci*3.17+sd*37.+float(k)*5.),e2=h1(e*53.+.3),lx=(cx-ci-.5)*cw,on=0.,y=q.y+.45; vec3 oc=wr_(e*7.1);
  if(k==1){ if(e<.2) continue; float s_=floor(lx/.085); if(kn<.45){ on=step(abs(lx),.56)*step(.62+.2*h1(s_+e),y)*step(y,1.42); oc=wr_(h1(floor(s_/2.)*3.3+e*9.))*(.75+.25*sin(lx*74.)); on=max(on,step(abs(lx),.6)*step(abs(y-1.46),.022)); } else { on=step(abs(lx),.62)*step(y,1.38); float lv=floor(y/.34); oc=wr_(h1(floor(s_/2.)+lv*3.3+e*9.))*(fract(y/.34)>.86?1.5:1.); } }
  else { if(y<.62&&y>.0&&e>.15){ on=step(abs(lx),.31); oc=ac*1.15; } if(e>.38&&kn<.55){ float v=y-.62; on=max(on,max(step(length(vec2(lx,v-1.36)/vec2(.075,.11)),1.),step(abs(lx),mix(.10,.19,smoothstep(.7,1.15,v)))*step(.0,v)*step(v,1.22))); if(v>.0) oc=v>1.24?vec3(.42,.39,.35):v<.52?mix(wr_(e2*5.),vec3(.10,.11,.13),.6)*.8:mix(wr_(e2*3.+.13),vec3(.40,.38,.35),.45); } else if(e>.38){ float bh=.16+.42*e2; on=max(on,step(abs(lx),.11+.13*fract(e2*7.))*step(.62,y)*step(y,.62+bh)); if(y>.62+bh*.6) oc*=1.4; } }
  if(kd==7){ if(k==1){ on=step(abs(lx),.62)*step(y,.92); oc=y>.86?vec3(.62):vec3(.40,.28,.17); } else { vec2 m=vec2(lx,y-1.42); on=step(y,.55)*step(abs(lx),.31)*step(.15,e); oc=vec3(.58,.57,.54); if(e>.40&&abs(m.x)<.30&&abs(m.y)<.44){ on=1.; oc=mix(e2<.5?vec3(.64,.63,.60):vec3(.09,.20,.40),e2<.5?vec3(.03):vec3(.72),lens_(m-vec2(0.,.05),.085,.016,.005)); if(m.y<-.27&&m.y>-.34&&abs(m.x)<.2) oc=e2<.5?vec3(.10,.22,.42):vec3(.72); } else if(y>.55&&y<.97&&e<=.40&&e>.15){ on=max(lens_(vec2(lx,fract((y-.55)/.14)*.14-.07),.042,.009,.004),step(abs(lx),.012)); oc=vec3(.04); } } }
  else if(kd==3){ if(k==1){ on=max(step(abs(lx),.40)*step(abs(y-.73),.025),max(step(abs(lx),.03)*step(y,.72),step(abs(abs(lx)-.56),.17)*step(y,.86)*step(.40,y))); oc=vec3(.15,.09,.055); float d_=length(vec2(lx,y-1.95)/vec2(.17,.13)); if(d_<1.){ on=1.; oc=vec3(1.); le=max(le,1.2*smoothstep(1.,.8,d_)*(1.-fa)); on=0.; } } else { float lf=h2(floor(vec2(lx,y)*24.)+ci); on=e>.72?max(step(abs(lx),.15)*step(y,.62)*step(.30,y),step(length(vec2(lx,y-.95)/vec2(.27,.38)),.75+.3*lf)*step(.3,lf)):0.; oc=y<.62?vec3(.36,.34,.31):mix(vec3(.02,.05,.012),vec3(.08,.15,.035),lf); } }
  on*=1.-fa*.85; c=mix(c,oc*(.75+.5*smoothstep(.4,-.3,lx/cw)),on); le*=1.-on; }
 c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.58); return c*(.55+.5*c); }
`
// the sky in a pane is no even grey: patches of blue and of cloud, another piece in every sash
export const SKYPANE = `if(gG>.01){ vec3 V_=normalize(vW-cameraPosition),R_=reflect(V_,gN); vec2 cp=R_.xz/(abs(R_.y)+.30)*.62+uTime*.0012+gQ.z; float n_=texture2D(tW,cp*.17).a*.62+texture2D(tW,cp*.53+.3).a*.38,cl_s=smoothstep(.40,.62,n_); vec3 m_=mix(mix(vec3(.47,.57,.74),vec3(1.62,1.59,1.53),cl_s),vec3(1.),uNight), d_=reflectedLight.indirectSpecular*(m_-1.)*gG; outgoingLight+=d_; reflectedLight.indirectSpecular+=d_; }
`
export const LUMINARY = true // icons3d.js builds the Luminary block at the Tammela crossing; false gives the drawn house back
