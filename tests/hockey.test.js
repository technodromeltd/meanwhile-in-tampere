import test from 'node:test'
import assert from 'node:assert/strict'
import { cage } from '../src/hockey.js'

const inside = (m, r) =>
  Math.abs(m.x) > 26 - r + 1e-9 && Math.abs(m.x) < 27.05 + r - 1e-9 && Math.abs(m.z) < 0.92 + r - 1e-9

test('nobody stays inside a goal cage, whichever end and side he comes from', () => {
  for (const e of [-1, 1])
    for (let x = 25; x < 28.2; x += 0.07)
      for (let z = -1.6; z < 1.6; z += 0.07) {
        const m = { x: e * x, z, vx: e * 4, vz: 1 }
        cage(m, 0.32)
        assert.ok(!inside(m, 0.32), `${m.x} ${m.z}`)
        assert.ok(Math.hypot(m.x - e * x, m.z - z) < 1.3)
      }
})

test('a man beside the cage keeps his place and speed', () => {
  const m = { x: 26.5, z: 1.4, vx: 3, vz: -1 }
  assert.equal(cage(m, 0.32), false)
  assert.deepEqual(m, { x: 26.5, z: 1.4, vx: 3, vz: -1 })
})

test('the cage takes only the speed towards it', () => {
  const m = { x: 25.8, z: 0, vx: 5, vz: 2 }
  assert.equal(cage(m, 0.32), true)
  assert.equal(m.vx, 0)
  assert.equal(m.vz, 2)
})
