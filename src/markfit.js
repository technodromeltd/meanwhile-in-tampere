// Both terrain meshes have the same 4 m grid, including its NE-SW diagonals.
// Cut the rectangle along each family of grid lines. Every resulting convex
// polygon lies on one terrain face, so linear interpolation is exact.
function split(polys, distance, step) {
  const out = []
  for (let p of polys) {
    let lo = Infinity,
      hi = -Infinity
    for (const v of p) {
      const d = distance(v)
      lo = Math.min(lo, d)
      hi = Math.max(hi, d)
    }
    for (let line = (Math.floor(lo / step) + 1) * step; line < hi; line += step) {
      const left = [],
        right = []
      let a = p[p.length - 1],
        da = distance(a) - line
      for (const b of p) {
        const db = distance(b) - line
        if (da * db < 0) {
          const t = da / (da - db)
          const v = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
          left.push(v)
          right.push(v)
        }
        if (db <= 0) left.push(b)
        if (db >= 0) right.push(b)
        a = b
        da = db
      }
      if (left.length >= 3) out.push(left)
      p = right
    }
    if (p.length >= 3) out.push(p)
  }
  return out
}

// Return null for elevated paint and incomplete tiles. Their height comes
// from the existing deck-aware sampler, never from the road underneath.
export function fitPaint(W, rows, o) {
  const x = rows[o],
    z = rows[o + 1],
    c = Math.cos(rows[o + 2]),
    s = Math.sin(rows[o + 2]),
    kind = rows[o + 3],
    length = rows[o + 4],
    width = rows[o + 5],
    l = (length + 0.03) / 2,
    w = (width + 0.03) / 2,
    corner = (u, v) => [x + c * u - s * v, z + s * u + c * v],
    { cell, x0, z0 } = W.meta
  if (W.ground(x, z) > W.height(x, z)) return null
  let faces = [[corner(-l, -w), corner(-l, w), corner(l, w), corner(l, -w)]]
  faces = split(faces, (v) => v[0] - x0, cell)
  faces = split(faces, (v) => v[1] - z0, cell)
  faces = split(faces, (v) => v[0] + v[1] - x0 - z0, cell)
  let n = 0
  for (const face of faces) n += (face.length - 2) * 3
  const data = new Float32Array(n * 10)
  let i = 0
  for (const face of faces) {
    for (const v of face) {
      if (v.length > 2) continue
      const [X, Z] = v
      if (W.core && !W.core(X, Z) && !W.out.has(X, Z)) return null
      const y = W.height(X, Z)
      if (W.ground(X, Z) > y) return null
      v.push(y, c * (X - x) + s * (Z - z), c * (Z - z) - s * (X - x))
    }
    for (let j = 2; j < face.length; j++)
      for (const v of [face[0], face[j - 1], face[j]]) {
        data.set([v[0], v[2], v[1], v[3], v[4], length, width, kind, x, z], i)
        i += 10
      }
  }
  return data
}
