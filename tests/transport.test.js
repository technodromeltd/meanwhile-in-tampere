import test from 'node:test'
import assert from 'node:assert/strict'
import { leave } from '../src/leave.js'
import { Driving, under } from '../src/driving.js'
import { Assist } from '../src/assist.js'

// A flat street without a renderer: only what leave() asks the world for.
function place({ rails = null, cars = [], blocked = () => false } = {}) {
  return {
    W: { ground: () => 0 },
    T: { cars },
    rails,
    dry: () => true,
    free: (x, z) => !blocked(x, z),
    way: () => true,
    stand: () => null
  }
}

test('leaving a car does not end on the rails while the other side is free', () => {
  // the car points along -z, the rails lie to its left
  const s = place({ rails: (x) => x < -1 && x > -4 })
  const p = leave(s, 0, 0, 0, 0)
  assert.ok(p[0] > 0.95, 'got out on the rails at ' + p[0])
})

test('the rails are still better than no place at all', () => {
  const s = place({ rails: () => true })
  assert.ok(leave(s, 0, 0, 0, 0))
})

test('nobody gets out in front of a car that is coming', () => {
  const kt = { L: 4.4, W: 1.8 }
  // it drives to the north beside the one that is left, 12 m behind
  const s = place({ cars: [{ e: {}, x: -2.4, z: 12, y: 0, a: 0, v: 9, kt }] })
  assert.ok(leave(s, 0, 0, 0, 0)[0] > 0.95)
  s.T.cars[0].v = 0
  assert.ok(leave(s, 0, 0, 0, 0)[0] < -0.95)
})

test('a point over a bridge is under a road for somebody below, not for somebody on it', () => {
  const W = { ground: (x, z, y) => (y + 1.7 >= 6 ? 6 : 0) }
  assert.equal(under(W, 0, 0, 3, 0), false)
  assert.equal(under(W, 0, 0, 7, 0), true)
  assert.equal(under(W, 0, 0, 7, 6), false)
})

// The camera behind a vehicle on a flat street, with whatever ground() says above it.
function camera(kt, { ground = () => 0, cars = [] } = {}) {
  const car = { x: 0, y: 0, z: 0, a: 0, p: 0, r: 0 },
    S = { car, v: 0, steer: 0, yaw: 0, pitch: -0.285, idle: 5 },
    W = { ground, segs: () => [], house: () => null, inside: () => false },
    d = Object.create(Driving.prototype)
  Object.assign(d, {
    S,
    W,
    crash: { me: { lat: 0 }, T: { cars }, solids: { near: () => 0 } },
    crowd: { cars: { me: { kt } } },
    cy: null,
    px: 0,
    pz: 0,
    ax: 0,
    gp: 0,
    gs: 0
  })
  const cp = { x: 0, y: 0, z: 0, set: (x, y, z) => Object.assign(cp, { x, y, z }) }
  for (let i = 0; i < 240; i++) d.chase(cp, 1 / 60)
  return cp
}
const coach = { name: 'bus', bus: true, L: 12, W: 2.55 }

test('under a bridge the camera stays behind the bus and below the deck', () => {
  const open = camera(coach),
    low = camera(coach, { ground: (x, z, y) => (y + 1.7 >= 5 ? 5 : 0) })
  assert.ok(open.y > 5.5, 'in the open it looks down on the bus: ' + open.y)
  assert.ok(low.y < 4.6, 'through the deck: ' + low.y)
  assert.ok(low.z > 7, 'inside the bus: ' + low.z)
})

test('the camera does not stand inside a bus that follows closely', () => {
  const next = { e: {}, x: 0, y: 0, z: 12, a: 0, v: 0, kt: coach }
  const cp = camera({ name: 'sedan', L: 4.4, W: 1.8 }, { cars: [next] })
  assert.ok(cp.z < 5.9, 'inside the bus behind: ' + cp.z)
})

// The assistant beside things that stand still: a wall along x = 3 (its street runs to the north, + is to the right).
function assistant(wall) {
  const a = new Assist({
    crowd: { cars: { me: { kt: { W: 1.8 } } } },
    traffic: {
      W: { segs: () => wall.map((x) => [x, -50, x, 50, 4]) },
      crash: { solids: { near: () => 0, buf: [], ref: [], D: [] } }
    }
  })
  a.c = { bk: null }
  a.path = { cx: [0], cz: [0], nx: [1], nz: [0], y: [0], shut: [] }
  return a
}

test('the drive assistant keeps its side of the car clear of a wall', () => {
  assert.equal(assistant([3.2]).room(0, 1.6), 0)
  const u = assistant([2.4]).room(0, 1.6)
  assert.ok(u < 0 && 2.4 - (1.6 + u) >= 1.17, 'moved by ' + u)
})

test('the drive assistant knows a gap that is too narrow', () => {
  const a = assistant([-0.5, 0.9, 2.3, 3.7]) // nor beside it: it may pull over by 1.9 m
  a.room(0, 1.6)
  assert.equal(a.path.shut[0], true)
})
