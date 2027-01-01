import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { open } from '../src/outer/tile.work.js'
import { Flight, crossing, CLIMB, DESCENT } from '../src/flight.js'

const a = { x: 100, z: 60 },
  b = { x: -7600, z: -700 }
function flight(calm = false) {
  const f = new Flight(true)
  f.motion = { matches: calm }
  f.el = { querySelector: () => ({}), classList: { add() {}, remove() {}, toggle() {} } }
  f.bar = { style: {} }
  f.start(a, b, 'Tesomajärvi')
  return f
}
function advance(f, seconds) {
  for (let i = 0; i < Math.round(seconds * 60); i++) f.update(1 / 60)
}

test('crossing time grows with distance but stays bounded', () => {
  assert.equal(crossing(a, a), 1.4)
  assert.ok(crossing(a, a) < crossing(a, b))
  assert.equal(crossing(a, b), crossing(b, a))
  assert.equal(crossing(a, { x: 20000, z: 0 }), 3)
})
test('even cached trips keep the full climb, crossing and gentle descent', async () => {
  const f = flight()
  advance(f, CLIMB - 0.1)
  assert.equal(f.phase, 'climb')
  assert.equal(f.drawCity, true)
  advance(f, 0.15)
  await f.lift
  assert.equal(f.phase, 'cruise')
  const over = f.near(() => true)
  advance(f, 1)
  assert.equal(f.landing, true)
  assert.ok(f.arrive)
  advance(f, 2)
  await over
  assert.ok(f.elapsed >= CLIMB + crossing(a, b))
  f.end()
  advance(f, DESCENT - 0.1)
  assert.equal(f.phase, 'descent')
  assert.equal(f.drawCity, true)
  advance(f, 0.15)
  assert.equal(f.phase, null)
  assert.equal(f.landing, false)
})
test('slow tiles extend only the crossing and the city keeps warming behind it', async () => {
  const f = flight()
  advance(f, CLIMB + 0.05)
  let draws = 0
  for (let i = 0; i < 360; i++) {
    f.update(1 / 60)
    if (f.drawCity) draws++
    assert.equal(f.phase, 'cruise')
  }
  assert.ok(draws > 0 && draws < 360)
  let ready = true
  const over = f.near(() => ready)
  advance(f, 2 / 60)
  ready = false
  f.update(1 / 60)
  assert.equal(f.frames, 0)
  ready = true
  advance(f, 2 / 60)
  assert.ok(f.arrive)
  assert.equal(f.drawCity, true)
  f.update(1 / 60)
  await over
  assert.equal(f.arrive, null)
})
test('missing optional detail cannot hold up an otherwise loaded destination forever', async () => {
  const f = flight()
  advance(f, CLIMB + 0.05)
  const over = f.near(() => false)
  advance(f, 3)
  assert.ok(f.arrive)
  advance(f, 2)
  await over
  assert.equal(f.arrive, null)
})
test('cancellation releases both the loader and the camera, including on a second trip', async () => {
  const f = flight()
  f.end(false)
  await f.lift
  assert.equal(f.phase, null)
  f.start(b, a)
  advance(f, CLIMB + 0.05)
  const over = f.near(() => false)
  f.end(false)
  await over
  assert.equal(f.phase, null)
  assert.equal(f.landing, false)
  assert.equal(f.drawCity, true)
})
test('reduced motion waits only for loading and skips both camera and cloud animation', async () => {
  const f = flight(true)
  await f.lift
  assert.deepEqual(f.materials(), [])
  f.part(0.6)
  f.part(0.4)
  assert.equal(f.loaded, 0.6)
  await f.near(() => false)
  f.end()
  assert.equal(f.phase, null)
  assert.equal(f.elapsed, 0)
})

test('transferred Tesomajärvi data builds terrain and houses without a second fetch', async () => {
  const data = readFileSync('public/outer/t/-24_2.tile')
  const bytes = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  const { life, meta, g, b } = await open(structuredClone(bytes, { transfer: [bytes] }), -24, 2)
  assert.equal(bytes.byteLength, 0)
  assert.deepEqual([life.ti, life.tj, meta.lake], [-24, 2, 'Tesomajärvi'])
  assert.ok(g.L[0].P.length && g.L[0].P.every(Number.isFinite))
  assert.ok(b.I.length && b.P.every(Number.isFinite))
})
