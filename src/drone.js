import { Quad } from './quad.js'

const { min, max, hypot, sin, cos, tan, atan, atan2, exp, ceil, PI } = Math
const clamp = (x, a, b) => min(b, max(a, x))
const approach = (a, b, rate, dt) => a + (b - a) * (1 - exp(-rate * dt))
const wrap = (a) => atan2(sin(a), cos(a))
const g = 9.81,
  radius = 0.32,
  rad = PI / 180,
  focal = tan(30 * rad)
const smooth = (t) => t * t * (3 - 2 * t)
const damp = (v, error, w, limit, h) => clamp(v + (w * error - 2 * v) * w * h, -limit, limit)

// A transmitter has independent axis travel. A radial gamepad deadzone
// would reduce throttle when yawing and pitch when starting a roll.
export function flightStick(x = 0, y = 0) {
  const axis = (v) => Math.sign(v) * clamp((Math.abs(v) - 0.08) / 0.89, 0, 1)
  return [axis(x), axis(y)]
}

export function sticks(keys, input) {
  const manual = input.pad ? input.acro : input.twin
  if (manual) {
    // Mode 2 transmitter layout. Soften the centre without losing full rates.
    const { l, r } = manual,
      expo = (v) => v * (0.28 + 0.72 * v * v)
    return { analog: true, f: -expo(r[1]), r: expo(r[0]), yaw: -expo(l[0]), up: -l[1], boost: keys.ShiftLeft }
  }
  const analog = (input.pad || input.touch) && (input.x || input.y)
  const f = analog ? -input.y : +!!(keys.KeyW || keys.ArrowUp) - +!!(keys.KeyS || keys.ArrowDown)
  const r = analog ? input.x : +!!(keys.KeyD || keys.ArrowRight) - +!!(keys.KeyA || keys.ArrowLeft)
  const m = max(1, hypot(f, r))
  const up = +!!keys.Space - +!!(keys.KeyC || keys.ControlLeft || keys.ControlRight) + (input.th || 0)
  return {
    f: f / m,
    r: r / m,
    yaw: +!!keys.KeyQ - +!!keys.KeyE,
    up: clamp(up, -1, 1),
    boost: keys.ShiftLeft || keys.ShiftRight
  }
}

