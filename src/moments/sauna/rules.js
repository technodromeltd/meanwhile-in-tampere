// The rules of the sauna game: how much water, how far it flies, heat that answers late, the wishes and the patience of the bathers,
// a breath to follow in cold water, and the stars.
// No three.js and no browser here: tests/moment-sauna.test.js
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const toward = (v, goal, step) => (v < goal ? Math.min(goal, v + step) : Math.max(goal, v - step))

export const LAG = 1.1, // seconds from the hiss until the first of the steam is felt
  ROLL = 2, // the rest of it comes during this time
  FILL = 1.6, // seconds for a full ladle
  NEEDLE = 0.95, // seconds from a careful swing to the hardest one, and as long back
  PATIENCE = 3 // misses until somebody has seen enough
const BENCH = [0.76, 1, 1.24], // the steam hangs under the ceiling: the higher, the hotter
  AIR = 15 // seconds in which the steam thins to a third

// The throw. Metres along its line: the middle of the stones and how far they reach to both sides of it, how deep they lie under the
// ladle, the angle at which the water leaves it, and how far the stones reach to the left and right of that line.
export const THROW = { middle: 1.3, half: 0.46, drop: 0.36, up: 0.6, wide: 0.56 }
const G = 9.81,
  below = (x) => 1 / (1 + Math.exp(-1.7 * x)) // share of the drops that fall before a point
/** power: 0..1 how hard, water: 0..1 in the ladle (a full one is heavy). d: where it comes down */
export function flight(power, water) {
  const v = 1 + 3.9 * power - 0.4 * water,
    x = v * Math.cos(THROW.up),
    y = v * Math.sin(THROW.up),
    t = (y + Math.sqrt(y * y + 2 * G * THROW.drop)) / G
  return { x, y, t, d: x * t }
}
/** side: metres by which one looks past the middle of the stones. where: 'stones', 'short' (the floor), 'wall' or 'side' (past them on
    the left or right). share: how much of the water the stones get */
export function land(power, water, side = 0) {
  const { d } = flight(power, water),
    { middle, half, wide } = THROW,
    w = 0.1 + 0.06 * water,
    along = below((middle + half - d) / w) - below((middle - half - d) / w),
    across = below((wide - side) / w) - below((-wide - side) / w),
    share = along * across
  return {
    d,
    share,
    where: share >= 0.5 ? 'stones' : across < 0.5 || across < along ? 'side' : d < middle ? 'short' : 'wall'
  }
}
/** the swings that reach the stones: [from, to], or null when one looks past them */
export function reach(water, side = 0) {
  let a = 1,
    b = 0
  for (let p = 0; p <= 1; p += 0.01)
    if (land(p, water, side).where === 'stones') {
      a = Math.min(a, p)
      b = p
    }
  return a <= b ? [a, b] : null
}
/** the arm goes back and forth as long as one holds it */
export const swing = (t, period = NEEDLE) => {
  const q = (t / period) % 2
  return q < 1 ? q : 2 - q
}

