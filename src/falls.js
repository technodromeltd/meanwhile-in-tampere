import * as THREE from 'three'
// People and cars that get too close: walkers run aside in time; one that is still touched is pushed away, stumbles or
// falls, sits up, gets on his feet and walks on. The same for the player on foot. Nobody is ever hurt.
const G = 9.81,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  wrap = (a) => a - Math.round(a / 6.283185307) * 6.283185307,
  ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
export const ROWS = 6 // lines of the animation picture that makePoses fills, behind those of the player's run
const PELVIS = { down: 0.95, sit: 0.13, squat: 0.42 }
// Three poses the animation files do not have, made from the standing figure by turning its bones: lying relaxed (upright
// here, the matrix lays it down), sitting on the ground, and squatting. Degrees about x (forward +), z (outward +).
const POSE = {
  down: {
    L_Thigh: [-26, 6],
    R_Thigh: [-9, 9],
    L_Calf: [44, 0],
    R_Calf: [14, 0],
    L_UpperArm: [-8, 42],
    R_UpperArm: [6, 30],
    L_Forearm: [-28, 0],
    R_Forearm: [-46, 0],
    Head: [8, 0]
  },
  sit: {
    Spine: [-10, 0],
    Spine1: [12, 0],
    Head: [12, 0],
    L_Thigh: [-126, 7],
    R_Thigh: [-118, 9],
    L_Calf: [90, 0],
    R_Calf: [72, 0],
    L_Foot: [30, 0],
    R_Foot: [36, 0],
    L_UpperArm: [30, 14],
    R_UpperArm: [-38, 8],
    L_Forearm: [-8, 0],
    R_Forearm: [-30, 0]
  },
  squat: {
    Spine: [26, 0],
    Spine1: [14, 0],
    Head: [-18, 0],
    L_Thigh: [-108, 9],
    R_Thigh: [-84, 7],
    L_Calf: [122, 0],
    R_Calf: [124, 0],
    L_Foot: [-16, 0],
    R_Foot: [-36, 0],
    L_UpperArm: [-52, 8],
    R_UpperArm: [-30, 8],
    L_Forearm: [-28, 0],
    R_Forearm: [-34, 0]
  }
}
export function makePoses(F, g, sex) {
  // F = People3D, g = a figure of that sex with its skeleton
  const B = F.an.bones,
    nb = B.length,
    wd = F.an.width * 4,
    H = F.half,
    un = THREE.DataUtils.fromHalfFloat,
    to = THREE.DataUtils.toHalfFloat,
    one = new THREE.Vector3(1, 1, 1),
    idx = B.map((n) => g.N.findIndex((q) => q.name === n)),
    par = Array(nb).fill(-1),
    row0 = F.clip[sex].idle.row,
    P = [],
    Q = [],
    S = new THREE.Vector3()
  g.N.forEach((n, i) =>
    (n.children || []).forEach((k) => {
      const a = idx.indexOf(k),
        b = idx.indexOf(i)
      if (a >= 0) par[a] = b
    })
  )
  const bind = idx.map((i) => {
      const p = new THREE.Vector3(),
        q = new THREE.Quaternion()
      g.N[i].w.decompose(p, q, S)
      return new THREE.Matrix4().compose(p, q, one)
    }),
    inv = bind.map((m) => m.clone().invert()),
    order = [],
    seen = new Set()
  for (let k = 0; k < nb && order.length < nb; k++)
    for (let i = 0; i < nb; i++)
      if (!seen.has(i) && (par[i] < 0 || seen.has(par[i]))) {
        seen.add(i)
        order.push(i)
      }
  for (let b = 0; b < nb; b++) {
    const e = (r, k) => un(H[row0 * wd + b * 12 + r * 4 + k]),
      m = new THREE.Matrix4()
        .set(
          e(0, 0),
          e(0, 1),
          e(0, 2),
          e(0, 3),
          e(1, 0),
          e(1, 1),
          e(1, 2),
          e(1, 3),
          e(2, 0),
          e(2, 1),
          e(2, 2),
          e(2, 3),
          0,
          0,
          0,
          1
        )
        .multiply(bind[b])
    P[b] = new THREE.Vector3()
    Q[b] = new THREE.Quaternion()
    m.decompose(P[b], Q[b], S)
  }
  const loc = B.map((_, b) => {
      const a = par[b]
      if (a < 0) return { q: Q[b].clone(), p: P[b].clone() }
      const i = Q[a].clone().invert()
      return { q: i.clone().multiply(Q[b]), p: P[b].clone().sub(P[a]).applyQuaternion(i) }
    }),
    hip = B.indexOf('Bip01_Pelvis'),
    T = (F.poses ||= {}),
    eu = new THREE.Euler()
  T[sex] = {}
  Object.keys(POSE).forEach((name, n) => {
    const row = F.an.height + 23 + (sex === 'f' ? 3 : 0) + n,
      q = [],
      p = [],
      K = POSE[name]
    for (const b of order) {
      const a = par[b],
        k = K[B[b].replace('Bip01_', '')],
        l = loc[b]
      if (a < 0) {
        q[b] = l.q.clone()
        p[b] = l.p.clone()
      } else {
        q[b] = q[a].clone().multiply(l.q)
        p[b] = l.p.clone().applyQuaternion(q[a]).add(p[a])
      }
      if (k)
        q[b].premultiply(
          new THREE.Quaternion().setFromEuler(eu.set(k[0] / 57.3, 0, (k[1] / 57.3) * (/^Bip01_R/.test(B[b]) ? -1 : 1)))
        )
    }
    const dy = PELVIS[name] - p[hip].y,
      dz = -p[hip].z
    for (let b = 0; b < nb; b++) {
      p[b].y += dy
      p[b].z += dz
      const m = new THREE.Matrix4().compose(p[b], q[b], one).multiply(inv[b]).elements,
        o = row * wd + b * 12
      for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) H[o + r * 4 + k] = to(m[r + k * 4])
    }
    T[sex][name] = row
  })
}
// c.cr: 0 runs aside, 1 stumbles, 2 falls and gets up again. t = time in it, k = how fast it plays.
const FALL = [0.4, 1.5, 2.25, 3.1, 3.8, 4.4, 5]
export function figure(c, F) {
  // the picture of somebody who is not simply walking; called after People3D.put
  const s = c.cr,
    sex = c.av.g,
    K = F.clip[sex],
    Z = F.poses?.[sex],
    idle = K.idle.row,
    e = c.e_[0],
    t = s.t * s.k
  let tilt = 0,
    hp = 0.95,
    Y = 0.95
  if (s.st < 2) {
    const v = Math.hypot(s.vx, s.vz),
      k = K.jog,
      f = (s.ph - Math.floor(s.ph)) * k.frames,
      i = Math.min(k.frames - 1, f | 0),
      m = clamp(v / 1.6, 0, 1)
    e[0] = k.row + i
    e[1] = k.row + ((i + 1) % k.frames)
    e[2] = f - i
    e[3] = 1 - m
    c.e_[1][0] = idle
    tilt = s.st ? 0.42 * Math.sin(Math.PI * clamp(s.t / 0.9, 0, 1)) : 0.1 * m
  } else {
    const mix = (a, b, w) => {
        e[0] = a
        e[1] = b
        e[2] = clamp(w, 0, 0.999)
        e[3] = 0
      },
      L = -1.53,
      [a, b, d, g, h, i] = FALL
    if (!Z) {
      tilt = t < a ? L * (t / a) ** 2 : t < b ? L : L * (1 - ease((t - b) / (h - b)))
      e[0] = e[1] = idle
      e[2] = e[3] = 0
    } // no poses: he only lies down and gets up
    else if (t < a) {
      tilt = L * (t / a) ** 2
      mix(idle, Z.down, t / 0.25)
    } else if (t < b) {
      tilt = L + 0.06 * Math.sin((t - a) * 14) * Math.exp(-(t - a) * 6)
      mix(Z.down, Z.down, 0)
    } else if (t < d) {
      const w = ease((t - b) / (d - b))
      tilt = L * (1 - w)
      mix(Z.down, Z.sit, w)
      hp = 0.95 + (PELVIS.sit - 0.95) * w
    } else if (t < g) {
      tilt = 0
      mix(Z.sit, Z.sit, 0)
      hp = PELVIS.sit
    } else if (t < h) {
      const w = ease((t - g) / (h - g))
      mix(Z.sit, Z.squat, w)
      hp = Y = PELVIS.sit + (PELVIS.squat - PELVIS.sit) * w
    } else {
      const w = ease((t - h) / (i - h))
      mix(Z.squat, idle, w)
      hp = Y = PELVIS.squat + (0.95 - PELVIS.squat) * w
    }
    if (t < g) Y = t < b || !Z ? 0.13 + (hp - 0.13) * Math.max(0, Math.cos(tilt)) : 0.13
  }
  const m = c.m,
    C = Math.cos(tilt),
    D = Math.sin(tilt),
    zx = m[8],
    zz = m[10],
    q = m[5]
  m[4] = D * zx
  m[5] = C * q
  m[6] = D * zz
  m[8] = C * zx
  m[9] = -D * q
  m[10] = C * zz
  const y0 = s.st < 2 ? 0 : Y * q - hp * m[5]
  if (s.st === 2) {
    m[12] -= hp * m[4]
    m[14] -= hp * m[6]
  }
  m[13] += y0
}

