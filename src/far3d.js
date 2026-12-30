import * as THREE from 'three'
import { U, patch } from './shared.js'
import { QUAL } from './quality.js'
import { PH } from './materials.js'
import { waterPatch } from './water.js'
import { F, impostorMaterial } from './foliage.js'
import { nearHouse } from './facades3d.js'
import { photo } from './texgpu.js'
// The land from the edge of the detailed world to the horizon: measured heights, a summer picture that gets coarser with distance (four
// layers, one for each side of the world), the surveyed shores, and the houses and trees of the suburbs (tools/acquire/far).
// Everything loads after the game is playable; until then, and if a file is missing, the plain old countryside of world.js stays.
const DIR = new URL(import.meta.env.BASE_URL + 'photo/far/', document.baseURI).href,
  LOW = QUAL.low,
  T = LOW ? 'low' : 'high',
  C = 1200,
  D = 20000,
  LN = Math.log(1 + D / C),
  fl = (x) => {
    const s = String(x)
    return /[.e]/.test(s) ? s : s + '.'
  }
export const FAR = {
  tLand: { value: null },
  tMask: { value: null },
  tShore: { value: null },
  uHaze: { value: new THREE.Vector4(1500, 15000, 1.6, 0) },
  uAir: { value: new THREE.Vector3(0.5, 0.73, 0.96) }
}
const RING = { uRing: { value: new THREE.Vector3(...(LOW ? [210, 300] : [520, 680]), 1.1) } }
// near tiles: 16 x 16 tiles of 256 m round the camera, one byte each (0 far picture only ... 255 the near tile stands). No sampler: the land has all 16 in use
export const NEAR = { uNear: { value: new Uint32Array(64) }, uNw: { value: new THREE.Vector2(-1856, -1632) } }
const NEARF =
  'uniform uvec4 uNear[16]; uniform vec2 uNw; float nearF(vec2 p){ ivec2 q=ivec2(floor((p-uNw)/256.)); if(any(greaterThanEqual(uvec2(q),uvec2(16u)))) return 0.; int i=q.y*16+q.x; return float((uNear[i>>4][(i>>2)&3]>>uint((i&3)*8))&255u)/255.; }\n'
const DITH =
  'float nr_=nearF(vW.xz); if(nr_>0.&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))<nr_) discard;\n'
