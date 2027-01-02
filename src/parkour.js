import { Obstacles } from './parkourprops.js'
import { Holds, contact, boundPath, pullHeight, REACH, STANDOFF } from './parkourholds.js'
import { clamp, ease } from './motion.js'

// Feet in metres, upright capsule, forward -Z. A handhold is an actual point
// on a facade, not an animation offset. Camera yaw and body yaw are independent.
const GRAVITY = 11.6
const mix = (a, b, u) => a + (b - a) * u
const smooth = (t) => {
  t = clamp(t, 0, 1)
  return t * t * (3 - 2 * t)
}
const yawOf = (x, z) => Math.atan2(-x, -z)
const point = (x, y, z) => ({ x, y, z })
const sideOf = (h, p) => (p.x - h.x) * h.nx + (p.z - h.z) * h.nz
const impactTime = (height, vy) => (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAVITY * height))) / GRAVITY
// Use the very same arc for the overhead clearance sweep and the animation.
function vaultY(a, b, top, near, far, t) {
  const up = Math.min(near, 0.5),
    down = Math.max(0.5, far)
  const peak = top + 0.08 + 0.14 * Math.sin(Math.PI * t)
  return t < up ? mix(a, peak, 1 - (1 - t / up) ** 2) : t > down ? mix(peak, b, ((t - down) / (1 - down)) ** 2) : peak
}

export function walkInput(yaw, K, input) {
  const an = Math.hypot(input.x || 0, input.y || 0)
  const f = an > 0.2 ? -input.y : Number(!!(K.KeyW || K.ArrowUp)) - Number(!!(K.KeyS || K.ArrowDown))
  const s = an > 0.2 ? input.x : Number(!!(K.KeyD || K.ArrowRight)) - Number(!!(K.KeyA || K.ArrowLeft))
  const l = Math.hypot(f, s) || 1,
    sn = Math.sin(yaw),
    c = Math.cos(yaw)
  const run = !!(K.ShiftLeft || K.ShiftRight),
    held = !!(K.Space || K.jumpTap)
  const down = !!(K.ControlLeft || K.ControlRight || K.lowerTap || K.padLower)
  if (K.jumpTap || K.lowerTap) K.jumpTap = K.lowerTap = false
  return {
    f,
    s,
    x: (-sn * f + c * s) / l,
    z: (-c * f - sn * s) / l,
    moving: !!(s || f),
    run,
    held,
    down,
    top: run ? 7.6 : an > 0.2 ? 0.8 + 2.2 * an : 2.3
  }
}

export class Parkour {
  constructor({ S, W, map, handholds, solids, solid, body, outer }) {
    Object.assign(this, { S, W, map, solid, body, outer })
    this.props = new Obstacles(solids)
    this.holds = new Holds(this, handholds)
    this.reset()
  }

  reset() {
    this.S.parkour = null
    this.buffer = this.grace = this.lock = this.heldFor = 0
    this.holding = this.usedWall = this.pending = false
    this.vx = this.vz = 0
    this.lead = 1
  }

  // Floor queries have a height limit. A roof above an arcade or the next
  // storey over a door never pulls somebody walking underneath onto it.
  floor(x, z, y, step = 0.42) {
    let g = this.solid(x, z, y)
    if (y > g + 0.65) {
      const roof = this.map.roof(x, z)
      if (roof && roof.y <= y + step) g = Math.max(g, roof.y)
    }
    return this.props.floor(x, z, y + step, g)
  }

  // The floor under somebody at this very place. The ground answers with every deck up to 1.7 m above the feet, so who
  // walked up a slope or jumped under a low bridge came to stand on top of it.
  under(x, y, z, step = 0.42) {
    const g = this.floor(x, z, y, step)
    return g > y + 0.61 ? this.floor(x, z, y - 1.1, step + 1.1) : g
  }

  // step: how far above the feet a roof may lie to be stepped on, the same as in floor(). Were it more here, somebody
  // in the air could pass the edge of a roof a little below its top and fall into the house.
  blocked(x, y, z, step = 0.42) {
    return !!this.W.inside(x, z, y + step - 0.02) && (this.map.roof(x, z)?.y ?? Infinity) > y + step
  }

  clear(x, y, z, ignored, tall) {
    return (
      !this.blocked(x, y, z) &&
      this.props.clear(x, y, z, ignored, tall) &&
      this.solid(x, z, y) <= y + 0.45 &&
      this.W.open(x, z)
    )
  }

