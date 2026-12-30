// Room round the houses of a tile (runs in the worker, houses.work.js): what the lists of a square put into a wall, a porch, a terrace or a flight of steps
// moves out of it, and goes away where there is no place beside it. Fences end at the wall and trees keep off it. No game state here: tests/room.test.js.
const { min, max, abs, hypot, sin, cos, floor, ceil } = Math
// the plan of each kind up to 2 m above the ground, in its own frame: x0, z0, x1, z1 (+z is the front), height
export const FOOT = {
  bench: [-1.1, -0.35, 1.1, 0.35, 0.9],
  bin: [-0.33, -0.33, 0.33, 0.33, 1],
  bike: [-0.29, -0.9, 0.29, 0.9, 1],
  scooter: [-0.22, -0.58, 0.22, 0.58, 1.1],
  rack: [-1.28, -0.06, 1.28, 0.38, 0.8],
  shelter: [-2.54, -0.82, 2.54, 0.57, 2],
  tshelter: [-2.54, -0.82, 2.54, 0.57, 2],
  planter: [-0.6, -0.56, 0.6, 0.56, 0.9],
  planter_low: [-0.9, -0.95, 0.9, 0.95, 0.7],
  postbox: [-0.23, -0.18, 0.23, 0.18, 1.6],
  deep: [-0.8, -0.8, 0.8, 0.8, 1.4],
  bin4: [-0.73, -0.43, 0.73, 0.43, 1.2],
  bin6: [-0.3, -0.4, 0.3, 0.37, 1],
  charger: [-0.36, -0.18, 0.4, 0.18, 1.9],
  parcel: [-1.68, -0.38, 1.68, 0.59, 2],
  cab2: [-0.49, -0.21, 0.49, 0.21, 1.3],
  cab3: [-0.23, -0.14, 0.23, 0.16, 1],
  pot: [-0.4, -0.39, 0.38, 0.43, 0.8],
  shelter_a: [-2.82, -1.35, 2.82, 1.69, 2],
  shelter_b: [-2.82, -1.35, 2.82, 1.69, 2],
  carpet: [-1.38, -0.65, 1.38, 0.65, 1.6],
  carpet_b: [-1.38, -0.65, 1.38, 0.65, 1.6],
  sand: [-1.49, -1.49, 1.49, 1.49, 0.35],
  table: [-0.9, -0.9, 0.9, 0.9, 0.8],
  grill: [-0.3, -0.3, 0.77, 0.34, 1.1],
  swing: [-1.05, -1.08, 1.05, 1.09, 2],
  flaga: [-0.12, -0.13, 0.12, 0.13, 2],
  flagb: [-0.12, -0.13, 0.12, 0.13, 2],
  board: [-0.9, -0.13, 0.9, 0.13, 1.9],
  grit: [-0.6, -0.42, 0.6, 0.43, 0.7],
  lines: [-2.35, -0.75, 2.35, 0.75, 2],
  lines_b: [-2.35, -0.75, 2.35, 0.75, 2],
  lorry: [-1.4, -5.68, 1.4, 4.43, 2],
  rock: [-0.55, -0.45, 0.55, 0.4, 0.5],
  heat: [-0.13, -0.07, 0.13, 0.11, 1.1],
  mailb: [-0.47, -0.09, 0.47, 0.15, 1.3],
  maila: [-0.89, -0.09, 0.89, 0.15, 1.3],
  tramp: [-1.86, -1.82, 1.86, 1.82, 2],
  barrow: [-0.31, -0.95, 0.31, 0.81, 0.6],
  wood: [-1.23, -0.32, 1.23, 0.38, 1.3],
  trailer: [-0.84, -1.14, 0.84, 2.4, 0.9],
  skip: [-1.12, -1.98, 1.08, 1.98, 1.5],
  cones: [-0.98, -1.6, 0.98, 1.6, 1],
  sbox: [-0.68, -0.29, 0.68, 0.33, 0.7],
  pallets: [-1.35, -0.41, 1.37, 0.45, 0.9],
  playset: [-4.04, -1.65, 1, 3.66, 2],
  container: [-1.23, -3.03, 1.23, 3.05, 2],
  trolleys: [-1.24, -2.13, 1.24, 2.13, 1.7],
  car: [-0.88, -2.15, 0.88, 2.15, 1.5, 0.25]
}
const POST = [-0.12, -0.12, 0.12, 0.12, 2]
for (const k of ['pole', 'mast', 'cpole', 'lamp_street', 'lamp_park', 'lamp_heritage', 'lamp_globe', 'sign', 'signal'])
  FOOT[k] = POST
