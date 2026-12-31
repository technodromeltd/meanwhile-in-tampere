import { TorusGeometry } from 'three'
import { motorcycleFit as fit } from './cyclefit.js'
import { geometry, parts, oval, rod, box, axle, tube, ring } from './cycleparts.js'

const { PI, sin, cos } = Math
const rubber = 0x202126,
  black = 0x2a3036,
  steel = 0x808894,
  silver = 0xc3cbd2
const paint = 0xc24a24,
  stripe = 0xf3d2a0,
  bronze = 0xc89951
const { radius, rear, front, peg, grip } = fit

function body(add, detail) {
  // A parallel twin in a tubular frame with a stepped bench and knee scallops.
  add(oval(0.214, 0.17, 0.313).rotateX(-0.15).translate(0, 0.84, 0.135), paint)
  add(oval(0.178, 0.14, 0.307).translate(0, 0.81, 0.118), paint)
  add(box(0.328, 0.102, 0.56, 0.048).rotateX(0.15).translate(0, 0.766, -0.38), rubber)
  add(box(0.285, 0.14, 0.45, 0.06).rotateX(0.22).translate(0, 0.715, -0.494), paint)
  if (!detail) add(box(0.226, 0.045, 0.075, 0.018).translate(0, 0.761, -0.726), 0xac1617)
  add(box(0.17, 0.104, 0.012).rotateX(-0.29).translate(0, 0.602, -0.808), 0xf4f3df)
  add(box(0.26, 0.325, 0.395, 0.058).translate(0, 0.447, 0.01), black)
  add(axle(0.145, 0.35).translate(0, 0.417, -0.044), 0x42464b)
  add(box(0.333, 0.215, 0.24, 0.02).rotateX(0.28).translate(0, 0.613, 0.142), black)
  add(box(0.344, 0.255, 0.054, 0.018).rotateX(0.32).translate(0, 0.594, 0.303), rubber)
  add(rod(0.044, [0, 0.69, 0.467], [0, 0.91, 0.366]), black)
  add(rod(0.068, [-0.164, 0.268, -0.292], [-0.205, 0.428, -0.843], 0.089), steel)
  add(rod(0.062, [-0.205, 0.428, -0.843], [-0.21, 0.442, -0.864]), rubber)
  for (const s of [-1, 1]) {
    add(rod(0.034, [s * 0.098, 0.414, -0.163], [s * 0.122, radius, rear]), black)
    add(rod(0.025, [s * 0.114, 0.39, -0.178], [s * 0.069, 0.823, 0.376]), black)
    add(rod(0.021, [s * 0.114, 0.39, -0.178], [s * 0.118, 0.756, -0.64]), steel)
    add(rod(0.028, [s * 0.13, 0.36, -0.56], [s * 0.13, 0.72, -0.396]), bronze)
    add(axle(0.022, 0.136).translate(s * peg[0], peg[1] - 0.019, peg[2]), rubber)
    add(
      oval(0.029, 0.096, 0.192)
        .rotateX(-0.21)
        .translate(s * 0.171, 0.8, 0.066),
      black
    )
    if (!detail) continue
    add(
      tube(
        0.024,
        [s * 0.087, 0.619, 0.25],
        [s * 0.089, 0.46, 0.355],
        [s * 0.08, 0.247, 0.211],
        [-0.1, 0.223, -0.163],
        [-0.164, 0.268, -0.31]
      ),
      0x97795d
    )
    add(tube(0.008, [s * 0.147, 0.869, -0.068], [s * 0.208, 0.887, 0.157], [s * 0.152, 0.915, 0.327]), stripe)
    add(axle(0.091, 0.012).translate(s * 0.176, 0.416, -0.045), steel)
    for (let i = 0; i < 6; i++)
      add(
        axle(0.008, 0.013).translate(s * 0.18, 0.415 + 0.12 * sin((i * PI) / 3), -0.045 + 0.12 * cos((i * PI) / 3)),
        silver
      )
  }
  if (!detail) {
    add(rod(0.015, [0.103, 0.294, -0.186], [0.346, 0.028, -0.276]), black)
    return
  }
  for (let i = 0; i < 8; i++)
    add(
      box(0.347, 0.009, 0.22)
        .rotateX(0.28)
        .translate(0, 0.532 + i * 0.023, 0.116 + i * 0.007),
      steel
    )
  add(rod(0.073, [0, 0.99, 0.121], [0, 1.016, 0.121]), rubber)
  add(rod(0.063, [0, 1.01, 0.121], [0, 1.019, 0.121]), silver)
  add(box(0.023, 0.006, 0.06, 0.003).translate(0, 1.02, 0.121), steel)
}

