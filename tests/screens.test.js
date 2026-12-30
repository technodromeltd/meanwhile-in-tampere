import test from 'node:test'
import assert from 'node:assert/strict'
import { notch, day, dayText, button } from '../src/screen.js'

const turn = (list, v = 30) => list.reduce((s, e) => s * 0.9 ** notch(e), v)

test('one stroke on a trackpad changes a scale no more than the same way on a mouse wheel', () => {
  const mouse = [{ deltaY: 100, deltaMode: 0 }]
  const pad = Array.from({ length: 25 }, () => ({ deltaY: 4, deltaMode: 0 }))
  assert.ok(Math.abs(turn(mouse) - turn(pad)) < 1e-9)
  assert.equal(notch({ deltaY: 0, deltaMode: 0 }), 0, 'a sideways stroke changes nothing')
  assert.equal(notch({ deltaY: 900, deltaMode: 0 }), 1)
  assert.equal(notch({ deltaY: -4, deltaMode: 1 }), -1)
})

test('every season has a date of its own', () => {
  const all = [{ snow: 0 }, { snow: 0, frost: 1 }, { snow: 1 }]
  assert.equal(new Set(all.map((S) => dayText(S))).size, 3)
  assert.equal(new Set(all.map((S) => String(day(S)))).size, 3)
})

test('the buttons are named as they are printed on the controller', () => {
  assert.deepEqual(
    ['R2', 'L3', 'A', 'Share', 'D-pad ↓'].map((n) => button('Y', n)),
    ['RT', 'LS', 'A', 'View', 'D-pad ↓']
  )
  assert.deepEqual(
    ['R2', 'L3', 'A', 'Share', 'D-pad ↓'].map((n) => button('△', n)),
    ['R2', 'L3', '✕', 'Share', 'D-pad ↓']
  )
})
