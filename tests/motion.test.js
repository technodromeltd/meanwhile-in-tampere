import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { fits, scooterFit, pedalPosition, crankLength } from '../src/cyclefit.js'
import { WIND, controls, motion, cycleStep, marineStep, railStep, wrap } from '../src/motion.js'

const forward = { steer: 0, throttle: 1, brake: false }
const coast = { ...forward, throttle: 0 }
const left = { ...forward, steer: 1 }
const back = { ...forward, throttle: -1 }
const stop = { ...coast, brake: true }
const start = (v = 0) => motion(0, 0, 0, 0, v)
function run(step, body, input, seconds, hz = 120) {
  for (let i = 0; i < Math.round(hz * seconds); i++) step(body, input, 1 / hz, i / hz)
  return body
}
const bike =
  (grade = 0, grip = 0.88, soft = false, scooter = false) =>
  (b, k, dt) =>
    cycleStep(b, k, dt, grade, grip, soft, scooter)
const boat = (kind) => (b, k, dt, time) => marineStep(b, k, dt, kind, 0.5, time)
const train = (g, k, dt) => railStep(g, k, dt, 20, 320, 0)

test('keys, analog triggers and thumbstick agree on direction and respect dead zones', () => {
  assert.deepEqual(controls({ KeyW: true, KeyA: true }, {}), left)
  assert.deepEqual(controls({ ArrowUp: true, ArrowLeft: true }, {}), left)
  assert.deepEqual(controls({ ArrowDown: true }, {}), back)
  assert.deepEqual(controls({}, { touch: true, x: -1, y: -1 }), left)
  assert.deepEqual(controls({}, { touch: true, x: 0.01, y: 0.04 }), coast)
  assert.deepEqual(controls({ Space: true }, { pad: 'Y', x: 0, y: 1 }), stop)
  const k = controls({}, { pad: 'Y', th: -0.55, x: 0.5 })
  assert.equal(k.throttle, -0.55)
  assert.ok(k.steer < -0.4 && k.steer > -0.5)
})

test('bicycles coast, slow uphill and lose speed on soft ground', () => {
  const level = run(bike(), start(), forward, 6)
  assert.ok(level.v > 7 && level.v < 11)
  assert.ok(run(bike(0.06), start(), forward, 6).v < level.v)
  assert.ok(run(bike(-0.06), start(), forward, 6).v > level.v)
  assert.ok(run(bike(0, 0.88, true), start(), forward, 6).v < level.v)
  const v = level.v
  assert.ok(run(bike(), level, coast, 2).v < v && level.v > v * 0.7)
})

test('rider and crank share one phase, and the wheels keep turning while coasting', () => {
  for (const fit of Object.values(fits)) {
    const b = { ...start(), fit }
    run(bike(), b, forward, 4)
    assert.ok(Math.abs(wrap(b.wheel + b.z / fit.radius)) < 1e-8)
    assert.ok(b.plant < 0.01 && b.power > 0.95)
    const a = pedalPosition(b, 1, new Vector3()),
      c = pedalPosition(b, -1, new Vector3())
    assert.ok(Math.abs(Math.hypot(a.y - c.y, a.z - c.z) - 2 * crankLength) < 1e-6)
    assert.ok(Math.abs(a.y + c.y - 2 * fit.crank[0]) < 1e-6)
    run(bike(), b, coast, 2)
    const { phase, wheel } = b
    run(bike(), b, coast, 0.1)
    assert.ok(Math.abs(phase - b.phase) < 0.001 && Math.abs(wrap(wheel - b.wheel)) > 0.5)
    run(bike(), b, stop, 3)
    assert.equal(b.v, 0)
    assert.ok(b.plant > 0.99)
    const held = b.phase
    run(bike(), b, back, 2)
    assert.ok(b.v < 0 && b.step > 0 && b.phase === held)
  }
})

test('the front tyre rolls farther than the rear in a turn', () => {
  const b = { ...start(2), fit: fits.bike0 }
  run(bike(), b, left, 0.3)
  assert.ok(b.frontWheel > b.wheel && b.steer > 0 && b.roll > 0)
})

