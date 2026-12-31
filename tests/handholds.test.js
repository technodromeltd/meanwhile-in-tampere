import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Handholds } from '../src/handholds.js'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, a + ' != ' + b)
const wall = (t, x = t, z = 0) => ({ t, x, z, nx: 0, nz: 1, tx: 1, tz: 0, length: 12 })
// Match the packed seven-float facade vertex and the 15 RGBA texels per run.
function building({ row = 0, left = 0, right = 12 } = {}) {
  const V = Float32Array.of(
    left,
    90,
    0,
    0,
    left,
    10.5,
    row,
    right,
    90,
    0,
    0,
    right,
    10.5,
    row,
    right,
    100.5,
    0,
    0,
    right,
    10.5,
    row,
    left,
    100.5,
    0,
    0,
    left,
    10.5,
    row
  )
  const I = Uint16Array.of(0, 1, 2, 0, 2, 3)
  const F = new Float32Array(60)
  F.set([12, 90, 10.5, 1, 3, 3])
  F[8] = F[30] = F[32] = -1
  F.set([1025, 4, 0, 0, 1.4, 1.6, 0.9, 0], 52)
  return { V, I, F }
}

test('grips share the rendered sill and lintel edges, projected onto the collision segment', () => {
  const h = new Handholds(),
    { V, I, F } = building()
  h.mesh(V, I, F, 15)
  const w = wall(1.5, 1.5, 0.03),
    pieces = []
  h.visit(1.5, 0, 6, (p) => pieces.push(p), true)
  assert.equal(pieces.length, 4 * 3 * 2)
  const g = h.near(w, 91, 94, 0.5)
  assert.deepEqual(
    g.map((f) => f.kind),
    ['sill', 'lintel']
  )
  near(g[0].y, 91.9)
  near(g[1].y, 93.605)
  near(g[0].lo, 0.74)
  near(g[0].hi, 2.26)
  near(g[0].depth, 0.14)
  near(g[0].z, 0.17)
  for (const f of g) {
    const p = pieces.find((p) => p.id === f.id)
    near(f.y, p.y)
    near(f.x, p.x)
    near(f.z, p.z + p.depth)
    near(f.hi - f.lo, p.width)
    assert.ok(p.thickness > 0)
  }
  // The next bay does not extend an existing grip over a gap.
  assert.deepEqual(h.near(wall(3), 91, 94, 0.5), [])
  const ends = h.near(wall(3), 91, 92, 1)
  assert.equal(ends.length, 2)
  for (const p of ends) near(Math.abs(p.t - 3), 0.74)
})

test('no grip on a blank facade, behind a door, in an omitted bay, or on the reverse side', () => {
  for (const [index, value] of [
    [28, 1],
    [52, 524289],
    [30, 1.5],
    [53, 0]
  ]) {
    const h = new Handholds(),
      { V, I, F } = building()
    F[index] = value
    h.mesh(V, I, F, 15)
    assert.deepEqual(h.near(wall(1.5), 91, 94.2, 0.5), [])
  }
  const { V, I, F } = building(),
    h = new Handholds()
  F[52] |= 512
  h.mesh(V, I, F, 15)
  assert.equal(h.near(wall(1.5), 91, 94).length, 2)
  assert.deepEqual(h.near(wall(4.5), 91, 94), [])
  assert.deepEqual(h.near({ ...wall(1.5), tx: -1, nz: -1 }, 91, 94), [])
  assert.deepEqual(h.near(wall(1.5, 1.5, -0.8), 91, 94), [])
})

test('a live landmark cut, a hidden facade or an unloaded tile removes the cached grips', () => {
  let visible = true
  const h = new Handholds(() => visible),
    owner = new Set(),
    { V, I, F } = building({ row: 347, left: 1.2 })
  h.mesh(V, I, F, 15, { owner, row: 347, ox: -17, oz: 55 })
  const w = wall(1.5, -15.5, 55)
  const [g] = h.near(w, 91, 92)
  near(g.lo, 1.2)
  near(g.hi, 2.26)
  assert.equal(h.near(w, 91, 92).length, 1)
  visible = false
  assert.deepEqual(h.near(w, 91, 92), [])
  visible = true
  I.fill(0)
  assert.deepEqual(h.near(w, 91, 92), [])
  h.remove(owner)
  assert.equal(h.cache.size, 0)
  assert.equal(h.cells.size, 0)
})

test('window masks on rectified fronts and repeating photographs define the projected trim', () => {
  const { V, I, F } = building(),
    a = new Handholds(),
    b = new Handholds()
  F[52] = 0
  F.set([0, 0, 2, 0], 12)
  F.set([0, 0, 2, 0], 16)
  a.mesh(V, I, F, 15, { modules: [{ f: 1, q: [[0.1, 0.2, 0.4, 0.75, 0]] }] })
  const repeated = a.near(wall(6), 91, 94, 6)
  assert.equal(repeated.length, 4)
  near(repeated[0].y, 91.75)
  near(repeated.at(-1).y, 93.505)
  F.set([0, 1 / 12, 0, 0, 0, 10, 0, 10], 32)
  b.mesh(V, I, F, 15, { fronts: [{ p: { box: [[125, 200, 250, 400]] } }] })
  const photo = b.near(wall(2), 90, 101)
  assert.equal(photo.length, 2)
  near(photo[0].y, 96)
  near(photo[0].lo, 1.44)
  near(photo[1].y, 98.105)
})

