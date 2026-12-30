// Shapes of things that only stand outside the centre: goals, floodlights, jetties, containers, boulders, fallen trunks... and faces of road signs.
// Plain shapes with a colour at every corner, in the same shader as the plain poles of props3d.js (no picture, nothing new for the graphics card).
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { QUAL } from '../quality.js'
import { rnd } from './trees.js'
const LOW = QUAL.low,
  { sin, cos, PI, min, max, abs, hypot } = Math
const col = (g, c, e = 0) => {
  g = g.index ? g.toNonIndexed() : g
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++)
    a.set(typeof c === 'function' ? c(g.attributes.position, g.attributes.normal, i) : c, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n).fill(e), 1))
  g.deleteAttribute('uv')
  return g
}
const box = (w, h, d, x, y, z, c, e) => col(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, e),
  cyl = (r0, r1, h, n, x, y, z, c, e) =>
    col(new THREE.CylinderGeometry(r1, r0, h, n, 1).translate(x, y + h / 2, z), c, e)
const rod = (a, b, r, c, n = 6, r2 = r) => {
  const A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    d = B.clone().sub(A),
    l = d.length()
  return col(
    new THREE.CylinderGeometry(r2, r, l, n, 1)
      .translate(0, l / 2, 0)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
      .translate(...a),
    c
  )
}
const plank = (a, b, w, h, c) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    l = hypot(dx, dy, dz)
  return col(
    new THREE.BoxGeometry(w, h, l)
      .applyMatrix4(
        new THREE.Matrix4().lookAt(new THREE.Vector3(...b), new THREE.Vector3(...a), new THREE.Vector3(0, 1, 0))
      )
      .translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
    c
  )
}
const WHITE = [0.8, 0.8, 0.79],
  STEEL = [0.42, 0.44, 0.45],
  ZINC = [0.5, 0.52, 0.53],
  DARK = [0.04, 0.043, 0.046],
  WOOD = [0.36, 0.25, 0.15],
  OLD = [0.3, 0.28, 0.25],
  RED = [0.52, 0.04, 0.03],
  BLUE = [0.03, 0.14, 0.45],
  YEL = [0.85, 0.5, 0.02],
  GREEN = [0.05, 0.2, 0.08],
  GLOW = [1, 0.9, 0.72],
  NET = [0.55, 0.56, 0.55]
const mesh2 = (w, h, s, x, y, z, a, c, tilt = 0) => {
  const o = []
  for (let u = -w / 2; u <= w / 2 + 1e-3; u += s) o.push(new THREE.BoxGeometry(0.012, h, 0.012).translate(u, 0, 0))
  for (let v = -h / 2; v <= h / 2 + 1e-3; v += s) o.push(new THREE.BoxGeometry(w, 0.012, 0.012).translate(0, v, 0))
  return o.map((g) => col(g.rotateX(tilt).rotateY(a).translate(x, y, z), c))
}
const goal = (w, h, d) => [
  cyl(0.06, 0.06, h, 8, -w / 2, 0, 0, WHITE),
  cyl(0.06, 0.06, h, 8, w / 2, 0, 0, WHITE),
  rod([-w / 2, h, 0], [w / 2, h, 0], 0.06, WHITE, 8),
  ...[-1, 1].flatMap((s) => [
    rod([(s * w) / 2, h, 0], [(s * w) / 2, h - 0.05, -d * 0.45], 0.025, STEEL),
    rod([(s * w) / 2, h - 0.05, -d * 0.45], [(s * w) / 2, 0.04, -d], 0.025, STEEL),
    rod([(s * w) / 2, 0.04, 0], [(s * w) / 2, 0.04, -d], 0.025, STEEL)
  ]),
  rod([-w / 2, 0.04, -d], [w / 2, 0.04, -d], 0.025, STEEL),
  ...mesh2(w, hypot(h, d * 0.55), 0.42, 0, h / 2, -d * 0.725, 0, NET, Math.atan2(d * 0.55, h)),
  ...[-1, 1].flatMap((s) => mesh2(d * 0.8, h * 0.8, 0.42, (s * w) / 2, h * 0.42, -d * 0.45, PI / 2, NET))
]
// ---- wood and stone
const n3 = (x, y, z, s) =>
  sin(x * 5.1 + s) * 0.35 + sin(y * 6.3 + s * 2.1 + z * 3) * 0.33 + sin(z * 7.7 + s * 1.3 + x * 4) * 0.32