test('cycles steer at walking speed, countersteer at speed and roll smoothly through a reversal', () => {
  for (const fit of [fits.bike0, scooterFit]) {
    const step = bike(0, 0.88, false, !!fit.deck)
    const walk = run(step, { ...start(1), fit }, { ...coast, steer: 1 }, 0.4)
    assert.ok(walk.steer > 0.6 && walk.roll > 0 && walk.roll < 0.1)
    const b = { ...start(7), fit }
    step(b, left, 1 / 120)
    assert.ok(b.steer < 0 && b.roll > 0 && b.roll < 0.01)
    run(step, b, left, 0.8)
    assert.ok(b.roll > 0.25 && b.roll < (fit.deck ? 0.33 : 0.44))
    assert.ok(Math.abs(b.v * b.yawRate - 9.81 * Math.tan(b.roll)) < 0.02)
    assert.ok(Math.abs(b.drift - b.yawRate * fit.rear) < 1e-8)
    const right = { ...left, steer: -1 }
    const bank = b.roll
    run(step, b, right, 1 / 60)
    assert.ok(b.roll < bank && b.roll > bank * 0.9 && b.yawRate > 0)
    run(step, b, right, 0.45)
    assert.ok(b.roll < -0.25 && b.yawRate < 0)
    run(step, b, coast, 0.9)
    assert.ok(Math.abs(b.roll) < 0.001 && Math.abs(b.steer) < 0.001)
  }
})

test('the scooter pushes off, spins both tyres by distance, braces and plants a foot at rest', () => {
  const step = bike(0, 0.88, false, true),
    b = { ...start(), fit: scooterFit }
  run(step, b, forward, 0.3)
  assert.ok(Math.abs(b.kick + b.z) < 1e-6 && b.plant > 0.99)
  run(step, b, forward, 2)
  assert.ok(b.plant < 0.01)
  assert.ok(Math.abs(wrap(b.wheel + b.z / b.fit.radius)) < 1e-8 && b.frontWheel === b.wheel)
  run(step, b, stop, 0.4)
  assert.ok(b.bracing > 0.9)
  run(step, b, stop, 2)
  assert.ok(b.plant > 0.99 && b.bracing < 0.01 && b.v === 0)
  const wheel = b.wheel
  run(step, b, coast, 1)
  assert.equal(b.wheel, wheel)
})

test('the scooter accelerates quickly then cuts motor power near 25 km/h', () => {
  const e = bike(0, 0.88, false, true),
    b = run(e, start(), forward, 2)
  assert.ok(b.v > run(bike(), start(), forward, 2).v)
  run(e, b, forward, 25)
  assert.ok(b.v * 3.6 > 24 && b.v * 3.6 < 26)
})

test('grip limits lean, cornering and braking', () => {
  const dry = bike(),
    ice = bike(0, 0.32)
  const d = run(dry, start(9), left, 0.6),
    i = run(ice, start(9), left, 0.6)
  assert.ok(d.roll > i.roll && i.roll > 0 && d.a > i.a && d.x < 0)
  assert.ok(Math.abs(i.yawRate * i.v) < 3.2)
  const z = run(dry, start(9), stop, 4).z
  assert.ok(run(ice, start(9), stop, 4).z < z * 1.65)
  run(dry, d, coast, 1.5)
  assert.ok(Math.abs(d.roll) < 0.001)
})

test('braking, holding still and reversing are distinct actions', () => {
  for (const step of [bike(), boat('row'), boat('motor'), boat('ship'), boat('sail'), train]) {
    const b = { ...start(2), s: 100, dir: 1 }
    run(step, b, stop, 4)
    assert.equal(b.v, 0)
    run(step, b, back, 0.22)
    assert.equal(b.v, 0)
    run(step, b, back, 2)
    assert.ok(b.v < 0)
    run(step, b, stop, 6)
    assert.equal(Math.abs(b.v), 0)
  }
})

