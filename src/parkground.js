import { LOG } from './fairmore.js'
import { COL } from './parkkit.js'
// The ground below Tornado's lift hill. The city model has the channel of the log boats there as broad water on a net of four metres: steps, tents of gravel and torn banks.
// Here the hollows are filled from their banks, only the green pond inside the turn of the channel stays (aerial photograph of 2025), and shrubs grow where the photograph shows them.
const { hypot, ceil, floor, max, min, abs, sin, cos, PI } = Math
const R = [-1011, -936.4, -770, -703],
  POND = [-984.5, -750.4, 8.2, 5.6, 0.28],
  Y = 103.12
const inside = (x, z) => x > R[0] && x < R[1] && z > R[2] && z < R[3]
export const dry = (x, z) => inside(x, z)
const pond = (x, z) => {
  const a = x - POND[0],
    b = z - POND[1],
    c = cos(POND[4]),
    s = sin(POND[4])
  return hypot((a * c + b * s) / POND[2], (b * c - a * s) / POND[3])
}
const cut = (x, z, h) => h < 101 && x > -962 && z > -745 // the cutting of the train itself stays
export function fill(W, put) {
  const {
      H,
      meta: { x0, z0, nx, cell }
    } = W,
    i0 = ceil((R[0] - x0) / cell),
    i1 = floor((R[1] - x0) / cell),
    j0 = ceil((R[2] - z0) / cell),
    j1 = floor((R[3] - z0) / cell),
    m = new Map()
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const x = x0 + i * cell,
        z = z0 + j * cell,
        h = H[j * nx + i]
      if (cut(x, z, h)) continue
      const w = max(
        ...[
          [0, 0],
          [2, 2],
          [-2, 2],
          [2, -2],
          [-2, -2]
        ].map(([a, b]) => W.water(x + a, z + b))
      )
      if (w > 0 && h < w + 0.02) m.set(j * nx + i, NaN)
    }
  const old = new Map([...m.keys()].map((k) => [k, H[k]]))
  for (const k of m.keys()) {
    let s = 0,
      w = 0
    for (let r = 1; r < 7 && w < 3; r++)
      for (let b = -r; b <= r; b++)
        for (let a = -r; a <= r; a++)
          if (max(abs(a), abs(b)) === r) {
            const q = k + b * nx + a
            if (!m.has(q) && !cut(x0 + (q % nx) * cell, z0 + floor(q / nx) * cell, H[q])) {
              s += H[q] / r
              w += 1 / r
            }
          }
    m.set(k, w ? s / w : old.get(k))
  }
  for (let t = 0; t < 60; t++)
    for (const k of m.keys()) {
      let s = 0,
        w = 0
      for (const q of [k - 1, k + 1, k - nx, k + nx]) {
        const h = m.get(q) ?? H[q]
        if (cut(x0 + (q % nx) * cell, z0 + floor(q / nx) * cell, h)) continue
        s += h
        w++
      }
      if (w) m.set(k, s / w)
    }
  for (const [k, h] of m) {
    const x = x0 + (k % nx) * cell,
      z = z0 + floor(k / nx) * cell,
      d = pond(x, z)
    put(k % nx, floor(k / nx), d < 1.12 ? Y - 0.35 : d < 2.1 ? min(h, Y + 0.25 + (d - 1.12) * 2.6) : h)
  }
  // the small basin beside the children's coaster is a triangle; the model's hollow round it is ground
  {
    const T = [
        [-862, -867],
        [-835, -867],
        [-851, -884]
      ],
      in3 = (x, z) => {
        let p = 0,
          q = 0
        T.forEach(([a, b], n) => {
          const [c, d] = T[(n + 1) % 3],
            v = (c - a) * (z - b) - (d - b) * (x - a)
          if (v > 0) p++
          else q++
        })
        return !p || !q
      }
    for (let j = ceil((-890 - z0) / cell); j <= floor((-856 - z0) / cell); j++)
      for (let i = ceil((-882 - x0) / cell); i <= floor((-832 - x0) / cell); i++) {
        const x = x0 + i * cell,
          z = z0 + j * cell
        if (!in3(x, z) && W.water(x, z) > 97 && H[j * nx + i] < 98.2) put(i, j, 98.2)
      }
  }
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * nx + i,
        d = pond(x0 + i * cell, z0 + j * cell),
        h = H[k]
      if (!m.has(k) && d < 1.9 && h > Y) put(i, j, d < 1.12 ? Y - 0.35 : min(h, Y + 0.25 + (d - 1.12) * 2.6))
    } // the heap of gravel that stood in the pond
}
// the pond: green duckweed round an open dark middle, reeds at its edge
export function pondWater(G, h) {
  const [X, Z, a, b, t] = POND,
    c = cos(t),
    s = sin(t),
    n = 44,
    P = (r, f) => {
      const k = r * (1 + 0.07 * sin(f * 3 + 1) + 0.045 * sin(f * 7)),
        u = a * k * cos(f),
        v = b * k * sin(f)
      return [X + u * c - v * s, Y, Z + u * s + v * c]
    },
    K = [
      [0.02, [0.012, 0.018, 0.014]],
      [0.3, [0.014, 0.022, 0.014]],
      [0.42, [0.055, 0.085, 0.02]],
      [0.62, [0.09, 0.14, 0.03]],
      [0.95, [0.075, 0.12, 0.028]],
      [1.42, [0.05, 0.07, 0.025]]
    ]
  for (let j = 0; j + 1 < K.length; j++)
    for (let i = 0; i < n; i++) {
      const f = (i / n) * 2 * PI,
        g = ((i + 1) / n) * 2 * PI,
        k = G.k,
        [r0, c0] = K[j],
        [r1, c1] = K[j + 1]
      for (const [r, q, C] of [
        [r0, f, c0],
        [r1, f, c1],
        [r1, g, c1],
        [r0, g, c0]
      ]) {
        const p = P(r + (r > 0.2 && r < 0.7 ? 0.06 * sin(q * 5 + r * 9) : 0), q)
        G.v(p[0], p[1], p[2], 0, 1, 0, C, 0)
      }
      G.i.push(k, k + 2, k + 1, k, k + 3, k + 2)
    }
  let q = 7
  const rn = () => ((q = (q * 16807) % 2147483647) - 1) / 2147483646
  for (let i = 0; i < 190; i++) {
    const f = rn() * 2 * PI,
      r = 0.86 + rn() * 0.2,
      [x, , z] = P(r, f),
      y = min(Y, h(x, z)) - 0.1,
      H = 0.7 + rn() * 0.9,
      l = (rn() - 0.5) * 0.35,
      m = (rn() - 0.5) * 0.35,
      w = 0.014 + rn() * 0.01,
      C = [0.06 + rn() * 0.05, 0.11 + rn() * 0.05, 0.022],
      e = rn() * PI,
      u = cos(e) * w,
      v = sin(e) * w
    G.quad(
      [x - u, y, z - v],
      [x + u, y, z + v],
      [x + u * 0.8 + l * 0.4, y + H * 0.6, z + v * 0.8 + m * 0.4],
      [x - u * 0.8 + l * 0.4, y + H * 0.6, z - v * 0.8 + m * 0.4],
      C,
      0,
      true
    )
    G.quad(
      [x - u * 0.8 + l * 0.4, y + H * 0.6, z - v * 0.8 + m * 0.4],
      [x + u * 0.8 + l * 0.4, y + H * 0.6, z + v * 0.8 + m * 0.4],
      [x + l, y + H, z + m],
      [x + l, y + H, z + m],
      C,
      0,
      true
    )
  }
}
// ---- shrubs: [x, z, how many, spread along x, spread along z, height]
const BED = [
  [-983, -735, 12, 9, 4, 1.6],
  [-972, -728, 10, 9, 4, 1.4],
  [-962, -722, 8, 7, 3, 1.3],
  [-995, -742, 9, 6, 5, 1.7],
  [-1003, -756, 8, 5, 6, 1.8],
  [-984, -761, 9, 11, 2.5, 1.5],
  [-996, -757, 6, 3, 5, 1.4],
  [-972, -748, 9, 5, 6, 1.6],
  [-962, -741, 9, 6, 5, 1.5],
  [-958, -754, 8, 10, 3, 1.2],
  [-944, -756, 7, 7, 3, 1.3],
  [-936, -745, 5, 4, 5, 1.4],
  [-985, -725, 10, 14, 3, 1.5],
  [-968, -716, 9, 12, 3, 1.4],
  [-953, -709, 6, 7, 2.5, 1.2],
  [-1006, -737, 7, 4, 7, 1.6],
  [-930, -757, 5, 5, 2, 1.1],
  [-918, -776, 8, 8, 3, 1.3],
  [-935, -776, 7, 9, 3, 1.3],
  [-952, -778, 7, 9, 3, 1.4],
  [-921, -790, 5, 3, 6, 1.1],
  [-898, -704, 8, 8, 5, 1.3],
  [-912, -683, 7, 4, 4, 1],
  [-884, -734, 6, 4, 4, 1.1],
  [-850, -853, 5, 4, 3, 1.3],
  [-858, -866, 6, 4, 6, 1.5],
  [-795, -838, 5, 3, 5, 1.2]
]
export function shrubs(W, buf) {
  const M = W.meta,
    wk = []
  for (const w of [...M.walk, ...M.roads]) {
    const p = w.p
    for (let i = 0; i + 3 < p.length; i += 2) {
      const a = [p[i], p[i + 1]],
        b = [p[i + 2], p[i + 3]]
      if (max(a[0], b[0]) < -1030 || min(a[0], b[0]) > -770 || max(a[1], b[1]) < -910 || min(a[1], b[1]) > -650)
        continue
      wk.push([a[0], a[1], b[0], b[1], (w.w || 2.4) / 2])
    }
  }
  const dist = (x, z, [a, b, c, d]) => {
      const u = c - a,
        v = d - b,
        t = max(0, min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)))
      return hypot(x - a - u * t, z - b - v * t)
    },
    okay = (x, z) =>
      !W.inside(x, z, W.height(x, z) + 0.5) &&
      pond(x, z) > 1.12 &&
      !wk.some((s) => dist(x, z, s) < s[4] + 1.1) &&
      !LOG.some((p, i) => i && dist(x, z, [...LOG[i - 1], ...p]) < 1.9)
  let q = 99
  const rn = () => ((q = (q * 16807) % 2147483647) - 1) / 2147483646,
    L = []
  const add = (x, z, h) => okay(x, z) && L.push([x, z, h, h * (0.45 + rn() * 0.25), rn() * 255, rn() * 7, rn() * 255])
  for (const [x, z, n, a, b, h] of BED)
    for (let i = 0; i < n; i++) {
      const f = rn() * 2 * PI,
        r = Math.sqrt(rn())
      add(x + cos(f) * r * a, z + sin(f) * r * b, h * (0.6 + rn() * 0.75))
    }
  for (let i = 0; i < 26; i++) {
    const f = (i / 26) * 2 * PI
    if (abs(((f - 0.49 + 3 * PI) % (2 * PI)) - PI) < 0.42) continue
    add(-882.5 + sin(f) * 8.9, -789 + cos(f) * 8.9, 0.55 + rn() * 0.35)
  } // the bed round the swing carousel
  const n = L.length,
    e = new ArrayBuffer(n * 10),
    b = new DataView(e),
    K = L.map(([x, z, h, r, t, c, s]) => {
      const X = floor((x - M.x0) * 16),
        Z = floor((z - M.z0) * 16)
      return { k: (Z >> 11) * 64 + (X >> 11), v: [X, Z, h, r, t, c, s] }
    }).sort((p, r) => p.k - r.k)
  K.forEach(({ v: [X, Z, h, r, t, c, s] }, i) => {
    const o = i * 10
    b.setUint16(o, X, true)
    b.setUint16(o + 2, Z, true)
    b.setUint8(o + 4, h * 7)
    b.setUint8(o + 5, r * 25)
    b.setUint8(o + 6, 5)
    b.setUint8(o + 7, t)
    b.setUint8(o + 8, c)
    b.setUint8(o + 9, s)
  })
  const a = new DataView(buf),
    m = a.getUint32(4, true),
    o = new Uint8Array(buf.byteLength + n * 10),
    A = new Uint8Array(buf),
    B = new Uint8Array(e),
    k = (p) => (a.getUint16(p + 2, true) >> 11) * 64 + (a.getUint16(p, true) >> 11)
  let i = 0,
    j = 0,
    p = 8
  o.set(A.subarray(0, 8))
  while (i < m || j < n) {
    if (j < n && (i >= m || K[j].k < k(8 + i * 10))) o.set(B.subarray(j * 10, ++j * 10), p)
    else {
      o.set(A.subarray(8 + i * 10, 18 + i * 10), p)
      i++
    }
    p += 10
  }
  new DataView(o.buffer).setUint32(4, m + n, true)
  return o.buffer
}
// The boardwalk along the long harbour building (aerial photograph: a strip of planks at the wall, three gangways to the floating terrace). The path there was a sheet without thickness 1.2 m above the
// water, so from the lake people hung in front of the windows; now they stand on planks with beams and piles.
const QUAY = [
    [-839.2, -779.4],
    [-826.2, -787.5],
    [-817.2, -793.1],
    [-809.7, -797.8],
    [-787.4, -811.7]
  ],
  GANG = [
    [-826.2, -787.5, -824.6, -784.8],
    [-817.2, -793.1, -815.5, -790.4],
    [-809.7, -797.8, -808.1, -795.2]
  ]
