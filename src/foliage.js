import * as THREE from 'three'
import { U, lampGLSL } from './shared.js'
import { QUAL } from './quality.js'
// added to the tint class of a tree (iB.z): YOUNG, planted round the player (outer/trees.js), comes up clump by clump a little before the eye could see it
// arrive; THIN, a lower stem between the big ones, takes the simple model (x) and the picture (z) nearer by.
export const YOUNG = 512,
  THIN = 1024
const UP = QUAL.low ? [62, 49] : [124, 98]
export const NEARER = { x: 0.4, z: 0.7 }
// Shaders of the trees (trees3d.js). A tree is eight numbers an instance: iA = x, ground y, z, turn; iB = width scale, height scale,
// tint class + 8 * picture set, seed (whole part) + how closely it is hemmed in by neighbours (fraction).
// Three levels of detail, model, simple model and flat picture, replace each other through a screen dither over a short distance.
// There is no multisampling in this renderer: leaves are cut hard at half cover, with the cover of small mips lifted, and SMAA smooths the
// edges. (A second, blended draw of the half covered pixels was tried: 1.0-1.6 ms more and no visible difference after SMAA.)
export const F = {
  uCam: { value: new THREE.Vector3() },
  uSun: { value: new THREE.Vector3(0, 1, 0) },
  uFade: { value: new THREE.Vector4(26, 5, 78, 12) },
  uFadeS: { value: new THREE.Vector2(40, 6) },
  uBare: { value: 0 },
  tTree: { value: null },
  tTw: { value: null } /* the sheet of bare twigs: fine lines in the far pictures */,
  tIC: { value: null },
  tIN: { value: null },
  uIR: { value: [] },
  uIH: { value: [] },
  uFar: { value: 260 },
  uSumC: { value: new THREE.Vector3(1, 1, 1) },
  uAut: { value: 0 },
  uAmb: { value: 1.4 },
  uLow: { value: 0 } // uLow: a sun near the horizon, leaves are dark against it; uAmb: sky light in the leaves, more without sun (trees3d.js)
}
const TINT = `const vec3 TI[8]=vec3[8](vec3(1.),vec3(.84,.96,.92),vec3(.80,.84,.82),vec3(1.32,1.34,.92),vec3(1.10,1.12,1.10),vec3(.95,.98,.98),vec3(1.14,1.12,.95),vec3(.86,.74,.80));
vec3 tint_(float code,float mi){ float s=floor(mi)/255.,q=fract(s*7.31+.17); return TI[int(mod(code,8.))]*(.78+.40*s)*mix(vec3(1.16,1.02,.76),vec3(.87,.99,1.12),q); }`
// no two crowns alike: every tree is fuller here and narrower there by its height and its own number, the model and its flat picture in the same way
const BULGE = `float bulge_(float y,float s){ return 1.+(.11*sin(y*.71+s*.37)+.08*sin(y*1.63+s*.91)-.05)*smoothstep(2.4,5.5,y); }`
const IGN = `float ign_(vec2 p){ return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715)))); }`
// The change from one form of a tree to the next goes clump by clump (half a metre, fixed to the tree) with a little grain at the edges: two forms that
// show the same pixel ask the same question, so there are neither holes nor a pattern of dots.
const VQ = 'varying vec3 vNq;',
  DIS = `${VQ} float hq_(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float dis_(){ vec2 p=vNq.xy/vNq.z*2.2,i=floor(p),f=p-i; f=f*f*(3.-2.*f); float v=mix(mix(hq_(i),hq_(i+vec2(1.,0.)),f.x),mix(hq_(i+vec2(0.,1.)),hq_(i+1.),f.x),f.y); return clamp((v-.5)*1.05+.5+(ign_(gl_FragCoord.xy)-.5)*.16,.002,.998); }`
const vHead = `${VQ} attribute vec4 iA,iB; uniform vec3 uCam,uSun; uniform vec4 uFade; uniform vec2 uFadeS; uniform float uTime,uWind,uBare,uHt; ${TINT} ${BULGE}
// street trees are pruned: small broadleaf trees, shrunk from grown ones, get a clear stem of 2 m or so and the crown above it
float lift_(float y,float s){ float b=2.6*s,h=uHt*s,t=max(b,min(2.3,.38*h)); y*=s; return y<b?y*t/b:t+(y-b)*(h-t)/(h-b); }\n`
// wind: slow bend of the whole tree and flutter of the leaves, uv1 = weight, phase
const place = (lod, end, shadow, stem, foot) => `
 float dc_=distance(uCam,iA.xyz),th_=step(1024.,iB.z); vec2 fw_=${shadow ? 'vec2(1.,clamp((dc_-uFadeS.x)/uFadeS.y+.5,0.,1.))' : `vec2(clamp((dc_-uFade.x*(1.-${(1 - NEARER.x).toFixed(2)}*th_))/uFade.y+.5,0.,1.),clamp((dc_-${end ? end.toFixed(1) : `uFade.z*(1.-${(1 - NEARER.z).toFixed(2)}*th_)`})/${end ? '20.' : 'uFade.w'}+.5,0.,1.))`};
 bool hid_=${lod ? 'fw_.x<=0.||fw_.y>=1.' : 'fw_.x>=1.'}; vFd=fw_;
 float cy_=cos(iA.w),sy_=sin(iA.w); vec3 pm_=(modelMatrix*vec4(position,1.)).xyz;
 float yh_=pm_.y; pm_.xz*=bulge_(pm_.y*iB.y,floor(iB.w));${foot ? ' { float hy_=max(0.,pm_.y*iB.y); if(hy_<1.2){ float an_=atan(pm_.z,pm_.x); pm_.xz*=1.+(.15+.10*sin(an_*3.+iB.w)+.07*sin(an_*5.+iB.w*1.7))*exp(-hy_*4.2); } }' : ''}${foot === 'fir' ? ' pm_.xz*=1.-.5*smoothstep(7.,15.,dc_)*smoothstep(.06,.13,pm_.y/uHt);' : ''} vec3 pw_=vec3(pm_.x*iB.x,${stem ? 'lift_(pm_.y,iB.y)' : 'pm_.y*iB.y'},pm_.z*iB.x); pw_=vec3(pw_.x*cy_+pw_.z*sy_,pw_.y,-pw_.x*sy_+pw_.z*cy_)+iA.xyz;
 { float g_=sin(uTime*1.1+iA.x*.13+iA.z*.17)*.6+.4,f_=sin(uTime*4.3+uv1.y*40.+pw_.y); pw_+=vec3(g_+f_*.35,f_*.25,g_*.5-f_*.3)*uWind*.16*uv1.x; }
 vec3 transformed=pw_;`