export const boulder = (seed, moss) => {
  let g = new THREE.IcosahedronGeometry(0.5, LOW ? 3 : 6)
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  g = mergeVertices(g, 1e-4)
  const P = g.attributes.position
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i),
      l = 1 + 0.17 * n3(x * 0.8, y * 0.8, z * 0.8, seed) + 0.06 * n3(x * 2.7, y * 2.7, z * 2.7, seed + 4)
    /* a few flat faces, as split granite has */ for (let k = 0; k < 5; k++) {
      const a = rnd(seed, k) * 6.283,
        u = rnd(k, seed + 2) * 1.5 - 0.35,
        c = Math.sqrt(max(0, 1 - u * u)),
        d = x * 2 * cos(a) * c + y * 2 * u + z * 2 * sin(a) * c
      if (d * l > 0.8) l *= 0.8 / (d * l)
    }
    P.setXYZ(i, x * l * 1.2, y * l * 0.86 + 0.22, z * l)
  }
  g.computeVertexNormals()
  return [
    col(g, (p, n, i) => {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        q = 0.5 + 0.5 * n3(x * 3, y * 3, z * 3, seed + 9),
        m = min(1, max(0, (n.getY(i) - 0.35 + (q - 0.5) * 0.9) * 2.2)) * moss,
        k = 0.72 + 0.5 * q,
        d = min(1, 0.45 + y * 1.1)
      return [
        (0.215 * (1 - m) + 0.085 * m) * k * d,
        (0.205 * (1 - m) + 0.115 * m) * k * d,
        (0.195 * (1 - m) + 0.03 * m) * k * d
      ]
    })
  ]
}
const trunk = (pts, r0, r1, bark, seed, n = 9) => {
  const g = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))),
      14,
      1,
      n,
      false
    ),
    P = g.attributes.position,
    N = g.attributes.normal,
    m = n + 1
  for (let i = 0; i < P.count; i++) {
    const t = ((i / m) | 0) / 14,
      r = (r0 + (r1 - r0) * t) * (1 + 0.1 * sin(((i % m) / n) * 6.283 * 3 + t * 9 + seed))
    P.setXYZ(i, P.getX(i) + N.getX(i) * (r - 1), P.getY(i) + N.getY(i) * (r - 1), P.getZ(i) + N.getZ(i) * (r - 1))
  }
  return col(g, bark)
}
const bark = (a, b, moss, seed) => (p, n, i) => {
  const x = p.getX(i),
    y = p.getY(i),
    z = p.getZ(i),
    q = 0.5 + 0.5 * n3(x * 3.1, y * 9, z * 9, seed),
    m = min(1, max(0, (n.getY(i) - 0.25 + n3(x * 0.7, y, z, seed + 3) * 0.9) * 1.8)) * moss
  return [0, 1, 2].map((k) => (a[k] + (b[k] - a[k]) * q) * (1 - m) + [0.075, 0.11, 0.028][k] * m * (0.7 + 0.6 * q))
}
const cap = (x, y, z, r, a) => col(new THREE.CircleGeometry(r, 12).rotateY(a).translate(x, y, z), [0.34, 0.25, 0.15])
const SPR = [
    [0.075, 0.058, 0.045],
    [0.15, 0.125, 0.105]
  ],
  BIR = [
    [0.06, 0.055, 0.05],
    [0.52, 0.5, 0.46]
  ],
  GREYW = [
    [0.13, 0.12, 0.11],
    [0.26, 0.245, 0.225]
  ]
const stubs = (n, L, r, c, s) =>
  Array.from({ length: n }, (_, i) => {
    const x = -L / 2 + L * (0.35 + (0.6 * (i + 0.5)) / n),
      a = rnd(i, s) * 2.6 - 1.3,
      l = 0.25 + 0.55 * rnd(s, i)
    return rod([x, r, 0], [x + 0.2, r + cos(a) * l, sin(a) * l], 0.022, c, 5, 0.008)
  })
