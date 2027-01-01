import test from 'node:test'
import assert from 'node:assert/strict'
import { Steam, Dip, WISHES, LENGTH, LIMITS, LAG, points } from '../src/moments/sauna/rules.js'
import { starsOf } from '../src/moments/score.js'

const DT = 1 / 60
/** plays the steam with a way to decide: how much water for this moment, 0: wait */
function bathe(plan, steam = new Steam()) {
  let want = 0
  while (!steam.done) {
    if (!want && (want = plan(steam))) want = Math.max(0.1, want)
    const fill = want > 0 && steam.water < want
    steam.update(DT, fill)
    if (want && steam.water >= want) {
      steam.throw()
      want = 0
    }
  }
  return steam
}
// somebody who waits for what is on its way before he throws more
const careful = (s) => {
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
  s.throw()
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
    s.throw()
    for (let t = 0; t < 4; t += dt) s.update(dt)
    return s.air
  })
  assert.ok(Math.abs(got[0] - got[1]) < 0.02, got.join(' '))
})
test('wet stones give less and recover', () => {
  const s = new Steam(),
    give = () => ((s.water = 1), s.throw())
  const first = give(),
    second = give()
  assert.ok(second < first * 0.7)
  for (let t = 0; t < 9; t += DT) s.update(DT)
  assert.ok(give() > first * 0.95)
})
test('an empty ladle is nothing, and the benches end', () => {
  const s = new Steam()
  assert.equal(s.throw(), null)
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
  assert.ok(s.t >= LENGTH && s.t < LENGTH + 1)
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
test('every wish is asked once and told once', () => {
  const s = new Steam(),
    said = []
  while (!s.done) said.push(...s.update(DT))
  for (const w of WISHES) assert.equal(said.filter((q) => q === 'ask:' + w.id).length, 1)
})
