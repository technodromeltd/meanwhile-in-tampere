import { test } from 'node:test'
import assert from 'node:assert/strict'
import { StartPage, mobileStart } from '../src/startpage.js'
import { Drone, flightStick, sticks, pilotSpot } from '../src/drone.js'
import { startView, viewLink } from '../src/viewlink.js'
import { cityHour } from '../src/clock.js'
import { cloudProjection } from '../src/cloudshade.js'
import { Vector3, Vector4 } from 'three'

function scene(w = {}, roof = null) {
  const S = { p: new Vector3(0, 80, 0), speed: 0, yaw: 0, pitch: 0, mode: 'walk' }
  const drone = new Drone(
    {
      water: () => -100,
      ground: () => 80,
      inside: () => false,
      collide() {},
      ...w
    },
    { roof: () => roof },
    { hold() {} }
  )
  drone.launch(S)
  function run(seconds, k = {}, hz = 60) {
    for (let i = 0; i < Math.round(seconds * hz); i++) drone.step(S, sticks(k, {}), 1 / hz)
  }
  return { S, d: drone, run }
}

test('camera drone lifts smoothly, tips to accelerate, counter-tilts to brake and hovers', () => {
  const { S, d, run } = scene()
  assert.equal(d.home.y, 80)
  assert.equal(S.p.y, 81.68)
  assert.equal(d.acro, null)
  run(0.5, { KeyW: true })
  assert.ok(Math.abs(S.p.y - 81.94) < 0.001)
  assert.equal(d.angle(S.pitch), 0)
  assert.ok(d.pitch < -0.3 && d.speed > 2 && d.speed < 6)
  run(2.5, { KeyW: true })
  assert.ok(Math.abs(d.speed - 8) < 0.1)
  const z = S.p.z
  run(0.35)
  assert.ok(d.pitch > 0.3 && S.p.z < z - 1)
  run(3)
  assert.ok(d.speed < 0.01 && Math.abs(d.pitch) < 0.01)
  assert.ok(Math.abs(S.p.y - 82.2) < 1e-8)
})

test('the airframe banks but the lens holds level at the selected tilt and focal length', () => {
  const { S, d, run } = scene()
  S.pitch = -1.3
  run(2, { KeyW: true })
  S.yaw = -Math.PI / 2
  run(0.25, { KeyW: true })
  assert.ok(d.roll < -0.1 && d.vz < -4 && d.vx > 0)
  assert.equal(d.bank, 0)
  assert.ok(Math.abs(d.angle(S.pitch) + 1.3) < 0.0001)
  assert.ok(Math.abs(d.fov - 60) < 0.001)
  run(3, { KeyW: true })
  assert.ok(d.vx > 7.8 && Math.abs(d.vz) < 0.05)
  assert.ok(Math.abs(S.p.y - 82.2) < 1e-8)
  assert.equal(d.readout()[2], 'E 090°')
})

test('keyboard, touch and analog controls keep diagonal thrust bounded', () => {
  const k = sticks({ KeyW: true, KeyA: true }, {})
  assert.ok(Math.abs(Math.hypot(k.r, k.f) - 1) < 1e-8)
  const touch = sticks({ KeyW: true, KeyC: true }, { touch: true, x: 0.2, y: -0.5 })
  assert.deepEqual([touch.f, touch.r, touch.up], [0.5, 0.2, -1])
  const pad = sticks({}, { pad: 'Y', x: -0.8, y: 0.2, th: -0.6 })
  assert.deepEqual([pad.f, pad.r, pad.up], [-0.2, -0.8, -0.6])
})

test('substeps keep a boosted run consistent at 20 and 120 fps', () => {
  const flight = (hz) => {
    const { S, d, run } = scene()
    run(3, { KeyW: true, KeyD: true, ShiftLeft: true, Space: true }, hz)
    assert.ok(d.speed > 21)
    run(1, {}, hz)
    return S.p
  }
  assert.ok(flight(20).distanceTo(flight(120)) < 0.27)
})

