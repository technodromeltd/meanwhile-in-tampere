import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, PerspectiveCamera, Scene, ShaderChunk, SpotLight, Vector3 } from 'three'
import { N8AOPass } from 'n8ao'
import { sunRadius, installSunFilter } from '../src/sunside.js'
import { AirLight } from '../src/air.js'
import { oneStep } from '../src/onestep.js'

test('sun penumbra stays the same size in metres as the shadow camera zooms', () => {
  const s = new DirectionalLight().shadow
  s.mapSize.set(4096, 4096)
  const radius = (width) => {
    Object.assign(s.camera, { near: 1, far: 1600, left: -width / 2, right: width / 2 })
    return (sunRadius(s) * width) / s.mapSize.x
  }
  assert.equal(radius(300), radius(600))
  assert.ok(radius(300) > 0.25 && radius(300) < 0.35)
  radius(1500)
  assert.equal(sunRadius(s), 1)
})

test('the installed Three shader accepts both filter paths', (t) => {
  const original = ShaderChunk.shadowmap_pars_fragment
  t.after(() => {
    ShaderChunk.shadowmap_pars_fragment = original
  })
  for (const high of [false, true]) {
    ShaderChunk.shadowmap_pars_fragment = original
    assert.ok(installSunFilter(high))
    const src = ShaderChunk.shadowmap_pars_fragment
    assert.equal(src.includes('shadow = contactSun('), high)
    assert.equal(src.includes('float contactSun('), high)
    assert.ok(src.includes('shadow *= 0.33333334'))
  }
})

function setup(t) {
  const camera = new PerspectiveCamera(65, 1, 0.2, 16000)
  const ao = new N8AOPass(new Scene(), camera, 320, 200)
  ao.configuration.halfRes = true
  ao.configuration.transparencyAware = true
  const sky = { sun: new DirectionalLight(0xffffff, 9), alt: 8, dir: new Vector3(0, 0.14, -0.99), mist: 1 }
  sky.sun.shadow.map = { depthTexture: {} }
  const head = new SpotLight(0xffffff, 0)
  head.position.set(1, 0.8, -2)
  head.target.position.set(1, 0, -14)
  head.updateMatrixWorld()
  head.target.updateMatrixWorld()
  const air = new AirLight(ao, sky, head)
  t.after(() => {
    air.quad.dispose()
    air.material.dispose()
    air.target.dispose()
    ao.dispose()
  })
  return { ao, sky, head, air }
}

test('both HDR paths add scattered light before applying the film curve', (t) => {
  const { ao, air } = setup(t)
  oneStep(ao, { uniforms: {} }, {})
  t.after(() => ao.oneMat.dispose())
  for (const mat of [ao.standardCompositerMaterial, ao.oneMat]) {
    const code = mat.fragmentShader,
      start = code.indexOf('gl_FragColor.rgb += inScatter')
    assert.ok(start > 0)
    assert.ok(start < code.indexOf(mat === ao.oneMat ? 'CustomToneMapping(' : 'if (gammaCorrection)'))
    assert.equal(mat.uniforms.airSize.value, air.size)
    assert.doesNotMatch(code, /\}#define/)
  }
})

test('the air pass uses fresh depths, scales with resolution, and clears on entry indoors', (t) => {
  const { air, sky } = setup(t)
  const scene = { width: 1280, height: 800, depthTexture: {} }
  let draws = 0,
    current = scene
  const r = {
    getRenderTarget: () => current,
    setRenderTarget: (rt) => {
      current = rt
    },
    render() {
      assert.equal(current, air.target)
      draws++
    }
  }
  air.prepare(2, 0, 0, 0, 1.8)
  air.draw(r, scene)
  assert.equal(air.uniforms.sunZ.value, sky.sun.shadow.map.depthTexture)
  assert.equal(air.uniforms.sceneZ.value, scene.depthTexture)
  assert.equal(air.uniforms.beam.value, 0)
  assert.deepEqual(air.size.toArray(), [427, 267])
  assert.equal(current, scene)
  air.draw(r, scene)
  assert.equal(air.size.x, 0)
  assert.equal(draws, 1)
  air.prepare(2, 1, 0, 0, 1.8)
  air.draw(r, scene)
  assert.deepEqual(air.size.toArray(), [256, 160])
  air.prepare(2, 2, 0, 0, 1.8)
  air.draw(r, scene)
  assert.equal(draws, 2)
  air.prepare(2, 0, 0, 0, 1.8)
  air.draw(r, { ...scene, width: 4096, height: 2160 })
  assert.equal(air.size.x, 720)
  assert.ok(air.size.y <= 480)
})

test('mist follows the sun, while night beams follow the car and precipitation', (t) => {
  const { air, head, sky } = setup(t)
  const u = air.uniforms
  air.prepare(1, 0, 0, 0, 1.8)
  const thick = u.density.value
  sky.mist = 0
  air.prepare(1, 0, 0, 0, 1.8)
  assert.ok(u.density.value > 0 && u.density.value < thick)
  sky.alt = -8
  air.prepare(1, 0, 0, 0, 1.8)
  assert.equal(air.pending, false)
  head.intensity = 260
  air.prepare(1, 0, 0, 0, 1.8)
  const dry = u.beam.value
  air.prepare(1, 0, 1, 0, 1.8)
  assert.ok(dry > 0 && u.beam.value > dry)
  assert.equal(u.density.value, 0)
  air.draw({ getRenderTarget() {}, setRenderTarget() {}, render() {} }, { width: 640, height: 360 })
  assert.ok(u.lampDir.value.y < 0 && u.lampDir.value.z < 0)
  assert.ok(u.lampOffset.value > 0.5 && u.lampOffset.value < 0.9)
})
