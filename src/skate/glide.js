// Metres along the route, seconds, and signed distances in the skater's frame.
// Negative is left on both legs of the trip. The planted foot is opposite the
// direction of travel during a push. Holding an edge never adds a second kick.
export const LENGTH = 1500,
  BEAT = 1.32,
  DRIVE = 0.68,
  EDGE = 2.24
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export function ease(a, b, x) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export function journey(back = false, preview = false) {
  return {
    back,
    preview,
    s: preview ? LENGTH - 65 : 0,
    speed: preview ? 7 : 0,
    time: 0,
    last: -Infinity,
    side: 0,
    pushingFoot: 0,
    chain: 0,
    best: 0,
    strokes: 0,
    perfect: false,
    offset: 0,
    lateral: 0,
    arrived: false,
    impulse: 0,
    power: 0
  }
}

export function push(r, side) {
  const gap = r.time - r.last
  if (r.arrived || gap < 0.28 || (side === r.side && r.speed > 0.06)) return false
  const error = Math.abs(gap - BEAT)
  const clean = error < 0.22
  r.perfect = error < 0.105
  r.chain = clean ? r.chain + 1 : 0
  r.best = Math.max(r.best, r.chain)
  r.strokes++
  r.side = side
  r.pushingFoot = -side
  r.last = r.time

  // A full extension gives more purchase. A gentle recovery after a long
  // coast still works, while short chopping strokes lose most of their drive.
  const quality = Math.exp(-((error / 0.23) ** 2))
  const extension = ease(0.28, 1.08, gap) * clamp(gap / BEAT)
  r.power = extension * (0.7 + 0.3 * quality + 0.13 * ease(0, 5, r.chain))
  r.impulse = (1.94 * r.power) / (1 + (r.speed / 5.1) ** 1.45)
  return true
}

export function advance(r, dt, brake = false, held = false) {
  if (r.arrived) return
  if (brake) r.impulse = 0
  while (dt > 1e-8) {
    const h = Math.min(dt, 1 / 120)
    dt -= h
    r.time += h
    const age = r.time - r.last
    if (age > BEAT + 0.22 || brake) r.chain = 0

    // Integrate the whole push over the contact phase. Both ends of the
    // force curve taper to zero, with the strongest pressure at mid-stroke.
    const impulse = r.impulse * (ease(0, DRIVE, age) - ease(0, DRIVE, age - h))
    const wind = Math.sin((r.s / LENGTH) * Math.PI) ** 2 * (r.back ? -1.05 : 1.05)
    const v = r.speed
    const drag = 0.043 + 0.0056 * (v + wind) * Math.abs(v + wind)
    r.speed = Math.max(0, v + impulse - h * (drag + (brake ? 3.4 : 0)))
    r.speed = Math.min(r.speed, Math.sqrt(4.6 * (LENGTH - r.s)))

    // Carve onto the new edge and carry momentum after the key comes up.
    // The snowbanks flatten the angle progressively, without bouncing back.
    const steer = brake ? 0 : held ? 1 : 1 - ease(0.45, 0.88, age)
    const bank = 1 - ease(EDGE - 1, EDGE, r.side * r.offset)
    const approach = ease(2, 26, LENGTH - r.s)
    const cross = r.side * steer * Math.min(1.24, r.speed * 0.52) * bank
    const goal = approach * cross - (1 - approach) * r.offset * 1.35
    r.lateral += (goal - r.lateral) * (1 - Math.exp(-h * (brake ? 8 : steer ? 5 : 2.85)))
    r.offset = clamp(r.offset + r.lateral * h, -EDGE, EDGE)
    r.s += ((v + r.speed) * h) / 2
    if (r.s >= LENGTH - 0.12) {
      r.s = LENGTH
      r.arrived = true
      r.speed = r.lateral = 0
      return
    }
  }
}

export const split = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
