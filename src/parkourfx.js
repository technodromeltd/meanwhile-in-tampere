import { clamp, ease, wrap } from './motion.js'
import { catchPhase } from './parkourholds.js'
import { button } from './screen.js'

// Follow the same contact phases as the procedural rig. Nothing here changes
// the player's facing, input yaw, physics or grip coordinates.
const height = 1.72,
  distance = 3.25,
  shoulder = 0.45 // main.js third()
const css = `
#traverse{position:absolute;left:28px;bottom:108px;padding:7px 12px;border-radius:6px;background:var(--plate);
  font-size:14px;opacity:0;transition:opacity .18s;pointer-events:none}
#traverse.on{opacity:1}
.touch #traverse{left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);
  font-size:13px;width:max-content;max-width:48vw;text-align:center}
#hud:has(#prompt.on,#toast.on) #traverse,.touch #hud:has(#job:not(:empty)) #traverse{opacity:0}
@media(prefers-reduced-motion:reduce){#traverse{transition:none}}`

export class ParkourFX {
  constructor({ S, W, roofs, sound, damp, input }) {
    Object.assign(this, { S, W, roofs, sound, damp, input })
    this.reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
    this.hints = new Set()
    this.reset()
  }

  reset() {
    this.move = this.wall = null
    this.x = this.y = this.z = this.distance = this.aim = undefined
    this.hold = this.phase = this.clock = this.impact = this.idle = 0
    this.pitch = this.yaw = this.angular = this.clearance = 0
    this.rooftop = false
    this.side = 1
    this.shoulder = shoulder
    this.boom = distance
    this.caption?.classList.remove('on')
  }

  // Offer each control hint once, only after an actual pause on a ledge.
  hint(m, h) {
    const stalled = !!m?.stalled
    if (m?.kind !== 'hang' || m !== this.move || stalled !== this.stalled || Math.abs(m.shimmy) > 0.1) {
      this.stalled = stalled
      if (this.idle) this.caption?.classList.remove('on')
      this.idle = 0
      return
    }
    const delay = stalled ? 0.55 : 1.45
    this.idle += h
    if (this.idle < delay || this.idle - h >= delay) {
      if (this.idle >= delay + 4 && this.idle - h < delay + 4) this.caption?.classList.remove('on')
      return
    }
    const pad = this.input?.pad,
      touch = !pad && this.input?.touch
    const key = pad ? (pad === '△' ? '✕' : 'A') : touch ? 'Jump' : 'Space'
    const id = key + stalled
    if (this.hints.has(id)) return
    const hud = globalThis.document?.getElementById('hud')
    if (!hud) return
    if (!this.caption) {
      const style = document.createElement('style')
      style.textContent = css
      document.head.append(style)
      this.caption = document.createElement('div')
      this.caption.id = 'traverse'
      hud.append(this.caption)
    }
    const across = pad || touch ? 'Left or right' : 'A/D'
    this.caption.textContent = stalled
      ? across +
        ' + ' +
        key +
        ' to leap sideways' +
        (touch ? '' : (pad ? ' · ' + button(pad, 'L2') : ' · Ctrl') + ' to descend')
      : key + ' to climb · ' + across + ' to shimmy · ' + (pad || touch ? 'Pull back' : 'S') + ' to drop'
    this.caption.classList.add('on')
    this.hints.add(id)
  }

  step(speed, wall = false) {
    const { S, W } = this,
      { x, y, z } = S.p
    this.sound?.step(wall ? 0 : S.snow, { W, x, y: y + (wall ? 0.75 : 0), z, speed, damp: this.damp?.() || 0 })
  }

  // A short, damped contact made with the existing ambient noise buffer.
  // Palms, a sliding grip and cloth have much less low end than a boot.
  contact(level, frequency = 950, duration = 0.095) {
    const sound = this.sound,
      x = sound?.x
    if (!x || !sound.b || x.state !== 'running') return
    const t = x.currentTime,
      src = x.createBufferSource(),
      f = x.createBiquadFilter(),
      g = x.createGain()
    src.buffer = sound.b
    f.type = 'bandpass'
    f.Q.value = 0.85
    f.frequency.setValueAtTime(frequency, t)
    f.frequency.exponentialRampToValueAtTime(frequency * 0.38, t + duration)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    src.connect(f).connect(g).connect(sound.out)
    src.start(t, Math.random() * 3, duration)
  }

