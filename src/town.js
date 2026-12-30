import * as THREE from 'three'
import { QUAL } from './quality.js'
import { kit, SPOT, WALK } from './places.js'
import { PATIO, DOCK, PLAY, CAB, PAIR, HUTS, XM, TURN, at, HARD, ROOF, level } from './townlist.js'
// What fills the streets: terraces with fences and big parasols, city bikes, playgrounds, statues, rides of Särkänniemi, the closed market of the
// evening, and in winter the Christmas market of Keskustori with the light curtains of Hämeenkatu and the light horses of Hämeensilta.
// `when`: bits for summer day 1, winter day 2, summer night 4, winter night 8.
const { bare, box, cyl, rod, quads, label, rnd, stripe, STEEL, DARK, WHITE, GREY, WOOD, RED, BLUE, WARM } = kit,
  LOW = QUAL.low,
  { sin, cos, PI, abs, max, min, hypot, atan2 } = Math,
  TAU = PI * 2
const LEAF = [0.045, 0.13, 0.03],
  FIR = [0.018, 0.05, 0.024],
  BULB = [1, 0.62, 0.26],
  ICE = [1, 0.8, 0.56],
  BRONZE = [0.055, 0.05, 0.038],
  GRAN = [0.26, 0.24, 0.23],
  SNOW = [0.8, 0.84, 0.9]
// ---- lamps on a string: one small tetrahedron each
const TE = [
    [1, 1, 1],
    [-1, -1, 1],
    [-1, 1, -1],
    [1, -1, -1]
  ],
  TF = [
    [0, 1, 3],
    [0, 2, 1],
    [0, 3, 2],
    [1, 2, 3]
  ]
const bulbs = (L, r = 0.045, c = BULB, e = 3) => {
  const P = new Float32Array(L.length * 36),
    N = new Float32Array(L.length * 36)
  let o = 0
  for (const [x, y, z] of L)
    for (const f of TF)
      for (const k of f) {
        const v = TE[k]
        P[o] = x + v[0] * r
        P[o + 1] = y + v[1] * r
        P[o + 2] = z + v[2] * r
        N[o] = v[0] * 0.577
        N[o + 1] = v[1] * 0.577
        N[o + 2] = v[2] * 0.577
        o += 3
      }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(P, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3))
  return bare(g, c, e)
}
const walk = (P, d) => {
  const L = []
  let q = 0
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i],
      b = P[i + 1],
      l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    for (; q < l; q += d) {
      const t = q / l
      L.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
    }
    q -= l
  }
  return L
}
const sag = (a, b, s, n = 10) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - s * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]
    }),
  rope = (P, r, c) => P.slice(1).map((p, i) => rod(P[i], p, r, c, 3))
const oct = (r, x, y, z, c, sx = 1, sy = 1, a = 0) =>
    bare(new THREE.OctahedronGeometry(r, 0).scale(sx, sy, 1).rotateY(a).translate(x, y, z), c),
  tint = (c, k) => c.map((v) => v * k),
  ell = (rx, ry, rz, x, y, z, c, rx_ = 0) =>
    bare(new THREE.SphereGeometry(1, LOW ? 8 : 12, LOW ? 5 : 8).scale(rx, ry, rz).rotateX(rx_).translate(x, y, z), c)
// ---- terraces: fence of steel and dark cloth with flower boxes towards the street, wall at z = 0
function patio(n) {
  const S = [],
    L = n * 2.3 + 1.4,
    x = L / 2,
    z = 3.3,
    gap = 0.75,
    cloth = [0.03, 0.032, 0.034]
  const run = (a, b) => {
    const l = hypot(b[0] - a[0], b[1] - a[1]),
      k = max(1, Math.round(l / 1.25)),
      t = atan2(-(b[1] - a[1]), b[0] - a[0])
    S.push(rod([a[0], 1.04, a[1]], [b[0], 1.04, b[1]], 0.02, STEEL, 5))
    for (let i = 0; i <= k; i++)
      S.push(cyl(0.02, 0.02, 1.25, 5, a[0] + ((b[0] - a[0]) * i) / k, -0.2, a[1] + ((b[1] - a[1]) * i) / k, STEEL))
    S.push(
      bare(
        new THREE.BoxGeometry(l - 0.08, 0.74, 0.015).rotateY(t).translate((a[0] + b[0]) / 2, 0.55, (a[1] + b[1]) / 2),
        cloth
      )
    )
  }
  run([-x, 0.3], [-x, z])
  run([x, 0.3], [x, z])
  run([-x, z], [-gap, z])
  run([gap, z], [x, z])
  const C = [
    [0.62, 0.02, 0.06],
    [0.75, 0.16, 0.34],
    [0.8, 0.72, 0.68],
    [0.78, 0.42, 0.02],
    [0.3, 0.06, 0.42]
  ]
  const tub = (u, v, k) => {
    S.push(
      box(1.05, 0.62, 0.34, u, 0.21, v, [0.05, 0.05, 0.052]),
      box(0.97, 0.02, 0.27, u, 0.51, v, [0.03, 0.022, 0.015])
    )
    const m = LOW ? 7 : 26
    for (let i = 0; i < m; i++) {
      const p = u - 0.47 + ((i + 0.5) / m) * 0.94,
        q = v + (rnd() - 0.5) * 0.2,
        h = 0.6 + rnd() * 0.24,
        g = 0.7 + rnd() * 0.7
      S.push(LOW ? oct(0.18, p, h, q, tint(LEAF, g), 1, 0.9, i) : kit.tuft(p, h - 0.05, q, 0.09, 0.1, 6, tint(LEAF, g)))
      if (i % 3 === 0)
        S.push(
          LOW
            ? oct(0.05, p, h + 0.1, q + 0.05, C[(k + (i & 1)) % 5])
            : kit.tuft(p, h + 0.06, q + 0.05, 0.03, 0.045, 7, C[(k + (i & 1)) % 5], 0.9)
        )
    }
  }
  for (let i = 0, u = -x + 0.75; u < x - 0.5; u += 2.05, i++) if (abs(u) > gap + 0.5) tub(u, z + 0.24, i + n)
  return { S }
}
const sqp = () => {
  const S = [
      cyl(0.032, 0.03, 2.72, 6, 0, 0, 0, [0.3, 0.27, 0.22]),
      box(0.62, 0.09, 0.62, 0, 0.045, 0, [0.12, 0.12, 0.12])
    ],
    R = 1.5,
    y = 2.26,
    Q = [],
    c = [
      [-R, y, -R],
      [R, y, -R],
      [R, y, R],
      [-R, y, R]
    ],
    dn = (p, d) => [p[0], p[1] - d, p[2]]
  for (let i = 0; i < 4; i++) {
    const a = c[i],
      b = c[(i + 1) % 4],
      m = [(a[0] + b[0]) / 2, y + 0.05, (a[2] + b[2]) / 2]
    Q.push([m, a, [0, 2.8, 0]], [b, m, [0, 2.8, 0]], [a, b, dn(b, 0.2), dn(a, 0.2)])
  }
  S.push(quads(Q, [0.86, 0.85, 0.83], 0, true))
  for (const p of c) S.push(rod([0, 2.72, 0], [p[0], y - 0.01, p[2]], 0.012, [0.3, 0.27, 0.22], 4))
  return { S }
}
const CLOTH = {
  w: [0.93, 0.89, 0.8],
  k: [0.12, 0.125, 0.13],
  r: [0.5, 0.045, 0.04],
  g: [0.07, 0.2, 0.1],
  b: [0.05, 0.1, 0.26],
  s: [0.68, 0.57, 0.42]
}
// ---- the market after hours: tents with their sides down, tables under tarpaulins
const shut = (w, d, a, b) => {
  const S = [],
    h = 2.35,
    t = 3.35,
    x = w / 2,
    z = d / 2,
    n = max(4, (w / 0.42) | 0),
    T = [0.6, 0.6, 0.57]
  S.push(
    ...stripe(w, -z, h, t, z, -x, a, b, n),
    ...stripe(w, z, h, t, -z, -x, a, b, n),
    quads(
      [
        [
          [-x, h, -z],
          [-x, h, z],
          [-x, t, 0]
        ],
        [
          [x, h, z],
          [x, h, -z],
          [x, t, 0]
        ]
      ],
      a,
      0,
      true
    )
  )
  const m = LOW ? 6 : 22
  for (const [u, v, l, q] of [
    [0, z, w, 0],
    [0, -z, w, 0],
    [x, 0, d, 1],
    [-x, 0, d, 1]
  ]) {
    const Q = []
    for (let i = 0; i < m; i++) {
      const p = (i / m - 0.5) * l,
        r = ((i + 1) / m - 0.5) * l,
        o = i & 1 ? 0.05 : -0.03,
        e = i & 1 ? -0.03 : 0.05
      const f = (k, y, k2) => (q ? [u + k2, y, k] : [k, y, v + k2])
      Q.push([f(p, 0.02, o), f(r, 0.02, e), f(r, h, 0), f(p, h, 0)])
    }
    S.push(quads(Q, T, 0, true))
  }
  return { S }
}
const tarp = (a) => {
  const S = [],
    G = [0.075, 0.105, 0.085]
  S.push(
    box(2.5, 0.75, 1, 0, 0.42, 0.55, G),
    quads(
      [
        [
          [-1.3, 0.8, 0],
          [1.3, 0.8, 0],
          [1.25, 1.15, 0.55],
          [-1.25, 1.15, 0.55]
        ],
        [
          [-1.25, 1.15, 0.55],
          [1.25, 1.15, 0.55],
          [1.3, 0.78, 1.12],
          [-1.3, 0.78, 1.12]
        ]
      ],
      G,
      0,
      true
    )
  )
  for (const x of [-0.7, 0.6]) S.push(box(0.05, 0.02, 1.2, x, 1.0, 0.55, a))
  for (const s of [-1, 1]) S.push(cyl(0.022, 0.022, 2.2, 5, s * 1.25, 0, 0.05, GREY))
  S.push(bare(new THREE.CylinderGeometry(0.09, 0.09, 2.6, 6).rotateZ(PI / 2).translate(0, 2.2, 0.05), a))
  return { S }
}
// ---- Christmas: huts, spruce, gate, strings of lamps
const HC = [
    [0.21, 0.035, 0.024],
    [0.22, 0.115, 0.055],
    [0.18, 0.05, 0.028]
  ],
  HS = [
    ['GLÖGI & PIPARIT', 'KÄSITÖITÄ'],
    ['VILLASUKAT', 'LEIVONNAISIA'],
    ['JOULULAHJAT', 'LAKRITSI']
  ]
