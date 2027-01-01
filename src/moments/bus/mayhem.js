import { Matrix4, Quaternion, Vector3 } from 'three'
import { DIM } from '../../wear.js'
import { Bill, PLACES, THINGS, WATER, WINDOW } from './cargo.js'
import { World } from './physics.js'
import { bone, Rag, skeleton } from './rag.js'
import { FLOOR } from './riders.js'
import { BOXES, FRONT, REAR, Saloon, SIDE, Street } from './saloon.js'
import { Stuff } from './stuff.js'

// What bad driving does to a bus: whatever is not held slides, falls, breaks and smears, whoever does not hold on falls too, and
// what is fast enough goes out through a window. Nobody is ever hurt: they sit up, say something and get up again.
// The world of the saloon is reckoned in the axes of the bus (physics.js, saloon.js); what is outside moves over to the street.
// game.js drives it: step() in every picture, pose() and draw() before the picture is made, and hooks for what is said and shown.
const PULL = 1.3, // things feel a little more than the real braking: a keyboard drives softer than a foot
  GRIP = { walk: 3.9, full: 4.5, stand: 5.4, sit: 8.4 }, // m/s² that somebody can hold against
  COLORS = [0xd8232e, 0x2f6fd0, 0xf2c230, 0x36a35a, 0xe06aa8],
  BODY = [
    // what others bump into while somebody stands or sits: bone, height over it, radius
    ['Head', 0.08, 0.105],
    ['Spine2', 0.05, 0.145],
    ['Pelvis', 0, 0.14],
    ['L_Calf', 0, 0.07],
    ['R_Calf', 0, 0.07],
    ['L_Foot', 0, 0.06],
    ['R_Foot', 0, 0.06]
  ],
  SMALL = new Set(['grain', 'crumb', 'shell', 'drop', 'berry']),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  rnd = (a = 1) => (Math.random() * 2 - 1) * a
const A = new Matrix4(),
  B = new Matrix4(),
  C = new Matrix4(),
  H = new Matrix4(),
  p = new Vector3(),
  q = new Quaternion()

