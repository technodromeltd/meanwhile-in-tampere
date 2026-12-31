import * as THREE from 'three'
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { U } from './shared.js'
import { gather } from './air.js'
// The last steps of the picture. Phones: the scene is drawn small with four samples a pixel (thin lines without steps), gets the shade of corners and
// feet from its own depth, a small glow round lamps and the film curve in one step; the final step of every device draws it to the size of the screen
// along the edges (after AMD's FSR 1, MIT) with the sharpening, the grading and the lens.
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
  mat = (uniforms, fragmentShader, defines = {}) =>
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms,
      vertexShader: VS,
      fragmentShader,
      defines
    })
const RT = (o) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o })
// the glow of lamps on fast devices: tight round the lamp, and no lamp however near gives more than five times the threshold, so nothing washes the picture white
export const tight = (b) => {
  b.radius = 0
  const f = b.compositeMaterial.uniforms.bloomFactors.value
  ;[1, 0.5, 0.17, 0.04, 0].forEach((x, i) => (f[i] = x))
  b.materialHighPassFilter.fragmentShader =
    'uniform sampler2D tDiffuse; uniform float luminosityThreshold; varying vec2 vUv; void main(){ vec3 c=min(texture2D(tDiffuse,vUv).rgb,vec3(1e3)); float v=dot(c,vec3(.2126,.7152,.0722)),m=max(c.r,max(c.g,c.b)); c*=smoothstep(luminosityThreshold,luminosityThreshold*1.7,v)*min(1.,luminosityThreshold*5./max(m,1e-4)); gl_FragColor=vec4(c,1.); }'
  b.materialHighPassFilter.needsUpdate = true
  return b
}
export class LowScene extends Pass {
  constructor(renderer, scene, camera, uWB) {
    super()
    Object.assign(this, { scene, camera, strength: 0.1, threshold: 2 })
    this.rt = RT({
      depthBuffer: true,
      samples: Math.min(4, renderer.capabilities.maxSamples || 0),
      depthTexture: new THREE.DepthTexture(4, 4)
    })
    this.a = RT()
    this.b = RT()
    this.mB = mat(
      { t: { value: null }, p: { value: new THREE.Vector2() }, k: { value: 1 } },
      'uniform sampler2D t; uniform vec2 p; uniform float k; varying vec2 v; vec3 g(vec2 o){ vec3 c=min(texture2D(t,v+o*p).rgb,vec3(60.)); float l=dot(c,vec3(.3,.59,.11)); return c*smoothstep(k,k*1.6,l)*min(1.,k*5./max(max(c.r,c.g),max(c.b,1e-4))); } void main(){ gl_FragColor=vec4((g(vec2(-1.5))+g(vec2(1.5,-1.5))+g(vec2(-1.5,1.5))+g(vec2(1.5)))*.25,1.); }'
    )
    this.mG = mat(
      { t: { value: null }, p: { value: new THREE.Vector2() } },
      'uniform sampler2D t; uniform vec2 p; varying vec2 v; void main(){ vec3 c=texture2D(t,v).rgb*.2; for(int i=0;i<4;i++){ float o=float(i)*2.+1.4,w=.4*exp(-o*o*.045)*.62; c+=(texture2D(t,v+p*o).rgb+texture2D(t,v-p*o).rgb)*w; } gl_FragColor=vec4(c,1.); }'
    )
    this.mO = mat(
      {
        t: { value: this.rt.texture },
        z: { value: this.rt.depthTexture },
        g: { value: this.a.texture },
        airLight: { value: this.b.texture },
        airSize: { value: new THREE.Vector2() },
        k: { value: 0 },
        nf: { value: new THREE.Vector2() },
        pj: { value: new THREE.Vector2() },
        toneMappingExposure: { value: 1 },
        uWB,
        uTn: U.uTn
      },
      `#include <tonemapping_pars_fragment>
uniform sampler2D t,g; uniform highp sampler2D z; uniform float k; uniform vec2 nf,pj; varying vec2 v;
${gather}
float iz(vec2 u){ return 1./nf.x-texture2D(z,u).r*(1./nf.x-1./nf.y); } // one over the distance: straight across every flat face
float ao(){ float c=iz(v),d=1./c; if(d>90.) return 1.; float o=0.; for(int i=0;i<5;i++){ float a=float(i)*1.2566+.4,R=.16+.17*float(i); vec2 e=vec2(cos(a),sin(a))*pj*min(R*c,.09); float p=iz(v+e),q=iz(v-e),h=((p+q)*.5-c)*d*d/R; o+=smoothstep(.03,.55,h)*smoothstep(3.2,1.1,(max(p,q)-c)*d*d/R); } return 1.-.62*o*.2*smoothstep(90.,45.,d); }
void main(){ vec3 c=texture2D(t,v).rgb*ao()+texture2D(g,v).rgb*k;
if(airSize.x>0.) c+=inScatter(v,1./iz(v));
gl_FragColor=sRGBTransferOETF(vec4(CustomToneMapping(c),1.)); }`
    )
    this.q = new FullScreenQuad(this.mO)
  }
  setSize(w, h) {
    this.rt.setSize(w, h)
    const a = Math.max(2, Math.round(w / 6)),
      b = Math.max(2, Math.round(h / 6))
    this.a.setSize(a, b)
    this.b.setSize(a, b)
    this.mB.uniforms.p.value.set(1 / w, 1 / h)
  }
  draw(r, m, to) {
    this.q.material = m
    r.setRenderTarget(to)
    this.q.render(r)
  }
  render(r, write) {
    r.setRenderTarget(this.rt)
    r.render(this.scene, this.camera)
    const g = this.mG.uniforms,
      o = this.mO.uniforms,
      e = this.camera.projectionMatrix.elements,
      B = this.mB.uniforms
    B.t.value = this.rt.texture
    B.k.value = this.threshold
    this.draw(r, this.mB, this.a)
    for (const [s, d, x, y] of [
      [this.a, this.b, 1, 0],
      [this.b, this.a, 0, 1],
      [this.a, this.b, 0, 0]
    ].slice(0, 2)) {
      g.t.value = s.texture
      g.p.value.set(x / s.width, y / s.height)
      this.draw(r, this.mG, d)
    }
    // After blurring, a holds the bloom. Reuse b for scattering on
    // low quality, at one sixth resolution, with the resolved scene depth.
    o.airSize.value.set(0, 0)
    if (this.indoor) {
      const pass = this.indoor
      this.indoor = null
      pass.material.uniforms.sceneZ.value = this.rt.depthTexture
      this.draw(r, pass.material, this.b)
      o.airSize.value.set(this.b.width, this.b.height)
    }
    o.k.value = this.strength
    o.nf.value.set(this.camera.near, this.camera.far)
    o.pj.value.set(e[0] * 0.5, e[5] * 0.5)
    o.toneMappingExposure.value = r.toneMappingExposure
    this.draw(r, this.mO, this.renderToScreen ? null : write)
  }
}
// final step. sc: size of the drawn picture, up: 1 when it is smaller than the screen
export const lens = () => ({
  uniforms: {
    tDiffuse: { value: null },
    t: { value: 0 },
    k: { value: 0.16 },
    sc: { value: new THREE.Vector2(4, 4) },
    up: { value: 0 },
    sh: { value: 0 },
    tn: { value: 0 }
  },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float t,k,up,sh,tn; uniform vec2 sc; varying vec2 v;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+t)*43758.5453); }
