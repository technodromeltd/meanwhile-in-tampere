// The floor, woodwork and cloth are only used inside the cathedral.
// Pack the grain/roughness and relief maps in the game's texture worker.
import { photo } from './texgpu.js'

export async function finishes(r, low) {
  const base = import.meta.env.BASE_URL + 'photo/'
  const map = (files, mix) =>
    photo(
      r,
      files.map((file) => base + file),
      0,
      0,
      { an: low ? 2 : 8, wrap: true, max: low ? 512 : 1024, mix }
    )
  const [wood, stone, pile] = await Promise.all([
    // Red grain, roughness, OpenGL normal XY.
    map(
      ['diff', 'rough', 'nor_gl'].map((n) => 'church/wood_table_001_' + n + '_1k.jpg'),
      0x9840
    ),
    // Fine-grained granite, coarse aggregate and normal XY.
    map(
      ['25_granite_kerb_color', '28_concrete_aggregate_color', '25_granite_kerb_normal'].map(
        (n) => 'materials/' + n + '.webp'
      ),
      0x9840
    ),
    map(['church/velour_velvet_nor_gl_1k.jpg'])
  ])
  return { woodMap: { value: wood }, stoneMap: { value: stone }, pileMap: { value: pile } }
}

export const surfaces = (atlas) => `
uniform sampler2D woodMap,stoneMap,pileMap;

// Tangents from the unwrapped surface, so that the relief also follows
// mirrored benches, turned mouldings and the folds of the altar cloth.
vec3 relief(vec3 n,vec2 st,vec2 slope){
  vec3 a=cross(dFdy(vP),n),b=cross(n,dFdx(vP));
  vec2 x=dFdx(st),y=dFdy(st);
  vec3 t=a*x.x+b*y.x,h=a*x.y+b*y.y;
  return normalize(n+(t*slope.x+h*slope.y)*inversesqrt(max(1.e-16,max(dot(t,t),dot(h,h)))));
}

// Distance across a moulded edge in metres, filtered once it is subpixel.
float lineAt(float d,float width,float pixel){
  float w=max(.0001,pixel*.55);
  return (1.-smoothstep(width-w,width+w,abs(d)))*min(1.,width/w);
}

void timber(vec2 u,bool panel,inout vec3 c,inout vec3 n,out float gloss,out float rough){
  vec2 st=u.yx;
  float light=1., seed=0.;
  // The cut stays constant over a whole seat, including its rounded ends.
  float row=floor((vP.z-7.2)/.93+.5);
  bool nave=vP.y<1.17 && vP.z>6.8 && vP.z<32.8 && abs(vP.x)>1.1;
  float cut=nave?fract(.618*row+.23*sign(vP.x)):0.;
  vec2 slope=vec2(0.);
  if(panel){
    // Recessed fields between the stiles. The grain changes direction on
    // the transverse rails. Board dimensions stay constant down the aisle.
    const float span=.30833;
    float part=floor(u.x/span);
    seed=h1(vec2(part,nave?row+cut:0.));
    vec2 p=vec2(u.x-span*(part+.5),u.y-.386);
    vec2 edge=vec2(.132,.292)-abs(p);
    bool side=edge.x<edge.y;
    float d=min(edge.x,edge.y),w=max(.0004,fwidth(d));
    float inner=smoothstep(.001-w,.013+w,d);
    float groove=lineAt(d-.004,.003,w), bead=lineAt(d-.015,.002,w);
    light=mix(1.02,.77+.28*seed,inner)*(1.-.52*groove-.28*bead);
    light*=1.-.25*lineAt(d-.018,.015,w);
    vec2 axis=side?vec2(sign(p.x),0.):vec2(0.,sign(p.y));
    slope=axis*(.42*lineAt(d,.004,w)-.48*lineAt(d-.01,.005,w));
    light+=dot(slope,vec2(-.21,.43));
    st=(!side && d<0. ? u.yx : u.xy)+vec2(seed,.63*seed);
  }
  // Time and hands have softened the finish on the tops and outer edges.
  float handEdge=0.;
  if(nave) {
    st+=vec2(.75*cut,fract(cut*3.1));
    c*=mix(vec3(.93,.90,.86),vec3(1.05,1.08,1.10),cut);
    handEdge=(1.-smoothstep(.0,.048,abs(vP.y-.93)))*smoothstep(-.4,.75,n.y);
    float wear=texture2D(tN,vec2(vP.x*.73,vP.z*1.41)).b;
    c*=vec3(1.,1.04,.98)+handEdge*wear*vec3(.23,.32,.35);
    c*=.76+.24*smoothstep(0.,.17,vP.y);
  }
  vec2 scale=vec2(1.14,.73);
  // Different boards select different strips of the same slab. Use the
  // continuous coordinates to avoid blurry lines where the grain restarts.
  vec2 du=dFdx(u),dv=dFdy(u);
  vec2 dx=panel?du:du.yx,dy=panel?dv:dv.yx;
  vec4 a=textureGrad(woodMap,st*scale,dx*scale,dy*scale);
  float grain=clamp(1.+(a.r-.245)*3.35,.49,1.56);
  float hand=pow(max(0.,n.y),4.);
  c*=light*grain*vec3(1.,1.04,.93);
  c*=1.+.17*hand;
  if(panel)c*=vec3(1.18,1.22,1.17);
  // French polish is satin on the backs, burnished along horizontal edges.
  rough=clamp(.24+.54*a.g-.08*hand-.035*handEdge,.20,.53);
  gloss=(panel?.23:.33)+.10*hand;
  vec2 grainN=(a.ba-.5)*vec2(1.8,-1.8);
  n=relief(n,u,slope+(panel?grainN:grainN.yx));
}

void pewEnd(vec2 p,inout vec3 c,inout vec3 n,out float gloss,out float rough){
  // The atlas photograph only covers the upper carving. Avoid stretching
  // its lowest texel to fill the sides of the base and armrest.
  vec4 region=vec4(${atlas.pewend.slice(0, 4).join(',')});
  vec2 q=vec2((p.x+.24)/.38,1.-(p.y-.45)/.7);
  vec2 uv=mix(region.xy,region.zw,clamp(q,.005,.995));
  vec3 paint=texture2D(tA,uv).rgb;
  float amount=smoothstep(.49,.69,p.y)*(1.-smoothstep(.95,1.,q.x));
  timber(p.yx,false,c,n,gloss,rough);
  // The actual flower from the photograph, with a round-over on each
  // petal. Fold six sectors onto the positive horizontal axis.
  vec2 xy=p-vec2(-.05,.921);
  float r=length(xy),w=max(.0004,fwidth(p.x)+fwidth(p.y));
  vec2 v=abs(xy);
  if(dot(v,vec2(-.5,.8660254))>0.)
    v=vec2(.5*v.x+.8660254*v.y,.5*v.y-.8660254*v.x);
  float petal=length(v-vec2(.066,0.));
  float d=min(min(petal,r)-.026,abs(r-.122)-.005);
  float recess=lineAt(d,.004,w);
  float rim=lineAt(d+.006,.003,w);
  vec2 slope=vec2(dFdx(d),dFdy(d))/w;
  float shadow=lineAt(r-.081,.037,w)*smoothstep(.028,.033,petal);
  vec3 gradient=cross(dFdy(vP),n)*slope.x+cross(n,dFdx(vP))*slope.y;
  vec3 axis=gradient*inversesqrt(max(1.e-16,dot(gradient,gradient)));
  float level=lineAt(d-.004,.003,w)-rim;
  n=normalize(n-.58*axis*level);
  c*=mix(1.,clamp(.97+1.35*(paint.r-.41),.42,1.42),amount);
  c*=1.-.52*recess-.22*shadow+.13*rim+.39*n.y;
  c*=1.-.28*lineAt(p.y-.755,.0018,w)*step(abs(p.x+.05),.146);
  c*=.64+.36*smoothstep(.018,.19,p.y);
}

void masonry(vec2 st,bool slab,inout vec3 c,inout vec3 n,out float gloss,out float rough){
  vec4 stone=texture2D(stoneMap,st*1.42);
  vec4 grit=texture2D(stoneMap,st.yx*2.85+.08);
  float fleck=(stone.r-.555)*1.58+(grit.g-.60)*.86;
  c*=clamp(1.+fleck,.41,1.44)*vec3(.97,.99,1.02);
  bool honed=slab||(vP.z>34. && n.y>.55);
  gloss=honed?.28:.12;
  rough=(honed?.32:.54)+.28*fleck;
  n=relief(n,st,(stone.ba-.5)*(honed?.29:.51));
  if(vP.z>34. && vP.y<1.7){
    float x=abs(vP.x);
    if(vP.y>1.655 && n.y>.5){
      float a=length(vec2(abs(x-1.4)-.15,vP.z-39.1));
      float b=length(vec2(x-.928,vP.z-39.05));
      c*=1.-.78*exp(-max(0.,min(a-.048,b-.055))*29.);
    }
    if(vP.z>35.67 && vP.z<35.99 && vP.y<1.185){
      c*=1.-.53*exp(-max(0.,1.18-vP.y)*14.);
      c*=1.-.36*exp(-abs(.68-vP.y)*22.);
    }
    if(slab && n.z<-.6) c*=1.-.62*exp(-abs(mod(vP.y+.031,.17)-.16)*44.);
  }
}

void tiles(inout vec3 c,inout vec3 n,out float gloss,out float rough){
  // Pale square tiles with narrow grout, a small eased edge and subtle
  // changes in the normal and roughness across adjoining stones.
  vec2 p=vP.xz;
  vec2 id=floor(p*4.);
  vec2 cell=fract(p*4.)-.5;
  float seed=h1(id);
  vec2 dp=dFdx(p),dq=dFdy(p);
  vec4 grain=textureGrad(stoneMap,p*1.16+vec2(seed,.71*seed),dp*1.16,dq*1.16);
  vec4 fine=texture2D(stoneMap,p.yx*2.15);
  float chips=(grain.g-.60)*1.1+(fine.r-.56)*.93;
  vec2 d=(.5-abs(cell))*.25;
  float dist=min(d.x,d.y),pixel=max(length(dp),length(dq));
  float joint=lineAt(dist,.0014,pixel);
  vec2 axis=d.x<d.y?vec2(sign(cell.x),0.):vec2(0.,sign(cell.y));
  float lip=lineAt(dist-.0026,.0015,pixel);
  vec2 slope=axis*lip*.16+(grain.ba-.5)*.24+vec2(seed-.5,h1(id.yx)-.5)*.026;
  n=normalize(n+vec3(slope.x,0.,slope.y));
  c*=vec3(.97,1.,1.04)*(.93+.14*seed)*clamp(1.+chips,.54,1.43);
  c*=1.-.36*joint+.06*lip*dot(axis,vec2(.6,-1.));
  rough=.33+.09*seed+.21*joint+.23*chips;
  gloss=.34*(1.-joint);
  // Contact shade beneath the edge of the carpet and along risers.
  c*=1.-.36*exp(-abs(abs(p.x)-.68)*62.)*step(p.y,37.99);
  if(vP.y<.03 && abs(p.x)<7.2) {
    c*=1.-.52*exp(-abs(p.y-34.2)*18.);
    // The small contacts of the inner pew ends fall between lightmap samples.
    float row=clamp(floor((p.y-7.2)/.93+.5),0.,27.);
    float endZ=row*.93+7.2+(row==27.?-.08:.08);
    vec2 gap=max(abs(vec2(abs(p.x)-1.165,p.y-endZ))-vec2(.035,.34),0.);
    c*=1.-.69*exp(-length(gap)*26.);
  }
  if(vP.y>.48) {
    vec2 rail=max(abs(vec2(abs(p.x)-3.123,p.y-35.64))-vec2(2.11,.26),0.);
    vec2 step0=max(abs(p-vec2(0.,39.2))-vec2(2.59,.89),0.);
    float gap=min(min(length(rail),length(step0)),min(40.2-p.y,7.2-abs(p.x)));
    c*=1.-.58*exp(-max(0.,gap)*16.);
  }
}

void cloth(vec2 st,vec3 eye,inout vec3 c,inout vec3 n){
  vec2 pile=texture2D(pileMap,st*1.68).rg-.5;
  float wear=texture2D(tN,st*.92).b;
  float velvet=pow(1.-clamp(dot(n,eye),0.,1.),2.);
  c*=clamp(.84+.30*wear+dot(pile,vec2(2.9,-2.)),.58,1.35);
  c*=1.+velvet*.63;
  if(vP.z>35.35 && vP.z<35.72 && vP.y>.55 && vP.y<.71)
    c*=1.-.49*exp(-abs(35.71-vP.z)*13.);
  n=relief(n,st,pile*.93);
  if(vP.y<.53 && abs(vP.x)<.7){
    float d=.68-abs(vP.x),w=fwidth(d);
    // Foot traffic gently flattens the pile down the centre.
    float track=smoothstep(.04,.48,d+.13*(wear-.5));
    c*=1.+.085*track;
    float binding=1.-smoothstep(.013-w,.017+w,d);
    float stitch=lineAt(d-.011,.001,w);
    float thread=cos((vP.z+vP.y)*1280.)*(1.-smoothstep(.001,.005,fwidth(vP.z+vP.y)));
    c*=1.-.42*binding+.23*stitch+.12*binding*thread;
  }
}
`
