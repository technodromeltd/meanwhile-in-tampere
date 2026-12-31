import { LIGHT } from './solids.js'
import { QUAL } from './quality.js'
// Bins, signs, bicycles, parasols and café tables that were hit: rigid bodies with a few corner points each. While one is
// awake its picture is written behind the last instance of its pool; at rest it goes back into the pool as it lies.
const MAX = QUAL.low ? 12 : 24,
  G = 9.81,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  R = Math.random
const ring = (r, y, n = 8) =>
    Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 6.283) * r, y, Math.sin((i / n) * 6.283) * r]),
  box = (x, y0, y1, z) =>
    [y0, y1].flatMap((y) => [
      [-x, y, -z],
      [x, y, -z],
      [x, y, z],
      [-x, y, z]
    ])
const bike = (h, w) => [
  [0.02, 0, -0.55],
  [0.02, 0, 0.55],
  [0, 0.33, -0.88],
  [0, 0.33, 0.88],
  [0, 0.66, -0.55],
  [0, 0.66, 0.55],
  [w, h, -0.42],
  [-w, h, -0.42],
  [w, h, 0.42],
  [-w, h, 0.42],
  [0.17, 0.28, 0.05],
  [-0.17, 0.28, 0.05]
] // the handlebar may be at either end
// mass, height of the centre, radii of gyration (across, up, along), corner points, sound, friction, bounce
const K = {
  bin0: [16, 0.45, [0.34, 0.24, 0.34], [...ring(0.3, 0.02), ...ring(0.32, 0.98)], 'bin', 0.5, 0.32],
  bin1: [34, 0.42, [0.3, 0.2, 0.3], box(0.21, 0, 0.9, 0.23), 'bin', 0.6, 0.18],
  bike0: [15, 0.52, [0.5, 0.52, 0.3], bike(1, 0.27), 'bike', 0.55, 0.22],
  bike1: [16, 0.55, [0.5, 0.52, 0.3], bike(1.02, 0.29), 'bike', 0.55, 0.22],
  bike2: [15, 0.5, [0.5, 0.52, 0.3], bike(0.96, 0.2), 'bike', 0.55, 0.22],
  motorcycle: [
    176,
    0.54,
    [0.58, 0.61, 0.34],
    bike(1.055, 0.375).map(([x, y, z]) => [x, y, z * 1.17]),
    'bike',
    0.66,
    0.12
  ],
  scooter: [
    14,
    0.35,
    [0.42, 0.4, 0.3],
    [
      [0.05, 0, -0.45],
      [0.05, 0, 0.45],
      [-0.05, 0, -0.45],
      [-0.05, 0, 0.45],
      [0.22, 1.1, -0.4],
      [-0.22, 1.1, -0.4],
      [0.22, 1.1, 0.4],
      [-0.22, 1.1, 0.4]
    ],
    'bike',
    0.55,
    0.2
  ],
  parasol_b: [
    24,
    0.75,
    [0.95, 0.5, 0.95],
    [...ring(0.27, 0, 6), ...ring(1.38, 2.12), [0, 2.75, 0]],
    'chair',
    0.6,
    0.12
  ],
  terrace: [22, 0.45, [0.42, 0.52, 0.3], [...box(0.33, 0, 0.8, 0.8), [0, 0.86, 0]], 'chair', 0.85, 0.25],
  pole_s: [13, 1.75, [0.95, 0.12, 0.95], [...box(0.05, 0, 3, 0.05), ...box(0.3, 2.2, 2.7, 0.05)], 'sign', 0.5, 0.28]
}
K.parasol_c = K.parasol_b
const q3 = new Float64Array(9),
  A = new Float64Array(3)
