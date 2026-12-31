import { motorcycleFit as fit } from './cyclefit.js'
import { axle, box, rod, tube } from './cycleparts.js'
import { lathe, bolt, caseBlack, ink, rubber, steel, alloy, gold, machined, matte } from './motorcycleparts.js'

const { PI, sin, cos } = Math
const { radius, rear, peg } = fit
const iron = 0x47474a,
  titanium = 0x967862

function engine(add, detail) {
  // Inclined parallel twin, black cylinder head with machined fin edges.
  add(box(0.287, 0.267, 0.39, 0.082).rotateX(0.1).translate(0, 0.387, 0.002), caseBlack)
  add(box(0.312, 0.202, 0.193, 0.038).rotateX(0.328).translate(0, 0.587, 0.113), ink)
  add(box(0.338, 0.064, 0.213, 0.028).rotateX(0.328).translate(0, 0.699, 0.151), iron)
  add(box(0.339, 0.243, 0.052, 0.018).rotateX(0.336).translate(0, 0.58, 0.306), ink, matte)
  for (const s of [-1, 1]) {
    const x = s * 0.15
    const cover = (g, c, m) => add(g.translate(x, 0.396, s > 0 ? 0.019 : 0.036), c, m)
    cover(axle(0.128, 0.047), caseBlack)
    cover(axle(0.103, 0.058), iron)
    cover(axle(0.09, 0.062), 0x6a5e50, machined)
    cover(axle(0.07, 0.063), caseBlack)
    add(
      box(0.026, 0.245, 0.064, 0.011)
        .rotateX(0.336)
        .translate(s * 0.166, 0.578, 0.309),
      iron
    )
    add(tube(0.023, [s * 0.116, 0.607, 0.314], [s * 0.165, 0.489, 0.257], [s * 0.124, 0.382, 0.15]), rubber, matte)
    // Header bends sweep down on either side of the oil filter.
    add(
      tube(
        0.022,
        [s * 0.082, 0.647, 0.215],
        [s * 0.092, 0.611, 0.266],
        [s * 0.09, 0.431, 0.299],
        [s * 0.075, 0.261, 0.211],
        [s * 0.047, 0.207, 0.023],
        [-0.107, 0.203, -0.233]
      ),
      titanium,
      machined
    )
    add(rod(0.03, [s * 0.082, 0.647, 0.215], [s * 0.091, 0.6, 0.267]), iron)
    add(axle(0.017, 0.124).translate(s * peg[0], peg[1] - 0.016, peg[2]), rubber, matte)
    if (!detail) continue
    for (let i = 0; i < 9; i++) {
      const a = (i * PI * 2) / 9
      cover(bolt(0.007, 0.057).translate(0, 0.115 * sin(a), 0.115 * cos(a)), alloy, machined)
    }
    cover(axle(0.029, 0.066), iron)
    cover(bolt(0.013, 0.07), steel, machined)
    add(tube(0.009, [s * 0.124, 0.714, 0.153], [s * 0.163, 0.65, 0.025], [s * 0.143, 0.495, -0.007]), ink)
    add(rod(0.016, [s * 0.159, 0.307, -0.135], [s * 0.187, 0.29, 0.031]), steel, machined)
    add(axle(0.014, 0.059).translate(s * 0.204, 0.292, 0.039), rubber)
    for (let j = 0; j < 7; j++) add(axle(0.019, 0.003).translate(s * (0.161 + 0.012 * j), 0.314, -0.12), iron)
  }
  add(rod(0.047, [0, 0.36, 0.175], [0, 0.36, 0.241]), iron)
  for (let i = 0; i < 7; i++)
    add(
      box(0.318, 0.006, 0.196)
        .rotateX(0.328)
        .translate(0, 0.519 + i * 0.022, 0.091 + i * 0.007),
      0x7d7e80,
      machined
    )
  if (detail)
    for (let i = 0; i < 17; i++)
      add(
        box(0.306, 0.004, 0.004)
          .rotateX(0.336)
          .translate(0, 0.466 + i * 0.0134, 0.295 + i * 0.0047),
        0x555559
      )
}

