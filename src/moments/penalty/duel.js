// The duel of a penalty shot as numbers: a skater, a puck and a goalkeeper whose body parts are moving shapes. Nothing is drawn by chance
// but the small scatter of a shot: what the puck meets on its way is what saves it. Metres and seconds, the goal stands at x = 26, z runs
// across, to the right of the shooter. No three.js and no browser here: tests/moment-penalty.test.js
const cl = (v, a, b) => (v < a ? a : v > b ? b : v),
  mix = (a, b, t) => a + (b - a) * t,
  hy = Math.hypot,
  ease = (t) => t * t * (3 - 2 * t),
  to = (v, goal, step) => v + cl(goal - v, -step, step) // no more than a step nearer
export const GOAL = 26,
  TIME = 7, // seconds from the first stride
  AIM = { z: 0.84, y0: 0.06, y1: 1.15 }, // as far as the sights go: the corners, a hair from the pipes
  PUCK = 0.035,
  FULL = 0.65, // seconds of holding for a shot at full power
  REACH = 1.24, // from the skater to the puck on his blade
  POST = 0.915,
  BAR = 1.22

/** What one goalkeeper does in one shot. He can be read: out is how far he comes, low how early he goes down, side which way he leans. */
export const HABITS = {
  deep: { out: 0.95 },
  far: { out: 3.1 },
  low: { out: 1.7, low: 1 },
  right: { out: 1.6, side: -0.27 }, // stands to the left of the line: open on the right
  left: { out: 1.6, side: 0.27 },
  calm: { out: 1.45, calm: 1 }
}
/** the two goalkeepers of the match: the one of Tappara is quick on his feet, the one of Ilves is big and has sure hands */
export const WHO = [
  { push: 1.1, leg: 1.1, hand: 1, palm: -0.006, wide: -0.02 },
  { push: 0.94, leg: 0.95, hand: 1.04, palm: 0.006, wide: 0.02 }
]
/** after the five the contest goes on for as long as one scores: any habit but the kind one, never the same twice running */
export const more = (last, rnd = Math.random) => {
  const l = ['far', 'low', 'left', 'right', 'calm'].filter((h) => h !== last)
  return l[Math.floor(rnd() * l.length)]
}
/** five shots: a kind first one, three different ones, and one who waits */
export const plan = (rnd = Math.random) => {
  const l = ['far', 'low', rnd() < 0.5 ? 'left' : 'right']
  for (let i = 2; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[l[i], l[j]] = [l[j], l[i]]
  }
  return ['deep', ...l, 'calm']
}
// from shot to shot he sees sooner, moves quicker and is harder to fool
const LEVEL = (n, who) => {
  const t = cl(n / 4, 0, 1),
    on = 0.97 ** cl(n - 4, 0, 9), // after the five he gets better and better
    q = base(t)
  return {
    ...q,
    react: q.react * on,
    hand: (q.hand * who.hand) / on,
    leg: (q.leg * who.leg) / on,
    push: q.push * who.push,
    palm: q.palm + who.palm,
    wide: q.wide + who.wide
  }
}
const base = (t) => {
  return {
    t,
    react: mix(0.31, 0.185, t ** 0.8), // from the shot to the first movement
    lag: mix(0.45, 0.16, t), // how late he follows the puck
    hand: mix(1.3, 2.7, t), // m/s of glove and blocker
    leg: mix(1.3, 2.7, t),
    push: mix(1.2, 2.5, t), // on his skates from side to side
    wide: mix(0.29, 0.43, t), // how far out feet and hands are while he waits
    palm: mix(0.115, 0.14, t), // the reach of his gloves
    lie: mix(0.6, 0.36, t), // seconds on the ice when he was fooled
    fool: mix(1.5, 3.1, t), // m/s of the puck on the blade that he takes for real
    near: mix(7.5, 5, t) // and only so close
  }
}

