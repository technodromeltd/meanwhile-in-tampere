import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { U } from '../../shared.js'
import timber from '../../skate/materials/rough_wood.webp'
import timberN from '../../skate/materials/rough_wood_n.webp'

// The sauna, after the big one of Kuuma: dark boards, wide benches in three steps and round the corner, small warm lamps in their
// fronts, a heap of stones before a wall of brick, and one long window over Ratinan suvanto. It lies far below the harbour on a layer
// of its own, so while one sits in it the camera draws nothing of the city; what the window shows is a picture of the real one (view).
export const LAYER = 7
// metres in the room: x right, z towards the benches, y from the floor
export const SEATS = [
  { eye: [0.7, 1.18, 1.0], top: 0.42 },
  { eye: [0.7, 1.6, 1.62], top: 0.84 },
  { eye: [0.7, 2.0, 2.24], top: 1.26 }
]
export const STOVE = [1.2, 0, -1.05],
  HEAP = 1.1, // top of the stones
  HALF = [0.56, 0.47], // and how far they reach from the middle
  BULGE = 0.5, // how the heap falls off to its sides
  PAIL = [0.3, 0.8, 0.2],
  BRICKS = -1.66, // the wall behind the stones
  RAIL = -0.36 // and the timber before them
export const X0 = -2.6,
  X1 = 3.35,
  Z0 = -2.9
const Z1 = 2.95,
  H = 2.75
export const WIN = [-2.4, 0.42, 0.74, 2.22], // x0, x1, y0, y1 in the wall before the benches
  DOOR = [2.42, 3.18, 1.98] // x0, x1 and its height, in the same wall
// who sits where: the place on the bench, its height, where the feet stand, and the way one looks (0: to the benches, PI / 2: right)
export const PLACES = {
  top: { x: -2.24, z: -1.92, top: 0.84, foot: 0.42, yaw: 1.5 },
  corner: { x: -2.24, z: -0.92, top: 0.84, foot: 0.42, yaw: 1.42 },
  quiet: { x: -1.64, z: -0.42, top: 0.42, foot: 0, yaw: 1.5 },
  left: { x: -1.64, z: -1.42, top: 0.42, foot: 0, yaw: 1.45 },
  door: { x: -1.64, z: -2.38, top: 0.42, foot: 0, yaw: 1.3 },
  near: { x: -0.42, z: 0.74, top: 0.42, foot: 0, yaw: 2.9 }
}
const WOOD = 0,
  STONE = 1,
  IRON = 2,
  TILE = 3,
  GLOW = 4,
  BRICK = 5,
  WATER = 6,
  CLOTH = 7

