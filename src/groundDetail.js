// Detail in world metres. Attenuate features as their projected width falls
// from three pixels to one, including oblique views at ground level.
export const groundDetail = `
#if defined(ADAPTIVE_GROUND) && defined(REPLACE_SURFACES) && !defined(MIXED_GROUND)
float keepFeature(float width, float px) {
  return smoothstep(1.,3.,width/max(px,.0001));
}

// Match the courses in bake_all_surfaces.py. Keep the integer ID in world
// space so a replaced stone, a chip and the dirt around it stay together.
void marketStone(vec2 p, vec2 dx, vec2 dy, float px, bool red, inout vec4 d, inout vec4 n) {
  vec2 size=red ? vec2(1.75/8.,1.75/16.) : vec2(1.6/11.,1.6/14.)/.86;
  vec2 q=p/size;
  q.x+=.5*mod(floor(q.y),2.);
  vec2 id=floor(q), f=fract(q)-.5;
  vec3 hash=fract(id.xyx*vec3(.1031,.1030,.0973));
  hash+=dot(hash,hash.yzx+33.33);
  vec3 seed=fract((hash.xxy+hash.yzz)*hash.zyx);
  vec4 grain=grainAt(p+seed.xy*.43,dx,dy,red ? 0. : 1.,red ? .236 : .31);
  vec4 wear=grainAt(p.yx,dx.yx,dy.yx,0.,1.47);
  vec2 edge=(.5-abs(f))*size;
  float corner=max(0.,.011-abs(edge.x-edge.y));
  float chip=smoothstep(.15,.55,wear.b+.38*grain.b);
  float gap=min(edge.x,edge.y)-.004-.003*seed.z-.27*corner
           -(red ? .003 : .007)*chip+.0022*grain.b+.003*wear.a;
  float joint=1.-smoothstep(-px,.0007+px,gap);
  float lip=(1.-joint)*(1.-smoothstep(.0,.004+px,gap));
  vec2 rim=edge.x<edge.y ? vec2(sign(f.x),0.) : vec2(0.,sign(f.y));
  vec3 tint=red ? mix(vec3(.71,.56,.47),vec3(1.29,1.43,1.51),seed.x)
                : mix(vec3(.70,.77,.85),vec3(1.32,1.21,1.15),seed.x);
  float pits=smoothstep(.26,.64,-grain.b+.13*wear.b);
  vec3 face=LM[red ? L_RED_CLINKER : L_SETT]*tint*(.87+.26*seed.y+.18*wear.b);
  face*=max(.25,1.+.47*grain.b-.20*pits-.12*lip);
  vec3 grout=vec3(.099,.087,.069)*max(.23,1.+.97*grain.b+.45*wear.b);
  float weight=keepFeature(.045,px);
  d.rgb=mix(d.rgb,mix(face,grout,joint),weight);
  d.a=mix(d.a,clamp(.77+.11*seed.z+.21*grain.a+.09*joint,.42,1.),weight);
  vec2 slope=.65*grain.xy+.26*wear.yx+rim*lip*.65;
  n=mix(n,vec4(slope,.61-.39*joint-.105*lip-.07*pits,.99-.18*joint-.09*lip),weight);
}

// The wheel mask follows the road, while ice, broken clods and grit live
// in world space. Keep the finest layer out of the distance.
void winterRoad(vec2 p,vec2 dx,vec2 dy,vec2 along,float lane,float tracks,
                float wheel,float patchiness,inout vec3 color,inout vec2 slope,inout float rough){
  float px=max(length(dx),length(dy));
  float weight=keepFeature(.043,px);
  if(weight<=.001) return;
  vec4 crust=grainAt(p,dx,dy,1.,2.81);
  vec4 grit=grainAt(p.yx,dx.yx,dy.yx,0.,.315);
  float broken=crust.b+.25*grit.b+.42*(patchiness-.5);
  float clod=smoothstep(-.05,.26,broken);
  float ice=1.-smoothstep(-.29,.02,broken);
  float snow=(1.-.84*wheel)*clod;
  vec3 base=mix(color,vec3(.49,.53,.58),.56*snow);
  base*=max(.48,1.+.32*grit.b+.29*crust.b-.27*ice);
  vec2 bump=crust.xy*(.54+.42*clod)+grit.yx*.68;
  // A partial tyre imprint along each side of the wheel lane. Two rows
  // of blocks meet a lengthwise groove. Melt and wear break the pattern.
  float crossLane=abs(lane)-.78+(patchiness-.5)*.24;
  float side=abs(crossLane);
  float track=tracks*(1.-smoothstep(.086,.126,side))*keepFeature(.022,px);
  if(track>.001){
    float phase=dot(p,along)+.46*side+.003*crust.b;
    float tooth=abs(fract(phase/.047)-.5)*.047;
    float bar=1.-smoothstep(.004-px,.005+px,tooth);
    float groove=1.-smoothstep(.003-px,.004+px,abs(side-.049));
    float stamp=max(groove,bar)*smoothstep(-.21,.20,broken+.1);
    base+=track*(vec3(.126,.136,.146)*stamp-.22*base*(1.-stamp));
    bump+=along*(.27*track*stamp*sign(fract(phase/.047)-.5));
  }
  color=mix(color,base,weight);
  slope+=weight*bump*(1.-.65*wheel);
  rough=mix(rough,clamp(rough+.16*snow-.17*ice+.12*grit.a,.14,.95),weight);
}
#endif

void marketPair(vec2 p,vec2 dx,vec2 dy,float red,out vec4 stone,out vec4 sn,out vec4 brick,out vec4 bn){
#if defined(ADAPTIVE_GROUND) && defined(REPLACE_SURFACES) && !defined(MIXED_GROUND)
  float px=max(length(dx),length(dy));
  if(textureSize(tD,0).x<=256 && px<.045){
    // Full analytic coverage below 15 mm per pixel. Sample the old
    // courses only in the transition band, and only on the visible side.
    stone=sn=brick=bn=vec4(0.);
    if(red<1.){
      if(px>.015) lay1(p*.86,L_SETT,dx*.86,dy*.86,stone,sn);
      marketStone(p,dx,dy,px,false,stone,sn);
    }
    if(red>0.){
      if(px>.015) lay1(p,L_RED_CLINKER,dx,dy,brick,bn);
      marketStone(p,dx,dy,px,true,brick,bn);
    }
    return;
  }
#endif
  lay1(p*.86,L_SETT,dx*.86,dy*.86,stone,sn);
  lay1(p,L_RED_CLINKER,dx,dy,brick,bn);
#if defined(MIXED_GROUND) && defined(REPLACE_SURFACES)
  // Vary mineral staining over multiple courses without replacing real
  // joint shapes, chipped corners, lichen or the color of individual bricks.
  vec2 field=textureGrad(tW,p*.127,dx*.127,dy*.127).ba-.5;
  float soil=clamp(.19-field.y+.44*field.x,0.,1.);
  vec3 wear=vec3(1.)+field.x*vec3(.22,.19,.15)-soil*vec3(.13,.16,.19);
  stone.rgb*=wear;
  brick.rgb*=wear*(1.+.14*field.y);
  sn.xy*=1.+.16*soil;
  bn.xy*=1.+.16*soil;
#endif
}
`