  contacts(m) {
    const previous = this.move?.kind,
      fresh = this.move !== m
    const last = this.phase,
      before = fresh ? -1 : last,
      t = (this.phase = m?.phase ?? 0)
    const speed = this.S.speed || 0
    if (fresh && previous === 'vault' && this.S.on) this.step(speed)
    if (!m) return
    if (
      fresh &&
      previous === 'bound' &&
      last < catchPhase(this.move) &&
      (m.caught || m.source === this.move.grip || m.kind === 'mantle')
    ) {
      this.contact(clamp((this.move.impact ?? 2) * 0.045, 0.14, 0.28))
    }
    const at = (phase) => before < phase && t >= phase
    switch (m.kind) {
      case 'land':
      case 'roll':
        if (fresh) {
          const impact = m.impact ?? 4
          this.step(Math.max(2.4 + impact * 0.55, speed))
          this.impact = clamp(impact * 0.009, 0.025, 0.105)
          this.clock = 0
        }
        if (m.kind === 'roll' && at(0.38)) this.contact(0.16, 410, 0.21)
        break
      case 'vault':
        if (at(0.26)) this.contact(0.17)
        if (m.style === 'step' && at(0.43)) this.step(3, true)
        break
      case 'mantle':
        if (at(m.grip?.stance ? 0.63 : 0.69)) this.step(2)
        if (at(0.91)) this.contact(0.085, 520)
        break
      case 'bound':
        if (m.style === 'plant' && at(0.18)) this.step(Math.max(m.speed || speed, 3))
        if (m.brace && at(0.325)) this.step(2.4, true)
        if (m.brace && !m.grip.stance.low.loose && at(0.65)) this.step(m.grip.stance.low.shelf ? 3.2 : 2.2, true)
        if (at(catchPhase(m))) this.contact(clamp((m.impact ?? 2) * 0.045, 0.14, 0.28))
        break
      case 'hang': {
        if (fresh && m.caught && previous !== 'bound') this.contact(clamp((m.impact ?? 2) * 0.045, 0.14, 0.28))
        if (m.lower && at(0.32)) this.contact(0.11)
        const beat = Math.floor(4 * (m.cycle || 0))
        if (!fresh && this.beat !== beat && Math.abs(m.shimmy) > 0.15) this.contact(0.085, 1350)
        this.beat = beat
        break
      }
      case 'wallrun': {
        const cycle = m.cycle ?? ((m.speed || 5.2) * (m.elapsed ?? 0.87 * t) * (1 - 0.115 * t)) / 2.65
        const beat = Math.floor(2 * cycle)
        if (fresh || this.beat !== beat) this.step(4.5, true)
        this.beat = beat
      }
    }
  }

  update(cp, dt) {
    const { S } = this,
      m = S.parkour,
      p = S.p
    if (S.mode !== 'walk' || S.down || !S.play) {
      this.reset()
      return 0
    }
    if (this.x !== undefined && Math.hypot(p.x - this.x, p.y - this.y, p.z - this.z) > 4) this.reset()
    if (!m && !this.move && !this.hold && !this.rooftop) return 0
    const h = clamp(dt, 0, 0.075)
    if (h) {
      this.hint(m, h)
      this.contacts(m)
      this.move = m
      this.clock += h
      this.hold = m ? 0.9 : Math.max(Math.abs(this.yaw) > 0.01 ? 0.28 : 0, this.hold - h)
      this.rooftop = p.y > this.W.height(p.x, p.z) + 1.5
      this.x = p.x
      this.y = p.y
      this.z = p.z
    }
    if (S.cam && (this.hold || this.rooftop)) this.camera(cp, h, m)
    else {
      this.aim = this.distance = undefined
      this.wall = null
      this.pitch = this.yaw = this.angular = this.clearance = 0
      this.shoulder = shoulder
      this.boom = distance
    }
    return 0 // Always keep the horizon level.
  }