test('cannot tunnel through a wall at boost speed or descend into a roof', () => {
  const { S, d, run } = scene({ inside: (_, z) => z < -8 && z > -8.45 }, { y: 88 })
  run(3, { KeyW: true, ShiftLeft: true }, 20)
  assert.ok(S.p.z >= -8 && S.p.z < -7.7)
  assert.ok(Math.abs(d.vz) < 0.01)
  S.p.set(0, 95, -8.2)
  d.reset(0)
  run(3, { KeyC: true })
  assert.ok(S.p.y >= 88.31 && S.p.y < 88.4)
  assert.equal(d.vy, 0)
})

test('a flight below a bridge stays over the water, not on the deck', () => {
  const { S, run } = scene({ water: () => 81, ground: (x, z, y) => (y > 86 ? 88 : 74) })
  run(2, { ControlLeft: true, KeyA: true })
  assert.ok(S.p.y > 81.29 && S.p.y < 81.4)
  assert.ok(S.p.x < -5)
})

test('a shared shot stays still until flight input, then the horizon levels without losing zoom', () => {
  const { S, d, run } = scene()
  d.reset(0, { roll: 0.34, yaw: 0, pitch: 0, fov: 36 })
  run(1)
  assert.equal(d.fov, 36)
  assert.equal(d.bank, 0.34)
  run(0.6, { Space: true })
  assert.ok(Math.abs(d.fov - 36) < 0.001 && d.bank < 0.01)
})

test('zoom gestures on extra-wide or telephoto shared views never reverse direction', () => {
  for (const [fov, direction] of [
    [90, -1],
    [6, 1]
  ]) {
    const { S, d, run } = scene()
    d.reset(0, { roll: 0, yaw: 0, pitch: 0, fov })
    d.adjustLens(direction)
    run(1)
    assert.equal(d.fov, fov)
    d.adjustLens(-direction)
    run(1)
    assert.ok((d.fov - fov) * direction > 0)
    assert.equal(S.p.z, 0)
  }
})

test('photo links round-trip without quality, debug or automatic start parameters', () => {
  const camera = { position: { x: -123.456, y: 110.021, z: 8.361 }, rotation: { x: -0.7, y: 1.24, z: 0.6 }, fov: 48.33 }
  const S = { hour: 21.12345, frost: true, snow: false, weather: 2 }
  const url = new URL(viewLink('https://example.org/city/?q=low&auto&physics=drive#test', S, camera))
  assert.equal(url.pathname, '/city/')
  const q = url.searchParams
  for (const k of ['q', 'auto', 'physics', 'winter']) assert.ok(!q.has(k))
  assert.equal(q.get('frost'), '1')
  assert.equal(q.get('w'), '2')
  assert.equal(+q.get('h'), S.hour)
  assert.deepEqual(startView(q), { x: -123.456, y: 110.021, z: 8.361, yaw: 1.24, pitch: -0.7, roll: 0.6, fov: 48.33 })
  const entrance = new URL(viewLink(url, S, camera, { x: 3, z: 5, yaw: 0.3 })).searchParams
  assert.ok(!entrance.has('y') && !entrance.has('view') && +entrance.get('x') === 3)
})

test('out-of-world or malformed URLs cannot poison camera or time', () => {
  const q = new URLSearchParams('view=1&x=NaN&z=2&y=Infinity&pitch=7&yaw=no&h=25&w=3')
  assert.equal(startView(q), null)
  for (const key of ['x', 'z', 'y', 'pitch', 'yaw', 'h', 'w']) assert.equal(q.has(key), false)
})

test('ten minutes per city hour, rollover at midnight, no clock movement in a photo', () => {
  assert.equal(cityHour(10, 600), 11)
  assert.equal(cityHour(23.5, 360), 24.1 - 24)
  assert.equal(cityHour(3.75, 0), 3.75)
})

