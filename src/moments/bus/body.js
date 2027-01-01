// A person for physics.js: fifteen balls with bones between them. He is not a sack: the arms go up to catch the fall, knees and elbows
// bend only one way, and the back holds. No three.js here. Left and right are those of the person, who looks ahead = left × up.
const { sqrt, hypot, max, min } = Math
export const JOINTS = 'head neck lsh rsh lel rel lha rha belly lhip rhip lkn rkn lft rft'.split(' ')
const J = Object.fromEntries(JOINTS.map((k, i) => [k, i]))
// radius, share of the weight
const BALL = {
  head: [0.105, 5],
  neck: [0.115, 15],
  lsh: [0.075, 4],
  rsh: [0.075, 4],
  lel: [0.048, 2.2],
  rel: [0.048, 2.2],
  lha: [0.05, 1.6],
  rha: [0.05, 1.6],
  belly: [0.13, 15],
  lhip: [0.1, 8],
  rhip: [0.1, 8],
  lkn: [0.062, 4.6],
  rkn: [0.062, 4.6],
  lft: [0.055, 2.6],
  rft: [0.055, 2.6]
}
const BONES = [
  ['neck', 'head'],
  ['lsh', 'lel'],
  ['lel', 'lha'],
  ['rsh', 'rel'],
  ['rel', 'rha'],
  ['lhip', 'lkn'],
  ['lkn', 'lft'],
  ['rhip', 'rkn'],
  ['rkn', 'rft']
]
/** at: { head: [x, y, z], … } for all JOINTS. long: how long the bones are, the same kind of list for the person standing upright */
export function person(W, at, long = at, o = {}) {
  const b = W.add(
    JOINTS.map((k) => [...at[k], BALL[k][0], BALL[k][1]]),
    { m: 74, mu: 0.5, bounce: 0.08, stiff: 0, drag: 0.25, least: 1.4, kind: 'person', ...o }
  )
  if (!b) return null
  const i = (k) => b.at[J[k]],
    far = (p, q) => hypot(long[p][0] - long[q][0], long[p][1] - long[q][1], long[p][2] - long[q][2])
  b.long = long
  // the back: chest and hips hold, the waist gives way
  const shape = (list, stiff) => {
    // learned from the upright person, not from how he sits now
    const keep = list.map((k) => [W.x[i(k)], W.y[i(k)], W.z[i(k)]])
    list.forEach((k) => ([W.x[i(k)], W.y[i(k)], W.z[i(k)]] = long[k]))
    const g = W.group(b, list.map(i), stiff)
    list.forEach((k, n) => ([W.x[i(k)], W.y[i(k)], W.z[i(k)]] = keep[n]))
    // it is turned already when it begins
    for (let n = 0; n < 12; n++) turned(W, g)
  }
  shape(['neck', 'lsh', 'rsh', 'belly'], 0.5)
  shape(['belly', 'lhip', 'rhip'], 0.4)
  shape(['neck', 'lsh', 'rsh', 'belly', 'lhip', 'rhip'], 0.14)
  for (const [p, q] of BONES) W.link(b, i(p), i(q), far(p, q))
  const least = (p, q, d) => W.link(b, i(p), i(q), d, 0.5, -1)
  for (const s of ['l', 'r']) {
    least(s + 'sh', s + 'ha', 0.42 * (far(s + 'sh', s + 'el') + far(s + 'el', s + 'ha')))
    least(s + 'hip', s + 'ft', 0.4 * (far(s + 'hip', s + 'kn') + far(s + 'kn', s + 'ft')))
    least(s + 'kn', 'neck', 0.34)
    least(s + 'el', 'belly', 0.2)
    least('head', s + 'sh', 0.82 * far('head', s + 'sh'))
  }
  least('head', 'belly', 0.84 * far('head', 'belly'))
  least('lkn', 'rkn', 0.13)
  least('lft', 'rft', 0.12)
  b.brace = 1 // how much he does himself: 1 while he falls, less when he lies
  b.tone = (h) => tone(W, b, h)
  return b
}
// one look for the turn of a group, without moving its balls
function turned(W, g) {
  const s = g.stiff
  g.stiff = 0
  W.shape(g)
  g.stiff = s
}
const A = [0, 0, 0],
  U = [0, 0, 0],
  F = [0, 0, 0]