function muffler(add, detail) {
  // All of the silencer sections share a centreline. The dark end cone
  // surrounds a smaller perforated outlet instead of a solid cylinder.
  const at = (t) => [-0.127 - 0.106 * Math.min(1, t * 2), 0.204 + 0.282 * t, -0.191 - 0.625 * t]
  const section = (a, b, r, t, c, m = machined) => add(rod(r, at(a), at(b), t), c, m)
  section(0, 0.38, 0.032, 0.036, titanium)
  section(0.29, 0.48, 0.042, 0.076, steel)
  section(0.47, 0.91, 0.076, 0.084, iron)
  section(0.9, 1, 0.084, 0.064, steel)
  section(0.99, 1.016, 0.063, 0.056, ink, matte)
  section(1.013, 1.037, 0.039, 0.037, alloy)
  section(1.035, 1.04, 0.031, 0.031, 0x0b0c0c, matte)
  add(rod(0.013, [-0.152, 0.593, -0.381], at(0.717)), steel)
  if (!detail) return
  for (const a of [0.31, 0.49, 0.87]) section(a, a + 0.025, a < 0.4 ? 0.051 : 0.085, a < 0.4 ? 0.053 : 0.085, alloy)
  add(box(0.018, 0.083, 0.234, 0.009).rotateX(0.424).translate(-0.309, 0.401, -0.624), 0x98989b, machined)
  for (const t of [0.57, 0.81]) {
    const [, y, z] = at(t)
    add(bolt(0.006, 0.021).translate(-0.309, y, z), ink)
  }
}

// The swingarm pivots at the gearbox output. Rear hugger, chain, brake
// calliper and axle adjusters all follow the rear wheel over bumps.
export const pivotY = 0.4,
  pivotZ = -0.159
export function swingarm(add, detail = true) {
  for (const s of [-1, 1]) {
    add(rod(0.044, [s * 0.12, pivotY, pivotZ], [s * 0.135, radius, rear], 0.029), iron)
    add(rod(0.021, [s * 0.114, 0.445, -0.236], [s * 0.135, 0.343, -0.581]), caseBlack)
    add(
      box(0.027, 0.059, 0.131, 0.011)
        .rotateX(-0.15)
        .translate(s * 0.142, 0.321, -0.68),
      steel,
      machined
    )
    add(bolt(0.021, 0.031).translate(s * 0.145, radius, rear), alloy, machined)
    add(bolt(0.012, 0.036).translate(s * 0.145, radius, rear), ink)
    add(rod(0.012, [s * 0.13, 0.346, -0.581], [s * 0.078, 0.579, -0.452]), caseBlack)
  }
  add(box(0.046, 0.089, 0.065, 0.016).rotateX(-0.39).translate(-0.094, 0.405, -0.676), caseBlack)
  add(
    lathe(
      [
        [-0.1, 0.318],
        [-0.091, 0.342],
        [-0.05, 0.358],
        [0.05, 0.358],
        [0.091, 0.342],
        [0.1, 0.318],
        [0.09, 0.316],
        [0.05, 0.348],
        [-0.05, 0.348],
        [-0.09, 0.316],
        [-0.1, 0.318]
      ],
      detail ? 20 : 9,
      -0.173,
      1.59
    ).translate(0, radius, rear),
    caseBlack
  )
  // Tangents to the drive sprockets.
  for (const s of [-1, 1]) {
    const y = radius + s * 0.111,
      dy = pivotY + s * 0.052 - y
    add(
      box(0.016, 0.012, 0.563)
        .rotateX(-Math.atan2(dy, pivotZ - rear))
        .translate(0.106, y + 0.5 * dy, (rear + pivotZ) / 2),
      ink
    )
    if (detail)
      for (let k = 0; k < 33; k++) {
        const t = k / 33
        add(box(0.02, 0.01, 0.012).translate(0.106, y + t * dy, rear + t * (pivotZ - rear)), 0x908679, machined)
      }
  }
  add(box(0.048, 0.025, 0.413, 0.008).rotateX(-0.052).translate(0.108, 0.473, -0.457), caseBlack)
}

export function driveUnit(add, detail) {
  engine(add, detail)
  muffler(add, detail)
  add(rod(0.03, [0, 0.418, -0.287], [0, 0.686, -0.149]), steel, machined)
  if (detail) {
    const coil = []
    for (let i = 0; i <= 52; i++) {
      const a = (PI * i) / 4
      coil.push([0.05 * cos(a), 0.479 + i * 0.0034 - 0.022 * sin(a), -0.255 + i * 0.0017 + 0.045 * sin(a)])
    }
    add(tube(0.007, ...coil), gold, machined)
  }
}
