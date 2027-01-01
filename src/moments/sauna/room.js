import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { U } from '../../shared.js'
import timber from '../../skate/materials/rough_wood.webp'
import timberN from '../../skate/materials/rough_wood_n.webp'

// The sauna: one small room of spruce far below the harbour. It lies on a layer of its own, so while one sits in it the camera draws
// nothing of the city, neither its houses nor its rain, and the room has its own few lights in one shader.
export const LAYER = 7
// metres in the room: x right, z towards the benches, y from the floor
export const SEATS = [
  { eye: [0.05, 1.16, 0.62], top: 0.42 },
  { eye: [0.05, 1.56, 1.16], top: 0.84 },
  { eye: [0.05, 1.96, 1.72], top: 1.26 }
]
export const STOVE = [0.98, 0, -0.92],
  HEAP = 1.16, // top of the stones
  PAIL = [0.1, 0.8, -0.62]
const X = 2.15,
  Z0 = -2.05,
  Z1 = 2.25,
  H = 2.55,
  WIN = [-1.55, 0.02, 1.02, 1.86], // x0, x1, y0, y1 in the wall before the benches
  DOOR = [0.62, 1.96] // z0 and z1 would be seen from the benches, the door is in the left wall: its width and height
const WOOD = 0,
  STONE = 1,
  IRON = 2,
  TILE = 3,
  GLOW = 4,
  SKIN = 5,
  WATER = 6,
  CLOTH = 7

const rnd = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
// every piece carries its colour, what it is, and a number of its own (for the glow: how deep it lies)
const mark = (g, c, k, e = 0) => {
  const n = g.attributes.position.count,
    C = new Float32Array(n * 3),
    K = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    C.set(c, i * 3)
    K[i * 2] = k
    K[i * 2 + 1] = e
  }
  g.setAttribute('color', new T.BufferAttribute(C, 3))
  g.setAttribute('aK', new T.BufferAttribute(K, 2))
  return g.index ? g.toNonIndexed() : g
}
let seed = 1
const SPRUCE = [0.66, 0.5, 0.33],
  ALDER = [0.56, 0.38, 0.235]
// a board: the grain runs along its longest side
function board(x0, x1, y0, y1, z0, z1, c = SPRUCE, k = WOOD, e = 0) {
  const d = [x1 - x0, y1 - y0, z1 - z0],
    g = new T.BoxGeometry(...d).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
    p = g.attributes.position,
    n = g.attributes.normal,
    u = g.attributes.uv,
    long = d[0] >= d[1] && d[0] >= d[2] ? 0 : d[1] >= d[2] ? 1 : 2,
    s = seed++,
    a = rnd(s),
    b = rnd(s + 0.5)
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)],
      m = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))],
      cross = [0, 1, 2].find((j) => j !== long && m[j] < 0.5) ?? (long + 1) % 3
    u.setXY(i, q[cross] * 0.9 + a * 7, q[long] * 0.55 + b * 7)
  }
  const t = 0.86 + 0.26 * rnd(s + 0.25)
  return mark(
    g,
    c.map((v, i) => v * (t + (i === 2 ? 0.05 : 0) * (rnd(s + 0.7) - 0.5))),
    k,
    e
  )
}
function stone(x, y, z, r, s, deep) {
  const g = new T.IcosahedronGeometry(r, 2),
    p = g.attributes.position,
    k = [0.86 + 0.34 * rnd(s + 0.1), 0.62 + 0.3 * rnd(s + 0.2), 0.8 + 0.34 * rnd(s + 0.3)],
    v = new T.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    // broken faces: the ball is cut by a few planes
    let cut = 1
    for (let j = 0; j < 7; j++) {
      const a = rnd(s * 3.1 + j) * 6.283,
        b = rnd(s * 5.7 + j) * 2 - 1,
        c = Math.sqrt(1 - b * b),
        d = (v.x * c * Math.cos(a) + v.y * b + v.z * c * Math.sin(a)) / r
      cut = Math.min(cut, (0.72 + 0.16 * rnd(s + j * 0.77)) / Math.max(0.01, d))
    }
    v.multiplyScalar(cut)
    p.setXYZ(i, v.x * k[0], v.y * k[1], v.z * k[2])
  }
  g.computeVertexNormals()
  g.rotateY(rnd(s) * 6.28).rotateZ((rnd(s + 0.9) - 0.5) * 0.7)
  g.translate(x, y, z)
  const c = 0.15 + 0.11 * rnd(s + 0.4)
  return mark(g, [c, c * 0.97, c * 0.93], STONE, deep)
}
const tube = (pts, r, c, k, e = 0, n = 8, round = 24, closed = false) =>
  mark(
    new T.TubeGeometry(
      new T.CatmullRomCurve3(
        pts.map((p) => new T.Vector3(...p)),
        closed
      ),
      round,
      r,
      n,
      closed
    ),
    c,
    k,
    e
  )