  start(kind, yaw, duration, data) {
    const S = this.S,
      p = S.p
    this.buffer = 0
    this.pending = false
    S.face = yaw
    S.held = 0
    S.on = kind === 'land' || kind === 'roll'
    S.vy = 0
    S.parkour = { kind, yaw, duration, elapsed: 0, phase: 0, side: 0, from: point(p.x, p.y, p.z), ...data }
    return S.parkour
  }

  launch(x, z, vy, kind = 'jump', height = 0) {
    const S = this.S
    const yaw = Math.hypot(x, z) < 0.1 ? (S.face ?? S.yaw) : yawOf(x, z)
    this.start(kind, yaw, Math.max(0.35, impactTime(height, vy)), {
      rise: vy,
      speed: Math.hypot(x, z),
      side: Math.cos(S.ph || 0) > 0 ? 1 : -1,
      reach: 0
    })
    this.vx = x
    this.vz = z
    S.speed = Math.hypot(x, z)
    S.vy = vy
    this.grace = 0
  }

  step(dt, u) {
    if (!(dt > 0)) return
    const S = this.S
    if (u.held && !this.holding) {
      this.buffer = 0.16
      this.heldFor = 0
      // Holding freerun from rest waits for an obstacle. A fresh press in stride jumps immediately.
      this.pending = u.run && u.moving && S.on && !S.parkour && S.speed < 1
    }
    if (!u.held && this.pending && this.heldFor < 0.16) this.pending = false
    this.holding = u.held
    const n = Math.ceil(Math.min(dt, 0.05) * 90)
    for (let i = 0; i < n; i++) {
      const h = Math.min(dt, 0.05) / n
      this.tick(h, u)
      if (S.down || S.climb || S.mode !== 'walk') {
        this.reset()
        break
      }
      this.buffer = Math.max(0, this.buffer - h)
      this.lock = Math.max(0, this.lock - h)
      if (u.held) this.heldFor += h
    }
  }

  tick(h, u) {
    const S = this.S,
      m = S.parkour
    if (m) {
      m.elapsed += h
      m.phase = Math.min(1, m.elapsed / m.duration)
      switch (m.kind) {
        case 'vault':
        case 'mantle':
          this.cross(m)
          if (m.elapsed > m.duration) this.walk(m.elapsed - m.duration, u)
          return
        case 'bound':
          return this.bound(m, u)
        case 'hang':
          return this.wall(m, h, u)
        case 'wallrun':
          return this.runWall(m, h, u)
        case 'jump':
        case 'drop':
          return this.air(m, h, u)
        case 'roll':
        case 'land':
          if (m.phase >= 1) S.parkour = null
          break
      }
    }
    this.walk(h, u)
  }

  walk(h, u) {
    const S = this.S,
      p = S.p,
      m = S.parkour,
      rolling = m?.kind === 'roll' && m.phase < 0.77
    const g = this.under(p.x, p.y, p.z)
    if (p.y > g + 0.52) {
      this.launch((S.mx || 0) * S.speed, (S.mz || 0) * S.speed, Math.min(0, S.vy), 'drop', p.y - g)
      return
    }
    S.on = true
    if (rolling) {
      S.speed += (m.speed * (1 - 0.37 * m.phase) - S.speed) * ease(8, h)
    } else if (u.moving) {
      // Redirect a running stride over several steps. A sharp cut or a
      // reversal has to spend forward momentum before the next takeoff.
      const mx = S.mx || 0,
        mz = S.mz || 0
      const turn = 1 - clamp(mx * u.x + mz * u.z, -1, 1)
      const k = ease(5.5 + 6 * turn, h)
      const vx = mix(mx * S.speed, u.top * u.x, k),
        vz = mix(mz * S.speed, u.top * u.z, k)
      S.speed = Math.hypot(vx, vz)
      if (S.speed > 0.01) {
        S.mx = vx / S.speed
        S.mz = vz / S.speed
        S.face = yawOf(S.mx, S.mz)
      }
    } else S.speed *= Math.exp(-10 * h)
    if (S.speed < 0.008) S.speed = 0
    const x = S.mx || 0,
      z = S.mz || 0
    const ready = !m || (m.kind === 'land' ? m.phase > 0.35 : m.phase > 0.7)
    const active = ready && (u.held || this.buffer > 0)
    if (ready && u.down && this.lower()) return
    if (active && u.moving && x * u.x + z * u.z > 0.65) {
      if (this.vault(u) || this.roofStep(u)) return
      if (this.attach(u)) return
      // Predict the last planted step before takeoff, including thin parapets.
      const d = 0.26 + S.speed * 0.045
      const next = this.floor(p.x + d * x, p.z + d * z, p.y)
      if (next < p.y - 0.88 && S.speed > 2.6) {
        return this.leap(x, z)
      }
    }
    if (ready && this.buffer && !this.pending) {
      const speed = u.moving ? Math.max(S.speed, u.run ? 4.8 : 2.4) : S.speed
      return this.launch(x * speed, z * speed, u.run ? 5.25 : 4.65)
    }
    const ox = p.x,
      oz = p.z
    this.move(x * S.speed * h, z * S.speed * h, h, !active)
    if (S.down) return
    if ((p.x - ox) * x + (p.z - oz) * z < S.speed * h * 0.2) S.speed *= Math.exp(-h * 24)
    const floor = this.under(p.x, p.y, p.z)
    if (floor < p.y - 0.5) {
      this.launch(x * S.speed, z * S.speed, 0, 'drop', p.y - floor)
      this.grace = 0.12
    } else {
      S.vy = 0
      p.y = floor
      this.usedWall = false
    }
  }

