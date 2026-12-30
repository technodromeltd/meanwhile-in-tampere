import { test } from 'node:test'
import assert from 'node:assert/strict'
import { profile, rankAt, Rails, Road } from '../src/road.js'

function patch(surface, { x = -17, z = 5, wet = 0, snow = false, frost = 0, rail = 0, speed = 12, map } = {}) {
  const wheel = { x, z }
  profile(wheel, surface, wet, snow, frost, rail, speed, map)
  return wheel
}

test('relief repeats by position and increases from asphalt to setts, gravel and grass', () => {
  let previous = 0
  for (const surface of ['road', 'stone', 'gravel', 'grass']) {
    let squares = 0,
      min = Infinity,
      max = -Infinity
    for (let i = -128; i < 128; i++) {
      const position = { x: 0.17 * i, z: 0.09 * i - 3 }
      const { relief } = patch(surface, position)
      assert.equal(relief, patch(surface, { ...position, speed: 28, wet: 1 }).relief)
      squares += relief ** 2
      min = Math.min(min, relief)
      max = Math.max(max, relief)
    }
    const rms = Math.sqrt(squares / 256)
    assert.ok(min < 0 && max > 0 && rms > previous, surface)
    assert.ok(Math.max(-min, max) < (surface === 'road' ? 0.005 : 0.04))
    previous = rms
  }
  const dry = patch('road'),
    icy = patch('ice', { snow: true }),
    packed = patch('road', { snow: true })
  assert.ok(dry.mu > patch('road', { frost: 1 }).mu && dry.mu > packed.mu && packed.mu > icy.mu)
  assert.ok(packed.rr > dry.rr && patch('grass').rr > patch('gravel').rr)
})

test('puddle ranks interpolate across both texture seams with the ground shader’s vertical flip', () => {
  const data = new Uint8Array(256 * 256),
    period = 1 / 0.02703,
    half = period / 512
  data[0] = 10
  data[255] = 50
  data[255 * 256] = 90
  data[255 * 256 + 255] = 250
  const check = (x, z, value) => assert.ok(Math.abs(rankAt(data, x, z) * 255 - value) < 1e-8)
  check(half, -half, 10)
  check(-half, -half, 50)
  check(half, half, 90)
  check(-half, half, 250)
  check(0, 0, 100)
  check(-period, period, 100)
  check(half - 3 * period, -half + 2 * period, 10)
})

test('a fast crossing loses grip and increases drag in standing water, with no puddle on grass', () => {
  const low = new Uint8Array(256 * 256),
    high = new Uint8Array(256 * 256).fill(255)
  const rain = (speed, map, surface = 'road') => patch(surface, { speed, map, wet: 1 })
  const slow = rain(4, low),
    fast = rain(30, low),
    crown = rain(30, high)
  assert.ok(fast.wet > crown.wet && fast.mu < crown.mu && fast.rr > crown.rr)
  assert.ok(fast.mu < slow.mu && fast.rr > slow.rr && fast.mu > 0)
  assert.equal(crown.mu, rain(4, high).mu)
  assert.equal(rain(30, low, 'grass').rr, rain(4, low, 'grass').rr)
  assert.deepEqual(patch('road', { map: low }), patch('road', { map: high }))
})

test('tram rails reach adjacent grid cells on both axes but do not reach other levels', () => {
  // The middle point and the tyre are diagonally opposite across an 8 m grid corner.
  const way = { n: 3, X: [6.9, 7.9, 8.9], Z: [-8.1, -8.1, -8.1], Y: [81, 81, 81], DX: [1, 1, 1], DZ: [0, 0, 0] }
  const rails = new Rails({ line: way })
  const at = (offset, y = 81) => rails.contact(8.2, -8.1 + offset, y)
  assert.equal(at(0), 0)
  assert.ok(at(0.7175) > 0.99 && at(-0.7175) > 0.99)
  assert.ok(at(0.8) > 0 && at(0.8) < at(0.7175))
  assert.equal(at(0.7175, 76), 0)
  assert.equal(at(-0.7175, 85), 0)
  const steel = patch('road', { rail: at(0.7175) })
  assert.ok(steel.relief > patch('road').relief && steel.mu < patch('road').mu)
  assert.ok(patch('road', { rail: at(0.7175), wet: 1 }).mu < steel.mu)
})

function fixture() {
  const W = {
    meta: { x0: -6, z0: -8 },
    lampD: new Uint8Array(1920 * 2 * 4),
    height: () => 80,
    ground: () => 80,
    lift: (x) => (x < -3 ? 0.09 : 0.01),
    water: () => -100,
    river: () => false
  }
  const S = { v: 10, snow: false }
  const sound = { ground: () => 'grass' }
  const road = new Road({ W, S, sound, over: W.ground, crash: { road: (x) => (x > 0 ? 2 : -1) } })
  road.weather(0)
  const w = { x: -3.5, z: -5.5, timer: 0 }
  const sample = (dt = 1 / 120) => road.sample(w, 80, 0, 1, dt)
  return { road, S, W, w, sample, sound }
}

test('kerb height updates inside one ground tile, and a raised deck ignores the pavement below', () => {
  const { road, w, sample } = fixture()
  sample()
  assert.equal(w.y, 80.09)
  w.x = -2.5
  sample()
  assert.equal(w.y, 80.01)
  road.over = () => 84
  sample()
  assert.equal(w.y, 84)
  assert.equal(w.kerb, 0)
})

test('granite overrides the terrain mask, while the carriageway keeps its grip beside a soft verge', () => {
  const { W, w, sample, sound } = fixture()
  sample()
  assert.equal(w.surface, 'grass')
  // The wheel is in column 1, row 1. Ground mask data can arrive while stopped.
  W.lampD[(1920 + 1) * 4] = 220
  sample(0.25)
  assert.equal(w.surface, 'stone')
  sound.ground = () => 'gravel'
  w.x = -0.5
  sample()
  assert.equal(w.surface, 'gravel')
  const verge = w.mu
  w.x = 0.5
  sample()
  assert.equal(w.surface, 'road')
  assert.ok(w.mu > verge)
})

test('only a frozen lake replaces the road contact, never a river or a bridge above the ice', () => {
  const { road, S, W, w, sample } = fixture()
  W.water = () => 80
  W.ground = () => 77
  road.over = () => 80.03
  S.snow = true
  sample()
  assert.equal(w.surface, 'ice')
  assert.equal(w.y, 80.03)
  assert.equal(w.kerb, 0)
  const iceGrip = w.mu
  W.river = () => true
  sample()
  assert.notEqual(w.surface, 'ice')
  W.river = () => false
  road.over = () => 84
  sample()
  assert.notEqual(w.surface, 'ice')
  assert.ok(w.mu > iceGrip)
  road.over = () => 80.03
  S.snow = false
  sample()
  assert.notEqual(w.surface, 'ice')
})
