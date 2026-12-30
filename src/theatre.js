import * as THREE from 'three'
import { build, kit, GONE, CUT } from './places.js'
// The summer theatre of Pyynikki: rows of seats on a turntable. The building outline of the map had made a white house of it.
const { sin, cos, sqrt, PI, min } = Math,
  C = [-1281, 801],
  R = 14.4,
  ROWS = 17,
  DECK = 0.55
const RING = [
  [-1285.5, 787.6],
  [-1292.1, 791.2],
  [-1296.4, 796],
  [-1297.4, 800.5],
  [-1298.1, 807.2],
  [-1294.3, 812.9],
  [-1285, 814],
  [-1277.9, 812.7],
  [-1271.6, 810.1],
  [-1266.3, 806.7],
  [-1264.4, 802.4],
  [-1264.3, 797.7],
  [-1268.9, 791.5],
  [-1273.6, 788.4]
]
GONE.push({ name: 'plain walls of the summer theatre', footprint: [RING], min: [-1299, 0, 786], max: [-1263, 0, 816] })
CUT.push({ ring: RING })
const { box, rod, quads, cyl, WHITE, DARK, WOOD, STEEL } = kit,
  BOARD = [0.3, 0.33, 0.31],
  TRIM = [0.62, 0.62, 0.58],
  SEAT = [0.36, 0.05, 0.035]
const rowZ = (i) => 7.4 - i * 0.86,
  rowY = (i) => DECK + 0.25 + i * 0.37,
  half = (z) => min(11.6, sqrt(R * R - z * z) - 1.2)
