import { Matrix4 } from 'three'
import { Sway } from './rules.js'

// The passengers. They are people of the city (people3d.js draws them, with clothes for the season): here they get their way and their seat.
// Outside they walk from point to point in the town. On board they live in the axes of the bus (x right, y up, z to the back, metres),
// lean with its movement, and are drawn by put(): without shadows, as the bus itself throws one.
const WAIT = ['wait', 'pocket', 'text', 'wait', 'fold'],
  HIP = 0.6,
  ARMS = { f: 456, m: 1065 }, // the line of the animation in which the right hand holds something before the chest (people3d.js)
  LEFT = 14, // numbers of bones: left hand, right hand, chest, neck
  RIGHT = 33,
  BACK = 8,
  NECK = 9
export const FLOOR = 0.36
// where one can sit: x, z of the seat, height of the floor under it in the model seen from outside
const SEATS = [
    [0.55, -2.63, 0],
    [-0.97, -1.83, 0],
    [0.97, -1.83, 0],
    [-0.55, -2.63, 0],
    [0.97, -2.63, 0],
    [-0.97, -2.63, 0],
    [-0.55, 0.27, 0],
    [0.55, 1.07, 0],
    [-0.97, 1.07, 0],
    [0.97, 1.87, 0.28],
    [-0.55, 1.87, 0.28]
  ],
  // and stand with a hand on a pole, looking ahead
  POLES = [
    [-0.38, -1.4],
    [0.38, 0.6],
    [-0.38, 0.9],
    [0.38, 2.4]
  ]
// jackets that do not stand a look from one metre, and skirts that are not made for running
const STIFF = /^(f05|fb2|fb3)$/,
  SKIRT = /^(f02|f11|f15)$/
const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI,
  soft = (r, dt) => 1 - Math.exp(-r * dt)
const A = new Matrix4(),
  B = new Matrix4(),
  C = new Matrix4(),
  D = new Matrix4()

