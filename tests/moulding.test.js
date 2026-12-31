import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { moulding, nosing } from '../src/moulding.js'

test('two chamfers preserve the outline, closed ends and outward face winding', () => {
  const g = moulding(1, 0.1, 0.2, 0.01)
  g.computeBoundingBox()
  assert.ok(g.boundingBox.getSize(new Vector3()).distanceTo(new Vector3(1, 0.1, 0.2)) < 1e-6)
  const { position, normal } = g.attributes
  assert.equal(position.count, 20 * 3)
  const edges = new Map()
  let bevels = 0
  for (let i = 0; i < position.count; i += 3) {
    const n = new Vector3().fromBufferAttribute(normal, i)
    const points = [0, 1, 2].map((j) => new Vector3().fromBufferAttribute(position, i + j))
    assert.ok(n.dot(points[0]) > 0)
    if (Math.abs(n.y) > 0.6 && n.z > 0.6) bevels++
    for (let j = 0; j < 3; j++) {
      const a = points[j].toArray(),
        b = points[(j + 1) % 3].toArray()
      if (!edges.delete(b + '>' + a)) edges.set(a + '>' + b, true)
    }
  }
  assert.equal(edges.size, 0)
  assert.equal(bevels, 4)
})

test('a bevelled tread can still share the instanced prop mesh', () => {
  const col = [0.4, 0.38, 0.35]
  const g = nosing(1.9, 0.07, 1.2, 0, 0.085, 0.6, col, 0.013)
  assert.equal(g.index, null)
  for (const key of ['normal', 'uv', 'color', 'aE']) assert.equal(g.attributes[key].count, g.attributes.position.count)
  g.computeBoundingBox()
  assert.ok(Math.abs(g.boundingBox.max.y - 0.12) < 1e-6)
  assert.ok(Math.abs(g.boundingBox.max.z - 1.2) < 1e-6)
})
