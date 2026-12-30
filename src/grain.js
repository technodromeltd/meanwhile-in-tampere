import { Tex, pack } from './texgpu.js'

// Keep the 256² detail independent of the scanned arrays. Brick and asphalt
// are always the first two layers. The third stores the granite slab.
export async function loadGrain(renderer, mode) {
  if (mode === '0') return null
  const tile = (name) =>
    pack({ src: [import.meta.env.BASE_URL + 'data/grain/' + name + '.png'], w: 256, h: 256, fmt: -1, flip: true, p: 0 })
  let map
  try {
    const layers = await Promise.all([
      tile('brick'),
      tile('asphalt'),
      mode === '1' || mode === 'full' || mode === 'all' || mode === 'mixed' ? tile('slab').catch(() => null) : null
    ])
    if (!layers[2]) layers.pop()
    map = new Tex(renderer, 256, 256, layers.length, { plain: true, an: 4, wrap: true })
    await Promise.all(layers.map(({ lv }, i) => map.put(i, lv)))
    // Mixed mode packs these three linear layers next to the generated
    // normal maps, leaving the third sampler for high-resolution scans.
    if (mode === 'mixed') map.tex.userData.tiles = layers.map(({ lv }) => lv[0])
    return map.tex
  } catch (error) {
    map?.tex.dispose()
    console.warn('Using base surfaces without grain', error)
    return null
  }
}

// Same patch widths in metres as tools/bake_surface_grain.py. The UV
// derivatives are calculated outside any material-dependent control flow.
export const grainGLSL = (texture) => `
#define SURFACE_GRAIN
${texture.image.depth === 3 ? '#define GRANITE_SLAB' : ''}
uniform highp sampler2DArray tGrain;
vec4 grainAt(vec2 p, vec2 dx, vec2 dy, float layer, float width) {
#ifdef MIXED_GROUND
  vec4 g = textureGrad(tN, vec3(p / width, float(L_MACRO + 1) + layer), dx / width, dy / width);
#else
  vec4 g = textureGrad(tGrain, vec3(p / width, layer), dx / width, dy / width);
#endif
  return (g * 255. - 128.) / 127.;
}
float grainWeight(float dist, vec2 dx, vec2 dy) {
  float footprint = max(dot(dx,dx),dot(dy,dy));
  return (1. - smoothstep(3., 9., dist)) * (1. - smoothstep(.000009, .000081, footprint));
}
`

// Both color and relief come from one packed tile. The same functions serve
// stand-alone walls, marks, bridges and the main ground shader.
export const replacementGLSL = `
#ifndef SCANS_ONLY
#define REPLACE_SURFACES
void clayBrick(vec2 p,vec2 dx,vec2 dy,out vec4 d,out vec4 n) {
  const vec2 size=vec2(.278,.084);
  vec2 q=p/size;
  q.x+=.5*mod(floor(q.y),2.);
  float seed=fract(sin(dot(floor(q),vec2(12.99,78.23)))*43758.5);
  vec4 g=grainAt(p+vec2(seed,fract(17.*seed))*.217,dx,dy,0.,.224);
  vec2 f=fract(q)-.5, edge=(.5-abs(f))*size;
  float px=max(max(length(dx),length(dy)),.00025);
  float nearWeight=1.-smoothstep(.007,.048,px);
  float gap=min(edge.x,edge.y)-.0047+.0027*g.b;
  float joint=(1.-smoothstep(-px,.001+px,gap))*nearWeight;
  float bevel=smoothstep(-.001,.001,gap)*(1.-smoothstep(.001,.0045,gap))*nearWeight;
  vec2 rim=(edge.x<edge.y ? vec2(sign(f.x),0.) : vec2(0.,sign(f.y)))*bevel;
  float kiln=1.+(.32*seed-.16)*nearWeight;
  vec3 clay=LM[L_RED_BRICK]*vec3(kiln, kiln*(.9+.2*seed), kiln);
  vec3 grout=vec3(.176,.154,.132)*(.85+.3*seed);
  d=vec4(mix(clay,grout,joint)*(1.+.67*g.b-.16*bevel),clamp(.78+.18*g.a+.09*joint,.2,1.));
  n=vec4(.8*g.xy+.48*rim,.62-.35*joint,1.-.26*joint-.13*bevel);
}
void roadSurface(vec2 p,vec2 dx,vec2 dy,vec2 field,out vec4 d,out vec4 n){
  // The shared noise map has two independent scales. Vary aggregate
  // exposure over decimetres and binder color across larger patches.
  vec2 offset=(field-.5)*vec2(.018,.035);
  vec4 g=grainAt(p+offset,dx,dy,1.,.320);
  float wear=smoothstep(.31,.67,field.x+.12*g.b);
  float tar=1.-smoothstep(.12,.33,field.y+.22*(field.x-.5)+.07*g.b);
  float stone=wear*(1.-tar);
  float pits=smoothstep(.32,.54,-g.b+.25*(.5-field.x))*(1.-tar);
  // When the stones become subpixel, leave broad changes in brightness
  // to the street's wear masks rather than amplifying the remaining noise.
  float detail=1.-smoothstep(.000001,.000012,max(dot(dx,dx),dot(dy,dy)));
  vec3 tone=mix(vec3(.89,.90,.93),vec3(1.11,1.09,1.04),wear);
  tone*=1.+.22*(field.y-.5)-.16*tar-.28*pits;
  tone=mix(vec3(1.),tone,.21+.64*detail);
  float light=1.+mix(.72,1.39,stone)*g.b;
  d=vec4(LM[L_ASPHALT]*tone*max(.08,light),clamp(.82+.29*g.a-.10*tar+.09*pits,.25,1.));
  n=vec4(g.xy*(.68+.46*stone),.49+.38*g.b-.16*pits,1.+min(0.,.34*g.b)-.14*pits);
}
void packedSurface(vec2 p,int l,vec2 dx,vec2 dy,out vec4 d,out vec4 n){
  if(l==L_RED_BRICK){ clayBrick(p,dx,dy,d,n); return; }
  roadSurface(p,dx,dy,textureGrad(tW,p*.47,dx*.47,dy*.47).ba,d,n);
}
#endif
`