function hut(i) {
  const S = [],
    P = [],
    c = HC[i],
    x = 1.5,
    z = 1.1,
    h = 2.1,
    t = 2.95,
    o = 0.28,
    k = (t - h) / x,
    y1 = h - o * k
  S.push(
    box(3, h, 0.08, 0, h / 2, -z, c, 0.03),
    box(0.08, h, 2.2, -x, h / 2, 0, c, 0.03),
    box(0.08, h, 2.2, x, h / 2, 0, c, 0.03),
    box(3, 0.95, 0.08, 0, 0.475, z, c, 0.24),
    box(0.34, h, 0.08, -x + 0.17, h / 2, z, c, 0.16),
    box(0.34, h, 0.08, x - 0.17, h / 2, z, c, 0.16),
    box(3, 0.16, 0.08, 0, h - 0.08, z, c, 0.24)
  )
  for (const s of [-1, 1])
    S.push(
      quads(
        [
          [
            [-x, h, s * z],
            [x, h, s * z],
            [0, t, s * z]
          ]
        ],
        c,
        0.05,
        true
      )
    )
  for (let j = 0; j < 14; j++) {
    const u = -x + 0.1 + j * 0.215
    S.push(
      box(0.02, 0.94, 0.02, u, 0.47, z + 0.045, tint(c, 0.5)),
      box(0.02, h, 0.02, u, h / 2, -z - 0.045, tint(c, 0.5))
    )
    if (j < 10)
      for (const s of [-1, 1]) S.push(box(0.02, h, 0.02, s * (x + 0.045), h / 2, -z + 0.1 + j * 0.22, tint(c, 0.5)))
  }
  const roof = (d, y, q, col) =>
    quads(
      [
        [
          [-x - d, y1 + y, q],
          [-x - d, y1 + y, -q],
          [0, t + y, -q],
          [0, t + y, q]
        ],
        [
          [0, t + y, q],
          [0, t + y, -q],
          [x + d, y1 + y, -q],
          [x + d, y1 + y, q]
        ]
      ],
      col,
      0,
      true
    )
  S.push(roof(o, 0.03, z + 0.34, [0.05, 0.045, 0.04]), roof(o - 0.03, 0.17, z + 0.31, SNOW))
  for (const s of [-1, 1]) {
    S.push(
      quads(
        [
          [
            [-x - o, y1 + 0.02, s * (z + 0.32)],
            [0, t + 0.02, s * (z + 0.32)],
            [0, t + 0.17, s * (z + 0.31)],
            [-x - o, y1 + 0.16, s * (z + 0.31)]
          ],
          [
            [0, t + 0.02, s * (z + 0.32)],
            [x + o, y1 + 0.02, s * (z + 0.32)],
            [x + o, y1 + 0.16, s * (z + 0.31)],
            [0, t + 0.17, s * (z + 0.31)]
          ]
        ],
        SNOW,
        0,
        true
      )
    )
  }
  S.push(
    box(2.9, 0.05, 0.55, 0, 0.98, z + 0.12, WOOD, 0.3),
    box(2.7, 1.05, 0.04, 0, 1.5, -z + 0.12, [0.72, 0.46, 0.22], 0.95),
    box(2.6, 0.04, 0.05, 0, 2, 0.6, WARM, 1.6)
  )
  for (const y of [1.32, 1.7]) S.push(box(2.6, 0.03, 0.25, 0, y, -z + 0.27, WOOD, 0.2))
  const G = [
    [0.32, 0.05, 0.04],
    [0.6, 0.53, 0.43],
    [0.1, 0.16, 0.09],
    [0.42, 0.27, 0.1],
    [0.3, 0.2, 0.13]
  ]
  for (let j = 0; j < (LOW ? 8 : 26); j++) {
    const g = G[(rnd() * 5) | 0],
      r = j % 2
    S.push(
      box(
        0.1 + rnd() * 0.12,
        0.12 + rnd() * 0.12,
        0.14,
        -1.2 + rnd() * 2.4,
        r ? 1.08 : 1.41,
        r ? z + 0.02 + rnd() * 0.18 : -z + 0.28,
        g,
        r ? 0.3 : 0.6
      )
    )
  }
  const E = [
    [-x - o, y1 + 0.02, z + 0.36],
    [0, t + 0.02, z + 0.36],
    [x + o, y1 + 0.02, z + 0.36]
  ]
  for (const p of walk(E, LOW ? 0.3 : 0.11))
    S.push(oct(0.085, p[0], p[1] - 0.05, p[2], tint(FIR, 0.7 + rnd() * 0.8), 1.1, 0.9, rnd() * 3))
  S.push(
    bulbs(
      [
        ...walk(E, 0.17).map((p) => [p[0], p[1] - 0.03, p[2] + 0.08]),
        ...[-1, 1].flatMap((s) =>
          walk(
            [
              [s * (x + o), y1, z + 0.36],
              [s * (x + o), y1, -z - 0.3]
            ],
            0.22
          )
        )
      ],
      0.028,
      BULB,
      1.1
    )
  )
  S.push(box(1.9, 0.34, 0.05, 0, h + 0.28, z + 0.12, DARK))
  P.push(label(HS[i][0], 1.86, 0.27, 0, h + 0.28, z + 0.152, 0, 0.3))
  return { S, P }
}
function spruce() {
  // 15 m: branches in a spiral, each a drooping spine with hanging twigs, darker inside; warm lamps, a star on top
  const S = [
      cyl(0.24, 0.04, 14.6, 8, 0, 0, 0, [0.06, 0.04, 0.03]),
      cyl(1.5, 1.5, 0.75, 14, 0, -0.1, 0, [0.12, 0.07, 0.04])
    ],
    Q = [[], [], [], []],
    n = LOW ? 300 : 700,
    R = (y) => 3.5 * (1 - (y - 1.1) / 13.8) ** 0.92 + 0.08
  S.push(cyl(1.75, 0.02, 12.6, 9, 0, 1.6, 0, tint(FIR, 0.32)))
  for (let i = 0; i < n; i++) {
    const t = i / n,
      y = 1.25 + 13.2 * (1 - (1 - t) ** 0.6) + (rnd() - 0.5) * 0.3,
      r = R(y),
      a = i * 2.39996 + rnd() * 0.5,
      l = r * (0.74 + rnd() * 0.36),
      c = cos(a),
      s = sin(a),
      dr = 0.1 + l * (0.2 + rnd() * 0.12),
      tw = 0.16 + l * 0.13,
      h = (d) => 0.1 * d - dr * d ** 1.5 + 0.35 * dr * d ** 4,
      f = (d, u, v) => [c * d * l - s * u, y + h(d) + v, s * d * l + c * u],
      m = LOW ? 3 : 5
    for (let j = 0; j < m; j++) {
      const d = 0.3 + (0.62 * (j + rnd() * 0.5)) / m,
        w = tw * (1.25 - 0.75 * d),
        q = Q[d < 0.5 ? 0 : 1 + ((rnd() * 3) | 0)]
      for (const e of [-1, 1])
        q.push([f(d - 0.13, 0, 0.02), f(d + 0.09, e * w, -0.1 - rnd() * 0.16), f(d + 0.1, 0, 0.02)])
    }
    Q[1 + (i % 3)].push([f(0.72, tw * 0.4, -0.04), f(1.04, 0, 0.03), f(0.72, -tw * 0.4, -0.04)])
  }
  Q.forEach((q, i) => S.push(quads(q, tint(FIR, [0.5, 0.95, 1.25, 1.6][i]), i ? 0.16 : 0, true)))
  const L = [],
    N = LOW ? 260 : 620
  for (let i = 0; i < N; i++) {
    const t = i / N,
      y = 1.5 + 12.6 * (1 - (1 - t) ** 0.62),
      a = i * 0.41,
      r = R(y) * (0.9 + rnd() * 0.13)
    L.push([cos(a) * r, y - 0.1 - r * 0.14, sin(a) * r])
  }
  S.push(bulbs(L, 0.055, BULB, 0.9))
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU,
      f = (r, b, z) => [sin(b) * r, 14.95 + cos(b) * r, z]
    for (const z of [0.1, -0.1])
      S.push(
        quads(
          [
            [f(0, 0, z), f(0.24, a - 0.63, 0), f(0.62, a, 0)],
            [f(0, 0, z), f(0.62, a, 0), f(0.24, a + 0.63, 0)]
          ],
          ICE,
          0.8,
          true
        )
      )
  }
  return { S }
}
const gate = () => {
  const S = [],
    P = [],
    c = [0.16, 0.085, 0.045]
  for (const s of [-1, 1]) {
    S.push(
      box(0.3, 4, 0.3, s * 2.6, 2, 0, c),
      box(0.24, 3.4, 0.24, s * 3.5, 1.7, 0, c),
      box(1.2, 0.2, 0.2, s * 3.05, 3.2, 0, c)
    )
    for (let i = 0; i < 9; i++) S.push(rod([s * 2.6, 0.3 + i * 0.32, 0], [s * 3.5, 0.62 + i * 0.32, 0], 0.03, c, 4))
  }
  S.push(
    quads(
      [
        [
          [-4, 3.9, 0.3],
          [0, 5.3, 0.3],
          [0, 5.55, 0.3],
          [-4, 4.15, 0.3]
        ],
        [
          [0, 5.3, 0.3],
          [4, 3.9, 0.3],
          [4, 4.15, 0.3],
          [0, 5.55, 0.3]
        ],
        [
          [-4, 4.16, 0.32],
          [0, 5.56, 0.32],
          [0, 5.56, -0.32],
          [-4, 4.16, -0.32]
        ],
        [
          [0, 5.56, 0.32],
          [4, 4.16, 0.32],
          [4, 4.16, -0.32],
          [0, 5.56, -0.32]
        ]
      ],
      c,
      0,
      true
    ),
    box(4.7, 0.75, 0.12, 0, 3.85, 0, [0.1, 0.02, 0.018])
  )
  for (const s of [1, -1]) P.push(label('JOULUTORI', 4.4, 0.62, 0, 3.85, s * 0.075, s > 0 ? 0 : PI, 0.5))
  const E = [
    [-4, 3.95, 0.36],
    [0, 5.35, 0.36],
    [4, 3.95, 0.36]
  ]
  S.push(
    bulbs(
      [
        ...walk(E, 0.16),
        ...walk(
          E.map((p) => [p[0], p[1], -0.36]),
          0.16
        ),
        ...walk(
          [
            [-2.42, 0.4, 0.17],
            [-2.42, 3.4, 0.17]
          ],
          0.16
        ),
        ...walk(
          [
            [2.42, 0.4, 0.17],
            [2.42, 3.4, 0.17]
          ],
          0.16
        )
      ],
      0.035,
      BULB,
      1
    )
  )
  return { S, P }
}
const nutc = () => {
  const S = [box(0.9, 0.3, 0.7, 0, 0.15, 0, DARK)],
    K = [0.6, 0.42, 0.3]
  for (const s of [-1, 1])
    S.push(
      cyl(0.13, 0.13, 0.85, 10, s * 0.17, 0.3, 0, WHITE),
      cyl(0.15, 0.14, 0.4, 10, s * 0.17, 0.28, 0.02, DARK),
      cyl(0.1, 0.1, 0.75, 8, s * 0.44, 1.18, 0, RED),
      ell(0.1, 0.1, 0.1, s * 0.44, 1.13, 0, K),
      cyl(0.16, 0.12, 0.08, 10, s * 0.44, 1.9, 0, [0.6, 0.4, 0.06])
    )
  S.push(
    cyl(0.34, 0.36, 0.85, 14, 0, 1.12, 0, RED),
    cyl(0.37, 0.37, 0.09, 14, 0, 1.22, 0, DARK),
    cyl(0.24, 0.24, 0.42, 14, 0, 1.98, 0, K),
    box(0.3, 0.28, 0.1, 0, 1.94, 0.22, WHITE),
    box(0.2, 0.05, 0.06, 0, 2.12, 0.25, DARK),
    cyl(0.27, 0.29, 0.5, 14, 0, 2.38, 0, BLUE),
    cyl(0.29, 0.29, 0.06, 14, 0, 2.36, 0, [0.6, 0.4, 0.06]),
    cyl(0.05, 0.02, 0.3, 6, 0, 2.85, 0.16, RED)
  )
  for (let i = 0; i < 4; i++) S.push(ell(0.035, 0.035, 0.03, 0, 1.4 + i * 0.15, 0.36, [0.6, 0.4, 0.06]))
  return { S }
}
// strings between the spruce, poles and huts, and pools of light on the snow, in world coordinates around the spruce
const RAY = [
  [-31, -5.4],
  [-20, -5.2],
  [-9, -7.6],
  [9, -7.6],
  [20, -5.2],
  [31, -5.4],
  [-31, 4.6],
  [-20, 4.4],
  [-9, 6.8],
  [9, 6.8],
  [20, 4.4],
  [31, 4.6]
].map(([u, v]) => at(u, v))
function strings(W) {
  const y0 = W.ground(...XM),
    S = [],
    L = []
  RAY.forEach(([x, z], i) => {
    const X = x - XM[0],
      Z = z - XM[1],
      y = W.ground(x, z) - y0
    S.push(cyl(0.05, 0.04, 4.6, 6, X, y, Z, DARK), cyl(0.14, 0.14, 0.12, 8, X, y, Z, DARK))
    const add = (a, b, s) => {
        const P = sag(a, b, s)
        S.push(...rope(P, 0.008, DARK))
        L.push(...walk(P, LOW ? 0.9 : 0.45).map((p) => [p[0], p[1] - 0.06, p[2]]))
      },
      top = [X, y + 4.5, Z],
      l = hypot(X, Z)
    add([(X / l) * 1.2, 9.6, (Z / l) * 1.2], top, l * 0.05)
    if (i % 6 !== 5) {
      const [u, v] = RAY[i + 1]
      add(top, [u - XM[0], W.ground(u, v) - y0 + 4.5, v - XM[1]], 0.7)
    }
  })
  S.push(bulbs(L, 0.05, BULB, 1))
  return { S, H: glow(W, y0) }
}
function glow(W, y0) {
  const H = [],
    pool = (x, z, r, k, n = LOW ? 10 : 18) => {
      const Y = (a, d) => {
          const X = x + cos(a) * d,
            Z = z + sin(a) * d
          return [X - XM[0], W.ground(X, Z) - y0 + 0.05, Z - XM[1]]
        },
        P = [],
        C = [],
        R = [0, 0.3, 0.62, 1].map((v) => v * r),
        I = [1, 0.62, 0.2, 0]
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU,
          b = ((i + 1) / n) * TAU
        for (let j = 0; j < 3; j++)
          for (const [t, m] of [
            [a, j],
            [b, j],
            [b, j + 1],
            [a, j],
            [b, j + 1],
            [a, j + 1]
          ]) {
            P.push(...Y(t, R[m]))
            C.push(1 * I[m] * k, 0.62 * I[m] * k, 0.28 * I[m] * k)
          }
      }
      const g = new THREE.BufferGeometry(),
        N = P.length / 3
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      g.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(
          new Float32Array(N * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)),
          3
        )
      )
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3))
      g.setAttribute('aE', new THREE.Float32BufferAttribute(new Float32Array(N).fill(1), 1))
      H.push(g)
    }
  pool(...XM, 10, 0.4, 28)
  for (const [x, z, a] of HUTS) pool(x + sin(a) * 2, z + cos(a) * 2, 3.8, 0.5)
  return H
}
// a curtain of lamps between the two masts of a pair, 17.6 m along z: long at the pavements, short above the tram wires. Far away the strands are thin ribbons
const CW = 17.6,
  drop = (z) => {
    const t = abs(z) / (CW / 2)
    return 0.62 + 1.75 * max(0, (t - 0.34) / 0.66) ** 1.3 + 0.22 * sin(z * 5.1) * (t > 0.3 ? 1 : 0.35)
  }
