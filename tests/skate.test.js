import test from 'node:test'
import assert from 'node:assert/strict'
import { BEAT, DRIVE, EDGE, LENGTH, journey, push, advance, split } from '../src/skate/glide.js'
import { point, facing } from '../src/skate/trail.js'
import { atRental, skateLink, rental } from '../src/skate/landing.js'
import { sing } from '../src/skate/sing.js'
import { visitor, admit, serve, cafeAction } from '../src/skate/visit.js'
import { wallet, prices } from '../src/wallet.js'

test('one café ticket covers the table, a walk and coming back inside', () => {
  const guest = visitor(),
    money = wallet(
      () => {},
      () => {}
    )
  assert.equal(prices.kota, 250)
  const initial = money.balance
  serve(guest, 0)
  assert.equal(guest.ordered, false)
  assert.ok(admit(guest, money))
  serve(guest, 1)
  serve(guest, 2)
  serve(guest, 2.1)
  assert.equal(guest.sip, Infinity)
  serve(guest, 3)
  assert.ok(admit(guest, money))
  serve(guest, 4)
  assert.equal(guest.sip, 3)
  assert.equal(money.balance, initial - prices.kota)
  const refused = visitor()
  assert.equal(admit(refused, { buy: () => false }), false)
  serve(refused, 5)
  assert.deepEqual(refused, visitor())
})

test('meal, playback, jump and movement keys cannot send a guest home', () => {
  for (const view of ['door', 'bench', 'side', 'table', 'stage']) {
    for (const finished of [false, true]) {
      for (const key of ['KeyW', 'KeyJ', 'KeyE', 'Enter', 'KeyK', 'KeyF', 'Escape', 'KeyL', 'KeyC', 'KeyV', 'KeyP']) {
        const action = cafeAction(key, view, finished, false)
        assert.ok(!['confirmSkate', 'returnNow'].includes(action))
        if (key !== 'KeyP' || view !== 'door') assert.notEqual(action, 'admit')
      }
    }
  }
  assert.equal(cafeAction('KeyE', 'table', true, false), undefined)
  assert.equal(cafeAction('KeyE', 'stage', true, false), 'toggleSong')
  assert.equal(cafeAction('Escape', 'stage', true, false), 'backTrip')
  assert.equal(cafeAction('Escape', 'stage', true, true), 'stay')
  assert.equal(cafeAction('KeyL', 'stage', true, true), undefined)
  assert.equal(cafeAction('KeyK', 'stage', true, true), 'confirmSkate')
  assert.equal(cafeAction('KeyF', 'stage', true, true), 'returnNow')
})

test('the recorded verses use the soloist and the refrains use all four voices', () => {
  const levels = []
  for (const t of [16, 54, 94, 105]) {
    sing(levels, t, 0.8)
    assert.deepEqual(levels, [0, 0, 0, 0.8])
  }
  for (const t of [7, 41, 79, 118, 134]) {
    sing(levels, t, 0.8)
    assert.ok(levels.every((v) => v > 0 && v <= 0.8))
    sing(levels, t, 0)
    assert.deepEqual(levels, [0, 0, 0, 0])
  }
  sing(levels, 16, 0.5, true)
  assert.ok(levels.every((v) => v > 0))
})

test('the shortcut reaches the winter counter on foot and respects explicit positions', () => {
  const q = new URLSearchParams('skate&h=18')
  assert.equal(skateLink(q), true)
  assert.ok(q.has('winter'))
  assert.equal(q.get('h'), '18')
  const p = { x: Number(q.get('x')), y: 95.43, z: Number(q.get('z')) }
  assert.ok(atRental({ mode: 'walk', snow: 1, p }))
  assert.ok(!atRental({ mode: 'walk', snow: 0, p }))
  assert.ok(!atRental({ mode: 'drive', snow: 1, p }))
  assert.ok(!atRental({ mode: 'walk', snow: 1, p: { ...p, y: 102 } }))
  assert.ok(!atRental({ mode: 'walk', snow: 1, p: point(18) }))
  assert.ok(Math.hypot(rental.x - point(0).x, rental.z - point(0).z) < 6)
  const shared = new URLSearchParams('skate&x=10&z=22')
  assert.equal(skateLink(shared), false)
  assert.equal(shared.toString(), 'skate=&x=10&z=22')
})

function skate(interval = BEAT, back = false, limit = 500) {
  const r = journey(back)
  while (r.time < limit && !r.arrived) {
    push(r, r.side === -1 ? 1 : -1)
    advance(r, interval)
  }
  return r
}

