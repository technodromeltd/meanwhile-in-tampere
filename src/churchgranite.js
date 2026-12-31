// The local west and south rectified photographs show courses of mixed
// heights, short headers and long stretchers, with finer stone at openings.
// Project in world metres. The receding joints are filtered by the projected
// pixel size so they stay still when seen across Tuomiokirkonkatu.
export const graniteGLSL = `
vec3 blockSeed(vec2 id){
  vec3 p=fract(id.xyx*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.xxy+p.yzz)*p.zyx);
}

vec2 dressing(vec2 uv, out vec3 seed,out vec2 direction){
  // Larger stones span a double course. Split some of the others
  // horizontally, with different vertical joints in the two halves.
  const float H=.481;
  float row=floor(uv.y/H);
  vec3 r=blockSeed(vec2(row,7.2));
  float w=.59+.42*r.x;
  vec2 p=vec2(uv.x+w*r.y,uv.y);
  vec2 id=floor(p/vec2(w,H));
  p-=id*vec2(w,H);
  vec3 k=blockSeed(id);
  float h=H;
  if(k.x<.61){
    float split=H*(.4+.2*k.z);
    bool top=p.y>=split;
    if(top) p.y-=split;
    h=top?H-split:split;
    id.y+=top?.23:.58;
    k=blockSeed(id);
  }
  if(k.y<.56){
    float split=w*(.34+.32*k.z);
    if(p.x>=split){p.x-=split;w-=split;id.x+=.45;}
    else w=split;
  }
  seed=blockSeed(id+vec2(.73,.25));
  vec2 halfSize=vec2(w,h)*.5;
  direction=sign(p-halfSize);
  return halfSize-abs(p-halfSize);
}

void dressedStone(bool wall,inout vec3 c,inout vec3 n,inout float rough){
  vec3 pos=vW-vec3(390.389,97.08,-444.918);
  vec3 t=abs(n.y)>.75?vec3(.98872,0.,-.14977):normalize(vec3(n.z,0.,-n.x)+vec3(1.e-6,0.,0.));
  vec3 b=normalize(cross(n,t));
  // Use the original walk along the wall for cylindrical stair towers.
  vec2 p=wall ? vec2(vU.x,pos.y) : vec2(dot(t,pos),dot(b,pos));
  vec2 dx=dFdx(p),dy=dFdy(p);
  float px=max(.0001,max(length(dx),length(dy)));
  vec4 coarse=texture2D(tW,p*.36);
  vec4 fleck=texture2D(tW,p*1.72);
  vec2 chip=(coarse.rg-.5)*.045+(fleck.rg-.5)*.041;
  vec3 seed=vec3(.5);
  vec2 dir=vec2(0.);
  vec2 slope=(coarse.rg-.5)*1.72+(fleck.rg-.5)*1.3;
  float shade=1.;
  if(wall){
    vec2 gap=dressing(p+chip*.35,seed,dir);
    float d=min(gap.x,gap.y)+.018*(fleck.b-.5)+.011*(coarse.b-.5);
    float edge=.004+.003*seed.x;
    float cut=max(.001,px*.52);
    float joint=1.-smoothstep(edge-cut,edge+cut,d);
    float bevel=1.-smoothstep(edge,edge+.014+.024*coarse.a+cut,d);
    float near=1.-smoothstep(.028,.145,px);
    vec2 a=dir*(gap.x<gap.y?vec2(1.,0.):vec2(0.,1.));
    slope+=a*bevel*.55*near;
    slope+=(seed.xy-.5)*.21;
    shade*=1.-near*(.24*joint+.17*bevel);
    shade*=1.+near*bevel*(a.y*.21-a.x*.04);
    // Silver-grey, blue-grey and occasional buff or reddish blocks.
    vec3 tint=mix(vec3(.85,.935,1.02),vec3(1.02,1.,.92),smoothstep(.10,.62,seed.y));
    tint=mix(tint,vec3(1.23,.91,.65),.74*smoothstep(.70,.94,seed.y));
    c=tint*(.26+.32*seed.x);
    c=mix(c,vec3(.455,.449,.431),smoothstep(.1,.45,px));
    shade*=.83+.245*coarse.a+.085*seed.z;
    shade*=1.-.20*(1.-smoothstep(0.,1.1,vH+.55*coarse.a));
  } else {
    slope*=.42;
    shade*=.9+.14*coarse.a;
  }
  vec2 uv=p*1.18+seed.xy;
  vec3 grain=textureGrad(tLC,vec3(uv,1.),dx*1.18,dy*1.18).rgb;
  shade*=clamp(1.+.64*(fleck.b-.5)+.38*(coarse.b-.5),.55,1.5);
  c*=mix(grain,vec3(.42),.19)*shade;
  n=normalize(n+t*slope.x+b*slope.y);
  rough=clamp(.79+.16*seed.z-.12*fleck.a,.64,.98);
}

void oakGrain(inout vec3 c,inout vec3 n,inout float rough){
  vec3 p=vW-vec3(368.3582,97.08,-442.79464);
  vec2 u=vec2(dot(p.xz,vec2(.14977,.98872)),p.y);
  vec4 fine=texture2D(tW,u*vec2(5.2,.23));
  vec4 broad=texture2D(tW,u*vec2(1.05,.17));
  c*=clamp(.99+.75*(fine.b-.5)+.63*(broad.a-.5),.51,1.4);
  n=normalize(n+vec3(.15,0.,.99)*.38*(fine.r-.5));
  rough+=.18*(broad.a-.5);
}

void cathedralGlass(inout vec3 c,vec3 n,inout vec3 em){
  // The outside sees reflections and transmitted light, never a texture
  // of the generic apartment interiors used elsewhere in the city.
  vec3 pos=vW-vec3(390.389,97.08,-444.918);
  vec2 p=vec2(abs(n.x)>.7?dot(pos.xz,vec2(.14977,.98872)):dot(pos.xz,vec2(.98872,-.14977)),pos.y);
  vec2 q=mat2(1.,1.,-1.,1.)*p/.30;
  vec2 e=abs(fract(q)-.5);
  float w=max(.001,length(fwidth(q)));
  float bar=(1.-smoothstep(.01-.35*w,.01+.35*w,min(e.x,e.y)))*(1.-smoothstep(.1,.55,w));
  vec3 seed=texture2D(tW,p*.19).abr;
  float light=reflect(normalize(vW-cameraPosition),n).y;
  vec3 tint=mix(vec3(.075,.104,.121),vec3(.125,.196,.235),smoothstep(-.48,.5,light));
  tint=mix(tint,vec3(.17,.138,.100),.68*smoothstep(.78,.97,seed.y));
  c=tint*(.49+.44*seed.x)*(1.-.65*bar);
  vec2 west=vec2(dot(pos.xz,vec2(.14977,.98872))+2.,pos.y-12.9);
  if(abs(dot(pos.xz,vec2(.98872,-.14977))+17.6)<.12 && length(west)<3.54) {
    c*=mix(vec3(1.),vec3(.69,1.08,1.21),smoothstep(2.58,2.7,length(west)));
    c=mix(c,vec3(.32,.273,.157),.71*(1.-smoothstep(.41,.49,max(abs(west.x),abs(west.y)))));
  }
  em=c*vec3(1.,.73,.46)*(.48+.48*seed.z)*uNight;
}
`
