// A stone or pavement triangle can bridge a dip, or disappear through a crest,
// even with all three corners at the right height. Check its edges where the
// terrain changes plane (east, south and NE-SW grid lines). On level streets
// keep the original triangles. Adjacent faces reuse the same cut and normal.
export function fitKerb(W, g) {
  const { P, N, K, D } = g,
    { cell, x0, z0 } = W.meta,
    cuts = new Map(),
    out = []
  function insert(a, b, c, f, g, x, z, y) {
    const m = D.length,
      e = 1 - f - g,
      lift = e * D[a] + f * D[b] + g * D[c]
    D.push(lift)
    P.push(x, y + lift, z)
    for (let k = 0; k < 3; k++) N.push(e * N[3 * a + k] + f * N[3 * b + k] + g * N[3 * c + k])
    if (K) for (let k = 0; k < 2; k++) K.push(e * K[2 * a + k] + f * K[2 * b + k] + g * K[2 * c + k])
    return m
  }
  function cut(a, b) {
    if (b < a) return cut(b, a)
    const key = a * 0x1000000 + b
    if (cuts.has(key)) return cuts.get(key)
    const i = a * 3,
      j = b * 3,
      x = P[i],
      z = P[i + 2],
      dx = P[j] - x,
      dz = P[j + 2] - z,
      h = P[i + 1] - D[a],
      dh = P[j + 1] - D[b] - h
    let best = 0.004,
      t,
      y
    for (let q = 0; q < 3; q++) {
      const start = q === 0 ? x - x0 : q === 1 ? z - z0 : x - x0 + z - z0,
        d = q === 0 ? dx : q === 1 ? dz : dx + dz,
        lo = Math.min(start, start + d),
        hi = Math.max(start, start + d)
      for (let line = (Math.floor(lo / cell) + 1) * cell; line < hi; line += cell) {
        const f = (line - start) / d,
          ground = W.height(x + dx * f, z + dz * f),
          error = Math.abs(ground - h - dh * f)
        if (error > best) {
          best = error
          t = f
          y = ground
        }
      }
    }
    if (t === undefined) {
      cuts.set(key, -1)
      return -1
    }
    const m = insert(a, b, a, t, 0, x + dx * t, z + dz * t, y)
    cuts.set(key, m)
    return m
  }
  function triangle(a, b, c, depth = 0) {
    // Limit pathological slivers at discontinuous tile boundaries.
    if (depth < 12) {
      const x = P[3 * a],
        z = P[3 * a + 2],
        xb = P[3 * b],
        zb = P[3 * b + 2],
        xc = P[3 * c],
        zc = P[3 * c + 2],
        X = x0 + cell * (Math.floor((Math.min(x, xb, xc) - x0) / cell) + 1),
        Z = z0 + cell * (Math.floor((Math.min(z, zb, zc) - z0) / cell) + 1),
        crossX = X < Math.max(x, xb, xc),
        crossZ = Z < Math.max(z, zb, zc)
      if (!crossX && !crossZ) {
        const diagonal = X + Z - cell
        if (Math.max(x + z, xb + zb, xc + zc) <= diagonal || Math.min(x + z, xb + zb, xc + zc) >= diagonal) {
          out.push(a, b, c)
          return
        }
      }
      // A sharp peak or hollow can be entirely inside the face, so testing
      // the boundary alone will miss it. Start a fan at that terrain node.
      if (crossX && crossZ) {
        const det = (xb - x) * (zc - z) - (zb - z) * (xc - x),
          f = ((X - x) * (zc - z) - (Z - z) * (xc - x)) / det,
          g = ((Z - z) * (xb - x) - (X - x) * (zb - z)) / det
        if (f > 1e-7 && g > 1e-7 && f + g < 0.9999999) {
          const y = W.height(X, Z),
            base = (1 - f - g) * (P[3 * a + 1] - D[a]) + f * (P[3 * b + 1] - D[b]) + g * (P[3 * c + 1] - D[c])
          if (Math.abs(y - base) > 0.004) {
            const m = insert(a, b, c, f, g, X, Z, y)
            triangle(a, b, m, depth + 1)
            triangle(b, c, m, depth + 1)
            triangle(c, a, m, depth + 1)
            return
          }
        }
      }
      const ab = cut(a, b),
        bc = cut(b, c),
        ca = cut(c, a)
      if (ab >= 0 && bc >= 0) {
        triangle(b, bc, ab, depth + 1)
        if (ca >= 0) {
          triangle(c, ca, bc, depth + 1)
          triangle(a, ab, ca, depth + 1)
          triangle(ab, bc, ca, depth + 1)
        } else {
          triangle(a, ab, c, depth + 1)
          triangle(ab, bc, c, depth + 1)
        }
        return
      }
      if (bc >= 0 && ca >= 0) return triangle(b, c, a, depth)
      if (ca >= 0 && ab >= 0) return triangle(c, a, b, depth)
      if (ab >= 0) {
        triangle(a, ab, c, depth + 1)
        triangle(ab, b, c, depth + 1)
        return
      }
      if (bc >= 0) return triangle(b, c, a, depth)
      if (ca >= 0) return triangle(c, a, b, depth)
    }
    out.push(a, b, c)
  }
  for (let i = 0; i < g.I.length; i += 3) triangle(g.I[i], g.I[i + 1], g.I[i + 2])
  g.I = out
}

