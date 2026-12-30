import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ParkourMap } from '../src/parkourmap.js'

const block = [14, 0, 0, 10, 0, 10, 8, 0, 8]
const world = (coll = [block], chunks = []) => ({ meta: { coll }, chunks, height: () => 1 })
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} vs ${y}`)

// The same BufferAttribute layout as world.js, no renderer or DOM needed.
function mesh(kind, heights, x = 0, z = 0) {
  const P = new Float32Array([x, heights[0], z, x + 10, heights[1], z, x + 10, heights[2], z + 8, x, heights[3], z + 8])
  const D = new Uint8Array(16)
  for (let i = 0; i < 4; i++) D[i * 4 + 2] = kind
  return {
    geometry: {
      boundingSphere: { center: { x: x + 5, z: z + 4 }, radius: 8 },
      attributes: { position: { array: P }, aD: { array: D } },
      index: { array: new Uint16Array([0, 2, 1, 0, 3, 2]) }
    }
  }
}

test('facade normal and shimmy direction are independent of winding', () => {
  for (const p of [block, [14, 0, 8, 10, 8, 10, 0, 0, 0]]) {
    const m = new ParkourMap(world([p]))
    const h = m.wall(2, -0.5, 1, 1, 0, 1)
    assert.ok(h)
    assert.equal(h.nz, -1)
    assert.equal(h.tx, -1)
    assert.equal(h.d, 0.5)
    assert.equal(h.t, 8)
    assert.equal(h.top, 14)
    assert.equal(m.wall(2, -0.5, 1, 1, 0, -1), null)
    assert.equal(m.wall(2, 0.5, 1, 1, 0, 1), null)
    assert.equal(m.walls(2, 0.5, 16, 1).length, 1)
    assert.equal(m.walls(2, 0.5, 16.2, 1).length, 0)
    assert.equal(m.roof(7, 7).type, 'footprint')
    assert.equal(m.roof(7, 8.1), null)
  }
})

test('traversal carries the remaining distance around corners in both directions', () => {
  const m = new ParkourMap(world([[14, 0, 0, 4, 0, 4, 0, 10, 0, 10, 8, 0, 8]]))
  const h = m.wall(5, -0.4, 8)
  const next = m.along(h, 6)
  close(next.x, 0)
  close(next.z, 1)
  close(next.nx, -1)
  assert.equal(m.along(next, -6).edge, h.edge)
  close(m.along(h, -6).x, 10)
  close(m.along(h, -6).z, 1)
  close(m.along(h, 36).x, h.x)
  assert.equal(m.walls(5, 4, 9, 18).length, 5)
})

test('a shared facade is reachable only above the neighboring roof', () => {
  const m = new ParkourMap(world([block, [8, 10, 0, 16, 0, 16, 8, 10, 8]]))
  assert.equal(m.wall(10.3, 4, 1), null)
  const hits = m.walls(10.3, 4, 8)
  assert.equal(hits.length, 1)
  assert.equal(hits[0].base, 8)
  assert.equal(hits[0].top, 14)
  assert.equal(hits[0].nx, 1)
  assert.equal(m.roof(10.3, 4).y, 8)
})

test('sloped roof follows the mesh for both support and the edge even across a tile border', () => {
  const p = [16, -2, -4, 8, -4, 8, 4, -2, 4]
  const m = new ParkourMap(world([p], [mesh(22, [10, 12, 16, 14], -2, -4)]))
  const r = m.roof(3, 0)
  assert.equal(r.type, 'tile')
  close(r.y, 13)
  close(r.slope, Math.hypot(0.2, 0.5))
  close(r.nx / r.ny, -0.2)
  close(r.nz / r.ny, -0.5)
  close(m.roof(-1, 2).y, 13.2)
  const h = m.wall(3, -4.5, 1)
  close(h.top, 11)
  close(m.along(h, 2).top, 10.6)
  assert.equal(m.wall(3, -4.5, 13.2), null)
})

test('streamed rooftops use local vertex positions and release their contacts when hidden', () => {
  const ox = -2700,
    oz = -512
  const m = new ParkourMap(world([[16, ox, oz, ox + 10, oz, ox + 10, oz + 8, ox, oz + 8]]))
  const lip = () => m.wall(ox + 5, oz - 0.4, 2).top
  close(lip(), 16)
  const remove = m.addRoofs(mesh(20, [10, 12, 16, 14]).geometry, ox, oz)
  close(lip(), 11)
  close(m.roof(ox + 5, oz + 4).y, 13)
  assert.equal(m.roof(5, 4), null)
  const removeHigh = m.addRoofs(mesh(21, [15, 15, 15, 15]).geometry, ox, oz)
  close(lip(), 15)
  removeHigh()
  close(lip(), 11)
  remove()
  close(lip(), 16)
  assert.equal(m.streamed.size, 0)
})

test('a projecting roof is gripped at the outer edge of the tiles', () => {
  const m = new ParkourMap(world([block], [mesh(22, [10, 10, 14, 14], 0, -0.32)]))
  const b = m.wall(5, -0.6, 2)
  const lip = m.overhang(b)
  assert.ok(Math.abs(lip.depth - 0.32) < 0.01)
  assert.ok(Math.abs(lip.y - 10) < 0.01)
  close(b.top, 10.16)
})

test('surface query skips decks, walls, and removed triangles and takes the upper roof', () => {
  const flat = mesh(21, [14, 14, 14, 14]),
    deck = mesh(21, [22, 22, 22, 22])
  deck.geometry.attributes.aD.array.fill(1, 1, 2)
  const m = new ParkourMap(world([block], [flat, mesh(20, [10, 10, 12, 12]), deck, mesh(8, [16, 16, 16, 16])]))
  assert.equal(m.roof(4, 3).type, 'flat')
  flat.geometry.index.array.fill(0)
  const r = m.roof(4, 3)
  assert.equal(r.type, 'metal')
  close(r.y, 10.75)
})

test('raised flat roof trim supports the hands without raising the running surface', () => {
  const m = new ParkourMap(world([block], [mesh(21, [13.7, 13.7, 13.7, 13.7])]))
  close(m.wall(5, -0.4, 12).top, 14)
  close(m.roof(5, 1).y, 13.7)
})

test('streamed walls and door openings are queried from the live world', () => {
  let loaded = true
  const s = [0, 0, 10, 0, 14]
  const m = new ParkourMap({
    height: () => 1,
    house: (x, z, y = 0) => (loaded && y < 14 && z > 0 ? block : null),
    segs: () => (loaded ? [s] : []),
    door: (x, z) => x > 3 && x < 5
  })
  assert.equal(m.wall(4, -0.3, 1), null)
  assert.ok(m.wall(4, -0.3, 7))
  const hit = m.wall(2, -0.3, 1)
  assert.ok(hit)
  assert.equal(m.along(hit, -2), null)
  assert.ok(m.along(hit, -2, 8))
  loaded = false
  assert.equal(m.along(hit, 0.1), null)
  assert.equal(m.wall(2, -0.3, 1), null)
  assert.equal(m.roof(2, 1), null)
})
