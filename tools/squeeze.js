// The other half of src/squeeze.js: writes the tables when the game is built (vite.config.js). Every way of writing a column is
// tried and the shortest is kept. What comes out again is the same, bit by bit, except where a layout allows a step (`step`).
import { deflateSync } from 'node:zlib'
import { isDeepStrictEqual } from 'node:util'
import { BITS, DELTA, GRID, LAG, LAGBITS, LAGS, unsqueeze } from '../src/squeeze.js'

// a quick look at every eighth piece of 32 KB is enough to choose
const PIECE = 32768
const some = (b) =>
  b.length < PIECE * 16
    ? b
    : Buffer.concat(
        Array.from({ length: Math.ceil(b.length / PIECE / 8) }, (_, i) =>
          b.subarray(i * 8 * PIECE, (i * 8 + 1) * PIECE)
        )
      )
const size = (streams) =>
  streams.reduce((s, b) => s + (deflateSync(some(b), { level: 4 }).length * b.length) / (some(b).length || 1), 0)
const planes = (v, w) =>
  Array.from({ length: w }, (_, b) => {
    const p = Buffer.alloc(v.length)
    for (let i = 0; i < v.length; i++) p[i] = v[i] >>> (b * 8)
    return p
  })
const zigzag = (v) => v.map((x) => (x << 1) ^ (x >> 31))
const diff = (q) => q.map((x, i) => (i ? (x - q[i - 1]) | 0 : x))
function lag(q) {
  const code = Buffer.alloc(q.length),
    fresh = [],
    delta = []
  for (let i = 0; i < q.length; i++) {
    const k = LAGS.findIndex((l) => i >= l && q[i - l] === q[i])
    code[i] = k + 1
    if (k < 0) {
      fresh.push(q[i])
      delta.push(i ? (q[i] - q[i - 1]) | 0 : q[i])
    }
  }
  return [code, Int32Array.from(fresh), Int32Array.from(delta)]
}
// q: Int32Array -> the shortest [way, streams]
function best(q, w, row) {
  const ways = []
  ways.push([[BITS, 0], planes(q, w)])
  // the difference of two numbers of 32 bits can take 33: only for numbers that are not that large
  if (w < 4 || !q.some((x) => x > 0x3fffffff || x < -0x3fffffff)) {
    // of 2 bytes and fewer: the difference must fit again
    const fits = (v) => w === 4 || !v.some((x) => x >>> 0 >= 2 ** (8 * w))
    const [code, , delta] = lag(q),
      z = zigzag(delta),
      d = zigzag(diff(q))
    if (fits(d)) ways.push([[DELTA, 0], planes(d, w)])
    if (fits(z))
      ways.push([
        [LAG, 0],
        [code, ...planes(z, w)]
      ])
    if (row) {
      const g = zigzag(
        q.map((x, i) => {
          const c = i % row
          return x - (c ? q[i - 1] : 0) - (i >= row ? q[i - row] : 0) + (c && i >= row ? q[i - row - 1] : 0)
        })
      )
      if (fits(g)) ways.push([[GRID, 0, row], planes(g, w)])
    }
  }
  if (!row) {
    const [code, fresh] = lag(q)
    ways.push([
      [LAGBITS, 0],
      [code, ...planes(fresh, w)]
    ])
  }
  return ways.map((x) => [size(x[1]), ...x]).sort((a, b) => a[0] - b[0])[0]
}
const wrap = (head, streams) => {
  const h = Buffer.from(JSON.stringify(head)),
    n = Buffer.alloc(4)
  n.writeUInt32LE(h.length)
  return Buffer.concat([n, h, ...streams])
}

/** parts: [{ w, n, at: [[offset, rows], ...], step: [per column: 0 = exact, 1000 = floats to 1/1000], row: a map with rows so long }]; together they must cover all of `buf` */
export function squeeze(buf, parts) {
  const src = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length),
    streams = [],
    covered = parts.reduce((s, p) => s + p.at.reduce((t, a) => t + a[1], 0) * p.w * p.n, 0)
  if (covered !== buf.length) throw Error(`the parts cover ${covered} of ${buf.length} bytes`)
  const head = { size: buf.length, parts: [] }
  for (const { w, n, at, step = [], row } of parts) {
    const A = new (w === 4 ? Int32Array : w === 2 ? Uint16Array : Uint8Array)(src, 0, Math.floor(buf.length / w)),
      F = w === 4 ? new Float32Array(src, 0, A.length) : null,
      count = at.reduce((s, a) => s + a[1], 0),
      c = []
    for (let k = 0; k < n; k++) {
      const q = new Int32Array(count)
      let i = 0
      for (const [off, rows] of at) {
        for (let r = 0, o = off / w + k; r < rows; r++, o += n) {
          const v = step[k] ? Math.round(F[o] * step[k]) : A[o]
          if (step[k] && !(Math.abs(v) < 0x3fffffff)) throw Error('a number is too large for its step')
          q[i++] = v
        }
      }
      const [, way, s] = best(q, w, row)
      way[1] = step[k] || 0
      c.push(way)
      streams.push(...s)
    }
    head.parts.push({ w, n, at, c })
  }
  return wrap(head, streams)
}

