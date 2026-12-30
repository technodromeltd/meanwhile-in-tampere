// Which level is a street on where it starts? W.ground(x, z) alone answers with the highest deck, which is wrong under
// bridges. Nodes in the open have one possible height; from the nearest of them the streets are followed to the node asked for.
export function follow(W, p, y, rev) {
  // walk along a polyline from its start (or end) at height y, return the height at the far end
  const n = p.length,
    at = (i) => p[rev ? n - 1 - i : i]
  let gap = 0
  for (let i = 0; i + 1 < n; i++) {
    const a = at(i),
      b = at(i + 1),
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      m = Math.max(1, Math.ceil(l / 1.5))
    for (let k = 1; k <= m; k++) {
      const h = W.ground(a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m, y)
      if (h < y - 1.6 && gap < 6) gap += l / m
      else {
        y = h
        gap = 0
      }
    }
  } // small holes between deck pieces are stepped over
  return y
}
export function startY(net, W, e) {
  const L = (net.lv ||= new Map())
  let y = L.get(e.a)
  if (y !== undefined) return y
  if (!net.adj) {
    net.adj = new Map()
    const seen = new Set(),
      add = (n, e, rev) => (net.adj.get(n) || net.adj.set(n, []).get(n)).push({ e, rev })
    for (const e of net.e) {
      if (seen.has(e.q)) continue
      seen.add(e.q)
      add(e.b, e, false)
      add(e.a, e, true)
    }
  } // edges by the node they lead to
  const open = (p) => {
    const g = W.ground(p[0], p[1])
    return g - W.height(p[0], p[1]) < 1.3 ? g : null
  }
  y = open(e.p[0])
  if (y !== null) {
    L.set(e.a, y)
    return y
  }
  const from = new Map([[e.a, null]]),
    q = [e.a]
  for (let i = 0; i < q.length && i < 400; i++)
    for (const s of net.adj.get(q[i]) || []) {
      // s leads to q[i]; its other end is one step further out
      const o = s.rev ? s.e.b : s.e.a
      if (from.has(o)) continue
      from.set(o, { s, to: q[i] })
      const P = s.e.p,
        h = L.get(o) ?? open(s.rev ? P[P.length - 1] : P[0])
      if (h === null) {
        q.push(o)
        continue
      }
      let n = o,
        v = h
      L.set(o, h)
      while (from.get(n)) {
        const f = from.get(n)
        v = follow(W, f.s.e.p, v, f.s.rev)
        n = f.to
        if (!L.has(n)) L.set(n, v)
      }
      return L.get(e.a)
    }
  const [x, z] = e.p[0]
  y = W.water(x, z) > W.height(x, z) ? W.ground(x, z) : W.height(x, z)
  L.set(e.a, y)
  return y
}