function shell() {
  const P = []
  // wall before the benches, panelled lengthwise, with the opening of the window
  const course = (y0, y1, f) => {
    for (let y = y0, i = 0; y < y1 - 0.01; y += 0.118, i++) f(y + 0.003, Math.min(y1, y + 0.116), i)
  }
  course(0.1, H, (a, b) => {
    const clear = b <= WIN[2] + 0.06 || a >= WIN[3] - 0.06
    if (clear) P.push(board(-X, X, a, b, Z0 - 0.03, Z0))
    else P.push(board(-X, WIN[0], a, b, Z0 - 0.03, Z0), board(WIN[1], X, a, b, Z0 - 0.03, Z0))
    P.push(board(X, X + 0.03, a, b, Z0, Z1))
    if (b < DOOR[1]) P.push(board(-X - 0.03, -X, a, b, Z0, -1.12), board(-X - 0.03, -X, a, b, -0.32, Z1))
    else P.push(board(-X - 0.03, -X, a, b, Z0, Z1))
  })
  P.push(board(-X, X, 0, H, Z1, Z1 + 0.03, [0.2, 0.12, 0.07]))
  // black gaps between the boards are this back wall, and nothing can be seen through them
  P.push(board(-X - 0.1, X + 0.1, H + 0.02, H + 0.06, Z0 - 0.1, Z1 + 0.1, [0.05, 0.03, 0.02]))
  P.push(board(X + 0.031, X + 0.06, 0, H, Z0, Z1, [0.05, 0.03, 0.02]))
  P.push(board(-X - 0.06, -X - 0.031, 0, H, -0.32, Z1, [0.05, 0.03, 0.02]))
  P.push(board(-X - 0.06, -X - 0.031, 0, H, Z0, -1.12, [0.05, 0.03, 0.02]))
  P.push(board(-X - 0.06, -X - 0.031, DOOR[1] + 0.02, H, -1.12, -0.32, [0.05, 0.03, 0.02]))
  P.push(board(-X, WIN[0], 0, H, Z0 - 0.06, Z0 - 0.031, [0.05, 0.03, 0.02]))
  P.push(board(WIN[1], X, 0, H, Z0 - 0.06, Z0 - 0.031, [0.05, 0.03, 0.02]))
  P.push(board(WIN[0], WIN[1], 0, WIN[2], Z0 - 0.06, Z0 - 0.031, [0.05, 0.03, 0.02]))
  P.push(board(WIN[0], WIN[1], WIN[3], H, Z0 - 0.06, Z0 - 0.031, [0.05, 0.03, 0.02]))
  // ceiling boards run towards the benches
  for (let x = -X; x < X; x += 0.122) P.push(board(x + 0.003, x + 0.119, H, H + 0.02, Z0, Z1))
  // frame and deep sill of the window
  const [a, b, c, d] = WIN,
    F = [0.44, 0.26, 0.135]
  P.push(
    board(a - 0.07, b + 0.07, c - 0.07, c, Z0 - 0.02, Z0 + 0.035, F),
    board(a - 0.07, b + 0.07, d, d + 0.07, Z0 - 0.02, Z0 + 0.02, F),
    board(a - 0.07, a, c, d, Z0 - 0.02, Z0 + 0.02, F),
    board(b, b + 0.07, c, d, Z0 - 0.02, Z0 + 0.02, F),
    board(a, b, c, c + 0.012, Z0 - 0.16, Z0, F),
    board(a, b, d - 0.012, d, Z0 - 0.16, Z0, F),
    board(a, a + 0.012, c, d, Z0 - 0.16, Z0, F),
    board(b - 0.012, b, c, d, Z0 - 0.16, Z0, F)
  )
  // frame of the door
  P.push(
    board(-X - 0.02, -X + 0.02, 0, DOOR[1] + 0.06, -1.2, -1.12, F),
    board(-X - 0.02, -X + 0.02, 0, DOOR[1] + 0.06, -0.32, -0.24, F),
    board(-X - 0.02, -X + 0.02, DOOR[1], DOOR[1] + 0.07, -1.12, -0.32, F)
  )
  // floor: dark slate, and a grating of wood where one walks
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 9; j++)
      P.push(
        board(
          -X + i * 0.48,
          -X + i * 0.48 + 0.474,
          -0.02,
          0,
          Z0 + j * 0.48,
          Z0 + j * 0.48 + 0.474,
          [0.075, 0.08, 0.085],
          TILE
        )
      )
  P.push(board(-X, X, -0.04, -0.021, Z0, Z1, [0.02, 0.02, 0.02], TILE))
  for (let i = 0; i < 8; i++) {
    const x = -1.5 + i * 0.1
    P.push(board(x, x + 0.072, 0.03, 0.055, -1.75, -0.1, ALDER))
  }
  for (const z of [-1.5, -0.9, -0.3]) P.push(board(-1.5, -0.73, 0, 0.03, z, z + 0.05, ALDER))
  // benches in three steps, boards along the wall, with gaps, on closed fronts of battens
  SEATS.forEach(({ top }, n) => {
    const z = 0.15 + n * 0.56
    for (let i = 0; i < (n === 2 ? 7 : 6); i++) {
      const q = z + i * 0.098
      P.push(board(-X, X, top - 0.032, top, q, q + 0.084, ALDER))
    }
    P.push(board(-X, X, top - 0.115, top - 0.04, z + 0.03, z + 0.055, ALDER))
    for (let x = -X + 0.02, i = 0; x < X; x += 0.1, i++)
      P.push(board(x, x + 0.045, n ? top - 0.42 : 0, top - 0.11, z + 0.045, z + 0.06, [0.3, 0.175, 0.095]))
  })
  P.push(board(-X, X, 0, 0.4, 0.3, 0.33, [0.03, 0.02, 0.012]))
  // a lamp in the corner behind slats
  for (let i = 0; i < 7; i++) {
    const t = i / 6
    P.push(
      board(-0.008, 0.008, 1.52, 1.98, -0.016, 0.016, ALDER).translate(-X + 0.03 + t * 0.26, 0, Z0 + 0.29 - t * 0.26)
    )
  }
  for (const y of [1.56, 1.94])
    P.push(
      mark(new T.BoxGeometry(0.38, 0.02, 0.02).rotateY(Math.PI / 4).translate(-X + 0.16, y, Z0 + 0.16), ALDER, WOOD)
    )
  P.push(
    mark(new T.CylinderGeometry(0.035, 0.035, 0.34, 10).translate(-X + 0.1, 1.75, Z0 + 0.1), [1, 0.62, 0.3], GLOW, 2)
  )
  // thermometer: a small round dial
  P.push(
    mark(
      new T.CylinderGeometry(0.085, 0.085, 0.025, 28).rotateX(Math.PI / 2).translate(0.52, 1.78, Z0 + 0.014),
      ALDER,
      WOOD
    ),
    mark(
      new T.CylinderGeometry(0.066, 0.066, 0.005, 28).rotateX(Math.PI / 2).translate(0.52, 1.78, Z0 + 0.03),
      [0.62, 0.57, 0.48],
      CLOTH
    )
  )
  return P
}

