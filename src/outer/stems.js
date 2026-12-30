// Where the lower stems of a wood stand that found no room in a tile (public/photo/woods, trees.js): always the same places, as many as were counted.
export const rnd = (x, z) => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return s - Math.floor(s)
}
// lack: planes of 16 x 16 squares of 16 m [count, height * 8, pine << 4 | spruce (of 15), crown * 50] of the tile whose corner is x0, z0; u, v: first of the
// 2 x 2 squares that are planted; most: no more than so many; free(x, z): may a stem stand there; put(x, z, height, crown radius, kind, tint class)
export function plant(lack, x0, z0, u, v, most, free, put) {
  const [N, H, S, R] = lack,
    Q = [0, 1, 16, 17].map((o) => v * 16 + u + o),
    f = Math.min(
      1,
      most /
        Math.max(
          1,
          Q.reduce((a, o) => a + N[o], 0)
        )
    )
  let all = 0
  for (const o of Q) {
    const n = Math.floor(N[o] * f + 0.5 * (f === 1))
    if (!n) continue
    const m = Math.ceil(Math.sqrt(n * 1.7)),
      w = 16 / m,
      L = [],
      mean = H[o] / 8
    for (let i = 0; i < m * m; i++) {
      const a = x0 + (o & 15) * 16 + (i % m) * w,
        b = z0 + (o >> 4) * 16 + Math.floor(i / m) * w
      L.push([rnd(b * 1.7 + 3, a), a + w * (0.06 + 0.88 * rnd(a, b)), b + w * (0.06 + 0.88 * rnd(b + 9, a))])
    }
    L.sort((a, b) => a[0] - b[0])
    let k = 0
    for (const [, x, z] of L) {
      if (k === n) break
      if (!free(x, z)) continue
      const a = rnd(x * 1.9, z),
        b = rnd(z * 2.3, x),
        c = rnd(x + 5, z * 1.1) * 15,
        h = Math.max(4.6, mean * (0.68 + 0.6 * a)),
        r = (R[o] / 50) * (0.8 + 0.4 * b) * (0.75 + (0.25 * h) / mean),
        pine = S[o] >> 4,
        leaf = b < 0.72 // birch, else another leaf tree
      if (c < pine) put(x, z, h, r, 3, 0)
      else if (c < pine + (S[o] & 15)) put(x, z, h, r, 4, 0)
      else put(x, z, h, r, leaf ? 2 : 0, leaf ? 0 : 2)
      k++
    }
    all += k
  }
  return all
}