// A link has a camera but no pilot. Prefer an open, dry viewpoint, then
// the nearest usable point on the loaded footpaths. Never spawn in a lake.
export function pilotSpot(W, net, solids, p, yaw) {
  function clear(x, z) {
    const y = W.ground(x, z)
    if (y < W.water(x, z) + 0.15 || !solids.free(x, z, y, 0.85)) return false
    for (let d = 0.5; d <= 4; d += 0.5) {
      const X = x - sin(yaw) * d,
        Z = z - cos(yaw) * d
      if (W.inside(X, Z, y + 1.6) || W.ground(X, Z, y) > y + 1.2) return false
    }
    return true
  }
  if (clear(p.x, p.z)) return [p.x, p.z]
  let best = null,
    nearest = Infinity
  for (const e of net.e) {
    if (hypot(e.p[0][0] - p.x, e.p[0][1] - p.z) > nearest + e.L) continue
    for (let i = 1; i < e.p.length; i++) {
      const [x, z] = e.p[i - 1],
        dx = e.p[i][0] - x,
        dz = e.p[i][1] - z
      const t = clamp(((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      const X = x + t * dx,
        Z = z + t * dz,
        d = hypot(X - p.x, Z - p.z)
      if (d < nearest && clear(X, Z)) {
        nearest = d
        best = [X, Z]
      }
    }
  }
  return best
}

export class Drone {
  constructor(W, roofs, outer) {
    Object.assign(this, { W, roofs, outer, mount: 22 })
    this.reset(0)
  }

  reset(yaw, view, pitch = 0) {
    this.vx = this.vy = this.vz = this.ax = this.ay = this.az = 0
    this.roll = this.pitch = this.speed = this.load = this.agl = 0
    this.acro = this.course = null
    this.recovering = false
    this.yaw = yaw
    this.view = view
    this.bank = view?.roll || 0
    this.gimbal = view?.pitch ?? pitch
    this.panRate = this.tiltRate = this.zoomRate = this.takeoff = 0
    this.fov = view?.fov || 60
    this.zoom = this.lens = focal / tan((this.fov * rad) / 2)
  }

  toggleAcro(S) {
    this.view = this.course = null
    this.ax = this.ay = this.az = this.pitch = this.roll = 0
    this.panRate = this.tiltRate = this.zoomRate = this.takeoff = 0
    S.yaw = this.yaw
    if (this.acro) {
      this.acro = null
      // Level the horizon and restore the camera framing as the drone brakes.
      this.gimbal = S.pitch
      S.pitch = this.savedTilt
      this.zoom = focal / tan((this.fov * rad) / 2)
      this.recovering = true
    } else {
      this.savedTilt = this.gimbal
      this.acro = new Quad(this.yaw, this.mount)
      this.bank = 0
      S.pitch = this.mount * rad
      this.fov = 90
    }
  }

  launch(S) {
    const { x, y, z } = S.p
    this.home = { x, y, z, yaw: S.yaw, pitch: S.pitch }
    this.reset(S.yaw, null, S.pitch)
    S.speed = S.vy = 0
    S.mode = 'fly'
    S.pitch = clamp(S.pitch, -PI / 2, 35 * rad)
    S.p.y = max(y + 1.68, this.floor(x, y + 1.68, z) + radius)
    this.takeoff = 1
  }

  look(S, dx, dy) {
    if (this.acro) {
      this.acro.mx = clamp(this.acro.mx - dx * 0.0021, -0.5, 0.5)
      this.acro.my = clamp(this.acro.my - dy * 0.0021, -0.5, 0.5)
      return
    }
    const gain = 0.0021 / max(1, this.zoom)
    S.yaw -= dx * gain
    S.pitch = clamp(S.pitch - dy * gain, -PI / 2, 35 * rad)
  }

  adjustLens(amount) {
    if (this.acro) {
      this.acro.tilt = this.mount = clamp(this.mount + amount * 3, 0, 55)
    } else {
      // A shared shot may start outside the usual 1–6× range. Keep a
      // zoom-out gesture from ever zooming in (and vice versa).
      this.lens = clamp(this.lens * exp(amount * 0.18), min(1, this.lens), max(6, this.lens))
    }
  }

  aimDown(S) {
    S.pitch = S.pitch < -PI / 2 + 0.01 ? 0 : -PI / 2
  }

  lockCourse() {
    this.course = this.course === null ? this.yaw : null
    return this.course !== null
  }

  // Bridge decks have a height relative to the aircraft. A river flight
  // under a bridge must never be snapped to the road on top.
  floor(x, y, z) {
    const W = this.W
    const base = max(W.water(x, z), W.ground(x, z, y - 1.3))
    if (!W.inside(x, z)) return base
    return max(base, this.roofs.roof(x, z)?.y ?? base)
  }

  move(p, dt) {
    const { W } = this,
      x = p.x,
      z = p.z
    const X = x + this.vx * dt,
      Z = z + this.vz * dt
    p.x = X
    p.z = Z
    this.outer.hold(p, x, z)
    // Resolve each axis separately so that the drone slides along facades.
    if (this.floor(p.x, p.y, p.z) > p.y - radius + 0.08) {
      if (this.floor(x, p.y, p.z) <= p.y - radius + 0.08) p.x = x
      else if (this.floor(p.x, p.y, z) <= p.y - radius + 0.08) p.z = z
      else {
        p.x = x
        p.z = z
      }
    }
    W.solid?.hit(p, radius, p.y - 0.16, 0, 0.32, 0)
    if (!W.inside(p.x, p.z)) W.collide(p, radius, p.y - 0.54)
    const dx = p.x - X,
      dz = p.z - Z,
      d2 = dx * dx + dz * dz
    if (d2 > 1e-12) {
      const into = min(0, (dx * this.vx + dz * this.vz) / d2)
      this.vx -= dx * into
      this.vz -= dz * into
    }
    const floor = this.floor(p.x, p.y, p.z)
    p.y = clamp(p.y + this.vy * dt, floor + radius, 900)
    if (p.y <= floor + radius) this.vy = max(0, this.vy)
    if (p.y >= 900) this.vy = min(0, this.vy)
    this.agl = p.y - floor
  }

  // A damped gimbal tracks the requested shot, independent of the attitude
  // needed for braking or accelerating. Zoom in focal length, not degrees.
  camera(S, command, h) {
    const { f, r, up, boost } = command
    S.yaw += ((command.yaw || 0) * h * 1.45) / max(1, this.zoom)
    this.panRate = damp(this.panRate, wrap(S.yaw - this.yaw), 16, 2.8, h)
    this.tiltRate = damp(this.tiltRate, S.pitch - this.gimbal, 16, 1.85, h)
    this.zoomRate = damp(this.zoomRate, this.lens - this.zoom, 12, 4, h)
    this.yaw += this.panRate * h
    this.gimbal = clamp(this.gimbal + this.tiltRate * h, -PI / 2, PI / 2)
    this.zoom += this.zoomRate * h
    this.bank = approach(this.bank, 0, 8, h)

    // Course lock leaves the movement axes fixed while the camera pans.
    const heading = this.course ?? this.yaw,
      s = sin(heading),
      c = cos(heading)
    const target = boost ? 20 : 8
    const ax = ((r * c - f * s) * target - this.vx) * 2.4
    const az = ((-r * s - f * c) * target - this.vz) * 2.4
    const limit = this.recovering ? 17 : boost ? 10 : clamp(hypot(this.vx, this.vz) * 0.55, 5, 10)
    const scale = limit / max(limit, hypot(ax, az))
    this.ax = approach(this.ax, ax * scale, 8, h)
    this.az = approach(this.az, az * scale, 8, h)
    this.roll = -atan2(c * this.ax - s * this.az, g)
    this.pitch = atan2(s * this.ax + c * this.az, g)
    this.vx += this.ax * h
    this.vz += this.az * h
    if (up) this.takeoff = 0
    const lifting = this.takeoff > 0
    if (lifting) {
      // Rise from eye height to 2.2 m with zero speed at either end.
      const t = this.takeoff
      this.takeoff = t - h < 1e-8 ? 0 : t - h
      this.vy = (0.52 * (smooth(t) - smooth(this.takeoff))) / h
    } else {
      const climb = up * (boost ? 8 : 4)
      const vertical = this.recovering ? 22 : 6
      this.ay = approach(this.ay, clamp((climb - this.vy) * 3, -vertical, vertical), 11, h)
      this.vy += this.ay * h
    }
    this.move(S.p, h)
    if (lifting && this.takeoff === 0) this.vy = 0
  }

  step(S, command, dt) {
    if (dt <= 0) return
    const { f, r, up } = command
    if (this.recovering && (this.speed < 1 || f || r || up)) this.recovering = false
    if (this.view) {
      if (
        !f &&
        !r &&
        !up &&
        !command.yaw &&
        S.yaw === this.view.yaw &&
        S.pitch === this.view.pitch &&
        this.zoom === this.lens
      ) {
        this.agl = max(0, S.p.y - this.floor(S.p.x, S.p.y, S.p.z))
        return
      }
      this.view = null
    }
    // Resolve the rotor response at 240 Hz or more. Bound travel per
    // collision sample even when dropping through a gap at full thrust.
    const n = max(1, ceil(dt * max(this.acro ? 240 : 120, (this.speed + 3) / 0.22))),
      h = dt / n
    if (this.acro) {
      this.acro.fly(this, S, command, n, h)
    } else {
      for (let i = 0; i < n; i++) this.camera(S, command, h)
      this.load = clamp(hypot(this.pitch, this.roll) * 0.5 + this.ay / 14 + this.vy / 24, -0.5, 1)
      this.fov = (2 * atan(focal / this.zoom)) / rad
    }
    this.speed = S.speed = hypot(this.vx, this.vy, this.vz)
  }

  angle(pitch) {
    return this.acro ? pitch : this.gimbal
  }

  readout() {
    const deg = (360 + Math.round((-wrap(this.yaw) * 180) / PI)) % 360
    const cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8]
    return [
      Math.round(this.speed * 3.6),
      this.agl.toFixed(this.agl < 10 ? 1 : 0),
      cardinal + ' ' + String(deg).padStart(3, '0') + '°'
    ]
  }
}
