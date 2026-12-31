import { axle, box, rod, tube } from './cycleparts.js'
import {
  skin,
  shell,
  disc,
  nut,
  bolt,
  caseBlack,
  ink,
  rubber,
  steel,
  alloy,
  gold,
  paint,
  machined,
  enamel,
  matte
} from './motorcycleparts.js'

const { PI, sin, cos } = Math
const stations = [
  [-0.168, 0.004, 0.765, 0.773],
  [-0.14, 0.097, 0.706, 0.801],
  [-0.101, 0.122, 0.697, 0.854],
  [-0.048, 0.136, 0.689, 0.919],
  [0.01, 0.153, 0.68, 0.96],
  [0.067, 0.181, 0.679, 0.98],
  [0.115, 0.206, 0.683, 0.983],
  [0.177, 0.22, 0.69, 0.982],
  [0.232, 0.226, 0.706, 0.975],
  [0.283, 0.223, 0.726, 0.956],
  [0.325, 0.208, 0.745, 0.926],
  [0.364, 0.16, 0.769, 0.897],
  [0.387, 0.1, 0.79, 0.866],
  [0.4, 0.052, 0.808, 0.85],
  [0.403, 0.002, 0.83, 0.833]
]
// A narrow waist at the saddle opens out into high shoulders. Sample
// the same pressing for the colour bands so they follow the knee cutouts.
function tankPoint(i, a, offset = 0) {
  const [z, w, b, t] = stations[i],
    u = cos(a),
    v = sin(a)
  const shoulder = 1 + 0.22 * u - 0.07 * u * u
  const x = w * shoulder * v
  return [x + offset * v, (b + t) / 2 + (t - b) * 0.5 * u * (1 + 0.29 * v * v) + offset * u, z]
}
function tank(add, detail) {
  const n = detail ? 56 : 24
  add(
    skin(stations.length, n, (i, j) => tankPoint(i, (2 * PI * j) / n), false, true),
    paint,
    enamel
  )
  for (const s of [-1, 1]) {
    const band = (a, b, c) =>
      add(
        skin(stations.length, 5, (i, j) => {
          const u = (s > 0 ? j : 4 - j) / 4
          return tankPoint(i, s * (a + (b - a) * u), 0.0014)
        }),
        c,
        enamel
      )
    band(0.51, 0.68, 0xe6dcc0)
    if (detail) band(0.721, 0.756, gold)
    if (!detail) continue
    // A small wing on each flank, below the coachline.
    for (let j = 0; j < 3; j++) {
      const a = 1.28 + j * 0.102
      add(
        skin(4, 2, (i, k) => tankPoint(i + 7, s * (a + 0.062 * (s > 0 ? k : 1 - k) - i * 0.081), 0.0025)),
        j === 2 ? gold : alloy,
        machined
      )
    }
  }
  // The filler is recessed into the flat of the tank. The ring of
  // countersunk bolts and the key shutter are visible from the seat.
  const cap = (g, y, c, m = machined) => add(g.translate(0, y, 0.132), c, m)
  cap(disc(0.076, 0.016, 48), 0.98, ink, matte)
  cap(disc(0.073, 0.005, 48), 0.988, alloy)
  cap(disc(0.054, 0.006, 44), 0.989, caseBlack)
  cap(disc(0.051, 0.006, 44), 0.99, steel)
  if (!detail) return
  cap(disc(0.045, 0.004, 40), 0.992, 0xaab1b6)
  cap(box(0.037, 0.005, 0.066, 0.002), 0.995, caseBlack)
  cap(box(0.032, 0.006, 0.05, 0.002).translate(0, 0, 0.005), 0.997, steel)
  cap(box(0.015, 0.002, 0.003).translate(0, 0, 0.013), 1, ink)
  cap(axle(0.005, 0.042).translate(0, 0, -0.026), 0.997, alloy)
  for (let j = 0; j < 7; j++) {
    const a = (2 * PI * j) / 7,
      x = 0.063 * sin(a),
      z = 0.063 * cos(a)
    cap(disc(0.0046, 0.002, 12).translate(x, 0, z), 0.9901, 0x646a71)
    cap(nut(0.0027, 0.002).translate(x, 0, z), 0.9907, ink)
  }
}