// the small buildings of the gardens (yards.js MAKE)
export const YARD = [
  [-1.2, -2.15, 1.2, 2.15, 2],
  [-0.95, -0.85, 0.95, 0.85, 1.9],
  [-1.6, -0.95, 1.6, 0.95, 2],
  [-0.98, -3.1, 0.98, 3.1, 1.6],
  [-1.12, -2.5, 1.12, 2.5, 2],
  [-1.6, -0.45, 1.6, 0.45, 1.7],
  [-1.45, -1.45, 1.45, 1.45, 2],
  [-1.7, -0.9, 1.7, 0.9, 0.5]
]
const FAR = 1.5, // so far a thing may move
  GRIP = 0.07, // so far it may reach into a wall: many lean against one
  CELL = 16
// Hard shapes: rings [x, z, x, z, ...] in metres
export class Room {
  constructor() {
    this.g = new Map()
    this.n = 0
  }
  // low, up: its lower and upper edge above the ground; thin: a part of a house, not a wall of it
  add(p, low = 0, up = 9, thin = false) {
    let a = 1e9,
      b = 1e9,
      c = -1e9,
      d = -1e9,
      s = 0
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      a = min(a, p[i])
      b = min(b, p[i + 1])
      c = max(c, p[i])
      d = max(d, p[i + 1])
      s += p[j] * p[i + 1] - p[i] * p[j + 1]
    }
    const o = { p, a, b, c, d, s: s < 0 ? -1 : 1, thin, low, up, k: 0 }
    for (let j = floor(b / CELL); j <= floor(d / CELL); j++)
      for (let i = floor(a / CELL); i <= floor(c / CELL); i++) {
        const k = i * 65536 + j,
          l = this.g.get(k)
        l ? l.push(o) : this.g.set(k, [o])
      }
    this.n++
    return o
  }
  // every shape that touches the box a..c, b..d, once
  near(a, b, c, d) {
    const L = [],
      m = ++this.mark
    for (let j = floor(b / CELL); j <= floor(d / CELL); j++)
      for (let i = floor(a / CELL); i <= floor(c / CELL); i++)
        for (const o of this.g.get(i * 65536 + j) || [])
          if (o.k !== m) {
            o.k = m
            if (o.a < c && o.c > a && o.b < d && o.d > b) L.push(o)
          }
    return L
  }
  mark = 0
  // how deep a place is inside a ring (negative: how far outside), and the way out of it
  static deep(o, x, z, out) {
    const p = o.p
    let on = false,
      q = 1e9
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const u = p[j],
        v = p[j + 1],
        dx = p[i] - u,
        dz = p[i + 1] - v,
        l = dx * dx + dz * dz
      if (!l) continue
      if (v > z !== p[i + 1] > z && x < u + (dx * (z - v)) / dz) on = !on
      const f = max(0, min(1, ((x - u) * dx + (z - v) * dz) / l)),
        e = hypot(x - u - dx * f, z - v - dz * f)
      if (e < q) {
        q = e
        if (out) {
          const s = o.s / Math.sqrt(l)
          out[0] = dz * s
          out[1] = -dx * s
        }
      }
    }
    return on ? q : -q
  }
  // is a place more than m metres inside of a wall
  inside(x, z, m = 0) {
    for (const o of this.near(x, z, x, z)) if (Room.deep(o, x, z) > m) return true
    return false
  }
  // the deepest place of a thing in a shape: [depth, way out x, z] or null
  worst(f, x, z, a, wide = 0) {
    const s = sin(a),
      c = cos(a),
      [x0, z0, x1, z1, h, step = 0.12] = f,
      r = max(hypot(x0, z0), hypot(x1, z1), hypot(x0, z1), hypot(x1, z0)) + wide,
      n = [0, 0],
      nu = max(2, min(8, ceil((x1 - x0) / 0.45))),
      nv = max(2, min(8, ceil((z1 - z0) / 0.45)))
    let w = GRIP,
      b = null
    for (const o of this.near(x - r, z - r, x + r, z + r)) {
      if (o.low > h || o.up < step) continue
      for (let i = 0; i <= nu; i++)
        for (let j = 0; j <= nv; j++) {
          const u = x0 + ((x1 - x0) * i) / nu,
            v = z0 + ((z1 - z0) * j) / nv,
            d = Room.deep(o, x + c * u + s * v, z - s * u + c * v, n)
          if (d > w) {
            w = d
            b = [d, n[0], n[1]]
          }
        }
      // a corner of the shape in the plan of the thing: steps and posts are narrower than the places above
      if (o.p.length <= 8 || !b)
        for (let i = 0; i < o.p.length; i += 2) {
          const X = o.p[i] - x,
            Z = o.p[i + 1] - z,
            u = X * c - Z * s,
            v = X * s + Z * c,
            q = [u - x0, x1 - u, v - z0, z1 - v],
            d = min(...q)
          if (d <= w) continue
          const k = q.indexOf(d),
            e = [1, -1, 0, 0][k],
            g = [0, 0, 1, -1][k]
          w = d
          b = [d, c * e + s * g, -s * e + c * g]
        }
    }
    return b
  }
  // a place for a thing beside the walls: null where it stands well, [x, z] where it goes, 0 where there is none
  place(f, x, z, a, far = FAR) {
    let X = x,
      Z = z,
      b = this.worst(f, X, Z, a)
    if (!b) return null
    for (let k = 0; k < 7; k++) {
      X += b[1] * (b[0] + 0.03)
      Z += b[2] * (b[0] + 0.03)
      if (hypot(X - x, Z - z) > far) return 0
      b = this.worst(f, X, Z, a)
      if (!b) return [X, Z]
    }
    return 0
  }
  // [type, height, x, z, ...] -> the pieces of it outside
  fence(F, m = 0.2) {
    const [k, h] = F,
      R = []
    let l = null,
      hit = false
    const end = () => {
      if (l && l.length > 5) R.push(l)
      l = null
    }
    for (let i = 2; i + 3 < F.length; i += 2) {
      const dx = F[i + 2] - F[i],
        dz = F[i + 3] - F[i + 1],
        n = max(1, ceil(hypot(dx, dz) / 0.4))
      let on = false
      for (let j = 0; j < n; j++) {
        const f = (j + 0.5) / n,
          e = j / n
        if (this.inside(F[i] + dx * f, F[i + 1] + dz * f, m)) {
          hit = true
          if (on) l.push(F[i] + dx * e, F[i + 1] + dz * e)
          on = false
          end()
          continue
        }
        if (!on) {
          l ||= [k, h, F[i] + dx * e, F[i + 1] + dz * e]
          on = true
        }
      }
      if (on) l.push(F[i + 2], F[i + 3])
    }
    end()
    return hit ? R : null
  }
}
// Q: numbers of the things, 10 each: x, z, turn, the plan (5), the step it stands over, how far it may go. ways(x, z): is there a street or a path. -> [number, x, z, ...], x NaN: it goes
export function clear(R, Q, ways) {
  const n = Q.length / 10,
    out = [],
    G = new Map(),
    key = (x, z) => floor(x / 4) * 65536 + floor(z / 4),
    size = (i) => min(Q[i * 10 + 5] - Q[i * 10 + 3], Q[i * 10 + 6] - Q[i * 10 + 4]) / 2,
    put = (i, x, z) => {
      const k = key(x, z)
      ;(G.get(k) || G.set(k, []).get(k)).push([i, x, z, size(i)])
    },
    bad = []
  for (let i = 0; i < n; i++) {
    const o = i * 10,
      p = R.place(Q.slice(o + 3, o + 9), Q[o], Q[o + 1], Q[o + 2], Q[o + 9])
    if (p === null) put(i, Q[o], Q[o + 1])
    else bad.push([i, p])
  }
  for (const [i, p] of bad) {
    let ok = !!p
    if (ok) {
      const [x, z] = p,
        s = size(i)
      if (ways?.(x, z) && !ways(Q[i * 10], Q[i * 10 + 1])) ok = false
      for (let u = -4; ok && u <= 4; u += 4)
        for (let v = -4; ok && v <= 4; v += 4)
          for (const q of G.get(key(x + u, z + v)) || []) if (hypot(q[1] - x, q[2] - z) < (s + q[3]) * 0.9) ok = false
      if (ok) put(i, x, z)
    }
    out.push(i, ok ? p[0] : NaN, ok ? p[1] : NaN)
  }
  return new Float64Array(out)
}
// A tree does not grow through a wall: stems in or at a house go, crowns end near the wall. A: records of 10 bytes, corner of the square x0, z0
export function trim(R, A, n, x0, z0) {
  const D = new DataView(A.buffer, A.byteOffset, A.length),
    O = new Uint8Array(n * 10)
  let m = 0
  for (let i = 0; i < n; i++) {
    const o = i * 10,
      x = x0 + D.getUint16(o, true) / 16,
      z = z0 + D.getUint16(o + 2, true) / 16,
      h = A[o + 4] / 7,
      r = A[o + 5] / 25
    let e = 9
    for (const q of R.near(x - 4, z - 4, x + 4, z + 4)) {
      const d = -Room.deep(q, x, z)
      if (!q.thin) e = min(e, d)
      else if (d < 0.25) e = -1
    }
    if (e < (A[o + 6] === 6 ? 0.35 : h > 3 ? 0.9 : 0.45)) continue
    O.set(A.subarray(o, o + 10), m * 10)
    if (h > 3 && r > e + 0.5) O[m * 10 + 5] = max(r * 0.55, e + 0.5) * 25
    m++
  }
  return { trees: O.slice(0, m * 10), nt: m }
}
// ---- on the page, before the furniture, trees and cars of a square are built: its lists as numbers, and what the worker says about them
export function ask(t) {
  const L = t.life || {},
    A = [],
    Q = []
  if (!t.has.has('things'))
    for (const g of [L.props, L.yards, L.more])
      for (const k in g || {}) if (FOOT[k] && Array.isArray(g[k])) A.push([g, k, FOOT[k], 0, FAR])
  if (!t.has.has('cars') && L.cars) A.push([L, 'cars', FOOT.car, 0, 0.9])
  if (!t.has.has('yards') && t.yard?.o) A.push([t.yard, 'o', null, 1, FAR])
  for (const [g, k, f, o, far] of A)
    for (const v of g[k]) {
      const [a, b, c, d, h, step = 0.12] = f || YARD[v[0]] || POST
      Q.push(v[o], v[o + 1], v[o + 2] || 0, a, b, c, d, h, step, far)
    }
  const T = L.nt && !t.has.has('trees')
  return [
    {
      Q: new Float64Array(Q),
      fence: t.has.has('things') ? null : L.fence,
      trees: T ? L.trees.slice(0, L.nt * 10) : null,
      nt: T ? L.nt : 0
    },
    A
  ]
}
export function settle(t, A, r) {
  if (!r) return
  const M = new Map()
  for (let i = 0; i < r.moved.length; i += 3) M.set(r.moved[i], [r.moved[i + 1], r.moved[i + 2]])
  let n = 0
  if (M.size)
    for (const [g, k, , o] of A)
      g[k] = g[k].flatMap((v) => {
        const p = M.get(n++)
        if (!p) return [v]
        if (Number.isNaN(p[0])) return []
        v = v.slice()
        v[o] = p[0]
        v[o + 1] = p[1]
        return [v]
      })
  if (r.fence) t.life.fence = r.fence
  if (r.trees) {
    t.life.trees = r.trees
    t.life.nt = r.nt
  }
}
