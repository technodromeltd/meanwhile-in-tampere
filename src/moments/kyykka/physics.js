// A small rigid body solver for one case: a thrown bat, little wooden pins and flat ground. No three.js and no browser here, a fixed
// step and no chance in it, so the same throw always ends the same way: the game looks ahead with a copy, tests/moment-kyykka.test.js too.
// Metres, seconds, kilograms. y is up, the throw goes to -z, and every body is round about its own y axis.
export const STEP = 1 / 360,
  // half as big again as real pins, and a bat to match: they are seen from ten metres away
  PIN = { h: 0.15, r: 0.054, m: 0.2 },
  BAT = { len: 1.02, r: 0.05, grip: 0.0195, m: 2.6, lo: -0.635, neck: -0.24, hi: 0.385 }
const G = 9.81,
  ROUNDS = 10, // passes of the solver
  SLOP = 0.0006,
  LINK = 2 * PIN.r + 0.02,
  // a body is a row of rings [place on the axis, radius] with the balance point at 0: a pin has two, the bat also the one where its handle begins
  PIN_RINGS = [
    [-PIN.h / 2, PIN.r],
    [PIN.h / 2, PIN.r]
  ],
  BAT_RINGS = [
    [BAT.lo, BAT.grip],
    [BAT.neck, BAT.r],
    [BAT.hi, BAT.r]
  ]
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

/** how the ground holds (mu), gives back (e), slows what turns (roll) and what moves on it (drag) */
export const GROUND = {
  grass: { mu: 0.4, e: 0.22, roll: 2.2, drag: 0.5 },
  snow: { mu: 0.22, e: 0.1, roll: 2, drag: 0.55 }
}

function body(kind, rings, m, r, len) {
  const ax = (m * r * r) / 2,
    pe = (m * (3 * r * r + len * len)) / 12
  return {
    kind,
    rings,
    lo: rings[0][0],
    hi: rings[rings.length - 1][0],
    reach: Math.hypot(Math.max(-rings[0][0], rings[rings.length - 1][0]), r),
    im: 1 / m,
    ia: 1 / ax,
    ip: 1 / pe,
    x: 0,
    y: 0,
    z: 0,
    q: [0, 0, 0, 1],
    a: [0, 1, 0], // the axis, always from q
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    sleep: true,
    calm: 0,
    down: false, // touches the ground
    gone: false // out of the game: it lies where it is and nothing hits it
  }
}
export const pin = (x, y, z) => Object.assign(body('pin', PIN_RINGS, PIN.m, PIN.r, PIN.h), { x, y, z })
export const bat = () => body('bat', BAT_RINGS, BAT.m, BAT.r, BAT.len)
const axis = (b) => {
  const [x, y, z, w] = b.q
  b.a[0] = 2 * (x * y - w * z)
  b.a[1] = 1 - 2 * (x * x + z * z)
  b.a[2] = 2 * (y * z + w * x)
}
/** turns a body so that its axis points along (x, y, z) */
export function point(b, x, y, z) {
  const l = Math.hypot(x, y, z) || 1,
    w = 1 + y / l
  b.q = w < 1e-5 ? [1, 0, 0, 0] : [z / l, 0, -x / l, w]
  const n = Math.hypot(...b.q)
  b.q = b.q.map((v) => v / n)
  axis(b)
  return b
}
const wide = (b, s) =>
  b.kind === 'pin' ? PIN.r : s < BAT.neck ? BAT.grip + ((s - BAT.lo) / (BAT.neck - BAT.lo)) ** 3 * 0.015 : BAT.r

