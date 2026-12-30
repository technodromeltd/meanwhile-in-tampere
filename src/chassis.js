import { clamp, ease } from './motion.js'

// Body axes: f forward (-Z), u right (+X). Positive yaw turns left.
// The contact solver shares centre velocity and yaw with the collision body.
// Wheel speed is angular velocity times radius, in m/s at the tread.
const G = 9.81
const stop = (v, amount) => Math.sign(v) * Math.max(0, Math.abs(v) - amount)
const sat = (x) => clamp(x, 0, 1)

export class Chassis {
  constructor(body, model, speed) {
    const m = body.m,
      bus = model?.bus,
      heavy = m > 2000
    const base = (this.base = model?.wb || 2.65)
    this.rear = model?.ro || 1.35
    this.front = base - this.rear
    this.mass = m
    this.cg = bus ? 0.94 : heavy ? 0.76 : model?.name?.startsWith('suv') ? 0.62 : 0.52
    this.frequency = bus ? 7.1 : heavy ? 8.4 : 9.35 // sprung heave frequency (rad/s)
    this.droop = heavy ? 0.18 : 0.14
    this.bump = heavy ? 0.15 : 0.12
    this.pitchInertia = body.i
    this.rollInertia = m * ((model?.W || 1.84) ** 2 / 12 + this.cg ** 2 * 0.55)
    this.vy = this.dp = this.dr = this.ax = this.right = this.spin = this.skid = 0
    this.air = this.rough = this.impact = this.rumble = 0
    // The origins of a few meshes are centimetres off the centreline.
    // Centre each axle so equal tractive forces cannot steer the car.
    const hubs = model?.q?.wheels,
      half = (model?.W || 1.84) / 2 - 0.16
    const tf = hubs ? (hubs.fl[0] - hubs.fr[0]) / 2 : bus ? 1.02 : half
    const tr = hubs ? (hubs.rl[0] - hubs.rr[0]) / 2 : bus ? 0.99 : half
    this.wheels = [-tf, tf, -tr, tr].map((u, i) => {
      const axle = i < 2 ? this.front : -this.rear
      const mass = (m * (i < 2 ? this.rear : this.front)) / (2 * base)
      return {
        f: axle,
        u,
        mass,
        speed,
        distance: 0,
        steer: 0,
        travel: 0,
        load: mass * G,
        fx: 0,
        fy: 0,
        skid: 0,
        timer: 0,
        kerb: 0,
        rail: 0,
        rate: 0
      }
    })
  }

