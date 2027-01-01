import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { dress } from './kit.js'

// Fish of Tammerkoski, built and painted here. One metre long, the head at +x, the back up; scaled to the centimetres of the catch.
// The body is a row of ovals, in the head cut along the mouth so that the jaw can move. One flank is painted and used on both sides.
// The fins are a mesh of their own: thin, with rays, and the light comes through them.
const W = 1024,
  H = 512,
  FL = 440, // the flank; below it lie the eye and the dark of the mouth
  END = 0.885,
  JAW = 0.082,
  { sin, cos, PI, min, max } = Math,
  // from the nose to the root of the tail: place, half height above and below the middle, half width
  SHAPE = {
    trout: [
      [0, 0.004, 0.004, 0.003],
      [0.006, 0.0125, 0.011, 0.011],
      [0.02, 0.0215, 0.018, 0.0195],
      [0.045, 0.033, 0.027, 0.0285],
      [0.08, 0.0455, 0.039, 0.037],
      [0.13, 0.06, 0.056, 0.046],
      [0.19, 0.074, 0.073, 0.052],
      [0.27, 0.0865, 0.088, 0.0565],
      [0.37, 0.094, 0.097, 0.058],
      [0.47, 0.0915, 0.094, 0.055],
      [0.58, 0.08, 0.079, 0.0465],
      [0.68, 0.0635, 0.059, 0.0355],
      [0.77, 0.048, 0.043, 0.0245],
      [0.83, 0.0415, 0.037, 0.0165],
      [0.86, 0.042, 0.038, 0.011],
      [0.885, 0.046, 0.043, 0.006]
    ],
    perch: [
      [0, 0.004, 0.004, 0.003],
      [0.006, 0.012, 0.012, 0.011],
      [0.02, 0.022, 0.021, 0.02],
      [0.045, 0.037, 0.034, 0.03],
      [0.08, 0.057, 0.05, 0.04],
      [0.13, 0.088, 0.071, 0.051],
      [0.19, 0.118, 0.089, 0.059],
      [0.27, 0.137, 0.106, 0.064],
      [0.37, 0.138, 0.114, 0.064],
      [0.47, 0.124, 0.107, 0.058],
      [0.58, 0.1, 0.085, 0.046],
      [0.68, 0.072, 0.057, 0.033],
      [0.77, 0.047, 0.039, 0.021],
      [0.83, 0.039, 0.034, 0.014],
      [0.86, 0.039, 0.035, 0.01],
      [0.885, 0.042, 0.038, 0.006]
    ],
    zander: [
      [0, 0.004, 0.004, 0.003],
      [0.006, 0.01, 0.01, 0.01],
      [0.02, 0.017, 0.017, 0.017],
      [0.045, 0.026, 0.025, 0.025],
      [0.08, 0.038, 0.036, 0.033],
      [0.13, 0.055, 0.05, 0.041],
      [0.19, 0.071, 0.063, 0.048],
      [0.27, 0.083, 0.076, 0.053],
      [0.37, 0.084, 0.082, 0.053],
      [0.47, 0.078, 0.077, 0.049],
      [0.58, 0.067, 0.061, 0.04],
      [0.68, 0.054, 0.046, 0.029],
      [0.77, 0.042, 0.034, 0.019],
      [0.83, 0.035, 0.03, 0.013],
      [0.86, 0.035, 0.031, 0.009],
      [0.885, 0.037, 0.034, 0.006]
    ]
  }
