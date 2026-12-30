import test from 'node:test'
import assert from 'node:assert/strict'
import { FOOT, Room, clear, trim, ask, settle } from '../src/outer/room.js'

const house = [0, 0, 10, 0, 10, 8, 0, 8]
const room = (...rings) => {
  const R = new Room()
  for (const r of rings) R.add(r)
  return R
}
const turned = (p) => {
  const o = []
  for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1])
  return o
}
const thing = (k, x, z, a = 0) => [x, z, a, ...FOOT[k], ...(FOOT[k].length < 6 ? [0.12] : []), 1.5]

test('a thing in a wall moves out of it, whichever way the outline runs', () => {
  for (const p of [house, turned(house)]) {
    const R = room(p),
      [x, z] = R.place(FOOT.bin6, 0.2, 4, 0)
    assert.ok(x < -0.2 && x > -0.6, `x ${x}`)
    assert.ok(Math.abs(z - 4) < 0.01)
    assert.equal(R.worst(FOOT.bin6, x, z, 0), null)
  }
})

test('a thing beside the wall stays, one deep inside has no place', () => {
  const R = room(house)
  assert.equal(R.place(FOOT.bike, -0.4, 4, 0), null)
  assert.equal(R.place(FOOT.bike, 5, 4, 0), 0)
})

test('between two houses that touch there is no place', () => {
  assert.equal(room(house, [0, 0, 0, 8, -9, 8, -9, 0]).place(FOOT.pot, 0.1, 4, 0), 0)
})

test('a car stands over a low edge, a bench does not stand in a post', () => {
  const R = new Room()
  R.add(house, 0, 0.2)
  assert.equal(R.place(FOOT.car, 5, 4, 0), null)
  const P = new Room()
  P.add([-0.05, -0.05, 0.05, -0.05, 0.05, 0.05, -0.05, 0.05], 0, 2.5, true)
  const p = P.place(FOOT.bench, 0, 0.1, 0)
  assert.ok(p && Math.abs(p[1]) >= 0.35 - 0.08)
})

test('things that move do not go into each other or onto a path', () => {
  const Q = [...thing('bin6', 0.2, 4), ...thing('bin6', -0.4, 4), ...thing('bin6', 0.2, 2)],
    out = clear(room(house), Q)
  assert.deepEqual([out[0], out[3]], [0, 2])
  assert.ok(Number.isNaN(out[1]))
  assert.ok(out[4] < 0)
  assert.ok(Number.isNaN(clear(room(house), thing('bin6', 0.2, 2), (x) => x < 0)[1]))
})

test('a fence ends at the wall and goes on behind the house', () => {
  const F = room(house).fence([1, 1.2, -5, 4, 15, 4])
  assert.equal(F.length, 2)
  assert.deepEqual(F[0].slice(0, 4), [1, 1.2, -5, 4])
  assert.ok(F[0][4] > -0.1 && F[0][4] < 0.7)
  assert.equal(room(house).fence([1, 1.2, -5, 12, 15, 12]), null)
})

test('a stem in a house goes, a crown beside it gets smaller', () => {
  const A = new Uint8Array(20),
    D = new DataView(A.buffer)
  for (const [i, x] of [5, 20].entries()) {
    D.setUint16(i * 10, x * 16, true)
    D.setUint16(i * 10 + 2, 4 * 16, true)
    A[i * 10 + 4] = 70
    A[i * 10 + 5] = 100
  }
  const r = trim(room([0, 0, 18, 0, 18, 8, 0, 8]), A, 2, 0, 0)
  assert.equal(r.nt, 1)
  assert.ok(r.trees[5] < 100)
})

test('the lists of a square follow what the worker says', () => {
  const t = {
      has: new Set(),
      life: {
        yards: {
          bin6: [
            [0.2, 4, 0, 5],
            [-3, 4, 0, 6],
            [5, 4, 0, 7]
          ]
        },
        cars: [[-9, 3, 0]]
      }
    },
    [life, back] = ask(t)
  assert.equal(life.Q.length, 40)
  settle(t, back, { moved: clear(room(house), life.Q) })
  assert.deepEqual(
    t.life.yards.bin6.map((v) => v[3]),
    [5, 6]
  )
  assert.ok(t.life.yards.bin6[0][0] < 0)
  assert.equal(t.life.cars.length, 1)
})