// Who asks for what, and when. to: the middle of the good zone. met: seconds in the zone that grant the wish. The first three come in
// another order every round (`plan`), the last one is for everybody: one ladle on stones that were left to glow, and it has to be right.
export const WISHES = [
  { id: 'gentle', at: 18, to: 0.4, met: 4.5, last: 14 },
  { id: 'boast', at: 36, to: 0.7, met: 4.5, last: 15 },
  { id: 'door', at: 54, to: 0.56, met: 4.5, last: 15, open: 4.6 }
]
export const LAST = { id: 'last', at: 72, to: 0.78, wide: 0.085, gain: 0.72, wait: 15 }
export const plan = (rnd = Math.random) => {
  const list = [...WISHES]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  // somebody looks for the restaurant before he looks for the sauna, so he is never the first
  if (list[0].id === 'door') list.push(list.shift())
  return [...list.map((w, i) => ({ ...w, at: WISHES[i].at + rnd() * 2 })), LAST]
}
const GAIN = 0.36, // how much of the room one full ladle fills
  PEEK = 3.7, // seconds for which the door stands open when somebody only looks in
  GO = 2.6, // or when somebody leaves
  WALK = 5 // and the way from the bench to the door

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
    this.misses = 0 // since the stones were last hit by somebody who can
    this.wasted = 0 // all of them
    this.guest = null // somebody else has the ladle
    this.guests = 0
    this.late = 0 // the time this took: nobody asks for anything meanwhile
    this.peek = (this.wishes[1]?.at ?? Infinity) - 7.5
    this.over = 0 // seconds of too much
    this.fled = false
    this.leave = 0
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
  /** seconds of one swing: in the heat the arm gets hasty */
  get period() {
    return NEEDLE * (1 - 0.32 * clamp((this.heat - 0.45) / 0.4))
  }
  /** what the water in the ladle would add when all of it lands */
  get hope() {
    return this.water * (0.3 + 0.7 * this.stones) * (this.wish?.id === 'last' ? LAST.gain : GAIN)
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
  /** the water flies. power: 0..1. Returns where it lands and how much of it became steam, or nothing for an empty ladle */
  /** side: how far past the middle of the stones one looked, in metres */
  throw(power, side = 0) {
    const w = this.water,
      // a ladle that was filling when everybody was asked is still an ordinary one
      last = this.wish?.id === 'last' && (this.begun >= this.t - this.wish.t || this.wish.t > 1.5)
    this.water = 0
    if (w < 0.06 || this.shut || this.guest) return null
    const at = land(power, w, side),
      hit = at.where === 'stones',
      steam = w * (hit ? Math.min(1, at.share * 1.1) : at.share) * (0.3 + 0.7 * this.stones)
    this.throws++
    if (steam > 0.01) this.coming.push([this.t, steam * (last && hit ? LAST.gain : GAIN)])
    this.stones = Math.max(0, this.stones - 0.62 * w * at.share)
    if (!hit) {
      this.wasted++
      if (++this.misses >= PATIENCE) {
        this.guest = { t: 0, thrown: false, n: this.guests++ }
        this.out.push('guest')
      } else this.out.push(at.where + this.misses)
      this.quiet = Math.max(this.quiet, 6)
      if (last) this.wish.wait = Math.max(this.wish.wait, this.wish.t + 9)
    } else if (last) {
      this.wish.poured = this.t
      this.out.push('hush')
    } else if (steam < w * 0.5) this.out.push('wet')
    else if (w > 0.9) this.out.push('big')
    return { ...at, water: w, steam }
  }
  /** somebody who can: as much as it takes to the middle of what everybody likes */
  show() {
    const last = this.wish?.id === 'last',
      gap = (last ? LAST.to : this.middle) - this.heat - this.pending,
      // what the air loses until it is felt is thrown, too
      v = clamp(gap / BENCH[this.bench] + 0.06, 0.1, last ? LAST.gain : GAIN)
    this.coming.push([this.t, v])
    this.stones = Math.max(0.1, this.stones - 0.3)
    this.guest.thrown = true
    if (last) {
      this.wish.poured = this.t
      this.wish.guest = true
    }
    return clamp(v / GAIN, 0.35, 1)
  }
  /** and sits down again */
  back() {
    this.guest = null
    this.misses = 0
    this.quiet = 5
  }
  /** fill: the ladle is in the bucket. Returns what was said or happened in this step */
  update(dt, fill) {
    this.t += dt
    if (fill && this.water === 0) this.begun = this.t
    if (this.guest) {
      this.guest.t += dt
      this.late += dt
    }
    if (fill && !this.shut && !this.guest) this.water = Math.min(1, this.water + dt / FILL)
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
    this.doors(dt)
    const out = this.out
    this.out = []
    return out
  }
  /** the door lets the heat out: somebody who looks for something else, and somebody who has had enough */
  doors(dt) {
    if (this.final || this.guest) return
    if (this.t - this.late > this.peek && this.wish?.id !== 'last') {
      this.peek = Infinity
      this.door = Math.max(this.door, PEEK)
      this.out.push('peek')
      this.quiet = Math.max(this.quiet, 7)
    }
    this.over = this.heat > this.to + 0.03 ? this.over + dt : Math.max(0, this.over - dt)
    if (!this.fled && this.over > 4.5 && this.door <= 0 && !this.wish?.open && this.wish?.id !== 'last') {
      this.fled = true
      this.leave = WALK
      this.out.push('flee')
      this.quiet = Math.max(this.quiet, WALK + 6)
    }
    if (this.leave > 0 && (this.leave -= dt) <= 0) {
      this.door = Math.max(this.door, GO)
      this.out.push('left')
    }
  }
  zone(dt) {
    const w = this.wish
    if (this.final) this.close -= dt
    else if (this.guest && w?.poured === undefined) return
    else if (w?.id === 'last') this.ending(w, dt)
    else if (this.next < this.wishes.length && this.t - this.late >= this.wishes[this.next].at) {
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
    this.wide = last ? toward(this.wide, LAST.wide, dt * 0.05) : 0.15 - 0.04 * clamp((this.t - this.late) / LAST.at)
    if (last || this.final) return
    if (this.t > 9) {
      this.time += dt
      if (this.fits) this.good += dt
    }
    if ((this.quiet -= dt) < 0) {
      // with steam on the way nobody asks for more
      const soon = this.heat + this.pending,
        { from, to } = this
      this.out.push(
        this.heat > to
          ? this.heat > to + 0.12
            ? 'burn'
            : 'hot'
          : this.fits
            ? 'good'
            : soon < from
              ? this.heat < from - 0.1
                ? 'cold'
                : 'low'
              : 'wait'
      )
      this.quiet = this.fits ? 13 : 6.5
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
      this.judge(w.guest ? 'guest' : this.peak < w.to - w.wide ? 'weak' : this.peak > w.to + w.wide ? 'strong' : 'met')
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
    warm: [30 * clamp(share / 0.7), 30],
    asked: [5 * steam.met.filter((id) => id !== 'last').length, 15],
    last: [steam.final === 'met' ? 16 : steam.final === 'guest' ? 4 : 3 * clamp(1 - off / 0.12), 16],
    aim: [steam.throws ? 7 * clamp(1 - steam.wasted / 3) : 0, 7],
    calm: [dip ? 23 * clamp(dip.kept / dip.need) : 0, 23],
    up: [dip ? 9 * dip.timing : 0, 9]
  }
}
export const points = (steam, dip) => Math.round(Object.values(parts(steam, dip)).reduce((s, [v]) => s + v, 0))
/** where the most was left behind: what to tell somebody who wants the next star. Nothing when all went well */
export function missed(steam, dip) {
  const [id, [v, max]] = Object.entries(parts(steam, dip)).sort(([, a], [, b]) => b[1] - b[0] - (a[1] - a[0]))[0]
  return max - v < 2 ? null : id
}