const proj = `vec4 mvPosition=viewMatrix*vec4(transformed,1.); gl_Position=projectionMatrix*mvPosition; if(hid_) gl_Position=vec4(0.,0.,2.,1.);`
// place on a plane through the tree, in metres
const projQ =
  proj +
  ` { vec4 cq_=projectionMatrix*(viewMatrix*vec4(iA.xyz,1.)); vNq=vec3((gl_Position.xy-cq_.xy/cq_.w*gl_Position.w)*dc_/vec2(projectionMatrix[0][0],projectionMatrix[1][1])+vec2(floor(iB.w)*.37,iA.x)*gl_Position.w,gl_Position.w); }`
const nrm = `vec3 objectNormal; { float c_=cos(iA.w),s_=sin(iA.w); vec3 n_=normalize(normal/vec3(iB.x,iB.y,iB.x)); objectNormal=vec3(n_.x*c_+n_.z*s_,n_.y,-n_.x*s_+n_.z*c_); } vWN=objectNormal;`
const fHead =
  () => `varying vec3 vW,vWN,vT; varying vec4 vH; flat varying vec2 vFd; uniform sampler2D tW,tLamp; uniform float uTime,uSnow,uWet,uNight,uBare,uAut,uAmb,uLow; uniform vec4 uW; uniform vec3 uSumC; vec3 gN,gE; ${IGN} ${TWIG}
${DIS}
 ${lampGLSL()}`
const cutFade = (lod, shadow) =>
  `{ float n_=${shadow ? 'ign_(gl_FragCoord.xy)' : 'vFd.x<1.||vFd.y>0.?dis_():.5'}; if(${shadow ? 'n_<vFd.y' : lod ? 'n_>=vFd.x||n_<vFd.y' : 'n_<vFd.x'}) discard; }`
const normals = `vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz); vec3 nonPerturbedNormal=normal;`
const bump = (k) =>
  `{ vec2 nn_=(texture2D(tNm,vMapUv).xy*2.-1.)*${k}; vec3 p0=dFdx(vW),p1=dFdy(vW); vec2 s0=dFdx(vMapUv),s1=dFdy(vMapUv); vec3 a1=cross(p1,gN),a0=cross(gN,p0),T_=a1*s0.x+a0*s1.x,B_=a1*s0.y+a0*s1.y; float dt_=max(dot(T_,T_),dot(B_,B_)); if(dt_>0.) gN=normalize(gN+(T_*nn_.x+B_*nn_.y)*inversesqrt(dt_)); }`
// a picture gets no shadow from its own crown (the model does): without this, trees against the sun lit up when they became pictures
const OWN =
  'float ow_=mix(mix(.18,.36,vH.w),1.,smoothstep(-.55,.75,dot(gN,uSun))); ow_*=mix(1.,mix(.60,.10,smoothstep(.15,.55,uSun.y))*mix(1.,1.9,vH.w*smoothstep(.25,.6,vH.z)),bk_); lf2_=1.-.95*bk_; reflectedLight.directDiffuse*=ow_; directLight.color*=ow_;' // bk_: bark. The stem stands in the shade of its crown
