import { clamp, controls, direction, ease, wrap } from './motion.js'
import { Chassis } from './chassis.js'
import { Road } from './road.js'
import { ROOF } from './townlist.js'

const G = 9.81
const ss = (a, b, x) => {
  x = clamp((x - a) / (b - a), 0, 1)
  return x * x * (3 - 2 * x)
}
const GEAR = [3.7, 2.15, 1.45, 1.08, 0.84, 0.69],
  FINAL = 4,
  WHEEL = 0.34,
  RPM = (FINAL / WHEEL) * 9.549
// Is the point at the height y in or over a bridge whose road lies above g, the ground of the one who is looked at? 0.9: a deck and its beams.
export const under = (W, x, z, y, g) => W.ground(x, z, y - 0.8) > g + 1.9
const torque = (n) =>
  clamp(0.62 + 0.38 * Math.sin(clamp((n - 900) / 5200, 0, 1) * 2.6), 0, 1) *
  (n > 6100 ? clamp((6700 - n) / 600, 0, 1) : 1)

// ---- what the hands feel: single knocks and a level that is held; sent to the controller in short pieces
export const feel = {
  l: [],
  s: 0,
  w: 0,
  lt: 0,
  rt: 0,
  t: 0,
  was: false,
  last: 0,
  kick(s, w, t = 0.12) {
    if (this.l.length > 12) this.l.shift()
    this.l.push([s, w, t, t])
  },
  hold(s, w) {
    if (s > this.s) this.s = s
    if (w > this.w) this.w = w
  },
  pump(g, dt, on) {
    let s = this.s,
      w = this.w
    for (let i = this.l.length - 1; i >= 0; i--) {
      const k = this.l[i],
        f = 0.35 + 0.65 * (k[2] / k[3])
      s = Math.max(s, k[0] * f)
      w = Math.max(w, k[1] * f)
      if ((k[2] -= dt) <= 0) this.l.splice(i, 1)
    }
    this.t -= dt
    const live = on && (s > 0.03 || w > 0.03),
      up = s > this.last + 0.18
    if (this.t > 0 && !up) return
    this.t = 0.055
    this.last = s
    const a = g.vibrationActuator
    this.s = this.w = 0
    if (!live) {
      if (this.was) {
        this.was = false
        a?.reset?.()?.catch?.(() => {})
      }
      this.lt = this.rt = 0
      return
    }
    this.was = true
    s = Math.min(1, s)
    w = Math.min(1, w)
    const o = { startDelay: 0, duration: 110, strongMagnitude: s, weakMagnitude: w },
      tr = (this.lt || this.rt) && a?.effects?.includes?.('trigger-rumble')
    if (tr) {
      o.leftTrigger = Math.min(1, this.lt)
      o.rightTrigger = Math.min(1, this.rt)
    }
    this.lt = this.rt = 0
    if (a?.playEffect) a.playEffect(tr ? 'trigger-rumble' : 'dual-rumble', o)?.catch?.(() => {})
    else g.hapticActuators?.[0]?.pulse?.(Math.max(s, w * 0.6), 110)
  }
}

export class Driving {
  constructor(o) {
    Object.assign(this, o)
    this.road = new Road(o)
    this.c = { th: 0, hb: false, d: 0, drive: 0, brake: 0 }
    this.reset()
    const C = o.crash
    C.on((e) => {
      const me = o.S.car
      if (o.S.mode !== 'drive' || (e.a !== me && e.b !== me)) return
      if (e.what === 'ground') {
        if (e.mat === 'stone') feel.kick(clamp(e.v * 0.16, 0.12, 0.9), clamp(e.v * 0.22, 0.2, 1), e.v > 3 ? 0.22 : 0.08)
        return
      }
      if (e.what === 'water') {
        feel.kick(1, 0.6, 0.5)
        return
      }
      if (e.v < 1 && e.slide > 1) {
        feel.hold(0.12, clamp(e.slide * 0.06, 0.15, 0.6))
        return
      }
      const k = e.what === 'light' || e.what === 'person' ? 0.35 : 1
      if (e.v > 0.5)
        feel.kick(
          clamp((0.15 + e.v * 0.085) * k, 0, 1),
          clamp((0.3 + e.v * 0.08) * k, 0, 1),
          0.12 + Math.min(0.32, e.v * 0.025)
        )
    })
  }
  reset() {
    Object.assign(this, {
      shift: 0,
      since: 9,
      gear: 0,
      rpm: 820,
      cy: null,
      spin: 0,
      ax: 0,
      gp: 0,
      chassis: null,
      abs: 0,
      knock: 0
    })
    Object.assign(this.S, { gear: 1, steer: 0, reverseTime: 0, cvy: 0, rough: 0, spin: 0, wheels: null })
    this.crash.g0 = undefined
    this.crash.me.drv = false
  }