/** the axes of the chest: left, up, ahead */
export function chest(W, b, l = A, u = U, f = F) {
  const { x, y, z } = W,
    at = b.at,
    p = at[J.lsh],
    q = at[J.rsh],
    n = at[J.neck],
    m = at[J.belly]
  l[0] = x[p] - x[q]
  l[1] = y[p] - y[q]
  l[2] = z[p] - z[q]
  u[0] = x[n] - x[m]
  u[1] = y[n] - y[m]
  u[2] = z[n] - z[m]
  unit(l)
  unit(u)
  cross(l, u, f)
  unit(f)
  cross(u, f, l)
  return [l, u, f]
}
function unit(v) {
  const k = 1 / (sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1)
  v[0] *= k
  v[1] *= k
  v[2] *= k
  return v
}
function cross(a, b, o) {
  const x = a[1] * b[2] - a[2] * b[1],
    y = a[2] * b[0] - a[0] * b[2]
  o[2] = a[0] * b[1] - a[1] * b[0]
  o[0] = x
  o[1] = y
  return o
}
function tone(W, b) {
  const { x, y, z } = W,
    at = b.at,
    [l, u, f] = chest(W, b)
  const bend = (a, m, c, way, k) => {
    // the joint m between a and c stands out to one side only
    const dx = x[m] - (x[a] + x[c]) / 2,
      dy = y[m] - (y[a] + y[c]) / 2,
      dz = z[m] - (z[a] + z[c]) / 2,
      s = (dx * f[0] + dy * f[1] + dz * f[2]) * way
    if (s > 0.03) return
    const p = (0.03 - s) * k * way
    x[m] += f[0] * p
    y[m] += f[1] * p
    z[m] += f[2] * p
    for (const i of [a, c]) {
      x[i] -= (f[0] * p) / 2
      y[i] -= (f[1] * p) / 2
      z[i] -= (f[2] * p) / 2
    }
  }
  bend(at[J.lhip], at[J.lkn], at[J.lft], 1, 0.16)
  bend(at[J.rhip], at[J.rkn], at[J.rft], 1, 0.16)
  bend(at[J.lsh], at[J.lel], at[J.lha], -1, 0.1)
  bend(at[J.rsh], at[J.rel], at[J.rha], -1, 0.1)
  const k = 0.012 * b.brace
  if (k < 1e-4) return
  const n = at[J.neck],
    w = b.wave || 0
  for (const [i, s] of [
    [at[J.lha], 1],
    [at[J.rha], -1]
  ]) {
    // hands in front of the face, one higher than the other
    const fl = s * 0.25,
      fu = 0.12 + 0.16 * Math.sin(w + s * 1.4 + b.age * 7),
      ff = 0.36
    x[i] += (x[n] + l[0] * fl + u[0] * fu + f[0] * ff - x[i]) * k
    y[i] += (y[n] + l[1] * fl + u[1] * fu + f[1] * ff - y[i]) * k
    z[i] += (z[n] + l[2] * fl + u[2] * fu + f[2] * ff - z[i]) * k
  }
}
/** an upright person of this height, feet at 0 0 0, who looks to -z (ahead in the bus). For tests and as a fallback */
export function upright(h = 1.75) {
  const k = h / 1.75,
    p = (x, y, z) => [x * k, y * k, z * k]
  return {
    head: p(0, 1.63, -0.03),
    neck: p(0, 1.4, 0),
    lsh: p(-0.17, 1.42, 0),
    rsh: p(0.17, 1.42, 0),
    lel: p(-0.2, 1.14, 0.02),
    rel: p(0.2, 1.14, 0.02),
    lha: p(-0.21, 0.88, -0.03),
    rha: p(0.21, 0.88, -0.03),
    belly: p(0, 1.1, 0),
    lhip: p(-0.1, 0.94, 0),
    rhip: p(0.1, 0.94, 0),
    lkn: p(-0.11, 0.51, -0.03),
    rkn: p(0.11, 0.51, -0.03),
    lft: p(-0.11, 0.09, 0.02),
    rft: p(0.11, 0.09, 0.02)
  }
}
export const clampTo = (v, a, b) => max(a, min(b, v))
