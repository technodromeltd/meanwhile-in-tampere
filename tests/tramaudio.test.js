import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tramGain, outsideTram, insideTram } from '../src/tramaudio.js'

test('tram sounds fade near the track and are silent beyond their 3D range', () => {
  const listener = { x: 2, y: 96, z: -14 }
  assert.equal(tramGain(listener, [2, 96, -14], 45), 1)
  const near = tramGain(listener, [2, 96, 6], 45)
  const far = tramGain(listener, [2, 96, 26], 45)
  assert.ok(1 > near && near > far && far > 0)
  assert.equal(tramGain(listener, [2, 96, 31], 45), 0)
  assert.equal(tramGain(listener, [2, 32, -14], 45), 0)
  assert.equal(tramGain(listener, [NaN, 0, 0], 45), 0)
  assert.equal(tramGain(listener, null, 45), 0)
})

test('queued and playing tram recordings follow both the camera and the source', () => {
  const listener = { x: 0, y: 92, z: 0 }
  let source = [3, 92, 0]
  const bell = outsideTram(listener, () => source, 45, 10)
  const door = outsideTram(listener, source, 22, 4)
  assert.equal(door.level(door.pos), 1)
  assert.equal(bell.level(bell.follow()), 1)
  listener.x = 1500
  assert.equal(door.level(door.pos), 0)
  assert.equal(bell.level(bell.follow()), 0)
  source = [1500, 92, 0]
  assert.equal(bell.level(bell.follow()), 1)
  source = null
  assert.equal(bell.level(bell.follow()), 0)
})
test('onboard sounds end on leaving or switching trams', () => {
  const tram = {},
    ride = { on: tram },
    S = { mode: 'tram' }
  const cabin = insideTram(S, ride, tram)
  assert.equal(cabin.level(), 1)
  S.mode = 'fly'
  assert.equal(cabin.level(), 0)
  S.mode = 'tram'
  ride.on = {}
  assert.equal(cabin.level(), 0)
})