  move(dx, dz, h, guard) {
    const { S, W } = this,
      p = S.p,
      ox = p.x,
      oz = p.z
    p.x += dx
    p.z += dz
    this.body(p, h)
    // The street solver uses the ridge height for a whole building.
    // Once above the eaves use the local roof plane on both sides.
    const elevated = p.y > this.solid(ox, oz, p.y) + 1,
      step = S.on ? 0.42 : 0.12
    if (!elevated || this.blocked(p.x, p.y, p.z, step)) W.collide(p, 0.35, p.y)
    this.outer.hold(p, ox, oz)
    const g = this.floor(p.x, p.z, p.y)
    if (
      !Number.isFinite(p.x + p.z) ||
      this.blocked(p.x, p.y, p.z, step) ||
      (g > p.y + 0.61 && !this.back(ox, oz)) ||
      (guard && S.on && p.y - g > 2.3)
    ) {
      p.x = ox
      p.z = oz
      if (S.on) S.speed *= Math.exp(-h * 16)
    }
  }

  // beneath a deck that has become too low there is only the way down again
  back(ox, oz) {
    const p = this.S.p
    return this.floor(ox, oz, p.y) > p.y + 0.61 && this.under(p.x, p.y, p.z) < p.y - 1e-4
  }

  leap(x, z) {
    const S = this.S,
      p = S.p,
      speed = Math.max(S.speed, 3.1)
    let vy = 5.25,
      height = 0,
      found = false
    // Pick a reachable landing rather than turning a long gap into a
    // teleport. Alter the vertical impulse only, within a human jump arc.
    for (let d = 1.6; d < 8.6; d += 0.25) {
      const X = p.x + x * d,
        Z = p.z + z * d
      const y = this.floor(X, Z, p.y, 1.25)
      if (p.y - y > 3.8 || !this.clear(X, y, Z)) continue
      const t = (d + 0.85) / speed
      const v = (y - p.y) / t + 0.5 * GRAVITY * t
      if (v > 5.65 || v > GRAVITY * t) continue
      found = true
      vy = clamp(v, 3.8, 5.65)
      height = p.y - y
      break
    }
    if (!found) {
      const catchAt = this.holds.acrossGap(x, z, speed, GRAVITY)
      if (catchAt) {
        this.launch(x * speed, z * speed, catchAt.vy, 'jump', catchAt.height)
        S.parkour.target = catchAt.grip
        return
      }
    }
    // A held freerun command shouldn't launch the player off a tower
    // with no landing. A deliberate fresh jump can still clear that edge.
    if (!found && this.heldFor > 0.16 && this.lower()) {
      S.parkour.safety = true
      return
    }
    this.launch(x * speed, z * speed, vy, 'jump', height)
  }