function curtain() {
  const S = [],
    L = [],
    F = [],
    st = LOW ? 0.5 : 0.31
  for (let z = -CW / 2 + 0.35; z < CW / 2 - 0.3; z += st) {
    const l = drop(z) * (0.82 + rnd() * 0.3)
    for (let y = 0.06; y < l; y += LOW ? 0.24 : 0.155) L.push([0, -y, z])
    F.push(
      [
        [0, 0, z - 0.02],
        [0, 0, z + 0.02],
        [0, -l, z + 0.012],
        [0, -l, z - 0.012]
      ],
      [
        [-0.02, 0, z],
        [0.02, 0, z],
        [0.012, -l, z],
        [-0.012, -l, z]
      ]
    )
  }
  S.push(rod([0, 0.02, -CW / 2], [0, 0.02, CW / 2], 0.02, DARK, 4), bulbs(L, 0.029, ICE, 1.15))
  return { S, far: { S: [quads(F, ICE, 0.42, true)] } }
}
function flake() {
  const S = [],
    L = []
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU,
      f = (r, b) => [0, sin(a + b) * r, cos(a + b) * r],
      add = (p, q) => {
        S.push(rod(p, q, 0.012, GREY, 3))
        L.push(...walk([p, q], 0.085))
      }
    add(f(0.12, 0), f(0.95, 0))
    for (const [r, m] of [
      [0.42, 0.62],
      [0.68, 0.86]
    ])
      for (const s of [-1, 1]) add(f(r, 0), f(m + 0.08, s * 0.33))
  }
  S.push(bulbs(L, 0.027, ICE, 1))
  return { S }
}
// circus horse in lamps, on the bridge since 1967: outline along x, head towards +x
const HORSE = [
  [
    [-1.1, 1.55],
    [-0.6, 1.6],
    [-0.1, 1.55],
    [0.3, 1.7],
    [0.55, 2.0],
    [0.78, 2.28],
    [0.98, 2.42],
    [1.03, 2.58],
    [1.12, 2.4],
    [1.32, 2.12],
    [1.47, 1.95],
    [1.4, 1.83],
    [1.2, 1.92],
    [1.02, 1.95],
    [0.95, 1.7],
    [0.9, 1.4],
    [1.15, 1.38],
    [1.42, 1.24],
    [1.36, 0.8],
    [1.25, 0.8],
    [1.24, 1.12],
    [0.85, 1.12],
    [0.95, 0.72],
    [1.2, 0.38],
    [1.1, 0.3],
    [0.8, 0.62],
    [0.55, 1.02],
    [0, 0.96],
    [-0.5, 1.06],
    [-0.62, 0.72],
    [-0.42, 0.4],
    [-0.62, 0.02],
    [-0.76, 0.02],
    [-0.66, 0.4],
    [-0.95, 0.76],
    [-1.2, 0.5],
    [-1.32, 0.08],
    [-1.46, 0.1],
    [-1.4, 0.58],
    [-1.2, 1.1],
    [-1.22, 1.4],
    [-1.1, 1.55]
  ],
  [
    [-1.12, 1.52],
    [-1.45, 1.66],
    [-1.75, 1.45],
    [-1.85, 0.95]
  ],
  [
    [1.0, 2.5],
    [0.92, 2.8],
    [1.1, 3.0],
    [1.3, 2.92]
  ],
  [
    [-0.35, 1.58],
    [-0.3, 1.0]
  ],
  [
    [0.2, 1.62],
    [0.2, 0.98]
  ],
  [
    [-0.35, 1.3],
    [0.2, 1.3]
  ]
]
const horse = () => {
  const S = [],
    L = []
  for (const p of HORSE) {
    const P = p.map(([x, y]) => [x * 1.15, y * 1.15, 0])
    S.push(...rope(P, 0.013, GREY))
    L.push(...walk(P, 0.075))
  }
  for (const x of [-0.7, 0.5]) S.push(rod([x, -1.2, 0], [x, 1.2, 0], 0.03, DARK, 5))
  S.push(bulbs(L, 0.028, ICE, 0.7))
  return { S }
}
// ---- street furniture, playgrounds, statues
const cab = () => ({
    S: [
      box(1.2, 1.25, 0.38, 0, 0.7, 0, [0.2, 0.23, 0.21]),
      box(1.26, 0.05, 0.44, 0, 1.35, 0, [0.16, 0.18, 0.17]),
      box(1.22, 0.14, 0.4, 0, 0.05, 0, [0.3, 0.29, 0.27]),
      box(0.012, 1.15, 0.01, 0, 0.72, 0.192, DARK),
      box(0.03, 0.14, 0.03, 0.08, 0.75, 0.2, DARK),
      box(0.2, 0.2, 0.008, -0.32, 1.08, 0.194, [0.7, 0.5, 0.02])
    ]
  }),
  totem = () => ({
    S: [
      box(0.62, 2.3, 0.12, 0, 1.15, 0, [0.02, 0.09, 0.32]),
      box(0.64, 0.06, 0.14, 0, 2.32, 0, DARK),
      box(0.5, 0.5, 0.13, 0, 1.45, 0, [0.7, 0.72, 0.7]),
      box(0.5, 0.16, 0.13, 0, 2.05, 0, WHITE)
    ]
  }),
  dock = () => ({
    S: [
      box(0.5, 0.05, 0.12, 0, 0.03, 0.62, GREY),
      box(0.09, 0.72, 0.13, 0, 0.36, 0.64, [0.05, 0.055, 0.06]),
      box(0.07, 0.05, 0.02, 0, 0.6, 0.57, [0.05, 0.4, 0.2], 0.6)
    ]
  })