const rot = (q, r) => {
  const [x, y, z, w] = q,
    m = r
  m[0] = 1 - 2 * (y * y + z * z)
  m[1] = 2 * (x * y + z * w)
  m[2] = 2 * (x * z - y * w)
  m[3] = 2 * (x * y - z * w)
  m[4] = 1 - 2 * (x * x + z * z)
  m[5] = 2 * (y * z + x * w)
  m[6] = 2 * (x * z + y * w)
  m[7] = 2 * (y * z - x * w)
  m[8] = 1 - 2 * (x * x + y * y)
} // columns
const quat = (m, q) => {
  const t = m[0] + m[4] + m[8]
  if (t > 0) {
    const s = 0.5 / Math.sqrt(t + 1)
    q[3] = 0.25 / s
    q[0] = (m[5] - m[7]) * s
    q[1] = (m[6] - m[2]) * s
    q[2] = (m[1] - m[3]) * s
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8])
    q[3] = (m[5] - m[7]) / s
    q[0] = s / 4
    q[1] = (m[3] + m[1]) / s
    q[2] = (m[6] + m[2]) / s
  } else if (m[4] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8])
    q[3] = (m[6] - m[2]) / s
    q[0] = (m[3] + m[1]) / s
    q[1] = s / 4
    q[2] = (m[7] + m[5]) / s
  } else {
    const s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4])
    q[3] = (m[1] - m[3]) / s
    q[0] = (m[6] + m[2]) / s
    q[1] = (m[7] + m[5]) / s
    q[2] = s / 4
  }
}
const xyz = { x: 0, z: 0 }
export class Loose {
  constructor(wk) {
    this.wk = wk
    this.live = []
    this.laid = []
    this.lv = []
    this.ms = 0
  }
  // Piece i of the solids flies off with this speed; wy = spin about the upright axis. False when it cannot.
  add(i, vx, vy, vz, wy = 0) {
    const S = this.wk.solids,
      r = S.ref[i]
    if (!r?.P || S.K[i] !== LIGHT || !K[r.k] || !r.P.pools[r.k]) {
      if (r?.P && S.D[i * 11 + 7] > -9e3) S.lay(i, vx || 1e-3, vz)
      return false
    }
    if (S.D[i * 11 + 7] < -9e3) return false
    S.D[i * 11 + 7] = S.D[i * 11 + 8] = -1e4
    const e = r.P.items[r.k][r.i],
      parts = [r]
    if (r.k === 'pole_s')
      for (const k in r.P.items)
        if (k.startsWith('sign_') && r.P.pools[k]) {
          const l = r.P.items[k]
          for (let n = 0; n < l.length; n++)
            if (Math.abs(l[n][9] - e[9]) < 0.12 && Math.abs(l[n][11] - e[11]) < 0.12 && l[n][10] > e[10])
              parts.push({ P: r.P, k, i: n })
        }
    return this.wake(r.k, parts, vx, vy, vz, wy)
  }
  wake(k, parts, vx, vy, vz, wy) {
    if (this.live.length >= MAX) {
      let o = null,
        m = 1e9
      for (const q of this.live) {
        const e = q.end ? 1e9 : Math.abs(q.v[1]) * 3 + Math.hypot(q.v[0], q.v[2]) + (q.t < 1 ? 9 : 0)
        if (e < m) {
          m = e
          o = q
        }
      }
      if (o) this.settle(o)
    }
    const [m, cy, I, pts, snd, mu, bo] = K[k],
      e = parts[0].P.items[k][parts[0].i],
      s = Math.hypot(e[0], e[1], e[2]),
      sy = Math.hypot(e[3], e[4], e[5]),
      c = cy * sy,
      b = {
        k,
        m,
        mu,
        bo,
        snd,
        parts,
        s,
        sy,
        q: [0, 0, 0, 1],
        r: new Float64Array(9),
        p: [e[9] + (e[3] / sy) * c, e[10] + (e[4] / sy) * c, e[11] + (e[5] / sy) * c],
        v: [vx, vy, vz],
        w: [0, wy, 0],
        I: I.map((g) => 1 / (m * g * g)),
        pts: pts.map((o) => [o[0] * s, (o[1] - cy) * sy, o[2] * s]),
        cy: c,
        t: 0,
        still: 0,
        end: false,
        snap: -1,
        long: cy > 0.7 ? 1.2 : 0.4,
        up0: e[4] / sy,
        spill: snd === 'bin' ? 10 : 0
      }
    for (let n = 0; n < 9; n++)
      b.r[n] = e[n] / (n > 2 && n < 6 ? sy : Math.hypot(e[n - (n % 3)], e[n - (n % 3) + 1], e[n - (n % 3) + 2]))
    quat(b.r, b.q)
    const l = Math.hypot(...b.q)
    b.q = b.q.map((v) => v / l)
    rot(b.q, b.r)
    // it was hit at the height of a bumper: whatever has its weight higher up tips back over it, the rest forwards
    const h = (snd === 'chair' && cy < 0.6 ? 0.78 : 0.48) - (b.p[1] - this.wk.W.ground(b.p[0], b.p[2], b.p[1]))
    b.w[0] += clamp(((h * vz) / (I[0] * I[0] + 0.12)) * 0.5, -9, 9) + (R() - 0.5) * 1.5
    b.w[2] += clamp(((-h * vx) / (I[0] * I[0] + 0.12)) * 0.5, -9, 9) + (R() - 0.5) * 1.5
    b.w[1] += (R() - 0.5) * 2
    b.rel = parts.map((q) => {
      const f = q.P.items[q.k][q.i],
        o = []
      for (let c = 0; c < 4; c++) {
        const x = f[c * 3] - (c === 3 ? b.p[0] : 0),
          y = f[c * 3 + 1] - (c === 3 ? b.p[1] : 0),
          z = f[c * 3 + 2] - (c === 3 ? b.p[2] : 0),
          r = b.r
        o.push(r[0] * x + r[1] * y + r[2] * z, r[3] * x + r[4] * y + r[5] * z, r[6] * x + r[7] * y + r[8] * z)
      }
      return o
    })
    b.now = parts.map(() => new Float32Array(12))
    this.place(b)
    for (const q of parts) {
      const M = q.P.pools[q.k].M
      M[q.i * 12 + 10] = -500
      q.P.force = true
    }
    this.live.push(b)
    this.wk.noise.clatter(b.snd, Math.hypot(vx, vz), b.p[0], b.p[1], b.p[2])
    return true
  }
  place(b) {
    for (let n = 0; n < b.rel.length; n++) {
      const f = b.rel[n],
        o = b.now[n],
        r = b.r
      for (let c = 0; c < 4; c++) {
        const x = f[c * 3],
          y = f[c * 3 + 1],
          z = f[c * 3 + 2],
          t = c === 3
        o[c * 3] = r[0] * x + r[3] * y + r[6] * z + (t ? b.p[0] : 0)
        o[c * 3 + 1] = r[1] * x + r[4] * y + r[7] * z + (t ? b.p[1] : 0)
        o[c * 3 + 2] = r[2] * x + r[5] * y + r[8] * z + (t ? b.p[2] : 0)
      }
    }
  }
  // back into the pool, lying as it lies
  settle(b) {
    if (b.end) return
    b.end = true
    for (let n = 0; n < b.parts.length; n++) {
      const q = b.parts[n],
        e = q.P.items[q.k][q.i],
        M = q.P.pools[q.k].M
      for (let c = 0; c < 12; c++) M[q.i * 12 + c] = e[c] = b.now[n][c]
      q.P.force = true
    }
    if (b.p[1] > -400) {
      this.laid.push({ k: b.k, parts: b.parts, x: b.p[0], y: b.p[1], z: b.p[2] })
      if (this.laid.length > 60) this.laid.shift()
    }
  }
  // impulse (x, y, z) at r from the centre
  kick(b, rx, ry, rz, x, y, z) {
    const v = b.v,
      w = b.w,
      r = b.r,
      I = b.I,
      n = 1 / b.m
    v[0] += x * n
    v[1] += y * n
    v[2] += z * n
    const tx = ry * z - rz * y,
      ty = rz * x - rx * z,
      tz = rx * y - ry * x,
      a = (r[0] * tx + r[1] * ty + r[2] * tz) * I[0],
      c = (r[3] * tx + r[4] * ty + r[5] * tz) * I[1],
      d = (r[6] * tx + r[7] * ty + r[8] * tz) * I[2]
    w[0] += r[0] * a + r[3] * c + r[6] * d
    w[1] += r[1] * a + r[4] * c + r[7] * d
    w[2] += r[2] * a + r[5] * c + r[8] * d
  }
  // how easily the point r gives way in direction (x, y, z)
  give(b, rx, ry, rz, x, y, z) {
    const r = b.r,
      I = b.I,
      tx = ry * z - rz * y,
      ty = rz * x - rx * z,
      tz = rx * y - ry * x,
      a = (r[0] * tx + r[1] * ty + r[2] * tz) * I[0],
      c = (r[3] * tx + r[4] * ty + r[5] * tz) * I[1],
      d = (r[6] * tx + r[7] * ty + r[8] * tz) * I[2],
      X = r[0] * a + r[3] * c + r[6] * d,
      Y = r[1] * a + r[4] * c + r[7] * d,
      Z = r[2] * a + r[5] * c + r[8] * d
    return 1 / b.m + (Y * rz - Z * ry) * x + (Z * rx - X * rz) * y + (X * ry - Y * rx) * z
  }
  body(b, dt) {
    const W = this.wk.W,
      p = b.p,
      v = b.v,
      w = b.w,
      q = b.q,
      r = b.r
    b.t += dt
    const g0 = W.ground(p[0], p[2], p[1] + 0.3),
      d = b.long
    let sx = (W.ground(p[0] + d, p[2], g0 + 0.3) - g0) / d,
      sz = (W.ground(p[0], p[2] + d, g0 + 0.3) - g0) / d
    if (d > 0.5) {
      sx = (sx + (g0 - W.ground(p[0] - d, p[2], g0 + 0.3)) / d) / 2
      sz = (sz + (g0 - W.ground(p[0], p[2] - d, g0 + 0.3)) / d) / 2
    }
    if (Math.abs(sx) > 0.8) sx = 0
    if (Math.abs(sz) > 0.8) sz = 0
    const nl = 1 / Math.sqrt(1 + sx * sx + sz * sz),
      nx = -sx * nl,
      nz = -sz * nl,
      px = p[0],
      pz = p[2],
      n = Math.min(5, Math.ceil(dt * 110)),
      h = dt / n
    let bang = 0,
      low = 9
    for (let it = 0; it < n; it++) {
      v[1] -= G * h
      let deep = 0
      for (let k = 0; k < b.pts.length; k++) {
        const o = b.pts[k],
          rx = r[0] * o[0] + r[3] * o[1] + r[6] * o[2],
          ry = r[1] * o[0] + r[4] * o[1] + r[7] * o[2],
          rz = r[2] * o[0] + r[5] * o[1] + r[8] * o[2],
          gap = p[1] + ry - (g0 + sx * (p[0] + rx - px) + sz * (p[2] + rz - pz))
        if (gap < low) low = gap
        if (gap > 0.004) continue
        if (-gap > deep) deep = -gap
        const ux = v[0] + w[1] * rz - w[2] * ry,
          uy = v[1] + w[2] * rx - w[0] * rz,
          uz = v[2] + w[0] * ry - w[1] * rx,
          vn = ux * nx + uy * nl + uz * nz
        if (vn >= 0) continue
        const j = (-(vn < -0.7 ? 1 + b.bo : 1) * vn) / this.give(b, rx, ry, rz, nx, nl, nz)
        this.kick(b, rx, ry, rz, j * nx, j * nl, j * nz)
        if (-vn > bang) bang = -vn
        let tx = v[0] + w[1] * rz - w[2] * ry,
          ty = v[1] + w[2] * rx - w[0] * rz,
          tz = v[2] + w[0] * ry - w[1] * rx
        const c = tx * nx + ty * nl + tz * nz
        tx -= c * nx
        ty -= c * nl
        tz -= c * nz
        const l = Math.sqrt(tx * tx + ty * ty + tz * tz)
        if (l < 1e-4) continue
        tx /= l
        ty /= l
        tz /= l
        const f = Math.min(b.mu * j, l / this.give(b, rx, ry, rz, tx, ty, tz))
        this.kick(b, rx, ry, rz, -f * tx, -f * ty, -f * tz)
      }
      if (deep > 0.004) p[1] += (deep - 0.004) * 0.35
      const wl = Math.hypot(w[0], w[1], w[2])
      if (wl > 16) {
        w[0] *= 16 / wl
        w[1] *= 16 / wl
        w[2] *= 16 / wl
      }
      const da = 1 - h * (low < 0.01 ? 1.6 + Math.max(0, b.t - 3) * 1.8 : 0.12)
      if (b.t > 3 && low < 0.01) {
        v[0] *= 1 - h * (b.t - 3)
        v[2] *= 1 - h * (b.t - 3)
      }
      w[0] *= da
      w[1] *= da
      w[2] *= da
      p[0] += v[0] * h
      p[1] += v[1] * h
      p[2] += v[2] * h
      const a = w[0] * h * 0.5,
        c = w[1] * h * 0.5,
        e = w[2] * h * 0.5,
        q0 = q[0],
        q1 = q[1],
        q2 = q[2],
        qw = q[3]
      q[0] += a * qw + c * q2 - e * q1
      q[1] += c * qw + e * q0 - a * q2
      q[2] += e * qw + a * q1 - c * q0
      q[3] -= a * q0 + c * q1 + e * q2
      const l = 1 / Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3])
      q[0] *= l
      q[1] *= l
      q[2] *= l
      q[3] *= l
      rot(q, r)
    }
    const sp = Math.hypot(v[0], v[1], v[2]),
      wl = Math.hypot(w[0], w[1], w[2])
    if (sp > 0.6) this.walls(b, p, v, sp, W)
    if (b.long > 1 && b.t < 9) this.ends(b, W)
    if (bang > 1.1 && b.t - b.snap > 0.13) {
      b.snap = b.t
      this.wk.noise.clatter(b.snd, bang, p[0], p[1], p[2])
    }
    if (b.spill && b.r[4] < 0.55) {
      b.spill--
      if (b.spill % 2 === 0) this.rubbish(b, 2)
    }
    const wa = W.water(p[0], p[2])
    if (wa > g0 + 0.4 && p[1] < wa && !this.wk.S.snow) {
      this.wk.splash({ x: p[0], y: wa, z: p[2] }, 0.5)
      p[1] = -500
      this.place(b)
      this.settle(b)
      return
    }
    b.still = sp < 0.14 && wl < 0.35 && low < 0.02 ? b.still + dt : 0
    this.place(b)
    if (b.still > 0.35 || b.t > 14 || (b.t > 9 && sp < 0.6)) this.settle(b)
  }
  // the ends of a long piece: a parasol does not stick in a house
  ends(b, W) {
    const q = xyz,
      w = this.wk,
      p = b.p,
      r = b.r,
      par = b.cy < 1
    for (let k = 0; k < 2; k++) {
      const o = (k ? (par ? 2.2 : 2.9) - b.cy / b.sy : 0.1 - b.cy / b.sy) * b.sy,
        rx = r[3] * o,
        ry = r[4] * o,
        rz = r[5] * o,
        y = Math.max(p[1] + ry - 0.2, W.ground(p[0], p[2], p[1] + 0.3) + 0.1),
        rad = k && par ? 0.95 : 0.12,
        x = p[0] + rx,
        z = p[2] + rz
      q.x = x
      q.z = z
      W.collide(q, rad, y)
      if (W.inside(q.x, q.z, y)) {
        q.x += (p[0] - q.x) * 0.3
        q.z += (p[2] - q.z) * 0.3
      }
      let dx = q.x - x,
        dz = q.z - z
      const l = Math.hypot(dx, dz)
      if (l < 0.002) continue
      dx /= l
      dz /= l
      const f = Math.min(l, 0.12)
      p[0] += dx * f
      p[2] += dz * f
      const vn = (b.v[0] + b.w[1] * rz - b.w[2] * ry) * dx + (b.v[2] + b.w[0] * ry - b.w[1] * rx) * dz
      if (vn < 0) {
        const j = (-1.25 * vn) / this.give(b, rx, ry, rz, dx, 0, dz)
        this.kick(b, rx, ry, rz, j * dx, 0, j * dz)
      }
      b.still = 0
    }
  }
  walls(b, p, v, sp, W) {
    // the middle of the body against houses, railings, posts and the player's car
    const q = xyz,
      w = this.wk,
      c = w.S.car,
      y = p[1] - 0.2,
      rad = b.k === 'pole_s' ? 0.15 : 0.3
    q.x = p[0]
    q.z = p[2]
    W.collide(q, rad, y)
    w.solids.hit(q, rad, y, 1 << LIGHT, 0.6, 0.1)
    const mv = w.S.v,
      near = w.S.mode === 'drive' && Math.abs(mv) > 1 && Math.abs(c.x - q.x) < 4 && Math.abs(c.z - q.z) < 4,
      t = near && w.cars.me.kt,
      e = t ? w.solids.box(q, rad * 0.8, y, c.x, c.z, c.a, t.W / 2, t.L / 2, c.y - 0.3, 1.3) : 0
    let dx = q.x - p[0],
      dz = q.z - p[2]
    const l = Math.hypot(dx, dz)
    if (l < 0.002) return
    dx /= l
    dz /= l
    p[0] = q.x
    p[2] = q.z
    const cx = e > 0 ? -Math.sin(c.a) * mv : 0,
      cz = e > 0 ? -Math.cos(c.a) * mv : 0,
      vn = (v[0] - cx) * dx + (v[2] - cz) * dz
    if (vn >= 0) return
    v[0] -= dx * vn * 1.3
    v[2] -= dz * vn * 1.3
    const f = 0.8
    v[0] = cx + (v[0] - cx) * f
    v[2] = cz + (v[2] - cz) * f
    b.w[1] += (R() - 0.5) * -vn
    b.w[0] += dz * vn * 0.4
    b.w[2] -= dx * vn * 0.4
    if (e > 0) v[1] += Math.min(1.5, -vn * 0.15)
    if (-vn > 1.2 && b.t - b.snap > 0.13) {
      b.snap = b.t
      w.noise.clatter(b.snd, -vn, p[0], p[1], p[2])
    }
  }
  rubbish(b, n) {
    const w = this.wk,
      g = w.plane(b.p[0], b.p[2], b.p[1] + 0.3),
      T = w.T,
      C = [
        [0.62, 0.6, 0.55],
        [0.5, 0.37, 0.22],
        [0.55, 0.06, 0.05],
        [0.09, 0.2, 0.42],
        [0.68, 0.66, 0.62]
      ],
      r = b.r
    for (let i = 0; i < n; i++) {
      const c = C[(R() * C.length) | 0],
        end = T + 45 + R() * 30,
        k = b.cy * 0.9,
        s = 0.8 + R() * 1.6
      w.shards.add(
        b.p[0] + r[3] * k,
        b.p[1] + r[4] * k,
        b.p[2] + r[5] * k,
        T,
        b.v[0] * 0.6 + r[3] * s + R() - 0.5,
        0.4 + R(),
        b.v[2] * 0.6 + r[5] * s + R() - 0.5,
        end,
        c[0],
        c[1],
        c[2],
        0.07 + R() * 0.12,
        g.y,
        g.gx,
        g.gz,
        3.001 + R() * 0.998,
        end
      )
    }
  }
  // written behind the last instance of each level; the shader picks the level by distance
  draw(P) {
    const old = P.drawn === -1
    for (const l of this.lv)
      if (old) {
        l.nn = l.nt
        for (const m of l.ms) m.visible = l.nt > 0
      }
    this.lv.length = 0
    if (!this.live.length) {
      if (old) P.drawn = 0
      return
    }
    for (const b of this.live)
      for (let n = 0; n < b.parts.length; n++) {
        const f = b.parts[n],
          pool = f.P.pools[f.k],
          o = b.now[n]
        if (!pool) continue
        for (const l of pool.lv) {
          if (!this.lv.includes(l)) {
            l.nn = l.nt
            this.lv.push(l)
          }
          const j = l.nn
          if ((j + 1) * 16 > l.im.array.length) continue
          const e = l.mx.elements,
            s = e[0],
            M = l.im.array,
            k = j * 16
          for (let c = 0; c < 3; c++) {
            M[k + c * 4] = o[c * 3] * s
            M[k + c * 4 + 1] = o[c * 3 + 1] * s
            M[k + c * 4 + 2] = o[c * 3 + 2] * s
            M[k + c * 4 + 3] = 0
          }
          for (let c = 0; c < 3; c++) M[k + 12 + c] = o[c] * e[12] + o[3 + c] * e[13] + o[6 + c] * e[14] + o[9 + c]
          M[k + 15] = 1
          l.im.addUpdateRange(k, 16)
          l.im.needsUpdate = true
          if (l.ic) {
            for (let c = 0; c < 3; c++) l.ic.array[j * 3 + c] = pool.C[f.i * 3 + c]
            l.ic.addUpdateRange(j * 3, 3)
            l.ic.needsUpdate = true
          }
          l.nn = j + 1
          for (const m of l.ms) {
            m.visible = true
            m.layers.mask = 1
          }
          if (l.sh) l.sh.visible = true
        }
      }
    P.drawn = -1
  }
  update(dt) {
    const L = this.live,
      S = this.wk.S
    if (!L.length && !this.lv.length && !this.laid.length) return
    const t0 = performance.now()
    for (let i = L.length - 1; i >= 0; i--) if (L[i].end) L.splice(i, 1)
    if (dt > 0) for (const b of L) if (!b.end) this.body(b, dt)
    if (S.mode === 'drive' && Math.abs(S.v) > 1.5 && this.laid.length) {
      const c = S.car,
        s = -Math.sin(c.a),
        q = -Math.cos(c.a)
      for (let i = this.laid.length - 1; i >= 0; i--) {
        const o = this.laid[i],
          dx = o.x - c.x,
          dz = o.z - c.z
        if (dx * dx + dz * dz > 9 || Math.abs(o.y - c.y) > 1.2) continue
        const f = dx * s + dz * q,
          l = dx * q - dz * s
        if (Math.abs(l) > 1 || Math.abs(f) > 2.4 || f * S.v < 0) continue
        this.laid.splice(i, 1)
        this.wake(o.k, o.parts, s * S.v * 0.8, Math.abs(S.v) * 0.08 + 0.4, q * S.v * 0.8, l)
      }
    } // what lies in the road is run into again
    if (L.length || this.lv.length) this.draw(this.wk.props3d)
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }
}
