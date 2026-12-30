// What makes the cruise boat a real one from close by: wheelhouse and saloon to look into through the panes, slats with gaps, planks, painted steel with seams and wear,
// sunlight through the awning. All of it is worked out from the place on the boat, so it needs no picture and no further draw call.
export const paintVert = (s) =>
  s
    .replace('#include <common>', '#include <common>\nvarying vec3 vEy;')
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvEy=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;'
    )
// Y0: lower deck, Y1: upper deck
export const paintFrag = (s, Y0, Y1) => {
  const f = (v) => v.toFixed(3)
  return s
    .replace(
      '#include <common>',
      `#include <common>
uniform vec3 uHzC; varying vec3 vEy; float gR=.55; vec3 gI=vec3(0.),gN=vec3(0.),gC=vec3(0.);
float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
// through the pane: a room b0..b1 with a band of windows y0..y1 on all sides, daylight L; w = 1 with the light of the lamps
vec4 roomB(vec3 p,vec3 d,vec3 b0,vec3 b1,float y0,float y1,float st,bool wh){ vec3 iv=1./(d+vec3(1e-4)),t=max((b0-p)*iv,(b1-p)*iv); float m=min(t.x,min(t.y,t.z)); vec3 q=p+d*m,c; float o=0.;
  if(m==t.y) c=d.y>0.?vec3(.55,.55,.52):vec3(.11,.085,.06);
  else { float u=m==t.x?q.z:q.x; bool in_=q.y>y0&&q.y<y1&&abs(fract(u/st)-.5)<.42; if(in_){ o=1.; c=d.y>.015?mix(vec3(.92,.97,1.05),vec3(.55,.72,1.),clamp(d.y*2.,0.,1.)):d.y>-.02?vec3(.10,.13,.09):mix(vec3(.075,.105,.135),vec3(.42,.48,.54),smoothstep(.58,.80,n3(vec3(atan(d.x,d.z)*9.,-1.4/d.y*1.6,2.)))); } else c=q.y>y1?vec3(.5,.5,.47):q.y<y0?vec3(.20,.105,.05)*(.8+.4*step(.06,fract(u*5.))):vec3(.42,.42,.4); }
  if(wh){ float z=b1.z-.75,a=(z-p.z)*iv.z; vec3 k=p+d*a; if(a>0.&&a<m&&k.y<y0+.10){ c=vec3(.035,.038,.042); o=0.; if(k.y>y0-.02&&abs(k.x)<.75) c+=vec3(.05,.12,.10)*step(.5,fract(k.x*3.1)); m=a; } // desk with instruments
    z=b1.z-1.05; a=(z-p.z)*iv.z; k=p+d*a; if(a>0.&&a<m){ vec2 r=k.xy-vec2(-.42,y0+.02); float l=length(r); if(abs(l-.30)<.022||(l<.3&&abs(fract(atan(r.y,r.x)*.9549+.25)-.5)<.045/max(l*2.,.12))){ c=vec3(.22,.10,.04); o=0.; m=a; } }
    z=b1.z-1.40; a=(z-p.z)*iv.z; k=p+d*a; if(a>0.&&a<m){ vec2 r=k.xy-vec2(-.42,b0.y); if(length((r-vec2(0.,1.60))/vec2(.082,.115))<1.){ c=vec3(.36,.21,.15)*.8; o=0.; } if(r.y>1.64&&r.y<1.75&&abs(r.x)<.105-.25*max(0.,r.y-1.71)){ c=vec3(.62); o=0.; } if(r.y<1.47&&abs(r.x)<.25-.06*smoothstep(1.2,.95,r.y)-9.*max(0.,r.y-1.34)*max(0.,r.y-1.34)){ c=vec3(.03,.045,.09)*(1.-.35*step(abs(abs(r.x)-.17),.008)*step(r.y,1.3)); o=0.; } } } // the skipper
  else for(float i=0.;i<3.;i++){ float z=(d.z>0.?ceil(p.z/1.7)+i:floor(p.z/1.7)-i)*1.7,a=(z-p.z)*iv.z; vec3 k=p+d*a; if(a>0.&&a<m&&k.y<y0+.22&&abs(abs(k.x)-1.35)<.62){ c=vec3(.10,.025,.03)*(.8+.3*step(.5,fract(k.x*1.6))); o=0.; m=a; break; } }
  return vec4(c*mix(.30,1.,o),1.-o); }`
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  { vec3 b=vB,c=diffuseColor.rgb; gC=c; float up=b.y-${f(Y1)},fw=clamp(1.-length(fwidth(b))*22.,0.,1.);
    if(vE>.45&&vE<.65){ vec3 d=normalize(b-vEy); vec4 r=b.y>${f(Y1)}?roomB(b,d,vec3(-1.16,${f(Y1)},2.72),vec3(1.16,${f(Y1 + 1.95)},5.38),${f(Y1 + 0.9)},${f(Y1 + 1.75)},1.17,true):roomB(b,d,vec3(-2.2,${f(Y0)},-9.95),vec3(2.2,${f(Y0 + 2.2)},6.1),${f(Y0 + 0.92)},${f(Y0 + 1.85)},1.45,false);
      gI=r.rgb; diffuseColor.rgb=vec3(.004); gR=.035; gC=vec3(1.,.9,.75)*r.rgb*mix(.12,.9,r.w); }
    else if(abs(c.r-.3)<.002&&abs(c.g-.2)<.002&&up>.3&&abs(b.x)<1.42){ // benches: slats with a gap, grain along the board
      float v=abs(vBn.z)>.5||up>.52?(up-.51)/.14:(b.z+9.69-.6+.21-1.8483*floor((b.z+9.69-.6+.21)/1.8483))/.105; float e=min(fract(v),1.-fract(v)),k=floor(v),wid=up>.52?.14:.105; if(e*wid<.007&&abs(vBn.x)<.5&&v>.3&&v<(up>.52?2.7:3.7)) discard;
      float g=n3(vec3(b.x*2.4,(b.y+b.z)*95.,k*7.))*.6+n3(vec3(b.x*9.,(b.y+b.z)*210.,k*3.))*.4; diffuseColor.rgb=mix(vec3(.30,.165,.075),vec3(.40,.25,.125),h3(vec3(k,floor(b.z*.55),3.)))*(.72+.5*g)*mix(.55,1.,smoothstep(.007,.016,e*wid)); if(abs(abs(b.x)-1.15)<.012&&abs(e-.25)<.06) diffuseColor.rgb=vec3(.4,.39,.36); gR=.42; gN=vec3(0.,(g-.5)*.10*fw,(g-.5)*.10*fw); }
    else if(c.b>c.r*4.&&c.b>.2&&up>1.75){ float s=abs(fract((b.z+9.69)/1.42)-.5)*1.42,w=n3(b*vec3(2.,1.,1.1)); diffuseColor.rgb*=(.86+.28*w)*(1.-.35*smoothstep(.022,.0,s-.0)); gR=.92; gI=c*vec3(1.15,1.05,.95)*(vBn.y<0.?.62:.0)*(.8+.4*w)*(1.-.55*smoothstep(.028,.012,s)); gN=vec3(0.,0.,(w-.5)*.35); } // awning: cloth lit through by the sky, seams
    else if(up>-.02&&up<.035&&vBn.y>.5&&abs(c.r-.2)<.08){ float w=n3(b*vec3(1.6,1.,.7)),g=n3(b*160.); diffuseColor.rgb*=(.78+.42*w)*(.85+.3*g*fw)*(1.-.25*exp(-abs(abs(b.x)-2.2)*9.)); gR=.62+.25*w; gN=vec3((g-.5)*.12*fw); } // deck paint with sand in it, dirt along the edge
    else if(max(c.r,max(c.g,c.b))>.25||c.b>c.r*4.){ // painted steel: brush marks, weld seams, dirt from above, a little rust below
      float w=n3(b*vec3(3.,1.2,3.)),g=n3(b*vec3(60.,22.,60.)),dn=n3(vec3(b.x*14.,b.y*.9,b.z*14.)),lo=up>-.02?smoothstep(.22,.0,up):0.; float se=up>0.&&c.b>c.r*4.?smoothstep(.012,.003,abs(up-.62)):smoothstep(.010,.003,abs(fract(b.z/1.8+.31)-.5)*1.8)*step(.6,abs(vBn.x)); diffuseColor.rgb*=(.90+.16*w)*(1.-.16*dn*dn)*(1.-.22*lo)*(1.-.22*se*fw); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.085,.03),smoothstep(.66,.86,dn)*lo*.55*step(abs(vBn.y),.5)); gR=.34+.22*w; gN=vec3((g-.5),(w-.5)*.4,(g-.5))*.055*fw; }
    if(vE>1.&&c.r>.9) diffuseColor.rgb=vec3(.78,.77,.72); }`
    )
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor=gR;')
    .replace(
      '#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\n  normal=normalize(normal+mat3(viewMatrix)*gN);'
    )
    .replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance+=gI*uHzC*(1.-.9*uNight)*.8;'
    )
}
