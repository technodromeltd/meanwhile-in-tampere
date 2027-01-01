// Loose things and people in a moving bus. Everything is made of small balls: a thing is a few of them that keep their shape,
// a person is fifteen with bones between them, an egg is one. Positions are in the axes of the bus (metres, x to the right, y up,
// -z ahead), so the bus itself stands still here and its braking and its bends come in as a pull on everything that is not held.
// Small steps, each corrects places and reads the speed from them (position based dynamics): nothing can explode.
// No three.js and no browser here: tests/moment-bus-physics.test.js
const { sqrt, abs, min, max, floor, ceil, hypot, sin, cos } = Math
const CELL = 0.3,
  RATE = 200 // steps a second

/** One group of balls that keeps its shape. at: indices in the world, rest: their places around the middle */
function cluster(W, at, stiff) {
  const n = at.length,
    rest = new Float32Array(n * 3)
  let m = 0,
    x = 0,
    y = 0,
    z = 0
  for (const i of at) {
    const k = 1 / W.w[i]
    m += k
    x += W.x[i] * k
    y += W.y[i] * k
    z += W.z[i] * k
  }
  const c = [x / m, y / m, z / m]
  at.forEach((i, k) => {
    rest[k * 3] = W.x[i] - c[0]
    rest[k * 3 + 1] = W.y[i] - c[1]
    rest[k * 3 + 2] = W.z[i] - c[2]
  })
  return { at, rest, m, c, q: [0, 0, 0, 1], stiff }
}
const R = new Float64Array(9) // columns
function columns([x, y, z, w]) {
  R[0] = 1 - 2 * (y * y + z * z)
  R[1] = 2 * (x * y + z * w)
  R[2] = 2 * (x * z - y * w)
  R[3] = 2 * (x * y - z * w)
  R[4] = 1 - 2 * (x * x + z * z)
  R[5] = 2 * (y * z + x * w)
  R[6] = 2 * (x * z + y * w)
  R[7] = 2 * (y * z - x * w)
  R[8] = 1 - 2 * (x * x + y * y)
  return R
}
/** q turned by the small turn (x y z), whose length is the angle */
export function spin(q, x, y, z) {
  const a = hypot(x, y, z)
  if (a < 1e-9) return q
  const s = sin(a / 2) / a,
    w = cos(a / 2),
    [X, Y, Z, V] = q
  x *= s
  y *= s
  z *= s
  q[0] = w * X + x * V + y * Z - z * Y
  q[1] = w * Y + y * V + z * X - x * Z
  q[2] = w * Z + z * V + x * Y - y * X
  q[3] = w * V - x * X - y * Y - z * Z
  const l = 1 / hypot(q[0], q[1], q[2], q[3])
  for (let i = 0; i < 4; i++) q[i] *= l
  return q
}

// b = a · b
function times([x, y, z, w], b) {
  const [X, Y, Z, V] = b
  b[0] = w * X + x * V + y * Z - z * Y
  b[1] = w * Y + y * V + z * X - x * Z
  b[2] = w * Z + z * V + x * Y - y * X
  b[3] = w * V - x * X - y * Y - z * Z
}

