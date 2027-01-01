import test from 'node:test'
import assert from 'node:assert/strict'
import { better, pay, starsOf } from '../src/moments/score.js'

test('pay grows with the stars and never fails', () => {
  assert.deepEqual([0, 1, 2, 3].map(pay), [300, 700, 1100, 1500])
  assert.equal(pay(undefined), 300)
  assert.equal(pay(9), 1500)
})
test('the best of each is kept', () => {
  let b = better(undefined, { stars: 2, score: 40 })
  b = better(b, { stars: 1, score: 55 })
  assert.deepEqual(b, { stars: 2, score: 55, n: 2 })
})
test('stars count the limits that are reached', () => {
  assert.equal(starsOf(10, [5, 10, 20]), 2)
  assert.equal(starsOf(0, [5, 10, 20]), 0)
})
