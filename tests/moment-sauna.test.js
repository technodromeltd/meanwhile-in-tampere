import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Steam,
  Dip,
  WISHES,
  LAST,
  LIMITS,
  LAG,
  PATIENCE,
  NEEDLE,
  plan,
  points,
  missed,
  land,
  reach,
  swing
} from '../src/moments/sauna/rules.js'
import { starsOf } from '../src/moments/score.js'

const DT = 1 / 60
/** a throw to the middle of the stones */
const hit = (s) => {
  const [a, b] = reach(s.water)
  return s.throw((a + b) / 2)
}
/** plays the steam with a way to decide: how much water for this moment, 0: wait */
function bathe(plan, steam = new Steam()) {
  let want = 0
  while (!steam.done) {
    if (!want && (want = plan(steam))) want = Math.max(0.1, want)
    const fill = want > 0 && steam.water < want
    steam.update(DT, fill)
    if (want && steam.water >= want) {
      hit(steam)
      want = 0
    }
  }
  return steam
}
// somebody who waits for what is on its way before he throws more, and who measures the last ladle by the heat there is
const careful = (s) => {
  if (s.wish?.id === 'last') return s.wish.t > 4 && !s.shut ? (LAST.to - s.heat + 0.1) / LAST.gain : 0
  const gap = s.middle - s.heat - s.pending * 0.8
  return gap > 0.03 && s.stones > 0.5 ? Math.min(1, gap * 4) : 0
}
function swim(winter, rhythm, up) {
  const d = new Dip(winter)
  while (!d.over && !up(d)) d.update(DT, rhythm(d))
  return d
}
const stars = (s, d) => starsOf(points(s, d), LIMITS)

