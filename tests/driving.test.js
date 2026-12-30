import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Driving } from '../src/driving.js'

const saloon = { name: 'sedan', wb: 2.764, ro: 1.309, W: 1.752, L: 4.7, m: 1400 }
const bus = { name: 'bus', wb: 6.8, ro: 2.55, W: 2.55, L: 14, m: 12000, bus: true }

// A straight test strip without the renderer, obstacles or traffic. Only the free
// motion part of Crash.drive is needed. Use the actual pedals, gearbox and road.
function strip({
  v = 0,
  snow = 0,
  wet = 0,
  ice = false,
  terrain = () => 'road',
  ground = () => 0,
  lift = () => 0,
  model = saloon
} = {}) {
  const kt = model,
    K = {}
  const car = { x: 0, z: 0, y: 0, a: 0, p: 0, r: 0 }
  const S = { v, snow: ice ? 1 : snow, car, p: { set() {} }, cam: 1, mode: 'drive' }
  const W = {
    meta: { x0: 0, z0: 0 },
    ground: ice ? () => -3 : ground,
    height: ground,
    lift,
    water: () => (ice ? -0.03 : -120),
    river: () => false,
    open: () => true,
    inside: () => false
  }
  const me = { x: 0, z: 0, m: kt.m, i: (kt.m * (kt.W ** 2 + kt.L ** 2)) / 12, lat: 0, sp: 0, kt }
  const impacts = []
  const crash = {
    me,
    on() {},
    size() {},
    road: () => -1,
    sink: () => false,
    pocket() {},
    step1: () => false,
    land(speed) {
      impacts.push(speed)
    },
    drive(h, rig, input) {
      me.drv = true
      rig.forces(S, me, input, h)
      car.a += me.sp * h
      const s = Math.sin(car.a),
        c = Math.cos(car.a)
      me.x = car.x += (-s * S.v + c * me.lat) * h
      me.z = car.z += (-c * S.v - s * me.lat) * h
    }
  }
  const dv = new Driving({
    S,
    W,
    K,
    input: {},
    crash,
    over: ground,
    solid: ground,
    wet: () => wet,
    crowd: { cars: { me: { kt } } },
    sound: { ground: terrain }
  })
  function step(frames, hz = 60) {
    for (let i = 0; i < frames; i++) dv.step(1 / hz)
  }
  return { K, S, car, dv, step, impacts }
}

test('the four static corner loads support a stationary saloon and bus', () => {
  for (const model of [saloon, bus]) {
    const { car, S, step } = strip({ model })
    step(180)
    assert.equal(car.x, 0)
    assert.equal(car.z, 0)
    assert.equal(S.v, 0)
    const sum = S.wheels.reduce((v, w) => v + w.load, 0)
    assert.ok(Math.abs(sum - 9.81 * model.m) < 0.1)
    assert.ok(S.wheels.every((w) => w.load > 0 && Math.abs(w.travel) < 0.005))
  }
})

test('asset origin offsets cannot turn the car on a straight launch', () => {
  const { items } = JSON.parse(readFileSync(new URL('../public/photo/models/models.json', import.meta.url)))
  const cars = items.filter((q) => q.wheels)
  assert.ok(cars.length >= 13)
  for (const q of cars) {
    const { fl, rl } = q.wheels
    const model = { ...saloon, name: q.name, q, wb: fl[2] - rl[2], ro: -rl[2], W: q.dims_m[0], L: q.dims_m[2] }
    const { K, car, step } = strip({ model })
    K.KeyW = true
    step(420)
    assert.ok(car.z < -70 && Math.abs(car.x) < 0.25, q.name + ' drifted ' + car.x + ' m')
  }
})

test('steering gives a tighter inner front angle, longer outer path and outside load transfer', () => {
  const { K, S, step, car } = strip({ v: 12 })
  K.KeyA = true
  step(45)
  const [fl, fr, rl, rr] = S.wheels
  assert.ok(fl.steer > fr.steer && fr.steer > 0)
  assert.ok(rr.distance > rl.distance)
  assert.ok(fr.load + rr.load > fl.load + rl.load)
  assert.ok(car.a > 0 && car.x < 0 && car.r < 0)
})