const log = (L, r, B, moss, s) => [
  trunk(
    [
      [-L / 2, r * 0.75, 0.05],
      [-L / 6, r * 0.7, -0.1],
      [L / 6, r * 0.72, 0.06],
      [L / 2, r * 0.45, -0.04]
    ],
    r,
    r * 0.5,
    bark(...B, moss, s),
    s
  ),
  cap(-L / 2, r * 0.75, 0.05, r * 0.98, -PI / 2),
  ...stubs(9, L, r * 0.7, B[0], s)
]
const plate = (r) => [
  col(new THREE.SphereGeometry(r, 12, 8).scale(0.22, 1, 1).translate(-0.05, r * 0.55, 0), (p, n, i) => {
    const q = 0.5 + 0.5 * n3(p.getX(i) * 4, p.getY(i) * 4, p.getZ(i) * 4, 3)
    return [0.075 + 0.05 * q, 0.056 + 0.04 * q, 0.04 + 0.03 * q]
  }),
  ...Array.from({ length: 13 }, (_, i) => {
    const a = i * 0.49 - 0.4,
      l = r * (1 + 0.35 * rnd(i, 7))
    return rod(
      [-0.05, r * 0.55, 0],
      [-0.25 + 0.3 * rnd(i, 3), r * 0.55 + sin(a) * l, cos(a) * l],
      0.045,
      [0.1, 0.075, 0.055],
      5,
      0.012
    )
  })
]
// ---- the kinds. far: gone at, sh: throws shadows also far away, r: what one bumps into [kind of solids.js, half width, half depth, radius, height, shift]
export const MODEL = {
  goal1: { far: 260, sh: 1, r: [0, 3.66, 0, 0.08, 2.5, -1.6], make: () => goal(7.32, 2.44, 2) },
  goal0: { far: 200, r: [0, 2.5, 0, 0.08, 2, -1.2], make: () => goal(5, 2, 1.4) },
  flood: {
    far: 700,
    sh: 1,
    r: [2, 0, 0, 0.2, 14, 0],
    make: () => [
      cyl(0.19, 0.09, 14, 8, 0, 0, 0, ZINC),
      box(2.4, 0.1, 0.1, 0, 14, 0.05, ZINC),
      ...[-0.85, 0, 0.85].flatMap((x) => [
        col(new THREE.BoxGeometry(0.6, 0.46, 0.18).rotateX(0.55).translate(x, 14.15, 0.18), DARK),
        col(new THREE.BoxGeometry(0.52, 0.38, 0.02).rotateX(0.55).translate(x, 14.1, 0.275), GLOW, 1.6)
      ])
    ]
  },
  playset: {
    far: 170,
    sh: 1,
    r: [2, 0, 0, 1.6, 3, 0],
    make: () => [
      ...[
        [-0.9, -0.9],
        [0.9, -0.9],
        [0.9, 0.9],
        [-0.9, 0.9]
      ].map(([x, z]) => box(0.12, 3.1, 0.12, x, 1.55, z, WOOD)),
      box(2, 0.08, 2, 0, 1.35, 0, WOOD),
      plank([-1.15, 2.95, 0], [0, 3.75, 0], 2.5, 0.06, RED),
      plank([1.15, 2.95, 0], [0, 3.75, 0], 2.5, 0.06, RED),
      plank([0, 1.4, 0.95], [0, 0.15, 3.6], 0.6, 0.05, YEL),
      plank([-0.3, 1.6, 0.95], [-0.3, 0.35, 3.6], 0.05, 0.3, YEL),
      plank([0.3, 1.6, 0.95], [0.3, 0.35, 3.6], 0.05, 0.3, YEL),
      ...[0, 1, 2, 3, 4].map((i) =>
        rod([-0.35, 0.25 + i * 0.28, -1.5 + i * 0.13], [0.35, 0.25 + i * 0.28, -1.5 + i * 0.13], 0.025, STEEL)
      ),
      plank([-0.38, 0, -1.62], [-0.38, 1.7, -0.95], 0.06, 0.06, WOOD),
      plank([0.38, 0, -1.62], [0.38, 1.7, -0.95], 0.06, 0.06, WOOD),
      box(0.05, 0.75, 1.8, -0.95, 1.8, 0, BLUE),
      box(0.05, 0.75, 1.8, 0.95, 1.8, 0, GREEN),
      rod([-0.9, 2.6, -0.2], [-4, 2.6, -0.2], 0.06, WOOD, 8),
      rod([-4, 2.6, -0.2], [-4, 0, 0.8], 0.05, WOOD),
      rod([-4, 2.6, -0.2], [-4, 0, -1.2], 0.05, WOOD),
      ...[-1.9, -3.1].flatMap((x) => [
        rod([x - 0.22, 2.6, -0.2], [x - 0.22, 0.5, -0.2], 0.01, STEEL, 4),
        rod([x + 0.22, 2.6, -0.2], [x + 0.22, 0.5, -0.2], 0.01, STEEL, 4),
        box(0.5, 0.04, 0.2, x, 0.48, -0.2, DARK)
      ])
    ]
  },
  hoop: {
    far: 170,
    r: [2, 0, 0, 0.12, 4, -0.6],
    make: () => [
      cyl(0.08, 0.08, 3.1, 8, 0, 0, -0.6, DARK),
      rod([0, 3.05, -0.6], [0, 3.3, 0], 0.05, DARK),
      box(1.8, 1.05, 0.04, 0, 3.45, 0.05, WHITE),
      box(0.6, 0.45, 0.05, 0, 3.28, 0.052, [0.6, 0.12, 0.05]),
      box(0.5, 0.36, 0.055, 0, 3.28, 0.053, WHITE),
      col(new THREE.TorusGeometry(0.23, 0.018, 5, 14).rotateX(PI / 2).translate(0, 3.05, 0.32), [0.7, 0.14, 0.02])
    ]
  },
  net0: {
    far: 150,
    r: [0, 4.75, 0, 0.05, 2.4, 0],
    make: () => [
      cyl(0.05, 0.05, 2.5, 8, -4.75, 0, 0, STEEL),
      cyl(0.05, 0.05, 2.5, 8, 4.75, 0, 0, STEEL),
      ...mesh2(9.5, 0.95, 0.24, 0, 1.92, 0, 0, NET),
      box(9.5, 0.07, 0.02, 0, 2.41, 0, WHITE)
    ]
  },
  net2: {
    far: 150,
    r: [0, 6.4, 0, 0.05, 1, 0],
    make: () => [
      cyl(0.05, 0.05, 1.08, 8, -6.4, 0, 0, GREEN),
      cyl(0.05, 0.05, 1.08, 8, 6.4, 0, 0, GREEN),
      ...mesh2(12.8, 0.85, 0.21, 0, 0.5, 0, 0, DARK),
      box(12.8, 0.08, 0.02, 0, 0.95, 0, WHITE)
    ]
  },
  container: {
    far: 420,
    sh: 1,
    r: [3, 1.2, 3.0, 0.02, 2.6, 0],
    make: () => [
      box(2.4, 2.45, 5.98, 0, 1.3, 0, [0.72, 0.72, 0.72]),
      ...[-1, 1].flatMap((s) => [
        ...Array.from({ length: 21 }, (_, i) =>
          box(0.05, 2.2, 0.13, s * 1.205, 1.3, -2.75 + i * 0.275, [0.86, 0.86, 0.86])
        ),
        box(0.12, 2.59, 0.12, s * 1.16, 1.295, 2.97, [0.6, 0.6, 0.6]),
        box(0.12, 2.59, 0.12, s * 1.16, 1.295, -2.97, [0.6, 0.6, 0.6]),
        box(0.1, 0.14, 6.06, s * 1.17, 0.07, 0, [0.6, 0.6, 0.6]),
        box(0.1, 0.1, 6.06, s * 1.17, 2.54, 0, [0.6, 0.6, 0.6])
      ]),
      ...[-0.8, -0.3, 0.3, 0.8].map((x) => rod([x, 0.2, 3.03], [x, 2.4, 3.03], 0.02, ZINC, 5))
    ]
  },
  trolleys: {
    far: 150,
    sh: 1,
    r: [3, 1.2, 2.1, 0.02, 2.2, 0],
    make: () => [
      ...[
        [-1.2, -2.1],
        [1.2, -2.1],
        [1.2, 2.1],
        [-1.2, 2.1]
      ].map(([x, z]) => box(0.07, 2.2, 0.07, x, 1.1, z, STEEL)),
      box(2.7, 0.06, 4.5, 0, 2.25, 0, [0.45, 0.5, 0.52]),
      box(0.03, 1, 4.1, -1.2, 1.2, 0, [0.5, 0.56, 0.58]),
      box(0.03, 1, 4.1, 1.2, 1.2, 0, [0.5, 0.56, 0.58]),
      ...[-0.55, 0.55].flatMap((x) =>
        Array.from({ length: LOW ? 4 : 9 }, (_, i) => [
          ...mesh2(0.5, 0.42, 0.14, x, 0.72, -1.7 + i * 0.36, 0, ZINC),
          box(0.04, 0.03, 0.42, x - 0.25, 0.92, -1.6 + i * 0.36, ZINC),
          box(0.04, 0.03, 0.42, x + 0.25, 0.92, -1.6 + i * 0.36, ZINC),
          rod([x - 0.26, 1.03, -1.95 + i * 0.36], [x + 0.26, 1.03, -1.95 + i * 0.36], 0.018, RED, 5),
          box(0.5, 0.03, 0.4, x, 0.28, -1.6 + i * 0.36, ZINC)
        ]).flat()
      )
    ]
  },
  mast: {
    far: 600,
    sh: 1,
    r: [3, 1.1, 0.2, 0.05, 8, 0],
    make: () => [
      box(0.22, 7.6, 0.22, -0.95, 3.8, 0, STEEL),
      box(0.22, 7.6, 0.22, 0.95, 3.8, 0, STEEL),
      box(2.3, 1.7, 0.4, 0, 7.0, 0, [0.1, 0.22, 0.5], 0.1),
      box(1.7, 0.5, 0.43, 0, 7.1, 0, WHITE, 0.5),
      ...[0, 1, 2, 3].flatMap((i) => [
        box(2.1, 0.62, 0.34, 0, 5.6 - i * 0.68, 0, [0.08, 0.085, 0.09]),
        box(0.9, 0.34, 0.37, 0.45, 5.6 - i * 0.68, 0, [0.75, 0.75, 0.7], 0.7),
        box(0.6, 0.2, 0.37, -0.6, 5.6 - i * 0.68, 0, i % 2 ? GREEN : YEL, 0.3)
      ])
    ]
  },
  deck: {
    far: 420,
    sh: 1,
    make: () => [
      box(1, 0.05, 1, 0, 0.62, 0, [0.2, 0.185, 0.165]),
      box(1.0, 0.14, 0.03, 0, 0.53, 0.485, [0.13, 0.11, 0.09]),
      box(1.0, 0.14, 0.03, 0, 0.53, -0.485, [0.13, 0.11, 0.09]),
      ...[-0.42, 0.42].flatMap((x) =>
        [-0.4, 0.4].map((z) => cyl(0.045, 0.045, 2.75, 7, x, -2.2, z, [0.1, 0.085, 0.07]))
      ),
      ...(LOW ? [] : Array.from({ length: 7 }, (_, i) => box(1.001, 0.004, 0.012, 0, 0.648, -0.43 + i * 0.143, DARK)))
    ]
  },
  board: {
    far: 260,
    make: () => [
      box(2, 1.1, 0.06, 0, 0.55, 0, [0.74, 0.75, 0.75]),
      box(2, 0.2, 0.07, 0, 0.12, 0, YEL),
      box(2.02, 0.05, 0.09, 0, 1.12, 0, [0.1, 0.2, 0.5]),
      box(0.06, 1.05, 0.1, -0.97, 0.5, -0.08, STEEL)
    ]
  },
  pole: {
    far: 420,
    sh: 1,
    r: [2, 0, 0, 0.14, 9, 0],
    make: () => [
      cyl(0.14, 0.1, 9.6, 8, 0, -0.4, 0, [0.21, 0.175, 0.13]),
      box(1.7, 0.11, 0.09, 0, 8.75, 0, [0.21, 0.18, 0.14]),
      ...[-0.75, 0, 0.75].map((x) => cyl(0.045, 0.03, 0.16, 6, x, x ? 8.8 : 9.15, 0, [0.22, 0.1, 0.06]))
    ]
  },
  // the usual mast of a 110 kV line in Finland: two legs, a beam across the line, three wires in one height, stays to the ground. +Z runs along the line
  pylon: {
    far: 1100,
    sh: 1,
    r: [3, 2.7, 0.2, 0.1, 18, 0],
    make: () => [
      ...[-1, 1].flatMap((s) => [
        rod([s * 2.7, -0.3, 0], [s * 2.1, 18, 0], 0.17, ZINC, 6, 0.13),
        rod([s * 2.2, 16.2, 0], [s * 5.5, 0, 7.5], 0.014, STEEL, 3),
        rod([s * 2.2, 16.2, 0], [s * 5.5, 0, -7.5], 0.014, STEEL, 3),
        rod([s * 2.1, 18, 0], [s * 2.1, 19.4, 0], 0.05, ZINC, 4),
        rod([s * 2.15, 14.6, 0], [s * 4.6, 16.9, 0], 0.045, ZINC, 4)
      ]),
      box(10.4, 0.1, 0.1, 0, 17.35, 0.12, ZINC),
      box(10.4, 0.1, 0.1, 0, 17.35, -0.12, ZINC),
      box(10.4, 0.1, 0.1, 0, 16.75, 0, ZINC),
      ...Array.from({ length: 13 }, (_, i) =>
        rod([-5.2 + i * 0.8, i % 2 ? 16.75 : 17.35, 0], [-4.4 + i * 0.8, i % 2 ? 17.35 : 16.75, 0], 0.03, ZINC, 3)
      ),
      ...[-4.2, 0, 4.2].flatMap((x) => [
        cyl(0.09, 0.09, 1.25, 6, x, 15.45, 0, [0.16, 0.085, 0.055]),
        cyl(0.02, 0.02, 0.3, 4, x, 15.2, 0, STEEL)
      ])
    ]
  },
  tower: {
    far: 1100,
    sh: 1,
    r: [3, 1.6, 1.6, 0.1, 30, 0],
    make: () => {
      const o = [],
        w = (y) => (y < 20 ? 2.1 - y * 0.075 : 0.6 - (y - 20) * 0.035),
        c = ZINC
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ]) {
        o.push(
          rod([a * w(0), -0.3, b * w(0)], [a * w(20), 20, b * w(20)], 0.09, c, 4),
          rod([a * w(20), 20, b * w(20)], [a * 0.12, 31, b * 0.12], 0.07, c, 4)
        )
      }
      for (let y = 0; y < 30; y += y < 20 ? 4 : 2) {
        const y1 = y + (y < 20 ? 4 : 2),
          p = w(y),
          q = w(y1)
        for (const [k, s] of [
          [0, -1],
          [0, 1],
          [2, -1],
          [2, 1]
        ]) {
          const f = (u, v) => (k ? [s * v, 0, u * v] : [u * v, 0, s * v]),
            A = f(-1, p),
            B = f(1, q),
            C = f(1, p),
            D = f(-1, q)
          o.push(
            rod([A[0], y, A[2]], [B[0], y1, B[2]], 0.035, c, 3),
            rod([C[0], y, C[2]], [D[0], y1, D[2]], 0.035, c, 3)
          )
        }
      }
      for (const [y, l] of [
        [21, 5.2],
        [25, 6.6],
        [29, 4.2]
      ])
        for (const s of [-1, 1])
          o.push(
            rod([0, y, 0], [s * l, y + 0.3, 0], 0.09, c, 4),
            rod([0, y + 1.3, 0], [s * l, y + 0.3, 0], 0.05, c, 4),
            rod([s * l, y + 0.3, 0], [s * l, y - 1.5, 0], 0.07, [0.16, 0.08, 0.05], 5)
          )
      return o
    }
  },
  rock1: { far: 200, sh: 1, n: 1, make: () => boulder(1.7, 1) },
  rock2: { far: 200, sh: 1, n: 1, make: () => boulder(5.3, 0.75) },
  rock3: { far: 200, sh: 1, n: 1, make: () => boulder(9.1, 0.35) },
  log1: { far: 110, make: () => log(7.5, 0.17, SPR, 1, 2) },
  log2: { far: 110, make: () => log(5.2, 0.13, BIR, 0.8, 5) },
  log3: {
    far: 110,
    make: () => [...log(9.5, 0.19, GREYW, 0.35, 8), ...plate(0.95).map((g) => g.translate(-4.75, 0, 0))]
  },
  stump: {
    far: 90,
    make: () => [
      col(new THREE.CylinderGeometry(0.19, 0.29, 0.42, 11, 3).translate(0, 0.17, 0), bark(...SPR, 0.9, 4)),
      col(new THREE.CircleGeometry(0.185, 11).rotateX(-PI / 2).translate(0, 0.383, 0), [0.24, 0.19, 0.125]),
      ...[0, 1, 2, 3, 4].map((i) =>
        rod(
          [cos(i * 1.3) * 0.15, 0.16, sin(i * 1.3) * 0.15],
          [cos(i * 1.3) * 0.55, -0.05, sin(i * 1.3) * 0.55],
          0.09,
          SPR[0],
          5,
          0.03
        )
      )
    ]
  },
  snag: {
    far: 200,
    sh: 1,
    r: [2, 0, 0, 0.13, 6, 0],
    make: () => [
      trunk(
        [
          [0, -0.3, 0],
          [0.05, 2, 0.04],
          [-0.04, 4.2, 0.02],
          [0.1, 6.4, -0.06]
        ],
        0.15,
        0.07,
        bark(...GREYW, 0, 6),
        6,
        8
      ),
      ...Array.from({ length: 13 }, (_, i) => {
        const a = i * 2.4,
          y = 1.6 + i * 0.34,
          l = 0.3 + 0.8 * rnd(i, 4)
        return rod([0, y, 0], [cos(a) * l, y - 0.12 * l, sin(a) * l], 0.022, GREYW[0], 4, 0.007)
      })
    ]
  }
}
export const shape = (k) => {
  const g = mergeGeometries(MODEL[k].make())
  g.name = k
  return g
}
// ---- faces of signs: one picture of 4 x 3 fields
export const FACES = ['C32_50', 'C32_60', 'C32_70', 'C32_80', 'C32_100', 'C32_120', 'C32_20', 'E22', 'E23']
const at = (i) => [i % 4, (i / 4) | 0]
export function faces(names = FACES) {
  const c = document.createElement('canvas'),
    n = 256
  c.width = n * 4
  c.height = n * 3
  const g = c.getContext('2d')
  g.fillStyle = '#8b8e90'
  g.fillRect(0, 0, c.width, c.height)
  names.forEach((k, i) => {
    const [a, b] = at(i)
    g.save()
    g.translate(a * n, b * n)
    g.beginPath()
    g.rect(0, 0, n, n)
    g.clip()
    if (k.startsWith('C32_')) {
      g.fillStyle = '#c8202c'
      g.fillRect(0, 0, n, n)
      g.fillStyle = '#f6c21c'
      g.beginPath()
      g.arc(128, 128, 99, 0, 7)
      g.fill()
      g.strokeStyle = '#f6c21c'
      g.lineWidth = 4
      g.beginPath()
      g.arc(128, 128, 125, 0, 7)
      g.stroke()
      const t = k.slice(4)
      g.fillStyle = '#101010'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = `bold ${t.length > 2 ? 104 : 128}px "Helvetica Neue",Arial,sans-serif`
      g.fillText(t, 128, 136, 168)
    } else {
      g.scale(1, 1)
      g.fillStyle = '#f3f4f2'
      g.fillRect(0, 0, n, n)
      g.strokeStyle = '#101010'
      g.lineWidth = 5
      g.strokeRect(5, 9, n - 10, n - 18)
      g.fillStyle = '#101010'
      const H = [
        [18, 60],
        [34, 96],
        [58, 74],
        [74, 120],
        [96, 88],
        [112, 168],
        [120, 200],
        [128, 168],
        [140, 104],
        [160, 132],
        [178, 84],
        [196, 110],
        [214, 70],
        [238, 58]
      ]
      g.beginPath()
      g.moveTo(16, 214)
      H.forEach(([x, h], q) => {
        const x1 = H[q + 1]?.[0] ?? 242
        g.lineTo(x, 214 - h * 0.86)
        g.lineTo(x1, 214 - h * 0.86)
      })
      g.lineTo(242, 214)
      g.fill()
      if (k === 'E23') {
        g.strokeStyle = '#c8202c'
        g.lineWidth = 24
        g.beginPath()
        g.moveTo(8, 244)
        g.lineTo(248, 12)
        g.stroke()
      }
    }
    g.restore()
  })
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.flipY = false
  t.anisotropy = 4
  return t
}
// the round face of an existing sign with the picture of field i; a wide board for the town signs
export function faceOf(g0, i, wide) {
  const [a, b] = at(i),
    g = wide ? new THREE.PlaneGeometry(1.2, 0.42).translate(0, 0, 0.055) : g0.clone(),
    P = g.attributes.position,
    u = new Float32Array(P.count * 2)
  let x0 = 1e9,
    x1 = -1e9,
    y0 = 1e9,
    y1 = -1e9
  for (let k = 0; k < P.count; k++) {
    x0 = min(x0, P.getX(k))
    x1 = max(x1, P.getX(k))
    y0 = min(y0, P.getY(k))
    y1 = max(y1, P.getY(k))
  }
  for (let k = 0; k < P.count; k++) {
    u[k * 2] = (a + 0.004 + (0.992 * (P.getX(k) - x0)) / (x1 - x0)) / 4
    u[k * 2 + 1] = (b + 0.004 + (0.992 * (y1 - P.getY(k))) / (y1 - y0)) / 3
  }
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2))
  return g
}