SHAPE.rainbow = SHAPE.old = SHAPE.trout
// a smooth line through the rows above
const row = (P, s, k) => {
  let i = 1
  while (i < P.length - 1 && P[i][0] < s) i++
  const a = P[max(0, i - 2)],
    b = P[i - 1],
    c = P[i],
    d = P[min(P.length - 1, i + 1)],
    h = c[0] - b[0],
    t = (s - b[0]) / h,
    m0 = (h * (c[k] - a[k])) / (c[0] - a[0] || h),
    m1 = (h * (d[k] - b[k])) / (d[0] - b[0] || h)
  return (
    (2 * t ** 3 - 3 * t * t + 1) * b[k] +
    (t ** 3 - 2 * t * t + t) * m0 +
    (3 * t * t - 2 * t ** 3) * c[k] +
    (t ** 3 - t * t) * m1
  )
}
const salmon = (id) => id === 'trout' || id === 'rainbow' || id === 'old'
// where the mouth runs, as the cosine round the oval: -1 belly, 1 back
const lip = (s) => -0.1 - 0.42 * min(1, s / JAW) ** 1.5
function skinAt(P, id, s, q, o) {
  const c = -cos(q),
    up = row(P, s, 1),
    low = row(P, s, 2),
    // the gill cover stands out a little and ends in an edge
    gill = s < 0.2 ? 1 + 0.06 * max(0, 1 - ((s - 0.17) / 0.055) ** 2) * (1 - c * c) : 1,
    w = row(P, s, 3) * gill,
    hook = id === 'old' && c < 0 && s < 0.05 ? 0.012 * (1 - s / 0.05) : 0 // the bent lower jaw of an old male
  o[0] = 0.5 - s + hook * 0.3
  o[1] = c > 0 ? c * up : c * (low - hook * 0.4)
  // fuller at the sides than an oval, narrower along the back
  o[2] = Math.sign(sin(q)) * Math.abs(sin(q)) ** 0.86 * w * (1 - 0.16 * max(0, c))
  return o
}
function geometryOf(list) {
  const g = mergeGeometries(list)
  for (const q of list) q.dispose()
  return g
}
function buffer(pos, nor, uv, idx) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  if (nor) g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  if (!nor) g.computeVertexNormals()
  return g
}
function body(id) {
  const P = SHAPE[id],
    S = [0, 0.003, 0.007, 0.013, 0.021, 0.032, 0.045, 0.058, 0.07, JAW, 0.096, 0.112, 0.128, 0.143, 0.157, 0.17, 0.182],
    R = 15, // half a ring
    pos = [],
    nor = [],
    uv = [],
    idx = [],
    a = [0, 0, 0],
    b = [0, 0, 0],
    u = new T.Vector3(),
    v = new T.Vector3()
  S.push(0.192, 0.1965, 0.2, 0.212, 0.23, 0.25)
  while (S.at(-1) < 0.83) S.push(S.at(-1) + 0.029)
  S.push(0.855, 0.87, END)
  const point = (s, q) => {
    const k = 0.002
    skinAt(P, id, min(END, s + k), q, a)
    skinAt(P, id, max(0, s - k), q, b)
    u.set(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    skinAt(P, id, s, q + 0.02, a)
    skinAt(P, id, s, q - 0.02, b)
    v.set(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    u.cross(v).normalize().negate()
    if (s < 0.001) u.set(1, 0, 0)
    skinAt(P, id, s, q, a)
    pos.push(...a)
    nor.push(u.x, u.y, u.z)
    uv.push((s / END) * 0.998 + 0.001, 1 - ((1 - (1 - cos(q)) / 2) * FL) / H)
  }
  // the upper part runs from the mouth over the back to the mouth, the lower one under the belly; they part in the head only
  for (const upper of [true, false]) {
    const b0 = pos.length / 3,
      M = upper ? R * 2 : R
    for (const s of S) {
      const qm = Math.acos(-lip(s))
      for (let j = 0; j <= M; j++) point(s, upper ? qm + (j / M) * (2 * PI - 2 * qm) : -qm + (j / M) * 2 * qm)
    }
    for (let i = 0; i < S.length - 1; i++)
      for (let j = 0; j < M; j++) {
        const k = b0 + i * (M + 1) + j
        idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1)
      }
  }
  // inside of the mouth: a dark roof and floor
  for (const up of [1, -1]) {
    const b0 = pos.length / 3
    let n = 0
    for (const s of S) {
      if (s > JAW) break
      n++
      for (const k of [-1, 0, 1]) {
        skinAt(P, id, s, PI - k * (PI - Math.acos(-lip(s))), a)
        const side = Math.acos(-lip(s))
        skinAt(P, id, s, k < 0 ? -side : side, a)
        pos.push(a[0] - 0.0015, a[1] + (k ? 0 : up * 0.006 * min(1, s / 0.03)), k * Math.abs(a[2]) * 0.985)
        nor.push(0, -up, 0)
        uv.push(0.36 + 0.02 * k, 0.07)
      }
    }
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < 2; j++) {
        const k = b0 + i * 3 + j
        idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3)
      }
  }
  const g = buffer(pos, nor, uv, idx)
  // which points the jaw takes along, and the eyes
  const jaw = new Float32Array(pos.length / 3),
    upper = S.length * (R * 2 + 1),
    lower = upper + S.length * (R + 1),
    roof = lower + S.filter((s) => s <= JAW).length * 3
  for (let i = upper; i < lower; i++) jaw[i] = 1
  for (let i = roof; i < jaw.length; i++) jaw[i] = 1
  g.setAttribute('aJaw', new T.Float32BufferAttribute(jaw, 1))
  const all = [g],
    es = salmon(id) ? 0.061 : 0.07,
    eq = PI - 1.02
  for (const k of [-1, 1]) {
    const r = id === 'zander' ? 0.0118 : 0.0108,
      e = new T.SphereGeometry(r, 18, 10, 0, PI * 2, 0, PI / 2),
      p = e.attributes.position,
      t = e.attributes.uv
    for (let i = 0; i < p.count; i++)
      t.setXY(i, (36 + (p.getX(i) / r) * k * 31) / W, 1 - (H - 36 - (p.getZ(i) / r) * 31) / H)
    e.rotateX((k * PI) / 2)
    e.scale(1, 1, 0.55)
    skinAt(P, id, es, k * eq, a)
    e.translate(a[0], a[1], a[2] - k * 0.0012)
    e.setAttribute('aJaw', new T.Float32BufferAttribute(new Float32Array(p.count), 1))
    all.push(e)
  }
  return geometryOf(all)
}
// a fin between its root and its edge, a little hollow like a leaf. cell: which of the five pictures
function fin(root, edge, cell, hollow = 0.06) {
  const pos = [],
    uv = [],
    idx = [],
    n = root.length,
    M = 6,
    a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  for (let j = 0; j <= M; j++)
    for (let i = 0; i < n; i++) {
      const k = j / M
      a.set(...root[i])
      b.set(...edge[i]).sub(a)
      c.set(...root[n - 1])
        .sub(c.clone().set(...root[0]))
        .cross(b)
        .normalize()
      const l = b.length()
      a.addScaledVector(b, k).addScaledVector(c, hollow * l * sin(k * PI * 0.8) * (0.6 + 0.4 * sin((i / (n - 1)) * 9)))
      pos.push(a.x, a.y, a.z)
      uv.push((cell + 0.02 + (0.96 * i) / (n - 1)) / 5, 1 - k)
    }
  for (let j = 0; j < M; j++)
    for (let i = 0; i < n - 1; i++) {
      const q = j * n + i
      idx.push(q, q + 1, q + n, q + 1, q + n + 1, q + n)
    }
  return buffer(pos, null, uv, idx)
}
const line = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)))
function fins(id, whole) {
  const P = SHAPE[id],
    g = [],
    top = (s) => row(P, s, 1) * 0.97,
    low = (s) => row(P, s, 2) * 0.97,
    // along the back (side 1) or the belly (-1): from s0 to s1, its edge drawn by e(t) => [further back, height]
    back = (s0, s1, e, cell, side = 1, n = 15) => {
      const y = side > 0 ? top : low
      g.push(
        fin(
          line(n, (t) => [0.5 - s0 - (s1 - s0) * t, side * (y(s0 + (s1 - s0) * t) - 0.004), 0]),
          line(n, (t) => {
            const [x, h] = e(t)
            return [0.5 - s0 - (s1 - s0) * t - x, side * (y(s0 + (s1 - s0) * t) + h), 0]
          }),
          cell
        )
      )
    },
    // breast and belly fins: a fan that turns about its root
    pair = (s, q, len, a0, a1, out, cell) => {
      const o = [0, 0, 0]
      for (const k of [-1, 1]) {
        skinAt(P, id, s, q, o)
        const [x, y, z] = o
        g.push(
          fin(
            line(11, (t) => [x - 0.04 * t, y - 0.006 * t, k * z * 0.97]),
            line(11, (t) => {
              const a = a0 + (a1 - a0) * t,
                l = len * (0.74 + 0.26 * sin(PI * min(1, t * 1.15 + 0.12))) * (1 - 0.32 * t * t)
              return [x - 0.04 * t - cos(a) * l, y - 0.006 * t - sin(a) * l, k * (z * 0.97 + l * out)]
            }),
            cell,
            0.02 * k
          )
        )
      }
    }
  if (salmon(id)) {
    back(0.4, 0.525, (t) => [0.022 + 0.03 * (1 - t), (0.076 - 0.05 * t) * min(1, 0.5 + 3.4 * t)], 0)
    back(0.685, 0.765, (t) => [0.012 + 0.034 * (1 - t), (0.07 - 0.05 * t) * min(1, 0.45 + 3 * t)], 2, -1)
    // the small soft fin that tells a wild fish; where it was clipped only a low scar is left
    back(
      0.712,
      0.736,
      whole ? (t) => [0.034 - 0.006 * t, 0.034 * (1 - 0.55 * t) * min(1, 0.55 + 4 * t)] : () => [0.001, 0.0045],
      3,
      1,
      9
    )
  } else {
    const h = id === 'perch' ? 0.088 : 0.07
    back(0.27, 0.5, (t) => [0.02, h * sin(min(1, t * 2.4 + 0.3) * 1.57) * (1 - 0.72 * t * t)], 0, 1, 21)
    back(0.525, 0.7, (t) => [0.022, h * (0.8 - 0.52 * t) * min(1, 0.6 + 3 * t)], id === 'perch' ? 3 : 0)
    back(0.66, 0.745, (t) => [0.014 + 0.02 * (1 - t), 0.056 * (1 - 0.55 * t) * min(1, 0.5 + 3 * t)], 2, -1)
  }
  pair(0.212, 0.78, 0.098, 0.28, 1.02, 0.34, 4)
  pair(salmon(id) ? 0.49 : 0.25, 0.42, 0.074, 0.38, 1.2, 0.16, 2)
  // the tail: its two corners are round, its edge nearly straight
  const fork = { trout: 0.01, old: -0.004, rainbow: 0.02, perch: 0.026, zander: 0.032 }[id],
    th = { zander: 0.086, old: 0.104 }[id] || 0.096
  g.push(
    fin(
      line(25, (t) => [-0.38, (t * 2 - 1) * 0.041, 0]),
      line(25, (t) => {
        const k = t * 2 - 1,
          c = Math.abs(k)
        return [-0.5 + fork * (1 - k * k) + 0.05 * max(0, (c - 0.72) / 0.28) ** 2.2, k * th * (1 - 0.05 * c ** 6), 0]
      }),
      1,
      0.03
    )
  )
  return geometryOf(g)
}
// ---- the pictures
const canvas = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')]
}
const random = (id) => {
  let seed = { trout: 5, rainbow: 11, perch: 17, zander: 23, old: 41 }[id]
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}
const SKIN = {
    trout: [
      [0, '#33301c'],
      [0.1, '#4a4325'],
      [0.24, '#756534'],
      [0.4, '#978049'],
      [0.56, '#b99e68'],
      [0.72, '#d3c296'],
      [0.86, '#ebdfbf'],
      [1, '#f3eee0']
    ],
    old: [
      [0, '#1d1c12'],
      [0.12, '#302b18'],
      [0.28, '#574722'],
      [0.46, '#8b6a2e'],
      [0.62, '#b08640'],
      [0.78, '#c8a869'],
      [0.9, '#d8c69a'],
      [1, '#e2d8bd']
    ],
    rainbow: [
      [0, '#26332e'],
      [0.14, '#3f5148'],
      [0.32, '#829086'],
      [0.5, '#b9a19b'],
      [0.62, '#c4b4ae'],
      [0.76, '#d3d7d3'],
      [1, '#eff0ec']
    ],
    perch: [
      [0, '#232a17'],
      [0.2, '#3f4a22'],
      [0.48, '#7f8a3c'],
      [0.72, '#bcb878'],
      [0.9, '#e0dcc4'],
      [1, '#eceade']
    ],
    zander: [
      [0, '#2f3226'],
      [0.22, '#57583f'],
      [0.48, '#97936f'],
      [0.7, '#c4c2ab'],
      [1, '#e6e5dc']
    ]
  },
  CHEEK = {
    trout: ['#a98a48', '#d8bd7f'],
    old: ['#7b5d28', '#b8934f'],
    rainbow: ['#a98e88', '#d6cfc8'],
    perch: ['#77803c', '#cfcaa0'],
    zander: ['#8b8768', '#d4d2be']
  },
  FINS = {
    // back, tail, belly, the small soft one, breast
    trout: ['#8a7340', '#6f5f33', '#c08a3c', '#8f7438', '#b98e48'],
    old: ['#5f4d28', '#493c20', '#94652b', '#6b5126', '#8d682f'],
    rainbow: ['#7b8378', '#727c6c', '#b9a898', '#818a7f', '#a9a294'],
    perch: ['#6b6c44', '#c65a25', '#d3521f', '#98935a', '#c59a4e'],
    zander: ['#8f8b6b', '#8a8465', '#c9bd97', '#8f8b6b', '#b7ae8c']
  }