test('combined cornering and braking use one grip budget and modulate before a lock', () => {
  for (const wet of [0, 1]) {
    const { K, S, dv, step, car } = strip({ v: 20, wet })
    K.KeyS = K.KeyA = true
    let abs = false
    for (let i = 0; i < 180; i++) {
      step(1, 120)
      abs ||= dv.chassis.abs
      for (const w of S.wheels) {
        assert.ok(w.load >= 0 && Math.hypot(w.fx, w.fy) <= w.limit + 1e-7)
        assert.ok(w.speed > 0.5 * S.v)
      }
    }
    const [fl, fr, rl, rr] = S.wheels
    assert.ok(abs && car.a > 0.25 && car.p < 0 && S.v < 12)
    assert.ok(fl.load + fr.load > rl.load + rr.load)
  }
})

test('handbrake slides a locked rear axle while the front wheels keep rolling', () => {
  const { K, S, step } = strip({ v: 18 })
  K.KeyA = K.Space = true
  step(30)
  const [fl, fr, rl, rr] = S.wheels
  assert.ok(fl.speed > 10 && fr.speed > 10)
  assert.equal(rl.speed, 0)
  assert.equal(rr.speed, 0)
  assert.ok(rl.skid > 0.8 && rr.skid > 0.8)
})

test('braking with the right tyres on grass pulls towards the road', () => {
  const { K, step, car } = strip({ v: 20, terrain: (x) => (x > 0 ? 'grass' : 'road') })
  K.KeyS = true
  step(60)
  assert.ok(car.a > 0.025 && car.x < -0.1)
})

function stopDistance(options) {
  const { K, S, step, car } = strip({ v: 20, ...options })
  K.KeyS = true
  for (let i = 0; i < 2000 && S.v > 0; i++) step(1, 120)
  assert.equal(S.v, 0)
  return -car.z
}

test('stopping from 72 km/h distinguishes asphalt, rain, snow and frozen lake', (t) => {
  const dry = stopDistance({}),
    rain = stopDistance({ wet: 1 })
  const snow = stopDistance({ snow: 1 }),
    ice = stopDistance({ ice: true })
  t.diagnostic('Stopping distances in metres ' + JSON.stringify({ dry, rain, snow, ice }))
  assert.ok(dry > 19 && dry < 26 && rain > dry + 1 && snow > rain * 1.5 && ice > snow * 1.8)
})

test('a held brake on a descent stops and pauses before reverse', () => {
  for (const slope of [0.1, 0.15]) {
    const { K, S, step } = strip({ v: 20, ground: (x, z) => slope * z })
    K.KeyS = true
    for (let i = 0; i < 240 && S.v > 0; i++) step(1)
    assert.equal(S.v, 0)
    step(12)
    assert.equal(S.v, 0)
    step(36)
    assert.ok(S.v < -0.3 && S.gear === -1)
  }
})

test('an isolated kerb impact loads that wheel and damps out after the crossing', () => {
  const { K, S, step, dv, car } = strip({ v: 7, lift: (x, z) => (x > 0 && z < -2 && z > -2.7 ? 0.1 : 0) })
  let load = 0,
    kick = 0
  for (let i = 0; i < 30; i++) {
    step(1, 120)
    load = Math.max(load, S.wheels[1].load - S.wheels[0].load)
    kick = Math.max(kick, dv.chassis.rumble)
  }
  assert.ok(load > 3000 && kick > 0.4)
  K.Space = true
  step(240)
  assert.ok(Math.abs(car.r) < 0.004 && Math.abs(dv.chassis.vy) < 0.01)
})

test('a one metre drop unloads every tyre, removes propulsion and reports one landing', () => {
  let height = 0
  const { K, S, step, impacts, car } = strip({ ground: () => height })
  step(1)
  height = -1
  step(1)
  K.KeyW = true
  step(10)
  assert.equal(S.v, 0)
  assert.ok(S.wheels.every((w) => !w.load && !w.fx && !w.fy && !w.skid))
  K.KeyW = false
  step(180)
  assert.equal(impacts.length, 1)
  assert.ok(impacts[0] > 3 && Math.abs(car.y + 1) < 0.01)
})

test('same inputs follow the same route at common render rates', () => {
  function run(hz) {
    const { K, step, car } = strip()
    K.KeyW = true
    step(2 * hz, hz)
    K.KeyA = true
    step(hz, hz)
    K.KeyA = false
    step(hz, hz)
    K.KeyW = false
    step(3 * hz, hz)
    return car
  }
  const reference = run(120)
  for (const hz of [20, 30, 60, 90, 144]) {
    const c = run(hz)
    const delta = Math.hypot(c.x - reference.x, c.z - reference.z)
    assert.ok(delta < (120 % hz === 0 ? 1e-6 : 0.5), hz + ' Hz, drift ' + delta + ' m')
  }
})
