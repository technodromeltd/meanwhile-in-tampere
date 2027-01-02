// Repairs of the outer tiles (src/outer/mend.js): strips over the cut beside an underpass, gaps in railings, the street on an underpass, ramps and pillars that go
import test from 'node:test'
import assert from 'node:assert/strict'
import { gone, mend, nodes, roof, sides, solid } from '../src/outer/mend.js'
import { readFileSync } from 'node:fs'
import { bars, high, open } from '../src/outer/tile.work.js'

const strip = { w: 4, p: [0, 0, 10, 6, 6, 0, 0, 5, 10, 6, 6, 7, 0, 10, 10.5, 6, 6, 0, 0, 15, 11, 10.8, 10.8, 0] }
const inside = (p, x, z) => {
  let c = false
  for (let i = 3, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c
  return c
}
const height = (decks, x, z) => Math.max(...decks.filter((p) => inside(p, x, z)).map((p) => p[0] * x + p[1] * z + p[2]))

test('a strip carries over its whole length without a step or a gap', () => {
  const decks = [],
    walls = []
  solid(strip, decks, walls)
  for (const x of [-1.9, 0, 1.9]) {
    let last = 10
    for (let z = 0.05; z < 15; z += 0.05) {
      const y = height(decks, x, z)
      assert.ok(Math.abs(y - last) < 0.03, `${x} ${z}: ${last} > ${y}`)
      last = y
    }
  }
})

test('nobody bumps into a strip where a way goes through below it', () => {
  const walls = []
  solid(strip, [], walls)
  const z = walls.map((w) => (w[2] + w[4]) / 2)
  assert.ok(z.length > 0 && z.every((v) => v < 5))
  for (const w of walls) assert.ok(w[0] < 10, 'walls stay under the edge of the way')
})

// four corners of a railing as a section of a tile
const buld = (quads) => {
  const n = quads.length,
    b = new ArrayBuffer(8 + n * 128 + n * 12),
    D = new DataView(b)
  D.setUint32(0, n * 4, true)
  D.setUint32(4, n * 6, true)
  quads.forEach(([p, style], q) => {
    p.forEach((c, k) => {
      const o = 8 + (q * 4 + k) * 32
      c.forEach((v, e) => D.setFloat32(o + e * 4, v, true))
      D.setUint8(o + 26, style)
    })
    ;[0, 1, 2, 0, 2, 3].forEach((k, i) => D.setUint16(8 + n * 128 + q * 12 + i * 2, q * 4 + k, true))
  })
  return b
}
const rail = [[-10, 5, 0], [10, 5, 0], [10, 6, 0], [-10, 6, 0]] // prettier-ignore
const rails = (b) => {
  const D = new DataView(b),
    out = []
  for (let v = 0; v < D.getUint32(0, true); v += 4) {
    const x = (k) => D.getFloat32(8 + (v + k) * 32, true)
    if (D.getUint8(8 + v * 32 + 26) === 9 && Math.abs(x(1) - x(0)) > 0.01) out.push([x(0), x(1)])
  }
  return out.sort((a, c) => a[0] - c[0])
}

test('a railing opens where a way goes through, and only at its height', () => {
  const cut = (y) => rails(mend({ c: [102, 200, y, 0, 1, 2] }, {}, buld([[rail, 9]]), 100, 200))
  assert.deepEqual(cut(5), [
    [-10, 0],
    [4, 10]
  ])
  assert.deepEqual(cut(9), [[-10, 10]])
})

test('squares without repairs stay as they are', () => {
  const b = buld([[rail, 9]])
  assert.equal(mend(null, {}, b, 0, 0), b)
  assert.equal(gone(null, 0, 0), null)
  const H = new Uint16Array(4)
  nodes({ h: [2, 700] }, H)
  nodes(null, H)
  assert.deepEqual([...H], [0, 0, 700, 0])
})

test('the street on an underpass is known by its height over the plane one walks on', () => {
  const decks = [[0, 0, 20, 0, 0, 10, 0, 10, 10, 0, 10]]
  assert.ok(roof(decks, [1, 9, 1], [20.015, 20.015, 20.015], [1, 1, 9]))
  assert.ok(!roof(decks, [1, 9, 1], [20.2, 20.2, 20.2], [1, 1, 9]))
  assert.ok(!roof(decks, [21, 29, 21], [20.015, 20.015, 20.015], [1, 1, 9]))
})

test('a ramp goes with its walls, the end wall of the bridge stays', () => {
  const x = [0, 0, 3, 0, 3, 2, 0, 2],
    meta = { decks: [[0, 0, 5, ...x], [0, 0, 5, 0, 0, -3, 0, -3, 2, 0, 2]] }, // prettier-ignore
    out = gone({ x }, 0, 0)
  mend({ x }, meta, undefined, 0, 0)
  assert.equal(meta.decks.length, 1)
  const P = [0, 5, 0, 3, 5, 0, 3, 5, 2, 0, 4, 0, 0, 4, 2, 0, 5, 2]
  assert.ok(out(P, 0, 1, 2, 10))
  assert.ok(!out(P, 3, 4, 5, 5))
  assert.ok(!out(P, 0, 1, 2, 21))
})

test('sides of a strip lie at half its width', () => {
  for (const s of sides(strip)) assert.ok(Math.abs(Math.hypot(s[0] - s[2], s[1] - s[3]) - 4) < 1e-9)
})

test('a railing with two leaves becomes one solid piece', () => {
  const P = [-10, 5, 0, 10, 5, 0, 10, 6, 0, -10, 6, 0, 10, 5, 0, -10, 5, 0, -10, 6, 0, 10, 6, 0],
    D = new Uint8Array(32)
  for (let v = 0; v < 8; v++) D[v * 4 + 2] = 9
  const b = { P, D: D.buffer, I: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7] }
  assert.deepEqual([...bars(b, 100, 200)], [90, 200, 5, 110, 200, 5, 1])
})

test('the entrance under the elevated walkway stays level with the forecourt', async () => {
  const repairs = JSON.parse(readFileSync('public/outer/mend.json'))
  const tile = Uint8Array.from(readFileSync('public/outer/t/-21_3.tile'))
  const { g } = await open(tile.buffer, -21, 3, null, repairs['-21,3'])
  // Tile-local metres. Follow the approach from the forecourt to the facade.
  for (let x = -100; x <= -88; x++) {
    const pavement = high(g.H, x, 36)
    for (let z = 36; z >= 20; z--) {
      const y = high(g.H, x, z)
      assert.ok(Math.abs(y - pavement) < 0.2, `${x},${z}: ${y} vs ${pavement}`)
    }
  }
})
