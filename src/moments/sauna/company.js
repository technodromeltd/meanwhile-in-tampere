import { Vector3 } from 'three'
import { DOOR, STOVE, HEAP, PAIL, WIN, REACH } from './room.js'
import { grip } from './hands.js'

// What the people in the sauna do with themselves: where they look, whom they swear at, who comes in, who gives up, and the silent one,
// who shows how a ladle is thrown. bathers.js moves their bodies, rules.js says when.
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z),
  clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t)),
  OUT = V((DOOR[0] + DOOR[1]) / 2, 1.45, -3.1),
  STONES = V(STOVE[0], HEAP, STOVE[2]),
  VIEW = V((WIN[0] + WIN[1]) / 2, (WIN[2] + WIN[3]) / 2 - 0.1, -3.1),
  SILL = [2.84, -3.42], // in the open door
  HIS = [-0.6, -0.25], // where the silent one stands when he throws
  FACING = 2
// the ladle in his hand: [the grip, the bowl], in the room
const along = (g, d) => [g, g.clone().addScaledVector(d.normalize(), REACH)],
  POSE = {
    pail: [V(PAIL[0] - 0.42, PAIL[1] + 0.56, PAIL[2] - 0.2), V(PAIL[0], PAIL[1] - 0.03, PAIL[2])],
    lift: along(V(-0.16, 1.32, -0.04), V(0.86, 0.02, 0.06)),
    back: along(V(-0.3, 1.24, 0.06), V(0.8, -0.2, 0.34)),
    give: along(V(-0.05, 1.47, -0.3), V(1.12, 0.05, -0.53))
  }