const CURVE = 'float cv_=max(0.,length(transformed.xz-cameraPosition.xz)-2500.); transformed.y-=cv_*cv_*6.8e-8;' // the round earth, less the bending of light, seen from the eye
// where a place lies in the four layers; gradients by hand, so that the seams between the layers stay sharp
const MAP = `uniform highp sampler2DArray tLand,tMask,tShore; vec3 fU; vec2 fA,fB;
void farUV(vec2 p){ vec2 q=p-vec2(64.,-96.),h=vec2(1920.,1536.),a=abs(q)-h,gx=dFdx(p),gy=dFdy(p); bool ns=a.y>a.x; float d=max(max(a.x,a.y),0.),hf=ns?h.x:h.y,s=(ns?q.x:q.y)/(hf+d),o=ns?sign(q.y):sign(q.x); vec2 ga=ns?vec2(gx.x,gy.x):vec2(gx.y,gy.y),go=(ns?vec2(gx.y,gy.y):vec2(gx.x,gy.x))*o,gs=(ga-s*go)/(hf+d)*.5,gt=go/((${fl(C)}+d)*${fl(LN)});
 fU=vec3(s*.5+.5,log(1.+d/${fl(C)})/${fl(LN)},ns?(o<0.?0.:2.):(o>0.?1.:3.)); fA=vec2(gs.x,gt.x); fB=vec2(gs.y,gt.y); }
vec3 farC(){ vec3 c=textureGrad(tLand,fU,fA,fB).rgb; return .3*c/(1.3-c); }`
// air: measured in the photographs from the tower, the woods keep most of their depth to 8 km and are about half gone at the horizon; they turn
// blue-grey before they reach the colour of the sky
const HAZE = `{ float d_=length(vFogW),k_=max(0.,d_-uHaze.x)/uHaze.y,x_=fogDensity*d_+pow(k_,uHaze.z)*.69+mistL(vFogW); vec3 h_=fogColor+fogGlow*pow(max(.5+.5*dot(normalize(vFogW.xz+1e-5),fogSun.xy),0.),fogSun.z); float f_=1.-exp(-x_); gl_FragColor.rgb=mix(gl_FragColor.rgb,h_*mix(uAir,vec3(1.),max(smoothstep(14000.,30000.,d_),smoothstep(3e-5,9e-5,fogDensity))),f_); }`
const air = (m, key) => {
  const f = m.onBeforeCompile
  m.onBeforeCompile = (s) => {
    f(s)
    Object.assign(s.uniforms, FAR)
    s.fragmentShader = s.fragmentShader
      .replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\nuniform vec4 uHaze; uniform vec3 uAir;')
      .replace('#include <fog_fragment>', '#ifdef USE_FOG\n' + HAZE + '\n#endif')
  }
  m.customProgramCacheKey = () => 'far3d' + key
  return m
}
// seen at a low angle, trees hide the ground and the lower walls between them: how much of a place is behind leaves, and their colour
const WOOD = `uniform vec3 uRing; float farW(vec2 p,vec3 v,out float ev){ float s_=max(1.,22./max(length(fA*vec2(textureSize(tMask,0).xy)),1e-4)/mix(1.6,20.,fU.y)); vec3 k=textureGrad(tMask,fU,fA*s_,fB*s_).rgb; ev=clamp(k.g/max(k.r,.05),0.,1.); vec2 a=abs(p-vec2(64.,-96.))-vec2(1920.,1536.); return (1.-exp(-k.r*k.r/(k.r+.12)*uRing.z*length(v.xz)/max(abs(v.y),.03)))*smoothstep(uRing.x,uRing.y,max(a.x,a.y)); }
float vn_(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y); }
float crown(vec2 p){ float a=length(dFdx(p)),b=length(dFdy(p)),l=log2(max(min(a,b)*2.4,5.)*.2),i=floor(l),s=5.*exp2(i); return .5+(mix(vn_(p/s),vn_(p/(s*2.)+7.),l-i)-.5)*clamp(s*4./max(a,b),.35,1.); } // tree tops, never finer than the screen
vec3 farT(vec2 p,float ev){ float n=crown(p),m=texture2D(tW,p*.0021+.4).g; return mix(vec3(.046,.060,.022),vec3(.024,.034,.017),clamp(ev*1.25-.1+(m-.5)*.5,0.,1.))*(${LOW ? '.17+.74*n' : '.26+.82*n'}); }`
const landF = `
 vec3 mk=textureGrad(tMask,fU,fA,fB).rgb; float px=max(length(dFdx(p)),length(dFdy(p))),wd=mk.r,ev=mk.g/max(wd,.05); vec3 c=farC();
 // crowns: light and dark sides from a slow noise of the size of trees, gone where a pixel holds several
 float kb=wd*smoothstep(9.,2.,px); vec2 b1=texture2D(tW,p*.0085).xy-.5,b2=texture2D(tW,p*.027+.3).xy-.5; vec3 n=normalize(vWN); n=normalize(n+vec3(b1.x+b2.x*.8,0.,b1.y+b2.y*.8)*(kb*1.5+wd*.25)); { float l_=dot(c,vec3(.3,.59,.11)); c=mix(c,(mix(vec3(l_),c,.8)*vec3(1.05,1.,.92))*mix(.92,.40,smoothstep(.10,.42,l_)),1.-wd); } float r=1.,te; float rg=max(abs(p.x-64.)-1920.,abs(p.y+96.)-1536.); c*=1.-wd*max(${LOW ? '.40' : '.16'},.62*(1.-smoothstep(uRing.x,uRing.y,rg)))*(1.-uSnow*.6); float oc=farW(p,cameraPosition-vW,te); if(oc>.004) c=mix(c,farT(p,te),oc); wd=max(wd,oc); ev=mix(ev,te,oc);
 if(uSnow>.01){ float cw=wd>.05?crown(p)*2.:1.; vec3 sn=vec3(.74,.79,.86)*(.9+.2*texture2D(tW,p*.0031).a); float l=dot(c,vec3(.3,.59,.11)); vec3 w=mix(sn,vec3(.40,.40,.40),mk.b*.55*smoothstep(.02,.2,l)); vec3 tr=mix(mix(vec3(.080,.070,.066),sn,.14*cw),mix(c*vec3(.62,.55,.75)+.004,sn,(.02+.06*n.y)*cw),clamp(ev,0.,1.)); w=mix(w,tr,smoothstep(.1,.6,wd)*max(oc,mix(.08,1.,smoothstep(uRing.x,uRing.y,rg)))); c=mix(c,w,uSnow); }
 c*=1.-.25*uWet*(1.-uSnow)*mk.b;
 diffuseColor.rgb=c; gN=n; gR=r; gE=vec3(1.,.62,.30)*uNight*mk.b*.018*(1.-wd);`
