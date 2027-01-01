import test from 'node:test'
import assert from 'node:assert/strict'
import { Duel, GOAL, HABITS, judge, plan } from '../src/moments/penalty/duel.js'

const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647
/** one shot by a player who is a function of (duel, metres to the goal) */
const play = (o, player) => {
  const d = new Duel({ rnd: seeded(7), ...o })
  for (let t = 0; !d.result && t < 15; t += 1 / 60) {
    const i = { x: 0, y: 1, aim: [0, 0.45], hold: false, up: false, ...player(d, GOAL - d.p.x) }
    const x = d.p.x
    d.step(1 / 60, i)
    if (d.phase === 'skate') assert.ok(d.p.x >= x - 0.05, 'the puck goes forward')
  }
  return d
}
const rate = (o, player, n = 60) => {
  const rnd = seeded(11)
  let g = 0
  for (let i = 0; i < n; i++) g += play({ ...o, rnd }, player).result === 'goal'
  return g / n
}
const tap = (z, y, at) => (d, D) => ({ aim: [z, y], up: D < at })
const slap = (z, y) => (d, D) => ({ aim: [z, y], hold: D < 12 && D > 7 })
/** fakes left near the goal; when the goalkeeper goes, across and in */
const deke = () => {
  let went = 0
  return (d, D) => {
    if (D > d.q.near - 0.3) return { y: 0, aim: [-0.8, 0.3] }
    if (!d.k.slide && !went) return { y: 0, aim: [0.84, 0.3] }
    return { y: 0, aim: [-0.72, 0.5], up: ++went > 12 }
  }
}

test('the first shot goes in with nearly any aim away from the goalkeeper', () => {
  for (const [z, y] of [
    [0.68, 0.95],
    [-0.68, 0.95],
    [0.72, 0.12],
    [-0.72, 0.12]
  ])
    assert.ok(rate({ n: 0, habit: 'deep' }, tap(z, y, 7)) > 0.8, `${z} ${y}`)
  assert.equal(rate({ n: 0, habit: 'deep' }, tap(0, 0.6, 8), 10), 0) // but not straight at him
})
test('what the announcer says of him is true', () => {
  const at = (habit, p) => rate({ n: 2, habit }, p)
  assert.ok(at('low', slap(0.66, 0.9)) > 0.8 && at('low', tap(0.72, 0.12, 7)) < 0.2)
  assert.ok(at('right', tap(0.72, 0.12, 7)) > 0.8 && at('right', tap(-0.72, 0.12, 7)) < 0.2)
  assert.ok(at('left', tap(-0.72, 0.12, 7)) > 0.8 && at('left', tap(0.72, 0.12, 7)) < 0.2)
  assert.ok(at('far', tap(0.68, 0.95, 7)) < 0.2 && at('far', (d, D) => deke()(d, D)) < 0.2)
  const d = play({ n: 2, habit: 'far' }, deke())
  assert.deepEqual([d.result, d.hole], ['goal', 'deke'])
})
test('the one who waits lets the first fake go by', () => {
  const d = play({ n: 4, habit: 'calm' }, deke())
  assert.notEqual(d.result, 'goal')
})
test('a slow movement or one far from the goal fools nobody', () => {
  let bites = 0
  play({ n: 2, habit: 'far' }, (d, D) => {
    bites += d.k.slide ? 1 : 0
    return { aim: [D > 14 ? -0.8 : 0.8, 0.3] }
  })
  assert.equal(bites, 0)
})
test('the same corner twice is seen sooner', () => {
  const o = { n: 2, habit: 'low' },
    p = tap(0.68, 0.95, 7),
    once = rate(o, p, 150),
    twice = rate({ ...o, last: { z: 0.7, y: 0.9 } }, p, 150)
  assert.ok(twice < once - 0.15, `${once} ${twice}`)
})
test('time runs out, and the puck cannot stand still for ever', () => {
  const d = play({}, () => ({ y: 0 }))
  assert.ok(d.result && d.t < 12)
  const s = play({}, () => ({ y: -1 }))
  assert.ok(s.result && s.t < 12)
})
test('who skates into the goalkeeper loses the puck', () => {
  const d = play({ n: 3, habit: 'far' }, () => ({ aim: [0, 0.3] }))
  assert.deepEqual([d.result, d.part], ['save', 'poke'])
})
test('the pipes: out is out, and off the inside is a goal', () => {
  const at = (z, y) => {
    const d = new Duel({ rnd: seeded(3) })
    d.phase = 'shot'
    Object.assign(d.p, { x: GOAL + 0.01, z, y, vx: 25 })
    d.line()
    return [d.result, !!d.iron]
  }
  assert.deepEqual(at(0.7, 0.5), ['goal', false])
  assert.deepEqual(at(0.865, 0.5), ['goal', true])
  assert.deepEqual(at(-0.93, 0.5), ['post', true])
  assert.deepEqual(at(0.3, 1.22), ['post', true])
  assert.deepEqual(at(0.3, 1.19), ['goal', true])
  assert.deepEqual(at(0.3, 1.4), ['wide', false])
  assert.deepEqual(at(1.2, 0.3), ['wide', false])
})
test('there is no second try: after a save nothing counts any more', () => {
  const d = play({ n: 4, habit: 'calm' }, tap(0, 0.6, 8))
  assert.equal(d.result, 'save')
  Object.assign(d.p, { x: GOAL - 0.5, z: 0.6, y: 0.1, vx: 20, vz: 0, held: null })
  for (let i = 0; i < 60; i++) d.step(1 / 60, { x: 0, y: 0, aim: [0, 0] })
  assert.equal(d.result, 'save')
})
test('a shot is never stray: inside the ring of the sights', () => {
  const rnd = seeded(5)
  for (let i = 0; i < 200; i++) {
    const d = new Duel({ rnd })
    d.p.x = 10 + 12 * rnd()
    d.aim = [0.5, 0.7]
    d.s.hold = rnd() * 1.4
    const r = d.scatter
    d.shoot()
    assert.ok(Math.hypot(d.shot.z - 0.5, d.shot.y - 0.7) <= r + 1e-9)
  }
})
test('five shots: a kind one first, one who waits last, three different ones between', () => {
  for (let s = 1; s < 30; s++) {
    const l = plan(seeded(s * 991))
    assert.equal(l.length, 5)
    assert.deepEqual([l[0], l[4]], ['deep', 'calm'])
    assert.equal(new Set(l).size, 5)
    for (const h of l) assert.ok(HABITS[h])
  }
})
test('stars by goals, with reasons', () => {
  const g = (hole) => ({ result: 'goal', hole }),
    no = { result: 'save' }
  assert.equal(judge([no, no, no, no, no]).stars, 0)
  assert.equal(judge([g('five'), no, no, no, no]).stars, 1)
  assert.equal(judge([g('five'), g('five'), no, no, no]).stars, 1)
  assert.equal(judge([g('five'), g('five'), g('left'), no, no]).stars, 2)
  const r = judge([g('five'), g('five'), g('deke'), g('glove'), { result: 'post', iron: true }])
  assert.equal(r.stars, 3)
  assert.deepEqual(r.lines, [
    ['goals', 4, 5],
    ['deke', 1],
    ['five', 2]
  ])
})
