import { starsOf } from '../score.js'
// Rules of the fishing: no three.js and no browser here, tests/moment-trout.test.js plays it.
// A place on the water is { o, f }: o metres out from the bank, f metres downstream of the player.
export const DAY = 180, // seconds
  CATCH = 3, // so many fish end the day sooner
  ARC = 0.92, // how far to the side one can cast, radians
  ZONE = [0.27, 0.77], // the good part of the tension
  STRIKE = 0.75, // seconds to set the hook
  QUICK = 0.45, // a fast hand sits better
  LIMITS = [45, 130, 222],
  LAND = 1.7, // seconds from the shallow water into the hands
  LEND = 0.8, // seconds to lower a fish into the stream
  SEAM = 14, // here the slow water of the bank meets the stream
  // stones that stand out of the water, with quiet water behind them: o, f, size
  STONES = [
    [10.6, -3.4, 1.25],
    [8.9, -4.6, 0.7],
    [17.6, 3.4, 1]
  ],
  // the quiet water behind the big one: here lives the old trout that the fishermen call the Old Master
  LAIR = { o: 10.5, f: -0.5 }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  near = (a, b, t) => a + (b - a) * clamp(t, 0, 1)
/** how good a place is, 0..1: the seam and the quiet water behind stones */
export function quality(o, f) {
  let q = 0.2 + 0.4 * Math.exp(-(((o - SEAM) / 1.7) ** 2))
  for (const [a, b, s] of STONES) q += 0.55 * s * Math.exp(-((o - a) ** 2 + (f - b - 1.9 - s) ** 2) / (4.4 * s + 1.5))
  return clamp(q, 0, 1)
}
/** metres a second downstream */
export const stream = (o) => 0.34 + 0.42 * clamp((o - 4) / 11, 0, 1)
export const castTo = (power, aim) => {
  const r = 5 + 21 * clamp(power, 0, 1)
  return { o: r * Math.cos(aim), f: r * Math.sin(aim) }
}
// What swims here. legal: 'fin' is decided by the small fin before the tail, 'free' may be kept or let go, both are right
export const SPECIES = {
  trout: { cm: [34, 58], k: 1.06e-5, pull: 0.62 },
  rainbow: { cm: [36, 56], k: 1.25e-5, pull: 0.66 },
  perch: { cm: [25, 38], k: 1.35e-5, pull: 0.2 },
  zander: { cm: [43, 62], k: 0.82e-5, pull: 0.42 },
  old: { cm: [63, 76], k: 1.06e-5, pull: 0.72 },
  boot: { pull: 0.3, joke: true },
  bell: { pull: 0.05, joke: true }
}
// how it fights: the chance of each move after a quiet stretch. The rest is quiet swimming
export const KINDS = {
  runner: { run: 0.85, jump: 0.1, sulk: 0, long: 1.35 },
  jumper: { run: 0.3, jump: 0.65, sulk: 0, long: 0.8 },
  sulker: { run: 0.35, jump: 0, sulk: 0.6, long: 1 },
  old: { run: 0.45, jump: 0.28, sulk: 0.27, long: 1.3 }
}
export function makeFish(id, rng = Math.random, { wild = false, small = false, kind } = {}) {
  const s = SPECIES[id]
  if (s.joke) return { id, joke: true, pull: s.pull, kind: 'sulker' }
  const t = (rng() + rng()) / 2,
    cm = Math.round(near(s.cm[0], s.cm[1], small ? t * 0.4 : t)),
    c = rng()
  if (id === 'old') kind = 'old'
  else if (id === 'perch' || id === 'zander') kind = 'sulker'
  return {
    id,
    kind: kind || (c < 0.38 ? 'runner' : c < 0.76 ? 'jumper' : 'sulker'),
    cm,
    kg: Math.round(s.k * cm ** 3 * 10) / 10,
    wild: id === 'old' || (id === 'trout' && wild),
    finned: id === 'trout' || id === 'rainbow', // has the small fin, or the mark where it was clipped
    pull: clamp(s.pull + (cm - 45) / (id === 'old' ? 80 : 60), 0.1, 1)
  }
}
/** the right thing to do with it: a wild trout goes back, everything else may be kept or let go */
export const right = (fish, keep) => !!fish.joke || !keep || !fish.wild
export function points(fish, keep, react, steady = 0) {
  if (fish.joke) return 0
  const good = 30 + clamp(Math.round((fish.cm - 32) / 2), 0, 14) + (fish.id === 'old' ? 40 : 0)
  if (!right(fish, keep)) return Math.round(good / 3)
  return good + (fish.wild ? 22 : keep ? 18 : 15) + (react < QUICK ? 8 : 0) + Math.round(STEADY * steady)
}
// for the part of the fight in which the line was neither slack nor too tight
export const STEADY = 16
export const GENTLE = 6 // more for letting a fish go just when it is strong again

