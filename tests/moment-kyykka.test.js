import test from 'node:test'
import assert from 'node:assert/strict'
import { GROUND, PIN, World, pin, point } from '../src/moments/kyykka/physics.js'
import * as M from '../src/moments/kyykka/match.js'

const thrown = (shot, snow = false, set = 'pairs') => {
  const w = M.field(set, snow)
  w.throw(M.launch(shot))
  return w.finish()
}
const gone = (w) => w.pins.filter((p) => !M.cost(p)).length
const sane = (w) => {
  for (const b of [w.bat, ...w.pins]) {
    for (const v of [b.x, b.y, b.z, ...b.q]) assert.ok(Number.isFinite(v))
    assert.ok(Math.abs(Math.hypot(...b.q) - 1) < 1e-6)
    assert.ok(b.y > 0.005 && b.y < 0.7, 'on the ground or on a pin: ' + b.y)
    assert.ok(Math.hypot(b.x, b.z) < 45)
  }
}

test('stacks stand still until they are hit', () => {
  for (const set in M.SETS) {
    const w = M.field(set),
      was = w.pins.map((p) => [p.x, p.y, p.z])
    if (set !== 'warm') assert.equal(w.pins.length, 12, set)
    for (const p of w.pins) p.sleep = false // even when they are really worked out
    for (let i = 0; i < 360; i++) w.step()
    w.pins.forEach((p, i) => {
      assert.ok(Math.hypot(p.x - was[i][0], p.y - was[i][1], p.z - was[i][2]) < 0.008, set)
      assert.ok(Math.abs(p.a[1]) > 0.999)
    })
    assert.ok(w.still)
  }
})
test('a pin that is dropped at a slant falls over and comes to rest lying', () => {
  for (const ground of Object.values(GROUND)) {
    const w = new World(ground),
      p = point(pin(0, 0.3, -10), 0.6, 0.7, 0.2)
    p.sleep = false
    w.pins = [p]
    w.finish()
    assert.ok(Math.abs(p.a[1]) < 0.1)
    assert.ok(Math.abs(p.y - PIN.r) < 0.004)
  }
})
test('the same throw always ends the same way, also in a copy and in small bites', () => {
  const shot = { type: 'sweep', aim: 0.02, power: 0.78, off: [0.3, -0.2, 0.1] },
    a = thrown(shot),
    b = M.field('pairs')
  b.throw(M.launch(shot))
  const c = b.clone()
  M.all(M.ahead(b, 7))
  c.finish()
  for (const w of [b, c])
    assert.deepEqual(
      w.pins.map((p) => [p.x, p.y, p.z]),
      a.pins.map((p) => [p.x, p.y, p.z])
    )
})
test('no throw makes the numbers run away', () => {
  const r = M.dice(4)
  for (let i = 0; i < 60; i++)
    sane(thrown({ type: M.TYPES[i % 2], aim: r() * 0.7 - 0.35, power: r(), off: [r(), -r(), r()] }, i % 3 === 0))
  const w = M.field('pairs')
  w.throw(M.slip(r))
  sane(w.finish())
  assert.ok(w.bat.z > 1, 'the bat that slipped lands behind')
  assert.equal(gone(w), 0)
})
test('the green part of the swing clears more than too little or too much', () => {
  for (const snow of [false, true]) {
    const mean = (powers) => {
      let n = 0,
        k = 0
      for (const power of powers)
        for (let aim = -0.12; aim < 0.13; aim += 0.03, k++) n += gone(thrown({ type: 'sweep', aim, power }, snow))
      return n / k
    }
    const [lo, hi] = M.GREEN,
      good = mean([lo + 0.03, (lo + hi) / 2, hi - 0.03])
    assert.ok(good > 1.8, 'green ' + good)
    assert.ok(mean([0.1, 0.2]) < good * 0.75)
    assert.ok(mean([0.97, 1]) < good * 0.5)
  }
})
test('a steep throw comes down where its ring is and takes what lies deep', () => {
  for (const snow of [false, true]) {
    let hit = 0,
      n = 0
    for (const z of [-10, -11, -12])
      for (let x = -1.8; x <= 1.8; x += 0.4, n++) {
        const w = M.field('pairs', snow)
        w.pins = [pin(x, PIN.h / 2, z)]
        w.throw(M.launch({ type: 'lob', aim: Math.atan2(x, -z), power: M.powerFor(Math.hypot(x, z), 'lob') }))
        hit += !M.cost(w.finish().pins[0])
      }
    assert.ok(hit / n > 0.75, hit + ' of ' + n)
    // and it leaves the front row alone
    assert.equal(gone(thrown({ type: 'lob', aim: 0, power: 0.55 }, snow)), 0)
  }
})
test('two points inside, one on the line, nothing outside', () => {
  const at = (x, z) => M.cost(pin(x, PIN.h / 2, z))
  assert.equal(at(0, -10), 2)
  assert.equal(at(0, M.FRONT), 1)
  assert.equal(at(M.HALF, -10), 1)
  assert.equal(at(M.HALF + 0.2, -10), 0)
  assert.equal(at(0, M.BACK - 0.2), 0)
  assert.equal(at(0, M.FRONT + 0.3), 0)
  const w = M.field('pairs')
  assert.equal(M.points(w), 24)
  w.pins[0].x = 9
  assert.equal(M.tidy(w), 1)
  assert.equal(M.tidy(w), 0)
  assert.equal(M.points(w), 22)
})
test('the swing goes up and down, the thrower tires in the end', () => {
  assert.equal(M.swing(0), 0)
  assert.ok(Math.abs(M.swing(1.3) - 1) < 1e-9)
  assert.ok(M.swing(2.6) < 1e-9)
  assert.ok(M.TIRED > 2.6 * 2)
})
test('stars: half of the square, not beaten, and a clear square', () => {
  const v = (left, theirs, bats = 0) => M.verdict({ left, all: 24, theirs, bats })
  assert.equal(v(20, 4).stars, 0)
  assert.equal(v(10, 4).stars, 0)
  assert.equal(v(9, 4).stars, 1)
  assert.equal(v(4, 6).stars, 2)
  assert.equal(v(4, 4).stars, 2)
  assert.equal(v(1, 4).stars, 2, 'a pin on the line is not out')
  assert.equal(v(0, 4).stars, 3)
  assert.equal(v(0, 4, 2).stars, 3)
  assert.ok(v(0, 4, 2).score > v(0, 4).score)
  assert.ok(v(0, 0, 1).won, 'who is done with fewer bats wins')
})
test('the students stay close, whoever plays', () => {
  for (const skill of [0.45, 0.95]) {
    let close = 0
    for (let g = 0; g < 5; g++) {
      const r = M.dice(g * 77 + 5),
        a = M.field('pairs'),
        b = M.field('pairs'),
        n = M.ROUNDS[1].bats
      for (let i = 0; i < n; i++) {
        const t = M.points(b) ? M.rival(b, g * 100 + i, M.pace(i, n, 24, M.points(a))) : null
        for (const [w, shot] of [
          [b, t?.shot],
          [a, M.attempt(a, r, skill)]
        ])
          if (shot) {
            w.throw(M.launch(shot))
            w.finish()
            M.tidy(w)
          }
      }
      close += Math.abs(M.points(a) - M.points(b)) <= 7
    }
    assert.ok(close >= 4, `skill ${skill}: ${close} of 5`)
  }
})
test('the bar tells the truth: a throw with the power for a place strikes there', () => {
  for (const type of M.TYPES)
    for (const far of [7.5, 8.2, 9]) {
      const w = new World()
      w.throw(M.launch({ type, aim: 0, power: M.powerFor(far, type) }))
      while (w.bat.y > 0.16 || w.bat.vy > 0) w.step()
      assert.ok(Math.abs(-w.bat.z - far) < 0.45, `${type} ${far}: ${-w.bat.z}`)
      assert.ok(Math.abs(M.landing(M.powerFor(far, type), type) - far) < 0.1)
    }
})
test('a backhand is as good as the other hand', () => {
  const n = [false, true].map((back) => {
    let k = 0
    for (let aim = -0.12; aim < 0.13; aim += 0.03) k += gone(thrown({ type: 'sweep', aim, power: 0.71, back }))
    return k
  })
  assert.ok(Math.min(...n) > 18 && Math.abs(n[0] - n[1]) < 14, n.join())
})
test('the story of a throw agrees with the throw, and the last pin lies near the line', () => {
  let tails = 0
  for (let i = 0; i < 60; i++) {
    const r = M.dice(i),
      w = M.field(Object.keys(M.SETS)[i % 5]),
      c = w.clone(),
      shot = { type: 'sweep', aim: r() * 0.3 - 0.15, power: 0.4 + r() * 0.5 }
    for (const q of [w, c]) q.throw(M.launch(shot))
    const s = M.all(M.story(c))
    w.finish(4.5)
    assert.equal(s.left, M.points(w))
    if (!s.last) continue
    tails++
    assert.ok(Math.abs(M.edge(w.pins[s.last.i])) < 0.4 && s.last.t1 > s.last.t0)
    assert.equal(s.last.cost, M.cost(w.pins[s.last.i]))
  }
  assert.ok(tails > 1)
})
