import { BAT, GROUND, PIN, World, bat, pin, point } from './physics.js'

// The rules of our short kyykkä: where the pins stand, what a throw does, what the pins cost, how good the students are, the stars.
// The thrower stands at z = 0 and throws to -z. No three.js here: tests/moment-kyykka.test.js
export const GREEN = [0.66, 0.79], // the power of a sweep that meets the front row at half its height
  FRONT = -8, // the front line of the far square
  SIDE = 5, // metres, both squares
  LINE = 0.05,
  HALF = SIDE / 2,
  BACK = FRONT - SIDE,
  ROUNDS = [{ bats: 2 }, { bats: 6 }],
  // how the pins of a match stand, [x, metres behind the front line, how many on top of each other]
  SETS = {
    warm: [
      [-0.36, 0, 2],
      [-0.12, 0, 2],
      [0.12, 0, 2],
      [0.36, 0, 2]
    ],
    pairs: [-1.25, -0.75, -0.25, 0.25, 0.75, 1.25].map((x) => [x, 0, 2]),
    wall: [
      [-1.5, 0, 1],
      [-0.3, 0, 2],
      [-0.15, 0, 3],
      [0, 0, 1],
      [0.15, 0, 2],
      [0.3, 0, 2],
      [1.5, 0, 1]
    ],
    towers: [
      [-0.95, 0, 2],
      [-0.15, 0, 4],
      [0.15, 0, 4],
      [0.95, 0, 2]
    ],
    lone: [
      [-1, 0, 2],
      [-0.5, 0, 2],
      [0, 0, 2],
      [0.5, 0, 2],
      [1, 0, 2],
      [-0.55, 2.6, 1],
      [0.55, 2.6, 1]
    ]
  },
  TYPES = ['sweep', 'lob'],
  TIRED = 8 // seconds somebody can hold the bat up before it slips
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))

