import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { FirstUse } from '../src/firstuse.js'
import { haulage } from '../src/motion.js'

// a renderer whose shaders take as long as the test wants
const setup = () => {
  let done = false,
    drawn = 0
  const program = { isReady: () => done },
    r = {
      renderBufferDirect: () => drawn++,
      getRenderTarget: () => null,
      setRenderTarget() {},
      compile() {},
      properties: { get: () => ({ currentProgram: program }) }
    },
    f = new FirstUse(r),
    scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(),
    comp = { render() {} },
    mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 1)
  f.start(scene, camera, comp)
  f.on = true
  return {
    f,
    mesh,
    comp,
    finish: () => (done = true),
    draw: () => {
      const n = drawn
      r.renderBufferDirect(camera, scene, mesh.geometry, mesh.material, mesh, null)
      return drawn > n
    }
  }
}

test('a model that takes the place of another is not ready until its shader is', () => {
  const q = setup()
  assert.equal(q.f.ready(q.mesh), false) // this starts the translation
  q.comp.render(0)
  assert.equal(q.f.ready(q.mesh), false)
  assert.equal(q.draw(), false) // drawn now it would be a hole in the picture
  q.finish()
  q.comp.render(0)
  assert.equal(q.f.ready(q.mesh), true)
  assert.equal(q.draw(), true) // so from the picture on in which it says ready, it is there
})

test('a shader that was made ahead of time leaves out no picture', () => {
  const q = setup()
  q.finish()
  q.f.ready(q.mesh)
  q.comp.render(0)
  q.comp.render(0)
  assert.equal(q.draw(), true)
})

test('lorries and what they pull weigh more than cars', () => {
  assert.ok(haulage({ L: 6.8 }) > 9000)
  assert.ok(haulage({ L: 13.6 }) > haulage({ L: 10.4 }))
  assert.ok(haulage({ L: 2.6 }) < 1000) // a small trailer behind a car
})