test('cloud shadows follow the sun, freeze with city time, and fade out at night or in rain', () => {
  const dir = new Vector3(-0.5, 0.5, 0.6),
    out = new Vector4()
  cloudProjection(out, dir, 0.72, 12)
  assert.equal(out.x, -1)
  assert.equal(out.y, 1.2)
  assert.ok(out.w > 0.3)
  const z = out.z
  cloudProjection(out, dir, 0.97, 12)
  assert.equal(out.z, z)
  assert.equal(out.w, 0)
  dir.y = -0.2
  cloudProjection(out, dir, 0.5, 13)
  assert.equal(out.w, 0)
  assert.ok(out.z > z)
})

test('exiting an aerial link avoids roof gaps, lakes and walls facing the visitor', () => {
  const W = { ground: () => 80, water: (x) => (x < 0 ? 81 : -99), inside: (x, z) => x < 3 && z < -1 }
  const solids = { free: (x) => Math.abs(x) > 0.85 }
  const net = {
    e: [-3, 2, 6, 8].map((x) => ({
      L: 16,
      p: [
        [x, -8],
        [x, 8]
      ]
    }))
  }
  assert.deepEqual(pilotSpot(W, net, solids, { x: 0, z: 0 }, 0), [6, 0])
  assert.deepEqual(pilotSpot(W, net, solids, { x: 11, z: 3 }, 0), [11, 3])
})

test('acro throttle drives body-axis thrust and cutting power causes a dive', () => {
  const { S, d, run } = scene()
  S.p.y = 182
  d.toggleAcro(S)
  run(0.5)
  assert.equal(S.p.y, 182)
  run(0.3, { KeyW: true })
  run(0.5)
  assert.ok(d.vz < -3 && S.pitch < -0.5)
  const fall = d.vy,
    angle = S.pitch
  run(0.5, { KeyC: true })
  assert.ok(d.vy < fall - 3)
  assert.ok(Math.abs(S.pitch - angle) < 0.001, 'stick release holds attitude')
  d.toggleAcro(S)
  run(3)
  assert.ok(d.speed < 0.05 && Math.abs(d.bank) < 0.02)
  assert.ok(Math.abs(d.angle(S.pitch)) < 1e-6)
})

test('inverted flight accelerates downwards, completes a roll, then recovers', () => {
  const { S, d, run } = scene()
  S.p.y = 260
  d.toggleAcro(S)
  run(0.8, { KeyD: true }, 100)
  run(0.3)
  assert.ok(Math.abs(d.bank) > 3.05)
  const before = d.vy
  run(0.35, { Space: true })
  assert.ok(d.vy < before - 4)
  run(0.8, { KeyD: true }, 100)
  run(0.3)
  assert.ok(Math.abs(d.bank) < 0.04)
  assert.ok(Math.abs(d.acro.body.length() - 1) < 1e-10)
  d.toggleAcro(S)
  run(5)
  assert.ok(d.speed < 0.02)
})

test('Mode 2 maps left to yaw and throttle, right to pitch and roll', () => {
  const cmd = sticks({}, { pad: 'Y', acro: { l: [-1, -0.5], r: [1, -1] } })
  assert.deepEqual([cmd.yaw, cmd.up, cmd.f, cmd.r], [1, 0.5, 1, 1])
})

test('gimbal eases through a pan, has a nadir preset and a level reset, and never changes height', () => {
  const { S, d, run } = scene()
  run(1)
  const pos = S.p.clone()
  d.look(S, 200, 400)
  assert.equal(d.yaw, 0)
  assert.equal(d.gimbal, 0)
  run(0.1)
  assert.ok(d.yaw < 0 && d.yaw > S.yaw)
  assert.ok(d.gimbal < 0 && d.gimbal > S.pitch)
  run(1)
  assert.ok(Math.abs(d.gimbal + 0.84) < 0.0001)
  d.look(S, 0, -9000)
  assert.ok(Math.abs((S.pitch * 180) / Math.PI - 35) < 0.001)
  d.aimDown(S)
  run(2)
  assert.ok(Math.abs(d.gimbal + Math.PI / 2) < 0.0001)
  d.aimDown(S)
  run(2)
  assert.ok(Math.abs(d.gimbal) < 0.0001)
  assert.deepEqual(S.p, pos)
})

