import * as T from 'three'
import { patch, U } from '../../shared.js'

// The beer after the sauna: a pint glass with a thick bottom, dew on it, and what is in it. The beer stays level however the glass is
// held: its body fills the whole glass and is cut off at the height of the surface; through the cut one sees its far side, which is
// painted as the foam on top. y runs along the glass, 0 is where the hand holds it.
export const RIM = 0.078, // the edge one drinks from
  MOUTH = 0.039, // and how far it is from the middle
  FULL = 0.066 // the surface in a full glass

const lathe = (pts) =>
  new T.LatheGeometry(
    pts.map(([r, y]) => new T.Vector2(Math.max(r, 1e-4), y)),
    56
  )
const NIGHT = 'lampL(vW,1.)+uNight*vec3(1.,.56,.24)*.13'

export function makeBeer() {
  const u = { uLev: { value: 0 }, uFoam: { value: 0.016 }, uMost: { value: FULL } },
    vd = 'varying vec3 vL;',
    vb = 'vL=position;',
    fd = `varying vec3 vL; uniform float uLev,uFoam,uMost;
    float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y); }`,
    beer = new T.Mesh(
      lathe([
        [0, -0.058],
        [0.0278, -0.058],
        [0.0292, -0.055],
        [0.0385, RIM - 0.002]
      ]),
      patch(
        new T.MeshStandardMaterial({ roughness: 0.2, side: T.DoubleSide }),
        {
          uniforms: u,
          vd,
          vb,
          fd,
          fm: `float deep=uLev-vW.y; if(deep<0.) discard;
          float al=atan(vL.z,vL.x),fo=0.;
          if(gl_FrontFacing){
            // foam on top, its lower edge is never straight
            fo=smoothstep(.0012,-.0012,deep-uFoam-.0022*(n2(vec2(al*5.,1.))-.5));
            float e=abs(dot(normalize(cameraPosition-vW),gN));
            vec3 c=mix(vec3(.62,.215,.012),vec3(.93,.47,.05),smoothstep(-.058,.055,vL.y))*mix(.42,1.08,smoothstep(.0,.75,e));
            // bubbles go up in a few rows
            float col=al*9.,i=floor(col),f=fract(col)-.5,sp=h2(vec2(i,3.)),y=vL.y*210.-uTime*(2.2+3.*sp),j=floor(y); vec2 b=vec2(f+.5*(h2(vec2(i,j))-.5),fract(y)-.5);
            c+=vec3(.75,.55,.24)*step(.45,sp)*step(.35,h2(vec2(j,i)))*smoothstep(.20,.08,length(b*vec2(1.,.8)));
            diffuseColor.rgb=mix(c,vec3(.90,.83,.69)*(.84+.16*n2(vec2(al*40.,vL.y*900.))),fo); gR=mix(.16,.95,fo);
          } else {
            // seen through the cut: the top of the foam
            vec2 q=vW.xz*640.; float a=n2(q),b=n2(q*2.7+9.); fo=1.; gN=normalize(vec3((a-.5)*.5,1.,(b-.5)*.5)); diffuseColor.rgb=vec3(.93,.87,.74)*(.72+.2*a+.12*b); gR=.95;
          }`,
          // light goes through beer, so it glows a little more than paint would
          post: `outgoingLight*=mix(1.75,1.06,fo); outgoingLight+=diffuseColor.rgb*(${NIGHT})*mix(1.5,1.,fo);`
        },
        'saunabeer'
      )
    ),
    glass = new T.Mesh(
      lathe([
        [0, -0.0748],
        [0.0296, -0.0748],
        [0.0312, -0.073],
        [0.0322, -0.06],
        [0.0402, RIM - 0.004],
        [0.0408, RIM - 0.0012],
        [0.0402, RIM + 0.0006],
        [0.0391, RIM - 0.0006],
        [0.0386, RIM - 0.006]
      ]),
      patch(
        new T.MeshStandardMaterial({
          color: 0xe8f2f6,
          roughness: 0.05,
          side: T.DoubleSide,
          transparent: true,
          depthWrite: false
        }),
        {
          uniforms: u,
          vd,
          vb,
          fd,
          fm: `float al=atan(vL.z,vL.x),e=1.-abs(dot(normalize(cameraPosition-vW),gN)),cold=step(vW.y,uLev)*step(-.06,vL.y);
          // dew where the beer is, drops that have run down, and what the foam left on the glass
          vec2 g=vec2(al*13.,vL.y*330.),i=floor(g),f=fract(g)-.5-(vec2(h2(i+3.),h2(i+7.))-.5)*.5; float s=h2(i),r=.16+.30*s,dr=smoothstep(r,r*.45,length(f))*step(.42,s)*cold;
          float w=smoothstep(.16,.05,abs(fract(al*2.1)-.5))*step(.55,h2(vec2(floor(al*2.1),5.)))*cold;
          float mist=cold*(.10+.07*n2(vec2(al*9.,vL.y*120.)))*(1.-w);
          float lace=smoothstep(.50,.72,n2(vec2(al*10.,vL.y*260.))*.6+n2(vec2(al*27.,vL.y*640.))*.4)*step(uLev,vW.y)*smoothstep(uMost,uMost-.006,vL.y)*step(-.05,vL.y);
          gN=normalize(gN+vec3(f.x*-sin(al),f.y*1.4,f.x*cos(al))*dr*1.5); gR=mix(.05,.8,max(lace,mist*2.));`,
          post: `float th=.03+.42*e*e*e+.30*smoothstep(-.056,-.066,vL.y)+.5*smoothstep(${(RIM - 0.003).toFixed(4)},${RIM.toFixed(4)},vL.y),al_=clamp(max(th,max(lace*.75,mist+dr*.20)),0.,.9);
          vec3 sp=(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*mix(1.,.5,uNight); float ls=max(sp.r,max(sp.g,sp.b)),a_=clamp(al_+ls*.8,.02,.96);
          outgoingLight=(outgoingLight-sp+diffuseColor.rgb*(${NIGHT}))*al_/a_*mix(.55,1.,max(lace,mist*3.))+sp/max(a_,.25); diffuseColor.a=a_;`
        },
        'saunaglass'
      )
    )
  // it would only throw a shadow into itself
  beer.receiveShadow = true
  glass.renderOrder = 5
  return { u, parts: [beer, glass] }
}