export function quay(G, W) {
  const wood = [0.34, 0.27, 0.19],
    dark = [0.13, 0.105, 0.08],
    LAKE = 95.4,
    H = [],
    top = (x, z) => {
      const y = W.ground(x, z, LAKE + 3)
      return y > LAKE + 0.2 && y < LAKE + 2.4 ? y : null
    }
  for (let i = 0; i + 1 < QUAY.length; i++) {
    const a = QUAY[i],
      b = QUAY[i + 1],
      L = hypot(b[0] - a[0], b[1] - a[1]),
      n = ceil(L / 0.62),
      u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
      v = [-u[1], u[0]]
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n) * L,
        x = a[0] + u[0] * t,
        z = a[1] + u[1] * t
      H.push({ x, z, u, v, y: W.inside(x, z, LAKE + 2) ? null : top(x, z), w: L / n })
    }
  }
  let l = null
  for (const p of H) if (p.y !== null) l = p.y
  if (l === null) return 0
  let made = 0
  H.forEach((p, i) => {
    const { x, z, u, v, y, w } = p
    if (y === null || W.height(x, z) > y - 0.25) return
    made++
    const c = 0.9 + 0.2 * abs(sin(i * 12.9)),
      C = wood.map((q) => q * c),
      P = (s, h, t) => [x + u[0] * s + v[0] * t, h, z + u[1] * s + v[1] * t]
    for (const e of [-0.25, 0.25])
      G.hull(
        P(e * w, y - 0.012, 0),
        [u[0] * w * 0.235, 0, u[1] * w * 0.235],
        [0, 0.05, 0],
        [v[0] * 1.34, 0, v[1] * 1.34],
        C
      )
    for (const t of [-1.2, 1.2])
      G.hull(P(0, y - 0.2, t), [(u[0] * w) / 2, 0, (u[1] * w) / 2], [0, 0.12, 0], [v[0] * 0.05, 0, v[1] * 0.05], dark)
    if (i % 6 === 2) {
      G.hull(P(0, y - 0.42, 0), [u[0] * 0.09, 0, u[1] * 0.09], [0, 0.11, 0], [v[0] * 1.3, 0, v[1] * 1.3], dark)
      for (const t of [-1.05, 1.05]) G.rod(P(0, LAKE - 1.6, t), P(0, y - 0.3, t), 0.12, 9, dark)
    }
  })
  for (const [x0, z0, x1, z1] of GANG) {
    const L = hypot(x1 - x0, z1 - z0),
      u = [(x1 - x0) / L, (z1 - z0) / L],
      v = [-u[1], u[0]],
      y0 = top(x0, z0) ?? l,
      y1 = top(x1 + u[0] * 0.8, z1 + u[1] * 0.8) ?? 95.95,
      a = 1.3,
      D = L + 0.9
    G.hull(
      [x0 + u[0] * (a + D) * 0.5, (y0 + y1) / 2 - 0.05, z0 + u[1] * (a + D) * 0.5],
      [u[0] * (D - a) * 0.5, (y1 - y0) / 2, u[1] * (D - a) * 0.5],
      [0, 0.06, 0],
      [v[0] * 0.75, 0, v[1] * 0.75],
      wood
    )
    for (const s of [-1, 1])
      (G.tube(
        [
          [a, y0],
          [D, y1]
        ].map(([t, y]) => [x0 + u[0] * t + v[0] * 0.75 * s, y + 0.95, z0 + u[1] * t + v[1] * 0.75 * s]),
        0.022,
        7,
        COL.steel
      ),
        [a, D].forEach((t, i) =>
          G.rod(
            [x0 + u[0] * t + v[0] * 0.75 * s, (i ? y1 : y0) - 0.1, z0 + u[1] * t + v[1] * 0.75 * s],
            [x0 + u[0] * t + v[0] * 0.75 * s, (i ? y1 : y0) + 0.95, z0 + u[1] * t + v[1] * 0.75 * s],
            0.022,
            7,
            COL.steel
          )
        ))
  }
  return made
}
// Open shelters of the city model are only a roof seen from above: whoever stood under one saw the sky and a loose dark line, its far edge. They get a ceiling.
export function soffits(G, W) {
  let n = 0
  const col = [0.3, 0.255, 0.2]
  for (const m of W.chunks || []) {
    const g = m.geometry,
      b = g.boundingSphere
    if (!b || !g.index || hypot(b.center.x + 900, b.center.z + 832) > b.radius + 170) continue
    const P = g.attributes.position.array,
      I = g.index.array,
      D = g.attributes.aD?.array
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3,
        c = I[i + 1] * 3,
        d = I[i + 2] * 3
      if (a === c) continue
      const x = (P[a] + P[c] + P[d]) / 3,
        z = (P[a + 2] + P[c + 2] + P[d + 2]) / 3
      if (x < -1030 || x > -770 || z < -925 || z > -740) continue
      const ux = P[c] - P[a],
        uy = P[c + 1] - P[a + 1],
        uz = P[c + 2] - P[a + 2],
        vx = P[d] - P[a],
        vy = P[d + 1] - P[a + 1],
        vz = P[d + 2] - P[a + 2],
        nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx,
        l = hypot(nx, ny, nz)
      if (ny < 0.6 * l || l < 0.8 || (D && D[(a / 3) * 4] === 80 && D[(a / 3) * 4 + 1] === 75)) continue
      const y = (P[a + 1] + P[c + 1] + P[d + 1]) / 3,
        h = y - W.height(x, z)
      if (h < 2.2 || h > 9 || W.inside(x, z, y - 0.6) || W.inside(x, z, y - 2)) continue
      const k = G.k
      for (const q of [a, d, c]) G.v(P[q], P[q + 1] - 0.07, P[q + 2], -nx / l, -ny / l, -nz / l, col, 0)
      G.i.push(k, k + 1, k + 2)
      n++
    }
  }
  return n
}