test('camera zoom is smooth, magnifies by focal length and slows panning at telephoto', () => {
  const { S, d, run } = scene()
  d.adjustLens(20)
  run(0.25)
  assert.ok(d.zoom > 1 && d.zoom <= 2 + 1e-8)
  run(2, { KeyW: true, ShiftLeft: true })
  assert.ok(Math.abs(d.zoom - 6) < 0.001)
  assert.ok(Math.abs(Math.tan(Math.PI / 6) / Math.tan((d.fov * Math.PI) / 360) - 6) < 0.001)
  d.look(S, 600, 0)
  assert.ok(Math.abs(S.yaw + 0.21) < 0.0001)
  d.adjustLens(-40)
  run(3)
  assert.ok(Math.abs(d.fov - 60) < 0.001)
})

test('course lock holds forward on a northbound pass while the camera pans east', () => {
  const { S, d, run } = scene()
  assert.equal(d.lockCourse(), true)
  S.yaw = -Math.PI / 2
  run(3, { KeyW: true })
  assert.ok(Math.abs(S.p.x) < 1e-8 && d.vz < -7.9)
  assert.equal(d.readout()[2], 'E 090°')
  assert.equal(d.lockCourse(), false)
  run(4, { KeyW: true })
  assert.ok(d.vx > 7.9 && Math.abs(d.vz) < 0.05)
})

test('the camera takes the short way across north and stops climbing on release', () => {
  const { S, d, run } = scene()
  d.yaw = Math.PI * 2 - 0.02
  S.yaw = 0.02
  run(0.05, { Space: true })
  assert.ok(d.yaw > Math.PI * 2 - 0.02 && d.yaw < Math.PI * 2)
  run(1.5, { Space: true })
  assert.ok(d.vy > 3.9)
  run(2)
  const y = S.p.y
  run(1)
  assert.ok(Math.abs(y - S.p.y) < 0.001)
})

test('Mode 2 sticks keep independent travel, deadzones and gentle centre response, including on touch', () => {
  const l = flightStick(-1, -1),
    r = flightStick(0.525, -0.04)
  assert.deepEqual(l, [-1, -1])
  const pad = sticks({}, { pad: 'Y', acro: { l, r } })
  assert.deepEqual(sticks({}, { touch: true, twin: { l, r } }), pad)
  assert.ok(Math.abs(pad.r - 0.23) < 1e-8)
  assert.ok(pad.f === 0 && pad.up === 1 && pad.yaw === 1)
})

test('FPV changes motor speeds to roll, then holds the bank with no stick and no auto-level', () => {
  const { S, d, run } = scene()
  S.p.y = 300
  d.toggleAcro(S)
  const q = d.acro
  run(0.02, { KeyD: true }, 100)
  assert.ok(q.motors[0] > q.motors[1] && q.motors[2] > q.motors[3])
  assert.ok(q.omega.z < 0 && q.omega.z > -2)
  run(0.15, { KeyD: true }, 100)
  run(0.5)
  assert.ok(Math.max(...q.motors) - Math.min(...q.motors) < 1e-5)
  const body = q.body.clone(),
    vx = d.vx
  run(0.6)
  assert.ok(q.body.angleTo(body) < 0.001 && d.vx > vx && d.vy < 0)
  assert.equal(d.fov, 90)
  run(0.3, { KeyC: true })
  assert.ok(Math.max(...q.motors) < 0.001)
})

test('mouse commands go through the flight controller, mount tilt does not move the airframe', () => {
  const { S, d, run } = scene()
  S.p.y = 300
  d.toggleAcro(S)
  const body = d.acro.body.clone()
  d.adjustLens(2)
  run(0.2)
  assert.ok(Math.abs((S.pitch * 180) / Math.PI - 28) < 0.001)
  assert.equal(d.acro.body.angleTo(body), 0)
  d.look(S, 110, 150)
  run(0.01, {}, 100)
  assert.ok(d.acro.body.angleTo(body) < 0.02)
  run(0.6)
  assert.ok(S.yaw < -0.1 && S.pitch < 0.3)
})