function play() {
  // swings, a tower with a slide, a sandpit, a spring rider
  const S = [],
    Y = [0.72, 0.42, 0.02],
    R = [0.5, 0.03, 0.025],
    B = [0.02, 0.13, 0.42],
    G = [0.05, 0.28, 0.09]
  S.push(rod([-6, 2.3, -2], [-2.4, 2.3, -2], 0.05, R))
  for (const x of [-6, -2.4]) for (const s of [-1, 1]) S.push(rod([x, 2.3, -2], [x, 0, -2 + s * 0.95], 0.045, R))
  for (const x of [-5.1, -3.3]) {
    for (const s of [-0.2, 0.2]) S.push(rod([x + s, 2.3, -2], [x + s, 0.5, -2], 0.01, GREY, 3))
    S.push(box(0.46, 0.04, 0.2, x, 0.48, -2, DARK))
  }
  for (const x of [1.2, 2.7]) for (const z of [-2.7, -1.2]) S.push(box(0.11, 3, 0.11, x, 1.5, z, WOOD))
  S.push(
    box(1.6, 0.08, 1.6, 1.95, 1.45, -1.95, WOOD),
    box(1.5, 0.7, 0.04, 1.95, 1.85, -2.7, Y),
    box(0.04, 0.7, 1.5, 2.7, 1.85, -1.95, B),
    quads(
      [
        [
          [0.9, 2.95, -3],
          [3, 2.95, -3],
          [1.95, 3.8, -1.95]
        ],
        [
          [3, 2.95, -3],
          [3, 2.95, -0.9],
          [1.95, 3.8, -1.95]
        ],
        [
          [3, 2.95, -0.9],
          [0.9, 2.95, -0.9],
          [1.95, 3.8, -1.95]
        ],
        [
          [0.9, 2.95, -0.9],
          [0.9, 2.95, -3],
          [1.95, 3.8, -1.95]
        ]
      ],
      R,
      0,
      true
    )
  )
  const sl = [
    [1.95, 1.48, -1.15],
    [1.95, 0.45, 0.9],
    [1.95, 0.3, 1.6]
  ]
  S.push(
    quads(
      [0, 1].flatMap((i) => {
        const a = sl[i],
          b = sl[i + 1],
          f = (p, s, h) => [p[0] + s, p[1] + h, p[2]]
        return [
          [f(a, -0.25, 0), f(b, -0.25, 0), f(b, 0.25, 0), f(a, 0.25, 0)],
          ...[-0.25, 0.25].map((s) => [f(a, s, -0.05), f(b, s, -0.05), f(b, s, 0.2), f(a, s, 0.2)])
        ]
      }),
      Y,
      0,
      true
    )
  )
  for (let i = 0; i < 5; i++) S.push(rod([1.15, 0.28 + i * 0.28, -2.6], [1.15, 0.28 + i * 0.28, -1.3], 0.025, GREY, 5))
  for (const [x, z, w, d] of [
    [-3.6, 1.1, 3, 0.16],
    [-3.6, 3.7, 3, 0.16],
    [-5.1, 2.4, 0.16, 2.76],
    [-2.1, 2.4, 0.16, 2.76]
  ])
    S.push(box(w, 0.26, d, x, 0.12, z, WOOD))
  S.push(box(2.9, 0.1, 2.5, -3.6, 0.04, 2.4, [0.5, 0.41, 0.27]))
  S.push(
    cyl(0.12, 0.09, 0.4, 8, 0.2, 0, 3, GREY),
    ell(0.2, 0.26, 0.48, 0.2, 0.62, 3, G),
    ell(0.14, 0.18, 0.18, 0.2, 0.98, 3.4, G),
    rod([-0.02, 0.9, 3.25], [0.42, 0.9, 3.25], 0.02, DARK, 5)
  )
  return { S }
}
const man = (o, y, z = 0, x = 0, sc = 1, c = BRONZE) => {
  // standing figure 1.8 m, o: arms as [elbow, hand] for left and right, s: seated
  const S = [],
    b = o.s ? -0.42 : 0
  if (o.s)
    for (const s of [-1, 1])
      S.push(
        rod([s * 0.1, 0.92 + b, 0], [s * 0.13, 0.94 + b, 0.44], 0.085, c, 8, 0, 0.07),
        rod([s * 0.13, 0.94 + b, 0.44], [s * 0.13, 0.06, 0.48], 0.065, c, 8, 0, 0.045),
        ell(0.05, 0.045, 0.12, s * 0.13, 0.05, 0.54, c)
      )
  else
    for (const s of [-1, 1])
      S.push(
        rod([s * 0.1, 0.92, 0], [s * 0.12, 0.48, s * 0.05 + 0.02], 0.09, c, 8, 0, 0.065),
        rod([s * 0.12, 0.48, s * 0.05 + 0.02], [s * 0.13, 0.06, s * 0.09], 0.062, c, 8, 0, 0.042),
        ell(0.05, 0.045, 0.12, s * 0.13, 0.05, s * 0.09 + 0.06, c)
      )
  if (o.skirt) S.push(cyl(0.34, 0.16, 0.95, 12, 0, 0.02, o.s ? 0.2 : 0, c))
  S.push(
    ell(0.17, 0.2, 0.125, 0, 1.0 + b, 0, c),
    ell(0.18, 0.3, 0.125, 0, 1.27 + b, 0, c),
    cyl(0.055, 0.05, 0.14, 8, 0, 1.5 + b, 0, c),
    ell(0.085, 0.115, 0.1, 0, 1.7 + b, 0.015, c)
  )
  for (const [s, [e, h]] of [
    [-1, o.l],
    [1, o.r]
  ])
    S.push(
      ell(0.075, 0.075, 0.075, s * 0.2, 1.45 + b, 0, c),
      rod([s * 0.2, 1.45 + b, 0], [e[0], e[1] + b, e[2]], 0.055, c, 7, 0, 0.045),
      rod([e[0], e[1] + b, e[2]], [h[0], h[1] + b, h[2]], 0.043, c, 7, 0, 0.032),
      ell(0.045, 0.055, 0.045, h[0], h[1] + b, h[2], c)
    )
  return S.map((g) => g.scale(sc, sc, sc).translate(x, y, z))
}
const DOWN = [
    [0.27, 1.18, 0.02],
    [0.26, 0.92, 0.1]
  ],
  DOWNL = DOWN.map((p) => [-p[0], p[1], p[2]]),
  LAP = [
    [0.27, 1.2, 0.08],
    [0.12, 1.02, 0.34]
  ],
  LAPL = LAP.map((p) => [-p[0], p[1], p[2]])
