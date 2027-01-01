// Rules of the bus shift: the line and where the bus is on it, the timetable, the comfort of the passengers, the pedals and the stars.
// No three.js and no browser here: tests/moment-bus.test.js
const { hypot, atan2, sin, cos, min, max, abs, round } = Math
export const clamp = (v, a, b) => max(a, min(b, v))
export const wrap = (a) => a - round(a / (2 * Math.PI)) * 2 * Math.PI

/** The line with round corners, a point every metre: { n, x, z, a (yaw of the bus), L } */
export function lay(points) {
  const raw = []
  points.forEach(([x, z, r], i) => {
    const p = points[i - 1],
      n = points[i + 1]
    if (!r || !p || !n) return raw.push([x, z])
    const l1 = hypot(p[0] - x, p[1] - z),
      l2 = hypot(n[0] - x, n[1] - z),
      u = [(p[0] - x) / l1, (p[1] - z) / l1],
      v = [(n[0] - x) / l2, (n[1] - z) / l2],
      half = Math.acos(clamp(u[0] * v[0] + u[1] * v[1], -1, 1)) / 2
    if (half > 1.56) return raw.push([x, z])
    // the arc touches both sides; where there is no room for the whole radius it gets smaller
    const t = min(r / Math.tan(half), l1 * 0.49, l2 * 0.49),
      R = t * Math.tan(half),
      m = hypot(u[0] + v[0], u[1] + v[1]),
      cx = x + ((u[0] + v[0]) / m) * (R / sin(half)),
      cz = z + ((u[1] + v[1]) / m) * (R / sin(half)),
      a0 = atan2(z + u[1] * t - cz, x + u[0] * t - cx),
      turn = wrap(atan2(z + v[1] * t - cz, x + v[0] * t - cx) - a0),
      k = max(2, Math.ceil((abs(turn) * R) / 0.5))
    for (let j = 0; j <= k; j++) raw.push([cx + R * cos(a0 + (turn * j) / k), cz + R * sin(a0 + (turn * j) / k)])
  })
  const s = [0]
  for (let i = 1; i < raw.length; i++) s.push(s[i - 1] + hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]))
  const L = s[s.length - 1],
    n = Math.floor(L) + 1,
    x = [],
    z = [],
    a = []
  for (let d = 0, i = 0; d < n; d++) {
    while (i < s.length - 2 && s[i + 1] < d) i++
    const t = (d - s[i]) / (s[i + 1] - s[i] || 1)
    x.push(raw[i][0] + (raw[i + 1][0] - raw[i][0]) * t)
    z.push(raw[i][1] + (raw[i + 1][1] - raw[i][1]) * t)
  }
  for (let d = 0; d < n; d++) {
    const i = max(0, d - 1),
      j = min(n - 1, d + 1)
    a.push(atan2(x[i] - x[j], z[i] - z[j]))
  }
  return { n, x, z, a, L: n - 1 }
}
/** the line at s metres: [x, z, yaw] */
export function at(line, s) {
  s = clamp(s, 0, line.L)
  const i = min(line.n - 2, Math.floor(s)),
    t = s - i
  return [
    line.x[i] + (line.x[i + 1] - line.x[i]) * t,
    line.z[i] + (line.z[i + 1] - line.z[i]) * t,
    line.a[i] + wrap(line.a[i + 1] - line.a[i]) * t
  ]
}
/** Where on the line is this place? Looks between from and to, because the line comes back to where it began.
 * s: metres along it, off: metres beside it, to the right is positive */
export function find(line, x, z, from = 0, to = line.L) {
  let best = Infinity,
    k = 0
  for (let i = max(0, Math.floor(from)), e = min(line.n - 1, Math.ceil(to)); i <= e; i++) {
    const d = (line.x[i] - x) ** 2 + (line.z[i] - z) ** 2
    if (d < best) {
      best = d
      k = i
    }
  }
  const a = line.a[k],
    dx = x - line.x[k],
    dz = z - line.z[k]
  return { s: clamp(k - dx * sin(a) - dz * cos(a), 0, line.L), off: dx * cos(a) - dz * sin(a), d: Math.sqrt(best), a }
}

/** the stops with their metres along the line; each is looked for after the one before it, as the line passes places twice */
export function along(line, halts) {
  let from = 0
  return halts.map((h) => {
    const s = find(line, ...h.at, from, h.last ? line.L : from + 480).s
    from = s + 30
    return { ...h, s }
  })
}

// ---- the timetable: a calm driver arrives a few seconds before the time. In seconds from the start of the shift.
const PACE = 6.8, // metres a second over a whole leg, corners and setting off included
  STAY = 15,
  FIRST = 16
