import test from 'node:test'
import assert from 'node:assert/strict'
import { plant } from '../src/outer/stems.js'

const lack = (n, h = 100, s = 0x7f, r = 60) => [n, h, s, r].map((v) => new Uint8Array(256).fill(v))
const run = (l, most = 160, ok = () => true) => {
  const L = []
  const n = plant(
    l,
    1000,
    -512,
    4,
    6,
    most,
    (x, z) => ok(x, z) && L.every((q) => Math.hypot(q[0] - x, q[1] - z) >= 1),
    (...a) => L.push(a)
  )
  return [L, n]
}

test('a wood gets the stems that were counted, in their own squares and a metre apart', () => {
  const [L, n] = run(lack(16))
  assert.equal(n, L.length)
  assert.ok(L.length > 56 && L.length <= 64, String(L.length))
  for (const [x, z, h, r] of L) {
    assert.ok(x >= 1064 && x < 1096 && z >= -416 && z < -384)
    assert.ok(h > 8 && h < 17 && r > 0.5 && r < 2.5)
  }
  assert.deepEqual(L, run(lack(16))[0]) // always the same trees
})

test('never more stems than there is room for, and none where a stem may not stand', () => {
  assert.ok(run(lack(60), 160)[0].length <= 160)
  assert.equal(run(lack(16), 160, () => false)[1], 0)
  assert.ok(run(lack(16), 160, (x) => x < 1080)[0].every((q) => q[0] < 1080))
})

test('kinds follow the shares of the stand', () => {
  assert.ok(run(lack(16, 100, 0xf0))[0].every((q) => q[4] === 3)) // pines only
  assert.ok(run(lack(16, 100, 0x0f))[0].every((q) => q[4] === 4)) // spruces only
  assert.ok(run(lack(16, 100, 0))[0].every((q) => q[4] === 2 || q[4] === 0))
})