const plinth = (w, h) => [
  box(w * 1.35, 0.3, w * 1.35, 0, 0.1, 0, GRAN),
  box(w, h, w, 0, h / 2, 0, tint(GRAN, 1.15)),
  box(w * 1.12, 0.14, w * 1.12, 0, h, 0, GRAN)
]
const vapaus = () => {
  // monument of Hämeenpuisto: a bronze youth with a raised sword on a tall granite block, a flower bed around it
  const S = [
    box(4.6, 0.3, 4.6, 0, 0.05, 0, GRAN),
    box(3.6, 0.35, 3.6, 0, 0.32, 0, GRAN),
    box(2.3, 4.3, 2.3, 0, 2.6, 0, tint(GRAN, 1.12)),
    box(2.55, 0.25, 2.55, 0, 4.8, 0, GRAN),
    box(1.5, 0.35, 1.5, 0, 5.05, 0, GRAN)
  ]
  for (const [x, z, a] of [
    [0, 1.17, 0],
    [1.17, 0, PI / 2],
    [0, -1.17, PI],
    [-1.17, 0, -PI / 2]
  ])
    S.push(bare(new THREE.BoxGeometry(1.7, 1.15, 0.06).rotateY(a).translate(x, 2.7, z), BRONZE))
  S.push(
    ...man(
      {
        l: DOWNL,
        r: [
          [0.36, 1.68, 0.05],
          [0.3, 1.98, 0.12]
        ]
      },
      5.2,
      0,
      0,
      1.75
    ),
    rod([0.52, 8.55, 0.2], [0.36, 10.3, 0.5], 0.035, BRONZE, 5),
    rod([0.36, 8.72, 0.22], [0.68, 8.76, 0.24], 0.03, BRONZE, 5)
  )
  return { S }
}
const bed = () => {
  const S = [],
    C = [
      [0.62, 0.02, 0.06],
      [0.75, 0.16, 0.34],
      [0.8, 0.72, 0.68],
      [0.78, 0.42, 0.02]
    ],
    N = LOW ? 90 : 420
  for (let i = 0; i < N; i++) {
    const a = i * 2.39996,
      r = 3.6 + 1.6 * ((i + 0.5) / N),
      k = r < 4.1 ? 0 : r < 4.7 ? 2 : 1,
      x = cos(a) * r,
      z = sin(a) * r,
      g = 0.7 + rnd() * 0.6
    S.push(oct(LOW ? 0.24 : 0.14, x, 0.1 + rnd() * 0.05, z, tint(LEAF, g), 1, 0.8, a))
    if (i % 3) S.push(oct(0.07, x + 0.05, 0.25 + rnd() * 0.05, z, C[k]))
  }
  return { S }
}
const st = (f) => () => ({ S: f() }),
  ST = {
    st_stand: st(() => [...plinth(1.1, 1.7), ...man({ l: DOWNL, r: LAP }, 1.75, 0, 0, 1.15)]),
    st_sit: st(() => [
      ...plinth(1.5, 1.1),
      box(0.75, 0.62, 0.55, 0, 1.45, -0.1, BRONZE),
      ...man({ s: 1, skirt: 1, l: LAPL, r: LAP }, 1.2, 0.05, 0, 1.35)
    ]),
    st_pair: st(() => [
      ...plinth(2, 1.6),
      box(0.9, 0.7, 0.6, 0.35, 1.95, -0.2, BRONZE),
      ...man({ s: 1, l: LAPL, r: LAP }, 1.65, 0, 0.35, 1.3),
      ...man(
        {
          skirt: 1,
          l: DOWNL,
          r: [
            [0.36, 1.6, 0.1],
            [0.42, 1.85, 0.25]
          ]
        },
        1.65,
        -0.35,
        -0.5,
        1.3
      )
    ])
  }