function landMaterial() {
  const w = waterPatch('', {}),
    wf = w.fm.replaceAll('vWN', 'wN_') // the lakes run the same code as the water of the game, so the two join without a line
  const m = patch(
    new THREE.MeshStandardMaterial({ roughness: 1 }),
    {
      scansOnly: true, // Distant water and land use all 16 samplers, with no brick or road.
      vd: w.vd,
      vb: w.vb + CURVE,
      uniforms: { ...RING, ...NEAR },
      fd: NEARF + MAP + WOOD + w.fd + '\nfloat wm_=0.,wa_=1.; vec3 bd_=vec3(0.);',
      fm:
        DITH +
        `farUV(vW.xz); { vec2 p=vW.xz; float sd_=textureGrad(tShore,fU,fA,fB).r-.5,aw_=clamp(fwidth(sd_)*.7,.004,.25); wm_=smoothstep(-aw_,aw_,sd_); }
 vec3 lc_=vec3(0.),ln_=vec3(0.,1.,0.),le_=vec3(0.); if(wm_<.997){ vec2 p=vW.xz; ${landF} lc_=diffuseColor.rgb; ln_=gN; le_=gE; }
 if(wm_>.003){ vec3 wN_=vec3(0.,1.,0.); { ${wf} } wa_=diffuseColor.a; if(uSnow>.01){ vec2 e_=abs(vW.xz-vec2(64.,-96.))-vec2(1920.,1536.); float i_=uSnow*smoothstep(0.,800.,max(e_.x,e_.y)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.59,.65)*(.74+.42*vn_(vW.xz/310.)+.14*vn_(vW.xz*vec2(.021,.013))),i_); gN=normalize(mix(gN,vec3(0.,1.,0.),i_)); gR=mix(gR,.8,i_); } diffuseColor.a=1.; diffuseColor.rgb=mix(lc_,diffuseColor.rgb,wm_); gN=normalize(mix(ln_,gN,wm_)); gR=mix(1.,gR,wm_); gE=mix(le_,gE,wm_); }`,
      post: `if(wm_>.003){ vec3 lo_=outgoingLight; ${w.post}\n outgoingLight=mix(lo_,outgoingLight,wm_)*mix(1.,wa_,wm_); }`
    },
    'far3d'
  )
  return air(m, 'land')
}
// walls get their colour and windows from the kind of house, roofs from the picture of the land
const PALE = [
  [0.56, 0.55, 0.52],
  [0.46, 0.4, 0.31],
  [0.3, 0.17, 0.12],
  [0.5, 0.42, 0.26],
  [0.4, 0.41, 0.42],
  [0.15, 0.15, 0.16],
  [0.21, 0.08, 0.06],
  [0.18, 0.12, 0.08],
  [0.42, 0.4, 0.37],
  [0.24, 0.1, 0.07],
  [0.55, 0.52, 0.5]
]
function houseMaterial() {
  return air(
    patch(
      new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }),
      {
        uniforms: { ...RING, ...NEAR },
        vd: NEARF + 'attribute vec4 aH; varying float vH_; flat varying float vS_; flat varying vec2 vO_;',
        vb:
          'vH_=aH.x/65.; vS_=aH.y; vO_=position.xz;' +
          CURVE +
          ' if(nearF((aH.zw-63.5)*256.+vec2(-1856.,-1632.))>fract(aH.y*.0371)*.9+.05) transformed=vec3(0.,-9e3,0.);',
        fd:
          'varying float vH_; flat varying float vS_; flat varying vec2 vO_;' +
          MAP +
          WOOD +
          `const vec3 PL[${PALE.length}]=vec3[](${PALE.map((c) => `vec3(${c.map(fl)})`)});`,
        fm: `farUV(vW.xz); { vec3 n=normalize(cross(dFdx(vW),dFdy(vW))),v=cameraPosition-vW; if(dot(n,v)<0.) n=-n; float k=floor(vS_/256.+.001),s=(vS_-k*256.)/255.,te,px=length(fwidth(vW)); vec3 c=PL[int(k)]*(1.05+.45*fract(s*7.3)),lt=vec3(0.);
 if(n.y>.25){ float b_=max(1.,7./max(px,1e-3)); fA*=b_; fB*=b_; c=farC(); fA/=b_; fB/=b_; { float l_=dot(c,vec3(.3,.59,.11)),h_=fract(s*13.7); vec3 rf_=h_<.34?vec3(.150,.062,.045):h_<.62?vec3(.085,.087,.092):h_<.80?vec3(.21,.21,.21):h_<.92?vec3(.115,.085,.066):vec3(.36,.37,.38); c=mix(rf_*clamp(l_/.13,.6,1.7),vec3(l_)*.7+c*.2,.35); } c=mix(c,vec3(.74,.79,.86),uSnow*.92); }
 else { vec2 t=normalize(vec2(-n.z,n.x)); float u=dot(vW.xz-vO_,t)+1.1,y=vH_-1.4; vec2 g=vec2(u/2.9,y/3.),f=fract(g),w=vec2(px/2.9,px/3.)*.75+.008; float b=smoothstep(.24-w.x,.24+w.x,f.x)*smoothstep(.76+w.x,.76-w.x,f.x)*smoothstep(.28-w.y,.28+w.y,f.y)*smoothstep(.80+w.y,.80-w.y,f.y),q=mix(.27,b,smoothstep(3.2,1.,px))*step(k,7.5)*step(0.,y);
  if(k>9.5) c=mix(c,vec3(.45,.06,.03),step(.5,fract(vH_/24.))); c=mix(c,vec3(.045,.055,.065)+c*.12,q*.70); lt=vec3(1.,.68,.36)*q*step(.70,h2(floor(g)+vec2(vS_,vO_.x*.37)))*uNight*.30; c*=1.-.25*exp(-max(y,0.)*.5); }
 float h=9.+9.*texture2D(tW,vW.xz*.021).r; float o=farW(vW.xz,v,te)*.35; o*=smoothstep(h+2.,h-2.,vH_-1.2)*step(k,7.5); vec3 tr=o>.004?farT(vW.xz,te):vec3(0.); tr=mix(tr,mix(vec3(.05,.046,.042),vec3(.74,.79,.86),.12),uSnow); c=mix(c,tr,o); diffuseColor.rgb=c; gN=normalize(mix(n,vec3(0.,1.,0.),o*.5)); gE=lt*(1.-o); gR=1.; }`
      },
      'far3dh'
    ),
    'house'
  )
}
// the woods beyond the single trees: upright strips with a jagged edge of tree tops (wood_*.webp, made of the game's own tree pictures), turned to the eye and sunk into the closed roof of leaves
const uEye = { value: new THREE.Vector3() },
  tStrip = { value: null }