export class Mayhem {
  /** on: { fall(c), flown(c), landed(c), broke(c, kind), saved(c), window(w, c), face(c), cost(entry, price), sound(name, …), kick(v) } */
  constructor(ctx, riders, on) {
    Object.assign(this, { ctx, riders, on })
    this.saloon = new Saloon()
    this.world = new World(this.saloon, 1500)
    this.o = [0, 0, 0] // the zero point of the street: numbers near zero are exact
    this.street = new Street((x, z, y) => this.ground(x, z, y))
    this.out = new World(this.street, 600)
    this.stuff = new Stuff(ctx.scene)
    this.M = new Matrix4()
    this.reset()
  }
  ground(x, z, y) {
    return this.ctx.W.ground(x + this.o[0], z + this.o[2], y + this.o[1] + 0.6) - this.o[1]
  }
  get folk() {
    return this.riders.folk()
  }
  reset() {
    this.things = []
    this.loads = [] // what came on board today
    this.rags = []
    this.men = new Map() // passenger → his balls while he is not falling
    this.bill = new Bill()
    this.v = this.w = this.ax = this.az = 0
    this.f = 0 // what everybody feels now, m/s²
    this.push = [0, 0, 0]
    this.lines = []
    this.falls = this.flown = this.broken = 0
    this.wild = 0 // how much is going on, fades
  }
  clear() {
    for (const r of this.rags) r.c.rag = null
    this.world.clear()
    this.out.clear()
    this.saloon.mend()
    this.stuff.clear()
    this.reset()
  }
  // ---- things
  add(kind, world, o = {}) {
    const d = THINGS[kind],
      b = world.add(d.balls, {
        m: d.m,
        mu: d.mu,
        bounce: d.bounce,
        lift: d.lift,
        drag: d.drag,
        least: Math.min(0.8, d.mess ?? 0.8),
        kind: 'thing',
        ...o.body
      })
    if (!b) return null
    const t = {
      kind,
      d,
      b,
      world,
      load: o.load || null,
      color: o.color,
      wait: 0,
      strain: 0,
      full: d.full ?? 99,
      age: 0
    }
    b.data = t
    this.things.push(t)
    return t
  }
  /** c comes with what he carries */
  bring(c) {
    const kind = c.who.load
    if (!kind) return
    c.load = { kind, c, broke: false }
    this.loads.push(c.load)
    if (kind === 'balloons') {
      c.load.air = COLORS.map((color) => ({
        kind: 'balloon',
        d: THINGS.balloon,
        held: c,
        load: c.load,
        color,
        wait: 0,
        strain: 0
      }))
      this.things.push(...c.load.air)
    } else {
      c.load.t = { kind, d: THINGS[kind], held: c, load: c.load, wait: 0, strain: 0, age: 0 }
      this.things.push(c.load.t)
    }
  }
  drop(t) {
    if (t.b) t.world.remove(t.b)
    t.b = null
    const i = this.things.indexOf(t)
    if (i >= 0) this.things.splice(i, 1)
  }
  /** the place of a thing in the hands of c, in the space of his figure */
  hold(t, c, M) {
    if (c.sit) return M.makeTranslation(0, 0.875, 0.36)
    this.riders.bone(c, 'right', DIM[c.av.g].gripR, M)
    p.setFromMatrixPosition(M)
    return M.makeTranslation(
      p.x * 0.2,
      p.y - 0.05,
      p.z + (t.kind === 'cake' || t.kind === 'eggs' ? 0.1 : t.kind === 'wedding' ? 0.2 : 0.14)
    )
  }
  hand(c, M) {
    this.riders.bone(c, 'left', DIM[c.av.g].grip, M)
    return p.setFromMatrixPosition(M)
  }
  /** it is put on its place in the saloon, or on the knees of whoever sits */
  setDown(c) {
    const t = c.load?.t,
      place = PLACES[c.who.place]
    if (!t?.held || !place) return
    this.fix(t, place.at, [0, 0, 0, 1])
    this.on.sound('bump', 0.3, this.pan(place.at))
  }
  fix(t, at, q_, v) {
    const b = this.world.add(t.d.balls, {
      m: t.d.m,
      mu: t.d.mu,
      bounce: t.d.bounce,
      lift: t.d.lift,
      drag: t.d.drag,
      kind: 'thing',
      at,
      q: q_,
      v
    })
    if (!b) return
    Object.assign(t, { b, held: null, world: this.world, safe: 1 }) // one second to find its place among the others
    b.data = t
  }
  /** c takes it up again, if there is still something to take */
  collect(c) {
    const l = c.load
    if (!l) return false
    for (const t of l.air || [l.t]) {
      if (!t || !this.things.includes(t) || t.world === this.out) continue
      if (t.b) this.world.remove(t.b)
      t.b = null
      t.held = c
    }
    return !l.broke
  }
  /** c is gone, and so is what he still holds */
  gone(c) {
    for (const t of [...this.things]) if (t.held === c) this.drop(t)
    this.unbody(c)
  }
  // what c holds flies out of his hands
  release(c, v = [0, 0, 0]) {
    for (const t of [...this.things]) {
      if (t.held !== c) continue
      if (t.kind === 'balloon') {
        this.air(c, t, null)
        continue
      }
      if (!c.L?.[15]) continue
      A.fromArray(c.L).multiply(this.hold(t, c, H))
      A.decompose(p, q, new Vector3())
      this.fix(t, p.toArray(), q.toArray(), [v[0] + rnd(0.3), v[1] + 0.9, v[2] + rnd(0.3)])
    }
  }
  /** a balloon on its string at the hand of c, or a free one */
  air(c, t, hand) {
    if (!t.b) {
      const at = c.L?.[15] ? this.hand(c, H).applyMatrix4(A.fromArray(c.L)) : p.set(0, 1.5, 0)
      this.fix(
        t,
        [clamp(at.x + rnd(0.2), -0.95, 0.95), Math.min(2.3, at.y + 0.7 + Math.random() * 0.3), at.z + rnd(0.25)],
        [0, 0, 0, 1]
      )
      if (!t.b) return
      t.b.awake = true
    }
    t.b.links = hand === null ? [] : [[t.b.at[0], hand, 0.62 + 0.1 * (t.color % 5) * 0.25, 0.4, 1]]
    if (hand === null) t.held = null
  }

