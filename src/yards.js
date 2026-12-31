import { fetchPacked } from './packed.js'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { QUAL } from './quality.js'
import { kit } from './places.js'
import { TSPOT } from './town.js'
import { pause } from './gpuq.js'
import { photo } from './texgpu.js'
// Things of ordinary streets and housing yards: bin shelters, recycling, carpet racks, washing, sandboxes, heating posts, letter boxes, post boxes...
// Where they stand is worked out by tools/build_yards.py (yards.json) from OpenStreetMap; every kind is one mesh with one picture (yards.webp,
// tools/build_yard_atlas.py), drawn as instances by props3d.js. A vertex with aE < 0 moves in the wind (props3d.js, dress()).
const LOW = QUAL.low,
  { sin, cos, max, min, abs, PI, hypot, floor } = Math,
  B = import.meta.env.BASE_URL,
  { rnd } = kit
const R = {
  board: [64, 0, 448, 224, 1.7, 0.85],
  panel: [512, 0, 512, 224, 2, 0.9],
  stone: [0, 224, 256, 256, 1.1, 1.1],
  conc: [256, 224, 256, 256, 2, 2],
  chip: [512, 224, 256, 256, 2.4, 2.4],
  sand: [768, 224, 256, 256, 2, 2],
  roof: [0, 480, 256, 128, 2.4, 1.2],
  rug0: [256, 480, 96, 128],
  rug1: [352, 480, 96, 128],
  rug2: [448, 480, 96, 128],
  rug3: [544, 480, 96, 128],
  cl0: [640, 480, 96, 96],
  cl1: [736, 480, 96, 96],
  cl2: [832, 480, 96, 96],
  logs: [640, 576, 256, 160],
  posti: [0, 608, 160, 128],
  hiek: [160, 608, 160, 64],
  hiek2: [160, 672, 160, 64],
  plan: [320, 608, 320, 128],
  park: [320, 736, 96, 160],
  ev: [416, 736, 96, 160],
  parcel: [0, 736, 320, 224],
  lab0: [512, 736, 128, 25],
  lab1: [512, 762, 128, 25],
  lab2: [512, 788, 128, 25],
  lab3: [512, 814, 128, 25],
  lab4: [512, 840, 128, 25],
  lab5: [512, 866, 128, 25],
  clock: [640, 736, 160, 160],
  bar: [800, 736, 224, 40],
  tag: [800, 776, 96, 96],
  notes: [896, 776, 128, 96],
  straw: [800, 936, 128, 88]
}
const W0 = [300 / 1024, 1 - 992 / 1024] // white: the plain colour of the part
const flat = (g) => {
  const n = g.attributes.position.count,
    u = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    u[i * 2] = W0[0]
    u[i * 2 + 1] = W0[1]
  }
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2))
  return g
}
// a picture over a part: seen along the main direction of each triangle, at its real size; turn: across instead of along
const skin = (g, k, turn) => {
  const [X, Y, w, h, sx, sy] = R[k],
    P = g.attributes.position,
    N = g.attributes.normal,
    n = P.count,
    u = new Float32Array(n * 2)
  g.computeBoundingBox()
  const b = g.boundingBox,
    lo = [b.min.x, b.min.y, b.min.z],
    s = [b.max.x - lo[0], b.max.y - lo[1], b.max.z - lo[2]],
    o = rnd()
  for (let i = 0; i < n; i += 3) {
    const nx = abs(N.getX(i)),
      ny = abs(N.getY(i)),
      nz = abs(N.getZ(i))
    let [p, q] = nx > ny && nx > nz ? [2, 1] : ny > nz ? [0, 2] : [0, 1]
    if (turn === undefined ? s[q] > s[p] * 1.5 : turn) [p, q] = [q, p]
    const fx = sx ? min(1, s[p] / sx) : 1,
      fy = sy ? min(1, s[q] / sy) : 1
    for (let j = i; j < i + 3; j++) {
      const v = [P.getX(j), P.getY(j), P.getZ(j)]
      const a = (v[p] - lo[p]) / (s[p] || 1),
        c = (v[q] - lo[q]) / (s[q] || 1)
      u[j * 2] = (X + 1.5 + (o * (1 - fx) + a * fx) * (w - 3)) / 1024
      u[j * 2 + 1] = 1 - (Y + h - 1.5 - (o * (1 - fy) + c * fy) * (h - 3)) / 1024
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2))
  return g
}
const box = (w, h, d, x, y, z, c, e) => flat(kit.box(w, h, d, x, y, z, c, e)),
  cyl = (...a) => flat(kit.cyl(...a)),
  rod = (...a) => flat(kit.rod(...a)),
  quads = (...a) => flat(kit.quads(...a)),
  sb = (k, w, h, d, x, y, z, c, turn) => skin(kit.box(w, h, d, x, y, z, c), k, turn)
const move = (g, f) => (f(g), g),
  at =
    (x, y, z, a = 0) =>
    (g) =>
      g.rotateY(a).translate(x, y, z),
  ball = (r, x, y, z, c, n = 10, m = 7) => flat(kit.bare(new THREE.SphereGeometry(r, n, m).translate(x, y, z), c))
// a printed plate, front to +Z before the turn
const plate = (k, w, h, x, y, z, a = 0, c = [1, 1, 1], tilt = 0) => {
  const [X, Y, W, H] = R[k],
    g = new THREE.PlaneGeometry(w, h).toNonIndexed(),
    u = g.attributes.uv
  for (let i = 0; i < u.count; i++)
    u.setXY(i, (X + 1 + u.getX(i) * (W - 2)) / 1024, 1 - (Y + 1 + (1 - u.getY(i)) * (H - 2)) / 1024)
  const uv = u.clone()
  const b = kit.bare(g.rotateX(tilt).rotateY(a).translate(x, y, z), c)
  b.setAttribute('uv', uv)
  return b
}
// cloth: both sides, hangs from y down, its lower edge moves. Along x, at z
const cloth = (k, w, h, x, y, z, c = [1, 1, 1], amp = 0.05, a = 0, nx = 3, ny = 4) => {
  const mk = (s) => {
    const g = new THREE.PlaneGeometry(w, h, nx, ny).toNonIndexed(),
      P = g.attributes.position,
      u = g.attributes.uv,
      n = P.count,
      e = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const v = (h / 2 - P.getY(i)) / h,
        q = P.getX(i)
      e[i] = -amp * v * v - 1e-4
      P.setZ(i, sin(q * 9 + x * 5) * 0.018 * v + s * 0.004)
    }
    if (s < 0) {
      const I = P.array,
        U = u.array
      for (let t = 0; t < n; t += 3) {
        for (let d = 0; d < 3; d++) [I[t * 3 + 3 + d], I[t * 3 + 6 + d]] = [I[t * 3 + 6 + d], I[t * 3 + 3 + d]]
        for (let d = 0; d < 2; d++) [U[t * 2 + 2 + d], U[t * 2 + 4 + d]] = [U[t * 2 + 4 + d], U[t * 2 + 2 + d]]
        ;[e[t + 1], e[t + 2]] = [e[t + 2], e[t + 1]]
      }
    }
    g.computeVertexNormals()
    const uv = k ? u.clone() : null
    if (k) {
      const [X, Y, W, H] = R[k]
      for (let i = 0; i < n; i++)
        uv.setXY(i, (X + 1 + u.getX(i) * (W - 2)) / 1024, 1 - (Y + 1 + (1 - u.getY(i)) * (H - 2)) / 1024)
    }
    const b = kit.bare(
      g
        .translate(0, -h / 2, 0)
        .rotateY(a)
        .translate(x, y, z),
      c
    )
    b.setAttribute('aE', new THREE.BufferAttribute(e, 1))
    return k ? (b.setAttribute('uv', uv), b) : flat(b)
  }
  return [mk(1), mk(-1)]
}
const STEEL = [0.42, 0.44, 0.45],
  DARK = [0.03, 0.032, 0.034],
  BLACK = [0.012, 0.012, 0.013],
  WHITE = [0.82, 0.82, 0.8],
  GREY = [0.3, 0.31, 0.31],
  CAB = [0.36, 0.38, 0.35],
  RED = [0.5, 0.045, 0.03],
  FALU = [0.34, 0.05, 0.03],
  WOOD = [0.62, 0.42, 0.25],
  OLD = [0.5, 0.46, 0.4],
  GREEN = [0.03, 0.12, 0.06],
  POSTI = [1, 0.18, 0.01],
  BLUE = [0.03, 0.12, 0.42],
  YEL = [0.9, 0.55, 0.03]
