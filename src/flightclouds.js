import {
  Data3DTexture,
  RedFormat,
  LinearFilter,
  RepeatWrapping,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// A small, repeating volume. Filtering the eight neighbours in hardware keeps
// each noise octave to a single lookup, even on mobile.
function volume() {
  const size = 48,
    data = new Uint8Array(size ** 3)
  let seed = 87331
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const t = new Data3DTexture(data, size, size, size)
  t.format = RedFormat
  t.minFilter = t.magFilter = LinearFilter
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping
  t.needsUpdate = true
  return t
}

const vertexShader = `
varying vec2 vUv;
void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}
`
const clouds = `
precision highp sampler3D;
varying vec2 vUv;
uniform sampler3D field;
uniform vec3 sun;
uniform vec2 origin;
uniform float time,aspect,up,down,night,weather;
float noiseAt(vec3 p) { return textureLod(field,p/48.,0.).r-.5; }
float shape(vec3 p){
  vec3 q=p*vec3(1.65,1.44,1.65);
  float h=.91*noiseAt(q)+.4*noiseAt(q*2.15+7.);
  return h+.04+.09*weather-p.y;
}
float density(vec3 p){
  float d=shape(p);
  return d + .21*noiseAt(p*8.6)+.105*noiseAt(p*18.)+.055*noiseAt(p*38.);
}
void main(){
  float lift=smoothstep(.35,1.,up)*(1.-smoothstep(.0,.61,down));
  vec2 uv=(vUv-.5)*vec2(aspect,1.);
  float pitch=mix(.75,.19,lift),c=cos(pitch),s=sin(pitch);
  vec3 ray=normalize(vec3(uv.x,uv.y*c-s,-c-uv.y*s));
  vec3 eye=vec3(.11*time,mix(-.26,.81,lift),-.55*time);
  eye.xz+=origin;
  float towards=clamp(dot(ray,sun),0.,1.);
  float glow=pow(towards,8.);
  float dusk=(1.-smoothstep(.0,.36,sun.y))*(1.-night);
  vec3 warm=mix(vec3(1.,.96,.89),vec3(1.,.73,.5),dusk);
  vec3 blue=mix(vec3(.145,.412,.705),vec3(.035,.075,.16),night);
  vec3 horizon=mix(vec3(.765,.865,.965),vec3(.16,.224,.34),night);
  horizon=mix(horizon,warm,dusk*(.32+.54*glow));
  vec3 sky=mix(horizon,blue,1.-exp(-5.3*max(ray.y,0.)));
  sky=mix(sky,warm,pow(towards,18.)*.68*(1.-night));
  sky+=vec3(1.,.82,.57)*(.24*pow(towards,250.)+.56*smoothstep(.99989,.99998,towards))*(1.-night);
  sky=mix(sky,horizon,weather*.45);
  vec3 bright=mix(vec3(1.03,1.02,1.),vec3(.34,.425,.55),night)-dusk*vec3(.0,.1,.21);
  vec3 shade=mix(vec3(.355,.50,.675),vec3(.061,.098,.18),night);
  vec3 light=normalize(vec3(sun.x,max(.34,sun.y),sun.z));
  float jitter=.5+.68*noiseAt(vec3(gl_FragCoord.xy,1.5));
  float t=max(0.,(eye.y-.67)/max(.001,-ray.y));
  vec4 sum=vec4(0.);
  for(int i=0;i<STEPS;i++){
    if(t>12. || sum.a>.987) break;
    float stride=(.048+.025*t)/max(.21,-ray.y);
    vec3 p=eye+ray*(t+jitter*stride);
    if(p.y>.8 && ray.y>0.) break;
    float d=density(p);
    if(d>0.){
      float sunlit=clamp(.43+1.9*(d-shape(p+light*.18))+.57*p.y,0.,1.);
      vec3 col=mix(shade,bright,sunlit*(1.-.3*weather));
      col+=warm*glow*.135*(1.-night)*(1.-min(1.,d*3.));
      col=mix(col,horizon,1.-exp(-.105*t));
      float a=1.-exp(-41.*d*stride);
      sum+=(1.-sum.a)*vec4(col*a,a);
    }
    t+=stride;
  }
  vec3 color=mix(horizon,sky,smoothstep(-.04,.02,ray.y))*(1.-sum.a)+sum.rgb;
  float veil=noiseAt(eye*1.6+ray*2.7)+.42*noiseAt(eye*3.+ray*6.);
  float edge=smoothstep(.25,.84,up+.21*veil)*(1.-smoothstep(.21,.62,down+.134*veil));
  gl_FragColor=vec4(color,edge);
}`

export class FlightClouds {
  constructor(low) {
    this.pixels = low ? 68000 : 200000
    this.buffer = new WebGLRenderTarget(1, 1, { depthBuffer: false })
    this.uniforms = {
      field: { value: volume() },
      origin: { value: new Vector2() },
      sun: { value: new Vector3() },
      time: {},
      aspect: {},
      up: {},
      down: {},
      weather: {},
      night: {}
    }
    const options = { vertexShader, depthTest: false, depthWrite: false, toneMapped: false }
    this.cloud = new FullScreenQuad(
      new ShaderMaterial({
        ...options,
        defines: { STEPS: low ? 22 : 32 },
        uniforms: this.uniforms,
        fragmentShader: clouds
      })
    )
    this.copy = new FullScreenQuad(
      new ShaderMaterial({
        ...options,
        transparent: true,
        uniforms: { picture: { value: this.buffer.texture } },
        fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D picture;
        void main(){
          vec2 d=.48/vec2(textureSize(picture,0));
          gl_FragColor=.25*(texture2D(picture,vUv+d)+texture2D(picture,vUv-d)
                        +texture2D(picture,vUv+vec2(d.x,-d.y))+texture2D(picture,vUv+vec2(-d.x,d.y)));
        }`
      })
    )
  }
  render(renderer, time, up, down, yaw, sky, weather) {
    const canvas = renderer.domElement
    if (!canvas.width || !canvas.height) return
    const u = this.uniforms,
      aspect = canvas.width / canvas.height,
      height = Math.min(canvas.height, Math.round(Math.sqrt(this.pixels / aspect)))
    this.buffer.setSize(Math.round(height * aspect), height)
    u.aspect.value = aspect
    u.time.value = time
    u.up.value = up
    u.down.value = down
    u.weather.value = weather
    u.night.value = sky.night
    const { x, y, z } = sky.dir
    u.origin.value.set(5 * Math.sin(yaw), 5 * Math.cos(yaw))
    u.sun.value.set(x * Math.cos(yaw) - z * Math.sin(yaw), y, x * Math.sin(yaw) + z * Math.cos(yaw))
    const clear = renderer.autoClear,
      target = renderer.getRenderTarget()
    try {
      renderer.autoClear = false
      renderer.setRenderTarget(this.buffer)
      this.cloud.render(renderer)
      renderer.setRenderTarget(null)
      this.copy.render(renderer)
    } finally {
      renderer.setRenderTarget(target)
      renderer.autoClear = clear
    }
  }
}
