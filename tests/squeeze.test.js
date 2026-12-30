import test from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { open, unsqueeze } from '../src/squeeze.js'
import { squeeze, squeezeJSON } from '../tools/squeeze.js'

const back = (b) => unsqueeze(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))

test('tables of whole numbers come back bit by bit, whichever way is shortest', () => {
  for (const [w, T] of [
    [1, Uint8Array],
    [2, Uint16Array],
    [4, Uint32Array]
  ]) {
    const top = 2 ** (8 * w) - 1,
      kinds = {
        ramp: (i) => i % (top + 1),
        jumps: (i) => (i % 3 ? top : 0),
        blocks: (i) => (Math.floor(i / 7) * 7919) % (top + 1),
        noise: (i) => Math.floor(Math.abs(Math.sin(i * 12.9898) * 43758.5453) * 1e5) % (top + 1)
      }
    for (const [name, f] of Object.entries(kinds))
      for (const [n, row] of [[1, 40], [1], [4]]) {
        const a = T.from({ length: 1600 }, (_, i) => f(i)),
          b = Buffer.from(a.buffer)
        assert.deepEqual(
          new T(back(squeeze(b, [{ w, n, at: [[0, 1600 / n]], row }]))),
          a,
          `${w} bytes, ${name}, ${n} in a row, map ${row}`
        )
      }
  }
})

test('floats with a step keep it, equal ones stay equal, and pieces with gaps between find their places', () => {
  const f = Float32Array.from({ length: 600 }, (_, i) => (i % 5 ? Math.sin(i) * 1900 : -12.34)),
    u = new Uint32Array(f.buffer)
  // two pieces of rows (x, bits), a list of other numbers between them
  const at = [
      [0, 100],
      [1600, 100]
    ],
    out = back(
      squeeze(Buffer.from(f.buffer), [
        { w: 4, n: 2, at, step: [1000, 0] },
        { w: 4, n: 1, at: [[800, 200]] }
      ])
    ),
    F = new Float32Array(out),
    U = new Uint32Array(out)
  for (let i = 0; i < 600; i++) {
    const stepped = (i < 200 || i >= 400) && !(i % 2)
    if (stepped) assert.ok(Math.abs(F[i] - f[i]) < 0.00065, `${F[i]} ${f[i]}`)
    if (!stepped || !(i % 5)) assert.equal(U[i], u[i])
  }
  assert.throws(() => squeeze(Buffer.from(f.buffer), [{ w: 4, n: 2, at }]), /cover/)
})

test('lists of numbers in JSON come back equal; what does not fit stays as it is', async () => {
  const json = {
    name: 'Tampere',
    decks: [
      [0.0123, -0.5, 101.166, -816.6, 40, -816.1, 43.3, 5, 6.25],
      [0, 0, 7, 1, 2],
      [0, 0, 7]
    ],
    walk: [
      { w: 3.4, p: [1.1, 2.2, 3.3, 4.4] },
      { w: 1, p: [] }
    ],
    odd: [[1, 2, 3]],
    fine: [[1 / 3, 2]]
  }
  const b = squeezeJSON(JSON.stringify(json), ['decks:3', 'walk.p:0', 'odd:0', 'fine:0', 'missing:0'])
  assert.deepEqual(back(b), json)
  assert.deepEqual(await open(new Blob([gzipSync(b)])), json)
})