export class Duel {
  /** n: which shot, 0..4 and on. habit: a name of HABITS. last: what he remembers, { z, y, deke } of the shot before. who: one of WHO */
  constructor({
    n = 0,
    habit = 'deep',
    last = null,
    who = { push: 1, leg: 1, hand: 1, palm: 0, wide: 0 },
    rnd = Math.random
  } = {}) {
    this.rnd = rnd
    this.q = LEVEL(n, who)
    this.h = HABITS[habit]
    this.last = last
    this.t = 0
    this.clock = TIME
    this.idle = 0
    this.on = false // the first stride
    this.phase = 'skate' // skate, shot, over
    this.result = null
    this.events = []
    this.s = { x: -1, z: 0, v: 0, a: 0, acc: 0, off: 0, w: 0, hold: 0, act: '', at: 0, ph: 0, push: 0, joy: 0 }
    // the stick: which side of the puck the blade is on, how far it is drawn back, seconds since the release, the small touches
    Object.assign(this.s, { side: 1, blade: 1, load: 0, rel: -1, dr: 0, tick: 0, high: 0.4 })
    this.p = { x: -1 + REACH, y: 0.013, z: 0, vx: 0, vy: 0, vz: 0, blade: true }
    this.k = {
      x: GOAL - 0.9,
      z: 0,
      vz: 0,
      see: 0,
      drop: 0,
      five: 0.1, // half the gap between the pads
      legs: [0.36, 0.36], // how far the foot is out, left and right of the shooter
      glove: [0.32, 0.5], // the catching hand is on the shooter's right
      block: [-0.32, 0.48],
      bite: 0, // what he is about to fall for
      saw: 0,
      slide: 0,
      slid: 0,
      cool: 0,
      react: 0,
      knows: false,
      poke: 0,
      lean: 0 // his weight, before he goes
    }
    this.aim = [0, 0.45]
    this.fake = 0
    this.swing = 0
  }
  say(e, v) {
    this.events.push([e, v])
  }
  /** how far from the sights a shot may land, now */
  get scatter() {
    const L = GOAL - this.p.x,
      h = this.s.hold
    return (0.045 + 0.075 * cl(h / FULL, 0, 1) + 0.16 * cl(h - 1.05, 0, 1)) * (0.45 + L / 15)
  }
  // ---- i: { x, y: steer and speed, aim: [z, y], hold, up }
  step(dt, i) {
    this.t += dt
    this.move(dt, i)
    if (this.phase === 'skate') this.skate(dt, i)
    else this.fly(dt)
    this.keep(dt)
    this.stride(dt)
  }
  skate(dt, i) {
    const s = this.s,
      p = this.p
    if (!this.on) {
      this.idle += dt
      if (i.y > 0.2 || i.up || this.idle > 4) {
        this.on = true
        this.say('go')
      }
      if (this.idle <= 4 && !(i.y > 0.2)) return this.carry(dt, i)
    }
    this.clock = Math.max(0, this.clock - dt)
    this.carry(dt, i)
    if (s.fire > 0) {
      s.fire -= dt
      if (s.fire <= 0) return this.shoot()
    } else if (i.hold && !s.fire) {
      s.hold += dt
      s.act = 'wrist'
      s.at = Math.min(0.17, s.hold)
    } else if (s.hold > 0 || i.up) {
      s.fire = 0.06
      if (!s.act) s.act = 'wrist'
      s.at = 0.19
    }
    // the puck may go over the line on the blade, past a goalkeeper who lies elsewhere
    const k = this.k,
      near = hy(p.x - k.x, p.z - k.z)
    if (p.x > k.x - 0.12 && p.x < k.x + 0.25 && this.gap(p.z, 0.02)[0] < PUCK) return this.end('save', 'poke')
    if (p.x >= GOAL) return Math.abs(p.z) < 0.85 ? this.net(p.z, 0.02) : this.end('wide')
    if (hy(s.x - k.x, s.z - k.z) < 0.55) return this.end('save', 'poke')
    if (k.slide || k.slid > 0 || near > 1.5 || p.x > k.x) k.poke = 0
    else if ((k.poke += dt) > this.q.react * 0.9) return this.end('save', 'poke')
    if (!this.clock) this.end('time')
  }
  // the skater: he never stops and never turns back once he is on his way
  move(dt, i) {
    const s = this.s,
      live = this.phase === 'skate' && this.on,
      over = this.phase !== 'skate'
    let want = live ? (i.y > 0 ? mix(5.6, 8.3, i.y) : mix(5.6, 2.8, -i.y)) : 0,
      turn = live ? i.x * 0.95 : 0
    if (over) {
      want = this.result === 'goal' || this.phase === 'shot' ? 3.2 : 1.6
      turn = -1.45 // away before the goal, along the line and out of the picture
      if (s.x < 20) turn *= 0.35
    } else if (live && !i.x) turn = Math.atan2(-s.z * 0.5, GOAL - s.x) // by itself towards the goal
    const v0 = s.v
    s.v = to(s.v, want, dt * (want > s.v ? 4.6 : 5))
    s.acc = (s.v - v0) / (dt || 1)
    const a0 = s.a
    s.a = to(s.a, turn, dt * (over ? 2.6 : 3))
    s.w = (s.a - a0) / (dt || 1)
    s.x += Math.cos(s.a) * s.v * dt
    s.z += Math.sin(s.a) * s.v * dt
    s.z = cl(s.z, -12.6, 12.6)
    if (over) s.x = Math.min(s.x, 24.6)
  }
  // the puck on the blade: from side to side with the sights, the faster the better it fools
  carry(dt, i) {
    const s = this.s,
      p = this.p
    this.aim = [cl(i.aim[0], -AIM.z, AIM.z), cl(i.aim[1], AIM.y0, AIM.y1)]
    const old = s.off,
      goal = s.hold || s.fire ? s.off : (this.aim[0] / AIM.z) * 0.8
    s.off = to(s.off + (goal - s.off) * Math.min(1, dt * 14), goal, 0)
    s.off = old + cl(s.off - old, -5.5 * dt, 5.5 * dt)
    const v = (s.off - old) / (dt || 1)
    this.fake += (v - this.fake) * Math.min(1, dt * 16)
    // how far one single movement has gone
    if (Math.abs(v) < 0.25 || v * this.swing < 0) this.swing = 0
    this.swing += v * dt
    // small touches from side to side while nothing else happens, and the puck drawn back for the shot
    s.tick += dt * (s.hold || s.fire ? 0 : 2 + s.v * 0.08)
    s.dr +=
      ((s.hold || s.fire ? 0 : Math.sin(s.tick * 6.2832) * 0.075 * cl(1 - Math.abs(v) * 0.6, 0, 1)) - s.dr) *
      Math.min(1, dt * 20)
    s.load = to(s.load, s.fire > 0 ? 0 : cl(s.hold / FULL, 0, 1), dt * (s.fire > 0 ? 14 : 5))
    const c = Math.cos(s.a),
      n = Math.sin(s.a),
      o = s.off + s.dr,
      f = REACH - 0.24 * Math.abs(s.off) - 0.28 * ease(s.load),
      x = s.x + c * f - n * o,
      z = s.z + n * f + c * o
    // the blade goes over the puck to push it back
    const w = v + Math.cos(s.tick * 6.2832) * 0.6 * (s.hold || s.fire ? 0 : 1)
    if (Math.abs(w) > 0.3 && w * s.side > 0 && !s.hold) {
      s.side = -Math.sign(w)
      this.say('touch', Math.min(1, 0.15 + Math.abs(v) * 0.16))
    }
    s.blade = to(s.blade, s.hold || s.fire ? -1 : s.side, dt * 22)
    if (dt) {
      p.vx = (x - p.x) / dt
      p.vz = (z - p.z) / dt
    }
    p.x = x
    p.z = z
  }
  shoot() {
    const p = this.p,
      r = this.scatter * Math.sqrt(this.rnd()),
      a = this.rnd() * 6.283185,
      z = this.aim[0] + Math.cos(a) * r,
      y = Math.max(0.02, this.aim[1] + Math.sin(a) * r),
      L = hy(GOAL - p.x, z - p.z) || 0.1,
      v = 19 + 15 * cl(this.s.hold / FULL, 0, 1),
      T = L / v
    Object.assign(p, { vx: (GOAL - p.x) / T, vz: (z - p.z) / T, vy: (y - p.y) / T + 4.905 * T, blade: false })
    this.shot = { z, y, L, v, deke: this.k.slide * z < 0 || (this.k.slid > 0 && this.was * z < 0) }
    this.s.rel = 0
    this.s.high = this.shot.y
    this.phase = 'shot'
    this.k.react = this.reaction()
    this.say('shot', v / 34)
  }
  // he sees a shot sooner when he has had time to get ready, and when it goes where the last one went
  reaction() {
    const s = this.shot,
      l = this.last
    let r = this.q.react
    if (this.s.hold > 0.3) r -= 0.035
    if (l && l.z * s.z > 0 && l.y > 0.45 === s.y > 0.45) r *= 0.5
    if (this.k.slide * s.z < 0) r += 0.16
    return r
  }
  // ---- the goalkeeper
  keep(dt) {
    const k = this.k,
      q = this.q,
      p = this.p,
      D = GOAL - p.x,
      live = this.phase === 'skate'
    k.cool -= dt
    k.slid -= dt
    k.see += (p.z - k.see) * Math.min(1, dt / q.lag)
    if (this.result) return this.rest(dt)
    const shot = this.phase === 'shot'
    if (shot && !k.knows && (k.react -= dt) <= 0) k.knows = true
    // out to cut the angle, back again with the skater
    if (live) {
      const out = cl(0.5 + (D - 2.2) * 0.3, 0.55, this.h.out)
      k.x = to(k.x, GOAL - out, dt * 2.6)
    }
    const out = GOAL - k.x
    // a quick, wide movement of the puck near the goal: he takes it for the real thing and slides
    if (live && !k.slide && k.cool < 0 && D < q.near && D > 1.2) {
      const dir = Math.sign(this.swing)
      if (Math.abs(this.fake) > q.fool * (this.last?.deke ? 1.25 : 1) && Math.abs(this.swing) > 0.55 && dir !== k.saw) {
        k.saw = dir
        // one who waits lets the first one go by
        if (!this.h.calm || (k.seen = (k.seen || 0) + 1) > 1) {
          k.bite = dir
          k.soon = q.react * 0.55
        }
      }
    }
    k.lean = to(k.lean, k.bite || k.slide * 0.7 || cl(k.vz * 0.12, -0.3, 0.3), dt * 9)
    if (live && k.bite && (k.soon -= dt) <= 0) {
      k.slide = k.bite
      k.bite = k.saw = 0
      k.go = q.lie
      this.say('bite', k.slide)
    }
    let v,
      drop = 0,
      five = mix(0.11, 0.07, q.t),
      L = q.wide,
      R = q.wide
    if (k.slide) {
      v = k.slide * 2.5
      drop = 1
      five = 0.17
      L = k.slide < 0 ? 0.86 : 0.5
      R = k.slide > 0 ? 0.86 : 0.5
      if ((k.go -= dt) <= 0) {
        this.was = k.slide
        k.slide = 0
        k.slid = 0.28
        k.cool = 1.1
      }
    } else {
      const line = k.see * (out / Math.max(1.2, D)),
        cheat = (this.h.side || 0) * cl((16 - D) / 8, 0, 1)
      v = cl((cl(line, -0.72, 0.72) + cheat - k.z) * 9, -q.push, q.push)
      if (k.slid > 0) v *= 0.15
      if (this.h.low && D < 8) {
        drop = live ? cl((8 - D) / 2.5, 0, 0.8) : 0.9
        five = 0.05
        L = R = 0.6
      }
    }
    const rest = this.last ? cl(this.last.z, -0.06, 0.06) : 0,
      high = this.last && this.last.y > 0.6 ? 0.08 : 0
    let G = [q.wide + rest, 0.42 + 0.3 * q.t + high],
      B = [rest - q.wide, 0.4 + 0.28 * q.t + high]
    if (this.h.low && drop > 0.3) {
      G = [0.5, 0.46]
      B = [-0.48, 0.44]
    }
    if (k.knows) {
      // where the puck will pass him
      const T = Math.max(0, (k.x - 0.15 - p.x) / p.vx),
        u = p.z + p.vz * T - k.z,
        y = p.y + p.vy * T - 4.905 * T * T,
        side = Math.sign(u)
      if (!k.slide) v = cl(u * 7, -q.push, q.push)
      if (y < 0.5) {
        drop = 1
        five = Math.abs(u) < 0.25 ? 0.02 : 0.11
        if (u > 0) R = cl(u + 0.06, 0.5, 0.96)
        else L = cl(-u + 0.06, 0.5, 0.96)
      } else drop = Math.max(drop, 0.25)
      if (y > 0.28) {
        if (side > 0) G = [cl(u, 0.12, 0.86), cl(y, 0.2, 1.38)]
        else B = [cl(u, -0.86, -0.12), cl(y, 0.2, 1.38)]
      }
    }
    k.vz = to(k.vz, v, dt * 17)
    k.z = cl(k.z + k.vz * dt, -1.25, 1.25)
    k.drop = to(k.drop, drop, dt * (drop > k.drop ? 5.2 : 2.4))
    k.five = to(k.five, five, dt * 1.1)
    k.legs[0] = to(k.legs[0], L, dt * q.leg)
    k.legs[1] = to(k.legs[1], R, dt * q.leg)
    for (const [h, w] of [
      [k.glove, G],
      [k.block, B]
    ]) {
      const a = w[0] - h[0],
        b = w[1] - h[1],
        l = hy(a, b),
        e = Math.min(1, ((k.knows ? q.hand : 1.6) * dt) / (l || 1))
      h[0] += a * e
      h[1] += b * e
    }
  }
  // afterwards: he stays down a moment and gets up
  rest(dt) {
    const k = this.k
    this.over = (this.over || 0) + dt
    k.vz = to(k.vz, 0, dt * 5)
    k.lean = to(k.lean, 0, dt * 2)
    k.z += k.vz * dt
    if (this.over > 0.9) {
      k.drop = to(k.drop, 0, dt * 1.3)
      for (const i of [0, 1]) k.legs[i] = to(k.legs[i], this.q.wide, dt)
    }
  }
  /** the distance from a point of his plane to the nearest part of him, and its name. Below 0: inside. */
  gap(z, y) {
    const k = this.k,
      u = z - k.z,
      d = k.drop,
      box = (x0, x1, y0, y1) => {
        const a = Math.abs(u - (x0 + x1) / 2) - (x1 - x0) / 2,
          b = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2
        return a > 0 && b > 0 ? hy(a, b) : Math.max(a, b)
      },
      pad = mix(0.84, 0.29, d),
      five = Math.max(0, k.five * (1 - (1.35 * y) / pad)), // the legs meet higher up
      foot = (e) => mix(e, e + 0.1, d),
      list = [
        ['body', box(-0.25, 0.25, mix(0.62, 0.24, d), mix(1.28, 1.02, d)) - 0.02],
        ['mask', hy(u, y - mix(1.46, 1.2, d)) - 0.13],
        ['left', box(-foot(k.legs[0]), -five, 0, pad)],
        ['right', box(five, foot(k.legs[1]), 0, pad)],
        ['glove', hy(u - k.glove[0], y - k.glove[1]) - this.q.palm],
        ['blocker', hy(u - k.block[0], (y - k.block[1]) * 0.8) - this.q.palm]
      ]
    if (!k.slide && d < 0.5) list.push(['stick', box(-0.17, 0.17, 0, 0.09)])
    return list.reduce((a, [n, v]) => (v < a[0] ? [v, n] : a), [9, ''])
  }
  // ---- the puck on its way
  fly(dt) {
    const p = this.p
    for (let n = Math.ceil(dt / 0.002), h = dt / n; n--;) {
      const ox = p.x
      if (p.held) {
        p.z = this.k.z + this.k[p.held][0]
        p.y = this.k[p.held][1]
        continue
      }
      p.x += p.vx * h
      p.z += p.vz * h
      p.y += p.vy * h
      if (p.y > 0.0135) p.vy -= 9.81 * h
      if (p.y < 0.013) {
        p.y = 0.013
        p.vy = Math.abs(p.vy) > 1 ? -p.vy * 0.3 : 0
      }
      if (p.y < 0.02) p.vx *= 1 - h * 0.25
      if (!this.result) {
        const K = this.k.x - 0.15
        if (ox < K && p.x >= K) {
          const [d, part] = this.gap(p.z, p.y)
          this.close = d
          if (d < PUCK) {
            this.end('save', part)
            continue
          }
        }
        if (ox < GOAL && p.x >= GOAL) this.line()
      } else this.after(ox, h)
    }
  }
  // over the line, on a pipe, or past
  line() {
    const p = this.p,
      z = Math.abs(p.z),
      pipe = z - POST,
      bar = p.y - BAR,
      hit = (Math.abs(pipe) < 0.07 && p.y < BAR + 0.06) || (Math.abs(bar) < 0.047 && z < POST + 0.06)
    if (hit) {
      this.iron = true
      this.say('post')
      const inside = pipe < -0.022 && bar < -0.012
      if (inside) {
        if (pipe > -0.07) p.vz *= -0.5
        else p.vy = -3
        return this.net(p.z, p.y)
      }
      p.vx *= -0.35
      p.vz = Math.sign(p.z) * (1.5 + this.rnd() * 4)
      p.vy = bar > -0.05 ? 3 : 0.5
      p.x = GOAL - 0.05
      return this.end('post')
    }
    if (z < POST && p.y < BAR) this.net(p.z, p.y)
    else this.end('wide')
  }
  net(z, y) {
    this.hole =
      this.p.blade || (this.shot?.deke && Math.abs(z) > 0.3)
        ? 'deke'
        : Math.abs(z - this.k.z) < 0.22 && y < 0.5
          ? 'five'
          : y > 0.5
            ? z > 0
              ? 'glove'
              : 'blocker'
            : z > 0
              ? 'right'
              : 'left'
    this.in = true
    this.end('goal')
  }
  // no second try: the puck is dead and only has to lie somewhere sensible
  after(ox, h) {
    const p = this.p
    if (this.in) {
      const deep = 0.95 - 0.38 * cl(p.y, 0, 1.2)
      if (p.x > GOAL + deep) {
        if (!this.mesh) {
          this.mesh = { z: p.z, y: p.y, v: Math.min(1, Math.abs(p.vx) / 32) }
          this.say('net', this.mesh.v)
        }
        p.x = GOAL + deep
        p.vx *= -0.08
        p.vz *= 0.2
      }
      const wide = 0.87 - 0.1 * cl((p.x - GOAL) / 0.9, 0, 1) // the net is narrower at the back
      if (Math.abs(p.z) > wide) {
        p.z = Math.sign(p.z) * wide
        p.vz *= -0.1
      }
      p.y = Math.min(p.y, 1.14)
      if (p.x < GOAL + 0.12 && p.vx < 0) p.vx = 0
      return
    }
    if (ox < GOAL + 1.1 && p.x > GOAL - 0.06 && p.y < BAR && Math.abs(p.z) < POST && p.vx < 0) p.vx *= -0.2
    if (Math.abs(p.x) > 29.8) {
      if (Math.abs(p.vx) > 3) this.say('board', Math.abs(p.vx) / 30)
      p.x = Math.sign(p.x) * 29.8
      p.vx *= -0.3
    }
    if (Math.abs(p.z) > 13.8) {
      p.z = Math.sign(p.z) * 13.8
      p.vz *= -0.4
    }
  }
  end(result, part) {
    if (this.result) return
    const p = this.p,
      k = this.k
    this.result = result
    this.part = part
    if (result === 'save' && !p.blade) this.miss = PUCK - this.close
    else if (result === 'post' || (result === 'wide' && !p.blade))
      this.miss = Math.max(Math.abs(p.z) - POST, p.y - BAR, 0) + PUCK
    this.phase = 'over'
    this.s.fire = 0
    if (result === 'save') {
      if (part === 'glove') p.held = 'glove'
      else {
        p.x = Math.min(p.x, k.x - 0.2)
        p.vx = part === 'poke' ? -5 : -Math.abs(p.vx) * 0.12 - 1
        p.vz = (Math.sign(p.z - k.z) || 1) * (2 + this.rnd() * 4)
        p.vy = part === 'poke' ? 0 : Math.abs(p.vy) * 0.3 + this.rnd() * 1.4
      }
      if (part === 'poke') this.s.act = ''
    } else if (result === 'time') {
      p.vx = 2
      p.vz = 0
    }
    p.blade = false
    this.say(result, part)
  }
  // the legs of the skater and the movement of his shot
  stride(dt) {
    const s = this.s,
      push = s.acc > 0.4 || (s.v > 5 && this.phase === 'skate' && !s.hold)
    s.push += ((push ? 1 : 0) - s.push) * Math.min(1, dt * 4)
    s.ph += dt * (0.62 + 0.55 * cl(s.acc / 3.5, 0, 1) + s.v * 0.018) * (s.v > 0.25 ? 1 : 0)
    s.ph -= Math.floor(s.ph)
    if (s.rel >= 0) s.rel += dt
    if (this.phase !== 'skate') s.load = to(s.load, 0, dt * 16)
    if (s.act && (this.phase !== 'skate' || s.fire > 0)) {
      s.at += dt
      if (s.at > 0.7) s.act = ''
    }
    if (this.result === 'goal' && this.over > 0.35) s.joy = 1
  }
  /** how close it gets: metres between the puck and the nearest part of him or the nearest pipe, foreseen. 9: nothing near */
  get tight() {
    const p = this.p,
      left = this.k.x - 0.15 - p.x
    if (this.phase !== 'shot') return this.result ? 9 : Math.abs(this.close ?? 9)
    const at = (x) => {
      const T = (x - p.x) / p.vx
      return [p.z + p.vz * T, Math.max(0.013, p.y + p.vy * T - 4.905 * T * T)]
    }
    let d = 9
    if (left > 0 && left < 3.2) d = Math.abs(this.gap(...at(this.k.x - 0.15))[0] - PUCK)
    if (GOAL - p.x < 3.5) {
      const [z, y] = at(GOAL)
      if (y < BAR + 0.1) d = Math.min(d, Math.abs(Math.abs(z) - POST))
      if (Math.abs(z) < POST + 0.1) d = Math.min(d, Math.abs(y - BAR))
    }
    return d
  }
  /** metres that were missing for a goal, 9 when that says nothing */
  get short() {
    const p = this.miss
    if (!this.result || this.result === 'goal' || !p) return 9
    return Math.max(0.005, p)
  }
  /** what he will remember of this shot */
  get memory() {
    return { z: this.shot?.z ?? this.p.z, y: this.shot?.y ?? 0, deke: this.hole === 'deke' }
  }
}

