import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CitySound, stepSurface } from '../src/citysound.js'
const idx = JSON.parse(readFileSync(new URL('../public/photo/reference/index.json', import.meta.url))).audio
function scene() {
  const pos = { x: 0, y: 0, z: 0 },
    cars = [],
    live = [],
    near = [],
    events = []
  const state = { pos, traffic: { cars, folk: { live } }, birds: { near }, hour: 12, rain: 0, snow: false, high: 0 }
  const sound = {
    idx,
    listener: pos,
    awake: true,
    shots: [],
    ground: () => 'hard',
    shot: (name, v, options) => events.push({ name, v, ...options })
  }
  const city = new CitySound()
  const tick = (t, gain = 1) => {
    sound.clock = t
    city.update(sound, state, gain)
  }
  return { state, city, sound, cars, live, near, events, tick }
}
test('one burst follows a scattering flock, with no replay on spawn or after leaving', () => {
  const { tick, near, events } = scene()
  const bird = { x: 2, y: 1, z: 0, st: 0, k: 'dove' }
  near.push(bird, { ...bird }, { ...bird, st: 1 })
  tick(0)
  assert.equal(events.length, 0)
  near.forEach((b) => (b.st = 1))
  tick(0.1)
  tick(0.2)
  assert.equal(events.length, 1)
  bird.x = 28
  assert.equal(events[0].level(events[0].follow()), 0)
  bird.st = 0
  bird.x = 2
  tick(3)
  bird.st = 1
  tick(3.1)
  assert.notEqual(events[0].off, events[1].off)
})
test('bus hiss is tied to entering a scheduled stop, never a stationary bus or a red light', () => {
  const { cars, tick, events } = scene()
  const bus = { bus: true, e: {}, x: 4, y: 0, z: 2, v: 0, dwell: 8 }
  cars.push(bus)
  tick(0)
  bus.dwell = 0
  tick(0.1)
  assert.equal(events.length, 0)
  bus.dwell = 12
  tick(0.2)
  tick(0.3)
  tick(3)
  assert.equal(events.length, 1)
  assert.ok(idx.citylife.takes.brake.some(([off]) => off === events[0].off))
})
test('calls need nearby birds and suitable light and weather', () => {
  for (const [k, water] of [
    ['gull', false],
    ['duck', true]
  ]) {
    const { city, near, tick, events, state } = scene()
    near.push({ k, water, x: 4, y: 0, z: 6, st: 0 })
    tick(0)
    tick(city.call + 0.01)
    assert.ok(idx.citylife.takes[k].some(([off]) => off === events[0].off))
    for (const condition of [
      { hour: 23 },
      { hour: 12, rain: 0.8 },
      { rain: 0, snow: true },
      { snow: false, high: 1 }
    ]) {
      Object.assign(state, condition)
      tick(city.call + 0.1)
      assert.equal(events.length, 1)
    }
  }
})
test('nearby pedestrian footfalls track alternating feet and share wet and snow surfaces', () => {
  const { state, live, tick, events } = scene()
  const c = { ph: 0.45, x: 2, y: 0, z: 0, mv: 1 }
  live.push(c)
  state.damp = 0.8
  tick(0)
  c.ph = 0.55
  tick(0.1)
  tick(0.3)
  assert.equal(events.length, 1)
  assert.ok(idx.footsteps.takes.wet.walk.some(([off]) => off === events[0].off))
  c.ph = 0.05
  c.halt = true
  tick(0.4)
  assert.equal(events.length, 1)
  assert.equal(stepSurface('grass', false, 1), 'grass')
  assert.equal(stepSurface('gravel', true, 1), 'snow')
})