// the small lamps in the ceiling: over the left bench, over the stones, behind the player
const SPOTS = [
  [-1.15, -2.0],
  [-1.15, -0.5],
  [-1.15, 1.0],
  [1.2, -1.15],
  [2.75, -1.9],
  [0.9, 2.2]
]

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
  ALDER = [0.56, 0.38, 0.235],
  DARK = [0.2, 0.14, 0.105], // the walls are stained
  BLACK = [0.03, 0.022, 0.018],
  TIMBER = [0.44, 0.285, 0.17]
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
  // one point for all faces that meet in it, so that the edges are worn round
  let g = new T.IcosahedronGeometry(r, 3)
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  g = mergeVertices(g, r * 1e-3)
  const p = g.attributes.position,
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
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(p.count * 2), 2))
  const c = 0.1 + 0.085 * rnd(s + 0.4)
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
  const P = [],
    plank = 0.142
  // the walls, panelled lengthwise, with the openings of window and door
  for (let y = 0.06; y < H - 0.01; y += plank) {
    const a = y + 0.003,
      b = Math.min(H, y + plank - 0.003),
      row = (x0, x1) => P.push(board(x0, x1, a, b, Z0 - 0.03, Z0, DARK)),
      pane = b > WIN[2] - 0.04 && a < WIN[3] + 0.04,
      way = a < DOOR[2] + 0.02
    row(X0, pane ? WIN[0] : way ? DOOR[0] : X1)
    if (pane) row(WIN[1], way ? DOOR[0] : X1)
    if (way) row(DOOR[1], X1)
    P.push(board(X0 - 0.03, X0, a, b, Z0, Z1, DARK), board(X1, X1 + 0.03, a, b, Z0, Z1, DARK))
  }
  // what one would see through the gaps between the boards
  for (const q of [
    [X0 - 0.06, X0 - 0.031, 0, H, Z0, Z1],
    [X1 + 0.031, X1 + 0.06, 0, H, Z0, Z1],
    [X0, WIN[0], 0, H, Z0 - 0.06, Z0 - 0.031],
    [WIN[0], WIN[1], 0, WIN[2], Z0 - 0.06, Z0 - 0.031],
    [WIN[0], WIN[1], WIN[3], H, Z0 - 0.06, Z0 - 0.031],
    [WIN[1], DOOR[0], 0, H, Z0 - 0.06, Z0 - 0.031],
    [DOOR[0], DOOR[1], DOOR[2] + 0.02, H, Z0 - 0.06, Z0 - 0.031],
    [DOOR[1], X1, 0, H, Z0 - 0.06, Z0 - 0.031],
    [X0 - 0.1, X1 + 0.1, H + 0.02, H + 0.06, Z0 - 0.1, Z1 + 0.1],
    [X0, X1, 0, H, Z1, Z1 + 0.03]
  ])
    P.push(board(...q, BLACK))
  // ceiling boards run towards the benches, with a few small lamps between them
  for (let x = X0; x < X1; x += plank)
    P.push(board(x + 0.003, x + plank - 0.003, H, H + 0.02, Z0, Z1, [0.15, 0.108, 0.082]))
  for (const [x, z] of SPOTS)
    P.push(
      mark(new T.CylinderGeometry(0.026, 0.026, 0.006, 14).translate(x, H - 0.003, z), [1, 0.74, 0.46], GLOW, 3),
      mark(new T.TorusGeometry(0.033, 0.007, 6, 18).rotateX(Math.PI / 2).translate(x, H - 0.004, z), BLACK, IRON)
    )
  // frame and deep sill of the window
  const [a, b, c, d] = WIN,
    F = [0.3, 0.19, 0.12]
  P.push(
    board(a - 0.08, b + 0.08, c - 0.08, c, Z0 - 0.02, Z0 + 0.05, F),
    board(a - 0.08, b + 0.08, d, d + 0.07, Z0 - 0.02, Z0 + 0.022, F),
    board(a - 0.08, a, c, d, Z0 - 0.02, Z0 + 0.022, F),
    board(b, b + 0.08, c, d, Z0 - 0.02, Z0 + 0.022, F),
    board(a, b, c, c + 0.012, Z0 - 0.16, Z0, F),
    board(a, b, d - 0.012, d, Z0 - 0.16, Z0, F),
    board(a, a + 0.012, c, d, Z0 - 0.16, Z0, F),
    board(b - 0.012, b, c, d, Z0 - 0.16, Z0, F)
  )
  // frame of the door
  const [e, f, g] = DOOR
  P.push(
    board(e - 0.07, e, 0, g + 0.07, Z0 - 0.12, Z0 + 0.02, F),
    board(f, f + 0.07, 0, g + 0.07, Z0 - 0.12, Z0 + 0.02, F),
    board(e, f, g, g + 0.07, Z0 - 0.12, Z0 + 0.02, F)
  )
  // floor: dark slate, and a grating of wood where one walks
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 10; j++) {
      const x = X0 + i * 0.6,
        z = Z0 + j * 0.6
      P.push(board(x, x + 0.594, -0.02, 0, z, z + 0.594, [0.075, 0.08, 0.085], TILE))
    }
  P.push(board(X0, X1, -0.04, -0.021, Z0, Z1, [0.02, 0.02, 0.02], TILE))
  for (let i = 0; i < 9; i++) {
    const x = -1.12 + i * 0.112
    P.push(board(x, x + 0.084, 0.03, 0.055, -2.45, 0.3, ALDER))
  }
  for (const z of [-2.3, -1.45, -0.6, 0.15]) P.push(board(-1.12, -0.14, 0, 0.03, z, z + 0.05, ALDER))
  // benches: three steps behind the player, two along the left wall, wide boards with gaps on dark fronts, and a line of light under each edge
  const strip = (...a) => P.push(board(...a, [1, 0.52, 0.2], GLOW, 2))
  SEATS.forEach(({ top }, n) => {
    const z = 0.5 + n * 0.62,
      x0 = n ? X0 : -1.4,
      w = n === 2 ? 0.295 : 0.15
    for (let i = 0; i < 4; i++)
      P.push(board(x0, X1, top - 0.036, top, z + i * (w + 0.005), z + i * (w + 0.005) + w - 0.008, ALDER))
    P.push(board(x0, X1, top - 0.13, top - 0.045, z + 0.02, z + 0.05, TIMBER))
    P.push(board(x0, X1, n ? top - 0.42 : 0, top - 0.13, z + 0.06, z + 0.08, BLACK))
    strip(x0, X1, top - 0.142, top - 0.131, z + 0.028, z + 0.042)
  })
  for (const [n, top] of [0.42, 0.84].entries()) {
    const x = -1.4 - n * 0.6,
      z1 = n ? 1.12 : 0.5
    for (let i = 0; i < 4; i++)
      P.push(board(x - 0.145 - i * 0.15, x - i * 0.15, top - 0.036, top, Z0 + 0.02, z1, ALDER))
    P.push(board(x - 0.05, x - 0.02, top - 0.13, top - 0.045, Z0 + 0.02, z1, TIMBER))
    P.push(board(x - 0.08, x - 0.06, n ? 0.42 : 0, top - 0.13, Z0 + 0.02, z1, BLACK))
    strip(x - 0.042, x - 0.028, top - 0.142, top - 0.131, Z0 + 0.02, z1)
  }
  // leaning boards above the upper benches
  for (const y of [1.24, 1.42]) P.push(board(X0, X0 + 0.035, y, y + 0.1, Z0 + 0.1, 1.1, ALDER))
  // everybody sits on a cloth of their own
  for (const { x, z, top, yaw } of Object.values(PLACES))
    P.push(
      mark(
        new T.BoxGeometry(0.46, 0.011, 0.5).rotateY(yaw + 0.06).translate(x, top + 0.006, z),
        [0.6, 0.57, 0.5].map((v) => v * (0.8 + 0.4 * rnd(z))),
        CLOTH
      )
    )
  // thermometer: a small round dial
  P.push(
    mark(
      new T.CylinderGeometry(0.095, 0.095, 0.025, 28).rotateX(Math.PI / 2).translate(0.62 + 1.55, 1.75, Z0 + 0.014),
      ALDER,
      WOOD
    ),
    mark(
      new T.CylinderGeometry(0.075, 0.075, 0.005, 28).rotateX(Math.PI / 2).translate(0.62 + 1.55, 1.75, Z0 + 0.03),
      [0.62, 0.57, 0.48],
      CLOTH
    )
  )
  return P
}