// ---- rides
const swingc = () => {
  const S = [
    cyl(2.6, 2.4, 0.5, 16, 0, 0, 0, RED),
    cyl(0.55, 0.45, 8.6, 14, 0, 0, 0, WHITE),
    cyl(1.2, 4.6, 1.3, 20, 0, 8.4, 0, [0.6, 0.36, 0.05]),
    bare(new THREE.ConeGeometry(4.7, 1.8, 20).translate(0, 10.6, 0), RED),
    ell(0.3, 0.3, 0.3, 0, 11.7, 0, [0.7, 0.5, 0.1])
  ]
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU,
      r = i & 1 ? 4.4 : 3.5,
      x = cos(a) * r,
      z = sin(a) * r
    S.push(
      rod([x, 9.6, z], [x, 3.1, z], 0.012, GREY, 3),
      box(0.4, 0.05, 0.4, x, 3.05, z, BLUE),
      box(0.4, 0.45, 0.05, x, 3.3, z - 0.18, BLUE)
    )
  }
  return { S }
}
const viking = () => {
  const S = []
  for (const z of [-2.1, 2.1]) for (const s of [-1, 1]) S.push(rod([0, 10.5, z], [s * 5, 0, z * 1.35], 0.2, WHITE, 8))
  S.push(rod([0, 10.5, -2.4], [0, 10.5, 2.4], 0.22, GREY, 8))
  const n = 14,
    y = (t) => 2 + 2.6 * t ** 4 + 1.1 * t * t,
    Q = [],
    D = []
  for (let i = 0; i < n; i++) {
    const a = -1 + (2 * i) / n,
      b = -1 + (2 * (i + 1)) / n,
      w = (t) => 1.35 * (1 - t ** 6 * 0.85)
    for (const s of [-1, 1])
      Q.push([
        [a * 6.4, y(a), s * w(a) * 0.5],
        [b * 6.4, y(b), s * w(b) * 0.5],
        [b * 6.4, y(b) + 1.5, s * w(b)],
        [a * 6.4, y(a) + 1.5, s * w(a)]
      ])
    D.push([
      [a * 6.4, y(a) + 0.7, -w(a)],
      [b * 6.4, y(b) + 0.7, -w(b)],
      [b * 6.4, y(b) + 0.7, w(b)],
      [a * 6.4, y(a) + 0.7, w(a)]
    ])
  }
  S.push(quads(Q, [0.28, 0.12, 0.05], 0, true), quads(D, WOOD, 0, true))
  for (const s of [-1, 1]) {
    S.push(
      rod([s * 6.3, 5.6, 0], [s * 7, 8, 0], 0.22, [0.6, 0.36, 0.05], 8, 0, 0.1),
      rod([s * 7, 8, 0], [s * 7.7, 8.1, 0], 0.22, [0.6, 0.36, 0.05], 6, 0, 0.06)
    )
    for (const z of [-1, 1]) S.push(rod([0, 10.4, z], [s * 3, 3.6, z], 0.07, GREY, 5))
  }
  return { S }
}
const carou = () => {
  const S = [cyl(5.2, 5.2, 0.5, 24, 0, 0, 0, [0.4, 0.2, 0.1]), cyl(1, 1, 4, 12, 0, 0.5, 0, WHITE)],
    n = 20,
    A = [],
    B_ = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      b = ((i + 1) / n) * TAU,
      p = [cos(a) * 5.4, 4, sin(a) * 5.4],
      q = [cos(b) * 5.4, 4, sin(b) * 5.4]
    ;(i & 1 ? A : B_).push([q, p, [0, 6.6, 0]], [p, q, [q[0], 3.45, q[2]], [p[0], 3.45, p[2]]])
  }
  S.push(quads(A, RED, 0, true), quads(B_, [0.75, 0.7, 0.58], 0, true))
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU,
      r = i & 1 ? 4.3 : 3,
      x = cos(a) * r,
      z = sin(a) * r,
      y = 1.3 + 0.3 * sin(i * 2.1),
      c = [WHITE, [0.2, 0.1, 0.05], [0.6, 0.45, 0.3]][i % 3]
    S.push(rod([x, 0.5, z], [x, 4, z], 0.03, [0.7, 0.5, 0.1], 5))
    for (const g of [
      ell(0.18, 0.22, 0.5, 0, y, 0, c),
      rod([0, y + 0.1, 0.4], [0, y + 0.55, 0.62], 0.12, c, 6, 0, 0.08),
      rod([0, y + 0.58, 0.6], [0, y + 0.45, 0.9], 0.09, c, 6, 0, 0.05),
      ...[-0.12, 0.12].flatMap((s) => [
        rod([s, y - 0.1, 0.35], [s, y - 0.6, 0.55], 0.045, c, 4),
        rod([s, y - 0.1, -0.35], [s, y - 0.6, -0.5], 0.045, c, 4)
      ])
    ])
      S.push(g.rotateY(-a).translate(x, 0, z))
  }
  return { S }
}
const troika = () => {
  const S = [cyl(9.6, 9.6, 0.4, 28, 0, 0, 0, GREY), cyl(1.1, 0.8, 5.5, 14, 0, 0.4, 0, BLUE)]
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU,
      X = cos(a) * 6.2,
      Z = sin(a) * 6.2
    S.push(rod([0, 5.6, 0], [X, 4.4, Z], 0.35, RED, 8), cyl(0.3, 0.3, 2.6, 8, X, 1.9, Z, WHITE))
    for (let i = 0; i < 7; i++) {
      const b = (i / 7) * TAU,
        x = X + cos(b) * 2.5,
        z = Z + sin(b) * 2.5
      S.push(rod([X, 2.3, Z], [x, 1.9, z], 0.08, WHITE, 5), box(0.95, 0.6, 0.95, x, 1.6, z, [0.65, 0.42, 0.03]))
    }
  }
  return { S }
}
const xride = () => {
  const S = [cyl(8.4, 8.4, 0.4, 24, 0, 0, 0, GREY)]
  for (const z of [-3.4, 3.4]) for (const s of [-1, 1]) S.push(rod([0, 14, z * 0.8], [s * 6.5, 0, z], 0.32, RED, 8))
  S.push(
    rod([0, 14, -3], [0, 14, 3], 0.45, GREY, 10),
    rod([0, 14, 0], [2.2, 3.6, 0], 0.4, WHITE, 8),
    bare(new THREE.TorusGeometry(3.1, 0.35, 6, 24).rotateX(PI / 2).translate(2.3, 3.2, 0), BLUE)
  )
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    S.push(rod([2.3, 3.4, 0], [2.3 + cos(a) * 3.1, 3.2, sin(a) * 3.1], 0.12, WHITE, 5))
  }
  return { S }
}
// ---- lists
const R1 = [RED, WHITE],
  B1 = [BLUE, WHITE],
  O1 = [
    [0.72, 0.2, 0.02],
    [0.78, 0.74, 0.66]
  ],
  W1 = [WHITE, [0.62, 0.6, 0.55]]
