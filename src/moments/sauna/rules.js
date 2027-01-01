// The rules of the sauna game: heat that answers late, the wishes of the bathers, a breath to follow in cold water, and the stars.
// No three.js and no browser here: tests/moment-sauna.test.js
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const toward = (v, goal, step) => (v < goal ? Math.min(goal, v + step) : Math.max(goal, v - step))

export const LAG = 1.1, // seconds from the hiss until the first of the steam is felt
  ROLL = 2, // the rest of it comes during this time
  FILL = 1.35, // seconds for a full ladle
  LENGTH = 94
const BENCH = [0.76, 1, 1.24], // the steam hangs under the ceiling: the higher, the hotter
  AIR = 15 // seconds in which the steam thins to a third

// Who asks for what, and when. to: the middle of the good zone. met: seconds in the zone that grant the wish
export const WISHES = [
  { id: 'gentle', at: 23, to: 0.4, met: 5, last: 15 },
  { id: 'boast', at: 42, to: 0.71, met: 5, last: 16 },
  { id: 'door', at: 61, to: 0.56, met: 5, last: 15, open: 4.2 },
  { id: 'last', at: 79, to: 0.66, met: 4.5, last: 15 }
]

export class Steam {
  constructor() {
    this.t = 0
    this.air = 0.12 // steam in the room
    this.stones = 1 // 1: dry and glowing, 0: wet
    this.heat = 0.3 // what one feels
    this.bench = 1
    this.level = 1 // the bench, while one moves
    this.water = 0 // in the ladle
    this.coming = [] // steam on its way: [time of the hiss, strength]
    this.middle = 0.52
    this.goal = 0.52
    this.wide = 0.15
    this.door = 0
    this.good = 0 // seconds in the zone
    this.time = 0 // seconds that count
    this.wish = null
    this.met = []
    this.next = 0
    this.quiet = 4 // seconds until the bathers say how they feel again
    this.throws = 0
    this.out = []
  }
  get from() {
    return this.middle - this.wide
  }
  get to() {
    return this.middle + this.wide
  }
  get fits() {
    return this.heat >= this.from && this.heat <= this.to
  }
  get done() {
    return this.t >= LENGTH
  }
  /** steam that has hissed but is not felt yet */
  get pending() {
    return this.coming.reduce((s, [t, v]) => s + v * (1 - clamp((this.t - t - LAG) / ROLL)), 0)
  }
  move(n) {
    const b = clamp(this.bench + n, 0, 2)
    if (b === this.bench) return false
    this.bench = b
    return true
  }
  /** the ladle is emptied on the stones. Returns how much of the water became steam, 0..1, or nothing for an empty ladle */
  throw() {
    const w = this.water
    this.water = 0
    if (w < 0.06) return null
    const power = w * (0.3 + 0.7 * this.stones)
    this.coming.push([this.t, power * 0.36])
    this.stones = Math.max(0, this.stones - 0.62 * w)
    this.throws++
    if (power < w * 0.55) this.out.push('wet')
    else if (w > 0.9) this.out.push('big')
    return power
  }
  /** fill: the ladle is in the bucket. Returns what was said or happened in this step */
  update(dt, fill) {
    this.t += dt
    if (fill) this.water = Math.min(1, this.water + dt / FILL)
    for (const [t, v] of this.coming) this.air += v * ramp(this.t - t, dt)
    this.coming = this.coming.filter(([t]) => this.t < t + LAG + ROLL)
    this.stones = Math.min(1, this.stones + dt * 0.115)
    const open = this.door > 0
    if (open) this.door -= dt
    this.air *= Math.exp(-dt / (open ? 4.2 : AIR))
    this.level = toward(this.level, this.bench, dt * 1.4)
    const l = Math.min(1, Math.floor(this.level)),
      k = BENCH[l] + (BENCH[l + 1] - BENCH[l]) * (this.level - l),
      feel = clamp((0.2 + this.air) * k)
    this.heat += (feel - this.heat) * Math.min(1, dt * 3)
    this.zone(dt)
    const out = this.out
    this.out = []
    return out
  }
  zone(dt) {
    const w = this.wish
    if (this.next < WISHES.length && this.t >= WISHES[this.next].at) {
      const n = WISHES[this.next++]
      this.wish = { ...n, t: 0, in: 0 }
      this.goal = n.to
      if (n.open) this.door = n.open
      this.out.push('ask:' + n.id)
      this.quiet = 7
    } else if (w) {
      w.t += dt
      if (w.t > 2.5 && this.fits) w.in += dt
      if (w.in >= w.met) {
        this.met.push(w.id)
        this.out.push('met:' + w.id)
        this.wish = null
        this.quiet = 7
      } else if (w.t > w.last) this.wish = null
    }
    this.middle = toward(this.middle, this.goal + 0.02 * Math.sin(this.t * 0.35), dt * 0.05)
    this.wide = 0.15 - 0.05 * clamp(this.t / LENGTH)
    if (this.t > 9) {
      this.time += dt
      if (this.fits) this.good += dt
    }
    if ((this.quiet -= dt) < 0) {
      // with steam on the way nobody asks for more
      const soon = this.heat + this.pending
      this.out.push(this.heat > this.to ? 'hot' : this.fits ? 'good' : soon < this.from ? 'low' : 'wait')
      this.quiet = this.fits ? 13 : 7
    }
  }
}
// how much of a throw that is `age` seconds old is felt in this step
const ramp = (age, dt) => clamp((age - LAG) / ROLL) - clamp((age - dt - LAG) / ROLL)