/**
 * One day at the river. update(dt, { hold, tap, lean, aim }) moves it on, `on(name, data)` hears what happens.
 * act.keep: the fish is held in the stream. state: ready, load, fly, drift, back, fight, land, show, free, after, tie, done
 */
export class Day {
  constructor({ rng = Math.random, night = false, luck = 1, old = 0.5, on = () => {} } = {}) {
    Object.assign(this, { rng, night, luck, on })
    this.oldAt = rng() < old ? 1 + Math.floor(rng() * 2) : -1 // after so many fish the Old Master shows himself
    this.old = null
    this.oldSeen = this.oldLost = false
    this.gentle = 0
    this.left = DAY
    this.state = 'ready'
    this.t = 0 // seconds in this state
    this.power = 0
    this.lure = { o: 2, f: 0 }
    this.tension = 0
    this.caught = [] // { fish, keep, right, points, react }
    this.broken = this.lost = this.scared = this.jokes = 0
    this.patience = 0 // the longer nothing bites, the sooner it does
    this.calm = 0 // seconds until fish trust the lure again
    this.twitchT = 9
    this.rise = null
    this.riseT = 1.2
    this.bite = null
    this.n = 0 // how many have been on the hook
    this.jokeAt = rng() < 0.45 ? 1 + Math.floor(rng() * 2) : -1
  }
  set(state) {
    this.state = state
    this.t = 0
    this.on(state)
  }
  get score() {
    return Math.max(0, this.caught.reduce((s, c) => s + c.points, 0) - 8 * this.broken)
  }
  get good() {
    return this.caught.length
  }
  update(dt, act) {
    this.t += dt
    this.twitchT += dt
    const s = this.state
    if (s === 'done') return
    if (s !== 'land' && s !== 'show' && s !== 'free' && s !== 'after') this.left = Math.max(0, this.left - dt)
    this.rises(dt)
    this[s](dt, act)
  }
  // ---- fish that feed at the surface
  rises(dt) {
    const quiet = this.state === 'ready' || this.state === 'load' || this.state === 'fly' || this.state === 'drift'
    if (this.old) {
      const m = this.old
      m.age += dt
      if (m.age > m.next && quiet && !this.bite) {
        m.next = m.age + 5 + this.rng() * 2
        this.oldSeen = true
        this.on('roll', m)
      }
      if (m.age > 48) this.old = null
    } else if (this.oldAt >= 0 && this.good >= this.oldAt && this.state === 'ready' && this.left > 25) {
      this.oldAt = -1
      this.old = { ...LAIR, age: 0, next: 0.9 }
    }
    const r = this.rise
    if (r) {
      r.age += dt
      if (r.age > r.next) {
        r.next += 2.2 + this.rng() * 1.2
        this.on('rise', r)
      }
      if (r.age > 12) {
        this.rise = null
        this.riseT = 3 + this.rng() * 4
      }
    } else if ((this.riseT -= dt) < 0) {
      let b = null
      for (let i = 0; i < 9; i++) {
        const a = (this.rng() * 2 - 1) * 0.72,
          q = castTo(0.15 + this.rng() * (this.n ? 0.6 : 0.3), a), // the first one is near
          v = quality(q.o, q.f)
        if (!b || v > b.v) b = { ...q, v }
      }
      this.rise = { o: b.o, f: b.f, age: 0, next: 0 }
    }
  }
  // ---- casting
  ready(dt, act) {
    if (this.left <= 0) return this.set('done')
    if (act.tap) {
      this.power = 0
      this.set('load')
    }
  }
  load(dt, act) {
    this.power = clamp(this.t / 1.15, 0, 1)
    if (act.hold) return
    this.from = { ...this.lure }
    this.to = castTo(this.power, clamp(act.aim || 0, -ARC, ARC))
    this.time = 0.45 + 0.033 * Math.hypot(this.to.o, this.to.f)
    this.set('fly')
  }
  fly() {
    if (this.t < this.time) return
    this.lure = { ...this.to }
    this.drift0 = 0
    this.held = 0
    this.bite = null
    this.set('drift')
    this.on('splash', this.lure)
    // only a cast into the quiet water behind the stone moves the old one
    const m = this.old
    if (m && Math.hypot(this.lure.o - m.o, this.lure.f - m.f) < 1.7) this.calls(true)
  }
  // a shadow comes after the lure. A shy one turns away unless the lure twitches once
  calls(old = false) {
    const r = this.rng,
      first = !this.n && !this.tried
    this.bite = {
      old,
      come: (old ? 2.4 : first ? 1.3 : 1.5) + (first ? 0 : r() * 0.8),
      shy: !old && this.n > 0 && r() < 0.3,
      left: first ? 1 : Math.floor(r() * 2.4),
      t: 0,
      wait: 0.15,
      nib: -1,
      hit: false
    }
    this.tried = true
    this.on('follow', this.bite)
  }
  // ---- the lure in the stream
  get place() {
    const { o, f } = this.lure,
      r = this.rise
    return { q: quality(o, f), rise: !!r && Math.hypot(r.o - o, r.f - f) < 3 }
  }
  drift(dt, act) {
    const l = this.lure
    l.f += stream(l.o) * dt
    this.calm -= dt
    if (this.bite) return this.nibbles(dt, act)
    if (act.tap) {
      // now and then it looks alive, all the time it looks wrong
      this.hasty = this.twitchT < 0.4 ? (this.hasty || 0) + 1 : 0
      this.twitchT = 0
      l.o = Math.max(1.5, l.o - 0.16)
      this.on('twitch', l)
    }
    this.held = act.hold ? this.held + dt : 0
    if (this.held > 0.5 || l.f > 14.5 || l.o < 2 || this.left <= 0) return this.set('back')
    if (this.calm > 0 || this.t < 0.9) return
    const { q, rise } = this.place,
      alive = this.hasty > 2 ? 0.4 : this.twitchT < 1.6 ? 2.1 : 1
    this.patience += dt
    const wait = this.n ? 11 : 4.5, // the first one does not let us wait
      rate =
        (q * 0.13 * alive + (rise ? 0.9 : 0)) * this.luck +
        Math.max(0, this.patience - wait) * (this.n ? 0.1 : 0.2) +
        (this.n ? 0 : 0.9)
    if (this.rng() < rate * dt) this.calls()
  }
  // small dips first, then the real one
  nibbles(dt, act) {
    const b = this.bite
    b.t += dt
    if (b.come > 0) {
      b.come -= dt
      if (act.tap) {
        this.twitchT = 0
        this.on('twitch', this.lure)
        b.shy = false
        b.come = Math.min(b.come, 0.55)
      }
      if (b.come > 0) return
      b.t = 0
      if (!b.shy) return
      this.bite = null
      this.calm = 1.2
      return this.on('shy')
    }
    if (b.hit) {
      if (act.tap) return this.hook(b.t, b.old)
      if (b.t > STRIKE) {
        this.bite = null
        this.calm = 2.5
        this.patience = 5
        this.on('late')
      }
      return
    }
    // a tap that was on its way when the dip began does no harm
    if (act.tap && b.nib >= 0 && this.t - b.at > 0.2) {
      this.bite = null
      this.scared++
      this.calm = 2.5
      this.patience = 5
      return this.on('early')
    }
    if (b.t < b.wait) return
    b.t = 0
    if (b.left-- > 0) {
      b.nib = (b.nib < 0 ? 0 : b.nib) + 1
      b.at = this.t
      b.wait = 0.75 + this.rng() * 0.8
      this.on('nibble', this.lure)
    } else {
      b.hit = true
      this.on('bite', this.lure)
    }
  }
  next(old) {
    const k = this.n++,
      r = this.rng
    if (old) return makeFish('old', r)
    if (k === this.jokeAt) return makeFish(r() < 0.55 ? 'boot' : 'bell', r)
    if (!this.good) return makeFish('trout', r, { wild: true, small: true, kind: 'jumper' }) // the one that teaches
    const c = r()
    if (this.night && c < 0.4) return makeFish('zander', r)
    if (this.caught.every((q) => q.fish.wild) && c < 0.85) return makeFish(c < 0.5 ? 'rainbow' : 'trout', r)
    return c < 0.2 ? makeFish('perch', r) : c < 0.4 ? makeFish('rainbow', r) : makeFish('trout', r, { wild: c < 0.78 })
  }
  hook(react, old) {
    const fish = this.next(old),
      l = this.lure
    if (old) this.old = null
    this.bite = null
    this.patience = 0
    this.fish = {
      ...fish,
      react,
      r: Math.hypot(l.o, l.f),
      a: Math.atan2(l.f, l.o),
      side: l.f > 0 ? -1 : 1,
      wind: 1, // what it has left
      mode: 'swim',
      m: 0,
      len: 0.7,
      up: 0,
      moves: 0,
      good: 0,
      all: 0,
      rude: 0
    }
    this.tension = 0.55
    this.hot = this.slack = 0
    this.lean = 0
    this.set('fight')
    this.on('hook', this.fish)
    if (!fish.joke) this.turn('run') // it feels the hook
  }
  // ---- the fight
  turn(mode) {
    const q = this.fish,
      r = this.rng
    q.mode = mode
    q.m = 0
    q.moves++
    q.len =
      mode === 'run'
        ? (q.moves < 2 ? 0.9 : 1.1 + r() * 0.9) * (KINDS[q.kind].long || 1)
        : mode === 'jump'
          ? 0.95
          : mode === 'sulk'
            ? 3.4 + r() * 1.4
            : 1.7 + r() * 1.5
    if (r() < 0.6) q.side *= -1
    this.on(mode, q)
  }
  fight(dt, act) {
    const q = this.fish
    this.lean += (clamp(act.lean || 0, -1, 1) - this.lean) * Math.min(1, dt * 8)
    const tired = q.wind < 0.28,
      side = Math.abs(this.lean) > 0.5
    // one that lies at the bottom is woken from the side
    q.m += dt * (q.mode === 'sulk' && side ? 2.4 : 1)
    if (q.m > q.len) {
      if (q.joke || q.mode !== 'swim') this.turn('swim')
      else if (tired) this.turn(this.rng() < 0.15 ? 'run' : 'swim')
      else {
        const c = this.rng(),
          k = KINDS[q.kind],
          up = q.r > 4 ? k.jump : 0
        // the first move of a jumper is a jump: one sees at once who it is
        this.turn(
          c < up || (q.moves < 3 && k.jump > 0.5 && q.r > 4)
            ? 'jump'
            : c < up + k.sulk
              ? 'sulk'
              : c < up + k.sulk + k.run || !k.sulk
                ? 'run'
                : 'swim'
        )
      }
    }
    const against = -q.side * this.lean, // 1: the rod leans away from where the fish goes
      base = { swim: tired ? 0.2 : 0.3, run: 0.64, jump: 0.36, sulk: 0.42 }[q.mode] * (0.75 + 0.5 * q.pull),
      reel = act.hold ? { swim: 0.33, run: 0.4, jump: 0.62, sulk: 0.45 }[q.mode] : q.mode === 'sulk' ? 0 : -0.12,
      goal = clamp(base + reel + (q.joke ? 0 : 0.06 * against), 0.02, 1.15)
    // the first one forgives, the others take what one gives them
    const kind = this.n < 2 || q.joke
    this.tension +=
      (goal - this.tension) * Math.min(1, dt * (goal > this.tension ? (q.mode === 'run' && !kind ? 6 : 3.4) : 4.6))
    // it shakes its head: a jerk in the rod, and who keeps the line too tight feels what that means
    if (!kind && q.mode !== 'jump' && !tired && this.rng() < dt * (q.id === 'old' ? 0.55 : 0.28)) {
      this.tension += 0.1 + 0.24 * q.pull * (0.6 + 0.4 * this.rng())
      this.on('jerk', q)
    }
    const T = this.tension
    q.up = q.mode === 'jump' ? Math.sin(Math.min(1, q.m / q.len) * Math.PI) : 0
    // line in and out
    let v = 0.15
    if (q.mode === 'run') v = (1.5 + q.pull) * (1 - 0.4 * Math.max(0, against)) * (act.hold ? 0.6 : 1)
    else if (q.mode === 'sulk') v = 0
    else if (act.hold && T < 0.95) v = -(1.75 - 0.55 * q.pull) * (tired ? 1.35 : 1)
    q.r = clamp(q.r + v * dt, 2, 29)
    this.reeling = act.hold && v < 0 ? 1 : 0
    this.out = Math.max(0, v)
    // sideways
    const w =
      (q.joke ? 0.3 : q.mode === 'run' ? 1.9 : q.mode === 'sulk' ? 0.15 : 0.9) *
      (tired ? 0.6 : 1) *
      (1 - 0.5 * Math.max(0, against))
    q.a += ((q.side * w) / Math.max(4, q.r)) * dt
    if (Math.abs(q.a) > 0.95) {
      q.a = clamp(q.a, -0.95, 0.95)
      q.side = -Math.sign(q.a)
    }
    q.a = Math.min(q.a, Math.asin(clamp(14.5 / q.r, 0, 1))) // not under the bridge
    this.lure.o = q.r * Math.cos(q.a)
    this.lure.f = q.r * Math.sin(q.a)
    const inside = T > ZONE[0] && T < ZONE[1]
    q.all += dt
    if (inside) q.good += dt
    q.wind -=
      ((inside ? 1 : 0.35) * (1 + 0.6 * Math.max(0, against)) * dt) /
      (q.joke ? 3 : q.id === 'old' ? 27 : 11 + 11 * q.pull)
    // too tight, too loose
    this.hot = T > 0.86 ? this.hot + dt * (1 + (T - 0.86) * 4) : Math.max(0, this.hot - dt * 1.5)
    this.slack = T < 0.21 ? this.slack + dt * (q.joke ? 0.4 : 1) : Math.max(0, this.slack - dt * 2)
    if (this.hot > (kind ? 1.3 : q.id === 'old' ? 0.42 : 0.75)) {
      this.broken++
      this.oldLost ||= q.id === 'old'
      this.fish = null
      this.lure = { o: 2, f: 0 }
      this.tension = 0
      this.set('tie')
      return this.on('snap')
    }
    // who pulls while it is in the air pulls the hook out
    q.rude = q.mode === 'jump' && act.hold && q.m > 0.2 ? q.rude + dt : 0
    if (this.slack > (q.react < QUICK ? 2.4 : 1.7) || q.rude > (kind ? 0.7 : 0.38)) {
      this.why = q.rude ? 'jump' : 'slack'
      this.lost++
      this.oldLost ||= q.id === 'old'
      this.fish = null
      this.tension = 0
      this.patience = 4
      this.set('back')
      return this.on('off')
    }
    if (q.r < 2.7) {
      if (q.wind < 0.32) return this.set('land')
      // it has seen the bank
      if (q.mode !== 'run') this.turn('run')
    }
  }
  tie() {
    if (this.t > 3) this.set('ready')
  }
  back(dt) {
    const l = this.lure,
      d = Math.hypot(l.o, l.f),
      k = Math.max(0, d - 9 * dt) / (d || 1)
    l.o *= k
    l.f *= k
    if (d < 2.3) this.set('ready')
  }
  land() {
    if (this.t > LAND) this.set('show')
  }
  show() {}
  choose(keep) {
    if (this.state !== 'show' || this.t < 1.3) return false
    const fish = this.fish,
      ok = right(fish, keep),
      steady = fish.all ? fish.good / fish.all : 0,
      p = points(fish, keep, fish.react, steady)
    this.last = { fish, steady, keep: !!keep && ok, right: ok, points: p, react: fish.react }
    fish.joke ? this.jokes++ : this.caught.push(this.last)
    this.strength = 0
    this.held = this.strongT = 0
    this.set(fish.joke || this.last.keep ? 'after' : 'free')
    return true
  }
  // held upright against the stream until its tail works again; then one only has to open the hands
  free(dt, act) {
    if (this.t < LEND) return
    const k = !!act.keep,
      was = this.strength
    this.strength = Math.min(1, was + dt * (k ? 0.5 : 0.16))
    if (this.strength >= 1 && was < 1) this.on('strong')
    if (k) this.held += dt
    if (this.strength < 1) {
      if (!k && this.held > 0.25) {
        // let go too soon: it leans on its side, the hands take it again
        this.strength = Math.max(0, this.strength - 0.12)
        this.on('weak')
      }
      if (!k) this.held = 0
      return
    }
    this.strongT += dt
    if (k ? this.strongT < 2.6 : this.strongT < 0.7 && !this.held) return
    this.last.gentle = this.held > 0.6 && !k && this.strongT < 1.5
    if (this.last.gentle && !this.last.fish.joke) {
      this.gentle++
      this.last.points += GENTLE
    }
    this.set('after')
  }
  after() {
    if (this.t < 3.1) return
    this.fish = null
    this.lure = { o: 2, f: 0 }
    this.set(this.good >= CATCH ? 'done' : 'ready')
  }
  done() {}
  /** what would have brought the next star: [what, points still missing], or nothing at three stars */
  missing() {
    const gap = LIMITS.find((l) => this.score < l) - this.score,
      c = this.caught
    if (!(gap > 0)) return null
    const wrong = c.find((q) => !q.right)
    if (wrong && points(wrong.fish, false, wrong.react, wrong.steady) - wrong.points >= gap) return ['wrong', gap]
    if (this.broken && c.length < CATCH) return ['broken', gap]
    if (this.broken * 8 >= gap) return ['broken', gap]
    if (c.filter((q) => q.react >= QUICK).length * 8 >= gap) return ['quick', gap]
    if (c.filter((q) => !q.keep && !q.gentle).length * GENTLE >= gap) return ['gentle', gap]
    if (c.length < CATCH) return ['more', gap]
    return [c.reduce((s, q) => s + 1 - q.steady, 0) * STEADY >= gap ? 'steady' : 'big', gap]
  }
  result() {
    const c = this.caught,
      big = c.reduce((a, b) => (!a || b.fish.cm > a.fish.cm ? b : a), null)
    return {
      stars: starsOf(this.score, LIMITS),
      score: this.score,
      longest: big?.fish || null,
      wildBack: c.filter((q) => q.fish.wild && q.right).length,
      wrong: c.filter((q) => !q.right).length,
      kept: c.filter((q) => q.keep).length,
      quick: c.filter((q) => q.react < QUICK).length,
      broken: this.broken,
      gentle: this.gentle,
      old: c.some((q) => q.fish.id === 'old') ? 'met' : this.oldLost ? 'lost' : this.oldSeen ? 'seen' : '',
      missing: this.missing(),
      lost: this.lost,
      n: c.length
    }
  }
}
