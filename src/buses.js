import { QUAL } from './quality.js'
// City buses: they keep to the main streets and to those with stops, prefer them at every crossing, and wait at a stop with the doors on the kerb side.
// actors.js asks busRoute(traffic) for the next street, the first street and the speed in front of a stop.
export const BUSES = QUAL.low ? 3 : 14
export function busRoute(T) {
  const N = T.net,
    S = T.W.meta.stops,
    ok = new Set(),
    o = {},
    at = new Map()
  for (const e of N.e) if (!e.q.t && e.q.w > 5.5 && /[pst]/.test(e.q.c || '') && e.q.v < 55) ok.add(e)
  for (const s of S) {
    let b = null
    for (const e of N.e) {
      if (e.q.t || abs(e.p[0][0] - s[0]) > e.L + 14 || abs(e.p[0][1] - s[1]) > e.L + 14) continue
      for (let i = 1; i < e.p.length; i++) {
        const [ax, az] = e.p[i - 1],
          l = e.s[i] - e.s[i - 1] || 1,
          dx = (e.p[i][0] - ax) / l,
          dz = (e.p[i][1] - az) / l,
          t = (s[0] - ax) * dx + (s[1] - az) * dz
        if (t < 0 || t > l) continue
        const r = -(s[0] - ax) * dz + (s[1] - az) * dx,
          d = abs(r)
        if (r > 0 && d < 13 && (!b || d < b.d)) b = { e, d, t: e.s[i - 1] + t }
      }
    }
    if (b) {
      ok.add(b.e)
      ;(at.get(b.e) || at.set(b.e, []).get(b.e)).push(b.t)
    }
  }
  // streets that only lead out of the net are left out: a bus that gets lost starts anew
  const list = [...ok].filter((e) => e.L > 25),
    R = { list, at, ok, stops: 0 }
  R.first = () => R.list[(T.r() * R.list.length) | 0]
  R.next = (c, e) => {
    const l = (N.out.get(e.b) || []).filter((n) => n.b !== e.a || n.q !== e.q)
    let best = null,
      w = -9
    const p = e.p,
      k = p.length - 1,
      ax = p[k][0] - p[k - 1][0],
      az = p[k][1] - p[k - 1][1],
      al = Math.hypot(ax, az) || 1
    for (const n of l) {
      const bx = n.p[1][0] - n.p[0][0],
        bz = n.p[1][1] - n.p[0][1],
        s = (ax * bx + az * bz) / al / (Math.hypot(bx, bz) || 1),
        v = (ok.has(n) ? 1.2 : -1) + (at.has(n) ? 0.5 : 0) + s * 0.9 + T.r() * 1.1 - (s < -0.4 ? 5 : 0)
      if (v > w) {
        w = v
        best = n
      }
    }
    return best
  }
  R.speed = (c, dt) => {
    // how fast in front of the next stop; nine to fourteen seconds there
    if (c.dwell > 0) {
      c.dwell -= dt
      return 0
    }
    let v = 99
    for (const [e, off] of [
      [c.e, 0],
      [c.nx, c.e.L]
    ])
      for (const t of (e && at.get(e)) || []) {
        const f = off + t + 5.5 - c.d
        if (f < -1.5 || f > 42 || c.last === e.id * 1e4 + t) continue
        v = Math.min(v, 1 + Math.max(0, f) * 0.42)
        if (f < 0.9 && c.v < 2.6) {
          c.last = e.id * 1e4 + t
          c.dwell = 9 + T.r() * 5
          R.stops++
          return 0
        }
      }
    return v
  }
  void o
  return R
}
const abs = Math.abs