function stove() {
  const P = [],
    [x, , z] = STOVE,
    R = 0.36,
    I = [0.055, 0.052, 0.05],
    b = (...a) => P.push(board(...a, I, IRON))
  // fire box below with a small glass, a cage of flat iron full of stones above it
  b(x - R, x + R, 0.05, 0.4, z - R, z + R)
  for (const [a, c] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ])
    b(x + a * R - 0.018, x + a * R + 0.018, 0, 1.02, z + c * R - 0.018, z + c * R + 0.018)
  for (let i = 0; i <= 6; i++) {
    const y = 0.42 + i * 0.1
    b(x - R - 0.005, x + R + 0.005, y, y + 0.014, z + R, z + R + 0.008)
    b(x - R - 0.005, x + R + 0.005, y, y + 0.014, z - R - 0.008, z - R)
    b(x - R - 0.008, x - R, y, y + 0.014, z - R, z + R)
    b(x + R, x + R + 0.008, y, y + 0.014, z - R, z + R)
  }
  for (let i = 1; i < 6; i++) {
    const q = -R + (i * R) / 3
    b(x + q - 0.004, x + q + 0.004, 0.4, 1.02, z + R + 0.004, z + R + 0.012)
    b(x - R - 0.012, x - R - 0.004, 0.4, 1.02, z + q - 0.004, z + q + 0.004)
  }
  P.push(board(x - 0.2, x + 0.14, 0.13, 0.33, z + R, z + R + 0.006, [1, 0.36, 0.07], GLOW, 1))
  b(x - 0.23, x + 0.17, 0.33, 0.36, z + R, z + R + 0.02)
  b(x - 0.23, x + 0.17, 0.1, 0.13, z + R, z + R + 0.02)
  b(x - 0.23, x - 0.2, 0.1, 0.36, z + R, z + R + 0.02)
  b(x + 0.14, x + 0.17, 0.1, 0.36, z + R, z + R + 0.02)
  b(x + 0.2, x + 0.215, 0.17, 0.3, z + R, z + R + 0.05)
  // what glows between the stones
  P.push(board(x - 0.27, x + 0.27, 0.4, 0.97, z - 0.27, z + 0.27, [1, 0.3, 0.05], GLOW, 0))
  let s = 1
  for (let y = 0.47; y < 1.0; y += 0.105)
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 4,
        side = Math.floor(a),
        q = (a - side) * 2 * (R - 0.06) - (R - 0.06) + (rnd(s) - 0.5) * 0.05,
        d = R - 0.07 - rnd(s + 0.3) * 0.05,
        [u, v] = [
          [q, d],
          [d, -q],
          [-q, -d],
          [-d, q]
        ][side]
      if (side === 2) {
        s++
        continue // the side to the wall is never seen
      }
      P.push(stone(x + u, y + (rnd(s + 0.6) - 0.5) * 0.05, z + v, 0.07 + 0.035 * rnd(s + 0.8), s++, 0.5))
    }
  for (let i = 0; i < 46; i++) {
    const r = Math.sqrt((i + 0.5) / 46) * 0.33,
      a = i * 2.4
    P.push(
      stone(
        x + r * Math.cos(a) * 1.08,
        HEAP - 0.07 - r * r * 1.35 + 0.05 * rnd(s + 0.5),
        z + r * Math.sin(a) * 1.08,
        0.07 + 0.04 * rnd(s + 0.2),
        s++,
        1
      )
    )
  }
  P.push(mark(new T.CylinderGeometry(0.085, 0.085, 1.5, 20, 1, true).translate(x + 0.16, 1.85, z - 0.24), I, IRON))
  // a rail of wood that keeps knees away
  for (const y of [0.62, 0.86])
    P.push(
      board(x - 0.62, x + 0.6, y, y + 0.06, z + 0.52, z + 0.545, ALDER),
      board(x - 0.62, x - 0.595, y, y + 0.06, z - 0.4, z + 0.52, ALDER)
    )
  for (const [u, v] of [
    [-0.62, 0.5],
    [0.56, 0.5],
    [-0.62, -0.42]
  ])
    P.push(board(x + u - 0.005, x + u + 0.04, 0, 0.94, z + v - 0.005, z + v + 0.04, ALDER))
  return P
}