function stove() {
  const P = [],
    [x, , z] = STOVE,
    [A, B] = HALF,
    I = [0.05, 0.047, 0.045],
    K = [0.1, 0.072, 0.062],
    b = (...a) => P.push(board(...a, I, IRON))
  // the wall of dark brick
  P.push(board(x - 0.68, x + 0.7, 0, H, BRICKS - 0.16, BRICKS, K, BRICK))
  // a fire box of brick with a small glass, a cage of flat iron full of stones on it
  P.push(board(x - A - 0.03, x + A + 0.03, 0, 0.44, z - B, z + B + 0.02, K, BRICK))
  b(x - A - 0.05, x + A + 0.05, 0.44, 0.475, z - B, z + B + 0.04)
  for (const [u, v] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ])
    b(x + u * A - 0.02, x + u * A + 0.02, 0.47, 0.98, z + v * B - 0.02, z + v * B + 0.02)
  for (let i = 0; i <= 4; i++) {
    const y = 0.5 + i * 0.115
    b(x - A, x + A, y, y + 0.016, z + B, z + B + 0.01)
    b(x - A - 0.01, x - A, y, y + 0.016, z - B, z + B)
    b(x + A, x + A + 0.01, y, y + 0.016, z - B, z + B)
  }
  P.push(board(x - 0.2, x + 0.2, 0.12, 0.34, z + B + 0.02, z + B + 0.026, [1, 0.36, 0.07], GLOW, 1))
  for (const q of [
    [x - 0.24, x + 0.24, 0.34, 0.38],
    [x - 0.24, x + 0.24, 0.08, 0.12],
    [x - 0.24, x - 0.2, 0.08, 0.38],
    [x + 0.2, x + 0.24, 0.08, 0.38]
  ])
    b(...q, z + B + 0.02, z + B + 0.045)
  // what glows between the stones
  P.push(board(x - A + 0.1, x + A - 0.1, 0.47, 0.9, z - B + 0.1, z + B - 0.1, [1, 0.3, 0.05], GLOW, 0))
  let s = 1
  // the sides one can see, in rows
  for (let y = 0.55; y < 0.96; y += 0.125)
    for (const [n, f] of [
      [8, (q) => [q * (A - 0.07), B - 0.075]],
      [7, (q) => [-A + 0.075, q * (B - 0.07)]],
      [7, (q) => [A - 0.075, q * (B - 0.07)]]
    ])
      for (let i = 0; i < n; i++) {
        const [u, v] = f(((i + 0.5) / n) * 2 - 1 + (rnd(s) - 0.5) * 0.08)
        P.push(stone(x + u, y + (rnd(s + 0.6) - 0.5) * 0.05, z + v, 0.083 + 0.035 * rnd(s + 0.8), s++, 0.5))
      }
  // and the heap: big broken slabs
  for (let i = 0; i < 64; i++) {
    const r = Math.sqrt((i + 0.5) / 64),
      a = i * 2.4,
      u = r * Math.cos(a) * (A - 0.04),
      v = r * Math.sin(a) * (B - 0.03)
    P.push(
      stone(
        x + u,
        HEAP - 0.075 - (u * u + v * v) * BULGE + 0.06 * rnd(s + 0.5),
        z + v,
        0.082 + 0.055 * rnd(s + 0.2),
        s++,
        1
      )
    )
  }
  // a heavy rail of timber keeps the knees away
  const l = x - 0.8,
    r = x + 0.92
  for (const y of [0.46, 0.76])
    P.push(
      board(l, r, y, y + 0.1, RAIL - 0.035, RAIL + 0.035, TIMBER),
      board(l, l + 0.07, y, y + 0.1, BRICKS, RAIL, TIMBER)
    )
  for (const [u, v] of [
    [l - 0.01, RAIL],
    [r - 0.04, RAIL],
    [(l + r) / 2, RAIL],
    [l - 0.01, BRICKS + 0.1]
  ])
    P.push(board(u - 0.005, u + 0.085, 0, 0.9, v - 0.045, v + 0.045, [0.36, 0.23, 0.135]))
  return P
}

function pail() {
  const P = [],
    [x, y, z] = PAIL,
    n = 18
  // a small stool, and a pail of staves with two hoops
  P.push(board(x - 0.21, x + 0.21, y - 0.28, y - 0.245, z - 0.19, z + 0.19, ALDER))
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ])
    P.push(
      board(x + a * 0.17 - 0.02, x + a * 0.17 + 0.02, 0, y - 0.28, z + b * 0.15 - 0.02, z + b * 0.15 + 0.02, ALDER)
    )
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI,
      g = board(-0.0305, 0.0305, -0.245, i % 9 === 4 ? 0.13 : 0.03, -0.009, 0.009, i % 2 ? SPRUCE : [0.68, 0.46, 0.27])
    P.push(g.rotateX(0.07).translate(0, 0, 0.168).rotateY(a).translate(x, y, z))
  }
  for (const q of [-0.19, -0.04])
    P.push(
      mark(
        new T.CylinderGeometry(0.177 + q * 0.07, 0.176 + q * 0.07, 0.022, 36, 1, true).translate(x, y + q, z),
        [0.5, 0.36, 0.17],
        IRON
      )
    )
  P.push(
    mark(new T.CircleGeometry(0.158, 28).rotateX(-Math.PI / 2).translate(x, y - 0.035, z), [0.05, 0.05, 0.045], WATER)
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
  // dark where the hand lies on it: its shadow
  const { position, color } = P.at(-1).attributes
  for (let i = 0; i < position.count; i++) {
    const k = 1 - 0.6 * Math.exp(-((position.getZ(i) / 0.05) ** 4))
    color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k)
  }
  return P
}