// The dip. The cold makes the first breaths short and quick, every calm one makes the next slower.
const SLOW = { in: 2.5, out: 3.9 },
  QUICK = { in: 1.35, out: 2.1 }
export const COLD = {
  summer: { rate: 1 / 62, from: 0.5, to: 0.82, need: 5 },
  winter: { rate: 1 / 33, from: 0.5, to: 0.82, need: 3 }
}
export class Dip {
  constructor(winter) {
    Object.assign(this, COLD[winter ? 'winter' : 'summer'])
    this.cold = winter ? 0.12 : 0.06
    this.calm = 0.15 // 0: quick and short, 1: slow and deep
    this.out = false // breathing out now
    this.p = 0 // how far in this half of the breath
    this.held = 0
    this.good = 0 // of this breath
    this.wrong = 0
    this.breaths = 0
    this.kept = 0 // calm ones
    this.told = false
    this.t = 0
  }
  long(out) {
    const k = out ? 'out' : 'in'
    return QUICK[k] + (SLOW[k] - QUICK[k]) * this.calm
  }
  /** size of the ring, 0..1: it grows with the air one takes in */
  get ring() {
    const s = this.p * this.p * (3 - 2 * this.p)
    return this.out ? 1 - s : s
  }
  get ready() {
    return this.cold >= this.from
  }
  get over() {
    return this.cold >= 1
  }
  /** hold: the player breathes out. Returns 'calm' or 'short' at the end of a breath, 'enough' once when it is time */
  update(dt, hold) {
    this.t += dt
    this.cold = Math.min(1, this.cold + dt * this.rate)
    const T = this.long(this.out)
    if (hold) this.out ? (this.good += dt / T) : (this.wrong += dt / T)
    this.p += dt / T
    let said = null
    if (this.p >= 1) {
      this.p = 0
      if (this.out) {
        this.breaths++
        // a little early or late is human
        const calm = this.good - 0.6 * this.wrong > 0.62
        if (calm) this.kept++
        this.calm = clamp(this.calm + (calm ? 0.3 : -0.18))
        this.good = this.wrong = 0
        said = calm ? 'calm' : 'short'
      }
      this.out = !this.out
    }
    if (!this.told && this.cold > this.to) {
      this.told = true
      said = 'enough'
    }
    return said
  }
  /** how well one chose when to come up: 1 in the good part, less before and after it, no matter how long one stays */
  get timing() {
    return this.cold < this.from ? clamp(this.cold / this.from) * 0.8 : this.cold <= this.to ? 1 : 0.5
  }
}

export const LIMITS = [30, 62, 85]
/** steam: Steam, dip: Dip or null when one stayed dry. 0..100 */
export function points(steam, dip) {
  const share = steam.good / Math.max(1, steam.time),
    warm = 44 * clamp(share / 0.68),
    asked = 16 * (steam.met.length / WISHES.length),
    calm = dip ? 28 * clamp(dip.kept / dip.need) : 0,
    up = dip ? 12 * dip.timing : 0
  return Math.round(warm + asked + calm + up)
}