function pail() {
  const P = [],
    [x, y, z] = PAIL,
    n = 16
  // a small stool, and a pail of staves with two hoops
  P.push(board(x - 0.19, x + 0.19, y - 0.26, y - 0.23, z - 0.17, z + 0.17, ALDER))
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ])
    P.push(
      board(x + a * 0.15 - 0.02, x + a * 0.15 + 0.02, 0, y - 0.26, z + b * 0.13 - 0.02, z + b * 0.13 + 0.02, ALDER)
    )
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI,
      g = board(-0.0295, 0.0295, -0.23, i % 8 === 4 ? 0.13 : 0.03, -0.009, 0.009, i % 2 ? SPRUCE : [0.68, 0.46, 0.27])
    P.push(g.rotateX(0.07).translate(0, 0, 0.145).rotateY(a).translate(x, y, z))
  }
  for (const q of [-0.18, -0.04])
    P.push(
      mark(
        new T.CylinderGeometry(0.153 + q * 0.07, 0.152 + q * 0.07, 0.02, 32, 1, true).translate(x, y + q, z),
        [0.5, 0.36, 0.17],
        IRON
      )
    )
  P.push(
    mark(new T.CircleGeometry(0.136, 28).rotateX(-Math.PI / 2).translate(x, y - 0.035, z), [0.05, 0.05, 0.045], WATER)
  )
  return P
}

// The ladle lies along -z with its bowl at the end, the hand holds it at the origin.
export const REACH = 0.74
function ladle() {
  const P = [],
    W = [0.56, 0.35, 0.19],
    bowl = [
      [0, -0.036],
      [0.03, -0.034],
      [0.052, -0.02],
      [0.062, 0.004],
      [0.065, 0.022],
      [0.06, 0.022],
      [0.055, 0.004],
      [0.044, -0.016],
      [0.02, -0.026],
      [0, -0.027]
    ].map(([a, b]) => new T.Vector2(Math.max(a, 1e-4), b))
  P.push(mark(new T.LatheGeometry(bowl, 28).translate(0, 0, -REACH), [0.46, 0.27, 0.12], IRON, 0.5))
  P.push(
    tube(
      [
        [0, 0.012, 0.095],
        [0, 0.008, 0],
        [0, 0.004, -0.3],
        [0, 0.016, -0.56],
        [0, 0.018, -REACH + 0.06]
      ],
      0.0125,
      W,
      WOOD
    )
  )
  return P
}
// A closed hand round the handle, and the arm that comes to it along +z.
const TAN = [0.66, 0.42, 0.31]
function hand(m = 1) {
  const P = [],
    ball = (x, y, z, a, b, c, rz = 0) =>
      P.push(
        mark(
          new T.SphereGeometry(1, 18, 14)
            .scale(a, b, c)
            .rotateZ(rz * m)
            .translate(x * m, y, z),
          TAN,
          SKIN
        )
      )
  // the back of the hand lies over the handle to the outer side, the fingers go round below
  for (let i = 0; i < 4; i++) {
    const z = -0.034 + i * 0.0215,
      r = [0.0098, 0.0104, 0.01, 0.0088][i],
      q = [0.029, 0.031, 0.0295, 0.0265][i],
      pts = []
    for (let k = 0; k <= 8; k++) {
      const a = 1.25 - k * 0.52
      pts.push([m * q * Math.cos(a) * (k === 8 ? 0.9 : 1), 0.006 + q * 0.94 * Math.sin(a), z + 0.002 * Math.sin(k)])
    }
    P.push(tube(pts, r, TAN, SKIN, 0, 10, 20))
    const e = pts[8]
    P.push(mark(new T.SphereGeometry(r, 10, 8).translate(...e), TAN, SKIN))
    ball(pts[1][0] * m * 1.02, pts[1][1], z, r * 1.15, r * 1.15, r * 1.12)
  }
  ball(0.03, 0.021, 0.006, 0.021, 0.028, 0.046, -0.5)
  ball(0.024, 0.026, 0.04, 0.025, 0.021, 0.034, -0.4)
  // the thumb along the top
  P.push(
    tube(
      [
        [m * 0.016, 0.034, 0.046],
        [m * 0.002, 0.037, 0.018],
        [m * -0.012, 0.031, -0.012],
        [m * -0.016, 0.026, -0.03]
      ],
      0.0118,
      TAN,
      SKIN,
      0,
      10
    )
  )
  ball(-0.0165, 0.0255, -0.032, 0.0112, 0.0112, 0.013)
  return P
}
// forearm from the wrist at the origin to the elbow at +z, and a piece of the upper arm
const limb = (rings) => {
  const g = new T.CylinderGeometry(1, 1, 1, 20, rings.length - 1, true).rotateX(-Math.PI / 2),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = Math.round((p.getZ(i) + 0.5) * (rings.length - 1)),
      [z, a, b] = rings[t]
    p.setXYZ(i, p.getX(i) * a, p.getY(i) * b, z)
  }
  g.computeVertexNormals()
  return mark(g, TAN, SKIN)
}
export const FORE = 0.27,
  UPPER = 0.3
