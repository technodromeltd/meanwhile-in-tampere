import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Parkour, walkInput } from '../src/parkour.js'
import { ParkourMap } from '../src/parkourmap.js'
import { Obstacles } from '../src/parkourprops.js'

const forward = { KeyW: true, Space: true }
const sprint = { KeyW: true, ShiftLeft: true }
const lower = { ControlLeft: true }
const near = (a, b, eps = 1e-5) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`)

// Keep Solids' packed layout, with all boxes in one broad-phase bucket.
function props(items) {
  const D = items.flatMap(({ x = 0, z = 0, angle = 0, hx = 1, hz = 0.25, r = 0, bottom = 0, top = 1, slope = 0 }) => [
    x,
    z,
    Math.cos(angle),
    Math.sin(angle),
    hx,
    hz,
    r,
    bottom,
    top,
    slope,
    0
  ])
  return {
    D,
    buf: items.map((_, i) => i),
    K: items.map((b) => b.kind ?? 3),
    ref: items,
    near: () => items.length,
    touch(d, i, x, z, radius, y, height, step) {
      const dx = x - d[i],
        dz = z - d[i + 1],
        c = d[i + 2],
        s = d[i + 3]
      const u = dx * c - dz * s,
        v = dx * s + dz * c
      const rise = d[i + 9] * Math.max(-d[i + 4], Math.min(d[i + 4], u))
      if (y + height < d[i + 7] + rise || y + step > d[i + 8] + rise) return 0
      return radius + d[i + 6] - Math.hypot(Math.max(0, Math.abs(u) - d[i + 4]), Math.max(0, Math.abs(v) - d[i + 5]))
    }
  }
}

// Each block spans x = -10..10. The player faces -Z with the first facade
// at z = 0. Isolate parkour from the renderer, crowd and traffic.
const block = [6, -10, 0]
function scene({ at = [0, 0, 0], blocks = [], boxes = [], chunks = [], hz = 120, ledges = [] } = {}) {
  const p = {
    set(x, y, z) {
      this.x = x
      this.y = y
      this.z = z
    }
  }
  p.set(...at)
  const S = { p, mode: 'walk', yaw: 0, speed: 0, on: true, vy: 0 }
  const W = {
    chunks,
    meta: { coll: blocks.map(([y, a, b]) => [y, -10, a, 10, a, 10, b, -10, b]) },
    height: () => 0,
    open: () => true,
    inside: (x, z, y) => Math.abs(x) < 10 && blocks.some(([top, a, b]) => y < top && z > a && z < b),
    collide(pos, r, y) {
      for (const [top, a, b] of blocks) {
        if (top < y + 0.4) continue
        if (Math.abs(pos.x) <= 10) {
          if (Math.abs(pos.z - b) < r) pos.z = b + r
          if (Math.abs(pos.z - a) < r) pos.z = a - r
        }
        if (pos.z > a && pos.z < b && Math.abs(Math.abs(pos.x) - 10) < r) pos.x = Math.sign(pos.x) * (10 + r)
      }
    }
  }
  const handholds = {
    near(b, min, max) {
      return ledges
        .map(([y, lo = -10, hi = 10, depth = 0.14], id) => ({
          y,
          lo: 10 + lo,
          hi: 10 + hi,
          id,
          depth,
          kind: 'sill'
        }))
        .filter((g) => g.y >= min && g.y <= max && b.nz > 0.99)
    }
  }
  const game = new Parkour({
    S,
    W,
    map: new ParkourMap(W),
    handholds,
    solid: W.height,
    solids: props(boxes),
    body() {},
    outer: { hold() {} }
  })
  const tick = (keys = {}) => game.step(1 / hz, walkInput(S.yaw, keys, {}))
  const run = (time, keys) => {
    for (let i = 0; i < Math.round(time * hz); i++) tick(keys)
  }
  const until = (kind, keys, limit = 5) => {
    for (let i = 0; i < hz * limit; i++) {
      tick(keys)
      if (S.parkour?.kind === kind) return S.parkour
    }
    assert.fail(`Expected ${kind}, got ${S.parkour?.kind ?? 'walking'} at ${JSON.stringify(p)}`)
  }
  return { game, S, p, tick, run, until }
}

test('a tap released between frames registers once for jumping and lowering', () => {
  const { tick, S, run } = scene({ hz: 30 })
  const tap = { Space: false, jumpTap: true }
  tick(tap)
  assert.equal(S.parkour.kind, 'jump')
  assert.equal(walkInput(0, tap, {}).held, false)
  run(1.2, tap)
  assert.equal(S.parkour, null)
  const edge = scene({ blocks: [block], at: [0, 6, -0.3] })
  const down = { lowerTap: true }
  edge.tick(down)
  assert.equal(edge.S.parkour.kind, 'hang')
  assert.equal(walkInput(0, down, {}).down, false)
})

test('one jump per press with a consistent apex and landing time across frame rates', () => {
  for (const hz of [30, 60, 90, 144]) {
    const { tick, S, p } = scene({ hz })
    let peak = 0,
      landing = 0,
      jumps = 0,
      airborne = false
    for (let i = 0; i < 2 * hz; i++) {
      tick({ Space: true })
      if (!airborne && !S.on) jumps++
      if (airborne && S.on) landing = i / hz
      airborne = !S.on
      peak = Math.max(peak, p.y)
      assert.ok(p.y >= 0)
    }
    assert.equal(jumps, 1)
    near(peak, 0.93, 0.025)
    near(landing, 0.8, 0.035)
    assert.equal(S.parkour, null)
    assert.equal(p.y, 0)
  }
})

test('a blank face stops a sprint, even with repeated jumps against the wall', () => {
  for (const hz of [30, 60, 144]) {
    const { p, S, run, tick } = scene({ hz, blocks: [block], at: [0, 0, 6] })
    run(3, { ...sprint, Space: true })
    near(p.y, 0)
    assert.ok(S.on && !S.parkour)
    for (let i = 0; i < hz * 4; i++) {
      tick({ KeyW: true, Space: i % hz > 1 })
      assert.ok(!['bound', 'hang', 'mantle'].includes(S.parkour?.kind))
      assert.ok(p.y < 1.1 && p.z >= 0.3)
    }
  }
})

test('held climb carries speed and alternating foot contacts through every window and onto the roof', () => {
  const ledges = [[2.55], [4.3], [6.14], [7.89]]
  const keys = { ...sprint, Space: true }
  const times = []
  for (const hz of [30, 60, 144]) {
    const { p, S, tick } = scene({ hz, blocks: [[9.45, -10, 0]], ledges, at: [0, 0, 0.53] })
    const grips = []
    let last,
      frames = 0
    while (frames++ < 6 * hz) {
      const { y, z } = p
      tick(keys)
      const m = S.parkour
      if (!m) {
        assert.ok(S.speed > 4 && (z - p.z) * hz > 4, 'lost the running stride at the roof')
        break
      }
      assert.ok(m.kind === 'bound' || m.kind === 'mantle', m.kind)
      if (last?.style === 'up' || (last?.style === 'plant' && m !== last)) {
        assert.ok((p.y - y) * hz > 0.8, 'lost vertical speed at ' + y)
      }
      if (m !== last) {
        if (last) {
          near(m.entry, last.exit)
          if (m.kind === 'mantle') assert.equal(m.grip, last.grip)
          else {
            assert.equal(m.source, last.grip)
            assert.equal(m.side, -last.side)
            assert.ok(m.brace)
          }
        }
        if (m.kind === 'bound') grips.push(m.grip.y)
      }
      last = m
    }
    assert.deepEqual(grips, [2.55, 4.3, 6.14, 7.89, 9.45])
    assert.ok(S.on && !S.parkour && p.z < 0)
    near(p.y, 9.45)
    times.push(frames / hz)
  }
  assert.ok(Math.max(...times) - Math.min(...times) < 0.05)
})

test('releasing forward catches the current sill and reapplying it resumes without another key press', () => {
  const { S, tick, until, run } = scene({ blocks: [block], ledges: [[2.55], [4.3]], at: [0, 0, 0.53] })
  until('bound', forward)
  run(0.55, forward)
  assert.equal(S.parkour.style, 'up')
  const caught = until('hang', { Space: true })
  near(caught.grip.y, 4.3)
  tick(forward)
  assert.equal(S.parkour.style, 'up')
  near(S.parkour.grip.y, 6)
  const eave = until('hang', {})
  run(0.5)
  assert.equal(S.parkour, eave)
})

test('changing direction during a pull links a sideways jump back into a climb', () => {
  const ledges = [
    [2.55, -0.75, 0.75],
    [4.25, -0.75, 0.75],
    [4.25, 2.37, 3.8],
    [6.05, 2.37, 3.8]
  ]
  const { S, run, tick } = scene({ blocks: [[9, -10, 0]], ledges, at: [0, 0, 0.53] })
  run(0.8, forward)
  const pull = S.parkour
  assert.equal(pull.style, 'up')
  for (let i = 0; i < 120 && S.parkour === pull; i++) tick({ KeyD: true, Space: true })
  const across = S.parkour
  assert.equal(across.style, 'across')
  assert.equal(across.source, pull.grip)
  assert.ok(across.grip.span < pull.grip.span)
  near(across.grip.t - across.grip.span, across.grip.feature.lo)
  for (let i = 0; i < 120 && S.parkour === across; i++) tick(forward)
  assert.equal(S.parkour.style, 'up')
  assert.equal(S.parkour.source, across.grip)
  near(S.parkour.grip.y, 6.05)
})

test('grips follow discrete features, then a continuous eave around the corner', () => {
  const { p, S, run, until } = scene({ blocks: [block], ledges: [[2.6], [4.34]], at: [9.4, 0, 0.45] })
  for (const y of [2.6, 4.34, 6]) {
    const bound = until('bound', forward)
    near(bound.grip.y, y)
    const caught = until('hang', {})
    assert.equal(caught.grip.y, y)
  }
  const grip = S.parkour.grip.y
  run(0.5)
  assert.equal(S.parkour.kind, 'hang')
  near(S.parkour.grip.y, grip)
  near(p.y, grip - 1.94, 0.02)
  run(0.75, { KeyD: true })
  assert.equal(S.parkour.kind, 'hang')
  near(S.parkour.grip.x, 10)
  near(S.parkour.grip.y, grip)
  assert.ok(p.x > 10.3 && p.z < -0.5)
  const mantle = until('mantle', { Space: true })
  near(mantle.grip.y, 6)
  assert.ok(mantle.to.x < 10)
  run(1.2)
  assert.ok(S.on && !S.parkour)
  near(p.y, 6)
  assert.ok(p.x < 10)
})

test('a roof edge guards ordinary steps, lowering hangs outside and releasing lands on the street', () => {
  const { p, S, run, until } = scene({ blocks: [block], at: [0, 6, -0.4] })
  run(0.7, { KeyS: true })
  assert.ok(S.on && p.z < 0 && p.y === 6)
  run(0.8, lower)
  assert.equal(S.parkour.kind, 'hang')
  assert.ok(p.z > 0.3)
  near(p.y, 6 - 1.94, 0.02)
  run(0.2)
  run(0.6, lower)
  assert.equal(S.parkour.kind, 'hang', 'no lower grip, keep hold until an intentional drop')
  until('drop', { KeyS: true })
  const land = until('land')
  assert.ok(land.impact > 8 && S.on && p.z > 0.5)
  near(p.y, 0)
})

test('a short lower tap finishes the descent without a one-frame drop', () => {
  const { p, S, tick } = scene({ blocks: [block], at: [0, 6, -0.4] })
  tick(lower)
  for (let i = 0; i < 120; i++) {
    const y = p.y
    tick()
    assert.ok((y - p.y) * 120 < 10, 'lowering exceeded 10 m/s')
    if (p.z < 0) near(p.y, 6, 0.01)
  }
  assert.equal(S.parkour.kind, 'hang')
  near(p.y, 6 - 1.94, 0.02)
  assert.ok(p.z > 0.3)
})

test('a continuous freerun catches an exposed high edge until the player chooses a move', () => {
  const { p, S, run } = scene({ blocks: [block], at: [0, 6, -4] })
  run(2.5, { ...sprint, Space: true })
  assert.equal(S.parkour?.kind, 'hang')
  near(p.y, 6 - 1.94, 0.02)
  assert.ok(p.z < -10)
  run(0.1)
  run(1, { Space: true })
  assert.ok(S.on && p.z > -10)
})

test('running across a gap takes a ballistic path and lands on the second building', () => {
  const { p, S, until } = scene({ blocks: [block, [6, -23, -14]], at: [0, 6, -4] })
  const keys = { ...sprint, Space: true }
  const jump = until('jump', keys)
  assert.ok(jump.from.z < -9 && jump.from.z > -10 && S.vy > 3)
  until('land', keys)
  assert.ok(p.z < -14 && p.z > -18 && S.on)
  near(p.y, 6)
})

test('a higher roof across an alley is reachable by hand before the feet can clear it', () => {
  for (const hz of [30, 60, 144]) {
    const { p, S, until, run } = scene({ hz, blocks: [block, [8.52, -23, -15.25]], at: [0, 6, -4] })
    const keys = { ...sprint, Space: true }
    const jump = until('jump', keys)
    near(jump.target.y, 8.52)
    assert.ok(jump.rise ** 2 / (2 * 11.6) < 2.52)
    assert.equal(until('bound', keys).style, 'catch')
    until('mantle', keys)
    run(1)
    assert.ok(S.on && p.z < -15.25)
    near(p.y, 8.52)
  }
})

test('a broken line stops, shimmy stays on the sill and an aimed leap can reach another window', () => {
  const ledges = [
    [2.55, -0.75, 0.75],
    [2.55, 2.15, 3.65],
    [4.25, 2.15, 3.65]
  ]
  const { p, S, until, run } = scene({ blocks: [block], ledges, at: [0, 0, 0.55] })
  run(2, forward)
  assert.ok(S.parkour.stalled)
  near(p.y, 2.55 - 1.94)
  run(1, { KeyD: true })
  assert.ok(p.x < 0.54 && p.x > 0.45)
  const side = until('bound', { KeyD: true, Space: true })
  assert.equal(side.style, 'across')
  assert.equal(side.side, 1)
  run(1)
  assert.equal(S.parkour.kind, 'hang')
  assert.ok(p.x > 2.15)
  const up = until('bound', forward)
  near(up.grip.y, 4.25)
  until('hang', {})
  run(0.5)
  const down = until('bound', lower)
  assert.equal(down.style, 'down')
  run(1.5, lower)
  near(p.y, 2.55 - 1.94)
  assert.equal(S.parkour.kind, 'hang')
})

test('a ceiling blocks the approach even with a reachable grip beyond it', () => {
  const ledges = [[2.55], [4.25]]
  const { S, run } = scene({
    blocks: [block],
    ledges,
    at: [0, 0, 0.5],
    boxes: [{ z: 0.6, bottom: 3, top: 3.1, hz: 0.8 }]
  })
  run(2.5, forward)
  assert.equal(S.parkour.kind, 'hang')
  near(S.parkour.grip.y, 2.55)
  assert.ok(S.parkour.stalled)
})

test('reversing a sprint sheds speed before the character can launch the other way', () => {
  const { p, S, run } = scene()
  run(1, sprint)
  const speed = S.speed,
    z = p.z
  run(0.04, { KeyS: true, ShiftLeft: true })
  assert.ok(S.speed < speed * 0.45 && p.z < z)
  run(0.5, { KeyS: true, ShiftLeft: true })
  assert.ok(p.z > z && S.speed > 6)
})

test('a fast drop rolls out, while a stationary one needs a planted landing', () => {
  for (const moving of [true, false]) {
    const { p, S, until } = scene({ at: [0, 5, 0] })
    S.mz = -1
    S.speed = moving ? 6 : 0
    const impact = until(moving ? 'roll' : 'land', moving ? sprint : {})
    assert.ok(impact.impact > 10 && S.on)
    near(p.y, 0)
    if (moving) assert.ok(impact.speed > 5 && p.z < -5)
    else near(p.z, 0)
  }
})

test('wall running requires speed and a parallel approach, releasing kicks outward', () => {
  const { p, S, game, run, tick, until } = scene({ blocks: [block], at: [0, 0, 0.48] })
  const keys = { ShiftLeft: true, KeyD: true, Space: true }
  tick(keys)
  assert.ok(S.on)
  until('wallrun', keys)
  const x = p.x
  run(0.35, keys)
  assert.ok(p.x > x + 1 && p.y > 0.6 && p.z > 0.3 && p.z < 0.5)
  tick()
  assert.equal(S.parkour.kind, 'jump')
  assert.ok(S.vy > 0 && game.vz > 3 && game.vx > 0 && game.usedWall)
  until('land')
  assert.ok(!game.usedWall && p.z > 2)
})

test('rotated, sloping props give the correct entry, exit, top and blocking side', () => {
  const solids = props([{ angle: Math.PI / 2, hx: 0.4, hz: 1, slope: 0.3 }])
  const obstacles = new Obstacles(solids),
    p = { x: 0.25, y: 0, z: 1 }
  const b = obstacles.ahead(p, 0, -1, 1)
  near(b.near, 0.6)
  near(b.far, 1.4)
  near(b.top, 0.88)
  near(b.nz, 1)
  near(obstacles.floor(0.25, -0.2, 1.2, 0), 1.06)
  near(obstacles.floor(0.25, -0.2, 0.5, 0), 0)
  assert.equal(obstacles.ahead({ ...p, x: 1.5 }, 0, -1, 1), null)
  solids.ref[0].hide = true
  assert.equal(obstacles.ahead(p, 0, -1, 1), null)
  assert.equal(obstacles.floor(0, 0, 3, 0), 0)
})

test('a vault clears both faces of the obstacle and refuses a blocked landing or low ceiling', () => {
  const rail = { z: -0.75, top: 1.1 }
  const { p, S, tick } = scene({ boxes: [rail] })
  tick(forward)
  assert.equal(S.parkour.kind, 'vault')
  let samples = 0
  for (let i = 0; i < 120 && S.parkour; i++) {
    tick()
    if (p.z <= -0.5 && p.z >= -1) {
      assert.ok(p.y > rail.top)
      samples++
    }
  }
  assert.ok(samples > 5 && S.on && p.z < -1.5 && p.y === 0)
  for (const obstruction of [
    { z: -1.85, top: 2 },
    { z: -0.75, bottom: 2.1, top: 2.4 }
  ]) {
    const blocked = scene({ boxes: [rail, obstruction] })
    blocked.tick(forward)
    assert.notEqual(blocked.S.parkour?.kind, 'vault')
  }
})

test('vault preflight accounts for tucked body height along the actual crossing arc', () => {
  const rail = { z: -0.75, top: 1.1 }
  const ceiling = { z: -0.75, bottom: 2.65, top: 3 }
  const { S, tick } = scene({ boxes: [rail, ceiling] })
  tick(forward)
  assert.notEqual(S.parkour?.kind, 'vault', 'the original arc would pass through the ceiling')
})

test('mantles lift feet above the near face before moving onto a crate or building', () => {
  for (const [options, edge, top] of [
    [{ boxes: [{ z: -1.28, hz: 1, top: 2.9 }] }, -0.28, 2.9],
    [{ blocks: [block], ledges: [[2.54], [4.39]], at: [0, 0, 0.39] }, 0, 6]
  ]) {
    const { p, S, tick, until } = scene(options)
    until('mantle', forward)
    for (let i = 0; i < 150 && S.parkour; i++) {
      tick()
      if (p.z <= edge) assert.ok(p.y >= top - 0.001, `feet entered the face ${top - p.y} m below the ledge`)
    }
    assert.ok(S.on && p.z < edge)
    near(p.y, top)
  }
})

test('a raised roof section is reachable inside a single footprint', () => {
  const P = [-10, 6, -10, 10, 6, -10, 10, 6, 0, -10, 6, 0, -2, 8, -7, 2, 8, -7, 2, 8, -3, -2, 8, -3]
  const chunks = [
    {
      geometry: {
        attributes: { position: { array: P }, aD: { array: Array(8).fill([0, 0, 21, 0]).flat() } },
        index: { array: [0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6] }
      }
    }
  ]
  for (const z of [-2.6, -2.9, -2.98]) {
    const { p, S, tick, until } = scene({ at: [0, 6, z], blocks: [[8, -10, 0]], chunks })
    const mantle = until('mantle', forward)
    near(mantle.grip.z, -3, 0.02)
    near(mantle.grip.y, 8)
    for (let i = 0; i < 150 && S.parkour; i++) {
      tick()
      if (p.z <= -3) assert.ok(p.y >= 7.999)
    }
    assert.ok(S.on && p.z < -3.5)
    near(p.y, 8)
  }
})

test('somebody falling past the edge of a roof stays outside the house', () => {
  // the feet are 0.3 m below the top when the wall is reached: too low to step on it
  for (const under of [0.15, 0.3, 0.4, 0.6]) {
    const { game, S, p, run } = scene({ at: [0, block[0] + 0.5, 1.2], blocks: [block] })
    game.launch(0, -4, 0, 'drop', 6)
    p.y = block[0] - under + 0.001
    S.vy = -0.01
    p.z = 0.05
    run(2, {})
    assert.ok(p.z > 0, `inside at ${p.z}`)
    near(p.y, 0)
  }
})

test('a low bridge is not climbed from below, neither uphill nor with a jump, and lets one go back', () => {
  // the ground rises north by 1:10, a level deck lies over z = -20..-5 at 2.6 m
  const under = (o) => {
    const c = scene(o),
      height = (x, z) => Math.max(0, -z / 10)
    c.game.solid = (x, z, y) => (z < -5 && z > -20 && y + 1.7 >= 2.6 ? 2.6 : height(x, z))
    return c
  }
  const { p, run } = under({ at: [0, 0, 0] })
  run(12, { KeyW: true })
  assert.ok(p.z < -7 && p.z > -10 && p.y < 1.1, `at ${p.z}, ${p.y}`)
  run(1.5, { KeyS: true })
  assert.ok(p.z > -7, `back to ${p.z}`)
  const j = under({ at: [0, 0.6, -6] })
  j.tick({ Space: true })
  assert.equal(j.S.parkour.kind, 'jump')
  j.run(1.5, {})
  near(j.p.y, 0.6, 0.05)
})

test('pressing and holding Space mid-sprint jumps once on level ground', () => {
  for (const hz of [30, 60, 144]) {
    const { tick, run, S, p } = scene({ hz })
    run(0.5, sprint)
    let jumps = 0,
      peak = 0
    for (let i = 0; i < 2 * hz; i++) {
      const grounded = S.on
      tick({ ...sprint, Space: true })
      if (grounded && !S.on) jumps++
      peak = Math.max(peak, p.y)
    }
    assert.equal(jumps, 1)
    assert.ok(peak > 1 && S.on)
  }
})