  // At-rest preload is proportional to the weight carried by this corner.
  // Terrain, inertial moments and the anti-roll bars all act through the
  // same springs. A drooping wheel cannot pull the body down onto a ledge.
  suspension(car, ground, ref, road, h) {
    const wheels = this.wheels,
      s = Math.sin(car.a),
      c = Math.cos(car.a)
    let grip = 0,
      rough = 0,
      tap = 0
    for (let i = 0; i < 4; i++) {
      const w = wheels[i],
        y0 = w.height,
        k0 = w.kerb,
        rail = w.rail
      w.x = car.x - s * w.f + c * w.u
      w.z = car.z - c * w.f - s * w.u
      road.sample(w, ref, s, c, h)
      // A deck over the roof, and the ground far below a bridge, belong to
      // different levels. Keep the low contact unloaded until the car lands.
      if (w.y > ground + Math.max(0.82, 0.48 * Math.abs(w.f))) w.y = ground
      w.height = w.y + w.relief
      w.level = clamp(w.height, ground - 0.35 * Math.abs(w.f) - 0.18, ground + 0.35 * Math.abs(w.f) + 0.18)
      if (h) {
        // The tyre absorbs very short edges before they reach the damper.
        const rate = clamp((w.height - y0) / h, this.vy - 3, this.vy + 3)
        w.rate += (rate - w.rate) * ease(57, h)
        if (w.load > 0) tap = Math.max(tap, ((w.kerb - k0) / h) * 0.32, (w.rail - rail) * 0.7)
      }
      grip += 0.25 * w.mu
    }
    const a = wheels[0],
      b = wheels[1],
      d = wheels[2],
      e = wheels[3]
    const front = (a.level + b.level) * 0.5,
      rear = (d.level + e.level) * 0.5
    const gp = Math.atan2(front - rear, this.base)
    const gr = Math.atan2(b.level - a.level + e.level - d.level, b.u - a.u + e.u - d.u)
    this.grip = grip
    if (!h) {
      this.pitch = car.p = gp
      this.bank = car.r = gr
      car.y = (front * this.rear + rear * this.front) / this.base
      // Entering moving traffic on a grade inherits its vertical speed.
      this.vy = a.speed * Math.tan(gp)
      for (let i = 0; i < 4; i++) wheels[i].rate = this.vy
    } else {
      this.pitch += (gp - this.pitch) * ease(14, h)
      this.bank += (gr - this.bank) * ease(14, h)
    }

    const p = Math.sin(car.p),
      r = Math.sin(car.r) * Math.cos(car.p)
    const omega = this.frequency,
      k = omega ** 2
    let support = 0,
      pitchMoment = 0,
      rollMoment = 0
    for (let i = 0; i < 4; i++) {
      const w = wheels[i]
      w.travel = clamp(w.height - car.y - p * w.f - r * w.u, -this.droop, this.bump + 0.045)
    }
    for (let i = 0; i < 4; i++) {
      const w = wheels[i],
        compression = w.travel
      const velocity = w.rate - this.vy - w.f * this.dp - w.u * this.dr
      const bar = (compression - wheels[i ^ 1].travel) * k * 0.24
      const damper = omega * (velocity > 0 ? 0.77 : 1.04) * velocity
      const bumpStop = 6200 * Math.max(0, compression - this.bump * 0.72) ** 2
      const load = G + k * compression + bar + damper + bumpStop
      w.load = compression <= -this.droop ? 0 : w.mass * clamp(load, 0, 4.5 * G)
      support += w.load
      pitchMoment += w.load * w.f
      rollMoment += w.load * w.u
      if (w.load > 0) rough += 0.25 * Math.abs(velocity)
    }

    this.impact = 0
    if (!h) return
    if (support < 0.02 * this.mass * G) this.air += h
    else {
      if (this.air > 0.08 && this.vy < -2.6) this.impact = -this.vy
      this.air = 0
    }
    this.vy += (support / this.mass - G) * h
    this.dp += ((pitchMoment + this.ax * this.mass * this.cg) * h) / this.pitchInertia
    this.dr += ((rollMoment + this.right * this.mass * this.cg) * h) / this.rollInertia
    car.y += this.vy * h
    car.p += this.dp * h
    car.r += this.dr * h
    // A height field can leave a body balanced on a ridge. The undertray
    // catches it before it clips through. Rollover is outside the box solver.
    if (car.y < ground - this.bump) {
      car.y = ground - this.bump
      this.vy = Math.max(0, this.vy)
    }
    const pitch = clamp(car.p, this.pitch - 0.19, this.pitch + 0.19)
    const roll = clamp(car.r, this.bank - 0.21, this.bank + 0.21)
    if (car.p !== pitch) {
      this.dp = 0
      car.p = pitch
    }
    if (car.r !== roll) {
      this.dr = 0
      car.r = roll
    }
    this.rough += (sat(rough * 1.9) - this.rough) * ease(11, h)
    this.rumble = Math.max(this.rumble * Math.exp(-h * 24), sat(tap))
  }