  gears(dt, th, v) {
    // automatic: later when the pedal is down; between two gears there is no pull for a moment
    const S = this.S,
      a = Math.abs(th),
      u = Math.abs(v),
      at = (g) => u * GEAR[g] * RPM
    this.since += dt
    this.shift = Math.max(0, this.shift - dt)
    let g = this.gear
    if (th < 0 && v < 0.4) {
      g = 0
      S.gear = -1
    } else if (S.gear === -1 && (th > 0 || v > 0.4)) S.gear = 1
    if (S.gear !== -1) {
      const up = 2250 + 3700 * a ** 1.3,
        dn = 1150 + 1550 * a
      if (this.shift <= 0 && this.since > (th > 0 ? 0.55 : 1.1)) {
        if (at(g) > up && g < 5 && th >= 0 && !this.c.hb) {
          g++
          this.go(0.24)
        } else if (g && at(g) < dn && at(g - 1) < 5600) {
          g--
          this.go(0.16)
        }
      }
      if (u < 1.2) g = 0
      this.gear = g
      S.gear = g + 1
    }
    const w = at(g),
      idle = 820,
      want =
        Math.max(idle + (g < 1 ? 1500 * a * clamp(1 - u / 7, 0, 1) : 0), w) +
        (this.c.hb && a ? 1500 * a : 0) +
        Math.min(1400, this.spin * 900)
    this.rpm += (Math.min(want, 6600) - this.rpm) * ease(this.shift > 0 ? 17 : 13, dt)
    S.rpm = this.rpm
    S.load = this.shift > 0 ? 0 : a * (th * v >= -0.5 ? 1 : 0)
  }
  go(t) {
    this.shift = t
    this.since = 0
    this.S.shifted = (this.S.shifted || 0) + 1
    feel.kick(0.16, 0.1, 0.07)
  }

  step(dt) {
    if (!(dt > 0)) return
    const { S, crash } = this,
      car = S.car,
      b = crash.me,
      model = this.crowd.cars.me?.kt
    const keys = S.assist?.on ? S.assist.keys(dt) : controls(this.K, this.input),
      input = S.pedals ? S.pedals.step(keys, dt, S.v) : keys // the soft foot of a bus driver: moments/bus
    this.road.weather(this.wet())
    if (!b.drv || b.kt !== model || !this.chassis || Math.abs(car.x - b.x) + Math.abs(car.z - b.z) > 4) {
      this.reset()
      crash.size(b, model)
      this.chassis = new Chassis(b, model, S.v)
      this.chassis.suspension(car, car.y, car.y, this.road, 0)
    }
    // A full tick includes the gearbox, all contacts, collisions and suspension.
    // Avoid a frame of latency and replaying input after a pause.
    const n = Math.ceil(Math.min(0.05, dt) * 120),
      h = Math.min(0.05, dt) / n
    for (let i = 0; i < n; i++) {
      if (!this.tick(input, h)) break
    }
    S.idle = (S.idle ?? 9) + dt
    if (!S.cam && S.idle > 1.2 && Math.abs(S.v) > 1) {
      S.yaw += wrap(car.a + S.steer * 0.25 - S.yaw) * ease(3, dt)
      S.pitch += ((this.seat?.pitch ?? -0.1) - S.pitch) * ease(1.5, dt)
    }
  }

