import test from 'node:test'
import assert from 'node:assert/strict'
import * as R from '../src/moments/bus/rules.js'
import { LINE, HALTS } from '../src/moments/bus/route.js'
import { GIFTS, cast } from '../src/moments/bus/cast.js'

const line = R.lay(LINE),
  halts = R.along(line, HALTS)

test('the line is one smooth round that a bus can turn', () => {
  assert.ok(line.L > 700 && line.L < 950)
  for (let i = 1; i < line.n; i++)
    assert.ok(Math.abs(Math.hypot(line.x[i] - line.x[i - 1], line.z[i] - line.z[i - 1]) - 1) < 0.06, `gap at ${i}`)
  for (let i = 3; i < line.n - 3; i++)
    assert.ok(Math.abs(R.wrap(line.a[i + 2] - line.a[i - 2])) / 4 < 1 / 7.5, `too tight at ${i}`)
  // it ends beside the place where it began
  assert.ok(Math.hypot(line.x[0] - line.x[line.L], line.z[0] - line.z[line.L]) < 8)
})
test('a place beside the line is found, to the right is positive', () => {
  for (const s of [20, 200, 500]) {
    const [x, z, a] = R.at(line, s),
      f = R.find(line, x + 2 * Math.cos(a), z - 2 * Math.sin(a), s - 14, s + 22)
    assert.ok(Math.abs(f.s - s) < 0.8)
    assert.ok(Math.abs(f.off - 2) < 0.2)
  }
})
test('the stops are on the line and in order, and the shift takes three to four minutes', () => {
  for (let i = 1; i < halts.length; i++) assert.ok(halts[i].s > halts[i - 1].s + 30)
  for (const h of halts) assert.ok(Math.abs(R.find(line, ...h.at, h.s - 5, h.s + 5).off) < 0.4, h.id)
  const t = R.timetable(halts)
  for (let i = 1; i < t.length; i++) assert.ok(t[i] > t[i - 1])
  assert.ok(t.at(-1) > 150 && t.at(-1) < 240)
})
test('early, on time and late', () => {
  const t = R.timetable(halts)
  assert.equal(R.lateAt(halts, t, 0, 0, t[0]), 0)
  assert.ok(Math.abs(R.lateAt(halts, t, 1, halts[0].s, t[0])) < 1e-9)
  assert.ok(R.lateAt(halts, t, 2, halts[2].s, t[2]) > 0)
  assert.deepEqual(R.word(4), ['on', 0])
  assert.deepEqual(R.word(-20), ['early', 20])
  assert.deepEqual(R.word(12.3), ['late', 12])
  assert.equal(R.punctual(5), 1)
  assert.ok(R.punctual(20) > 0.7)
  assert.ok(R.punctual(-20) < R.punctual(20))
  assert.equal(R.punctual(500), 0)
})
test('at the mark, close enough, or not at the stop', () => {
  assert.equal(R.halt(1, 0.2, 0.02), 'good')
  assert.equal(R.halt(-4, 1, 0.1), 'near')
  assert.equal(R.halt(12, 0, 0), '')
  assert.equal(R.halt(0, 4, 0), '')
  assert.equal(R.halt(0, 0, 2), '')
})
test('soft braking keeps the comfort, hard braking and fast corners do not', () => {
  const ride = (brake, rate = 0) => {
    const c = new R.Comfort()
    let v = 9
    const words = []
    c.v = v
    for (let i = 0; i < 90; i++) {
      v = Math.max(0, v - brake / 30)
      const w = c.feel(1 / 30, v, rate)
      if (w) words.push(w)
    }
    return [c.level, words]
  }
  assert.deepEqual(ride(1.8), [1, []])
  const [level, words] = ride(6)
  assert.ok(level < 0.9)
  assert.deepEqual(words, ['brake'])
  assert.ok(ride(0, 0.5)[1].includes('side'))
  assert.equal(new R.Comfort().feel(0, 5, 1), '')
})
test('a collision is not driven away', () => {
  const c = new R.Comfort()
  c.hit(0.3)
  c.v = 8
  for (let i = 0; i < 30 * 600; i++) c.feel(1 / 30, 8, 0)
  assert.ok(c.level > 0.7 && c.level < 0.8)
})
test('the brake bites softly first and hard when it stays down', () => {
  const p = new R.Pedals(),
    raw = { throttle: -1, steer: 1, hand: false }
  assert.ok(p.step(raw, 1 / 30, 9).throttle > -0.4)
  for (let i = 0; i < 120; i++) p.step(raw, 1 / 30, 9)
  assert.ok(p.step(raw, 1 / 30, 9).throttle < -0.95)
  assert.ok(p.step(raw, 1 / 30, 9).steer < p.step(raw, 1 / 30, 2).steer)
  assert.equal(p.step({ ...raw, throttle: 0 }, 1 / 30, 9).throttle, 0)
})
test('three stars want all of it good', () => {
  const good = { late: [1, 2, 5, 9], stops: 4, comfort: 0.95, neat: 4, missed: 0, runner: true, seated: true }
  assert.equal(R.result(good).stars, 3)
  assert.equal(R.result(good).onTime, 4)
  assert.ok(R.result({ ...good, comfort: 0.4 }).stars < 3)
  assert.ok(R.result({ ...good, late: [-20, -25, -25, -30] }).stars < 3)
  assert.ok(R.result({ ...good, runner: false, seated: false, neat: 2 }).stars < 3)
  assert.ok(R.result({ ...good, runner: false }).stars < 3)
  const none = R.result({ late: [], stops: 4, comfort: 1, neat: 0, missed: 0, runner: false, seated: false })
  assert.equal(none.stars, 0)
  assert.equal(none.score, 0)
})

