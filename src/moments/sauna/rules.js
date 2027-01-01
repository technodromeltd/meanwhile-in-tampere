// The rules of the sauna game: heat that answers late, the wishes of the bathers, a breath to follow in cold water, and the stars.
// No three.js and no browser here: tests/moment-sauna.test.js
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const toward = (v, goal, step) => (v < goal ? Math.min(goal, v + step) : Math.max(goal, v - step))

export const LAG = 1.1, // seconds from the hiss until the first of the steam is felt
  ROLL = 2, // the rest of it comes during this time
  FILL = 1.35 // seconds for a full ladle
const BENCH = [0.76, 1, 1.24], // the steam hangs under the ceiling: the higher, the hotter
  AIR = 15 // seconds in which the steam thins to a third

// Who asks for what, and when. to: the middle of the good zone. met: seconds in the zone that grant the wish. The first three come in
// another order every round (`plan`), the last one is for everybody: one ladle on stones that were left to glow, and it has to be right.
export const WISHES = [
  { id: 'gentle', at: 18, to: 0.4, met: 4.5, last: 14 },
  { id: 'boast', at: 36, to: 0.7, met: 4.5, last: 15 },
  { id: 'door', at: 54, to: 0.56, met: 4.5, last: 14, open: 4.2 }
]
export const LAST = { id: 'last', at: 72, to: 0.78, wide: 0.085, gain: 0.72, wait: 15 }
export const plan = (rnd = Math.random) => {
  const list = [...WISHES]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return [...list.map((w, i) => ({ ...w, at: WISHES[i].at + rnd() * 2 })), LAST]
}
const GAIN = 0.36 // how much of the room one full ladle fills

export class Steam {
  constructor(wishes = [...WISHES, LAST]) {
    this.wishes = wishes
    this.final = null // how the last ladle went: 'met', 'weak', 'strong' or 'none'
    this.peak = 0
    this.close = 0 // seconds from its verdict to the door
    this.t = 0
    this.air = 0.12 // steam in the room
    this.stones = 1 // 1: dry and glowing, 0: wet
    this.heat = 0.3 // what one feels
    this.bench = 1
    this.level = 1 // the bench, while one moves
    this.water = 0 // in the ladle
    this.begun = 0 // when one began to fill it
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
    return !!this.final && this.close <= 0
  }
  /** the last ladle is on the stones: nobody touches it any more */
  get shut() {
    return !!this.final || this.wish?.poured !== undefined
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
    const w = this.water,
      // a ladle that was filling when everybody was asked is still an ordinary one
      last = this.wish?.id === 'last' && this.begun >= this.t - this.wish.t
    this.water = 0
    if (w < 0.06 || this.shut) return null
    const power = w * (0.3 + 0.7 * this.stones)
    this.coming.push([this.t, power * (last ? LAST.gain : GAIN)])
    if (last) this.wish.poured = this.t
    this.stones = Math.max(0, this.stones - 0.62 * w)
    this.throws++
    if (last) this.out.push('hush')
    else if (power < w * 0.55) this.out.push('wet')
    else if (w > 0.9) this.out.push('big')
    return power
  }
  /** fill: the ladle is in the bucket. Returns what was said or happened in this step */
  update(dt, fill) {
    this.t += dt
    if (fill && this.water === 0) this.begun = this.t
    if (fill && !this.shut) this.water = Math.min(1, this.water + dt / FILL)
    for (const [t, v] of this.coming) this.air += v * ramp(this.t - t, dt)
    this.coming = this.coming.filter(([t]) => this.t < t + LAG + ROLL)
    this.stones = Math.min(1, this.stones + dt * (this.wish?.id === 'last' ? 0.4 : 0.115))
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
    if (this.final) this.close -= dt
    else if (w?.id === 'last') this.ending(w, dt)
    else if (this.next < this.wishes.length && this.t >= this.wishes[this.next].at) {
      const n = this.wishes[this.next++]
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
    const last = w?.id === 'last'
    this.middle = toward(
      this.middle,
      this.goal + (last ? 0 : 0.02 * Math.sin(this.t * 0.35)),
      dt * (last ? 0.12 : 0.05)
    )
    this.wide = last ? toward(this.wide, LAST.wide, dt * 0.05) : 0.15 - 0.04 * clamp(this.t / LAST.at)
    if (last || this.final) return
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
  /** the last ladle: its hottest moment is what counts */
  ending(w, dt) {
    w.t += dt
    if (w.poured === undefined) {
      if (w.t > w.wait) this.judge('none')
      return
    }
    this.peak = Math.max(this.peak, this.heat)
    if (this.t > w.poured + LAG + ROLL + 0.7)
      this.judge(this.peak < w.to - w.wide ? 'weak' : this.peak > w.to + w.wide ? 'strong' : 'met')
  }
  judge(how) {
    this.final = how
    this.close = how === 'none' ? 2.5 : 5.5
    if (how === 'met') this.met.push('last')
    this.out.push(how === 'met' ? 'met:last' : 'last:' + how)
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

// the third star needs the last ladle as well
export const LIMITS = [30, 62, 88]
/** what the two parts are worth, 0..100 together. steam: Steam, dip: Dip or null when one stayed dry */
export function parts(steam, dip) {
  const share = steam.good / Math.max(1, steam.time),
    off = steam.final === 'weak' || steam.final === 'strong' ? Math.abs(steam.peak - LAST.to) - LAST.wide : 1
  return {
    warm: [33 * clamp(share / 0.74), 33],
    asked: [5 * steam.met.filter((id) => id !== 'last').length, 15],
    last: [steam.final === 'met' ? 16 : 3 * clamp(1 - off / 0.12), 16],
    calm: [dip ? 26 * clamp(dip.kept / dip.need) : 0, 26],
    up: [dip ? 10 * dip.timing : 0, 10]
  }
}
export const points = (steam, dip) => Math.round(Object.values(parts(steam, dip)).reduce((s, [v]) => s + v, 0))
/** where the most was left behind: what to tell somebody who wants the next star. Nothing when all went well */
export function missed(steam, dip) {
  const [id, [v, max]] = Object.entries(parts(steam, dip)).sort(([, a], [, b]) => b[1] - b[0] - (a[1] - a[0]))[0]
  return max - v < 2 ? null : id
}