  tick({ steer, throttle, brake }, h) {
    const { S, crash, chassis: rig, W, over, solid } = this,
      car = S.car,
      b = crash.me
    const ox = car.x,
      oz = car.z,
      th = direction(S, throttle, false, h)
    if (!crash.wet) {
      this.pedals(h, th, throttle, brake)
      this.turn(h, steer)
      crash.drive(h, rig, this.c)
    }

    const s = Math.sin(car.a),
      q = Math.cos(car.a)
    let y = over(car.x, car.z, car.y, s, q),
      ref = car.y
    // A deck just over the roof is not the ground.
    if (y - car.y > 0.85 && solid(ox, oz, car.y) - car.y > 0.85) {
      ref -= 0.9
      y = over(car.x, car.z, ref, s, q)
    }
    if (crash.sink(h, y, W.water(car.x, car.z))) {
      S.wheels = null
      return !!crash.wet
    }
    if (!W.open(car.x, car.z)) {
      crash.edge(ox, oz)
      y = over(ox, oz, ref, s, q)
    } else if (y - car.y > 0.85 || crash.step1(y, ox, oz) || W.inside(car.x, car.z, car.y + 0.5)) {
      crash.stop(ox, oz, h)
      y = over(ox, oz, ref, s, q)
    }
    crash.g0 = y
    crash.pocket(h, brake ? 0 : th)
    if (crash.g0 === undefined) {
      // the recovery service moved the car
      S.p.set(car.x, car.y, car.z)
      this.reset()
      return false
    }
    rig.suspension(car, y, ref, this.road, h)
    b.y = car.y
    S.cvy = rig.air ? rig.vy : 0
    if (rig.impact) crash.land(rig.impact, h)
    S.wheels = rig.wheels
    this.gp = rig.pitch
    this.ax += (rig.ax - this.ax) * ease(14, h)
    this.touch(h)
    S.p.set(car.x, car.y, car.z)
    return true
  }

  pedals(h, th, throttle, hb) {
    const { S, c, crash, chassis } = this,
      b = crash.me,
      v = S.v,
      av = Math.abs(v)
    const bus = b.kt?.bus,
      big = bus ? 0.39 : b.m > 2600 ? 0.62 : b.m > 1900 ? 0.85 : 1
    S.thr = Math.abs(th)
    c.th = th
    c.hb = hb
    this.gears(h, th, v)
    c.drive = c.brake = 0
    if (th > 0 && v > -0.3)
      c.drive =
        th * 0.157 * torque(this.rpm) * GEAR[this.gear] * (FINAL / WHEEL) * 0.82 * big * (this.shift > 0 ? 0.08 : 1)
    else if (th > 0 || (th < 0 && v > 0.18)) c.brake = 9 * Math.abs(th)
    else if (th < 0) c.drive = 3 * th * (1 + clamp(v, -7, 0) / 7)
    else if (av > 1) c.drive = -Math.sign(v) * 0.16 * (this.rpm / 1000) * (1 - this.gear * 0.1)
    if (bus) {
      c.brake *= 0.68
      c.drive *= th > 0 ? clamp((23 - v) / 4, 0, 1) : 0.65
    }
    if (th === 0 && throttle < 0) {
      c.brake = 5
      if (av < 0.2) S.v = 0
    }
    if (hb) {
      c.brake = Math.min(c.brake, 5)
      if (av < 1.5 && !th) c.brake = Math.max(c.brake, 3)
    }
    // Hill start assistance is engine torque. An unloaded tyre still has no grip.
    if (!hb && Math.abs(th) > 0.5 && av < 2.5 && !c.brake) {
      const climb = G * Math.sin(chassis.pitch) * Math.sign(th)
      c.drive = Math.sign(th) * Math.max(Math.abs(c.drive), (climb + 0.96) * ss(2.5, 0, av))
    }
  }

  turn(h, steer) {
    const { S, crash, c, chassis } = this,
      b = crash.me,
      bus = b.kt?.bus
    const av = Math.abs(S.v),
      beta = S.v > 0 ? Math.atan2(b.lat + b.sp * chassis.rear, Math.max(av, 1)) : 0
    const angle = Math.atan((chassis.base * chassis.grip * G * (bus ? 0.52 : 1)) / (av ** 2 + 0.1))
    const lock = bus ? 0.76 : 0.61,
      limit = Math.min(lock, angle + 0.09 + 0.5 * ss(0.12, 0.4, Math.abs(beta)))
    const help = av > 3 ? -beta * 0.75 * ss(0.05, 0.16, Math.abs(beta)) * (c.hb ? 0.35 : 1) : 0
    const goal = clamp(steer * limit + help, -lock, lock)
    const rate = steer ? (bus ? 4.2 : 7.5) - 2.6 * ss(8, 28, av) : 9
    S.steer += clamp(goal - S.steer, -1, 1) * ease(rate, h)
    c.d = S.steer
  }