/** the longest row of goals without a miss */
export const streak = (r) =>
  r.reduce(([b, c], q) => ((c = q.result === 'goal' ? c + 1 : 0), [Math.max(b, c), c]), [0, 0])[0]
/** is there a shot after these? Five for everybody. From three goals on it goes on for as long as one scores. */
export const goesOn = (r) =>
  r.length < 5 || (r.filter((q) => q.result === 'goal').length >= 3 && (r.length === 5 || r.at(-1).result === 'goal'))
/** the end of the contest: r is the list of { result, hole, iron, habit, short }. lines are words for game.js to say: [name, numbers].
 *  The last one tells what would have given more: the shot that missed by the least, or how one of them could have gone in. */
export function judge(r) {
  const goals = r.filter((q) => q.result === 'goal').length,
    stars = goals >= 4 ? 3 : goals === 3 ? 2 : goals ? 1 : 0,
    lost = r.map((q, i) => ({ ...q, i: i + 1 })).filter((q) => q.result !== 'goal'),
    near = lost.filter((q) => q.short < 0.12).sort((a, b) => a.short - b.short)[0],
    lines = [['goals', goals, r.length]]
  if (near) lines.push(['near', near.i, Math.max(1, Math.round(near.short * 100))])
  else if (lost[0]?.habit) lines.push(['tip', lost[0].i, lost[0].habit])
  return { goals, stars, run: streak(r), lines }
}