const forearm = () =>
  limb([
    [-0.045, 0.019, 0.024],
    [-0.02, 0.0235, 0.0285],
    [0.02, 0.0245, 0.029],
    [0.08, 0.029, 0.033],
    [0.15, 0.038, 0.041],
    [0.21, 0.043, 0.044],
    [FORE, 0.041, 0.041],
    [FORE + 0.03, 0.03, 0.03]
  ])
const upper = () =>
  limb([
    [-0.03, 0.03, 0.03],
    [0, 0.041, 0.041],
    [0.1, 0.046, 0.048],
    [UPPER, 0.055, 0.058]
  ])

const VERT = `attribute vec2 aK; varying vec3 vP,vN,vC; varying vec2 vU,vK;
void main(){ vU=uv; vK=aK; vC=color; vP=(uRoom*modelMatrix*vec4(position,1.)).xyz; vN=mat3(uRoom)*mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`
// The lights of the room: the lamp in the corner, the glow of the stones and the fire, the window, and steam that carries light.
const LIGHT = `uniform float uK,uHot,uT,uFog,uDoor,uWetS; uniform vec3 uSky,uEye;
const vec3 LAMP=vec3(${-X + 0.24},1.75,${Z0 + 0.24}), HEAPP=vec3(${STOVE[0]},${HEAP + 0.05},${STOVE[2]}), FIRE=vec3(${STOVE[0] - 0.03},.25,${STOVE[2] + 0.5}), PANE=vec3(${(WIN[0] + WIN[1]) / 2},${(WIN[2] + WIN[3]) / 2},${Z0 + 0.05}), BENCH=vec3(0.,.62,.9);
float soft(vec3 r,vec3 n,float s){ float d=dot(r,r); return max(0.,dot(n,r)/sqrt(d+.02)*.82+.18)/(s+d); }
vec3 light(vec3 p,vec3 n){
  float fl=.9+.1*sin(uT*9.)*sin(uT*5.3+1.);
  vec3 L=vec3(.085,.062,.045)*(.7+.3*n.y);
  L+=vec3(1.,.66,.36)*1.25*soft(LAMP-p,n,.14);
  // a second lamp behind the benches, which one never sees
  L+=vec3(1.,.68,.4)*.9*soft(vec3(1.7,2.1,1.5)-p,n,.5);
  L+=vec3(1.,.30,.08)*(.06+.34*uHot)*soft(HEAPP+vec3(0.,.1,0.)-p,n,.09);
  L+=vec3(1.,.33,.08)*.42*fl*soft(FIRE-p,n,.05)*step(0.,p.z-FIRE.z+.06);
  // the window is wide, its light falls down and into the room
  vec3 w=PANE-p; w.x=sign(w.x)*max(0.,abs(w.x)-.6); w.y=sign(w.y)*max(0.,abs(w.y)-.3); L+=uSky*.85*soft(w,n,.45)*smoothstep(-.1,.5,p.z+${(-Z0).toFixed(2)}+.12);
  // the door: cool light of the passage
  vec3 d=vec3(${-X},1.1,-.72)-p; L+=uDoor*vec3(.75,.85,.95)*.5*soft(d,n,.5);
  // under the upper benches it is dark, and a strip of warm light lies there
  L+=vec3(1.,.55,.24)*.05*soft(vec3(p.x,.38,.1)-p,n,.03)*step(p.z,.3);
  // corners
  float c=min(min(p.x+${X},${X}-p.x),min(${H}-p.y,p.z+${(-Z0).toFixed(2)}));
  return L*mix(.62,1.,smoothstep(0.,.35,c));
}
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float no(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y); }`
const FRAG = `varying vec3 vP,vN,vC; varying vec2 vU,vK; uniform sampler2D tC,tNm; uniform vec3 uSpl;
${LIGHT}
void main(){ vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.),v=normalize(uEye-vP),c=vC,em=vec3(0.); float k=floor(vK.x+.5),gl=.05,pw=12.;
  if(k<.5){ vec3 t=texture2D(tC,vU).rgb; float g=dot(t,vec3(.4,.4,.2)); vec3 m=texture2D(tNm,vU).rgb*2.-1.;
    // fresh spruce from the picture of old timber: its fibres and knots, not its grey
    g=pow(clamp(g*3.1,0.,1.6),.55); c*=mix(vec3(.55,.40,.28),vec3(1.06,1.02,.96),clamp(g,0.,1.15)); vec3 a=abs(n.y)>.5?vec3(1.,0.,0.):vec3(0.,1.,0.); n=normalize(n+(a*m.x+cross(n,a)*m.y)*.35);
    // wet where it was splashed, darker low down
    gl=.10+.35*uWetS*smoothstep(.55,.8,no(vP.xz*3.)); pw=26.; }
  else if(k<1.5){ float q=no(vP.xy*31.+vP.z*17.)*.6+no(vP.zy*74.)*.4; c*=.62+.7*q; 
    float d=length(vP.xz-HEAPP.xz-uSpl.xy), wet=uSpl.z*smoothstep(.34,.05,d+.12*q)*vK.y; c*=1.-.62*wet; gl=.07+.8*wet; pw=38.;
    // stones glow where they lie deep and dry
    float low=smoothstep(.07,-.10,vP.y-(${(HEAP - 0.03).toFixed(2)}-dot(vP.xz-HEAPP.xz,vP.xz-HEAPP.xz)*1.35)),pu=.85+.15*sin(uT*1.3+q*9.); em=vec3(1.,.19,.03)*pow(low,1.3)*uHot*uHot*(1.-wet)*pu*.9*(.2+.8*smoothstep(.45,-.5,n.y))*smoothstep(.25,.75,q+.2); }
  else if(k<2.5){ gl=.35+vK.y*.5; pw=30.; }
  else if(k<3.5){ c*=.8+.4*no(vP.xz*9.); gl=.28*(.4+.6*no(vP.xz*2.3)); pw=46.; }
  else if(k<4.5){ float f=no(vP.xy*vec2(13.,8.)-vec2(0.,uT*2.1)); em=vC*(vK.y<.5?.25+1.6*uHot*uHot:vK.y<1.5?.12+2.4*pow(f,3.)*smoothstep(.36,.14,vP.y):2.3); c*=.02; }
  else if(k<5.5){ float q=no(vP.xy*vec2(90.,70.)+vP.z*50.); c*=.93+.12*q; c=mix(c,vec3(.78,.33,.24),.22*uFog+.08); gl=.16+.12*uFog; pw=18.; }
  else if(k<6.5){ n=normalize(n+vec3(no(vP.xz*40.+uT*2.)-.5,0.,no(vP.zx*40.-uT*1.7)-.5)*.25); gl=1.; pw=60.; }
  else { c*=.9+.2*no(vU*90.); }
  vec3 L=light(vP,n), o=c*L*1.35; if(k>4.5&&k<5.5) o+=c*vec3(.9,.25,.12)*.12*light(vP,normalize(n+v));
  // what the glossy things see: lamp, stones and window
  vec3 S=vec3(0.),r=reflect(-v,n),q; 
  q=normalize(LAMP-vP); S+=vec3(1.,.58,.27)*pow(max(0.,dot(r,q)),pw)*2.; q=normalize(HEAPP-vP); S+=vec3(1.,.27,.06)*uHot*pow(max(0.,dot(r,q)),pw*.6); q=normalize(PANE-vP); S+=uSky*1.5*pow(max(0.,dot(r,q)),pw*.5);
  float F=.25+.75*pow(1.-max(0.,dot(n,v)),4.); o+=S*gl*F*(k==2.?c*6.:vec3(1.)); o+=em;
  // the air itself: thicker under the ceiling
  float dist=length(uEye-vP),h=uFog*(.10+.55*smoothstep(1.1,2.4,vP.y)); o=mix(o,vec3(.42,.27,.17)*(.55+uSky*.3),1.-exp(-dist*h*.55));
  gl_FragColor=vec4(o*uK,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
// The window: the lake as it lies out there at this hour, seen past the pane as far away, and drops that run down.
const PANE = `varying vec3 vP,vN,vC; varying vec2 vU,vK; uniform vec3 uTop,uLow,uLand; uniform float uNi,uSn;
${LIGHT}
float ridge(float x){ return .012+.010*no(vec2(x*9.,2.))+.009*no(vec2(x*61.,5.))+.016*smoothstep(.5,.8,no(vec2(x*3.,9.))); }
void main(){ vec3 d=normalize(vP-uEye); vec2 a=vec2(d.x/-d.z,d.y/-d.z); a.y+=.03; vec2 u=vU;
  // drops bend the picture
  vec2 g=u*vec2(26.,15.),i=floor(g),f=fract(g)-.5; float s=h2(i),run=step(.86,h2(vec2(i.x,3.))); f.y+=run*(fract(uT*.07*(1.+s)+s)-.5)*.0; vec2 e=f-(vec2(h2(i+3.),h2(i+7.))-.5)*.5; float r=.10+.20*s*s, drop=smoothstep(r,r*.55,length(e*vec2(1.,.85)))*step(.45,s);
  float tr=fract(u.x*9.+.3),tid=floor(u.x*9.+.3),ty=fract(u.y*.7-uT*.035*(1.+h2(vec2(tid,1.)))+h2(vec2(tid,2.))); float str=smoothstep(.06,.0,abs(tr-.5+.05*sin(u.y*23.+tid)))*smoothstep(.0,.05,ty)*smoothstep(.5,.06,ty)*step(.45,h2(vec2(tid,4.))); drop=max(drop,str*.9);
  a+=-e*drop*.22; float H=ridge(a.x); float up=step(0.,a.y),y=abs(a.y); vec3 sky=mix(uLow,uTop,smoothstep(0.,.3,y)); sky+=uLow*.5*smoothstep(.42,.8,no(vec2(a.x*4.,y*26.))*.7+.3*no(vec2(a.x*13.,y*70.)))*smoothstep(.4,.03,y);
  float wob=up>.5?0.:(no(vec2(a.x*30.,a.y*140.+uT*.9))-.5)*.02; float land=smoothstep(H+.004,H,y+wob); vec3 c=mix(sky,uLand,land);
  vec2 q=vec2((a.x+(1.-up)*wob*1.5)*60.,0.); float li=step(.62,h2(floor(q)))*smoothstep(.35,.1,abs(fract(q.x)-.5)); c+=uNi*vec3(1.,.66,.32)*li*smoothstep(up>.5?.005:.05,0.,abs(y-.006))*(up>.5?2.2:.8);
  if(up<.5){ float rp=no(vec2(a.x*40.,1./(y+.01)*1.3-uT*.5)); c=mix(c*(.62+.3*rp),vec3(.55,.62,.7)*(uLow+uTop)*.9,uSn); }
  float mist=.05+.4*uFog*(1.-.6*u.y)+.2*smoothstep(.35,.0,min(min(u.x,1.-u.x),min(u.y,1.-u.y))); c=mix(c,(uTop+uLow)*.3+vec3(.04,.025,.015),clamp(mist,0.,.8)*(1.-drop*.85)); c*=1.+.25*drop*(f.y+.2);
  c+=vec3(1.,.55,.25)*.05*(1.-uFog);
  gl_FragColor=vec4(c*uK,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const PUFF_V = `attribute vec4 aP; attribute vec3 aQ; varying vec2 vU; varying vec3 vW; varying float vA,vS;
void main(){ vU=position.xy; float a=aQ.y,c=cos(a),s=sin(a); vec4 w=modelMatrix*vec4(aP.xyz,1.); vec4 m=viewMatrix*w; float d=-m.z; m.xy+=mat2(c,s,-s,c)*position.xy*aP.w; m.z+=aP.w*.3; vW=aP.xyz; vS=aQ.z; vA=aQ.x*smoothstep(.15,.7,d); gl_Position=projectionMatrix*m; }`
const PUFF_F = `varying vec2 vU; varying vec3 vW; varying float vA,vS; uniform vec3 uAir; ${LIGHT}
void main(){ float r=length(vU); if(r>1.) discard; float n=no(vU*2.1+vS*13.)*.6+no(vU*4.7-vS*7.)*.4; float a=vA*pow(1.-r,1.3)*smoothstep(.18,.85,n+.35*(1.-r));
  #ifdef ROOM
  vec3 o=light(vW,vec3(0.,.5,.3))*1.5+vec3(.15,.12,.095);
  #else
  vec3 o=uAir;
  #endif
  gl_FragColor=vec4(min(o,vec3(1.6))*uK,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const col = (r, g, b) => new T.Vector3(r, g, b)
/** the light outside for the hour of the sky: night 0..1, low 0..1 a low sun, snow */
function outside(u, night, low, snow) {
  const mix = (a, b, t) => a.clone().lerp(b, t)
  const top = mix(mix(col(0.1, 0.2, 0.42), col(0.1, 0.13, 0.27), low), col(0.012, 0.022, 0.05), night),
    rim = mix(mix(col(0.42, 0.5, 0.56), col(1.5, 0.5, 0.11), low), col(0.05, 0.055, 0.075), night)
  u.uTop.value.copy(top)
  u.uLow.value.copy(rim)
  u.uLand.value.copy(
    mix(
      mix(col(0.014, 0.028, 0.014), col(0.06, 0.07, 0.085), snow),
      col(0.006, 0.009, 0.013),
      Math.max(night, low * 0.6)
    )
  )
  u.uSky.value.copy(top).lerp(rim, 0.5).multiplyScalar(0.9)
  u.uNi.value = night
  u.uSn.value = snow
}

/** soft balls of steam: aP is place and size, aQ strength, turn and a number that gives the shape. inside: lit by the room, else by uAir */
export function puffs(n, uniforms, inside) {
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  for (const [name, k] of [
    ['aP', 4],
    ['aQ', 3]
  ])
    geo.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(T.DynamicDrawUsage))
  geo.instanceCount = n
  const m = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      defines: inside ? { ROOM: 1 } : {},
      vertexShader: PUFF_V,
      fragmentShader: PUFF_F,
      transparent: true,
      depthWrite: false
    })
  )
  m.frustumCulled = false
  m.renderOrder = 6
  m.material.userData.once = true // cheap.js: not a second time over the shaded corners
  return m
}
const COUNT = 120
export function makeRoom() {
  const g = new T.Group()
  g.name = 'sauna'
  const load = (u) => {
    const t = new T.TextureLoader().load(u)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 4
    return t
  }
  const u = {
    uRoom: { value: new T.Matrix4() },
    uK: { value: 1 },
    uHot: { value: 1 },
    uT: U.uTime,
    uFog: { value: 0.1 },
    uDoor: { value: 0 },
    uWetS: { value: 0 },
    uSky: { value: col(0.3, 0.3, 0.3) },
    uEye: { value: col(0, 1.5, 1) },
    uSpl: { value: col(0, 0, 0) },
    uTop: { value: col(0, 0, 0) },
    uLow: { value: col(0, 0, 0) },
    uLand: { value: col(0, 0, 0) },
    uNi: { value: 0 },
    uSn: { value: 0 },
    tC: { value: load(timber) },
    tNm: { value: load(timberN) }
  }
  u.tC.value.colorSpace = T.SRGBColorSpace
  const mat = new T.ShaderMaterial({
      uniforms: u,
      vertexColors: true,
      vertexShader: 'uniform mat4 uRoom; ' + VERT,
      fragmentShader: FRAG,
      side: T.DoubleSide
    }),
    pane = new T.ShaderMaterial({
      uniforms: u,
      vertexColors: true,
      vertexShader: 'uniform mat4 uRoom; ' + VERT,
      fragmentShader: PANE
    }),
    mesh = (P, m = mat) => {
      const o = new T.Mesh(mergeGeometries(P.map((q) => (q.index ? q.toNonIndexed() : q))), m)
      o.layers.set(LAYER)
      return o
    }
  seed = 1
  const walls = mesh([...shell(), ...stove(), ...pail()])
  // set to the exposure of this very picture: the sky changes it with the hour, the lamps of a room do not
  walls.onBeforeRender = (r) => (u.uK.value = 1.15 / Math.max(0.05, r.toneMappingExposure))
  walls.renderOrder = -10
  const win = mesh(
    [
      mark(
        new T.PlaneGeometry(WIN[1] - WIN[0], WIN[3] - WIN[2]).translate(
          (WIN[0] + WIN[1]) / 2,
          (WIN[2] + WIN[3]) / 2,
          Z0 - 0.13
        ),
        [1, 1, 1],
        0
      )
    ],
    pane
  )
  // the door turns on its edge away from the benches
  const door = new T.Group()
  {
    const P = []
    for (let i = 0; i < 7; i++) P.push(board(-0.02, 0.02, 0.03, DOOR[1] - 0.02, i * 0.114, i * 0.114 + 0.11, ALDER))
    for (const y of [0.3, 1.6]) P.push(board(0.02, 0.045, y, y + 0.1, 0.03, 0.76, ALDER))
    P.push(board(0.045, 0.075, 0.92, 1.18, 0.66, 0.7, [0.66, 0.46, 0.28]))
    door.add(mesh(P))
    door.position.set(-X, 0, -1.12)
    const back = mesh([board(-X - 0.9, -X - 0.86, 0, 2.1, -1.7, 0.3, [0.5, 0.52, 0.52], CLOTH)])
    back.visible = false
    door.userData.back = back
    g.add(door, back)
  }
  // ladle and arm
  const tool = new T.Group(),
    drop = mesh([
      mark(new T.CircleGeometry(0.056, 24).rotateX(-Math.PI / 2).translate(0, 0, -REACH), [0.06, 0.06, 0.055], WATER)
    ]),
    fore = mesh([forearm()]),
    arm = mesh([upper()])
  tool.add(mesh([...ladle(), ...hand()]), drop)
  tool.userData.water = drop
  // steam, and the drops that fly from the ladle
  const steam = puffs(COUNT, u, true)
  steam.layers.set(LAYER)
  const bead = mark(new T.IcosahedronGeometry(1, 1), [0.5, 0.45, 0.4], WATER)
  const spray = new T.Group()
  for (let i = 0; i < 14; i++) {
    const o = new T.Mesh(bead, mat)
    o.layers.set(LAYER)
    o.visible = false
    o.scale.setScalar(0.005 + 0.006 * rnd(i))
    spray.add(o)
  }
  g.add(walls, win, tool, fore, arm, steam, spray)
  return { g, u, tool, fore, arm, door, steam, spray, outside: (...a) => outside(u, ...a) }
}
/** a hand that holds something along z and its forearm, for the rails of the steps. side: 1 right, -1 left */
export const armGeometry = (side) => [mergeGeometries(hand(side)), forearm()]
