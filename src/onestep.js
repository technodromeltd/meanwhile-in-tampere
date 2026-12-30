import { ShaderMaterial, CustomToneMapping } from 'three'
// Without the glow of lamps (bloom, off under a high sun) nothing happens between the shade of the corners (n8ao) and the film curve (OutputPass): then both are
// one step. That saves one picture of 16 bit numbers in full size, written and read again. The numbers are the same.
// ao.one = false: two steps, for tests
export function oneStep(ao, op, comp) {
  const M = new WeakMap(),
    ar = ao.render,
    or = op.render
  let done = false
  ao.one = true
  const both = (m) => {
    let q = M.get(m)
    if (!q) {
      const i = m.fragmentShader.indexOf('if (gammaCorrection)')
      if (i < 0) return null
      Object.assign(m.uniforms, {
        uWB: op.uniforms.uWB,
        uTn: op.uniforms.uTn,
        toneMappingExposure: { value: 1 }
      }) /* the same list of numbers for both: n8ao writes them into the one it finds */
      q = new ShaderMaterial({
        vertexShader: m.vertexShader,
        fragmentShader:
          '#include <tonemapping_pars_fragment>\n' +
          m.fragmentShader.slice(0, i) +
          'gl_FragColor=sRGBTransferOETF(vec4(CustomToneMapping(gl_FragColor.rgb),gl_FragColor.a));\n if (gammaCorrection)' +
          m.fragmentShader.slice(i + 20),
        depthTest: m.depthTest,
        depthWrite: m.depthWrite,
        toneMapped: false
      })
      q.uniforms = m.uniforms
      M.set(m, q)
    }
    return q
  }
  ao.oneMat = both(ao.standardCompositerMaterial) // so that warm.js finds it
  const next = () => comp.passes.find((p, i) => i > comp.passes.indexOf(ao) && p.enabled) // the glow, or the blur of the photo mode, may come in between
  ao.render = function (r, w, ...a) {
    const m = ao.standardCompositerMaterial,
      q =
        ao.one &&
        next() === op &&
        !op.renderToScreen &&
        comp.ten &&
        op.uniforms.uWB &&
        r.toneMapping === CustomToneMapping &&
        both(m)
    done = false
    if (!q) return ar.call(ao, r, w, ...a)
    q.uniforms.toneMappingExposure.value = r.toneMappingExposure
    ao.standardCompositerMaterial = q
    try {
      ar.call(ao, r, comp.ten(), ...a)
      done = true
    } finally {
      ao.standardCompositerMaterial = m
    }
  }
  op.render = function (...a) {
    if (done) done = false
    else or.apply(op, a)
  }
}
