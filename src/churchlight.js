// Look into the room from the sun, in the same local metres as churchgeo.
// RGB is the glass on the way in, depth is the first opaque surface behind
// it. Both the sun patch on that surface and the air use this same map.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const vertexShader = `
attribute vec4 col;
varying float pane;
varying vec2 v;
void main(){
  v=uv; pane=col.a*255./16.;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`

// Some of the source photos include foreground lamps and organ pipes.
// Sample the matching unobstructed side of the symmetrical leadwork.
// Use the same coordinates for the projected and visible glass.
export const glassSample = (atlas) => {
  const box = (name) => 'vec4(' + atlas[name].slice(0, 4).join(',') + ')'
  return `
vec3 glassSample(sampler2D atlas, vec2 uv, float kind) {
  // Derivatives across a mirror or repeat would bleed other pictures into the seam.
  vec2 dx=dFdx(uv), dy=dFdy(uv);
  float scale=1.;
  if(kind<.5) {
    // Five stars across wide ground floor lights, three on the narrow ones.
    vec4 r=${box('w_low')};
    scale=5./3.;
    float x=(uv.x-r.x)/(r.z-r.x)*scale;
    uv.x=r.x+(r.z-r.x)*(x-step(2./3.,x)*(2./3.));
  }
  ${['w_alt', 'w_dove', 'w_org']
    .map(
      (name, i) => `{
    vec4 r=${box(name)};
    vec2 p=(uv-r.xy)/(r.zw-r.xy);
    if(all(greaterThanEqual(p,vec2(0.))) && all(lessThanEqual(p,vec2(1.))) &&
      ${['p.x<.265', 'p.x<.49', 'p.x>.75'][i]}) { uv.x=r.x+r.z-uv.x; scale=-1.; }
  }`
    )
    .join('\n')}
  vec2 factor=vec2(scale,1.);
  return textureGrad(atlas,uv,dx*factor,dy*factor).rgb;
}`
}

// The walls, the reveals, the gallery deck, and even the pipes of the
// organ stop the light. The glass itself only writes colour. From outside
// we see its back face; omit the lamp bulbs in the same mesh.
const glass = (atlas) => `
${glassSample(atlas)}
uniform sampler2D tA;
varying vec2 v;
varying float pane;
void main(){
  if(pane > 2.5) discard;
  vec3 c=glassSample(tA,v,pane);
  gl_FragColor=vec4(c*c,gl_FragCoord.z);
}`

export const sunlight = `
uniform mat4 toWindow;
uniform float texelWidth;
uniform highp sampler2DShadow stopZ;
uniform sampler2D stained;
vec3 sunny(vec3 p, vec3 n, float cosine){
  if(uSunC.r<=0. || cosine<=.0) return vec3(0.);
  vec3 q=(toWindow*vec4(p+n*texelWidth,1.)).xyz;
  // Filter the colours over the apparent disc of the sun (~0.53 degrees).
  // Widen the footprint as the light travels away from the leaded glass.
  vec4 tint=textureLod(stained,q.xy,0.);
  float spread=max(0.,q.z-tint.a)*.56/texelWidth;
  vec3 light=textureLod(stained,q.xy,clamp(log2(1.+spread),0.,3.5)).rgb;
  q.z-=.0004;
  return light*texture(stopZ,q)*cosine;
}
`

// A depth-bounded single scattering integral. The alpha channel is view
// depth for the edge-aware upsample in air.js. All vectors are church-local.
const scatter = `
varying vec2 v;
uniform highp sampler2D sceneZ;
uniform highp sampler2DShadow stopZ;
uniform sampler2D stained;
uniform mat4 toWindow, invProjection, localEye;
uniform vec3 uEye, uSunD, uSunC;
uniform vec2 clipRange;
void main(){
  vec4 view=invProjection*vec4(v*2.-1.,1.,1.);
  vec3 ray=mat3(localEye)*(view.xyz / -view.z);
  float z=texture2D(sceneZ,v).r;
  float depth=clipRange.x*clipRange.y/mix(clipRange.y,clipRange.x,z);
  float len=min(depth*length(ray),48.);
  ray=normalize(ray);
  vec3 start=(toWindow*vec4(uEye,1.)).xyz;
  vec3 stepRay=mat3(toWindow)*ray*(len/40.);
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 pos=start+stepRay*jitter;
  vec3 sum=vec3(0.);
  for(int i=0;i<40;i++){
    vec3 col=textureLod(stained,pos.xy,2.1).rgb;
    sum+=col*texture(stopZ,pos);
    pos+=stepRay;
  }
  // Forward scattering is strongest looking back toward the window.
  float mu=dot(ray,uSunD), d=1.25-mu;
  float phase=.51+.33/(d*sqrt(d));
  vec3 radiance=sum*uSunC*(.0058*phase*len/40.);
  gl_FragColor=vec4(radiance/(1.+radiance*.8),min(depth,110.));
}`

// A few grains drift slowly through the lit parts of the air, picking up
// the colour of the glass. Depth testing hides them behind the room.
function dust(u) {
  const pos = new Float32Array(10000 * 3)
  let seed = 1907
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = rand() * 27 - 13.5
    pos[i + 1] = rand() * 13 + 0.4
    pos[i + 2] = rand() * 33 + 6
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const material = new THREE.ShaderMaterial({
    uniforms: { ...u, time: { value: 0 } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      uniform mat4 toWindow;
      uniform highp sampler2DShadow stopZ;
      uniform sampler2D stained;
      uniform vec3 uSunC;
      uniform float time;
      varying vec3 mote;
      void main(){
        float phase=position.x*27.+position.y*4.+position.z;
        float t=time*(.18+.04*cos(phase))+phase;
        vec3 p=position+vec3(.18*sin(t),.25*cos(t*.81),.14*sin(t*.71));
        vec3 q=(toWindow*vec4(p,1.)).xyz;
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(7./max(1.,-v.z),1.6,3.8);
        float fade=smoothstep(.35,1.3,-v.z)*(1.-smoothstep(8.,18.,-v.z));
        mote=textureLod(stained,q.xy,1.).rgb*texture(stopZ,q)*uSunC*fade*(.031+.022*sin(4.*t));
      }`,
    fragmentShader: `
      varying vec3 mote;
      void main(){
        vec2 d=gl_PointCoord*2.-1.;
        gl_FragColor=vec4(mote,max(0.,1.-dot(d,d)));
      }`
  })
  const m = new THREE.Points(geo, material)
  m.name = 'church dust'
  m.userData.treatAsOpaque = true
  return m
}