export const TOWN = {
  ...Object.fromEntries([2, 3, 4, 5].map((n) => ['patio' + n, { far: 190, sh: 1, when: 5, make: () => patio(n) }])),
  sqp: { far: 320, sh: 1, when: 5, make: sqp },
  shut_a: { far: 420, sh: 1, when: 4, make: () => shut(5.4, 5, ...R1) },
  shut_b: { far: 420, sh: 1, when: 4, make: () => shut(4.2, 3.4, ...W1) },
  shut_c: { far: 420, sh: 1, when: 4, make: () => shut(4.2, 3.4, ...O1) },
  shut_d: { far: 420, sh: 1, when: 4, make: () => shut(3.4, 3.2, ...B1) },
  tarp_o: { far: 300, sh: 1, when: 4, make: () => tarp(O1[0]) },
  tarp_s: { far: 300, sh: 1, when: 4, make: () => tarp(BLUE) },
  hut_0: { far: 420, sh: 1, when: 10, make: () => hut(0) },
  hut_1: { far: 420, sh: 1, when: 10, make: () => hut(1) },
  hut_2: { far: 420, sh: 1, when: 10, make: () => hut(2) },
  spruce: { far: 900, sh: 1, when: 10, make: spruce },
  xgate: { far: 420, sh: 1, when: 10, make: gate },
  nutc: { far: 160, sh: 1, when: 10, make: nutc },
  xstring: { far: 420, when: 10, make: strings },
  curtain: { far: 1100, near: LOW ? 45 : 80, when: 10, make: curtain },
  flake: { far: 420, when: 10, make: flake },
  horse: { far: 700, when: 10, make: horse },
  cab: { far: 120, make: cab },
  totem: { far: 160, make: totem },
  dock: { far: 80, make: dock },
  play: { far: 260, sh: 1, make: play },
  vapaus: { far: 500, sh: 1, make: vapaus },
  bed: { far: 200, when: 5, make: bed },
  ...Object.fromEntries(Object.entries(ST).map(([k, make]) => [k, { far: 260, sh: 1, make }])),
  swingc: { far: 1100, sh: 1, make: swingc },
  viking: { far: 1100, sh: 1, make: viking },
  carou: { far: 900, sh: 1, make: carou },
  troika: { far: 900, sh: 1, make: troika },
  xride: { far: 1200, sh: 1, make: xride }
}
export const TSPOT = {}
// places everything: changes the lists of props.json (D) and fills TSPOT
export function settle(D, W) {
  const PAT = PATIO.filter((q) => level(W, q))
  const L = TSPOT,
    put = (k, ...v) => (L[k] ||= []).push(v),
    hyp = (v, x, z, r) => hypot(v[0] - x, v[1] - z) < r
  let s = 1
  const rn = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  for (const k in TOWN) delete L[k]
  for (let i = 0; i < 12; i++) {
    const r = i % 2,
      x = 853 + (i >> 1) * 4.7,
      z = -322 + r * 5.6
    if (!W.inside(x, z, W.ground(x, z) + 0.5)) D.stall.push([x, z, r ? 0 : PI, (i * 5) % 3 ? 1 : 0])
  } // the market of Tammelantori
  for (const [x, z, a, n, d, c] of PAT) {
    const S = sin(a),
      C = cos(a),
      f = (u, v) => [x + C * u + S * v, z - S * u + C * v],
      [mx, mz] = f(0, d / 2),
      h = n * 1.15 + 1.6,
      out = (v) => {
        const p = (v[0] - mx) * C - (v[1] - mz) * S,
          q = (v[0] - mx) * S + (v[1] - mz) * C
        return abs(p) > h || abs(q) > d / 2 + 0.7
      }
    for (const k of ['terrace', 'parasol', 'planter', 'planter_low']) D[k] = D[k].filter(out)
    put('patio' + n, x, z, a, { sz: (d - 0.1) / 3.3 })
    for (let i = 0; i < n; i++) {
      const [u, v] = f((i - (n - 1) / 2) * 2.3, d * 0.52)
      D.terrace.push([u, v, a + PI / 2, i % 4])
      if (i % 2 === 0 || n === 2) {
        const [p, q] = f(max(-n * 1.15 + 1, min(n * 1.15 - 1, (i - (n - 1) / 2) * 2.3 + 0.9)), d * 0.5)
        put('sqp', p, q, a, { c: CLOTH[c] })
      }
    }
  }
  for (const k of ['a', 'b', 'c', 'd']) L['shut_' + k] = SPOT['tent_' + k]
  for (const [x, z, a, k] of D.stall) put(k ? 'tarp_s' : 'tarp_o', x, z, a)
  for (const [x, z, a, k] of HUTS) put('hut_' + k, x, z, a)
  put('spruce', ...XM, 0)
  put('xstring', ...XM, 0)
  {
    const [x, z] = at(-40.5, -0.5)
    put('xgate', x, z, TURN - PI / 2)
    for (const v of [-5.6, 4.6]) put('nutc', ...at(-41, v), TURN - PI / 2)
  }
  PAIR.forEach(([x, z, u, v], i) => {
    const l = hypot(u - x, v - z),
      y = (W.ground(x, z) + W.ground(u, v)) / 2
    put('curtain', (x + u) / 2, (z + v) / 2, atan2(u - x, v - z), { y: y + 7.28, sz: (l - 0.5) / CW })
    if (i & 1)
      for (const [p, q, m] of [
        [x, z, 1],
        [u, v, -1]
      ])
        put('flake', p - ((u - x) / l) * m * 1.05, q - ((v - z) / l) * m * 1.05, atan2(u - x, v - z), {
          y: W.ground(p, q) + 5.6
        })
  })
  for (const [ax, az, bx, bz] of [
    [39, 50.3, 77, 44.6],
    [42.5, 81.6, 80.5, 75.9]
  ])
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4,
        x = ax + (bx - ax) * t,
        z = az + (bz - az) * t
      put('horse', x, z, atan2(-(bz - az), bx - ax), { y: W.ground(x, z, 1e4) + 1.35 })
    }
  for (const v of CAB) put('cab', ...v)
  const free = (x, z) => !W.inside(x, z, W.ground(x, z) + 0.5)
  for (const [x, z, n, drop] of DOCK) {
    const g = D.scooter.filter((v) => hyp(v, x, z, 6))
    if (!g.length) continue
    const [X, Z, a] = g[0],
      a0 = Math.round(a / 0.01) * 0.01,
      dx = cos(a0),
      dz = -sin(a0),
      m = min(12, Math.round(n * 0.62))
    if (!drop) D.scooter = D.scooter.filter((v) => !g.includes(v))
    const o = drop ? -1.4 : 0
    for (let i = 0; i < m; i++) {
      const k = o - (drop ? i : i - m / 2) * 0.62,
        u = X + dx * k,
        w = Z + dz * k
      if (!free(u, w)) continue
      if (!drop) put('dock', u, w, a0)
      if (rn() < 0.74) D.bike.push([u, w, a0 + (rn() - 0.5) * 0.06, 0, 8, 0.03])
    }
    const e = o + (drop ? 1 : (m / 2 + 1.2) * 0.62),
      u = X + dx * e,
      w = Z + dz * e
    if (free(u, w)) put('totem', u, w, a0 + PI)
  }
  // a set of swings and slide goes where no wall is in its way, a few metres off if need be
  const set = (x, z, a) => {
    const c = cos(a),
      s = sin(a),
      ok = (x, z) => {
        for (let u = -6; u < 3; u += 2.2)
          for (let v = -3; v < 4; v += 2.3) if (!free(x + c * u + s * v, z - s * u + c * v)) return false
        return true
      }
    for (let i = 0; i < 25; i++) {
      const r = Math.ceil(i / 8) * 1.8,
        X = x + cos(i * 0.785) * r,
        Z = z + sin(i * 0.785) * r
      if (ok(X, Z)) return put('play', X, Z, a)
    }
  }
  for (const [x, z, a, A] of PLAY) {
    if (W.inside(x, z, W.height(x, z) + 0.5) || W.water(x, z) > W.height(x, z)) continue
    set(x, z, a)
    // a second and a third set
    if (A > 700) set(x + cos(a) * 14, z - sin(a) * 14, a + 2.2)
    if (A > 1200) set(x - cos(a) * 15, z + sin(a) * 15, a + 1)
  }
  put('vapaus', -555.1, 117.5, 0.15)
  put('bed', -555.1, 117.5, 0)
  put('st_sit', -592.6, -59, 1.4)
  put('st_pair', -53, -31.5, -0.2)
  put('st_stand', 181.2, 146.1, -1.4)
  put('st_stand', -825.1, 193.7, 0)
  put('st_stand', -1103.7, 214.2, 0.4)
  put('swingc', -882.6, -789, 0)
  put('viking', -1019.4, -843.1, 1.166)
  put('carou', -920.2, -829.7, 0)
  put('carou', -974.4, -904.7, 0.4)
  put('troika', -779.2, -860.9, 0)
  put('xride', -793, -884, 0.5)
  // solid pieces of the bigger things: kind (POST 2, BOX 3, WALL 1), x, z, turn, half width, half depth, radius, height
  HARD.length = ROOF.length = 0
  for (const [x, z, a] of SPOT.bcan) ROOF.push([x, z, a, 4.3, 31.3, 4.4, 6])
  for (const [x, z, a] of SPOT.canopy) ROOF.push([x, z, a, 9.2, 3.4, 4.4, 7.7])
  for (const [x, z, a] of SPOT.flat) ROOF.push([x, z, a, 3, 17.4, 3.4, 4.1])
  const hard = (k, t, x, z, a, hx, hz, r, h) => HARD.push([k, t, x, z, a, hx, hz, r, h])
  for (const [x, z, a] of SPOT.bcan)
    for (let i = 0; i < 7; i++)
      hard('bcan', 1, x + sin(a) * (i * 8.8 - 26.4), z + cos(a) * (i * 8.8 - 26.4), a, 0.31, 0.48, 0.05, 5)
  for (const [x, z, a] of SPOT.canopy)
    for (const u of [-4.7, 4.7]) hard('canopy', 2, x + cos(a) * u, z - sin(a) * u, 0, 0, 0, 0.44, 5)
  for (const [x, z, a] of SPOT.flat)
    for (const v of [-17, -8.5, 0, 8.5, 17])
      for (const u of [-1.2, 1.2])
        hard('flat', 2, x + cos(a) * u + sin(a) * v, z - sin(a) * u + cos(a) * v, 0, 0, 0, 0.12, 3.7)
  for (let i = 0; i < 28; i += 2) {
    const a = WALK[i],
      b = WALK[i + 2]
    hard(
      'kuuma',
      1,
      (a[0] + b[0]) / 2 - a[2] * 0.6,
      (a[1] + b[1]) / 2 - a[3] * 0.6,
      atan2(-(b[1] - a[1]), b[0] - a[0]),
      hypot(b[0] - a[0], b[1] - a[1]) / 2,
      0,
      0.05,
      1.1
    )
  }
  for (const [x, z, a, n, d] of PAT) {
    const h = n * 1.15 + 0.7,
      f = (u, v) => [x + cos(a) * u + sin(a) * v, z - sin(a) * u + cos(a) * v]
    for (const s of [-1, 1]) {
      hard('terrace_f', 1, ...f(s * h, d / 2 + 0.1), a, 0, d / 2 - 0.2, 0.04, 1.1)
      hard('terrace_f', 1, ...f((s * (h + 0.75)) / 2, d), a, (h - 0.75) / 2, 0, 0.05, 1.1)
    }
  }
  for (const [x, z] of L.xgate)
    for (const v of [-3.05, 3.05]) hard('xgate', 2, x + sin(TURN) * v, z + cos(TURN) * v, 0, 0, 0, 0.5, 4)
  for (const [x, z] of RAY) hard('xgate', 2, x, z, 0, 0, 0, 0.07, 4.5)
}