  // ---- people as something that others bump into
  body(c) {
    const F = this.folk,
      K = F?.on && skeleton(F, c.av.g)
    if (!K || !c.L?.[15] || !c.e_[0][0]) return // in his first picture on board he has no place yet
    let b = this.men.get(c)
    if (!b) {
      b = this.world.add(
        BODY.map(([, , r]) => [0, -50, 0, r]),
        { fixed: true, kind: 'man', data: c, mu: 0.7 }
      )
      if (!b) return
      b.fresh = true
      this.men.set(c, b)
    }
    const W = this.world,
      row = Math.round(c.e_[0][0]),
      dt = this.dt || 0.016
    A.fromArray(c.L)
    BODY.forEach(([n, up], j) => {
      const k = K.bone[n],
        i = b.at[j]
      p.copy(K.bind[k])
      p.y += up
      p.applyMatrix4(bone(F, row, k, B)).applyMatrix4(A)
      for (const [s, v, x] of [
        ['x', 'vx', p.x],
        ['y', 'vy', p.y],
        ['z', 'vz', p.z]
      ]) {
        W[v][i] = b.fresh ? 0 : clamp((x - W[s][i]) / dt, -4, 4)
        W[s][i] = W['p' + s][i] = x
      }
    })
    b.fresh = false
    W.middle(b)
  }
  unbody(c) {
    const b = this.men.get(c)
    if (b) this.world.remove(b)
    this.men.delete(c)
  }
  // ---- falling and getting up
  line() {
    const F = this.folk
    for (let i = 0; i < F.falls_; i++) if (!this.rags.some((r) => r.line === F.fallRow + i)) return F.fallRow + i
    return 0
  }
  tip(c, v = [0, 0, 0]) {
    const F = this.folk,
      line = F?.on && c.on && c.L?.[15] && !c.rag && !c.old_ && skeleton(F, c.av.g) && this.line()
    if (!line) return null
    this.release(c, v)
    this.unbody(c)
    const r = new Rag(F, c, this.world, line, v)
    if (!r.b) return null
    c.rag = r
    c.slip = 0
    c.pants = 0
    this.rags.push(r)
    this.falls++
    this.wild += 0.5
    this.on.fall(c)
    return r
  }
  /** over the sill and out */
  throw_(r, w, v) {
    if (r.thrown) return
    r.thrown = true
    const W = this.world,
      out = Math.max(3.6, v * 0.8),
      n = w.s === 0 ? [0, -1] : w.s === 2 ? [0, 1] : [w.s, 0],
      mid = r.b.c
    // the whole of him lines up with the hole
    const lift = clamp((w.y0 + w.y1) / 2 + 0.05 - mid[1], -0.2, 0.9)
    for (const i of r.b.at) {
      W.vx[i] = n[0] * out + W.vx[i] * 0.25
      W.vz[i] = n[1] * out + W.vz[i] * 0.25
      W.vy[i] = W.vy[i] * 0.3 + lift * 5 + 0.6
    }
    r.b.fly = 0.55
  }
  outside(b) {
    const [x, , z] = b.c
    return Math.abs(x) > SIDE + 0.14 || z < FRONT - 0.2 || z > REAR + 0.2
  }
  /** from the axes of the bus to those of the street, with the speed of the bus */
  toStreet(b) {
    if (!this.out.bodies.length) this.o = [this.car.x, this.car.y, this.car.z]
    const M = this.M,
      o = this.o,
      fwd = -this.v,
      sn = Math.sin(this.car.a),
      cs = Math.cos(this.car.a),
      w = this.w
    q.setFromRotationMatrix(M)
    return this.world.hand(
      b,
      this.out,
      (v) => {
        p.fromArray(v).applyMatrix4(M)
        v[0] = p.x - o[0]
        v[1] = p.y - o[1]
        v[2] = p.z - o[2]
      },
      (v, at) => {
        // turning with the bus, and then along with it
        p.set(v[0] + w * at[2], v[1], v[2] - w * at[0]).applyQuaternion(q)
        v[0] = p.x + fwd * sn
        v[1] = p.y
        v[2] = p.z + fwd * cs
      },
      q.toArray()
    )
  }
  falling(dt) {
    const F = this.folk,
      R = this.riders
    for (const r of [...this.rags]) {
      const c = r.c
      if (!R.l.includes(c)) {
        this.end(r)
        continue
      }
      r.age += dt
      if (r.up) {
        if (r.rising(dt)) this.stands(r)
        continue
      }
      r.b.fly = Math.max(0, (r.b.fly || 0) - dt)
      if (!r.out && this.outside(r.b) && this.toStreet(r.b)) {
        r.out = true
        r.W = this.out
        r.calm = 0
        r.age = 0
        c.on = false
        c.spot = null
        this.flown++
        this.wild += 2
        this.on.flown(c)
      }
      r.read()
      const v = r.speed
      r.b.brace = clamp(v * 0.7, 0.15, 1)
      r.calm = v < 0.55 && (r.out || this.f < 3) ? r.calm + dt : 0
      if ((r.calm > 0.8 && r.age > 1.3) || (r.age > 6 && (r.out || this.f < 4.5))) this.rise(r, F)
    }
  }
  rise(r, F) {
    const c = r.c,
      g = c.av.g,
      a = r.face,
      m = r.middle
    let x = m.x,
      y = FLOOR,
      z = m.z
    if (r.out) y = this.ground(x, z, m.y)
    else {
      // there is room to stand in the aisle only
      x = clamp(x, -0.24, 0.24)
      z = clamp(z, -4.25, 4.9)
    }
    const s = c.s,
      w = c.w,
      at = (r.to = new Matrix4()
        .makeTranslation(x, y, z)
        .multiply(B.makeRotationY(a + Math.PI))
        .multiply(C.makeScale(w, s, w)))
    r.end = [x, y, z, a]
    r.W.remove(r.b)
    r.rise([
      [F.poses[g].squat, at, 0.75],
      [F.clip[g].wait.row, at, 0.6]
    ])
  }
  stands(r) {
    const c = r.c,
      [x, y, z, a] = r.end
    this.end(r)
    if (r.out) {
      this.riders.leave(c, x + this.o[0], y + this.o[1], z + this.o[2], a)
      return this.on.landed(c)
    }
    Object.assign(c.b, { x, z, a })
    c.b.to = undefined
    c.tough = 3
    c.sit = false
    if (!c.path.length) this.riders.back(c)
  }
  end(r) {
    if (!r.b.gone) r.W.remove(r.b)
    r.c.rag = null
    this.rags.splice(this.rags.indexOf(r), 1)
  }

