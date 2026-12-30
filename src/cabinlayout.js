// The inside of the tram in numbers, shared by the drawing (cabin.js), the riding (tramride.js) and the builder of the model
// (tools/acquire/models/cabin.mjs). Metres in the space of each part as vehicles3d.js places it (t.r3[i].d.m, i = 0 front, 1 middle,
// 2 rear): -z is the direction of travel, +x is right, y = 0 is 4 cm above the rail. Angles are yaws like S.yaw: 0 looks forward, forward = (-sin a, -cos a).
export const FLOOR = 0.37,
  DOOR_T = 2,
  IN = 1.245,
  OUT = 1.325,
  CEIL = 2.62,
  SIT = 0.45,
  EYE_SIT = FLOOR + 1.2,
  EYE_STAND = FLOOR + 1.62,
  AISLE = 0.34
export const DOOR = { y0: 0.31, y1: 2.5, plug: 0.075, single: 0.96, double: 1.4 } // plug = how far the leaves come out before they slide
// where the parts meet: z = 0 of the end cars is z = -+JOIN.z of the middle one. half = free half width for a walker's centre, y = floor
export const JOIN = { z: 5.39, half: 0.42, y: FLOOR, wall: 0.21 }
const PI = Math.PI,
  r3 = (v) => Math.round(v * 1000) / 1000
// a row of two seats: side (-1 left, 1 right), z of the back rest, f = where it looks (-1 forward, 1 backward)
const row = (s, z, f) => ({ s, z, f }),
  fold = (s, z, up) => ({ s, z, up }) // fold = folding seat along the wall, centre z; up = folded away, nobody can sit there
