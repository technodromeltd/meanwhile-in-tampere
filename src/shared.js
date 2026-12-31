import { cloudGLSL } from './cloudshade.js'
import * as THREE from 'three'
import { PH } from './materials.js'
export const U = {
  uDetail: { value: new THREE.Vector3() }, // world-space origin for the same LOD fades as the CPU
  uCloudShade: { value: new THREE.Vector4(0, 0, 0, 0) },
  uTime: { value: 0 },
  uSnow: { value: 0 },
  uWet: { value: 0 },
  uNight: { value: 0 },
  uGold: { value: 0 },
  tD: { value: null },
  tN: { value: null },
  tGrain: { value: null },
  tW: { value: null },
  tLamp: { value: null },
  tMisc: { value: null },
  tAO: { value: null },
  uW: { value: new THREE.Vector4() },
  uWind: { value: 0.5 },
  // warm light of the Christmas market on people, huts and walls (the ground has its own pools in town.js): x, z, reach, strength. Winter only
  uMk: {
    v: new THREE.Vector4(-88, 38.5, 30, 0),
    get value() {
      this.v.w = U.uSnow.value > 0.4 ? 0.42 : 0
      return this.v
    }
  }
}
export const SUN = { cot: 1 } // length of a shadow over the height of the thing, set by sky.js: what stands outside the picture and throws no shadow into it is left out of the shadow map
export const ORT = { v: '' },
  WASHL = { v: '', e: '' } // WASHL: floodlights of lamps.js
// light of all lamps at a place p, h metres above the street: lower half of the lamp map, made by lamps.js
export const lampGLSL = () =>
  `uniform vec4 uMk; vec3 lampL(vec3 p,float h){ if(uNight<.001) return vec3(0.); vec2 u=(p.xz-uW.xy)/uW.zw; vec4 t=texture2D(tLamp,vec2(u.x,.5+.5*clamp(fract(u.y),.0004,.9996))); return t.rgb*t.rgb*(.06+.94*exp(-max(h-t.a*24.,0.)*.34))*uNight*${PH.on ? '4.' : '1.6'}+vec3(1.,.64,.32)*(uMk.w*uNight*clamp(h,0.,1.)*exp(-max(h-4.,0.)*.22)*exp(-dot(p.xz-uMk.xy,p.xz-uMk.xy)/(uMk.z*uMk.z))); }\n`
// how far a place is under a bridge or a roof, where no rain and no snow falls (the map is made by cover.js)
export const coverGLSL = `uniform sampler2D tCv; uniform vec3 uCv; float coverF(vec3 w){ if(uCv.z<.5) return 0.; vec2 q=abs(w.xz-uCv.xy); if(max(q.x,q.y)>124.) return 0.; vec2 c=texture2D(tCv,w.xz/256.).rg; return smoothstep(.3,.7,c.g)*step(w.y,c.r/max(c.g,.01)-1.6)*smoothstep(122.,104.,max(q.x,q.y)); }\n`
// helper that splices code into the stock physically based material
export function patch(mat, o, key) {
  mat.customProgramCacheKey = () => key + (PH.on ? '' : '-')
  if (key === 'terrain') mat.last = 1.8 // order.js
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms || {})
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vW; varying vec3 vWN; uniform float uTime,uSnow,uWind;\n' + (o.vd || '')
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vb || ''))
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (o.vn || ''))
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      { vec4 w_=vec4(transformed,1.); vec3 n_=objectNormal;
      #ifdef USE_INSTANCING
        w_=instanceMatrix*w_; n_=mat3(instanceMatrix)*n_;
      #endif
      vW=(modelMatrix*w_).xyz; vWN=normalize(mat3(modelMatrix)*n_); }\n` + (o.vp || '')
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 vW; varying vec3 vWN; uniform highp sampler2DArray tD,tN; uniform sampler2D tW,tLamp,tMisc,tAO; uniform float uTime,uSnow,uWet,uNight,uGold; uniform vec4 uW;
      #define TRE_CLOUDS
      ${cloudGLSL}
      float gR,gM,gF; vec3 gN,gE; // roughness, metalness, mirror strength (<0: stock), normal, own light
      float h1(float n){return fract(sin(n*12.9898)*43758.5453);} float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      vec2 wuv(vec2 p){return (p-uW.xy)/uW.zw;} vec2 luv(vec2 p){ vec2 u=wuv(p); return vec2(u.x,clamp(fract(u.y),.0004,.9996)*.5); } // tMisc and tLamp wrap round: they hold the outer tiles near the player as well
      ${o.scansOnly ? '#define SCANS_ONLY' : ''}
      ${PH.on ? PH.glsl : ''}
      ${ORT.v}
      ${lampGLSL()}${WASHL.v}` + (o.fd || '')
      )
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\ngR=roughness; gM=metalness; gN=normalize(vWN)' +
          (mat.forceSinglePass ? '' : '*(gl_FrontFacing?1.:-1.)') +
          '; gE=vec3(0.); gF=-1.;\n' +
          (o.fm || '')
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;' + WASHL.e)
    if (!/directLight\b/.test(o.fm + o.post)) s.fragmentShader = '#define SUNSIDE\n' + s.fragmentShader // sunside.js
    if (PH.on)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\nmaterial.specularF90=mix(1.,.2,smoothstep(.35,.8,gR));'
      ) // coarse ground shades itself: no sheen against a low sun
    if (o.f0)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\nif(gF>=0.){ material.specularColor=vec3(gF); material.specularColorBlended=vec3(gF); }'
      )
    if (o.post)
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', o.post + '\n#include <opaque_fragment>')
  }
  return mat
}
