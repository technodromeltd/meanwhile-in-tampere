import { Vector3 } from 'three'
import { pedalAngle, pedalPosition, rake, steeringPivot } from './cyclefit.js'

const { abs, sin, cos, min, max, PI } = Math
const mix = (a, b, t) => a + (b - a) * t

// Use the player skeleton's existing two-link solvers. Targets are in the
// moving frame of the bike, hull or carriage, before pitch and bank.
export function riderPoses(sides, torso, hand, foot) {
  const axis = new Vector3(0, 1, -rake).normalize(),
    pivot = new Vector3(),
    p = new Vector3()
  function bike(b) {
    const { fit, plant, bracing, power, steer } = b
    const [gx, gy, gz] = fit.grip,
      [height, back] = fit.seat
    const spin = b.phase * 2 * PI,
      sway = sin(spin) * power
    const push = power * (0.5 - 0.5 * cos(2 * spin))
    const walking = min(1, max(0, -b.v * 2.5) + abs(b.yawRate) * plant)
    const drop = max(0, height - gy + 0.128)
    const reach = abs(steer) * drop
    const lean = 0.405 - (gy - 1) * 0.82 + power * 0.13 - plant * 0.16 + bracing * 0.07 + drop * 2.3
    torso(
      mix(height + 0.102 + 0.016 * push - reach * 0.39, 0.868, plant),
      lean,
      sway * 0.045 + 0.16 * b.roll,
      steer * 0.58 + 0.036 * sway,
      0.034 - lean * 0.18,
      fit.x + sway * 0.021 + plant * 0.053,
      back + 0.05 + drop * 0.34 + 0.36 * reach + plant * 0.108 - 0.032 * bracing,
      0.06,
      0.68 * steer
    )
    steeringPivot(fit, pivot)
    for (const side of sides) {
      const s = side.s,
        turn = pedalAngle(b, s)
      p.set(fit.x + s * gx, gy, gz)
        .sub(pivot)
        .applyAxisAngle(axis, steer)
        .add(pivot)
      hand(side, p.x, p.y + 0.044, p.z - 0.059, 0.44, s * 0.32, 0.52, 0.1, 1.65)
      pedalPosition(b, s, p)
      const down = plant * (s > 0 ? 1 : walking)
      const step = b.step * 2 * PI + (s > 0 ? 0 : PI)
      const pitch = (0.105 + 0.185 * sin(turn - 0.6)) * (1 - down)
      const y = p.y + 0.109 + 0.097 * sin(pitch),
        z = p.z - 0.095 + 0.1 * sin(pitch)
      foot(
        side,
        mix(p.x, fit.x + s * 0.255, down),
        mix(y, 0.104 + walking * max(0, sin(step)) * 0.098, down),
        mix(z, -0.115 + 0.156 * walking * cos(step), down),
        pitch,
        0,
        0.087
      )
    }
  }
  function roof(r, time) {
    const stride = min(1, abs(r.sway) * 0.7),
      step = r.phase * 2 * PI
    const bob = 0.014 * sin(time * 4) + 0.026 * stride * cos(2 * step)
    torso(0.65 + bob - 0.075 * r.pace, 0.52 + r.pace * 0.27, -0.08 * r.sway, 0.19, -0.05, 0, -0.12)
    for (const side of sides) {
      const s = side.s,
        lift = max(0, s * sin(step)) * stride
      foot(side, 0.24 * s, 0.108 + 0.092 * lift, 0.224 * s, 0, 0, 0.18)
      hand(side, 0.38 * s, 0.57 - 0.17 * r.pace + 0.042 * s * sin(time * 3), 0.35 - s * 0.12)
    }
  }
  function sail(b) {
    const deck = b.L * 0.1,
      aft = -b.L * 0.345
    torso(deck + 0.43, 0.31, 0.44 * b.roll, -0.22, -0.02, -0.32, aft)
    for (const side of sides) {
      const s = side.s
      foot(side, -0.31 + s * 0.185, deck + 0.12, aft + 0.39 + 0.075 * s)
      if (s > 0) hand(side, 0.02 - 0.2 * b.steer, deck + 0.54, aft + 0.49, 0.31)
      else hand(side, -0.55, deck + 0.52, aft + 0.35)
    }
  }
  return { bike, roof, sail }
}