const VERT = `uniform mat4 uRoom; attribute vec2 aK; varying vec3 vP,vN,vC; varying vec2 vU,vK;
void main(){ vU=uv; vK=aK; vC=color; vec4 p=vec4(position,1.); vec3 n=normal;
  #ifdef USE_INSTANCING
  p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
  #endif
  vP=(uRoom*modelMatrix*p).xyz; vN=mat3(uRoom)*mat3(modelMatrix)*n; gl_Position=projectionMatrix*viewMatrix*modelMatrix*p; }`
// the bather's arm: the same lights, on bones
const SKIN_V = `uniform mat4 uRoom; varying vec3 vP,vN; varying vec2 vU;
#include <common>
#include <skinning_pars_vertex>
void main(){ vU=uv; vec3 objectNormal=normal,transformed=position;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 w=modelMatrix*vec4(transformed,1.); vP=(uRoom*w).xyz; vN=mat3(uRoom)*mat3(modelMatrix)*objectNormal; gl_Position=projectionMatrix*viewMatrix*w; }`
// The lights of the room: the lamp in the corner, the glow of the stones and the fire, the window, and steam that carries light.
const LIGHT = `uniform float uK,uHot,uT,uFog,uDoor,uWetS; uniform vec3 uSky,uEye;
const vec3 LAMP=vec3(-1.15,${H - 0.08},-1.2), BACK=vec3(.9,2.45,2.2), HEAPP=vec3(${STOVE[0]},${HEAP + 0.05},${STOVE[2]}), FIRE=vec3(${STOVE[0]},.24,${STOVE[2] + HALF[1] + 0.12}), PANE=vec3(${(WIN[0] + WIN[1]) / 2},${(WIN[2] + WIN[3]) / 2},${Z0 + 0.05});
float soft(vec3 r,vec3 n,float s){ float d=dot(r,r); return max(0.,dot(n,r)/sqrt(d+.02)*.82+.18)/(s+d); }
// a small lamp in the ceiling throws its light down
float spot(vec3 l,vec3 p,vec3 n){ vec3 r=l-p; return smoothstep(.30,.93,r.y/length(r))*soft(r,n,.3); }
vec3 light(vec3 p,vec3 n){
  float fl=.9+.1*sin(uT*9.)*sin(uT*5.3+1.);
  vec3 L=vec3(.085,.062,.045)*(.7+.3*n.y);
  L+=vec3(1.,.66,.37)*(1.5*spot(LAMP,p,n)+1.5*spot(vec3(-1.15,2.67,.9),p,n)+2.5*spot(vec3(1.2,2.67,-1.2),p,n)+.9*spot(vec3(2.75,2.67,-1.9),p,n));
  // a lamp behind the benches, which one never sees
  L+=vec3(1.,.68,.4)*1.05*soft(BACK-p,n,.5);
  L+=vec3(1.,.30,.08)*(.06+.42*uHot)*soft(HEAPP+vec3(0.,.1,0.)-p,n,.12);
  L+=vec3(1.,.33,.08)*.42*fl*soft(FIRE-p,n,.05)*step(0.,p.z-FIRE.z+.11);
  // the window is wide, its light falls down and into the room
  vec3 w=PANE-p; w.x=sign(w.x)*max(0.,abs(w.x)-1.2); w.y=sign(w.y)*max(0.,abs(w.y)-.42); L+=uSky*1.55*soft(w,n,.5)*smoothstep(-.1,.5,p.z+${(-Z0).toFixed(2)}+.12);
  // the door: cool light of the passage
  L+=uDoor*vec3(.75,.85,.95)*1.15*soft(vec3(${((DOOR[0] + DOOR[1]) / 2).toFixed(2)},1.2,${Z0})-p,n,.5);
  // the lamps in the fronts of the benches light the step below them
  L+=vec3(1.,.55,.24)*(.050*soft(vec3(-1.36,.27,clamp(p.z,${Z0}+.2,.45))-p,n,.025)+.050*soft(vec3(-1.96,.69,clamp(p.z,${Z0}+.2,1.1))-p,n,.02)+.045*soft(vec3(clamp(p.x,-1.3,${X1}),.27,.47)-p,n,.025)+.045*soft(vec3(p.x,.69,1.1)-p,n,.02)*step(1.,p.z+.55));
  // corners
  float c=min(min(p.x+${-X0},${X1}-p.x),min(${H}-p.y,p.z+${(-Z0).toFixed(2)}));
  return L*mix(.6,1.,smoothstep(0.,.35,c));
}
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float no(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y); }`
// water on a wall: where it hit, and how it runs down
const WASH = `float wash(){ vec2 d=vP.xy-uWall.xy; float w=smoothstep(.60,.34,length(d*vec2(.9,1.25))+.30*no(vP.xy*9.)),dr=step(d.y,0.)*smoothstep(.40,.2,abs(d.x))*smoothstep(.42,.6,no(vec2(vP.x*27.,3.)))*smoothstep(uWall.w+.06,uWall.w-.02,-d.y); return min(1.,uWall.z*1.35)*max(w,.95*dr); }`
const FRAG = `varying vec3 vP,vN,vC; varying vec2 vU,vK; uniform sampler2D tC,tNm; uniform vec3 uSpl,uFlo; uniform vec4 uWall,uWho[6]; uniform float uAt;
${LIGHT}
${WASH}
// water that missed the stones lies on the floor
float pool(){ return uFlo.z*smoothstep(.40,.16,length(vP.xz-uFlo.xy)+.2*no(vP.xz*8.)); }
void main(){ vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.),v=normalize(uEye-vP),c=vC,em=vec3(0.); float k=floor(vK.x+.5),gl=.05,pw=12.;
  if(k<.5){ vec3 t=texture2D(tC,vU).rgb; float g=dot(t,vec3(.4,.4,.2)); vec3 m=texture2D(tNm,vU).rgb*2.-1.;
    // fresh spruce from the picture of old timber: its fibres and knots, not its grey
    g=pow(clamp(g*3.1,0.,1.6),.55); c*=mix(vec3(.55,.40,.28),vec3(1.06,1.02,.96),clamp(g,0.,1.15)); vec3 a=abs(n.y)>.5?vec3(1.,0.,0.):vec3(0.,1.,0.); n=normalize(n+(a*m.x+cross(n,a)*m.y)*.35);
    // wet where it was splashed, darker low down
    gl=.10+.35*uWetS*smoothstep(.55,.8,no(vP.xz*3.)); pw=26.; if(n.y>.5){ float q=pool(); c*=1.-.5*q; gl+=.5*q; } if(uAt<-2.&&abs(vN.z)>.5&&vP.z<-2.7){ float w=wash(); c*=1.-.6*w; gl+=.5*w; } }
  else if(k<1.5){ float q=no(vP.xy*31.+vP.z*17.)*.6+no(vP.zy*74.)*.4; c*=.5+.95*q; n=normalize(n+(vec3(no(vP.xz*58.+vP.y*31.),no(vP.zy*52.-vP.x*27.),no(vP.yx*55.+vP.z*29.))-.5)*.55);
    float d=length(vP.xz-HEAPP.xz-uSpl.xy), wet=uSpl.z*smoothstep(.34,.05,d+.12*q)*vK.y; c*=1.-.62*wet; gl=.07+.8*wet; pw=38.;
    // stones glow where they lie deep and dry
    float low=smoothstep(.07,-.10,vP.y-(${(HEAP - 0.03).toFixed(2)}-dot(vP.xz-HEAPP.xz,vP.xz-HEAPP.xz)*${BULGE})),pu=.85+.15*sin(uT*1.3+q*9.); em=vec3(1.,.19,.03)*pow(low,1.3)*uHot*uHot*(1.-wet)*pu*.9*(.2+.8*smoothstep(.45,-.5,n.y))*smoothstep(.25,.75,q+.2); }
  else if(k<2.5){ gl=.35+vK.y*.5; pw=30.; }
  else if(k<3.5){ c*=.8+.4*no(vP.xz*9.); gl=.28*(.4+.6*no(vP.xz*2.3)); pw=46.; float q=pool(); c*=1.-.5*q; gl+=.7*q; }
  else if(k<4.5){ float f=no(vP.xy*vec2(13.,8.)-vec2(0.,uT*2.1)); em=vC*(vK.y<.5?.25+1.6*uHot*uHot:vK.y<1.5?.12+2.4*pow(f,3.)*smoothstep(.36,.14,vP.y):vK.y<2.5?1.15:vK.y<3.5?2.6:1.05*(.45+.3*vP.y)); c*=.02; }
  else if(k<5.5){ vec2 b=(abs(n.x)>.5?vP.zy:abs(n.y)>.5?vP.xz:vP.xy)*vec2(3.9,12.6); float row=floor(b.y); b.x+=.5*mod(row,2.)+.07*h2(vec2(row,2.)); vec2 f=fract(b),i=floor(b); float e=min(min(f.x,1.-f.x)*.256,min(f.y,1.-f.y)*.079),br=smoothstep(.003,.009,e+.004*no(vP.xy*55.+vP.z*40.)),q=no(vP.xy*41.+vP.z*23.);
    c=mix(vec3(.030,.028,.026),c*(.5+1.05*h2(i))*(.7+.6*q),br); n=normalize(n+vec3(q-.5,no(vP.yx*47.+vP.z*19.)-.5,0.)*.28);
    // thrown too far: the wall is wet and it runs down
    float w=wash()*step(-2.,uAt); c*=1.-.84*w; n=normalize(mix(n,normalize(vN),.55*w)); gl=.05+.75*w; pw=12.+26.*w; }
  else if(k<6.5){ n=normalize(n+vec3(no(vP.xz*17.+uT*.8)-.5,0.,no(vP.zx*17.-uT*.7)-.5)*.07); gl=1.; pw=60.; }
  else { c*=.9+.2*no(vU*90.); }
  // whoever sits there keeps the light from the boards
  float oc=1.; for(int i=0;i<6;i++){ vec3 q=vP-uWho[i].xyz; oc*=1.-.62*uWho[i].w*exp(-dot(q,q)*9.); }
  vec3 L=light(vP,n)*oc, o=c*L*1.35;
  // what the glossy things see: lamp, stones and window
  vec3 S=vec3(0.),r=reflect(-v,n),q; 
  q=normalize(LAMP-vP); S+=vec3(1.,.58,.27)*pow(max(0.,dot(r,q)),pw)*2.; q=normalize(HEAPP-vP); S+=vec3(1.,.27,.06)*uHot*pow(max(0.,dot(r,q)),pw*.6); q=normalize(PANE-vP); S+=uSky*1.5*pow(max(0.,dot(r,q)),pw*.5);
  float F=.25+.75*pow(1.-max(0.,dot(n,v)),4.); o+=S*gl*F*(k==2.?c*6.:k==6.?vec3(.62,.60,.42):vec3(1.)); o+=em;
  // the air itself: thicker under the ceiling
  float dist=length(uEye-vP),h=uFog*(.10+.55*smoothstep(1.1,2.4,vP.y)); o=mix(o,vec3(.42,.27,.17)*(.55+uSky*.3),1.-exp(-dist*h*.55));
  gl_FragColor=vec4(o*uK,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
// Skin in the heat: light goes a little way in and comes out red, and a film of sweat with single drops catches the lamp and the stones.
const SKIN_F = `varying vec3 vP,vN; varying vec2 vU; uniform sampler2D tS,tSn; uniform vec3 uTint;
${LIGHT}
void main(){ vec3 n0=normalize(vN)*(gl_FrontFacing?1.:-1.),v=normalize(uEye-vP),c=texture2D(tS,vU).rgb,m=texture2D(tSn,vU).rgb*2.-1.;
  #ifdef HAIR
  if(texture2D(tS,vU).a<.42) discard;
  #endif
  vec3 dx=dFdx(vP),dy=dFdy(vP); vec2 ux=dFdx(vU),uy=dFdy(vU); vec3 t=cross(dy,n0)*ux.x+cross(n0,dx)*uy.x,b=cross(dy,n0)*ux.y+cross(n0,dx)*uy.y; float s=inversesqrt(max(dot(t,t),dot(b,b))+1e-12);
  vec3 n=normalize(t*s*m.x-b*s*m.y+n0*max(.2,m.z));
  float wet=smoothstep(.05,.6,uFog+uWetS*.5); vec2 g=vU*vec2(150.,84.),i=floor(g),f=fract(g)-.5; float h=h2(i),r=.16+.24*h; vec2 e=f-(vec2(h2(i+3.),h2(i+7.))-.5)*.4; float d=smoothstep(r,r*.4,length(e))*step(.72-.25*wet,h)*wet;
  vec3 nd=normalize(n+(t*e.x-b*e.y)*s*d*1.6);
  vec3 c0=c; c*=uTint*mix(vec3(1.),vec3(1.06,.91,.88),uFog);
  vec3 L=light(vP,n),W=light(vP,normalize(n0+v*.6)); vec3 o=c*(L*1.25+W*vec3(.50,.27,.17)+vec3(.030,.024,.020));
  vec3 S=vec3(0.),q; float F=.05+.95*pow(1.-max(0.,dot(n,v)),5.),bare=.18+.82*smoothstep(1.12,1.4,c0.r/(c0.g+.004));
  for(int k=0;k<2;k++){ vec3 rr=reflect(-v,k==0?n:nd); float pw=k==0?13.:70.,a=k==0?(.22+.38*wet)*(.55+.9*no(vU*vec2(420.,240.))):(.35*wet+3.*d);
    q=normalize(LAMP-vP); S+=vec3(1.,.66,.36)*a*pow(max(0.,dot(rr,q)),pw); q=normalize(HEAPP-vP); S+=vec3(1.,.3,.08)*uHot*a*.6*pow(max(0.,dot(rr,q)),pw*.6); q=normalize(PANE-vP); S+=uSky*1.2*a*pow(max(0.,dot(rr,q)),pw*.5); q=normalize(BACK-vP); S+=vec3(1.,.68,.4)*a*.35*pow(max(0.,dot(rr,q)),pw); }
  o+=S*(.22+F)*bare; float dist=length(uEye-vP),hz=uFog*(.10+.55*smoothstep(1.1,2.4,vP.y)); o=mix(o,vec3(.42,.27,.17)*(.55+uSky*.3),1.-exp(-dist*hz*.55));
  gl_FragColor=vec4(o*uK,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
// Water on its way from the ladle to the stones: a thin sheet that tears, seen mostly by the light it bends.
const SHEET_V = `uniform mat4 uRoom; attribute float aA; varying vec3 vP,vN; varying vec2 vU; varying float vA;
void main(){ vU=uv; vA=aA; vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`
const SHEET_F = `varying vec3 vP,vN; varying vec2 vU; varying float vA; uniform float uRun;
${LIGHT}
void main(){ vec3 v=normalize(uEye-vP); vec2 q=vec2(vU.x*3.2,vU.y*5.-uRun*2.); float a=no(q*2.+3.),b=no(q*5.3-7.); vec3 n=normalize(normalize(vN)*(dot(vN,v)<0.?-1.:1.)+vec3(a-.5,b-.5,a-b)*1.5),r=reflect(-v,n);
  float edge=abs(vU.x*2.-1.),hole=smoothstep(.30,.52,a*.62+b*.38+.34*(1.-edge)-.34*(1.-vA)),A=vA*hole*smoothstep(1.,.72,edge+.25*b);
  vec3 S=vec3(1.,.70,.42)*2.6*pow(max(0.,dot(r,normalize(LAMP-vP))),9.)+vec3(1.,.36,.10)*1.5*(.3+uHot)*pow(max(0.,dot(r,normalize(HEAPP-vP))),3.)+uSky*2.2*pow(max(0.,dot(r,normalize(PANE-vP))),7.)+vec3(1.,.7,.4)*pow(max(0.,dot(r,normalize(BACK-vP))),12.);
  float F=pow(1.-abs(dot(n,v)),2.); vec3 o=light(vP,n)*(.20+.5*F)+S; gl_FragColor=vec4(o*uK,A*clamp(.25+.5*F+dot(S,vec3(.45)),0.,.95));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
// The window: the real harbour as it is at this hour (tView, drawn by game.js from the quay), far away behind a pane with steam on it
// and drops that run down and bend the picture.
const PANE_F = `varying vec3 vP,vN,vC; varying vec2 vU,vK; uniform sampler2D tView; uniform mat4 uVP; uniform float uOut,uAt; uniform vec3 uSee; uniform vec4 uWall;
${LIGHT}
${WASH}
vec3 far(vec2 u,float b){ vec3 c=texture2D(tView,u).rgb; if(b>.0004) c=(c+texture2D(tView,u+vec2(b,b*.6)).rgb+texture2D(tView,u+vec2(-b*.7,b)).rgb+texture2D(tView,u+vec2(-b,-b*.8)).rgb+texture2D(tView,u+vec2(b*.8,-b)).rgb)*.2; return c; }
void main(){ vec3 d=normalize(vP-uSee); vec2 u=vU;
  vec2 g=u*vec2(54.,20.),i=floor(g),f=fract(g)-.5; float s=h2(i); vec2 e=f-(vec2(h2(i+3.),h2(i+7.))-.5)*.5; float r=.09+.20*s*s, drop=smoothstep(r,r*.55,length(e*vec2(1.,.85)))*step(.66,s);
  float tr=fract(u.x*17.+.3),tid=floor(u.x*17.+.3),ty=fract(u.y*.7-uT*.035*(1.+h2(vec2(tid,1.)))+h2(vec2(tid,2.))); float str=smoothstep(.05,.0,abs(tr-.5+.05*sin(u.y*23.+tid)))*smoothstep(.0,.05,ty)*smoothstep(.5,.06,ty)*step(.62,h2(vec2(tid,4.))); drop=max(drop,str*.9);
  // steam settles at the edges first, and everywhere when there is much of it
  float rim=smoothstep(.16,.0,min(min(u.x,1.-u.x)*2.6,min(u.y,1.-u.y))+.05*no(u*vec2(40.,16.))),mist=clamp(.02+.34*uFog*(1.15-.6*u.y)+.38*rim,0.,.86)*(1.-drop*.9);
  // a ladle of water on the glass: it takes the steam off and bends what one sees
  float wa=wash()*step(uAt,-2.); vec2 be=(vec2(no(vP.xy*vec2(19.,6.)+vec2(0.,uT*1.7)),no(vP.yx*vec2(11.,17.)+vec2(uT*1.2,4.)))-.5)*wa; mist*=1.-.9*wa;
  vec4 q=uVP*vec4(d+vec3(-e*drop*.16+be*.22,0.),0.); vec3 c=far(clamp(q.xy/q.w*.5+.5,.002,.998),mist*.010)*uOut;
  c=mix(c,uSky*uK*.55+vec3(.05,.032,.02)*uK,mist*.8); c*=1.+.22*drop*(e.y+.25)+.9*be.y;
  // the warm room mirrors itself a little
  c+=vec3(1.,.58,.27)*.035*uK*(.4+.6*no(vP.xy*vec2(1.4,2.)));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const PUFF_V = `attribute vec4 aP; attribute vec3 aQ; varying vec2 vU; varying vec3 vW; varying float vA,vS,vY;
void main(){ vU=position.xy; float a=aQ.y,c=cos(a),s=sin(a); vec4 w=modelMatrix*vec4(aP.xyz,1.); vec4 m=viewMatrix*w; float d=-m.z; m.xy+=mat2(c,s,-s,c)*position.xy*aP.w; m.z+=aP.w*.3; vW=aP.xyz; vS=aQ.z; vA=aQ.x*smoothstep(.15,.7,d); vY=cameraPosition.y+dot(viewMatrix[1].xyz,m.xyz); gl_Position=projectionMatrix*m; }`
const PUFF_F = `varying vec2 vU; varying vec3 vW; varying float vA,vS,vY; uniform vec3 uAir; uniform float uSea; ${LIGHT}
void main(){ float r=length(vU); if(r>1.) discard; float n=no(vU*2.1+vS*13.)*.6+no(vU*4.7-vS*7.)*.4; float a=vA*pow(1.-r,1.3)*smoothstep(.18,.85,n+.35*(1.-r));
  #ifdef ROOM
  vec3 o=light(vW,vec3(0.,.5,.3))*1.5+vec3(.15,.12,.095);
  #else
  a*=smoothstep(uSea,uSea+.16,vY); // thin towards the water or the boards, which would cut it off in a line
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
  u.uSky.value
    .copy(top)
    .lerp(rim, 0.5)
    .multiplyScalar(0.9 + 0.35 * snow)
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
export const COUNT = 190,
  DROPS = 70,
  LONG = 15, // rows of the sheet, each with WIDE points
  WIDE = 5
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
    uFlo: { value: col(0, 0, 0) }, // water on the floor: x, z and how wet
    uWall: { value: new T.Vector4() }, // and on a wall: x, y, how wet and how far it has run down
    uAt: { value: BRICKS }, // which wall: its z
    uWho: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
    tView: { value: null },
    uVP: { value: new T.Matrix4() },
    uSee: { value: col(0, 1.5, 1) }, // from where the window is looked through: the eye, but not too high up
    uOut: { value: 1 },
    tC: { value: load(timber) },
    tNm: { value: load(timberN) }
  }
  u.tC.value.colorSpace = T.SRGBColorSpace
  const mat = new T.ShaderMaterial({
      uniforms: u,
      vertexColors: true,
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: T.DoubleSide
    }),
    pane = new T.ShaderMaterial({
      uniforms: u,
      vertexColors: true,
      vertexShader: VERT,
      fragmentShader: PANE_F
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
  // the door turns on its right edge, out of the room
  const door = new T.Group()
  {
    const P = [],
      w = DOOR[1] - DOOR[0] - 0.01,
      n = 6
    for (let i = 0; i < n; i++)
      P.push(board(-w + (i * w) / n + 0.002, -w + ((i + 1) * w) / n - 0.002, 0.03, DOOR[2] - 0.01, -0.04, 0, TIMBER))
    for (const y of [0.3, 1.5]) P.push(board(-w + 0.04, -0.04, y, y + 0.11, 0, 0.025, ALDER))
    P.push(board(-w + 0.05, -w + 0.09, 0.92, 1.2, 0.03, 0.065, [0.66, 0.46, 0.28]))
    door.add(mesh(P))
    door.position.set(DOOR[1] - 0.005, 0, Z0 - 0.04)
    // the light passage behind it
    const L = [0.62, 0.68, 0.72],
      [a, b] = [DOOR[0] - 1.2, DOOR[1] + 0.5],
      back = mesh([
        board(a, b, 0, 2.6, Z0 - 1.9, Z0 - 1.86, L, GLOW, 4),
        board(a - 0.04, a, 0, 2.6, Z0 - 1.9, Z0 - 0.1, [0.5, 0.55, 0.58], GLOW, 4),
        board(b, b + 0.04, 0, 2.6, Z0 - 1.9, Z0 - 0.1, [0.5, 0.55, 0.58], GLOW, 4),
        board(a, b, 2.3, 2.34, Z0 - 1.9, Z0 - 0.1, [0.5, 0.55, 0.58], GLOW, 4),
        board(a, b, -0.03, -0.005, Z0 - 1.9, Z0 - 0.06, [0.5, 0.5, 0.48], GLOW, 4)
      ])
    back.visible = false
    door.userData.back = back
    g.add(door, back)
  }
  // the ladle; the hand that holds it comes from hands.js
  const tool = new T.Group(),
    drop = mesh([
      mark(new T.CircleGeometry(0.056, 24).rotateX(-Math.PI / 2).translate(0, 0, -REACH), [0.06, 0.06, 0.055], WATER)
    ])
  tool.add(mesh(ladle()), drop)
  tool.userData.water = drop
  // steam, the drops that fly from the ladle and jump off the stones, and the sheet of water between them
  const steam = puffs(COUNT, u, true)
  steam.layers.set(LAYER)
  const spray = new T.InstancedMesh(mark(new T.IcosahedronGeometry(1, 1), [0.62, 0.55, 0.47], WATER), mat, DROPS)
  spray.layers.set(LAYER)
  spray.frustumCulled = false
  spray.visible = false
  const sg = new T.PlaneGeometry(1, 1, WIDE - 1, LONG - 1)
  sg.setAttribute('aA', new T.BufferAttribute(new Float32Array(WIDE * LONG), 1))
  const sheet = new T.Mesh(
    sg,
    new T.ShaderMaterial({
      uniforms: { ...u, uRun: { value: 0 } },
      vertexShader: SHEET_V,
      fragmentShader: SHEET_F,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide
    })
  )
  sheet.material.userData.once = true
  sheet.layers.set(LAYER)
  sheet.frustumCulled = false
  sheet.visible = false
  sheet.renderOrder = 5
  g.add(walls, win, tool, steam, spray, sheet)
  return {
    g,
    u,
    tool,
    door,
    steam,
    spray,
    sheet,
    outside: (...a) => outside(u, ...a),
    /** skin under the lights of this room. hair: the picture has cut-out parts */
    skin: (m, tint = [1.24, 1.44, 1.5], hair = false) =>
      new T.ShaderMaterial({
        uniforms: { ...u, tS: { value: m.map }, tSn: { value: m.normalMap }, uTint: { value: col(...tint) } },
        defines: hair ? { HAIR: 1 } : {},
        side: hair ? T.DoubleSide : T.FrontSide,
        vertexShader: SKIN_V,
        fragmentShader: SKIN_F
      })
  }
}