/** numbers that are the same every time */
export function dice(seed) {
  let s = seed | 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const INSET = 0.13 // the front row stands just inside the line
export function field(set, snow) {
  const w = new World(snow ? GROUND.snow : GROUND.grass)
  for (const [x, back, n] of SETS[set])
    for (let k = 0; k < n; k++) w.pins.push(pin(x, PIN.h * (0.5 + k), FRONT - INSET - back))
  return w
}
/** 2 inside the square, 1 on its line (a "pappi"), 0 outside */
export function cost(p) {
  const x = Math.abs(p.x) - HALF,
    z = Math.abs(p.z - (FRONT + BACK) / 2) - HALF,
    d = Math.max(x, z),
    // a lying pin is longer than a standing one
    r = PIN.r + (PIN.h / 2 - PIN.r) * (1 - Math.abs(p.a[1]))
  return p.gone || d > r ? 0 : d > -r - LINE ? 1 : 2
}
export const points = (w) => w.pins.reduce((s, p) => s + cost(p), 0)
/** pins outside the square are out of the game, the bat too. Gives how many went out */
export function tidy(w) {
  let n = 0
  for (const p of w.pins)
    if (!p.gone && !cost(p)) {
      p.gone = true
      n++
    }
  return n
}
/** 0..1 and back again while the key is held, like a pendulum */
export const swing = (t, slow = 1) => (1 - Math.cos((Math.PI * t) / (1.3 * slow))) / 2
const SWEEP = { y: 0.62, up: 0.82, v: (p) => 8 + 15.5 * p, t: 0.4 } // after 0.4 s it has come down to the height of a pin
/** metres from the thrower to the place where a throw strikes */
export const landing = (power, type = 'lob') =>
  type === 'lob' ? 6.4 + 7.6 * clamp(power) : 0.5 + SWEEP.v(clamp(power)) * SWEEP.t
/** the power that strikes so far away */
export const powerFor = (far, type) => clamp(type === 'lob' ? (far - 6.45) / 7.6 : (far - 7.7) / 6.2 + 0.645, 0.05)
/**
 * The bat as it leaves the hand. type: sweep (low and flat, turning like a rotor, it takes the front row if it comes in just over the
 * grass) or lob (over the front row, it comes down on one spot). aim: radians to the right. off: -1..1, three small errors of the hand
 */
export function launch({ type, aim, power, x = 0, off = [0, 0, 0], back = false }) {
  const b = bat(),
    p = clamp(power),
    s = Math.sin(aim),
    c = Math.cos(aim)
  if (type === 'lob') {
    const far = landing(p) - 0.5,
      high = 1.15,
      up = 0.95, // tangent of the angle
      // far = v t and 0.06 = high + up v t - g t²/2
      t = Math.sqrt((2 * (high + up * far - 0.06)) / 9.81),
      v = far / t
    Object.assign(b, { x: x + s * 0.5, y: high, z: -c * 0.5, vx: s * v, vy: up * v, vz: -c * v })
    point(b, c, 0, s)
    // a slow cartwheel that is level again when it lands
    const w = (2 * Math.PI) / t + off[2] * 0.16
    b.wx = s * w
    b.wz = -c * w
    return b
  }
  const v = SWEEP.v(p),
    t = (-FRONT - 0.5) / c / v
  Object.assign(b, { x: x + s * 0.5, y: SWEEP.y, z: -c * 0.5, vx: s * v, vy: SWEEP.up + off[2] * 0.08, vz: -c * v })
  const k = back ? -1 : 1 // backhand: the handle is on the other side and it turns the other way
  point(b, k * c, 0.03 * off[1], k * s)
  b.wy = (k * ((p > 0.4 ? 2 : 3) * Math.PI)) / t + off[0] * 0.3 // broadside again when it comes to the front line
  return b
}
/** a bat that waits on the grass */
export const ready = (x, z = 2.6) => point(Object.assign(bat(), { x, y: BAT.r, z }), 0.06 * Math.sin(x * 40), 0, -1)
/** the bat that slipped: a high arc to somewhere behind */
export function slip(r) {
  const b = bat()
  Object.assign(b, {
    x: 0.3,
    y: 1.7,
    z: 0.4,
    vx: -1.3 - r() * 0.5,
    vy: 4.4,
    vz: 3.1 + r() * 0.6,
    wx: 8,
    wy: 2,
    wz: 1.5
  })
  return point(b, 0.2, 1, 0.3)
}
/** where a throw should go: the spot with the most to win, for the students and for the bot of the tests */
export function best(w) {
  const left = w.pins.filter((p) => cost(p))
  let top = null
  for (const a of left) {
    let n = 0,
      x = 0
    for (const p of left)
      if (Math.abs(p.x - a.x) < 0.5 && Math.abs(p.z - a.z) < 0.7) {
        n += cost(p)
        x += p.x * cost(p)
      }
    if (!top || n > top.n + 0.1) top = { n, x: x / n, z: a.z }
  }
  return top
}
/** a throw at a spot with a hand of so much skill (0..1) */
export function attempt(w, r, skill) {
  const to = best(w)
  if (!to) return null
  const miss = () => (r() + r() - 1) * (1 - skill),
    far = Math.hypot(to.x, to.z),
    type = to.z < FRONT - 0.8 ? 'lob' : 'sweep',
    off = [miss() * 2, miss() * 2, miss() * 2],
    aim = Math.atan2(to.x, -to.z) + miss() * 0.11,
    power = clamp(powerFor(far, type) + miss() * (type === 'lob' ? 0.14 : 0.3), 0.05)
  return { type, aim, power, off }
}
/**
 * The throw of the students. Each one of them is an honest throw; out of a few, the one is taken that keeps the match close: they
 * should lie a little behind or ahead of the player, never far.
 */
export function* planning(w, seed, aim, tries = 3) {
  const r = dice(seed)
  let pick = null
  for (let i = 0; i < tries; i++) {
    const shot = attempt(w, r, 0.35 + 0.6 * r())
    if (!shot) return null
    const c = w.clone()
    c.throw(launch(shot))
    yield* ahead(c)
    const left = points(c),
      off = Math.abs(left - aim) + (left > aim ? 0 : 0.6)
    if (!pick || off < pick.off) pick = { shot, left, off }
  }
  return pick
}
/** a throw to its end in small bites, so that no picture of the game has to wait for it */
export function* ahead(w, most = 4.5) {
  yield* story(w, most)
  return points(w)
}
/** how far outside (+) or inside (-) the square a pin lies, metres */
export const edge = (p) => Math.max(Math.abs(p.x) - HALF, Math.abs(p.z - (FRONT + BACK) / 2) - HALF)
/**
 * The same, and what is worth telling about it: points left, how many went out, and the last one: { i, t0, t1 } when one pin still
 * rolls or rocks beside the line after the others have come to rest, so that nobody knows yet whether it goes out
 */
export function* story(w, most = 4.5) {
  const n = w.pins.length,
    end = new Float32Array(n),
    first = new Float32Array(n),
    was = w.pins.map(cost)
  let k = 0
  while (!w.still && w.t < most) {
    w.step()
    w.pins.forEach((p, i) => {
      if (p.sleep || p.gone) return
      end[i] = w.t
      first[i] ||= w.t
    })
    if (++k % 24 === 0) yield
  }
  w.halt()
  let last = -1,
    other = 0
  for (let i = 0; i < n; i++) if (was[i] && end[i] > (last < 0 ? 0 : end[last])) last = i
  if (last >= 0) {
    const a = w.pins[last]
    if (Math.abs(edge(a)) < 0.4)
      for (let i = 0; i < n; i++) {
        // another pin that still moves near the line would steal the show
        if (i !== last && was[i] && Math.abs(edge(w.pins[i])) < 0.8) other = Math.max(other, end[i])
      }
    else last = -1
  }
  const t1 = last < 0 ? 0 : end[last],
    t0 = Math.max(other, t1 - 0.85, first[last] || 0)
  return {
    left: points(w),
    out: w.pins.reduce((s, p, i) => s + (was[i] && !cost(p) ? 1 : 0), 0),
    last: last >= 0 && t1 > 0.9 && t1 - t0 > 0.3 ? { i: last, t0, t1, cost: cost(w.pins[last]) } : null
  }
}
export const all = (gen) => {
  let r
  while (!(r = gen.next()).done);
  return r.value
}
export const rival = (...o) => all(planning(...o))
/** what the students want to have left after their throw i of n: half their own usual pace, half that of the player */
export function pace(i, n, all, mine) {
  const usual = all * (1 - (0.8 * (i + 1)) / n),
    next = Math.max(0, mine - (i ? (all - mine) / i : all / n))
  return i ? (usual + next) / 2 : usual
}
/** the result: points left (fewer is better), bats not used count one each for a clear square */
export function verdict({ left, all, theirs, bats, theirBats = 0 }) {
  const mine = left - (left ? 0 : bats),
    other = theirs - (theirs ? 0 : theirBats),
    won = mine < other,
    even = mine === other,
    good = left <= all * 0.4,
    clear = !left
  return {
    won,
    even,
    clear,
    stars: +good + +(won || even) + +(clear && (won || even)),
    score: all - left + bats * 2 + (won ? 5 : 0)
  }
}
export { BAT, PIN }