  // Semi-implicit rolling constraint. The finite wheel inertia is reflected
  // at the tread (I/r²). Solve the linear slip stiffness implicitly to avoid
  // the usual low-speed chatter, then project both forces onto one grip circle.
  forces(S, b, input, h) {
    const v = S.v,
      av = Math.abs(v),
      lat = b.lat,
      yaw = b.sp,
      turn = Math.tan(input.d)
    let forward = 0,
      right = 0,
      moment = 0,
      spin = 0,
      skid = 0,
      abs = false
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i],
        front = i < 2,
        locked = !front && input.hb
      w.steer = front ? Math.atan(turn / (1 + (w.u * turn) / this.base)) : 0
      const cs = Math.cos(w.steer),
        sn = Math.sin(w.steer)
      const vf = v + yaw * w.u,
        vr = lat - yaw * w.f
      const along = vf * cs - vr * sn,
        across = vr * cs + vf * sn
      const speed = Math.abs(along),
        ref = Math.max(1.3, speed)
      const load = w.load,
        limit = (w.limit = load * w.mu * clamp(1.08 - (0.08 * load) / (w.mass * G), 0.83, 1.08))
      const inertia = w.mass * 0.036,
        step = h / inertia
      let fx = 0,
        fy = 0
      if (locked) {
        w.speed = 0
        const loss = Math.min((0.78 * limit) / Math.max(0.1, Math.hypot(along, across)), (w.mass * 0.7) / h)
        fx = -along * loss
        fy = -across * loss
      } else {
        const demand = input.drive * this.mass * (front ? 0.31 : 0.19)
        const brake = input.brake * w.mass
        // Back out torque as spin builds. Service brake modulation is local
        // to the tyre, so a verge under two wheels produces a yaw moment.
        const excess = (w.speed - along) * Math.sign(demand)
        const traction = limit * (1.1 - 0.28 * sat((excess - 0.09 * ref) / 1.8))
        const drive = clamp(demand, -traction, traction)
        // A combined turn and stop can exhaust the grip circle well before
        // a straight-line stop. Release pressure as the wheel starts to lock.
        const slipRatio = (speed - w.speed * Math.sign(along)) / ref
        const release = sat((slipRatio - 0.085) / 0.07) * sat((speed - 1) / 2)
        const brakeLimit = limit * (0.96 - 0.62 * release)
        abs ||= brake > brakeLimit && speed > 4 && load > 0
        const stiffness = Math.min((13 * limit) / ref, (0.82 * w.mass) / h)
        // A stopped wheel can still transmit torque through the brake.
        // Include that reaction in the implicit solve to hold on hills.
        const free = w.speed + drive * step
        const budget = Math.min(brake, brakeLimit) * step
        const predicted = free - clamp(free + stiffness * along * step, -budget, budget)
        fx = ((predicted - along) * stiffness) / (1 + step * stiffness)
        // Progressive lateral breakaway. Leave more cornering stiffness
        // at the rear so the car pushes wide under power before it spins.
        const slip = Math.abs(across) / ref
        const side = Math.sin(1.43 * Math.atan((front ? 7.4 : 8.6) * slip)) * limit
        fy = -Math.sign(across) * Math.min(side, (Math.abs(across) * w.mass * 0.72) / h)
        const scale = limit / Math.max(1e-8, Math.hypot(fx, fy))
        if (scale < 1) {
          fx *= scale
          fy *= scale
        }
        w.speed = predicted - fx * step
        if (brake && w.speed * (free || along) < 0) w.speed = 0
      }
      w.distance += w.speed * h
      w.fx = fx
      w.fy = fy
      // A contact can leave a mark only when work is being dissipated.
      const slipSpeed = w.speed - along
      const loss = Math.max(0, fx * slipSpeed - fy * across) / Math.max(1, limit)
      w.skid = load > 0 ? sat((loss - 0.095 * ref - 0.18) / 2.8) : 0
      skid = Math.max(skid, w.skid)
      if (input.th && !locked && !input.brake && load > 0)
        spin = Math.max(spin, sat((Math.sign(input.th) * slipSpeed - 0.07 * ref) / 2))
      const drag = clamp((along * w.mass) / h, -w.rr * load, w.rr * load)
      const F = (fx - drag) * cs + fy * sn,
        R = fy * cs - (fx - drag) * sn
      forward += F
      right += R
      moment += F * w.u - R * w.f
    }
    this.abs = abs
    this.skid = skid
    this.spin += (spin - this.spin) * ease(16, h)
    this.ax = forward / this.mass
    this.right = right / this.mass
    const hill = this.air || (av < 0.16 && !input.th) ? 0 : G * Math.sin(this.pitch)
    const bank = this.air ? 0 : -G * Math.sin(this.bank)
    const slide = stop(bank, 6.5 * this.grip)
    let u = v + (this.ax - hill - v * (0.02 + av * 0.0006)) * h
    const r = lat + (this.right + slide) * h
    b.sp = (yaw + (moment / b.i) * h) * Math.exp(-h * (this.air ? 0 : 0.28 + 2.2 * sat(Math.abs(yaw) - 1.55)))
    if (input.brake && u * v < 0) u = 0
    // Keep world momentum as the body frame turns underneath it.
    const ds = b.sp * h,
      c = Math.cos(ds),
      s = Math.sin(ds)
    S.v = u * c - r * s
    b.lat = u * s + r * c
    if (!input.th && Math.abs(S.v) < 0.048 && Math.abs(b.lat) < 0.065 && Math.abs(b.sp) < 0.045) {
      S.v = b.lat = b.sp = 0
      for (let i = 0; i < 4; i++) this.wheels[i].speed = 0
    }
  }
}