const A = {
  rows: [-1, 1]
    .flatMap((s) => [row(s, -9.47, 1), row(s, -7.81, -1), row(s, -7.73, 1), row(s, -6.09, -1)])
    .concat([row(-1, -4.09, 1), row(-1, -2.49, -1), row(-1, -2.41, 1), row(-1, -0.83, -1), row(1, -0.83, -1)]),
  folds: [-3.66, -3.18, -2.7, -2.22].map((z, i) => fold(1, z, i > 1)),
  panels: [[1, -1.88]], // panel = partition with a red cushion, z
  doors: [
    [-10.21, DOOR.single],
    [-5.11, DOOR.double]
  ],
  z0: -10.75,
  z1: -JOIN.wall,
  zones: [
    [-0.98, -10.5, 0.98, -9.8],
    [-0.98, -5.74, 0.98, -4.48],
    [-0.16, -4.6, 0.7, -2.05],
    [-0.95, -0.62, 0.95, -0.45]
  ]
}
const B = {
  rows: [-1, 1].flatMap((h) =>
    [-1, 1].flatMap((s) => [
      ...(s === h ? [] : [row(s, 1.0 * h, h), row(s, 2.64 * h, -h)]),
      row(s, 2.72 * h, h),
      row(s, 4.34 * h, -h)
    ])
  ),
  folds: [-1, 1].flatMap((h) => [1.25, 1.73, 2.21].map((z, i) => fold(h, z * h, i === 0))),
  panels: [
    [-1, -2.64],
    [1, 2.64]
  ],
  doors: [[0, DOOR.double]],
  z0: -JOIN.z + JOIN.wall,
  z1: JOIN.z - JOIN.wall,
  zones: [
    [-0.98, -0.66, 0.98, 0.66],
    [-0.16, 0.6, 0.7, 2.45],
    [-0.7, -2.45, 0.16, -0.6],
    [-0.95, 4.55, 0.95, 4.94],
    [-0.95, -4.94, 0.95, -4.55]
  ]
}
const turn = (c) => ({
  rows: c.rows.map((r) => row(-r.s, -r.z, -r.f)),
  folds: c.folds.map((f) => fold(-f.s, -f.z, f.up)),
  panels: c.panels.map(([s, z]) => [-s, -z]),
  doors: c.doors.map(([z, w]) => [-z, w]),
  z0: -c.z1,
  z1: -c.z0,
  zones: c.zones.map(([a, b, c, d]) => [-c, -d, -a, -b])
})
export const PLAN = [A, B, turn(A)] // what the builder of the model reads
export const SEAT = { w: 0.44, x: [0.575, 1.015], d: 0.47, back: 1.32 } // seat centres from the middle of the car, depth, top of the back rest above the floor
const car = (c, i) => {
  const ai = 0.16,
    end = i === 1 ? JOIN.z : 0
  return {
    // Where the CENTRE of a walker may be (already 0.2 m away from seats and walls). Rectangles overlap: allowed = inside any of them. [x0, z0, x1, z1, y]
    floor: [
      [
        -ai,
        i === 2 ? -end : Math.max(c.z0 + 0.25, i === 1 ? -end : -99),
        ai,
        i === 0 ? end : Math.min(c.z1 - 0.25, i === 1 ? end : 99),
        FLOOR
      ],
      ...(i === 1
        ? [
            [-JOIN.half, -end, JOIN.half, -4.6, FLOOR],
            [-JOIN.half, 4.6, JOIN.half, end, FLOOR]
          ]
        : i === 0
          ? [[-JOIN.half, -0.6, JOIN.half, 0, FLOOR]]
          : [[-JOIN.half, 0, JOIN.half, 0.6, FLOOR]]),
      ...c.zones.map((q) => [...q, FLOOR])
    ],
    // solid things in their real size: [x0, z0, x1, z1, height above the floor]
    block: [
      ...c.rows.map(({ s, z, f }) => [
        Math.min(s * AISLE, s * IN),
        Math.min(z, z + f * SEAT.d),
        Math.max(s * AISLE, s * IN),
        Math.max(z, z + f * SEAT.d),
        SEAT.back
      ]),
      ...c.folds.map(({ s, z, up }) => {
        const x = up ? 1.1 : 0.8
        return [Math.min(s * x, s * IN), z - 0.22, Math.max(s * x, s * IN), z + 0.22, 0.95]
      }),
      ...c.panels.map(([s, z]) => [
        Math.min(s * 0.62, s * 1.16),
        z - 0.03,
        Math.max(s * 0.62, s * 1.16),
        z + 0.03,
        1.15
      ])
    ].map((q) => q.map(r3)),
    seats: [
      ...c.rows.flatMap(({ s, z, f }) =>
        SEAT.x.map((x) => ({ x: s * x, y: EYE_SIT, z: r3(z + f * 0.24), a: f < 0 ? 0 : PI, win: x > 1 }))
      ),
      ...c.folds.filter((q) => !q.up).map(({ s, z }) => ({ x: s * 0.98, y: EYE_SIT, z, a: (s * PI) / 2, fold: true }))
    ],
    // good places to stand and hold on, for passengers and for the player: yaw a looks out of a window or along the car
    stand: c.doors
      .flatMap(([z, w]) =>
        w > 1
          ? [
              [-0.62, z - 0.45, (PI / 2) * 0.9],
              [0.62, z + 0.45, (-PI / 2) * 1.1],
              [0.55, z - 0.42, 0.3],
              [-0.55, z + 0.42, PI - 0.4]
            ]
          : [
              [0.6, z + 0.12, -PI / 2],
              [-0.6, z - 0.05, PI / 2]
            ]
      )
      .concat(
        i === 1
          ? [
              [0.62, -4.78, -PI / 2],
              [-0.62, 4.78, PI / 2]
            ]
          : []
      )
      .map(([x, zz, a]) => ({ x, z: r3(zz), a })),
    doors: c.doors.flatMap(([z, w]) =>
      [-1, 1].map((side) => ({ side, z, w, h: DOOR.y1 - DOOR.y0, x: side * OUT, y: FLOOR }))
    ),
    ends: [c.z0, c.z1] // walls of the room: driver's cab or gangway
  }
}
export const CARS = PLAN.map(car) // front, middle, rear
CARS[0].cab = { x: 0, y: FLOOR + 1.3, z: -11.2, a: 0 } // the driver
CARS[2].cab = { x: 0, y: FLOOR + 1.3, z: 11.2, a: PI } // empty: the tram runs the other way with it
CARS[0].front = { x: 0.55, y: 2.25, z: -12.24, a: 0 } // view through the windscreen, as before
// ---- small helpers for whoever walks around inside. m = t.r3[i].d.m after vehicles3d.parts(t) (column major, rotation and place only)
export const toWorld = (m, x, y, z, o) => {
  o.x = m[0] * x + m[4] * y + m[8] * z + m[12]
  o.y = m[1] * x + m[5] * y + m[9] * z + m[13]
  o.z = m[2] * x + m[6] * y + m[10] * z + m[14]
  return o
}
export const toLocal = (m, X, Y, Z, o) => {
  const x = X - m[12],
    y = Y - m[13],
    z = Z - m[14]
  o.x = m[0] * x + m[1] * y + m[2] * z
  o.y = m[4] * x + m[5] * y + m[6] * z
  o.z = m[8] * x + m[9] * y + m[10] * z
  return o
}
export const yawOf = (m) => Math.atan2(m[8], m[10]) // world yaw = yawOf(m) + a
// floor height at a place of car i for a walker's centre, or null; door = [left, right] openness lets him step through an open door
export const floorAt = (i, x, z, door) => {
  for (const f of CARS[i].floor) if (x >= f[0] && x <= f[2] && z >= f[1] && z <= f[3]) return f[4]
  if (door)
    for (const d of CARS[i].doors)
      if (door[d.side > 0 ? 1 : 0] > 0.75 && x * d.side > 0.6 && x * d.side < 1.75 && Math.abs(z - d.z) < d.w / 2 - 0.2)
        return d.y
  return null
}
// which part comes next when a walker in car i has gone past its end; -1: none. The new z follows from toWorld, then toLocal
export const nextCar = (i, z) =>
  i === 0 ? (z > 0 ? 1 : -1) : i === 2 ? (z < 0 ? 1 : -1) : z < -JOIN.z ? 0 : z > JOIN.z ? 2 : -1
