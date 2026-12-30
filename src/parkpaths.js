// Where the coaster's cutting was dug, the old fine ground of the city model must not carry anybody any more, and footpaths that crossed the place are closed for walkers.
const { hypot, floor, ceil, abs, min, max } = Math
export function openGround(park, c) {
  const { W } = park,
    dug = c.dug
  if (!dug?.size) return
  const {
      H,
      meta: { x0, z0, nx, cell }
    } = W,
    old = (k) => dug.get(k) ?? H[k],
    now = (k) => H[k]
  const at = (h, x, z) => {
    const u = (x - x0) / cell,
      v = (z - z0) / cell,
      i = floor(u),
      j = floor(v),
      a = u - i,
      b = v - j,
      k = j * nx + i
    return a + b <= 1
      ? h(k) + (h(k + 1) - h(k)) * a + (h(k + nx) - h(k)) * b
      : h(k + nx + 1) + (h(k + nx) - h(k + nx + 1)) * (1 - a) + (h(k + 1) - h(k + nx + 1)) * (1 - b)
  }
  let a0 = 1e9,
    a1 = -1e9,
    b0 = 1e9,
    b1 = -1e9
  const D = new Set(),
    city = new Set(W.meta.decks)
  /* the platforms of the rides themselves stay */ for (const k of dug.keys()) {
    const x = x0 + (k % nx) * cell,
      z = z0 + floor(k / nx) * cell
    a0 = min(a0, x)
    a1 = max(a1, x)
    b0 = min(b0, z)
    b1 = max(b1, z)
  }
  for (let x = a0 - 8; x <= a1 + 8; x += 8)
    for (let z = b0 - 8; z <= b1 + 8; z += 8) for (const p of W.decks(x, z) || []) if (city.has(p)) D.add(p)
  let gone = 0
  for (const p of D) {
    if (p[2] <= -999) continue
    const n = (p.length - 3) / 2
    let X = 0,
      Z = 0
    for (let i = 0; i < n; i++) {
      X += p[3 + i * 2] / n
      Z += p[4 + i * 2] / n
    }
    let bad = false
    const see = (x, z) => {
      if (x < a0 - 4 || x > a1 + 4 || z < b0 - 4 || z > b1 + 4) return
      const o = at(old, x, z)
      if (at(now, x, z) < o - 0.2 && abs(p[0] * x + p[1] * z + p[2] - o) < 0.8) bad = true
    }
    see(X, Z)
    for (let i = 0; i < n && !bad; i++) {
      const j = (i + 1) % n,
        x = p[3 + i * 2],
        z = p[4 + i * 2],
        u = p[3 + j * 2],
        v = p[4 + j * 2],
        m = ceil(hypot(u - x, v - z) / 2) + 1
      for (let s = 0; s < m && !bad; s++)
        for (const q of [0.06, 0.5])
          see(
            x + ((u - x) * s) / m + (X - x - ((u - x) * s) / m) * q,
            z + ((v - z) * s) / m + (Z - z - ((v - z) * s) / m) * q
          )
    }
    if (bad) {
      p[2] = -1000
      gone++
    }
  }
  // footpaths: closed where the ground fell away or the train passes low above them
  const P = park.folk?.()?.P || globalThis.G?.people,
    N = P?.net,
    T = []
  if (c.c)
    for (let i = 0; i < c.c.n; i += 2) {
      const s = i * c.c.ds
      if (!c.c.under.some(([a, b]) => s > a + 1 && s < b - 1)) T.push(c.c.P[i])
    }
  let shut = 0
  if (N) {
    const o = {},
      cut = new Set()
    for (const e of N.e) {
      if (!e.p.some(([x, z]) => x > a0 - 60 && x < a1 + 60 && z > b0 - 60 && z < b1 + 60)) continue
      for (let d = 0; d <= e.L; d += 1) {
        N.at(e, d, o)
        if (o.x < a0 - 4 || o.x > a1 + 4 || o.z < b0 - 4 || o.z > b1 + 4) continue
        const g = at(now, o.x, o.z)
        if (
          at(old, o.x, o.z) - g > 0.6 ||
          T.some((t) => hypot(t.x - o.x, t.z - o.z) < 2.4 && t.y - g < 4.6 && t.y > g - 1)
        ) {
          cut.add(e)
          break
        }
      }
    }
    for (const m of [P.gr, N.out])
      for (const [k, l] of m || [])
        if (l.some((e) => cut.has(e)))
          m.set(
            k,
            l.filter((e) => !cut.has(e))
          )
    for (const q of P.p || [])
      if (cut.has(q.e) || cut.has(q.nx)) {
        q.e = q.nx = null
        q.x = 1e6
      }
    shut = cut.size
  }
  park.opened = { gone, shut }
}
