import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GRAPHICS, preferences, profile, saveGraphics } from '../src/graphics.js'
import { drawDistance } from '../src/distance.js'

const options = (search = '', saved, legacy) => preferences(new URLSearchParams(search), saved, legacy)
const setup = (search, touch = false, dpr = 2) => profile(options(search), touch, dpr)
const ranges = (q) => drawDistance(q.low, q.range)

test('Auto preserves existing device defaults and respects a saved Low choice', () => {
  assert.equal(setup('').level, 'high')
  assert.equal(setup('', true).level, 'low')
  assert.equal(options('', null, '1').preset, 'low')
  assert.equal(options('', { preset: 'auto' }, '1').preset, 'auto')
  assert.equal(options('', null, '0').preset, 'auto')
  assert.equal(setup('q=high', true).level, 'high')
  assert.deepEqual(options('q=unknown&distance=no&scale=NaN', { preset: 'constructor', scale: '20' }), options())
})

test('higher presets increase the terrain, lighting and street detail budgets', () => {
  const tiers = ['low', 'medium', 'high', 'ultra'].map((name) => setup('q=' + name))
  assert.deepEqual(
    tiers.map((q) => q.hi),
    [false, false, true, true]
  )
  assert.deepEqual(
    tiers.map((q) => q.ao && q.aoMode),
    [false, 'Performance', 'Medium', 'Ultra']
  )
  assert.deepEqual(
    tiers.map((q) => q.shadow),
    [2048, 2048, 4096, 4096]
  )
  for (const field of ['kerbs', 'paint', 'paintBudget', 'plates', 'tram']) {
    const values = tiers.map((q) => ranges(q)[field])
    for (let i = 1; i < values.length; i++) assert.ok(values[i] > values[i - 1], field)
  }
  for (const field of ['landmarks', 'trees', 'terrain', 'props', 'vehicles', 'facades']) {
    const [low, medium, high, ultra] = tiers.map((q) => ranges(q)[field])
    assert.ok(ultra > high && high > medium && medium >= low, field)
  }
  assert.equal(ranges(tiers[3]).cinematic, true)
  assert.equal(ranges(tiers[3]).focus, null)
})

test('explicit links ignore saved overrides and Low always keeps its safe ranges', () => {
  const custom = options('q=high&scale=50&distance=cinematic')
  assert.deepEqual(options('q=high', custom), options('q=high'))
  assert.deepEqual(options('q=ultra', custom), options('q=ultra'))
  assert.deepEqual(options('', custom), custom)
  assert.equal(ranges(profile(custom, false, 1)).cinematic, true)
  assert.equal(ranges(setup('q=low&distance=cinematic')).kerbs, 58)
  assert.equal(ranges(setup('q=medium&distance=extended')).kerbs, 145)
  assert.equal(ranges(setup('q=ultra&distance=standard')).kerbs, 110)
})

test('render scale respects output resolution and does not change the preset', () => {
  for (const [dpr, native] of [
    [1, 1],
    [1.5, 1.5],
    [3, 2]
  ]) {
    for (const scale of [50, 75, 100]) {
      const q = setup('q=ultra&scale=' + scale, false, dpr)
      assert.equal(q.pr, (native * scale) / 100)
      assert.equal(q.adaptive, false)
      assert.equal(q.range, 'cinematic')
    }
  }
  assert.equal(setup('q=ultra').adaptive, true)
})

test('applying removes stale overrides and keeps the view, even with blocked storage', () => {
  const original = 'https://example.org/city/?q=low&scale=50&distance=extended&view=1&x=30&z=2&w=1&h=8&winter#place'
  const custom = options('q=medium&scale=75&distance=cinematic')
  for (const saved of [true, false]) {
    let entry
    const url = saveGraphics(new URL(original), custom, (k, v) => {
      assert.equal(k, GRAPHICS)
      if (saved) entry = JSON.parse(v)
      return saved
    })
    for (const k of ['q', 'distance', 'scale']) assert.equal(url.searchParams.has(k), !saved)
    assert.deepEqual(preferences(url.searchParams, entry, '1'), custom)
    assert.match(url.href, /view=1&x=30&z=2&w=1&h=8&winter/)
    assert.equal(url.hash, '#place')
  }
})
