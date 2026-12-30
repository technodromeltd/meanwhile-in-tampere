import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { U } from './shared.js'
// The light meter of the camera. Four times a second the finished picture, before film and lens, is boiled down to 24 x 14 numbers and read back without waiting (`read`):
// (what is nearer than 3 m, the own dashboard above all, does not count) how light the things are and how light the sky is, each for itself. With a low sun and in the dusk sky.js opens the camera for the things in the shade (`ground`),
// and holds the sky back as every phone does today (`sky`, uSkE): one exposure cannot hold both, so the street came out black.
const W = 24,
  H = 14,
  lo = -11,
  span = 18,
  lum = (b) => 2 ** ((b / 255) * span + lo),
  pick = (L, q) => {
    if (!L.length) return 0
    let s = 0,
      t = 0
    for (const e of L) s += e[1]
    for (const e of L) if ((t += e[1]) >= s * q) return e[0]
    return L[L.length - 1][0]
  }
Object.assign(U, { uSkE: { value: 1 } }) // how much of its light the sky keeps in the picture
export const EYE = {
  on: false,
  t: 0,
  n: 0,
  busy: false,
  ground: 0,
  high: 0,
  dark: 0,
  sky: 0,
  share: 0,
  r: null,
  make(r) {
    this.r = r
    this.rt = new THREE.WebGLRenderTarget(W, H, {
      depthBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter
    })
    this.buf = new Uint8Array(W * H * 4)
    // z: 1 = depth picture, 0 = the distance lies in the alpha of the colour picture (reflect.js)
    this.m = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: { tC: { value: null }, tZ: { value: null }, z: { value: 0 }, sk: { value: 1 } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform sampler2D tC; uniform highp sampler2D tZ; uniform float z,sk; varying vec2 v;
void main(){ vec2 c=1./vec2(${W}.,${H}.); float g=0.,n=0.,s=0.,m=0.; for(int j=0;j<4;j++) for(int i=0;i<4;i++){ vec2 u=v+(vec2(i,j)+.5+.3*sin(vec2(i*3+j,j*5+i)*2.1)-2.)*.25*c; vec4 q=textureLod(tC,u,0.); if(z<.5&&q.a<3.) continue; bool far=z>.5?texture2D(tZ,u).r>.999995:q.a>15000.; float l=log2(max(dot(min(q.rgb,vec3(60.)),vec3(.2126,.7152,.0722)),1e-5)); if(far){ s+=l; m+=1.; } else { g+=l; n+=1.; } }
 gl_FragColor=vec4((g/max(n,1.)-(${lo}.))/${span}.,n/max(n+m,1.),(s/max(m,1.)-(${lo}.))/${span}.,(n+m)/16.); }`
    })
    this.q = new FullScreenQuad(this.m)
  },
  // color: picture in scene light, depth: its depth or null
  look(r, color, depth, dt) {
    if ((this.t -= dt) > 0 || this.busy || !color) return
    if (!this.r) this.make(r)
    this.t = 0.2
    this.busy = true
    const u = this.m.uniforms,
      o = r.getRenderTarget()
    this.sk = U.uSkE.value
    u.tC.value = color
    u.tZ.value = depth
    u.z.value = depth ? 1 : 0
    r.setRenderTarget(this.rt)
    this.q.render(r)
    r.setRenderTarget(o)
    u.tC.value = u.tZ.value = null
    const gl = r.getContext(),
      f = r.state.getBoundFramebuffer?.(gl.READ_FRAMEBUFFER) ?? null
    if (!this.pbo) {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, (this.pbo = gl.createBuffer()))
      gl.bufferData(gl.PIXEL_PACK_BUFFER, this.buf.byteLength, gl.STREAM_READ)
    } else gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo)
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, r.properties.get(this.rt).__webglFramebuffer)
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0)
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, f)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    this.old = 0
  },
  // Before a picture is begun. To take the numbers over, the page waits until the card has taken in everything it was told: at this moment that is nothing,
  // straight after a picture (where three.js would do it) it was the whole picture, up to 100 ms on a busy card, four times a second.
  read() {
    if (!this.busy || ++this.old < 2) return
    const gl = this.r.getContext()
    if (this.old < 90 && gl.getSyncParameter(this.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return
    gl.deleteSync(this.sync)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo)
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.buf)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    this.busy = false
    const b = this.buf,
      G = [],
      K = []
    let n = 0
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const o = (j * W + i) * 4,
          c = 1 - 0.55 * Math.hypot(((i + 0.5) / W) * 2 - 1, (((j + 0.5) / H) * 2 - 1) * 0.9),
          g = b[o + 1] / 255,
          v = b[o + 3] / 255
        if (v < 0.1) continue
        n += g
        if (g > 0.1) G.push([lum(b[o]), g * c * v])
        if (g < 0.9) K.push([lum(b[o + 2]) / this.sk, 1 - g])
      }
    G.sort((p, q) => p[0] - q[0])
    K.sort((p, q) => p[0] - q[0])
    let a = 0,
      w = 0
    for (const [l, c] of G) {
      a += Math.log(l) * c
      w += c
    }
    this.share = 1 - n / (W * H)
    if (w > 0.5) {
      this.ground = Math.exp(a / w)
      this.dark = pick(G, 0.3)
      this.high = pick(G, 0.93)
    }
    if (K.length > 2) this.sky = pick(K, 0.6)
    this.n++
  }
}