  blocked(x, y, z) {
    const W = this.W
    if (W.ground(x, z, y) > y) return true
    // Footprints extend to the ridge. A camera over the eaves can still
    // have clear sight under that height, above the actual roof triangles.
    return W.inside(x, z, y) && (this.roofs?.roof(x, z)?.y ?? Infinity) > y
  }

  // Check the whole intended side of the shot before easing towards it.
  // An inside corner might clear the shoulder but hide the entire runner.
  openSide(w, sign) {
    const p = this.S.p
    for (let i = 1; i <= 5; i++) {
      const along = i * 0.41 * sign,
        out = i * 0.66
      if (this.blocked(p.x + out * w.nx + along * w.nz, p.y + height, p.z + out * w.nz - along * w.nx)) return false
    }
    return true
  }

  orbit(m, h, attached) {
    const { S } = this,
      p = S.p
    let target = 0
    if (m?.wall) {
      if (!this.wall) {
        this.entry = S.yaw
        this.manual = null
        const angle = wrap(S.yaw - Math.atan2(m.wall.nx, m.wall.nz))
        this.side = angle < -0.06 ? -1 : 1
      }
      this.wall = m.wall
    }
    const w = this.wall
    if (w) {
      const gap = (p.x - w.x) * w.nx + (p.z - w.z) * w.nz
      if (!attached && (!m || S.on || gap > 3.65 || p.y + 1.2 > w.top || gap < 0)) this.wall = null
      else {
        const facing = Math.atan2(w.nx, w.nz),
          angle = wrap(S.yaw - facing)
        // Keep a consistent three-quarter view between successive grips. A
        // deliberate look takes over until release, except inside the facade.
        if (this.manual === null && Math.abs(wrap(S.yaw - this.entry)) > 0.07)
          this.manual = clamp(this.yaw, -0.42, 0.42)
        if (attached && this.manual !== null) target = this.manual
        else if (attached && Math.abs(angle) < 0.42) {
          let view = 0.42
          if (!this.openSide(w, this.side)) {
            if (this.openSide(w, -this.side)) this.side *= -1
            else view = 0
          }
          target = clamp(view * this.side - angle, -0.48, 0.48)
        }
        const rel = wrap(angle + this.yaw)
        const room = attached ? 1.35 : Math.acos(clamp((0.2 - gap) / 3.75, -1, 0))
        const unwrapped = rel - this.yaw
        target = clamp(clamp(unwrapped + target, -room, room) - unwrapped, -1.84, 1.84)
      }
    }
    if (this.reduced?.matches) this.yaw = this.angular = 0
    else if (target || this.yaw || this.angular) {
      const rate = 8,
        diff = this.yaw - target,
        v = this.angular + rate * diff,
        decay = Math.exp(-rate * h)
      const next = target + (diff + v * h) * decay
      this.yaw += clamp(next - this.yaw, -2.05 * h, 2.05 * h)
      this.angular = clamp((this.angular - rate * v * h) * decay, -2.05, 2.05)
      if (!target && Math.abs(this.yaw) < 0.001) this.yaw = this.angular = 0
    }
    return S.yaw + this.yaw
  }