export class World {
  /** env: what stands still around it, with hit(world, i): see saloon.js */
  constructor(env, cap = 1500) {
    this.env = env
    this.cap = cap
    for (const k of ['x', 'y', 'z', 'px', 'py', 'pz', 'vx', 'vy', 'vz', 'w', 'r', 'mu', 'e', 'lift', 'drag'])
      this[k] = new Float32Array(cap)
    this.b = Array(cap).fill(null)
    this.n = 0
    this.free = []
    this.bodies = []
    this.out = [] // what was hit in this picture: { b, i, v, nx, ny, nz, to, x, y, z }
    this.pairs = new Int32Array(24000)
    this.np = 0
    this.head = new Int32Array(0)
    this.next = new Int32Array(cap)
    this.cn = 0 // touches in this step
    this.ci = new Int32Array(4000)
    this.cd = new Float32Array(4000 * 4)
    this.was = [0, 0, 0]
    this.t = 0
  }
  clear() {
    for (const b of [...this.bodies]) this.remove(b)
    this.out.length = 0
  }
  ball(x, y, z, r, m, body) {
    const i = this.free.length ? this.free.pop() : this.n < this.cap ? this.n++ : -1
    if (i < 0) return -1
    this.x[i] = this.px[i] = x
    this.y[i] = this.py[i] = y
    this.z[i] = this.pz[i] = z
    this.vx[i] = this.vy[i] = this.vz[i] = 0
    this.r[i] = r
    this.w[i] = m > 0 ? 1 / m : 0
    this.mu[i] = body.mu
    this.e[i] = body.bounce
    this.lift[i] = body.lift
    this.drag[i] = body.drag
    this.b[i] = body
    return i
  }
  /** balls: [[x, y, z, radius, share of the weight], …] in the axes of the thing. o: { at: [x,y,z], q, v: [x,y,z], spin: [x,y,z],
   * m: kilograms, mu: friction, bounce, stiff, lift (a balloon: 1 and more), fixed (is moved by somebody else) }. null when there is no room */
  add(balls, o = {}) {
    const b = {
      m: o.m || 1,
      mu: o.mu ?? 0.45,
      bounce: o.bounce ?? 0.15,
      lift: o.lift || 0,
      drag: o.drag ?? 0.05,
      fixed: !!o.fixed,
      kind: o.kind || '',
      data: o.data || null,
      least: o.least ?? 0.9, // softer knocks are not told
      at: [],
      groups: [],
      links: [],
      q: [0, 0, 0, 1],
      c: [0, 0, 0],
      roll: balls.length === 1,
      sleep: false,
      still: 0,
      age: 0,
      told: 0
    }
    if (this.free.length + this.cap - this.n < balls.length) return null
    const sum = balls.reduce((s, p) => s + (p[4] ?? 1), 0)
    // the shape is learned as it was built, and then turned
    for (const p of balls) b.at.push(this.ball(p[0], p[1], p[2], p[3], b.fixed ? 0 : (b.m * (p[4] ?? 1)) / sum, b))
    if (!b.fixed && balls.length > 1 && o.stiff !== 0) b.groups.push(cluster(this, b.at, o.stiff ?? 1))
    const c = (b.mid = b.groups[0]?.c.slice() || [balls[0][0], balls[0][1], balls[0][2]])
    const q = o.q || [0, 0, 0, 1],
      at = o.at || [0, 0, 0],
      v = o.v || [0, 0, 0],
      s = o.spin || [0, 0, 0]
    columns(q)
    for (const i of b.at) {
      const x = this.x[i],
        y = this.y[i],
        z = this.z[i],
        X = R[0] * x + R[3] * y + R[6] * z,
        Y = R[1] * x + R[4] * y + R[7] * z,
        Z = R[2] * x + R[5] * y + R[8] * z
      this.x[i] = this.px[i] = X + at[0]
      this.y[i] = this.py[i] = Y + at[1]
      this.z[i] = this.pz[i] = Z + at[2]
      const mx = X - (R[0] * c[0] + R[3] * c[1] + R[6] * c[2]),
        my = Y - (R[1] * c[0] + R[4] * c[1] + R[7] * c[2]),
        mz = Z - (R[2] * c[0] + R[5] * c[1] + R[8] * c[2])
      this.vx[i] = v[0] + s[1] * mz - s[2] * my
      this.vy[i] = v[1] + s[2] * mx - s[0] * mz
      this.vz[i] = v[2] + s[0] * my - s[1] * mx
    }
    b.q = [...q]
    for (const g of b.groups) g.q = b.q
    this.middle(b)
    this.bodies.push(b)
    return b
  }
  /** some balls of b keep their shape together */
  group(b, list, stiff = 1) {
    const g = cluster(this, list, stiff)
    b.groups.push(g)
    return g
  }
  /** a bone or a string from ball i to ball j. way: 0 exactly this long, 1 at most, -1 at least */
  link(b, i, j, long, stiff = 1, way = 0) {
    b.links.push([i, j, long ?? hypot(this.x[i] - this.x[j], this.y[i] - this.y[j], this.z[i] - this.z[j]), stiff, way])
  }
  remove(b) {
    const k = this.bodies.indexOf(b)
    if (k < 0) return
    this.bodies.splice(k, 1)
    for (const i of b.at) {
      this.b[i] = null
      this.w[i] = 0
      this.free.push(i)
    }
    b.gone = true
  }
  /** b goes over to another world. place(v), speed(v, at): from these axes to those, in place; q: the turn between them */
  hand(b, to, place, speed, q) {
    if (to.free.length + to.cap - to.n < b.at.length) return false
    const new_ = new Map(),
      p = [0, 0, 0],
      v = [0, 0, 0]
    for (const i of b.at) {
      p[0] = this.x[i]
      p[1] = this.y[i]
      p[2] = this.z[i]
      v[0] = this.vx[i]
      v[1] = this.vy[i]
      v[2] = this.vz[i]
      speed(v, p)
      place(p)
      const j = to.ball(p[0], p[1], p[2], this.r[i], this.w[i] ? 1 / this.w[i] : 0, b)
      to.vx[j] = v[0]
      to.vy[j] = v[1]
      to.vz[j] = v[2]
      new_.set(i, j)
    }
    const at = b.at.map((i) => new_.get(i))
    this.remove(b)
    b.gone = false
    b.at = at
    // a string that somebody else held is cut
    b.links = b.links.filter((l) => new_.has(l[0]) && new_.has(l[1]))
    for (const l of b.links) {
      l[0] = new_.get(l[0])
      l[1] = new_.get(l[1])
    }
    const turned = new Set()
    for (const g of [...b.groups, b]) {
      if (g !== b) g.at = g.at.map((i) => new_.get(i))
      if (!turned.has(g.q)) times(q, g.q)
      turned.add(g.q)
    }
    to.bodies.push(b)
    to.middle(b)
    to.wake(b)
    return true
  }
  middle(b) {
    let x = 0,
      y = 0,
      z = 0,
      m = 0
    for (const i of b.at) {
      const k = this.w[i] ? 1 / this.w[i] : 1
      x += this.x[i] * k
      y += this.y[i] * k
      z += this.z[i] * k
      m += k
    }
    b.c[0] = x / m
    b.c[1] = y / m
    b.c[2] = z / m
  }
  /** the place of the thing's own zero point: what a picture of it needs beside b.q */
  origin(b, out) {
    columns(b.q)
    const [x, y, z] = b.mid
    out[0] = b.c[0] - (R[0] * x + R[3] * y + R[6] * z)
    out[1] = b.c[1] - (R[1] * x + R[4] * y + R[7] * z)
    out[2] = b.c[2] - (R[2] * x + R[5] * y + R[8] * z)
    return out
  }
  speed(b, out = [0, 0, 0]) {
    out[0] = out[1] = out[2] = 0
    for (const i of b.at) {
      out[0] += this.vx[i] / b.at.length
      out[1] += this.vy[i] / b.at.length
      out[2] += this.vz[i] / b.at.length
    }
    return out
  }
  push(b, x, y, z) {
    for (const i of b.at) {
      this.vx[i] += x
      this.vy[i] += y
      this.vz[i] += z
    }
    this.wake(b)
  }
  wake(b) {
    b.sleep = false
    b.still = 0
  }

