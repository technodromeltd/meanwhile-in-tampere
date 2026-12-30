import * as THREE from 'three'
import { U, ORT } from './shared.js'
import { Tex, pack } from './texgpu.js'
import { Lane } from './gpuq.js'
const lane = new Lane(0)
// Streams square aerial-photo tiles around the camera into a texture array.
// A tiny lookup texture says which array layer holds which map tile, so any shader can sample by world position.
export class TileStream {
  constructor(renderer, { x0, z0, size, nx, nz, px, layers, url, has, conc = 3 }) {
    Object.assign(this, { r: renderer, x0, z0, size, nx, nz, px, layers, url, has: has || (() => true), conc })
    this.t2 = new Tex(renderer, px, px, layers, { srgb: true, an: 8 })
    this.tex = this.t2.tex
    this.lut = new THREE.DataTexture(new Uint8Array(nx * nz * 4), nx, nz, THREE.RGBAFormat)
    this.lut.needsUpdate = true
    this.slot = new Array(layers).fill(null)
    this.tiles = new Map()
    this.q = []
    this.busy = 0
    this.fail = new Map() // tile: when to ask for it again
    this.t = 0
  }
  key(i, j) {
    return j * this.nx + i
  }
  update(p, dt, maxDist) {
    this.t += dt
    const { x0, z0, size, nx, nz } = this,
      ci = Math.floor((p.x - x0) / size),
      cj = Math.floor((p.z - z0) / size),
      R = Math.ceil(maxDist / size),
      want = []
    for (let j = Math.max(0, cj - R); j <= Math.min(nz - 1, cj + R); j++)
      for (let i = Math.max(0, ci - R); i <= Math.min(nx - 1, ci + R); i++) {
        const k = this.key(i, j)
        if (this.fail.get(k) > this.t || !this.has(i, j)) continue
        const dx = Math.max(x0 + i * size - p.x, p.x - x0 - (i + 1) * size, 0),
          dz = Math.max(z0 + j * size - p.z, p.z - z0 - (j + 1) * size, 0),
          d = Math.hypot(dx, dz)
        if (d <= maxDist) want.push({ k, i, j, d })
      }
    want.sort((a, b) => a.d - b.d)
    want.length = Math.min(want.length, this.layers)
    const ws = new Set(want.map((w) => w.k))
    for (const w of want) {
      if (this.busy >= this.conc) break
      if (this.tiles.has(w.k)) continue
      this.load(w)
    }
    const up = this.q.shift()
    if (up) {
      let s = !ws.has(up.k) && ws.size >= this.layers ? -1 : this.slot.indexOf(null)
      if (s < 0 && ws.has(up.k)) {
        let far = -1
        this.slot.forEach((k, n) => {
          if (ws.has(k) || this.tiles.get(k)?.s < 0) return
          const i = k % nx,
            j = (k / nx) | 0,
            d = Math.hypot(x0 + (i + 0.5) * size - p.x, z0 + (j + 0.5) * size - p.z)
          if (d > far) {
            far = d
            s = n
          }
        })
      }
      if (s < 0) this.tiles.delete(up.k)
      else {
        const old = this.slot[s]
        if (old !== null) {
          this.tiles.delete(old)
          this.lut.image.data[old * 4] = 0
          this.lut.image.data[old * 4 + 1] = 0
          this.lut.needsUpdate = true
        }
        this.slot[s] = up.k
        this.t2.put(s, up.lv, lane).then(() => {
          this.tiles.set(up.k, { s, a: 0 })
          this.lut.image.data[up.k * 4] = s + 1
          this.lut.needsUpdate = true
        })
      }
    }
    for (const [k, o] of this.tiles)
      if (o.s >= 0 && o.a < 1) {
        o.a = Math.min(1, o.a + dt * 1.8)
        this.lut.image.data[k * 4 + 1] = o.a * 255
        this.lut.needsUpdate = true
      }
  }
  async load({ k, i, j, d }) {
    this.busy++
    this.tiles.set(k, { s: -1, a: 0 })
    try {
      const r = await pack({
        src: [this.url(i, j)],
        w: this.px,
        h: this.px,
        fmt: this.t2.fmt,
        p: d < 40 ? 0 : 1 + d / 200
      })
      this.q.push({ k, lv: r.lv })
    } catch {
      this.tiles.delete(k)
      this.fail.set(k, this.t + 20)
    }
    this.busy--
  }
  get ready() {
    let n = 0
    for (const o of this.tiles.values()) if (o.s >= 0) n++
    return n
  }
}
export const orthoGLSL = `
uniform highp sampler2DArray tOa,tOb; uniform sampler2D tOaI,tObI,tOv; uniform vec4 uOa,uOb; uniform vec3 uOk,uOg;
// aerial colour as albedo at a world position; a = how much of it is there (0 = no picture here)
vec4 ortho(vec2 p,vec2 dx,vec2 dy){
 vec2 w=(p-uW.xy)/uW.zw; vec4 c=vec4(0.),la=vec4(0.),lb=vec4(0.); // first which pictures are there: one that covers the others wholly is the only one looked up
 vec2 q=(p-uOa.xy)/uOa.z,q2=(p-uOb.xy)/uOb.z; ivec2 t=ivec2(floor(q)),t2=ivec2(floor(q2)),n=textureSize(tOaI,0); if(uOk.x>.5&&t.x>=0&&t.y>=0&&t.x<n.x&&t.y<n.y) la=texelFetch(tOaI,t,0);
 n=textureSize(tObI,0); if(uOk.y>.5&&t2.x>=0&&t2.y>=0&&t2.x<n.x&&t2.y<n.y) lb=texelFetch(tObI,t2,0); if(la.r<=0.) la.g=0.; if(lb.r<=0.) lb.g=0.;
 if(max(la.g,lb.g)<.999&&uOg.z*uOk.x>.5) c=vec4(textureGrad(tOv,w,dx/uW.zw,dy/uW.zw).rgb,1.);
 if(la.g>0.&&lb.g<.999) c=mix(c,vec4(textureGrad(tOa,vec3(q-vec2(t),floor(la.r*255.+.5)-1.),dx/uOa.z,dy/uOa.z).rgb,1.),la.g);
 if(lb.g>0.) c=mix(c,vec4(textureGrad(tOb,vec3(q2-vec2(t2),floor(lb.r*255.+.5)-1.),dx/uOb.z,dy/uOb.z).rgb,1.),lb.g);
 if(uOg.x<.99) c.rgb=pow(c.rgb,vec3(uOg.y))*uOg.x; return c; }
vec4 ortho(vec2 p){ return ortho(p,dFdx(p),dFdy(p)); }
// mean colour of the picture over about r metres round a place; c where there is none
vec3 orthoL(vec2 p,vec3 c,float r){ vec2 q=(p-uOa.xy)/uOa.z; ivec2 t=ivec2(floor(q)),n=textureSize(tOaI,0); if(uOk.x>.5&&t.x>=0&&t.y>=0&&t.x<n.x&&t.y<n.y){ vec4 l=texelFetch(tOaI,t,0); if(l.r>0.) c=textureGrad(tOa,vec3(q-vec2(t),floor(l.r*255.+.5)-1.),vec2(r,0.)/uOa.z,vec2(0.,r)/uOa.z).rgb; } if(uOg.x<.99) c=pow(c,vec3(uOg.y))*uOg.x; return c; }
// stones in running bond: q metres, z size of a stone, jw half a joint, px size of a pixel; joint, number of the stone, metres to its edge
vec3 slabs(vec2 q,vec2 z,float jw,float px,out vec2 f){ vec2 u=q/z; u.x+=.5*mod(floor(u.y),2.); f=fract(u); vec2 e=min(f,1.-f)*z; float d=min(e.x,e.y); return vec3((1.-smoothstep(jw,jw+px,d))*min(1.,jw*2.4/px),fract(sin(dot(floor(u),vec2(12.99,78.23)))*43758.5),d); }
vec3 slabs(vec2 q,vec2 z,float jw,float px){ vec2 f; return slabs(q,z,jw,px,f); }`
Object.assign(U, {
  tOa: { value: null },
  tOb: { value: null },
  tOaI: { value: null },
  tObI: { value: null },
  tOv: { value: null },
  uOa: { value: new THREE.Vector4(0, 0, 256, 0) },
  uOb: { value: new THREE.Vector4(0, 0, 64, 0) },
  uOk: { value: new THREE.Vector3() },
  uOg: { value: new THREE.Vector3(1, 1, 1) }
})

ORT.v = orthoGLSL