// The same thin-sheet model on the tree and its distant picture. Use
// coverage and pigment as a thickness estimate. Deep green leaves absorb
// blue more quickly, autumn leaves transmit more red. Bark, snow and bare
// branches block the transmitted light.
const through = (k, own) => `#include <lights_fragment_end>
 vec3 lkq_=vec3(1.); float lf2_=1.;
#if NUM_DIR_LIGHTS == 1
 { vec3 lo_=directionalLights[0].color; float ll_=dot(lo_,vec3(.3,.59,.11)); float lw_=smoothstep(.35,.78,lo_.b/max(lo_.r,1e-4)); vec3 lk_=mix(ll_*mix(vec3(.97,1.04,.76),vec3(1.03,1.01,.90),lw_),lo_,mix(.16,.42,lw_))/max(lo_,vec3(1e-4)); lk_=lkq_=mix(lk_,vec3(1.),uAut)*(1.-.34*uLow); reflectedLight.directDiffuse*=lk_; directLight.color*=lk_; }
#endif
 reflectedLight.indirectDiffuse*=mix(uAmb,1.,uBare); // sky light also comes through the leaves
#if NUM_DIR_LIGHTS == 1
 { ${own || ''}
   vec3 L_=directLight.direction;
   float nl_=dot(geometryNormal,L_), forward_=max(0.,dot(-geometryViewDir,L_));
   float sheet_=${k}*lf2_*(1.-uSnow*.82);
   float leafDepth=mix(.52,1.18,smoothstep(.35,1.,lc_.a))*(1.16-.48*smoothstep(.012,.19,lc_.g));
   vec3 absorb_=mix(vec3(.58,.30,1.14),vec3(.24,.68,1.64),uAut);
   vec3 trans_=exp(-absorb_*leafDepth/(.62+.38*abs(nl_)));
   float lobe_=.14+.74*max(0.,-nl_)+1.55*pow(forward_,5.);
   vec3 scatter_=trans_*lobe_*sheet_*RECIPROCAL_PI;
   vec3 half_=L_+geometryViewDir;
   float shine_=max(0.,dot(geometryNormal,half_)*inversesqrt(max(dot(half_,half_),1e-5)));
   reflectedLight.directDiffuse+=directLight.color*(diffuseColor.rgb*scatter_+vec3(.006)*pow(shine_,7.));
   // Residual diffuse fill from the sky under the canopy. Only the
   // shadow-tested term above can produce the bright backlit fringe.
   reflectedLight.indirectDiffuse+=directionalLights[0].color*lkq_*diffuseColor.rgb*
     vec3(.96,1.04,.74)*(.095*(1.-uBare*.8)*lf2_*(1.-.42*uLow));
 }
#endif`
const snowN = (a, b, k) =>
  `{ float sq_=texture2D(tW,vW.xz*.23+vW.y*.11).b*.5+texture2D(tW,vW.xz*.71+vW.y*.37).b*.5; float sn_=uSnow*${k}*smoothstep(${a},${b},gN.y+(sq_-.5)*1.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.79,.87),sn_); }`
const conSnow = (n, y) =>
  `{ vec2 sp_=vec2(vW.x+vW.z*.73,vW.y*1.1+vW.z*.21); float s1_=texture2D(tW,sp_*.19).b,s2_=texture2D(tW,sp_*.83).b,s3_=texture2D(tW,sp_.yx*2.3).b,lg_=dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(lg_)*vec3(.92,1.,.98),.3*uSnow*${n})*(1.+.7*uSnow*${n}); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.71,.79),uSnow*${n}*.80*smoothstep(.22,1.0,gN.y*.75+(s1_-.5)*.6+(s2_-.5)*.8+(s3_-.5)*.9+.44+.12*${y})); }`
const own = { ...F },
  SOFT = {
    blending: THREE.NoBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor
  }
function base(m, key, v, f) {
  m.customProgramCacheKey = () => 'tree' + key
  const add = m.userData.u || {}
  m.onBeforeCompile = (s) => {
    Object.assign(
      s.uniforms,
      {
        uTime: U.uTime,
        uSnow: U.uSnow,
        uWet: U.uWet,
        uNight: U.uNight,
        tW: U.tW,
        tLamp: U.tLamp,
        uW: U.uW,
        uMk: U.uMk,
        uWind: U.uWind
      },
      own,
      add
    )
    s.vertexShader = v(s.vertexShader)
    s.fragmentShader = f(s.fragmentShader)
  }
  return m
}
const meshV = (lod, end, shadow, stem, foot) => (s) =>
  s
    .replace(
      '#include <common>',
      `#include <common>\nattribute vec2 uv1; varying vec3 vW,vWN,vT; varying vec4 vH; flat varying vec2 vFd; ${vHead}`
    )
    .replace('#include <beginnormal_vertex>', nrm)
    .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal=(viewMatrix*vec4(objectNormal,0.)).xyz;')
    .replace(
      '#include <begin_vertex>',
      place(lod, end, shadow, stem, foot) +
        (shadow ? '' : 'vW=pw_; vT=tint_(iB.z,iB.w); vH=vec4(yh_*iB.y,fract(iB.w),yh_,0.);')
    )
    .replace('#include <project_vertex>', shadow ? proj : projQ)
    .replace('#include <worldpos_vertex>', 'vec4 worldPosition=vec4(transformed,1.);')
