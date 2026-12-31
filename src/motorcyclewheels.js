import { motorcycleFit as fit } from './cyclefit.js'
import { rod, box, axle } from './cycleparts.js'
import {
  skin,
  lathe,
  disc,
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
const { radius, front } = fit
const rim = 0x887258

// Section of a 17-inch cast wheel, with a round shoulder so it can roll
// onto the side of the tread in a bend. Front and rear use different widths.
function tyre(at, w, detail) {
  const section = (a) => [w * sin(a), radius - 0.064 * (1 - cos(a))]
  const profile = [[-w * 0.77, 0.216]]
  for (let j = -8; j <= 8; j++) profile.push(section(j * 0.24))
  profile.push([w * 0.77, 0.216])
  at(lathe(profile, detail ? 68 : 32), rubber, matte)
  if (!detail) return
  for (const s of [-1, 1]) {
    at(
      lathe(
        [
          [s * w * 0.954, 0.232],
          [s * w * 1.005, 0.236],
          [s * w * 0.984, 0.24]
        ].sort((a, b) => s * (a[1] - b[1])),
        52
      ),
      0x38393a,
      matte
    )
    // Swept recesses across the crown and shorter cuts at the shoulders.
    // These are part of the rotating wheel, never a screen-space texture.
    for (let k = 0; k < 32; k++) {
      const n = k % 2 ? 7 : 5
      at(
        skin(2, n, (i, j) => {
          const t = (s > 0 ? j : n - 1 - j) / (n - 1)
          const [x, r] = section((k % 2 ? 0.054 : 0.66) + (k % 2 ? 1.14 : 0.64) * t)
          const a =
            (PI * k) / 16 + s * 0.027 + (k % 2 ? 0.152 : 0.098) * t ** 1.5 + (i - 0.5) * (0.012 + 0.013 * sin(PI * t))
          return [s * x, (r + 0.00085) * cos(a), (r + 0.00085) * sin(a)]
        }),
        0x0b0c0e,
        matte
      )
    }
  }
}

function rotor(at, s, frontWheel) {
  const f = frontWheel ? 1 : 0.79,
    x = s * (frontWheel ? 0.067 : 0.093)
  const put = (g, c) => at(g.scale(1, f, f).translate(x, 0, 0), c, machined)
  put(
    lathe(
      [
        [-0.003, 0.114],
        [-0.003, 0.155],
        [0.003, 0.155],
        [0.003, 0.114],
        [-0.003, 0.114]
      ],
      56
    ),
    0xb2b1ab
  )
  put(
    lathe(
      [
        [-0.003, 0.095],
        [-0.003, 0.118],
        [0.003, 0.118],
        [0.003, 0.095],
        [-0.003, 0.095]
      ],
      40
    ),
    0x474646
  )
  for (let j = 0; j < 6; j++) {
    const a = (PI * j) / 3
    put(box(0.008, 0.088, 0.022).rotateX(0.27).translate(0, 0.072, 0).rotateX(a), 0x484646)
    put(bolt(0.0075, 0.011).translate(0, 0.112, 0).rotateX(a), gold)
    for (let k = 0; k < 8; k++) {
      const angle = a + (k * PI) / 24
      put(
        disc(0.0036, 0.007, 7)
          .rotateZ(PI / 2)
          .translate(0, k % 2 ? 0.144 : 0.131, 0)
          .rotateX(angle),
        ink
      )
    }
  }
}

export function wheel(add, frontWheel, detail, z = 0, y = 0) {
  const w = frontWheel ? 0.061 : 0.091,
    l = w * 0.78
  const at = (g, c, m) => add(g.translate(0, y, z), c, m)
  tyre(at, w, detail)
  at(
    lathe(
      [
        [-l, 0.203],
        [-l, 0.223],
        [l, 0.223],
        [l, 0.203],
        [l - 0.006, 0.201],
        [l - 0.013, 0.21],
        [0.024, 0.209],
        [0, 0.197],
        [-0.024, 0.209],
        [0.013 - l, 0.21],
        [-l + 0.006, 0.201],
        [-l, 0.203]
      ],
      detail ? 56 : 28
    ),
    rim,
    machined
  )
  at(axle(0.046, w * 2.15), caseBlack)
  at(axle(0.022, 0.251), steel, machined)
  // Split spokes flare out from the hub into the inner lip.
  for (let j = 0; j < 5; j++) {
    const a = (2 * PI * j) / 5
    at(rod(0.023, [0, 0.027, 0], [0, 0.106, 0.014], 0.014).rotateX(a), rim, machined)
    for (const s of [-1, 1])
      at(rod(0.015, [0, 0.086, 0.013], [0, 0.21, 0.036 + s * 0.051], 0.009).rotateX(a), rim, machined)
  }
  for (const s of [-1, 1]) {
    if (detail)
      at(
        lathe(
          [
            [-0.002, 0.214],
            [-0.002, 0.217],
            [0.002, 0.217],
            [0.002, 0.214]
          ],
          56
        ).translate(s * l, 0, 0),
        gold,
        machined
      )
    if (!frontWheel && s === 1) {
      at(
        lathe(
          [
            [-0.005, 0.073],
            [-0.005, 0.111],
            [0.005, 0.111],
            [0.005, 0.073],
            [-0.005, 0.073]
          ],
          40
        ).translate(0.106, 0, 0),
        steel,
        machined
      )
      for (let j = 0; j < 6; j++) {
        const a = (PI * j) / 3
        at(box(0.012, 0.065, 0.028).translate(0.105, 0.058, 0).rotateX(a), steel)
        if (detail) at(bolt(0.007, 0.017).translate(0.106, 0.079, 0).rotateX(a), ink)
      }
    } else if (detail) rotor(at, s, frontWheel)
    else
      at(
        lathe(
          [
            [-0.004, 0.088],
            [-0.004, 0.136],
            [0.004, 0.136],
            [0.004, 0.088]
          ],
          24
        ).translate(s * w, 0, 0),
        steel
      )
  }
}

export function sliders(add, detail = true) {
  // The fork bottoms, brake callipers and close-fitting mudguard move with
  // the axle. The stanchions slide inside the fixed outer tubes.
  const profile = [
    [-0.078, 0.317],
    [-0.075, 0.337],
    [-0.056, 0.351],
    [-0.032, 0.359],
    [0, 0.362],
    [0.032, 0.359],
    [0.056, 0.351],
    [0.075, 0.337],
    [0.078, 0.317],
    [0.072, 0.317],
    [0.051, 0.34],
    [0, 0.353],
    [-0.051, 0.34],
    [-0.072, 0.317],
    [-0.078, 0.317]
  ]
  add(lathe(profile, detail ? 32 : 16, -1.23, 1.98).translate(0, radius, front), paint, enamel)
  for (const s of [-1, 1]) {
    const x = s * 0.112
    const part = (r, a, b, c, m) =>
      add(rod(r, [x, a, front - (a - radius) * fit.rake], [x, b, front - (b - radius) * fit.rake]), c, m)
    part(0.022, 0.366, 0.626, alloy, machined)
    part(0.036, 0.309, 0.408, caseBlack)
    add(axle(0.034, 0.059).translate(x, radius, front), caseBlack)
    add(bolt(0.019, 0.062).translate(x, radius, front), steel, machined)
    add(
      box(0.02, 0.18, 0.061, 0.009)
        .rotateX(-0.434)
        .translate(s * 0.079, 0.555, 0.585),
      ink
    )
    add(
      box(0.047, 0.105, 0.061, 0.019)
        .rotateX(0.49)
        .translate(s * 0.078, 0.39, 0.59),
      0xa48352,
      machined
    )
    if (!detail) continue
    for (const h of [0.37, 0.407]) {
      add(axle(0.02, 0.051).translate(s * 0.078, h, 0.59 + (h - 0.39) * 0.55), 0xbc995f, machined)
      add(bolt(0.006, 0.055).translate(s * 0.078, h, 0.59 + (h - 0.39) * 0.55), ink)
    }
    for (const h of [0.497, 0.549])
      add(bolt(0.006, 0.024).translate(s * 0.08, h, 0.585 - (h - 0.55) * 0.462), alloy, machined)
    add(
      disc(0.014, 0.007, 20)
        .rotateZ(PI / 2)
        .translate(s * 0.128, 0.385, 0.677),
      0xff8a22
    )
  }
}