  // ---- what a knock does
  pan(at) {
    return clamp(at[0] * 0.5, -0.7, 0.7)
  }
  pay(t, e) {
    const d = t.d
    if (!d.price || t.paid) return
    t.paid = true
    this.on.cost(this.bill.add(t.kind, d.name, d.price), d.price, e)
  }
  broke(t) {
    const l = t.load
    if (!l || l.broke) return
    l.broke = true
    this.on.broke(l.c, l.kind)
  }
  paint(e, size, color, thin) {
    const r = e.b ? this.worldOf(e).r[e.i] : 0
    if (this.worldOf(e) === this.out) return
    this.stuff.splat(
      [e.x - e.nx * (r - 0.004), e.y - e.ny * (r - 0.004), e.z - e.nz * (r - 0.004)],
      [e.nx, e.ny, e.nz],
      size,
      color,
      {
        thin: color === WATER ? 0.16 : thin
      }
    )
  }
  worldOf(e) {
    return e.b.data?.world || e.b.data?.rag?.W || this.world
  }
  // somebody has it in the face
  face(c, color, size) {
    if (!c.av || (c.face_ || 0) > 2) return
    c.face_ = (c.face_ || 0) + 1
    const s = this.stuff.splat(
      [rnd(0.03), 0.075 + rnd(0.03), 0.098],
      [rnd(0.2), 0, 1],
      Math.min(0.1, size * 0.6),
      color,
      {
        on: new Matrix4()
      }
    )
    s.c = c
    this.on.face(c)
  }
  smear(t, e, size) {
    const d = t.d,
      color = t.color ?? d.goo,
      v = Math.min(e.v, 5)
    if (t.wait > 0 || t.full <= 0 || (t.b && t.world === this.out && SMALL.has(t.kind))) return
    t.wait = 0.16
    t.full--
    const s = (size || d.size || 0.1) * (0.6 + 0.16 * v) * (0.8 + Math.random() * 0.4),
      to = e.to
    if (to?.kind === 'man' || to?.kind === 'person') {
      const c = to.data,
        W = this.world
      // the head is the first ball of both
      const i = to.at[0]
      if (Math.hypot(W.x[i] - e.x, W.y[i] - e.y, W.z[i] - e.z) < 0.24) this.face(c, color, s)
    } else if (!to?.kind) this.paint(e, s, color, 0.5 + Math.min(0.6, s * 3))
    if (d.sound && !SMALL.has(t.kind)) this.on.sound(d.sound, Math.min(1, 0.25 + v * 0.2), this.pan([e.x]))
  }
  snap(t, e) {
    const d = t.d,
      W = t.world,
      b = t.b,
      v = W.speed(b),
      n = [e.nx, e.ny, e.nz]
    this.stuff.matrix(W, b, A)
    q.fromArray(b.q)
    const turn = q.toArray(),
      mid = [...b.c]
    if (d.goo && !SMALL.has(t.kind)) {
      t.wait = 0
      if (e.v) this.smear(t, e, d.size)
      // torn apart in the air or by another thing: what is in it comes down on whatever is below
      if (W === this.world && d.size && (!e.v || e.to?.kind === 'thing'))
        this.below(mid, d.size * 1.25, t.color ?? d.goo)
      this.spray(W, mid, v, n, d.goo, Math.round(4 + (d.size || 0.1) * 34))
    }
    if (t.kind === 'balloon') this.on.sound('pop', 0.9, this.pan(mid))
    else if (d.sound) this.on.sound(d.sound, Math.min(1, 0.45 + e.v * 0.12), this.pan(mid))
    this.pay(t, e)
    this.broke(t)
    this.broken++
    this.wild += 0.25
    this.drop(t)
    const many = d.into?.length || 0
    d.into?.forEach(([kind, x, y, z], i) => {
      p.set(x, y, z).applyMatrix4(A)
      const k = (i + 1) / many,
        // what the braking tears apart goes on the way it was pulled
        fx = e.v ? 0 : clamp(this.ax * 0.17, -1.8, 1.8) * k,
        fz = e.v ? 0 : clamp(this.az * 0.17, -1.8, 1.8) * k
      this.add(kind, W, {
        load: t.load,
        body: {
          at: p.toArray(),
          q: turn,
          // the higher, the further
          v: [
            v[0] * (0.8 + 0.5 * k) + fx + rnd(0.25),
            v[1] + Math.random() * 0.5,
            v[2] * (0.8 + 0.5 * k) + fz + rnd(0.25)
          ],
          spin: [rnd(2) * k + fz * 2, rnd(1), rnd(2) * k - fx * 2]
        }
      })
    })
    for (const [kind, count] of d.bits || [])
      for (let i = 0; i < count; i++) {
        const s = 0.6 + e.v * 0.45
        this.add(kind, W, {
          load: t.load,
          body: {
            at: [mid[0] + rnd(0.05) + n[0] * 0.03, mid[1] + rnd(0.04) + 0.03, mid[2] + rnd(0.05) + n[2] * 0.03],
            q: q.set(rnd(), rnd(), rnd(), rnd()).normalize().toArray(),
            v: [
              v[0] * 0.4 + n[0] * s * 0.5 + rnd(s),
              v[1] * 0.3 + n[1] * s * 0.5 + Math.random() * s,
              v[2] * 0.4 + n[2] * s * 0.5 + rnd(s)
            ]
          }
        })
      }
  }
  /** a splat on the floor or the seat under this place */
  below([x, y, z], size, color) {
    if (Math.abs(x) > SIDE || z < FRONT || z > REAR) return
    let top = FLOOR
    for (const [x0, x1, , y1, z0, z1] of BOXES)
      if (x > x0 && x < x1 && z > z0 && z < z1 && y1 < y + 0.05) top = Math.max(top, y1)
    this.stuff.splat([x, top + 0.004, z], [0, 1, 0], size * (0.85 + Math.random() * 0.3), color, { thin: 0.9 })
  }
  // drops that fly and make a spot where they land
  spray(W, at, v, n, color, count) {
    for (let i = 0; i < count; i++)
      this.add('drop', W, {
        color,
        body: {
          at: [at[0] + rnd(0.06), at[1] + rnd(0.05) + 0.04, at[2] + rnd(0.06)],
          v: [
            v[0] * 0.6 + n[0] * 0.8 + rnd(1.5),
            v[1] * 0.4 + 0.6 + Math.random() * 1.6,
            v[2] * 0.6 + n[2] * 0.8 + rnd(1.5)
          ]
        }
      })
  }
  glass(w, e, mass) {
    if (w.open) return
    w.hurt += (0.5 * mass * e.v * e.v) / w.hold
    if (w.hurt < 0.14) return (w.hurt = 0)
    const c = e.b.kind === 'person' ? e.b.data : null
    if (w.hurt < 1) {
      this.stuff.glass(w)
      return this.on.sound('crack', 0.7, this.pan([e.x]))
    }
    w.open = true
    this.stuff.glass(w)
    this.wild += 1.5
    this.on.cost(this.bill.add('window', WINDOW.name, WINDOW.price), WINDOW.price, e)
    this.on.window(w, c)
    for (let i = 0; i < 46; i++) {
      const u = w.a + Math.random() * (w.b - w.a),
        y = w.y0 + Math.random() * (w.y1 - w.y0),
        at = w.s === 1 || w.s === -1 ? [w.s * 1.13, y, u] : [u, y, w.s ? REAR - 0.05 : FRONT + 0.05]
      this.add('grain', this.world, {
        body: {
          at,
          v: [-e.nx * 1.5 + rnd(1.2), Math.random() * 1.2, -e.nz * 1.5 + rnd(1.2)],
          q: [rnd(), rnd(), rnd(), 1]
        }
      })
    }
    if (c?.rag) this.throw_(c.rag, w, e.v)
    else this.world.push(e.b, -e.nx * e.v * 0.9, 0.6, -e.nz * e.v * 0.9)
  }
  knocks(W) {
    for (const e of [...W.out]) {
      const b = e.b
      if (b.gone) continue
      if (e.to?.hold) this.glass(e.to, e, b.kind === 'person' ? 30 : b.m)
      if (b.kind === 'person') {
        if (e.v > 1.7) this.on.sound('bump', Math.min(1, e.v * 0.17), this.pan([e.x]))
        if (e.to?.kind === 'man' && e.v > 1.5) e.to.data.slip = (e.to.data.slip || 0) + e.v * 0.12
        continue
      }
      const t = b.data
      if (!t?.d) continue
      const soft = e.to === 'seat' ? 0.72 : e.to?.kind === 'man' || e.to?.kind === 'person' ? 0.75 : 1,
        v = e.v * soft,
        d = t.d
      // a pot that comes flying knocks somebody over; a bag that stands there does not
      if (e.to?.kind === 'man' && b.m > 3 && e.v > 2.4 && this.f > 2.6)
        e.to.data.slip = (e.to.data.slip || 0) + e.v * 0.1
      if (t.kind === 'balloon') {
        if (!(t.safe > 0) && ((v > d.snap && this.f > 2.4) || e.to?.data?.d?.sharp)) this.snap(t, e)
      } else if (d.gone) {
        this.smear(t, e)
        this.drop(t)
      } else if (d.snap && v > d.snap) this.snap(t, e)
      else if (d.mess !== undefined && v > d.mess) {
        this.smear(t, e)
        if (d.price) {
          this.pay(t, e)
          this.broke(t)
        }
        if (d.once) t.full = 0
        // a pot that hits something slops over
        if (t.kind === 'pot' && v > 1 && t.full > 0) {
          this.stuff.matrix(W, b, A)
          p.set(0, 0.22, 0).applyMatrix4(A)
          const s = W.speed(b)
          this.spray(W, p.toArray(), [s[0], 1.2, s[2]], [0, 0.6, 0], d.goo, Math.min(14, Math.round(v * 4)))
          t.full -= 2
        }
      } else if (d.sound && !t.quiet && v > 0.9 && d.sound !== 'splat') {
        t.quiet = 0.12
        this.on.sound(d.sound === 'smash' ? 'clink' : d.sound, Math.min(0.7, v * 0.16), this.pan([e.x]))
      }
    }
  }