const scaleOf = (v) =>
  [1, 10, 100, 1000, 1e4, 1e5].find((s) => v.every((x) => Math.round(x * s) / s === x && Math.abs(x * s) < 0x3fffffff))
/** where: ['decks:3', 'walk.p:0']: lists of numbers in a JSON object, with how many numbers stand before the points x, z, x, z, ... */
export function squeezeJSON(text, where) {
  const plain = JSON.stringify(JSON.parse(text)), // -0 becomes 0
    json = JSON.parse(plain),
    whole = JSON.parse(plain),
    head = { json, lists: [] },
    streams = []
  for (const w of where) {
    const [p, hs] = w.split(':'),
      h = +hs,
      [key, sub] = p.split('.'),
      L = json[key],
      get = (e) => (sub ? e[sub] : e)
    if (
      !L ||
      !L.every(
        (e) => Array.isArray(get(e)) && get(e).length >= h && !((get(e).length - h) % 2) && get(e).length < 65536
      )
    )
      continue
    const cols = Array.from({ length: h }, (_, k) => L.map((e) => get(e)[k])),
      X = [],
      Y = []
    for (const e of L)
      for (let i = h, a = get(e); i < a.length; i += 2) {
        X.push(a[i])
        Y.push(a[i + 1])
      }
    const all = [...cols, X, Y],
      s = all.map(scaleOf)
    if (s.some((x) => !x)) continue
    const c = []
    const put = (q, wd) => {
      const [, way, st] = best(Int32Array.from(q), wd)
      c.push(way)
      streams.push(...st)
    }
    put(
      L.map((e) => get(e).length),
      2
    )
    all.forEach((v, k) =>
      put(
        v.map((x) => Math.round(x * s[k])),
        4
      )
    )
    head.lists.push({ p, h, s, n: L.length, t: X.length, c })
    L.forEach((e, i) => (sub ? (e[sub] = 0) : (L[i] = 0)))
  }
  const out = wrap(head, streams)
  if (!isDeepStrictEqual(unsqueeze(out.buffer.slice(out.byteOffset, out.byteOffset + out.length)), whole))
    throw Error('a list does not come back')
  return out
}

/** One of TABLES (src/packed.js), ready for gzip. read(f) gives the bytes of a file of public/. */
export function layout(f, read) {
  const b = read(f),
    json = (f) => JSON.parse(read(f)),
    all = (w, n, more) => squeeze(b, [{ w, n, at: [[0, b.length / w / n]], ...more }])
  if (f.endsWith('meta.json')) return squeezeJSON(b, ['decks:3', 'coll:0', 'walk.p:0', 'roads.p:0'])
  if (f.endsWith('world.bin')) {
    // places and patterns to the millimetre, normals and colours as they are, then the triangles
    const L = json('data/meta.json').chunks.filter((c) => c[2])
    return squeeze(b, [
      { w: 4, n: 8, at: L.map(([o, v]) => [o, v]), step: [1000, 1000, 1000, 0, 1000, 1000, 0, 0] },
      { w: 4, n: 1, at: L.map(([o, v, i]) => [o + v * 32, i]) }
    ])
  }
  if (f.endsWith('walls.bin')) {
    const { quads, qbytes, runs, nt } = json('data/walls.json')
    return squeeze(b, [
      { w: 2, n: 14, at: [[0, quads]] },
      { w: 4, n: nt * 4, at: [[qbytes, runs]] }
    ])
  }
  if (f.endsWith('terrain.bin')) return all(2, 1, { row: json('data/meta.json').nx })
  if (f.endsWith('far.bin')) return all(2, 2, { row: json('data/meta.json').far[0] })
  if (f.endsWith('anim.bin')) return all(2, json('photo/models/people/anim.json').width * 4)
  if (f.endsWith('water_v.bin')) return all(4, 5)
  if (f.endsWith('trees.bin')) return all(4, 4)
  return all(4, 1)
}
