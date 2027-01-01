// The passengers. They are people of the city (people3d.js draws them, with clothes for the season): here they only get their way.
// A walker goes from point to point, x, y, z in metres, and disappears at the end or stays where it stands.
const WAIT = ['wait', 'idle2', 'text', 'wait', 'idle']
export class Riders {
  constructor(folk, W) {
    this.folk = folk
    this.W = W
    this.l = []
  }
  /** o: { old } somebody grey who takes her time */
  add(x, y, z, a, o = {}) {
    const c = {
      x,
      y,
      z,
      a,
      clip: WAIT[this.l.length % WAIT.length],
      ph0: -0.01 - (this.l.length % 7) * 0.13,
      still: true,
      free: true,
      up: true, // may appear while one looks: it comes out of the bus
      path: [],
      old_: !!o.old
    }
    const F = this.folk()
    if (F?.on && F.still) {
      // somebody grown up, and grey where that is wanted
      for (let i = 0; i < 40; i++) {
        F.look(c, this.l)
        if (!c.kid && (!o.old || c.old > 1)) break
      }
      F.still.push(c)
      F.act.push(c)
    }
    this.l.push(c)
    return c
  }
  /** points: [[x, y, z], …]; then: called at the end. fast: runs */
  go(c, points, then, clip = '') {
    c.path = points
    c.then = then
    c.clip = clip || (c.old_ ? 'stroll' : 'walk2')
    c.fast = clip === 'jog' ? 1.3 : 1
  }
  get busy() {
    return this.l.some((c) => c.path.length && !c.away)
  }
  remove(c) {
    const F = this.folk()
    for (const l of [this.l, F?.still, F?.act]) {
      const i = l ? l.indexOf(c) : -1
      if (i >= 0) l.splice(i, 1)
    }
  }
  clear() {
    for (const c of [...this.l]) this.remove(c)
  }
  update(dt) {
    const F = this.folk()
    for (const c of [...this.l]) {
      if (!c.path.length) continue
      const k = F?.clip?.[c.av?.g]?.[c.clip]
      let step = (k?.speed || 1.25) * (c.s || 1) * c.fast * dt
      while (step > 0 && c.path.length) {
        const [x, y, z] = c.path[0],
          dx = x - c.x,
          dz = z - c.z,
          d = Math.hypot(dx, dz)
        if (d > 0.02) {
          const to = Math.atan2(-dx, -dz),
            t = to - c.a
          c.a += (t - Math.round(t / (2 * Math.PI)) * 2 * Math.PI) * Math.min(1, dt * 9)
        }
        if (d <= step) {
          c.x = x
          c.z = z
          c.y = y ?? this.W.ground(x, z, c.y + 0.5)
          step -= d
          c.path.shift()
        } else {
          c.x += (dx / d) * step
          c.z += (dz / d) * step
          // steps up to the floor of the bus are climbed, the street is followed
          c.y = y === undefined ? this.W.ground(c.x, c.z, c.y + 0.5) : c.y + ((y - c.y) * step) / d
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
}