// cell: the big cards of the simple model show their picture twice each way, taken from other fields of the sheet, so that leaves keep their size
const alpha = (
  cut,
  cell,
  soft,
  con,
  rep = 2
) => `vec2 tz_=vec2(textureSize(map,0)),ga_=dFdx(vMapUv),gb_=dFdy(vMapUv); ${cell ? `const vec2 N_=vec2(${cell.map((v) => v.toFixed(1))}); float rp_=uBare>.5?1.:${rep.toFixed(1)}; vec2 c_=floor(vMapUv*N_),f_=(vMapUv*N_-c_)*rp_,o_=floor(f_); ga_*=rp_; gb_*=rp_; vec4 lc_=textureGrad(map,(mod(c_+o_.yx+o_.x*o_.y,N_)+clamp(f_-o_,.02,.98))/N_,ga_*mix(.46,.7,uBare),gb_*mix(.46,.7,uBare));` : 'float gk_=mix(.44,.7,uBare); vec4 lc_=textureGrad(map,vMapUv,ga_*gk_,gb_*gk_);'} vec2 da_=ga_*tz_,db_=gb_*tz_; float mip_=max(0.,.5*log2(max(dot(da_,da_),dot(db_,db_)))-.5),al_=lc_.a*(1.+mip_*mix(.02,.10,uBare)); float lv_=1.; if(uBare<.5${con ? '||true' : ''}){ float e_=max(${con ? '5.' : '9.'},1.3*max(length(da_),length(db_))); e_=exp2(ceil(log2(e_))); lv_=hq_(floor(vMapUv*tz_/e_)+.5); al_*=${con ? '.42+.98*lv_' : '.80+.36*lv_'}; }
 { vec3 g_=cross(dFdx(vW),dFdy(vW)); float nr_=smoothstep(12.,3.,distance(vW,cameraPosition)); al_*=smoothstep(mix(.06,.26,nr_),mix(.30,.58,nr_),abs(dot(g_,normalize(vW-cameraPosition)))/max(length(g_),1e-9)); } // cards seen from the side are streaks
 ${QUAL.low ? `float cu_=mix(${cut},.09,uBare),cv_=clamp((al_-cu_)/max(fwidth(al_),.03)+.6,0.,1.); if(cv_<.12) discard; diffuseColor.a=${soft ? 'uBare>.5?sqrt(min(1.,al_*1.15)):cv_' : 'cv_'};` : `if(al_<mix(${cut},${soft ? '.09' : '.26+.30*ign_(gl_FragCoord.xy+17.)'},uBare)) discard; diffuseColor.a=${soft ? 'uBare>.5?smoothstep(.10,.60,al_):1.' : '1.'};`}`
// bare twigs: grey brown, with rime on them in the snow
const TWIG =
  'vec3 calm_(vec3 c,float k){ return mix(mix(vec3(dot(c,vec3(.3,.59,.11))),c,k)*vec3(1.,1.,.96),mix(vec3(dot(c,vec3(.3,.59,.11))),c,.80)*.92,uAut); } vec3 twig_(vec3 c){ float g=dot(c,vec3(.3,.59,.11)); return mix(vec3(g),c,.4)*vec3(1.05,1.,.94)*mix(2.3,.74,smoothstep(.04,.30,g)); } float rime_(vec2 p){ return .35+.8*smoothstep(.3,.62,texture2D(tW,p*.009).b); }' // more rime in one place than in the next
