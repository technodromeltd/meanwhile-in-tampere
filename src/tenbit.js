import { WebGLRenderTarget } from 'three'
// After the tone curve (OutputPass) the picture needs no 16 bit numbers any more: ten bits for each colour are finer than any screen and half the memory traffic
// of the last steps (edge smoothing, sharpening). op: OutputPass, smaa (may be switched off), grade: the last step, onto the screen.
export function tenBit(comp, op, smaa, grade) {
  const T = () => {
      const t = new WebGLRenderTarget(4, 4, {
        type: 'UNSIGNED_INT_2_10_10_10_REV',
        internalFormat: 'RGB10_A2',
        depthBuffer: false
      })
      t.texture.internalFormat = 'RGB10_A2'
      return t
    },
    A = T(),
    B = T()
  let last = null
  const fit = (t) => {
    const { width: w, height: h } = comp.renderTarget1
    if (t.width !== w || t.height !== h) t.setSize(w, h)
    return t
  }
  comp.ten = () => fit(A) // onestep.js draws into it
  const o = op.render,
    s = smaa?.render,
    g = grade.render
  op.render = function (r, w, rd, ...a) {
    if (op.renderToScreen) return o.call(op, r, w, rd, ...a)
    o.call(op, r, (last = fit(A)), rd, ...a)
  }
  if (smaa)
    smaa.render = function (r, w, rd, ...a) {
      if (!last || smaa.renderToScreen) return s.call(smaa, r, w, last || rd, ...a)
      s.call(smaa, r, fit(B), last, ...a)
      last = B
    }
  grade.render = function (r, w, rd, ...a) {
    g.call(grade, r, w, last || rd, ...a)
    last = null
  }
}
