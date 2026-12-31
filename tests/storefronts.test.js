import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { street, words } from '../tools/shopstreets.mjs'
import { applyHouses } from '../src/housetable.js'
import { signScale, storefronts } from '../src/storefronts.js'
const read = (p) => readFileSync(new URL('../' + p, import.meta.url))
const { shops } = JSON.parse(read('public/data/storefronts.json'))
const windows = shops.filter((s) => s.r !== undefined)
test('mapped businesses occupy separate units and only replace existing placeholders at their wall', () => {
  const J = JSON.parse(read('public/data/walls.json'))
  const wb = read('public/data/walls.bin').buffer
  const F = new Float32Array(wb, J.qbytes, J.runs * 60)
  applyHouses(J, wb, F, J.nt)
  assert.equal(new Set(shops.map((s) => s.id)).size, shops.length)
  for (const s of shops) {
    assert.ok(s.road && s.name && s.kind && s.width > 0)
    assert.ok(Math.abs(Math.hypot(s.nx, s.nz) - 1) < 0.001)
    for (const t of shops) if (s !== t) assert.ok(Math.hypot(s.x - t.x, s.z - t.z) >= (s.width + t.width) / 2)
    if (s.sign >= 0) {
      const [x, , z, nx, nz, , ti] = J.signs[s.sign]
      assert.ok(words.has(J.texts[ti]))
      assert.ok(Math.hypot(x - s.x, z - s.z) < 0.1 && nx * s.nx + nz * s.nz > 0.99)
    }
  }
  for (const { r } of windows) {
    assert.equal(F[r * 60 + 45], 0)
    assert.ok(F[r * 60 + 32] < 0 && F[r * 60 + 28] < 0.5)
  }
})
test('new shop quads share the wall mesh and leave all existing indices and facade rows intact', () => {
  const J = JSON.parse(read('public/data/walls.json')),
    base = J.runs + J.modules.length,
    n = windows.length
  const F = new Float32Array(60 * (base + n)),
    count = J.signs.length
  const groups = storefronts(shops, J, F, () => 100)
  const batch = groups(J.chunks)
  assert.equal(batch.count, n)
  for (const s of windows) {
    // The common front builder allows at least 2 cm of rise even on a flat street.
    const cuts = batch.openings.get(s.r)
    assert.ok(
      cuts.some(
        (c) =>
          Math.abs((c.left + c.right) / 2 - s.along) < 0.001 &&
          Math.abs(c.right - c.left - s.width) < 0.001 &&
          Math.abs(c.top - (100 + 0.02 + 3.8)) < 0.001
      )
    )
  }
  assert.equal(J.signs.length, count + shops.filter((s) => !(s.sign >= 0)).length)
  assert.equal(F[base * 60 - 1], 0)
  const V = new Float32Array(28 * (n + 1)),
    N = new Int8Array(16 * (n + 1)),
    I = new Uint32Array(6 * (n + 1))
  I[5] = 3
  batch.append(V, N, I, 1)
  assert.equal(I[5], 3)
  const rows = new Set()
  for (let i = 1; i <= n; i++) {
    const v = i * 4,
      r = V[i * 28 + 6]
    assert.deepEqual([...I.slice(i * 6, i * 6 + 6)], [v, v + 1, v + 2, v, v + 2, v + 3])
    assert.ok(r >= base && r < base + n)
    rows.add(r)
    const x = (V[i * 28] + V[i * 28 + 7]) / 2,
      z = (V[i * 28 + 2] + V[i * 28 + 9]) / 2
    const s = J.signs.find(([a, , b]) => Math.hypot(x - a, z - b) < 0.01)
    assert.ok(s && Math.abs(s[1] - 103.27) < 0.001)
    assert.equal(F[r * 60 + 11], s.trade[0])
    assert.ok(F[r * 60 + 45] >= 1)
  }
  assert.equal(rows.size, n)
  const market = J.signs.find((s) => J.texts[s[6]] === 'K-Market' && Math.hypot(s[0] - 852.66, s[2] + 519) < 0.2)
  assert.equal(market.trade[0], 2)
})
test('wide fallback fonts still fit the entire sign atlas', () => {
  const widths = Array(596 + shops.length).fill(836)
  const scale = signScale(widths, 78)
  assert.ok(scale > 0 && scale < 1)
  assert.ok(Math.floor(2048 / Math.ceil(836 * scale)) * 78 >= widths.length)
  assert.equal(signScale([2048, 2048], 2), 1)
})

test('street hints respect the direction, nearest street, intervening houses and address', () => {
  const meta = {
    roads: [
      { n: 'North', p: [-5, -3, 5, -3] },
      { n: 'Far', p: [-5, 16, 5, 16] },
      { n: 'Near', p: [-5, 10, 5, 10] }
    ],
    coll: []
  }
  assert.equal(street(meta, 0, 0, 0, -1), 'North')
  assert.equal(street(meta, 0, 0, 0, 1), 'Near')
  assert.equal(street(meta, 0, 0, 0, 1, 'Far'), undefined)
  assert.equal(street(meta, 0, 0, 1, 0), undefined)
  meta.coll.push([-1, 2, 1, 2, 1, 5, -1, 5])
  assert.equal(street(meta, 0, 0, 0, 1), undefined)
})