export function leafMaterial(
  src,
  {
    lod,
    end = 0,
    cut = 0.42,
    conifer = false,
    tone = [1, 1, 1],
    stem = false,
    cell = null,
    rep = 2,
    map = src.map,
    nmap = src.normalMap,
    height = 12
  }
) {
  const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, vertexColors: true })
  m.name = 'leaves' + lod
  m.alphaToCoverage = QUAL.low
  if (!conifer) Object.assign(m, SOFT)
  m.userData.u = { tNm: { value: nmap }, uTone: { value: new THREE.Vector3(...tone) }, uHt: { value: height } }
  return base(
    m,
    `L${lod}${end}${conifer ? 'c' : ''}${cut}${stem ? 's' : ''}${cell || ''}${rep}`,
    meshV(lod, end, false, stem),
    (s) =>
      s
        .replace(
          '#include <common>',
          '#include <common>\n' + fHead() + 'uniform sampler2D tNm; uniform vec3 uTone; uniform float uHt;'
        )
        .replace(
          '#include <map_fragment>',
          `${cutFade(lod)} ${alpha(cut, (lod || cell?.[0] > 2 || rep > 2) && cell, !conifer, conifer, rep)} gN=normalize(vWN); ${lod ? '' : bump('.45')} float cr_=mix(1.,mix(.78,1.,smoothstep(.1,.9,vH.z/uHt)),vH.y); if(uBare<.5){ float v1_=texture2D(tW,vec2(vW.x+vW.z*.73,vW.y+vW.z*.31)*.31).b,v2_=texture2D(tW,vec2(vW.x*.8-vW.z,vW.y-vW.x*.2)*1.1+.4).b; { float l_=max(dot(lc_.rgb,vec3(.3,.59,.11)),.004); lc_.rgb*=min(1.7,pow(l_/.105,.7))*(1.-.5*uAut)*(.76+.26*v1_+.22*v2_); ${conifer ? '' : '{ float p_=dot(lc_.rgb,vec3(.3,.59,.11)),q_=max(lc_.r,max(lc_.g,lc_.b)),s_=(q_-min(lc_.r,lc_.b))/max(q_,.01); vec3 k_=mix(vec3(.62,1.12,.34)*p_,lc_.rgb,smoothstep(.12,.42,s_))/(1.+max(0.,p_-.13)*3.5); lc_.rgb=mix(k_,lc_.rgb,uAut); }'} } gN=normalize(gN+(vec3(v1_,v2_,${lod ? 'v1_' : 'texture2D(tW,vW.zy*.9).b'})-.5)*.5); } vec3 lf_=mix(vec3(.8),uTone,smoothstep(-.02,.14,(lc_.g-lc_.r)/max(lc_.g,.01))); diffuseColor.rgb=calm_(lc_.rgb*lf_*vT+.004,.68)*(.80+.40*lv_)*cr_*${conifer ? '1.5' : 'mix(1.62,1.,uBare)'}; ${conifer ? '' : 'if(uBare>.5) diffuseColor.rgb=mix(twig_(lc_.rgb)*cr_,vec3(.46,.48,.54),uSnow*.50*rime_(vW.xz)*smoothstep(.15,.75,vH.z/uHt+(texture2D(tW,vW.xz*.31+vW.y*.17).b-.5)*.9));'}`
        )
        .replace(
          '#include <color_fragment>',
          `diffuseColor.rgb*=mix(${conifer ? 'pow(vColor.rgb,vec3(.85))' : 'pow(vColor.rgb,vec3(mix(1.35,.85,uBare)))*mix(1.14,1.,uBare)' /* deep inside the crown is dark, the tips are lit */},vec3(1.),uBare*${conifer ? '0.' : '.5'});\n${conifer ? conSnow('1.', 'vH.z/uHt') : `if(uBare>.5) ${snowN('.6', '1.05', '.3')}`} gE=diffuseColor.rgb*lampL(vW,vH.x*.7);`
        )
        .replace('#include <normal_fragment_begin>', normals)
        .replace('#include <normal_fragment_maps>', '')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;')
        .replace('#include <lights_fragment_end>', through(conifer ? '.35' : '1.0*(1.-uBare)'))
  )
}
export function barkMaterial(src, { lod, end = 0, height = 12, bark = 1, stem = false, pine = false, fir = false }) {
  const m = new THREE.MeshLambertMaterial({
    map: src.map,
    vertexColors: true,
    color: new THREE.Color(...(Array.isArray(bark) ? bark : [bark, bark * 0.98, bark * 0.98]))
  })
  m.name = 'bark' + lod
  m.userData.u = { tNm: { value: src.normalMap }, uHt: { value: height } }
  return base(
    m,
    `B${lod}${end}${stem ? 's' : ''}${pine ? 'p' : ''}${fir ? 'f' : ''}`,
    meshV(lod, end, false, stem, fir ? 'fir' : true),
    (s) =>
      s
        .replace('#include <common>', '#include <common>\n' + fHead() + 'uniform sampler2D tNm; uniform float uHt;')
        .replace(
          '#include <map_fragment>',
          `${cutFade(lod)} vec4 lc_=texture2D(map,vMapUv); gN=normalize(vWN); ${lod ? '' : bump('1.')} ${pine ? '{ float g_=dot(lc_.rgb,vec3(.3,.59,.11)),y_=smoothstep(.26,.60,vH.z/uHt+(texture2D(tW,vec2(vW.x+vW.z,vW.y)*.35).b-.5)*.22); vec3 b_=mix(vec3(g_)*vec3(1.10,.98,.88),lc_.rgb*vec3(1.05,.92,.80),.25+.60*y_); lc_.rgb=b_*mix(.62+.62*smoothstep(.03,.22,g_),1.,.6*y_)*(.78+.44*texture2D(tW,vec2(vW.x+vW.z,vW.y*.5)*1.7).b); }' : ''} float nd_=0.; vec2 q_=vec2(abs(vWN.x)>abs(vWN.z)?vW.z:vW.x,vW.y); ${fir ? '{ float n_=smoothstep(.30,.70,texture2D(tW,q_*vec2(2.3,1.5)).b),d_=distance(vW,cameraPosition); float g_=dot(lc_.rgb,vec3(.3,.59,.11)),h_=vH.z/uHt; lc_.rgb=mix(vec3(g_)*vec3(1.12,.99,.88),lc_.rgb,.40)*2.0; nd_=smoothstep(7.,13.,d_)*smoothstep(.07,.13,h_); if(nd_>0.){ float m_=texture2D(tW,q_*vec2(1.9,1.3)+.37).b*.6+texture2D(tW,q_*vec2(.7,.5)).b*.4; if(m_<nd_*(.10+.15*smoothstep(24.,38.,d_)+.24*smoothstep(.30,.75,h_))*(1.-.85*uSnow)) discard; } lc_.rgb=mix(lc_.rgb,vec3(.060,.082,.030)*(.25+1.5*n_)*mix(.62,1.7,smoothstep(24.,31.,d_)),nd_); }' : ''} diffuseColor.rgb*=lc_.rgb*mix(1.,.6,vH.y)*(1.-.35*uWet*(1.-uSnow)); if(vH.x<.6){ float f_=vH.x+(texture2D(tW,q_*.9).b-.5)*.24; diffuseColor.rgb=mix(diffuseColor.rgb*mix(.68,1.,smoothstep(.02,.40,f_)),vec3(.74,.79,.87),uSnow*smoothstep(.15,.05,f_)); }`
        ) // earth and damp at the foot, in winter the snow lies against it
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\n${snowN('.42', '.9', fir ? '.2' : '.9')} gE=diffuseColor.rgb*lampL(vW,vH.x*.7);`
        )
        .replace('#include <normal_fragment_begin>', normals)
        .replace('#include <normal_fragment_maps>', '')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;')
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>${fir ? `\n reflectedLight.indirectDiffuse*=mix(1.,uAmb,nd_);\n#if NUM_DIR_LIGHTS == 1\n reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*.13*nd_;\n#endif` : ''}`
        )
  )
}
export function meshDepth(map, cut, stem, height = 12) {
  const m = new THREE.MeshDepthMaterial({ map: map || null, side: THREE.DoubleSide })
  m.userData.u = { uHt: { value: height } }
  return base(m, 'D' + (map ? cut : '') + (stem ? 's' : ''), meshV(1, 0, true, stem), (s) =>
    s
      .replace('#include <common>', `#include <common>\nflat varying vec2 vFd; ${IGN}`)
      .replace(
        '#include <map_fragment>',
        `${cutFade(1, true)} ${map ? `if(texture2D(map,vMapUv).a<${cut}) discard;` : ''}`
      )
  )
}
// ---------------------------------------------------------------- flat pictures of trees: 8 sides x 3 heights, layers = set * 24 + row * 8 + side
const quad = (shadow) => `
 int id_=int(iI+.5); ivec2 tx_=ivec2((id_*2)%2048,(id_*2)/2048); vec4 iA=texelFetch(tTree,tx_,0),iB=texelFetch(tTree,tx_+ivec2(1,0),0); float code_=iB.z,new_=step(.5,mod(floor(code_/512.),2.)),set_=floor(mod(code_,512.)/8.),seed_=floor(iB.w)/255.;
 float dc_=distance(uCam,iA.xyz); float fw_=${shadow ? 'clamp((dc_-uFadeS.x)/uFadeS.y+.5,0.,1.)' : `clamp((dc_-uFade.z*(1.-${(1 - NEARER.z).toFixed(2)}*step(1024.,code_)))/uFade.w+.5,0.,1.)`}; fw_*=1.-new_*smoothstep(${UP[1].toFixed(1)},${UP[0].toFixed(1)},dc_); bool hid_=fw_<=0.||set_>30.; vFd=vec2(fw_);
 int si_=int(set_); vec4 R_=uIR[si_]; vec3 S_=vec3(iB.x,iB.y,iB.x),ct_=vec3(0.,R_.y,0.),cw_=iA.xyz+ct_*S_; vec2 yw_=vec2(sin(iA.w),cos(iA.w));
 vec3 V_=${shadow ? 'uSun' : 'normalize(uCam-cw_)'}; V_=normalize(vec3(V_.x*yw_.y-V_.z*yw_.x,V_.y,V_.x*yw_.x+V_.z*yw_.y)/S_);
 float az_=atan(V_.x,V_.z)*1.2732395; if(az_<0.) az_+=8.; float el_=degrees(asin(clamp(V_.y,-1.,1.)))+(seed_-.5)*14.,row_=el_<15.?0.:el_<45.?1.:2.;
 float c0_=floor(az_),fr_=az_-c0_; vL=vec4(set_*24.+row_*8.+mod(c0_,8.),set_*24.+row_*8.+mod(c0_+1.,8.),${shadow ? 'step(.5,fr_)' : 'dc_>uFar?step(.5,fr_):smoothstep(.2,.8,fr_)'},0.); vQ=vec2(position.x+.5,.5-position.y); vY=yw_;
 float e_=radians(row_*30.); vec2 h2_=normalize(V_.xz+1e-5); vec3 hd_=vec3(h2_.x,0.,h2_.y),rt_=vec3(hd_.z,0.,-hd_.x),up_=vec3(0.,cos(e_),0.)-hd_*sin(e_);
 vec3 po_=(ct_+rt_*position.x*2.*R_.x+up_*position.y*(row_<.5?uIH[si_].x:row_<1.5?uIH[si_].y:uIH[si_].z))*S_;
 vec3 transformed=vec3(po_.x*yw_.y+po_.z*yw_.x,po_.y,-po_.x*yw_.x+po_.z*yw_.y)+iA.xyz;
 { float g_=sin(uTime*1.1+iA.x*.13+iA.z*.17)*.6+.4,k_=position.y+.5; transformed.xz+=vec2(g_,g_*.5)*uWind*.16*k_*k_; }
 float ht_=R_.z*iB.y; vBg=vec2(ht_,floor(iB.w)); vS=vec4(0.,0.,1.,1.); if(row_<.5&&R_.w<.5&&ht_>3.){ float t_=max(2.6,min(2.3,.38*ht_)/iB.y),hh_=uIH[si_].x,q0_=.5+R_.y/hh_,qh_=.5-(R_.z-R_.y)/hh_,qt_=.5-(t_-R_.y)/hh_,qb_=.5-(2.6-R_.y)/hh_; vS=vec4(qt_,qb_,(qb_-qh_)/(qt_-qh_),(q0_-qb_)/(q0_-qt_)); }`
