// An ice hockey match by rules in code, no pictures here: ten skaters, two goalkeepers, four officials, a puck. Units are metres and seconds, x along the ice, z across.
// Team 0 (Tappara) shoots at the goal at +x in odd periods. arena.js draws it, hockeyman.js moves the bodies.
const cl = (v, a, b) => (v < a ? a : v > b ? b : v),
  hy = Math.hypot,
  wrap = (a) => a - Math.round(a / 6.283185) * 6.283185,
  R = Math.random
export const GOAL_X = 26,
  BLUE = 7.29,
  SPOTS = [
    [0, 0],
    [5.7, 7],
    [5.7, -7],
    [-5.7, 7],
    [-5.7, -7],
    [20, 7],
    [20, -7],
    [-20, 7],
    [-20, -7]
  ]
// the cage behind the goal line: posts, net and frame. Nobody skates through it and the puck comes in only from the front
const CAGE = 1.05,
  SIDE = 0.92
export const cage = (m, r) => {
  const e = m.x < 0 ? -1 : 1,
    a = GOAL_X - r,
    b = GOAL_X + CAGE + r,
    x = m.x * e,
    c = SIDE + r
  if (x <= a || x >= b || Math.abs(m.z) >= c) return false
  const f = x - a,
    k = b - x,
    s = c - Math.abs(m.z),
    v = m.vx * e
  if (s < f && s < k) {
    const q = m.z < 0 ? -1 : 1
    m.z = q * c
    if (m.vz * q < 0) m.vz = 0
  } else if (f < k) {
    m.x = e * a
    if (v > 0) m.vx = 0
  } else {
    m.x = e * b
    if (v < 0) m.vx = 0
  }
  return true
}
// inside of the boards: distance to them (negative inside) and the way out
export const rink = (x, z, o) => {
  const qx = Math.abs(x) - 21.5,
    qz = Math.abs(z) - 5.5
  if (qx > 0 && qz > 0) {
    const l = hy(qx, qz) || 1
    o.nx = (Math.sign(x) * qx) / l
    o.nz = (Math.sign(z) * qz) / l
    return l - 8.5
  }
  if (qx > qz) {
    o.nx = Math.sign(x)
    o.nz = 0
    return qx - 8.5
  }
  o.nx = 0
  o.nz = Math.sign(z)
  return qz - 8.5
}
const HOME = { C: [0, 0], LW: [0, -7.5], RW: [0, 7.5], LD: [-9, -4], RD: [-9, 4] },
  NUM = [
    [31, 14, 27, 62, 5, 44],
    [35, 18, 24, 81, 7, 53]
  ]
