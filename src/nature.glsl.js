// The ground outside the centre, close to the eye: what lies on the floor of each kind of wood, the rows and wheel tracks of the fields, mown stripes of
// pitches, beds of allotment gardens, paths with roots, foot prints in sand, quartz in the bedrock. The kinds come from one picture of 2 m a pixel over the
// 8 x 8 squares round the player (outer/nature.js; it lies in tOv, a place that the shader never read outside): woods R how dry, G share of conifers, B how
// wet, A wear by feet; fields R direction, B distance to the edge, A the crop. See KINDS in tools/nature/mix.py.
const f = (n) => ({
  color: `../nature/${n}_color.webp`,
  normal: `../nature/${n}_normal.webp`,
  orm: `../nature/${n}_orm.webp`
})
export const FLOORS = [
  { name: 'moss', size_m: 1.5, mean_albedo_linear: [0.072, 0.0904, 0.0285], files: f('moss') },
  { name: 'needles', size_m: 2.4, mean_albedo_linear: [0.0864, 0.0631, 0.0346], files: f('needles') },
  { name: 'litter', size_m: 1.8, mean_albedo_linear: [0.0805, 0.0647, 0.0363], files: f('litter') }
]
// ?autumn (trees3d.js knows the word as well): leaves on the floor of the woods and scattered over lawns; written into the shader only then
export const AUT = new URLSearchParams(location.search).has('autumn')
export const NATG = {
  read: `
 vec4 na_=vec4(0.),nx_=vec4(0.); float nc_=0.,nt_=0.,ne_=0.; vec3 nm_=vec3(0.); // nc_: the small number, nt_: how much of the surface has a colour of its own (nm_ its mean), the picture from the air then only shades it
 if(out_&&B+Y>.01&&dist<700.){ na_=texture2D(tOv,su); nx_=texelFetch(tOv,ivec2(fract(su+(vec2(fine,mid)-.5)*.0009)*1024.),0); nc_=floor(nx_.a*255.+.5); if(nc_==2.&&Y>.01){ B+=Y; Y=0.; mi.rgb=vec3(.3,0.,0.); } if(nc_>29.5&&nc_<30.5) nc_=0.; if(nc_>30.5&&nc_<31.5){ mi.g=mi.b=0.; } // 31: land that lies under shallow water
 } // number 2 on bare ground: a dry ditch or pond that the maps call water
`,
  pre: 'if(out_) fk=smoothstep(.30,.72,mi.r+(mid-.5)*.30+(mb.g-.5)*.16)*step(nc_*step(nc_,19.5),2.5);',
  md: 'if(out_){ if(nc_>.5&&nc_<2.5) md=max(md,.55+.45*smoothstep(.35,.6,mb.b)); else if(nc_>2.5&&nc_<19.5) md=0.; }',
  // needles, moss, leaves, lichen: which of them, and how they lie in patches
  wood: `
  if(out_&&fk>.01){ float dy_=na_.r+(mb.g-.5)*.40+(mid-.5)*.12,co_=clamp(na_.g+(mb.r-.5)*.5,0.,1.),we_=smoothstep(.42,.75,na_.b+(mb.g-.5)*.2),wr_=nc_>35.5?(nc_-36.)/164.:0.,a_=ma.r*.5+mb.b*.5,kT=1.-smoothstep(.28,.62,co_),kN=smoothstep(.40,.64,a_*.75+dy_*.42-.02)*(1.-we_),kL=smoothstep(.70,.86,dy_)*smoothstep(.44,.60,ma.b*.45+mb.g*.35+fine*.2)*(1.-kT*.7);
   vec4 e,en; vec3 em; lay2(p*2.1,L_MOSS,gx*2.1,gy*2.1,e,en); em=LM[L_MOSS]; float el_=dot(e.rgb,vec3(.3,.59,.11));
   vec3 tm_=mix(mix(vec3(.86,.94,1.),vec3(1.28,1.08,.80),smoothstep(.35,.75,dy_)),mix(vec3(1.65,1.42,1.10),vec3(1.75,.98,.95),smoothstep(.56,.70,mb.r)),we_); e.rgb*=tm_; em*=tm_;
   if(kL>.01){ vec3 lc_=mix(1.,el_/.078,.7)*vec3(.232,.222,.158)*(.62+.72*fine); e.rgb=mix(e.rgb,lc_,kL*.85); em=mix(em,vec3(.222,.212,.150),kL*.85); }
   kN=max(kN*(1.-kL*.85),wr_*.85); if(kN>.02){ lay2(p*1.05,L_NEEDLES,gx*1.05,gy*1.05,d2,n2); d2.rgb*=mix(vec3(1.),vec3(.92,.84,.80),wr_); e=mix(e,d2,kN); en=mix(en,n2,kN); em=mix(em,LM[L_NEEDLES],kN); }
   if(kT>.02){ lay2(p*1.1,L_LITTER,gx*1.1,gy*1.1,d2,n2); float gT=smoothstep(.36,.62,mb.b*.5+ma.g*.3+fine*.2+(na_.b-.3)*.25)*(1.-wr_); d2=mix(d2,d*vec4(.62,.72,.62,1.),gT*.9); n2=mix(n2,n,gT*.9); vec3 mT=mix(LM[L_LITTER],vec3(.085,.125,.035),gT*.9); e=mix(e,d2,kT); en=mix(en,n2,kT); em=mix(em,mT,kT); }
${AUT ? `   { vec4 al_,an_; lay2(p*1.35+3.1,L_LITTER,gx*1.35,gy*1.35,al_,an_); float ka_=clamp(kT*1.1+.30-we_*.2,0.,1.)*smoothstep(.30,.52,mb.r*.6+ma.b*.4+.10*kT+(fine-.5)*.2)*(1.-wr_*.6),re_=smoothstep(.60,.72,mb.g+.1*fine); vec3 ty_=mix(vec3(3.7,2.75,.62),vec3(3.5,1.35,.45),re_*.7),am_=LM[L_LITTER]*ty_; al_.rgb*=ty_; e=mix(e,al_,ka_*(1.-uSnow)); en=mix(en,an_,ka_); em=mix(em,am_,ka_*(1.-uSnow)); }\n` : ''}   d=mix(d,e,fk); n=mix(n,en,fk); mm=mix(mm,em,fk); nm_=em; nt_=fk; }
`,
  // light veins of quartz and feldspar in the bedrock
  vein: `if(out_&&dist<90.){ float vq_=dot(p,vec2(.62,.785))+(mb.g-.5)*5.+(ma.r-.5)*9.,vk_=floor(vq_/9.),vw_=.008+.035*h1(vk_*3.1+.7)*h1(vk_*9.1)+.012*mb.b,vd_=abs(fract(vq_/9.)-.3-.4*h1(vk_*1.7))*9.; float ve_=(1.-smoothstep(vw_*.6,vw_+pxl,vd_))*min(1.,vw_*2./pxl)*step(.45,h1(vk_*7.3))*smoothstep(.22,.34,mb.r+.12*fine); d2.rgb=mix(d2.rgb,mix(vec3(.38,.365,.34),vec3(.34,.27,.23),step(.75,h1(vk_*5.9)))*(.75+.5*fine),ve_*.85); }`,
  field: `
  if(out_&&nc_>30.5&&nc_<31.5){ lay2(p*1.1,L_LITTER,gx*1.1,gy*1.1,d2,n2); d=d2*vec4(.62,.66,.70,1.)*(.7+.6*ma.g); n=n2; mm=LM[L_LITTER]*.65; nm_=mm; nt_=1.; }
  if(out_&&nc_>2.5&&nc_<9.5){ float th_=nx_.r*3.14159265,ha_=h1(nx_.r*91.7+nc_),ac_=dot(p,vec2(-sin(th_),cos(th_))),al_=dot(p,vec2(cos(th_),sin(th_))),ed_=nx_.b*64.; vec3 cr=vec3(.118,.180,.044),so_=vec3(.098,.073,.050)*(.62+.76*fine); vec3 tx_=clamp(d.rgb/max(mm,.004),.35,2.2); tx_=mix(vec3(dot(tx_,vec3(.3,.59,.11))),tx_,.5); float g_=1.;
   if(nc_<3.5){ float mw_=step(.5,fract(ac_/11.)); cr*=mix(.90,1.10,mix(.5,mw_,smoothstep(.12,.04,pxl/11.))); d.rgb=cr*tx_; g_=0.; }
   else if(nc_<8.5){ float wv_=(ma.g-.5)*.5+(mb.g-.5)*.3;
    if(nc_<4.5) cr=mix(vec3(.150,.190,.052),vec3(.285,.235,.092),smoothstep(.25,.9,ha_+wv_*.6)); else if(nc_<5.5) cr=vec3(.400,.345,.022); else if(nc_<6.5) cr=mix(vec3(.105,.170,.042),vec3(.165,.185,.070),smoothstep(.45,.62,ma.b)); else if(nc_<7.5) cr=vec3(.215,.215,.082); else cr=vec3(.070,.120,.032);
    cr*=1.+wv_*.55; d.rgb=cr*tx_;
    if(nc_>6.5&&nc_<7.5){ float sw_=smoothstep(.95,.55,abs(fract(ac_/7.)-.5)*7.+(fine-.5)*.7); d.rgb=mix(d.rgb,vec3(.185,.205,.068)*(.55+.9*fine),sw_*.75); }
    if(nc_>7.5){ float rd_=abs(fract(ac_/.8)-.5)*.8,so2_=smoothstep(.20,.29,rd_+(fine-.5)*.13)*smoothstep(.45,.15,pxl); d.rgb=mix(d.rgb,so_,so2_); d.rgb*=1.+.35*(fine-.5); }
    if(nc_<6.5){ float nr_=nc_<5.5?1.:.35,rw_=smoothstep(.05,.012,pxl)*nr_; d.rgb=mix(d.rgb,so_*.8,rw_*smoothstep(.56,.80,abs(fract(ac_/.15)-.5)*2.+(fine-.5)*.5)*.55);
     float lw_=abs(abs(fract(ac_/18.)-.5)*18.-.9),ln_=(1.-smoothstep(.17,.23+pxl,lw_))*step(10.,ed_)*step(.4,18.*.5),rg_=1.-smoothstep(.17,.23+pxl,abs(abs(ed_-9.)-.9)); float tr_=max(ln_,rg_)*min(1.,.4/pxl)*nr_; d.rgb=mix(d.rgb,so_*mix(vec3(1.),vec3(.8,1.05,.7),smoothstep(.5,.7,mb.b)),tr_*.85); } }
   else { vec2 q=vec2(al_/5.4,ac_/1.62),ib=floor(q),fb=(q-ib)*vec2(5.4,1.62); float hb=h2(ib+.37),h3_=fract(hb*57.),bd=min(min(fb.x-.30,5.10-fb.x),min(fb.y-.20,1.42-fb.y)),in_=smoothstep(-pxl,.05+pxl,bd+(fine-.5)*.09),plot_=smoothstep(.55,.45,abs(fract(al_/10.8)-.5)*0.+step(.92,h2(floor(ib/vec2(2.,6.))+3.1))); vec3 lf=h3_<.22?vec3(.150,.250,.050):h3_<.5?vec3(.060,.120,.030):h3_<.72?vec3(.085,.155,.052):h3_<.86?vec3(.110,.150,.075):vec3(.300,.240,.130); float rs_=h3_<.86?abs(fract(fb.y/.34)-.5)*2.:0.,lv_=smoothstep(.85,.35,rs_+(fine-.5)*.9+(hb>.82?.9:0.)); lv_=mix(lv_,.55,smoothstep(.04,.12,pxl)); vec3 be_=mix(so_,lf*(.55+.9*fine),lv_); vec3 pa_=mix(vec3(.105,.150,.044)*tx_,vec3(.165,.140,.105)*(.7+.6*fine),smoothstep(.45,.6,mb.g)*.8); d.rgb=mix(pa_,be_,in_); cr=mix(vec3(.105,.120,.050),lf,.35); ne_=in_; }
   mm=cr; nm_=cr; nt_=smoothstep(640.,430.,dist); n.xy*=.8; }
  else if(out_&&nc_>.5&&nc_<2.5){ nm_=mix(vec3(.150,.178,.062),vec3(.080,.140,.040),smoothstep(.25,.6,na_.b))*(1.+(ma.g-.5)*.8); nt_=max(nt_,.55*(1.-fk)*(1.-rk_)*(1.-fi_)); d.rgb=mix(d.rgb,d.rgb/max(mm,.004)*nm_,.6); }
${AUT ? `  if(out_&&B>.2&&dist<120.&&nc_<2.5){ float pa_=smoothstep(.42,.70,ma.b*.6+mb.r*.4)*(1.-fk)*(1.-uSnow); vec2 q=p/.085; vec2 ib=floor(q); float lh_=h2(ib+.7),r_=length(q-ib-.5-.28*(vec2(h2(ib+3.1),h2(ib+8.3))-.5)),lf_=smoothstep(.40,.30,r_)*step(1.-.42*pa_,lh_); lf_=mix(lf_,.19*pa_,smoothstep(.02,.07,pxl)); vec3 lc_=mix(vec3(.42,.29,.035),vec3(.36,.13,.03),step(.8,fract(lh_*57.)))*(.7+.5*fract(lh_*91.)); d.rgb=mix(d.rgb*vec3(1.10,1.,.86),lc_,lf_); mm=mix(mm*vec3(1.10,1.,.86),vec3(.39,.25,.034),.19*pa_); }\n` : ''}`,
  // steps of bare feet in dry sand
  sand: `
#ifdef HITEX
 if(dist<22.){ float fw_=sa_*smoothstep(22.,9.,dist); for(int i=0;i<3;i++){ float a_=float(i)*1.31+.2,ca=cos(a_),sn_=sin(a_); vec2 q=mat2(ca,-sn_,sn_,ca)*p/vec2(.62,.42)+float(i)*5.7; float ln=floor(q.y); q.x+=h1(ln*3.1+float(i))*9.; float sp=floor(q.x); vec2 id=vec2(sp,ln)+float(i)*29.,j=vec2(h2(id),h2(id+9.))-.5; if(h1(floor(ln*.5)*4.7+floor(sp/11.)*2.9+float(i))>.42) continue;
  vec2 f=(vec2(fract(q.x),fract(q.y))-.5)*vec2(.62,.42)-vec2(j.x*.10,(mod(sp,2.)-.5)*.16+j.y*.06); float el=min(length(vec2((f.x-.035)/.075,f.y/.042)),length(vec2((f.x+.080)/.040,f.y/.032))),dp=smoothstep(1.3,.65,el),rim=smoothstep(.75,1.05,el)*smoothstep(1.5,1.1,el); d.rgb*=1.-(.20*dp-.05*rim)*fw_; n.xy-=normalize(vec2(ca*f.x*.12+sn_*f.y,-sn_*f.x*.12+ca*f.y)+1e-5)*rim*.34*fw_; } }
#endif
`,
  // trodden paths: earth and needles, roots across, wet places
  path: `
  float pw_=0.,wo_=0.,wp_=0.;
  if(out_&&gk>.01&&dist<700.&&max(mi.r,mi.g)<.6){ /* how many of the four cells round the place are path, by nearness: the gravel reaches a little over the cells of the path, and no edge of a cell may show on it */
   vec2 pc_=fract(su)*1024.-.5,pf_=fract(pc_); ivec2 pi_=ivec2(floor(pc_)); for(int i=0;i<4;i++){ ivec2 o_=ivec2(i&1,i>>1); float c_=floor(texelFetch(tOv,(pi_+o_)&1023,0).a*255.+.5),k_=(o_.x==1?pf_.x:1.-pf_.x)*(o_.y==1?pf_.y:1.-pf_.y); float a_=step(19.5,c_)*step(c_,22.5)+step(100.,c_); pw_+=k_*a_; wo_+=k_*a_*(1.-step(20.5,c_)*step(c_,22.5)); wp_+=k_*step(21.5,c_)*step(c_,22.5); }
   wo_/=max(pw_,1e-3); wp_/=max(pw_,1e-3); pw_=smoothstep(.03,.38,pw_+(mid-.5)*.10*step(.001,pw_)); }
  if(pw_>.004){ vec4 e,en; lay2(p*1.3,L_NEEDLES,gx*1.3,gy*1.3,e,en); float mu_=max(wp_,smoothstep(.45,.8,na_.b)); e.rgb=mix(vec3(dot(e.rgb,vec3(.3,.59,.11))),e.rgb,mix(.45,.9,wo_))*mix(vec3(1.25,1.12,1.02),vec3(.98,.86,.76),wo_)*(.85+.3*fine); vec4 gs_=pdg(p*1.9,L_GRAVEL,gx*1.9,gy*1.9); e.rgb=mix(e.rgb,gs_.rgb*vec3(.52,.44,.37),.35*smoothstep(.45,.62,mb.r));
   float mw_=mu_*smoothstep(.48,.62,ma.b*.6+mb.b*.4); e.rgb*=1.-.45*mw_; e.a=mix(e.a,.45,mw_*.8);
   if(wo_>.5&&dist<45.){ float r1=texture2D(tW,p*vec2(.11,.17)+.13).a,r2=texture2D(tW,p.yx*vec2(.15,.09)+.61).a,w1=abs(r1-.5),w2=abs(r2-.47),gr1=length(vec2(dFdx(r1),dFdy(r1)))/pxl,gr2=length(vec2(dFdx(r2),dFdy(r2)))/pxl; float t1=w1/max(gr1,.04),t2=w2/max(gr2,.04),ro_=max(1.-smoothstep(.014,.030+pxl,t1),1.-smoothstep(.010,.024+pxl,t2))*smoothstep(.52,.66,mb.g+.1*fine)*min(1.,.05/pxl)*smoothstep(45.,25.,dist)*(1.-mw_); e.rgb=mix(e.rgb,vec3(.082,.062,.048)*(.55+.9*fine),ro_*.8); en.z=mix(en.z,1.,ro_); e.rgb*=1.-.35*(1.-ro_)*(1.-smoothstep(.04,.10,min(t1,t2)))*smoothstep(.52,.66,mb.g+.1*fine); }
   float w_=gk*.93*pw_; d=mix(d,e,w_); n=mix(n,en,w_); mm=mix(mm,LM[L_NEEDLES]*mix(1.1,.9,wo_),w_); nm_=mm; nt_=w_*Y; gv_*=1.-w_; }
`,
  far: 'if(nt_>.001) og=mix(og,nm_*clamp(.6*pt+.4,.72,1.28),nt_);'
}
