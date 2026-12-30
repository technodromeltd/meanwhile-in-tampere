// Tables of numbers in the form that gzip likes: column after column, each as the difference to the row before it (or as "the same as
// n rows ago"), and of each number the low bytes first, then the next. tools/squeeze.js writes this when the game is built, this file
// reads it back (squeeze.work.js, off the page). src/packed.js lists which file goes this way.
//
//   uint32 length of the header, header (JSON), streams of bytes one after another
//   header { size, parts: [{ w: bytes of a number, n: numbers in a row, at: [[offset, rows], ...], c: [column, ...] }], json, lists }
//   column [way, scale, row length (GRID)]: scale 0 = the bits as they are, otherwise a float that is the number / scale
export const BITS = 0, // the bytes as they are
  DELTA = 1, // difference to the row before
  LAG = 2, // a byte a row: 0 = a new number, k = the same as LAGS[k - 1] rows ago; new numbers as the difference to the row before
  LAGBITS = 3, // the same, new numbers as they are
  GRID = 4 // a map of heights: difference to what the neighbours above and to the left let expect
export const LAGS = [1, 2, 3, 4, 6, 8]
const view = (w) => (w === 4 ? Uint32Array : w === 2 ? Uint16Array : Uint8Array)

/** Streams of `count` numbers -> Int32Array. `next(n)` gives the next n bytes. */
export function column([way, , row], w, count, next) {
  const q = new Int32Array(count),
    code = way === LAG || way === LAGBITS ? next(count) : null
  let m = count
  if (code) {
    m = 0
    for (let i = 0; i < count; i++) if (!code[i]) m++
  }
  const v = code ? new Int32Array(m) : q,
    p0 = next(m),
    p1 = w > 1 ? next(m) : null,
    p2 = w > 2 ? next(m) : null,
    p3 = w > 2 ? next(m) : null
  if (p2) for (let i = 0; i < m; i++) v[i] = p0[i] | (p1[i] << 8) | (p2[i] << 16) | (p3[i] << 24)
  else if (p1) for (let i = 0; i < m; i++) v[i] = p0[i] | (p1[i] << 8)
  else v.set(p0)
  if (way !== BITS && way !== LAGBITS) for (let i = 0; i < m; i++) v[i] = (v[i] >>> 1) ^ -(v[i] & 1)
  if (way === DELTA) for (let i = 1; i < count; i++) q[i] += q[i - 1]
  else if (code)
    for (let i = 0, k = 0; i < count; i++) {
      const c = code[i]
      q[i] = c ? q[i - LAGS[c - 1]] : way === LAG && i ? q[i - 1] + v[k++] : v[k++]
    }
  else if (way === GRID)
    for (let i = 0; i < count; i++) {
      const x = i % row,
        a = x ? q[i - 1] : 0,
        b = i >= row ? q[i - row] : 0
      q[i] += a + b - (x && i >= row ? q[i - row - 1] : 0)
    }
  return q
}
export function unsqueeze(buffer) {
  const len = new DataView(buffer).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, len)))
  let p = 4 + len
  const next = (n) => new Uint8Array(buffer, (p += n) - n, n)
  if (head.json) return lists(head, next)
  const out = new ArrayBuffer(head.size)
  for (const { w, n, at, c } of head.parts) {
    const A = new (view(w))(out, 0, Math.floor(head.size / w)),
      F = w === 4 ? new Float32Array(out, 0, A.length) : null,
      count = at.reduce((s, a) => s + a[1], 0)
    c.forEach((col, k) => {
      const q = column(col, w, count, next),
        scale = col[1]
      let i = 0
      for (const [off, rows] of at) {
        let o = off / w + k
        if (scale) for (const e = i + rows; i < e; i++, o += n) F[o] = q[i] / scale
        else for (const e = i + rows; i < e; i++, o += n) A[o] = q[i]
      }
    })
  }
  return out
}
// JSON whose long lists of numbers went into columns: { p: where, h: numbers before the points, s: scales, n: length of each, c: columns }
function lists(head, next) {
  for (const { p, h, s, n, t, c } of head.lists) {
    const [key, sub] = p.split('.'),
      L = head.json[key],
      len = column(c[0], 2, n, next),
      first = Array.from({ length: h }, (_, k) => column(c[1 + k], 4, n, next)),
      X = column(c[1 + h], 4, t, next),
      Y = column(c[2 + h], 4, t, next),
      sx = s[h],
      sy = s[h + 1]
    for (let i = 0, k = 0; i < n; i++) {
      const a = new Array(len[i])
      let o = 0
      for (; o < h; o++) a[o] = first[o][i] / s[o]
      while (o < a.length) {
        a[o++] = X[k] / sx
        a[o++] = Y[k++] / sy
      }
      if (sub) L[i][sub] = a
      else L[i] = a
    }
  }
  return head.json
}
/** A packed file (Blob) -> its bytes, or the object of its JSON. */
export const open = async (blob) =>
  unsqueeze(await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
