import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { StreetSound, freewheel } from '../src/streetsound.js'
const idx = JSON.parse(readFileSync(new URL('../public/photo/reference/index.json', import.meta.url))).audio
function street() {
  const layer = new StreetSound(),
    events = [],
    loops = {},
    loaded = []
  const pos = { x: 375, y: 98, z: -431 },
    folk = { on: true, live: [], act: [] }
  const state = { hour: 14, high: 0, rain: 0, snow: false, pos, traffic: { folk }, mode: 'walk', S: {} }
  const sound = {
    idx,
    awake: true,
    clock: 0,
    buf: (name) => loaded.push(name),
    loop: (key, name, v, o) => (loops[key] = { v, ...o }),
    shot: (name, v, o) => events.push({ name, v, ...o })
  }
  const tick = (dt = 0.25) => {
    sound.clock += dt
    layer.update(sound, state, 1)
    freewheel(sound, state)
  }
  return { state, folk, loops, events, tick, loaded }
}
test('coasting drives a freewheel, pedalling and other vehicles do not', () => {
  const { tick, loops, state } = street()
  state.mode = 'cycle'
  const b = (state.S.mount = { kind: 'bike', v: 3, power: 0 })
  tick()
  const slow = loops.hub
  b.v = 8
  tick()
  assert.ok(slow.v > 0 && slow.v < loops.hub.v && slow.rate < loops.hub.rate)
  for (const change of [
    { power: 1 },
    { power: 0, v: 0 },
    { v: -3 },
    { kind: 'motorcycle', v: 5 },
    { kind: 'scooter' }
  ]) {
    Object.assign(b, change)
    tick()
    assert.equal(loops.hub.v, 0)
  }
})
test('distant conversations need a nearby group and follow its location', () => {
  const { tick, loops, folk, state } = street()
  folk.live = Array.from({ length: 2 }, () => ({ ...state.pos, x: 380 }))
  tick()
  assert.equal(loops.people.v, 0)
  folk.live.push(...folk.live)
  tick()
  assert.ok(loops.people.v > 0)
  assert.equal(loops.people.pos[0], 380)
  state.pos.y += 42
  tick()
  assert.equal(loops.people.v, 0)
})
test('occupied terraces clink with pauses, falling silent when closed', () => {
  const { tick, events, folk, state } = street()
  folk.act = [{ ...state.pos, terr: true }]
  tick()
  assert.equal(events.length, 0)
  tick(8)
  tick(1)
  assert.equal(events.length, 1)
  assert.equal(events[0].name, 'cups')
  for (const change of [{ hour: 23 }, { hour: 12, rain: 1 }, { rain: 0, snow: true }]) {
    Object.assign(state, change)
    tick(30)
    tick(20)
  }
  assert.equal(events.length, 1)
})
test('tower sounds only on a natural daytime hour crossing within range', () => {
  const { tick, state, events, loaded } = street()
  tick()
  assert.equal(events.length, 0)
  state.hour = 14.9998
  tick()
  assert.ok(loaded.includes('toll'))
  state.hour = 15.0002
  tick()
  tick()
  assert.equal(events.length, 1)
  assert.equal(events[0].name, 'toll')
  state.hour = 16.0002
  tick(100)
  state.hour = 21.9998
  tick()
  state.hour = 22
  tick()
  state.pos.x += 500
  state.hour = 11.9998
  tick()
  state.hour = 12
  tick()
  assert.equal(events.length, 1)
})
