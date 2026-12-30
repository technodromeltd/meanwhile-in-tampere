// Stone, bark and needles of the things that lie in the woods: the colours at the corners of a shape give the tone, the scanned surfaces the grain. It is
// written into the shader that props3d.js makes for plain shapes; one program for all of them, the kind is a number: 0 stone, 1 bark of what stands, 2 bark of
// what lies, 3 needles and
// straw.
import { U } from '../shared.js'
import { PH } from '../materials.js'
const kind = (k) =>
  /^(rockhill|logbale)/.test(k) ? 3 : /^rock/.test(k) ? 0 : /^(stump|snag\b)/.test(k) ? 1 : /^log\d/.test(k) ? 2 : -1
const GR = `
 vec3 nn_=normalize(vN3); float nk_=0.;
#ifdef PHOTO
 { float ds_=distance(vW3,cameraPosition); vec3 w_=pow(abs(nn_),vec3(5.)); w_/=w_.x+w_.y+w_.z; int l_=uK<.5?L_BEDROCK:uK<2.5?L_BARK_PINE:L_NEEDLES; float s_=uK<.5?1.15:uK<2.5?1.6:1.3; vec2 a_=vW3.zy*s_,b_=vW3.xz*s_,c_=vW3.xy*s_; if(uK>1.5&&uK<2.5){ a_=a_.yx; c_=c_.yx; }
  vec4 da_=pd(a_,l_),db_=pd(b_,l_),dc_=pd(c_,l_),na_=pn(a_,l_),nb_=pn(b_,l_),nc_=pn(c_,l_); vec3 t_=(da_.rgb*w_.x+db_.rgb*w_.y+dc_.rgb*w_.z)/LM[l_]; vec4 n_=na_*w_.x+nb_*w_.y+nc_*w_.z;
  t_=mix(vec3(dot(t_,vec3(.3,.59,.11))),t_,uK<.5?.55:.35); float q_=texture2D(tW,vW3.xz*.43+vW3.y*.37).a,gr_=smoothstep(-.010,.014,vColor.g-vColor.r+(n_.z-.5)*.03+(q_-.5)*.02)*step(uK,2.5);
  if(gr_>.01){ vec4 m_=pd(vW3.xz*1.9+vW3.y,L_MOSS),mn_=pn(vW3.xz*1.9+vW3.y,L_MOSS); t_=mix(t_,m_.rgb/LM[L_MOSS],gr_); n_=mix(n_,mn_,gr_); }
  if(uK<.5) t_=mix(t_,vec3(1.45,1.50,1.32),smoothstep(.60,.70,q_)*(1.-gr_)*.6);
  diffuseColor.rgb*=clamp(t_,.25,2.6)*mix(1.,n_.w,.7); nk_=smoothstep(60.,20.,ds_);
  nn_=normalize(nn_+nk_*.9*(vec3(0.,na_.y,na_.x)*w_.x+vec3(nb_.x,0.,nb_.y)*w_.y+vec3(nc_.x,nc_.y,0.)*w_.z)); }
#endif`
// m: the material as dress() left it
export function natural(m, k) {
  const n = kind(k)
  if (n < 0) return
  const f = m.onBeforeCompile,
    key = m.customProgramCacheKey()
  m.customProgramCacheKey = () => key + 'n' + (PH.on ? '' : '-')
  m.roughness = 0.95
  m.metalness = 0
  m.onBeforeCompile = (s, r) => {
    f.call(m, s, r)
    Object.assign(s.uniforms, { tD: U.tD, tN: U.tN, tGrain: U.tGrain, uK: { value: n } })
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uK; uniform highp sampler2DArray tD,tN;`)
      .replace('void main() {', `${PH.on ? PH.glsl : ''}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + GR)
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nif(nk_>0.) normal=normalize((viewMatrix*vec4(nn_,0.)).xyz);'
      )
  }
}