export class Company {
  constructor(people, room) {
    this.people = people
    this.room = room
    this.list = Object.values(people)
    for (const b of this.list) room.g.add(b.group)
    this.lesson = null
    this.v = V()
    this.gaze = new Map(this.list.map((b) => [b, { at: VIEW, t: 0 }]))
    this.hold = { palm: V(), dir: V(), face: V(), out: V(), curl: 0.93, thumb: 0.93 }
    this.axis = V()
  }
  begin() {
    for (const b of this.list) b.reset(b.id === 'door')
    this.lesson = null
    this.last = null
  }
  here(who) {
    const b = this.people[who]
    return !b || who === 'door' || b.group.visible
  }
  // ------------------------------------------------------------------ the door
  stand() {
    const b = this.people.door
    b.reset(true)
    b.group.visible = true
    ;[b.x, b.z] = SILL
    b.yaw = -0.12
    b.path = [{ x: SILL[0], z: SILL[1] + 0.22 }]
    return b
  }
  /** somebody looks for something else */
  peek() {
    const b = this.stand()
    this.off = 2.9
    b.leaving = true
  }
  /** the same one again, and this time it is the right door */
  enter() {
    const b = this.stand()
    this.off = 1.7
    b.leaving = false
  }
  /** it is too much for somebody */
  flee() {
    const b = this.people.left
    b.go(
      [
        [-0.8, -1.7],
        [-0.45, -2.28],
        [2.2, -2.34],
        [2.66, -2.45]
      ],
      null,
      1.5
    )
  }
  gone() {
    const b = this.people.left
    b.go(
      [
        [2.66, -3.2],
        [2.3, -4.3]
      ],
      () => (b.group.visible = false),
      1.5
    )
  }
  // ------------------------------------------------------------------ the silent one
  /** does: { say, pour, word, done }, each called once when its time has come */
  teach(does) {
    const [g, b] = POSE.pail
    this.lesson = { t: 0, at: -1, step: 0, does, g: g.clone(), b: b.clone(), roll: 0, water: 0, k: 130, d: 18 }
  }
  learn(dt) {
    const l = this.lesson,
      q = this.people.quiet
    l.t += dt
    if (l.step === 0 && l.t > 0.35) {
      l.step = 1
      l.does.say()
      q.go([[-1.1, -0.4], HIS], () => (l.at = l.t), 1.15)
      q.face2 = FACING
    }
    const t = l.at < 0 ? -1 : l.t - l.at
    let p = POSE.pail,
      w = 0
    if (t > 0.1 && t < 3.55) this.grasp(q)
    else q.hold = null
    if (t > 0.5 && t < 1.15) l.water = clamp((t - 0.5) / 0.6) * 0.8
    if (t > 1.15 && t < 1.55) p = POSE.lift
    else if (t >= 1.55 && t < 1.95) p = POSE.back
    else if (t >= 1.95 && t < 2.75) {
      p = POSE.give
      w = -2.3 * ease((t - 2.05) / 0.2)
    }
    l.k = t >= 1.95 && t < 2.4 ? 430 : 130
    l.d = t >= 1.95 && t < 2.4 ? 27 : 18
    l.roll = w
    l.g.copy(p[0])
    l.b.copy(p[1])
    // the bowl goes down into the water and comes up again
    if (t > 0.45 && t < 1.15) l.b.y -= 0.05 * Math.sin((Math.PI * (t - 0.45)) / 0.7)
    q.stoop = t > 0 && t < 1.2 ? 0.2 : 0
    const once = (n, at, f) => {
      if (l.step === n && t >= at) {
        l.step++
        f()
      }
    }
    once(1, 2.1, () => {
      l.does.pour()
      l.water = 0
    })
    once(2, 3.0, l.does.word)
    once(3, 4.1, () => {
      q.face2 = undefined
      q.go([[-1.1, -0.4], q.front], () => q.sit(), 1.05)
    })
    once(4, 4.3, () => {
      this.lesson = null
      l.does.done()
    })
  }
  /** his hand on the ladle as it is now */
  grasp(q) {
    const { g, b } = this.now,
      h = this.hold,
      c = Math.cos(q.yaw),
      s = Math.sin(q.yaw)
    this.axis.copy(b).sub(g).normalize()
    h.face.set(c, -0.25, -s)
    grip(h, this.v.copy(g).add(this.room.g.position), this.axis, h.face, -0.002, 0.5, 1)
    h.out.set(-0.8 * c - 0.3 * s, -0.7, 0.8 * s - 0.3 * c)
    q.hold = h
  }
  // ------------------------------------------------------------------ all of them
  /** s: { steam, voices, eye, wave, now (the ladle), busy (the player throws), missed, sounds } */
  update(dt, s) {
    const { steam, voices, eye } = s,
      { people } = this,
      open = steam.door > 0,
      who = voices.left > 0.35 ? voices.who : null,
      talker = people[who]
    this.now = s.now
    if (this.lesson) this.learn(dt)
    else people.quiet.hold = null
    const d = people.door
    if (this.off > 0 && (this.off -= dt) <= 0) {
      if (d.leaving) {
        d.yaw += 0.01
        d.go(
          [
            [2.5, -3.9],
            [1.9, -4.5]
          ],
          () => (d.group.visible = false),
          1.5
        )
      } else d.go([[2.7, -2.5], [2.2, -2.34], [-0.85, -2.34], d.front], () => d.sit(), 1.3)
    }
    // whoever begins to speak
    if (who !== this.last) {
      this.last = who
      if (talker && voices.loud) {
        talker.swear = 2
        talker.point = OUT
        talker.pointing = 1.7
        s.sounds.growl(talker.id.length)
      } else if (talker && s.missed > 0 && talker.id !== 'quiet') {
        talker.point = STONES
        talker.pointing = 1.5
      }
    }
    const hot = clamp((steam.heat - steam.to - 0.01) / 0.13),
      cold = clamp((steam.from - steam.heat - steam.pending - 0.06) / 0.07)
    for (const b of this.list) {
      const g = this.gaze.get(b),
        high = b.place.top > 0.5 ? 1.12 : 0.88
      b.feel.heat = hot * high
      b.feel.cold = open ? 1 : cold
      b.feel.wave = s.wave * high
      b.talk = b === talker ? (voices.loud ? 2 : 1) : 0
      if ((g.t -= dt) < 0) {
        g.t = 2.5 + 5 * Math.random()
        g.at = Math.random() < 0.5 ? VIEW : Math.random() < 0.6 ? STONES : eye
      }
      const mate = b.id === 'top' ? people.corner : people.top
      let to = g.at
      if (b === talker) to = open ? (b.id === 'door' ? people.top.at : OUT) : s.missed > 0 || steam.wish ? eye : mate.at
      else if (this.lesson && b.id === 'quiet')
        to = this.lesson.step > 2 ? eye : this.lesson.at < 0 ? this.lesson.b : STONES
      else if (open && b.id !== 'door') to = people.door.group.visible ? people.door.at : OUT
      else if (talker) to = talker.at
      else if (this.lesson) to = people.quiet.at
      else if (s.busy) to = STONES
      else if (b.path.length) to = this.v.set(b.path[0].x, 1.35, b.path[0].z)
      b.look.copy(to)
      b.update(dt, this.room.g.position)
      const w = this.room.u.uWho.value[this.list.indexOf(b)]
      w.set(b.seat.x, b.place.top + 0.03, b.seat.z, b.group.visible ? 1 - clamp(b.up * 1.6) : 0)
    }
  }
  dispose() {
    for (const b of this.list) {
      b.mesh.geometry.dispose()
      const u = b.mesh.material.uniforms
      u.tS.value?.dispose()
      u.tSn.value?.dispose()
    }
  }
}