test('a kick builds pressure over the contact phase and then glides', () => {
  const r = journey()
  assert.ok(push(r, 1))
  assert.equal(r.speed, 0)
  assert.equal(push(r, -1), false)
  assert.equal(r.strokes, 1)
  advance(r, DRIVE / 2)
  const midway = r.speed
  advance(r, DRIVE / 2)
  const peak = r.speed
  assert.ok(midway > peak * 0.46 && midway < peak * 0.54)
  advance(r, BEAT - DRIVE)
  assert.ok(r.s > 0 && r.speed < peak && r.speed > peak * 0.92)
  const coast = r.speed
  assert.equal(push(r, 1), false)
  assert.equal(r.speed, coast)
  for (let i = 0; i < 6; i++) {
    assert.ok(push(r, -r.side))
    assert.ok(r.perfect)
    advance(r, BEAT)
  }
  assert.equal(r.chain, 6)
  assert.ok(r.power > 1.1)
  advance(r, 1)
  assert.equal(r.chain, 0)
  assert.equal(r.best, 6)
  assert.ok(r.speed > 0)
  advance(r, 4, true)
  assert.equal(r.speed, 0)
  assert.ok(push(r, -r.side))
})

test('holding A edges left off the right foot and holding D mirrors the motion', () => {
  for (const back of [false, true])
    for (const side of [-1, 1]) {
      const hold = journey(back),
        tap = journey(back)
      push(hold, side)
      push(tap, side)
      assert.equal(hold.pushingFoot, -side)
      advance(hold, 1.6, false, true)
      advance(tap, 1.6)
      assert.ok(side * hold.offset > side * tap.offset + 0.25)
      assert.equal(hold.speed, tap.speed)
      advance(hold, 6, false, true)
      assert.ok(side * hold.offset > EDGE - 0.25 && Math.abs(hold.offset) <= EDGE)
      assert.equal(hold.strokes, 1)
      push(hold, -side)
      assert.equal(hold.pushingFoot, side)
      advance(hold, 2.4, false, true)
      assert.ok(hold.offset * side < 0)
    }
})

test('preview coasts through the last 65 metres on either leg', () => {
  for (const back of [true, false]) {
    const r = journey(back, true)
    assert.equal(r.s, LENGTH - 65)
    advance(r, 20)
    assert.ok(r.preview && r.arrived)
    assert.equal(r.strokes, 0)
    assert.ok(r.time > 10 && r.time < 15)
  }
})

test('steady rhythm beats mashing, relaxed skating still reaches the cafe', () => {
  const steady = skate(BEAT)
  assert.equal(steady.s, LENGTH)
  assert.ok(steady.time > 165 && steady.time < 205)
  assert.ok(skate(0.33, false, steady.time).s < LENGTH * 0.25)
  assert.ok(skate(0.4).time > steady.time * 1.35)
  for (const gap of [0.72, 1.05, 1.5, 1.85, 2.4]) {
    const slower = skate(gap)
    assert.equal(slower.arrived, true)
    assert.ok(slower.time < 300 && slower.time > steady.time)
  }
  assert.equal(split(181.2), '3:01')
})

test('out and back finish at rest, lock the clock and preserve the outward split', () => {
  const out = skate(),
    home = skate(BEAT, true)
  assert.ok(home.time < out.time)
  for (const r of [out, home]) {
    assert.ok(r.arrived)
    assert.equal(r.speed, 0)
    assert.equal(r.s, LENGTH)
    const result = { ...r }
    push(r, -r.side)
    advance(r, 60)
    assert.deepEqual(r, result)
  }
})

test('the 1500m route stays continuous and each sample is about a metre apart', () => {
  for (let i = 0; i < LENGTH; i++) {
    assert.ok(Math.abs(point(i).distanceTo(point(i + 1)) - 1) < 0.01)
    assert.ok(Math.cos(facing(i) - facing(i + 1)) > 0.99)
    assert.ok(Math.abs(point(i).distanceTo(point(i, 1)) - 1) < 0.01)
  }
})

test('frame rate has negligible effect on glide, lateral movement and timing', () => {
  const sim = (n) => {
    const r = journey()
    for (let i = 0; i < 80; i++) {
      push(r, i % 2 ? -1 : 1)
      for (let f = 0; f < n; f++) advance(r, BEAT / n)
    }
    return r
  }
  const a = sim(22),
    b = sim(104)
  assert.ok(Math.abs(a.s - b.s) < 0.05)
  assert.ok(Math.abs(a.offset - b.offset) < 0.005)
  assert.equal(a.best, b.best)
})