  camera(cp, h, m) {
    const S = this.S,
      p = S.p,
      kind = m?.kind
    const wall = kind === 'wallrun',
      bound = kind === 'bound'
    const attached = bound || kind === 'hang' || (kind === 'mantle' && m.phase < 0.55)
    const motion = !this.reduced?.matches
    const yaw = this.orbit(m, h, attached),
      fx = Math.sin(yaw),
      fz = Math.cos(yaw)
    const grip = attached && m.grip
    let lateral = shoulder,
      lift = 0
    if (grip) {
      // Lead a sideways leap and leave enough space above the hands to see
      // the next ledge. Avoid following the little recoil on each catch.
      const offset = (grip.x - p.x) * fz - (grip.z - p.z) * fx
      lateral = clamp(0.22 * this.side + offset * 0.3, -0.78, 0.78)
      lift = clamp(0.16 + (grip.y - p.y - 1.94) * 0.35, -0.36, 0.48)
      // A linked pull already carries the eyes upward. Reframing toward
      // each new destination would bump the camera once per handoff.
      if (bound && m.style === 'up') lift = 0.16 + 0.35 * (m.from.y + (m.to.y - m.from.y) * m.phase - p.y)
      if (kind === 'mantle') lift *= clamp((0.55 - m.phase) / 0.28, 0, 1)
    } else if (kind === 'vault' && m.to && m.from) {
      // The hips tuck past the obstacle while the eyes take a flatter arc.
      const rise = p.y - m.from.y - (m.to.y - m.from.y) * m.phase
      lift = -0.66 * Math.max(0, rise)
    } else if (kind === 'roll') lift = -0.26 * Math.sin(Math.PI * m.phase)
    if (wall) lateral = -0.63 * m.side * Math.cos((m.yaw ?? S.yaw) - yaw)
    // Keep the shoulder on the open side. Looking back reverses it.
    const right = this.blocked(p.x + fz * 0.65, p.y + 1.36, p.z - fx * 0.65)
    const left = this.blocked(p.x - fz * 0.65, p.y + 1.36, p.z + fx * 0.65)
    if (right || left) lateral = right && left ? 0 : right ? -0.6 : 0.6
    this.shoulder += (lateral - this.shoulder) * ease(10, h)
    if (this.distance === undefined) this.shoulder = clamp(this.shoulder, left ? -0.12 : -0.66, right ? 0.12 : 0.66)

    const bias = attached ? clamp(-S.pitch, -0.04, 0.14) : kind === 'drop' ? -0.1 : 0
    if (motion) this.pitch += (bias * clamp(1.5 - Math.abs(S.pitch), 0, 1) - this.pitch) * ease(7, h)
    else this.pitch = 0
    const pitch = S.pitch + this.pitch
    const t = this.clock * 14,
      dip = motion ? this.impact * t * Math.exp(1 - t) : 0
    const goal = p.y + height + lift
    this.aim ??= p.y + height
    this.aim += (goal - this.aim) * (motion ? ease(13, h) : 1)
    this.aim = clamp(this.aim, goal - 0.32, goal + 0.42)
    this.boom += (distance + (motion && (attached || wall) ? 0.46 : 0) - this.boom) * ease(7, h)
    const d = this.boom,
      back = d * Math.cos(pitch)
    const dx = fx * back + fz * this.shoulder,
      dz = fz * back - fx * this.shoulder,
      dy = -Math.sin(pitch) * d
    // While lowering, the camera can be over the roof while the runner
    // is already below the eave. Lift just enough to clear both ends of
    // that sight line and let the view settle as the orbit comes around.
    this.clearance *= Math.exp(-9 * h)
    if (attached && this.wall && this.wall.top - p.y <= 2.2 && dx * this.wall.nx + dz * this.wall.nz < 0) {
      this.clearance = Math.max(this.clearance, this.wall.top + 0.19 - this.aim - Math.min(0, dy))
    }
    const aim = this.aim + this.clearance - dip
    // Sweep from the runner, not from an offset shoulder that can start
    // inside the wall. Retract immediately and ease back out as space opens.
    let safe = d
    const steps = Math.ceil(d / 0.2)
    for (let i = 1; i <= steps; i++) {
      const f = i / steps,
        x = p.x + dx * f,
        z = p.z + dz * f,
        y = aim + dy * f - 0.18
      if (this.blocked(x, y, z)) {
        safe = Math.max(0, (d * (i - 1)) / steps - 0.12)
        break
      }
    }
    this.distance ??= right || left || this.rooftop ? distance : (S.td ?? distance)
    this.distance = Math.min(safe, this.distance + (safe - this.distance) * ease(8, h))
    const f = this.distance / d
    const blend = this.rooftop ? 1 : Math.min(this.hold / 0.28, 1)
    cp.set(
      cp.x + (p.x + dx * f - cp.x) * blend,
      cp.y + (aim + dy * f - cp.y) * blend,
      cp.z + (p.z + dz * f - cp.z) * blend
    )
  }
}
