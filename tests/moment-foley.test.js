import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { Foley } from '../src/moments/foley.js'
import { Sounds } from '../src/moments/sauna/sounds.js'
const root = new URL('../public/photo/reference/', import.meta.url)
const idx = JSON.parse(readFileSync(new URL('index.json', root))).audio
const banks = {
  sauna: [
    'loyly',
    'scoop',
    'tap',
    'drip',
    'plunge',
    'splash',
    'wall',
    'floor',
    'runoff',
    'stone',
    'fire',
    'lake',
    'bench',
    'open',
    'close'
  ],
  bus: ['open', 'close'],
  trout: ['fish'],
  penalty: ['puck'],
  kyykka: ['wood']
}
test('each Moment ships both codecs and non-overlapping takes', () => {
  for (const [id, names] of Object.entries(banks)) {
    const bank = idx['moment_' + id]
    for (const ext of ['mp3', 'ogg']) assert.ok(statSync(new URL(bank[ext], root)).size > 1000)
    assert.deepEqual(Object.keys(bank.takes).sort(), names.sort())
    let end = 0
    for (const [off, len] of Object.values(bank.takes)
      .flat()
      .sort((a, b) => a[0] - b[0])) {
      assert.ok(off >= end && len > 0)
      end = off + len
    }
  }
})
function fixture() {
  const starts = [],
    stops = [],
    loaded = []
  const node = {
    connect(next) {
      return next
    },
    disconnect() {}
  }
  const x = {
    currentTime: 3,
    createGain: () => ({
      ...node,
      gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} }
    }),
    createBufferSource: () => ({
      ...node,
      playbackRate: {},
      start(...args) {
        starts.push(args)
      },
      stop(t) {
        stops.push(t)
      }
    })
  }
  const s = { x, idx, awake: true, ready: Promise.resolve(), buf: (k) => loaded.push(k), set() {} }
  const fx = new Foley(s, 'sauna')
  return { fx, s, starts, stops, loaded }
}
test('only the selected bank loads, missing or suspended audio falls back without queuing a hit', async () => {
  const { fx, s, starts, loaded } = fixture()
  fx.load()
  await s.ready
  assert.deepEqual(loaded, ['moment_sauna'])
  s.awake = false
  assert.equal(fx.play({}, 'scoop', 1), false)
  s.awake = true
  s.buf = () => null
  assert.equal(fx.play({}, 'scoop', 1), false)
  assert.equal(starts.length, 0)
})
test('consecutive scoops alternate, and a short hiss ends at the requested time even with pitch variation', () => {
  const { fx, starts } = fixture()
  fx.play({}, 'scoop', 1)
  fx.play({}, 'scoop', 1)
  assert.notEqual(starts[0][1], starts[1][1])
  fx.play({}, 'loyly', 1, { rate: 1.2, seconds: 2 })
  assert.equal(starts[2][2], 2.4)
})
test('one continuous fire fades into water and stop retires all voices', () => {
  const { fx, starts, stops } = fixture()
  for (let i = 0; i < 60; i++) fx.play({}, 'fire', 0.4, { loop: true })
  assert.equal(starts.length, 1)
  fx.play({}, 'lake', 0.4, { loop: true })
  assert.equal(stops.length, 1)
  assert.equal(fx.bed.name, 'lake')
  fx.stop()
  assert.equal(fx.bed, null)
  for (const voice of fx.voices) voice.source.onended()
  assert.equal(fx.voices.size, 0)
})
test('the evaporated share controls the level, brightness and duration of steam', () => {
  const hits = []
  const sauna = new Sounds({ awake: false }, { play: (_, name, v, o) => hits.push({ name, v, ...o }) })
  sauna.hiss(0.1)
  sauna.hiss(1)
  sauna.splat(0.6, true)
  sauna.splash(1.2)
  assert.deepEqual(
    hits.map((h) => h.name),
    ['loyly', 'loyly', 'wall', 'runoff', 'floor', 'plunge']
  )
  for (const k of ['v', 'cut', 'seconds']) assert.ok(hits[0][k] < hits[1][k])
})
test('a wall hit leads the runoff and falling water, a short throw only hits the floor', () => {
  const hits = []
  const sauna = new Sounds({ awake: false }, { play: (_, name, v, o) => hits.push({ name, v, ...o }) })
  sauna.splat(1, true, { x: 1, y: 1.4, z: -1 })
  sauna.splat(0.2, false)
  sauna.stones(0.9)
  assert.deepEqual(
    hits.map((h) => h.name),
    ['wall', 'runoff', 'floor', 'floor', 'stone']
  )
  assert.ok(hits[1].at > 0 && hits[2].at > hits[1].at)
  for (const h of hits.slice(1, 4)) assert.ok(h.v < hits[0].v / 2)
})
test('turning moves a fixed source across the ears and more distant sources lose level and treble', () => {
  const sauna = new Sounds({ set: (p, v) => (p.value = v) })
  const src = { point: { x: 0, y: 1, z: -1 }, filter: { frequency: {} }, level: { gain: {} }, stereo: { pan: {} } }
  sauna.sources.set('stove', src)
  sauna.listen({ x: 0, y: 1, z: 0 }, 0.8)
  const { gain } = src.level,
    { frequency } = src.filter,
    near = gain.value,
    bright = frequency.value
  assert.ok(src.stereo.pan.value > 0.5)
  sauna.listen({ x: 0, y: 1, z: 3 }, -0.8)
  assert.ok(src.stereo.pan.value < -0.5)
  assert.ok(gain.value < near && frequency.value < bright)
})
