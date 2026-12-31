import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Drainage } from '../src/drainage.js'
import { profile } from '../src/road.js'

const field = (height) => {
  const uniforms = {},
    grid = new Drainage(uniforms)
  grid.update({ height }, { x: 0, z: 0 }, 0, 1)
  assert.equal(uniforms.uPonds.value, grid.data)
  return grid
}
test('a bowl holds more rain than a channel, a level street or a steep exit', () => {
  const hollow = field((x, z) => 100 + 0.08 * (Math.abs(x) + Math.abs(z)))
  const gutter = field((x) => 100 + 0.06 * Math.abs(x))
  const level = field(() => 100)
  const hill = field((x) => 100 + 0.08 * x)
  const outlet = field((x, z) => (x === 4 && z === 4 ? 99 : 100 + 0.08 * (Math.abs(x) + Math.abs(z))))
  const bias = (g) => g.at(0, 0, 100)
  assert.ok(bias(hollow) > bias(gutter) && bias(gutter) > bias(level))
  assert.equal(bias(level), 0)
  assert.ok(bias(hill) < 0 && bias(outlet) < 0)
  assert.equal(hollow.at(0, 0, 104), 0)
  assert.equal(hollow.at(3e4, 0, 100), 0)
  const wheel = (g, wet) => {
    const w = { x: 0, z: 0 }
    profile(w, 'road', wet, false, 0, 0, 24, new Uint8Array(256 * 256).fill(98), bias(g))
    return w
  }
  assert.deepEqual(wheel(hollow, 0), wheel(hill, 0))
  assert.ok(wheel(hollow, 1).wet > wheel(hill, 1).wet)
  assert.ok(wheel(hollow, 1).mu < wheel(hill, 1).mu)
})
test('terrain triangle interpolation matches both sides of the diagonal and stays anchored when the camera moves', () => {
  const height = (x, z) => 90 + 0.025 * Math.abs(x) + 0.014 * Math.abs(z)
  const g = field(height)
  const at = (x, z) => g.at(x, z, height(x, z))
  const a = at(-4, -4),
    b = at(0, -4),
    c = at(-4, 0),
    d = at(0, 0)
  const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-6)
  close(at(-3, -3), 0.5 * a + 0.25 * (b + c))
  close(at(-1, -1), 0.5 * d + 0.25 * (b + c))
  close(at(-2, -2), 0.5 * (b + c))
  g.update({ height }, { x: -9, z: 8 }, 0.2, 1)
  close(at(0, 0), d)
  g.update({ height: () => 90 }, { x: -9, z: 8 }, 1.6, 1)
  assert.equal(at(0, 0), 0)
  g.update({ height }, { x: -9, z: 8 }, 2, 0)
  assert.equal(at(0, 0), 0)
  g.update({ height }, { x: -9, z: 8 }, 2, 1)
  close(at(0, 0), d)
})
test('generated grates are local outlets, other road markings and uphill drains are not', () => {
  const g = new Drainage({})
  const W = { height: () => 90, marks: { extra: new Map() } }
  const row = (x, kind) => [x, 0, 0, kind, 0.46, 0.4, NaN, 0, 0, 0]
  const read = (time) => {
    g.update(W, { x: 0, z: 0 }, time, 1)
    return g.at(0, 0, 90)
  }
  W.marks.extra.set(5, row(0, 11))
  assert.equal(read(0), 0)
  W.marks.extra.set(5, row(1, 8))
  const level = read(2)
  assert.ok(level < -0.2)
  assert.equal(g.at(8, 0, 90), 0)
  W.marks.extra.set(6, row(1, 8))
  assert.equal(read(4), level)
  W.height = (x) => 90 + Math.abs(x) * 0.1
  const higher = read(6)
  W.marks.extra.clear()
  assert.ok(higher > 0)
  assert.equal(higher, read(8))
})
