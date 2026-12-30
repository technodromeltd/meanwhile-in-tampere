// Contacts in metres along a single oriented building edge. An edge provides
// the roof lip only. Every intermediate contact must come from facade geometry.
import { clamp } from './motion.js'

export const REACH = 1.94,
  STANDOFF = 0.39
const smooth = (t) => {
  t = clamp(t, 0, 1)
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a + (b - a) * t

export function contact(wall, feature, t = wall.t, handSpan = 0.235) {
  // Leave enough width for both hands, including at the edges of a window.
  const lo = feature?.lo ?? 0,
    hi = feature?.hi ?? wall.length
  const depth = feature?.depth ?? 0
  const span = Math.min(handSpan, (hi - lo) * 0.38)
  if (span < 0.085) return null
  if (feature) t = clamp(t, lo + span, hi - span)
  const dx = t - wall.t
  return {
    x: wall.x + dx * wall.tx + depth * wall.nx,
    y: feature?.y ?? wall.top,
    z: wall.z + dx * wall.tz + depth * wall.nz,
    t,
    depth,
    span,
    feature
  }
}

// Shoe targets in the frame of a fixed handhold (+X left, +Z into the
// facade). A toe on a shelf sits just behind its front edge. Otherwise the
// ball of the foot can brace against the wall, never creating a handhold.
function shoe(g, features, x, height, tolerance) {
  const y = g.y - REACH + height,
    depth = g.depth || 0
  let best,
    error = tolerance
  for (const f of features) {
    const dy = Math.abs(f.y - y)
    if (dy > error || Math.abs(f.depth - depth) > 0.26) continue
    const t = clamp(g.t - x, f.lo + 0.06, f.hi - 0.06)
    if (Math.abs(t - g.t + x) > 0.14) continue
    best = { x: g.t - t, y: f.y - g.y + 0.018, z: depth - f.depth + 0.034, shelf: true }
    error = dy
  }
  if (best) return best
  // Under an overhang a leg may have nothing within reach. Leave it
  // trailing from the hip instead of planting on an imaginary plane.
  if (depth > 0.29) return { x, loose: true }
  return { x, y: height - REACH, z: Math.max(0, depth - 0.02), shelf: false }
}

export function stance(g, drive, features = []) {
  return {
    drive,
    high: shoe(g, features, drive * 0.22, 0.695, 0.13),
    low: shoe(g, features, -drive * 0.165, 0.275, 0.18)
  }
}

export function catchPhase(m) {
  if (m.style === 'up') return mix(0.59, 0.89, Math.sqrt(clamp((m.grip.y - m.source.y - 0.24) / 1.54, 0, 1)))
  return m.style === 'plant' ? 0.88 : 0.9
}

// Match the vertical speeds on both sides of a transfer, including when
// adjacent windows have different heights. The two drives overlap at mid-pull.
export function pullHeight(t, height, duration, entry, exit) {
  const s = t * (1 - t)
  return height * (smooth(t) - 0.32 * s * s * Math.sin(4 * Math.PI * t)) + duration * s * ((1 - t) * entry - t * exit)
}

// The clearance sweep and the live controller must evaluate the same path.
export function boundPath(m, phase, out) {
  const a = m.from,
    b = m.to,
    w = m.wall
  if (m.style === 'up' || m.style === 'plant') {
    const plant = m.style === 'plant'
    const t = plant ? smooth(phase * (1.55 - 0.55 * phase)) : smooth(phase)
    const push = plant ? -0.035 : -0.065 * Math.sin(Math.PI * phase) + 0.032 * Math.sin(2 * Math.PI * phase)
    const offset = push * 4 * phase * (1 - phase)
    out.x = mix(a.x, b.x, t) + w.nx * offset
    out.z = mix(a.z, b.z, t) + w.nz * offset
    out.y = a.y + pullHeight(phase, b.y - a.y, m.duration, m.entry || 0, m.exit || 0)
    return t
  }
  const across = m.style === 'across'
  const t = across ? clamp((phase - 0.16) / 0.84, 0, 1) : clamp((phase - 0.18) / 0.72, 0, 1)
  const load = smooth(phase / (across ? 0.16 : 0.18))
  const push = m.source ? 0.095 : 0
  const arch = 4 * t * (1 - t)
  const flight = m.duration * (across ? 0.84 : 0.72)
  const horizontal = m.source ? t : t + 0.16 * arch
  const bulge = arch * m.arc
  out.x = mix(a.x, b.x, horizontal) + w.nx * bulge
  out.z = mix(a.z, b.z, horizontal) + w.nz * bulge
  out.y = mix(a.y - push * load, b.y, t) + 0.5 * 11.6 * flight * flight * t * (1 - t)
  return t
}

export class Holds {
  constructor(game, handholds) {
    this.game = game
    this.handholds = handholds
    this.sample = {}
  }

  near(b, min, max, radius) {
    return this.handholds?.near(b, min, max, radius) || []
  }

  lip(b) {
    // The projected tin edge is often several decimetres in front of the
    // collision plane. Follow the real edge when the renderer provides one.
    const trim = this.near(b, b.top - 0.48, b.top + 0.51, 0).find((g) => g.kind === 'eave')
    return contact(b, trim || this.game.map.overhang(b))
  }

  // When there is no place for the feet across a street, intersect the
  // intended flight line with a facing facade. Solve for a hand catch
  // before committing the player. No homing or corrections during flight.
  acrossGap(x, z, speed, gravity) {
    const { game } = this,
      p = game.S.p
    let best
    for (const b of game.map.walls(p.x + x * 5, p.z + z * 5, p.y, 5.3)) {
      const into = -(x * b.nx + z * b.nz)
      if (into < 0.6) continue
      const distance = ((p.x - b.x) * b.nx + (p.z - b.z) * b.nz) / into
      if (distance < 1.65 || distance > 10 || distance >= (best?.distance ?? Infinity)) continue
      const shift = (p.x + x * distance - b.x) * b.tx + (p.z + z * distance - b.z) * b.tz
      if (b.t + shift < 0.26 || b.t + shift > b.length - 0.26) continue
      const wall = game.map.along(b, shift, p.y)
      if (!wall) continue
      const choices = [this.lip(wall)]
      for (const f of this.near(wall, p.y - 0.8, p.y + 3.3, 0.14)) choices.push(contact(wall, f))
      for (const grip of choices) {
        if (!grip || Math.abs(grip.t - wall.t) > 0.26) continue
        const time = (distance - (grip.depth + 0.53) / into) / speed
        if (time < 0.24 || time > 1.27) continue
        const height = p.y + REACH - grip.y
        const vy = (time * gravity) / 2 - height / time
        if (vy < 2.45 || vy > 5.65 || vy - time * gravity < -9.5) continue
        if (!game.clear(grip.x + wall.nx * STANDOFF, grip.y - REACH, grip.z + wall.nz * STANDOFF)) continue
        best = { grip, distance, height, vy }
        break
      }
    }
    return best
  }

  // Check a candidate at the actual projected lip, not at the footprint.
  // A balcony slab above a window can block the path to the window below it.
  plan(b, grip, source, style, speed, entry = 0) {
    const { game } = this,
      p = game.S.p
    const to = { x: grip.x + b.nx * STANDOFF, y: grip.y - REACH, z: grip.z + b.nz * STANDOFF }
    const dy = to.y - p.y,
      distance = Math.hypot(to.x - p.x, to.z - p.z)
    const up = style === 'up'
    const duration = up
      ? clamp(0.35 + dy * 0.285 + distance * 0.12, 0.43, 1.06)
      : style === 'catch'
        ? 0.19
        : clamp(0.29 + Math.abs(dy) * 0.205 + distance * 0.156, 0.36, 0.88)
    const arc = source ? 0.092 + Math.min(0.18, distance * 0.11) : 0.042
    const dir = (grip.x - p.x) * b.tx + (grip.z - p.z) * b.tz
    const side = up ? source.stance?.drive || -game.lead : Math.abs(dir) > 0.08 ? Math.sign(dir) : -game.lead
    const exit = up || style === 'plant' ? clamp((1.3 * dy) / duration, 0, 1.14) : 0
    const plan = {
      from: { x: p.x, y: p.y, z: p.z },
      to,
      wall: b,
      grip,
      source,
      style,
      side,
      speed,
      duration,
      entry,
      exit,
      travel: 0,
      arc,
      impact:
        style === 'catch' ? Math.max(1, -game.S.vy) : Math.max(1.2, 0.36 * 11.6 * duration - dy / (0.72 * duration))
    }
    const ledges = this.near(b, Math.min(to.y, p.y) - 0.05, Math.max(to.y, p.y) + 2.1, distance + 0.24).filter(
      (f) => f.kind === 'balcony' || f.kind === 'canopy'
    )
    const n = Math.ceil(6 * (distance + Math.abs(dy))) + 2
    const q = this.sample
    for (let i = 1; i <= n; i++) {
      boundPath(plan, i / n, q)
      if (!game.clear(q.x, q.y, q.z, -1, 1.83)) return null
      for (const f of ledges) {
        if (q.y > f.y || q.y + 1.83 < f.y - 0.1) continue
        const x = q.x - b.x,
          z = q.z - b.z,
          t = b.t + x * b.tx + z * b.tz
        if (t > f.lo - 0.2 && t < f.hi + 0.2 && x * b.nx + z * b.nz < f.depth + 0.21) return null
      }
    }
    const features = this.near(b, grip.y - REACH, grip.y - 0.95, 0.44)
    grip.stance = stance(grip, -side, features)
    if (source && (!source.stance || (up && dy > 1.18))) {
      // Reuse the exact landing stance across an uninterrupted sequence.
      // A shimmy or a corner may have changed the lower contacts.
      const below = this.near(b, source.y - REACH, source.y - 0.42, distance + 0.45)
      source.stance ??= stance(source, side, below)
      if (up && dy > 1.18) {
        const x = -side * 0.22 - dir * 0.35
        const brace = shoe(source, below, x, 0.74 + 0.33 * dy, 0.085)
        if (!brace.loose) plan.brace = brace
      }
    }
    return plan
  }

  // A standing jump, a running wall plant and a mid-air grab have different
  // reach envelopes. Air grabs never give another wall plant for free.
  approach(b, flying) {
    const { game } = this,
      { S } = game,
      p = S.p
    const min = p.y + (flying ? 1.43 : REACH)
    const max = p.y + (flying ? 2.09 : 2.68 + Math.min(0.76, S.speed * 0.12))
    const maxSide = flying ? 0.48 : 0.68
    const features = this.near(b, min, max, maxSide)
    const choices = []
    const consider = (f) => {
      const g = f ? contact(b, f) : this.lip(b)
      if (!g || g.y < min || g.y > max || g.y > b.top + 0.51) return
      const x = p.x - g.x,
        z = p.z - g.z
      const d = x * b.nx + z * b.nz,
        side = Math.abs(x * b.tx + z * b.tz)
      if (side > maxSide || d < 0.035 || d > (flying ? 0.67 : 0.71 + S.speed * 0.065)) return
      if (g.y - REACH < b.base - 0.05) return
      const rise = g.y - p.y - REACH
      if (!flying && rise > 0.52 && (rise / (max - p.y - REACH)) ** 2 + (side / 1.18) ** 2 > 1.01) return
      const score = side * 1.4 + (flying ? Math.abs(rise) : -rise * 0.5) + d * 0.18
      choices.push({ g, score })
    }
    if (b.top < max + 0.5) consider(null)
    for (const f of features) if (f.kind !== 'eave') consider(f)
    for (const { g } of choices.sort((a, b) => a.score - b.score)) {
      const wall = game.map.along(b, g.t - b.t, p.y)
      if (!wall) continue
      const plan = this.plan(wall, g, null, flying ? 'catch' : 'plant', S.speed)
      if (plan) return plan
    }
    return null
  }

  next(m, style, sign = 0) {
    const { game } = this,
      b = m.wall,
      source = m.grip
    const across = style === 'across',
      down = style === 'down'
    const options = []
    // Allow full-length jumps along the face only with explicit side input.
    // Forward input tolerates a small misalignment with the next window.
    const consider = (feature) => {
      if (feature && source.feature && feature.id === source.feature.id) return
      // Bring the hands together to catch the nearest end of a distant
      // window. Both wrists still have to fit on the actual trim.
      const narrow = across && feature && Math.max(feature.lo - b.t, b.t - feature.hi) > 2.25
      const g = feature ? contact(b, feature, b.t, narrow ? 0.13 : 0.235) : this.lip(b)
      if (!g || g.y > b.top + 0.51 || g.y < b.base + REACH - 0.04) return
      const dy = g.y - source.y,
        dt = g.t - source.t,
        side = Math.abs(dt)
      const reach = Math.hypot(dt, g.depth - source.depth)
      if (across) {
        if (dt * sign < 0.32 || dy > 1.12 || dy < -1.65 || reach > 2.52) return
      } else {
        if (down ? dy > -0.25 : dy < 0.25) return
        if (side > 0.77) return
      }
      if ((dy / (dy > 0 ? 2.2 : 2.68)) ** 2 + (reach / 2.56) ** 2 > 1.01) return
      const score = across
        ? Math.abs(dy) + reach * 0.17
        : side * 1.8 + Math.abs(g.depth - source.depth) + Math.abs(Math.abs(dy) - 1.42) * 0.6
      options.push({ g, score })
    }
    if (!across && !down && b.top < source.y + 2.7) consider(null)
    for (const f of this.near(b, source.y - 2.69, source.y + 2.21, across ? 2.55 : 0.8)) {
      if (f.kind !== 'eave') consider(f)
    }
    for (const { g } of options.sort((a, b) => a.score - b.score)) {
      const wall = game.map.along(b, g.t - b.t, game.S.p.y)
      if (!wall) continue
      const plan = this.plan(wall, g, source, style, 0, m.exit)
      if (plan) return plan
    }
    return null
  }
}
