// Where a moored boat fits: afloat over its whole length, clear of piers, of low bridges and of its neighbours. The lists of boats come from maps and photographs that are a metre
// or two out, so a boat that touches something moves a little, and one that finds no room is left out. Used while a square is built and by the programs that made the lists.
const { sin, cos, abs, PI } = Math
// kinds of the lists: length, beam, height above the water
export const HULL = [
  [4.8, 1.56, 1.2],
  [4.4, 1.68, 1.2],
  [7.6, 2.4, 2.6],
  [9.2, 3, 12.4],
  [7.4, 2.5, 10],
  [5.8, 2.05, 1.9],
  [6.3, 2.35, 2.2]
]
const inside = (p, x, z) => {
  let c = false
  for (let i = 3, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c
  return c
}
// two hulls, boats as [x, z, direction, kind]
export function touch(p, q) {
  const dx = q[0] - p[0],
    dz = q[1] - p[1],
    [l, w] = HULL[p[3]],
    [L, W] = HULL[q[3]]
  if (dx * dx + dz * dz > (l + L) ** 2 / 4) return false
  const c = abs(cos(p[2] - q[2])),
    s = abs(sin(p[2] - q[2])),
    k = 0.46 // a little play: fenders give
  return (
    abs(dx * sin(p[2]) + dz * cos(p[2])) < k * (l + L * c + W * s) &&
    abs(dx * cos(p[2]) - dz * sin(p[2])) < k * (w + L * s + W * c) &&
    abs(dx * sin(q[2]) + dz * cos(q[2])) < k * (L + l * c + w * s) &&
    abs(dx * cos(q[2]) - dz * sin(q[2])) < k * (W + l * s + w * c)
  )
}
// q: height(x, z) of the bed, decks as in W.addDeck. y: level of the water
export function fits(b, y, q, others) {
  const [x, z, a, k] = b,
    [l, w, top] = HULL[k],
    s = sin(a),
    c = cos(a)
  for (let i = -2; i <= 2; i++)
    for (let j = -1; j <= 1; j++) {
      const u = i * l * 0.225,
        v = j * w * 0.42,
        X = x + s * u + c * v,
        Z = z + c * u - s * v
      if (!(q.height(X, Z) < y - 0.08)) return false
      for (const d of q.decks)
        if (inside(d, X, Z)) {
          const h = d[0] * X + d[1] * Z + d[2] - y
          if (h > -0.3 && h < top) return false
        }
    }
  for (const o of others) if (touch(b, o)) return false
  return true
}
// the place itself or the nearest one up to `far` metres away: [x, z], or null
export function berth(b, y, q, others, far = 5) {
  for (let d = 0; d <= far; d += 0.5)
    for (let i = 0; i < (d ? 8 : 1); i++) {
      const a = b[2] + (i * PI) / 4,
        p = [b[0] + sin(a) * d, b[1] + cos(a) * d, b[2], b[3]]
      if (fits(p, y, q, others)) return [p[0], p[1]]
    }
  return null
}
// boats of a square with their corrections, [x, z, right x, z, direction], or [x, z] of a boat that has no room
export const moor = (L, fix) =>
  L.flatMap((v) => {
    const f = fix.find((q) => q[0] === v[0] && q[1] === v[1])
    return f ? (f.length > 2 ? [[f[2], f[3], f[4], ...v.slice(3)]] : []) : [v]
  })
// free water in metres between the bow of `me` and what lies across its way, 1e9: nothing. Both are {x, z, a}, a: where the bow points, x = sin, z = cos; L, B: length and beam, l, b: of the other
export function ahead(me, o, L, B, l, b) {
  const dx = o.x - me.x,
    dz = o.z - me.z,
    f = dx * sin(me.a) + dz * cos(me.a),
    c = abs(cos(o.a - me.a)),
    s = abs(sin(o.a - me.a))
  if (f <= 0 || f > 120 || abs(dx * cos(me.a) - dz * sin(me.a)) > (B + l * s + b * c) / 2 + 0.8) return 1e9
  return f - (L + l * c + b * s) / 2
}
// how fast a ship of the harbour may go with another one under way before its bow
export const giveWay = (me, o, L = 27, B = 5.6) => {
  const d = abs(o.v) > 0.1 ? ahead(me, o, L, B, L, B) : 1e9
  return d === 1e9 ? d : Math.sqrt(0.9 * Math.max(0, d - 5))
}