export function timetable(halts) {
  const t = []
  halts.forEach((h, i) => t.push(i ? t[i - 1] + 5 + (h.s - halts[i - 1].s) / PACE + (h.last ? 0 : STAY) : FIRST))
  return t
}
/** how late the bus is on its way to stop i (k: the next one) at s metres; less than 0 is early */
export function lateAt(halts, times, k, s, clock) {
  if (!k) return clock - times[0]
  const a = halts[k - 1],
    b = halts[k],
    arrive = times[k] - (b.last ? 0 : STAY)
  return clock - (times[k - 1] + (arrive - times[k - 1]) * clamp((s - a.s) / (b.s - a.s), 0, 1))
}
export const ON_TIME = 10 // seconds either way that nobody minds; waiting for the runner fits in
/** 0..1 for one departure */
export const punctual = (late) =>
  late < -ON_TIME ? clamp(1 - (-ON_TIME - late) / 14, 0.2, 1) : clamp(1 - (late - ON_TIME) / 60, 0, 1)
/** ['early' | 'late' | 'on', seconds] */
export const word = (late) => (abs(late) <= ON_TIME ? ['on', 0] : [late < 0 ? 'early' : 'late', round(abs(late))])

/** 0..1: how exactly the bus stands at the mark */
export const exact = (ahead, side) => clamp(1 - hypot(ahead, side * 0.6) / 1.6, 0, 1)
/** the bus beside the mark of a stop. ahead: metres still to drive, side: metres from the line, turn: how crooked */
export function halt(ahead, side, turn) {
  const a = abs(ahead)
  if (a <= 1.5 && abs(side) <= 0.9 && abs(turn) < 0.16) return 'good'
  return a <= 6 && abs(side) <= 2.6 && abs(turn) < 0.5 ? 'near' : ''
}

// ---- what the passengers feel
export const LIMIT = { brake: 2.3, side: 2.2, start: 2.6 }
export class Comfort {
  constructor() {
    this.level = this.top = 1
    this.v = this.a = this.g = 0
    this.calm = 0
    this.on = '' // the jolt that goes on now
    this.hard = 0 // how hard it is, 0..1
    this.jolts = 0
    this.care = 1 // more than 1: everybody stands already
  }
  /** v: speed, yawRate: radians a second. Returns what a new jolt is: 'brake', 'side', 'start' or nothing.
   * Nothing is taken away outside of a jolt, so that every loss can be seen and heard */
  feel(dt, v, yawRate) {
    if (!(dt > 0)) return ''
    const acc = clamp((v - this.v) / dt, -12, 12)
    this.v = v
    // a body gives way for a moment, so one knock between two pictures is nothing
    this.a += (acc - this.a) * (1 - Math.exp(-dt / 0.22))
    this.g += (abs(v * yawRate) - this.g) * (1 - Math.exp(-dt / 0.3))
    const brake = -this.a - LIMIT.brake,
      side = this.g - LIMIT.side,
      start = this.a - LIMIT.start,
      worst = max(brake, side, start)
    if (worst <= (this.on ? 0 : 0.3)) {
      this.on = ''
      this.hard = 0
      this.calm += dt
      // who is driven softly for a while forgives
      if (this.calm > 2 && v > 2) this.level = min(this.top, this.level + 0.0035 * dt)
      return ''
    }
    this.calm = 0
    this.hard = min(1, worst / 3)
    this.level = max(0, this.level - (0.035 + 0.1 * this.hard) * this.care * dt)
    if (this.on) return ''
    this.on = worst === brake ? 'brake' : worst === side ? 'side' : 'start'
    this.jolts++
    this.level = max(0, this.level - 0.015 * this.care)
    return this.on
  }
  /** a bump or a collision: part of the whole at once, and a good part of it is not forgotten */
  hit(amount) {
    this.top = max(0.3, this.top - amount * 0.7)
    this.level = max(0, this.level - amount)
    this.calm = 0
    this.jolts++
  }
}

/** A body on its feet or on a seat: a soft spring that the bus pulls at. ahead: the speed grows, right: the bus turns to the right */
export class Sway {
  constructor(stands, seed = 0.5) {
    this.p = this.r = this.vp = this.vr = 0
    this.w = 4.6 + seed * 1.8 // how fast it swings
    this.k = stands ? 0.062 + seed * 0.016 : 0.03 + seed * 0.01
    this.most = stands ? 0.34 : 0.2
  }
  step(dt, ahead, right) {
    dt = min(dt, 0.05)
    const go = (x, v, to) => v + ((to - x) * this.w * this.w - v * 2 * 0.34 * this.w) * dt
    this.vp = go(this.p, this.vp, clamp(-ahead * this.k, -this.most, this.most))
    this.vr = go(this.r, this.vr, clamp(-right * this.k, -this.most, this.most))
    this.p += this.vp * dt
    this.r += this.vr * dt
  }
}

