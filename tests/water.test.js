import test from 'node:test'
import assert from 'node:assert/strict'
import { apart } from '../src/outer/tile.work.js'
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