function steering(add, detail) {
  for (const s of [-1, 1]) {
    const x = s * 0.109
    add(rod(0.023, [x, 0.389, 0.638], [x, 0.958, 0.375]), silver)
    add(rod(0.034, [x, 0.627, 0.528], [x, 0.949, 0.379]), bronze)
    add(oval(0.048, 0.024, 0.027).translate(s * 0.177, 0.837, 0.574), 0xff9926)
    if (!detail) {
      add(rod(0.012, [0, 0.931, 0.385], [s * grip[0], grip[1], grip[2]]), black)
      add(rod(0.01, [s * 0.235, 1.022, 0.31], [s * 0.477, 1.265, 0.36]), black)
      add(
        oval(0.098, 0.061, 0.035)
          .rotateY(s * 0.37)
          .translate(s * 0.477, 1.265, 0.36),
        rubber
      )
      add(axle(0.022, 0.137).translate(s * grip[0], grip[1], grip[2]), rubber)
    }
  }
  add(axle(0.041, 0.28).translate(0, 0.916, 0.395), black)
  add(axle(0.035, 0.27).translate(0, 0.678, 0.504), black)
  add(rod(0.121, [0, 0.777, 0.487], [0, 0.777, 0.627]), black)
  add(rod(0.105, [0, 0.777, 0.627], [0, 0.777, 0.648]), silver)
  add(rod(0.095, [0, 0.777, 0.648], [0, 0.777, 0.655]), 0xfff0cc)
}

function lower(add) {
  for (const s of [-1, 1]) {
    add(rod(0.034, [s * 0.109, radius, front], [s * 0.109, 0.53, 0.573]), black)
    add(box(0.051, 0.13, 0.07, 0.014).translate(s * 0.093, 0.387, front - 0.101), bronze)
  }
  add(
    new TorusGeometry(radius + 0.028, 0.012, 6, 36, 2.4)
      .rotateY(PI / 2)
      .rotateX((PI - 2.4) / 2)
      .scale(7, 1, 1)
      .translate(0, radius, front),
    paint
  )
}

function wheel(add, frontWheel, detail, z = 0, y = 0) {
  const width = frontWheel ? 0.065 : 0.087
  const at = (g, c) => add(g.translate(0, y, z), c)
  at(ring(radius - 0.056, 0.056, detail ? 56 : 24).scale(width / 0.056, 1, 1), rubber)
  at(ring(0.214, 0.018, detail ? 48 : 20).scale(2.7, 1, 1), black)
  at(axle(0.047, 0.209), steel)
  for (let i = 0; i < 6; i++) {
    const a = (PI * i) / 3
    at(box(0.036, 0.196, 0.026).rotateX(-0.15).translate(0, 0.114, 0).rotateX(a), black)
    if (detail) at(box(0.015, 0.102, 0.016).translate(0.057, 0.085, 0).rotateX(a), steel)
  }
  if (!detail) return
  at(ring(0.129, 0.024).scale(0.17, 1, 1).translate(0.057, 0, 0), silver)
  for (let i = 0; i < 24; i++) {
    const a = (i * PI) / 12
    at(axle(0.005, 0.011).translate(0.057, 0.137 * sin(a), 0.137 * cos(a)), black)
  }
  for (const s of [-1, 1]) at(ring(0.221, 0.004).translate(s * 0.043, 0, 0), paint)
}

export function parkedMotorcycle() {
  return geometry((add) => {
    body(add, false)
    steering(add, false)
    lower(add)
    wheel(add, false, false, rear, radius)
    wheel(add, true, false, front, radius)
  })
}

export function motorcycle(root, fork, metal, rider) {
  // Child of the same chassis as the rider. The pose solver supplies the
  // final head transform so the visor turns with the rider's gaze.
  rider.helmet = parts(root, metal, (add) => {
    add(oval(0.137, 0.163, 0.155).translate(0, 0.078, 0.014), black)
    add(oval(0.133, 0.088, 0.133).translate(0, 0.087, 0.071), 0x182732)
    add(oval(0.137, 0.056, 0.149).translate(0, 0.02, 0.048), black)
    add(oval(0.03, 0.161, 0.157).translate(0, 0.082, 0.013), paint)
    add(axle(0.025, 0.281).translate(0, 0.072, 0.012), steel)
    add(box(0.078, 0.016, 0.02, 0.005).translate(0, 0.017, 0.19), rubber)
  })
  rider.helmet.visible = false
  const tail = metal.clone()
  tail.emissive.setHex(0xf8210c)
  parts(root, tail, (add) => add(box(0.226, 0.045, 0.075, 0.018).translate(0, 0.761, -0.726), 0xac1617))
  parts(root, metal, (add) => body(add, true))
  parts(fork, metal, (add) => steering(add, true))
  const legs = parts(fork, metal, lower)
  const back = parts(root, metal, (add) => wheel(add, false, true))
  const frontWheel = parts(fork, metal, (add) => wheel(add, true, true))
  function draw(b) {
    tail.emissiveIntensity = 0.28 + 3.2 * b.bracing
    const f = b.fork || 0,
      r = b.shock || 0
    const pitch = (f - r) / (front - rear)
    const dz = -radius * pitch
    legs.position.set(0, f, dz)
    back.position.set(0, radius + r, rear + dz)
    frontWheel.position.set(0, radius + f, front + dz)
    back.rotation.x = b.wheel || 0
    frontWheel.rotation.x = b.frontWheel || 0
  }
  return {
    draw,
    dispose() {
      tail.dispose()
      rider.helmet = null
    }
  }
}