  touch(h) {
    const { S, chassis: rig } = this,
      speed = Math.abs(S.v)
    this.knock -= h
    if (rig.rumble > 0.21 && this.knock <= 0 && speed > 1.1) {
      const k = rig.rumble * ss(1, 10, speed)
      feel.kick(0.46 * k, 0.7 * k, 0.07)
      S.knock = Math.max(S.knock || 0, 0.85 * k)
      this.knock = 0.08
    }
    const rough = (S.rough = rig.rough * ss(0, 5, speed))
    if (rough > 0.03) feel.hold(rough * 0.16, rough * 0.47)
    if (rig.skid > 0.04 && speed > 2) feel.hold(0.1 * rig.skid, 0.12 + 0.38 * rig.skid)
    if (rig.abs) {
      this.abs = (this.abs + h * 13) % 1
      feel.hold(0, this.abs < 0.5 ? 0.3 : 0.05)
      feel.lt = this.abs < 0.5 ? 0.5 : 0
    }
    this.spin = S.spin = rig.spin
    if (this.spin > 0.05) {
      feel.hold(0, 0.12 + 0.2 * this.spin)
      feel.rt = 0.3 * this.spin
    }
  }

  // ---------------------------------------------------------------- the camera behind the car. cp: where it goes
  chase(cp, dt) {
    const S = this.S,
      c = S.car,
      W = this.W,
      b = this.crash.me,
      v = S.v,
      av = Math.abs(v),
      t = this.crowd.cars.me?.kt,
      L = t?.L || 4.4,
      tall = t?.bus ? 2.6 : t?.name === 'truck' ? 2 : t?.name === 'van' ? 1.2 : 0
    if (this.cy === null || Math.hypot(c.x - this.px, c.z - this.pz) > 12) {
      this.cy = c.y
      this.td = null
      this.flat = 0
      this.d = L / 2 + 4 + tall * 1.6
      this.gs = this.gp
    }
    this.px = c.x
    this.pz = c.z
    this.cy += (c.y - this.cy) * ease(Math.abs(c.y - this.cy) > 0.8 ? 14 : 7, dt)
    // it turns after the car, towards where the car really moves, and looks a little into the bend; the right stick has the last word
    if (S.idle > 1.1 && av > 0.8) {
      const beta = v > 2 ? Math.atan2(b.lat, v) : 0,
        k = ss(1.1, 2, S.idle),
        want = c.a - clamp(beta, -0.7, 0.7) * 0.6 + S.steer * 0.22 * ss(2, 9, v)
      S.yaw += wrap(want - S.yaw) * ease((1.6 + 0.12 * Math.min(av, 16)) * k, dt)
      this.gs += (clamp(this.gp, -0.25, 0.25) - this.gs) * ease(2, dt)
      S.pitch += (-0.155 - tall * 0.05 + this.gs * 0.75 - S.pitch) * ease(1.6 * k, dt)
    }
    this.d +=
      (L / 2 + 3.75 + tall * 1.6 + Math.min(1.5, av * 0.045) + clamp(this.ax * 0.09, -0.45, 0.4) - this.d) *
      ease(2.6, dt)
    let pitch = S.pitch
    const h = 1.2 + tall * 0.75,
      ox = c.x,
      oy = this.cy + h,
      oz = c.z,
      free = (a, D, q = pitch) => {
        const cx = Math.cos(q),
          dx = Math.sin(a) * cx,
          dy = -Math.sin(q),
          dz = Math.cos(a) * cx
        let k = 0.6
        for (; k < D; k += 0.2) if (this.wall(ox + dx * k, oy + dy * k + 0.1, oz + dz * k, k)) break
        return k >= D ? D : Math.max(0.5, k - 0.45)
      }
    this.hall = !!W.house(ox, oz, oy)
    this.behind(ox, oz, c.y)
    // under a bridge or a roof it stays behind the car, lower, instead of coming into it
    const m0 = free(S.yaw, this.d),
      low = pitch < -0.02 && m0 < this.d - 0.5 && free(S.yaw, this.d, -0.02) > m0 + 1.5
    this.flat += ((low ? -0.02 - pitch : 0) - this.flat) * ease(low ? 8 : 1.6, dt)
    if (this.flat < 1e-3) this.flat = 0
    pitch += this.flat
    const m = this.flat ? free(S.yaw, this.d) : m0,
      a = m,
      l = Math.min(this.d, free(S.yaw + 0.16, this.d) + 0.9),
      r = Math.min(this.d, free(S.yaw - 0.16, this.d) + 0.9),
      goal = Math.min(a, l, r)
    this.td ??= goal
    this.td += (goal - this.td) * ease(goal < this.td ? 9 : 2.2, dt)
    if (this.td > a) this.td = a // in at once when there is a wall, out again slowly
    const k = this.td,
      cx = Math.cos(pitch),
      up = clamp((3.6 - k) * 0.42, 0, 1.1)
    cp.set(ox + Math.sin(S.yaw) * cx * k, oy - Math.sin(pitch) * k + 0.1, oz + Math.cos(S.yaw) * cx * k)
    if (up && !this.wall(cp.x, cp.y + up, cp.z, k)) cp.y += up
    const g = W.ground(cp.x, cp.z, c.y + 0.6) + 0.35
    if (cp.y < g) cp.y = g
    // A little of the measured suspension motion reaches the chase camera.
    if (this.chassis && !this.chassis.air) {
      cp.y += clamp(this.chassis.vy * 0.014, -0.026, 0.026)
      const sway = clamp(this.chassis.dr * 0.02, -0.025, 0.025)
      cp.x += Math.cos(S.yaw) * sway
      cp.z -= Math.sin(S.yaw) * sway
    }
  }
  // buses, lorries, vans and trams close to the car and open roofs over the street, seven numbers each: the camera does not go into them
  behind(x, z, y) {
    const T = this.crash.T,
      L = (this.tall ||= [])
    L.length = 0
    const put = (X, Z, a, w, l) => {
      if (Math.abs(X - x) < 18 && Math.abs(Z - z) < 18) L.push(X, Z, a, w, l, y - 3, y + 3.6)
    }
    for (const r of ROOF)
      if (Math.abs(r[0] - x) < 50 && Math.abs(r[1] - z) < 50) {
        const g = this.W.ground(r[0], r[1], y + 1)
        L.push(r[0], r[1], r[2], r[3], r[4], g + r[5], g + r[6])
      }
    for (const c of T?.cars || [])
      if ((c.e || c.hit) && c.kt && Math.abs(c.y - y) < 3 && (c.kt.bus || c.kt.name === 'van' || c.kt.name === 'truck'))
        put(c.mx ?? c.x, c.mz ?? c.z, c.a, c.kt.W / 2 + 0.3, c.kt.L / 2 + 0.3)
    for (const t of T?.trams || [])
      if (t.trail)
        for (const m of t.m)
          if (Math.abs(m.position.y - y) < 3) put(m.position.x, m.position.z, m.rotation.y, 1.63, 4.1)
  }
  // is there something solid here, or closer to it than the picture's near edge?
  wall(x, y, z, k) {
    const W = this.W,
      r = Math.min(0.32, 0.1 + k * 0.1)
    const g = W.ground(x, z, this.S.car.y + 1)
    if (g > y - 0.28 || under(W, x, z, y, g)) return true
    const T = this.tall
    for (let i = 0; i < T.length; i += 7)
      if (y > T[i + 5] && y < T[i + 6]) {
        const X = x - T[i],
          Z = z - T[i + 1],
          s = Math.sin(T[i + 2]),
          q = Math.cos(T[i + 2])
        if (Math.abs(X * q - Z * s) < T[i + 3] && Math.abs(X * s + Z * q) < T[i + 4]) return true
      }
    for (let i = 0; i < 5; i++) {
      const X = x + (i === 1 ? r : i === 2 ? -r : 0),
        Z = z + (i === 3 ? r : i === 4 ? -r : 0)
      if (W.inside(X, Z, y - 0.3) || !!W.house(X, Z, y - 0.3) !== this.hall) return true
    }
    return false
  }
}