// a rounded cushion of small pointed leaves or blossoms over the rim of a tub: y foot, r half width, h height, a..b size
const dome = (y, r, h, n, a, b, C) =>
  Array.from({ length: n }, (_, i) => {
    const t = i * 2.39996,
      u = Math.sqrt((i + 0.5) / n),
      k = 0.86 + 0.2 * rnd(),
      X = cos(t) * r * u * k,
      Z = sin(t) * r * u * k,
      Y = y + h * Math.sqrt(max(0, 1 - u * u * 0.92)) * k,
      q = a + (b - a) * rnd(),
      e = rnd() * 6.283,
      c = cos(e),
      s = sin(e),
      up = 0.35 + 0.5 * rnd(),
      l = C[floor(rnd() * C.length)],
      g = 0.7 + 0.45 * rnd()
    return quads(
      [
        [
          [X - c * q, Y - up * q * 0.5, Z - s * q],
          [X + s * q * 0.62, Y, Z - c * q * 0.62],
          [X + c * q, Y + up * q * 0.5, Z + s * q],
          [X - s * q * 0.62, Y + up * q * 0.3, Z + c * q * 0.62]
        ]
      ],
      l.map((v) => v * g),
      0,
      true
    )
  })
const leaf = (x, y, z, r, n, C) =>
  Array.from({ length: n }, () => {
    const a = rnd() * 6.283,
      d = Math.sqrt(rnd()) * r,
      q = 0.05 + rnd() * 0.06,
      b = rnd() * 3.14,
      X = x + cos(a) * d,
      Z = z + sin(a) * d,
      Y = y + rnd() * r * 0.9,
      c = C[floor(rnd() * C.length)]
    return quads(
      [
        [
          [X - cos(b) * q, Y, Z - sin(b) * q],
          [X + cos(b) * q, Y + q * 0.4, Z + sin(b) * q],
          [X + cos(b) * q * 0.6, Y + q * 1.7, Z + sin(b) * q * 0.6 + q * 0.5],
          [X - cos(b) * q * 0.7, Y + q * 1.5, Z - sin(b) * q * 0.7 - q * 0.4]
        ]
      ],
      c,
      0,
      true
    )
  })
const wheel = (x, y, z, r, w, c = BLACK, a = 0) =>
  flat(
    kit.bare(
      new THREE.CylinderGeometry(r, r, w, 12)
        .rotateZ(PI / 2)
        .rotateY(a)
        .translate(x, y, z),
      c
    )
  )
const hexa = (b, t, h, y, z = 0, c) => {
  const [w0, d0] = b,
    [w1, d1] = t,
    p = (s, q, k) => [(s * (k ? w1 : w0)) / 2, y + (k ? h : 0), z + (q * (k ? d1 : d0)) / 2]
  return flat(
    kit.quads(
      [
        [p(-1, 1, 0), p(1, 1, 0), p(1, 1, 1), p(-1, 1, 1)],
        [p(1, -1, 0), p(-1, -1, 0), p(-1, -1, 1), p(1, -1, 1)],
        [p(1, 1, 0), p(1, -1, 0), p(1, -1, 1), p(1, 1, 1)],
        [p(-1, -1, 0), p(-1, 1, 0), p(-1, 1, 1), p(-1, -1, 1)],
        [p(-1, 1, 1), p(1, 1, 1), p(1, -1, 1), p(-1, -1, 1)]
      ],
      c
    )
  )
}
// a container on four wheels, 660 litres, and one on two, 240 litres. The body is light: the colour of the piece paints it
const big = (body, lid, lab) => [
  hexa([1.14, 0.62], [1.32, 0.76], 0.9, 0.16, 0, body),
  box(
    1.38,
    0.05,
    0.05,
    0,
    1.05,
    0.39,
    body.map((v) => v * 0.8)
  ),
  box(
    1.38,
    0.05,
    0.05,
    0,
    1.05,
    -0.39,
    body.map((v) => v * 0.8)
  ),
  hexa([1.4, 0.86], [1.38, 0.78], 0.06, 1.06, 0, lid),
  hexa([1.38, 0.78], [1.3, 0.42], 0.13, 1.12, -0.02, lid),
  rod([-0.3, 1.16, 0.38], [0.3, 1.16, 0.38], 0.014, DARK),
  ...[-1, 1].flatMap((s) => [
    box(0.05, 0.06, 0.32, s * 0.7, 0.88, 0, DARK),
    ...[-1, 1].map((q) => wheel(s * 0.45, 0.09, q * 0.24, 0.09, 0.05))
  ]),
  ...[-0.36, -0.12, 0.12, 0.36].map((x) =>
    box(
      0.035,
      0.7,
      0.02,
      x,
      0.6,
      0.365,
      body.map((v) => v * 0.88)
    )
  ),
  plate(lab, 0.5, 0.1, 0, 0.78, 0.392, 0, [1, 1, 1], -0.07)
]
const small = (body, lid, lab) => [
  hexa([0.44, 0.5], [0.56, 0.66], 0.9, 0.1, 0, body),
  hexa([0.6, 0.74], [0.5, 0.6], 0.07, 1, 0, lid),
  box(0.5, 0.035, 0.035, 0, 1.0, -0.38, DARK),
  wheel(-0.24, 0.1, -0.24, 0.1, 0.05),
  wheel(0.24, 0.1, -0.24, 0.1, 0.05),
  plate(lab, 0.34, 0.07, 0, 0.78, 0.335, 0, [1, 1, 1], -0.09)
]
const G0 = [0.045, 0.12, 0.06],
  G1 = [0.05, 0.053, 0.056],
  LID = { lab0: GREEN, lab1: GREY, lab2: BLUE, lab3: [0.22, 0.1, 0.035], lab4: YEL, lab5: G1 }
const rug = (k, x, z, y = 1.62) => [
  ...cloth(k, 0.7, 1.15, x, y, z + 0.035, [1, 1, 1], 0.035, 0, 2, 4),
  ...cloth(k, 0.7, 0.8, x, y, z - 0.035, [0.8, 0.8, 0.8], 0.03, 0, 2, 3),
  skin(kit.box(0.7, 0.02, 0.08, x, y + 0.005, z, [1, 1, 1]), k)
]
const rack = (r) => [
  ...[-1.35, 1.35].flatMap((x) => [
    rod([x, 0, -0.62], [x, 1.62, -0.45], 0.028, STEEL, 7),
    rod([x, 0, 0.62], [x, 1.62, 0.45], 0.028, STEEL, 7),
    rod([x, 1.62, -0.47], [x, 1.62, 0.47], 0.028, STEEL, 7),
    rod([x, 0.5, -0.56], [x, 0.5, 0.56], 0.02, STEEL, 6)
  ]),
  ...[-0.45, 0, 0.45].map((z) => rod([-1.38, 1.62, z], [1.38, 1.62, z], 0.024, STEEL, 7)),
  rod([-1.35, 0.5, 0], [1.35, 0.5, 0], 0.02, STEEL, 6),
  ...r
]
const tpost = (x) => [
  cyl(0.05, 0.045, 1.95, 8, x, 0, 0, GREEN),
  box(0.05, 0.05, 1.5, x, 1.95, 0, GREEN),
  rod([x, 1.55, 0], [x, 1.94, 0.45], 0.018, GREEN),
  rod([x, 1.55, 0], [x, 1.94, -0.45], 0.018, GREEN)
]
const wash = (list) =>
  list.flatMap(([k, w, h, x, z, c]) => [
    ...cloth(k, w, h, x, 1.955, z, c, 0.09),
    box(0.02, 0.06, 0.02, x - w * 0.4, 1.96, z, WOOD),
    box(0.02, 0.06, 0.02, x + w * 0.4, 1.96, z, WOOD)
  ])