function stand(seats) {
  // the audience looks towards +z
  const S = []
  if (seats) {
    for (let i = 0; i < ROWS; i++) {
      const z = rowZ(i),
        y = rowY(i),
        w = half(z - 0.8)
      for (let x = -w + 0.3; x < w - 0.2; x += 0.52) {
        if (Math.abs(Math.abs(x) - 4.3) < 0.62) continue
        S.push(box(0.46, 0.05, 0.4, x, y + 0.42, z - 0.32, SEAT), box(0.46, 0.4, 0.05, x, y + 0.68, z - 0.54, SEAT))
      }
    }
    return { S }
  }
  S.push(
    cyl(R, R, 0.42, 48, 0, DECK - 0.42, 0, [0.2, 0.19, 0.17]),
    cyl(R + 0.05, R + 0.05, 0.1, 48, 0, DECK - 0.06, 0, WOOD)
  )
  for (let i = 0; i < ROWS; i++) {
    const z = rowZ(i),
      y = rowY(i),
      w = half(z - 0.8)
    S.push(
      quads(
        [
          [
            [-w, y, z],
            [w, y, z],
            [w, y, z - 0.88],
            [-w, y, z - 0.88]
          ],
          [
            [-w, i ? rowY(i - 1) : DECK, z],
            [w, i ? rowY(i - 1) : DECK, z],
            [w, y, z],
            [-w, y, z]
          ]
        ],
        i % 2 ? [0.3, 0.29, 0.27] : [0.33, 0.32, 0.3],
        0,
        true
      )
    )
    for (const s of [-1, 1]) S.push(box(1.1, 0.19, 0.3, s * 4.3, y - 0.095, z + 0.15, TRIM))
  }
  // sides and back: upright boards on a steel frame
  const zb = rowZ(ROWS - 1) - 0.88,
    top = rowY(ROWS - 1),
    W0 = half(zb),
    Q = [[], []],
    put = (a, b, k) =>
      Q[k & 1].push([
        [a[0], DECK, a[1]],
        [b[0], DECK, b[1]],
        [b[0], b[2], b[1]],
        [a[0], a[2], a[1]]
      ]),
    side = (z) => half(z - 0.8),
    H = (z) => Math.max(DECK + 0.9, DECK + 1.15 + ((7.4 - z) / 0.86) * 0.37)
  for (const s of [-1, 1])
    for (let k = 0; k < 48; k++) {
      const z = 7.4 - (k / 48) * (7.4 - zb),
        z2 = 7.4 - ((k + 1) / 48) * (7.4 - zb)
      put([s * side(z), z, H(z)], [s * side(z2), z2, H(z2)], k)
    }
  for (let k = 0; k < 64; k++) {
    const a = -1 + k / 32,
      b = -1 + (k + 1) / 32,
      f = (t) => [t * side(zb), zb - 1.5 * sqrt(1 - t * t * 0.96), top + 1.2]
    put(f(a), f(b), k)
  }
  S.push(
    quads(Q[0], BOARD, 0, true),
    quads(
      Q[1],
      BOARD.map((v) => v * 0.8),
      0,
      true
    )
  )
  for (let k = 0; k < 12; k++) {
    const a = -1 + k / 6,
      b = -1 + (k + 1) / 6,
      f = (t, y) => [t * side(zb), y, zb - 1.54 * sqrt(1 - t * t * 0.96)]
    S.push(
      rod(f(a, top + 1.22), f(b, top + 1.22), 0.05, TRIM, 5),
      rod(f(a, DECK + 3.2), f(b, DECK + 3.2), 0.06, TRIM, 5),
      rod(f(a, DECK), f(a, top + 1.2), 0.07, TRIM, 5),
      quads(
        [[f(a, top), f(b, top), [b * side(zb), top, zb + 0.02], [a * side(zb), top, zb + 0.02]]],
        [0.33, 0.32, 0.3],
        0,
        true
      )
    )
  }
  for (const s of [-1, 1])
    for (let k = 0; k < 6; k++) {
      const z = 6.6 - k * 2.5,
        z2 = Math.max(zb, z - 2.5)
      S.push(
        rod([s * (side(z) + 0.05), DECK, z], [s * (side(z) + 0.05), H(z), z], 0.06, TRIM, 5),
        rod([s * (side(z) + 0.06), DECK, z], [s * (side(z2) + 0.06), H(z2), z2], 0.045, TRIM, 5),
        rod([s * side(z), H(z), z], [s * side(z2), H(z2), z2], 0.05, TRIM, 5)
      )
    }
  // room for light and sound at the top, masts with lamps
  S.push(
    box(6.2, 2.3, 1.5, 0, top + 1.2, zb - 0.72, BOARD),
    box(6.7, 0.12, 2.1, 0, top + 2.4, zb - 0.62, DARK),
    box(5.6, 0.85, 0.04, 0, top + 1.45, zb + 0.05, [0.03, 0.04, 0.05])
  )
  for (const s of [-1, 1]) {
    const x = s * (W0 - 1.1),
      z = zb - 0.5
    S.push(
      rod([x, DECK, z], [x, top + 5.2, z], 0.1, STEEL, 8),
      rod([x - 1.5, top + 4.9, z], [x + 1.5, top + 4.9, z], 0.05, STEEL, 6)
    )
    for (const u of [-1.2, -0.4, 0.4, 1.2])
      S.push(
        box(0.36, 0.42, 0.44, x + u, top + 4.7, z + 0.2, DARK),
        box(0.28, 0.32, 0.02, x + u, top + 4.68, z + 0.43, WHITE)
      )
  }
  return { S }
}
export class Theatre {
  constructor({ W, scene }) {
    this.g = new THREE.Group()
    let y = -1e9
    for (let a = 0; a < 6.28; a += 0.4) y = Math.max(y, W.height(C[0] + cos(a) * 13, C[1] + sin(a) * 13))
    this.g.position.set(C[0], y + 0.12, C[1])
    this.a = this.g.rotation.y = 0.5
    this.t = 36
    this.near = []
    const base = {}
    scene.add(this.g)
    build(
      W,
      () => {},
      (k, parts) => {
        for (const p of parts) {
          const m = new THREE.Mesh(p.g, p.m)
          m.castShadow = k !== 'seats'
          m.receiveShadow = true
          if (k === 'base') {
            m.position.copy(this.g.position)
            scene.add(m)
            ;(base.m ||= []).push(m)
          } else {
            this.g.add(m)
            if (k === 'seats') this.near.push(m)
          }
        }
      },
      {
        stand: { make: () => stand(false) },
        seats: { make: () => stand(true) },
        base: { make: () => ({ S: [cyl(R + 1, R + 1, 3.4, 48, 0, -3.35, 0, [0.4, 0.39, 0.37])] }) }
      },
      { stand: [[0, 0, 0]], seats: [[0, 0, 0]], base: [[0, 0, 0]] }
    ).then(() => (this.base = base.m || []))
  }
  // a turn now and then between two scenes; not in winter
  update(dt, S) {
    const d = Math.hypot(S.p.x - C[0], S.p.z - C[1]),
      on = d < 700
    if (this.g.visible !== on) {
      this.g.visible = on
      for (const m of this.base || []) m.visible = on
    }
    for (const m of this.near) m.visible = d < 170
    if (!on || S.snow) return
    this.t += dt
    const q = this.t % 75
    this.v = (this.v || 0) + ((q < 34 ? 0.045 : 0) - (this.v || 0)) * min(1, dt * 0.6)
    if (this.v > 1e-4) {
      this.a += this.v * dt
      this.g.rotation.y = this.a % (2 * PI)
    }
  }
}
