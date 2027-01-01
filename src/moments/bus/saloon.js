// What stands still in the bus, for physics.js: floor, roof, walls, windows that can break, seats, poles, and the street outside.
// The numbers are those of the model in seatview.js (bus). Axes of the bus: x to the right, y up from the road, -z ahead.
const { abs, min, max, sqrt, floor } = Math
export const FLOOR = 0.36,
  ROOF = 2.58,
  SIDE = 1.17,
  FRONT = -6.72,
  REAR = 6.45
const LOW = 1.21,
  HIGH = 2.28
// the windows: [side, z from, z to, y from, y to, joules until it breaks, kind]. side: -1 left, 1 right, 0 front, 2 rear
const side = (s, l, o = {}) =>
  l.slice(1).map((z, i) => ({ s, a: l[i] + 0.05, b: z - 0.05, y0: LOW, y1: HIGH, hold: 200, name: 'window', ...o[i] }))
export const windows = () =>
  [
    ...side(-1, [-6.2, -4.75, -3.2, -1.6, 0, 1.6, 3.2, 4.8, 6.4]),
    ...side(1, [-6.55, -5.42, -3.9, -2.5, -1.05, 0.35, 1.9, 3.4, 4.9, 6.4], {
      0: { y0: FLOOR + 0.02, y1: 2.32, hold: 700, name: 'door' },
      4: { y0: FLOOR + 0.02, y1: 2.32, hold: 700, name: 'door' }
    }),
    { s: 0, a: -1.12, b: 1.12, y0: 1.08, y1: 2.42, hold: 620, name: 'screen' },
    { s: 2, a: -1.14, b: 1.14, y0: 1.38, y1: 2.3, hold: 340, name: 'rear' }
  ].map((w, i) => ({ ...w, i, hurt: 0, open: false }))

// boxes: [x0, x1, y0, y1, z0, z1, kind]
const SEATS = [
  ...[3.6, 4.4, 5.2].flatMap((d) => [
    [-0.76, d],
    [0.76, d]
  ]),
  ...[7.3, 8.1, 8.9, 9.7, 10.5, 11.3].flatMap((d) => [-0.76, 0.76].map((x) => [x, d]))
].filter(([x, d]) => !(x > 0 && d > 5.7 && d < 7.6))
export const BOXES = [
  ...SEATS.flatMap(([x, d]) => {
    const z = d - 7
    return [
      [x - 0.43, x + 0.43, 0.77, 0.875, z - 0.24, z + 0.2, 'seat'],
      [x - 0.43, x + 0.43, 0.82, 1.5, z + 0.16, z + 0.29, 'seat']
    ]
  }),
  [-1.2, 0, FLOOR, 1.68, -4.66, -4.58, 'panel'], // behind the driver
  [-0.03, 0.03, FLOOR, 1.25, -5.7, -4.65, 'panel'], // his half door
  [-1.2, 1.2, FLOOR, 1.06, -6.9, -6.2, 'panel'], // under the windscreen
  [-1.2, -0.05, FLOOR, 1.16, -6.2, -5.95, 'panel'], // his desk
  [-1.2, 1.2, FLOOR, 0.86, 5.4, 6.6, 'panel'] // over the engine
]
export const POLES = [
  [-0.38, -3.9],
  [0.38, -3.2],
  [-0.38, -1.4],
  [0.38, 0.6],
  [-0.38, 0.9],
  [0.38, 2.4],
  [-0.02, -4.62],
  [1.1, -6.1],
  [1.1, -5.86],
  [1.1, -0.47],
  [1.1, -0.23]
]
const Z0 = -7,
  CUT = 0.5,
  PIPE = 0.02