test('balcony projections occlude window grips, while open adjacent windows remain usable', () => {
  const h = new Handholds(),
    { V, I, F } = building()
  h.mesh(V, I, F, 15)
  h.balconies([[1.5, 91, 0, 0, 2.8]], () => 1)
  const g = h.near(wall(1.5), 91, 94, 0.7)
  assert.deepEqual(
    g.map((f) => f.kind),
    ['balcony', 'rail']
  )
  near(g[0].y, 91.025)
  near(g[1].y, 92.04)
  near(g[0].depth, 1.4)
  assert.equal(h.near(wall(4.5), 91, 94, 0.7).length, 2)
  h.edge('cornice', 6, 93, 0, 1, 0, 12, 0.17)
  const [trim] = h.near(wall(4.5), 92.95, 93.05, 0.2)
  near(trim.lo, 2.9)
  near(trim.hi, 12)
})

test('canopy, ladder and eave grips coincide with the outer top of their physical geometry', () => {
  const h = new Handholds()
  h.parts([[], [[2, 90, 0.02, 0]], []], [[7, 92.6, 0.01, 0]])
  h.edge('eave', 6, 100.46, 0, 1, 0, 12.72, 0.36)
  const [cap] = h.near(wall(2), 92, 93)
  near(cap.y, 92.6175)
  near(cap.depth, 1.115)
  const rungs = h.near(wall(7), 92, 96)
  assert.equal(rungs.length, 10)
  near(rungs[0].y, 92.763)
  near(rungs[9].y, 95.463)
  near(rungs[0].depth, 0.243)
  near(rungs[0].hi - rungs[0].lo, 0.46)
  const [edge] = h.near(wall(7), 100, 101)
  near(edge.lo, 0)
  near(edge.hi, 12)
  near(edge.z, 0.36)
})

test('a storefront cuts only the covered spans of the old trim and climbing grips', () => {
  const h = new Handholds(),
    { V, I, F } = building()
  const shops = new Map([[0, [{ left: 1.5, right: 6, top: 93.8 }]]])
  h.mesh(V, I, F, 15, { shops })
  const pieces = []
  h.visit(4.5, 0, 7, (p) => pieces.push(p), true)
  assert.ok(pieces.some((p) => p.x === 4.5 && p.y > 94))
  assert.ok(pieces.some((p) => p.y < 94 && Math.abs(p.x + p.width / 2 - 1.5) < 0.001))
  assert.ok(pieces.every((p) => p.y > 94 || p.x + p.width / 2 <= 1.5 || p.x - p.width / 2 >= 6))
  assert.deepEqual(h.near(wall(4.5), 91, 94, 0.5), [])
})

test('door casings follow the recessed opening without adding grips or covering replacement shops', () => {
  const { V, I, F } = building()
  F[30] = 4.5
  const get = (shops) => {
    const h = new Handholds(),
      trim = []
    h.mesh(V, I, F, 15, { shops })
    h.visit(
      4.5,
      0,
      4,
      (p) => {
        if (p.decorative) trim.push(p)
      },
      true
    )
    assert.deepEqual(h.near(wall(4.5), 90, 93.5, 0.8), [])
    return trim
  }
  const [left, right, head] = get()
  near(left.x + left.width / 2, 4.5 - 0.6)
  near(right.x - right.width / 2, 4.5 + 0.6)
  near(head.y - head.thickness, left.y)
  near(left.y - left.thickness, 90.04)
  assert.deepEqual(get(new Map([[0, [{ left: 3, right: 6, top: 94 }]]])), [])
})

test('rectangular shop jambs stand at the edge of each bay, archways stay open', () => {
  const { V, I, F } = building()
  F[8] = 0
  F[3] = 3.8
  F[45] = 4
  F[46] = 2
  F[52] = 0
  function jambs() {
    const h = new Handholds(),
      trim = []
    h.mesh(V, I, F, 15)
    h.visit(
      5,
      0,
      10,
      (p) => {
        if (p.kind === 'jamb') trim.push(p)
      },
      true
    )
    const grips = h.near(wall(6), 90, 94, 6)
    assert.ok(grips.every((p) => p.kind === 'lintel'))
    return trim
  }
  const trim = jambs()
  assert.equal(trim.length, 8)
  for (const [i, p] of trim.entries()) {
    const x = (Math.floor(i / 2) + 0.5) * 3
    assert.ok(Math.abs(p.x - x) > 1.1 && Math.abs(p.x - x) < 1.5)
    near(p.y, 92.8)
    near(p.y - p.thickness, 90.03)
  }
  F[47] = 1.25
  assert.deepEqual(jambs(), [])
})

test('raised window surrounds respect the architectural flags, from the sill to the lintel', () => {
  const { V, I, F } = building()
  F[52] |= 8
  const get = () => {
    const h = new Handholds(),
      trim = []
    h.mesh(V, I, F, 15)
    h.visit(
      1.5,
      0,
      3,
      (p) => {
        if (p.decorative) trim.push(p)
      },
      true
    )
    assert.equal(h.near(wall(1.5), 91, 94, 0.6).length, 2)
    return trim
  }
  const [left, right] = get()
  near(left.x + left.width / 2, 0.8)
  near(right.x - right.width / 2, 2.2)
  near(left.y, 93.5)
  near(left.y - left.thickness, 91.9)
  F[59] = 6
  assert.deepEqual(get(), [])
})
