import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kerbEnds, kerbLift } from '../src/kerbends.js'

test('suburban paving transition lowers the stone and tyre contact to the same level', () => {
  // Rounded contour samples near the left turn arrow in 20_3.
  const points = [
    [3274.99, -833.67],
    [3275.99, -834.14],
    [3276.99, -834.61],
    [3278, -835.08],
    [3279, -835.55],
    [3280.01, -836.01],
    [3281.01, -836.48]
  ]
  const scale = kerbEnds(points, [false, true, false, true, true, true, true])
  assert.equal(scale[1], 0)
  assert.equal(scale[3], 0)
  assert.ok(scale[4] > 0.77 && scale[4] < 0.78)
  assert.equal(scale[5], 1)
  assert.equal(kerbLift(points, scale, 3, -0.6), 0)
  const half = Math.hypot(1, 0.47) / 2
  assert.ok(Math.abs(kerbLift(points, scale, 4, -half) - scale[4] / 2) < 1e-6)
  assert.ok(Math.abs(kerbLift(points, scale, 3, half) - scale[4] / 2) < 1e-6)
})

test('a square boundary or unknown neighbour does not end a continuous kerb', () => {
  const points = Array.from({ length: 7 }, (_, i) => [-67 + i, -80])
  const scale = kerbEnds(points, [null, true, true, true, true, true, null])
  assert.deepEqual([...scale], [-1, 1, 1, 1, 1, 1, -1])
  assert.equal(kerbLift(points, scale, 3, -0.9), 1)
  assert.equal(kerbLift(points, scale, 3, 0.9), 1)
  const visible = points.slice(1, 6)
  assert.deepEqual(
    [
      ...kerbEnds(
        visible,
        visible.map(() => true)
      )
    ],
    [1, 1, 1, 1, 1]
  )
})

test('short runs taper from both ends using distances, independent of direction', () => {
  const points = [0, 0.3, 0.5, 1.1, 1.9, 2.1, 2.3].map((x) => [x, 0])
  const paved = [false, true, true, true, true, true, false]
  const scale = kerbEnds(points, paved)
  assert.equal(scale[1], 0)
  assert.equal(scale[3], 0.5)
  assert.equal(scale[5], 0)
  assert.deepEqual([...kerbEnds(points.toReversed(), paved.toReversed())].reverse(), [...scale])
  assert.ok(Math.abs(kerbLift(points, scale, 1, 0.8) - 0.5) < 1e-6)
  assert.equal(kerbLift(points, scale, 1, -0.3), 0)
})
