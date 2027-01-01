import test from 'node:test'
import assert from 'node:assert/strict'
import { World, spin } from '../src/moments/bus/physics.js'
import { Saloon, Street, FLOOR, SIDE, FRONT, ROOF } from '../src/moments/bus/saloon.js'
import { JOINTS, person, upright } from '../src/moments/bus/body.js'
import { Bill, euros, label, MOST, PLACES, THINGS, WINDOW } from '../src/moments/bus/cargo.js'
import { OWNERS } from '../src/moments/bus/cast.js'

const REST = { ax: 0, ay: -9.81, az: 0 },
  // the bus brakes: everything is pulled ahead, which is -z
  brake = (a) => ({ ax: 0, ay: -9.81, az: -a }),
  box = (x, y, z, r) =>
    [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [a * (x - r), b * (y - r), c * (z - r), r]))),
  run = (W, t, pull = REST, each) => {
    for (let i = 0; i < t * 60; i++) {
      W.step(1 / 60, pull)
      each?.(W.out)
    }
  },
  fine = (W) => W.bodies.every((b) => b.at.every((i) => Number.isFinite(W.x[i] + W.y[i] + W.z[i])))

test('a box falls on the floor, lies still and sleeps', () => {
  const W = new World(new Saloon()),
    b = W.add(box(0.15, 0.1, 0.2, 0.04), { at: [0, 1, 0], m: 5 })
  let hard = 0
  run(W, 2, REST, (out) => out.forEach((e) => (hard = Math.max(hard, e.v))))
  assert.ok(Math.abs(b.c[1] - FLOOR - 0.1) < 0.02, 'height ' + b.c[1])
  assert.ok(Math.hypot(b.c[0], b.c[2]) < 0.05)
  assert.ok(b.sleep)
  assert.ok(hard > 2.5 && hard < 4, 'it hits with the speed of its fall: ' + hard)
})
test('a soft driver moves nothing, a hard one sends it to the front', () => {
  const ride = (a, t) => {
    const W = new World(new Saloon()),
      b = W.add(box(0.15, 0.1, 0.2, 0.04), { at: [0.05, FLOOR + 0.1, 2], m: 5, mu: 0.45 })
    run(W, 0.5)
    run(W, t, brake(a))
    return b.c[2]
  }
  assert.ok(Math.abs(ride(2, 2) - 2) < 0.06, 'friction holds it')
  assert.ok(ride(9, 1.5) < -1)
})
test('things stay in the bus: on the floor, under the roof, between the walls', () => {
  const W = new World(new Saloon())
  for (let i = 0; i < 90; i++)
    W.add([[0, 0, 0, 0.035]], {
      at: [(i % 9) * 0.1 - 0.4, 1 + (i % 7) * 0.1, (i % 11) * 0.1 - 2],
      m: 0.05,
      bounce: 0.6
    })
  W.add(box(0.2, 0.2, 0.2, 0.05), { at: [0, 1, 1], m: 9 })
  for (const p of [brake(14), { ax: 16, ay: -9.8, az: 4, w: 0.6 }, { ax: -18, ay: -4, az: 12, dw: 2 }, REST])
    run(W, 1.2, p)
  assert.ok(fine(W))
  for (const b of W.bodies)
    for (const i of b.at) {
      assert.ok(W.y[i] > FLOOR - 0.02 && W.y[i] < ROOF + 0.02, 'y ' + W.y[i])
      assert.ok(Math.abs(W.x[i]) < SIDE + 0.02, 'x ' + W.x[i])
      assert.ok(W.z[i] > FRONT - 0.03 && W.z[i] < 6.6, 'z ' + W.z[i])
    }
})
test('a balloon hangs under the roof and leans into the brake, the wrong way round', () => {
  const W = new World(new Saloon()),
    b = W.add([[0, 0, 0, 0.14]], { at: [0, 1.4, 0], m: 0.01, lift: 1.6, drag: 2.5 })
  run(W, 2)
  assert.ok(b.c[1] > ROOF - 0.2)
  const z = b.c[2]
  run(W, 1, brake(5))
  assert.ok(b.c[2] > z + 0.1, 'to the back when everybody falls ahead')
})
test('what is thrown at a broken window goes out, at a whole one it does not', () => {
  for (const open of [false, true]) {
    const S = new Saloon(),
      W = new World(S)
    const w = S.at(1, -3.2, 1.7)
    assert.equal(w.name, 'window')
    w.open = open
    const b = W.add(box(0.1, 0.1, 0.1, 0.04), { at: [0.5, 1.6, -3.2], m: 2, v: [9, 1, 0] })
    let glass = 0
    run(W, 0.4, REST, (out) => out.forEach((e) => e.to === w && (glass = e.v)))
    assert.equal(b.c[0] > SIDE + 0.1, open)
    assert.equal(glass > 5, !open)
  }
})
test('whoever falls keeps his bones, and ends up on the floor', () => {
  const W = new World(new Saloon()),
    at = upright(1.75)
  for (const k of JOINTS) at[k] = [at[k][0], at[k][1] + FLOOR, at[k][2]]
  const b = person(W, at),
    far = (i, j) => Math.hypot(W.x[i] - W.x[j], W.y[i] - W.y[j], W.z[i] - W.z[j]),
    bones = b.links.filter((l) => !l[4])
  let worst = 0
  run(W, 2.5, brake(8), () => {
    for (const [i, j, l] of bones) worst = Math.max(worst, Math.abs(far(i, j) - l) / l)
  })
  run(W, 2)
  assert.ok(fine(W))
  assert.ok(worst < 0.3, 'bones give way by ' + worst)
  const y = b.at.map((i) => W.y[i] - FLOOR)
  assert.ok(Math.max(...y) < 1.3, 'nobody stands after that: ' + Math.max(...y))
  assert.ok(b.c[2] < -1, 'he went ahead: ' + b.c[2])
})
test('on the street it lies on the ground', () => {
  const W = new World(new Street((x) => 50 + x * 0.01)),
    b = W.add(box(0.1, 0.1, 0.1, 0.04), { at: [300, 54, 200], v: [6, 0, -4], m: 3 })
  run(W, 3)
  assert.ok(Math.abs(b.c[1] - 50 - b.c[0] * 0.01 - 0.1) < 0.03)
  assert.ok(b.c[0] > 300.5)
})
test('a turn of a quaternion is the turn that was asked for', () => {
  const q = [0, 0, 0, 1]
  for (let i = 0; i < 90; i++) spin(q, 0, Math.PI / 180, 0)
  assert.ok(Math.abs(q[1] - Math.SQRT1_2) < 1e-6 && Math.abs(q[3] - Math.SQRT1_2) < 1e-6)
})
test('everything that comes on board stands by itself, and what it turns into fits in the room made for it', () => {
  for (const [kind, d] of Object.entries(THINGS)) {
    const W = new World(new Saloon()),
      b = W.add(d.balls, { m: d.m, mu: d.mu, at: [0, FLOOR, 0] })
    assert.ok(b, kind)
    if (d.lift) continue
    run(W, 1.5)
    assert.ok(fine(W) && b.c[1] < 1.2, kind + ' stays on the floor: ' + b.c[1])
    for (const [into] of d.into || []) assert.ok(THINGS[into], kind + ' > ' + into)
    for (const [bit, n] of d.bits || []) assert.ok(THINGS[bit] && n <= (MOST[bit] || 12), kind + ' > ' + bit)
  }
  for (const [kind, o] of Object.entries(OWNERS)) {
    assert.ok(o.place in PLACES, kind + ' has a place')
    assert.ok(kind === 'balloons' || THINGS[kind], kind)
  }
})
test('a wedding cake survives a soft driver on the floor of the bus and not a fall out of the hands', () => {
  const W = new World(new Saloon()),
    d = THINGS.wedding,
    b = W.add(d.balls, { m: d.m, mu: d.mu, at: [0, FLOOR, 1] }),
    hardest = (t, pull) => {
      let v = 0
      run(W, t, pull, (out) => out.forEach((e) => (v = Math.max(v, e.v))))
      return v
    }
  run(W, 0.5)
  const z = b.c[2]
  assert.ok(hardest(2, brake(2.2)) < d.snap)
  assert.ok(Math.abs(b.c[2] - z) < 0.03)
  W.remove(b)
  W.add(d.balls, { m: d.m, mu: d.mu, at: [0, FLOOR + 0.8, 1] })
  assert.ok(hardest(1, REST) > d.snap)
})
test('the bill adds up, the dearest first, and its rank follows the sum', () => {
  const b = new Bill(),
    clean = b.rank
  assert.equal(b.sum, 0)
  for (let i = 0; i < 20; i++) b.add('egg', 'eggs', 0.5)
  b.add('window', 'windows', WINDOW.price)
  b.add('window', 'windows', WINDOW.price)
  assert.equal(b.sum, 1250)
  assert.deepEqual(
    b.top.map((o) => [o.key, o.n, o.sum]),
    [
      ['window', 2, 1240],
      ['egg', 20, 10]
    ]
  )
  assert.notEqual(b.rank, clean)
  assert.match(label(b.top[1]), /^20 /)
  assert.notEqual(label({ name: WINDOW.name, n: 1 }), label({ name: WINDOW.name, n: 2 }).replace('2 ', ''))
  assert.match(euros(0.5), /^0[.,]50 €$/)
  assert.match(euros(1250), /^1\D?250 €$/)
})
