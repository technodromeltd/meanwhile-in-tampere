import { Quaternion, Vector3 } from 'three'
import { barAngle, pedalAngle, pedalPosition, steeringAxis, steeringPivot } from './cyclefit.js'

const { abs, sin, cos, min, max, PI } = Math
const mix = (a, b, t) => a + (b - a) * t

// Use the player skeleton's existing two-link solvers. Targets are in the
// moving frame of the bike, hull or carriage, before pitch and bank.
export function riderPoses(sides, torso, hand, foot) {
  const axis = new Vector3(),
    pivot = new Vector3(),
    p = new Vector3(),
    bar = new Quaternion()
  function handlebars(b) {
    const { fit, roll, bracing, eyeLocal, power, shift } = b
    const [x, y, z] = fit.grip
    steeringPivot(fit, pivot)
    bar.setFromAxisAngle(steeringAxis(fit, axis), barAngle(b))
    for (const side of sides) {
      const s = side.s
      // Rotate the whole grip, including the offset from the palm to the
      // wrist. Let the inside elbow fold while the outside arm extends.
      // Roll the right hand about the twist grip, keeping the fingers
      // wrapped around the same point as the wrist moves.
      const throttle = fit.peg && s < 0 ? -0.29 * power : 0
      const lever = fit.peg && s > 0 ? Math.min(1, (shift || 0) * 8) : bracing
      p.set(
        fit.x + s * x,
        y + 0.04 * cos(throttle) + 0.069 * sin(throttle),
        z - 0.069 * cos(throttle) + 0.04 * sin(throttle)
      )
        .sub(pivot)
        .applyQuaternion(bar)
        .add(pivot)
      const spread = 0.43 + s * roll * 0.38 + bracing * 0.15
      hand(side, p.x, p.y, p.z, 0, -s * 0.08, spread, 0.25 + throttle, 1.23, bar, eyeLocal, lever)
    }
  }
  // The vehicle transform already applies the entire bank. Keep the pelvis
  // over the contact points and let the eyes track the exit of the turn.
  const gaze = (b) => 0.31 * b.steer + 0.36 * b.yawRate + 0.052 * (b.bankRate || 0)
  function bike(b) {
    const { fit, plant, bracing, power, steer } = b
    const gy = fit.grip[1],
      [height, back] = fit.seat
    const spin = b.phase * 2 * PI,
      sway = sin(spin) * power
    const push = power * (0.5 - 0.5 * cos(2 * spin))
    const walking = min(1, max(0, -b.v * 2.5) + abs(b.yawRate) * plant)
    const drop = max(0, height - gy + 0.128)
    const reach = abs(steer) * drop
    const load = abs(b.roll) + (b.compression || 0)
    const lean = 0.44 - (gy - 1) * 0.82 + power * 0.11 - plant * 0.16 + bracing * 0.11 + drop * 1.75 + load * 0.14
    torso(
      mix(height + 0.102 + 0.016 * push - reach * 0.39 - 0.024 * load, 0.868, plant),
      lean,
      0.032 * sway + 0.34 * b.roll,
      steer * 0.58 + 0.09 * b.roll + 0.042 * sway,
      0.06 - lean * 0.13,
      fit.x + sway * 0.016 + plant * 0.053 + 0.024 * b.roll,
      back + 0.05 + drop * 0.34 + 0.36 * reach + plant * 0.108 - 0.046 * bracing,
      0.06,
      gaze(b),
      0.84 * b.roll
    )
    handlebars(b)
    for (const side of sides) {
      const s = side.s,
        turn = pedalAngle(b, s)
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
        0.087 + 0.13 * max(0, s * b.roll)
      )
    }
  }
  function motorcycle(b) {
    const { fit, roll, plant, bracing } = b
    const steer = barAngle(b)
    const [height, back] = fit.seat
    const [width, y, z] = fit.peg
    const tuck = min(1, max(0, (b.v - 6) / 22))
    const walk = min(1, max(0, -b.v * 2) + abs(b.yawRate) * plant)
    const lean = 0.37 + 0.27 * tuck + 0.09 * bracing + 0.11 * abs(steer)
    // Keep weight on the saddle and let the shoulders follow the turn.
    // The inside knee opens slightly, the outside knee holds the tank.
    torso(
      height + 0.105 - 0.037 * plant - 0.021 * (b.compression || 0),
      lean,
      0.22 * roll,
      0.61 * steer + 0.085 * roll,
      0.03 - 0.1 * tuck,
      0.036 * roll + 0.032 * plant,
      back + 0.025 + 0.08 * abs(steer) - 0.02 * bracing,
      0.06,
      gaze(b),
      0.78 * roll
    )
    handlebars(b)
    for (const side of sides) {
      const s = side.s,
        down = plant * (s > 0 ? 1 : walk)
      const step = b.step * 2 * PI + (s > 0 ? 0 : PI)
      foot(
        side,
        s * mix(width, 0.317, down),
        mix(y + 0.108, 0.104 + walk * max(0, sin(step)) * 0.069, down),
        mix(z - 0.083, back + 0.105 + 0.134 * walk * cos(step), down),
        0.04 * (1 - down),
        0,
        0.24 + 0.24 * max(0, s * roll)
      )
    }
  }
  function scooter(b) {
    const { fit, roll, steer, bracing, plant } = b
    const push = b.power * max(0, 1 - abs(b.v) / 6)
    const crouch = bracing * 0.078 + abs(roll) * 0.17 + (b.compression || 0) * 0.065
    const pitch = 0.2 + push * 0.23 + crouch * 1.75
    const hips = -0.137 - 0.065 * bracing + 0.032 * push
    torso(
      mix(1.015 - crouch, 0.851, plant),
      pitch,
      roll * 0.43,
      0.57 * steer - 0.09,
      0.02,
      0.016 + 0.025 * roll,
      hips,
      0.02,
      gaze(b),
      roll * 0.88
    )
    handlebars(b)
    const step = b.step * 2 * PI,
      walk = min(1, max(0, -b.v * 2) + abs(b.yawRate) * plant)
    const lift = 4 * plant * (1 - plant),
      deck = fit.deck + 0.104
    for (const side of sides) {
      // Stagger the feet on the narrow deck. Sweep the free foot back on
      // launch and lift it clear of the edge before bringing it inboard.
      if (side.s > 0) foot(side, 0.016, deck, 0.016, 0, 0, 0.04)
      else
        foot(
          side,
          -0.024 - 0.16 * plant - 0.05 * lift,
          mix(deck, 0.104 + walk * 0.078 * max(0, sin(step)), plant) + 0.088 * lift,
          mix(-0.232, -0.06 - (b.kick || 0) + walk * 0.174 * cos(step), plant),
          0.28 * lift,
          0,
          0.11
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
  return { bike, motorcycle, scooter, roof, sail }
}
