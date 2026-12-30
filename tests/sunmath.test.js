import test from 'node:test'
import assert from 'node:assert/strict'
import { glide, stepMid } from '../src/sunmath.js'

const unit = (x, y, z) => {
  const l = Math.hypot(x, y, z)
  return { x: x / l, y: y / l, z: z / l }
}

test('the shadow map moves by whole steps of its own pixels, whatever way one walks', () => {
  const tx = 0.586
  for (const d of [unit(0.5, 0.3, -0.7), unit(-0.9, 0.06, 0.2), unit(0.1, 0.8, 0.3)]) {
    const l = Math.hypot(d.x, d.z),
      R = [d.z / l, 0, -d.x / l],
      B = [(-d.x * d.y) / l, l, (-d.z * d.y) / l],
      q = { x: 246.9, y: 90, z: 34.5 },
      q0 = { ...q },
      p = { ...q }
    for (let i = 0; i < 400; i++) {
      p.x += 0.13
      p.z -= 0.31
      p.y = 90 + 3 * Math.sin(i / 40)
      stepMid(q, p, d, tx)
      const e = [q.x - q0.x, q.y - q0.y, q.z - q0.z]
      for (const a of [R, B]) {
        const n = (e[0] * a[0] + e[1] * a[1] + e[2] * a[2]) / tx
        assert.ok(Math.abs(n - Math.round(n)) < 1e-6)
        const off = (p.x - q.x) * a[0] + (p.y - q.y) * a[1] + (p.z - q.z) * a[2]
        assert.ok(Math.abs(off) <= tx / 2 + 1e-9)
      }
    }
  }
})

test('while the clock runs and nobody walks the middle of the shadow map stays put', () => {
  const p = { x: 10, y: 80, z: -20 },
    q = { ...p }
  for (let i = 0; i < 600; i++) stepMid(q, p, unit(Math.sin(i / 200), 0.4, Math.cos(i / 200)), 0.5)
  assert.deepEqual(q, p)
})

test('a jump of the hour lets the sun travel, the running clock is followed exactly', () => {
  const hour = Math.PI / 12
  let s = [0, 0.4],
    most = 0
  for (let i = 0; i < 180; i++) {
    const n = glide(s, [hour, 0.4], 1 / 60)
    most = Math.max(most, n[0] - s[0])
    s = n
  }
  assert.ok(most < hour * 0.07)
  assert.deepEqual(s, [hour, 0.4])
  assert.deepEqual(glide([1, 0.4], [1.0001, 0.4], 1 / 60), [1.0001, 0.4])
  // over midnight it takes the short way
  assert.ok(glide([3.1, 0], [-3.1, 0], 1 / 60)[0] > 3.1)
})
