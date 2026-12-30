import * as THREE from 'three'
// Nothing may stop the picture when it is needed for the first time. Two things did, when a new street came into sight or one turned round:
// 1. A shader that is asked for in the middle of a picture holds up everything until it is translated (10 ms, inside the cathedral 550 ms). Here the first
//    drawing of a material with a new kind of numbers is left out, its shader is translated beside the pictures, and it is drawn as soon as that is done.
// 2. The numbers of a mesh go to the graphics card when it first comes into view, all those behind one's back at once in the picture of the turn. Here a few of them
//    are let through each picture although they are out of sight.
const KIND = Symbol('kinds'),
  UP = Symbol('on the card'),
  kind = (o, g) => {
    const a = g.attributes
    return (
      (o.isInstancedMesh ? 1 : 0) |
      (o.instanceColor ? 2 : 0) |
      (a.color?.itemSize === 4 ? 4 : 0) |
      (a.tangent ? 8 : 0) |
      (a.uv1 ? 16 : 0) |
      (o.isSkinnedMesh ? 32 : 0)
    )
  }
const size = (g, o) => {
  let b = g.index ? g.index.array.byteLength : 0
  const s = new Set()
  for (const k in g.attributes) {
    const q = g.attributes[k],
      d = q.isInterleavedBufferAttribute ? q.data : q
    if (d.array && !s.has(d)) {
      s.add(d)
      b += d.array.byteLength
    }
  }
  if (o.instanceMatrix?.array) b += o.instanceMatrix.array.byteLength
  return b
}
export class FirstUse {
  constructor(r) {
    Object.assign(this, { r, scene: null, on: false, todo: [], wait: [], look: [], let: [], n: 0, late: 0, sent: 0 })
    const f = r.renderBufferDirect,
      me = this
    r.first = this
    r.renderBufferDirect = (cam, sc, g, m, o, k) => {
      if (me.scene && (sc === null || sc === me.scene)) {
        const q = kind(o, g),
          t = (m[KIND] ||= new Uint8Array(64))
        if (t[q] !== 2 && !me.ask(t, q, o, m, sc)) return
        if (sc) g[UP] = 1
      }
      f.call(r, cam, sc, g, m, o, k)
    }
  }
  // comp: the pictures are made here; before `on` everything may wait (the start page covers it)
  start(scene, camera, comp) {
    this.scene = scene
    this.camera = camera
    const f = comp.render,
      me = this
    comp.render = function (dt) {
      me.step()
      try {
        f.call(this, dt)
      } finally {
        for (const o of me.let) o.frustumCulled = true
        me.let.length = 0
      }
    }
  }
  ask(t, q, o, m, sc) {
    if (!this.on) {
      t[q] = 2
      return true
    }
    if (!t[q]) {
      t[q] = 1
      this.todo.push({
        t,
        q,
        m,
        o: Object.assign(Object.create(o), { material: m, instanceColor: o.instanceColor }),
        shade: sc === null
      })
    }
    return false
  }
  // Would this mesh be drawn now, or left out until its shader is there? Asking starts the translation: whoever changes one model
  // for another (wreck.js) shows the old one until the new one is ready.
  ready(o) {
    const m = o.material,
      q = kind(o, o.geometry),
      t = (m[KIND] ||= new Uint8Array(64))
    return !this.scene || t[q] === 2 || this.ask(t, q, o, m, this.scene)
  }
  step() {
    const { r, scene } = this,
      n = performance.now()
    if (this.wait.length)
      this.wait = this.wait.filter((w) => {
        let ok = n - w.at > 4000
        try {
          ok ||= w.p.isReady()
        } catch {
          ok = true
        }
        if (ok) w.t[w.q] = 2
        return !ok
      })
    // two at a time: putting the text of a shader together takes a moment as well
    if (this.todo.length) {
      const L = this.todo.splice(0, 2),
        old = r.getRenderTarget(),
        fog = scene.fog
      this.rt ||= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
      try {
        r.setRenderTarget(this.rt)
        for (const w of L) {
          scene.fog = w.shade ? null : fog
          try {
            r.compile({ traverse: (f) => f(w.o), traverseVisible() {} }, this.camera, scene)
            w.p = r.properties.get(w.m).currentProgram
            w.at = n
            this.late++
            if (w.p) this.wait.push(w)
            else w.t[w.q] = 2
          } catch (e) {
            w.t[w.q] = 2
          }
        }
      } finally {
        scene.fog = fog
        r.setRenderTarget(old)
      }
    }
    if (this.n++ % 24 === 0) this.gather()
    let b = 0
    const max = this.on ? 0.9e6 : 24e6
    while (this.look.length && b < max && this.let.length < (this.on ? 6 : 400)) {
      const o = this.look.pop()
      if (o.geometry[UP] || !o.visible || !o.frustumCulled) continue
      const s = size(o.geometry, o)
      if (b && b + s > max) {
        this.look.push(o)
        break
      }
      b += s
      o.frustumCulled = false
      this.let.push(o)
    }
    this.sent += b
  }
  // what is switched on within 500 m and was never drawn, the nearest last
  gather() {
    const P = this.camera.position,
      L = []
    this.scene.traverseVisible((o) => {
      if (!o.isMesh || !o.frustumCulled || o.geometry[UP] || !o.geometry.attributes.position) return
      const s = o.boundingSphere || o.geometry.boundingSphere
      if (!s) return
      C.copy(s.center).applyMatrix4(o.matrixWorld)
      const d = C.distanceTo(P) - s.radius
      if (d < 500) L.push([d, o])
    })
    this.look = L.sort((a, b) => b[0] - a[0]).map((q) => q[1])
  }
}
const C = new THREE.Vector3()
