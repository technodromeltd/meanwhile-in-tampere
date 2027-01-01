import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ball, MAKE, part } from './props.js'
import { MOST, THINGS } from './cargo.js'

// How the loose things of the bus look: cakes, plates, eggs, shards, splats on floor and glass, broken windows. Each kind is one
// instanced mesh in the axes of the bus, and a twin of it with the same places hangs in the mirror (mirror.js).
const TAU = Math.PI * 2,
  round = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i)),
  turn = (pts, n = 20) =>
    new LatheGeometry(
      pts.map(([x, y]) => new Vector2(x, y)),
      n
    )
function tier(r, h, band) {
  return [
    part(new CylinderGeometry(r, r * 1.01, h, 30), 0xfff6e8, { y: h / 2 }),
    part(new TorusGeometry(r * 1.0, 0.009, 6, 30), 0xffffff, { y: 0.012, rx: Math.PI / 2 }),
    part(new CylinderGeometry(r * 1.012, r * 1.012, 0.014, 30), band, { y: h * 0.42 }),
    ...round(Math.round(r * 90), (a) =>
      part(ball(0.0135, 1), 0xffffff, { x: Math.cos(a) * r * 0.9, y: h + 0.004, z: Math.sin(a) * r * 0.9 })
    ),
    ...round(Math.round(r * 46), (a) =>
      part(ball(0.011, 1).scale(1, 0.7, 1), 0xe48aa0, {
        x: Math.cos(a) * r * 1.02,
        y: h * 0.72,
        z: Math.sin(a) * r * 1.02
      })
    )
  ]
}
const couple = () => [
  part(new CylinderGeometry(0.03, 0.034, 0.008, 14), 0xffffff, { y: 0.004 }),
  part(new CylinderGeometry(0.008, 0.011, 0.045, 8), 0x1c1e24, { x: -0.012, y: 0.03 }),
  part(ball(0.0095, 1), 0xe6b894, { x: -0.012, y: 0.061 }),
  part(ball(0.0098, 1).scale(1, 0.6, 1), 0x3a2618, { x: -0.012, y: 0.067 }),
  part(new ConeGeometry(0.02, 0.046, 12), 0xffffff, { x: 0.013, y: 0.031 }),
  part(ball(0.0095, 1), 0xe6b894, { x: 0.013, y: 0.061 }),
  part(ball(0.0102, 1).scale(1, 0.7, 1), 0xd9b45a, { x: 0.013, y: 0.067 })
]
const plate = (y = 0) => [
  part(
    turn(
      [
        [0.001, 0.006],
        [0.055, 0.006],
        [0.1, 0.02],
        [0.104, 0.023],
        [0.1, 0.017],
        [0.05, 0],
        [0.001, 0]
      ],
      24
    ),
    0xf3f2ec,
    { y }
  ),
  part(new TorusGeometry(0.098, 0.0024, 4, 24), 0x2f5fa8, { y: y + 0.0195, rx: Math.PI / 2 })
]
const teapot = (y = 0) => [
  part(ball(0.058, 2).scale(1, 0.95, 1), 0xf3f2ec, { y: y + 0.056 }),
  part(new TorusGeometry(0.052, 0.003, 4, 22), 0x2f5fa8, { y: y + 0.07, rx: Math.PI / 2 }),
  part(new CylinderGeometry(0.006, 0.013, 0.07, 8), 0xf3f2ec, { x: 0.073, y: y + 0.073, rz: -0.75 }),
  part(new TorusGeometry(0.027, 0.0055, 6, 14, Math.PI * 1.2), 0xf3f2ec, { x: -0.06, y: y + 0.06, rz: Math.PI * 0.42 }),
  part(ball(0.011, 1), 0x2f5fa8, { y: y + 0.118 })
]
const egg = (x = 0, y = 0, z = 0, c = 0xefe0c8) => part(ball(0.0215, 2).scale(1, 1.25, 1), c, { x, y, z })
const tray = (h) => [
  part(new BoxGeometry(0.3, h, 0.3), 0x8d8b82, { y: h / 2 }),
  ...Array.from({ length: 36 }, (_, i) =>
    part(new ConeGeometry(0.018, 0.022, 5), 0x9c9a90, {
      x: ((i % 6) - 2.5) * 0.052,
      y: h,
      z: (Math.floor(i / 6) - 2.5) * 0.052
    })
  )
]
const pot = () => [
  part(
    turn(
      [
        [0.001, 0.002],
        [0.148, 0.002],
        [0.152, 0.01],
        [0.152, 0.2],
        [0.156, 0.204],
        [0.147, 0.204],
        [0.147, 0.17],
        [0.001, 0.17]
      ],
      28
    ),
    0xb5382e
  ),
  part(new CylinderGeometry(0.146, 0.146, 0.004, 24), 0x8f9640, { y: 0.172 }),
  ...[-1, 1].map((s) =>
    part(new TorusGeometry(0.032, 0.008, 6, 12), 0x1c1c1e, { x: s * 0.172, y: 0.165, rx: Math.PI / 2 })
  )
]
const lid = (y = 0) => [
  part(
    turn(
      [
        [0.001, 0.034],
        [0.09, 0.026],
        [0.155, 0.006],
        [0.157, 0],
        [0.15, 0],
        [0.001, 0.026]
      ],
      28
    ),
    0xb5382e,
    { y }
  ),
  part(ball(0.018, 1), 0x1c1c1e, { y: y + 0.046 })
]
const jar = (x = 0, y = 0, z = 0) => [
  part(new CylinderGeometry(0.031, 0.031, 0.07, 14), 0x7d1020, { x, y: y + 0.035, z }),
  part(new CylinderGeometry(0.0325, 0.0325, 0.014, 14), 0xe9e4d4, { x, y: y + 0.076, z }),
  part(new CylinderGeometry(0.0316, 0.0316, 0.03, 14), 0xf3ead2, { x, y: y + 0.033, z })
]
const mustis = (x = 0, y = 0.019, z = 0) =>
  part(new CapsuleGeometry(0.019, 0.082, 4, 10), 0x1d1311, { rz: Math.PI / 2, x, y, z })