export class Riders {
  constructor(folk, W) {
    this.folk = folk
    this.W = W
    this.l = []
    this.B = new Matrix4() // the bus
    this.look = null // [x, z] on board that everybody looks at
    this.glad = 0
    this.beat = 0 // of the guitar
    this.t = 0
  }
  /** o: { old } somebody grey who takes her time. prop: what one carries */
  add(x, y, z, a, o = {}) {
    const c = {
      x,
      y,
      z,
      a,
      clip: o.old || o.prop === 'cane' ? 'wait' : WAIT[this.l.length % WAIT.length],
      ph0: -0.01 - (this.l.length % 7) * 0.13,
      still: true,
      free: true,
      up: true, // may appear while one looks: it comes out of the bus
      path: [],
      old_: !!o.old,
      prop: o.prop || '',
      who: o,
      fast: 1,
      head: [0, 0],
      seed: Math.random()
    }
    if (c.prop && c.prop !== 'guitar' && c.prop !== 'scarf') c.clip = 'wait'
    const F = this.folk()
    if (F?.on && F.still) {
      // somebody grown up, and grey where that is wanted
      for (let i = 0; i < 60; i++) {
        F.look(c, this.l)
        if (c.kid || STIFF.test(c.av?.name) || (o.kind === 'runner' && (c.old > 1 || SKIRT.test(c.av?.name)))) continue
        if (!o.old || c.old > 1) break
      }
      F.still.push(c)
      F.act.push(c)
    }
    const f = c.av?.f
    c.hz = (f ? 196 : 112) * (c.old > 1 ? 0.92 : 1) * (0.9 + c.seed * 0.22)
    this.l.push(c)
    return c
  }
  /** points: [[x, y, z], …] in the town, or [[x, z], …] on board; then: called at the end */
  go(c, points, then, clip = '') {
    c.path = points
    c.then = then
    c.clip = clip || (c.old_ ? 'stroll' : 'walk2')
    c.sit = false
    c.fast = 1
  }
  out(c) {
    const F = this.folk()
    for (const l of [F?.still, F?.act]) {
      const i = l ? l.indexOf(c) : -1
      if (i >= 0) l.splice(i, 1)
    }
  }
  remove(c) {
    this.out(c)
    const i = this.l.indexOf(c)
    if (i >= 0) this.l.splice(i, 1)
  }
  clear() {
    for (const c of [...this.l]) this.remove(c)
    this.look = null
    this.glad = this.beat = 0
  }
  get aboard() {
    return this.l.filter((c) => c.on)
  }
  // ---- on board and off
  /** c stands in the bus now, x z in its axes */
  enter(c, x, z, a) {
    this.out(c)
    c.on = true
    c.b = { x, z, a }
    c.sway = new Sway(true, c.seed)
    c.L = new Float32Array(16)
    const w = c.w4?.[1]
    if (w) {
      // umbrellas are shut at the door
      w[0] &= ~(512 | (1 << 19) | (1 << 20) | (1 << 21))
      c.items = (w[0] & 0x79fe00) !== 0
      if (c.prop !== 'bouquet' && !c.load && !(w[0] & 32768)) c.e_[1][2] &= ~1024
    }
  }
  leave(c, x, y, z, a) {
    c.on = false
    Object.assign(c, { x, y, z, a })
    c.e_ && (c.e_[1][3] = 0)
    const F = this.folk()
    F?.still?.push(c)
    F?.act?.push(c)
  }
  /** a free seat or pole for c */
  place(c, stands) {
    const taken = this.l.map((q) => q.spot)
    let list = stands ? POLES : SEATS
    if (c.old_) list = SEATS.slice(0, 1)
    c.spot = list.find((s) => !taken.includes(s)) || SEATS.find((s) => !taken.includes(s)) || SEATS[10]
    c.stands = POLES.includes(c.spot)
    return this.feet(c)
  }
  feet(c) {
    if (!c.stands) return c.spot
    // who carries a cake needs room, and is seen in the mirror from there
    if (c.who?.place === 'arms' && c.spot === POLES[0]) return [-0.28, -1.15]
    // the hand of the pose is 17 cm to the side and 34 cm ahead of the feet
    return [c.spot[0] - 0.17, c.spot[1] + 0.34]
  }
  /** walks to its place and stays there */
  settle(c, stands, then) {
    const [x, z] = this.place(c, stands),
      aisle = c.stands ? x : Math.sign(x) * 0.12
    this.go(
      c,
      [[0.3, -4.35], [aisle, Math.min(z - 0.1, -3.6)], ...(c.stands ? [] : [[aisle, z - 0.16]]), [x, z]],
      () => {
        this.sit(c)
        then?.()
      }
    )
  }
  sit(c) {
    c.path = []
    c.sit = !c.stands
    c.b.to = 0
    c.clip = c.stands ? (this.full(c) ? 'wait' : 'hold') : 'sit'
    c.sway = new Sway(c.stands, c.seed)
  }
  /** after a fall: back to where he was, or to any free place */
  back(c) {
    if (!c.spot) return this.settle(c, true)
    const [x, z] = this.feet(c)
    this.go(c, [...(c.stands ? [] : [[Math.sign(x) * 0.12, z - 0.16]]), [x, z]], () => this.sit(c))
  }
  /** does he hold something before his chest? */
  full(c) {
    return !!c.load?.t && c.load.t.held === c
  }
  seat(c, stands) {
    const [x, z] = this.place(c, stands)
    this.enter(c, x, z, 0)
    this.sit(c)
    c.b.x = x
    c.b.z = z
  }