  air(m, h, u) {
    const S = this.S,
      p = S.p
    if (this.grace > 0 && this.buffer) return this.launch(this.vx, this.vz, 4.9)
    this.grace -= h
    const speed = Math.hypot(this.vx, this.vz)
    if (u.moving) {
      // Air control is a bounded acceleration, preserving takeoff momentum.
      const dx = u.x * Math.max(speed, u.top) - this.vx,
        dz = u.z * Math.max(speed, u.top) - this.vz
      const scale = Math.min(1, (4.1 * h) / Math.max(0.01, Math.hypot(dx, dz)))
      this.vx += dx * scale
      this.vz += dz * scale
    }
    if (u.held && !this.lock && this.attach(u, true)) return
    this.move(this.vx * h, this.vz * h, h, false)
    if (S.down) return
    const floor = this.under(p.x, p.y, p.z, 0.12)
    p.y += h * (S.vy - GRAVITY * h * 0.5)
    S.vy -= GRAVITY * h
    S.speed = Math.hypot(this.vx, this.vz)
    if (S.speed > 0.1) {
      S.mx = this.vx / S.speed
      S.mz = this.vz / S.speed
      S.face = m.yaw = yawOf(S.mx, S.mz)
    }
    if (p.y > floor || S.vy > 0) return
    p.y = floor
    const impact = -S.vy
    const roll = impact > 7.2 && S.speed > 2.8 && (u.run || u.held)
    S.speed *= roll ? 0.9 : clamp(1.14 - impact * 0.05, 0.23, 1)
    this.start(roll ? 'roll' : 'land', m.yaw, roll ? 0.59 : clamp(impact * 0.038, 0.12, 0.52), {
      impact,
      speed: S.speed
    })
    this.usedWall = false
  }

  vault(u) {
    const S = this.S,
      p = S.p
    const b = this.props.ahead(p, u.x, u.z, clamp(0.72 + S.speed * 0.105, 0.8, 1.48))
    if (!b || b.top > p.y + 2.95 || b.nx * u.x + b.nz * u.z > -0.37) return false
    const rise = b.top - p.y,
      width = b.far - b.near
    if (width > (S.speed > 5.2 ? 1.94 : 1.45) || rise > 1.48) {
      if (width < 0.85 || b.near > 0.76) return false
      return this.mantle(b)
    }
    const dist = b.far + Math.max(0.86, 0.16 * S.speed)
    const x = p.x + u.x * dist,
      z = p.z + u.z * dist
    const y = this.floor(x, z, p.y, 0.54)
    if (p.y - y > 1.3 || y > b.top + 0.08 || !this.clear(x, y, z)) return false
    for (let d = 0.15; d < dist; d += 0.16) {
      if (
        !this.clear(
          p.x + d * u.x,
          vaultY(p.y, y, b.top, b.near / dist, b.far / dist, d / dist),
          p.z + d * u.z,
          b.id,
          1.55
        )
      )
        return false
    }
    const mid = b.near + width * 0.5
    const style = S.speed < 3.8 ? 'step' : width > 0.91 || rise > 1.21 ? 'kong' : 'speed'
    const side = Math.cos(S.ph || 0) > 0 ? 1 : -1
    this.start('vault', yawOf(u.x, u.z), clamp(dist / Math.max(3.55, S.speed), 0.45, 0.84), {
      grip: point(p.x + u.x * mid, b.top, p.z + u.z * mid),
      to: point(x, y, z),
      side,
      style,
      speed: Math.max(2.2, S.speed * (style === 'kong' ? 0.91 : 0.97)),
      near: b.near / dist,
      far: b.far / dist
    })
    return true
  }