const shirt = (x, z, c) => [
  ...cloth(null, 0.46, 0.66, x, 1.95, z, c, 0.09),
  ...cloth(null, 0.2, 0.3, x - 0.31, 1.95, z + 0.01, c, 0.06, 0.2, 1, 2),
  ...cloth(null, 0.2, 0.3, x + 0.31, 1.95, z + 0.01, c, 0.06, -0.2, 1, 2)
]
const shed = (b, skinK, c, slats) => {
  const o = [sb('conc', 5.1, 0.08, 2.7, 0, 0.0, 0, [0.75, 0.75, 0.73])],
    w = (x, z, l, a) => {
      if (slats) {
        const n = Math.round(l / 0.16)
        for (let i = 0; i < n; i++) {
          const u = ((i + 0.5) / n) * l - l / 2
          o.push(move(sb('board', 0.1, 1.75, 0.03, u, 1.02, 0, c), at(x, 0, z, a)))
        }
        for (const y of [0.4, 1.7]) o.push(move(sb('board', l, 0.07, 0.05, 0, y, -0.04, c), at(x, 0, z, a)))
      } else o.push(move(sb('panel', l, 1.8, 0.06, 0, 1.04, 0, c, false), at(x, 0, z, a)))
    }
  w(0, -1.25, 4.9, 0)
  w(-2.42, 0, 2.5, PI / 2)
  w(2.42, 0, 2.5, PI / 2)
  w(-1.72, 1.25, 1.4, 0)
  w(1.72, 1.25, 1.4, 0)
  for (const x of [-2.42, 0, 2.42])
    for (const z of [-1.25, 1.25]) if (x || z < 0) o.push(sb('board', 0.11, 2.25, 0.11, x, 1.12, z, c))
  for (const x of [-1, 1]) o.push(sb('board', 0.11, 2.2, 0.11, x, 1.1, 1.25, c))
  const roof = move(kit.box(5.6, 0.12, 3.3, 0, 0, 0, slats ? [0.16, 0.165, 0.17] : [0.14, 0.13, 0.13]), (g) =>
    g.rotateX(0.09).translate(0, 2.34, 0)
  )
  o.push(
    skin(roof, 'conc'),
    move(sb('board', 5.64, 0.2, 0.04, 0, 2.18, 1.67, c, false), (g) => g)
  )
  o.push(...b)
  return o
}
const TOPS = [-1.55, 0, 1.55].map((x, i) => [x, i])
const stone = (seed) => {
  let g = new THREE.IcosahedronGeometry(0.46, 2)
  const P = g.attributes.position,
    f = (x, y, z) =>
      sin(x * 5.1 + seed) * 0.06 + sin(y * 6.3 + seed * 2.1 + z * 3) * 0.05 + sin(z * 7.7 + seed * 1.3 + x * 4) * 0.045
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i),
      l = 1 + f(x, y, z) * 2
    P.setXYZ(i, x * l * 1.2, y * l * 0.82 + 0.2, z * l * 0.95)
  }
  g.computeVertexNormals()
  return skin(kit.bare(g, [0.62, 0.6, 0.58]), 'stone')
}
const mbox = (x, c) => [
  box(0.36, 0.3, 0.18, x, 1.18, 0.02, c),
  move(
    box(
      0.4,
      0.02,
      0.24,
      0,
      0,
      0,
      c.map((v) => v * 0.7)
    ),
    (g) => g.rotateX(0.22).translate(x, 1.345, 0.03)
  ),
  box(0.28, 0.02, 0.01, x, 1.25, 0.113, DARK),
  box(0.12, 0.06, 0.005, x, 1.12, 0.113, WHITE)
]
const mails = (n) => [
  ...(n > 2 ? [-1, 1] : [0]).map((s) => sb('board', 0.09, 1.1, 0.09, s * n * 0.17, 0.52, -0.05, OLD)),
  sb('board', n * 0.42 + 0.1, 0.1, 0.05, 0, 1.0, -0.05, OLD, false),
  ...Array.from({ length: n }, (_, i) =>
    mbox((i - (n - 1) / 2) * 0.42, [GREEN, G1, [0.5, 0.5, 0.48], RED, BLUE, [0.75, 0.75, 0.72]][(i * 5 + n) % 6])
  ).flat()
]
const bench2 = (z, s) => [
  ...[0, 1, 2].map((i) => sb('board', 1.5, 0.03, 0.11, 0, 0.44, z + (i - 1) * 0.125, WOOD, false)),
  ...[0, 1, 2].map((i) =>
    move(sb('board', 1.5, 0.1, 0.03, 0, 0, 0, WOOD, false), (g) =>
      g.rotateX(s * 0.2).translate(0, 0.6 + i * 0.14, z + s * (0.22 + i * 0.03))
    )
  )
]
// ---- the kinds. S: parts, far: gone at, o: also seen in winter unless warm
export const YARD = {
  postbox: {
    far: 130,
    sh: 1,
    make: () => [
      cyl(0.035, 0.035, 0.95, 8, 0, 0, -0.02, G1),
      cyl(0.16, 0.16, 0.03, 12, 0, 0, -0.02, G1),
      box(0.46, 0.58, 0.34, 0, 1.24, 0, POSTI),
      flat(
        kit.bare(
          new THREE.CylinderGeometry(0.17, 0.17, 0.46, 14, 1, false, 0, PI)
            .rotateZ(PI / 2)
            .rotateX(-PI / 2 + PI)
            .scale(1, 0.6, 1)
            .translate(0, 1.53, 0),
          POSTI
        )
      ),
      box(0.34, 0.03, 0.02, 0, 1.44, 0.172, DARK),
      plate('posti', 0.36, 0.288, 0, 1.22, 0.1725),
      ...[1, -1].map((s) => plate('posti', 0.3, 0.24, s * 0.2325, 1.24, 0, (s * PI) / 2)),
      box(0.16, 0.09, 0.005, 0.0, 1.02, 0.173, WHITE)
    ]
  },
  parcel: {
    far: 170,
    sh: 1,
    make: () => [
      box(3.2, 2.1, 0.62, 0, 1.08, 0, [0.62, 0.63, 0.63]),
      plate('parcel', 3.18, 2.08, 0, 1.09, 0.316),
      box(3.36, 0.06, 0.95, 0, 2.2, 0.12, POSTI),
      sb('conc', 3.3, 0.08, 0.8, 0, 0.02, 0.02, GREY)
    ]
  },
  charger: {
    far: 110,
    make: () => [
      box(0.42, 1.55, 0.26, 0, 0.82, 0, WHITE),
      plate('ev', 0.4, 0.66, 0, 1.18, 0.1335),
      box(0.5, 0.06, 0.36, 0, 0.03, 0, GREY),
      ...[-1, 1].flatMap((s) => [
        cyl(0.05, 0.04, 0.16, 8, s * 0.24, 0.98, 0.06, BLACK),
        rod([s * 0.26, 0.96, 0.08], [s * 0.34, 0.45, 0.14], 0.016, BLACK),
        rod([s * 0.34, 0.45, 0.14], [s * 0.3, 0.2, 0.12], 0.016, BLACK),
        rod([s * 0.3, 0.2, 0.12], [s * 0.22, 0.5, 0.05], 0.016, BLACK)
      ]),
      rod([0.75, 0, -0.1], [0.75, 2.4, -0.1], 0.03, STEEL),
      box(0.5, 0.5, 0.02, 0.75, 2.15, -0.06, BLUE),
      plate('ev', 0.24, 0.4, 0.75, 2.15, -0.048)
    ]
  },
  clock: {
    far: 200,
    sh: 1,
    make: () => {
      const h = (a, l, w, s) =>
        move(box(w, l, 0.012, 0, l / 2 - 0.06, 0, BLACK), (g) =>
          g
            .rotateZ(-a)
            .rotateY(s > 0 ? 0 : PI)
            .translate(0, 4.05, s * 0.155)
        )
      return [
        cyl(0.09, 0.07, 3.6, 10, 0, 0, 0, DARK),
        cyl(0.2, 0.17, 0.25, 12, 0, 0, 0, DARK),
        flat(kit.bare(new THREE.CylinderGeometry(0.5, 0.5, 0.28, 28).rotateX(PI / 2).translate(0, 4.05, 0), DARK)),
        ...[1, -1].flatMap((s) => {
          const q = plate('clock', 0.92, 0.92, 0, 4.05, s * 0.146, s > 0 ? 0 : PI),
            P = q.attributes.position,
            e = q.attributes.aE.array
          for (let i = 0; i < P.count; i++) e[i] = 0.35
          return [q, h(1.12, 0.3, 0.045, s), h(0.8, 0.42, 0.03, s)]
        })
      ]
    }
  },
  meter: {
    far: 90,
    make: () => [
      box(0.32, 1.35, 0.24, 0, 0.72, 0, [0.1, 0.13, 0.17]),
      plate('park', 0.3, 0.5, 0, 1.1, 0.1235),
      rod([0, 1.3, -0.05], [0, 2.4, -0.05], 0.028, STEEL),
      box(0.42, 0.42, 0.03, 0, 2.55, -0.03, BLUE),
      plate('park', 0.26, 0.433, 0, 2.55, -0.013)
    ]
  },
  deep: {
    far: 150,
    sh: 1,
    make: () => [
      skin(kit.cyl(0.78, 0.76, 1.0, 20, 0, 0, 0, [0.42, 0.3, 0.2]), 'board', true),
      ...[0.12, 0.92].map((y) => cyl(0.79, 0.79, 0.05, 20, 0, y, 0, G1)),
      cyl(0.8, 0.62, 0.16, 20, 0, 1.0, 0, GREEN),
      cyl(0.62, 0.3, 0.14, 20, 0, 1.16, 0, GREEN),
      box(0.5, 0.12, 0.14, 0, 1.2, 0.5, GREEN),
      box(0.36, 0.05, 0.02, 0, 1.22, 0.575, BLACK),
      rod([0, 1.28, -0.12], [0, 1.44, 0], 0.02, STEEL),
      rod([0, 1.44, 0], [0, 1.28, 0.12], 0.02, STEEL),
      plate('lab5', 0.42, 0.085, 0, 0.72, 0.79)
    ]
  },
  ...Object.fromEntries(
    ['lab0', 'lab1', 'lab2', 'lab3', 'lab4', 'lab5'].map((l, i) => [
      'bin4_' + i,
      { far: 120, make: () => big(i === 2 || i === 3 ? G1 : G0, LID[l], l) }
    ])
  ),
  ...Object.fromEntries(
    ['lab2', 'lab3', 'lab4', 'lab5'].map((l, i) => [
      'bin6_' + i,
      { far: 100, make: () => small(G1, LID[l] === G1 ? G0 : LID[l], l) }
    ])
  ),
  shelter_a: {
    far: 240,
    sh: 1,
    make: () =>
      shed(
        TOPS.flatMap(([x, i]) => big(G1, i ? BLUE : G0, i ? 'lab2' : 'lab5').map((g) => g.translate(x, 0.05, -0.55))),
        'panel',
        FALU
      )
  },
  shelter_b: {
    far: 240,
    sh: 1,
    make: () =>
      shed(
        TOPS.flatMap(([x, i]) =>
          big(G0, i === 1 ? LID.lab3 : G1, i === 1 ? 'lab3' : 'lab5').map((g) => g.translate(x, 0.05, -0.55))
        ),
        'board',
        [0.3, 0.3, 0.28],
        true
      )
  },
  cab2: {
    far: 120,
    make: () => [
      sb('conc', 0.96, 0.16, 0.38, 0, 0.07, 0, GREY),
      box(0.92, 1.12, 0.34, 0, 0.7, 0, CAB),
      move(
        box(
          0.98,
          0.04,
          0.42,
          0,
          0,
          0,
          CAB.map((v) => v * 0.9)
        ),
        (g) => g.rotateX(0.06).translate(0, 1.28, 0)
      ),
      box(0.008, 1.02, 0.004, 0.02, 0.7, 0.171, DARK),
      box(0.86, 0.008, 0.004, 0, 1.2, 0.171, DARK),
      box(0.86, 0.008, 0.004, 0, 0.2, 0.171, DARK),
      box(0.03, 0.12, 0.02, 0.09, 0.74, 0.175, DARK),
      ...[0.94, 1, 1.06].map((y) => box(0.24, 0.014, 0.006, -0.24, y, 0.171, GREY)),
      plate(
        'tag',
        0.36,
        0.36,
        0.26,
        0.5,
        0.1722,
        0,
        CAB.map((v) => v * 1.7)
      ),
      box(0.12, 0.09, 0.004, -0.3, 0.72, 0.172, YEL)
    ]
  },
  cab3: {
    far: 90,
    make: () => [
      box(0.42, 0.98, 0.24, 0, 0.5, 0, [0.13, 0.17, 0.13]),
      box(0.46, 0.04, 0.3, 0, 1.0, 0.01, [0.1, 0.13, 0.1]),
      box(0.36, 0.008, 0.004, 0, 0.9, 0.121, BLACK),
      box(0.008, 0.76, 0.004, 0.17, 0.52, 0.121, BLACK),
      box(0.1, 0.07, 0.004, -0.05, 0.78, 0.122, YEL)
    ]
  },
  grit: {
    far: 120,
    make: () => [
      hexa([0.95, 0.6], [1.12, 0.74], 0.56, 0.02, 0, YEL),
      move(
        box(
          1.2,
          0.05,
          0.84,
          0,
          0,
          0,
          YEL.map((v) => v * 0.85)
        ),
        (g) => g.rotateX(0.16).translate(0, 0.66, 0)
      ),
      hexa([1.12, 0.74], [1.12, 0.6], 0.1, 0.57, -0.02, YEL),
      plate('hiek', 0.6, 0.22, 0, 0.36, 0.362, 0, [1, 1, 1], -0.12),
      box(0.2, 0.03, 0.03, 0, 0.6, 0.42, BLACK)
    ]
  },
  grit_b: {
    far: 120,
    make: () => [
      hexa([0.95, 0.6], [1.12, 0.74], 0.56, 0.02, 0, GREEN),
      move(box(1.2, 0.05, 0.84, 0, 0, 0, GREEN), (g) => g.rotateX(0.16).translate(0, 0.66, 0)),
      hexa([1.12, 0.74], [1.12, 0.6], 0.1, 0.57, -0.02, GREEN),
      plate('hiek2', 0.6, 0.22, 0, 0.36, 0.362, 0, [1, 1, 1], -0.12)
    ]
  },
  sbox: {
    far: 110,
    make: () => [
      box(1.3, 0.62, 0.5, 0, 0.36, 0, [0.1, 0.16, 0.11]),
      sb('board', 1.36, 0.05, 0.62, 0, 0.7, 0.02, [0.3, 0.33, 0.28], false),
      box(1.2, 0.02, 0.012, 0, 0.5, 0.252, BLACK),
      plate('hiek2', 0.5, 0.18, 0, 0.3, 0.256),
      ...[-0.5, 0.5].map((x) => box(0.1, 0.06, 0.46, x, 0.03, 0, G1))
    ]
  },
  pallets: {
    far: 160,
    sh: 1,
    make: () => {
      const o = [],
        pal = (x, y, z, a) => {
          const l = []
          for (let i = 0; i < 5; i++) l.push(sb('board', 1.2, 0.022, 0.1, 0, 0.13, (i - 2) * 0.17, OLD, false))
          for (const s of [-1, 0, 1])
            l.push(
              sb('board', 0.1, 0.1, 0.8, s * 0.54, 0.065, 0, OLD),
              sb('board', 0.1, 0.02, 0.8, s * 0.54, 0.01, 0, OLD)
            )
          l.forEach((g) => o.push(g.rotateY(a).translate(x, y, z)))
        }
      for (let i = 0; i < 6; i++) pal(-0.75 + rnd() * 0.05, i * 0.145, rnd() * 0.05, (rnd() - 0.5) * 0.1)
      for (let i = 0; i < 2; i++) pal(0.75, i * 0.145, 0.02, (rnd() - 0.5) * 0.12)
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++)
          o.push(
            skin(
              kit.box(
                0.27,
                0.13,
                0.76 - (j === 3 && i > 1 ? 0.4 : 0),
                0.75 + (i - 1.5) * 0.29,
                0.29 + 0.07 + j * 0.135,
                j === 3 && i > 1 ? -0.2 : 0,
                [0.52, 0.5, 0.47]
              ),
              'conc'
            )
          )
      return o
    }
  },
  pot: {
    far: 90,
    warm: 1,
    make: () => [
      skin(kit.cyl(0.24, 0.31, 0.44, 14, 0, 0, 0, [0.55, 0.54, 0.52]), 'conc'),
      cyl(0.28, 0.28, 0.05, 12, 0, 0.42, 0, [0.03, 0.022, 0.015]),
      ...dome(0.33, 0.37, 0.4, LOW ? 40 : 130, 0.055, 0.09, [
        [0.045, 0.12, 0.025],
        [0.07, 0.17, 0.035],
        [0.03, 0.075, 0.02],
        [0.1, 0.2, 0.05]
      ]),
      ...dome(0.36, 0.37, 0.41, LOW ? 26 : 90, 0.026, 0.044, [
        [0.46, 0.02, 0.035],
        [0.56, 0.05, 0.08],
        [0.36, 0.012, 0.03],
        [0.55, 0.13, 0.2]
      ])
    ]
  },
  carpet: {
    far: 130,
    sh: 1,
    warm: 1,
    make: () => rack([...rug('rug0', -0.75, 0.45), ...rug('rug1', 0.35, 0), ...rug('rug2', 0.9, -0.45)])
  },
  carpet_b: { far: 130, sh: 1, make: () => rack([...rug('rug3', 0.4, 0.45)]) },
  lines: {
    far: 140,
    sh: 1,
    warm: 1,
    make: () => [
      ...tpost(-2.3),
      ...tpost(2.3),
      ...[-0.65, -0.22, 0.22, 0.65].map((z) => rod([-2.3, 1.97, z], [2.3, 1.95, z], 0.006, WHITE, 4)),
      ...wash([
        ['cl0', 1.5, 1.35, -1.25, 0.65, [1, 1, 1]],
        ['cl1', 1.4, 1.3, 0.5, 0.65, [1, 1, 1]],
        ['cl2', 0.6, 1, 1.75, 0.65, [1, 1, 1]],
        [null, 1.5, 1.4, 0.9, -0.22, [0.85, 0.85, 0.83]]
      ]),
      ...shirt(-1.7, 0.22, [0.12, 0.2, 0.42]),
      ...shirt(-0.9, 0.22, [0.7, 0.68, 0.62]),
      ...shirt(-0.1, 0.22, [0.5, 0.06, 0.07]),
      ...shirt(-1.4, -0.65, [0.05, 0.05, 0.06])
    ]
  },
  lines_b: {
    far: 140,
    sh: 1,
    make: () => [
      ...tpost(-2.3),
      ...tpost(2.3),
      ...[-0.65, -0.22, 0.22, 0.65].map((z) => rod([-2.3, 1.97, z], [2.3, 1.95, z], 0.006, WHITE, 4)),
      ...wash([
        ['cl2', 1.4, 1.3, -1.1, 0.22, [1, 1, 1]],
        [null, 0.6, 1, 0.3, 0.22, [0.25, 0.42, 0.6]]
      ])
    ]
  },
  sand: {
    far: 130,
    make: () => [
      skin(kit.box(2.7, 0.16, 2.7, 0, 0.06, 0, [0.9, 0.82, 0.68]), 'sand'),
      ...[
        [0, 1.42, 2.98, 0.14],
        [0, -1.42, 2.98, 0.14],
        [1.42, 0, 0.14, 2.7],
        [-1.42, 0, 0.14, 2.7]
      ].map(([x, z, w, d]) => sb('board', w, 0.3, d, x, 0.14, z, WOOD)),
      flat(kit.cyl(0.34, 0.04, 0.2, 9, 0.5, 0.13, 0.3, [0.5, 0.42, 0.3])),
      cyl(0.08, 0.1, 0.16, 9, -0.4, 0.14, 0.5, RED),
      cyl(0.07, 0.09, 0.14, 9, 0.75, 0.14, -0.6, BLUE),
      rod([-0.75, 0.15, 0.2], [-0.5, 0.17, 0.05], 0.014, YEL),
      box(0.1, 0.02, 0.09, -0.46, 0.16, 0.02, YEL),
      box(0.3, 0.1, 0.14, 0.05, 0.2, -0.45, YEL),
      box(0.12, 0.1, 0.14, 0.14, 0.29, -0.45, RED),
      ...[-0.09, 0.09].flatMap((x) =>
        [-0.08, 0.08].map((z) => wheel(0.05 + x, 0.17, -0.45 + z, 0.04, 0.03, BLACK, PI / 2))
      )
    ]
  },
  table: {
    far: 130,
    sh: 1,
    make: () => [
      ...[-2, -1, 0, 1, 2].map((i) => sb('board', 1.8, 0.04, 0.14, 0, 0.74, i * 0.15, OLD, false)),
      ...[-1, 1].flatMap((s) =>
        [0, 1].map((i) => sb('board', 1.8, 0.04, 0.14, 0, 0.45, s * (0.68 + i * 0.15), OLD, false))
      ),
      ...[-0.6, 0.6].flatMap((x) => [
        sb('board', 0.045, 0.09, 1.75, x, 0.39, 0, OLD),
        sb('board', 0.045, 0.09, 0.74, x, 0.68, 0, OLD),
        ...[-1, 1].map((s) =>
          move(sb('board', 0.045, 0.85, 0.09, 0, 0, 0, OLD), (g) => g.rotateX(s * 0.5).translate(x, 0.36, s * 0.46))
        )
      ])
    ]
  },
  bbq: {
    far: 80,
    make: () => [
      flat(kit.bare(new THREE.SphereGeometry(0.29, 14, 8).translate(0, 0.82, 0), BLACK)),
      cyl(0.3, 0.3, 0.02, 16, 0, 0.81, 0, STEEL),
      box(0.14, 0.03, 0.03, 0, 1.13, 0, OLD),
      ...[0, 1, 2].map((i) =>
        rod(
          [sin(i * 2.094) * 0.13, 0.62, cos(i * 2.094) * 0.13],
          [sin(i * 2.094) * 0.33, 0, cos(i * 2.094) * 0.33],
          0.014,
          STEEL
        )
      ),
      sb('board', 0.5, 0.03, 0.3, 0.52, 0.76, 0, OLD, false),
      rod([0.72, 0, 0], [0.7, 0.75, 0], 0.014, STEEL)
    ]
  },
  swing: {
    far: 140,
    sh: 1,
    make: () => [
      ...[-0.85, 0.85].flatMap((x) => [
        ...[-1, 1].map((s) => rod([x, 0, s * 1.05], [x, 2.05, s * 0.16], 0.04, WOOD, 5)),
        sb('board', 0.06, 0.09, 1.0, x, 1.25, 0, WOOD),
        ...[-1, 1].map((s) => rod([x * 0.9, 0.36, s * 0.55], [x * 0.9, 1.98, s * 0.2], 0.012, STEEL, 5))
      ]),
      rod([-0.95, 2.05, 0], [0.95, 2.05, 0], 0.045, WOOD, 6),
      ...bench2(-0.62, -1),
      ...bench2(0.62, 1),
      ...[0, 1, 2, 3].map((i) => sb('board', 1.5, 0.03, 0.12, 0, 0.27, (i - 1.5) * 0.15, WOOD, false)),
      ...[-1, 1].map((s) =>
        skin(
          move(kit.box(2.1, 0.03, 0.95, 0, 0, 0, [0.16, 0.2, 0.17]), (g) =>
            g.rotateX(s * 0.4).translate(0, 2.0, s * 0.42)
          ),
          'conc'
        )
      )
    ]
  },
  flag: {
    far: 420,
    sh: 1,
    make: () => {
      const o = [
          cyl(0.075, 0.04, 9.6, 10, 0, 0, 0, WHITE),
          cyl(0.13, 0.13, 0.22, 10, 0, 0, 0, GREY),
          ball(0.07, 0, 9.64, 0, [0.75, 0.5, 0.12], 10, 7),
          rod([0.09, 1.1, 0], [0.07, 9.4, 0], 0.006, WHITE, 4)
        ],
        n = 9,
        L = 3.4,
        P = [],
        q = (i, s, c) => {
          const t = i / n,
            h = 0.36 * (1 - t * 0.82),
            y = 9.35 - t * L * 0.72 - s * h,
            x = 0.07 + t * L * 0.62 + s * h * 0.35
          return [x, y, 0]
        }
      for (let i = 0; i < n; i++) {
        const A = [0, 1 / 3, 2 / 3],
          C = [
            [0.82, 0.82, 0.8],
            [0.01, 0.07, 0.36],
            [0.82, 0.82, 0.8]
          ]
        A.forEach((a, j) => {
          const g = quads([[q(i, a), q(i, a + 1 / 3), q(i + 1, a + 1 / 3), q(i + 1, a)]], C[j], 0, true),
            E = g.attributes.aE.array,
            X = g.attributes.position
          for (let v = 0; v < E.length; v++) E[v] = -0.32 * min(1, (X.getX(v) - 0.05) / 2) - 1e-4
          o.push(g)
        })
      }
      void P
      return o
    }
  },
  board: {
    far: 130,
    sh: 1,
    make: () => [
      ...[-0.8, 0.8].map((x) => box(0.08, 1.9, 0.08, x, 0.92, 0, G1)),
      box(1.66, 0.96, 0.06, 0, 1.35, 0, G1),
      plate('plan', 1.54, 0.84, 0, 1.35, 0.034),
      plate('notes', 1.4, 0.84, 0, 1.35, -0.034, PI),
      box(1.8, 0.05, 0.26, 0, 1.9, 0, G1)
    ]
  },
  rock: { far: 150, sh: 1, make: () => [stone(1.7)] },
  rock_b: { far: 150, sh: 1, make: () => [stone(4.4)] },
  heat: {
    far: 110,
    make: () => [
      box(0.07, 1.05, 0.07, 0, 0.52, 0, STEEL),
      box(0.24, 0.32, 0.15, 0, 1.0, 0.02, [0.5, 0.52, 0.53]),
      box(0.26, 0.03, 0.18, 0, 1.17, 0.02, G1),
      ...[-1, 1].map((s) => box(0.08, 0.13, 0.01, s * 0.055, 0.98, 0.098, G1)),
      box(0.09, 0.045, 0.006, -0.05, 1.1, 0.097, WHITE),
      box(0.09, 0.045, 0.006, 0.055, 1.1, 0.097, WHITE)
    ]
  },
  maila: { far: 110, make: () => mails(4) },
  mailb: { far: 110, make: () => mails(2) },
  tramp: {
    far: 150,
    sh: 1,
    warm: 1,
    make: () => {
      const o = [flat(kit.bare(new THREE.CylinderGeometry(1.5, 1.5, 0.02, 24).translate(0, 0.8, 0), BLACK))],
        g = new THREE.RingGeometry(1.46, 1.82, 24, 1).rotateX(-PI / 2).translate(0, 0.84, 0)
      o.push(flat(kit.bare(g, [0.02, 0.16, 0.45])))
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 2 * PI,
          x = cos(a) * 1.84,
          z = sin(a) * 1.84
        o.push(
          rod([x, 0, z], [x, 2.55, z], 0.024, STEEL, 6),
          rod([x, 2.5, z], [cos(a + PI / 3) * 1.84, 2.5, sin(a + PI / 3) * 1.84], 0.012, BLACK, 4)
        )
        for (let k = 1; k < 4; k++)
          o.push(
            rod(
              [cos(a) * 1.84, 0.84 + k * 0.42, sin(a) * 1.84],
              [cos(a + PI / 3) * 1.84, 0.84 + k * 0.42, sin(a + PI / 3) * 1.84],
              0.004,
              BLACK,
              3
            )
          )
      }
      return o
    }
  },
  wood: {
    far: 110,
    sh: 1,
    make: () => [
      skin(kit.box(2.1, 1.05, 0.42, 0, 0.62, 0, [0.9, 0.85, 0.78]), 'logs', false),
      ...[-1.1, 1.1].map((x) => sb('board', 0.07, 1.35, 0.07, x, 0.66, 0, OLD)),
      sb('board', 2.3, 0.09, 0.12, 0, 0.05, 0.12, OLD, false),
      sb('board', 2.3, 0.09, 0.12, 0, 0.05, -0.12, OLD, false),
      move(box(2.45, 0.025, 0.7, 0, 0, 0, [0.03, 0.09, 0.06]), (g) => g.rotateX(0.12).translate(0, 1.27, 0.03))
    ]
  },
  barrow: {
    far: 70,
    make: () => [
      hexa([0.42, 0.55], [0.62, 0.95], 0.28, 0.36, 0, GREEN),
      box(0.5, 0.03, 0.7, 0, 0.6, 0, [0.06, 0.04, 0.025]),
      wheel(0, 0.19, 0.62, 0.19, 0.08),
      ...[-1, 1].flatMap((s) => [
        rod([s * 0.06, 0.19, 0.62], [s * 0.3, 0.55, -0.95], 0.016, STEEL),
        rod([s * 0.24, 0.42, -0.35], [s * 0.26, 0, -0.42], 0.016, STEEL)
      ])
    ]
  },
  trailer: {
    far: 170,
    sh: 1,
    make: () => [
      sb('chip', 1.24, 0.36, 2.2, 0, 0.66, 0, [0.5, 0.52, 0.53]),
      move(box(1.26, 0.03, 2.24, 0, 0, 0, [0.02, 0.07, 0.2]), (g) => g.translate(0, 0.86, 0)),
      box(1.28, 0.1, 2.26, 0, 0.82, 0, [0.02, 0.06, 0.18]),
      ...[-1, 1].flatMap((s) => [
        wheel(s * 0.74, 0.29, -0.1, 0.29, 0.16),
        box(0.2, 0.03, 0.74, s * 0.74, 0.62, -0.1, G1),
        rod([s * 0.45, 0.45, 1.1], [0, 0.42, 2.1], 0.03, STEEL),
        box(0.12, 0.09, 0.02, s * 0.5, 0.5, -1.13, RED)
      ]),
      rod([0, 0.42, 2.05], [0, 0.4, 2.4], 0.035, STEEL),
      rod([0, 0, 2.0], [0, 0.5, 2.0], 0.02, STEEL)
    ]
  },
  skip: {
    far: 220,
    sh: 1,
    make: () => {
      const c = [0.62, 0.2, 0.05],
        o = [],
        wall = (a, b, y0, y1) =>
          skin(
            kit.quads(
              [
                [
                  [a[0], y0, a[1]],
                  [b[0], y0, b[1]],
                  [b[2], y1, b[3]],
                  [a[2], y1, a[3]]
                ]
              ],
              c,
              0,
              true
            ),
            'chip'
          )
      o.push(
        wall([0.95, 1.1, 0.95, 1.95], [0.95, -1.1, 0.95, -1.95], 0.12, 1.25),
        wall([-0.95, 1.1, -0.95, 1.95], [-0.95, -1.1, -0.95, -1.95], 0.12, 1.25),
        wall([-0.95, 1.1, -0.95, 1.95], [0.95, 1.1, 0.95, 1.95], 0.12, 1.25),
        wall([-0.95, -1.1, -0.95, -1.95], [0.95, -1.1, 0.95, -1.95], 0.12, 1.25)
      )
      for (const x of [-0.97, 0.97])
        o.push(
          box(
            0.09,
            0.08,
            3.95,
            x,
            1.25,
            0,
            c.map((v) => v * 0.7)
          ),
          box(0.06, 0.16, 0.2, x * 1.03, 0.9, 0.7, DARK),
          box(0.06, 0.16, 0.2, x * 1.03, 0.9, -0.7, DARK)
        )
      o.push(box(1.9, 0.07, 2.4, 0, 0.13, 0, G1))
      o.push(skin(kit.box(1.8, 0.05, 3.3, 0, 0.86, 0, [0.5, 0.46, 0.4]), 'stone'))
      for (let i = 0; i < 16; i++) {
        const l = 0.5 + rnd() * 1.4
        o.push(
          skin(
            move(
              kit.box(
                l,
                0.04 + rnd() * 0.12,
                0.1 + rnd() * 0.3,
                0,
                0,
                0,
                [
                  [0.6, 0.45, 0.3],
                  [0.7, 0.7, 0.68],
                  [0.4, 0.2, 0.14]
                ][i % 3]
              ),
              (g) =>
                g
                  .rotateZ((rnd() - 0.5) * 0.7)
                  .rotateY(rnd() * 3.1)
                  .translate((rnd() - 0.5) * 0.7, 0.98 + rnd() * 0.3, (rnd() - 0.5) * 2.2)
            ),
            i % 3 === 1 ? 'conc' : 'board'
          )
        )
      }
      return o
    }
  },
  lorry: {
    far: 320,
    sh: 1,
    make: () => {
      const c = [0.05, 0.22, 0.1],
        o = [],
        W2 = 1.25,
        wl = (z, tw) =>
          [-1, 1].forEach((s) => {
            o.push(wheel(s * 1.05, 0.5, z, 0.5, 0.34), wheel(s * 1.225, 0.5, z, 0.27, 0.02, [0.45, 0.46, 0.47]))
            if (tw) o.push(box(0.5, 0.05, 1.25, s * 1.0, 1.08, z, G1))
          }) // cab forward (+Z), body with the press, hopper behind
      wl(3.0)
      wl(-0.9, 1)
      wl(-2.2, 1)
      o.push(
        box(0.9, 0.24, 8.2, 0, 0.82, -0.1, G1),
        box(2.4, 0.5, 0.25, 0, 0.62, 4.28, G1),
        box(2.46, 0.62, 1.95, 0, 1.18, 3.35, WHITE)
      )
      const s0 = [
        [-W2 + 0.03, 1.45],
        [W2 - 0.03, 1.45],
        [W2 - 0.1, 2.75],
        [-W2 + 0.1, 2.75]
      ]
      o.push(
        quads(
          [
            [
              [s0[0][0], 1.45, 4.33],
              [s0[1][0], 1.45, 4.33],
              [s0[2][0], 2.75, 4.08],
              [s0[3][0], 2.75, 4.08]
            ],
            [
              [s0[1][0], 1.45, 4.33],
              [s0[1][0], 1.45, 2.38],
              [s0[2][0], 2.75, 2.38],
              [s0[2][0], 2.75, 4.08]
            ],
            [
              [s0[0][0], 1.45, 2.38],
              [s0[0][0], 1.45, 4.33],
              [s0[3][0], 2.75, 4.08],
              [s0[3][0], 2.75, 2.38]
            ],
            [
              [s0[3][0], 2.75, 4.08],
              [s0[2][0], 2.75, 4.08],
              [s0[2][0], 2.75, 2.38],
              [s0[3][0], 2.75, 2.38]
            ]
          ],
          WHITE
        )
      )
      const gl = [0.012, 0.016, 0.02]
      o.push(
        quads(
          [
            [
              [-1.08, 1.62, 4.312],
              [1.08, 1.62, 4.312],
              [1.02, 2.52, 4.14],
              [-1.02, 2.52, 4.14]
            ],
            [
              [W2 - 0.03, 1.6, 4.05],
              [W2 - 0.03, 1.6, 3.05],
              [W2 - 0.085, 2.5, 3.05],
              [W2 - 0.085, 2.5, 3.9]
            ],
            [
              [-W2 + 0.03, 1.6, 3.05],
              [-W2 + 0.03, 1.6, 4.05],
              [-W2 + 0.085, 2.5, 3.9],
              [-W2 + 0.085, 2.5, 3.05]
            ]
          ],
          gl
        ),
        box(1.5, 0.26, 0.02, 0, 1.2, 4.335, G1),
        ...[-1, 1].flatMap((s) => [
          box(0.34, 0.16, 0.04, s * 0.95, 0.72, 4.41, [0.8, 0.8, 0.76], 0.15),
          box(0.1, 0.42, 0.22, s * 1.42, 2.1, 4.1, BLACK),
          rod([s * 1.2, 2.3, 4.05], [s * 1.42, 2.25, 4.1], 0.02, BLACK),
          box(0.16, 0.12, 0.03, s * 1.0, 0.95, -4.78, [0.6, 0.02, 0.01], 0.5),
          box(0.12, 0.1, 0.12, s * 0.7, 2.86, 2.6, [1, 0.42, 0.02], 0.8),
          box(0.03, 0.08, 5.6, s * 1.262, 1.36, -0.7, [0.75, 0.75, 0.72])
        ]),
        box(2.5, 1.75, 5.35, 0, 2.2, -0.55, c),
        box(2.3, 0.14, 5.2, 0, 3.12, -0.55, c),
        ...[-2.6, -1.3, 0, 1.3].flatMap((z) =>
          [-1, 1].map((s) =>
            box(
              0.05,
              1.7,
              0.09,
              s * 1.27,
              2.2,
              z,
              c.map((v) => v * 0.75)
            )
          )
        ),
        box(2.44, 0.1, 2.0, 0, 2.8, 3.24, [0.7, 0.7, 0.68]),
        box(2.3, 0.34, 0.5, 0, 2.98, 2.62, WHITE)
      )
      for (const s of [-1, 1])
        o.push(
          box(0.34, 0.07, 1.3, s * 1.08, 1.1, 3.0, G1),
          box(0.34, 0.5, 0.06, s * 1.08, 0.86, 2.34, G1),
          box(0.05, 0.46, 1.9, s * 1.2, 0.78, 1.15, [0.62, 0.62, 0.6]),
          box(0.012, 1.42, 0.02, s * 1.236, 1.62, 2.98, G1),
          box(0.03, 0.04, 0.2, s * 1.24, 1.5, 3.12, BLACK),
          box(0.3, 0.42, 0.9, s * 1.0, 0.72, 1.9, G1),
          box(0.36, 0.05, 2.5, s * 1.05, 1.14, -1.55, G1),
          box(0.012, 0.3, 5.3, s * 1.262, 1.56, -0.55, [0.72, 0.6, 0.03])
        )
      for (const y of [1.08, 1.2, 1.32]) o.push(box(1.4, 0.03, 0.02, 0, y, 4.35, [0.5, 0.5, 0.5]))
      for (const s of [-1, 1])
        o.push(move(plate('lab5', 2.2, 0.43, 0, 0, 0), (g) => g.rotateY((s * PI) / 2).translate(s * 1.3, 2.35, -0.7)))
      o.push(
        quads(
          [
            [
              [1.25, 1.1, -3.2],
              [1.25, 1.1, -4.5],
              [1.25, 2.0, -4.75],
              [1.25, 3.2, -3.9]
            ],
            [
              [1.25, 1.1, -3.2],
              [1.25, 3.2, -3.9],
              [1.25, 3.2, -3.2]
            ],
            [
              [-1.25, 1.1, -4.5],
              [-1.25, 1.1, -3.2],
              [-1.25, 3.2, -3.9],
              [-1.25, 2.0, -4.75]
            ],
            [
              [-1.25, 1.1, -3.2],
              [-1.25, 3.2, -3.2],
              [-1.25, 3.2, -3.9]
            ],
            [
              [1.25, 2.0, -4.75],
              [-1.25, 2.0, -4.75],
              [-1.25, 3.2, -3.9],
              [1.25, 3.2, -3.9]
            ],
            [
              [1.25, 1.1, -4.5],
              [-1.25, 1.1, -4.5],
              [-1.25, 1.42, -4.6],
              [1.25, 1.42, -4.6]
            ],
            [
              [1.25, 3.2, -3.9],
              [-1.25, 3.2, -3.9],
              [-1.25, 3.2, -3.2],
              [1.25, 3.2, -3.2]
            ]
          ],
          c,
          0,
          true
        ),
        quads(
          [
            [
              [1.1, 1.42, -4.62],
              [-1.1, 1.42, -4.62],
              [-1.1, 2.0, -4.76],
              [1.1, 2.0, -4.76]
            ]
          ],
          BLACK
        )
      )
      for (const g of big(G0, G1, 'lab5'))
        o.push(g.translate(0, -0.65, 0).rotateY(PI).rotateX(0.9).translate(0, 1.72, -5.0))
      void tpost
      return o
    }
  },
  cones: {
    far: 140,
    sh: 1,
    make: () => {
      const o = [],
        cone = (x, z) =>
          o.push(
            box(0.36, 0.035, 0.36, x, 0.02, z, [0.8, 0.13, 0.01]),
            cyl(0.14, 0.03, 0.68, 12, x, 0.03, z, [0.85, 0.15, 0.01]),
            cyl(0.108, 0.078, 0.16, 12, x, 0.28, z, [0.95, 0.95, 0.93]),
            cyl(0.066, 0.045, 0.1, 12, x, 0.52, z, [0.95, 0.95, 0.93])
          )
      for (const [x, z] of [
        [-0.75, 0.95],
        [0.75, 0.9],
        [0.8, -0.95],
        [-0.8, -0.9]
      ])
        cone(x, z)
      for (const [z, a] of [
        [1.35, 0],
        [-1.35, PI]
      ]) {
        o.push(
          plate('bar', 1.5, 0.26, 0, 0.9, z + (a ? -0.02 : 0.02), a),
          plate('bar', 1.5, 0.26, 0, 0.9, z + (a ? 0.02 : -0.02), a + PI)
        )
        for (const x of [-0.68, 0.68])
          o.push(box(0.05, 1.0, 0.03, x, 0.5, z, WHITE), box(0.05, 0.04, 0.5, x, 0.02, z, G1))
      }
      o.push(cyl(0.34, 0.34, 0.012, 18, 0, 0.0, 0, BLACK), cyl(0.33, 0.33, 0.05, 18, 0.5, 0.0, 0.2, [0.1, 0.085, 0.07]))
      return o
    }
  }
}
let mat
const material = (r) =>
  (mat ||= (async () => {
    const t = await photo(r, B + 'photo/yards.webp', 0, 0, { srgb: true, light: true, flip: true, an: LOW ? 1 : 4 })
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: t, roughness: 0.62, metalness: 0.02 })
    m.name = 'yard'
    return m
  })())
