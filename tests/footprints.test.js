import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { Footprints } from '../src/footprints.js'

const sun = new Vector3(0.3, 0.5, 0.5)
function trail() {
  const world = { height: (x, z) => 80 + 0.05 * z, water: () => -99, lift: () => 0.1, inside: () => false }
  const steps = new Footprints(new Scene(), world, () => 0, 3)
  steps.update(0.02, true, 0, sun)
  return steps
}
const stamp = (t, z = 0, side = 1) => t.step({ x: 0, y: 80 + 0.05 * z, z }, 0, -0.04, side)
test('alternating feet sit on the sloped pavement and the ring stays in a single draw', () => {
  const t = trail()
  stamp(t)
  stamp(t, -1, -1)
  const g = t.mesh.geometry,
    p = g.attributes.position
  assert.ok(p.getX(0) > 0 && p.getX(4) < 0)
  for (let i = 0; i < 8; i++) assert.ok(Math.abs(p.getY(i) - t.W.height(p.getX(i), p.getZ(i)) - 0.105) < 0.00001)
  stamp(t, -2)
  stamp(t, -3, -1)
  assert.equal(t.count, 3)
  assert.equal(g.drawRange.count, 18)
  assert.ok(p.getZ(0) < -2.8)
  assert.equal(t.scene.children.length, 1)
})
test('no boot marks on a deck, in water, indoors, under bridges, or across a kerb lip', () => {
  const p = { x: 0, y: 80, z: 0 }
  for (const change of [
    { water: () => 81 },
    { inside: () => true },
    { lift: (x, z) => (z < 0 ? 0.14 : 0) },
    { height: () => 72 }
  ]) {
    const t = trail()
    Object.assign(t.W, change)
    stamp(t)
    assert.equal(t.count, 0)
  }
  const t = trail()
  t.step(p, 0, 0, 1)
  t.step(p, 2, 0, 1)
  t.roof = () => 84
  stamp(t)
  assert.equal(t.count, 0)
  assert.equal(t.scene.children.length, 0)
})
test('photo pause preserves marks, snow fills them sooner and summer clears the trail', () => {
  const t = trail()
  stamp(t)
  const now = t.clock.value
  t.update(0, true, 1, sun)
  assert.equal(t.clock.value, now)
  t.update(24, true, 0, sun)
  assert.equal(t.count, 1)
  t.update(24, true, 1, sun)
  assert.equal(t.count, 0)
  assert.equal(t.mesh.visible, false)
  stamp(t)
  assert.equal(t.mesh.visible, true)
  t.update(0.02, false, 0, sun)
  stamp(t)
  assert.equal(t.count, 0)
  assert.equal(t.mesh.visible, false)
})