float Y(vec3 c){ return c.g+.5*(c.r+c.b); }
void ed(inout vec2 D,inout float N,float w,float a,float b,float c,float d,float e){ float x=d-b,m=max(abs(d-c),abs(c-b)); D.x+=x*w; m=clamp(abs(x)/max(m,1e-4),0.,1.); N+=m*m*w; x=e-a; m=max(abs(e-c),abs(c-a)); D.y+=x*w; m=clamp(abs(x)/max(m,1e-4),0.,1.); N+=m*m*w; }
void tp(inout vec4 s,vec2 o,vec2 D,vec2 L,float lb,float cl,vec3 c){ o=vec2(dot(o,D),dot(o,vec2(-D.y,D.x)))*L; float d=min(dot(o,o),cl),B=.4*d-1.,A=lb*d-1.; B*=B; A*=A; B=(1.5625*B-.5625)*A; s+=vec4(c*B,B); }
vec3 grow(vec2 u){ vec2 p=u*sc-.5,f=floor(p); p-=f; ivec2 o=ivec2(f),M=ivec2(sc)-1;
#define T_(x,y) texelFetch(tDiffuse,clamp(o+ivec2(x,y),ivec2(0),M),0).rgb
 vec3 F=T_(0,0),g=T_(1,0),j=T_(0,1),K=T_(1,1),m=min(min(F,g),min(j,K)),x=max(max(F,g),max(j,K)); if(all(lessThan(x-m,vec3(.005)))) return mix(mix(F,g,p.x),mix(j,K,p.x),p.y); // sky and even walls: the result lies between these four anyway
 vec3 b=T_(0,-1),c=T_(1,-1),e=T_(-1,0),H=T_(2,0),i=T_(-1,1),l=T_(2,1),n=T_(0,2),q=T_(1,2); float bl=Y(b),cL=Y(c),el=Y(e),fl=Y(F),gl=Y(g),hl=Y(H),il=Y(i),jl=Y(j),kl=Y(K),ll=Y(l),nl=Y(n),ql=Y(q);
 vec2 D=vec2(0.); float N=0.; ed(D,N,(1.-p.x)*(1.-p.y),bl,el,fl,gl,jl); ed(D,N,p.x*(1.-p.y),cL,fl,gl,hl,kl); ed(D,N,(1.-p.x)*p.y,fl,il,jl,kl,nl); ed(D,N,p.x*p.y,gl,jl,kl,ll,ql);
 float dr=dot(D,D); D=dr<3e-5?vec2(1.,0.):D*inversesqrt(dr); N*=.5; N*=N; float st=1./max(abs(D.x),abs(D.y)); vec2 L=vec2(1.+(st-1.)*N,1.-.5*N); float lb=.5-.29*N,cl=1./lb; vec4 s=vec4(0.);
 tp(s,vec2(0.,-1.)-p,D,L,lb,cl,b); tp(s,vec2(1.,-1.)-p,D,L,lb,cl,c); tp(s,vec2(-1.,0.)-p,D,L,lb,cl,e); tp(s,-p,D,L,lb,cl,F); tp(s,vec2(1.,0.)-p,D,L,lb,cl,g); tp(s,vec2(2.,0.)-p,D,L,lb,cl,H); tp(s,vec2(-1.,1.)-p,D,L,lb,cl,i); tp(s,vec2(0.,1.)-p,D,L,lb,cl,j); tp(s,vec2(1.)-p,D,L,lb,cl,K); tp(s,vec2(2.,1.)-p,D,L,lb,cl,l); tp(s,vec2(0.,2.)-p,D,L,lb,cl,n); tp(s,vec2(1.,2.)-p,D,L,lb,cl,q);
 vec3 a=s.rgb/s.w; a+=(a-(b+c+e+H+i+l+n+q)*.125)*.16; return clamp(a,m,x); }
