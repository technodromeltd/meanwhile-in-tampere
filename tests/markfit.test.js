import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fitPaint } from '../src/markfit.js'
import { lifeTile, sections } from '../src/outer/tile.work.js'

function terrain(H, n, x0, z0) {
  function height(x, z) {
    const u = (x - x0) / 4,
      v = (z - z0) / 4,
      i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      k = j * n + i
    return (
      (a + b <= 1
        ? H[k] * (1 - a - b) + H[k + 1] * a + H[k + n] * b
        : H[k + n + 1] * (a + b - 1) + H[k + n] * (1 - a) + H[k + 1] * (1 - b)) / 100
    )
  }
  return { meta: { x0, z0, cell: 4 }, height, ground: height }
}

// Check interiors too. A quad can touch the road at all four corners
// while most of the paint is hidden under a ridge.
function check(W, row) {
  const data = fitPaint(W, row, 0)
  assert.ok(data.length > 60)
  let area = 0
  for (let i = 0; i < data.length; i += 30) {
    const mean = (k) => (data[i + k] + data[i + k + 10] + data[i + k + 20]) / 3
    assert.ok(Math.abs(mean(1) - W.height(mean(0), mean(2))) < 0.0002)
    const delta = (j, k) => data[i + j + k] - data[i + k],
      face = delta(10, 4) * delta(20, 3) - delta(10, 3) * delta(20, 4)
    assert.ok(face >= -1e-6)
    area += face / 2
  }
  assert.ok(Math.abs(area - (row[4] + 0.03) * (row[5] + 0.03)) < 0.0001)
}

test('centre turn arrow spans multiple terrain faces at its original width and length', () => {
  const H = readFileSync('public/data/terrain.bin')
  check(
    terrain(new Uint16Array(H.buffer, H.byteOffset, H.byteLength / 2), 961, -1856, -1632),
    [-595.41754, 117.31879, 0.8868, 4, 5, 2]
  )
})

test('outer tile paint follows the same diagonal even at negative world z', async () => {
  const b = readFileSync('public/outer/t/20_3.tile'),
    q = await sections(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)),
    { marks } = lifeTile(q.LIFE),
    W = terrain(new Uint16Array(q.GRND, 0, 4489), 67, 3260, -868)
  const o = marks.findIndex((v, i) => i % 10 === 0 && Math.abs(v - 3281.02) < 0.01)
  assert.ok(o >= 0)
  check(W, marks.subarray(o, o + 10))
})

test('paint crossing a deck or unloaded tile stays with the original sampler', () => {
  const row = [0, 0, 0, 0, 5, 0.1]
  const W = { meta: { cell: 4, x0: 0, z0: 0 }, height: () => 90, ground: (x) => (x > 2 ? 95 : 90) }
  assert.equal(fitPaint(W, row, 0), null)
  W.ground = W.height
  W.core = (x) => x < 2
  W.out = { has: () => false }
  assert.equal(fitPaint(W, row, 0), null)
})
