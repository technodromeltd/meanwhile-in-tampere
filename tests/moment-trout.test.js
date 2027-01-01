import test from 'node:test'
import assert from 'node:assert/strict'
import { Day, DAY, STONES, SEAM, ZONE, castTo, makeFish, points, quality, right } from '../src/moments/trout/rules.js'

const random = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
// plays like a person: aims at a rise or a stone, reacts late by `slow` seconds, and looks at the tension
function play(seed, { slow = 0.32, keep = (f) => !f.wild, reel = 'good', strike = true } = {}) {
  const rng = random(seed)
  let bit = 0,
    time = 0,
    T = 0,
    side = 0
  const day = new Day({ rng, on: (n) => n === 'bite' && (bit = time) })
  for (; day.state !== 'done' && time < 400; time += 1 / 30) {
    const act = { hold: false, tap: false, lean: 0, aim: 0 },
      s = day.state
    if (s === 'ready') act.tap = act.hold = day.t > 0.4
    if (s === 'load') {
      const q = day.rise || { o: STONES[0][0], f: 0 }
      act.aim = Math.atan2(q.f, q.o)
      act.hold = day.power < (Math.hypot(q.o, q.f) - 5) / 21
    }
    if (s === 'drift' && strike && day.bite?.hit) act.tap = time - bit > slow
    if (s === 'fight') {
      // what one saw a fifth of a second ago
      if (Math.round(time * 30) % 6 === 0) ((T = day.tension), (side = day.fish.side))
      act.hold = reel === 'good' ? T < 0.58 && day.fish.mode === 'swim' : reel === 'always'
      act.lean = reel === 'good' ? -side : 0
    }
    if (s === 'show' && day.t > 1.5) day.choose(keep(day.fish))
    day.update(1 / 30, act)
  }
  return { day, time, r: day.result() }
}
const many = (o, n = 60) => Array.from({ length: n }, (_, i) => play(1000 + i * 7919, o))

test('a calm player can have three stars, not every time', () => {
  const all = many()
  const three = all.filter((q) => q.r.stars === 3).length
  assert.ok(three > 20, three + ' of 60')
  assert.ok(all.every((q) => q.day.state === 'done'))
})
test('the day is over in time, with or without a fish', () => {
  for (const o of [{}, { strike: false }, { reel: 'never' }, { reel: 'always' }])
    for (const { time, day } of many(o, 20)) {
      assert.equal(day.state, 'done')
      assert.ok(time < DAY + 75, time)
    }
})
test('only holding on breaks the line, only waiting loses the fish, and both still end well', () => {
  const tight = many({ reel: 'always' }, 30),
    loose = many({ reel: 'never' }, 30)
  assert.ok(tight.reduce((s, q) => s + q.r.broken, 0) > 30)
  assert.ok(loose.reduce((s, q) => s + q.r.lost, 0) > 30)
  for (const { r } of [...tight, ...loose]) assert.ok(r.stars <= 2 && r.score >= 0)
})
test('doing nothing at all ends after the day', () => {
  const day = new Day({ rng: random(5) })
  for (let i = 0; i < 30 * (DAY + 2); i++) day.update(1 / 30, {})
  assert.equal(day.state, 'done')
  assert.deepEqual([day.result().stars, day.result().n], [0, 0])
})
test('a wild trout goes back, a stocked one may stay', () => {
  const wild = makeFish('trout', random(3), { wild: true }),
    stocked = makeFish('rainbow', random(3)),
    perch = makeFish('perch', random(3))
  assert.equal(right(wild, true), false)
  assert.equal(right(wild, false), true)
  assert.ok(right(stocked, true) && right(stocked, false) && right(perch, true))
  assert.ok(points(wild, false, 0.3) > 2 * points(wild, true, 0.3))
  assert.ok(points(stocked, true, 0.3) > points(stocked, false, 0.3))
  assert.equal(points(makeFish('boot'), true, 0.3), 0)
})
test('the first fish is a wild trout that teaches, and wrong choices cost a star', () => {
  for (const { day } of many({}, 30)) if (day.caught[0]) assert.ok(day.caught[0].fish.wild)
  const greedy = many({ keep: () => true })
  const three = greedy.filter((q) => q.r.stars === 3).length
  assert.ok(three < 6, three + ' of 60')
})
test('weights are those of real fish', () => {
  for (let i = 1; i < 40; i++) {
    const f = makeFish('trout', random(i * 99))
    assert.ok(f.cm >= 34 && f.cm <= 62 && f.kg > 0.3 && f.kg < 2.8)
  }
})
test('good water is behind the stones and along the seam', () => {
  const [o, f] = STONES[0]
  assert.ok(quality(o, f + 3) > 0.7)
  assert.ok(quality(SEAM, -12) > 2 * quality(6, -12))
  assert.ok(castTo(1, 0).o < 27 && castTo(0, 0).o > 3)
  assert.ok(ZONE[0] < ZONE[1])
})
test('a tap during the small dips frightens the fish, and another one comes', () => {
  const heard = []
  const day = new Day({ rng: random(77), on: (n) => heard.push(n) })
  let t = 0
  for (; t < 170 && !heard.includes('hook'); t += 1 / 30) {
    const s = day.state,
      b = day.bite,
      early = !heard.includes('early') && b?.nib > 0 && day.t - b.at > 0.4
    day.update(1 / 30, {
      tap: (s === 'ready' && day.t > 0.3) || early || (b?.hit && heard.includes('early')),
      hold: s === 'ready' || (s === 'load' && day.power < 0.4),
      aim: 0
    })
  }
  assert.ok(heard.includes('early') && heard.includes('hook'), String(new Set(heard).size))
})