export class Falls {
  constructor(crash) {
    this.C = crash
    this.list = []
    this.bump = 0
  }
  get folk() {
    const F = this.C.T.folk
    return F?.on ? F : null
  }
  begin(c, st, vx, vz, k = 1) {
    const s = (c.c_ ||= { st: 0, t: 0, vx: 0, vz: 0, k: 1, ph: 0, side: 0, x: 0, z: 0 })
    if (!c.cr) this.list.push(c)
    c.cr = s
    s.st = st
    s.t = 0
    s.k = k
    s.vx = vx
    s.vz = vz
    s.ph = c.ph || 0
    return s
  }
  // a car on its way through people: b = its body (crash.js), v its speed
  danger(b, v, dt) {
    const F = this.folk,
      W = this.C.W,
      so = this.C.solids
    if (!F) return
    const dx = b.vx / v,
      dz = b.vz / v,
      C = Math.abs(dx * b.s + dz * b.c),
      D = Math.sqrt(Math.max(0, 1 - C * C)),
      ef = C * b.hl + D * b.hw,
      ew = C * b.hw + D * b.hl,
      reach = ef + 1.5 + v * 1.25
    for (let l = 0; l < 2; l++)
      for (const c of l ? F.act : F.live) {
        const X = c.x - b.x,
          Z = c.z - b.z
        if (X > reach || X < -reach || Z > reach || Z < -reach || Math.abs(c.y - b.y) > 2 || c.bench) continue
        const p = X * b.c - Z * b.s,
          q = X * b.s + Z * b.c,
          op = b.hw + 0.22 - Math.abs(p),
          oq = b.hl + 0.22 - Math.abs(q),
          s = c.cr
        if (op > 0 && oq > 0) {
          // touched: out to the side, never under the car
          const g = p < 0 ? -1 : 1,
            front = oq < op,
            h = q < 0 ? -1 : 1,
            nx = front ? b.s * h : b.c * g,
            nz = front ? b.c * h : -b.s * g,
            vn = (b.vx + b.w * Z) * nx + (b.vz - b.w * X) * nz
          const o = Math.min(op, 0.12 + v * dt * 0.7),
            x0 = c.x,
            z0 = c.z
          c.x += b.c * g * o
          c.z -= b.s * g * o
          if (front && oq < 0.25) {
            c.x += nx * oq
            c.z += nz * oq
          }
          if (this.bad(c.x, c.z, c.y) && !this.bad(x0, z0, c.y)) {
            c.x = x0
            c.z = z0
            const m = Math.exp(-14 * dt)
            b.vx *= m
            b.vz *= m
            if (b === this.C.me) this.C.S.v *= m
          } /* between the car and a wall: the car stops */
          if (vn > 1.1 && !(s && s.st > 0)) {
            const u = Math.min(5.2, 0.45 * vn + 1),
              k = 1 / Math.hypot(nx * 0.55 + b.c * g * 0.8, nz * 0.55 - b.s * g * 0.8),
              ux = (nx * 0.55 + b.c * g * 0.8) * k,
              uz = (nz * 0.55 - b.s * g * 0.8) * k,
              fall = vn > 3.2
            this.begin(c, fall ? 2 : 1, ux * u, uz * u)
            this.C.person(b, c, nx, nz, vn, 75 * u, dt, c.x, c.z)
            this.met = (this.met || 0) + 1
          }
          continue
        }
        if (v < 3.5 || (s && s.st > 0)) continue
        const f = X * dx + Z * dz,
          sd = Z * dx - X * dz,
          T = (f - ef) / v
        if (f < 0 || T > 1.2 || Math.abs(sd) > ew + 0.55) {
          if (s && f > -ef && Math.abs(sd) < ew + 0.8 && T < 1.2) s.t = Math.min(s.t, 0.1)
          continue
        }
        if (s) {
          s.t = 0
          continue
        }
        let g = Math.abs(sd) < 0.15 ? (c.sh > 0 ? 1 : -1) : Math.sign(sd)
        const free = (k) => {
          const e = k * (ew + 0.9) - sd,
            x = c.x - dz * e,
            z = c.z + dx * e
          return so.free(x, z, c.y, 0.25) && Math.abs(W.ground(x, z, c.y) - c.y) < 0.8 && !this.bad(x, z, c.y)
        }
        if (!free(g) && Math.abs(sd) < ew * 0.8 && free(-g)) g = -g
        this.begin(c, 0, 0, 0).side = g
        c.cr.x = -dz * g
        c.cr.z = dx * g
        this.ran = (this.ran || 0) + 1
      }
  }
  step(dt) {
    const F = this.folk,
      W = this.C.W,
      so = this.C.solids
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i],
        s = c.cr
      if (!s || !F) {
        this.list.splice(i, 1)
        continue
      }
      s.t += dt
      if (c === F.me) continue
      const jog = F.clip[c.av.g].jog
      let on = true
      if (s.st === 0) {
        const top = s.t < 0.3 ? 4.5 : 0,
          k = Math.min(1, dt * (top ? 9 : 6))
        s.vx += (s.x * top - s.vx) * k
        s.vz += (s.z * top - s.vz) * k
        if (s.t > 0.95) on = false
        if (top) c.a += clamp(wrap(Math.atan2(-s.x, -s.z) - c.a), -11 * dt, 11 * dt)
      } else if (s.st === 1) {
        const k = Math.exp(-2.6 * dt)
        s.vx *= k
        s.vz *= k
        if (Math.hypot(s.vx, s.vz) > 0.5) c.a += clamp(wrap(Math.atan2(-s.vx, -s.vz) - c.a), -7 * dt, 7 * dt)
        if (s.t > 1) on = false
      } else {
        const v = Math.hypot(s.vx, s.vz),
          n = Math.max(0, v - (s.t < 0.35 ? 1.5 : 7) * dt)
        if (v > 0.1 && s.t < 0.4) c.a += clamp(wrap(Math.atan2(s.vx, s.vz) - c.a), -9 * dt, 9 * dt)
        s.vx *= v ? n / v : 0
        s.vz *= v ? n / v : 0
        if (s.t * s.k > FALL[6]) on = false
      }
      s.ph += (Math.hypot(s.vx, s.vz) * dt) / (jog.speed * jog.dur * c.s)
      const ox = c.x,
        oz = c.z
      c.x += s.vx * dt
      c.z += s.vz * dt
      so.hit(c, 0.22, c.y)
      W.collide(c, 0.28, c.y)
      if (this.bad(c.x, c.z, c.y) && !this.bad(ox, oz, c.y)) {
        c.x = ox
        c.z = oz
        s.vx = s.vz = 0
      }
      const h = this.C.solid(c.x, c.z, c.y)
      c.y += (h - c.y) * Math.min(1, dt * 10)
      if (!on) {
        c.cr = null
        c.mv = 0
        c.ghost = 0
        this.list.splice(i, 1)
        this.back(c)
      }
    }
  }
  // no place for anybody: in a house, in the water, over the edge of a quay
  bad(x, z, y) {
    const W = this.C.W,
      g = this.C.solid(x, z, y)
    return g < y - 0.7 || g > y + 0.9 || W.water(x, z) > g + 0.2 || (W.inside(x, z, y + 0.5) && !W.door?.(x, z))
  }
  // he goes on along his way from the place that is nearest now
  back(c) {
    const N = this.folk?.P?.net,
      e = c.e
    if (!N || !e || !e.p) return
    const o = (this.o ||= {})
    let b = 1e9,
      bd = c.d
    for (let d = Math.max(0, c.d - 14); d <= Math.min(e.L, c.d + 14); d += 1) {
      N.at(e, d, o)
      const w = Math.hypot(o.x - c.x, o.z - c.z)
      if (w < b) {
        b = w
        bd = d
      }
    }
    c.d = bd
    c.lag = c.late = 0
    N.at(e, bd, o)
    c.sh = clamp(
      -(c.x - o.x) * o.dz + (c.z - o.z) * o.dx - (c.side || 0) * Math.min(1.7, (e.q.w || 2) * 0.36),
      -1.5,
      1.5
    )
  }

  // ---------------------------------------------------------------- the player on foot, once per frame before he is pushed out of things
  foot(p, dt) {
    const S = this.C.S,
      F = this.folk,
      T = this.C.T
    this.bump -= dt
    if (F)
      for (let l = 0; l < 2; l++)
        for (const c of l ? F.act : F.live) {
          const x = p.x - c.x,
            z = p.z - c.z
          if (x > 0.5 || x < -0.5 || z > 0.5 || z < -0.5 || c.bench || c.cr?.st === 2 || Math.abs(p.y - c.y) > 1.2)
            continue
          const d = Math.hypot(x, z)
          if (d > 0.48 || d < 1e-3) continue // shoulder against shoulder: both give way
          const nx = x / d,
            nz = z / d,
            o = 0.48 - d,
            v = -((S.mx || 0) * nx + (S.mz || 0) * nz) * S.speed
          p.x += nx * o * 0.5
          p.z += nz * o * 0.5
          c.x -= nx * o * 0.5
          c.z -= nz * o * 0.5
          if (v > 0.8 && this.bump < 0) {
            this.bump = 0.45
            S.speed *= 0.6
            this.C.jolt(nx, nz, 0.5 + v * 0.25)
            if (v > 3.4 && !c.cr) this.begin(c, 1, -nx * 2.1, -nz * 2.1)
            else if (!l)
              c.sh = clamp((c.sh || 0) + (-nx * -Math.cos(c.a) + -nz * Math.sin(c.a) > 0 ? -0.3 : 0.3), -1.5, 1.5)
          }
        }
    if (S.down) return
    for (const o of T.cars) {
      if (!o.e || !(o.v > 2.2)) continue
      const X = p.x - (o.mx ?? o.x),
        Z = p.z - (o.mz ?? o.z)
      if (X > 9 || X < -9 || Z > 9 || Z < -9 || Math.abs(o.y - p.y) > 2) continue
      const b = o.hit || this.C.body(o, 1)
      if (!o.hit) this.C.sync(b)
      if (this.struck(p, b.x, b.z, b.s, b.c, b.hw, b.hl, b.vx, b.vz)) {
        this.C.person(b, null, 0, 0, o.v, 75 * o.v, dt, p.x, p.z)
        if (!o.hit) o.v *= 0.4
        return
      }
    }
    for (const t of T.trams)
      if (t.trail && t.v > 2 && Math.abs(t.hx - p.x) < 45 && Math.abs(t.hz - p.z) < 45)
        for (const m of t.m) {
          const q = m.position,
            s = Math.sin(m.rotation.y),
            k = Math.cos(m.rotation.y)
          if (Math.abs(q.y - p.y) < 2 && this.struck(p, q.x, q.z, s, k, 1.33, 3.7, -s * t.v, -k * t.v)) {
            t.halt = 5
            t.v *= 0.5
            t.bell = true
            return
          }
        }
  }
  struck(p, x, z, s, k, hw, hl, vx, vz) {
    const X = p.x - x,
      Z = p.z - z,
      u = X * k - Z * s,
      w = X * s + Z * k,
      a = hw + 0.3 - Math.abs(u),
      b = hl + 0.3 - Math.abs(w)
    if (a <= 0 || b <= 0) return false
    const front = b < a + 0.4,
      g = u < 0 ? -1 : 1,
      h = w < 0 ? -1 : 1,
      vn = front ? vx * s * h + vz * k * h : vx * k * g - vz * s * g
    if (vn < 2) return false // walking along a moving car only pushes
    const ux = s * h * 0.75 + k * g * 0.65,
      uz = k * h * 0.75 - s * g * 0.65,
      l = Math.hypot(ux, uz),
      v = Math.min(6.5, 0.5 * vn + 1.6)
    this.knock((ux / l) * v, (uz / l) * v)
    return true
  }
  knock(vx, vz) {
    const S = this.C.S,
      F = this.folk,
      y = S.yaw
    S.down = { t: 0, vx, vz, r: vx * Math.cos(y) - vz * Math.sin(y) < 0 ? 1 : -1 }
    S.speed = 0
    S.vy = 0
    S.shake = 0.35
    S.climb = null
    if (F?.me) {
      this.begin(F.me, 2, 0, 0, 2.4)
      F.me.fa = S.face = Math.atan2(vx, vz)
    }
  }
  tumble(dt) {
    // he slides a few metres, lies for a moment and is up again
    const S = this.C.S,
      p = S.p,
      d = S.down,
      W = this.C.W
    d.t += dt
    const v = Math.hypot(d.vx, d.vz),
      n = Math.max(0, v - (d.t < 0.25 ? 2 : 6.5) * dt)
    d.vx *= v ? n / v : 0
    d.vz *= v ? n / v : 0
    const ox = p.x,
      oz = p.z,
      m = Math.max(1, Math.ceil((n * dt) / 0.2))
    for (let i = 0; i < m; i++) {
      p.x += (d.vx * dt) / m
      p.z += (d.vz * dt) / m
      this.C.solids.hit(p, 0.28, p.y)
      W.collide(p, 0.38, p.y)
    }
    for (const t of this.C.T.trams)
      if (t.trail && Math.abs(t.hx - p.x) < 45 && Math.abs(t.hz - p.z) < 45)
        for (const q of t.m)
          this.C.solids.box(p, 0.28, p.y, q.position.x, q.position.z, q.rotation.y, 1.27, 3.7, q.position.y - 0.3, 3.4)
    if (W.inside(p.x, p.z, p.y + 0.4)) {
      p.x = ox
      p.z = oz
      d.vx = d.vz = 0
    }
    const g = this.C.solid(p.x, p.z, p.y)
    if (p.y > g + 0.4) {
      S.vy -= G * dt
      p.y = Math.max(g, p.y + S.vy * dt)
    } else {
      S.vy = 0
      p.y += (g - p.y) * Math.min(1, dt * 14)
    }
    if (d.t > 2 || W.water(p.x, p.z) > g + 0.9) {
      S.down = null
      S.on = true
      S.vy = 0
      const f = this.folk
      if (f?.me?.cr) f.me.cr = null
    }
  }
  view(cam) {
    const d = this.C.S.down
    if (!d) return
    const t = d.t,
      e = ease(t / 0.3) * (1 - ease((t - 0.85) / 1.1))
    cam.position.y -= (this.C.S.cam ? 0.5 : 1.2) * e
    if (!this.C.S.cam) {
      cam.rotation.z += 0.38 * d.r * e
      cam.rotation.x += 0.12 * e
    }
  }
}