export class World {
  constructor(ground = GROUND.grass) {
    this.ground = ground
    this.pins = []
    this.bat = null
    this.t = 0
    this.hits = [] // what was heard in this call of run(): { wood, j, x, z }
    this.seen = new Map()
    this.n = 0
    this.c = []
  }
  /** a copy to look ahead with */
  clone() {
    const w = new World(this.ground),
      copy = (b) => ({ ...b, q: [...b.q], a: [...b.a] })
    w.pins = this.pins.map(copy)
    w.bat = this.bat && copy(this.bat)
    return w
  }
  get still() {
    return (!this.bat || this.bat.sleep) && this.pins.every((p) => p.gone || p.sleep)
  }
  throw(b) {
    this.bat = Object.assign(b, { sleep: false, calm: 0 })
    this.t = 0
    for (const p of this.pins) p.hot = false // the bat lifts a pin once in a throw
    this.seen.clear()
  }
  /** every body comes to rest at once */
  halt() {
    for (const b of [this.bat, ...this.pins]) if (b) this.rest(b)
  }
  rest(b) {
    b.sleep = true
    b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0
  }
  wake(b) {
    if (!b.sleep) return
    b.sleep = false
    b.calm = 0
    for (const p of this.pins)
      if (p.sleep && !p.gone && Math.abs(p.y - b.y) < PIN.h * 1.15 && Math.hypot(p.x - b.x, p.z - b.z) < LINK)
        this.wake(p)
  }
  contact(a, b, nx, ny, nz, px, py, pz, depth) {
    const c = (this.c[this.n] ||= {})
    this.n++
    c.a = a
    c.b = b
    c.nx = nx
    c.ny = ny
    c.nz = nz
    c.ax = px - a.x
    c.ay = py - a.y
    c.az = pz - a.z
    c.bx = b ? px - b.x : 0
    c.by = b ? py - b.y : 0
    c.bz = b ? pz - b.z : 0
    c.depth = depth
    c.j = c.ju = c.jv = 0
  }
  floor(b) {
    b.down = false
    if (b.y - b.reach > 0.01) return
    const [ax, ay, az] = b.a
    // the lowest direction across the axis; any one will do for a body that stands
    let dx = ax * ay,
      dy = ay * ay - 1,
      dz = az * ay,
      l = Math.hypot(dx, dy, dz)
    if (l < 1e-3) {
      dx = 1
      dy = dz = 0
      l = 1
    }
    dx /= l
    dy /= l
    dz /= l
    const ex = ay * dz - az * dy,
      ey = az * dx - ax * dz,
      ez = ax * dy - ay * dx,
      round = Math.abs(ay) > 0.5
    for (const [s, r] of b.rings) {
      const x = b.x + ax * s,
        y = b.y + ay * s,
        z = b.z + az * s
      if (y - r > 0.002) continue
      for (let k = 0; k < (round ? 4 : 1); k++) {
        const u = (k === 0 ? 1 : k === 1 ? -1 : 0) * r,
          v = (k === 2 ? 1 : k === 3 ? -1 : 0) * r,
          py = y + dy * u + ey * v
        if (py < SLOP) {
          b.down = true
          this.contact(b, null, 0, 1, 0, x + dx * u + ex * v, py, z + dz * u + ez * v, -py)
        }
      }
    }
  }
  // side against side: the nearest points of the two axes
  sides(a, b) {
    const [ux, uy, uz] = a.a,
      [vx, vy, vz] = b.a,
      dx = a.x - b.x,
      dy = a.y - b.y,
      dz = a.z - b.z,
      uv = ux * vx + uy * vy + uz * vz,
      ud = ux * dx + uy * dy + uz * dz,
      vd = vx * dx + vy * dy + vz * dz,
      den = 1 - uv * uv
    let s, t
    if (den < 0.02) {
      // nearly parallel: the middle of the part they share
      const k = uv < 0 ? -1 : 1,
        lo = Math.max(a.lo, k > 0 ? b.lo - ud : -b.hi - ud),
        hi = Math.min(a.hi, k > 0 ? b.hi - ud : -b.lo - ud)
      if (hi - lo < 0.006) return // one stands on the other: that is for ends()
      s = clamp((lo + hi) / 2, a.lo, a.hi)
      t = clamp(vd + uv * s, b.lo, b.hi)
    } else {
      s = clamp((uv * vd - ud) / den, a.lo, a.hi)
      t = clamp(vd + uv * s, b.lo, b.hi)
      s = clamp(uv * t - ud, a.lo, a.hi)
    }
    const nx = dx + ux * s - vx * t,
      ny = dy + uy * s - vy * t,
      nz = dz + uz * s - vz * t,
      l = Math.hypot(nx, ny, nz),
      rb = wide(b, t),
      depth = wide(a, s) + rb - l
    if (depth < 0 || l < 1e-5) return
    // beyond a flat end there is no side; the ends are looked at on their own
    const na = Math.abs(nx * ux + ny * uy + nz * uz) / l,
      nb = Math.abs(nx * vx + ny * vy + nz * vz) / l
    if (na > 0.35 || nb > 0.35) return
    const k = (rb - depth / 2) / l
    this.contact(
      a,
      b,
      nx / l,
      ny / l,
      nz / l,
      b.x + vx * t + nx * k,
      b.y + vy * t + ny * k,
      b.z + vz * t + nz * k,
      depth
    )
  }
  // flat ends of a inside b
  ends(a, b, turn) {
    const [ux, uy, uz] = a.a,
      [vx, vy, vz] = b.a
    let px = uy,
      py = -ux,
      pz = 0,
      l = Math.hypot(px, py)
    if (l < 0.1) {
      px = 0
      py = uz
      pz = -uy
      l = Math.hypot(py, pz)
    }
    px /= l
    py /= l
    pz /= l
    const qx = uy * pz - uz * py,
      qy = uz * px - ux * pz,
      qz = ux * py - uy * px
    for (const e of [0, a.rings.length - 1]) {
      const [s, r] = a.rings[e]
      for (let k = 0; k < 4; k++) {
        const c = (k === 0 ? 0.84 : k === 1 ? -0.84 : 0) * r,
          d = (k === 2 ? 0.84 : k === 3 ? -0.84 : 0) * r,
          x = a.x + ux * s + px * c + qx * d,
          y = a.y + uy * s + py * c + qy * d,
          z = a.z + uz * s + pz * c + qz * d,
          dx = x - b.x,
          dy = y - b.y,
          dz = z - b.z,
          t = dx * vx + dy * vy + dz * vz
        if (t < b.lo || t > b.hi) continue
        const ox = dx - vx * t,
          oy = dy - vy * t,
          oz = dz - vz * t,
          out = Math.hypot(ox, oy, oz),
          side = wide(b, t) - out,
          end = Math.min(t - b.lo, b.hi - t)
        if (side <= 0) continue
        let nx, ny, nz, depth
        if (end < side || out < 1e-5) {
          const k = t - b.lo < b.hi - t ? -1 : 1
          nx = vx * k
          ny = vy * k
          nz = vz * k
          depth = end
        } else {
          nx = ox / out
          ny = oy / out
          nz = oz / out
          depth = side
        }
        turn ? this.contact(b, a, -nx, -ny, -nz, x, y, z, depth) : this.contact(a, b, nx, ny, nz, x, y, z, depth)
      }
    }
  }
  pair(a, b) {
    const reach = a.reach + b.reach,
      dx = a.x - b.x,
      dy = a.y - b.y,
      dz = a.z - b.z
    if (dx * dx + dy * dy + dz * dz > reach * reach) return
    const from = this.n
    this.sides(a, b)
    this.ends(a, b)
    this.ends(b, a, true)
    if (this.n === from || (!a.sleep && !b.sleep)) return
    // something that lies still is as good as nailed down until it is really hit
    const still = a.sleep ? a : b,
      on = a.sleep ? b : a
    if (Math.hypot(on.vx, on.vy, on.vz) + Math.hypot(on.wx, on.wy, on.wz) * PIN.r > 0.06) this.wake(still)
  }
  step() {
    const h = STEP,
      { mu, e, roll, drag } = this.ground,
      live = this.live || (this.live = [])
    live.length = 0
    if (this.bat) live.push(this.bat)
    for (const p of this.pins) if (!p.gone) live.push(p)
    this.n = 0
    for (const b of live)
      if (!b.sleep) {
        b.vy -= G * h
        this.floor(b)
      }
    for (let i = 0; i < live.length; i++)
      for (let k = i + 1; k < live.length; k++) if (!live[i].sleep || !live[k].sleep) this.pair(live[i], live[k])
    for (let i = 0; i < this.n; i++) this.ready(this.c[i], e, mu)
    for (let k = 0; k < ROUNDS; k++) for (let i = 0; i < this.n; i++) this.solve(this.c[i])
    this.listen()
    // what sank into each other is moved apart, without giving it any speed
    for (let i = 0; i < this.n; i++) {
      const { a, b, nx, ny, nz, depth } = this.c[i],
        ma = a.sleep ? 0 : a.im,
        mb = !b || b.sleep ? 0 : b.im,
        k = depth > SLOP && ma + mb ? (0.14 * (depth - SLOP)) / (ma + mb) : 0
      if (!k) continue
      a.x += nx * k * ma
      a.y += ny * k * ma
      a.z += nz * k * ma
      if (!mb) continue
      b.x -= nx * k * mb
      b.y -= ny * k * mb
      b.z -= nz * k * mb
    }
    for (const b of live) {
      if (b.sleep) continue
      b.x += b.vx * h
      b.y += b.vy * h
      b.z += b.vz * h
      const [x, y, z, w] = b.q,
        k = h / 2,
        q = b.q
      q[0] += k * (b.wx * w + b.wy * z - b.wz * y)
      q[1] += k * (b.wy * w + b.wz * x - b.wx * z)
      q[2] += k * (b.wz * w + b.wx * y - b.wy * x)
      q[3] -= k * (b.wx * x + b.wy * y + b.wz * z)
      const l = Math.hypot(q[0], q[1], q[2], q[3]),
        [ax, ay, az] = b.a
      for (let i = 0; i < 4; i++) q[i] /= l
      axis(b)
      // the spin about its own axis goes with the axis; without this a rolling bat that turns would lift itself off the ground
      const own = (b.wx * ax + b.wy * ay + b.wz * az) * (1 - b.ip / b.ia)
      b.wx += own * (b.a[0] - ax)
      b.wy += own * (b.a[1] - ay)
      b.wz += own * (b.a[2] - az)
      if (b.down) {
        const s = Math.exp(-roll * h)
        b.wx *= s
        b.wy *= s
        b.wz *= s
        // nobody mows behind the squares: a bat stops there and does not slide into the street
        const d = Math.exp(-(b.z < -13.6 || b.z > 6 ? 5 : Math.abs(b.x) > 3.4 ? 3.5 : drag) * h)
        b.vx *= d
        b.vz *= d
      }
      const slow =
        b.vx * b.vx +
        b.vy * b.vy +
        b.vz * b.vz +
        (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz) * (b.kind === 'pin' ? 0.0016 : 0.04)
      if (b.kind === 'pin') {
        // neither higher than a man nor out into the street: fast enough to sting, slow enough to be seen
        if (b.vy > 5.6) b.vy = 5.6
        const v = Math.hypot(b.vx, b.vz),
          most = b.z < -13.6 || b.z > 6 || Math.abs(b.x) > 3.4 ? Math.max(3, v * 0.988) : 10.5
        if (v > most) {
          b.vx *= most / v
          b.vz *= most / v
        }
      }
      b.calm = slow < 0.0032 ? b.calm + h : 0
      if (b.calm > 0.16) this.rest(b)
    }
    this.t += h
  }
  ready(c, e, mu) {
    const { a, b, nx, ny, nz } = c
    // two directions along the surface
    let ux = ny,
      uy = -nx,
      uz = 0,
      l = Math.hypot(ux, uy)
    if (l < 0.1) {
      ux = 0
      uy = nz
      uz = -ny
      l = Math.hypot(uy, uz)
    }
    c.ux = ux /= l
    c.uy = uy /= l
    c.uz = uz /= l
    c.vx = ny * uz - nz * uy
    c.vy = nz * ux - nx * uz
    c.vz = nx * uy - ny * ux
    c.mn = 1 / (this.mass(a, c.ax, c.ay, c.az, nx, ny, nz) + (b ? this.mass(b, c.bx, c.by, c.bz, nx, ny, nz) : 0) || 1)
    c.mu_ = 1 / (this.mass(a, c.ax, c.ay, c.az, ux, uy, uz) + (b ? this.mass(b, c.bx, c.by, c.bz, ux, uy, uz) : 0) || 1)
    c.mv =
      1 /
      (this.mass(a, c.ax, c.ay, c.az, c.vx, c.vy, c.vz) + (b ? this.mass(b, c.bx, c.by, c.bz, c.vx, c.vy, c.vz) : 0) ||
        1)
    const v = this.along(c, nx, ny, nz)
    c.in = -v
    const hard = b && (a.kind === 'bat' || b.kind === 'bat')
    c.want = v < -0.35 ? -v * (hard ? 0.62 : b ? 0.5 : a.kind === 'bat' ? e * 0.25 : e) : 0
    c.f = b ? 0.3 : a.kind === 'bat' ? mu * 0.5 : mu // the bat is worn smooth
  }
  mass(b, rx, ry, rz, nx, ny, nz) {
    if (b.sleep) return 0
    const x = ry * nz - rz * ny,
      y = rz * nx - rx * nz,
      z = rx * ny - ry * nx,
      s = x * b.a[0] + y * b.a[1] + z * b.a[2]
    return b.im + b.ip * (x * x + y * y + z * z) + (b.ia - b.ip) * s * s
  }
  along({ a, b, ax, ay, az, bx, by, bz }, nx, ny, nz) {
    let x = a.vx + a.wy * az - a.wz * ay,
      y = a.vy + a.wz * ax - a.wx * az,
      z = a.vz + a.wx * ay - a.wy * ax
    if (b) {
      x -= b.vx + b.wy * bz - b.wz * by
      y -= b.vy + b.wz * bx - b.wx * bz
      z -= b.vz + b.wx * by - b.wy * bx
    }
    return x * nx + y * ny + z * nz
  }
  push(b, rx, ry, rz, jx, jy, jz) {
    if (b.sleep) return
    b.vx += jx * b.im
    b.vy += jy * b.im
    b.vz += jz * b.im
    const x = ry * jz - rz * jy,
      y = rz * jx - rx * jz,
      z = rx * jy - ry * jx,
      s = (x * b.a[0] + y * b.a[1] + z * b.a[2]) * (b.ia - b.ip)
    b.wx += x * b.ip + b.a[0] * s
    b.wy += y * b.ip + b.a[1] * s
    b.wz += z * b.ip + b.a[2] * s
  }
  give(c, nx, ny, nz, j) {
    this.push(c.a, c.ax, c.ay, c.az, nx * j, ny * j, nz * j)
    if (c.b) this.push(c.b, c.bx, c.by, c.bz, -nx * j, -ny * j, -nz * j)
  }
  solve(c) {
    let j = c.j
    c.j = Math.max(0, j + (c.want - this.along(c, c.nx, c.ny, c.nz)) * c.mn)
    if (c.j !== j) this.give(c, c.nx, c.ny, c.nz, c.j - j)
    const most = c.j * c.f
    j = c.ju
    c.ju = clamp(j - this.along(c, c.ux, c.uy, c.uz) * c.mu_, -most, most)
    if (c.ju !== j) this.give(c, c.ux, c.uy, c.uz, c.ju - j)
    j = c.jv
    c.jv = clamp(j - this.along(c, c.vx, c.vy, c.vz) * c.mv, -most, most)
    if (c.jv !== j) this.give(c, c.vx, c.vy, c.vz, c.jv - j)
  }
  // a knock is heard when two things meet that did not touch a moment ago
  listen() {
    for (let i = 0; i < this.n; i++) {
      const c = this.c[i]
      if (c.in < 0.3 || c.j < 0.008) continue
      const id = this.pins.indexOf(c.a) * 64 + (c.b ? this.pins.indexOf(c.b) + 1 : 63),
        last = this.seen.get(id)
      this.seen.set(id, this.t)
      if (last !== undefined && this.t - last < 0.05) continue
      const wood = !!c.b,
        hit = wood && c.a.kind === 'bat' ? c.b : wood && c.b.kind === 'bat' ? c.a : null
      // the round belly of the bat lifts what it meets: a real row flies up too, ours a little more
      if (hit && !hit.hot) {
        hit.hot = true
        const k = (hit.x * 37.7 + hit.y * 91.3) % 1
        hit.vy += Math.min(3.6, c.in * (0.13 + 0.1 * Math.abs(k)))
        hit.wx -= c.in * (0.9 + k)
        hit.wz += c.in * 1.1 * k
      }
      this.hits.push({
        wood,
        bat: c.a.kind === 'bat' || c.b?.kind === 'bat',
        v: c.in,
        x: c.a.x + c.ax,
        z: c.a.z + c.az
      })
    }
  }
  /** goes on by dt seconds at most; what is left of a step is kept. Gives the share of a step that is open, for drawing */
  run(dt, limit = 24) {
    this.rest_ = (this.rest_ || 0) + dt
    let k = 0
    while (this.rest_ >= STEP && k++ < limit) {
      this.rest_ -= STEP
      if (!this.still) this.step()
    }
    if (this.rest_ > STEP) this.rest_ = 0
  }
  /** to the end, or for so many seconds */
  finish(most = 7) {
    while (!this.still && this.t < most) this.step()
    this.halt()
    return this
  }
}