  // ---- once per picture
  /** the bus got a blow: a change of its speed in its own axes, m/s */
  blow(x, y, z) {
    this.push[0] += x
    this.push[1] += y
    this.push[2] += z
  }
  step(dt, v, rate, car, M) {
    if (!(dt > 0)) return
    this.dt = dt
    this.car = car
    this.M.copy(M)
    const dv = clamp(v - this.v, -14, 14),
      dw = clamp((rate - this.w) / dt, -5, 5),
      P = this.push,
      ax = (v * rate + P[0] / dt) * PULL - 9.81 * Math.sin(car.r || 0),
      az = (dv / dt + P[2] / dt) * PULL + 9.81 * Math.sin(car.p || 0)
    this.v = v
    this.w = rate
    this.ax = ax
    this.az = az
    this.f += (Math.hypot(ax, az) - this.f) * (1 - Math.exp(-dt / 0.07))
    const lift = P[1]
    P[0] = P[1] = P[2] = 0
    this.wild = Math.max(0, this.wild - dt * 0.55)
    // who cannot hold on any longer?
    for (const c of this.riders.l) {
      if (!c.on || !c.av || c.rag) {
        if (this.men.has(c)) this.unbody(c)
        continue
      }
      c.tough = Math.max(0, (c.tough || 0) - dt)
      const can =
        (c.sit ? GRIP.sit : c.path.length ? GRIP.walk : this.riders.full(c) ? GRIP.full : GRIP.stand) *
        (0.9 + c.seed * 0.25) *
        (c.tough ? 1.5 : 1)
      c.slip = this.f > can ? (c.slip || 0) + (this.f / can - 1) * dt * 7 : Math.max(0, (c.slip || 0) - dt * 0.7)
      if (
        c.slip > 0.4 &&
        this.tip(
          c,
          [ax * 0.03, 0.2, az * 0.03].map((k) => clamp(k, -2, 2))
        )
      )
        continue
      // what lies on the knees is held with two hands only
      if (c.load?.t?.held === c && this.f > 4.6) {
        c.load.lose = (c.load.lose || 0) + dt * (this.f / 4.6)
        if (c.load.lose > 0.5) this.release(c, [clamp(ax * 0.06, -1.5, 1.5), 0.6, clamp(az * 0.06, -1.5, 1.5)])
      } else if (c.load) c.load.lose = 0
      this.body(c)
      const air = c.load?.air
      if (air && this.men.has(c)) {
        const hand = (c.load.hand ||= this.world.add([[0, 1, 0, 0.02]], { fixed: true, kind: 'hand' }))
        this.hand(c, H).applyMatrix4(A.fromArray(c.L))
        const i = hand.at[0],
          W = this.world
        W.x[i] = W.px[i] = p.x
        W.y[i] = W.py[i] = p.y
        W.z[i] = W.pz[i] = p.z
        hand.c = [p.x, p.y, p.z]
        for (const t of air) if (t.held === c && !t.b && this.things.includes(t)) this.air(c, t, i)
      }
    }
    for (const t of [...this.things]) {
      if (t.held && !this.riders.l.includes(t.held)) {
        this.drop(t)
        continue
      }
      t.wait -= dt
      t.age = (t.age || 0) + dt
      if (t.safe > 0) t.safe -= dt
      if (t.quiet) t.quiet = Math.max(0, t.quiet - dt)
      const b = t.b
      if (!b) continue
      if (lift && t.world === this.world) this.world.push(b, 0, lift * (0.6 + Math.random() * 0.6), 0)
      // stacks give way before anything touches them
      if (t.d.pull && t.world === this.world) {
        t.strain = this.f > t.d.pull ? t.strain + dt * (this.f / t.d.pull) : 0
        if (t.strain > 0.28 + (b.at[0] % 5) * 0.03) {
          this.snap(t, { v: 0, nx: 0, ny: 1, nz: 0, x: b.c[0], y: b.c[1], z: b.c[2], b, i: b.at[0] })
          continue
        }
      }
      if (t.world === this.world) {
        if (this.outside(b)) {
          if (SMALL.has(t.kind) && Math.random() < 0.6) this.drop(t)
          else this.toStreet(b) && (t.world = this.out)
        } else if (t.kind === 'pot') this.pour(t, dt)
        else if (t.kind === 'reijo') this.flop(t, dt)
      } else if (t.age > 40 || Math.hypot(b.c[0] + this.o[0] - car.x, b.c[2] + this.o[2] - car.z) > 90) this.drop(t)
    }
    this.world.step(dt, { ax, ay: -9.81, az, w: rate, dw })
    this.knocks(this.world)
    if (this.out.bodies.length) {
      const o = this.o
      this.street.bus = { x: car.x - o[0], y: car.y - o[1], z: car.z - o[2], s: Math.sin(car.a), c: Math.cos(car.a) }
      for (const b of this.out.bodies) this.walls(b)
      this.out.step(dt, { ax: 0, ay: -9.81, az: 0 })
      this.knocks(this.out)
    }
    this.falling(dt)
    this.stuff.flow(dt)
  }
  // houses and posts beside the street
  walls(b) {
    const [x, y, z] = b.c,
      o = this.o,
      { W, solids } = this.ctx
    if (b.sleep) return
    b.g = this.ground(x, z, y)
    const v = this.out.speed(b),
      s = Math.hypot(v[0], v[2])
    if (s < 0.6) return
    const X = x + o[0] + (v[0] / s) * 0.3,
      Z = z + o[2] + (v[2] / s) * 0.3,
      Y = b.g + o[1]
    if (W.inside(X, Z, Y + 0.6) || solids.within(X, Z, Y, 1.5, 0.15)) this.out.push(b, v[0] * -1.35, 0, v[2] * -1.35)
  }
  // soup leaves the pot when that leans over
  pour(t, dt) {
    const b = t.b
    this.stuff.matrix(this.world, b, A)
    const e = A.elements,
      lean = e[5],
      rough = this.f > 3.4
    if (t.full <= 0 || (lean > 0.8 && !rough) || (t.out = (t.out || 0) - dt) > 0) return
    t.out = 0.07
    t.full -= 0.5
    p.set(0, 0.2, 0).applyMatrix4(A)
    const v = this.world.speed(b)
    this.spray(this.world, p.toArray(), [v[0] + e[4] * 1.6, v[1] * 0.3, v[2] + e[6] * 1.6], [0, 0, 0], t.d.goo, 2)
  }
  // a fish on the floor of a bus
  flop(t, dt) {
    const b = t.b
    b.awake = true
    if ((t.next = (t.next ?? 0.4) - dt) < 0) {
      t.next = 0.35 + Math.random() * 0.5
      this.world.push(b, rnd(0.5), 1.1 + Math.random() * 0.9, rnd(0.5))
      this.on.sound('flop', 0.5, this.pan(b.c))
    }
    if (t.age < 6.5 || this.f > 3) return
    const c = t.load?.c
    this.drop(t)
    this.on.saved(c)
  }

