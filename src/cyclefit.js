// Measurements of the street models, in metres in the model's +Z frame.
// Shared by the visible hardware, tyre contact model and player skeleton.
export const fits = {
  bike0: {
    x: 0,
    radius: 0.3415,
    rear: -0.553,
    front: 0.568,
    crank: [0.33, -0.095],
    seat: [0.866, -0.24],
    grip: [0.25, 0.985, 0.215]
  },
  bike1: {
    x: 0.017,
    radius: 0.35,
    rear: -0.564,
    front: 0.569,
    crank: [0.299, -0.092],
    seat: [0.899, -0.256],
    grip: [0.262, 1.115, 0.17]
  },
  bike2: {
    x: 0,
    radius: 0.337,
    rear: -0.56,
    front: 0.566,
    crank: [0.302, -0.092],
    seat: [0.93, -0.265],
    grip: [0.19, 0.975, 0.18]
  }
}
// Upright street motorcycle. Pegs are fixed to the chassis, independent
// of the rear wheel. Grip centres include the straight part of the throttle.
export const motorcycleFit = {
  x: 0,
  radius: 0.317,
  front: 0.706,
  rear: -0.706,
  seat: [0.792, -0.213],
  peg: [0.195, 0.33, -0.12],
  grip: [0.341, 1.076, 0.239],
  rake: 0.462,
  offset: 0.063
}
export const scooterFit = {
  x: 0,
  radius: 0.14,
  rear: -0.432,
  front: 0.444,
  deck: 0.183,
  grip: [0.173, 1.165, 0.213],
  rake: 0.21,
  offset: 0.016
}
export const crankLength = 0.166,
  pedalWidth = 0.116,
  rake = 0.32
export const pedalAngle = (b, s) => 2 * Math.PI * b.phase + (s === 1 ? 0 : Math.PI)
export function pedalPosition(b, s, p) {
  const { x, crank } = b.fit,
    a = pedalAngle(b, s)
  return p.set(x + s * pedalWidth, crank[0] + crankLength * Math.cos(a), crank[1] + crankLength * Math.sin(a))
}
// The head tube passes just behind the front axle. Both bar ends turn
// around this same inclined axis, so the outside hand reaches forward.
export function steeringPivot(fit, p) {
  return p.set(fit.x, fit.radius, fit.front - (fit.offset ?? 0.071))
}
export function steeringAxis(fit, p) {
  return p.set(0, 1, -(fit.rake ?? rake)).normalize()
}

// steer describes the path of the contact patch. The bars rotate about a
// raked headstock. Give the visible front tyre some slip under cornering
// load, exaggerated a little for a flat screen and tapered at high speed.
// Leave the path, lean and low-speed steering stops in the physics solver.
export function barAngle({ fit, steer, v, yawRate }) {
  if (!fit.peg) return steer
  const load = Math.max(-1, Math.min(1, (v * yawRate) / 6.85))
  const slip = (0.147 * load) / (1 + (v / 22) ** 2)
  const angle = Math.atan(Math.tan(steer) * Math.hypot(1, fit.rake)) + slip
  return Math.max(-0.61, Math.min(0.61, angle))
}