  /** pull: { ax, ay, az: what everything feels (m/s², gravity included), w: turn of the bus (rad/s), dw: its change } */
  step(dt, pull) {
    if (!(dt > 0)) return
    this.out.length = 0
    this.t += dt
    const n = min(12, ceil(dt * RATE)),
      h = dt / n,
      { ax, ay, az, w = 0, dw = 0 } = pull
    // what lies still is not reckoned until the pull changes or something touches it
    const other = hypot(ax - this.was[0], ay - this.was[1], az - this.was[2]) > 0.5
    if (other) this.was = [ax, ay, az]
    for (const b of this.bodies) {
      b.age += dt
      b.told -= dt
      if (other && b.sleep) this.wake(b)
    }
    this.near(h * n)
    for (let k = 0; k < n; k++) this.tick(h, ax, ay, az, w, dw)
    for (const b of [...this.bodies]) {
      if (b.fixed || b.sleep) continue
      let v = 0
      for (const i of b.at) v = max(v, abs(this.vx[i]) + abs(this.vy[i]) + abs(this.vz[i]))
      if (!(v < 1e4)) {
        // one wrong number would spread to all it touches
        this.remove(b)
        continue
      }
      b.still = v < 0.07 ? b.still + dt : 0
      if (b.still > 0.6 && !b.lift && !b.awake) b.sleep = true
      this.middle(b)
    }
  }
  tick(h, ax, ay, az, w, dw) {
    const { x, y, z, px, py, pz, vx, vy, vz, r, lift, drag } = this
    for (const b of this.bodies) {
      if (b.fixed || b.sleep) continue
      for (const i of b.at) {
        const k = 1 - drag[i] * h,
          up = 1 - lift[i], // a balloon goes the other way than all the rest
          X = x[i],
          Z = z[i]
        vx[i] = (vx[i] + ((ax - dw * Z + w * w * X) * up - 2 * w * vz[i]) * h) * k
        vz[i] = (vz[i] + ((az + dw * X + w * w * Z) * up + 2 * w * vx[i]) * h) * k
        vy[i] = (vy[i] + ay * up * h) * k
        // nothing moves further in a step than it is thick, or it would be through the wall
        const s = hypot(vx[i], vy[i], vz[i]),
          top = (0.02 + r[i]) / h
        if (s > top) {
          vx[i] *= top / s
          vy[i] *= top / s
          vz[i] *= top / s
        }
        px[i] = X
        py[i] = y[i]
        pz[i] = Z
        x[i] += vx[i] * h
        y[i] += vy[i] * h
        z[i] += vz[i] * h
      }
      for (const [i, j, long, stiff, way] of b.links) this.tie(i, j, long, stiff, way)
      for (const g of b.groups) this.shape(g)
      b.tone?.(h)
    }
    this.cn = 0
    for (let k = 0; k < this.np; k += 2) this.meet(this.pairs[k], this.pairs[k + 1], h)
    for (const b of this.bodies) {
      if (b.fixed || b.sleep) continue
      for (const i of b.at) this.env.hit(this, i, h)
    }
    for (const b of this.bodies) {
      if (b.fixed || b.sleep) continue
      const first = b.at[0]
      for (const i of b.at) {
        vx[i] = (x[i] - px[i]) / h
        vy[i] = (y[i] - py[i]) / h
        vz[i] = (z[i] - pz[i]) / h
      }
      // an egg, an orange: it rolls as far as it goes
      if (b.roll) {
        const k = h / r[first]
        spin(b.q, vz[first] * k, 0, -vx[first] * k)
      }
    }
    // what bounces, bounces now
    for (let k = 0; k < this.cn; k++) {
      const i = this.ci[k],
        o = k * 4,
        nx = this.cd[o],
        ny = this.cd[o + 1],
        nz = this.cd[o + 2],
        back = this.cd[o + 3],
        now = vx[i] * nx + vy[i] * ny + vz[i] * nz,
        add = back - now
      if (add > 0) {
        vx[i] += nx * add
        vy[i] += ny * add
        vz[i] += nz * add
      }
    }
  }
  tie(i, j, long, stiff, way) {
    const { x, y, z, w } = this,
      dx = x[j] - x[i],
      dy = y[j] - y[i],
      dz = z[j] - z[i],
      d = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6,
      s = w[i] + w[j]
    if (!s || (way > 0 && d < long) || (way < 0 && d > long)) return
    const k = (((d - long) / d) * stiff) / s
    x[i] += dx * k * w[i]
    y[i] += dy * k * w[i]
    z[i] += dz * k * w[i]
    x[j] -= dx * k * w[j]
    y[j] -= dy * k * w[j]
    z[j] -= dz * k * w[j]
  }
  /** the turn that fits best to where the balls are now (Müller 2016), and every ball back to its place in it */
  shape(g) {
    const { x, y, z, w } = this,
      { at, rest, m, c, q } = g
    let cx = 0,
      cy = 0,
      cz = 0
    for (const i of at) {
      const k = 1 / w[i]
      cx += x[i] * k
      cy += y[i] * k
      cz += z[i] * k
    }
    cx /= m
    cy /= m
    cz /= m
    let a0 = 0,
      a1 = 0,
      a2 = 0,
      b0 = 0,
      b1 = 0,
      b2 = 0,
      c0 = 0,
      c1 = 0,
      c2 = 0
    for (let k = 0; k < at.length; k++) {
      const i = at[k],
        e = 1 / w[i],
        X = (x[i] - cx) * e,
        Y = (y[i] - cy) * e,
        Z = (z[i] - cz) * e,
        u = rest[k * 3],
        v = rest[k * 3 + 1],
        t = rest[k * 3 + 2]
      a0 += X * u
      a1 += Y * u
      a2 += Z * u
      b0 += X * v
      b1 += Y * v
      b2 += Z * v
      c0 += X * t
      c1 += Y * t
      c2 += Z * t
    }
    for (let k = 0; k < 2; k++) {
      columns(q)
      const d =
        1 /
        (abs(
          R[0] * a0 + R[1] * a1 + R[2] * a2 + R[3] * b0 + R[4] * b1 + R[5] * b2 + R[6] * c0 + R[7] * c1 + R[8] * c2
        ) +
          1e-9)
      const ox = (R[1] * a2 - R[2] * a1 + R[4] * b2 - R[5] * b1 + R[7] * c2 - R[8] * c1) * d,
        oy = (R[2] * a0 - R[0] * a2 + R[5] * b0 - R[3] * b2 + R[8] * c0 - R[6] * c2) * d,
        oz = (R[0] * a1 - R[1] * a0 + R[3] * b1 - R[4] * b0 + R[6] * c1 - R[7] * c0) * d
      if (abs(ox) + abs(oy) + abs(oz) < 1e-6) break
      spin(q, ox, oy, oz)
    }
    columns(q)
    const s = g.stiff
    for (let k = 0; k < at.length; k++) {
      const i = at[k],
        u = rest[k * 3],
        v = rest[k * 3 + 1],
        t = rest[k * 3 + 2]
      x[i] += (cx + R[0] * u + R[3] * v + R[6] * t - x[i]) * s
      y[i] += (cy + R[1] * u + R[4] * v + R[7] * t - y[i]) * s
      z[i] += (cz + R[2] * u + R[5] * v + R[8] * t - z[i]) * s
    }
    c[0] = cx
    c[1] = cy
    c[2] = cz
  }
  /** pairs of balls that may meet in this picture */
  near(dt) {
    const { x, y, z, vx, vy, vz, r, b } = this
    this.np = 0
    const live = []
    let x0 = Infinity,
      y0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity,
      z1 = -Infinity
    for (const o of this.bodies)
      for (const i of o.at) {
        if (!(abs(x[i]) < 1e5 && abs(z[i]) < 1e5)) continue
        live.push(i)
        x0 = min(x0, x[i])
        y0 = min(y0, y[i])
        z0 = min(z0, z[i])
        x1 = max(x1, x[i])
        y1 = max(y1, y[i])
        z1 = max(z1, z[i])
      }
    if (live.length < 2) return
    const nx = min(64, floor((x1 - x0) / CELL) + 1),
      ny = min(16, floor((y1 - y0) / CELL) + 1),
      nz = min(128, floor((z1 - z0) / CELL) + 1),
      size = nx * ny * nz
    if (this.head.length < size) this.head = new Int32Array(size)
    const head = this.head,
      next = this.next,
      P = this.pairs
    head.fill(-1, 0, size)
    const cell = (i) => [
      min(nx - 1, floor((x[i] - x0) / CELL)),
      min(ny - 1, floor((y[i] - y0) / CELL)),
      min(nz - 1, floor((z[i] - z0) / CELL))
    ]
    for (const i of live) {
      const [a, c, d] = cell(i),
        A = b[i]
      for (let u = max(0, a - 1); u <= min(nx - 1, a + 1); u++)
        for (let v = max(0, c - 1); v <= min(ny - 1, c + 1); v++)
          for (let t = max(0, d - 1); t <= min(nz - 1, d + 1); t++)
            for (let j = head[u + nx * (v + ny * t)]; j >= 0; j = next[j]) {
              const B = b[j]
              if (A === B || (A.fixed && B.fixed) || (A.sleep && B.sleep) || (A.no && A.no === B.no)) continue
              const dx = x[i] - x[j],
                dy = y[i] - y[j],
                dz = z[i] - z[j],
                far = r[i] + r[j] + 0.02 + (abs(vx[i] - vx[j]) + abs(vy[i] - vy[j]) + abs(vz[i] - vz[j])) * dt
              if (dx * dx + dy * dy + dz * dz < far * far && this.np < P.length - 2) {
                P[this.np++] = i
                P[this.np++] = j
              }
            }
      const k = a + nx * (c + ny * d)
      next[i] = head[k]
      head[k] = i
    }
  }
  meet(i, j, h) {
    const { x, y, z, px, py, pz, vx, vy, vz, w, r } = this
    const dx = x[i] - x[j],
      dy = y[i] - y[j],
      dz = z[i] - z[j],
      far = r[i] + r[j],
      q = dx * dx + dy * dy + dz * dz
    if (q >= far * far) return
    const A = this.b[i],
      B = this.b[j]
    if (!A || !B) return
    const d = sqrt(q) || 1e-5,
      nx = dx / d,
      ny = dy / d,
      nz = dz / d
    const wi = A.sleep ? 0 : w[i],
      wj = B.sleep ? 0 : w[j]
    const v = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny + (vz[i] - vz[j]) * nz
    if (v < -0.25) {
      if (A.sleep) this.wake(A)
      if (B.sleep) this.wake(B)
    }
    const s = wi + wj
    if (!s) return
    const p = far - d
    x[i] += (nx * p * wi) / s
    y[i] += (ny * p * wi) / s
    z[i] += (nz * p * wi) / s
    x[j] -= (nx * p * wj) / s
    y[j] -= (ny * p * wj) / s
    z[j] -= (nz * p * wj) / s
    // friction between the two
    let tx = x[i] - px[i] - x[j] + px[j],
      ty = y[i] - py[i] - y[j] + py[j],
      tz = z[i] - pz[i] - z[j] + pz[j]
    const tn = tx * nx + ty * ny + tz * nz
    tx -= tn * nx
    ty -= tn * ny
    tz -= tn * nz
    const t = sqrt(tx * tx + ty * ty + tz * tz),
      mu = sqrt(this.mu[i] * this.mu[j])
    if (t > 1e-7) {
      const k = min(1, (mu * p) / t) / s
      x[i] -= tx * k * wi
      y[i] -= ty * k * wi
      z[i] -= tz * k * wi
      x[j] += tx * k * wj
      y[j] += ty * k * wj
      z[j] += tz * k * wj
    }
    if (v > -0.4) return
    const e = max(this.e[i], this.e[j])
    if (e > 0.05) {
      if (wi) this.back(i, nx, ny, nz, vx[i] * nx + vy[i] * ny + vz[i] * nz - ((1 + e) * v * wi) / s)
      if (wj) this.back(j, -nx, -ny, -nz, -(vx[j] * nx + vy[j] * ny + vz[j] * nz) - ((1 + e) * v * wj) / s)
    }
    const m = min(wi ? 1 / wi : 1e3, wj ? 1 / wj : 1e3)
    this.tell(A, i, -v, nx, ny, nz, B, m)
    this.tell(B, j, -v, -nx, -ny, -nz, A, m)
  }
  back(i, nx, ny, nz, v) {
    if (this.cn >= this.ci.length) return
    const o = this.cn * 4
    this.ci[this.cn++] = i
    this.cd[o] = nx
    this.cd[o + 1] = ny
    this.cd[o + 2] = nz
    this.cd[o + 3] = v
  }
  /** ball i is p deep in something that stands still, whose outside is n. mu: how rough it is. to: what it is */
  rest(i, nx, ny, nz, p, mu, to) {
    const { x, y, z, px, py, pz, vx, vy, vz } = this,
      v = vx[i] * nx + vy[i] * ny + vz[i] * nz
    x[i] += nx * p
    y[i] += ny * p
    z[i] += nz * p
    let tx = x[i] - px[i],
      ty = y[i] - py[i],
      tz = z[i] - pz[i]
    const tn = tx * nx + ty * ny + tz * nz
    tx -= tn * nx
    ty -= tn * ny
    tz -= tn * nz
    const t = sqrt(tx * tx + ty * ty + tz * tz)
    if (t > 1e-7) {
      const k = min(1, (mu * this.mu[i] * p) / t)
      x[i] -= tx * k
      y[i] -= ty * k
      z[i] -= tz * k
    }
    if (v > -0.4) return
    const e = this.e[i]
    if (e > 0.05) this.back(i, nx, ny, nz, -v * e)
    this.tell(this.b[i], i, -v, nx, ny, nz, to, 0)
  }
  tell(b, i, v, nx, ny, nz, to, m) {
    if (v < b.least || b.fixed || this.out.length > 300) return
    // the hardest knock of a thing in a short while is the one that counts
    if (b.told > 0 && v < b.last * 1.3) return
    b.told = 0.07
    b.last = v
    this.out.push({ b, i, v, nx, ny, nz, to, m, x: this.x[i], y: this.y[i], z: this.z[i] })
  }
}
