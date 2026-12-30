import { test } from 'node:test'
import assert from 'node:assert/strict'
import { motion, marineStep } from '../src/motion.js'
import { sampleHull, swellBands, swellStrength } from '../src/swell.js'

const coast = { steer: 0, throttle: 0, brake: false }
const turn = { ...coast, throttle: 1, steer: 0.65 }
const start = () => motion(-195, 78, 800, 0.5)
const near = (a, b, eps) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`)

test('hull pressure and moments match an independent grid of water heights', () => {
  const b = Object.assign(start(), { L: 9.2, W: 3, draft: 0.9 })
  const t = 34.21,
    s = Math.sin(b.a),
    c = Math.cos(b.a),
    n = 96
  let height = 0,
    pitch = 0,
    roll = 0,
    uu = 0,
    vv = 0
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const u = ((i + 0.5) / n - 0.5) * b.L * 0.84,
        v = ((j + 0.5) / n - 0.5) * b.W * 0.8
      const x = b.x - s * u + c * v,
        z = b.z - c * u - s * v
      let h = 0
      for (const w of swellBands) h += w.amplitude * Math.sin(w.kx * x + w.kz * z + w.phase - w.omega * t)
      height += h
      pitch += h * u
      roll += h * v
      uu += u * u
      vv += v * v
    }
  const water = sampleHull(b, 'motor', 1, t)
  near(water.height, height / (n * n), 0.00001)
  near(water.pitch, pitch / uu, 0.00001)
  near(water.roll, roll / vv, 0.00001)
})

test('turning a hull around reverses local slopes and preserves the same water height', () => {
  for (const { kx, kz } of swellBands) {
    // Include the removable singularity at zero projected frequency.
    const a = Math.atan2(kx, kz)
    const f = sampleHull(motion(10, 78, 20, a), 'row', 1, 24)
    const r = sampleHull(motion(10, 78, 20, a + Math.PI), 'row', 1, 24)
    near(f.height, r.height, 1e-10)
    near(f.pitch, -r.pitch, 1e-10)
    near(f.roll, -r.roll, 1e-10)
  }
})

test('wind and rain build swell, a long waterline filters it, ice suppresses it', () => {
  const clear = swellStrength(0.89, 0, 0, 0),
    rain = swellStrength(1.47, 1, 0, 0)
  assert.ok(clear < swellStrength(1.25, 0, 0, 0) && clear > swellStrength(0.89, 0, 1, 0))
  assert.equal(swellStrength(1.47, 1, 0, 1), 0)
  function heave(kind, strength) {
    const b = start()
    let y = 0
    for (let i = 0; i < 30 * 90; i++) {
      marineStep(b, coast, 1 / 90, kind, strength, i / 90)
      y += b.bob ** 2
    }
    assert.equal(b.x, -195)
    assert.equal(b.z, 800)
    return Math.sqrt(y / (30 * 90))
  }
  const row = heave('row', rain)
  assert.ok(row > 0.03 && row < 0.08 && row > heave('row', clear) * 1.8)
  assert.ok(row > heave('ship', rain) * 2)
})

test('head seas increase drag and an unpowered turn never creates kinetic energy', () => {
  const head = motion(0, 0, 0, Math.PI / 4, 9)
  const following = motion(0, 0, 0, (-Math.PI * 3) / 4, 9)
  const turning = { ...head }
  for (let i = 0; i < 360; i++) {
    const speed = Math.hypot(turning.v, turning.drift)
    marineStep(turning, { ...coast, steer: 1 }, 1 / 120, 'motor', 1, i / 120)
    assert.ok(Math.hypot(turning.v, turning.drift) <= speed)
    marineStep(head, coast, 1 / 120, 'motor', 1, i / 120)
    marineStep(following, coast, 1 / 120, 'motor', 1, i / 120)
  }
  assert.ok(following.v > head.v && head.v > turning.v)
  for (let i = 0; i < 5 * 120; i++) {
    marineStep(turning, { ...coast, brake: true }, 1 / 120, 'motor', 1, 3 + i / 120)
    assert.ok(turning.v >= 0)
  }
  assert.equal(turning.v, 0)
  assert.equal(turning.drift, 0)
})

test('moving hull response converges across substep rates and settles on flat water', () => {
  for (const kind of ['row', 'motor', 'ship']) {
    function run(hz) {
      const b = start()
      for (let i = 0; i < 5 * hz; i++) marineStep(b, turn, 1 / hz, kind, 1, i / hz)
      return b
    }
    const a = run(90),
      b = run(240)
    near(a.bob, b.bob, 0.002)
    near(a.pitch, b.pitch, 0.001)
    near(a.roll, b.roll, 0.001)
    for (let i = 0; i < 15 * 90; i++) marineStep(a, { ...coast, brake: true }, 1 / 90, kind, 0, 5 + i / 90)
    assert.ok(Math.hypot(a.bob, a.pitch, a.roll) < 0.00001)
  }
})