export function brakeLight(add) {
  // A pair of narrow, rising light guides under the passenger pad.
  for (const s of [-1, 1])
    for (const y of [0.812, 0.829])
      add(
        tube(
          0.006,
          [0, y, -0.801],
          [s * 0.066, y + 0.005, -0.798],
          [s * 0.102, y + 0.013, -0.774],
          [s * 0.113, y + 0.017, -0.745]
        ),
        0xff2415
      )
}

function saddle(add, detail) {
  const bench = [
    [-0.782, 0.005, 0.855, 0.863],
    [-0.758, 0.095, 0.841, 0.884],
    [-0.719, 0.126, 0.816, 0.899],
    [-0.66, 0.139, 0.798, 0.902],
    [-0.533, 0.153, 0.782, 0.899],
    [-0.48, 0.154, 0.768, 0.889],
    [-0.424, 0.164, 0.752, 0.847],
    [-0.385, 0.168, 0.745, 0.82],
    [-0.306, 0.165, 0.722, 0.8],
    [-0.21, 0.145, 0.715, 0.793],
    [-0.137, 0.113, 0.72, 0.802],
    [-0.083, 0.089, 0.748, 0.815],
    [-0.07, 0.006, 0.787, 0.798]
  ]
  add(shell(bench, detail ? 24 : 12, 0.62), 0x27272a, matte)
  add(
    shell([
      [-0.798, 0.006, 0.835, 0.842],
      [-0.777, 0.101, 0.795, 0.871],
      [-0.714, 0.139, 0.76, 0.863],
      [-0.589, 0.157, 0.703, 0.835],
      [-0.441, 0.158, 0.662, 0.806],
      [-0.286, 0.151, 0.647, 0.754],
      [-0.19, 0.124, 0.643, 0.73],
      [-0.14, 0.003, 0.689, 0.697]
    ]),
    paint,
    enamel
  )
  add(
    shell([
      [-0.788, 0.001, 0.79, 0.809],
      [-0.764, 0.111, 0.759, 0.845],
      [-0.641, 0.126, 0.704, 0.805],
      [-0.441, 0.126, 0.653, 0.771],
      [-0.228, 0.124, 0.551, 0.748],
      [-0.111, 0.053, 0.552, 0.724]
    ]),
    ink
  )
  add(box(0.211, 0.053, 0.059, 0.02).translate(0, 0.821, -0.766), 0x39161e)
  if (!detail) brakeLight(add)
  for (const s of [-1, 1]) {
    add(rod(0.018, [s * 0.09, 0.484, -0.183], [s * 0.121, 0.751, -0.664]), caseBlack)
    add(rod(0.015, [s * 0.093, 0.696, -0.093], [s * 0.123, 0.752, -0.622]), caseBlack)
    if (detail) {
      const seam = bench.slice(1, -1).map(([z, w, b, t]) => [s * w * 0.953, b + (t - b) * 0.79, z])
      add(tube(0.0026, ...seam), 0x5c5752, matte)
      add(
        tube(
          0.011,
          [s * 0.128, 0.756, -0.698],
          [s * 0.159, 0.803, -0.622],
          [s * 0.165, 0.788, -0.522],
          [s * 0.137, 0.745, -0.43]
        ),
        caseBlack
      )
      add(rod(0.016, [s * 0.142, 0.63, -0.26], [s * 0.17, 0.531, -0.37]), steel, machined)
      add(rod(0.012, [s * 0.136, 0.694, -0.47], [s * 0.17, 0.531, -0.37]), steel, machined)
      add(axle(0.012, 0.08).translate(s * 0.181, 0.53, -0.37), rubber, matte)
    }
  }
}

