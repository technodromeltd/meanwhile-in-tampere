import test from 'node:test'
import assert from 'node:assert/strict'
import { fitFront, refit } from '../tools/outer-fronts.mjs'

// A rectangular wall facing south, with the original shop facing into it.
const wall = { ox: 0, oz: 0, V: [0, 1, 2, 0, 0, 0, 0, 10, 1, 2, 0, 0, 0, 0, 10, 9, 2, 0, 0, 0, 0, 0, 9, 2, 0, 0, 0, 0] }
const shop = () => ({
  w: [[5, 1.5, 0, -1, 7, 8.9, 0, 1, '', 'fixture', 2]],
  h: [[7, 1.5, 0, -1, 'fixture', 0]],
  f: [[8, 1.5, 2, 1.5, 4, 3]]
})

test('outer front, lettering and hours all face out and keep their dimensions', () => {
  const data = shop()
  assert.ok(fitFront(data, 'fixture', wall))
  assert.deepEqual(data.f[0], [2, 2, 8, 2, 4, 3])
  assert.deepEqual(data.h[0], [3, 2, 0, 1, 'fixture', 0])
  assert.deepEqual(data.w[0], [5, 2, 0, 1, 7, 8.9, 0, 1, '', 'fixture', 2])
  assert.equal(fitFront(data, 'fixture', wall), false)
})
test('overlapping or incomplete wall supports are left for review', () => {
  for (const V of [[...wall.V, ...wall.V], []]) {
    const data = shop()
    assert.throws(() => fitFront(data, 'fixture', { ...wall, V }), /No unique/)
    assert.deepEqual(data, shop())
  }
})
test('Turtola shop is aligned with the actual neighbouring tile', async () => {
  assert.equal(await refit(), false)
})