const carton = (h) => [
  part(new BoxGeometry(0.3, 0.006, 0.2), 0xc59a62, { y: 0.003 }),
  ...[-1, 1].flatMap((s) => [
    part(new BoxGeometry(0.3, h, 0.005), 0xc59a62, { y: h / 2, z: s * 0.1 }),
    part(new BoxGeometry(0.005, h, 0.2), 0xb98d55, { y: h / 2, x: s * 0.15 })
  ])
]
const gnome = () => [
  part(new CylinderGeometry(0.1, 0.115, 0.03, 18), 0x5f8a3a, { y: 0.015 }),
  ...[-1, 1].map((s) => part(ball(0.042, 1).scale(1, 0.7, 1.5), 0x2c2018, { x: s * 0.04, y: 0.05, z: 0.03 })),
  part(ball(0.1, 2).scale(1, 1.15, 0.95), 0x2f5fa8, { y: 0.17 }),
  part(new TorusGeometry(0.094, 0.011, 6, 20), 0x1f1a14, { y: 0.15, rx: Math.PI / 2 }),
  part(new BoxGeometry(0.034, 0.028, 0.012), 0xe2b93b, { y: 0.15, z: 0.098 }),
  ...[-1, 1].flatMap((s) => [
    part(new CapsuleGeometry(0.026, 0.09, 4, 8), 0x2f5fa8, { x: s * 0.1, y: 0.19, z: 0.02, rz: s * 0.35, rx: -0.3 }),
    part(ball(0.025, 1), 0xe6b18c, { x: s * 0.108, y: 0.125, z: 0.055 })
  ]),
  part(ball(0.072, 2), 0xe9b48f, { y: 0.325 }),
  part(ball(0.017, 1), 0xd98f72, { y: 0.325, z: 0.074 }),
  part(ball(0.075, 2).scale(0.95, 1.1, 0.6), 0xf4f2ec, { y: 0.272, z: 0.036 }),
  ...[-1, 1].flatMap((s) => [
    part(ball(0.0085, 1), 0x15161a, { x: s * 0.026, y: 0.345, z: 0.066 }),
    part(ball(0.019, 1).scale(1.3, 0.5, 0.6), 0xf4f2ec, { x: s * 0.022, y: 0.311, z: 0.07, rz: -s * 0.25 })
  ]),
  part(new ConeGeometry(0.08, 0.2, 18), 0xc8262c, { y: 0.46 }),
  part(new TorusGeometry(0.073, 0.013, 6, 20), 0xa81e24, { y: 0.368, rx: Math.PI / 2 })
]
const fishy = () => [
  part(ball(0.021, 2).scale(1.5, 0.95, 0.62), 0xf07a1a, { y: 0.02 }),
  part(new ConeGeometry(0.019, 0.032, 4), 0xf59a3a, { x: -0.042, y: 0.02, rz: -Math.PI / 2 }),
  part(new ConeGeometry(0.009, 0.02, 4), 0xf59a3a, { y: 0.044 }),
  ...[-1, 1].map((s) => part(ball(0.0042, 1), 0x0e0e10, { x: 0.019, y: 0.025, z: s * 0.0115 }))
]
const bowl = () => [
  part(
    turn(
      [
        [0.001, 0.004],
        [0.07, 0.004],
        [0.125, 0.06],
        [0.13, 0.11],
        [0.1, 0.17],
        [0.001, 0.172]
      ],
      26
    ),
    0x7fb4c4
  ),
  part(
    turn(
      [
        [0.1, 0.17],
        [0.094, 0.2],
        [0.103, 0.207],
        [0.109, 0.2],
        [0.101, 0.17]
      ],
      26
    ),
    0xe6f2f4
  ),
  ...round(9, (a, i) =>
    part(ball(0.012, 0), [0xd8c9a0, 0xc06a4a, 0x7c8f9c][i % 3], {
      x: Math.cos(a) * 0.05,
      y: 0.012,
      z: Math.sin(a) * 0.05
    })
  ),
  ...fishy().map((g) => g.translate(0.02, 0.19, 0))
]
const bread = () => {
  const l = [part(new CapsuleGeometry(0.036, 0.25, 5, 10), 0xc07f38, { rz: Math.PI / 2, y: 0.034 })]
  for (let i = -2; i < 3; i++)
    l.push(part(new BoxGeometry(0.008, 0.006, 0.05), 0xf0d19a, { x: i * 0.05, y: 0.069, ry: 0.5 }))
  return l
}
const milk = () => [
  part(new BoxGeometry(0.07, 0.17, 0.07), 0xf6f7f9, { y: 0.085 }),
  part(new BoxGeometry(0.0715, 0.07, 0.0715), 0x2a78c4, { y: 0.055 }),
  part(new CylinderGeometry(0.001, 0.05, 0.035, 4, 1), 0xf6f7f9, { y: 0.187, ry: Math.PI / 4 }),
  part(new BoxGeometry(0.07, 0.018, 0.006), 0xe8eaee, { y: 0.205 })
]
const sack = (h) => [
  part(new CylinderGeometry(0.15, 0.12, h, 4, 1, true).scale(1, 1, 0.75), 0xf2c230, { y: h / 2, ry: Math.PI / 4 }),
  part(new BoxGeometry(0.17, 0.004, 0.13), 0xd9a91f, { y: 0.004 })
]
const orange = (x = 0, y = 0, z = 0) => part(ball(0.037, 2), 0xf08a1e, { x, y, z })
const SHAPES = {
  wedding: () => [
    part(new CylinderGeometry(0.2, 0.2, 0.006, 30), 0xd9dbe0, { y: 0.001 }),
    ...tier(0.175, 0.108, 0xe48aa0),
    ...tier(0.13, 0.1, 0xe48aa0).map((g) => g.translate(0, 0.108, 0)),
    ...tier(0.085, 0.088, 0xe48aa0).map((g) => g.translate(0, 0.208, 0)),
    ...couple().map((g) => g.scale(1.25, 1.25, 1.25).translate(0, 0.298, 0))
  ],
  tier1: () => tier(0.175, 0.105, 0xe48aa0),
  tier2: () => tier(0.13, 0.098, 0xe48aa0),
  tier3: () => tier(0.085, 0.086, 0xe48aa0),
  couple: () => couple().map((g) => g.scale(1.25, 1.25, 1.25)),
  cake: MAKE.cake,
  eggs: () => [
    ...tray(0.045),
    ...Array.from({ length: 20 }, (_, i) =>
      egg(((i % 5) - 2) * 0.055, 0.062, (Math.floor(i / 5) - 1.5) * 0.06, i % 3 ? 0xefe0c8 : 0xd9a878)
    )
  ],
  tray: () => tray(0.03),
  egg: () => [egg()],
  china: () => [...Array.from({ length: 9 }, (_, i) => plate(i * 0.0262)).flat(), ...teapot(0.245)],
  plate: () => plate(),
  teapot: () => teapot(),
  fish: bowl,
  reijo: fishy,
  soup: () => [...pot(), ...lid(0.204)],
  pot,
  lid: () => lid(),
  sausage: () => [
    ...carton(0.075),
    ...Array.from({ length: 8 }, (_, i) =>
      mustis(-0.06 + (i % 2) * 0.02, 0.03 + (i >> 2) * 0.036, (i % 4) * 0.045 - 0.07)
    ),
    ...jar(0.095, 0.01, 0.02)
  ],
  carton: () => carton(0.05),
  jar: () => jar(),
  mustis: () => [mustis()],
  gnome,
  balloon: () => [
    part(ball(0.13, 3).scale(0.94, 1.12, 0.94), 0xffffff),
    part(new ConeGeometry(0.012, 0.02, 8), 0xffffff, { y: -0.15 }),
    part(new CylinderGeometry(0.0016, 0.0016, 0.55, 3), 0xd8d8d8, { y: -0.43 })
  ],
  bag: () => [
    ...sack(0.27),
    orange(0.04, 0.275, 0.03),
    orange(-0.035, 0.28, -0.03),
    orange(0.045, 0.27, -0.045),
    ...bread().map((g) => g.rotateZ(1.25).translate(-0.05, 0.24, 0.02)),
    ...milk().map((g) => g.translate(-0.02, 0.12, 0.05))
  ],
  sack: () => sack(0.07),
  milk,
  bread,
  orange: () => [orange()],
  drop: () => [part(ball(0.013, 1), 0xffffff)],
  crumb: () => [
    part(new IcosahedronGeometry(0.024, 1).scale(1.1, 0.75, 0.95), 0xe3b876),
    part(new IcosahedronGeometry(0.021, 1).scale(1.15, 0.5, 0.95), 0xfff3e0, { y: 0.011 })
  ],
  berry: () => [part(ball(0.013, 1).scale(1, 1.2, 1), 0xd31f2c)],
  shell: () => [part(new SphereGeometry(0.017, 7, 4, 0, 4.2, 0, 1.3), 0xefe0c8, { y: -0.008 })],
  shard: () => [
    part(new CylinderGeometry(0.028, 0.032, 0.006, 3), 0xf3f2ec),
    part(new CylinderGeometry(0.029, 0.029, 0.002, 3), 0x2f5fa8, { y: 0.003 })
  ],
  brick: () => [part(new IcosahedronGeometry(0.034, 0).scale(1, 0.6, 0.8), 0xc8262c)],
  grain: () => [part(new IcosahedronGeometry(0.009, 0).scale(1, 0.7, 0.9), 0xcfe6e6)]
}
// a splat: a thick drop that has run out in all directions, +z is away from the wall. Its outline is that of a few drops that
// ran together, so it is round everywhere, as cream is
function splat(seed) {
  let s = seed * 7919
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    N = 44,
    blobs = [[0, 0, 0.56]]
  for (let i = 0; i < 9; i++) {
    const a = ((i + rnd() * 0.8) / 9) * TAU,
      d = 0.42 + rnd() * 0.36
    blobs.push([Math.cos(a) * d, Math.sin(a) * d, 0.13 + rnd() * 0.13])
  }
  let R = Array.from({ length: N }, (_, i) => {
    const x = Math.cos((i / N) * TAU),
      y = Math.sin((i / N) * TAU)
    let r = 0
    for (const [bx, by, br] of blobs) {
      const along = bx * x + by * y,
        off = br * br - (bx * bx + by * by - along * along)
      if (off > 0) r = Math.max(r, along + Math.sqrt(off))
    }
    return r
  })
  for (let k = 0; k < 2; k++) R = R.map((r, i) => (R[(i + N - 1) % N] + 2 * r + R[(i + 1) % N]) / 4)
  const rings = [
      [0, 0.15],
      [0.34, 0.16],
      [0.62, 0.13],
      [0.83, 0.095],
      [0.95, 0.055],
      [1, 0]
    ],
    p = [0, 0, rings[0][1]],
    idx = []
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU,
        k = rings[j][0] * R[i],
        x = Math.cos(a) * k,
        y = Math.sin(a) * k
      // heaps and hollows
      p.push(x, y, rings[j][1] * (1 + 0.2 * Math.sin(x * 9 + seed * 2) * Math.cos(y * 8 + seed)))
    }
  for (let i = 0; i < N; i++) {
    const n = (i + 1) % N
    idx.push(0, 1 + i, 1 + n)
    for (let j = 1; j < rings.length - 1; j++) {
      const a = 1 + (j - 1) * N + i,
        b = 1 + (j - 1) * N + n,
        c = a + N,
        d = b + N
      idx.push(a, c, b, b, c, d)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // drops that flew further
  const parts = [g.toNonIndexed()]
  for (let i = 0; i < 5; i++) {
    const a = rnd() * TAU,
      r = 0.92 + rnd() * 0.4,
      k = 0.035 + rnd() * 0.06
    parts.push(
      new IcosahedronGeometry(k, 1)
        .scale(1.35, 1, 0.55)
        .rotateZ(a)
        .translate(Math.cos(a) * r, Math.sin(a) * r, 0)
        .deleteAttribute('uv')
    )
  }
  return mergeGeometries(parts)
}
// glass that is cracked (0), or gone but for its edge (1); 2: the same hole from the street, where it is dark inside
function pane(kind, seed = 1) {
  const c = document.createElement('canvas'),
    w = (c.width = 512),
    h = (c.height = 384),
    g = c.getContext('2d')
  let s = seed * 104729
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  if (!kind) {
    const X = w * (0.35 + rnd() * 0.3),
      Y = h * (0.35 + rnd() * 0.3),
      rays = Array.from({ length: 17 }, (_, i) => ((i + rnd() * 0.7) / 17) * TAU),
      at = (a, r) => [X + Math.cos(a) * r, Y + Math.sin(a) * r]
    g.lineCap = 'round'
    for (const a of rays) {
      g.strokeStyle = `rgba(240,250,250,${0.55 + rnd() * 0.4})`
      g.lineWidth = 1 + rnd() * 1.8
      g.beginPath()
      g.moveTo(X, Y)
      const long = 120 + rnd() * 330
      for (let r = 20; r < long; r += 26) g.lineTo(...at(a + (rnd() - 0.5) * 0.09, r))
      g.stroke()
    }
    for (let r = 14; r < 210; r *= 1.45)
      rays.forEach((a, i) => {
        if (rnd() < 0.24) return
        g.strokeStyle = `rgba(240,250,250,${0.6 - r / 600})`
        g.lineWidth = 1.2
        g.beginPath()
        g.moveTo(...at(a, r * (0.9 + rnd() * 0.2)))
        g.lineTo(...at(rays[(i + 1) % rays.length], r * (0.9 + rnd() * 0.2)))
        g.stroke()
      })
    const f = g.createRadialGradient(X, Y, 0, X, Y, 46)
    f.addColorStop(0, 'rgba(250,255,255,.85)')
    f.addColorStop(1, 'rgba(250,255,255,0)')
    g.fillStyle = f
    g.fillRect(0, 0, w, h)
  } else {
    // teeth of glass all along the frame
    const pts = [],
      edge = (n, f) => {
        for (let i = 0; i < n; i++)
          pts.push(f((i + rnd() * 0.6) / n, i % 2 ? 10 + rnd() * 16 : 24 + rnd() * rnd() * 92))
      }
    edge(15, (t, d) => [t * w, d])
    edge(11, (t, d) => [w - d, t * h])
    edge(15, (t, d) => [w - t * w, h - d])
    edge(11, (t, d) => [d, h - t * h])
    if (kind === 2) {
      g.fillStyle = 'rgb(13,15,17)'
      g.fillRect(0, 0, w, h)
    }
    g.beginPath()
    g.rect(0, 0, w, h)
    pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p))
    g.closePath()
    g.fillStyle = kind === 2 ? 'rgba(120,145,150,.95)' : 'rgba(205,232,232,.4)'
    g.fill('evenodd')
    g.strokeStyle = 'rgba(245,255,255,.95)'
    g.lineWidth = 2
    g.beginPath()
    pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p))
    g.closePath()
    g.stroke()
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