function tail(add, detail) {
  // Rear carrier clears the tyre at full compression. A short hanger
  // ties the lamp and number plate to the subframe.
  add(rod(0.022, [0, 0.78, -0.706], [0, 0.69, -0.908]), caseBlack)
  add(box(0.139, 0.031, 0.047, 0.01).translate(0, 0.685, -0.893), ink)
  for (const s of [-1, 1]) {
    add(axle(0.009, 0.1).translate(s * 0.103, 0.687, -0.901), rubber)
    add(box(0.07, 0.024, 0.036, 0.011).translate(s * 0.154, 0.687, -0.901), caseBlack)
    add(box(0.06, 0.015, 0.013, 0.006).translate(s * 0.154, 0.687, -0.917), 0xff9121, enamel)
  }
  const plate = (g, d, c) => add(g.translate(0, 0, d).rotateX(0.45).translate(0, 0.603, -0.929), c)
  plate(box(0.178, 0.146, 0.012, 0.005), 0, ink)
  plate(box(0.167, 0.134, 0.003), -0.007, 0xd7d8cb)
  plate(box(0.016, 0.131, 0.003).translate(0.073, 0, 0), -0.009, 0x25458e)
  if (!detail) return
  // Stamped characters on a two-row plate.
  const stamp = (x, y, w, h) => plate(box(w, h, 0.002).translate(x, y, 0), -0.01, ink)
  for (const [row, glyphs] of ['72', 'TX'].entries())
    for (const [i, glyph] of [...glyphs].entries()) {
      const x = 0.017 - 0.046 * i,
        y = 0.031 - 0.061 * row
      if (glyph !== 'X') stamp(x, y + 0.021, 0.031, 0.006)
      if (glyph === '2') {
        stamp(x, y, 0.031, 0.006)
        stamp(x, y - 0.021, 0.031, 0.006)
        stamp(x - 0.013, y + 0.01, 0.006, 0.02)
        stamp(x + 0.013, y - 0.01, 0.006, 0.02)
      } else if (glyph === 'X') {
        for (const s of [-1, 1])
          plate(
            box(0.006, 0.05, 0.002)
              .rotateZ(s * 0.54)
              .translate(x, y, 0),
            -0.01,
            ink
          )
      } else stamp(x - (glyph === '7' ? 0.013 : 0), y, 0.006, 0.046)
    }
  for (const s of [-1, 1])
    plate(
      nut(0.004, 0.006)
        .rotateX(PI / 2)
        .translate(s * 0.055, 0.045, 0),
      -0.01,
      steel
    )
}

export function bodywork(add, detail) {
  tank(add, detail)
  saddle(add, detail)
  tail(add, detail)
  for (const s of [-1, 1]) {
    add(rod(0.022, [s * 0.134, 0.39, -0.163], [s * 0.085, 0.814, 0.355]), caseBlack)
    add(rod(0.019, [s * 0.134, 0.39, -0.163], [s * 0.132, 0.705, -0.061]), caseBlack)
    add(rod(0.016, [s * 0.132, 0.641, -0.087], [s * 0.115, 0.773, 0.305]), caseBlack)
    add(
      box(0.036, 0.134, 0.254, 0.017)
        .rotateX(-0.15)
        .translate(s * 0.128, 0.651, -0.184),
      caseBlack
    )
    if (detail)
      for (let j = 0; j < 3; j++)
        add(
          box(0.006, 0.01, 0.115)
            .rotateX(-0.15)
            .translate(s * 0.148, 0.62 + j * 0.023, -0.207 + j * 0.017),
          steel,
          machined
        )
    add(bolt(0.021, 0.055).translate(s * 0.14, 0.409, -0.16), steel, machined)
  }
  add(rod(0.047, [0, 0.692, 0.47], [0, 0.939, 0.356]), ink)
}
