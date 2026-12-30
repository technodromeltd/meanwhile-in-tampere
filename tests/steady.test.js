import test from 'node:test'
import assert from 'node:assert/strict'
import { steady } from '../src/steady.js'
import { mayRestart, guard, faults, keepPlace } from '../src/guard.js'
import { read, readJSON, write } from '../src/store.js'

const answers =
  (...list) =>
  async () => {
    answers.n++
    const a = list.length > 1 ? list.shift() : list[0]
    if (a instanceof Error) throw a
    return { status: a, ok: a < 400 }
  }

test('a file is asked for again when the host or the network stumbles', async () => {
  answers.n = 0
  assert.equal((await steady('a', undefined, answers(522, new TypeError('network'), 200), [0, 0, 0])).status, 200)
  assert.equal(answers.n, 3)
})

test('a missing file is an answer, and nobody asks for ever', async () => {
  answers.n = 0
  assert.equal((await steady('a', undefined, answers(404), [0, 0, 0])).status, 404)
  assert.equal(answers.n, 1)
  answers.n = 0
  assert.equal((await steady('a', undefined, answers(503), [0, 0, 0])).status, 503)
  assert.equal(answers.n, 4)
  await assert.rejects(steady('a', undefined, answers(new TypeError('network')), [0, 0]), TypeError)
  answers.n = 0
  await assert.rejects(steady('a', undefined, answers(new DOMException('x', 'AbortError')), [0, 0]))
  assert.equal(answers.n, 1)
})

test('after a lost graphics card the page starts itself again once, not in a circle', () => {
  assert.equal(mayRestart(0, 1e12), true)
  assert.equal(mayRestart(NaN, 1e12), true)
  assert.equal(mayRestart(1e12, 1e12 + 5e3), false)
  assert.equal(mayRestart(1e12, 1e12 + 9e5), true)
})

test('a system that throws is left out and named, the arguments reach it', (t) => {
  t.mock.method(console, 'error', () => {})
  let sum = 0
  const o = {
    update(a, b) {
      sum += a + b
      if (a > 5) throw new Error('too much')
    }
  }
  guard('thing', o)
  o.update(1, 2)
  for (let i = 0; i < 12; i++) o.update(6, 0)
  assert.equal(sum, 75)
  assert.equal(console.error.mock.callCount(), 2) // the first and the tenth
  assert.deepEqual(
    faults().find((f) => f[0].startsWith('thing')),
    ['thing.update: too much', 12]
  )
})

test('storage that is forbidden or damaged does not stop the game', () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'),
    put = (get) => Object.defineProperty(globalThis, 'localStorage', { get, configurable: true })
  put(() => {
    throw new DOMException('denied', 'SecurityError')
  })
  assert.equal(read('a'), null)
  assert.equal(write('a', 1), false)
  assert.deepEqual(readJSON('a', []), [])
  for (const [kept, other, want] of [
    ['["x"]', [], ['x']],
    ['{"x":1}', [], []],
    ['nonsense', {}, {}],
    ['null', {}, {}],
    ['7', [], []]
  ]) {
    put(() => ({ getItem: () => kept }))
    assert.deepEqual(readJSON('a', other), want)
  }
  if (old) Object.defineProperty(globalThis, 'localStorage', old)
  else delete globalThis.localStorage
})

test('a place that is not a number goes back to where all was well', (t) => {
  t.mock.method(console, 'error', () => {})
  const S = {
      p: {
        x: 1,
        y: 2,
        z: 3,
        set(x, y, z) {
          Object.assign(this, { x, y, z })
        }
      },
      yaw: 0.5,
      pitch: 0,
      v: 4,
      car: { x: 9, y: 9, z: 9, a: 0, p: 0, r: 0 },
      mode: 'drive'
    },
    back = t.mock.fn(),
    look = keepPlace(S, back)
  assert.equal(look(), true)
  S.p.x = 5
  look()
  S.p.x = S.v = S.car.a = NaN
  S.p.y = Infinity
  assert.equal(look(), false)
  assert.deepEqual([S.p.x, S.p.y, S.p.z, S.v, S.car.a, S.car.x], [5, 2, 3, 0, 0.5, 9])
  assert.equal(back.mock.callCount(), 1)
  assert.equal(look(), true)
})