const quadHead = `${VQ} attribute float iI; uniform highp sampler2D tTree; uniform vec4 uIR[SETS]; uniform vec3 uIH[SETS]; uniform float uFar; flat varying vec4 vL,vS; varying vec2 vQ; flat varying vec2 vY; flat varying vec2 vFd,vBg; uniform vec3 uCam,uSun; uniform vec4 uFade; uniform vec2 uFadeS; uniform float uTime,uWind,uBare; ${TINT}\n`
const PICK = 'vec2 pq_=vec2((vQ.x-.5)/bulge_((1.-vQ.y)*vBg.x,vBg.y)+.5,vS.y+(vQ.y-vS.x)*(vQ.y<vS.x?vS.z:vS.w));' // the same clear stem as lift_
// soft: bare crowns are blended (drawn from far to near after the ground, see trees3d.js); without it they are cut with grain
export function impostorMaterial(sets, { single = false, px = 256, tone, soft = false }) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  m.name = 'pictures'
  m.alphaToCoverage = QUAL.low
  m.userData.u = { uTone: tone }
  if (soft) Object.assign(m, SOFT)
  const two = !single
  return base(
    m,
    `I${single ? 's' : ''}${px}${sets}${soft ? 'b' : ''}`,
    (s) =>
      s
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vW,vWN,vT; varying vec4 vH; ' + quadHead.replaceAll('SETS', sets)
        )
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;')
        .replace(
          '#include <begin_vertex>',
          quad(false) +
            ` vW=transformed; vWN=vec3(0.,1.,0.); vT=tint_(code_,iB.w); vL.w=set_; vH=vec4((position.y+.5)*R_.z*iB.y,fract(iB.w),position.y+.5,R_.w);`
        )
        .replace('#include <project_vertex>', projQ)
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition=vec4(transformed+uSun*R_.x*iB.x*.9,1.);'),
    (s) =>
      s
        .replace(
          '#include <common>',
          `#include <common>\n${fHead()} uniform highp sampler2DArray tIC,tIN; uniform sampler2D tTw; uniform vec3 uSun; uniform float uWind; flat varying vec4 vL,vS; varying vec2 vQ; flat varying vec2 vY,vBg; ${BULGE}`
        )
        .replace(
          '#include <map_fragment>',
          `{ if(vFd.x<1.&&dis_()>=vFd.x) discard; } ${PICK} pq_+=vec2(sin(uTime*3.7+vW.y*2.3+vW.x*1.9),sin(uTime*4.3+vW.x*2.7+vW.z*2.1)*.6)*.0024*uWind*smoothstep(.2,.5,vH.z);
 ${two ? 'float ly_=(uBare>.5?dis_():hq_(floor(vNq.xy/vNq.z*8.)+.5))<vL.z?vL.y:vL.x; vec4 lc_=texture(tIC,vec3(pq_,ly_),-.8-.4*uBare);' : 'float ly_=vL.z>.5?vL.y:vL.x; vec4 lc_=texture(tIC,vec3(pq_,ly_));'}
 vec2 da_=dFdx(pq_)*${px.toFixed(1)},db_=dFdy(pq_)*${px.toFixed(1)}; float mip_=max(0.,.5*log2(max(dot(da_,da_),dot(db_,db_)))),bare_=uBare*(1.-vH.w),al_=lc_.a*(1.+min(mip_,5.)*mix(.02,.12,bare_)),cut_=mix(.46,${soft ? '.05' : '.22+.42*ign_(gl_FragCoord.xy+17.)'},bare_);
 float bk_=smoothstep(.10,-.01,(lc_.g-max(lc_.r,lc_.b))/max(lc_.g,.01))*(1.-bare_)*(1.-uAut*(1.-vH.w)); if(al_<cut_) discard; float tw_=1.; ${soft && !QUAL.low ? 'if(bare_>.5){ vec2 q_=vNq.xy/vNq.z; float s_=5.5*exp2(floor(log2(max(distance(vW,cameraPosition),12.)/40.)+.5)); tw_=.52+2.0*max(texture2D(tTw,q_/s_,-1.).a,texture2D(tTw,mat2(.8,.6,-.6,.8)*q_/s_*1.31+.31,-1.).a); }' : ''} ${soft ? (QUAL.low ? 'diffuseColor.a=uBare>.5?sqrt(mix(smoothstep(.36,.62,al_),min(1.,lc_.a*1.08),bare_)):clamp((al_-cut_)/max(fwidth(al_),.04)+.6,.25,1.);' : 'diffuseColor.a=uBare>.5?mix(smoothstep(.36,.62,al_),max(min(1.,lc_.a*1.15*tw_),smoothstep(.72,.95,lc_.a)),bare_):1.;') : ''}
 { float g_=dot(lc_.rgb,vec3(.3,.59,.11)); lc_.rgb=mix(lc_.rgb,mix(vec3(g_),twig_(lc_.rgb),bare_),max(bare_,(1.-uAut*(1.-vH.w))*.65*smoothstep(.03,-.04,(lc_.g-lc_.r)/max(lc_.g,.01)))); if(uTone[int(vL.w)].x<.44) lc_.rgb*=1.-.45*bare_*smoothstep(.75,.96,lc_.a)*smoothstep(.40,.22,vH.z); /* stems as dark as those of the near trees, birches stay white */ }
 vec3 no_=${two ? 'texture(tIN,vec3(pq_,ly_)).xyz' : 'texture(tIN,vec3(pq_,ly_)).xyz'}*2.-1.; gN=normalize(vec3(no_.x*vY.y+no_.z*vY.x,no_.y,-no_.x*vY.x+no_.z*vY.y));
 float cr_=mix(1.,mix(.78,1.,smoothstep(.1,.9,vH.z)),vH.y); if(uBare<.5&&vH.w<.5) lc_.rgb*=clamp(pow(dot(lc_.rgb,vec3(.3,.59,.11))/.06,.45),.5,1.3)*(1.-.12*uAut)*mix(vec3(1.06,1.,.84),vec3(1.),uAut); /* as deep between the clumps and as warm a green as the near trees */ if(uBare<.5||vH.w>.5){ vec2 q_=vNq.xy/vNq.z; float v1_=texture2D(tW,q_*.31).b,v2_=texture2D(tW,q_.yx*1.1+.4).b,v3_=texture2D(tW,q_*.9).b,v4_=texture2D(tW,q_*vec2(3.7,2.3)+.7).b; float pe_=exp2(ceil(log2(max(.05,1.5*length(fwidth(q_)))))),h4_=hq_(floor(q_/pe_)+.5); if(al_*(mix(.56,.30,vH.w)+.24*v3_+.22*v4_+mix(.56,.92,vH.w)*h4_)<cut_) discard; lc_.rgb*=.82+.36*h4_; /* edges and light in grains of a pixel or two at any distance: tips of leaves, no melted outline */ lc_.rgb*=mix(mix(1.4,.75,uAut),1.75,vH.w)*(.76+.26*v1_+.22*v2_)*(.86+.28*v3_); gN=normalize(gN+(vec3(v1_,v2_,v3_)-.5)*.5); } diffuseColor.rgb=mix(lc_.rgb,calm_(lc_.rgb,.74),1.-bare_); diffuseColor.rgb=(diffuseColor.rgb*mix(mix(mix(mix(vec3(mix(.20,.38,smoothstep(.3,.7,lc_.g))),vec3(.72),uAut),vec3(.50,.45,.43),vH.w),uTone[int(vL.w)],smoothstep(-.02,.14,(lc_.g-lc_.r)/max(lc_.g,.01)))*vT,vec3(1.),bare_)+.010*(1.-bare_))*cr_; ${QUAL.low ? 'if(bk_>.01){ float g_=dot(diffuseColor.rgb,vec3(.3,.59,.11)),n_=textureLod(tW,vNq.xy/vNq.z*vec2(1.1,1.7),1.).b; vec3 b_=vec3(g_)*vec3(1.05,1.,.92)*.8; if(vH.w>.5) b_=uTone[int(vL.w)].x<.7?mix(vec3(g_)*vec3(1.04,.98,.90)*1.3,vec3(.044,.070,.036)*(.35+1.3*n_),smoothstep(.05,.15,vH.z)):mix(vec3(g_)*vec3(1.06,.98,.90),diffuseColor.rgb,.2+.6*smoothstep(.26,.60,vH.z))*.75; diffuseColor.rgb=mix(diffuseColor.rgb,b_,bk_); } ' : 'if(bk_>.01){ float g_=dot(diffuseColor.rgb,vec3(.3,.59,.11)),n_=textureLod(tW,vNq.xy/vNq.z*vec2(1.1,1.7),1.).b; vec3 b_=vec3(g_)*vec3(1.05,1.,.92)*.8; if(vH.w>.5) b_=uTone[int(vL.w)].x<.7?mix(vec3(g_)*vec3(1.04,.98,.90)*1.3,vec3(.060,.088,.046)*(.35+1.3*n_),smoothstep(.05,.15,vH.z)):mix(vec3(g_)*vec3(1.06,.98,.90),diffuseColor.rgb,.2+.6*smoothstep(.26,.60,vH.z))*.75; diffuseColor.rgb=mix(diffuseColor.rgb,b_,bk_); if(vH.w>.5) bk_*=1.-(uTone[int(vL.w)].x<.7?.8*smoothstep(.05,.15,vH.z):.75*smoothstep(.25,.50,vH.z)); } '}float cf_=vH.w; { float fr_=smoothstep(80.,380.,distance(vW,cameraPosition))*(1.-bare_); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,.82)*mix(.34,1.,smoothstep(.10,.88,vH.z)),fr_); diffuseColor.rgb*=mix(vec3(.80,.77,.66),vec3(1.),max(bare_,uAut)); } // from afar and above: deep between the crowns, light on top
 { vec2 sp_=vec2(vW.x+vW.z*.73,vW.y*1.4+vW.z*.21); float sq_=texture2D(tW,sp_*.23).b*.5+texture2D(tW,sp_*.71).b*.5; float sn_=uSnow*smoothstep(.6,1.15,gN.y+(sq_-.5)*1.7)*uBare*.2*(1.-cf_); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.79,.87),sn_); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.48,.54),uSnow*bare_*.60*rime_(vW.xz)*smoothstep(.85,.25,lc_.a)*smoothstep(.1,.7,vH.z+(sq_-.5)*.8)); } ${conSnow('cf_', 'vH.z')} gE=diffuseColor.rgb*lampL(vW,vH.x*.7);`
        )
        .replace('void main() {', `uniform vec3 uTone[${sets}];\nvoid main() {`)
        .replace('#include <normal_fragment_begin>', normals)
        .replace('#include <normal_fragment_maps>', '')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;')
        .replace('#include <lights_fragment_end>', through('mix(1.0*(1.-uBare),.35,vH.w)', OWN))
  )
}
export function impostorDepth(sets) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  m.userData.u = {}
  return base(
    m,
    'ID' + sets,
    (s) =>
      s
        .replace('#include <common>', '#include <common>\n' + quadHead.replaceAll('SETS', sets))
        .replace('#include <begin_vertex>', quad(true))
        .replace('#include <project_vertex>', proj),
    (s) =>
      s
        .replace(
          '#include <common>',
          `#include <common>\nuniform highp sampler2DArray tIC; uniform float uBare; flat varying vec4 vL,vS; varying vec2 vQ; flat varying vec2 vFd,vBg; ${IGN} ${BULGE}`
        )
        .replace(
          '#include <map_fragment>',
          '{ float n_=ign_(gl_FragCoord.xy); if(n_>=vFd.x) discard; } ' +
            PICK +
            ' if(texture(tIC,vec3(pq_,vL.z>.5?vL.y:vL.x)).a<mix(.42,.22,uBare)) discard;'
        )
  )
}