// A 25 cm grid follows the top of the actual rendered strips. Include the
// overhang into neighbouring 64 m squares so an island or a ramp does not
// stop at a streaming boundary. Store millimetres and blend at tyre contact.
const step = 4,
  margin = 4,
  width = (64 + 2 * margin) * step + 1
export function kerbGrid(x0, z0, ...strips) {
  const grid = new Uint8Array(width * width)
  x0 -= margin
  z0 -= margin
  for (const { P, D, K, I } of strips) {
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i],
        b = I[i + 1],
        c = I[i + 2]
      // The debris in the gutter is only a shader decal.
      if ((K && K[2 * a + 1] < -0.5) || Math.max(D[a], D[b], D[c]) <= 0) continue
      const x = (P[a * 3] - x0) * step,
        z = (P[a * 3 + 2] - z0) * step,
        u = (P[b * 3] - P[a * 3]) * step,
        v = (P[b * 3 + 2] - P[a * 3 + 2]) * step,
        r = (P[c * 3] - P[a * 3]) * step,
        s = (P[c * 3 + 2] - P[a * 3 + 2]) * step,
        det = u * s - v * r
      if (Math.abs(det) < 1e-8) continue
      const left = Math.max(0, Math.ceil(x + Math.min(0, u, r))),
        right = Math.min(width - 1, x + Math.max(0, u, r)),
        near = Math.max(0, Math.ceil(z + Math.min(0, v, s))),
        far = Math.min(width - 1, z + Math.max(0, v, s))
      for (let j = near; j <= far; j++)
        for (let k = left; k <= right; k++) {
          const f = ((k - x) * s - (j - z) * r) / det,
            g = ((j - z) * u - (k - x) * v) / det
          if (f < -1e-7 || g < -1e-7 || f + g > 1.0000001) continue
          const n = j * width + k,
            h = Math.round(((1 - f - g) * D[a] + f * D[b] + g * D[c]) * 1000)
          if (h > grid[n]) grid[n] = h
        }
    }
  }
  return grid
}
export function kerbSample(grid, x, z, sideX, sideZ, corner) {
  if (!grid && !sideX && !sideZ && !corner) return 0
  const u = (x + margin) * step,
    v = (z + margin) * step
  if (u < 0 || v < 0 || u >= width - 1 || v >= width - 1) return 0
  const i = u | 0,
    j = v | 0,
    k = j * width + i,
    f = u - i,
    g = v - j
  // Combine coincident nodes before interpolating. If a strip continues
  // on the next tile between nodes, blending first makes a false dip.
  let a = 0,
    b = 0,
    c = 0,
    d = 0
  function include(tile, n) {
    a = Math.max(a, tile[n])
    b = Math.max(b, tile[n + 1])
    c = Math.max(c, tile[n + width])
    d = Math.max(d, tile[n + width + 1])
  }
  if (grid) include(grid, k)
  if (sideX || sideZ || corner) {
    const dx = (x < margin ? 64 : -64) * step,
      dz = (z < margin ? 64 : -64) * step * width
    if (sideX) include(sideX, k + dx)
    if (sideZ) include(sideZ, k + dz)
    if (corner) include(corner, k + dx + dz)
  }
  return ((a * (1 - f) + b * f) * (1 - g) + (c * (1 - f) + d * f) * g) / 1000
}
