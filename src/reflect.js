import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { U } from './shared.js'
// Keeps last frame's picture and depth so water can trace real reflections of banks, bridges and buildings.
Object.assign(U, {
  tPrev: { value: null },
  uPV: { value: new THREE.Matrix4() },
  uPC: { value: new THREE.Vector3() },
  uSSR: { value: 0 }
})
export class Reflect {
  constructor(camera) {
    this.cam = camera
    this.rt = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false
    })
    // The middle of a point of this half-size picture is the corner of four points of the big one. Reading the depth there gave one or the other by chance: on a lake from above
    // metres too near, so the water mirrored itself in dark patches with straight edges. On one surface the four are averaged (exact on a plane), at an edge one of them is taken
    this.m = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: { tC: { value: null }, tZ: { value: null }, n: { value: 0.2 }, f: { value: 16000 } },
      vertexShader: 'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        'uniform sampler2D tC,tZ; uniform float n,f; varying vec2 v; float D(float z){ return 2.*n*f/(f+n-(z*2.-1.)*(f-n)); } void main(){ ivec2 m=textureSize(tZ,0)-1,i=clamp(ivec2(floor(v*vec2(m+1)-.5)),ivec2(0),m),j=min(i+1,m); float a=texelFetch(tZ,i,0).r,b=texelFetch(tZ,j,0).r,c=texelFetch(tZ,ivec2(i.x,j.y),0).r,e=texelFetch(tZ,ivec2(j.x,i.y),0).r,d=D(a),l=D(min(min(a,b),min(c,e))),h=D(max(max(a,b),max(c,e))); if(h-l<.12*l) d=D((a+b+c+e)*.25); gl_FragColor=vec4(min(texture2D(tC,v).rgb,vec3(40.)),min(d,60000.)); }'
    })
    this.q = new FullScreenQuad(this.m)
    this.pv = new THREE.Matrix4()
    this.pc = new THREE.Vector3()
  }
  size(w, h) {
    this.rt.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1))
  }
  begin() {
    if (!this.ok) return
    U.tPrev.value = this.rt.texture
    U.uPV.value.copy(this.pv)
    U.uPC.value.copy(this.pc)
    U.uSSR.value = 1
  }
  end(r, color, depth) {
    const u = this.m.uniforms
    u.tC.value = color
    u.tZ.value = depth
    u.n.value = this.cam.near
    u.f.value = this.cam.far
    U.uSSR.value = 0
    U.tPrev.value = null
    const o = r.getRenderTarget()
    r.setRenderTarget(this.rt)
    this.q.render(r)
    r.setRenderTarget(o)
    this.pv.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)
    this.pc.copy(this.cam.position)
    this.ok = true
  }
}
export const ssrFD = `uniform sampler2D tPrev; uniform mat4 uPV; uniform float uSSR; float ssrT=50.; // ssrT: how far the last hit was
// at the edge of a thin thing the smoothed distance is a mix of near and far where nothing is: only trust it where the exact texel agrees
bool ssrOk(vec2 u,float d,float w0){ float z=texelFetch(tPrev,ivec2(u*vec2(textureSize(tPrev,0))),0).a; return z>w0&&abs(z-d)<.06*d+.25; }
// w0: how far the mirror itself is. A mirrored ray leads away from the eye, so whatever stands nearer than that (a chair in front of the lake) is not in the reflection
vec4 ssr(vec3 p,vec3 r){ if(uSSR<.5||r.y<.0) return vec4(0.); float w0=(uPV*vec4(p,1.)).w*.985-.12; float jt=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float t=.6+jt*.8+w0*.003,st=.9; 
 for(int i=0;i<34;i++){ vec3 q=p+r*t; vec4 c=uPV*vec4(q,1.); if(c.w<.3) break; vec2 u=c.xy/c.w*.5+.5; if(u.x<0.||u.x>1.||u.y>1.||u.y<0.) break; float d=texture2D(tPrev,u).a; float e=c.w-d;
  if(e>0.&&e<st*2.2+1.+c.w*.02&&ssrOk(u,d,w0)){ float a=t-st,b=t; for(int k=0;k<4;k++){ float m=(a+b)*.5; c=uPV*vec4(p+r*m,1.); u=c.xy/c.w*.5+.5; if(c.w>texture2D(tPrev,u).a) b=m; else a=m; } 
   vec2 ed=smoothstep(vec2(0.),vec2(.08),u)*smoothstep(vec2(1.),vec2(.92),u); vec4 T_=texture2D(tPrev,u); if(ssrOk(u,T_.a,w0)){ ssrT=b; return vec4(T_.rgb,ed.x*ed.y); } }
  st=min(st*1.17,60.); t+=st; } return vec4(0.); }`