test('steam is felt only after a while', () => {
  const s = new Steam()
  while (s.water < 0.8) s.update(DT, true)
  hit(s)
  const h = s.heat
  for (let t = 0; t < LAG - 0.1; t += DT) s.update(DT)
  assert.ok(s.heat < h + 0.01)
  for (let t = 0; t < 3; t += DT) s.update(DT)
  assert.ok(s.heat > h + 0.15, `${h} ${s.heat}`)
})
test('all the steam of a throw arrives, whatever the length of a picture', () => {
  const got = [1 / 120, 1 / 20].map((dt) => {
    const s = new Steam()
    s.water = 1
    hit(s)
    for (let t = 0; t < 4; t += dt) s.update(dt)
    return s.air
  })
  assert.ok(Math.abs(got[0] - got[1]) < 0.02, got.join(' '))
})
test('wet stones give less and recover', () => {
  const s = new Steam(),
    give = () => ((s.water = 1), hit(s).steam)
  const first = give(),
    second = give()
  assert.ok(second < first * 0.7)
  for (let t = 0; t < 9; t += DT) s.update(DT)
  assert.ok(give() > first * 0.95)
})
test('an empty ladle is nothing, and the benches end', () => {
  const s = new Steam()
  assert.equal(s.throw(0.6), null)
  assert.equal(s.move(1), true)
  assert.equal(s.move(1), false)
  assert.equal(s.move(-5), true)
  assert.equal(s.bench, 0)
})
test('a higher bench is hotter', () => {
  const low = new Steam(),
    high = new Steam()
  low.move(-1)
  high.move(1)
  for (let t = 0; t < 3; t += DT) (low.update(DT), high.update(DT))
  assert.ok(high.heat > low.heat + 0.1)
})
test('a careful hand and calm breaths win three stars, in summer and in winter', () => {
  const s = bathe(careful)
  assert.ok(s.good / s.time > 0.7, `share ${s.good / s.time}`)
  assert.ok(s.met.length >= 3, s.met.join())
  assert.equal(s.final, 'met', `peak ${s.peak}`)
  for (const winter of [false, true]) {
    const d = swim(
      winter,
      (q) => q.out,
      (q) => q.cold > 0.72
    )
    assert.ok(d.kept >= d.need, `${d.kept} breaths`)
    assert.equal(stars(s, d), 3)
  }
})
test('doing nothing ends, with no star and no harm', () => {
  const s = bathe(() => 0)
  assert.ok(s.t > LAST.at && s.t < LAST.at + LAST.wait + 4, `${s.t}`)
  assert.equal(s.final, 'none')
  const d = swim(
    false,
    () => false,
    () => false
  )
  assert.equal(d.kept, 0)
  assert.ok(stars(s, d) <= 1)
  assert.equal(stars(s, null), 0)
})
test('water without thought is not a good sauna', () => {
  const s = bathe(() => 1)
  assert.ok(s.good / s.time < 0.35, `share ${s.good / s.time}`)
})
test('holding all the time is no calm breath', () => {
  const d = swim(
    false,
    () => true,
    () => false
  )
  assert.equal(d.kept, 0)
})
test('staying longer does not pay', () => {
  const s = bathe(careful),
    way = (q) => q.out,
    good = swim(false, way, (q) => q.cold > 0.7),
    long = swim(false, way, () => false)
  assert.ok(points(s, long) < points(s, good))
  assert.ok(stars(s, long) >= 2)
})
test('every wish is asked once, in any order', () => {
  for (const rnd of [() => 0, () => 0.5, () => 0.99]) {
    const s = new Steam(plan(rnd)),
      said = []
    while (!s.done) said.push(...s.update(DT))
    for (const w of [...WISHES, LAST]) assert.equal(said.filter((q) => q === 'ask:' + w.id).length, 1)
  }
})
test('the last ladle can be too small, right or too big, and nothing can be thrown after it', () => {
  const end = (w) => bathe((s) => (s.wish?.id === 'last' ? (s.wish.t > 4 && !s.shut ? w : 0) : careful(s)))
  assert.equal(end(0.15).final, 'weak')
  assert.equal(end(1).final, 'strong')
  const s = new Steam([{ ...LAST, at: 0 }])
  s.update(DT)
  while (s.water < 0.5) s.update(DT, true)
  assert.ok(hit(s).steam > 0)
  s.water = 0.5
  assert.equal(hit(s), null)
})
test('a ladle that was filling when the last wish came does not count as the last one', () => {
  const s = new Steam(plan(() => 0))
  while (s.t < LAST.at - 0.3) s.update(DT)
  while (s.wish?.id !== 'last' || s.water < 0.6) s.update(DT, true)
  assert.ok(hit(s).steam > 0)
  assert.equal(s.shut, false)
  for (let t = 0; t < 3; t += DT) s.update(DT)
  while (s.water < 0.3) s.update(DT, true)
  hit(s)
  assert.equal(s.shut, true)
})
test('whoever misses a star hears the biggest reason', () => {
  const s = bathe(careful),
    way = (q) => q.out,
    up = (q) => q.cold > 0.7
  assert.equal(missed(s, null), 'calm')
  assert.equal(
    missed(
      bathe(() => 0),
      swim(false, way, up)
    ),
    'warm'
  )
  assert.ok([null, 'warm', 'asked', 'last'].includes(missed(s, swim(false, way, up))))
})
test('a weak throw falls short, a hard one hits the wall, and a full ladle needs more of a swing', () => {
  for (const w of [0.1, 0.5, 1]) {
    const [a, b] = reach(w)
    assert.ok(a > 0.25 && b < 0.9 && b - a > 0.25, `${w}: ${a} ${b}`)
    assert.equal(land(a - 0.12, w).where, 'short')
    assert.equal(land((a + b) / 2, w).where, 'stones')
    assert.equal(land(b + 0.12, w).where, 'wall')
  }
  assert.ok(reach(1)[0] > reach(0.1)[0])
  let last = 0
  for (let p = 0; p <= 1; p += 0.05) {
    const { d } = land(p, 0.5)
    assert.ok(d > last)
    last = d
  }
})
test('who looks past the stones misses them, whatever the swing', () => {
  const [a, b] = reach(0.6),
    p = (a + b) / 2
  assert.equal(land(p, 0.6, 0.3).where, 'stones')
  assert.ok(land(p, 0.6, 0.5).share < land(p, 0.6, 0.1).share)
  for (const side of [0.8, 1.5, 3]) {
    assert.equal(reach(0.6, side), null)
    for (const q of [0.1, p, 1]) assert.equal(land(q, 0.6, side).where, 'side')
    assert.ok(land(p, 0.6, side).share < 0.1)
  }
  const s = new Steam()
  s.water = 1
  assert.equal(s.throw(p, 1.2).where, 'side')
  assert.equal(s.misses, 1)
  assert.ok(s.update(DT).includes('side1'))
})
test('the needle goes there and back', () => {
  assert.equal(swing(0), 0)
  assert.ok(Math.abs(swing(NEEDLE) - 1) < 1e-9)
  assert.ok(swing(NEEDLE * 2) < 1e-9)
  assert.ok(Math.abs(swing(NEEDLE * 1.5) - 0.5) < 1e-9)
})
test('after three misses somebody else throws, and right', () => {
  const s = new Steam(),
    said = []
  const miss = (p) => {
    s.water = 0.6
    const got = s.throw(p)
    for (let t = 0; t < 1; t += DT) said.push(...s.update(DT))
    return got
  }
  assert.equal(miss(0.1).where, 'short')
  assert.equal(miss(1).where, 'wall')
  assert.equal(s.guest, null)
  miss(1)
  assert.equal(PATIENCE, 3)
  assert.deepEqual(
    said.filter((e) => /short|wall|guest/.test(e)),
    ['short1', 'wall2', 'guest']
  )
  assert.ok(s.guest)
  // nobody else touches the ladle, and nobody asks for anything meanwhile
  s.water = 0.5
  assert.equal(hit(s), null)
  const at = s.t - s.late
  for (let t = 0; t < 5; t += DT) s.update(DT, true)
  assert.ok(Math.abs(s.t - s.late - at) < 1e-6)
  s.show()
  for (let t = 0; t < 4; t += DT) s.update(DT)
  assert.ok(s.fits, `${s.heat} ${s.from} ${s.to}`)
  s.back()
  assert.equal(s.misses, 0)
  s.water = 0.5
  assert.ok(hit(s))
})
test('the one who shows it can throw the last ladle, too, but it is worth less', () => {
  const s = new Steam([{ ...LAST, at: 0 }])
  s.update(DT)
  for (let i = 0; i < 3; i++) {
    for (let t = 0; t < 1.6; t += DT) s.update(DT)
    s.water = 0.5
    s.throw(1)
  }
  assert.ok(s.guest && !s.final)
  for (let t = 0; t < 3; t += DT) s.update(DT)
  s.show()
  for (let t = 0; t < 2; t += DT) s.update(DT)
  s.back()
  while (!s.done) s.update(DT)
  assert.equal(s.final, 'guest')
})
test('the door takes the heat, and who sits in too much of it leaves', () => {
  const s = new Steam(),
    said = []
  s.air = 0.5
  for (let t = 0; t < 1; t += DT) s.update(DT)
  const h = s.heat
  s.peek = 0
  for (let t = 0; t < 3.7; t += DT) said.push(...s.update(DT))
  assert.ok(said.includes('peek'))
  assert.ok(s.heat < h * 0.75, `${h} ${s.heat}`)
  const q = new Steam(),
    out = []
  for (let t = 0; t < 20; t += DT) {
    q.air = 1
    out.push(...q.update(DT))
  }
  assert.equal(out.filter((e) => e === 'flee').length, 1)
  assert.equal(out.filter((e) => e === 'left').length, 1)
})
test('misses cost points', () => {
  const d = swim(
      false,
      (q) => q.out,
      (q) => q.cold > 0.7
    ),
    s = bathe(careful),
    clean = points(s, d)
  s.wasted = 3
  assert.ok(points(s, d) < clean)
  assert.equal(points(s, d), clean - 7)
})