test('rowing can turn in place, powered hulls drift, large hulls respond more slowly', () => {
  const row = run(boat('row'), start(), { ...coast, steer: 1 }, 1)
  assert.ok(row.a > 0.4 && row.x === 0 && row.z === 0)
  const motor = run(boat('motor'), start(), left, 3)
  const ship = run(boat('ship'), start(), left, 3)
  assert.ok(motor.v > ship.v * 3 && motor.a > ship.a && motor.drift > 0)
  assert.ok(run(boat('ship'), start(6), coast, 3).v > run(boat('motor'), start(6), coast, 3).v)
  const rev = run(boat('motor'), start(-3), { ...back, steer: 1 }, 1)
  assert.ok(rev.a < 0)
})

test('a sailing reach beats motoring into the wind, with opposite heel on opposite tacks', () => {
  const sail = (angle) => {
    const b = { ...start(), a: WIND + angle, top: 3.9, L: 9.2, W: 3, draft: 0.9 }
    return run(boat('sail'), b, forward, 14)
  }
  const up = sail(0),
    port = sail(-Math.PI / 2),
    starboard = sail(Math.PI / 2)
  assert.ok(up.v > 0.5 && up.aux > 0.99 && up.fill < 0.01)
  assert.ok(port.v > 1.8 * up.v && starboard.v > 1.8 * up.v)
  assert.ok(port.sheet < 0 && port.roll < -0.1 && port.drift > 0)
  assert.ok(starboard.sheet > 0 && starboard.roll > 0.1 && starboard.drift < 0)
  assert.ok(starboard.aux < 0.01)
  const sheet = starboard.sheet
  starboard.a = WIND - Math.PI / 2
  run(boat('sail'), starboard, forward, 1 / 120)
  assert.ok(Math.abs(starboard.sheet - sheet) < 0.04)
  run(boat('sail'), starboard, forward, 2)
  assert.ok(starboard.sheet < 0)
})

test('trains ramp traction and apply the brakes before both ends of a track', () => {
  for (const dir of [-1, 1])
    for (const freight of [false, true]) {
      const g = { s: 170, v: 0, dir, freight }
      run(train, g, forward, 0.1)
      assert.ok(g.v > 0 && g.v < 0.02)
      for (let i = 0; i < 45 * 60; i++) {
        train(g, forward, 1 / 60)
        assert.ok(g.v >= 0, 'braking at a buffer should never engage reverse')
      }
      assert.ok(g.s >= 20 && g.s <= 320)
      assert.ok(Math.abs(g.s - (dir > 0 ? 320 : 20)) < 2 && Math.abs(g.v) < 0.1)
      for (let i = 0; i < 65 * 60; i++) {
        train(g, back, 1 / 60)
        assert.ok(g.v <= 0, 'the train must remain at rest after backing up to a buffer')
      }
      assert.ok(g.s >= 20 && g.s <= 320)
      assert.ok(Math.abs(g.s - (dir > 0 ? 20 : 320)) < 2 && Math.abs(g.v) < 0.1)
    }
})

test('a rider can walk the bike around in a tight spot with the pedals still', () => {
  const b = run(bike(), start(), { ...coast, steer: 1 }, 1)
  assert.ok(b.a > 0.9 && b.v === 0)
  assert.equal(Math.hypot(b.x, b.z), 0)
})

test('coasting with a rudder turned keeps momentum, the stop control holds a boat still', () => {
  for (const kind of ['row', 'motor', 'ship', 'sail']) {
    const b = run(boat(kind), start(), left, 6)
    run(boat(kind), b, coast, 0.45)
    assert.ok(b.v > 0.1 && b.drift > 0)
    run(boat(kind), b, stop, 10)
    const { x, z } = b
    run(boat(kind), b, coast, 1)
    assert.ok(Math.hypot(x - b.x, z - b.z) < 0.001)
  }
})

test('steering and acceleration stay consistent at different simulation rates', () => {
  for (const step of [bike(), boat('row'), boat('motor'), boat('ship'), boat('sail')]) {
    const a = run(step, start(), left, 4, 90)
    const b = run(step, start(), left, 4, 180)
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.15)
    assert.ok(Math.abs(wrap(a.a - b.a)) < 0.02)
    assert.ok(Math.abs(a.v - b.v) < 0.04)
  }
})
