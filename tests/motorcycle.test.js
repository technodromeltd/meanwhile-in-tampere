import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, MeshStandardMaterial, Vector3 } from 'three'
import { barAngle, steeringPivot, steeringAxis, motorcycleFit, fits } from '../src/cyclefit.js'
import { motorcycle, parkedMotorcycle } from '../src/motorcycle.js'
import { motion, cycleStep, wrap } from '../src/motion.js'
import { saddlePitch, saddleFov, riderEye } from '../src/cycleview.js'

const go = { throttle: 1, steer: 0, brake: false }
const coast = { ...go, throttle: 0 }
const brake = { ...coast, brake: true }
const start = (v = 0) => ({ ...motion(0, 0, 0, 0, v), fit: motorcycleFit })
function drive(b, k, time, grip = 0.88, hz = 120) {
  for (let i = 0; i < Math.round(time * hz); i++) cycleStep(b, k, 1 / hz, 0, grip, false)
  return b
}
test('motorcycle drives the wheel independently of the pegs and shifts under load', () => {
  const b = start()
  const gears = new Set()
  for (let i = 0; i < 1200; i++) {
    drive(b, go, 1 / 120)
    gears.add(b.gear)
    assert.ok(b.rpm >= 1350 && b.rpm < 10000)
    assert.ok(Math.abs(wrap(b.distance / b.fit.radius - b.wheel)) < 1e-8)
  }
  assert.deepEqual([...gears], [1, 2, 3, 4, 5])
  assert.equal(b.phase, 0)
  assert.ok(b.v > 27 && b.v < 36)
  const speed = b.v
  drive(b, coast, 1.5)
  assert.ok(b.v < speed - 1 && b.v > speed * 0.7)
  drive(b, brake, 6)
  assert.equal(b.v, 0)
  assert.equal(b.gear, 1)
  assert.ok(b.plant > 0.99 && b.rpm < 1360)
  drive(b, { ...coast, throttle: -1 }, 2)
  assert.ok(b.v < 0 && b.v >= -1.05 && b.plant > 0.99)
})
test('steering a parked motorcycle only moves its bars until the tyres roll', () => {
  const b = drive(start(), { ...coast, steer: 1 }, 1)
  assert.ok(b.steer > 0.5)
  assert.deepEqual([b.a, b.roll, b.x, b.z, b.v], [0, 0, 0, 0, 0])
  drive(b, { ...go, steer: 1 }, 0.65)
  assert.ok(b.a > 0 && b.roll > 0 && b.v > 1)
})

test('grips sweep fore and aft at road speed, unwind, and stay inside the steering stops', () => {
  const fit = motorcycleFit,
    pivot = steeringPivot(fit, new Vector3()),
    axis = steeringAxis(fit, new Vector3())
  for (const s of [-1, 1]) {
    const b = drive(start(16), { ...coast, steer: s }, 0.85)
    const angle = barAngle(b)
    const [x, y, z] = fit.grip
    const grip = (side) => new Vector3(side * x, y, z).sub(pivot).applyAxisAngle(axis, angle).add(pivot)
    assert.ok(grip(s).z < z - 0.03 && grip(-s).z > z + 0.03)
    assert.ok(s * angle < 0.22 && s * angle > s * b.steer)
    assert.ok(Math.abs((fit.front - fit.rear) * b.yawRate - b.v * Math.tan(b.steer)) < 1e-8)
    drive(b, coast, 1.5)
    assert.ok(Math.abs(barAngle(b)) < 0.001)
    const parked = drive(start(), { ...coast, steer: s }, 1)
    assert.ok(s * barAngle(parked) > 0.55 && s * barAngle(parked) <= 0.61)
  }
})

test('bicycle downstrokes rock the frame without steering and settle on coasting', () => {
  for (const fit of Object.values(fits)) {
    const b = { ...start(4), fit, phase: 0.22, power: 1 }
    drive(b, go, 0.02)
    assert.ok(b.rock < -0.01)
    b.phase = 0.72
    drive(b, go, 0.02)
    assert.ok(b.rock > 0.01)
    drive(b, coast, 1)
    assert.ok(Math.abs(b.rock) < 0.00001)
    assert.equal(b.a, 0)
    assert.equal(b.x, 0)
  }
})

test('braking compresses the fork and unloads the rear with less authority on snow', () => {
  const b = drive(start(), go, 2)
  assert.ok(b.fork < 0 && b.shock > 0)
  const snow = drive({ ...b }, brake, 0.45, 0.32)
  drive(b, brake, 0.45)
  assert.ok(b.fork > 0.04 && b.shock < 0)
  assert.ok(snow.v > b.v && snow.fork < b.fork)
  drive(b, brake, 2)
  assert.ok(Math.abs(b.fork) + Math.abs(b.shock) < 0.001)
})
test('countersteer precedes the bank, which matches cornering force across frame rates', () => {
  const left = { ...coast, steer: 1 }
  for (const hz of [90, 120, 180]) {
    const b = drive(start(16), left, 1 / hz, 0.88, hz)
    assert.ok(b.roll > 0 && b.steer < 0)
    drive(b, left, 1.1, 0.88, hz)
    assert.ok(b.roll > 0.5 && b.roll < 0.63 && b.steer > 0)
    assert.ok(Math.abs(9.81 * Math.tan(b.roll) - b.v * b.yawRate) < 0.02)
    drive(b, { ...left, steer: -1 }, 1 / hz, 0.88, hz)
    assert.ok(b.roll > 0.5)
    drive(b, coast, 1.1, 0.88, hz)
    assert.ok(Math.abs(b.roll) < 0.001)
  }
})
test('motorcycle wheels follow the suspension and parked bounds cover both contact patches', () => {
  const b = drive(start(12), brake, 0.45)
  const root = new Group(),
    fork = new Group(),
    material = new MeshStandardMaterial()
  const spin = motorcycle(root, fork, material, b)
  spin.draw(b)
  const { radius, front, rear } = b.fit
  root.add(fork)
  root.position.y = -(b.fork + b.shock) / 2
  root.rotation.x = Math.atan2(b.fork - b.shock, front - rear)
  for (const wheel of [root.getObjectByName('Rear wheel'), fork.getObjectByName('Front wheel')]) {
    const c = wheel.getWorldPosition(new Vector3())
    assert.ok(Math.abs(c.y - radius) < 0.003)
  }
  const g = parkedMotorcycle()
  g.computeBoundingBox()
  assert.ok(Math.abs(g.boundingBox.min.y) < 0.002)
  assert.ok(g.boundingBox.max.z >= front + radius - 0.002 && g.boundingBox.min.z <= rear - radius + 0.002)
})
test('the saddle view keeps grips inside a wide and narrow screen and settles completely at rest', () => {
  for (const fit of [motorcycleFit, ...Object.values(fits)]) {
    const b = { ...start(), fit }
    const eye = riderEye(b, new Vector3())
    for (const aspect of [16 / 9, 9 / 16]) {
      const fov = (saddleFov(b, aspect) * Math.PI) / 180
      const grip = new Vector3(fit.x + fit.grip[0], fit.grip[1], fit.grip[2]).sub(eye)
      const depth = grip.z * Math.cos(saddlePitch(b)) + grip.y * Math.sin(saddlePitch(b))
      assert.ok(grip.x / depth < aspect * Math.tan(fov / 2))
      const tilt = Math.atan2(grip.y, grip.z) - saddlePitch(b)
      assert.ok(tilt < 0 && tilt > -fov / 2)
    }
    drive(b, coast, 2)
    assert.ok(eye.distanceTo(riderEye(b, new Vector3())) < 0.0001)
  }
})
