import { BAT, GROUND, PIN, World, bat, pin, point } from './physics.js'

// The rules of our short kyykkä: where the pins stand, what a throw does, what the pins cost, how good the students are, the stars.
// The thrower stands at z = 0 and throws to -z. No three.js here: tests/moment-kyykka.test.js
export const GREEN = [0.72, 0.85], // the power of a sweep that comes in just over the grass
  FRONT = -8, // the front line of the far square
  SIDE = 5, // metres, both squares
  LINE = 0.05,
  HALF = SIDE / 2,
  BACK = FRONT - SIDE,
  ROUNDS = [
    { bats: 3, stacks: 4, gap: 0.5 },
    { bats: 6, stacks: 6, gap: 0.5 }
  ],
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
/** pins in stacks of two along the front line, just inside it */
export function stacks(n, gap) {
  const out = []
  for (let i = 0; i < n; i++)
    for (const k of [0, 1]) out.push(pin((i - (n - 1) / 2) * gap, PIN.h * (0.5 + k), FRONT - 0.09))
  return out
}
export function field(round, snow) {
  const w = new World(snow ? GROUND.snow : GROUND.grass),
    { stacks: n, gap } = ROUNDS[round]
  w.pins = stacks(n, gap)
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
/** 0..1 and back again while the key is held */
export const swing = (t, slow = 1) => {
  const u = (t / (1.3 * slow)) % 2
  return u < 1 ? u : 2 - u
}
/** how far a steep throw flies before it comes down, metres from the thrower */
export const landing = (power) => 6.4 + 7.6 * clamp(power)
/**
 * The bat as it leaves the hand. type: sweep (low and flat, turning like a rotor, it takes the front row if it comes in just over the
 * grass) or lob (over the front row, it comes down on one spot). aim: radians to the right. off: -1..1, three small errors of the hand
 */
export function launch({ type, aim, power, x = 0, off = [0, 0, 0] }) {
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
  const v = 8.5 + 12.5 * p,
    t = (-FRONT - 0.5) / c / v
  Object.assign(b, { x: x + s * 0.5, y: 0.62, z: -c * 0.5, vx: s * v, vy: 0.82 + off[2] * 0.08, vz: -c * v })
  point(b, c, 0.03 * off[1], s)
  b.wy = ((p > 0.4 ? 2 : 3) * Math.PI) / t + off[0] * 0.3 // broadside again when it comes to the front line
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
    power = clamp((type === 'lob' ? (far - 6.5) / 7.6 : 0.785) + miss() * (type === 'lob' ? 0.14 : 0.3), 0.05)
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
  let k = 0
  while (!w.still && w.t < most) {
    w.step()
    if (++k % 24 === 0) yield
  }
  w.halt()
  return points(w)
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
    good = left <= all * 0.5,
    clear = left <= 1
  return {
    won,
    even,
    clear,
    stars: +good + +(won || even) + +(clear && (won || even)),
    score: all - left + bats * 2 + (won ? 5 : 0)
  }
}
export { BAT, PIN }
