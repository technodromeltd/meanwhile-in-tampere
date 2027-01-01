import {
  BackSide,
  HalfFloatType,
  Matrix4,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderTarget,
  DoubleSide
} from 'three'
import { Pool } from '../../crowdgpu.js'
import { CABL } from '../../people3d.js'
import { REAR, rearLook } from '../../rearview.js'
import { U } from '../../shared.js'

// The mirror over the windscreen: a small picture of the saloon, drawn by a camera of its own that sees only the inside of the bus
// (the same one as from the driver's seat, seatview.js), the passengers and, through the rear window, the houses of rearview.js.
// It is read back into a canvas of the page, so that it can lie over the picture, grow and have round corners. Every second picture is enough.
const W = 840,
  H = 252
export class Mirror {
  constructor(ctx, riders) {
    Object.assign(this, { ctx, riders, r: ctx.renderer, on: false, n: 0, busy: false, pools: new Map() })
    this.scene = new Scene()
    this.scene.matrixWorldAutoUpdate = true
    this.cam = new PerspectiveCamera(30, W / H, 0.05, 200)
    this.cam.rotation.order = 'YXZ'
    this.warm = 0
    // light of the saloon: the one of the driver's place, reckoned for these uniforms
    this.seat = ctx.dv.seat
    const q = this.seat.make('bus'),
      u = this.seat.u,
      own = Object.fromEntries(
        Object.entries(u).map(([k, v]) => [
          k,
          v.value?.isVector3 || v.value?.isVector4 || v.value?.isMatrix4
            ? { value: v.value.clone() }
            : typeof v.value === 'number'
              ? { value: v.value }
              : v
        ])
      )
    own.uInv.value.identity()
    own.uB0.value.set(q.box[0], q.box[1], q.box[2])
    own.uB1.value.set(q.box[3], q.box[4], q.box[5])
    own.uWin.value.set(...q.win)
    this.u = own
    this.eye = Object.assign(Object.create(this.seat), {
      u: own,
      inv: new Matrix4(),
      m: new Matrix4(),
      kind: 'bus',
      sun: 1,
      st: 0,
      e: new Vector3()
    })
    this.room = new Mesh(
      q.g,
      new ShaderMaterial({
        uniforms: own,
        vertexShader: this.seat.mat.vertexShader,
        fragmentShader: this.seat.mat.fragmentShader,
        side: DoubleSide
      })
    )
    this.room.frustumCulled = false
    this.sky = new Mesh(
      new SphereGeometry(60, 24, 12),
      new ShaderMaterial({
        uniforms: { tRe: u.tRe, uRe: u.uRe, uHz: own.uHz },
        vertexShader:
          'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 vP; uniform vec3 uHz; ${REAR} void main(){ gl_FragColor=vec4(rearV(normalize(vec3(vP.x,vP.y,max(vP.z,1.))),uHz*1.15,0.),1.); }`,
        side: BackSide,
        depthWrite: false
      })
    )
    this.sky.renderOrder = -5
    this.scene.add(this.sky, this.room)
    this.rt = new WebGLRenderTarget(W, H, { type: HalfFloatType, samples: 4 })
    this.to = new WebGLRenderTarget(W, H, { depthBuffer: false })
    // left and right change places as in any mirror, and the light is brought into the range of the screen
    this.paint = new ShaderMaterial({
      uniforms: { t: { value: this.rt.texture }, e: { value: 1 }, w: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform float e,w;
 void main(){ vec3 c=texture2D(t,vec2(1.-v.x,1.-v.y)).rgb*e*(.92+.2*w); c*=mix(vec3(.97,1.,1.02),vec3(1.1,1.,.84),w);
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=clamp(c,0.,1.); vec2 q=v-.5; c*=1.-.5*dot(q*vec2(1.,.9),q*vec2(1.,.9)); c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); gl_FragColor=vec4(c,1.); }`,
      depthTest: false,
      depthWrite: false
    })
    this.quad = new Scene()
    const sheet = new Mesh(new PlaneGeometry(2, 2), this.paint)
    sheet.frustumCulled = false
    this.quad.add(sheet)
    this.flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.px = new Uint8Array(W * H * 4)
    this.way = 0
  }
  /** the picture on the page */
  show(el) {
    const c = (this.cv = document.createElement('canvas'))
    c.width = W
    c.height = H
    this.g = c.getContext('2d')
    this.img = this.g.createImageData(W, H)
    el.prepend(c)
    this.on = true
    this.n = 0
  }
  // one small pool for every figure on board: the big ones of people3d.js hold the whole town
  pool(key, src) {
    let p = this.pools.get(key)
    if (!p) {
      p = new Pool(this.scene, src.geo, src.m.material, 4, src.extra)
      p.from = src
      this.pools.set(key, p)
      if (src.rg) {
        // clothes: only the pieces that somebody wears
        const W_ = this.riders.folk().wear
        W_.range(p)
        p.cloth = true
      }
    }
    return p
  }
  add(c, m) {
    const F = this.riders.folk(),
      e = [...c.e_],
      l = this.big ? 0 : 1
    e[1] = Float32Array.from(c.e_[1])
    e[1][3] = 0.9
    const src = c.av.P[l]
    this.pool(c.av.name + l, src).vis.push({ m, e })
    const X = F.wear?.on && F.wear
    if (!X || !c.X) return
    const g = c.av.g
    for (const [set, x, yes] of [
      ['coat', c.X[0], c.coat],
      ['item', c.X[1], c.items]
    ]) {
      const s = yes && X.P[set]?.[g + '1']
      if (s?.rg) this.pool(set + g, s).vis.push({ m, e: [x.e[0], e[1], ...x.e.slice(2)] })
    }
  }
  /** bus: matrix of the bus. people: list of [passenger, his matrix in the bus] */
  render(dt, bus, car, v) {
    this.way += Math.max(0, v) * dt
    if (!this.on || this.busy || (this.n++ & 1 && !this.big)) return
    const r = this.r,
      R = this.riders,
      S = this.ctx.S
    rearLook(this.ctx.W, car.x, car.y, car.z, car.a, this.way, U.uNight.value, 1.9, S.snow ? 1 : 0)
    // it hangs over the driver's shoulder and shakes a little with the bus
    this.cam.position.set(0.1, 2.26, -4.3)
    this.cam.rotation.set(-0.25 + (this.shake || 0) * 0.02 * Math.sin(S.time * 61), Math.PI, 0)
    this.cam.fov = 29
    this.cam.updateProjectionMatrix()
    this.u.uEyeL.value.copy(this.cam.position)
    this.eye.m.copy(bus)
    this.eye.inv.copy(bus).invert()
    this.eye.light()
    for (const c of R.l) if (c.av && (c.on || c.rag)) this.add(c, c.L)
    for (const p of this.pools.values()) {
      if (p.cloth) {
        let k = 0
        for (const o of p.vis) k |= o.e[4][0]
        p.ka = k
        p.kb = 0
      }
      p.flush()
    }
    this.paint.uniforms.e.value = r.toneMappingExposure
    this.paint.uniforms.w.value = this.warm
    const old = r.getRenderTarget(),
      side = CABL.uInX.value.clone()
    CABL.uInX.value.set(1, 0, 0)
    r.setRenderTarget(this.rt)
    r.render(this.scene, this.cam)
    r.setRenderTarget(this.to)
    r.render(this.quad, this.flat)
    r.setRenderTarget(old)
    CABL.uInX.value.copy(side)
    this.busy = true
    r.readRenderTargetPixelsAsync(this.to, 0, 0, W, H, this.px)
      .then(() => {
        if (!this.on) return
        this.img.data.set(this.px)
        this.g.putImageData(this.img, 0, 0)
        this.drawn = true
      })
      .catch(() => {})
      .finally(() => (this.busy = false))
  }
  /** the light on people inside: for the mirror and for the view from the seat. Returns its colour for what they carry */
  light(a_) {
    CABL.uInX.value.set(Math.cos(a_), 0, -Math.sin(a_))
    const a = this.u.uAmb.value,
      l = this.u.uLamp.value,
      // the lamp over the front door: whoever stands there has a face, in the dark as well
      lamp = 0.3 / this.r.toneMappingExposure,
      k = (i) => Math.max(a.getComponent(i) * 0.8 + l.getComponent(i) * 1.1, lamp * (1 - i * 0.1))
    CABL.uInA.value.set(k(0), k(1), k(2))
    CABL.uInN.value.copy(a).multiplyScalar(0.62)
    CABL.uInP.value.copy(a).multiplyScalar(0.62)
    return [k(0) * 1.35, k(1) * 1.35, k(2) * 1.35]
  }
  /** shaders are made while the screen is dark */
  async ready() {
    for (const c of this.riders.l) if (c.on && c.av) this.add(c, c.L)
    for (const p of this.pools.values()) p.flush()
    this.scene.updateMatrixWorld()
    const old = this.r.getRenderTarget()
    this.r.setRenderTarget(this.rt)
    const p = this.r.compileAsync(this.scene, this.cam)
    this.r.setRenderTarget(old)
    await Promise.race([p, new Promise((r) => setTimeout(r, 4000))])
  }
  hide() {
    this.on = false
    this.warm = 0
    this.big = false
    // their corners belong to people3d.js: only what is ours is given back
    for (const p of this.pools.values()) {
      p.m.removeFromParent()
      for (const k in p.geo.attributes) if (p.geo.attributes[k] === p.from.geo.attributes[k]) delete p.geo.attributes[k]
      p.geo.index = null
      p.geo.dispose()
    }
    this.pools.clear()
  }
}