export class Saloon {
  constructor() {
    this.windows = windows()
    const n = Math.ceil((7 - Z0) / CUT)
    // what is near each half metre of the bus
    this.boxes = Array.from({ length: n }, (_, k) => {
      const a = Z0 + k * CUT - 0.16,
        b = a + CUT + 0.32
      return BOXES.filter((q) => q[5] > a && q[4] < b)
    })
    this.poles = Array.from({ length: n }, (_, k) => {
      const a = Z0 + k * CUT - 0.2,
        b = a + CUT + 0.4
      return POLES.filter((q) => q[1] > a && q[1] < b)
    })
  }
  mend() {
    for (const w of this.windows) {
      w.hurt = 0
      w.open = false
    }
  }
  /** the window at this place of a wall, or nothing. u: z on the sides, x at the front and the rear */
  at(s, u, y) {
    for (const w of this.windows) if (w.s === s && u > w.a && u < w.b && y > w.y0 && y < w.y1) return w
    return null
  }
  hit(W, i) {
    const { x, y, z, px, pz } = W,
      r = W.r[i]
    if (W.b[i].fly > 0) return // on the way out through a window
    // whoever is through a window is outside
    if (abs(px[i]) > SIDE || pz[i] < FRONT || pz[i] > REAR) return
    if (y[i] < FLOOR + r) W.rest(i, 0, 1, 0, FLOOR + r - y[i], 1, 'floor')
    else if (y[i] > ROOF - r) W.rest(i, 0, -1, 0, y[i] + r - ROOF, 0.5, 'roof')
    if (abs(x[i]) > SIDE - r) {
      const s = x[i] > 0 ? 1 : -1,
        w = this.at(s, z[i], y[i])
      if (!w?.open) W.rest(i, -s, 0, 0, abs(x[i]) + r - SIDE, 0.6, w || 'wall')
    }
    if (z[i] < FRONT + r) {
      const w = this.at(0, x[i], y[i])
      if (!w?.open) W.rest(i, 0, 0, 1, FRONT + r - z[i], 0.6, w || 'wall')
    } else if (z[i] > REAR - r) {
      const w = this.at(2, x[i], y[i])
      if (!w?.open) W.rest(i, 0, 0, -1, z[i] + r - REAR, 0.6, w || 'wall')
    }
    const k = max(0, min(this.boxes.length - 1, floor((z[i] - Z0) / CUT)))
    for (const q of this.boxes[k]) {
      const X = max(q[0], min(x[i], q[1])),
        Y = max(q[2], min(y[i], q[3])),
        Z = max(q[4], min(z[i], q[5])),
        dx = x[i] - X,
        dy = y[i] - Y,
        dz = z[i] - Z,
        d = dx * dx + dy * dy + dz * dz
      if (d >= r * r) continue
      if (d > 1e-10) {
        const l = sqrt(d)
        W.rest(i, dx / l, dy / l, dz / l, r - l, 1.1, q[6])
        continue
      }
      // its middle is inside: out on the shortest way, seen from where it came
      const a = [x[i] - q[0], q[1] - x[i], y[i] - q[2], q[3] - y[i], z[i] - q[4], q[5] - z[i]]
      let m = 0
      for (let n = 1; n < 6; n++) if (a[n] < a[m]) m = n
      const s = m & 1 ? 1 : -1
      W.rest(i, m < 2 ? s : 0, m > 1 && m < 4 ? s : 0, m > 3 ? s : 0, a[m] + r, 1.1, q[6])
    }
    for (const q of this.poles[k]) {
      const dx = x[i] - q[0],
        dz = z[i] - q[1],
        f = r + PIPE,
        d = dx * dx + dz * dz
      if (d >= f * f) continue
      const l = sqrt(d) || 1e-5
      W.rest(i, dx / l, 0, dz / l, f - l, 0.5, 'pole')
    }
  }
}

/** The street beside the bus, in the axes of the town. ground(x, z, y): how high it is there; a body may know it already, as b.g */
export class Street {
  constructor(ground) {
    this.ground = ground
    this.bus = null // { x, y, z, s, c }: the bus itself is a box that pushes whoever lies before it
  }
  hit(W, i) {
    const { x, y, z } = W,
      r = W.r[i],
      g = W.b[i].g ?? this.ground(x[i], z[i], y[i])
    if (y[i] < g + r) W.rest(i, 0, 1, 0, min(0.2, g + r - y[i]), 1.5, 'street')
    const q = this.bus
    if (!q) return
    const dx = x[i] - q.x,
      dz = z[i] - q.z,
      u = dx * q.c - dz * q.s,
      v = dx * q.s + dz * q.c,
      side = 1.3 + r - abs(u),
      front = v < 0 ? 6.95 + r + v : 6.6 + r - v
    if (side <= 0 || front <= 0 || y[i] > q.y + 3.1) return
    const k = min(0.08, side, front),
      U = side < front ? (u > 0 ? k : -k) : 0,
      V = side < front ? 0 : v > 0 ? k : -k
    x[i] += U * q.c + V * q.s
    z[i] += -U * q.s + V * q.c
  }
}