export class Match {
  constructor(on = {}) {
    this.on = on
    this.t = 0
    this.score = [1, 1]
    this.shots = [14, 12]
    this.period = 2
    this.clock = 11 * 60 + 40 + R() * 200
    this.men = []
    this.refs = []
    this.n = { nx: 0, nz: 0 }
    for (let t = 0; t < 2; t++)
      ['G', 'C', 'LW', 'RW', 'LD', 'RD'].forEach((r, i) =>
        this.men.push({
          t,
          r,
          i,
          no: NUM[t][i],
          x: 0,
          z: 0,
          vx: 0,
          vz: 0,
          h: 0,
          w: 0,
          hand: (i * 7 + t) % 3 ? 1 : -1,
          sk: 0.92 + R() * 0.16,
          ph: R(),
          str: 0,
          act: '',
          at: 0,
          cool: 0,
          think: R() * 0.3,
          tx: 0,
          tz: 0,
          sp: 1,
          bx: 0,
          bz: 0,
          face: null,
          drop: 0,
          gx: 0,
          gy: 0
        })
      )
    for (let i = 0; i < 4; i++)
      this.refs.push({
        ref: 1,
        i,
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        h: 0,
        w: 0,
        hand: 1,
        sk: 0.85,
        ph: R(),
        str: 0,
        act: '',
        at: 0,
        tx: 0,
        tz: 0,
        sp: 0.8,
        face: null,
        no: 0
      })
    this.puck = { x: 0, y: 0.013, z: 0, vx: 0, vy: 0, vz: 0, own: null, last: null, from: 0, shot: null, spin: 0 }
    this.face(0, true)
  }
  dir(t) {
    return (t === 0) === (this.period % 2 === 1) ? 1 : -1
  } // where team t shoots
  team(t) {
    return this.men.filter((m) => m.t === t)
  }
  say(e, ...a) {
    this.on[e]?.(...a)
  }
  // ---- stops and face-offs
  face(k, now) {
    const [X, Z] = SPOTS[k]
    this.state = 'line'
    this.st = 0
    this.spot = [X, Z]
    this.go = 2.2 + R()
    const p = this.puck
    p.own = null
    p.shot = null
    for (const m of this.men) {
      const d = this.dir(m.t),
        H = HOME[m.r]
      if (m.r === 'G') {
        m.lx = -d * (GOAL_X - 0.9)
        m.lz = 0
      } else if (m.r === 'C') {
        m.lx = X - d * 0.78
        m.lz = Z
      } else {
        const own = X * d < -10,
          off = X * d > 10
        m.lx = X - d * (m.r[1] === 'W' ? 1.3 : off ? 9.5 : own ? 4 : 5.5)
        m.lz = Z + (m.r[1] === 'W' ? (H[1] > 0 ? 1 : -1) * 5.1 : (H[1] > 0 ? 1 : -1) * 3)
        m.lz = cl(m.lz, -12.6, 12.6)
        m.lx = cl(m.lx, -27, 27)
      }
      if (now) {
        m.x = m.lx
        m.z = m.lz
        m.vx = m.vz = 0
        m.h = d > 0 ? Math.PI / 2 : -Math.PI / 2
      }
    }
    this.refs.forEach((r, i) => {
      r.lx = i === 0 ? X : i === 1 ? X + 5 : i === 2 ? X - 8 : -Math.sign(X || 1) * 12
      r.lz =
        i === 0
          ? Z - 1.25 * (Z > 6 ? 1 : Z < -6 ? -1 : 1)
          : i === 1
            ? -Math.sign(Z || 1) * 11
            : i === 2
              ? Math.sign(Z || 1) * 12.4
              : -Math.sign(Z || 1) * 12
      r.lx = cl(r.lx, -24, 24)
      if (now) {
        r.x = r.lx
        r.z = r.lz
      }
    })
  }
  stop(why, k) {
    if (this.state !== 'play') return
    this.state = 'stop'
    this.st = 0
    this.next = k
    this.why = why
    this.say('whistle', why)
    if (this.puck.own) this.puck.own = null
    this.puck.shot = null
  }
  near(x, z, list = SPOTS.map((_, i) => i)) {
    let b = 0,
      d = 1e9
    for (const k of list) {
      const q = hy(SPOTS[k][0] - x, SPOTS[k][1] - z)
      if (q < d) {
        d = q
        b = k
      }
    }
    return b
  }
  goal(t) {
    const s = this.puck.last && this.puck.last.t === t ? this.puck.last : this.men.find((m) => m.t === t && m.r === 'C')
    this.score[t]++
    this.state = 'goal'
    this.st = 0
    this.who = s
    this.won = t
    this.puck.shot = null
    this.puck.own = null
    for (const m of this.men) m.act = ''
    this.say('goal', t, s)
  }
  // ---- one step
  step(dt) {
    this.t += dt
    this.st += dt
    const p = this.puck,
      S = this.state
    if (S === 'line') {
      for (const m of [...this.men, ...this.refs]) this.to(m, m.lx, m.lz, 0.75, 0.25)
      p.x = this.spot[0]
      p.z = this.spot[1] - 0.45
      p.vx = p.vz = p.vy = 0
      const r0 = this.refs[0]
      p.y = 1.0
      p.x = r0.x + Math.sin(r0.h) * 0.4
      p.z = r0.z + Math.cos(r0.h) * 0.4
      const c = this.men.filter((m) => m.r === 'C'),
        set = this.men.every((m) => hy(m.x - m.lx, m.z - m.lz) < 0.6)
      for (const m of this.men) m.look = [this.spot[0], this.spot[1]]
      for (const m of c) m.act = hy(m.x - m.lx, m.z - m.lz) < 0.5 ? 'crouch' : ''
      if (!set && this.st < 14) this.go = Math.max(this.go, this.st + 1.4)
      if (this.st > this.go) {
        this.state = 'play'
        this.st = 0
        p.x = this.spot[0]
        p.z = this.spot[1]
        p.y = 0.013
        for (const m of c) m.act = ''
        const w = R() < 0.5 ? 0 : 1,
          a = this.dir(w)
        p.vx = -a * (4 + R() * 3)
        p.vz = (R() - 0.5) * 7
        p.last = c[w]
        for (const m of c) m.cool = 0.5
        this.say('drop')
      }
    } else if (S === 'stop') {
      for (const m of this.men) this.to(m, m.x + m.vx, m.z + m.vz, 0.3, 1)
      for (const r of this.refs) this.to(r, r.x + r.vx, r.z + r.vz, 0.3, 1)
      this.refs[1].act = this.st < 2 ? 'arm' : ''
      this.slide(dt)
      if (this.st > 2.4) {
        this.refs[1].act = ''
        if (this.clock <= 0) this.end()
        else this.face(this.next)
      }
    } else if (S === 'goal') {
      const w = this.who,
        d = this.dir(this.won),
        T = this.st
      for (const m of this.men) {
        if (m === w) {
          const a = T * 0.5
          this.to(m, d * (20 - T * 1.6), w.z > 0 ? 11 - T * 0.4 : -11 + T * 0.4, T < 3 ? 0.7 : 0.3, 1)
          m.act = T > 0.5 && T < 5.4 ? 'joy' : ''
          void a
        } else if (m.t === this.won && m.r !== 'G') {
          this.to(m, w.x + Math.sin(m.i * 1.3) * 1.15, w.z + Math.cos(m.i * 1.3) * 1.15, 0.9, 0.7)
          m.act = T > 1.2 && T < 5 ? 'joy' : ''
        } else {
          this.to(m, m.x * 0.97, m.z * 0.97, 0.22, 1)
          if (m.r === 'G' && m.t !== this.won) {
            m.drop = T < 2.2 ? 1 : 0
          }
        }
      }
      this.refs[1].act = T < 3 ? 'arm' : ''
      for (const r of this.refs) this.to(r, r.lx ?? r.x, r.lz ?? r.z, 0.4, 1)
      this.slide(dt)
      if (T > 7.5) {
        for (const m of this.men) m.act = ''
        this.refs[1].act = ''
        this.face(0)
      }
    } else if (S === 'break') {
      for (const m of this.men) this.to(m, m.lx, m.lz, 0.5, 0.5)
      if (this.st > 14) {
        this.clock = 1200
        this.period++
        if (this.period > 3) {
          this.period = 1
          this.score = [0, 0]
          this.shots = [0, 0]
        }
        this.say('period', this.period)
        this.face(0)
      }
    } else {
      this.clock -= dt
      this.play(dt)
      if (this.clock <= 0) {
        this.clock = 0
        this.say('siren')
        this.stop('end', 0)
      }
    }
    for (const m of this.men) this.move(m, dt)
    for (const r of this.refs) this.move(r, dt)
    this.apart()
    for (const m of this.men) cage(m, m.r === 'G' ? 0.1 : 0.32)
    for (const r of this.refs) cage(r, 0.32)
    this.carry(dt)
  }
  end() {
    this.state = 'break'
    this.st = 0
    for (const m of this.men) {
      const d = this.dir(m.t)
      m.lx = m.r === 'G' ? -d * 24 : m.t ? 7 + (m.i % 5) * 1.2 : -7 - (m.i % 5) * 1.2
      m.lz = m.r === 'G' ? 0 : 11 - (m.i % 2)
    }
    this.say('break')
  }
  // ---- the mind of the skaters
  play(dt) {
    const p = this.puck,
      own = p.own,
      side = own ? own.t : -1
    let near = [null, null],
      nd = [1e9, 1e9]
    const fx = p.x + p.vx * 0.35,
      fz = p.z + p.vz * 0.35
    for (const m of this.men)
      if (m.r !== 'G') {
        const d = hy(m.x - fx, m.z - fz) - (m === this.me ? 1 : 0)
        if (d < nd[m.t]) {
          nd[m.t] = d
          near[m.t] = m
        }
      }
    for (const m of this.men) {
      m.cool = Math.max(0, m.cool - dt)
      const d = this.dir(m.t),
        H = HOME[m.r]
      if (m.r === 'G') {
        this.keep(m, d, dt)
        continue
      }
      if (m === this.me) continue
      m.look = [p.x, p.z]
      const zone = p.x * d > BLUE // the puck is over the blue line: the others may follow
      if (own === m) {
        this.lead(m, d, dt)
        continue
      }
      let x,
        z,
        v = 0.72
      if (side === m.t) {
        // we have it
        if (m.r[1] === 'W') {
          x = p.x + d * (p.x * d > 12 ? 3 : 6)
          z = H[1] * (zone ? 0.8 : 1.15) + Math.sin(this.t * 0.7 + m.i) * 2.2
          if (zone && p.x * d > 14) {
            x = d * (22 - 4 * Math.abs(Math.sin(this.t * 0.35 + m.i)))
            z = Math.sign(H[1]) * (p.z * H[1] > 0 ? 2 : 4.5)
          }
        } else if (m.r === 'C') {
          x = p.x + d * 1.5
          z = -p.z * 0.45
          if (zone) {
            x = d * 19
            z = -Math.sign(p.z || 1) * 1.6 + Math.sin(this.t)
          }
        } else {
          x = p.x - d * 8
          z = H[1] * 1.15
          if (zone) {
            x = d * (BLUE + 1.2)
            z = H[1] * 1.4
          }
        }
        if (!zone) x = d > 0 ? Math.min(x, BLUE - 0.6) : Math.max(x, -BLUE + 0.6)
        v = 0.8
      } else if (m === near[m.t] || (side < 0 && nd[m.t] < 2.5 && hy(m.x - fx, m.z - fz) < 3)) {
        x = fx
        z = fz
        v = 1
        if (own) {
          x = own.x + own.vx * 0.3 + d * 0.0
          z = own.z + own.vz * 0.3
        }
      } else {
        // between the puck and our own goal
        const gx = -d * GOAL_X
        if (m.r[1] === 'D') {
          const dz = own && Math.abs(p.x - gx) < 20 ? 7 : 11
          x = cl(p.x * d - dz, -23.4, 8) * d
          x = d > 0 ? Math.min(x, p.x - 2) : Math.max(x, p.x + 2)
          x = cl(x, -23.8, 23.8)
          z = p.z * 0.35 + H[1] * 0.55
        } else if (m.r === 'C') {
          x = p.x - d * 4.5
          z = p.z * 0.4
          if (p.x * d < -10) {
            x = -d * 19
            z = p.z * 0.25
          }
        } else {
          x = p.x - d * 3.5
          z = H[1] * 0.85
          if (p.x * d < -10) {
            x = -d * 13
            z = H[1] * 0.75
          }
        }
        v = 0.78
      }
      const back = m.r[1] === 'D' && side === 1 - m.t && (p.x - m.x) * d > 3 && (x - m.x) * d < 0.5
      this.to(m, x, z, v, back ? -1 : 0.8)
    }
    // the officials keep out of the way
    this.refs.forEach((r, i) => {
      const s = i % 2 ? 1 : -1,
        X = i < 2 ? cl(p.x + s * 8, -25, 25) : s * (Math.abs(p.x) > 9 && p.x * s > 0 ? BLUE + 0.6 : BLUE - 0.5),
        Z =
          (i === 0 || i === 3 ? 1 : -1) *
          (Math.abs(p.z) > 9 && p.z * (i === 0 || i === 3 ? 1 : -1) > 0 && Math.abs(p.x - X) < 5 ? 10.2 : 12.7)
      r.look = [p.x, p.z]
      this.to(r, X, Z, 0.7, 0.5)
    })
    this.slide(dt)
    this.catch(dt)
  }
  // with the puck: forward past the others, shoot, or pass
  lead(m, d, dt) {
    const G = d * GOAL_X,
      dx = G - m.x,
      dz = -m.z,
      dist = hy(dx, dz),
      foe = this.men.filter((q) => q.t !== m.t && q.r !== 'G')
    let press = 9
    for (const q of foe) press = Math.min(press, hy(q.x - m.x, q.z - m.z))
    m.hold = (m.hold || 0) + dt
    let ax = dx / dist,
      az = (dz / dist) * (dist < 16 ? 1 : 0.25) + (m.r[1] === 'W' && dist > 16 ? Math.sign(m.z) * 0.12 : 0)
    for (const q of foe) {
      const x = m.x - q.x,
        z = m.z - q.z,
        l = hy(x, z)
      if (l < 5.5) {
        const w = ((5.5 - l) / 5.5) * 1.5
        const sx = -az,
          sz = ax,
          s = Math.sign(sx * x + sz * z) || 1
        ax += (x / l) * w * 0.4 + sx * s * w
        az += (z / l) * w * 0.4 + sz * s * w
      }
    }
    const e = rink(m.x, m.z, this.n)
    if (e > -2.5) {
      ax -= this.n.nx * (e + 2.5) * 0.7
      az -= this.n.nz * (e + 2.5) * 0.7
    }
    if (m.x * d > 23) {
      ax = -d * 0.4
      az = -Math.sign(m.z)
    }
    const l = hy(ax, az) || 1
    this.to(m, m.x + (ax / l) * 6, m.z + (az / l) * 6, press < 3 ? 0.95 : 0.82, 0)
    m.look = [m.x + ax * 5, m.z + az * 5]
    if ((m.think -= dt) > 0 || m.act) return
    m.think = 0.22 + R() * 0.2
    const ang = Math.abs(Math.atan2(dz, dx * d)),
      zone = m.x * d > BLUE
    if (zone && dist < 17 && ang < 1.05 && m.hold > 0.35 && R() < (dist < 9 ? 0.62 : dist < 13 ? 0.28 : 0.13))
      return this.wind(m, dist > 12 ? 'slap' : 'wrist')
    if (press < 2.6 || m.hold > 2.6 || (zone && R() < 0.24)) {
      const q = this.mate(m, d)
      if (q && R() < 0.8) return this.pass(m, q)
      if (press < 1.5 && !zone && R() < 0.35) return this.dump(m, d)
    }
  }
  mate(m, d, look) {
    let b = null,
      bs = -1e9
    for (const q of this.men)
      if (q.t === m.t && q !== m && q.r !== 'G') {
        const x = q.x - m.x,
          z = q.z - m.z,
          l = hy(x, z)
        if (l < 2.5 || l > 24) continue
        if (q.x * d > BLUE && m.x * d < BLUE) continue
        let open = 9
        for (const f of this.men)
          if (f.t !== m.t) {
            const t = cl(((f.x - m.x) * x + (f.z - m.z) * z) / (l * l), 0, 1)
            open = Math.min(open, hy(f.x - m.x - x * t, f.z - m.z - z * t))
          }
        let s = open * 1.6 + x * d * 0.22 - Math.abs(l - 9) * 0.12 + R() * 1.5
        if (look) s = ((x * look[0] + z * look[1]) / l) * 8 + open * 0.3
        if (open < 0.9 && !look) continue
        if (s > bs) {
          bs = s
          b = q
        }
      }
    return b
  }
  pass(m, q) {
    const p = this.puck,
      l = hy(q.x - m.x, q.z - m.z),
      v = cl(9 + l * 0.55, 11, 19),
      t = l / v,
      x = q.x + q.vx * t * 0.9 - p.x,
      z = q.z + q.vz * t * 0.9 - p.z,
      k = hy(x, z) || 1
    m.act = 'pass'
    m.at = 0
    m.ax = x / k
    m.az = z / k
    this.free(m, (x / k) * v, 0, (z / k) * v)
    p.to = q
    this.say('hit', 0.5)
  }
  dump(m, d) {
    m.act = 'pass'
    m.at = 0
    const a = (R() - 0.5) * 0.9
    m.ax = d * Math.cos(a)
    m.az = Math.sin(a)
    this.free(m, m.ax * 17, 1.5, m.az * 17)
    this.say('hit', 0.6)
  }
  wind(m, kind) {
    m.act = kind
    m.at = 0
    m.fired = 0
  }
  free(m, vx, vy, vz) {
    const p = this.puck
    p.own = null
    p.last = m
    p.vx = vx
    p.vy = vy
    p.vz = vz
    p.y = Math.max(p.y, 0.013)
    m.cool = 0.45
    m.hold = 0
    p.shot = null
    p.to = null
    p.from = p.x
  }
  fire(m) {
    const p = this.puck
    if (p.own !== m) return
    const d = this.dir(m.t),
      G = d * GOAL_X
    let tz = (R() < 0.5 ? -1 : 1) * (0.35 + R() * 0.75),
      ty = R() < 0.45 ? 0.1 + R() * 0.2 : 0.4 + R() * 0.85
    if (m.aim) {
      tz = m.aim[1]
      ty = m.aim[0]
      m.aim = null
    }
    const slap = m.act === 'slap',
      err = 0.03 + (slap ? 0.02 : 0)
    const x = G - p.x,
      z = tz - p.z + (R() - 0.5) * err * Math.abs(x) * 2,
      l = hy(x, z),
      v = (slap ? 34 : 25) * (0.88 + R() * 0.2) * (m.pow || 1),
      T = l / v
    m.pow = 0
    const own = m
    this.free(m, (x / l) * v, (ty - 0.05) / T + 4.9 * T, (z / l) * v)
    const foe = this.men.find((q) => q.t !== own.t && q.r === 'G'),
      dist = l,
      mid = Math.abs(p.z) < 7
    const pr = (dist < 7 ? 0.24 : dist < 12 ? 0.13 : 0.06) * (mid ? 1 : 0.6) * (own === this.me ? 1.5 : 1)
    if (x * d > 0) p.shot = { t: own.t, T, tz: p.z + z, ty, save: R() > pr, g: foe }
    this.shots[own.t] += Math.abs(p.z + z) < 1 ? 1 : 0
    this.say('hit', slap ? 1 : 0.75)
    this.say('shot', own.t)
  }
  // goalkeeper: on the line between puck and goal, a step or two out; to the place where the shot comes
  keep(m, d, dt) {
    const p = this.puck,
      G = -d * GOAL_X,
      s = p.shot
    m.look = [p.x, p.z]
    if (s && s.g === m) {
      const T = Math.abs((G + d * 0.7 - p.x) / (p.vx || 1)),
        z = p.z + p.vz * T
      m.gx = cl(z - m.z, -1.1, 1.1)
      m.gy = cl(p.y + p.vy * T - 4.9 * T * T, 0, 1.3)
      m.drop = m.gy < 0.62 ? 1 : 0
      m.reach = Math.min(1, (m.reach || 0) + dt * 6)
      this.to(m, G + d * 0.8, cl(z * 0.7, -0.8, 0.8), 0.8, 2)
      return
    }
    m.reach = Math.max(0, (m.reach || 0) - dt * 2.5)
    m.drop = Math.max(0, m.drop - dt * 1.6)
    const x = p.x - G,
      z = p.z,
      l = hy(x, z) || 1,
      out = l < 14 ? 1.15 : 1.7
    let X = G + (x / l) * out,
      Z = cl((z / l) * out, -0.85, 0.85)
    if (x * d < 0.3) {
      X = G + d * 0.35
      Z = Math.sign(z) * 0.8
    }
    if ((X - G) * d < 0.3) X = G + d * 0.3
    this.to(m, X, Z, 0.42, 2)
  }
  // ---- who gets the puck
  catch(dt) {
    const p = this.puck,
      o = p.own
    if (o) {
      for (const m of this.men)
        if (m.t !== o.t && !m.cool) {
          const l = hy(m.x - p.x, m.z - p.z)
          if (l < (m.r === 'G' ? 1 : 1.35) && R() < dt * (o === this.me ? 1.1 : 1.7) * (m === this.me ? 2.5 : 1)) {
            const a = R() * 6.28
            this.free(o, p.vx * 0.3 + Math.cos(a) * 3.5, 0, p.vz * 0.3 + Math.sin(a) * 3.5)
            o.cool = 0.7
            m.cool = 0.12
            this.say('hit', 0.35)
            return
          }
        }
      return
    }
    if (p.y > 0.5) return
    let b = null,
      bd = 9
    for (const m of this.men) {
      if (m.cool || (m.r === 'G' && p.shot)) continue
      const bx = m.x + Math.sin(m.h) * 0.85,
        bz = m.z + Math.cos(m.h) * 0.85,
        l = Math.min(hy(bx - p.x, bz - p.z), hy(m.x - p.x, m.z - p.z) * 1.1),
        v = hy(p.vx - m.vx, p.vz - m.vz),
        r = m.r === 'G' ? 0.75 : 1.15
      if (l < r && l < bd && (v < 13 || p.to === m || R() < dt * 5)) {
        bd = l
        b = m
      }
    }
    if (!b) return
    if (b.r === 'G') {
      p.vx = p.vz = 0
      p.own = b
      b.hold = 0
      p.last = b
      this.stop('frozen', this.near(p.x, p.z, [5, 6, 7, 8]))
      this.say('save', b.t)
      return
    }
    p.own = b
    p.last = b
    p.shot = null
    p.vy = 0
    p.y = 0.013
    b.hold = 0
    b.think = 0.25 + R() * 0.3
    b.act = ''
    this.say('hit', 0.25)
  }
  // ---- the puck on its own
  slide(dt) {
    const p = this.puck
    if (p.own) return
    for (let k = 0, n = Math.ceil((hy(p.vx, p.vz) * dt) / 0.25) || 1, h = dt / n; k < n; k++) {
      const ox = p.x,
        oz = p.z
      p.x += p.vx * h
      p.z += p.vz * h
      p.y += p.vy * h
      if (p.y > 0.0135) p.vy -= 9.81 * h
      if (p.y < 0.013) {
        p.y = 0.013
        if (p.vy < -1.2) {
          p.vy *= -0.32
          this.say('hit', 0.15)
        } else p.vy = 0
      }
      if (p.y < 0.02) {
        const v = hy(p.vx, p.vz),
          q = Math.max(0, v - (0.55 + v * 0.1) * h) / (v || 1)
        p.vx *= q
        p.vz *= q
      }
      const s = p.shot,
        sx = Math.sign(p.vx)
      if (s && s.save && this.state === 'play' && (p.x - (s.g.x + sx * -0.35)) * sx > 0 && Math.abs(p.x) < GOAL_X) {
        p.shot = null
        const hit = Math.abs(p.z) < 1.25 && p.y < 1.4
        if (hit) {
          this.say('save', s.g.t)
          if (R() < 0.42) {
            p.x = s.g.x - sx * 0.3
            p.vx = p.vy = p.vz = 0
            p.own = null
            this.stop('save', this.near(p.x, p.z, [5, 6, 7, 8]))
          } else {
            p.vx = -sx * (3 + R() * 6)
            p.vz = (R() - 0.5) * 14
            p.vy = R() * 1.5
            p.last = s.g
          }
          return
        }
      }
      for (const e of [-1, 1]) {
        const G = e * GOAL_X
        if ((ox - G) * e < 0 && (p.x - G) * e >= 0) {
          if (Math.abs(p.z) < 0.88 && p.y < 1.18) {
            p.net = e
            if (this.state === 'play') {
              this.goal(this.dir(0) === e ? 0 : 1)
            }
          } else if (Math.abs(p.z) < 0.97 && p.y < 1.27) {
            p.vx *= -0.5
            p.vz += (R() - 0.5) * 8
            p.x = G - e * 0.05
            p.shot = null
            this.say('post')
          } else if (this.state === 'play') p.shot = null
        }
      }
      // from behind or from the side the net holds it off
      if (!p.net && Math.abs(ox) >= GOAL_X && p.y < 1.22) {
        const e = p.x < 0 ? -1 : 1,
          x = p.x * e
        if (x > GOAL_X && x < GOAL_X + CAGE && Math.abs(p.z) < SIDE) {
          if (Math.abs(oz) >= SIDE) {
            p.z = Math.sign(oz) * SIDE
            p.vz *= -0.25
          } else {
            p.x = e * (GOAL_X + CAGE)
            p.vx *= -0.25
          }
          this.say('hit', 0.2)
        }
      }
      if (p.net) {
        const G = p.net * GOAL_X
        if ((p.x - G) * p.net > 0.8 || Math.abs(p.z) > 0.8) {
          p.vx *= 0.1
          p.vz *= 0.1
          p.x = G + p.net * Math.min(0.85, (p.x - G) * p.net)
          p.z = cl(p.z, -0.8, 0.8)
          if (p.vy > 0) p.vy = 0
        }
        if (this.state !== 'goal') p.net = 0
      }
      const e = rink(p.x, p.z, this.n)
      if (e > -0.06) {
        const v = p.vx * this.n.nx + p.vz * this.n.nz
        p.x -= this.n.nx * (e + 0.06)
        p.z -= this.n.nz * (e + 0.06)
        if (v > 0) {
          const c = p.y > 1.1 ? 1.35 : 1.62
          p.vx -= c * v * this.n.nx
          p.vz -= c * v * this.n.nz
          if (v > 3) this.say('board', cl(v / 22, 0.1, 1), p.y > 1.1)
        }
        if (this.state === 'play' && p.shot) p.shot = null
      }
      if (p.y > 3.2) {
        p.y = 3.2
        p.vy = -Math.abs(p.vy) * 0.3
      }
    }
  }
  // the puck on the blade: from side to side, further out at speed
  carry(dt) {
    const p = this.puck,
      m = p.own
    if (!m) {
      return
    }
    if (m.r === 'G') {
      p.x = m.x + Math.sin(m.h) * 0.4
      p.z = m.z + Math.cos(m.h) * 0.4
      if (Math.abs(p.x) > GOAL_X && Math.abs(p.z) < SIDE) p.x = Math.sign(p.x) * GOAL_X
      p.y = 0.05
      return
    }
    const v = hy(m.vx, m.vz),
      k = m.act === 'slap' || m.act === 'wrist' ? 0 : Math.sin(this.t * (v > 5 ? 5.2 : 7.5)) * (v > 5 ? 0.16 : 0.24),
      f = 0.98 + v * 0.03,
      s = m.hand * 0.3 + k,
      c = Math.cos(m.h),
      n = Math.sin(m.h),
      X = m.x + n * f + c * s,
      Z = m.z + c * f - n * s,
      q = Math.min(1, dt * 16)
    const ox = p.x,
      oz = p.z
    p.x += (X - p.x) * q
    p.z += (Z - p.z) * q
    // over the line on the blade is a goal too; from behind and from the side the net is in the way
    const g = p.x < 0 ? -1 : 1
    if (p.x * g > GOAL_X && p.x * g < GOAL_X + CAGE && Math.abs(p.z) < SIDE) {
      const front = ox * g <= GOAL_X
      if (front && this.state === 'play' && this.dir(m.t) === g && Math.abs(p.z) < 0.88) {
        p.net = g
        p.last = m
        p.vx = g * 3
        p.vz = 0
        return this.goal(m.t)
      }
      if (front) p.x = g * GOAL_X
      else if (Math.abs(oz) >= SIDE) p.z = Math.sign(oz) * SIDE
      else p.x = g * (GOAL_X + CAGE)
    }
    const e = rink(p.x, p.z, this.n)
    if (e > -0.08) {
      p.x -= this.n.nx * (e + 0.08)
      p.z -= this.n.nz * (e + 0.08)
    }
    p.y = 0.013
    if (dt > 0) {
      p.vx = (p.x - ox) / dt
      p.vz = (p.z - oz) / dt
    }
  }
  // ---- bodies: where to (x, z), how fast (part of the best speed), how to arrive: 1 slow down there, 0 go through, -1 backwards, 2 goalkeeper, always facing the puck
  to(m, x, z, v, stop) {
    m.tx = x
    m.tz = z
    m.sp = v
    m.how = stop
  }
  move(m, dt) {
    let x = m.tx - m.x,
      z = m.tz - m.z,
      l = hy(x, z)
    const top = 8.4 * m.sk * m.sp,
      br = m.how > 0 ? 3.2 : 0,
      want = m.how > 0 ? Math.min(top, Math.sqrt(2 * br * Math.max(0, l - 0.15))) : top,
      k = l > 0.05 ? want / l : 0
    let wx = x * k,
      wz = z * k
    const e = rink(m.x + m.vx * 0.45, m.z + m.vz * 0.45, this.n)
    if (e > -0.75) {
      const o = wx * this.n.nx + wz * this.n.nz
      if (o > 0) {
        wx -= this.n.nx * o
        wz -= this.n.nz * o
      }
    }
    // the goals stand in the way
    for (const s of [-1, 1]) {
      const gx = m.x + m.vx * 0.3 - s * (GOAL_X + 0.45),
        gz = m.z + m.vz * 0.3
      if (m.r !== 'G' && Math.abs(gx) < 1.35 && Math.abs(gz) < 1.5) {
        const l = hy(gx, gz) || 1
        wx += (gx / l) * 4
        wz += (gz / l) * 4
      }
    }
    let ax = wx - m.vx,
      az = wz - m.vz
    const a = hy(ax, az),
      v = hy(m.vx, m.vz),
      sp = v > 0.3 ? 1 / v : 0,
      fx = m.vx * sp,
      fz = m.vz * sp,
      al = ax * fx + az * fz
    const lim = m.r === 'G' ? 5 : al < 0 ? 5.5 : 4.6 - v * 0.28
    const q = Math.min(1, (lim * dt) / (a || 1), 1)
    const ox = m.vx,
      oz = m.vz
    m.vx += ax * q
    m.vz += az * q
    m.x += m.vx * dt
    m.z += m.vz * dt
    {
      const e = rink(m.x, m.z, this.n),
        r = 0.42
      if (e > -r) {
        m.x -= this.n.nx * (e + r)
        m.z -= this.n.nz * (e + r)
        const o = m.vx * this.n.nx + m.vz * this.n.nz
        if (o > 0) {
          m.vx -= this.n.nx * o * 1.1
          m.vz -= this.n.nz * o * 1.1
          if (o > 3.5) this.say('check', cl(o / 8, 0, 1))
        }
      }
    }
    // the body looks where it glides; slow ones look at the puck, defenders glide backwards
    const nv = hy(m.vx, m.vz)
    let h = m.h
    const pk = m.look ? Math.atan2(m.look[0] - m.x, m.look[1] - m.z) : m.h,
      vd = Math.atan2(m.vx, m.vz)
    if (m.how === 2) h = pk
    else if (m.how === -1 && nv > 0.6) h = vd + Math.PI
    else if (nv > 1.1) h = vd
    else if (nv < 0.7) h = pk
    if (m.act === 'slap' || m.act === 'wrist') {
      const d = this.dir(m.t)
      h = Math.atan2(d * GOAL_X - m.x, -m.z) - m.hand * 0.55
    }
    if (m.back !== (m.how === -1)) {
      m.back = m.how === -1
    }
    const dh = wrap(h - m.h),
      w = cl(dh * 7, -5.5, 5.5)
    m.w += (w - m.w) * Math.min(1, dt * 12)
    m.h = wrap(m.h + m.w * dt)
    m.acc = dt > 0 ? ((m.vx - ox) * fx + (m.vz - oz) * fz) / dt : 0
    const push = m.acc > 0.4 || (nv > 2 && m.sp > 0.6 && nv < top * 1.02 && m.how <= 0.8)
    m.push = (m.push || 0) + ((push ? 1 : 0) - (m.push || 0)) * Math.min(1, dt * 4)
    const f = 0.62 + 0.55 * Math.min(1, Math.max(0, m.acc) / 3.5) + nv * 0.018
    m.ph += dt * f * (nv > 0.25 || push ? 1 : 0)
    m.ph -= Math.floor(m.ph)
    m.v = nv
    if (m.act) {
      m.at += dt
      const L = { slap: [0.52, 1.05], wrist: [0.26, 0.7], pass: [0, 0.45] }[m.act]
      if (L) {
        if (L[0] && !m.fired && m.at > L[0]) {
          m.fired = 1
          this.fire(m)
        }
        if (m.at > L[1]) m.act = ''
      }
    }
  }
  apart() {
    const a = [...this.men, ...this.refs]
    for (let i = 0; i < a.length; i++)
      for (let j = i + 1; j < a.length; j++) {
        const p = a[i],
          q = a[j],
          x = q.x - p.x,
          z = q.z - p.z,
          l = hy(x, z),
          r = 0.78
        if (l < r && l > 1e-4) {
          const k = (r - l) / 2 / l
          p.x -= x * k
          p.z -= z * k
          q.x += x * k
          q.z += z * k
          const v = ((q.vx - p.vx) * x + (q.vz - p.vz) * z) / l
          if (v < 0) {
            const j = v * 0.55
            p.vx += (x / l) * j
            p.vz += (z / l) * j
            q.vx -= (x / l) * j
            q.vz -= (z / l) * j
            if (v < -4) this.say('check', cl(-v / 9, 0, 1))
          }
        }
      }
  }
}
