// Both the view and the arm solver use the same eye in the banked frame.
// A little room behind the head keeps the forearms inside a flat screen.
import { clamp } from './motion.js'
const { abs, sin, cos, PI } = Math

export function saddlePitch(b) {
  if (b.fit.deck) return -0.43
  const forward = clamp(b.v / (b.fit.peg ? 22 : 10), 0, 1)
  return (b.fit.peg ? -0.31 : -0.35) + 0.036 * forward
}

export function saddleFov(b, aspect) {
  if (b.fit.deck) return 82
  const speed = abs(b.v)
  const base = (b.fit.peg ? 69 : 71) + Math.min(5, speed * 0.32)
  // Keep the outside grip in shot on a narrow phone.
  return Math.min(106, Math.max(base, (360 / PI) * Math.atan((b.fit.peg ? 0.76 : 0.64) / aspect)))
}

export function riderEye(b, eye) {
  const { fit, bracing, power, plant, roll } = b
  if (fit.deck) {
    return eye.set(
      fit.x - 0.27 * roll,
      1.71 - 0.125 * plant - bracing * 0.05 - (b.compression || 0) * 0.03,
      -0.232 + 0.015 * power - 0.024 * bracing
    )
  }
  const motor = !!fit.peg
  const phase = 2 * PI * b.phase
  const effort = motor ? 0 : power * clamp(b.v / 1.8, 0, 1)
  const load = b.loadShift || 0
  // The head floats over short bumps. The hands, chassis and road remain
  // mechanically linked, so there is no procedural shake at a standstill.
  const d = b.distance || 0
  const ripple = (b.soft ? 0.005 : b.paved ? 0.0025 : 0.0007) * clamp(abs(b.v) / 4, 0, 1)
  const bump = ripple * (sin(d * 5.2) + 0.42 * sin(d * 8.67))
  const bounce = -0.009 * cos(2 * phase) * effort + bump - 0.032 * (b.compression || 0)
  const tuck = motor ? clamp((b.v - 6) / 22, 0, 1) : effort * 0.4
  const y = (motor ? 1.49 : 1.445 + (fit.grip[1] - 0.985) * 0.64) - 0.036 * plant - 0.044 * tuck
  const z = fit.grip[2] - (motor ? 0.57 : 0.515)
  return eye.set(
    fit.x + 0.009 * sin(phase) * effort - 1.03 * (b.rock || 0) - 0.29 * roll - 0.011 * (b.bankRate || 0),
    y + bounce - 0.036 * bracing,
    z - 0.063 * load + 0.041 * tuck
  )
}
