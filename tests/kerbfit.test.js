import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kerbEnds, kerbLift } from '../src/kerbends.js'
import { fitKerb, kerbGrid, kerbSample } from '../src/kerbfit.js'

const meta = { x0: -1856, z0: -1632, cell: 4 }
function mesh(points, height, I = [0, 1, 2, 2, 1, 3]) {
  const P = [],
    D = [],
    N = [],
    K = []
  for (const [x, z, d] of points) {
    P.push(x, height(x, z) + d, z)
    D.push(d)
    N.push(0, 1, 0)
    K.push(x, z)
  }
  return { P, D, N, K, I }
}
function verify(W, g) {
  fitKerb(W, g)
  const { P, D, I, K, N } = g
  assert.equal(N.length, P.length)
  assert.equal(K.length, 2 * D.length)
  for (let i = 0; i < I.length; i += 3) {
    const mean = (arr, n, k) => (arr[I[i] * n + k] + arr[I[i + 1] * n + k] + arr[I[i + 2] * n + k]) / 3,
      x = mean(P, 3, 0),
      z = mean(P, 3, 2)
    assert.ok(Math.abs(mean(P, 3, 1) - mean(D, 1, 0) - W.height(x, z)) < 0.004)
    assert.ok(Math.abs(mean(K, 2, 0) - x) < 1e-8 && Math.abs(mean(K, 2, 1) - z) < 1e-8)
  }
}
test('a changing grade splits adjacent faces at a shared vertex without changing the ramp', () => {
  const points = [
    [-0.5, -0.4, 0],
    [0.5, -0.4, 0.1],
    [-0.5, 0.4, 0],
    [0.5, 0.4, 0.1]
  ]
  for (const height of [
    (x) => 100 + Math.abs(x) * 0.2,
    (x, z) => 95 - Math.abs(z) * 0.4,
    (x, z) => 100 + 0.2 * Math.abs(x + z)
  ]) {
    const g = mesh(points, height)
    verify({ meta, height }, g)
    assert.equal(g.I.length, 18)
    assert.equal(g.D.filter((_, i) => Math.hypot(g.P[i * 3], g.P[i * 3 + 2]) < 1e-8).length, 1)
    g.D.forEach((d, i) => assert.ok(Math.abs((g.P[i * 3] + 0.5) * 0.1 - d) < 1e-8))
  }
})
test('flat and planar sloping streets retain the original geometry', () => {
  const height = (x, z) => 90 + 0.1 * x - 0.07 * z,
    g = mesh(
      [
        [-0.5, -0.4, 0],
        [0.5, -0.4, 0.1],
        [-0.5, 0.4, 0],
        [0.5, 0.4, 0.1]
      ],
      height
    ),
    old = structuredClone(g)
  verify({ meta, height }, g)
  assert.deepEqual(g, old)
})
test('a terrain node inside a face cannot hide a local peak', () => {
  const height = (x, z) => 90 + 0.3 * Math.max(Math.abs(x), Math.abs(z), Math.abs(x + z)),
    g = mesh(
      [
        [-0.6, 0.15, 0.1],
        [0.45, -0.5, 0.1],
        [0.2, 0.35, 0.1]
      ],
      height,
      [0, 1, 2]
    )
  verify({ meta, height }, g)
  assert.ok(g.D.some((_, i) => g.P[3 * i] === 0 && g.P[3 * i + 2] === 0))
})
test('wheel heights follow rendered ramps across a square boundary and ignore gutter decals', () => {
  const height = () => 100,
    ramp = mesh(
      [
        [63, 2, 0],
        [65, 2, 0.114],
        [63, 3, 0],
        [65, 3, 0.114]
      ],
      height
    ),
    decal = mesh(
      [
        [63, 1, 0.012],
        [65, 1, 0.012],
        [63, 2, 0.012],
        [65, 2, 0.012]
      ],
      height
    )
  decal.K.fill(-1)
  const grid = kerbGrid(0, 0, ramp, decal)
  assert.equal(kerbSample(grid, 64, 2.5), 0.057)
  assert.equal(kerbSample(grid, 65, 2.5), 0.114)
  assert.equal(kerbSample(grid, 64, 1.5), 0)
  assert.equal(kerbSample(grid, 65.5, 2.5), 0)
  assert.equal(kerbSample(undefined, 64, 2.5), 0)
  assert.equal(kerbSample(grid, 63, 2.5), 0)
})

test('rasterised wheel lift follows the reference taper at both ends of a short pavement', () => {
  const points = Array.from({ length: 8 }, (_, i) => [i, 4]),
    paved = points.map(([x]) => x > 0 && x < 7),
    scales = kerbEnds(points, paved),
    strips = []
  for (let i = 1; i < 6; i++)
    strips.push(
      mesh(
        [
          [i, 4, 0.115 * scales[i]],
          [i + 1, 4, 0.115 * scales[i + 1]],
          [i, 5, 0.115 * scales[i]],
          [i + 1, 5, 0.115 * scales[i + 1]]
        ],
        () => 102
      )
    )
  const grid = kerbGrid(0, 0, ...strips)
  for (let i = 1; i <= 6; i++)
    for (const d of [-0.6, 0, 0.7]) {
      const target = 0.115 * kerbLift(points, scales, i, d)
      assert.ok(Math.abs(kerbSample(grid, i + d, 4.5) - target) < 0.00051)
    }
})

test('two strips meeting between grid nodes keep their full wheel lift across a tile seam', () => {
  const strip = (x0, x1, z0, z1) =>
    mesh(
      [
        [x0, z0, 0.11],
        [x1, z0, 0.11],
        [x0, z1, 0.11],
        [x1, z1, 0.11]
      ],
      () => 100
    )
  for (const join of [63.9, 64.1]) {
    const west = kerbGrid(0, 0, strip(63, join, 2, 3))
    const east = kerbGrid(64, 0, strip(join, 65, 2, 3))
    const north = kerbGrid(0, 0, strip(2, 3, 63, join))
    const south = kerbGrid(0, 64, strip(2, 3, join, 65))
    for (let d = -0.25; d <= 0.25; d += 0.0625) {
      const t = d < 0 ? d + 64 : d
      assert.equal(kerbSample(d < 0 ? west : east, t, 2.5, d < 0 ? east : west), 0.11)
      assert.equal(kerbSample(d < 0 ? north : south, 2.5, t, undefined, d < 0 ? south : north), 0.11)
    }
  }
  // The diagonal tile may be the only tile that has streamed in.
  const corner = kerbGrid(64, 64, strip(63, 65, 63, 65))
  assert.equal(kerbSample(undefined, 63.9, 63.9, undefined, undefined, corner), 0.11)
})