const M = new Matrix4(),
  T = new Matrix4(),
  q = new Quaternion(),
  p = new Vector3(),
  one = new Vector3(1, 1, 1),
  X = new Vector3(),
  Y = new Vector3(),
  Z = new Vector3(),
  col = new Color(),
  SPLATS = 150
export class Stuff {
  constructor(scene) {
    this.room = new Group()
    this.room.matrixAutoUpdate = false
    this.room.visible = false
    scene.add(this.room)
    this.twin = new Group()
    this.mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: 2 })
    this.flat = new MeshBasicMaterial({ vertexColors: true, side: 2 })
    this.goo = new MeshStandardMaterial({ roughness: 0.46, side: 2 })
    this.gooFlat = new MeshBasicMaterial({ side: 2 })
    this.kinds = new Map()
    this.splats = []
    this.panes = new Map()
    this.next = 0
  }
  /** every shape is made once, while the screen is dark */
  prepare(kinds) {
    for (const k of kinds) this.pool(k)
    for (let i = 0; i < 4; i++) this.pool('splat' + i)
    this.warm = 5
  }
  pool(kind) {
    let o = this.kinds.get(kind)
    if (o) return o
    const wet = kind.startsWith('splat'),
      n = wet ? SPLATS : MOST[kind] || (THINGS[kind]?.into || kind === 'wedding' ? 2 : 12),
      geo = wet ? splat(+kind.slice(5) + 1) : mergeGeometries(SHAPES[kind]())
    const zoom = THINGS[kind]?.zoom
    if (zoom) geo.scale(zoom, zoom, zoom)
    const a = new InstancedMesh(geo, wet ? this.goo : this.mat, n),
      b = new InstancedMesh(geo, wet ? this.gooFlat : this.flat, n)
    if (wet || kind === 'balloon' || kind === 'drop')
      a.instanceColor = new InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3)
    b.instanceMatrix = a.instanceMatrix
    b.instanceColor = a.instanceColor
    for (const m of [a, b]) {
      m.count = 0
      m.frustumCulled = false
      m.visible = false
    }
    this.room.add(a)
    this.twin.add(b)
    this.kinds.set(kind, (o = { a, b, n, i: 0 }))
    return o
  }
  light(r, g, b) {
    this.flat.color.setRGB(r, g, b)
    this.gooFlat.color.setRGB(r, g, b)
  }
  start(bus) {
    this.room.matrix.copy(bus)
    this.room.matrixWorldNeedsUpdate = true
    this.room.visible = true
    for (const o of this.kinds.values()) o.i = 0
  }
  /** one thing at this place, a matrix in the axes of the bus */
  put(kind, m, color) {
    const o = this.pool(kind)
    if (o.i >= o.n) return
    if (color !== undefined && o.a.instanceColor) o.a.setColorAt(o.i, col.set(color))
    o.a.setMatrixAt(o.i++, m)
  }
  done() {
    this.wet()
    // in the first pictures each shape is drawn once without size, so that the graphics card knows it before something breaks
    if (this.warm > 0 && this.warm--) for (const [kind, o] of this.kinds) o.i || this.put(kind, M.makeScale(0, 0, 0))
    for (const o of this.kinds.values()) {
      o.a.count = o.b.count = o.i
      o.a.visible = o.b.visible = o.i > 0
      if (!o.i) continue
      o.a.instanceMatrix.needsUpdate = true
      if (o.a.instanceColor) o.a.instanceColor.needsUpdate = true
    }
  }
  /** at: place on a wall, n: away from it, size in metres, thin 0..1: water is flatter than cream. Returns it, so that it can be moved */
  splat(at, n, size, color, { thin = 1, on = null } = {}) {
    const s = {
      at: [...at],
      n: [...n],
      size,
      color,
      thin,
      on,
      k: (Math.random() * 4) | 0,
      a: Math.random() * TAU,
      t: 0,
      // on glass and on walls it runs down
      run: Math.abs(n[1]) < 0.5 && !on ? (0.05 + Math.random() * 0.14) * Math.min(1.4, size / 0.15) : 0,
      long: 1
    }
    if (this.splats.length < SPLATS) this.splats.push(s)
    else this.splats[(this.next = (this.next + 1) % SPLATS)] = s
    return s
  }
  flow(dt) {
    for (const s of this.splats) {
      s.t += dt
      if (s.run < 0.002) continue
      const d = s.run * dt
      s.at[1] -= d * 0.6
      s.long += (d * 0.8) / s.size
      s.run *= Math.exp(-dt * 0.55)
      // it stays on the glass and the panel, and ends on the floor
      if (s.at[1] < 0.4) s.run = 0
    }
  }
  wet() {
    for (const s of this.splats) {
      if (s.hide) continue
      const pop = Math.min(1, 0.35 + s.t * 9)
      Z.fromArray(s.n).normalize()
      if (Math.abs(Z.y) > 0.7) Y.set(Math.sin(s.a), 0, Math.cos(s.a))
      else Y.set(0, 1, 0)
      X.crossVectors(Y, Z).normalize()
      Y.crossVectors(Z, X)
      M.makeBasis(X, Y, Z).setPosition(s.at[0], s.at[1], s.at[2])
      if (!s.run && s.long === 1) M.multiply(T.makeRotationZ(s.a))
      M.multiply(T.makeScale(s.size * pop, s.size * pop * s.long, s.size * s.thin))
      if (s.on) M.premultiply(s.on)
      this.put('splat' + s.k, M, s.color)
    }
  }
  /** window w of saloon.js: cracked, or open. Seen from inside, in the mirror, and as a dark hole from the street */
  glass(w) {
    this.tex ||= [
      [pane(0, 1), pane(0, 2)],
      [pane(1, 3), pane(1, 4)],
      [pane(2, 3), pane(2, 4)]
    ]
    const old = this.panes.get(w.i)
    for (const m of old || []) {
      m.removeFromParent()
      m.geometry.dispose()
      m.material.dispose()
    }
    if (!w.open && !w.hurt) return this.panes.delete(w.i)
    const W = w.b - w.a,
      H = w.y1 - w.y0,
      place = (m, off) => {
        const u = (w.a + w.b) / 2,
          y = (w.y0 + w.y1) / 2
        if (w.s === 1 || w.s === -1) {
          m.position.set(w.s * (1.2 + off), y, u)
          m.rotation.y = (-w.s * Math.PI) / 2
        } else if (!w.s) m.position.set(u, y, -6.76 - off)
        else {
          m.position.set(u, y, 6.47 + off)
          m.rotation.y = Math.PI
        }
        return m
      },
      make = (t, off, o = {}) =>
        place(
          new Mesh(
            new PlaneGeometry(W, H),
            new MeshBasicMaterial({ map: t, transparent: true, side: 2, depthWrite: false, ...o })
          ),
          off
        ),
      t = this.tex[w.open ? 1 : 0][w.i % 2],
      l = [make(t, 0), make(t, 0)]
    this.room.add(l[0])
    this.twin.add(l[1])
    if (w.open) {
      l.push(make(this.tex[2][w.i % 2], 0.1))
      l[2].scale.set(1.04, 1.06, 1)
      this.room.add(l[2])
    }
    this.panes.set(w.i, l)
  }
  /** outside: the eye is in the street and sees the model of the bus with its own glass */
  outside(v) {
    for (const l of this.panes.values()) {
      l[0].visible = !v
      if (l[2]) l[2].visible = v
    }
  }
  clear() {
    this.splats.length = 0
    for (const l of this.panes.values())
      for (const m of l) {
        m.removeFromParent()
        m.geometry.dispose()
        m.material.dispose()
      }
    this.panes.clear()
    for (const o of this.kinds.values()) o.i = o.a.count = o.b.count = 0
    this.room.visible = false
  }
  /** the matrix of a body of physics.js */
  matrix(world, b, out, scale = 1) {
    const o = world.origin(b, [0, 0, 0])
    return out.compose(p.fromArray(o), q.fromArray(b.q), scale === 1 ? one : X.setScalar(scale))
  }
}