// open water: the way of the ray is found on a flat mirror, so neighbouring points agree on what they hit, and the waves then only move the place in the picture they show,
// drawn out up and down by sp, the slopes too small to see. Banks, houses and chimneys stay whole and end in long soft streaks instead of single points
// (a ray that meets nothing sees the sky: the place looked up for it lies far behind the point itself, or one would find the water between the two: a dark band across the lake)
export const ssrSoftFD = `vec4 ssrSoft(vec3 p,vec3 V,vec3 r,float sp){ if(uSSR<.5) return vec4(0.); vec3 f=vec3(V.x,abs(V.y)+.002,V.z); ssrT=140.; vec4 h=ssr(p,f); if(h.a<.01) ssrT=max(140.,8.*length(p-cameraPosition)); float w0=(uPV*vec4(p,1.)).w*.985-.12,jt=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),wa=0.; vec3 a=vec3(0.);
 for(int i=0;i<4;i++){ vec4 c=uPV*vec4(p+normalize(vec3(r.x,max(r.y+(float(i)+mix(.5,jt,.65)-2.)*sp,.002),r.z))*ssrT,1.); if(c.w<.3) continue; vec2 u=c.xy/c.w*.5+.5,e=smoothstep(vec2(0.),vec2(.06),u)*smoothstep(vec2(1.),vec2(.92,.72),u); float w=e.x*e.y; if(w<=0.) continue; vec4 q=texture2D(tPrev,u); w*=step(w0,q.a); a+=min(q.rgb,vec3(8.))*w; wa+=w; }
 wa*=.25; if(wa<.01) return h; return vec4(mix(h.rgb,a*.25/wa,max(wa,1.-h.a)),max(wa,h.a*.5)); }`
export const ssrPost = `{ vec3 V_=normalize(vW-cameraPosition); vec3 N_=normalize(vec3(gN.x*.55,1.,gN.z*.55)); float nv=max(dot(-V_,N_),0.); vec3 R_=reflect(V_,N_); R_.y=abs(R_.y)+.004; vec4 s_=ssr(vW,normalize(R_)); float F_=.02+.98*pow(1.-nv,5.); outgoingLight+=(s_.rgb*F_-reflectedLight.indirectSpecular)*s_.a*(1.-smoothstep(.2,.6,gR)); }`

// wet streets: standing water mirrors, damp asphalt smears lights into tall streaks
export const ssrWet = `if(uSSR>.5&&uWet>.05&&uSnow<.5&&gR<.5){ vec3 V_=normalize(vW-cameraPosition); float dm_=smoothstep(.08,.3,gR); vec3 N_=normalize(vec3(gN.x*.30,1.,gN.z*.30)); float nv=max(dot(-V_,N_),0.),F_=.02+.98*pow(1.-nv,5.); vec3 R_=reflect(V_,N_); R_.y=abs(R_.y)+.004; R_=normalize(R_); vec4 s_=ssr(vW,R_); vec3 o_=(s_.rgb*F_-reflectedLight.indirectSpecular)*s_.a;
 if(dm_>.01){ // damp asphalt: the picture of last frame drawn out along the line where the rough surface throws it, up and down far more than sideways
  float w0=(uPV*vec4(vW,1.)).w*.985-.12,T_=s_.a>.01?max(ssrT,3.):50.,jt=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),hl=length(R_.xz)+1e-4,el=R_.y/hl,wa=0.,wt_=0.; vec2 hr=R_.xz/hl; vec3 ac=vec3(0.);
  for(int i=0;i<10;i++){ float k=(float(i)+jt)*.1,w=exp(-9.*(k-.38)*(k-.38)),sd_=(fract(float(i)*.618+.3)-.5)*.045; wt_+=w; vec4 c=uPV*vec4(vW+normalize(vec3(hr.x-hr.y*sd_,max(el*.3+.004,el+mix(-.11,.19,k)),hr.y+hr.x*sd_))*T_,1.); if(c.w<.3) continue; vec2 u=c.xy/c.w*.5+.5; vec2 e=smoothstep(vec2(0.),vec2(.05),u)*smoothstep(vec2(1.),vec2(.95),u); vec4 q=textureLod(tPrev,clamp(u,0.,1.),0.); w*=e.x*e.y*step(w0,q.a); ac+=min(q.rgb,vec3(8.))*w; wa+=w; }
  o_=mix(o_,(ac/max(wa,1e-3)*F_*.50-reflectedLight.indirectSpecular)*min(1.,wa/wt_*1.4),dm_); }
 outgoingLight+=o_*uWet; }`
