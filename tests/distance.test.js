import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { drawDistance } from '../src/distance.js'

test('low quality keeps the original light budgets even with a film link', () => {
  const d = drawDistance(true, 'cinematic')
  assert.equal(d.cinematic, false)
  assert.equal(d.tram, 0.6)
  assert.equal(d.vehicles, 1)
  assert.deepEqual(
    [d.kerbs, d.kerbHeight, d.kerbInterval, d.paint, d.paintHeight, d.paintBudget, d.plates],
    [58, 70, 6, 75, 90, 1400, 60]
  )
  for (const k of ['terrain', 'landmarks', 'facades', 'props', 'trees']) assert.equal(d[k], 1)
})

test('higher detail extends street coverage and supplies the extra paint instances', () => {
  const high = drawDistance(false)
  const film = drawDistance(false, 'cinematic')
  assert.equal(drawDistance(false, 'other').cinematic, false)
  assert.ok(film.tram > high.tram && film.vehicles > high.vehicles)
  for (const k of [
    'terrain',
    'landmarks',
    'facades',
    'props',
    'trees',
    'kerbs',
    'kerbHeight',
    'paint',
    'paintHeight',
    'paintBudget',
    'plates'
  ])
    assert.ok(film[k] > high[k], k)
  for (const profile of [high, film]) {
    assert.ok(profile.kerbs > 118 && profile.kerbHeight > 90)
    assert.ok(profile.paint >= profile.kerbs && profile.paintHeight >= profile.kerbHeight)
    assert.ok(profile.paintBudget >= 0.9 * 5600 * (profile.paint / 130) ** 2)
  }
})

test('a short camera move keeps its own copy of the midpoint and releases it on exit', () => {
  const shot = drawDistance(false, 'cinematic')
  const eye = new Vector3(100, 172, 210)
  const initial = eye.clone()
  shot.lock(eye)
  eye.z -= 60
  assert.deepEqual(shot.track(eye, true), initial)
  assert.equal(shot.track(eye, false), eye)
  assert.equal(shot.focus, null)
  shot.lock(initial)
  eye.x += 120
  assert.equal(shot.track(eye, true), eye)
  assert.equal(shot.focus, null)
  shot.lock(eye)
  shot.lock(null)
  assert.equal(shot.focus, null)
  const play = drawDistance(false)
  play.lock(initial)
  assert.equal(play.track(initial, true), initial)
  assert.equal(play.focus, null)
})

test('the lock includes the boundary, releases beyond it and has no effect on mobile', () => {
  const shot = drawDistance(false, 'cinematic')
  const mid = new Vector3(110, 180, 90)
  shot.lock(mid)
  assert.deepEqual(shot.track(new Vector3(110, 180, 186), true), mid)
  const outside = new Vector3(110, 180, 186.01)
  assert.equal(shot.track(outside, true), outside)
  assert.equal(shot.focus, null)
  const low = drawDistance(true, 'cinematic')
  low.lock(mid)
  assert.equal(low.focus, null)
})

test('panning the drone does not move the shadow coverage until a new take', () => {
  const shot = drawDistance(false, 'cinematic')
  const eye = new Vector3(110, 180, 90)
  const forward = new Vector3(0, 0, -1)
  shot.lock(eye)
  shot.track(eye, true, forward)
  forward.set(1, 0, 0)
  shot.track(eye, true, forward)
  assert.deepEqual(shot.direction, new Vector3(0, 0, -1))
  shot.lock(eye)
  shot.track(eye, true, forward)
  assert.deepEqual(shot.direction, forward)
  shot.track(eye, false, forward)
  assert.equal(shot.direction, null)
})