test('whoever gets in also gets out, and there is a seat for everybody', () => {
  const rnd = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let n = 0; n < 40; n++) {
    const c = cast(n, rnd(n + 7))
    const ids = [...c.who, c.runner]
    assert.ok(ids.length >= 8 && ids.length <= 13, `${ids.length} passengers`)
    for (const w of ids) {
      assert.ok(w.on < w.off && w.off < HALTS.length, w.kind)
      for (const [leg] of w.beats) assert.ok(w.kind === 'runner' || (leg > w.on && leg <= w.off), w.kind + ' ' + leg)
      if (w.kind) assert.ok(w.good && w.bad, w.kind)
    }
    for (let k = 0; k < HALTS.length; k++)
      assert.ok(ids.filter((w) => w.on <= k && w.off > k).length <= 11, 'more people than seats')
    assert.ok(GIFTS[c.gift])
    assert.ok(c.who.some((w) => w.old && w.on === 2))
  }
  // the next round is another one
  const kinds = (n) => cast(n, rnd(3)).who.map((w) => w.kind) + ''
  assert.notEqual(kinds(0), kinds(1))
})

test('a standing body leans into the wind of braking and comes to rest again', () => {
  const s = new R.Sway(true, 0.5)
  let most = 0
  for (let i = 0; i < 30; i++) {
    s.step(1 / 30, -3, 0)
    most = Math.max(most, s.p)
  }
  assert.ok(most > 0.15 && most < 0.5, `forward ${most}`)
  for (let i = 0; i < 180; i++) s.step(1 / 30, 0, 0)
  assert.ok(Math.abs(s.p) < 0.01)
  s.step(1 / 30, 0, 3)
  s.step(1 / 30, 0, 3)
  assert.ok(s.r < 0, 'a bend to the right throws to the left')
})

test('the result says what was missing for the next star', () => {
  const good = { late: [0, 0, 0, 0], stops: 4, comfort: 0.95, neat: 4, missed: 0, runner: true, seated: true }
  assert.equal(R.missing(good), '')
  assert.equal(R.missing({ ...good, runner: false }), 'runner')
  assert.equal(R.missing({ ...good, comfort: 0.45 }), 'comfort')
  assert.equal(R.missing({ ...good, late: [0, 40, 60, 50] }), 'time')
  assert.equal(R.missing({ late: [], stops: 4, comfort: 1, neat: 0, missed: 0, runner: false, seated: false }), 'few')
  assert.ok(R.exact(0, 0) === 1 && R.exact(0.5, 0) > R.exact(1, 0) && R.exact(4, 0) === 0)
})
