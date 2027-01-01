import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Swoop, pace } from '../src/swoop.js'

test('the camera goes the whole way, height first on the way up and last on the way down', () => {
  for (const up of [true, false]) {
    pace(0, up).forEach((v) => assert.ok(Math.abs(v) < 1e-9))
    pace(1, up).forEach((v) => assert.ok(Math.abs(v - 1) < 1e-9))
  }
  assert.ok(pace(0.5, true)[1] > pace(0.5, true)[0])
  assert.ok(pace(0.5, false)[1] < pace(0.5, false)[0])
})
test('it comes down to the eye of the player and lets go', () => {
  const cam = new PerspectiveCamera(),
    s = new Swoop(cam, () => 100)
  const eye = new Vector3(10, 101.7, 20)
  s.down(10, 20, 0.5, 1, true)
  const frame = () => {
    cam.position.copy(eye)
    cam.rotation.set(0, 0.5, 0, 'YXZ')
    s.update(0.05)
  }
  frame()
  assert.ok(cam.position.y > 400, 'it hangs above until go()')
  s.go()
  for (let i = 0; i < 25; i++) frame()
  assert.equal(s.on, null)
  assert.ok(cam.position.distanceTo(eye) < 1e-6)
})

test('horizontal speed eases in and out at both ends of a trip', () => {
  for (const up of [true, false]) {
    assert.ok(pace(0.01, up)[0] < 0.003)
    assert.ok(1 - pace(0.99, up)[0] < 0.003)
    for (let i = 1; i <= 100; i++) {
      const last = pace((i - 1) / 100, up)
      assert.ok(pace(i / 100, up).every((v, k) => v >= last[k] && v <= 1))
    }
  }
})