  update(dt, ahead = 0, right = 0) {
    const F = this.folk()
    this.t += dt
    this.glad = Math.max(0, this.glad - dt)
    for (const c of [...this.l]) {
      if (c.rag) continue // he falls or gets up: mayhem.js
      if (c.on) {
        c.sway.step(dt, ahead, right)
        this.head(c, dt, Math.hypot(ahead, right))
      }
      const q = c.on ? c.b : c
      if (q.to !== undefined) q.a += wrap(q.to - q.a) * soft(7, dt)
      if (!c.path.length) continue
      // in the queue to the door one keeps a step behind the one ahead
      const o = c.on && c.behind?.on ? Math.hypot(c.behind.b.x - q.x, c.behind.b.z - q.z) : 9
      c.held = o < (c.held ? 0.85 : 0.7)
      if (c.held) {
        c.clip = 'wait'
        continue
      }
      if (c.clip === 'wait') c.clip = c.old_ ? 'stroll' : 'walk2'
      const k = F?.clip?.[c.av?.g]?.[c.clip]
      // the legs keep to the real pace
      if (k && c.fast !== 1) c.ph0 += ((c.fast - 1) * dt) / (k.dur * 7)
      let step = (k?.speed || 1.25) * (c.s || 1) * c.fast * dt
      q.to = undefined
      while (step > 0 && c.path.length) {
        const p = c.path[0],
          x = p[0],
          z = c.on ? p[1] : p[2],
          y = c.on ? 0 : p[1],
          dx = x - q.x,
          dz = z - q.z,
          d = Math.hypot(dx, dz)
        if (d > 0.02) q.a += wrap(Math.atan2(-dx, -dz) - q.a) * soft(9, dt)
        if (d <= step) {
          q.x = x
          q.z = z
          if (!c.on) q.y = y ?? this.W.ground(x, z, q.y + 0.5)
          step -= d
          c.path.shift()
        } else {
          q.x += (dx / d) * step
          q.z += (dz / d) * step
          // steps up to the floor of the bus are climbed, the street is followed
          if (!c.on) q.y = y === undefined ? this.W.ground(q.x, q.z, q.y + 0.5) : q.y + ((y - q.y) * step) / d
          step = 0
        }
      }
      if (!c.path.length) {
        c.clip = 'wait'
        const f = c.then
        c.then = null
        f?.(c)
      }
    }
  }
  // where somebody on board looks: at what all look at, at a neighbour, out of the window. Who sleeps nods lower and lower, a jolt wakes him
  head(c, dt, force) {
    let y = 0,
      x = 0.04
    if (force > 3.2) c.awake = 3
    c.awake = Math.max(0, (c.awake || 0) - dt)
    if (this.look && Math.hypot(this.look[0] - c.b.x, this.look[1] - c.b.z) > 0.5) {
      const dx = this.look[0] - c.b.x,
        dz = this.look[1] - c.b.z
      y = wrap(Math.atan2(-dx, -dz) - c.b.a)
      y = Math.abs(y) > 2.5 ? Math.sign(c.b.x || 1) * 1.1 : Math.max(-1.15, Math.min(1.15, y))
    } else if (c.who.asleep && !c.awake) {
      x = 0.42 + 0.14 * Math.sin(this.t * 1.1) + 0.05 * Math.sin(this.t * 7.3) * Math.min(1, force)
      y = 0.25
    } else if (!c.path.length) {
      if ((c.turn = (c.turn ?? c.seed * 4) - dt) < 0) {
        c.turn = 1.6 + Math.random() * 4
        const q = Math.random()
        c.aim =
          q < 0.4
            ? [0, 0.05]
            : q < 0.75
              ? [-Math.sign(c.b.x || 1) * (0.5 + 0.5 * Math.random()), 0.03]
              : [Math.sign(c.b.x || 1) * 0.7, 0.1]
      }
      ;[y, x] = c.aim || [0, 0.05]
      if (c.talks > 0) x += 0.05 * Math.sin(this.t * 6.1)
    }
    if (c.pants > 0) {
      // out of breath: the whole body goes up and down with it
      c.pants -= dt
      c.sway.vp += Math.sin(this.t * 11) * 5.5 * dt * Math.min(1, c.pants)
      x += 0.06 + 0.05 * Math.sin(this.t * 11)
    }
    if (this.glad && Math.sin(this.t * 5 + c.seed * 9) > 0) x += 0.13
    else if (this.beat && !c.who.asleep) x += 0.07 * Math.max(0, Math.sin(this.beat + c.seed * 0.6))
    c.talks = Math.max(0, (c.talks || 0) - dt)
    c.head[0] += (y - c.head[0]) * soft(5, dt)
    c.head[1] += (x - c.head[1]) * soft(c.awake > 2.7 ? 14 : 4, dt)
  }
  /** flags that the clothes of the season would take away, and the hand of somebody who holds a thing before the chest */
  dress(c) {
    const up = c.prop === 'bouquet' || (this.full(c) && !c.sit)
    if (c.e_ && up !== !!(c.e_[1][2] & 1024) && !(c.w4?.[1][0] & 32768))
      c.e_[1][2] = up ? c.e_[1][2] | 1024 : c.e_[1][2] & ~1024
  }
  /** poses of everybody on board: c.L in the axes of the bus, c.m in the town. outside: one sees the model of the bus and its higher floors */
  pose(time, force, outside) {
    const F = this.folk()
    if (!F?.on) return
    for (const c of this.l) {
      if (!c.av) continue
      this.dress(c)
      if (!c.on || c.rag) continue
      const K = F.clip[c.av.g],
        b = c.b,
        grab = c.sit && (this.full(c) || (force > 2.4 ? (c.grab = time + 0.8) : c.grab) > time)
      // hands go to the rail in front when it gets rough; the cake is held with both hands all the way
      const k = (grab && K.wheel) || K[c.clip] || K.idle
      F.frame(c, k, time / k.dur + c.ph0 * 7)
      const s = c.s,
        h = c.sit ? HIP : 0,
        y = FLOOR + (c.sit && outside ? c.spot[2] : 0)
      A.makeTranslation(b.x, y + h, b.z)
        .multiply(B.makeRotationX(-c.sway.p))
        .multiply(B.makeRotationZ(-c.sway.r))
        .multiply(B.makeRotationY(b.a + Math.PI))
        .multiply(B.makeScale(c.w, s, c.w))
        .multiply(B.makeTranslation(0, -h, 0))
      c.L.set(A.elements)
      c.m.set(B.multiplyMatrices(this.B, A).elements)
      const e = c.e_[5]
      c.e_[1][3] = 0.9 // lit as inside
      // the head keeps itself upright against the swing of the body
      const hy = Math.round(c.head[0] * 1000),
        hx = Math.round((c.head[1] - c.sway.p * 0.5) * 1000)
      e[0] = hy + 0.2 * Math.sign(c.head[0])
      e[1] = hx + 0.03
      if (c.t2) {
        c.t2[0] = c.head[0]
        c.t2[1] = c.head[1]
      }
      const sm = this.glad || c.smile ? 7 : Math.min(7, (c.sm ?? 2) + 1),
        open = c.talks > 0 ? Math.max(0, Math.sin(time * 17) * 0.5 + Math.sin(time * 9.1) * 0.5) : 0
      e[2] = (c.pt || 0) + 32 * Math.round(15 * open) + 512 * sm + 4096 * (force > 2.6 ? 6 : 3)
    }
  }
  /** hands everybody on board to the pools of people3d.js, which draw in this same picture */
  put(eye) {
    const F = this.folk()
    if (!F?.on) return
    for (const c of this.l) {
      if (!(c.on || c.rag) || !c.av) continue
      const d = Math.hypot(c.m[12] - eye.x, c.m[13] + 1 - eye.y, c.m[14] - eye.z)
      c.l = d < 6 ? 0 : d < 20 ? 1 : 2
      c.dd_ = d
      c.av.P[c.l].vis.push(c.D)
      if (c.rag?.out) c.av.P[2].shd.push(c.D)
    }
  }
  /** the matrix of a part of the body in the space of its figure: 'left', 'right' (the grip of a hand), 'back', 'neck'.
   * Read from the same picture of movements that the graphics card uses */
  bone(c, part, point, M) {
    const F = this.folk(),
      w = F.an.width * 4,
      H = F.half,
      un = F.un_,
      read = (row, b, m) => {
        const o = row * w + b * 12,
          v = (i) => un(H[o + i])
        return m.set(v(0), v(1), v(2), v(3), v(4), v(5), v(6), v(7), v(8), v(9), v(10), v(11), 0, 0, 0, 1)
      },
      row = Math.round(c.e_[0][0]),
      bone = part === 'left' ? LEFT : part === 'right' ? RIGHT : part === 'neck' ? NECK : BACK
    if (part === 'right' && c.e_[1][2] & 1024) {
      const arm = ARMS[c.av.g]
      read(row, BACK, M)
        .multiply(read(arm, BACK, C).invert())
        .multiply(read(arm, RIGHT, D))
    } else read(row, bone, M)
    return M.multiply(C.makeTranslation(point[0], point[1], point[2]))
  }
}