  // ---- the picture
  /** lines of the animation for everybody who falls or gets up. Comes after riders.pose() */
  pose(time) {
    const F = this.folk
    if (!this.rags.length || !F?.on) return
    const tex = F.uni.uAnim.value,
      wide = F.an.width * 4
    tex.clearUpdateRanges()
    for (const r of this.rags) {
      const c = r.c
      if (r.up) A.copy(r.to)
      else {
        const m = r.middle
        A.makeTranslation(m.x, m.y - 0.9 * c.s, m.z)
          .multiply(B.makeRotationY((c.b?.a || 0) + Math.PI))
          .multiply(C.makeScale(c.w, c.s, c.w))
      }
      r.write(A)
      tex.addUpdateRange(r.line * wide, wide)
      if (r.out) {
        B.makeTranslation(this.o[0], this.o[1], this.o[2]).multiply(A)
        c.m.set(B.elements)
        c.L.set(C.copy(this.M).invert().multiply(B).elements)
      } else {
        c.L.set(A.elements)
        c.m.set(B.multiplyMatrices(this.riders.B, A).elements)
      }
      c.e_[1][3] = r.out ? 0 : 0.9
      // eyes and mouth wide open until he lies still
      const e = c.e_[5],
        wow = r.up ? 0.15 : clamp(0.35 + r.speed * 0.2, 0, 1)
      c.head[0] = c.head[1] = 0
      e[0] = 0.2
      e[1] = 0.03
      e[2] = (c.pt || 0) + 32 * Math.round(15 * wow) + 512 * 3 + 4096 * (r.up ? 3 : 6)
      if (c.t2) c.t2[0] = c.t2[1] = 0
    }
    tex.needsUpdate = true
  }
  draw(M, outside) {
    const S = this.stuff,
      F = this.folk
    S.start(M)
    C.copy(M).invert()
    for (const t of this.things) {
      const c = t.held
      if (t.b) {
        S.matrix(t.world, t.b, A)
        if (t.world === this.out) A.premultiply(B.makeTranslation(...this.o)).premultiply(C)
      } else if (c?.av && c.e_[0][0]) {
        const own = c.on && c.L[15] ? B.fromArray(c.L) : B.fromArray(c.m).premultiply(C)
        if (t.kind === 'balloon') {
          this.hand(c, H).applyMatrix4(own)
          const i = COLORS.indexOf(t.color),
            s = this.ctx.S.time
          A.makeTranslation(
            p.x + Math.cos(i * 1.26) * 0.15 + Math.sin(s * 1.1 + i) * 0.03,
            p.y + 0.72 + (i % 3) * 0.12,
            p.z + Math.sin(i * 1.26) * 0.15
          )
        } else A.multiplyMatrices(own, this.hold(t, c, H))
      } else continue
      S.put(t.kind, A, t.color)
    }
    // cream on faces goes where the face goes
    for (const s of S.splats) {
      if (!s.c) continue
      const c = s.c,
        K = F?.on && c.L && (c.on || c.rag) && skeleton(F, c.av.g)
      s.hide = !K
      if (!K) continue
      const k = K.bone.Head,
        b = K.bind[k]
      s.on
        .fromArray(c.L)
        .multiply(bone(F, Math.round(c.e_[0][0]), k, H))
        .multiply(B.makeTranslation(b.x, b.y, b.z))
        .multiply(B.makeRotationY(c.head[0]))
    }
    S.done()
    S.outside(outside)
  }
  /** how many of the things that came on board are still whole */
  get cargo() {
    const l = this.loads
    return { all: l.length, whole: l.filter((o) => !o.broke).length }
  }
}