  // Lift housings and setbacks can change height in the middle of a
  // single footprint. Find their lip on the roof mesh, separate from walls.
  roofStep(u) {
    const p = this.S.p
    if (p.y < this.solid(p.x, p.z, p.y) + 1.5) return false
    const height = (d) => this.map.roof(p.x + u.x * d, p.z + u.z * d)?.y ?? -Infinity
    const top = height(0.72)
    if (top < p.y + 0.85 || top > p.y + 2.98 || height(0) < p.y - 0.65) return false
    let lo = 0,
      hi = 0.72
    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) / 2
      if (height(mid) >= top - 0.2) hi = mid
      else lo = mid
    }
    return this.mantle({ x: p.x + u.x * hi, z: p.z + u.z * hi, top, nx: -u.x, nz: -u.z })
  }

  mantle(b, lip, entry = 0, run = false) {
    const S = this.S,
      p = S.p,
      x = b.x - b.nx * 0.65,
      z = b.z - b.nz * 0.65
    // Sample on each side of the seam. Exactly on the boundary a footprint
    // can report the ridge several metres above the visible roof triangle.
    const step = b.roof ? clamp(0.65 * b.roof.slope + 0.08, 0.45, 0.75) : 0.45
    const y = this.floor(x, z, b.top, step)
    if (
      Math.abs(y - b.top) > step + 0.09 ||
      !this.clear(x, y, z) ||
      !this.clear(b.x + 0.07 * b.nx, b.top + 0.12, b.z + 0.07 * b.nz, b.id)
    )
      return false
    for (let h = p.y; h < y; h += 0.22) if (!this.clear(p.x, h, p.z, b.id, 1.66)) return false
    const duration = lip?.stance ? 0.96 : clamp(0.37 + (y - p.y) * 0.205, 0.42, 0.9)
    const speed = entry > 0 ? (run ? 4.65 : 2.3) : clamp(S.speed * 0.71, 1.5, 4.9)
    this.start('mantle', Math.atan2(b.nx, b.nz), duration, {
      grip: lip || (b.edge && this.holds.lip(b)) || point(b.x, b.top, b.z),
      wall: b.edge ? b : null,
      entry,
      to: point(x, y, z),
      speed
    })
    return true
  }

  cross(m) {
    const S = this.S,
      p = S.p,
      a = m.from,
      b = m.to,
      t = m.phase
    let u, y
    if (m.kind === 'vault') {
      // A low arc with tucked legs. Keep both soles clear of the actual
      // near and far faces, even on a wide bench or a raised landing.
      u = t
      y = vaultY(a.y, b.y, m.grip.y, m.near, m.far, t)
    } else if (m.grip.stance) {
      // Finish the pull outside the building. Bring the hips forward only
      // once there is room for the first knee to come up over the coping.
      const top = Math.max(b.y, m.grip.y)
      const rise = Math.min(1, t / 0.72)
      y =
        a.y +
        pullHeight(rise, top + 0.065 - a.y, m.duration * 0.72, m.entry, 0) +
        (b.y - top - 0.065) * smooth((t - 0.72) / 0.28)
      // Match the horizontal speed of the first stride over the edge.
      // Feed the gait blend early enough to avoid an idle frame on top.
      const step = clamp((t - 0.57) / 0.43, 0, 1)
      const slope = (m.speed * m.duration * 0.43) / Math.max(0.85, Math.hypot(b.x - a.x, b.z - a.z))
      u = 0.13 * smooth(t / 0.62) + 0.87 * smooth(step) - slope * step * step * (1 - step)
      S.speed = m.speed * smooth((t - 0.54) / 0.31)
    } else {
      u = 0.18 * smooth(t / 0.55) + 0.82 * smooth((t - 0.46) / 0.54)
      const top = Math.max(b.y, m.grip.y)
      y = mix(a.y, top, smooth(t / 0.56)) + 0.12 * Math.sin(Math.PI * t) + (b.y - top) * smooth((t - 0.72) / 0.28)
      if (y < top) {
        const dist = Math.hypot(m.grip.x - a.x, m.grip.z - a.z)
        if (t < 0.56) u = Math.min(u, Math.max(0, dist - 0.015) / (dist + 0.65))
      }
    }
    p.set(mix(a.x, b.x, u), y, mix(a.z, b.z, u))
    if (t >= 1) {
      S.on = true
      S.parkour = null
      S.speed = m.speed
      S.mx = -Math.sin(m.yaw)
      S.mz = -Math.cos(m.yaw)
      this.lock = 0.16
    }
  }

  // A blank face can redirect a sprint, but cannot provide a resting grip.
  attach(u, flying = false) {
    if (this.lock || !u.moving) return false
    const S = this.S,
      p = S.p
    if (flying) {
      const target = S.parkour.target
      S.parkour.reach = target ? clamp((3.1 - Math.hypot(p.x - target.x, p.z - target.z)) / 2.4, 0, 1) : 0
    }
    for (const b of this.map.walls(p.x, p.z, p.y, 2.65)) {
      const gap = sideOf(b, p)
      if (b.length < 0.72 || gap < 0.02 || b.top < p.y + 0.46) continue
      const into = -(u.x * b.nx + u.z * b.nz),
        across = u.x * b.tx + u.z * b.tz
      if (into < -0.07) continue
      if (into < 0.56) {
        if (b.d > 0.71 || S.speed < 3.8 || !u.run || this.usedWall || b.top < p.y + 1.15 || S.vy < -5) continue
        if (!this.clear(b.x + STANDOFF * b.nx, p.y, b.z + STANDOFF * b.nz)) continue
        const sign = Math.sign(across),
          yaw = yawOf(sign * b.tx, sign * b.tz)
        const side = Math.sign(-b.nx * Math.cos(yaw) + b.nz * Math.sin(yaw))
        const lift = flying ? clamp(S.vy, 0.2, 2.5) : 3.55
        this.start('wallrun', yaw, 0.87, { sign, side, wall: b, lift, speed: S.speed })
        this.usedWall = true
        return true
      }
      if (S.vy < -10.5) continue
      if (b.d < 0.73 && b.top < p.y + 1.78 && this.mantle(b)) return true
      if (
        flying &&
        b.d < 1.8 &&
        b.top > p.y + 1.45 &&
        (b.top < p.y + 2.35 || this.holds.near(b, p.y + 1.4, p.y + 2.35, 0.34).length)
      ) {
        S.parkour.reach = Math.max(S.parkour.reach, clamp((1.8 - b.d) / 1.06, 0, 1))
      }
      const plan = this.holds.approach(b, flying)
      if (plan) return this.push(plan)
    }
    return false
  }

  push(plan) {
    const b = plan.wall
    this.lead = plan.side
    this.start('bound', Math.atan2(b.nx, b.nz), plan.duration, plan)
    this.S.speed = 0
    this.grace = 0
    return true
  }

  bound(m, u) {
    const p = this.S.p
    m.travel = boundPath(m, m.phase, p)
    if (m.phase < 1) return
    const side = Math.abs(u.s) > 0.55 ? Math.sign(u.s) : 0
    if (
      u.held &&
      !u.down &&
      m.style !== 'down' &&
      u.f > -0.35 &&
      (u.f > 0.3 || side) &&
      this.transfer(m, side, u.run)
    ) {
      // Commit only at contact so a release still stops on this ledge.
      // Preserve the fraction of this simulation step past the handoff.
      if (m.elapsed > m.duration) this.tick(m.elapsed - m.duration, u)
      return
    }
    const caught = this.hold(m.wall, m.grip)
    caught.caught = true
    caught.impact = m.impact
    caught.side = m.side
    // Descend one hold per press. Releasing Ctrl never drops the player.
    caught.waitDown = u.down
    caught.waitSide = u.held ? side : 0
  }

  transfer(m, side, run) {
    const b = m.wall,
      g = m.grip
    if (!side && b.top - g.y < 0.54 && g.depth < 0.65 && this.mantle(b, g, m.exit, run)) return true
    const plan = this.holds.next(m, side ? 'across' : 'up', side)
    return plan && this.push(plan)
  }

  hold(b, grip) {
    const m = this.start('hang', Math.atan2(b.nx, b.nz), 0.32, { wall: b, grip, shimmy: 0, cycle: 0, retry: 0 })
    this.S.speed = 0
    return m
  }

  lower() {
    const p = this.S.p
    for (const b of this.map.walls(p.x, p.z, p.y, 0.78)) {
      if (Math.abs(b.top - p.y) > 0.62 || b.top - b.base < 2.1) continue
      const grip = this.holds.lip(b)
      if (!grip || sideOf(b, p) > grip.depth + 0.05) continue
      const x = grip.x + b.nx * STANDOFF,
        z = grip.z + b.nz * STANDOFF
      if (!this.clear(x, grip.y - REACH, z) || this.floor(x, z, p.y) > grip.y - REACH) continue
      const m = this.hold(b, grip)
      m.lower = true
      m.duration = 0.55
      m.waitDown = true
      return true
    }
    return false
  }

  depart(m, kick) {
    const b = m.wall,
      p = this.S.p
    this.lock = 0.44
    return this.launch(
      b.nx * (kick ? 5.3 : 1.35),
      b.nz * (kick ? 5.3 : 1.35),
      kick ? 4.65 : -0.6,
      kick ? 'jump' : 'drop',
      p.y - b.base
    )
  }

  wall(m, dt, u) {
    const p = this.S.p
    let b = m.wall,
      g = m.grip
    if (!u.down) m.waitDown = false
    if (!u.held) m.safety = m.waitSide = false
    if (m.lower && m.phase >= 1) m.lower = false
    if (!m.lower && u.f < -0.35) return this.depart(m, u.held)
    const ready = !m.lower && (m.elapsed > 0.15 || (m.caught && m.impact < 4 && u.f > 0.3 && !u.down))
    const lateral = Math.abs(u.s) > 0.55
    if (!lateral || m.waitSide !== Math.sign(u.s)) m.waitSide = false
    m.retry -= dt
    if (ready && u.down && !m.waitDown) {
      const plan = this.holds.next(m, 'down')
      if (plan) return this.push(plan)
      if (p.y - b.base < 2.1) return this.depart(m, false)
      m.waitDown = m.stalled = true
    }
    if (ready && !u.down && (u.held || this.buffer) && !m.safety && !m.waitSide && m.retry <= 0) {
      if (lateral || u.f > 0.3 || !m.caught || this.heldFor < m.elapsed) {
        if (this.transfer(m, lateral ? Math.sign(u.s) : 0, u.run)) return
        m.stalled = true
        m.retry = 0.11
      }
    }
    m.shimmy += ((lateral && !m.waitSide ? u.s : 0) - m.shimmy) * ease(16, dt)
    if (ready && Math.abs(m.shimmy) > 0.02) {
      const step = m.shimmy * dt * 1.8
      const interval = g.feature?.kind === 'eave' ? null : g.feature
      const t = interval ? clamp(b.t + step, interval.lo + g.span, interval.hi - g.span) : b.t + step
      const next = this.map.along(b, t - b.t, p.y)
      const grip = next && (interval ? contact(next, interval) : this.holds.lip(next))
      if (
        grip &&
        Math.abs(grip.y - g.y) < 0.28 &&
        next.base <= p.y + 0.35 &&
        this.clear(grip.x + next.nx * STANDOFF, p.y, grip.z + next.nz * STANDOFF)
      ) {
        m.cycle = (m.cycle + 1 + (t - b.t) / 1.24) % 1
        m.wall = b = next
        m.grip = g = grip
      }
    }
    const swing = m.caught ? Math.sin(Math.PI * m.phase) * clamp(m.impact * 0.019, 0.035, 0.18) : 0
    const y = g.y - REACH - swing * 0.38,
      x = g.x + (STANDOFF + swing) * b.nx,
      z = g.z + (STANDOFF + swing) * b.nz
    const blend = ease(m.lower ? 15 : 30, dt)
    const v = m.lower ? smooth((m.phase - 0.38) / 0.62) : 1
    p.set(mix(p.x, x, blend), mix(p.y, mix(m.from.y, y, v), blend), mix(p.z, z, blend))
    this.S.face = m.yaw = Math.atan2(b.nx, b.nz)
  }

  runWall(m, dt, u) {
    const S = this.S,
      p = S.p,
      b = m.wall,
      speed = m.speed * (1 - 0.23 * m.phase)
    const next = this.map.along(b, speed * m.sign * dt, p.y)
    const y = m.from.y + m.lift * m.elapsed - 3.5 * m.elapsed ** 2
    const clear =
      next &&
      next.nx * b.nx + next.nz * b.nz > 0.94 &&
      this.clear(next.x + next.nx * STANDOFF, y, next.z + next.nz * STANDOFF)
    if (!u.held || !clear || m.phase >= 1 || y < b.base || y > b.top - 0.4) {
      const kick = !u.held || !clear
      this.lock = 0.35
      return this.launch(
        m.sign * speed * b.tx + b.nx * (kick ? 3.8 : 1.3),
        m.sign * speed * b.tz + b.nz * (kick ? 3.8 : 1.3),
        kick ? 4.05 : m.lift - 7 * m.elapsed,
        kick ? 'jump' : 'drop',
        Math.max(0, y - b.base)
      )
    }
    m.wall = next
    const d = mix(sideOf(b, p), STANDOFF, ease(23, dt))
    p.set(next.x + next.nx * d, y, next.z + next.nz * d)
    S.speed = speed
    S.face = m.yaw = yawOf(m.sign * next.tx, m.sign * next.tz)
  }
}
