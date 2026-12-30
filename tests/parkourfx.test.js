import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { ParkourFX } from '../src/parkourfx.js'
import { Parkour, walkInput } from '../src/parkour.js'
import { ParkourMap } from '../src/parkourmap.js'
import { boundPath } from '../src/parkourholds.js'

const wall = { x: 0, z: 0, nx: 0, nz: 1, top: 10 }
const grip = new Vector3(0, 3.94, 0.17)
function fixture(hz = 60) {
  const S = {
    mode: 'walk',
    cam: 1,
    yaw: 0,
    pitch: -0.23,
    p: new Vector3(0, 2, 0.56),
    speed: 0,
    play: true,
    on: false,
    vy: 0,
    snow: 0,
    td: 3.25
  }
  const W = { height: () => 0, ground: () => 0, inside: (x, z, y) => z < 0 && y < wall.top }
  const steps = [],
    palms = []
  const fx = new ParkourFX({
    S,
    W,
    sound: {
      step(snow, where) {
        steps.push({ snow, ...where })
      }
    }
  })
  fx.contact = (...args) => palms.push(args)
  const camera = new PerspectiveCamera(62, 16 / 9, 0.2, 16000)
  const frame = (dt = 1 / hz) => {
    const cp = camera.position,
      old = fx.yaw
    cp.copy(S.p).add(new Vector3(0.45, 1.72, 3.25))
    const roll = fx.update(cp, dt)
    assert.equal(roll, 0)
    assert.ok(Number.isFinite(cp.length()))
    assert.ok(Math.abs(fx.yaw - old) <= 2.05 * dt + 0.001)
    assert.ok(!W.inside(cp.x, cp.z, cp.y))
    camera.rotation.set(S.pitch + fx.pitch, S.yaw + fx.yaw, roll, 'YXZ')
    camera.updateMatrixWorld()
  }
  return { S, W, fx, steps, palms, frame, camera }
}

test('wall framing leaves the feet, hands and a two metre higher grip visible during takeoff', () => {
  for (const hz of [30, 60, 144]) {
    const { S, fx, frame, camera, palms } = fixture(hz)
    S.parkour = { kind: 'hang', phase: 1, wall, grip }
    for (let i = 0; i < hz; i++) frame()
    assert.ok(fx.yaw > 0.4 && fx.yaw < 0.43)
    const next = grip.clone().add(new Vector3(0, 2, 0))
    const visible = (point) => {
      const { x, y, z } = point.clone().project(camera)
      assert.ok(Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 0.96)
    }
    visible(S.p)
    visible(grip)
    visible(next)
    const m = (S.parkour = {
      kind: 'bound',
      wall,
      duration: 0.72,
      grip: next,
      source: grip,
      style: 'up',
      from: S.p.clone(),
      to: new Vector3(0, 4, 0.56),
      arc: 0.14
    })
    for (let i = 0; i < hz * m.duration; i++) {
      m.phase = i / hz / m.duration
      m.travel = boundPath(m, m.phase, S.p)
      frame()
      visible(next)
    }
    S.parkour = { kind: 'hang', phase: 0, grip: next, wall, caught: true }
    frame()
    assert.equal(palms.length, 1)
    assert.equal(S.yaw, 0)
    assert.equal(S.pitch, -0.23)
  }
})

test('camera chooses open shoulder beside a perpendicular wall and still respects manual look', () => {
  const { S, W, fx, frame } = fixture()
  W.inside = (x, z) => x > 1 || z < 0
  S.parkour = { kind: 'hang', phase: 1, wall, grip }
  for (let i = 0; i < 60; i++) frame()
  assert.ok(fx.yaw < -0.4 && fx.distance > 3.5)
  S.yaw = 0.24
  const bias = fx.yaw
  for (let i = 0; i < 60; i++) frame()
  assert.ok(Math.abs(fx.yaw - bias) < 0.01)
})