function paint(id) {
  const [c, g] = canvas(W, H),
    // the relief: scales, gill cover, the pores along the middle line
    [d, e] = canvas(512, 256),
    X = (s) => (s / END) * W,
    r = random(id),
    dot = (x, y, a, color, alpha = 1, flat = 1, turn = 0) => {
      g.globalAlpha = alpha
      g.fillStyle = color
      g.beginPath()
      g.ellipse(x, y, a, a * flat, turn, 0, 7)
      g.fill()
      g.globalAlpha = 1
    },
    // a spot has no hard edge: three rounds, each smaller and darker
    spot = (x, y, a, color, alpha = 1, flat = 1) => {
      const t = r() * 3
      for (const [k, v] of [
        [1.18, 0.3],
        [1, 0.55],
        [0.78, 0.85]
      ])
        dot(x + (r() - 0.5) * a * 0.2, y, a * k, color, alpha * v, flat, t)
    },
    glow = (x, y, a, color, alpha) => {
      const q = g.createRadialGradient(x, y, 0, x, y, a)
      q.addColorStop(0, color)
      q.addColorStop(0.3, color)
      q.addColorStop(1, color + '00')
      g.globalAlpha = alpha
      g.fillStyle = q
      g.fillRect(x - a, y - a, a * 2, a * 2)
      g.globalAlpha = 1
    },
    down = (list) => {
      const q = g.createLinearGradient(0, 0, 0, FL)
      for (const [t, v] of list) q.addColorStop(t, v)
      return q
    }
  g.fillStyle = down(SKIN[id])
  g.fillRect(0, 0, W, FL + 8)
  // big soft clouds of light and dark: no fish is one even colour
  for (let i = 0; i < 46; i++)
    glow(r() * W, r() * FL, 40 + r() * 90, r() < 0.5 ? '#fff0c4' : '#1c180c', 0.03 + 0.045 * r())
  e.fillStyle = '#808080'
  e.fillRect(0, 0, 512, 256)
  // scales
  for (let y = 5, j = 0; y < FL; y += 6, j++)
    for (let x = X(0.2) + (j % 2 ? 0 : 5); x < W; x += 10) {
      const v = r()
      g.strokeStyle = v < 0.6 ? '#fff4d0' : '#1d1a10'
      g.globalAlpha = 0.05 + 0.1 * r()
      g.lineWidth = 1.1
      g.beginPath()
      g.arc(x, y, 4.6, 1.8, 4.5)
      g.stroke()
      e.globalAlpha = 0.3 + 0.35 * r()
      e.fillStyle = v < 0.5 ? '#b4b4b4' : '#5a5a5a'
      e.fillRect(x / 2, y / 2, 3, 1.6)
    }
  g.globalAlpha = e.globalAlpha = 1
  if (id === 'rainbow') {
    // the pink band that names it
    const q = g.createLinearGradient(0, FL * 0.36, 0, FL * 0.68)
    q.addColorStop(0, '#c4566000')
    q.addColorStop(0.5, '#c4505c')
    q.addColorStop(1, '#c4566000')
    g.globalAlpha = 0.7
    g.fillStyle = q
    g.fillRect(X(0.05), FL * 0.34, W, FL * 0.36)
    g.globalAlpha = 1
    for (let i = 0; i < 300; i++) spot(X(0.05) + r() * W, 10 + r() ** 1.5 * FL * 0.58, 2.2 + r() * 2.6, '#15170f', 0.9)
  }
  if (id === 'trout' || id === 'old') {
    const put = [],
      old = id === 'old',
      far = (x, y, k) => put.every(([a, b]) => Math.hypot(a - x, b - y) > k)
    for (let i = 0; i < (old ? 11 : 15); i++) {
      // red ones with a pale halo, near the middle line
      const x = X(0.25) + (i / 15) * (W - X(0.27)) + r() * 26,
        y = FL * (0.45 + 0.2 * r())
      put.push([x, y])
      glow(x, y, 17, '#ecdcae', 0.8)
      spot(x, y, 7, '#a82a1b', 1, 0.95)
    }
    for (let i = 0; i < 1500 && put.length < (old ? 86 : 118); i++) {
      const x = X(0.055) + r() * (W - X(0.06)),
        y = 16 + r() ** 1.25 * FL * 0.62
      if (!far(x, y, old ? 31 : 25)) continue
      put.push([x, y])
      const head = x < X(0.2),
        a = (head ? 3.4 : old ? 6.6 : 5) + r() * (old ? 5 : 3.4)
      if (!head) glow(x, y, a * 2, '#dcc48a', 0.16 + 0.34 * min(1, y / (FL * 0.4)))
      spot(x, y, a, '#15110a', 0.96, 0.82 + 0.3 * r())
    }
  }
  if (id === 'perch')
    for (let i = 0; i < 7; i++) {
      // dark bars that run out towards the belly
      const x = X(0.25 + i * 0.096),
        w = 26 - i * 1.6
      for (const k of [1.25, 1, 0.75]) {
        const q = g.createLinearGradient(0, 0, 0, FL * 0.8)
        q.addColorStop(0, '#171b0e')
        q.addColorStop(0.55, '#1f2612c0')
        q.addColorStop(1, '#1f261200')
        g.globalAlpha = 0.45
        g.fillStyle = q
        g.beginPath()
        g.moveTo(x - w * k, 0)
        g.lineTo(x + w * k, 0)
        g.quadraticCurveTo(x + w * k * 0.9, FL * 0.4, x + 2 + (i % 2) * 6, FL * 0.76)
        g.quadraticCurveTo(x - w * k * 0.9, FL * 0.4, x - w * k, 0)
        g.fill()
      }
      g.globalAlpha = 1
    }
  if (id === 'zander')
    for (let i = 0; i < 90; i++)
      glow(X(0.24 + (i % 9) * 0.07) + (r() - 0.5) * 40, r() * FL * 0.55, 8 + r() * 16, '#25281b', 0.26)
  // ---- the head: smooth skin, gill cover, cheek, the long bone of the upper jaw
  const stroke = (q, k, w, color, a, ...p) => {
      q.globalAlpha = a
      q.strokeStyle = color
      q.lineWidth = w * k
      q.beginPath()
      q.moveTo(p[0] * k, p[1] * k)
      q.quadraticCurveTo(...p.slice(2).map((v) => v * k))
      q.stroke()
      q.globalAlpha = 1
    },
    soft = (w, color, a, ...p) => {
      for (const [k, v] of [
        [2.6, 0.22],
        [1.6, 0.4],
        [0.8, 1]
      ])
        stroke(g, 1, w * k, color, a * v, ...p)
    }
  glow(X(0.125), FL * 0.52, 74, CHEEK[id][0], 0.75)
  glow(X(0.17), FL * 0.56, 60, CHEEK[id][1], 0.6)
  glow(X(0.165), FL * 0.5, 34, '#fff3cf', 0.24)
  glow(X(0.03), FL * 0.3, 60, SKIN[id][1][1], 0.6)
  if (salmon(id))
    for (let i = 0; i < 20; i++) spot(X(0.03 + 0.15 * r()), FL * (0.08 + 0.45 * r()), 2.6 + r() * 3.6, '#15120b', 0.9)
  g.lineCap = e.lineCap = 'round'
  soft(7, '#1c150c', 0.8, X(0.147), FL * 0.17, X(0.24), FL * 0.57, X(0.142), FL * 0.96)
  soft(3, '#f5e8c0', 0.5, X(0.14), FL * 0.22, X(0.226), FL * 0.57, X(0.133), FL * 0.92)
  soft(3, '#2a2012', 0.5, X(0.104), FL * 0.38, X(0.146), FL * 0.58, X(0.096), FL * 0.84)
  soft(2, '#2a2012', 0.3, X(0.15), FL * 0.62, X(0.17), FL * 0.7, X(0.185), FL * 0.72)
  stroke(e, 0.5, 9, '#303030', 0.9, X(0.15), FL * 0.17, X(0.244), FL * 0.57, X(0.145), FL * 0.96)
  stroke(e, 0.5, 8, '#d8d8d8', 0.9, X(0.137), FL * 0.2, X(0.226), FL * 0.57, X(0.13), FL * 0.93)
  stroke(e, 0.5, 6, '#383838', 0.7, X(0.104), FL * 0.38, X(0.146), FL * 0.58, X(0.096), FL * 0.84)
  // the mouth follows the cut in the body
  const my = (s) => FL * (1 - (lip(s) + 1) / 2)
  for (const [o, w, color, a] of [
    [-9, 9, CHEEK[id][1], 0.75],
    [-3, 3.4, '#120c07', 0.9],
    [3, 3, '#120c07', 0.8],
    [9, 6, CHEEK[id][1], 0.5]
  ]) {
    g.globalAlpha = a
    g.strokeStyle = color
    g.lineWidth = w
    g.beginPath()
    for (let i = 0; i <= 12; i++)
      g.lineTo(X((JAW * i) / 12) - (o > 0 ? 0 : 0), my((JAW * i) / 12) + o * (0.4 + (0.6 * i) / 12))
    g.stroke()
  }
  g.globalAlpha = 1
  dot(X(0.026), FL * 0.33, 3, '#0d0a06', 0.8) // nostril
  // the line along the flank
  soft(1.6, '#2a2415', 0.2, X(0.205), FL * 0.4, X(0.45), FL * 0.5, W, FL * 0.5)
  stroke(e, 0.5, 3, '#4a4a4a', 0.7, X(0.205), FL * 0.4, X(0.45), FL * 0.5, W, FL * 0.5)
  // ---- the eye: a gold ring, a black pupil that is a little pointed in front, and the sky in it
  const ey = H - 36
  g.fillStyle = CHEEK[id][0]
  g.fillRect(0, FL + 8, 110, H - FL)
  dot(36, ey, 34, '#1a140a')
  const q = g.createRadialGradient(36, ey, 10, 36, ey, 30),
    iris = { trout: ['#e0b04e', '#8a6424'], old: ['#d99a34', '#5d3c12'], rainbow: ['#d8cfa6', '#8a8060'] }[id] || [
      '#dfa63c',
      '#7c5a1e'
    ]
  q.addColorStop(0, '#f6dc95')
  q.addColorStop(0.35, iris[0])
  q.addColorStop(1, iris[1])
  dot(36, ey, 29, q)
  dot(36, ey, 15.5, '#050506')
  dot(28, ey, 8, '#050506')
  dot(29, ey - 10, 4.6, '#ffffff', 0.95)
  dot(44, ey + 9, 2.6, '#cfe0ee', 0.5)
  g.fillStyle = '#2b100e'
  g.fillRect(300, FL + 10, 150, H - FL)
  return [c, d].map((k, i) => texture(k, !i))
}
function texture(c, color) {
  const t = new T.CanvasTexture(c)
  if (color) t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
// five fins side by side, the root at the top: branched rays, between them skin that lets light through, a frayed soft edge
function paintFins(id) {
  const [c, g] = canvas(512, 128),
    r = random(id),
    cw = 512 / 5
  FINS[id].forEach((color, k) => {
    g.save()
    g.beginPath()
    g.rect(k * cw, 0, cw, 128)
    g.clip()
    const soft = k === 3 && id !== 'perch',
      q = g.createLinearGradient(0, 0, 0, 128),
      hex = (v) => '#' + new T.Color(color).multiplyScalar(v).getHexString()
    q.addColorStop(0, hex(0.95) + 'ff')
    q.addColorStop(0.18, hex(1) + (soft ? 'ff' : 'd8'))
    q.addColorStop(0.8, hex(k === 2 || k === 4 ? 1.2 : 0.8) + (soft ? 'f0' : 'a8'))
    q.addColorStop(0.97, hex(k === 2 ? 1.5 : 0.7) + '90')
    q.addColorStop(1, hex(0.8) + '00')
    g.fillStyle = q
    g.fillRect(k * cw, 0, cw + 1, 128)
    g.lineCap = 'round'
    if (!soft)
      for (let i = 0; i <= 13; i++) {
        const x = k * cw + 2 + (i / 13) * (cw - 4)
        for (const [w, col, a, o] of [
          [3.2, hex(0.36), 0.55, 0],
          [1.1, '#fff0c8', 0.3, -1.4]
        ]) {
          g.strokeStyle = col
          g.globalAlpha = a
          g.lineWidth = w
          g.beginPath()
          g.moveTo(x + o, 0)
          g.lineTo(x + o, 66)
          g.stroke()
          g.lineWidth = w * 0.55
          for (const b of [-2, 2]) {
            g.beginPath()
            g.moveTo(x + o, 62)
            g.lineTo(x + o + b, 121)
            g.stroke()
          }
        }
      }
    g.globalAlpha = 1
    const spots = (salmon(id) && k === 0) || (id === 'rainbow' && k < 2) || (id === 'zander' && k < 2)
    for (let i = 0; spots && i < 17; i++) {
      g.fillStyle = '#14110a'
      g.globalAlpha = 0.75
      g.beginPath()
      g.ellipse(k * cw + r() * cw, 12 + r() * 92, 3.6, 2.6, 0, 0, 7)
      g.fill()
    }
    if (salmon(id) && id !== 'rainbow' && k === 3) {
      // the red hem of the small fin
      const w = g.createLinearGradient(0, 64, 0, 122)
      w.addColorStop(0, '#c23d1c00')
      w.addColorStop(1, '#c23d1c')
      g.globalAlpha = 0.95
      g.fillStyle = w
      g.fillRect(k * cw, 60, cw, 62)
    }
    if ((k === 2 || k === 0) && salmon(id)) {
      // belly fins have a pale front edge
      g.globalAlpha = 0.75
      g.fillStyle = '#f2e6c6'
      g.fillRect(k * cw, 30, k ? 7 : 4, 92)
    }
    if (id === 'perch' && k === 0) {
      g.fillStyle = '#14140c'
      g.globalAlpha = 0.9
      g.beginPath()
      g.ellipse(k * cw + cw * 0.9, 60, 9, 22, 0, 0, 7)
      g.fill()
    }
    g.restore()
  })
  return texture(c, true)
}
// ---- one of each is enough: two catches never hang side by side, the kept ones are copies
const made = new Map(),
  pictures = new Map()
export function fishModel(id, whole) {
  const key = id + (whole ? 1 : 0)
  if (!made.has(key)) {
    if (!pictures.has(id)) pictures.set(id, [...paint(id), paintFins(id)])
    const [map, bumpMap, finMap] = pictures.get(id),
      bend = { value: new T.Vector3() }, // strength of the swing, its phase, a lasting curve
      life = { value: new T.Vector3() }, // sag between the hands, gill, mouth
      edit = (fins) => (s) => {
        s.uniforms.uBend = bend
        s.uniforms.uLife = life
        s.vertexShader = s.vertexShader
          .replace(
            '#include <common>',
            `#include <common>\nuniform vec3 uBend,uLife; ${fins ? '' : 'attribute float aJaw;'}`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
 float q_=clamp(.5-position.x,0.,1.); ${
   fins
     ? 'transformed.z+=.10*uBend.x*sin(uBend.y*1.3-q_*9.)*length(uv-vec2(uv.x,1.))*.35;'
     : `if(position.x>${(0.5 - JAW).toFixed(4)}) transformed.y-=aJaw*uLife.z*(position.x-${(0.5 - JAW).toFixed(4)});
 transformed.z*=1.+.45*uLife.y*smoothstep(.10,.19,q_)*step(q_,.198);`
 }
 transformed.z+=uBend.x*sin(uBend.y-q_*4.4)*(.1+q_*q_)+uBend.z*(q_-.42)*(q_-.42);
 { float h_=(q_-.33)*(q_-.82); transformed.y-=uLife.x*(sqrt(h_*h_+.0006)-.024); }`
          )
      },
      mat = dress(
        new T.MeshPhysicalMaterial({
          map,
          bumpMap,
          bumpScale: 1.1,
          roughness: 0.42,
          metalness: id === 'rainbow' ? 0.3 : 0.14,
          clearcoat: 1, // the wet skin over the scales
          clearcoatRoughness: 0.09,
          envMapIntensity: 1.5
        }),
        0.12,
        'fish',
        edit(false)
      ),
      thin = dress(
        new T.MeshStandardMaterial({
          map: finMap,
          roughness: 0.3,
          side: T.DoubleSide,
          transparent: true,
          alphaTest: 0.04
        }),
        0.14,
        'fin',
        edit(true)
      ),
      mesh = new T.Mesh(body(id), mat),
      wing = new T.Mesh(fins(id, whole), thin)
    mat.fill = 0.1 // the wet flank gives back light of the sky and the water
    thin.fill = 0.16 // light from behind
    wing.renderOrder = 6
    mesh.castShadow = mesh.receiveShadow = wing.castShadow = true
    mesh.frustumCulled = wing.frustumCulled = false
    mesh.bend = bend.value
    mesh.life = life.value
    mesh.add(wing)
    made.set(key, mesh)
  }
  return made.get(key)
}
/** a copy for the bucket: it keeps still, in a bow */
export function stiff(mesh) {
  const bow = (m, mat) => {
      const g = m.geometry.clone(),
        p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const q = 0.5 - p.getX(i)
        p.setZ(i, p.getZ(i) + 0.5 * (q - 0.3) * (q - 0.3))
      }
      const o = new T.Mesh(g, mat)
      o.castShadow = o.receiveShadow = true
      return o
    },
    wing = mesh.children[0]
  mesh.still ||= [
    dress(new T.MeshStandardMaterial({ map: mesh.material.map, roughness: 0.34 }), 0.12),
    dress(new T.MeshStandardMaterial({ map: wing.material.map, side: T.DoubleSide, transparent: true }), 0.12)
  ]
  const m = bow(mesh, mesh.still[0])
  m.add(bow(wing, mesh.still[1]))
  return m
}