const NAMES = {
  grill: () => ['bbq', {}],
  bin4: (v) => ['bin4_' + [0, 1, 2, 3, 4, 5, 5, 5][v[3] | 0], {}],
  bin6: (v) => ['bin6_' + ({ 2: 0, 3: 1, 4: 2 }[v[3]] ?? 3), {}],
  rock: (v, i) => [i & 1 ? 'rock_b' : 'rock', { s: v[3] || 1 }],
  grit: (v, i) => [i % 3 ? 'grit' : 'grit_b', {}],
  flaga: () => ['flag', {}],
  flagb: () => ['flag', {}],
  shelter_a: () => ['shelter_a', {}]
}
let data
export const yards = () =>
  (data ||= fetchPacked(B + 'photo/yards.json')
    .then((r) => {
      if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error('no yards.json')
      return r.json()
    })
    .then((items) => {
      // Generated backyard props that otherwise occupy the Laikunlava forecourt.
      for (const type of ['lines', 'trailer'])
        if (items[type]) items[type] = items[type].filter(([x, z]) => x < -52 || x > -37 || z < -106 || z > -85)
      return items
    })
    .catch((e) => {
      console.warn('yards:', e.message)
      return {}
    }))
// stands, bicycles and benches join the lists of props.json before they are placed
export async function furnish(D, W) {
  const Y = await yards(),
    L = TSPOT.play
  if (L)
    for (const [x, z, r] of Y.kids || [])
      if (
        r > 5 &&
        !L.some((q) => hypot(q[0] - x, q[1] - z) < 24) &&
        !W.inside(x, z, W.ground(x, z) + 0.5) &&
        W.water(x, z) < W.ground(x, z)
      ) {
        const a = (x * 1.7 + z) % 6.28
        L.push([x, z, a])
        if (r > 13) L.push([x + cos(a) * 12, z - sin(a) * 12, a + 2.2])
      } // the playgrounds of the map that town.js does not have
  for (const k of ['rack', 'bike', 'bench', 'bin', 'scooter']) if (Y[k] && D[k]) D[k].push(...Y[k])
}
export async function yard(W, add, one, r0) {
  const Y = await yards(),
    m = await material(r0),
    S = {}
  for (const k in Y) {
    if (k === 'kids' || k === 'rack' || k === 'bike' || k === 'bench' || k === 'bin' || k === 'scooter') continue
    Y[k].forEach((v, i) => {
      if (k === 'rock' && (v[0] < -1796 || v[0] > 1924 || v[1] < -1572 || v[1] > 1380)) return
      /* the streets go on over the border */ const [n, o] = NAMES[k]?.(v, i) || [k, {}]
      if (!YARD[n]) return
      if (LOW && i % 2 && /^(pot|cab|rock|heat|grit)/.test(n)) return
      add(n, v[0], v[1], v[2], o)
      S[n] = 1
    })
    await pause()
  }
  for (const k in S) {
    const K = YARD[k],
      L = K.make().flat(),
      r = (g) => {
        g.computeBoundingSphere()
        return g.boundingSphere.radius
      },
      F = L.filter((g) => r(g) > 0.17),
      n = (l) => l.reduce((s, g) => s + g.attributes.position.count, 0),
      cut = n(L) > 900 && n(F) < n(L) * 0.75
    await one(k, [{ g: mergeGeometries(L), m }], { ...K, near: 26 }, cut ? [{ g: mergeGeometries(F), m }] : null)
  }
}