// ---- the pedals. A key is down or up, a bus driver's foot is not: the brake bites softly and gets hard only when it stays down.
export class Pedals {
  constructor() {
    this.go = this.down = this.hold = 0
  }
  /** wheel: where the arrows would turn the wheel, -1..1, or null far from them */
  step(raw, dt, v, wheel = null) {
    let th = raw.throttle
    if (raw.brake && v > 0.25) {
      // the emergency brake does not ask
      this.down = 9
      th = -1
    }
    this.hold = raw.steer ? min(1, this.hold + dt * 0.9) : 0
    if (th < 0 && v > 0.25) {
      this.down += dt
      this.go = 0
      th *= this.down < 2.6 ? 0.37 : min(1, 0.37 + (this.down - 2.6) * 0.45)
    } else {
      this.down = 0
      this.go = th > 0 ? min(1, this.go + dt * 1.6) : 0
      if (th > 0) th *= 0.25 + 0.6 * this.go
      else if (th < 0) th *= 0.5
    }
    // at speed the whole turn of the wheel would throw everybody against the window
    // – unless the driver insists
    const top = clamp(1.12 - max(0, v - 3) * 0.085, 0.42, 1)
    let steer = raw.steer * (top + (max(top, 0.8) - top) * max(0, this.hold * 2 - 1))
    // the corners are narrow for a bus and a key is only on or off: the wheel leans towards the arrows, the driver still turns it
    if (wheel !== null && v > 0.5)
      steer = !raw.steer ? wheel * 0.45 : steer * wheel > 0 ? steer + (wheel - steer) * 0.7 : steer
    // the emergency brake alone stops straight; with the wheel turned the tail comes round
    return { ...raw, throttle: th, steer, brake: !!raw.brake && (v < 2 || !!raw.steer) }
  }
}

/** the turn of the wheel, radians, that takes the front axle to the line some metres ahead; null when the bus is not on the line */
export function aim(line, s, car, v, off, turn) {
  if (abs(off) > 3 || abs(turn) > 0.8) return null
  const [x, z] = at(line, s + 7.5 + v * 0.55),
    dx = x - car.x,
    dz = z - car.z,
    f = -(dx * sin(car.a) + dz * cos(car.a)),
    r = dx * cos(car.a) - dz * sin(car.a)
  return -Math.atan((2 * 6.8 * r) / (f * f + r * r))
}

// ---- the end
/** r: { late: [seconds at each departure], stops (how many there were), comfort 0..1, neat, missed, runner, seated } */
export function result(r) {
  const gone = r.late.length,
    time = gone ? (r.late.reduce((n, l) => n + punctual(l), 0) / gone) * (gone / r.stops) : 0,
    care = clamp(
      (gone / r.stops) * 0.5 +
        (r.neat / r.stops) * 0.2 +
        (r.runner ? 0.15 : 0) +
        (r.seated ? 0.15 : 0) -
        r.missed * 0.15,
      0,
      1
    ),
    smooth = gone ? r.comfort * min(1, (gone + 1) / r.stops) : 0,
    score = round(100 * (0.4 * time + 0.35 * smooth + 0.25 * care)),
    least = min(time, smooth, care)
  // three stars want all of it good, not one thing very good
  const stars = score >= 88 && least >= 0.7 && r.runner ? 3 : score >= 62 ? 2 : score >= 30 ? 1 : 0
  return { stars, score, time, smooth, care, onTime: r.late.filter((l) => abs(l) <= ON_TIME).length }
}

/** What was the shortest way to the next star? 'runner', 'time', 'comfort', 'neat', 'missed' or 'few'; nothing with three stars */
export function missing(r) {
  const have = result(r).stars
  if (have > 2) return ''
  const tries = [
    ['runner', { runner: true }],
    ['neat', { neat: r.stops }],
    ['missed', { missed: 0, neat: r.neat + r.missed }],
    ['comfort', { comfort: max(r.comfort, 0.85) }],
    ['time', { late: r.late.map(() => 0) }]
  ]
  for (const [k, o] of tries) if (result({ ...r, ...o }).stars > have) return k
  // no single thing was enough: the one that costs most
  const q = result(r)
  return r.late.length < r.stops
    ? 'few'
    : q.smooth <= min(q.time, q.care)
      ? 'comfort'
      : q.time <= q.care
        ? 'time'
        : 'runner'
}
