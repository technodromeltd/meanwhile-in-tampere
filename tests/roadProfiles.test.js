import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { nodes } from '../src/outer/mend.js'
import { sections, high } from '../src/outer/tile.work.js'

const read = (file) => JSON.parse(readFileSync('public/' + file))

test('road profiles match the shipped tiles and leave shared edges, decks and existing repairs alone', async () => {
  const profiles = read('outer/road-profiles.json'),
    bridges = read('outer/mend.json'),
    beds = read('photo/lakes/bed.json')
  assert.ok(Object.keys(profiles).length > 0)
  for (const [key, profile] of Object.entries(profiles)) {
    assert.ok(!bridges[key] && !beds[key], key)
    const b = readFileSync('public/outer/t/' + key.replace(',', '_') + '.tile')
    const { GRND, META } = await sections(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
    if (META) assert.equal(JSON.parse(new TextDecoder().decode(META)).decks?.length ?? 0, 0, key)
    const h = new Uint16Array(GRND, 0, 67 * 67)
    const before = h.slice()
    nodes({ profile }, h)
    assert.equal(profile.length % 3, 0)
    const seen = new Set()
    for (let i = 0; i < profile.length; i += 3) {
      const [k, y, target] = profile.slice(i, i + 3),
        col = k % 67,
        row = Math.floor(k / 67)
      assert.ok(col >= 3 && col <= 63 && row >= 3 && row <= 63 && !seen.has(k), key)
      seen.add(k)
      assert.equal(before[k], y, key)
      assert.ok(Math.abs(target - y) <= 15 && target !== y, key)
      assert.equal(high(h, (col - 33) * 4, (row - 33) * 4), target / 100, key)
    }
  }
})

test('one stale height suppresses the entire adjustment for a tile', () => {
  const H = new Uint16Array([200, 201])
  nodes({ profile: [0, 200, 209, 1, 202, 210] }, H)
  assert.deepEqual([...H], [200, 201])
})
