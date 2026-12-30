// somewhere to stand after leaving a car or a tram: beside it, with nothing in between, and not on the rails or in front of a car if there is another place
export function leave(S, x, z, y, a, hw = 0.95, side = -1) {
  const c = Math.cos(a),
    s = Math.sin(a),
    W = S.W
  for (const safe of [true, false])
    for (const d of [0.45, 0.8, 1.6, 2.6, 3.6, 4.6])
      for (const k of [side, -side])
        for (const f of [0.3, -1.1, 1.6]) {
          if (!safe && d > 3) break
          const u = k * hw,
            v = k * (hw + d),
            X = x + c * v - s * f,
            Z = z - s * v - c * f,
            g = W.ground(X, Z, y)
          if (
            Math.abs(g - y) < 0.8 &&
            S.dry(X, Z, g) &&
            !(safe && risky(S, X, Z, g)) &&
            S.free(X, Z, g) &&
            S.way(x + c * u - s * f, z - s * u - c * f, X, Z, y)
          )
            return [X, g, Z]
        }
  return S.stand(x, z, y, 0.32, hw + 0.4, 40, 2.5) || S.stand(x, z, W.ground(x, z), 0.32, 0, 90, 60)
}
// on the rails of a tram, or where a car comes along or stands
export function risky(S, x, z, y) {
  if (S.rails?.(x, z)) return true
  for (const c of S.T?.cars || []) {
    const X = x - (c.mx ?? c.x),
      Z = z - (c.mz ?? c.z)
    if (!c.e || X > 30 || X < -30 || Z > 30 || Z < -30 || Math.abs(c.y - y) > 2.5) continue
    const s = Math.sin(c.a),
      k = Math.cos(c.a),
      f = -(X * s + Z * k),
      l = (c.kt?.L || 4.4) / 2
    if (Math.abs(X * k - Z * s) < (c.kt?.W || 1.8) / 2 + 0.4 && f > -l - 0.3 && f < l + 0.3 + c.v * 2) return true
  }
  return false
}