function stripMaterial() {
  return air(
    patch(
      new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }),
      {
        uniforms: { uEye, tStrip, ...NEAR },
        vd: NEARF + 'attribute vec4 iP,iQ; uniform vec3 uEye; varying vec2 vQ; varying vec4 vK;',
        vb:
          `{ vec2 f_=normalize(uEye.xz-iP.xz+1e-3),r_=vec2(f_.y,-f_.x),c_=iP.xz-vec2(64.,-96.),t_=normalize(vec2(-c_.y,c_.x)); float s_=iQ.z/255.,k_=.92+.36*fract(s_*17.3),dn_=(1.-position.y)*${LOW ? '26.' : '24.'}; transformed=vec3(iP.x+r_.x*position.x*iP.w,iP.y+(k_-1.)*5.-dn_+(iQ.x-128.)*.5*dot(r_,t_)*position.x,iP.z+r_.y*position.x*iP.w); vQ=vec2(position.x*iP.w/128.+s_,dn_/(16.*k_)); vK=vec4(iQ.y/255.,s_,f_); } ` +
          CURVE +
          ' if(nearF(iP.xz)>fract(iQ.z*.137)*.9+.05) transformed=vec3(0.,-9e3,0.);',
        fd: `uniform sampler2D tStrip; varying vec2 vQ; varying vec4 vK;`,
        fm: `{ float sd_=vK.y,row_=step(vK.x+(fract(sd_*61.7)-.5)*.5,.5),v_=min(vQ.y,.985)*.5; vec2 q_=vec2(vQ.x,row_>.5?v_:1.-v_),da_=dFdx(vQ)*vec2(${LOW ? '1024.,128.' : '2048.,256.'}),db_=dFdy(vQ)*vec2(${LOW ? '1024.,128.' : '2048.,256.'}); float mp_=max(0.,.5*log2(max(dot(da_,da_),dot(db_,db_)))); vec4 t_=texture2D(tStrip,q_,-.5); if(t_.a*(1.+min(mp_,5.)*.07)<.5) discard;
 vec3 c=t_.rgb*(.62+.55*fract(sd_*23.1))*(.62+.76*texture2D(tW,vW.xz*.0017).g); c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*vec3(1.02,1.02,.80),.22)*uK_; float u_=texture2D(tW,vec2(vW.x+vW.z,vW.y*1.3)*.043).b;
 if(uSnow>.01){ float top_=smoothstep(.55,.0,vQ.y); c=mix(c,row_>.5?mix(vec3(.10,.09,.088),vec3(.55,.59,.66),.16+.22*u_):mix(c*vec3(.62,.62,.80)+.004,vec3(.62,.67,.75),(.10+.5*top_)*u_),uSnow); }
 diffuseColor.rgb=c; gN=normalize(vec3(vK.z,0.,vK.w)*.62+vec3((u_-.5)*.9,.80,(fract(u_*7.)-.5)*.5)); gR=1.; }`.replaceAll(
          'uK_',
          'vec3(1.42,1.36,.88)'
        )
      },
      'far3dw'
    ),
    'strip'
  )
}
// brown grey ballast, dark band of sleepers, two rails; from afar only the dark band and the light seams between the tracks are left
function railMaterial() {
  return air(
    patch(
      new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }),
      {
        uniforms: NEAR,
        vd: 'attribute vec2 aR; varying vec2 vR_;',
        vb: 'vR_=aR;' + CURVE,
        vp: 'gl_Position=projectionMatrix*vec4(mvPosition.xyz*.9968,1.);',
        fd: NEARF + 'varying vec2 vR_;',
        fm:
          DITH +
          `{ float x_=abs(vR_.y),w_=fwidth(vR_.y)+.01,n_=texture2D(tW,vW.xz*.013).g,m_=texture2D(tW,vW.xz*.11).b; if(x_>2.2+.5*m_) discard; float s_=smoothstep(1.32+w_,1.32-w_,x_),sl_=fract(vR_.x/.61),sw_=fwidth(vR_.x)/.61; s_*=mix(smoothstep(.0,.08,.27-abs(sl_-.5))*.75+.25,.72,smoothstep(.2,.8,sw_)); float r_=clamp((.055-abs(x_-.78))/w_+.5,0.,min(1.,.11/w_));
 vec3 c=mix(vec3(.062,.051,.042),vec3(.092,.080,.068),n_)*(.75+.5*m_); c=mix(c,vec3(.020,.016,.014)*(.8+.4*m_),s_*.92); c=mix(c,vec3(.20,.185,.17),r_*.8*smoothstep(.9,.2,w_)); c=mix(c,vec3(.70,.75,.82),uSnow*.62*(1.-r_)); diffuseColor.rgb=c; gN=vec3(0.,1.,0.); gR=1.; }`
      },
      'far3dr'
    ),
    'rail'
  )
}
// goods wagons: closed, tank, open with load, timber, cream, rust: body colours of the instances
const WAG = [
  [0.12, 0.06, 0.042],
  [0.085, 0.09, 0.1],
  [0.11, 0.1, 0.085],
  [0.2, 0.145, 0.09],
  [0.36, 0.33, 0.26],
  [0.05, 0.085, 0.085]
]
const join = (L) => {
  L = L.filter((a) => a?.length)
  if (L.length < 2) return L[0] || []
  const r = new L[0].constructor(L.reduce((s, a) => s + a.length, 0))
  let o = 0
  for (const a of L) {
    r.set(a, o)
    o += a.length
  }
  return r
} // fewer, larger wedges: fewer draw calls
export const PARTS = { MAP, CURVE, RING, DIR, uEye, tStrip, landMaterial, houseMaterial, stripMaterial } // for outer/far.js, the land round the player
export class Far3D {
  constructor(renderer, scene, camera, W, trees) {
    Object.assign(this, {
      r: renderer,
      scene,
      cam: camera,
      W,
      trees,
      state: 'waiting',
      err: [],
      jobs: [],
      bytes: 0,
      tris: 0,
      fr: new THREE.Frustum(),
      pm: new THREE.Matrix4()
    })
  }
  job(fn) {
    return new Promise((res, rej) =>
      this.jobs.push(() => {
        try {
          res(fn())
        } catch (e) {
          rej(e)
        }
      })
    )
  }
  work(job, ...a) {
    const id = (this.id = (this.id || 0) + 1)
    return new Promise((res, rej) => {
      ;(this.wait ||= new Map()).set(id, [res, rej])
      this.w.postMessage({ id, job, a })
    })
  }
  async start() {
    if (this.state !== 'waiting') return
    this.state = 'loading'
    try {
      if (PH.off) throw new Error('photo layers are off')
      const gl = this.r.getContext(),
        bc = gl.getExtension('WEBGL_compressed_texture_s3tc'),
        bs = gl.getExtension('WEBGL_compressed_texture_s3tc_srgb'),
        et = gl.getExtension('WEBGL_compressed_texture_etc'),
        k =
          bc && bs
            ? ['bc1', bs.COMPRESSED_SRGB_S3TC_DXT1_EXT, bc.COMPRESSED_RGB_S3TC_DXT1_EXT]
            : et
              ? ['etc1', et.COMPRESSED_SRGB8_ETC2, et.COMPRESSED_RGB8_ETC2]
              : null
      if (!k) throw new Error('no block textures')
      this.w = new Worker(new URL('./farwork.js', import.meta.url), { type: 'module' })
      this.w.onmessage = ({ data: { id, r, e } }) => {
        const q = this.wait.get(id)
        this.wait.delete(id)
        e ? q[1](new Error(e)) : q[0](r)
      }
      this.w.onerror = (e) => {
        for (const q of this.wait.values()) q[1](new Error(e.message || 'worker'))
        this.wait.clear()
      }
      const net = await this.work('land', DIR + `land_${T}.bin`)
      await this.land(net)
      FAR.tShore.value = await this.array('shore', [`shore_${T}.webp`], 4, false, 'r8', gl.R8)
      FAR.tMask.value = await this.array('mask', [`mask_${T}.webp`], 4, false, k[0], k[2])
      FAR.tLand.value = await this.array(
        'land',
        [0, 1, 2, 3].map((i) => `land_${T}_${i}.webp`),
        1,
        true,
        k[0],
        k[1]
      )
      const [hs, tr] = [
        await this.work('houses', DIR + `houses_${T}.bin`),
        await this.work('trees', DIR + `trees_${T}.bin`).catch(() => null)
      ]
      this.houses(hs)
      this.tr = tr
      this.fill = await this.work('trees', DIR + `fill_${T}.bin`).catch(() => null)
      await this.cards(await this.work('cards', DIR + `wood_${T}.bin`)).catch((e) => this.err.push(e.message))
      this.rails(await this.work('rails', DIR + 'rail.bin').catch(() => null))
      await this.ready()
      await this.woods()
    } catch (e) {
      this.state = 'none'
      this.err.push(e.message)
      this.group?.removeFromParent()
      console.warn('distant land: the plain one stays,', e.message)
    }
    this.w?.terminate()
    this.w = null
  }
  // four layers with their smaller sizes, sent to the graphics card a megabyte a frame
  async array(name, files, layers, srgb, fmt, internal) {
    const gl = this.r.getContext(),
      G = gl.TEXTURE_2D_ARRAY
    let h = null,
      t = null,
      l = 0
    for (const f of files) {
      const p = await this.work('picture', DIR + f, layers, srgb, fmt)
      if (!t)
        await this.job(() => {
          t = new THREE.DataArrayTexture(null, p.w, p.h, 4)
          t.source.dataReady = false
          h = gl.createTexture()
          gl.bindTexture(G, h)
          gl.texStorage3D(G, p.lv[0].length, internal, p.w, p.h, 4)
          for (const [a, v] of [
            [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
            [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
            [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
            [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
          ])
            gl.texParameteri(G, a, v)
          const an = gl.getExtension('EXT_texture_filter_anisotropic')
          if (an && name === 'land') gl.texParameterf(G, an.TEXTURE_MAX_ANISOTROPY_EXT, LOW ? 4 : 8)
          const q = this.r.properties.get(t)
          q.__webglTexture = h
          q.__webglInit = true
          q.__version = t.version
          this.r.state.reset()
        })
      for (const lv of p.lv) {
        for (let m = 0; m < lv.length; m++) {
          const [w, hh, d] = lv[m],
            bl = fmt === 'r8' ? 1 : 4,
            row = fmt === 'r8' ? w : Math.max(1, w >> 2) * 8,
            rows = Math.max(1, hh / bl),
            step = Math.max(1, Math.floor(1048576 / row))
          this.bytes += d.length
          for (let y = 0; y < rows; y += step) {
            const n = Math.min(step, rows - y),
              s = d.subarray(y * row, (y + n) * row),
              L = l
            await this.job(() => {
              this.r.state.bindTexture(G, h)
              for (const [a, v] of [
                [gl.UNPACK_FLIP_Y_WEBGL, false],
                [gl.UNPACK_ALIGNMENT, 1],
                [gl.UNPACK_ROW_LENGTH, 0],
                [gl.UNPACK_SKIP_ROWS, 0],
                [gl.UNPACK_SKIP_PIXELS, 0],
                [gl.UNPACK_IMAGE_HEIGHT, 0],
                [gl.UNPACK_SKIP_IMAGES, 0]
              ])
                this.r.state.pixelStorei(a, v)
              if (fmt === 'r8') gl.texSubImage3D(G, m, 0, y, L, w, n, 1, gl.RED, gl.UNSIGNED_BYTE, s)
              else gl.compressedTexSubImage3D(G, m, 0, y * bl, L, w, Math.min(hh - y * bl, n * bl), 1, internal, s)
            })
          }
        }
        l++
      }
    }
    return t
  }
  async land({ V, M, idx }) {
    this.group = new THREE.Group()
    this.group.name = 'far3d'
    const p = new THREE.BufferAttribute(V, 3),
      n = new THREE.BufferAttribute(M, 4, true),
      f = new THREE.BufferAttribute(new Uint8Array((V.length / 3) * 2), 2, true),
      m = (this.mat = landMaterial())
    this.wedge = []
    this.pts = []
    idx.forEach((I, k) => {
      if (!I.length) return
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', p)
      g.setAttribute('normal', n)
      g.setAttribute('aF', f)
      g.setIndex(new THREE.BufferAttribute(I, 1))
      const q = new THREE.Mesh(g, m)
      q.frustumCulled = false
      q.matrixAutoUpdate = false
      q.renderOrder = 1
      this.group.add(q)
      this.bytes += I.length * 4
      this.tris += I.length / 3
      const pts = []
      for (const a of [k, k + 0.5, k + 1])
        for (const r of [900, 22500])
          for (const y of [40, 230]) {
            const w = (a / 16) * Math.PI * 2 - Math.PI
            pts.push(
              new THREE.Vector3(
                64 + Math.cos(w) * r * (r > 9999 && a === k + 0.5 ? 1.02 : 1),
                y - (r > 9999 ? 60 : 0),
                -96 + Math.sin(w) * r
              )
            )
          }
      this.wedge.push([q, pts])
      this.pts[k] = pts
    })
    this.two = (k) => [...(this.pts[k] || []), ...(this.pts[k + 1] || [])]
    this.bytes += V.byteLength * 1.5
  }
  houses({ P, Q, idx, solid }) {
    this.solid = solid
    const p = new THREE.BufferAttribute(P, 3),
      q = new THREE.BufferAttribute(Q, 4),
      m = houseMaterial()
    nearHouse(m)
    idx.forEach((_, k) => {
      if (k & 3) return
      const I = join(idx.slice(k, k + 4))
      if (!I.length) return
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', p)
      g.setAttribute('normal', p)
      g.setAttribute('aH', q)
      g.setIndex(new THREE.BufferAttribute(I, 1))
      const o = new THREE.Mesh(g, m)
      o.frustumCulled = false
      o.matrixAutoUpdate = false
      this.group.add(o)
      this.wedge.push([o, this.two(k >> 1)])
      this.bytes += I.length * 4
      this.tris += I.length / 3
    })
    this.bytes += P.byteLength + Q.byteLength
  }
  rails(d) {
    if (!d) return
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(d.P, 3))
    g.setAttribute(
      'normal',
      new THREE.BufferAttribute(
        new Float32Array(d.P.length).map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3
      )
    )
    g.setAttribute('aR', new THREE.BufferAttribute(d.A, 2))
    g.setIndex(new THREE.BufferAttribute(d.I, 1))
    const m = new THREE.Mesh(g, railMaterial())
    m.name = 'far rails'
    m.frustumCulled = false
    m.matrixAutoUpdate = false
    m.renderOrder = 1.5
    this.group.add(m)
    const n = d.W.length / 6,
      b = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      o = new THREE.InstancedMesh(
        b,
        air(
          patch(
            new THREE.MeshStandardMaterial({ roughness: 0.8 }),
            {
              vb: CURVE.replaceAll('transformed.xz', '(instanceMatrix[3].xz)'),
              fd: '',
              fm: `{ float y_=fract(vW.y); diffuseColor.rgb=vec3(.8+.4*texture2D(tW,vW.xz*.09).g+step(.5,gN.y)*uSnow*3.); gR=.8; }`
            },
            'far3dg'
          ),
          'wagon'
        ),
        n
      ),
      M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      p = new THREE.Vector3(),
      s = new THREE.Vector3(),
      c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const [x, z, y, a, l, k] = d.W.subarray(i * 6, i * 6 + 6),
        v = ((i * 37) % 23) / 23
      M.compose(
        p.set(x / 4, y / 20 + 0.95, z / 4),
        q.setFromAxisAngle(up, a / 1000),
        s.set(2.7, [3, 2.7, 1.9, 2.4, 3.2, 1.7][k], l / 10)
      )
      o.setMatrixAt(i, M)
      o.setColorAt(i, c.setRGB(...WAG[k].map((e) => e * (0.75 + v * 0.6))))
    }
    o.name = 'far wagons'
    o.frustumCulled = false
    o.matrixAutoUpdate = false
    o.renderOrder = 0.6
    this.group.add(o)
  }
  async cards({ P, Q, cnt }) {
    const t = await photo(this.r, DIR + `wood_${T}.webp`, 0, 0, {
      plain: true,
      srgb: true,
      light: true,
      wrapS: true,
      flip: true,
      an: 2
    })
    tStrip.value = t
    const m = stripMaterial(),
      p = new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3),
      n = new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)
    let at = 0
    cnt.forEach((_, k) => {
      if (k & 1) return
      const c = cnt[k] + (cnt[k + 1] || 0)
      if (!c) return
      const g = new THREE.InstancedBufferGeometry()
      g.setAttribute('position', p)
      g.setAttribute('normal', n)
      g.setIndex([0, 1, 2, 0, 2, 3])
      g.setAttribute('iP', new THREE.InstancedBufferAttribute(P.subarray(at * 4, (at + c) * 4), 4))
      g.setAttribute('iQ', new THREE.InstancedBufferAttribute(Q.subarray(at * 4, (at + c) * 4), 4))
      g.instanceCount = c
      at += c
      const o = new THREE.Mesh(g, m)
      o.name = 'wood rows'
      o.frustumCulled = false
      o.matrixAutoUpdate = false
      o.renderOrder = 0.5
      this.group.add(o)
      if (this.two(k).length) this.wedge.push([o, this.two(k)])
    })
    this.bytes += P.byteLength + Q.byteLength
    this.tris += at * 2
  }
  // the first woods outside: the flat tree pictures of trees3d.js, one draw for each wedge
  async woods() {
    const t = this.trees,
      d = this.tr,
      none = () => {
        RING.uRing.value.x = 0
        RING.uRing.value.y = 40
      }
    if (!t || !d) return none()
    for (let i = 0; i < 120 && t.state !== 'ready' && t.state !== 'none'; i++)
      await new Promise((r) => setTimeout(r, 500))
    if (t.state !== 'ready') return none()
    const W = new THREE.Group(),
      mk = (b, m) => {
        const g = new THREE.InstancedBufferGeometry(),
          g0 = t.im.geometry
        g.index = g0.index
        for (const a of ['position', 'normal']) g.setAttribute(a, g0.attributes[a])
        g.setAttribute('iI', new THREE.InstancedBufferAttribute(b, 1))
        g.instanceCount = b.length
        const o = new THREE.Mesh(g, m)
        o.receiveShadow = true
        o.renderOrder = 1
        W.add(o)
        return o
      }
    const m = await this.trees_(d, new THREE.Vector4(0, 1, -100, 1))
    this.tr = null
    d.L.forEach((_, k) => {
      if (k & 1) return
      const l = join(d.L.slice(k, k + 2))
      if (!l.length) return
      const o = mk(l, m),
        R = d.r
      o.all = l.slice()
      o.tix = Int32Array.from(
        l,
        (i) => (Math.floor((R[i * 10 + 2] + 1632) / 256) + 64) * 128 + Math.floor((R[i * 10] + 1856) / 256) + 64
      )
      ;(this.lists ||= []).push(o)
      this.nk = null
      o.frustumCulled = false
      this.wedge.push([o, this.two(k)])
    })
    // closed canopy inside the game: the laser saw leaves where no single tree was found. From 170 m on only, the ground below belongs to the real ones
    const f = this.fill
    this.fill = null
    if (f) {
      const m2 = await this.trees_(f, new THREE.Vector4(0, 1, LOW ? 150 : 190, 50)),
        C = new Map(),
        R = f.r
      for (let i = 0; i < f.n; i++) {
        const k = (R[i * 10] > 64) * 2 + (R[i * 10 + 2] > -96)
        C.has(k) ? C.get(k).push(i) : C.set(k, [i])
      }
      for (const l of C.values()) {
        const b = new THREE.Box3(),
          v = new THREE.Vector3()
        for (const i of l) b.expandByPoint(v.set(R[i * 10], R[i * 10 + 1] + 8, R[i * 10 + 2]))
        const o = mk(new Float32Array(l), m2)
        o.name = 'filled canopy'
        o.geometry.boundingSphere = b.getBoundingSphere(new THREE.Sphere())
        o.geometry.boundingSphere.radius += 14
      }
    }
    await this.job(() => {
      this.group.add(W)
      this.nt = d.n
    })
  }
  async trees_(d, fade) {
    const t = this.trees,
      B = [
        ['linden_A', 'linden_B'],
        ['maple_A', 'maple_B'],
        ['birch_A', 'birch_A', 'birch_B'],
        ['pine_A', 'pine_B'],
        ['spruce_A', 'spruce_B'],
        ['linden_B']
      ],
      P = new Float32Array(2048 * Math.ceil(d.n / 1024) * 4),
      R = d.r
    for (let i = 0; i < d.n; i++) {
      const o = i * 10,
        sd = R[o + 9],
        b = B[R[o + 5]],
        set = b[sd % b.length],
        it = t.items[set],
        sy = R[o + 3] / it.height_m,
        r0 = (it.dims_m[0] + it.dims_m[2]) / 4
      P.set(
        [
          R[o],
          R[o + 1] - 0.1,
          R[o + 2],
          R[o + 6],
          Math.min(1.7, Math.max(0.6, R[o + 4] / r0 / sy)) * sy,
          sy,
          R[o + 7] + 8 * t.sets.indexOf(set),
          sd + R[o + 8] * 0.96
        ],
        i * 8
      )
    }
    const tx = new THREE.DataTexture(P, 2048, P.length / 8192, THREE.RGBAFormat, THREE.FloatType)
    tx.needsUpdate = true
    await this.job(() => this.r.initTexture(tx))
    this.bytes += P.byteLength
    const m = impostorMaterial(t.sets.length, { px: LOW ? 128 : 256, single: LOW, tone: t.tone })
    Object.assign(m.userData.u, { tTree: { value: tx }, uFade: { value: fade } })
    return m
  }
  async ready() {
    const o = this.r.getRenderTarget(),
      rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    let c
    try {
      this.r.setRenderTarget(rt)
      c = this.r.compileAsync(this.group, this.cam, this.scene)
    } finally {
      this.r.setRenderTarget(o)
    }
    await Promise.race([c, new Promise((r) => setTimeout(r, 9000))])
    rt.dispose()
    await this.job(() => {
      this.scene.add(this.group)
      for (const m of this.W.oldFar || []) m.visible = false
      this.cam.far = 45000
      this.cam.updateProjectionMatrix()
      this.state = 'ready'
      const { x, z } = this.cam.position
      for (const p of this.solid) {
        let a = 1e9,
          b = -1e9,
          c = 1e9,
          d = -1e9
        for (let i = 1; i < p.length; i += 2) {
          a = Math.min(a, p[i])
          b = Math.max(b, p[i])
          c = Math.min(c, p[i + 1])
          d = Math.max(d, p[i + 1])
        }
        if (this.W.outer?.kind(...this.W.outer.tileOf((a + b) / 2, (c + d) / 2)) === 't') continue
        if (x < a || x > b || z < c || z > d) this.W.addWall?.(p)
      }
    })
  }
  // S: Map of 'ti,tj' -> 0..1, how far a near tile stands (outer/index.js); x, z: the camera
  near(S, x, z) {
    const a = Math.floor((x + 1856) / 256) - 7,
      b = Math.floor((z + 1632) / 256) - 7,
      B = (this.nb ||= new Uint8Array(NEAR.uNear.value.buffer)),
      F = (this.nf ||= new Uint8Array(16384))
    B.fill(0)
    F.fill(0)
    NEAR.uNw.value.set(-1856 + a * 256, -1632 + b * 256)
    let key = ''
    for (const [k, f] of S) {
      const c = k.indexOf(','),
        i = +k.slice(0, c),
        j = +k.slice(c + 1),
        u = i - a,
        v = j - b
      if (u >= 0 && u < 16 && v >= 0 && v < 16) B[v * 16 + u] = Math.round(f * 255)
      if (f >= 1) {
        key += k + ' '
        F[(j + 64) * 128 + i + 64] = 1
      }
    }
    if (key === this.nk || !this.lists) return
    this.nk = key // single trees: the lists of numbers leave out those that stand on near tiles
    for (const o of this.lists) {
      const at = o.geometry.attributes.iI,
        q = at.array,
        A = o.all,
        T = o.tix
      let n = 0
      for (let i = 0; i < A.length; i++) if (!F[T[i]]) q[n++] = A[i]
      if (n !== o.geometry.instanceCount) {
        o.geometry.instanceCount = n
        at.needsUpdate = true
      }
    }
  }
  update() {
    this.jobs.shift()?.()
    if (this.state !== 'ready') return
    uEye.value.copy(this.cam.position)
    {
      const p = this.cam.position,
        up = p.y > 125 || p.y - this.W.height(p.x, p.z) > 12
      for (const n of ['far wagons', 'far rails']) {
        const o = ((this.flat ||= {})[n] ??= this.group.getObjectByName(n) || 0)
        if (o) o.visible = up
      }
    } // from a street nobody sees the railway outside the town
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse))
    for (const [m, pts] of this.wedge)
      m.visible = this.fr.planes.every((q, i) => i > 3 || pts.some((v) => q.distanceToPoint(v) > 0))
  }
}
