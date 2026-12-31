import {
  Color,
  HalfFloatType,
  MathUtils,
  NearestFilter,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Single scattering in the first 110 metres. Work in metres relative to
// the eye, stopping each ray at the first piece of opaque scenery. The
// existing sky shader supplies the distant haze and ambient extinction.
const trace = `
varying vec2 v;
uniform highp sampler2D sceneZ;
uniform highp sampler2DShadow sunZ;
uniform mat4 invProjection, eyeWorld, toSun;
uniform vec2 clipRange;
uniform vec3 sunlight, sunDir, lamp, lampPos, lampDir, lampRight;
uniform vec4 mist;
uniform float density, beam, cone, innerCone, lampOffset;

// Henyey-Greenstein phase function, normalised over the sphere.
float phase(float mu, float g) {
  float d = max(.001, 1. + g*g - 2.*g*mu);
  return .07957747 * (1.-g*g) / (d*sqrt(d));
}
void main() {
  vec4 view = invProjection * vec4(v*2.-1., 1., 1.);
  vec3 ray = mat3(eyeWorld) * (view.xyz / -view.z);
  float z = texture2D(sceneZ, v).r;
  float depth = clipRange.x*clipRange.y / mix(clipRange.y, clipRange.x, z);
  float range = min(depth * length(ray), 110.);
  ray = normalize(ray);
  vec3 eye = eyeWorld[3].xyz;
  vec3 start = (toSun * vec4(eye, 1.)).xyz;
  vec3 delta = mat3(toSun) * ray;
  float jitter = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
  float sunSum = 0., lampSum = 0.;
  if (density > 0.) {
    // Keep the jitter fixed from frame to frame. Samples crowd the eye,
    // where a gap between branches can be just a few centimetres wide.
    for (int i = 0; i < 24; ++i) {
      float u = (float(i)+jitter)/24.;
      float t = range*u*(.48+.52*u);
      float dt = range*(.48+1.04*u)/24.;
      vec3 p = start + delta*t;
      float edge = max(abs(p.x-.5), abs(p.y-.5));
      float lit = texture(sunZ, p) * (1.-smoothstep(.445,.498,edge));
      float fog = density;
      if (mist.z > 0.) fog += .022*mist.z*exp(-clamp((mist.x+ray.y*t)*mist.y,-.5,12.));
      sunSum += lit * dt * fog * exp(-.014*t);
    }
    sunSum *= phase(dot(ray,sunDir), .72);
  }
  if (beam > 0.) {
    // Clip the ray to a slab in front of the bumper. Concentrate samples
    // at the lamps where attenuation changes fastest, even from the side.
    vec3 rel = eye - lampPos;
    float along = dot(ray,lampDir), z0 = dot(rel,lampDir);
    vec2 ends = (vec2(.15,32.)-z0) / (abs(along) < .00001 ? .00001 : along);
    float lo = max(0.,min(ends.x,ends.y)), hi = min(range,max(ends.x,ends.y));
    if (hi>lo) {
      vec3 up = cross(lampRight,lampDir);
      for (int i=0; i<16; ++i) {
        float u = (float(i)+jitter)/16.;
        float t = mix(lo,hi,along>0. ? u*u : 1.-u*u);
        vec3 p = rel + ray*t;
        float forward = dot(p,lampDir), y = dot(p,up);
        // Two low beams with a soft upper cutoff. Follow pitch and bank.
        float cutoff = 1.-smoothstep(.03*forward,.125*forward,y);
        vec2 x = dot(p,lampRight) + vec2(-lampOffset,lampOffset);
        vec2 r2 = x*x + (y*y + forward*forward);
        vec2 lobes = smoothstep(vec2(cone),vec2(innerCone),forward*inversesqrt(r2));
        vec2 light = lobes * (1.-smoothstep(vec2(324.),vec2(1024.),r2)) / (1.5+pow(r2,vec2(.7)));
        lampSum += .5*(light.x+light.y)*cutoff*u;
      }
      lampSum *= phase(-along,.26) * beam * (hi-lo) * (2./16.);
    }
  }
  gl_FragColor = vec4(sunlight * sunSum + lamp * lampSum, min(depth,110.));
}`

// Upsample in the existing HDR composite, before bloom or exposure. Reject
// taps across a depth edge so bright mist doesn't bleed onto a dark face.
export const gather = `
uniform sampler2D airLight;
uniform vec2 airSize;
vec3 inScatter(vec2 uv, float depth) {
  vec2 p = uv*airSize-.5, f = fract(p);
  ivec2 base = ivec2(floor(p)), top = ivec2(airSize)-1;
  float z = min(depth,110.), sum = 0.;
  vec3 rgb = vec3(0.);
  for (int i=0; i<4; ++i) {
    ivec2 o = ivec2(i&1,i>>1);
    vec4 a = texelFetch(airLight,clamp(base+o,ivec2(0),top),0);
    vec2 b = mix(1.-f,f,vec2(o));
    float dz = (a.a-z)/(.35+.08*z);
    float w = b.x*b.y/(1.+dz*dz);
    rgb += w*a.rgb;
    sum += w;
  }
  return rgb / max(sum,.075);
}
`

export class AirLight {
  constructor(ao, sky, head) {
    this.sky = sky
    this.head = head
    this.camera = ao.camera
    this.forward = new Vector3()
    this.target = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      depthBuffer: false,
      minFilter: NearestFilter,
      magFilter: NearestFilter
    })
    this.size = new Vector2()
    this.uniforms = {
      sceneZ: { value: null },
      sunZ: { value: null },
      toSun: { value: sky.sun.shadow.matrix },
      invProjection: { value: ao.camera.projectionMatrixInverse },
      eyeWorld: { value: ao.camera.matrixWorld },
      clipRange: { value: new Vector2() },
      sunDir: { value: sky.dir },
      sunlight: { value: new Color() },
      mist: { value: new Vector4() },
      density: { value: 0 },
      beam: { value: 0 },
      lamp: { value: new Color() },
      lampPos: { value: new Vector3() },
      lampDir: { value: new Vector3() },
      lampRight: { value: new Vector3() },
      lampOffset: { value: 0 },
      cone: { value: 0 },
      innerCone: { value: 0 }
    }
    this.material = new ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: trace
    })
    this.quad = new FullScreenQuad(this.material)
    const m = ao.standardCompositerMaterial
    m.uniforms.airSize = { value: this.size }
    m.uniforms.airLight = { value: this.target.texture }
    m.fragmentShader =
      gather +
      m.fragmentShader.replace(
        'if (gammaCorrection)',
        `
      if (airSize.x > 0.) gl_FragColor.rgb += inScatter(vUv, near*far/mix(far,near,depth));
      if (gammaCorrection)`
      )
  }

  // Outdoor frames request a draw here. The market hall and arena use the
  // same compositor, and must never sample the previous street view.
  prepare(height, lite, wet, snow, carWidth) {
    const { sky, head, uniforms: u } = this,
      { smoothstep } = MathUtils
    const lowSun = 1 - smoothstep(sky.alt, 6, 32)
    // At midday the clear-air contribution is visible only looking into
    // the light. Fade out before skipping the pass when turning away.
    const facing = this.forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).dot(sky.dir)
    const air = (1 - smoothstep(height, 40, 100)) * smoothstep(sky.alt, 0, 3) * smoothstep(sky.sun.intensity, 0.3, 1)
    const clear = 0.000038 * smoothstep(facing, -0.15, 0.55)
    u.density.value = air * (clear + lowSun * 0.0001 + (sky.mist || 0) * 0.00032 + snow * 0.00009)
    if (u.density.value < 0.000002) u.density.value = 0
    const mist = sky.ph?.mat.uniforms.uFM.value
    if (mist) u.mist.value.copy(mist).z *= air
    u.beam.value = head.intensity > 1 ? 0.00024 + wet * (0.0028 + 0.0018 * snow) : 0
    u.lampOffset.value = carWidth * 0.365
    this.pending = lite < 2 && (u.density.value > 0 || u.beam.value > 0)
    this.divisor = lite ? 5 : 3
  }

  draw(r, scene) {
    this.size.set(0, 0)
    // An interior can supply its own scattering integral for this frame.
    // Reuse the HDR target and depth-aware upsample, including in photo mode.
    const indoor = this.indoor
    this.indoor = null
    if (!this.pending && !indoor) return
    this.pending = false
    const { sky, head, camera, uniforms: u, target } = this,
      shadow = sky.sun.shadow
    if (!indoor && !shadow.map?.depthTexture) return
    const d = Math.max(indoor ? 2 : this.divisor, scene.width / 720, scene.height / 480)
    this.size.set(Math.ceil(scene.width / d), Math.ceil(scene.height / d))
    target.setSize(this.size.x, this.size.y)
    if (indoor) {
      indoor.material.uniforms.sceneZ.value = scene.depthTexture
      return this.renderToTarget(r, indoor)
    }
    u.sceneZ.value = scene.depthTexture
    u.sunZ.value = shadow.map.depthTexture
    u.clipRange.value.set(camera.near, camera.far)
    u.sunlight.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity)
    if (u.beam.value > 0) {
      u.lamp.value.copy(head.color).multiplyScalar(head.intensity)
      u.lampPos.value.setFromMatrixPosition(head.matrixWorld)
      u.lampDir.value.setFromMatrixPosition(head.target.matrixWorld).sub(u.lampPos.value).normalize()
      u.lampRight.value.setFromMatrixColumn(head.matrixWorld, 0).normalize()
      u.cone.value = Math.cos(head.angle)
      u.innerCone.value = Math.cos(head.angle * (1 - head.penumbra))
    }
    this.renderToTarget(r, this.quad)
  }
  renderToTarget(r, quad) {
    const old = r.getRenderTarget()
    try {
      r.setRenderTarget(this.target)
      quad.render(r)
    } finally {
      r.setRenderTarget(old)
    }
  }
}