test('FPV stick rates, motor response and momentum match from 20 to 120 fps', () => {
  function flight(hz) {
    const { S, d } = scene()
    S.p.y = 300
    d.toggleAcro(S)
    for (const [l, r] of [
      [
        [0, -0.2],
        [0, -0.6]
      ],
      [
        [0.35, 0],
        [0.6, 0]
      ],
      [
        [0, -1],
        [0, 0]
      ],
      [
        [0, 1],
        [0, 0]
      ]
    ]) {
      const cmd = sticks({}, { pad: 'Y', acro: { l, r } })
      for (let i = 0; i < hz / 4; i++) d.step(S, cmd, 1 / hz)
    }
    return { p: S.p, body: d.acro.body }
  }
  const a = flight(20),
    b = flight(120)
  assert.ok(a.body.angleTo(b.body) < 1e-5)
  assert.ok(a.p.distanceTo(b.p) < 0.001)
})

test('recovery arrests an inverted dive, restores framing and a new flight starts in camera mode', () => {
  const { S, d, run } = scene()
  d.look(S, 0, 180)
  d.adjustLens(4)
  run(2)
  const tilt = d.gimbal,
    lens = d.fov
  S.p.y = 300
  d.toggleAcro(S)
  run(0.8, { KeyD: true })
  run(0.35)
  run(1, { Space: true, ShiftLeft: true })
  assert.ok(d.vy < -30)
  const y = S.p.y
  d.toggleAcro(S)
  run(3)
  assert.ok(d.speed < 0.01 && y - S.p.y < 40)
  assert.ok(Math.abs(d.bank) < 0.001)
  assert.ok(Math.abs(d.gimbal - tilt) < 0.001 && Math.abs(d.fov - lens) < 0.001)
  d.toggleAcro(S)
  d.launch(S)
  assert.equal(d.acro, null)
  assert.equal(d.zoom, 1)
})

test('the mobile launch follows the square in the map and preserves explicit destinations and activities', () => {
  const centre = ['Keskustori', -96, 45]
  const sights = [['Vanha kirkko', -75, -8], centre]
  assert.equal(mobileStart(true, new URLSearchParams('q=high&h=15'), sights), centre)
  assert.equal(mobileStart(false, new URLSearchParams(), sights), null)
  assert.equal(mobileStart(true, new URLSearchParams(), []), null)
  for (const query of [
    'view=1&x=30&z=198&y=144',
    'x=4&z=6',
    'ride=bike',
    'physics=ice',
    'skate',
    'parkour',
    'third',
    'auto'
  ])
    assert.equal(mobileStart(true, new URLSearchParams(query), sights), null)
})

test('start page keeps a shared shot and only raises a new drone at takeoff', async (t) => {
  const previous = globalThis.document
  globalThis.document = { activeElement: null }
  t.after(() => {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  })
  const { S, d } = scene()
  S.p.set(30, 144, 198)
  S.pitch = -0.42
  d.reset(0, { yaw: 0, pitch: S.pitch, roll: 0.2, fov: 44 })
  const page = Object.assign(Object.create(StartPage.prototype), {
    S,
    place: { value: '0' },
    way: { value: 'fly' },
    map: { welcome() {} },
    press(code) {
      assert.equal(code, 'KeyF')
      if (S.mode === 'fly') {
        S.mode = 'walk'
        S.p.y = 80
      } else d.launch(S)
    }
  })
  await page.begin()
  assert.deepEqual([S.p.x, S.p.y, S.p.z, S.pitch, d.bank, d.fov], [30, 144, 198, -0.42, 0.2, 44])
  page.way.value = 'walk'
  await page.begin()
  assert.equal(S.mode, 'walk')
  page.way.value = 'fly'
  await page.begin()
  assert.equal(S.mode, 'fly')
  assert.equal(d.acro, null)
  assert.ok(S.p.y > 125 && S.p.y < 127)
})