void main(){ vec3 c; if(up>.5) c=grow(v); else { c=texture2D(tDiffuse,v).rgb; vec2 e=1./sc; vec3 a=texture2D(tDiffuse,v+vec2(e.x,0.)).rgb,b=texture2D(tDiffuse,v-vec2(e.x,0.)).rgb,d=texture2D(tDiffuse,v+vec2(0.,e.y)).rgb,f=texture2D(tDiffuse,v-vec2(0.,e.y)).rgb; c=clamp(c+(c*4.-a-b-d-f)*sh,min(c,min(min(a,b),min(d,f))),max(c,max(max(a,b),max(d,f)))); }
 float l=dot(c,vec3(.3,.59,.11)),K=clamp((k-.2)/.18,0.,1.); vec3 g=c-l; float rd=smoothstep(.10,.42,c.r-max(c.g,c.b)*1.02)*K; float lo_=smoothstep(.34,.04,l)*K; c=l+g*(mix(1.04+.2*K,1.18,tn)-.28*rd-mix(.36,.30,tn)*lo_); c*=1.-.10*rd; // strong brick and roof reds are the first colours a camera takes back
 float bk=(k-.16)*.23*(1.-tn); c=max(c-bk,0.)/(1.-bk); c=mix(c,c*c*(3.-2.*c),k*(1.-tn)); vec2 q=v-.5; c*=1.-dot(q,q)*(.38-(k-.16)*.7); c-=max(c-.86,0.)*.22*K*(1.-tn); // the last whites roll off
 float n=h(floor(gl_FragCoord.xy/1.5))+h(gl_FragCoord.xy+7.)-1.; c+=n*(.010+.018*(1.-abs(l*2.-1.))*.6+.09*max(0.,.32-k)*(1.-l)); gl_FragColor=vec4(c,1.); }`
})
