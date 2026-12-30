// Only here to save time.
// The pass that darkens corners (n8ao) draws the see-through things twice more on top of its picture. The library walks the whole world six times for that and shows every
// level of a THREE.LOD (the ground) again, which was then drawn three times. Here only the see-through meshes are drawn, from a list made in one walk.
import { Color, Frustum, LinearFilter, Matrix4, Sphere } from 'three'
// The library only reads from these two pictures where something see-through lies, so a list with nothing in view needs no picture at all: it is emptied once and left alone.
export function leanAO(ao, scene, camera) {
  const A = [],
    B = [],
    L = [],
    F = new Frustum(),
    PV = new Matrix4(),
    S = new Sphere(),
    clean = new Map()
  let any = true
  ao.configuration.transparencyAware = true
  ao.detectTransparency = () => {}
  const seen = (o) => {
    if (!o.frustumCulled) return !(o.isInstancedMesh && o.count === 0)
    let s = o.boundingSphere
    if (s === undefined) {
      const g = o.geometry
      if (!g.boundingSphere) g.computeBoundingSphere()
      s = g.boundingSphere
    } else if (s === null) return true
    return F.intersectsSphere(S.copy(s).applyMatrix4(o.matrixWorld))
  }
  const walk = (o) => {
    if (!o.visible) return
    if (o.isLight) L.push(o)
    else {
      const m = o.material,
        u = o.userData
      if (m && (m.transparent || u.cannotReceiveAO) && o.layers.test(camera.layers)) {
        if (u.cannotReceiveAO || (!m.depthWrite && !u.treatAsOpaque)) {
          if (seen(o)) A.push(o)
        } else if (m.transparent && !u.treatAsOpaque && !m.userData.once && seen(o)) B.push(o)
      }
    }
    const c = o.children
    for (let i = 0; i < c.length; i++) walk(c[i])
  }
  ao.renderTransparency = function (r) {
    // The main depth and sun shadow are now complete for this frame.
    this.air?.draw(r, this.beautyRenderTarget)
    A.length = B.length = L.length = 0
    F.setFromProjectionMatrix(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const kids = scene.children,
      bg = scene.background,
      au = scene.matrixWorldAutoUpdate,
      cd = r.autoClearDepth,
      a = r.getClearAlpha(),
      col = r.getClearColor((this._cc ||= new Color())),
      u = this.depthCopyPass.material.uniforms
    walk(scene)
    scene.background = null
    scene.matrixWorldAutoUpdate = false
    r.autoClearDepth = false
    r.setClearColor(0, 0)
    u.depthTexture.value = this.beautyRenderTarget.depthTexture
    u.reverseDepthBuffer.value = false
    {
      const t = this.transparencyRenderTargetDWFalse,
        k = this.half === false ? 0 : 1,
        w = Math.max(2, this.width >> k),
        h = Math.max(2, this.height >> k)
      if (t.width !== w || t.height !== h) {
        t.texture.magFilter = LinearFilter
        t.setSize(w, h)
      }
    } // the shade of the corners itself is of half size: how much of it a see-through thing hides need not be finer
    try {
      for (const [t, l] of [
        [this.transparencyRenderTargetDWFalse, A],
        [this.transparencyRenderTargetDWTrue, B]
      ]) {
        const k = t.width * 1e5 + t.height
        if (!l.length && clean.get(t) === k) continue
        r.setRenderTarget(t)
        r.clear(true, true, true)
        clean.set(t, l.length ? 0 : k)
        if (l.length) {
          this.depthCopyPass.render(r)
          scene.children = [...L, ...l]
          r.render(scene, this.camera)
        }
      }
    } finally {
      scene.children = kids
      scene.background = bg
      scene.matrixWorldAutoUpdate = au
      r.autoClearDepth = cd
      r.setClearColor(col, a)
    }
    any = A.length + B.length > 0
    const q = this.effectCompositerQuad.material.uniforms
    if (!q.transparencyAware.lean)
      q.transparencyAware = {
        lean: true,
        get value() {
          return any
        },
        set value(v) {}
      } // nothing see-through in the view: the last step need not ask
  }
}
// Lists of numbers (lamps, floodlights, the matrix of the shadow map) go to the graphics card only when they are other than last time for the same shader. three.js
// sends them again with every change of material, some 250 times a picture, and the page then stands still until the card's own process has caught up.
export function leanUniforms(gl) {
  for (const n of ['uniform4fv', 'uniform3fv', 'uniformMatrix4fv']) {
    const f = gl[n],
      M = n === 'uniformMatrix4fv'
    gl[n] = (u, a, b) => {
      const v = M ? b : a,
        l = v.length
      if (u && l > 4) {
        const c = u.was
        if (c && c.length === l) {
          let i = 0
          while (i < l && c[i] === v[i]) i++
          if (i === l) return
          c.set(v)
        } else u.was = Float32Array.from(v)
      }
      if (M) f.call(gl, u, a, b)
      else f.call(gl, u, a)
    }
  }
}