test('lowering over an edge and pulling back up keep the camera clear at different frame rates', () => {
  for (const hz of [30, 60, 144]) {
    const { S, W, fx, frame, camera } = fixture(hz)
    Object.assign(W, { meta: { coll: [[10, -25, -25, 25, -25, 25, 0, -25, 0]] }, open: () => true, collide() {} })
    const map = (fx.roofs = new ParkourMap(W))
    W.inside = (x, z, y) => map.index.house(x, z, y)
    S.p.set(0, 10, -0.27)
    S.on = true
    S.yaw = Math.PI
    const game = new Parkour({ S, W, map, solid: W.ground, solids: { near: () => 0 }, body() {}, outer: { hold() {} } })
    for (let i = 0; i < hz * 4; i++) {
      game.step(1 / hz, walkInput(S.yaw, i < hz ? { ControlLeft: true } : { Space: true }, {}))
      const previous = camera.position.clone()
      frame()
      if (i) assert.ok(camera.position.distanceTo(previous) * hz < 18)
      assert.ok(camera.position.distanceTo(S.p) > 3.6)
      assert.equal(S.yaw, Math.PI)
      if (i === hz - 1) assert.equal(S.parkour.kind, 'hang')
    }
    assert.equal(S.p.y, 10)
    assert.equal(fx.yaw, 0)
  }
})

test('contact events follow the animated phase and survive a skipped catch frame', () => {
  const { S, frame, steps, palms } = fixture()
  S.cam = 0
  S.snow = 1
  const move = (props, phases) => {
    S.parkour = props
    for (const phase of phases) {
      props.phase = phase
      frame()
    }
  }
  move({ kind: 'bound', style: 'plant', wall, grip }, [0, 0.17, 0.2, 0.22, 0.85])
  assert.equal(steps.length, 1)
  assert.equal(palms.length, 0)
  move({ kind: 'hang', caught: true, wall, grip }, [0, 0.1, 0.5])
  assert.equal(palms.length, 1)
  move(
    { kind: 'wallrun', speed: 6.5, side: -1 },
    Array.from({ length: 60 }, (_, i) => i / 60)
  )
  assert.equal(steps.length, 5)
  assert.deepEqual(
    steps.map((s) => s.snow),
    [1, 0, 0, 0, 0]
  )
  move({ kind: 'land', impact: 7 }, [0.12, 0.2, 0.4])
  assert.equal(steps.length, 6)
  assert.equal(steps.at(-1).snow, 1)
})

test('pause, first person, reduced motion and reset do not add camera offsets or extra contacts', () => {
  const { S, fx, frame, camera, palms } = fixture()
  fx.reduced = { matches: true }
  S.parkour = { kind: 'hang', caught: true, phase: 0.5, wall, grip }
  frame(0)
  assert.equal(palms.length, 0)
  frame()
  const at = camera.position.clone()
  for (let i = 0; i < 10; i++) frame(0)
  assert.ok(at.equals(camera.position))
  assert.equal(fx.pitch, 0)
  assert.equal(fx.yaw, 0)
  S.cam = 0
  frame()
  assert.equal(camera.position.z, S.p.z + 3.25)
  assert.equal(palms.length, 1)
  S.mode = 'drive'
  frame()
  assert.equal(fx.move, null)
  assert.equal(fx.wall, null)
})

test('controls appear only after idling on a hold, once per situation', () => {
  const { S, fx, frame } = fixture()
  const original = globalThis.document
  const classes = new Set()
  const hud = { append() {} }
  globalThis.document = {
    getElementById: () => hud,
    head: hud,
    createElement: () => ({
      classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) }
    })
  }
  try {
    const run = (n) => {
      for (let i = 0; i < n; i++) frame()
    }
    S.parkour = { kind: 'hang', phase: 1, grip, wall }
    run(60)
    assert.equal(fx.caption, undefined)
    run(45)
    assert.ok(classes.has('on') && fx.caption.textContent.includes('shimmy'))
    S.parkour.shimmy = 1
    frame()
    assert.ok(!classes.has('on'))
    S.parkour.shimmy = 0
    run(120)
    assert.ok(!classes.has('on'))
    S.parkour.stalled = true
    run(48)
    assert.ok(classes.has('on') && fx.caption.textContent.includes('sideways'))
    run(240)
    assert.ok(!classes.has('on'))
  } finally {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  }
})
