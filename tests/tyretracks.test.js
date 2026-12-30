import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TyreTracks } from '../src/tyretracks.js'

function fixture(low = false) {
  const marks = [],
    puffs = [],
    sound = {}
  const ring = (list) => ({
    add(...data) {
      assert.ok(data.every(Number.isFinite))
      list.push(data)
    }
  })
  const tracks = new TyreTracks(low, ring(marks), ring(puffs), {
    skid(k, v) {
      sound.k = k
      sound.v = v
    }
  })
  const wheels = Array.from({ length: 4 }, (_, i) => ({
    x: i % 2,
    z: i < 2 ? 0 : 2,
    y: 78,
    surface: 'road',
    load: 3300,
    speed: 15,
    wet: 0,
    skid: 0,
    steer: 0
  }))
  let time = 0
  function run(snow, count, hz = 60) {
    const dt = 1 / hz
    for (let i = 0; i < count; i++) {
      for (const w of wheels) w.z -= 15 * dt
      tracks.update(dt, (time += dt), wheels, snow, 0)
    }
  }
  return { marks, puffs, wheels, sound, tracks, run }
}

test('only the sliding contact deposits rubber, even if its wheel is locked', () => {
  const { marks, puffs, wheels, sound, run } = fixture()
  run(false, 60)
  assert.equal(marks.length + puffs.length, 0)
  wheels[3].speed = 0
  wheels[3].skid = 1
  wheels[0].load = 0
  wheels[0].skid = 1
  run(false, 60)
  assert.ok(marks.length > 10 && marks.every((m) => m[0] === 1 && m[7] === 0))
  assert.ok(sound.k > 0.5 && sound.v > 14)
  const dry = sound.k
  wheels[3].surface = 'grass'
  run(false, 60)
  assert.ok(sound.k < dry * 0.3)
})

test('snow imprints carry tread phase through joins, with breaks at loss of contact or relocation', () => {
  const { marks, puffs, wheels, tracks, run } = fixture()
  for (const w of wheels.slice(1)) w.load = 0
  run(true, 12, 72)
  assert.ok(marks.length > 1 && marks.every((m) => m[7] === 2))
  const [a, b] = marks
  assert.equal(a[3], b[1])
  assert.ok(Math.abs(((a[1] - a[3] + a[9]) % 1) - b[9]) < 1e-6)
  const count = marks.length + puffs.length
  tracks.update(0, 3, wheels, true, 0)
  wheels[0].load = 0
  run(true, 1)
  wheels[0].load = 3300
  run(true, 1)
  wheels[0].z += 100
  run(true, 1)
  assert.equal(marks.length + puffs.length, count)
  run(true, 12)
  assert.ok(marks.at(-1)[1] > 90 && marks.every((m) => Math.abs(m[1] - m[3]) < 2))
})

test('rain makes spray and droplets from rolling tyres, with a bounded rate independent of display refresh', () => {
  const spray = (hz, low) => {
    const { marks, puffs, wheels, run } = fixture(low)
    for (const w of wheels) w.wet = 1
    run(false, hz * 2, hz)
    assert.equal(marks.length, 0)
    return puffs
  }
  const slow = spray(30, false),
    fast = spray(144, false),
    lite = spray(60, true)
  assert.ok(Math.abs(fast.length - slow.length) < 6)
  assert.ok(fast.length < 2 * 4 * 18 * 2)
  assert.ok(fast.some((p) => p[15] >= 2))
  assert.ok(lite.length > 0 && lite.length < slow.length / 2 && lite.every((p) => p[15] < 1))
})

test('only the tyre entering a puddle throws a fan of droplets, even on a single frame', () => {
  const { puffs, wheels, run } = fixture()
  wheels[0].wet = 0.58
  run(false, 60)
  assert.ok(puffs.length && puffs.every((p) => p[15] < 1))
  const count = puffs.length
  wheels[1].wet = 1
  run(false, 1)
  const drops = puffs.slice(count).filter((p) => p[15] >= 2)
  assert.equal(drops.length, 3)
  assert.ok(drops.every((p) => p[0] === wheels[1].x && p[4] > 0))
})