export class ChurchLight {
  constructor(group, uniforms, low, atlas) {
    const size = low ? 512 : 1024
    const depth = new THREE.DepthTexture(size, size)
    depth.compareFunction = THREE.LessEqualCompare
    depth.minFilter = depth.magFilter = THREE.LinearFilter
    const rt = (this.map = new THREE.WebGLRenderTarget(size, size, {
      depthTexture: depth,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter
    }))
    this.camera = new THREE.OrthographicCamera(-25, 25, 25, -25, 1, 61)
    this.centre = new THREE.Vector3(0, 8, 22)
    this.last = new THREE.Vector3()
    this.local = group.matrixWorld.clone().invert()
    this.bias = new THREE.Matrix4().makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5)
    this.u = Object.assign(uniforms, {
      toWindow: { value: new THREE.Matrix4() },
      stained: { value: rt.texture },
      stopZ: { value: depth },
      texelWidth: { value: 50 / size }
    })
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0)
    const solid = new THREE.ShaderMaterial({
      vertexShader,
      side: THREE.DoubleSide,
      fragmentShader: 'void main(){gl_FragColor=vec4(0.);}'
    })
    const panes = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: glass(atlas),
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { tA: uniforms.tA }
    })
    for (const child of group.children) {
      const pane = child.name === 'church glow'
      const m = new THREE.Mesh(child.geometry, pane ? panes : solid)
      m.renderOrder = pane ? 1 : 0
      this.scene.add(m)
    }
    if (!low) {
      this.dust = dust(this.u)
      group.add(this.dust)
    }
    this.quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: {
          ...this.u,
          localEye: { value: new THREE.Matrix4() },
          invProjection: { value: null },
          clipRange: { value: new THREE.Vector2() },
          sceneZ: { value: null }
        },
        vertexShader: 'varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: scatter,
        depthWrite: false,
        depthTest: false,
        toneMapped: false
      })
    )
  }
  prepare(renderer, camera, air, time) {
    const u = this.u,
      dir = u.uSunD.value
    if (this.dust) {
      this.dust.visible = u.uSunC.value.x > 0
      this.dust.material.uniforms.time.value = time
    }
    if (u.uSunC.value.x <= 0) return
    // Static architecture: refresh only after a sub-texel shift of sunlight.
    if (this.last.distanceToSquared(dir) > 0.00000016) {
      const C = this.camera,
        old = renderer.getRenderTarget()
      C.position.copy(this.centre).addScaledVector(dir, 31)
      C.lookAt(this.centre)
      C.updateMatrixWorld()
      u.toWindow.value.multiplyMatrices(this.bias, C.projectionMatrix).multiply(C.matrixWorldInverse)
      try {
        renderer.setRenderTarget(this.map)
        renderer.render(this.scene, C)
        this.last.copy(dir)
      } finally {
        renderer.setRenderTarget(old)
      }
    }
    if (air) {
      const v = this.quad.material.uniforms
      v.localEye.value.multiplyMatrices(this.local, camera.matrixWorld)
      v.invProjection.value = camera.projectionMatrixInverse
      v.clipRange.value.set(camera.near, camera.far)
      air.indoor = this.quad
    }
  }
}
