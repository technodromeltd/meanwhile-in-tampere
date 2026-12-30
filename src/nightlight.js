import { LAMPS } from './lamps.js'
// Light of the street lamps that falls into a vehicle at night and wanders through it while one drives: the nearest lamp shines like a small sun
// through the panes (dir: towards it, in the space of the vehicle; out: its colour, 0 by day). Where two lamps are equally near, both have faded out.
const ss = (a, b, x) => {
  x = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return x * x * (3 - 2 * x)
}
export function passing(m, up, n, ex, dir, out) {
  out.set(0, 0, 0)
  if (n < 0.05 || !LAMPS.grid.size) return false
  const e = m.elements,
    x = e[12],
    y = e[13] + up,
    z = e[14],
    a = Math.floor(x / 64),
    b = Math.floor(z / 64)
  let w1 = 0,
    w2 = 0,
    L = null
  for (let j = -1; j < 2; j++)
    for (let i = -1; i < 2; i++)
      for (const l of LAMPS.grid.get((a + i) * 4096 + b + j) || []) {
        const dx = l[0] - x,
          dz = l[1] - z,
          d2 = dx * dx + dz * dz
        if (d2 > 2500) continue
        const h = (l[5] ??= LAMPS.W.ground(l[0], l[1]) + l[2]) - y
        if (h < 1 || h > 16) continue
        const w = 1 / (d2 + h * h)
        if (w > w1) {
          w2 = w1
          w1 = w
          L = l
        } else if (w > w2) w2 = w
      }
  if (!L) return false
  const dx = L[0] - x,
    dy = L[5] - y,
    dz = L[1] - z,
    q = Math.sqrt(dx * dx + dy * dy + dz * dz),
    k = (Math.min(1, 110 * w1) * ss(0, 0.3, 1 - w2 / w1) * n * 1.5) / ex
  dir.set(
    (dx * e[0] + dy * e[1] + dz * e[2]) / q,
    (dx * e[4] + dy * e[5] + dz * e[6]) / q,
    (dx * e[8] + dy * e[9] + dz * e[10]) / q
  )
  if (k > 0) out.set(L[3][0] * k, L[3][1] * k, L[3][2] * k)
  return true
}
