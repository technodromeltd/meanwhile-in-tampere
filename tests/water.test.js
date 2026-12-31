import test from 'node:test'
import assert from 'node:assert/strict'
import { apart, high, sheets } from '../src/outer/tile.work.js'
import { berth, fits, touch, moor, giveWay } from '../src/berth.js'

const q = { height: (x) => (x < 0 ? 78 : 73), decks: [[0, 0, 77.8, 10, 0, 12, 0, 12, 20, 10, 20]] },
  y = 77.15
test('a boat lies in water, clear of piers and of other boats', () => {
  assert.ok(fits([6, 10, Math.PI / 2, 0], y, q, []))
  assert.ok(!fits([1, 10, Math.PI / 2, 0], y, q, []), 'on land')
  assert.ok(!fits([10, 10, Math.PI / 2, 0], y, q, []), 'in the pier')
  assert.ok(!fits([6, 10, Math.PI / 2, 0], y, q, [[6, 11, Math.PI / 2, 0]]), 'in another boat')
  assert.ok(!touch([0, 0, 0, 0], [2, 0, 0, 0]))
  assert.ok(touch([0, 0, 0, 0], [0, 2, Math.PI / 2, 3]))
})
test('a wrong berth moves to the nearest place, and one without room is given up', () => {
  const p = berth([9, 10, Math.PI / 2, 0], y, q, [], 5)
  assert.ok(p && Math.hypot(p[0] - 9, p[1] - 10) <= 5)
  assert.ok(fits([...p, Math.PI / 2, 0], y, q, []))
  assert.equal(berth([-30, 10, 0, 0], y, q, [], 5), null)
})
test('a yacht does not lie under a bridge its mast goes through', () => {
  const bridge = { height: () => 73, decks: [[0, 0, 84, -20, -20, 20, -20, 20, 20, -20, 20]] }
  assert.ok(!fits([0, 0, 0, 3], y, bridge, []))
  assert.ok(fits([0, 0, 0, 6], y, bridge, []))
})
test('corrections of the berths of a square', () => {
  assert.deepEqual(
    moor(
      [
        [1, 2, 0, 1, 3],
        [4, 5, 0, 2, 3],
        [7, 8, 1, 0, 0]
      ],
      [
        [1, 2, 1.5, 2.5, 0.2],
        [4, 5]
      ]
    ),
    [
      [1.5, 2.5, 0.2, 1, 3],
      [7, 8, 1, 0, 0]
    ]
  )
})
test('ships give way to one before the bow, not to one in the other lane', () => {
  const me = { x: 0, z: 0, a: 0, v: 4 }
  assert.ok(giveWay(me, { x: 0, z: 34, a: 0, v: 2 }) < 2)
  assert.ok(giveWay(me, { x: 9, z: 34, a: Math.PI, v: 4 }) > 100)
  assert.ok(giveWay(me, { x: 0, z: -34, a: 0, v: 4 }) > 100)
  assert.ok(giveWay(me, { x: 0, z: 34, a: 0, v: 0 }) > 100, 'a moored one is no traffic')
})
test('of two lake sheets over one place only the one of the level map stays', () => {
  const wl = new Uint8Array(4225).fill(2),
    a = [0, 0, 40, 40, 77.15, 0, 0, 0, 0, 0, 1],
    b = [20, 20, 60, 60, 77.4, 0, 0, 0, 0, 0, 2],
    R = apart([a, b], wl),
    area = R.reduce((s, q) => s + (q[2] - q[0]) * (q[3] - q[1]), 0)
  assert.equal(area, 1600 + 1600 - 400)
  assert.ok(!R.some((q) => q[10] === 1 && q[2] > 20 && q[3] > 20), 'nothing of the first under the second')
  const alone = [[0, 0, 40, 40, 77.15, 0, 0, 0, 0, 0, 1]]
  assert.equal(apart(alone, wl), alone, 'a tidy square stays as it is')
})

test('shoreline triangles preserve signed bed depth even across a steep bank', () => {
  const H = new Uint16Array(67 * 67).fill(7300)
  H[68] = 8240
  H[69] = 7700
  H[135] = 7410
  H[136] = 7020
  const { V, I } = sheets(H, [[0, 0, 4, 4, y, 0, 0, 0, 0, 0]])
  assert.deepEqual([...I], [0, 2, 1, 1, 2, 3])
  for (const [i, j, k] of [I.slice(0, 3), I.slice(3)]) {
    const at = (u) => (V[i * 5 + u] + V[j * 5 + u] + V[k * 5 + u]) / 3
    assert.equal(at(4), -1)
    assert.ok(Math.abs(at(3) - (y - high(H, at(0), at(2)))) < 1e-5)
  }
  // Even the half-cell left by two overlapping sheets has the correct waterline.
  const part = sheets(H, [[0, 0, 2, 2, y, 0, 0, 0, 0, 0]]).V
  for (let k = 0; k < part.length; k += 5) {
    assert.equal(part[k + 4], -1)
    assert.ok(Math.abs(part[k + 3] - (y - high(H, part[k], part[k + 2]))) < 1e-5)
  }
})

test('only lake shallows carry depth, leaving deep sheets merged and rapids intact', () => {
  const H = new Uint16Array(67 * 67).fill(7000)
  const lake = [0, 0, 32, 32, y, 0, 0, 0, 0, 0]
  const rapids = [32, 0, 36, 4, y, 1, 0, 0.25, 0.75, 1]
  const { V } = sheets(H, [lake, rapids])
  assert.equal(V.length, 40)
  assert.deepEqual([...V.filter((_, i) => i % 5 === 3)], [0, 0, 0, 0, 0, 0.25, 0.75, 1])
  assert.deepEqual([...V.filter((_, i) => i % 5 === 4)], [0, 0, 0, 0, 1, 1, 1, 1])
  H.fill(7900)
  assert.equal(sheets(H, [lake]), null)
})
