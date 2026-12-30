// Rounder car bodies: the painted panels of the nearest level of detail get a point in the middle of every long bent edge, moved out onto the curve that the two
// normals describe (PN triangles), and normals that are joined over the panel. The outline of wheel arches and roofs and the reflections in the doors run smoothly then.
// part = { p, n, t, c, i, m, mat } as GLB.parts gives it; a new one comes back. Done once while the cars load.
const COS = 0.82,
  LONG = 0.045 // edges sharper than 35 degrees stay sharp; shorter ones (metres) are left alone
export async function rounded(r, step, size = 1) {
  const { p, n, t, c, i: ix } = r,
    N = p.n,
    M = ix.n / 3,
    P = new Float32Array(N * 3),
    Q = new Float32Array(N * 3),
    id = new Int32Array(N),
    map = new Map(),
    L = LONG / size
  if (M > 9000) return r
  for (let i = 0; i < N; i++) {
    const a = p.o + i * p.s,
      b = n.o + i * n.s,
      x = p.a[a] * p.k,
      y = p.a[a + 1] * p.k,
      z = p.a[a + 2] * p.k,
      l = Math.hypot(n.a[b], n.a[b + 1], n.a[b + 2]) || 1
    P.set([x, y, z], i * 3)
    Q.set([n.a[b] / l, n.a[b + 1] / l, n.a[b + 2] / l], i * 3)
    const k =
      ((Math.round(x * size * 2500) + 3e4) * 6e4 + Math.round(y * size * 2500) + 3e4) * 6e4 +
      Math.round(z * size * 2500) +
      3e4
    let j = map.get(k)
    if (j === undefined) map.set(k, (j = i))
    id[i] = j
  }
  await step()
  // corners at the same place whose normals nearly agree share one normal
  const by = new Map()
  for (let i = 0; i < N; i++) {
    const l = by.get(id[i])
    l ? l.push(i) : by.set(id[i], [i])
  }
  const S = new Float32Array(Q)
  for (const l of by.values())
    if (l.length > 1)
      for (const i of l) {
        let x = 0,
          y = 0,
          z = 0
        for (const j of l)
          if (Q[i * 3] * Q[j * 3] + Q[i * 3 + 1] * Q[j * 3 + 1] + Q[i * 3 + 2] * Q[j * 3 + 2] > COS) {
            x += Q[j * 3]
            y += Q[j * 3 + 1]
            z += Q[j * 3 + 2]
          }
        const q = Math.hypot(x, y, z) || 1
        S[i * 3] = x / q
        S[i * 3 + 1] = y / q
        S[i * 3 + 2] = z / q
      }
  await step()
  const I = new Uint32Array(ix.n)
  for (let i = 0; i < ix.n; i++) I[i] = ix.a[ix.o + i]
  // an edge is bent when its two normals differ; on an edge between two panels all its normals must agree on where the middle goes, or it stays straight
  const E = new Map(),
    key = (a, b) => {
      a = id[a]
      b = id[b]
      return a < b ? a * 4194304 + b : b * 4194304 + a
    },
    mid = (a, b) => {
      const A = a * 3,
        B = b * 3,
        dx = P[B] - P[A],
        dy = P[B + 1] - P[A + 1],
        dz = P[B + 2] - P[A + 2],
        u = dx * S[A] + dy * S[A + 1] + dz * S[A + 2],
        v = -(dx * S[B] + dy * S[B + 1] + dz * S[B + 2])
      return [
        -(u * S[A] + v * S[B]) / 8,
        -(u * S[A + 1] + v * S[B + 1]) / 8,
        -(u * S[A + 2] + v * S[B + 2]) / 8,
        Math.hypot(dx, dy, dz)
      ]
    }
  const high = (a, b, c, l) => {
    a *= 3
    b *= 3
    c *= 3
    const x = P[b] - P[a],
      y = P[b + 1] - P[a + 1],
      z = P[b + 2] - P[a + 2],
      u = P[c] - P[a],
      v = P[c + 1] - P[a + 1],
      w = P[c + 2] - P[a + 2]
    return Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) / (l || 1)
  }
  for (let f = 0; f < I.length; f += 3)
    for (let k = 0; k < 3; k++) {
      const a = I[f + k],
        b = I[f + ((k + 1) % 3)],
        q = key(a, b),
        d = mid(a, b),
        e = E.get(q)
      if (!e) E.set(q, [...d, 1, 1])
      else {
        e[5]++
        if (Math.hypot(e[0] - d[0], e[1] - d[1], e[2] - d[2]) > 0.0012 / size) e[4] = 0
      }
      if (Math.hypot(d[0], d[1], d[2]) > 0.3 * high(a, b, I[f + ((k + 2) % 3)], d[3])) E.get(q)[4] = 0
    } // slivers would turn over
  await step()
  const pos = Array.from(P),
    nor = Array.from(S),
    uv = [],
    col = [],
    out = [],
    at = new Map()
  for (let i = 0; i < N; i++) {
    if (t) {
      const d = t.o + i * t.s
      uv.push(t.a[d] * t.k, t.a[d + 1] * t.k)
    }
    if (c) col.push(c.a[c.o + i * c.s] * c.k)
  }
  const split = (a, b) => {
    const e = E.get(key(a, b))
    if (e[3] < L || e[5] < 2) return -1
    /* the rim of a panel stays as it is, or one sees through the gap */ const h = Math.hypot(e[0], e[1], e[2])
    if (h * size < 0.0014) return -1
    /* the small unevenness of a door is no curve */ const k = a < b ? a * 4194304 + b : b * 4194304 + a
    let m = at.get(k)
    if (m !== undefined) return m
    m = pos.length / 3
    at.set(k, m)
    const A = a * 3,
      B = b * 3,
      s = e[4] && h < e[3] * 0.16 ? 1 : 0
    pos.push((P[A] + P[B]) / 2 + e[0] * s, (P[A + 1] + P[B + 1]) / 2 + e[1] * s, (P[A + 2] + P[B + 2]) / 2 + e[2] * s)
    const x = S[A] + S[B],
      y = S[A + 1] + S[B + 1],
      z = S[A + 2] + S[B + 2],
      l = Math.hypot(x, y, z) || 1
    nor.push(x / l, y / l, z / l)
    if (t) uv.push((uv[a * 2] + uv[b * 2]) / 2, (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2)
    if (c) col.push((col[a] + col[b]) / 2)
    return m
  }
  for (let f = 0; f < I.length; f += 3) {
    const a = I[f],
      b = I[f + 1],
      d = I[f + 2],
      x = split(a, b),
      y = split(b, d),
      z = split(d, a),
      n_ = (x >= 0) + (y >= 0) + (z >= 0)
    if (!n_) out.push(a, b, d)
    else if (n_ === 3) out.push(a, x, z, x, b, y, z, y, d, x, y, z)
    else if (n_ === 1)
      x >= 0 ? out.push(a, x, d, x, b, d) : y >= 0 ? out.push(b, y, a, y, d, a) : out.push(d, z, b, z, a, b)
    else
      x < 0
        ? out.push(d, z, y, z, a, b, z, b, y)
        : y < 0
          ? out.push(a, x, z, x, b, d, x, d, z)
          : out.push(b, y, x, y, d, a, y, a, x)
    if (!(f & 2047)) await step()
  }
  const w = pos.length / 3,
    F = (a, s) => ({ a: Float32Array.from(a), o: 0, s, n: w, k: 1 })
  return {
    ...r,
    p: F(pos, 3),
    n: F(nor, 3),
    t: t ? F(uv, 2) : null,
    c: c ? F(col, 1) : null,
    i: { a: w > 65535 ? Uint32Array.from(out) : Uint16Array.from(out), o: 0, n: out.length }
  }
}
