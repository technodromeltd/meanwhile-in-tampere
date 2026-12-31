import test from 'node:test'
import assert from 'node:assert/strict'
import { route, length, SHEET } from '../src/flight.js'

test('the flight begins and ends over the two places and rises between them', () => {
  const a = { x: 0, z: 60 },
    b = { x: -6000, z: -900 },
    w = route(a, b)
  assert.deepEqual(w[0].slice(0, 3), [0, 0, 60])
  assert.deepEqual(w.at(-1).slice(0, 3), [1, -6000, -900])
  assert.ok(w[12][3] < w[0][3] && Math.abs(w[0][3] - w.at(-1)[3]) < 1e-6)
  assert.ok(w.every((p) => p.every(Number.isFinite)))
})
test('a flight of no length and a very long one take a sensible time', () => {
  assert.ok(route({ x: 5, z: 5 }, { x: 5, z: 5 }).every((p) => p.every(Number.isFinite)))
  assert.equal(length({ x: 0, z: 0 }, { x: 0, z: 0 }), 1900)
  assert.equal(length({ x: 0, z: 0 }, { x: 20000, z: 0 }), 4600)
})
test('the picture covers the whole area', () => {
  assert.ok(Math.abs(SHEET.w * SHEET.m - 21248) <= SHEET.m && Math.abs(SHEET.h * SHEET.m - 13824) <= SHEET.m)
})
